"use client";

import React, { useState } from "react";
import SigmoidChart from "@/components/SigmoidChart";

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
    cnn: { score: number; model_loaded: boolean; summary: string };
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
  const w = 480;
  const h = 156;
  const padL = 30;
  const padR = 14;
  const padT = 14;
  const padB = 26;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;

  const min = Math.min(...profile);
  const max = Math.max(...profile);
  const span = Math.max(0.01, max - min);

  const pts = profile.map((v, i) => {
    const x = padL + (i / Math.max(1, profile.length - 1)) * innerW;
    const y = padT + (1 - (v - min) / span) * innerH;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const areaPts = [
    `${padL},${padT + innerH}`,
    ...pts,
    `${padL + innerW},${padT + innerH}`,
  ].join(" ");

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full h-auto block"
      role="img"
      aria-label="2D FFT radial energy profile from low to high frequency"
    >
      <line x1={padL} y1={padT + innerH} x2={w - padR} y2={padT + innerH} stroke="rgba(255,255,255,0.2)" />
      <line x1={padL} y1={padT} x2={padL} y2={padT + innerH} stroke="rgba(255,255,255,0.2)" />
      <polygon points={areaPts} fill="rgba(255,255,255,0.06)" />
      <polyline fill="none" stroke="#f5f5f4" strokeWidth="1.75" points={pts.join(" ")} />
      <text x={padL} y={h - 8} fill="#808086" fontSize="10" fontFamily="var(--font-mono), monospace">
        Low freq
      </text>
      <text x={padL + innerW / 2} y={h - 8} textAnchor="middle" fill="#808086" fontSize="10" fontFamily="var(--font-mono), monospace">
        Mid freq
      </text>
      <text x={w - padR} y={h - 8} textAnchor="end" fill="#808086" fontSize="10" fontFamily="var(--font-mono), monospace">
        High freq
      </text>
    </svg>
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
  const [showTech, setShowTech] = useState(false);
  const compareRef = React.useRef<HTMLDivElement | null>(null);
  const draggingWipeRef = React.useRef(false);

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
          label: "CNN (EfficientNet-B0)",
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
        <div className="max-w-sm text-[13px] text-[#9a9a9e] leading-[1.6]">
          <p>
            Scores between {Math.round(result.thresholds.t_low * 100)}% and{" "}
            {Math.round(result.thresholds.t_high * 100)}% are marked inconclusive.
          </p>
          {!result.evidence.metadata.has_exif && (
            <p className="mt-2 text-[#d4d4d8]">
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
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <div className="border border-white/12 bg-[#0c0d10] flex items-center justify-center overflow-hidden">
                  {preview && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={preview}
                      alt="Original uploaded image"
                      className="w-full max-h-[480px] object-contain"
                    />
                  )}
                </div>
                <p className="mt-2.5 text-[12px] text-[#9a9a9e]">Original photo</p>
              </div>
              <div>
                <div className="border border-white/12 bg-[#0c0d10] flex items-center justify-center overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={result.gradcam_overlay}
                    alt="Grad-CAM heat map"
                    className="w-full max-h-[480px] object-contain"
                  />
                </div>
                <p className="mt-2.5 text-[12px] text-[#9a9a9e]">Grad-CAM heatmap</p>
              </div>
            </div>
          )}

          {tab === "depth" && (
            <div className="space-y-6">
              {result.evidence.depth.depth_map_image ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <div className="border border-white/12 bg-[#0c0d10] flex items-center justify-center overflow-hidden">
                      {preview && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={preview}
                          alt="Original photo"
                          className="w-full max-h-[460px] object-contain"
                        />
                      )}
                    </div>
                    <p className="mt-2.5 text-[12px] text-[#9a9a9e]">Original photo</p>
                  </div>
                  <div>
                    <div className="border border-white/12 bg-[#0c0d10] flex items-center justify-center overflow-hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={result.evidence.depth.depth_map_image}
                        alt="2D MiDaS depth map"
                        className="w-full max-h-[460px] object-contain"
                      />
                    </div>
                    <p className="mt-2.5 text-[12px] text-[#9a9a9e]">
                      2D MiDaS depth map (brighter = closer)
                    </p>
                  </div>
                </div>
              ) : (
                <div className="border border-white/12 bg-[#0c0d10] px-6 py-10 text-center">
                  <p className="text-[15px] text-white">Depth map image unavailable from this API response.</p>
                  <p className="text-[13px] text-[#9a9a9e] mt-1.5">
                    Edge agreement score is still computed and included below. Redeploy the updated backend to stream the 2D depth map image.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 border-t border-white/10 pt-5">
                <div>
                  <p className="text-[11px] font-mono-num text-[#808086]">Depth branch score</p>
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
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-5">
                  {result.evidence.frequency.spectrum_image ? (
                    <div className="border border-white/12 bg-[#050506] flex items-center justify-center overflow-hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={result.evidence.frequency.spectrum_image}
                        alt="2D FFT log-magnitude spectrum"
                        className="w-full max-h-[340px] object-contain"
                      />
                    </div>
                  ) : (
                    <div className="border border-white/12 bg-[#0c0d10] px-5 py-12 text-center">
                      <p className="text-[14px] text-white">2D FFT image unavailable from this API response.</p>
                      <p className="text-[12px] text-[#9a9a9e] mt-1.5">
                        Redeploy the updated backend to display the spectrum image and radial curve.
                      </p>
                    </div>
                  )}
                  <p className="mt-2.5 text-[12px] text-[#9a9a9e]">
                    2D FFT log-magnitude spectrum (DC center)
                  </p>
                </div>

                <div className="lg:col-span-7 space-y-5">
                  {result.evidence.frequency.radial_profile &&
                    result.evidence.frequency.radial_profile.length > 0 && (
                      <div className="border border-white/12 bg-[#0c0d10] p-5">
                        <p className="text-[12px] text-[#9a9a9e] mb-3">
                          Radial energy profile (32 bins)
                        </p>
                        <RadialProfileChart
                          profile={result.evidence.frequency.radial_profile}
                        />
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
