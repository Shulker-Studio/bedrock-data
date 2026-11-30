import type {
  BlockPropertyDef,
  BlockStateVariantSpec,
  BlockStatesEntry,
  EntityFormVariantSpec,
  MetaSummary,
  OverlayManifest,
  PotionMetaEntry,
  ResolveMapDocument,
  Trims3dManifest,
  VariantsManifest,
} from "@shulker-studio/bedrock-schema";

export const DEFAULT_REPO = "Shulker-Studio/bedrock-data";

export type {
  BlockPropertyDef,
  BlockStateVariantSpec,
  BlockStatesEntry,
  EntityFormVariantSpec,
  MetaSummary,
  OverlayManifest,
  PotionMetaEntry,
  ResolveMapDocument,
  Trims3dManifest,
  VariantsManifest,
};
export type MetaLike = Partial<MetaSummary> & { imageDirs?: Record<string, string>; imageSizes?: number[] };

export interface Trims3dPalettes {
  key: [number, number, number][];
  palettes: Record<string, [number, number, number][]>;
}

export type CdnSourceKey = "jsdmirror" | "onmicrosoft" | "gcore" | "fastly" | "jsdelivr" | "raw";
export type LocaleKey = "zh_CN" | "zh_TW" | "en_US";
export type IconSize = "48" | "64" | "128" | "256";

export const CDN_SOURCES: Record<CdnSourceKey, { label: string; build: (repo: string, ref: string) => string }> = {
  jsdmirror: { label: "JSDMirror (国内加速)", build: (r, ref) => `https://cdn.jsdmirror.com/gh/${r}@${encodeURIComponent(ref)}` },
  onmicrosoft: { label: "渺软 CDN (国内公益)", build: (r, ref) => `https://jsd.onmicrosoft.cn/gh/${r}@${encodeURIComponent(ref)}` },
  gcore: { label: "jsDelivr (Gcore)", build: (r, ref) => `https://gcore.jsdelivr.net/gh/${r}@${encodeURIComponent(ref)}` },
  fastly: { label: "jsDelivr (Fastly)", build: (r, ref) => `https://fastly.jsdelivr.net/gh/${r}@${encodeURIComponent(ref)}` },
  jsdelivr: { label: "jsDelivr (官方)", build: (r, ref) => `https://cdn.jsdelivr.net/gh/${r}@${encodeURIComponent(ref)}` },
  raw: { label: "GitHub Raw (直连)", build: (r, ref) => `https://raw.githubusercontent.com/${r}/${encodeURIComponent(ref)}` },
};

export const FALLBACK_ORDER: CdnSourceKey[] = ["jsdmirror", "gcore", "jsdelivr", "onmicrosoft", "fastly", "raw"];

export function getUrlParams(): URLSearchParams {
  return new URLSearchParams(location.search);
}

export function detectRepo(params = getUrlParams()): string {
  const fromParam = params.get("repo");
  if (fromParam) return fromParam;
  if (location.hostname.endsWith(".github.io")) {
    const owner = location.hostname.replace(/\.github\.io$/, "");
    const seg = location.pathname.split("/").filter(Boolean)[0];
    if (owner && seg) return `${owner}/${seg}`;
  }
  return DEFAULT_REPO;
}

export function buildCdnBaseUrl(repo: string, ref: string, source: CdnSourceKey = "jsdmirror", customBase = ""): string {
  if (customBase) return customBase.replace(/\/+$/, "");
  return (CDN_SOURCES[source] || CDN_SOURCES.jsdmirror).build(repo, ref);
}

export function resolveUiBaseUrl(
  repo: string,
  source: CdnSourceKey = "jsdmirror",
  customBase = "",
  pinnedDataSha = ""
): string {
  if (customBase) return customBase.replace(/\/+$/, "");
  return buildCdnBaseUrl(repo, pinnedDataSha || "data", source, "");
}

/** 构造对外复制直链与示例代码用的干净数据根 URL（保留 `@data` 或显式版本 Tag，不混入临时短 hash）。 */
export function buildShareBaseUrl(opts: {
  repo: string;
  ref: string;
  source: CdnSourceKey;
  customBase?: string;
}): string {
  return buildCdnBaseUrl(opts.repo, opts.ref, opts.source, opts.customBase || "");
}

/** 构造对外复制直链与示例代码用的干净 `data` UI 根 URL。 */
export function buildShareUiBaseUrl(opts: {
  repo: string;
  source: CdnSourceKey;
  customBase?: string;
}): string {
  if (opts.customBase) return opts.customBase.replace(/\/+$/, "");
  return buildCdnBaseUrl(opts.repo, "data", opts.source, "");
}

const DATA_SHA_CACHE_TTL_MS = 5 * 60 * 1000;
const dataShaPending = new Map<string, Promise<string | null>>();

function readCachedDataSha(repo: string): string | null {
  try {
    const raw = sessionStorage.getItem(`bedrock-data:data-sha:${repo}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { sha?: unknown; ts?: unknown };
    if (
      typeof parsed?.sha === "string" &&
      typeof parsed?.ts === "number" &&
      Date.now() - parsed.ts < DATA_SHA_CACHE_TTL_MS
    ) {
      return parsed.sha;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeCachedDataSha(repo: string, sha: string): void {
  try {
    sessionStorage.setItem(
      `bedrock-data:data-sha:${repo}`,
      JSON.stringify({ sha, ts: Date.now() })
    );
  } catch {
    // ignore storage errors
  }
}

export function clearDataBranchShaCache(repo: string): void {
  dataShaPending.delete(repo);
  try {
    sessionStorage.removeItem(`bedrock-data:data-sha:${repo}`);
  } catch {
    // ignore storage errors
  }
}

/**
 * 查询 `data` 分支最新 7 位提交短 hash（带 5 分钟会话缓存与并发去重，失败静默返回 null 回退 `@data`）。
 */
export async function fetchDataBranchShortSha(
  repo: string,
  opts?: { force?: boolean }
): Promise<string | null> {
  if (opts?.force) {
    clearDataBranchShaCache(repo);
  } else {
    const cached = readCachedDataSha(repo);
    if (cached) return cached;
  }

  const inflight = dataShaPending.get(repo);
  if (inflight) return inflight;

  const task = (async (): Promise<string | null> => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2500);
    try {
      const res = await fetch(`https://api.github.com/repos/${repo}/commits/data`, {
        signal: ctrl.signal,
        headers: { Accept: "application/vnd.github+json" },
      });
      if (!res.ok) return null;
      const doc = (await res.json()) as { sha?: unknown };
      if (typeof doc?.sha !== "string" || !/^[0-9a-f]{7,40}$/i.test(doc.sha)) return null;
      const shortSha = doc.sha.slice(0, 7).toLowerCase();
      writeCachedDataSha(repo, shortSha);
      return shortSha;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      dataShaPending.delete(repo);
    }
  })();

  dataShaPending.set(repo, task);
  return task;
}

export function buildPreservedQuery(overrides: Record<string, string | null | undefined> = {}, params = getUrlParams()): string {
  const next = new URLSearchParams();
  for (const k of ["base", "repo", "ref", "source", "locale", "size"]) {
    if (params.has(k)) next.set(k, params.get(k)!);
  }
  for (const [k, v] of Object.entries(overrides)) {
    if (v === null || v === undefined || v === "") next.delete(k);
    else next.set(k, v);
  }
  const qs = next.toString();
  return qs ? `?${qs}` : "";
}

export async function fetchJsonStrict<T = unknown>(url: string, timeoutMs = 8000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchJsonOptional<T = unknown>(url: string, timeoutMs = 6000): Promise<T | null> {
  try {
    return await fetchJsonStrict<T>(url, timeoutMs);
  } catch {
    return null;
  }
}

export async function loadWithFallback<T>(opts: {
  repo: string;
  ref: string;
  source: CdnSourceKey;
  customBase?: string;
  loader: (base: string, source: CdnSourceKey) => Promise<T | null>;
}): Promise<{ base: string; source: CdnSourceKey; result: T }> {
  const sources: CdnSourceKey[] = opts.customBase
    ? [opts.source]
    : [opts.source, ...FALLBACK_ORDER.filter((s) => s !== opts.source)];
  let lastErr: unknown = null;
  for (const src of sources) {
    const base = buildCdnBaseUrl(opts.repo, opts.ref, src, opts.customBase || "");
    try {
      const result = await opts.loader(base, src);
      if (result !== null && result !== undefined) {
        return { base, source: src, result };
      }
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("All CDN sources failed");
}

export async function fetchRepoTags(repo: string, currentRef: string): Promise<string[]> {
  const baseSet = new Set<string>(["data"]);
  if (currentRef) baseSet.add(currentRef);
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/tags?per_page=30`);
    if (!res.ok) return [...baseSet];
    const tags = await res.json();
    if (!Array.isArray(tags)) return [...baseSet];
    for (const t of tags) {
      if (t?.name) baseSet.add(t.name);
    }
    return [...baseSet];
  } catch {
    return [...baseSet];
  }
}

export function formatHex(hex?: string): string {
  if (!hex) return "";
  const s = String(hex).trim();
  return s.startsWith("-") ? `-0x${s.slice(1)}` : `0x${s}`;
}

export function formatInt16Hex(id?: string | number): string {
  const n = Number(id);
  if (!Number.isInteger(n) || n >= 0) return "";
  return "0x" + (n & 0xffff).toString(16).toUpperCase().padStart(4, "0");
}

export interface ResolveIndex {
  map: ResolveMapDocument;
  icons: Set<string>;
  blocks: Set<string>;
  entities: Set<string>;
}

/**
 * 数据分支路径真相源。`schemaVersion: 1` 的 data 分支通过 `meta.json` 的 `paths` 自描述资源位置；
 * 历史扁平布局（无 `paths`）在此降级为等价路径，页面与组件只读本接口，不再各自拼路径。
 */
export interface DataPaths {
  schemaVersion: number;
  icons: Record<string, string>;
  locales: Record<LocaleKey, string>;
  resolveMap: string;
  recipes: string;
  variants: string;
  renderHashes: string;
  textures: string;
  overlays: string;
  trims3d: string;
  models: { blocks: string; entities: string };
  sdk: Record<string, string>;
}

const LEGACY_ICON_DIRS: Record<string, string> = {
  "48": "images_48",
  "64": "images_64",
  "128": "images_128",
  "256": "images_256",
};

const LEGACY_DATA_PATHS: DataPaths = {
  schemaVersion: 0,
  icons: LEGACY_ICON_DIRS,
  locales: { zh_CN: "zh_CN.json", zh_TW: "zh_TW.json", en_US: "en_US.json" },
  resolveMap: "resolve-map.json",
  recipes: "recipes.json",
  variants: "data/variants.json",
  renderHashes: "render-hashes.json",
  textures: "textures",
  overlays: "overlays",
  trims3d: "overlays/trims3d",
  models: { blocks: "models/blocks", entities: "models/entities" },
  // 旧扁平 data 分支（schemaVersion 缺省）的根目录文件名，仅用于回退，新布局一律走 meta.paths
  sdk: {
    resolver: "resolver.js",
    durability: "durability.js",
    codec: "codec.js",
    ui: "mc-ui.js",
    overlaysCss: "mc-overlays.css",
    renderer: "renderer.js",
  },
};

function isDataPaths(input: unknown): input is DataPaths {
  return Boolean(
    input &&
      typeof input === "object" &&
      "icons" in input &&
      "locales" in input &&
      "resolveMap" in input &&
      !("paths" in input)
  );
}

/** 将 `meta.json`（新或旧布局）或已解析的 `DataPaths` 归一为统一的 `DataPaths`。 */
export function resolveDataPaths(meta: MetaLike | DataPaths | null | undefined): DataPaths {
  if (isDataPaths(meta)) return meta;
  const legacyIcons =
    meta?.imageDirs && typeof meta.imageDirs === "object" ? meta.imageDirs : LEGACY_ICON_DIRS;
  const legacy: DataPaths = {
    ...LEGACY_DATA_PATHS,
    icons: { ...LEGACY_ICON_DIRS, ...legacyIcons },
  };
  const v1 = meta?.paths;
  if (!v1 || typeof v1 !== "object") return legacy;
  return {
    schemaVersion: Number(meta?.schemaVersion) || 1,
    icons: { ...legacy.icons, ...(v1.icons || {}) },
    locales: { ...legacy.locales, ...(v1.locales || {}) },
    resolveMap: v1.resolveMap || legacy.resolveMap,
    recipes: v1.recipes || legacy.recipes,
    variants: v1.variants || legacy.variants,
    renderHashes: v1.renderHashes || legacy.renderHashes,
    textures: v1.textures || legacy.textures,
    overlays: v1.overlays || legacy.overlays,
    trims3d: v1.trims3d || legacy.trims3d,
    models: {
      blocks: v1.models?.blocks || legacy.models.blocks,
      entities: v1.models?.entities || legacy.models.entities,
    },
    sdk: { ...legacy.sdk, ...(v1.sdk || {}) },
  };
}

/** 某一档分辨率的图标目录（相对数据根），如 `icons/128`。 */
export function iconDirFor(meta: MetaLike | DataPaths | null | undefined, size: IconSize | string = "128"): string {
  const paths = resolveDataPaths(meta);
  return paths.icons[String(size)] || "icons/" + size;
}

/** 拼接数据根地址与 `DataPaths` 相对路径。 */
export function dataPathUrl(base: string, rel: string): string {
  const b = (base || "").replace(/\/+$/, "");
  const r = (rel || "").replace(/^\/+/, "");
  return r ? `${b}/${r}` : b;
}

export interface Trims3dBundle {
  manifest: Trims3dManifest;
  palettes: Trims3dPalettes | null;
  /** `overlays/trims3d` 的绝对 URL，用于拼接 armor/patterns/palettes 资源 */
  baseUrl: string;
}

/** 从数据分支的 `paths.trims3d` 加载 3D 盔甲工坊素材清单与调色板（保证与数据同一 CDN 源）。 */
export async function loadTrims3dAssets(
  base: string,
  paths: DataPaths,
  timeoutMs = 10000
): Promise<Trims3dBundle> {
  const baseUrl = dataPathUrl(base, paths.trims3d);
  const manifest = await fetchJsonStrict<Trims3dManifest>(`${baseUrl}/manifest.json`, timeoutMs);
  const palettes = manifest?.palettesJson
    ? await fetchJsonStrict<Trims3dPalettes>(`${baseUrl}/${manifest.palettesJson}`, timeoutMs)
    : null;
  return { manifest, palettes, baseUrl };
}

export interface LegacyResolveHit {
  category: "item" | "block" | "entity";
  target: string;
  via: string;
  input: string;
  cleanId: string;
  dataKey: string;
}

export interface LegacyRef {
  /** Legacy ID without namespace prefix, e.g. `wool` or `totem` */
  id: string;
  /** Optional legacy aux/data value, e.g. `"14"` */
  data?: string;
  /** Compact display & copy string, e.g. `wool:14` or `totem` */
  label: string;
}

const POTION_LEGACY_PARENTS = new Set([
  "potion",
  "splash_potion",
  "lingering_potion",
  "arrow",
  "tipped_arrow",
]);

/**
 * Builds a reverse lookup from flattened Bedrock namespace (e.g. `red_wool`, `bone_meal`, `totem_of_undying`)
 * to all of its legacy Bedrock IDs and `id:data` values from `resolve-map.json`.
 */
export function buildLegacyReverseIndex(resolveMap: ResolveMapDocument | null | undefined): Map<string, LegacyRef[]> {
  const rev = new Map<string, LegacyRef[]>();
  if (!resolveMap) return rev;

  const push = (target: string, ref: LegacyRef) => {
    let list = rev.get(target);
    if (!list) {
      list = [];
      rev.set(target, list);
    }
    if (!list.some((x) => x.label === ref.label)) {
      list.push(ref);
    }
  };

  // 1. Legacy `id:data` pairs from `resolveMap.aux`
  const auxParents = new Set<string>();
  for (const [parent, dvMap] of Object.entries<Record<string, string>>(resolveMap.aux || {})) {
    auxParents.add(parent);
    if (POTION_LEGACY_PARENTS.has(parent)) continue;
    for (const [dv, target] of Object.entries(dvMap || {})) {
      if (!target || target === parent) continue;
      push(target, { id: parent, data: dv, label: `${parent}:${dv}` });
    }
  }

  // 2. Direct legacy renamed IDs from `resolveMap.aliases` (skip parents already listed as `parent:0` in aux)
  for (const [alias, target] of Object.entries<string>(resolveMap.aliases || {})) {
    if (!target || alias === target || auxParents.has(alias)) continue;
    push(target, { id: alias, label: alias });
  }

  return rev;
}

export function resolveLegacyQuery(idx: ResolveIndex | null, rawQuery: string): LegacyResolveHit | null {
  if (!idx || !rawQuery) return null;
  let clean = rawQuery.trim().toLowerCase().replace(/^minecraft:/, "");
  let dataKey: string | null = null;
  const m = clean.match(/^([a-z0-9_]+)[:\s]+(-?\d+)$/);
  if (m) {
    clean = m[1];
    dataKey = m[2];
  } else if (!/^[a-z0-9_]+$/.test(clean)) {
    return null;
  }
  const { map, icons, blocks, entities } = idx;
  const pick = (cand?: string): { category: "item" | "block" | "entity"; target: string } | null => {
    if (!cand) return null;
    if (icons.has(cand)) return { category: "item", target: cand };
    if (blocks.has(cand)) return { category: "block", target: cand };
    if (entities.has(cand)) return { category: "entity", target: cand };
    return null;
  };
  let hit: { category: "item" | "block" | "entity"; target: string } | null = null;
  let via = "";
  if (dataKey !== null) {
    const auxTarget = map.aux?.[clean]?.[dataKey] || map.aux?.[map.aliases?.[clean]]?.[dataKey];
    if (auxTarget) {
      hit = pick(auxTarget) || pick(map.aliases?.[auxTarget]);
      via = `旧版/数据值映射 (${clean}:${dataKey})`;
    }
    if (!hit) {
      hit = pick(clean) || pick(map.aliases?.[clean]);
      if (hit) via = `忽略数据值回退 (${clean}:${dataKey})`;
    }
  } else if (map.aliases?.[clean]) {
    hit = pick(map.aliases[clean]);
    via = `旧版改名别名 (${clean} → ${map.aliases[clean]})`;
  }
  if (!hit) return null;
  return { ...hit, via, input: rawQuery.trim(), cleanId: clean, dataKey: dataKey ?? "0" };
}

export function iconUrlFor(
  base: string,
  meta: MetaLike | DataPaths | null | undefined,
  resolveIndex: ResolveIndex | null,
  cat: "item" | "block" | "entity",
  ns: string,
  size: IconSize = "128"
): string {
  const dir = iconDirFor(meta, size);
  const enc = encodeURIComponent(ns);
  const b = base.replace(/\/+$/, "");
  if (cat === "entity") return `${b}/${dir}/entity/${enc}.png`;
  if (cat === "block" && resolveIndex?.blocks.has(ns)) return `${b}/${dir}/block/${enc}.png`;
  return `${b}/${dir}/${enc}.png`;
}

export function effectIconUrlFor(
  uiBase: string,
  resolveMap: ResolveMapDocument | null | undefined,
  ns: string
): string {
  const ui = resolveMap?.overlays?.ui;
  if (!ui) return "";
  const canonical = ui.effectAliases?.[ns] || ns;
  if (!Array.isArray(ui.effects) || !ui.effects.includes(canonical)) return "";
  return `${uiBase.replace(/\/+$/, "")}/${ui.effectsDir}/${encodeURIComponent(canonical)}.png`;
}

export function buildGithubIssueUrl(
  repo: string,
  opts: { title: string; body: string; labels?: string[] }
): string {
  const u = new URL(`https://github.com/${repo}/issues/new`);
  if (opts.title) u.searchParams.set("title", opts.title);
  if (opts.body) u.searchParams.set("body", opts.body);
  if (opts.labels && opts.labels.length > 0) u.searchParams.set("labels", opts.labels.join(","));
  return u.toString();
}

export interface TextureFaceEntry {
  key: string;
  label: string;
  path: string;
  isEntitySheet?: boolean;
}

const ENTITY_MODEL_TEXTURE_FALLBACKS: Record<string, string> = {
  player_head: "textures/entity/steve",
  skull: "textures/entity/skeleton/skeleton",
  skeleton_skull: "textures/entity/skeleton/skeleton",
  wither_skeleton_skull: "textures/entity/skeleton/wither_skeleton",
  zombie_head: "textures/entity/zombie/zombie",
  creeper_head: "textures/entity/creeper/creeper",
  dragon_head: "textures/entity/dragon/dragon",
  piglin_head: "textures/entity/piglin/piglin",
  shield: "textures/entity/shield",
  banner: "textures/entity/banner/banner_base",
  standing_banner: "textures/entity/banner/banner_base",
  wall_banner: "textures/entity/banner/banner_base",
};

const TEXTURE_FACE_LABELS: Record<string, string> = {
  item: "物品",
  block: "方块",
  front: "正面",
  back: "背面",
  up_down: "顶/底面",
  up: "顶面",
  down: "底面",
  side: "侧面",
  pot: "盆栽",
  north: "正面",
  south: "南面",
  east: "东面",
  west: "西面",
};

const TEXTURE_FACE_ORDER = ["item", "front", "up", "up_down", "back", "side", "down", "north", "south", "east", "west", "pot", "block"];

/**
 * Returns official Bedrock resource-pack texture path(s) (e.g. `textures/items/compass_item`
 * or per-face paths for multi-face blocks) from `resolve-map.json`.
 */
export function getResourceTexturePaths(
  resolveIndexOrMap: ResolveIndex | ResolveMapDocument | null | undefined,
  ns: string
): TextureFaceEntry[] {
  const map = resolveIndexOrMap
    ? "map" in resolveIndexOrMap
      ? resolveIndexOrMap.map
      : resolveIndexOrMap
    : undefined;
  const textures = map?.textures;
  if (!textures || !ns) return [];
  const clean = String(ns).replace(/^minecraft:/, "");
  const aliasTarget = map?.aliases?.[clean];
  const raw = textures[clean] ?? (aliasTarget ? textures[aliasTarget] : undefined);
  if (!raw) {
    const entityFallback =
      ENTITY_MODEL_TEXTURE_FALLBACKS[clean] ??
      (aliasTarget ? ENTITY_MODEL_TEXTURE_FALLBACKS[aliasTarget] : undefined);
    if (entityFallback) {
      return [{ key: "entity", label: "实体贴图", path: entityFallback, isEntitySheet: true }];
    }
    return [];
  }
  if (typeof raw === "string") {
    return [{ key: "default", label: "", path: raw }];
  }
  const keys = Object.keys(raw).sort((a, b) => {
    const ia = TEXTURE_FACE_ORDER.indexOf(a);
    const ib = TEXTURE_FACE_ORDER.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
  return keys.map((k) => ({
    key: k,
    label: TEXTURE_FACE_LABELS[k] || k,
    path: raw[k],
  }));
}

export function normalizeResourceTexturePath(rawPath: string): string {
  return String(rawPath || "")
    .trim()
    .replace(/^\/+/, "")
    .replace(/\.(png|tga)$/i, "");
}

/**
 * Resolves a Bedrock resource-pack path (e.g. `textures/blocks/furnace_front_off`)
 * to its authentic 2D vanilla PNG URL, with automatic fallback to `Mojang/bedrock-samples@main`.
 */
export function buildResourceTextureUrls(
  rawPath: string,
  dataBase: string,
  source: CdnSourceKey = "jsdmirror"
): { primary: string; fallback: string } {
  const clean = normalizeResourceTexturePath(rawPath);
  if (!clean || /^https?:\/\//i.test(clean) || clean.includes("..")) {
    return { primary: "", fallback: "" };
  }
  const encoded = clean.split("/").map(encodeURIComponent).join("/");
  const base = (dataBase || "").replace(/\/+$/, "");
  const primary = base ? `${base}/${encoded}.png` : "";
  const samplesBase = buildCdnBaseUrl("Mojang/bedrock-samples", "main", source, "");
  const fallback = `${samplesBase}/resource_pack/${encoded}.png`;
  return { primary: primary || fallback, fallback: primary ? fallback : "" };
}

/**
 * Builds an absolute public CDN URL for a rendered `bedrock-data` icon (`images_<size>/<ns>.png`),
 * safe to embed directly into Bedrock form code even when previewing against local `/data`.
 */
export function buildPublicIconUrl(
  opts: { repo: string; ref: string; source: CdnSourceKey; customBase?: string; meta?: MetaLike | DataPaths | null },
  ns: string,
  size: IconSize = "128"
): string {
  const custom = (opts.customBase || "").trim().replace(/\/+$/, "");
  const useCustom = /^https?:\/\/(?!localhost\b|127\.0\.0\.1\b)/i.test(custom);
  const base = useCustom
    ? custom
    : buildCdnBaseUrl(opts.repo, opts.ref, opts.source, "");
  return `${base}/${iconDirFor(opts.meta, size)}/${encodeURIComponent(ns)}.png`;
}

export async function copyText(text: string, onToast?: (msg: string) => void): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    onToast?.(`已复制: ${text.length > 52 ? text.slice(0, 52) + "..." : text}`);
  } catch {
    onToast?.(text.slice(0, 80));
  }
}
