import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bell, Check, Compass, Copy, Flame, IdCard, Orbit, QrCode, RotateCcw, SquarePen, X } from "lucide-react";
import { COMPANION_PRESETS, LIFE_AREA_ORDER, createInitialProfile, normalizeInnerStateId, withUpdatedArcUsername } from "./lib/lifeAreas";
import {
  computeDynamicActionDelta,
  computeSecondaryActionDeltas,
  decodeShareCode,
  encodeShareCode,
  recalculateProfile,
  simulateDeviceSync,
  toggleInnerStateSelection,
  inferInnerStatesFromText,
} from "./lib/engine";
import { buildCompactCodeLabel, generateBarcodeStripes, generateSyncMatrix } from "./lib/barcode";
import {
  hashArcSecret,
  isStrongPbkdf2Hash,
  isValidArcCodeFormat,
  isValidArcPin,
  isValidRecoveryEmail,
  maskRecoveryEmail,
  normalizeArcCode,
  normalizeRecoveryEmail,
  stripAllArcSecrets,
  stripPlaintextRecoveryEmail,
  verifyArcSecret,
} from "./lib/arcSecurity";
import {
  loadUserArcFromFirebase,
  lookupPublicArcCodeInFirebase,
  signInWithGoogleForArc,
  signOutFirebaseArc,
  subscribeToFirebaseAuth,
  syncUserArcToFirebase,
} from "./lib/firebase";
import {
  buildSeedProgressNotes,
  createProgressNote,
  normalizeCustomArcTag,
  sanitizeProgressNotes,
  sortProgressNotes,
} from "./lib/progressNotes";
import { OnboardingFlow } from "./components/OnboardingFlow";
import { LifeDeckStep } from "./components/LifeDeckStep";
import { KeyCardStep } from "./components/KeyCardStep";
import { MoveAndHoldStep } from "./components/MoveAndHoldStep";
import { SyncRippleStep, type ArcPreviewData } from "./components/SyncRippleStep";
import { ProgressNotesStep } from "./components/ProgressNotesStep";
import { NotificationDrawer } from "./components/NotificationDrawer";
import { PWAInstallPrompt } from "./components/PWAInstallPrompt";
import { NaeviccWordmark } from "./components/NaeviccWordmark";
import { FaceAvatar } from "./components/FaceAvatar";
import type {
  ActionDriverKey,
  ActionLogItem,
  ActiveFocusAction,
  AgeCategory,
  AppStep,
  ContainerMeasureKey,
  ExpertSyncState,
  HabitItem,
  KeyCardStyle,
  LifeAreaKey,
  LifeDeckScores,
  MoveAndHoldStory,
  MoveHoldPerspective,
  OnboardingStage,
  PhysicalSensoryNotes,
  PotentialKeyProfile,
  ProgressNoteEntry,
  RelationshipLens,
  RipplePerson,
  SmartDevicesState,
  SyncNotificationItem,
} from "./lib/types";

const STORAGE_KEY = "potential_key_profile_v2";
const NOTIF_STORAGE_KEY = "naevicc_notifications_v1";
const LEGACY_NOTIF_STORAGE_KEY = "pointen_notifications_v1";
const ARC_VAULT_KEY = "naevicc_arc_vault_v1";
const LEGACY_ARC_VAULT_KEY = "pointen_arc_vault_v1";
const SYNC_MEMBER_STORAGE_KEY = "pk_sync_member_id_v1";

function buildDefaultNotifications(): SyncNotificationItem[] {
  const janPreset = COMPANION_PRESETS.find((p) => p.id === "preset_jan") ?? COMPANION_PRESETS[0];
  return [
    {
      id: "notif_seed_jan_2p",
      type: "sync_request",
      title: `Undangan Co÷sync dari ${janPreset.name}`,
      message: `${janPreset.name} mengajakmu menghubungkan Navax untuk membandingkan ritme & dampak ripple berdua.`,
      createdAtMs: Date.now() - 1000 * 60 * 14,
      read: false,
      fromName: janPreset.name,
      fromSyncCode: "ARC-CHII-8K2M1",
      fromAvatarUrl: janPreset.avatarUrl,
      fromLifeDeck: janPreset.lifeDeck,
      status: "pending",
    },
  ];
}

const VALID_FRAMES = new Set<KeyCardStyle["frame"]>([
  "warm-gold",
  "cobalt-clarity",
  "emerald-grounded",
  "rose-heart",
  "plum-meaning",
]);

function sanitizeLifeDeck(
  candidate: unknown,
  fallback: LifeDeckScores
): LifeDeckScores {
  const src =
    candidate && typeof candidate === "object"
      ? (candidate as Record<string, unknown>)
      : {};
  const next = { ...fallback };
  for (const area of LIFE_AREA_ORDER) {
    const rawVal =
      area === "PSY" && src.PSY === undefined && src.MEN !== undefined
        ? src.MEN
        : area === "BIO" && src.BIO === undefined && src.PHY !== undefined
          ? src.PHY
          : src[area];
    const val = Number(rawVal);
    if (Number.isFinite(val)) {
      next[area] = Math.min(9, Math.max(-9, val));
    }
  }
  return next;
}

function sanitizeLifeAreaKey(candidate: unknown, fallback: LifeAreaKey): LifeAreaKey {
  if (candidate === "MEN") return "PSY";
  if (candidate === "PHY") return "BIO";
  return typeof candidate === "string" && LIFE_AREA_ORDER.includes(candidate as LifeAreaKey)
    ? (candidate as LifeAreaKey)
    : fallback;
}

function migrateAreaRecord<T>(raw: unknown): Partial<Record<LifeAreaKey, T>> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const src = raw as Record<string, T>;
  const out: Partial<Record<LifeAreaKey, T>> = {};
  for (const area of LIFE_AREA_ORDER) {
    const val =
      area === "PSY" && src.PSY === undefined && src.MEN !== undefined
        ? src.MEN
        : area === "BIO" && src.BIO === undefined && src.PHY !== undefined
          ? src.PHY
          : src[area];
    if (val !== undefined) {
      out[area] = val;
    }
  }
  return out;
}

function loadStoredNotifications(): SyncNotificationItem[] {
  try {
    const raw =
      localStorage.getItem(NOTIF_STORAGE_KEY) ??
      localStorage.getItem(LEGACY_NOTIF_STORAGE_KEY);
    if (!raw) return buildDefaultNotifications();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return buildDefaultNotifications();
    return parsed
      .filter((item): item is SyncNotificationItem => Boolean(item && typeof item === "object"))
      .map((item, idx) => ({
        ...item,
        id: typeof item.id === "string" && item.id ? item.id : `notif_${idx}_${Date.now()}`,
        type:
          item.type === "sync_request" ||
          item.type === "sync_accepted" ||
          item.type === "sync_rejected" ||
          item.type === "activity"
            ? item.type
            : "activity",
        title: typeof item.title === "string" ? item.title : "Pembaruan Sync",
        message: typeof item.message === "string" ? item.message : "",
        createdAtMs: Number.isFinite(Number(item.createdAtMs)) ? Number(item.createdAtMs) : Date.now(),
        read: Boolean(item.read),
        fromLifeDeck: item.fromLifeDeck
          ? sanitizeLifeDeck(item.fromLifeDeck, createInitialProfile().baseLifeDeck)
          : undefined,
      }));
  } catch {
    return buildDefaultNotifications();
  }
}

function loadArcVault(): Record<string, PotentialKeyProfile> {
  try {
    const raw =
      localStorage.getItem(ARC_VAULT_KEY) ??
      localStorage.getItem(LEGACY_ARC_VAULT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const cleaned: Record<string, PotentialKeyProfile> = {};
    for (const [key, entry] of Object.entries(parsed as Record<string, PotentialKeyProfile>)) {
      if (entry && typeof entry === "object") {
        cleaned[key] = stripPlaintextRecoveryEmail(entry);
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

function createFreshAppProfile(): PotentialKeyProfile {
  return recalculateProfile({
    ...createInitialProfile(),
    progressNotes: buildSeedProgressNotes(),
  });
}

function loadStoredProfile(): PotentialKeyProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createFreshAppProfile();
    const parsed = JSON.parse(raw) as Partial<PotentialKeyProfile>;
    if (!parsed || typeof parsed !== "object" || parsed.version !== 2) {
      return createFreshAppProfile();
    }
    const base = createInitialProfile();
    const baseLifeDeck = sanitizeLifeDeck(parsed.baseLifeDeck, base.baseLifeDeck);
    const lifeDeck = sanitizeLifeDeck(parsed.lifeDeck, baseLifeDeck);

    const syncedPeople: RipplePerson[] = Array.isArray(parsed.ripplePeople)
      ? parsed.ripplePeople
          .filter((p): p is RipplePerson => Boolean(p && typeof p === "object" && p.isSynced === true))
          .map((p, idx) => ({
            ...p,
            id: typeof p.id === "string" && p.id ? p.id : `person_${idx}`,
            name: typeof p.name === "string" && p.name.trim() ? p.name : "Rekan",
            avatarUrl: typeof p.avatarUrl === "string" ? p.avatarUrl : null,
            lifeDeck: sanitizeLifeDeck(p.lifeDeck, base.baseLifeDeck),
            desireTargetArea: p.desireTargetArea
              ? sanitizeLifeAreaKey(p.desireTargetArea, "SOC")
              : undefined,
            escapeHabits: Array.isArray(p.escapeHabits) ? p.escapeHabits : [],
            syncCode: typeof p.syncCode === "string" ? p.syncCode : undefined,
            syncSource:
              p.syncSource === "simulation" ||
              p.syncSource === "arc_code" ||
              p.syncSource === "accepted_request"
                ? p.syncSource
                : undefined,
            syncStatus: p.syncStatus === "pending" || p.syncStatus === "accepted" ? p.syncStatus : "accepted",
            isSynced: true,
          }))
      : [];

    const storedCount: number =
      syncedPeople.length === 0
        ? 1
        : typeof parsed.rippleCount === "number" && parsed.rippleCount >= 1 && parsed.rippleCount <= 8
          ? parsed.rippleCount
          : 1;

    const rawFrame = parsed.keyCardStyle?.frame;
    const safeFrame: KeyCardStyle["frame"] =
      rawFrame && VALID_FRAMES.has(rawFrame) ? rawFrame : base.keyCardStyle.frame;

    const rawStory =
      parsed.moveAndHoldStory && typeof parsed.moveAndHoldStory === "object"
        ? parsed.moveAndHoldStory
        : ({} as Partial<MoveAndHoldStory>);

    const rawHabits: HabitItem[] =
      Array.isArray(parsed.habits) && parsed.habits.length > 0
        ? parsed.habits
            .filter((h): h is HabitItem => Boolean(h && typeof h === "object"))
            .map((h, idx) => ({
              id: typeof h.id === "string" && h.id ? h.id : `habit_${idx}`,
              label: typeof h.label === "string" ? h.label : "Kebiasaan",
              kind: h.kind === "escape" ? "escape" : "ritual",
              effects: migrateAreaRecord<number>(h.effects),
              area: h.area ? sanitizeLifeAreaKey(h.area, "BIO") : undefined,
              isCustom: Boolean(h.isCustom),
              active: Boolean(h.active),
            }))
        : base.habits;

    const migratedLogs: ActionLogItem[] = Array.isArray(parsed.actionLogs)
      ? parsed.actionLogs
          .filter((log): log is ActionLogItem => Boolean(log && typeof log === "object"))
          .map((log) => ({
            ...log,
            areaKey: sanitizeLifeAreaKey(log.areaKey, "BIO"),
            secondaryDeltas: log.secondaryDeltas
              ? migrateAreaRecord<number>(log.secondaryDeltas)
              : undefined,
          }))
      : [];

    const merged: PotentialKeyProfile = {
      ...base,
      ...parsed,
      name: typeof parsed.name === "string" ? parsed.name : "",
      syncCode:
        typeof parsed.syncCode === "string" && parsed.syncCode.startsWith("ARC-")
          ? parsed.syncCode
          : base.syncCode,
      hasArcPin: Boolean(parsed.hasArcPin && parsed.arcPinHash),
      arcPinHash: typeof parsed.arcPinHash === "string" ? parsed.arcPinHash : undefined,
      recoveryEmail: undefined,
      recoveryEmailHash: typeof parsed.recoveryEmailHash === "string" ? parsed.recoveryEmailHash : undefined,
      recoveryEmailMask:
        typeof parsed.recoveryEmailMask === "string" && parsed.recoveryEmailMask
          ? parsed.recoveryEmailMask
          : typeof parsed.recoveryEmail === "string" && parsed.recoveryEmail
            ? maskRecoveryEmail(parsed.recoveryEmail)
            : undefined,
      physicalSensoryNotes: {
        ...base.physicalSensoryNotes!,
        ...(parsed.physicalSensoryNotes && typeof parsed.physicalSensoryNotes === "object"
          ? parsed.physicalSensoryNotes
          : {}),
      },
      branches: migrateAreaRecord(parsed.branches),
      quickCheckIn: migrateAreaRecord(parsed.quickCheckIn),
      activeFocusAction:
        parsed.activeFocusAction && typeof parsed.activeFocusAction === "object"
          ? {
              ...parsed.activeFocusAction,
              areaKey: sanitizeLifeAreaKey(parsed.activeFocusAction.areaKey, "BIO"),
            }
          : null,
      actionLogs: migratedLogs,
      cardCreated: Boolean(parsed.cardCreated),
      keyCardStyle: {
        frame: safeFrame,
        aura:
          typeof parsed.keyCardStyle?.aura === "string" && parsed.keyCardStyle.aura
            ? parsed.keyCardStyle.aura
            : base.keyCardStyle.aura,
      },
      baseLifeDeck,
      lifeDeck,
      semuLog: migrateAreaRecord<number>(parsed.semuLog),
      innerStates: Array.isArray(parsed.innerStates)
        ? Array.from(
            new Set(
              parsed.innerStates
                .filter((s): s is string => typeof s === "string")
                .map((s) => normalizeInnerStateId(s))
            )
          ).slice(0, 3)
        : base.innerStates,
      expertSync: {
        ...base.expertSync,
        ...(parsed.expertSync && typeof parsed.expertSync === "object" ? parsed.expertSync : {}),
        manualOverrides: { ...(parsed.expertSync?.manualOverrides ?? {}) },
      },
      smartDevices: {
        ...base.smartDevices,
        ...(parsed.smartDevices && typeof parsed.smartDevices === "object" ? parsed.smartDevices : {}),
      },
      moveAndHoldStory: {
        desireGoal: typeof rawStory.desireGoal === "string" ? rawStory.desireGoal : "",
        desireTargetArea: sanitizeLifeAreaKey(rawStory.desireTargetArea, "ROL"),
        currentMove: typeof rawStory.currentMove === "string" ? rawStory.currentMove : "",
        hurdle: typeof rawStory.hurdle === "string" ? rawStory.hurdle : "",
        hurdleLevel:
          rawStory.hurdleLevel === 1 || rawStory.hurdleLevel === 2 || rawStory.hurdleLevel === 3
            ? rawStory.hurdleLevel
            : 1,
        roomToHoldNote: typeof rawStory.roomToHoldNote === "string" ? rawStory.roomToHoldNote : "",
      },
      actionDrivers: { ...(base.actionDrivers ?? {}), ...(parsed.actionDrivers ?? {}) },
      containerMeasures: { ...(base.containerMeasures ?? {}), ...(parsed.containerMeasures ?? {}) },
      habits: rawHabits.length > 0 ? rawHabits : base.habits,
      ripplePeople: syncedPeople,
      rippleCount: storedCount,
      relationshipLens:
        parsed.relationshipLens === "romantic" ||
        parsed.relationshipLens === "friends" ||
        parsed.relationshipLens === "work" ||
        parsed.relationshipLens === "family" ||
        parsed.relationshipLens === "mentor" ||
        parsed.relationshipLens === "community" ||
        parsed.relationshipLens === "custom"
          ? parsed.relationshipLens
          : "romantic",
      customRelationshipLabel:
        typeof parsed.customRelationshipLabel === "string"
          ? parsed.customRelationshipLabel.slice(0, 40)
          : "",
      customRelationshipAreas: Array.isArray(parsed.customRelationshipAreas)
        ? Array.from(
            new Set(
              parsed.customRelationshipAreas
                .map((k) =>
                  (k as string) === "MEN" ? "PSY" : (k as string) === "PHY" ? "BIO" : k
                )
                .filter((k): k is LifeAreaKey => LIFE_AREA_ORDER.includes(k as LifeAreaKey))
            )
          ).slice(0, 4)
        : base.customRelationshipAreas,
      rippleSnapshots: Array.isArray(parsed.rippleSnapshots) ? parsed.rippleSnapshots : [],
      progressNotes: Array.isArray(parsed.progressNotes)
        ? sanitizeProgressNotes(parsed.progressNotes)
        : buildSeedProgressNotes(),
      customArcTags: Array.isArray(parsed.customArcTags)
        ? Array.from(
            new Set(
              parsed.customArcTags
                .map((t) => (typeof t === "string" ? normalizeCustomArcTag(t) : null))
                .filter((t): t is string => Boolean(t))
            )
          ).slice(0, 12)
        : [],
    };
    return stripPlaintextRecoveryEmail(recalculateProfile(merged));
  } catch {
    return createFreshAppProfile();
  }
}

export default function App() {
  const [profile, setProfile] = useState<PotentialKeyProfile>(() => loadStoredProfile());

  // Always greet warmly on initial visit unless ?autostart=1
  const [onboardingStage, setOnboardingStage] = useState<OnboardingStage>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("autostart") === "1") return "app";
    return "greeting";
  });
  const [activeStep, setActiveStep] = useState<AppStep>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("autostart") === "1") {
      const stored = loadStoredProfile();
      return stored.cardCreated ? 2 : 1;
    }
    return 1;
  });
  const [selectedArea, setSelectedArea] = useState<LifeAreaKey | null>("BIO");
  const [requestedLifeDeckTab, setRequestedLifeDeckTab] = useState<
    "branches" | "checkin" | "habits" | "shadows" | null
  >(null);
  const [moveHoldPerspective, setMoveHoldPerspective] = useState<MoveHoldPerspective>("self");
  const [shareCopied, setShareCopied] = useState(false);
  const [showProfileShare, setShowProfileShare] = useState(false);
  const [showBarcodeZoom, setShowBarcodeZoom] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState<SyncNotificationItem[]>(() =>
    loadStoredNotifications()
  );
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const syncNoticeTimerRef = useRef<number | null>(null);
  const arcSessionTokenRef = useRef<string | null>(null);
  const lastServerSyncCodeRef = useRef<string>(normalizeArcCode(profile.syncCode));
  const lastFirebaseCodeRef = useRef<string>(normalizeArcCode(profile.syncCode));
  const lastFirebaseFingerprintRef = useRef<string>("");

  const [firebaseUser, setFirebaseUser] = useState<{
    uid: string;
    email: string | null;
    emailVerified: boolean;
    displayName: string | null;
  } | null>(null);
  const [firebaseSyncBusy, setFirebaseSyncBusy] = useState(false);
  const [firebaseLastSyncedAt, setFirebaseLastSyncedAt] = useState<number | null>(null);
  const [firebaseSyncError, setFirebaseSyncError] = useState<string | null>(null);

  const triggerSyncNotice = useCallback((message: string) => {
    setSyncNotice(message);
    if (syncNoticeTimerRef.current !== null) {
      window.clearTimeout(syncNoticeTimerRef.current);
    }
    syncNoticeTimerRef.current = window.setTimeout(() => {
      setSyncNotice(null);
      syncNoticeTimerRef.current = null;
    }, 3200);
  }, []);

  const shareCode = useMemo(() => encodeShareCode(profile), [profile]);
  const shortSyncCode = useMemo(
    () => buildCompactCodeLabel(shareCode, profile.syncCode),
    [shareCode, profile.syncCode]
  );
  const syncMatrix = useMemo(() => generateSyncMatrix(shareCode, 15), [shareCode]);
  const barcodeStripes = useMemo(() => generateBarcodeStripes(shareCode, 38), [shareCode]);
  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  // Sync body dataset state for accessibility & automated checks
  useEffect(() => {
    document.body.dataset.state = onboardingStage === "app" ? `step-${activeStep}` : onboardingStage;
  }, [onboardingStage, activeStep]);

  // Reset scroll position smoothly when switching steps or onboarding stages
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [activeStep, onboardingStage]);

  // Persist v2 profile to localStorage + local ARC ticket vault (never plaintext recoveryEmail)
  useEffect(() => {
    try {
      const safeForStorage = stripPlaintextRecoveryEmail(profile);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(safeForStorage));
      if (safeForStorage.name.trim() && safeForStorage.syncCode) {
        const vault = loadArcVault();
        vault[normalizeArcCode(safeForStorage.syncCode)] = safeForStorage;
        localStorage.setItem(ARC_VAULT_KEY, JSON.stringify(vault));
      }
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [profile]);

  const lastFirebaseNotesSignatureRef = useRef<string>("");

  // Subscribe to Firebase Auth state for ARC Cloud Sync (auto-restore if local storage has no named card)
  useEffect(() => {
    const unsub = subscribeToFirebaseAuth((user) => {
      if (user) {
        setFirebaseUser({
          uid: user.uid,
          email: user.email,
          emailVerified: user.emailVerified,
          displayName: user.displayName,
        });
        if (user.emailVerified) {
          void loadUserArcFromFirebase(user.uid)
            .then((cloud) => {
              if (!cloud) return;
              setProfile((curr) => {
                if (curr.name.trim() || curr.hasArcPin) return curr;
                lastFirebaseCodeRef.current = normalizeArcCode(cloud.syncCode);
                setFirebaseLastSyncedAt(Date.now());
                return stripPlaintextRecoveryEmail(
                  recalculateProfile({
                    ...createInitialProfile(),
                    ...curr,
                    name: cloud.displayName || curr.name,
                    syncCode: cloud.syncCode,
                    hasArcPin: Boolean(cloud.hasPin && (cloud.pinHash || curr.arcPinHash)),
                    arcPinHash: cloud.pinHash || curr.arcPinHash,
                    recoveryEmailHash: cloud.recoveryEmailHash || curr.recoveryEmailHash,
                    recoveryEmailMask: cloud.recoveryEmailMask || curr.recoveryEmailMask,
                    cardCreated: cloud.cardCreated ?? curr.cardCreated,
                    baseLifeDeck: cloud.baseLifeDeck ?? curr.baseLifeDeck,
                    lifeDeck: cloud.lifeDeck ?? curr.lifeDeck,
                    semuLog: cloud.semuLog ?? curr.semuLog,
                    innerStates: cloud.innerStates ?? curr.innerStates,
                    relationshipLens: cloud.relationshipLens ?? curr.relationshipLens,
                    keyCardStyle: cloud.cardFrame
                      ? { ...curr.keyCardStyle, frame: cloud.cardFrame }
                      : curr.keyCardStyle,
                    moveAndHoldStory: {
                      ...curr.moveAndHoldStory,
                      desireTargetArea:
                        cloud.desireTargetArea ?? curr.moveAndHoldStory.desireTargetArea,
                      desireGoal: cloud.desireGoal ?? curr.moveAndHoldStory.desireGoal,
                      currentMove: cloud.currentMove ?? curr.moveAndHoldStory.currentMove,
                      hurdle: cloud.hurdle ?? curr.moveAndHoldStory.hurdle,
                      hurdleLevel: cloud.hurdleLevel ?? curr.moveAndHoldStory.hurdleLevel,
                    },
                    progressNotes:
                      cloud.progressNotes && cloud.progressNotes.length > 0
                        ? cloud.progressNotes
                        : curr.progressNotes,
                  })
                );
              });
            })
            .catch(() => {
              // Offline fallback keeps local state intact
            });
        }
      } else {
        setFirebaseUser(null);
        setFirebaseLastSyncedAt(null);
      }
    });
    return () => unsub();
  }, []);

  // Debounced automatic Firestore sync when verified Firebase user is connected
  useEffect(() => {
    if (!firebaseUser?.uid || !firebaseUser.emailVerified) return;
    const cleanCode = normalizeArcCode(profile.syncCode || "");
    if (!profile.name.trim() || !isValidArcCodeFormat(cleanCode)) return;

    const notesSig = JSON.stringify(
      (profile.progressNotes ?? []).slice(0, 20).map((n) => [n.id, n.title, n.content, n.impact])
    );
    const notesChanged = notesSig !== lastFirebaseNotesSignatureRef.current;

    const fingerprint = JSON.stringify({
      uid: firebaseUser.uid,
      syncCode: cleanCode,
      name: profile.name.trim(),
      hasArcPin: Boolean(profile.hasArcPin),
      pinHash: isStrongPbkdf2Hash(profile.arcPinHash) ? profile.arcPinHash : "",
      emailHash: isStrongPbkdf2Hash(profile.recoveryEmailHash) ? profile.recoveryEmailHash : "",
      mask: profile.recoveryEmailMask || "",
      cardCreated: Boolean(profile.cardCreated),
      lifeDeck: profile.lifeDeck,
      baseLifeDeck: profile.baseLifeDeck,
      semuLog: profile.semuLog,
      innerStates: profile.innerStates,
      relationshipLens: profile.relationshipLens,
      cardFrame: profile.keyCardStyle.frame,
      moveAndHoldStory: profile.moveAndHoldStory,
      notesSig,
    });
    if (fingerprint === lastFirebaseFingerprintRef.current) return;

    const timer = window.setTimeout(() => {
      const prevCode =
        lastFirebaseCodeRef.current && lastFirebaseCodeRef.current !== cleanCode
          ? lastFirebaseCodeRef.current
          : undefined;
      void syncUserArcToFirebase({
        uid: firebaseUser.uid,
        profile,
        previousSyncCode: prevCode,
        syncNotes: notesChanged,
      })
        .then(() => {
          lastFirebaseCodeRef.current = cleanCode;
          lastFirebaseNotesSignatureRef.current = notesSig;
          lastFirebaseFingerprintRef.current = fingerprint;
          setFirebaseLastSyncedAt(Date.now());
          setFirebaseSyncError(null);
        })
        .catch(() => {
          // Keep local flow responsive even if Firestore write fails offline
        });
    }, 1800);

    return () => window.clearTimeout(timer);
  }, [firebaseUser, profile]);

  // Persist notification drawer state
  useEffect(() => {
    try {
      localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(notifications));
    } catch {
      // Ignore storage quota errors
    }
  }, [notifications]);

  const handleCopyShareCode = async () => {
    // Always copy short ARC ticket format (ARC-USERNAME-UNIQUECODE)
    const textToCopy = shortSyncCode;
    try {
      if (profile.name.trim() && shortSyncCode) {
        const vault = loadArcVault();
        vault[normalizeArcCode(shortSyncCode)] = stripPlaintextRecoveryEmail(profile);
        localStorage.setItem(ARC_VAULT_KEY, JSON.stringify(vault));
      }
      await navigator.clipboard.writeText(textToCopy);
    } catch {
      const el = document.createElement("textarea");
      el.value = textToCopy;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
    }
    setShareCopied(true);
    setTimeout(() => setShareCopied(false), 2200);
  };

  const persistProfileSnapshotToServer = useCallback(
    async (nextProfile: PotentialKeyProfile, previousSyncCodeOverride?: string) => {
      if (!nextProfile.name.trim() || !nextProfile.syncCode) return;
      const cleanCode = normalizeArcCode(nextProfile.syncCode);
      const prevCandidate = normalizeArcCode(
        previousSyncCodeOverride ?? lastServerSyncCodeRef.current ?? ""
      );
      try {
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (arcSessionTokenRef.current) {
          headers.Authorization = `Bearer ${arcSessionTokenRef.current}`;
        }
        const res = await fetch("/api/arc/sync-account", {
          method: "POST",
          headers,
          body: JSON.stringify({
            syncCode: cleanCode,
            ...(prevCandidate && prevCandidate !== cleanCode ? { previousSyncCode: prevCandidate } : {}),
            profile: stripAllArcSecrets(nextProfile),
          }),
        });
        if (res.ok) {
          const data = (await res.json().catch(() => ({}))) as { sessionToken?: string };
          if (typeof data.sessionToken === "string" && data.sessionToken) {
            arcSessionTokenRef.current = data.sessionToken;
          }
          lastServerSyncCodeRef.current = cleanCode;
        }
      } catch {
        // Offline / non-blocking sync
      }
    },
    []
  );

  const handleLookupArcLoginStatus = async (rawCode: string): Promise<{
    found: boolean;
    hasPin: boolean;
    hasRecoveryEmail: boolean;
    recoveryEmailMask: string;
    normalizedCode: string;
    error?: string;
  }> => {
    const trimmed = rawCode.trim();
    if (!trimmed) {
      return {
        found: false,
        hasPin: false,
        hasRecoveryEmail: false,
        recoveryEmailMask: "",
        normalizedCode: "",
        error: "Masukkan Kode ARC terlebih dahulu.",
      };
    }

    const upperKey = normalizeArcCode(trimmed);
    const vault = loadArcVault();
    const vaulted = vault[upperKey];

    type ServerArcCheckResponse = {
      found?: boolean;
      hasPin?: boolean;
      hasRecoveryEmail?: boolean;
      recoveryEmailMask?: string;
    };
    let serverCheck: ServerArcCheckResponse | null = null;
    try {
      const res = await fetch("/api/arc/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ syncCode: upperKey }),
      });
      if (res.ok) {
        serverCheck = (await res.json()) as ServerArcCheckResponse;
      }
    } catch {
      // Fallback to local vault cleanly
    }

    let firebaseFound = false;
    if (!vaulted && !serverCheck?.found) {
      try {
        const fbFound = await lookupPublicArcCodeInFirebase(upperKey);
        if (fbFound) firebaseFound = true;
      } catch {
        // Offline / unauthenticated fallback
      }
    }

    if (vaulted || serverCheck?.found || firebaseFound) {
      const hasPin = Boolean(vaulted?.hasArcPin || serverCheck?.hasPin);
      const hasRecoveryEmail = Boolean(
        vaulted?.recoveryEmailHash || serverCheck?.hasRecoveryEmail
      );
      const recoveryEmailMask =
        vaulted?.recoveryEmailMask || serverCheck?.recoveryEmailMask || "";
      return {
        found: true,
        hasPin,
        hasRecoveryEmail,
        recoveryEmailMask,
        normalizedCode: upperKey,
      };
    }

    const decoded = decodeShareCode(trimmed);
    if (!decoded) {
      return {
        found: false,
        hasPin: false,
        hasRecoveryEmail: false,
        recoveryEmailMask: "",
        normalizedCode: upperKey,
        error: "Kode ARC tidak dikenali. Gunakan format ARC-NAMA-KODE.",
      };
    }

    return {
      found: true,
      hasPin: false,
      hasRecoveryEmail: false,
      recoveryEmailMask: "",
      normalizedCode: decoded.syncCode || upperKey,
    };
  };

  const handleRedeemArcTicket = async (
    rawCode: string,
    pin?: string
  ): Promise<{
    ok: boolean;
    requiresPin?: boolean;
    hasRecoveryEmail?: boolean;
    recoveryEmailMask?: string;
    error?: string;
  }> => {
    const trimmed = rawCode.trim();
    if (!trimmed) {
      return { ok: false, error: "Masukkan Kode ARC terlebih dahulu." };
    }
    const upperKey = normalizeArcCode(trimmed);
    const vault = loadArcVault();
    const vaulted = vault[upperKey];

    type ServerArcRedeemCheck = {
      found?: boolean;
      hasPin?: boolean;
      hasRecoveryEmail?: boolean;
      recoveryEmailMask?: string;
      profileSnapshot?: Partial<PotentialKeyProfile>;
      sessionToken?: string;
    };
    let serverCheck: ServerArcRedeemCheck | null = null;
    try {
      const res = await fetch("/api/arc/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ syncCode: upperKey }),
      });
      if (res.ok) {
        serverCheck = (await res.json()) as ServerArcRedeemCheck;
        if (typeof serverCheck.sessionToken === "string" && serverCheck.sessionToken) {
          arcSessionTokenRef.current = serverCheck.sessionToken;
        }
      }
    } catch {
      // Offline mode continues using local vault
    }

    const requiresPin = Boolean(vaulted?.hasArcPin || serverCheck?.hasPin);
    const hasRecoveryEmail = Boolean(
      vaulted?.recoveryEmailHash || serverCheck?.hasRecoveryEmail
    );
    const recoveryEmailMask =
      vaulted?.recoveryEmailMask || serverCheck?.recoveryEmailMask || "";

    if (requiresPin) {
      const cleanPin = (pin || "").trim();
      if (!cleanPin) {
        return {
          ok: false,
          requiresPin: true,
          hasRecoveryEmail,
          recoveryEmailMask,
        };
      }
      if (!isValidArcPin(cleanPin)) {
        return {
          ok: false,
          requiresPin: true,
          hasRecoveryEmail,
          recoveryEmailMask,
          error: "PIN harus terdiri dari 6 angka.",
        };
      }

      let verified = false;
      let serverSnapshot: Partial<PotentialKeyProfile> | undefined;

      if (vaulted?.arcPinHash) {
        verified = await verifyArcSecret(cleanPin, upperKey, vaulted.arcPinHash);
      }

      if (!verified || serverCheck?.hasPin) {
        try {
          const verifyRes = await fetch("/api/arc/verify-pin", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ syncCode: upperKey, pin: cleanPin }),
          });
          if (verifyRes.ok) {
            const vData = (await verifyRes.json()) as {
              ok?: boolean;
              profileSnapshot?: Partial<PotentialKeyProfile>;
              sessionToken?: string;
            };
            if (vData.ok) {
              verified = true;
              serverSnapshot = vData.profileSnapshot;
              if (typeof vData.sessionToken === "string" && vData.sessionToken) {
                arcSessionTokenRef.current = vData.sessionToken;
              }
            }
          } else if (verifyRes.status === 401 || verifyRes.status === 429) {
            const errBody = (await verifyRes.json().catch(() => ({}))) as { error?: string };
            if (!verified) {
              return {
                ok: false,
                requiresPin: true,
                hasRecoveryEmail,
                recoveryEmailMask,
                error: errBody.error || "PIN 6 angka salah.",
              };
            }
          }
        } catch {
          // Local verification result stands if server unavailable
        }
      }

      if (!verified) {
        return {
          ok: false,
          requiresPin: true,
          hasRecoveryEmail,
          recoveryEmailMask,
          error: "PIN 6 angka salah. Periksa kembali atau klik Lupa PIN?",
        };
      }

      const sourceData = vaulted || serverSnapshot;
      if (sourceData) {
        // Auto-upgrade legacy SHA-256 hashes to PBKDF2-SHA256 upon verified login
        const pinHash = isStrongPbkdf2Hash(vaulted?.arcPinHash)
          ? vaulted!.arcPinHash!
          : await hashArcSecret(cleanPin, upperKey);
        const restored = stripPlaintextRecoveryEmail(
          recalculateProfile({
            ...createInitialProfile(),
            ...sourceData,
            hasArcPin: true,
            arcPinHash: pinHash,
            recoveryEmailMask: recoveryEmailMask || sourceData.recoveryEmailMask,
          })
        );
        lastServerSyncCodeRef.current = normalizeArcCode(restored.syncCode);
        setProfile(restored);
        setActiveStep(1);
        setOnboardingStage("app");
        triggerSyncNotice(`Selamat datang kembali, ${restored.name || upperKey}!`);
        return { ok: true };
      }
    }

    if (vaulted || serverCheck?.profileSnapshot) {
      const restored = stripPlaintextRecoveryEmail(
        recalculateProfile({
          ...createInitialProfile(),
          ...(vaulted || serverCheck?.profileSnapshot),
        })
      );
      lastServerSyncCodeRef.current = normalizeArcCode(restored.syncCode);
      setProfile(restored);
      setActiveStep(1);
      setOnboardingStage("app");
      triggerSyncNotice(`Selamat datang kembali, ${restored.name}!`);
      return { ok: true };
    }

    let firebasePublic: { syncCode: string; name: string; lifeDeck: LifeDeckScores } | null = null;
    try {
      firebasePublic = await lookupPublicArcCodeInFirebase(upperKey);
    } catch {
      // Fallback to deterministic share decode offline
    }

    if (firebasePublic) {
      const base = createInitialProfile();
      const restored = recalculateProfile({
        ...base,
        name: firebasePublic.name,
        syncCode: firebasePublic.syncCode,
        baseLifeDeck: { ...firebasePublic.lifeDeck },
        lifeDeck: { ...firebasePublic.lifeDeck },
      });
      lastServerSyncCodeRef.current = normalizeArcCode(restored.syncCode);
      setProfile(restored);
      setActiveStep(1);
      setOnboardingStage("app");
      triggerSyncNotice(`Tiket ARC diterima untuk ${restored.name}.`);
      return { ok: true };
    }

    const decoded = decodeShareCode(trimmed);
    if (!decoded) {
      return { ok: false, error: "Kode ARC tidak dikenali. Gunakan format ARC-NAMA-KODE." };
    }

    const base = createInitialProfile();
    const restored = recalculateProfile({
      ...base,
      name: decoded.name,
      syncCode: decoded.syncCode || withUpdatedArcUsername(base.syncCode, decoded.name),
      baseLifeDeck: { ...decoded.lifeDeck },
      lifeDeck: { ...decoded.lifeDeck },
    });
    lastServerSyncCodeRef.current = normalizeArcCode(restored.syncCode);
    setProfile(restored);
    setActiveStep(1);
    setOnboardingStage("app");
    triggerSyncNotice(`Tiket ARC diterima untuk ${restored.name}.`);
    return { ok: true };
  };

  const handleRecoverArcPinWithEmail = async (
    rawCode: string,
    email: string,
    newPin?: string
  ): Promise<{
    ok: boolean;
    verified?: boolean;
    resetDone?: boolean;
    recoveryEmailMask?: string;
    error?: string;
  }> => {
    const upperKey = normalizeArcCode(rawCode);
    const cleanEmail = normalizeRecoveryEmail(email);
    if (!isValidRecoveryEmail(cleanEmail)) {
      return { ok: false, error: "Masukkan alamat email pemulihan yang valid." };
    }

    const vault = loadArcVault();
    const vaulted = vault[upperKey];
    let verified = false;
    let serverResetDone = false;
    let serverSnapshot: Partial<PotentialKeyProfile> | undefined;
    let emailMask =
      vaulted?.recoveryEmailMask || maskRecoveryEmail(cleanEmail);

    const expectedEmailHash = vaulted?.recoveryEmailHash;

    if (expectedEmailHash) {
      verified = await verifyArcSecret(cleanEmail, upperKey, expectedEmailHash);
    }

    if (!verified || newPin !== undefined) {
      try {
        const res = await fetch("/api/arc/recover-pin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            syncCode: upperKey,
            email: cleanEmail,
            ...(newPin !== undefined ? { newPin: newPin.trim() } : {}),
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          verified?: boolean;
          resetDone?: boolean;
          recoveryEmailMask?: string;
          profileSnapshot?: Partial<PotentialKeyProfile>;
          sessionToken?: string;
          error?: string;
        };
        if (res.ok && data.ok) {
          verified = true;
          serverResetDone = Boolean(data.resetDone);
          serverSnapshot = data.profileSnapshot;
          if (data.recoveryEmailMask) emailMask = data.recoveryEmailMask;
          if (typeof data.sessionToken === "string" && data.sessionToken) {
            arcSessionTokenRef.current = data.sessionToken;
          }
        } else if (!verified) {
          return {
            ok: false,
            error: data.error || "Email pemulihan tidak cocok.",
          };
        }
      } catch {
        // Offline fallback relies on local hash check
      }
    }

    if (!verified) {
      return {
        ok: false,
        error: expectedEmailHash
          ? "Email tidak cocok dengan email pemulihan yang terdaftar."
          : "Kode ARC ini belum memiliki email pemulihan terdaftar.",
      };
    }

    if (newPin === undefined) {
      return { ok: true, verified: true, resetDone: false, recoveryEmailMask: emailMask };
    }

    const cleanPin = newPin.trim();
    if (!isValidArcPin(cleanPin)) {
      return { ok: false, verified: true, error: "PIN baru harus berupa 6 angka." };
    }

    const newPinHash = await hashArcSecret(cleanPin, upperKey);
    const emailHash = isStrongPbkdf2Hash(expectedEmailHash)
      ? expectedEmailHash!
      : await hashArcSecret(cleanEmail, upperKey);
    const sourceData = vaulted || serverSnapshot;

    const restored = stripPlaintextRecoveryEmail(
      recalculateProfile({
        ...createInitialProfile(),
        ...(sourceData ?? {}),
        syncCode: upperKey,
        hasArcPin: true,
        arcPinHash: newPinHash,
        recoveryEmailHash: emailHash,
        recoveryEmailMask: emailMask,
      })
    );

    try {
      const nextVault = loadArcVault();
      nextVault[upperKey] = restored;
      localStorage.setItem(ARC_VAULT_KEY, JSON.stringify(nextVault));
    } catch {
      // Ignore storage error
    }

    if (!serverResetDone) {
      void persistProfileSnapshotToServer(restored);
    }

    lastServerSyncCodeRef.current = upperKey;
    setProfile(restored);
    setActiveStep(1);
    setOnboardingStage("app");
    triggerSyncNotice("PIN 6 angka baru berhasil diatur & masuk ke profil.");
    return { ok: true, verified: true, resetDone: true, recoveryEmailMask: emailMask };
  };

  const handleSetupArcPin = async (payload: {
    newPin: string;
    currentPin?: string;
    verifiedEmail?: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    const cleanNew = payload.newPin.trim();
    if (!isValidArcPin(cleanNew)) {
      return { ok: false, error: "PIN harus terdiri dari tepat 6 angka." };
    }

    const upperKey = normalizeArcCode(profile.syncCode);
    if (profile.hasArcPin && profile.arcPinHash) {
      let authorized = false;
      if (payload.currentPin) {
        authorized = await verifyArcSecret(payload.currentPin.trim(), upperKey, profile.arcPinHash);
      }
      if (!authorized && payload.verifiedEmail) {
        const cleanEmail = normalizeRecoveryEmail(payload.verifiedEmail);
        if (profile.recoveryEmailHash) {
          authorized = await verifyArcSecret(cleanEmail, upperKey, profile.recoveryEmailHash);
        }
      }
      if (!authorized) {
        return {
          ok: false,
          error: payload.verifiedEmail
            ? "Email pemulihan tidak cocok."
            : "PIN saat ini salah. Coba lagi atau gunakan email pemulihan.",
        };
      }
    }

    const nextHash = await hashArcSecret(cleanNew, upperKey);
    const updatedProfile: PotentialKeyProfile = stripPlaintextRecoveryEmail({
      ...profile,
      hasArcPin: true,
      arcPinHash: nextHash,
    });

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (arcSessionTokenRef.current) {
        headers.Authorization = `Bearer ${arcSessionTokenRef.current}`;
      }
      const res = await fetch("/api/arc/sync-account", {
        method: "POST",
        headers,
        body: JSON.stringify({
          syncCode: upperKey,
          newPin: cleanNew,
          ...(payload.currentPin ? { currentPin: payload.currentPin.trim() } : {}),
          ...(payload.verifiedEmail ? { verifiedRecoveryEmail: normalizeRecoveryEmail(payload.verifiedEmail) } : {}),
          profile: stripAllArcSecrets(updatedProfile),
        }),
      });
      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as { sessionToken?: string };
        if (typeof data.sessionToken === "string" && data.sessionToken) {
          arcSessionTokenRef.current = data.sessionToken;
        }
        lastServerSyncCodeRef.current = upperKey;
      } else if (res.status === 403 || res.status === 400) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        return { ok: false, error: errData.error || "Verifikasi PIN ditolak oleh server." };
      }
    } catch {
      // Offline mode continues using local PBKDF2-SHA256 hash
    }

    try {
      const vault = loadArcVault();
      vault[upperKey] = updatedProfile;
      localStorage.setItem(ARC_VAULT_KEY, JSON.stringify(vault));
    } catch {
      // Ignore quota errors
    }

    setProfile(updatedProfile);
    if (firebaseUser?.uid && firebaseUser.emailVerified && updatedProfile.name.trim()) {
      void syncUserArcToFirebase({
        uid: firebaseUser.uid,
        profile: updatedProfile,
      }).then(() => setFirebaseLastSyncedAt(Date.now())).catch(() => {});
    }
    triggerSyncNotice(
      profile.hasArcPin
        ? "PIN 6 angka Kode ARC berhasil diperbarui."
        : "PIN 6 angka Kode ARC aktif."
    );
    return { ok: true };
  };

  const handleUpdateRecoveryEmail = async (
    rawEmail: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanEmail = normalizeRecoveryEmail(rawEmail);
    if (!isValidRecoveryEmail(cleanEmail)) {
      return { ok: false, error: "Masukkan alamat email yang valid (contoh: nama@domain.com)." };
    }
    const upperKey = normalizeArcCode(profile.syncCode);
    const emailHash = await hashArcSecret(cleanEmail, upperKey);
    const emailMask = maskRecoveryEmail(cleanEmail);

    const updatedProfile: PotentialKeyProfile = stripPlaintextRecoveryEmail({
      ...profile,
      recoveryEmailHash: emailHash,
      recoveryEmailMask: emailMask,
    });

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (arcSessionTokenRef.current) {
        headers.Authorization = `Bearer ${arcSessionTokenRef.current}`;
      }
      const res = await fetch("/api/arc/sync-account", {
        method: "POST",
        headers,
        body: JSON.stringify({
          syncCode: upperKey,
          recoveryEmail: cleanEmail,
          profile: stripAllArcSecrets(updatedProfile),
        }),
      });
      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as { sessionToken?: string };
        if (typeof data.sessionToken === "string" && data.sessionToken) {
          arcSessionTokenRef.current = data.sessionToken;
        }
        lastServerSyncCodeRef.current = upperKey;
      } else if (res.status === 403 || res.status === 400) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        return {
          ok: false,
          error: errData.error || "Sesi belum terverifikasi untuk mengubah email pemulihan.",
        };
      }
    } catch {
      // Offline mode uses local PBKDF2 hash
    }

    try {
      const vault = loadArcVault();
      vault[upperKey] = updatedProfile;
      localStorage.setItem(ARC_VAULT_KEY, JSON.stringify(vault));
    } catch {
      // Ignore quota errors
    }

    setProfile(updatedProfile);
    if (firebaseUser?.uid && firebaseUser.emailVerified && updatedProfile.name.trim()) {
      void syncUserArcToFirebase({
        uid: firebaseUser.uid,
        profile: updatedProfile,
      }).then(() => setFirebaseLastSyncedAt(Date.now())).catch(() => {});
    }
    triggerSyncNotice(`Email pemulihan (${emailMask}) tersimpan.`);
    return { ok: true };
  };

  const handleConnectFirebaseGoogle = async () => {
    setFirebaseSyncBusy(true);
    setFirebaseSyncError(null);
    try {
      const user = await signInWithGoogleForArc();
      setFirebaseUser({
        uid: user.uid,
        email: user.email,
        emailVerified: user.emailVerified,
        displayName: user.displayName,
      });

      const cloud = await loadUserArcFromFirebase(user.uid);
      const localUntouched = !profile.name.trim() && !profile.hasArcPin;
      if (cloud && (localUntouched || normalizeArcCode(cloud.syncCode) === normalizeArcCode(profile.syncCode))) {
        const restored = stripPlaintextRecoveryEmail(
          recalculateProfile({
            ...createInitialProfile(),
            ...profile,
            name: cloud.displayName || profile.name,
            syncCode: cloud.syncCode,
            hasArcPin: Boolean(cloud.hasPin && (cloud.pinHash || profile.arcPinHash)),
            arcPinHash: cloud.pinHash || profile.arcPinHash,
            recoveryEmailHash: cloud.recoveryEmailHash || profile.recoveryEmailHash,
            recoveryEmailMask: cloud.recoveryEmailMask || profile.recoveryEmailMask,
            cardCreated: cloud.cardCreated ?? profile.cardCreated,
            baseLifeDeck: cloud.baseLifeDeck ?? profile.baseLifeDeck,
            lifeDeck: cloud.lifeDeck ?? profile.lifeDeck,
            semuLog: cloud.semuLog ?? profile.semuLog,
            innerStates: cloud.innerStates ?? profile.innerStates,
            relationshipLens: cloud.relationshipLens ?? profile.relationshipLens,
            keyCardStyle: cloud.cardFrame
              ? { ...profile.keyCardStyle, frame: cloud.cardFrame }
              : profile.keyCardStyle,
            moveAndHoldStory: {
              ...profile.moveAndHoldStory,
              desireTargetArea: cloud.desireTargetArea ?? profile.moveAndHoldStory.desireTargetArea,
              desireGoal: cloud.desireGoal ?? profile.moveAndHoldStory.desireGoal,
              currentMove: cloud.currentMove ?? profile.moveAndHoldStory.currentMove,
              hurdle: cloud.hurdle ?? profile.moveAndHoldStory.hurdle,
              hurdleLevel: cloud.hurdleLevel ?? profile.moveAndHoldStory.hurdleLevel,
            },
            progressNotes:
              cloud.progressNotes && cloud.progressNotes.length > 0
                ? cloud.progressNotes
                : profile.progressNotes,
          })
        );
        lastFirebaseCodeRef.current = normalizeArcCode(restored.syncCode);
        setProfile(restored);
        setFirebaseLastSyncedAt(Date.now());
        triggerSyncNotice("Akun Google terhubung & data ARC dipulihkan dari Firebase.");
      } else if (profile.name.trim()) {
        await syncUserArcToFirebase({
          uid: user.uid,
          profile,
          previousSyncCode: lastFirebaseCodeRef.current,
          syncNotes: true,
        });
        lastFirebaseCodeRef.current = normalizeArcCode(profile.syncCode);
        setFirebaseLastSyncedAt(Date.now());
        triggerSyncNotice("Kode ARC, PIN & data profil tersimpan rapi ke Firebase.");
      } else {
        triggerSyncNotice("Akun Google terhubung ke Firebase.");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("popup-closed-by-user")) {
        setFirebaseSyncError("Masuk Google dibatalkan.");
      } else {
        setFirebaseSyncError("Gagal menghubungkan akun Google Firebase. Coba lagi.");
      }
    } finally {
      setFirebaseSyncBusy(false);
    }
  };

  const handleSyncFirebaseNow = async () => {
    if (!firebaseUser?.uid) return;
    if (!profile.name.trim()) {
      setFirebaseSyncError("Isi nama pada kartu terlebih dahulu sebelum sinkronisasi.");
      return;
    }
    setFirebaseSyncBusy(true);
    setFirebaseSyncError(null);
    try {
      const cleanCode = normalizeArcCode(profile.syncCode);
      const prevCode =
        lastFirebaseCodeRef.current && lastFirebaseCodeRef.current !== cleanCode
          ? lastFirebaseCodeRef.current
          : undefined;
      await syncUserArcToFirebase({
        uid: firebaseUser.uid,
        profile,
        previousSyncCode: prevCode,
        syncNotes: true,
      });
      lastFirebaseCodeRef.current = cleanCode;
      setFirebaseLastSyncedAt(Date.now());
      triggerSyncNotice("Kode ARC, PIN & data profil diperbarui di Firebase.");
    } catch {
      setFirebaseSyncError("Sinkronisasi ke Firebase gagal. Periksa koneksi lalu coba lagi.");
    } finally {
      setFirebaseSyncBusy(false);
    }
  };

  const handleDisconnectFirebase = async () => {
    setFirebaseSyncBusy(true);
    setFirebaseSyncError(null);
    try {
      await signOutFirebaseArc();
      setFirebaseUser(null);
      setFirebaseLastSyncedAt(null);
      lastFirebaseFingerprintRef.current = "";
      triggerSyncNotice("Koneksi Firebase diputus. Data lokal tetap aman.");
    } finally {
      setFirebaseSyncBusy(false);
    }
  };

  const handleSwitchArcAccount = () => {
    // Save sanitized current active profile (without plaintext recoveryEmail) into vault & server before switching
    try {
      const safeProfile = stripPlaintextRecoveryEmail(profile);
      if (safeProfile.name.trim() && safeProfile.syncCode) {
        const vault = loadArcVault();
        vault[normalizeArcCode(safeProfile.syncCode)] = safeProfile;
        localStorage.setItem(ARC_VAULT_KEY, JSON.stringify(vault));
        void persistProfileSnapshotToServer(safeProfile);
      }
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage error
    }

    arcSessionTokenRef.current = null;
    setShowProfileShare(false);
    setShowBarcodeZoom(false);
    setShowNotifications(false);
    const fresh = createFreshAppProfile();
    lastServerSyncCodeRef.current = normalizeArcCode(fresh.syncCode);
    setProfile(fresh);
    setActiveStep(1);
    setOnboardingStage("name");
  };

  const handleChangeBaseScore = (area: LifeAreaKey, value: number) => {
    setProfile((prev) =>
      recalculateProfile({
        ...prev,
        baseLifeDeck: { ...prev.baseLifeDeck, [area]: value },
      })
    );
    triggerSyncNotice("Poin Navax diperbarui.");
  };

  const handleChangeBranchScore = (area: LifeAreaKey, branchIndex: number, value: number | null) => {
    setProfile((prev) => {
      const nextAreaBranches = { ...(prev.branches[area] ?? {}) };
      const nextOverrides = { ...prev.expertSync.manualOverrides };
      const overrideKey = `${area}:${branchIndex}`;

      if (value === null) {
        delete nextAreaBranches[branchIndex];
        delete nextOverrides[overrideKey];
      } else {
        nextAreaBranches[branchIndex] = value;
        nextOverrides[overrideKey] = true;
      }

      return recalculateProfile({
        ...prev,
        branches: { ...prev.branches, [area]: nextAreaBranches },
        expertSync: { ...prev.expertSync, manualOverrides: nextOverrides },
      });
    });
    triggerSyncNotice("Indikator aspek & Navax diperbarui.");
  };

  const handleChangeQuickCheckIn = (area: LifeAreaKey, value: number) => {
    setProfile((prev) =>
      recalculateProfile({
        ...prev,
        quickCheckIn: { ...prev.quickCheckIn, [area]: value },
      })
    );
    triggerSyncNotice("Check-in harian tersimpan ke Navax.");
  };

  const handleUpdatePhysicalSensory = (patch: Partial<PhysicalSensoryNotes>) => {
    setProfile((prev) =>
      recalculateProfile({
        ...prev,
        physicalSensoryNotes: {
          motorLimitation: prev.physicalSensoryNotes?.motorLimitation ?? 0,
          sensoryFatigue: prev.physicalSensoryNotes?.sensoryFatigue ?? 0,
          note: prev.physicalSensoryNotes?.note ?? "",
          ...patch,
        },
      })
    );
    triggerSyncNotice("Pemakluman daya gerak berhasil disetel.");
  };

  const handleSyncPatternToStory = (payload: {
    targetArea: LifeAreaKey;
    goal: string;
    move: string;
    hurdle: string;
    holdNote: string;
  }) => {
    setProfile((prev) => ({
      ...prev,
      moveAndHoldStory: {
        ...prev.moveAndHoldStory,
        desireTargetArea: payload.targetArea,
        desireGoal: payload.goal,
        currentMove: payload.move,
        hurdle: payload.hurdle,
        roomToHoldNote: payload.holdNote,
      },
    }));
    setActiveStep(3);
    triggerSyncNotice("Note for U disinkronkan ke Rencana Aksi.");
  };

  const handleToggleHabit = (habitId: string) => {
    setProfile((prev) =>
      recalculateProfile({
        ...prev,
        habits: prev.habits.map((h) => (h.id === habitId ? { ...h, active: !h.active } : h)),
      })
    );
    triggerSyncNotice("Kebiasaan diperbarui • Skala Bayang-Bayang menyesuaikan.");
  };

  const handleAddCustomHabit = (label: string, kind: "ritual" | "escape", area: LifeAreaKey) => {
    const newHabit: HabitItem = {
      id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: label.trim(),
      kind,
      effects: { [area]: kind === "ritual" ? 0.35 : -0.35 },
      area,
      active: true,
      isCustom: true,
    };
    setProfile((prev) =>
      recalculateProfile({
        ...prev,
        habits: [...prev.habits, newHabit],
      })
    );
    triggerSyncNotice(`Kebiasaan pribadi "${label.slice(0, 18)}" ditambahkan.`);
  };

  const handleDeleteCustomHabit = (habitId: string) => {
    setProfile((prev) =>
      recalculateProfile({
        ...prev,
        habits: prev.habits.filter((h) => h.id !== habitId),
      })
    );
    triggerSyncNotice("Kebiasaan pribadi dihapus.");
  };

  const handleSetActiveFocusAction = (action: ActiveFocusAction | null) => {
    setProfile((prev) => ({
      ...prev,
      activeFocusAction: action,
    }));
    if (action) {
      triggerSyncNotice(`Aksi fokus aktif: ${action.title.slice(0, 24)}...`);
    }
  };

  const handleCompleteFocusAction = (
    action: ActiveFocusAction,
    note?: string,
    logIdOverride?: string
  ) => {
    const now = Date.now();
    const resolvedLogId = logIdOverride || `log_${now}`;
    const dynamicDelta = computeDynamicActionDelta(profile, action.areaKey);
    const secondaryDeltas = computeSecondaryActionDeltas(profile, action.areaKey, dynamicDelta);

    const deltaLabel =
      dynamicDelta > 0
        ? `+${dynamicDelta.toFixed(1)} Poin ${action.areaKey}`
        : `Poin ${action.areaKey} terjaga (9.0)`;

    const secParts = Object.entries(secondaryDeltas).map(
      ([k, d]) => `${k} ${typeof d === "number" && d > 0 ? "+" : ""}${Number(d).toFixed(1)}`
    );
    const secStr = secParts.length > 0 ? ` · Dampak Sekunder: ${secParts.join(", ")}` : "";

    const logItem: ActionLogItem = {
      id: resolvedLogId,
      actionId: action.id,
      title: action.title,
      areaKey: action.areaKey,
      completedAtMs: now,
      impactNote: note || `Perbarui Poin: ${deltaLabel}${secStr}`,
      scope: action.scope,
      delta: dynamicDelta,
      secondaryDeltas,
    };

    const { entry: autoProgressNote } = createProgressNote({
      period: "daily",
      category: "progress",
      areaKey: action.areaKey,
      impact: "boost",
      source: "vec_hold",
      title: action.title,
      content: `${note || action.tip} (${deltaLabel}${secStr})`,
      highlightNext: profile.moveAndHoldStory.roomToHoldNote?.trim() || undefined,
      nowMs: now,
    });

    setProfile((prev) => {
      const nextBase = { ...prev.baseLifeDeck };
      const curPrimary = nextBase[action.areaKey] ?? 6;
      nextBase[action.areaKey] = Math.min(9, Math.max(-9, Math.round((curPrimary + dynamicDelta) * 10) / 10));

      for (const [secKey, secDelta] of Object.entries(secondaryDeltas)) {
        const area = secKey as LifeAreaKey;
        if (typeof secDelta === "number") {
          const curVal = nextBase[area] ?? 6;
          nextBase[area] = Math.min(9, Math.max(-9, Math.round((curVal + secDelta) * 10) / 10));
        }
      }

      const { nextStates, addedStates } = inferInnerStatesFromText(
        `${action.title} ${note || action.tip}`,
        prev.innerStates
      );

      return recalculateProfile({
        ...prev,
        baseLifeDeck: nextBase,
        innerStates: nextStates,
        activeFocusAction: null,
        actionLogs: [logItem, ...(prev.actionLogs || [])],
        progressNotes: autoProgressNote
          ? sortProgressNotes([autoProgressNote, ...(prev.progressNotes ?? [])])
          : prev.progressNotes,
      });
    });

    setNotifications((prev) => [
      {
        id: `notif_step_${now}`,
        type: "activity",
        title: `Langkah ${action.areaKey} Selesai`,
        message: `${action.title} (Perbarui Poin ${dynamicDelta > 0 ? `+${dynamicDelta.toFixed(1)}` : "Maks"}${secParts.length > 0 ? `, ${secParts.join(", ")}` : ""}). ${note || action.tip}`,
        createdAtMs: now,
        read: false,
        actionUndo: {
          kind: "manual_step",
          areaKey: action.areaKey,
          delta: dynamicDelta,
          secondaryDeltas,
          logId: resolvedLogId,
          progressNoteId: autoProgressNote?.id,
        },
      },
      ...prev,
    ]);

    triggerSyncNotice(
      dynamicDelta > 0
        ? `Perbarui Poin: +${dynamicDelta.toFixed(1)} ${action.areaKey}${secParts.length > 0 ? ` (${secParts.join(", ")})` : ""} · tercatat ke C·naiang.`
        : `Aksi selesai! Poin ${action.areaKey} optimal · tercatat ke C·naiang.`
    );
  };

  const handleRunManualStep = (areaKey: LifeAreaKey, stepTitle: string, progressNote: string) => {
    const now = Date.now();
    const action: ActiveFocusAction = {
      id: `manual_${areaKey}_${now}`,
      areaKey,
      title: stepTitle,
      tip: progressNote,
      startedAtMs: now,
      scope: moveHoldPerspective,
    };
    handleCompleteFocusAction(action, progressNote, `log_${now}`);
  };

  const handleToggleExpertEnabled = () => {
    setProfile((prev) =>
      recalculateProfile({
        ...prev,
        expertSync: { ...prev.expertSync, enabled: !prev.expertSync.enabled },
      })
    );
  };

  const handleChangeExpertMetric = <K extends keyof ExpertSyncState>(
    key: K,
    value: ExpertSyncState[K]
  ) => {
    setProfile((prev) =>
      recalculateProfile({
        ...prev,
        expertSync: { ...prev.expertSync, [key]: value },
      })
    );
  };

  const handleToggleDevice = (device: keyof SmartDevicesState) => {
    setProfile((prev) => ({
      ...prev,
      smartDevices: { ...prev.smartDevices, [device]: !prev.smartDevices[device] },
    }));
  };

  const handleSimulateSync = () => {
    setProfile((prev) => simulateDeviceSync(prev));
  };

  const handleClearOverrides = () => {
    setProfile((prev) =>
      recalculateProfile({
        ...prev,
        expertSync: { ...prev.expertSync, manualOverrides: {} },
      })
    );
  };

  const handleUpdateStory = <K extends keyof MoveAndHoldStory>(
    field: K,
    value: MoveAndHoldStory[K]
  ) => {
    setProfile((prev) => ({
      ...prev,
      moveAndHoldStory: { ...prev.moveAndHoldStory, [field]: value },
    }));
  };

  const handleUpdateDriver = (key: ActionDriverKey, value: number) => {
    setProfile((prev) => ({
      ...prev,
      actionDrivers: { ...(prev.actionDrivers ?? {}), [key]: value },
    }));
    triggerSyncNotice(`Pendorong ${key} diperbarui.`);
  };

  const handleUpdateMeasure = (key: Exclude<ContainerMeasureKey, "HAB">, value: number) => {
    setProfile((prev) => ({
      ...prev,
      containerMeasures: { ...(prev.containerMeasures ?? {}), [key]: value },
    }));
    triggerSyncNotice(`Penjaga ${key} diperbarui.`);
  };

  const handleResetTable33 = () => {
    setProfile((prev) => ({
      ...prev,
      actionDrivers: {},
      containerMeasures: {},
    }));
    triggerSyncNotice("Pilar Vec-Hold dikembalikan ke hitungan otomatis Navax.");
  };

  const handleToggleInnerState = (id: string) => {
    let changed = false;
    setProfile((prev) => {
      const nextStates = toggleInnerStateSelection(prev.innerStates, id);
      if (nextStates === prev.innerStates) return prev;
      changed = true;
      return recalculateProfile({ ...prev, innerStates: nextStates });
    });
    if (changed) {
      triggerSyncNotice("Inner States diperbarui.");
    }
  };

  const handleUpdateRipplePerson = (
    index: number,
    updater: { name?: string; avatarUrl?: string | null; areaKey?: LifeAreaKey; score?: number }
  ) => {
    setProfile((prev) => {
      const next = [...prev.ripplePeople];
      const target = next[index];
      if (!target) return prev;
      next[index] = {
        ...target,
        name: updater.name !== undefined ? updater.name : target.name,
        avatarUrl: updater.avatarUrl !== undefined ? updater.avatarUrl : target.avatarUrl,
        lifeDeck:
          updater.areaKey !== undefined && updater.score !== undefined
            ? { ...target.lifeDeck, [updater.areaKey]: updater.score }
            : target.lifeDeck,
      };
      return { ...prev, ripplePeople: next };
    });
  };

  const handleApplyPresetToSlot = (index: number, presetId: string) => {
    const preset = COMPANION_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setProfile((prev) => {
      const next = [...prev.ripplePeople];
      next[index] = {
        id: next[index]?.id ?? `person_${index}`,
        name: preset.name,
        avatarUrl: preset.avatarUrl,
        roleTag: preset.roleTag,
        desireTargetArea: preset.desireTargetArea,
        escapeHabits: preset.escapeHabits ? [...preset.escapeHabits] : [],
        lifeDeck: { ...preset.lifeDeck },
        syncSource: "simulation",
        syncStatus: "accepted",
        isSynced: true,
      };
      return { ...prev, ripplePeople: next };
    });
  };

  const handleLookupArcProfile = useCallback((rawCode: string): ArcPreviewData | null => {
    const trimmed = rawCode.trim();
    if (!trimmed) return null;
    const upper = trimmed.toUpperCase();

    // 1. Check local ARC vault
    const vault = loadArcVault();
    const vaulted = vault[upper];
    if (vaulted) {
      return {
        name: vaulted.name.trim() || "Explorer",
        syncCode: vaulted.syncCode || upper,
        avatarUrl: vaulted.avatarDataUrl || null,
        lifeDeck: { ...vaulted.lifeDeck },
      };
    }

    // 2. Check companion presets
    const matchedPreset = COMPANION_PRESETS.find((p) => {
      const normalizedName = p.name.toUpperCase().replace(/[^A-Z0-9]/g, "");
      return (
        (p.id === "preset_jan" &&
          (upper === "ARC-CHII-8K2M1" || upper === "ARC-CHEE-8K2M1" || upper === "ARC-JAN-8K2M1")) ||
        upper.startsWith(`ARC-${normalizedName}-`) ||
        upper === normalizedName
      );
    });
    if (matchedPreset) {
      const normalizedName =
        matchedPreset.name.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) || "REKAN";
      return {
        name: matchedPreset.name,
        syncCode: upper.startsWith("ARC-") ? upper : `ARC-${normalizedName}-8K2M1`,
        avatarUrl: matchedPreset.avatarUrl,
        lifeDeck: { ...matchedPreset.lifeDeck },
      };
    }

    // 3. Fallback decodeShareCode
    const decoded = decodeShareCode(trimmed);
    if (!decoded) return null;
    return {
      name: decoded.name,
      syncCode:
        decoded.syncCode ||
        (upper.startsWith("ARC-")
          ? upper
          : `ARC-${decoded.name.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6) || "USER"}-SYNC`),
      avatarUrl: null,
      lifeDeck: { ...decoded.lifeDeck },
    };
  }, []);

  const handleLookupArcProfileAsync = useCallback(
    async (rawCode: string): Promise<ArcPreviewData | null> => {
      const trimmed = rawCode.trim();
      if (!trimmed) return null;
      const upper = normalizeArcCode(trimmed);

      const vault = loadArcVault();
      const vaulted = vault[upper];
      if (vaulted) {
        return {
          name: vaulted.name.trim() || "Explorer",
          syncCode: vaulted.syncCode || upper,
          avatarUrl: vaulted.avatarDataUrl || null,
          lifeDeck: { ...vaulted.lifeDeck },
        };
      }

      if (isValidArcCodeFormat(upper)) {
        try {
          const fb = await lookupPublicArcCodeInFirebase(upper);
          if (fb) {
            return {
              name: fb.name,
              syncCode: fb.syncCode,
              avatarUrl: null,
              lifeDeck: fb.lifeDeck,
            };
          }
        } catch {
          // Offline / unauthenticated fallback
        }
      }

      return handleLookupArcProfile(rawCode);
    },
    [handleLookupArcProfile]
  );

  const handleRequestArcSyncIn = (index: number, preview: ArcPreviewData) => {
    if (
      preview.syncCode &&
      (preview.syncCode.toUpperCase() === shortSyncCode.toUpperCase() ||
        preview.syncCode.toUpperCase() === (profile.syncCode || "").toUpperCase())
    ) {
      triggerSyncNotice("Tidak dapat melakukan Co÷sync dengan diri sendiri atau kode ARC pribadi.");
      return;
    }

    const now = Date.now();
    const personId = `arc_peer_${now}_${index}`;

    setProfile((prev) => {
      const next = [...prev.ripplePeople];
      next[index] = {
        id: personId,
        name: preview.name,
        avatarUrl: preview.avatarUrl,
        roleTag: "Menunggu Persetujuan",
        lifeDeck: { ...preview.lifeDeck },
        syncCode: preview.syncCode,
        syncSource: "arc_code",
        syncStatus: "pending",
        isSynced: true,
      };
      return {
        ...prev,
        ripplePeople: next,
        rippleCount: Math.max(prev.rippleCount, 2),
        rippleApplied: false,
      };
    });

    setNotifications((prev) => [
      {
        id: `notif_syncin_${now}`,
        type: "sync_request",
        title: `Permintaan Co÷sync dengan ${preview.name}`,
        message: `Permintaan sync dari ${profile.name.trim() || "Kamu"} (${shortSyncCode}) ke ${preview.name} (${preview.syncCode}). Pemilik kode dapat menerima atau menolak dengan alasan.`,
        createdAtMs: now,
        read: false,
        fromName: preview.name,
        fromSyncCode: preview.syncCode,
        fromAvatarUrl: preview.avatarUrl,
        fromLifeDeck: { ...preview.lifeDeck },
        status: "pending",
        targetSlotIdx: index,
        syncedPersonId: personId,
      },
      ...prev,
    ]);

    triggerSyncNotice(`Permintaan telah terkirim ke ${preview.name}.`);
  };

  const handleRemoveRipplePerson = (index: number) => {
    const removed = profile.ripplePeople[index];
    if (!removed) return;
    const now = Date.now();

    setNotifications((prev) => [
      {
        id: `notif_unsync_${now}`,
        type: "sync_request",
        title: `Permintaan Un-sync dengan ${removed.name}`,
        message: `${profile.name.trim() || "Kamu"} (${shortSyncCode}) meminta pelepasan Co÷sync (Un-Sync) dengan ${removed.name} (${removed.syncCode}). Memerlukan persetujuan kedua belah pihak sebelum ter-unsync otomatis.`,
        createdAtMs: now,
        read: false,
        fromName: profile.name.trim() || "Kamu",
        fromSyncCode: shortSyncCode,
        fromAvatarUrl: profile.avatarDataUrl || null,
        status: "pending",
        syncedPersonId: removed.id,
        targetSlotIdx: index,
      },
      ...prev,
    ]);

    triggerSyncNotice(`Permintaan Un-sync terkirim ke ${removed.name}. Menunggu konfirmasi.`);
  };

  const handleToggleRippleApplied = (analysis?: {
    synergyScore: number;
    moveDelta: number;
    holdDelta: number;
    summary: string;
  }) => {
    setProfile((prev) => {
      const nextApplied = !prev.rippleApplied;
      const nextSnapshots =
        nextApplied && analysis
          ? [
              {
                id: `snap_${Date.now()}`,
                createdAt: new Date().toISOString(),
                lens: prev.relationshipLens,
                participantCount: prev.rippleCount,
                synergyScore: analysis.synergyScore,
                moveDelta: analysis.moveDelta,
                holdDelta: analysis.holdDelta,
                summary: analysis.summary,
              },
              ...prev.rippleSnapshots.slice(0, 9),
            ]
          : prev.rippleSnapshots;

      return {
        ...prev,
        rippleApplied: nextApplied,
        rippleSnapshots: nextSnapshots,
      };
    });
  };

  const handleSendSyncInvite = (companionName: string) => {
    const newNotif: SyncNotificationItem = {
      id: `notif_invite_${Date.now()}`,
      type: "activity",
      title: `Notifikasi Co÷sync Terkirim ke ${companionName}`,
      message: `${profile.name.trim() || "Kamu"} (${shortSyncCode}) mengirim ajakan sinkronisasi ARC.`,
      createdAtMs: Date.now(),
      read: false,
      fromName: profile.name.trim() || "Kamu",
      fromSyncCode: shortSyncCode,
    };
    setNotifications((prev) => [newNotif, ...prev]);
    triggerSyncNotice(`Notifikasi sync dikirim ke ${companionName}.`);
  };

  const handleAcceptSyncRequest = (notificationId: string) => {
    const target = notifications.find((n) => n.id === notificationId);
    if (!target) return;

    const resolvedPersonId = target.syncedPersonId ?? `peer_${Date.now()}`;

    setNotifications((prev) =>
      prev.map((n) =>
        n.id === notificationId
          ? {
              ...n,
              status: "accepted",
              read: true,
              type: "sync_accepted",
              syncedPersonId: resolvedPersonId,
              undone: false,
            }
          : n
      )
    );

    if (target.fromName && target.fromLifeDeck) {
      setProfile((prev) => {
        const nextPeople = [...prev.ripplePeople];
        const existingIdx = nextPeople.findIndex(
          (p) =>
            (target.syncedPersonId && p.id === target.syncedPersonId) ||
            (target.fromSyncCode && p.syncCode === target.fromSyncCode)
        );
        const slotIdx = existingIdx >= 0 ? existingIdx : target.targetSlotIdx ?? 0;

        nextPeople[slotIdx] = {
          id: existingIdx >= 0 ? nextPeople[existingIdx].id : resolvedPersonId,
          name: target.fromName!,
          avatarUrl: target.fromAvatarUrl ?? null,
          roleTag: "Co÷sync Aktif",
          lifeDeck: { ...target.fromLifeDeck! },
          syncCode: target.fromSyncCode,
          syncSource: "accepted_request",
          syncStatus: "accepted",
          isSynced: true,
        };
        return {
          ...prev,
          ripplePeople: nextPeople,
          rippleCount: Math.max(prev.rippleCount, 2),
        };
      });
    }
    triggerSyncNotice(`Co÷sync dengan ${target.fromName || "Rekan"} diterima.`);
  };

  const handleRejectSyncRequest = (notificationId: string, reason?: string) => {
    const target = notifications.find((n) => n.id === notificationId);
    setNotifications((prev) =>
      prev.map((n) =>
        n.id === notificationId
          ? { ...n, status: "rejected", read: true, rejectReason: reason, type: "sync_rejected" }
          : n
      )
    );
    if (target) {
      setProfile((prev) => ({
        ...prev,
        ripplePeople: prev.ripplePeople.filter(
          (p) =>
            !(
              p.syncStatus === "pending" &&
              ((target.syncedPersonId && p.id === target.syncedPersonId) ||
                (target.fromSyncCode && p.syncCode === target.fromSyncCode))
            )
        ),
      }));
    }
    triggerSyncNotice(
      reason
        ? `Co÷sync dari ${target?.fromName || "Rekan"} ditolak.`
        : `Permintaan sync ditolak.`
    );
  };

  const handleUnsyncFromNotification = (notificationId: string) => {
    const target = notifications.find((n) => n.id === notificationId);
    if (!target) return;

    setNotifications((prev) =>
      prev.map((n) =>
        n.id === notificationId ? { ...n, undone: true, read: true } : n
      )
    );

    setProfile((prev) => {
      const remaining = prev.ripplePeople.filter(
        (p) =>
          !(
            (target.syncedPersonId && p.id === target.syncedPersonId) ||
            (target.fromSyncCode && p.syncCode === target.fromSyncCode) ||
            (target.fromName &&
              p.name === target.fromName &&
              (p.syncSource === "arc_code" || p.syncSource === "accepted_request"))
          )
      );
      const acceptedLeft = remaining.filter((p) => p.isSynced && p.syncStatus !== "pending");
      return {
        ...prev,
        ripplePeople: remaining,
        rippleApplied: acceptedLeft.length > 0 ? prev.rippleApplied : false,
      };
    });

    triggerSyncNotice(`Co÷sync dengan ${target.fromName || "Rekan"} telah dilepas (Un-Sync).`);
  };

  const handleUndoActivity = (notificationId: string) => {
    const target = notifications.find((n) => n.id === notificationId);
    if (!target || target.undone || !target.actionUndo) return;

    const { areaKey, delta, secondaryDeltas, logId, progressNoteId } = target.actionUndo;
    setProfile((prev) => {
      const nextBase = { ...prev.baseLifeDeck };
      const curScore = nextBase[areaKey] ?? 0;
      nextBase[areaKey] = Math.max(-9, Math.min(9, Math.round((curScore - delta) * 10) / 10));

      if (secondaryDeltas) {
        for (const [secKey, secDelta] of Object.entries(secondaryDeltas)) {
          const area = secKey as LifeAreaKey;
          if (typeof secDelta === "number") {
            const curVal = nextBase[area] ?? 0;
            nextBase[area] = Math.max(-9, Math.min(9, Math.round((curVal - secDelta) * 10) / 10));
          }
        }
      }

      return recalculateProfile({
        ...prev,
        baseLifeDeck: nextBase,
        actionLogs: logId
          ? (prev.actionLogs || []).filter((log) => log.id !== logId)
          : prev.actionLogs,
        progressNotes: progressNoteId
          ? (prev.progressNotes || []).filter((note) => note.id !== progressNoteId)
          : prev.progressNotes,
      });
    });

    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, undone: true, read: true } : n))
    );
    triggerSyncNotice(`Aktivitas ${areaKey} dibatalkan (poin utama & sekunder dikembalikan).`);
  };

  const handleAddProgressNote = (entry: ProgressNoteEntry) => {
    setProfile((prev) => {
      const nextBase = { ...prev.baseLifeDeck };
      const nextSemuLog = { ...(prev.semuLog ?? {}) };
      if (entry.axisDeltas && entry.axisDeltas.length > 0) {
        if (entry.isSemu) {
          for (const item of entry.axisDeltas) {
            const curSemu = nextSemuLog[item.areaKey] ?? 0;
            const updated = Math.round((curSemu + item.delta) * 10) / 10;
            if (Math.abs(updated) < 0.05) {
              delete nextSemuLog[item.areaKey];
            } else {
              nextSemuLog[item.areaKey] = Math.min(9, Math.max(-9, updated));
            }
          }
        } else {
          for (const item of entry.axisDeltas) {
            const cur = nextBase[item.areaKey] ?? 6;
            nextBase[item.areaKey] = Math.min(9, Math.max(-9, Math.round((cur + item.delta) * 10) / 10));
          }
        }
      }
      const { nextStates } = inferInnerStatesFromText(
        `${entry.title} ${entry.content || ""}`,
        prev.innerStates
      );
      return recalculateProfile({
        ...prev,
        baseLifeDeck: nextBase,
        semuLog: nextSemuLog,
        innerStates: nextStates,
        progressNotes: sortProgressNotes([entry, ...(prev.progressNotes ?? [])]),
      });
    });
    const periodWord =
      entry.period === "daily" ? "harian" : entry.period === "weekly" ? "mingguan" : "bulanan";
    triggerSyncNotice(
      entry.axisDeltas && entry.axisDeltas.length > 0
        ? entry.isSemu
          ? `C·naiang ${periodWord} (Semu ~) tersimpan · Skor dasar terjaga, Navax & Arccard diperbarui.`
          : `C·naiang ${periodWord} tersimpan · Navax, Vec-Hold & Arccard diperbarui.`
        : `C·naiang ${periodWord} "${entry.title}" tersimpan.`
    );
  };

  const handleDeleteProgressNote = (noteId: string) => {
    setProfile((prev) => {
      const target = (prev.progressNotes ?? []).find((n) => n.id === noteId);
      const nextBase = { ...prev.baseLifeDeck };
      const nextSemuLog = { ...(prev.semuLog ?? {}) };
      if (target && target.source !== "vec_hold" && target.axisDeltas && target.axisDeltas.length > 0) {
        if (target.isSemu) {
          for (const item of target.axisDeltas) {
            const curSemu = nextSemuLog[item.areaKey] ?? 0;
            const updated = Math.round((curSemu - item.delta) * 10) / 10;
            if (Math.abs(updated) < 0.05) {
              delete nextSemuLog[item.areaKey];
            } else {
              nextSemuLog[item.areaKey] = Math.min(9, Math.max(-9, updated));
            }
          }
        } else {
          for (const item of target.axisDeltas) {
            const cur = nextBase[item.areaKey] ?? 6;
            nextBase[item.areaKey] = Math.min(9, Math.max(-9, Math.round((cur - item.delta) * 10) / 10));
          }
        }
      }
      return recalculateProfile({
        ...prev,
        baseLifeDeck: nextBase,
        semuLog: nextSemuLog,
        progressNotes: (prev.progressNotes ?? []).filter((n) => n.id !== noteId),
      });
    });
    triggerSyncNotice("Entri dihapus dari C·naiang & resonansi Navax disesuaikan.");
  };

  const handleTogglePinProgressNote = (noteId: string) => {
    setProfile((prev) => ({
      ...prev,
      progressNotes: sortProgressNotes(
        (prev.progressNotes ?? []).map((n) =>
          n.id === noteId ? { ...n, pinned: !n.pinned, updatedAtMs: Date.now() } : n
        )
      ),
    }));
  };

  const handleAddCustomArcTag = (rawTag: string): string | null => {
    const normalized = normalizeCustomArcTag(rawTag);
    if (!normalized) return null;
    setProfile((prev) => {
      const existing = prev.customArcTags ?? [];
      if (existing.includes(normalized)) return prev;
      return {
        ...prev,
        customArcTags: [...existing, normalized].slice(-12),
      };
    });
    return normalized;
  };

  const handleDeleteCustomArcTag = (tag: string) => {
    setProfile((prev) => ({
      ...prev,
      customArcTags: (prev.customArcTags ?? []).filter((t) => t !== tag),
    }));
  };

  const handleOpenNavaxArea = (area: LifeAreaKey) => {
    setSelectedArea(area);
    setRequestedLifeDeckTab("branches");
    setActiveStep(1);
  };

  const handlePromoteNoteToVecHold = (entry: ProgressNoteEntry) => {
    const resolvedArea: LifeAreaKey =
      entry.areaKey && entry.areaKey !== "ALL"
        ? entry.areaKey
        : profile.moveAndHoldStory.desireTargetArea;
    const isHurdleNote = entry.category === "unexpected" || entry.impact === "drain";
    const fullText =
      entry.content && entry.content !== entry.title
        ? `${entry.title} — ${entry.content}`
        : entry.title;

    setProfile((prev) => ({
      ...prev,
      moveAndHoldStory: {
        ...prev.moveAndHoldStory,
        desireTargetArea: resolvedArea,
        ...(isHurdleNote
          ? {
              hurdle: fullText,
              hurdleLevel: Math.max(prev.moveAndHoldStory.hurdleLevel ?? 1, 2) as 1 | 2 | 3,
            }
          : entry.period === "monthly"
            ? {
                desireGoal: entry.highlightNext || fullText,
              }
            : {
                currentMove: entry.highlightNext || fullText,
              }),
      },
    }));
    setActiveStep(3);
    triggerSyncNotice(
      `C·naiang "${entry.title.slice(0, 26)}" disinkronkan ke Rencana Aksi.`
    );
  };

  const handleResetProfile = () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(NOTIF_STORAGE_KEY);
      localStorage.removeItem(LEGACY_NOTIF_STORAGE_KEY);
      localStorage.removeItem(ARC_VAULT_KEY);
      localStorage.removeItem(LEGACY_ARC_VAULT_KEY);
      localStorage.removeItem(SYNC_MEMBER_STORAGE_KEY);
    } catch {
      // Ignore storage removal errors
    }

    arcSessionTokenRef.current = null;
    const fresh = createFreshAppProfile();
    lastServerSyncCodeRef.current = normalizeArcCode(fresh.syncCode);
    lastFirebaseCodeRef.current = normalizeArcCode(fresh.syncCode);
    lastFirebaseFingerprintRef.current = "";
    setProfile(fresh);
    setNotifications([]);
    setActiveStep(1);
    setMoveHoldPerspective("self");
    setShowProfileShare(false);
    setShowBarcodeZoom(false);
    setShowNotifications(false);
    setOnboardingStage("greeting");
  };

  const resetConfirmModal = showResetConfirm ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-modal-title"
      data-testid="reset-confirm-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
    >
      <div className="bg-[#FFFFFF] border border-[#E6DAC8] rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
        <h3 id="reset-modal-title" className="font-display text-xl text-[#241F19]">
          Yakin Mulai Ulang Profil?
        </h3>
        <p className="text-sm text-[#5C5243] leading-relaxed">
          Semua data Navax, foto kartu, riwayat aksi, notifikasi, serta data di database lokal akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.
        </p>
        <div className="flex items-center justify-between gap-3 pt-2">
          <a
            href="https://www.instagram.com/td.afterdth"
            target="_blank"
            rel="noopener noreferrer"
            data-testid="follow-us-link"
            className="text-xs font-semibold text-[#7A633A] hover:underline"
          >
            follow us
          </a>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowResetConfirm(false)}
              className="px-4 py-2 rounded-xl border border-[#E6DAC8] text-xs font-semibold text-[#5C5243] hover:bg-[#F4EBDD] min-h-[40px] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              data-testid="confirm-reset-profile-btn"
              onClick={() => {
                setShowResetConfirm(false);
                handleResetProfile();
              }}
              className="px-4 py-2 rounded-xl bg-[#FE5E89] hover:bg-[#f04b77] text-[#241F19] text-xs font-bold min-h-[40px] cursor-pointer shadow-xs"
            >
              Ya, Hapus &amp; Mulai Ulang
            </button>
          </div>
        </div>
      </div>
    </div>
  ) : null;

  if (onboardingStage !== "app") {
    return (
      <>
        <OnboardingFlow
          stage={onboardingStage}
          profile={profile}
          onAdvanceStage={setOnboardingStage}
          onEnterWorkspace={(targetStep = 1) => {
            setActiveStep(targetStep);
            setOnboardingStage("app");
            void persistProfileSnapshotToServer(profile);
          }}
          onUpdateName={(name) =>
            setProfile((prev) => ({
              ...prev,
              name,
              syncCode: withUpdatedArcUsername(prev.syncCode, name),
            }))
          }
          onUpdateAgeCategory={(ageCategory: AgeCategory, lansiaApproved = false) =>
            setProfile((prev) => ({
              ...prev,
              ageCategory,
              lansiaApproved,
            }))
          }
          onChangeBaseScore={handleChangeBaseScore}
          onLookupArcLoginStatus={handleLookupArcLoginStatus}
          onRedeemArcTicket={handleRedeemArcTicket}
          onRecoverArcPinWithEmail={handleRecoverArcPinWithEmail}
          onSetupArcPin={handleSetupArcPin}
          onUpdateRecoveryEmail={handleUpdateRecoveryEmail}
          onRequestReset={() => setShowResetConfirm(true)}
        />
        {resetConfirmModal}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#FCF8F2] text-[#241F19] flex flex-col pb-20 md:pb-0">
      {/* Clean 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-[#FCF8F2]/95 backdrop-blur-sm border-b border-[#E6DAC8]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            data-testid="header-brand-btn"
            onClick={() => setActiveStep(1)}
            className="font-display text-xl font-bold tracking-tight text-[#241F19] hover:text-[#3A3229] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <NaeviccWordmark animateV />
          </button>

          <nav
            className="hidden md:flex items-center gap-5 text-sm font-medium"
            aria-label="Navigasi Langkah"
          >
            <button
              type="button"
              onClick={() => setActiveStep(1)}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeStep === 1
                  ? "border-[#241F19] text-[#241F19] font-semibold"
                  : "border-transparent text-[#5C5243] hover:text-[#241F19]"
              }`}
            >
              Navax
            </button>
            <button
              type="button"
              onClick={() => setActiveStep(2)}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeStep === 2
                  ? "border-[#241F19] text-[#241F19] font-semibold"
                  : "border-transparent text-[#5C5243] hover:text-[#241F19]"
              }`}
            >
              Arccard
            </button>
            <button
              type="button"
              onClick={() => setActiveStep(3)}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeStep === 3
                  ? "border-[#241F19] text-[#241F19] font-semibold"
                  : "border-transparent text-[#5C5243] hover:text-[#241F19]"
              }`}
            >
              Vec-Hold
            </button>
            <button
              type="button"
              onClick={() => setActiveStep(4)}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeStep === 4
                  ? "border-[#241F19] text-[#241F19] font-semibold"
                  : "border-transparent text-[#5C5243] hover:text-[#241F19]"
              }`}
            >
              Co÷sync
            </button>
            <button
              type="button"
              data-testid="nav-catatan-btn"
              onClick={() => setActiveStep(5)}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeStep === 5
                  ? "border-[#241F19] text-[#241F19] font-semibold"
                  : "border-transparent text-[#5C5243] hover:text-[#241F19]"
              }`}
            >
              C·naiang
            </button>
          </nav>

          {/* Profile Quick Share Sync Code Trigger + Notification Bell */}
          <div className="shrink-0 flex items-center gap-2">
            <button
              type="button"
              data-testid="profile-sync-btn"
              onClick={() => setShowProfileShare((v) => !v)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#241F19] hover:bg-[#383028] text-[#FCF8F2] text-xs font-semibold transition-colors min-h-[40px] cursor-pointer whitespace-nowrap shrink-0"
            >
              <QrCode className="w-6 h-6 text-[#C4AC82]" aria-hidden="true" />
              <span>{shortSyncCode}</span>
            </button>

            <button
              type="button"
              data-testid="notification-bell-btn"
              aria-label="Buka halaman notifikasi"
              onClick={() => setShowNotifications(true)}
              className="relative inline-flex items-center justify-center w-10 h-10 rounded-xl border border-[#E6DAC8] bg-[#FFFFFF] hover:bg-[#F4EBDD] text-[#241F19] cursor-pointer shrink-0"
            >
              <Bell className="w-5 h-5" aria-hidden="true" />
              {unreadNotifCount > 0 && (
                <span
                  data-testid="notification-unread-badge"
                  className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FE5E89] text-[#241F19] text-[10px] font-bold flex items-center justify-center tabular-nums"
                >
                  {unreadNotifCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Profile Share Code & Barcode Floating Drawer (accessible anywhere while scrolling) */}
      {showProfileShare && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Profil dan Kode Sync"
          data-testid="profile-sync-dialog"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setShowProfileShare(false)}
        >
          <div
            className="w-full max-w-lg bg-[#1C1915] text-[#FCF8F2] border border-[#C4AC82]/45 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#C4AC82]/25 pb-3 gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <FaceAvatar
                  name={profile.name.trim() || "Explorer"}
                  avatarUrl={profile.aiCardDataUrl || profile.avatarDataUrl}
                  sizeClass="w-11 h-11"
                  shapeClass="rounded-xl"
                  borderClass="border-[#C4AC82]/60"
                />
                <div className="min-w-0">
                  <p className="text-[11px] uppercase tracking-[0.18em] text-[#6992C1]">
                    Kode ARC Profil
                  </p>
                  <h3 className="font-display text-lg text-[#FFFFFF] font-bold truncate">
                    {profile.name.trim() || "Explorer"}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                aria-label="Tutup kode profil"
                onClick={() => setShowProfileShare(false)}
                className="p-2 text-[#C4AC82] hover:text-[#FFFFFF] rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-4 bg-[#12100E] p-4 rounded-2xl border border-[#C4AC82]/35">
              <button
                type="button"
                onClick={() => setShowBarcodeZoom(true)}
                aria-label="Perbesar QR Sync"
                data-testid="header-qr-zoom-btn"
                title="Klik untuk perbesar barcode"
                className="p-2 rounded-xl bg-[#1C1915] border border-[#C4AC82]/45 hover:border-[#6992C1] shrink-0 cursor-pointer transition-colors"
              >
                <svg viewBox={`0 0 ${syncMatrix.length} ${syncMatrix.length}`} className="w-20 h-20 sm:w-16 sm:h-16">
                  {syncMatrix.map((row, r) =>
                    row.map((filled, c) =>
                      filled ? (
                        <rect
                          key={`${r}-${c}`}
                          x={c}
                          y={r}
                          width="0.9"
                          height="0.9"
                          fill="#FCF8F2"
                        />
                      ) : null
                    )
                  )}
                </svg>
              </button>

              <div className="min-w-0 flex-1 space-y-2 text-center sm:text-left w-full">
                <p className="font-mono text-xl sm:text-lg font-bold text-[#C4AC82] tracking-wider tabular-nums">
                  {shortSyncCode}
                </p>
                {(() => {
                  let xPos = 0;
                  const rects = barcodeStripes.map((stripe, idx) => {
                    const x = xPos;
                    xPos += stripe.width * 1.15;
                    return { x, width: stripe.width, filled: stripe.filled, idx };
                  });
                  const totalW = Math.max(10, xPos);
                  return (
                    <button
                      type="button"
                      onClick={() => setShowBarcodeZoom(true)}
                      aria-label="Perbesar Barcode 1D"
                      title="Klik untuk perbesar barcode"
                      className="block w-full cursor-pointer hover:opacity-85"
                    >
                      <svg
                        viewBox={`0 0 ${totalW} 14`}
                        preserveAspectRatio="none"
                        className="w-full h-5 sm:h-4"
                        aria-hidden="true"
                      >
                        {rects.map((r) =>
                          r.filled ? (
                            <rect
                              key={r.idx}
                              x={r.x}
                              y={1}
                              width={r.width}
                              height={12}
                              fill="#6992C1"
                              opacity={0.95}
                            />
                          ) : null
                        )}
                      </svg>
                    </button>
                  );
                })()}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleCopyShareCode}
                className="w-full sm:flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C4AC82] hover:bg-[#AD9468] text-[#241F19] text-xs font-bold min-h-[42px] cursor-pointer"
              >
                {shareCopied ? (
                  <Check className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Copy className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{shareCopied ? "Kode Tersalin!" : "Salin Kode ARC"}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowProfileShare(false);
                  setActiveStep(2);
                }}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-[#C4AC82]/50 text-xs font-semibold text-[#FCF8F2] hover:bg-[#2E2821] min-h-[42px] cursor-pointer"
              >
                Buka Arccard
              </button>
              <button
                type="button"
                data-testid="switch-arc-account-btn"
                onClick={handleSwitchArcAccount}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-[#FE5E89]/50 text-xs font-semibold text-[#FE5E89] hover:bg-[#2E2821] min-h-[42px] cursor-pointer"
              >
                Masuk Kode ARC Lain
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-0 pb-36 md:pb-24">
        <PWAInstallPrompt userName={profile.name} />
        {activeStep === 1 && (
          <LifeDeckStep
            profile={profile}
            selectedArea={selectedArea}
            requestedTab={requestedLifeDeckTab}
            onTabRequestHandled={() => setRequestedLifeDeckTab(null)}
            onSelectArea={setSelectedArea}
            onChangeBaseScore={handleChangeBaseScore}
            onChangeBranchScore={handleChangeBranchScore}
            onChangeQuickCheckIn={handleChangeQuickCheckIn}
            onUpdatePhysicalSensory={handleUpdatePhysicalSensory}
            onSyncPatternToStory={handleSyncPatternToStory}
            onToggleHabit={handleToggleHabit}
            onAddCustomHabit={handleAddCustomHabit}
            onDeleteCustomHabit={handleDeleteCustomHabit}
            onToggleExpertEnabled={handleToggleExpertEnabled}
            onChangeExpertMetric={handleChangeExpertMetric}
            onToggleDevice={handleToggleDevice}
            onSimulateSync={handleSimulateSync}
            onClearOverrides={handleClearOverrides}
            onGoToNextStep={() => setActiveStep(2)}
            onGoToStep={setActiveStep}
          />
        )}

        {activeStep === 2 && (
          <KeyCardStep
            profile={profile}
            onUpdateAvatar={(avatarDataUrl) => setProfile((prev) => ({ ...prev, avatarDataUrl }))}
            onUpdateAiCard={(aiCardDataUrl) =>
              setProfile((prev) => ({
                ...prev,
                aiCardDataUrl,
                cardCreated: aiCardDataUrl ? true : prev.cardCreated,
              }))
            }
            onSetCardCreated={(cardCreated) => setProfile((prev) => ({ ...prev, cardCreated }))}
            onCopyShareCode={handleCopyShareCode}
            onZoomBarcode={() => setShowBarcodeZoom(true)}
            onSetupArcPin={handleSetupArcPin}
            onUpdateRecoveryEmail={handleUpdateRecoveryEmail}
            onSwitchArcAccount={handleSwitchArcAccount}
            onUpdateName={(name) => {
              setProfile((prev) => {
                const prevCode = normalizeArcCode(prev.syncCode);
                const nextCode = withUpdatedArcUsername(prev.syncCode, name);
                const updated = stripPlaintextRecoveryEmail({
                  ...prev,
                  name,
                  syncCode: nextCode,
                });
                void persistProfileSnapshotToServer(updated, prevCode);
                return updated;
              });
            }}
            firebaseAccount={
              firebaseUser
                ? {
                    emailMask: firebaseUser.email
                      ? maskRecoveryEmail(firebaseUser.email)
                      : "Google Terhubung",
                    emailVerified: firebaseUser.emailVerified,
                  }
                : null
            }
            firebaseSyncBusy={firebaseSyncBusy}
            firebaseLastSyncedAt={firebaseLastSyncedAt}
            firebaseSyncError={firebaseSyncError}
            onConnectFirebase={handleConnectFirebaseGoogle}
            onSyncFirebaseNow={handleSyncFirebaseNow}
            onDisconnectFirebase={handleDisconnectFirebase}
            shareCopied={shareCopied}
            onGoToStep={setActiveStep}
          />
        )}

        {activeStep === 3 && (
          <MoveAndHoldStep
            profile={profile}
            perspective={moveHoldPerspective}
            onChangePerspective={setMoveHoldPerspective}
            onUpdateStory={handleUpdateStory}
            onAutoPopulateStory={() => {
              triggerSyncNotice("Rencana Aksi Bertahap diisi otomatis dari analisa Navax, Co÷sync & C·naiang.");
            }}
            onSetActiveFocusAction={handleSetActiveFocusAction}
            onCompleteFocusAction={handleCompleteFocusAction}
            onRunManualStep={handleRunManualStep}
            onUpdateDriver={handleUpdateDriver}
            onUpdateMeasure={handleUpdateMeasure}
            onResetTable33={handleResetTable33}
            onToggleInnerState={handleToggleInnerState}
            onToggleRippleApplied={() => handleToggleRippleApplied()}
            onOpenShadowPatterns={() => {
              setRequestedLifeDeckTab("shadows");
              setActiveStep(1);
            }}
            onOpenNavaxArea={handleOpenNavaxArea}
            onGoToStep={setActiveStep}
          />
        )}

        {activeStep === 4 && (
          <SyncRippleStep
            profile={profile}
            onChangeCount={(rippleCount) =>
              setProfile((prev) => ({
                ...prev,
                rippleCount,
                rippleApplied: rippleCount === 1 ? false : prev.rippleApplied,
              }))
            }
            onChangeLens={(relationshipLens: RelationshipLens) => {
              setProfile((prev) => ({ ...prev, relationshipLens }));
            }}
            onUpdateCustomRelationship={(customRelationshipLabel, customRelationshipAreas) => {
              setProfile((prev) => ({
                ...prev,
                relationshipLens: "custom",
                customRelationshipLabel,
                customRelationshipAreas,
              }));
            }}
            onUpdatePerson={handleUpdateRipplePerson}
            onRemovePerson={handleRemoveRipplePerson}
            onApplyPresetToSlot={handleApplyPresetToSlot}
            onRequestArcSyncIn={handleRequestArcSyncIn}
            onLookupArcProfile={handleLookupArcProfile}
            onLookupArcProfileAsync={handleLookupArcProfileAsync}
            onToggleRippleApplied={handleToggleRippleApplied}
            onSendSyncInvite={handleSendSyncInvite}
            onOpenMoveAndHold={(perspective) => {
              setMoveHoldPerspective(perspective);
              setActiveStep(3);
            }}
            onGoToStep={setActiveStep}
          />
        )}

        {activeStep === 5 && (
          <ProgressNotesStep
            profile={profile}
            onAddNote={handleAddProgressNote}
            onDeleteNote={handleDeleteProgressNote}
            onTogglePinNote={handleTogglePinProgressNote}
            onAddCustomTag={handleAddCustomArcTag}
            onDeleteCustomTag={handleDeleteCustomArcTag}
            onPromoteToVecHold={handlePromoteNoteToVecHold}
            onOpenNavaxArea={handleOpenNavaxArea}
            onGoToStep={setActiveStep}
          />
        )}
      </main>

      {/* Slide-over Notification Drawer from Right */}
      <NotificationDrawer
        open={showNotifications}
        notifications={notifications}
        onClose={() => setShowNotifications(false)}
        onAcceptSyncRequest={handleAcceptSyncRequest}
        onRejectSyncRequest={handleRejectSyncRequest}
        onUnsyncNotification={handleUnsyncFromNotification}
        onUndoActivity={handleUndoActivity}
        onMarkAllRead={() =>
          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
        }
      />

      {/* Enlarged Barcode & QR Modal */}
      {showBarcodeZoom && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Perbesar Barcode & QR ARC"
          data-testid="barcode-zoom-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onClick={() => setShowBarcodeZoom(false)}
        >
          <div
            className="bg-[#1C1915] border border-[#C4AC82]/50 rounded-3xl max-w-sm w-full p-6 text-center space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#6992C1]">
                Barcode &amp; QR Sync ARC
              </p>
              <button
                type="button"
                aria-label="Tutup perbesar barcode"
                data-testid="close-barcode-zoom-btn"
                onClick={() => setShowBarcodeZoom(false)}
                className="p-1.5 rounded-lg text-[#C4AC82] hover:text-[#FFFFFF] cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mx-auto w-56 h-56 p-3 rounded-2xl bg-[#12100E] border border-[#C4AC82]/45 flex items-center justify-center">
              <svg viewBox={`0 0 ${syncMatrix.length} ${syncMatrix.length}`} className="w-full h-full">
                {syncMatrix.map((row, r) =>
                  row.map((filled, c) =>
                    filled ? (
                      <rect
                        key={`${r}-${c}`}
                        x={c}
                        y={r}
                        width="0.9"
                        height="0.9"
                        fill="#FCF8F2"
                      />
                    ) : null
                  )
                )}
              </svg>
            </div>

            <div className="space-y-2">
              <p className="font-mono text-lg font-bold text-[#C4AC82] tracking-widest">
                {shortSyncCode}
              </p>
              {(() => {
                let xPos = 0;
                const rects = barcodeStripes.map((stripe, idx) => {
                  const x = xPos;
                  xPos += stripe.width * 1.15;
                  return { x, width: stripe.width, filled: stripe.filled, idx };
                });
                const totalW = Math.max(10, xPos);
                return (
                  <svg
                    viewBox={`0 0 ${totalW} 20`}
                    preserveAspectRatio="none"
                    className="w-full h-12"
                    aria-hidden="true"
                  >
                    {rects.map((r) =>
                      r.filled ? (
                        <rect
                          key={r.idx}
                          x={r.x}
                          y={1}
                          width={r.width}
                          height={18}
                          fill="#6992C1"
                          opacity={0.95}
                        />
                      ) : null
                    )}
                  </svg>
                );
              })()}
            </div>

            <div className="flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleCopyShareCode}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C4AC82] hover:bg-[#AD9468] text-[#241F19] text-xs font-bold min-h-[40px] cursor-pointer"
              >
                {shareCopied ? (
                  <Check className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Copy className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{shareCopied ? "Tersalin!" : "Salin Kode ARC"}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowBarcodeZoom(false)}
                className="px-4 py-2.5 rounded-xl border border-[#5C5243] text-xs font-semibold text-[#FCF8F2] hover:bg-[#2E2821] min-h-[40px] cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Modern Toast Notification (no blinking dots) */}
      {syncNotice && (
        <div
          role="status"
          aria-live="polite"
          data-testid="sync-impact-toast"
          className="fixed top-[72px] md:top-[76px] bottom-auto md:right-6 left-1/2 md:left-auto -translate-x-1/2 md:translate-x-0 z-50 max-w-[calc(100vw-2rem)] px-4 py-2.5 rounded-2xl bg-[#1C1915]/95 backdrop-blur-md text-[#FCF8F2] border border-[#C4AC82]/50 shadow-xl text-xs font-medium flex items-center gap-2.5 pointer-events-none transition-all duration-300"
        >
          <span className="w-5 h-5 rounded-full bg-[#C4AC82]/25 text-[#C4AC82] flex items-center justify-center shrink-0">
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
          <span className="leading-snug">{syncNotice}</span>
        </div>
      )}

      {/* Reset Confirmation Modal */}
      {resetConfirmModal}

      {/* Quiet Editorial Footer */}
      <footer className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 border-t border-[#E6DAC8] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#786D5C]">
        <span>
          <a
            href="https://www.instagram.com/td.afterdth"
            target="_blank"
            rel="noopener noreferrer"
            data-testid="footer-naevicc-link"
            className="font-semibold text-[#241F19] no-underline hover:no-underline"
          >
            <NaeviccWordmark />
          </a>{" "}
          — Maximize Your True Potential
        </span>
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            data-testid="footer-reset-profile-btn"
            onClick={() => setShowResetConfirm(true)}
            className="inline-flex items-center gap-1 hover:text-[#A61B44] cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Mulai Ulang Profil</span>
          </button>
        </div>
      </footer>

      {/* Floating Modern Rounded Mobile Bottom Dock (strictly mobile) */}
      <nav
        aria-label="Navigasi Bawah"
        className="md:hidden fixed bottom-3 left-3 right-3 z-40 h-16 rounded-2xl bg-[#FFFFFF]/95 backdrop-blur-md border border-[#E6DAC8] shadow-lg p-1.5 grid grid-cols-5 gap-1"
      >
        <button
          type="button"
          onClick={() => setActiveStep(1)}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-medium transition-colors cursor-pointer ${
            activeStep === 1
              ? "bg-[#241F19] text-[#FCF8F2] font-semibold shadow-xs"
              : "text-[#5C5243] hover:bg-[#F4EBDD]/70"
          }`}
        >
          <Compass className="w-5 h-5" aria-hidden="true" />
          <span className="truncate max-w-[66px]">Navax</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveStep(2)}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-medium transition-colors cursor-pointer ${
            activeStep === 2
              ? "bg-[#241F19] text-[#FCF8F2] font-semibold shadow-xs"
              : "text-[#5C5243] hover:bg-[#F4EBDD]/70"
          }`}
        >
          <IdCard className="w-5 h-5" aria-hidden="true" />
          <span className="truncate max-w-[66px]">Arccard</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveStep(3)}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-medium transition-colors cursor-pointer ${
            activeStep === 3
              ? "bg-[#241F19] text-[#FCF8F2] font-semibold shadow-xs"
              : "text-[#5C5243] hover:bg-[#F4EBDD]/70"
          }`}
        >
          <Flame className="w-5 h-5" aria-hidden="true" />
          <span className="truncate max-w-[66px]">Vec-Hold</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveStep(4)}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-medium transition-colors cursor-pointer ${
            activeStep === 4
              ? "bg-[#241F19] text-[#FCF8F2] font-semibold shadow-xs"
              : "text-[#5C5243] hover:bg-[#F4EBDD]/70"
          }`}
        >
          <Orbit className="w-5 h-5" aria-hidden="true" />
          <span className="truncate max-w-[66px]">Co÷sync</span>
        </button>
        <button
          type="button"
          data-testid="mobile-nav-catatan-btn"
          onClick={() => setActiveStep(5)}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-medium transition-colors cursor-pointer ${
            activeStep === 5
              ? "bg-[#241F19] text-[#FCF8F2] font-semibold shadow-xs"
              : "text-[#5C5243] hover:bg-[#F4EBDD]/70"
          }`}
        >
          <SquarePen className="w-5 h-5" aria-hidden="true" />
          <span className="truncate max-w-[66px]">C·naiang</span>
        </button>
      </nav>
    </div>
  );
}
