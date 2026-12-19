import React, { useRef, useState } from "react";
import { ChevronDown, Cloud, Lock, LogOut, Mail, RefreshCw, ShieldCheck } from "lucide-react";
import { CARD_SAMPLES, LIFE_AREAS, LIFE_AREA_ORDER } from "../lib/lifeAreas";
import {
  computeAverageScore,
  computeEnergyStyle,
  computeEnrichedLabels,
  getAxisSemuBreakdown,
  getSortedAreas,
} from "../lib/engine";
import { isValidArcPin, isValidRecoveryEmail, sanitizePinDigits } from "../lib/arcSecurity";
import { KeyCard } from "./KeyCard";
import { MandalaChart } from "./MandalaChart";
import { LifeAreaSymbol } from "./LifeAreaSymbol";
import { StepSubHeader } from "./StepSubHeader";
import type { AppStep, LifeAreaKey, PotentialKeyProfile } from "../lib/types";

interface KeyCardStepProps {
  profile: PotentialKeyProfile;
  onUpdateAvatar: (dataUrl: string | null) => void;
  onUpdateAiCard: (dataUrl: string | null) => void;
  onSetCardCreated: (created: boolean) => void;
  onCopyShareCode: () => void;
  onZoomBarcode: () => void;
  onSetupArcPin: (payload: {
    newPin: string;
    currentPin?: string;
    verifiedEmail?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onUpdateRecoveryEmail: (email: string) => Promise<{ ok: boolean; error?: string }>;
  onSwitchArcAccount?: () => void;
  onUpdateName?: (name: string) => void;
  firebaseAccount?: {
    emailMask: string;
    emailVerified: boolean;
  } | null;
  firebaseSyncBusy?: boolean;
  firebaseLastSyncedAt?: number | null;
  firebaseSyncError?: string | null;
  onConnectFirebase?: () => Promise<void>;
  onSyncFirebaseNow?: () => Promise<void>;
  onDisconnectFirebase?: () => Promise<void>;
  shareCopied: boolean;
  onGoToStep: (step: AppStep) => void;
}

export const KeyCardStep: React.FC<KeyCardStepProps> = ({
  profile,
  onUpdateAvatar,
  onUpdateAiCard,
  onSetCardCreated,
  onCopyShareCode,
  onZoomBarcode,
  onSetupArcPin,
  onUpdateRecoveryEmail,
  onUpdateName,
  firebaseAccount = null,
  firebaseSyncBusy = false,
  firebaseLastSyncedAt = null,
  firebaseSyncError = null,
  onConnectFirebase,
  onSyncFirebaseNow,
  onDisconnectFirebase,
  shareCopied,
  onGoToStep,
}) => {
  const sorted = getSortedAreas(profile.lifeDeck);
  const topMeta = LIFE_AREAS[sorted[0]?.key ?? "BIO"];
  const enrichedLabels = computeEnrichedLabels(profile.lifeDeck);
  const [inspectArea, setInspectArea] = useState<LifeAreaKey | null>(topMeta.key);
  const navaxSectionRef = useRef<HTMLDivElement>(null);
  const avgScore = computeAverageScore(profile.lifeDeck);
  const energyStyle = computeEnergyStyle(profile.lifeDeck);
  const semuDeltas: Partial<Record<LifeAreaKey, number>> = {};
  for (const k of LIFE_AREA_ORDER) {
    const d = getAxisSemuBreakdown(profile, k).totalSemuDelta;
    if (Math.abs(d) >= 0.05) semuDeltas[k] = d;
  }

  // ARC Security (6-Digit PIN & Recovery Email) state
  const [currentPinInput, setCurrentPinInput] = useState("");
  const [newPinInput, setNewPinInput] = useState("");
  const [confirmPinInput, setConfirmPinInput] = useState("");
  const [resetViaEmailMode, setResetViaEmailMode] = useState(false);
  const [verifyEmailForPin, setVerifyEmailForPin] = useState("");
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinSuccess, setPinSuccess] = useState<string | null>(null);

  const [emailInput, setEmailInput] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailSuccess, setEmailSuccess] = useState<string | null>(null);

  const [isSecurityOpen, setIsSecurityOpen] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(profile.name);
  const [nameError, setNameError] = useState<string | null>(null);

  const handleSaveName = () => {
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setNameError("Nama tidak boleh kosong.");
      return;
    }
    if (trimmed.length > 30) {
      setNameError("Nama maksimal 30 karakter.");
      return;
    }
    setNameError(null);
    onUpdateName?.(trimmed);
    setIsEditingName(false);
  };

  const isLocked = profile.cardCreated;

  const scrollToNavax = () => {
    navaxSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinBusy) return;
    setPinError(null);
    setPinSuccess(null);

    if (profile.hasArcPin) {
      if (resetViaEmailMode) {
        if (!isValidRecoveryEmail(verifyEmailForPin)) {
          setPinError("Masukkan email pemulihan yang terdaftar.");
          return;
        }
      } else if (!isValidArcPin(currentPinInput)) {
        setPinError("Masukkan PIN saat ini (6 angka).");
        return;
      }
    }

    if (!isValidArcPin(newPinInput)) {
      setPinError("PIN baru harus terdiri dari 6 angka.");
      return;
    }
    if (newPinInput !== confirmPinInput) {
      setPinError("Konfirmasi PIN baru tidak sama.");
      return;
    }

    setPinBusy(true);
    try {
      const res = await onSetupArcPin({
        newPin: newPinInput,
        ...(profile.hasArcPin && !resetViaEmailMode ? { currentPin: currentPinInput } : {}),
        ...(profile.hasArcPin && resetViaEmailMode ? { verifiedEmail: verifyEmailForPin } : {}),
      });
      if (!res.ok) {
        setPinError(res.error || "Gagal menyimpan PIN.");
        return;
      }
      setCurrentPinInput("");
      setNewPinInput("");
      setConfirmPinInput("");
      setVerifyEmailForPin("");
      setResetViaEmailMode(false);
      setPinSuccess(profile.hasArcPin ? "PIN 6 angka berhasil diperbarui." : "PIN 6 angka aktif.");
    } finally {
      setPinBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (emailBusy) return;
    setEmailError(null);
    setEmailSuccess(null);

    if (!isValidRecoveryEmail(emailInput)) {
      setEmailError("Masukkan format email yang valid.");
      return;
    }
    setEmailBusy(true);
    try {
      const res = await onUpdateRecoveryEmail(emailInput);
      if (!res.ok) {
        setEmailError(res.error || "Gagal menyimpan email pemulihan.");
        return;
      }
      setEmailSuccess("Email pemulihan tersimpan.");
    } finally {
      setEmailBusy(false);
    }
  };

  return (
    <div className="relative space-y-6">
      {/* Sticky Step 2 Sub-Header */}
      <div className="relative z-10">
        <StepSubHeader
          title="Arccard"
          prevLabel="Navax"
          onPrev={() => onGoToStep(1)}
          nextLabel="Vec-Hold"
          onNext={() => onGoToStep(3)}
        />
      </div>

      {/* Main Layout */}
      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Collectible Key Card Stage + Keamanan Kode ARC */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-4 sm:p-6 flex flex-col items-center gap-3">
            <div className="w-full flex flex-col items-center">
              <KeyCard
                profile={profile}
                onUpdateAvatar={onUpdateAvatar}
                onUpdateAiCard={onUpdateAiCard}
                onFinalizeCard={() => onSetCardCreated(true)}
                onUnlockEdit={() => onSetCardCreated(false)}
                onCopyShareCode={onCopyShareCode}
                onZoomBarcode={onZoomBarcode}
                onBackNavaxClick={scrollToNavax}
                shareCopied={shareCopied}
                showStudioControls={!isLocked}
                onEditName={() => {
                  setNameInput(profile.name);
                  setNameError(null);
                  setIsEditingName(true);
                }}
              />
            </div>
          </div>

          {/* Pengaturan Keamanan Kode ARC (PIN 6 Angka & Email Pemulihan) */}
          <div
            data-testid="arccard-security-panel"
            className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-4 sm:p-5 shadow-xs transition-all space-y-3"
          >
            <button
              type="button"
              data-testid="arccard-security-toggle"
              onClick={() => setIsSecurityOpen((v) => !v)}
              aria-expanded={isSecurityOpen}
              className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#FCF8F2] border border-[#E6DAC8] flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4 text-[#7A633A]" aria-hidden="true" />
                </div>
                <h3 className="font-display text-base sm:text-lg text-[#241F19]">
                  Keamanan Kode ARC
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  data-testid="arccard-pin-status-badge"
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold border ${
                    profile.hasArcPin
                      ? "bg-[#1C1915] text-[#4ECDC4] border-[#4ECDC4]/50"
                      : "bg-[#FCF8F2] text-[#7A633A] border-[#C4AC82]/60"
                  }`}
                >
                  {profile.hasArcPin ? "PIN Aktif" : "Belum Ada PIN"}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-[#786D5C] transition-transform duration-200 ${
                    isSecurityOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </div>
            </button>

            {isSecurityOpen && (
              <div className="pt-3 border-t border-[#E6DAC8] space-y-4">
                {/* Form Buat / Ganti PIN 6 Angka */}
                <form onSubmit={handlePinSubmit} className="space-y-2.5" data-testid="arccard-pin-form">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#241F19]">
                  {profile.hasArcPin ? "Ganti PIN (6 Angka)" : "Buat PIN Masuk (6 Angka)"}
                </p>
                {profile.hasArcPin && (profile.recoveryEmailHash || profile.recoveryEmailMask) && (
                  <button
                    type="button"
                    data-testid="arccard-pin-forgot-toggle"
                    onClick={() => {
                      setResetViaEmailMode((v) => !v);
                      setPinError(null);
                      setPinSuccess(null);
                    }}
                    className="text-[11px] font-semibold text-[#2F5480] hover:underline cursor-pointer"
                  >
                    {resetViaEmailMode ? "Pakai PIN Lama" : "Lupa PIN Saat Ini?"}
                  </button>
                )}
              </div>

              {profile.hasArcPin && !resetViaEmailMode && (
                <input
                  id="arccard-current-pin"
                  data-testid="arccard-current-pin-input"
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  value={currentPinInput}
                  onChange={(e) => {
                    setCurrentPinInput(sanitizePinDigits(e.target.value));
                    if (pinError) setPinError(null);
                  }}
                  placeholder="PIN saat ini (6 angka)"
                  className="w-full px-3 py-2 rounded-xl border border-[#E6DAC8] bg-[#FCF8F2] text-sm text-[#241F19] font-mono tracking-[0.2em] placeholder:tracking-normal placeholder:font-sans placeholder:text-[#786D5C] focus:outline-none focus:ring-2 focus:ring-[#C4AC82]/50 min-h-[42px]"
                />
              )}

              {profile.hasArcPin && resetViaEmailMode && (
                <input
                  id="arccard-verify-email-pin"
                  data-testid="arccard-verify-email-input"
                  type="email"
                  value={verifyEmailForPin}
                  onChange={(e) => {
                    setVerifyEmailForPin(e.target.value);
                    if (pinError) setPinError(null);
                  }}
                  placeholder={`Konfirmasi email (${profile.recoveryEmailMask || "email terdaftar"})`}
                  className="w-full px-3 py-2 rounded-xl border border-[#6992C1]/60 bg-[#FCF8F2] text-sm text-[#241F19] placeholder:text-[#786D5C] focus:outline-none focus:ring-2 focus:ring-[#6992C1]/40 min-h-[42px]"
                />
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  id="arccard-new-pin"
                  data-testid="arccard-new-pin-input"
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  value={newPinInput}
                  onChange={(e) => {
                    setNewPinInput(sanitizePinDigits(e.target.value));
                    if (pinError) setPinError(null);
                  }}
                  placeholder="PIN baru (6 angka)"
                  className="px-3 py-2 rounded-xl border border-[#E6DAC8] bg-[#FCF8F2] text-sm text-[#241F19] font-mono tracking-[0.2em] placeholder:tracking-normal placeholder:font-sans placeholder:text-[#786D5C] focus:outline-none focus:ring-2 focus:ring-[#C4AC82]/50 min-h-[42px]"
                />
                <input
                  id="arccard-confirm-pin"
                  data-testid="arccard-confirm-pin-input"
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  value={confirmPinInput}
                  onChange={(e) => {
                    setConfirmPinInput(sanitizePinDigits(e.target.value));
                    if (pinError) setPinError(null);
                  }}
                  placeholder="Ulangi 6 angka"
                  className="px-3 py-2 rounded-xl border border-[#E6DAC8] bg-[#FCF8F2] text-sm text-[#241F19] font-mono tracking-[0.2em] placeholder:tracking-normal placeholder:font-sans placeholder:text-[#786D5C] focus:outline-none focus:ring-2 focus:ring-[#C4AC82]/50 min-h-[42px]"
                />
              </div>

              {pinError && (
                <p role="alert" data-testid="arccard-pin-error" className="text-xs text-[#A61B44] font-medium">
                  {pinError}
                </p>
              )}
              {pinSuccess && (
                <p data-testid="arccard-pin-success" className="text-xs text-[#0F766E] font-medium inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{pinSuccess}</span>
                </p>
              )}

              <button
                type="submit"
                data-testid="arccard-pin-save-btn"
                disabled={pinBusy}
                className="w-full py-2.5 px-3 rounded-xl bg-[#241F19] hover:bg-[#3A3229] disabled:opacity-60 text-[#FCF8F2] text-xs font-semibold min-h-[42px] cursor-pointer"
              >
                {pinBusy
                  ? "Menyimpan..."
                  : profile.hasArcPin
                    ? "Simpan PIN Baru"
                    : "Aktifkan PIN 6 Angka"}
              </button>
            </form>

            {/* Form Setting Email Pemulihan (untuk Lupa PIN) */}
            <form
              onSubmit={handleEmailSubmit}
              data-testid="arccard-email-form"
              className="pt-3 border-t border-[#E6DAC8] space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="arccard-recovery-email"
                  className="text-xs font-semibold text-[#241F19] inline-flex items-center gap-1.5"
                >
                  <Mail className="w-3.5 h-3.5 text-[#7A633A]" aria-hidden="true" />
                  <span>Email Pemulihan</span>
                </label>
                {profile.recoveryEmailMask && (
                  <span
                    data-testid="arccard-email-badge"
                    className="text-[11px] font-mono text-[#0F766E] font-semibold"
                  >
                    {profile.recoveryEmailMask}
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  id="arccard-recovery-email"
                  data-testid="arccard-email-input"
                  type="email"
                  value={emailInput}
                  onChange={(e) => {
                    setEmailInput(e.target.value);
                    if (emailError) setEmailError(null);
                  }}
                  placeholder="nama@email.com"
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-[#E6DAC8] bg-[#FCF8F2] text-sm sm:text-xs text-[#241F19] placeholder:text-[#786D5C] focus:outline-none focus:ring-2 focus:ring-[#6992C1]/40 min-h-[42px]"
                />
                <button
                  type="submit"
                  data-testid="arccard-email-save-btn"
                  disabled={emailBusy}
                  className="px-3.5 py-2 rounded-xl bg-[#C4AC82] hover:bg-[#AD9468] disabled:opacity-60 text-[#241F19] text-xs font-bold min-h-[42px] cursor-pointer whitespace-nowrap"
                >
                  {emailBusy ? "Menyimpan..." : "Simpan Email"}
                </button>
              </div>
              {emailError && (
                <p role="alert" data-testid="arccard-email-error" className="text-xs text-[#A61B44] font-medium">
                  {emailError}
                </p>
              )}
              {emailSuccess && (
                <p data-testid="arccard-email-success" className="text-xs text-[#0F766E] font-medium">
                  {emailSuccess}
                </p>
              )}
            </form>

            {/* Sinkronisasi Akun & Kode ARC ke Firebase */}
            <div
              data-testid="arccard-firebase-sync-box"
              className="pt-3 border-t border-[#E6DAC8] space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#241F19] inline-flex items-center gap-1.5">
                  <Cloud className="w-3.5 h-3.5 text-[#2F5480]" aria-hidden="true" />
                  <span>Simpan Kode ARC &amp; PIN ke Firebase</span>
                </p>
                {firebaseAccount && (
                  <span
                    data-testid="arccard-firebase-badge"
                    className="px-2 py-0.5 rounded-md bg-[#EAF3FA] border border-[#6992C1]/45 text-[10px] font-semibold text-[#2F5480]"
                  >
                    {firebaseLastSyncedAt ? "Tersinkron" : "Terhubung"}
                  </span>
                )}
              </div>

              {!firebaseAccount ? (
                <div className="space-y-2">
                  <p className="text-[11px] text-[#5C5243] leading-relaxed">
                    Hubungkan akun Google agar Kode ARC dan PIN terenkripsi tersimpan rapi di Firebase dan mudah dipulihkan di perangkat lain.
                  </p>
                  <button
                    type="button"
                    data-testid="arccard-firebase-connect-btn"
                    disabled={firebaseSyncBusy}
                    onClick={() => void onConnectFirebase?.()}
                    className="w-full py-2.5 px-3 rounded-xl bg-[#EAF3FA] hover:bg-[#DCECF8] border border-[#6992C1]/55 disabled:opacity-60 text-[#1F3A59] text-xs font-semibold min-h-[42px] cursor-pointer inline-flex items-center justify-center gap-2"
                  >
                    <Cloud className="w-4 h-4 text-[#2F5480]" aria-hidden="true" />
                    <span>{firebaseSyncBusy ? "Menghubungkan..." : "Hubungkan Google & Sinkronkan"}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] text-xs">
                    <span className="text-[#5C5243]">Akun terhubung:</span>
                    <span className="font-mono font-semibold text-[#241F19] truncate">
                      {firebaseAccount.emailMask}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="arccard-firebase-sync-now-btn"
                      disabled={firebaseSyncBusy}
                      onClick={() => void onSyncFirebaseNow?.()}
                      className="flex-1 py-2 px-3 rounded-xl bg-[#241F19] hover:bg-[#3A3229] disabled:opacity-60 text-[#FCF8F2] text-xs font-semibold min-h-[40px] cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${firebaseSyncBusy ? "animate-spin" : ""}`} aria-hidden="true" />
                      <span>{firebaseSyncBusy ? "Menyinkronkan..." : "Sinkronkan Sekarang"}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="arccard-firebase-disconnect-btn"
                      disabled={firebaseSyncBusy}
                      onClick={() => void onDisconnectFirebase?.()}
                      className="px-3 py-2 rounded-xl border border-[#E6DAC8] hover:bg-[#F4EBDD] disabled:opacity-60 text-[#5C5243] text-xs font-semibold min-h-[40px] cursor-pointer inline-flex items-center gap-1"
                    >
                      <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Putus</span>
                    </button>
                  </div>
                </div>
              )}

              {firebaseSyncError && (
                <p role="alert" data-testid="arccard-firebase-error" className="text-xs text-[#A61B44] font-medium">
                  {firebaseSyncError}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>

        {/* Right Side: Sample Studio (auto-closes once sample/AI image chosen) vs Clean Key Card + Navax Pair */}
        <div className="lg:col-span-7 space-y-5">
          {!isLocked && (
            <>
              {/* Full-Body Character Samples (8 chars, blank frame excluded from grid) */}
              <div className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-[20px] sm:text-lg text-[#241F19]">Pilih Karakter</h2>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5" data-testid="card-sample-grid">
                  {CARD_SAMPLES.map((sample) => {
                    const active = profile.avatarDataUrl === sample.url && !profile.aiCardDataUrl;
                    return (
                      <button
                        key={sample.id}
                        type="button"
                        data-testid={`sample-${sample.id}`}
                        onClick={() => {
                          onUpdateAiCard(null);
                          onUpdateAvatar(sample.url);
                          onSetCardCreated(true);
                        }}
                        className={`group rounded-xl overflow-hidden border transition-all cursor-pointer ${
                          active
                            ? "border-[#C4AC82] ring-2 ring-[#C4AC82]/40"
                            : "border-[#E6DAC8] hover:border-[#C4AC82]"
                        }`}
                      >
                        <div className="relative aspect-[9/16] bg-[#F4EBDD] overflow-hidden">
                          <img
                            src={sample.url}
                            alt={sample.label}
                            referrerPolicy="no-referrer"
                            style={{ objectPosition: sample.objectPosition }}
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        </div>
                        <div className="py-2 sm:py-1.5 px-2 text-sm sm:text-xs font-semibold text-[#241F19] bg-[#FCF8F2] truncate">
                          {sample.label}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Navax Preview */}
              <div
                ref={navaxSectionRef}
                data-testid="navax-label-card"
                className="relative overflow-hidden scroll-mt-32 bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-4 sm:p-5 pt-7 sm:pt-6 space-y-4 shadow-xs"
              >
              <div
                data-testid="navax-avg-score-box"
                className="absolute top-0 right-0 px-4 py-2.5 rounded-bl-2xl bg-[#1C1915] text-right tabular-nums shrink-0 shadow-2xs z-10"
              >
                <span
                  className={`font-display text-2xl sm:text-3xl font-bold leading-none block ${
                    avgScore < 0 ? "text-[#E07A5F]" : "text-[#F5E6B8]"
                  }`}
                >
                  {avgScore.toFixed(1)}
                </span>
              </div>

              <div className="relative z-10 flex items-start justify-between gap-3 pr-16">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-xl bg-[#F4EBDD] border border-[#E6DAC8] flex items-center justify-center shrink-0">
                      <LifeAreaSymbol area={topMeta.key} className="w-7 h-7 text-[#7A633A]" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-display text-[20px] sm:text-xl text-[#241F19]">Navax</h2>
                      <p className="text-base sm:text-xs font-semibold text-[#7A633A] leading-snug">
                        {enrichedLabels.archetypeTitle}
                      </p>
                      <p className="text-sm sm:text-xs text-[#786D5C] leading-snug">
                        {enrichedLabels.descriptor}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="relative z-10 w-full" data-testid="keycard-navax-wrapper">
                  <MandalaChart
                    scores={profile.lifeDeck}
                    semuDeltas={semuDeltas}
                    selectedArea={inspectArea}
                    onSelectArea={(a) => setInspectArea(a)}
                    onClearSelection={() => setInspectArea(null)}
                    size={440}
                  />
                </div>
              </div>
            </>
          )}

          {isLocked && (
              <div
                ref={navaxSectionRef}
                data-testid="navax-label-card"
                className="relative overflow-hidden scroll-mt-32 bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-4 sm:p-6 pt-7 sm:pt-6 space-y-4 shadow-xs"
              >
                <div
                  data-testid="navax-avg-score-box"
                  className="absolute top-0 right-0 px-4 py-2.5 rounded-bl-2xl bg-[#1C1915] text-right tabular-nums shrink-0 shadow-2xs z-10"
                >
                  <span
                    className={`font-display text-2xl sm:text-3xl font-bold leading-none block ${
                      avgScore < 0 ? "text-[#E07A5F]" : "text-[#F5E6B8]"
                    }`}
                  >
                    {avgScore.toFixed(1)}
                  </span>
                </div>

                <div className="relative z-10 flex items-start justify-between gap-3 pr-16">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-[#F4EBDD] border border-[#E6DAC8] flex items-center justify-center shrink-0">
                    <LifeAreaSymbol area={topMeta.key} className="w-7 h-7 text-[#7A633A]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm sm:text-xs font-semibold uppercase tracking-wider text-[#786D5C]">
                      Navax
                    </p>
                    <h2 className="font-display text-[20px] sm:text-2xl text-[#241F19] leading-tight">
                      {enrichedLabels.archetypeTitle}
                    </h2>
                    <p className="text-base sm:text-xs text-[#7A633A] font-medium leading-snug mt-0.5">
                      {topMeta.title}
                    </p>
                    <p className="text-sm sm:text-[11px] text-[#786D5C] leading-snug">
                      {enrichedLabels.descriptor}
                    </p>
                  </div>
                </div>
              </div>

              {/* Live Interactive Navax Chart — full size parity with Step 1 */}
              <div className="relative z-10 w-full py-1" data-testid="keycard-navax-wrapper">
                <MandalaChart
                  scores={profile.lifeDeck}
                  semuDeltas={semuDeltas}
                  selectedArea={inspectArea}
                  onSelectArea={(a) => setInspectArea(a)}
                  onClearSelection={() => setInspectArea(null)}
                  size={440}
                />
              </div>

              {/* Top 3 Strengths + Energy Style */}
              <div className="relative z-10 grid grid-cols-3 gap-2 pt-3 border-t border-[#E6DAC8] items-stretch">
                {sorted.slice(0, 3).map((item) => {
                  const semuVal = semuDeltas[item.key] ?? 0;
                  const hasSemu = Math.abs(semuVal) >= 0.05;
                  return (
                    <div
                      key={item.key}
                      className="h-full p-2.5 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] flex flex-col items-center justify-between gap-1 text-center"
                    >
                      <LifeAreaSymbol area={item.key} className="w-5 h-5 text-[#7A633A] shrink-0" />
                      <p className="text-xs sm:text-[11px] font-medium text-[#5C5243] leading-tight w-full truncate">
                        {item.key} · {LIFE_AREAS[item.key].subtitle}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-1">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md bg-[#1C1915] border border-[#D4AF37]/60 font-display text-lg sm:text-base font-bold tabular-nums ${
                            item.score < 0 ? "text-[#E07A5F]" : "text-[#F5E6B8]"
                          }`}
                        >
                          {item.score.toFixed(1)}
                        </span>
                        {hasSemu && (
                          <span className="px-1.5 py-0.5 rounded bg-[#12100E] border border-[#4ECDC4]/75 font-mono text-[10px] font-bold text-[#4ECDC4] tabular-nums">
                            ~{semuVal >= 0 ? "+" : ""}{semuVal.toFixed(1)}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="relative z-10 p-3.5 sm:p-3 rounded-xl bg-[#FCF8F2] border border-[#E6DAC8] space-y-2.5 sm:space-y-2">
                <div className="flex items-center justify-between text-sm sm:text-xs font-semibold text-[#5C5243]">
                  <span className="uppercase tracking-wider">Pola Energi</span>
                  <span className="text-xs sm:text-[11px] font-medium text-[#786D5C]">Dalam · Ekspresi · Luar</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
                  <div className="py-2 sm:py-1.5 px-2 rounded-lg bg-[#FFFFFF] border border-[#E6DAC8]">
                    <span className="block text-xs sm:text-[10px] text-[#786D5C]">Dalam</span>
                    <span className="text-sm sm:text-xs font-bold text-[#554F24]">{energyStyle.innerPct}%</span>
                  </div>
                  <div className="py-2 sm:py-1.5 px-2 rounded-lg bg-[#FFFFFF] border border-[#E6DAC8]">
                    <span className="block text-xs sm:text-[10px] text-[#786D5C]">Ekspresi</span>
                    <span className="text-sm sm:text-xs font-bold text-[#A61B44]">{energyStyle.bridgePct}%</span>
                  </div>
                  <div className="py-2 sm:py-1.5 px-2 rounded-lg bg-[#FFFFFF] border border-[#E6DAC8]">
                    <span className="block text-xs sm:text-[10px] text-[#786D5C]">Luar</span>
                    <span className="text-sm sm:text-xs font-bold text-[#2F5480]">{energyStyle.externalPct}%</span>
                  </div>
                </div>
                <div className="h-2 rounded-full overflow-hidden flex bg-[#E6DAC8]">
                  <div className="bg-[#7D753D] h-full" style={{ width: `${energyStyle.innerPct}%` }} />
                  <div className="bg-[#FE5E89] h-full" style={{ width: `${energyStyle.bridgePct}%` }} />
                  <div className="bg-[#6992C1] h-full" style={{ width: `${energyStyle.externalPct}%` }} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#E6DAC8]/80">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#241F19] text-[#FCF8F2] text-xs sm:text-[11px] font-semibold uppercase tracking-wide">
                    {energyStyle.energyLabel}
                  </span>
                  <span className="text-xs sm:text-[11px] text-[#5C5243]">{energyStyle.energyNote}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal Ubah Nama (terbuka saat klik nama pada kartu) */}
      {isEditingName && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="edit-name-modal"
          aria-labelledby="edit-name-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1C1915]/65 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#FFFFFF] border border-[#E6DAC8] p-5 sm:p-6 shadow-xl space-y-4">
            <h3 id="edit-name-modal-title" className="font-display text-lg text-[#241F19]">
              Ganti Nama Kartu
            </h3>
            <div className="space-y-1.5">
              <label htmlFor="card-name-input" className="text-xs font-semibold text-[#5C5243]">
                Nama Baru
              </label>
              <input
                id="card-name-input"
                data-testid="card-name-input"
                type="text"
                autoFocus
                maxLength={30}
                value={nameInput}
                onChange={(e) => {
                  setNameInput(e.target.value);
                  if (nameError) setNameError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSaveName();
                  }
                  if (e.key === "Escape") {
                    setIsEditingName(false);
                  }
                }}
                placeholder="Tulis nama barumu..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6DAC8] bg-[#FCF8F2] text-base text-[#241F19] focus:outline-none focus:ring-2 focus:ring-[#C4AC82]/60"
              />
              {nameError && (
                <p role="alert" className="text-xs text-[#A61B44] font-medium">
                  {nameError}
                </p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsEditingName(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#5C5243] hover:bg-[#F4EBDD] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                data-testid="save-card-name-btn"
                onClick={handleSaveName}
                className="px-4 py-2 rounded-xl bg-[#241F19] hover:bg-[#3A3229] text-[#FCF8F2] text-xs font-bold cursor-pointer"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
