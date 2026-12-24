"use client";

import React, { useRef, useState } from "react";
import SigmoidChart from "@/components/SigmoidChart";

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
  if (v === "likely_ai_generated") return "Likely AI-Generated";
  if (v === "likely_real") return "Likely Real";
  return "Inconclusive";
}

function computeFallbackLogit(prob: number): number {
  const clamped = Math.max(1e-4, Math.min(1 - 1e-4, prob));
  return Math.log(clamped / (1 - clamped));
}

function EvidenceRow({
  index,
  title,
  score,
  summary,
  detail,
}: {
  index: string;
  title: string;
  score: number;
  summary: string;
  detail?: string;
}) {
  const pct = Math.round(score * 100);
  return (
    <div className="border-t border-black/20 py-7 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
      <div className="md:col-span-1 text-[11px] font-mono text-[#6d6d6d]">{index}</div>
      <div className="md:col-span-4">
        <h4 className="text-[18px] font-normal text-black">{title}</h4>
        {detail && <p className="text-[11px] font-mono text-[#6d6d6d] mt-1">{detail}</p>}
      </div>
      <div className="md:col-span-5">
        <p className="text-[14px] text-[#181818] leading-[1.58]">{summary}</p>
        <div className="mt-4 h-[1px] w-full bg-black/15 relative">
          <div
            className="h-[2px] -top-[0.5px] bg-black absolute left-0 transition-all duration-1000 ease-[cubic-bezier(0.19,1,0.22,1)]"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
      <div className="md:col-span-2 md:text-right">
        <span className="text-[28px] font-light leading-none text-black">{pct}%</span>
        <span className="block text-[10px] uppercase tracking-[0.12em] text-[#6d6d6d] mt-1">
          AI score
        </span>
      </div>
    </div>
  );
}

export default function HomePage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const analyzeRef = useRef<HTMLElement | null>(null);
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
          ? `${err.message}. Check that the Argus API is reachable at ${API_URL}.`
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
    <div className="min-h-screen bg-white text-black">
      {/* Persistent Transparent Header */}
      <header className="fixed top-0 left-0 right-0 z-50 h-[66px] px-6 sm:px-10 flex items-center justify-between mix-blend-difference text-white">
        <a href="#top" className="text-[16px] font-normal tracking-tight">
          argus
        </a>
        <span className="hidden sm:inline text-[11px] uppercase tracking-[0.14em] opacity-80">
          Hybrid Forensic Vision
        </span>
        <nav className="flex items-center gap-6 text-[11px] uppercase tracking-[0.12em]">
          <a href="#analyze" className="hover:opacity-60 transition-opacity duration-500">
            Analyze
          </a>
          <a href="#method" className="hover:opacity-60 transition-opacity duration-500">
            Method
          </a>
        </nav>
      </header>

      {/* Full-Bleed Iridescent Hero */}
      <section
        id="top"
        className="iridescent-hero relative min-h-[82vh] w-full flex flex-col items-center justify-center px-6 text-white overflow-hidden"
      >
        <div className="text-center max-w-[1078px] mx-auto">
          <h1 className="text-[clamp(64px,16vw,200px)] font-normal leading-[0.82] tracking-normal select-none">
            Argus
          </h1>
          <p className="mt-8 text-[14px] sm:text-[16px] font-light tracking-[0.02em] text-white/85">
            Four signals. One probability. Transparent AI-image forensics.
          </p>
          <div className="mt-10">
            <button
              type="button"
              onClick={() => analyzeRef.current?.scrollIntoView({ behavior: "smooth" })}
              className="pill-dark"
            >
              Inspect an image
            </button>
          </div>
        </div>

        {/* Rotating Scroll Indicator (bottom-left) */}
        <div className="hidden sm:block absolute bottom-8 left-8 w-[84px] h-[84px] opacity-80 pointer-events-none">
          <svg viewBox="0 0 100 100" className="w-full h-full animate-slow-spin">
            <defs>
              <path
                id="scrollCircle"
                d="M 50, 50 m -36, 0 a 36,36 0 1,1 72,0 a 36,36 0 1,1 -72,0"
              />
            </defs>
            <text
              fill="#ffffff"
              fontSize="8.5"
              letterSpacing="2.8"
            >
              <textPath href="#scrollCircle">
                SCROLL DOWN · SCROLL DOWN ·
              </textPath>
            </text>
          </svg>
        </div>
      </section>

      {/* Main Editorial Workspace */}
      <main
        id="analyze"
        ref={analyzeRef}
        className="mx-auto max-w-[1078px] px-6 sm:px-8 py-[68px]"
      >
        {/* Upload Section */}
        <section className="mb-[64px]">
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#6d6d6d] mb-4">
            01 · Upload
          </p>
          <h2 className="text-[clamp(36px,6vw,78px)] font-light leading-[1.08] text-black mb-10">
            Examine a single frame.
          </h2>

          <div className="border border-black p-8 sm:p-[34px] flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="space-y-2">
              <p className="text-[16px] font-normal text-black">
                {file ? file.name : "No image selected"}
              </p>
              <p className="text-[12px] text-[#6d6d6d]">
                JPEG, PNG, or WebP (max 15 MB). Original bytes are inspected for EXIF before resizing.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="pill-light"
              >
                Choose file
              </button>
              <button
                type="button"
                onClick={handleAnalyze}
                disabled={!file || loading}
                className="rounded-[75px] bg-black text-white border border-black px-[33px] py-[11px] text-[16px] font-normal disabled:opacity-30 disabled:cursor-not-allowed transition-opacity duration-500"
              >
                {loading ? "Analyzing…" : "Analyze"}
              </button>
            </div>
          </div>
        </section>

        {error && (
          <div
            role="alert"
            className="mb-[48px] border border-black bg-[#f5f5f5] px-6 py-4 text-[13px] text-black"
          >
            {error}
          </div>
        )}

        {/* Results */}
        {result && (
          <section className="space-y-[64px]">
            {/* Verdict Monument */}
            <div className="border-t border-black pt-10 flex flex-col md:flex-row md:items-end md:justify-between gap-8">
              <div>
                <p className="text-[11px] uppercase tracking-[0.14em] text-[#6d6d6d] mb-4">
                  02 · Verdict
                </p>
                <div className="flex flex-wrap items-center gap-4 mb-5">
                  <span className="inline-block rounded-[75px] border border-black px-5 py-1.5 text-[12px] uppercase tracking-[0.1em] text-black">
                    {formatVerdict(result.verdict)}
                  </span>
                  {!result.weights_loaded && (
                    <span className="inline-block rounded-[75px] border border-[#9a9a9a] px-4 py-1 text-[11px] text-[#6d6d6d]">
                      Fallback mode
                    </span>
                  )}
                </div>
                <p className="text-[clamp(56px,9vw,94px)] font-normal leading-[0.82] tracking-normal text-black">
                  {(result.probability_ai * 100).toFixed(1)}%
                </p>
                <p className="mt-4 text-[12px] text-[#6d6d6d] font-mono">
                  {result.filename} · {result.inference_ms} ms
                </p>
              </div>

              <div className="max-w-sm text-[12px] text-[#6d6d6d] leading-[1.58]">
                <p>
                  Argus treats probabilities between{" "}
                  <span className="text-black font-mono">
                    {Math.round(result.thresholds.t_low * 100)}%
                  </span>{" "}
                  and{" "}
                  <span className="text-black font-mono">
                    {Math.round(result.thresholds.t_high * 100)}%
                  </span>{" "}
                  as inconclusive rather than guessing.
                </p>
                {!result.evidence.metadata.has_exif && (
                  <p className="mt-3 text-[#181818]">
                    Note: No camera EXIF was found (common on WhatsApp / social media photos).
                    Flat documents, screenshots, or heavily compressed photos fall outside
                    Argus’s GenImage training domain and may score falsely high.
                  </p>
                )}
              </div>
            </div>

            {/* Side-by-side Original & Aspect-Preserved Grad-CAM */}
            <div>
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#6d6d6d] mb-6">
                03 · Visual Explanation (Grad-CAM)
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-[28px]">
                <div>
                  <div className="bg-[#f7f7f7] border border-black/15 flex items-center justify-center overflow-hidden">
                    {preview && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={preview}
                        alt="Original uploaded image"
                        className="w-full max-h-[520px] object-contain"
                      />
                    )}
                  </div>
                  <p className="mt-3 text-[12px] text-[#6d6d6d]">Original frame</p>
                </div>

                <div>
                  <div className="bg-[#f7f7f7] border border-black/15 flex items-center justify-center overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={result.gradcam_overlay}
                      alt="Grad-CAM heatmap overlay"
                      className="w-full max-h-[520px] object-contain"
                    />
                  </div>
                  <p className="mt-3 text-[12px] text-[#6d6d6d]">
                    Grad-CAM activation overlay (aspect-preserved)
                  </p>
                </div>
              </div>
            </div>

            {/* S-Curve Fusion Chart */}
            <div>
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#6d6d6d] mb-6">
                04 · Fusion Decision Curve
              </p>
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

            {/* Editorial Evidence Table */}
            <div>
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#6d6d6d] mb-6">
                05 · Per-Module Evidence
              </p>
              <div className="border-b border-black/20">
                <EvidenceRow
                  index="01"
                  title="CNN Branch (EfficientNet-B0)"
                  score={result.evidence.cnn.score}
                  summary={result.evidence.cnn.summary}
                />
                <EvidenceRow
                  index="02"
                  title="Frequency Branch (2D FFT)"
                  score={result.evidence.frequency.score}
                  summary={result.evidence.frequency.summary}
                  detail={`High/low energy ratio: ${result.evidence.frequency.high_to_low_energy_ratio}`}
                />
                <EvidenceRow
                  index="03"
                  title="Depth Consistency (MiDaS)"
                  score={result.evidence.depth.score}
                  summary={result.evidence.depth.summary}
                  detail={
                    result.evidence.depth.edge_agreement !== null
                      ? `Depth-edge correlation: ${result.evidence.depth.edge_agreement}`
                      : undefined
                  }
                />
                <div className="border-t border-black/20 py-7 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                  <div className="md:col-span-1 text-[11px] font-mono text-[#6d6d6d]">04</div>
                  <div className="md:col-span-4">
                    <h4 className="text-[18px] font-normal text-black">Metadata Inspection</h4>
                    {result.evidence.metadata.software && (
                      <p className="text-[11px] font-mono text-[#6d6d6d] mt-1">
                        Software: {result.evidence.metadata.software}
                      </p>
                    )}
                  </div>
                  <div className="md:col-span-5">
                    <p className="text-[14px] text-[#181818] leading-[1.58]">
                      {result.evidence.metadata.summary}
                    </p>
                  </div>
                  <div className="md:col-span-2 md:text-right">
                    <span className="inline-block rounded-[75px] border border-black/30 px-3 py-1 text-[10px] uppercase tracking-[0.12em] text-black">
                      {result.evidence.metadata.signal}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Method Section */}
        <section id="method" className="mt-[100px] border-t border-black pt-12">
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#6d6d6d] mb-4">
            Benchmark
          </p>
          <h3 className="text-[clamp(32px,5vw,54px)] font-light leading-[1.15] text-black font-[family-name:var(--font-raleway)] mb-8">
            Trained on 40,000 GenImage frames. Tested zero-shot on BigGAN.
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-[12px]">
            <div>
              <p className="text-[#6d6d6d]">Seen Accuracy</p>
              <p className="text-[30px] font-light text-black mt-1">95.0%</p>
            </div>
            <div>
              <p className="text-[#6d6d6d]">Unseen BigGAN Acc</p>
              <p className="text-[30px] font-light text-black mt-1">80.1%</p>
            </div>
            <div>
              <p className="text-[#6d6d6d]">Unseen ROC-AUC</p>
              <p className="text-[30px] font-light text-black mt-1">0.960</p>
            </div>
            <div>
              <p className="text-[#6d6d6d]">vs. CNN-only Gain</p>
              <p className="text-[30px] font-light text-black mt-1">+5.9%</p>
            </div>
          </div>
        </section>
      </main>

      {/* Editorial Footer */}
      <footer className="border-t border-black/15 mt-[68px]">
        <div className="mx-auto max-w-[1078px] px-6 sm:px-8 py-12 grid grid-cols-1 sm:grid-cols-3 gap-8 text-[11px] leading-[1.36] text-[#6d6d6d]">
          <div>
            <p className="text-black mb-2">Argus</p>
            <p>Hybrid AI-Generated Image Detection</p>
            <p className="mt-2">EfficientNet-B0 · 2D FFT · MiDaS · EXIF</p>
          </div>
          <div>
            <p className="text-black mb-2">Dataset</p>
            <p>GenImage (40,000 balanced subset)</p>
            <p className="mt-2">BigGAN held out for unseen-GAN test</p>
          </div>
          <div>
            <p className="text-black mb-2">Notice</p>
            <p>Probabilistic assessment, not proof of authenticity.</p>
            <p className="mt-2">Academic use only · CC BY-NC-SA 4.0</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
