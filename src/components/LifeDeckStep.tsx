import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Feather,
  Plus,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { LIFE_AREAS, LIFE_AREA_ORDER } from "../lib/lifeAreas";
import {
  classifyCustomHabitText,
  computeAreaSummaryBreakdown,
  computeAverageScore,
  computeEnergyStyle,
  computeEnrichedLabels,
  computeShadowPatterns,
  getAxisSemuBreakdown,
  getEffectiveBranches,
  getSortedAreas,
} from "../lib/engine";
import { MandalaChart } from "./MandalaChart";
import { ExpertSyncPanel } from "./ExpertSyncPanel";
import { LifeAreaSymbol } from "./LifeAreaSymbol";
import { StepSubHeader } from "./StepSubHeader";
import { ThumbSlider } from "./ThumbSlider";
import type {
  AppStep,
  ExpertSyncState,
  LifeAreaKey,
  PhysicalSensoryNotes,
  PotentialKeyProfile,
  SmartDevicesState,
} from "../lib/types";

interface LifeDeckStepProps {
  profile: PotentialKeyProfile;
  selectedArea: LifeAreaKey | null;
  requestedTab?: "branches" | "checkin" | "habits" | "shadows" | null;
  onTabRequestHandled?: () => void;
  onSelectArea: (area: LifeAreaKey | null) => void;
  onChangeBaseScore: (area: LifeAreaKey, value: number) => void;
  onChangeBranchScore: (area: LifeAreaKey, branchIndex: number, value: number | null) => void;
  onChangeQuickCheckIn: (area: LifeAreaKey, value: number) => void;
  onUpdatePhysicalSensory: (patch: Partial<PhysicalSensoryNotes>) => void;
  onSyncPatternToStory: (payload: {
    targetArea: LifeAreaKey;
    goal: string;
    move: string;
    hurdle: string;
    holdNote: string;
  }) => void;
  onToggleHabit: (habitId: string) => void;
  onAddCustomHabit: (label: string, kind: "ritual" | "escape", area: LifeAreaKey) => void;
  onDeleteCustomHabit: (habitId: string) => void;
  onToggleExpertEnabled: () => void;
  onChangeExpertMetric: <K extends keyof ExpertSyncState>(key: K, value: ExpertSyncState[K]) => void;
  onToggleDevice: (device: keyof SmartDevicesState) => void;
  onSimulateSync: () => void;
  onClearOverrides: () => void;
  onGoToNextStep: () => void;
  onGoToStep?: (step: AppStep) => void;
}

interface FastInsightData {
  headline: string;
  summary: string;
  actionStep: string;
  watchOut: string;
}

export const LifeDeckStep: React.FC<LifeDeckStepProps> = ({
  profile,
  selectedArea,
  requestedTab,
  onTabRequestHandled,
  onSelectArea,
  onChangeBranchScore,
  onChangeQuickCheckIn,
  onUpdatePhysicalSensory,
  onSyncPatternToStory,
  onToggleHabit,
  onAddCustomHabit,
  onDeleteCustomHabit,
  onToggleExpertEnabled,
  onChangeExpertMetric,
  onToggleDevice,
  onSimulateSync,
  onClearOverrides,
  onGoToNextStep,
  onGoToStep,
}) => {
  const [activeTab, setActiveTab] = useState<"branches" | "checkin" | "habits" | "shadows">(
    "branches"
  );
  const [customHabitLabel, setCustomHabitLabel] = useState("");
  const [customHabitKind, setCustomHabitKind] = useState<"ritual" | "escape" | "unknown">("ritual");
  const [customHabitArea, setCustomHabitArea] = useState<LifeAreaKey | "unknown">("BIO");
  const [customHabitAnalyzing, setCustomHabitAnalyzing] = useState(false);
  const [customHabitFeedback, setCustomHabitFeedback] = useState<string | null>(null);
  const [aiInsight, setAiInsight] = useState<FastInsightData | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [showNoteForUModal, setShowNoteForUModal] = useState(false);
  const [isDesktopLg, setIsDesktopLg] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(min-width: 1024px)").matches : true
  );
  const workspaceRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktopLg(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const effectiveBranches = getEffectiveBranches(profile);
  const sorted = getSortedAreas(profile.lifeDeck);
  const topArea = LIFE_AREAS[sorted[0]?.key ?? "BIO"];
  const midArea = LIFE_AREAS[sorted[4]?.key ?? "AEX"];
  const lowArea = LIFE_AREAS[sorted[sorted.length - 1]?.key ?? "PSY"];
  const avgScore = computeAverageScore(profile.lifeDeck);
  const energyStyle = computeEnergyStyle(profile.lifeDeck);
  const enrichedLabels = computeEnrichedLabels(profile.lifeDeck);
  const semuDeltas: Partial<Record<LifeAreaKey, number>> = {};
  for (const k of LIFE_AREA_ORDER) {
    const d = getAxisSemuBreakdown(profile, k).totalSemuDelta;
    if (Math.abs(d) >= 0.05) semuDeltas[k] = d;
  }

  const ritualHabits = profile.habits.filter((h) => h.kind === "ritual");
  const escapeHabits = profile.habits.filter((h) => h.kind === "escape");
  const activeRitualCount = ritualHabits.filter((h) => h.active).length;
  const activeEscapeCount = escapeHabits.filter((h) => h.active).length;
  const shadowPatterns = computeShadowPatterns(profile);
  const activeShadowsCount = shadowPatterns.filter((s) => s.active).length;
  const avgShadowIntensity =
    shadowPatterns.reduce((sum, s) => sum + s.intensity, 0) / Math.max(1, shadowPatterns.length);
  const habitShadowScalePct = Math.round(
    Math.min(
      100,
      Math.max(
        5,
        avgShadowIntensity * 0.55 + activeEscapeCount * 16 - activeRitualCount * 11
      )
    )
  );

  useEffect(() => {
    if (requestedTab) {
      setActiveTab(requestedTab);
      window.setTimeout(() => {
        workspaceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
      onTabRequestHandled?.();
    }
  }, [requestedTab, onTabRequestHandled]);

  const handleSelectAxisWithAutoLink = (area: LifeAreaKey) => {
    onSelectArea(area);
    setActiveTab("branches");
    window.requestAnimationFrame(() => {
      workspaceRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  };

  const buildLocalPatternFallback = (): FastInsightData => {
    const activeShadow = shadowPatterns.find((s) => s.active);
    return {
      headline: `Poin Utama: ${topArea.title} (${sorted[0]?.score.toFixed(1)})`,
      summary: `${enrichedLabels.archetypeTitle} menjadi karakter utamamu, sementara ${lowArea.title} (${sorted[sorted.length - 1]?.score.toFixed(1)}) sedang meminta ruang perawatan lebih.`,
      actionStep: lowArea.lowSuggestion,
      watchOut: activeShadow?.triggerReason || "Jaga ritme agar area kuat tidak menanggung beban sendirian.",
    };
  };

  const handleGenerateFastInsight = async () => {
    setAiLoading(true);
    setAiError(null);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch("/api/insights/fast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          contextType: "life_deck",
          payload: {
            name: profile.name || "Explorer",
            topStrength: { title: topArea.title, score: sorted[0]?.score },
            lowestArea: { title: lowArea.title, score: sorted[sorted.length - 1]?.score },
            scores: LIFE_AREA_ORDER.map((k) => ({
              area: LIFE_AREAS[k].title,
              score: profile.lifeDeck[k],
            })),
            activeHabits: profile.habits.filter((h) => h.active).map((h) => `${h.kind}: ${h.label}`),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.insight) {
        setAiInsight(buildLocalPatternFallback());
        return;
      }
      setAiInsight(data.insight);
      setShowNoteForUModal(true);
    } catch {
      setAiInsight(buildLocalPatternFallback());
      setShowNoteForUModal(true);
    } finally {
      window.clearTimeout(timeoutId);
      setAiLoading(false);
    }
  };

  const handleSyncNoteToSteps = () => {
    const activeInsight = aiInsight ?? buildLocalPatternFallback();
    const lowKey = sorted[sorted.length - 1]?.key ?? "PSY";
    onSyncPatternToStory({
      targetArea: lowKey,
      goal: `Mengangkat poin ${lowArea.title} dari ${sorted[sorted.length - 1]?.score.toFixed(1)} melalui kekuatan ${topArea.title}.`,
      move: activeInsight.actionStep,
      hurdle: activeInsight.watchOut,
      holdNote: shadowPatterns.find((s) => s.active)?.antidote || "Sisihkan 15 menit jeda harian untuk menjaga ruang tampung.",
    });
  };

  const handleSubmitCustomHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customHabitLabel.trim();
    if (trimmed.length < 2 || customHabitAnalyzing) return;

    let resolvedKind: "ritual" | "escape";
    let resolvedArea: LifeAreaKey;
    let feedbackMsg: string | null = null;

    if (customHabitKind === "unknown" || customHabitArea === "unknown") {
      setCustomHabitAnalyzing(true);
      let inferred = classifyCustomHabitText(trimmed);

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 3500);
      try {
        const res = await fetch("/api/habits/classify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            label: trimmed,
            preferredKind: customHabitKind,
            preferredArea: customHabitArea,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          const candidate = data?.classification;
          if (
            candidate &&
            (candidate.kind === "ritual" || candidate.kind === "escape") &&
            LIFE_AREA_ORDER.includes(candidate.area)
          ) {
            inferred = {
              kind: candidate.kind,
              area: candidate.area,
              reason:
                typeof candidate.reason === "string" && candidate.reason.trim()
                  ? candidate.reason.trim()
                  : inferred.reason,
            };
          }
        }
      } catch {
        // Offline or API key absent: local deterministic classifier already populated `inferred`
      } finally {
        window.clearTimeout(timeoutId);
        setCustomHabitAnalyzing(false);
      }

      resolvedKind = customHabitKind === "unknown" ? inferred.kind : customHabitKind;
      resolvedArea = customHabitArea === "unknown" ? inferred.area : customHabitArea;
      const resolvedKindText =
        resolvedKind === "ritual" ? "Ritme Pembina (+)" : "Pola Penguras (-)";
      feedbackMsg = `Analisa otomatis: "${trimmed}" masuk ke ${resolvedArea} · ${LIFE_AREAS[resolvedArea].subtitle} sebagai ${resolvedKindText}.`;
    } else {
      resolvedKind = customHabitKind;
      resolvedArea = customHabitArea;
    }

    onAddCustomHabit(trimmed, resolvedKind, resolvedArea);
    setCustomHabitLabel("");
    setCustomHabitFeedback(feedbackMsg);
  };

  return (
    <div className="space-y-6">
      {/* Sticky Step 1 Sub-Header */}
      <StepSubHeader
        title="Navax"
        prevLabel="C·naiang"
        onPrev={() => onGoToStep?.(5)}
        nextLabel="Arccard"
        onNext={onGoToNextStep}
      />

      {/* Interactive Navax + Quick Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        <div className="lg:col-span-7 bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <h2 className="font-display text-2xl sm:text-xl text-[#241F19]">Navax</h2>
            </div>
            <button
              type="button"
              data-testid="catatan-polamu-btn"
              onClick={handleGenerateFastInsight}
              disabled={aiLoading}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E6DAC8] bg-[#FCF8F2] hover:bg-[#F4EBDD] text-base sm:text-xs font-semibold text-[#241F19] min-h-[46px] sm:min-h-[40px] cursor-pointer whitespace-nowrap shrink-0"
            >
              {aiLoading ? (
                <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Feather className="w-4 h-4 text-[#A61B44]" aria-hidden="true" />
              )}
              <span>{aiLoading ? "Menyusun..." : "Note for U"}</span>
            </button>
          </div>

          <MandalaChart
            scores={profile.lifeDeck}
            semuDeltas={semuDeltas}
            selectedArea={selectedArea}
            onSelectArea={handleSelectAxisWithAutoLink}
            onClearSelection={() => onSelectArea(null)}
          />
        </div>

        {/* Right: Live Navax Readout Ready for Key Card */}
        <div className="lg:col-span-5 space-y-4">
          <div className="relative overflow-hidden bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-4 sm:p-5 pt-7 sm:pt-6 space-y-4">
            <div
              data-testid="navax-avg-score-box"
              className="absolute top-0 right-0 px-4 py-2.5 rounded-bl-2xl bg-[#241F19] text-right tabular-nums shrink-0 shadow-2xs"
            >
              <span
                className={`font-display text-2xl sm:text-3xl font-bold leading-none block ${
                  avgScore < 0 ? "text-[#E07A5F]" : "text-[#F5E6B8]"
                }`}
              >
                {avgScore.toFixed(1)}
              </span>
            </div>

            <div className="flex items-start justify-between gap-3 pr-16">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-[#F4EBDD] border border-[#E6DAC8] flex items-center justify-center shrink-0">
                  <LifeAreaSymbol area={topArea.key} className="w-7 h-7 sm:w-8 sm:h-8 text-[#7A633A]" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-[20px] sm:text-xl text-[#241F19] leading-snug" data-testid="navax-archetype-title">
                    {enrichedLabels.archetypeTitle}
                  </h3>
                  <p className="text-base sm:text-xs text-[#7A633A] font-medium leading-snug mt-0.5">
                    {topArea.title}
                  </p>
                  <p className="text-sm sm:text-[11px] text-[#786D5C] leading-snug">
                    {enrichedLabels.descriptor}
                  </p>
                </div>
              </div>
            </div>

            {/* Energy Style Distribution [I] : [B] : [E] */}
            <div className="p-3.5 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] space-y-2.5" data-testid="pola-energi-card">
              <div className="flex items-center justify-between text-xs font-semibold text-[#5C5243]">
                <span className="uppercase tracking-wider">Pola Energi</span>
                <span className="text-[11px] font-medium text-[#786D5C]">Dalam · Ekspresi · Luar</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center tabular-nums items-stretch">
                <div className="py-1.5 px-2 rounded-lg bg-[#FFFFFF] border border-[#E6DAC8] h-full flex flex-col justify-between">
                  <span className="inline-flex items-center justify-center gap-1 text-[10px] text-[#5C5243]">
                    <span className="w-2 h-2 rounded-full bg-[#7D753D]" aria-hidden="true" />
                    Dalam
                  </span>
                  <span className="block text-sm font-bold text-[#554F24]">{energyStyle.innerPct}%</span>
                </div>
                <div className="py-1.5 px-2 rounded-lg bg-[#FFFFFF] border border-[#E6DAC8] h-full flex flex-col justify-between">
                  <span className="inline-flex items-center justify-center gap-1 text-[10px] text-[#5C5243]">
                    <span className="w-2 h-2 rounded-full bg-[#FE5E89]" aria-hidden="true" />
                    Ekspresi
                  </span>
                  <span className="block text-sm font-bold text-[#A61B44]">{energyStyle.bridgePct}%</span>
                </div>
                <div className="py-1.5 px-2 rounded-lg bg-[#FFFFFF] border border-[#E6DAC8] h-full flex flex-col justify-between">
                  <span className="inline-flex items-center justify-center gap-1 text-[10px] text-[#5C5243]">
                    <span className="w-2 h-2 rounded-full bg-[#6992C1]" aria-hidden="true" />
                    Luar
                  </span>
                  <span className="block text-sm font-bold text-[#2F5480]">{energyStyle.externalPct}%</span>
                </div>
              </div>
              <div className="h-2 rounded-full overflow-hidden flex bg-[#E6DAC8]">
                <div
                  className="bg-[#7D753D] h-full transition-all duration-300"
                  style={{ width: `${energyStyle.innerPct}%` }}
                />
                <div
                  className="bg-[#FE5E89] h-full transition-all duration-300"
                  style={{ width: `${energyStyle.bridgePct}%` }}
                />
                <div
                  className="bg-[#6992C1] h-full transition-all duration-300"
                  style={{ width: `${energyStyle.externalPct}%` }}
                />
              </div>
              <div
                data-testid="pola-energi-label"
                className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#E6DAC8]/80"
              >
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#241F19] text-[#FCF8F2] text-[11px] font-semibold uppercase tracking-wide">
                  {energyStyle.energyLabel}
                </span>
                <span className="text-[11px] text-[#5C5243]">{energyStyle.energyNote}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[#E6DAC8] items-stretch">
              <button
                type="button"
                onClick={() => handleSelectAxisWithAutoLink(topArea.key)}
                className="h-full min-h-[78px] sm:min-h-[104px] p-3.5 sm:p-3 rounded-xl bg-[#FCF8F2] border border-[#C4AC82]/70 hover:border-[#C4AC82] text-left cursor-pointer transition-colors flex items-center justify-between gap-3 sm:flex-col sm:items-stretch sm:justify-between"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 sm:justify-between">
                    <p className="text-sm sm:text-[11px] text-[#7A633A] font-semibold">Kekuatan Utama</p>
                    <LifeAreaSymbol area={topArea.key} className="w-4 h-4 sm:w-5 sm:h-5 text-[#7A633A] shrink-0" />
                  </div>
                  <p className="font-display text-[18px] sm:text-base text-[#241F19] leading-snug">
                    <span className="sm:hidden">{topArea.key} · {topArea.subtitle}</span>
                    <span className="hidden sm:inline">{topArea.title}</span>
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 sm:self-start">
                  <div className="px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-lg bg-[#1C1915] border border-[#D4AF37]/70 text-center">
                    <span
                      className={`font-display text-2xl sm:text-lg font-bold tabular-nums leading-none ${
                        (sorted[0]?.score ?? 0) < 0 ? "text-[#E07A5F]" : "text-[#F5E6B8]"
                      }`}
                    >
                      {sorted[0]?.score.toFixed(1)}
                    </span>
                  </div>
                  {semuDeltas[topArea.key] !== undefined && (
                    <span className="px-1.5 py-0.5 rounded bg-[#12100E] border border-[#4ECDC4]/75 font-mono text-[10px] font-bold text-[#4ECDC4] tabular-nums">
                      ~{semuDeltas[topArea.key]! >= 0 ? "+" : ""}{semuDeltas[topArea.key]!.toFixed(1)}
                    </span>
                  )}
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleSelectAxisWithAutoLink(midArea.key)}
                className="h-full min-h-[78px] sm:min-h-[104px] p-3.5 sm:p-3 rounded-xl bg-[#FCF8F2] border border-[#6992C1]/55 hover:border-[#6992C1] text-left cursor-pointer transition-colors flex items-center justify-between gap-3 sm:flex-col sm:items-stretch sm:justify-between"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 sm:justify-between">
                    <p className="text-sm sm:text-[11px] text-[#2F5480] font-semibold">Titik Tengah</p>
                    <LifeAreaSymbol area={midArea.key} className="w-4 h-4 sm:w-5 sm:h-5 text-[#2F5480] shrink-0" />
                  </div>
                  <p className="font-display text-[18px] sm:text-base text-[#241F19] leading-snug">
                    <span className="sm:hidden">{midArea.key} · {midArea.subtitle}</span>
                    <span className="hidden sm:inline">{midArea.title}</span>
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 sm:self-start">
                  <div className="px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-lg bg-[#1C1915] border border-[#D4AF37]/70 text-center">
                    <span
                      className={`font-display text-2xl sm:text-lg font-bold tabular-nums leading-none ${
                        (sorted[4]?.score ?? 0) < 0 ? "text-[#E07A5F]" : "text-[#F5E6B8]"
                      }`}
                    >
                      {sorted[4]?.score.toFixed(1)}
                    </span>
                  </div>
                  {semuDeltas[midArea.key] !== undefined && (
                    <span className="px-1.5 py-0.5 rounded bg-[#12100E] border border-[#4ECDC4]/75 font-mono text-[10px] font-bold text-[#4ECDC4] tabular-nums">
                      ~{semuDeltas[midArea.key]! >= 0 ? "+" : ""}{semuDeltas[midArea.key]!.toFixed(1)}
                    </span>
                  )}
                </div>
              </button>

              <button
                type="button"
                data-testid="navax-perlu-dirawat-card"
                onClick={() => handleSelectAxisWithAutoLink(lowArea.key)}
                className="h-full min-h-[78px] sm:min-h-[104px] p-3.5 sm:p-3 rounded-xl bg-[#FEF2F2] border border-[#EF4444]/75 hover:border-[#DC2626] text-left cursor-pointer transition-colors flex items-center justify-between gap-3 sm:flex-col sm:items-stretch sm:justify-between"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 sm:justify-between">
                    <p className="text-sm sm:text-[11px] text-[#DC2626] font-semibold">Perlu Dirawat</p>
                    <LifeAreaSymbol area={lowArea.key} className="w-4 h-4 sm:w-5 sm:h-5 text-[#DC2626] shrink-0" />
                  </div>
                  <p className="font-display text-[18px] sm:text-base text-[#991B1B] leading-snug">
                    <span className="sm:hidden">{lowArea.key} · {lowArea.subtitle}</span>
                    <span className="hidden sm:inline">{lowArea.title}</span>
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 sm:self-start">
                  <div className="px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-lg bg-[#991B1B] border border-[#EF4444]/80 text-center">
                    <span className="font-display text-2xl sm:text-lg font-bold tabular-nums leading-none text-[#FEF2F2]">
                      {sorted[sorted.length - 1]?.score.toFixed(1)}
                    </span>
                  </div>
                  {semuDeltas[lowArea.key] !== undefined && (
                    <span className="px-1.5 py-0.5 rounded bg-[#12100E] border border-[#4ECDC4]/75 font-mono text-[10px] font-bold text-[#4ECDC4] tabular-nums">
                      ~{semuDeltas[lowArea.key]! >= 0 ? "+" : ""}{semuDeltas[lowArea.key]!.toFixed(1)}
                    </span>
                  )}
                </div>
              </button>
            </div>

            <button
              type="button"
              onClick={onGoToNextStep}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#F4EBDD] hover:bg-[#E4D3BC] text-[#241F19] text-sm sm:text-xs font-semibold min-h-[48px] sm:min-h-[44px] cursor-pointer transition-colors"
            >
              <span>Arccard</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {aiError && (
            <p className="text-base sm:text-xs text-[#A61B44] bg-[#FE5E89]/15 border border-[#FE5E89]/40 rounded-xl p-3">
              {aiError}
            </p>
          )}
          {aiInsight && (
            <div
              data-testid="catatan-polamu-card"
              className="p-4 rounded-2xl bg-[#F4EBDD] border border-[#C4AC82] space-y-3"
            >
              <div className="space-y-1.5">
                <p className="font-display text-xl sm:text-lg text-[#241F19]">{aiInsight.headline}</p>
                <p className="text-base sm:text-xs text-[#5C5243] leading-relaxed">{aiInsight.summary}</p>
                <p className="text-base sm:text-xs text-[#241F19]">
                  <strong>Aksi:</strong> {aiInsight.actionStep}
                </p>
                {aiInsight.watchOut && (
                  <p className="text-base sm:text-xs text-[#5C5243]">
                    <strong>Catatan Jaga:</strong> {aiInsight.watchOut}
                  </p>
                )}
              </div>
              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <button
                  type="button"
                  data-testid="sync-pattern-to-steps-btn"
                  onClick={() => {
                    handleSyncNoteToSteps();
                    onGoToStep?.(3);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#C4AC82] to-[#FE5E89] hover:opacity-95 text-[#1C1915] text-base sm:text-xs font-bold min-h-[46px] sm:min-h-[40px] cursor-pointer shadow-xs"
                >
                  <span>Terapkan ke Vec-Hold</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Calibration Workspace: Area & Cabang / Quick Check-In / Active Habits / Shadow Patterns */}
      <div
        ref={workspaceRef}
        className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-4 sm:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 border-b border-[#E6DAC8] pb-4">
          <div className="grid grid-cols-2 sm:inline-flex items-stretch sm:items-center gap-1.5 p-1.5 bg-[#F4EBDD] rounded-xl w-full sm:w-auto">
            {(
              [
                { id: "branches", label: "Aspek & Detail" },
                { id: "checkin", label: "Quick Check-In" },
                { id: "habits", label: "Active Habits" },
                { id: "shadows", label: "Shadow" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                data-testid={`tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`h-full flex items-center justify-center px-3 py-2.5 sm:px-3.5 sm:py-2 text-[15px] sm:text-xs font-semibold rounded-lg transition-colors min-h-[48px] sm:min-h-[40px] cursor-pointer text-center leading-tight ${
                  activeTab === tab.id
                    ? "bg-[#241F19] text-[#FCF8F2] shadow-sm"
                    : "text-[#5C5243] hover:text-[#241F19]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base sm:text-xs text-[#786D5C] tabular-nums">
            <span className="whitespace-nowrap">
              {Object.keys(profile.quickCheckIn).length} check-in
            </span>
            <span className="whitespace-nowrap">
              {profile.habits.filter((h) => h.active).length} kebiasaan
            </span>
            <span className="whitespace-nowrap">
              {activeShadowsCount} sinyal shadow
            </span>
          </div>
        </div>

        {/* TAB 1: 9 Areas + 9 Branches (Accordion below active item on mobile, 2-col on desktop lg+) */}
        {activeTab === "branches" &&
          (() => {
            const renderAspectDetailPanel = (areaKey: LifeAreaKey) => {
              const meta = LIFE_AREAS[areaKey];
              const areaBranches = effectiveBranches[areaKey] ?? {};
              const areaFilledCount = Object.values(areaBranches).filter(
                (v) => typeof v === "number"
              ).length;
              const areaWeightPct = Math.round((areaFilledCount / 9) * 100);
              const summary = computeAreaSummaryBreakdown(profile, areaKey);
              const semuInfo = getAxisSemuBreakdown(profile, areaKey);
              const hasSemu = Math.abs(semuInfo.totalSemuDelta) >= 0.05;
              const habitNet =
                Math.round((summary.habitDelta + summary.sensoryMotorDelta) * 100) / 100;
              const combinedBonus = Math.round((habitNet + summary.actionDelta) * 10) / 10;
              const hasActivityOrHabit =
                summary.actionCount > 0 ||
                habitNet !== 0 ||
                hasSemu ||
                summary.netChangeDelta !== 0;

              const startPct = Math.max(0, Math.min(100, ((summary.concludedBaseline + 9) / 18) * 100));
              const endPct = Math.max(0, Math.min(100, ((summary.finalScore + 9) / 18) * 100));
              const minPct = Math.min(startPct, endPct);
              const spanPct = Math.abs(endPct - startPct);
              const isGain = summary.netChangeDelta > 0;
              const isDrop = summary.netChangeDelta < 0;

              return (
                <div
                  data-testid={`aspect-detail-panel-${areaKey}`}
                  className="relative overflow-hidden bg-[#FCF8F2] border border-[#E6DAC8] rounded-2xl p-4 sm:p-5 pt-7 sm:pt-6 space-y-4 shadow-xs"
                >
                  <div
                    data-testid="aspect-avg-score-box"
                    className="absolute top-0 right-0 px-4 py-2.5 rounded-bl-2xl bg-[#241F19] text-right tabular-nums shrink-0 shadow-2xs z-10 flex items-center gap-2"
                  >
                    {hasSemu && (
                      <span
                        data-testid={`aspect-semu-badge-${areaKey}`}
                        className="px-1.5 py-0.5 rounded bg-[#12100E] border border-[#4ECDC4]/80 font-mono text-xs font-bold text-[#4ECDC4]"
                      >
                        ~{semuInfo.totalSemuDelta >= 0 ? "+" : ""}
                        {semuInfo.totalSemuDelta.toFixed(1)}
                      </span>
                    )}
                    <span
                      className={`font-display text-2xl sm:text-3xl font-bold leading-none block ${
                        profile.lifeDeck[areaKey] < 0 ? "text-[#E07A5F]" : "text-[#F5E6B8]"
                      }`}
                    >
                      {profile.lifeDeck[areaKey].toFixed(1)}
                    </span>
                  </div>

                  <div className="flex items-start justify-between gap-3 pr-16">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-[#FFFFFF] border border-[#E6DAC8] flex items-center justify-center shrink-0">
                        <LifeAreaSymbol area={areaKey} className="w-7 h-7 sm:w-8 sm:h-8 text-[#7A633A]" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display text-2xl text-[#241F19] leading-tight">
                          {areaKey} · {meta.title}
                        </h3>
                        <p className="text-base sm:text-xs font-medium text-[#5C5243] leading-snug mt-0.5">
                          {meta.subtitle}
                        </p>
                        <p className="text-sm sm:text-xs font-semibold text-[#7A633A] tabular-nums mt-0.5 whitespace-nowrap">
                          {areaFilledCount > 0
                            ? `${areaFilledCount} indikator (${areaWeightPct}%)`
                            : "Belum diisi"}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div
                    data-testid={`area-summary-${areaKey}`}
                    className="p-3.5 rounded-xl bg-[#FFFFFF] border border-[#E6DAC8] space-y-2.5"
                  >
                    <p className="text-base sm:text-xs font-bold text-[#241F19]">Kesimpulan Poin</p>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 items-stretch">
                      <div className="h-full min-h-[82px] sm:min-h-[72px] flex flex-col justify-between p-2.5 sm:p-2 rounded-lg bg-[#FCF8F2] border border-[#E6DAC8]">
                        <span className="block text-xs sm:text-[10px] text-[#786D5C] truncate">Catatan</span>
                        <span
                          data-testid={`area-titik-awal-${areaKey}`}
                          className="font-bold text-lg sm:text-sm text-[#241F19] tabular-nums block mt-0.5"
                        >
                          {summary.concludedBaseline.toFixed(1)}
                        </span>
                      </div>
                      <div className="h-full min-h-[82px] sm:min-h-[72px] flex flex-col justify-between p-2.5 sm:p-2 rounded-lg bg-[#FCF8F2] border border-[#E6DAC8]">
                        <span className="block text-xs sm:text-[10px] text-[#786D5C] truncate">
                          <span className="sm:hidden">Indikator</span>
                          <span className="hidden sm:inline">Indikator Aspek</span>
                        </span>
                        {summary.branchesAvg !== null ? (
                          <div className="mt-0.5 tabular-nums">
                            <span className="font-bold text-lg sm:text-sm text-[#241F19]">
                              {summary.branchesAvg.toFixed(1)}
                            </span>
                            <span className="block text-xs sm:text-[10px] font-medium text-[#7A633A] whitespace-nowrap">
                              ({summary.branchesWeightPct}%)
                            </span>
                          </div>
                        ) : (
                          <span className="font-semibold text-sm sm:text-xs text-[#5C5243] block mt-0.5">
                            Belum diisi
                          </span>
                        )}
                      </div>
                      <div className="h-full min-h-[82px] sm:min-h-[72px] flex flex-col justify-between p-2.5 sm:p-2 rounded-lg bg-[#FCF8F2] border border-[#E6DAC8]">
                        <span className="block text-xs sm:text-[10px] text-[#786D5C] truncate">
                          <span className="sm:hidden">Check-In</span>
                          <span className="hidden sm:inline">Quick Check-In</span>
                        </span>
                        {summary.checkInApplied && summary.checkInScore !== null ? (
                          <div className="mt-0.5 tabular-nums">
                            <span className="font-bold text-lg sm:text-sm text-[#241F19]">
                              {summary.checkInScore.toFixed(1)}
                            </span>
                            <span className="block text-xs sm:text-[10px] font-medium text-[#2F5480] whitespace-nowrap">
                              (60%)
                            </span>
                          </div>
                        ) : (
                          <span className="font-semibold text-sm sm:text-xs text-[#5C5243] block mt-0.5">
                            Belum diisi
                          </span>
                        )}
                      </div>
                      <div className="h-full min-h-[82px] sm:min-h-[72px] flex flex-col justify-between p-2.5 sm:p-2 rounded-lg bg-[#FCF8F2] border border-[#E6DAC8]">
                        <span className="block text-xs sm:text-[10px] text-[#786D5C] truncate">
                          <span className="sm:hidden">Kebiasaan</span>
                          <span className="hidden sm:inline">Kebiasaan &amp; Aksi</span>
                        </span>
                        <div className="mt-0.5 tabular-nums">
                          <span
                            className={`font-bold text-lg sm:text-sm ${
                              combinedBonus > 0
                                ? "text-[#554F24]"
                                : combinedBonus < 0
                                  ? "text-[#A61B44]"
                                  : "text-[#5C5243]"
                            }`}
                          >
                            {combinedBonus > 0
                              ? `+${combinedBonus.toFixed(1)} Asli`
                              : combinedBonus < 0
                                ? combinedBonus.toFixed(1)
                                : hasSemu
                                  ? `Dasar ${semuInfo.baseScore.toFixed(1)}`
                                  : "Belum ada"}
                          </span>
                          {hasSemu && (
                            <span className="block text-xs sm:text-[10px] font-mono font-semibold text-[#136F63] whitespace-nowrap">
                              Semu ~{semuInfo.totalSemuDelta >= 0 ? "+" : ""}
                              {semuInfo.totalSemuDelta.toFixed(1)}
                            </span>
                          )}
                          {summary.actionCount > 0 && (
                            <span className="block text-xs sm:text-[10px] font-medium text-[#786D5C] whitespace-nowrap">
                              ({summary.actionCount} aksi)
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {hasActivityOrHabit && (
                      <div
                        data-testid={`area-delta-graphic-${areaKey}`}
                        className="pt-2 border-t border-[#E6DAC8]/80 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm sm:text-[11px] tabular-nums">
                          <span className="text-[#5C5243] font-medium whitespace-nowrap">
                            Pergeseran ({summary.concludedBaseline.toFixed(1)} →{" "}
                            <strong className="text-[#241F19]">{summary.finalScore.toFixed(1)}</strong>)
                          </span>
                          <span
                            className={`font-bold whitespace-nowrap ${
                              isGain
                                ? "text-[#554F24]"
                                : isDrop
                                  ? "text-[#A61B44]"
                                  : "text-[#5C5243]"
                            }`}
                          >
                            {isGain
                              ? `+${summary.netChangeDelta.toFixed(1)} Bertambah`
                              : isDrop
                                ? `${summary.netChangeDelta.toFixed(1)} Berkurang`
                                : "Seimbang (0.0)"}
                          </span>
                        </div>
                        <div className="relative h-5 flex items-center" aria-hidden="true">
                          <div className="w-full h-1.5 rounded-full bg-[#F4EBDD] relative overflow-hidden">
                            <div
                              className="h-full bg-[#6992C1]/45 rounded-full"
                              style={{ width: `${startPct}%` }}
                            />
                            <span
                              className="absolute left-1/2 top-0 bottom-0 w-px bg-[#786D5C]/65"
                              title="Titik Netral 0.0"
                            />
                          </div>
                          {spanPct > 0.2 && (
                            <div
                              className={`absolute h-2 rounded-full transition-all duration-300 ${
                                isGain ? "bg-[#7D753D]" : isDrop ? "bg-[#FE5E89]" : "bg-[#786D5C]"
                              }`}
                              style={{ left: `${minPct}%`, width: `${spanPct}%` }}
                            />
                          )}
                          <span
                            className="absolute w-3 h-3 rounded-full bg-[#FFFFFF] border-2 border-[#241F19] -translate-x-1/2 z-10"
                            style={{ left: `${startPct}%` }}
                            title={`Catatan: ${summary.concludedBaseline.toFixed(1)}`}
                          />
                          <span
                            className={`absolute w-3.5 h-3.5 rounded-full -translate-x-1/2 z-20 shadow-xs border-2 border-[#FFFFFF] ${
                              isGain ? "bg-[#7D753D]" : isDrop ? "bg-[#FE5E89]" : "bg-[#241F19]"
                            }`}
                            style={{ left: `${endPct}%` }}
                            title={`Poin Saat Ini: ${summary.finalScore.toFixed(1)}`}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    <p className="text-base sm:text-xs font-semibold text-[#5C5243]">Indikator Aspek</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch">
                      {meta.branches.map((branchLabel, idx) => {
                        const branchVal = areaBranches[idx];
                        const isFilled = typeof branchVal === "number";
                        return (
                          <div
                            key={branchLabel}
                            className="h-full min-h-[96px] sm:min-h-[88px] flex flex-col justify-between gap-2.5 p-3.5 sm:p-3 rounded-xl bg-[#FFFFFF] border border-[#E6DAC8]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <label
                                htmlFor={`branch-${areaKey}-${idx}`}
                                className="text-base sm:text-xs font-medium text-[#241F19] leading-snug"
                              >
                                {idx + 1}. {branchLabel}
                              </label>
                              <div className="flex items-center gap-2 shrink-0">
                                <span
                                  className={`text-base sm:text-xs font-bold tabular-nums ${
                                    !isFilled
                                      ? "text-[#786D5C]"
                                      : branchVal < 0
                                        ? "text-[#E07A5F]"
                                        : "text-[#D4AF37]"
                                  }`}
                                >
                                  {isFilled ? branchVal.toFixed(1) : "—"}
                                </span>
                                {isFilled && (
                                  <button
                                    type="button"
                                    onClick={() => onChangeBranchScore(areaKey, idx, null)}
                                    className="text-sm sm:text-[11px] text-[#786D5C] hover:text-[#A61B44] cursor-pointer min-h-[32px] px-1"
                                    aria-label={`Kosongkan indikator ${branchLabel}`}
                                  >
                                    Hapus
                                  </button>
                                )}
                              </div>
                            </div>
                            <ThumbSlider
                              id={`branch-${areaKey}-${idx}`}
                              min="-9"
                              max="9"
                              step="0.1"
                              value={isFilled ? branchVal : 0}
                              onChange={(e) =>
                                onChangeBranchScore(areaKey, idx, Number(e.target.value))
                              }
                              className="w-full"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {(areaKey === "BIO" || areaKey === "AEX") && (
                    <div
                      data-testid="physical-sensory-panel"
                      className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-[#F0F7FF] to-[#E6F0FA] border-2 border-[#60A5FA]/80 space-y-3.5 shadow-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-[#BFDBFE]/60">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB]" aria-hidden="true" />
                          <h4 className="text-sm sm:text-xs font-bold text-[#1E3A8A]">
                            {areaKey === "BIO"
                              ? "Pengukuran Difabel & Dampak Fisik (0–6)"
                              : "Pengukuran Difabel & Dampak Indra (0–6)"}
                          </h4>
                        </div>
                        <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#DBEAFE] text-[#1D4ED8] font-bold border border-[#93C5FD]">
                          {areaKey === "BIO" ? "(difabel fisik)" : "(difabel indra)"}
                        </span>
                      </div>

                      {areaKey === "BIO" && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 text-sm sm:text-xs text-[#1E3A8A] font-semibold">
                            <label htmlFor="motor-limitation-slider">
                              Tingkat Dampak / Disabilitas Fisik (0-6)
                            </label>
                            <span className="font-bold tabular-nums text-[#1D4ED8] bg-[#FFFFFF] px-2 py-0.5 rounded border border-[#BFDBFE]">
                              Level {profile.physicalSensoryNotes?.motorLimitation ?? 0}
                            </span>
                          </div>
                          <ThumbSlider
                            id="motor-limitation-slider"
                            data-testid="motor-limitation-slider"
                            min="0"
                            max="6"
                            step="1"
                            value={profile.physicalSensoryNotes?.motorLimitation ?? 0}
                            onChange={(e) =>
                              onUpdatePhysicalSensory({ motorLimitation: Number(e.target.value) })
                            }
                            className="w-full"
                          />
                          <p className="text-[11px] text-[#475569] leading-relaxed bg-white/80 p-2.5 rounded-lg border border-[#BFDBFE] space-y-1">
                            <strong>Panduan Level Difabel Fisik:</strong><br />
                            • <strong>Level 0:</strong> Tanpa hambatan fisik berarti.<br />
                            • <strong>Level 1:</strong> Pegal atau kaku ringan karena aktivitas harian.<br />
                            • <strong>Level 2:</strong> Mobilitas terbatas ringan (perlu jeda sering atau alat bantu ringan).<br />
                            • <strong>Level 3:</strong> Hambatan gerak moderat (nyeri sendi kronis / keletihan otot).<br />
                            • <strong>Level 4:</strong> Keterbatasan fisik signifikan yang memengaruhi sebagian aktivitas.<br />
                            • <strong>Level 5:</strong> Ketergantungan pada alat bantu mobilitas utama (kursi roda / kruk).<br />
                            • <strong>Level 6:</strong> Difabel fisik berat / total yang memerlukan bantuan penuh dalam mobilitas.
                          </p>
                        </div>
                      )}

                      {areaKey === "AEX" && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 text-sm sm:text-xs text-[#1E3A8A] font-semibold">
                            <label htmlFor="sensory-fatigue-slider">
                              Tingkat Dampak / Disabilitas Indra (0-6)
                            </label>
                            <span className="font-bold tabular-nums text-[#1D4ED8] bg-[#FFFFFF] px-2 py-0.5 rounded border border-[#BFDBFE]">
                              Level {profile.physicalSensoryNotes?.sensoryFatigue ?? 0}
                            </span>
                          </div>
                          <ThumbSlider
                            id="sensory-fatigue-slider"
                            data-testid="sensory-fatigue-slider"
                            min="0"
                            max="6"
                            step="1"
                            value={profile.physicalSensoryNotes?.sensoryFatigue ?? 0}
                            onChange={(e) =>
                              onUpdatePhysicalSensory({ sensoryFatigue: Number(e.target.value) })
                            }
                            className="w-full"
                          />
                          <p className="text-[11px] text-[#475569] leading-relaxed bg-white/80 p-2.5 rounded-lg border border-[#BFDBFE] space-y-1">
                            <strong>Panduan Level Difabel Indra:</strong><br />
                            • <strong>Level 0:</strong> Panca indra stabil tanpa alat bantu.<br />
                            • <strong>Level 1:</strong> Menggunakan kacamata/lensa kontak koreksi ringan.<br />
                            • <strong>Level 2:</strong> Menggunakan alat bantu dengar ringan atau kacamata minus tebal.<br />
                            • <strong>Level 3:</strong> Sensitivitas sensorik tinggi / kelelahan indra di keramaian.<br />
                            • <strong>Level 4:</strong> Hambatan penglihatan / pendengaran moderat.<br />
                            • <strong>Level 5:</strong> Low vision / gangguan sensorik berat yang membatasi komunikasi.<br />
                            • <strong>Level 6:</strong> Difabel sensorik total / parah (tuna rungu/tuna netra penuh).
                          </p>
                        </div>
                      )}

                      <input
                        type="text"
                        value={profile.physicalSensoryNotes?.note ?? ""}
                        onChange={(e) => onUpdatePhysicalSensory({ note: e.target.value })}
                        placeholder="Catatan kondisi difabel (opsional)..."
                        aria-label="Catatan kondisi difabel fisik atau indra"
                        className="w-full px-3 py-2.5 rounded-lg border border-[#BFDBFE] bg-[#FFFFFF] text-base sm:text-xs text-[#241F19] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#3B82F6]"
                      />
                    </div>
                  )}
                </div>
              );
            };

            return (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-5 flex flex-col gap-2.5">
                  {LIFE_AREA_ORDER.map((key, index) => {
                    const meta = LIFE_AREAS[key];
                    const score = profile.lifeDeck[key];
                    const isActive = key === selectedArea;
                    return (
                      <div key={key} className="space-y-2">
                        <button
                          type="button"
                          aria-expanded={isActive}
                          data-testid={`aspect-btn-${key}`}
                          onClick={() => {
                            if (!isDesktopLg) {
                              onSelectArea(isActive ? null : key);
                            } else {
                              onSelectArea(key);
                            }
                          }}
                          className={`w-full flex items-center justify-between px-4 py-3 sm:py-2.5 rounded-xl border text-left transition-colors min-h-[72px] sm:min-h-[60px] cursor-pointer ${
                            isActive
                              ? "bg-[#241F19] text-[#FCF8F2] border-[#C4AC82] ring-1 ring-[#C4AC82]"
                              : "bg-[#FCF8F2] text-[#241F19] border-[#E6DAC8] hover:bg-[#F4EBDD]"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0 pr-2">
                            <LifeAreaSymbol
                              area={key}
                              className={`w-6 h-6 shrink-0 ${
                                isActive ? "text-[#C4AC82]" : "text-[#7A633A]"
                              }`}
                            />
                            <div className="min-w-0">
                              <p className="text-[18px] sm:text-sm font-semibold leading-snug truncate">
                                <span className="sm:hidden">{index + 1}. {key}</span>
                                <span className="hidden sm:inline">{index + 1}. {key} · {meta.title}</span>
                              </p>
                              <p
                                className={`text-sm sm:text-xs leading-snug mt-0.5 truncate ${
                                  isActive ? "text-[#E6DAC8]" : "text-[#786D5C]"
                                }`}
                              >
                                {meta.subtitle}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {semuDeltas[key] !== undefined && (
                              <span
                                data-testid={`aspect-btn-semu-${key}`}
                                className="px-1.5 py-0.5 rounded bg-[#12100E] border border-[#4ECDC4]/75 font-mono text-xs sm:text-[11px] font-bold text-[#4ECDC4] tabular-nums leading-none"
                              >
                                ~{semuDeltas[key]! >= 0 ? "+" : ""}
                                {semuDeltas[key]!.toFixed(1)}
                              </span>
                            )}
                            <span
                              className={`px-2.5 py-1 rounded-lg font-display text-xl sm:text-lg font-bold tabular-nums leading-none border ${
                                isActive
                                  ? `bg-[#12100E] border-[#D4AF37]/60 ${
                                      score < 0 ? "text-[#E07A5F]" : "text-[#F5E6B8]"
                                    }`
                                  : `bg-[#1C1915] border-[#D4AF37]/50 ${
                                      score < 0 ? "text-[#E07A5F]" : "text-[#F5E6B8]"
                                    }`
                              }`}
                            >
                              {score.toFixed(1)}
                            </span>
                            {!isDesktopLg && (
                              <ChevronDown
                                className={`w-5 h-5 transition-transform ${
                                  isActive ? "rotate-180 text-[#C4AC82]" : "text-[#786D5C]"
                                }`}
                                aria-hidden="true"
                              />
                            )}
                          </div>
                        </button>

                        {!isDesktopLg && isActive && (
                          <div className="pt-0.5 pb-1">{renderAspectDetailPanel(key)}</div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {isDesktopLg && (
                  <div className="lg:col-span-7">
                    {selectedArea === null ? (
                      <div
                        data-testid="aspect-unselected-card"
                        className="bg-[#FCF8F2] border border-dashed border-[#C4AC82] rounded-2xl p-6 sm:p-8 flex flex-col items-center justify-center text-center space-y-2 min-h-[260px]"
                      >
                        <p className="font-display text-xl text-[#241F19]">Pilih Aspek</p>
                        <p className="text-xs text-[#5C5243] max-w-sm leading-relaxed">
                          Pilih aspek di sebelah kiri untuk mengatur indikatornya.
                        </p>
                      </div>
                    ) : (
                      renderAspectDetailPanel(selectedArea)
                    )}
                  </div>
                )}
              </div>
            );
          })()}

        {/* TAB 2: 9-Question Casual Indonesian Quick Check-In */}
        {activeTab === "checkin" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
            {LIFE_AREA_ORDER.map((key, idx) => {
              const meta = LIFE_AREAS[key];
              const val = profile.quickCheckIn[key];
              return (
                <div
                  key={key}
                  className="h-full min-h-[196px] flex flex-col justify-between gap-3 p-4 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <LifeAreaSymbol area={key} className="w-6 h-6 text-[#2F5480] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-base sm:text-xs font-bold text-[#2F5480] leading-snug">
                          <span className="sm:hidden">{idx + 1}. {key}</span>
                          <span className="hidden sm:inline">{idx + 1}. {key} · {meta.title}</span>
                        </p>
                        <p className="text-sm sm:text-[11px] font-medium text-[#786D5C] leading-snug">
                          {meta.subtitle}
                        </p>
                        <p className="text-[18px] sm:text-sm font-medium text-[#241F19] mt-1 leading-snug">
                          {meta.quickQuestion}
                        </p>
                      </div>
                    </div>
                    {typeof val === "number" && (
                      <CheckCircle2
                        className="w-5 h-5 text-[#7D753D] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    )}
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-sm sm:text-xs tabular-nums">
                      <span className="text-[#5C5243] font-medium">Skala -9 hingga +9</span>
                      <span
                        className={`font-bold ${
                          typeof val !== "number"
                            ? "text-[#786D5C]"
                            : val < 0
                              ? "text-[#E07A5F]"
                              : "text-[#D4AF37]"
                        }`}
                      >
                        {typeof val === "number" ? val.toFixed(1) : "Belum diisi"}
                      </span>
                    </div>
                    <ThumbSlider
                      min="-9"
                      max="9"
                      step="0.1"
                      aria-label={`Slider check-in ${meta.title}`}
                      value={typeof val === "number" ? val : 0}
                      onChange={(e) => onChangeQuickCheckIn(key, Number(e.target.value))}
                      className="w-full"
                    />
                    <div className="grid grid-cols-7 gap-1">
                      {[-9, -6, -3, 0, 3, 6, 9].map((num) => (
                        <button
                          key={num}
                          type="button"
                          aria-label={`${meta.title} nilai ${num}`}
                          aria-pressed={val === num}
                          onClick={() => onChangeQuickCheckIn(key, num)}
                          className={`min-h-[44px] sm:min-h-[36px] rounded-lg text-sm sm:text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                            val === num
                              ? "bg-[#241F19] text-[#C4AC82] border border-[#C4AC82]"
                              : "bg-[#FFFFFF] border border-[#E6DAC8] text-[#5C5243] hover:bg-[#F4EBDD]"
                          }`}
                        >
                          {num > 0 ? `+${num}` : num}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-start justify-between gap-4 text-sm sm:text-[11px] text-[#786D5C]">
                    <span className="text-left leading-snug">{meta.quickLowLabel}</span>
                    <span className="text-right leading-snug">{meta.quickHighLabel}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 3: Dedicated Active Habits Workspace + Shadow Potential Scale + Custom Form */}
        {activeTab === "habits" && (
          <div className="space-y-6" data-testid="active-habits-workspace">
            {/* Live Skala Potensi Bayang-Bayang */}
            <div
              data-testid="habit-shadow-scale"
              className="p-4 sm:p-5 rounded-2xl bg-[#1C1915] text-[#FCF8F2] border border-[#C4AC82]/45 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <SlidersHorizontal className="w-5 h-5 text-[#6992C1]" aria-hidden="true" />
                  <h3 className="font-display text-xl sm:text-lg text-[#FCF8F2]">
                    Skala Potensi Bayang-Bayang
                  </h3>
                </div>
                <span
                  data-testid="shadow-scale-value"
                  className={`font-display text-2xl font-bold tabular-nums ${
                    habitShadowScalePct >= 65
                      ? "text-[#FE5E89]"
                      : habitShadowScalePct >= 35
                        ? "text-[#6992C1]"
                        : "text-[#B8AF74]"
                  }`}
                >
                  {habitShadowScalePct}%
                </span>
              </div>

              <div className="h-2.5 rounded-full bg-[#2E2820] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    habitShadowScalePct >= 65
                      ? "bg-[#FE5E89]"
                      : habitShadowScalePct >= 35
                        ? "bg-[#6992C1]"
                        : "bg-[#7D753D]"
                  }`}
                  style={{ width: `${habitShadowScalePct}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-sm sm:text-[11px] text-[#E6DAC8]">
                <span>
                  {activeRitualCount} Ritme Pembina · {activeEscapeCount} Pola Penguras
                </span>
                <span>
                  {habitShadowScalePct >= 65
                    ? "Tinggi — aktifkan ritme penyeimbang"
                    : habitShadowScalePct >= 35
                      ? "Sedang — perkuat pembina energi"
                      : "Terkendali"}
                </span>
              </div>
            </div>

            {/* Two Dedicated Habit Columns */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="p-4 rounded-2xl bg-[#FCF8F2] border border-[#E6DAC8] space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-xl sm:text-lg text-[#554F24]">Ritme Pembina Energi</h3>
                  <span className="text-sm sm:text-[11px] font-semibold text-[#554F24] tabular-nums">
                    {activeRitualCount}/{ritualHabits.length} aktif
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {ritualHabits.map((habit) => (
                    <div key={habit.id} className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        aria-pressed={habit.active}
                        onClick={() => onToggleHabit(habit.id)}
                        className={`px-3.5 py-2.5 sm:py-2 rounded-xl text-base sm:text-xs font-medium border transition-colors min-h-[44px] sm:min-h-[40px] cursor-pointer text-left ${
                          habit.active
                            ? "bg-[#7D753D] text-[#FCF8F2] border-[#7D753D]"
                            : "bg-[#FFFFFF] text-[#241F19] border-[#E6DAC8] hover:bg-[#F4EBDD]"
                        }`}
                      >
                        {habit.active ? "✓ " : "+ "}
                        {habit.label}
                        {habit.area ? ` (${habit.area})` : ""}
                      </button>
                      {habit.isCustom && (
                        <button
                          type="button"
                          onClick={() => onDeleteCustomHabit(habit.id)}
                          aria-label={`Hapus ${habit.label}`}
                          className="p-2.5 sm:p-2 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-[#786D5C] hover:text-[#A61B44] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#FCF8F2] border border-[#E6DAC8] space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-xl sm:text-lg text-[#A61B44]">Pola Penguras / Pelarian</h3>
                  <span className="text-sm sm:text-[11px] font-semibold text-[#A61B44] tabular-nums">
                    {activeEscapeCount}/{escapeHabits.length} aktif
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {escapeHabits.map((habit) => (
                    <div key={habit.id} className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        aria-pressed={habit.active}
                        onClick={() => onToggleHabit(habit.id)}
                        className={`px-3.5 py-2.5 sm:py-2 rounded-xl text-base sm:text-xs font-semibold border transition-colors min-h-[44px] sm:min-h-[40px] cursor-pointer text-left ${
                          habit.active
                            ? "bg-[#FE5E89] text-[#241F19] border-[#FE5E89]"
                            : "bg-[#FFFFFF] text-[#241F19] border-[#E6DAC8] hover:bg-[#F4EBDD]"
                        }`}
                      >
                        {habit.active ? "✓ " : "• "}
                        {habit.label}
                        {habit.area ? ` (${habit.area})` : ""}
                      </button>
                      {habit.isCustom && (
                        <button
                          type="button"
                          onClick={() => onDeleteCustomHabit(habit.id)}
                          aria-label={`Hapus ${habit.label}`}
                          className="p-2.5 sm:p-2 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-[#786D5C] hover:text-[#A61B44] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Form Isi Sendiri (Custom Habit Entry with 'Tidak tahu' auto-analysis) */}
            <form
              data-testid="custom-habit-form"
              onSubmit={(e) => void handleSubmitCustomHabit(e)}
              className="p-4 rounded-2xl bg-[#FCF8F2] border border-[#E6DAC8] space-y-3"
            >
              <h4 className="font-display text-lg sm:text-base text-[#241F19]">
                Tambah Kebiasaan Pribadi
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <input
                  type="text"
                  data-testid="custom-habit-input"
                  value={customHabitLabel}
                  onChange={(e) => setCustomHabitLabel(e.target.value)}
                  placeholder="Tulis kebiasaanmu..."
                  aria-label="Nama kebiasaan pribadi"
                  className="sm:col-span-5 px-3.5 py-2.5 rounded-xl border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-xs text-[#241F19] placeholder:text-[#786D5C] min-h-[46px] sm:min-h-[40px]"
                />
                <select
                  data-testid="custom-habit-kind-select"
                  value={customHabitKind}
                  onChange={(e) =>
                    setCustomHabitKind(e.target.value as "ritual" | "escape" | "unknown")
                  }
                  aria-label="Jenis kebiasaan"
                  className="sm:col-span-3 px-3 py-2.5 rounded-xl border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-xs text-[#241F19] min-h-[46px] sm:min-h-[40px]"
                >
                  <option value="unknown">Tidak tahu (Otomatis)</option>
                  <option value="ritual">Ritme Pembina (+)</option>
                  <option value="escape">Pola Penguras (-)</option>
                </select>
                <select
                  data-testid="custom-habit-area-select"
                  value={customHabitArea}
                  onChange={(e) => setCustomHabitArea(e.target.value as LifeAreaKey | "unknown")}
                  aria-label="Area Navax terdampak"
                  className="sm:col-span-2 px-3 py-2.5 rounded-xl border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-xs text-[#241F19] min-h-[46px] sm:min-h-[40px]"
                >
                  <option value="unknown">Area Otomatis</option>
                  {LIFE_AREA_ORDER.map((k) => (
                    <option key={k} value={k}>
                      {k} · {LIFE_AREAS[k].subtitle}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  data-testid="custom-habit-submit"
                  disabled={customHabitLabel.trim().length < 2 || customHabitAnalyzing}
                  className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#241F19] hover:bg-[#383028] disabled:opacity-50 text-[#FCF8F2] text-base sm:text-xs font-semibold min-h-[46px] sm:min-h-[40px] cursor-pointer"
                >
                  {customHabitAnalyzing ? (
                    <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Plus className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>{customHabitAnalyzing ? "Analisa..." : "Tambah"}</span>
                </button>
              </div>

              {customHabitFeedback && (
                <p
                  data-testid="custom-habit-analysis-feedback"
                  className="text-base sm:text-xs font-medium text-[#554F24] bg-[#FFFFFF] border border-[#7D753D]/45 rounded-xl px-3 py-2"
                >
                  {customHabitFeedback}
                </p>
              )}
            </form>
          </div>
        )}

        {/* TAB 4: Shadow Patterns (Active-Only Automatic Detection across 8 Patterns) */}
        {activeTab === "shadows" && (
          <div className="space-y-4" data-testid="shadow-patterns-panel">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-[#2F5480]" aria-hidden="true" />
                <span className="text-base sm:text-xs font-semibold text-[#2F5480] tabular-nums">
                  {activeShadowsCount} aktif dari {shadowPatterns.length} pola
                </span>
              </div>
            </div>

            {activeShadowsCount === 0 ? (
              <div
                data-testid="shadow-empty-state"
                className="p-6 rounded-2xl bg-[#6992C1]/10 border border-dashed border-[#6992C1]/45 text-center space-y-2"
              >
                <CheckCircle2 className="w-7 h-7 text-[#7D753D] mx-auto" aria-hidden="true" />
                <p className="font-display text-xl sm:text-lg text-[#241F19]">
                  Ritme poinmu saat ini seimbang
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {shadowPatterns
                  .filter((pattern) => pattern.active)
                  .map((pattern) => (
                    <div
                      key={pattern.id}
                      data-testid={`shadow-card-${pattern.id}`}
                      className="p-4 rounded-xl border bg-[#6992C1]/10 border-[#6992C1]/45 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="font-display text-xl sm:text-lg text-[#241F19]">{pattern.title}</h3>
                          <p className="text-sm sm:text-[11px] text-[#2F5480]">{pattern.subtitle}</p>
                        </div>
                        <span className="text-sm sm:text-[11px] font-semibold tabular-nums px-2.5 py-1 rounded-md bg-[#FE5E89]/20 text-[#A61B44]">
                          Aktif · {pattern.intensity}%
                        </span>
                      </div>

                      <div className="h-1.5 rounded-full bg-[#E6DAC8] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300 bg-gradient-to-r from-[#6992C1] to-[#FE5E89]"
                          style={{ width: `${pattern.intensity}%` }}
                        />
                      </div>

                      <div className="space-y-1 text-base sm:text-xs">
                        <p className="text-[#5C5243]">{pattern.triggerReason}</p>
                        <p className="text-[#241F19]">
                          <strong>Penyeimbang:</strong> {pattern.antidote}
                        </p>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Expert & Smart Sync Panel */}
      <ExpertSyncPanel
        expertSync={profile.expertSync}
        smartDevices={profile.smartDevices}
        onToggleEnabled={onToggleExpertEnabled}
        onChangeMetric={onChangeExpertMetric}
        onToggleDevice={onToggleDevice}
        onSimulateSync={onSimulateSync}
        onClearOverrides={onClearOverrides}
      />

      {/* Note for U Personal Assistant Modal Dialog */}
      {showNoteForUModal && aiInsight && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="note-for-u-modal-title"
          data-testid="note-for-u-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="max-w-lg w-full bg-[#FFFFFF] rounded-3xl border border-[#E6DAC8] p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-[#E6DAC8] pb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#241F19] text-[#C4AC82] flex items-center justify-center shrink-0">
                  <Feather className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="note-for-u-modal-title"
                    className="font-display text-[20px] sm:text-lg text-[#241F19] truncate"
                  >
                    Note for U
                  </h3>
                </div>
              </div>
              <button
                type="button"
                aria-label="Tutup dialog Note for U"
                onClick={() => setShowNoteForUModal(false)}
                className="p-2 rounded-lg text-[#786D5C] hover:text-[#241F19] hover:bg-[#F4EBDD] cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-[#FDF9F3] border border-[#E6DAC8] space-y-2.5">
              <p className="font-display text-[18px] sm:text-base font-bold text-[#241F19]">
                {aiInsight.headline}
              </p>
              <p className="text-base sm:text-sm text-[#5C5243] leading-relaxed">
                {aiInsight.summary}
              </p>
              <div className="pt-2 border-t border-[#E6DAC8]/70 space-y-1.5 text-base sm:text-sm">
                <p className="text-[#241F19]">
                  <strong className="text-[#7A633A]">Aksi Prioritas:</strong> {aiInsight.actionStep}
                </p>
                {aiInsight.watchOut && (
                  <p className="text-[#5C5243]">
                    <strong className="text-[#A61B44]">Catatan Jaga Batas:</strong> {aiInsight.watchOut}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end pt-2">
              <button
                type="button"
                data-testid="modal-sync-to-vechold-btn"
                onClick={() => {
                  handleSyncNoteToSteps();
                  setShowNoteForUModal(false);
                  onGoToStep?.(3);
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 sm:py-2.5 rounded-xl bg-gradient-to-r from-[#C4AC82] to-[#FE5E89] hover:opacity-95 text-[#1C1915] text-base sm:text-xs font-bold min-h-[48px] sm:min-h-[42px] cursor-pointer shadow-xs"
              >
                <span>Terapkan ke Vec-Hold</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
