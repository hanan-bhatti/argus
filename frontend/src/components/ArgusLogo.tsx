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
      <path
        d="M3 16C6.5 9.8 11 7 16 7C21 7 25.5 9.8 29 16C25.5 22.2 21 25 16 25C11 25 6.5 22.2 3 16Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="16" r="4.5" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="16" cy="16" r="1.6" fill="currentColor" />
    </svg>
  );
}
