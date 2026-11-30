import type {
  Entity3DModel,
  FaceDir,
  ResolveMapDocument,
  TextureSource,
} from "../schema/index.ts";
import { parseJsonWithComments } from "./jsonc.ts";
import { compositeOverlayTga, decodeTga } from "./image/tga.ts";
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

export type PackEntryKind = "block" | "item" | "entity";
export type PackEntryStatus = "override" | "custom";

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
}

export interface PackAnalysisResult {
  entries: PackPreviewEntry[];
  layeredVfs: LayeredPackFileSystem;
  counts: {
    total: number;
    override: number;
    custom: number;
    block: number;
    item: number;
    entity: number;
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
  options: { overlayColor?: string } = {}
): TextureSource {
  if (format === "png") {
    return {
      kind: "png-data-url",
      dataUrl: `data:image/png;base64,${bytesToBase64(bytes)}`,
    };
  }
  let decoded = decodeTga(bytes);
  if (options.overlayColor) {
    decoded = compositeOverlayTga(decoded, options.overlayColor);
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
  const preferTga = Boolean(overlayColor) || clean.includes("leaves") || clean.includes("grass_side");
  const exts: Array<"png" | "tga"> = preferTga ? ["tga", "png"] : ["png", "tga"];
  for (const ext of exts) {
    const full = `${clean}.${ext}`;
    const bytes = vfs.readBinary(full);
    if (bytes) {
      return {
        path: full,
        source: binaryToTextureSource(bytes, ext, { overlayColor }),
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
        : [`entity.${id}.name`, `entity.minecraft:${id}.name`];
  for (const k of candidates) {
    const hit = langMap.get(k);
    if (hit) return hit;
  }
  return vanillaNames[id] || id;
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
      counts: { total: 0, override: 0, custom: 0, block: 0, item: 0, entity: 0 },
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
  for (const tf of entityTextureFiles) {
    const noExt = normalizeTexKey(tf);
    if (usedEntityTexPaths.has(noExt)) continue;
    const relAfterEntity = noExt.replace(/^textures\/entity\//, "");
    const segs = relAfterEntity.split("/");
    const candidateNames = [
      segs[segs.length - 1],
      segs[0],
      segs[0]?.replace(/_v2$/, ""),
    ].filter(Boolean);

    const matchedVanilla = candidateNames.find((c) => vanillaEntitiesSet.has(c));
    if (!matchedVanilla) continue;
    const key = `entity:${matchedVanilla}`;
    if (addedKeys.has(key)) continue;
    const hit = readTextureFromVfs(layeredVfs, noExt);
    if (!hit) continue;

    addedKeys.add(key);
    entries.push({
      key,
      id: matchedVanilla,
      displayName: resolveDisplayName("entity", matchedVanilla, mergedLang, vanillaNames),
      kind: "entity",
      status: "override",
      sourcePackName: findOwnerPackName(layers, [hit.path]),
      texturePaths: [noExt],
      overrideTextureAsset: hit.source,
      overrideTexturePath: hit.path,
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
      if (faceKey === "default") {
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

  // 3c. Unmapped textures/blocks/*.png|tga files (standalone custom or direct-filename overrides)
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
    const key = `block:${stem}`;
    if (addedKeys.has(key)) continue;
    const hit = readTextureFromVfs(layeredVfs, noExt);
    if (!hit) continue;

    addedKeys.add(key);
    const isVanilla = vanillaIconsSet.has(stem) || vanillaBlocksSet.has(stem);
    entries.push({
      key,
      id: stem,
      displayName: resolveDisplayName("block", stem, mergedLang, vanillaNames),
      kind: "block",
      status: isVanilla ? "override" : "custom",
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
      const targetIds =
        vanillaHits.length > 0
          ? vanillaHits.filter((h) => !vanillaBlocksSet.has(h.id)).map((h) => h.id)
          : [stripMc(itemKey)];

      for (const itemId of targetIds.length > 0 ? targetIds : [stripMc(itemKey)]) {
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

  // Sort: custom Add-On items/entities/blocks first or alphabetical by kind + status + id
  const kindOrder: Record<PackEntryKind, number> = { entity: 0, block: 1, item: 2 };
  entries.sort((a, b) => {
    if (a.status !== b.status) return a.status === "custom" ? -1 : 1;
    if (a.kind !== b.kind) return kindOrder[a.kind] - kindOrder[b.kind];
    return a.id.localeCompare(b.id);
  });

  return {
    entries,
    layeredVfs,
    counts: {
      total: entries.length,
      override: entries.filter((e) => e.status === "override").length,
      custom: entries.filter((e) => e.status === "custom").length,
      block: entries.filter((e) => e.kind === "block").length,
      item: entries.filter((e) => e.kind === "item").length,
      entity: entries.filter((e) => e.kind === "entity").length,
    },
  };
}
