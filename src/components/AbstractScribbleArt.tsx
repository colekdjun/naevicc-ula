import React from "react";

interface ScribbleLayerProps {
  className?: string;
}

/**
 * Full-Page Street & Graffiti Scribble (Coretan Urban / Neo-Ekspresionisme)
 * Enhanced large bold brush strokes, oil/watercolor fluid splatters, expressive urban tagging marks,
 * and high-contrast energetic scrawls spanning the full Arccard page background.
 */
export const ArccardFullPageGraffitiScribbles: React.FC<ScribbleLayerProps> = ({
  className = "",
}) => {
  return (
    <svg
      viewBox="0 0 1200 900"
      fill="none"
      aria-hidden="true"
      data-testid="arccard-fullpage-graffiti"
      className={`pointer-events-none select-none absolute inset-0 w-full h-full overflow-visible ${className}`}
      preserveAspectRatio="none"
    >
      <defs>
        {/* Watercolor & Oil Paint Texture Filters */}
        <filter id="oil-blur" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="14" result="blur" />
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="22" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <filter id="brush-stroke" x="-15%" y="-15%" width="130%" height="130%">
          <feTurbulence type="fractalNoise" baseFrequency="0.07" numOctaves="3" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="12" />
        </filter>
      </defs>

      {/* Large Fluid Watercolor / Oil Washes in Background */}
      <g filter="url(#oil-blur)" opacity="0.38">
        <path
          d="M -120 180 C 280 -60, 480 380, 220 700 C -40 1020, 420 1050, 740 840 C 1060 630, 1340 220, 1120 -80 Z"
          fill="#C4AC82"
        />
        <path
          d="M 320 80 C 740 -120, 980 420, 820 780 C 660 1140, 180 840, 80 520 C -20 200, -120 280, 320 80 Z"
          fill="#6992C1"
          opacity="0.7"
        />
        <path
          d="M 580 220 C 980 120, 1240 480, 1080 880 C 920 1280, 380 940, 480 620 C 580 300, 180 320, 580 220 Z"
          fill="#FE5E89"
          opacity="0.5"
        />
      </g>

      {/* Bold Neo-Expressionist Brush Strokes & Urban Graffiti Scribbles */}
      <g filter="url(#brush-stroke)">
        {/* Giant sweeping oil brush slashes */}
        <path
          d="M -80 60 C 200 10, 450 140, 720 70 C 980 0, 1180 160, 1280 100"
          stroke="#241F19"
          strokeWidth="38"
          strokeOpacity="0.14"
          strokeLinecap="round"
        />
        <path
          d="M 10 160 C 300 90, 550 200, 820 150 C 1080 100, 1220 260, 1300 200"
          stroke="#C4AC82"
          strokeWidth="22"
          strokeOpacity="0.6"
          strokeLinecap="round"
        />

        {/* Wild Neo-Expressionist Loop / Graffiti Tag center-right */}
        <path
          d="M 720 200 C 860 90, 1080 340, 940 480 C 800 620, 600 400, 700 260 C 800 120, 1120 460, 1200 300"
          stroke="#FE5E89"
          strokeWidth="16"
          strokeOpacity="0.55"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 740 220 C 840 140, 1020 320, 900 440 C 780 560, 640 380, 720 280"
          stroke="#241F19"
          strokeWidth="8"
          strokeOpacity="0.25"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Heavy Charcoal / Oil Splatter Curves bottom-left & bottom-right */}
        <path
          d="M -30 650 C 200 520, 350 820, 560 710 C 770 600, 900 860, 1220 750"
          stroke="#241F19"
          strokeWidth="28"
          strokeOpacity="0.16"
          strokeLinecap="round"
        />
        <path
          d="M 40 710 C 240 600, 410 880, 620 770 C 830 660, 980 920, 1280 810"
          stroke="#6992C1"
          strokeWidth="14"
          strokeOpacity="0.5"
          strokeLinecap="round"
        />

        {/* Expressive Cross-Hatching & Spray Drips */}
        <path
          d="M 280 280 L 360 420 M 320 270 L 400 410 M 360 260 L 440 400 M 400 250 L 480 390"
          stroke="#C4AC82"
          strokeWidth="9"
          strokeOpacity="0.65"
          strokeLinecap="round"
        />
        <path
          d="M 850 520 L 930 680 M 890 510 L 970 670 M 930 500 L 1010 660"
          stroke="#241F19"
          strokeWidth="12"
          strokeOpacity="0.2"
          strokeLinecap="round"
        />

        {/* Spray Drips & Paint Splashes (Watercolor dots) */}
        <circle cx="460" cy="220" r="20" fill="#C4AC82" opacity="0.7" />
        <circle cx="500" cy="280" r="10" fill="#C4AC82" opacity="0.55" />
        <circle cx="520" cy="330" r="5" fill="#C4AC82" opacity="0.45" />

        <circle cx="860" cy="160" r="26" fill="#FE5E89" opacity="0.6" />
        <circle cx="905" cy="215" r="12" fill="#FE5E89" opacity="0.5" />
        <circle cx="930" cy="255" r="6" fill="#FE5E89" opacity="0.4" />

        <circle cx="220" cy="500" r="22" fill="#6992C1" opacity="0.6" />
        <circle cx="200" cy="555" r="11" fill="#6992C1" opacity="0.45" />
        <circle cx="185" cy="595" r="5" fill="#6992C1" opacity="0.35" />
      </g>
    </svg>
  );
};
