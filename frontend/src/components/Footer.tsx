"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import ArgusLogo from "./ArgusLogo";

const EASTER_EGGS = [
  {
    verdict: "Likely human-made",
    prob: "12.4% AI",
    note: "Too many late-night commits to be synthetic.",
  },
  {
    verdict: "Inconclusive",
    prob: "50.0% AI",
    note: "Suspicious amount of coffee detected in the footer CSS.",
  },
  {
    verdict: "Likely AI-generated",
    prob: "99.9% AI",
    note: "Just kidding. Probably.",
  },
];

export default function Footer() {
  const wordmarkRef = useRef<HTMLDivElement | null>(null);
  const [spot, setSpot] = useState({ x: 50, y: 50, active: false });
  const [scanIdx, setScanIdx] = useState<number | null>(null);
  const [canHover, setCanHover] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const sync = () => setCanHover(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const handleWordmarkMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canHover) return;
    const el = wordmarkRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setSpot({ x, y, active: true });
  };

  const handleScanToggle = () => {
    setScanIdx((prev) => (prev === null ? 0 : (prev + 1) % EASTER_EGGS.length));
  };

  const activeEgg = scanIdx !== null ? EASTER_EGGS[scanIdx] : null;

  return (
    <footer className="relative overflow-hidden border-t border-white/12 bg-[#050506] text-white">
      {/* Subtle optical backdrop */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/prism-detail.jpg"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover opacity-15 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#050506] via-[#050506]/88 to-[#050506]/95 pointer-events-none"
      />

      <div className="relative z-10 mx-auto max-w-[1200px] px-6 sm:px-10 pt-20 pb-10 flex flex-col justify-between gap-14">
        {/* Top Row: Columns */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-12">
          <div className="md:col-span-5 space-y-4">
            <div className="inline-flex items-center gap-2.5 text-[18px] font-medium text-white">
              <ArgusLogo size={24} />
              <span>Argus</span>
            </div>
            <p className="text-[15px] text-[#a1a1a6] leading-[1.65] max-w-sm">
              Hybrid explainable AI image detection using ConvNeXt-Tiny, Hann-windowed 2D FFT frequency analysis, MiDaS depth consistency, logit-space fusion, and EXIF metadata.
            </p>
            <p className="text-[13px] text-[#808086]">
              Department of Computer Science · University of Engineering and Technology
            </p>
          </div>

          <div className="md:col-span-2 space-y-3 text-[14px]">
            <p className="text-white font-medium mb-4">Navigation</p>
            <Link href="/#studio" className="block text-[#a1a1a6] hover:text-white transition-colors">
              Check an image
            </Link>
            <Link href="/benchmarks" className="block text-[#a1a1a6] hover:text-white transition-colors">
              v1 vs v2 Benchmarks
            </Link>
            <Link href="/#proposal" className="block text-[#a1a1a6] hover:text-white transition-colors">
              Proposal & team
            </Link>
          </div>

          <div className="md:col-span-2 space-y-3 text-[14px]">
            <p className="text-white font-medium mb-4">Links</p>
            <a
              href="https://github.com/hanan-bhatti/argus"
              target="_blank"
              rel="noreferrer"
              className="block text-[#a1a1a6] hover:text-white transition-colors"
            >
              GitHub Repo
            </a>
            <a
              href="https://argus-api-45230346756.us-east1.run.app/health"
              target="_blank"
              rel="noreferrer"
              className="block text-[#a1a1a6] hover:text-white transition-colors"
            >
              API Health
            </a>
            <a
              href="https://github.com/GenImage-Dataset/GenImage"
              target="_blank"
              rel="noreferrer"
              className="block text-[#a1a1a6] hover:text-white transition-colors"
            >
              GenImage Dataset
            </a>
          </div>

          <div className="md:col-span-3 space-y-3 text-[14px]">
            <p className="text-white font-medium mb-4">Academic Details</p>
            <p className="text-[#a1a1a6]">Spring 2025 – Spring 2029</p>
            <p className="text-[#a1a1a6]">Supervisor: Miss Nimra</p>
            <p className="text-[#808086] text-[13px] pt-1 leading-[1.55]">
              Scores are probabilistic estimates, not proof of authenticity.
            </p>
          </div>
        </div>

        {/* Interactive Cursor-Spotlight Giant Wordmark + Playful Scan Easter Egg */}
        <div className="pt-8 border-t border-white/10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleScanToggle}
                className="press-target inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.02] px-4 py-1.5 text-[12px] font-mono-num text-[#b4b4b8] hover-brighten hover:text-white"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-white/70" />
                <span>{scanIdx === null ? "Scan this footer" : "Scan again"}</span>
              </button>
              {activeEgg && (
                <p
                  key={scanIdx}
                  className="panel-enter text-[12px] font-mono-num text-[#d4d4d8]"
                >
                  <span className="text-white">{activeEgg.verdict}</span>
                  <span className="text-[#6e6e74] mx-2">·</span>
                  <span className="text-[#a1a1a6]">{activeEgg.prob}</span>
                  <span className="text-[#6e6e74] mx-2 hidden sm:inline">·</span>
                  <span className="text-[#808086] hidden sm:inline">{activeEgg.note}</span>
                </p>
              )}
            </div>

            <a
              href="#top"
              className="press-target inline-flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-1.5 text-[12px] font-mono-num text-[#a1a1a6] hover-brighten hover:text-white"
            >
              <span>Back to top</span>
              <span aria-hidden="true">↑</span>
            </a>
          </div>

          <div
            ref={wordmarkRef}
            onPointerMove={handleWordmarkMove}
            onPointerLeave={() => setSpot((s) => ({ ...s, active: false }))}
            onClick={handleScanToggle}
            title="Click to scan Argus"
            className="relative w-full cursor-pointer select-none overflow-hidden py-2"
          >
            {activeEgg ? (
              <>
                <div
                  className="text-[clamp(76px,18vw,220px)] font-light leading-[0.82] tracking-[-0.05em] uppercase text-center"
                  style={{
                    color: "#050506",
                    WebkitTextStroke: "2.2px rgba(255,255,255,0.42)",
                    paintOrder: "stroke fill",
                  }}
                >
                  Argus
                </div>
                {/* Soft spotlight shimmer overlay */}
                {spot.active && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background: `radial-gradient(circle 220px at ${spot.x}% ${spot.y}%, rgba(255,255,255,0.12), transparent 68%)`,
                    }}
                  />
                )}
              </>
            ) : (
              <div
                className="text-[clamp(76px,18vw,220px)] font-light leading-[0.82] tracking-[-0.05em] uppercase text-center"
                style={{
                  color: "transparent",
                  backgroundImage: spot.active
                    ? `radial-gradient(circle 240px at ${spot.x}% ${spot.y}%, #ffffff 0%, rgba(255,255,255,0.45) 35%, rgba(255,255,255,0.1) 75%)`
                    : "linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.06) 100%)",
                  WebkitBackgroundClip: "text",
                  backgroundClip: "text",
                }}
              >
                Argus
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-[12px] text-[#808086] pt-2 border-t border-white/10">
            <p>Argus · Non-commercial academic project · UET Lahore · Can make mistakes</p>
            <div className="flex flex-wrap items-center gap-5">
              <Link href="/privacy" className="hover:text-white transition-colors">
                Privacy Policy
              </Link>
              <Link href="/terms" className="hover:text-white transition-colors">
                Terms of Service
              </Link>
              <span>GenImage CC BY-NC-SA 4.0</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
