"use client";

import React, { useMemo, useRef, useState } from "react";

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

function formatOdds(z: number): string {
  const odds = Math.exp(Math.max(-10, Math.min(10, z)));
  if (odds >= 100) return `${Math.round(odds)}:1 AI`;
  if (odds >= 10) return `${odds.toFixed(0)}:1 AI`;
  if (odds >= 1) return `${odds.toFixed(1)}:1 AI`;
  const inv = 1 / Math.max(odds, 1e-4);
  if (inv >= 100) return `${Math.round(inv)}:1 Real`;
  if (inv >= 10) return `${inv.toFixed(0)}:1 Real`;
  return `${inv.toFixed(1)}:1 Real`;
}

function zoneLabel(p: number, tLow: number, tHigh: number) {
  if (p <= tLow) return "Likely real";
  if (p >= tHigh) return "Likely AI";
  return "Inconclusive";
}

export default function SigmoidChart({
  probability,
  logitZ,
  tLow,
  tHigh,
  weights,
  scores,
}: SigmoidChartProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverZ, setHoverZ] = useState<number | null>(null);

  const width = 760;
  const height = 296;
  const padL = 56;
  const padR = 26;
  const padT = 26;
  const padB = 48;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const zMin = -7;
  const zMax = 7;

  const xOf = (z: number) =>
    padL + ((Math.max(zMin, Math.min(zMax, z)) - zMin) / (zMax - zMin)) * innerW;
  const yOf = (p: number) => padT + (1 - Math.max(0, Math.min(1, p))) * innerH;

  const { curvePoints, areaPoints } = useMemo(() => {
    const pts: string[] = [];
    for (let i = 0; i <= 140; i++) {
      const z = zMin + (i / 140) * (zMax - zMin);
      const x = padL + ((z - zMin) / (zMax - zMin)) * innerW;
      const y = padT + (1 - sigmoid(z)) * innerH;
      pts.push(`${x.toFixed(2)},${y.toFixed(2)}`);
    }
    const baseY = (padT + innerH).toFixed(2);
    return {
      curvePoints: pts.join(" "),
      areaPoints: `${padL},${baseY} ${pts.join(" ")} ${padL + innerW},${baseY}`,
    };
  }, [innerW, innerH]);

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const el = svgRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * width;
    if (svgX < padL || svgX > width - padR) {
      setHoverZ(null);
      return;
    }
    const z = zMin + ((svgX - padL) / innerW) * (zMax - zMin);
    setHoverZ(z);
  };

  const px = xOf(logitZ);
  const py = yOf(probability);
  const yLow = yOf(tLow);
  const yHigh = yOf(tHigh);
  const yMid = yOf(0.5);

  // Direct callout placement for this image's dot (avoids clipping on either edge)
  const calloutOnLeft = logitZ > 0.5;
  const calloutX = calloutOnLeft ? px - 18 : px + 18;
  const calloutY = probability > 0.85 ? py + 24 : py - 18;

  // Floating tooltip geometry (snapped to curve)
  const tooltipW = 158;
  const tooltipH = 68;
  const hx = hoverZ !== null ? xOf(hoverZ) : 0;
  const hp = hoverZ !== null ? sigmoid(hoverZ) : 0;
  const hy = hoverZ !== null ? yOf(hp) : 0;
  const tx = hx + 16 + tooltipW > width - padR ? hx - tooltipW - 16 : hx + 16;
  const ty = Math.max(padT + 4, Math.min(padT + innerH - tooltipH - 4, hy - tooltipH / 2));

  // Weight decomposition terms with normalized bar widths
  const terms = weights
    ? [
        { label: "Intercept", sub: "w₀ bias", value: weights.intercept },
        {
          label: "CNN",
          sub: `${weights.w_cnn.toFixed(2)} × ${scores.cnn.toFixed(2)}`,
          value: weights.w_cnn * scores.cnn,
        },
        {
          label: "FFT",
          sub: `${weights.w_freq.toFixed(2)} × ${scores.freq.toFixed(2)}`,
          value: weights.w_freq * scores.freq,
        },
        {
          label: "Depth",
          sub: `${weights.w_depth.toFixed(2)} × ${scores.depth.toFixed(2)}`,
          value: weights.w_depth * scores.depth,
        },
      ]
    : [];
  const maxTermAbs = Math.max(1, ...terms.map((t) => Math.abs(t.value)));

  return (
    <div className="w-full border border-white/15 bg-[#0c0d10] p-6 sm:p-7">
      {/* Locked header (never jumps on hover) */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-5">
        <div>
          <p className="text-[12px] font-mono-num text-[#808086] mb-1">
            Logistic fusion curve · p = σ(z)
          </p>
          <h4 className="text-[28px] sm:text-[34px] font-light leading-tight text-white font-mono-num">
            {(probability * 100).toFixed(1)}%
            <span className="ml-3 text-[14px] text-[#9a9a9e] font-normal">
              {zoneLabel(probability, tLow, tHigh)}
            </span>
          </h4>
        </div>

        <div className="flex items-center gap-6">
          <div className="text-left sm:text-right">
            <p className="text-[11px] font-mono-num text-[#808086]">Logit (z)</p>
            <p className="text-[17px] font-mono-num text-white mt-0.5">
              {logitZ >= 0 ? "+" : ""}
              {logitZ.toFixed(3)}
            </p>
          </div>
          <div className="pl-5 border-l border-white/10 text-left sm:text-right">
            <p className="text-[11px] font-mono-num text-[#808086]">Odds ratio</p>
            <p className="text-[17px] font-mono-num text-white mt-0.5">
              {formatOdds(logitZ)}
            </p>
          </div>
        </div>
      </div>

      {/* Interactive SVG Plot */}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block cursor-crosshair touch-none select-none"
        role="img"
        aria-label={`Sigmoid curve plotting logit z=${logitZ.toFixed(2)} to AI probability ${(probability * 100).toFixed(1)}%`}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setHoverZ(null)}
      >
        <defs>
          <linearGradient id="sigmoidAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(255,255,255,0.11)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0.0)" />
          </linearGradient>
        </defs>

        {/* Subtle horizontal reference gridlines */}
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <line
            key={t}
            x1={padL}
            y1={yOf(t)}
            x2={width - padR}
            y2={yOf(t)}
            stroke={t === 0.5 ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.05)"}
            strokeWidth="1"
          />
        ))}

        {/* Inconclusive band */}
        <rect
          x={padL}
          y={yHigh}
          width={innerW}
          height={Math.max(0, yLow - yHigh)}
          fill="rgba(255,255,255,0.055)"
        />

        {/* Direct zone labels inside right edge */}
        <text
          x={width - padR - 8}
          y={padT + 14}
          textAnchor="end"
          fill="rgba(255,255,255,0.34)"
          fontSize="10"
          fontFamily="var(--font-mono), monospace"
        >
          AI ZONE
        </text>
        <text
          x={padL + 10}
          y={yMid + 3.5}
          fill="rgba(255,255,255,0.48)"
          fontSize="10.5"
          fontFamily="var(--font-mono), monospace"
        >
          INCONCLUSIVE ({Math.round(tLow * 100)}–{Math.round(tHigh * 100)}%)
        </text>
        <text
          x={width - padR - 8}
          y={padT + innerH - 8}
          textAnchor="end"
          fill="rgba(255,255,255,0.34)"
          fontSize="10"
          fontFamily="var(--font-mono), monospace"
        >
          REAL ZONE
        </text>

        {/* Threshold dashed lines */}
        <line
          x1={padL}
          y1={yHigh}
          x2={width - padR}
          y2={yHigh}
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="1"
          strokeDasharray="4 5"
        />
        <line
          x1={padL}
          y1={yLow}
          x2={width - padR}
          y2={yLow}
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="1"
          strokeDasharray="4 5"
        />

        {/* Decision boundary z = 0 */}
        <line
          x1={xOf(0)}
          y1={padT}
          x2={xOf(0)}
          y2={height - padB}
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="1"
          strokeDasharray="2 4"
        />

        {/* Axes */}
        <line
          x1={padL}
          y1={padT}
          x2={padL}
          y2={height - padB}
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="1"
        />
        <line
          x1={padL}
          y1={height - padB}
          x2={width - padR}
          y2={height - padB}
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="1"
        />

        {/* Y axis labels */}
        {[0, tLow, 0.5, tHigh, 1].map((tick, idx) => (
          <text
            key={`${tick}-${idx}`}
            x={padL - 10}
            y={yOf(tick) + 3.5}
            textAnchor="end"
            fill="#a1a1a6"
            fontSize="11"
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
            y={height - padB + 20}
            textAnchor="middle"
            fill={z === 0 ? "#d4d4d8" : "#a1a1a6"}
            fontSize="11"
            fontFamily="var(--font-mono), monospace"
          >
            {z > 0 ? `+${z}` : z}
          </text>
        ))}
        <text
          x={padL + innerW / 2}
          y={height - 7}
          textAnchor="middle"
          fill="#808086"
          fontSize="11"
        >
          Logit z = w₀ + w₁·s_cnn + w₂·s_freq + w₃·s_depth
        </text>

        {/* Soft gradient fill under curve */}
        <polygon points={areaPoints} fill="url(#sigmoidAreaGrad)" />

        {/* Primary sigmoid curve */}
        <polyline
          fill="none"
          stroke="#f5f5f4"
          strokeWidth="2.25"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={curvePoints}
        />

        {/* Fixed current-image drop lines */}
        <line
          x1={px}
          y1={py}
          x2={px}
          y2={height - padB}
          stroke="rgba(255,255,255,0.42)"
          strokeWidth="1"
          strokeDasharray="3 4"
        />
        <line
          x1={padL}
          y1={py}
          x2={px}
          y2={py}
          stroke="rgba(255,255,255,0.42)"
          strokeWidth="1"
          strokeDasharray="3 4"
        />

        {/* Direct callout annotation for this image */}
        {hoverZ === null && (
          <g pointerEvents="none">
            <line
              x1={px}
              y1={py}
              x2={calloutX}
              y2={calloutY}
              stroke="rgba(255,255,255,0.4)"
              strokeWidth="1"
            />
            <text
              x={calloutOnLeft ? calloutX - 6 : calloutX + 6}
              y={calloutY + 4}
              textAnchor={calloutOnLeft ? "end" : "start"}
              fill="#f5f5f4"
              fontSize="11"
              fontFamily="var(--font-mono), monospace"
            >
              This image · {(probability * 100).toFixed(1)}%
            </text>
          </g>
        )}

        {/* Fixed current-image dot */}
        <circle cx={px} cy={py} r="11" fill="rgba(255,255,255,0.12)" />
        <circle cx={px} cy={py} r="5.5" fill="#0c0d10" stroke="#f5f5f4" strokeWidth="1.75" />
        <circle cx={px} cy={py} r="2.2" fill="#f5f5f4" />

        {/* Hover crosshair + snapped floating tooltip card */}
        {hoverZ !== null && (
          <g pointerEvents="none">
            <line
              x1={hx}
              y1={padT}
              x2={hx}
              y2={height - padB}
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="1"
            />
            <line
              x1={padL}
              y1={hy}
              x2={width - padR}
              y2={hy}
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="1"
              strokeDasharray="2 3"
            />
            <circle cx={hx} cy={hy} r="4.5" fill="#f5f5f4" />
            <circle cx={hx} cy={hy} r="8.5" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="1" />

            <g transform={`translate(${tx.toFixed(1)}, ${ty.toFixed(1)})`}>
              <rect
                width={tooltipW}
                height={tooltipH}
                rx="4"
                fill="#15161b"
                stroke="rgba(255,255,255,0.24)"
                strokeWidth="1"
              />
              <text
                x="12"
                y="21"
                fill="#f5f5f4"
                fontSize="12.5"
                fontWeight="500"
                fontFamily="var(--font-mono), monospace"
              >
                {(hp * 100).toFixed(1)}% · {zoneLabel(hp, tLow, tHigh)}
              </text>
              <text
                x="12"
                y="40"
                fill="#a1a1a6"
                fontSize="11"
                fontFamily="var(--font-mono), monospace"
              >
                z = {hoverZ >= 0 ? "+" : ""}
                {hoverZ.toFixed(2)}
              </text>
              <text
                x="12"
                y="56"
                fill="#a1a1a6"
                fontSize="11"
                fontFamily="var(--font-mono), monospace"
              >
                Odds: {formatOdds(hoverZ)}
              </text>
            </g>
          </g>
        )}
      </svg>

      {/* Weight terms with proportional mini bars */}
      {terms.length > 0 && (
        <div className="mt-5 pt-5 border-t border-white/10 grid grid-cols-2 lg:grid-cols-4 gap-5">
          {terms.map((term) => {
            const pct = (Math.abs(term.value) / maxTermAbs) * 100;
            return (
              <div key={term.label}>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-[#9a9a9e] text-[11px] font-mono-num">{term.label}</p>
                  <p className="text-[#6e6e74] text-[10px] font-mono-num">{term.sub}</p>
                </div>
                <p className="font-mono-num text-[17px] text-white mt-1">
                  {term.value >= 0 ? "+" : ""}
                  {term.value.toFixed(2)}
                </p>
                <div className="mt-2 h-[2px] w-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full ${term.value >= 0 ? "bg-white" : "bg-white/40"}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
