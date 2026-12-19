import React, { useMemo, useRef, useState } from "react";
import { Download, RefreshCw, RotateCcw, Upload, Wand2 } from "lucide-react";
import {
  BACK_CARD_URL,
  CARD_SAMPLES,
  FRAME_BLANK_URL,
  LIFE_AREAS,
  LIFE_AREA_ORDER,
} from "../lib/lifeAreas";
import {
  computeAverageScore,
  computeEnrichedLabels,
  computeInnerStatesSemu,
  encodeShareCode,
  getSortedAreas,
} from "../lib/engine";
import {
  buildCompactCodeLabel,
  formatCardNameplate,
  generateSyncMatrix,
} from "../lib/barcode";
import { LifeAreaSymbol } from "./LifeAreaSymbol";
import type { KeyCardStyle, PotentialKeyProfile } from "../lib/types";

interface KeyCardProps {
  profile: PotentialKeyProfile;
  onUpdateAvatar: (dataUrl: string | null) => void;
  onUpdateAiCard: (dataUrl: string | null) => void;
  onFinalizeCard?: () => void;
  onUnlockEdit?: () => void;
  onCopyShareCode: () => void;
  onZoomBarcode?: () => void;
  onBackNavaxClick?: () => void;
  shareCopied: boolean;
  compact?: boolean;
  showStudioControls?: boolean;
  onEditName?: () => void;
}

const FRAME_PALETTES: Record<
  KeyCardStyle["frame"],
  { border: string; innerGlow: string; plaqueAccent: string }
> = {
  "warm-gold": {
    border: "#C4AC82",
    innerGlow: "rgba(196, 172, 130, 0.28)",
    plaqueAccent: "#F7F7F7",
  },
  "cobalt-clarity": {
    border: "#6992C1",
    innerGlow: "rgba(105, 146, 193, 0.24)",
    plaqueAccent: "#E2ECF7",
  },
  "emerald-grounded": {
    border: "#C4AC82",
    innerGlow: "rgba(196, 172, 130, 0.28)",
    plaqueAccent: "#F7F7F7",
  },
  "rose-heart": {
    border: "#FE5E89",
    innerGlow: "rgba(254, 94, 137, 0.24)",
    plaqueAccent: "#FFE4EC",
  },
  "plum-meaning": {
    border: "#2F5480",
    innerGlow: "rgba(105, 146, 193, 0.24)",
    plaqueAccent: "#E2ECF7",
  },
};

export const KeyCard: React.FC<KeyCardProps> = ({
  profile,
  onUpdateAvatar,
  onUpdateAiCard,
  onFinalizeCard,
  onUnlockEdit,
  onCopyShareCode,
  onZoomBarcode,
  onBackNavaxClick,
  shareCopied,
  compact = false,
  showStudioControls = true,
  onEditName,
}) => {
  const [isFlipped, setIsFlipped] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const sorted = getSortedAreas(profile.lifeDeck);
  const topMeta = LIFE_AREAS[sorted[0]?.key ?? "BIO"];
  const enrichedLabels = useMemo(
    () => computeEnrichedLabels(profile.lifeDeck),
    [profile.lifeDeck]
  );
  const top3Set = useMemo(() => new Set(sorted.slice(0, 3).map((s) => s.key)), [sorted]);
  const avgScore = computeAverageScore(profile.lifeDeck);
  const palette = FRAME_PALETTES[profile.keyCardStyle?.frame] ?? FRAME_PALETTES["warm-gold"];

  const activeArtworkUrl = profile.aiCardDataUrl || profile.avatarDataUrl;
  const matchedSample = !profile.aiCardDataUrl
    ? CARD_SAMPLES.find((s) => s.url === profile.avatarDataUrl)
    : undefined;
  const hasUploadedOrGeneratedImage = Boolean(
    activeArtworkUrl && activeArtworkUrl !== FRAME_BLANK_URL
  );
  // Hilangkan frame default ketika foto diunggah atau karakter terpasang
  const showOverlayFrame = !hasUploadedOrGeneratedImage;
  const hasBakedName = Boolean(matchedSample?.hasBakedName);

  const typedName = profile.name.trim();
  const effectiveName = typedName || matchedSample?.label || "Explorer";
  const nameplate = formatCardNameplate(effectiveName);
  const renderFrontNameplate = !hasBakedName || Boolean(typedName);

  const shareCode = useMemo(() => encodeShareCode(profile), [profile]);
  const shortSyncCode = useMemo(
    () => buildCompactCodeLabel(shareCode, profile.syncCode),
    [shareCode, profile.syncCode]
  );
  const syncMatrix = useMemo(() => generateSyncMatrix(shareCode, 15), [shareCode]);

  const totalSemuSummary = useMemo(() => {
    const { semuDelta: innerSemuMap } = computeInnerStatesSemu(profile.innerStates ?? []);
    let netSemu = 0;
    let activeAxes = 0;
    for (const areaKey of LIFE_AREA_ORDER) {
      const axisSemu = Math.round(((profile.semuLog?.[areaKey] ?? 0) + (innerSemuMap[areaKey] ?? 0)) * 10) / 10;
      if (Math.abs(axisSemu) >= 0.05) {
        netSemu += axisSemu;
        activeAxes += 1;
      }
    }
    const roundedNet = Math.round(netSemu * 10) / 10;
    const avgSemu = Math.round((roundedNet / LIFE_AREA_ORDER.length) * 10) / 10;
    return {
      netSemu: roundedNet,
      avgSemu,
      activeAxes,
    };
  }, [profile.innerStates, profile.semuLog]);

  // Minimalist Navax polygon coordinates for card back (180x180 coordinate space)
  const backNavax = useMemo(() => {
    const cx = 90;
    const cy = 90;
    const maxR = 64;
    const iconR = 76;
    const total = LIFE_AREA_ORDER.length;

    const vertices = LIFE_AREA_ORDER.map((areaKey, idx) => {
      const angle = (Math.PI * 2 * idx) / total - Math.PI / 2;
      const score = profile.lifeDeck[areaKey] ?? 6;
      const ratio = Math.min(1, Math.max(0, (score + 9) / 18));
      return {
        areaKey,
        score,
        px: cx + Math.cos(angle) * maxR * ratio,
        py: cy + Math.sin(angle) * maxR * ratio,
        ix: cx + Math.cos(angle) * iconR,
        iy: cy + Math.sin(angle) * iconR,
      };
    });

    const polygonPoints = vertices.map((v) => `${v.px.toFixed(1)},${v.py.toFixed(1)}`).join(" ");
    const top3Nodes = vertices.filter((v) => top3Set.has(v.areaKey));

    return { cx, cy, maxR, vertices, polygonPoints, top3Nodes };
  }, [profile.lifeDeck, top3Set]);

  const compressUploadedImage = (rawDataUrl: string): Promise<string> =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 1080;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const targetW = Math.max(1, Math.round((img.width || maxSide) * scale));
        const targetH = Math.max(1, Math.round((img.height || maxSide) * scale));
        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL("image/jpeg", 0.88));
      };
      img.onerror = () => resolve(rawDataUrl);
      img.src = rawDataUrl;
    });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === "string") {
        const optimizedDataUrl = await compressUploadedImage(reader.result);
        onUpdateAiCard(null);
        onUpdateAvatar(optimizedDataUrl);
        onFinalizeCard?.();
        void handleGenerateAiCard(optimizedDataUrl);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleDownloadCard = () => {
    const outCanvas = document.createElement("canvas");
    outCanvas.width = 750;
    outCanvas.height = 1334;
    const ctx = outCanvas.getContext("2d");
    if (!ctx) return;

    const drawTextAndExport = () => {
      ctx.fillStyle = "rgba(36, 31, 25, 0.88)";
      ctx.beginPath();
      ctx.roundRect(42, 42, 118, 52, 12);
      ctx.fill();
      ctx.fillStyle = "#F7F7F7";
      ctx.font = "bold 30px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText(avgScore.toFixed(1), 101, 78);

      if (renderFrontNameplate) {
        const nameW = Math.min(560, Math.max(365, 280 + effectiveName.length * 24));
        const nameH = nameplate.isTwoLine ? 156 : 132;
        const startX = 750 - nameW;
        const startY = 1334 - nameH;

        ctx.fillStyle = "#1C1915";
        ctx.strokeStyle = "#C4AC82";
        ctx.lineWidth = 3.8;
        ctx.beginPath();
        ctx.moveTo(startX, 1334);
        ctx.lineTo(startX + 46, startY);
        ctx.lineTo(750, startY);
        ctx.lineTo(750, 1334);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#F7F7F7";
        ctx.textAlign = "center";
        const textCenterX = startX + nameW / 2 + 12;
        if (nameplate.isTwoLine) {
          ctx.font = "bold 28px Georgia, serif";
          ctx.fillText(nameplate.lines[0], textCenterX, startY + 62);
          ctx.fillText(nameplate.lines[1], textCenterX, startY + 104);
        } else {
          ctx.font = "bold 36px Georgia, serif";
          ctx.fillText(nameplate.lines[0], textCenterX, startY + 80);
        }
      }

      const link = document.createElement("a");
      link.download = `naevicc-${effectiveName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
      link.href = outCanvas.toDataURL("image/png");
      link.click();
    };

    const drawFrameIfNeeded = () => {
      if (!showOverlayFrame) {
        drawTextAndExport();
        return;
      }
      const frameImg = new Image();
      frameImg.crossOrigin = "anonymous";
      frameImg.onload = () => {
        ctx.drawImage(frameImg, 0, 0, 750, 1334);
        drawTextAndExport();
      };
      frameImg.onerror = drawTextAndExport;
      frameImg.src = FRAME_BLANK_URL;
    };

    ctx.fillStyle = "#F7F7F7";
    ctx.fillRect(0, 0, 750, 1334);

    if (activeArtworkUrl && activeArtworkUrl !== FRAME_BLANK_URL) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const scale = Math.max(750 / img.width, 1334 / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.drawImage(img, (750 - dw) / 2, (1334 - dh) / 2, dw, dh);
        drawFrameIfNeeded();
      };
      img.onerror = drawFrameIfNeeded;
      img.src = activeArtworkUrl;
    } else {
      drawFrameIfNeeded();
    }
  };

  const handleGenerateAiCard = async (overrideSourceDataUrl?: string | React.MouseEvent) => {
    const resolvedSource =
      typeof overrideSourceDataUrl === "string"
        ? overrideSourceDataUrl
        : profile.avatarDataUrl && profile.avatarDataUrl !== FRAME_BLANK_URL
          ? profile.avatarDataUrl
          : null;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch("/api/keycard/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: aiPrompt,
          name: effectiveName,
          themeLabel: `${topMeta.title} (${enrichedLabels.archetypeTitle})`,
          auraPalette: topMeta.color,
          sourceImageDataUrl: resolvedSource,
        }),
      });
      const rawText = await res.text();
      let data: { imageDataUrl?: string; error?: string; code?: string } = {};
      try {
        data = rawText ? (JSON.parse(rawText) as typeof data) : {};
      } catch {
        data = {};
      }

      if (!res.ok) {
        if (res.status === 413) {
          setAiError("Ukuran foto terlalu besar. Coba pilih foto dengan resolusi lebih ringan.");
          return;
        }
        setAiError(data.error || "Foto terpasang penuh di kartu. Aktifkan API AI untuk gaya karakter.");
        return;
      }
      if (data.imageDataUrl) {
        onUpdateAiCard(data.imageDataUrl);
        onFinalizeCard?.();
      }
    } catch {
      setAiError("Gagal terhubung ke server AI. Pastikan koneksi internet & API aktif.");
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="flex flex-col items-center w-full">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
        aria-label="Unggah foto untuk Arccard"
      />

      {/* Collectible Arccard — exact 9:16 proportion, click anywhere on card to flip */}
      <div
        role="button"
        tabIndex={0}
        data-testid="keycard-flip-surface"
        aria-pressed={isFlipped}
        aria-label={isFlipped ? "Balik ke depan Arccard" : "Balik ke belakang Arccard"}
        onClick={() => setIsFlipped((f) => !f)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setIsFlipped((f) => !f);
          }
        }}
        className={`relative w-full ${compact ? "max-w-[180px] sm:max-w-[240px]" : "max-w-[215px] sm:max-w-[300px]"} aspect-[9/16] select-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C4AC82]/60 rounded-[18px] sm:rounded-[22px]`}
        style={{ perspective: "1000px" }}
      >
        <div
          className="relative w-full h-full transition-transform duration-500"
          style={{
            transformStyle: "preserve-3d",
            transform: isFlipped ? "rotateY(180deg)" : "rotateY(0deg)",
          }}
        >
          {/* FRONT FACE */}
          <div
            className="absolute inset-0 rounded-[18px] sm:rounded-[22px] overflow-hidden bg-[#FCF8F2] shadow-md"
            style={{
              backfaceVisibility: "hidden",
              boxShadow: `0 16px 34px -12px ${palette.innerGlow}, 0 2px 8px rgba(36,31,25,0.12)`,
            }}
          >
            {activeArtworkUrl && activeArtworkUrl !== FRAME_BLANK_URL ? (
              <img
                src={activeArtworkUrl}
                alt={`Arccard ${effectiveName}`}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover"
              />
            ) : (
              <div
                className="absolute inset-0 flex flex-col items-center justify-center p-4 sm:p-6 text-center"
                style={{
                  background: `radial-gradient(circle at 50% 42%, ${palette.innerGlow}, #FCF8F2 74%)`,
                }}
              >
                <LifeAreaSymbol
                  area={topMeta.key}
                  className="w-16 h-16 sm:w-24 sm:h-24 text-[#7A633A] mb-2 sm:mb-3"
                  strokeWidth={1.6}
                />
                <p className="font-display text-base sm:text-lg text-[#241F19]">{enrichedLabels.archetypeTitle}</p>
                <p className="text-[11px] sm:text-xs text-[#786D5C] mt-1">Unggah foto atau pilih contoh</p>
              </div>
            )}

            {/* Auto-style generation overlay while transforming uploaded photo */}
            {aiLoading && (
              <div
                data-testid="keycard-generating-overlay"
                className="absolute inset-0 z-20 bg-[#1C1915]/55 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 text-[#FCF8F2] p-4 text-center pointer-events-none"
              >
                <RefreshCw className="w-6 h-6 animate-spin text-[#C4AC82]" aria-hidden="true" />
                <span className="text-xs font-semibold tracking-wide">
                  Memproses gaya kartu...
                </span>
              </div>
            )}

            {/* Blank Frame Overlay */}
            {showOverlayFrame && (
              <img
                src={FRAME_BLANK_URL}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-fill pointer-events-none"
              />
            )}


            {/* Subtle Top Area Symbol badge */}
            <div
              title={`${topMeta.key} (${topMeta.subtitle})`}
              aria-label={`${topMeta.key} (${topMeta.subtitle})`}
              className="absolute top-2.5 right-2.5 sm:top-3.5 sm:right-3.5 w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-[#1C1915]/85 text-[#C4AC82] flex items-center justify-center pointer-events-none shadow-sm"
            >
              <LifeAreaSymbol area={topMeta.key} className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={2} />
            </div>

            {/* Taller Nameplate Container flush in bottom-right corner */}
            {renderFrontNameplate ? (
              <div
                data-testid="keycard-name-container"
                onClick={(e) => {
                  if (onEditName) {
                    e.stopPropagation();
                    onEditName();
                  }
                }}
                className={`absolute bottom-0 right-0 flex items-center justify-end ${
                  onEditName ? "pointer-events-auto cursor-pointer" : "pointer-events-none"
                }`}
                style={{
                  width: `${Math.min(86, Math.max(50, 40 + effectiveName.length * 3.6))}%`,
                  height: nameplate.isTwoLine ? "12.8%" : "10.6%",
                }}
              >
                <svg
                  viewBox="0 0 468.5 104.8"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full pointer-events-none select-none"
                >
                  <g transform="matrix(1,0,0,1,-1223.758426,-3054.91689)">
                    <g transform="matrix(1,0,0,1.269911,939.096342,1829.385066)">
                      <g transform="matrix(0.938272,0,0,1.028302,50.296296,-27.354611)">
                        <path
                          d="M251.783,1046.171C268.197,1046.171 283.655,1040.622 293.513,1031.192L342.711,984.126C354.292,973.048 372.451,966.53 391.734,966.53L750,966.53L750,1046.171L251.783,1046.171Z"
                          fill="#1C1915"
                          stroke="#C4AC82"
                          strokeWidth="3.3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </g>
                    </g>
                  </g>
                </svg>
                <div
                  data-testid="keycard-name"
                  className="relative z-10 w-full h-full flex flex-col items-center justify-center pl-4 sm:pl-6 pr-2 sm:pr-3 text-center"
                >
                  {nameplate.lines.map((line, i) => (
                    <span
                      key={`${line}-${i}`}
                      className={`font-display font-bold text-[#F5E6B8] hover:text-[#FFE79A] block whitespace-nowrap transition-colors ${
                        nameplate.isTwoLine
                          ? "text-[12px] sm:text-[14.5px] leading-[1.08]"
                          : "text-[15px] sm:text-[18px] leading-none"
                      }`}
                    >
                      {line}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <span
                className="sr-only"
                data-testid="keycard-name"
                onClick={(e) => {
                  if (onEditName) {
                    e.stopPropagation();
                    onEditName();
                  }
                }}
              >
                {effectiveName}
              </span>
            )}
          </div>

          {/* BACK FACE — Exact same 9:16 dimensions as front face */}
          <div
            data-testid="keycard-back-face"
            className="absolute inset-0 w-full h-full rounded-[18px] sm:rounded-[22px] overflow-hidden bg-[#1C1915] text-[#F7F7F7] shadow-md p-3 sm:p-5"
            style={{
              backfaceVisibility: "hidden",
              transform: "rotateY(180deg)",
            }}
          >
            <img
              src={BACK_CARD_URL}
              alt="Bagian belakang Arccard"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
            />

            {/* Top Row: Navax label only + Top Right Score Badge matching Navax label */}
            <div className="absolute top-0 right-0 px-3.5 py-2 rounded-bl-2xl bg-[#12100E] text-right tabular-nums shrink-0 shadow-2xs z-20">
              <span
                className={`font-display text-xl sm:text-2xl font-bold leading-none block ${
                  avgScore < 0 ? "text-[#E07A5F]" : "text-[#F5E6B8]"
                }`}
              >
                {avgScore.toFixed(1)}
              </span>
              {totalSemuSummary.activeAxes > 0 && (
                <span
                  title={`Total Semu ${totalSemuSummary.activeAxes} sumbu aktif: ${totalSemuSummary.netSemu >= 0 ? "+" : ""}${totalSemuSummary.netSemu.toFixed(1)}`}
                  className="block text-[9px] font-mono font-bold text-[#4ECDC4] leading-tight mt-0.5"
                >
                  ~{totalSemuSummary.avgSemu > 0 ? "+" : ""}
                  {totalSemuSummary.avgSemu.toFixed(1)}
                </span>
              )}
            </div>

            <div className="absolute top-3 sm:top-5 left-3 sm:left-5 right-16 sm:right-20 z-10 flex items-center justify-between text-[10px] sm:text-[11px] text-[#F7F7F7]/85">
              <span className="font-display tracking-wider uppercase">Navax</span>
            </div>

            {/* Dead-Center: Interactive Navax Polygon — clicks scroll down to Navax section */}
            <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
              <div
                role="button"
                tabIndex={isFlipped ? 0 : -1}
                aria-label="Lihat detail Navax di bawah"
                title="Klik untuk lihat detail Navax"
                onClick={(e) => {
                  if (!isFlipped) return;
                  e.stopPropagation();
                  onBackNavaxClick?.();
                }}
                onKeyDown={(e) => {
                  if (!isFlipped) return;
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    onBackNavaxClick?.();
                  }
                }}
                className={`relative ${compact ? "w-20 h-20 sm:w-24 sm:h-24" : "w-24 h-24 sm:w-36 sm:h-36"} rounded-full transition-transform ${
                  isFlipped
                    ? "pointer-events-auto cursor-pointer hover:scale-[1.04] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C4AC82]"
                    : "pointer-events-none"
                }`}
                data-testid="back-card-navax"
              >
                <svg
                  viewBox="0 0 180 180"
                  className="w-full h-full overflow-visible"
                  aria-label={`Grafik Navax tiga aspek tertinggi: ${backNavax.top3Nodes
                    .map((n) => `${n.areaKey} (${LIFE_AREAS[n.areaKey].subtitle})`)
                    .join(", ")}`}
                >
                  {/* Bipolar rings: +9.0 outer perimeter & 0.0 dashed zero ring */}
                  <circle
                    cx={backNavax.cx}
                    cy={backNavax.cy}
                    r={backNavax.maxR}
                    fill="none"
                    stroke="rgba(196, 172, 130, 0.36)"
                    strokeWidth="1"
                  />
                  <circle
                    cx={backNavax.cx}
                    cy={backNavax.cy}
                    r={backNavax.maxR * 0.5}
                    fill="none"
                    stroke="rgba(245, 230, 184, 0.5)"
                    strokeWidth="1.1"
                    strokeDasharray="3 3"
                    data-testid="back-navax-zero-ring"
                  />
                  {backNavax.top3Nodes.map((node) => (
                    <line
                      key={`ray-${node.areaKey}`}
                      x1={backNavax.cx}
                      y1={backNavax.cy}
                      x2={node.ix}
                      y2={node.iy}
                      stroke="rgba(245, 230, 210, 0.28)"
                      strokeWidth="1.2"
                      strokeDasharray="2 3"
                    />
                  ))}
                  <polygon
                    points={backNavax.polygonPoints}
                    fill="rgba(212, 175, 55, 0.22)"
                    stroke="#D4AF37"
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                  />
                  {backNavax.vertices.map((v) => (
                    <circle
                      key={`dot-${v.areaKey}`}
                      cx={v.px}
                      cy={v.py}
                      r={top3Set.has(v.areaKey) ? 3.2 : 2.2}
                      fill={v.score < 0 ? "#E07A5F" : "#D4AF37"}
                      stroke="#12100E"
                      strokeWidth="0.9"
                    />
                  ))}
                  <circle cx={backNavax.cx} cy={backNavax.cy} r="2.5" fill="#F5E6B8" />
                </svg>

                {backNavax.top3Nodes.map((node) => (
                  <div
                    key={node.areaKey}
                    data-testid={`back-top3-icon-${node.areaKey}`}
                    title={`${node.areaKey} (${LIFE_AREAS[node.areaKey].subtitle}): ${(profile.lifeDeck[node.areaKey] ?? 6).toFixed(1)}`}
                    aria-label={`${node.areaKey} (${LIFE_AREAS[node.areaKey].subtitle}): ${(profile.lifeDeck[node.areaKey] ?? 6).toFixed(1)}`}
                    style={{
                      left: `${(node.ix / 180) * 100}%`,
                      top: `${(node.iy / 180) * 100}%`,
                    }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-[#12100E]/95 border border-[#C4AC82]/75 flex items-center justify-center shadow-sm"
                  >
                    <LifeAreaSymbol
                      area={node.areaKey}
                      className="w-4 h-4 sm:w-5 sm:h-5 text-[#FCF8F2]"
                      strokeWidth={2.2}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Bottom: QR Matrix + Name + Short Sync Code + Copy Action */}
            <div className="absolute bottom-3 sm:bottom-5 left-3 sm:left-5 right-3 sm:right-5 z-10 space-y-1.5 sm:space-y-2">
              <div className="flex items-center gap-2 sm:gap-3 p-2 sm:p-2.5 rounded-xl bg-[#12100E]/92 border border-[#C4AC82]/45">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onZoomBarcode?.();
                  }}
                  aria-label="Perbesar barcode sync kartu"
                  className="p-1 sm:p-1.5 rounded-lg bg-[#1C1915] border border-[#C4AC82]/45 hover:border-[#C4AC82] shrink-0 cursor-zoom-in transition-colors"
                >
                  <svg
                    viewBox={`0 0 ${syncMatrix.length} ${syncMatrix.length}`}
                    className="w-11 h-11 sm:w-16 sm:h-16"
                    data-testid="back-card-qr"
                    role="img"
                    aria-label={`QR Code Sync ${shortSyncCode}`}
                  >
                    {syncMatrix.map((row, r) =>
                      row.map((filled, c) =>
                        filled ? (
                          <rect
                            key={`${r}-${c}`}
                            x={c}
                            y={r}
                            width="0.9"
                            height="0.9"
                            rx="0.12"
                            fill="#FCF8F2"
                          />
                        ) : null
                      )
                    )}
                  </svg>
                </button>

                <div className="min-w-0 flex-1 text-left">
                  <p className="font-display text-sm sm:text-base text-[#FCF8F2] leading-tight truncate">
                    {effectiveName}
                  </p>
                  <p className="text-[10px] sm:text-[11px] text-[#E6DAC8] tabular-nums truncate mt-0.5">
                    {enrichedLabels.archetypeTitle} · {avgScore.toFixed(1)}
                  </p>
                  <p className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-[#C4AC82] tabular-nums mt-0.5 sm:mt-1 truncate">
                    {shortSyncCode}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCopyShareCode();
                }}
                className="w-full py-2 sm:py-2.5 px-3 rounded-xl bg-[#C4AC82] hover:bg-[#AD9468] border border-[#C4AC82] text-[#241F19] text-xs font-bold transition-colors min-h-[36px] sm:min-h-[40px] cursor-pointer"
              >
                <span>{shareCopied ? "Kode ARC Tersalin!" : "Salin Kode ARC"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Primary Card Controls — adapted grid on mobile, balanced row on desktop */}
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center sm:justify-center gap-2 mt-4 w-full max-w-[320px] sm:max-w-[300px]">
        {showStudioControls && (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 text-sm sm:text-xs font-semibold rounded-xl sm:rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-[#241F19] hover:bg-[#F4EBDD] transition-colors min-h-[44px] sm:min-h-[40px] cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{profile.avatarDataUrl ? "Ganti Foto" : "Unggah Foto"}</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleDownloadCard}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 text-sm sm:text-xs font-semibold rounded-xl sm:rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-[#241F19] hover:bg-[#F4EBDD] transition-colors min-h-[44px] sm:min-h-[40px] cursor-pointer whitespace-nowrap"
          aria-label="Unduh gambar Arccard"
        >
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Unduh</span>
        </button>

        <button
          type="button"
          data-testid="flip-card-btn"
          onClick={() => setIsFlipped((f) => !f)}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 text-sm sm:text-xs font-semibold rounded-xl sm:rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-[#241F19] hover:bg-[#F4EBDD] transition-colors min-h-[44px] sm:min-h-[40px] cursor-pointer whitespace-nowrap"
          aria-label={isFlipped ? "Lihat depan kartu" : "Lihat belakang kartu"}
        >
          <RotateCcw className="w-4 h-4 text-[#7A633A] shrink-0" aria-hidden="true" />
          <span>{isFlipped ? "Depan" : "Belakang"}</span>
        </button>

        {!showStudioControls && onUnlockEdit && (
          <button
            type="button"
            data-testid="unlock-edit-card-btn"
            onClick={onUnlockEdit}
            className="col-span-2 sm:col-span-1 inline-flex items-center justify-center px-3.5 py-2.5 sm:py-2 text-sm sm:text-xs font-semibold rounded-xl sm:rounded-lg border border-[#E6DAC8] bg-[#FCF8F2] text-[#5C5243] hover:bg-[#F4EBDD] min-h-[44px] sm:min-h-[40px] cursor-pointer whitespace-nowrap"
          >
            Ubah Kartu
          </button>
        )}
      </div>

      {/* Surface auto-upload generation note when locked */}
      {!showStudioControls && aiError && (
        <p className="mt-2.5 w-full max-w-[320px] sm:max-w-[300px] text-sm sm:text-[11px] text-[#7A633A] bg-[#F4EBDD] border border-[#C4AC82]/60 rounded-lg p-2.5 text-left">
          {aiError}
        </p>
      )}

      {/* Studio Kustomisasi & Finalisasi (hidden once card is finalized) */}
      {showStudioControls && (
        <div className="mt-3 w-full max-w-[320px] sm:max-w-[300px] space-y-2.5">
          <div className="p-3.5 rounded-xl bg-[#FFFFFF] border border-[#E6DAC8] space-y-2.5 text-left">
            <input
              id="ai-card-prompt"
              type="text"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              aria-label="Deskripsi gaya kartu"
              placeholder="Deskripsi gaya kartu..."
              className="w-full px-3.5 py-2.5 text-base sm:text-xs rounded-xl sm:rounded-lg border border-[#E6DAC8] bg-[#FCF8F2] text-[#241F19] placeholder:text-[#786D5C] focus:outline-none focus:ring-2 focus:ring-[#C4AC82]/40 min-h-[44px] sm:min-h-[38px]"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleGenerateAiCard()}
                disabled={aiLoading}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 text-sm sm:text-xs font-semibold rounded-xl sm:rounded-lg bg-[#C4AC82] hover:bg-[#AD9468] disabled:opacity-60 text-[#241F19] transition-colors min-h-[44px] sm:min-h-[40px] cursor-pointer"
              >
                {aiLoading ? (
                  <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Wand2 className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{aiLoading ? "Memproses..." : "Buat Kartu"}</span>
              </button>
              {profile.aiCardDataUrl && (
                <button
                  type="button"
                  onClick={() => onUpdateAiCard(null)}
                  className="px-3 py-2.5 sm:py-2 text-sm sm:text-xs rounded-xl sm:rounded-lg border border-[#E6DAC8] text-[#5C5243] hover:bg-[#F4EBDD] min-h-[44px] sm:min-h-[40px] cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
            {aiError && (
              <p className="text-sm sm:text-[11px] text-[#7A633A] bg-[#F4EBDD] border border-[#C4AC82]/60 rounded-lg p-2">
                {aiError}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
