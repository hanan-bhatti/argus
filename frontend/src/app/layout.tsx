import type { Metadata } from "next";
import { Plus_Jakarta_Sans, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-sans",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Argus — Real or AI image check",
  description:
    "Upload a photo to check whether it came from a camera or an AI generator, with the Grad-CAM heat map, sigmoid fusion curve, and branch scores.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${jakarta.variable} ${ibmPlexMono.variable}`}>
      <body className="font-[family-name:var(--font-sans)] min-h-screen antialiased bg-[#050506] text-[#f5f5f4]">
        {children}
      </body>
    </html>
  );
}
