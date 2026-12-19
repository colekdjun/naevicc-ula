import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Hash,
  Pin,
  Plus,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { LIFE_AREA_ORDER, LIFE_AREAS } from "../lib/lifeAreas";
import {
  computeMoveAndHold,
  computeSyncAndRipple,
  getSortedAreas,
} from "../lib/engine";
import {
  ARC_LOG_QUICK_TAGS,
  NAVAX_AXIS_RESONANCE_MATRIX,
  computeArcLogImpactPreview,
  computeMonthlyArcGeometry,
  computeRecentNotesVecHoldImpact,
  computeWeeklyPatternAudit,
  createProgressNote,
  detectArcLogSignals,
  filterProgressNotes,
  formatPeriodLabel,
  normalizeCustomArcTag,
  summarizePeriodProgress,
  toLocalDateIso,
} from "../lib/progressNotes";
import { LifeAreaSymbol } from "./LifeAreaSymbol";
import { FaceAvatar } from "./FaceAvatar";
import { StepSubHeader } from "./StepSubHeader";
import type {
  AppStep,
  ArcLogQuickTag,
  DailyNoteCategory,
  LifeAreaKey,
  PotentialKeyProfile,
  ProgressNoteEntry,
  ProgressPeriod,
} from "../lib/types";

interface ProgressNotesStepProps {
  profile: PotentialKeyProfile;
  onAddNote: (entry: ProgressNoteEntry) => void;
  onDeleteNote: (noteId: string) => void;
  onTogglePinNote: (noteId: string) => void;
  onAddCustomTag?: (rawTag: string) => string | null;
  onDeleteCustomTag?: (tag: string) => void;
  onPromoteToVecHold?: (entry: ProgressNoteEntry) => void;
  onOpenNavaxArea?: (area: LifeAreaKey) => void;
  onGoToStep: (step: AppStep) => void;
}

const PERIOD_TABS: Array<{ id: ProgressPeriod; label: string }> = [
  { id: "daily", label: "Hari Ini" },
  { id: "weekly", label: "Mingguan" },
  { id: "monthly", label: "Bulanan" },
];

const QUICK_TAG_FRIENDLY_LABELS: Record<string, string> = {
  "#JagaBatas": "#JagaBatas",
  "#AmanTerkendali": "#AmanTerkendali",
  "#PahamiKapasitas": "#PahamiKapasitas",
  "#JagaKetenangan": "#JagaKetenangan",
  "#TahuPorsi": "#PahamiKapasitas",
  "#TahanRiak": "#JagaKetenangan",
  "#InterupsiMendadak": "#InterupsiMendadak",
  "#KurasRuang": "#KurasRuang",
};

function formatTagLabel(tag: string): string {
  return QUICK_TAG_FRIENDLY_LABELS[tag] ?? tag;
}

function getHospitalityGreeting(): { salam: string; promptText: string } {
  const hour = new Date().getHours();
  if (hour >= 4 && hour < 11) {
    return {
      salam: "Selamat pagi",
      promptText: "Apa niat baikmu pagi ini?",
    };
  }
  if (hour >= 11 && hour < 15) {
    return {
      salam: "Selamat siang",
      promptText: "Ada hal penting siang ini?",
    };
  }
  if (hour >= 15 && hour < 18) {
    return {
      salam: "Selamat sore",
      promptText: "Apa catatanmu menjelang sore?",
    };
  }
  return {
    salam: "Selamat malam",
    promptText: "Apa catatan hari ini sebelum beristirahat?",
  };
}

export const ProgressNotesStep: React.FC<ProgressNotesStepProps> = ({
  profile,
  onAddNote,
  onDeleteNote,
  onTogglePinNote,
  onAddCustomTag,
  onDeleteCustomTag,
  onPromoteToVecHold,
  onOpenNavaxArea,
  onGoToStep,
}) => {
  const [period, setPeriod] = useState<ProgressPeriod>("daily");
  const [dateIso, setDateIso] = useState<string>(() => toLocalDateIso());

  // Daily status-style composer state
  const [dailyText, setDailyText] = useState("");
  const [manualTags, setManualTags] = useState<ArcLogQuickTag[] | null>(null);
  const [manualArea, setManualArea] = useState<LifeAreaKey | "AUTO">("AUTO");
  const [showComposerDetails, setShowComposerDetails] = useState(false);

  // Hashtag dropdown & custom hashtag inline input state
  const [showTagDropdown, setShowTagDropdown] = useState(false);
  const [showCustomTagInput, setShowCustomTagInput] = useState(false);
  const [customTagDraft, setCustomTagDraft] = useState("");
  const [localCustomTags, setLocalCustomTags] = useState<string[]>([]);

  // Weekly / Monthly form state
  const [periodAreaKey, setPeriodAreaKey] = useState<LifeAreaKey | "ALL">("ALL");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [highlightNext, setHighlightNext] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  // Filters
  const [categoryFilter, setCategoryFilter] = useState<DailyNoteCategory | "all">("all");
  const [areaFilter, setAreaFilter] = useState<LifeAreaKey | "ALL">("ALL");

  const notes = useMemo(() => profile.progressNotes ?? [], [profile.progressNotes]);
  const actionLogs = useMemo(() => profile.actionLogs ?? [], [profile.actionLogs]);

  const customTags = useMemo(() => {
    const merged = [...(profile.customArcTags ?? []), ...localCustomTags];
    return Array.from(new Set(merged));
  }, [profile.customArcTags, localCustomTags]);

  const syncedCompanions = useMemo(
    () => profile.ripplePeople.filter((p) => p.isSynced && p.syncStatus !== "pending"),
    [profile.ripplePeople]
  );
  const syncAnalysis = useMemo(
    () =>
      computeSyncAndRipple(
        profile,
        syncedCompanions,
        profile.rippleCount,
        profile.relationshipLens
      ),
    [profile, syncedCompanions]
  );

  const currentMoveHold = useMemo(
    () =>
      computeMoveAndHold(
        profile,
        profile.rippleApplied
          ? { moveDelta: syncAnalysis.moveDelta, holdDelta: syncAnalysis.holdDelta }
          : undefined
      ),
    [profile, syncAnalysis]
  );

  const noteImpact = useMemo(() => computeRecentNotesVecHoldImpact(notes), [notes]);
  const summary = useMemo(
    () => summarizePeriodProgress(notes, actionLogs, period, profile.lifeDeck),
    [notes, actionLogs, period, profile.lifeDeck]
  );

  const visibleNotes = useMemo(
    () => filterProgressNotes(notes, period, categoryFilter, areaFilter),
    [notes, period, categoryFilter, areaFilter]
  );

  // Live Auto Tag + 9-Axis Detection & Impact Preview for Daily Status
  // Default: NO Hashtag pre-selected until user picks one explicitly
  const detectedSignals = useMemo(() => detectArcLogSignals(dailyText), [dailyText]);
  const activeTags: ArcLogQuickTag[] = useMemo(() => {
    return manualTags ?? [];
  }, [manualTags]);

  const impactPreview = useMemo(
    () =>
      computeArcLogImpactPreview({
        text: dailyText,
        selectedTags: activeTags,
        manualArea,
        currentHoldScore: currentMoveHold.effectiveHold,
        currentMoveScore: currentMoveHold.effectiveMove,
        currentScores: profile.lifeDeck,
      }),
    [dailyText, activeTags, manualArea, currentMoveHold, profile.lifeDeck]
  );

  // Weekly Pattern Audit & Monthly Geometry
  const weeklyAudit = useMemo(
    () => computeWeeklyPatternAudit(notes, profile.lifeDeck),
    [notes, profile.lifeDeck]
  );

  const currentHoldPct = Math.max(0, Math.min(100, Math.round((currentMoveHold.effectiveHold / 9) * 100)));
  const monthlyGeometry = useMemo(
    () => computeMonthlyArcGeometry(notes, profile.lifeDeck, currentHoldPct),
    [notes, profile.lifeDeck, currentHoldPct]
  );

  const sortedNavax = useMemo(() => getSortedAreas(profile.lifeDeck), [profile.lifeDeck]);
  const topNavax = sortedNavax[0];
  const lowNavax = sortedNavax[sortedNavax.length - 1];
  const hasPartnerSync = profile.rippleCount >= 2 && syncedCompanions.length >= 1;
  const planAreaMeta = LIFE_AREAS[profile.moveAndHoldStory.desireTargetArea];
  const displayName = profile.name.trim() || "Kamu";

  const unexpectedHighlights = useMemo(
    () => notes.filter((n) => n.period === "daily" && n.category === "unexpected").slice(0, 4),
    [notes]
  );

  const hospitality = useMemo(() => getHospitalityGreeting(), []);

  const handlePeriodSwitch = (nextPeriod: ProgressPeriod) => {
    setPeriod(nextPeriod);
    setFormError(null);
  };

  const handleToggleQuickTag = (tag: ArcLogQuickTag) => {
    const base = manualTags !== null ? manualTags : activeTags;
    if (base.includes(tag)) {
      setManualTags(base.filter((t) => t !== tag));
    } else {
      const next = base.length >= 2 ? [base[1], tag] : [...base, tag];
      setManualTags(next);
    }
  };

  const handleCommitCustomTag = () => {
    const normalized = onAddCustomTag
      ? onAddCustomTag(customTagDraft)
      : normalizeCustomArcTag(customTagDraft);
    if (!normalized) {
      setFormError("Tulis minimal 2 huruf atau angka untuk sinyal baru.");
      return;
    }
    setLocalCustomTags((prev) => (prev.includes(normalized) ? prev : [...prev, normalized]));
    const base = manualTags !== null ? manualTags : activeTags;
    if (!base.includes(normalized)) {
      const next = base.length >= 2 ? [base[1], normalized] : [...base, normalized];
      setManualTags(next);
    }
    setCustomTagDraft("");
    setShowCustomTagInput(false);
    setFormError(null);
  };

  const handleRemoveCustomTag = (tag: string) => {
    onDeleteCustomTag?.(tag);
    setLocalCustomTags((prev) => prev.filter((t) => t !== tag));
    if (manualTags && manualTags.includes(tag)) {
      setManualTags(manualTags.filter((t) => t !== tag));
    }
  };

  const handleDailySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = dailyText.trim();
    if (!trimmed) {
      setFormError("Tulis singkat apa yang terjadi atau kamu rasakan hari ini.");
      return;
    }

    const fallbackTag = detectedSignals.suggestedTags[0];
    const primaryMeta =
      ARC_LOG_QUICK_TAGS.find((m) => m.tag === activeTags[0]) ??
      ARC_LOG_QUICK_TAGS.find((m) => m.tag === fallbackTag) ??
      ARC_LOG_QUICK_TAGS[4];

    const res = createProgressNote({
      period: "daily",
      dateIso,
      category: primaryMeta.category,
      areaKey: impactPreview.detectedArea,
      impact: primaryMeta.impact,
      source: "manual",
      quickTags: activeTags.length > 0 ? activeTags : undefined,
      particleType: impactPreview.particleType,
      holdPctDelta: impactPreview.holdPctDelta,
      holdZoneAfter: impactPreview.holdZoneStatus,
      axisDeltas: impactPreview.deltas,
      isSemu: impactPreview.isSemu,
      title: trimmed,
      content: trimmed,
    });

    if (res.error || !res.entry) {
      setFormError(res.error ?? "Lengkapi catatan terlebih dahulu.");
      return;
    }

    onAddNote(res.entry);
    setDailyText("");
    setManualTags(null);
    setManualArea("AUTO");
    setFormError(null);
  };

  const handlePeriodSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createProgressNote({
      period,
      dateIso,
      category: "progress",
      areaKey: periodAreaKey,
      impact: "boost",
      particleType: period === "monthly" ? "spark" : "dust",
      title,
      content,
      highlightNext,
    });
    if (res.error || !res.entry) {
      setFormError(res.error ?? "Lengkapi catatan terlebih dahulu.");
      return;
    }
    onAddNote(res.entry);
    setTitle("");
    setContent("");
    setHighlightNext("");
    setFormError(null);
  };

  const detectedAxisMeta = NAVAX_AXIS_RESONANCE_MATRIX[impactPreview.detectedArea];
  const holdZoneWord =
    currentHoldPct >= 60 ? "Lapang" : currentHoldPct > 35 ? "Stabil" : "Perlu Jeda";

  return (
    <div className="space-y-5">
      {/* Sticky Step 5 Sub-Header */}
      <StepSubHeader
        title="C·naiang"
        prevLabel="Co÷sync"
        onPrev={() => onGoToStep(4)}
        nextLabel="Navax"
        onNext={() => onGoToStep(1)}
      />

      {/* TOP PRIMARY FORM CARD (Form Catatan Paling Atas + Tab Periode di Dalam Kartu) */}
      <section
        data-testid="cnaiang-top-composer"
        className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-3xl p-4 sm:p-6 shadow-xs space-y-4"
      >
        {/* Greeting + Integrated Simple Period Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <FaceAvatar
              name={displayName}
              avatarUrl={profile.aiCardDataUrl || profile.avatarDataUrl}
              sizeClass="w-12 h-12"
              shapeClass="rounded-full"
              borderClass="border-[#C4AC82]"
            />
            <div className="min-w-0 space-y-0.5">
              <p
                data-testid="cnaiang-hospitality-greeting"
                className="text-[20px] sm:text-lg font-bold text-[#241F19] leading-tight truncate"
              >
                {hospitality.salam}, {displayName}!
              </p>
              <p
                data-testid="cnaiang-hospitality-prompt"
                className="text-[18px] sm:text-sm text-[#5C5243] leading-snug"
              >
                {hospitality.promptText}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-start sm:justify-end gap-2 shrink-0">
            {/* Simple Period Tabs inside the Form Card */}
            <div
              role="tablist"
              aria-label="Periode C·naiang"
              className="inline-flex w-full sm:w-auto p-1 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8]"
            >
              {PERIOD_TABS.map((tab) => {
                const active = period === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`progress-tab-${tab.id}`}
                    onClick={() => handlePeriodSwitch(tab.id)}
                    className={`flex-1 sm:flex-initial px-3 sm:px-3.5 py-2 rounded-lg text-base sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap min-h-[44px] sm:min-h-[36px] ${
                      active
                        ? "bg-[#241F19] text-[#FCF8F2] shadow-xs"
                        : "text-[#5C5243] hover:text-[#241F19]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Form Body based on Selected Period */}
        {period === "daily" ? (
          <form
            onSubmit={handleDailySubmit}
            className="space-y-4"
            data-testid="progress-note-form"
          >
            {/* Clean Note Input Box */}
            <div className="relative">
              <label htmlFor="arclog-daily-input" className="sr-only">
                Catatan harian C·naiang
              </label>
              <textarea
                id="arclog-daily-input"
                data-testid="arclog-daily-input"
                rows={3}
                maxLength={220}
                value={dailyText}
                onChange={(e) => {
                  setDailyText(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="Tulis catatan singkat hari ini..."
                className="w-full px-4 py-3.5 rounded-2xl bg-[#FCF8F2]/65 border border-[#E6DAC8] text-[18px] sm:text-[15px] text-[#241F19] placeholder:text-[#9A8E7B] focus:outline-none focus:bg-[#FFFFFF] focus:border-[#C4AC82] resize-none leading-relaxed transition-colors"
              />
              {dailyText.length > 0 && (
                <span
                  className={`absolute bottom-2.5 right-3.5 text-xs font-semibold tabular-nums ${
                    dailyText.length >= 200 ? "text-[#A61B44]" : "text-[#786D5C]"
                  }`}
                >
                  {dailyText.length}/220
                </span>
              )}
            </div>

            {/* Collapsible Sinyal Aspek / Hashtag Dropdown + Custom Hashtag Adder */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  data-testid="toggle-hashtag-dropdown-btn"
                  aria-expanded={showTagDropdown}
                  onClick={() => setShowTagDropdown((v) => !v)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#E6DAC8] bg-[#FCF8F2]/75 hover:bg-[#F4EBDD] text-base sm:text-xs font-semibold text-[#241F19] min-h-[44px] sm:min-h-[38px] cursor-pointer transition-colors"
                >
                  <Hash className="w-4 h-4 text-[#7A633A]" aria-hidden="true" />
                  <span>
                    {activeTags.length > 0 ? (
                      <strong className="text-[#7A633A]">
                        {activeTags.map(formatTagLabel).join(" ")}
                      </strong>
                    ) : (
                      "Sinyal Aspek"
                    )}
                  </span>
                  {showTagDropdown ? (
                    <ChevronUp className="w-4 h-4 text-[#786D5C]" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#786D5C]" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  data-testid="add-custom-tag-toggle"
                  onClick={() => {
                    setShowTagDropdown(true);
                    setShowCustomTagInput((v) => !v);
                  }}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-dashed border-[#C4AC82] bg-[#FCF8F2]/60 hover:bg-[#F4EBDD] text-base sm:text-xs font-semibold text-[#7A633A] min-h-[44px] sm:min-h-[38px] cursor-pointer"
                >
                  <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                  <span>Tambah</span>
                </button>
              </div>

              {showTagDropdown && (
                <div
                  className="p-3 rounded-2xl bg-[#FCF8F2]/55 border border-[#E6DAC8] space-y-2.5"
                  data-testid="arclog-quick-tags-panel"
                >
                  <div className="flex flex-wrap items-center gap-2" data-testid="arclog-quick-tags">
                    {ARC_LOG_QUICK_TAGS.map((tagMeta) => {
                      const isSelected = activeTags.includes(tagMeta.tag);
                      const isSuggested = detectedSignals.suggestedTags.includes(tagMeta.tag);
                      const isNeg = tagMeta.impact === "drain";
                      return (
                        <button
                          key={tagMeta.tag}
                          type="button"
                          data-testid={`quick-tag-${tagMeta.tag.slice(1)}`}
                          onClick={() => handleToggleQuickTag(tagMeta.tag)}
                          title={tagMeta.summary}
                          className={`px-3.5 py-2 rounded-xl border text-base sm:text-xs transition-all cursor-pointer min-h-[42px] sm:min-h-[36px] ${
                            isSelected
                              ? isNeg
                                ? "bg-[#FE5E89]/15 border-[#FE5E89] text-[#A61B44] font-bold"
                                : "bg-[#241F19] border-[#241F19] text-[#FCF8F2] font-semibold"
                              : isSuggested
                                ? "bg-[#FCF8F2] border-[#C4AC82] text-[#241F19] font-medium"
                                : "bg-[#FFFFFF] border-[#E6DAC8] text-[#5C5243] hover:border-[#C4AC82]"
                          }`}
                        >
                          {formatTagLabel(tagMeta.tag)}
                        </button>
                      );
                    })}

                    {/* Custom User Hashtag Chips */}
                    {customTags.map((tag) => {
                      const isSelected = activeTags.includes(tag);
                      return (
                        <div
                          key={tag}
                          className={`inline-flex items-center rounded-xl border overflow-hidden transition-all min-h-[42px] sm:min-h-[36px] ${
                            isSelected
                              ? "bg-[#241F19] border-[#241F19] text-[#FCF8F2]"
                              : "bg-[#FCF8F2] border-[#C4AC82] text-[#241F19]"
                          }`}
                        >
                          <button
                            type="button"
                            data-testid={`custom-tag-${tag.slice(1)}`}
                            onClick={() => handleToggleQuickTag(tag)}
                            className="pl-3.5 pr-1.5 py-2 text-base sm:text-xs font-semibold cursor-pointer"
                          >
                            {tag}
                          </button>
                          <button
                            type="button"
                            aria-label={`Hapus sinyal ${tag}`}
                            onClick={() => handleRemoveCustomTag(tag)}
                            className={`pr-2.5 pl-1 py-2 cursor-pointer opacity-75 hover:opacity-100 ${
                              isSelected ? "text-[#C4AC82]" : "text-[#786D5C]"
                            }`}
                          >
                            <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Inline Custom Hashtag Input */}
                  {showCustomTagInput && (
                    <div
                      data-testid="custom-tag-input-row"
                      className="flex items-center gap-2 p-2.5 rounded-2xl bg-[#FFFFFF] border border-[#E6DAC8]"
                    >
                      <Hash className="w-4 h-4 text-[#7A633A] shrink-0 ml-1" aria-hidden="true" />
                      <input
                        type="text"
                        data-testid="custom-tag-input"
                        value={customTagDraft}
                        maxLength={28}
                        onChange={(e) => setCustomTagDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleCommitCustomTag();
                          }
                        }}
                        placeholder="Ketik sinyal baru (mis. FokusPagi)"
                        className="flex-1 min-w-0 bg-transparent text-base sm:text-sm text-[#241F19] placeholder:text-[#9A8E7B] focus:outline-none py-1"
                      />
                      <button
                        type="button"
                        data-testid="custom-tag-save-btn"
                        onClick={handleCommitCustomTag}
                        className="px-4 py-2 rounded-xl bg-[#241F19] hover:bg-[#383028] text-[#FCF8F2] text-base sm:text-xs font-semibold min-h-[42px] sm:min-h-[40px] cursor-pointer shrink-0"
                      >
                        Tambah
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Quiet Resonance Cue + Automatic Semu (~) Detection Indicator + Bottom Action Row (Simpan + Rincian) */}
            <div className="pt-2.5 border-t border-[#E6DAC8]/70 space-y-3">
              <div className="text-base sm:text-xs text-[#5C5243] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-semibold text-[#7A633A]">
                  {impactPreview.detectedArea} ({detectedAxisMeta.shortLabel})
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    impactPreview.holdPctDelta < 0
                      ? "font-semibold text-[#A61B44]"
                      : "font-semibold text-[#554F24]"
                  }
                >
                  Ruang {impactPreview.holdPctDelta >= 0 ? "+" : ""}
                  {impactPreview.holdPctDelta}%
                </span>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5">
                <button
                  type="button"
                  data-testid="toggle-composer-details-btn"
                  aria-label="Rincian tanggal, sumbu, dan pratinjau dampak"
                  onClick={() => setShowComposerDetails((v) => !v)}
                  aria-expanded={showComposerDetails}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E6DAC8] bg-[#FCF8F2]/75 hover:bg-[#F4EBDD] text-base sm:text-xs font-semibold text-[#5C5243] min-h-[46px] sm:min-h-[40px] cursor-pointer"
                >
                  <SlidersHorizontal className="w-4 h-4 text-[#7A633A]" aria-hidden="true" />
                  <span>Rincian</span>
                  {showComposerDetails ? (
                    <ChevronUp className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="submit"
                  data-testid="progress-note-submit"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#241F19] hover:bg-[#383028] text-[#FCF8F2] text-[18px] sm:text-base font-semibold min-h-[48px] cursor-pointer shadow-xs transition-colors shrink-0"
                >
                  <Send className="w-5 h-5 sm:w-4 sm:h-4 text-[#C4AC82]" aria-hidden="true" />
                  <span>Simpan</span>
                </button>
              </div>
            </div>

            {formError && (
              <p
                role="alert"
                data-testid="progress-note-error"
                className="text-base sm:text-xs font-semibold text-[#A61B44] bg-[#FE5E89]/10 border border-[#FE5E89]/40 rounded-xl px-3.5 py-2.5"
              >
                {formError}
              </p>
            )}

            {/* Collapsible Advanced Details (Expands right below bottom Rincian button) */}
            {showComposerDetails && (
              <div className="pt-3 border-t border-[#E6DAC8] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="progress-note-date"
                      className="block text-sm sm:text-xs font-semibold text-[#5C5243] mb-1"
                    >
                      Tanggal
                    </label>
                    <input
                      id="progress-note-date"
                      type="date"
                      value={dateIso}
                      onChange={(e) => setDateIso(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] text-base sm:text-sm text-[#241F19] focus:outline-none focus:border-[#C4AC82] min-h-[44px]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="progress-note-area"
                      className="block text-sm sm:text-xs font-semibold text-[#5C5243] mb-1"
                    >
                      Sumbu Navax
                    </label>
                    <select
                      id="progress-note-area"
                      data-testid="progress-note-area-select"
                      value={manualArea}
                      onChange={(e) => setManualArea(e.target.value as LifeAreaKey | "AUTO")}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] text-base sm:text-sm text-[#241F19] focus:outline-none focus:border-[#C4AC82] min-h-[44px]"
                    >
                      <option value="AUTO">
                        Otomatis · {detectedSignals.detectedArea} ({NAVAX_AXIS_RESONANCE_MATRIX[detectedSignals.detectedArea].shortLabel})
                      </option>
                      {LIFE_AREA_ORDER.map((k) => (
                        <option key={k} value={k}>
                          {k} ({LIFE_AREAS[k].subtitle})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div
                  data-testid="live-impact-preview"
                  className="p-4 rounded-2xl bg-[#1C1915] text-[#FCF8F2] border border-[#C4AC82]/55 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#C4AC82]">
                      Pratinjau Dampak Langsung
                    </span>
                    <span
                      data-testid="preview-hold-zone-badge"
                      className={`text-xs font-bold ${
                        impactPreview.holdZoneStatus === "kritis"
                          ? "text-[#FE5E89]"
                          : "text-[#C4AC82]"
                      }`}
                    >
                      {impactPreview.holdZoneLabel}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#E6DAC8]">Takaran Ruang (Hold)</span>
                      <span className="font-bold tabular-nums">
                        {impactPreview.currentHoldPct}% →{" "}
                        <span
                          data-testid="preview-projected-hold-pct"
                          className={
                            impactPreview.holdPctDelta >= 0 ? "text-[#C4AC82]" : "text-[#FE5E89]"
                          }
                        >
                          {impactPreview.projectedHoldPct}% (
                          {impactPreview.holdPctDelta >= 0 ? "+" : ""}
                          {impactPreview.holdPctDelta}%)
                        </span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#2B251E] overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          impactPreview.holdZoneStatus === "kritis"
                            ? "bg-[#FE5E89]"
                            : impactPreview.holdZoneStatus === "lapang"
                              ? "bg-[#C4AC82]"
                              : "bg-[#6992C1]"
                        }`}
                        style={{ width: `${impactPreview.projectedHoldPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5" data-testid="preview-axis-deltas">
                    {impactPreview.deltas.map((d, idx) => {
                      const isPos = d.delta >= 0;
                      return (
                        <div
                          key={`${d.areaKey}-${d.kind}-${idx}`}
                          className="flex items-start justify-between gap-2 text-xs p-2 rounded-lg bg-[#12100E]/90 border border-[#E6DAC8]/15"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[#FCF8F2]">{d.label}</p>
                            <p className="text-[11px] text-[#E6DAC8]/75 leading-snug">{d.reason}</p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md text-xs font-bold tabular-nums shrink-0 ${
                              isPos
                                ? "bg-[#C4AC82] text-[#241F19]"
                                : "bg-[#FE5E89] text-[#241F19]"
                            }`}
                          >
                            {isPos ? "+" : ""}
                            {d.delta.toFixed(1)}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1 border-t border-[#C4AC82]/25">
                    <span className="text-[#E6DAC8]">Klasifikasi Otomatis:</span>
                    <span
                      data-testid="preview-auto-semu-label"
                      className={`font-bold ${impactPreview.isSemu ? "text-[#4ECDC4]" : "text-[#C4AC82]"}`}
                    >
                      {impactPreview.isSemu ? "Plus/Minus Semu (~)" : "Skor Dasar Permanen"}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </form>
        ) : (
          /* WEEKLY / MONTHLY FORM INTEGRATED IN THE SAME TOP CARD */
          <form onSubmit={handlePeriodSubmit} className="space-y-4" data-testid="progress-note-form">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="progress-note-date"
                  className="block text-sm sm:text-xs font-semibold text-[#5C5243] mb-1"
                >
                  Tanggal
                </label>
                <input
                  id="progress-note-date"
                  type="date"
                  value={dateIso}
                  onChange={(e) => setDateIso(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] text-base sm:text-sm text-[#241F19] focus:outline-none focus:border-[#C4AC82] min-h-[44px]"
                />
              </div>

              <div>
                <label
                  htmlFor="progress-note-area"
                  className="block text-sm sm:text-xs font-semibold text-[#5C5243] mb-1"
                >
                  Sumbu Navax Terkait
                </label>
                <select
                  id="progress-note-area"
                  data-testid="progress-note-area-select"
                  value={periodAreaKey}
                  onChange={(e) => setPeriodAreaKey(e.target.value as LifeAreaKey | "ALL")}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] text-base sm:text-sm text-[#241F19] focus:outline-none focus:border-[#C4AC82] min-h-[44px]"
                >
                  <option value="ALL">Umum / Semua Sumbu</option>
                  {LIFE_AREA_ORDER.map((k) => (
                    <option key={k} value={k}>
                      {k} · {LIFE_AREAS[k].subtitle}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="progress-note-title"
                className="block text-sm sm:text-xs font-semibold text-[#5C5243] mb-1"
              >
                {period === "weekly" ? "Judul Mingguan" : "Tema Bulanan"}
              </label>
              <input
                id="progress-note-title"
                data-testid="progress-note-title-input"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder={
                  period === "weekly"
                    ? "Mis. Menjaga batas jam istirahat"
                    : "Mis. Pola tidur lebih stabil"
                }
                maxLength={120}
                className="w-full px-4 py-3 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] text-[18px] sm:text-sm text-[#241F19] placeholder:text-[#9A8E7B] focus:outline-none focus:border-[#C4AC82]"
              />
            </div>

            <div>
              <label
                htmlFor="progress-note-content"
                className="block text-sm sm:text-xs font-semibold text-[#5C5243] mb-1"
              >
                Cerita Singkat
              </label>
              <textarea
                id="progress-note-content"
                data-testid="progress-note-content-input"
                rows={3}
                value={content}
                onChange={(e) => {
                  setContent(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder={
                  period === "weekly"
                    ? "Apa kemenangan minggu ini?"
                    : "Perubahan besar apa yang terasa bulan ini?"
                }
                maxLength={800}
                className="w-full px-4 py-3 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] text-[18px] sm:text-sm text-[#241F19] placeholder:text-[#9A8E7B] focus:outline-none focus:border-[#C4AC82] resize-y"
              />
            </div>

            <div>
              <label
                htmlFor="progress-note-next"
                className="block text-sm sm:text-xs font-semibold text-[#5C5243] mb-1"
              >
                Fokus Berikutnya
              </label>
              <input
                id="progress-note-next"
                data-testid="progress-note-next-input"
                type="text"
                value={highlightNext}
                onChange={(e) => setHighlightNext(e.target.value)}
                placeholder={
                  period === "weekly"
                    ? "Mis. Siapkan jeda 30 menit tiap sore"
                    : "Mis. Naikkan skor BIO & FIN bertahap"
                }
                maxLength={200}
                className="w-full px-4 py-3 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] text-[18px] sm:text-sm text-[#241F19] placeholder:text-[#9A8E7B] focus:outline-none focus:border-[#C4AC82]"
              />
            </div>

            {formError && (
              <p
                role="alert"
                data-testid="progress-note-error"
                className="text-sm sm:text-xs font-semibold text-[#A61B44] bg-[#FE5E89]/10 border border-[#FE5E89]/40 rounded-lg px-3.5 py-2.5"
              >
                {formError}
              </p>
            )}

            <button
              type="submit"
              data-testid="progress-note-submit"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#241F19] hover:bg-[#383028] text-[#FCF8F2] text-[18px] sm:text-sm font-semibold min-h-[48px] cursor-pointer shadow-xs transition-colors"
            >
              <Send className="w-4 h-4 text-[#C4AC82]" aria-hidden="true" />
              <span>Simpan</span>
            </button>
          </form>
        )}
      </section>

      {/* BELOW FORM: DAILY FEED & SEPARATED RINGKASAN CARD */}
      {period === "daily" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Primary Feed Column: Live Notes Timeline */}
          <div className="lg:col-span-8 space-y-4">
            <section className="space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-1">
                <div>
                  <h2 className="font-display text-[20px] sm:text-xl text-[#241F19]">
                    Catatan Terbaru
                  </h2>
                  <p className="text-sm sm:text-sm text-[#786D5C]">
                    {visibleNotes.length} catatan tersimpan
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "all", label: "Semua" },
                      { id: "unexpected", label: "Tak Terduga" },
                      { id: "progress", label: "Progres" },
                      { id: "reflection", label: "Refleksi" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setCategoryFilter(f.id)}
                      className={`px-3.5 py-2 sm:py-1.5 rounded-xl text-sm sm:text-xs font-semibold cursor-pointer min-h-[40px] sm:min-h-[34px] transition-colors ${
                        categoryFilter === f.id
                          ? "bg-[#241F19] text-[#FCF8F2]"
                          : "bg-[#FFFFFF] border border-[#E6DAC8] text-[#5C5243] hover:border-[#C4AC82]"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}

                  <select
                    aria-label="Filter sumbu Navax"
                    value={areaFilter}
                    onChange={(e) => setAreaFilter(e.target.value as LifeAreaKey | "ALL")}
                    className="px-3 py-2 sm:py-1.5 rounded-xl bg-[#FFFFFF] border border-[#E6DAC8] text-sm sm:text-xs font-semibold text-[#241F19] min-h-[40px] sm:min-h-[34px]"
                  >
                    <option value="ALL">Semua Sumbu</option>
                    {LIFE_AREA_ORDER.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {visibleNotes.length === 0 ? (
                <div
                  data-testid="progress-notes-empty"
                  className="p-8 rounded-2xl bg-[#FFFFFF] border border-dashed border-[#E6DAC8] text-center space-y-2"
                >
                  <p className="text-[18px] sm:text-base font-semibold text-[#241F19]">
                    Belum ada catatan hari ini
                  </p>
                  <p className="text-base sm:text-sm text-[#786D5C]">
                    Tulis 1–2 kalimat singkat di atas.
                  </p>
                </div>
              ) : (
                <ul className="space-y-3" data-testid="progress-notes-list">
                  {visibleNotes.map((entry) => {
                    const isUnexpected = entry.period === "daily" && entry.category === "unexpected";
                    const isProgress = entry.category === "progress";
                    const catLabel = isUnexpected
                      ? "Tak Terduga"
                      : isProgress
                        ? "Progres"
                        : "Refleksi";

                    return (
                      <li
                        key={entry.id}
                        data-testid={`progress-note-card-${entry.id}`}
                        className={`p-4 sm:p-5 rounded-2xl border transition-colors ${
                          entry.pinned
                            ? "bg-[#FFFDF9] border-[#C4AC82] shadow-2xs"
                            : "bg-[#FFFFFF] border-[#E6DAC8]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-2 min-w-0 flex-1">
                            {/* Zero-Pill Metadata Line */}
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm sm:text-xs">
                              <span
                                className={`font-bold ${
                                  isUnexpected
                                    ? "text-[#A61B44]"
                                    : isProgress
                                      ? "text-[#554F24]"
                                      : "text-[#7A633A]"
                                }`}
                              >
                                {catLabel}
                              </span>
                              <span className="text-[#E6DAC8]" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-[#786D5C]">
                                {formatPeriodLabel(entry.period, entry.periodKey)}
                              </span>
                              {entry.areaKey && entry.areaKey !== "ALL" && (
                                <>
                                  <span className="text-[#E6DAC8]" aria-hidden="true">
                                    ·
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenNavaxArea
                                        ? onOpenNavaxArea(entry.areaKey as LifeAreaKey)
                                        : onGoToStep(1)
                                    }
                                    className="inline-flex items-center gap-1 font-semibold text-[#241F19] hover:text-[#7A633A] cursor-pointer"
                                  >
                                    <LifeAreaSymbol area={entry.areaKey} className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#7A633A]" />
                                    <span>{entry.areaKey}</span>
                                  </button>
                                </>
                              )}
                              {entry.isSemu && (
                                <>
                                  <span className="text-[#E6DAC8]" aria-hidden="true">
                                    ·
                                  </span>
                                  <span
                                    data-testid={`note-semu-badge-${entry.id}`}
                                    className="px-1.5 py-0.5 rounded bg-[#12100E] border border-[#4ECDC4]/80 text-[#4ECDC4] font-mono font-bold text-[11px] sm:text-[10px] tracking-wide"
                                  >
                                    [SEMU ~]
                                  </span>
                                </>
                              )}
                              {entry.source === "vec_hold" && (
                                <>
                                  <span className="text-[#E6DAC8]" aria-hidden="true">
                                    ·
                                  </span>
                                  <span className="text-[#786D5C]">Dari Vec-Hold</span>
                                </>
                              )}
                            </div>

                            {/* Status Body Copy — 18px on mobile */}
                            <p className="text-[18px] sm:text-[15px] font-medium text-[#241F19] leading-relaxed break-words">
                              {entry.title}
                            </p>
                            {entry.content && entry.content !== entry.title && (
                              <p className="text-base sm:text-sm text-[#5C5243] leading-relaxed whitespace-pre-line break-words">
                                {entry.content}
                              </p>
                            )}

                            {/* Quiet Bottom Resonance & Action Row */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-sm sm:text-[11px] text-[#786D5C]">
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                {entry.quickTags && entry.quickTags.length > 0 && (
                                  <span className="font-semibold text-[#241F19]">
                                    {entry.quickTags.map(formatTagLabel).join(" ")}
                                  </span>
                                )}
                                {typeof entry.holdPctDelta === "number" && (
                                  <span
                                    className={`font-semibold tabular-nums ${
                                      entry.holdPctDelta >= 0 ? "text-[#7A633A]" : "text-[#A61B44]"
                                    }`}
                                  >
                                    Ruang {entry.holdPctDelta >= 0 ? "+" : ""}
                                    {entry.holdPctDelta}%
                                  </span>
                                )}
                                {entry.axisDeltas && entry.axisDeltas.length > 0 && (
                                  <span
                                    className={`tabular-nums ${
                                      entry.isSemu ? "font-semibold text-[#136F63]" : ""
                                    }`}
                                  >
                                    {entry.axisDeltas
                                      .map(
                                        (d) =>
                                          `${d.areaKey} ${entry.isSemu ? "~" : ""}${d.delta >= 0 ? "+" : ""}${d.delta.toFixed(1)}`
                                      )
                                      .join(" · ")}
                                  </span>
                                )}
                              </div>

                              {onPromoteToVecHold && (
                                <button
                                  type="button"
                                  data-testid={`promote-note-vec-hold-${entry.id}`}
                                  onClick={() => onPromoteToVecHold(entry)}
                                  className="inline-flex items-center gap-1 font-semibold text-[#7A633A] hover:underline cursor-pointer min-h-[36px] sm:min-h-0"
                                >
                                  <span>
                                    {isUnexpected || entry.impact === "drain"
                                      ? "Tandai di Vec-Hold"
                                      : "Bawa ke Vec-Hold"}
                                  </span>
                                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => onTogglePinNote(entry.id)}
                              aria-label={entry.pinned ? `Lepas sematan "${entry.title}"` : `Sematkan "${entry.title}"`}
                              className={`p-2.5 sm:p-2 rounded-xl transition-colors cursor-pointer min-h-[42px] min-w-[42px] sm:min-h-0 sm:min-w-0 flex items-center justify-center ${
                                entry.pinned
                                  ? "bg-[#F4EBDD] text-[#7A633A]"
                                  : "text-[#786D5C] hover:bg-[#FCF8F2] hover:text-[#241F19]"
                              }`}
                            >
                              <Pin className="w-4 h-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteNote(entry.id)}
                              aria-label={`Hapus catatan "${entry.title}"`}
                              className="p-2.5 sm:p-2 rounded-xl text-[#786D5C] hover:bg-[#FE5E89]/10 hover:text-[#A61B44] transition-colors cursor-pointer min-h-[42px] min-w-[42px] sm:min-h-0 sm:min-w-0 flex items-center justify-center"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          {/* Separated Ringkasan & Denyut Card (Cleanly Separates Tanggal, Ruang, & Rata-rata Navax) */}
          <aside className="lg:col-span-4 space-y-4">
            <section
              data-testid="progress-summary-grid"
              className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-5 space-y-4"
            >
              {/* Separated Date & Navax Metrics (moved away from form header, no parentheses clutter) */}
              <div className="space-y-2 pb-3 border-b border-[#E6DAC8]">
                <p className="text-base sm:text-xs font-semibold text-[#786D5C]">
                  {summary.periodLabel}
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8]">
                    <p className="text-sm sm:text-xs text-[#786D5C]">Kondisi Ruang</p>
                    <p
                      data-testid="summary-period-notes-count"
                      className={`font-display text-2xl sm:text-lg font-bold tabular-nums ${
                        currentHoldPct <= 35 ? "text-[#A61B44]" : "text-[#2F5480]"
                      }`}
                    >
                      {currentHoldPct}%
                    </p>
                    <p className="text-sm sm:text-xs font-semibold text-[#5C5243]">{holdZoneWord}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8]">
                    <p className="text-sm sm:text-xs text-[#786D5C]">Rata-rata Navax</p>
                    <p className="font-display text-2xl sm:text-lg font-bold text-[#241F19] tabular-nums">
                      {summary.avgLifeDeckScore.toFixed(1)}
                    </p>
                    <p className="text-sm sm:text-xs font-semibold text-[#7A633A]">9 Sumbu</p>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-base sm:text-xs">
                  <span className="font-bold text-[#241F19]">Denyut Hari Ini</span>
                  <span className="text-sm sm:text-xs font-semibold text-[#786D5C] tabular-nums">
                    Daya Gerak {currentMoveHold.effectiveMove.toFixed(1)}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[#FCF8F2] border border-[#E6DAC8] overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      currentHoldPct <= 35
                        ? "bg-[#FE5E89]"
                        : currentHoldPct >= 60
                          ? "bg-[#C4AC82]"
                          : "bg-[#6992C1]"
                    }`}
                    style={{ width: `${currentHoldPct}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 divide-x divide-[#E6DAC8] pt-2 border-t border-[#E6DAC8] text-center">
                <div>
                  <span
                    data-testid="summary-unexpected-count"
                    className="block font-display text-2xl sm:text-lg font-bold text-[#A61B44] tabular-nums"
                  >
                    {summary.unexpectedCountInWindow}
                  </span>
                  <span className="text-sm sm:text-xs text-[#786D5C]">Tak Terduga</span>
                </div>
                <div>
                  <span
                    data-testid="summary-progress-count"
                    className="block font-display text-2xl sm:text-lg font-bold text-[#554F24] tabular-nums"
                  >
                    {summary.progressCountInWindow + summary.completedActionsInWindow}
                  </span>
                  <span className="text-sm sm:text-xs text-[#786D5C]">Progres</span>
                </div>
                <div>
                  <span className="block font-display text-2xl sm:text-lg font-bold text-[#7A633A] tabular-nums">
                    {notes.length}
                  </span>
                  <span className="text-sm sm:text-xs text-[#786D5C]">Total Catatan</span>
                </div>
              </div>

              {/* Quiet Ecosystem Shortcuts */}
              <div
                data-testid="catatan-ecosystem-strip"
                className="pt-3 border-t border-[#E6DAC8] space-y-2 text-base sm:text-xs"
              >
                <button
                  type="button"
                  onClick={() =>
                    lowNavax && onOpenNavaxArea ? onOpenNavaxArea(lowNavax.key) : onGoToStep(1)
                  }
                  className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#FCF8F2]/75 hover:bg-[#F4EBDD] text-left cursor-pointer transition-colors min-h-[46px] sm:min-h-[44px]"
                >
                  <span className="text-[#5C5243] truncate">
                    Navax: kuat <strong className="text-[#241F19]">{topNavax?.key}</strong> · rawat{" "}
                    <strong className="text-[#DC2626]">{lowNavax?.key}</strong>
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#7A633A] shrink-0" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => onGoToStep(3)}
                  className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#FCF8F2]/75 hover:bg-[#F4EBDD] text-left cursor-pointer transition-colors min-h-[46px] sm:min-h-[44px]"
                >
                  <span className="text-[#5C5243] truncate">
                    Vec-Hold: fokus <strong className="text-[#241F19]">{planAreaMeta.key}</strong>
                    {noteImpact.holdDeltaFromNotes !== 0
                      ? ` ${noteImpact.holdDeltaFromNotes >= 0 ? "+" : ""}${noteImpact.holdDeltaFromNotes.toFixed(1)}`
                      : ""}
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#554F24] shrink-0" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => onGoToStep(4)}
                  className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#FCF8F2]/75 hover:bg-[#F4EBDD] text-left cursor-pointer transition-colors min-h-[46px] sm:min-h-[44px]"
                >
                  <span className="text-[#5C5243] truncate">
                    Co÷sync:{" "}
                    <strong className="text-[#241F19]">
                      {hasPartnerSync
                        ? `${syncedCompanions.map((p) => p.name).join(" & ")} · Saling Mengisi`
                        : "Mode Individu"}
                    </strong>
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#2F5480] shrink-0" aria-hidden="true" />
                </button>
              </div>
            </section>
          </aside>
        </div>
      ) : (
        /* WEEKLY & MONTHLY VIEWS (Audit Vaccine + Geometri Art of Arc + Separated Summary + Reflection Feed) */
        <div className="space-y-6">
          {/* Clean Separated Metric Strip for Weekly / Monthly */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-2xl bg-[#FFFFFF] border border-[#E6DAC8]">
              <p className="text-xs text-[#786D5C]">Periode Aktif</p>
              <p className="font-display text-lg font-bold text-[#241F19] mt-0.5">
                {summary.periodLabel}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[#FFFFFF] border border-[#E6DAC8] flex items-center justify-between">
              <div>
                <p className="text-xs text-[#786D5C]">Kondisi Ruang</p>
                <p className="text-sm font-semibold text-[#5C5243]">{holdZoneWord}</p>
              </div>
              <span
                className={`font-display text-2xl font-bold tabular-nums ${
                  currentHoldPct <= 35 ? "text-[#A61B44]" : "text-[#2F5480]"
                }`}
              >
                {currentHoldPct}%
              </span>
            </div>
            <div className="p-4 rounded-2xl bg-[#FFFFFF] border border-[#E6DAC8] flex items-center justify-between">
              <div>
                <p className="text-xs text-[#786D5C]">Rata-rata Navax</p>
                <p className="text-sm font-semibold text-[#7A633A]">9 Sumbu</p>
              </div>
              <span className="font-display text-2xl font-bold text-[#241F19] tabular-nums">
                {summary.avgLifeDeckScore.toFixed(1)}
              </span>
            </div>
          </div>

          {/* WEEKLY AUDIT VISUALIZATION PANEL */}
          {period === "weekly" && (
            <section
              data-testid="weekly-audit-panel"
              className="grid grid-cols-1 lg:grid-cols-12 gap-5"
            >
              <div className="lg:col-span-7 bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-[20px] sm:text-lg text-[#241F19]">
                      Akumulasi 9 Sumbu Navax
                    </h2>
                    <p className="text-sm sm:text-xs text-[#786D5C]">
                      Rekap {weeklyAudit.entriesCount7Days} catatan 7 hari terakhir.
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-semibold">
                    <span className="inline-flex items-center gap-1 text-[#7A633A]">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#C4AC82]" /> Penguatan
                    </span>
                    <span className="inline-flex items-center gap-1 text-[#A61B44]">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#FE5E89]" /> Beban
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5" data-testid="weekly-9axis-bars">
                  {weeklyAudit.axisDeltas.map((row) => {
                    const posPct = Math.min(100, (row.positiveDelta / 1.5) * 100);
                    const negPct = Math.min(100, (Math.abs(row.negativeDelta) / 1.5) * 100);
                    return (
                      <div key={row.areaKey} className="grid grid-cols-[124px_1fr_52px] sm:grid-cols-[148px_1fr_56px] items-center gap-2.5">
                        <button
                          type="button"
                          title={`${row.areaKey} (${LIFE_AREAS[row.areaKey].subtitle})`}
                          aria-label={`${row.areaKey} (${LIFE_AREAS[row.areaKey].subtitle})`}
                          onClick={() =>
                            onOpenNavaxArea ? onOpenNavaxArea(row.areaKey) : onGoToStep(1)
                          }
                          className="inline-flex items-center gap-1.5 text-left min-w-0 cursor-pointer group"
                        >
                          <LifeAreaSymbol area={row.areaKey} className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#7A633A] shrink-0" />
                          <span className="min-w-0">
                            <span className="block text-base sm:text-xs font-bold text-[#241F19] group-hover:text-[#7A633A] leading-tight">
                              {row.areaKey}
                            </span>
                            <span className="block text-xs sm:text-[10px] text-[#786D5C] truncate leading-tight">
                              {LIFE_AREAS[row.areaKey].subtitle}
                            </span>
                          </span>
                        </button>

                        <div className="grid grid-cols-2 gap-1 items-center h-5 bg-[#FCF8F2] rounded-md px-1.5 border border-[#E6DAC8]">
                          <div className="flex justify-end h-2.5 overflow-hidden rounded-l-sm bg-[#F4EBDD]">
                            {negPct > 0 && (
                              <div
                                className="h-full bg-[#FE5E89]"
                                style={{ width: `${negPct}%` }}
                              />
                            )}
                          </div>
                          <div className="flex justify-start h-2.5 overflow-hidden rounded-r-sm bg-[#F4EBDD]">
                            {posPct > 0 && (
                              <div
                                className="h-full bg-[#C4AC82]"
                                style={{ width: `${posPct}%` }}
                              />
                            )}
                          </div>
                        </div>

                        <span
                          className={`text-right text-base sm:text-xs font-bold tabular-nums ${
                            row.netDelta > 0
                              ? "text-[#7A633A]"
                              : row.netDelta < 0
                                ? "text-[#A61B44]"
                                : "text-[#786D5C]"
                          }`}
                        >
                          {row.netDelta > 0 ? `+${row.netDelta.toFixed(1)}` : row.netDelta.toFixed(1)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-5 space-y-5">
                <div
                  data-testid="weekly-vaccine-audit-card"
                  className="bg-[#1C1915] text-[#FCF8F2] border border-[#C4AC82]/55 rounded-2xl p-5 space-y-3 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm sm:text-xs font-bold uppercase tracking-wider text-[#C4AC82]">
                      <ShieldAlert className="w-4 h-4 text-[#FE5E89]" aria-hidden="true" />
                      <span>Audit Vaccine Mingguan</span>
                    </span>
                    {weeklyAudit.mostVulnerableTradeoffArea && (
                      <span className="text-sm sm:text-xs font-bold text-[#FE5E89]">
                        Rentan: {weeklyAudit.mostVulnerableTradeoffArea} ({LIFE_AREAS[weeklyAudit.mostVulnerableTradeoffArea].subtitle})
                      </span>
                    )}
                  </div>
                  <p className="text-[18px] sm:text-xs text-[#F4EBDD] leading-relaxed">
                    {weeklyAudit.vaccineAdvice}
                  </p>
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => onGoToStep(3)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C4AC82] hover:bg-[#AD9468] text-[#241F19] text-base sm:text-xs font-bold cursor-pointer min-h-[44px] sm:min-h-[42px]"
                    >
                      <span>Kalibrasi Vec-Hold</span>
                      <ArrowRight className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-5 space-y-3">
                  <h3 className="font-display text-[18px] sm:text-base text-[#241F19]">
                    Tag Mingguan Paling Sering Muncul
                  </h3>
                  <div className="space-y-2" data-testid="weekly-tag-distribution">
                    {weeklyAudit.tagDistribution.map((row) => (
                      <div key={row.tag} className="space-y-1">
                        <div className="flex items-center justify-between text-sm sm:text-xs">
                          <span className="font-semibold text-[#241F19]">{formatTagLabel(row.tag)}</span>
                          <span className="text-[#786D5C] tabular-nums">
                            {row.count}x · {row.pct}%
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#FCF8F2] border border-[#E6DAC8] overflow-hidden">
                          <div
                            className={`h-full ${
                              row.tag === "#InterupsiMendadak" || row.tag === "#KurasRuang"
                                ? "bg-[#FE5E89]"
                                : row.tag === "#JagaBatas" || row.tag === "#AmanTerkendali"
                                  ? "bg-[#C4AC82]"
                                  : "bg-[#6992C1]"
                            }`}
                            style={{ width: `${row.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* MONTHLY GEOMETRY ART OF ARC PANEL */}
          {period === "monthly" && (
            <section
              data-testid="monthly-geometry-panel"
              className="grid grid-cols-1 lg:grid-cols-12 gap-5"
            >
              <div className="lg:col-span-7 bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-[20px] sm:text-lg text-[#241F19]">
                      Geometri Art of Arc · Kurva 4 Minggu
                    </h2>
                    <p className="text-sm sm:text-xs text-[#786D5C]">
                      Stabilitas Ruang dibanding intensitas interupsi bulanan.
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-semibold">
                    <span className="inline-flex items-center gap-1 text-[#7A633A]">
                      <span className="w-3 h-0.5 bg-[#C4AC82]" /> Ruang
                    </span>
                    <span className="inline-flex items-center gap-1 text-[#A61B44]">
                      <span className="w-3 h-0.5 bg-[#FE5E89]" /> Interupsi
                    </span>
                  </div>
                </div>

                {(() => {
                  const pts = monthlyGeometry.weeklyCurve;
                  const width = 420;
                  const height = 160;
                  const padX = 36;
                  const padY = 20;
                  const innerW = width - padX * 2;
                  const innerH = height - padY * 2;

                  const toX = (idx: number) => padX + (idx / Math.max(1, pts.length - 1)) * innerW;
                  const toY = (pct: number) => padY + ((100 - pct) / 100) * innerH;

                  const holdPath = pts
                    .map((p, i) => `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(p.holdStabilityPct).toFixed(1)}`)
                    .join(" ");
                  const intPath = pts
                    .map((p, i) => `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(p.interruptionIntensityPct).toFixed(1)}`)
                    .join(" ");

                  return (
                    <svg
                      viewBox={`0 0 ${width} ${height}`}
                      data-testid="monthly-4week-svg"
                      className="w-full h-44 bg-[#FCF8F2] rounded-xl border border-[#E6DAC8] p-1"
                      role="img"
                      aria-label="Grafik kurva 4 minggu Stabilitas Ruang vs Interupsi"
                    >
                      {[25, 50, 75].map((tick) => (
                        <line
                          key={tick}
                          x1={padX}
                          y1={toY(tick)}
                          x2={width - padX}
                          y2={toY(tick)}
                          stroke="#E6DAC8"
                          strokeDasharray="3 4"
                          strokeWidth="1"
                        />
                      ))}
                      <path d={holdPath} fill="none" stroke="#C4AC82" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                      <path d={intPath} fill="none" stroke="#FE5E89" strokeWidth="2.4" strokeDasharray="5 3" strokeLinecap="round" strokeLinejoin="round" />
                      {pts.map((p, i) => (
                        <g key={p.weekLabel}>
                          <circle cx={toX(i)} cy={toY(p.holdStabilityPct)} r="4" fill="#1C1915" stroke="#C4AC82" strokeWidth="2" />
                          <circle cx={toX(i)} cy={toY(p.interruptionIntensityPct)} r="3.5" fill="#FE5E89" />
                          <text
                            x={toX(i)}
                            y={height - 4}
                            textAnchor="middle"
                            fontSize="10"
                            fill="#5C5243"
                            fontWeight="600"
                          >
                            {p.weekLabel}
                          </text>
                        </g>
                      ))}
                    </svg>
                  );
                })()}

                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#7A633A]">
                    Pertumbuhan 9 Sumbu Navax 30 Hari
                  </p>
                  <div className="grid grid-cols-3 sm:grid-cols-9 gap-1.5" data-testid="monthly-9axis-grid">
                    {monthlyGeometry.axisNetGrowth30d.map((item) => (
                      <button
                        key={item.areaKey}
                        type="button"
                        onClick={() =>
                          onOpenNavaxArea ? onOpenNavaxArea(item.areaKey) : onGoToStep(1)
                        }
                        className="p-2 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] hover:border-[#C4AC82] text-center cursor-pointer"
                      >
                        <span className="block text-xs sm:text-[10px] font-bold text-[#5C5243]">{item.areaKey}</span>
                        <span className="block font-display text-base sm:text-sm font-bold text-[#241F19] tabular-nums">
                          {item.currentScore.toFixed(1)}
                        </span>
                        <span
                          className={`block text-xs sm:text-[10px] font-bold tabular-nums ${
                            item.netDelta > 0
                              ? "text-[#7A633A]"
                              : item.netDelta < 0
                                ? "text-[#A61B44]"
                                : "text-[#786D5C]"
                          }`}
                        >
                          {item.netDelta > 0 ? `+${item.netDelta.toFixed(1)}` : item.netDelta.toFixed(1)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 bg-[#1C1915] text-[#FCF8F2] border border-[#C4AC82]/55 rounded-2xl p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#C4AC82]">
                      Ringkasan Ritme 30 Hari
                    </span>
                    <span className="text-xs text-[#E6DAC8] tabular-nums">
                      {monthlyGeometry.totalParticles} catatan
                    </span>
                  </div>
                  <p className="text-sm sm:text-xs text-[#F4EBDD]/85 leading-relaxed">
                    Pantau kestabilan ruang dan perbandingan momen progres dengan jeda sepanjang bulan ini.
                  </p>
                </div>

                <div className="space-y-3" data-testid="monthly-rhythm-breakdown">
                  <div className="p-3 rounded-xl bg-[#12100E] border border-[#C4AC82]/40 flex items-center justify-between">
                    <div>
                      <p className="text-sm sm:text-xs font-bold text-[#FCF8F2]">Rata-rata Stabilitas Ruang</p>
                      <p className="text-xs sm:text-[10px] text-[#E6DAC8]/75">Daya tampung selama 4 minggu</p>
                    </div>
                    <span className="font-display text-lg font-bold text-[#C4AC82] tabular-nums">
                      {Math.round(
                        monthlyGeometry.weeklyCurve.reduce((sum, w) => sum + w.holdStabilityPct, 0) /
                          Math.max(1, monthlyGeometry.weeklyCurve.length)
                      )}%
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-[#12100E] border border-[#4ECDC4]/40 flex items-center justify-between">
                    <div>
                      <p className="text-sm sm:text-xs font-bold text-[#FCF8F2]">Progres &amp; Kapasitas Terjaga</p>
                      <p className="text-xs sm:text-[10px] text-[#E6DAC8]/75">Langkah konsisten &amp; refleksi</p>
                    </div>
                    <span className="font-display text-lg font-bold text-[#4ECDC4] tabular-nums">
                      {monthlyGeometry.particleCounts.spark + monthlyGeometry.particleCounts.dust}
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-[#12100E] border border-[#FE5E89]/40 flex items-center justify-between">
                    <div>
                      <p className="text-sm sm:text-xs font-bold text-[#FCF8F2]">Momen Interupsi &amp; Jeda</p>
                      <p className="text-xs sm:text-[10px] text-[#E6DAC8]/75">Kejadian mendadak &amp; kuras ruang</p>
                    </div>
                    <span className="font-display text-lg font-bold text-[#FE5E89] tabular-nums">
                      {monthlyGeometry.particleCounts.ripple}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onGoToStep(2)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#C4AC82] hover:bg-[#AD9468] text-[#241F19] text-base sm:text-xs font-bold cursor-pointer min-h-[46px] sm:min-h-[44px]"
                >
                  <span>Arccard</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </section>
          )}

          {/* Weekly / Monthly Timeline & Daily Unexpected Highlights */}
          <div className="space-y-4">
            <div className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-[20px] sm:text-lg text-[#241F19]">
                    Catatan {period === "weekly" ? "Mingguan" : "Bulanan"}
                  </h2>
                  <p className="text-sm sm:text-xs text-[#786D5C]">{visibleNotes.length} entri tersimpan</p>
                </div>
                <select
                  aria-label="Filter sumbu Navax"
                  value={areaFilter}
                  onChange={(e) => setAreaFilter(e.target.value as LifeAreaKey | "ALL")}
                  className="px-3 py-2 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] text-sm sm:text-xs font-semibold text-[#241F19] min-h-[40px]"
                >
                  <option value="ALL">Semua Sumbu</option>
                  {LIFE_AREA_ORDER.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </div>

              {visibleNotes.length === 0 ? (
                <div
                  data-testid="progress-notes-empty"
                  className="p-6 rounded-xl bg-[#FCF8F2] border border-dashed border-[#E6DAC8] text-center space-y-1.5"
                >
                  <p className="text-[18px] sm:text-sm font-semibold text-[#241F19]">
                    Belum ada catatan {period === "weekly" ? "mingguan" : "bulanan"}
                  </p>
                  <p className="text-base sm:text-xs text-[#786D5C]">
                    Tulis rangkuman di atas agar perkembanganmu mudah ditinjau.
                  </p>
                </div>
              ) : (
                <ul className="space-y-3" data-testid="progress-notes-list">
                  {visibleNotes.map((entry) => (
                    <li
                      key={entry.id}
                      data-testid={`progress-note-card-${entry.id}`}
                      className="p-4 rounded-xl bg-[#FCF8F2]/65 border border-[#E6DAC8] flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm sm:text-xs text-[#786D5C]">
                          <span className="font-bold text-[#7A633A]">
                            {entry.period === "weekly" ? "Mingguan" : "Bulanan"}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatPeriodLabel(entry.period, entry.periodKey)}</span>
                          {entry.areaKey && entry.areaKey !== "ALL" && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-[#241F19]">{entry.areaKey}</span>
                            </>
                          )}
                        </div>
                        <h3 className="text-[18px] sm:text-sm font-bold text-[#241F19] break-words">
                          {entry.title}
                        </h3>
                        {entry.content && entry.content !== entry.title && (
                          <p className="text-base sm:text-xs text-[#5C5243] leading-relaxed whitespace-pre-line break-words">
                            {entry.content}
                          </p>
                        )}
                        {entry.highlightNext && (
                          <p className="text-sm sm:text-xs text-[#7A633A] font-semibold pt-0.5">
                            Fokus berikutnya: {entry.highlightNext}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onTogglePinNote(entry.id)}
                          aria-label={entry.pinned ? `Lepas sematan "${entry.title}"` : `Sematkan "${entry.title}"`}
                          className={`p-2 rounded-lg cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center ${
                            entry.pinned ? "bg-[#C4AC82] text-[#241F19]" : "text-[#786D5C] hover:text-[#241F19]"
                          }`}
                        >
                          <Pin className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteNote(entry.id)}
                          aria-label={`Hapus catatan "${entry.title}"`}
                          className="p-2 rounded-lg text-[#786D5C] hover:text-[#A61B44] cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {unexpectedHighlights.length > 0 && (
              <div className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-5 space-y-3">
                <h3 className="text-[18px] sm:text-sm font-bold text-[#241F19] flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-[#FE5E89]" aria-hidden="true" />
                  <span>Sorotan Hal Tak Terduga dari C·naiang Harian</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {unexpectedHighlights.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-bold">
                        <span className="text-[#A61B44]">{formatPeriodLabel("daily", item.dateIso)}</span>
                        {item.areaKey && item.areaKey !== "ALL" && (
                          <span className="text-[#241F19]">{item.areaKey}</span>
                        )}
                      </div>
                      <p className="text-base sm:text-xs font-semibold text-[#241F19] truncate">{item.title}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
