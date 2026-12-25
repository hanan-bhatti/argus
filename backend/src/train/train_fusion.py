"""Fit the v2 logit-space logistic regression fusion model & tune validation thresholds."""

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
from sklearn.metrics import brier_score_loss, f1_score, roc_auc_score, roc_curve
from tqdm import tqdm

from src.data.transforms import get_eval_transforms
from src.modules.cnn_model import load_cnn_model
from src.modules.depth import DepthBranch
from src.modules.frequency import FrequencyBranch
from src.modules.fusion import prob_to_logit


def _tune_thresholds(
    y: np.ndarray,
    probs: np.ndarray,
    max_fpr: float = 0.08,
    target_recall_min: float = 0.90,
) -> dict[str, float]:
    """Tune binary decision threshold (t_decision) and inconclusive band (t_low, t_high) on val set."""
    fpr, tpr, thresh = roc_curve(y, probs)

    # 1. t_high / t_decision: maximize recall while keeping FPR <= max_fpr
    valid_fpr = np.where(fpr <= max_fpr)[0]
    if valid_fpr.size > 0:
        best_idx = valid_fpr[np.argmax(tpr[valid_fpr])]
        t_high = float(np.clip(thresh[best_idx], 0.35, 0.90))
    else:
        t_high = 0.60

    # 2. Best F1 binary threshold on validation set
    grid = np.linspace(0.20, 0.80, 121)
    f1s = [f1_score(y, (probs >= t).astype(int), zero_division=0) for t in grid]
    t_f1 = float(grid[int(np.argmax(f1s))])

    # 3. t_low: ensure high recall for anything NOT labeled "likely_real"
    valid_rec = np.where(tpr >= max(target_recall_min, 0.95))[0]
    if valid_rec.size > 0:
        t_low = float(np.clip(thresh[valid_rec[0]], 0.05, min(0.45, t_high - 0.10)))
    else:
        t_low = round(max(0.05, min(0.35, t_high - 0.15)), 4)

    return {
        "t_low": round(t_low, 4),
        "t_high": round(t_high, 4),
        "t_decision": round(t_f1, 4),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Fit Argus v2 fusion model & tune thresholds.")
    parser.add_argument("--config", type=str, default="configs/config.yaml")
    parser.add_argument("--skip-depth", action="store_true")
    args = parser.parse_args()

    with open(args.config, "r", encoding="utf-8") as f:
        cfg = yaml.safe_load(f)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    val_csv = Path(cfg["paths"]["manifests_dir"]) / "val.csv"
    transform = get_eval_transforms(cfg["dataset"]["image_size"])
    t_cfg = cfg["training"]["cnn"]
    f_cfg = cfg.get("fusion", {})
    use_logits = bool(f_cfg.get("use_logits", True))

    cnn_model, cnn_loaded = load_cnn_model(
        cfg["paths"]["cnn_checkpoint"],
        device=device,
        dropout=float(t_cfg.get("dropout", 0.3)),
        backbone_name=t_cfg.get("backbone", "convnext_tiny"),
        fallback_checkpoint_path=cfg["paths"].get("legacy_cnn_checkpoint"),
    )
    if not cnn_loaded:
        raise FileNotFoundError(f"Trained CNN checkpoint not found at {cfg['paths']['cnn_checkpoint']}")

    freq_cfg = cfg["branches"]["frequency"]
    freq_branch = FrequencyBranch(
        cfg["paths"]["freq_model"],
        num_radial_bins=int(freq_cfg.get("num_radial_bins", 32)),
        native_patch_size=int(freq_cfg.get("native_patch_size", 256)),
        use_hann_window=bool(freq_cfg.get("use_hann_window", True)),
    )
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

    X_prob = np.array(scores, dtype=np.float32)
    y = np.array(labels, dtype=np.int32)
    X_fit = prob_to_logit(X_prob) if use_logits else X_prob

    # Compare logit-space vs prob-space directly on validation
    clf_prob = LogisticRegression(max_iter=1000).fit(X_prob, y)
    p_prob = clf_prob.predict_proba(X_prob)[:, 1]
    clf_logit = LogisticRegression(max_iter=1000).fit(prob_to_logit(X_prob), y)
    p_logit = clf_logit.predict_proba(prob_to_logit(X_prob))[:, 1]

    print(
        f"Validation Prob-space  | ROC-AUC={roc_auc_score(y, p_prob):.4f} | Brier={brier_score_loss(y, p_prob):.4f}"
    )
    print(
        f"Validation Logit-space | ROC-AUC={roc_auc_score(y, p_logit):.4f} | Brier={brier_score_loss(y, p_logit):.4f}"
    )

    fusion = clf_logit if use_logits else clf_prob
    probs = p_logit if use_logits else p_prob
    auc = roc_auc_score(y, probs)
    brier = brier_score_loss(y, probs)
    print(
        f"Selected fusion: {'logit-space' if use_logits else 'prob-space'} | "
        f"weights (cnn, freq, depth): {fusion.coef_[0].round(4).tolist()} | intercept: {fusion.intercept_[0]:.4f}"
    )

    fusion_path = Path(cfg["paths"]["fusion_model"])
    fusion_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(
        {
            "version": 2,
            "use_logits": use_logits,
            "feature_names": ["cnn", "freq", "depth"],
            "model": fusion,
        },
        fusion_path,
    )

    tuned = _tune_thresholds(
        y,
        probs,
        max_fpr=float(f_cfg.get("max_fpr", 0.08)),
        target_recall_min=float(f_cfg.get("target_recall_min", 0.90)),
    )
    thresholds = {
        **tuned,
        "val_roc_auc": round(float(auc), 4),
        "val_brier": round(float(brier), 4),
        "use_logits": use_logits,
    }
    with open(cfg["paths"]["thresholds_file"], "w", encoding="utf-8") as f:
        json.dump(thresholds, f, indent=2)
    print(f"Saved fusion model -> {fusion_path}")
    print(f"Saved tuned thresholds -> {cfg['paths']['thresholds_file']}: {thresholds}")


if __name__ == "__main__":
    main()
