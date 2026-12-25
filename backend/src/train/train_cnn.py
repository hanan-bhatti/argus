"""Train the Argus CNN backbone (ConvNeXt-Tiny / EfficientNet-B0 / timm CNN)."""

from __future__ import annotations

import argparse
import csv
import math
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import yaml
from PIL import Image
from sklearn.metrics import f1_score, roc_auc_score
from torch.utils.data import DataLoader, Dataset
from tqdm import tqdm

from src.data.transforms import get_eval_transforms, get_train_transforms
from src.modules.cnn_model import ArgusCNN


class ManifestDataset(Dataset):
    def __init__(self, csv_path: str | Path, transform=None):
        self.rows: list[tuple[str, int]] = []
        with open(csv_path, "r", encoding="utf-8") as f:
            reader = csv.DictReader(f)
            for row in reader:
                self.rows.append((row["path"], int(row["label"])))
        self.transform = transform

    def __len__(self) -> int:
        return len(self.rows)

    def __getitem__(self, idx: int):
        path, label = self.rows[idx]
        with Image.open(path) as img:
            img = img.convert("RGB")
            if self.transform:
                img = self.transform(img)
        return img, torch.tensor([float(label)], dtype=torch.float32)


def _smoothed_bce_loss(
    logits: torch.Tensor,
    labels: torch.Tensor,
    criterion: nn.Module,
    label_smoothing: float = 0.0,
) -> torch.Tensor:
    if label_smoothing > 0.0:
        targets = labels * (1.0 - label_smoothing) + 0.5 * label_smoothing
    else:
        targets = labels
    return criterion(logits, targets)


def _lr_for_step(step: int, total_steps: int, warmup_steps: int, base_lr: float) -> float:
    if step < warmup_steps:
        return base_lr * float(step + 1) / float(max(1, warmup_steps))
    progress = float(step - warmup_steps) / float(max(1, total_steps - warmup_steps))
    progress = min(max(progress, 0.0), 1.0)
    return base_lr * 0.5 * (1.0 + math.cos(math.pi * progress))


def run_epoch(
    model,
    loader,
    criterion,
    optimizer,
    device,
    train: bool = True,
    use_amp: bool = False,
    scaler: torch.amp.GradScaler | None = None,
    label_smoothing: float = 0.0,
    grad_clip_norm: float = 1.0,
    step_offset: int = 0,
    total_steps: int = 1,
    warmup_steps: int = 0,
    base_lr: float = 1e-4,
):
    model.train(train)
    total_loss = 0.0
    total = 0
    all_probs: list[np.ndarray] = []
    all_labels: list[np.ndarray] = []
    amp_enabled = use_amp and device.type == "cuda"

    ctx = torch.enable_grad() if train else torch.no_grad()
    with ctx:
        for i, (images, labels) in enumerate(tqdm(loader, desc="Train" if train else "Val", leave=False)):
            images = images.to(device, non_blocking=True)
            labels = labels.to(device, non_blocking=True)

            if train:
                lr = _lr_for_step(step_offset + i, total_steps, warmup_steps, base_lr)
                for pg in optimizer.param_groups:
                    pg["lr"] = lr
                optimizer.zero_grad(set_to_none=True)

            with torch.amp.autocast(device_type=device.type, enabled=amp_enabled):
                logits = model(images)
                loss = _smoothed_bce_loss(
                    logits, labels, criterion, label_smoothing=label_smoothing if train else 0.0
                )

            if train:
                if amp_enabled and scaler is not None:
                    scaler.scale(loss).backward()
                    if grad_clip_norm > 0:
                        scaler.unscale_(optimizer)
                        nn.utils.clip_grad_norm_(model.parameters(), grad_clip_norm)
                    scaler.step(optimizer)
                    scaler.update()
                else:
                    loss.backward()
                    if grad_clip_norm > 0:
                        nn.utils.clip_grad_norm_(model.parameters(), grad_clip_norm)
                    optimizer.step()

            probs = torch.sigmoid(logits.float()).detach().cpu().numpy().ravel()
            y_true = labels.detach().cpu().numpy().ravel()
            all_probs.append(probs)
            all_labels.append(y_true)
            total_loss += float(loss.item()) * images.size(0)
            total += images.size(0)

    probs_arr = np.concatenate(all_probs) if all_probs else np.array([])
    labels_arr = np.concatenate(all_labels) if all_labels else np.array([])
    preds_arr = (probs_arr >= 0.5).astype(int)
    acc = float((preds_arr == labels_arr).mean()) if total > 0 else 0.0
    f1 = float(f1_score(labels_arr, preds_arr, zero_division=0)) if total > 0 else 0.0
    auc = float(roc_auc_score(labels_arr, probs_arr)) if len(np.unique(labels_arr)) > 1 else 0.0
    return total_loss / max(total, 1), acc, f1, auc


def main() -> None:
    parser = argparse.ArgumentParser(description="Train Argus CNN classifier.")
    parser.add_argument("--config", type=str, default="configs/config.yaml")
    parser.add_argument("--backbone", type=str, default=None, help="Override backbone from config.")
    parser.add_argument("--epochs", type=int, default=None, help="Override epoch count from config.")
    args = parser.parse_args()

    with open(args.config, "r", encoding="utf-8") as f:
        cfg = yaml.safe_load(f)

    t_cfg = cfg["training"]["cnn"]
    aug_cfg = cfg["training"]["augmentation"]
    backbone_name = args.backbone or t_cfg.get("backbone", "convnext_tiny")
    epochs = int(args.epochs or t_cfg["epochs"])
    base_lr = float(t_cfg["learning_rate"])
    weight_decay = float(t_cfg.get("weight_decay", 0.01))
    label_smoothing = float(t_cfg.get("label_smoothing", 0.05))
    grad_clip_norm = float(t_cfg.get("grad_clip_norm", 1.0))
    use_amp = bool(t_cfg.get("amp", True))
    warmup_epochs = int(t_cfg.get("warmup_epochs", 1))
    dropout = float(t_cfg.get("dropout", 0.3))

    manifests_dir = Path(cfg["paths"]["manifests_dir"])
    ckpt_path = Path(cfg["paths"]["cnn_checkpoint"])
    ckpt_path.parent.mkdir(parents=True, exist_ok=True)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Training {backbone_name} on device: {device} | AMP={use_amp and device.type == 'cuda'}")

    train_ds = ManifestDataset(
        manifests_dir / "train.csv",
        transform=get_train_transforms(
            image_size=cfg["dataset"]["image_size"],
            blur_prob=aug_cfg.get("gaussian_blur_prob", 0.20),
            jpeg_prob=aug_cfg.get("jpeg_compression_prob", 0.35),
            jpeg_quality_min=aug_cfg.get("jpeg_quality_min", 35),
            jpeg_quality_max=aug_cfg.get("jpeg_quality_max", 95),
            webp_prob=aug_cfg.get("webp_compression_prob", 0.15),
            webp_quality_min=aug_cfg.get("webp_quality_min", 40),
            webp_quality_max=aug_cfg.get("webp_quality_max", 95),
            resize_downup_prob=aug_cfg.get("resize_downup_prob", 0.15),
            color_jitter_prob=aug_cfg.get("color_jitter_prob", 0.20),
            use_random_resized_crop=aug_cfg.get("use_random_resized_crop", True),
            crop_scale_min=aug_cfg.get("crop_scale_min", 0.6),
        ),
    )
    val_ds = ManifestDataset(
        manifests_dir / "val.csv",
        transform=get_eval_transforms(image_size=cfg["dataset"]["image_size"]),
    )

    pin = device.type == "cuda"
    train_loader = DataLoader(
        train_ds,
        batch_size=t_cfg["batch_size"],
        shuffle=True,
        num_workers=t_cfg["num_workers"],
        pin_memory=pin,
    )
    val_loader = DataLoader(
        val_ds,
        batch_size=t_cfg["batch_size"],
        shuffle=False,
        num_workers=t_cfg["num_workers"],
        pin_memory=pin,
    )

    model = ArgusCNN(
        backbone_name=backbone_name,
        pretrained=t_cfg["pretrained"],
        dropout=dropout,
    ).to(device)
    criterion = nn.BCEWithLogitsLoss()
    optimizer_name = str(t_cfg.get("optimizer", "adamw")).lower()
    if optimizer_name == "adamw":
        optimizer = torch.optim.AdamW(model.parameters(), lr=base_lr, weight_decay=weight_decay)
    else:
        optimizer = torch.optim.Adam(model.parameters(), lr=base_lr, weight_decay=weight_decay)

    scaler = torch.amp.GradScaler("cuda", enabled=use_amp and device.type == "cuda")
    total_steps = max(1, epochs * len(train_loader))
    warmup_steps = max(0, warmup_epochs * len(train_loader))

    best_score = -1.0
    patience = int(t_cfg["early_stopping_patience"])
    bad_epochs = 0

    for epoch in range(1, epochs + 1):
        tr_loss, tr_acc, tr_f1, tr_auc = run_epoch(
            model,
            train_loader,
            criterion,
            optimizer,
            device,
            train=True,
            use_amp=use_amp,
            scaler=scaler,
            label_smoothing=label_smoothing,
            grad_clip_norm=grad_clip_norm,
            step_offset=(epoch - 1) * len(train_loader),
            total_steps=total_steps,
            warmup_steps=warmup_steps,
            base_lr=base_lr,
        )
        val_loss, val_acc, val_f1, val_auc = run_epoch(
            model,
            val_loader,
            criterion,
            optimizer,
            device,
            train=False,
            use_amp=use_amp,
        )
        print(
            f"Epoch {epoch:02d}/{epochs} | "
            f"tr_loss={tr_loss:.4f} tr_acc={tr_acc:.4f} tr_auc={tr_auc:.4f} | "
            f"val_loss={val_loss:.4f} val_acc={val_acc:.4f} val_f1={val_f1:.4f} val_auc={val_auc:.4f}"
        )

        # Select best checkpoint by validation ROC-AUC (tie-broken by val_f1)
        score = val_auc + 0.05 * val_f1
        if score > best_score:
            best_score = score
            bad_epochs = 0
            payload = {
                "backbone": backbone_name,
                "dropout": dropout,
                "image_size": int(cfg["dataset"]["image_size"]),
                "val_auc": round(val_auc, 5),
                "val_f1": round(val_f1, 5),
                "val_acc": round(val_acc, 5),
                "state_dict": model.state_dict(),
            }
            torch.save(payload, ckpt_path)
            print(f"  -> Saved new best checkpoint ({backbone_name}, val_auc={val_auc:.4f}) to {ckpt_path}")
        else:
            bad_epochs += 1
            if bad_epochs >= patience:
                print(f"Early stopping triggered after {epoch} epochs.")
                break


if __name__ == "__main__":
    main()
