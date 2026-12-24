import React from "react";

export default function ArgusLogo({
  size = 24,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Subtle viewfinder reticle ticks */}
      <path
        d="M3 9V5.5C3 4.1 4.1 3 5.5 3H9M23 3H26.5C27.9 3 29 4.1 29 5.5V9M29 23V26.5C29 27.9 27.9 29 26.5 29H23M9 29H5.5C4.1 29 3 27.9 3 26.5V23"
        stroke="currentColor"
        strokeOpacity="0.4"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
      {/* Precision eye contour */}
      <path
        d="M4.5 16C7.6 10.6 11.6 8.2 16 8.2C20.4 8.2 24.4 10.6 27.5 16C24.4 21.4 20.4 23.8 16 23.8C11.6 23.8 7.6 21.4 4.5 16Z"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      {/* Hexagonal aperture iris */}
      <polygon
        points="16,10.7 20.6,13.35 20.6,18.65 16,21.3 11.4,18.65 11.4,13.35"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {/* Diamond pixel pupil */}
      <path
        d="M16 13.4L18.6 16L16 18.6L13.4 16L16 13.4Z"
        fill="currentColor"
      />
    </svg>
  );
}
