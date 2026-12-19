import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Feather,
  Gauge,
  History,
  Lock,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  User,
  Users,
  Zap,
} from "lucide-react";
import {
  ACTION_DRIVERS,
  CONTAINER_MEASURES,
  INNER_STATES,
  LIFE_AREAS,
  LIFE_AREA_ORDER,
  getConflictingInnerStates,
} from "../lib/lifeAreas";
import {
  buildRelationshipActionPlanDraft,
  computeActionTriangulation,
  computeAverageScore,
  computeDynamicActionDelta,
  computeMoveAndHold,
  computePostSynergyTargetMetrics,
  computeSecondaryActionImpacts,
  computeShadowPatterns,
  computeSyncAndRipple,
  computeTable33Breakdown,
  getSortedAreas,
  resolveRelationshipConfig,
} from "../lib/engine";
import { computeRecentNotesVecHoldImpact } from "../lib/progressNotes";
import { FaceAvatar } from "./FaceAvatar";
import { LifeAreaSymbol } from "./LifeAreaSymbol";
import { StepSubHeader } from "./StepSubHeader";
import { ThumbSlider } from "./ThumbSlider";
import type {
  ActionDriverKey,
  ActiveFocusAction,
  AppStep,
  ContainerMeasureKey,
  LifeAreaKey,
  MoveAndHoldStory,
  MoveHoldPerspective,
  PotentialKeyProfile,
} from "../lib/types";

interface MoveAndHoldStepProps {
  profile: PotentialKeyProfile;
  perspective: MoveHoldPerspective;
  onChangePerspective: (target: MoveHoldPerspective) => void;
  onUpdateStory: <K extends keyof MoveAndHoldStory>(field: K, value: MoveAndHoldStory[K]) => void;
  onAutoPopulateStory?: () => void;
  onSetActiveFocusAction: (action: ActiveFocusAction | null) => void;
  onCompleteFocusAction: (action: ActiveFocusAction, note?: string) => void;
  onRunManualStep?: (areaKey: LifeAreaKey, stepTitle: string, progressNote: string) => void;
  onUpdateDriver: (key: ActionDriverKey, value: number) => void;
  onUpdateMeasure: (key: Exclude<ContainerMeasureKey, "HAB">, value: number) => void;
  onResetTable33: () => void;
  onToggleInnerState: (id: string) => void;
  onToggleRippleApplied: () => void;
  onOpenShadowPatterns?: () => void;
  onOpenNavaxArea?: (area: LifeAreaKey) => void;
  onGoToStep: (step: AppStep) => void;
}

interface DecisionEvalResult {
  answers: {
    readiness_gate?: { type: "noul"; noul: number; confidence: number };
    primary_lever?: {
      type: "choice";
      choice: string;
      confidence: number;
      probabilities: Record<string, number>;
    };
    burnout_risk?: {
      type: "score";
      score: number;
      confidence: number;
      legend: Record<string, string>;
    };
  };
  burnoutLegend: string[];
}

interface FastInsightData {
  headline: string;
  summary: string;
  actionStep: string;
  watchOut: string;
}

const LEVER_LABELS: Record<string, string> = {
  lower_friction: "Kurangi Hambatan & Pecah Langkah Jadi Kecil",
  push_momentum: "Gas Eksekusi Nyata Hari Ini",
  restore_capacity: "Pulihkan Tenaga & Ruang Tampung Dulu",
  sharpen_focus: "Pertajam Satu Prioritas Utama",
};

const HURDLE_LEVELS: Array<{ level: 1 | 2 | 3; label: string }> = [
  { level: 1, label: "Ringan" },
  { level: 2, label: "Sedang" },
  { level: 3, label: "Berat" },
];

export const MoveAndHoldStep: React.FC<MoveAndHoldStepProps> = ({
  profile,
  perspective,
  onChangePerspective,
  onUpdateStory,
  onAutoPopulateStory,
  onSetActiveFocusAction,
  onCompleteFocusAction,
  onRunManualStep,
  onUpdateDriver,
  onUpdateMeasure,
  onResetTable33,
  onToggleInnerState,
  onToggleRippleApplied,
  onOpenShadowPatterns,
  onOpenNavaxArea,
  onGoToStep,
}) => {
  const [decisionResult, setDecisionResult] = useState<DecisionEvalResult | null>(null);
  const [fastInsight, setFastInsight] = useState<FastInsightData | null>(null);
  const [analyzeLoading, setAnalyzeLoading] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [completionNote, setCompletionNote] = useState("");

  // Saran Prioritas internal view tab (self / partner_b / combined) when synced & mobile dropdown state
  const [priorityTab, setPriorityTab] = useState<MoveHoldPerspective>(perspective);
  const [mobilePriorityOpen, setMobilePriorityOpen] = useState<boolean>(false);

  // Catatan Langkah 1–4 horizontal card-by-card carousel + manual progress + AI impact analysis
  const [storyStepIdx, setStoryStepIdx] = useState<number>(0);
  const [manualProgressNote, setManualProgressNote] = useState("");
  const [stepAiLoading, setStepAiLoading] = useState(false);
  const [stepAiAnalysis, setStepAiAnalysis] = useState<FastInsightData | null>(null);
  const focusBannerRef = useRef<HTMLElement>(null);

  // Sticky top-right mini gauges appear only after scrolling past the main Daya Gerak / Ruang Tampung cards
  const [showStickyGauges, setShowStickyGauges] = useState(false);
  const gaugesGridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const updateStickyGauges = () => {
      const el = gaugesGridRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setShowStickyGauges(rect.bottom < 165);
    };
    updateStickyGauges();
    window.addEventListener("scroll", updateStickyGauges, { passive: true });
    window.addEventListener("resize", updateStickyGauges);
    return () => {
      window.removeEventListener("scroll", updateStickyGauges);
      window.removeEventListener("resize", updateStickyGauges);
    };
  }, []);

  const syncedCompanions = profile.ripplePeople.filter(
    (p) => p.isSynced && p.syncStatus !== "pending"
  );
  const syncAnalysis = computeSyncAndRipple(
    profile,
    syncedCompanions,
    profile.rippleCount,
    profile.relationshipLens
  );

  const hasPartnerB = profile.rippleCount >= 2 && syncedCompanions.length >= 1;
  const hasPartnerC = profile.rippleCount >= 3 && syncedCompanions.length >= 2;

  const activePerspective: MoveHoldPerspective =
    perspective === "self"
      ? "self"
      : perspective === "partner_c"
        ? hasPartnerC
          ? "partner_c"
          : hasPartnerB
            ? "partner_b"
            : "self"
        : hasPartnerB
          ? perspective
          : "self";

  const activePriorityTab: MoveHoldPerspective =
    !hasPartnerB
      ? "self"
      : priorityTab === "partner_c" && !hasPartnerC
        ? "partner_b"
        : priorityTab;

  const targetMetrics = computePostSynergyTargetMetrics(
    profile,
    activePerspective,
    syncAnalysis
  );
  const priorityMetrics = computePostSynergyTargetMetrics(
    profile,
    activePriorityTab,
    syncAnalysis
  );
  const selfMetrics = computeMoveAndHold(profile, {
    moveDelta: syncAnalysis.moveDelta,
    holdDelta: syncAnalysis.holdDelta,
  });
  const table33 = computeTable33Breakdown(profile);
  const isPartnerView = activePerspective === "partner_b" || activePerspective === "partner_c";
  const partnerProfile = syncedCompanions[0]
    ? {
        ...profile,
        name: syncedCompanions[0].name,
        lifeDeck: syncedCompanions[0].lifeDeck,
        actionDrivers: {},
        containerMeasures: {},
      }
    : null;
  const partnerTable33 = partnerProfile ? computeTable33Breakdown(partnerProfile) : null;
  const hasCustomTable33 =
    Object.keys(profile.actionDrivers ?? {}).length > 0 ||
    Object.keys(profile.containerMeasures ?? {}).filter((k) => k !== "HAB").length > 0;
  const triangulation = computeActionTriangulation(profile);
  const activeShadows = computeShadowPatterns(profile).filter((s) => s.active);
  const sortedAreas = getSortedAreas(profile.lifeDeck);

  const relConfig = resolveRelationshipConfig(
    profile.relationshipLens,
    profile.customRelationshipLabel,
    profile.customRelationshipAreas
  );
  const noteImpact = computeRecentNotesVecHoldImpact(profile.progressNotes ?? []);

  // Combined partner blindspots & friction triggers for Rekan / Bersama mode
  const combinedShadowClashes = syncAnalysis.ledger.filter((item) => item.sign === "-");

  const handleAutoFillStoryFromNavax = () => {
    const draft = buildRelationshipActionPlanDraft(
      profile,
      targetMetrics,
      activeShadows,
      sortedAreas[0]?.key ?? "ROL"
    );

    onUpdateStory("desireTargetArea", draft.desireTargetArea);
    onUpdateStory("desireGoal", draft.desireGoal);
    onUpdateStory("currentMove", draft.currentMove);
    onUpdateStory("hurdle", draft.hurdle);
    onUpdateStory("hurdleLevel", draft.hurdleLevel);
    onUpdateStory("roomToHoldNote", draft.roomToHoldNote);
    onAutoPopulateStory?.();
  };

  const partnerBName = syncedCompanions[0]?.name.trim() || "Rekan";
  const partnerCName = syncedCompanions[1]?.name.trim() || "Rekan 2";

  const perspectiveTabs: Array<{
    id: MoveHoldPerspective;
    label: string;
    kind: "self" | "partner" | "combined";
  }> = [
    { id: "self", label: `Individu (${profile.name.trim() || "Kamu"})`, kind: "self" },
    ...(hasPartnerB
      ? [{ id: "partner_b" as const, label: `Rekan (${partnerBName})`, kind: "partner" as const }]
      : []),
    ...(hasPartnerC
      ? [{ id: "partner_c" as const, label: `Rekan (${partnerCName})`, kind: "partner" as const }]
      : []),
    ...(hasPartnerB
      ? [{ id: "combined" as const, label: "Bersama", kind: "combined" as const }]
      : []),
  ];

  // Active avatar & big display name for Requirement #18
  const activeSubjectAvatar =
    activePerspective === "self"
      ? profile.aiCardDataUrl || profile.avatarDataUrl
      : activePerspective === "partner_b"
        ? syncedCompanions[0]?.avatarUrl
        : activePerspective === "partner_c"
          ? syncedCompanions[1]?.avatarUrl
          : profile.aiCardDataUrl || profile.avatarDataUrl;

  const activeSubjectDisplayName =
    activePerspective === "combined"
      ? `${profile.name.trim() || "Kamu"} & ${partnerBName}`
      : targetMetrics.targetName;

  const parseSafeJson = async (res: Response) => {
    const raw = await res.text();
    try {
      return JSON.parse(raw) as Record<string, any>;
    } catch {
      return { error: `Respon server tidak valid (HTTP ${res.status}).` };
    }
  };

  const handleAnalyzeAndReflect = async () => {
    setAnalyzeLoading(true);
    setAnalyzeError(null);
    const summary: Record<string, number> = {};
    for (const k of LIFE_AREA_ORDER) {
      summary[LIFE_AREAS[k].title] = profile.lifeDeck[k];
    }

    try {
      const [evalOutcome, insightOutcome] = await Promise.allSettled([
        fetch("/api/decisions/evaluate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            profileSummary: summary,
            story: profile.moveAndHoldStory,
            moveScore: targetMetrics.effectiveMove,
            holdScore: targetMetrics.effectiveHold,
            innerStates: profile.innerStates,
            scope: targetMetrics.targetName,
          }),
        }).then(async (res) => ({ ok: res.ok, data: await parseSafeJson(res) })),
        fetch("/api/insights/fast", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contextType: "move_hold",
            payload: {
              scope: targetMetrics.targetName,
              story: profile.moveAndHoldStory,
              baseMove: targetMetrics.baseMove,
              effectiveMove: targetMetrics.effectiveMove,
              baseHold: targetMetrics.baseHold,
              effectiveHold: targetMetrics.effectiveHold,
              habitsCycleScore: selfMetrics.habitsCycleScore,
              innerStates: profile.innerStates,
              lowAreas: targetMetrics.recommendations.map((r) => `${r.title}: ${r.score}`),
            },
          }),
        }).then(async (res) => ({ ok: res.ok, data: await parseSafeJson(res) })),
      ]);

      let evalData: DecisionEvalResult | null = null;
      if (evalOutcome.status === "fulfilled" && evalOutcome.value.ok && evalOutcome.value.data?.answers) {
        evalData = evalOutcome.value.data as unknown as DecisionEvalResult;
      }

      let insightData: FastInsightData | null = null;
      if (insightOutcome.status === "fulfilled" && insightOutcome.value.ok && insightOutcome.value.data?.insight) {
        insightData = insightOutcome.value.data.insight as FastInsightData;
      }

      // If network call timed out, failed, or server had no API key, fall back to robust local evaluation
      if (!evalData) {
        const readinessRatio = Math.max(0.3, Math.min(0.95, (targetMetrics.effectiveHold + 9) / 18));
        const burnoutScore = targetMetrics.burnoutWarning ? 2.6 : targetMetrics.effectiveHold < 4.8 ? 1.7 : 0.5;
        evalData = {
          answers: {
            readiness_gate: {
              type: "noul",
              noul: Math.round(readinessRatio * 100) / 100,
              confidence: 0.9,
            },
            primary_lever: {
              type: "choice",
              choice: targetMetrics.recommendations[0]?.title ?? "Body & Energy",
              confidence: 0.88,
              probabilities: {},
            },
            burnout_risk: {
              type: "score",
              score: burnoutScore,
              confidence: 0.9,
              legend: {
                "0": "Aman & Seimbang",
                "1": "Waspada Beban",
                "2": "Kapasitas Menipis",
                "3": "Batas Kritis",
              },
            },
          },
          burnoutLegend: [
            "Aman & Seimbang",
            "Waspada Beban",
            "Kapasitas Menipis",
            "Batas Kritis",
          ],
        };
      }

      if (!insightData) {
        const topRec = targetMetrics.recommendations[0];
        insightData = {
          headline: `Ritme ${targetMetrics.targetName}: Gerak ${targetMetrics.effectiveMove.toFixed(1)} · Ruang ${targetMetrics.effectiveHold.toFixed(1)}`,
          summary: targetMetrics.verdictIndonesian,
          actionStep: topRec ? `${topRec.title}: ${topRec.tip}` : "Jaga ritme langkah kecil harian.",
          watchOut: targetMetrics.burnoutWarning
            ? "Dorongan aksi melampaui ruang napas. Jeda 15 menit tanpa layar sebelum menambah tugas."
            : "Pertahankan batas jam istirahat agar ritme tetap stabil.",
        };
      }

      setDecisionResult(evalData);
      setFastInsight(insightData);
      setAnalyzeError(null);
    } catch {
      // Local fallback in case of uncaught exception
      const topRec = targetMetrics.recommendations[0];
      setDecisionResult({
        answers: {
          readiness_gate: { type: "noul", noul: 0.75, confidence: 0.85 },
          primary_lever: {
            type: "choice",
            choice: topRec?.title ?? "Body & Energy",
            confidence: 0.85,
            probabilities: {},
          },
          burnout_risk: {
            type: "score",
            score: targetMetrics.burnoutWarning ? 2.5 : 0.6,
            confidence: 0.85,
            legend: {},
          },
        },
        burnoutLegend: ["Aman & Seimbang", "Waspada Beban", "Kapasitas Menipis", "Batas Kritis"],
      });
      setFastInsight({
        headline: `Ritme ${targetMetrics.targetName}: Gerak ${targetMetrics.effectiveMove.toFixed(1)} · Ruang ${targetMetrics.effectiveHold.toFixed(1)}`,
        summary: targetMetrics.verdictIndonesian,
        actionStep: topRec?.tip ?? "Ambil satu langkah kecil yang terukur.",
        watchOut: "Jaga konsistensi jeda harian agar energi tidak drop.",
      });
      setAnalyzeError(null);
    } finally {
      setAnalyzeLoading(false);
    }
  };

  const handleRunManualStepAction = () => {
    const areaKey = profile.moveAndHoldStory.desireTargetArea;
    const stepTitle =
      profile.moveAndHoldStory.currentMove.trim() ||
      `Langkah fokus ${LIFE_AREAS[areaKey].title}`;
    const note =
      manualProgressNote.trim() ||
      profile.moveAndHoldStory.roomToHoldNote.trim() ||
      `Jalankan langkah ${areaKey} secara terukur sambil menjaga batas aman Ruang Tampung.`;

    onSetActiveFocusAction({
      id: `manual_${areaKey}_${Date.now()}`,
      areaKey,
      title: `${LIFE_AREAS[areaKey].title} · ${stepTitle.slice(0, 36)}`,
      tip: note,
      startedAtMs: Date.now(),
      scope: activePerspective,
    });
    setManualProgressNote("");
    window.requestAnimationFrame(() => {
      focusBannerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  const handleAnalyzeStepImpactAi = async () => {
    setStepAiLoading(true);
    const areaKey = profile.moveAndHoldStory.desireTargetArea;
    const areaMeta = LIFE_AREAS[areaKey];
    const avgBefore = computeAverageScore(profile.lifeDeck);

    const buildFallbackStepImpact = (): FastInsightData => ({
      headline: `Dampak ke Deck (${areaMeta.key} → Keseluruhan)`,
      summary: `Menggerakkan ${areaMeta.title} (${profile.lifeDeck[areaKey].toFixed(1)}) mengangkat rata-rata keseluruhan deck dari ${avgBefore.toFixed(1)} menjadi ${Math.min(9, avgBefore + 0.1).toFixed(1)} dan memperkuat Ruang Tampung.`,
      actionStep:
        profile.moveAndHoldStory.currentMove.trim() || areaMeta.lowSuggestion,
      watchOut:
        profile.moveAndHoldStory.roomToHoldNote.trim() ||
        "Pastikan batas aman terjaga agar kenaikan poin tidak memicu kelelahan.",
    });

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch("/api/insights/fast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          contextType: "move_hold",
          payload: {
            scope: `Analisa Dampak Langkah Manual (${areaMeta.title})`,
            story: {
              ...profile.moveAndHoldStory,
              progressNote: manualProgressNote,
            },
            baseMove: targetMetrics.baseMove,
            effectiveMove: targetMetrics.effectiveMove,
            baseHold: targetMetrics.baseHold,
            effectiveHold: targetMetrics.effectiveHold,
            habitsCycleScore: selfMetrics.habitsCycleScore,
            innerStates: profile.innerStates,
            lowAreas: targetMetrics.recommendations.map((r) => `${r.title}: ${r.score}`),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.insight) {
        setStepAiAnalysis(buildFallbackStepImpact());
        return;
      }
      setStepAiAnalysis(data.insight);
    } catch {
      setStepAiAnalysis(buildFallbackStepImpact());
    } finally {
      window.clearTimeout(timeoutId);
      setStepAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Unified Sticky Bar: Step Title + Navigation + Perspective Switcher + Daya Gerak & Ruang Tampung Summary */}
      <StepSubHeader
        title="Vec-Hold"
        prevLabel="Arccard"
        onPrev={() => onGoToStep(2)}
        nextLabel="Co÷sync"
        onNext={() => onGoToStep(4)}
        testId="move-hold-sticky-bar"
      >
        {/* Row 2: Active Perspective Switcher (Individu, Rekan, Bersama) + Compact Live Gauges */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-2 border-t border-[#E6DAC8]/80">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="tablist"
            aria-label="Mode Individu, Rekan, dan Bersama"
            data-testid="move-hold-perspective"
          >
            {perspectiveTabs.map((tab) => {
              const active = activePerspective === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`perspective-${tab.id}`}
                  onClick={() => {
                    onChangePerspective(tab.id);
                    setPriorityTab(tab.id);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 sm:px-3 sm:py-1.5 rounded-xl text-base sm:text-xs font-semibold border transition-colors min-h-[42px] sm:min-h-[36px] cursor-pointer ${
                    active
                      ? "bg-[#241F19] text-[#FCF8F2] border-[#241F19]"
                      : "bg-[#FFFFFF] text-[#241F19] border-[#E6DAC8] hover:bg-[#F4EBDD]"
                  }`}
                >
                  {tab.kind === "combined" ? (
                    <Users className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <User className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Sticky Live Daya Gerak & Ruang Tampung Bars — appears only after scrolling past main gauge cards */}
          {showStickyGauges && (
            <div
              data-testid="sticky-gauges-bar"
              className="grid grid-cols-2 gap-3 lg:min-w-[340px]"
            >
              <div className="px-3 py-1.5 rounded-xl bg-[#FFFFFF] border border-[#E6DAC8] space-y-1">
                <div className="flex items-center justify-between text-sm sm:text-[11px] tabular-nums">
                  <span className="font-semibold text-[#5C5243]">Daya Gerak</span>
                  <span className="font-bold text-[#A61B44]">{targetMetrics.effectiveMove.toFixed(1)}</span>
                </div>
                <div className="relative h-1.5 rounded-full bg-[#F4EBDD] overflow-hidden">
                  <div
                    className="h-full bg-[#FE5E89] rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(0, Math.min(100, ((targetMetrics.effectiveMove + 9) / 18) * 100))}%`,
                    }}
                  />
                  <span className="absolute left-1/2 top-0 bottom-0 w-px bg-[#786D5C]/60" />
                </div>
              </div>
              <div className="px-3 py-1.5 rounded-xl bg-[#FFFFFF] border border-[#E6DAC8] space-y-1">
                <div className="flex items-center justify-between text-sm sm:text-[11px] tabular-nums">
                  <span className="font-semibold text-[#5C5243]">Ruang Tampung</span>
                  <span
                    className={`font-bold ${
                      targetMetrics.burnoutWarning ? "text-[#A61B44]" : "text-[#2F5480]"
                    }`}
                  >
                    {targetMetrics.effectiveHold.toFixed(1)}
                  </span>
                </div>
                <div className="relative h-1.5 rounded-full bg-[#F4EBDD] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      targetMetrics.burnoutWarning ? "bg-[#FE5E89]" : "bg-[#6992C1]"
                    }`}
                    style={{
                      width: `${Math.max(0, Math.min(100, ((targetMetrics.effectiveHold + 9) / 18) * 100))}%`,
                    }}
                  />
                  <span className="absolute left-1/2 top-0 bottom-0 w-px bg-[#786D5C]/60" />
                </div>
              </div>
            </div>
          )}
        </div>
      </StepSubHeader>

      {/* Active Subject Profile Banner (Larger Name + Face Close-up Profile Avatar) */}
      <section
        aria-label="Profil Aktif Gerak & Ruang Tampung"
        data-testid="active-subject-banner"
        className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          {activePerspective === "combined" && syncedCompanions[0] ? (
            <div className="flex items-center -space-x-2 shrink-0">
              <FaceAvatar
                name={profile.name || "Kamu"}
                avatarUrl={profile.aiCardDataUrl || profile.avatarDataUrl}
                sizeClass="w-12 h-12 ring-2 ring-[#FFFFFF]"
              />
              <FaceAvatar
                name={partnerBName}
                avatarUrl={syncedCompanions[0].avatarUrl}
                sizeClass="w-12 h-12 ring-2 ring-[#FFFFFF]"
              />
            </div>
          ) : (
            <FaceAvatar
              name={activeSubjectDisplayName}
              avatarUrl={activeSubjectAvatar}
              sizeClass="w-14 h-14"
            />
          )}
          <div className="min-w-0">
            <p className="text-sm sm:text-[11px] font-semibold uppercase tracking-wider text-[#7A633A]">
              {activePerspective === "combined"
                ? "Mode Bersama"
                : activePerspective === "self"
                  ? "Mode Individu"
                  : "Mode Rekan"}
            </p>
            <h2
              data-testid="active-subject-name"
              className="font-display text-2xl sm:text-3xl text-[#241F19] truncate leading-tight"
            >
              {activeSubjectDisplayName}
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleRippleApplied}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 sm:px-3.5 sm:py-2 rounded-xl border text-base sm:text-xs font-semibold min-h-[44px] sm:min-h-[38px] cursor-pointer whitespace-nowrap ${
            profile.rippleApplied
              ? "bg-[#6992C1]/20 text-[#241F19] border-[#6992C1]/55"
              : "bg-[#FCF8F2] text-[#5C5243] border-[#E6DAC8] hover:bg-[#F4EBDD]"
          }`}
        >
          <span>
            {profile.rippleApplied
              ? `Efek Sync Aktif (${targetMetrics.syncMoveDelta >= 0 ? "+" : ""}${targetMetrics.syncMoveDelta} / ${targetMetrics.syncHoldDelta >= 0 ? "+" : ""}${targetMetrics.syncHoldDelta}) · Lepas`
              : "Terapkan Efek Sync"}
          </span>
        </button>
      </section>

      {/* Section: Poin Gerak & Ruang Tampung */}
      <section
        aria-label="Poin Gerak & Ruang Tampung"
        className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-4 sm:p-6 space-y-5"
      >
        {activePerspective !== "self" && (
          <div className="space-y-1.5">
            <h2 className="font-display text-[20px] sm:text-xl text-[#241F19]">
              {activePerspective === "combined"
                ? "Kapasitas & Gerak Bersama"
                : `Kapasitas & Gerak — ${partnerBName}`}
            </h2>
          </div>
        )}

        <div ref={gaugesGridRef} className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {/* Daya Gerak */}
          <div className="p-4 sm:p-5 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <h3 className="font-display text-xl sm:text-lg text-[#241F19]">Daya Gerak</h3>
                <p className="text-base sm:text-xs text-[#786D5C]">Dorongan aksi &amp; eksekusi</p>
              </div>
              <div className="flex items-baseline gap-2.5 text-right tabular-nums shrink-0">
                <span className="text-sm sm:text-xs text-[#786D5C]">
                  Base {targetMetrics.baseMove.toFixed(1)}
                </span>
                <span
                  className="font-display text-3xl sm:text-2xl font-bold text-[#A61B44]"
                  data-testid="effective-move"
                >
                  {targetMetrics.effectiveMove.toFixed(1)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="relative h-2.5 rounded-full bg-[#F4EBDD] overflow-hidden">
                <div
                  className="h-full bg-[#FE5E89] rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.max(0, Math.min(100, ((targetMetrics.effectiveMove + 9) / 18) * 100))}%`,
                  }}
                />
                <span className="absolute left-1/2 top-0 bottom-0 w-px bg-[#786D5C]/65" />
              </div>
              <p className="text-sm sm:text-xs text-[#5C5243] tabular-nums">
                Dukungan dari Ruang Tampung:{" "}
                <strong
                  className={
                    targetMetrics.supportToMove >= 0 ? "text-[#7A633A]" : "text-[#A61B44]"
                  }
                >
                  {targetMetrics.supportToMove >= 0
                    ? `+${targetMetrics.supportToMove.toFixed(1)}`
                    : targetMetrics.supportToMove.toFixed(1)}
                </strong>
              </p>
            </div>
          </div>

          {/* Ruang Tampung */}
          <div className="p-4 sm:p-5 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <h3 className="font-display text-xl sm:text-lg text-[#241F19]">Ruang Tampung</h3>
                <p className="text-base sm:text-xs text-[#786D5C]">Kapasitas tenang &amp; batas aman</p>
              </div>
              <div className="flex items-baseline gap-2.5 text-right tabular-nums shrink-0">
                <span className="text-sm sm:text-xs text-[#786D5C]">
                  Base {targetMetrics.baseHold.toFixed(1)}
                </span>
                <span
                  className={`font-display text-3xl sm:text-2xl font-bold ${
                    targetMetrics.burnoutWarning ? "text-[#A61B44]" : "text-[#2F5480]"
                  }`}
                  data-testid="effective-hold"
                >
                  {targetMetrics.effectiveHold.toFixed(1)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="relative h-3 rounded-full bg-[#F4EBDD] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    targetMetrics.burnoutWarning ? "bg-[#FE5E89]" : "bg-[#6992C1]"
                  }`}
                  style={{
                    width: `${Math.max(0, Math.min(100, ((targetMetrics.effectiveHold + 9) / 18) * 100))}%`,
                  }}
                />
                <span className="absolute left-1/2 top-0 bottom-0 w-px bg-[#786D5C]/65" />
              </div>
              <p className="text-base sm:text-xs text-[#5C5243] tabular-nums">
                Tekanan ke Ruang Tampung:{" "}
                <strong
                  className={targetMetrics.pressureToHold > 0.6 ? "text-[#A61B44]" : "text-[#241F19]"}
                >
                  -{targetMetrics.pressureToHold.toFixed(1)}
                </strong>
                {targetMetrics.burnoutWarning && " · Sinyal perlu pemulihan"}
              </p>
            </div>
          </div>
        </div>

        {/* Single Source of Truth Readout: Habits & Cycles + Action Triangulation + Distinct Shadow Patterns */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1 items-stretch">
          <div className="h-full min-h-[104px] p-4 sm:p-3.5 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-base sm:text-xs font-semibold text-[#241F19]">Habits &amp; Cycles</p>
              <span
                className="font-display text-xl sm:text-lg font-bold text-[#7A633A] tabular-nums shrink-0"
                data-testid="habits-cycle-score"
              >
                {selfMetrics.habitsCycleScore.toFixed(1)}
              </span>
            </div>
            <p className="text-base sm:text-xs font-bold text-[#241F19] tabular-nums">
              {profile.habits.filter((h) => h.active && h.kind === "ritual").length} Pembina ·{" "}
              {profile.habits.filter((h) => h.active && h.kind === "escape").length} Penguras
            </p>
            <p className="text-sm sm:text-[11px] text-[#5C5243] line-clamp-2">
              Terhubung dari Navax
            </p>
          </div>

          <div className="h-full min-h-[104px] p-4 sm:p-3.5 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-base sm:text-xs font-semibold text-[#241F19]">Validasi Gerak</p>
            </div>
            <p className="text-base sm:text-xs font-bold text-[#7A633A]">{triangulation.label}</p>
            <p className="text-sm sm:text-[11px] text-[#5C5243] line-clamp-2">{triangulation.note}</p>
          </div>

          {/* Distinct Cerulean Shadow Patterns Card with crisp Cek trigger */}
          <div
            data-testid="move-hold-shadow-card"
            className="h-full min-h-[104px] p-4 sm:p-3.5 rounded-xl bg-[#6992C1]/15 border border-[#6992C1]/45 flex items-center justify-between gap-3"
          >
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5">
                <ShieldAlert className="w-5 h-5 text-[#2F5480] shrink-0" aria-hidden="true" />
                <p className="text-base sm:text-xs font-bold text-[#241F19]">Shadow</p>
              </div>

              {activePerspective === "self" ? (
                <p className="text-sm sm:text-[11px] text-[#2F5480] line-clamp-2 leading-snug">
                  {activeShadows.length > 0
                    ? activeShadows.map((s) => s.title).join(", ")
                    : "Tidak ada pola bayang menonjol"}
                </p>
              ) : (
                <p className="text-sm sm:text-[11px] text-[#2F5480] line-clamp-2 leading-snug">
                  {combinedShadowClashes.length > 0
                    ? `Gesekan: ${combinedShadowClashes.map((c) => c.title).join(", ")}`
                    : syncAnalysis.frictionWatchouts.length > 0
                      ? `Blindspot: ${syncAnalysis.frictionWatchouts.map((k) => LIFE_AREAS[k].title).join(", ")}`
                      : "Tidak ada gesekan menonjol"}
                </p>
              )}
            </div>

            {activePerspective === "self" && (
              <button
                type="button"
                data-testid="open-navax-shadows-btn"
                onClick={() => {
                  if (onOpenShadowPatterns) {
                    onOpenShadowPatterns();
                  } else {
                    onGoToStep(1);
                  }
                }}
                className="px-4 py-2.5 sm:px-3.5 sm:py-2 rounded-lg bg-[#6992C1] hover:bg-[#5780AF] text-[#241F19] text-sm sm:text-[11px] font-bold cursor-pointer shrink-0 whitespace-nowrap min-h-[42px] sm:min-h-[36px]"
              >
                Cek
              </button>
            )}
          </div>
        </div>

        {/* Unified Readiness & Reflection Action Button (Individu / Bersama only) */}
        {!isPartnerView && (
          <>
            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#E6DAC8]">
              <button
                type="button"
                data-testid="vec-hold-analyze-reflect-btn"
                onClick={handleAnalyzeAndReflect}
                disabled={analyzeLoading}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 sm:py-2.5 rounded-xl bg-[#241F19] hover:bg-[#383028] disabled:opacity-60 text-[#FCF8F2] text-base sm:text-xs font-semibold min-h-[48px] sm:min-h-[42px] cursor-pointer shadow-xs"
              >
                {analyzeLoading ? (
                  <RefreshCw className="w-5 h-5 animate-spin" aria-hidden="true" />
                ) : (
                  <Gauge className="w-5 h-5 text-[#C4AC82]" aria-hidden="true" />
                )}
                <span>{analyzeLoading ? "Menganalisa..." : "Analisa & Refleksi"}</span>
              </button>
            </div>

            {analyzeError && (
              <p
                role="alert"
                className="text-base sm:text-xs text-[#A61B44] bg-[#FE5E89]/12 border border-[#FE5E89]/40 rounded-xl p-3"
              >
                {analyzeError}
              </p>
            )}
            {decisionResult && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-[#FCF8F2] border border-[#C4AC82]">
                {decisionResult.answers.readiness_gate && (
                  <div>
                    <p className="text-sm sm:text-xs text-[#786D5C]">Kesiapan Gerak</p>
                    <p className="font-display text-xl sm:text-lg text-[#241F19] mt-0.5 tabular-nums">
                      {Math.round(decisionResult.answers.readiness_gate.noul * 100)}% Siap
                    </p>
                    <p className="text-sm sm:text-[11px] text-[#5C5243] tabular-nums">
                      Keyakinan {Math.round(decisionResult.answers.readiness_gate.confidence * 100)}%
                    </p>
                  </div>
                )}
                {decisionResult.answers.primary_lever && (
                  <div>
                    <p className="text-sm sm:text-xs text-[#786D5C]">Tuas Prioritas</p>
                    <p className="text-base sm:text-sm font-semibold text-[#241F19] mt-0.5">
                      {LEVER_LABELS[decisionResult.answers.primary_lever.choice] ??
                        decisionResult.answers.primary_lever.choice}
                    </p>
                  </div>
                )}
                {decisionResult.answers.burnout_risk && (
                  <div>
                    <p className="text-sm sm:text-xs text-[#786D5C]">Indeks Beban (0–3)</p>
                    <p className="font-display text-xl sm:text-lg text-[#241F19] mt-0.5 tabular-nums">
                      {decisionResult.answers.burnout_risk.score.toFixed(2)} / 3.00
                    </p>
                    <p className="text-sm sm:text-[11px] text-[#5C5243]">
                      {decisionResult.burnoutLegend[Math.round(decisionResult.answers.burnout_risk.score)]}
                    </p>
                  </div>
                )}
              </div>
            )}

            {fastInsight && (
              <div className="p-4 rounded-xl bg-[#F4EBDD] border border-[#C4AC82] space-y-1.5">
                <p className="font-display text-xl sm:text-lg text-[#241F19]">{fastInsight.headline}</p>
                <p className="text-base sm:text-sm text-[#5C5243] leading-relaxed">
                  {fastInsight.summary}
                </p>
                <p className="text-base sm:text-xs text-[#241F19]">
                  <strong>Langkah hari ini:</strong> {fastInsight.actionStep}
                </p>
              </div>
            )}
          </>
        )}
      </section>

      {/* If Rekan tab (partner_b / partner_c), only show Kapasitas & Gerak, hide private dashboard details */}
      {isPartnerView ? (
        <section
          data-testid="partner-private-dashboard-notice"
          className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-6 sm:p-8 text-center space-y-3"
        >
          <div className="w-12 h-12 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] mx-auto flex items-center justify-center text-[#7A633A]">
            <Lock className="w-6 h-6" aria-hidden="true" />
          </div>
          <h3 className="font-display text-xl sm:text-lg text-[#241F19]">
            Dasbor Privat {partnerBName}
          </h3>
          <p className="text-base sm:text-xs text-[#5C5243] max-w-md mx-auto leading-relaxed">
            Analisa kesiapan, fokus berjalan, saran prioritas, rencana aksi, batin, dan pilar detail dikelola secara privat oleh {partnerBName} di dasbor pribadinya.
          </p>
        </section>
      ) : (
        <>
          {/* Active Focus Action Card (when selected from Saran Prioritas or Catatan Langkah) */}
          {profile.activeFocusAction && (
        <section
          ref={focusBannerRef}
          data-testid="active-focus-action-card"
          aria-label="Aksi yang Sedang Dijalankan"
          className="bg-[#1C1915] text-[#FCF8F2] border border-[#C4AC82]/55 rounded-2xl p-5 sm:p-6 space-y-4 shadow-sm"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#12100E] border border-[#C4AC82]/50 flex items-center justify-center shrink-0">
                <LifeAreaSymbol
                  area={profile.activeFocusAction.areaKey}
                  className="w-6 h-6 text-[#FE5E89]"
                />
              </div>
              <div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#FE5E89]">
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  Sedang Dijalankan ·{" "}
                  {profile.activeFocusAction.scope === "combined" ? "Bersama" : "Individu"}
                </span>
                <h2 className="font-display text-xl text-[#FFFFFF] mt-0.5">
                  {profile.activeFocusAction.title}
                </h2>
                <p className="text-xs text-[#C4AC82] mt-1">{profile.activeFocusAction.tip}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSetActiveFocusAction(null)}
              className="px-3 py-1.5 rounded-lg border border-[#5C5243] text-xs text-[#FCF8F2] hover:bg-[#2E2821] cursor-pointer"
            >
              Batalkan Fokus
            </button>
          </div>

          {(() => {
            const previewDelta = computeDynamicActionDelta(
              profile,
              profile.activeFocusAction.areaKey
            );
            const secImpacts = computeSecondaryActionImpacts(
              profile,
              profile.activeFocusAction.areaKey,
              previewDelta
            );
            return (
              <div className="space-y-2.5">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <input
                    type="text"
                    value={completionNote}
                    onChange={(e) => setCompletionNote(e.target.value)}
                    placeholder="Catatan singkat dampak setelah selesai (opsional)..."
                    aria-label="Catatan dampak aksi"
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#C4AC82]/40 bg-[#12100E] text-xs text-[#FCF8F2] placeholder:text-[#C4AC82]/70 min-h-[40px]"
                  />
                  <button
                    type="button"
                    data-testid="complete-focus-action-btn"
                    onClick={() => {
                      if (!profile.activeFocusAction) return;
                      onCompleteFocusAction(
                        profile.activeFocusAction,
                        completionNote.trim() || undefined
                      );
                      setCompletionNote("");
                    }}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FE5E89] hover:bg-[#f04b77] text-[#241F19] text-base sm:text-xs font-bold min-h-[44px] sm:min-h-[40px] cursor-pointer whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {previewDelta > 0
                        ? `Selesai (+${previewDelta.toFixed(1)} Poin)`
                        : "Selesai & Catat"}
                    </span>
                  </button>
                </div>

                {secImpacts.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-[#FCF8F2]/90">
                    <span className="text-[#6992C1] font-semibold">Dampak Lintas Aspek:</span>
                    {secImpacts.map((imp) => (
                      <span
                        key={imp.areaKey}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold tabular-nums ${
                          imp.type === "synergy"
                            ? "bg-[#C4AC82]/25 text-[#FCF8F2] border border-[#C4AC82]/60"
                            : "bg-[#FE5E89]/18 text-[#FFFFFF] border border-[#FE5E89]/55"
                        }`}
                        title={imp.reason}
                      >
                        {imp.label} ({imp.type === "synergy" ? "Sinergi" : "Trade-off"})
                      </span>
                    ))}
                    <span className="text-[#C4AC82]">
                      ({secImpacts.map((i) => i.reason).join(" · ")})
                    </span>
                  </div>
                )}
              </div>
            );
          })()}
        </section>
      )}

      {/* Saran Prioritas (Dropdown on phone, 3-column grid on desktop) */}
      <section
        aria-label="Saran Peningkatan Otomatis"
        data-testid="priority-suggestions-section"
        className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-4 sm:p-6 space-y-4"
      >
        {/* Phone-only Dropdown Trigger */}
        <button
          type="button"
          data-testid="mobile-priority-dropdown-toggle"
          aria-expanded={mobilePriorityOpen}
          onClick={() => setMobilePriorityOpen((open) => !open)}
          className="sm:hidden w-full flex items-center justify-between gap-3 text-left min-h-[44px] cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="w-6 h-6 text-[#7A633A] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="font-display text-2xl text-[#241F19] leading-tight">Saran Prioritas</h2>
              <p className="text-sm text-[#786D5C] truncate tabular-nums">
                {priorityMetrics.recommendations[0]
                  ? `Fokus: ${priorityMetrics.recommendations[0].areaKey} (${priorityMetrics.recommendations[0].score.toFixed(1)}) · ${priorityMetrics.recommendations.length} area`
                  : `${priorityMetrics.targetName}`}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] text-[#241F19] shrink-0">
            <ChevronDown
              className={`w-5 h-5 transition-transform duration-200 ${
                mobilePriorityOpen ? "rotate-180" : ""
              }`}
              aria-hidden="true"
            />
          </span>
        </button>

        {/* Desktop Header */}
        <div className="hidden sm:flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-6 h-6 text-[#7A633A]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-xl text-[#241F19]">Saran Prioritas</h2>
              <p className="text-xs text-[#786D5C]">
                {priorityMetrics.targetName}
                {hasPartnerB ? ` · ${relConfig.label}` : ""}
              </p>
            </div>
          </div>
        </div>

        <div className={mobilePriorityOpen ? "block space-y-4" : "hidden sm:block space-y-4"}>
          {/* Multi-Perspective Sub-Tabs inside Saran Prioritas when synced */}
          {hasPartnerB && (
            <div className="flex flex-wrap gap-1.5" data-testid="priority-perspective-tabs">
              {perspectiveTabs.map((tab) => {
                const active = activePriorityTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPriorityTab(tab.id)}
                    className={`px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-lg text-sm sm:text-[11px] font-semibold border cursor-pointer transition-colors min-h-[38px] sm:min-h-0 ${
                      active
                        ? "bg-[#241F19] text-[#FCF8F2] border-[#241F19]"
                        : "bg-[#FCF8F2] text-[#5C5243] border-[#E6DAC8] hover:bg-[#F4EBDD]"
                    }`}
                  >
                    {tab.kind === "self"
                      ? profile.name.trim() || "Kamu"
                      : tab.kind === "combined"
                        ? "Bersama"
                        : partnerBName}
                  </button>
                );
              })}
            </div>
          )}

          <div
            className="grid grid-cols-1 lg:grid-cols-3 gap-3"
            data-testid="priority-suggestions-list"
          >
            {priorityMetrics.recommendations.map((rec) => {
              const isActive = profile.activeFocusAction?.areaKey === rec.areaKey;
              const isLinkedToPlan = profile.moveAndHoldStory.desireTargetArea === rec.areaKey;
              const hasRecentDrainNote = (noteImpact.drainedAreas[rec.areaKey] ?? 0) > 0;
              return (
                <div
                  key={rec.areaKey}
                  className={`rounded-xl border transition-all overflow-hidden flex flex-col justify-between ${
                    isActive
                      ? "bg-[#1C1915] text-[#FCF8F2] border-[#C4AC82]/60 shadow-sm"
                      : "bg-[#FE5E89]/10 border-[#FE5E89]/40 text-[#241F19]"
                  }`}
                >
                  <button
                    type="button"
                    data-testid={`priority-card-${rec.areaKey}`}
                    onClick={() => {
                      onSetActiveFocusAction({
                        id: `focus_${rec.areaKey}_${Date.now()}`,
                        areaKey: rec.areaKey,
                        title: `${rec.title} · ${rec.subtitle}`,
                        tip: rec.tip,
                        startedAtMs: Date.now(),
                        scope: activePriorityTab,
                      });
                      onUpdateStory("desireTargetArea", rec.areaKey);
                    }}
                    className={`w-full text-left p-4 sm:p-3.5 transition-colors cursor-pointer space-y-2 flex-1 ${
                      isActive ? "hover:bg-[#25211C]" : "hover:bg-[#FE5E89]/18"
                    }`}
                  >
                    <div className="flex items-center justify-between text-base sm:text-xs gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <LifeAreaSymbol
                          area={rec.areaKey}
                          className={`w-7 h-7 sm:w-6 sm:h-6 shrink-0 ${
                            isActive ? "text-[#FE5E89]" : "text-[#A61B44]"
                          }`}
                        />
                        <div className="flex flex-col min-w-0">
                          <span className="text-base sm:text-sm font-semibold truncate leading-tight">
                            {rec.title}
                          </span>
                          <span
                            className={`text-xs sm:text-[11px] leading-tight mt-0.5 ${
                              isActive ? "text-[#C4AC82]" : "text-[#786D5C]"
                            }`}
                          >
                            {rec.subtitle}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`font-bold tabular-nums shrink-0 ${
                          isActive ? "text-[#FE5E89]" : "text-[#A61B44]"
                        }`}
                      >
                        {rec.score.toFixed(1)}
                      </span>
                    </div>
                    <p
                      className={`text-base sm:text-xs leading-relaxed ${
                        isActive ? "text-[#C4AC82]" : "text-[#5C5243]"
                      }`}
                    >
                      {rec.tip}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <span
                        className={`text-sm sm:text-[11px] font-semibold inline-flex items-center gap-1 ${
                          isActive ? "text-[#FE5E89]" : "text-[#A61B44]"
                        }`}
                      >
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {isActive ? "Sedang Dijalankan" : "Aksi Fokus"}
                        </span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        {hasRecentDrainNote && (
                          <span
                            className={`text-xs sm:text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                              isActive
                                ? "border-[#FE5E89]/50 text-[#FE5E89]"
                                : "bg-[#FFFFFF]/80 border-[#FE5E89]/40 text-[#A61B44]"
                            }`}
                          >
                            Ada C·naiang
                          </span>
                        )}
                        {isLinkedToPlan && (
                          <span
                            className={`text-xs sm:text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                              isActive
                                ? "border-[#C4AC82]/50 text-[#C4AC82]"
                                : "bg-[#FFFFFF]/80 border-[#C4AC82]/60 text-[#7A633A]"
                            }`}
                          >
                            Target Aksi
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  <div
                    className={`px-3.5 py-2.5 sm:py-2 border-t flex flex-wrap items-center justify-between gap-2 text-sm sm:text-[11px] font-semibold ${
                      isActive
                        ? "border-[#C4AC82]/20 bg-[#12100E]/60 text-[#FCF8F2]"
                        : "border-[#FE5E89]/25 bg-[#FFFFFF]/65 text-[#241F19]"
                    }`}
                  >
                    <button
                      type="button"
                      data-testid={`sync-priority-to-plan-${rec.areaKey}`}
                      onClick={() => {
                        onUpdateStory("desireTargetArea", rec.areaKey);
                        onUpdateStory(
                          "desireGoal",
                          hasPartnerB
                            ? `Menguatkan ${rec.title} (${rec.score.toFixed(1)}) dalam hubungan ${relConfig.label}.`
                            : `Mengangkat ${rec.title} dari ${rec.score.toFixed(1)} menuju ritme yang lebih stabil.`
                        );
                        onUpdateStory("currentMove", rec.tip);
                        setStoryStepIdx(1);
                      }}
                      className={`hover:underline cursor-pointer ${
                        isActive ? "text-[#C4AC82]" : "text-[#7A633A]"
                      }`}
                    >
                      Salin ke Rencana Aksi
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenNavaxArea ? onOpenNavaxArea(rec.areaKey) : onGoToStep(1)
                      }
                      className={`hover:underline cursor-pointer ${
                        isActive ? "text-[#6992C1]" : "text-[#2F5480]"
                      }`}
                    >
                      Cek {rec.areaKey}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Pilar Vec-Hold (Table 3.3) */}
      <section
        aria-label="Pilar Vec-Hold"
        data-testid="table33-section"
        className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E6DAC8] pb-3.5">
          <h2 className="font-display text-2xl sm:text-xl text-[#241F19]">
            Pilar Vec-Hold
          </h2>
          {hasCustomTable33 && (
            <button
              type="button"
              data-testid="reset-table33-btn"
              onClick={onResetTable33}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E6DAC8] bg-[#FCF8F2] hover:bg-[#F4EBDD] text-base sm:text-xs font-semibold text-[#241F19] min-h-[44px] sm:min-h-[38px] cursor-pointer whitespace-nowrap self-start sm:self-auto"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Reset Otomatis</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Action Drivers Column */}
          <div className="space-y-3" data-testid="table33-drivers">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl sm:text-lg text-[#A61B44]">
                Pendorong Aksi (Daya Gerak)
              </h3>
            </div>
            <div className="space-y-2.5">
              {ACTION_DRIVERS.map((item) => {
                const value = table33.drivers[item.key];
                const partnerVal = partnerTable33?.drivers[item.key];
                const combinedVal = partnerVal != null ? (value + partnerVal) / 2 : value;
                const isCustom = typeof profile.actionDrivers?.[item.key] === "number";
                return (
                  <div
                    key={item.key}
                    data-testid={`driver-card-${item.key}`}
                    className="p-3.5 sm:p-3 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] min-h-[104px] flex flex-col justify-between gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={`driver-${item.key}`}
                        className="text-base sm:text-xs font-semibold text-[#241F19] flex items-center gap-2 min-w-0"
                      >
                        <span className="font-mono text-sm sm:text-[11px] px-1.5 py-0.5 rounded bg-[#FFFFFF] border border-[#E6DAC8] text-[#A61B44] font-bold shrink-0">
                          {item.key}
                        </span>
                        <span className="truncate">{item.title}</span>
                      </label>
                      <div className="text-right shrink-0">
                        <span
                          data-testid={`driver-val-${item.key}`}
                          className={`font-display text-lg sm:text-base font-bold tabular-nums ${
                            isCustom ? "text-[#A61B44]" : "text-[#241F19]"
                          }`}
                        >
                          {activePerspective === "combined" && partnerVal != null
                            ? combinedVal.toFixed(1)
                            : value.toFixed(1)}
                        </span>
                        {activePerspective === "combined" && partnerVal != null && (
                          <div className="text-[11px] sm:text-[10px] text-[#786D5C] tabular-nums">
                            Individu {value.toFixed(1)} · Rekan {partnerVal.toFixed(1)}
                          </div>
                        )}
                      </div>
                    </div>
                    <p className="text-sm sm:text-[11px] text-[#5C5243] leading-snug">{item.meaning}</p>
                    {activePerspective !== "combined" && (
                      <ThumbSlider
                        id={`driver-${item.key}`}
                        data-testid={`driver-slider-${item.key}`}
                        min="-9"
                        max="9"
                        step="0.5"
                        value={value}
                        onChange={(e) => onUpdateDriver(item.key, Number(e.target.value))}
                        className="w-full"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Container Measures Column */}
          <div className="space-y-3" data-testid="table33-measures">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl sm:text-lg text-[#2F5480]">
                Penjaga Kapasitas (Ruang Tampung)
              </h3>
            </div>
            <div className="space-y-2.5">
              {CONTAINER_MEASURES.map((item) => {
                const value = table33.measures[item.key];
                const partnerVal = partnerTable33?.measures[item.key];
                const combinedVal = partnerVal != null ? (value + partnerVal) / 2 : value;
                const isCustom = !item.readOnly && typeof profile.containerMeasures?.[item.key] === "number";
                const hasIllusionActive = (profile.innerStates ?? []).includes("illusion");
                const illusionTag = hasIllusionActive
                  ? item.key === "EXP"
                    ? { label: "+0.6 Semu", isSemu: true }
                    : item.key === "PWR"
                      ? { label: "+0.5 Semu", isSemu: true }
                      : item.key === "BND"
                        ? { label: "-0.6 Terkuras", isSemu: false }
                        : item.key === "BAL"
                          ? { label: "-0.5 Terkuras", isSemu: false }
                          : null
                  : null;
                return (
                  <div
                    key={item.key}
                    data-testid={`measure-card-${item.key}`}
                    className={`p-3.5 sm:p-3 rounded-xl border min-h-[104px] flex flex-col justify-between gap-1.5 ${
                      item.readOnly
                        ? "bg-[#F4EBDD]/80 border-[#C4AC82]"
                        : "bg-[#FCF8F2] border-[#E6DAC8]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={`measure-${item.key}`}
                        className="text-base sm:text-xs font-semibold text-[#241F19] flex items-center gap-2 min-w-0"
                      >
                        <span className="font-mono text-sm sm:text-[11px] px-1.5 py-0.5 rounded bg-[#FFFFFF] border border-[#E6DAC8] text-[#2F5480] font-bold shrink-0">
                          {item.key}
                        </span>
                        <span className="truncate">{item.title}</span>
                        {item.readOnly && (
                          <Lock className="w-4 h-4 text-[#786D5C] shrink-0" aria-hidden="true" />
                        )}
                      </label>
                      <div className="text-right shrink-0">
                        <span
                          data-testid={`measure-val-${item.key}`}
                          className={`font-display text-lg sm:text-base font-bold tabular-nums ${
                            isCustom ? "text-[#2F5480]" : "text-[#241F19]"
                          }`}
                        >
                          {activePerspective === "combined" && partnerVal != null
                            ? combinedVal.toFixed(1)
                            : value.toFixed(1)}
                        </span>
                        {illusionTag && activePerspective !== "combined" && (
                          <div
                            className={`text-[11px] sm:text-[10px] font-semibold tabular-nums ${
                              illusionTag.isSemu ? "text-[#9A6B2F]" : "text-[#A61B44]"
                            }`}
                          >
                            {illusionTag.label} (Illusion)
                          </div>
                        )}
                        {activePerspective === "combined" && partnerVal != null && (
                          <div className="text-[11px] sm:text-[10px] text-[#786D5C] tabular-nums">
                            Individu {value.toFixed(1)} · Rekan {partnerVal.toFixed(1)}
                          </div>
                        )}
                      </div>
                    </div>
                    <p className="text-sm sm:text-[11px] text-[#5C5243] leading-snug">{item.meaning}</p>
                    {item.readOnly ? (
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-sm sm:text-[11px] font-medium text-[#5C5243]">
                          Terkunci dari Kebiasaan
                        </span>
                        <button
                          type="button"
                          onClick={() => onGoToStep(1)}
                          className="text-sm sm:text-[11px] font-semibold text-[#7A633A] hover:underline cursor-pointer"
                        >
                          Ubah
                        </button>
                      </div>
                    ) : activePerspective !== "combined" ? (
                      <ThumbSlider
                        id={`measure-${item.key}`}
                        data-testid={`measure-slider-${item.key}`}
                        min="-9"
                        max="9"
                        step="0.5"
                        value={value}
                        onChange={(e) =>
                          onUpdateMeasure(
                            item.key as Exclude<ContainerMeasureKey, "HAB">,
                            Number(e.target.value)
                          )
                        }
                        className="w-full"
                      />
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Jejak Aksi yang Selesai & Riwayat Dampak */}
      <section
        aria-label="Jejak Aksi dan Riwayat Dampak"
        data-testid="action-impact-log"
        className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <History className="w-5 h-5 text-[#7A633A]" aria-hidden="true" />
            <h2 className="font-display text-2xl sm:text-xl text-[#241F19]">
              Jejak Aksi &amp; Dampak
            </h2>
          </div>
          <span className="text-base sm:text-xs font-semibold text-[#5C5243] tabular-nums">
            {(profile.actionLogs ?? []).length} catatan
          </span>
        </div>

        {(profile.actionLogs ?? []).length === 0 ? (
          <div className="p-4 rounded-xl bg-[#FCF8F2] border border-dashed border-[#C4AC82] text-base sm:text-xs text-[#5C5243] flex items-center gap-2.5">
            <ClipboardCheck className="w-5 h-5 text-[#7A633A] shrink-0" aria-hidden="true" />
            <span>Belum ada aksi yang ditandai selesai.</span>
          </div>
        ) : (
          <div className="space-y-2.5">
            {(profile.actionLogs ?? []).map((log) => (
              <div
                key={log.id}
                className="p-3.5 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <LifeAreaSymbol
                    area={log.areaKey}
                    className="w-6 h-6 text-[#7A633A] shrink-0 mt-0.5"
                  />
                  <div className="min-w-0">
                    <p className="text-base sm:text-xs font-semibold text-[#241F19] truncate">{log.title}</p>
                    <p className="text-sm sm:text-[11px] text-[#7A633A] font-medium mt-0.5">
                      {log.impactNote}
                    </p>
                  </div>
                </div>
                <span className="text-sm sm:text-[11px] text-[#786D5C] tabular-nums shrink-0">
                  {new Date(log.completedAtMs).toLocaleDateString("id-ID", {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Bottom Section: Rencana Aksi Bertahap + Integrated Inner States */}
      <section
        aria-label="Rencana Aksi Bertahap"
        data-testid="action-plan-section"
        className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-4 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl sm:text-xl text-[#241F19]">Rencana Aksi</h2>
          <button
            type="button"
            data-testid="auto-fill-story-btn"
            onClick={handleAutoFillStoryFromNavax}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#C4AC82] bg-[#F4EBDD] hover:bg-[#E6DAC8] text-[#241F19] text-base sm:text-xs font-semibold min-h-[44px] sm:min-h-[38px] cursor-pointer transition-colors shadow-2xs"
          >
            <span>Terapkan Analisa</span>
          </button>
        </div>

        {/* Connected Context Strip: Navax <-> Sync-in <-> Catatan */}
        <div
          data-testid="vec-hold-connections-strip"
          className="flex flex-wrap items-center gap-2 text-sm sm:text-[11px]"
        >
          <button
            type="button"
            onClick={() =>
              onOpenNavaxArea
                ? onOpenNavaxArea(profile.moveAndHoldStory.desireTargetArea)
                : onGoToStep(1)
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-lg bg-[#FCF8F2] border border-[#E6DAC8] hover:border-[#C4AC82] text-[#241F19] font-semibold cursor-pointer"
          >
            <LifeAreaSymbol
              area={profile.moveAndHoldStory.desireTargetArea}
              className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#7A633A]"
            />
            <span>
              Navax {profile.moveAndHoldStory.desireTargetArea}:{" "}
              {profile.lifeDeck[profile.moveAndHoldStory.desireTargetArea].toFixed(1)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onGoToStep(4)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-lg bg-[#FCF8F2] border border-[#E6DAC8] hover:border-[#6992C1] text-[#241F19] font-semibold cursor-pointer"
          >
            <span>
              Co÷sync:{" "}
              {hasPartnerB
                ? `${relConfig.label} · Saling Mengisi`
                : "Individu"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onGoToStep(5)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-lg border font-semibold cursor-pointer ${
              noteImpact.unexpectedCount > 0
                ? "bg-[#FE5E89]/12 border-[#FE5E89]/45 text-[#A61B44]"
                : "bg-[#FCF8F2] border-[#E6DAC8] hover:border-[#C4AC82] text-[#241F19]"
            }`}
          >
            <span>
              {noteImpact.latestUnexpected
                ? `C·naiang: "${noteImpact.latestUnexpected.title.slice(0, 22)}${noteImpact.latestUnexpected.title.length > 22 ? "..." : ""}"`
                : `C·naiang: ${(profile.progressNotes ?? []).length} entri`}
            </span>
          </button>
        </div>

        {/* Card Stepper Pills (5 Steps) */}
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 p-1.5 sm:p-1 rounded-xl bg-[#F4EBDD]">
          {[
            { idx: 0, label: "1. Tujuan" },
            { idx: 1, label: "2. Aksi" },
            { idx: 2, label: "3. Rintangan" },
            { idx: 3, label: "4. Batas" },
            { idx: 4, label: "5. Eksekusi" },
          ].map((step) => {
            const active = storyStepIdx === step.idx;
            return (
              <button
                key={step.idx}
                type="button"
                data-testid={`story-tab-${step.idx}`}
                onClick={() => setStoryStepIdx(step.idx)}
                className={`py-2 sm:py-1.5 px-2 sm:px-1.5 rounded-lg text-sm sm:text-[11px] font-semibold transition-colors cursor-pointer text-center leading-tight min-h-[40px] sm:min-h-0 ${
                  active
                    ? "bg-[#241F19] text-[#FCF8F2] shadow-xs"
                    : "text-[#5C5243] hover:text-[#241F19]"
                }`}
              >
                {step.label}
              </button>
            );
          })}
        </div>

        {/* Horizontal Sliding Card-by-Card Carousel (5 Cards) */}
        <div
          className="overflow-hidden rounded-xl border border-[#E6DAC8] bg-[#FCF8F2]"
          data-testid="story-carousel-viewport"
        >
          <div
            data-testid="story-carousel-track"
            className="flex transition-transform duration-300 ease-out"
            style={{ transform: `translateX(-${storyStepIdx * 100}%)` }}
          >
            {/* Card 1 */}
            <div className="w-full shrink-0 p-4 sm:p-5 space-y-3" data-testid="story-card-0">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="story-desire" className="block font-display text-xl sm:text-lg text-[#241F19]">
                  Langkah 1 · Arah &amp; Poin Tujuan
                </label>
                <span className="inline-flex items-center gap-1 text-sm sm:text-[11px] font-semibold text-[#7A633A]">
                  <LifeAreaSymbol
                    area={profile.moveAndHoldStory.desireTargetArea}
                    className="w-4 h-4"
                  />
                  <span>{LIFE_AREAS[profile.moveAndHoldStory.desireTargetArea].subtitle}</span>
                </span>
              </div>
              <textarea
                id="story-desire"
                rows={3}
                value={profile.moveAndHoldStory.desireGoal}
                onChange={(e) => onUpdateStory("desireGoal", e.target.value)}
                placeholder="Hasil atau poin hidup apa yang paling ingin kamu rawat?"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-sm text-[#241F19] placeholder:text-[#786D5C] focus:outline-none focus:ring-2 focus:ring-[#C4AC82]/35"
              />
              <div className="flex flex-wrap gap-1.5">
                {LIFE_AREA_ORDER.map((areaKey) => {
                  const selected = profile.moveAndHoldStory.desireTargetArea === areaKey;
                  return (
                    <button
                      key={areaKey}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onUpdateStory("desireTargetArea", areaKey)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-lg text-sm sm:text-[11px] font-semibold border cursor-pointer transition-colors ${
                        selected
                          ? "bg-[#241F19] text-[#FCF8F2] border-[#241F19]"
                          : "bg-[#FFFFFF] text-[#5C5243] border-[#E6DAC8] hover:bg-[#F4EBDD]"
                      }`}
                    >
                      <LifeAreaSymbol area={areaKey} className="w-3.5 h-3.5" />
                      <span>{areaKey}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Card 2 */}
            <div className="w-full shrink-0 p-4 sm:p-5 space-y-3" data-testid="story-card-1">
              <label htmlFor="story-move" className="block font-display text-xl sm:text-lg text-[#241F19]">
                Langkah 2 · Aksi Nyata Minggu Ini
              </label>
              <textarea
                id="story-move"
                rows={4}
                value={profile.moveAndHoldStory.currentMove}
                onChange={(e) => onUpdateStory("currentMove", e.target.value)}
                placeholder="Tuliskan aksi konkret minggu ini..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-sm text-[#241F19] placeholder:text-[#786D5C] focus:outline-none focus:ring-2 focus:ring-[#C4AC82]/35"
              />
            </div>

            {/* Card 3 */}
            <div className="w-full shrink-0 p-4 sm:p-5 space-y-3" data-testid="story-card-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="story-hurdle" className="block font-display text-xl sm:text-lg text-[#241F19]">
                  Langkah 3 · Tantangan &amp; Beban
                </label>
                <div className="inline-flex p-0.5 rounded-lg bg-[#F4EBDD]" role="group" aria-label="Tingkat Gesekan">
                  {HURDLE_LEVELS.map((item) => {
                    const active = profile.moveAndHoldStory.hurdleLevel === item.level;
                    return (
                      <button
                        key={item.level}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onUpdateStory("hurdleLevel", item.level)}
                        className={`px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-md text-sm sm:text-[11px] font-semibold cursor-pointer transition-colors ${
                          active
                            ? "bg-[#241F19] text-[#FCF8F2]"
                            : "text-[#5C5243] hover:text-[#241F19]"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <textarea
                id="story-hurdle"
                rows={4}
                value={profile.moveAndHoldStory.hurdle}
                onChange={(e) => onUpdateStory("hurdle", e.target.value)}
                placeholder="Apa yang paling sering membuat langkahmu melambat?"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-sm text-[#241F19] placeholder:text-[#786D5C] focus:outline-none focus:ring-2 focus:ring-[#C4AC82]/35"
              />
            </div>

            {/* Card 4 */}
            <div className="w-full shrink-0 p-4 sm:p-5 space-y-3" data-testid="story-card-3">
              <label htmlFor="story-hold" className="block font-display text-xl sm:text-lg text-[#241F19]">
                Langkah 4 · Penjaga Batas &amp; Ruang Napas
              </label>
              <textarea
                id="story-hold"
                rows={4}
                value={profile.moveAndHoldStory.roomToHoldNote}
                onChange={(e) => onUpdateStory("roomToHoldNote", e.target.value)}
                placeholder="Jeda atau aturan main agar napas tetap lega..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-sm text-[#241F19] placeholder:text-[#786D5C] focus:outline-none focus:ring-2 focus:ring-[#C4AC82]/35"
              />
            </div>

            {/* Card 5: Eksekusi & Progres Fokus Langsung */}
            <div className="w-full shrink-0 p-4 sm:p-5 space-y-3.5" data-testid="story-card-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="manual-progress-note-input" className="block font-display text-xl sm:text-lg text-[#241F19]">
                  Langkah 5 · Eksekusi &amp; Progres
                </label>
                <span className="inline-flex items-center gap-1.5 text-sm sm:text-xs font-semibold text-[#7A633A] bg-[#C4AC82]/15 border border-[#C4AC82]/40 px-2.5 py-1 rounded-lg">
                  <LifeAreaSymbol
                    area={profile.moveAndHoldStory.desireTargetArea}
                    className="w-4 h-4"
                  />
                  <span>{LIFE_AREAS[profile.moveAndHoldStory.desireTargetArea].title}</span>
                </span>
              </div>
              <input
                id="manual-progress-note-input"
                type="text"
                data-testid="manual-progress-note-input"
                value={manualProgressNote}
                onChange={(e) => setManualProgressNote(e.target.value)}
                placeholder={`Tulis catatan progres area ${profile.moveAndHoldStory.desireTargetArea}...`}
                aria-label="Catatan progres manual"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-sm text-[#241F19] placeholder:text-[#786D5C] focus:outline-none focus:ring-2 focus:ring-[#C4AC82]/35 min-h-[46px] sm:min-h-[42px]"
              />

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  data-testid="run-manual-step-btn"
                  onClick={handleRunManualStepAction}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#241F19] hover:bg-[#383028] text-[#FCF8F2] text-base sm:text-xs font-semibold min-h-[44px] sm:min-h-[40px] cursor-pointer shadow-xs"
                >
                  <Play className="w-4 h-4 text-[#FE5E89]" aria-hidden="true" />
                  <span>Mulai Fokus</span>
                </button>

                {onRunManualStep && (
                  <button
                    type="button"
                    data-testid="complete-manual-step-now-btn"
                    onClick={() => {
                      const areaKey = profile.moveAndHoldStory.desireTargetArea;
                      const stepTitle =
                        profile.moveAndHoldStory.currentMove.trim() ||
                        `Langkah fokus ${LIFE_AREAS[areaKey].title}`;
                      const note =
                        manualProgressNote.trim() ||
                        profile.moveAndHoldStory.roomToHoldNote.trim() ||
                        `Eksekusi fokus ${areaKey} selesai.`;
                      onRunManualStep(
                        areaKey,
                        `${LIFE_AREAS[areaKey].title} · ${stepTitle.slice(0, 36)}`,
                        note
                      );
                      setManualProgressNote("");
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#7D753D] hover:bg-[#6A6332] text-[#FFFFFF] text-base sm:text-xs font-semibold min-h-[44px] sm:min-h-[40px] cursor-pointer shadow-xs"
                  >
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>Selesaikan</span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid="ai-step-impact-btn"
                  onClick={handleAnalyzeStepImpactAi}
                  disabled={stepAiLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#C4AC82] bg-[#F4EBDD] hover:bg-[#E6DAC8] text-[#241F19] text-base sm:text-xs font-semibold min-h-[44px] sm:min-h-[40px] cursor-pointer transition-colors"
                >
                  {stepAiLoading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Feather className="w-4 h-4 text-[#7A633A]" aria-hidden="true" />
                  )}
                  <span>{stepAiLoading ? "Menganalisa..." : "Analisa Dampak"}</span>
                </button>
              </div>

              {stepAiAnalysis && (
                <div
                  data-testid="step-ai-impact-card"
                  className="p-3.5 rounded-xl bg-[#FFFFFF] border border-[#C4AC82] space-y-1 text-base sm:text-xs mt-2"
                >
                  <p className="font-display text-lg sm:text-base text-[#241F19]">{stepAiAnalysis.headline}</p>
                  <p className="text-[#5C5243] leading-relaxed">{stepAiAnalysis.summary}</p>
                  <p className="text-[#241F19]">
                    <strong>Efek langkah:</strong> {stepAiAnalysis.actionStep}
                  </p>
                  <p className="text-[#5C5243]">
                    <strong>Batas jaga:</strong> {stepAiAnalysis.watchOut}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Carousel Footer Navigation */}
          <div className="px-4 py-3 border-t border-[#E6DAC8] bg-[#FFFFFF] flex items-center justify-between gap-2">
            <button
              type="button"
              data-testid="story-prev-btn"
              aria-label="Langkah Sebelumnya"
              disabled={storyStepIdx === 0}
              onClick={() => setStoryStepIdx((i) => Math.max(0, i - 1))}
              className="inline-flex items-center justify-center w-11 h-11 sm:w-10 sm:h-10 rounded-xl border border-[#E6DAC8] bg-[#FCF8F2] hover:bg-[#F4EBDD] disabled:opacity-40 disabled:cursor-not-allowed text-[#241F19] cursor-pointer shadow-2xs"
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>

            <span className="text-base sm:text-xs font-semibold text-[#5C5243] tabular-nums">
              Langkah {storyStepIdx + 1} dari 5
            </span>

            <button
              type="button"
              data-testid="story-next-btn"
              aria-label="Langkah Selanjutnya"
              disabled={storyStepIdx === 4}
              onClick={() => setStoryStepIdx((i) => Math.min(4, i + 1))}
              className="inline-flex items-center justify-center w-11 h-11 sm:w-10 sm:h-10 rounded-xl bg-[#241F19] hover:bg-[#383028] disabled:opacity-40 disabled:cursor-not-allowed text-[#FCF8F2] cursor-pointer shadow-xs"
            >
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Inner States integrated inside Rencana Aksi (without numeric point calculation breakdown) */}
        <div
          aria-label="Kondisi Batin Saat Ini"
          data-testid="inner-states-subsection"
          className="pt-5 border-t border-[#E6DAC8] space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-xl sm:text-lg text-[#241F19]">Inner States</h3>
            <span className="text-base sm:text-xs font-semibold text-[#5C5243] tabular-nums">
              {profile.innerStates.length}/3 dipilih
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {INNER_STATES.map((state) => {
              const selected = profile.innerStates.includes(state.id);
              const conflicts = selected
                ? []
                : getConflictingInnerStates(profile.innerStates, state.id);
              const isConflicting = conflicts.length > 0;
              const atLimit = !selected && profile.innerStates.length >= 3;
              const isDisabled = atLimit || isConflicting;
              const conflictLabels = conflicts
                .map((cid) => INNER_STATES.find((item) => item.id === cid)?.label)
                .filter(Boolean)
                .join(", ");

              return (
                <button
                  key={state.id}
                  type="button"
                  data-testid={`inner-state-${state.id}`}
                  aria-pressed={selected}
                  disabled={isDisabled}
                  onClick={() => onToggleInnerState(state.id)}
                  className={`p-3.5 sm:p-3 rounded-xl border text-left transition-colors min-h-[84px] flex flex-col justify-between gap-1.5 ${
                    selected
                      ? "bg-[#241F19] text-[#FCF8F2] border-[#241F19] cursor-pointer"
                      : isDisabled
                        ? "bg-[#FCF8F2] text-[#786D5C]/65 border-[#E6DAC8] opacity-60 cursor-not-allowed"
                        : "bg-[#FCF8F2] text-[#241F19] border-[#E6DAC8] hover:bg-[#F4EBDD] cursor-pointer"
                  }`}
                >
                  <p className="text-base sm:text-xs font-semibold flex items-center gap-1.5 min-w-0">
                    <span
                      className={`inline-flex items-center justify-center w-4 h-4 shrink-0 ${
                        selected
                          ? "text-[#FE5E89]"
                          : isDisabled
                            ? "text-[#786D5C]/65"
                            : "text-[#7A633A]"
                      }`}
                    >
                      {state.id === "determined" ? (
                        <Zap className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                      ) : (
                        <span className="font-bold leading-none">{state.symbol}</span>
                      )}
                    </span>
                    <span className="font-mono font-bold shrink-0">{state.label}</span>
                    <span className="truncate font-medium opacity-90">· {state.title}</span>
                  </p>

                  <p
                    className={`text-sm sm:text-[11px] leading-snug ${
                      selected
                        ? "text-[#E6DAC8]"
                        : isDisabled
                          ? "text-[#786D5C]/65"
                          : "text-[#5C5243]"
                    }`}
                  >
                    {isConflicting
                      ? `Tidak dapat digabung dengan ${conflictLabels}.`
                      : state.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </section>
        </>
      )}
    </div>
  );
};
