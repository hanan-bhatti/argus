import React from "react";

const TEAM = [
  {
    frame: "01",
    name: "Abdul Hanan Bhatti",
    roll: "2025-S-CS-136",
    role: "Lead & ML Pipeline",
    avatar: "/images/team/hanan.webp",
  },
  {
    frame: "02",
    name: "Nayab Asif",
    roll: "2025-S-CS-137",
    role: "Dataset & Evaluation",
    avatar: "/images/team/nayab.webp",
  },
  {
    frame: "03",
    name: "Haseeb Ahmed",
    roll: "2025-S-CS-142",
    role: "Frequency & Depth",
    avatar: "/images/team/haseeb.webp",
  },
  {
    frame: "04",
    name: "Hifsa Batool",
    roll: "2025-S-CS-144",
    role: "Explainability & Report",
    avatar: "/images/team/hifsa.webp",
  },
  {
    frame: "05",
    name: "Arham Sandhu",
    roll: "2025-S-CS-149",
    role: "API & Interface",
    avatar: "/images/team/arham.webp",
  },
];

const PIPELINE = [
  { step: "01", title: "Raw Image", note: "Magic-byte check" },
  { step: "02", title: "EXIF Read", note: "Before resizing" },
  { step: "03", title: "3 Branches", note: "CNN · FFT · MiDaS" },
  { step: "04", title: "Fusion", note: "Logistic S-curve" },
  { step: "05", title: "Grad-CAM", note: "Heat map & report" },
];

export default function TeamAndProposal() {
  return (
    <section
      id="proposal"
      className="mx-auto max-w-[1200px] px-6 sm:px-10 py-24 border-t border-white/10 space-y-24"
    >
      {/* Editorial Case-Study Proposal */}
      <div className="space-y-14">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8">
          <div className="max-w-3xl">
            <p className="text-[13px] text-[#b4b4b8] mb-3">Project Proposal</p>
            <h2 className="text-[clamp(34px,5vw,56px)] font-light leading-[1.06] tracking-[-0.03em] text-white">
              Can a hybrid model catch generators it has never seen?
            </h2>
          </div>
          <a
            href="https://github.com/hanan-bhatti/argus"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2.5 rounded-full border border-white/25 bg-white/[0.04] px-6 py-2.5 text-[14px] text-white hover:bg-white hover:text-[#050506] transition-colors shrink-0 w-fit"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
            </svg>
            <span>GitHub repository</span>
          </a>
        </div>

        {/* Problem -> Approach -> Finding */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-10 border-t border-white/10 pt-10">
          <div>
            <p className="text-[12px] font-mono-num text-[#9a9a9e] mb-3">01 · Problem</p>
            <p className="text-[15px] text-[#d4d4d8] leading-[1.65]">
              Single-model AI detectors overfit to training generators and drop sharply on unseen ones. Meanwhile, EXIF metadata is stripped the moment a photo is shared or screenshotted.
            </p>
          </div>
          <div>
            <p className="text-[12px] font-mono-num text-[#9a9a9e] mb-3">02 · Approach</p>
            <p className="text-[15px] text-[#d4d4d8] leading-[1.65]">
              Argus combines four independent signals: a fine-tuned EfficientNet-B0 classifier, 2D FFT spectral features, MiDaS monocular depth consistency, and raw EXIF inspection, merged via logistic regression.
            </p>
          </div>
          <div>
            <p className="text-[12px] font-mono-num text-[#9a9a9e] mb-3">03 · Finding</p>
            <p className="text-[15px] text-[#d4d4d8] leading-[1.65]">
              On 4,000 held-out BigGAN images never seen during training, the hybrid model outperformed the CNN-only baseline by <span className="text-white">+5.9% accuracy</span> and <span className="text-white">+0.054 ROC-AUC</span>.
            </p>
          </div>
        </div>

        {/* Horizontal Pipeline Strip */}
        <div className="rounded-2xl border border-white/10 bg-[#0c0d10] p-6 sm:p-8">
          <p className="text-[12px] text-[#9a9a9e] mb-5">Inference pipeline</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {PIPELINE.map((item, idx) => (
              <div
                key={item.step}
                className="relative rounded-xl border border-white/10 bg-white/[0.02] p-4 hover:border-white/30 transition-colors"
              >
                <span className="text-[11px] font-mono-num text-[#9a9a9e]">
                  {item.step}
                </span>
                <p className="text-[15px] font-medium text-white mt-2">{item.title}</p>
                <p className="text-[12px] text-[#b4b4b8] mt-1">{item.note}</p>
                {idx < PIPELINE.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="hidden lg:block absolute -right-3 top-1/2 -translate-y-1/2 text-white/30 text-[14px]"
                  >
                    →
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Unseen BigGAN Comparison Bars */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 rounded-2xl border border-white/10 bg-[#0c0d10] p-6 sm:p-8">
          <div>
            <div className="flex items-baseline justify-between mb-3">
              <p className="text-[14px] text-[#d4d4d8]">Unseen BigGAN Accuracy</p>
              <p className="text-[13px] font-mono-num text-[#9a9a9e]">4,000 images</p>
            </div>
            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-[13px] mb-1.5">
                  <span className="text-[#9a9a9e]">CNN-only baseline</span>
                  <span className="font-mono-num text-[#d4d4d8]">74.2%</span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full rounded-full bg-white/40" style={{ width: "74.2%" }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-[13px] mb-1.5">
                  <span className="text-white font-medium">Argus hybrid</span>
                  <span className="font-mono-num text-white">80.1%</span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full rounded-full bg-white" style={{ width: "80.1%" }} />
                </div>
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-baseline justify-between mb-3">
              <p className="text-[14px] text-[#d4d4d8]">Unseen BigGAN ROC-AUC</p>
              <p className="text-[13px] font-mono-num text-[#9a9a9e]">+0.054 gain</p>
            </div>
            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-[13px] mb-1.5">
                  <span className="text-[#9a9a9e]">CNN-only baseline</span>
                  <span className="font-mono-num text-[#d4d4d8]">0.906</span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full rounded-full bg-white/40" style={{ width: "90.6%" }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-[13px] mb-1.5">
                  <span className="text-white font-medium">Argus hybrid</span>
                  <span className="font-mono-num text-white">0.960</span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full rounded-full bg-white" style={{ width: "96.0%" }} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Contact-Sheet Team Filmstrip */}
      <div className="space-y-10">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <p className="text-[13px] text-[#b4b4b8] mb-2">Team · Session 2025 – 2028</p>
            <h3 className="text-[28px] sm:text-[36px] font-light tracking-[-0.02em] text-white">
              The people behind Argus
            </h3>
          </div>
          <p className="text-[13px] text-[#9a9a9e]">
            Department of Computer Science · UET
          </p>
        </div>

        {/* Contact sheet with hover spotlight */}
        <div className="group/grid grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {TEAM.map((member) => (
            <div
              key={member.roll}
              className="group/card flex flex-col transition-opacity duration-500 group-hover/grid:opacity-45 hover:!opacity-100"
            >
              <div className="relative aspect-[3/4] overflow-hidden rounded-xl border border-white/15 bg-[#0c0d10] group-hover/card:border-white/50 transition-colors duration-500">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={member.avatar}
                  alt={member.name}
                  loading="lazy"
                  className="w-full h-full object-cover object-top transition-transform duration-700 ease-out group-hover/card:scale-105"
                />
                <div className="absolute top-3 left-3 rounded-full bg-[#050506]/75 backdrop-blur-sm border border-white/15 px-2.5 py-0.5 text-[11px] font-mono-num text-white/85">
                  {member.frame}
                </div>
              </div>
              <div className="pt-4">
                <p className="text-[15px] font-medium text-white leading-snug">
                  {member.name}
                </p>
                <p className="text-[12px] text-[#b4b4b8] mt-1">{member.role}</p>
                <p className="text-[12px] font-mono-num text-[#808086] mt-1">
                  {member.roll}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Elevated Supervisor Credit Band */}
        <div className="rounded-xl border border-white/12 bg-white/[0.02] px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-[12px] text-[#9a9a9e]">Supervised by</p>
            <p className="text-[18px] font-medium text-white mt-0.5">Miss Nimra</p>
          </div>
          <p className="text-[13px] text-[#b4b4b8]">
            University of Engineering and Technology · Department of Computer Science
          </p>
        </div>
      </div>
    </section>
  );
}
