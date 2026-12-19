import React from "react";
import type { LifeAreaKey } from "../lib/types";

export interface LifeAreaSymbolProps {
  area: LifeAreaKey;
  className?: string;
  strokeWidth?: number;
  x?: number | string;
  y?: number | string;
  width?: number | string;
  height?: number | string;
}

/**
 * Exact geometric symbols matched 1:1 from user's /public/assets/aistudio/icon/icon_*.svg files.
 * SPI rendered directly from the exact vector geometry in icon_SPI.svg.
 */
export const LifeAreaSymbol: React.FC<LifeAreaSymbolProps> = ({
  area,
  className = "w-6 h-6",
  strokeWidth = 2,
  x,
  y,
  width,
  height,
}) => {
  // icon_SPI.svg geometry rendered as stroked vector lines to match the exact thickness of all 8 other symbols
  if (area === "SPI") {
    const spiStroke = strokeWidth * 5.2;
    return (
      <svg
        viewBox="-10 -10 188 232"
        fill="none"
        stroke="currentColor"
        strokeWidth={spiStroke}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
        {...(x !== undefined ? { x } : {})}
        {...(y !== undefined ? { y } : {})}
        {...(width !== undefined ? { width } : {})}
        {...(height !== undefined ? { height } : {})}
      >
        <circle cx="83.8" cy="54.55" r="51.42" />
        <circle cx="83.8" cy="157.4" r="51.42" />
        <polygon points="83.8,26.6 163.2,106 83.8,185.4 4.4,106" />
        <line x1="83.8" y1="26.6" x2="83.8" y2="185.4" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...(x !== undefined ? { x } : {})}
      {...(y !== undefined ? { y } : {})}
      {...(width !== undefined ? { width } : {})}
      {...(height !== undefined ? { height } : {})}
    >
      {/* icon_BIO.svg: Diamond + central circle + 45deg X intersecting circle */}
      {area === "BIO" && (
        <>
          <polygon points="20,3.5 36.5,20 20,36.5 3.5,20" />
          <circle cx="20" cy="20" r="8.2" />
          <line x1="12.2" y1="12.2" x2="27.8" y2="27.8" />
          <line x1="27.8" y1="12.2" x2="12.2" y2="27.8" />
        </>
      )}

      {/* icon_PSY.svg: Diamond + upright inner square + full vertical & horizontal cross */}
      {area === "PSY" && (
        <>
          <polygon points="20,3.5 36.5,20 20,36.5 3.5,20" />
          <rect x="12" y="12" width="16" height="16" />
          <line x1="20" y1="3.5" x2="20" y2="36.5" />
          <line x1="3.5" y1="20" x2="36.5" y2="20" />
        </>
      )}

      {/* icon_INT.svg: Diamond + two intersecting 45deg vesica ellipses */}
      {area === "INT" && (
        <>
          <polygon points="20,3.5 36.5,20 20,36.5 3.5,20" />
          <ellipse cx="20" cy="20" rx="11.2" ry="4.8" transform="rotate(45 20 20)" />
          <ellipse cx="20" cy="20" rx="11.2" ry="4.8" transform="rotate(-45 20 20)" />
        </>
      )}

      {/* icon_AEX.svg: Diamond + center circle (r=5.83) + 4 outer orbital circles centered at diamond edge midpoints */}
      {area === "AEX" && (
        <>
          <polygon points="20,3.5 36.5,20 20,36.5 3.5,20" />
          <circle cx="20" cy="20" r="5.83" />
          <circle cx="11.75" cy="11.75" r="5.83" />
          <circle cx="28.25" cy="11.75" r="5.83" />
          <circle cx="11.75" cy="28.25" r="5.83" />
          <circle cx="28.25" cy="28.25" r="5.83" />
        </>
      )}

      {/* icon_SOC.svg: Diamond + vertical centerline (no horizontal line) + two side-by-side circles */}
      {area === "SOC" && (
        <>
          <polygon points="20,3.5 36.5,20 20,36.5 3.5,20" />
          <line x1="20" y1="3.5" x2="20" y2="36.5" />
          <circle cx="14.2" cy="20" r="5.6" />
          <circle cx="25.8" cy="20" r="5.6" />
        </>
      )}

      {/* icon_ROL.svg: Diamond + large outer circle + small inner circle + center plus */}
      {area === "ROL" && (
        <>
          <polygon points="20,3.5 36.5,20 20,36.5 3.5,20" />
          <circle cx="20" cy="20" r="11.4" />
          <circle cx="20" cy="20" r="5.8" />
          <line x1="20" y1="14.2" x2="20" y2="25.8" />
          <line x1="14.2" y1="20" x2="25.8" y2="20" />
        </>
      )}

      {/* icon_FIN.svg: Outer large circle + inscribed diamond + upright inner square */}
      {area === "FIN" && (
        <>
          <circle cx="20" cy="20" r="16" />
          <polygon points="20,4.2 35.8,20 20,35.8 4.2,20" />
          <rect x="14.6" y="14.6" width="10.8" height="10.8" />
        </>
      )}

      {/* icon_ENV.svg: Diamond + upright inner square + center circle + 4 outer axis ticks */}
      {area === "ENV" && (
        <>
          <polygon points="20,3.5 36.5,20 20,36.5 3.5,20" />
          <rect x="11.8" y="11.8" width="16.4" height="16.4" />
          <circle cx="20" cy="20" r="5.5" />
          <line x1="20" y1="3.5" x2="20" y2="14.5" />
          <line x1="20" y1="25.5" x2="20" y2="36.5" />
          <line x1="3.5" y1="20" x2="14.5" y2="20" />
          <line x1="25.5" y1="20" x2="36.5" y2="20" />
        </>
      )}
    </svg>
  );
};
