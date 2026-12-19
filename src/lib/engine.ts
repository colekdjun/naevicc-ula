import {
  COMPANION_PRESETS,
  DEFAULT_LIFE_DECK,
  INNER_STATES,
  LIFE_AREAS,
  LIFE_AREA_ORDER,
  NAVAX_PAIR_ARCHETYPES,
  NAVAX_SPECIAL_ARCHETYPES,
  RELATIONSHIP_LENSES,
  getConflictingInnerStates,
} from "./lifeAreas";
import { computeRecentNotesVecHoldImpact } from "./progressNotes";
import type {
  ActionDriverKey,
  ActionTriangulationResult,
  BranchesState,
  ContainerMeasureKey,
  EnergyStyleDistribution,
  ExpertSyncState,
  KeyCardStyle,
  LifeAreaKey,
  LifeDeckScores,
  MatchLedgerItem,
  MoveAndHoldStory,
  MoveHoldPerspective,
  PotentialKeyProfile,
  RelationshipLens,
  RipplePerson,
  ShadowPatternDetection,
} from "./types";

export function clampScore(value: number, min = -9, max = 9): number {
  if (!Number.isFinite(value)) return min;
  return Math.round(Math.min(max, Math.max(min, value)) * 10) / 10;
}

export function computeProteinTarget(weightKg: number): number {
  const safeWeight = Math.min(200, Math.max(30, weightKg || 65));
  return Math.round(safeWeight * 1.6);
}

/**
 * Normalizes real-world quantitative metrics from Expert & Smart Sync into 0–9 branch scores.
 * Fields left null (-) are ignored; only entered fields contribute to branch scores.
 */
export function normalizeExpertBranches(
  expert: ExpertSyncState
): Partial<Record<LifeAreaKey, Partial<Record<number, number>>>> {
  if (!expert.enabled) return {};

  const bioBranches: Partial<Record<number, number>> = {};
  const envBranches: Partial<Record<number, number>> = {};

  // Group 1a: Tidur (BIO[0])
  const sleepParts: Array<{ score: number; weight: number }> = [];
  if (typeof expert.sleepHours === "number" && Number.isFinite(expert.sleepHours)) {
    const sh = expert.sleepHours;
    const sleepHourScore =
      sh >= 7.5 && sh <= 8.5
        ? 8.5
        : sh >= 7
          ? 7.2
          : sh >= 6
            ? 5.2
            : sh >= 5
              ? 3.4
              : 2.0;
    sleepParts.push({ score: sleepHourScore, weight: 0.65 });
  }
  if (typeof expert.sleepConsistency === "number" && Number.isFinite(expert.sleepConsistency)) {
    sleepParts.push({ score: clampScore(expert.sleepConsistency, 1, 9), weight: 0.35 });
  }
  if (sleepParts.length > 0) {
    const wSum = sleepParts.reduce((s, p) => s + p.weight, 0);
    bioBranches[0] = clampScore(
      sleepParts.reduce((s, p) => s + p.score * p.weight, 0) / wSum,
      0,
      9
    );
  }

  // Group 1b: Vitalitas (BIO[2])
  const vitalityParts: Array<{ score: number; weight: number }> = [];
  if (typeof expert.stepsPerDay === "number" && Number.isFinite(expert.stepsPerDay)) {
    vitalityParts.push({
      score: clampScore(2 + (Math.min(11000, Math.max(0, expert.stepsPerDay)) / 10000) * 6.5, 0, 9),
      weight: 0.3,
    });
  }
  if (typeof expert.workoutMinutes === "number" && Number.isFinite(expert.workoutMinutes)) {
    vitalityParts.push({
      score: clampScore(2.5 + (Math.min(60, Math.max(0, expert.workoutMinutes)) / 45) * 6.0, 0, 9),
      weight: 0.25,
    });
  }
  if (typeof expert.restingHr === "number" && Number.isFinite(expert.restingHr)) {
    const rhr = expert.restingHr;
    const rhrScore = rhr <= 60 ? 8.5 : rhr <= 70 ? 7.0 : rhr <= 80 ? 5.2 : 3.5;
    vitalityParts.push({ score: rhrScore, weight: 0.2 });
  }
  if (typeof expert.hrvMs === "number" && Number.isFinite(expert.hrvMs)) {
    const hrv = expert.hrvMs;
    const hrvScore = hrv >= 65 ? 8.6 : hrv >= 45 ? 7.0 : hrv >= 30 ? 5.2 : 3.4;
    vitalityParts.push({ score: hrvScore, weight: 0.25 });
  }
  if (vitalityParts.length > 0) {
    const wSum = vitalityParts.reduce((s, p) => s + p.weight, 0);
    bioBranches[2] = clampScore(
      vitalityParts.reduce((s, p) => s + p.score * p.weight, 0) / wSum,
      0,
      9
    );
  }

  // Group 2: Tubuh & Nutrisi (BIO[1])
  const nutritionParts: Array<{ score: number; weight: number }> = [];
  if (typeof expert.proteinIntake === "number" && Number.isFinite(expert.proteinIntake)) {
    const targetProtein = computeProteinTarget(
      typeof expert.weightKg === "number" && Number.isFinite(expert.weightKg) ? expert.weightKg : 65
    );
    const proteinRatio = Math.min(1.15, Math.max(0.2, expert.proteinIntake / Math.max(1, targetProtein)));
    const proteinScore = proteinRatio >= 0.9 ? 8.2 : 2 + (proteinRatio / 0.9) * 6.0;
    nutritionParts.push({ score: proteinScore, weight: 0.45 });
  }
  if (
    typeof expert.heightCm === "number" &&
    Number.isFinite(expert.heightCm) &&
    typeof expert.weightKg === "number" &&
    Number.isFinite(expert.weightKg)
  ) {
    const heightM = Math.max(1.2, expert.heightCm / 100);
    const bmi = expert.weightKg / (heightM * heightM);
    const bmiScore = bmi >= 18.5 && bmi <= 24.5 ? 8.2 : bmi >= 17 && bmi <= 27.5 ? 6.2 : 4.2;
    nutritionParts.push({ score: bmiScore, weight: 0.3 });
  }
  if (typeof expert.calories === "number" && Number.isFinite(expert.calories)) {
    const calDiff = Math.abs(expert.calories - 2100);
    const calScore = calDiff <= 300 ? 8.0 : calDiff <= 600 ? 6.2 : 4.2;
    nutritionParts.push({ score: calScore, weight: 0.25 });
  }
  if (nutritionParts.length > 0) {
    const wSum = nutritionParts.reduce((s, p) => s + p.weight, 0);
    bioBranches[1] = clampScore(
      nutritionParts.reduce((s, p) => s + p.score * p.weight, 0) / wSum,
      0,
      9
    );
  }

  // Group 3: Ruang & Lingkungan (ENV[0..2])
  const lightingParts: number[] = [];
  if (typeof expert.roomKelvin === "number" && Number.isFinite(expert.roomKelvin)) {
    lightingParts.push(expert.roomKelvin >= 2700 && expert.roomKelvin <= 4800 ? 8.0 : 5.5);
  }
  if (typeof expert.roomLux === "number" && Number.isFinite(expert.roomLux)) {
    lightingParts.push(expert.roomLux >= 250 && expert.roomLux <= 650 ? 8.2 : expert.roomLux >= 120 ? 6.2 : 4.0);
  }
  if (lightingParts.length > 0) {
    envBranches[0] = clampScore(
      lightingParts.reduce((a, b) => a + b, 0) / lightingParts.length,
      0,
      9
    );
  }

  const airParts: Array<{ score: number; weight: number }> = [];
  if (typeof expert.roomAqi === "number" && Number.isFinite(expert.roomAqi)) {
    const aqi = expert.roomAqi;
    const aqiScore = aqi <= 35 ? 8.6 : aqi <= 60 ? 6.8 : aqi <= 100 ? 4.8 : 2.5;
    airParts.push({ score: aqiScore, weight: 0.6 });
  }
  if (typeof expert.roomTempC === "number" && Number.isFinite(expert.roomTempC)) {
    const tempDiff = Math.abs(expert.roomTempC - 23.5);
    const tempScore = tempDiff <= 1.5 ? 8.4 : tempDiff <= 3.5 ? 6.4 : 4.0;
    airParts.push({ score: tempScore, weight: 0.4 });
  }
  if (airParts.length > 0) {
    const wSum = airParts.reduce((s, p) => s + p.weight, 0);
    envBranches[1] = clampScore(
      airParts.reduce((s, p) => s + p.score * p.weight, 0) / wSum,
      0,
      9
    );
  }

  if (typeof expert.roomDb === "number" && Number.isFinite(expert.roomDb)) {
    const db = expert.roomDb;
    envBranches[2] =
      db <= 40 ? 8.6 : db <= 50 ? 7.2 : db <= 62 ? 5.0 : 2.8;
  }

  const out: Partial<Record<LifeAreaKey, Partial<Record<number, number>>>> = {};
  if (Object.keys(bioBranches).length > 0) out.BIO = bioBranches;
  if (Object.keys(envBranches).length > 0) out.ENV = envBranches;
  return out;
}

export function getEffectiveBranches(profile: PotentialKeyProfile): BranchesState {
  const expertDerived = normalizeExpertBranches(profile.expertSync);
  const merged: BranchesState = {};

  for (const area of LIFE_AREA_ORDER) {
    const userBranches = profile.branches[area] ?? {};
    const autoBranches = expertDerived[area] ?? {};
    const combined: Partial<Record<number, number>> = { ...userBranches };

    for (const [idxStr, val] of Object.entries(autoBranches)) {
      const idx = Number(idxStr);
      const overrideKey = `${area}:${idx}`;
      if (!profile.expertSync.manualOverrides[overrideKey] && typeof val === "number") {
        combined[idx] = val;
      }
    }

    if (Object.keys(combined).length > 0) {
      merged[area] = combined;
    }
  }

  return merged;
}

/**
 * Weighted branch formula:
 * D_k = (1 - n/9) * baseScore_k + (n/9) * (1/n * sum(branch_{k,i}))
 */
export function computeAreaScore(
  baseScore: number,
  areaBranches: Partial<Record<number, number>> | undefined,
  habitDelta: number,
  quickCheckInScore?: number
): number {
  const calibratedBase =
    typeof quickCheckInScore === "number"
      ? clampScore(baseScore * 0.4 + quickCheckInScore * 0.6)
      : clampScore(baseScore);

  const branchValues = Object.values(areaBranches ?? {}).filter(
    (v): v is number => typeof v === "number" && !Number.isNaN(v)
  );
  const n = Math.min(9, branchValues.length);

  let weighted = calibratedBase;
  if (n > 0) {
    const branchAvg = branchValues.slice(0, 9).reduce((acc, v) => acc + v, 0) / n;
    const weight = n / 9;
    weighted = (1 - weight) * calibratedBase + weight * branchAvg;
  }

  return clampScore(weighted + habitDelta);
}

export function computeAreaActionDelta(
  profile: PotentialKeyProfile,
  areaKey: LifeAreaKey
): { actionDelta: number; actionCount: number } {
  const logs = profile.actionLogs ?? [];
  let actionCount = 0;
  let raw = 0;
  for (const item of logs) {
    let matched = false;
    if (item.areaKey === areaKey) {
      matched = true;
      if (typeof item.delta === "number" && Number.isFinite(item.delta)) {
        raw += item.delta;
      } else {
        const m = item.impactNote.match(/([+-]?[0-9]+(?:\.[0-9]+)?)/);
        raw += m ? Number(m[1]) : 0.3;
      }
    }
    if (item.secondaryDeltas && typeof item.secondaryDeltas[areaKey] === "number") {
      matched = true;
      raw += item.secondaryDeltas[areaKey]!;
    }
    if (matched) actionCount += 1;
  }
  return {
    actionDelta: Math.round(raw * 10) / 10,
    actionCount,
  };
}

/**
 * DARK.md Audit #1 Dominant Cap:
 * If Expert Sync is active for Body/Energy metrics, escape habits do not double-penalize BIO physically.
 */
export function computeInnerStatesSemu(innerStates: string[]): {
  semuDelta: Partial<Record<LifeAreaKey, number>>;
  holdModifierTotal: number;
} {
  const semuDelta: Partial<Record<LifeAreaKey, number>> = {};
  let holdModifierTotal = 0;
  const active = (innerStates ?? []).slice(0, 3);
  for (const s of active) {
    const lower = s.toLowerCase();
    if (lower === "lck" || lower === "grounded") {
      semuDelta.ROL = (semuDelta.ROL ?? 0) + 0.5;
      semuDelta.FIN = (semuDelta.FIN ?? 0) + 0.4;
      holdModifierTotal += 0.03;
    } else if (lower === "mir" || lower === "curious") {
      semuDelta.INT = (semuDelta.INT ?? 0) + 0.6;
      semuDelta.AEX = (semuDelta.AEX ?? 0) + 0.5;
      holdModifierTotal += 0.04;
    } else if (lower === "crs" || lower === "determined") {
      semuDelta.ENV = (semuDelta.ENV ?? 0) - 0.6;
      semuDelta.BIO = (semuDelta.BIO ?? 0) - 0.5;
      holdModifierTotal -= 0.06;
    } else if (lower === "ill" || lower === "illusion") {
      semuDelta.SOC = (semuDelta.SOC ?? 0) - 0.5;
      semuDelta.PSY = (semuDelta.PSY ?? 0) - 0.5;
      holdModifierTotal -= 0.04;
    } else if (lower === "bld" || lower === "blindspot") {
      semuDelta.INT = (semuDelta.INT ?? 0) - 0.5;
      semuDelta.SPI = (semuDelta.SPI ?? 0) - 0.4;
      holdModifierTotal -= 0.03;
    } else if (lower === "wnd" || lower === "residue") {
      semuDelta.PSY = (semuDelta.PSY ?? 0) - 0.6;
      semuDelta.SOC = (semuDelta.SOC ?? 0) - 0.4;
      holdModifierTotal -= 0.04;
    } else if (lower === "stg" || lower === "stretched") {
      semuDelta.ROL = (semuDelta.ROL ?? 0) - 0.7;
      semuDelta.BIO = (semuDelta.BIO ?? 0) - 0.6;
      holdModifierTotal -= 0.05;
    } else if (lower === "cnf" || lower === "scattered") {
      semuDelta.PSY = (semuDelta.PSY ?? 0) - 0.6;
      semuDelta.SPI = (semuDelta.SPI ?? 0) - 0.5;
      holdModifierTotal -= 0.03;
    } else if (lower === "flx" || lower === "grateful") {
      semuDelta.BIO = (semuDelta.BIO ?? 0) - 0.4;
      semuDelta.ENV = (semuDelta.ENV ?? 0) - 0.4;
      holdModifierTotal -= 0.02;
    }
  }
  return { semuDelta, holdModifierTotal };
}

export function recalculateProfile(profile: PotentialKeyProfile): PotentialKeyProfile {
  const effectiveBranches = getEffectiveBranches(profile);
  const nextLifeDeck = { ...profile.baseLifeDeck };

  const habitDeltas: Record<LifeAreaKey, number> = {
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

  for (const habit of profile.habits) {
    if (!habit.active) continue;
    const effectEntries = Object.entries(habit.effects ?? {});
    if (effectEntries.length === 0 && habit.area) {
      const fallbackDelta = habit.kind === "ritual" ? 0.35 : -0.35;
      if (!(profile.expertSync.enabled && habit.area === "BIO" && habit.kind === "escape")) {
        habitDeltas[habit.area] += fallbackDelta;
      }
      continue;
    }
    for (const [k, delta] of effectEntries) {
      const areaKey = k as LifeAreaKey;
      if (typeof delta === "number") {
        // Dominant Cap: objective Expert Sync owns BIO sleep/body metrics when enabled
        if (profile.expertSync.enabled && areaKey === "BIO" && habit.kind === "escape" && delta < 0) {
          continue;
        }
        habitDeltas[areaKey] += delta;
      }
    }
  }

  const motorLimitation = Math.min(6, Math.max(0, profile.physicalSensoryNotes?.motorLimitation ?? 0));
  const sensoryFatigue = Math.min(6, Math.max(0, profile.physicalSensoryNotes?.sensoryFatigue ?? 0));

  for (const area of LIFE_AREA_ORDER) {
    let adjustedDelta = habitDeltas[area];
    if (area === "BIO" && motorLimitation > 0) {
      adjustedDelta -= motorLimitation * 0.45;
    }
    if (area === "AEX" && sensoryFatigue > 0) {
      adjustedDelta -= sensoryFatigue * 0.45;
    }
    if (area === "ENV" && sensoryFatigue > 0) {
      adjustedDelta -= sensoryFatigue * 0.2;
    }
    const { actionDelta } = computeAreaActionDelta(profile, area);
    const baseWithActions = clampScore(profile.baseLifeDeck[area] ?? 0);
    const initialBaseline = clampScore(baseWithActions - actionDelta);

    nextLifeDeck[area] = computeAreaScore(
      initialBaseline,
      effectiveBranches[area],
      adjustedDelta + actionDelta,
      profile.quickCheckIn[area]
    );
  }

  const { semuDelta: innerSemuMap } = computeInnerStatesSemu(profile.innerStates ?? []);
  const finalEffectiveDeck = { ...nextLifeDeck };
  for (const area of LIFE_AREA_ORDER) {
    const baseVal = nextLifeDeck[area] ?? 0;
    const semuLogVal = profile.semuLog?.[area] ?? 0;
    const innerVal = innerSemuMap[area] ?? 0;
    finalEffectiveDeck[area] = clampScore(baseVal + semuLogVal + innerVal, -9, 9);
  }

  const keyCardStyle = deriveKeyCardStyle(finalEffectiveDeck);

  return {
    ...profile,
    lifeDeck: finalEffectiveDeck,
    keyCardStyle,
  };
}

export interface AxisSemuBreakdown {
  baseScore: number;
  semuLogDelta: number;
  innerStatesSemuDelta: number;
  totalSemuDelta: number;
  effectiveScore: number;
}

export function getAxisSemuBreakdown(
  profile: PotentialKeyProfile,
  areaKey: LifeAreaKey
): AxisSemuBreakdown {
  const effectiveScore = clampScore(profile.lifeDeck[areaKey] ?? 6, -9, 9);
  const semuLogDelta = Math.round((profile.semuLog?.[areaKey] ?? 0) * 10) / 10;
  const { semuDelta } = computeInnerStatesSemu(profile.innerStates ?? []);
  const innerStatesSemuDelta = Math.round((semuDelta[areaKey] ?? 0) * 10) / 10;
  const totalSemuDelta = Math.round((semuLogDelta + innerStatesSemuDelta) * 10) / 10;
  const baseScore = clampScore(effectiveScore - totalSemuDelta, -9, 9);
  return {
    baseScore,
    semuLogDelta,
    innerStatesSemuDelta,
    totalSemuDelta,
    effectiveScore,
  };
}

export interface AreaSummaryBreakdown {
  finalScore: number;
  initialBaseline: number;
  concludedBaseline: number;
  netChangeDelta: number;
  baseWithActions: number;
  checkInScore: number | null;
  checkInApplied: boolean;
  branchesFilled: number;
  branchesAvg: number | null;
  branchesWeightPct: number;
  habitDelta: number;
  sensoryMotorDelta: number;
  illusionMaskDelta: number;
  semuDelta: number;
  actionDelta: number;
  actionCount: number;
}

/**
 * Computes transparent summary breakdown of how a single Navax area score is formed:
 * Concluded baseline (Initial + Indikator Aspek + Quick Check-In) shifted by Active Habits, Completed Actions, and Semu Modifiers.
 */
export function computeAreaSummaryBreakdown(
  profile: PotentialKeyProfile,
  areaKey: LifeAreaKey
): AreaSummaryBreakdown {
  const effectiveBranches = getEffectiveBranches(profile)[areaKey];
  const branchValues = Object.values(effectiveBranches ?? {}).filter(
    (v): v is number => typeof v === "number" && !Number.isNaN(v)
  );
  const branchesFilled = Math.min(9, branchValues.length);
  const branchesAvg =
    branchesFilled > 0
      ? Math.round(
          (branchValues.slice(0, 9).reduce((acc, v) => acc + v, 0) / branchesFilled) * 10
        ) / 10
      : null;
  const branchesWeightPct = Math.round((branchesFilled / 9) * 100);

  let habitDelta = 0;
  for (const habit of profile.habits) {
    if (!habit.active) continue;
    const effectEntries = Object.entries(habit.effects ?? {});
    if (effectEntries.length === 0 && habit.area === areaKey) {
      if (!(profile.expertSync.enabled && areaKey === "BIO" && habit.kind === "escape")) {
        habitDelta += habit.kind === "ritual" ? 0.35 : -0.35;
      }
      continue;
    }
    const val = habit.effects?.[areaKey];
    if (typeof val === "number") {
      if (profile.expertSync.enabled && areaKey === "BIO" && habit.kind === "escape" && val < 0) {
        continue;
      }
      habitDelta += val;
    }
  }

  const motorLimitation = Math.min(
    6,
    Math.max(0, profile.physicalSensoryNotes?.motorLimitation ?? 0)
  );
  const sensoryFatigue = Math.min(
    6,
    Math.max(0, profile.physicalSensoryNotes?.sensoryFatigue ?? 0)
  );
  let sensoryMotorDelta = 0;
  if (areaKey === "BIO" && motorLimitation > 0) sensoryMotorDelta -= motorLimitation * 0.45;
  if (areaKey === "AEX" && sensoryFatigue > 0) sensoryMotorDelta -= sensoryFatigue * 0.45;
  if (areaKey === "ENV" && sensoryFatigue > 0) sensoryMotorDelta -= sensoryFatigue * 0.2;

  const { actionDelta, actionCount } = computeAreaActionDelta(profile, areaKey);

  const baseWithActions = clampScore(profile.baseLifeDeck[areaKey] ?? 0);
  const initialBaseline = clampScore(baseWithActions - actionDelta);
  const quickCheckInVal = profile.quickCheckIn[areaKey];
  const checkInApplied = typeof quickCheckInVal === "number" && !Number.isNaN(quickCheckInVal);

  const concludedBaseline = computeAreaScore(
    initialBaseline,
    effectiveBranches,
    0,
    checkInApplied ? quickCheckInVal : undefined
  );

  const baseScoreBeforeSemu = computeAreaScore(
    initialBaseline,
    effectiveBranches,
    habitDelta + sensoryMotorDelta + actionDelta,
    checkInApplied ? quickCheckInVal : undefined
  );

  const { semuDelta: innerSemuMap } = computeInnerStatesSemu(profile.innerStates ?? []);
  const semuLogVal = profile.semuLog?.[areaKey] ?? 0;
  const innerSemuVal = innerSemuMap[areaKey] ?? 0;
  const semuDelta = Math.round((semuLogVal + innerSemuVal) * 10) / 10;

  const finalScore = clampScore(baseScoreBeforeSemu + semuDelta, -9, 9);
  const netChangeDelta = Math.round((finalScore - concludedBaseline) * 10) / 10;

  return {
    finalScore,
    initialBaseline,
    concludedBaseline,
    netChangeDelta,
    baseWithActions,
    checkInScore: checkInApplied ? clampScore(quickCheckInVal!) : null,
    checkInApplied,
    branchesFilled,
    branchesAvg,
    branchesWeightPct,
    habitDelta: Math.round(habitDelta * 100) / 100,
    sensoryMotorDelta: Math.round(sensoryMotorDelta * 100) / 100,
    illusionMaskDelta: innerSemuVal,
    semuDelta,
    actionDelta,
    actionCount,
  };
}

/**
 * Dynamic action point update (+0.0 to +0.5) based on Inner States (Luck/Miracle/Residu),
 * Room to Hold capacity, hurdle level, and current area score headroom.
 */
export function computeDynamicActionDelta(
  profile: PotentialKeyProfile,
  areaKey: LifeAreaKey
): number {
  const currentScore = clampScore(profile.lifeDeck[areaKey] ?? 6);
  const headroom = Math.round((9 - currentScore) * 10) / 10;
  if (headroom <= 0) return 0;

  let raw = 0.25;
  const states = profile.innerStates ?? [];
  if (states.includes("grounded")) raw += 0.1; // Luck
  if (states.includes("curious")) raw += 0.15; // Miracle
  if (states.includes("residue") || states.includes("stretched")) raw -= 0.1;
  if (states.includes("determined") || states.includes("scattered") || states.includes("blindspot")) raw -= 0.05;

  const mh = computeMoveAndHold(profile);
  if (mh.effectiveHold >= 6.5) raw += 0.05;
  if (mh.burnoutWarning || (profile.moveAndHoldStory?.hurdleLevel ?? 1) === 3) {
    raw -= 0.1;
  }

  if (currentScore <= 5.2) raw += 0.05;

  const rounded = Math.round(Math.min(0.5, Math.max(0.1, raw)) * 10) / 10;
  return Math.min(headroom, rounded);
}

export interface SecondaryImpactDetail {
  areaKey: LifeAreaKey;
  delta: number;
  type: "synergy" | "tradeoff";
  label: string;
  reason: string;
}

export interface AreaCrossImpactAffinity {
  primary: LifeAreaKey;
  naturalSynergy: LifeAreaKey;
  synergyReason: string;
  extendedSynergy?: LifeAreaKey;
  extendedReason?: string;
  tradeoffTarget?: LifeAreaKey;
  tradeoffConditionReason?: string;
}

export const ACTION_CROSS_IMPACT_RULES: Record<LifeAreaKey, AreaCrossImpactAffinity> = {
  BIO: {
    primary: "BIO",
    naturalSynergy: "PSY",
    synergyReason: "Ritme tubuh bugar meredakan ketegangan pikiran & menyegarkan mood",
    extendedSynergy: "ENV",
    extendedReason: "Kondisi tubuh prima mendorong penataan ruang & gerak",
    tradeoffTarget: "AEX",
    tradeoffConditionReason: "Kelelahan fisik berat menumpulkan kepekaan rasa",
  },
  PSY: {
    primary: "PSY",
    naturalSynergy: "SPI",
    synergyReason: "Pikiran hening memperdalam penghayatan nilai & makna hidup",
    extendedSynergy: "SOC",
    extendedReason: "Hati yang lapang memancarkan kehangatan saat berkomunikasi",
    tradeoffTarget: "BIO",
    tradeoffConditionReason: "Tekanan mental yang dipaksakan memicu ketegangan fisik",
  },
  SPI: {
    primary: "SPI",
    naturalSynergy: "PSY",
    synergyReason: "Keteguhan prinsip memberi ketenangan batin yang stabil",
    extendedSynergy: "ROL",
    extendedReason: "Arah hidup bermakna mengokohkan dedikasi pada peran",
    tradeoffTarget: "AEX",
    tradeoffConditionReason: "Fokus nilai terlalu kaku dapat membatasi kelenturan ekspresi",
  },
  INT: {
    primary: "INT",
    naturalSynergy: "ROL",
    synergyReason: "Ketajaman analisis mempercepat efektivitas & strategi kerja",
    extendedSynergy: "AEX",
    extendedReason: "Wawasan baru memperkaya perspektif & kreativitas",
    tradeoffTarget: "BIO",
    tradeoffConditionReason: "Overthinking / screen time analisis lama menyedot energi tubuh & mata",
  },
  AEX: {
    primary: "AEX",
    naturalSynergy: "PSY",
    synergyReason: "Katarsis ekspresi seni & rasa melegakan ruang emosional",
    extendedSynergy: "SOC",
    extendedReason: "Karya & ekspresi otentik memikat serta mempererat relasi",
    tradeoffTarget: "FIN",
    tradeoffConditionReason: "Pelarian impulsif demi kepuasan rasa berisiko menekan keuangan",
  },
  SOC: {
    primary: "SOC",
    naturalSynergy: "PSY",
    synergyReason: "Kebersamaan yang sehat menghangatkan hati dan mengusir sepi",
    extendedSynergy: "ROL",
    extendedReason: "Jejaring kolaboratif memperkuat dukungan eksekusi peran",
    tradeoffTarget: "PSY",
    tradeoffConditionReason: "Lelah menampung ekspektasi sosial saat daya tampung tipis (empathy fatigue)",
  },
  ROL: {
    primary: "ROL",
    naturalSynergy: "FIN",
    synergyReason: "Eksekusi peran profesional membuka jalan bagi hasil & aset nyata",
    extendedSynergy: "INT",
    extendedReason: "Tantangan kerja nyata mengasah wawasan praktis",
    tradeoffTarget: "BIO",
    tradeoffConditionReason: "Kerja intensif tanpa jeda menyedot stamina fisik & ruang istirahat",
  },
  FIN: {
    primary: "FIN",
    naturalSynergy: "ENV",
    synergyReason: "Kemandirian finansial mempermudah pengorganisasian tempat tinggal",
    extendedSynergy: "ROL",
    extendedReason: "Cadangan materi memperkokoh ketenangan dalam memegang peran",
    tradeoffTarget: "PSY",
    tradeoffConditionReason: "Kecemasan target keuangan menyita ketenangan pikiran",
  },
  ENV: {
    primary: "ENV",
    naturalSynergy: "BIO",
    synergyReason: "Ruang yang rapi, bersih, & tenang memulihkan kebugaran tubuh",
    extendedSynergy: "PSY",
    extendedReason: "Lingkungan tertata melegakan ruang berpikir dari kekacauan visual",
    tradeoffTarget: "ROL",
    tradeoffConditionReason: "Terlalu larut dalam detail penataan ruang dapat menunda aksi kerja",
  },
};

/**
 * Computes enriched secondary cross-aspect impacts when an action is completed:
 * - Natural Synergy (+) to related areas (boosted if Hold is spacious or Luck/Miracle active)
 * - Authentic Trade-Off (-) when acting while Ruang Tampung is strained or under Burnout warning.
 */
export function computeSecondaryActionImpacts(
  profile: PotentialKeyProfile,
  primaryArea: LifeAreaKey,
  primaryDelta: number
): SecondaryImpactDetail[] {
  if (primaryDelta <= 0) return [];

  const rule = ACTION_CROSS_IMPACT_RULES[primaryArea];
  if (!rule) return [];

  const mh = computeMoveAndHold(profile);
  const states = profile.innerStates ?? [];
  const hasLuckOrMiracle = states.includes("grounded") || states.includes("curious");
  const isHoldSpacious = mh.effectiveHold >= 6.4;
  const isHoldConstrained =
    mh.effectiveHold < 4.8 || mh.burnoutWarning || (profile.moveAndHoldStory?.hurdleLevel ?? 1) === 3;

  const results: SecondaryImpactDetail[] = [];

  // 1. Natural Synergy Lift (+)
  const synScore = clampScore(profile.lifeDeck[rule.naturalSynergy] ?? 6);
  const synHeadroom = Math.round((9 - synScore) * 10) / 10;
  if (synHeadroom > 0) {
    const synBonus = hasLuckOrMiracle || isHoldSpacious ? 0.2 : 0.1;
    const finalSyn = Math.min(synHeadroom, synBonus);
    if (finalSyn >= 0.05) {
      results.push({
        areaKey: rule.naturalSynergy,
        delta: Math.round(finalSyn * 10) / 10,
        type: "synergy",
        label: `+${finalSyn.toFixed(1)} ${LIFE_AREAS[rule.naturalSynergy].title}`,
        reason: rule.synergyReason,
      });
    }
  }

  // 2. Extended Synergy (+) if Room to Hold is spacious
  if (isHoldSpacious && rule.extendedSynergy && rule.extendedSynergy !== rule.naturalSynergy) {
    const extScore = clampScore(profile.lifeDeck[rule.extendedSynergy] ?? 6);
    const extHeadroom = Math.round((9 - extScore) * 10) / 10;
    if (extHeadroom > 0) {
      const extFinal = Math.min(extHeadroom, 0.1);
      if (extFinal >= 0.05) {
        results.push({
          areaKey: rule.extendedSynergy,
          delta: Math.round(extFinal * 10) / 10,
          type: "synergy",
          label: `+${extFinal.toFixed(1)} ${LIFE_AREAS[rule.extendedSynergy].title}`,
          reason: rule.extendedReason || "Daya tampung lapang memperluas dampak positif aksi",
        });
      }
    }
  }

  // 3. Trade-Off Drain (-) when action is pushed while under constraint or burnout
  if (isHoldConstrained && rule.tradeoffTarget) {
    const drainTarget = rule.tradeoffTarget;
    // Do not double-penalize if drainTarget is the same as naturalSynergy (favor net balance)
    if (drainTarget !== rule.naturalSynergy || results.length === 0) {
      const targetScore = clampScore(profile.lifeDeck[drainTarget] ?? 6);
      if (targetScore > -8.9) {
        const drainAmount = -0.1;
        results.push({
          areaKey: drainTarget,
          delta: drainAmount,
          type: "tradeoff",
          label: `${drainAmount.toFixed(1)} ${LIFE_AREAS[drainTarget].title}`,
          reason:
            rule.tradeoffConditionReason ||
            "Ruang tampung tipis memicu kelelahan pada aspek penopang",
        });
      }
    }
  }

  return results;
}

/**
 * Compact delta dictionary for baseLifeDeck and actionUndo updates.
 */
export function computeSecondaryActionDeltas(
  profile: PotentialKeyProfile,
  primaryArea: LifeAreaKey,
  primaryDelta: number
): Partial<Record<LifeAreaKey, number>> {
  const impacts = computeSecondaryActionImpacts(profile, primaryArea, primaryDelta);
  const out: Partial<Record<LifeAreaKey, number>> = {};
  for (const item of impacts) {
    out[item.areaKey] = item.delta;
  }
  return out;
}

export function computeAverageScore(scores: LifeDeckScores): number {
  const total = LIFE_AREA_ORDER.reduce((sum, key) => sum + (scores[key] ?? 6), 0);
  return Math.round((total / LIFE_AREA_ORDER.length) * 10) / 10;
}

export function getSortedAreas(scores: LifeDeckScores): Array<{ key: LifeAreaKey; score: number }> {
  return [...LIFE_AREA_ORDER]
    .map((key) => ({ key, score: scores[key] ?? 6 }))
    .sort((a, b) => b.score - a.score);
}

export function deriveKeyCardStyle(scores: LifeDeckScores): KeyCardStyle {
  const sorted = getSortedAreas(scores);
  const topKey = sorted[0]?.key ?? "BIO";
  const meta = LIFE_AREAS[topKey];
  return {
    frame: meta.frameStyle,
    aura: meta.auraName,
  };
}

/**
 * Blueprint §4.2: Energy Style Distribution [I] : [B] : [E]
 */
export function computeEnergyStyle(scores: LifeDeckScores): EnergyStyleDistribution {
  const innerAvg = (scores.BIO + scores.PSY + scores.SPI + scores.INT) / 4;
  const bridge = scores.AEX;
  const externalAvg = (scores.SOC + scores.ROL + scores.FIN + scores.ENV) / 4;

  const hasNegativeBucket = innerAvg < 0 || bridge < 0 || externalAvg < 0;
  if (!hasNegativeBucket && innerAvg + bridge + externalAvg <= 0.01) {
    return {
      innerPct: 33,
      bridgePct: 33,
      externalPct: 33,
      dominantStyle: "Inner",
      energyLabel: "Titik Nol / Reset",
      energyNote: "Semua area berada di 0 · siap diisi ulang dari satu langkah kecil.",
    };
  }

  const wInner = hasNegativeBucket ? Math.max(0, innerAvg + 9) : innerAvg;
  const wBridge = hasNegativeBucket ? Math.max(0, bridge + 9) : bridge;
  const wExternal = hasNegativeBucket ? Math.max(0, externalAvg + 9) : externalAvg;
  const rawTotal = wInner + wBridge + wExternal;

  if (rawTotal <= 0.01) {
    return {
      innerPct: 33,
      bridgePct: 33,
      externalPct: 33,
      dominantStyle: "Inner",
      energyLabel: "Butuh Ruang Pulih",
      energyNote: "Seluruh aspek berada di titik minus maksimal (-9) · prioritaskan pemulihan dasar.",
    };
  }

  const isBalanced =
    Math.abs(wInner - wBridge) < 0.08 &&
    Math.abs(wBridge - wExternal) < 0.08 &&
    Math.abs(wInner - wExternal) < 0.08;

  const innerPct = isBalanced ? 33 : Math.round((wInner / rawTotal) * 100);
  const bridgePct = isBalanced ? 33 : Math.round((wBridge / rawTotal) * 100);
  const externalPct = isBalanced ? 33 : Math.max(0, 100 - innerPct - bridgePct);

  const dominantStyle =
    innerPct >= bridgePct && innerPct >= externalPct
      ? "Inner"
      : externalPct >= bridgePct
        ? "External"
        : "Bridge";

  const maxPct = Math.max(innerPct, bridgePct, externalPct);
  const minPct = Math.min(innerPct, bridgePct, externalPct);
  let energyLabel = "Penyeimbang Utuh";
  let energyNote = "Akumulasi Dalam, Ekspresi, dan Luar bergerak cukup merata.";

  if (maxPct - minPct <= 7) {
    energyLabel = "Penyeimbang Utuh";
    energyNote = "Dalam, Ekspresi, dan Luar selaras menjaga ritme.";
  } else if (dominantStyle === "Inner") {
    energyLabel = innerPct >= 42 ? "Jangkar Batin Kuat" : "Pondasi Dalam Terjaga";
    energyNote = `Akumulasi ${innerPct}% berpusat pada ketahanan diri & kesadaran batin.`;
  } else if (dominantStyle === "Bridge") {
    energyLabel = bridgePct >= 40 ? "Ekspresif Mengalir" : "Jembatan Rasa Aktif";
    energyNote = `Akumulasi ${bridgePct}% mendorong rasa menjadi komunikasi & karya nyata.`;
  } else {
    energyLabel = externalPct >= 42 ? "Penggerak Lapangan" : "Aksi & Struktur Aktif";
    energyNote = `Akumulasi ${externalPct}% terarah pada peran, relasi, finansial, dan ruang.`;
  }

  return { innerPct, bridgePct, externalPct, dominantStyle, energyLabel, energyNote };
}

export interface EnrichedProfileLabels {
  archetypeTitle: string;
  descriptor: string;
  pairArchetype: string;
  auraName: string;
  energyLabel: string;
  tierLabel: string;
  postureTag: string;
  secondaryArchetype: string;
  tags: string[];
}

export function computeEnrichedLabels(scores: LifeDeckScores): EnrichedProfileLabels {
  const sorted = getSortedAreas(scores);
  const topKey = sorted[0]?.key ?? "BIO";
  const secondKey = sorted[1]?.key ?? "PSY";
  const topScore = sorted[0]?.score ?? 6;
  const secondScore = sorted[1]?.score ?? 6;
  const lowScore = sorted[sorted.length - 1]?.score ?? 6;

  const avg = computeAverageScore(scores);
  const energy = computeEnergyStyle(scores);
  const topMeta = LIFE_AREAS[topKey];
  const secondMeta = LIFE_AREAS[secondKey];

  const spread = topScore - lowScore;
  const gap12 = topScore - secondScore;
  const maxAbs = Math.max(...LIFE_AREA_ORDER.map((k) => Math.abs(scores[k] ?? 0)));

  const tierLabel =
    avg >= 7.5
      ? "Pondasi Kokoh"
      : avg >= 6.0
        ? "Ritme Bertumbuh"
        : avg >= 4.0
          ? "Fase Penataan"
          : avg >= 0
            ? "Butuh Ruang Pulih"
            : "Fase Pemulihan Aktif";

  const pairArchetype = NAVAX_PAIR_ARCHETYPES[topKey]?.[secondKey] ?? topMeta.archetypeTitle;
  const casualAxisLabel = (k: LifeAreaKey) =>
    k === "SPI" ? "Prinsip & Arah Hidup" : LIFE_AREAS[k].subtitle;

  let archetypeTitle = topMeta.archetypeTitle;
  let descriptor = `Lagi paling menonjol di ${casualAxisLabel(topKey)}, didukung ${casualAxisLabel(secondKey)}.`;

  if (maxAbs <= 0.05) {
    archetypeTitle = NAVAX_SPECIAL_ARCHETYPES.zero_reset.title;
    descriptor = NAVAX_SPECIAL_ARCHETYPES.zero_reset.descriptor;
  } else if (avg <= -1.5) {
    archetypeTitle = NAVAX_SPECIAL_ARCHETYPES.deep_recovery.title;
    descriptor = NAVAX_SPECIAL_ARCHETYPES.deep_recovery.descriptor;
  } else if (avg < 0) {
    archetypeTitle = NAVAX_SPECIAL_ARCHETYPES.steady_rebuilder.title;
    descriptor = NAVAX_SPECIAL_ARCHETYPES.steady_rebuilder.descriptor;
  } else if (spread <= 0.6 && avg >= 7.5) {
    archetypeTitle = NAVAX_SPECIAL_ARCHETYPES.apex_harmonic.title;
    descriptor = NAVAX_SPECIAL_ARCHETYPES.apex_harmonic.descriptor;
  } else if (spread <= 0.8 && avg >= 5.0) {
    archetypeTitle = NAVAX_SPECIAL_ARCHETYPES.balanced_keeper.title;
    descriptor = NAVAX_SPECIAL_ARCHETYPES.balanced_keeper.descriptor;
  } else if (gap12 <= 1.6) {
    archetypeTitle = pairArchetype;
    descriptor = `Kombinasi ${casualAxisLabel(topKey)} & ${casualAxisLabel(secondKey)} lagi jadi andalanmu.`;
  }

  const postureTag =
    avg < 0
      ? "Mode Pemulihan"
      : spread <= 1.2
        ? "Ritme Selaras"
        : energy.dominantStyle === "Inner"
          ? "Konsolidasi Batin"
          : energy.dominantStyle === "Bridge"
            ? "Aliran Ekspresif"
            : "Ekspansi Lapangan";

  const tags = [archetypeTitle];

  return {
    archetypeTitle,
    descriptor,
    pairArchetype,
    auraName: topMeta.auraName,
    energyLabel: energy.energyLabel,
    tierLabel,
    postureTag,
    secondaryArchetype: secondMeta.archetypeTitle,
    tags,
  };
}

/**
 * Blueprint §4.3: 3-Way Action Triangulation
 */
export function computeActionTriangulation(
  profile: PotentialKeyProfile
): ActionTriangulationResult {
  const s = profile.lifeDeck;
  const activeRituals = profile.habits.filter((h) => h.active && h.kind === "ritual").length;
  const activeEscapes = profile.habits.filter((h) => h.active && h.kind === "escape").length;
  const habitsScore = clampScore(5.5 + activeRituals * 0.65 - activeEscapes * 0.75);

  const states = profile.innerStates ?? [];
  const hasIllusion = states.includes("illusion");
  const hasStretchedOrScattered = states.includes("stretched") || states.includes("scattered");
  const hasResidueOrShock = states.includes("residue") || states.includes("determined");
  const activeShadows = computeShadowPatterns(profile).filter((item) => item.active);

  const rawAct = clampScore(
    s.ROL * 0.4 + s.INT * 0.3 + s.BIO * 0.3 + (profile.moveAndHoldStory.currentMove.trim().length >= 6 ? 0.3 : 0)
  );
  const realBase = (s.BIO + habitsScore) / 2;
  const gap = Math.round((rawAct - realBase) * 10) / 10;

  const holdApprox =
    (s.PSY + s.SPI + s.ENV) / 3 -
    activeShadows.length * 0.25 -
    (hasIllusion ? 0.4 : 0) -
    (hasStretchedOrScattered ? 0.3 : 0) -
    (hasResidueOrShock ? 0.2 : 0);
  const hurdleLoad = (profile.moveAndHoldStory.hurdleLevel ?? 1) >= 3;

  if (rawAct >= 7.4 && gap >= 1.8) {
    return {
      status: "over_calculated",
      label: "Aksi di Angan-Angan",
      gap,
      note: hasIllusion
        ? "Dorongan tampil kuat melampaui kesiapan fisik dan ritme harian (efek Illusion)."
        : "Rencana terasa tinggi, tetapi ritme fisik & kebiasaan harian belum sepenuhnya mengejar.",
    };
  }
  if (s.ROL >= 7.2 && (holdApprox <= 4.6 || hurdleLoad)) {
    return {
      status: "stuck",
      label: "Gerakan Tersumbat",
      gap,
      note:
        activeShadows.length > 0
          ? `Keinginan bergerak besar sementara ruang napas tertekan pola ${activeShadows[0].title}.`
          : "Keinginan bergerak besar sementara ruang napas atau beban hambatan sedang sempit.",
    };
  }
  if (Math.abs(gap) < 1.5 && holdApprox >= 6.4 && activeShadows.length === 0) {
    return {
      status: "grounded",
      label: "Eksekusi Alami",
      gap,
      note: "Gerak selaras dengan tenaga badan, kebiasaan harian, dan ruang tampung.",
    };
  }
  return {
    status: "balanced",
    label: activeShadows.length >= 2 ? "Ritme Perlu Jeda" : "Ritme Cukup Selaras",
    gap,
    note:
      activeShadows.length >= 2
        ? `Arah gerak berjalan, namun ${activeShadows.length} pola Shadow aktif perlu dirawat.`
        : "Arah gerak dan kesiapan harian bergerak dalam jarak wajar.",
  };
}

/**
 * DARK.md Audit #3 Read-Only Automatic Shadow Patterns Detector
 * Interconnected across Navax scores, Active Habits, Hurdle Load, Recent Drain Notes, and all 9 Inner States.
 */
export function computeShadowPatterns(profile: PotentialKeyProfile): ShadowPatternDetection[] {
  const s = profile.lifeDeck;
  const states = new Set(profile.innerStates ?? []);
  const hasLuck = states.has("grounded");
  const hasMiracle = states.has("curious");
  const hasShock = states.has("determined");
  const hasIllusion = states.has("illusion");
  const hasBlindspot = states.has("blindspot");
  const hasResidue = states.has("residue");
  const hasStretched = states.has("stretched");
  const hasScattered = states.has("scattered");
  const hasFluctuation = states.has("grateful");

  const hurdleLevel = profile.moveAndHoldStory?.hurdleLevel ?? 1;
  const noteImpact = computeRecentNotesVecHoldImpact(profile.progressNotes ?? []);
  const stateCalmBuffer = (hasLuck ? 5 : 0) + (hasMiracle ? 5 : 0);

  const boundaries =
    (profile.branches.SOC?.[2] ?? profile.branches.PSY?.[1] ?? s.PSY) -
    (hasIllusion ? 0.6 : 0) -
    (hasResidue ? 0.5 : 0);
  const feedbackCapacity =
    (profile.branches.PSY?.[6] ?? s.PSY) - (hasResidue ? 0.4 : 0) - (hasShock ? 0.3 : 0);
  const activeEscapes = new Set(profile.habits.filter((h) => h.active && h.kind === "escape").map((h) => h.id));

  // 1. Selective Empathy (Dark Empath): high social/cognitive read, lower emotional openness or boundaries
  const cognitiveRead = (s.INT + s.SOC) / 2;
  const selectiveEmpathyActive =
    (cognitiveRead >= 6.8 && (s.PSY <= 5.4 || boundaries <= 5.2)) ||
    (s.INT >= 7.2 && activeEscapes.has("escape_avoid")) ||
    (hasBlindspot && cognitiveRead >= 6.2 && boundaries <= 5.6);
  const selectiveIntensity = Math.round(
    Math.min(
      100,
      Math.max(
        15,
        (cognitiveRead - s.PSY + 2.5) * 18 +
          (activeEscapes.has("escape_avoid") ? 18 : 0) +
          (hasIllusion ? 12 : 0) +
          (hasBlindspot ? 14 : 0) -
          stateCalmBuffer
      )
    )
  );

  // 2. Validation Hunger: high drive/role vs lower holding capacity / feedback resilience
  const validationActive =
    (s.ROL >= 6.6 && (s.PSY <= 5.4 || feedbackCapacity <= 5.2)) ||
    s.ROL - s.PSY >= 1.8 ||
    (hasIllusion && s.ROL >= 5.8);
  const validationIntensity = Math.round(
    Math.min(
      100,
      Math.max(
        15,
        (s.ROL - feedbackCapacity + 2.2) * 20 +
          (hasIllusion ? 18 : 0) +
          (hasShock ? 10 : 0) +
          (noteImpact.drainCount > 0 ? 6 : 0) -
          stateCalmBuffer
      )
    )
  );

  // 3. Over-Giving / People-Pleasing Trap
  const overGivingActive =
    hasIllusion ||
    activeEscapes.has("escape_overwork") ||
    (s.SOC >= 6.8 && boundaries <= 5.3) ||
    (hasResidue && s.SOC >= 6.4 && boundaries <= 5.6);
  const overGivingIntensity = Math.round(
    Math.min(
      100,
      Math.max(
        15,
        (s.SOC - boundaries + 2.0) * 18 +
          (activeEscapes.has("escape_overwork") ? 28 : 0) +
          (hasIllusion ? 22 : 0) +
          (hasResidue ? 10 : 0) -
          stateCalmBuffer
      )
    )
  );

  // 4. Silent Withdrawal
  const withdrawalActive =
    activeEscapes.has("escape_avoid") ||
    (activeEscapes.has("escape_doomscroll") && s.SOC <= 5.4) ||
    (hasResidue && s.SOC <= 5.6) ||
    (hasShock && s.PSY <= 5.2);
  const withdrawalIntensity = Math.round(
    Math.min(
      100,
      Math.max(
        15,
        (activeEscapes.has("escape_avoid") ? 45 : 20) +
          (7 - s.SOC) * 12 +
          (hasResidue ? 14 : 0) +
          (hasShock ? 8 : 0) -
          stateCalmBuffer
      )
    )
  );

  // 5. Perfeksionisme Lumpuh (Analysis Paralysis)
  const perfectionActive =
    (s.INT >= 7.2 && (s.ROL <= 5.4 || s.BIO <= 5.2)) ||
    (s.INT - s.ROL >= 1.8 && s.INT >= 6.8) ||
    (hasScattered && s.INT >= 6.4 && s.ROL <= 5.8) ||
    (hasBlindspot && s.INT >= 6.8 && s.ROL <= 5.8);
  const perfectionIntensity = Math.round(
    Math.min(
      100,
      Math.max(
        15,
        (s.INT - Math.min(s.ROL, s.BIO) + 2.0) * 19 +
          (hasBlindspot ? 12 : 0) +
          (hasScattered ? 14 : 0) -
          stateCalmBuffer
      )
    )
  );

  // 6. Kendali Berlebih (Hyper-Control)
  const overControlActive =
    (s.ROL >= 7.2 && s.ENV >= 7.0 && s.AEX <= 5.3) ||
    (s.ROL - s.AEX >= 2.0 && s.ROL >= 6.8) ||
    (hasShock && s.ROL >= 6.8 && s.AEX <= 5.6);
  const overControlIntensity = Math.round(
    Math.min(
      100,
      Math.max(
        15,
        (s.ROL - s.AEX + 1.8) * 19 +
          (hasShock ? 10 : 0) +
          (hasFluctuation ? 8 : 0) -
          stateCalmBuffer
      )
    )
  );

  // 7. Lelah Menampung (Empathy Fatigue)
  const empathyFatigueActive =
    (s.SOC >= 7.2 && s.BIO <= 5.3) ||
    (s.PSY >= 7.0 && s.SOC >= 7.0 && s.BIO <= 5.2) ||
    (hasStretched && s.SOC >= 6.2 && s.BIO <= 5.8) ||
    (hasResidue && s.SOC >= 6.4 && s.BIO <= 5.6);
  const empathyFatigueIntensity = Math.round(
    Math.min(
      100,
      Math.max(
        15,
        ((s.SOC + s.PSY) / 2 - s.BIO + 2.1) * 19 +
          (hasStretched ? 16 : 0) +
          (hasResidue ? 10 : 0) +
          (hurdleLevel === 3 ? 8 : 0) -
          stateCalmBuffer
      )
    )
  );

  // 8. Terpecah & Lari dari Fokus (Scattered Escape)
  const scatteredActive =
    ((activeEscapes.has("escape_doomscroll") || activeEscapes.has("escape_impulse")) &&
      s.INT <= 5.6) ||
    (s.AEX >= 7.2 && s.ROL <= 5.0) ||
    (hasScattered && s.ROL <= 5.8) ||
    (hasFluctuation && s.INT <= 5.6 && s.ROL <= 5.6);
  const scatteredIntensity = Math.round(
    Math.min(
      100,
      Math.max(
        15,
        (activeEscapes.has("escape_doomscroll") ? 28 : 0) +
          (activeEscapes.has("escape_impulse") ? 24 : 0) +
          (7.0 - Math.min(s.INT, s.ROL)) * 12 +
          (hasScattered ? 16 : 0) +
          (hasStretched ? 12 : 0) +
          (hasFluctuation ? 10 : 0) -
          stateCalmBuffer
      )
    )
  );

  return [
    {
      id: "selective_empathy",
      title: "Peka Tapi Strategis",
      subtitle: "Selective Empathy",
      intensity: selectiveIntensity,
      active: selectiveEmpathyActive,
      triggerReason: hasBlindspot
        ? "Titik Buta aktif: membaca situasi secara tajam namun ada sinyal emosi yang terlewat."
        : s.PSY <= 5.4
          ? "Kecerdasan sosial tinggi, sementara ruang hati sedang ketat."
          : "Cepat membaca orang, cenderung menjaga jarak emosional.",
      antidote: "Ungkapkan satu kebutuhan jujur tanpa menguji reaksi lawan bicara.",
    },
    {
      id: "validation_hunger",
      title: "Haus Validasi",
      subtitle: "Ego & Pengakuan",
      intensity: validationIntensity,
      active: validationActive,
      triggerReason: hasIllusion
        ? "Illusion aktif mendorong performa luar sementara daya tahan batin sedang tipis."
        : "Dorongan kerja & peran tinggi melampaui daya tampung kritik.",
      antidote: "Pisahkan nilai dirimu dari hasil kerja hari ini sebelum menerima masukan.",
    },
    {
      id: "over_giving",
      title: "Terlalu Mengiyakan",
      subtitle: "People-Pleasing Trap",
      intensity: overGivingIntensity,
      active: overGivingActive,
      triggerReason: hasIllusion
        ? "Topeng Illusion aktif: mempertahankan citra di luar sementara batas diri menipis."
        : activeEscapes.has("escape_overwork")
          ? "Kebiasaan kerja lewat batas aktif menekan ruang napas."
          : hasResidue
            ? "Residu masa lalu membuat batas diri lebih mudah mengiyakan tuntutan luar."
            : "Kepedulian ke orang tinggi, garis batas diri masih tipis.",
      antidote: "Latih satu penolakan halus untuk permintaan yang mengorbankan istirahatmu.",
    },
    {
      id: "silent_withdrawal",
      title: "Menarik Diri Diam-Diam",
      subtitle: "Silent Withdrawal",
      intensity: withdrawalIntensity,
      active: withdrawalActive,
      triggerReason:
        activeEscapes.has("escape_avoid")
          ? "Pola menunda obrolan penting sedang aktif."
          : hasResidue
            ? "Residu masa lalu memicu penarikan diri saat interaksi terasa menekan."
            : "Cenderung menghindar saat beban sosial meningkat.",
      antidote: "Sampaikan jeda secara jelas daripada menghilang tanpa kabar.",
    },
    {
      id: "perfection_paralysis",
      title: "Perfeksionisme Lumpuh",
      subtitle: "Analysis Paralysis",
      intensity: perfectionIntensity,
      active: perfectionActive,
      triggerReason: hasScattered
        ? "Perang Batin memecah fokus sehingga analisis tinggi sulit turun menjadi eksekusi."
        : "Kekuatan pikir jauh lebih tinggi daripada eksekusi peran atau tenaga fisik.",
      antidote: "Mulai draf kasar 15 menit tanpa menunggu semua detail terasa sempurna.",
    },
    {
      id: "over_control",
      title: "Kendali Berlebih",
      subtitle: "Hyper-Control",
      intensity: overControlIntensity,
      active: overControlActive,
      triggerReason: hasShock
        ? "Guncangan mendadak memicu kontrol ketat demi mengembalikan rasa aman."
        : "Struktur kerja dan aturan sangat ketat, sementara ruang ekspresi menyempit.",
      antidote: "Sisihkan 20 menit spontanitas tanpa agenda agar rasa tidak membeku.",
    },
    {
      id: "empathy_fatigue",
      title: "Lelah Menampung",
      subtitle: "Compassion Fatigue",
      intensity: empathyFatigueIntensity,
      active: empathyFatigueActive,
      triggerReason: hasStretched
        ? "Kondisi Macet / Penuh menandakan tenaga fisik tergerus oleh beban sosial."
        : "Energi sosial dan batin terus hadir saat tenaga badan sebenarnya menipis.",
      antidote: "Istirahatkan badan terlebih dahulu sebelum kembali mendampingi masalah orang lain.",
    },
    {
      id: "scattered_escape",
      title: "Terpecah & Lari dari Fokus",
      subtitle: "Scattered Escape",
      intensity: scatteredIntensity,
      active: scatteredActive,
      triggerReason: hasScattered
        ? "Perang Batin aktif memecah arah perhatian dan mendorong pelarian sementara."
        : "Dorongan pelarian aktif saat ketajaman fokus atau peran sedang menurun.",
      antidote: "Tutup distraksi layar selama 25 menit untuk menuntaskan satu tugas nyata.",
    },
  ];
}

export interface MoveAndHoldMetrics {
  baseMove: number;
  effectiveMove: number;
  baseHold: number;
  effectiveHold: number;
  habitsCycleScore: number;
  pressureToHold: number;
  supportToMove: number;
  burnoutWarning: boolean;
  recommendations: Array<{ areaKey: LifeAreaKey; title: string; subtitle: string; score: number; tip: string }>;
  verdictIndonesian: string;
}

export interface TargetMoveAndHoldView {
  target: MoveHoldPerspective;
  targetName: string;
  baseMove: number;
  effectiveMove: number;
  baseHold: number;
  effectiveHold: number;
  pressureToHold: number;
  supportToMove: number;
  syncHoldDelta: number;
  syncMoveDelta: number;
  burnoutWarning: boolean;
  verdictIndonesian: string;
  recommendations: Array<{ areaKey: LifeAreaKey; title: string; subtitle: string; score: number; tip: string }>;
}

export interface Table33Breakdown {
  drivers: Record<ActionDriverKey, number>;
  measures: Record<ContainerMeasureKey, number>;
  habitsCycleScore: number;
}

/**
 * Blueprint Table 3.3: Compute all 9 Move & Drive Action Drivers and 9 Room to Hold Container Measures.
 * Enforces Single Source of Truth: HAB is always auto-derived from Step 1 Active Habits.
 */
export function computeTable33Breakdown(profile: PotentialKeyProfile): Table33Breakdown {
  const s = profile.lifeDeck;
  const activeRituals = profile.habits.filter((h) => h.active && h.kind === "ritual").length;
  const activeEscapes = profile.habits.filter((h) => h.active && h.kind === "escape").length;
  const habitsCycleScore = clampScore(5.5 + activeRituals * 0.65 - activeEscapes * 0.75);

  const story = profile.moveAndHoldStory;
  const hasGoal = story.desireGoal.trim().length >= 6;
  const hasMove = story.currentMove.trim().length >= 6;
  const hasHurdle = story.hurdle.trim().length >= 6;
  const hurdleLevel = story.hurdleLevel ?? 1;

  const dOv = profile.actionDrivers ?? {};
  const mOv = profile.containerMeasures ?? {};

  const states = new Set(profile.innerStates ?? []);
  const hasLuck = states.has("grounded");
  const hasMiracle = states.has("curious");
  const hasShock = states.has("determined");
  const hasIllusion = states.has("illusion");
  const hasBlindspot = states.has("blindspot");
  const hasResidue = states.has("residue");
  const hasStretched = states.has("stretched");
  const hasScattered = states.has("scattered");
  const hasFluctuation = states.has("grateful");

  const illusionBndPenalty = hasIllusion ? 0.6 : 0;
  const illusionBalPenalty = hasIllusion ? 0.5 : 0;
  const illusionExpMaskBoost = hasIllusion ? 0.6 : 0;
  const illusionPwrMaskBoost = hasIllusion ? 0.5 : 0;

  // Strip Illusion's +0.4 temporary mask from SOC & ROL when deriving real capacity foundations
  const realSoc = hasIllusion ? s.SOC - 0.4 : s.SOC;
  const realRol = hasIllusion ? s.ROL - 0.4 : s.ROL;

  const autoDes =
    realRol * 0.45 +
    s.AEX * 0.35 +
    (hasGoal ? 0.9 : 0.3) +
    (hasMiracle ? 0.4 : 0);
  const autoRef = s.SPI * 0.5 + s.PSY * 0.5 - (hasBlindspot ? 0.4 : 0);
  const autoFoc = s.INT * 0.58 + s.ENV * 0.42 - (hasScattered ? 0.5 : 0);
  const autoPln = s.INT * 0.5 + s.FIN * 0.3 + s.ENV * 0.2 - (hasBlindspot ? 0.3 : 0);
  const autoDec = realRol * 0.5 + s.INT * 0.3 + s.SPI * 0.2 - (hasScattered ? 0.6 : 0);
  const autoAdp = s.AEX * 0.5 + realSoc * 0.3 + s.PSY * 0.2 + (hasLuck ? 0.3 : 0);
  const autoTim =
    s.BIO * 0.45 +
    s.ENV * 0.35 +
    s.SPI * 0.2 +
    (hasLuck ? 0.4 : 0) -
    (hasFluctuation ? 0.3 : 0);
  const autoAct =
    realRol * 0.45 + s.BIO * 0.35 + (hasMove ? 0.9 : 0.3) - (hasStretched ? 0.6 : 0);
  const autoObs =
    3.0 +
    (hurdleLevel - 1) * 1.6 +
    activeEscapes * 0.7 +
    (hasHurdle ? 0.6 : 0) -
    (hasLuck ? 0.3 : 0) -
    (hasMiracle ? 0.4 : 0) +
    (hasShock ? 0.8 : 0) +
    (hasResidue ? 0.5 : 0) +
    (hasStretched ? 0.7 : 0) +
    (hasFluctuation ? 0.5 : 0);

  const drivers: Record<ActionDriverKey, number> = {
    FOC: clampScore(dOv.FOC ?? autoFoc),
    PLN: clampScore(dOv.PLN ?? autoPln),
    DEC: clampScore(dOv.DEC ?? autoDec),
    ADP: clampScore(dOv.ADP ?? autoAdp),
    TIM: clampScore(dOv.TIM ?? autoTim),
    ACT: clampScore(dOv.ACT ?? autoAct),
    OBS: clampScore(dOv.OBS ?? autoObs),
    REF: clampScore(dOv.REF ?? autoRef),
    DES: clampScore(dOv.DES ?? autoDes),
  };

  const autoCap =
    s.BIO * 0.5 +
    s.PSY * 0.5 -
    (hasShock ? 0.4 : 0) -
    (hasResidue ? 0.4 : 0) -
    (hasStretched ? 0.5 : 0);
  const autoVal = s.SPI * 0.6 + s.PSY * 0.4;
  const autoBnd =
    (profile.branches.SOC?.[2] ?? profile.branches.PSY?.[1] ?? realSoc * 0.45 + s.PSY * 0.55) -
    (hasResidue ? 0.5 : 0);
  const autoBal = (s.PSY + realSoc + s.ENV) / 3 - (hasFluctuation ? 0.5 : 0);
  const autoExp = realRol * 0.5 + s.FIN * 0.3 + s.INT * 0.2 + (hasScattered ? 0.6 : 0);
  const autoPwr = realRol * 0.5 + s.BIO * 0.5;
  const autoOut = realRol * 0.45 + s.FIN * 0.35 + s.BIO * 0.2 + (hasMiracle ? 0.4 : 0);
  const autoRsk =
    2.8 +
    (hurdleLevel - 1) * 1.5 +
    (9 - s.FIN) * 0.28 -
    (hasMiracle ? 0.3 : 0) +
    (hasShock ? 0.6 : 0) +
    (hasBlindspot ? 0.6 : 0);

  const bndRaw = (mOv.BND ?? autoBnd) - illusionBndPenalty;
  const balRaw = (mOv.BAL ?? autoBal) - illusionBalPenalty;
  const expRaw = (mOv.EXP ?? autoExp) + illusionExpMaskBoost;
  const pwrRaw = (mOv.PWR ?? autoPwr) + illusionPwrMaskBoost;

  const measures: Record<ContainerMeasureKey, number> = {
    CAP: clampScore(mOv.CAP ?? autoCap),
    VAL: clampScore(mOv.VAL ?? autoVal),
    BND: clampScore(bndRaw),
    EXP: clampScore(expRaw),
    PWR: clampScore(pwrRaw),
    OUT: clampScore(mOv.OUT ?? autoOut),
    RSK: clampScore(mOv.RSK ?? autoRsk),
    HAB: habitsCycleScore, // Always locked to Step 1 (Single Source of Truth)
    BAL: clampScore(balRaw),
  };

  return { drivers, measures, habitsCycleScore };
}

/**
 * Pure toggle helper for Step 4 Inner States:
 * Enforces max 3 selections AND prevents selecting mutually conflicting states simultaneously.
 */
export function toggleInnerStateSelection(currentIds: string[], targetId: string): string[] {
  if (currentIds.includes(targetId)) {
    return currentIds.filter((id) => id !== targetId);
  }
  if (currentIds.length >= 3) {
    return currentIds;
  }
  const conflicts = getConflictingInnerStates(currentIds, targetId);
  if (conflicts.length > 0) {
    return currentIds;
  }
  return [...currentIds, targetId];
}

/**
 * Detects and activates matching Inner States (e.g. Luck, Miracle, Guncangan, Macet, dll.)
 * based on post-activity notes or daily reflection text, respecting conflict rules and max 3 states limit.
 */
export function inferInnerStatesFromText(
  text: string,
  currentStates: string[]
): { nextStates: string[]; addedStates: string[] } {
  if (!text || typeof text !== "string") {
    return { nextStates: currentStates, addedStates: [] };
  }
  const lower = text.toLowerCase();
  const rules: Array<{ id: string; cues: string[] }> = [
    {
      id: "grounded", // Luck
      cues: [
        "beruntung",
        "hoki",
        "luck",
        "rezeki",
        "kebetulan baik",
        "timing pas",
        "berkah",
        "pas banget",
        "lancar jaya",
        "selaras",
      ],
    },
    {
      id: "curious", // Miracle
      cues: [
        "miracle",
        "keajaiban",
        "mukjizat",
        "tak disangka",
        "jalan terbuka",
        "terobosan",
        "peluang baru",
        "pintu terbuka",
      ],
    },
    {
      id: "determined", // Guncangan Mendadak
      cues: [
        "guncangan",
        "kaget",
        "dadakan",
        "shock",
        "kacau",
        "tekanan mendadak",
        "tiba-tiba",
      ],
    },
    {
      id: "stretched", // Macet / Penuh
      cues: [
        "macet",
        "penuh",
        "mentok",
        "buntu",
        "kewalahan",
        "habis baterai",
        "burnout",
        "kehabisan tenaga",
      ],
    },
    {
      id: "scattered", // Perang Batin
      cues: [
        "perang batin",
        "bimbang",
        "dilema",
        "bingung arah",
        "terpecah",
        "dua hati",
      ],
    },
    {
      id: "illusion", // Illusion
      cues: [
        "illusion",
        "ilusi",
        "topeng",
        "baik-baik saja",
        "pura-pura kuat",
        "jaga citra",
        "gengsi",
        "jaga kesan",
        "pencitraan",
        "sungkan menolak",
      ],
    },
    {
      id: "blindspot", // Titik Buta
      cues: ["titik buta", "luput", "terlewat", "blindspot", "lupa cek"],
    },
    {
      id: "residue", // Residu Masa Lalu
      cues: ["residu", "beban lama", "trauma", "teringat masa lalu", "luka lama", "dendam"],
    },
    {
      id: "grateful", // Ritme Naik-Turun
      cues: ["naik turun", "ritme berubah", "fluktuatif", "gelombang", "cepat berubah"],
    },
  ];

  let next = [...currentStates];
  const added: string[] = [];

  for (const rule of rules) {
    if (next.includes(rule.id)) continue;
    if (next.length >= 3) break;
    const matched = rule.cues.some((c) => lower.includes(c));
    if (matched) {
      const conflicts = getConflictingInnerStates(next, rule.id);
      if (conflicts.length === 0) {
        next.push(rule.id);
        added.push(rule.id);
      }
    }
  }

  return { nextStates: next, addedStates: added };
}

export function computeMoveAndHold(
  profile: PotentialKeyProfile,
  rippleImpact?: { moveDelta: number; holdDelta: number }
): MoveAndHoldMetrics {
  const s = profile.lifeDeck;
  const activeRituals = profile.habits.filter((h) => h.active && h.kind === "ritual").length;
  const activeEscapes = profile.habits.filter((h) => h.active && h.kind === "escape").length;

  // Single Source of Truth: Habits & Cycles score derived 100% from Step 1
  const table33 = computeTable33Breakdown(profile);
  const habitsCycleScore = table33.habitsCycleScore;

  const story = profile.moveAndHoldStory;
  const hasGoal = story.desireGoal.trim().length >= 6;
  const hasMove = story.currentMove.trim().length >= 6;
  const hasHurdle = story.hurdle.trim().length >= 6;
  const hasHoldNote = story.roomToHoldNote.trim().length >= 6;
  const hurdleLevel = story.hurdleLevel ?? 1;

  let rawBaseMove =
    s.ROL * 0.34 +
    s.INT * 0.24 +
    s.BIO * 0.24 +
    s.FIN * 0.18 +
    (hasGoal ? 0.25 : 0) +
    (hasMove ? 0.25 : 0);

  const driverOverrideCount = Object.keys(profile.actionDrivers ?? {}).length;
  if (driverOverrideCount > 0) {
    const posDrivers =
      (table33.drivers.DES +
        table33.drivers.FOC +
        table33.drivers.PLN +
        table33.drivers.REF +
        table33.drivers.DEC +
        table33.drivers.ADP +
        table33.drivers.TIM +
        table33.drivers.ACT) /
      8;
    const obsPenalty = Math.max(0, table33.drivers.OBS - 4.5) * 0.22;
    const driverAvg = clampScore(posDrivers - obsPenalty);
    const blendWeight = Math.min(0.75, driverOverrideCount / 9);
    rawBaseMove = rawBaseMove * (1 - blendWeight) + driverAvg * blendWeight;
  }

  let rawBaseHold =
    s.PSY * 0.32 +
    s.SPI * 0.22 +
    s.ENV * 0.2 +
    s.SOC * 0.16 +
    habitsCycleScore * 0.1 +
    (hasHoldNote ? 0.3 : 0);

  const measureOverrideCount = Object.keys(profile.containerMeasures ?? {}).filter(
    (k) => k !== "HAB"
  ).length;
  if (measureOverrideCount > 0) {
    const coreHold =
      (table33.measures.CAP +
        table33.measures.VAL +
        table33.measures.BND +
        table33.measures.BAL +
        table33.measures.HAB +
        table33.measures.OUT) /
      6;
    const loadDrag = Math.max(0, (table33.measures.EXP + table33.measures.RSK) / 2 - 5.5) * 0.25;
    const holdAvg = clampScore(coreHold - loadDrag);
    const blendWeight = Math.min(0.75, measureOverrideCount / 8);
    rawBaseHold = rawBaseHold * (1 - blendWeight) + holdAvg * blendWeight;
  }

  const selectedInner = INNER_STATES.filter((item) => profile.innerStates.includes(item.id)).slice(0, 3);
  const innerMoveMod = selectedInner.reduce((acc, item) => acc + item.moveModifier, 0) * 0.45;
  const { holdModifierTotal } = computeInnerStatesSemu(profile.innerStates ?? []);
  const innerHoldMod = holdModifierTotal * 9;

  const baseMove = clampScore(rawBaseMove);
  const baseHold = clampScore(rawBaseHold);

  const noteImpact = computeRecentNotesVecHoldImpact(profile.progressNotes ?? []);
  const noteHoldLoad = Math.max(0, -noteImpact.holdDeltaFromNotes);
  const noteHoldSupport = Math.max(0, noteImpact.holdDeltaFromNotes);

  const activeShadows = computeShadowPatterns(profile).filter((item) => item.active);
  const shadowLoad = Math.min(
    1.5,
    activeShadows.length * 0.25 + activeShadows.filter((item) => item.intensity >= 75).length * 0.1
  );

  const driveGap = Math.max(0, baseMove - baseHold);
  const hurdleLoad =
    (hasHurdle ? 0.25 : 0) +
    (hurdleLevel - 1) * 0.35 +
    activeEscapes * 0.35 +
    noteHoldLoad +
    shadowLoad +
    Math.max(0, table33.drivers.OBS - 6.0) * 0.18 +
    Math.max(0, table33.measures.RSK - 6.0) * 0.15;
  const recoveryBuffer = activeRituals * 0.28 + Math.max(0, innerHoldMod) + noteHoldSupport;
  const pressureToHold = Math.round(Math.max(0, driveGap * 0.55 + hurdleLoad - recoveryBuffer * 0.5) * 10) / 10;

  const effectiveHold = clampScore(
    baseHold - pressureToHold + innerHoldMod * 0.6 + (profile.rippleApplied && rippleImpact ? rippleImpact.holdDelta : 0)
  );

  const holdMargin = effectiveHold - 5.5;
  const supportToMove =
    Math.round(
      (holdMargin * 0.38 + (hasMove ? 0.3 : 0) + activeRituals * 0.15 + noteImpact.moveDeltaFromNotes) * 10
    ) / 10;

  const effectiveMove = clampScore(
    baseMove + supportToMove + innerMoveMod * 0.6 + (profile.rippleApplied && rippleImpact ? rippleImpact.moveDelta : 0)
  );

  const burnoutWarning = effectiveMove - effectiveHold >= 1.8 || effectiveHold < 4.4;

  const sortedAsc = [...LIFE_AREA_ORDER]
    .map((key) => ({
      key,
      score: s[key],
      rankScore: s[key] - (noteImpact.drainedAreas[key] ?? 0) * 0.65,
    }))
    .sort((a, b) => a.rankScore - b.rankScore);

  const recommendations = sortedAsc.slice(0, 3).map(({ key, score }) => ({
    areaKey: key,
    title: LIFE_AREAS[key].title,
    subtitle: LIFE_AREAS[key].subtitle,
    score,
    tip: LIFE_AREAS[key].lowSuggestion,
  }));

  let verdictIndonesian = "";
  if (burnoutWarning) {
    verdictIndonesian =
      "Dorongan gerak lebih tinggi dari ruang tampung. Pulihkan dulu jeda dan batas aman.";
  } else if (effectiveHold >= 6.8 && effectiveMove >= 6.5) {
    verdictIndonesian =
      "Ruang tampung dan dorongan gerak seimbang—siap eksekusi satu langkah penting.";
  } else if (effectiveHold >= effectiveMove + 1.0) {
    verdictIndonesian =
      "Ruang cadangan aman untuk memilih satu langkah prioritas hari ini.";
  } else {
    verdictIndonesian =
      "Ritme stabil. Rawat area poin rendah agar langkah terasa ringan.";
  }

  return {
    baseMove,
    effectiveMove,
    baseHold,
    effectiveHold,
    habitsCycleScore,
    pressureToHold,
    supportToMove,
    burnoutWarning,
    recommendations,
    verdictIndonesian,
  };
}

export interface ResolvedRelationshipConfig {
  id: RelationshipLens;
  label: string;
  subtitle: string;
  weights: Record<LifeAreaKey, number>;
  priorityAreas: LifeAreaKey[];
}

export function resolveRelationshipConfig(
  lens: RelationshipLens,
  customLabel?: string,
  customAreas?: LifeAreaKey[]
): ResolvedRelationshipConfig {
  const baseLens = RELATIONSHIP_LENSES.find((l) => l.id === lens) ?? RELATIONSHIP_LENSES[0];
  if (lens !== "custom") {
    return {
      id: baseLens.id,
      label: baseLens.label,
      subtitle: baseLens.subtitle,
      weights: { ...baseLens.weights },
      priorityAreas: [...baseLens.priorityAreas],
    };
  }

  const label = customLabel?.trim() || "Hubungan Kustom";
  const validAreas = Array.from(
    new Set((customAreas ?? []).filter((a) => LIFE_AREA_ORDER.includes(a)))
  ).slice(0, 4);

  const weights = {} as Record<LifeAreaKey, number>;
  if (validAreas.length > 0 && validAreas.length < LIFE_AREA_ORDER.length) {
    const priorityShare = 0.68 / validAreas.length;
    const otherShare = 0.32 / (LIFE_AREA_ORDER.length - validAreas.length);
    for (const k of LIFE_AREA_ORDER) {
      weights[k] = validAreas.includes(k) ? priorityShare : otherShare;
    }
  } else {
    const equal = 1 / LIFE_AREA_ORDER.length;
    for (const k of LIFE_AREA_ORDER) {
      weights[k] = equal;
    }
  }

  return {
    id: "custom",
    label,
    subtitle:
      validAreas.length > 0
        ? `Fokus: ${validAreas.map((k) => LIFE_AREAS[k].subtitle).join(", ")}`
        : "Prioritas seimbang semua area",
    weights,
    priorityAreas: validAreas.length > 0 ? validAreas : ["PSY", "SOC", "ROL", "BIO"],
  };
}

function formatRelationshipTip(
  baseTip: string,
  config: ResolvedRelationshipConfig,
  hasSync: boolean,
  partnerNames: string
): string {
  if (!hasSync) return baseTip;
  switch (config.id) {
    case "romantic":
      return `Untuk hubungan Pasangan dengan ${partnerNames}: ${baseTip} Sediakan jeda ngobrol hangat tanpa gawai 15 menit.`;
    case "friends":
      return `Dalam ruang Sahabat bersama ${partnerNames}: ${baseTip} Jaga percakapan ringan yang jujur tanpa saling membebani.`;
    case "work":
      return `Untuk kolaborasi Rekan Kerja dengan ${partnerNames}: ${baseTip} Sepakati pembagian tugas dan batas jam fokus secara jelas.`;
    case "family":
      return `Dalam peran Orang Tua & Keluarga (${partnerNames}): ${baseTip} Utamakan mendengar dengan sabar serta menjaga ketenangan rumah.`;
    case "mentor":
      return `Bersama Guru / Mentor (${partnerNames}): ${baseTip} Ubah arahan menjadi satu latihan kecil yang bisa langsung dievaluasi.`;
    case "community":
      return `Untuk dinamika Tim / Komunitas (${partnerNames}): ${baseTip} Bagi peran agar beban gerak tidak menumpuk di satu orang.`;
    case "custom":
      return `Untuk hubungan ${config.label} (${partnerNames}): ${baseTip} Selaraskan langkah dengan prioritas yang disepakati bersama.`;
  }
}

export interface PerAreaRippleShifts {
  self: Record<LifeAreaKey, number>;
  partners: Record<string, Record<LifeAreaKey, number>>;
}

export function computePerAreaRippleShifts(
  profile: PotentialKeyProfile,
  companions: RipplePerson[],
  analysis: SyncRippleAnalysis,
  lens: RelationshipLens,
  customLabel?: string,
  customAreas?: LifeAreaKey[]
): PerAreaRippleShifts {
  const zeroAreas = (): Record<LifeAreaKey, number> => ({
    BIO: 0,
    PSY: 0,
    SPI: 0,
    INT: 0,
    AEX: 0,
    SOC: 0,
    ROL: 0,
    FIN: 0,
    ENV: 0,
  });

  const self = zeroAreas();
  const partners: Record<string, Record<LifeAreaKey, number>> = {};

  if (!profile.rippleApplied || profile.rippleCount < 2 || companions.length === 0) {
    for (const c of companions) {
      partners[c.id] = zeroAreas();
    }
    return { self, partners };
  }

  const config = resolveRelationshipConfig(lens, customLabel, customAreas);
  const activePartners = companions.slice(0, Math.max(1, profile.rippleCount - 1));

  for (const area of LIFE_AREA_ORDER) {
    const w = config.weights[area] ?? 1 / 9;
    const relScale = 0.65 + w * 4.5;
    const selfVal = profile.lifeDeck[area] ?? 6;
    const partnerAvg =
      activePartners.reduce((s, p) => s + (p.lifeDeck[area] ?? 6), 0) / activePartners.length;

    const resonanceBoost =
      selfVal >= 6.5 && partnerAvg >= 6.5
        ? 0.22
        : selfVal <= 4.3 && partnerAvg <= 4.3
          ? -0.24
          : 0;
    const baseSelfFlow =
      (partnerAvg - selfVal) * 0.18 +
      resonanceBoost +
      analysis.holdDelta * 0.14 +
      analysis.moveDelta * 0.12;

    const rawSelfShift = baseSelfFlow * relScale;
    self[area] = Math.round(Math.max(-1.4, Math.min(1.5, rawSelfShift)) * 10) / 10;
  }

  for (const comp of activePartners) {
    const compShifts = zeroAreas();
    for (const area of LIFE_AREA_ORDER) {
      const w = config.weights[area] ?? 1 / 9;
      const relScale = 0.65 + w * 4.5;
      const selfVal = profile.lifeDeck[area] ?? 6;
      const compVal = comp.lifeDeck[area] ?? 6;
      const mutualLift = compVal >= 6.5 && selfVal >= 6.5 ? 0.18 : 0;
      const rawPartnerShift =
        ((selfVal - compVal) * 0.16 + mutualLift + analysis.holdDelta * 0.08) * relScale;
      compShifts[area] = Math.round(Math.max(-1.2, Math.min(1.3, rawPartnerShift)) * 10) / 10;
    }
    partners[comp.id] = compShifts;
  }

  return { self, partners };
}

/**
 * Blueprint §5.3: Post-Synergy Container View for Individual (Self), Partner (B / C), or Combined (Bersama)
 */
export function computePostSynergyTargetMetrics(
  profile: PotentialKeyProfile,
  target: MoveHoldPerspective,
  syncAnalysis: SyncRippleAnalysis
): TargetMoveAndHoldView {
  const selfName = profile.name.trim() || "Kamu";
  const partnerB = profile.ripplePeople[0];
  const partnerC = profile.ripplePeople[1];
  const activePartners = profile.ripplePeople.filter(
    (p) => p.isSynced && p.syncStatus !== "pending"
  );
  const hasSync = profile.rippleCount >= 2 && activePartners.length >= 1;
  const relConfig = resolveRelationshipConfig(
    profile.relationshipLens,
    profile.customRelationshipLabel,
    profile.customRelationshipAreas
  );
  const activePartnerNames = activePartners.map((p) => p.name.trim() || "Rekan").join(" & ");

  const noteImpact = computeRecentNotesVecHoldImpact(profile.progressNotes ?? []);

  const rankAreasWithRelationship = (scores: LifeDeckScores) =>
    [...LIFE_AREA_ORDER]
      .map((key) => ({
        key,
        score: scores[key],
        rankScore:
          scores[key] -
          (hasSync ? (relConfig.weights[key] ?? 0) * 2.4 : 0) -
          (noteImpact.drainedAreas[key] ?? 0) * 0.65,
      }))
      .sort((a, b) => a.rankScore - b.rankScore);

  const enrichTipWithNotes = (area: LifeAreaKey, tip: string): string => {
    const drainedCount = noteImpact.drainedAreas[area] ?? 0;
    if (drainedCount > 0 && noteImpact.latestUnexpected?.areaKey === area) {
      return `${tip} (Terkait Catatan Harian: "${noteImpact.latestUnexpected.title}").`;
    }
    return tip;
  };

  const evaluateCompanion = (person: RipplePerson, others: PairParticipant[]) => {
    const s = person.lifeDeck;
    const baseMove = clampScore(s.ROL * 0.34 + s.INT * 0.24 + s.BIO * 0.24 + s.FIN * 0.18);
    const baseHold = clampScore(s.PSY * 0.36 + s.SPI * 0.24 + s.ENV * 0.22 + s.SOC * 0.18);

    const othersPsy = others.reduce((sum, o) => sum + o.lifeDeck.PSY, 0) / Math.max(1, others.length);
    const othersSoc = others.reduce((sum, o) => sum + o.lifeDeck.SOC, 0) / Math.max(1, others.length);
    const othersMove = others.reduce((sum, o) => sum + o.moveScore, 0) / Math.max(1, others.length);

    const deltaHoldRaw = 0.3 * ((othersPsy + othersSoc) / 2 - 5) - 0.35 * Math.max(0, 5 - s.PSY);
    const deltaMoveRaw = 0.25 * Math.max(0, othersMove - baseMove);
    const syncHoldDelta = Math.round(Math.max(-1.5, Math.min(1.5, deltaHoldRaw)) * 10) / 10;
    const syncMoveDelta = Math.round(Math.max(-1.5, Math.min(1.5, deltaMoveRaw)) * 10) / 10;

    const pressureToHold = Math.round(Math.max(0, baseMove - baseHold) * 0.5 * 10) / 10;
    const effectiveHold = clampScore(baseHold - pressureToHold + (profile.rippleApplied ? syncHoldDelta : 0));
    const supportToMove = Math.round((effectiveHold - 5.5) * 0.35 * 10) / 10;
    const effectiveMove = clampScore(baseMove + supportToMove + (profile.rippleApplied ? syncMoveDelta : 0));
    const burnoutWarning = effectiveMove - effectiveHold >= 1.8 || effectiveHold < 4.4;

    const ranked = rankAreasWithRelationship(s);

    return {
      targetName: person.name.trim() || "Rekan",
      baseMove,
      effectiveMove,
      baseHold,
      effectiveHold,
      pressureToHold,
      supportToMove,
      syncHoldDelta,
      syncMoveDelta,
      burnoutWarning,
      verdictIndonesian: burnoutWarning
        ? `Dalam hubungan ${relConfig.label}, dorongan gerak ${person.name.trim() || "Rekan"} sedang tinggi dibanding ruang napasnya.`
        : `Dalam hubungan ${relConfig.label}, ruang tampung ${person.name.trim() || "Rekan"} cukup stabil untuk melangkah bersama.`,
      recommendations: ranked.slice(0, 3).map(({ key, score }) => ({
        areaKey: key,
        title: LIFE_AREAS[key].title,
        subtitle: LIFE_AREAS[key].subtitle,
        score,
        tip: formatRelationshipTip(
          LIFE_AREAS[key].lowSuggestion,
          relConfig,
          true,
          person.name.trim() || "Rekan"
        ),
      })),
    };
  };

  if (target === "self") {
    const solo = computeMoveAndHold(profile, {
      moveDelta: syncAnalysis.moveDelta,
      holdDelta: syncAnalysis.holdDelta,
    });
    const ranked = rankAreasWithRelationship(profile.lifeDeck);
    return {
      target,
      targetName: selfName,
      baseMove: solo.baseMove,
      effectiveMove: solo.effectiveMove,
      baseHold: solo.baseHold,
      effectiveHold: solo.effectiveHold,
      pressureToHold: solo.pressureToHold,
      supportToMove: solo.supportToMove,
      syncHoldDelta: syncAnalysis.holdDelta,
      syncMoveDelta: syncAnalysis.moveDelta,
      burnoutWarning: solo.burnoutWarning,
      verdictIndonesian: solo.verdictIndonesian,
      recommendations: ranked.slice(0, 3).map(({ key, score }) => ({
        areaKey: key,
        title: LIFE_AREAS[key].title,
        subtitle: LIFE_AREAS[key].subtitle,
        score,
        tip: enrichTipWithNotes(
          key,
          formatRelationshipTip(
            LIFE_AREAS[key].lowSuggestion,
            relConfig,
            hasSync,
            activePartnerNames || "rekanmu"
          )
        ),
      })),
    };
  }

  const userPart = toParticipantFromProfile(profile);
  const bPart = partnerB ? toParticipantFromRipple(partnerB) : userPart;
  const cPart = partnerC ? toParticipantFromRipple(partnerC) : null;

  if (target === "partner_b" && partnerB) {
    const others =
      profile.rippleCount >= 3 && cPart ? [userPart, cPart] : [userPart];
    return { target, ...evaluateCompanion(partnerB, others) };
  }

  if (target === "partner_c" && partnerC) {
    return { target, ...evaluateCompanion(partnerC, [userPart, bPart]) };
  }

  // "combined" (Bersama — Gabungan seluruh peserta aktif + efek sinergi)
  const selfMetrics = computeMoveAndHold(profile, {
    moveDelta: syncAnalysis.moveDelta,
    holdDelta: syncAnalysis.holdDelta,
  });
  const partnerViews = activePartners.slice(0, Math.max(1, profile.rippleCount - 1)).map((p, idx, arr) => {
    const others = [userPart, ...arr.filter((_, i) => i !== idx).map(toParticipantFromRipple)];
    return evaluateCompanion(p, others);
  });

  const groupCount = 1 + partnerViews.length;
  const baseMove = clampScore(
    (selfMetrics.baseMove + partnerViews.reduce((s, p) => s + p.baseMove, 0)) / groupCount
  );
  const baseHold = clampScore(
    (selfMetrics.baseHold + partnerViews.reduce((s, p) => s + p.baseHold, 0)) / groupCount
  );
  const effectiveMove = clampScore(
    (selfMetrics.effectiveMove + partnerViews.reduce((s, p) => s + p.effectiveMove, 0)) / groupCount +
      (syncAnalysis.synergyScore >= 75 ? 0.3 : 0)
  );
  const effectiveHold = clampScore(
    (selfMetrics.effectiveHold + partnerViews.reduce((s, p) => s + p.effectiveHold, 0)) / groupCount +
      (syncAnalysis.plusPoints > syncAnalysis.minusPoints ? 0.3 : -0.2)
  );
  const syncHoldDelta = Math.round((effectiveHold - baseHold) * 10) / 10;
  const syncMoveDelta = Math.round((effectiveMove - baseMove) * 10) / 10;
  const burnoutWarning = effectiveMove - effectiveHold >= 1.8 || effectiveHold < 4.5;

  const combinedScores = {} as LifeDeckScores;
  for (const k of LIFE_AREA_ORDER) {
    const usedPartners = activePartners.slice(0, Math.max(1, profile.rippleCount - 1));
    const total = profile.lifeDeck[k] + usedPartners.reduce((sum, p) => sum + (p.lifeDeck[k] ?? 6), 0);
    combinedScores[k] = Math.round((total / groupCount) * 10) / 10;
  }
  const combinedRecs = rankAreasWithRelationship(combinedScores)
    .slice(0, 3)
    .map(({ key, score }) => ({
      areaKey: key,
      title: LIFE_AREAS[key].title,
      subtitle: LIFE_AREAS[key].subtitle,
      score,
      tip: enrichTipWithNotes(
        key,
        formatRelationshipTip(
          LIFE_AREAS[key].lowSuggestion,
          relConfig,
          true,
          activePartnerNames || "rekan"
        )
      ),
    }));

  const groupNames = [selfName, ...activePartners.map((p) => p.name.trim() || "Rekan")].join(" & ");

  return {
    target: "combined",
    targetName: `Bersama · ${relConfig.label} (${groupNames})`,
    baseMove,
    effectiveMove,
    baseHold,
    effectiveHold,
    pressureToHold: Math.round(Math.max(0, baseMove - baseHold) * 0.45 * 10) / 10,
    supportToMove: Math.round((effectiveHold - 5.5) * 0.35 * 10) / 10,
    syncHoldDelta,
    syncMoveDelta,
    burnoutWarning,
    verdictIndonesian:
      syncAnalysis.synergyScore >= 72
        ? `Ritme ${relConfig.label} (${groupNames}) saling menopang—ruang tampung bersama terasa lebih lapang.`
        : `Hubungan ${relConfig.label} (${groupNames}) perlu kesepakatan batas agar tidak ada pihak yang menampung beban sendirian.`,
    recommendations: combinedRecs,
  };
}

export function buildRelationshipActionPlanDraft(
  profile: PotentialKeyProfile,
  targetMetrics: TargetMoveAndHoldView,
  activeShadows: ShadowPatternDetection[],
  topFallbackArea: LifeAreaKey
): MoveAndHoldStory {
  const lowestRec = targetMetrics.recommendations[0];
  const targetAreaKey = lowestRec?.areaKey ?? topFallbackArea;
  const areaTitle = LIFE_AREAS[targetAreaKey].title;
  const activePartners = profile.ripplePeople.filter(
    (p) => p.isSynced && p.syncStatus !== "pending"
  );
  const hasSync = profile.rippleCount >= 2 && activePartners.length >= 1;
  const relConfig = resolveRelationshipConfig(
    profile.relationshipLens,
    profile.customRelationshipLabel,
    profile.customRelationshipAreas
  );
  const partnerLabel = activePartners.map((p) => p.name.trim() || "Rekan").join(" & ");

  let relationshipHurdleNote =
    activeShadows[0]?.triggerReason ??
    (targetMetrics.burnoutWarning
      ? "Dorongan eksekusi tinggi sedang menekan ruang istirahat."
      : "Gesekan rutinitas harian yang perlu dirapikan pelan-pelan.");

  let relationshipHoldNote =
    activeShadows[0]?.antidote ??
    "Sisihkan 15 menit jeda harian tanpa distraksi untuk menjaga kapasitas napas.";

  if (hasSync) {
    switch (relConfig.id) {
      case "romantic":
        relationshipHurdleNote =
          activeShadows[0]?.triggerReason ??
          `Ekspektasi emosional yang belum terucap bersama ${partnerLabel} bisa menguras ruang tenang.`;
        relationshipHoldNote =
          "Tetapkan 15 menit cek kabar tanpa kritik setiap malam agar hubungan Pasangan tetap aman.";
        break;
      case "friends":
        relationshipHurdleNote =
          activeShadows[0]?.triggerReason ??
          `Sungka menolak atau membandingkan ritme dengan ${partnerLabel} sering membuat energi cepat habis.`;
        relationshipHoldNote =
          "Sepakati waktu jeda pribadi dengan jujur agar persahabatan tetap hangat tanpa tekanan.";
        break;
      case "work":
        relationshipHurdleNote =
          activeShadows[0]?.triggerReason ??
          `Batas peran dan ekspektasi kerja dengan ${partnerLabel} berisiko bertumpuk jika tidak dibagi jelas.`;
        relationshipHoldNote =
          "Kunci jam tutup kerja harian dan dokumentasikan pembagian peran secara tertulis.";
        break;
      case "family":
        relationshipHurdleNote =
          activeShadows[0]?.triggerReason ??
          `Perbedaan ritme atau rasa sungkan dengan ${partnerLabel} mudah memicu lelah batin di rumah.`;
        relationshipHoldNote =
          "Jaga nada bicara yang tenang dan beri ruang bernapas 20 menit saat suasana rumah mulai padat.";
        break;
      case "mentor":
        relationshipHurdleNote =
          activeShadows[0]?.triggerReason ??
          `Terlalu banyak target sekaligus dari sesi bersama ${partnerLabel} dapat membuat langkah terasa berat.`;
        relationshipHoldNote =
          "Batasi tindak lanjut pada 1 eksperimen utama per minggu sebelum meminta arahan berikutnya.";
        break;
      case "community":
        relationshipHurdleNote =
          activeShadows[0]?.triggerReason ??
          `Tanggung jawab bersama ${partnerLabel} mudah berat sebelah jika tidak ada giliran istirahat.`;
        relationshipHoldNote =
          "Rotasikan peran koordinasi secara berkala agar seluruh anggota Tim / Komunitas terjaga energinya.";
        break;
      case "custom":
        relationshipHurdleNote =
          activeShadows[0]?.triggerReason ??
          `Ketidakjelasan ritme dalam hubungan ${relConfig.label} bersama ${partnerLabel} bisa menggerus tenaga.`;
        relationshipHoldNote = `Jaga batas aman yang disepakati khusus untuk hubungan ${relConfig.label} agar langkah tetap ringan.`;
        break;
    }
  }

  const noteImpact = computeRecentNotesVecHoldImpact(profile.progressNotes ?? []);
  const finalHurdle =
    noteImpact.latestUnexpected && !hasSync
      ? `Hal tak terduga (${noteImpact.latestUnexpected.title}) — ${relationshipHurdleNote}`
      : noteImpact.latestUnexpected && hasSync
        ? `${relationshipHurdleNote} (Catatan: ${noteImpact.latestUnexpected.title})`
        : relationshipHurdleNote;

  return {
    desireTargetArea: targetAreaKey,
    desireGoal: lowestRec
      ? hasSync
        ? `Menguatkan ${areaTitle} (${lowestRec.score.toFixed(1)}) dalam hubungan ${relConfig.label} bersama ${partnerLabel}.`
        : `Mengangkat ${areaTitle} dari ${lowestRec.score.toFixed(1)} menuju ritme yang lebih lega.`
      : `Menjaga keseimbangan ${areaTitle} agar langkah mingguan tetap terarah.`,
    currentMove: lowestRec?.tip ?? LIFE_AREAS[targetAreaKey].lowSuggestion,
    hurdle: finalHurdle,
    hurdleLevel: targetMetrics.burnoutWarning || noteImpact.drainCount >= 2 ? 3 : 2,
    roomToHoldNote: relationshipHoldNote,
  };
}

export interface SyncRippleAnalysis {
  synergyScore: number;
  baseResonance: number;
  plusPoints: number;
  minusPoints: number;
  ledger: MatchLedgerItem[];
  sharedStrengths: LifeAreaKey[];
  complementaryPairs: Array<{ area: LifeAreaKey; leaderName: string; spread: number }>;
  frictionWatchouts: LifeAreaKey[];
  moveDelta: number;
  holdDelta: number;
  headlineIndonesian: string;
  dynamicsIndonesian: string;
  rippleSummaryIndonesian: string;
}

interface PairParticipant {
  name: string;
  lifeDeck: LifeDeckScores;
  holdScore: number;
  boundariesScore: number;
  moveScore: number;
  desireTargetArea?: LifeAreaKey;
  escapeHabits: string[];
  hasSelectiveEmpathy: boolean;
  hasValidationHunger: boolean;
  hasOverGiving: boolean;
}

function toParticipantFromProfile(p: PotentialKeyProfile): PairParticipant {
  const shadows = computeShadowPatterns(p);
  const moveHold = computeMoveAndHold({ ...p, rippleApplied: false });
  return {
    name: p.name.trim() || "Kamu",
    lifeDeck: p.lifeDeck,
    holdScore: moveHold.effectiveHold,
    boundariesScore: p.branches.SOC?.[2] ?? p.branches.PSY?.[1] ?? p.lifeDeck.PSY,
    moveScore: moveHold.effectiveMove,
    desireTargetArea: p.moveAndHoldStory.desireTargetArea,
    escapeHabits: p.habits.filter((h) => h.active && h.kind === "escape").map((h) => h.id),
    hasSelectiveEmpathy: shadows.find((x) => x.id === "selective_empathy")?.active ?? false,
    hasValidationHunger: shadows.find((x) => x.id === "validation_hunger")?.active ?? false,
    hasOverGiving: shadows.find((x) => x.id === "over_giving")?.active ?? false,
  };
}

function toParticipantFromRipple(person: RipplePerson): PairParticipant {
  const s = person.lifeDeck;
  const hold = clampScore(s.PSY * 0.36 + s.SPI * 0.24 + s.ENV * 0.22 + s.SOC * 0.18);
  const move = clampScore(s.ROL * 0.34 + s.INT * 0.24 + s.BIO * 0.24 + s.FIN * 0.18);
  const escapes = person.escapeHabits ?? [];
  return {
    name: person.name.trim() || "Partner",
    lifeDeck: s,
    holdScore: hold,
    boundariesScore: s.PSY,
    moveScore: move,
    desireTargetArea: person.desireTargetArea,
    escapeHabits: escapes,
    hasSelectiveEmpathy: (s.INT + s.SOC) / 2 >= 6.8 && s.PSY <= 5.4,
    hasValidationHunger: s.ROL >= 6.6 && s.PSY <= 5.4,
    hasOverGiving: escapes.includes("escape_overwork") || (s.SOC >= 7.2 && s.PSY <= 5.2),
  };
}

function evaluatePairMatch(
  a: PairParticipant,
  b: PairParticipant,
  lensConfig: ResolvedRelationshipConfig
): { finalScore: number; base: number; plus: number; minus: number; ledger: MatchLedgerItem[] } {
  // 1. Base Resonance: sum(W_k * max(0, 1 - |s_A - s_B| / 18)) * 100 for [-9, +9]
  let baseRaw = 0;
  for (const k of LIFE_AREA_ORDER) {
    const w = lensConfig.weights[k];
    const diff = Math.abs((a.lifeDeck[k] ?? 6) - (b.lifeDeck[k] ?? 6));
    baseRaw += w * Math.max(0, 1 - diff / 18);
  }
  const base = Math.round(baseRaw * 100);

  const ledger: MatchLedgerItem[] = [];
  let plus = 0;
  let minus = 0;

  // 2. Plus Points
  // + Saling Topang (Mutual Lift, +1.5% per qualifying area, max +12%)
  let liftCount = 0;
  for (const k of LIFE_AREA_ORDER) {
    const sa = a.lifeDeck[k];
    const sb = b.lifeDeck[k];
    if ((sa >= 7 && sb <= 5 && a.holdScore >= 5.5) || (sb >= 7 && sa <= 5 && b.holdScore >= 5.5)) {
      liftCount += 1;
    }
  }
  if (liftCount > 0) {
    const liftPts = Math.min(12, Math.round(liftCount * 1.5));
    plus += liftPts;
    ledger.push({
      id: `lift-${a.name}-${b.name}`,
      sign: "+",
      points: liftPts,
      title: "Saling Topang",
      detail: `${liftCount} area saling mengangkat dengan daya tampung sehat.`,
    });
  }

  // + Visi & Keinginan Searah (Aligned Desire, +6%)
  if (a.desireTargetArea && b.desireTargetArea && a.desireTargetArea === b.desireTargetArea) {
    plus += 6;
    ledger.push({
      id: `desire-${a.name}-${b.name}`,
      sign: "+",
      points: 6,
      title: "Tujuan Searah",
      detail: `Sama-sama memprioritaskan ${LIFE_AREAS[a.desireTargetArea].title}.`,
    });
  }

  // + Jangkar Ketenangan (Emotional Anchor, +5%)
  if ((a.lifeDeck.PSY >= 7.5 && a.boundariesScore >= 7) || (b.lifeDeck.PSY >= 7.5 && b.boundariesScore >= 7)) {
    plus += 5;
    ledger.push({
      id: `anchor-${a.name}-${b.name}`,
      sign: "+",
      points: 5,
      title: "Jangkar Ketenangan",
      detail: "Salah satu cukup stabil untuk meredam gejolak saat berbeda pendapat.",
    });
  }

  // 3. Minus Points
  // - Kuras Energi Sepihak (One-Sided Drain, -8%)
  const oneSided = lensConfig.priorityAreas.some((k) => {
    const sa = a.lifeDeck[k];
    const sb = b.lifeDeck[k];
    const diff = Math.abs(sa - sb);
    if (diff < 4) return false;
    const higher = sa > sb ? a : b;
    return higher.hasOverGiving || higher.boundariesScore < 5;
  });
  if (oneSided) {
    minus += 8;
    ledger.push({
      id: `drain-${a.name}-${b.name}`,
      sign: "-",
      points: 8,
      title: "Kuras Energi Sepihak",
      detail: "Jarak poin lebar dan pihak penopang rentan kelelahan sendiri.",
    });
  }

  // - Kompak di Kebiasaan Buruk (Mutual Enabling, -4% per shared escape habit)
  const sharedEscapes = a.escapeHabits.filter((h) => b.escapeHabits.includes(h));
  if (sharedEscapes.length > 0) {
    const pts = sharedEscapes.length * 4;
    minus += pts;
    ledger.push({
      id: `enabling-${a.name}-${b.name}`,
      sign: "-",
      points: pts,
      title: "Kompak di Kebiasaan Kurang Sehat",
      detail: "Punya pola pelarian yang sama sehingga berisiko saling memaklumi.",
    });
  }

  // - Benturan Sisi Gelap (Shadow Clash)
  if (a.hasValidationHunger && b.hasValidationHunger) {
    minus += 9;
    ledger.push({
      id: `ego-${a.name}-${b.name}`,
      sign: "-",
      points: 9,
      title: "Benturan Ego",
      detail: "Keduanya sama-sama sensitif terhadap kritik saat ego sedang tinggi.",
    });
  }
  if (
    (a.hasSelectiveEmpathy && b.hasOverGiving) ||
    (b.hasSelectiveEmpathy && a.hasOverGiving)
  ) {
    minus += 10;
    ledger.push({
      id: `trap-${a.name}-${b.name}`,
      sign: "-",
      points: 10,
      title: "Jebakan Memberi Berlebih",
      detail: "Pola peka-strategis bertemu kecenderungan terlalu mengiyakan.",
    });
  }

  // - Titik Rawan Bersama (Shared Blindspot, -5%)
  const blindspots = lensConfig.priorityAreas.filter((k) => a.lifeDeck[k] <= 4 && b.lifeDeck[k] <= 4);
  if (blindspots.length > 0) {
    minus += 5;
    ledger.push({
      id: `blindspot-${a.name}-${b.name}`,
      sign: "-",
      points: 5,
      title: "Titik Rawan Bersama",
      detail: `Sama-sama rendah di ${LIFE_AREAS[blindspots[0]].title}.`,
    });
  }

  const finalScore = Math.min(98, Math.max(15, Math.round(base + plus - minus)));
  return { finalScore, base, plus, minus, ledger };
}

/**
 * Multi-person Sync & Ripple Match + Plus/Minus Ledger + Ripple Effect (1 to 8 people)
 */
export function computeSyncAndRipple(
  userProfile: PotentialKeyProfile,
  companions: RipplePerson[],
  participantCount: number,
  lens: RelationshipLens
): SyncRippleAnalysis {
  const safeCount = Math.min(8, Math.max(1, Math.round(participantCount)));
  const userP = toParticipantFromProfile(userProfile);
  const neededCompanions = safeCount === 1 ? 0 : safeCount - 1;
  const partnerPs = companions.slice(0, neededCompanions).map(toParticipantFromRipple);

  if (safeCount === 1 || partnerPs.length === 0) {
    return {
      synergyScore: 0,
      baseResonance: 0,
      plusPoints: 0,
      minusPoints: 0,
      ledger: [],
      sharedStrengths: [],
      complementaryPairs: [],
      frictionWatchouts: [],
      moveDelta: 0,
      holdDelta: 0,
      headlineIndonesian:
        safeCount === 1
          ? `Mode Individu · ${userP.name}`
          : `Sync ${safeCount} Orang Belum Aktif`,
      dynamicsIndonesian:
        safeCount === 1
          ? "Menampilkan peta potensi individu secara mandiri tanpa overlay rekan."
          : "Undang rekan lewat Room Sync atau tempel Kode ARC untuk mengaktifkan perbandingan.",
      rippleSummaryIndonesian: "Belum ada efek riak karena fokus masih individu.",
    };
  }

  const activeGroup = [userP, ...partnerPs];
  const lensConfig = resolveRelationshipConfig(
    lens,
    userProfile.customRelationshipLabel,
    userProfile.customRelationshipAreas
  );

  const sharedStrengths: LifeAreaKey[] = [];
  const complementaryPairs: Array<{ area: LifeAreaKey; leaderName: string; spread: number }> = [];
  const frictionWatchouts: LifeAreaKey[] = [];

  for (const area of LIFE_AREA_ORDER) {
    const vals = activeGroup.map((p) => p.lifeDeck[area] ?? 6);
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    const minVal = Math.min(...vals);
    const maxVal = Math.max(...vals);
    const spread = Math.round((maxVal - minVal) * 10) / 10;

    if (minVal >= 6.4) sharedStrengths.push(area);
    if (spread >= 1.6 && maxVal >= 6.8) {
      const leaderIdx = vals.indexOf(maxVal);
      complementaryPairs.push({
        area,
        leaderName: activeGroup[leaderIdx]?.name ?? "Rekan",
        spread,
      });
    }
    if (avg < 5.6 || (spread >= 2.6 && lensConfig.priorityAreas.includes(area))) {
      frictionWatchouts.push(area);
    }
  }

  let synergyScore = 0;
  let baseResonance = 0;
  let plusPoints = 0;
  let minusPoints = 0;
  let ledger: MatchLedgerItem[] = [];

  if (safeCount === 2 || partnerPs.length < 2) {
    const pairAB = evaluatePairMatch(userP, partnerPs[0], lensConfig);
    synergyScore = pairAB.finalScore;
    baseResonance = pairAB.base;
    plusPoints = pairAB.plus;
    minusPoints = pairAB.minus;
    ledger = pairAB.ledger;
  } else {
    const allPairMatches: Array<ReturnType<typeof evaluatePairMatch>> = [];
    const userPairLedger: MatchLedgerItem[] = [];
    for (let i = 0; i < activeGroup.length; i++) {
      for (let j = i + 1; j < activeGroup.length; j++) {
        const res = evaluatePairMatch(activeGroup[i], activeGroup[j], lensConfig);
        allPairMatches.push(res);
        if (i === 0) {
          userPairLedger.push(...res.ledger);
        }
      }
    }

    const totalPairs = Math.max(1, allPairMatches.length);
    baseResonance = Math.round(
      allPairMatches.reduce((sum, m) => sum + m.base, 0) / totalPairs
    );
    const pairAvg = Math.round(
      allPairMatches.reduce((sum, m) => sum + m.finalScore, 0) / totalPairs
    );

    const groupLedger: MatchLedgerItem[] = [];
    let groupPlus = 0;
    let groupMinus = 0;

    // + Formasi Lengkap: minimal 7 area covered >= 7 by at least one person
    const coveredAreas = LIFE_AREA_ORDER.filter((k) =>
      activeGroup.some((p) => p.lifeDeck[k] >= 7)
    ).length;
    if (coveredAreas >= 7) {
      groupPlus += 6;
      groupLedger.push({
        id: "group-coverage",
        sign: "+",
        points: 6,
        title: "Formasi Lengkap",
        detail: `${coveredAreas} area dikuasai minimal satu orang dalam lingkaran.`,
      });
    }

    // + Penengah Alami: two people clash >= 4 points, another has PSY >= 7 & SOC >= 7
    const hasNaturalBridge = activeGroup.some((bridge, idx) => {
      if (bridge.lifeDeck.PSY < 7 || bridge.lifeDeck.SOC < 7) return false;
      const others = activeGroup.filter((_, i) => i !== idx);
      for (let aIdx = 0; aIdx < others.length; aIdx++) {
        for (let bIdx = aIdx + 1; bIdx < others.length; bIdx++) {
          if (
            LIFE_AREA_ORDER.some(
              (k) => Math.abs(others[aIdx].lifeDeck[k] - others[bIdx].lifeDeck[k]) >= 4
            )
          ) {
            return true;
          }
        }
      }
      return false;
    });
    if (hasNaturalBridge) {
      groupPlus += 5;
      groupLedger.push({
        id: "group-bridge",
        sign: "+",
        points: 5,
        title: "Penengah Alami",
        detail: "Ada figur stabil yang menjembatani perbedaan tajam.",
      });
    }

    // - Risiko Ketimpangan / Koalisi (-8%)
    const hasHighPair = allPairMatches.some((m) => m.finalScore > 80);
    const hasLowPair = allPairMatches.some((m) => m.finalScore < 50);
    if (hasHighPair && hasLowPair) {
      groupMinus += 8;
      groupLedger.push({
        id: "group-coalition",
        sign: "-",
        points: 8,
        title: "Risiko Ketimpangan Ritme",
        detail: "Ada pasangan yang sangat klop sementara sebagian lain terasa berjarak.",
      });
    }

    // - Kapasitas Kolektif Penuh (-7%)
    if (activeGroup.every((p) => p.holdScore < 5)) {
      groupMinus += 7;
      groupLedger.push({
        id: "group-overload",
        sign: "-",
        points: 7,
        title: "Kapasitas Kolektif Penuh",
        detail: "Semua pihak sedang memiliki ruang tampung tipis.",
      });
    }

    ledger = [...groupLedger, ...userPairLedger].slice(0, 5);
    plusPoints = groupPlus + Math.round(allPairMatches.reduce((s, m) => s + m.plus, 0) / totalPairs);
    minusPoints = groupMinus + Math.round(allPairMatches.reduce((s, m) => s + m.minus, 0) / totalPairs);
    synergyScore = Math.min(98, Math.max(15, pairAvg + groupPlus - groupMinus));
  }

  // Exact Ripple Formulas onto User A
  const avgPartnerMove =
    partnerPs.reduce((s, p) => s + p.moveScore, 0) / Math.max(1, partnerPs.length);
  const avgPartnerPsy =
    partnerPs.reduce((s, p) => s + p.lifeDeck.PSY, 0) / Math.max(1, partnerPs.length);
  const avgPartnerSoc =
    partnerPs.reduce((s, p) => s + p.lifeDeck.SOC, 0) / Math.max(1, partnerPs.length);

  const alignedDesire = partnerPs.some(
    (p) => p.desireTargetArea && userP.desireTargetArea && p.desireTargetArea === userP.desireTargetArea
  );
  const mutualAvoidance =
    userP.escapeHabits.includes("escape_avoid") &&
    partnerPs.some((p) => p.escapeHabits.includes("escape_avoid"))
      ? 1
      : 0;
  const shadowClashCount = ledger.filter(
    (item) => (item.sign === "-" && item.id.includes("ego")) || item.id.includes("trap")
  ).length;

  const moveDeltaRaw =
    0.25 * Math.max(0, avgPartnerMove - userP.moveScore) +
    (alignedDesire ? 0.3 : 0) -
    0.35 * mutualAvoidance;
  const holdDeltaRaw =
    0.3 * ((avgPartnerPsy + avgPartnerSoc) / 2 - 5) -
    0.4 * shadowClashCount -
    0.35 * Math.max(0, 5 - userP.boundariesScore);

  const moveDelta = Math.round(Math.max(-1.5, Math.min(1.5, moveDeltaRaw)) * 10) / 10;
  const holdDelta = Math.round(Math.max(-1.5, Math.min(1.5, holdDeltaRaw)) * 10) / 10;

  const names =
    activeGroup.length <= 3
      ? activeGroup.map((p) => p.name).join(" & ")
      : `${activeGroup.slice(0, 2).map((p) => p.name).join(", ")} + ${activeGroup.length - 2} rekan`;
  const topShared = sharedStrengths[0] ? LIFE_AREAS[sharedStrengths[0]].title : null;
  const topComplement = complementaryPairs[0]
    ? `${LIFE_AREAS[complementaryPairs[0].area].title} (ditopang ${complementaryPairs[0].leaderName})`
    : null;
  const topWatch = frictionWatchouts[0] ? LIFE_AREAS[frictionWatchouts[0]].title : null;

  const headlineIndonesian =
    synergyScore >= 76
      ? `Ritme ${lensConfig.label} (${names}) saling menguatkan`
      : synergyScore >= 60
        ? `Dinamika ${lensConfig.label} (${names}) saling mengisi seimbang`
        : `Perlu penyesuaian ritme ${lensConfig.label} (${names})`;

  const dynamicsParts: string[] = [];
  if (topShared) dynamicsParts.push(`Titik temu kuat di ${topShared}.`);
  if (topComplement) dynamicsParts.push(`Saling melengkapi di ${topComplement}.`);
  if (topWatch) dynamicsParts.push(`Perlu jaga area ${topWatch}.`);
  if (dynamicsParts.length === 0) dynamicsParts.push("Ritme cukup rata dan tenang.");

  const rippleSummaryIndonesian = `Dampak dalam hubungan ${lensConfig.label}: Daya Gerak ${moveDelta >= 0 ? "+" : ""}${moveDelta}, Ruang Tampung ${holdDelta >= 0 ? "+" : ""}${holdDelta}.`;

  return {
    synergyScore,
    baseResonance,
    plusPoints,
    minusPoints,
    ledger,
    sharedStrengths,
    complementaryPairs,
    frictionWatchouts,
    moveDelta,
    holdDelta,
    headlineIndonesian,
    dynamicsIndonesian: dynamicsParts.join(" "),
    rippleSummaryIndonesian,
  };
}

export function simulateDeviceSync(profile: PotentialKeyProfile): PotentialKeyProfile {
  const nextExpert = { ...profile.expertSync, enabled: true };
  const d = profile.smartDevices;

  if (d.wearable) {
    nextExpert.sleepHours = 7.6;
    nextExpert.sleepConsistency = 8;
    nextExpert.stepsPerDay = 8400;
    nextExpert.workoutMinutes = 35;
    nextExpert.restingHr = 61;
    nextExpert.hrvMs = 64;
  }
  if (d.scale) {
    const baseWeight = nextExpert.weightKg ?? 65;
    nextExpert.weightKg = Math.round((baseWeight - 0.3) * 10) / 10;
    nextExpert.bodyFatPct = 18.5;
  }
  if (d.heightMeter) {
    nextExpert.heightCm = nextExpert.heightCm ?? 170;
  }
  if (d.smartLamp) {
    nextExpert.roomKelvin = 3800;
    nextExpert.roomLux = 420;
  }
  if (d.envSensor) {
    nextExpert.roomAqi = 24;
    nextExpert.roomTempC = 23.5;
    nextExpert.roomDb = 38;
  }

  return recalculateProfile({
    ...profile,
    expertSync: nextExpert,
  });
}

export function classifyCustomHabitText(rawLabel: string): {
  kind: "ritual" | "escape";
  area: LifeAreaKey;
  reason: string;
} {
  const text = rawLabel.toLowerCase().trim();

  const escapeCues = [
    "begadang",
    "tidur larut",
    "telat tidur",
    "kurang tidur",
    "scroll",
    "scrolling",
    "doomscroll",
    "medsos",
    "sosmed",
    "tiktok",
    "instagram",
    "reels",
    "junk food",
    "fast food",
    "gorengan",
    "gula",
    "boba",
    "minuman manis",
    "rokok",
    "merokok",
    "vape",
    "malas",
    "mager",
    "nunda",
    "menunda",
    "prokrastinasi",
    "boros",
    "impulsif",
    "checkout",
    "paylater",
    "utang",
    "hutang",
    "judi",
    "slot",
    "overthink",
    "overthinking",
    "cemas",
    "marah",
    "emosi",
    "gosip",
    "toxic",
    "berantakan",
    "kotor",
    "skip makan",
    "telat makan",
    "kopi berlebihan",
    "kafein",
    "game seharian",
    "binge",
    "maraton",
    "skip",
    "lupa",
    "lewatkan",
    "kecanduan",
  ];

  const ritualCues = [
    "olahraga",
    "lari",
    "jogging",
    "gym",
    "workout",
    "push up",
    "yoga",
    "pilates",
    "jalan kaki",
    "stretching",
    "tidur cukup",
    "tidur awal",
    "minum air",
    "hidrasi",
    "sayur",
    "buah",
    "protein",
    "sehat",
    "jurnal",
    "journaling",
    "meditasi",
    "napas",
    "breathing",
    "syukur",
    "grateful",
    "doa",
    "berdoa",
    "ibadah",
    "sholat",
    "salat",
    "ngaji",
    "quran",
    "hening",
    "baca",
    "membaca",
    "buku",
    "belajar",
    "kursus",
    "latihan",
    "catat",
    "rapikan",
    "bersih",
    "beres",
    "declutter",
    "nabung",
    "menabung",
    "investasi",
    "anggaran",
    "budget",
    "fokus",
    "deep work",
    "pomodoro",
    "tepat waktu",
    "selesai",
    "telepon",
    "ngobrol",
    "silaturahmi",
    "kumpul",
    "musik",
    "gambar",
    "melukis",
    "desain",
    "foto",
    "nulis",
    "menulis",
    "kreatif",
    "apresiasi",
  ];

  let escapeScore = 0;
  let ritualScore = 0;
  for (const cue of escapeCues) {
    if (text.includes(cue)) escapeScore += 1;
  }
  for (const cue of ritualCues) {
    if (text.includes(cue)) ritualScore += 1;
  }

  const kind: "ritual" | "escape" = escapeScore > ritualScore ? "escape" : "ritual";

  const areaRules: Array<{ area: LifeAreaKey; label: string; cues: string[]; strongCues?: string[] }> = [
    {
      area: "FIN",
      label: "Finansial & Nilai",
      strongCues: ["menabung", "nabung", "anggaran", "budget", "belanja impulsif", "paylater", "utang", "hutang", "keuangan"],
      cues: [
        "uang",
        "duit",
        "nabung",
        "tabung",
        "menabung",
        "belanja",
        "boros",
        "impulsif",
        "checkout",
        "budget",
        "anggaran",
        "invest",
        "gaji",
        "jajan",
        "paylater",
        "utang",
        "hutang",
        "keuangan",
        "catat pengeluaran",
      ],
    },
    {
      area: "BIO",
      label: "Ritme Tubuh",
      strongCues: ["begadang", "kurang tidur", "tidur malam", "olahraga", "jogging", "gym", "workout", "rokok", "vape", "jam 2 pagi", "dini hari"],
      cues: [
        "tidur",
        "begadang",
        "olahraga",
        "lari",
        "jogging",
        "gym",
        "workout",
        "jalan kaki",
        "makan",
        "minum",
        "air",
        "vitamin",
        "kopi",
        "kafein",
        "rokok",
        "vape",
        "gula",
        "junk food",
        "gorengan",
        "stretching",
        "yoga",
        "sehat",
        "fisik",
        "mager",
      ],
    },
    {
      area: "ENV",
      label: "Ruang & Alam",
      strongCues: ["kamar", "meja kerja", "declutter", "berantakan"],
      cues: [
        "kamar",
        "meja",
        "rumah",
        "kos",
        "rapikan",
        "beres",
        "bersih",
        "declutter",
        "cuci",
        "sampah",
        "lampu",
        "udara",
        "tanaman",
        "ruang",
        "berantakan",
        "kotor",
        "alam",
        "taman",
      ],
    },
    {
      area: "SPI",
      label: "Nilai & Makna",
      strongCues: ["berdoa", "ibadah", "sholat", "salat", "ngaji", "syukur"],
      cues: [
        "doa",
        "berdoa",
        "ibadah",
        "sholat",
        "salat",
        "ngaji",
        "quran",
        "dzikir",
        "gereja",
        "syukur",
        "hening",
        "makna",
        "niat",
        "sedekah",
        "ikhlas",
        "refleksi pagi",
      ],
    },
    {
      area: "SOC",
      label: "Keluarga & Teman",
      strongCues: ["keluarga", "sahabat", "pasangan", "silaturahmi"],
      cues: [
        "teman",
        "sahabat",
        "keluarga",
        "ortu",
        "orang tua",
        "ibu",
        "ayah",
        "pasangan",
        "pacar",
        "ngobrol",
        "telepon",
        "chat",
        "nongkrong",
        "silaturahmi",
        "gosip",
        "dengar",
        "komunitas",
      ],
    },
    {
      area: "INT",
      label: "Akal & Fokus",
      strongCues: ["baca buku", "belajar", "riset", "deep work"],
      cues: [
        "baca",
        "buku",
        "belajar",
        "kursus",
        "riset",
        "coding",
        "analisa",
        "catatan",
        "podcast",
        "artikel",
        "otak",
        "skill",
        "bahasa",
        "belajar baru",
      ],
    },
    {
      area: "AEX",
      label: "Indra & Kreasi",
      strongCues: ["melukis", "desain", "sketsa", "kreatif"],
      cues: [
        "musik",
        "lagu",
        "gambar",
        "lukis",
        "desain",
        "foto",
        "nulis",
        "menulis",
        "kreatif",
        "seni",
        "estetik",
        "sketsa",
        "film",
        "gitar",
        "piano",
      ],
    },
    {
      area: "ROL",
      label: "Karya & Peran",
      strongCues: ["deadline", "prokrastinasi", "skripsi", "proyek"],
      cues: [
        "kerja",
        "kantor",
        "tugas",
        "kuliah",
        "skripsi",
        "proyek",
        "project",
        "klien",
        "meeting",
        "rapat",
        "deadline",
        "nunda",
        "menunda",
        "prokrastinasi",
        "fokus",
        "deep work",
        "pomodoro",
        "to-do",
      ],
    },
    {
      area: "PSY",
      label: "Hati & Pikiran",
      strongCues: ["overthink", "cemas", "jurnal", "journaling", "meditasi"],
      cues: [
        "scroll",
        "doomscroll",
        "medsos",
        "sosmed",
        "tiktok",
        "instagram",
        "jurnal",
        "journaling",
        "meditasi",
        "napas",
        "overthink",
        "cemas",
        "stres",
        "emosi",
        "marah",
        "tenang",
        "pikiran",
        "hati",
        "mood",
      ],
    },
  ];

  let bestArea: LifeAreaKey = kind === "escape" ? "PSY" : "BIO";
  let bestLabel = kind === "escape" ? "Hati & Pikiran" : "Ritme Tubuh";
  let bestHits = 0;

  for (const rule of areaRules) {
    let hits = 0;
    for (const cue of rule.cues) {
      if (text.includes(cue)) hits += 1;
    }
    for (const sc of rule.strongCues ?? []) {
      if (text.includes(sc)) hits += 2;
    }
    if (hits > bestHits) {
      bestHits = hits;
      bestArea = rule.area;
      bestLabel = rule.label;
    }
  }

  const kindText =
    kind === "ritual" ? "Ritme Pembina Energi (+)" : "Pola Penguras / Pelarian (-)";

  return {
    kind,
    area: bestArea,
    reason: `Terdeteksi sebagai ${kindText} pada aspek ${bestArea} · ${bestLabel}.`,
  };
}

export function encodeShareCode(profile: PotentialKeyProfile): string {
  const compact = {
    v: 2,
    c: profile.syncCode || "ARC-KEY",
    n: profile.name.trim() || "Explorer",
    d: profile.lifeDeck,
  };
  const json = JSON.stringify(compact);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return `arc1:${btoa(binary)}`;
}

export function decodeShareCode(
  code: string
): { name: string; lifeDeck: LifeDeckScores; syncCode?: string } | null {
  try {
    const trimmed = code.trim();
    if (!trimmed) return null;

    // Recognize short ARC codes (ARC-USERNAME-CODE or legacy ARC-7K9M2) deterministically offline
    const namedArcMatch = trimmed.match(/^ARC-([A-Z0-9]{2,12})-([A-Z0-9]{3,10})$/i);
    if (namedArcMatch) {
      const upper = trimmed.toUpperCase();
      const rawUser = namedArcMatch[1];
      const formattedUser =
        rawUser === "USER"
          ? "Rekan"
          : rawUser.charAt(0).toUpperCase() + rawUser.slice(1).toLowerCase();
      let hash = 0;
      for (let i = 0; i < upper.length; i++) {
        hash = (hash * 31 + upper.charCodeAt(i)) >>> 0;
      }
      const preset = COMPANION_PRESETS[hash % COMPANION_PRESETS.length];
      return {
        name: formattedUser,
        lifeDeck: { ...(preset?.lifeDeck ?? DEFAULT_LIFE_DECK) },
        syncCode: upper,
      };
    }

    if (/^ARC-[A-Z0-9]{3,8}$/i.test(trimmed)) {
      const upper = trimmed.toUpperCase();
      let hash = 0;
      for (let i = 0; i < upper.length; i++) {
        hash = (hash * 31 + upper.charCodeAt(i)) >>> 0;
      }
      const preset = COMPANION_PRESETS[hash % COMPANION_PRESETS.length];
      return {
        name: preset ? `${preset.name} (${upper})` : `Rekan ${upper}`,
        lifeDeck: { ...(preset?.lifeDeck ?? DEFAULT_LIFE_DECK) },
        syncCode: upper,
      };
    }

    let base64 = "";
    if (trimmed.startsWith("arc1:")) {
      base64 = trimmed.slice(5);
    } else if (trimmed.startsWith("pk1:") || trimmed.startsWith("PK2:")) {
      base64 = trimmed.slice(4);
    } else {
      return null;
    }

    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as {
      v?: number;
      c?: string;
      n?: string;
      d?: Partial<LifeDeckScores>;
    };
    if (parsed.v !== 2 || !parsed.d) return null;

    const rawDeck = parsed.d as Record<string, unknown>;
    const lifeDeck = {} as LifeDeckScores;
    for (const key of LIFE_AREA_ORDER) {
      const candidate =
        key === "PSY" && rawDeck.PSY === undefined && rawDeck.MEN !== undefined
          ? rawDeck.MEN
          : key === "BIO" && rawDeck.BIO === undefined && rawDeck.PHY !== undefined
            ? rawDeck.PHY
            : rawDeck[key];
      const val = Number(candidate ?? 6);
      lifeDeck[key] = clampScore(val);
    }
    return {
      name: typeof parsed.n === "string" && parsed.n.trim() ? parsed.n.trim() : "Teman",
      lifeDeck,
      syncCode: typeof parsed.c === "string" ? parsed.c : undefined,
    };
  } catch {
    return null;
  }
}
