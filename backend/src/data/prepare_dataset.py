"""Dataset preparation script for the 40,000-image GenImage subset + unseen BigGAN test.

Expected raw directory layout under `data/raw/` (standard GenImage structure):
    data/raw/
      stable_diffusion_v1_4/
        ai/   (or fake/)
        nature/ (or real/)
      midjourney/
      adm/
      glide/
      wukong/
      vqdm/
      biggan/        <-- held out completely for zero-shot unseen-GAN testing

Produces CSV manifests under `data/manifests/`:
  - train.csv        (70% of seen 40,000 subset)
  - val.csv          (15% of seen 40,000 subset)
  - test_seen.csv    (15% of seen 40,000 subset)
  - test_unseen_biggan.csv (balanced BigGAN real/ai images, never in train/val)
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import random
from pathlib import Path
from typing import Iterable

import yaml
from PIL import Image

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
REAL_DIR_NAMES = ("nature", "real", "0_real")
AI_DIR_NAMES = ("ai", "fake", "1_fake")


def _iter_images(directory: Path) -> Iterable[Path]:
    if not directory.exists():
        return
    for path in directory.rglob("*"):
        if path.is_file() and path.suffix.lower() in IMAGE_EXTENSIONS:
            yield path


def _find_class_dir(gen_dir: Path, candidates: tuple[str, ...]) -> Path | None:
    for name in candidates:
        candidate = gen_dir / name
        if candidate.is_dir():
            return candidate
        # Some GenImage archives have an extra train/ or val/ nesting level
        for split in ("train", "val"):
            nested = gen_dir / split / name
            if nested.is_dir():
                return nested
    return None


def _is_valid_image(path: Path) -> bool:
    try:
        with Image.open(path) as img:
            img.verify()
        return True
    except Exception:
        return False


def _file_md5(path: Path) -> str:
    h = hashlib.md5()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def collect_generator_images(
    gen_dir: Path,
    generator_name: str,
    max_per_class: int | None = None,
    seed: int = 42,
    verify: bool = True,
    seen_hashes: set[str] | None = None,
) -> tuple[list[dict], list[dict]]:
    rng = random.Random(seed)
    real_dir = _find_class_dir(gen_dir, REAL_DIR_NAMES)
    ai_dir = _find_class_dir(gen_dir, AI_DIR_NAMES)
    if real_dir is None or ai_dir is None:
        print(f"[WARN] Skipping '{generator_name}': expected real/nature and ai/fake folders in {gen_dir}")
        return [], []

    real_paths = list(_iter_images(real_dir))
    ai_paths = list(_iter_images(ai_dir))
    rng.shuffle(real_paths)
    rng.shuffle(ai_paths)

    def _clean(paths: list[Path], label: int) -> list[dict]:
        rows: list[dict] = []
        for p in paths:
            if max_per_class is not None and len(rows) >= max_per_class:
                break
            if verify and not _is_valid_image(p):
                continue
            if seen_hashes is not None:
                digest = _file_md5(p)
                if digest in seen_hashes:
                    continue
                seen_hashes.add(digest)
            rows.append({"path": str(p.resolve()), "label": label, "generator": generator_name})
        return rows

    return _clean(real_paths, 0), _clean(ai_paths, 1)


def stratified_split(
    rows: list[dict],
    train_ratio: float,
    val_ratio: float,
    seed: int = 42,
) -> tuple[list[dict], list[dict], list[dict]]:
    rng = random.Random(seed)
    by_label_gen: dict[tuple[int, str], list[dict]] = {}
    for row in rows:
        key = (row["label"], row["generator"])
        by_label_gen.setdefault(key, []).append(row)

    train, val, test = [], [], []
    for bucket in by_label_gen.values():
        rng.shuffle(bucket)
        n = len(bucket)
        n_train = int(n * train_ratio)
        n_val = int(n * val_ratio)
        train.extend(bucket[:n_train])
        val.extend(bucket[n_train : n_train + n_val])
        test.extend(bucket[n_train + n_val :])

    rng.shuffle(train)
    rng.shuffle(val)
    rng.shuffle(test)
    return train, val, test


def write_csv(path: Path, rows: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=["path", "label", "generator"])
        writer.writeheader()
        writer.writerows(rows)
    print(f"Wrote {len(rows):>6} rows -> {path}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Prepare balanced GenImage manifests for Argus.")
    parser.add_argument("--config", type=str, default="configs/config.yaml")
    parser.add_argument("--skip-verify", action="store_true", help="Skip PIL verify() for faster scanning.")
    args = parser.parse_args()

    with open(args.config, "r", encoding="utf-8") as f:
        cfg = yaml.safe_load(f)

    ds_cfg = cfg["dataset"]
    raw_dir = Path(cfg["paths"]["raw_data_dir"])
    out_dir = Path(cfg["paths"]["manifests_dir"])
    seed = ds_cfg["seed"]
    seen_gens = list(ds_cfg["seen_generators"])
    extra_seen = list(ds_cfg.get("extra_seen_sources") or [])
    all_seen_sources = seen_gens + [g for g in extra_seen if g not in seen_gens]

    held_out_list = list(ds_cfg.get("held_out_generators") or [])
    legacy_held_out = ds_cfg.get("held_out_generator")
    if legacy_held_out and legacy_held_out not in held_out_list:
        held_out_list.append(legacy_held_out)

    # Only count sources that actually exist on disk when sizing balanced per-source caps
    available_seen = [g for g in all_seen_sources if (raw_dir / g).exists()]
    missing_seen = [g for g in all_seen_sources if not (raw_dir / g).exists()]
    for g in missing_seen:
        if g in seen_gens:
            print(f"[WARN] Missing folder for seen generator '{g}': {raw_dir / g}")
        else:
            print(f"[INFO] Optional extra source '{g}' not present (skipping): {raw_dir / g}")

    target_total = ds_cfg["target_total_images"]
    per_gen_per_class = (target_total // 2) // max(len(available_seen), 1)

    seen_hashes: set[str] = set()
    all_seen_real: list[dict] = []
    all_seen_ai: list[dict] = []

    print(
        f"Target: {target_total:,} seen images across {len(available_seen)} source(s) "
        f"(~{per_gen_per_class:,} per class per source)"
    )
    for gen in available_seen:
        gen_dir = raw_dir / gen
        r, a = collect_generator_images(
            gen_dir,
            gen,
            max_per_class=per_gen_per_class,
            seed=seed,
            verify=not args.skip_verify,
            seen_hashes=seen_hashes,
        )
        print(f"  {gen:25s} -> real: {len(r):5d}, ai: {len(a):5d}")
        all_seen_real.extend(r)
        all_seen_ai.extend(a)

    # Strictly balance seen real vs AI
    n_bal = min(len(all_seen_real), len(all_seen_ai))
    if n_bal == 0:
        raise RuntimeError(f"No balanced real/AI images found under {raw_dir}. Check folder structure.")
    seen_rows = all_seen_real[:n_bal] + all_seen_ai[:n_bal]
    train_rows, val_rows, test_rows = stratified_split(
        seen_rows,
        train_ratio=ds_cfg["split"]["train"],
        val_ratio=ds_cfg["split"]["val"],
        seed=seed,
    )

    write_csv(out_dir / "train.csv", train_rows)
    write_csv(out_dir / "val.csv", val_rows)
    write_csv(out_dir / "test_seen.csv", test_rows)

    # Held-out unseen generators (completely excluded from train/val/seen-test)
    held_out_cap = ds_cfg.get("held_out_samples_per_class", 2000)
    for held_out in held_out_list:
        held_out_dir = raw_dir / held_out
        if not held_out_dir.exists():
            print(f"[INFO] Held-out generator folder not found (skipping): {held_out_dir}")
            continue
        hr, ha = collect_generator_images(
            held_out_dir,
            held_out,
            max_per_class=held_out_cap,
            seed=seed,
            verify=not args.skip_verify,
            seen_hashes=seen_hashes,
        )
        nb = min(len(hr), len(ha))
        if nb == 0:
            print(f"[WARN] No balanced images found for held-out generator '{held_out}'.")
            continue
        write_csv(out_dir / f"test_unseen_{held_out}.csv", hr[:nb] + ha[:nb])


if __name__ == "__main__":
    main()
