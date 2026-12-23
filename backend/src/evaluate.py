"""Evaluate CNN-only baseline vs. Hybrid Argus on seen test set & unseen BigGAN test set."""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

import numpy as np
import torch
import yaml
from PIL import Image
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, precision_score, recall_score, roc_auc_score
from tqdm import tqdm

from src.data.transforms import get_eval_transforms
from src.modules.cnn_model import load_cnn_model
from src.modules.depth import DepthBranch
from src.modules.frequency import FrequencyBranch
from src.modules.fusion import FusionModel


def _compute_metrics(y_true: np.ndarray, y_prob: np.ndarray) -> dict:
    y_pred = (y_prob >= 0.5).astype(int)
    return {
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "precision": round(float(precision_score(y_true, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, y_pred, zero_division=0)), 4),
        "f1": round(float(f1_score(y_true, y_pred, zero_division=0)), 4),
        "roc_auc": round(float(roc_auc_score(y_true, y_prob)), 4),
        "confusion_matrix": confusion_matrix(y_true, y_pred).tolist(),
    }


def eval_split(csv_path: Path, cnn, freq, depth, fusion, transform, device) -> dict | None:
    if not csv_path.exists():
        print(f"[WARN] Split CSV not found: {csv_path}")
        return None

    y_true, p_cnn, p_hybrid = [], [], []
    with open(csv_path, "r", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))

    for row in tqdm(rows, desc=f"Eval {csv_path.name}"):
        try:
            with Image.open(row["path"]) as img:
                rgb = img.convert("RGB")
                x = transform(rgb).unsqueeze(0).to(device)
                with torch.no_grad():
                    s_cnn = float(cnn.predict_proba(x).item())
                s_freq, _ = freq.score(rgb)
                s_depth, _ = depth.score(rgb)
                s_hyb = fusion.predict_proba(s_cnn, s_freq, s_depth)

                y_true.append(int(row["label"]))
                p_cnn.append(s_cnn)
                p_hybrid.append(s_hyb)
        except Exception:
            continue

    yt = np.array(y_true)
    return {
        "num_samples": int(len(yt)),
        "cnn_only_baseline": _compute_metrics(yt, np.array(p_cnn)),
        "argus_hybrid": _compute_metrics(yt, np.array(p_hybrid)),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate Argus on seen & unseen BigGAN test splits.")
    parser.add_argument("--config", type=str, default="configs/config.yaml")
    parser.add_argument("--skip-depth", action="store_true")
    args = parser.parse_args()

    with open(args.config, "r", encoding="utf-8") as f:
        cfg = yaml.safe_load(f)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    transform = get_eval_transforms(cfg["dataset"]["image_size"])
    cnn, _ = load_cnn_model(cfg["paths"]["cnn_checkpoint"], device=device)
    freq = FrequencyBranch(cfg["paths"]["freq_model"], cfg["branches"]["frequency"]["num_radial_bins"])
    depth = DepthBranch(
        cfg["paths"]["depth_model"],
        cfg["branches"]["depth"]["midas_model_type"],
        device=str(device),
        enable_midas=not args.skip_depth,
    )
    fusion = FusionModel(cfg["paths"]["fusion_model"], cfg["paths"]["thresholds_file"])

    manifests = Path(cfg["paths"]["manifests_dir"])
    held_out = cfg["dataset"]["held_out_generator"]

    report = {
        "seen_test": eval_split(manifests / "test_seen.csv", cnn, freq, depth, fusion, transform, device),
        f"unseen_{held_out}": eval_split(
            manifests / f"test_unseen_{held_out}.csv", cnn, freq, depth, fusion, transform, device
        ),
    }

    out_path = Path(cfg["paths"]["eval_report"])
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    print(json.dumps(report, indent=2))
    print(f"Saved evaluation report -> {out_path}")


if __name__ == "__main__":
    main()
