"""Monocular depth-consistency branch using MiDaS_small.

v2 upgrades over v1:
- Adds depth quantiles, center-vs-border depth contrast, Sobel edge ratio,
  and multi-scale depth-vs-image edge agreement.
- Remains backward-compatible with legacy v1 6-feature ``depth_branch.joblib`` models.
"""

from __future__ import annotations

import base64
from pathlib import Path
from typing import Any

import cv2
import joblib
import numpy as np
import torch
from PIL import Image


def depth_to_base64_png(depth_map: np.ndarray, max_side: int = 512) -> str:
    """Normalize a 2D MiDaS depth map, apply INFERNO colormap, and encode as PNG data URI."""
    d = depth_map.astype(np.float32)
    d = (d - d.min()) / (d.max() - d.min() + 1e-6)
    h, w = d.shape
    scale = min(1.0, max_side / max(h, w))
    if scale < 1.0:
        d = cv2.resize(d, (max(1, int(w * scale)), max(1, int(h * scale))), interpolation=cv2.INTER_AREA)
    gray_u8 = np.clip(d * 255.0, 0, 255).astype(np.uint8)
    colored_bgr = cv2.applyColorMap(gray_u8, cv2.COLORMAP_INFERNO)
    ok, buf = cv2.imencode(".png", colored_bgr)
    if not ok:
        return ""
    b64 = base64.b64encode(buf.tobytes()).decode("ascii")
    return f"data:image/png;base64,{b64}"


def _safe_corr(a: np.ndarray, b: np.ndarray) -> float:
    af = a.ravel()
    bf = b.ravel()
    if af.std() > 1e-6 and bf.std() > 1e-6:
        val = float(np.corrcoef(af, bf)[0, 1])
        return val if np.isfinite(val) else 0.0
    return 0.0


def compute_depth_stats_v1(depth_map: np.ndarray, image: Image.Image) -> np.ndarray:
    """Legacy v1 6-feature depth statistics."""
    depth = depth_map.astype(np.float32)
    depth = (depth - depth.min()) / (depth.max() - depth.min() + 1e-6)

    gray = np.asarray(image.convert("L").resize((depth.shape[1], depth.shape[0])), dtype=np.float32) / 255.0

    gx_d = cv2.Sobel(depth, cv2.CV_32F, 1, 0, ksize=3)
    gy_d = cv2.Sobel(depth, cv2.CV_32F, 0, 1, ksize=3)
    grad_d = np.sqrt(gx_d ** 2 + gy_d ** 2)

    gx_i = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
    gy_i = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
    grad_i = np.sqrt(gx_i ** 2 + gy_i ** 2)

    depth_mean = float(depth.mean())
    depth_std = float(depth.std())
    grad_mean = float(grad_d.mean())
    grad_std = float(grad_d.std())
    lap_var = float(cv2.Laplacian(depth, cv2.CV_32F).var())
    edge_corr = _safe_corr(grad_d, grad_i)
    return np.array([depth_mean, depth_std, grad_mean, grad_std, lap_var, edge_corr], dtype=np.float32)


def compute_depth_stats(depth_map: np.ndarray, image: Image.Image) -> np.ndarray:
    """Extract v2 richer geometric consistency statistics comparing depth against image edges."""
    depth = depth_map.astype(np.float32)
    depth = (depth - depth.min()) / (depth.max() - depth.min() + 1e-6)
    h, w = depth.shape
    gray = np.asarray(image.convert("L").resize((w, h)), dtype=np.float32) / 255.0

    gx_d = cv2.Sobel(depth, cv2.CV_32F, 1, 0, ksize=3)
    gy_d = cv2.Sobel(depth, cv2.CV_32F, 0, 1, ksize=3)
    grad_d = np.sqrt(gx_d ** 2 + gy_d ** 2)

    gx_i = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
    gy_i = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
    grad_i = np.sqrt(gx_i ** 2 + gy_i ** 2)

    # Smoothness & multi-scale edge agreement
    depth_mean = float(depth.mean())
    depth_std = float(depth.std())
    grad_mean = float(grad_d.mean())
    grad_std = float(grad_d.std())
    lap = cv2.Laplacian(depth, cv2.CV_32F)
    lap_var = float(lap.var())
    lap_p95 = float(np.percentile(np.abs(lap), 95))
    edge_corr = _safe_corr(grad_d, grad_i)

    # Downscaled coarse edge correlation (ignores fine texture noise)
    ch, cw = max(8, h // 4), max(8, w // 4)
    gd_small = cv2.resize(grad_d, (cw, ch), interpolation=cv2.INTER_AREA)
    gi_small = cv2.resize(grad_i, (cw, ch), interpolation=cv2.INTER_AREA)
    coarse_edge_corr = _safe_corr(gd_small, gi_small)

    # Depth distribution quantiles
    q10, q25, q50, q75, q90 = (float(v) for v in np.percentile(depth, [10, 25, 50, 75, 90]))
    iqr = q75 - q25

    # Center vs border depth contrast (AI portraits/objects often exhibit artificial bokeh depth falloff)
    cy0, cy1 = h // 4, 3 * h // 4
    cx0, cx1 = w // 4, 3 * w // 4
    center = depth[cy0:cy1, cx0:cx1]
    border_mask = np.ones((h, w), dtype=bool)
    border_mask[cy0:cy1, cx0:cx1] = False
    center_mean = float(center.mean()) if center.size else depth_mean
    border_mean = float(depth[border_mask].mean()) if border_mask.any() else depth_mean
    center_border_diff = center_mean - border_mean

    # Edge energy ratio (depth edges vs image edges)
    grad_ratio = grad_mean / (float(grad_i.mean()) + 1e-6)

    return np.array(
        [
            depth_mean,
            depth_std,
            grad_mean,
            grad_std,
            lap_var,
            edge_corr,
            coarse_edge_corr,
            lap_p95,
            q10,
            q25,
            q50,
            q75,
            q90,
            iqr,
            center_border_diff,
            grad_ratio,
        ],
        dtype=np.float32,
    )


class DepthBranch:
    """Wrapper around MiDaS_small + trained depth consistency classifier (supports v1 and v2)."""

    def __init__(
        self,
        model_path: str | Path | None = None,
        midas_model_type: str = "MiDaS_small",
        device: str = "cpu",
        enable_midas: bool = True,
    ):
        self.device = device
        self.midas_model_type = midas_model_type
        self.classifier: Any = None
        self.version = 2
        self.classifier_loaded = False
        self.midas: Any = None
        self.midas_transform: Any = None
        self.midas_loaded = False

        if model_path and Path(model_path).exists():
            obj = joblib.load(model_path)
            if isinstance(obj, dict) and "model" in obj:
                self.classifier = obj["model"]
                self.version = int(obj.get("version", 2))
            else:
                self.classifier = obj
                n_in = getattr(obj, "n_features_in_", 6)
                self.version = 1 if n_in == 6 else 2
            self.classifier_loaded = True

        if enable_midas:
            self._try_load_midas()

    def _try_load_midas(self) -> None:
        try:
            if not hasattr(torch.jit, "script"):
                torch.jit.script = lambda fn=None, *a, **kw: fn if fn is not None else (lambda f: f)
            torch.hub._validate_not_a_forked_repo = lambda a, b, c: True
            trust_list = torch.hub.get_dir() + "/trusted_list"
            Path(trust_list).parent.mkdir(parents=True, exist_ok=True)
            with open(trust_list, "a+", encoding="utf-8") as f:
                f.seek(0)
                existing = f.read()
                for repo in ("intel-isl_MiDaS", "rwightman_gen-efficientnet-pytorch"):
                    if repo not in existing:
                        f.write(repo + "\n")

            self.midas = torch.hub.load("intel-isl/MiDaS", self.midas_model_type, trust_repo=True)
            self.midas.to(self.device).eval()
            midas_transforms = torch.hub.load("intel-isl/MiDaS", "transforms", trust_repo=True)
            self.midas_transform = (
                midas_transforms.small_transform
                if "small" in self.midas_model_type.lower()
                else midas_transforms.dpt_transform
            )
            self.midas_loaded = True
        except Exception as exc:
            print(f"[WARN] MiDaS failed to load: {exc}")
            self.midas_loaded = False

    def estimate_depth(self, image: Image.Image) -> np.ndarray | None:
        if not self.midas_loaded or self.midas is None or self.midas_transform is None:
            return None
        img_rgb = np.asarray(image.convert("RGB"))
        input_batch = self.midas_transform(img_rgb).to(self.device)
        with torch.no_grad():
            pred = self.midas(input_batch)
            pred = torch.nn.functional.interpolate(
                pred.unsqueeze(1),
                size=img_rgb.shape[:2],
                mode="bicubic",
                align_corners=False,
            ).squeeze()
        return pred.cpu().numpy()

    def score(self, image: Image.Image) -> tuple[float, dict[str, Any]]:
        if not self.midas_loaded:
            return 0.5, {
                "score": 0.5,
                "edge_agreement": None,
                "midas_loaded": False,
                "model_loaded": self.classifier_loaded,
                "summary": "MiDaS not loaded; returning neutral score (0.5).",
            }

        depth_map = self.estimate_depth(image)
        if depth_map is None:
            return 0.5, {
                "score": 0.5,
                "edge_agreement": None,
                "midas_loaded": False,
                "model_loaded": self.classifier_loaded,
                "summary": "Depth estimation failed; returning neutral score (0.5).",
            }

        feats = (
            compute_depth_stats_v1(depth_map, image)
            if self.version == 1
            else compute_depth_stats(depth_map, image)
        )
        depth_mean, depth_std, grad_mean, grad_std, lap_var, edge_corr = (
            float(x) for x in feats[:6]
        )
        if self.classifier_loaded and self.classifier is not None:
            prob = float(self.classifier.predict_proba(feats.reshape(1, -1))[0, 1])
            note = (
                "Trained v2 MiDaS depth-consistency classifier score."
                if self.version >= 2
                else "Trained MiDaS depth-consistency classifier score."
            )
        else:
            prob = 0.5
            note = "Depth map computed; awaiting trained depth_branch.joblib."

        return prob, {
            "score": round(prob, 4),
            "edge_agreement": round(edge_corr, 4),
            "stats": {
                "mean": round(depth_mean, 3),
                "std": round(depth_std, 3),
                "grad_mean": round(grad_mean, 3),
                "grad_std": round(grad_std, 3),
                "laplacian_var": round(lap_var, 4),
            },
            "depth_map_image": depth_to_base64_png(depth_map),
            "midas_loaded": True,
            "model_loaded": self.classifier_loaded,
            "feature_version": self.version,
            "summary": note,
        }
