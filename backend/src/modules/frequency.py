"""Frequency-domain analysis branch using Hann-windowed 2D FFT + color residuals.

v2 upgrades over v1:
- Uses a native-resolution center patch (when image >= patch size) before falling back
  to resize, preserving real upsampling/checkerboard artifacts.
- Applies a 2D Hann window to suppress rectangular border wrap-around leakage.
- Extracts radial mean + radial std (captures sharp periodic peaks), band ratios,
  and RGB chromatic residual (R-G, B-G) high-frequency statistics.
- Remains backward-compatible with legacy v1 37-feature ``freq_branch.joblib`` models.
"""

from __future__ import annotations

import base64
import io
from pathlib import Path
from typing import Any

import joblib
import numpy as np
from PIL import Image


def _compute_display_spectrum(image: Image.Image, size: int = 256) -> np.ndarray:
    """Compute a Hann-windowed 2D FFT log-magnitude spectrum for clean visual display."""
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
    lo, hi = float(np.percentile(mag, 2)), float(np.percentile(mag, 99.5))
    norm = np.clip((mag - lo) / (hi - lo + 1e-6), 0.0, 1.0)
    img_u8 = (norm * 255.0).astype(np.uint8)
    pil_img = Image.fromarray(img_u8, mode="L")
    buf = io.BytesIO()
    pil_img.save(buf, format="PNG")
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{b64}"


def _native_center_patch(image: Image.Image, size: int = 256) -> Image.Image:
    """Crop a native-resolution center patch if image is large enough, else resize."""
    rgb = image.convert("RGB")
    w, h = rgb.size
    if w >= size and h >= size:
        left = (w - size) // 2
        top = (h - size) // 2
        return rgb.crop((left, top, left + size, top + size))
    return rgb.resize((size, size), Image.Resampling.BICUBIC)


def _fft_log_mag(channel: np.ndarray, use_hann: bool = True) -> np.ndarray:
    c = channel.astype(np.float32)
    c = c - float(c.mean())
    if use_hann:
        h, w = c.shape
        wy = np.hanning(h).astype(np.float32)
        wx = np.hanning(w).astype(np.float32)
        c = c * np.outer(wy, wx)
    return np.log1p(np.abs(np.fft.fftshift(np.fft.fft2(c))))


def extract_frequency_features_v1(
    image: Image.Image, num_radial_bins: int = 32, size: int = 224
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Legacy v1 unwindowed 37-feature extractor for backward compatibility."""
    gray = np.asarray(image.convert("L").resize((size, size)), dtype=np.float32) / 255.0
    fft_shift = np.fft.fftshift(np.fft.fft2(gray))
    mag = np.log1p(np.abs(fft_shift))
    mag_norm = (mag - mag.mean()) / (mag.std() + 1e-6)

    h, w = mag_norm.shape
    cy, cx = h // 2, w // 2
    y, x = np.ogrid[:h, :w]
    r = np.sqrt((x - cx) ** 2 + (y - cy) ** 2)
    r_max = float(r.max())
    bins = np.linspace(0, r_max, num_radial_bins + 1)

    radial_means = np.zeros(num_radial_bins, dtype=np.float32)
    for i in range(num_radial_bins):
        mask = (r >= bins[i]) & (r < bins[i + 1])
        radial_means[i] = float(mag_norm[mask].mean()) if np.any(mask) else 0.0

    low_mask = r < (0.2 * r_max)
    mid_mask = (r >= (0.2 * r_max)) & (r < (0.6 * r_max))
    high_mask = r >= (0.6 * r_max)
    low_e = float(mag[low_mask].mean())
    mid_e = float(mag[mid_mask].mean())
    high_e = float(mag[high_mask].mean())
    ratio_high_low = high_e / (low_e + 1e-6)

    stats = np.array([low_e, mid_e, high_e, ratio_high_low, float(mag.std())], dtype=np.float32)
    return np.concatenate([radial_means, stats], axis=0), radial_means, mag


def extract_frequency_features(
    image: Image.Image,
    num_radial_bins: int = 32,
    size: int = 256,
    use_hann_window: bool = True,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Extract v2 Hann-windowed radial mean/std + spectral peak + RGB residual features."""
    patch = _native_center_patch(image, size=size)
    rgb = np.asarray(patch, dtype=np.float32) / 255.0
    gray = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]

    mag = _fft_log_mag(gray, use_hann=use_hann_window)
    mag_norm = (mag - mag.mean()) / (mag.std() + 1e-6)

    h, w = mag_norm.shape
    cy, cx = h // 2, w // 2
    y, x = np.ogrid[:h, :w]
    r = np.sqrt((x - cx) ** 2 + (y - cy) ** 2)
    r_max = float(r.max())
    bins = np.linspace(0, r_max, num_radial_bins + 1)

    radial_means = np.zeros(num_radial_bins, dtype=np.float32)
    radial_stds = np.zeros(num_radial_bins, dtype=np.float32)
    for i in range(num_radial_bins):
        mask = (r >= bins[i]) & (r < bins[i + 1])
        if np.any(mask):
            vals = mag_norm[mask]
            radial_means[i] = float(vals.mean())
            radial_stds[i] = float(vals.std())

    low_mask = r < (0.2 * r_max)
    mid_mask = (r >= (0.2 * r_max)) & (r < (0.6 * r_max))
    high_mask = r >= (0.6 * r_max)
    very_high_mask = r >= (0.8 * r_max)

    low_e = float(mag[low_mask].mean())
    mid_e = float(mag[mid_mask].mean())
    high_e = float(mag[high_mask].mean())
    very_high_e = float(mag[very_high_mask].mean())
    ratio_high_low = high_e / (low_e + 1e-6)
    ratio_mid_low = mid_e / (low_e + 1e-6)
    ratio_vhigh_high = very_high_e / (high_e + 1e-6)

    # Peak prominence in high frequencies (catches GAN/diffusion upsampling grid spikes)
    high_vals = mag_norm[high_mask]
    high_p99 = float(np.percentile(high_vals, 99)) if high_vals.size else 0.0
    high_max = float(high_vals.max()) if high_vals.size else 0.0

    # Color residual spectra (real cameras have characteristic Bayer demosaicing correlations)
    rg = rgb[:, :, 0] - rgb[:, :, 1]
    bg = rgb[:, :, 2] - rgb[:, :, 1]
    mag_rg = _fft_log_mag(rg, use_hann=use_hann_window)
    mag_bg = _fft_log_mag(bg, use_hann=use_hann_window)
    rg_high = float(mag_rg[high_mask].mean())
    bg_high = float(mag_bg[high_mask].mean())
    rg_ratio = rg_high / (float(mag_rg[low_mask].mean()) + 1e-6)
    bg_ratio = bg_high / (float(mag_bg[low_mask].mean()) + 1e-6)

    # Order stats so last 5 remain [low_e, mid_e, high_e, ratio_high_low, mag_std]
    extra_stats = np.array(
        [
            very_high_e,
            ratio_mid_low,
            ratio_vhigh_high,
            high_p99,
            high_max,
            rg_high,
            bg_high,
            rg_ratio,
            bg_ratio,
            low_e,
            mid_e,
            high_e,
            ratio_high_low,
            float(mag.std()),
        ],
        dtype=np.float32,
    )
    feats = np.concatenate([radial_means, radial_stds, extra_stats], axis=0)
    return feats, radial_means, mag


class FrequencyBranch:
    """Wrapper around the trained frequency-domain classifier (supports v1 and v2 artifacts)."""

    def __init__(
        self,
        model_path: str | Path | None = None,
        num_radial_bins: int = 32,
        native_patch_size: int = 256,
        use_hann_window: bool = True,
    ):
        self.num_radial_bins = num_radial_bins
        self.native_patch_size = native_patch_size
        self.use_hann_window = use_hann_window
        self.model: Any = None
        self.version = 2
        self.loaded = False
        if model_path and Path(model_path).exists():
            obj = joblib.load(model_path)
            if isinstance(obj, dict) and "model" in obj:
                self.model = obj["model"]
                self.version = int(obj.get("version", 2))
                self.num_radial_bins = int(obj.get("num_radial_bins", num_radial_bins))
                self.native_patch_size = int(obj.get("native_patch_size", native_patch_size))
                self.use_hann_window = bool(obj.get("use_hann_window", use_hann_window))
            else:
                self.model = obj
                n_in = getattr(obj, "n_features_in_", num_radial_bins + 5)
                self.version = 1 if n_in == (num_radial_bins + 5) else 2
            self.loaded = True

    def score(self, image: Image.Image) -> tuple[float, dict[str, Any]]:
        if self.version == 1:
            feats, radial_means, _mag = extract_frequency_features_v1(
                image, num_radial_bins=self.num_radial_bins
            )
        else:
            feats, radial_means, _mag = extract_frequency_features(
                image,
                num_radial_bins=self.num_radial_bins,
                size=self.native_patch_size,
                use_hann_window=self.use_hann_window,
            )

        low_e, mid_e, high_e, high_low_ratio, mag_std = (float(x) for x in feats[-5:])
        if self.loaded and self.model is not None:
            prob = float(self.model.predict_proba(feats.reshape(1, -1))[0, 1])
            note = (
                "Trained v2 Hann-windowed RGB+FFT classifier score."
                if self.version >= 2
                else "Trained v1 2D FFT spectral classifier score."
            )
        else:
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
            "feature_version": self.version,
            "summary": note,
        }
