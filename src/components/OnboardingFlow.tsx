import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Check,
  ChevronDown,
  Compass,
  Copy,
  Flame,
  IdCard,
  KeyRound,
  Lock,
  Mail,
  Orbit,
  RotateCcw,
  ShieldCheck,
  SquarePen,
} from "lucide-react";
import { LIFE_AREAS, LIFE_AREA_ORDER } from "../lib/lifeAreas";
import { isValidArcPin, isValidRecoveryEmail, sanitizePinDigits } from "../lib/arcSecurity";
import { DescriptionDropdown } from "./DescriptionDropdown";
import { LifeAreaSymbol } from "./LifeAreaSymbol";
import { ContinuousLineArtIcon } from "./ContinuousLineArtIcon";
import { NaeviccWordmark } from "./NaeviccWordmark";
import { ThumbSlider } from "./ThumbSlider";
import type {
  AgeCategory,
  AppStep,
  LifeAreaKey,
  OnboardingStage,
  PotentialKeyProfile,
} from "../lib/types";

interface OnboardingFlowProps {
  stage: Exclude<OnboardingStage, "app">;
  profile: PotentialKeyProfile;
  onAdvanceStage: (next: OnboardingStage) => void;
  onEnterWorkspace: (targetStep?: AppStep) => void;
  onUpdateName: (name: string) => void;
  onUpdateAgeCategory: (category: AgeCategory, lansiaApproved?: boolean) => void;
  onChangeBaseScore: (area: LifeAreaKey, value: number) => void;
  onLookupArcLoginStatus: (code: string) => Promise<{
    found: boolean;
    hasPin: boolean;
    hasRecoveryEmail: boolean;
    recoveryEmailMask: string;
    normalizedCode: string;
    error?: string;
  }>;
  onRedeemArcTicket: (
    code: string,
    pin?: string
  ) => Promise<{
    ok: boolean;
    requiresPin?: boolean;
    hasRecoveryEmail?: boolean;
    recoveryEmailMask?: string;
    error?: string;
  }>;
  onRecoverArcPinWithEmail: (
    code: string,
    email: string,
    newPin?: string
  ) => Promise<{
    ok: boolean;
    verified?: boolean;
    resetDone?: boolean;
    recoveryEmailMask?: string;
    error?: string;
  }>;
  onSetupArcPin: (payload: {
    newPin: string;
    currentPin?: string;
    verifiedEmail?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onUpdateRecoveryEmail: (email: string) => Promise<{ ok: boolean; error?: string }>;
  onRequestReset: () => void;
}

const AGE_CATEGORIES: Array<{
  id: AgeCategory;
  label: string;
  hint: string;
}> = [
  { id: "kids", label: "Kids", hint: "Anak-anak" },
  { id: "teen", label: "Teen", hint: "Remaja" },
  { id: "young", label: "Young", hint: "Masih Muda" },
  { id: "adult", label: "Adult", hint: "Dewasa" },
  { id: "lansia", label: "Lansia", hint: "Senior" },
];

function getTimeAwareGreetings(): string[] {
  const hour = new Date().getHours();
  if (hour >= 4 && hour < 12) {
    return ["Good morning.", "Halo.", "Hai.", "Selamat pagi."];
  }
  if (hour >= 12 && hour < 17) {
    return ["Good afternoon.", "Halo.", "Hai.", "Selamat siang."];
  }
  if (hour >= 17 && hour < 21) {
    return ["Good evening.", "Halo.", "Hai.", "Selamat sore."];
  }
  return ["Good night.", "Halo.", "Hai.", "Selamat malam."];
}

const INTRO_JOURNEY_CARDS: Array<{
  id: string;
  title: string;
  desc: string;
  accentHex: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: "navax",
    title: "Navax",
    desc: "Peta terpadu untuk melihat kondisi seluruh bagian hidupmu dalam satu tampilan.",
    accentHex: "#C4AC82",
    icon: Compass,
  },
  {
    id: "keycard",
    title: "Arccard",
    desc: "Kartu identitas energimu berisi poin akhir, ringkasan C·naiang, dan kode unik untuk terhubung.",
    accentHex: "#C4AC82",
    icon: IdCard,
  },
  {
    id: "expert",
    title: "Exp.",
    desc: "Kalibrasi dengan angka nyata seperti jam tidur, langkah kaki, nutrisi, dan kondisi ruang.",
    accentHex: "#6992C1",
    icon: Activity,
  },
  {
    id: "move",
    title: "Vec-Hold",
    desc: "Saring interupsi dan atur langkah nyata tanpa melewati batas ruang kapasitasmu.",
    accentHex: "#FE5E89",
    icon: Flame,
  },
  {
    id: "sync",
    title: "Co÷sync",
    desc: "Simulasi interaksi dan relationship ripples bersama pasangan, teman, atau rekan secara terukur.",
    accentHex: "#6992C1",
    icon: Orbit,
  },
  {
    id: "arclog",
    title: "C·naiang",
    desc: "Catatan cepat harian, audit mingguan, dan geometri progres bulanan yang menggerakkan Navax & Arccard.",
    accentHex: "#7D753D",
    icon: SquarePen,
  },
];

const BidirectionalArrowSvg: React.FC<{
  direction: "horizontal" | "vertical" | "cross";
  sizeClass?: string;
}> = ({ direction, sizeClass = "w-10 h-10" }) => {
  const uid = React.useId().replace(/:/g, "");
  if (direction === "cross") {
    return (
      <svg
        viewBox="0 0 40 40"
        aria-hidden="true"
        className={`${sizeClass} pointer-events-none select-none`}
      >
        <defs>
          <marker id={`cs-${uid}`} markerWidth="4.5" markerHeight="4.5" refX="1.2" refY="2.25" orient="auto">
            <path
              d="M3.8,0.8 L1.1,2.25 L3.8,3.7"
              fill="none"
              stroke="#6992C1"
              strokeWidth="1.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </marker>
          <marker id={`ce-${uid}`} markerWidth="4.5" markerHeight="4.5" refX="3.3" refY="2.25" orient="auto">
            <path
              d="M0.7,0.8 L3.4,2.25 L0.7,3.7"
              fill="none"
              stroke="#6992C1"
              strokeWidth="1.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </marker>
        </defs>
        <line
          x1="8"
          y1="8"
          x2="32"
          y2="32"
          stroke="#6992C1"
          strokeOpacity="0.65"
          strokeWidth="1.15"
          strokeDasharray="2.5 3"
          markerStart={`url(#cs-${uid})`}
          markerEnd={`url(#ce-${uid})`}
        />
        <line
          x1="32"
          y1="8"
          x2="8"
          y2="32"
          stroke="#6992C1"
          strokeOpacity="0.65"
          strokeWidth="1.15"
          strokeDasharray="2.5 3"
          markerStart={`url(#cs-${uid})`}
          markerEnd={`url(#ce-${uid})`}
        />
      </svg>
    );
  }

  const isHorizontal = direction === "horizontal";
  return (
    <svg
      viewBox="0 0 40 40"
      aria-hidden="true"
      className={`${sizeClass} pointer-events-none select-none`}
    >
      <defs>
        <marker id={`as-${uid}`} markerWidth="4.5" markerHeight="4.5" refX="1.2" refY="2.25" orient="auto">
          <path
            d="M3.8,0.75 L1,2.25 L3.8,3.75"
            fill="none"
            stroke="#FE5E89"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </marker>
        <marker id={`ae-${uid}`} markerWidth="4.5" markerHeight="4.5" refX="3.3" refY="2.25" orient="auto">
          <path
            d="M0.7,0.75 L3.5,2.25 L0.7,3.75"
            fill="none"
            stroke="#FE5E89"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </marker>
      </defs>
      <line
        x1={isHorizontal ? 7 : 20}
        y1={isHorizontal ? 20 : 7}
        x2={isHorizontal ? 33 : 20}
        y2={isHorizontal ? 20 : 33}
        stroke="#C4AC82"
        strokeWidth="1.35"
        strokeLinecap="round"
        markerStart={`url(#as-${uid})`}
        markerEnd={`url(#ae-${uid})`}
      />
    </svg>
  );
};

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  stage,
  profile,
  onAdvanceStage,
  onEnterWorkspace,
  onUpdateName,
  onUpdateAgeCategory,
  onChangeBaseScore,
  onLookupArcLoginStatus,
  onRedeemArcTicket,
  onRecoverArcPinWithEmail,
  onSetupArcPin,
  onUpdateRecoveryEmail,
  onRequestReset,
}) => {
  const [nameError, setNameError] = useState<string | null>(null);
  const [ageError, setAgeError] = useState<string | null>(null);
  const [greetingIndex, setGreetingIndex] = useState(0);
  const [showContinueBtn, setShowContinueBtn] = useState(false);
  const [activeIntroCard, setActiveIntroCard] = useState<string>("navax");
  const [expandedIntroCards, setExpandedIntroCards] = useState<Record<string, boolean>>({});
  const [introAutoRotate, setIntroAutoRotate] = useState<boolean>(true);

  // Lansia flow state
  const [lansiaReady, setLansiaReady] = useState<boolean>(false);
  const [needsKinApproval, setNeedsKinApproval] = useState<"yes" | "no" | null>(null);
  const [kinApprovedChecked, setKinApprovedChecked] = useState<boolean>(
    Boolean(profile.lansiaApproved)
  );

  // ARC Ticket + 6-Digit PIN + Email Recovery login state
  const [ticketInput, setTicketInput] = useState("");
  const [ticketError, setTicketError] = useState<string | null>(null);
  const [focusArcRequested, setFocusArcRequested] = useState(false);
  const [arcAuthMode, setArcAuthMode] = useState<"code" | "pin" | "recover">("code");
  const [pendingArcCode, setPendingArcCode] = useState("");
  const [arcPinInput, setArcPinInput] = useState("");
  const [arcAuthBusy, setArcAuthBusy] = useState(false);
  const [recoveryMeta, setRecoveryMeta] = useState<{
    hasEmail: boolean;
    mask: string;
  }>({ hasEmail: false, mask: "" });
  const [recoveryEmailInput, setRecoveryEmailInput] = useState("");
  const [recoveryVerified, setRecoveryVerified] = useState(false);
  const [recoveryNewPin, setRecoveryNewPin] = useState("");
  const [recoveryConfirmPin, setRecoveryConfirmPin] = useState("");

  // Post-Kode-ARC PIN setup during onboarding (baseScores stage)
  const [onboardingPin, setOnboardingPin] = useState("");
  const [onboardingPinConfirm, setOnboardingPinConfirm] = useState("");
  const [onboardingEmail, setOnboardingEmail] = useState(profile.recoveryEmail ?? "");
  const [onboardingPinStatus, setOnboardingPinStatus] = useState<string | null>(null);
  const [onboardingPinError, setOnboardingPinError] = useState<string | null>(null);
  const [onboardingCodeCopied, setOnboardingCodeCopied] = useState(false);

  const greetings = useMemo(() => getTimeAwareGreetings(), []);

  const hasExistingProfile = Boolean(profile.name.trim());
  const hasExistingKeyCard = Boolean(
    profile.name.trim() &&
      (profile.cardCreated || profile.avatarDataUrl || profile.aiCardDataUrl)
  );

  // Compute strict Lanjut readiness gate so Kids & incomplete Lansia never enable Lanjut
  const isNameContinueDisabled =
    !profile.name.trim() ||
    !profile.ageCategory ||
    profile.ageCategory === "kids" ||
    (profile.ageCategory === "lansia" &&
      (!lansiaReady ||
        needsKinApproval === null ||
        (needsKinApproval === "yes" && !kinApprovedChecked)));

  const [cyclingAreaIdx, setCyclingAreaIdx] = useState(0);

  // Rotate greetings smoothly and reveal "Lanjut" after gentle opening pause
  useEffect(() => {
    if (stage !== "greeting") return;
    setGreetingIndex(0);
    setShowContinueBtn(false);

    const btnTimer = window.setTimeout(() => {
      setShowContinueBtn(true);
    }, 1700);

    const rotateTimer = window.setInterval(() => {
      setGreetingIndex((idx) => (idx + 1) % greetings.length);
    }, 2400);

    const lineArtTimer = window.setInterval(() => {
      setCyclingAreaIdx((prev) => (prev + 1) % LIFE_AREA_ORDER.length);
    }, 6800);

    return () => {
      window.clearTimeout(btnTimer);
      window.clearInterval(rotateTimer);
      window.clearInterval(lineArtTimer);
    };
  }, [stage, greetings.length]);

  useEffect(() => {
    if (stage !== "intro" || !introAutoRotate) return;
    const order = INTRO_JOURNEY_CARDS.map((c) => c.id);
    const timer = window.setInterval(() => {
      setActiveIntroCard((prev) => {
        const idx = order.indexOf(prev);
        return order[(idx + 1) % order.length];
      });
    }, 4200);
    return () => window.clearInterval(timer);
  }, [stage, introAutoRotate]);

  useEffect(() => {
    if (stage === "name" && focusArcRequested) {
      const el = document.getElementById("arc-ticket-input");
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.focus();
      setFocusArcRequested(false);
    }
  }, [stage, focusArcRequested]);

  const handleSelectAge = (category: AgeCategory) => {
    setAgeError(null);
    if (category === "kids") {
      window.location.href = "https://www.youtube.com/@NussaOfficialSeries";
      return;
    }
    onUpdateAgeCategory(category, category === "lansia" ? kinApprovedChecked : false);
    if (category !== "lansia") {
      setLansiaReady(false);
      setNeedsKinApproval(null);
      setKinApprovedChecked(false);
    }
  };

  const handleNameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile.name.trim()) {
      setNameError("Tulis namamu dulu.");
      return;
    }
    if (!profile.ageCategory) {
      setAgeError("Pilih kategori usiamu terlebih dahulu.");
      return;
    }
    if (profile.ageCategory === "kids") {
      window.location.href = "https://www.youtube.com/@NussaOfficialSeries";
      return;
    }
    if (profile.ageCategory === "lansia") {
      if (!lansiaReady) {
        setAgeError("Konfirmasi kesiapan terlebih dahulu.");
        return;
      }
      if (needsKinApproval === null) {
        setAgeError("Pilih Yes atau No untuk pertanyaan persetujuan orang terdekat.");
        return;
      }
      if (needsKinApproval === "yes" && !kinApprovedChecked) {
        setAgeError("Centang persetujuan kerabat terdekat sebelum melanjutkan.");
        return;
      }
      onUpdateAgeCategory("lansia", true);
    }

    setNameError(null);
    setAgeError(null);
    onAdvanceStage("intro");
  };

  const resetArcLoginFlow = () => {
    setArcAuthMode("code");
    setPendingArcCode("");
    setArcPinInput("");
    setTicketError(null);
    setRecoveryEmailInput("");
    setRecoveryVerified(false);
    setRecoveryNewPin("");
    setRecoveryConfirmPin("");
  };

  const handleTicketSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (arcAuthBusy) return;
    setTicketError(null);

    if (arcAuthMode === "code") {
      setArcAuthBusy(true);
      try {
        const check = await onLookupArcLoginStatus(ticketInput);
        if (!check.found) {
          setTicketError(check.error || "Kode ARC tidak valid.");
          return;
        }
        if (check.hasPin) {
          setPendingArcCode(check.normalizedCode);
          setRecoveryMeta({
            hasEmail: check.hasRecoveryEmail,
            mask: check.recoveryEmailMask,
          });
          setArcPinInput("");
          setArcAuthMode("pin");
          return;
        }
        const res = await onRedeemArcTicket(check.normalizedCode);
        if (!res.ok) {
          if (res.requiresPin) {
            setPendingArcCode(check.normalizedCode);
            setRecoveryMeta({
              hasEmail: Boolean(res.hasRecoveryEmail),
              mask: res.recoveryEmailMask || "",
            });
            setArcAuthMode("pin");
            return;
          }
          setTicketError(res.error || "Kode ARC tidak valid.");
          return;
        }
        setTicketInput("");
        resetArcLoginFlow();
      } finally {
        setArcAuthBusy(false);
      }
      return;
    }

    if (arcAuthMode === "pin") {
      if (!isValidArcPin(arcPinInput)) {
        setTicketError("Masukkan tepat 6 angka PIN.");
        return;
      }
      setArcAuthBusy(true);
      try {
        const res = await onRedeemArcTicket(pendingArcCode || ticketInput, arcPinInput);
        if (!res.ok) {
          setTicketError(res.error || "PIN 6 angka salah.");
          return;
        }
        setTicketInput("");
        resetArcLoginFlow();
      } finally {
        setArcAuthBusy(false);
      }
      return;
    }

    // arcAuthMode === "recover"
    if (!recoveryVerified) {
      if (!isValidRecoveryEmail(recoveryEmailInput)) {
        setTicketError("Masukkan email pemulihan yang valid.");
        return;
      }
      setArcAuthBusy(true);
      try {
        const res = await onRecoverArcPinWithEmail(pendingArcCode || ticketInput, recoveryEmailInput);
        if (!res.ok || !res.verified) {
          setTicketError(res.error || "Email pemulihan tidak cocok.");
          return;
        }
        setRecoveryVerified(true);
      } finally {
        setArcAuthBusy(false);
      }
      return;
    }

    if (!isValidArcPin(recoveryNewPin)) {
      setTicketError("PIN baru harus terdiri dari 6 angka.");
      return;
    }
    if (recoveryNewPin !== recoveryConfirmPin) {
      setTicketError("Konfirmasi PIN baru tidak sama.");
      return;
    }
    setArcAuthBusy(true);
    try {
      const res = await onRecoverArcPinWithEmail(
        pendingArcCode || ticketInput,
        recoveryEmailInput,
        recoveryNewPin
      );
      if (!res.ok) {
        setTicketError(res.error || "Gagal memperbarui PIN.");
        return;
      }
      setTicketInput("");
      resetArcLoginFlow();
    } finally {
      setArcAuthBusy(false);
    }
  };

  const handleSaveOnboardingPin = async (): Promise<boolean> => {
    setOnboardingPinError(null);
    setOnboardingPinStatus(null);
    if (!isValidArcPin(onboardingPin)) {
      setOnboardingPinError("PIN harus terdiri dari tepat 6 angka.");
      return false;
    }
    if (onboardingPin !== onboardingPinConfirm) {
      setOnboardingPinError("Konfirmasi PIN tidak sama.");
      return false;
    }
    if (onboardingEmail.trim() && !isValidRecoveryEmail(onboardingEmail)) {
      setOnboardingPinError("Format email pemulihan tidak valid.");
      return false;
    }
    const pinRes = await onSetupArcPin({ newPin: onboardingPin });
    if (!pinRes.ok) {
      setOnboardingPinError(pinRes.error || "Gagal menyimpan PIN.");
      return false;
    }
    if (onboardingEmail.trim()) {
      const mailRes = await onUpdateRecoveryEmail(onboardingEmail);
      if (!mailRes.ok) {
        setOnboardingPinError(mailRes.error || "PIN aktif, namun email pemulihan gagal disimpan.");
        return false;
      }
    }
    setOnboardingPinStatus("PIN 6 angka aktif untuk Kode ARC ini.");
    setOnboardingPin("");
    setOnboardingPinConfirm("");
    return true;
  };

  const handleCopyOnboardingCode = async () => {
    try {
      await navigator.clipboard.writeText(profile.syncCode);
    } catch {
      // Ignore clipboard error
    }
    setOnboardingCodeCopied(true);
    window.setTimeout(() => setOnboardingCodeCopied(false), 2000);
  };

  const isDarkGreeting = stage === "greeting";

  return (
    <div
      data-testid="onboarding-shell"
      className={`min-h-screen flex flex-col px-4 py-6 sm:py-8 transition-colors duration-500 ${
        isDarkGreeting
          ? "bg-[#12100E] text-[#FCF8F2]"
          : "bg-[#FCF8F2] text-[#241F19]"
      }`}
    >
      <div className="max-w-4xl w-full mx-auto flex-1 flex flex-col justify-center">
        {/* 1. Sapaan Awal */}
        {stage === "greeting" && (
          <div className="text-center space-y-8 py-10 min-h-[240px] flex flex-col items-center justify-center">
            <div
              className="flex items-center justify-center select-none py-1"
              data-testid="navax-line-art-greeting"
            >
              <ContinuousLineArtIcon
                areaKey={LIFE_AREA_ORDER[cyclingAreaIdx]}
                className="w-20 h-20 sm:w-24 sm:h-24 text-[#F5E6B8]"
                strokeWidth={2}
              />
            </div>

            <div className="w-full min-h-[5rem] px-8 flex items-center justify-center overflow-visible">
              <AnimatePresence mode="wait">
                <motion.h1
                  key={greetings[greetingIndex]}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.75, ease: "easeInOut" }}
                  className="font-display text-4xl sm:text-6xl text-[#FCF8F2] tracking-tight"
                  data-testid="greeting-headline"
                >
                  {greetings[greetingIndex]}
                </motion.h1>
              </AnimatePresence>
            </div>

            <div className="min-h-[64px] flex flex-col items-center justify-start pt-2">
              {showContinueBtn && (
                <motion.button
                  type="button"
                  data-start="true"
                  data-testid="greeting-continue-btn"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.6, ease: "easeInOut" }}
                  onClick={() => onAdvanceStage(hasExistingProfile ? "intro" : "name")}
                  className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-[#FCF8F2] hover:bg-[#F4EBDD] text-[#12100E] border border-[#C4AC82]/40 text-[18px] sm:text-sm font-semibold transition-colors min-h-[50px] sm:min-h-[48px] cursor-pointer shadow-sm"
                >
                  <span>Next</span>
                  <ArrowRight className="w-4 h-4 text-[#FE5E89]" aria-hidden="true" />
                </motion.button>
              )}
            </div>
          </div>
        )}

        {/* 2. Isi Nama & Kategori Usia + Section Terpisah Masuk Menggunakan Kode ARC */}
        {stage === "name" && (
          <div className="max-w-lg mx-auto w-full space-y-6">
            <motion.form
              key="name"
              onSubmit={handleNameSubmit}
              initial={{ opacity: 0, x: -24 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-6 sm:p-8 shadow-sm space-y-5"
            >
              <div>
                <h2 className="font-display text-2xl sm:text-3xl text-[#241F19]">
                  Siapa namamu?
                </h2>
              </div>

              <div>
                <label htmlFor="onboarding-name" className="sr-only">
                  Nama Panggilan
                </label>
                <input
                  id="onboarding-name"
                  data-testid="onboarding-name-input"
                  type="text"
                  autoFocus
                  value={profile.name}
                  onChange={(e) => {
                    onUpdateName(e.target.value);
                    if (nameError) setNameError(null);
                  }}
                  placeholder="Tulis nama panggilanmu..."
                  className="w-full px-4 py-3 rounded-xl border border-[#E6DAC8] bg-[#FCF8F2]/60 text-base text-[#241F19] placeholder:text-[#786D5C] focus:outline-none focus:ring-2 focus:ring-[#C4AC82]/45 min-h-[48px]"
                />
                {nameError && (
                  <p role="alert" className="text-xs text-[#A61B44] mt-1.5 font-medium">
                    {nameError}
                  </p>
                )}
              </div>

              {/* Pilihan Kategori Usia setelah mengisi nama */}
              {profile.name.trim().length > 0 && (
                <div className="space-y-3 pt-2 border-t border-[#E6DAC8]" data-testid="age-category-section">
                  <p className="text-xs font-semibold text-[#5C5243]">
                    Pilih kategori usiamu:
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {AGE_CATEGORIES.map((cat) => {
                      const selected = profile.ageCategory === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          data-testid={`age-cat-${cat.id}`}
                          onClick={() => handleSelectAge(cat.id)}
                          className={`p-2.5 rounded-xl border text-center transition-colors cursor-pointer ${
                            selected
                              ? "bg-[#241F19] text-[#FCF8F2] border-[#241F19]"
                              : "bg-[#FCF8F2]/70 text-[#241F19] border-[#E6DAC8] hover:bg-[#F4EBDD]"
                          }`}
                        >
                          <span className="block text-base sm:text-xs font-bold">{cat.label}</span>
                          <span
                            className={`block text-xs sm:text-[10px] mt-0.5 ${
                              selected ? "text-[#FE5E89]" : "text-[#5C5243]"
                            }`}
                          >
                            {cat.hint}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Alur Khusus Lansia */}
                  {profile.ageCategory === "lansia" && (
                    <div
                      data-testid="lansia-readiness-box"
                      className="p-4 rounded-xl bg-[#FCF8F2]/75 border border-[#E6DAC8] space-y-3"
                    >
                      <div className="space-y-2">
                        <p className="text-sm font-semibold text-[#241F19]">
                          Ibu / Bapak / Om / Tante / Kakek / Nenek siap?
                        </p>
                        <button
                          type="button"
                          data-testid="lansia-ready-btn"
                          onClick={() => {
                            setLansiaReady(true);
                            setAgeError(null);
                          }}
                          className={`px-4 py-2 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                            lansiaReady
                              ? "bg-[#C4AC82] text-[#241F19] border-[#C4AC82]"
                              : "bg-[#FFFFFF] text-[#241F19] border-[#E6DAC8] hover:bg-[#F4EBDD]"
                          }`}
                        >
                          {lansiaReady ? "✓ Ya, Sudah Siap" : "Ya, Siap"}
                        </button>
                      </div>

                      {lansiaReady && (
                        <div className="space-y-2.5 pt-2 border-t border-[#E6DAC8]">
                          <p className="text-xs font-semibold text-[#241F19]">
                            Apakah perlu persetujuan orang terdekat terlebih dahulu sebelum kita lanjut?
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              data-testid="lansia-approval-yes"
                              onClick={() => {
                                setNeedsKinApproval("yes");
                                setAgeError(null);
                              }}
                              className={`px-4 py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                                needsKinApproval === "yes"
                                  ? "bg-[#241F19] text-[#FCF8F2] border-[#241F19]"
                                  : "bg-[#FFFFFF] text-[#241F19] border-[#E6DAC8]"
                              }`}
                            >
                              Yes
                            </button>
                            <button
                              type="button"
                              data-testid="lansia-approval-no"
                              onClick={() => {
                                setNeedsKinApproval("no");
                                setKinApprovedChecked(true);
                                setAgeError(null);
                              }}
                              className={`px-4 py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                                needsKinApproval === "no"
                                  ? "bg-[#241F19] text-[#FCF8F2] border-[#241F19]"
                                  : "bg-[#FFFFFF] text-[#241F19] border-[#E6DAC8]"
                              }`}
                            >
                              No
                            </button>
                          </div>

                          {needsKinApproval === "yes" && (
                            <div className="p-3 rounded-lg bg-[#FFFFFF] border border-[#6992C1]/50 space-y-2">
                              <p className="text-xs text-[#2F5480] font-medium">
                                Coba tunjukkan ke kerabat terdekat yang lebih muda terlebih dahulu.
                              </p>
                              <label className="flex items-center gap-2 text-xs text-[#241F19] cursor-pointer">
                                <input
                                  type="checkbox"
                                  data-testid="lansia-kin-checkbox"
                                  checked={kinApprovedChecked}
                                  onChange={(e) => {
                                    setKinApprovedChecked(e.target.checked);
                                    if (e.target.checked) setAgeError(null);
                                  }}
                                  className="w-4 h-4 accent-[#C4AC82] rounded"
                                />
                                <span>Sudah disetujui oleh kerabat terdekat</span>
                              </label>
                            </div>
                          )}

                          {needsKinApproval === "no" && (
                            <p className="text-xs font-semibold text-[#7A633A]">
                              Oke, silakan klik Next di bawah.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {ageError && (
                    <p role="alert" className="text-xs text-[#A61B44] font-medium">
                      {ageError}
                    </p>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onAdvanceStage("greeting")}
                  className="px-4 py-2.5 text-sm text-[#5C5243] hover:text-[#241F19] min-h-[44px] cursor-pointer"
                >
                  Kembali
                </button>
                <button
                  type="submit"
                  data-testid="name-continue-btn"
                  disabled={isNameContinueDisabled}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#241F19] hover:bg-[#3A3229] disabled:opacity-45 disabled:cursor-not-allowed text-[#FCF8F2] text-[18px] sm:text-sm font-semibold min-h-[48px] sm:min-h-[44px] cursor-pointer"
                >
                  <span>Next</span>
                  <ArrowRight className="w-4 h-4 text-[#FE5E89]" aria-hidden="true" />
                </button>
              </div>
            </motion.form>

            {/* Section Terpisah: Masuk Menggunakan Kode ARC (+ Verifikasi PIN 6 Angka & Lupa PIN Email) */}
            <form
              onSubmit={handleTicketSubmit}
              data-testid="arc-ticket-form"
              className="p-5 sm:p-6 rounded-2xl bg-[#1C1915] text-[#FCF8F2] border border-[#C4AC82]/60 shadow-sm space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={
                    arcAuthMode === "code"
                      ? "arc-ticket-input"
                      : arcAuthMode === "pin"
                        ? "arc-pin-login-input"
                        : "arc-recovery-email-input"
                  }
                  className="inline-flex items-center gap-2 text-base sm:text-sm font-semibold text-[#FE5E89]"
                >
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {arcAuthMode === "code"
                      ? "Kode ARC"
                      : arcAuthMode === "pin"
                        ? "Verifikasi PIN ARC"
                        : "Lupa PIN · Email Pemulihan"}
                  </span>
                </label>
                <span className="text-xs sm:text-[10px] text-[#E6DAC8] font-mono">
                  {arcAuthMode === "code" ? "ARC-NAMA-KODE" : pendingArcCode}
                </span>
              </div>

              {arcAuthMode === "code" && (
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="arc-ticket-input"
                    data-testid="arc-ticket-input"
                    type="text"
                    value={ticketInput}
                    onChange={(e) => {
                      setTicketInput(e.target.value);
                      if (ticketError) setTicketError(null);
                    }}
                    placeholder="Contoh: ARC-RAKA-7K9M2"
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#C4AC82]/55 bg-[#12100E] text-base sm:text-sm text-[#FCF8F2] placeholder:text-[#786D5C] focus:outline-none focus:ring-2 focus:ring-[#6992C1]/60 min-h-[46px] sm:min-h-[42px]"
                  />
                  <button
                    type="submit"
                    data-testid="arc-ticket-submit"
                    disabled={arcAuthBusy}
                    className="px-4 py-2.5 rounded-xl bg-[#C4AC82] hover:bg-[#AD9468] disabled:opacity-60 text-[#241F19] text-base sm:text-xs font-bold min-h-[46px] sm:min-h-[42px] cursor-pointer whitespace-nowrap"
                  >
                    {arcAuthBusy ? "Memeriksa..." : "Masuk"}
                  </button>
                </div>
              )}

              {arcAuthMode === "pin" && (
                <div data-testid="arc-pin-step" className="space-y-3">
                  <p className="text-xs text-[#E6DAC8]">
                    Masukkan PIN 6 angka untuk membuka Kode ARC <strong className="text-[#F5E6B8] font-mono">{pendingArcCode}</strong>.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      id="arc-pin-login-input"
                      data-testid="arc-pin-login-input"
                      type="password"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={6}
                      autoFocus
                      value={arcPinInput}
                      onChange={(e) => {
                        setArcPinInput(sanitizePinDigits(e.target.value));
                        if (ticketError) setTicketError(null);
                      }}
                      placeholder="6 angka PIN"
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#C4AC82]/55 bg-[#12100E] text-base sm:text-sm text-[#FCF8F2] font-mono tracking-[0.35em] placeholder:tracking-normal placeholder:font-sans placeholder:text-[#786D5C] focus:outline-none focus:ring-2 focus:ring-[#C4AC82]/60 min-h-[46px] sm:min-h-[42px]"
                    />
                    <button
                      type="submit"
                      data-testid="arc-pin-login-submit"
                      disabled={arcAuthBusy}
                      className="px-4 py-2.5 rounded-xl bg-[#C4AC82] hover:bg-[#AD9468] disabled:opacity-60 text-[#241F19] text-base sm:text-xs font-bold min-h-[46px] sm:min-h-[42px] cursor-pointer whitespace-nowrap"
                    >
                      {arcAuthBusy ? "Memeriksa..." : "Buka Kunci"}
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      data-testid="arc-back-to-code-btn"
                      onClick={resetArcLoginFlow}
                      className="text-[#E6DAC8] hover:text-[#FCF8F2] cursor-pointer"
                    >
                      ← Ganti Kode ARC
                    </button>
                    <button
                      type="button"
                      data-testid="arc-forgot-pin-btn"
                      onClick={() => {
                        setTicketError(null);
                        setRecoveryVerified(false);
                        setRecoveryEmailInput("");
                        setRecoveryNewPin("");
                        setRecoveryConfirmPin("");
                        setArcAuthMode("recover");
                      }}
                      className="font-semibold text-[#C4AC82] hover:text-[#F5E6B8] hover:underline cursor-pointer"
                    >
                      Lupa PIN?
                    </button>
                  </div>
                </div>
              )}

              {arcAuthMode === "recover" && (
                <div data-testid="arc-forgot-pin-step" className="space-y-3">
                  {!recoveryMeta.hasEmail ? (
                    <div className="p-3 rounded-xl bg-[#12100E] border border-[#5C5243]/60 text-xs text-[#E6DAC8] space-y-2">
                      <p>
                        Kode ARC ini belum memiliki email pemulihan terdaftar. Email pemulihan dapat diatur di halaman Arccard setelah masuk.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setTicketError(null);
                          setArcAuthMode("pin");
                        }}
                        className="font-semibold text-[#C4AC82] hover:underline cursor-pointer"
                      >
                        ← Kembali ke PIN
                      </button>
                    </div>
                  ) : !recoveryVerified ? (
                    <>
                      <p className="text-xs text-[#E6DAC8]">
                        Masukkan email pemulihan yang terdaftar
                        {recoveryMeta.mask ? (
                          <>
                            {" "}(<span className="font-mono text-[#F5E6B8]">{recoveryMeta.mask}</span>)
                          </>
                        ) : null}
                        {" "}untuk membuat PIN baru.
                      </p>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          id="arc-recovery-email-input"
                          data-testid="arc-recovery-email-input"
                          type="email"
                          autoFocus
                          value={recoveryEmailInput}
                          onChange={(e) => {
                            setRecoveryEmailInput(e.target.value);
                            if (ticketError) setTicketError(null);
                          }}
                          placeholder="email@contoh.com"
                          className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#C4AC82]/55 bg-[#12100E] text-base sm:text-sm text-[#FCF8F2] placeholder:text-[#786D5C] focus:outline-none focus:ring-2 focus:ring-[#6992C1]/60 min-h-[46px] sm:min-h-[42px]"
                        />
                        <button
                          type="submit"
                          data-testid="arc-recovery-verify-btn"
                          disabled={arcAuthBusy}
                          className="px-4 py-2.5 rounded-xl bg-[#6992C1] hover:bg-[#577fa8] disabled:opacity-60 text-[#12100E] text-base sm:text-xs font-bold min-h-[46px] sm:min-h-[42px] cursor-pointer whitespace-nowrap"
                        >
                          {arcAuthBusy ? "Memeriksa..." : "Verifikasi Email"}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setTicketError(null);
                          setArcAuthMode("pin");
                        }}
                        className="text-xs text-[#E6DAC8] hover:text-[#FCF8F2] cursor-pointer"
                      >
                        ← Kembali ke PIN
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4ECDC4]">
                        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                        <span>Email terverifikasi! Buat PIN 6 angka baru.</span>
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          id="arc-recovery-new-pin-input"
                          data-testid="arc-recovery-new-pin-input"
                          type="password"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={6}
                          autoFocus
                          value={recoveryNewPin}
                          onChange={(e) => {
                            setRecoveryNewPin(sanitizePinDigits(e.target.value));
                            if (ticketError) setTicketError(null);
                          }}
                          placeholder="PIN baru (6 angka)"
                          className="px-3.5 py-2.5 rounded-xl border border-[#C4AC82]/55 bg-[#12100E] text-base sm:text-sm text-[#FCF8F2] font-mono tracking-[0.25em] placeholder:tracking-normal placeholder:font-sans placeholder:text-[#786D5C] focus:outline-none focus:ring-2 focus:ring-[#C4AC82]/60 min-h-[46px] sm:min-h-[42px]"
                        />
                        <input
                          id="arc-recovery-confirm-pin-input"
                          data-testid="arc-recovery-confirm-pin-input"
                          type="password"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={6}
                          value={recoveryConfirmPin}
                          onChange={(e) => {
                            setRecoveryConfirmPin(sanitizePinDigits(e.target.value));
                            if (ticketError) setTicketError(null);
                          }}
                          placeholder="Konfirmasi PIN"
                          className="px-3.5 py-2.5 rounded-xl border border-[#C4AC82]/55 bg-[#12100E] text-base sm:text-sm text-[#FCF8F2] font-mono tracking-[0.25em] placeholder:tracking-normal placeholder:font-sans placeholder:text-[#786D5C] focus:outline-none focus:ring-2 focus:ring-[#C4AC82]/60 min-h-[46px] sm:min-h-[42px]"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setRecoveryVerified(false);
                            setTicketError(null);
                          }}
                          className="text-xs text-[#E6DAC8] hover:text-[#FCF8F2] cursor-pointer"
                        >
                          ← Ganti Email
                        </button>
                        <button
                          type="submit"
                          data-testid="arc-recovery-submit-btn"
                          disabled={arcAuthBusy}
                          className="px-4 py-2.5 rounded-xl bg-[#C4AC82] hover:bg-[#AD9468] disabled:opacity-60 text-[#241F19] text-sm sm:text-xs font-bold min-h-[44px] sm:min-h-[40px] cursor-pointer"
                        >
                          {arcAuthBusy ? "Menyimpan..." : "Simpan PIN Baru & Masuk"}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {ticketError && (
                <p role="alert" data-testid="arc-auth-error" className="text-sm sm:text-xs text-[#FE5E89]">
                  {ticketError}
                </p>
              )}
            </form>
          </div>
        )}

        {/* 3. Deskripsi naevicc & Alur Interaktif Dua Arah */}
        {stage === "intro" && (
          <motion.div
            key="intro"
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-5 sm:p-8 shadow-sm space-y-6"
          >
            <div className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h1 className="font-display text-3xl sm:text-4xl text-[#241F19] tracking-tight">
                  <NaeviccWordmark animateV />
                </h1>
              </div>
              <p className="font-display text-xl sm:text-xl text-[#7A633A] leading-snug">
                Potential mapping untuk ritme energimu—temukan cara bergerak tanpa kehabisan napas.
              </p>
              <div className="p-2 sm:p-2.5 rounded-2xl bg-[#FEF3C7]/65 border border-[#D4AF37]/70 shadow-sm">
                <DescriptionDropdown
                  label="Tentang nævicc"
                  testId="intro-app-desc-dropdown"
                  tone="warm"
                >
                  <p>
                    Banyak orang lelah bukan karena kurang mampu, melainkan karena belum melihat bagaimana tiap poin hidupnya saling terhubung. <strong className="font-display text-[#241F19]"><NaeviccWordmark /></strong> hadir sebagai sistem potential mapping dan self-regulation berbasis Vectored Interrupt Controller, prinsip ketahanan, serta kesadaran self-awareness untuk menyaring tekanan, menguji keselarasan niat dengan kapasitas nyata, dan menjaga ruang tampung tanpa memaksa di luar batas.
                  </p>
                  <p>
                    Melalui peta Navax, identitas energi dalam Arccard, kalibrasi angka nyata di Expert &amp; Smart Sync, kendali langkah di Vec-Hold, simulasi interaksi maupun relationship ripples yang terukur dalam Co÷sync, hingga catatan ritme harian, mingguan, &amp; bulanan di C·naiang, setiap langkah dilatih tetap selaras dengan takaran nyata diri lewat alur interaktif dua arah di bawah ini.
                  </p>
                </DescriptionDropdown>
              </div>
            </div>

            {/* Interconnected 6-Node Bidirectional Flow (Click card to expand description) */}
            {(() => {
              const handleSelectStageNode = (id: string) => {
                setIntroAutoRotate(false);
                setActiveIntroCard(id);
                setExpandedIntroCards((prev) => ({ ...prev, [id]: !prev[id] }));
              };

              const cardById = Object.fromEntries(
                INTRO_JOURNEY_CARDS.map((card) => [card.id, card])
              ) as Record<string, (typeof INTRO_JOURNEY_CARDS)[number]>;

              const renderNodeCard = (id: string) => {
                const card = cardById[id];
                const Icon = card.icon;
                const isSelected = activeIntroCard === card.id;
                const isExpanded = Boolean(expandedIntroCards[card.id]);
                return (
                  <button
                    key={card.id}
                    type="button"
                    aria-expanded={isExpanded}
                    data-testid={`intro-flow-node-${card.id}`}
                    onClick={() => handleSelectStageNode(card.id)}
                    className={`w-full h-full p-3.5 sm:p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 shadow-2xs ${
                      isSelected
                        ? "bg-[#241F19] text-[#FCF8F2] border-[#241F19] ring-2 ring-[#C4AC82]"
                        : "bg-[#FCF8F2] text-[#241F19] border-[#E6DAC8] hover:bg-[#F4EBDD] hover:border-[#C4AC82]"
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: isSelected ? card.accentHex : "#FFFFFF",
                            color: isSelected
                              ? card.accentHex === "#7D753D" || card.accentHex === "#6992C1"
                                ? "#FFFFFF"
                                : "#241F19"
                              : card.accentHex === "#C4AC82"
                                ? "#7A633A"
                                : card.accentHex === "#7D753D"
                                  ? "#554F24"
                                  : card.accentHex,
                            border: isSelected ? "none" : "1px solid #E6DAC8",
                          }}
                        >
                          <Icon className="w-4 h-4" aria-hidden="true" />
                        </span>
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: card.accentHex }}
                          aria-hidden="true"
                        />
                      </div>
                      <p className="font-display text-[18px] sm:text-base font-bold tracking-tight leading-snug">
                        {card.title}
                      </p>
                      {isExpanded && (
                        <p
                          data-testid={`intro-flow-node-desc-${card.id}`}
                          className={`text-sm sm:text-xs leading-relaxed pt-0.5 ${
                            isSelected ? "text-[#F4EBDD]" : "text-[#5C5243]"
                          }`}
                        >
                          {card.desc}
                        </p>
                      )}
                    </div>
                    <div
                      className={`inline-flex items-center gap-1 text-xs sm:text-[11px] font-semibold pt-0.5 ${
                        isSelected ? "text-[#C4AC82]" : "text-[#7A633A]"
                      }`}
                    >
                      <span>{isExpanded ? "Tutup" : "Buka"}</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-200 ${
                          isExpanded ? "rotate-180" : ""
                        }`}
                        aria-hidden="true"
                      />
                    </div>
                  </button>
                );
              };

              return (
                <div className="space-y-4" data-testid="intro-flow-arrows-grid">
                  {/* Bidirectional Flow Strip (Two-Headed Arrows) */}
                  <div
                    data-testid="intro-flow-arrow-bar"
                    className="flex flex-wrap items-center justify-center gap-1 sm:gap-1.5 px-3 py-2 bg-[#FCF8F2] border border-[#E6DAC8] rounded-xl text-[11px] font-semibold text-[#7A633A]"
                  >
                    {INTRO_JOURNEY_CARDS.map((card, idx) => (
                      <span
                        key={card.id}
                        className="inline-flex items-center gap-1 sm:gap-1.5 whitespace-nowrap"
                      >
                        {idx > 0 && (
                          <ArrowLeftRight
                            className="w-3 h-3 text-[#C4AC82] shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => handleSelectStageNode(card.id)}
                          className={`cursor-pointer transition-colors px-2 py-0.5 rounded-md whitespace-nowrap ${
                            activeIntroCard === card.id
                              ? "bg-[#C4AC82] text-[#241F19]"
                              : "hover:underline text-[#7A633A]"
                          }`}
                        >
                          {card.title}
                        </button>
                      </span>
                    ))}
                    <span className="inline-flex items-center gap-1 sm:gap-1.5 whitespace-nowrap">
                      <ArrowLeftRight
                        className="w-3 h-3 text-[#C4AC82] shrink-0"
                        aria-hidden="true"
                      />
                      <button
                        type="button"
                        onClick={() => handleSelectStageNode("navax")}
                        className="inline-flex items-center gap-1 cursor-pointer hover:underline text-[#2F5480] px-1.5 py-0.5 whitespace-nowrap"
                      >
                        <span>Navax</span>
                      </button>
                    </span>
                  </div>

                  {/* Desktop 3x2 Loop with Exact Equal-Length 40px Bidirectional Arrows (↔, ↕, and cross diagonals) */}
                  <div
                    data-testid="intro-flow-desktop-matrix"
                    className="hidden sm:grid sm:grid-cols-[minmax(0,1fr)_40px_minmax(0,1fr)_40px_minmax(0,1fr)] items-stretch"
                  >
                    {/* Row 1: Navax ↔ Arccard ↔ Expert & Smart Sync */}
                    <div>{renderNodeCard("navax")}</div>
                    <div className="flex items-center justify-center w-10">
                      <BidirectionalArrowSvg direction="horizontal" sizeClass="w-10 h-10" />
                    </div>
                    <div>{renderNodeCard("keycard")}</div>
                    <div className="flex items-center justify-center w-10">
                      <BidirectionalArrowSvg direction="horizontal" sizeClass="w-10 h-10" />
                    </div>
                    <div>{renderNodeCard("expert")}</div>

                    {/* Row 2: 40px Vertical & Cross-Influence Two-Headed Arrows */}
                    <div className="flex items-center justify-center h-10">
                      <BidirectionalArrowSvg direction="vertical" sizeClass="w-10 h-10" />
                    </div>
                    <div className="flex items-center justify-center w-10 h-10">
                      <BidirectionalArrowSvg direction="cross" sizeClass="w-10 h-10" />
                    </div>
                    <div className="flex items-center justify-center h-10">
                      <BidirectionalArrowSvg direction="vertical" sizeClass="w-10 h-10" />
                    </div>
                    <div className="flex items-center justify-center w-10 h-10">
                      <BidirectionalArrowSvg direction="cross" sizeClass="w-10 h-10" />
                    </div>
                    <div className="flex items-center justify-center h-10">
                      <BidirectionalArrowSvg direction="vertical" sizeClass="w-10 h-10" />
                    </div>

                    {/* Row 3: C·naiang ↔ Co÷sync ↔ Vec-Hold */}
                    <div>{renderNodeCard("arclog")}</div>
                    <div className="flex items-center justify-center w-10">
                      <BidirectionalArrowSvg direction="horizontal" sizeClass="w-10 h-10" />
                    </div>
                    <div>{renderNodeCard("sync")}</div>
                    <div className="flex items-center justify-center w-10">
                      <BidirectionalArrowSvg direction="horizontal" sizeClass="w-10 h-10" />
                    </div>
                    <div>{renderNodeCard("move")}</div>
                  </div>

                  {/* Mobile 2-col Snake Loop with Exact Equal-Length 36px Bidirectional Arrows (↔ & ↕) */}
                  <div
                    data-testid="intro-flow-mobile-matrix"
                    className="grid sm:hidden grid-cols-[minmax(0,1fr)_36px_minmax(0,1fr)] items-stretch"
                  >
                    {/* Mobile Row 1: Navax ↔ Arccard */}
                    <div>{renderNodeCard("navax")}</div>
                    <div className="flex items-center justify-center w-9">
                      <BidirectionalArrowSvg direction="horizontal" sizeClass="w-9 h-9" />
                    </div>
                    <div>{renderNodeCard("keycard")}</div>

                    {/* Mobile Vertical Bridge 1 (36px) */}
                    <div className="flex items-center justify-center h-9">
                      <BidirectionalArrowSvg direction="vertical" sizeClass="w-9 h-9" />
                    </div>
                    <div className="flex items-center justify-center w-9 h-9">
                      <BidirectionalArrowSvg direction="cross" sizeClass="w-9 h-9" />
                    </div>
                    <div className="flex items-center justify-center h-9">
                      <BidirectionalArrowSvg direction="vertical" sizeClass="w-9 h-9" />
                    </div>

                    {/* Mobile Row 2: Vec-Hold ↔ Expert & Smart Sync */}
                    <div>{renderNodeCard("move")}</div>
                    <div className="flex items-center justify-center w-9">
                      <BidirectionalArrowSvg direction="horizontal" sizeClass="w-9 h-9" />
                    </div>
                    <div>{renderNodeCard("expert")}</div>

                    {/* Mobile Vertical Bridge 2 (36px) */}
                    <div className="flex items-center justify-center h-9">
                      <BidirectionalArrowSvg direction="vertical" sizeClass="w-9 h-9" />
                    </div>
                    <div className="flex items-center justify-center w-9 h-9">
                      <BidirectionalArrowSvg direction="cross" sizeClass="w-9 h-9" />
                    </div>
                    <div className="flex items-center justify-center h-9">
                      <BidirectionalArrowSvg direction="vertical" sizeClass="w-9 h-9" />
                    </div>

                    {/* Mobile Row 3: Co÷sync ↔ C·naiang */}
                    <div>{renderNodeCard("sync")}</div>
                    <div className="flex items-center justify-center w-9">
                      <BidirectionalArrowSvg direction="horizontal" sizeClass="w-9 h-9" />
                    </div>
                    <div>{renderNodeCard("arclog")}</div>
                  </div>
                </div>
              );
            })()}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E6DAC8]">
              <button
                type="button"
                onClick={() => onAdvanceStage("greeting")}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-base sm:text-sm text-[#5C5243] hover:text-[#241F19] min-h-[44px] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Kembali</span>
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                {hasExistingProfile && (
                  <button
                    type="button"
                    data-testid="intro-reset-data-btn"
                    onClick={onRequestReset}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E6DAC8] bg-[#FCF8F2]/70 hover:bg-[#FE5E89]/15 hover:text-[#A61B44] text-base sm:text-xs font-semibold text-[#241F19] min-h-[44px] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reset Data</span>
                  </button>
                )}

                {hasExistingKeyCard ? (
                  <button
                    type="button"
                    data-testid="intro-goto-keycard-btn"
                    onClick={() => onEnterWorkspace(2)}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#241F19] hover:bg-[#3A3229] text-[#FCF8F2] text-[18px] sm:text-sm font-semibold min-h-[48px] sm:min-h-[44px] cursor-pointer"
                  >
                    <span>Arccard</span>
                    <ArrowRight className="w-4 h-4 text-[#C4AC82]" aria-hidden="true" />
                  </button>
                ) : hasExistingProfile ? (
                  <button
                    type="button"
                    data-testid="intro-goto-workspace-btn"
                    onClick={() => onAdvanceStage("baseScores")}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#241F19] hover:bg-[#3A3229] text-[#FCF8F2] text-[18px] sm:text-sm font-semibold min-h-[48px] sm:min-h-[44px] cursor-pointer"
                  >
                    <span>Next</span>
                    <ArrowRight className="w-4 h-4 text-[#FE5E89]" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="intro-start-btn"
                    onClick={() => onAdvanceStage("name")}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#241F19] hover:bg-[#3A3229] text-[#FCF8F2] text-[18px] sm:text-sm font-semibold min-h-[48px] sm:min-h-[44px] cursor-pointer"
                  >
                    <span>Mulai</span>
                    <ArrowRight className="w-4 h-4 text-[#FE5E89]" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {/* 4. Lengkapi Poin Dasar Life Deck */}
        {stage === "baseScores" && (
          <motion.div
            key="baseScores"
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-5 sm:p-7 shadow-sm space-y-5"
          >
            <div className="flex flex-col gap-2 border-b border-[#E6DAC8] pb-4">
              <h2 className="font-display text-2xl sm:text-3xl text-[#241F19]">
                Poin Dasar Navax
              </h2>
              <div className="p-3.5 rounded-xl bg-[#FEF3C7]/80 border border-[#D97706]/35 text-[#78350F] text-xs sm:text-sm leading-relaxed">
                Geser nilai masing-masing sumbu dari -9 (lagi drop banget) sampai +9 (lagi prima banget) perkiraan sesuai kondisi-mu saat ini. Untuk dapat mengetahui kondisimu sendiri, nanti setelah ini akan ada fitur untuk mengetahui lebih detail dan akurat juga mode expert dalam menentukan poin navax.
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {LIFE_AREA_ORDER.map((key) => {
                const meta = LIFE_AREAS[key];
                const score = profile.baseLifeDeck[key];
                return (
                  <div
                    key={key}
                    className="p-3.5 rounded-xl bg-[#FCF8F2]/65 border border-[#E6DAC8] space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <LifeAreaSymbol area={key} className="w-7 h-7 text-[#C4AC82] shrink-0" />
                        <div className="min-w-0">
                          <p className="text-base sm:text-xs font-semibold text-[#241F19] truncate">
                            {key} · {meta.title}
                          </p>
                          <p className="text-sm sm:text-[11px] text-[#5C5243] truncate">{meta.subtitle}</p>
                        </div>
                      </div>
                      <span
                        className={`font-display text-xl sm:text-lg font-bold tabular-nums shrink-0 ${
                          score < 0 ? "text-[#E07A5F]" : "text-[#D4AF37]"
                        }`}
                      >
                        {score.toFixed(1)}
                      </span>
                    </div>

                    <ThumbSlider
                      min="-9"
                      max="9"
                      step="0.1"
                      aria-label={`Poin dasar ${meta.title}`}
                      value={score}
                      onChange={(e) => onChangeBaseScore(key, Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                );
              })}
            </div>

            {/* Kode ARC & Wajib Buat PIN 6 Angka */}
            <div
              data-testid="onboarding-arc-pin-card"
              className="p-4 sm:p-5 rounded-2xl bg-[#1C1915] text-[#FCF8F2] border border-[#C4AC82]/55 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#C4AC82] flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Kode ARC Pribadimu</span>
                  </p>
                  <p className="font-mono text-base sm:text-lg font-bold text-[#F5E6B8]" data-testid="onboarding-generated-arc-code">
                    {profile.syncCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyOnboardingCode()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#12100E] border border-[#C4AC82]/50 text-xs font-semibold text-[#FCF8F2] hover:border-[#C4AC82] cursor-pointer"
                >
                  {onboardingCodeCopied ? (
                    <Check className="w-3.5 h-3.5 text-[#4ECDC4]" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#C4AC82]" aria-hidden="true" />
                  )}
                  <span>{onboardingCodeCopied ? "Tersalin" : "Salin"}</span>
                </button>
              </div>

              {profile.hasArcPin ? (
                <div
                  data-testid="onboarding-pin-active-badge"
                  className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[#12100E] border border-[#4ECDC4]/50 text-xs text-[#4ECDC4]"
                >
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    <span>{onboardingPinStatus || "PIN 6 angka aktif untuk masuk kembali dengan Kode ARC."}</span>
                  </span>
                  {profile.recoveryEmailMask && (
                    <span className="text-[#E6DAC8] font-mono text-[11px]">
                      Email: {profile.recoveryEmailMask}
                    </span>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5 pt-1 border-t border-[#C4AC82]/25">
                  <p className="text-xs text-[#E6DAC8]">
                    Wajib buat PIN 6 angka agar bisa masuk kembali menggunakan Kode ARC ini (bisa diubah nanti di Arccard).
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      id="onboarding-pin-input"
                      data-testid="onboarding-pin-input"
                      type="password"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={6}
                      value={onboardingPin}
                      onChange={(e) => {
                        setOnboardingPin(sanitizePinDigits(e.target.value));
                        if (onboardingPinError) setOnboardingPinError(null);
                      }}
                      placeholder="Buat PIN (6 angka)"
                      className="px-3 py-2 rounded-xl border border-[#C4AC82]/45 bg-[#12100E] text-sm text-[#FCF8F2] font-mono tracking-[0.2em] placeholder:tracking-normal placeholder:font-sans placeholder:text-[#786D5C] focus:outline-none focus:ring-2 focus:ring-[#C4AC82]/50 min-h-[42px]"
                    />
                    <input
                      id="onboarding-pin-confirm-input"
                      data-testid="onboarding-pin-confirm-input"
                      type="password"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={6}
                      value={onboardingPinConfirm}
                      onChange={(e) => {
                        setOnboardingPinConfirm(sanitizePinDigits(e.target.value));
                        if (onboardingPinError) setOnboardingPinError(null);
                      }}
                      placeholder="Konfirmasi PIN"
                      className="px-3 py-2 rounded-xl border border-[#C4AC82]/45 bg-[#12100E] text-sm text-[#FCF8F2] font-mono tracking-[0.2em] placeholder:tracking-normal placeholder:font-sans placeholder:text-[#786D5C] focus:outline-none focus:ring-2 focus:ring-[#C4AC82]/50 min-h-[42px]"
                    />
                    <div className="relative flex items-center">
                      <Mail className="w-3.5 h-3.5 text-[#C4AC82] absolute left-3 pointer-events-none" aria-hidden="true" />
                      <input
                        id="onboarding-recovery-email-input"
                        data-testid="onboarding-recovery-email-input"
                        type="email"
                        value={onboardingEmail}
                        onChange={(e) => {
                          setOnboardingEmail(e.target.value);
                          if (onboardingPinError) setOnboardingPinError(null);
                        }}
                        placeholder="Email pemulihan (opsional)"
                        className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#C4AC82]/45 bg-[#12100E] text-sm sm:text-xs text-[#FCF8F2] placeholder:text-[#786D5C] focus:outline-none focus:ring-2 focus:ring-[#6992C1]/50 min-h-[42px]"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {onboardingPinError ? (
                      <p role="alert" className="text-xs text-[#FE5E89]">
                        {onboardingPinError}
                      </p>
                    ) : (
                      <span className="text-[11px] text-[#FE5E89]/90 font-medium">
                        PIN 6 angka wajib diisi sebelum lanjut.
                      </span>
                    )}
                    <button
                      type="button"
                      data-testid="onboarding-pin-save-btn"
                      onClick={() => void handleSaveOnboardingPin()}
                      className="px-4 py-2 rounded-xl bg-[#C4AC82] hover:bg-[#AD9468] text-[#241F19] text-xs font-bold min-h-[38px] cursor-pointer whitespace-nowrap"
                    >
                      Aktifkan PIN
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#E6DAC8]">
              <button
                type="button"
                onClick={() => onAdvanceStage("intro")}
                className="px-4 py-2.5 text-base sm:text-sm text-[#5C5243] hover:text-[#241F19] min-h-[44px] cursor-pointer"
              >
                Kembali
              </button>
              <button
                type="button"
                data-testid="finish-onboarding-btn"
                onClick={async () => {
                  if (!profile.hasArcPin) {
                    if (onboardingPin.trim().length !== 6) {
                      setOnboardingPinError("PIN 6 angka wajib diisi sebelum melanjutkan ke ruang kerja.");
                      return;
                    }
                    const ok = await handleSaveOnboardingPin();
                    if (!ok) return;
                  }
                  onEnterWorkspace(1);
                }}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#241F19] hover:bg-[#3A3229] text-[#FCF8F2] text-[18px] sm:text-sm font-semibold min-h-[48px] sm:min-h-[44px] cursor-pointer"
              >
                <span>Next</span>
                <ArrowRight className="w-4 h-4 text-[#FE5E89]" aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        )}
      </div>

      {!hasExistingProfile && stage !== "name" && (
        <footer
          data-testid="onboarding-footer"
          className="max-w-4xl w-full mx-auto pt-4 pb-2 flex items-center justify-center"
        >
          <button
            type="button"
            data-testid="already-has-arc-btn"
            onClick={() => {
              setFocusArcRequested(true);
              onAdvanceStage("name");
            }}
            className={`text-xs font-semibold hover:underline cursor-pointer py-1 px-2 min-h-[36px] inline-flex items-center transition-colors ${
              isDarkGreeting
                ? "text-[#C4AC82] hover:text-[#F5E6B8]"
                : "text-[#7A633A] hover:text-[#241F19]"
            }`}
          >
            Sudah punya Kode ARC?
          </button>
        </footer>
      )}
    </div>
  );
};
