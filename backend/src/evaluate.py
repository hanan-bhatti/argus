"""Comprehensive evaluation for Argus: ablation, calibration, bootstrap CIs, per-generator & unseen tests."""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

import numpy as np
import torch
import yaml
from PIL import Image
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from tqdm import tqdm

from src.data.transforms import get_eval_transforms
from src.modules.cnn_model import load_cnn_model
from src.modules.depth import DepthBranch
from src.modules.frequency import FrequencyBranch
from src.modules.fusion import FusionModel


def _expected_calibration_error(y_true: np.ndarray, y_prob: np.ndarray, n_bins: int = 10) -> float:
    bins = np.linspace(0.0, 1.0, n_bins + 1)
    ece = 0.0
    n = len(y_true)
    if n == 0:
        return 0.0
    for i in range(n_bins):
        lo, hi = bins[i], bins[i + 1]
        mask = (y_prob >= lo) & (y_prob < hi if i < n_bins - 1 else y_prob <= hi)
        if np.any(mask):
            acc = float(y_true[mask].mean())
            conf = float(y_prob[mask].mean())
            ece += (float(mask.sum()) / n) * abs(acc - conf)
    return float(ece)


def _recall_at_fpr(y_true: np.ndarray, y_prob: np.ndarray, target_fpr: float) -> float:
    if len(np.unique(y_true)) < 2:
        return 0.0
    fpr, tpr, _ = roc_curve(y_true, y_prob)
    valid = np.where(fpr <= target_fpr)[0]
    return float(tpr[valid[-1]]) if valid.size > 0 else 0.0


def _bootstrap_ci(
    y_true: np.ndarray, y_prob: np.ndarray, metric_fn, n_boot: int = 300, seed: int = 42
) -> list[float]:
    rng = np.random.default_rng(seed)
    n = len(y_true)
    vals = []
    for _ in range(n_boot):
        idx = rng.integers(0, n, size=n)
        yt = y_true[idx]
        if len(np.unique(yt)) < 2:
            continue
        vals.append(float(metric_fn(yt, y_prob[idx])))
    if not vals:
        return [0.0, 0.0]
    lo, hi = np.percentile(vals, [2.5, 97.5])
    return [round(float(lo), 4), round(float(hi), 4)]


def _compute_metrics(
    y_true: np.ndarray,
    y_prob: np.ndarray,
    threshold: float = 0.5,
    with_ci: bool = False,
) -> dict:
    y_pred = (y_prob >= threshold).astype(int)
    has_both = len(np.unique(y_true)) > 1
    out = {
        "threshold": round(float(threshold), 4),
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "precision": round(float(precision_score(y_true, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, y_pred, zero_division=0)), 4),
        "f1": round(float(f1_score(y_true, y_pred, zero_division=0)), 4),
        "roc_auc": round(float(roc_auc_score(y_true, y_prob)), 4) if has_both else None,
        "pr_auc": round(float(average_precision_score(y_true, y_prob)), 4) if has_both else None,
        "recall_at_5pct_fpr": round(_recall_at_fpr(y_true, y_prob, 0.05), 4),
        "recall_at_1pct_fpr": round(_recall_at_fpr(y_true, y_prob, 0.01), 4),
        "brier_score": round(float(brier_score_loss(y_true, y_prob)), 4),
        "ece": round(_expected_calibration_error(y_true, y_prob), 4),
        "confusion_matrix": confusion_matrix(y_true, y_pred).tolist(),
    }
    if with_ci and has_both:
        out["roc_auc_95ci"] = _bootstrap_ci(y_true, y_prob, roc_auc_score)
        out["recall_95ci"] = _bootstrap_ci(
            y_true, y_prob, lambda yt, yp: recall_score(yt, (yp >= threshold).astype(int), zero_division=0)
        )
    return out


def eval_split(csv_path: Path, cnn, freq, depth, fusion, transform, device, tuned_thresh: float) -> dict | None:
    if not csv_path.exists():
        print(f"[WARN] Split CSV not found: {csv_path}")
        return None

    y_true, gens = [], []
    p_cnn, p_freq, p_depth, p_hybrid = [], [], [], []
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
                gens.append(row.get("generator", "unknown"))
                p_cnn.append(s_cnn)
                p_freq.append(s_freq)
                p_depth.append(s_depth)
                p_hybrid.append(s_hyb)
        except Exception:
            continue

    yt = np.array(y_true)
    pc = np.array(p_cnn)
    pf = np.array(p_freq)
    pd_ = np.array(p_depth)
    ph = np.array(p_hybrid)
    gens_arr = np.array(gens)

    per_generator: dict[str, dict] = {}
    unique_gens = sorted(set(gens))
    if len(unique_gens) > 1:
        for g in unique_gens:
            mask = gens_arr == g
            if mask.sum() < 10:
                continue
            per_generator[g] = {
                "num_samples": int(mask.sum()),
                "cnn_only": _compute_metrics(yt[mask], pc[mask], threshold=0.5),
                "argus_hybrid": _compute_metrics(yt[mask], ph[mask], threshold=0.5),
            }

    return {
        "num_samples": int(len(yt)),
        "cnn_only_baseline": _compute_metrics(yt, pc, threshold=0.5, with_ci=True),
        "freq_only": _compute_metrics(yt, pf, threshold=0.5),
        "depth_only": _compute_metrics(yt, pd_, threshold=0.5),
        "argus_hybrid": _compute_metrics(yt, ph, threshold=0.5, with_ci=True),
        "argus_hybrid_tuned": _compute_metrics(yt, ph, threshold=tuned_thresh, with_ci=True),
        "per_generator": per_generator,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate Argus on seen & all unseen test splits.")
    parser.add_argument("--config", type=str, default="configs/config.yaml")
    parser.add_argument("--skip-depth", action="store_true")
    args = parser.parse_args()

    with open(args.config, "r", encoding="utf-8") as f:
        cfg = yaml.safe_load(f)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    transform = get_eval_transforms(cfg["dataset"]["image_size"])
    t_cfg = cfg["training"]["cnn"]
    cnn, _ = load_cnn_model(
        cfg["paths"]["cnn_checkpoint"],
        device=device,
        dropout=float(t_cfg.get("dropout", 0.3)),
        backbone_name=t_cfg.get("backbone", "convnext_tiny"),
        fallback_checkpoint_path=cfg["paths"].get("legacy_cnn_checkpoint"),
    )
    freq_cfg = cfg["branches"]["frequency"]
    freq = FrequencyBranch(
        cfg["paths"]["freq_model"],
        num_radial_bins=int(freq_cfg.get("num_radial_bins", 32)),
        native_patch_size=int(freq_cfg.get("native_patch_size", 256)),
        use_hann_window=bool(freq_cfg.get("use_hann_window", True)),
    )
    depth = DepthBranch(
        cfg["paths"]["depth_model"],
        cfg["branches"]["depth"]["midas_model_type"],
        device=str(device),
        enable_midas=not args.skip_depth,
    )
    fusion = FusionModel(cfg["paths"]["fusion_model"], cfg["paths"]["thresholds_file"])
    tuned_thresh = float(getattr(fusion, "t_decision", 0.50))

    manifests = Path(cfg["paths"]["manifests_dir"])
    report: dict[str, dict | None] = {
        "backbone": cnn.backbone_name,
        "fusion_use_logits": fusion.use_logits,
        "tuned_threshold": tuned_thresh,
        "seen_test": eval_split(manifests / "test_seen.csv", cnn, freq, depth, fusion, transform, device, tuned_thresh),
    }

    # Auto-evaluate every test_unseen_*.csv manifest present
    for unseen_csv in sorted(manifests.glob("test_unseen_*.csv")):
        key = unseen_csv.stem.replace("test_", "")
        report[key] = eval_split(unseen_csv, cnn, freq, depth, fusion, transform, device, tuned_thresh)

    out_path = Path(cfg["paths"]["eval_report"])
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    print(json.dumps(report, indent=2))
    print(f"Saved evaluation report -> {out_path}")


if __name__ == "__main__":
    main()
