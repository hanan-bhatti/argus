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
  const width = 680;
  const height = 280;
  const padL = 52;
  const padR = 24;
  const padT = 22;
  const padB = 42;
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
    <div className="w-full">
      <div className="border border-black bg-white p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-6">
          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#6d6d6d] mb-2">
              Logistic Regression Fusion · Sigmoid Curve
            </p>
            <h3 className="text-[28px] sm:text-[34px] font-light leading-[1.1] text-black">
              p = σ(z) = {(probability * 100).toFixed(1)}%
            </h3>
          </div>
          <p className="text-[12px] font-mono text-[#6d6d6d]">
            z = {logitZ >= 0 ? "+" : ""}
            {logitZ.toFixed(3)}
          </p>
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
            fill="#f2f2f2"
          />
          <text
            x={padL + 10}
            y={(yHigh + yLow) / 2 + 4}
            fill="#6d6d6d"
            fontSize="10"
            letterSpacing="0.08em"
          >
            INCONCLUSIVE BAND ({Math.round(tLow * 100)}% – {Math.round(tHigh * 100)}%)
          </text>

          {/* Threshold lines */}
          <line
            x1={padL}
            y1={yHigh}
            x2={width - padR}
            y2={yHigh}
            stroke="#9a9a9a"
            strokeWidth="1"
            strokeDasharray="4 4"
          />
          <line
            x1={padL}
            y1={yLow}
            x2={width - padR}
            y2={yLow}
            stroke="#9a9a9a"
            strokeWidth="1"
            strokeDasharray="4 4"
          />

          {/* Axes */}
          <line x1={padL} y1={padT} x2={padL} y2={height - padB} stroke="#000000" strokeWidth="1" />
          <line
            x1={padL}
            y1={height - padB}
            x2={width - padR}
            y2={height - padB}
            stroke="#000000"
            strokeWidth="1"
          />

          {/* Center z = 0 line */}
          <line
            x1={xOf(0)}
            y1={padT}
            x2={xOf(0)}
            y2={height - padB}
            stroke="#e5e5e5"
            strokeWidth="1"
          />

          {/* Y axis labels */}
          {[0, tLow, 0.5, tHigh, 1].map((tick, idx) => (
            <text
              key={`${tick}-${idx}`}
              x={padL - 8}
              y={yOf(tick) + 3}
              textAnchor="end"
              fill="#6d6d6d"
              fontSize="10"
            >
              {tick.toFixed(2)}
            </text>
          ))}

          {/* X axis labels */}
          {[-6, -3, 0, 3, 6].map((z) => (
            <text
              key={z}
              x={xOf(z)}
              y={height - padB + 18}
              textAnchor="middle"
              fill="#6d6d6d"
              fontSize="10"
            >
              {z > 0 ? `+${z}` : z}
            </text>
          ))}
          <text
            x={padL + innerW / 2}
            y={height - 6}
            textAnchor="middle"
            fill="#6d6d6d"
            fontSize="10"
            letterSpacing="0.06em"
          >
            LOGIT z = w₀ + w₁·s_cnn + w₂·s_freq + w₃·s_depth
          </text>

          {/* S-curve */}
          <polyline
            fill="none"
            stroke="#000000"
            strokeWidth="1.75"
            points={points.join(" ")}
          />

          {/* Active point crosshairs */}
          <line
            x1={px}
            y1={py}
            x2={px}
            y2={height - padB}
            stroke="#000000"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <line
            x1={padL}
            y1={py}
            x2={px}
            y2={py}
            stroke="#000000"
            strokeWidth="1"
            strokeDasharray="3 3"
          />

          {/* Current image point */}
          <circle cx={px} cy={py} r="7" fill="#ffffff" stroke="#000000" strokeWidth="1.5" />
          <circle cx={px} cy={py} r="3" fill="#000000" />
        </svg>

        {weights && (
          <div className="mt-6 pt-5 border-t border-black/15 grid grid-cols-2 sm:grid-cols-4 gap-4 text-[12px]">
            <div>
              <p className="text-[#6d6d6d] text-[11px]">Intercept w₀</p>
              <p className="font-mono text-black mt-0.5">{weights.intercept.toFixed(3)}</p>
            </div>
            <div>
              <p className="text-[#6d6d6d] text-[11px]">CNN (w₁ · s_cnn)</p>
              <p className="font-mono text-black mt-0.5">
                {weights.w_cnn.toFixed(2)} · {scores.cnn.toFixed(2)} ={" "}
                {(weights.w_cnn * scores.cnn).toFixed(2)}
              </p>
            </div>
            <div>
              <p className="text-[#6d6d6d] text-[11px]">FFT (w₂ · s_freq)</p>
              <p className="font-mono text-black mt-0.5">
                {weights.w_freq.toFixed(2)} · {scores.freq.toFixed(2)} ={" "}
                {(weights.w_freq * scores.freq).toFixed(2)}
              </p>
            </div>
            <div>
              <p className="text-[#6d6d6d] text-[11px]">Depth (w₃ · s_depth)</p>
              <p className="font-mono text-black mt-0.5">
                {weights.w_depth.toFixed(2)} · {scores.depth.toFixed(2)} ={" "}
                {(weights.w_depth * scores.depth).toFixed(2)}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
