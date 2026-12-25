"""Logistic regression fusion (logit-space v2 + probability-space v1 fallback) and verdict logic."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import joblib
import numpy as np


def prob_to_logit(p: float | np.ndarray, eps: float = 1e-4) -> float | np.ndarray:
    """Safely convert probability in [0, 1] to log-odds (logit)."""
    clipped = np.clip(p, eps, 1.0 - eps)
    return np.log(clipped / (1.0 - clipped))


class FusionModel:
    """Combines (s_cnn, s_freq, s_depth) into a calibrated probability & verdict."""

    def __init__(
        self,
        model_path: str | Path | None = None,
        thresholds_path: str | Path | None = None,
        default_t_low: float = 0.30,
        default_t_high: float = 0.60,
        use_logits: bool = True,
    ):
        self.model: Any = None
        self.loaded = False
        self.use_logits = use_logits
        self.t_low = default_t_low
        self.t_high = default_t_high
        self.t_decision = 0.50

        if model_path and Path(model_path).exists():
            obj = joblib.load(model_path)
            if isinstance(obj, dict) and "model" in obj:
                self.model = obj["model"]
                self.use_logits = bool(obj.get("use_logits", True))
            else:
                # Legacy v1 probability-space LogisticRegression
                self.model = obj
                self.use_logits = False
            self.loaded = True

        if thresholds_path and Path(thresholds_path).exists():
            with open(thresholds_path, "r", encoding="utf-8") as f:
                data = json.load(f)
            self.t_low = float(data.get("t_low", default_t_low))
            self.t_high = float(data.get("t_high", default_t_high))
            self.t_decision = float(data.get("t_decision", 0.50))

    def _featurize(self, s_cnn: float, s_freq: float, s_depth: float) -> np.ndarray:
        x = np.array([[s_cnn, s_freq, s_depth]], dtype=np.float32)
        return prob_to_logit(x) if self.use_logits else x

    def predict_proba(self, s_cnn: float, s_freq: float, s_depth: float) -> float:
        if self.loaded and self.model is not None:
            x = self._featurize(s_cnn, s_freq, s_depth)
            return float(self.model.predict_proba(x)[0, 1])
        return float(np.clip(0.65 * s_cnn + 0.25 * s_freq + 0.10 * s_depth, 0.0, 1.0))

    def verdict(self, prob: float) -> str:
        if prob >= self.t_high:
            return "likely_ai_generated"
        if prob <= self.t_low:
            return "likely_real"
        return "inconclusive"

    def get_params(self) -> dict[str, float]:
        if self.loaded and self.model is not None and hasattr(self.model, "coef_"):
            coef = self.model.coef_[0]
            intercept = float(self.model.intercept_[0])
            return {
                "intercept": round(intercept, 4),
                "w_cnn": round(float(coef[0]), 4),
                "w_freq": round(float(coef[1]), 4),
                "w_depth": round(float(coef[2]), 4),
            }
        return {"intercept": -2.0, "w_cnn": 2.6, "w_freq": 1.0, "w_depth": 0.4}

    def combine(self, s_cnn: float, s_freq: float, s_depth: float) -> dict[str, Any]:
        prob = self.predict_proba(s_cnn, s_freq, s_depth)
        label = self.verdict(prob)
        params = self.get_params()
        if self.loaded and self.model is not None and hasattr(self.model, "decision_function"):
            x = self._featurize(s_cnn, s_freq, s_depth)
            logit_z = float(self.model.decision_function(x)[0])
        else:
            logit_z = float(prob_to_logit(prob, eps=1e-5))
        return {
            "probability_ai": round(prob, 4),
            "logit_z": round(logit_z, 4),
            "weights": params,
            "verdict": label,
            "thresholds": {"t_low": self.t_low, "t_high": self.t_high},
            "use_logits": self.use_logits,
            "model_loaded": self.loaded,
        }
