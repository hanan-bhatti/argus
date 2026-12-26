"use client";

import React, { useEffect, useRef, useState } from "react";

interface ScalePoint {
  id: string;
  label: string;
  shortLabel: string;
  value: number;
  note: string;
}

const SCALE_POINTS: ScalePoint[] = [
  {
    id: "human",
    label: "Human accuracy",
    shortLabel: "Human",
    value: 61.3,
    note: "Reported in the GenImage benchmark paper (Zhu et al., 2023). Most people guess right just over 6 times in 10 on modern synthetic photos.",
  },
  {
    id: "cnn",
    label: "Argus v1 hybrid on BigGAN",
    shortLabel: "v1 (unseen)",
    value: 80.1,
    note: "Argus v1 (EfficientNet-B0 + linear branches + prob-space fusion) tested on 4,000 BigGAN images held out from training. Recall was 65.0%.",
  },
  {
    id: "hybrid",
    label: "Argus v2 hybrid on BigGAN",
    shortLabel: "v2 (unseen)",
    value: 95.0,
    note: "Same 4,000 unseen BigGAN images with Argus v2 (ConvNeXt-Tiny + v2 Hann RGB+FFT + MiDaS HistGB + logit-space fusion): +15.0% accuracy and +27.7% recall over v1.",
  },
  {
    id: "seen",
    label: "Argus v2 on 10 seen generators",
    shortLabel: "v2 (seen)",
    value: 97.6,
    note: "Test accuracy (0.9970 ROC-AUC) across 10 training generators: SD 1.4, SD 1.5, Midjourney, ADM, GLIDE, Wukong, VQDM, SDXL, Kandinsky 2.2, and PixArt-Σ.",
  },
];

type NodeId = "input" | "exif" | "cnn" | "fft" | "depth" | "fusion" | "output";

interface PipelineNode {
  id: NodeId;
  code: string;
  title: string;
  subtitle: string;
  detail: string;
  formula?: string;
  caveat: string;
}

const PIPELINE_NODES: Record<NodeId, PipelineNode> = {
  input: {
    id: "input",
    code: "01",
    title: "Raw Upload",
    subtitle: "File signature check",
    detail:
      "The file is checked by magic bytes in the browser and again on the server. SVGs and non-image payloads are rejected before decoding.",
    caveat: "Supports JPEG, PNG, WebP, GIF, BMP, and TIFF up to 15 MB.",
  },
  exif: {
    id: "exif",
    code: "02",
    title: "EXIF Metadata",
    subtitle: "Read before resize",
    detail:
      "Reads camera make, model, software tags, and known generator keywords directly from the original bytes before any image resizing strips them.",
    caveat:
      "Social apps, WhatsApp, and screenshots usually delete EXIF, so missing tags never count as proof a photo is real.",
  },
  cnn: {
    id: "cnn",
    code: "03A",
    title: "ConvNeXt-Tiny",
    subtitle: "Spatial pixels",
    detail:
      "Fine-tuned with AdamW, cosine LR, label smoothing, AMP (fp16), and real-world JPEG/blur/crop augmentations across 10 generators.",
    formula: "L = -[ y log(p) + (1 - y) log(1 - p) ]",
    caveat: "Strong on seen generators, weaker alone when a brand-new generator shifts texture statistics (24.2% recall on unseen BigGAN without the other branches).",
  },
  fft: {
    id: "fft",
    code: "03B",
    title: "2D FFT Spectrum",
    subtitle: "Hann RGB + HistGB",
    detail:
      "Extracts a Hann-windowed 2D FFT from a native-resolution center patch with radial mean/std, high-frequency peak stats, and RGB color residuals scored by HistGradientBoosting.",
    formula: "S(u, v) = log(1 + |F(w · I)|)",
    caveat: "Heavy re-compression or aggressive resizing softens high-frequency cues.",
  },
  depth: {
    id: "depth",
    code: "03C",
    title: "MiDaS Depth",
    subtitle: "16 stats + HistGB",
    detail:
      "Estimates a monocular depth map and extracts 16 multi-scale edge agreement, quantile, center-vs-border contrast, and gradient ratio features scored by HistGradientBoosting.",
    formula: "edge_agreement = corr(|∇I|, |∇D|)",
    caveat: "Flat documents, screenshots, and graphics lack natural 3D depth, so the branch reads them less reliably.",
  },
  fusion: {
    id: "fusion",
    code: "04",
    title: "Logit-Space Fusion",
    subtitle: "Log-odds weights",
    detail:
      "A logistic regression model fitted on branch log-odds (logits) combines CNN (0.982), FFT (0.902), and Depth (0.697) into one calibrated probability (0.9963 val ROC-AUC).",
    formula: "p = σ( w₀ + w₁·logit(s_cnn) + w₂·logit(s_freq) + w₃·logit(s_depth) )",
    caveat: "Values between the lower and upper validation thresholds are reported as inconclusive instead of forcing a guess.",
  },
  output: {
    id: "output",
    code: "05",
    title: "Verdict & Grad-CAM",
    subtitle: "Visual report",
    detail:
      "Weights the last EfficientNet-B0 feature maps by the class-score gradient to highlight which regions pushed the CNN score up or down, alongside each branch score.",
    formula: "L_Grad-CAM = ReLU( Σ_k α_k · A_k )",
    caveat: "Probability estimate, not cryptographic proof of authenticity.",
  },
};

const RESEARCH_TIMELINE = [
  {
    id: "wang2020",
    year: "2020",
    name: "Wang et al.",
    method: "ProGAN CNN + augmentation",
    dataset: "11 CNN generators",
    gap: "Covers CNN generators only. Diffusion models are absent.",
  },
  {
    id: "frank2020",
    year: "2020",
    name: "Frank et al.",
    method: "DCT frequency classifier",
    dataset: "Multiple GANs",
    gap: "Robust to blur and crop, but limited to GAN artifacts.",
  },
  {
    id: "ojha2023",
    year: "2023",
    name: "Ojha et al.",
    method: "Frozen CLIP linear probe",
    dataset: "Diffusion + autoregressive",
    gap: "+25.9% unseen accuracy, but requires an internet-scale encoder.",
  },
  {
    id: "genimage2023",
    year: "2023",
    name: "GenImage",
    method: "Benchmark suite",
    dataset: "1M+ image pairs, 8 generators",
    gap: "Defines the cross-generator test. Real images come from ImageNet only.",
  },
  {
    id: "cifake2024",
    year: "2024",
    name: "Bird & Lotfi",
    method: "CNN + Grad-CAM",
    dataset: "CIFAKE (32 x 32)",
    gap: "Shows background attention via Grad-CAM, but on tiny single-generator images.",
  },
  {
    id: "aide2025",
    year: "2025",
    name: "AIDE",
    method: "DCT/SRM patches + CLIP",
    dataset: "GenImage & Chameleon",
    gap: "Strong hybrid baseline, yet no depth or EXIF branch and no per-module report.",
  },
  {
    id: "argus2026",
    year: "2026",
    name: "Argus v2",
    method: "ConvNeXt-Tiny + v2 FFT + MiDaS + Logit Fusion",
    dataset: "56k images (10 seen + unseen BigGAN & FLUX)",
    gap: "95.0% accuracy & 92.7% recall on unseen BigGAN (+27.7% vs v1), 0.974 AUC on unseen FLUX, and 0.997 AUC on seen test.",
  },
];

const DEMO_WEIGHTS = { w0: -3.2, w1: 3.1, w2: 1.9, w3: 1.5 };
const DEMO_T_LOW = 0.35;
const DEMO_T_HIGH = 0.65;

function sigmoid(z: number) {
  return 1 / (1 + Math.exp(-z));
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
      { threshold: 0.15 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return { ref, visible };
}

export default function ProposalShowcase() {
  const [activeScale, setActiveScale] = useState<string>("hybrid");
  const [activeNode, setActiveNode] = useState<NodeId>("fusion");
  const [activePaper, setActivePaper] = useState<string>("argus2026");

  // Fusion sandbox state
  const [cnnScore, setCnnScore] = useState(0.72);
  const [freqScore, setFreqScore] = useState(0.61);
  const [depthScore, setDepthScore] = useState(0.48);

  const scaleReveal = useRevealOnce<HTMLDivElement>();
  const deltaReveal = useRevealOnce<HTMLDivElement>();

  const selectedScale =
    SCALE_POINTS.find((p) => p.id === activeScale) ?? SCALE_POINTS[2];
  const selectedNode = PIPELINE_NODES[activeNode];
  const selectedPaper =
    RESEARCH_TIMELINE.find((p) => p.id === activePaper) ??
    RESEARCH_TIMELINE[RESEARCH_TIMELINE.length - 1];

  const logitZ =
    DEMO_WEIGHTS.w0 +
    DEMO_WEIGHTS.w1 * cnnScore +
    DEMO_WEIGHTS.w2 * freqScore +
    DEMO_WEIGHTS.w3 * depthScore;
  const prob = sigmoid(logitZ);
  const verdict =
    prob >= DEMO_T_HIGH
      ? "Likely AI-generated"
      : prob <= DEMO_T_LOW
      ? "Likely real photo"
      : "Inconclusive";

  // Mini sigmoid geometry
  const sW = 360;
  const sH = 148;
  const padL = 32;
  const padR = 14;
  const padT = 14;
  const padB = 26;
  const innerW = sW - padL - padR;
  const innerH = sH - padT - padB;
  const zMin = -5;
  const zMax = 5;
  const xOf = (z: number) =>
    padL + ((Math.max(zMin, Math.min(zMax, z)) - zMin) / (zMax - zMin)) * innerW;
  const yOf = (p: number) => padT + (1 - Math.max(0, Math.min(1, p))) * innerH;

  const curvePoints: string[] = [];
  for (let i = 0; i <= 80; i++) {
    const z = zMin + (i / 80) * (zMax - zMin);
    curvePoints.push(`${xOf(z).toFixed(1)},${yOf(sigmoid(z)).toFixed(1)}`);
  }

  const branchSelected =
    activeNode === "cnn" || activeNode === "fft" || activeNode === "depth";
  const pipeActive = (edge: string) => {
    if (activeNode === "input") return edge === "in-exif" || edge === "in-branches";
    if (activeNode === "exif") return edge === "in-exif";
    if (activeNode === "cnn") return edge === "in-branches" || edge === "b-cnn" || edge === "cnn-f";
    if (activeNode === "fft") return edge === "in-branches" || edge === "b-fft" || edge === "fft-f";
    if (activeNode === "depth") return edge === "in-branches" || edge === "b-depth" || edge === "depth-f";
    if (activeNode === "fusion") return edge === "cnn-f" || edge === "fft-f" || edge === "depth-f" || edge === "f-out";
    if (activeNode === "output") return edge === "f-out";
    return false;
  };

  return (
    <div className="space-y-24">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8">
        <div className="max-w-3xl">
          <p className="text-[13px] text-[#9a9a9e] mb-3">Project proposal</p>
          <h2 className="text-[clamp(34px,5vw,56px)] font-light leading-[1.06] tracking-[-0.03em] text-white">
            Can a hybrid model catch generators it has never seen?
          </h2>
          <p className="mt-5 text-[15px] text-[#b4b4b8] leading-[1.65] max-w-[60ch]">
            A single detector learns the quirks of the generators it trained on and loses accuracy when a new one shows up. Argus splits the check into four independent signals, fuses the three model scores with logistic regression, and shows the heatmap behind the result.
          </p>
        </div>
        <a
          href="https://github.com/hanan-bhatti/argus"
          target="_blank"
          rel="noreferrer"
          className="press-target inline-flex items-center gap-2.5 rounded-full border border-white/25 bg-white/[0.03] px-6 py-2.5 text-[14px] text-white hover:bg-white hover:text-[#050506] shrink-0 w-fit"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
          </svg>
          <span>GitHub repository</span>
        </a>
      </div>

      {/* 1. Human vs Machine Accuracy Scale */}
      <div
        ref={scaleReveal.ref}
        data-visible={scaleReveal.visible ? "true" : "false"}
        className="reveal-item border-t border-white/10 pt-10"
      >
        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2 mb-8">
          <p className="text-[13px] text-[#9a9a9e]">Accuracy scale · 50% (random guess) to 100%</p>
          <p className="text-[12px] font-mono-num text-[#808086]">Select a marker to read why</p>
        </div>

        {/* Hairline axis with clickable pins */}
        <div className="relative pt-14 pb-8">
          <div className="h-px w-full bg-white/15 relative">
            {/* Highlight span between v1 and v2 Argus unseen */}
            <div
              className="absolute top-0 h-[2px] -mt-[0.5px] bg-white/60"
              style={{
                left: `${((80.1 - 50) / 50) * 100}%`,
                width: `${((95.0 - 80.1) / 50) * 100}%`,
              }}
            />
          </div>

          {/* Ticks */}
          <div className="flex justify-between text-[11px] font-mono-num text-[#808086] mt-3">
            <span>50%</span>
            <span>60%</span>
            <span>70%</span>
            <span>80%</span>
            <span>90%</span>
            <span>100%</span>
          </div>

          {/* Interactive markers */}
          {SCALE_POINTS.map((point) => {
            const leftPct = ((point.value - 50) / 50) * 100;
            const isSelected = point.id === activeScale;
            return (
              <button
                key={point.id}
                type="button"
                onClick={() => setActiveScale(point.id)}
                className="press-target group absolute top-0 -translate-x-1/2 flex flex-col items-center focus:outline-none"
                style={{ left: `${leftPct}%` }}
                aria-pressed={isSelected}
              >
                <span
                  className={`text-[12px] sm:text-[13px] font-mono-num whitespace-nowrap transition-colors duration-150 ${
                    isSelected ? "text-white" : "text-[#9a9a9e] group-hover:text-white"
                  }`}
                >
                  {point.value.toFixed(1)}%
                </span>
                <span
                  className={`w-px h-5 mt-1.5 transition-colors duration-150 ${
                    isSelected ? "bg-white" : "bg-white/25 group-hover:bg-white/60"
                  }`}
                />
                <span
                  className={`w-2.5 h-2.5 rounded-full border transition-transform duration-150 ${
                    isSelected
                      ? "bg-white border-white scale-125"
                      : "bg-[#050506] border-white/50 group-hover:border-white"
                  }`}
                />
              </button>
            );
          })}
        </div>

        {/* Selector pills for small screens & clear reading */}
        <div className="flex flex-wrap gap-2 mt-2">
          {SCALE_POINTS.map((point) => {
            const isSelected = point.id === activeScale;
            return (
              <button
                key={point.id}
                type="button"
                onClick={() => setActiveScale(point.id)}
                aria-pressed={isSelected}
                className={`press-target rounded-full px-3.5 py-1.5 text-[12px] border ${
                  isSelected
                    ? "bg-white text-[#050506] border-white font-medium"
                    : "bg-transparent text-[#b4b4b8] border-white/15 hover-brighten hover:text-white"
                }`}
              >
                {point.shortLabel}
              </button>
            );
          })}
        </div>

        <div
          key={selectedScale.id}
          className="panel-enter mt-6 pt-5 border-t border-white/10 grid grid-cols-1 md:grid-cols-12 gap-4 items-baseline"
        >
          <div className="md:col-span-4">
            <p className="text-[28px] font-light font-mono-num text-white leading-none">
              {selectedScale.value.toFixed(1)}%
            </p>
            <p className="text-[13px] text-[#b4b4b8] mt-1.5">{selectedScale.label}</p>
          </div>
          <p className="md:col-span-8 text-[15px] text-[#d4d4d8] leading-[1.6]">
            {selectedScale.note}
          </p>
        </div>
      </div>

      {/* 2. Interactive Parallel Pipeline Diagram */}
      <div className="border-t border-white/10 pt-10 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2">
          <div>
            <p className="text-[13px] text-[#9a9a9e]">Architecture · Figure 4.1</p>
            <h3 className="text-[24px] sm:text-[30px] font-light tracking-[-0.02em] text-white mt-1">
              Four checks, one decision path
            </h3>
          </div>
          <p className="text-[12px] font-mono-num text-[#808086]">Click any node to inspect</p>
        </div>

        {/* Visual Flow Grid with crisp SVG connectors */}
        <div className="relative">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-0 items-center">
            {/* Upload */}
            <div className="lg:col-span-2">
              <PipelineButton
                node={PIPELINE_NODES.input}
                active={activeNode === "input"}
                onClick={() => setActiveNode("input")}
              />
            </div>

            {/* Connector col 1 */}
            <div className="hidden lg:flex lg:col-span-1 items-center justify-center">
              <svg viewBox="0 0 60 220" className="w-full h-[220px]" aria-hidden="true">
                <path
                  d="M0 110 C30 110, 30 30, 60 30"
                  fill="none"
                  stroke={pipeActive("in-exif") ? "#ffffff" : "rgba(255,255,255,0.16)"}
                  strokeWidth={pipeActive("in-exif") ? 1.5 : 1}
                  style={{ transition: "stroke 200ms ease, stroke-width 200ms ease" }}
                />
                <path
                  d="M0 110 C30 110, 30 85, 60 85"
                  fill="none"
                  stroke={pipeActive("in-branches") && (!branchSelected || activeNode === "cnn") ? "#ffffff" : "rgba(255,255,255,0.16)"}
                  strokeWidth={pipeActive("in-branches") && (!branchSelected || activeNode === "cnn") ? 1.5 : 1}
                  style={{ transition: "stroke 200ms ease" }}
                />
                <path
                  d="M0 110 C30 110, 30 135, 60 135"
                  fill="none"
                  stroke={pipeActive("in-branches") && (!branchSelected || activeNode === "fft") ? "#ffffff" : "rgba(255,255,255,0.16)"}
                  strokeWidth={pipeActive("in-branches") && (!branchSelected || activeNode === "fft") ? 1.5 : 1}
                  style={{ transition: "stroke 200ms ease" }}
                />
                <path
                  d="M0 110 C30 110, 30 190, 60 190"
                  fill="none"
                  stroke={pipeActive("in-branches") && (!branchSelected || activeNode === "depth") ? "#ffffff" : "rgba(255,255,255,0.16)"}
                  strokeWidth={pipeActive("in-branches") && (!branchSelected || activeNode === "depth") ? 1.5 : 1}
                  style={{ transition: "stroke 200ms ease" }}
                />
              </svg>
            </div>

            {/* Parallel Checks */}
            <div className="lg:col-span-3 flex flex-col gap-3">
              <PipelineButton
                node={PIPELINE_NODES.exif}
                active={activeNode === "exif"}
                onClick={() => setActiveNode("exif")}
                compact
              />
              <PipelineButton
                node={PIPELINE_NODES.cnn}
                active={activeNode === "cnn"}
                onClick={() => setActiveNode("cnn")}
                compact
              />
              <PipelineButton
                node={PIPELINE_NODES.fft}
                active={activeNode === "fft"}
                onClick={() => setActiveNode("fft")}
                compact
              />
              <PipelineButton
                node={PIPELINE_NODES.depth}
                active={activeNode === "depth"}
                onClick={() => setActiveNode("depth")}
                compact
              />
            </div>

            {/* Connector col 2 */}
            <div className="hidden lg:flex lg:col-span-1 items-center justify-center">
              <svg viewBox="0 0 60 220" className="w-full h-[220px]" aria-hidden="true">
                {/* EXIF bypasses fusion straight to report as dashed */}
                <path
                  d="M0 30 L60 30"
                  fill="none"
                  stroke={activeNode === "exif" ? "#ffffff" : "rgba(255,255,255,0.16)"}
                  strokeWidth="1"
                  strokeDasharray="3 4"
                  style={{ transition: "stroke 200ms ease" }}
                />
                <path
                  d="M0 85 C30 85, 30 135, 60 135"
                  fill="none"
                  stroke={pipeActive("cnn-f") ? "#ffffff" : "rgba(255,255,255,0.16)"}
                  strokeWidth={pipeActive("cnn-f") ? 1.5 : 1}
                  style={{ transition: "stroke 200ms ease" }}
                />
                <path
                  d="M0 135 L60 135"
                  fill="none"
                  stroke={pipeActive("fft-f") ? "#ffffff" : "rgba(255,255,255,0.16)"}
                  strokeWidth={pipeActive("fft-f") ? 1.5 : 1}
                  style={{ transition: "stroke 200ms ease" }}
                />
                <path
                  d="M0 190 C30 190, 30 135, 60 135"
                  fill="none"
                  stroke={pipeActive("depth-f") ? "#ffffff" : "rgba(255,255,255,0.16)"}
                  strokeWidth={pipeActive("depth-f") ? 1.5 : 1}
                  style={{ transition: "stroke 200ms ease" }}
                />
              </svg>
            </div>

            {/* Fusion */}
            <div className="lg:col-span-2">
              <PipelineButton
                node={PIPELINE_NODES.fusion}
                active={activeNode === "fusion"}
                onClick={() => setActiveNode("fusion")}
              />
            </div>

            {/* Connector col 3 */}
            <div className="hidden lg:flex lg:col-span-1 items-center justify-center">
              <svg viewBox="0 0 60 60" className="w-full h-[60px]" aria-hidden="true">
                <line
                  x1="0"
                  y1="30"
                  x2="60"
                  y2="30"
                  stroke={pipeActive("f-out") ? "#ffffff" : "rgba(255,255,255,0.16)"}
                  strokeWidth={pipeActive("f-out") ? 1.5 : 1}
                  style={{ transition: "stroke 200ms ease" }}
                />
              </svg>
            </div>

            {/* Output */}
            <div className="lg:col-span-2">
              <PipelineButton
                node={PIPELINE_NODES.output}
                active={activeNode === "output"}
                onClick={() => setActiveNode("output")}
              />
            </div>
          </div>
        </div>

        {/* Inspector detail band (open hairline, not a nested card box) */}
        <div
          key={selectedNode.id}
          className="panel-enter grid grid-cols-1 md:grid-cols-12 gap-6 border-t border-b border-white/10 py-6"
        >
          <div className="md:col-span-3">
            <p className="text-[11px] font-mono-num text-[#808086]">Stage {selectedNode.code}</p>
            <p className="text-[19px] font-medium text-white mt-1">{selectedNode.title}</p>
            <p className="text-[12px] text-[#9a9a9e] mt-0.5">{selectedNode.subtitle}</p>
          </div>
          <div className="md:col-span-5">
            <p className="text-[14px] text-[#d4d4d8] leading-[1.65]">{selectedNode.detail}</p>
            {selectedNode.formula && (
              <p className="mt-3 text-[13px] font-mono-num text-white/90">
                {selectedNode.formula}
              </p>
            )}
          </div>
          <div className="md:col-span-4">
            <p className="text-[11px] font-mono-num text-[#808086] mb-1">Limit</p>
            <p className="text-[13px] text-[#9a9a9e] leading-[1.6]">{selectedNode.caveat}</p>
          </div>
        </div>
      </div>

      {/* 3. Interactive Fusion Sandbox */}
      <div className="border-t border-white/10 pt-10">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-8">
          <div>
            <p className="text-[13px] text-[#9a9a9e]">Equation 3 · Interactive example</p>
            <h3 className="text-[24px] sm:text-[30px] font-light tracking-[-0.02em] text-white mt-1">
              Test how the three branches fuse
            </h3>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setCnnScore(0.18);
                setFreqScore(0.24);
                setDepthScore(0.32);
              }}
              className="press-target rounded-full border border-white/15 px-3 py-1 text-[12px] text-[#b4b4b8] hover-brighten hover:text-white"
            >
              Clear real
            </button>
            <button
              type="button"
              onClick={() => {
                setCnnScore(0.55);
                setFreqScore(0.49);
                setDepthScore(0.42);
              }}
              className="press-target rounded-full border border-white/15 px-3 py-1 text-[12px] text-[#b4b4b8] hover-brighten hover:text-white"
            >
              Borderline
            </button>
            <button
              type="button"
              onClick={() => {
                setCnnScore(0.91);
                setFreqScore(0.78);
                setDepthScore(0.66);
              }}
              className="press-target rounded-full border border-white/15 px-3 py-1 text-[12px] text-[#b4b4b8] hover-brighten hover:text-white"
            >
              Likely AI
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Sliders */}
          <div className="lg:col-span-5 space-y-6">
            <SliderRow
              label="CNN score (s_cnn)"
              value={cnnScore}
              onChange={setCnnScore}
            />
            <SliderRow
              label="Frequency score (s_freq)"
              value={freqScore}
              onChange={setFreqScore}
            />
            <SliderRow
              label="Depth score (s_depth)"
              value={depthScore}
              onChange={setDepthScore}
            />
            <p className="text-[12px] text-[#808086] leading-[1.5]">
              Illustrative weights fitted for this demo (w₀ = {DEMO_WEIGHTS.w0}, w₁ = {DEMO_WEIGHTS.w1}, w₂ = {DEMO_WEIGHTS.w2}, w₃ = {DEMO_WEIGHTS.w3}). Live checks above use the trained backend weights.
            </p>
          </div>

          {/* Live mini sigmoid readout */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <div>
                <p className="text-[12px] font-mono-num text-[#808086]">Verdict</p>
                <p className="text-[28px] font-light text-white tracking-[-0.02em] mt-0.5">
                  {verdict}
                </p>
              </div>
              <div className="text-left sm:text-right">
                <p className="text-[12px] font-mono-num text-[#808086]">
                  z = {logitZ >= 0 ? "+" : ""}
                  {logitZ.toFixed(2)}
                </p>
                <p className="text-[28px] font-light font-mono-num text-white mt-0.5">
                  {(prob * 100).toFixed(1)}%
                </p>
              </div>
            </div>

            <svg
              viewBox={`0 0 ${sW} ${sH}`}
              className="w-full h-auto block"
              role="img"
              aria-label={`Interactive sigmoid curve at z=${logitZ.toFixed(2)} and probability ${(prob * 100).toFixed(1)}%`}
            >
              {/* Inconclusive band */}
              <rect
                x={padL}
                y={yOf(DEMO_T_HIGH)}
                width={innerW}
                height={yOf(DEMO_T_LOW) - yOf(DEMO_T_HIGH)}
                fill="rgba(255,255,255,0.06)"
              />
              <line
                x1={padL}
                y1={yOf(DEMO_T_HIGH)}
                x2={sW - padR}
                y2={yOf(DEMO_T_HIGH)}
                stroke="rgba(255,255,255,0.22)"
                strokeDasharray="3 4"
              />
              <line
                x1={padL}
                y1={yOf(DEMO_T_LOW)}
                x2={sW - padR}
                y2={yOf(DEMO_T_LOW)}
                stroke="rgba(255,255,255,0.22)"
                strokeDasharray="3 4"
              />
              <text
                x={padL + 6}
                y={(yOf(DEMO_T_HIGH) + yOf(DEMO_T_LOW)) / 2 + 3.5}
                fill="#9a9a9e"
                fontSize="9"
              >
                Inconclusive (35%–65%)
              </text>

              {/* Axes */}
              <line
                x1={padL}
                y1={padT}
                x2={padL}
                y2={sH - padB}
                stroke="rgba(255,255,255,0.25)"
              />
              <line
                x1={padL}
                y1={sH - padB}
                x2={sW - padR}
                y2={sH - padB}
                stroke="rgba(255,255,255,0.25)"
              />

              {/* Curve */}
              <polyline
                fill="none"
                stroke="#f5f5f4"
                strokeWidth="1.75"
                points={curvePoints.join(" ")}
              />

              {/* Crosshair */}
              <line
                x1={xOf(logitZ)}
                y1={yOf(prob)}
                x2={xOf(logitZ)}
                y2={sH - padB}
                stroke="rgba(255,255,255,0.45)"
                strokeDasharray="3 3"
              />
              <line
                x1={padL}
                y1={yOf(prob)}
                x2={xOf(logitZ)}
                y2={yOf(prob)}
                stroke="rgba(255,255,255,0.45)"
                strokeDasharray="3 3"
              />

              {/* Dot */}
              <circle cx={xOf(logitZ)} cy={yOf(prob)} r="8" fill="rgba(255,255,255,0.14)" />
              <circle cx={xOf(logitZ)} cy={yOf(prob)} r="4" fill="#f5f5f4" />

              {/* Labels */}
              <text x={padL - 6} y={yOf(1) + 3} textAnchor="end" fill="#808086" fontSize="9">
                100%
              </text>
              <text x={padL - 6} y={yOf(0.5) + 3} textAnchor="end" fill="#808086" fontSize="9">
                50%
              </text>
              <text x={padL - 6} y={yOf(0) + 3} textAnchor="end" fill="#808086" fontSize="9">
                0%
              </text>
              <text x={xOf(-4)} y={sH - 10} textAnchor="middle" fill="#808086" fontSize="9">
                -4
              </text>
              <text x={xOf(0)} y={sH - 10} textAnchor="middle" fill="#808086" fontSize="9">
                0
              </text>
              <text x={xOf(4)} y={sH - 10} textAnchor="middle" fill="#808086" fontSize="9">
                +4
              </text>
            </svg>
          </div>
        </div>
      </div>

      {/* 4. Paired Delta Dumbbell Comparison (Unseen BigGAN) */}
      <div
        ref={deltaReveal.ref}
        data-visible={deltaReveal.visible ? "true" : "false"}
        className="reveal-item border-t border-white/10 pt-10"
      >
        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2 mb-8">
          <h3 className="text-[24px] sm:text-[30px] font-light tracking-[-0.02em] text-white">
            Unseen BigGAN jump (v1 → v2)
          </h3>
          <p className="text-[12px] font-mono-num text-[#808086]">4,000 unseen images</p>
        </div>

        <div className="divide-y divide-white/10 border-t border-b border-white/10">
          <DumbbellRow
            metric="Accuracy"
            baselineLabel="80.1%"
            hybridLabel="95.0%"
            delta="+15.0%"
            baselinePos={80.1}
            hybridPos={95.0}
            min={60}
            max={100}
          />
          <DumbbellRow
            metric="Recall (AI)"
            baselineLabel="65.0%"
            hybridLabel="92.7%"
            delta="+27.7%"
            baselinePos={65.0}
            hybridPos={92.7}
            min={60}
            max={100}
          />
          <DumbbellRow
            metric="ROC-AUC"
            baselineLabel="0.960"
            hybridLabel="0.989"
            delta="+0.029"
            baselinePos={96.0}
            hybridPos={98.9}
            min={85}
            max={100}
          />
        </div>
        <div className="flex items-center gap-6 mt-4 text-[12px] text-[#9a9a9e]">
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full border border-white/60 bg-[#050506]" />
            Argus v1 hybrid
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-white" />
            Argus v2 hybrid
          </span>
        </div>
      </div>

      {/* 5. Literature Lineage Strip */}
      <div className="border-t border-white/10 pt-10">
        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2 mb-6">
          <p className="text-[13px] text-[#9a9a9e]">Prior work</p>
          <p className="text-[12px] font-mono-num text-[#808086]">2020 to 2026</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {RESEARCH_TIMELINE.map((paper) => {
            const isSelected = paper.id === activePaper;
            return (
              <button
                key={paper.id}
                type="button"
                onClick={() => setActivePaper(paper.id)}
                aria-pressed={isSelected}
                className={`press-target rounded-full px-3.5 py-1.5 text-[12px] border inline-flex items-center gap-2 ${
                  isSelected
                    ? "bg-white text-[#050506] border-white font-medium"
                    : "bg-transparent text-[#b4b4b8] border-white/15 hover-brighten hover:text-white"
                }`}
              >
                <span className="font-mono-num opacity-70">{paper.year}</span>
                <span>{paper.name}</span>
              </button>
            );
          })}
        </div>

        <div
          key={selectedPaper.id}
          className="panel-enter mt-6 pt-5 border-t border-white/10 grid grid-cols-1 md:grid-cols-12 gap-4 items-baseline"
        >
          <div className="md:col-span-3">
            <p className="text-[16px] font-medium text-white">
              {selectedPaper.name}{" "}
              <span className="font-mono-num text-[#808086] font-normal">
                ({selectedPaper.year})
              </span>
            </p>
          </div>
          <p className="md:col-span-3 text-[13px] text-[#d4d4d8]">{selectedPaper.method}</p>
          <p className="md:col-span-2 text-[13px] text-[#9a9a9e]">{selectedPaper.dataset}</p>
          <p className="md:col-span-4 text-[13px] text-[#b4b4b8] leading-[1.55]">
            {selectedPaper.gap}
          </p>
        </div>
      </div>
    </div>
  );
}

function PipelineButton({
  node,
  active,
  onClick,
  compact = false,
}: {
  node: PipelineNode;
  active: boolean;
  onClick: () => void;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`press-target w-full text-left border ${
        compact ? "px-4 py-3" : "px-4 py-5"
      } ${
        active
          ? "border-white bg-white/[0.08] text-white"
          : "border-white/12 bg-transparent text-[#d4d4d8] hover-brighten hover:text-white"
      }`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[14px] font-medium">{node.title}</span>
        <span
          className={`text-[10px] font-mono-num ${
            active ? "text-white/80" : "text-[#808086]"
          }`}
        >
          {node.code}
        </span>
      </div>
      <p className="text-[12px] text-[#9a9a9e] mt-0.5">{node.subtitle}</p>
    </button>
  );
}

function SliderRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (val: number) => void;
}) {
  return (
    <div>
      <div className="flex justify-between text-[13px] mb-2">
        <label className="text-[#d4d4d8]">{label}</label>
        <span className="font-mono-num text-white">{value.toFixed(2)}</span>
      </div>
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="argus-slider"
      />
    </div>
  );
}

function DumbbellRow({
  metric,
  baselineLabel,
  hybridLabel,
  delta,
  baselinePos,
  hybridPos,
  min,
  max,
}: {
  metric: string;
  baselineLabel: string;
  hybridLabel: string;
  delta: string;
  baselinePos: number;
  hybridPos: number;
  min: number;
  max: number;
}) {
  const pct = (v: number) => ((v - min) / (max - min)) * 100;
  const left = pct(baselinePos);
  const right = pct(hybridPos);

  return (
    <div className="py-7 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
      <div className="md:col-span-3">
        <p className="text-[15px] text-white">{metric}</p>
      </div>
      <div className="md:col-span-7">
        <div className="relative h-8 flex items-center">
          <div className="w-full h-px bg-white/15" />
          <div
            className="absolute h-[2px] bg-white"
            style={{ left: `${left}%`, width: `${right - left}%` }}
          />
          <div
            className="absolute -translate-x-1/2 flex flex-col items-center"
            style={{ left: `${left}%` }}
          >
            <span className="w-3 h-3 rounded-full border border-white/70 bg-[#050506]" />
            <span className="absolute top-4 text-[11px] font-mono-num text-[#9a9a9e]">
              {baselineLabel}
            </span>
          </div>
          <div
            className="absolute -translate-x-1/2 flex flex-col items-center"
            style={{ left: `${right}%` }}
          >
            <span className="w-3 h-3 rounded-full bg-white" />
            <span className="absolute top-4 text-[11px] font-mono-num text-white">
              {hybridLabel}
            </span>
          </div>
        </div>
      </div>
      <div className="md:col-span-2 md:text-right">
        <span className="text-[22px] font-light font-mono-num text-white">{delta}</span>
      </div>
    </div>
  );
}
