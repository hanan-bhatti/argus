"use client";

import React from "react";

interface SigmoidChartProps {
  probability: number;
  logitZ: number;
  tLow: number;
  tHigh: number;
  weights?: {
    intercept: number;
    w_cnn: number;
    w_freq: number;
    w_depth: number;
  };
  scores: {
    cnn: number;
    freq: number;
    depth: number;
  };
}

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

export default function SigmoidChart({
  probability,
  logitZ,
  tLow,
  tHigh,
  weights,
  scores,
}: SigmoidChartProps) {
  const width = 760;
  const height = 310;
  const padL = 62;
  const padR = 28;
  const padT = 26;
  const padB = 50;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const zMin = -7;
  const zMax = 7;

  const xOf = (z: number) =>
    padL + ((Math.max(zMin, Math.min(zMax, z)) - zMin) / (zMax - zMin)) * innerW;
  const yOf = (p: number) => padT + (1 - Math.max(0, Math.min(1, p))) * innerH;

  const points: string[] = [];
  for (let i = 0; i <= 140; i++) {
    const z = zMin + (i / 140) * (zMax - zMin);
    points.push(`${xOf(z).toFixed(2)},${yOf(sigmoid(z)).toFixed(2)}`);
  }

  const px = xOf(logitZ);
  const py = yOf(probability);
  const yLow = yOf(tLow);
  const yHigh = yOf(tHigh);

  return (
    <div className="w-full rounded-xl border border-white/15 bg-[#0c0d10] p-6 sm:p-8">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-6">
        <div>
          <p className="text-[13px] text-[#b4b4b8] mb-1">
            Logistic regression fusion curve
          </p>
          <h4 className="text-[30px] sm:text-[36px] font-light leading-tight text-white font-mono-num">
            p = σ(z) = {(probability * 100).toFixed(1)}%
          </h4>
        </div>
        <div className="rounded-lg border border-white/15 bg-white/[0.04] px-4 py-2">
          <p className="text-[11px] uppercase tracking-[0.08em] text-[#b4b4b8]">
            Current logit
          </p>
          <p className="text-[18px] font-mono-num text-white mt-0.5">
            z = {logitZ >= 0 ? "+" : ""}
            {logitZ.toFixed(3)}
          </p>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block"
        role="img"
        aria-label={`Sigmoid curve plotting logit z=${logitZ.toFixed(2)} to AI probability ${(probability * 100).toFixed(1)}%`}
      >
        {/* Inconclusive band */}
        <rect
          x={padL}
          y={yHigh}
          width={innerW}
          height={Math.max(0, yLow - yHigh)}
          fill="rgba(255,255,255,0.07)"
        />
        <text
          x={padL + 12}
          y={(yHigh + yLow) / 2 + 4}
          fill="#d4d4d8"
          fontSize="12"
          fontWeight="500"
        >
          Inconclusive zone ({Math.round(tLow * 100)}% – {Math.round(tHigh * 100)}%)
        </text>

        {/* Threshold lines */}
        <line
          x1={padL}
          y1={yHigh}
          x2={width - padR}
          y2={yHigh}
          stroke="rgba(255,255,255,0.32)"
          strokeWidth="1.25"
          strokeDasharray="5 5"
        />
        <line
          x1={padL}
          y1={yLow}
          x2={width - padR}
          y2={yLow}
          stroke="rgba(255,255,255,0.32)"
          strokeWidth="1.25"
          strokeDasharray="5 5"
        />

        {/* Axes */}
        <line
          x1={padL}
          y1={padT}
          x2={padL}
          y2={height - padB}
          stroke="rgba(255,255,255,0.4)"
          strokeWidth="1.25"
        />
        <line
          x1={padL}
          y1={height - padB}
          x2={width - padR}
          y2={height - padB}
          stroke="rgba(255,255,255,0.4)"
          strokeWidth="1.25"
        />

        {/* Center z = 0 line */}
        <line
          x1={xOf(0)}
          y1={padT}
          x2={xOf(0)}
          y2={height - padB}
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1"
        />

        {/* Y axis labels */}
        {[0, tLow, 0.5, tHigh, 1].map((tick, idx) => (
          <text
            key={`${tick}-${idx}`}
            x={padL - 10}
            y={yOf(tick) + 4}
            textAnchor="end"
            fill="#d4d4d8"
            fontSize="12"
            fontFamily="var(--font-mono), monospace"
          >
            {Math.round(tick * 100)}%
          </text>
        ))}

        {/* X axis labels */}
        {[-6, -3, 0, 3, 6].map((z) => (
          <text
            key={z}
            x={xOf(z)}
            y={height - padB + 22}
            textAnchor="middle"
            fill="#d4d4d8"
            fontSize="12"
            fontFamily="var(--font-mono), monospace"
          >
            {z > 0 ? `+${z}` : z}
          </text>
        ))}
        <text
          x={padL + innerW / 2}
          y={height - 8}
          textAnchor="middle"
          fill="#b4b4b8"
          fontSize="12"
        >
          Logit z = w₀ + w₁·s_cnn + w₂·s_freq + w₃·s_depth
        </text>

        {/* S-curve */}
        <polyline
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={points.join(" ")}
        />

        {/* Crosshairs */}
        <line
          x1={px}
          y1={py}
          x2={px}
          y2={height - padB}
          stroke="rgba(255,255,255,0.6)"
          strokeWidth="1.25"
          strokeDasharray="4 4"
        />
        <line
          x1={padL}
          y1={py}
          x2={px}
          y2={py}
          stroke="rgba(255,255,255,0.6)"
          strokeWidth="1.25"
          strokeDasharray="4 4"
        />

        {/* Active point */}
        <circle cx={px} cy={py} r="13" fill="rgba(255,255,255,0.12)" />
        <circle cx={px} cy={py} r="7.5" fill="#0c0d10" stroke="#ffffff" strokeWidth="2" />
        <circle cx={px} cy={py} r="3" fill="#ffffff" />
      </svg>

      {weights && (
        <div className="mt-6 pt-6 border-t border-white/15 grid grid-cols-2 lg:grid-cols-4 gap-5">
          <div>
            <p className="text-[#b4b4b8] text-[12px]">Intercept (w₀)</p>
            <p className="font-mono-num text-[17px] text-white mt-1">
              {weights.intercept.toFixed(3)}
            </p>
          </div>
          <div>
            <p className="text-[#b4b4b8] text-[12px]">CNN (w₁ · s_cnn)</p>
            <p className="font-mono-num text-[17px] text-white mt-1">
              {(weights.w_cnn * scores.cnn).toFixed(2)}
            </p>
            <p className="font-mono-num text-[11px] text-[#9a9a9e] mt-0.5">
              {weights.w_cnn.toFixed(2)} × {scores.cnn.toFixed(2)}
            </p>
          </div>
          <div>
            <p className="text-[#b4b4b8] text-[12px]">FFT (w₂ · s_freq)</p>
            <p className="font-mono-num text-[17px] text-white mt-1">
              {(weights.w_freq * scores.freq).toFixed(2)}
            </p>
            <p className="font-mono-num text-[11px] text-[#9a9a9e] mt-0.5">
              {weights.w_freq.toFixed(2)} × {scores.freq.toFixed(2)}
            </p>
          </div>
          <div>
            <p className="text-[#b4b4b8] text-[12px]">Depth (w₃ · s_depth)</p>
            <p className="font-mono-num text-[17px] text-white mt-1">
              {(weights.w_depth * scores.depth).toFixed(2)}
            </p>
            <p className="font-mono-num text-[11px] text-[#9a9a9e] mt-0.5">
              {weights.w_depth.toFixed(2)} × {scores.depth.toFixed(2)}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
