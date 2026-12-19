import React from "react";
import { Activity, ChevronDown, Lightbulb, RefreshCw, Ruler, Scale, Wind } from "lucide-react";
import { computeProteinTarget, normalizeExpertBranches } from "../lib/engine";
import type { ExpertSyncState, SmartDevicesState } from "../lib/types";
import { NaeviccWordmark } from "./NaeviccWordmark";

interface ExpertSyncPanelProps {
  expertSync: ExpertSyncState;
  smartDevices: SmartDevicesState;
  onToggleEnabled: () => void;
  onChangeMetric: <K extends keyof ExpertSyncState>(key: K, value: ExpertSyncState[K]) => void;
  onToggleDevice: (device: keyof SmartDevicesState) => void;
  onSimulateSync: () => void;
  onClearOverrides: () => void;
}

const DEVICE_LIST: Array<{
  key: keyof SmartDevicesState;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: "scale", label: "Timbangan Pintar", desc: "Berat & % lemak tubuh", icon: Scale },
  { key: "heightMeter", label: "Alat Tinggi Pintar", desc: "Kalibrasi tinggi cm", icon: Ruler },
  { key: "wearable", label: "Smartwatch / Ring", desc: "Tidur, langkah, HR & HRV", icon: Activity },
  { key: "smartLamp", label: "Lampu Pintar", desc: "Suhu cahaya Kelvin & Lux", icon: Lightbulb },
  { key: "envSensor", label: "Sensor Udara & Suara", desc: "AQI, suhu ruang & dB", icon: Wind },
];

export const ExpertSyncPanel: React.FC<ExpertSyncPanelProps> = ({
  expertSync,
  smartDevices,
  onToggleEnabled,
  onChangeMetric,
  onClearOverrides,
}) => {
  const [showSyncInfo, setShowSyncInfo] = React.useState(false);
  const [devicePopupVisible, setDevicePopupVisible] = React.useState(false);
  const [devicePopupFading, setDevicePopupFading] = React.useState(false);
  const fadeTimerRef = React.useRef<number | null>(null);
  const hideTimerRef = React.useRef<number | null>(null);

  const showLockedDevicePopup = () => {
    if (fadeTimerRef.current !== null) window.clearTimeout(fadeTimerRef.current);
    if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
    setDevicePopupFading(false);
    setDevicePopupVisible(true);
    fadeTimerRef.current = window.setTimeout(() => {
      setDevicePopupFading(true);
    }, 2400);
    hideTimerRef.current = window.setTimeout(() => {
      setDevicePopupVisible(false);
      setDevicePopupFading(false);
    }, 3000);
  };

  React.useEffect(() => {
    return () => {
      if (fadeTimerRef.current !== null) window.clearTimeout(fadeTimerRef.current);
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
    };
  }, []);

  const hasWeight = typeof expertSync.weightKg === "number" && Number.isFinite(expertSync.weightKg);
  const proteinTarget = hasWeight ? computeProteinTarget(expertSync.weightKg!) : null;
  const derived = normalizeExpertBranches(expertSync);
  const overrideCount = Object.values(expertSync.manualOverrides).filter(Boolean).length;
  const connectedCount = Object.values(smartDevices).filter(Boolean).length;
  const envGroupScore = derived.ENV?.[1] ?? derived.ENV?.[0] ?? derived.ENV?.[2];

  const handleMetricInput = (
    key: Exclude<keyof ExpertSyncState, "enabled" | "manualOverrides">,
    raw: string
  ) => {
    if (raw.trim() === "") {
      onChangeMetric(key, null);
      return;
    }
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      onChangeMetric(key, parsed);
    }
  };

  return (
    <section
      aria-label="Expert & Smart Sync"
      className="bg-[#F6EFE5] border border-[#E6DAC8] rounded-2xl p-5 sm:p-6 space-y-5 shadow-2xs"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h3 className="font-display text-2xl sm:text-xl text-[#241F19]">Expert &amp; Smart Sync</h3>
            <button
              type="button"
              aria-label="Info Smart Sync"
              aria-expanded={showSyncInfo}
              data-testid="expert-sync-chevron-btn"
              onClick={() => setShowSyncInfo((v) => !v)}
              className="p-1.5 rounded-lg text-[#786D5C] hover:text-[#241F19] hover:bg-[#F4EBDD] cursor-pointer transition-colors"
            >
              <ChevronDown
                className={`w-5 h-5 transition-transform duration-200 ${showSyncInfo ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>
          </div>
          {showSyncInfo && (
            <div
              data-testid="expert-sync-info-box"
              className="mt-2 p-3.5 rounded-xl bg-[#FFFFFF] border border-[#E6DAC8] text-sm sm:text-xs text-[#5C5243] leading-relaxed max-w-xl"
            >
              <p>
                Kalibrasi <strong>smart device sync</strong> menyajikan <strong>angka akurat</strong> dari <strong>kebutuhan</strong> fisik serta <strong>tindakan</strong> harianmu, menghasilkan <strong>perhitungan lebih akurat</strong> pada grafik Navax.
              </p>
            </div>
          )}
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={expertSync.enabled}
          onClick={onToggleEnabled}
          className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-base sm:text-xs font-semibold transition-all min-h-[48px] sm:min-h-[44px] cursor-pointer whitespace-nowrap shrink-0 ${
            expertSync.enabled
              ? "bg-[#0284C7] hover:bg-[#0369A1] text-[#FFFFFF] shadow-xs"
              : "bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#0369A1] border border-[#7DD3FC] shadow-2xs font-bold"
          }`}
        >
          <span>{expertSync.enabled ? "Smart Sync: Aktif" : "Aktifkan Smart Sync"}</span>
        </button>
      </div>

      {expertSync.enabled && (
        <div className="space-y-6 pt-3 border-t border-[#E6DAC8]">
          {/* Smart Devices Hub (non-activatable preview) */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-[18px] sm:text-sm font-semibold text-[#241F19]">Smart Devices Hub</h4>
                <p className="text-base sm:text-xs text-[#5C5243] tabular-nums">
                  {connectedCount}/5 perangkat tersambung
                </p>
              </div>
              <button
                type="button"
                aria-disabled="true"
                data-testid="simulate-device-sync-btn"
                onClick={showLockedDevicePopup}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F4EBDD] text-[#5C5243] text-base sm:text-xs font-semibold min-h-[44px] sm:min-h-[42px] cursor-not-allowed whitespace-nowrap opacity-80"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Sync Perangkat</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {DEVICE_LIST.map((device) => {
                const Icon = device.icon;
                return (
                  <button
                    key={device.key}
                    type="button"
                    aria-disabled="true"
                    data-testid={`device-btn-${device.key}`}
                    onClick={showLockedDevicePopup}
                    className="flex flex-col items-start text-left p-3.5 sm:p-3 rounded-xl border border-[#E6DAC8] bg-[#FCF8F2]/60 text-[#5C5243] min-h-[82px] cursor-not-allowed opacity-80"
                  >
                    <div className="flex items-center justify-between w-full mb-1.5">
                      <Icon className="w-6 h-6 text-[#6992C1]" aria-hidden="true" />
                      <span className="text-sm sm:text-[11px] font-medium text-[#786D5C]">Segera</span>
                    </div>
                    <span className="text-base sm:text-xs font-semibold leading-tight text-[#241F19]">{device.label}</span>
                    <span className="text-sm sm:text-[11px] mt-0.5 text-[#5C5243]">{device.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quantitative Metrics Grid — defaults to empty "-" until filled */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Group 1: Sleep & Recovery */}
            <div className="p-4 rounded-xl bg-[#FCF8F2]/65 border border-[#E6DAC8] space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-[18px] sm:text-sm font-semibold text-[#241F19]">Tidur &amp; Vitalitas</h4>
                <span className="text-base sm:text-xs text-[#7A633A] font-semibold tabular-nums">
                  Poin {typeof derived.BIO?.[0] === "number" ? derived.BIO[0].toFixed(1) : "—"}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="block text-sm sm:text-xs text-[#5C5243]">
                  Jam Tidur
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="16"
                    placeholder="-"
                    value={expertSync.sleepHours ?? ""}
                    onChange={(e) => handleMetricInput("sleepHours", e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-sm text-[#241F19] placeholder:text-[#786D5C] tabular-nums min-h-[42px]"
                  />
                </label>
                <label className="block text-sm sm:text-xs text-[#5C5243]">
                  Konsistensi (1–9)
                  <input
                    type="number"
                    min="1"
                    max="9"
                    placeholder="-"
                    value={expertSync.sleepConsistency ?? ""}
                    onChange={(e) => handleMetricInput("sleepConsistency", e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-sm text-[#241F19] placeholder:text-[#786D5C] tabular-nums min-h-[42px]"
                  />
                </label>
                <label className="block text-sm sm:text-xs text-[#5C5243]">
                  Langkah / hari
                  <input
                    type="number"
                    step="500"
                    min="0"
                    max="40000"
                    placeholder="-"
                    value={expertSync.stepsPerDay ?? ""}
                    onChange={(e) => handleMetricInput("stepsPerDay", e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-sm text-[#241F19] placeholder:text-[#786D5C] tabular-nums min-h-[42px]"
                  />
                </label>
                <label className="block text-sm sm:text-xs text-[#5C5243]">
                  Olahraga (mnt)
                  <input
                    type="number"
                    min="0"
                    max="240"
                    placeholder="-"
                    value={expertSync.workoutMinutes ?? ""}
                    onChange={(e) => handleMetricInput("workoutMinutes", e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-sm text-[#241F19] placeholder:text-[#786D5C] tabular-nums min-h-[42px]"
                  />
                </label>
                <label className="block text-sm sm:text-xs text-[#5C5243]">
                  Detak Istirahat
                  <input
                    type="number"
                    min="35"
                    max="130"
                    placeholder="-"
                    value={expertSync.restingHr ?? ""}
                    onChange={(e) => handleMetricInput("restingHr", e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-sm text-[#241F19] placeholder:text-[#786D5C] tabular-nums min-h-[42px]"
                  />
                </label>
                <label className="block text-sm sm:text-xs text-[#5C5243]">
                  HRV (ms)
                  <input
                    type="number"
                    min="10"
                    max="180"
                    placeholder="-"
                    value={expertSync.hrvMs ?? ""}
                    onChange={(e) => handleMetricInput("hrvMs", e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-sm text-[#241F19] placeholder:text-[#786D5C] tabular-nums min-h-[42px]"
                  />
                </label>
              </div>
            </div>

            {/* Group 2: Body & Nutrition */}
            <div className="p-4 rounded-xl bg-[#FCF8F2]/65 border border-[#E6DAC8] space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-[18px] sm:text-sm font-semibold text-[#241F19]">Tubuh &amp; Nutrisi</h4>
                <span className="text-base sm:text-xs text-[#7A633A] font-semibold tabular-nums">
                  Poin {typeof derived.BIO?.[1] === "number" ? derived.BIO[1].toFixed(1) : "—"}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="block text-sm sm:text-xs text-[#5C5243]">
                  Tinggi (cm)
                  <input
                    type="number"
                    min="120"
                    max="230"
                    placeholder="-"
                    value={expertSync.heightCm ?? ""}
                    onChange={(e) => handleMetricInput("heightCm", e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-sm text-[#241F19] placeholder:text-[#786D5C] tabular-nums min-h-[42px]"
                  />
                </label>
                <label className="block text-sm sm:text-xs text-[#5C5243]">
                  Berat (kg)
                  <input
                    type="number"
                    step="0.5"
                    min="30"
                    max="200"
                    placeholder="-"
                    value={expertSync.weightKg ?? ""}
                    onChange={(e) => handleMetricInput("weightKg", e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-sm text-[#241F19] placeholder:text-[#786D5C] tabular-nums min-h-[42px]"
                  />
                </label>
                <label className="block text-sm sm:text-xs text-[#5C5243]">
                  Lemak Tubuh (%)
                  <input
                    type="number"
                    step="0.5"
                    min="5"
                    max="60"
                    placeholder="-"
                    value={expertSync.bodyFatPct ?? ""}
                    onChange={(e) => handleMetricInput("bodyFatPct", e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-sm text-[#241F19] placeholder:text-[#786D5C] tabular-nums min-h-[42px]"
                  />
                </label>
                <label className="block text-sm sm:text-xs text-[#5C5243]">
                  Kalori (kkal)
                  <input
                    type="number"
                    step="50"
                    min="800"
                    max="5000"
                    placeholder="-"
                    value={expertSync.calories ?? ""}
                    onChange={(e) => handleMetricInput("calories", e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-sm text-[#241F19] placeholder:text-[#786D5C] tabular-nums min-h-[42px]"
                  />
                </label>
                <label className="col-span-2 block text-sm sm:text-xs text-[#5C5243]">
                  Asupan Protein (gram) — Target Otomatis{" "}
                  <strong className="text-[#241F19] tabular-nums">
                    {proteinTarget !== null ? `${proteinTarget}g/hari` : "—"}
                  </strong>
                  <input
                    type="number"
                    min="0"
                    max="350"
                    placeholder="-"
                    value={expertSync.proteinIntake ?? ""}
                    onChange={(e) => handleMetricInput("proteinIntake", e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-sm text-[#241F19] placeholder:text-[#786D5C] tabular-nums min-h-[42px]"
                  />
                </label>
              </div>
            </div>

            {/* Group 3: Room Environment */}
            <div className="p-4 rounded-xl bg-[#FCF8F2]/65 border border-[#E6DAC8] space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-[18px] sm:text-sm font-semibold text-[#241F19]">Ruang &amp; Lingkungan</h4>
                <span className="text-base sm:text-xs text-[#2F5480] font-semibold tabular-nums">
                  Poin {typeof envGroupScore === "number" ? envGroupScore.toFixed(1) : "—"}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="block text-sm sm:text-xs text-[#5C5243]">
                  Cahaya (Kelvin)
                  <input
                    type="number"
                    step="100"
                    min="1800"
                    max="7000"
                    placeholder="-"
                    value={expertSync.roomKelvin ?? ""}
                    onChange={(e) => handleMetricInput("roomKelvin", e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-sm text-[#241F19] placeholder:text-[#786D5C] tabular-nums min-h-[42px]"
                  />
                </label>
                <label className="block text-sm sm:text-xs text-[#5C5243]">
                  Terang (Lux)
                  <input
                    type="number"
                    step="25"
                    min="20"
                    max="1500"
                    placeholder="-"
                    value={expertSync.roomLux ?? ""}
                    onChange={(e) => handleMetricInput("roomLux", e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-sm text-[#241F19] placeholder:text-[#786D5C] tabular-nums min-h-[42px]"
                  />
                </label>
                <label className="block text-sm sm:text-xs text-[#5C5243]">
                  Kualitas Udara (AQI)
                  <input
                    type="number"
                    min="1"
                    max="300"
                    placeholder="-"
                    value={expertSync.roomAqi ?? ""}
                    onChange={(e) => handleMetricInput("roomAqi", e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-sm text-[#241F19] placeholder:text-[#786D5C] tabular-nums min-h-[42px]"
                  />
                </label>
                <label className="block text-sm sm:text-xs text-[#5C5243]">
                  Suhu Ruang (°C)
                  <input
                    type="number"
                    step="0.5"
                    min="14"
                    max="38"
                    placeholder="-"
                    value={expertSync.roomTempC ?? ""}
                    onChange={(e) => handleMetricInput("roomTempC", e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-sm text-[#241F19] placeholder:text-[#786D5C] tabular-nums min-h-[42px]"
                  />
                </label>
                <label className="col-span-2 block text-sm sm:text-xs text-[#5C5243]">
                  Kebisingan Ruang (dB)
                  <input
                    type="number"
                    min="20"
                    max="100"
                    placeholder="-"
                    value={expertSync.roomDb ?? ""}
                    onChange={(e) => handleMetricInput("roomDb", e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-[#E6DAC8] bg-[#FFFFFF] text-base sm:text-sm text-[#241F19] placeholder:text-[#786D5C] tabular-nums min-h-[42px]"
                  />
                </label>
              </div>
            </div>
          </div>

          {overrideCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm sm:text-xs text-[#5C5243] bg-[#FCF8F2]/65 px-3.5 py-2.5 rounded-xl border border-[#E6DAC8]">
              <span>
                {overrideCount} indikator sedang memakai angka slider manual (menimpa hitungan
                otomatis).
              </span>
              <button
                type="button"
                onClick={onClearOverrides}
                className="font-semibold text-[#A61B44] hover:underline cursor-pointer whitespace-nowrap"
              >
                Reset ke Otomatis
              </button>
            </div>
          )}
        </div>
      )}

      {/* Floating Translucent Popup for Locked Smart Device Features */}
      {devicePopupVisible && (
        <div
          role="status"
          aria-live="polite"
          data-testid="smart-device-notice"
          className={`fixed bottom-28 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-2rem)] px-5 py-3 rounded-2xl bg-[#1C1915]/85 backdrop-blur-md border border-[#FE5E89]/40 text-[#FCF8F2] shadow-xl text-base sm:text-xs font-medium flex items-center gap-2 transition-all duration-500 ${
            devicePopupFading ? "opacity-0 translate-y-2 pointer-events-none" : "opacity-100 translate-y-0"
          }`}
        >
          <span>
            Fitur ini belum dapat digunakan, follow us{" "}
            <a
              href="https://www.instagram.com/td.afterdth"
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold underline text-[#FE5E89] hover:text-white"
            >
              @<NaeviccWordmark />
            </a>
          </span>
        </div>
      )}
    </section>
  );
};
