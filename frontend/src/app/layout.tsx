import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Argus — Hybrid AI Image Detector",
  description: "Explainable AI-generated image detection combining EfficientNet-B0, 2D FFT frequency analysis, MiDaS depth consistency, and EXIF metadata.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
