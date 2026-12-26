import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import ArgusLogo from "@/components/ArgusLogo";
import Footer from "@/components/Footer";

export const metadata: Metadata = {
  title: "Privacy Policy — Argus",
  description: "How Argus handles uploaded images and data.",
};

export default function PrivacyPage() {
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
          Privacy Policy
        </h1>
        <p className="mt-5 text-[15px] text-[#b4b4b8] leading-[1.7]">
          Argus is a non-commercial academic project built to help users inspect whether an image appears real or AI-generated. This page explains what happens to your data when you use the site.
        </p>

        <div className="mt-12 space-y-10 border-t border-white/10 pt-10 text-[15px] text-[#d4d4d8] leading-[1.7]">
          <section>
            <h2 className="text-[18px] font-medium text-white mb-2">
              1. Uploaded images are not stored
            </h2>
            <p className="text-[#b4b4b8]">
              When you upload an image, your browser validates its file signature locally and sends it to the Argus inference API on Google Cloud Run. The image is decoded and analyzed strictly in memory to generate the score, Grad-CAM heatmap, FFT spectrum, depth map, and metadata summary. Uploaded images are <span className="text-white">not saved to a database, published, shared, or used to train models</span>.
            </p>
          </section>

          <section>
            <h2 className="text-[18px] font-medium text-white mb-2">
              2. Metadata inspection
            </h2>
            <p className="text-[#b4b4b8]">
              EXIF and embedded text metadata (such as camera make/model or software tags) are read transiently during analysis and returned only in your response. We do not retain metadata after the request completes.
            </p>
          </section>

          <section>
            <h2 className="text-[18px] font-medium text-white mb-2">
              3. Server logs & cookies
            </h2>
            <p className="text-[#b4b4b8]">
              We do not require accounts, do not run advertising trackers, and do not set third-party tracking cookies. Hosting providers (Vercel and Google Cloud Run) may keep brief, standard operational logs (such as timestamps, HTTP status codes, and latency) for security and reliability.
            </p>
          </section>

          <section>
            <h2 className="text-[18px] font-medium text-white mb-2">
              4. Contact
            </h2>
            <p className="text-[#b4b4b8]">
              For questions about this academic project or data handling, open an issue in the{" "}
              <a
                href="https://github.com/hanan-bhatti/argus"
                target="_blank"
                rel="noreferrer"
                className="text-white underline underline-offset-4 decoration-white/30 hover:decoration-white"
              >
                Argus GitHub repository
              </a>
              .
            </p>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
