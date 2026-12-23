"""Grad-CAM visual explanation generator for the EfficientNet-B0 branch."""

from __future__ import annotations

import base64
import io

import cv2
import numpy as np
import torch
from PIL import Image

from .cnn_model import ArgusCNN


class GradCAM:
    """Computes Grad-CAM heatmap overlay for a single image tensor."""

    def __init__(self, model: ArgusCNN):
        self.model = model
        self.target_layer = model.target_layer
        self.activations: torch.Tensor | None = None
        self.gradients: torch.Tensor | None = None

    def _save_activation(self, _module, _inp, output):
        self.activations = output.detach()

    def _save_gradient(self, _module, _grad_in, grad_out):
        self.gradients = grad_out[0].detach()

    def generate(self, input_tensor: torch.Tensor, original_image: Image.Image) -> tuple[float, np.ndarray]:
        """Run forward/backward pass and return (cnn_prob, RGB overlay uint8 array)."""
        h_act = self.target_layer.register_forward_hook(self._save_activation)
        h_grad = self.target_layer.register_full_backward_hook(self._save_gradient)
        try:
            self.model.zero_grad(set_to_none=True)
            logit = self.model(input_tensor)
            prob = float(torch.sigmoid(logit).item())
            logit.backward(torch.ones_like(logit))

            if self.activations is None or self.gradients is None:
                raise RuntimeError("Failed to capture activations/gradients for Grad-CAM.")

            weights = self.gradients.mean(dim=(2, 3), keepdim=True)
            cam = torch.relu((weights * self.activations).sum(dim=1)).squeeze(0).cpu().numpy()
            cam = cam - cam.min()
            cam = cam / (cam.max() + 1e-6)

            base = np.asarray(original_image.convert("RGB").resize((224, 224)), dtype=np.uint8)
            cam_resized = cv2.resize(cam, (224, 224))
            heatmap_bgr = cv2.applyColorMap(np.uint8(255 * cam_resized), cv2.COLORMAP_JET)
            heatmap_rgb = cv2.cvtColor(heatmap_bgr, cv2.COLOR_BGR2RGB)
            overlay = cv2.addWeighted(base, 0.55, heatmap_rgb, 0.45, 0)
            return prob, overlay
        finally:
            h_act.remove()
            h_grad.remove()


def array_to_base64_png(image_rgb: np.ndarray) -> str:
    """Encode an RGB uint8 numpy image as a data-URI PNG string."""
    pil_img = Image.fromarray(image_rgb.astype(np.uint8))
    buf = io.BytesIO()
    pil_img.save(buf, format="PNG")
    encoded = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{encoded}"
