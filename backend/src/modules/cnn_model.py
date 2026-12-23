"""EfficientNet-B0 binary classifier branch for Argus."""

from __future__ import annotations

from pathlib import Path

import torch
import torch.nn as nn
from torchvision.models import EfficientNet_B0_Weights, efficientnet_b0


class ArgusCNN(nn.Module):
    """Fine-tuned EfficientNet-B0 backbone with binary classification head."""

    def __init__(self, pretrained: bool = True, dropout: float = 0.2):
        super().__init__()
        weights = EfficientNet_B0_Weights.DEFAULT if pretrained else None
        backbone = efficientnet_b0(weights=weights)
        in_features = backbone.classifier[1].in_features
        backbone.classifier = nn.Sequential(
            nn.Dropout(p=dropout),
            nn.Linear(in_features, 1),
        )
        self.backbone = backbone

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        """Return raw logit of shape (B, 1)."""
        return self.backbone(x)

    def predict_proba(self, x: torch.Tensor) -> torch.Tensor:
        """Return probability of being AI-generated in [0, 1]."""
        return torch.sigmoid(self.forward(x))

    @property
    def target_layer(self) -> nn.Module:
        """Last convolutional block used for Grad-CAM."""
        return self.backbone.features[-1]


def load_cnn_model(
    checkpoint_path: str | Path | None = None,
    device: str | torch.device = "cpu",
    dropout: float = 0.2,
) -> tuple[ArgusCNN, bool]:
    """Load trained ArgusCNN if checkpoint exists, otherwise return ImageNet-initialized model."""
    ckpt = Path(checkpoint_path) if checkpoint_path else None
    if ckpt is not None and ckpt.exists():
        model = ArgusCNN(pretrained=False, dropout=dropout)
        state = torch.load(ckpt, map_location=device, weights_only=True)
        model.load_state_dict(state)
        model.to(device).eval()
        return model, True

    model = ArgusCNN(pretrained=True, dropout=dropout)
    model.to(device).eval()
    return model, False
