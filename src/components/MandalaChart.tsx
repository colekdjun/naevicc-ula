import React from "react";
import { LIFE_AREAS, LIFE_AREA_ORDER } from "../lib/lifeAreas";
import { getSortedAreas } from "../lib/engine";
import { LifeAreaSymbol } from "./LifeAreaSymbol";
import type { LifeAreaKey, LifeDeckScores } from "../lib/types";

export interface OverlaySeries {
  name: string;
  scores: LifeDeckScores;
  color: string;
  dashed?: boolean;
}

interface MandalaChartProps {
  scores: LifeDeckScores;
  semuDeltas?: Partial<Record<LifeAreaKey, number>>;
  selectedArea?: LifeAreaKey | null;
  onSelectArea?: (area: LifeAreaKey) => void;
  onClearSelection?: () => void;
  overlays?: OverlaySeries[];
  size?: number;
}

export const MandalaChart: React.FC<MandalaChartProps> = ({
  scores,
  semuDeltas,
  selectedArea,
  onSelectArea,
  onClearSelection,
  overlays,
  size = 440,
}) => {
  const cx = 230;
  const cy = 230;
  const maxR = 140;
  const labelR = 184;

  const sorted = getSortedAreas(scores);
  const topKey = sorted[0]?.key ?? "BIO";
  const midKey = sorted[4]?.key ?? "AEX";
  const lowKey = sorted[sorted.length - 1]?.key ?? "ENV";
  const activeCenterKey =
    selectedArea === null ? undefined : selectedArea ?? (!overlays ? topKey : undefined);

  const getPoint = (index: number, score: number, radiusMax = maxR) => {
    const angle = ((index * 360) / 9 - 90) * (Math.PI / 180);
    const clamped = Math.max(-9, Math.min(9, score));
    const r = ((clamped + 9) / 18) * radiusMax;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const buildPolygonPoints = (targetScores: LifeDeckScores) =>
    LIFE_AREA_ORDER.map((key, idx) => {
      const pt = getPoint(idx, targetScores[key] ?? 6);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    }).join(" ");

  const rings = [-4.5, 0, 4.5, 9];

  return (
    <div className="relative w-full max-w-[460px] mx-auto flex flex-col items-center">
      <svg
        viewBox="0 0 460 460"
        className={`w-full h-auto overflow-visible select-none ${onClearSelection ? "cursor-pointer" : ""}`}
        role="img"
        aria-label="Navax Area Hidup"
        data-testid="navax-svg"
        style={{ maxWidth: size }}
        onClick={() => onClearSelection?.()}
      >
        {rings.map((ring) => {
          const r = ((ring + 9) / 18) * maxR;
          return (
            <circle
              key={ring}
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke={ring === 9 ? "#C4AC82" : ring === 0 ? "#B8A58B" : "#E6DAC8"}
              strokeWidth={ring === 9 ? 1.5 : ring === 0 ? 1.3 : 1.0}
              strokeDasharray={ring === 0 ? "4 4" : undefined}
            />
          );
        })}

        {LIFE_AREA_ORDER.map((key, idx) => {
          const end = getPoint(idx, 9);
          const isSelected = selectedArea === key;
          return (
            <line
              key={key}
              x1={cx}
              y1={cy}
              x2={end.x}
              y2={end.y}
              stroke={isSelected ? "#C4AC82" : "#E6DAC8"}
              strokeWidth={isSelected ? 2 : 1.1}
            />
          );
        })}

        <polygon
          points={buildPolygonPoints(scores)}
          fill="rgba(196, 172, 130, 0.24)"
          stroke="#C4AC82"
          strokeWidth={2.5}
          strokeLinejoin="round"
          className="transition-all duration-300"
        />

        {overlays?.map((series, idx) => (
          <polygon
            key={`${series.name}-${idx}`}
            points={buildPolygonPoints(series.scores)}
            fill={series.color + "1F"}
            stroke={series.color}
            strokeWidth={2.2}
            strokeDasharray={series.dashed ? "6 4" : undefined}
            strokeLinejoin="round"
          />
        ))}

        {LIFE_AREA_ORDER.map((key, idx) => {
          const score = scores[key] ?? 6;
          const pt = getPoint(idx, score);
          const labelPt = getPoint(idx, 9, labelR);
          const meta = LIFE_AREAS[key];
          const semuDelta = Math.round((semuDeltas?.[key] ?? 0) * 10) / 10;
          const hasSemu = Math.abs(semuDelta) >= 0.05;
          const isSelected = selectedArea === key;
          const isTop = !overlays && key === topKey;
          const isLow = !overlays && key === lowKey;
          const isMid = !overlays && !isTop && !isLow && key === midKey;

          return (
            <g key={key}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isSelected ? 6.8 : isTop || isLow || isMid ? 5.8 : 4.2}
                fill={isLow ? "#DC2626" : score < 0 ? "#E07A5F" : "#D4AF37"}
                stroke="#FFFFFF"
                strokeWidth={2}
              />

              <g
                role={onSelectArea ? "button" : undefined}
                tabIndex={onSelectArea ? 0 : undefined}
                aria-label={`${key} (${meta.subtitle}): poin ${score.toFixed(1)}${hasSemu ? `, semu ${semuDelta >= 0 ? "+" : ""}${semuDelta.toFixed(1)}` : ""}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectArea?.(key);
                }}
                onKeyDown={(e) => {
                  if (onSelectArea && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    e.stopPropagation();
                    onSelectArea(key);
                  }
                }}
                className={onSelectArea ? "cursor-pointer focus:outline-none" : undefined}
              >
                <circle
                  cx={labelPt.x}
                  cy={labelPt.y}
                  r={30}
                  fill={isSelected ? "#241F19" : "#FFFFFF"}
                  fillOpacity={0.98}
                  stroke={
                    isSelected
                      ? "#D4AF37"
                      : isTop
                        ? "#D4AF37"
                        : isMid
                          ? "#2F5480"
                          : isLow
                            ? "#DC2626"
                            : "#E6DAC8"
                  }
                  strokeWidth={isSelected ? 2.4 : isTop || isLow || isMid ? 1.8 : 1.2}
                />

                {/* Enlarged area symbol */}
                <LifeAreaSymbol
                  area={key}
                  x={labelPt.x - 12}
                  y={labelPt.y - 25}
                  width={24}
                  height={24}
                  className={isSelected ? "text-[#F5E6B8]" : "text-[#241F19]"}
                  strokeWidth={2.4}
                />

                {/* Blueprint 3-letter abbreviation (BIO, PSY, etc.) */}
                <text
                  x={labelPt.x}
                  y={labelPt.y + 7}
                  textAnchor="middle"
                  fontSize="9.2"
                  fontWeight="700"
                  letterSpacing="0.06em"
                  fill={isSelected ? "#FCF8F2" : "#241F19"}
                >
                  {key}
                </text>
                <text
                  x={labelPt.x}
                  y={labelPt.y + 19.5}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="800"
                  fill={
                    score < 0
                      ? "#E07A5F"
                      : isSelected
                        ? "#F5E6B8"
                        : "#D4AF37"
                  }
                  className="tabular-nums"
                >
                  {score.toFixed(1)}
                </text>

                {hasSemu && (
                  <g>
                    <rect
                      x={labelPt.x - 19}
                      y={labelPt.y + 24.5}
                      width={38}
                      height={13}
                      rx={6}
                      fill="#12100E"
                      stroke="#4ECDC4"
                      strokeWidth={0.9}
                    />
                    <text
                      x={labelPt.x}
                      y={labelPt.y + 33.5}
                      textAnchor="middle"
                      fontSize="8"
                      fontWeight="700"
                      fill="#4ECDC4"
                      className="tabular-nums"
                    >
                      ~{semuDelta >= 0 ? "+" : ""}{semuDelta.toFixed(1)}
                    </text>
                  </g>
                )}
              </g>
            </g>
          );
        })}

        {/* Active Center Hub: clean centered symbol inside circle; abbreviation & score outside circle */}
        {activeCenterKey ? (
          <g data-testid="navax-center-active">
            {(() => {
              const centerScore = scores[activeCenterKey] ?? 6;
              const centerSemu = Math.round((semuDeltas?.[activeCenterKey] ?? 0) * 10) / 10;
              const hasCenterSemu = Math.abs(centerSemu) >= 0.05;
              return (
                <>
                  <circle cx={cx} cy={cy} r={30} fill="#FCF8F2" />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={27}
                    fill="#1C1915"
                    stroke="#D4AF37"
                    strokeWidth={1.8}
                  />
                  <LifeAreaSymbol
                    area={activeCenterKey}
                    x={cx - 15}
                    y={cy - 15}
                    width={30}
                    height={30}
                    className="text-[#F5E6B8]"
                    strokeWidth={2.4}
                  />
                  <g data-testid="navax-center-badge">
                    <rect
                      x={cx - 34}
                      y={cy + 27}
                      width={68}
                      height={20}
                      rx={10}
                      fill="#1C1915"
                      stroke="#D4AF37"
                      strokeWidth={1.3}
                    />
                    <text
                      x={cx - 14}
                      y={cy + 40.5}
                      textAnchor="middle"
                      fontSize="8.8"
                      fontWeight="700"
                      letterSpacing="0.06em"
                      fill="#FCF8F2"
                    >
                      {activeCenterKey}
                    </text>
                    <text
                      x={cx + 14}
                      y={cy + 41}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="800"
                      fill={centerScore < 0 ? "#E07A5F" : "#F5E6B8"}
                      className="tabular-nums"
                    >
                      {centerScore.toFixed(1)}
                    </text>
                  </g>
                  {hasCenterSemu && (
                    <g data-testid="navax-center-semu-badge">
                      <rect
                        x={cx - 24}
                        y={cy + 49}
                        width={48}
                        height={14}
                        rx={7}
                        fill="#12100E"
                        stroke="#4ECDC4"
                        strokeWidth={1}
                      />
                      <text
                        x={cx}
                        y={cy + 58.5}
                        textAnchor="middle"
                        fontSize="8.2"
                        fontWeight="700"
                        fill="#4ECDC4"
                        className="tabular-nums"
                      >
                        ~{centerSemu >= 0 ? "+" : ""}{centerSemu.toFixed(1)}
                      </text>
                    </g>
                  )}
                </>
              );
            })()}
          </g>
        ) : (
          <circle cx={cx} cy={cy} r={4} fill="#241F19" opacity={0.35} />
        )}
      </svg>

      {!overlays && (
        <div
          data-testid="navax-chart-legend"
          className="w-full grid grid-cols-1 sm:grid-cols-3 gap-2 mt-2"
        >
          <div className="p-2.5 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] flex items-center gap-2 min-w-0">
            <span className="w-3 h-3 rounded-full bg-[#C4AC82] shrink-0 shadow-2xs" aria-hidden="true" />
            <div className="min-w-0 text-left">
              <span className="text-xs text-[#7A633A] font-semibold block leading-tight">Kekuatan Utama</span>
              <p className="text-sm sm:text-xs font-bold text-[#241F19] truncate leading-tight mt-0.5">
                {topKey} ({LIFE_AREAS[topKey].subtitle})
              </p>
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] flex items-center gap-2 min-w-0">
            <span className="w-3 h-3 rounded-full bg-[#2F5480] shrink-0 shadow-2xs" aria-hidden="true" />
            <div className="min-w-0 text-left">
              <span className="text-xs text-[#2F5480] font-semibold block leading-tight">Titik Tengah</span>
              <p className="text-sm sm:text-xs font-bold text-[#241F19] truncate leading-tight mt-0.5">
                {midKey} ({LIFE_AREAS[midKey].subtitle})
              </p>
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-[#FEF2F2] border border-[#EF4444]/70 flex items-center gap-2 min-w-0">
            <span className="w-3 h-3 rounded-full bg-[#DC2626] shrink-0 shadow-2xs" aria-hidden="true" />
            <div className="min-w-0 text-left">
              <span className="text-xs text-[#DC2626] font-semibold block leading-tight">Perlu Dirawat</span>
              <p className="text-sm sm:text-xs font-bold text-[#991B1B] truncate leading-tight mt-0.5">
                {lowKey} ({LIFE_AREAS[lowKey].subtitle})
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
