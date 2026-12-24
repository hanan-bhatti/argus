import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Argus — Check if an image is real or AI-generated";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px",
          background:
            "linear-gradient(120deg, rgb(160,224,171) 0%, rgb(255,172,46) 48%, rgb(165,45,37) 100%)",
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "14px",
            fontSize: "24px",
            letterSpacing: "0.02em",
          }}
        >
          <svg width="36" height="36" viewBox="0 0 32 32" fill="none">
            <path
              d="M3 16C6.5 9.8 11 7 16 7C21 7 25.5 9.8 29 16C25.5 22.2 21 25 16 25C11 25 6.5 22.2 3 16Z"
              stroke="#ffffff"
              strokeWidth="1.8"
            />
            <circle cx="16" cy="16" r="4.5" stroke="#ffffff" strokeWidth="1.8" />
            <circle cx="16" cy="16" r="1.6" fill="#ffffff" />
          </svg>
          <span>argus</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "136px",
              fontWeight: 400,
              lineHeight: 0.85,
              letterSpacing: "-0.03em",
            }}
          >
            Argus
          </div>
          <div style={{ fontSize: "28px", opacity: 0.92, fontWeight: 300 }}>
            Check if an image is real or AI-generated
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: "18px",
            opacity: 0.85,
          }}
        >
          <span>EfficientNet-B0 · 2D FFT · MiDaS · EXIF</span>
          <span>95.0% seen · 0.960 unseen ROC-AUC</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
