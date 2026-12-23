"use client";

import React, { useState } from "react";

interface PredictionResult {
  filename: string;
  verdict: "likely_ai_generated" | "likely_real" | "inconclusive";
  probability_ai: number;
  thresholds: { t_low: number; t_high: number };
  weights_loaded: boolean;
  inference_ms: number;
  gradcam_overlay: string;
  evidence: {
    cnn: { score: number; model_loaded: boolean; summary: string };
    frequency: {
      score: number;
      high_to_low_energy_ratio: number;
      model_loaded: boolean;
      summary: string;
    };
    depth: {
      score: number;
      edge_agreement: number | null;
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

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

function formatVerdict(v: PredictionResult["verdict"]) {
  if (v === "likely_ai_generated") {
    return {
      label: "Likely AI-Generated",
      badgeClass: "bg-rose-500/15 text-rose-300 border-rose-500/40",
      barClass: "bg-rose-500",
    };
  }
  if (v === "likely_real") {
    return {
      label: "Likely Real",
      badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
      barClass: "bg-emerald-500",
    };
  }
  return {
    label: "Inconclusive",
    badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/40",
    barClass: "bg-amber-500",
  };
}

function ScoreCard({
  title,
  score,
  summary,
  detail,
}: {
  title: string;
  score: number;
  summary: string;
  detail?: string;
}) {
  const pct = Math.round(score * 100);
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
      <div className="flex items-center justify-between mb-2">
        <span className="font-medium text-slate-200">{title}</span>
        <span className="text-sm font-mono text-sky-300">{pct}% AI</span>
      </div>
      <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden mb-3">
        <div
          className="h-full rounded-full bg-sky-500 transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-xs text-slate-400 leading-relaxed">{summary}</p>
      {detail && <p className="text-xs text-slate-500 mt-1 font-mono">{detail}</p>}
    </div>
  );
}

export default function HomePage() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PredictionResult | null>(null);

  const handleFileChange = (selected: File | null) => {
    setError(null);
    setResult(null);
    if (!selected) {
      setFile(null);
      setPreview(null);
      return;
    }
    setFile(selected);
    setPreview(URL.createObjectURL(selected));
  };

  const handleAnalyze = async () => {
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`${API_URL}/predict`, {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || `Server returned ${res.status}`);
      }
      const data: PredictionResult = await res.json();
      setResult(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message}. Make sure the FastAPI backend is running at ${API_URL}.`
          : "Analysis failed."
      );
    } finally {
      setLoading(false);
    }
  };

  const vStyle = result ? formatVerdict(result.verdict) : null;

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <header className="mb-10 flex flex-col gap-2 border-b border-slate-800 pb-6">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-sky-500/20 text-sky-300 font-bold text-lg border border-sky-500/30">
            A
          </span>
          <h1 className="text-3xl font-bold tracking-tight text-white">Argus</h1>
        </div>
        <p className="text-sm text-slate-400 max-w-2xl">
          Hybrid, explainable AI-generated image detector combining{" "}
          <span className="text-slate-200">EfficientNet-B0</span>,{" "}
          <span className="text-slate-200">2D FFT frequency analysis</span>,{" "}
          <span className="text-slate-200">MiDaS depth consistency</span>, and{" "}
          <span className="text-slate-200">EXIF provenance metadata</span>.
        </p>
      </header>

      <section className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/50 p-6 mb-8">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="image-upload"
              className="text-sm font-medium text-slate-200 cursor-pointer"
            >
              Upload an image to analyze
            </label>
            <p className="text-xs text-slate-500">
              JPEG, PNG, or WebP (max 15 MB). Original file bytes are inspected for EXIF before resizing.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <input
              id="image-upload"
              type="file"
              accept="image/*"
              onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
              className="text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-800 file:px-3 file:py-2 file:text-xs file:font-medium file:text-slate-200 hover:file:bg-slate-700 cursor-pointer"
            />
            <button
              onClick={handleAnalyze}
              disabled={!file || loading}
              className="rounded-lg bg-sky-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              {loading ? "Analyzing..." : "Analyze"}
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="mb-8 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      {result && vStyle && (
        <section className="space-y-6">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <span
                  className={`rounded-full border px-3 py-1 text-sm font-semibold ${vStyle.badgeClass}`}
                >
                  {vStyle.label}
                </span>
                {!result.weights_loaded && (
                  <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs text-amber-300">
                    Fallback mode (weights not loaded)
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                File: <span className="text-slate-200">{result.filename}</span> · Inference time:{" "}
                <span className="font-mono text-slate-200">{result.inference_ms} ms</span>
              </p>
            </div>
            <div className="min-w-[200px]">
              <div className="flex justify-between text-xs text-slate-400 mb-1">
                <span>AI Probability</span>
                <span className="font-mono text-white">
                  {(result.probability_ai * 100).toFixed(1)}%
                </span>
              </div>
              <div className="h-3 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full ${vStyle.barClass}`}
                  style={{ width: `${Math.round(result.probability_ai * 100)}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500 mt-1 font-mono">
                Inconclusive band: {Math.round(result.thresholds.t_low * 100)}% –{" "}
                {Math.round(result.thresholds.t_high * 100)}%
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
              <h2 className="text-sm font-semibold text-slate-200 mb-3">Original Image</h2>
              {preview && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={preview}
                  alt="Uploaded preview"
                  className="w-full h-72 object-contain rounded-lg bg-slate-950"
                />
              )}
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
              <h2 className="text-sm font-semibold text-slate-200 mb-3">
                Grad-CAM Heatmap (CNN Focus)
              </h2>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={result.gradcam_overlay}
                alt="Grad-CAM overlay"
                className="w-full h-72 object-contain rounded-lg bg-slate-950"
              />
            </div>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-slate-200 mb-3">
              Per-Module Evidence Report
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <ScoreCard
                title="CNN Branch (EfficientNet-B0)"
                score={result.evidence.cnn.score}
                summary={result.evidence.cnn.summary}
              />
              <ScoreCard
                title="Frequency Branch (2D FFT)"
                score={result.evidence.frequency.score}
                summary={result.evidence.frequency.summary}
                detail={`High/low energy ratio: ${result.evidence.frequency.high_to_low_energy_ratio}`}
              />
              <ScoreCard
                title="Depth Consistency (MiDaS)"
                score={result.evidence.depth.score}
                summary={result.evidence.depth.summary}
                detail={
                  result.evidence.depth.edge_agreement !== null
                    ? `Depth-edge correlation: ${result.evidence.depth.edge_agreement}`
                    : undefined
                }
              />
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-medium text-slate-200">Metadata Inspection</span>
                  <span className="text-xs font-mono uppercase px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                    {result.evidence.metadata.signal}
                  </span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {result.evidence.metadata.summary}
                </p>
                {result.evidence.metadata.software && (
                  <p className="text-xs text-slate-500 mt-2 font-mono">
                    Software: {result.evidence.metadata.software}
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
