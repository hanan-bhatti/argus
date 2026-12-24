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
            cam_min, cam_max = float(cam.min()), float(cam.max())
            if cam_max - cam_min > 1e-6:
                cam = (cam - cam_min) / (cam_max - cam_min)
            else:
                cam = np.zeros_like(cam, dtype=np.float32)

            # Preserve original image aspect ratio (cap longest side at 960px for crisp, fast transfer)
            rgb = original_image.convert("RGB")
            orig_w, orig_h = rgb.size
            max_side = 960
            if max(orig_w, orig_h) > max_side:
                scale = max_side / float(max(orig_w, orig_h))
                out_w, out_h = max(1, int(round(orig_w * scale))), max(1, int(round(orig_h * scale)))
                rgb = rgb.resize((out_w, out_h), Image.Resampling.LANCZOS)
            else:
                out_w, out_h = orig_w, orig_h

            base = np.asarray(rgb, dtype=np.uint8)
            cam_resized = cv2.resize(cam.astype(np.float32), (out_w, out_h), interpolation=cv2.INTER_CUBIC)
            cam_resized = np.clip(cam_resized, 0.0, 1.0)
            # Gentle smoothing removes blocky 7x7 conv grid artifacts
            ksize = max(3, (min(out_w, out_h) // 32) | 1)
            cam_resized = cv2.GaussianBlur(cam_resized, (ksize, ksize), 0)

            heatmap_bgr = cv2.applyColorMap(np.uint8(255 * cam_resized), cv2.COLORMAP_INFERNO)
            heatmap_rgb = cv2.cvtColor(heatmap_bgr, cv2.COLOR_BGR2RGB)
            # Blend more strongly where activation is high so inactive regions stay readable
            alpha = (0.12 + 0.58 * cam_resized)[..., np.newaxis]
            overlay = np.uint8(np.clip(base * (1.0 - alpha) + heatmap_rgb * alpha, 0, 255))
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
