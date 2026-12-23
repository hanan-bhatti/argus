"""Logistic regression fusion and inconclusive-band verdict logic."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import joblib
import numpy as np


class FusionModel:
    """Combines (s_cnn, s_freq, s_depth) into a single probability & verdict."""

    def __init__(
        self,
        model_path: str | Path | None = None,
        thresholds_path: str | Path | None = None,
        default_t_low: float = 0.35,
        default_t_high: float = 0.65,
    ):
        self.model: Any = None
        self.loaded = False
        self.t_low = default_t_low
        self.t_high = default_t_high

        if model_path and Path(model_path).exists():
            self.model = joblib.load(model_path)
            self.loaded = True

        if thresholds_path and Path(thresholds_path).exists():
            with open(thresholds_path, "r", encoding="utf-8") as f:
                data = json.load(f)
            self.t_low = float(data.get("t_low", default_t_low))
            self.t_high = float(data.get("t_high", default_t_high))

    def predict_proba(self, s_cnn: float, s_freq: float, s_depth: float) -> float:
        if self.loaded and self.model is not None:
            x = np.array([[s_cnn, s_freq, s_depth]], dtype=np.float32)
            return float(self.model.predict_proba(x)[0, 1])
        # Simple weighted fallback before fusion_model.joblib is trained
        return float(np.clip(0.65 * s_cnn + 0.25 * s_freq + 0.10 * s_depth, 0.0, 1.0))

    def verdict(self, prob: float) -> str:
        if prob >= self.t_high:
            return "likely_ai_generated"
        if prob <= self.t_low:
            return "likely_real"
        return "inconclusive"

    def combine(self, s_cnn: float, s_freq: float, s_depth: float) -> dict[str, Any]:
        prob = self.predict_proba(s_cnn, s_freq, s_depth)
        label = self.verdict(prob)
        return {
            "probability_ai": round(prob, 4),
            "verdict": label,
            "thresholds": {"t_low": self.t_low, "t_high": self.t_high},
            "model_loaded": self.loaded,
        }
