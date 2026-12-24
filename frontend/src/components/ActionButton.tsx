"use client";

import React, { useEffect, useState } from "react";

type ButtonState = "idle" | "pending" | "success" | "error";

interface ActionButtonProps {
  children: React.ReactNode;
  pendingLabel?: string;
  successLabel?: string;
  errorLabel?: string;
  disabled?: boolean;
  resetKey?: number | string;
  onAction: () => Promise<void>;
  variant?: "dark" | "light";
}

/**
 * Tactile droplet action button inspired by GlassActionButton:
 * - Idle: main pill + floating circular arrow droplet.
 * - Pending: droplet merges into the pill, showing a spinner.
 * - Success: stays merged with a drawn checkmark.
 * - Error: splits apart with an error label so the user can retry.
 */
export default function ActionButton({
  children,
  pendingLabel = "Checking",
  successLabel = "Done",
  errorLabel = "Try again",
  disabled = false,
  resetKey,
  onAction,
  variant = "light",
}: ActionButtonProps) {
  const [state, setState] = useState<ButtonState>("idle");

  useEffect(() => {
    setState("idle");
  }, [resetKey]);

  const handleClick = async () => {
    if (disabled || state === "pending") return;
    setState("pending");
    try {
      await onAction();
      setState("success");
    } catch {
      setState("error");
    }
  };

  const merged = state === "pending" || state === "success";
  const isLight = variant === "light";

  const pillClasses = isLight
    ? "bg-black text-white border border-black"
    : "bg-white/10 text-white border border-white/40 backdrop-blur-md";

  const label =
    state === "pending"
      ? pendingLabel
      : state === "success"
      ? successLabel
      : state === "error"
      ? errorLabel
      : children;

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled}
      aria-busy={state === "pending"}
      className="group relative inline-flex items-center cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-black/40 rounded-[75px]"
    >
      {/* Main pill body */}
      <span
        className={`relative z-10 inline-flex items-center gap-2.5 h-[48px] px-7 rounded-[75px] text-[15px] font-normal transition-all duration-700 ease-[cubic-bezier(0.19,1,0.22,1)] ${pillClasses}`}
      >
        <span>{label}</span>
        {state === "pending" && (
          <svg
            className="w-4 h-4 animate-spin"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <circle
              cx="12"
              cy="12"
              r="9"
              stroke="currentColor"
              strokeWidth="2"
              strokeOpacity="0.25"
            />
            <path
              d="M21 12a9 9 0 0 0-9-9"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        )}
        {state === "success" && (
          <svg
            className="w-4 h-4"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M5 13l4 4L19 7"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </span>

      {/* Floating arrow droplet */}
      <span
        aria-hidden="true"
        className={`inline-flex items-center justify-center h-[48px] w-[48px] rounded-[75px] transition-all duration-700 ease-[cubic-bezier(0.19,1,0.22,1)] ${pillClasses} ${
          merged
            ? "-ml-[48px] opacity-0 scale-50 pointer-events-none"
            : "ml-2 opacity-100 scale-100 group-hover:translate-x-0.5"
        }`}
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none">
          <path
            d="M5 12h14m0 0-5-5m5 5-5 5"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>

      <span className="sr-only" role="status">
        {state === "pending"
          ? pendingLabel
          : state === "success"
          ? successLabel
          : state === "error"
          ? errorLabel
          : ""}
      </span>
    </button>
  );
}
