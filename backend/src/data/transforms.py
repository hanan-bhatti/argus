"""Image preprocessing and real-world robustness augmentations for Argus."""

from __future__ import annotations

import io
import random

from PIL import Image, ImageFilter
from torchvision import transforms

IMAGENET_MEAN = (0.485, 0.456, 0.406)
IMAGENET_STD = (0.229, 0.224, 0.225)


class RandomGaussianBlur:
    """Apply Gaussian blur with a given probability (Wang et al. augmentation)."""

    def __init__(self, prob: float = 0.20, radius_range: tuple[float, float] = (0.5, 2.0)):
        self.prob = prob
        self.radius_range = radius_range

    def __call__(self, img: Image.Image) -> Image.Image:
        if random.random() < self.prob:
            radius = random.uniform(*self.radius_range)
            return img.filter(ImageFilter.GaussianBlur(radius=radius))
        return img


class RandomJPEGCompression:
    """Re-encode image as JPEG in memory with a random quality factor."""

    def __init__(self, prob: float = 0.35, quality_min: int = 35, quality_max: int = 95):
        self.prob = prob
        self.quality_min = quality_min
        self.quality_max = quality_max

    def __call__(self, img: Image.Image) -> Image.Image:
        if random.random() < self.prob:
            quality = random.randint(self.quality_min, self.quality_max)
            buffer = io.BytesIO()
            img.convert("RGB").save(buffer, format="JPEG", quality=quality)
            buffer.seek(0)
            return Image.open(buffer).convert("RGB")
        return img


class RandomWebPCompression:
    """Re-encode image as WebP in memory (social media / modern web robustness)."""

    def __init__(self, prob: float = 0.15, quality_min: int = 40, quality_max: int = 95):
        self.prob = prob
        self.quality_min = quality_min
        self.quality_max = quality_max

    def __call__(self, img: Image.Image) -> Image.Image:
        if random.random() < self.prob:
            quality = random.randint(self.quality_min, self.quality_max)
            buffer = io.BytesIO()
            img.convert("RGB").save(buffer, format="WEBP", quality=quality)
            buffer.seek(0)
            return Image.open(buffer).convert("RGB")
        return img


class RandomResizeDownUp:
    """Downscale and upscale back to simulate screenshots, thumbnails, and messaging apps."""

    def __init__(self, prob: float = 0.15, scale_range: tuple[float, float] = (0.35, 0.85)):
        self.prob = prob
        self.scale_range = scale_range

    def __call__(self, img: Image.Image) -> Image.Image:
        if random.random() < self.prob:
            w, h = img.size
            scale = random.uniform(*self.scale_range)
            nw, nh = max(32, int(w * scale)), max(32, int(h * scale))
            interp = random.choice([Image.Resampling.BILINEAR, Image.Resampling.BICUBIC, Image.Resampling.AREA if hasattr(Image.Resampling, "AREA") else Image.Resampling.BOX])
            return img.resize((nw, nh), interp).resize((w, h), Image.Resampling.BILINEAR)
        return img


def get_train_transforms(
    image_size: int = 224,
    blur_prob: float = 0.20,
    jpeg_prob: float = 0.35,
    jpeg_quality_min: int = 35,
    jpeg_quality_max: int = 95,
    webp_prob: float = 0.15,
    webp_quality_min: int = 40,
    webp_quality_max: int = 95,
    resize_downup_prob: float = 0.15,
    color_jitter_prob: float = 0.20,
    use_random_resized_crop: bool = True,
    crop_scale_min: float = 0.6,
) -> transforms.Compose:
    ops: list = []
    if use_random_resized_crop:
        ops.append(
            transforms.RandomResizedCrop(
                (image_size, image_size),
                scale=(crop_scale_min, 1.0),
                ratio=(0.75, 1.33),
            )
        )
    else:
        ops.append(transforms.Resize((image_size, image_size)))

    ops.extend(
        [
            transforms.RandomHorizontalFlip(p=0.5),
            RandomResizeDownUp(prob=resize_downup_prob),
            RandomGaussianBlur(prob=blur_prob),
            RandomJPEGCompression(
                prob=jpeg_prob,
                quality_min=jpeg_quality_min,
                quality_max=jpeg_quality_max,
            ),
            RandomWebPCompression(
                prob=webp_prob,
                quality_min=webp_quality_min,
                quality_max=webp_quality_max,
            ),
        ]
    )
    if color_jitter_prob > 0:
        ops.append(
            transforms.RandomApply(
                [transforms.ColorJitter(brightness=0.15, contrast=0.15, saturation=0.15, hue=0.04)],
                p=color_jitter_prob,
            )
        )
    ops.extend(
        [
            transforms.ToTensor(),
            transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
        ]
    )
    return transforms.Compose(ops)


def get_eval_transforms(image_size: int = 224) -> transforms.Compose:
    return transforms.Compose(
        [
            transforms.Resize((image_size, image_size)),
            transforms.ToTensor(),
            transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
        ]
    )
