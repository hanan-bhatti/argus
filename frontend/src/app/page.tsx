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
    <div className="border-t border-black/15 py-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
      <div className="md:col-span-1 text-[11px] font-mono text-[#666664]">{index}</div>
      <div className="md:col-span-4">
        <h4 className="text-[17px] font-normal text-black">{title}</h4>
        {detail && <p className="text-[11px] font-mono text-[#666664] mt-1">{detail}</p>}
      </div>
      <div className="md:col-span-5">
        <p className="text-[14px] text-[#181818] leading-[1.55]">{summary}</p>
        <div className="mt-3.5 h-[2px] w-full bg-black/10 relative">
          <div
            className="h-[2px] bg-black absolute left-0 top-0 transition-all duration-700 ease-[cubic-bezier(0.19,1,0.22,1)]"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
      <div className="md:col-span-2 md:text-right">
        <span className="text-[28px] font-light leading-none text-black">{pct}%</span>
        <span className="block text-[10px] uppercase tracking-[0.12em] text-[#666664] mt-1">
          AI score
        </span>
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
    setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth" }), 120);
  };

  const logitZ = result
    ? result.logit_z ?? computeFallbackLogit(result.probability_ai)
    : 0;

  return (
    <div id="top" className="min-h-screen bg-white text-[#0d0d0d]">
      {/* Compact Floating Pill Navbar */}
      <header className="fixed top-4 left-0 right-0 z-50 flex justify-center px-4 pointer-events-none">
        <nav className="pointer-events-auto flex items-center gap-6 px-5 h-[46px] rounded-full bg-white/80 backdrop-blur-xl border border-black/15">
          <a
            href="#top"
            className="inline-flex items-center gap-2 text-[14px] font-medium tracking-tight text-black"
          >
            <ArgusLogo size={18} />
            <span>argus</span>
          </a>
          <span className="h-3.5 w-[1px] bg-black/15" />
          <a
            href="#top"
            className="text-[12px] text-[#666664] hover:text-black transition-colors"
          >
            Check
          </a>
          <a
            href="#numbers"
            className="text-[12px] text-[#666664] hover:text-black transition-colors"
          >
            Numbers
          </a>
          <a
            href="#method"
            className="hidden sm:inline text-[12px] text-[#666664] hover:text-black transition-colors"
          >
            Method
          </a>
        </nav>
      </header>

      {/* Architectural Bento Hero (Above the Fold) */}
      <section className="mx-auto max-w-[1200px] px-4 sm:px-6 pt-[84px] pb-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          {/* Left Dark Statement Panel */}
          <div className="lg:col-span-7 hero-grid-surface text-white p-8 sm:p-12 flex flex-col justify-between min-h-[420px] lg:min-h-[540px] border border-black">
            <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.14em] text-white/55">
              <span>AI Image Detector</span>
              <span className="font-mono">v1.0</span>
            </div>

            <div className="my-10">
              <h1 className="text-[clamp(56px,9vw,118px)] font-light leading-[0.88] tracking-[-0.04em]">
                Real or AI?
              </h1>
              <p className="mt-6 text-[15px] sm:text-[17px] font-light text-white/70 max-w-md leading-[1.55]">
                Drop any photo to inspect it with a CNN, 2D FFT frequency check, MiDaS depth map, and raw EXIF metadata.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] font-mono text-white/50">
              <span>EFFICIENTNET-B0</span>
              <span>·</span>
              <span>2D FFT</span>
              <span>·</span>
              <span>MIDAS</span>
              <span>·</span>
              <span>LOGISTIC FUSION</span>
            </div>
          </div>

          {/* Right Functional Upload + Stats Stack */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            {/* Live Drag & Drop Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={`flex-1 border p-6 sm:p-8 flex flex-col justify-between transition-colors duration-300 ${
                dragging
                  ? "border-black bg-[#eaeae8]"
                  : "border-black bg-[#f4f4f3]"
              }`}
            >
              <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.12em] text-[#666664]">
                <span>01 · Upload</span>
                <span className="font-mono">Max 15 MB</span>
              </div>

              <div className="my-6">
                {preview ? (
                  <div className="flex items-center gap-4">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={preview}
                      alt="Selected preview"
                      className="w-20 h-20 object-cover border border-black/20 bg-white shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium text-black truncate">
                        {file?.name}
                      </p>
                      <p className="text-[12px] font-mono text-[#666664] mt-1">
                        {file ? `${(file.size / 1024).toFixed(0)} KB · Validated` : ""}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div>
                    <p className="text-[22px] font-light leading-[1.2] text-black">
                      {dragging ? "Release to load image" : "Drop an image here"}
                    </p>
                    <p className="text-[12px] text-[#666664] mt-2 leading-[1.5]">
                      JPEG, PNG, WebP, GIF, BMP, or TIFF. Signatures are checked in the browser and on the server. SVGs are blocked.
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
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
                  {file ? "Change" : "Choose file"}
                </button>
                <ActionButton
                  disabled={!file}
                  resetKey={actionResetKey}
                  pendingLabel="Checking"
                  successLabel="Done"
                  errorLabel="Retry"
                  onAction={handleAnalyze}
                >
                  Analyze
                </ActionButton>
              </div>
            </div>

            {/* Compact 2x2 Bento Stat Tiles */}
            <div className="grid grid-cols-2 gap-3">
              <div className="border border-black/15 bg-white p-5">
                <p className="text-[11px] uppercase tracking-[0.1em] text-[#666664]">
                  Seen Acc
                </p>
                <p className="text-[30px] font-light tracking-tight text-black mt-1">
                  95.0%
                </p>
              </div>
              <div className="border border-black/15 bg-white p-5">
                <p className="text-[11px] uppercase tracking-[0.1em] text-[#666664]">
                  Unseen BigGAN
                </p>
                <p className="text-[30px] font-light tracking-tight text-black mt-1">
                  80.1%
                </p>
              </div>
            </div>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-3 border border-black bg-[#f4f4f3] px-5 py-3.5 text-[13px] text-black"
          >
            {error}
          </div>
        )}
      </section>

      {/* Results Section */}
      {result && (
        <section
          ref={resultsRef}
          className="mx-auto max-w-[1200px] px-4 sm:px-6 py-12 space-y-12"
        >
          {/* Verdict Banner */}
          <div className="border-t border-black pt-10 flex flex-col md:flex-row md:items-end md:justify-between gap-8">
            <div>
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#666664] mb-4">
                02 · Result
              </p>
              <div className="flex flex-wrap items-center gap-3 mb-4">
                <span className="inline-block rounded-full border border-black px-4 py-1 text-[11px] uppercase tracking-[0.1em] text-black">
                  {formatVerdict(result.verdict)}
                </span>
                {!result.weights_loaded && (
                  <span className="inline-block rounded-full border border-[#9a9a9a] px-3 py-1 text-[11px] text-[#666664]">
                    Fallback weights
                  </span>
                )}
              </div>
              <p className="text-[clamp(56px,9vw,96px)] font-light leading-[0.82] tracking-[-0.03em] text-black">
                {(result.probability_ai * 100).toFixed(1)}%
              </p>
              <p className="mt-4 text-[12px] text-[#666664] font-mono">
                {result.filename} · {result.inference_ms} ms
              </p>
            </div>

            <div className="max-w-sm text-[13px] text-[#666664] leading-[1.58]">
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
                  No camera EXIF found. Photos from WhatsApp or the web lose metadata. Flat documents and notebook pages also fall outside the GenImage photo domain, so they can score falsely high.
                </p>
              )}
            </div>
          </div>

          {/* Heat map */}
          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#666664] mb-5">
              03 · Heat Map
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <div className="bg-[#f4f4f3] border border-black/15 flex items-center justify-center overflow-hidden">
                  {preview && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={preview}
                      alt="Original uploaded image"
                      className="w-full max-h-[520px] object-contain"
                    />
                  )}
                </div>
                <p className="mt-2.5 text-[12px] text-[#666664]">Original</p>
              </div>
              <div>
                <div className="bg-[#f4f4f3] border border-black/15 flex items-center justify-center overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={result.gradcam_overlay}
                    alt="Grad-CAM heat map"
                    className="w-full max-h-[520px] object-contain"
                  />
                </div>
                <p className="mt-2.5 text-[12px] text-[#666664]">
                  Areas the CNN focused on (brighter = stronger signal)
                </p>
              </div>
            </div>
          </div>

          {/* S-Curve */}
          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#666664] mb-5">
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
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#666664] mb-5">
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
              <div className="border-t border-black/15 py-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                <div className="md:col-span-1 text-[11px] font-mono text-[#666664]">04</div>
                <div className="md:col-span-4">
                  <h4 className="text-[17px] font-normal text-black">Metadata (EXIF)</h4>
                  {result.evidence.metadata.software && (
                    <p className="text-[11px] font-mono text-[#666664] mt-1">
                      Software: {result.evidence.metadata.software}
                    </p>
                  )}
                </div>
                <div className="md:col-span-5">
                  <p className="text-[14px] text-[#181818] leading-[1.55]">
                    {result.evidence.metadata.summary}
                  </p>
                </div>
                <div className="md:col-span-2 md:text-right">
                  <span className="inline-block rounded-full border border-black/30 px-3 py-1 text-[10px] uppercase tracking-[0.12em] text-black">
                    {result.evidence.metadata.signal}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Benchmark Numbers Bento */}
      <section id="numbers" className="mx-auto max-w-[1200px] px-4 sm:px-6 pt-12 pb-10">
        <div className="border-t border-black pt-10">
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#666664] mb-4">
            Test Results
          </p>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="border border-black/15 bg-[#f4f4f3] p-6">
              <p className="text-[11px] uppercase tracking-[0.1em] text-[#666664]">
                Training set
              </p>
              <p className="text-[38px] font-light tracking-tight text-black mt-2">40,000</p>
              <p className="text-[12px] text-[#666664] mt-1">Balanced GenImage</p>
            </div>
            <div className="border border-black/15 bg-white p-6">
              <p className="text-[11px] uppercase tracking-[0.1em] text-[#666664]">
                Seen accuracy
              </p>
              <p className="text-[38px] font-light tracking-tight text-black mt-2">95.0%</p>
              <p className="text-[12px] text-[#666664] mt-1">6 generators</p>
            </div>
            <div className="border border-black/15 bg-white p-6">
              <p className="text-[11px] uppercase tracking-[0.1em] text-[#666664]">
                BigGAN ROC-AUC
              </p>
              <p className="text-[38px] font-light tracking-tight text-black mt-2">0.960</p>
              <p className="text-[12px] text-[#666664] mt-1">Held-out unseen GAN</p>
            </div>
            <div className="border border-black bg-[#0d0d0d] text-white p-6">
              <p className="text-[11px] uppercase tracking-[0.1em] text-white/60">
                Gain vs CNN-only
              </p>
              <p className="text-[38px] font-light tracking-tight text-white mt-2">+5.9%</p>
              <p className="text-[12px] text-white/60 mt-1">80.1% vs 74.2% acc</p>
            </div>
          </div>
        </div>
      </section>

      {/* Method Band */}
      <section id="method" className="mx-auto max-w-[1200px] px-4 sm:px-6 pb-16">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 border-t border-black/15 pt-10 text-[13px] leading-[1.6] text-[#181818]">
          <div>
            <p className="text-[11px] font-mono text-[#666664] mb-2">01 · Spatial + Spectral</p>
            <p>
              EfficientNet-B0 checks pixel textures while a 2D FFT branch checks frequency patterns left by AI upsampling.
            </p>
          </div>
          <div>
            <p className="text-[11px] font-mono text-[#666664] mb-2">02 · Depth + Metadata</p>
            <p>
              MiDaS checks whether estimated depth aligns with image edges. Raw EXIF tags are read before any resizing.
            </p>
          </div>
          <div>
            <p className="text-[11px] font-mono text-[#666664] mb-2">03 · Interpretable Fusion</p>
            <p>
              A logistic regression model combines the branch scores into one probability and plots the exact S-curve above.
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-black/15">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-[11px] text-[#666664]">
          <div className="inline-flex items-center gap-2 text-black">
            <ArgusLogo size={16} />
            <span>Argus · AI-generated image detector</span>
          </div>
          <p>Scores are probabilities, not proof. Academic use only.</p>
        </div>
      </footer>
    </div>
  );
}
