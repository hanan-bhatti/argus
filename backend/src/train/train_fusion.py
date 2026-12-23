"""Fit the logistic regression fusion model on validation-set branch outputs."""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

import joblib
import numpy as np
import torch
import yaml
from PIL import Image
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from tqdm import tqdm

from src.data.transforms import get_eval_transforms
from src.modules.cnn_model import load_cnn_model
from src.modules.depth import DepthBranch
from src.modules.frequency import FrequencyBranch


def main() -> None:
    parser = argparse.ArgumentParser(description="Fit Argus logistic regression fusion model.")
    parser.add_argument("--config", type=str, default="configs/config.yaml")
    parser.add_argument("--skip-depth", action="store_true")
    args = parser.parse_args()

    with open(args.config, "r", encoding="utf-8") as f:
        cfg = yaml.safe_load(f)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    val_csv = Path(cfg["paths"]["manifests_dir"]) / "val.csv"
    transform = get_eval_transforms(cfg["dataset"]["image_size"])

    cnn_model, cnn_loaded = load_cnn_model(cfg["paths"]["cnn_checkpoint"], device=device)
    if not cnn_loaded:
        raise FileNotFoundError(f"Trained CNN checkpoint not found at {cfg['paths']['cnn_checkpoint']}")

    freq_branch = FrequencyBranch(cfg["paths"]["freq_model"], cfg["branches"]["frequency"]["num_radial_bins"])
    depth_branch = DepthBranch(
        cfg["paths"]["depth_model"],
        cfg["branches"]["depth"]["midas_model_type"],
        device=str(device),
        enable_midas=not args.skip_depth,
    )

    scores: list[list[float]] = []
    labels: list[int] = []
    with open(val_csv, "r", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))

    for row in tqdm(rows, desc="Scoring val set"):
        try:
            with Image.open(row["path"]) as img:
                rgb = img.convert("RGB")
                x = transform(rgb).unsqueeze(0).to(device)
                with torch.no_grad():
                    s_cnn = float(cnn_model.predict_proba(x).item())
                s_freq, _ = freq_branch.score(rgb)
                s_depth, _ = depth_branch.score(rgb)
                scores.append([s_cnn, s_freq, s_depth])
                labels.append(int(row["label"]))
        except Exception:
            continue

    X = np.array(scores, dtype=np.float32)
    y = np.array(labels, dtype=np.int32)

    fusion = LogisticRegression(max_iter=1000)
    fusion.fit(X, y)
    probs = fusion.predict_proba(X)[:, 1]
    auc = roc_auc_score(y, probs)
    print(f"Validation Fusion ROC-AUC: {auc:.4f}")
    print(f"Fusion weights (cnn, freq, depth): {fusion.coef_[0].tolist()} | intercept: {fusion.intercept_[0]:.4f}")

    fusion_path = Path(cfg["paths"]["fusion_model"])
    fusion_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(fusion, fusion_path)

    # Save default inconclusive-band thresholds (can be tuned further from val ROC)
    thresholds = {"t_low": cfg["fusion"]["t_low"], "t_high": cfg["fusion"]["t_high"], "val_roc_auc": round(float(auc), 4)}
    with open(cfg["paths"]["thresholds_file"], "w", encoding="utf-8") as f:
        json.dump(thresholds, f, indent=2)
    print(f"Saved fusion model -> {fusion_path}")
    print(f"Saved thresholds   -> {cfg['paths']['thresholds_file']}")


if __name__ == "__main__":
    main()
