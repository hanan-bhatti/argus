import type { PredictionResult } from "@/components/ResultsPanel";

function sigmoid(z: number) {
  return 1 / (1 + Math.exp(-z));
}

function formatVerdict(v: PredictionResult["verdict"]) {
  if (v === "likely_ai_generated") return "Likely AI-generated";
  if (v === "likely_real") return "Likely a real photo";
  return "Inconclusive";
}

function formatOdds(z: number): string {
  const odds = Math.exp(Math.max(-10, Math.min(10, z)));
  if (odds >= 100) return `${Math.round(odds)}:1 AI`;
  if (odds >= 10) return `${odds.toFixed(0)}:1 AI`;
  if (odds >= 1) return `${odds.toFixed(1)}:1 AI`;
  const inv = 1 / Math.max(odds, 1e-4);
  if (inv >= 100) return `${Math.round(inv)}:1 Real`;
  if (inv >= 10) return `${inv.toFixed(0)}:1 Real`;
  return `${inv.toFixed(1)}:1 Real`;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawContainedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const scale = Math.min(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2;
  ctx.drawImage(img, dx, dy, dw, dh);
}

export async function downloadReportPng(
  result: PredictionResult,
  previewUrl: string | null
): Promise<void> {
  const W = 1600;
  const H = 980;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const pad = 64;
  const mono = 'ui-monospace, "IBM Plex Mono", monospace';
  const sans = '"Plus Jakarta Sans", Inter, system-ui, sans-serif';

  // Background
  ctx.fillStyle = "#050506";
  ctx.fillRect(0, 0, W, H);

  // Subtle corner reticle ticks
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.lineWidth = 2;
  const r = 24;
  const m = 28;
  ctx.beginPath();
  ctx.moveTo(m, m + r); ctx.lineTo(m, m); ctx.lineTo(m + r, m);
  ctx.moveTo(W - m - r, m); ctx.lineTo(W - m, m); ctx.lineTo(W - m, m + r);
  ctx.moveTo(m, H - m - r); ctx.lineTo(m, H - m); ctx.lineTo(m + r, H - m);
  ctx.moveTo(W - m - r, H - m); ctx.lineTo(W - m, H - m); ctx.lineTo(W - m, H - m - r);
  ctx.stroke();

  // Top meta bar
  ctx.fillStyle = "#f5f5f4";
  ctx.font = `500 22px ${sans}`;
  ctx.fillText("Argus", pad, 76);

  ctx.fillStyle = "#808086";
  ctx.font = `400 15px ${mono}`;
  ctx.textAlign = "right";
  const stamp = new Date().toISOString().slice(0, 10);
  ctx.fillText(`${result.filename}  ·  ${(result.inference_ms / 1000).toFixed(1)}s  ·  ${stamp}`, W - pad, 76);
  ctx.textAlign = "left";

  // Top hairline
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, 100);
  ctx.lineTo(W - pad, 100);
  ctx.stroke();

  // Verdict header
  const logitZ =
    result.logit_z ??
    Math.log(
      Math.max(1e-4, Math.min(1 - 1e-4, result.probability_ai)) /
        (1 - Math.max(1e-4, Math.min(1 - 1e-4, result.probability_ai)))
    );

  ctx.fillStyle = "#9a9a9e";
  ctx.font = `400 14px ${mono}`;
  ctx.fillText("VERDICT", pad, 146);

  ctx.fillStyle = "#ffffff";
  ctx.font = `300 62px ${sans}`;
  ctx.fillText(formatVerdict(result.verdict), pad, 214);

  // Right-aligned metrics
  const stats = [
    { label: "AI PROBABILITY", value: `${(result.probability_ai * 100).toFixed(1)}%` },
    { label: "LOGIT (z)", value: `${logitZ >= 0 ? "+" : ""}${logitZ.toFixed(3)}` },
    { label: "ODDS RATIO", value: formatOdds(logitZ) },
  ];
  let sx = W - pad - 540;
  for (const s of stats) {
    ctx.fillStyle = "#808086";
    ctx.font = `400 12px ${mono}`;
    ctx.fillText(s.label, sx, 160);
    ctx.fillStyle = "#f5f5f4";
    ctx.font = `400 30px ${mono}`;
    ctx.fillText(s.value, sx, 200);
    sx += 190;
  }

  // Visual plates row
  const plates: { label: string; src: string | null }[] = [
    { label: "ORIGINAL", src: previewUrl },
    { label: "GRAD-CAM", src: result.gradcam_overlay },
  ];
  if (result.evidence.depth.depth_map_image) {
    plates.push({ label: "MIDAS DEPTH", src: result.evidence.depth.depth_map_image });
  }
  if (result.evidence.frequency.spectrum_image) {
    plates.push({ label: "2D FFT SPECTRUM", src: result.evidence.frequency.spectrum_image });
  }

  const loaded = await Promise.all(plates.map((p) => (p.src ? loadImage(p.src) : Promise.resolve(null))));
  const plateTop = 264;
  const plateH = 300;
  const gap = 22;
  const plateW = (W - pad * 2 - gap * (plates.length - 1)) / plates.length;

  plates.forEach((p, idx) => {
    const px = pad + idx * (plateW + gap);
    ctx.fillStyle = "#0c0d10";
    ctx.fillRect(px, plateTop, plateW, plateH);
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.strokeRect(px, plateTop, plateW, plateH);

    const img = loaded[idx];
    if (img) {
      drawContainedImage(ctx, img, px + 14, plateTop + 34, plateW - 28, plateH - 48);
    }
    ctx.fillStyle = "#9a9a9e";
    ctx.font = `400 12px ${mono}`;
    ctx.fillText(p.label, px + 14, plateTop + 22);
  });

  // Bottom split: Sigmoid curve (left) + Branch scores (right)
  const botTop = 610;
  const botH = 270;
  const leftW = 860;
  const rightX = pad + leftW + 40;
  const rightW = W - pad - rightX;

  // Sigmoid panel
  ctx.fillStyle = "#0c0d10";
  ctx.fillRect(pad, botTop, leftW, botH);
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.strokeRect(pad, botTop, leftW, botH);

  ctx.fillStyle = "#9a9a9e";
  ctx.font = `400 13px ${mono}`;
  ctx.fillText("SIGMOID FUSION CURVE  ·  p = σ(z)", pad + 24, botTop + 30);

  const gx = pad + 56;
  const gy = botTop + 50;
  const gw = leftW - 84;
  const gh = botH - 92;
  const zMin = -7;
  const zMax = 7;
  const xOf = (z: number) => gx + ((Math.max(zMin, Math.min(zMax, z)) - zMin) / (zMax - zMin)) * gw;
  const yOf = (prob: number) => gy + (1 - Math.max(0, Math.min(1, prob))) * gh;

  // Inconclusive band
  const yHigh = yOf(result.thresholds.t_high);
  const yLow = yOf(result.thresholds.t_low);
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  ctx.fillRect(gx, yHigh, gw, yLow - yHigh);

  // Threshold dashed lines
  ctx.setLineDash([4, 5]);
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.beginPath();
  ctx.moveTo(gx, yHigh); ctx.lineTo(gx + gw, yHigh);
  ctx.moveTo(gx, yLow); ctx.lineTo(gx + gw, yLow);
  ctx.stroke();
  ctx.setLineDash([]);

  // Axes
  ctx.strokeStyle = "rgba(255,255,255,0.26)";
  ctx.beginPath();
  ctx.moveTo(gx, gy); ctx.lineTo(gx, gy + gh); ctx.lineTo(gx + gw, gy + gh);
  ctx.stroke();

  // Curve
  ctx.strokeStyle = "#f5f5f4";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let i = 0; i <= 140; i++) {
    const z = zMin + (i / 140) * (zMax - zMin);
    const cx = xOf(z);
    const cy = yOf(sigmoid(z));
    if (i === 0) ctx.moveTo(cx, cy);
    else ctx.lineTo(cx, cy);
  }
  ctx.stroke();

  // Dot
  const dotX = xOf(logitZ);
  const dotY = yOf(result.probability_ai);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.beginPath(); ctx.arc(dotX, dotY, 12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f5f5f4";
  ctx.beginPath(); ctx.arc(dotX, dotY, 5.5, 0, Math.PI * 2); ctx.fill();

  // Axis ticks
  ctx.fillStyle = "#808086";
  ctx.font = `400 11px ${mono}`;
  [-6, -3, 0, 3, 6].forEach((z) => {
    ctx.textAlign = "center";
    ctx.fillText(z > 0 ? `+${z}` : `${z}`, xOf(z), gy + gh + 22);
  });
  ctx.textAlign = "right";
  [0, 0.5, 1].forEach((t) => {
    ctx.fillText(`${Math.round(t * 100)}%`, gx - 10, yOf(t) + 4);
  });
  ctx.textAlign = "left";

  // Branch panel (right)
  ctx.fillStyle = "#0c0d10";
  ctx.fillRect(rightX, botTop, rightW, botH);
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.strokeRect(rightX, botTop, rightW, botH);

  ctx.fillStyle = "#9a9a9e";
  ctx.font = `400 13px ${mono}`;
  ctx.fillText("BRANCH SIGNALS", rightX + 24, botTop + 30);

  const cnnName =
    result.evidence.cnn.backbone === "efficientnet_b0"
      ? "EfficientNet-B0"
      : result.evidence.cnn.backbone === "convnext_tiny" || !result.evidence.cnn.backbone
      ? "ConvNeXt-Tiny"
      : result.evidence.cnn.backbone;
  const branches = [
    { label: `CNN (${cnnName})`, score: result.evidence.cnn.score },
    { label: "Frequency (2D FFT)", score: result.evidence.frequency.score },
    { label: "Depth (MiDaS)", score: result.evidence.depth.score },
  ];
  let by = botTop + 72;
  for (const b of branches) {
    ctx.fillStyle = "#d4d4d8";
    ctx.font = `400 15px ${sans}`;
    ctx.fillText(b.label, rightX + 24, by);
    ctx.fillStyle = "#ffffff";
    ctx.font = `400 16px ${mono}`;
    ctx.textAlign = "right";
    ctx.fillText(`${Math.round(b.score * 100)}%`, rightX + rightW - 24, by);
    ctx.textAlign = "left";

    ctx.fillStyle = "rgba(255,255,255,0.1)";
    ctx.fillRect(rightX + 24, by + 12, rightW - 48, 4);
    ctx.fillStyle = "#f5f5f4";
    ctx.fillRect(rightX + 24, by + 12, (rightW - 48) * Math.max(0, Math.min(1, b.score)), 4);
    by += 54;
  }

  // Metadata row
  ctx.fillStyle = "#808086";
  ctx.font = `400 13px ${mono}`;
  ctx.fillText(
    `EXIF: ${result.evidence.metadata.has_exif ? result.evidence.metadata.signal.replace("_", " ") : "no embedded tags"}`,
    rightX + 24,
    botTop + botH - 24
  );

  // Footer disclaimer
  ctx.fillStyle = "#6e6e74";
  ctx.font = `400 13px ${mono}`;
  ctx.fillText(
    "Probabilistic estimate, not proof of authenticity.  ·  Argus, Dept. of Computer Science, UET",
    pad,
    H - 42
  );

  // Trigger download
  const baseName = result.filename.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]+/g, "-") || "image";
  const link = document.createElement("a");
  link.download = `argus-report-${baseName}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}
