import type { Metadata } from "next";
import { Inter, Raleway } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["300", "400", "600"],
  variable: "--font-roobert",
  display: "swap",
});

const raleway = Raleway({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-raleway",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Argus — Hybrid AI Image Detection",
  description:
    "Monochrome editorial interface for explainable AI-generated image detection combining EfficientNet-B0, 2D FFT frequency analysis, MiDaS depth consistency, and EXIF metadata.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} ${raleway.variable}`}>
      <body className="font-[family-name:var(--font-roobert)] min-h-screen antialiased bg-white text-black">
        {children}
      </body>
    </html>
  );
}
