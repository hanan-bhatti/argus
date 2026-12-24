"use client";

import React, { useRef, useState } from "react";
import ArgusLogo from "@/components/ArgusLogo";
import SigmoidChart from "@/components/SigmoidChart";
import { validateImageFile } from "@/lib/validateImage";

interface PredictionResult {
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

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "https://argus-api-45230346756.us-east1.run.app";

function formatVerdict(v: PredictionResult["verdict"]) {
  if (v === "likely_ai_generated") return "Likely AI-generated";
  if (v === "likely_real") return "Likely a real photo";
  return "Inconclusive";
}

function computeFallbackLogit(prob: number): number {
  const clamped = Math.max(1e-4, Math.min(1 - 1e-4, prob));
  return Math.log(clamped / (1 - clamped));
}

function EvidenceRow({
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
    <div className="border-t border-[#141413]/12 py-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-baseline">
      <div className="md:col-span-4">
        <h4 className="text-[16px] font-medium text-[#141413]">{title}</h4>
        {detail && (
          <p className="text-[12px] font-mono-num text-[#5c5b57] mt-1">{detail}</p>
        )}
      </div>
      <div className="md:col-span-6">
        <p className="text-[14px] text-[#5c5b57] leading-[1.6]">{summary}</p>
        <div className="mt-3 h-[2px] w-full bg-[#141413]/10 relative">
          <div
            className="h-[2px] bg-[#141413] absolute left-0 top-0 transition-all duration-700"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
      <div className="md:col-span-2 md:text-right">
        <span className="text-[22px] font-mono-num text-[#141413]">{pct}%</span>
      </div>
    </div>
  );
}

export default function HomePage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const resultsRef = useRef<HTMLElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PredictionResult | null>(null);

  const acceptFile = async (selected: File | null) => {
    setError(null);
    setResult(null);
    if (!selected) {
      setFile(null);
      setPreview(null);
      return;
    }

    const check = await validateImageFile(selected);
    if (!check.valid) {
      setFile(null);
      setPreview(null);
      setError(check.reason);
      return;
    }

    setFile(selected);
    setPreview(URL.createObjectURL(selected));
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const dropped = e.dataTransfer.files?.[0] ?? null;
    await acceptFile(dropped);
  };

  const handleAnalyze = async () => {
    if (!file || loading) return;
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
      setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message}. Check that the backend is reachable.`
          : "Analysis failed."
      );
    } finally {
      setLoading(false);
    }
  };

  const logitZ = result
    ? result.logit_z ?? computeFallbackLogit(result.probability_ai)
    : 0;

  return (
    <div id="top" className="min-h-screen bg-[#F7F6F2] text-[#141413]">
      {/* Quiet Editorial Header */}
      <header className="mx-auto max-w-[1160px] px-6 sm:px-10 h-[76px] flex items-center justify-between">
        <a
          href="#top"
          className="inline-flex items-center gap-2.5 text-[15px] font-medium tracking-tight text-[#141413]"
        >
          <ArgusLogo size={20} />
          <span>Argus</span>
        </a>
        <nav className="flex items-center gap-7 text-[14px] text-[#5c5b57]">
          <a href="#results" className="hover:text-[#141413] transition-colors">
            Results
          </a>
          <a href="#how" className="hover:text-[#141413] transition-colors">
            How it works
          </a>
        </nav>
      </header>

      {/* Editorial Split Hero */}
      <section className="mx-auto max-w-[1160px] px-6 sm:px-10 pt-10 pb-20 lg:pt-16 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          {/* Left Copy Column */}
          <div className="lg:col-span-6">
            <h1 className="font-display text-[clamp(52px,7.5vw,92px)] leading-[0.98] tracking-[-0.02em] text-[#141413]">
              Is this photo real or made by AI?
            </h1>
            <p className="mt-6 text-[16px] sm:text-[17px] text-[#5c5b57] leading-[1.6] max-w-[46ch]">
              Upload an image to inspect it with a trained EfficientNet-B0 classifier, 2D Fourier frequency analysis, MiDaS depth estimation, and raw EXIF metadata.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,image/bmp,image/tiff"
                onChange={(e) => acceptFile(e.target.files?.[0] ?? null)}
                className="hidden"
              />
              <button
                type="button"
                onClick={file ? handleAnalyze : () => fileInputRef.current?.click()}
                disabled={loading}
                className="rounded-[6px] bg-[#141413] text-[#F7F6F2] px-6 py-3 text-[14px] font-medium hover:bg-[#2c2c29] disabled:opacity-40 transition-colors"
              >
                {loading
                  ? "Checking image..."
                  : file
                  ? "Check image"
                  : "Upload an image"}
              </button>
              {file && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-[14px] text-[#5c5b57] underline underline-offset-4 hover:text-[#141413] transition-colors"
                >
                  Choose another
                </button>
              )}
            </div>

            {error && (
              <p
                role="alert"
                className="mt-5 text-[13px] text-[#9b2c2c] border-l-2 border-[#9b2c2c] pl-3"
              >
                {error}
              </p>
            )}
          </div>

          {/* Right Lightbox Dropzone */}
          <div className="lg:col-span-6">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => !file && fileInputRef.current?.click()}
              className={`bg-white transition-colors duration-200 aspect-[4/3] w-full flex flex-col items-center justify-center p-6 sm:p-8 ${
                !file ? "cursor-pointer" : ""
              } ${
                dragging
                  ? "border-2 border-[#141413]"
                  : preview
                  ? "border border-[#141413]/15"
                  : "border border-dashed border-[#141413]/25 hover:border-[#141413]/55"
              }`}
            >
              {preview ? (
                <div className="w-full h-full flex flex-col">
                  <div className="flex-1 min-h-0 flex items-center justify-center overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={preview}
                      alt="Selected image"
                      className="max-w-full max-h-full object-contain"
                    />
                  </div>
                  <div className="pt-4 mt-3 border-t border-[#141413]/10 flex items-center justify-between text-[12px] text-[#5c5b57]">
                    <span className="truncate pr-4 text-[#141413]">{file?.name}</span>
                    <span className="font-mono-num shrink-0">
                      {file ? `${(file.size / 1024).toFixed(0)} KB` : ""}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="text-center max-w-xs">
                  <p className="text-[16px] text-[#141413]">
                    {dragging ? "Release to load photo" : "Drop a photo here"}
                  </p>
                  <p className="mt-2 text-[13px] text-[#5c5b57] leading-[1.5]">
                    JPEG, PNG, WebP, GIF, BMP, or TIFF up to 15 MB. File signatures are checked before upload; SVGs are blocked.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Prediction Results */}
      {result && (
        <section
          ref={resultsRef}
          className="mx-auto max-w-[1160px] px-6 sm:px-10 py-14 border-t border-[#141413]/15 space-y-16"
        >
          {/* Verdict */}
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-8">
            <div>
              <p className="text-[13px] text-[#5c5b57] mb-2">Verdict</p>
              <h2 className="font-display text-[clamp(42px,6vw,72px)] leading-[0.98] text-[#141413]">
                {formatVerdict(result.verdict)}
              </h2>
              <p className="mt-3 text-[13px] font-mono-num text-[#5c5b57]">
                {(result.probability_ai * 100).toFixed(1)}% AI probability ·{" "}
                {result.inference_ms} ms · {result.filename}
              </p>
            </div>

            <div className="max-w-sm text-[13px] text-[#5c5b57] leading-[1.6]">
              <p>
                Scores between {Math.round(result.thresholds.t_low * 100)}% and{" "}
                {Math.round(result.thresholds.t_high * 100)}% are left inconclusive.
              </p>
              {!result.evidence.metadata.has_exif && (
                <p className="mt-2 text-[#141413]">
                  No camera EXIF found. Photos from WhatsApp or the web lose metadata, and flat documents or notebook pages fall outside the GenImage training photos.
                </p>
              )}
            </div>
          </div>

          {/* Heat map */}
          <div>
            <h3 className="text-[16px] font-medium text-[#141413] mb-5">
              Heat map (Grad-CAM)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <div className="bg-white border border-[#141413]/12 flex items-center justify-center overflow-hidden">
                  {preview && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={preview}
                      alt="Original uploaded image"
                      className="w-full max-h-[500px] object-contain"
                    />
                  )}
                </div>
                <p className="mt-2.5 text-[12px] text-[#5c5b57]">Original photo</p>
              </div>
              <div>
                <div className="bg-white border border-[#141413]/12 flex items-center justify-center overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={result.gradcam_overlay}
                    alt="Grad-CAM heat map"
                    className="w-full max-h-[500px] object-contain"
                  />
                </div>
                <p className="mt-2.5 text-[12px] text-[#5c5b57]">
                  Brighter regions had more influence on the CNN score
                </p>
              </div>
            </div>
          </div>

          {/* S-Curve */}
          <div>
            <h3 className="text-[16px] font-medium text-[#141413] mb-5">
              Sigmoid fusion curve
            </h3>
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
          </div>

          {/* Module Breakdown */}
          <div>
            <h3 className="text-[16px] font-medium text-[#141413] mb-4">
              Module breakdown
            </h3>
            <div className="border-b border-[#141413]/12">
              <EvidenceRow
                title="CNN (EfficientNet-B0)"
                score={result.evidence.cnn.score}
                summary={result.evidence.cnn.summary}
              />
              <EvidenceRow
                title="Frequency (2D FFT)"
                score={result.evidence.frequency.score}
                summary={result.evidence.frequency.summary}
                detail={`High/low energy ratio: ${result.evidence.frequency.high_to_low_energy_ratio}`}
              />
              <EvidenceRow
                title="Depth (MiDaS)"
                score={result.evidence.depth.score}
                summary={result.evidence.depth.summary}
                detail={
                  result.evidence.depth.edge_agreement !== null
                    ? `Edge agreement: ${result.evidence.depth.edge_agreement}`
                    : undefined
                }
              />
              <div className="border-t border-[#141413]/12 py-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-baseline">
                <div className="md:col-span-4">
                  <h4 className="text-[16px] font-medium text-[#141413]">
                    Metadata (EXIF)
                  </h4>
                  {result.evidence.metadata.software && (
                    <p className="text-[12px] font-mono-num text-[#5c5b57] mt-1">
                      Software: {result.evidence.metadata.software}
                    </p>
                  )}
                </div>
                <div className="md:col-span-6">
                  <p className="text-[14px] text-[#5c5b57] leading-[1.6]">
                    {result.evidence.metadata.summary}
                  </p>
                </div>
                <div className="md:col-span-2 md:text-right">
                  <span className="text-[13px] capitalize text-[#141413]">
                    {result.evidence.metadata.signal.replace("_", " ")}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Single Benchmark Row (No duplicate stats, no boxes) */}
      <section
        id="results"
        className="mx-auto max-w-[1160px] px-6 sm:px-10 py-14 border-t border-[#141413]/15"
      >
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
          <div>
            <p className="text-[34px] font-display text-[#141413] leading-none">
              40,000
            </p>
            <p className="mt-2 text-[13px] text-[#5c5b57]">
              Balanced GenImage photos
            </p>
          </div>
          <div>
            <p className="text-[34px] font-display text-[#141413] leading-none">
              95.0%
            </p>
            <p className="mt-2 text-[13px] text-[#5c5b57]">
              Accuracy on 6 seen generators
            </p>
          </div>
          <div>
            <p className="text-[34px] font-display text-[#141413] leading-none">
              80.1%
            </p>
            <p className="mt-2 text-[13px] text-[#5c5b57]">
              Accuracy on unseen BigGAN
            </p>
          </div>
          <div>
            <p className="text-[34px] font-display text-[#141413] leading-none">
              0.960
            </p>
            <p className="mt-2 text-[13px] text-[#5c5b57]">
              BigGAN ROC-AUC (+5.9% vs CNN)
            </p>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section
        id="how"
        className="mx-auto max-w-[1160px] px-6 sm:px-10 py-14 border-t border-[#141413]/15"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-10 text-[14px] leading-[1.65] text-[#5c5b57]">
          <div>
            <h3 className="text-[15px] font-medium text-[#141413] mb-2">
              Spatial and frequency checks
            </h3>
            <p>
              EfficientNet-B0 looks for texture artifacts in the image while a 2D FFT branch inspects high-to-low frequency energy ratios left by upsampling.
            </p>
          </div>
          <div>
            <h3 className="text-[15px] font-medium text-[#141413] mb-2">
              Depth and metadata
            </h3>
            <p>
              MiDaS estimates scene depth to measure whether depth breaks agree with real image edges. Raw EXIF tags are checked before any resizing.
            </p>
          </div>
          <div>
            <h3 className="text-[15px] font-medium text-[#141413] mb-2">
              One interpretable score
            </h3>
            <p>
              A logistic regression model combines the branch scores into one probability and plots the exact decision point on the sigmoid curve above.
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mx-auto max-w-[1160px] px-6 sm:px-10 py-10 border-t border-[#141413]/15 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-[12px] text-[#5c5b57]">
        <div className="inline-flex items-center gap-2 text-[#141413]">
          <ArgusLogo size={16} />
          <span>Argus</span>
        </div>
        <p>Scores are probabilities, not proof. Academic use only.</p>
      </footer>
    </div>
  );
}
