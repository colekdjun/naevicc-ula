import { initializeApp } from "firebase/app";
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Unsubscribe as AuthUnsubscribe,
  type User,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  initializeFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type FirestoreSettings,
  type Unsubscribe,
} from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";
import {
  PBKDF2_ALGO_LABEL,
  isStrongPbkdf2Hash,
  isValidArcCodeFormat,
  normalizeArcCode,
} from "./arcSecurity";
import { computeEnrichedLabels } from "./engine";
import { LIFE_AREA_ORDER } from "./lifeAreas";
import type {
  KeyCardStyle,
  LifeAreaKey,
  LifeDeckScores,
  PotentialKeyProfile,
  ProgressNoteEntry,
  RelationshipLens,
} from "./types";

const app = initializeApp(firebaseConfig);
const firestoreSettings = {
  experimentalAutoDetectLongPolling: true,
  useFetchStreams: true,
} as FirestoreSettings;
export const db = initializeFirestore(
  app,
  firestoreSettings,
  firebaseConfig.firestoreDatabaseId
);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export async function signInWithGoogleForArc(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutFirebaseArc(): Promise<void> {
  await signOut(auth);
}

export function subscribeToFirebaseAuth(
  onUser: (user: User | null) => void
): AuthUnsubscribe {
  return onAuthStateChanged(auth, onUser);
}

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  const safeErrInfo = {
    error: errInfo.error,
    operationType: errInfo.operationType,
    path: errInfo.path,
    hasUser: Boolean(errInfo.authInfo.userId),
    emailVerified: Boolean(errInfo.authInfo.emailVerified),
  };
  console.error("Firestore Error: ", JSON.stringify(safeErrInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return;
  }
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
  }
}

if (typeof window !== "undefined") {
  void testConnection();
}

export interface PwaFeedbackPayload {
  reason: string;
  platform: "web" | "android" | "ios";
  userName?: string;
}

export async function savePwaFeedback(payload: PwaFeedbackPayload): Promise<string> {
  const cleanReason = payload.reason.trim().slice(0, 300);
  if (cleanReason.length < 2) {
    throw new Error("Tulis alasan singkat minimal 2 huruf.");
  }

  const cleanPlatform: "web" | "android" | "ios" =
    payload.platform === "android" || payload.platform === "ios" ? payload.platform : "web";
  const cleanName = typeof payload.userName === "string" ? payload.userName.trim().slice(0, 80) : "";

  const randomPart = Math.random().toString(36).slice(2, 8);
  const feedbackId = `fb_${Date.now()}_${randomPart}`;
  const path = `pwa_feedback/${feedbackId}`;

  const docData: Record<string, unknown> = {
    reason: cleanReason,
    platform: cleanPlatform,
    createdAt: serverTimestamp(),
  };
  if (cleanName) {
    docData.userName = cleanName;
  }

  try {
    await setDoc(doc(db, "pwa_feedback", feedbackId), docData);
    return feedbackId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ============================================================================
// Tidied User ARC Code, Isolated PBKDF2 PIN Vault & Profile Backup in Firestore
// ============================================================================

export interface FirebaseArcAccountSnapshot {
  syncCode: string;
  displayName: string;
  hasPin: boolean;
  recoveryEmailMask: string;
  pinHash?: string;
  recoveryEmailHash?: string;
  cardCreated?: boolean;
  baseLifeDeck?: LifeDeckScores;
  lifeDeck?: LifeDeckScores;
  semuLog?: Partial<Record<LifeAreaKey, number>>;
  innerStates?: string[];
  relationshipLens?: RelationshipLens;
  cardFrame?: KeyCardStyle["frame"];
  desireTargetArea?: LifeAreaKey;
  desireGoal?: string;
  currentMove?: string;
  hurdle?: string;
  hurdleLevel?: 1 | 2 | 3;
  progressNotes?: ProgressNoteEntry[];
}

const VALID_CARD_FRAMES: KeyCardStyle["frame"][] = [
  "warm-gold",
  "cobalt-clarity",
  "emerald-grounded",
  "rose-heart",
  "plum-meaning",
];

const VALID_LENSES: RelationshipLens[] = [
  "romantic",
  "friends",
  "work",
  "family",
  "mentor",
  "community",
  "custom",
];

function sanitizeSemuDeck(semu?: Partial<Record<LifeAreaKey, number>>): LifeDeckScores {
  const out = {} as LifeDeckScores;
  for (const k of LIFE_AREA_ORDER) {
    const raw = Number(semu?.[k] ?? 0);
    const clamped = Math.min(9, Math.max(-9, Number.isFinite(raw) ? raw : 0));
    out[k] = Math.round(clamped * 10) / 10;
  }
  return out;
}

function sanitizeInnerStatesList(states?: string[]): string[] {
  if (!Array.isArray(states)) return [];
  return states
    .map((s) => (typeof s === "string" ? s.trim().slice(0, 16) : ""))
    .filter((s) => s.length >= 2)
    .slice(0, 3);
}

function sanitizeFullLens(lens?: RelationshipLens): RelationshipLens {
  return lens && VALID_LENSES.includes(lens) ? lens : "romantic";
}

function sanitizeCardFrame(frame?: KeyCardStyle["frame"]): KeyCardStyle["frame"] {
  return frame && VALID_CARD_FRAMES.includes(frame) ? frame : "warm-gold";
}

function sanitizeHurdleLevel(lvl?: number): 1 | 2 | 3 {
  if (lvl === 1 || lvl === 2 || lvl === 3) return lvl;
  return 2;
}

function sanitizeNoteId(id: string): string {
  const cleaned = id.trim().replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 128);
  return cleaned.length >= 4 ? cleaned : `note_${Date.now()}`;
}

export async function syncUserArcToFirebase(params: {
  uid: string;
  profile: PotentialKeyProfile;
  previousSyncCode?: string;
  syncNotes?: boolean;
}): Promise<{ syncCode: string; hasPin: boolean; syncedNotesCount: number }> {
  const { uid, profile, previousSyncCode, syncNotes = false } = params;
  const syncCode = normalizeArcCode(profile.syncCode || "");
  if (!uid || !isValidArcCodeFormat(syncCode)) {
    throw new Error("Kode ARC atau akun Firebase tidak valid.");
  }

  const displayName = sanitizeHostName(profile.name);
  const cleanLifeDeck = sanitizeDeck(profile.lifeDeck);
  const cleanBaseDeck = sanitizeDeck(profile.baseLifeDeck);
  const cleanSemuLog = sanitizeSemuDeck(profile.semuLog);
  const cleanInnerStates = sanitizeInnerStatesList(profile.innerStates);
  const cleanLens = sanitizeFullLens(profile.relationshipLens);
  const cleanFrame = sanitizeCardFrame(profile.keyCardStyle?.frame);
  const desireTargetArea = LIFE_AREA_ORDER.includes(profile.moveAndHoldStory?.desireTargetArea)
    ? profile.moveAndHoldStory.desireTargetArea
    : "ROL";
  const desireGoal = (profile.moveAndHoldStory?.desireGoal || "").trim().slice(0, 240);
  const currentMove = (profile.moveAndHoldStory?.currentMove || "").trim().slice(0, 240);
  const hurdle = (profile.moveAndHoldStory?.hurdle || "").trim().slice(0, 240);
  const hurdleLevel = sanitizeHurdleLevel(profile.moveAndHoldStory?.hurdleLevel);

  const pinHash = isStrongPbkdf2Hash(profile.arcPinHash) ? profile.arcPinHash! : "";
  const recoveryEmailHash = isStrongPbkdf2Hash(profile.recoveryEmailHash)
    ? profile.recoveryEmailHash!
    : "";
  const recoveryEmailMask = (profile.recoveryEmailMask || "").trim().slice(0, 160);
  const hasPin = Boolean(profile.hasArcPin && pinHash);

  // 1. /users/{uid} owner-only account metadata
  const userPath = `users/${uid}`;
  const userRef = doc(db, "users", uid);
  let existingUserSyncCode = "";
  try {
    const existingSnap = await getDoc(userRef);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as { syncCode?: string };
      existingUserSyncCode = typeof existingData.syncCode === "string" ? existingData.syncCode : "";
      await updateDoc(userRef, {
        syncCode,
        displayName,
        hasPin,
        recoveryEmailMask,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(userRef, {
        uid,
        syncCode,
        displayName,
        hasPin,
        recoveryEmailMask,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  // 2. /users/{uid}/security/pin isolated PBKDF2-SHA256 hash vault (never plaintext PIN or email)
  const securityPath = `users/${uid}/security/pin`;
  try {
    await setDoc(doc(db, "users", uid, "security", "pin"), {
      uid,
      syncCode,
      pinHash,
      pinAlgo: pinHash ? PBKDF2_ALGO_LABEL : "none",
      recoveryEmailHash,
      recoveryEmailMask,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, securityPath);
  }

  // 3. /users/{uid}/profile/main sanitized Navax, Semu, and Move & Hold backup (never secrets)
  const profilePath = `users/${uid}/profile/main`;
  try {
    await setDoc(doc(db, "users", uid, "profile", "main"), {
      uid,
      syncCode,
      displayName,
      cardCreated: Boolean(profile.cardCreated),
      baseLifeDeck: cleanBaseDeck,
      lifeDeck: cleanLifeDeck,
      semuLog: cleanSemuLog,
      innerStates: cleanInnerStates,
      relationshipLens: cleanLens,
      cardFrame: cleanFrame,
      desireTargetArea,
      desireGoal,
      currentMove,
      hurdle,
      hurdleLevel,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }

  // 4. /users/{uid}/notes/{noteId} bounded progress notes backup (when notes changed or manual sync)
  let syncedNotesCount = 0;
  if (syncNotes && Array.isArray(profile.progressNotes) && profile.progressNotes.length > 0) {
    const recentNotes = [...profile.progressNotes]
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
      .slice(0, 20);
    for (const note of recentNotes) {
      const noteId = sanitizeNoteId(note.id || "");
      const title = (note.title || "").trim().slice(0, 160);
      if (!title) continue;
      const period =
        note.period === "weekly" || note.period === "monthly" ? note.period : "daily";
      const category =
        note.category === "unexpected" || note.category === "reflection"
          ? note.category
          : "progress";
      const areaKey =
        note.areaKey && (LIFE_AREA_ORDER.includes(note.areaKey as LifeAreaKey) || note.areaKey === "ALL")
          ? note.areaKey
          : "ALL";
      const impact =
        note.impact === "boost" || note.impact === "drain" ? note.impact : "neutral";
      const periodKey = (note.periodKey || note.dateIso || "2026-01-01").trim().slice(0, 24);
      const dateIso = (note.dateIso || "2026-01-01").trim().slice(0, 24);
      const content = (note.content || "").trim().slice(0, 1200);
      const createdAtMs =
        typeof note.createdAtMs === "number" && Number.isFinite(note.createdAtMs) && note.createdAtMs >= 0
          ? Math.round(note.createdAtMs)
          : Date.now();
      const notePath = `users/${uid}/notes/${noteId}`;
      try {
        await setDoc(doc(db, "users", uid, "notes", noteId), {
          uid,
          noteId,
          period,
          periodKey: periodKey.length >= 4 ? periodKey : "2026-01-01",
          dateIso: dateIso.length >= 4 ? dateIso : "2026-01-01",
          category,
          areaKey,
          impact,
          isSemu: Boolean(note.isSemu),
          title,
          content,
          createdAtMs,
          updatedAt: serverTimestamp(),
        });
        syncedNotesCount += 1;
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, notePath);
      }
    }
  }

  // 5. /arc_codes/{syncCode} public-safe exact lookup directory (clean up orphaned previous codes)
  const arcCodePath = `arc_codes/${syncCode}`;
  const arcCodeRef = doc(db, "arc_codes", syncCode);
  try {
    const existingCodeSnap = await getDoc(arcCodeRef);
    if (existingCodeSnap.exists()) {
      const codeData = existingCodeSnap.data() as { ownerUid?: string };
      if (codeData.ownerUid === uid) {
        await updateDoc(arcCodeRef, {
          displayName,
          lifeDeck: cleanLifeDeck,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(arcCodeRef, {
        syncCode,
        ownerUid: uid,
        displayName,
        lifeDeck: cleanLifeDeck,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, arcCodePath);
  }

  const oldCandidate = normalizeArcCode(previousSyncCode || existingUserSyncCode || "");
  if (oldCandidate && oldCandidate !== syncCode && isValidArcCodeFormat(oldCandidate)) {
    try {
      const oldRef = doc(db, "arc_codes", oldCandidate);
      const oldSnap = await getDoc(oldRef);
      if (oldSnap.exists() && (oldSnap.data() as { ownerUid?: string }).ownerUid === uid) {
        await deleteDoc(oldRef);
      }
    } catch {
      // Non-critical orphan cleanup
    }
  }

  return { syncCode, hasPin, syncedNotesCount };
}

export async function loadUserArcFromFirebase(
  uid: string
): Promise<FirebaseArcAccountSnapshot | null> {
  if (!uid) return null;
  const userPath = `users/${uid}`;
  let userSnap;
  try {
    userSnap = await getDoc(doc(db, "users", uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!userSnap.exists()) return null;
  const uData = userSnap.data() as {
    syncCode: string;
    displayName: string;
    hasPin: boolean;
    recoveryEmailMask?: string;
  };

  let secData: {
    pinHash?: string;
    recoveryEmailHash?: string;
    recoveryEmailMask?: string;
  } = {};
  try {
    const secSnap = await getDoc(doc(db, "users", uid, "security", "pin"));
    if (secSnap.exists()) {
      secData = secSnap.data() as typeof secData;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}/security/pin`);
  }

  let profData: {
    cardCreated?: boolean;
    baseLifeDeck?: LifeDeckScores;
    lifeDeck?: LifeDeckScores;
    semuLog?: LifeDeckScores;
    innerStates?: string[];
    relationshipLens?: RelationshipLens;
    cardFrame?: KeyCardStyle["frame"];
    desireTargetArea?: LifeAreaKey;
    desireGoal?: string;
    currentMove?: string;
    hurdle?: string;
    hurdleLevel?: 1 | 2 | 3;
  } = {};
  try {
    const profSnap = await getDoc(doc(db, "users", uid, "profile", "main"));
    if (profSnap.exists()) {
      profData = profSnap.data() as typeof profData;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}/profile/main`);
  }

  let progressNotes: ProgressNoteEntry[] | undefined;
  try {
    const notesSnap = await getDocs(
      query(collection(db, "users", uid, "notes"), where("uid", "==", uid), limit(50))
    );
    if (!notesSnap.empty) {
      progressNotes = notesSnap.docs
        .map((d) => {
          const n = d.data() as {
            noteId: string;
            period: "daily" | "weekly" | "monthly";
            periodKey: string;
            dateIso: string;
            category: "unexpected" | "progress" | "reflection";
            areaKey: LifeAreaKey | "ALL";
            impact: "boost" | "neutral" | "drain";
            isSemu: boolean;
            title: string;
            content: string;
            createdAtMs: number;
          };
          return {
            id: n.noteId || d.id,
            period: n.period,
            periodKey: n.periodKey,
            dateIso: n.dateIso,
            category: n.category,
            areaKey: n.areaKey,
            impact: n.impact,
            isSemu: Boolean(n.isSemu),
            title: n.title,
            content: n.content,
            createdAtMs: n.createdAtMs || 0,
            updatedAtMs: n.createdAtMs || 0,
          };
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/notes`);
  }

  return {
    syncCode: uData.syncCode,
    displayName: uData.displayName,
    hasPin: Boolean(uData.hasPin && secData.pinHash),
    recoveryEmailMask: secData.recoveryEmailMask || uData.recoveryEmailMask || "",
    pinHash: secData.pinHash || undefined,
    recoveryEmailHash: secData.recoveryEmailHash || undefined,
    cardCreated: profData.cardCreated,
    baseLifeDeck: profData.baseLifeDeck ? sanitizeDeck(profData.baseLifeDeck) : undefined,
    lifeDeck: profData.lifeDeck ? sanitizeDeck(profData.lifeDeck) : undefined,
    semuLog: profData.semuLog ? sanitizeSemuDeck(profData.semuLog) : undefined,
    innerStates: profData.innerStates ? sanitizeInnerStatesList(profData.innerStates) : undefined,
    relationshipLens: profData.relationshipLens,
    cardFrame: profData.cardFrame,
    desireTargetArea: profData.desireTargetArea,
    desireGoal: profData.desireGoal,
    currentMove: profData.currentMove,
    hurdle: profData.hurdle,
    hurdleLevel: profData.hurdleLevel,
    progressNotes,
  };
}

export async function lookupPublicArcCodeInFirebase(rawCode: string): Promise<{
  syncCode: string;
  name: string;
  lifeDeck: LifeDeckScores;
} | null> {
  const code = normalizeArcCode(rawCode);
  if (!isValidArcCodeFormat(code)) return null;
  const path = `arc_codes/${code}`;
  try {
    const snap = await getDoc(doc(db, "arc_codes", code));
    if (!snap.exists()) return null;
    const data = snap.data() as {
      syncCode: string;
      displayName: string;
      lifeDeck: LifeDeckScores;
    };
    return {
      syncCode: data.syncCode,
      name: data.displayName || "Explorer",
      lifeDeck: sanitizeDeck(data.lifeDeck),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

// ============================================================================
// Live Multi-User Room Sync (/sync_rooms/{roomId} + /members/{memberId})
// ============================================================================

const MEMBER_ID_STORAGE_KEY = "pk_sync_member_id_v1";

export interface SyncRoomState {
  roomId: string;
  hostMemberId: string;
  hostName: string;
  lens: RelationshipLens;
}

export interface SyncRoomMemberData {
  roomId: string;
  memberId: string;
  name: string;
  roleTag: string;
  avatarUrl: string;
  desireTargetArea: LifeAreaKey;
  lifeDeck: LifeDeckScores;
  joinedAtMs: number;
}

export function getOrCreateMemberId(): string {
  try {
    const existing = localStorage.getItem(MEMBER_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
  } catch {
    // ignore storage read errors
  }

  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, "")
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const generated = `m_${rand}`.slice(0, 48);

  try {
    localStorage.setItem(MEMBER_ID_STORAGE_KEY, generated);
  } catch {
    // ignore storage write errors
  }
  return generated;
}

export function normalizeRoomCode(input: string): string {
  const trimmed = input.trim();
  // Extract ?room=CODE if user pastes a full invite link
  try {
    if (trimmed.includes("room=")) {
      const url = new URL(trimmed.startsWith("http") ? trimmed : `https://example.com/?${trimmed}`);
      const param = url.searchParams.get("room");
      if (param) {
        return param
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, "")
          .slice(0, 32);
      }
    }
  } catch {
    // fall through to direct cleanup
  }
  return trimmed
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 32);
}

function generateRoomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(7);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let suffix = "";
  for (let i = 0; i < bytes.length; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `ARC-${suffix}`;
}

function sanitizeDeck(deck: LifeDeckScores): LifeDeckScores {
  const out = {} as LifeDeckScores;
  const legacySrc = deck as unknown as Record<string, unknown>;
  for (const k of LIFE_AREA_ORDER) {
    const rawCandidate =
      k === "BIO" && legacySrc.BIO === undefined && legacySrc.PHY !== undefined
        ? legacySrc.PHY
        : k === "PSY" && legacySrc.PSY === undefined && legacySrc.MEN !== undefined
          ? legacySrc.MEN
          : legacySrc[k];
    const raw = Number(rawCandidate ?? 0);
    const clamped = Math.min(9, Math.max(-9, Number.isFinite(raw) ? raw : 0));
    out[k] = Math.round(clamped * 10) / 10;
  }
  return out;
}

function sanitizeAvatarUrl(url: string | null | undefined): string {
  if (!url) return "";
  const clean = url.trim();
  if (!clean.startsWith("/") && !clean.startsWith("https://") && !clean.startsWith("http://")) {
    return "";
  }
  return clean.slice(0, 300);
}

function getTopAreaArchetype(deck: LifeDeckScores): string {
  return computeEnrichedLabels(deck).archetypeTitle.slice(0, 40);
}

function sanitizeHostName(name: string): string {
  const clean = name.trim().slice(0, 60);
  return clean.length >= 1 ? clean : "Explorer";
}

function sanitizeLens(lens: RelationshipLens): "romantic" | "friends" | "work" {
  if (lens === "romantic") return "romantic";
  if (lens === "friends" || lens === "family" || lens === "community") return "friends";
  if (lens === "work" || lens === "mentor" || lens === "custom") return "work";
  return "romantic";
}

export async function createSyncRoom(
  profile: PotentialKeyProfile
): Promise<{ roomId: string; memberId: string }> {
  const memberId = getOrCreateMemberId();
  const roomId = generateRoomCode();
  const hostName = sanitizeHostName(profile.name);
  const lens = sanitizeLens(profile.relationshipLens);
  const cleanDeck = sanitizeDeck(profile.lifeDeck);

  const roomPath = `sync_rooms/${roomId}`;
  try {
    await setDoc(doc(db, "sync_rooms", roomId), {
      roomId,
      hostMemberId: memberId,
      hostName,
      lens,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, roomPath);
  }

  const memberPath = `sync_rooms/${roomId}/members/${memberId}`;
  try {
    await setDoc(doc(db, "sync_rooms", roomId, "members", memberId), {
      roomId,
      memberId,
      name: hostName,
      roleTag: getTopAreaArchetype(cleanDeck),
      avatarUrl: sanitizeAvatarUrl(profile.avatarDataUrl),
      desireTargetArea: profile.moveAndHoldStory.desireTargetArea || "ROL",
      lifeDeck: cleanDeck,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, memberPath);
  }

  return { roomId, memberId };
}

export async function joinSyncRoom(
  rawRoomCode: string,
  profile: PotentialKeyProfile
): Promise<{ roomId: string; memberId: string; lens: RelationshipLens }> {
  const roomId = normalizeRoomCode(rawRoomCode);
  if (roomId.length < 4) {
    throw new Error("Kode room tidak valid. Contoh: ARC-7A3B2");
  }

  const memberId = getOrCreateMemberId();
  const roomRef = doc(db, "sync_rooms", roomId);
  const roomPath = `sync_rooms/${roomId}`;

  let roomSnap;
  try {
    roomSnap = await getDoc(roomRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, roomPath);
  }

  if (!roomSnap.exists()) {
    throw new Error("Room tidak ditemukan. Periksa kode atau minta link baru dari tuan rumah.");
  }

  const roomData = roomSnap.data() as { lens?: RelationshipLens };
  const lens = sanitizeLens(roomData.lens ?? "romantic");

  const membersPath = `sync_rooms/${roomId}/members`;
  let membersSnap;
  try {
    membersSnap = await getDocs(
      query(collection(db, "sync_rooms", roomId, "members"), where("roomId", "==", roomId), limit(9))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, membersPath);
  }

  const alreadyMember = membersSnap.docs.some((d) => d.id === memberId);
  if (!alreadyMember && membersSnap.size >= 8) {
    throw new Error("Room sudah penuh (8 orang).");
  }

  const cleanDeck = sanitizeDeck(profile.lifeDeck);
  const cleanName = sanitizeHostName(profile.name);
  const memberRef = doc(db, "sync_rooms", roomId, "members", memberId);
  const memberPath = `sync_rooms/${roomId}/members/${memberId}`;

  try {
    if (alreadyMember) {
      await updateDoc(memberRef, {
        name: cleanName,
        roleTag: getTopAreaArchetype(cleanDeck),
        avatarUrl: sanitizeAvatarUrl(profile.avatarDataUrl),
        desireTargetArea: profile.moveAndHoldStory.desireTargetArea || "ROL",
        lifeDeck: cleanDeck,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(memberRef, {
        roomId,
        memberId,
        name: cleanName,
        roleTag: getTopAreaArchetype(cleanDeck),
        avatarUrl: sanitizeAvatarUrl(profile.avatarDataUrl),
        desireTargetArea: profile.moveAndHoldStory.desireTargetArea || "ROL",
        lifeDeck: cleanDeck,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, alreadyMember ? OperationType.UPDATE : OperationType.CREATE, memberPath);
  }

  return { roomId, memberId, lens };
}

export async function syncMemberToRoom(
  roomId: string,
  memberId: string,
  profile: PotentialKeyProfile
): Promise<void> {
  const cleanDeck = sanitizeDeck(profile.lifeDeck);
  const cleanName = sanitizeHostName(profile.name);
  const memberPath = `sync_rooms/${roomId}/members/${memberId}`;
  const memberRef = doc(db, "sync_rooms", roomId, "members", memberId);

  try {
    await updateDoc(memberRef, {
      name: cleanName,
      roleTag: getTopAreaArchetype(cleanDeck),
      avatarUrl: sanitizeAvatarUrl(profile.avatarDataUrl),
      desireTargetArea: profile.moveAndHoldStory.desireTargetArea || "ROL",
      lifeDeck: cleanDeck,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, memberPath);
  }
}

export async function updateRoomLens(
  roomId: string,
  hostName: string,
  lens: RelationshipLens
): Promise<void> {
  const roomPath = `sync_rooms/${roomId}`;
  try {
    await updateDoc(doc(db, "sync_rooms", roomId), {
      lens: sanitizeLens(lens),
      hostName: sanitizeHostName(hostName),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, roomPath);
  }
}

export async function leaveSyncRoom(roomId: string, memberId: string): Promise<void> {
  const memberPath = `sync_rooms/${roomId}/members/${memberId}`;
  try {
    await deleteDoc(doc(db, "sync_rooms", roomId, "members", memberId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, memberPath);
  }
}

export function subscribeToSyncRoom(
  roomId: string,
  onRoom: (room: SyncRoomState | null) => void,
  onMembers: (members: SyncRoomMemberData[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const roomPath = `sync_rooms/${roomId}`;
  const membersPath = `sync_rooms/${roomId}/members`;

  const unsubRoom = onSnapshot(
    doc(db, "sync_rooms", roomId),
    (snap) => {
      if (!snap.exists()) {
        onRoom(null);
        return;
      }
      const d = snap.data() as {
        roomId: string;
        hostMemberId: string;
        hostName: string;
        lens: RelationshipLens;
      };
      onRoom({
        roomId: d.roomId,
        hostMemberId: d.hostMemberId,
        hostName: d.hostName,
        lens: sanitizeLens(d.lens),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, roomPath);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  const membersQuery = query(
    collection(db, "sync_rooms", roomId, "members"),
    where("roomId", "==", roomId),
    limit(8)
  );

  const unsubMembers = onSnapshot(
    membersQuery,
    (snap) => {
      const list: SyncRoomMemberData[] = snap.docs.map((d) => {
        const data = d.data() as {
          roomId: string;
          memberId: string;
          name: string;
          roleTag?: string;
          avatarUrl?: string;
          desireTargetArea?: LifeAreaKey;
          lifeDeck: LifeDeckScores;
          joinedAt?: { toMillis?: () => number };
        };
        return {
          roomId: data.roomId,
          memberId: data.memberId,
          name: data.name,
          roleTag: data.roleTag ?? "",
          avatarUrl: data.avatarUrl ?? "",
          desireTargetArea: data.desireTargetArea ?? "ROL",
          lifeDeck: sanitizeDeck(data.lifeDeck),
          joinedAtMs:
            typeof data.joinedAt?.toMillis === "function" ? data.joinedAt.toMillis() : 0,
        };
      });
      list.sort((a, b) => a.joinedAtMs - b.joinedAtMs);
      onMembers(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, membersPath);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  return () => {
    unsubRoom();
    unsubMembers();
  };
}
