"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import ArgusLogo from "@/components/ArgusLogo";
import Footer from "@/components/Footer";
import ResultsPanel, { PredictionResult } from "@/components/ResultsPanel";
import TeamAndProposal from "@/components/TeamAndProposal";
import { validateImageFile } from "@/lib/validateImage";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "https://argus-api-45230346756.us-east1.run.app";

const SAMPLES = [
  { label: "Rainy alley", url: "/images/samples/rainy-alley.jpg", name: "rainy-alley.jpg", type: "image/jpeg" },
  { label: "Prism sculpture", url: "/images/samples/prism-bust.jpg", name: "prism-bust.jpg", type: "image/jpeg" },
  { label: "Concrete hallway", url: "/images/samples/brutalist-hall.jpg", name: "brutalist-hall.jpg", type: "image/jpeg" },
];

export default function HomePage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const studioRef = useRef<HTMLElement | null>(null);
  const resultsRef = useRef<HTMLElement | null>(null);
  const dragDepthRef = useRef(0);
  const dragInvalidRef = useRef(false);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const timerRef = useRef<number | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [dragInvalid, setDragInvalid] = useState(false);
  const [dragCount, setDragCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [phase, setPhase] = useState<"idle" | "uploading" | "analyzing">("idle");
  const [uploadLoaded, setUploadLoaded] = useState(0);
  const [uploadTotal, setUploadTotal] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PredictionResult | null>(null);

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const formatBytes = (bytes: number) =>
    bytes >= 1024 * 1024
      ? `${(bytes / (1024 * 1024)).toFixed(2)} MB`
      : `${Math.max(1, Math.round(bytes / 1024))} KB`;

  useEffect(() => () => {
    stopTimer();
    xhrRef.current?.abort();
  }, [stopTimer]);

  const acceptFile = useCallback(async (selected: File | null) => {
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
      setTimeout(() => studioRef.current?.scrollIntoView({ behavior: "smooth" }), 80);
      return;
    }

    setFile(selected);
    setPreview(URL.createObjectURL(selected));
    setTimeout(() => studioRef.current?.scrollIntoView({ behavior: "smooth" }), 80);
  }, []);

  useEffect(() => {
    const hasFiles = (e: DragEvent) =>
      Array.from(e.dataTransfer?.types ?? []).includes("Files");

    const inspectDraggedItems = (e: DragEvent) => {
      const items = Array.from(e.dataTransfer?.items ?? []).filter(
        (i) => i.kind === "file"
      );
      setDragCount(items.length);
      if (items.length === 0) {
        setDragInvalid(false);
        return;
      }
      const firstType = items[0].type;
      // Only flag as invalid if the browser explicitly reports a non-supported MIME
      const isInvalid =
        firstType !== "" &&
        (!firstType.startsWith("image/") || firstType === "image/svg+xml");
      dragInvalidRef.current = isInvalid;
      setDragInvalid(isInvalid);
    };

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      inspectDraggedItems(e);
      setDragging(true);
    };

    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = dragInvalidRef.current ? "none" : "copy";
      }
    };

    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setDragging(false);
        setDragInvalid(false);
        setDragCount(0);
      }
    };

    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setDragging(false);
      setDragInvalid(false);
      setDragCount(0);
      const dropped = e.dataTransfer?.files?.[0] ?? null;
      void acceptFile(dropped);
    };

    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      const items = Array.from(e.clipboardData?.items ?? []);
      const imgItem = items.find((item) => item.type.startsWith("image/"));
      if (!imgItem) return;
      const pastedFile = imgItem.getAsFile();
      if (!pastedFile) return;
      e.preventDefault();
      void acceptFile(pastedFile);
    };

    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
      window.removeEventListener("paste", onPaste);
    };
  }, [acceptFile]);

  const handleLoadSample = async (sample: (typeof SAMPLES)[number]) => {
    try {
      setError(null);
      const res = await fetch(sample.url);
      if (!res.ok) throw new Error("Sample unavailable");
      const blob = await res.blob();
      const sampleFile = new File([blob], sample.name, { type: sample.type });
      await acceptFile(sampleFile);
    } catch {
      setError("Could not load that sample image.");
    }
  };

  const handleCancel = () => {
    xhrRef.current?.abort();
    xhrRef.current = null;
    stopTimer();
    setLoading(false);
    setPhase("idle");
    setUploadLoaded(0);
    setUploadTotal(0);
    setElapsedSec(0);
  };

  const handleAnalyze = () => {
    if (!file || loading) return;
    setLoading(true);
    setPhase("uploading");
    setUploadLoaded(0);
    setUploadTotal(file.size);
    setElapsedSec(0);
    setError(null);
    setResult(null);

    const startedAt = performance.now();
    stopTimer();
    timerRef.current = window.setInterval(() => {
      setElapsedSec((performance.now() - startedAt) / 1000);
    }, 100);

    const formData = new FormData();
    formData.append("file", file);

    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;
    xhr.open("POST", `${API_URL}/predict`, true);

    // Real upload byte progress (never simulated)
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) {
        setUploadLoaded(e.loaded);
        setUploadTotal(e.total);
        if (e.loaded >= e.total) {
          setPhase("analyzing");
        }
      }
    };

    xhr.upload.onload = () => {
      setUploadLoaded((prev) => Math.max(prev, uploadTotal || file.size));
      setPhase("analyzing");
    };

    xhr.onload = () => {
      xhrRef.current = null;
      stopTimer();
      setLoading(false);
      setPhase("idle");

      try {
        const body = JSON.parse(xhr.responseText || "{}");
        if (xhr.status < 200 || xhr.status >= 300) {
          throw new Error(body.detail || `Server returned ${xhr.status}`);
        }
        setResult(body as PredictionResult);
        setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
      } catch (err) {
        setError(
          err instanceof Error
            ? `${err.message}. Check that the backend is reachable.`
            : "Analysis failed."
        );
      }
    };

    xhr.onerror = () => {
      xhrRef.current = null;
      stopTimer();
      setLoading(false);
      setPhase("idle");
      setError("Network error while uploading to the backend.");
    };

    xhr.onabort = () => {
      xhrRef.current = null;
      stopTimer();
      setLoading(false);
      setPhase("idle");
    };

    xhr.send(formData);
  };

  return (
    <div id="top" className="min-h-screen bg-[#050506] text-[#f5f5f4]">
      {/* Full-viewport optical drag & drop overlay */}
      <div
        className="drop-overlay fixed inset-0 z-[100] flex items-center justify-center bg-[#050506]/82 backdrop-blur-md"
        data-active={dragging ? "true" : "false"}
        aria-hidden={!dragging}
      >
        <div
          className={`drop-frame relative w-[calc(100%-2.5rem)] h-[calc(100%-2.5rem)] sm:w-[calc(100%-4rem)] sm:h-[calc(100%-4rem)] border flex flex-col items-center justify-center text-center px-6 ${
            dragInvalid
              ? "border-rose-400/50 bg-rose-950/15"
              : "border-white/30 bg-white/[0.02]"
          }`}
        >
          {/* Corner reticle marks */}
          <span
            aria-hidden="true"
            className={`absolute top-0 left-0 w-7 h-7 border-t-2 border-l-2 ${
              dragInvalid ? "border-rose-400" : "border-white"
            }`}
          />
          <span
            aria-hidden="true"
            className={`absolute top-0 right-0 w-7 h-7 border-t-2 border-r-2 ${
              dragInvalid ? "border-rose-400" : "border-white"
            }`}
          />
          <span
            aria-hidden="true"
            className={`absolute bottom-0 left-0 w-7 h-7 border-b-2 border-l-2 ${
              dragInvalid ? "border-rose-400" : "border-white"
            }`}
          />
          <span
            aria-hidden="true"
            className={`absolute bottom-0 right-0 w-7 h-7 border-b-2 border-r-2 ${
              dragInvalid ? "border-rose-400" : "border-white"
            }`}
          />

          <p
            className={`text-[12px] font-mono-num mb-3 ${
              dragInvalid ? "text-rose-300" : "text-[#9a9a9e]"
            }`}
          >
            {dragInvalid
              ? "Blocked format"
              : dragCount > 1
              ? `${dragCount} files detected · first image will be checked`
              : "Ready to inspect"}
          </p>
          <p className="text-[clamp(28px,5vw,48px)] font-light tracking-[-0.03em] text-white">
            {dragInvalid ? "Only raster photos allowed." : "Release anywhere to load."}
          </p>
          <p className="mt-3 text-[13px] text-[#a1a1a6]">
            {dragInvalid
              ? "Drop a JPEG, PNG, WebP, GIF, BMP, or TIFF instead (no SVGs)."
              : "File signature is verified locally before upload."}
          </p>
        </div>
      </div>

      {/* Minimal Header */}
      <header className="fixed top-0 left-0 right-0 z-50 h-[72px] px-6 sm:px-10 flex items-center justify-between bg-[#050506]/60 backdrop-blur-md">
        <a
          href="#top"
          className="inline-flex items-center gap-2.5 text-[15px] font-medium tracking-tight text-white"
        >
          <ArgusLogo size={20} />
          <span>Argus</span>
        </a>
        <nav className="flex items-center gap-6 sm:gap-7 text-[13px] text-[#b4b4b8]">
          <a href="#studio" className="hover:text-white transition-colors">
            Check
          </a>
          <Link href="/benchmarks" className="hover:text-white transition-colors">
            Benchmarks
          </Link>
          <a href="#proposal" className="hover:text-white transition-colors">
            Team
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
              Check an image
            </h2>
            <p className="mt-2 text-[14px] text-[#9a9a9e]">
              JPEG, PNG, WebP, GIF, BMP, or TIFF, up to 15 MB.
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
          onClick={() => !file && fileInputRef.current?.click()}
          className={`rounded-2xl border transition-colors p-8 sm:p-12 ${
            !file ? "cursor-pointer" : ""
          } ${
            dragging
              ? "border-white/60 bg-white/[0.06]"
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
                    {file
                      ? `${file.size >= 1024 * 1024 ? `${(file.size / (1024 * 1024)).toFixed(1)} MB` : `${Math.round(file.size / 1024)} KB`}${
                          file.type ? ` · ${file.type.replace("image/", "").toUpperCase()}` : ""
                        }`
                      : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleAnalyze}
                    disabled={loading}
                    className="press-target rounded-full bg-white text-[#050506] px-7 py-3 text-[14px] font-medium hover:bg-white/85 disabled:opacity-40"
                  >
                    {loading
                      ? phase === "uploading"
                        ? "Uploading..."
                        : "Analyzing..."
                      : "Check image"}
                  </button>
                  {loading ? (
                    <button
                      type="button"
                      onClick={handleCancel}
                      className="press-target rounded-full border border-white/20 text-[#d4d4d8] px-6 py-3 text-[14px] hover-brighten hover:text-white"
                    >
                      Cancel
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="press-target rounded-full border border-white/20 text-white px-6 py-3 text-[14px] hover-brighten"
                    >
                      Replace
                    </button>
                  )}
                </div>

                {/* Real-time upload byte progress + honest server analysis status */}
                {loading && (
                  <div className="panel-enter space-y-2.5 pt-2" role="status" aria-live="polite">
                    <div className="flex items-baseline justify-between gap-4 text-[12px] font-mono-num">
                      <span className="text-[#d4d4d8]">
                        {phase === "uploading"
                          ? `Uploading ${formatBytes(uploadLoaded)} / ${formatBytes(uploadTotal)}`
                          : "Uploaded · Running ConvNeXt-Tiny, FFT & MiDaS on server"}
                      </span>
                      <span className="text-white shrink-0">
                        {phase === "uploading" && uploadTotal > 0
                          ? `${Math.min(100, Math.round((uploadLoaded / uploadTotal) * 100))}%`
                          : `${elapsedSec.toFixed(1)}s`}
                      </span>
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                      {phase === "uploading" ? (
                        <div
                          className="h-full w-full rounded-full bg-white origin-left transition-transform duration-150"
                          style={{
                            transform: `scaleX(${
                              uploadTotal > 0
                                ? Math.min(1, uploadLoaded / uploadTotal).toFixed(4)
                                : "0"
                            })`,
                          }}
                        />
                      ) : (
                        <div className="progress-shimmer h-full rounded-full bg-white/80" />
                      )}
                    </div>

                    {phase === "analyzing" && elapsedSec >= 4 && (
                      <p className="text-[11px] text-[#808086]">
                        Still working — Cloud Run cold starts can take a few extra seconds on the first request.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="py-12 text-center">
              <p className="text-[20px] font-light text-white">
                {dragging
                  ? "Drop to load"
                  : "Drop a photo anywhere, click to choose, or paste (Ctrl+V)"}
              </p>
              <p className="mt-2 text-[13px] text-[#9a9a9e]">
                Supports common still image formats up to 15 MB.
              </p>
            </div>
          )}
        </div>

        {/* One-click sample strip with crisp thumbnails */}
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <span className="text-[12px] font-mono-num text-[#808086] mr-1">
            Try a sample
          </span>
          {SAMPLES.map((sample) => (
            <button
              key={sample.name}
              type="button"
              onClick={() => void handleLoadSample(sample)}
              className="press-target inline-flex items-center gap-2 rounded-full border border-white/15 bg-transparent pl-1.5 pr-3.5 py-1 text-[12px] text-[#b4b4b8] hover-brighten hover:text-white"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={sample.url}
                alt=""
                aria-hidden="true"
                className="w-6 h-6 rounded-full object-cover border border-white/15 shrink-0"
              />
              <span>{sample.label}</span>
            </button>
          ))}
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-200"
          >
            {error}
          </p>
        )}

        <p className="mt-5 text-[12px] text-[#808086]">
          Argus can make mistakes. Results are probabilistic estimates, not proof—always double-check important images from their original source.
        </p>
      </section>

      {/* Results */}
      {result && (
        <section
          ref={resultsRef}
          className="mx-auto max-w-[1200px] px-6 sm:px-10 py-14 border-t border-white/10"
        >
          <ResultsPanel result={result} preview={preview} />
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
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-14">
            <div>
              <p className="text-[12px] font-mono-num text-[#b4b4b8] uppercase tracking-[0.08em] mb-3">
                Argus v2 · ConvNeXt-Tiny + Logit Fusion
              </p>
              <h2 className="text-[28px] sm:text-[38px] font-light tracking-[-0.02em] text-white max-w-2xl">
                Trained on 56,290 images across 10 generators and tested zero-shot on BigGAN and FLUX.
              </h2>
            </div>
            <Link
              href="/benchmarks"
              className="press-target inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/[0.04] px-6 py-2.5 text-[14px] text-white hover:bg-white hover:text-[#050506] shrink-0 w-fit"
            >
              <span>Compare v1 vs v2 →</span>
            </Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 border-t border-white/15 pt-10">
            <div>
              <p className="text-[44px] font-light font-mono-num text-white">97.6%</p>
              <p className="mt-2 text-[14px] text-[#d4d4d8]">Accuracy on 10 seen generators</p>
              <p className="mt-1 text-[12px] font-mono-num text-emerald-300">+2.6% vs v1</p>
            </div>
            <div>
              <p className="text-[44px] font-light font-mono-num text-white">95.0%</p>
              <p className="mt-2 text-[14px] text-[#d4d4d8]">Accuracy on unseen BigGAN</p>
              <p className="mt-1 text-[12px] font-mono-num text-emerald-300">+15.0% vs v1</p>
            </div>
            <div>
              <p className="text-[44px] font-light font-mono-num text-white">92.7%</p>
              <p className="mt-2 text-[14px] text-[#d4d4d8]">BigGAN AI recall (zero-shot)</p>
              <p className="mt-1 text-[12px] font-mono-num text-emerald-300">+27.7% vs v1</p>
            </div>
            <div>
              <p className="text-[44px] font-light font-mono-num text-white">0.974</p>
              <p className="mt-2 text-[14px] text-[#d4d4d8]">Unseen FLUX.1 Schnell ROC-AUC</p>
              <p className="mt-1 text-[12px] font-mono-num text-[#9a9a9e]">New v2 test suite</p>
            </div>
          </div>
        </div>
      </section>

      <TeamAndProposal />

      <Footer />
    </div>
  );
}
