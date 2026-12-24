"""Frequency-domain analysis branch using 2D FFT log-magnitude spectrum.

Extracts a compact radial spectral profile + global spectral statistics, then
scores the feature vector with a trained scikit-learn classifier (or a simple
heuristic fallback when no trained model file exists yet).
"""

from __future__ import annotations

import base64
from pathlib import Path
from typing import Any

import joblib
import numpy as np
from PIL import Image


def _compute_display_spectrum(image: Image.Image, size: int = 256) -> np.ndarray:
    """Compute a Hann-windowed 2D FFT log-magnitude spectrum for clean visual display.

    Windowing removes the artificial '+' cross caused by rectangular image border wrap-around,
    without altering the unwindowed features fed into the trained classifier.
    """
    gray = np.asarray(image.convert("L").resize((size, size)), dtype=np.float32) / 255.0
    gray = gray - float(gray.mean())
    wy = np.hanning(size).astype(np.float32)
    wx = np.hanning(size).astype(np.float32)
    window = np.outer(wy, wx)
    fft = np.fft.fft2(gray * window)
    fft_shift = np.fft.fftshift(fft)
    return np.log1p(np.abs(fft_shift))


def _spectrum_to_base64_png(mag: np.ndarray) -> str:
    """Normalize a 2D log-magnitude FFT array and encode as a grayscale PNG data URI."""
    import io

    lo, hi = float(np.percentile(mag, 2)), float(np.percentile(mag, 99.5))
    norm = np.clip((mag - lo) / (hi - lo + 1e-6), 0.0, 1.0)
    img_u8 = (norm * 255.0).astype(np.uint8)
    pil_img = Image.fromarray(img_u8, mode="L")
    buf = io.BytesIO()
    pil_img.save(buf, format="PNG")
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{b64}"


def extract_frequency_features(
    image: Image.Image, num_radial_bins: int = 32, size: int = 224
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Compute log-magnitude 2D FFT radial profile, summary statistics, and spectrum array."""
    gray = np.asarray(image.convert("L").resize((size, size)), dtype=np.float32) / 255.0
    fft = np.fft.fft2(gray)
    fft_shift = np.fft.fftshift(fft)
    mag = np.log1p(np.abs(fft_shift))

    # Normalize spectrum to zero mean / unit std for robustness
    mag_norm = (mag - mag.mean()) / (mag.std() + 1e-6)

    h, w = mag_norm.shape
    cy, cx = h // 2, w // 2
    y, x = np.ogrid[:h, :w]
    r = np.sqrt((x - cx) ** 2 + (y - cy) ** 2)
    r_max = r.max()
    bins = np.linspace(0, r_max, num_radial_bins + 1)

    radial_means = np.zeros(num_radial_bins, dtype=np.float32)
    for i in range(num_radial_bins):
        mask = (r >= bins[i]) & (r < bins[i + 1])
        radial_means[i] = float(mag_norm[mask].mean()) if np.any(mask) else 0.0

    # Extra high-frequency vs low-frequency energy stats
    low_mask = r < (0.2 * r_max)
    mid_mask = (r >= (0.2 * r_max)) & (r < (0.6 * r_max))
    high_mask = r >= (0.6 * r_max)
    low_e = float(mag[low_mask].mean())
    mid_e = float(mag[mid_mask].mean())
    high_e = float(mag[high_mask].mean())
    ratio_high_low = high_e / (low_e + 1e-6)

    stats = np.array([low_e, mid_e, high_e, ratio_high_low, float(mag.std())], dtype=np.float32)
    return np.concatenate([radial_means, stats], axis=0), radial_means, mag


class FrequencyBranch:
    """Wrapper around the trained frequency-domain classifier."""

    def __init__(self, model_path: str | Path | None = None, num_radial_bins: int = 32):
        self.num_radial_bins = num_radial_bins
        self.model: Any = None
        self.loaded = False
        if model_path and Path(model_path).exists():
            self.model = joblib.load(model_path)
            self.loaded = True

    def score(self, image: Image.Image) -> tuple[float, dict[str, Any]]:
        feats, radial_means, mag = extract_frequency_features(
            image, num_radial_bins=self.num_radial_bins
        )
        low_e, mid_e, high_e, high_low_ratio, mag_std = (float(x) for x in feats[-5:])
        if self.loaded and self.model is not None:
            prob = float(self.model.predict_proba(feats.reshape(1, -1))[0, 1])
            note = "Trained 2D FFT spectral classifier score."
        else:
            # Neutral fallback until trained model is loaded
            prob = float(np.clip(0.5 + (high_low_ratio - 0.55) * 0.4, 0.05, 0.95))
            note = "Heuristic fallback (trained freq_branch.joblib not loaded)."
        return prob, {
            "score": round(prob, 4),
            "high_to_low_energy_ratio": round(high_low_ratio, 4),
            "energy": {
                "low": round(low_e, 3),
                "mid": round(mid_e, 3),
                "high": round(high_e, 3),
                "std": round(mag_std, 3),
            },
            "radial_profile": [round(float(v), 3) for v in radial_means],
            "spectrum_image": _spectrum_to_base64_png(_compute_display_spectrum(image)),
            "model_loaded": self.loaded,
            "summary": note,
        }
