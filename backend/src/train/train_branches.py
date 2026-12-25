"""Train the Frequency (v2 Hann-windowed RGB+FFT) and Depth (MiDaS) branch classifiers."""

from __future__ import annotations

import argparse
import csv
import random
from pathlib import Path

import joblib
import numpy as np
import yaml
from PIL import Image
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from tqdm import tqdm

from src.modules.depth import DepthBranch, compute_depth_stats
from src.modules.frequency import extract_frequency_features


def _load_manifest(csv_path: Path, max_samples: int | None = None, seed: int = 42) -> list[tuple[str, int]]:
    rows: list[tuple[str, int]] = []
    with open(csv_path, "r", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            rows.append((row["path"], int(row["label"])))
    rng = random.Random(seed)
    rng.shuffle(rows)
    if max_samples is not None and len(rows) > max_samples:
        rows = rows[:max_samples]
    return rows


def _build_classifier(model_type: str, seed: int = 42):
    mt = model_type.lower()
    if mt == "hist_gradient_boosting":
        return HistGradientBoostingClassifier(
            max_iter=300,
            learning_rate=0.05,
            max_depth=6,
            l2_regularization=1.0,
            early_stopping=True,
            validation_fraction=0.15,
            random_state=seed,
        )
    return make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))


def _fit_and_report(name: str, X: np.ndarray, y: np.ndarray, model_type: str, seed: int = 42):
    X_tr, X_val, y_tr, y_val = train_test_split(
        X, y, test_size=0.15, stratify=y, random_state=seed
    )
    clf = _build_classifier(model_type, seed=seed)
    clf.fit(X_tr, y_tr)
    probs = clf.predict_proba(X_val)[:, 1]
    preds = (probs >= 0.5).astype(int)
    print(
        f"[{name}] holdout (n={len(y_val)}) | "
        f"model={model_type} | AUC={roc_auc_score(y_val, probs):.4f} | F1={f1_score(y_val, preds):.4f}"
    )
    # Refit on full extracted training set before saving
    final_clf = _build_classifier(model_type, seed=seed)
    final_clf.fit(X, y)
    return final_clf


def main() -> None:
    parser = argparse.ArgumentParser(description="Train Argus frequency and depth branches.")
    parser.add_argument("--config", type=str, default="configs/config.yaml")
    parser.add_argument("--max-samples", type=int, default=None, help="Override FFT sample cap.")
    parser.add_argument("--skip-depth", action="store_true", help="Skip MiDaS depth branch training.")
    args = parser.parse_args()

    with open(args.config, "r", encoding="utf-8") as f:
        cfg = yaml.safe_load(f)

    seed = int(cfg["dataset"].get("seed", 42))
    manifests_dir = Path(cfg["paths"]["manifests_dir"])
    freq_cfg = cfg["branches"]["frequency"]
    depth_cfg = cfg["branches"]["depth"]

    freq_cap = args.max_samples or int(freq_cfg.get("max_samples", 15000))
    depth_cap = int(depth_cfg.get("max_samples", 8000))

    train_rows = _load_manifest(manifests_dir / "train.csv", max_samples=freq_cap, seed=seed)

    # 1. Frequency Branch (v2 Hann-windowed RGB + FFT)
    bins = int(freq_cfg.get("num_radial_bins", 32))
    patch_size = int(freq_cfg.get("native_patch_size", 256))
    use_hann = bool(freq_cfg.get("use_hann_window", True))
    freq_model_type = str(freq_cfg.get("model", "hist_gradient_boosting"))

    print(f"Extracting v2 2D FFT features for {len(train_rows)} training images...")
    X_freq, y_freq = [], []
    for path, label in tqdm(train_rows, desc="FFT"):
        try:
            with Image.open(path) as img:
                feats, _radial, _mag = extract_frequency_features(
                    img,
                    num_radial_bins=bins,
                    size=patch_size,
                    use_hann_window=use_hann,
                )
                X_freq.append(feats)
                y_freq.append(label)
        except Exception:
            continue

    freq_clf = _fit_and_report(
        "Frequency", np.stack(X_freq), np.array(y_freq), freq_model_type, seed=seed
    )
    freq_out = Path(cfg["paths"]["freq_model"])
    freq_out.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(
        {
            "version": 2,
            "model": freq_clf,
            "model_type": freq_model_type,
            "num_radial_bins": bins,
            "native_patch_size": patch_size,
            "use_hann_window": use_hann,
        },
        freq_out,
    )
    print(f"Saved v2 frequency branch -> {freq_out}")

    # 2. Depth Branch (optional)
    if args.skip_depth:
        print("Skipping depth branch (--skip-depth).")
        return

    import torch

    device = "cuda" if torch.cuda.is_available() else "cpu"
    depth_branch = DepthBranch(
        model_path=None,
        midas_model_type=depth_cfg["midas_model_type"],
        device=device,
        enable_midas=True,
    )
    if not depth_branch.midas_loaded:
        print("[WARN] Could not load MiDaS; skipping depth branch training.")
        return

    depth_rows = train_rows[: min(len(train_rows), depth_cap)]
    depth_model_type = str(depth_cfg.get("model", "hist_gradient_boosting"))
    print(f"Extracting v2 MiDaS depth stats for {len(depth_rows)} images on {device}...")
    X_depth, y_depth = [], []
    for path, label in tqdm(depth_rows, desc="MiDaS"):
        try:
            with Image.open(path) as img:
                dmap = depth_branch.estimate_depth(img)
                if dmap is not None:
                    X_depth.append(compute_depth_stats(dmap, img))
                    y_depth.append(label)
        except Exception:
            continue

    depth_clf = _fit_and_report(
        "Depth", np.stack(X_depth), np.array(y_depth), depth_model_type, seed=seed
    )
    depth_out = Path(cfg["paths"]["depth_model"])
    joblib.dump(
        {
            "version": 2,
            "model": depth_clf,
            "model_type": depth_model_type,
        },
        depth_out,
    )
    print(f"Saved v2 depth branch -> {depth_out}")


if __name__ == "__main__":
    main()
