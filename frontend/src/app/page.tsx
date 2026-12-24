"use client";

import React, { useRef, useState } from "react";
import ActionButton from "@/components/ActionButton";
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
  if (v === "likely_ai_generated") return "Likely AI";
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
    <div className="border-t border-black/15 py-7 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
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
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PredictionResult | null>(null);
  const [actionResetKey, setActionResetKey] = useState(0);

  const acceptFile = async (selected: File | null) => {
    setError(null);
    setResult(null);
    setActionResetKey((n) => n + 1);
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
    if (!file) throw new Error("Choose an image first.");
    setError(null);

    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch(`${API_URL}/predict`, {
      method: "POST",
      body: formData,
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      const msg = body.detail || `Server returned ${res.status}`;
      setError(msg);
      throw new Error(msg);
    }
    const data: PredictionResult = await res.json();
    setResult(data);
  };

  const logitZ = result
    ? result.logit_z ?? computeFallbackLogit(result.probability_ai)
    : 0;

  return (
    <div className="min-h-screen bg-white text-black">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-50 h-[66px] px-6 sm:px-10 flex items-center justify-between bg-white/70 backdrop-blur-md border-b border-black/10 text-black">
        <a href="#top" className="inline-flex items-center gap-2.5 text-[16px] font-normal tracking-tight">
          <ArgusLogo size={20} />
          <span>argus</span>
        </a>
        <span className="hidden sm:inline text-[11px] uppercase tracking-[0.14em] text-[#6d6d6d]">
          Image Check
        </span>
        <nav className="flex items-center gap-6 text-[11px] uppercase tracking-[0.12em]">
          <a href="#upload" className="hover:opacity-50 transition-opacity duration-500">
            Upload
          </a>
          <a href="#results" className="hover:opacity-50 transition-opacity duration-500">
            Numbers
          </a>
        </nav>
      </header>

      {/* Hero */}
      <section
        id="top"
        className="iridescent-hero relative min-h-[92vh] w-full flex flex-col justify-between px-6 sm:px-10 pt-[100px] pb-10 text-white overflow-hidden"
      >
        <div className="flex-1 flex flex-col items-center justify-center text-center max-w-[1078px] mx-auto">
          <div className="mb-8 inline-flex items-center gap-2 rounded-[75px] border border-white/30 px-4 py-1.5 text-[11px] uppercase tracking-[0.14em] text-white/90">
            <ArgusLogo size={14} />
            <span>Trained on 40,000 images</span>
          </div>
          <h1 className="text-[clamp(76px,18vw,220px)] font-normal leading-[0.8] tracking-[-0.03em] select-none">
            Argus
          </h1>
          <p className="mt-8 text-[15px] sm:text-[17px] font-light max-w-md text-white/90 leading-[1.5]">
            Upload a photo to check whether it was taken by a camera or made by AI, with the heat map and scores behind the call.
          </p>
          <div className="mt-10">
            <button
              type="button"
              onClick={() => analyzeRef.current?.scrollIntoView({ behavior: "smooth" })}
              className="pill-dark"
            >
              Upload an image
            </button>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="relative z-10 flex items-end justify-between max-w-[1078px] w-full mx-auto">
          <div className="hidden sm:block w-[78px] h-[78px] opacity-85 pointer-events-none">
            <svg viewBox="0 0 100 100" className="w-full h-full animate-slow-spin">
              <defs>
                <path
                  id="scrollCircle"
                  d="M 50, 50 m -36, 0 a 36,36 0 1,1 72,0 a 36,36 0 1,1 -72,0"
                />
              </defs>
              <text fill="#ffffff" fontSize="8.5" letterSpacing="2.8">
                <textPath href="#scrollCircle">
                  SCROLL DOWN · SCROLL DOWN ·
                </textPath>
              </text>
            </svg>
          </div>
          <p className="text-[11px] uppercase tracking-[0.12em] text-white/75 ml-auto">
            CNN · FFT · Depth · EXIF
          </p>
        </div>
      </section>

      {/* Main Content */}
      <main
        id="upload"
        ref={analyzeRef}
        className="mx-auto max-w-[1078px] px-6 sm:px-8 py-[72px]"
      >
        {/* Drag and Drop Upload */}
        <section className="mb-[68px]">
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#6d6d6d] mb-4">
            01 · Upload
          </p>
          <h2 className="text-[clamp(34px,6vw,72px)] font-light leading-[1.08] text-black mb-10">
            Drop an image here.
          </h2>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`border transition-colors duration-500 p-8 sm:p-10 flex flex-col gap-6 ${
              dragging
                ? "border-black bg-[#f2f2f2]"
                : "border-black/30 hover:border-black bg-white"
            }`}
          >
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
              <div className="space-y-2">
                <p className="text-[16px] font-normal text-black">
                  {file ? file.name : dragging ? "Release to load image" : "Drag and drop a file, or pick one"}
                </p>
                <p className="text-[12px] text-[#6d6d6d]">
                  JPEG, PNG, WebP, GIF, BMP, or TIFF up to 15 MB. We check file signatures both here and on the server, and block SVGs.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/bmp,image/tiff"
                  onChange={(e) => acceptFile(e.target.files?.[0] ?? null)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="pill-light"
                >
                  {file ? "Change file" : "Choose file"}
                </button>
                <ActionButton
                  disabled={!file}
                  resetKey={actionResetKey}
                  pendingLabel="Checking"
                  successLabel="Done"
                  errorLabel="Failed, retry"
                  onAction={handleAnalyze}
                >
                  Analyze
                </ActionButton>
              </div>
            </div>

            {preview && !result && (
              <div className="pt-4 border-t border-black/10 flex items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={preview}
                  alt="Selected preview"
                  className="w-20 h-20 object-cover border border-black/15"
                />
                <div className="text-[12px] text-[#6d6d6d]">
                  <p className="text-black font-mono">{file?.type || "image"}</p>
                  <p className="mt-0.5">
                    {file ? `${(file.size / 1024).toFixed(0)} KB · Validated` : ""}
                  </p>
                </div>
              </div>
            )}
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

        {/* Analysis Output */}
        {result && (
          <section className="space-y-[68px]">
            {/* Verdict */}
            <div className="border-t border-black pt-10 flex flex-col md:flex-row md:items-end md:justify-between gap-8">
              <div>
                <p className="text-[11px] uppercase tracking-[0.14em] text-[#6d6d6d] mb-4">
                  02 · Result
                </p>
                <div className="flex flex-wrap items-center gap-3 mb-5">
                  <span className="inline-block rounded-[75px] border border-black px-5 py-1.5 text-[12px] uppercase tracking-[0.1em] text-black">
                    {formatVerdict(result.verdict)}
                  </span>
                  {!result.weights_loaded && (
                    <span className="inline-block rounded-[75px] border border-[#9a9a9a] px-4 py-1 text-[11px] text-[#6d6d6d]">
                      Fallback weights
                    </span>
                  )}
                </div>
                <p className="text-[clamp(56px,9vw,94px)] font-normal leading-[0.82] text-black">
                  {(result.probability_ai * 100).toFixed(1)}%
                </p>
                <p className="mt-4 text-[12px] text-[#6d6d6d] font-mono">
                  {result.filename} · {result.inference_ms} ms
                </p>
              </div>

              <div className="max-w-sm text-[13px] text-[#6d6d6d] leading-[1.58]">
                <p>
                  Scores between{" "}
                  <span className="text-black font-mono">
                    {Math.round(result.thresholds.t_low * 100)}%
                  </span>{" "}
                  and{" "}
                  <span className="text-black font-mono">
                    {Math.round(result.thresholds.t_high * 100)}%
                  </span>{" "}
                  are marked inconclusive instead of forcing a guess.
                </p>
                {!result.evidence.metadata.has_exif && (
                  <p className="mt-3 text-[#181818]">
                    No camera EXIF found. Photos sent through WhatsApp or saved from the web lose metadata. Flat documents and notebook pages also look unusual to a model trained on everyday photos, so they can score falsely high.
                  </p>
                )}
              </div>
            </div>

            {/* Heat map */}
            <div>
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#6d6d6d] mb-6">
                03 · Heat Map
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
                  <p className="mt-3 text-[12px] text-[#6d6d6d]">Original</p>
                </div>

                <div>
                  <div className="bg-[#f7f7f7] border border-black/15 flex items-center justify-center overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={result.gradcam_overlay}
                      alt="Grad-CAM heat map"
                      className="w-full max-h-[520px] object-contain"
                    />
                  </div>
                  <p className="mt-3 text-[12px] text-[#6d6d6d]">
                    Areas the CNN focused on (brighter = stronger signal)
                  </p>
                </div>
              </div>
            </div>

            {/* S-Curve */}
            <div>
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#6d6d6d] mb-6">
                04 · S-Curve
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

            {/* Evidence Breakdown */}
            <div>
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#6d6d6d] mb-6">
                05 · Breakdown
              </p>
              <div className="border-b border-black/15">
                <EvidenceRow
                  index="01"
                  title="CNN (EfficientNet-B0)"
                  score={result.evidence.cnn.score}
                  summary={result.evidence.cnn.summary}
                />
                <EvidenceRow
                  index="02"
                  title="Frequency (2D FFT)"
                  score={result.evidence.frequency.score}
                  summary={result.evidence.frequency.summary}
                  detail={`High/low ratio: ${result.evidence.frequency.high_to_low_energy_ratio}`}
                />
                <EvidenceRow
                  index="03"
                  title="Depth (MiDaS)"
                  score={result.evidence.depth.score}
                  summary={result.evidence.depth.summary}
                  detail={
                    result.evidence.depth.edge_agreement !== null
                      ? `Edge agreement: ${result.evidence.depth.edge_agreement}`
                      : undefined
                  }
                />
                <div className="border-t border-black/15 py-7 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                  <div className="md:col-span-1 text-[11px] font-mono text-[#6d6d6d]">04</div>
                  <div className="md:col-span-4">
                    <h4 className="text-[18px] font-normal text-black">Metadata (EXIF)</h4>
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

        {/* Benchmark Numbers */}
        <section id="results" className="mt-[100px] border-t border-black pt-12">
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#6d6d6d] mb-4">
            Test Results
          </p>
          <h3 className="text-[clamp(30px,5vw,52px)] font-light leading-[1.15] text-black font-[family-name:var(--font-raleway)] mb-10">
            Trained on 40,000 GenImage photos. Tested on BigGAN without ever seeing it.
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-[12px]">
            <div>
              <p className="text-[#6d6d6d]">Seen accuracy</p>
              <p className="text-[32px] font-light text-black mt-1">95.0%</p>
            </div>
            <div>
              <p className="text-[#6d6d6d]">BigGAN accuracy</p>
              <p className="text-[32px] font-light text-black mt-1">80.1%</p>
            </div>
            <div>
              <p className="text-[#6d6d6d]">BigGAN ROC-AUC</p>
              <p className="text-[32px] font-light text-black mt-1">0.960</p>
            </div>
            <div>
              <p className="text-[#6d6d6d]">Gain vs CNN-only</p>
              <p className="text-[32px] font-light text-black mt-1">+5.9%</p>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-black/15 mt-[68px]">
        <div className="mx-auto max-w-[1078px] px-6 sm:px-8 py-12 grid grid-cols-1 sm:grid-cols-3 gap-8 text-[11px] leading-[1.4] text-[#6d6d6d]">
          <div>
            <p className="text-black mb-2">Argus</p>
            <p>AI-generated image detector</p>
            <p className="mt-2">EfficientNet-B0 · 2D FFT · MiDaS · EXIF</p>
          </div>
          <div>
            <p className="text-black mb-2">Data</p>
            <p>40,000 images from GenImage</p>
            <p className="mt-2">BigGAN held out for testing</p>
          </div>
          <div>
            <p className="text-black mb-2">Note</p>
            <p>Scores are probabilities, not proof.</p>
            <p className="mt-2">Academic use · CC BY-NC-SA 4.0</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
