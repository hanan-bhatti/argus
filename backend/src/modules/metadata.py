"""Rule-based EXIF and provenance metadata inspection.

Reads raw metadata BEFORE any resizing or re-encoding. Absence of metadata is
never treated as proof that an image is real (social media & screenshots strip it).
"""

from __future__ import annotations

import io
from typing import Any

from PIL import ExifTags, Image

AI_SOFTWARE_KEYWORDS = (
    "midjourney",
    "stable diffusion",
    "automatic1111",
    "comfyui",
    "dall-e",
    "dalle",
    "firefly",
    "imagen",
    "invokeai",
    "novelai",
    "biggan",
    "glide",
    "wukong",
    "vqdm",
    "flux",
    "c2pa",
    "synthid",
    "ai generated",
    "ai-generated",
)


def inspect_metadata(raw_bytes: bytes) -> dict[str, Any]:
    """Extract provenance signals from raw image bytes."""
    result: dict[str, Any] = {
        "has_exif": False,
        "camera_make": None,
        "camera_model": None,
        "software": None,
        "ai_signature_found": False,
        "matched_keywords": [],
        "signal": "neutral",  # "suspicious" | "camera_present" | "neutral"
        "summary": "No embedded EXIF metadata found (common for shared images).",
        "raw_tags": {},
    }

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            info = dict(img.info or {})
            exif_data = img.getexif()
            tags: dict[str, str] = {}

            if exif_data and len(exif_data) > 0:
                result["has_exif"] = True
                for tag_id, value in exif_data.items():
                    name = str(ExifTags.TAGS.get(tag_id, tag_id))
                    tags[name] = str(value)[:200]

            # Include PNG text chunks / XMP strings when present
            for k, v in info.items():
                if isinstance(v, (str, bytes)):
                    text_val = v.decode("utf-8", errors="ignore") if isinstance(v, bytes) else v
                    if k.lower() in {"parameters", "prompt", "workflow", "software", "comment", "xmp"}:
                        tags[k] = text_val[:300]

            result["camera_make"] = tags.get("Make")
            result["camera_model"] = tags.get("Model")
            result["software"] = tags.get("Software")
            result["raw_tags"] = {k: tags[k] for k in list(tags.keys())[:15]}

            searchable = " ".join(f"{k} {v}" for k, v in tags.items()).lower()
            matched = [kw for kw in AI_SOFTWARE_KEYWORDS if kw in searchable]
            if matched:
                result["ai_signature_found"] = True
                result["matched_keywords"] = matched
                result["signal"] = "suspicious"
                result["summary"] = f"AI generation/editing keyword(s) found in metadata: {', '.join(matched)}."
            elif result["camera_make"] or result["camera_model"]:
                result["signal"] = "camera_present"
                cam = " ".join(x for x in (result["camera_make"], result["camera_model"]) if x)
                result["summary"] = f"Camera EXIF present ({cam}). Note: EXIF can still be spoofed."
            elif result["has_exif"]:
                result["signal"] = "neutral"
                result["summary"] = "Partial metadata present without camera make/model or AI markers."

    except Exception as exc:
        result["summary"] = f"Could not parse metadata: {exc}"

    return result
