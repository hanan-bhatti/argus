"use client";

import React, { useEffect, useRef, useState } from "react";

interface TeamMember {
  frame: string;
  name: string;
  roll: string;
  role: string;
  avatar: string;
  githubUrl: string;
  githubHandle: string;
  tags: string[];
  stack: string;
  focus: string;
  built: string;
}

const TEAM: TeamMember[] = [
  {
    frame: "01",
    name: "Abdul Hanan Bhatti",
    roll: "2025-S-CS-136",
    role: "Lead & ML Pipeline",
    avatar: "/images/team/hanan.webp",
    githubUrl: "https://github.com/hanan-bhatti",
    githubHandle: "hanan-bhatti",
    tags: ["ConvNeXt-Tiny", "Logit Fusion"],
    stack: "PyTorch · scikit-learn · Colab",
    focus:
      "Fine-tuned the ConvNeXt-Tiny backbone with AMP/AdamW, fitted logit-space fusion on validation outputs, and owns checkpoints.",
    built: "v2 trainer + calibrated logit fusion",
  },
  {
    frame: "02",
    name: "Nayab Asif",
    roll: "2025-S-CS-137",
    role: "Dataset & Evaluation",
    avatar: "/images/team/nayab.webp",
    githubUrl: "https://github.com/NayabRajpoot",
    githubHandle: "NayabRajpoot",
    tags: ["GenImage+", "FLUX & BigGAN"],
    stack: "Python · pandas · HF Datasets",
    focus:
      "Built the 56,290-image balanced dataset (10 seen generators + held-out BigGAN & FLUX) and ran ROC-AUC, ECE, and bootstrap CI evaluations.",
    built: "12-generator splits + ablation report",
  },
  {
    frame: "03",
    name: "Haseeb Ahmed",
    roll: "2025-S-CS-142",
    role: "Frequency & Depth",
    avatar: "/images/team/haseeb.webp",
    githubUrl: "https://github.com/HaseebAhmad6945",
    githubHandle: "HaseebAhmad6945",
    tags: ["Hann FFT", "MiDaS + HistGB"],
    stack: "NumPy FFT · OpenCV · MiDaS",
    focus:
      "Built the v2 Hann-windowed RGB+FFT spectral branch and 16-stat MiDaS depth branch scored with HistGradientBoosting.",
    built: "v2 spectral & depth branches (98.2% / 95.9% BigGAN recall)",
  },
  {
    frame: "04",
    name: "Hifsa Batool",
    roll: "2025-S-CS-144",
    role: "Explainability & Report",
    avatar: "/images/team/hifsa.webp",
    githubUrl: "https://github.com/Hifsa-Coder",
    githubHandle: "Hifsa-Coder",
    tags: ["Grad-CAM", "Evidence"],
    stack: "PyTorch hooks · OpenCV · Docs",
    focus:
      "Implemented Grad-CAM overlays from the final CNN conv layer, designed the branch evidence summary, and authored the proposal.",
    built: "Heatmap overlay + per-module report",
  },
  {
    frame: "05",
    name: "Arham Sandhu",
    roll: "2025-S-CS-149",
    role: "API & Interface",
    avatar: "/images/team/arham.webp",
    githubUrl: "https://github.com/ArhamSandhu",
    githubHandle: "ArhamSandhu",
    tags: ["FastAPI", "Next.js"],
    stack: "FastAPI · TypeScript · Tailwind",
    focus:
      "Wired magic-byte upload checks, connected the inference endpoint, and built the web view for verdicts and charts.",
    built: "Upload guard + live inference UI",
  },
];

const CARD_W = 492;
const CARD_H = 216;
const OFFSET_X = 28;

function lerp(start: number, end: number, factor: number) {
  return start + (end - start) * factor;
}

function clamp(val: number, min: number, max: number) {
  return Math.max(min, Math.min(max, val));
}

function GitHubIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
    </svg>
  );
}



export default function TeamRoster() {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);
  const [canHover, setCanHover] = useState(false);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const activeRef = useRef<boolean>(false);
  const reducedMotionRef = useRef<boolean>(false);

  const pointer = useRef({ x: 0, y: 0 });
  const current = useRef({ x: 0, y: 0, tilt: 0 });

  useEffect(() => {
    const hoverQuery = window.matchMedia("(hover: hover) and (pointer: fine)");
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    const sync = () => {
      setCanHover(hoverQuery.matches);
      reducedMotionRef.current = motionQuery.matches;
    };
    sync();

    hoverQuery.addEventListener("change", sync);
    motionQuery.addEventListener("change", sync);
    return () => {
      hoverQuery.removeEventListener("change", sync);
      motionQuery.removeEventListener("change", sync);
    };
  }, []);

  useEffect(() => {
    activeRef.current = hoveredIdx !== null && hoveredIdx !== expandedIdx;
  }, [hoveredIdx, expandedIdx]);

  useEffect(() => {
    if (!canHover) return;

    const getTargetPos = (clientX: number, clientY: number) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const x =
        clientX + OFFSET_X + CARD_W > vw - 20
          ? Math.max(16, clientX - OFFSET_X - CARD_W)
          : clientX + OFFSET_X;
      const y = clamp(clientY - CARD_H / 2, 20, vh - CARD_H - 20);
      return { x, y };
    };

    const tick = () => {
      const el = cardRef.current;
      if (el && activeRef.current) {
        const target = getTargetPos(pointer.current.x, pointer.current.y);
        if (reducedMotionRef.current) {
          current.current.x = target.x;
          current.current.y = target.y;
          current.current.tilt = 0;
          el.style.transform = `translate3d(${target.x}px, ${target.y}px, 0)`;
        } else {
          const prevX = current.current.x;
          current.current.x = lerp(current.current.x, target.x, 0.16);
          current.current.y = lerp(current.current.y, target.y, 0.16);
          const velocityX = current.current.x - prevX;
          const targetTilt = clamp(velocityX * 0.24, -4, 4);
          current.current.tilt = lerp(current.current.tilt, targetTilt, 0.14);

          el.style.transform = `translate3d(${current.current.x.toFixed(1)}px, ${current.current.y.toFixed(1)}px, 0) rotate(${current.current.tilt.toFixed(2)}deg)`;
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [canHover]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    pointer.current.x = e.clientX;
    pointer.current.y = e.clientY;
  };

  const handleRowEnter = (idx: number, e: React.PointerEvent<HTMLDivElement>) => {
    if (!canHover) return;
    pointer.current.x = e.clientX;
    pointer.current.y = e.clientY;

    if (hoveredIdx === null || hoveredIdx === expandedIdx) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const startX =
        e.clientX + OFFSET_X + CARD_W > vw - 20
          ? Math.max(16, e.clientX - OFFSET_X - CARD_W)
          : e.clientX + OFFSET_X;
      const startY = clamp(e.clientY - CARD_H / 2, 20, vh - CARD_H - 20);
      current.current.x = startX;
      current.current.y = startY;
      current.current.tilt = 0;
      if (cardRef.current) {
        cardRef.current.style.transform = `translate3d(${startX}px, ${startY}px, 0)`;
      }
    }
    setHoveredIdx(idx);
  };

  const activeMember =
    hoveredIdx !== null && hoveredIdx !== expandedIdx ? TEAM[hoveredIdx] : null;

  return (
    <div className="space-y-10 border-t border-white/10 pt-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-[12px] font-mono-num text-[#9a9a9e] mb-2.5">
            Spring 2025 – Spring 2029 · BS Computer Science, UET
          </p>
          <h3 className="text-[30px] sm:text-[40px] font-light tracking-[-0.025em] leading-[1.08] text-white">
            Five students vs. a billion-dollar GPU.
          </h3>
        </div>
        <div className="flex items-center gap-3 text-[12px] font-mono-num text-[#808086]">
          <span>05 contributors</span>
          <span aria-hidden="true">·</span>
          <span>0 trust issues resolved</span>
        </div>
      </div>

      {/* Editorial Hover Image Reveal List */}
      <div
        className="roster-list border-t border-white/10"
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setHoveredIdx(null)}
      >
        {TEAM.map((member, idx) => {
          const isHovered = hoveredIdx === idx;
          const isDimmed = hoveredIdx !== null && !isHovered;
          const isExpanded = expandedIdx === idx;

          return (
            <div
              key={member.roll}
              onPointerEnter={(e) => handleRowEnter(idx, e)}
              data-dimmed={isDimmed ? "true" : "false"}
              className="roster-row border-b border-white/10"
            >
              <div className="py-5 sm:py-6 px-1 flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => setExpandedIdx(isExpanded ? null : idx)}
                  aria-expanded={isExpanded}
                  className="flex-1 min-w-0 flex items-center gap-4 sm:gap-6 text-left focus:outline-none focus-visible:underline"
                >
                  <span className="text-[12px] font-mono-num text-[#808086] w-6 shrink-0">
                    {member.frame}
                  </span>

                  {/* Circular avatar */}
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full overflow-hidden border border-white/20 bg-[#0c0d10] shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={member.avatar}
                      alt={member.name}
                      loading="lazy"
                      className="w-full h-full object-cover object-top"
                    />
                  </div>

                  <div className="min-w-0">
                    <p
                      className={`roster-name text-[18px] sm:text-[22px] font-light tracking-[-0.01em] truncate ${
                        isHovered ? "text-white translate-x-1.5" : "text-[#e5e5e3]"
                      }`}
                    >
                      {member.name}
                    </p>
                    <p className="text-[12px] text-[#9a9a9e] sm:hidden mt-0.5 truncate">
                      {member.role}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-5 sm:gap-7 shrink-0">
                  <span className="hidden md:inline text-[13px] text-[#b4b4b8]">
                    {member.role}
                  </span>
                  <span className="hidden lg:inline text-[12px] font-mono-num text-[#808086] w-[112px] text-right">
                    {member.roll}
                  </span>
                  <a
                    href={member.githubUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`${member.name} on GitHub`}
                    className="press-target inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-[12px] text-[#b4b4b8] hover-brighten hover:text-white"
                  >
                    <GitHubIcon size={13} />
                    <span className="hidden sm:inline font-mono-num">
                      {member.githubHandle}
                    </span>
                  </a>
                </div>
              </div>

              {/* Smooth inline accordion dossier (click/tap & keyboard accessible) */}
              <div
                className="roster-accordion"
                data-open={isExpanded ? "true" : "false"}
                aria-hidden={!isExpanded}
              >
                <div className="roster-accordion-inner">
                  <div className="pb-6 pl-12 sm:pl-[88px] pr-2">
                    <div className="border-t border-white/10 pt-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                      <div className="md:col-span-7 space-y-2">
                        <p className="text-[13px] text-[#d4d4d8] leading-[1.6]">
                          {member.focus}
                        </p>
                        <p className="text-[12px] text-[#9a9a9e]">
                          <span className="font-mono-num text-[#808086]">Built: </span>
                          {member.built}
                        </p>
                      </div>
                      <div className="md:col-span-5 flex flex-col md:items-end gap-2.5">
                        <p className="text-[11px] font-mono-num text-[#808086]">
                          {member.stack}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {member.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full border border-white/15 px-2.5 py-0.5 text-[11px] font-mono-num text-[#b4b4b8]"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                        <a
                          href={member.githubUrl}
                          target="_blank"
                          rel="noreferrer"
                          tabIndex={isExpanded ? 0 : -1}
                          className="press-target inline-flex items-center gap-2 text-[12px] font-mono-num text-white/90 hover:text-white"
                        >
                          <GitHubIcon size={13} />
                          <span>github.com/{member.githubHandle}</span>
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}

      </div>

      {/* Distinct Faculty Supervisor Credit Plate (separated from contributor list) */}
      <div className="pt-4">
        <div className="border border-white/15 bg-white/[0.025] px-6 py-6 sm:px-8 sm:py-7 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="flex items-center gap-5 min-w-0">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full overflow-hidden border border-white/30 bg-[#0c0d10] ring-1 ring-white/10 ring-offset-4 ring-offset-[#0a0b0e] shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/team/nimra.webp"
                alt="Miss Nimra"
                loading="lazy"
                className="w-full h-full object-cover object-top"
              />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-mono-num text-[#808086]">
                Supervised by
              </p>
              <p className="text-[22px] sm:text-[26px] font-light tracking-[-0.02em] text-white leading-tight mt-0.5">
                Miss Nimra
              </p>
              <p className="text-[13px] text-[#a1a1a6] mt-1">
                The person who kept asking &ldquo;does it generalize?&rdquo; until it actually did.
              </p>
            </div>
          </div>

          <div className="flex flex-col md:items-end gap-2 pl-[76px] md:pl-0 shrink-0">
            <span className="rounded-full border border-white/25 bg-white/[0.04] px-3.5 py-1 text-[11px] font-mono-num text-white/90 w-fit">
              Faculty Advisor
            </span>
            <p className="text-[12px] text-[#808086]">
              Dept. of Computer Science · UET
            </p>
          </div>
        </div>
      </div>

      {/* Wide Landscape Cursor-Following Dossier Card (desktop fine-pointer only) */}
      {canHover && (
        <div
          ref={cardRef}
          aria-hidden="true"
          style={{ width: `${CARD_W}px`, height: `${CARD_H}px` }}
          className={`roster-float fixed top-0 left-0 z-50 pointer-events-none border border-white/25 bg-[#0a0b0e]/95 backdrop-blur-md overflow-hidden ${
            activeMember ? "opacity-100" : "opacity-0"
          }`}
        >
          {activeMember && (
            <div
              key={activeMember.roll}
              className="panel-enter grid grid-cols-[156px_1fr] h-full w-full"
            >
              {/* Left portrait plate with optical corner ticks */}
              <div className="relative h-full w-full bg-[#050506] border-r border-white/12 overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeMember.avatar}
                  alt=""
                  className="w-full h-full object-cover object-top"
                />
                <span className="absolute top-2 left-2 w-2.5 h-2.5 border-t border-l border-white/60" />
                <span className="absolute bottom-2 right-2 w-2.5 h-2.5 border-b border-r border-white/60" />
                <span className="absolute bottom-2.5 left-2.5 bg-[#050506]/85 border border-white/15 px-1.5 py-0.5 text-[10px] font-mono-num text-white/90">
                  {activeMember.frame} / 05
                </span>
              </div>

              {/* Right editorial hierarchy */}
              <div className="p-5 flex flex-col justify-between min-w-0">
                <div>
                  <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono-num text-[#9a9a9e]">
                    <span className="truncate">{activeMember.role}</span>
                    <span className="text-[#808086] shrink-0">{activeMember.roll}</span>
                  </div>
                  <p className="text-[20px] font-medium tracking-[-0.02em] text-white leading-tight mt-1 truncate">
                    {activeMember.name}
                  </p>
                  <p className="text-[12px] text-[#c8c8cc] leading-[1.45] mt-2 line-clamp-2">
                    {activeMember.focus}
                  </p>
                  <p className="text-[11px] font-mono-num text-[#9a9a9e] mt-2 truncate">
                    <span className="text-[#6e6e74]">Built </span>
                    {activeMember.built}
                  </p>
                </div>

                <div className="pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {activeMember.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-white/15 px-2 py-0.5 text-[10px] font-mono-num text-[#b4b4b8] whitespace-nowrap"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-num text-white/90 shrink-0">
                    <GitHubIcon size={12} />
                    <span>@{activeMember.githubHandle}</span>
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
