import React, { useState } from "react";
import {
  Activity,
  ArrowRight,
  BookOpen,
  Calculator,
  ChevronDown,
  ChevronUp,
  Flame,
  Info,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { LIFE_AREAS, LIFE_AREA_ORDER } from "../lib/lifeAreas";
import {
  ACTION_CROSS_IMPACT_RULES,
  computeDynamicActionDelta,
  computeMoveAndHold,
  computeSecondaryActionImpacts,
} from "../lib/engine";
import { LifeAreaSymbol } from "./LifeAreaSymbol";
import { NaeviccWordmark } from "./NaeviccWordmark";
import type { LifeAreaKey, PotentialKeyProfile } from "../lib/types";

interface CalculationOverviewTableProps {
  profile: PotentialKeyProfile;
  initialArea?: LifeAreaKey;
}

export const CalculationOverviewTable: React.FC<CalculationOverviewTableProps> = ({
  profile,
  initialArea = "ROL",
}) => {
  const [selectedPreviewArea, setSelectedPreviewArea] = useState<LifeAreaKey>(initialArea);
  const [activeSubTab, setActiveSubTab] = useState<"matrix" | "formulas">("matrix");
  const [isExpanded, setIsExpanded] = useState<boolean>(true);

  const mh = computeMoveAndHold(profile);
  const previewPrimaryDelta = computeDynamicActionDelta(profile, selectedPreviewArea);
  const previewSecondaryImpacts = computeSecondaryActionImpacts(
    profile,
    selectedPreviewArea,
    previewPrimaryDelta
  );

  return (
    <div
      data-testid="calculation-overview-table"
      className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl p-4 sm:p-6 space-y-4 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6DAC8] pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#241F19] text-[#FE5E89] flex items-center justify-center shrink-0">
            <Calculator className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-lg sm:text-xl text-[#241F19] leading-tight">
              Daftar Perhitungan Keseluruhan &amp; Matriks Dampak
            </h2>
            <p className="text-xs text-[#5C5243]">
              Transparansi rumus matematis, dampak lintas aspek, dan kalkulasi dinamis <NaeviccWordmark className="font-semibold text-[#241F19]" />.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#E6DAC8] bg-[#FCF8F2]/75 p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveSubTab("matrix")}
              className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                activeSubTab === "matrix"
                  ? "bg-[#241F19] text-[#FCF8F2] shadow-xs"
                  : "text-[#5C5243] hover:text-[#241F19]"
              }`}
            >
              Matriks Dampak Lintas Aspek
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab("formulas")}
              className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                activeSubTab === "formulas"
                  ? "bg-[#241F19] text-[#FCF8F2] shadow-xs"
                  : "text-[#5C5243] hover:text-[#241F19]"
              }`}
            >
              Arsitektur Rumus
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-1.5 rounded-lg border border-[#E6DAC8] hover:bg-[#F4EBDD] text-[#5C5243] cursor-pointer"
            aria-label={isExpanded ? "Sembunyikan rincian tabel" : "Buka rincian tabel"}
          >
            {isExpanded ? (
              <ChevronUp className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {isExpanded && activeSubTab === "matrix" && (
        <div className="space-y-4">
          {/* Live Dynamic Action Preview Box for Current Profile */}
          <div className="p-3.5 sm:p-4 rounded-xl bg-[#1C1915] text-[#FCF8F2] border border-[#C4AC82]/55 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#FE5E89]" aria-hidden="true" />
                <span className="text-xs font-bold text-[#FE5E89] uppercase tracking-wider">
                  Simulasi Live Dampak Aksi Profilmu
                </span>
              </div>
              <span className="text-[11px] text-[#F4EBDD] tabular-nums">
                Ruang Tampung saat ini: <strong>{mh.effectiveHold.toFixed(1)}</strong> ·{" "}
                {mh.burnoutWarning ? "Risiko Beban Tinggi" : "Kapasitas Stabil"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-[#E6DAC8] mr-1">Pilih Aspek Aksi:</span>
              {LIFE_AREA_ORDER.map((areaKey) => {
                const active = selectedPreviewArea === areaKey;
                return (
                  <button
                    key={areaKey}
                    type="button"
                    onClick={() => setSelectedPreviewArea(areaKey)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      active
                        ? "bg-[#FE5E89] text-[#241F19] border-[#FE5E89]"
                        : "bg-[#2A241E] text-[#F4EBDD] border-[#4A4136] hover:bg-[#3A3229]"
                    }`}
                  >
                    <LifeAreaSymbol area={areaKey} className="w-3.5 h-3.5" />
                    <span>{areaKey}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 text-xs">
              <div className="p-2.5 rounded-lg bg-[#12100E] border border-[#3A3229]">
                <span className="text-[10px] text-[#E6DAC8] block uppercase tracking-wider">
                  Dampak Primer ({selectedPreviewArea})
                </span>
                <span className="font-display text-base font-bold text-[#FE5E89] tabular-nums">
                  +{previewPrimaryDelta.toFixed(1)}
                </span>
                <span className="text-[11px] text-[#F4EBDD]/80 block mt-0.5">
                  Poin langsung memperbarui {LIFE_AREAS[selectedPreviewArea].title}.
                </span>
              </div>

              <div className="sm:col-span-2 p-2.5 rounded-lg bg-[#12100E] border border-[#3A3229]">
                <span className="text-[10px] text-[#E6DAC8] block uppercase tracking-wider">
                  Dampak Sekunder Otomatis (Lintas Aspek)
                </span>
                {previewSecondaryImpacts.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    {previewSecondaryImpacts.map((imp) => (
                      <span
                        key={imp.areaKey}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold tabular-nums ${
                          imp.type === "synergy"
                            ? "bg-[#C4AC82]/25 text-[#FCF8F2] border border-[#C4AC82]"
                            : "bg-[#FE5E89]/20 text-[#FE5E89] border border-[#FE5E89]/60"
                        }`}
                        title={imp.reason}
                      >
                        {imp.label} ({imp.type === "synergy" ? "Sinergi" : "Trade-Off"})
                      </span>
                    ))}
                    <span className="text-[11px] text-[#F4EBDD]/80 block w-full mt-1">
                      {previewSecondaryImpacts.map((i) => i.reason).join(" · ")}
                    </span>
                  </div>
                ) : (
                  <p className="text-xs text-[#F4EBDD]/80 mt-1">
                    Netral · Aspek penopang stabil tanpa gesekan sekunder.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Master 9-Area Matrix Table */}
          <div className="overflow-x-auto rounded-xl border border-[#E6DAC8]">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#FCF8F2]/85 text-[#241F19] border-b border-[#E6DAC8]">
                  <th className="py-2.5 px-3 font-semibold">Aspek Utama</th>
                  <th className="py-2.5 px-3 font-semibold">Dampak Primer</th>
                  <th className="py-2.5 px-3 font-semibold text-[#7A633A]">
                    Sinergi Sekunder Alami (+)
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-[#2F5480]">
                    Sinergi Ekstra (Hold ≥ 6.4)
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-[#A61B44]">
                    Trade-Off Beban (-) saat Hold Tipis
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6DAC8] bg-[#FFFFFF]">
                {LIFE_AREA_ORDER.map((key) => {
                  const meta = LIFE_AREAS[key];
                  const rule = ACTION_CROSS_IMPACT_RULES[key];
                  const isSelected = selectedPreviewArea === key;
                  return (
                    <tr
                      key={key}
                      onClick={() => setSelectedPreviewArea(key)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? "bg-[#F4EBDD]/70" : "hover:bg-[#FCF8F2]/50"
                      }`}
                    >
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <LifeAreaSymbol area={key} className="w-4 h-4 text-[#C4AC82] shrink-0" />
                          <span className="font-bold text-[#241F19]">{key}</span>
                          <span className="text-[#5C5243] truncate max-w-[110px]">
                            {meta.subtitle}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-[#7A633A] tabular-nums">
                        +0.1 ~ +0.5
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="inline-block px-1.5 py-0.5 rounded bg-[#7D753D]/15 text-[#554F24] font-bold tabular-nums border border-[#7D753D]/55 mr-1.5">
                          +{rule.naturalSynergy}
                        </span>
                        <span className="text-[#5C5243] text-[11px]">{rule.synergyReason}</span>
                      </td>
                      <td className="py-2.5 px-3">
                        {rule.extendedSynergy ? (
                          <>
                            <span className="inline-block px-1.5 py-0.5 rounded bg-[#6992C1]/15 text-[#2F5480] font-bold tabular-nums border border-[#6992C1]/45 mr-1.5">
                              +{rule.extendedSynergy}
                            </span>
                            <span className="text-[#5C5243] text-[11px]">
                              {rule.extendedReason}
                            </span>
                          </>
                        ) : (
                          <span className="text-[#786D5C]">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        {rule.tradeoffTarget ? (
                          <>
                            <span className="inline-block px-1.5 py-0.5 rounded bg-[#FE5E89]/15 text-[#A61B44] font-bold tabular-nums border border-[#FE5E89]/45 mr-1.5">
                              -{rule.tradeoffTarget}
                            </span>
                            <span className="text-[#5C5243] text-[11px]">
                              {rule.tradeoffConditionReason}
                            </span>
                          </>
                        ) : (
                          <span className="text-[#786D5C]">Netral (tidak menguras)</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {isExpanded && activeSubTab === "formulas" && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {/* Box 1 */}
            <div className="p-3.5 rounded-xl bg-[#FCF8F2]/65 border border-[#E6DAC8] space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-[#241F19]">
                <span className="w-5 h-5 rounded-md bg-[#C4AC82] text-[#241F19] inline-flex items-center justify-center text-[10px] font-bold">
                  1
                </span>
                <span>Skor Poin Navax (Weighted Branch Formula)</span>
              </div>
              <p className="font-mono text-[11px] bg-[#FFFFFF] p-2 rounded-lg border border-[#E6DAC8] text-[#241F19]">
                D_k = (1 - n/9) × Base_cal + (n/9) × Avg(Indikator_k) + Δ_habit + Δ_aksi
              </p>
              <p className="text-[#5C5243] leading-relaxed text-[11px]">
                Tiap indikator aspek yang diisi mengambil porsi 1/9 (11.1%) bobot dari nilai dasar,
                membuat skor Navax mencerminkan kebiasaan dan aksi nyata secara proporsional.
              </p>
            </div>

            {/* Box 2 */}
            <div className="p-3.5 rounded-xl bg-[#FCF8F2]/65 border border-[#E6DAC8] space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-[#241F19]">
                <span className="w-5 h-5 rounded-md bg-[#6992C1] text-[#FFFFFF] inline-flex items-center justify-center text-[10px] font-bold">
                  2
                </span>
                <span>Quick Check-In (Kalibrasi 60%)</span>
              </div>
              <p className="font-mono text-[11px] bg-[#FFFFFF] p-2 rounded-lg border border-[#E6DAC8] text-[#241F19]">
                Base_cal = 0.4 × Base + 0.6 × QuickCheckIn
              </p>
              <p className="text-[#5C5243] leading-relaxed text-[11px]">
                Saat melakukan check-in 9 pertanyaan, skor check-in mengambil 60% bobot skor awal
                untuk merespons perubahan mood atau kondisi harian secara fleksibel.
              </p>
            </div>

            {/* Box 3 */}
            <div className="p-3.5 rounded-xl bg-[#FCF8F2]/65 border border-[#E6DAC8] space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-[#241F19]">
                <span className="w-5 h-5 rounded-md bg-[#FE5E89] text-[#241F19] inline-flex items-center justify-center text-[10px] font-bold">
                  3
                </span>
                <span>Daya Gerak (Base &amp; Effective Move)</span>
              </div>
              <p className="font-mono text-[11px] bg-[#FFFFFF] p-2 rounded-lg border border-[#E6DAC8] text-[#241F19]">
                BaseMove = ROL×0.34 + INT×0.24 + BIO×0.24 + FIN×0.18 + Goal(0.25) + Move(0.25)
              </p>
              <p className="text-[#5C5243] leading-relaxed text-[11px]">
                Digerakkan oleh eksekusi peran, ketajaman otak, stamina tubuh, dan sarana materi.
                Jika Ruang Tampung lega, mendapat bonus dorongan gerak (Support to Move).
              </p>
            </div>

            {/* Box 4 */}
            <div className="p-3.5 rounded-xl bg-[#FCF8F2]/65 border border-[#E6DAC8] space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-[#241F19]">
                <span className="w-5 h-5 rounded-md bg-[#6992C1] text-[#FFFFFF] inline-flex items-center justify-center text-[10px] font-bold">
                  4
                </span>
                <span>Ruang Tampung (Base &amp; Effective Hold)</span>
              </div>
              <p className="font-mono text-[11px] bg-[#FFFFFF] p-2 rounded-lg border border-[#E6DAC8] text-[#241F19]">
                BaseHold = PSY×0.32 + SPI×0.22 + ENV×0.20 + SOC×0.16 + HAB×0.10 + HoldNote(0.30)
              </p>
              <p className="text-[#5C5243] leading-relaxed text-[11px]">
                Dibangun dari ketenangan batin, pegangan prinsip, keteraturan ruang, dan dukungan
                sosial. Terkuras bila dorongan gerak terlalu jauh melampaui jeda istirahat.
              </p>
            </div>

            {/* Box 5 */}
            <div className="p-3.5 rounded-xl bg-[#FCF8F2]/65 border border-[#E6DAC8] space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-[#241F19]">
                <span className="w-5 h-5 rounded-md bg-[#FE5E89] text-[#241F19] inline-flex items-center justify-center text-[10px] font-bold">
                  5
                </span>
                <span>Tekanan Tampung (Pressure to Hold)</span>
              </div>
              <p className="font-mono text-[11px] bg-[#FFFFFF] p-2 rounded-lg border border-[#E6DAC8] text-[#241F19]">
                Pressure = max(0, Gap×0.55 + HurdleLoad - RecoveryBuffer×0.5)
              </p>
              <p className="text-[#5C5243] leading-relaxed text-[11px]">
                Effective Hold = Base Hold - Pressure. Bila Effective Move - Effective Hold ≥ 1.8
                atau Hold &lt; 4.5, sistem membunyikan peringatan kelelahan (Burnout Warning).
              </p>
            </div>

            {/* Box 6 */}
            <div className="p-3.5 rounded-xl bg-[#FCF8F2]/65 border border-[#E6DAC8] space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-[#241F19]">
                <span className="w-5 h-5 rounded-md bg-[#C4AC82] text-[#241F19] inline-flex items-center justify-center text-[10px] font-bold">
                  6
                </span>
                <span>Co÷sync &amp; Efek Ripple Antar Hubungan</span>
              </div>
              <p className="font-mono text-[11px] bg-[#FFFFFF] p-2 rounded-lg border border-[#E6DAC8] text-[#241F19]">
                Resonance = ∑ W_k × max(0, 1 - |s_A - s_B| / 18) × 100 + SalingTopang - KurasSepihak
              </p>
              <p className="text-[#5C5243] leading-relaxed text-[11px]">
                Bobot dihitung spesifik menurut lensa hubungan (Pasangan, Sahabat, Rekan Kerja,
                Keluarga, Guru, Komunitas, atau Kustom) dan memicu penyesuaian Dumbbell tiap area.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
