import type { PotentialKeyProfile } from "./types";

export const PBKDF2_ITERATIONS = 100000;
export const PBKDF2_ALGO_LABEL = "pbkdf2-sha256-v2" as const;
const PBKDF2_FORMAT_RE = /^pbkdf2\$(\d+)\$([a-f0-9]{32})\$([a-f0-9]{64})$/;

export function normalizeArcCode(code: string): string {
  return code.trim().toUpperCase();
}

export function isValidArcCodeFormat(code: string): boolean {
  const norm = normalizeArcCode(code);
  return /^ARC-[A-Z0-9]{2,12}(-[A-Z0-9]{2,12})?$/.test(norm);
}

export function sanitizePinDigits(input: string): string {
  return input.replace(/\D/g, "").slice(0, 6);
}

export function isValidArcPin(pin: string): boolean {
  return /^\d{6}$/.test(pin.trim());
}

export function normalizeRecoveryEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidRecoveryEmail(email: string): boolean {
  const clean = normalizeRecoveryEmail(email);
  return clean.length >= 5 && clean.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean);
}

export function maskRecoveryEmail(email: string): string {
  const clean = normalizeRecoveryEmail(email);
  const atIdx = clean.indexOf("@");
  if (atIdx <= 0) return "";
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx + 1);
  if (!domain) return "";
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
}

export function isStrongPbkdf2Hash(hash?: string): boolean {
  return typeof hash === "string" && /^pbkdf2\$100000\$[a-f0-9]{32}\$[a-f0-9]{64}$/.test(hash);
}

function toHex(bytes: Uint8Array): string {
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function derivePbkdf2Hex(
  secret: string,
  arcCode: string,
  saltBytes: Uint8Array,
  iterations: number
): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error("WebCrypto SubtleCrypto is required for secure PIN hashing.");
  }
  const normalizedPayload = `naevicc:arc-pbkdf2-v2:${normalizeArcCode(arcCode)}:${secret}`;
  const keyMaterial = await subtle.importKey(
    "raw",
    new TextEncoder().encode(normalizedPayload),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );
  const saltBuffer = new Uint8Array(saltBytes).buffer;
  const bits = await subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: saltBuffer,
      iterations,
    },
    keyMaterial,
    256
  );
  return toHex(new Uint8Array(bits));
}

async function deriveLegacySha256Hex(secret: string, arcCode: string): Promise<string> {
  const payload = `naevicc:arc-sec-v1:${normalizeArcCode(arcCode)}:${secret}`;
  const encoded = new TextEncoder().encode(payload);
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return "";
  const digest = await subtle.digest("SHA-256", encoded);
  return toHex(new Uint8Array(digest));
}

export async function hashArcSecret(secret: string, arcCode: string): Promise<string> {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj?.getRandomValues || !cryptoObj?.subtle) {
    throw new Error("Browser or runtime WebCrypto API unavailable.");
  }
  const saltBytes = new Uint8Array(16);
  cryptoObj.getRandomValues(saltBytes);
  const saltHex = toHex(saltBytes);
  const derivedHex = await derivePbkdf2Hex(secret, arcCode, saltBytes, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${saltHex}$${derivedHex}`;
}

export async function verifyArcSecret(
  candidate: string,
  arcCode: string,
  expectedHash?: string
): Promise<boolean> {
  if (!expectedHash || typeof expectedHash !== "string") return false;

  const pbkdf2Match = expectedHash.match(PBKDF2_FORMAT_RE);
  if (pbkdf2Match) {
    const iterations = Number(pbkdf2Match[1]);
    if (!Number.isFinite(iterations) || iterations < 10000 || iterations > 1000000) {
      return false;
    }
    const saltBytes = fromHex(pbkdf2Match[2]);
    const expectedHex = pbkdf2Match[3];
    const derivedHex = await derivePbkdf2Hex(candidate, arcCode, saltBytes, iterations);
    return constantTimeEqual(derivedHex, expectedHex);
  }

  // Backward compatibility with legacy SHA-256 hashes (migrates to PBKDF2 on unlock)
  if (/^[a-f0-9]{64}$/i.test(expectedHash)) {
    const legacyHex = await deriveLegacySha256Hex(candidate, arcCode);
    return constantTimeEqual(legacyHex, expectedHash.toLowerCase());
  }

  return false;
}

/**
 * Removes plaintext recoveryEmail before persisting to browser storage or snapshots.
 * Keeps salted hashes and masked email hint for offline continuity.
 */
export function stripPlaintextRecoveryEmail(profile: PotentialKeyProfile): PotentialKeyProfile {
  const next = { ...profile };
  if (next.recoveryEmail && !next.recoveryEmailMask) {
    next.recoveryEmailMask = maskRecoveryEmail(next.recoveryEmail);
  }
  delete next.recoveryEmail;
  return next;
}

/**
 * Strips all sensitive credential fields (plaintext email, PIN hashes, email hashes)
 * before exporting or saving profile snapshots outside the isolated security vault.
 */
export function stripAllArcSecrets(profile: PotentialKeyProfile): PotentialKeyProfile {
  const next = stripPlaintextRecoveryEmail(profile);
  delete next.arcPinHash;
  delete next.recoveryEmailHash;
  return next;
}
