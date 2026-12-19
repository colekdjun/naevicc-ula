import type {
  HabitItem,
  LifeAreaKey,
  LifeDeckScores,
  PotentialKeyProfile,
  RelationshipLens,
  RipplePerson,
} from "./types";

export interface LifeAreaMeta {
  key: LifeAreaKey;
  title: string;
  subtitle: string;
  color: string;
  frameStyle: PotentialKeyProfile["keyCardStyle"]["frame"];
  auraName: string;
  archetypeTitle: string;
  quickQuestion: string;
  quickLowLabel: string;
  quickHighLabel: string;
  branches: string[];
  lowSuggestion: string;
}

export const FRAME_BLANK_URL = encodeURI("/assets/aistudio/act of art 00 (frame).png");
export const BACK_CARD_URL = encodeURI("/assets/aistudio/act of art (back) blank.png");

export interface CardSampleAsset {
  id: string;
  label: string;
  url: string;
  objectPosition: string;
  faceFocus: { x: number; y: number; zoom: number };
  isBlankFrame?: boolean;
  hasBakedName?: boolean;
}

export const CARD_SAMPLES: CardSampleAsset[] = [
  {
    id: "jun",
    label: "Nico",
    url: encodeURI("/assets/aistudio/act of art 01 (JUN).png"),
    objectPosition: "50% 52%",
    faceFocus: { x: 50, y: 52, zoom: 1.05 },
    hasBakedName: true,
  },
  {
    id: "john_uncle",
    label: "AkiAgam",
    url: encodeURI("/assets/aistudio/act of art 07 (John uncle).png"),
    objectPosition: "50% 52%",
    faceFocus: { x: 50, y: 52, zoom: 1.05 },
    hasBakedName: false,
  },
  {
    id: "j3rd",
    label: "Ezra",
    url: encodeURI("/assets/aistudio/act of art 04 (J³Rd).png"),
    objectPosition: "50% 52%",
    faceFocus: { x: 50, y: 52, zoom: 1.05 },
    hasBakedName: true,
  },
  {
    id: "jeany",
    label: "Vella",
    url: encodeURI("/assets/aistudio/act of art 06 (Jeany).png"),
    objectPosition: "50% 50%",
    faceFocus: { x: 50, y: 50, zoom: 1.05 },
    hasBakedName: true,
  },
  {
    id: "jrx",
    label: "Ian",
    url: encodeURI("/assets/aistudio/act of art 08 (JRx).png"),
    objectPosition: "50% 52%",
    faceFocus: { x: 50, y: 52, zoom: 1.05 },
    hasBakedName: false,
  },
  {
    id: "jan",
    label: "Chii",
    url: encodeURI("/assets/aistudio/act of art 03 (JAN).png"),
    objectPosition: "50% 52%",
    faceFocus: { x: 50, y: 52, zoom: 1.06 },
    hasBakedName: true,
  },
  {
    id: "jin",
    label: "Coeg",
    url: encodeURI("/assets/aistudio/act of art 02 (JIN).png"),
    objectPosition: "50% 52%",
    faceFocus: { x: 50, y: 52, zoom: 1.05 },
    hasBakedName: true,
  },
  {
    id: "mystery",
    label: "¿",
    url: encodeURI("/assets/aistudio/act of art 09 (¿).png"),
    objectPosition: "50% 52%",
    faceFocus: { x: 50, y: 52, zoom: 1.05 },
    hasBakedName: false,
  },
];

export const LIFE_AREA_ORDER: LifeAreaKey[] = [
  "BIO",
  "PSY",
  "SPI",
  "INT",
  "AEX",
  "SOC",
  "ROL",
  "FIN",
  "ENV",
];

export const LIFE_AREAS: Record<LifeAreaKey, LifeAreaMeta> = {
  BIO: {
    key: "BIO",
    title: "Body & Energy",
    subtitle: "Ritme Tubuh",
    color: "#B45309",
    frameStyle: "warm-gold",
    auraName: "Amber Vitality",
    archetypeTitle: "Fit & Full Charge",
    quickQuestion: "Seberapa segar dan bertenaga ritme tubuhmu beberapa hari terakhir?",
    quickLowLabel: "Sering lemas / ritme terganggu",
    quickHighLabel: "Segar, pulih, & ritme selaras",
    branches: [
      "Tidur & Pemulihan",
      "Nutrisi & Proporsi Tubuh",
      "Tenaga & Vitalitas Organ",
      "Kualitas Napas & Stamina",
      "Kekuatan & Kelenturan",
      "Ritme Minum & Hidrasi",
      "Sinyal Nyeri & Ketegangan",
      "Konsistensi Gerak Harian",
      "Daya Tahan Imun",
    ],
    lowSuggestion:
      "Tambah 30 menit jam tidur malam ini dan minum air putih sebelum kopi.",
  },
  PSY: {
    key: "PSY",
    title: "Heart & Mind",
    subtitle: "Hati & Pikiran",
    color: "#BE123C",
    frameStyle: "rose-heart",
    auraName: "Warm Crimson",
    archetypeTitle: "Chill Mind",
    quickQuestion: "Apakah isi kepala dan emosimu terasa cukup tenang atau gampang penuh?",
    quickLowLabel: "Cepat kewalahan / overthinking",
    quickHighLabel: "Jernih, tenang, & stabil",
    branches: [
      "Kejernihan Emosi",
      "Batas Aman Pikiran",
      "Cara Merespons Stres",
      "Kebersihan Batin dari Dendam",
      "Kecepatan Pulih dari Kecewa",
      "Keberanian Berkata Jujur",
      "Kapasitas Menampung Tekanan",
      "Rasa Aman di Dalam Diri",
      "Keseimbangan Optimis & Realistis",
    ],
    lowSuggestion:
      "Sisihkan 10 menit tanpa layar sebelum tidur untuk menuliskan hal yang mengganjal.",
  },
  SPI: {
    key: "SPI",
    title: "Faith & Meaning",
    subtitle: "Nilai & Makna",
    color: "#6D28D9",
    frameStyle: "plum-meaning",
    auraName: "Violet Depth",
    archetypeTitle: "Punya Kompas Hidup",
    quickQuestion: "Apakah hari-harimu terasa punya arah dan makna yang menenangkan?",
    quickLowLabel: "Terasa hampa / autopilot",
    quickHighLabel: "Terhubung & punya tujuan jelas",
    branches: [
      "Koneksi Doa / Refleksi Hening",
      "Rasa Syukur Harian",
      "Keyakinan saat Menghadapi Ketidakpastian",
      "Keselarasan Nilai Hidup & Aksi",
      "Keikhlasan Melepas yang di Luar Kendali",
      "Makna di Balik Perjuangan",
      "Rasa Terhubung dengan Sesama & Semesta",
      "Kompas Moral Saat Bingung",
      "Kedamaian Batin Pagi Hari",
    ],
    lowSuggestion:
      "Luangkan 5 menit hening di pagi hari untuk mengingat kembali alasan terdalammu.",
  },
  INT: {
    key: "INT",
    title: "Brain & Knowledge",
    subtitle: "Otak & Ilmu",
    color: "#1D4ED8",
    frameStyle: "cobalt-clarity",
    auraName: "Cobalt Clarity",
    archetypeTitle: "Problem Solver",
    quickQuestion: "Seberapa tajam fokusmu untuk belajar hal baru dan mengambil keputusan?",
    quickLowLabel: "Gampang terdistraksi / buntu",
    quickHighLabel: "Fokus dalam & cepat menangkap pola",
    branches: [
      "Fokus Mendalam Tanpa Distraksi",
      "Rasa Ingin Tahu & Belajar Rutin",
      "Kejernihan Memecah Masalah",
      "Ingatan & Catatan Terstruktur",
      "Kualitas Membaca / Riset",
      "Berpikir Kritis Tanpa Terburu-buru",
      "Kecepatan Belajar Skill Baru",
      "Kualitas Keputusan Harian",
      "Keterbukaan pada Sudut Pandang Baru",
    ],
    lowSuggestion:
      "Blokir satu sesi fokus 25 menit tanpa notifikasi untuk satu hal prioritas.",
  },
  AEX: {
    key: "AEX",
    title: "Sense & Expression",
    subtitle: "Rasa & Ekspresi",
    color: "#C2410C",
    frameStyle: "warm-gold",
    auraName: "Terracotta Spark",
    archetypeTitle: "Vibe Creator",
    quickQuestion: "Apakah kamu punya ruang untuk menikmati keindahan dan mengekspresikan diri?",
    quickLowLabel: "Kaku / terpendam",
    quickHighLabel: "Hidup, kreatif, & ekspresif",
    branches: [
      "Kepekaan Menikmati Hal Sederhana",
      "Saluran Ekspresi Kreatif",
      "Gaya Komunikasi & Bahasa Tubuh",
      "Rasa Humor & Keringanan Hati",
      "Apresiasi Musik, Seni, & Alam",
      "Kejujuran Mengungkapkan Perasaan",
      "Sentuhan Estetika di Keseharian",
      "Playfulness & Spontanitas Sehat",
      "Kenyamanan Menjadi Diri Sendiri",
    ],
    lowSuggestion:
      "Beri ruang 15 menit untuk ekspresi bebas tanpa target hasil.",
  },
  SOC: {
    key: "SOC",
    title: "Relations & People",
    subtitle: "Hubungan & Sesama",
    color: "#0F766E",
    frameStyle: "emerald-grounded",
    auraName: "Jade Harmony",
    archetypeTitle: "People Person",
    quickQuestion: "Bagaimana kualitas obrolan dan dukungan dari orang-orang terdekatmu?",
    quickLowLabel: "Terasa sendirian / banyak gesekan",
    quickHighLabel: "Hangat, saling dukung, & aman",
    branches: [
      "Kualitas Lingkar Terdekat",
      "Kemampuan Mendengar Tanpa Menghakimi",
      "Batas Sehat dengan Orang Lain",
      "Kepercayaan & Keterbukaan",
      "Kehadiran Saat Berkumpul",
      "Resolusi Konflik dengan Tenang",
      "Rasa Saling Menghargai",
      "Koneksi Komunitas / Pertemanan",
      "Kesediaan Minta & Memberi Tolong",
    ],
    lowSuggestion:
      "Kirim satu pesan tulus ke orang terdekatmu hari ini tanpa membahas kerjaan.",
  },
  ROL: {
    key: "ROL",
    title: "Work & Role",
    subtitle: "Kerja & Peran",
    color: "#92400E",
    frameStyle: "warm-gold",
    auraName: "Bronze Drive",
    archetypeTitle: "Eksekutor Sat-Set",
    quickQuestion: "Seberapa selaras pekerjaan dan tanggung jawabmu dengan tenagamu saat ini?",
    quickLowLabel: "Keteteran / kurang bermakna",
    quickHighLabel: "Terkendali, berdampak, & mantap",
    branches: [
      "Kejelasan Prioritas Kerja",
      "Eksekusi Konsisten Tanpa Menunda",
      "Kesesuaian Peran & Bakat",
      "Batas Jam Kerja & Istirahat",
      "Kualitas Kolaborasi Tim",
      "Rasa Memiliki atas Hasil Kerja",
      "Penguasaan Alat & Alur Kerja",
      "Keberanian Menolak Tugas Berlebih",
      "Kepuasan Kontribusi Harian",
    ],
    lowSuggestion:
      "Pilih 1 tugas paling berdampak untuk dituntaskan hari ini.",
  },
  FIN: {
    key: "FIN",
    title: "Money & Assets",
    subtitle: "Uang & Harta",
    color: "#15803D",
    frameStyle: "emerald-grounded",
    auraName: "Forest Reserve",
    archetypeTitle: "Cuan Minded",
    quickQuestion: "Seberapa aman dan terkelola arus keuangan serta cadanganmu saat ini?",
    quickLowLabel: "Ketat / bikin cemas",
    quickHighLabel: "Rapi, aman, & bertumbuh",
    branches: [
      "Arus Kas Bulanan",
      "Dana Darurat & Cadangan Aman",
      "Kebebasan dari Tekanan Utang",
      "Kesadaran Pengeluaran Impulsif",
      "Investasi Diri & Aset Produktif",
      "Transparansi Catatan Keuangan",
      "Rencana Jangka Menengah",
      "Kemurahan Hati & Berbagi",
      "Ketenangan Saat Membahas Uang",
    ],
    lowSuggestion:
      "Cek 3 pos pengeluaran terbesar minggu ini agar rasa kendali kembali tenang.",
  },
  ENV: {
    key: "ENV",
    title: "Space & Order",
    subtitle: "Tempat & Aturan",
    color: "#334155",
    frameStyle: "cobalt-clarity",
    auraName: "Slate Order",
    archetypeTitle: "Rapi & Cozy",
    quickQuestion: "Apakah kamar/ruang kerjamu mendukungmu untuk tenang dan fokus?",
    quickLowLabel: "Berantakan / bising / pengap",
    quickHighLabel: "Rapi, terang pas, & nyaman",
    branches: [
      "Pencahayaan Ruang & Sirkulasi",
      "Kualitas Udara & Suhu Nyaman",
      "Ketenangan & Kebisingan Akustik",
      "Kerapian Meja & Zona Kerja",
      "Kebersihan Tempat Istirahat",
      "Ritme Jadwal & Aturan Harian",
      "Pengurangan Barang Tidak Terpakai",
      "Batas Ruang Kerja vs Ruang Santai",
      "Kebiasaan Merapikan Sebelum Tidur",
    ],
    lowSuggestion:
      "Rapikan satu sudut meja atau buka jendela 15 menit hari ini.",
  },
};

/**
 * Rich Primary × Secondary Navax Archetypes covering all 9×8 axis pairings
 * plus shape-based holistic archetypes.
 */
export const NAVAX_PAIR_ARCHETYPES: Record<LifeAreaKey, Partial<Record<LifeAreaKey, string>>> = {
  BIO: {
    PSY: "Fit & Chill",
    SPI: "Gerak Searah",
    INT: "Fit & Smart",
    AEX: "Aktif & Ekspresif",
    SOC: "Seru & Energik",
    ROL: "Sat-Set Tahan Lama",
    FIN: "Sehat & Produktif",
    ENV: "Rapi & Bugar",
  },
  PSY: {
    BIO: "Tenang & Bugar",
    SPI: "Kalem Berprinsip",
    INT: "Cool-Headed Thinker",
    AEX: "Peka & Ekspresif",
    SOC: "Safe Space Circle",
    ROL: "Santai Tapi Jalan",
    FIN: "Santai Soal Duit",
    ENV: "Cozy & Tenang",
  },
  SPI: {
    BIO: "Mindful & Fit",
    PSY: "Hati Adem",
    INT: "Cerdas Berprinsip",
    AEX: "Kreatif Punya Prinsip",
    SOC: "Solidaritas Tinggi",
    ROL: "Kerja Pakai Prinsip",
    FIN: "Cuan Halal & Aman",
    ENV: "Vibes Positif Banget",
  },
  INT: {
    BIO: "Otak Encer, Badan Fit",
    PSY: "Analis Kalem",
    SPI: "Thinker Berkompas",
    AEX: "Ide Kreatif & Tajam",
    SOC: "Jago Ngobrol Berbobot",
    ROL: "Ahli Strategi Sat-Set",
    FIN: "Smart Money Planner",
    ENV: "Sistem Rapi Pol",
  },
  AEX: {
    BIO: "Kreatif Nggak Kenal Lelah",
    PSY: "Jago Salurin Mood",
    SPI: "Karya Punya Pesan",
    INT: "Desainer Ide Segar",
    SOC: "Asyik & Ekspresif",
    ROL: "Kreator Multi-Talenta",
    FIN: "Hobi Jadi Cuan",
    ENV: "Estetik Abis",
  },
  SOC: {
    BIO: "Si Paling Aktif Nongkrong",
    PSY: "Pendengar Paling Enak",
    SPI: "Bestie Satu Frekuensi",
    INT: "Connector Cerdas",
    AEX: "Mood Booster Tongkrongan",
    ROL: "Partner Kerja Andalan",
    FIN: "Networking Jalan Terus",
    ENV: "Tuan Rumah Asyik",
  },
  ROL: {
    BIO: "Hustler Stamina Kuat",
    PSY: "Kerja Keras Tetap Kalem",
    SPI: "Eksekutor Punya Prinsip",
    INT: "Lead Cerdas & Cepat",
    AEX: "Kerja Kreatif Nggak Kaku",
    SOC: "Team Player Solid",
    FIN: "Kerja Keras Hasil Jelas",
    ENV: "Produktif & Terjadwal",
  },
  FIN: {
    BIO: "Bugar & Dompet Aman",
    PSY: "Tenang Finansial",
    SPI: "Cuan Terarah",
    INT: "Strategi Cuan Jitu",
    AEX: "Kreatif Cetak Nilai",
    SOC: "Sukses Bareng Circle",
    ROL: "Cuan & Karier Nanjak",
    ENV: "Aset Rapi Terkelola",
  },
  ENV: {
    BIO: "Setup Nyaman, Badan Segar",
    PSY: "Kamar Cozy, Hati Adem",
    SPI: "Ruang Positif & Tenang",
    INT: "Setup Produktif Rapi",
    AEX: "Kamar Estetik Vibes",
    SOC: "Spot Nongkrong Nyaman",
    ROL: "Workspace Anti-Berantakan",
    FIN: "Tertata & Mapan",
  },
};

export interface NavaxSpecialArchetype {
  id: string;
  title: string;
  descriptor: string;
}

export const NAVAX_SPECIAL_ARCHETYPES: Record<string, NavaxSpecialArchetype> = {
  zero_reset: {
    id: "zero_reset",
    title: "Mode Fresh Start",
    descriptor: "Semua poin lagi netral · siap mulai lembaran baru dari awal.",
  },
  deep_recovery: {
    id: "deep_recovery",
    title: "Low-Bat Mode",
    descriptor: "Skor lagi di zona minus · santai dulu sambil ngisi ulang tenaga.",
  },
  steady_rebuilder: {
    id: "steady_rebuilder",
    title: "Mode Upgrade Pelan",
    descriptor: "Lagi berbenah pelan-pelan biar ritme pelan-pelan balik ngebut.",
  },
  apex_harmonic: {
    id: "apex_harmonic",
    title: "All-Rounder Pro",
    descriptor: "Semua area lagi gacor dan kompak · gerak jalan terus, mental tetap aman.",
  },
  balanced_keeper: {
    id: "balanced_keeper",
    title: "Balanced Vibes",
    descriptor: "Semua aspek jalan barengan dengan santai tanpa ada yang jomplang.",
  },
};


export const DEFAULT_LIFE_DECK: LifeDeckScores = {
  BIO: 0,
  PSY: 0,
  SPI: 0,
  INT: 0,
  AEX: 0,
  SOC: 0,
  ROL: 0,
  FIN: 0,
  ENV: 0,
};

export const DEFAULT_HABITS: HabitItem[] = [
  {
    id: "ritual_sleep",
    label: "Tidur & bangun di jam tetap",
    kind: "ritual",
    effects: { BIO: 0.6, PSY: 0.4 },
    active: false,
  },
  {
    id: "ritual_walk",
    label: "Jalan pagi / olahraga 20+ menit",
    kind: "ritual",
    effects: { BIO: 0.7, AEX: 0.3 },
    active: false,
  },
  {
    id: "ritual_journal",
    label: "Jeda hening / menulis refleksi",
    kind: "ritual",
    effects: { PSY: 0.6, SPI: 0.6 },
    active: false,
  },
  {
    id: "ritual_tidy",
    label: "Rapikan meja & kamar 5 menit",
    kind: "ritual",
    effects: { ENV: 0.7, INT: 0.3 },
    active: false,
  },
  {
    id: "ritual_budget",
    label: "Catat pengeluaran harian",
    kind: "ritual",
    effects: { FIN: 0.6, ROL: 0.3 },
    active: false,
  },
  {
    id: "escape_doomscroll",
    label: "Begadang / scrolling larut malam",
    kind: "escape",
    effects: { BIO: -0.7, PSY: -0.5, INT: -0.4 },
    active: false,
  },
  {
    id: "escape_overwork",
    label: "Kerja lewat batas / people-pleasing",
    kind: "escape",
    effects: { PSY: -0.6, BIO: -0.4, SOC: -0.4 },
    active: false,
  },
  {
    id: "escape_impulse",
    label: "Belanja / jajan pelarian stres",
    kind: "escape",
    effects: { FIN: -0.7, PSY: -0.3 },
    active: false,
  },
  {
    id: "escape_avoid",
    label: "Silent treatment / tunda obrolan penting",
    kind: "escape",
    effects: { SOC: -0.6, ROL: -0.4 },
    active: false,
  },
];

export interface InnerStateOption {
  id: string;
  symbol: string;
  label: string;
  title: string;
  description: string;
  semuEffects?: Partial<Record<LifeAreaKey, number>>;
  moveModifier: number;
  holdModifier: number;
}

export const INNER_STATES: InnerStateOption[] = [
  { id: "grounded", symbol: "*", label: "LCK", title: "Momentum Pas", description: "Langkah terasa ringan, timing selaras.", semuEffects: { ROL: 0.5, FIN: 0.4 }, moveModifier: 0.6, holdModifier: 0.03 },
  { id: "curious", symbol: "✦", label: "MIR", title: "Terobosan Baru", description: "Peluang segar terbuka dan hambatan mengecil.", semuEffects: { INT: 0.6, AEX: 0.5 }, moveModifier: 0.7, holdModifier: 0.04 },
  { id: "determined", symbol: "⚡", label: "CRS", title: "Guncangan Mendadak", description: "Tekanan muncul tiba-tiba menguji ruang napas.", semuEffects: { ENV: -0.6, BIO: -0.5 }, moveModifier: -0.4, holdModifier: -0.06 },
  { id: "illusion", symbol: "~", label: "ILL", title: "Jaga Citra / Topeng", description: "Menjaga kesan kuat di luar saat batas diri menipis.", semuEffects: { SOC: -0.5, PSY: -0.5 }, moveModifier: -0.2, holdModifier: -0.04 },
  { id: "blindspot", symbol: "?", label: "BLD", title: "Titik Buta", description: "Ada bagian yang luput dievaluasi sebelum jalan.", semuEffects: { INT: -0.5, SPI: -0.4 }, moveModifier: -0.4, holdModifier: -0.03 },
  { id: "residue", symbol: "▼", label: "WND", title: "Residu Masa Lalu", description: "Beban lama masih memengaruhi batas aman hari ini.", semuEffects: { PSY: -0.6, SOC: -0.4 }, moveModifier: -0.3, holdModifier: -0.04 },
  { id: "stretched", symbol: "Ø", label: "STG", title: "Macet / Burnout", description: "Energi eksekusi menipis, perlu jeda pulih.", semuEffects: { ROL: -0.7, BIO: -0.6 }, moveModifier: -0.8, holdModifier: -0.05 },
  { id: "scattered", symbol: "⇄", label: "CNF", title: "Perang Batin", description: "Fokus terbelah antara dua keputusan bertentangan.", semuEffects: { PSY: -0.6, SPI: -0.5 }, moveModifier: -0.6, holdModifier: -0.03 },
  { id: "grateful", symbol: "↑↓", label: "FLX", title: "Ritme Naik-Turun", description: "Tempo berubah cepat, perlu menjaga keseimbangan.", semuEffects: { BIO: -0.4, ENV: -0.4 }, moveModifier: -0.2, holdModifier: -0.02 },
];

export function normalizeInnerStateId(id: string): string {
  const map: Record<string, string> = {
    lck: "grounded",
    mir: "curious",
    crs: "determined",
    ill: "illusion",
    bld: "blindspot",
    wnd: "residue",
    stg: "stretched",
    cnf: "scattered",
    flx: "grateful",
  };
  return map[id.toLowerCase()] ?? id;
}

/**
 * Symmetric mutual-exclusivity rules for Inner States (1–3 selectable):
 * Contradictory states cannot be active simultaneously.
 */
export const INNER_STATE_CONFLICTS: Record<string, string[]> = {
  grounded: ["stretched", "scattered", "determined", "grateful"],
  curious: ["stretched", "blindspot"],
  determined: ["grounded"],
  illusion: [],
  blindspot: ["curious"],
  residue: [],
  stretched: ["grounded", "curious"],
  scattered: ["grounded"],
  grateful: ["grounded"],
};

export function getConflictingInnerStates(selectedIds: string[], candidateId: string): string[] {
  const normCand = normalizeInnerStateId(candidateId);
  const conflicts = INNER_STATE_CONFLICTS[normCand] ?? [];
  return selectedIds.filter((rawId) => {
    const id = normalizeInnerStateId(rawId);
    return id !== normCand && (conflicts.includes(id) || (INNER_STATE_CONFLICTS[id] ?? []).includes(normCand));
  });
}

export const RELATIONSHIP_LENSES: Array<{
  id: RelationshipLens;
  label: string;
  subtitle: string;
  weights: Record<LifeAreaKey, number>;
  priorityAreas: LifeAreaKey[];
}> = [
  {
    id: "romantic",
    label: "Pasangan",
    subtitle: "Emosi & Komitmen",
    weights: {
      PSY: 0.18,
      SOC: 0.18,
      AEX: 0.14,
      SPI: 0.12,
      FIN: 0.12,
      BIO: 0.10,
      ENV: 0.08,
      INT: 0.04,
      ROL: 0.04,
    },
    priorityAreas: ["PSY", "SOC", "AEX", "SPI", "FIN"],
  },
  {
    id: "friends",
    label: "Sahabat / Teman",
    subtitle: "Lingkar & Cerita",
    weights: {
      SOC: 0.22,
      PSY: 0.18,
      AEX: 0.16,
      INT: 0.14,
      SPI: 0.10,
      BIO: 0.08,
      ENV: 0.06,
      ROL: 0.03,
      FIN: 0.03,
    },
    priorityAreas: ["SOC", "PSY", "AEX", "INT", "SPI"],
  },
  {
    id: "work",
    label: "Rekan Kerja",
    subtitle: "Peran & Eksekusi",
    weights: {
      ROL: 0.24,
      INT: 0.20,
      FIN: 0.16,
      ENV: 0.12,
      PSY: 0.10,
      SOC: 0.10,
      BIO: 0.04,
      AEX: 0.02,
      SPI: 0.02,
    },
    priorityAreas: ["ROL", "INT", "FIN", "ENV", "PSY"],
  },
  {
    id: "family",
    label: "Orang Tua & Keluarga",
    subtitle: "Rumah & Kehangatan",
    weights: {
      PSY: 0.20,
      SOC: 0.20,
      SPI: 0.16,
      BIO: 0.14,
      ENV: 0.14,
      FIN: 0.08,
      AEX: 0.04,
      ROL: 0.02,
      INT: 0.02,
    },
    priorityAreas: ["PSY", "SOC", "SPI", "BIO", "ENV"],
  },
  {
    id: "mentor",
    label: "Guru / Mentor",
    subtitle: "Wawasan & Arah",
    weights: {
      INT: 0.24,
      ROL: 0.22,
      SPI: 0.16,
      AEX: 0.12,
      PSY: 0.12,
      SOC: 0.06,
      BIO: 0.04,
      ENV: 0.02,
      FIN: 0.02,
    },
    priorityAreas: ["INT", "ROL", "SPI", "AEX", "PSY"],
  },
  {
    id: "community",
    label: "Tim / Komunitas",
    subtitle: "Gerak Kolektif",
    weights: {
      SOC: 0.22,
      ROL: 0.20,
      ENV: 0.16,
      BIO: 0.12,
      INT: 0.12,
      AEX: 0.08,
      PSY: 0.06,
      SPI: 0.02,
      FIN: 0.02,
    },
    priorityAreas: ["SOC", "ROL", "ENV", "BIO", "INT"],
  },
  {
    id: "custom",
    label: "Kustom Sendiri",
    subtitle: "Atur Nama & Area",
    weights: {
      BIO: 0.12,
      PSY: 0.12,
      SPI: 0.11,
      INT: 0.11,
      AEX: 0.11,
      SOC: 0.12,
      ROL: 0.11,
      FIN: 0.10,
      ENV: 0.10,
    },
    priorityAreas: ["PSY", "SOC", "ROL", "BIO"],
  },
];

export const COMPANION_PRESETS: RipplePerson[] = [
  {
    id: "preset_jun",
    name: "Nico",
    avatarUrl: encodeURI("/assets/aistudio/act of art 01 (JUN).png"),
    roleTag: "Seimbang & Stabil",
    desireTargetArea: "PSY",
    escapeHabits: ["escape_overwork"],
    lifeDeck: {
      BIO: 6,
      PSY: 6,
      SPI: 6,
      INT: 6,
      AEX: 6,
      SOC: 6,
      ROL: 6,
      FIN: 6,
      ENV: 6,
    },
  },
  {
    id: "preset_john",
    name: "AkiAgam",
    avatarUrl: encodeURI("/assets/aistudio/act of art 07 (John uncle).png"),
    roleTag: "Teduh & Penjaga Makna",
    desireTargetArea: "SPI",
    escapeHabits: [],
    lifeDeck: {
      BIO: 5,
      PSY: 8.2,
      SPI: 8.6,
      INT: 7.4,
      AEX: 5,
      SOC: 8.0,
      ROL: 6.9,
      FIN: 7.5,
      ENV: 7.8,
    },
  },
  {
    id: "preset_j3rd",
    name: "Ezra",
    avatarUrl: encodeURI("/assets/aistudio/act of art 04 (J³Rd).png"),
    roleTag: "Tajam Pikiran & Visioner",
    desireTargetArea: "INT",
    escapeHabits: ["escape_overwork"],
    lifeDeck: {
      BIO: 6.4,
      PSY: 5.8,
      SPI: 7.6,
      INT: 8.8,
      AEX: 4,
      SOC: 6.1,
      ROL: 7.9,
      FIN: 6.3,
      ENV: 6.8,
    },
  },
  {
    id: "preset_jeany",
    name: "Vella",
    avatarUrl: encodeURI("/assets/aistudio/act of art 06 (Jeany).png"),
    roleTag: "Ekspresif & Peka Rasa",
    desireTargetArea: "AEX",
    escapeHabits: ["escape_impulse"],
    lifeDeck: {
      BIO: 7.5,
      PSY: 7.5,
      SPI: 6.2,
      INT: 5.2,
      AEX: 8.8,
      SOC: 8.1,
      ROL: 7.3,
      FIN: 6.0,
      ENV: 5.7,
    },
  },
  {
    id: "preset_jrx",
    name: "Ian",
    avatarUrl: encodeURI("/assets/aistudio/act of art 08 (JRx).png"),
    roleTag: "Tajam & Strategis",
    desireTargetArea: "FIN",
    escapeHabits: ["escape_avoid"],
    lifeDeck: {
      BIO: 7.2,
      PSY: 3,
      SPI: 5.2,
      INT: 8.5,
      AEX: 7.0,
      SOC: 7.4,
      ROL: 8.4,
      FIN: 8.1,
      ENV: 7,
    },
  },
  {
    id: "preset_jan",
    name: "Chii",
    avatarUrl: encodeURI("/assets/aistudio/act of art 03 (JAN).png"),
    roleTag: "Peka Hati & Hangat",
    desireTargetArea: "SOC",
    escapeHabits: ["escape_doomscroll"],
    lifeDeck: {
      BIO: 6,
      PSY: 3,
      SPI: 6.9,
      INT: 6,
      AEX: 8.0,
      SOC: 8.5,
      ROL: 7.2,
      FIN: 4,
      ENV: 7.3,
    },
  },
  {
    id: "preset_jin",
    name: "Coeg",
    avatarUrl: encodeURI("/assets/aistudio/act of art 02 (JIN).png"),
    roleTag: "Bertenaga & Berprinsip",
    desireTargetArea: "ROL",
    escapeHabits: ["escape_avoid"],
    lifeDeck: {
      BIO: 8,
      PSY: 6.9,
      SPI: 8,
      INT: 8.3,
      AEX: 6.2,
      SOC: 3,
      ROL: 7,
      FIN: 6,
      ENV: 5,
    },
  },
];

export interface Table33ItemMeta<K extends string> {
  key: K;
  title: string;
  meaning: string;
  readOnly?: boolean;
}

export const ACTION_DRIVERS: Array<
  Table33ItemMeta<
    "DES" | "REF" | "FOC" | "PLN" | "DEC" | "ADP" | "TIM" | "ACT" | "OBS"
  >
> = [
  { key: "DES", title: "Desire & Drive", meaning: "Arah keinginan & gairah tujuan berikutnya" },
  { key: "FOC", title: "Focus", meaning: "Ketajaman perhatian & kejernihan dari dalam" },
  { key: "PLN", title: "Plan & Strategy", meaning: "Urutan langkah & strategi sebelum bergerak" },
  { key: "DEC", title: "Decision", meaning: "Ketegasan batin dalam memilih arah" },
  { key: "ADP", title: "Adaptability", meaning: "Kelenturan menjembatani cara saat bergerak keluar" },
  { key: "TIM", title: "Time Rhythm", meaning: "Membaca momentum & menjaga tempo di lapangan" },
  { key: "ACT", title: "Real Action", meaning: "Keberanian eksekusi nyata keluar" },
  { key: "OBS", title: "Hurdles & Tests", meaning: "Rintangan, gesekan, & ujian hasil di lapangan" },
  { key: "REF", title: "Reflection", meaning: "Evaluasi batin & keikhlasan pemulihan setelah melangkah" },
];

export const CONTAINER_MEASURES: Array<
  Table33ItemMeta<
    "CAP" | "VAL" | "BND" | "BAL" | "HAB" | "EXP" | "PWR" | "OUT" | "RSK"
  >
> = [
  { key: "CAP", title: "Capacity", meaning: "Luas daya tampung fisik & batin dari dalam" },
  { key: "VAL", title: "Self-Worth", meaning: "Keteguhan memegang prinsip & makna diri" },
  { key: "BND", title: "Boundaries", meaning: "Garis batas tegas antara dalam dan luar" },
  { key: "EXP", title: "Expectations", meaning: "Tingginya standar & tuntutan diri maupun luar" },
  { key: "PWR", title: "Intensity", meaning: "Besarnya tenaga yang didorong keluar" },
  { key: "OUT", title: "Real Results", meaning: "Wujud hasil nyata yang terlihat di luar" },
  { key: "RSK", title: "Risks & Cost", meaning: "Risiko & konsekuensi setelah hasil diambil" },
  {
    key: "HAB",
    title: "Habits & Cycles",
    meaning: "Keteraturan rutinitas pembina & pemulihan (otomatis dari kebiasaan)",
    readOnly: true,
  },
  { key: "BAL", title: "Balance", meaning: "Keseimbangan & pemulihan utuh untuk kesiapan tujuan" },
];

export function sanitizeArcUsername(name?: string): string {
  const cleaned = (name || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
  return cleaned.length >= 2 ? cleaned : "USER";
}

export function generateStableArcCode(name?: string, existingSuffix?: string): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = existingSuffix && /^[A-Z0-9]{4,10}$/i.test(existingSuffix) ? existingSuffix.toUpperCase() : "";
  if (!suffix) {
    const bytes = new Uint8Array(7);
    if (typeof globalThis.crypto?.getRandomValues === "function") {
      globalThis.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    for (let i = 0; i < bytes.length; i++) {
      suffix += chars[bytes[i] % chars.length];
    }
  }
  const userPart = sanitizeArcUsername(name);
  return `ARC-${userPart}-${suffix}`;
}

export function withUpdatedArcUsername(currentCode: string, name: string): string {
  const parts = currentCode.trim().toUpperCase().split("-");
  const suffix = parts.length >= 3 ? parts[parts.length - 1] : parts.length === 2 ? parts[1] : undefined;
  return generateStableArcCode(name, suffix);
}

export function createInitialProfile(): PotentialKeyProfile {
  return {
    version: 2,
    syncCode: generateStableArcCode(),
    name: "",
    ageCategory: undefined,
    lansiaApproved: false,
    physicalSensoryNotes: {
      motorLimitation: 0,
      sensoryFatigue: 0,
      note: "",
    },
    avatarDataUrl: null,
    aiCardDataUrl: null,
    cardCreated: false,
    keyCardStyle: {
      frame: "warm-gold",
      aura: "Amber Vitality",
    },
    baseLifeDeck: { ...DEFAULT_LIFE_DECK },
    lifeDeck: { ...DEFAULT_LIFE_DECK },
    branches: {},
    quickCheckIn: {},
    habits: DEFAULT_HABITS.map((h) => ({ ...h })),
    innerStates: [],
    expertSync: {
      enabled: false,
      sleepHours: null,
      sleepConsistency: null,
      heightCm: null,
      weightKg: null,
      bodyFatPct: null,
      calories: null,
      proteinIntake: null,
      stepsPerDay: null,
      workoutMinutes: null,
      restingHr: null,
      hrvMs: null,
      roomKelvin: null,
      roomLux: null,
      roomAqi: null,
      roomTempC: null,
      roomDb: null,
      manualOverrides: {},
    },
    smartDevices: {
      scale: false,
      heightMeter: false,
      wearable: false,
      smartLamp: false,
      envSensor: false,
    },
    moveAndHoldStory: {
      desireGoal: "",
      desireTargetArea: "ROL",
      currentMove: "",
      hurdle: "",
      hurdleLevel: 1,
      roomToHoldNote: "",
    },
    activeFocusAction: null,
    actionLogs: [],
    actionDrivers: {},
    containerMeasures: {},
    ripplePeople: [],
    rippleCount: 1,
    relationshipLens: "romantic",
    customRelationshipLabel: "",
    customRelationshipAreas: ["PSY", "SOC", "ROL"],
    rippleApplied: false,
    rippleSnapshots: [],
    progressNotes: [],
  };
}
