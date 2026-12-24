"""Monocular depth-consistency branch using MiDaS_small (optional heavy load).

Computes depth smoothness and depth-vs-image-edge agreement statistics, then
feeds them to a lightweight scikit-learn classifier.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import cv2
import joblib
import numpy as np
import torch
from PIL import Image


def compute_depth_stats(depth_map: np.ndarray, image: Image.Image) -> np.ndarray:
    """Extract consistency statistics comparing predicted depth against image edges."""
    depth = depth_map.astype(np.float32)
    depth = (depth - depth.min()) / (depth.max() - depth.min() + 1e-6)

    gray = np.asarray(image.convert("L").resize((depth.shape[1], depth.shape[0])), dtype=np.float32) / 255.0

    # Gradients of depth and grayscale image
    gx_d = cv2.Sobel(depth, cv2.CV_32F, 1, 0, ksize=3)
    gy_d = cv2.Sobel(depth, cv2.CV_32F, 0, 1, ksize=3)
    grad_d = np.sqrt(gx_d ** 2 + gy_d ** 2)

    gx_i = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
    gy_i = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
    grad_i = np.sqrt(gx_i ** 2 + gy_i ** 2)

    # Smoothness & edge agreement
    depth_mean = float(depth.mean())
    depth_std = float(depth.std())
    grad_mean = float(grad_d.mean())
    grad_std = float(grad_d.std())
    lap_var = float(cv2.Laplacian(depth, cv2.CV_32F).var())

    # Correlation between image edges and depth discontinuities
    g_d_flat = grad_d.ravel()
    g_i_flat = grad_i.ravel()
    if g_d_flat.std() > 1e-6 and g_i_flat.std() > 1e-6:
        edge_corr = float(np.corrcoef(g_d_flat, g_i_flat)[0, 1])
    else:
        edge_corr = 0.0

    return np.array([depth_mean, depth_std, grad_mean, grad_std, lap_var, edge_corr], dtype=np.float32)


class DepthBranch:
    """Wrapper around MiDaS_small + trained depth consistency classifier."""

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
        self.classifier_loaded = False
        self.midas: Any = None
        self.midas_transform: Any = None
        self.midas_loaded = False

        if model_path and Path(model_path).exists():
            self.classifier = joblib.load(model_path)
            self.classifier_loaded = True

        if enable_midas:
            self._try_load_midas()

    def _try_load_midas(self) -> None:
        try:
            # Avoid interactive (y/N) prompt in Docker/Cloud Run when MiDaS pulls rwightman/gen-efficientnet-pytorch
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

        feats = compute_depth_stats(depth_map, image)
        edge_corr = float(feats[-1])
        if self.classifier_loaded and self.classifier is not None:
            prob = float(self.classifier.predict_proba(feats.reshape(1, -1))[0, 1])
            note = "Trained MiDaS depth-consistency classifier score."
        else:
            prob = 0.5
            note = "Depth map computed; awaiting trained depth_branch.joblib."

        return prob, {
            "score": round(prob, 4),
            "edge_agreement": round(edge_corr, 4),
            "midas_loaded": True,
            "model_loaded": self.classifier_loaded,
            "summary": note,
        }
