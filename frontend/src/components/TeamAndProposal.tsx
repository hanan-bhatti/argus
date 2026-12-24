import React from "react";

const TEAM = [
  { name: "Abdul Hanan Bhatti", roll: "2025-S-CS-136" },
  { name: "Nayab Asif", roll: "2025-S-CS-137" },
  { name: "Haseeb Ahmed", roll: "2025-S-CS-142" },
  { name: "Hifsa Batool", roll: "2025-S-CS-144" },
  { name: "Arham Sandhu", roll: "2025-S-CS-149" },
];

export default function TeamAndProposal() {
  return (
    <section
      id="proposal"
      className="mx-auto max-w-[1200px] px-6 sm:px-10 py-24 border-t border-white/10"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-14">
        {/* Proposal Overview */}
        <div className="lg:col-span-7 space-y-6">
          <p className="text-[13px] text-[#b4b4b8]">Project Proposal</p>
          <h2 className="text-[30px] sm:text-[40px] font-light leading-[1.12] tracking-[-0.02em] text-white">
            Hybrid Explainable Detection of AI-Generated Images
          </h2>
          <p className="text-[15px] text-[#b4b4b8] leading-[1.7] max-w-[60ch]">
            Modern diffusion models and GANs produce images that most people can no longer separate from real photographs. Single-model detectors often drop sharply on generators they were not trained on, and metadata is usually stripped when images are shared online.
          </p>
          <p className="text-[15px] text-[#b4b4b8] leading-[1.7] max-w-[60ch]">
            Argus combines four independent signals: a fine-tuned <span className="text-white">EfficientNet-B0</span> classifier, <span className="text-white">2D Fourier frequency analysis</span>, <span className="text-white">MiDaS monocular depth consistency</span>, and raw <span className="text-white">EXIF metadata inspection</span>. A logistic regression fusion model merges the branch scores into a single probability, explained with Grad-CAM heat maps and a per-module evidence report.
          </p>

          <div className="pt-4 flex flex-wrap items-center gap-4">
            <a
              href="https://github.com/hanan-bhatti/argus"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2.5 rounded-full bg-white text-[#050506] px-6 py-2.5 text-[14px] font-medium hover:bg-white/85 transition-colors"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
              </svg>
              <span>View GitHub repository</span>
            </a>
            <span className="text-[13px] text-[#9a9a9e]">
              Supervised by <span className="text-white">Miss Nimra</span>
            </span>
          </div>
        </div>

        {/* Team List */}
        <div className="lg:col-span-5">
          <p className="text-[13px] text-[#b4b4b8] mb-5">
            Submitted by · Session 2025 – 2028
          </p>
          <div className="rounded-xl border border-white/12 bg-[#0c0d10] divide-y divide-white/10">
            {TEAM.map((member) => (
              <div
                key={member.roll}
                className="px-6 py-4 flex items-center justify-between gap-4"
              >
                <span className="text-[15px] text-white font-normal">
                  {member.name}
                </span>
                <span className="text-[13px] font-mono-num text-[#b4b4b8]">
                  {member.roll}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[13px] text-[#9a9a9e] leading-[1.55]">
            Department of Computer Science, University of Engineering and Technology
          </p>
        </div>
      </div>
    </section>
  );
}
