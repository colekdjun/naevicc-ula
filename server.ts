import "dotenv/config";
import express from "express";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

function getStandardAi(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function getDecisionsAi(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") return null;
  return new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function extractGeminiError(err: unknown): { status: number; message: string; code: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const statusMatch = raw.match(/\b(400|401|402|403|404|429|500|503)\b/);
  let status = statusMatch ? Number(statusMatch[1]) : 500;
  let code = "GEMINI_ERROR";
  if (raw.includes("PERMISSION_DENIED") || status === 403) {
    status = 403;
    code = "PERMISSION_DENIED";
  } else if (raw.includes("API_KEY_INVALID") || raw.includes("API key not valid")) {
    status = 400;
    code = "API_KEY_INVALID";
  } else if (raw.includes("RESOURCE_EXHAUSTED") || status === 429) {
    status = 429;
    code = "RESOURCE_EXHAUSTED";
  } else if (raw.includes("NOT_FOUND") || status === 404) {
    status = 404;
    code = "NOT_FOUND";
  }
  return { status, message: raw, code };
}

async function startServer(): Promise<void> {
  const app = express();
  const httpServer = http.createServer(app);
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });
  app.use(express.json({ limit: "15mb" }));

  const createIpRateLimiter = (prefix: string, maxRequests: number, windowMs: number) => {
    const buckets = new Map<string, { count: number; resetAtMs: number }>();
    const prune = (now: number) => {
      if (buckets.size < 500) return;
      for (const [k, v] of buckets) {
        if (v.resetAtMs <= now) buckets.delete(k);
      }
    };
    return (req: express.Request, res: express.Response, next: express.NextFunction) => {
      const now = Date.now();
      prune(now);
      const ip = (req.ip || req.socket.remoteAddress || "unknown").slice(0, 64);
      const key = `${prefix}:${ip}`;
      const existing = buckets.get(key);
      if (!existing || existing.resetAtMs <= now) {
        buckets.set(key, { count: 1, resetAtMs: now + windowMs });
        next();
        return;
      }
      if (existing.count >= maxRequests) {
        res.status(429).json({
          error: "Terlalu banyak permintaan dalam waktu singkat. Coba lagi beberapa saat.",
          code: "RATE_LIMITED",
        });
        return;
      }
      existing.count += 1;
      next();
    };
  };

  const insightsLimiter = createIpRateLimiter("insights", 20, 10 * 60 * 1000);
  const decisionsLimiter = createIpRateLimiter("decisions", 20, 10 * 60 * 1000);
  const habitsLimiter = createIpRateLimiter("habits", 40, 10 * 60 * 1000);
  const imageGenLimiter = createIpRateLimiter("keycard", 8, 10 * 60 * 1000);
  const arcCheckLimiter = createIpRateLimiter("arc-check", 40, 15 * 60 * 1000);
  const arcSyncLimiter = createIpRateLimiter("arc-sync", 25, 15 * 60 * 1000);

  app.get("/api/health", (_req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const hasApiKey = Boolean(apiKey && apiKey !== "MY_GEMINI_API_KEY");
    res.json({ ok: true, hasApiKey });
  });

  // Low-latency personalized Indonesian insights using gemini-3.5-flash-lite
  app.post("/api/insights/fast", insightsLimiter, async (req, res) => {
    const ai = getStandardAi();
    if (!ai) {
      res.status(503).json({
        error: "GEMINI_API_KEY belum terpasang di server. Aktifkan API key untuk fitur AI.",
        code: "API_KEY_MISSING",
      });
      return;
    }

    const { contextType, payload } = req.body ?? {};
    const validContexts = new Set(["sync", "move_hold", "life_deck"]);
    if (!contextType || typeof contextType !== "string" || !validContexts.has(contextType) || !payload) {
      res.status(400).json({ error: "Payload tidak lengkap.", code: "INVALID_INPUT" });
      return;
    }

    const safePayload = JSON.stringify(payload).slice(0, 12000);
    const systemInstruction =
      "Kamu adalah mentor reflektif naevicc. Jawab selalu dalam Bahasa Indonesia yang santai, natural, hangat, dan mudah dipahami tanpa istilah teori rumit atau kode internal seperti PHY/PSY/SPI. Berikan poin yang langsung bisa dipraktikkan.";

    const userPrompt =
      contextType === "sync"
        ? `Analisis dinamika Sync & Ripple (2-3 orang) dari data berikut: ${safePayload}. Buat ringkasan kecocokan, potensi gesekan yang perlu dijaga, dan satu langkah sinkronisasi hari ini.`
        : contextType === "move_hold"
          ? `Analisis kondisi Move & Room to Hold dari data berikut: ${safePayload}. Jelaskan hubungan antara dorongan aksi dan kapasitas daya tampungnya, serta satu penyesuaian kecil hari ini.`
          : `Analisis profil Life Deck & kebiasaan dari data berikut: ${safePayload}. Soroti kekuatan utama, area yang butuh dirawat, dan satu ritual kecil yang realistis.`;

    try {
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash-lite",
        contents: userPrompt,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: { type: Type.STRING, description: "Judul singkat 4-8 kata" },
              summary: { type: Type.STRING, description: "Ringkasan 2-3 kalimat santai" },
              actionStep: { type: Type.STRING, description: "1 langkah konkret hari ini" },
              watchOut: { type: Type.STRING, description: "1 hal yang perlu dijaga" },
            },
            required: ["headline", "summary", "actionStep", "watchOut"],
          },
        },
      });

      const rawText = (response.text ?? "{}").trim();
      const parsed = JSON.parse(rawText);
      res.json({ insight: parsed, model: "gemini-3.5-flash-lite" });
    } catch (err) {
      const { status, message, code } = extractGeminiError(err);
      res.status(status).json({ error: message, code });
    }
  });

  // Calibrated rubric & readiness gate via Decisions API (gemini-decision-1)
  app.post("/api/decisions/evaluate", decisionsLimiter, async (req, res) => {
    const decisionsAi = getDecisionsAi();
    if (!decisionsAi) {
      res.status(503).json({
        error: "GEMINI_API_KEY belum terpasang di server untuk evaluasi kesiapan.",
        code: "API_KEY_MISSING",
      });
      return;
    }

    const { profileSummary, story, moveScore, holdScore, innerStates } = req.body ?? {};
    if (!profileSummary || typeof profileSummary !== "object") {
      res.status(400).json({ error: "Data profil wajib diisi.", code: "INVALID_INPUT" });
      return;
    }

    const serializedInput = JSON.stringify({
      lifeDeckSummary: profileSummary,
      story: story ?? {},
      moveScore: Number(moveScore ?? 5),
      holdScore: Number(holdScore ?? 5),
      innerStates: Array.isArray(innerStates) ? innerStates.slice(0, 3) : [],
    }).slice(0, 12000);

    if (!serializedInput.trim()) {
      res.status(400).json({ error: "Input evaluasi kosong.", code: "INVALID_INPUT" });
      return;
    }

    const burnoutCriteria = [
      "Rested and sustainable: strong holding capacity, low pressure, steady pace.",
      "Mild stretch: productive momentum with manageable friction.",
      "Overextended: drive outpaces recovery or boundaries; needs deliberate pacing.",
      "High burnout risk: heavy hurdles and depleted holding room; pause and restore first.",
    ];

    try {
      const result = await decisionsAi.decisions.create({
        model: "gemini-decision-1",
        input: [{ type: "text", text: serializedInput }],
        questions: {
          readiness_gate: {
            type: "noul",
            instructions:
              "Is the user's current move grounded in enough holding capacity and clear action steps to proceed today without overloading?",
            criteria: {
              true_description: "Action plan is realistic and supported by adequate holding capacity.",
              false_description: "Hurdles, low energy/holding capacity, or unclear steps make pushing harder risky right now.",
            },
          },
          primary_lever: {
            type: "choice",
            instructions: "Which single strategic lever helps this user most right now?",
            criteria: {
              lower_friction: "Simplify hurdles, reduce noise, or break the move into a tiny step.",
              push_momentum: "Capacity is solid; commit to concrete execution today.",
              restore_capacity: "Replenish sleep, calm, boundaries, or holding room before accelerating.",
              sharpen_focus: "Clarify one priority desire instead of scattering energy.",
            },
          },
          burnout_risk: {
            type: "score",
            instructions: "Rate the user's current overextension and burnout risk from sustainable to critical.",
            criteria: burnoutCriteria,
          },
        },
      });

      if (!result.answers) {
        res.status(400).json({
          error: "Evaluasi ditolak oleh filter keamanan input.",
          code: "CONTENT_BLOCKED",
          promptFeedback: result.prompt_feedback,
        });
        return;
      }

      res.json({
        answers: result.answers,
        burnoutLegend: burnoutCriteria,
        model: "gemini-decision-1",
      });
    } catch (err) {
      const { status, message, code } = extractGeminiError(err);
      res.status(status).json({ error: message, code });
    }
  });

  // Analyze ambiguous custom habit text ('Tidak tahu') into kind (ritual/escape) and Navax area
  app.post("/api/habits/classify", habitsLimiter, async (req, res) => {
    const { label, preferredKind, preferredArea } = req.body ?? {};
    const cleanLabel = typeof label === "string" ? label.trim().slice(0, 200) : "";
    if (cleanLabel.length < 2) {
      res.status(400).json({ error: "Tulisan kebiasaan terlalu singkat.", code: "INVALID_INPUT" });
      return;
    }

    const ai = getStandardAi();
    if (!ai) {
      res.status(200).json({
        fallbackToClient: true,
        model: "rule-engine",
      });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash-lite",
        contents: `Analisis kebiasaan pribadi berbahasa Indonesia berikut untuk sistem Navax: "${cleanLabel}".
Tentukan apakah kebiasaan ini bersifat membangun energi/positif ("ritual") atau menguras/pelarian/negatif ("escape"), dan tentukan paling cocok masuk ke aspek Navax mana di antara:
- PHY (Badan & Tenaga: tidur, makan, olahraga, hidrasi, kesehatan fisik)
- PSY (Hati & Pikiran: emosi, stres, overthinking, scrolling medsos, journaling, ketenangan)
- SPI (Nilai & Makna: doa, ibadah, syukur, refleksi hening, tujuan)
- INT (Akal & Fokus: membaca, belajar, riset, keahlian)
- AEX (Indra & Kreasi: seni, musik, gambar, menulis kreatif, estetika)
- SOC (Keluarga & Teman: relasi dekat, ngobrol, silaturahmi, gosip)
- ROL (Karya & Peran: pekerjaan, kuliah, tugas, produktivitas, menunda kerja)
- FIN (Finansial & Nilai: menabung, belanja impulsif, anggaran, utang, pengeluaran)
- ENV (Ruang & Alam: kerapian kamar, bersih-bersih, meja kerja, alam).
${preferredKind && preferredKind !== "unknown" ? `Catatan pengguna sudah memilih jenis: ${preferredKind}.` : ""}
${preferredArea && preferredArea !== "unknown" ? `Catatan pengguna sudah memilih aspek: ${preferredArea}.` : ""}`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              kind: { type: Type.STRING, enum: ["ritual", "escape"] },
              area: {
                type: Type.STRING,
                enum: ["PHY", "PSY", "SPI", "INT", "AEX", "SOC", "ROL", "FIN", "ENV"],
              },
              reason: { type: Type.STRING },
            },
            required: ["kind", "area", "reason"],
          },
        },
      });

      const parsed = JSON.parse(response.text || "{}");
      res.json({ classification: parsed, model: "gemini-3.5-flash-lite" });
    } catch {
      res.status(200).json({
        fallbackToClient: true,
        model: "rule-engine",
      });
    }
  });

  // Create or edit collectible Key Card illustration via gemini-3.1-flash-lite-image
  app.post("/api/keycard/generate", imageGenLimiter, async (req, res) => {
    const ai = getStandardAi();
    if (!ai) {
      res.status(503).json({
        error: "Foto terpasang di kartu. Aktifkan AI key terlebih dahulu untuk mengubah ke gaya karakter.",
        code: "API_KEY_MISSING",
      });
      return;
    }

    const { prompt, name, themeLabel, auraPalette, sourceImageDataUrl } = req.body ?? {};
    const cleanPrompt = typeof prompt === "string" ? prompt.trim() : "";
    if (!cleanPrompt && !sourceImageDataUrl) {
      res.status(400).json({ error: "Masukkan deskripsi atau unggah foto terlebih dahulu.", code: "INVALID_INPUT" });
      return;
    }

    const parts: Array<{ text?: string; inlineData?: { data: string; mimeType: string } }> = [];

    if (typeof sourceImageDataUrl === "string") {
      if (sourceImageDataUrl.length > 6_000_000) {
        res.status(413).json({ error: "Ukuran foto terlalu besar (maksimal ~4MB).", code: "PAYLOAD_TOO_LARGE" });
        return;
      }
      if (sourceImageDataUrl.startsWith("data:image/")) {
        const match = sourceImageDataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
        if (!match) {
          res.status(400).json({ error: "Format gambar harus PNG, JPG, atau WEBP.", code: "INVALID_IMAGE" });
          return;
        }
        parts.push({
          inlineData: {
            mimeType: match[1] === "image/jpg" ? "image/jpeg" : match[1],
            data: match[2],
          },
        });
      }
    }

    const artDirection = [
      "Create a stylized full-body collectible character illustration (head to toe standing pose centered cleanly inside vertical 9:16 proportions) matching a playful tactile storybook / vinyl designer-figurine aesthetic with warm cream and pastel-toned backdrop.",
      `Subject name: ${typeof name === "string" && name.trim() ? name.trim().slice(0, 40) : "Explorer"}.`,
      `Dominant Navax aura & theme: ${typeof themeLabel === "string" ? themeLabel.slice(0, 60) : "Warm Balanced"} (${typeof auraPalette === "string" ? auraPalette.slice(0, 80) : "warm gold and cream ink"}).`,
      cleanPrompt
        ? `User art direction / edit request: ${cleanPrompt.slice(0, 400)}.`
        : "Transform the person from the uploaded photo—preserving their recognizable hairstyle, clothing colors, glasses/accessories, and expression—into a charming full-body collectible storybook figure standing centered against a clean atmospheric cream-gold aura background.",
      "Leave clean breathing margin around the top and bottom-right corner and do NOT render any text, letters, numbers, logos, or card borders inside the generated artwork itself.",
    ].join(" ");

    parts.push({ text: artDirection });

    try {
      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite-image",
        contents: { parts },
        config: {
          imageConfig: {
            aspectRatio: "9:16",
          },
        },
      });

      let imageDataUrl: string | null = null;
      let textNote = "";
      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.thought) continue;
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType ?? "image/png";
          imageDataUrl = `data:${mime};base64,${part.inlineData.data}`;
        } else if (part.text) {
          textNote += part.text;
        }
      }

      if (!imageDataUrl) {
        res.status(502).json({
          error: "Model tidak mengembalikan gambar. Silakan coba prompt lain.",
          code: "NO_IMAGE_RETURNED",
        });
        return;
      }

      res.json({ imageDataUrl, note: textNote.trim(), model: "gemini-3.1-flash-lite-image" });
    } catch (err) {
      const { status, message, code } = extractGeminiError(err);
      res.status(status).json({ error: message, code });
    }
  });

  // ============================================================================
  // ARC Code 6-Digit PIN & Recovery Email Vault Routes (Session-Signed & Hardened)
  // ============================================================================
  const ARC_STORE_PATH = process.env.ARC_STORE_PATH?.trim() || "/tmp/naevicc-arc-accounts.json";
  const envSessionSecret = process.env.ARC_SESSION_SECRET?.trim();
  const ARC_SESSION_SECRET =
    envSessionSecret && envSessionSecret !== "REPLACE_WITH_RANDOM_HEX_SECRET"
      ? envSessionSecret
      : crypto.randomBytes(32).toString("hex");
  const ARC_CODE_RE = /^ARC-[A-Z0-9]{2,12}(-[A-Z0-9]{2,12})?$/;
  const PIN_RE = /^\d{6}$/;
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  interface StoredArcAccount {
    syncCode: string;
    pinScryptHash?: string;
    recoveryEmailScryptHash?: string;
    recoveryEmailMask?: string;
    profileSnapshot?: Record<string, unknown>;
    updatedAtMs: number;
  }

  const arcAttemptBuckets = new Map<string, { count: number; resetAtMs: number }>();

  const getRateLimitKey = (prefix: string, req: express.Request, code: string): string => {
    const ip = (req.ip || "unknown").slice(0, 64);
    return `${prefix}:${ip}:${code}`;
  };

  const checkArcRateLimit = (key: string): boolean => {
    const now = Date.now();
    const bucket = arcAttemptBuckets.get(key);
    if (!bucket || bucket.resetAtMs <= now) {
      return true;
    }
    return bucket.count < 8;
  };

  const recordArcFailure = (key: string): void => {
    const now = Date.now();
    const bucket = arcAttemptBuckets.get(key);
    if (!bucket || bucket.resetAtMs <= now) {
      arcAttemptBuckets.set(key, { count: 1, resetAtMs: now + 15 * 60 * 1000 });
    } else {
      bucket.count += 1;
    }
  };

  const clearArcFailures = (key: string): void => {
    arcAttemptBuckets.delete(key);
  };

  const issueArcSessionToken = (syncCode: string): string => {
    const payload = Buffer.from(
      JSON.stringify({
        syncCode,
        exp: Date.now() + 24 * 60 * 60 * 1000,
      }),
      "utf8"
    ).toString("base64url");
    const sig = crypto
      .createHmac("sha256", ARC_SESSION_SECRET)
      .update(payload)
      .digest("base64url");
    return `${payload}.${sig}`;
  };

  const verifyArcSessionToken = (authHeader: string | undefined, expectedSyncCode: string): boolean => {
    if (!authHeader || !authHeader.startsWith("Bearer ")) return false;
    const token = authHeader.slice(7).trim();
    const dotIdx = token.indexOf(".");
    if (dotIdx <= 0) return false;
    const payloadB64 = token.slice(0, dotIdx);
    const sigB64 = token.slice(dotIdx + 1);
    if (!payloadB64 || !sigB64) return false;

    const expectedSig = crypto
      .createHmac("sha256", ARC_SESSION_SECRET)
      .update(payloadB64)
      .digest("base64url");
    const actualBuf = Buffer.from(sigB64, "utf8");
    const expectedBuf = Buffer.from(expectedSig, "utf8");
    if (actualBuf.length !== expectedBuf.length) return false;
    if (!crypto.timingSafeEqual(actualBuf, expectedBuf)) return false;

    try {
      const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as {
        syncCode?: string;
        exp?: number;
      };
      return (
        typeof parsed.syncCode === "string" &&
        parsed.syncCode === expectedSyncCode &&
        typeof parsed.exp === "number" &&
        parsed.exp > Date.now()
      );
    } catch {
      return false;
    }
  };

  const readArcStore = (): Record<string, StoredArcAccount> => {
    try {
      if (!fs.existsSync(ARC_STORE_PATH)) return {};
      const raw = fs.readFileSync(ARC_STORE_PATH, "utf8");
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, StoredArcAccount>)
        : {};
    } catch {
      return {};
    }
  };

  const writeArcStore = (store: Record<string, StoredArcAccount>): void => {
    try {
      const tmpPath = `${ARC_STORE_PATH}.${process.pid}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(store), { encoding: "utf8", mode: 0o600 });
      fs.renameSync(tmpPath, ARC_STORE_PATH);
    } catch {
      // Ignore write failures gracefully on read-only environments
    }
  };

  const scryptHashSecret = (secret: string, salt?: string): string => {
    const useSalt = salt || crypto.randomBytes(16).toString("hex");
    const derived = crypto.scryptSync(secret, `naevicc:${useSalt}`, 32).toString("hex");
    return `${useSalt}:${derived}`;
  };

  const verifyScryptSecret = (secret: string, stored?: string): boolean => {
    if (!stored || !stored.includes(":")) return false;
    const [salt, expectedHex] = stored.split(":");
    if (!salt || !expectedHex) return false;
    const derived = crypto.scryptSync(secret, `naevicc:${salt}`, 32);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  };

  const maskEmail = (email: string): string => {
    const clean = email.trim().toLowerCase();
    const idx = clean.indexOf("@");
    if (idx <= 0) return "";
    const local = clean.slice(0, idx);
    const domain = clean.slice(idx + 1);
    return `${local.slice(0, Math.min(2, local.length))}***@${domain}`;
  };

  const sanitizeSnapshot = (raw: unknown): Record<string, unknown> | undefined => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
    const copy = { ...(raw as Record<string, unknown>) };
    delete copy.recoveryEmail;
    delete copy.arcPinHash;
    delete copy.recoveryEmailHash;
    return copy;
  };

  app.post("/api/arc/check", arcCheckLimiter, (req, res) => {
    const code = typeof req.body?.syncCode === "string" ? req.body.syncCode.trim().toUpperCase() : "";
    if (!ARC_CODE_RE.test(code)) {
      res.status(400).json({ error: "Format Kode ARC tidak valid." });
      return;
    }
    const store = readArcStore();
    const record = store[code];
    if (!record) {
      res.json({ found: false, hasPin: false, hasRecoveryEmail: false, recoveryEmailMask: "" });
      return;
    }
    const hasPin = Boolean(record.pinScryptHash);
    const hasActiveSession = verifyArcSessionToken(req.headers.authorization, code);
    res.json({
      found: true,
      hasPin,
      hasRecoveryEmail: Boolean(record.recoveryEmailScryptHash),
      recoveryEmailMask: record.recoveryEmailMask || "",
      profileSnapshot: hasActiveSession ? sanitizeSnapshot(record.profileSnapshot) : undefined,
    });
  });

  app.post("/api/arc/sync-account", arcSyncLimiter, (req, res) => {
    const code = typeof req.body?.syncCode === "string" ? req.body.syncCode.trim().toUpperCase() : "";
    if (!ARC_CODE_RE.test(code)) {
      res.status(400).json({ error: "Format Kode ARC tidak valid." });
      return;
    }
    const prevCode =
      typeof req.body?.previousSyncCode === "string"
        ? req.body.previousSyncCode.trim().toUpperCase()
        : "";
    const newPin = typeof req.body?.newPin === "string" ? req.body.newPin.trim() : undefined;
    const currentPin = typeof req.body?.currentPin === "string" ? req.body.currentPin.trim() : undefined;
    const recoveryEmailRaw =
      typeof req.body?.recoveryEmail === "string" ? req.body.recoveryEmail.trim().toLowerCase() : undefined;
    const verifiedByEmail =
      typeof req.body?.verifiedRecoveryEmail === "string"
        ? req.body.verifiedRecoveryEmail.trim().toLowerCase()
        : undefined;

    if (newPin !== undefined && !PIN_RE.test(newPin)) {
      res.status(400).json({ error: "PIN harus berupa 6 angka." });
      return;
    }
    if (recoveryEmailRaw !== undefined && recoveryEmailRaw !== "" && !EMAIL_RE.test(recoveryEmailRaw)) {
      res.status(400).json({ error: "Format email pemulihan tidak valid." });
      return;
    }

    const store = readArcStore();
    const existing = store[code] || (prevCode && ARC_CODE_RE.test(prevCode) ? store[prevCode] : undefined);

    // Protect existing accounts from unauthorized overwrites (even PIN-less accounts require an active session)
    if (existing) {
      const hasSession =
        verifyArcSessionToken(req.headers.authorization, existing.syncCode) ||
        verifyArcSessionToken(req.headers.authorization, code);
      const currentValid = Boolean(
        currentPin && existing.pinScryptHash && verifyScryptSecret(currentPin, existing.pinScryptHash)
      );
      const recoveryValid = Boolean(
        verifiedByEmail &&
          existing.recoveryEmailScryptHash &&
          verifyScryptSecret(verifiedByEmail, existing.recoveryEmailScryptHash)
      );

      // Explicit PIN change always requires currentPin or verifiedRecoveryEmail
      if (newPin && existing.pinScryptHash && !currentValid && !recoveryValid) {
        res.status(403).json({ error: "PIN saat ini salah. Verifikasi PIN lama atau gunakan email pemulihan." });
        return;
      }

      if (!hasSession && !currentValid && !recoveryValid) {
        res.status(403).json({
          error: "Sesi belum terverifikasi. Masukkan PIN atau pulihkan akses Kode ARC terlebih dahulu.",
        });
        return;
      }
    }

    const nextRecord: StoredArcAccount = {
      syncCode: code,
      pinScryptHash: newPin ? scryptHashSecret(newPin) : existing?.pinScryptHash,
      recoveryEmailScryptHash:
        recoveryEmailRaw && EMAIL_RE.test(recoveryEmailRaw)
          ? scryptHashSecret(recoveryEmailRaw)
          : existing?.recoveryEmailScryptHash,
      recoveryEmailMask:
        recoveryEmailRaw && EMAIL_RE.test(recoveryEmailRaw)
          ? maskEmail(recoveryEmailRaw)
          : existing?.recoveryEmailMask,
      profileSnapshot: sanitizeSnapshot(req.body?.profile) ?? existing?.profileSnapshot,
      updatedAtMs: Date.now(),
    };

    if (prevCode && prevCode !== code && store[prevCode]) {
      delete store[prevCode];
    }
    store[code] = nextRecord;
    writeArcStore(store);

    res.json({
      ok: true,
      hasPin: Boolean(nextRecord.pinScryptHash),
      hasRecoveryEmail: Boolean(nextRecord.recoveryEmailScryptHash),
      recoveryEmailMask: nextRecord.recoveryEmailMask || "",
      sessionToken: issueArcSessionToken(code),
    });
  });

  app.post("/api/arc/verify-pin", (req, res) => {
    const code = typeof req.body?.syncCode === "string" ? req.body.syncCode.trim().toUpperCase() : "";
    const pin = typeof req.body?.pin === "string" ? req.body.pin.trim() : "";
    if (!ARC_CODE_RE.test(code) || !PIN_RE.test(pin)) {
      res.status(400).json({ ok: false, error: "Kode ARC atau PIN 6 angka tidak valid." });
      return;
    }
    const rlKey = getRateLimitKey("pin", req, code);
    if (!checkArcRateLimit(rlKey)) {
      res.status(429).json({
        ok: false,
        error: "Terlalu banyak percobaan PIN. Coba lagi beberapa menit atau gunakan Lupa PIN.",
      });
      return;
    }
    const store = readArcStore();
    const record = store[code];
    if (!record || !record.pinScryptHash) {
      res.status(404).json({ ok: false, error: "PIN untuk Kode ARC ini belum terdaftar di server." });
      return;
    }
    if (!verifyScryptSecret(pin, record.pinScryptHash)) {
      recordArcFailure(rlKey);
      res.status(401).json({ ok: false, error: "PIN 6 angka salah." });
      return;
    }
    clearArcFailures(rlKey);
    res.json({
      ok: true,
      profileSnapshot: sanitizeSnapshot(record.profileSnapshot),
      hasRecoveryEmail: Boolean(record.recoveryEmailScryptHash),
      recoveryEmailMask: record.recoveryEmailMask || "",
      sessionToken: issueArcSessionToken(code),
    });
  });

  app.post("/api/arc/recover-pin", (req, res) => {
    const code = typeof req.body?.syncCode === "string" ? req.body.syncCode.trim().toUpperCase() : "";
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const newPin = typeof req.body?.newPin === "string" ? req.body.newPin.trim() : undefined;

    if (!ARC_CODE_RE.test(code) || !EMAIL_RE.test(email)) {
      res.status(400).json({ ok: false, error: "Masukkan Kode ARC dan format email yang valid." });
      return;
    }
    const rlKey = getRateLimitKey("rec", req, code);
    if (!checkArcRateLimit(rlKey)) {
      res.status(429).json({ ok: false, error: "Terlalu banyak percobaan pemulihan. Coba lagi nanti." });
      return;
    }
    const store = readArcStore();
    const record = store[code];
    if (!record || !record.recoveryEmailScryptHash) {
      res.status(404).json({ ok: false, error: "Kode ARC ini belum memiliki email pemulihan terdaftar." });
      return;
    }
    if (!verifyScryptSecret(email, record.recoveryEmailScryptHash)) {
      recordArcFailure(rlKey);
      res.status(401).json({ ok: false, error: "Email tidak cocok dengan email pemulihan yang terdaftar." });
      return;
    }
    clearArcFailures(rlKey);

    if (newPin !== undefined) {
      if (!PIN_RE.test(newPin)) {
        res.status(400).json({ ok: false, error: "PIN baru harus berupa 6 angka." });
        return;
      }
      record.pinScryptHash = scryptHashSecret(newPin);
      record.updatedAtMs = Date.now();
      store[code] = record;
      writeArcStore(store);
      clearArcFailures(getRateLimitKey("pin", req, code));
      res.json({
        ok: true,
        verified: true,
        resetDone: true,
        profileSnapshot: sanitizeSnapshot(record.profileSnapshot),
        recoveryEmailMask: record.recoveryEmailMask || "",
        sessionToken: issueArcSessionToken(code),
      });
      return;
    }

    res.json({
      ok: true,
      verified: true,
      resetDone: false,
      recoveryEmailMask: record.recoveryEmailMask || "",
    });
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const hmrDisabled = process.env.DISABLE_HMR === "true";
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: hmrDisabled ? false : { server: httpServer },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*all", (_req, res) => {
      const indexHtml = path.join(distDir, "index.html");
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send("Build not found");
      }
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`naevicc server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
