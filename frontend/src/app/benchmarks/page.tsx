"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import ArgusLogo from "@/components/ArgusLogo";
import Footer from "@/components/Footer";
import {
  LEGACY_PROGRESSION,
  MODEL_VERSION_COMPARISON,
  V1_METRICS,
  V2_FUSION,
  V2_METRICS,
  V2_PER_GENERATOR,
  type MetricSet,
} from "@/lib/modelMetrics";

type SplitKey = "unseen_BigGAN" | "unseen_flux" | "seen_test";
type ProgMetric = "bigganAccuracy" | "bigganRecall" | "bigganAuc";

const SPLIT_META: Record<
  SplitKey,
  { label: string; badge: string; plain: string; subtitle: string }
> = {
  unseen_BigGAN: {
    label: "Unseen BigGAN",
    badge: "Zero-shot GAN · 4,000 images",
    plain: "Out of 100 brand-new BigGAN fakes, Argus v2 catches ~93 while keeping false alarms under 3.",
    subtitle:
      "Completely held out from training and validation. Tests true cross-generator recall when the CNN backbone has never seen BigGAN textures.",
  },
  unseen_flux: {
    label: "Unseen FLUX",
    badge: "Zero-shot DiT · 1,112 images",
    plain: "On modern FLUX.1 Schnell photos it never trained on, Argus v2 achieves 0.974 ROC-AUC with only 13 false alarms out of 556 real images.",
    subtitle:
      "Modern FLUX.1 Schnell generator added purely as an unseen evaluation suite. Tests generalization to newer diffusion-transformer architectures.",
  },
  seen_test: {
    label: "Seen Test (10 gens)",
    badge: "In-distribution · 7,690 images",
    plain: "Across 10 different generators, Argus v2 gets nearly 98 out of 100 images right with virtually zero calibration error (ECE 0.0055).",
    subtitle:
      "Stratified held-out test split spanning SD 1.4, SD 1.5, Midjourney, ADM, GLIDE, Wukong, VQDM, SDXL, Kandinsky 2.2, and PixArt-Σ.",
  },
};

const MISSED_GRID_MODELS = [
  {
    id: "v1_cnn",
    title: "Simple CNN (v1)",
    sub: "EfficientNet-B0 alone",
    caught: 54,
    missed: 46,
    caption: "Misses 46 of 100 unseen fakes",
  },
  {
    id: "v1_hybrid",
    title: "Argus v1 Hybrid",
    sub: "Prob-space fusion",
    caught: 65,
    missed: 35,
    caption: "Misses 35 of 100 unseen fakes",
  },
  {
    id: "v2_cnn",
    title: "Bigger CNN (v2)",
    sub: "ConvNeXt-Tiny alone",
    caught: 24,
    missed: 76,
    caption: "Misses 76 of 100 unseen fakes",
  },
  {
    id: "v2_hybrid",
    title: "Argus v2 Hybrid",
    sub: "Logit-space fusion",
    caught: 93,
    missed: 7,
    caption: "Misses only 7 of 100 unseen fakes",
    highlight: true,
  },
];

const HERO_DUMBBELL_ROWS = [
  {
    id: "biggan_recall",
    label: "Unseen BigGAN · Recall (AI)",
    sub: "Missed fakes dropped 701 → 147",
    v1: 65.0,
    v2: 92.7,
    delta: "+27.7 pts",
  },
  {
    id: "biggan_f1",
    label: "Unseen BigGAN · F1 Score",
    sub: "Balance of recall & precision",
    v1: 76.5,
    v2: 94.9,
    delta: "+18.4 pts",
  },
  {
    id: "biggan_acc",
    label: "Unseen BigGAN · Accuracy",
    sub: "4,000 zero-shot GAN images",
    v1: 80.1,
    v2: 95.0,
    delta: "+15.0 pts",
  },
  {
    id: "biggan_prec",
    label: "Unseen BigGAN · Precision",
    sub: "Fewer false alarms on real photos",
    v1: 93.1,
    v2: 97.3,
    delta: "+4.2 pts",
  },
  {
    id: "seen_acc",
    label: "Seen Test · Accuracy",
    sub: "Expanded from 6 → 10 generators",
    v1: 95.0,
    v2: 97.6,
    delta: "+2.6 pts",
  },
];

const DETECTIVES = [
  {
    code: "01",
    name: "ConvNeXt-Tiny (Pixels)",
    weight: V2_FUSION.weights.cnn,
    plain: "Looks at lighting, skin texture, object anatomy, and subtle rendering flaws.",
    tech: "28M-param CNN · AdamW + AMP + JPEG/blur/crop augmentations",
  },
  {
    code: "02",
    name: "2D FFT Spectrum (Math)",
    weight: V2_FUSION.weights.freq,
    plain: "Spots invisible repeating frequency grids left behind by AI image upsamplers.",
    tech: "Hann-windowed native RGB+FFT · 88 features · HistGradientBoosting",
  },
  {
    code: "03",
    name: "MiDaS Depth (3D Shape)",
    weight: V2_FUSION.weights.depth,
    plain: "Checks whether 3D scene depth matches real object edges and camera bokeh.",
    tech: "16 multi-scale/quantile depth stats · HistGradientBoosting",
  },
];

function pct(v: number, digits = 1): string {
  return `${(v * 100).toFixed(digits)}%`;
}

function deltaPct(next: number, prev: number): string {
  const diff = (next - prev) * 100;
  return `${diff >= 0 ? "+" : ""}${diff.toFixed(1)}%`;
}

function deltaNum(next: number, prev: number, digits = 3): string {
  const diff = next - prev;
  return `${diff >= 0 ? "+" : ""}${diff.toFixed(digits)}`;
}

function useRevealOnce<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return { ref, visible };
}

export default function BenchmarksPage() {
  const [split, setSplit] = useState<SplitKey>("unseen_BigGAN");
  const [progMetric, setProgMetric] = useState<ProgMetric>("bigganRecall");
  const [selectedModel, setSelectedModel] = useState<string>("v2_hybrid");

  const gridReveal = useRevealOnce<HTMLElement>();
  const progReveal = useRevealOnce<HTMLElement>();
  const fusionReveal = useRevealOnce<HTMLElement>();
  const evalReveal = useRevealOnce<HTMLElement>();

  const meta = SPLIT_META[split];
  const v2 = V2_METRICS[split];
  const v1 = split === "unseen_flux" ? null : V1_METRICS[split];
  const primaryV2: MetricSet =
    split === "seen_test" ? v2.argus_hybrid : v2.argus_hybrid_tuned;

  const activeProgModel =
    LEGACY_PROGRESSION.find((m) => m.id === selectedModel) ??
    LEGACY_PROGRESSION[LEGACY_PROGRESSION.length - 1];

  const ablationRows: { label: string; sub: string; m: MetricSet; highlight?: boolean }[] = [
    {
      label: "CNN-only (ConvNeXt-Tiny)",
      sub: "Spatial pixels alone",
      m: v2.cnn_only_baseline,
    },
    {
      label: "Frequency-only (v2 FFT)",
      sub: "Hann-windowed RGB+FFT + HistGB",
      m: v2.freq_only,
    },
    {
      label: "Depth-only (v2 MiDaS)",
      sub: "16 depth stats + HistGB",
      m: v2.depth_only,
    },
    {
      label: "Argus v2 Hybrid (@0.50)",
      sub: "Logit-space fusion",
      m: v2.argus_hybrid,
      highlight: split === "seen_test",
    },
    {
      label: `Argus v2 Hybrid (@${V2_FUSION.thresholds.t_decision})`,
      sub: "Validation-tuned threshold",
      m: v2.argus_hybrid_tuned,
      highlight: split !== "seen_test",
    },
  ];

  const [[tn, fp], [fn, tp]] = primaryV2.confusion_matrix;
  const maxWeight = Math.max(
    V2_FUSION.weights.cnn,
    V2_FUSION.weights.freq,
    V2_FUSION.weights.depth
  );

  const progVal = (m: (typeof LEGACY_PROGRESSION)[number]): number | null =>
    progMetric === "bigganAccuracy"
      ? m.bigganAccuracy
      : progMetric === "bigganRecall"
      ? m.bigganRecall
      : m.bigganAuc;

  const progLabel = (m: (typeof LEGACY_PROGRESSION)[number]): string => {
    const val = progVal(m);
    if (val === null) return "N/A";
    return progMetric === "bigganAuc" ? val.toFixed(3) : pct(val);
  };

  return (
    <div id="top" className="min-h-screen bg-[#050506] text-[#f5f5f4]">
      {/* Minimal Header */}
      <header className="fixed top-0 left-0 right-0 z-50 h-[72px] px-6 sm:px-10 flex items-center justify-between bg-[#050506]/70 backdrop-blur-md border-b border-white/[0.06]">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 text-[15px] font-medium tracking-tight text-white"
        >
          <ArgusLogo size={20} />
          <span>Argus</span>
        </Link>
        <nav className="flex items-center gap-6 sm:gap-7 text-[13px] text-[#b4b4b8]">
          <Link href="/#studio" className="hover:text-white transition-colors">
            Check
          </Link>
          <Link href="/benchmarks" className="text-white font-medium">
            Benchmarks
          </Link>
          <Link href="/#proposal" className="hover:text-white transition-colors">
            Team
          </Link>
        </nav>
      </header>

      <main>
        {/* Atmospheric Optical Hero */}
        <section className="relative overflow-hidden pt-[132px] pb-20 border-b border-white/10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/benchmarks-hero.jpg"
            alt="Three stacked precision optical glass prisms"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-70 pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#050506] via-[#050506]/82 to-[#050506]/25 pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#050506] to-transparent pointer-events-none"
          />

          <div className="relative z-10 mx-auto max-w-[1200px] px-6 sm:px-10">
            <div className="max-w-3xl">
              <a
                href="#eval-explorer"
                className="press-target hero-enter inline-flex items-center gap-2 text-[12px] font-mono-num text-[#a1a1a6] hover:text-white transition-colors"
                style={{ ["--enter-delay" as string]: "0ms" }}
              >
                <span>12,802 held-out test images · Dec 26, 2026</span>
                <span aria-hidden="true" className="text-[#6e6e74]">·</span>
                <span className="underline underline-offset-4 decoration-white/25 hover:decoration-white/70">
                  Full breakdown ↓
                </span>
              </a>
              <h1
                className="hero-enter mt-5 text-[clamp(38px,5.6vw,64px)] font-light leading-[1.03] tracking-[-0.03em] text-white"
                style={{ ["--enter-delay" as string]: "50ms" }}
              >
                79% fewer missed fakes on generators it never saw.
              </h1>
              <p
                className="hero-enter mt-5 text-[16px] text-[#c7c7cc] leading-[1.65] max-w-[58ch]"
                style={{ ["--enter-delay" as string]: "100ms" }}
              >
                Simple single-model detectors memorize training generators and fail on new ones. Fusing <span className="text-white">ConvNeXt-Tiny</span>, <span className="text-white">Hann RGB+FFT</span>, and <span className="text-white">MiDaS Depth</span> in logit space delivers a dramatic leap across every unseen metric.
              </p>
            </div>

            {/* Connected Dumbbell Jump Panel (zoomed 60% -> 100% axis, sorted by largest delta) */}
            <div
              className="hero-enter mt-12 rounded-2xl border border-white/15 bg-[#07080b]/82 backdrop-blur-md overflow-hidden"
              style={{ ["--enter-delay" as string]: "150ms" }}
            >
              {/* Panel header + axis legend */}
              <div className="px-6 sm:px-8 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-5 text-[12px] font-mono-num">
                  <span className="inline-flex items-center gap-2 text-[#a1a1a6]">
                    <span className="w-2.5 h-2.5 rounded-full border border-[#8e8e93] bg-[#07080b]" />
                    v1 (Legacy)
                  </span>
                  <span className="inline-flex items-center gap-2 text-white">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.75)]" />
                    v2 (Current)
                  </span>
                </div>
                <span className="text-[11px] font-mono-num text-[#808086]">
                  Axis zoomed 60% → 100% · Sorted by largest jump
                </span>
              </div>

              {/* Rows */}
              <div className="divide-y divide-white/[0.07] px-6 sm:px-8">
                {HERO_DUMBBELL_ROWS.map((row, idx) => {
                  const min = 60;
                  const max = 100;
                  const leftPct = ((row.v1 - min) / (max - min)) * 100;
                  const rightPct = ((row.v2 - min) / (max - min)) * 100;
                  const spanPct = Math.max(0.5, rightPct - leftPct);
                  return (
                    <div
                      key={row.id}
                      className="py-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-center"
                    >
                      <div className="md:col-span-4">
                        <p className="text-[14px] font-medium text-white">{row.label}</p>
                        <p className="text-[12px] text-[#808086] mt-0.5">{row.sub}</p>
                      </div>

                      <div className="md:col-span-6">
                        <div className="relative h-9 flex items-center">
                          {/* Subtle scale track */}
                          <div className="w-full h-px bg-white/12" />

                          {/* Animated luminous connector bar */}
                          <div
                            className="jump-line absolute h-[3px] rounded-full bg-gradient-to-r from-white/30 to-emerald-400 shadow-[0_0_14px_rgba(52,211,153,0.35)]"
                            style={{
                              left: `${leftPct}%`,
                              width: `${spanPct}%`,
                              ["--enter-delay" as string]: `${220 + idx * 70}ms`,
                            }}
                          />

                          {/* v1 Baseline node */}
                          <div
                            className="absolute -translate-x-1/2 flex flex-col items-center"
                            style={{ left: `${leftPct}%` }}
                          >
                            <span className="w-3 h-3 rounded-full border-2 border-[#8e8e93] bg-[#07080b]" />
                            <span className="absolute top-4 text-[11px] font-mono-num text-[#9a9a9e] whitespace-nowrap">
                              {row.v1.toFixed(1)}%
                            </span>
                          </div>

                          {/* v2 Current node */}
                          <div
                            className="absolute -translate-x-1/2 flex flex-col items-center"
                            style={{ left: `${rightPct}%` }}
                          >
                            <span className="w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-[#07080b] shadow-[0_0_14px_rgba(52,211,153,0.85)]" />
                            <span className="absolute -top-5 text-[11px] font-mono-num font-medium text-white whitespace-nowrap">
                              {row.v2.toFixed(1)}%
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="md:col-span-2 flex md:justify-end">
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-[12px] font-mono-num font-medium text-emerald-300">
                          <span>↑</span>
                          <span>{row.delta}</span>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Scale ticks + new FLUX badge */}
              <div className="px-6 sm:px-8 py-4 border-t border-white/10 bg-white/[0.015] flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div className="md:w-[50%] md:ml-[33.333%] flex justify-between text-[11px] font-mono-num text-[#6e6e74]">
                  <span>60%</span>
                  <span>70%</span>
                  <span>80%</span>
                  <span>90%</span>
                  <span>100%</span>
                </div>
                <p className="text-[12px] font-mono-num text-[#b4b4b8] md:text-right shrink-0">
                  + New unseen suite: <span className="text-white">FLUX.1 Schnell 0.974 AUC</span>
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Plain-English Visual: Out of 100 Unseen AI Images */}
        <section
          ref={gridReveal.ref}
          data-visible={gridReveal.visible ? "true" : "false"}
          className="reveal-item mx-auto max-w-[1200px] px-6 sm:px-10 py-20"
        >
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-10">
            <div>
              <p className="text-[12px] font-mono-num text-[#808086] uppercase tracking-[0.06em]">
                At a glance · Plain English
              </p>
              <h2 className="mt-2 text-[28px] sm:text-[36px] font-light tracking-[-0.02em] text-white">
                Out of 100 unseen BigGAN fakes, how many slip through?
              </h2>
            </div>
            <div className="flex items-center gap-5 text-[12px] text-[#9a9a9e] shrink-0">
              <span className="inline-flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-white" />
                Caught
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-400/75" />
                Missed
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {MISSED_GRID_MODELS.map((item) => (
              <div
                key={item.id}
                className={`rounded-xl border p-6 flex flex-col justify-between gap-5 ${
                  item.highlight
                    ? "border-white/40 bg-white/[0.04]"
                    : "border-white/10 bg-[#090a0d]"
                }`}
              >
                <div>
                  <p className="text-[14px] font-medium text-white">{item.title}</p>
                  <p className="text-[12px] text-[#808086] mt-0.5">{item.sub}</p>
                </div>

                {/* 10x10 visual dot matrix */}
                <div
                  className="grid grid-cols-10 gap-1.5"
                  aria-label={`${item.title}: caught ${item.caught} out of 100, missed ${item.missed}`}
                >
                  {Array.from({ length: 100 }).map((_, i) => {
                    const isCaught = i < item.caught;
                    return (
                      <span
                        key={i}
                        className={`aspect-square rounded-full ${
                          isCaught
                            ? item.highlight
                              ? "bg-white"
                              : "bg-white/65"
                            : "bg-rose-400/70"
                        }`}
                      />
                    );
                  })}
                </div>

                <div className="flex items-baseline justify-between gap-2 pt-2 border-t border-white/10">
                  <span
                    className={`text-[24px] font-light font-mono-num ${
                      item.highlight ? "text-emerald-300" : "text-rose-300"
                    }`}
                  >
                    {item.missed} missed
                  </span>
                  <span className="text-[11px] font-mono-num text-[#808086]">
                    {item.caught}% recall
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Legacy vs Modern Model Progression Chart */}
        <section
          ref={progReveal.ref}
          data-visible={progReveal.visible ? "true" : "false"}
          className="reveal-item mx-auto max-w-[1200px] px-6 sm:px-10 py-16 border-t border-white/10"
        >
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-10">
            <div>
              <p className="text-[12px] font-mono-num text-[#808086] uppercase tracking-[0.06em]">
                Compared to Simple CNN & Legacy Systems
              </p>
              <h2 className="mt-2 text-[28px] sm:text-[36px] font-light tracking-[-0.02em] text-white">
                Bigger CNNs alone aren’t enough
              </h2>
            </div>

            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["bigganRecall", "Recall (AI)"],
                  ["bigganAccuracy", "Accuracy"],
                  ["bigganAuc", "ROC-AUC"],
                ] as [ProgMetric, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setProgMetric(key)}
                  aria-pressed={progMetric === key}
                  className={`press-target rounded-full px-3.5 py-1.5 text-[12px] border ${
                    progMetric === key
                      ? "bg-white text-[#050506] border-white font-medium"
                      : "bg-transparent text-[#b4b4b8] border-white/15 hover-brighten hover:text-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {LEGACY_PROGRESSION.map((m) => {
              const val = progVal(m);
              const widthPct = val === null ? 0 : Math.max(4, val * 100);
              const isSelected = selectedModel === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedModel(m.id)}
                  className={`press-target w-full text-left rounded-xl border px-5 py-4 transition-colors ${
                    isSelected
                      ? "border-white/45 bg-white/[0.05]"
                      : m.highlight
                      ? "border-white/25 bg-white/[0.025] hover:border-white/40"
                      : "border-white/10 bg-[#08090c] hover:border-white/25"
                  }`}
                >
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                    <div className="md:col-span-4 flex items-center justify-between md:justify-start gap-3">
                      <span className="text-[11px] font-mono-num text-[#808086] w-20 shrink-0">
                        {m.era}
                      </span>
                      <span className={`text-[14px] ${m.highlight ? "text-white font-medium" : "text-[#d4d4d8]"}`}>
                        {m.label}
                      </span>
                    </div>
                    <div className="md:col-span-6 flex items-center gap-3">
                      <div className="flex-1 h-2.5 bg-white/10 rounded-full overflow-hidden">
                        {val !== null && (
                          <div
                            className={`bar-fill h-full w-full rounded-full ${
                              m.highlight ? "bg-white" : "bg-white/40"
                            }`}
                            style={{ transform: `scaleX(${(widthPct / 100).toFixed(4)})` }}
                          />
                        )}
                      </div>
                    </div>
                    <div className="md:col-span-2 md:text-right">
                      <span
                        className={`text-[16px] font-mono-num ${
                          m.highlight ? "text-white font-medium" : "text-[#b4b4b8]"
                        }`}
                      >
                        {progLabel(m)}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div
            key={activeProgModel.id}
            className="panel-enter mt-6 pt-5 border-t border-white/10 flex flex-col sm:flex-row sm:items-baseline gap-3 justify-between"
          >
            <p className="text-[14px] text-[#d4d4d8] max-w-[70ch] leading-[1.6]">
              <span className="text-white font-medium">{activeProgModel.label}:</span>{" "}
              {activeProgModel.note}
            </p>
            {activeProgModel.seenAccuracy !== null && (
              <span className="text-[12px] font-mono-num text-[#808086] shrink-0">
                Seen acc: {pct(activeProgModel.seenAccuracy)}
              </span>
            )}
          </div>
        </section>

        {/* Atmospheric Visual Band: How the 3 Detectives Share the Vote */}
        <section
          ref={fusionReveal.ref}
          data-visible={fusionReveal.visible ? "true" : "false"}
          className="reveal-item relative overflow-hidden border-t border-b border-white/10 my-8"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/benchmarks-wave.jpg"
            alt="Concentric optical diffraction interference ripples"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-50 pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-[#050506]/85 via-[#050506]/65 to-[#050506]/88 pointer-events-none"
          />

          <div className="relative z-10 mx-auto max-w-[1200px] px-6 sm:px-10 py-24">
            <div className="max-w-2xl mb-12">
              <p className="text-[12px] font-mono-num text-[#b4b4b8] uppercase tracking-[0.08em]">
                Logit-Space Fusion · Validation AUC 0.9963
              </p>
              <h2 className="mt-2 text-[28px] sm:text-[38px] font-light tracking-[-0.02em] text-white">
                Three detectives sharing real voting power
              </h2>
              <p className="mt-3 text-[15px] text-[#b4b4b8] leading-[1.65]">
                In v1, raw probability fusion barely moved the needle and even lowered seen AUC. In v2, combining log-odds lets Frequency and Depth rescue the CNN whenever a brand-new generator appears.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {DETECTIVES.map((d) => {
                const sharePct = (d.weight / maxWeight) * 100;
                return (
                  <div
                    key={d.code}
                    className="rounded-xl border border-white/15 bg-[#08090c]/80 backdrop-blur-sm p-6 flex flex-col justify-between gap-5"
                  >
                    <div>
                      <div className="flex items-baseline justify-between">
                        <span className="text-[11px] font-mono-num text-[#808086]">
                          Branch {d.code}
                        </span>
                        <span className="text-[20px] font-light font-mono-num text-white">
                          w = {d.weight.toFixed(3)}
                        </span>
                      </div>
                      <h3 className="mt-2 text-[18px] font-medium text-white">{d.name}</h3>
                      <p className="mt-2 text-[14px] text-[#b4b4b8] leading-[1.6]">{d.plain}</p>
                    </div>
                    <div className="space-y-2.5">
                      <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                        <div
                          className="bar-fill h-full w-full bg-white rounded-full"
                          style={{ transform: `scaleX(${(sharePct / 100).toFixed(4)})` }}
                        />
                      </div>
                      <p className="text-[11px] font-mono-num text-[#808086]">{d.tech}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Interactive Evaluation Split Switcher */}
        <section
          id="eval-explorer"
          ref={evalReveal.ref}
          data-visible={evalReveal.visible ? "true" : "false"}
          className="reveal-item mx-auto max-w-[1200px] px-6 sm:px-10 py-16 scroll-mt-20"
        >
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-10">
            <div>
              <p className="text-[12px] font-mono-num text-[#808086] uppercase tracking-[0.06em]">
                Interactive Eval Explorer
              </p>
              <h2 className="mt-2 text-[28px] sm:text-[36px] font-light tracking-[-0.02em] text-white">
                Branch ablation & v1 vs v2 metrics
              </h2>
            </div>

            <div className="flex flex-wrap gap-2">
              {(Object.keys(SPLIT_META) as SplitKey[]).map((key) => {
                const active = split === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSplit(key)}
                    aria-pressed={active}
                    className={`press-target rounded-full px-4 py-2 text-[13px] border ${
                      active
                        ? "bg-white text-[#050506] border-white font-medium"
                        : "bg-transparent text-[#b4b4b8] border-white/15 hover-brighten hover:text-white"
                    }`}
                  >
                    {SPLIT_META[key].label}
                  </button>
                );
              })}
            </div>
          </div>

          <div key={split} className="panel-enter space-y-12">
            {/* Plain-English + Technical header */}
            <div className="rounded-xl border border-white/10 bg-[#090a0d] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <p className="text-[15px] text-white leading-[1.55]">{meta.plain}</p>
                <p className="mt-1 text-[13px] text-[#8e8e93] leading-[1.55]">{meta.subtitle}</p>
              </div>
              <span className="text-[12px] font-mono-num text-[#808086] shrink-0">
                {meta.badge}
              </span>
            </div>

            {/* KPI Comparison Row */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-6">
              <div>
                <p className="text-[12px] font-mono-num text-[#808086]">Accuracy</p>
                <p className="mt-1.5 text-[28px] font-light font-mono-num text-white">
                  {pct(primaryV2.accuracy)}
                </p>
                {v1 && (
                  <p className="mt-1 text-[12px] font-mono-num text-emerald-300">
                    {deltaPct(primaryV2.accuracy, v1.argus_hybrid.accuracy)} vs v1
                  </p>
                )}
              </div>
              <div>
                <p className="text-[12px] font-mono-num text-[#808086]">Recall (AI)</p>
                <p className="mt-1.5 text-[28px] font-light font-mono-num text-white">
                  {pct(primaryV2.recall)}
                </p>
                {v1 && (
                  <p className="mt-1 text-[12px] font-mono-num text-emerald-300">
                    {deltaPct(primaryV2.recall, v1.argus_hybrid.recall)} vs v1
                  </p>
                )}
              </div>
              <div>
                <p className="text-[12px] font-mono-num text-[#808086]">Precision</p>
                <p className="mt-1.5 text-[28px] font-light font-mono-num text-white">
                  {pct(primaryV2.precision)}
                </p>
                {v1 && (
                  <p className="mt-1 text-[12px] font-mono-num text-emerald-300">
                    {deltaPct(primaryV2.precision, v1.argus_hybrid.precision)} vs v1
                  </p>
                )}
              </div>
              <div>
                <p className="text-[12px] font-mono-num text-[#808086]">ROC-AUC</p>
                <p className="mt-1.5 text-[28px] font-light font-mono-num text-white">
                  {primaryV2.roc_auc.toFixed(4)}
                </p>
                {v1 && (
                  <p className="mt-1 text-[12px] font-mono-num text-emerald-300">
                    {deltaNum(primaryV2.roc_auc, v1.argus_hybrid.roc_auc, 4)} vs v1
                  </p>
                )}
              </div>
              <div>
                <p className="text-[12px] font-mono-num text-[#808086]">ECE (Calib.)</p>
                <p className="mt-1.5 text-[28px] font-light font-mono-num text-white">
                  {primaryV2.ece?.toFixed(4) ?? "—"}
                </p>
                <p className="mt-1 text-[12px] font-mono-num text-[#808086]">
                  Brier {primaryV2.brier_score?.toFixed(4) ?? "—"}
                </p>
              </div>
            </div>

            {/* Branch Ablation Bars */}
            <div className="space-y-4">
              <div className="flex items-baseline justify-between">
                <h3 className="text-[16px] font-medium text-white">
                  Branch ablation on {meta.label}
                </h3>
                <p className="text-[12px] font-mono-num text-[#808086]">
                  Bar = Accuracy · Right = Recall & AUC
                </p>
              </div>

              <div className="divide-y divide-white/10 border-t border-b border-white/10">
                {ablationRows.map((row) => (
                  <div
                    key={row.label}
                    className={`py-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center ${
                      row.highlight ? "bg-white/[0.03] px-3 -mx-3 rounded-lg" : ""
                    }`}
                  >
                    <div className="md:col-span-4">
                      <p className={`text-[14px] ${row.highlight ? "text-white font-medium" : "text-[#d4d4d8]"}`}>
                        {row.label}
                      </p>
                      <p className="text-[12px] text-[#808086]">{row.sub}</p>
                    </div>
                    <div className="md:col-span-5 flex items-center gap-3">
                      <div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden">
                        <div
                          className={`bar-fill h-full w-full rounded-full ${
                            row.highlight ? "bg-white" : "bg-white/45"
                          }`}
                          style={{ transform: `scaleX(${row.m.accuracy.toFixed(4)})` }}
                        />
                      </div>
                      <span className="text-[13px] font-mono-num text-white w-14 text-right">
                        {pct(row.m.accuracy)}
                      </span>
                    </div>
                    <div className="md:col-span-3 flex md:justify-end gap-4 text-[12px] font-mono-num text-[#a1a1a6]">
                      <span>Rec {pct(row.m.recall)}</span>
                      <span className={row.highlight ? "text-white" : ""}>
                        AUC {row.m.roc_auc.toFixed(3)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Confusion Matrix + Statistical CI */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
              <div className="md:col-span-6 space-y-3">
                <p className="text-[13px] font-medium text-white">
                  Confusion matrix ({meta.label} · @{primaryV2.threshold})
                </p>
                <div className="grid grid-cols-2 gap-px bg-white/10 border border-white/10 rounded-lg overflow-hidden text-center">
                  <div className="bg-[#090a0d] p-5">
                    <p className="text-[11px] font-mono-num text-[#808086]">True Real</p>
                    <p className="mt-1 text-[26px] font-light font-mono-num text-white">
                      {tn.toLocaleString()}
                    </p>
                  </div>
                  <div className="bg-[#090a0d] p-5">
                    <p className="text-[11px] font-mono-num text-[#808086]">False AI (FP)</p>
                    <p className="mt-1 text-[26px] font-light font-mono-num text-[#b4b4b8]">
                      {fp.toLocaleString()}
                    </p>
                  </div>
                  <div className="bg-[#090a0d] p-5">
                    <p className="text-[11px] font-mono-num text-[#808086]">Missed AI (FN)</p>
                    <p className="mt-1 text-[26px] font-light font-mono-num text-rose-300/90">
                      {fn.toLocaleString()}
                    </p>
                  </div>
                  <div className="bg-[#090a0d] p-5">
                    <p className="text-[11px] font-mono-num text-[#808086]">Caught AI (TP)</p>
                    <p className="mt-1 text-[26px] font-light font-mono-num text-emerald-300/90">
                      {tp.toLocaleString()}
                    </p>
                  </div>
                </div>
              </div>

              <div className="md:col-span-6 space-y-3">
                <p className="text-[13px] font-medium text-white">
                  Reliability & 95% bootstrap confidence intervals
                </p>
                <div className="divide-y divide-white/10 border-t border-b border-white/10 text-[13px]">
                  <div className="py-3 flex justify-between">
                    <span className="text-[#9a9a9e]">ROC-AUC (95% CI)</span>
                    <span className="font-mono-num text-white">
                      {primaryV2.roc_auc_95ci
                        ? `[${primaryV2.roc_auc_95ci[0].toFixed(4)}, ${primaryV2.roc_auc_95ci[1].toFixed(4)}]`
                        : "—"}
                    </span>
                  </div>
                  <div className="py-3 flex justify-between">
                    <span className="text-[#9a9a9e]">Recall (95% CI)</span>
                    <span className="font-mono-num text-white">
                      {primaryV2.recall_95ci
                        ? `[${pct(primaryV2.recall_95ci[0])}, ${pct(primaryV2.recall_95ci[1])}]`
                        : "—"}
                    </span>
                  </div>
                  <div className="py-3 flex justify-between">
                    <span className="text-[#9a9a9e]">Recall @ 5% FPR</span>
                    <span className="font-mono-num text-white">
                      {primaryV2.recall_at_5pct_fpr !== undefined
                        ? pct(primaryV2.recall_at_5pct_fpr)
                        : "—"}
                    </span>
                  </div>
                  <div className="py-3 flex justify-between">
                    <span className="text-[#9a9a9e]">PR-AUC</span>
                    <span className="font-mono-num text-white">
                      {primaryV2.pr_auc?.toFixed(4) ?? "—"}
                    </span>
                  </div>
                  {v1 && split === "unseen_BigGAN" && (
                    <div className="py-3 flex justify-between">
                      <span className="text-[#9a9a9e]">Missed AI fakes (v1 → v2)</span>
                      <span className="font-mono-num text-emerald-300">
                        {v1.argus_hybrid.confusion_matrix[1][0]} → {fn} (−79%)
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Per-Generator Breakdown Table */}
        <section className="mx-auto max-w-[1200px] px-6 sm:px-10 py-16 border-t border-white/10">
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2 mb-8">
            <div>
              <p className="text-[12px] font-mono-num text-[#808086] uppercase tracking-[0.06em]">
                Per-Generator Ceiling
              </p>
              <h2 className="mt-2 text-[28px] sm:text-[36px] font-light tracking-[-0.02em] text-white">
                All 10 seen generators (Argus v2)
              </h2>
            </div>
            <p className="text-[12px] font-mono-num text-[#808086]">
              Sorted by hybrid accuracy
            </p>
          </div>

          <div className="overflow-x-auto border-t border-b border-white/10">
            <table className="w-full text-left border-collapse text-[14px]">
              <thead>
                <tr className="border-b border-white/10 text-[12px] font-mono-num text-[#808086]">
                  <th className="py-3.5 pr-4 font-normal">Generator</th>
                  <th className="py-3.5 px-4 font-normal">Family</th>
                  <th className="py-3.5 px-4 font-normal text-right">n</th>
                  <th className="py-3.5 px-4 font-normal text-right">CNN Acc</th>
                  <th className="py-3.5 px-4 font-normal text-right text-white">Hybrid Acc</th>
                  <th className="py-3.5 px-4 font-normal text-right">Recall</th>
                  <th className="py-3.5 px-4 font-normal text-right">ROC-AUC</th>
                  <th className="py-3.5 pl-4 font-normal text-right">FP / FN</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.07]">
                {V2_PER_GENERATOR.map((g) => (
                  <tr key={g.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-3.5 pr-4 text-white font-medium whitespace-nowrap">
                      {g.label}
                    </td>
                    <td className="py-3.5 px-4 text-[#808086] whitespace-nowrap">
                      {g.family}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num text-[#808086]">
                      {g.numSamples}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num text-[#9a9a9e]">
                      {pct(g.cnnOnly.accuracy)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num text-white font-medium">
                      {pct(g.hybrid.accuracy)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num text-[#d4d4d8]">
                      {pct(g.hybrid.recall)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num text-[#d4d4d8]">
                      {g.hybrid.roc_auc.toFixed(4)}
                    </td>
                    <td className="py-3.5 pl-4 text-right font-mono-num text-[#808086]">
                      {g.hybrid.fp} / {g.hybrid.fn}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* What Changed: v1 vs v2 Architecture Table */}
        <section className="mx-auto max-w-[1200px] px-6 sm:px-10 py-16 border-t border-white/10">
          <div className="mb-8">
            <p className="text-[12px] font-mono-num text-[#808086] uppercase tracking-[0.06em]">
              Technical Changelog
            </p>
            <h2 className="mt-2 text-[28px] sm:text-[36px] font-light tracking-[-0.02em] text-white">
              What changed from v1 to v2
            </h2>
          </div>

          <div className="overflow-x-auto border-t border-b border-white/10">
            <table className="w-full text-left border-collapse text-[14px]">
              <thead>
                <tr className="border-b border-white/10 text-[12px] font-mono-num text-[#808086]">
                  <th className="py-4 pr-6 font-normal">Component</th>
                  <th className="py-4 px-6 font-normal">Argus v1</th>
                  <th className="py-4 pl-6 font-normal text-white">Argus v2</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.07]">
                {MODEL_VERSION_COMPARISON.map((row) => (
                  <tr key={row.feature} className="align-top">
                    <td className="py-4 pr-6 text-[#d4d4d8] font-medium whitespace-nowrap">
                      {row.feature}
                    </td>
                    <td className="py-4 px-6 text-[#808086]">{row.v1}</td>
                    <td className="py-4 pl-6 text-white">{row.v2}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="mx-auto max-w-[1200px] px-6 sm:px-10 pt-8 pb-24">
          <div className="rounded-2xl border border-white/12 bg-[#0b0c10] p-8 sm:p-12 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
            <div>
              <h3 className="text-[24px] font-light text-white tracking-[-0.02em]">
                Try Argus on an image
              </h3>
              <p className="mt-1.5 text-[14px] text-[#9a9a9e]">
                Inspect Grad-CAM heatmaps, Hann-windowed 2D FFT spectra, MiDaS depth, and EXIF metadata live.
              </p>
            </div>
            <Link
              href="/#studio"
              className="press-target inline-flex items-center justify-center rounded-full bg-white text-[#050506] px-7 py-3 text-[14px] font-medium hover:bg-white/85 shrink-0"
            >
              Check an image →
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
