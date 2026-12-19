import test from "node:test";
import assert from "node:assert/strict";
import {
  ACTION_DRIVERS,
  CARD_SAMPLES,
  COMPANION_PRESETS,
  CONTAINER_MEASURES,
  INNER_STATES,
  LIFE_AREAS,
  LIFE_AREA_ORDER,
  NAVAX_PAIR_ARCHETYPES,
  NAVAX_SPECIAL_ARCHETYPES,
  RELATIONSHIP_LENSES,
  createInitialProfile,
  withUpdatedArcUsername,
} from "./lifeAreas.ts";
import {
  buildRelationshipActionPlanDraft,
  clampScore,
  classifyCustomHabitText,
  computeActionTriangulation,
  computeAreaScore,
  computeAreaSummaryBreakdown,
  computeDynamicActionDelta,
  computeSecondaryActionDeltas,
  computeSecondaryActionImpacts,
  computeEnergyStyle,
  computeEnrichedLabels,
  computeInnerStatesSemu,
  computeMoveAndHold,
  computePerAreaRippleShifts,
  computePostSynergyTargetMetrics,
  computeProteinTarget,
  computeShadowPatterns,
  computeSyncAndRipple,
  computeTable33Breakdown,
  decodeShareCode,
  encodeShareCode,
  getAxisSemuBreakdown,
  normalizeExpertBranches,
  recalculateProfile,
  resolveRelationshipConfig,
  simulateDeviceSync,
  toggleInnerStateSelection,
  inferInnerStatesFromText,
} from "./engine.ts";
import {
  buildCompactCodeLabel,
  formatCardNameplate,
  generateBarcodeStripes,
  generateSyncMatrix,
} from "./barcode.ts";
import {
  hashArcSecret,
  isStrongPbkdf2Hash,
  isValidArcCodeFormat,
  isValidArcPin,
  isValidRecoveryEmail,
  maskRecoveryEmail,
  normalizeArcCode,
  sanitizePinDigits,
  stripAllArcSecrets,
  stripPlaintextRecoveryEmail,
  verifyArcSecret,
} from "./arcSecurity.ts";

test("weighted branch formula follows D_k = (1 - n/9)*base + (n/9)*avg(branches)", () => {
  const score3 = computeAreaScore(6, { 0: 9, 1: 9, 2: 9 }, 0);
  assert.equal(score3, 7);

  const all9: Record<number, number> = { 0: 9, 1: 9, 2: 9, 3: 9, 4: 9, 5: 9, 6: 9, 7: 9, 8: 9 };
  const score9 = computeAreaScore(3, all9, 0);
  assert.equal(score9, 9);
});

test("protein target calculates 1.6g per kg cleanly", () => {
  assert.equal(computeProteinTarget(65), 104);
  assert.equal(computeProteinTarget(75), 120);
});

test("Expert Sync Dominant Cap prevents double-counting BIO escape penalty", () => {
  const withoutExpert = createInitialProfile();
  assert.equal(withoutExpert.baseLifeDeck.BIO, 0);
  withoutExpert.baseLifeDeck.BIO = 6;
  withoutExpert.habits = withoutExpert.habits.map((h) =>
    h.id === "escape_doomscroll" ? { ...h, active: true } : h
  );
  const resNoExpert = recalculateProfile(withoutExpert);

  const withExpert = createInitialProfile();
  withExpert.baseLifeDeck.BIO = 6;
  withExpert.expertSync.enabled = true;
  withExpert.habits = withExpert.habits.map((h) =>
    h.id === "escape_doomscroll" ? { ...h, active: true } : h
  );
  const resExpert = recalculateProfile(withExpert);

  assert.ok(resNoExpert.lifeDeck.BIO < 6);
  assert.ok(resExpert.lifeDeck.BIO >= 6);
});

test("Shadow Patterns detector triggers read-only signals from imbalances", () => {
  const profile = createInitialProfile();
  profile.baseLifeDeck.ROL = 8.2;
  profile.baseLifeDeck.PSY = 4.2;
  const updated = recalculateProfile(profile);
  const shadows = computeShadowPatterns(updated);
  const validation = shadows.find((s) => s.id === "validation_hunger");
  assert.equal(validation?.active, true);
});

test("Expert & Smart Sync normalizes real-world metrics and updates Navax + Key Card style", () => {
  const profile = createInitialProfile();
  profile.name = "Arif";
  profile.smartDevices.wearable = true;
  profile.smartDevices.envSensor = true;
  const synced = simulateDeviceSync(profile);

  assert.equal(synced.expertSync.enabled, true);
  assert.ok(synced.lifeDeck.BIO > 0);
  assert.ok(synced.lifeDeck.ENV > 0);
  assert.ok(synced.keyCardStyle.frame.length > 0);
});

test("Move & Room to Hold shows two-way effect between Base and Effective scores", () => {
  const profile = createInitialProfile();
  profile.baseLifeDeck.ROL = 8.5;
  profile.baseLifeDeck.INT = 8.0;
  profile.baseLifeDeck.PSY = 3.5;
  profile.baseLifeDeck.SPI = 3.5;
  profile.moveAndHoldStory.hurdle = "Banyak rapat mendadak";
  profile.moveAndHoldStory.hurdleLevel = 3;
  const updated = recalculateProfile(profile);
  const metrics = computeMoveAndHold(updated);

  assert.ok(metrics.pressureToHold > 0);
  assert.ok(metrics.effectiveHold < metrics.baseHold);
  assert.equal(metrics.burnoutWarning, true);
});

test("Initial profile defaults to Personal (1-person) mode with no pre-seeded companions", () => {
  const initial = recalculateProfile(createInitialProfile());
  assert.equal(initial.rippleCount, 1);
  assert.equal(initial.ripplePeople.length, 0);

  const inactiveTwo = computeSyncAndRipple(initial, initial.ripplePeople, 2, "romantic");
  assert.equal(inactiveTwo.synergyScore, 0);
  assert.equal(inactiveTwo.ledger.length, 0);

  const solo = computeSyncAndRipple(initial, initial.ripplePeople, 1, "romantic");
  assert.equal(solo.synergyScore, 0);
  assert.ok(solo.headlineIndonesian.includes("Individu"));
});

test("Sync & Ripple supports 2-person and 3-person flows with Plus/Minus Ledger and Ripple delta", () => {
  const companions = COMPANION_PRESETS.slice(0, 2).map((p) => ({ ...p, isSynced: true }));
  const profile = recalculateProfile({
    ...createInitialProfile(),
    ripplePeople: companions,
  });
  const two = computeSyncAndRipple(profile, profile.ripplePeople, 2, "romantic");
  const three = computeSyncAndRipple(profile, profile.ripplePeople, 3, "work");
  const eight = computeSyncAndRipple(profile, profile.ripplePeople, 8, "work");

  assert.ok(two.synergyScore >= 15 && two.synergyScore <= 98);
  assert.ok(Array.isArray(two.ledger));
  assert.ok(three.synergyScore >= 15 && three.synergyScore <= 98);
  assert.ok(eight.synergyScore >= 15 && eight.synergyScore <= 98);
  assert.notEqual(two.synergyScore, three.synergyScore);
});

test("Post-Synergy Move & Room to Hold computes distinct views for self, partner_b, and combined", () => {
  const companions = COMPANION_PRESETS.slice(0, 2).map((p) => ({ ...p, isSynced: true }));
  const profile = recalculateProfile({
    ...createInitialProfile(),
    name: "Raka",
    rippleApplied: true,
    rippleCount: 2,
    ripplePeople: companions,
  });
  const sync = computeSyncAndRipple(profile, profile.ripplePeople, 2, "romantic");

  const selfView = computePostSynergyTargetMetrics(profile, "self", sync);
  const partnerView = computePostSynergyTargetMetrics(profile, "partner_b", sync);
  const combinedView = computePostSynergyTargetMetrics(profile, "combined", sync);

  assert.equal(selfView.targetName, "Raka");
  assert.equal(partnerView.targetName, profile.ripplePeople[0].name);
  assert.ok(combinedView.targetName.startsWith("Bersama"));
  assert.ok(combinedView.recommendations.length === 3);
});

test("Energy style [I]:[B]:[E] produces 33% each when balanced and totals 100% when skewed", () => {
  const profile = recalculateProfile(createInitialProfile());
  const energy = computeEnergyStyle(profile.lifeDeck);
  assert.equal(energy.innerPct, 33);
  assert.equal(energy.bridgePct, 33);
  assert.equal(energy.externalPct, 33);

  profile.baseLifeDeck.ROL = 9;
  profile.baseLifeDeck.INT = 9;
  profile.baseLifeDeck.BIO = 2;
  const skewed = recalculateProfile(profile);
  const skewedEnergy = computeEnergyStyle(skewed.lifeDeck);
  assert.equal(skewedEnergy.innerPct + skewedEnergy.bridgePct + skewedEnergy.externalPct, 100);
  const tri = computeActionTriangulation(skewed);
  assert.ok(tri.gap > 0);
});

test("Key Card nameplate splits 2+ word names into 2 lines and abbreviates long multi-word names", () => {
  const single = formatCardNameplate("Nico");
  assert.deepEqual(single, { lines: ["Nico"], isTwoLine: false });

  const twoWords = formatCardNameplate("Unc. John");
  assert.deepEqual(twoWords, { lines: ["Unc.", "John"], isTwoLine: true });

  const threeWords = formatCardNameplate("Raka Pratama Putra");
  assert.deepEqual(threeWords, { lines: ["Raka", "P. P."], isTwoLine: true });
});

test("Share code round-trip preserves name & scores and barcode helpers generate deterministic matrices", () => {
  const profile = recalculateProfile({ ...createInitialProfile(), name: "Sinta" });
  const code = encodeShareCode(profile);
  assert.ok(code.startsWith("arc1:"));
  const decoded = decodeShareCode(code);
  assert.equal(decoded?.name, "Sinta");
  assert.equal(decoded?.lifeDeck.BIO, profile.lifeDeck.BIO);

  // Backwards compatibility with legacy pk1 and PK2 codes
  const legacyPk1 = decodeShareCode("pk1:" + code.slice(5));
  assert.equal(legacyPk1?.name, "Sinta");

  const legacyDecoded = decodeShareCode("PK2:" + code.slice(5));
  assert.equal(legacyDecoded?.name, "Sinta");

  // Direct recognition of short ARC- codes
  const shortDecoded = decodeShareCode("ARC-7K9M2");
  assert.ok(shortDecoded && shortDecoded.name.length > 0);

  const namedDecoded = decodeShareCode("ARC-RAKA-7K9M2");
  assert.equal(namedDecoded?.name, "Raka");
  assert.equal(namedDecoded?.syncCode, "ARC-RAKA-7K9M2");

  const label = buildCompactCodeLabel(code, profile.syncCode);
  assert.match(label, /^ARC-[A-Z0-9]+-[A-Z0-9]+$/);
  assert.equal(label, profile.syncCode);

  const matrix = generateSyncMatrix(code, 15);
  assert.equal(matrix.length, 15);
  assert.equal(matrix[0].length, 15);

  const stripes = generateBarcodeStripes(code, 42);
  assert.equal(stripes.length, 42);

  // Legacy share payload with "PHY" and "MEN" keys migrates to "BIO" and "PSY"
  const legacyPayload = JSON.stringify({
    v: 2,
    c: "ARC-LAMA-1234",
    n: "Lama",
    d: { PHY: 7, MEN: 8.3, SPI: 6, INT: 6, AEX: 6, SOC: 6, ROL: 6, FIN: 6, ENV: 6 },
  });
  const legacyBytes = new TextEncoder().encode(legacyPayload);
  let legacyBin = "";
  for (const b of legacyBytes) legacyBin += String.fromCharCode(b);
  const migratedDecoded = decodeShareCode(`arc1:${btoa(legacyBin)}`);
  assert.equal(migratedDecoded?.name, "Lama");
  assert.equal(migratedDecoded?.lifeDeck.BIO, 7);
  assert.equal(migratedDecoded?.lifeDeck.PSY, 8.3);
});

test("Table 3.3 computes all 9 Action Drivers and Container Measures while locking HAB to Step 1", () => {
  const base = recalculateProfile(createInitialProfile());
  const defaultBreakdown = computeTable33Breakdown(base);
  assert.equal(Object.keys(defaultBreakdown.drivers).length, 9);
  assert.equal(Object.keys(defaultBreakdown.measures).length, 9);
  assert.equal(defaultBreakdown.measures.HAB, defaultBreakdown.habitsCycleScore);

  const tuned = {
    ...base,
    actionDrivers: { DES: 8.5, FOC: 8.5, ACT: 8.5 },
    containerMeasures: { CAP: 8.0, BND: 8.0, HAB: 1.0 }, // HAB override must stay locked to Step 1
  };
  const tunedBreakdown = computeTable33Breakdown(tuned);
  assert.equal(tunedBreakdown.drivers.DES, 8.5);
  assert.equal(tunedBreakdown.measures.CAP, 8.0);
  assert.equal(tunedBreakdown.measures.HAB, defaultBreakdown.habitsCycleScore);

  const tunedMoveHold = computeMoveAndHold(tuned);
  const baseMoveHold = computeMoveAndHold(base);
  assert.ok(tunedMoveHold.baseMove > baseMoveHold.baseMove);
  assert.ok(tunedMoveHold.baseHold > baseMoveHold.baseHold);
});

test("naevicc ARC username update preserves unique suffix, presets follow Nico..Coeg order, and physical/sensory impacts Navax", () => {
  const updatedCode = withUpdatedArcUsername("ARC-USER-7K9M2", "Raka");
  assert.equal(updatedCode, "ARC-RAKA-7K9M2");

  const presetNames = COMPANION_PRESETS.map((p) => p.name);
  assert.deepEqual(presetNames, ["Nico", "AkiAgam", "Ezra", "Vella", "Ian", "Chii", "Coeg"]);
  assert.deepEqual(
    CARD_SAMPLES.map((s) => s.label),
    ["Nico", "AkiAgam", "Ezra", "Vella", "Ian", "Chii", "Coeg", "¿"]
  );

  const baseline = recalculateProfile(createInitialProfile());
  const adjusted = recalculateProfile({
    ...createInitialProfile(),
    physicalSensoryNotes: {
      motorLimitation: 2,
      sensoryFatigue: 2,
      note: "Lutut nyeri dan mata lelah",
    },
  });

  assert.ok(adjusted.lifeDeck.BIO < baseline.lifeDeck.BIO);
  assert.ok(adjusted.lifeDeck.AEX < baseline.lifeDeck.AEX);
  assert.ok(adjusted.lifeDeck.ENV < baseline.lifeDeck.ENV);
});

test("Zero scores, nullable ExpertSync metrics, Energy label accumulation, and Enriched companion labels work without NaN", () => {
  // 1. Score 0 retention
  assert.equal(computeAreaScore(0, { 0: 0 }, 0), 0);

  const zeroProfile = createInitialProfile();
  for (const k of Object.keys(zeroProfile.baseLifeDeck) as Array<keyof typeof zeroProfile.baseLifeDeck>) {
    zeroProfile.baseLifeDeck[k] = 0;
  }
  const recalculatedZero = recalculateProfile(zeroProfile);
  assert.equal(recalculatedZero.lifeDeck.BIO, 0);

  const zeroEnergy = computeEnergyStyle(recalculatedZero.lifeDeck);
  assert.equal(zeroEnergy.energyLabel, "Titik Nol / Reset");
  assert.equal(Number.isFinite(zeroEnergy.innerPct), true);

  // 2. Nullable ExpertSync defaults produce no forced branch overrides
  const initial = createInitialProfile();
  assert.equal(initial.expertSync.sleepHours, null);
  const expertBranches = normalizeExpertBranches(initial.expertSync);
  assert.equal(Object.keys(expertBranches).length, 0);

  // 3. Single dynamic Navax label reflects current scores
  const chii = COMPANION_PRESETS.find((p) => p.id === "preset_jan")!;
  const labels = computeEnrichedLabels(chii.lifeDeck);
  assert.equal(labels.tags.length, 1);
  assert.equal(labels.tags[0], labels.archetypeTitle);
  assert.ok(labels.archetypeTitle.length > 0);
});

test("Shadow Patterns returns 8 patterns, Chii reflects active/social profile, and Pola Energi can reach 99%", () => {
  const shadows = computeShadowPatterns(recalculateProfile(createInitialProfile()));
  assert.equal(shadows.length, 8);
  assert.equal(shadows.filter((s) => s.active).length, 0);

  const perfectionist = createInitialProfile();
  perfectionist.baseLifeDeck.INT = 8.4;
  perfectionist.baseLifeDeck.ROL = 4.2;
  const perfShadows = computeShadowPatterns(recalculateProfile(perfectionist));
  assert.equal(perfShadows.find((s) => s.id === "perfection_paralysis")?.active, true);

  const jan = COMPANION_PRESETS.find((p) => p.id === "preset_jan")!;
  assert.equal(jan.lifeDeck.FIN, 4);
  assert.equal(jan.lifeDeck.BIO, 6);
  assert.equal(jan.lifeDeck.PSY, 3);
  assert.equal(jan.lifeDeck.INT, 6);

  const extremeExternal = computeEnergyStyle({
    BIO: 0.5,
    PSY: 0,
    SPI: 0,
    INT: 0,
    AEX: 0,
    SOC: 9,
    ROL: 9,
    FIN: 9,
    ENV: 9,
  });
  assert.equal(extremeExternal.externalPct, 99);
  assert.equal(extremeExternal.innerPct + extremeExternal.bridgePct + extremeExternal.externalPct, 100);
});

test("Inner States enforces max 3 selections and mutual exclusivity between contradictory states", () => {
  let states = toggleInnerStateSelection([], "grounded");
  assert.deepEqual(states, ["grounded"]);

  // Contradictory states must be rejected while grounded is selected
  assert.deepEqual(toggleInnerStateSelection(states, "stretched"), ["grounded"]);
  assert.deepEqual(toggleInnerStateSelection(states, "scattered"), ["grounded"]);
  assert.deepEqual(toggleInnerStateSelection(states, "determined"), ["grounded"]);
  assert.deepEqual(toggleInnerStateSelection(states, "grateful"), ["grounded"]);

  // Compatible states can coexist up to 3
  states = toggleInnerStateSelection(states, "curious");
  assert.deepEqual(states, ["grounded", "curious"]);

  // Blindspot conflicts with curious, so it must be rejected
  assert.deepEqual(toggleInnerStateSelection(states, "blindspot"), ["grounded", "curious"]);

  states = toggleInnerStateSelection(states, "illusion");
  assert.deepEqual(states, ["grounded", "curious", "illusion"]);

  // Max 3 limit blocks adding a 4th state
  assert.deepEqual(toggleInnerStateSelection(states, "residue"), ["grounded", "curious", "illusion"]);

  // Deselecting grounded unlocks stretched
  states = toggleInnerStateSelection(states, "grounded");
  states = toggleInnerStateSelection(states, "curious");
  states = toggleInnerStateSelection(states, "stretched");
  assert.deepEqual(states, ["illusion", "stretched"]);
});

test("Companion preset scores match exact requested values", () => {
  const byId = Object.fromEntries(COMPANION_PRESETS.map((p) => [p.id, p]));

  assert.equal(byId.preset_jrx.lifeDeck.PSY, 3);
  assert.equal(byId.preset_jrx.lifeDeck.ENV, 7);

  assert.equal(byId.preset_john.lifeDeck.BIO, 5);
  assert.equal(byId.preset_john.lifeDeck.AEX, 5);
  assert.equal(byId.preset_john.lifeDeck.SPI, 8.6);

  assert.equal(byId.preset_jin.lifeDeck.BIO, 8);
  assert.equal(byId.preset_jin.lifeDeck.SPI, 8);
  assert.equal(byId.preset_jin.lifeDeck.SOC, 3);
  assert.equal(byId.preset_jin.lifeDeck.ENV, 5);
  assert.equal(byId.preset_jin.lifeDeck.ROL, 7);
  assert.equal(byId.preset_jin.lifeDeck.FIN, 6);

  assert.equal(byId.preset_jan.lifeDeck.FIN, 4);
  assert.equal(byId.preset_jan.lifeDeck.BIO, 6);
  assert.equal(byId.preset_jan.lifeDeck.PSY, 3);
  assert.equal(byId.preset_jan.lifeDeck.INT, 6);

  assert.equal(byId.preset_jeany.lifeDeck.AEX, 8.8);
  assert.equal(byId.preset_jeany.lifeDeck.PSY, 7.5);
  assert.equal(byId.preset_jeany.lifeDeck.INT, 5.2);

  for (const key of LIFE_AREA_ORDER) {
    assert.equal(byId.preset_jun.lifeDeck[key], 6);
  }

  assert.equal(byId.preset_j3rd.lifeDeck.INT, 8.8);
  assert.equal(byId.preset_j3rd.lifeDeck.AEX, 4);
  assert.equal(byId.preset_j3rd.lifeDeck.FIN, 6.3);
});

test("Expanded Hubungan presets, custom weights, area-specific Ripple shifts, and tailored Action Plans work end-to-end", () => {
  assert.equal(RELATIONSHIP_LENSES.length, 7);
  for (const lens of RELATIONSHIP_LENSES) {
    const sum = Object.values(lens.weights).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 0.02, `${lens.id} weight sum should be ~1.0`);
  }

  const customWithAreas = resolveRelationshipConfig("custom", "Adik Kandung", ["PSY", "FIN"]);
  assert.equal(customWithAreas.label, "Adik Kandung");
  assert.ok(customWithAreas.weights.PSY > customWithAreas.weights.ROL);
  assert.equal(
    Math.round(Object.values(customWithAreas.weights).reduce((a, b) => a + b, 0) * 100) / 100,
    1
  );

  const customBlank = resolveRelationshipConfig("custom", "", []);
  assert.equal(customBlank.label, "Hubungan Kustom");

  const profile = recalculateProfile(createInitialProfile());
  const j3rd = COMPANION_PRESETS.find((p) => p.id === "preset_j3rd")!;
  profile.rippleCount = 2;
  profile.rippleApplied = true;
  profile.relationshipLens = "mentor";
  profile.ripplePeople = [{ ...j3rd, isSynced: true, syncStatus: "accepted" }];

  const syncMentor = computeSyncAndRipple(profile, profile.ripplePeople, 2, "mentor");
  assert.ok(syncMentor.headlineIndonesian.includes("Guru / Mentor"));

  const shiftsMentor = computePerAreaRippleShifts(
    profile,
    profile.ripplePeople,
    syncMentor,
    "mentor"
  );
  // INT & AEX have large gap vs J³Rd so shifts must differ across areas
  assert.notEqual(shiftsMentor.self.INT, shiftsMentor.self.AEX);
  assert.ok(shiftsMentor.self.INT > shiftsMentor.self.AEX);

  // Switch to custom Hubungan
  profile.relationshipLens = "custom";
  profile.customRelationshipLabel = "Kakak Pembina";
  profile.customRelationshipAreas = ["SPI", "ROL"];
  const syncCustom = computeSyncAndRipple(profile, profile.ripplePeople, 2, "custom");
  assert.ok(syncCustom.headlineIndonesian.includes("Kakak Pembina"));

  const postMetrics = computePostSynergyTargetMetrics(profile, "self", syncCustom);
  assert.ok(postMetrics.recommendations[0].tip.includes("Kakak Pembina"));

  const draft = buildRelationshipActionPlanDraft(profile, postMetrics, [], "ROL");
  assert.ok(draft.desireGoal.includes("Kakak Pembina"));
  assert.ok(draft.roomToHoldNote.includes("Kakak Pembina"));
});

test("computeDynamicActionDelta responds to Luck/Miracle, Residu, hurdleLevel, and ceiling 9.0", () => {
  const luckProfile = recalculateProfile({
    ...createInitialProfile(),
    innerStates: ["grounded", "curious"],
    baseLifeDeck: { ...createInitialProfile().baseLifeDeck, ROL: 4.5, PSY: 7.5, SPI: 7.5 },
  });
  const boostedDelta = computeDynamicActionDelta(luckProfile, "ROL");
  assert.ok(boostedDelta >= 0.4 && boostedDelta <= 0.5);

  const residuProfile = recalculateProfile({
    ...createInitialProfile(),
    innerStates: ["residue"],
    moveAndHoldStory: { ...createInitialProfile().moveAndHoldStory, hurdleLevel: 3 },
  });
  const constrainedDelta = computeDynamicActionDelta(residuProfile, "BIO");
  assert.equal(constrainedDelta, 0.1);

  const ceilingProfile = recalculateProfile({
    ...createInitialProfile(),
    baseLifeDeck: { ...createInitialProfile().baseLifeDeck, BIO: 9 },
  });
  assert.equal(computeDynamicActionDelta(ceilingProfile, "BIO"), 0);
});

test("computeAreaSummaryBreakdown reflects detail branches, check-in, habits, and action logs automatically", () => {
  const profile = recalculateProfile({
    ...createInitialProfile(),
    baseLifeDeck: { ...createInitialProfile().baseLifeDeck, BIO: 6.4 },
    branches: { BIO: { 0: 8, 1: 8, 2: 8 } },
    quickCheckIn: { BIO: 7.5 },
    habits: createInitialProfile().habits.map((h) =>
      h.id === "ritual_sleep" ? { ...h, active: true } : h
    ),
    actionLogs: [
      {
        id: "log_1",
        actionId: "a1",
        title: "Jalan 20 menit",
        areaKey: "BIO",
        completedAtMs: 1000,
        impactNote: "+0.4 Poin BIO",
        scope: "self",
        delta: 0.4,
      },
    ],
  });

  const summary = computeAreaSummaryBreakdown(profile, "BIO");
  assert.equal(summary.finalScore, profile.lifeDeck.BIO);
  assert.equal(summary.initialBaseline, 6.0);
  assert.equal(summary.concludedBaseline, 7.3);
  assert.equal(summary.netChangeDelta, 1);
  assert.equal(summary.actionDelta, 0.4);
  assert.equal(summary.actionCount, 1);
  assert.equal(summary.checkInApplied, true);
  assert.equal(summary.checkInScore, 7.5);
  assert.equal(summary.branchesFilled, 3);
  assert.equal(summary.branchesAvg, 8);
  assert.equal(summary.branchesWeightPct, 33);

  // Without habits or actions, concludedBaseline equals finalScore (100% synced)
  const cleanProfile = recalculateProfile({
    ...createInitialProfile(),
    branches: { BIO: { 0: 8, 1: 8, 2: 8 } },
    quickCheckIn: { BIO: 7.5 },
  });
  const cleanSummary = computeAreaSummaryBreakdown(cleanProfile, "BIO");
  assert.equal(cleanSummary.concludedBaseline, cleanSummary.finalScore);
  assert.equal(cleanSummary.netChangeDelta, 0);
});

test("computeSecondaryActionImpacts and computeSecondaryActionDeltas apply natural synergy and constrained trade-off", () => {
  // 1. Spacious hold profile: BIO action produces natural PSY synergy + extended ENV synergy
  const spaciousProfile = recalculateProfile({
    ...createInitialProfile(),
    baseLifeDeck: {
      ...createInitialProfile().baseLifeDeck,
      BIO: 6.0,
      PSY: 6.0,
      SPI: 7.0,
      INT: 7.0,
      AEX: 6.5,
      SOC: 7.0,
      ROL: 6.0,
      FIN: 6.0,
      ENV: 6.5,
    },
    actionDrivers: { DES: 6.0, FOC: 6.0, ACT: 6.0 },
    containerMeasures: { CAP: 7.5, BND: 7.5, HAB: 6.0 },
  });

  const spaciousImpacts = computeSecondaryActionImpacts(spaciousProfile, "BIO", 0.4);
  const spaciousDeltas = computeSecondaryActionDeltas(spaciousProfile, "BIO", 0.4);

  assert.equal(spaciousImpacts.some((i) => i.areaKey === "PSY" && i.type === "synergy" && i.delta === 0.2), true);
  assert.equal(spaciousImpacts.some((i) => i.areaKey === "ENV" && i.type === "synergy" && i.delta === 0.1), true);
  assert.equal(spaciousDeltas.PSY, 0.2);
  assert.equal(spaciousDeltas.ENV, 0.1);

  // 2. Constrained hold profile: ROL action produces FIN synergy and BIO trade-off drain
  const constrainedProfile = recalculateProfile({
    ...createInitialProfile(),
    innerStates: ["residue"],
    baseLifeDeck: {
      ...createInitialProfile().baseLifeDeck,
      ROL: 8.5,
      INT: 8.5,
      BIO: 5.0,
      PSY: 3.5,
      SPI: 3.5,
    },
    moveAndHoldStory: {
      ...createInitialProfile().moveAndHoldStory,
      hurdle: "Beban kerja tinggi",
      hurdleLevel: 3,
    },
  });

  const constrainedImpacts = computeSecondaryActionImpacts(constrainedProfile, "ROL", 0.3);
  const constrainedDeltas = computeSecondaryActionDeltas(constrainedProfile, "ROL", 0.3);

  assert.equal(constrainedImpacts.some((i) => i.areaKey === "FIN" && i.type === "synergy" && i.delta === 0.1), true);
  assert.equal(constrainedImpacts.some((i) => i.areaKey === "BIO" && i.type === "tradeoff" && i.delta === -0.1), true);
  assert.equal(constrainedDeltas.FIN, 0.1);
  assert.equal(constrainedDeltas.BIO, -0.1);

  // 3. Primary delta 0 yields no secondary deltas
  const zeroImpacts = computeSecondaryActionImpacts(spaciousProfile, "BIO", 0);
  const zeroDeltas = computeSecondaryActionDeltas(spaciousProfile, "BIO", 0);
  assert.equal(zeroImpacts.length, 0);
  assert.deepEqual(zeroDeltas, {});

  // 4. computeAreaSummaryBreakdown accumulates secondary deltas for companion areas
  const profileWithSecondary = recalculateProfile({
    ...createInitialProfile(),
    actionLogs: [
      {
        id: "log_rol",
        actionId: "a_rol",
        title: "Sprint Proyek",
        areaKey: "ROL",
        completedAtMs: 2000,
        impactNote: "+0.3 Poin ROL, FIN +0.1 (Sinergi), BIO -0.1 (Kelelahan)",
        scope: "self",
        delta: 0.3,
        secondaryDeltas: {
          FIN: 0.1,
          BIO: -0.1,
        },
      },
    ],
  });

  const finSummary = computeAreaSummaryBreakdown(profileWithSecondary, "FIN");
  assert.equal(finSummary.actionDelta, 0.1);
  assert.equal(finSummary.actionCount, 1);

  const bioSummary = computeAreaSummaryBreakdown(profileWithSecondary, "BIO");
  assert.equal(bioSummary.actionDelta, -0.1);
  assert.equal(bioSummary.actionCount, 1);
});

test("classifyCustomHabitText detects positive ritual vs draining escape and maps to correct Navax area", () => {
  const sleepEscape = classifyCustomHabitText("Begadang scroll medsos sampai jam 2 pagi");
  assert.equal(sleepEscape.kind, "escape");
  assert.equal(sleepEscape.area, "BIO");

  const finRitual = classifyCustomHabitText("Menabung rutin dan catat anggaran harian");
  assert.equal(finRitual.kind, "ritual");
  assert.equal(finRitual.area, "FIN");

  const envRitual = classifyCustomHabitText("Rapikan meja kerja dan bersihkan kamar");
  assert.equal(envRitual.kind, "ritual");
  assert.equal(envRitual.area, "ENV");

  const finEscape = classifyCustomHabitText("Belanja impulsif checkout paylater");
  assert.equal(finEscape.kind, "escape");
  assert.equal(finEscape.area, "FIN");
});

test("CARD_SAMPLES excludes blank_frame and uses full-body framing in requested sequence", () => {
  assert.equal(CARD_SAMPLES.some((s) => s.id === "blank_frame" || s.isBlankFrame), false);
  assert.equal(CARD_SAMPLES.length, 8);
  assert.deepEqual(
    CARD_SAMPLES.map((s) => s.label),
    ["Nico", "AkiAgam", "Ezra", "Vella", "Ian", "Chii", "Coeg", "¿"]
  );
  for (const sample of CARD_SAMPLES) {
    assert.ok(sample.faceFocus);
    assert.ok(sample.faceFocus.zoom <= 1.2, `${sample.id} should not over-zoom past fullbody`);
  }
});

test("Catatan harian unexpected notes impact Vec-Hold, Saran Prioritas ranking, and Rencana Aksi Bertahap", () => {
  const base = recalculateProfile(createInitialProfile());
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  const withUnexpected = {
    ...base,
    progressNotes: [
      {
        id: "p_unexp_1",
        period: "daily" as const,
        periodKey: todayIso,
        dateIso: todayIso,
        category: "unexpected" as const,
        areaKey: "FIN" as const,
        impact: "drain" as const,
        title: "Tagihan darurat kendaraan",
        content: "Pengeluaran tak terduga menguras fokus minggu ini.",
        createdAtMs: now.getTime(),
        updatedAtMs: now.getTime(),
      },
    ],
  };

  const baseHoldMetrics = computeMoveAndHold(base);
  const notedHoldMetrics = computeMoveAndHold(withUnexpected);
  assert.ok(notedHoldMetrics.pressureToHold > baseHoldMetrics.pressureToHold);
  assert.ok(notedHoldMetrics.effectiveHold < baseHoldMetrics.effectiveHold);

  const sync = computeSyncAndRipple(withUnexpected, [], 1, "romantic");
  const target = computePostSynergyTargetMetrics(withUnexpected, "self", sync);
  assert.equal(target.recommendations[0].areaKey, "FIN");
  assert.ok(target.recommendations[0].tip.includes("Tagihan darurat kendaraan"));

  const draft = buildRelationshipActionPlanDraft(withUnexpected, target, [], "ROL");
  assert.ok(draft.hurdle.includes("Tagihan darurat kendaraan"));
});

test("inferInnerStatesFromText detects Luck and Miracle from notes while respecting conflict rules", () => {
  const r1 = inferInnerStatesFromText("Hari ini beruntung banget, timing eksekusi pas!", []);
  assert.deepEqual(r1.addedStates, ["grounded"]);
  assert.ok(r1.nextStates.includes("grounded"));

  const r2 = inferInnerStatesFromText("Ada keajaiban dan peluang baru terbuka tanpa disangka", ["grounded"]);
  assert.deepEqual(r2.addedStates, ["curious"]);
  assert.ok(r2.nextStates.includes("grounded"));
  assert.ok(r2.nextStates.includes("curious"));

  // Conflict rule: 'grounded' conflicts with 'stretched', so 'stretched' should not be added if grounded is already active
  const r3 = inferInnerStatesFromText("Rasanya macet dan penuh", ["grounded"]);
  assert.deepEqual(r3.addedStates, []);
});

test("Illusion (ILL) inner state applies Semu (SOC -0.5, PSY -0.5), drains Hold, and triggers Shadow", () => {
  const illusionMeta = INNER_STATES.find((s) => s.id === "illusion");
  assert.equal(illusionMeta?.label, "ILL");
  assert.ok((illusionMeta?.description.length ?? 999) <= 75);
  assert.ok(illusionMeta?.description.toLowerCase().includes("batas diri"));

  const base = recalculateProfile(createInitialProfile());
  const baseTable = computeTable33Breakdown(base);
  const baseShadows = computeShadowPatterns(base);

  const withIllusion = recalculateProfile({
    ...base,
    innerStates: ["illusion"],
  });
  const illusionTable = computeTable33Breakdown(withIllusion);
  const illusionShadows = computeShadowPatterns(withIllusion);

  // Plus Semu on Navax (SOC & PSY -0.5) while baseLifeDeck remains untouched & reversible
  assert.equal(Math.round((withIllusion.lifeDeck.SOC - base.lifeDeck.SOC) * 10) / 10, -0.5);
  assert.equal(Math.round((withIllusion.lifeDeck.PSY - base.lifeDeck.PSY) * 10) / 10, -0.5);
  assert.equal(withIllusion.baseLifeDeck.SOC, base.baseLifeDeck.SOC);

  const reverted = recalculateProfile({ ...withIllusion, innerStates: [] });
  assert.equal(reverted.lifeDeck.SOC, base.lifeDeck.SOC);
  assert.equal(reverted.lifeDeck.PSY, base.lifeDeck.PSY);

  // Shadow trigger & intensity boost
  const overGivingBase = baseShadows.find((s) => s.id === "over_giving")!;
  const overGivingIllusion = illusionShadows.find((s) => s.id === "over_giving")!;
  assert.equal(overGivingIllusion.active, true);
  assert.ok(overGivingIllusion.intensity >= overGivingBase.intensity);

  const inferred = inferInnerStatesFromText("Hari ini capek pakai topeng dan pura-pura baik-baik saja (illusion)", []);
  assert.ok(inferred.addedStates.includes("illusion") || inferred.addedStates.includes("ill"));
});

test("Signed -9 to +9 scale works across Navax, Table 3.3, Vec-Hold, Energy Style, and Co÷sync", () => {
  assert.equal(clampScore(-12), -9);
  assert.equal(clampScore(-4.5), -4.5);
  assert.equal(clampScore(12), 9);

  const negProfile = createInitialProfile();
  negProfile.baseLifeDeck.BIO = -6.0;
  negProfile.baseLifeDeck.PSY = -8.0;
  negProfile.baseLifeDeck.ROL = 4.0;
  negProfile.branches = { BIO: { 0: -9, 1: -7 } };
  negProfile.quickCheckIn = { PSY: -5 };
  negProfile.actionDrivers = { DES: -4.5, ACT: -3.0 };
  negProfile.containerMeasures = { CAP: -7.5, BND: -6.0 };

  const recalculated = recalculateProfile(negProfile);
  assert.ok(recalculated.lifeDeck.BIO < 0 && recalculated.lifeDeck.BIO >= -9);
  assert.ok(recalculated.lifeDeck.PSY < 0 && recalculated.lifeDeck.PSY >= -9);

  const t33 = computeTable33Breakdown(recalculated);
  assert.equal(t33.drivers.DES, -4.5);
  assert.equal(t33.measures.CAP, -7.5);
  assert.equal(t33.measures.BND, -6.0);

  const mh = computeMoveAndHold(recalculated);
  assert.ok(mh.effectiveHold >= -9 && mh.effectiveHold <= 9);
  assert.ok(mh.effectiveMove >= -9 && mh.effectiveMove <= 9);
  assert.equal(mh.burnoutWarning, true);

  const energy = computeEnergyStyle(recalculated.lifeDeck);
  assert.equal(Number.isFinite(energy.innerPct), true);
  assert.equal(energy.innerPct + energy.bridgePct + energy.externalPct, 100);
  assert.ok(energy.innerPct >= 0 && energy.bridgePct >= 0 && energy.externalPct >= 0);

  const partner = {
    ...COMPANION_PRESETS[0],
    isSynced: true,
    lifeDeck: { ...recalculated.lifeDeck },
  };
  const syncRes = computeSyncAndRipple(recalculated, [partner], 2, "romantic");
  assert.ok(syncRes.synergyScore >= 15 && syncRes.synergyScore <= 98);
});

test("Vec-Hold Action Drivers and Container Measures follow Desire & Drive first and structured ordering", () => {
  assert.deepEqual(
    ACTION_DRIVERS.map((d) => d.key),
    ["DES", "FOC", "PLN", "DEC", "ADP", "TIM", "ACT", "OBS", "REF"]
  );
  assert.deepEqual(
    CONTAINER_MEASURES.map((m) => m.key),
    ["CAP", "VAL", "BND", "EXP", "PWR", "OUT", "RSK", "HAB", "BAL"]
  );
});

test("All 9 Inner States connect to Table 3.3 and Shadows, and active Shadows feed back into Move & Hold and Validasi Gerak", () => {
  const neutral = recalculateProfile({ ...createInitialProfile(), innerStates: [] });
  const neutralT33 = computeTable33Breakdown(neutral);
  const neutralMh = computeMoveAndHold(neutral);

  // Luck & Miracle lower friction and boost timing/outcome
  const lucky = recalculateProfile({ ...createInitialProfile(), innerStates: ["grounded", "curious"] });
  const luckyT33 = computeTable33Breakdown(lucky);
  assert.ok(luckyT33.drivers.TIM > neutralT33.drivers.TIM);
  assert.ok(luckyT33.drivers.DES > neutralT33.drivers.DES);
  assert.ok(luckyT33.drivers.OBS < neutralT33.drivers.OBS);
  assert.ok(luckyT33.measures.OUT > neutralT33.measures.OUT);

  // Guncangan, Titik Buta, Residu, Macet, Perang Batin, Ritme Naik-Turun each shift corresponding pillars
  const shock = recalculateProfile({ ...createInitialProfile(), innerStates: ["determined"] });
  assert.ok(computeTable33Breakdown(shock).drivers.OBS > neutralT33.drivers.OBS);
  assert.ok(computeTable33Breakdown(shock).measures.RSK > neutralT33.measures.RSK);

  const blindspot = recalculateProfile({ ...createInitialProfile(), innerStates: ["blindspot"] });
  assert.ok(computeTable33Breakdown(blindspot).drivers.REF < neutralT33.drivers.REF);
  assert.ok(computeTable33Breakdown(blindspot).measures.RSK > neutralT33.measures.RSK);

  const scattered = recalculateProfile({ ...createInitialProfile(), innerStates: ["scattered"] });
  assert.ok(computeTable33Breakdown(scattered).drivers.FOC < neutralT33.drivers.FOC);
  assert.ok(computeTable33Breakdown(scattered).drivers.DEC < neutralT33.drivers.DEC);
  assert.ok(computeTable33Breakdown(scattered).measures.EXP > neutralT33.measures.EXP);

  const stretched = recalculateProfile({ ...createInitialProfile(), innerStates: ["stretched"] });
  assert.ok(computeTable33Breakdown(stretched).drivers.ACT < neutralT33.drivers.ACT);
  assert.ok(computeTable33Breakdown(stretched).measures.CAP < neutralT33.measures.CAP);

  const fluctuating = recalculateProfile({ ...createInitialProfile(), innerStates: ["grateful"] });
  assert.ok(computeTable33Breakdown(fluctuating).measures.BAL < neutralT33.measures.BAL);

  // Active Shadows triggered by stretched + residue + imbalance feed back into Move & Hold pressure
  const shadowHeavy = recalculateProfile({
    ...createInitialProfile(),
    innerStates: ["residue", "stretched"],
    baseLifeDeck: { ...createInitialProfile().baseLifeDeck, SOC: 7.4, BIO: 4.8 },
  });
  const activeShadows = computeShadowPatterns(shadowHeavy).filter((s) => s.active);
  assert.ok(activeShadows.some((s) => s.id === "empathy_fatigue"));
  const shadowMh = computeMoveAndHold(shadowHeavy);
  assert.ok(shadowMh.pressureToHold > neutralMh.pressureToHold);
  assert.ok(shadowMh.effectiveHold < neutralMh.effectiveHold);

  const tri = computeActionTriangulation(shadowHeavy);
  assert.notEqual(tri.status, "grounded");
});

test("All 9 Inner States (LCK..FLX) apply exact Semu deltas and Hold modifiers without mutating baseLifeDeck", () => {
  const expectedByState: Record<string, { semu: Record<string, number>; holdMod: number }> = {
    grounded: { semu: { ROL: 0.5, FIN: 0.4 }, holdMod: 0.03 },
    curious: { semu: { INT: 0.6, AEX: 0.5 }, holdMod: 0.04 },
    determined: { semu: { ENV: -0.6, BIO: -0.5 }, holdMod: -0.06 },
    illusion: { semu: { SOC: -0.5, PSY: -0.5 }, holdMod: -0.04 },
    blindspot: { semu: { INT: -0.5, SPI: -0.4 }, holdMod: -0.03 },
    residue: { semu: { PSY: -0.6, SOC: -0.4 }, holdMod: -0.04 },
    stretched: { semu: { ROL: -0.7, BIO: -0.6 }, holdMod: -0.05 },
    scattered: { semu: { PSY: -0.6, SPI: -0.5 }, holdMod: -0.03 },
    grateful: { semu: { BIO: -0.4, ENV: -0.4 }, holdMod: -0.02 },
  };

  for (const [stateId, expected] of Object.entries(expectedByState)) {
    const res = computeInnerStatesSemu([stateId]);
    assert.ok(Math.abs(res.holdModifierTotal - expected.holdMod) < 0.0001, `Hold mod mismatch for ${stateId}`);
    for (const [axis, delta] of Object.entries(expected.semu)) {
      assert.ok(Math.abs((res.semuDelta[axis as keyof typeof res.semuDelta] ?? 0) - (delta ?? 0)) < 0.0001, `Semu delta mismatch for ${stateId}.${axis}`);
    }
  }
});

test("Effective Navax clamps [-9.0, +9.0] and getAxisSemuBreakdown separates Base, semuLog, and InnerStates", () => {
  const base = createInitialProfile();
  base.baseLifeDeck.BIO = 8.6;
  base.baseLifeDeck.ENV = -8.7;
  base.baseLifeDeck.ROL = 5.0;
  base.semuLog = { BIO: 0.8, ENV: -0.9, ROL: -0.4 };
  base.innerStates = ["grounded", "determined"]; // ROL +0.5, FIN +0.4, ENV -0.6, BIO -0.5

  const calculated = recalculateProfile(base);
  // BIO: 8.6 + 0.8 - 0.5 = 8.9
  assert.equal(calculated.lifeDeck.BIO, 8.9);
  // ENV: -8.7 + (-0.9) + (-0.6) = -10.2 -> clamped at -9.0
  assert.equal(calculated.lifeDeck.ENV, -9);

  // Max ceiling clamp check
  base.baseLifeDeck.FIN = 8.8;
  const maxCalculated = recalculateProfile(base);
  assert.equal(maxCalculated.lifeDeck.FIN, 9);

  const rolBreakdown = getAxisSemuBreakdown(calculated, "ROL");
  assert.equal(rolBreakdown.semuLogDelta, -0.4);
  assert.equal(rolBreakdown.innerStatesSemuDelta, 0.5);
  assert.equal(rolBreakdown.totalSemuDelta, 0.1);
  assert.equal(rolBreakdown.effectiveScore, 5.1);
  assert.equal(rolBreakdown.baseScore, 5.0);
});

test("computeEnrichedLabels generates casual modern Navax archetypes across solo, pair, balanced, reset, and recovery profiles without forbidden words", () => {
  const soloBio = computeEnrichedLabels({
    BIO: 8.5,
    PSY: 5.0,
    SPI: 5.0,
    INT: 5.0,
    AEX: 5.0,
    SOC: 5.0,
    ROL: 5.0,
    FIN: 5.0,
    ENV: 5.0,
  });
  assert.equal(soloBio.archetypeTitle, "Fit & Full Charge");
  assert.deepEqual(soloBio.tags, ["Fit & Full Charge"]);

  const pairBioPsy = computeEnrichedLabels({
    BIO: 8.4,
    PSY: 7.9,
    SPI: 5.0,
    INT: 5.0,
    AEX: 5.0,
    SOC: 5.0,
    ROL: 5.0,
    FIN: 5.0,
    ENV: 5.0,
  });
  assert.equal(pairBioPsy.archetypeTitle, "Fit & Chill");
  assert.equal(pairBioPsy.pairArchetype, "Fit & Chill");

  const zeroDeck = computeEnrichedLabels({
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
  assert.equal(zeroDeck.archetypeTitle, "Mode Fresh Start");

  const recoveryDeck = computeEnrichedLabels({
    BIO: -3.5,
    PSY: -4.2,
    SPI: -2.0,
    INT: -1.8,
    AEX: -2.5,
    SOC: -3.0,
    ROL: -2.1,
    FIN: -1.5,
    ENV: -2.8,
  });
  assert.equal(recoveryDeck.archetypeTitle, "Low-Bat Mode");
  assert.equal(recoveryDeck.postureTag, "Mode Pemulihan");

  const apexDeck = computeEnrichedLabels({
    BIO: 8.2,
    PSY: 8.1,
    SPI: 8.3,
    INT: 8.0,
    AEX: 8.1,
    SOC: 8.2,
    ROL: 8.0,
    FIN: 8.1,
    ENV: 8.2,
  });
  assert.equal(apexDeck.archetypeTitle, "All-Rounder Pro");

  const forbiddenPattern = /\b(sembilan|nol)\b|makna/i;
  for (const area of LIFE_AREA_ORDER) {
    assert.equal(forbiddenPattern.test(LIFE_AREAS[area].archetypeTitle), false, `Forbidden word in ${area}`);
    for (const pairTitle of Object.values(NAVAX_PAIR_ARCHETYPES[area] ?? {})) {
      if (pairTitle) {
        assert.equal(forbiddenPattern.test(pairTitle), false, `Forbidden word in pair: ${pairTitle}`);
      }
    }
  }
  for (const special of Object.values(NAVAX_SPECIAL_ARCHETYPES)) {
    assert.equal(forbiddenPattern.test(special.title), false, `Forbidden word in special title: ${special.title}`);
    assert.equal(forbiddenPattern.test(special.descriptor), false, `Forbidden word in special descriptor: ${special.descriptor}`);
  }
});

test("arcSecurity validates 6-digit PINs, normalizes Kode ARC, masks emails, hashes with unique PBKDF2 salts, and strips secrets", async () => {
  assert.equal(normalizeArcCode(" arc-raka-7k9m2 "), "ARC-RAKA-7K9M2");
  assert.equal(isValidArcCodeFormat("ARC-RAKA-7K9M2"), true);
  assert.equal(isValidArcCodeFormat("INVALID"), false);

  assert.equal(sanitizePinDigits("12a34b5678"), "123456");
  assert.equal(isValidArcPin("123456"), true);
  assert.equal(isValidArcPin("12345"), false);
  assert.equal(isValidArcPin("12a456"), false);

  assert.equal(isValidRecoveryEmail("User.Test@Naevicc.ID"), true);
  assert.equal(isValidRecoveryEmail("bademail"), false);
  assert.equal(maskRecoveryEmail("User.Test@Naevicc.ID"), "us***@naevicc.id");

  const pinHash1 = await hashArcSecret("482910", "ARC-RAKA-7K9M2");
  const pinHash2 = await hashArcSecret("482910", "ARC-RAKA-7K9M2");
  assert.notEqual(pinHash1, "482910");
  assert.notEqual(pinHash1, pinHash2, "Random salt must produce unique PBKDF2 hashes");
  assert.equal(isStrongPbkdf2Hash(pinHash1), true);
  assert.match(pinHash1, /^pbkdf2\$100000\$[a-f0-9]{32}\$[a-f0-9]{64}$/);
  assert.equal(await verifyArcSecret("482910", "ARC-RAKA-7K9M2", pinHash1), true);
  assert.equal(await verifyArcSecret("000000", "ARC-RAKA-7K9M2", pinHash1), false);
  assert.equal(await verifyArcSecret("482910", "ARC-OTHER-1111", pinHash1), false);

  // Backward compatibility with legacy SHA-256 64-hex digests
  const legacyPayload = new TextEncoder().encode("naevicc:arc-sec-v1:ARC-RAKA-7K9M2:482910");
  const legacyBuf = await crypto.subtle.digest("SHA-256", legacyPayload);
  const legacyHex = Array.from(new Uint8Array(legacyBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  assert.equal(isStrongPbkdf2Hash(legacyHex), false);
  assert.equal(await verifyArcSecret("482910", "ARC-RAKA-7K9M2", legacyHex), true);

  const emailHash = await hashArcSecret("user.test@naevicc.id", "ARC-RAKA-7K9M2");
  assert.equal(await verifyArcSecret("user.test@naevicc.id", "ARC-RAKA-7K9M2", emailHash), true);
  assert.equal(await verifyArcSecret("wrong@naevicc.id", "ARC-RAKA-7K9M2", emailHash), false);

  const rawProfile = {
    ...createInitialProfile(),
    hasArcPin: true,
    arcPinHash: pinHash1,
    recoveryEmail: "user.test@naevicc.id",
    recoveryEmailHash: emailHash,
  };
  const noPlainEmail = stripPlaintextRecoveryEmail(rawProfile);
  assert.equal(noPlainEmail.recoveryEmail, undefined);
  assert.equal(noPlainEmail.recoveryEmailMask, "us***@naevicc.id");
  assert.equal(noPlainEmail.arcPinHash, pinHash1);

  const fullyStripped = stripAllArcSecrets(rawProfile);
  assert.equal(fullyStripped.recoveryEmail, undefined);
  assert.equal(fullyStripped.arcPinHash, undefined);
  assert.equal(fullyStripped.recoveryEmailHash, undefined);
  assert.equal(fullyStripped.recoveryEmailMask, "us***@naevicc.id");
});


