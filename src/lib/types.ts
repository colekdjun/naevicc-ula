export type LifeAreaKey =
  | "BIO"
  | "PSY"
  | "SPI"
  | "INT"
  | "AEX"
  | "SOC"
  | "ROL"
  | "FIN"
  | "ENV";

export type LifeDeckScores = Record<LifeAreaKey, number>;

export type BranchesState = Partial<Record<LifeAreaKey, Partial<Record<number, number>>>>;

export interface HabitItem {
  id: string;
  label: string;
  kind: "ritual" | "escape";
  effects: Partial<Record<LifeAreaKey, number>>;
  area?: LifeAreaKey;
  isCustom?: boolean;
  active: boolean;
}

export interface ActionLogItem {
  id: string;
  actionId: string;
  title: string;
  areaKey: LifeAreaKey;
  completedAtMs: number;
  impactNote: string;
  scope: MoveHoldPerspective;
  delta?: number;
  secondaryDeltas?: Partial<Record<LifeAreaKey, number>>;
}

export interface ActiveFocusAction {
  id: string;
  areaKey: LifeAreaKey;
  title: string;
  tip: string;
  startedAtMs: number;
  scope: MoveHoldPerspective;
}

export interface ExpertSyncState {
  enabled: boolean;
  sleepHours: number | null;
  sleepConsistency: number | null; // 1-9 scale
  heightCm: number | null;
  weightKg: number | null;
  bodyFatPct: number | null;
  calories: number | null;
  proteinIntake: number | null;
  stepsPerDay: number | null;
  workoutMinutes: number | null;
  restingHr: number | null;
  hrvMs: number | null;
  roomKelvin: number | null;
  roomLux: number | null;
  roomAqi: number | null;
  roomTempC: number | null;
  roomDb: number | null;
  manualOverrides: Record<string, boolean>;
}

export interface SmartDevicesState {
  scale: boolean;
  heightMeter: boolean;
  wearable: boolean;
  smartLamp: boolean;
  envSensor: boolean;
}

export interface MoveAndHoldStory {
  desireGoal: string;
  desireTargetArea: LifeAreaKey;
  currentMove: string;
  hurdle: string;
  hurdleLevel: 1 | 2 | 3;
  roomToHoldNote: string;
}

export type RelationshipLens =
  | "romantic"
  | "friends"
  | "work"
  | "family"
  | "mentor"
  | "community"
  | "custom";

export type MoveHoldPerspective = "self" | "partner_b" | "partner_c" | "combined";

export interface RipplePerson {
  id: string;
  name: string;
  avatarUrl: string | null;
  lifeDeck: LifeDeckScores;
  roleTag?: string;
  desireTargetArea?: LifeAreaKey;
  escapeHabits?: string[];
  isSynced?: boolean;
  syncCode?: string;
  syncSource?: "simulation" | "arc_code" | "accepted_request";
  syncStatus?: "pending" | "accepted";
}

export interface RippleSnapshot {
  id: string;
  createdAt: string;
  lens: RelationshipLens;
  participantCount: number;
  synergyScore: number;
  moveDelta: number;
  holdDelta: number;
  summary: string;
}

export interface KeyCardStyle {
  frame: "warm-gold" | "cobalt-clarity" | "emerald-grounded" | "rose-heart" | "plum-meaning";
  aura: string;
}

export interface ShadowPatternDetection {
  id:
    | "selective_empathy"
    | "validation_hunger"
    | "over_giving"
    | "silent_withdrawal"
    | "perfection_paralysis"
    | "over_control"
    | "empathy_fatigue"
    | "scattered_escape";
  title: string;
  subtitle: string;
  intensity: number; // 0-100
  active: boolean;
  triggerReason: string;
  antidote: string;
}

export interface MatchLedgerItem {
  id: string;
  sign: "+" | "-";
  points: number;
  title: string;
  detail: string;
}

export interface ActionTriangulationResult {
  status: "grounded" | "over_calculated" | "stuck" | "balanced";
  label: string;
  gap: number;
  note: string;
}

export interface EnergyStyleDistribution {
  innerPct: number;
  bridgePct: number;
  externalPct: number;
  dominantStyle: "Inner" | "Bridge" | "External";
  energyLabel: string;
  energyNote: string;
}

export type AgeCategory = "kids" | "teen" | "young" | "adult" | "lansia";

export interface PhysicalSensoryNotes {
  motorLimitation: number; // 0-3 scale
  sensoryFatigue: number; // 0-3 scale
  note: string;
}

export interface SyncNotificationItem {
  id: string;
  type: "sync_request" | "sync_accepted" | "sync_rejected" | "activity";
  title: string;
  message: string;
  createdAtMs: number;
  read: boolean;
  fromName?: string;
  fromSyncCode?: string;
  fromAvatarUrl?: string | null;
  fromLifeDeck?: LifeDeckScores;
  status?: "pending" | "accepted" | "rejected";
  rejectReason?: string;
  targetSlotIdx?: number;
  syncedPersonId?: string;
  undone?: boolean;
  actionUndo?: {
    kind: "manual_step";
    areaKey: LifeAreaKey;
    delta: number;
    secondaryDeltas?: Partial<Record<LifeAreaKey, number>>;
    logId?: string;
    progressNoteId?: string;
  };
}

export interface PotentialKeyProfile {
  version: 2;
  syncCode: string;
  hasArcPin?: boolean;
  arcPinHash?: string;
  recoveryEmail?: string;
  recoveryEmailHash?: string;
  recoveryEmailMask?: string;
  name: string;
  ageCategory?: AgeCategory;
  lansiaApproved?: boolean;
  physicalSensoryNotes?: PhysicalSensoryNotes;
  avatarDataUrl: string | null;
  aiCardDataUrl: string | null;
  cardCreated: boolean;
  keyCardStyle: KeyCardStyle;
  baseLifeDeck: LifeDeckScores;
  lifeDeck: LifeDeckScores;
  semuLog?: Partial<Record<LifeAreaKey, number>>;
  branches: BranchesState;
  quickCheckIn: Partial<Record<LifeAreaKey, number>>;
  habits: HabitItem[];
  innerStates: string[];
  expertSync: ExpertSyncState;
  smartDevices: SmartDevicesState;
  moveAndHoldStory: MoveAndHoldStory;
  activeFocusAction?: ActiveFocusAction | null;
  actionLogs?: ActionLogItem[];
  actionDrivers?: Partial<Record<ActionDriverKey, number>>;
  containerMeasures?: Partial<Record<ContainerMeasureKey, number>>;
  ripplePeople: RipplePerson[];
  rippleCount: number;
  relationshipLens: RelationshipLens;
  customRelationshipLabel?: string;
  customRelationshipAreas?: LifeAreaKey[];
  rippleApplied: boolean;
  rippleSnapshots: RippleSnapshot[];
  progressNotes?: ProgressNoteEntry[];
  customArcTags?: string[];
}

export type ProgressPeriod = "daily" | "weekly" | "monthly";
export type DailyNoteCategory = "unexpected" | "progress" | "reflection";
export type ProgressImpactLevel = "boost" | "neutral" | "drain";

export type ArcLogPresetTag =
  | "#InterupsiMendadak"
  | "#KurasRuang"
  | "#JagaBatas"
  | "#AmanTerkendali"
  | "#PahamiKapasitas"
  | "#JagaKetenangan"
  | "#TahuPorsi"
  | "#TahanRiak";

export type ArcLogQuickTag = ArcLogPresetTag | (string & {});

export type ArcParticleType = "spark" | "ripple" | "dust";

export type HoldZoneStatus = "lapang" | "waspada" | "kritis";

export interface AxisDeltaBreakdownItem {
  areaKey: LifeAreaKey;
  delta: number;
  kind: "primer" | "sinergi_alami" | "sinergi_ekstra" | "tradeoff";
  label: string;
  reason: string;
}

export interface ProgressNoteEntry {
  id: string;
  period: ProgressPeriod;
  periodKey: string; // YYYY-MM-DD (daily), YYYY-Www (weekly), YYYY-MM (monthly)
  dateIso: string; // YYYY-MM-DD
  category: DailyNoteCategory;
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
  pinned?: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export type ActionDriverKey =
  | "DES"
  | "FOC"
  | "PLN"
  | "REF"
  | "DEC"
  | "ADP"
  | "TIM"
  | "ACT"
  | "OBS";

export type ContainerMeasureKey =
  | "CAP"
  | "EXP"
  | "VAL"
  | "BND"
  | "PWR"
  | "BAL"
  | "HAB"
  | "RSK"
  | "OUT";

export type OnboardingStage = "greeting" | "intro" | "name" | "baseScores" | "app";
export type AppStep = 1 | 2 | 3 | 4 | 5;
