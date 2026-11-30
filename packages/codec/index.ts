/**
 * Standalone zero-dependency codec for Minecraft Bedrock Banner (`?b=`) and
 * Armor Trim (`?t=`) compact numeric JSON / Base64URL parameters.
 *
 * Completely decoupled from item textures and `resolve-map.json` — works in
 * browsers, Node.js, edge runtimes, and bots with zero network requests.
 *
 * All ID arrays below are APPEND-ONLY: existing indices never change across
 * Minecraft updates; new Mojang additions are only appended to the end.
 */

export const BANNER_COLORS = [
  "black",       // 0
  "red",         // 1
  "green",       // 2
  "brown",       // 3
  "blue",        // 4
  "purple",      // 5
  "cyan",        // 6
  "light_gray",  // 7
  "gray",        // 8
  "pink",        // 9
  "lime",        // 10
  "yellow",      // 11
  "light_blue",  // 12
  "magenta",     // 13
  "orange",      // 14
  "white",       // 15
] as const;

export const BANNER_COLOR_HEX: Record<string, string> = {
  black: "#1D1D21",
  red: "#B02E26",
  green: "#5E7C16",
  brown: "#835432",
  blue: "#3C44AA",
  purple: "#8932B8",
  cyan: "#169C9C",
  light_gray: "#9D9D97",
  gray: "#474F52",
  pink: "#F38BAA",
  lime: "#80C71F",
  yellow: "#FED83D",
  light_blue: "#3AB3DA",
  magenta: "#C74EBD",
  orange: "#F9801D",
  white: "#F9FFFE",
};

export const BANNER_PATTERNS = [
  "border",                  // 0
  "bricks",                  // 1
  "circle",                  // 2
  "creeper",                 // 3
  "cross",                   // 4
  "curly_border",            // 5
  "diagonal_left",           // 6
  "diagonal_right",          // 7
  "diagonal_up_left",        // 8
  "diagonal_up_right",       // 9
  "flow",                    // 10
  "flower",                  // 11
  "globe",                   // 12
  "gradient",                // 13
  "gradient_up",             // 14
  "guster",                  // 15
  "half_horizontal",         // 16
  "half_horizontal_bottom",  // 17
  "half_vertical",           // 18
  "half_vertical_right",     // 19
  "mojang",                  // 20
  "piglin",                  // 21
  "rhombus",                 // 22
  "skull",                   // 23
  "small_stripes",           // 24
  "square_bottom_left",      // 25
  "square_bottom_right",     // 26
  "square_top_left",         // 27
  "square_top_right",        // 28
  "straight_cross",          // 29
  "stripe_bottom",           // 30
  "stripe_center",           // 31
  "stripe_downleft",         // 32
  "stripe_downright",        // 33
  "stripe_left",             // 34
  "stripe_middle",           // 35
  "stripe_right",            // 36
  "stripe_top",              // 37
  "triangle_bottom",         // 38
  "triangle_top",            // 39
  "triangles_bottom",        // 40
  "triangles_top",           // 41
] as const;

export const BANNER_SHORT_CODES: Record<string, string> = {
  bs: "stripe_bottom",
  ts: "stripe_top",
  ls: "stripe_left",
  rs: "stripe_right",
  cs: "stripe_center",
  ms: "stripe_middle",
  drs: "stripe_downright",
  dls: "stripe_downleft",
  ss: "small_stripes",
  cr: "cross",
  sc: "straight_cross",
  ld: "diagonal_left",
  rud: "diagonal_right",
  lud: "diagonal_up_left",
  rd: "diagonal_up_right",
  vh: "half_vertical",
  vhr: "half_vertical_right",
  hh: "half_horizontal",
  hhb: "half_horizontal_bottom",
  bl: "square_bottom_left",
  br: "square_bottom_right",
  tl: "square_top_left",
  tr: "square_top_right",
  bt: "triangle_bottom",
  tt: "triangle_top",
  bts: "triangles_bottom",
  tts: "triangles_top",
  mc: "circle",
  mr: "rhombus",
  bo: "border",
  cbo: "curly_border",
  bri: "bricks",
  gra: "gradient",
  gru: "gradient_up",
  cre: "creeper",
  sku: "skull",
  flo: "flower",
  moj: "mojang",
  glb: "globe",
  pig: "piglin",
  flw: "flow",
  gus: "guster",
};

export type TrimSlot = "helmet" | "chestplate" | "leggings" | "boots";
export const TRIM_SLOTS: TrimSlot[] = ["helmet", "chestplate", "leggings", "boots"];

export const DEFAULT_LEATHER_DYE = "#A06540";

export const TRIM_ARMORS = [
  "none",                   // 0
  "leather",                // 1
  "chainmail",              // 2
  "iron",                   // 3
  "gold",                   // 4
  "diamond",                // 5
  "netherite",              // 6
  "copper",                 // 7
  "turtle",                 // 8
  "elytra",                 // 9
  "carved_pumpkin",         // 10
  "skeleton_skull",         // 11
  "wither_skeleton_skull",  // 12
  "zombie_head",            // 13
  "creeper_head",           // 14
  "player_head",            // 15
  "piglin_head",            // 16
  "dragon_head",            // 17
] as const;

export const NON_TRIMMABLE_WEARABLES = new Set<string>([
  "elytra",
  "carved_pumpkin",
  "skeleton_skull",
  "wither_skeleton_skull",
  "zombie_head",
  "creeper_head",
  "player_head",
  "piglin_head",
  "dragon_head",
]);

export const TRIM_PATTERNS = [
  "none",       // 0
  "bolt",       // 1
  "coast",      // 2
  "dune",       // 3
  "eye",        // 4
  "flow",       // 5
  "host",       // 6
  "raiser",     // 7
  "rib",        // 8
  "sentry",     // 9
  "shaper",     // 10
  "silence",    // 11
  "snout",      // 12
  "spire",      // 13
  "tide",       // 14
  "vex",        // 15
  "ward",       // 16
  "wayfinder",  // 17
  "wild",       // 18
] as const;

export const TRIM_ORES = [
  "quartz",     // 0
  "iron",       // 1
  "netherite",  // 2
  "redstone",   // 3
  "copper",     // 4
  "gold",       // 5
  "emerald",    // 6
  "diamond",    // 7
  "lapis",      // 8
  "amethyst",   // 9
  "resin",      // 10
] as const;

export const TRIM_OFFHANDS = [
  "none",          // 0
  "shield",        // 1
  "totem",         // 2
  "banner_shield", // 3
] as const;

export const TRIM_POSES = [
  "default",    // 0
  "no_pose",    // 1
  "solemn",     // 2
  "athena",     // 3
  "brandish",   // 4
  "honor",      // 5
  "entertain",  // 6
  "salute",     // 7
  "riposte",    // 8
  "zombie",     // 9
  "cancan_a",   // 10
  "cancan_b",   // 11
  "hero",       // 12
] as const;

export type BodyMode = "stand" | "steve" | "alex";

export interface BannerLayer {
  pattern: string;
  color: string;
}

export interface BannerState {
  baseColor: string;
  layers: BannerLayer[];
  fabric: boolean;
  enchanted: boolean;
}

export type CompactBannerTuple = [number | string, number];
export type CompactBannerPayload =
  | Array<number | CompactBannerTuple>
  | {
      b: number;
      l: CompactBannerTuple[];
      f?: number;
      e?: number;
    };

export interface ArmorPieceState {
  armor: string;
  pattern: string;
  ore: string;
  dye: string;
}

export interface TrimsState {
  bodyMode: BodyMode;
  pose: string;
  enchanted: boolean;
  offhand: string;
  offhandBanner: BannerState | null;
  pieces: Record<TrimSlot, ArmorPieceState>;
}

export type CompactTrimPiece = 0 | [number] | [number, number, number] | [number, number, number, string];
export type CompactTrimsPayload =
  | CompactTrimPiece[]
  | {
      p: CompactTrimPiece[];
      m?: number;
      e?: number;
      o?: number;
      ob?: CompactBannerPayload;
      a?: number;
    };

// ---------------------------------------------------------------------------
// Base64URL JSON helpers (works in browsers & Node.js without Buffer)
// ---------------------------------------------------------------------------

export function encodeBase64Url(obj: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeBase64Url<T = unknown>(str: string): T {
  const norm = String(str || "").trim().replace(/-/g, "+").replace(/_/g, "/");
  const pad = norm.length % 4 === 0 ? "" : "=".repeat(4 - (norm.length % 4));
  const bin = atob(norm + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}

// ---------------------------------------------------------------------------
// Banner codec (`?b=<base64>`)
// ---------------------------------------------------------------------------

export function resolveBannerColor(value: unknown, fallback = "white"): string {
  if (typeof value === "number" || /^\d+$/.test(String(value))) {
    return BANNER_COLORS[Number(value)] || fallback;
  }
  const s = String(value || "").trim().toLowerCase().replace(/^silver$/, "light_gray");
  return BANNER_COLOR_HEX[s] ? s : fallback;
}

export function resolveBannerPattern(value: unknown): string | null {
  if (typeof value === "number" || /^\d+$/.test(String(value))) {
    return BANNER_PATTERNS[Number(value)] || null;
  }
  const s = String(value || "").trim().toLowerCase();
  const canonical = BANNER_SHORT_CODES[s] || s;
  return (BANNER_PATTERNS as readonly string[]).includes(canonical) ? canonical : null;
}

/**
 * Builds the compact numeric JSON payload for a banner:
 * - Default (`fabric=true, enchanted=false`): `[baseColorIdx, [patternIdx, colorIdx], ...]`
 * - With flags: `{ b: baseColorIdx, l: [[patternIdx, colorIdx], ...], f?: 0, e?: 1 }`
 */
export function buildBannerPayload(banner?: Partial<BannerState> | null): CompactBannerPayload {
  const colorIdx = (name: unknown): number => {
    const i = (BANNER_COLORS as readonly string[]).indexOf(resolveBannerColor(name, "white"));
    return i >= 0 ? i : 15;
  };
  const patIdx = (name: string): number | string => {
    const canonical = resolveBannerPattern(name);
    const i = canonical ? (BANNER_PATTERNS as readonly string[]).indexOf(canonical) : -1;
    return i >= 0 ? i : name;
  };
  const baseIdx = colorIdx(banner?.baseColor ?? "white");
  const layers: CompactBannerTuple[] = (banner?.layers || []).map((ly) => [
    patIdx(ly.pattern),
    colorIdx(ly.color),
  ]);
  const fabric = banner?.fabric !== false;
  const enchanted = Boolean(banner?.enchanted);
  if (fabric && !enchanted) {
    return [baseIdx, ...layers];
  }
  const payload: { b: number; l: CompactBannerTuple[]; f?: number; e?: number } = {
    b: baseIdx,
    l: layers,
  };
  if (!fabric) payload.f = 0;
  if (enchanted) payload.e = 1;
  return payload;
}

export function encodeBanner(banner?: Partial<BannerState> | null): string {
  return encodeBase64Url(buildBannerPayload(banner));
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return val && typeof val === "object" && !Array.isArray(val) ? (val as Record<string, unknown>) : null;
}

/**
 * Decodes a Base64URL string (or already-parsed JSON object/array) into normalized banner state:
 * `{ baseColor, layers: [{ pattern, color }], fabric, enchanted }`
 */
export function decodeBanner(input: unknown): BannerState {
  const parsed: unknown = typeof input === "string" ? decodeBase64Url(input) : input;
  const result: BannerState = {
    baseColor: "white",
    layers: [],
    fabric: true,
    enchanted: false,
  };
  let rawLayers: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    if (parsed.length > 0 && !Array.isArray(parsed[0]) && typeof parsed[0] !== "object") {
      result.baseColor = resolveBannerColor(parsed[0], "white");
      rawLayers = parsed.slice(1);
    } else {
      rawLayers = parsed;
    }
  } else {
    const obj = asRecord(parsed);
    if (obj) {
      const baseVal = obj.b ?? obj.base ?? obj.Base;
      if (baseVal !== undefined) result.baseColor = resolveBannerColor(baseVal, "white");
      if (obj.f !== undefined || obj.fabric !== undefined) {
        result.fabric = Boolean(obj.f ?? obj.fabric);
      }
      if (obj.e !== undefined || obj.enchanted !== undefined) {
        result.enchanted = Boolean(obj.e ?? obj.enchanted);
      }
      rawLayers =
        (Array.isArray(obj.l) && obj.l) ||
        (Array.isArray(obj.layers) && obj.layers) ||
        (Array.isArray(obj.patterns) && obj.patterns) ||
        (Array.isArray(obj.Patterns) && obj.Patterns) ||
        null;
    }
  }
  if (rawLayers) {
    for (const item of rawLayers) {
      const itemObj = asRecord(item);
      const pRaw = Array.isArray(item) ? item[0] : itemObj?.pattern ?? itemObj?.Pattern ?? itemObj?.p;
      const cRaw = Array.isArray(item) ? item[1] : itemObj?.color ?? itemObj?.Color ?? itemObj?.c;
      const pat = resolveBannerPattern(pRaw);
      if (pat) result.layers.push({ pattern: pat, color: resolveBannerColor(cRaw, "white") });
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// Armor Trim codec (`?t=<base64>`)
// ---------------------------------------------------------------------------

function resolveFromTable(table: readonly string[], value: unknown, fallback: string): string {
  if (typeof value === "number" || /^\d+$/.test(String(value))) {
    return table[Number(value)] || fallback;
  }
  const s = String(value || "").trim().toLowerCase();
  return table.includes(s) ? s : fallback;
}

function normalizeDyeHex(raw: unknown): string {
  const clean = String(raw || "").trim().replace(/^#/, "");
  return /^[0-9a-fA-F]{6}$/.test(clean) ? "#" + clean.toUpperCase() : DEFAULT_LEATHER_DYE;
}

/**
 * Builds the compact numeric JSON payload for a 4-slot armor trim loadout:
 * - Each slot (helmet, chestplate, leggings, boots):
 *   - `0` when unequipped (`armor === "none"`)
 *   - `[armorIdx]` when untrimmed and default color
 *   - `[armorIdx, patternIdx, oreIdx]` when trimmed
 *   - `[1, patternIdx, oreIdx, "RRGGBB"]` when custom-dyed leather
 * - Default (`bodyMode="stand", enchanted=false`): `[slot0, slot1, slot2, slot3]`
 * - With flags: `{ p: [...], m?: 1, e?: 1 }` (`m=1` -> `"steve"`)
 */
export function buildTrimsPayload(config?: {
  pieces?: Partial<Record<TrimSlot, Partial<ArmorPieceState>>>;
  bodyMode?: string;
  enchanted?: boolean;
  offhand?: string;
  pose?: string;
  offhandBanner?: Partial<BannerState> | null;
} | null): CompactTrimsPayload {
  const idxOf = (arr: readonly string[], val: string, fallback: number): number => {
    const i = arr.indexOf(val);
    return i >= 0 ? i : fallback;
  };
  const pieces = config?.pieces || {};
  const piecesArr: CompactTrimPiece[] = TRIM_SLOTS.map((slot) => {
    const pc = pieces[slot] || {};
    const armorName = pc.armor || "none";
    const aIdx = idxOf(TRIM_ARMORS, armorName, 0);
    if (aIdx === 0) return 0;
    if (NON_TRIMMABLE_WEARABLES.has(armorName)) return [aIdx];
    const pIdx = idxOf(TRIM_PATTERNS, pc.pattern || "none", 0);
    const oIdx = idxOf(TRIM_ORES, pc.ore || "gold", 5);
    const dye = normalizeDyeHex(pc.dye);
    if (armorName === "leather" && dye !== DEFAULT_LEATHER_DYE) {
      return [aIdx, pIdx, oIdx, dye.slice(1)];
    }
    if (pIdx === 0) return [aIdx];
    return [aIdx, pIdx, oIdx];
  });
  const bodyMode: BodyMode =
    config?.bodyMode === "steve" ? "steve" : config?.bodyMode === "alex" ? "alex" : "stand";
  const enchanted = Boolean(config?.enchanted);
  const offhand = resolveFromTable(TRIM_OFFHANDS, config?.offhand || "none", "none");
  const offhandIdx = (TRIM_OFFHANDS as readonly string[]).indexOf(offhand);
  const pose = resolveFromTable(TRIM_POSES, config?.pose || "default", "default");
  const poseIdx = (TRIM_POSES as readonly string[]).indexOf(pose);
  const hasOffhandBanner = offhand === "banner_shield" && config?.offhandBanner;
  if (bodyMode === "stand" && !enchanted && offhandIdx === 0 && poseIdx === 0) {
    return piecesArr;
  }
  const payload: {
    p: CompactTrimPiece[];
    m?: number;
    e?: number;
    o?: number;
    ob?: CompactBannerPayload;
    a?: number;
  } = { p: piecesArr };
  if (bodyMode === "steve") payload.m = 1;
  else if (bodyMode === "alex") payload.m = 2;
  if (enchanted) payload.e = 1;
  if (offhandIdx > 0) payload.o = offhandIdx;
  if (hasOffhandBanner) payload.ob = buildBannerPayload(config.offhandBanner);
  if (poseIdx > 0) payload.a = poseIdx;
  return payload;
}

export function encodeTrims(config?: Parameters<typeof buildTrimsPayload>[0]): string {
  return encodeBase64Url(buildTrimsPayload(config));
}

/**
 * Decodes a Base64URL string (or parsed JSON) into normalized armor trim state.
 */
export function decodeTrims(input: unknown): TrimsState {
  const parsed: unknown = typeof input === "string" ? decodeBase64Url(input) : input;
  const result: TrimsState = {
    bodyMode: "stand",
    pose: "default",
    enchanted: false,
    offhand: "none",
    offhandBanner: null,
    pieces: {
      helmet: { armor: "none", pattern: "none", ore: "gold", dye: DEFAULT_LEATHER_DYE },
      chestplate: { armor: "none", pattern: "none", ore: "gold", dye: DEFAULT_LEATHER_DYE },
      leggings: { armor: "none", pattern: "none", ore: "gold", dye: DEFAULT_LEATHER_DYE },
      boots: { armor: "none", pattern: "none", ore: "gold", dye: DEFAULT_LEATHER_DYE },
    },
  };

  const obj = asRecord(parsed);
  const rawPieces: unknown[] | null = Array.isArray(parsed)
    ? parsed
    : Array.isArray(obj?.p)
      ? obj.p
      : null;

  if (obj) {
    if (obj.m === 1 || obj.body === "steve") result.bodyMode = "steve";
    else if (obj.m === 2 || obj.body === "alex") result.bodyMode = "alex";
    else if (obj.m === 0 || obj.body === "stand") result.bodyMode = "stand";
    if (obj.a !== undefined || obj.pose !== undefined) {
      result.pose = resolveFromTable(TRIM_POSES, obj.a ?? obj.pose, "default");
    }
    if (obj.e !== undefined || obj.enchanted !== undefined) {
      result.enchanted = Boolean(obj.e ?? obj.enchanted);
    }
    if (obj.o !== undefined || obj.offhand !== undefined) {
      result.offhand = resolveFromTable(TRIM_OFFHANDS, obj.o ?? obj.offhand, "none");
    }
    if (obj.ob !== undefined || obj.offhandBanner !== undefined) {
      try {
        result.offhandBanner = decodeBanner(obj.ob ?? obj.offhandBanner);
      } catch {
        result.offhandBanner = null;
      }
    }
  }

  if (rawPieces) {
    TRIM_SLOTS.forEach((slot, idx) => {
      const entry = rawPieces[idx];
      if (entry === 0 || entry === "none" || entry === null || entry === undefined) {
        result.pieces[slot] = { armor: "none", pattern: "none", ore: "gold", dye: DEFAULT_LEATHER_DYE };
      } else if (Array.isArray(entry)) {
        const armor = resolveFromTable(TRIM_ARMORS, entry[0], "none");
        const untrimmable = NON_TRIMMABLE_WEARABLES.has(armor);
        result.pieces[slot] = {
          armor,
          pattern: !untrimmable && entry.length >= 2 ? resolveFromTable(TRIM_PATTERNS, entry[1], "none") : "none",
          ore: entry.length >= 3 ? resolveFromTable(TRIM_ORES, entry[2], "gold") : "gold",
          dye: normalizeDyeHex(entry[3]),
        };
      }
    });
  } else {
    const piecesObj = asRecord(obj?.pieces);
    if (piecesObj) {
      for (const slot of TRIM_SLOTS) {
        const pc = asRecord(piecesObj[slot]);
        if (pc) {
          const armor = resolveFromTable(TRIM_ARMORS, pc.armor, "none");
          const untrimmable = NON_TRIMMABLE_WEARABLES.has(armor);
          result.pieces[slot] = {
            armor,
            pattern: untrimmable ? "none" : resolveFromTable(TRIM_PATTERNS, pc.pattern, "none"),
            ore: resolveFromTable(TRIM_ORES, pc.ore, "gold"),
            dye: normalizeDyeHex(pc.dye),
          };
        }
      }
    }
  }
  return result;
}
