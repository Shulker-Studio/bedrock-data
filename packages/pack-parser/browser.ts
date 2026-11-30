import type {
  Entity3DModel,
  FaceDir,
  ResolveMapDocument,
  TextureSource,
} from "../schema/index.ts";
import { parseJsonWithComments } from "./jsonc.ts";
import { compositeDyeableItemTga, compositeOverlayTga, decodeTga } from "./image/tga.ts";
import {
  type ParsedBedrockGeo,
  convertGeoBonesToEntitySpec,
  parseBedrockGeoJson,
  readImageDimensionsFromBytes,
  resolveGeoInheritance,
} from "./bedrock/geoCore.ts";
import {
  LayeredPackFileSystem,
  MemoryPackFileSystem,
  type PackFileSystem,
  normalizeVfsPath,
} from "./vfs.ts";

export * from "./vfs.ts";
export * from "./jsonc.ts";
export * from "./image/tga.ts";
export * from "./bedrock/geoCore.ts";

export interface ParsedPackManifest {
  name: string;
  description: string;
  uuid: string;
  version: string;
  moduleTypes: string[];
  hasPackIcon: boolean;
}

export interface MemoryPackBuildResult {
  vfs: MemoryPackFileSystem;
  manifest: ParsedPackManifest | null;
  rootPrefix: string;
  fileCount: number;
  packIconSource?: TextureSource;
}

export interface PackLayerInput {
  id: string;
  name: string;
  vfs: PackFileSystem;
  manifest?: ParsedPackManifest | null;
}

export interface VanillaPackContext {
  resolveMap?: ResolveMapDocument | null;
  names?: Record<string, string>;
  resolveVanillaTextureUrl?: (relPath: string) => string;
}

export type PackEntryKind = "block" | "item" | "entity" | "texture";
export type PackEntryStatus = "override" | "custom" | "state";

export interface PackVariantOption {
  key: string;
  id: string;
  label: string;
  isBaby?: boolean;
  texturePath: string;
  spriteSource: TextureSource;
  blockFaces?: Partial<Record<FaceDir | "up_down" | "side", TextureSource>>;
  stateTargetTexPath?: string;
  vanillaModelId?: string;
}

export interface PackPreviewEntry {
  key: string;
  id: string;
  displayName: string;
  kind: PackEntryKind;
  status: PackEntryStatus;
  sourcePackName: string;
  texturePaths: string[];
  spriteSource?: TextureSource;
  blockFaces?: Partial<Record<FaceDir | "up_down" | "side", TextureSource>>;
  entityModel?: Entity3DModel;
  overrideTextureAsset?: TextureSource;
  overrideTexturePath?: string;
  geoId?: string;
  parentVanillaId?: string;
  parentDisplayName?: string;
  textureGroup?: "blocks" | "items" | "entity";
  stateTargetTexPath?: string;
  variants?: PackVariantOption[];
}

export interface PackAnalysisResult {
  entries: PackPreviewEntry[];
  layeredVfs: LayeredPackFileSystem;
  counts: {
    total: number;
    override: number;
    custom: number;
    state: number;
    block: number;
    item: number;
    entity: number;
    texture: number;
    variantCount: number;
  };
}

const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/**
 * Pure cross-platform Uint8Array -> Base64 encoder (safe for large buffers, zero Node `Buffer` usage).
 */
export function bytesToBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  const len = bytes.length;
  for (let i = 0; i < len; i += 3) {
    const b0 = bytes[i];
    const has1 = i + 1 < len;
    const has2 = i + 2 < len;
    const b1 = has1 ? bytes[i + 1] : 0;
    const b2 = has2 ? bytes[i + 2] : 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;
    parts.push(
      BASE64_ALPHABET[(triplet >> 18) & 63],
      BASE64_ALPHABET[(triplet >> 12) & 63],
      has1 ? BASE64_ALPHABET[(triplet >> 6) & 63] : "=",
      has2 ? BASE64_ALPHABET[triplet & 63] : "="
    );
  }
  return parts.join("");
}

/**
 * Converts a raw PNG or TGA file buffer into a renderer-ready `TextureSource`.
 */
export function binaryToTextureSource(
  bytes: Uint8Array,
  format: "png" | "tga",
  options: { overlayColor?: string; relPath?: string } = {}
): TextureSource {
  if (format === "png") {
    return {
      kind: "png-data-url",
      dataUrl: `data:image/png;base64,${bytesToBase64(bytes)}`,
    };
  }
  let decoded = decodeTga(bytes);
  const normRel = options.relPath ? normalizeTexKey(options.relPath).toLowerCase() : "";
  const baseLower = normRel.split("/").pop() || "";
  const effectiveOverlay =
    options.overlayColor ??
    (normRel.includes("entity/sheep/sheep")
      ? "#f2f2f2"
      : normRel.endsWith("blocks/grass_side")
        ? "#79c05a"
        : undefined);

  if (effectiveOverlay) {
    decoded = compositeOverlayTga(decoded, effectiveOverlay);
  } else if (normRel.includes("textures/items/")) {
    const itemTint = baseLower.startsWith("leather_")
      ? "#a06540"
      : baseLower === "fireworks_charge"
        ? "#8a8a8a"
        : baseLower === "wolf_armor_dyed"
          ? "#d7a098"
          : undefined;
    if (itemTint) {
      decoded = compositeDyeableItemTga(decoded, itemTint);
    }
  } else if (normRel.includes("textures/entity/")) {
    // Promote Bedrock emissive low-alpha pixels (e.g. enderman/spider eyes, blaze) to opaque
    const isBlaze = baseLower === "blaze";
    const out = new Uint8Array(decoded.rgba);
    for (let i = 0; i < out.length; i += 4) {
      const a = out[i + 3];
      if (a > 0 && a < 255) {
        out[i + 3] = 255;
      } else if (isBlaze && a === 0 && (out[i] || out[i + 1] || out[i + 2])) {
        out[i + 3] = 255;
      }
    }
    decoded = { width: decoded.width, height: decoded.height, rgba: out };
  }

  return {
    kind: "rgba-base64",
    width: decoded.width,
    height: decoded.height,
    rgbaBase64: bytesToBase64(decoded.rgba),
  };
}

/**
 * Parses a Bedrock `.lang` text file into `key -> display string`.
 */
export function parseBedrockLangText(raw: string): Map<string, string> {
  const map = new Map<string, string>();
  const clean = String(raw || "").replace(/^\uFEFF/, "");
  for (const line of clean.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("##") || trimmed.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1);
    const hashIdx = val.indexOf("\t#");
    if (hashIdx >= 0) {
      val = val.slice(0, hashIdx);
    } else {
      val = val.replace(/\s+#.*$/, "");
    }
    val = val.trim();
    if (key && val) {
      map.set(key, val);
    }
  }
  return map;
}

function stripMc(id: string): string {
  return String(id || "").trim().replace(/^minecraft:/i, "");
}

function normalizeTexKey(rawPath: string): string {
  return normalizeVfsPath(rawPath).replace(/\.(png|tga)$/i, "");
}

function formatManifestVersion(ver: unknown): string {
  if (Array.isArray(ver)) {
    return ver.map((n) => String(n)).join(".");
  }
  if (typeof ver === "string" && ver.trim()) return ver.trim();
  return "1.0.0";
}

export function parsePackManifest(vfs: PackFileSystem): ParsedPackManifest | null {
  const raw = vfs.readText("manifest.json");
  if (!raw) return null;
  const json = parseJsonWithComments<{
    header?: { name?: string; description?: string; uuid?: string; version?: unknown };
    modules?: Array<{ type?: string }>;
  }>(raw);
  if (!json || typeof json !== "object") return null;

  const moduleTypes = Array.isArray(json.modules)
    ? json.modules.map((m) => String(m?.type || "")).filter(Boolean)
    : [];

  return {
    name: String(json.header?.name || "").trim() || "Custom Pack",
    description: String(json.header?.description || "").trim(),
    uuid: String(json.header?.uuid || "").trim(),
    version: formatManifestVersion(json.header?.version),
    moduleTypes,
    hasPackIcon: vfs.exists("pack_icon.png"),
  };
}

/**
 * Strips nested top-level folder wrappers (e.g. `MyPack/manifest.json` -> `manifest.json`)
 * and builds an in-memory `MemoryPackFileSystem`. Supports `.mcaddon` bundles by prioritizing
 * resource pack sub-roots (`modules[].type === "resources"`).
 */
export function buildMemoryPackFromFiles(
  files: Record<string, Uint8Array>,
  preferredRootPrefix?: string
): MemoryPackBuildResult {
  const normalizedEntries: Array<[string, Uint8Array]> = [];

  for (const [rawPath, data] of Object.entries(files)) {
    const clean = normalizeVfsPath(rawPath);
    if (!clean || clean.endsWith("/")) continue;
    if (
      clean.startsWith("__MACOSX/") ||
      clean.endsWith("/.DS_Store") ||
      clean === ".DS_Store" ||
      data.byteLength === 0
    ) {
      continue;
    }
    normalizedEntries.push([clean, data]);
  }

  let rootPrefix = preferredRootPrefix !== undefined ? normalizeVfsPath(preferredRootPrefix) : "";

  if (preferredRootPrefix === undefined && normalizedEntries.length > 0) {
    const manifests: Array<{ prefix: string; isResource: boolean }> = [];
    for (const [p, data] of normalizedEntries) {
      if (p === "manifest.json" || p.endsWith("/manifest.json")) {
        const prefix = p === "manifest.json" ? "" : p.slice(0, -"/manifest.json".length);
        const text = new TextDecoder("utf-8").decode(data);
        const parsed = parseJsonWithComments<{ modules?: Array<{ type?: string }> }>(text);
        const isResource = Boolean(
          parsed?.modules?.some((m) => m?.type === "resources" || m?.type === "skin_pack")
        );
        manifests.push({ prefix, isResource });
      }
    }

    if (manifests.length > 0) {
      manifests.sort((a, b) => {
        if (a.isResource !== b.isResource) return a.isResource ? -1 : 1;
        return a.prefix.split("/").length - b.prefix.split("/").length;
      });
      rootPrefix = manifests[0].prefix;
    } else {
      const markerDirs = ["textures", "models", "entity"];
      let detected: string | null = null;
      for (const [p] of normalizedEntries) {
        const segs = p.split("/");
        if (segs.length >= 2 && (segs[1] === "blocks.json" || markerDirs.includes(segs[1]))) {
          detected = segs[0];
          break;
        }
      }
      if (detected) {
        rootPrefix = detected;
      } else {
        const firstSegs = new Set(normalizedEntries.map(([p]) => p.split("/")[0]));
        if (firstSegs.size === 1 && normalizedEntries.every(([p]) => p.includes("/"))) {
          rootPrefix = [...firstSegs][0];
        }
      }
    }
  }

  const vfs = new MemoryPackFileSystem();
  let fileCount = 0;
  for (const [p, data] of normalizedEntries) {
    let rel = p;
    if (rootPrefix) {
      if (!p.startsWith(`${rootPrefix}/`)) continue;
      rel = p.slice(rootPrefix.length + 1);
    }
    if (!rel) continue;
    vfs.setFile(rel, data);
    fileCount++;
  }

  const manifest = parsePackManifest(vfs);
  let packIconSource: TextureSource | undefined;
  const iconBytes = vfs.readBinary("pack_icon.png");
  if (iconBytes) {
    packIconSource = binaryToTextureSource(iconBytes, "png");
  }

  return { vfs, manifest, rootPrefix, fileCount, packIconSource };
}

/**
 * Extracts all sub-pack roots from a `.mcaddon` / `.zip` file map when multiple `manifest.json` files exist.
 */
export function splitMcaddonPackRoots(files: Record<string, Uint8Array>): string[] {
  const roots: Array<{ prefix: string; isResource: boolean }> = [];
  for (const [rawPath, data] of Object.entries(files)) {
    const clean = normalizeVfsPath(rawPath);
    if (!clean || clean.startsWith("__MACOSX/")) continue;
    if (clean === "manifest.json" || clean.endsWith("/manifest.json")) {
      const prefix = clean === "manifest.json" ? "" : clean.slice(0, -"/manifest.json".length);
      const text = new TextDecoder("utf-8").decode(data);
      const parsed = parseJsonWithComments<{ modules?: Array<{ type?: string }> }>(text);
      const isResource = Boolean(parsed?.modules?.some((m) => m?.type === "resources"));
      roots.push({ prefix, isResource });
    }
  }
  const resourceRoots = roots.filter((r) => r.isResource).map((r) => r.prefix);
  if (resourceRoots.length > 0) return resourceRoots;
  return roots.length > 0 ? [roots[0].prefix] : [""];
}

function makePlaceholderCheckerboardSource(): TextureSource {
  const size = 16;
  const rgba = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dark = ((x >> 2) + (y >> 2)) % 2 === 0;
      const v = dark ? 110 : 185;
      rgba[idx] = v;
      rgba[idx + 1] = v;
      rgba[idx + 2] = v;
      rgba[idx + 3] = 255;
    }
  }
  return {
    kind: "rgba-base64",
    width: size,
    height: size,
    rgbaBase64: bytesToBase64(rgba),
  };
}

function readTextureFromVfs(
  vfs: PackFileSystem,
  relPathNoExt: string,
  overlayColor?: string
): { path: string; source: TextureSource; bytes: Uint8Array; format: "png" | "tga" } | null {
  const clean = normalizeTexKey(relPathNoExt);
  if (!clean) return null;
  const preferTga =
    Boolean(overlayColor) ||
    clean.includes("leaves") ||
    clean.includes("grass_side") ||
    clean.includes("entity/sheep/sheep");
  const exts: Array<"png" | "tga"> = preferTga ? ["tga", "png"] : ["png", "tga"];
  for (const ext of exts) {
    const full = `${clean}.${ext}`;
    const bytes = vfs.readBinary(full);
    if (bytes) {
      return {
        path: full,
        source: binaryToTextureSource(bytes, ext, { overlayColor, relPath: clean }),
        bytes,
        format: ext,
      };
    }
  }
  return null;
}

function isSkippableTextureFile(relPath: string): boolean {
  const lower = relPath.toLowerCase();
  return (
    (!lower.endsWith(".png") && !lower.endsWith(".tga")) ||
    lower.endsWith("_mers.tga") ||
    lower.endsWith("_mer.tga") ||
    lower.endsWith("_normal.tga") ||
    lower.endsWith("_heightmap.tga") ||
    lower.endsWith("_mers.png") ||
    lower.endsWith("_mer.png") ||
    lower.endsWith("_normal.png")
  );
}

function pickEntityRecordValue(
  rec: Record<string, string>,
  fallbackFilter?: (k: string, v: string) => boolean
): string | null {
  if (rec.default) return rec.default;
  for (const [k, v] of Object.entries(rec)) {
    if (!fallbackFilter || fallbackFilter(k, v)) return v;
  }
  const vals = Object.values(rec);
  return vals.length > 0 ? vals[0] : null;
}

function extractTexturePathsFromDef(raw: unknown): Array<{ path: string; overlayColor?: string }> {
  const results: Array<{ path: string; overlayColor?: string }> = [];
  const push = (item: unknown) => {
    if (typeof item === "string") {
      results.push({ path: item });
    } else if (item && typeof item === "object") {
      const obj = item as { path?: unknown; overlay_color?: unknown };
      if (typeof obj.path === "string" && obj.path) {
        results.push({
          path: obj.path,
          overlayColor: typeof obj.overlay_color === "string" ? obj.overlay_color : undefined,
        });
      }
    }
  };
  if (Array.isArray(raw)) {
    if (raw.length > 0) push(raw[0]);
  } else {
    push(raw);
  }
  return results;
}

function findOwnerPackName(layers: PackLayerInput[], relPaths: string[]): string {
  for (let i = layers.length - 1; i >= 0; i--) {
    for (const rel of relPaths) {
      if (rel && layers[i].vfs.exists(rel)) {
        return layers[i].name;
      }
    }
  }
  return layers[layers.length - 1]?.name || "Custom Pack";
}

function resolveDisplayName(
  kind: PackEntryKind,
  id: string,
  langMap: Map<string, string>,
  vanillaNames: Record<string, string>
): string {
  const candidates =
    kind === "block"
      ? [`tile.${id}.name`, `tile.minecraft:${id}.name`]
      : kind === "item"
        ? [`item.${id}.name`, `item.${id}.desc`, `item.minecraft:${id}.name`]
        : kind === "entity"
          ? [`entity.${id}.name`, `entity.minecraft:${id}.name`]
          : [];
  for (const k of candidates) {
    const hit = langMap.get(k);
    if (hit) return hit;
  }
  return vanillaNames[id] || id;
}

const CROP_OR_STATE_ALIASES: Record<string, string> = {
  beetroots: "beetroot",
  carrots: "carrot",
  potatoes: "potato",
  melon_stem: "melon_seeds",
  pumpkin_stem: "pumpkin_seeds",
  sweet_berry_bush: "sweet_berries",
  cocoa: "cocoa_beans",
  torchflower_crop: "torchflower",
  pitcher_crop: "pitcher_plant",
  redstone_dust: "redstone",
  reeds: "sugar_cane",
};

const STATE_SUFFIX_RE =
  /(?:_stage_\d+|_level_\d+|_age_\d+|_pulling_\d+|_layer_\d+|_phase_\d+|_front_honey|_front_on|_front_off|_front_lit|_top_open|_top_on|_top_off|_top_lit|_top_snowy|_top_sticky|_side_on|_side_off|_side_lit|_side_snowy|_back_lit|_back_on|_back_off|_can_summon_inner_top|_inner_top|_inner_bottom|_inner_side|_open_front|_open_back|_in_hand|_honey|_open|_closed|_lit|_unlit|_on|_off|_powered|_unpowered|_inverted|_active|_inactive|_cast|_broken|_overlay|_still|_flow|_carried|_conditional|_occupied|_filled|_empty|_tip|_body|_head|_base|_inner|_outer|_top|_bottom|_side|_front|_back|_left|_right|_north|_south|_east|_west|_end|_mid|_corner|_hinge|_upper|_lower|_frame|_eye|_stem|_attached|_connected|_disconnected|_moist|_dry|_wet|_full|_half|_\d{1,3})$/;

function matchVanillaCandidate(
  cand: string,
  vanillaIdSet: ReadonlySet<string>,
  resolveMap: ResolveMapDocument | null
): string | undefined {
  if (!cand) return undefined;
  const mappedCrop = CROP_OR_STATE_ALIASES[cand];
  if (mappedCrop) {
    const aliasedCrop = resolveMap?.aliases?.[mappedCrop] || mappedCrop;
    if (vanillaIdSet.has(aliasedCrop)) return aliasedCrop;
  }
  const resolved = resolveMap?.aliases?.[cand] || cand;
  if (vanillaIdSet.has(resolved)) return resolved;
  return undefined;
}

function inferVanillaParent(
  stem: string,
  vanillaIdSet: ReadonlySet<string>,
  resolveMap: ResolveMapDocument | null
): string | undefined {
  const base = stem.toLowerCase().replace(/^minecraft:/, "");
  if (!base) return undefined;

  const direct = matchVanillaCandidate(base, vanillaIdSet, resolveMap);
  if (direct) return direct;

  let cur = base;
  for (let pass = 0; pass < 3; pass++) {
    const next = cur.replace(STATE_SUFFIX_RE, "");
    if (!next || next === cur) break;
    const hit = matchVanillaCandidate(next, vanillaIdSet, resolveMap);
    if (hit) return hit;
    cur = next;
  }

  const parts = base.split("_");
  for (let len = parts.length - 1; len >= 1; len--) {
    const prefix = parts.slice(0, len).join("_");
    if (prefix.length < 3) continue;
    const hit = matchVanillaCandidate(prefix, vanillaIdSet, resolveMap);
    if (hit) return hit;
  }

  return undefined;
}

type BlockFacesMap = Partial<Record<FaceDir | "up_down" | "side", TextureSource>>;

function assignBlockFace(blockFaces: BlockFacesMap, faceKey: string, src: TextureSource): void {
  if (faceKey === "default" || faceKey === "block") {
    blockFaces.up = src;
    blockFaces.down = src;
    blockFaces.north = src;
    blockFaces.south = src;
    blockFaces.east = src;
    blockFaces.west = src;
  } else if (
    faceKey === "up" ||
    faceKey === "down" ||
    faceKey === "north" ||
    faceKey === "south" ||
    faceKey === "east" ||
    faceKey === "west" ||
    faceKey === "up_down" ||
    faceKey === "side"
  ) {
    blockFaces[faceKey] = src;
  } else if (faceKey === "front") {
    blockFaces.north = src;
  } else if (faceKey === "back") {
    blockFaces.south = src;
  }
}

const STATE_VARIANT_STRIP_RE =
  /_(?:off|on|lit|unlit|closed|open|honey|powered|unpowered|inverted|active|inactive|bloom|triggered|ejecting|occupied|empty|full|normal|stage_\d+|level_\d+|age_\d+|phase_\d+)$/;

function stripStateVariant(name: string): string {
  let cur = name;
  for (let i = 0; i < 2; i++) {
    const next = cur.replace(STATE_VARIANT_STRIP_RE, "");
    if (!next || next === cur) break;
    cur = next;
  }
  return cur;
}

function buildStateBlockFaces(
  stem: string,
  stateSource: TextureSource,
  parentVanillaId: string,
  resolveMap: ResolveMapDocument | null,
  layeredVfs: PackFileSystem,
  resolveVanillaUrl: (relPath: string) => string
): { blockFaces: BlockFacesMap; stateTargetTexPath: string } | null {
  const rawSpec = resolveMap?.textures?.[parentVanillaId];
  if (!rawSpec) return null;

  const entries: Array<[string, string]> = [];
  if (typeof rawSpec === "string") {
    const rel = normalizeTexKey(rawSpec);
    if (rel.startsWith("textures/blocks/")) {
      entries.push(["default", rel]);
    }
  } else {
    for (const [fk, tp] of Object.entries(rawSpec)) {
      if (fk === "item" || typeof tp !== "string") continue;
      const rel = normalizeTexKey(tp);
      if (rel.startsWith("textures/blocks/")) {
        entries.push([fk, rel]);
      }
    }
  }
  if (entries.length === 0) return null;

  const lowerStem = stem.toLowerCase();
  const strippedStem = stripStateVariant(lowerStem);

  let matched = entries.filter(([, rel]) => {
    const baseStem = rel.replace(/^textures\/blocks\//, "").toLowerCase();
    return lowerStem.startsWith(`${baseStem}_`) || strippedStem === stripStateVariant(baseStem);
  });

  if (matched.length === 0) {
    matched = entries.filter(([fk]) => {
      if (lowerStem.includes("_front")) return fk === "front" || fk === "north";
      if (lowerStem.includes("_back")) return fk === "back" || fk === "south";
      if (lowerStem.includes("_top")) return fk === "up" || fk === "up_down";
      if (lowerStem.includes("_bottom")) return fk === "down" || fk === "up_down";
      if (lowerStem.includes("_side")) return fk === "side";
      return false;
    });
  }

  if (matched.length === 0 && entries.length === 1) {
    matched = entries;
  }

  if (matched.length === 0) return null;

  const matchedKeys = new Set(matched.map(([fk]) => fk));
  const blockFaces: BlockFacesMap = {};

  for (const [fk, relTex] of entries) {
    const packHit = readTextureFromVfs(layeredVfs, relTex);
    const fallbackUrl = resolveVanillaUrl(relTex);
    const baseSrc: TextureSource | null = packHit
      ? packHit.source
      : fallbackUrl
        ? { kind: "url", url: fallbackUrl }
        : null;

    if (matchedKeys.has(fk)) {
      if (fk === "up_down") {
        const hasTop = lowerStem.includes("_top");
        const hasBottom = lowerStem.includes("_bottom");
        if (hasTop && !hasBottom) {
          blockFaces.up = stateSource;
          if (baseSrc) blockFaces.down = baseSrc;
        } else if (hasBottom && !hasTop) {
          blockFaces.down = stateSource;
          if (baseSrc) blockFaces.up = baseSrc;
        } else {
          blockFaces.up = stateSource;
          blockFaces.down = stateSource;
        }
      } else {
        assignBlockFace(blockFaces, fk, stateSource);
      }
    } else if (baseSrc) {
      assignBlockFace(blockFaces, fk, baseSrc);
    }
  }

  if (Object.keys(blockFaces).length === 0) return null;
  return {
    blockFaces,
    stateTargetTexPath: matched[0][1],
  };
}

const CANONICAL_VANILLA_ENTITY_TEXTURES: Record<string, readonly string[]> = {
  agent: ["textures/entity/agent"],
  allay: ["textures/entity/allay/allay"],
  armadillo: ["textures/entity/armadillo"],
  armor_stand: ["textures/entity/armor_stand"],
  arrow: ["textures/entity/arrows"],
  axolotl: ["textures/entity/axolotl/axolotl_lucy"],
  bat: ["textures/entity/bat_v2", "textures/entity/bat"],
  bee: ["textures/entity/bee/bee"],
  blaze: ["textures/entity/blaze"],
  bogged: ["textures/entity/skeleton/bogged"],
  breeze: ["textures/entity/breeze/breeze"],
  breeze_wind_charge_projectile: ["textures/entity/wind_charge"],
  camel: ["textures/entity/camel/camel"],
  camel_husk: ["textures/entity/camel_husk/camel_husk"],
  cat: ["textures/entity/cat/tabby"],
  cave_spider: ["textures/entity/spider/cave_spider"],
  chest_minecart: ["textures/entity/minecart"],
  chicken: ["textures/entity/chicken/chicken", "textures/entity/chicken"],
  cod: ["textures/entity/fish/cod"],
  command_block_minecart: ["textures/entity/minecart"],
  copper_golem: ["textures/entity/copper_golem/copper_golem"],
  cow: ["textures/entity/cow/cow_v2", "textures/entity/cow/cow"],
  creaking: ["textures/entity/creaking/creaking"],
  creeper: ["textures/entity/creeper/creeper"],
  cushion: ["textures/entity/cushion/black_cushion"],
  dolphin: ["textures/entity/dolphin"],
  donkey: ["textures/entity/horse2/donkey", "textures/entity/horse/donkey"],
  drowned: ["textures/entity/zombie/drowned"],
  elder_guardian: ["textures/entity/guardian_elder"],
  ender_crystal: ["textures/entity/endercrystal/endercrystal"],
  ender_dragon: ["textures/entity/dragon/dragon"],
  enderman: ["textures/entity/enderman/enderman"],
  endermite: ["textures/entity/endermite"],
  evocation_illager: ["textures/entity/illager/evoker"],
  fishing_hook: ["textures/entity/fishhook"],
  fox: ["textures/entity/fox/fox"],
  frog: ["textures/entity/frog/temperate_frog"],
  ghast: ["textures/entity/ghast/ghast"],
  glow_squid: ["textures/entity/glow_squid/glow_squid"],
  goat: ["textures/entity/goat/goat"],
  guardian: ["textures/entity/guardian"],
  happy_ghast: ["textures/entity/happy_ghast/ghastling", "textures/entity/happy_ghast/happy_ghast"],
  hoglin: ["textures/entity/hoglin/hoglin"],
  hopper_minecart: ["textures/entity/minecart"],
  horse: ["textures/entity/horse2/horse_brown", "textures/entity/horse/horse_brown"],
  husk: ["textures/entity/zombie/husk"],
  iron_golem: ["textures/entity/iron_golem"],
  llama: ["textures/entity/llama/llama_creamy"],
  llama_spit: ["textures/entity/llama/spit"],
  magma_cube: ["textures/entity/slime/magmacube_v2", "textures/entity/slime/magmacube"],
  minecart: ["textures/entity/minecart"],
  mooshroom: ["textures/entity/cow/mooshroom_v2", "textures/entity/cow/mooshroom"],
  mule: ["textures/entity/horse2/mule", "textures/entity/horse/mule"],
  nautilus: ["textures/entity/nautilus/nautilus"],
  npc: ["textures/entity/npc/npc_1"],
  ocelot: ["textures/entity/cat/ocelot"],
  panda: ["textures/entity/panda/panda"],
  parched: ["textures/entity/parched/parched"],
  parrot: ["textures/entity/parrot/parrot_red_blue"],
  phantom: ["textures/entity/phantom"],
  pig: ["textures/entity/pig/pig_v3", "textures/entity/pig/pig_v2", "textures/entity/pig/pig"],
  piglin: ["textures/entity/piglin/piglin"],
  piglin_brute: ["textures/entity/piglin/piglin_brute"],
  pillager: ["textures/entity/pillager"],
  player: ["textures/entity/steve"],
  polar_bear: ["textures/entity/polar_bear"],
  pufferfish: ["textures/entity/fish/pufferfish"],
  rabbit: ["textures/entity/rabbit/rabbit_brown"],
  ravager: ["textures/entity/illager/ravager"],
  salmon: ["textures/entity/fish/salmon"],
  sheep: ["textures/entity/sheep/sheep"],
  shulker: ["textures/entity/shulker/shulker_undyed", "textures/entity/shulker/shulker_purple"],
  shulker_bullet: ["textures/entity/shulker/spark"],
  silverfish: ["textures/entity/silverfish"],
  skeleton: ["textures/entity/skeleton/skeleton"],
  skeleton_horse: ["textures/entity/horse2/horse_skeleton", "textures/entity/horse/horse_skeleton"],
  slime: ["textures/entity/slime/slime"],
  sniffer: ["textures/entity/sniffer/sniffer"],
  snow_golem: ["textures/entity/snow_golem"],
  spider: ["textures/entity/spider/spider"],
  squid: ["textures/entity/squid"],
  stray: ["textures/entity/skeleton/stray"],
  strider: ["textures/entity/strider/strider"],
  sulfur_cube: ["textures/entity/sulfur_cube/sulfur_cube_inner"],
  tadpole: ["textures/entity/tadpole/tadpole"],
  thrown_trident: ["textures/entity/trident"],
  tnt_minecart: ["textures/entity/minecart"],
  trader_llama: ["textures/entity/llama/llama_creamy"],
  tripod_camera: ["textures/entity/camera_tripod"],
  tropicalfish: ["textures/entity/fish/tropical_a"],
  turtle: ["textures/entity/sea_turtle", "textures/entity/turtle/sea_turtle"],
  vex: ["textures/entity/vex/vex"],
  villager: ["textures/entity/villager/farmer", "textures/entity/villager/villager"],
  villager_v2: ["textures/entity/villager2/villager"],
  vindicator: ["textures/entity/vindicator"],
  wandering_trader: ["textures/entity/wandering_trader"],
  warden: ["textures/entity/warden/warden"],
  wind_charge_projectile: ["textures/entity/wind_charge"],
  witch: ["textures/entity/witch"],
  wither: ["textures/entity/wither_boss/wither"],
  wither_skeleton: ["textures/entity/skeleton/wither_skeleton"],
  wither_skull: ["textures/entity/wither_boss/wither"],
  wither_skull_dangerous: ["textures/entity/wither_boss/wither_invulnerable"],
  wolf: ["textures/entity/wolf/wolf"],
  xp_orb: ["textures/entity/experience_orb"],
  zoglin: ["textures/entity/zoglin/zoglin"],
  zombie: ["textures/entity/zombie/zombie"],
  zombie_horse: ["textures/entity/horse2/horse_zombie", "textures/entity/horse/horse_zombie"],
  zombie_nautilus: ["textures/entity/nautilus/zombie_nautilus"],
  zombie_pigman: ["textures/entity/piglin/zombie_piglin"],
  zombie_villager: ["textures/entity/zombie_villager/zombie_smith", "textures/entity/zombie_villager/zombie_farmer"],
  zombie_villager_v2: ["textures/entity/zombie_villager2/zombie-villager"],
};

const ENTITY_DIR_ALIASES: Record<string, string> = {
  horse2: "horse",
  wither_boss: "wither",
  dragon: "ender_dragon",
  endercrystal: "ender_crystal",
  villager2: "villager_v2",
  zombie_villager2: "zombie_villager_v2",
  sea_turtle: "turtle",
  sea_turtle_baby: "turtle",
  magmacube: "magma_cube",
  evoker: "evocation_illager",
  zombie_piglin: "zombie_pigman",
  steve: "player",
  alex: "player",
};

function inferEntityParentId(noExt: string, vanillaEntitiesSet: ReadonlySet<string>): string | undefined {
  const rel = noExt.replace(/^textures\/entity\//, "").toLowerCase();
  const segs = rel.split("/").filter(Boolean);
  const stem = segs[segs.length - 1] || "";

  const candidates = [
    stem,
    ENTITY_DIR_ALIASES[stem],
    stem.replace(/_(?:baby|angry|tame|saddled|collar|armor|eyes|glow|invulnerable|screaming|v\d+)$/, ""),
    segs[0],
    ENTITY_DIR_ALIASES[segs[0] || ""],
    segs[0]?.replace(/_v\d+$/, ""),
  ];

  for (const c of candidates) {
    if (c && vanillaEntitiesSet.has(c)) return c;
    const mapped = c ? ENTITY_DIR_ALIASES[c] : undefined;
    if (mapped && vanillaEntitiesSet.has(mapped)) return mapped;
  }
  return undefined;
}

const PACK_VARIANT_LABELS: Array<[RegExp, string]> = [
  [/honey/, "满蜜"],
  [/open/, "打开"],
  [/inverted/, "反向"],
  [/bloom/, "绽放"],
  [/ejecting/, "喷出"],
  [/triggered/, "触发"],
  [/crafting/, "合成中"],
  [/powered/, "充能"],
  [/charged/, "充能"],
  [/(?:^|_)on$|_lit$|^lit_/, "开启 / 点亮"],
  [/active/, "激活"],
  [/angry/, "愤怒"],
  [/nectar/, "采蜜"],
  [/tame/, "驯服"],
  [/saddled/, "装备鞍"],
  [/collar/, "项圈"],
  [/armor/, "护甲层"],
  [/cast/, "抛竿"],
  [/warm/, "暖带"],
  [/cold/, "寒带"],
  [/arctic|snow/, "雪地"],
  [/suffocated/, "受冻"],
  [/screaming/, "尖叫"],
  [/sleeping/, "休眠"],
  [/sheared/, "剃毛"],
  [/bottom/, "底部部件"],
  [/top/, "顶部"],
  [/front/, "正面"],
  [/side/, "侧面"],
  [/back/, "背面"],
  [/overlay/, "叠加层"],
];

function formatPackVariantLabel(
  stem: string,
  parentId?: string
): { key: string; label: string; isBaby: boolean } {
  const lower = stem.toLowerCase();
  const isBaby = /(?:_baby(?:$|_)|^baby_|snifflet)/.test(lower);
  const cleanKey = parentId && lower.startsWith(`${parentId}_`) ? lower.slice(parentId.length + 1) : lower;

  const stageMatch = lower.match(/_stage_(\d+)$/);
  if (stageMatch) {
    return { key: cleanKey, label: `阶段 ${stageMatch[1]}`, isBaby };
  }
  const pullMatch = lower.match(/_pulling_(\d+)$/);
  if (pullMatch) {
    return { key: cleanKey, label: `拉弓 ${pullMatch[1]}`, isBaby };
  }

  const tags: string[] = [];
  if (isBaby) tags.push("幼年");
  for (const [re, zh] of PACK_VARIANT_LABELS) {
    if (re.test(lower) && !tags.includes(zh)) {
      tags.push(zh);
      if (tags.length >= 2) break;
    }
  }
  return {
    key: cleanKey || lower,
    label: tags.length > 0 ? tags.join("·") : cleanKey || stem,
    isBaby,
  };
}

/**
 * Analyzes one or more stacked resource / Add-On packs (lowest priority first, highest last)
 * using `LayeredPackFileSystem` and builds preview entries for blocks, items, and entities.
 */
export function analyzeLayeredPacks(
  layers: PackLayerInput[],
  vanillaCtx: VanillaPackContext = {}
): PackAnalysisResult {
  const layeredVfs = new LayeredPackFileSystem(layers.map((l) => l.vfs));
  const resolveMap = vanillaCtx.resolveMap ?? null;
  const vanillaNames = vanillaCtx.names ?? {};
  const resolveVanillaUrl = vanillaCtx.resolveVanillaTextureUrl ?? (() => "");

  if (layers.length === 0) {
    return {
      entries: [],
      layeredVfs,
      counts: { total: 0, override: 0, custom: 0, state: 0, block: 0, item: 0, entity: 0, texture: 0, variantCount: 0 },
    };
  }

  // Merge localization files (zh_CN -> zh_TW -> en_US fallback per layer)
  const mergedLang = new Map<string, string>();
  for (const langPath of ["texts/en_US.lang", "texts/zh_TW.lang", "texts/zh_CN.lang"]) {
    for (const layer of layers) {
      const txt = layer.vfs.readText(langPath);
      if (!txt) continue;
      for (const [k, v] of parseBedrockLangText(txt)) {
        mergedLang.set(k, v);
      }
    }
  }

  // Parse blocks.json, terrain_texture.json, item_texture.json across layers
  const blocksDef: Record<string, { textures?: string | Record<string, string> }> = {};
  const terrainData: Record<string, { textures?: unknown }> = {};
  const itemTexData: Record<string, { textures?: unknown }> = {};

  for (const layer of layers) {
    const bText = layer.vfs.readText("blocks.json");
    if (bText) {
      const parsed = parseJsonWithComments<Record<string, { textures?: string | Record<string, string> }>>(bText);
      if (parsed && typeof parsed === "object") {
        for (const [k, v] of Object.entries(parsed)) {
          if (k === "format_version" || !v || typeof v !== "object") continue;
          blocksDef[stripMc(k)] = v;
        }
      }
    }

    const tText = layer.vfs.readText("textures/terrain_texture.json");
    if (tText) {
      const parsed = parseJsonWithComments<{ texture_data?: Record<string, { textures?: unknown }> }>(tText);
      if (parsed?.texture_data) {
        Object.assign(terrainData, parsed.texture_data);
      }
    }

    const iText = layer.vfs.readText("textures/item_texture.json");
    if (iText) {
      const parsed = parseJsonWithComments<{ texture_data?: Record<string, { textures?: unknown }> }>(iText);
      if (parsed?.texture_data) {
        Object.assign(itemTexData, parsed.texture_data);
      }
    }
  }

  // Build reverse index from vanilla resolveMap.textures (`textures/blocks/foo` -> block/item IDs)
  const texPathToVanillaIds = new Map<string, Array<{ id: string; faceKey: string }>>();
  const vanillaBlocksSet = new Set<string>(resolveMap?.blocks || []);
  const vanillaIconsSet = new Set<string>(resolveMap?.icons || []);
  const vanillaEntitiesSet = new Set<string>(resolveMap?.entities || []);
  const vanillaIdSet = new Set<string>([
    ...vanillaBlocksSet,
    ...vanillaIconsSet,
    ...Object.keys(resolveMap?.textures || {}),
    ...Object.keys(resolveMap?.aliases || {}),
  ]);

  if (resolveMap?.textures) {
    for (const [id, spec] of Object.entries(resolveMap.textures)) {
      if (typeof spec === "string") {
        const key = normalizeTexKey(spec);
        const list = texPathToVanillaIds.get(key) || [];
        list.push({ id, faceKey: "default" });
        texPathToVanillaIds.set(key, list);
      } else if (spec && typeof spec === "object") {
        for (const [faceKey, p] of Object.entries(spec)) {
          const key = normalizeTexKey(p);
          const list = texPathToVanillaIds.get(key) || [];
          list.push({ id, faceKey });
          texPathToVanillaIds.set(key, list);
        }
      }
    }
  }

  const allFiles = layeredVfs.listFiles();
  const blockTextureFiles = allFiles.filter(
    (f) => f.startsWith("textures/blocks/") && !isSkippableTextureFile(f)
  );
  const itemTextureFiles = allFiles.filter(
    (f) => f.startsWith("textures/items/") && !isSkippableTextureFile(f)
  );
  const entityTextureFiles = allFiles.filter(
    (f) => f.startsWith("textures/entity/") && !isSkippableTextureFile(f)
  );

  const entries: PackPreviewEntry[] = [];
  const addedKeys = new Set<string>();

  // 1. Entities: load geometries (mobs.json + models/entity/*.json) & client_entities (entity/*.json)
  const geometries = new Map<string, ParsedBedrockGeo>();
  const geoFileById = new Map<string, string>();
  const geoModelFiles = [
    ...(layeredVfs.exists("models/mobs.json") ? ["models/mobs.json"] : []),
    ...layeredVfs.listFiles("models/entity", [".json"]).sort((a, b) => {
      const al = a.includes(".v1.0.") ? 0 : 1;
      const bl = b.includes(".v1.0.") ? 0 : 1;
      return al - bl || a.localeCompare(b);
    }),
  ];

  for (const file of geoModelFiles) {
    const txt = layeredVfs.readText(file);
    if (!txt) continue;
    const parsed = parseJsonWithComments<Record<string, unknown>>(txt);
    if (!parsed) continue;
    for (const geo of parseBedrockGeoJson(parsed)) {
      geometries.set(geo.identifier, geo);
      geoFileById.set(geo.identifier, file);
    }
  }

  const usedEntityTexPaths = new Set<string>();
  const entityDefFiles = layeredVfs.listFiles("entity", [".json"]);
  const usedGeoIds = new Set<string>();

  for (const file of entityDefFiles) {
    const txt = layeredVfs.readText(file);
    if (!txt) continue;
    const data = parseJsonWithComments<Record<string, unknown>>(txt);
    const ce = data?.["minecraft:client_entity"] as
      | {
          description?: {
            identifier?: string;
            geometry?: Record<string, string>;
            textures?: Record<string, string>;
          };
        }
      | undefined;
    const desc = ce?.description;
    if (!desc?.identifier) continue;

    const entityId = stripMc(desc.identifier);
    const geoId = desc.geometry
      ? pickEntityRecordValue(
          desc.geometry,
          (k, v) => !k.includes("baby") && !k.includes("armor") && !v.includes("baby")
        )
      : null;
    if (!geoId) continue;

    const resolvedGeo = resolveGeoInheritance(geometries, geoId);
    if (!resolvedGeo || resolvedGeo.bones.length === 0) continue;
    usedGeoIds.add(geoId);

    const texRel = desc.textures
      ? pickEntityRecordValue(
          desc.textures,
          (k, v) => !k.includes("baby") && !k.includes("eye") && !k.includes("glow") && !v.includes("baby")
        )
      : null;

    let texWidth = resolvedGeo.textureWidth;
    let texHeight = resolvedGeo.textureHeight;
    let texSource: TextureSource | null = null;
    const refPaths: string[] = [file];
    const geoFile = geoFileById.get(geoId);
    if (geoFile) refPaths.push(geoFile);

    if (texRel) {
      const hit = readTextureFromVfs(layeredVfs, texRel);
      if (hit) {
        texSource = hit.source;
        refPaths.push(hit.path);
        usedEntityTexPaths.add(normalizeTexKey(hit.path));
        if (!resolvedGeo.explicitTextureSize) {
          const dims = readImageDimensionsFromBytes(hit.bytes, hit.format);
          if (dims) {
            texWidth = dims.width;
            texHeight = dims.height;
          }
        }
      } else {
        const vanillaUrl = resolveVanillaUrl(normalizeTexKey(texRel));
        if (vanillaUrl) {
          texSource = { kind: "url", url: vanillaUrl };
        }
      }
    }

    if (!texSource) {
      texSource = makePlaceholderCheckerboardSource();
    }

    const bones = convertGeoBonesToEntitySpec(resolvedGeo);
    const totalCubes = bones.reduce((acc, b) => acc + b.cubes.length, 0);
    if (totalCubes === 0) continue;

    const status: PackEntryStatus = vanillaEntitiesSet.has(entityId) ? "override" : "custom";
    const key = `entity:${entityId}`;
    if (addedKeys.has(key)) continue;
    addedKeys.add(key);

    const entityModel: Entity3DModel = {
      id: entityId,
      type: "entity3d",
      source: "pack-browser-entity",
      textureOriginSummary: "bedrock-tex",
      textureKey: texRel || entityId,
      textureAsset: texSource,
      textureWidth: texWidth,
      textureHeight: texHeight,
      bones,
      cameraRotation: [22, 215, 0],
    };

    entries.push({
      key,
      id: entityId,
      displayName: resolveDisplayName("entity", entityId, mergedLang, vanillaNames),
      kind: "entity",
      status,
      sourcePackName: findOwnerPackName(layers, refPaths),
      texturePaths: texRel ? [normalizeTexKey(texRel)] : [],
      entityModel,
      geoId,
    });
  }

  // Standalone models/entity/*.geo.json without client_entity definition
  for (const [geoId, geoFile] of geoFileById.entries()) {
    if (usedGeoIds.has(geoId) || !geoFile.startsWith("models/entity/")) continue;
    const resolvedGeo = resolveGeoInheritance(geometries, geoId);
    if (!resolvedGeo || resolvedGeo.bones.length === 0) continue;

    const bones = convertGeoBonesToEntitySpec(resolvedGeo);
    if (bones.every((b) => b.cubes.length === 0)) continue;

    const rawBase = geoId.replace(/^geometry\./, "").replace(/[^a-z0-9_:-]+/gi, "_");
    const entityId = rawBase || geoId;
    const fileStem = geoFile.split("/").pop()!.replace(/\.geo\.json$|\.json$/i, "");
    const texHit =
      readTextureFromVfs(layeredVfs, `textures/entity/${entityId}`) ||
      readTextureFromVfs(layeredVfs, `textures/entity/${fileStem}`) ||
      (() => {
        const matchFile = entityTextureFiles.find((tf) => {
          const stem = tf.split("/").pop()!.replace(/\.(png|tga)$/i, "");
          return stem === entityId || stem === fileStem;
        });
        if (!matchFile) return null;
        return readTextureFromVfs(layeredVfs, normalizeTexKey(matchFile));
      })();

    if (texHit) usedEntityTexPaths.add(normalizeTexKey(texHit.path));

    const key = `entity:${entityId}`;
    if (addedKeys.has(key)) continue;
    addedKeys.add(key);

    const status: PackEntryStatus = vanillaEntitiesSet.has(entityId) ? "override" : "custom";
    const entityModel: Entity3DModel = {
      id: entityId,
      type: "entity3d",
      source: "pack-browser-standalone-geo",
      textureOriginSummary: "bedrock-tex",
      textureKey: texHit?.path || entityId,
      textureAsset: texHit?.source || makePlaceholderCheckerboardSource(),
      textureWidth: resolvedGeo.textureWidth,
      textureHeight: resolvedGeo.textureHeight,
      bones,
      cameraRotation: [22, 215, 0],
    };

    entries.push({
      key,
      id: entityId,
      displayName: resolveDisplayName("entity", entityId, mergedLang, vanillaNames),
      kind: "entity",
      status,
      sourcePackName: findOwnerPackName(layers, texHit ? [geoFile, texHit.path] : [geoFile]),
      texturePaths: texHit ? [normalizeTexKey(texHit.path)] : [],
      entityModel,
      geoId,
    });
  }

  // Vanilla entity texture-only overrides (`textures/entity/...`)
  // Pass 1: Strict canonical mapping per vanilla entity (prevents baby/variant/sibling leaks such as
  // turtle -> sea_turtle_baby or slime -> magmacube)
  const entityTexNoExtSet = new Set(entityTextureFiles.map((f) => normalizeTexKey(f)));
  const consumedEntityTexPaths = new Set<string>();

  for (const entityId of vanillaEntitiesSet) {
    const key = `entity:${entityId}`;
    if (addedKeys.has(key)) continue;

    const candidates = [
      ...(CANONICAL_VANILLA_ENTITY_TEXTURES[entityId] || []),
      `textures/entity/${entityId}`,
      `textures/entity/${entityId}/${entityId}`,
    ];
    const matchedNoExt = candidates.find(
      (cand) => entityTexNoExtSet.has(cand) && !usedEntityTexPaths.has(cand)
    );
    if (!matchedNoExt) continue;

    const hit = readTextureFromVfs(layeredVfs, matchedNoExt);
    if (!hit) continue;

    addedKeys.add(key);
    consumedEntityTexPaths.add(matchedNoExt);
    entries.push({
      key,
      id: entityId,
      displayName: resolveDisplayName("entity", entityId, mergedLang, vanillaNames),
      kind: "entity",
      status: "override",
      sourcePackName: findOwnerPackName(layers, [hit.path]),
      texturePaths: [matchedNoExt],
      overrideTextureAsset: hit.source,
      overrideTexturePath: hit.path,
    });
  }

  // Pass 2: Remaining entity variant / baby / overlay / armor-layer textures -> 2D state entries
  for (const tf of entityTextureFiles) {
    const noExt = normalizeTexKey(tf);
    if (usedEntityTexPaths.has(noExt) || consumedEntityTexPaths.has(noExt)) continue;
    const hit = readTextureFromVfs(layeredVfs, noExt);
    if (!hit) continue;

    const stem = noExt.replace(/^textures\/entity\//, "").replace(/\//g, "_");
    const texKey = `texture:${noExt}`;
    if (addedKeys.has(texKey)) continue;
    addedKeys.add(texKey);

    const parentVanillaId = inferEntityParentId(noExt, vanillaEntitiesSet);
    const parentDisplayName = parentVanillaId
      ? resolveDisplayName("entity", parentVanillaId, mergedLang, vanillaNames)
      : undefined;

    entries.push({
      key: texKey,
      id: stem,
      displayName: stem,
      kind: "texture",
      status: "state",
      sourcePackName: findOwnerPackName(layers, [hit.path]),
      texturePaths: [noExt],
      spriteSource: hit.source,
      parentVanillaId,
      parentDisplayName,
      textureGroup: "entity",
    });
  }

  // 2. Custom Add-On Block Geometries (`models/blocks/*.json`)
  const blockGeoFiles = layeredVfs.listFiles("models/blocks", [".json"]);
  for (const file of blockGeoFiles) {
    const txt = layeredVfs.readText(file);
    if (!txt) continue;
    const parsed = parseJsonWithComments<Record<string, unknown>>(txt);
    if (!parsed) continue;
    const geos = parseBedrockGeoJson(parsed);
    for (const geo of geos) {
      const bones = convertGeoBonesToEntitySpec(geo);
      if (bones.every((b) => b.cubes.length === 0)) continue;

      const fileStem = file.split("/").pop()!.replace(/\.geo\.json$|\.json$/i, "");
      const blockId = fileStem || geo.identifier.replace(/^geometry\./, "");
      const def = blocksDef[blockId];
      let texPathCandidate = `textures/blocks/${blockId}`;
      if (def?.textures) {
        const texKeyName =
          typeof def.textures === "string"
            ? def.textures
            : def.textures.up || def.textures.north || Object.values(def.textures)[0];
        if (texKeyName && terrainData[texKeyName]?.textures) {
          const list = extractTexturePathsFromDef(terrainData[texKeyName].textures);
          if (list[0]?.path) texPathCandidate = list[0].path;
        }
      }
      const texHit =
        readTextureFromVfs(layeredVfs, texPathCandidate) ||
        readTextureFromVfs(layeredVfs, `textures/blocks/${fileStem}`);

      const key = `block:${blockId}`;
      if (addedKeys.has(key)) continue;
      addedKeys.add(key);

      const entityModel: Entity3DModel = {
        id: blockId,
        type: "entity3d",
        source: "pack-browser-block-geo",
        textureOriginSummary: "bedrock-tex",
        textureKey: texHit?.path || blockId,
        textureAsset: texHit?.source || makePlaceholderCheckerboardSource(),
        textureWidth: geo.textureWidth,
        textureHeight: geo.textureHeight,
        bones,
        cameraRotation: [30, 225, 0],
      };

      entries.push({
        key,
        id: blockId,
        displayName: resolveDisplayName("block", blockId, mergedLang, vanillaNames),
        kind: "block",
        status: vanillaIconsSet.has(blockId) || vanillaBlocksSet.has(blockId) ? "override" : "custom",
        sourcePackName: findOwnerPackName(layers, texHit ? [file, texHit.path] : [file]),
        texturePaths: texHit ? [normalizeTexKey(texHit.path)] : [],
        entityModel,
        geoId: geo.identifier,
      });
    }
  }

  // 3. Vanilla Block Overrides & Custom Cube Blocks
  const blockFilesByNoExt = new Map<string, string>();
  for (const bf of blockTextureFiles) {
    blockFilesByNoExt.set(normalizeTexKey(bf), bf);
  }

  // 3a. Blocks matched through resolveMap.textures
  const touchedVanillaBlocks = new Set<string>();
  for (const noExt of blockFilesByNoExt.keys()) {
    const hits = texPathToVanillaIds.get(noExt);
    if (!hits) continue;
    for (const h of hits) {
      if (resolveMap?.textures?.[h.id]) {
        const spec = resolveMap.textures[h.id];
        if (typeof spec === "string" && noExt.startsWith("textures/items/")) continue;
        touchedVanillaBlocks.add(h.id);
      }
    }
  }

  for (const blockId of touchedVanillaBlocks) {
    const key = `block:${blockId}`;
    if (addedKeys.has(key)) continue;
    const rawSpec = resolveMap?.textures?.[blockId];
    if (!rawSpec) continue;

    const blockFaces: Partial<Record<FaceDir | "up_down" | "side", TextureSource>> = {};
    const overriddenPaths: string[] = [];
    const ownerRelPaths: string[] = [];

    const mapFace = (faceKey: string, relTex: string) => {
      const cleanRel = normalizeTexKey(relTex);
      const packHit = readTextureFromVfs(layeredVfs, cleanRel);
      const src: TextureSource | null = packHit
        ? packHit.source
        : resolveVanillaUrl(cleanRel)
          ? { kind: "url", url: resolveVanillaUrl(cleanRel) }
          : null;
      if (!src) return;
      if (packHit) {
        overriddenPaths.push(cleanRel);
        ownerRelPaths.push(packHit.path);
      }
      assignBlockFace(blockFaces, faceKey, src);
    };

    if (typeof rawSpec === "string") {
      mapFace("default", rawSpec);
    } else {
      for (const [fk, tp] of Object.entries(rawSpec)) {
        if (fk === "item") continue;
        mapFace(fk, tp);
      }
    }

    if (overriddenPaths.length === 0 || Object.keys(blockFaces).length === 0) continue;
    addedKeys.add(key);

    entries.push({
      key,
      id: blockId,
      displayName: resolveDisplayName("block", blockId, mergedLang, vanillaNames),
      kind: "block",
      status: "override",
      sourcePackName: findOwnerPackName(layers, ownerRelPaths),
      texturePaths: overriddenPaths,
      blockFaces,
    });
  }

  // 3b. Blocks declared in pack's blocks.json / terrain_texture.json (custom or fallback overrides)
  for (const [blockId, def] of Object.entries(blocksDef)) {
    const key = `block:${blockId}`;
    if (addedKeys.has(key) || !def.textures) continue;

    const blockFaces: Partial<Record<FaceDir | "up_down" | "side", TextureSource>> = {};
    const texPaths: string[] = [];
    const ownerRelPaths: string[] = [];

    const bindTerrainKey = (faceKey: string, terrainKey: string | undefined) => {
      if (!terrainKey) return;
      const tEntry = terrainData[terrainKey];
      const candidates = tEntry?.textures ? extractTexturePathsFromDef(tEntry.textures) : [];
      for (const c of candidates) {
        const hit = readTextureFromVfs(layeredVfs, c.path, c.overlayColor);
        if (hit) {
          texPaths.push(normalizeTexKey(hit.path));
          ownerRelPaths.push(hit.path);
          if (faceKey === "default") {
            blockFaces.up = hit.source;
            blockFaces.down = hit.source;
            blockFaces.north = hit.source;
            blockFaces.south = hit.source;
            blockFaces.east = hit.source;
            blockFaces.west = hit.source;
          } else if (
            faceKey === "up" ||
            faceKey === "down" ||
            faceKey === "north" ||
            faceKey === "south" ||
            faceKey === "east" ||
            faceKey === "west" ||
            faceKey === "side"
          ) {
            blockFaces[faceKey] = hit.source;
          }
          return;
        }
      }
    };

    if (typeof def.textures === "string") {
      bindTerrainKey("default", def.textures);
    } else {
      for (const [fk, tk] of Object.entries(def.textures)) {
        bindTerrainKey(fk, tk);
      }
    }

    if (Object.keys(blockFaces).length === 0) continue;
    addedKeys.add(key);
    const isVanilla = vanillaIconsSet.has(blockId) || vanillaBlocksSet.has(blockId);

    entries.push({
      key,
      id: blockId,
      displayName: resolveDisplayName("block", blockId, mergedLang, vanillaNames),
      kind: "block",
      status: isVanilla ? "override" : "custom",
      sourcePackName: findOwnerPackName(layers, ownerRelPaths),
      texturePaths: [...new Set(texPaths)],
      blockFaces,
    });
  }

  // 3c. Unmapped textures/blocks/*.png|tga files (exact vanilla direct-filename overrides vs state/part textures)
  const alreadyReferencedBlockTex = new Set<string>();
  for (const e of entries) {
    if (e.kind === "block") {
      for (const tp of e.texturePaths) alreadyReferencedBlockTex.add(tp);
    }
  }
  for (const bf of blockTextureFiles) {
    const noExt = normalizeTexKey(bf);
    if (alreadyReferencedBlockTex.has(noExt)) continue;
    const stem = noExt.replace(/^textures\/blocks\//, "").replace(/\//g, "_");
    const hit = readTextureFromVfs(layeredVfs, noExt);
    if (!hit) continue;

    const isExactVanillaBlock = vanillaIconsSet.has(stem) || vanillaBlocksSet.has(stem);
    if (isExactVanillaBlock) {
      const key = `block:${stem}`;
      if (addedKeys.has(key)) continue;
      addedKeys.add(key);
      entries.push({
        key,
        id: stem,
        displayName: resolveDisplayName("block", stem, mergedLang, vanillaNames),
        kind: "block",
        status: "override",
        sourcePackName: findOwnerPackName(layers, [hit.path]),
        texturePaths: [noExt],
        blockFaces: {
          up: hit.source,
          down: hit.source,
          north: hit.source,
          south: hit.source,
          east: hit.source,
          west: hit.source,
        },
      });
      continue;
    }

    const texKey = `texture:${noExt}`;
    if (addedKeys.has(texKey)) continue;
    addedKeys.add(texKey);
    const parentVanillaId = inferVanillaParent(stem, vanillaIdSet, resolveMap);
    const parentDisplayName = parentVanillaId
      ? resolveDisplayName("block", parentVanillaId, mergedLang, vanillaNames)
      : undefined;
    const state3d = parentVanillaId
      ? buildStateBlockFaces(stem, hit.source, parentVanillaId, resolveMap, layeredVfs, resolveVanillaUrl)
      : null;
    entries.push({
      key: texKey,
      id: stem,
      displayName: stem,
      kind: "texture",
      status: "state",
      sourcePackName: findOwnerPackName(layers, [hit.path]),
      texturePaths: [noExt],
      spriteSource: hit.source,
      parentVanillaId,
      parentDisplayName,
      textureGroup: "blocks",
      ...(state3d ? { blockFaces: state3d.blockFaces, stateTargetTexPath: state3d.stateTargetTexPath } : {}),
    });
  }

  // 4. Items (item_texture.json + textures/items/*)
  const referencedItemTex = new Set<string>();

  for (const [itemKey, itemDef] of Object.entries(itemTexData)) {
    const candidates = extractTexturePathsFromDef(itemDef.textures);
    for (const c of candidates) {
      const hit = readTextureFromVfs(layeredVfs, c.path);
      if (!hit) continue;
      const cleanRel = normalizeTexKey(hit.path);
      referencedItemTex.add(cleanRel);

      const vanillaHits = texPathToVanillaIds.get(cleanRel) || [];
      const hasCustomNs = itemKey.includes(":") && !itemKey.toLowerCase().startsWith("minecraft:");
      const targetIds =
        vanillaHits.length > 0
          ? vanillaHits.filter((h) => !vanillaBlocksSet.has(h.id)).map((h) => h.id)
          : [stripMc(itemKey)];

      for (const itemId of targetIds.length > 0 ? targetIds : [stripMc(itemKey)]) {
        const isVanilla = vanillaIconsSet.has(itemId);
        if (!isVanilla && !hasCustomNs && STATE_SUFFIX_RE.test(itemId)) {
          const parentVanillaId = inferVanillaParent(itemId, vanillaIdSet, resolveMap);
          if (parentVanillaId) {
            const texKey = `texture:${cleanRel}`;
            if (addedKeys.has(texKey)) continue;
            addedKeys.add(texKey);
            entries.push({
              key: texKey,
              id: itemId,
              displayName: itemId,
              kind: "texture",
              status: "state",
              sourcePackName: findOwnerPackName(layers, [hit.path, "textures/item_texture.json"]),
              texturePaths: [cleanRel],
              spriteSource: hit.source,
              parentVanillaId,
              parentDisplayName: resolveDisplayName("item", parentVanillaId, mergedLang, vanillaNames),
              textureGroup: "items",
            });
            continue;
          }
        }

        const key = `item:${itemId}`;
        if (addedKeys.has(key)) continue;
        addedKeys.add(key);
        entries.push({
          key,
          id: itemId,
          displayName: resolveDisplayName("item", itemId, mergedLang, vanillaNames),
          kind: "item",
          status: isVanilla ? "override" : "custom",
          sourcePackName: findOwnerPackName(layers, [hit.path, "textures/item_texture.json"]),
          texturePaths: [cleanRel],
          spriteSource: hit.source,
        });
      }
      break;
    }
  }

  for (const itf of itemTextureFiles) {
    const noExt = normalizeTexKey(itf);
    if (referencedItemTex.has(noExt)) continue;
    const hit = readTextureFromVfs(layeredVfs, noExt);
    if (!hit) continue;

    const vanillaHits = texPathToVanillaIds.get(noExt);
    const stem = noExt.replace(/^textures\/items\//, "").replace(/\//g, "_");
    const hasVanillaTarget =
      (vanillaHits && vanillaHits.length > 0) || vanillaIconsSet.has(stem);

    if (!hasVanillaTarget) {
      const texKey = `texture:${noExt}`;
      if (addedKeys.has(texKey)) continue;
      addedKeys.add(texKey);
      const parentVanillaId = inferVanillaParent(stem, vanillaIdSet, resolveMap);
      const parentDisplayName = parentVanillaId
        ? resolveDisplayName("item", parentVanillaId, mergedLang, vanillaNames)
        : undefined;
      entries.push({
        key: texKey,
        id: stem,
        displayName: stem,
        kind: "texture",
        status: "state",
        sourcePackName: findOwnerPackName(layers, [hit.path]),
        texturePaths: [noExt],
        spriteSource: hit.source,
        parentVanillaId,
        parentDisplayName,
        textureGroup: "items",
      });
      continue;
    }

    const targetIds =
      vanillaHits && vanillaHits.length > 0
        ? vanillaHits.map((h) => h.id)
        : [stem];

    for (const itemId of targetIds) {
      const key = `item:${itemId}`;
      if (addedKeys.has(key)) continue;
      addedKeys.add(key);
      const isVanilla = vanillaIconsSet.has(itemId);
      entries.push({
        key,
        id: itemId,
        displayName: resolveDisplayName("item", itemId, mergedLang, vanillaNames),
        kind: "item",
        status: isVanilla ? "override" : "custom",
        sourcePackName: findOwnerPackName(layers, [hit.path]),
        texturePaths: [noExt],
        spriteSource: hit.source,
      });
    }
  }

  // Fold state/baby/variant textures with a matched parentVanillaId into their normal parent entry's `variants`
  const parentByKey = new Map<string, PackPreviewEntry>();
  for (const e of entries) {
    if (e.kind !== "texture") {
      parentByKey.set(e.key, e);
    }
  }

  const foldedKeys = new Set<string>();
  const ensureVanillaParent = (
    parentKind: "block" | "item" | "entity",
    parentId: string,
    ownerPackName: string
  ): PackPreviewEntry => {
    const pKey = `${parentKind}:${parentId}`;
    const existing = parentByKey.get(pKey);
    if (existing) return existing;

    const synth: PackPreviewEntry = {
      key: pKey,
      id: parentId,
      displayName: resolveDisplayName(parentKind, parentId, mergedLang, vanillaNames),
      kind: parentKind,
      status: "override",
      sourcePackName: ownerPackName,
      texturePaths: [],
    };

    if (parentKind === "entity") {
      const canonicalRel = CANONICAL_VANILLA_ENTITY_TEXTURES[parentId]?.[0];
      const baseUrl = canonicalRel ? resolveVanillaUrl(canonicalRel) : "";
      if (baseUrl) {
        synth.overrideTextureAsset = { kind: "url", url: baseUrl };
        synth.texturePaths = [canonicalRel!];
      }
    } else if (parentKind === "item") {
      const spec = resolveMap?.textures?.[parentId];
      const itemRel = typeof spec === "string" ? spec : spec?.item;
      const baseUrl = itemRel ? resolveVanillaUrl(normalizeTexKey(itemRel)) : "";
      if (baseUrl) {
        synth.spriteSource = { kind: "url", url: baseUrl };
        synth.texturePaths = [normalizeTexKey(itemRel!)];
      }
    } else if (parentKind === "block") {
      const spec = resolveMap?.textures?.[parentId];
      if (spec) {
        const blockFaces: BlockFacesMap = {};
        if (typeof spec === "string") {
          const u = resolveVanillaUrl(normalizeTexKey(spec));
          if (u) assignBlockFace(blockFaces, "default", { kind: "url", url: u });
        } else {
          for (const [fk, tp] of Object.entries(spec)) {
            if (fk === "item") continue;
            const u = resolveVanillaUrl(normalizeTexKey(tp));
            if (u) assignBlockFace(blockFaces, fk, { kind: "url", url: u });
          }
        }
        if (Object.keys(blockFaces).length > 0) {
          synth.blockFaces = blockFaces;
        }
      }
    }

    parentByKey.set(pKey, synth);
    entries.push(synth);
    return synth;
  };

  for (const e of [...entries]) {
    if (e.kind !== "texture" || !e.parentVanillaId || !e.spriteSource) continue;
    const parentKind: "block" | "item" | "entity" =
      e.textureGroup === "entity" ? "entity" : e.textureGroup === "items" ? "item" : "block";
    const parent = ensureVanillaParent(parentKind, e.parentVanillaId, e.sourcePackName);
    const { key: varKeyRaw, label, isBaby } = formatPackVariantLabel(e.id, e.parentVanillaId);
    const variants = parent.variants || [];
    const texPath = e.texturePaths[0] || e.id;
    if (!variants.some((v) => v.texturePath === texPath)) {
      const uniqueKey = variants.some((v) => v.key === varKeyRaw) ? e.id : varKeyRaw;
      variants.push({
        key: uniqueKey,
        id: e.id,
        label,
        ...(isBaby ? { isBaby: true } : {}),
        texturePath: texPath,
        spriteSource: e.spriteSource,
        ...(e.blockFaces ? { blockFaces: e.blockFaces } : {}),
        ...(e.stateTargetTexPath ? { stateTargetTexPath: e.stateTargetTexPath } : {}),
        ...(parentKind === "entity" && isBaby ? { vanillaModelId: `${e.parentVanillaId}__baby` } : {}),
      });
      parent.variants = variants;
    }
    foldedKeys.add(e.key);
  }

  const finalEntries = entries.filter((e) => !foldedKeys.has(e.key));

  for (const e of finalEntries) {
    if (e.variants && e.variants.length > 1) {
      e.variants.sort((a, b) => {
        if (Boolean(a.isBaby) !== Boolean(b.isBaby)) return a.isBaby ? -1 : 1;
        return a.label.localeCompare(b.label, undefined, { numeric: true });
      });
    }
  }

  // Sort: custom Add-On first -> vanilla overrides -> remaining ungrouped textures
  const statusOrder: Record<PackEntryStatus, number> = { custom: 0, override: 1, state: 2 };
  const kindOrder: Record<PackEntryKind, number> = { entity: 0, block: 1, item: 2, texture: 3 };
  finalEntries.sort((a, b) => {
    if (a.status !== b.status) return statusOrder[a.status] - statusOrder[b.status];
    if (a.kind !== b.kind) return kindOrder[a.kind] - kindOrder[b.kind];
    return a.id.localeCompare(b.id);
  });

  const variantCount = finalEntries.reduce((sum, e) => sum + (e.variants?.length ?? 0), 0);

  return {
    entries: finalEntries,
    layeredVfs,
    counts: {
      total: finalEntries.length,
      override: finalEntries.filter((e) => e.status === "override").length,
      custom: finalEntries.filter((e) => e.status === "custom").length,
      state: finalEntries.filter((e) => e.status === "state").length,
      block: finalEntries.filter((e) => e.kind === "block").length,
      item: finalEntries.filter((e) => e.kind === "item").length,
      entity: finalEntries.filter((e) => e.kind === "entity").length,
      texture: finalEntries.filter((e) => e.kind === "texture").length,
      variantCount,
    },
  };
}
