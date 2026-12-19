import React from "react";
import { CARD_SAMPLES } from "../lib/lifeAreas";

interface FaceAvatarProps {
  name: string;
  avatarUrl: string | null | undefined;
  sizeClass?: string;
  shapeClass?: string;
  borderClass?: string;
}

// Close-up face focal presets calibrated directly against the 9:16 character artwork
// (characters stand near vertical center y=49%..52%, width ~28%..34% of frame)
const CLOSEUP_FACE_MAP: Record<string, { x: number; y: number; zoom: number }> = {
  jun: { x: 50, y: 49, zoom: 3.1 },
  john_uncle: { x: 50, y: 49, zoom: 3.0 },
  j3rd: { x: 50, y: 49, zoom: 3.05 },
  jeany: { x: 50, y: 49, zoom: 3.0 },
  jrx: { x: 50, y: 49, zoom: 3.0 },
  jan: { x: 50, y: 51.5, zoom: 3.4 },
  jin: { x: 50, y: 49, zoom: 3.0 },
  mystery: { x: 50, y: 50, zoom: 3.0 },
};

export const FaceAvatar: React.FC<FaceAvatarProps> = ({
  name,
  avatarUrl,
  sizeClass = "w-11 h-11",
  shapeClass = "rounded-xl",
  borderClass = "border border-[#C4AC82]",
}) => {
  const cleanUrl = typeof avatarUrl === "string" && avatarUrl.trim() ? avatarUrl.trim() : null;
  const matchedSample = cleanUrl
    ? CARD_SAMPLES.find(
        (s) => s.url === cleanUrl || decodeURI(s.url) === decodeURI(cleanUrl)
      )
    : undefined;
  const focus = matchedSample
    ? CLOSEUP_FACE_MAP[matchedSample.id] ?? { x: 50, y: 49.5, zoom: 3.05 }
    : { x: 50, y: 35, zoom: 1.45 };

  if (cleanUrl) {
    return (
      <div
        data-testid="face-closeup-avatar"
        className={`relative ${sizeClass} ${shapeClass} overflow-hidden ${borderClass} shrink-0 bg-[#F4EBDD]`}
      >
        <img
          src={cleanUrl}
          alt={name || "Profil"}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
          style={{
            objectPosition: `${focus.x}% ${focus.y}%`,
            transformOrigin: `${focus.x}% ${focus.y}%`,
            transform: `scale(${focus.zoom})`,
          }}
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} ${shapeClass} bg-[#1C1915] text-[#C4AC82] flex items-center justify-center font-display text-lg font-bold shrink-0`}
    >
      {(name.trim() || "N")[0].toUpperCase()}
    </div>
  );
};
