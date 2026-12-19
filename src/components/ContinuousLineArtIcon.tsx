import React from "react";
import { AnimatePresence, motion } from "motion/react";
import type { LifeAreaKey } from "../lib/types";

export interface ContinuousLineArtIconProps {
  areaKey: LifeAreaKey;
  className?: string;
  strokeWidth?: number;
  strokeColor?: string;
}

/**
 * Continuous SVG stroke definitions for all 9 Navax areas,
 * matched 1:1 with public/assets/aistudio/icon/icon_*.svg.
 *
 * Connected single-pass icons trace as one unbroken path;
 * naturally nested icons (FIN, ROL) trace as synchronized gap-free closed subpaths
 * so stroke-dasharray never jumps mid-air or leaves broken line gaps.
 */
const NAVAX_CONTINUOUS_PATHS: Record<LifeAreaKey, string[]> = {
  // BIO: Diamond + X diagonals touching diamond edge midpoints (11.75 / 28.25) + centered circle (r=8.2)
  BIO: [
    [
      "M 11.75 11.75 L 20 3.5 L 36.5 20 L 20 36.5 L 3.5 20 L 11.75 11.75",
      "L 28.25 28.25 L 36.5 20 L 28.25 11.75 L 25.8 14.2",
      "A 8.2 8.2 0 1 1 14.2 25.8 A 8.2 8.2 0 1 1 25.8 14.2",
      "L 11.75 28.25",
    ].join(" "),
  ],

  // PSY: Diamond + full cross + upright inner square anchored at diamond edge midpoints
  PSY: [
    [
      "M 20 3.5 L 36.5 20 L 20 36.5 L 3.5 20 L 20 3.5",
      "L 20 36.5 L 3.5 20 L 36.5 20 L 28.25 11.75",
      "L 28.25 28.25 L 11.75 28.25 L 11.75 11.75 L 28.25 11.75",
    ].join(" "),
  ],

  // INT: Diamond + two intersecting 45deg vesica ellipses touching diamond edge midpoints
  INT: [
    [
      "M 11.75 11.75 L 20 3.5 L 36.5 20 L 20 36.5 L 3.5 20 L 11.75 11.75",
      "A 11.67 4.9 45 1 1 28.25 28.25 A 11.67 4.9 45 1 1 11.75 11.75",
      "L 20 3.5 L 28.25 11.75",
      "A 11.67 4.9 -45 1 1 11.75 28.25 A 11.67 4.9 -45 1 1 28.25 11.75",
    ].join(" "),
  ],

  // AEX: Exact icon_AEX.svg — diamond + 4 orbital circles (r=5.83) centered on diamond midpoints + tangent center circle (r=5.83)
  AEX: [
    [
      "M 20 3.5 L 36.5 20 L 20 36.5 L 3.5 20 L 20 3.5",
      "L 24.12 7.63",
      "A 5.83 5.83 0 1 1 32.37 15.88 A 5.83 5.83 0 1 1 24.12 7.63",
      "A 5.83 5.83 0 0 0 24.12 15.88",
      "A 5.83 5.83 0 0 1 24.12 24.12",
      "A 5.83 5.83 0 1 1 32.37 32.37 A 5.83 5.83 0 1 1 24.12 24.12",
      "A 5.83 5.83 0 0 1 15.88 24.12",
      "A 5.83 5.83 0 1 1 7.63 32.37 A 5.83 5.83 0 1 1 15.88 24.12",
      "A 5.83 5.83 0 0 1 15.88 15.88",
      "A 5.83 5.83 0 1 1 7.63 7.63 A 5.83 5.83 0 1 1 15.88 15.88",
      "A 5.83 5.83 0 0 1 24.12 15.88",
    ].join(" "),
  ],

  // SOC: Diamond + vertical centerline + two circles (r=6.3) tangent at center (20,20)
  SOC: [
    [
      "M 20 3.5 L 36.5 20 L 20 36.5 L 3.5 20 L 20 3.5",
      "L 20 20",
      "A 6.3 6.3 0 1 0 7.4 20 A 6.3 6.3 0 1 0 20 20",
      "A 6.3 6.3 0 1 1 32.6 20 A 6.3 6.3 0 1 1 20 20",
      "L 20 36.5",
    ].join(" "),
  ],

  // ROL: Diamond + tangent outer circle (r=11.67), then inner circle (r=5.8) + center plus
  ROL: [
    [
      "M 11.75 11.75 L 20 3.5 L 36.5 20 L 20 36.5 L 3.5 20 L 11.75 11.75",
      "A 11.67 11.67 0 1 1 28.25 28.25 A 11.67 11.67 0 1 1 11.75 11.75",
    ].join(" "),
    "M 20 14.2 A 5.8 5.8 0 1 1 20 25.8 A 5.8 5.8 0 1 1 20 14.2 L 20 25.8",
    "M 14.2 20 L 25.8 20",
  ],

  // FIN: Outer circle (r=16.5) + inscribed diamond touching tips + closed upright inner square (no internal M break)
  FIN: [
    [
      "M 20 3.5 A 16.5 16.5 0 1 1 20 36.5 A 16.5 16.5 0 1 1 20 3.5",
      "L 36.5 20 L 20 36.5 L 3.5 20 L 20 3.5 L 22 5.5",
    ].join(" "),
    "M 14.4 14.4 L 25.6 14.4 L 25.6 25.6 L 14.4 25.6 L 14.4 14.4 L 15.2 14.4",
  ],

  // ENV: Diamond + 4 axis ticks connected to center circle (r=5.5) + inner square anchored on diamond
  ENV: [
    [
      "M 20 3.5 L 36.5 20 L 20 36.5 L 3.5 20 L 20 3.5",
      "L 20 14.5",
      "A 5.5 5.5 0 0 1 25.5 20 L 36.5 20 L 25.5 20",
      "A 5.5 5.5 0 0 1 20 25.5 L 20 36.5 L 20 25.5",
      "A 5.5 5.5 0 0 1 14.5 20 L 3.5 20 L 14.5 20",
      "A 5.5 5.5 0 0 1 20 14.5",
      "L 20 3.5 L 11.75 11.75",
      "L 28.25 11.75 L 28.25 28.25 L 11.75 28.25 L 11.75 11.75",
    ].join(" "),
  ],

  // SPI: Exact icon_SPI.svg geometry — diamond + vertical center axis + 2 circles (r=8.5) tangent at center (20,20)
  SPI: [
    [
      "M 20 6.88 L 33.12 20 L 20 33.12 L 6.88 20 L 20 6.88",
      "L 20 20",
      "A 8.5 8.5 0 1 1 20 3 A 8.5 8.5 0 1 1 20 20",
      "A 8.5 8.5 0 1 1 20 37 A 8.5 8.5 0 1 1 20 20",
      "L 20 33.12",
    ].join(" "),
  ],
};

export const ContinuousLineArtIcon: React.FC<ContinuousLineArtIconProps> = ({
  areaKey,
  className = "w-24 h-24 text-[#241F19]",
  strokeWidth = 2,
  strokeColor = "currentColor",
}) => {
  const paths = NAVAX_CONTINUOUS_PATHS[areaKey] ?? NAVAX_CONTINUOUS_PATHS.BIO;
  const segmentCount = paths.length;

  return (
    <div className={`relative flex items-center justify-center ${className}`}>
      <AnimatePresence mode="wait">
        <motion.svg
          key={areaKey}
          viewBox="0 0 40 40"
          className="w-full h-full overflow-visible"
          fill="none"
          role="img"
          aria-label={`Simbol Garis Navax ${areaKey}`}
        >
          {paths.map((pathData, idx) => {
            const perSegmentDuration =
              segmentCount === 1 ? 3.8 : Math.max(1.2, 3.8 / segmentCount + 0.35);
            const delay = segmentCount === 1 ? 0 : idx * (2.2 / segmentCount);
            return (
              <motion.path
                key={`${areaKey}-${idx}`}
                d={pathData}
                stroke={strokeColor}
                strokeWidth={strokeWidth}
                strokeLinecap="butt"
                strokeLinejoin="round"
                initial={{ pathLength: 0, pathOffset: 0 }}
                animate={{
                  pathLength: 1,
                  pathOffset: 0,
                  transition: {
                    duration: perSegmentDuration,
                    delay,
                    ease: [0.32, 0.04, 0.24, 1],
                  },
                }}
                exit={{
                  pathOffset: 1,
                  transition: {
                    duration: 1.05,
                    ease: [0.65, 0, 0.35, 1],
                  },
                }}
              />
            );
          })}
        </motion.svg>
      </AnimatePresence>
    </div>
  );
};
