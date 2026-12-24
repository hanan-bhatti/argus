import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Argus — See what the eye misses";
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
          padding: "56px 64px",
          background:
            "radial-gradient(circle at 78% 48%, #1d1f26 0%, #0d0e12 42%, #050506 100%)",
          color: "#f5f5f4",
          fontFamily: "sans-serif",
          position: "relative",
        }}
      >
        {/* Outer hairline viewfinder corners */}
        <div
          style={{
            position: "absolute",
            top: "26px",
            left: "26px",
            width: "26px",
            height: "26px",
            borderTop: "2px solid rgba(255,255,255,0.45)",
            borderLeft: "2px solid rgba(255,255,255,0.45)",
            display: "flex",
          }}
        />
        <div
          style={{
            position: "absolute",
            top: "26px",
            right: "26px",
            width: "26px",
            height: "26px",
            borderTop: "2px solid rgba(255,255,255,0.45)",
            borderRight: "2px solid rgba(255,255,255,0.45)",
            display: "flex",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: "26px",
            left: "26px",
            width: "26px",
            height: "26px",
            borderBottom: "2px solid rgba(255,255,255,0.45)",
            borderLeft: "2px solid rgba(255,255,255,0.45)",
            display: "flex",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: "26px",
            right: "26px",
            width: "26px",
            height: "26px",
            borderBottom: "2px solid rgba(255,255,255,0.45)",
            borderRight: "2px solid rgba(255,255,255,0.45)",
            display: "flex",
          }}
        />

        {/* Top bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              fontSize: "24px",
              fontWeight: 500,
              letterSpacing: "-0.01em",
            }}
          >
            <svg width="34" height="34" viewBox="0 0 32 32" fill="none">
              <path
                d="M3 9V5.5C3 4.1 4.1 3 5.5 3H9M23 3H26.5C27.9 3 29 4.1 29 5.5V9M29 23V26.5C29 27.9 27.9 29 26.5 29H23M9 29H5.5C4.1 29 3 27.9 3 26.5V23"
                stroke="#ffffff"
                strokeOpacity="0.4"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
              <path
                d="M4.5 16C7.6 10.6 11.6 8.2 16 8.2C20.4 8.2 24.4 10.6 27.5 16C24.4 21.4 20.4 23.8 16 23.8C11.6 23.8 7.6 21.4 4.5 16Z"
                stroke="#ffffff"
                strokeWidth="1.7"
                strokeLinejoin="round"
              />
              <polygon
                points="16,10.7 20.6,13.35 20.6,18.65 16,21.3 11.4,18.65 11.4,13.35"
                stroke="#ffffff"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <path
                d="M16 13.4L18.6 16L16 18.6L13.4 16L16 13.4Z"
                fill="#ffffff"
              />
            </svg>
            <span>Argus</span>
          </div>

          <div
            style={{
              fontSize: "14px",
              letterSpacing: "0.14em",
              color: "#9a9a9e",
              textTransform: "uppercase",
            }}
          >
            AI Image Forensics
          </div>
        </div>

        {/* Center split: Editorial headline + Oversized Analytical Iris */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "40px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "20px",
              maxWidth: "660px",
            }}
          >
            <div
              style={{
                fontSize: "82px",
                fontWeight: 300,
                lineHeight: 0.96,
                letterSpacing: "-0.035em",
                color: "#ffffff",
              }}
            >
              See what the eye misses.
            </div>
            <div
              style={{
                fontSize: "24px",
                fontWeight: 300,
                lineHeight: 1.4,
                color: "#a1a1a6",
              }}
            >
              Hybrid AI image detection with Grad-CAM heatmaps, 2D FFT spectrum, MiDaS depth, and EXIF checks.
            </div>
          </div>

          {/* Sculptural iris mark */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: "280px",
              height: "280px",
              flexShrink: 0,
            }}
          >
            <svg width="268" height="268" viewBox="0 0 268 268" fill="none">
              <circle
                cx="134"
                cy="134"
                r="128"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="1"
              />
              <circle
                cx="134"
                cy="134"
                r="102"
                stroke="rgba(255,255,255,0.14)"
                strokeWidth="1"
                strokeDasharray="4 8"
              />
              <path
                d="M28 134C58 84 95 62 134 62C173 62 210 84 240 134C210 184 173 206 134 206C95 206 58 184 28 134Z"
                stroke="#f5f5f4"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              <polygon
                points="134,82 179,108 179,160 134,186 89,160 89,108"
                stroke="rgba(255,255,255,0.75)"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M134 108L160 134L134 160L108 134L134 108Z"
                fill="#f5f5f4"
              />
            </svg>
          </div>
        </div>

        {/* Bottom hairline metadata bar */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            paddingTop: "24px",
            borderTop: "1px solid rgba(255,255,255,0.14)",
            fontSize: "17px",
            color: "#b4b4b8",
          }}
        >
          <span>EfficientNet-B0 · 2D FFT · MiDaS · EXIF</span>
          <span style={{ color: "#ffffff" }}>
            95.0% seen · 0.960 unseen ROC-AUC
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
