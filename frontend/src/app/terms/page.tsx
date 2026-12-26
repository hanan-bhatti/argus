import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import ArgusLogo from "@/components/ArgusLogo";
import Footer from "@/components/Footer";

export const metadata: Metadata = {
  title: "Terms of Service — Argus",
  description: "Terms and acceptable use for Argus AI-generated image detection.",
};

export default function TermsPage() {
  return (
    <div id="top" className="min-h-screen bg-[#050506] text-[#f5f5f4]">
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
          <Link href="/benchmarks" className="hover:text-white transition-colors">
            Benchmarks
          </Link>
          <Link href="/#proposal" className="hover:text-white transition-colors">
            Team
          </Link>
        </nav>
      </header>

      <main className="mx-auto max-w-[780px] px-6 sm:px-10 pt-[132px] pb-24">
        <p className="text-[12px] font-mono-num text-[#808086] uppercase tracking-[0.06em]">
          Last updated: December 26, 2026
        </p>
        <h1 className="mt-3 text-[clamp(32px,5vw,48px)] font-light tracking-[-0.03em] text-white">
          Terms of Service
        </h1>
        <p className="mt-5 text-[15px] text-[#b4b4b8] leading-[1.7]">
          By using Argus, you agree to these terms. Argus is provided as a free, non-commercial academic project for research and educational use.
        </p>

        <div className="mt-12 space-y-10 border-t border-white/10 pt-10 text-[15px] text-[#d4d4d8] leading-[1.7]">
          <section>
            <h2 className="text-[18px] font-medium text-white mb-2">
              1. Probabilistic results — Argus can make mistakes
            </h2>
            <p className="text-[#b4b4b8]">
              Detection scores, heatmaps, and verdicts are <span className="text-white">probabilistic estimates, not proof of authenticity</span>. Real photos (especially heavily compressed, filtered, or screenshot images) can be flagged as AI, and newer AI-generated images can be missed. Do not rely on Argus alone for legal, journalistic, academic integrity, or high-stakes decisions.
            </p>
          </section>

          <section>
            <h2 className="text-[18px] font-medium text-white mb-2">
              2. Acceptable use
            </h2>
            <p className="text-[#b4b4b8]">
              Only upload images you have the right to inspect. Do not upload illegal, harmful, or malicious content, attempt to bypass upload validation, or overload the public API with automated scraping or abusive traffic.
            </p>
          </section>

          <section>
            <h2 className="text-[18px] font-medium text-white mb-2">
              3. No warranty
            </h2>
            <p className="text-[#b4b4b8]">
              Argus is provided &ldquo;as is&rdquo; without warranties of accuracy, availability, or fitness for a particular purpose. The authors are not liable for any decisions or damages resulting from reliance on its outputs.
            </p>
          </section>

          <section>
            <h2 className="text-[18px] font-medium text-white mb-2">
              4. Dataset & open-source licenses
            </h2>
            <p className="text-[#b4b4b8]">
              The Argus codebase is provided for non-commercial academic use. Evaluation benchmarks include GenImage (CC BY-NC-SA 4.0) and Hugging Face open research subsets under their respective licenses.
            </p>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
