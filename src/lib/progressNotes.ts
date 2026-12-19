import { LIFE_AREAS, LIFE_AREA_ORDER } from "./lifeAreas";
import type {
  ActionLogItem,
  ArcLogQuickTag,
  ArcParticleType,
  AxisDeltaBreakdownItem,
  DailyNoteCategory,
  HoldZoneStatus,
  LifeAreaKey,
  LifeDeckScores,
  ProgressImpactLevel,
  ProgressNoteEntry,
  ProgressPeriod,
} from "./types";

const MONTHS_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const SHORT_MONTHS_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agt",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

const DAYS_ID = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function toLocalDateIso(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function getIsoWeekKey(date: Date = new Date()): string {
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${pad2(weekNo)}`;
}

export function getPeriodKey(period: ProgressPeriod, date: Date = new Date()): string {
  if (period === "daily") {
    return toLocalDateIso(date);
  }
  if (period === "weekly") {
    return getIsoWeekKey(date);
  }
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

export function parseLocalIsoDate(dateIso: string): Date | null {
  const match = dateIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const dt = new Date(year, month, day);
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() !== month ||
    dt.getDate() !== day
  ) {
    return null;
  }
  return dt;
}

export function formatPeriodLabel(period: ProgressPeriod, periodKey: string): string {
  if (period === "daily") {
    const dt = parseLocalIsoDate(periodKey);
    if (!dt) return periodKey;
    return `${DAYS_ID[dt.getDay()]}, ${dt.getDate()} ${SHORT_MONTHS_ID[dt.getMonth()]} ${dt.getFullYear()}`;
  }
  if (period === "weekly") {
    const match = periodKey.match(/^(\d{4})-W(\d{2})$/);
    if (!match) return periodKey;
    return `Minggu ${Number(match[2])} · ${match[1]}`;
  }
  const monthMatch = periodKey.match(/^(\d{4})-(\d{2})$/);
  if (!monthMatch) return periodKey;
  const monthIdx = Math.max(0, Math.min(11, Number(monthMatch[2]) - 1));
  return `${MONTHS_ID[monthIdx]} ${monthMatch[1]}`;
}

export interface NavaxMatrixRule {
  areaKey: LifeAreaKey;
  shortLabel: string;
  keywords: string[];
  naturalSynergy: {
    areaKey: LifeAreaKey;
    reason: string;
  };
  extraSynergy: {
    areaKey: LifeAreaKey;
    reason: string;
  };
  tradeoff: {
    areaKey: LifeAreaKey;
    reason: string;
  };
}

export const NAVAX_AXIS_RESONANCE_MATRIX: Record<LifeAreaKey, NavaxMatrixRule> = {
  BIO: {
    areaKey: "BIO",
    shortLabel: "Ritme Tubuh",
    keywords: [
      "badan",
      "capek",
      "lelah",
      "ngantuk",
      "begadang",
      "sakit",
      "olahraga",
      "gerak",
      "tidur",
      "segar",
      "pulih",
      "stamina",
      "fisik",
      "makan",
      "minum",
      "haus",
      "lapar",
      "hormon",
      "imun",
      "biologi",
      "ritme",
    ],
    naturalSynergy: {
      areaKey: "PSY",
      reason: "Kebugaran meredakan tegang & menyegarkan mood",
    },
    extraSynergy: {
      areaKey: "ENV",
      reason: "Tubuh prima mendorong penataan ruang",
    },
    tradeoff: {
      areaKey: "AEX",
      reason: "Kelelahan fisik ekstrem menumpulkan kepekaan rasa",
    },
  },
  PSY: {
    areaKey: "PSY",
    shortLabel: "Hati & Pikiran",
    keywords: [
      "hati",
      "perasaan",
      "mood",
      "cemas",
      "stres",
      "sedih",
      "marah",
      "lega",
      "tenang",
      "damai",
      "hening",
      "emosi",
      "psikis",
      "mental",
      "baterai sosial",
      "burnout",
      "dopamin",
      "overthinking",
    ],
    naturalSynergy: {
      areaKey: "SPI",
      reason: "Pikiran hening memperdalam penghayatan makna",
    },
    extraSynergy: {
      areaKey: "SOC",
      reason: "Hati lapang memancarkan kehangatan relasi",
    },
    tradeoff: {
      areaKey: "BIO",
      reason: "Tekanan batin & emosi berlebih memicu keluhan fisik",
    },
  },
  SPI: {
    areaKey: "SPI",
    shortLabel: "Makna",
    keywords: [
      "makna",
      "prinsip",
      "arah",
      "nilai",
      "ikhlas",
      "syukur",
      "doa",
      "tujuan",
      "niat",
      "keyakinan",
      "batin",
    ],
    naturalSynergy: {
      areaKey: "PSY",
      reason: "Prinsip kokoh memberi ketenangan batin",
    },
    extraSynergy: {
      areaKey: "ROL",
      reason: "Arah jelas mengokohkan dedikasi peran",
    },
    tradeoff: {
      areaKey: "AEX",
      reason: "Kekakuan prinsip membatasi kelenturan ekspresi",
    },
  },
  INT: {
    areaKey: "INT",
    shortLabel: "Otak",
    keywords: [
      "otak",
      "mikir",
      "fokus",
      "belajar",
      "ide",
      "analisis",
      "strategi",
      "bingung",
      "pusing",
      "baca",
      "wawasan",
      "logika",
    ],
    naturalSynergy: {
      areaKey: "ROL",
      reason: "Analisis tajam mempercepat efektivitas kerja",
    },
    extraSynergy: {
      areaKey: "AEX",
      reason: "Wawasan memperkaya imajinasi & kreativitas",
    },
    tradeoff: {
      areaKey: "BIO",
      reason: "Beban analisis & screen-time panjang menguras stamina",
    },
  },
  AEX: {
    areaKey: "AEX",
    shortLabel: "Rasa",
    keywords: [
      "rasa",
      "karya",
      "seni",
      "desain",
      "musik",
      "ekspresi",
      "estetika",
      "bosan",
      "hambar",
      "kreatif",
      "inspirasi",
      "menulis",
    ],
    naturalSynergy: {
      areaKey: "PSY",
      reason: "Katarsis ekspresi melegakan emosi tertahan",
    },
    extraSynergy: {
      areaKey: "SOC",
      reason: "Karya otentik memperkuat koneksi sosial",
    },
    tradeoff: {
      areaKey: "FIN",
      reason: "Pelarian impulsif berisiko menguras dana",
    },
  },
  SOC: {
    areaKey: "SOC",
    shortLabel: "Relasi",
    keywords: [
      "teman",
      "keluarga",
      "pasangan",
      "ngobrol",
      "ketemu",
      "konflik",
      "sosial",
      "ajakan",
      "nolak",
      "batas",
      "tim",
      "komunitas",
    ],
    naturalSynergy: {
      areaKey: "PSY",
      reason: "Kebersamaan sehat meredakan rasa sepi",
    },
    extraSynergy: {
      areaKey: "ROL",
      reason: "Jejaring kolaboratif mendukung eksekusi peran",
    },
    tradeoff: {
      areaKey: "PSY",
      reason: "Compassion fatigue saat kapasitas menampung tipis",
    },
  },
  ROL: {
    areaKey: "ROL",
    shortLabel: "Kerja",
    keywords: [
      "kerja",
      "tugas",
      "proyek",
      "lembur",
      "deadline",
      "karier",
      "peran",
      "klien",
      "revisi",
      "tanggung jawab",
      "eksekusi",
    ],
    naturalSynergy: {
      areaKey: "FIN",
      reason: "Eksekusi peran membuka hasil & arus aset",
    },
    extraSynergy: {
      areaKey: "INT",
      reason: "Tantangan lapangan mengasah kecerdasan praktis",
    },
    tradeoff: {
      areaKey: "BIO",
      reason: "Lembur tanpa jeda menguras stamina & tidur",
    },
  },
  FIN: {
    areaKey: "FIN",
    shortLabel: "Uang",
    keywords: [
      "uang",
      "gaji",
      "bayar",
      "tabungan",
      "belanja",
      "boros",
      "tagihan",
      "dana",
      "hemat",
      "rezeki",
      "aset",
      "keuangan",
    ],
    naturalSynergy: {
      areaKey: "ENV",
      reason: "Kemandirian finansial mempermudah tata ruang",
    },
    extraSynergy: {
      areaKey: "ROL",
      reason: "Cadangan materi memperkuat ketenangan peran",
    },
    tradeoff: {
      areaKey: "PSY",
      reason: "Kecemasan mengejar target materi menyita ketenangan",
    },
  },
  ENV: {
    areaKey: "ENV",
    shortLabel: "Ruang",
    keywords: [
      "kamar",
      "meja",
      "rumah",
      "lingkungan",
      "berantakan",
      "rapi",
      "bersih",
      "macet",
      "suasana",
      "tempat",
      "pindah",
    ],
    naturalSynergy: {
      areaKey: "BIO",
      reason: "Ruang bersih & teratur memulihkan kenyamanan tubuh",
    },
    extraSynergy: {
      areaKey: "PSY",
      reason: "Ruang rapi meringankan beban visual pikiran",
    },
    tradeoff: {
      areaKey: "ROL",
      reason: "Terlalu lama menata detail ruang menunda eksekusi kerja",
    },
  },
};

export interface QuickTagMeta {
  tag: ArcLogQuickTag;
  holdPctDelta: number;
  primaryDelta: number;
  particleType: ArcParticleType;
  particleLabel: string;
  category: DailyNoteCategory;
  impact: ProgressImpactLevel;
  keywords: string[];
  summary: string;
}

export const ARC_LOG_QUICK_TAGS: QuickTagMeta[] = [
  {
    tag: "#InterupsiMendadak",
    holdPctDelta: -8,
    primaryDelta: -0.2,
    particleType: "ripple",
    particleLabel: "Perlu Jeda",
    category: "unexpected",
    impact: "drain",
    keywords: [
      "dadakan",
      "tiba-tiba",
      "revisi",
      "batal",
      "macet",
      "ganggu",
      "mendadak",
      "interupsi",
      "tagihan",
      "deadline",
    ],
    summary: "Ruang -8% · Primer -0.2",
  },
  {
    tag: "#KurasRuang",
    holdPctDelta: -14,
    primaryDelta: -0.3,
    particleType: "ripple",
    particleLabel: "Perlu Jeda",
    category: "unexpected",
    impact: "drain",
    keywords: [
      "capek",
      "lelah",
      "kewalahan",
      "habis baterai",
      "burnout",
      "sesak",
      "lembur",
      "begadang",
      "overthinking",
      "cemas",
      "stres",
      "sakit",
      "berantakan",
      "boros",
    ],
    summary: "Ruang -14% · Primer -0.3",
  },
  {
    tag: "#JagaBatas",
    holdPctDelta: 6,
    primaryDelta: 0.3,
    particleType: "spark",
    particleLabel: "Ritme Stabil",
    category: "progress",
    impact: "boost",
    keywords: [
      "nolak",
      "tolak",
      "batas",
      "bilang tidak",
      "cukup",
      "jaga jarak",
      "menolak",
      "cut",
      "hemat",
    ],
    summary: "Ruang +6% · Primer +0.3",
  },
  {
    tag: "#AmanTerkendali",
    holdPctDelta: 4,
    primaryDelta: 0.4,
    particleType: "spark",
    particleLabel: "Ritme Stabil",
    category: "progress",
    impact: "boost",
    keywords: [
      "tenang",
      "lancar",
      "fokus",
      "selesai",
      "stabil",
      "terkendali",
      "rapi",
      "bersih",
      "olahraga",
      "segar",
      "karya",
      "tabungan",
      "strategi",
    ],
    summary: "Ruang +4% · Primer +0.4",
  },
  {
    tag: "#PahamiKapasitas",
    holdPctDelta: 5,
    primaryDelta: 0.2,
    particleType: "dust",
    particleLabel: "Kapasitas Terjaga",
    category: "reflection",
    impact: "boost",
    keywords: [
      "takar",
      "porsi",
      "jeda",
      "istirahat",
      "pelan",
      "sadar",
      "kapasitas",
      "tidur",
      "pulih",
      "baca",
      "tujuan",
    ],
    summary: "Ruang +5% · Primer +0.2",
  },
  {
    tag: "#JagaKetenangan",
    holdPctDelta: 3,
    primaryDelta: 0.2,
    particleType: "dust",
    particleLabel: "Kapasitas Terjaga",
    category: "reflection",
    impact: "boost",
    keywords: [
      "sabar",
      "santai",
      "terima",
      "reda",
      "nggak panik",
      "tidak panik",
      "ikhlas",
      "hening",
      "damai",
      "syukur",
      "doa",
      "lega",
    ],
    summary: "Ruang +3% · Primer +0.2",
  },
];

export function normalizeCustomArcTag(raw: string): string | null {
  const cleaned = raw.trim().replace(/^#+/, "").replace(/[^\p{L}\p{N}_-]+/gu, "");
  if (!cleaned || cleaned.length < 2) return null;
  return `#${cleaned.slice(0, 28)}`;
}

export const PARTICLE_LABELS: Record<ArcParticleType, string> = {
  spark: "Ritme Stabil",
  ripple: "Perlu Jeda",
  dust: "Kapasitas Terjaga",
};

export const HOLD_ZONE_LABELS: Record<HoldZoneStatus, string> = {
  lapang: "Ruang Lapang",
  waspada: "Waspada Ambang",
  kritis: "Hold Kritis / Burnout",
};

export interface DetectedSignalsResult {
  detectedArea: LifeAreaKey;
  matchedKeywords: string[];
  suggestedTags: ArcLogQuickTag[];
}

export function detectArcLogSignals(
  text: string,
  fallbackTag?: ArcLogQuickTag
): DetectedSignalsResult {
  const lower = text.toLowerCase();

  let bestArea: LifeAreaKey | null = null;
  let bestScore = 0;
  let bestMatches: string[] = [];

  for (const area of LIFE_AREA_ORDER) {
    const rule = NAVAX_AXIS_RESONANCE_MATRIX[area];
    const matches: string[] = [];
    let score = 0;
    for (const kw of rule.keywords) {
      if (lower.includes(kw)) {
        matches.push(kw);
        score += kw.length > 5 ? 1.4 : 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestArea = area;
      bestMatches = matches;
    }
  }

  const scoredTags = ARC_LOG_QUICK_TAGS.map((meta, idx) => {
    let score = 0;
    for (const kw of meta.keywords) {
      if (lower.includes(kw)) {
        score += kw.includes(" ") ? 2 : 1;
      }
    }
    return { tag: meta.tag, score, idx };
  });

  const matchedTags = scoredTags
    .filter((t) => t.score > 0)
    .sort((a, b) => b.score - a.score || a.idx - b.idx)
    .map((t) => t.tag);

  let suggestedTags: ArcLogQuickTag[];
  if (matchedTags.length >= 2) {
    suggestedTags = matchedTags.slice(0, 3);
  } else if (matchedTags.length === 1) {
    const firstMeta = ARC_LOG_QUICK_TAGS.find((m) => m.tag === matchedTags[0])!;
    const companionTag =
      ARC_LOG_QUICK_TAGS.find(
        (m) => m.tag !== firstMeta.tag && m.impact === firstMeta.impact
      )?.tag ?? "#PahamiKapasitas";
    suggestedTags = [matchedTags[0], companionTag];
  } else {
    suggestedTags = ["#PahamiKapasitas", "#AmanTerkendali", "#InterupsiMendadak"];
  }

  if (!bestArea) {
    const refTag = fallbackTag ?? suggestedTags[0];
    bestArea =
      refTag === "#InterupsiMendadak"
        ? "ROL"
        : refTag === "#KurasRuang"
          ? "BIO"
          : refTag === "#JagaBatas"
            ? "SOC"
            : refTag === "#JagaKetenangan" || refTag === "#TahanRiak"
              ? "PSY"
              : "ROL";
  }

  return {
    detectedArea: bestArea,
    matchedKeywords: bestMatches,
    suggestedTags,
  };
}

const TEMPORARY_EVENT_KEYWORDS = [
  "mendadak",
  "tiba-tiba",
  "dadakan",
  "kejadian",
  "insiden",
  "macet",
  "hujan",
  "mati lampu",
  "error",
  "rusak",
  "bocor",
  "telat",
  "terlambat",
  "lembur",
  "overtime",
  "begadang",
  "kurang tidur",
  "ngantuk",
  "capek",
  "lelah",
  "pusing",
  "sakit",
  "flu",
  "demam",
  "migrain",
  "drop",
  "kaget",
  "panik",
  "stres",
  "cemas",
  "overthinking",
  "bete",
  "kesal",
  "marah",
  "kecewa",
  "konflik",
  "ribut",
  "debat",
  "kacau",
  "berantakan",
  "numpuk",
  "deadline",
  "kejar tayang",
  "burnout",
  "kuras",
  "terganggu",
  "revisi",
  "batal",
  "ditolak",
  "hilang",
  "rugi",
  "boncos",
  "boros",
  "bonus",
  "traktir",
  "dikasih",
  "hadiah",
  "kejutan",
  "rezeki",
  "nemu",
  "menang",
  "untung",
  "sementara",
  "sesaat",
];

const PERMANENT_ACTIVITY_KEYWORDS = [
  "rutin",
  "konsisten",
  "kebiasaan",
  "setiap hari",
  "tiap hari",
  "tiap pagi",
  "tiap malam",
  "mingguan",
  "bulanan",
  "nabung",
  "tabungan",
  "investasi",
  "bayar utang",
  "lunas",
  "olahraga",
  "gym",
  "lari",
  "jogging",
  "meditasi",
  "belajar",
  "kursus",
  "baca buku",
  "sertifikat",
  "lulus",
  "naik jabatan",
  "promosi",
  "gaji",
  "kontrak",
  "proyek selesai",
  "selesai",
  "karya",
  "rapikan",
  "bersih",
  "atur jadwal",
  "sistem",
  "strategi",
  "komitmen",
  "prinsip",
  "jaga batas",
  "menolak",
  "tolak",
  "evaluasi",
  "refleksi",
  "biasa",
  "mulai rutin",
];

export interface AutoSemuDetectionResult {
  isSemu: boolean;
  reason: string;
  matchedTemporary: string[];
  matchedPermanent: string[];
}

export function detectAutoSemuClassification(
  text: string,
  selectedTags: ArcLogQuickTag[] = []
): AutoSemuDetectionResult {
  const lower = text.trim().toLowerCase();
  const matchedTemporary: string[] = [];
  const matchedPermanent: string[] = [];

  let tempScore = 0;
  let permScore = 0;

  for (const kw of TEMPORARY_EVENT_KEYWORDS) {
    if (lower.includes(kw)) {
      matchedTemporary.push(kw);
      tempScore += kw.includes(" ") ? 2 : 1.5;
    }
  }

  for (const kw of PERMANENT_ACTIVITY_KEYWORDS) {
    if (lower.includes(kw)) {
      matchedPermanent.push(kw);
      permScore += kw.includes(" ") ? 2 : 1.5;
    }
  }

  for (const tag of selectedTags) {
    if (tag === "#InterupsiMendadak" || tag === "#KurasRuang") {
      tempScore += 2;
    } else if (tag === "#AmanTerkendali" || tag === "#JagaBatas" || tag === "#PahamiKapasitas" || tag === "#JagaKetenangan") {
      permScore += 1.2;
    }
  }

  if (!lower && selectedTags.length === 0) {
    return {
      isSemu: false,
      reason: "Otomatis mendeteksi kejadian sementara (~) atau aktivitas dasar dari tulisanmu.",
      matchedTemporary,
      matchedPermanent,
    };
  }

  // Stricter threshold: require clear temporary event evidence (tempScore >= 2.0) outweighing permanent activity signals
  if (tempScore >= 2.0 && tempScore > permScore) {
    return {
      isSemu: true,
      reason: "Kejadian sementara terdeteksi otomatis → masuk ke Plus/Minus Semu (~).",
      matchedTemporary,
      matchedPermanent,
    };
  }

  if (permScore > 0) {
    return {
      isSemu: false,
      reason: "Aktivitas / progres konsisten terdeteksi otomatis → masuk ke skor dasar + sinergi.",
      matchedTemporary,
      matchedPermanent,
    };
  }

  return {
    isSemu: false,
    reason: "Catatan harian stabil tanpa gangguan sementara → masuk otomatis ke skor dasar permanen.",
    matchedTemporary,
    matchedPermanent,
  };
}

export interface ArcLogImpactPreview {
  detectedArea: LifeAreaKey;
  activeTags: ArcLogQuickTag[];
  isSemu: boolean;
  semuReason: string;
  particleType: ArcParticleType;
  particleLabel: string;
  currentHoldPct: number;
  projectedHoldPct: number;
  holdPctDelta: number;
  currentHoldScore: number;
  projectedHoldScore: number;
  currentMoveScore: number;
  projectedMoveScore: number;
  holdZoneStatus: HoldZoneStatus;
  holdZoneLabel: string;
  deltas: AxisDeltaBreakdownItem[];
  perAreaNetDelta: Partial<Record<LifeAreaKey, number>>;
}

export interface ComputeArcLogPreviewInput {
  text: string;
  selectedTags: ArcLogQuickTag[];
  manualArea?: LifeAreaKey | "AUTO";
  currentHoldScore: number;
  currentMoveScore: number;
  currentScores: LifeDeckScores;
}

export function computeArcLogImpactPreview(
  input: ComputeArcLogPreviewInput
): ArcLogImpactPreview {
  const signals = detectArcLogSignals(input.text, input.selectedTags[0]);
  const detectedArea: LifeAreaKey =
    input.manualArea && input.manualArea !== "AUTO"
      ? input.manualArea
      : signals.detectedArea;

  const activeTags: ArcLogQuickTag[] =
    input.selectedTags.length > 0 ? input.selectedTags : [signals.suggestedTags[0]];

  const primaryTagMeta =
    ARC_LOG_QUICK_TAGS.find((m) => m.tag === activeTags[0]) ?? ARC_LOG_QUICK_TAGS[4];

  let rawHoldPctDelta = 0;
  let rawPrimaryDelta = 0;
  for (const tag of activeTags) {
    const meta = ARC_LOG_QUICK_TAGS.find((m) => m.tag === tag);
    if (meta) {
      rawHoldPctDelta += meta.holdPctDelta;
      rawPrimaryDelta += meta.primaryDelta;
    } else if (tag.startsWith("#")) {
      rawHoldPctDelta += 2;
      rawPrimaryDelta += 0.2;
    }
  }

  const holdPctDelta = Math.max(-22, Math.min(12, Math.round(rawHoldPctDelta)));
  const primaryDelta = round1(Math.max(-0.5, Math.min(0.5, rawPrimaryDelta)));
  const finalPrimaryDelta = primaryDelta === 0 ? primaryTagMeta.primaryDelta : primaryDelta;

  const currentHoldPct = Math.max(0, Math.min(100, Math.round((input.currentHoldScore / 9) * 100)));
  const projectedHoldPct = Math.max(0, Math.min(100, currentHoldPct + holdPctDelta));
  const projectedHoldScore = round1((projectedHoldPct / 100) * 9);
  const projectedMoveScore = round1(
    Math.min(
      9,
      Math.max(-9, input.currentMoveScore + (finalPrimaryDelta > 0 ? 0.1 : finalPrimaryDelta < 0 ? -0.1 : 0))
    )
  );

  // Conditional rules: Ruang Lapang (>35% & Ruang >= Aksi) vs Waspada Ambang vs Hold Kritis / Burnout (<=35% or Aksi - Ruang >= 1.2)
  let holdZoneStatus: HoldZoneStatus = "waspada";
  if (projectedHoldPct <= 35 || projectedMoveScore - projectedHoldScore >= 1.2) {
    holdZoneStatus = "kritis";
  } else if (projectedHoldPct > 35 && projectedHoldScore >= projectedMoveScore) {
    holdZoneStatus = "lapang";
  } else {
    holdZoneStatus = "waspada";
  }

  const rule = NAVAX_AXIS_RESONANCE_MATRIX[detectedArea];
  const deltas: AxisDeltaBreakdownItem[] = [];

  deltas.push({
    areaKey: detectedArea,
    delta: finalPrimaryDelta,
    kind: "primer",
    label: `Primer · ${detectedArea} (${LIFE_AREAS[detectedArea].subtitle})`,
    reason:
      finalPrimaryDelta >= 0
        ? `Dorongan positif dari ${activeTags.join(" ")}`
        : `Tekanan langsung dari ${activeTags.join(" ")}`,
  });

  if (finalPrimaryDelta > 0) {
    const natDelta = holdZoneStatus === "lapang" ? 0.2 : 0.1;
    deltas.push({
      areaKey: rule.naturalSynergy.areaKey,
      delta: natDelta,
      kind: "sinergi_alami",
      label: `Sinergi Sekunder Alami · ${rule.naturalSynergy.areaKey} (${LIFE_AREAS[rule.naturalSynergy.areaKey].subtitle})`,
      reason: rule.naturalSynergy.reason,
    });

    if (holdZoneStatus === "lapang") {
      deltas.push({
        areaKey: rule.extraSynergy.areaKey,
        delta: 0.1,
        kind: "sinergi_ekstra",
        label: `Sinergi Ekstra Ruang Lapang · ${rule.extraSynergy.areaKey} (${LIFE_AREAS[rule.extraSynergy.areaKey].subtitle})`,
        reason: rule.extraSynergy.reason,
      });
    }
  }

  if (finalPrimaryDelta < 0 || holdZoneStatus === "kritis") {
    deltas.push({
      areaKey: rule.tradeoff.areaKey,
      delta: -0.1,
      kind: "tradeoff",
      label: `Trade-Off Hold Kritis · ${rule.tradeoff.areaKey} (${LIFE_AREAS[rule.tradeoff.areaKey].subtitle})`,
      reason: `${rule.tradeoff.areaKey} (-0.1): ${rule.tradeoff.reason}`,
    });
  }

  const perAreaNetDelta: Partial<Record<LifeAreaKey, number>> = {};
  for (const item of deltas) {
    perAreaNetDelta[item.areaKey] = round1((perAreaNetDelta[item.areaKey] ?? 0) + item.delta);
  }

  const autoSemu = detectAutoSemuClassification(input.text, input.selectedTags);

  return {
    detectedArea,
    activeTags,
    isSemu: autoSemu.isSemu,
    semuReason: autoSemu.reason,
    particleType: primaryTagMeta.particleType,
    particleLabel: PARTICLE_LABELS[primaryTagMeta.particleType],
    currentHoldPct,
    projectedHoldPct,
    holdPctDelta,
    currentHoldScore: round1(input.currentHoldScore),
    projectedHoldScore,
    currentMoveScore: round1(input.currentMoveScore),
    projectedMoveScore,
    holdZoneStatus,
    holdZoneLabel: HOLD_ZONE_LABELS[holdZoneStatus],
    deltas,
    perAreaNetDelta,
  };
}

export interface CreateProgressNoteInput {
  period: ProgressPeriod;
  dateIso?: string;
  category?: DailyNoteCategory;
  areaKey?: LifeAreaKey | "ALL";
  impact?: ProgressImpactLevel;
  source?: "manual" | "vec_hold" | "rencana";
  isSemu?: boolean;
  quickTags?: ArcLogQuickTag[];
  particleType?: ArcParticleType;
  holdPctDelta?: number;
  holdZoneAfter?: HoldZoneStatus;
  axisDeltas?: AxisDeltaBreakdownItem[];
  title: string;
  content: string;
  highlightNext?: string;
  nowMs?: number;
}

export function createProgressNote(
  input: CreateProgressNoteInput
): { entry?: ProgressNoteEntry; error?: string } {
  const cleanTitle = input.title.trim();
  const cleanContent = input.content.trim();
  if (!cleanTitle && !cleanContent) {
    return { error: "Tuliskan catatan singkat terlebih dahulu." };
  }

  const nowMs = input.nowMs ?? Date.now();
  const baseDate = input.dateIso ? (parseLocalIsoDate(input.dateIso) ?? new Date(nowMs)) : new Date(nowMs);
  const safeDateIso = toLocalDateIso(baseDate);
  const periodKey = getPeriodKey(input.period, baseDate);

  const safeArea: LifeAreaKey | "ALL" =
    input.areaKey && input.areaKey !== "ALL" && LIFE_AREA_ORDER.includes(input.areaKey)
      ? input.areaKey
      : "ALL";

  const safeCategory: DailyNoteCategory =
    input.category === "unexpected" || input.category === "progress" || input.category === "reflection"
      ? input.category
      : input.period === "daily"
        ? "unexpected"
        : "progress";

  const safeImpact: ProgressImpactLevel =
    input.impact === "boost" || input.impact === "drain" || input.impact === "neutral"
      ? input.impact
      : safeCategory === "unexpected"
        ? "drain"
        : safeCategory === "progress"
          ? "boost"
          : "neutral";

  const derivedTitle =
    cleanTitle ||
    cleanContent.slice(0, 64) + (cleanContent.length > 64 ? "..." : "");

  return {
    entry: {
      id: `pnote_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
      period: input.period,
      periodKey,
      dateIso: safeDateIso,
      category: safeCategory,
      areaKey: safeArea,
      impact: safeImpact,
      source: input.source ?? "manual",
      isSemu: Boolean(input.isSemu),
      quickTags: input.quickTags && input.quickTags.length > 0 ? [...input.quickTags] : undefined,
      particleType: input.particleType,
      holdPctDelta: typeof input.holdPctDelta === "number" ? input.holdPctDelta : undefined,
      holdZoneAfter: input.holdZoneAfter,
      axisDeltas: input.axisDeltas && input.axisDeltas.length > 0 ? [...input.axisDeltas] : undefined,
      title: derivedTitle,
      content: cleanContent || cleanTitle,
      highlightNext: input.highlightNext?.trim() || undefined,
      pinned: false,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    },
  };
}

export function sanitizeProgressNotes(raw: unknown): ProgressNoteEntry[] {
  if (!Array.isArray(raw)) return [];
  const validTags = new Set<ArcLogQuickTag>(ARC_LOG_QUICK_TAGS.map((t) => t.tag));
  const valid: ProgressNoteEntry[] = [];
  for (let idx = 0; idx < raw.length; idx++) {
    const item = raw[idx];
    if (!item || typeof item !== "object") continue;
    const r = item as Partial<ProgressNoteEntry>;
    const period: ProgressPeriod =
      r.period === "weekly" || r.period === "monthly" ? r.period : "daily";
    const dateIso =
      typeof r.dateIso === "string" && parseLocalIsoDate(r.dateIso)
        ? r.dateIso
        : toLocalDateIso(new Date(Number.isFinite(Number(r.createdAtMs)) ? Number(r.createdAtMs) : Date.now()));
    const dt = parseLocalIsoDate(dateIso) ?? new Date();
    const periodKey =
      typeof r.periodKey === "string" && r.periodKey.trim()
        ? r.periodKey.trim()
        : getPeriodKey(period, dt);
    const title = typeof r.title === "string" ? r.title.trim() : "";
    const content = typeof r.content === "string" ? r.content.trim() : "";
    if (!title && !content) continue;
    const rawArea =
      (r.areaKey as string | undefined) === "MEN"
        ? "PSY"
        : (r.areaKey as string | undefined) === "PHY"
          ? "BIO"
          : r.areaKey;
    const areaKey: LifeAreaKey | "ALL" =
      rawArea && rawArea !== "ALL" && LIFE_AREA_ORDER.includes(rawArea as LifeAreaKey)
        ? (rawArea as LifeAreaKey)
        : "ALL";
    const category: DailyNoteCategory =
      r.category === "unexpected" || r.category === "progress" || r.category === "reflection"
        ? r.category
        : "progress";
    const impact: ProgressImpactLevel =
      r.impact === "boost" || r.impact === "drain" || r.impact === "neutral"
        ? r.impact
        : "neutral";
    const createdAtMs = Number.isFinite(Number(r.createdAtMs)) ? Number(r.createdAtMs) : Date.now();
    const updatedAtMs = Number.isFinite(Number(r.updatedAtMs)) ? Number(r.updatedAtMs) : createdAtMs;
    const source =
      r.source === "vec_hold" || r.source === "rencana" || r.source === "manual"
        ? r.source
        : undefined;
    const quickTags = Array.isArray(r.quickTags)
      ? r.quickTags
          .map((t) => {
            if (typeof t !== "string") return null;
            if (t === "#TahuPorsi") return "#PahamiKapasitas";
            if (t === "#TahanRiak") return "#JagaKetenangan";
            if (validTags.has(t)) return t;
            return normalizeCustomArcTag(t);
          })
          .filter((t): t is ArcLogQuickTag => Boolean(t))
      : undefined;
    const particleType: ArcParticleType | undefined =
      r.particleType === "spark" || r.particleType === "ripple" || r.particleType === "dust"
        ? r.particleType
        : undefined;
    const holdPctDelta = Number.isFinite(Number(r.holdPctDelta)) ? Number(r.holdPctDelta) : undefined;
    const holdZoneAfter: HoldZoneStatus | undefined =
      r.holdZoneAfter === "lapang" || r.holdZoneAfter === "waspada" || r.holdZoneAfter === "kritis"
        ? r.holdZoneAfter
        : undefined;
    const axisDeltas = Array.isArray(r.axisDeltas)
      ? r.axisDeltas
          .map((d) => {
            if (!d || typeof d !== "object") return null;
            const rawKey = (d as { areaKey?: unknown }).areaKey;
            const mappedKey =
              rawKey === "MEN" ? "PSY" : rawKey === "PHY" ? "BIO" : rawKey;
            if (!LIFE_AREA_ORDER.includes(mappedKey as LifeAreaKey)) return null;
            const label =
              typeof d.label === "string"
                ? d.label.replace(/\bMEN\b/g, "PSY").replace(/\bPHY\b/g, "BIO")
                : `${mappedKey} (${LIFE_AREAS[mappedKey as LifeAreaKey].subtitle})`;
            return {
              ...d,
              areaKey: mappedKey as LifeAreaKey,
              label,
            };
          })
          .filter((d): d is AxisDeltaBreakdownItem => Boolean(d))
      : undefined;

    valid.push({
      id: typeof r.id === "string" && r.id ? r.id : `pnote_migrated_${idx}_${createdAtMs}`,
      period,
      periodKey,
      dateIso,
      category,
      areaKey,
      impact,
      source,
      isSemu: Boolean(r.isSemu),
      quickTags: quickTags && quickTags.length > 0 ? quickTags : undefined,
      particleType,
      holdPctDelta,
      holdZoneAfter,
      axisDeltas: axisDeltas && axisDeltas.length > 0 ? axisDeltas : undefined,
      title: title || content.slice(0, 64),
      content: content || title,
      highlightNext: typeof r.highlightNext === "string" && r.highlightNext.trim() ? r.highlightNext.trim() : undefined,
      pinned: Boolean(r.pinned),
      createdAtMs,
      updatedAtMs,
    });
  }
  return sortProgressNotes(valid);
}

/**
 * Generates 4 realistic initial Arc-Log daily entries spanning recent days
 * so daily timeline, weekly Vaccine audit, monthly Art of Arc geometry, and
 * Card-Arc particles come alive immediately on open.
 */
export function buildSeedProgressNotes(refDate: Date = new Date()): ProgressNoteEntry[] {
  const dayMs = 86400000;
  const isoOffset = (daysAgo: number) => {
    const dt = new Date(refDate.getTime() - daysAgo * dayMs);
    return { dateIso: toLocalDateIso(dt), ms: dt.getTime() };
  };

  const d0 = isoOffset(0);
  const d1 = isoOffset(1);
  const d2 = isoOffset(3);
  const d3 = isoOffset(5);

  const seedSpecs: CreateProgressNoteInput[] = [
    {
      period: "daily",
      dateIso: d0.dateIso,
      nowMs: d0.ms - 1000 * 60 * 45,
      category: "progress",
      areaKey: "SOC",
      impact: "boost",
      source: "manual",
      quickTags: ["#JagaBatas"],
      particleType: "spark",
      holdPctDelta: 6,
      holdZoneAfter: "lapang",
      axisDeltas: [
        {
          areaKey: "SOC",
          delta: 0.3,
          kind: "primer",
          label: "Primer · SOC (Hubungan & Sesama)",
          reason: "Menolak ajakan nongkrong larut agar jam istirahat tetap aman.",
        },
        {
          areaKey: "PSY",
          delta: 0.2,
          kind: "sinergi_alami",
          label: "Sinergi Sekunder Alami · PSY (Hati & Pikiran)",
          reason: "Kebersamaan sehat & batas jelas menenangkan hati",
        },
        {
          areaKey: "ROL",
          delta: 0.1,
          kind: "sinergi_ekstra",
          label: "Sinergi Ekstra Ruang Lapang · ROL (Kerja & Peran)",
          reason: "Jejaring sehat mendukung fokus eksekusi peran",
        },
      ],
      title: "Berani bilang cukup & jaga batas jam istirahat dari ajakan mendadak.",
      content: "Menolak ajakan dadakan malam ini dengan sopan supaya stamina besok tetap utuh.",
    },
    {
      period: "daily",
      dateIso: d1.dateIso,
      nowMs: d1.ms - 1000 * 60 * 120,
      category: "unexpected",
      areaKey: "ROL",
      impact: "drain",
      source: "manual",
      quickTags: ["#InterupsiMendadak"],
      particleType: "ripple",
      holdPctDelta: -8,
      holdZoneAfter: "waspada",
      axisDeltas: [
        {
          areaKey: "ROL",
          delta: -0.2,
          kind: "primer",
          label: "Primer · ROL (Kerja & Peran)",
          reason: "Revisi klien dadakan menggeser jadwal eksekusi sore",
        },
        {
          areaKey: "BIO",
          delta: -0.1,
          kind: "tradeoff",
          label: "Trade-Off Hold Kritis · BIO (Ritme Tubuh)",
          reason: "BIO (-0.1): Lembur tanpa jeda menguras stamina & tidur",
        },
      ],
      title: "Klien minta revisi deadline maju dadakan sore tadi, ritme kerja sempat tersentak.",
      content: "Jadwal kerja terpaksa digeser cepat dan menguji ketahanan badan.",
    },
    {
      period: "daily",
      dateIso: d2.dateIso,
      nowMs: d2.ms,
      category: "reflection",
      areaKey: "BIO",
      impact: "boost",
      source: "manual",
      quickTags: ["#PahamiKapasitas"],
      particleType: "dust",
      holdPctDelta: 5,
      holdZoneAfter: "lapang",
      axisDeltas: [
        {
          areaKey: "BIO",
          delta: 0.2,
          kind: "primer",
          label: "Primer · BIO (Ritme Tubuh)",
          reason: "Memilih tidur lebih awal & jeda 15 menit saat mata mulai lelah",
        },
        {
          areaKey: "PSY",
          delta: 0.2,
          kind: "sinergi_alami",
          label: "Sinergi Sekunder Alami · PSY (Hati & Pikiran)",
          reason: "Kebugaran meredakan tegang & menyegarkan mood",
        },
      ],
      title: "Tahu porsi istirahat: menutup layar pukul 21.30 sebelum badan habis baterai.",
      content: "Pagi bangun lebih ringan dan ruang napas kembali lapang.",
    },
    {
      period: "daily",
      dateIso: d3.dateIso,
      nowMs: d3.ms,
      category: "progress",
      areaKey: "ENV",
      impact: "boost",
      source: "manual",
      quickTags: ["#AmanTerkendali"],
      particleType: "spark",
      holdPctDelta: 4,
      holdZoneAfter: "lapang",
      axisDeltas: [
        {
          areaKey: "ENV",
          delta: 0.4,
          kind: "primer",
          label: "Primer · ENV (Tempat & Aturan)",
          reason: "Merapikan meja kerja 10 menit mengembalikan fokus penuh",
        },
        {
          areaKey: "BIO",
          delta: 0.2,
          kind: "sinergi_alami",
          label: "Sinergi Sekunder Alami · BIO (Ritme Tubuh)",
          reason: "Ruang bersih & teratur memulihkan kenyamanan tubuh",
        },
        {
          areaKey: "PSY",
          delta: 0.1,
          kind: "sinergi_ekstra",
          label: "Sinergi Ekstra Ruang Lapang · PSY (Hati & Pikiran)",
          reason: "Ruang rapi meringankan beban visual pikiran",
        },
      ],
      title: "Meja kerja & kamar kembali rapi—ritme kerja seharian terasa tenang dan terkendali.",
      content: "Menata ulang kabel & pencahayaan membuat kepala jauh lebih jernih.",
    },
  ];

  const entries: ProgressNoteEntry[] = [];
  for (let i = 0; i < seedSpecs.length; i++) {
    const res = createProgressNote(seedSpecs[i]);
    if (res.entry) {
      entries.push({ ...res.entry, id: `seed_arclog_${i + 1}` });
    }
  }
  return sortProgressNotes(entries);
}

export function sortProgressNotes(entries: ProgressNoteEntry[]): ProgressNoteEntry[] {
  return [...entries].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) {
      return a.pinned ? -1 : 1;
    }
    if (b.dateIso !== a.dateIso) {
      return b.dateIso.localeCompare(a.dateIso);
    }
    return b.createdAtMs - a.createdAtMs;
  });
}

export function filterProgressNotes(
  entries: ProgressNoteEntry[],
  period: ProgressPeriod,
  categoryFilter: DailyNoteCategory | "all" = "all",
  areaFilter: LifeAreaKey | "ALL" = "ALL"
): ProgressNoteEntry[] {
  return sortProgressNotes(
    entries.filter((entry) => {
      if (entry.period !== period) return false;
      if (period === "daily" && categoryFilter !== "all" && entry.category !== categoryFilter) {
        return false;
      }
      if (areaFilter !== "ALL" && entry.areaKey !== areaFilter) {
        return false;
      }
      return true;
    })
  );
}

export interface PeriodProgressSummary {
  periodKey: string;
  periodLabel: string;
  dailyCountInWindow: number;
  unexpectedCountInWindow: number;
  progressCountInWindow: number;
  reflectionCountInWindow: number;
  boostCountInWindow: number;
  drainCountInWindow: number;
  periodNotesCount: number;
  completedActionsInWindow: number;
  topMentionedArea: LifeAreaKey | null;
  avgLifeDeckScore: number;
}

export function summarizePeriodProgress(
  entries: ProgressNoteEntry[],
  actionLogs: ActionLogItem[],
  period: ProgressPeriod,
  lifeDeck: LifeDeckScores,
  refDate: Date = new Date()
): PeriodProgressSummary {
  const periodKey = getPeriodKey(period, refDate);
  const periodLabel = formatPeriodLabel(period, periodKey);
  const targetWeekKey = getPeriodKey("weekly", refDate);
  const targetMonthKey = getPeriodKey("monthly", refDate);
  const targetDayKey = getPeriodKey("daily", refDate);

  const isInWindow = (dateIso: string): boolean => {
    const dt = parseLocalIsoDate(dateIso);
    if (!dt) return false;
    if (period === "daily") return toLocalDateIso(dt) === targetDayKey;
    if (period === "weekly") return getPeriodKey("weekly", dt) === targetWeekKey;
    return getPeriodKey("monthly", dt) === targetMonthKey;
  };

  const dailyInWindow = entries.filter((e) => e.period === "daily" && isInWindow(e.dateIso));
  const periodNotes = entries.filter((e) => e.period === period && e.periodKey === periodKey);

  const unexpectedCountInWindow = dailyInWindow.filter((e) => e.category === "unexpected").length;
  const progressCountInWindow = dailyInWindow.filter(
    (e) => e.category === "progress" && e.source !== "vec_hold"
  ).length;
  const reflectionCountInWindow = dailyInWindow.filter((e) => e.category === "reflection").length;
  const boostCountInWindow = dailyInWindow.filter((e) => e.impact === "boost").length;
  const drainCountInWindow = dailyInWindow.filter((e) => e.impact === "drain").length;

  const completedActionsInWindow = actionLogs.filter((log) => {
    const dt = new Date(log.completedAtMs);
    if (Number.isNaN(dt.getTime())) return false;
    return isInWindow(toLocalDateIso(dt));
  }).length;

  const areaFreq: Partial<Record<LifeAreaKey, number>> = {};
  for (const e of [...dailyInWindow, ...periodNotes]) {
    if (e.areaKey && e.areaKey !== "ALL") {
      areaFreq[e.areaKey] = (areaFreq[e.areaKey] ?? 0) + 1;
    }
  }
  for (const log of actionLogs) {
    const dt = new Date(log.completedAtMs);
    if (!Number.isNaN(dt.getTime()) && isInWindow(toLocalDateIso(dt))) {
      areaFreq[log.areaKey] = (areaFreq[log.areaKey] ?? 0) + 1;
    }
  }

  let topMentionedArea: LifeAreaKey | null = null;
  let topCount = 0;
  for (const area of LIFE_AREA_ORDER) {
    const count = areaFreq[area] ?? 0;
    if (count > topCount) {
      topCount = count;
      topMentionedArea = area;
    }
  }

  const totalScore = LIFE_AREA_ORDER.reduce((sum, key) => sum + (lifeDeck[key] ?? 6), 0);
  const avgLifeDeckScore = Math.round((totalScore / LIFE_AREA_ORDER.length) * 10) / 10;

  return {
    periodKey,
    periodLabel,
    dailyCountInWindow: dailyInWindow.length,
    unexpectedCountInWindow,
    progressCountInWindow,
    reflectionCountInWindow,
    boostCountInWindow,
    drainCountInWindow,
    periodNotesCount: periodNotes.length,
    completedActionsInWindow,
    topMentionedArea,
    avgLifeDeckScore,
  };
}

export interface RecentNotesVecHoldImpact {
  recentDailyCount: number;
  unexpectedCount: number;
  drainCount: number;
  boostCount: number;
  moveDeltaFromNotes: number;
  holdDeltaFromNotes: number;
  drainedAreas: Partial<Record<LifeAreaKey, number>>;
  boostedAreas: Partial<Record<LifeAreaKey, number>>;
  latestUnexpected: ProgressNoteEntry | null;
  latestProgress: ProgressNoteEntry | null;
}

/**
 * Pure bridge connecting Arc-Log (daily unexpected/progress notes) with Vec-Hold
 * (Daya Gerak, Ruang Tampung, Saran Prioritas, and Rencana Aksi Bertahap).
 */
export function computeRecentNotesVecHoldImpact(
  entries: ProgressNoteEntry[],
  refDate: Date = new Date()
): RecentNotesVecHoldImpact {
  if (!entries || entries.length === 0) {
    return {
      recentDailyCount: 0,
      unexpectedCount: 0,
      drainCount: 0,
      boostCount: 0,
      moveDeltaFromNotes: 0,
      holdDeltaFromNotes: 0,
      drainedAreas: {},
      boostedAreas: {},
      latestUnexpected: null,
      latestProgress: null,
    };
  }

  const refStart = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate()).getTime();
  const recentDaily = sortProgressNotes(entries).filter((entry) => {
    if (entry.period !== "daily") return false;
    const dt = parseLocalIsoDate(entry.dateIso);
    if (!dt) return false;
    const dayDiff = Math.round((refStart - dt.getTime()) / 86400000);
    return dayDiff >= 0 && dayDiff <= 1;
  });

  let unexpectedCount = 0;
  let drainCount = 0;
  let boostCount = 0;
  let explicitHoldScoreShift = 0;
  let hasExplicitHoldPct = false;
  const drainedAreas: Partial<Record<LifeAreaKey, number>> = {};
  const boostedAreas: Partial<Record<LifeAreaKey, number>> = {};
  let latestUnexpected: ProgressNoteEntry | null = null;
  let latestProgress: ProgressNoteEntry | null = null;

  for (const entry of recentDaily) {
    if (entry.category === "unexpected") {
      unexpectedCount += 1;
      if (!latestUnexpected) latestUnexpected = entry;
    }
    if (entry.category === "progress" && !latestProgress) {
      latestProgress = entry;
    }

    if (typeof entry.holdPctDelta === "number" && Number.isFinite(entry.holdPctDelta)) {
      hasExplicitHoldPct = true;
      explicitHoldScoreShift += (entry.holdPctDelta / 100) * 9;
    }

    if (entry.impact === "drain" || (entry.category === "unexpected" && entry.impact !== "boost")) {
      drainCount += 1;
      if (entry.areaKey && entry.areaKey !== "ALL") {
        drainedAreas[entry.areaKey] = (drainedAreas[entry.areaKey] ?? 0) + 1;
      }
      if (typeof entry.holdPctDelta !== "number") {
        explicitHoldScoreShift -= 0.25;
      }
    } else if (entry.impact === "boost") {
      boostCount += 1;
      if (entry.areaKey && entry.areaKey !== "ALL") {
        boostedAreas[entry.areaKey] = (boostedAreas[entry.areaKey] ?? 0) + 1;
      }
      if (typeof entry.holdPctDelta !== "number") {
        explicitHoldScoreShift += 0.15;
      }
    }
  }

  const rawHoldDelta = hasExplicitHoldPct
    ? explicitHoldScoreShift
    : boostCount * 0.15 - drainCount * 0.25;
  const holdDeltaFromNotes = round1(Math.max(-1.8, Math.min(1.2, rawHoldDelta)));

  const rawMoveDelta = boostCount * 0.15 - drainCount * 0.1;
  const moveDeltaFromNotes = round1(Math.max(-0.5, Math.min(0.6, rawMoveDelta)));

  return {
    recentDailyCount: recentDaily.length,
    unexpectedCount,
    drainCount,
    boostCount,
    moveDeltaFromNotes,
    holdDeltaFromNotes,
    drainedAreas,
    boostedAreas,
    latestUnexpected,
    latestProgress,
  };
}

export interface WeeklyAxisDeltaSummary {
  areaKey: LifeAreaKey;
  positiveDelta: number;
  negativeDelta: number;
  netDelta: number;
  tradeoffHits: number;
}

export interface WeeklyPatternAuditResult {
  axisDeltas: WeeklyAxisDeltaSummary[];
  tagDistribution: Array<{ tag: ArcLogQuickTag; count: number; pct: number }>;
  mostVulnerableTradeoffArea: LifeAreaKey | null;
  tradeoffHits: number;
  vaccineAdvice: string;
  entriesCount7Days: number;
}

export function computeWeeklyPatternAudit(
  entries: ProgressNoteEntry[],
  lifeDeck: LifeDeckScores,
  refDate: Date = new Date()
): WeeklyPatternAuditResult {
  const refStart = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate()).getTime();
  const in7Days = entries.filter((entry) => {
    const dt = parseLocalIsoDate(entry.dateIso);
    if (!dt) return false;
    const diff = Math.round((refStart - dt.getTime()) / 86400000);
    return diff >= 0 && diff <= 6;
  });

  const posMap: Record<LifeAreaKey, number> = {
    BIO: 0, PSY: 0, SPI: 0, INT: 0, AEX: 0, SOC: 0, ROL: 0, FIN: 0, ENV: 0,
  };
  const negMap: Record<LifeAreaKey, number> = {
    BIO: 0, PSY: 0, SPI: 0, INT: 0, AEX: 0, SOC: 0, ROL: 0, FIN: 0, ENV: 0,
  };
  const tradeoffHitsMap: Record<LifeAreaKey, number> = {
    BIO: 0, PSY: 0, SPI: 0, INT: 0, AEX: 0, SOC: 0, ROL: 0, FIN: 0, ENV: 0,
  };
  const tagCounts: Partial<Record<ArcLogQuickTag, number>> = {};

  for (const entry of in7Days) {
    if (entry.axisDeltas && entry.axisDeltas.length > 0) {
      for (const d of entry.axisDeltas) {
        if (d.delta >= 0) {
          posMap[d.areaKey] += d.delta;
        } else {
          negMap[d.areaKey] += d.delta;
        }
        if (d.kind === "tradeoff") {
          tradeoffHitsMap[d.areaKey] += 1;
        }
      }
    } else if (entry.areaKey && entry.areaKey !== "ALL") {
      if (entry.impact === "boost") posMap[entry.areaKey] += 0.2;
      else if (entry.impact === "drain") negMap[entry.areaKey] -= 0.2;
    }

    if (entry.quickTags) {
      for (const tag of entry.quickTags) {
        tagCounts[tag] = (tagCounts[tag] ?? 0) + 1;
      }
    }
  }

  const axisDeltas: WeeklyAxisDeltaSummary[] = LIFE_AREA_ORDER.map((areaKey) => {
    const positiveDelta = round1(posMap[areaKey]);
    const negativeDelta = round1(negMap[areaKey]);
    return {
      areaKey,
      positiveDelta,
      negativeDelta,
      netDelta: round1(positiveDelta + negativeDelta),
      tradeoffHits: tradeoffHitsMap[areaKey],
    };
  });

  const totalTags = Object.values(tagCounts).reduce<number>((a, b) => a + (b ?? 0), 0);
  const tagDistribution = ARC_LOG_QUICK_TAGS.map((m) => {
    const count = tagCounts[m.tag] ?? 0;
    return {
      tag: m.tag,
      count,
      pct: totalTags > 0 ? Math.round((count / totalTags) * 100) : 0,
    };
  }).sort((a, b) => b.count - a.count);

  let mostVulnerableTradeoffArea: LifeAreaKey | null = null;
  let maxHits = 0;
  let mostNeg = 0;
  for (const row of axisDeltas) {
    if (row.tradeoffHits > maxHits || (row.tradeoffHits === maxHits && row.negativeDelta < mostNeg)) {
      if (row.tradeoffHits > 0 || row.negativeDelta < 0) {
        maxHits = row.tradeoffHits;
        mostNeg = row.negativeDelta;
        mostVulnerableTradeoffArea = row.areaKey;
      }
    }
  }

  if (!mostVulnerableTradeoffArea) {
    const lowest = [...LIFE_AREA_ORDER].sort((a, b) => (lifeDeck[a] ?? 6) - (lifeDeck[b] ?? 6))[0];
    mostVulnerableTradeoffArea = lowest;
  }

  const vulnerableRule = NAVAX_AXIS_RESONANCE_MATRIX[mostVulnerableTradeoffArea];
  const vaccineAdvice =
    maxHits > 0
      ? `Minggu ini sumbu ${mostVulnerableTradeoffArea} (${LIFE_AREAS[mostVulnerableTradeoffArea].subtitle}) paling sering terkena Trade-Off Hold Kritis (${maxHits}x). ${vulnerableRule.tradeoff.reason}. Kalibrasi ulang takaran Aksi & Ruang di Vec-Hold dengan jeda pulih sebelum dorongan berikutnya.`
      : `Tidak ada lonjakan Trade-Off Hold Kritis minggu ini. Pertahankan porsi jeda dan perkuat ${mostVulnerableTradeoffArea} (${LIFE_AREAS[mostVulnerableTradeoffArea].subtitle}) agar daya tampung tetap lapang.`;

  return {
    axisDeltas,
    tagDistribution,
    mostVulnerableTradeoffArea,
    tradeoffHits: maxHits,
    vaccineAdvice,
    entriesCount7Days: in7Days.length,
  };
}

export interface MonthlyWeekPoint {
  weekLabel: string;
  holdStabilityPct: number;
  interruptionIntensityPct: number;
}

export interface MonthlyArcGeometryResult {
  weeklyCurve: MonthlyWeekPoint[];
  axisNetGrowth30d: Array<{ areaKey: LifeAreaKey; netDelta: number; currentScore: number }>;
  particleCounts: Record<ArcParticleType, number>;
  totalParticles: number;
}

export function computeMonthlyArcGeometry(
  entries: ProgressNoteEntry[],
  lifeDeck: LifeDeckScores,
  baselineHoldPct: number,
  refDate: Date = new Date()
): MonthlyArcGeometryResult {
  const refStart = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate()).getTime();
  const in30Days = entries.filter((entry) => {
    const dt = parseLocalIsoDate(entry.dateIso);
    if (!dt) return false;
    const diff = Math.round((refStart - dt.getTime()) / 86400000);
    return diff >= 0 && diff <= 29;
  });

  // 4-week buckets: Mgg 1 (22..29 days ago) .. Mgg 4 (0..6 days ago)
  const weeklyCurve: MonthlyWeekPoint[] = [3, 2, 1, 0].map((bucketIdx, orderIdx) => {
    const minDiff = bucketIdx * 7;
    const maxDiff = bucketIdx === 3 ? 29 : minDiff + 6;
    const bucketEntries = in30Days.filter((entry) => {
      const dt = parseLocalIsoDate(entry.dateIso);
      if (!dt) return false;
      const diff = Math.round((refStart - dt.getTime()) / 86400000);
      return diff >= minDiff && diff <= maxDiff;
    });

    const netHoldShift = bucketEntries.reduce((sum, e) => sum + (e.holdPctDelta ?? 0), 0);
    const interruptionCount = bucketEntries.filter(
      (e) =>
        e.category === "unexpected" ||
        e.impact === "drain" ||
        e.quickTags?.includes("#InterupsiMendadak") ||
        e.quickTags?.includes("#KurasRuang")
    ).length;

    const holdStabilityPct = Math.max(
      18,
      Math.min(96, Math.round(baselineHoldPct + netHoldShift * 0.6))
    );
    const interruptionIntensityPct = Math.max(
      10,
      Math.min(92, interruptionCount * 22 + (bucketEntries.length === 0 ? 12 : 8))
    );

    return {
      weekLabel: `Mgg ${orderIdx + 1}`,
      holdStabilityPct,
      interruptionIntensityPct,
    };
  });

  const netMap: Record<LifeAreaKey, number> = {
    BIO: 0, PSY: 0, SPI: 0, INT: 0, AEX: 0, SOC: 0, ROL: 0, FIN: 0, ENV: 0,
  };
  const particleCounts: Record<ArcParticleType, number> = {
    spark: 0,
    ripple: 0,
    dust: 0,
  };

  for (const entry of in30Days) {
    if (entry.axisDeltas) {
      for (const d of entry.axisDeltas) {
        netMap[d.areaKey] += d.delta;
      }
    }
    if (entry.particleType) {
      particleCounts[entry.particleType] += 1;
    } else if (entry.impact === "drain" || entry.category === "unexpected") {
      particleCounts.ripple += 1;
    } else if (entry.category === "reflection") {
      particleCounts.dust += 1;
    } else {
      particleCounts.spark += 1;
    }
  }

  const axisNetGrowth30d = LIFE_AREA_ORDER.map((areaKey) => ({
    areaKey,
    netDelta: round1(netMap[areaKey]),
    currentScore: round1(lifeDeck[areaKey] ?? 6),
  }));

  const totalParticles = particleCounts.spark + particleCounts.ripple + particleCounts.dust;

  return {
    weeklyCurve,
    axisNetGrowth30d,
    particleCounts,
    totalParticles,
  };
}

