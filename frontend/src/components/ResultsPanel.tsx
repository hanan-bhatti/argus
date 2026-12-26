"use client";

import React, { useState } from "react";
import SigmoidChart from "@/components/SigmoidChart";
import { downloadReportPng } from "@/lib/exportReport";

export interface PredictionResult {
  filename: string;
  verdict: "likely_ai_generated" | "likely_real" | "inconclusive";
  probability_ai: number;
  logit_z?: number;
  weights?: {
    intercept: number;
    w_cnn: number;
    w_freq: number;
    w_depth: number;
  };
  thresholds: { t_low: number; t_high: number };
  weights_loaded: boolean;
  inference_ms: number;
  gradcam_overlay: string;
  evidence: {
    cnn: { score: number; backbone?: string; model_loaded: boolean; summary: string };
    frequency: {
      score: number;
      high_to_low_energy_ratio: number;
      energy?: { low: number; mid: number; high: number; std: number };
      radial_profile?: number[];
      spectrum_image?: string;
      model_loaded: boolean;
      summary: string;
    };
    depth: {
      score: number;
      edge_agreement: number | null;
      stats?: {
        mean: number;
        std: number;
        grad_mean: number;
        grad_std: number;
        laplacian_var: number;
      };
      depth_map_image?: string;
      midas_loaded: boolean;
      model_loaded: boolean;
      summary: string;
    };
    metadata: {
      has_exif: boolean;
      camera_make: string | null;
      camera_model: string | null;
      software: string | null;
      ai_signature_found: boolean;
      matched_keywords: string[];
      signal: "suspicious" | "camera_present" | "neutral";
      summary: string;
    };
  };
}

type ViewTab = "compare" | "heatmap" | "depth" | "frequency";

function formatVerdict(v: PredictionResult["verdict"]) {
  if (v === "likely_ai_generated") return "Likely AI-generated";
  if (v === "likely_real") return "Likely a real photo";
  return "Inconclusive";
}

function computeFallbackLogit(prob: number): number {
  const clamped = Math.max(1e-4, Math.min(1 - 1e-4, prob));
  return Math.log(clamped / (1 - clamped));
}

function RadialProfileChart({ profile }: { profile: number[] }) {
  const svgRef = React.useRef<SVGSVGElement | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const w = 520;
  const h = 196;
  const padL = 38;
  const padR = 16;
  const padT = 20;
  const padB = 34;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;

  const min = Math.min(...profile);
  const max = Math.max(...profile);
  const span = Math.max(0.01, max - min);
  const n = Math.max(1, profile.length - 1);

  const xOf = (i: number) => padL + (i / n) * innerW;
  const yOf = (v: number) => padT + (1 - (v - min) / span) * innerH;

  const pts = profile.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`);
  const areaPts = [
    `${padL},${padT + innerH}`,
    ...pts,
    `${padL + innerW},${padT + innerH}`,
  ].join(" ");

  const lowEndX = padL + 0.2 * innerW;
  const midEndX = padL + 0.6 * innerW;

  const handleMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const el = svgRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * w;
    if (svgX < padL || svgX > w - padR) {
      setHoverIdx(null);
      return;
    }
    const idx = Math.round(((svgX - padL) / innerW) * n);
    setHoverIdx(Math.max(0, Math.min(profile.length - 1, idx)));
  };

  const zoneName = (i: number) => {
    const frac = i / n;
    if (frac < 0.2) return "Low freq";
    if (frac < 0.6) return "Mid freq";
    return "High freq";
  };

  const hx = hoverIdx !== null ? xOf(hoverIdx) : 0;
  const hy = hoverIdx !== null ? yOf(profile[hoverIdx]) : 0;
  const tipW = 128;
  const tipH = 44;
  const tx = hx + 12 + tipW > w - padR ? hx - tipW - 12 : hx + 12;
  const ty = Math.max(padT + 2, Math.min(padT + innerH - tipH - 2, hy - tipH / 2));

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${w} ${h}`}
      className="w-full h-auto block cursor-crosshair touch-none select-none"
      role="img"
      aria-label="2D FFT radial energy profile from low to high frequency"
      onPointerMove={handleMove}
      onPointerLeave={() => setHoverIdx(null)}
    >
      <defs>
        <linearGradient id="fftAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgba(255,255,255,0.16)" />
          <stop offset="100%" stopColor="rgba(255,255,255,0.0)" />
        </linearGradient>
      </defs>

      {/* Band shading matching backend 0.2 / 0.6 radial cuts */}
      <rect x={padL} y={padT} width={lowEndX - padL} height={innerH} fill="rgba(255,255,255,0.035)" />
      <rect x={midEndX} y={padT} width={w - padR - midEndX} height={innerH} fill="rgba(255,255,255,0.02)" />

      {/* Horizontal gridlines */}
      {[0, 0.25, 0.5, 0.75, 1].map((t) => {
        const y = padT + t * innerH;
        return (
          <line
            key={t}
            x1={padL}
            y1={y}
            x2={w - padR}
            y2={y}
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="1"
          />
        );
      })}

      {/* Band separator lines */}
      <line x1={lowEndX} y1={padT} x2={lowEndX} y2={padT + innerH} stroke="rgba(255,255,255,0.18)" strokeDasharray="3 4" />
      <line x1={midEndX} y1={padT} x2={midEndX} y2={padT + innerH} stroke="rgba(255,255,255,0.18)" strokeDasharray="3 4" />

      {/* Axes */}
      <line x1={padL} y1={padT + innerH} x2={w - padR} y2={padT + innerH} stroke="rgba(255,255,255,0.28)" />
      <line x1={padL} y1={padT} x2={padL} y2={padT + innerH} stroke="rgba(255,255,255,0.28)" />

      {/* Area + curve */}
      <polygon points={areaPts} fill="url(#fftAreaGrad)" />
      <polyline fill="none" stroke="#f5f5f4" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" points={pts.join(" ")} />

      {/* Zone headers */}
      <text x={(padL + lowEndX) / 2} y={padT + 12} textAnchor="middle" fill="#808086" fontSize="9.5" fontFamily="var(--font-mono), monospace">
        LOW
      </text>
      <text x={(lowEndX + midEndX) / 2} y={padT + 12} textAnchor="middle" fill="#808086" fontSize="9.5" fontFamily="var(--font-mono), monospace">
        MID
      </text>
      <text x={(midEndX + w - padR) / 2} y={padT + 12} textAnchor="middle" fill="#808086" fontSize="9.5" fontFamily="var(--font-mono), monospace">
        HIGH
      </text>

      {/* Y axis min/max */}
      <text x={padL - 7} y={padT + 4} textAnchor="end" fill="#808086" fontSize="9.5" fontFamily="var(--font-mono), monospace">
        {max.toFixed(1)}
      </text>
      <text x={padL - 7} y={padT + innerH + 3} textAnchor="end" fill="#808086" fontSize="9.5" fontFamily="var(--font-mono), monospace">
        {min.toFixed(1)}
      </text>

      {/* X axis ticks */}
      <text x={padL} y={h - 10} fill="#9a9a9e" fontSize="10" fontFamily="var(--font-mono), monospace">
        DC (0)
      </text>
      <text x={padL + innerW / 2} y={h - 10} textAnchor="middle" fill="#9a9a9e" fontSize="10" fontFamily="var(--font-mono), monospace">
        Radial frequency bin
      </text>
      <text x={w - padR} y={h - 10} textAnchor="end" fill="#9a9a9e" fontSize="10" fontFamily="var(--font-mono), monospace">
        Bin {profile.length}
      </text>

      {/* Interactive hover scrubber */}
      {hoverIdx !== null && (
        <g pointerEvents="none">
          <line x1={hx} y1={padT} x2={hx} y2={padT + innerH} stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
          <circle cx={hx} cy={hy} r="4" fill="#f5f5f4" />
          <circle cx={hx} cy={hy} r="8" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="1" />
          <g transform={`translate(${tx.toFixed(1)}, ${ty.toFixed(1)})`}>
            <rect width={tipW} height={tipH} rx="4" fill="#15161b" stroke="rgba(255,255,255,0.25)" />
            <text x="10" y="18" fill="#f5f5f4" fontSize="11" fontFamily="var(--font-mono), monospace">
              Bin {hoverIdx + 1} · {profile[hoverIdx].toFixed(2)}
            </text>
            <text x="10" y="34" fill="#a1a1a6" fontSize="10" fontFamily="var(--font-mono), monospace">
              {zoneName(hoverIdx)}
            </text>
          </g>
        </g>
      )}
    </svg>
  );
}

function ImagePlate({
  src,
  alt,
  label,
}: {
  src: string | null | undefined;
  alt: string;
  label: string;
}) {
  return (
    <div className="border border-white/12 bg-[#08090c] p-4 sm:p-5 flex items-center justify-center">
      <div className="relative inline-block max-w-full">
        {src && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={alt}
            className="max-h-[440px] max-w-full w-auto h-auto object-contain block"
          />
        )}
        <span aria-hidden="true" className="absolute -top-1.5 -left-1.5 w-3 h-3 border-t border-l border-white/45 pointer-events-none" />
        <span aria-hidden="true" className="absolute -top-1.5 -right-1.5 w-3 h-3 border-t border-r border-white/45 pointer-events-none" />
        <span aria-hidden="true" className="absolute -bottom-1.5 -left-1.5 w-3 h-3 border-b border-l border-white/45 pointer-events-none" />
        <span aria-hidden="true" className="absolute -bottom-1.5 -right-1.5 w-3 h-3 border-b border-r border-white/45 pointer-events-none" />
        <span className="absolute top-2.5 left-2.5 bg-[#050506]/80 border border-white/15 px-2 py-0.5 text-[10.5px] font-mono-num text-white/90 pointer-events-none">
          {label}
        </span>
      </div>
    </div>
  );
}

export default function ResultsPanel({
  result,
  preview,
}: {
  result: PredictionResult;
  preview: string | null;
}) {
  const [tab, setTab] = useState<ViewTab>("compare");
  const [wipe, setWipe] = useState(50);
  const [depthMode, setDepthMode] = useState<"side" | "overlay">("side");
  const [depthAlpha, setDepthAlpha] = useState(65);
  const [showTech, setShowTech] = useState(false);
  const [exporting, setExporting] = useState(false);
  const compareRef = React.useRef<HTMLDivElement | null>(null);
  const draggingWipeRef = React.useRef(false);

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await downloadReportPng(result, preview);
    } finally {
      setExporting(false);
    }
  };

  const updateWipeFromClientX = (clientX: number) => {
    const el = compareRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const next = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    setWipe(next);
  };

  const logitZ = result.logit_z ?? computeFallbackLogit(result.probability_ai);
  const durationSec = (result.inference_ms / 1000).toFixed(1);

  const weights = result.weights;
  const contributions = weights
    ? [
        {
          label: `CNN (${result.evidence.cnn.backbone === "efficientnet_b0" ? "EfficientNet-B0" : result.evidence.cnn.backbone === "convnext_tiny" || !result.evidence.cnn.backbone ? "ConvNeXt-Tiny" : result.evidence.cnn.backbone})`,
          value: weights.w_cnn * result.evidence.cnn.score,
          detail: `${weights.w_cnn.toFixed(2)} × ${result.evidence.cnn.score.toFixed(2)}`,
        },
        {
          label: "Frequency (2D FFT)",
          value: weights.w_freq * result.evidence.frequency.score,
          detail: `${weights.w_freq.toFixed(2)} × ${result.evidence.frequency.score.toFixed(2)}`,
        },
        {
          label: "Depth (MiDaS)",
          value: weights.w_depth * result.evidence.depth.score,
          detail: `${weights.w_depth.toFixed(2)} × ${result.evidence.depth.score.toFixed(2)}`,
        },
        {
          label: "Intercept (w₀)",
          value: weights.intercept,
          detail: "bias term",
        },
      ]
    : [];

  const maxAbs = Math.max(1, ...contributions.map((c) => Math.abs(c.value)));

  return (
    <div className="space-y-14">
      {/* Tier 1: Simple Verdict (Always Visible) */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-8">
        <div>
          <p className="text-[12px] font-mono-num text-[#9a9a9e] mb-2">Verdict</p>
          <h2 className="text-[clamp(38px,6vw,66px)] font-light tracking-[-0.03em] leading-none text-white">
            {formatVerdict(result.verdict)}
          </h2>
          <p className="mt-4 text-[13px] font-mono-num text-[#9a9a9e]">
            {(result.probability_ai * 100).toFixed(1)}% AI probability · {durationSec}s ·{" "}
            <span className="text-[#b4b4b8]">{result.filename}</span>
          </p>
        </div>
        <div className="max-w-sm text-[13px] text-[#9a9a9e] leading-[1.6] flex flex-col md:items-end gap-3">
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="press-target inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/[0.03] px-4 py-2 text-[12px] font-mono-num text-white hover-brighten hover:bg-white hover:text-[#050506] disabled:opacity-50 w-fit"
          >
            <span>{exporting ? "Exporting..." : "Download report (PNG)"}</span>
            <span aria-hidden="true">↓</span>
          </button>
          <p className="md:text-right">
            Scores between {Math.round(result.thresholds.t_low * 100)}% and{" "}
            {Math.round(result.thresholds.t_high * 100)}% are marked inconclusive.
          </p>
          {!result.evidence.metadata.has_exif && (
            <p className="text-[#d4d4d8] md:text-right">
              No camera EXIF found. Shared or screenshotted photos strip metadata, and flat graphics fall outside typical camera photos.
            </p>
          )}
        </div>
      </div>

      {/* Tier 2: Visual Evidence Inspector (Tabbed) */}
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Visual evidence views">
            {(
              [
                { id: "compare", label: "Compare" },
                { id: "heatmap", label: "Heatmap" },
                { id: "depth", label: "Depth (2D)" },
                { id: "frequency", label: "Frequency (2D FFT)" },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(item.id)}
                  className={`press-target rounded-full px-4 py-1.5 text-[12px] border ${
                    active
                      ? "bg-white text-[#050506] border-white font-medium"
                      : "bg-transparent text-[#b4b4b8] border-white/15 hover-brighten hover:text-white"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
          <p className="text-[12px] text-[#808086]">
            {tab === "compare" && "Drag to compare original photo and Grad-CAM focus"}
            {tab === "heatmap" && "Brighter regions carried more weight in the CNN score"}
            {tab === "depth" && "Estimated relative depth map from MiDaS"}
            {tab === "frequency" && "Centered 2D Fourier log-magnitude spectrum"}
          </p>
        </div>

        <div key={tab} className="panel-enter">
          {tab === "compare" && (
            <div className="space-y-3">
              <div className="w-full border border-white/12 bg-[#0c0d10] flex items-center justify-center overflow-hidden">
                <div
                  ref={compareRef}
                  onPointerDown={(e) => {
                    draggingWipeRef.current = true;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    updateWipeFromClientX(e.clientX);
                  }}
                  onPointerMove={(e) => {
                    if (!draggingWipeRef.current) return;
                    updateWipeFromClientX(e.clientX);
                  }}
                  onPointerUp={() => {
                    draggingWipeRef.current = false;
                  }}
                  onPointerCancel={() => {
                    draggingWipeRef.current = false;
                  }}
                  className="relative inline-block max-w-full select-none touch-none cursor-ew-resize"
                >
                  {/* Base: Original */}
                  {preview && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={preview}
                      alt="Original uploaded photo"
                      draggable={false}
                      className="max-h-[540px] max-w-full w-auto h-auto object-contain block pointer-events-none"
                    />
                  )}
                  {/* Top clipped layer: Grad-CAM */}
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{ clipPath: `inset(0 ${100 - wipe}% 0 0)` }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={result.gradcam_overlay}
                      alt="Grad-CAM heatmap overlay"
                      draggable={false}
                      className="w-full h-full object-contain block"
                    />
                  </div>
                  {/* Vertical divider line + centered drag knob */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-y-0 w-px bg-white/90 pointer-events-none"
                    style={{ left: `${wipe}%` }}
                  >
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#050506]/90 border border-white/90 flex items-center justify-center text-[11px] font-mono-num text-white shadow-sm">
                      ↔
                    </div>
                  </div>
                  {/* Corner labels */}
                  <span className="absolute top-3 left-3 bg-[#050506]/75 border border-white/15 px-2.5 py-0.5 text-[11px] font-mono-num text-white/90 pointer-events-none">
                    Grad-CAM
                  </span>
                  <span className="absolute top-3 right-3 bg-[#050506]/75 border border-white/15 px-2.5 py-0.5 text-[11px] font-mono-num text-white/90 pointer-events-none">
                    Original
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono-num text-[#808086]">
                <span>Grad-CAM {Math.round(wipe)}%</span>
                <button
                  type="button"
                  onClick={() => setWipe(50)}
                  className="hover:text-white transition-colors"
                >
                  Reset 50%
                </button>
              </div>
            </div>
          )}

          {tab === "heatmap" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <ImagePlate src={preview} alt="Original uploaded image" label="Original" />
                <ImagePlate src={result.gradcam_overlay} alt="Grad-CAM heat map" label="Grad-CAM focus" />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-3.5 text-[11px] font-mono-num text-[#9a9a9e]">
                <div className="flex items-center gap-3">
                  <span>Low weight</span>
                  <div
                    className="h-2 w-28 sm:w-36"
                    style={{
                      background:
                        "linear-gradient(90deg, #1b1e63 0%, #2492d9 35%, #e8db46 70%, #e03a28 100%)",
                    }}
                  />
                  <span>High weight</span>
                </div>
                <span className="text-[#808086]">
                  CNN attention map · {Math.round(result.evidence.cnn.score * 100)}% score
                </span>
              </div>
            </div>
          )}

          {tab === "depth" && (
            <div className="space-y-5">
              {result.evidence.depth.depth_map_image ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5">
                      {(["side", "overlay"] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setDepthMode(m)}
                          className={`press-target rounded-full px-3 py-1 text-[11px] font-mono-num border ${
                            depthMode === m
                              ? "border-white text-white bg-white/[0.08]"
                              : "border-white/15 text-[#9a9a9e] hover-brighten hover:text-white"
                          }`}
                        >
                          {m === "side" ? "Side by side" : "Overlay blend"}
                        </button>
                      ))}
                    </div>

                    {depthMode === "overlay" && (
                      <div className="flex items-center gap-3 w-48">
                        <span className="text-[11px] font-mono-num text-[#808086]">Opacity</span>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={depthAlpha}
                          onChange={(e) => setDepthAlpha(Number(e.target.value))}
                          className="argus-slider"
                          aria-label="Depth overlay opacity"
                        />
                        <span className="text-[11px] font-mono-num text-[#b4b4b8] w-8 text-right">
                          {depthAlpha}%
                        </span>
                      </div>
                    )}
                  </div>

                  {depthMode === "side" ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <ImagePlate src={preview} alt="Original photo" label="Original" />
                      <ImagePlate src={result.evidence.depth.depth_map_image} alt="2D MiDaS depth map" label="MiDaS Depth" />
                    </div>
                  ) : (
                    <div className="border border-white/12 bg-[#08090c] p-4 sm:p-6 flex items-center justify-center">
                      <div className="relative inline-block max-w-full">
                        {preview && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={preview}
                            alt="Original photo"
                            className="max-h-[460px] max-w-full w-auto h-auto object-contain block"
                          />
                        )}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={result.evidence.depth.depth_map_image}
                          alt="2D depth overlay"
                          className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                          style={{ opacity: depthAlpha / 100 }}
                        />
                        <span className="absolute top-2.5 left-2.5 bg-[#050506]/80 border border-white/15 px-2 py-0.5 text-[10.5px] font-mono-num text-white/90 pointer-events-none">
                          Depth overlay · {depthAlpha}%
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Inferno depth scale legend */}
                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-3.5 text-[11px] font-mono-num text-[#9a9a9e]">
                    <div className="flex items-center gap-3">
                      <span>Far</span>
                      <div
                        className="h-2 w-28 sm:w-36"
                        style={{
                          background:
                            "linear-gradient(90deg, #000004 0%, #420a68 28%, #932667 52%, #dd513a 74%, #fca50a 90%, #fcffa4 100%)",
                        }}
                      />
                      <span>Near</span>
                    </div>
                    {result.evidence.depth.edge_agreement !== null &&
                      Math.abs(result.evidence.depth.edge_agreement) < 0.05 &&
                      (result.evidence.depth.stats?.laplacian_var ?? 1) < 0.01 && (
                        <span className="text-[#d4d4d8]">
                          Nearly flat scene — typical of a page, screenshot, or graphic.
                        </span>
                      )}
                  </div>
                </div>
              ) : (
                <div
                  role="alert"
                  className="border border-rose-500/35 bg-rose-500/10 px-5 py-4 text-[13px] text-rose-200"
                >
                  Could not load the 2D depth map for this image.
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 border-t border-white/10 pt-5">
                <div>
                  <p className="text-[11px] font-mono-num text-[#808086]">Depth score</p>
                  <p className="text-[22px] font-light font-mono-num text-white mt-1">
                    {Math.round(result.evidence.depth.score * 100)}%
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-mono-num text-[#808086]">Edge agreement</p>
                  <p className="text-[22px] font-light font-mono-num text-white mt-1">
                    {result.evidence.depth.edge_agreement !== null
                      ? result.evidence.depth.edge_agreement.toFixed(3)
                      : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-mono-num text-[#808086]">Depth spread (std)</p>
                  <p className="text-[22px] font-light font-mono-num text-white mt-1">
                    {result.evidence.depth.stats
                      ? result.evidence.depth.stats.std.toFixed(3)
                      : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-mono-num text-[#808086]">Laplacian variance</p>
                  <p className="text-[22px] font-light font-mono-num text-white mt-1">
                    {result.evidence.depth.stats
                      ? result.evidence.depth.stats.laplacian_var.toFixed(4)
                      : "—"}
                  </p>
                </div>
              </div>
            </div>
          )}

          {tab === "frequency" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                <div className="lg:col-span-5 flex flex-col">
                  {result.evidence.frequency.spectrum_image ? (
                    <div className="border border-white/12 bg-[#08090c] p-4 sm:p-5 flex-1 flex flex-col items-center justify-between gap-3">
                      <div className="w-full flex items-center justify-between text-[11px] font-mono-num text-[#808086]">
                        <span className="text-[#d4d4d8]">2D FFT spectrum</span>
                        <span>log |F(u, v)|</span>
                      </div>
                      <div className="relative inline-block">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={result.evidence.frequency.spectrum_image}
                          alt="2D FFT log-magnitude spectrum"
                          className="max-h-[290px] w-auto h-auto object-contain block"
                        />
                        <span aria-hidden="true" className="absolute -top-1.5 -left-1.5 w-3 h-3 border-t border-l border-white/45 pointer-events-none" />
                        <span aria-hidden="true" className="absolute -top-1.5 -right-1.5 w-3 h-3 border-t border-r border-white/45 pointer-events-none" />
                        <span aria-hidden="true" className="absolute -bottom-1.5 -left-1.5 w-3 h-3 border-b border-l border-white/45 pointer-events-none" />
                        <span aria-hidden="true" className="absolute -bottom-1.5 -right-1.5 w-3 h-3 border-b border-r border-white/45 pointer-events-none" />
                      </div>
                      <p className="text-[11px] font-mono-num text-[#808086]">
                        Center = low freq · edges = high freq
                      </p>
                    </div>
                  ) : (
                    <div
                      role="alert"
                      className="border border-rose-500/35 bg-rose-500/10 px-5 py-4 text-[13px] text-rose-200"
                    >
                      Could not load the 2D FFT spectrum for this image.
                    </div>
                  )}
                </div>

                <div className="lg:col-span-7 flex flex-col justify-between gap-4">
                  {result.evidence.frequency.radial_profile &&
                    result.evidence.frequency.radial_profile.length > 0 && (
                      <div className="border border-white/12 bg-[#0c0d10] p-5 flex-1">
                        <div className="flex items-baseline justify-between gap-2 mb-3">
                          <p className="text-[12px] text-[#d4d4d8]">
                            Radial energy profile
                          </p>
                          <p className="text-[11px] font-mono-num text-[#808086]">
                            Hover curve to inspect bins
                          </p>
                        </div>
                        <RadialProfileChart
                          profile={result.evidence.frequency.radial_profile}
                        />
                        <p className="mt-3 text-[12px] text-[#9a9a9e]">
                          {result.evidence.frequency.high_to_low_energy_ratio < 0.3
                            ? "Mostly smooth or flat regions with very little high-frequency texture."
                            : result.evidence.frequency.high_to_low_energy_ratio > 0.6
                            ? "Strong fine detail or high-frequency noise across the image."
                            : "Balanced energy falloff from low to high frequencies."}
                        </p>
                      </div>
                    )}

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 border-t border-white/10 pt-4">
                    <div>
                      <p className="text-[11px] font-mono-num text-[#808086]">FFT score</p>
                      <p className="text-[22px] font-light font-mono-num text-white mt-1">
                        {Math.round(result.evidence.frequency.score * 100)}%
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-mono-num text-[#808086]">High / low ratio</p>
                      <p className="text-[22px] font-light font-mono-num text-white mt-1">
                        {result.evidence.frequency.high_to_low_energy_ratio.toFixed(3)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-mono-num text-[#808086]">Low energy</p>
                      <p className="text-[22px] font-light font-mono-num text-white mt-1">
                        {result.evidence.frequency.energy
                          ? result.evidence.frequency.energy.low.toFixed(2)
                          : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-mono-num text-[#808086]">High energy</p>
                      <p className="text-[22px] font-light font-mono-num text-white mt-1">
                        {result.evidence.frequency.energy
                          ? result.evidence.frequency.energy.high.toFixed(2)
                          : "—"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Tier 2: Sigmoid Fusion Curve (Always Visible for Evaluation) */}
      <SigmoidChart
        probability={result.probability_ai}
        logitZ={logitZ}
        tLow={result.thresholds.t_low}
        tHigh={result.thresholds.t_high}
        weights={result.weights}
        scores={{
          cnn: result.evidence.cnn.score,
          freq: result.evidence.frequency.score,
          depth: result.evidence.depth.score,
        }}
      />

      {/* Tier 2/3: Clean Summary Strip + Expandable Technical Details */}
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 border-t border-b border-white/10 py-6">
          {[
            { label: "CNN", value: `${Math.round(result.evidence.cnn.score * 100)}%`, pct: result.evidence.cnn.score * 100 },
            { label: "Frequency", value: `${Math.round(result.evidence.frequency.score * 100)}%`, pct: result.evidence.frequency.score * 100 },
            { label: "Depth", value: `${Math.round(result.evidence.depth.score * 100)}%`, pct: result.evidence.depth.score * 100 },
            { label: "EXIF", value: result.evidence.metadata.signal.replace("_", " "), pct: null },
          ].map((item) => (
            <div key={item.label}>
              <p className="text-[12px] text-[#9a9a9e]">{item.label}</p>
              <p className="text-[24px] font-light font-mono-num text-white capitalize mt-1">
                {item.value}
              </p>
              {item.pct !== null ? (
                <div className="mt-2.5 h-[2px] w-full bg-white/10">
                  <div className="h-[2px] bg-white" style={{ width: `${item.pct}%` }} />
                </div>
              ) : (
                <p className="mt-2 text-[11px] font-mono-num text-[#808086]">
                  {result.evidence.metadata.has_exif ? "tags present" : "no tags"}
                </p>
              )}
            </div>
          ))}
        </div>

        {/* Progressive Disclosure Toggle */}
        <div>
          <button
            type="button"
            onClick={() => setShowTech((v) => !v)}
            aria-expanded={showTech}
            className="press-target inline-flex items-center gap-2.5 rounded-full border border-white/20 px-5 py-2 text-[13px] text-[#d4d4d8] hover-brighten hover:text-white"
          >
            <span>{showTech ? "Hide technical details" : "Show full technical details"}</span>
            <span aria-hidden="true" className="font-mono-num text-[12px]">
              {showTech ? "−" : "+"}
            </span>
          </button>

          <div
            className="roster-accordion"
            data-open={showTech ? "true" : "false"}
            aria-hidden={!showTech}
          >
            <div className="roster-accordion-inner">
              <div className="pt-8 space-y-8">
                {/* Signed Logit Push Bars */}
                {contributions.length > 0 && (
                  <div className="space-y-4">
                    <div className="flex items-baseline justify-between">
                      <p className="text-[13px] text-white font-medium">
                        Logit contribution by term
                      </p>
                      <p className="text-[11px] font-mono-num text-[#808086]">
                        ← toward real · toward AI →
                      </p>
                    </div>
                    <div className="divide-y divide-white/10 border-t border-b border-white/10">
                      {contributions.map((c) => {
                        const widthPct = (Math.abs(c.value) / maxAbs) * 50;
                        const isPositive = c.value >= 0;
                        return (
                          <div
                            key={c.label}
                            className="py-3.5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center"
                          >
                            <div className="sm:col-span-4">
                              <p className="text-[13px] text-[#d4d4d8]">{c.label}</p>
                              <p className="text-[11px] font-mono-num text-[#808086]">
                                {c.detail}
                              </p>
                            </div>
                            <div className="sm:col-span-6 relative h-3 flex items-center">
                              <div className="w-full h-px bg-white/15" />
                              <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/35" />
                              <div
                                className={`absolute h-[4px] ${
                                  isPositive ? "bg-white" : "bg-white/45"
                                }`}
                                style={{
                                  width: `${widthPct}%`,
                                  left: isPositive ? "50%" : `${50 - widthPct}%`,
                                }}
                              />
                            </div>
                            <div className="sm:col-span-2 sm:text-right font-mono-num text-[13px] text-white">
                              {c.value >= 0 ? "+" : ""}
                              {c.value.toFixed(2)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Per-branch raw summaries & EXIF fields */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 text-[13px]">
                  <div className="space-y-3 border-t border-white/10 pt-4">
                    <p className="text-white font-medium">Branch notes</p>
                    <p className="text-[#a1a1a6]">
                      <span className="text-[#d4d4d8]">CNN:</span> {result.evidence.cnn.summary}
                    </p>
                    <p className="text-[#a1a1a6]">
                      <span className="text-[#d4d4d8]">FFT:</span> {result.evidence.frequency.summary}{" "}
                      (ratio {result.evidence.frequency.high_to_low_energy_ratio})
                    </p>
                    <p className="text-[#a1a1a6]">
                      <span className="text-[#d4d4d8]">Depth:</span> {result.evidence.depth.summary}
                      {result.evidence.depth.edge_agreement !== null
                        ? ` (edge agreement ${result.evidence.depth.edge_agreement})`
                        : ""}
                    </p>
                  </div>

                  <div className="space-y-3 border-t border-white/10 pt-4">
                    <p className="text-white font-medium">Metadata (EXIF)</p>
                    <p className="text-[#a1a1a6]">{result.evidence.metadata.summary}</p>
                    <div className="grid grid-cols-2 gap-y-2 text-[12px] font-mono-num">
                      <span className="text-[#808086]">Camera make</span>
                      <span className="text-[#d4d4d8]">
                        {result.evidence.metadata.camera_make || "—"}
                      </span>
                      <span className="text-[#808086]">Camera model</span>
                      <span className="text-[#d4d4d8]">
                        {result.evidence.metadata.camera_model || "—"}
                      </span>
                      <span className="text-[#808086]">Software</span>
                      <span className="text-[#d4d4d8]">
                        {result.evidence.metadata.software || "—"}
                      </span>
                      <span className="text-[#808086]">Keywords matched</span>
                      <span className="text-[#d4d4d8]">
                        {result.evidence.metadata.matched_keywords.length > 0
                          ? result.evidence.metadata.matched_keywords.join(", ")
                          : "None"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
