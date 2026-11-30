/**
 * Zero-dependency ES Module icon resolver for Shulker-Studio/bedrock-data.
 */

import type { ResolveMapDocument } from "../schema/index.ts";
import {
  ITEM_DURABILITY,
  type CalcDurabilityOptions,
  type DurabilityInfo,
  calcDurability,
  durabilityColorHex,
  expectedEffectiveDurability,
  getMaxDurability,
  isArmorItem,
} from "./durability.ts";

export {
  ITEM_DURABILITY,
  calcDurability,
  durabilityColorHex,
  expectedEffectiveDurability,
  getMaxDurability,
  isArmorItem,
};

export type { CalcDurabilityOptions, DurabilityInfo };

export interface ResolveLookupIndex {
  map: ResolveMapDocument;
  icons: Set<string>;
  blocks: Set<string>;
  entities: Set<string>;
}

export interface ResolveIconOptions {
  type?: "item" | "block" | "entity" | string;
}

export interface ResolvedIcon {
  category: "root" | "block" | "entity";
  target: string;
  size: number;
  dir: string;
  relativePath: string;
}

export interface ResolvedIconWithUrl extends ResolvedIcon {
  url: string;
}

export interface BannerLayerInput {
  pattern: string | number;
  color: string | number;
}

export interface ResolvedBannerLayer {
  pattern: string;
  colorHex: string;
  maskUrl: string;
}

export interface CreateBedrockResolverOptions {
  baseUrl?: string;
  fetch?: typeof globalThis.fetch;
  map?: ResolveMapDocument;
}

export interface BedrockResolver {
  baseUrl: string;
  map: ResolveMapDocument;
  resolve(id: string, data?: number | string, size?: number, opts?: ResolveIconOptions): ResolvedIconWithUrl | null;
  iconUrl(id: string, data?: number | string, size?: number, opts?: ResolveIconOptions): string | null;
  texturePath(id: string, data?: number | string, face?: string): string | null;
  texturePaths(id: string, data?: number | string): Record<string, string> | null;
  textureUrl(id: string, data?: number | string, face?: string): string | null;
  glintUrl(): string;
  trimUrl(armorId: string, material: string): string | null;
  bannerBaseUrl(): string;
  bannerPatternUrl(pattern: string | number): string | null;
  bannerColorHex(color: string | number): string;
  bannerLayers(layers: BannerLayerInput[]): ResolvedBannerLayer[];
  uiUrl(name: string): string | null;
  effectUrl(effectId: string): string | null;
  maxDurability(id: string): number | null;
  durability(id: string, value?: number, opts?: CalcDurabilityOptions): DurabilityInfo | null;
}

const DEFAULT_SIZE = 128;

const TEXTURE_FACE_PRIORITY = [
  "default",
  "item",
  "front",
  "up",
  "up_down",
  "side",
  "back",
  "down",
  "north",
  "south",
  "east",
  "west",
  "pot",
  "block",
] as const;

const TEXTURE_FACE_ALIASES: Record<string, readonly string[]> = {
  top: ["up", "up_down"],
  up: ["up", "up_down"],
  bottom: ["down", "up_down"],
  down: ["down", "up_down"],
  front: ["front", "north"],
  north: ["north", "front", "side"],
  back: ["back", "south"],
  side: ["side", "east", "west", "south"],
};

function normalizeId(raw: unknown): string {
  return String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/^minecraft:/, "");
}

function parseIdAndData(rawId: unknown, data: number | string = 0): {
  cleanId: string;
  dv: string;
  candidates: string[];
} {
  let cleanId = normalizeId(rawId);
  let dataVal: number | string = data;

  if (cleanId.includes(":")) {
    const i = cleanId.lastIndexOf(":");
    const tail = cleanId.slice(i + 1);
    if (/^-?\d+$/.test(tail)) {
      if (dataVal === undefined || dataVal === null || dataVal === "" || dataVal === 0) {
        dataVal = tail;
      }
      cleanId = cleanId.slice(0, i);
    }
  }

  const dv = dataVal === undefined || dataVal === null || dataVal === "" ? "0" : String(dataVal).trim();
  const candidates = cleanId.startsWith("silver_")
    ? [cleanId, cleanId.replace(/^silver_/, "light_gray_")]
    : [cleanId];

  return { cleanId, dv, candidates };
}

function snapSize(requested: number, availableSizes?: number[]): number {
  const sizes =
    Array.isArray(availableSizes) && availableSizes.length > 0
      ? availableSizes.map(Number).filter((n) => Number.isFinite(n) && n > 0)
      : [256, 128, 64, 48];
  const num = Number(requested);
  if (!Number.isFinite(num) || num <= 0) {
    return sizes.includes(DEFAULT_SIZE) ? DEFAULT_SIZE : sizes[0];
  }
  let best = sizes[0];
  let bestDiff = Math.abs(num - best);
  for (const s of sizes) {
    const diff = Math.abs(num - s);
    if (diff < bestDiff || (diff === bestDiff && s > best)) {
      best = s;
      bestDiff = diff;
    }
  }
  return best;
}

export function buildLookupIndex(map: ResolveMapDocument): ResolveLookupIndex {
  return {
    map,
    icons: new Set(map.icons || []),
    blocks: new Set(map.blocks || []),
    entities: new Set(map.entities || []),
  };
}

function isLookupIndex(value: ResolveLookupIndex | ResolveMapDocument): value is ResolveLookupIndex {
  return (value as ResolveLookupIndex).icons instanceof Set;
}

/**
 * Resolves `(id, data, size)` against `resolve-map.json`.
 */
export function resolveIcon(
  indexOrMap: ResolveLookupIndex | ResolveMapDocument,
  rawId: string,
  data: number | string = 0,
  size = DEFAULT_SIZE,
  options: ResolveIconOptions = {}
): ResolvedIcon | null {
  const idx = isLookupIndex(indexOrMap) ? indexOrMap : buildLookupIndex(indexOrMap);
  const { map, icons, blocks, entities } = idx;

  const { cleanId, dv, candidates } = parseIdAndData(rawId, data);
  if (!cleanId) return null;

  const prefType = String(options.type || "item").trim().toLowerCase();
  const aliases = map.aliases || {};
  const aux = map.aux || {};

  const pick = (candidate?: string): { slot: "root" | "block" | "entity"; target: string } | null => {
    if (!candidate) return null;
    if (prefType === "entity") {
      return entities.has(candidate) ? { slot: "entity", target: candidate } : null;
    }
    if (prefType === "block") {
      if (blocks.has(candidate)) return { slot: "block", target: candidate };
      if (icons.has(candidate)) return { slot: "root", target: candidate };
      return null;
    }
    if (icons.has(candidate)) return { slot: "root", target: candidate };
    if (blocks.has(candidate)) return { slot: "block", target: candidate };
    if (entities.has(candidate)) return { slot: "entity", target: candidate };
    return null;
  };

  let hit: { slot: "root" | "block" | "entity"; target: string } | null = null;
  for (const cand of candidates) {
    const auxTarget = aux[cand]?.[dv] ?? aux[aliases[cand]]?.[dv];
    if (auxTarget) {
      hit = pick(auxTarget) ?? pick(aliases[auxTarget]);
      if (hit) break;
    }
  }
  if (!hit) {
    for (const cand of candidates) {
      hit = pick(cand);
      if (hit) break;
    }
  }
  if (!hit) {
    for (const cand of candidates) {
      if (aliases[cand]) {
        hit = pick(aliases[cand]);
        if (hit) break;
      }
    }
  }
  if (!hit) return null;

  const snapped = snapSize(size, map.sizes);
  const dir = map.imageDirs?.[String(snapped)] || `icons/${snapped}`;
  const encoded = encodeURIComponent(hit.target);
  const relativePath = hit.slot === "root" ? `${dir}/${encoded}.png` : `${dir}/${hit.slot}/${encoded}.png`;
  return {
    category: hit.slot,
    target: hit.target,
    size: snapped,
    dir,
    relativePath,
  };
}

/**
 * Resolves `(id, data)` to its official Bedrock resource-pack texture path map.
 */
export function resolveTexturePaths(
  indexOrMap: ResolveLookupIndex | ResolveMapDocument,
  rawId: string,
  data: number | string = 0
): Record<string, string> | null {
  const map = isLookupIndex(indexOrMap) ? indexOrMap.map : indexOrMap;
  const textures = map?.textures;
  if (!textures) return null;

  const { cleanId, dv, candidates } = parseIdAndData(rawId, data);
  if (!cleanId) return null;

  const aliases = map.aliases || {};
  const aux = map.aux || {};

  const pick = (candidate?: string): Record<string, string> | null => {
    if (!candidate) return null;
    const entry = textures[candidate];
    if (!entry) return null;
    if (typeof entry === "string") return { default: entry };
    if (typeof entry === "object") return { ...entry };
    return null;
  };

  for (const cand of candidates) {
    const auxTarget = aux[cand]?.[dv] ?? aux[aliases[cand]]?.[dv];
    if (auxTarget) {
      const hit = pick(auxTarget) ?? pick(aliases[auxTarget]);
      if (hit) return hit;
    }
  }
  for (const cand of candidates) {
    const hit = pick(cand);
    if (hit) return hit;
  }
  for (const cand of candidates) {
    if (aliases[cand]) {
      const hit = pick(aliases[cand]);
      if (hit) return hit;
    }
  }
  return null;
}

/**
 * Resolves `(id, data, face?)` to a single official Bedrock resource-pack texture path string.
 */
export function resolveTexturePath(
  indexOrMap: ResolveLookupIndex | ResolveMapDocument,
  rawId: string,
  data: number | string = 0,
  face?: string
): string | null {
  const paths = resolveTexturePaths(indexOrMap, rawId, data);
  if (!paths) return null;

  if (face !== undefined && face !== null && String(face).trim() !== "") {
    const cleanFace = String(face).trim().toLowerCase();
    if (paths[cleanFace]) return paths[cleanFace];
    const fallbacks = TEXTURE_FACE_ALIASES[cleanFace];
    if (fallbacks) {
      for (const key of fallbacks) {
        if (paths[key]) return paths[key];
      }
    }
    if (paths.default) return paths.default;
    return null;
  }

  for (const key of TEXTURE_FACE_PRIORITY) {
    if (paths[key]) return paths[key];
  }
  const firstKey = Object.keys(paths)[0];
  return firstKey ? paths[firstKey] : null;
}

/**
 * Loads `resolve-map.json` once from the same CDN base as `resolver.js` (or a custom `baseUrl`)
 * and returns a fast synchronous icon URL resolver.
 */
export async function createBedrockResolver(options: CreateBedrockResolverOptions = {}): Promise<BedrockResolver> {
  const inferredBase = new URL(".", import.meta.url).href.replace(/\/+$/, "").replace(/\/sdk$/, "");
  const baseUrl = String(options.baseUrl || inferredBase).replace(/\/+$/, "");
  const fetchImpl = options.fetch || globalThis.fetch;

  let map = options.map;
  if (!map) {
    const res = await fetchImpl(`${baseUrl}/data/resolve-map.json`);
    if (!res.ok) {
      throw new Error(`Failed to load data/resolve-map.json (${res.status}) from ${baseUrl}`);
    }
    map = (await res.json()) as ResolveMapDocument;
  }

  const index = buildLookupIndex(map);
  const overlays = map.overlays || null;
  const trimPaletteSet = new Set(overlays?.trims?.palettes || []);
  const bannerPatternSet = new Set(overlays?.banner?.patterns || []);
  const bannerShortCodes = overlays?.banner?.shortCodes || {};
  const bannerColors = overlays?.banner?.colors || {};
  const bannerColorOrder = overlays?.banner?.colorOrder || [];
  const uiAssetSet = new Set(overlays?.ui?.assets || []);
  const effectSet = new Set(overlays?.ui?.effects || []);
  const effectAliases = overlays?.ui?.effectAliases || {};

  const resolver: BedrockResolver = {
    baseUrl,
    map,
    resolve(id, data = 0, size = DEFAULT_SIZE, opts = {}) {
      const r = resolveIcon(index, id, data, size, opts);
      return r ? { ...r, url: `${baseUrl}/${r.relativePath}` } : null;
    },
    iconUrl(id, data = 0, size = DEFAULT_SIZE, opts = {}) {
      const r = resolveIcon(index, id, data, size, opts);
      return r ? `${baseUrl}/${r.relativePath}` : null;
    },
    texturePath(id, data = 0, face = undefined) {
      return resolveTexturePath(index, id, data, face);
    },
    texturePaths(id, data = 0) {
      return resolveTexturePaths(index, id, data);
    },
    textureUrl(id, data = 0, face = undefined) {
      const p = resolveTexturePath(index, id, data, face);
      if (!p) return null;
      const encoded = p
        .replace(/^\/+/, "")
        .replace(/\.(png|tga)$/i, "")
        .split("/")
        .map(encodeURIComponent)
        .join("/");
      return `${baseUrl}/${encoded}.png`;
    },
    glintUrl() {
      return overlays?.glint ? `${baseUrl}/${overlays.glint}` : `${baseUrl}/overlays/glint.png`;
    },
    trimUrl(armorId, material) {
      const cleanArmor = normalizeId(armorId);
      const slotMatch = cleanArmor.match(/(helmet|chestplate|leggings|boots)$/);
      const slot = slotMatch ? slotMatch[1] : cleanArmor;
      if (!["helmet", "chestplate", "leggings", "boots"].includes(slot)) return null;

      const mat = normalizeId(material)
        .replace(/_(ingot|crystal|shard|dust|brick)$/, "")
        .replace(/^golden$/, "gold");
      if (!mat) return null;

      const armorMatMatch = cleanArmor.match(/^(leather|chainmail|iron|golden|gold|diamond|netherite|copper)_/);
      const armorMat = armorMatMatch ? armorMatMatch[1].replace(/^golden$/, "gold") : "";
      const darker = `${mat}_darker`;
      const chosenPalette =
        armorMat && armorMat === mat && (trimPaletteSet.size === 0 || trimPaletteSet.has(darker))
          ? darker
          : mat;

      if (trimPaletteSet.size > 0 && !trimPaletteSet.has(chosenPalette)) return null;
      const dir = overlays?.trims?.dir || "overlays/trims";
      return `${baseUrl}/${dir}/${slot}_${chosenPalette}.png`;
    },
    bannerBaseUrl() {
      return overlays?.banner?.base ? `${baseUrl}/${overlays.banner.base}` : `${baseUrl}/overlays/banner/base.png`;
    },
    bannerPatternUrl(pattern) {
      const raw = normalizeId(pattern);
      const canonical = bannerShortCodes[raw] || raw;
      if (canonical === "base") return resolver.bannerBaseUrl();
      if (bannerPatternSet.size > 0 && !bannerPatternSet.has(canonical)) return null;
      const dir = overlays?.banner?.dir || "overlays/banner";
      return `${baseUrl}/${dir}/${encodeURIComponent(canonical)}.png`;
    },
    bannerColorHex(color) {
      if (typeof color === "number" || /^\d+$/.test(String(color))) {
        const name = bannerColorOrder[Number(color)];
        return (name && bannerColors[name]) || "#F9FFFE";
      }
      const clean = normalizeId(color).replace(/^silver$/, "light_gray");
      if (clean.startsWith("#")) return clean;
      return bannerColors[clean] || "#F9FFFE";
    },
    bannerLayers(layers) {
      if (!Array.isArray(layers)) return [];
      const out: ResolvedBannerLayer[] = [];
      for (const layer of layers) {
        if (!layer) continue;
        const maskUrl = resolver.bannerPatternUrl(layer.pattern);
        if (!maskUrl) continue;
        const rawPat = normalizeId(layer.pattern);
        out.push({
          pattern: bannerShortCodes[rawPat] || rawPat,
          colorHex: resolver.bannerColorHex(layer.color),
          maskUrl,
        });
      }
      return out;
    },
    uiUrl(name) {
      const clean = normalizeId(name).replace(/\.png$/i, "");
      if (!clean) return null;
      if (uiAssetSet.size > 0 && !uiAssetSet.has(clean)) return null;
      const dir = overlays?.ui?.dir || "overlays/ui";
      return `${baseUrl}/${dir}/${encodeURIComponent(clean)}.png`;
    },
    effectUrl(effectId) {
      const raw = normalizeId(effectId).replace(/_effect$/, "");
      if (!raw) return null;
      const canonical = effectAliases[raw] || raw;
      if (effectSet.size > 0 && !effectSet.has(canonical)) return null;
      const dir = overlays?.ui?.effectsDir || "overlays/ui/effects";
      return `${baseUrl}/${dir}/${encodeURIComponent(canonical)}.png`;
    },
    maxDurability(id) {
      return getMaxDurability(id);
    },
    durability(id, value = 0, opts = {}) {
      return calcDurability(id, value, opts);
    },
  };
  return resolver;
}
