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
    <div className="border-t border-white/10 py-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-baseline">
      <div className="md:col-span-4">
        <h4 className="text-[15px] font-medium text-white">{title}</h4>
        {detail && (
          <p className="text-[12px] font-mono-num text-[#9a9a9e] mt-1">{detail}</p>
        )}
      </div>
      <div className="md:col-span-6">
        <p className="text-[14px] text-[#9a9a9e] leading-[1.6]">{summary}</p>
        <div className="mt-3 h-[2px] w-full bg-white/10 relative">
          <div
            className="h-[2px] bg-white absolute left-0 top-0 transition-all duration-700"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
      <div className="md:col-span-2 md:text-right">
        <span className="text-[22px] font-mono-num text-white">{pct}%</span>
      </div>
    </div>
  );
}

export default function HomePage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const studioRef = useRef<HTMLElement | null>(null);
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
    setTimeout(() => studioRef.current?.scrollIntoView({ behavior: "smooth" }), 80);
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
    <div id="top" className="min-h-screen bg-[#050506] text-[#f5f5f4]">
      {/* Minimal Header */}
      <header className="fixed top-0 left-0 right-0 z-50 h-[72px] px-6 sm:px-10 flex items-center justify-between bg-[#050506]/60 backdrop-blur-md">
        <a
          href="#top"
          className="inline-flex items-center gap-2.5 text-[15px] font-medium tracking-tight text-white"
        >
          <ArgusLogo size={20} />
          <span>Argus</span>
        </a>
        <nav className="flex items-center gap-7 text-[13px] text-[#9a9a9e]">
          <a href="#studio" className="hover:text-white transition-colors">
            Check an image
          </a>
          <a href="#benchmark" className="hover:text-white transition-colors">
            Benchmark
          </a>
        </nav>
      </header>

      {/* Full-Bleed Photographic Optical Hero */}
      <section className="relative min-h-[92vh] w-full flex items-center overflow-hidden">
        {/* Bespoke Studio Lens Photography */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/hero-lens.jpg"
          alt="Optical camera lens and glass prism"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-95"
        />
        {/* Seamless dark fade so left copy reads razor sharp */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#050506] via-[#050506]/75 to-transparent"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#050506] to-transparent"
        />

        <div className="relative z-10 mx-auto max-w-[1200px] w-full px-6 sm:px-10 pt-20">
          <div className="max-w-xl">
            <h1 className="text-[clamp(48px,7vw,84px)] font-light leading-[0.98] tracking-[-0.03em] text-white">
              See what the eye misses.
            </h1>
            <p className="mt-6 text-[16px] sm:text-[17px] font-light text-[#b4b4b8] leading-[1.6] max-w-[44ch]">
              Argus inspects a photo across pixel textures, frequency spectrum, scene depth, and EXIF metadata to estimate whether it came from a camera or AI.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => studioRef.current?.scrollIntoView({ behavior: "smooth" })}
                className="rounded-full bg-white text-[#050506] px-7 py-3 text-[14px] font-medium hover:bg-white/85 transition-colors"
              >
                Check an image
              </button>
              <a
                href="#benchmark"
                className="rounded-full border border-white/25 text-white px-7 py-3 text-[14px] font-normal hover:border-white/60 transition-colors"
              >
                See test results
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Analyzer Studio */}
      <section
        id="studio"
        ref={studioRef}
        className="mx-auto max-w-[1200px] px-6 sm:px-10 py-20"
      >
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-10">
          <div>
            <h2 className="text-[32px] sm:text-[42px] font-light tracking-[-0.02em] text-white">
              Inspect a photo
            </h2>
            <p className="mt-2 text-[14px] text-[#9a9a9e]">
              JPEG, PNG, WebP, GIF, BMP, or TIFF up to 15 MB. File signatures are verified in your browser and on the server.
            </p>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,image/bmp,image/tiff"
          onChange={(e) => acceptFile(e.target.files?.[0] ?? null)}
          className="hidden"
        />

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => !file && fileInputRef.current?.click()}
          className={`rounded-2xl border transition-colors p-8 sm:p-12 ${
            !file ? "cursor-pointer" : ""
          } ${
            dragging
              ? "border-white bg-white/10"
              : "border-white/12 bg-[#0c0d10] hover:border-white/30"
          }`}
        >
          {preview ? (
            <div className="flex flex-col lg:flex-row items-center gap-8">
              <div className="w-full lg:w-[320px] aspect-[4/3] rounded-lg overflow-hidden bg-black border border-white/10 flex items-center justify-center shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={preview}
                  alt="Selected preview"
                  className="max-w-full max-h-full object-contain"
                />
              </div>
              <div className="flex-1 w-full flex flex-col justify-between gap-6">
                <div>
                  <p className="text-[18px] font-medium text-white break-all">
                    {file?.name}
                  </p>
                  <p className="mt-1.5 text-[13px] font-mono-num text-[#9a9a9e]">
                    {file ? `${file.type || "image"} · ${(file.size / 1024).toFixed(0)} KB · Validated` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleAnalyze}
                    disabled={loading}
                    className="rounded-full bg-white text-[#050506] px-7 py-3 text-[14px] font-medium hover:bg-white/85 disabled:opacity-40 transition-colors"
                  >
                    {loading ? "Analyzing..." : "Run check"}
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-full border border-white/20 text-white px-6 py-3 text-[14px] hover:border-white/50 transition-colors"
                  >
                    Change file
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-12 text-center">
              <p className="text-[20px] font-light text-white">
                {dragging ? "Release to load photo" : "Drop a photo here, or click to choose"}
              </p>
              <p className="mt-2 text-[13px] text-[#9a9a9e]">
                SVGs and non-image payloads are automatically blocked.
              </p>
            </div>
          )}
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-200"
          >
            {error}
          </p>
        )}
      </section>

      {/* Results */}
      {result && (
        <section
          ref={resultsRef}
          className="mx-auto max-w-[1200px] px-6 sm:px-10 py-14 border-t border-white/10 space-y-14"
        >
          {/* Verdict */}
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-8">
            <div>
              <p className="text-[13px] text-[#9a9a9e] mb-2">Result</p>
              <h2 className="text-[clamp(38px,6vw,68px)] font-light tracking-[-0.03em] leading-none text-white">
                {formatVerdict(result.verdict)}
              </h2>
              <p className="mt-4 text-[13px] font-mono-num text-[#9a9a9e]">
                {(result.probability_ai * 100).toFixed(1)}% AI probability ·{" "}
                {result.inference_ms} ms · {result.filename}
              </p>
            </div>
            <div className="max-w-sm text-[13px] text-[#9a9a9e] leading-[1.6]">
              <p>
                Scores between {Math.round(result.thresholds.t_low * 100)}% and{" "}
                {Math.round(result.thresholds.t_high * 100)}% are marked inconclusive.
              </p>
              {!result.evidence.metadata.has_exif && (
                <p className="mt-2 text-white/85">
                  No camera EXIF found. WhatsApp and web-saved photos strip metadata, and flat documents or notebook pages fall outside the GenImage training photos.
                </p>
              )}
            </div>
          </div>

          {/* Heat map */}
          <div>
            <h3 className="text-[16px] font-medium text-white mb-5">
              Heat map (Grad-CAM)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <div className="rounded-xl bg-[#0c0d10] border border-white/10 flex items-center justify-center overflow-hidden">
                  {preview && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={preview}
                      alt="Original uploaded image"
                      className="w-full max-h-[500px] object-contain"
                    />
                  )}
                </div>
                <p className="mt-2.5 text-[12px] text-[#9a9a9e]">Original photo</p>
              </div>
              <div>
                <div className="rounded-xl bg-[#0c0d10] border border-white/10 flex items-center justify-center overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={result.gradcam_overlay}
                    alt="Grad-CAM heat map"
                    className="w-full max-h-[500px] object-contain"
                  />
                </div>
                <p className="mt-2.5 text-[12px] text-[#9a9a9e]">
                  Brighter areas carried more weight in the CNN score
                </p>
              </div>
            </div>
          </div>

          {/* S-Curve */}
          <div>
            <h3 className="text-[16px] font-medium text-white mb-5">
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

          {/* Breakdown */}
          <div>
            <h3 className="text-[16px] font-medium text-white mb-4">
              Module breakdown
            </h3>
            <div className="border-b border-white/10">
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
              <div className="border-t border-white/10 py-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-baseline">
                <div className="md:col-span-4">
                  <h4 className="text-[15px] font-medium text-white">Metadata (EXIF)</h4>
                  {result.evidence.metadata.software && (
                    <p className="text-[12px] font-mono-num text-[#9a9a9e] mt-1">
                      Software: {result.evidence.metadata.software}
                    </p>
                  )}
                </div>
                <div className="md:col-span-6">
                  <p className="text-[14px] text-[#9a9a9e] leading-[1.6]">
                    {result.evidence.metadata.summary}
                  </p>
                </div>
                <div className="md:col-span-2 md:text-right">
                  <span className="text-[13px] capitalize text-white">
                    {result.evidence.metadata.signal.replace("_", " ")}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Atmospheric Benchmark Band with Generated Optical Glass Asset */}
      <section
        id="benchmark"
        className="relative overflow-hidden border-t border-white/10 mt-10"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/prism-detail.jpg"
          alt="Optical glass caustics"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#050506]/80 via-[#050506]/60 to-[#050506]"
        />
        <div className="relative z-10 mx-auto max-w-[1200px] px-6 sm:px-10 py-24">
          <h2 className="text-[28px] sm:text-[38px] font-light tracking-[-0.02em] text-white max-w-2xl mb-14">
            Trained on 40,000 GenImage photos and tested on BigGAN without ever seeing it.
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 border-t border-white/15 pt-10">
            <div>
              <p className="text-[38px] font-light font-mono-num text-white">95.0%</p>
              <p className="mt-2 text-[13px] text-[#9a9a9e]">Accuracy on 6 seen generators</p>
            </div>
            <div>
              <p className="text-[38px] font-light font-mono-num text-white">80.1%</p>
              <p className="mt-2 text-[13px] text-[#9a9a9e]">Accuracy on unseen BigGAN</p>
            </div>
            <div>
              <p className="text-[38px] font-light font-mono-num text-white">0.960</p>
              <p className="mt-2 text-[13px] text-[#9a9a9e]">BigGAN ROC-AUC</p>
            </div>
            <div>
              <p className="text-[38px] font-light font-mono-num text-white">+5.9%</p>
              <p className="mt-2 text-[13px] text-[#9a9a9e]">Gain over CNN-only baseline</p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/10">
        <div className="mx-auto max-w-[1200px] px-6 sm:px-10 py-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-[12px] text-[#9a9a9e]">
          <div className="inline-flex items-center gap-2 text-white">
            <ArgusLogo size={16} />
            <span>Argus</span>
          </div>
          <p>Scores are probabilities, not proof. Academic use only.</p>
        </div>
      </footer>
    </div>
  );
}
