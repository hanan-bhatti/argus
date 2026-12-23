"""Train the lightweight Frequency (2D FFT) and Depth (MiDaS) branch classifiers."""

from __future__ import annotations

import argparse
import csv
from pathlib import Path

import joblib
import numpy as np
import yaml
from PIL import Image
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from tqdm import tqdm

from src.modules.depth import DepthBranch, compute_depth_stats
from src.modules.frequency import extract_frequency_features


def _load_manifest(csv_path: Path, max_samples: int | None = None) -> list[tuple[str, int]]:
    rows: list[tuple[str, int]] = []
    with open(csv_path, "r", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            rows.append((row["path"], int(row["label"])))
    if max_samples is not None and len(rows) > max_samples:
        rows = rows[:max_samples]
    return rows


def main() -> None:
    parser = argparse.ArgumentParser(description="Train Argus frequency and depth branches.")
    parser.add_argument("--config", type=str, default="configs/config.yaml")
    parser.add_argument("--max-samples", type=int, default=8000, help="Subsample cap for fast feature extraction.")
    parser.add_argument("--skip-depth", action="store_true", help="Skip MiDaS depth branch training.")
    args = parser.parse_args()

    with open(args.config, "r", encoding="utf-8") as f:
        cfg = yaml.safe_load(f)

    manifests_dir = Path(cfg["paths"]["manifests_dir"])
    train_rows = _load_manifest(manifests_dir / "train.csv", max_samples=args.max_samples)

    # 1. Frequency Branch
    print(f"Extracting 2D FFT features for {len(train_rows)} training images...")
    X_freq, y_freq = [], []
    bins = cfg["branches"]["frequency"]["num_radial_bins"]
    for path, label in tqdm(train_rows, desc="FFT"):
        try:
            with Image.open(path) as img:
                X_freq.append(extract_frequency_features(img, num_radial_bins=bins))
                y_freq.append(label)
        except Exception:
            continue

    freq_clf = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))
    freq_clf.fit(np.stack(X_freq), np.array(y_freq))
    freq_out = Path(cfg["paths"]["freq_model"])
    freq_out.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(freq_clf, freq_out)
    print(f"Saved frequency branch -> {freq_out}")

    # 2. Depth Branch (optional)
    if args.skip_depth:
        print("Skipping depth branch (--skip-depth).")
        return

    import torch

    device = "cuda" if torch.cuda.is_available() else "cpu"
    depth_branch = DepthBranch(
        model_path=None,
        midas_model_type=cfg["branches"]["depth"]["midas_model_type"],
        device=device,
        enable_midas=True,
    )
    if not depth_branch.midas_loaded:
        print("[WARN] Could not load MiDaS; skipping depth branch training.")
        return

    depth_rows = train_rows[: min(len(train_rows), 3000)]
    print(f"Extracting MiDaS depth stats for {len(depth_rows)} images on {device}...")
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

    depth_clf = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))
    depth_clf.fit(np.stack(X_depth), np.array(y_depth))
    depth_out = Path(cfg["paths"]["depth_model"])
    joblib.dump(depth_clf, depth_out)
    print(f"Saved depth branch -> {depth_out}")


if __name__ == "__main__":
    main()
