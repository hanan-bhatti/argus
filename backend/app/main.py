"""FastAPI inference server for Argus Hybrid AI-Generated Image Detection."""

from __future__ import annotations

import io
import os
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import torch
import yaml
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image

from src.data.transforms import get_eval_transforms
from src.modules.cnn_model import load_cnn_model
from src.modules.depth import DepthBranch
from src.modules.frequency import FrequencyBranch
from src.modules.fusion import FusionModel
from src.modules.gradcam import GradCAM, array_to_base64_png
from src.modules.metadata import inspect_metadata

ROOT_DIR = Path(__file__).resolve().parents[2]
CONFIG_PATH = Path(os.getenv("ARGUS_CONFIG", ROOT_DIR / "configs" / "config.yaml"))
ENABLE_MIDAS = os.getenv("ARGUS_ENABLE_MIDAS", "true").lower() in ("1", "true", "yes")
MAX_UPLOAD_BYTES = int(os.getenv("ARGUS_MAX_UPLOAD_MB", "15")) * 1024 * 1024

state: dict[str, Any] = {}


def _resolve(path_str: str) -> Path:
    p = Path(path_str)
    return p if p.is_absolute() else ROOT_DIR / p


def _ensure_cnn_checkpoint(ckpt_path: Path) -> None:
    """Download cnn_best.pt from Google Cloud Storage if missing (e.g. GitHub auto-deploys)."""
    if ckpt_path.exists():
        return
    gcs_uri = os.getenv(
        "ARGUS_MODEL_GCS_URI",
        "gs://study-agent-hackathon-artifacts/argus/v2/cnn_best.pt",
    ).strip()
    if not gcs_uri.startswith("gs://"):
        return
    try:
        from google.cloud import storage

        bucket_name, blob_name = gcs_uri[5:].split("/", 1)
        ckpt_path.parent.mkdir(parents=True, exist_ok=True)
        print(f"[INFO] Downloading {gcs_uri} -> {ckpt_path} ...")
        client = storage.Client()
        client.bucket(bucket_name).blob(blob_name).download_to_filename(str(ckpt_path))
        print(f"[INFO] Downloaded CNN checkpoint ({ckpt_path.stat().st_size / (1024*1024):.1f} MB).")
    except Exception as exc:
        print(f"[WARN] Could not download CNN checkpoint from {gcs_uri}: {exc}")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    with open(CONFIG_PATH, "r", encoding="utf-8") as f:
        cfg = yaml.safe_load(f)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    t_cfg = cfg["training"]["cnn"]
    freq_cfg = cfg["branches"]["frequency"]
    cnn_ckpt = _resolve(cfg["paths"]["cnn_checkpoint"])
    _ensure_cnn_checkpoint(cnn_ckpt)
    cnn_model, cnn_loaded = load_cnn_model(
        cnn_ckpt,
        device=device,
        dropout=float(t_cfg.get("dropout", 0.3)),
        backbone_name=t_cfg.get("backbone", "convnext_tiny"),
        fallback_checkpoint_path=(
            _resolve(cfg["paths"]["legacy_cnn_checkpoint"])
            if cfg["paths"].get("legacy_cnn_checkpoint")
            else None
        ),
    )
    freq_branch = FrequencyBranch(
        model_path=_resolve(cfg["paths"]["freq_model"]),
        num_radial_bins=int(freq_cfg["num_radial_bins"]),
        native_patch_size=int(freq_cfg.get("native_patch_size", 256)),
        use_hann_window=bool(freq_cfg.get("use_hann_window", True)),
    )
    depth_branch = DepthBranch(
        model_path=_resolve(cfg["paths"]["depth_model"]),
        midas_model_type=cfg["branches"]["depth"]["midas_model_type"],
        device=str(device),
        enable_midas=ENABLE_MIDAS,
    )
    fusion_model = FusionModel(
        model_path=_resolve(cfg["paths"]["fusion_model"]),
        thresholds_path=_resolve(cfg["paths"]["thresholds_file"]),
        default_t_low=cfg["fusion"]["t_low"],
        default_t_high=cfg["fusion"]["t_high"],
    )

    state.update(
        {
            "cfg": cfg,
            "device": device,
            "transform": get_eval_transforms(cfg["dataset"]["image_size"]),
            "cnn": cnn_model,
            "cnn_loaded": cnn_loaded,
            "gradcam": GradCAM(cnn_model),
            "freq": freq_branch,
            "depth": depth_branch,
            "fusion": fusion_model,
        }
    )
    yield
    state.clear()


app = FastAPI(
    title="Argus API",
    version="1.0.0",
    description="Hybrid Explainable AI-Generated Image Detection API",
    lifespan=lifespan,
)

allowed_origins = os.getenv("ARGUS_CORS_ORIGINS", "*").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in allowed_origins],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, Any]:
    backbone = state["cnn"].backbone_name if "cnn" in state else "unknown"
    fusion_logits = bool(state["fusion"].use_logits) if "fusion" in state else False
    freq_ver = int(getattr(state["freq"], "version", 0)) if "freq" in state else 0
    depth_ver = int(getattr(state["depth"], "version", 0)) if "depth" in state else 0
    is_v2 = backbone == "convnext_tiny" and fusion_logits and freq_ver >= 2 and depth_ver >= 2
    return {
        "status": "ok",
        "version": "v2" if is_v2 else "v1_or_fallback",
        "backbone": backbone,
        "fusion_use_logits": fusion_logits,
        "device": str(state.get("device", "unknown")),
        "models_loaded": {
            "cnn_trained": bool(state.get("cnn_loaded", False)),
            "frequency_trained": bool(state["freq"].loaded) if "freq" in state else False,
            "frequency_version": freq_ver,
            "depth_midas": bool(state["depth"].midas_loaded) if "depth" in state else False,
            "depth_trained": bool(state["depth"].classifier_loaded) if "depth" in state else False,
            "depth_version": depth_ver,
            "fusion_trained": bool(state["fusion"].loaded) if "fusion" in state else False,
        },
    }


# Protect against decompression bombs / oversized image payloads
Image.MAX_IMAGE_PIXELS = 40_000_000
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP", "BMP", "TIFF", "GIF"}


def _is_allowed_magic_bytes(data: bytes) -> bool:
    """Verify actual file signature bytes match a supported raster image format."""
    if len(data) < 12:
        return False
    # Reject obvious text/script/SVG payloads immediately
    head = data[:64].lstrip().lower()
    if head.startswith((b"<svg", b"<?xml", b"<html", b"<!doctype", b"<script", b"#!")):
        return False
    if data.startswith(b"\xff\xd8\xff"):  # JPEG
        return True
    if data.startswith(b"\x89PNG\r\n\x1a\n"):  # PNG
        return True
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":  # WebP
        return True
    if data.startswith((b"GIF87a", b"GIF89a")):  # GIF
        return True
    if data.startswith(b"BM"):  # BMP
        return True
    if data.startswith((b"II*\x00", b"MM\x00*")):  # TIFF
        return True
    return False


@app.post("/predict")
async def predict(file: UploadFile = File(...)) -> dict[str, Any]:
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Please upload a valid raster image file (JPEG, PNG, WebP, GIF, BMP, or TIFF).")
    if "svg" in file.content_type.lower():
        raise HTTPException(status_code=400, detail="SVG files are not allowed for security reasons. Upload a raster image.")

    raw_bytes = await file.read()
    if len(raw_bytes) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail=f"Image exceeds max size of {MAX_UPLOAD_BYTES // (1024*1024)} MB.")
    if not _is_allowed_magic_bytes(raw_bytes):
        raise HTTPException(status_code=400, detail="File contents do not match a valid image format.")

    t0 = time.perf_counter()

    # 1. Inspect metadata BEFORE any resizing
    metadata_report = inspect_metadata(raw_bytes)

    try:
        with Image.open(io.BytesIO(raw_bytes)) as probe:
            fmt = (probe.format or "").upper()
            if fmt not in ALLOWED_FORMATS:
                raise HTTPException(status_code=400, detail=f"Unsupported image format: {fmt or 'unknown'}.")
            probe.verify()
        # Re-open and fully decode pixel data after verify()
        image = Image.open(io.BytesIO(raw_bytes))
        image.load()
        image = image.convert("RGB")
    except HTTPException:
        raise
    except Image.DecompressionBombError:
        raise HTTPException(status_code=400, detail="Image resolution is too large to process safely.")
    except Exception:
        raise HTTPException(status_code=400, detail="Could not safely decode the uploaded file as an image.")

    device: torch.device = state["device"]
    input_tensor = state["transform"](image).unsqueeze(0).to(device)
    input_tensor.requires_grad_(True)

    # 2. CNN + Grad-CAM
    s_cnn, overlay = state["gradcam"].generate(input_tensor, image)
    gradcam_data_uri = array_to_base64_png(overlay)

    # 3. Frequency branch
    s_freq, freq_report = state["freq"].score(image)

    # 4. Depth branch
    s_depth, depth_report = state["depth"].score(image)

    # 5. Fusion & Verdict
    fusion_result = state["fusion"].combine(s_cnn, s_freq, s_depth)

    elapsed_ms = round((time.perf_counter() - t0) * 1000, 1)
    weights_loaded = bool(
        state["cnn_loaded"] and state["freq"].loaded and state["fusion"].loaded
    )

    return {
        "filename": file.filename,
        "verdict": fusion_result["verdict"],
        "probability_ai": fusion_result["probability_ai"],
        "logit_z": fusion_result["logit_z"],
        "weights": fusion_result["weights"],
        "thresholds": fusion_result["thresholds"],
        "weights_loaded": weights_loaded,
        "inference_ms": elapsed_ms,
        "gradcam_overlay": gradcam_data_uri,
        "evidence": {
            "cnn": {
                "score": round(s_cnn, 4),
                "backbone": state["cnn"].backbone_name,
                "model_loaded": bool(state["cnn_loaded"]),
                "summary": (
                    f"Fine-tuned {state['cnn'].backbone_name} score."
                    if state["cnn_loaded"]
                    else "ImageNet backbone fallback (train on Colab to load cnn_best.pt)."
                ),
            },
            "frequency": freq_report,
            "depth": depth_report,
            "metadata": metadata_report,
        },
    }
