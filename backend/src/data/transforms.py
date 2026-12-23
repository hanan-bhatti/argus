"""Image preprocessing and augmentation transforms for Argus."""

from __future__ import annotations

import io
import random
from PIL import Image, ImageFilter
from torchvision import transforms

IMAGENET_MEAN = (0.485, 0.456, 0.406)
IMAGENET_STD = (0.229, 0.224, 0.225)


class RandomGaussianBlur:
    """Apply Gaussian blur with a given probability (Wang et al. augmentation)."""

    def __init__(self, prob: float = 0.15, radius_range: tuple[float, float] = (0.5, 2.0)):
        self.prob = prob
        self.radius_range = radius_range

    def __call__(self, img: Image.Image) -> Image.Image:
        if random.random() < self.prob:
            radius = random.uniform(*self.radius_range)
            return img.filter(ImageFilter.GaussianBlur(radius=radius))
        return img


class RandomJPEGCompression:
    """Re-encode image as JPEG in memory with a random quality factor."""

    def __init__(self, prob: float = 0.25, quality_min: int = 50, quality_max: int = 95):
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


def get_train_transforms(
    image_size: int = 224,
    blur_prob: float = 0.15,
    jpeg_prob: float = 0.25,
    jpeg_quality_min: int = 50,
    jpeg_quality_max: int = 95,
) -> transforms.Compose:
    return transforms.Compose(
        [
            transforms.Resize((image_size, image_size)),
            transforms.RandomHorizontalFlip(p=0.5),
            RandomGaussianBlur(prob=blur_prob),
            RandomJPEGCompression(
                prob=jpeg_prob,
                quality_min=jpeg_quality_min,
                quality_max=jpeg_quality_max,
            ),
            transforms.ToTensor(),
            transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
        ]
    )


def get_eval_transforms(image_size: int = 224) -> transforms.Compose:
    return transforms.Compose(
        [
            transforms.Resize((image_size, image_size)),
            transforms.ToTensor(),
            transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
        ]
    )
