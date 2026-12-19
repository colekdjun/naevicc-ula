/**
 * Formats user / character names onto the curved dark Key Card nameplate:
 * - Single-word or short names stay on 1 bold line.
 * - Multi-word names (or two syllables separated by space) stack cleanly across 2 lines
 *   and gracefully abbreviate long middle/last words so text fits crisply without a box.
 */
export function formatCardNameplate(rawName: string): {
  lines: string[];
  isTwoLine: boolean;
} {
  const cleaned = rawName.trim().replace(/\s+/g, " ");
  if (!cleaned) {
    return { lines: ["Explorer"], isTwoLine: false };
  }

  const words = cleaned.split(" ");
  if (words.length === 1) {
    const word = words[0];
    if (word.length <= 12) {
      return { lines: [word], isTwoLine: false };
    }
    return { lines: [`${word.slice(0, 10)}.`], isTwoLine: false };
  }

  // Two or more words: stack top & bottom cleanly
  const first = words[0].length > 9 ? `${words[0].slice(0, 7)}.` : words[0];
  let second = "";

  if (words.length === 2) {
    const w2 = words[1];
    second = w2.length > 9 ? `${w2[0].toUpperCase()}.` : w2;
  } else {
    // 3+ words: abbreviate remaining words cleanly into initials or short token
    const initials = words
      .slice(1, 3)
      .map((w) => `${w[0].toUpperCase()}.`)
      .join(" ");
    second = initials;
  }

  return {
    lines: [first, second],
    isTwoLine: true,
  };
}

/**
 * Returns the user's persistent ARC sync code (ARC-USERNAME-UNIQUE) or derives a deterministic ARC code.
 */
export function buildCompactCodeLabel(fullCode: string, fallbackSyncCode?: string): string {
  if (fallbackSyncCode && /^ARC-[A-Z0-9]{2,12}(-[A-Z0-9]{2,12})?$/i.test(fallbackSyncCode.trim())) {
    return fallbackSyncCode.trim().toUpperCase();
  }
  let hash = 2166136261;
  for (let i = 0; i < fullCode.length; i++) {
    hash ^= fullCode.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(36).toUpperCase().padStart(6, "0").slice(0, 6);
  return `ARC-USER-${hex.slice(0, 5)}`;
}

/**
 * Generates a deterministic 15x15 geometric 2D sync matrix (QR-inspired finder corners + payload bits)
 * styled for obsidian & antique gold Key Card backs.
 */
export function generateSyncMatrix(payload: string, size = 15): boolean[][] {
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const placeFinder = (row0: number, col0: number) => {
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        const isBorder = r === 0 || r === 4 || c === 0 || c === 4;
        const isCenter = r === 2 && c === 2;
        if (row0 + r < size && col0 + c < size) {
          grid[row0 + r][col0 + c] = isBorder || isCenter;
        }
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 5);
  placeFinder(size - 5, 0);

  let seed = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) {
    seed ^= payload.charCodeAt(i);
    seed = Math.imul(seed, 0x01000193);
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inTopLeft = r < 6 && c < 6;
      const inTopRight = r < 6 && c >= size - 6;
      const inBottomLeft = r >= size - 6 && c < 6;
      if (inTopLeft || inTopRight || inBottomLeft) continue;

      seed ^= ((r + 3) * 31) ^ ((c + 7) * 17);
      seed = Math.imul(seed, 0x45d9f3b);
      grid[r][c] = ((seed >>> 16) & 1) === 1;
    }
  }

  return grid;
}

/**
 * Generates deterministic 1D barcode bar widths for classic collector-card strip rendering.
 */
export function generateBarcodeStripes(payload: string, count = 42): Array<{ width: number; filled: boolean }> {
  const stripes: Array<{ width: number; filled: boolean }> = [];
  let state = 1337;
  for (let i = 0; i < payload.length; i++) {
    state = (Math.imul(state, 33) ^ payload.charCodeAt(i)) >>> 0;
  }

  for (let i = 0; i < count; i++) {
    if (i < 3 || i >= count - 3) {
      stripes.push({ width: i % 2 === 0 ? 2 : 1.5, filled: i % 2 === 0 });
      continue;
    }
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const isFilled = i % 2 === 0;
    const width = ((state >>> (i % 16)) % 3) + 1;
    stripes.push({ width, filled: isFilled });
  }
  return stripes;
}
