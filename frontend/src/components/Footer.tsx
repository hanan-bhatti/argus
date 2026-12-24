import React from "react";
import ArgusLogo from "./ArgusLogo";

export default function Footer() {
  return (
    <footer className="relative overflow-hidden border-t border-white/15 bg-[#050506] text-white">
      {/* Subtle generated optical backdrop */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/prism-detail.jpg"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#050506] via-[#050506]/85 to-[#050506]/90 pointer-events-none"
      />

      <div className="relative z-10 mx-auto max-w-[1200px] px-6 sm:px-10 pt-20 pb-12 min-h-[46vh] flex flex-col justify-between gap-16">
        {/* Top Row: Columns */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-12">
          <div className="md:col-span-5 space-y-4">
            <div className="inline-flex items-center gap-2.5 text-[18px] font-medium text-white">
              <ArgusLogo size={24} />
              <span>Argus</span>
            </div>
            <p className="text-[15px] text-[#b4b4b8] leading-[1.65] max-w-sm">
              Hybrid explainable AI-generated image detection. Built with EfficientNet-B0, 2D FFT frequency analysis, MiDaS depth consistency, and EXIF metadata.
            </p>
            <p className="text-[13px] text-[#9a9a9e]">
              Department of Computer Science
              <br />
              University of Engineering and Technology
            </p>
          </div>

          <div className="md:col-span-2 space-y-3 text-[14px]">
            <p className="text-white font-medium mb-4">Navigation</p>
            <a href="#studio" className="block text-[#b4b4b8] hover:text-white transition-colors">
              Check an image
            </a>
            <a href="#benchmark" className="block text-[#b4b4b8] hover:text-white transition-colors">
              Benchmark
            </a>
            <a href="#proposal" className="block text-[#b4b4b8] hover:text-white transition-colors">
              Proposal & team
            </a>
          </div>

          <div className="md:col-span-2 space-y-3 text-[14px]">
            <p className="text-white font-medium mb-4">Links</p>
            <a
              href="https://github.com/hanan-bhatti/argus"
              target="_blank"
              rel="noreferrer"
              className="block text-[#b4b4b8] hover:text-white transition-colors"
            >
              GitHub Repo
            </a>
            <a
              href="https://argus-api-45230346756.us-east1.run.app/health"
              target="_blank"
              rel="noreferrer"
              className="block text-[#b4b4b8] hover:text-white transition-colors"
            >
              API Health
            </a>
            <a
              href="https://github.com/GenImage-Dataset/GenImage"
              target="_blank"
              rel="noreferrer"
              className="block text-[#b4b4b8] hover:text-white transition-colors"
            >
              GenImage Dataset
            </a>
          </div>

          <div className="md:col-span-3 space-y-3 text-[14px]">
            <p className="text-white font-medium mb-4">Academic Details</p>
            <p className="text-[#b4b4b8]">Session: 2025 – 2028</p>
            <p className="text-[#b4b4b8]">Supervisor: Miss Nimra</p>
            <p className="text-[#9a9a9e] text-[13px] pt-1">
              Scores are probabilistic assessments, not proof of authenticity.
            </p>
          </div>
        </div>

        {/* Bottom Wordmark & Copyright */}
        <div className="pt-10 border-t border-white/10 flex flex-col gap-6">
          <div className="text-[clamp(64px,13vw,168px)] font-light leading-[0.82] tracking-[-0.04em] text-white/[0.12] select-none">
            Argus
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-[12px] text-[#9a9a9e]">
            <p>Argus · Non-commercial academic project</p>
            <p>GenImage licensed under CC BY-NC-SA 4.0</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
