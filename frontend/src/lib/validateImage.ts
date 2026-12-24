/**
 * Client-side raster image validation before uploading to the backend.
 * Checks extension, MIME type, file size, and actual magic bytes in the file header.
 */

const MAX_BYTES = 15 * 1024 * 1024; // 15 MB
const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/bmp",
  "image/tiff",
]);
const ALLOWED_EXT = /\.(jpe?g|png|webp|gif|bmp|tiff?)$/i;

function matchesMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return true;
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return true;
  }
  // GIF: GIF87a or GIF89a
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return true;
  }
  // BMP: BM
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) return true;
  // TIFF: II*\0 or MM\0*
  if (
    (bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) ||
    (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a)
  ) {
    return true;
  }
  return false;
}

export async function validateImageFile(
  file: File
): Promise<{ valid: true } | { valid: false; reason: string }> {
  if (!file) {
    return { valid: false, reason: "No file selected." };
  }
  if (file.size === 0) {
    return { valid: false, reason: "That file is empty." };
  }
  if (file.size > MAX_BYTES) {
    return {
      valid: false,
      reason: `File is too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Max allowed is 15 MB.`,
    };
  }
  if (file.type === "image/svg+xml" || /\.svg$/i.test(file.name)) {
    return {
      valid: false,
      reason: "SVG files are blocked for security. Upload a JPEG, PNG, WebP, GIF, BMP, or TIFF image.",
    };
  }
  if (file.type && !ALLOWED_MIME.has(file.type)) {
    return {
      valid: false,
      reason: `Unsupported file type (${file.type}). Use JPEG, PNG, WebP, GIF, BMP, or TIFF.`,
    };
  }
  if (!file.type && !ALLOWED_EXT.test(file.name)) {
    return {
      valid: false,
      reason: "Unsupported file extension. Use JPEG, PNG, WebP, GIF, BMP, or TIFF.",
    };
  }

  try {
    const header = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    if (!matchesMagicBytes(header)) {
      return {
        valid: false,
        reason: "This file doesn't look like a real image inside (invalid file signature).",
      };
    }
  } catch {
    return { valid: false, reason: "Could not read the selected file." };
  }

  return { valid: true };
}
