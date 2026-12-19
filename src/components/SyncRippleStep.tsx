import React, { useRef, useState } from "react";
import {
  ArrowRight,
  Bell,
  Clock,
  Feather,
  Lock,
  Orbit,
  RefreshCw,
  Trash2,
  User,
  UserCheck,
  UserMinus,
  Waves,
  X,
} from "lucide-react";
import {
  COMPANION_PRESETS,
  LIFE_AREAS,
  LIFE_AREA_ORDER,
  RELATIONSHIP_LENSES,
} from "../lib/lifeAreas";
import {
  computeAverageScore,
  computeEnrichedLabels,
  computeMoveAndHold,
  computePerAreaRippleShifts,
  computeSyncAndRipple,
  decodeShareCode,
  getSortedAreas,
  resolveRelationshipConfig,
} from "../lib/engine";
import { MandalaChart, type OverlaySeries } from "./MandalaChart";
import { LifeAreaSymbol } from "./LifeAreaSymbol";
import { DescriptionDropdown } from "./DescriptionDropdown";
import { FaceAvatar } from "./FaceAvatar";
import { StepSubHeader } from "./StepSubHeader";
import type {
  AppStep,
  LifeAreaKey,
  LifeDeckScores,
  MoveHoldPerspective,
  PotentialKeyProfile,
  RelationshipLens,
} from "../lib/types";

export interface ArcPreviewData {
  name: string;
  syncCode: string;
  avatarUrl: string | null;
  lifeDeck: LifeDeckScores;
}

interface SyncRippleStepProps {
  profile: PotentialKeyProfile;
  onChangeCount: (count: number) => void;
  onChangeLens: (lens: RelationshipLens) => void;
  onUpdateCustomRelationship?: (label: string, areas: LifeAreaKey[]) => void;
  onUpdatePerson: (
    index: number,
    updater: { name?: string; avatarUrl?: string | null; areaKey?: LifeAreaKey; score?: number }
  ) => void;
  onRemovePerson: (index: number) => void;
  onApplyPresetToSlot: (index: number, presetId: string) => void;
  onRequestArcSyncIn: (index: number, preview: ArcPreviewData) => void;
  onLookupArcProfile?: (rawCode: string) => ArcPreviewData | null;
  onLookupArcProfileAsync?: (rawCode: string) => Promise<ArcPreviewData | null>;
  onToggleRippleApplied: (analysis: {
    synergyScore: number;
    moveDelta: number;
    holdDelta: number;
    summary: string;
  }) => void;
  onSendSyncInvite?: (companionName: string) => void;
  onOpenMoveAndHold: (perspective: MoveHoldPerspective) => void;
  onGoToStep: (step: AppStep) => void;
}

interface FastInsightData {
  headline: string;
  summary: string;
  actionStep: string;
  watchOut: string;
}

export const SyncRippleStep: React.FC<SyncRippleStepProps> = ({
  profile,
  onChangeCount,
  onChangeLens,
  onUpdateCustomRelationship,
  onUpdatePerson,
  onRemovePerson,
  onApplyPresetToSlot,
  onRequestArcSyncIn,
  onLookupArcProfile,
  onLookupArcProfileAsync,
  onToggleRippleApplied,
  onSendSyncInvite,
  onOpenMoveAndHold,
  onGoToStep,
}) => {
  const [shareInputs, setShareInputs] = useState<Record<number, string>>({});
  const [shareErrors, setShareErrors] = useState<Record<number, string | null>>({});
  const [loadedPreviews, setLoadedPreviews] = useState<Record<number, ArcPreviewData | null>>({});
  const [editingSlot, setEditingSlot] = useState<number>(-1);
  const [showThreePlusPopup, setShowThreePlusPopup] = useState(false);

  const [aiSyncInsight, setAiSyncInsight] = useState<FastInsightData | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const rippleSectionRef = useRef<HTMLDivElement>(null);
  const effectSyncSectionRef = useRef<HTMLElement>(null);

  const allSlots = profile.ripplePeople.filter((p) => p.isSynced);
  const acceptedCompanions = allSlots.filter((p) => p.syncStatus !== "pending");
  const pendingCompanions = allSlots.filter((p) => p.syncStatus === "pending");
  const neededCompanions = profile.rippleCount === 1 ? 0 : profile.rippleCount - 1;
  const isMultiActive =
    profile.rippleCount > 1 && acceptedCompanions.length >= neededCompanions;

  const analysis = computeSyncAndRipple(
    profile,
    acceptedCompanions,
    profile.rippleCount,
    profile.relationshipLens
  );

  const moveWithoutRipple = computeMoveAndHold({ ...profile, rippleApplied: false });
  const moveWithRipple = computeMoveAndHold(
    { ...profile, rippleApplied: true },
    { moveDelta: analysis.moveDelta, holdDelta: analysis.holdDelta }
  );

  const overlayPalette = [
    "#6992C1",
    "#FE5E89",
    "#C4AC82",
    "#2F5480",
    "#A61B44",
    "#7A633A",
    "#241F19",
  ];

  const overlays: OverlaySeries[] = isMultiActive
    ? acceptedCompanions.slice(0, neededCompanions).map((comp, idx) => ({
        name: comp.name || `Rekan ${idx + 1}`,
        scores: comp.lifeDeck,
        color: overlayPalette[idx % overlayPalette.length],
        dashed: idx >= 1,
      }))
    : [];

  const handleLoadCodePreview = async (slotIdx: number) => {
    const raw = shareInputs[slotIdx] ?? "";
    const lookedUp = onLookupArcProfileAsync
      ? await onLookupArcProfileAsync(raw)
      : onLookupArcProfile
        ? onLookupArcProfile(raw)
        : null;
    if (lookedUp) {
      setShareErrors((prev) => ({ ...prev, [slotIdx]: null }));
      setLoadedPreviews((prev) => ({ ...prev, [slotIdx]: lookedUp }));
      return;
    }

    const decoded = decodeShareCode(raw);
    if (!decoded) {
      setShareErrors((prev) => ({
        ...prev,
        [slotIdx]: "Kode tidak valid. Tempel Kode ARC (arc1: atau ARC-NAMA-KODE) dari Arccard atau Profil.",
      }));
      return;
    }
    setShareErrors((prev) => ({ ...prev, [slotIdx]: null }));
    setLoadedPreviews((prev) => ({
      ...prev,
      [slotIdx]: {
        name: decoded.name,
        syncCode: decoded.syncCode || raw.trim().toUpperCase(),
        avatarUrl: null,
        lifeDeck: decoded.lifeDeck,
      },
    }));
  };

  const handleGenerateSyncAi = async () => {
    if (!isMultiActive) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch("/api/insights/fast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contextType: "sync",
          payload: {
            lens: resolveRelationshipConfig(
            profile.relationshipLens,
            profile.customRelationshipLabel,
            profile.customRelationshipAreas
          ).label,
            participantCount: profile.rippleCount,
            user: { name: profile.name || "Kamu", lifeDeck: profile.lifeDeck },
            companions: acceptedCompanions.slice(0, neededCompanions),
            synergyScore: analysis.synergyScore,
            baseResonance: analysis.baseResonance,
            plusPoints: analysis.plusPoints,
            minusPoints: analysis.minusPoints,
            moveDelta: analysis.moveDelta,
            holdDelta: analysis.holdDelta,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error || "Analisis dinamika belum bisa dimuat saat ini.");
        return;
      }
      setAiSyncInsight(data.insight);
    } catch {
      setAiError("Gagal menghubungi server untuk Co÷sync.");
    } finally {
      setAiLoading(false);
    }
  };

  const slotIndices =
    profile.rippleCount >= 2
      ? Array.from({ length: Math.min(7, profile.rippleCount - 1) }, (_, i) => i)
      : [];

  return (
    <div className="space-y-8">
      {/* Sticky Step 4 Sub-Header */}
      <StepSubHeader
        title="Co÷sync"
        prevLabel="Vec-Hold"
        onPrev={() =>
          onOpenMoveAndHold(isMultiActive && profile.rippleApplied ? "combined" : "self")
        }
        nextLabel="C·naiang"
        onNext={() => onGoToStep(5)}
      />

      {/* Mode Controls: Individu (1) / 2 Orang / 3+ Orang + Lensa Hubungan */}
      <div className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-4 sm:p-6 space-y-4">
        <DescriptionDropdown
          label="Tentang Co÷sync"
          testId="cosync-desc-dropdown"
          tone="warm"
        >
          <p>
            Bandingkan peta Navax dengan pasangan, teman, atau rekan melalui Kode ARC untuk melihat titik saling mengisi, pergeseran ruang gerak, serta riak interaksi dalam berbagai lensa hubungan.
          </p>
        </DescriptionDropdown>
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-2">
            <p className="text-base sm:text-xs font-semibold text-[#5C5243]">Jumlah Orang</p>
            <div className="inline-flex flex-wrap p-1 rounded-xl bg-[#F4EBDD] gap-1 w-full sm:w-auto" data-testid="sync-count-toggle">
              <button
                type="button"
                data-testid="sync-count-1"
                onClick={() => onChangeCount(1)}
                className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-lg text-base sm:text-xs font-semibold min-h-[46px] sm:min-h-[40px] cursor-pointer whitespace-nowrap ${
                  profile.rippleCount === 1
                    ? "bg-[#241F19] text-[#FCF8F2]"
                    : "text-[#5C5243] hover:text-[#241F19]"
                }`}
              >
                <User className="w-5 h-5" aria-hidden="true" />
                <span>Individu</span>
              </button>
              <button
                type="button"
                data-testid="sync-count-2"
                onClick={() => onChangeCount(2)}
                className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-lg text-base sm:text-xs font-semibold min-h-[46px] sm:min-h-[40px] cursor-pointer whitespace-nowrap ${
                  profile.rippleCount === 2
                    ? "bg-[#241F19] text-[#FCF8F2]"
                    : "text-[#5C5243] hover:text-[#241F19]"
                }`}
              >
                <Orbit className="w-5 h-5" aria-hidden="true" />
                <span>2 Orang</span>
              </button>
              <button
                type="button"
                data-testid="sync-count-3"
                onClick={() => {
                  setShowThreePlusPopup(true);
                }}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-lg text-base sm:text-xs font-semibold min-h-[46px] sm:min-h-[40px] cursor-pointer whitespace-nowrap text-[#5C5243] hover:text-[#241F19]"
              >
                <Orbit className="w-5 h-5" aria-hidden="true" />
                <span>3+ Orang</span>
              </button>
            </div>
          </div>

          {/* Hubungan Selector (disabled visual cue in Individu mode) */}
          <div className={`space-y-2.5 flex-1 ${profile.rippleCount === 1 ? "opacity-55" : ""}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-base sm:text-xs font-semibold text-[#5C5243]" data-testid="hubungan-heading">
                Hubungan
              </p>
              {profile.rippleCount === 1 && (
                <span className="text-sm sm:text-[11px] text-[#786D5C]">
                  Pilih 2 Orang untuk membuka Hubungan
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-2" data-testid="hubungan-options">
              {RELATIONSHIP_LENSES.map((lens) => {
                const active = profile.relationshipLens === lens.id;
                const displayTitle =
                  lens.id === "custom" && profile.customRelationshipLabel?.trim()
                    ? profile.customRelationshipLabel.trim()
                    : lens.label;
                return (
                  <button
                    key={lens.id}
                    type="button"
                    data-testid={`hubungan-opt-${lens.id}`}
                    disabled={profile.rippleCount === 1}
                    aria-pressed={active}
                    onClick={() => onChangeLens(lens.id)}
                    className={`p-3 rounded-xl border text-left transition-colors min-h-[68px] sm:min-h-[54px] ${
                      profile.rippleCount === 1 ? "cursor-not-allowed" : "cursor-pointer"
                    } ${
                      active
                        ? "bg-[#241F19] text-[#FCF8F2] border-[#241F19]"
                        : "bg-[#FCF8F2] text-[#241F19] border-[#E6DAC8] hover:bg-[#F4EBDD]"
                    }`}
                  >
                    <p className="text-base sm:text-xs font-semibold leading-snug">{displayTitle}</p>
                    <p
                      className={`text-xs sm:text-[11px] mt-1 sm:mt-0.5 leading-snug ${
                        active ? "text-[#E6DAC8]" : "text-[#786D5C]"
                      }`}
                    >
                      {lens.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>

            {profile.relationshipLens === "custom" && profile.rippleCount >= 2 && (
              <div
                data-testid="custom-hubungan-panel"
                className="p-3.5 rounded-xl bg-[#FCF8F2] border border-[#C4AC82] space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <label
                    htmlFor="custom-hubungan-input"
                    className="text-base sm:text-xs font-semibold text-[#241F19] shrink-0"
                  >
                    Nama Hubungan:
                  </label>
                  <input
                    id="custom-hubungan-input"
                    data-testid="custom-hubungan-input"
                    type="text"
                    maxLength={40}
                    value={profile.customRelationshipLabel ?? ""}
                    onChange={(e) =>
                      onUpdateCustomRelationship?.(
                        e.target.value,
                        profile.customRelationshipAreas ?? []
                      )
                    }
                    placeholder="Contoh: Adik, Klien Utama..."
                    className="flex-1 px-3 py-2 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-xs text-[#241F19] placeholder:text-[#786D5C] focus:outline-none focus:ring-2 focus:ring-[#C4AC82]/35 min-h-[42px]"
                  />
                </div>
                <div className="space-y-1.5">
                  <p className="text-sm sm:text-[11px] text-[#5C5243]">
                    Area prioritas hubungan ini (maks 4):
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {LIFE_AREA_ORDER.map((areaKey) => {
                      const currentAreas = profile.customRelationshipAreas ?? [];
                      const selected = currentAreas.includes(areaKey);
                      return (
                        <button
                          key={areaKey}
                          type="button"
                          data-testid={`custom-area-${areaKey}`}
                          aria-pressed={selected}
                          onClick={() => {
                            const next = selected
                              ? currentAreas.filter((k) => k !== areaKey)
                              : currentAreas.length < 4
                                ? [...currentAreas, areaKey]
                                : [...currentAreas.slice(1), areaKey];
                            onUpdateCustomRelationship?.(
                              profile.customRelationshipLabel ?? "",
                              next
                            );
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm sm:text-[11px] font-semibold border cursor-pointer transition-colors min-h-[38px] sm:min-h-0 ${
                            selected
                              ? "bg-[#241F19] text-[#FCF8F2] border-[#241F19]"
                              : "bg-[#FFFFFF] text-[#5C5243] border-[#E6DAC8] hover:bg-[#F4EBDD]"
                          }`}
                        >
                          <LifeAreaSymbol area={areaKey} className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          <span>{LIFE_AREAS[areaKey].subtitle}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sync Lewat Kode ARC atau Simulasi — Positioned at Top */}
      <section
        aria-label="Sync Lewat Kode ARC atau Simulasi"
        data-testid="manual-sync-panel"
        className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-4 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl sm:text-xl text-[#241F19]">Sync Lewat Kode ARC atau Simulasi</h2>
          </div>
        </div>

        {profile.rippleCount === 1 ? (
          <div className="p-4 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] flex flex-wrap items-center justify-between gap-3">
            <p className="text-[18px] sm:text-xs text-[#5C5243] leading-relaxed">
              Mode <strong>Individu</strong> aktif. Pilih <strong>2 Orang</strong> untuk Co÷sync.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onChangeCount(2)}
                className="px-4 py-2.5 sm:py-2 rounded-xl bg-[#241F19] hover:bg-[#383028] text-[#FCF8F2] text-base sm:text-xs font-semibold min-h-[46px] sm:min-h-[38px] cursor-pointer"
              >
                Mode 2 Orang
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowThreePlusPopup(true);
                }}
                className="px-4 py-2.5 sm:py-2 rounded-xl border border-[#E6DAC8] bg-[#FFFFFF] hover:bg-[#F4EBDD] text-[#241F19] text-base sm:text-xs font-semibold min-h-[46px] sm:min-h-[38px] cursor-pointer"
              >
                3+ Orang
              </button>
            </div>
          </div>
        ) : (
          <div className={`grid grid-cols-1 ${profile.rippleCount >= 3 ? "lg:grid-cols-2" : ""} gap-5`}>
            {slotIndices.map((slotIdx) => {
              const person = allSlots[slotIdx];
              const preview = loadedPreviews[slotIdx];
              const isPendingArc = Boolean(person && person.syncStatus === "pending");
              const previewToDisplay = preview ?? (isPendingArc && person ? {
                name: person.name,
                syncCode: person.syncCode || "",
                avatarUrl: person.avatarUrl,
                lifeDeck: person.lifeDeck,
              } : null);

              return (
                <div
                  key={slotIdx}
                  className="p-4 rounded-2xl bg-[#FCF8F2] border border-[#E6DAC8] space-y-4"
                >
                  {/* Case 1: Accepted Companion */}
                  {person && !isPendingArc ? (
                    <>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <FaceAvatar
                            name={person.name || `Rekan ${slotIdx + 1}`}
                            avatarUrl={person.avatarUrl}
                            sizeClass="w-12 h-12 sm:w-11 sm:h-11"
                            shapeClass="rounded-xl"
                            borderClass="border-[#C4AC82]"
                          />
                          <div className="min-w-0 flex-1">
                            <label htmlFor={`companion-name-${slotIdx}`} className="sr-only">
                              Nama Rekan {slotIdx + 1}
                            </label>
                            <input
                              id={`companion-name-${slotIdx}`}
                              type="text"
                              value={person.name}
                              onChange={(e) => onUpdatePerson(slotIdx, { name: e.target.value })}
                              className="font-display text-xl sm:text-lg text-[#241F19] bg-transparent border-b border-[#C4AC82] focus:border-[#241F19] focus:outline-none w-full"
                            />
                            <p className="text-sm sm:text-[11px] text-[#786D5C] mt-0.5">
                              Rekan {slotIdx + 1} {person.roleTag ? `· ${person.roleTag}` : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              onOpenMoveAndHold(
                                slotIdx === 0
                                  ? "partner_b"
                                  : slotIdx === 1
                                    ? "partner_c"
                                    : "combined"
                              )
                            }
                            className="px-3.5 py-2 sm:px-2.5 sm:py-1.5 rounded-lg bg-[#F4EBDD] hover:bg-[#E6DAC8] text-sm sm:text-[11px] font-semibold text-[#241F19] cursor-pointer whitespace-nowrap min-h-[42px] sm:min-h-0"
                          >
                            Cek Gerak
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSlot(editingSlot === slotIdx ? -1 : slotIdx)}
                            className="px-3.5 py-2 sm:px-2.5 sm:py-1.5 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-sm sm:text-xs font-medium text-[#241F19] hover:bg-[#F4EBDD] cursor-pointer whitespace-nowrap min-h-[42px] sm:min-h-0"
                          >
                            {editingSlot === slotIdx ? "Tutup" : "Poin"}
                          </button>
                          <button
                            type="button"
                            data-testid={`unsync-person-btn-${slotIdx}`}
                            aria-label={`Un-Sync ${person.name}`}
                            onClick={() => onRemovePerson(slotIdx)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 sm:px-2.5 sm:py-1.5 rounded-lg border border-[#FE5E89]/45 bg-[#FE5E89]/12 hover:bg-[#FE5E89]/22 text-sm sm:text-[11px] font-semibold text-[#A61B44] cursor-pointer whitespace-nowrap min-h-[42px] sm:min-h-0"
                          >
                            <UserMinus className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                            <span>Un-Sync</span>
                          </button>
                        </div>
                      </div>

                      {editingSlot === slotIdx && (() => {
                        const companionMetrics = computeMoveAndHold({
                          ...profile,
                          name: person.name,
                          lifeDeck: person.lifeDeck,
                          actionDrivers: {},
                          containerMeasures: {},
                        });
                        return (
                          <div className="space-y-3 pt-2 border-t border-[#E6DAC8]">
                            {/* Poin Vec-Hold Rekan */}
                            <div className="grid grid-cols-2 gap-2.5 p-3 rounded-xl bg-[#F4EBDD] border border-[#E6DAC8]">
                              <div className="flex items-center justify-between">
                                <div>
                                  <span className="text-xs sm:text-[11px] text-[#786D5C] font-medium block">
                                    Daya Gerak
                                  </span>
                                  <span className="text-sm sm:text-xs font-semibold text-[#241F19]">
                                    Dorongan Aksi
                                  </span>
                                </div>
                                <span className="font-display text-xl sm:text-lg font-bold text-[#A61B44] tabular-nums">
                                  {companionMetrics.effectiveMove.toFixed(1)}
                                </span>
                              </div>

                              <div className="flex items-center justify-between pl-2 border-l border-[#E6DAC8]">
                                <div>
                                  <span className="text-xs sm:text-[11px] text-[#786D5C] font-medium block">
                                    Ruang Tampung
                                  </span>
                                  <span className="text-sm sm:text-xs font-semibold text-[#241F19]">
                                    Batas Tenang
                                  </span>
                                </div>
                                <span className="font-display text-xl sm:text-lg font-bold text-[#2F5480] tabular-nums">
                                  {companionMetrics.effectiveHold.toFixed(1)}
                                </span>
                              </div>
                            </div>

                            {/* 9 Aspek Navax (Tanpa Slider, Bersih & Terbaca) */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              {LIFE_AREA_ORDER.map((areaKey) => (
                                <div
                                  key={areaKey}
                                  className="flex items-center justify-between p-3 rounded-xl bg-[#FFFFFF] border border-[#E6DAC8]"
                                >
                                  <span className="inline-flex items-center gap-2 min-w-0 pr-1">
                                    <LifeAreaSymbol
                                      area={areaKey}
                                      className="w-5 h-5 text-[#5C5243] shrink-0"
                                    />
                                    <span className="text-base sm:text-xs font-semibold text-[#241F19] truncate">
                                      {LIFE_AREAS[areaKey].title}
                                    </span>
                                  </span>
                                  <span className="font-display text-lg sm:text-sm font-bold text-[#241F19] tabular-nums shrink-0">
                                    {(person.lifeDeck[areaKey] ?? 6).toFixed(1)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })()}
                    </>
                  ) : previewToDisplay ? (
                    /* Case 2: Loaded Preview OR Pending co÷sync (hides full 9 scores until accepted!) */
                    (() => {
                      const enriched = computeEnrichedLabels(previewToDisplay.lifeDeck);
                      const previewAvg = computeAverageScore(previewToDisplay.lifeDeck);
                      return (
                        <div
                          data-testid={`arc-preview-card-${slotIdx}`}
                          className="p-4 rounded-xl bg-[#1C1915] text-[#FCF8F2] border border-[#C4AC82]/55 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <FaceAvatar
                                name={previewToDisplay.name || "Rekan"}
                                avatarUrl={previewToDisplay.avatarUrl}
                                sizeClass="w-14 h-14 sm:w-12 sm:h-12"
                                shapeClass="rounded-xl"
                                borderClass="border-[#C4AC82]/60"
                              />
                              <div className="min-w-0">
                                <p className="font-display text-xl sm:text-lg text-[#FFFFFF] truncate">
                                  {previewToDisplay.name}
                                </p>
                                <p className="text-sm sm:text-[11px] text-[#6992C1] font-mono truncate">
                                  {previewToDisplay.syncCode}
                                </p>
                              </div>
                            </div>
                            <div className="text-right tabular-nums shrink-0">
                              <span className="font-display text-2xl font-bold text-[#FE5E89]">
                                {previewAvg.toFixed(1)}
                              </span>
                              <span className="text-xs sm:text-[10px] text-[#C4AC82] block">Rata-rata</span>
                            </div>
                          </div>

                          {/* Single Dynamic Navax Label — 9 Navax scores remain hidden */}
                          <div
                            data-testid={`arc-preview-labels-${slotIdx}`}
                            className="flex flex-wrap items-center gap-2"
                          >
                            <span className="px-2.5 py-1 rounded-lg text-sm sm:text-[11px] font-semibold border bg-[#C4AC82]/25 text-[#FCF8F2] border-[#C4AC82]/55">
                              {enriched.archetypeTitle}
                            </span>
                          </div>

                          <p className="text-sm sm:text-[11px] text-[#C4AC82] flex items-center gap-1.5">
                            <Lock className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#6992C1] shrink-0" aria-hidden="true" />
                            <span>
                              Rincian 9 poin Navax tersembunyi hingga Co÷sync disetujui.
                            </span>
                          </p>

                          {isPendingArc ? (
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#5C5243]/40">
                              <span
                                data-testid={`pending-sync-badge-${slotIdx}`}
                                className="inline-flex items-center gap-1.5 text-sm sm:text-xs font-semibold text-[#6992C1]"
                              >
                                <Clock className="w-4 h-4" aria-hidden="true" />
                                <span>Menunggu Persetujuan</span>
                              </span>
                              <button
                                type="button"
                                data-testid={`unsync-person-btn-${slotIdx}`}
                                onClick={() => onRemovePerson(slotIdx)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#5C5243] hover:bg-[#2E2821] text-sm sm:text-xs font-semibold text-[#FCF8F2] cursor-pointer min-h-[42px] sm:min-h-0"
                              >
                                <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                                <span>Batalkan</span>
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#5C5243]/40">
                              <button
                                type="button"
                                data-testid="arc-sync-in-btn"
                                onClick={() => {
                                  onRequestArcSyncIn(slotIdx, previewToDisplay);
                                  setLoadedPreviews((prev) => ({ ...prev, [slotIdx]: null }));
                                  setShareInputs((prev) => ({ ...prev, [slotIdx]: "" }));
                                }}
                                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FE5E89] hover:bg-[#f04b77] text-[#241F19] text-sm sm:text-xs font-bold min-h-[44px] sm:min-h-[38px] cursor-pointer"
                              >
                                <UserCheck className="w-4 h-4" aria-hidden="true" />
                                <span>Co÷sync</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setLoadedPreviews((prev) => ({ ...prev, [slotIdx]: null }))
                                }
                                className="px-4 py-2.5 rounded-xl border border-[#5C5243] hover:bg-[#2E2821] text-sm sm:text-xs font-semibold text-[#FCF8F2] min-h-[44px] sm:min-h-[38px] cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })()
                  ) : (
                    /* Case 3: Empty Slot */
                    <div className="space-y-1">
                      <p className="font-display text-xl sm:text-lg text-[#241F19]">
                        Slot Rekan {slotIdx + 1} (Kosong)
                      </p>
                    </div>
                  )}

                  {/* Preset Quick Picks */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm sm:text-[11px] font-medium text-[#786D5C] mr-1">Pilih Rekan Simulasi:</span>
                    {COMPANION_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setLoadedPreviews((prev) => ({ ...prev, [slotIdx]: null }));
                          onApplyPresetToSlot(slotIdx, preset.id);
                        }}
                        className="px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-lg bg-[#FFFFFF] border border-[#E6DAC8] hover:bg-[#F4EBDD] text-sm sm:text-xs text-[#241F19] cursor-pointer min-h-[40px] sm:min-h-0"
                      >
                        {preset.name}
                      </button>
                    ))}
                  </div>

                  {shareErrors[slotIdx] && (
                    <p className="text-sm sm:text-xs text-[#A61B44]">{shareErrors[slotIdx]}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Main View: Personal Mode vs Inactive Sync State vs Active Accepted Sync */}
      {profile.rippleCount === 1 ? (
        <div
          data-testid="sync-personal-view"
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          <div className="lg:col-span-6 bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[20px] sm:text-xl text-[#241F19]">Navax Individu</h2>
              <span className="text-sm sm:text-xs font-semibold text-[#7A633A]">Mode Individu</span>
            </div>
            <MandalaChart scores={profile.lifeDeck} />
          </div>

          <div className="lg:col-span-6 bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-4 sm:p-6 space-y-4">
            <h2 className="font-display text-[20px] sm:text-xl text-[#241F19]">
              Fokus Mandiri · {profile.name.trim() || "Kamu"}
            </h2>
            <p className="text-base sm:text-sm text-[#5C5243] leading-relaxed">
              Saat ini kamu berada di mode <strong>Individu</strong> tanpa perbandingan rekan. Kamu
              bisa langsung melanjutkan ke Vec-Hold untuk menghitung langkahmu sendiri,
              atau pilih mode <strong>2 Orang</strong> untuk mengirim Co÷sync atau mencoba simulasi.
            </p>
            <div className="flex flex-wrap gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => onOpenMoveAndHold("self")}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#241F19] hover:bg-[#383028] text-[#FCF8F2] text-base sm:text-xs font-semibold min-h-[46px] sm:min-h-[42px] cursor-pointer"
              >
                <span>Vec-Hold</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onChangeCount(2)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#E6DAC8] bg-[#FCF8F2] hover:bg-[#F4EBDD] text-[#241F19] text-base sm:text-xs font-semibold min-h-[46px] sm:min-h-[42px] cursor-pointer"
              >
                <Orbit className="w-4 h-4 text-[#2F5480]" aria-hidden="true" />
                <span>2 Orang</span>
              </button>
            </div>
          </div>
        </div>
      ) : !isMultiActive ? (
        <div
          data-testid="sync-inactive-state"
          className="bg-[#FFFFFF] border border-dashed border-[#C4AC82] rounded-2xl p-6 sm:p-8 text-center space-y-4"
        >
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F4EBDD] border border-[#E6DAC8] flex items-center justify-center">
            <Lock className="w-7 h-7 text-[#5C5243]" aria-hidden="true" />
          </div>
          <div className="max-w-lg mx-auto space-y-1.5">
            <h2 className="font-display text-2xl text-[#241F19]">
              {pendingCompanions.length > 0
                ? "Menunggu Persetujuan Co÷sync"
                : `Sync ${profile.rippleCount} Orang Belum Aktif`}
            </h2>
            <p className="text-base sm:text-sm text-[#5C5243] leading-relaxed">
              {pendingCompanions.length > 0
                ? `Permintaan Co÷sync sudah dikirim ke ${pendingCompanions[0]?.name}.`
                : `Belum ada rekan tersinkron (${acceptedCompanions.length}/${neededCompanions}). Muat Kode ARC di atas atau pilih simulasi.`}
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] text-sm sm:text-xs font-medium text-[#5C5243]">
            <Orbit className="w-4 h-4 text-[#2F5480]" aria-hidden="true" />
            <span>Overlay Navax menunggu Co÷sync aktif</span>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl sm:text-xl text-[#241F19]">Overlay Navax</h2>
              <span
                data-testid="overlay-sync-status"
                className="font-display text-lg sm:text-base font-bold text-[#7A633A]"
              >
                Saling Mengisi
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-4 pb-2 border-b border-[#E6DAC8] text-sm sm:text-xs text-[#5C5243]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-1 bg-[#C4AC82] rounded-full inline-block" aria-hidden="true" />
                <strong>{profile.name.trim() || "Kamu"}</strong>
              </span>
              {overlays.map((series, idx) => (
                <span key={`${series.name}-${idx}`} className="inline-flex items-center gap-1.5">
                  <span
                    className="w-3.5 h-1 rounded-full inline-block"
                    style={{ backgroundColor: series.color }}
                    aria-hidden="true"
                  />
                  <strong>{series.name}</strong>
                </span>
              ))}
            </div>

            <MandalaChart scores={profile.lifeDeck} overlays={overlays} />
          </div>

          <div className="lg:col-span-6 space-y-5">
            <div className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-4 sm:p-6 space-y-4">
              <div>
                <h2 className="font-display text-2xl sm:text-xl text-[#241F19]">{analysis.headlineIndonesian}</h2>
                <p className="text-base sm:text-sm text-[#5C5243] mt-1.5 leading-relaxed">
                  {analysis.dynamicsIndonesian}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5 p-3.5 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] text-center tabular-nums">
                <div>
                  <span className="text-xs sm:text-[11px] text-[#786D5C] block">Poin Dasar</span>
                  <span className="font-display text-xl sm:text-lg font-bold text-[#241F19]">
                    {analysis.baseResonance}%
                  </span>
                </div>
                <div>
                  <span className="text-xs sm:text-[11px] text-[#7A633A] block">+ Penguat</span>
                  <span className="font-display text-xl sm:text-lg font-bold text-[#7A633A]">
                    +{analysis.plusPoints}%
                  </span>
                </div>
                <div>
                  <span className="text-xs sm:text-[11px] text-[#A61B44] block">- Gesekan</span>
                  <span className="font-display text-xl sm:text-lg font-bold text-[#A61B44]">
                    -{analysis.minusPoints}%
                  </span>
                </div>
              </div>

              <div className="space-y-2" data-testid="sync-ledger">
                <p className="text-base sm:text-xs font-semibold text-[#5C5243]">Rincian Dinamika (+ / -)</p>
                {analysis.ledger.length > 0 ? (
                  <div className="space-y-2">
                    {analysis.ledger.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-start justify-between gap-3 p-3 sm:p-2.5 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] text-base sm:text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#241F19]">{item.title}</p>
                          <p className="text-sm sm:text-[11px] text-[#5C5243] mt-0.5 leading-snug">{item.detail}</p>
                        </div>
                        <span
                          className={`font-display text-base sm:text-sm font-bold tabular-nums shrink-0 ${
                            item.sign === "+" ? "text-[#7A633A]" : "text-[#A61B44]"
                          }`}
                        >
                          {item.sign}
                          {item.points}%
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="p-3 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] text-base sm:text-xs text-[#5C5243]">
                    Poin cukup seimbang tanpa penguat atau gesekan tambahan.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E6DAC8]">
                <div className="p-3.5 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8]">
                  <p className="text-sm sm:text-xs font-semibold text-[#7A633A]">Titik Temu Kuat</p>
                  <p className="text-base sm:text-xs text-[#241F19] mt-1 leading-relaxed">
                    {analysis.sharedStrengths.length > 0
                      ? analysis.sharedStrengths.map((k) => LIFE_AREAS[k].title).join(", ")
                      : "Belum ada area yang sama-sama tinggi; manfaatkan saling melengkapi."}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8]">
                  <p className="text-sm sm:text-xs font-semibold text-[#A61B44]">Area Perlu Dijaga</p>
                  <p className="text-base sm:text-xs text-[#241F19] mt-1 leading-relaxed">
                    {analysis.frictionWatchouts.length > 0
                      ? analysis.frictionWatchouts.map((k) => LIFE_AREAS[k].title).join(", ")
                      : "Tidak ada gesekan menonjol saat ini."}
                  </p>
                </div>
              </div>

              {/* Ripple Effect Simulator */}
              <div
                ref={rippleSectionRef}
                className="p-4 rounded-xl bg-[#F4EBDD] border border-[#C4AC82] space-y-3"
              >
                <div>
                  <h3 className="font-display text-xl sm:text-lg text-[#241F19]">Dampak Ripple ke Vec-Hold</h3>
                  <p className="text-base sm:text-xs text-[#5C5243] mt-0.5 leading-relaxed">{analysis.rippleSummaryIndonesian}</p>
                </div>

                <div className="grid grid-cols-2 gap-3 text-base sm:text-xs bg-[#FFFFFF] p-3.5 rounded-xl border border-[#E6DAC8] tabular-nums">
                  <div>
                    <span className="text-sm sm:text-xs text-[#786D5C] block">Daya Gerak</span>
                    <span className="font-semibold text-[#241F19]">
                      {moveWithoutRipple.effectiveMove.toFixed(1)} →{" "}
                      <span className="text-[#A61B44]">{moveWithRipple.effectiveMove.toFixed(1)}</span>
                    </span>
                  </div>
                  <div>
                    <span className="text-sm sm:text-xs text-[#786D5C] block">Ruang Tampung</span>
                    <span className="font-semibold text-[#241F19]">
                      {moveWithoutRipple.effectiveHold.toFixed(1)} →{" "}
                      <span className="text-[#2F5480]">{moveWithRipple.effectiveHold.toFixed(1)}</span>
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="ripple-simulate-btn"
                    onClick={() => {
                      onToggleRippleApplied({
                        synergyScore: analysis.synergyScore,
                        moveDelta: analysis.moveDelta,
                        holdDelta: analysis.holdDelta,
                        summary: analysis.headlineIndonesian,
                      });
                      window.requestAnimationFrame(() => {
                        effectSyncSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                      });
                    }}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-base sm:text-xs font-semibold min-h-[46px] sm:min-h-[42px] cursor-pointer transition-colors ${
                      profile.rippleApplied
                        ? "bg-[#6992C1] hover:bg-[#5780AF] text-[#241F19]"
                        : "bg-[#241F19] hover:bg-[#383028] text-[#FCF8F2]"
                    }`}
                  >
                    <Waves className="w-5 h-5" aria-hidden="true" />
                    <span>
                      {profile.rippleApplied ? "Ripple Aktif (Lepas)" : "Terapkan Ripple"}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="open-combined-move-btn"
                    onClick={() => onOpenMoveAndHold("combined")}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#C4AC82] bg-[#FFFFFF] text-base sm:text-xs font-semibold text-[#241F19] hover:bg-[#FCF8F2] min-h-[46px] sm:min-h-[42px] cursor-pointer"
                  >
                    <span>Vec-Hold Bersama</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={handleGenerateSyncAi}
                  disabled={aiLoading}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#E6DAC8] bg-[#FCF8F2] hover:bg-[#F4EBDD] text-base sm:text-xs font-semibold text-[#241F19] min-h-[46px] sm:min-h-[40px] cursor-pointer"
                >
                  {aiLoading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Feather className="w-4 h-4 text-[#7A633A]" aria-hidden="true" />
                  )}
                  <span>{aiLoading ? "Menganalisis..." : "Baca Dinamika"}</span>
                </button>

                {aiError && (
                  <p className="mt-2 text-base sm:text-xs text-[#A61B44] bg-[#FE5E89]/12 border border-[#FE5E89]/40 rounded-xl p-3">
                    {aiError}
                  </p>
                )}
                {aiSyncInsight && (
                  <div className="mt-3 p-4 rounded-xl bg-[#FCF8F2] border border-[#C4AC82] space-y-2">
                    <p className="font-display text-xl sm:text-lg text-[#241F19]">{aiSyncInsight.headline}</p>
                    <p className="text-[18px] sm:text-sm text-[#5C5243] leading-relaxed">
                      {aiSyncInsight.summary}
                    </p>
                    <p className="text-base sm:text-xs text-[#241F19]">
                      <strong>Langkah sinkronisasi:</strong> {aiSyncInsight.actionStep}
                    </p>
                    <p className="text-base sm:text-xs text-[#5C5243]">
                      <strong>Jaga bersama:</strong> {aiSyncInsight.watchOut}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Dedicated Effect Sync Section: Dampak Sinkronisasi & Grafik Tiap Area */}
      {isMultiActive && (() => {
        const relConfig = resolveRelationshipConfig(
          profile.relationshipLens,
          profile.customRelationshipLabel,
          profile.customRelationshipAreas
        );
        const perAreaShifts = computePerAreaRippleShifts(
          profile,
          acceptedCompanions,
          analysis,
          profile.relationshipLens,
          profile.customRelationshipLabel,
          profile.customRelationshipAreas
        );
        return (
        <section
          ref={effectSyncSectionRef}
          aria-label="Dampak Sinkronisasi & Grafik Tiap Area"
          data-testid="effect-sync-section"
          className="bg-[#FFFFFF] border border-[#6992C1]/50 rounded-2xl p-4 sm:p-6 space-y-5 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6DAC8] pb-3.5">
            <div>
              <h2 className="font-display text-2xl sm:text-xl text-[#241F19]">
                Dampak Sinkronisasi Tiap Area
              </h2>
              <p className="text-base sm:text-xs text-[#5C5243] mt-0.5">
                Hubungan <strong className="text-[#241F19]">{relConfig.label}</strong>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onSendSyncInvite && acceptedCompanions[0] && (
                <button
                  type="button"
                  data-testid="send-sync-notif-btn"
                  onClick={() => onSendSyncInvite(acceptedCompanions[0].name || "Rekan")}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 sm:px-3.5 sm:py-2 rounded-xl border border-[#E6DAC8] bg-[#FCF8F2] hover:bg-[#F4EBDD] text-sm sm:text-xs font-semibold text-[#241F19] min-h-[44px] sm:min-h-0 cursor-pointer"
                >
                  <Bell className="w-4 h-4 text-[#A61B44]" aria-hidden="true" />
                  <span>Kirim Notifikasi</span>
                </button>
              )}
              <span className="px-3 py-1.5 rounded-xl bg-[#C4AC82]/12 border border-[#C4AC82]/40 text-sm sm:text-xs font-bold text-[#7A633A] tabular-nums">
                Daya Gerak {analysis.moveDelta >= 0 ? "+" : ""}
                {analysis.moveDelta} · Ruang Tampung {analysis.holdDelta >= 0 ? "+" : ""}
                {analysis.holdDelta}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-sm sm:text-[11px] text-[#5C5243] bg-[#FCF8F2] px-3.5 py-2.5 rounded-xl border border-[#E6DAC8]">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FFFFFF] border-2 border-[#C4AC82] inline-block" />
                <span>Sebelum</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-[#C4AC82] inline-block" />
                <span>Sesudah (+)</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FE5E89] inline-block" />
                <span>Sesudah (-)</span>
              </span>
            </div>
            <span className="font-mono text-xs sm:text-[10px] text-[#786D5C] tabular-nums">
              Skala -9 · 0 · +9 (★ Prioritas)
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="ripple-deck-visuals">
            <div className="p-4 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-base sm:text-xs font-bold text-[#241F19]">
                    {profile.name.trim() || "Kamu"} (Peta Utamamu)
                  </p>
                  <p className="text-sm sm:text-[11px] text-[#786D5C]">
                    Rata-rata {computeAverageScore(profile.lifeDeck).toFixed(1)} · Hubungan{" "}
                    {relConfig.label}
                  </p>
                </div>
                {profile.rippleApplied && (
                  <span className="text-xs sm:text-[11px] font-bold text-[#7A633A] px-2.5 py-1 rounded-md bg-[#C4AC82]/15 border border-[#C4AC82]/40">
                    Dampak Aktif
                  </span>
                )}
              </div>

              <div className="space-y-2.5 sm:space-y-2">
                {(() => {
                  const selfTop3 = new Set(getSortedAreas(profile.lifeDeck).slice(0, 3).map((s) => s.key));
                  const selectedGoalArea = profile.moveAndHoldStory.desireTargetArea;
                  return LIFE_AREA_ORDER.map((areaKey) => {
                  const baseVal = profile.lifeDeck[areaKey] ?? 6;
                  const rippleShift = perAreaShifts.self[areaKey] ?? 0;
                  const effectiveVal = Math.min(9, Math.max(-9, baseVal + rippleShift));
                  const isPriority = selfTop3.has(areaKey) || selectedGoalArea === areaKey;
                  const basePct = Math.max(0, Math.min(100, ((baseVal + 9) / 18) * 100));
                  const effPct = Math.max(0, Math.min(100, ((effectiveVal + 9) / 18) * 100));
                  const minPct = Math.min(basePct, effPct);
                  const spanPct = Math.abs(effPct - basePct);
                  const shiftColor =
                    rippleShift > 0
                      ? "bg-[#C4AC82]"
                      : rippleShift < 0
                        ? "bg-[#FE5E89]"
                        : "bg-[#786D5C]";
                  const deltaBadgeClass =
                    rippleShift > 0
                      ? "text-[#7A633A] bg-[#C4AC82]/15 border-[#C4AC82]/40"
                      : rippleShift < 0
                        ? "text-[#A61B44] bg-[#FE5E89]/15 border-[#FE5E89]/45"
                        : "text-[#5C5243] bg-[#FFFFFF] border-[#E6DAC8]";

                  return (
                    <div
                      key={areaKey}
                      data-testid={`ripple-bar-self-${areaKey}`}
                      className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 text-sm sm:text-[11px] tabular-nums py-1 sm:py-0"
                    >
                      <div className="flex items-center justify-between gap-2 sm:contents">
                        <div className="sm:w-[144px] flex items-center gap-1 shrink-0 font-semibold text-[#5C5243]">
                          <span className="sm:truncate">
                            {areaKey} · {LIFE_AREAS[areaKey].subtitle}
                          </span>
                          {isPriority && (
                            <span className="shrink-0 text-[#7A633A]" aria-label="Aspek prioritas">
                              ★
                            </span>
                          )}
                        </div>

                        <div className="sm:order-3 sm:w-[104px] flex items-center justify-end gap-1.5 shrink-0">
                          <span className="text-[#5C5243] font-medium">
                            {profile.rippleApplied
                              ? `${baseVal.toFixed(1)}→${effectiveVal.toFixed(1)}`
                              : baseVal.toFixed(1)}
                          </span>
                          {profile.rippleApplied && (
                            <span
                              className={`px-1.5 py-0.5 rounded border text-xs sm:text-[10px] font-bold leading-none ${deltaBadgeClass}`}
                            >
                              {rippleShift >= 0 ? "+" : ""}
                              {rippleShift.toFixed(1)}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* -9..+9 Dumbbell Rail */}
                      <div className="w-full sm:flex-1 sm:order-2 relative h-5 flex items-center" aria-hidden="true">
                        <div className="w-full h-[2px] bg-[#E6DAC8] rounded-full relative">
                          <span className="absolute left-1/4 -top-1 w-px h-2 bg-[#C4AC82]/75" />
                          <span className="absolute left-1/2 -top-1.5 w-px h-3 bg-[#786D5C]" />
                          <span className="absolute left-3/4 -top-1 w-px h-2 bg-[#C4AC82]/75" />
                        </div>

                        {profile.rippleApplied && spanPct > 0.2 && (
                          <div
                            className={`absolute h-[3px] rounded-full transition-all duration-300 ${shiftColor}`}
                            style={{ left: `${minPct}%`, width: `${spanPct}%` }}
                          />
                        )}

                        <span
                          className="absolute w-2.5 h-2.5 rounded-full bg-[#FFFFFF] border-2 border-[#C4AC82] -translate-x-1/2 z-10"
                          style={{ left: `${basePct}%` }}
                          title={`Sebelum: ${baseVal.toFixed(1)}`}
                        />

                        {profile.rippleApplied && (
                          <span
                            className={`absolute w-3 h-3 rounded-full -translate-x-1/2 z-20 shadow-xs transition-all duration-300 ${shiftColor}`}
                            style={{ left: `${effPct}%` }}
                            title={`Sesudah: ${effectiveVal.toFixed(1)}`}
                          />
                        )}
                      </div>
                    </div>
                  );
                });
                })()}
              </div>
            </div>

            {acceptedCompanions.slice(0, neededCompanions).map((comp, idx) => {
              const partnerShiftMap = perAreaShifts.partners[comp.id] ?? {};
              const partnerTop3 = new Set(getSortedAreas(comp.lifeDeck).slice(0, 3).map((s) => s.key));
              const selectedGoalArea = profile.moveAndHoldStory.desireTargetArea;
              return (
              <div key={comp.id || idx} className="p-4 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-base sm:text-xs font-bold text-[#241F19]">
                      {comp.name} ({relConfig.label})
                    </p>
                    <p className="text-sm sm:text-[11px] text-[#786D5C]">
                      Rata-rata {computeAverageScore(comp.lifeDeck).toFixed(1)}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs sm:text-[11px] font-semibold text-[#5C5243]">
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    Terkunci
                  </span>
                </div>

                <div className="space-y-2.5 sm:space-y-2">
                  {LIFE_AREA_ORDER.map((areaKey) => {
                    const baseVal = comp.lifeDeck[areaKey] ?? 6;
                    const rippleShift = partnerShiftMap[areaKey] ?? 0;
                    const effectiveVal = Math.min(9, Math.max(-9, baseVal + rippleShift));
                    const isPriority = partnerTop3.has(areaKey) || selectedGoalArea === areaKey;
                    const basePct = Math.max(0, Math.min(100, ((baseVal + 9) / 18) * 100));
                    const effPct = Math.max(0, Math.min(100, ((effectiveVal + 9) / 18) * 100));
                    const minPct = Math.min(basePct, effPct);
                    const spanPct = Math.abs(effPct - basePct);
                    const shiftColor =
                      rippleShift > 0
                        ? "bg-[#6992C1]"
                        : rippleShift < 0
                          ? "bg-[#FE5E89]"
                          : "bg-[#786D5C]";
                    const deltaBadgeClass =
                      rippleShift > 0
                        ? "text-[#2F5480] bg-[#6992C1]/15 border-[#6992C1]/45"
                        : rippleShift < 0
                          ? "text-[#A61B44] bg-[#FE5E89]/15 border-[#FE5E89]/45"
                          : "text-[#5C5243] bg-[#FFFFFF] border-[#E6DAC8]";

                    return (
                      <div
                        key={areaKey}
                        data-testid={`ripple-bar-partner-${areaKey}`}
                        className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 text-sm sm:text-[11px] tabular-nums py-1 sm:py-0"
                      >
                        <div className="flex items-center justify-between gap-2 sm:contents">
                          <div className="sm:w-[144px] flex items-center gap-1 shrink-0 font-semibold text-[#5C5243]">
                            <span className="sm:truncate">
                              {areaKey} · {LIFE_AREAS[areaKey].subtitle}
                            </span>
                            {isPriority && (
                              <span className="shrink-0 text-[#7A633A]" aria-label="Aspek prioritas">
                                ★
                              </span>
                            )}
                          </div>

                          <div className="sm:order-3 sm:w-[104px] flex items-center justify-end gap-1.5 shrink-0">
                            <span className="text-[#5C5243] font-medium">
                              {profile.rippleApplied
                                ? `${baseVal.toFixed(1)}→${effectiveVal.toFixed(1)}`
                                : baseVal.toFixed(1)}
                            </span>
                            {profile.rippleApplied && (
                              <span
                                className={`px-1.5 py-0.5 rounded border text-xs sm:text-[10px] font-bold leading-none ${deltaBadgeClass}`}
                              >
                                {rippleShift >= 0 ? "+" : ""}
                                {rippleShift.toFixed(1)}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="w-full sm:flex-1 sm:order-2 relative h-5 flex items-center" aria-hidden="true">
                          <div className="w-full h-[2px] bg-[#E6DAC8] rounded-full relative">
                            <span className="absolute left-1/4 -top-1 w-px h-2 bg-[#C4AC82]/75" />
                            <span className="absolute left-1/2 -top-1.5 w-px h-3 bg-[#786D5C]" />
                            <span className="absolute left-3/4 -top-1 w-px h-2 bg-[#C4AC82]/75" />
                          </div>

                          {profile.rippleApplied && spanPct > 0.2 && (
                            <div
                              className={`absolute h-[3px] rounded-full transition-all duration-300 ${shiftColor}`}
                              style={{ left: `${minPct}%`, width: `${spanPct}%` }}
                            />
                          )}

                          <span
                            className="absolute w-2.5 h-2.5 rounded-full bg-[#FFFFFF] border-2 border-[#6992C1] -translate-x-1/2 z-10"
                            style={{ left: `${basePct}%` }}
                            title={`Sebelum: ${baseVal.toFixed(1)}`}
                          />

                          {profile.rippleApplied && (
                            <span
                              className={`absolute w-3 h-3 rounded-full -translate-x-1/2 z-20 shadow-xs transition-all duration-300 ${shiftColor}`}
                              style={{ left: `${effPct}%` }}
                              title={`Sesudah: ${effectiveVal.toFixed(1)}`}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              );
            })}
          </div>
        </section>
        );
      })()}

      {/* 3+ Orang Coming Soon Popup Modal */}
      {showThreePlusPopup && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Fitur 3+ Orang Segera Hadir"
          data-testid="three-plus-popup"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setShowThreePlusPopup(false)}
        >
          <div
            className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl max-w-sm w-full p-6 shadow-xl space-y-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[#1C1915] text-[#FE5E89] flex items-center justify-center">
              <Orbit className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-display text-xl text-[#241F19]">Fitur akan segera hadir</h3>
              <p className="text-base sm:text-xs text-[#5C5243] leading-relaxed">
                Mode sync 3+ orang sedang disiapkan. Ikuti kabar terbaru kami di Instagram.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <a
                href="https://www.instagram.com/td.afterdth"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#241F19] hover:bg-[#383028] text-[#FCF8F2] text-base sm:text-xs font-semibold min-h-[44px]"
              >
                <span>Follow @td.afterdth</span>
              </a>
              <button
                type="button"
                onClick={() => setShowThreePlusPopup(false)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E6DAC8] text-base sm:text-xs font-semibold text-[#5C5243] hover:bg-[#F4EBDD] cursor-pointer min-h-[44px]"
              >
                <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                <span>Tutup</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
