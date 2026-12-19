import test from "node:test";
import assert from "node:assert/strict";
import {
  ARC_LOG_QUICK_TAGS,
  PARTICLE_LABELS,
  buildSeedProgressNotes,
  computeArcLogImpactPreview,
  computeMonthlyArcGeometry,
  computeWeeklyPatternAudit,
  createProgressNote,
  detectArcLogSignals,
  detectAutoSemuClassification,
  filterProgressNotes,
  formatPeriodLabel,
  getPeriodKey,
  normalizeCustomArcTag,
  sanitizeProgressNotes,
  summarizePeriodProgress,
} from "./progressNotes";
import { DEFAULT_LIFE_DECK } from "./lifeAreas";

test("createProgressNote validates empty title and content", () => {
  const invalid = createProgressNote({
    period: "daily",
    title: "   ",
    content: "  ",
  });
  assert.ok(invalid.error);
  assert.equal(invalid.entry, undefined);
});

test("createProgressNote creates daily unexpected event note with derived periodKey", () => {
  const res = createProgressNote({
    period: "daily",
    dateIso: "2026-12-09",
    category: "unexpected",
    areaKey: "ROL",
    impact: "drain",
    title: "Deadline klien maju mendadak",
    content: "Klien meminta presentasi dimajukan 2 hari dari jadwal awal.",
    nowMs: 1796800000000,
  });
  assert.equal(res.error, undefined);
  assert.ok(res.entry);
  assert.equal(res.entry.period, "daily");
  assert.equal(res.entry.periodKey, "2026-12-09");
  assert.equal(res.entry.category, "unexpected");
  assert.equal(res.entry.areaKey, "ROL");
  assert.equal(res.entry.impact, "drain");
});

test("getPeriodKey & formatPeriodLabel resolve daily, weekly, and monthly keys cleanly", () => {
  const sampleDate = new Date(2026, 11, 9); // Dec 9, 2026 (Wednesday, ISO week 50)
  assert.equal(getPeriodKey("daily", sampleDate), "2026-12-09");
  assert.equal(getPeriodKey("weekly", sampleDate), "2026-W50");
  assert.equal(getPeriodKey("monthly", sampleDate), "2026-12");

  assert.match(formatPeriodLabel("daily", "2026-12-09"), /9 Des 2026/);
  assert.equal(formatPeriodLabel("weekly", "2026-W50"), "Minggu 50 · 2026");
  assert.equal(formatPeriodLabel("monthly", "2026-12"), "Desember 2026");
});

test("summarizePeriodProgress aggregates daily unexpected events, completed actions, and weekly/monthly notes", () => {
  const refDate = new Date(2026, 11, 9);
  const d1 = createProgressNote({
    period: "daily",
    dateIso: "2026-12-09",
    category: "unexpected",
    areaKey: "ROL",
    impact: "drain",
    title: "Rapat darurat",
    content: "Jadwal berubah sore ini",
    nowMs: refDate.getTime(),
  }).entry!;
  const d2 = createProgressNote({
    period: "daily",
    dateIso: "2026-12-08",
    category: "progress",
    areaKey: "BIO",
    impact: "boost",
    title: "Olahraga pagi",
    content: "Jalan cepat 30 menit",
    nowMs: refDate.getTime() - 86400000,
  }).entry!;
  const w1 = createProgressNote({
    period: "weekly",
    dateIso: "2026-12-09",
    category: "progress",
    areaKey: "ROL",
    title: "Review minggu 50",
    content: "Tetap tenang meski ada perubahan mendadak.",
    highlightNext: "Siapkan buffer 30 menit tiap sore",
    nowMs: refDate.getTime(),
  }).entry!;

  const logs = [
    {
      id: "log1",
      actionId: "act1",
      title: "Berani tolak lembur tidak perlu",
      areaKey: "ROL" as const,
      completedAtMs: refDate.getTime(),
      impactNote: "+0.2 ROL",
      scope: "self" as const,
    },
  ];

  const weeklySummary = summarizePeriodProgress([d1, d2, w1], logs, "weekly", DEFAULT_LIFE_DECK, refDate);
  assert.equal(weeklySummary.dailyCountInWindow, 2);
  assert.equal(weeklySummary.unexpectedCountInWindow, 1);
  assert.equal(weeklySummary.progressCountInWindow, 1);
  assert.equal(weeklySummary.periodNotesCount, 1);
  assert.equal(weeklySummary.completedActionsInWindow, 1);
  assert.equal(weeklySummary.topMentionedArea, "ROL");

  const filteredUnexpected = filterProgressNotes([d1, d2, w1], "daily", "unexpected");
  assert.equal(filteredUnexpected.length, 1);
  assert.equal(filteredUnexpected[0].id, d1.id);

  const sanitized = sanitizeProgressNotes([d1, { bad: true }, null, w1]);
  assert.equal(sanitized.length, 2);
});

test("detectArcLogSignals detects all 9 Navax axes and Quick Tags from Indonesian keywords", () => {
  const sampleCases = [
    { area: "BIO", text: "Badan capek dan ngantuk karena begadang" },
    { area: "PSY", text: "Hati cemas dan emosi tegang seharian" },
    { area: "SPI", text: "Menjaga makna, doa, dan prinsip batin" },
    { area: "INT", text: "Otak overthinking saat menyusun strategi dan analisis" },
    { area: "AEX", text: "Menulis musik dan desain dengan inspirasi seni" },
    { area: "SOC", text: "Ngobrol dengan teman dan menjaga batas ajakan tim" },
    { area: "ROL", text: "Lembur proyek dan revisi deadline klien" },
    { area: "FIN", text: "Membayar tagihan dan menjaga tabungan keuangan" },
    { area: "ENV", text: "Merapikan meja dan kamar agar ruangan bersih" },
  ] as const;

  for (const sc of sampleCases) {
    const res = detectArcLogSignals(sc.text);
    assert.equal(res.detectedArea, sc.area, `Expected ${sc.area} for "${sc.text}"`);
    assert.ok(res.suggestedTags.length >= 2);
  }
});

test("computeArcLogImpactPreview applies Ruang Lapang extra synergy vs Hold Kritis trade-off", () => {
  const scores = { ...DEFAULT_LIFE_DECK };

  // Ruang Lapang (>35% and Hold >= Move) + positive tag -> Primer + Sinergi Alami (0.2) + Sinergi Ekstra (0.1)
  const lapang = computeArcLogImpactPreview({
    text: "Berhasil jaga batas dengan menolak ajakan lembur dan tetap tenang",
    selectedTags: ["#JagaBatas"],
    manualArea: "ROL",
    currentHoldScore: 6.3, // 70%
    currentMoveScore: 5.5,
    currentScores: scores,
  });
  assert.equal(lapang.holdZoneStatus, "lapang");
  assert.equal(lapang.perAreaNetDelta.ROL, 0.3);
  assert.equal(lapang.perAreaNetDelta.FIN, 0.2); // ROL natural synergy
  assert.equal(lapang.perAreaNetDelta.INT, 0.1); // ROL extra synergy when Ruang Lapang
  assert.equal(lapang.deltas.some((d) => d.kind === "tradeoff"), false);
  assert.equal(lapang.particleType, "spark");

  // Hold Kritis / Burnout (<=35%) + drain tag -> Primer + Trade-Off (-0.1)
  const kritis = computeArcLogImpactPreview({
    text: "Lembur deadline klien bikin badan lelah dan terkuras",
    selectedTags: ["#KurasRuang"],
    manualArea: "ROL",
    currentHoldScore: 3.15, // 35%
    currentMoveScore: 6.4,
    currentScores: scores,
  });
  assert.equal(kritis.holdZoneStatus, "kritis");
  assert.equal(kritis.perAreaNetDelta.ROL, -0.3);
  assert.equal(kritis.perAreaNetDelta.BIO, -0.1); // ROL burnout trade-off
  assert.equal(kritis.deltas.some((d) => d.kind === "tradeoff"), true);
  assert.equal(kritis.particleType, "ripple");
  assert.ok(kritis.projectedHoldPct < kritis.currentHoldPct);
});

test("buildSeedProgressNotes, computeWeeklyPatternAudit, and computeMonthlyArcGeometry compute valid analytics", () => {
  const refDate = new Date(2026, 11, 9, 14, 0, 0);
  const seeds = buildSeedProgressNotes(refDate);
  assert.equal(seeds.length, 4);
  assert.ok(seeds.every((s) => s.period === "daily" && (s.quickTags?.length ?? 0) > 0));

  const audit = computeWeeklyPatternAudit(seeds, DEFAULT_LIFE_DECK, refDate);
  assert.equal(audit.axisDeltas.length, 9);
  assert.equal(audit.entriesCount7Days, 4);
  assert.ok(audit.tagDistribution.some((t) => t.count > 0));
  assert.ok(audit.mostVulnerableTradeoffArea !== null);

  const monthly = computeMonthlyArcGeometry(seeds, DEFAULT_LIFE_DECK, 68, refDate);
  assert.equal(monthly.weeklyCurve.length, 4);
  assert.equal(monthly.axisNetGrowth30d.length, 9);
  assert.equal(
    monthly.particleCounts.spark + monthly.particleCounts.ripple + monthly.particleCounts.dust,
    4
  );
  assert.equal(monthly.totalParticles, 4);
});

test("normalizeCustomArcTag, custom hashtag impact preview, and legacy tag sanitization work cleanly", () => {
  assert.equal(normalizeCustomArcTag("Fokus Pagi!"), "#FokusPagi");
  assert.equal(normalizeCustomArcTag("##Jaga_Ritme"), "#Jaga_Ritme");
  assert.equal(normalizeCustomArcTag("a"), null);

  const customPreview = computeArcLogImpactPreview({
    text: "Menulis jurnal sebelum kerja",
    selectedTags: ["#FokusPagi"],
    manualArea: "AEX",
    currentHoldScore: 6.0,
    currentMoveScore: 5.5,
    currentScores: DEFAULT_LIFE_DECK,
  });
  assert.equal(customPreview.holdPctDelta, 2);
  assert.equal(customPreview.perAreaNetDelta.AEX, 0.2);

  const sanitized = sanitizeProgressNotes([
    {
      id: "legacy-1",
      period: "daily",
      periodKey: "2026-12-10",
      category: "progress",
      areaKey: "ROL",
      title: "Menolak lembur",
      content: "Menolak lembur",
      quickTags: ["#TahuPorsi", "#TahanRiak", "Fokus Pagi"],
      createdAtMs: 1796800000000,
    },
    {
      id: "legacy-men-1",
      period: "daily",
      periodKey: "2026-12-10",
      category: "reflection",
      areaKey: "MEN",
      title: "Menjaga ketenangan hati",
      content: "Menjaga ketenangan hati",
      axisDeltas: [
        {
          areaKey: "MEN",
          delta: 0.2,
          kind: "primer",
          label: "Primer · MEN",
          reason: "Legacy entry",
        },
      ],
      createdAtMs: 1796800000100,
    },
  ]);
  assert.equal(sanitized.length, 2);
  const rolItem = sanitized.find((n) => n.id === "legacy-1");
  const menItem = sanitized.find((n) => n.id === "legacy-men-1");
  assert.deepEqual(rolItem?.quickTags, [
    "#PahamiKapasitas",
    "#JagaKetenangan",
    "#FokusPagi",
  ]);
  assert.equal(menItem?.areaKey, "PSY");
  assert.equal(menItem?.axisDeltas?.[0]?.areaKey, "PSY");
  assert.equal(menItem?.axisDeltas?.[0]?.label, "Primer · PSY");
});

test("PSY, BIO, and INT keywords are strictly separated and all cross-axis references point to BIO/PSY", async () => {
  const { NAVAX_AXIS_RESONANCE_MATRIX } = await import("./progressNotes");

  assert.equal(NAVAX_AXIS_RESONANCE_MATRIX.BIO.shortLabel, "Ritme Tubuh");
  assert.equal(NAVAX_AXIS_RESONANCE_MATRIX.PSY.shortLabel, "Hati & Pikiran");
  assert.equal(NAVAX_AXIS_RESONANCE_MATRIX.BIO.naturalSynergy.areaKey, "PSY");
  assert.equal(NAVAX_AXIS_RESONANCE_MATRIX.SPI.naturalSynergy.areaKey, "PSY");
  assert.equal(NAVAX_AXIS_RESONANCE_MATRIX.AEX.naturalSynergy.areaKey, "PSY");
  assert.equal(NAVAX_AXIS_RESONANCE_MATRIX.SOC.naturalSynergy.areaKey, "PSY");
  assert.equal(NAVAX_AXIS_RESONANCE_MATRIX.SOC.tradeoff.areaKey, "PSY");
  assert.equal(NAVAX_AXIS_RESONANCE_MATRIX.FIN.tradeoff.areaKey, "PSY");
  assert.equal(NAVAX_AXIS_RESONANCE_MATRIX.ENV.naturalSynergy.areaKey, "BIO");
  assert.equal(NAVAX_AXIS_RESONANCE_MATRIX.ENV.extraSynergy.areaKey, "PSY");
  assert.equal(NAVAX_AXIS_RESONANCE_MATRIX.ROL.tradeoff.areaKey, "BIO");

  // Strict keyword separation
  assert.equal(
    detectArcLogSignals("Ritme biologis hormon imun terganggu karena kurang tidur dan lapar").detectedArea,
    "BIO"
  );
  assert.equal(
    detectArcLogSignals("Overthinking bikin baterai sosial dan mental burnout, dopamin habis").detectedArea,
    "PSY"
  );
  assert.equal(
    detectArcLogSignals("Kondisi psikis lagi sensitif tapi mulai lega").detectedArea,
    "PSY"
  );
  assert.equal(
    detectArcLogSignals("Mengasah logika dan membaca wawasan strategi baru").detectedArea,
    "INT"
  );
});

test("Progress notes preserve isSemu flag and migrate legacy PHY axis references to BIO", () => {
  const semuNote = createProgressNote({
    period: "daily",
    dateIso: "2026-12-12",
    category: "unexpected",
    areaKey: "BIO",
    impact: "drain",
    title: "Kurang tidur sementara",
    content: "Ritme tubuh turun sementara karena lembur malam.",
    isSemu: true,
    axisDeltas: [
      {
        areaKey: "BIO",
        delta: -0.3,
        kind: "primer",
        label: "Primer · BIO",
        reason: "Efek sementara",
      },
    ],
    nowMs: 1797000000000,
  }).entry!;

  assert.equal(semuNote.isSemu, true);

  const sanitized = sanitizeProgressNotes([
    semuNote,
    {
      id: "legacy-phy-1",
      period: "daily",
      periodKey: "2026-12-10",
      category: "progress",
      areaKey: "PHY",
      title: "Latihan fisik",
      content: "Olahraga pagi",
      axisDeltas: [
        {
          areaKey: "PHY",
          delta: 0.2,
          kind: "primer",
          label: "Primer · PHY",
          reason: "Legacy PHY",
        },
      ],
      createdAtMs: 1796800000200,
    },
  ]);

  assert.equal(sanitized.length, 2);
  assert.equal(sanitized[0].isSemu, true);
  assert.equal(sanitized[1].areaKey, "BIO");
  assert.equal(sanitized[1].axisDeltas?.[0]?.areaKey, "BIO");
  assert.equal(sanitized[1].axisDeltas?.[0]?.label, "Primer · BIO");
});

test("detectAutoSemuClassification automatically routes temporary events to Semu and consistent activities to Base", () => {
  // Temporary negative event -> automatic Semu (~)
  const macet = detectAutoSemuClassification("Terjebak macet dan hujan deras bikin telat dan capek", []);
  assert.equal(macet.isSemu, true);

  // Temporary positive spike -> automatic Semu (~)
  const kejutan = detectAutoSemuClassification("Dapat traktir dan bonus dadakan hari ini", []);
  assert.equal(kejutan.isSemu, true);

  // Consistent activity / habit -> automatic Permanent Base
  const olahraga = detectAutoSemuClassification(
    "Mulai rutin olahraga pagi dan menabung tiap hari",
    ["#AmanTerkendali"]
  );
  assert.equal(olahraga.isSemu, false);

  // Neutral or single mild everyday expression -> stays Permanent Base under strict threshold
  const neutralDaily = detectAutoSemuClassification("Makan siang bersama rekan", []);
  assert.equal(neutralDaily.isSemu, false);
  const mildDaily = detectAutoSemuClassification("Agak ngantuk", []);
  assert.equal(mildDaily.isSemu, false);

  // Preview propagates automatic Semu decision seamlessly
  const previewEvent = computeArcLogImpactPreview({
    text: "Lembur mendadak bikin begadang",
    selectedTags: ["#InterupsiMendadak"],
    currentHoldScore: 5.5,
    currentMoveScore: 5.0,
    currentScores: DEFAULT_LIFE_DECK,
  });
  assert.equal(previewEvent.isSemu, true);

  const previewHabit = computeArcLogImpactPreview({
    text: "Belajar kursus rutin dan merapikan sistem kerja",
    selectedTags: ["#AmanTerkendali"],
    currentHoldScore: 6.2,
    currentMoveScore: 5.4,
    currentScores: DEFAULT_LIFE_DECK,
  });
  assert.equal(previewHabit.isSemu, false);
});

test("Debu Orbit, Percikan Emas, and Riak Gelombang are removed from tag summaries and labels", () => {
  const forbidden = ["Debu Orbit", "Percikan Emas", "Riak Gelombang"];
  for (const tagMeta of ARC_LOG_QUICK_TAGS) {
    for (const word of forbidden) {
      assert.equal(tagMeta.particleLabel.includes(word), false);
      assert.equal(tagMeta.summary.includes(word), false);
    }
  }
  for (const label of Object.values(PARTICLE_LABELS)) {
    for (const word of forbidden) {
      assert.equal(label.includes(word), false);
    }
  }
});


