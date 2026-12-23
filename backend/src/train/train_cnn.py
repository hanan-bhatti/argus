"""Train the EfficientNet-B0 binary classifier (CNN baseline & Argus CNN branch)."""

from __future__ import annotations

import argparse
import csv
from pathlib import Path

import torch
import torch.nn as nn
import yaml
from PIL import Image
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
        img = Image.open(path).convert("RGB")
        if self.transform:
            img = self.transform(img)
        return img, torch.tensor([float(label)], dtype=torch.float32)


def run_epoch(model, loader, criterion, optimizer, device, train: bool = True):
    model.train(train)
    total_loss = 0.0
    correct = 0
    total = 0

    ctx = torch.enable_grad() if train else torch.no_grad()
    with ctx:
        for images, labels in tqdm(loader, desc="Train" if train else "Val", leave=False):
            images = images.to(device, non_blocking=True)
            labels = labels.to(device, non_blocking=True)

            if train:
                optimizer.zero_grad(set_to_none=True)

            logits = model(images)
            loss = criterion(logits, labels)

            if train:
                loss.backward()
                optimizer.step()

            total_loss += loss.item() * images.size(0)
            preds = (torch.sigmoid(logits) >= 0.5).float()
            correct += int((preds == labels).sum().item())
            total += images.size(0)

    return total_loss / max(total, 1), correct / max(total, 1)


def main() -> None:
    parser = argparse.ArgumentParser(description="Train Argus EfficientNet-B0 classifier.")
    parser.add_argument("--config", type=str, default="configs/config.yaml")
    args = parser.parse_args()

    with open(args.config, "r", encoding="utf-8") as f:
        cfg = yaml.safe_load(f)

    t_cfg = cfg["training"]["cnn"]
    aug_cfg = cfg["training"]["augmentation"]
    manifests_dir = Path(cfg["paths"]["manifests_dir"])
    ckpt_path = Path(cfg["paths"]["cnn_checkpoint"])
    ckpt_path.parent.mkdir(parents=True, exist_ok=True)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Training EfficientNet-B0 on device: {device}")

    train_ds = ManifestDataset(
        manifests_dir / "train.csv",
        transform=get_train_transforms(
            image_size=cfg["dataset"]["image_size"],
            blur_prob=aug_cfg["gaussian_blur_prob"],
            jpeg_prob=aug_cfg["jpeg_compression_prob"],
            jpeg_quality_min=aug_cfg["jpeg_quality_min"],
            jpeg_quality_max=aug_cfg["jpeg_quality_max"],
        ),
    )
    val_ds = ManifestDataset(
        manifests_dir / "val.csv",
        transform=get_eval_transforms(image_size=cfg["dataset"]["image_size"]),
    )

    train_loader = DataLoader(
        train_ds, batch_size=t_cfg["batch_size"], shuffle=True, num_workers=t_cfg["num_workers"], pin_memory=True
    )
    val_loader = DataLoader(
        val_ds, batch_size=t_cfg["batch_size"], shuffle=False, num_workers=t_cfg["num_workers"], pin_memory=True
    )

    model = ArgusCNN(pretrained=t_cfg["pretrained"], dropout=t_cfg["dropout"]).to(device)
    criterion = nn.BCEWithLogitsLoss()
    optimizer = torch.optim.Adam(model.parameters(), lr=t_cfg["learning_rate"])

    best_val_loss = float("inf")
    patience = t_cfg["early_stopping_patience"]
    bad_epochs = 0

    for epoch in range(1, t_cfg["epochs"] + 1):
        tr_loss, tr_acc = run_epoch(model, train_loader, criterion, optimizer, device, train=True)
        val_loss, val_acc = run_epoch(model, val_loader, criterion, optimizer, device, train=False)
        print(
            f"Epoch {epoch:02d}/{t_cfg['epochs']} | "
            f"train_loss={tr_loss:.4f} train_acc={tr_acc:.4f} | "
            f"val_loss={val_loss:.4f} val_acc={val_acc:.4f}"
        )

        if val_loss < best_val_loss:
            best_val_loss = val_loss
            bad_epochs = 0
            torch.save(model.state_dict(), ckpt_path)
            print(f"  -> Saved new best checkpoint to {ckpt_path}")
        else:
            bad_epochs += 1
            if bad_epochs >= patience:
                print(f"Early stopping triggered after {epoch} epochs.")
                break


if __name__ == "__main__":
    main()
