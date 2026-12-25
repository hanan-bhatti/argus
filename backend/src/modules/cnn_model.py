"""Configurable vision backbone binary classifier for Argus.

Supports torchvision EfficientNet-B0 (legacy default), ConvNeXt-Tiny/Small
(stronger cross-generator generalization while remaining fast on Cloud Run CPU),
and any timm CNN backbone via ``backbone=...``.
"""

from __future__ import annotations

from pathlib import Path

import torch
import torch.nn as nn
from torchvision.models import (
    ConvNeXt_Small_Weights,
    ConvNeXt_Tiny_Weights,
    EfficientNet_B0_Weights,
    convnext_small,
    convnext_tiny,
    efficientnet_b0,
)


class ArgusCNN(nn.Module):
    """Fine-tuned CNN backbone with a single-logit binary classification head."""

    def __init__(
        self,
        backbone_name: str = "convnext_tiny",
        pretrained: bool = True,
        dropout: float = 0.3,
    ):
        super().__init__()
        self.backbone_name = backbone_name.lower()

        if self.backbone_name == "efficientnet_b0":
            weights = EfficientNet_B0_Weights.DEFAULT if pretrained else None
            backbone = efficientnet_b0(weights=weights)
            in_features = backbone.classifier[1].in_features
            backbone.classifier = nn.Sequential(
                nn.Dropout(p=dropout),
                nn.Linear(in_features, 1),
            )
            self.backbone = backbone
            self._target_layer = self.backbone.features[-1]
            self._is_timm = False

        elif self.backbone_name == "convnext_tiny":
            weights = ConvNeXt_Tiny_Weights.DEFAULT if pretrained else None
            backbone = convnext_tiny(weights=weights)
            in_features = backbone.classifier[2].in_features
            # Preserve LayerNorm2d + Flatten before our dropout + linear head
            backbone.classifier = nn.Sequential(
                backbone.classifier[0],
                backbone.classifier[1],
                nn.Dropout(p=dropout),
                nn.Linear(in_features, 1),
            )
            self.backbone = backbone
            self._target_layer = self.backbone.features[-1]
            self._is_timm = False

        elif self.backbone_name == "convnext_small":
            weights = ConvNeXt_Small_Weights.DEFAULT if pretrained else None
            backbone = convnext_small(weights=weights)
            in_features = backbone.classifier[2].in_features
            backbone.classifier = nn.Sequential(
                backbone.classifier[0],
                backbone.classifier[1],
                nn.Dropout(p=dropout),
                nn.Linear(in_features, 1),
            )
            self.backbone = backbone
            self._target_layer = self.backbone.features[-1]
            self._is_timm = False

        else:
            import timm

            self.backbone = timm.create_model(
                backbone_name,
                pretrained=pretrained,
                num_classes=1,
                drop_rate=dropout,
            )
            self._is_timm = True
            self._target_layer = _find_last_conv(self.backbone)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        """Return raw logit of shape (B, 1)."""
        out = self.backbone(x)
        if out.ndim == 1:
            out = out.unsqueeze(-1)
        return out

    def predict_proba(self, x: torch.Tensor) -> torch.Tensor:
        """Return probability of being AI-generated in [0, 1]."""
        return torch.sigmoid(self.forward(x))

    @property
    def target_layer(self) -> nn.Module:
        """Last convolutional block used for Grad-CAM."""
        return self._target_layer


def _find_last_conv(module: nn.Module) -> nn.Module:
    last_conv: nn.Module | None = None
    for m in module.modules():
        if isinstance(m, nn.Conv2d):
            last_conv = m
    if last_conv is None:
        raise ValueError("Could not locate a Conv2d layer for Grad-CAM in the selected backbone.")
    return last_conv


def load_cnn_model(
    checkpoint_path: str | Path | None = None,
    device: str | torch.device = "cpu",
    dropout: float = 0.3,
    backbone_name: str = "convnext_tiny",
    fallback_checkpoint_path: str | Path | None = None,
) -> tuple[ArgusCNN, bool]:
    """Load trained ArgusCNN if checkpoint exists, supporting both v2 bundles and legacy state dicts.

    Falls back to ``fallback_checkpoint_path`` (e.g., ``efficientnet_b0_best.pt``)
    if the primary v2 checkpoint has not been trained yet.
    """
    candidates: list[Path] = []
    if checkpoint_path:
        candidates.append(Path(checkpoint_path))
    if fallback_checkpoint_path:
        candidates.append(Path(fallback_checkpoint_path))

    for ckpt in candidates:
        if not ckpt.exists():
            continue
        raw = torch.load(ckpt, map_location=device, weights_only=True)
        if isinstance(raw, dict) and "state_dict" in raw:
            ckpt_backbone = str(raw.get("backbone", backbone_name))
            ckpt_dropout = float(raw.get("dropout", dropout))
            state_dict = raw["state_dict"]
        else:
            # Legacy v1 checkpoint: raw state_dict from EfficientNet-B0
            ckpt_backbone = "efficientnet_b0" if "efficientnet" in ckpt.name.lower() else backbone_name
            ckpt_dropout = dropout
            state_dict = raw

        model = ArgusCNN(backbone_name=ckpt_backbone, pretrained=False, dropout=ckpt_dropout)
        model.load_state_dict(state_dict)
        model.to(device).eval()
        return model, True

    model = ArgusCNN(backbone_name=backbone_name, pretrained=True, dropout=dropout)
    model.to(device).eval()
    return model, False
