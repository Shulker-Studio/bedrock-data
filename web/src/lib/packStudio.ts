import { unzipSync, zipSync } from "fflate";
import type { Block3DModel, Entity3DModel, TextureSource } from "@shulker-studio/bedrock-schema";
import {
  type LayeredPackFileSystem,
  type MemoryPackBuildResult,
  type PackPreviewEntry,
  type PackVariantOption,
  type ParsedPackManifest,
  binaryToTextureSource,
  buildMemoryPackFromFiles,
  normalizeVfsPath,
  splitMcaddonPackRoots,
} from "@shulker-studio/bedrock-pack-parser/browser";
import {
  TextureCache,
  createOffscreenRenderer,
  createStandardCubeModel,
  renderSceneToPngs,
} from "@shulker-studio/bedrock-renderer";
import {
  type CdnSourceKey,
  type MetaLike,
  buildResourceTextureUrls,
  dataPathUrl,
  fetchJsonOptional,
  resolveDataPaths,
} from "./cdn";

export interface LoadedPackLayer {
  id: string;
  name: string;
  fileName: string;
  build: MemoryPackBuildResult;
  manifest: ParsedPackManifest | null;
}

export interface PackRenderContext {
  dataBase: string;
  meta: MetaLike | null;
  source: CdnSourceKey;
  layeredVfs: LayeredPackFileSystem;
}

function makeLayerId(): string {
  return `pack_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Unzips a user-selected `.mcpack` / `.zip` / `.mcaddon` file in memory via `fflate`
 * without uploading anything to a server.
 */
export async function extractUploadedPack(file: File): Promise<LoadedPackLayer[]> {
  const buf = new Uint8Array(await file.arrayBuffer());
  const rawEntries = unzipSync(buf);
  const files: Record<string, Uint8Array> = {};
  for (const [k, v] of Object.entries(rawEntries)) {
    if (k.endsWith("/")) continue;
    files[k] = v;
  }

  const isAddon = file.name.toLowerCase().endsWith(".mcaddon");
  const roots = isAddon ? splitMcaddonPackRoots(files) : [undefined];
  const layers: LoadedPackLayer[] = [];

  for (let i = 0; i < roots.length; i++) {
    const rootPrefix = roots[i];
    const build = buildMemoryPackFromFiles(files, rootPrefix);
    if (build.fileCount === 0) continue;
    const suffix = roots.length > 1 && rootPrefix ? ` (${rootPrefix})` : "";
    const displayName = build.manifest?.name || file.name.replace(/\.(mcpack|zip|mcaddon)$/i, "");
    layers.push({
      id: makeLayerId(),
      name: `${displayName}${suffix}`,
      fileName: file.name,
      build,
      manifest: build.manifest,
    });
  }

  if (layers.length === 0) {
    const fallback = buildMemoryPackFromFiles(files);
    layers.push({
      id: makeLayerId(),
      name: fallback.manifest?.name || file.name.replace(/\.(mcpack|zip|mcaddon)$/i, ""),
      fileName: file.name,
      build: fallback,
      manifest: fallback.manifest,
    });
  }

  return layers;
}

function resolveRemoteTextureUrl(rawUrl: string, ctx: PackRenderContext): string {
  const clean = String(rawUrl || "").trim();
  if (/^(https?:|data:|\/)/i.test(clean)) return clean;
  return dataPathUrl(ctx.dataBase, clean);
}

function tryOverrideTextureSource(
  rawPathOrUrl: string,
  ctx: PackRenderContext
): TextureSource {
  const norm = normalizeVfsPath(rawPathOrUrl).replace(/\.(png|tga)$/i, "");
  const preferTga =
    norm.includes("entity/sheep/sheep") || norm.includes("leaves") || norm.includes("grass_side");
  const exts: Array<"png" | "tga"> = preferTga ? ["tga", "png"] : ["png", "tga"];
  for (const ext of exts) {
    const candidate = `${norm}.${ext}`;
    const bytes = ctx.layeredVfs.readBinary(candidate);
    if (bytes) {
      return binaryToTextureSource(bytes, ext, { relPath: norm });
    }
  }
  if (/^(https?:|data:|\/)/i.test(rawPathOrUrl)) {
    return { kind: "url", url: rawPathOrUrl };
  }
  const built = buildResourceTextureUrls(norm, ctx.dataBase, ctx.source);
  return { kind: "url", url: built.primary || resolveRemoteTextureUrl(rawPathOrUrl, ctx) };
}

async function maybeCompositeSheepPngSource(src: TextureSource): Promise<TextureSource> {
  if (src.kind !== "png-data-url") return src;
  const el = await loadTextureToElement(src);
  const w = el.width || 64;
  const h = el.height || 64;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return src;
  ctx.drawImage(el, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Check upper half (skin/face region) for transparent pixels with preserved RGB (Bedrock dye-mask)
  let needsComposite = false;
  const halfLen = Math.floor(h / 2) * w * 4;
  for (let i = 0; i < halfLen; i += 4) {
    if (data[i + 3] === 0 && (data[i] > 0 || data[i + 1] > 0 || data[i + 2] > 0)) {
      needsComposite = true;
      break;
    }
  }
  if (!needsComposite) return src;

  const fr = 0xf2 / 255;
  for (let i = 0; i < data.length; i += 4) {
    const t = data[i + 3] / 255;
    data[i] = Math.min(255, Math.round(data[i] * (1 - t + t * fr)));
    data[i + 1] = Math.min(255, Math.round(data[i + 1] * (1 - t + t * fr)));
    data[i + 2] = Math.min(255, Math.round(data[i + 2] * (1 - t + t * fr)));
    data[i + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);
  return { kind: "png-data-url", dataUrl: canvas.toDataURL("image/png") };
}

function rewriteVanillaBlockModelWithPack(
  model: Block3DModel,
  ctx: PackRenderContext
): Block3DModel {
  const textures: Record<string, TextureSource> = {};
  for (const [k, src] of Object.entries(model.textures || {})) {
    if (src.kind === "url") {
      textures[k] = tryOverrideTextureSource(src.url, ctx);
    } else {
      textures[k] = src;
    }
  }
  return { ...model, textures };
}

function rewriteVanillaEntityModelWithPack(
  model: Entity3DModel,
  overrideTex: TextureSource,
  ctx: PackRenderContext
): Entity3DModel {
  const rewriteBlock = (b: Block3DModel): Block3DModel => rewriteVanillaBlockModelWithPack(b, ctx);
  return {
    ...model,
    textureAsset: overrideTex,
    overlayTextureAsset:
      model.overlayTextureAsset?.kind === "url"
        ? tryOverrideTextureSource(model.overlayTextureAsset.url, ctx)
        : model.overlayTextureAsset,
    cargoBlock: model.cargoBlock ? rewriteBlock(model.cargoBlock) : undefined,
  };
}

function buildCubeFromBlockFaces(
  id: string,
  blockFaces: NonNullable<PackPreviewEntry["blockFaces"]>
): Block3DModel {
  const firstFace = Object.values(blockFaces)[0]!;
  const up = blockFaces.up ?? blockFaces.up_down ?? firstFace;
  const down = blockFaces.down ?? blockFaces.up_down ?? up;
  const side = blockFaces.side ?? firstFace;
  const north = blockFaces.north ?? side;
  const south = blockFaces.south ?? side;
  const east = blockFaces.east ?? side;
  const west = blockFaces.west ?? side;

  const cube = createStandardCubeModel(id, {
    up: "__up__",
    down: "__down__",
    north: "__north__",
    south: "__south__",
    east: "__east__",
    west: "__west__",
  });

  cube.textures = {
    __up__: up,
    __down__: down,
    __north__: north,
    __south__: south,
    __east__: east,
    __west__: west,
  };
  return cube;
}

const TEXTURE_STATE_SUFFIX_RE =
  /_(?:off|on|lit|unlit|closed|open|honey|powered|unpowered|inverted|active|inactive|bloom|triggered|ejecting|occupied|empty|full|normal|stage_\d+|level_\d+|age_\d+|phase_\d+)$/;

function stripStateSuffixForModelMatch(stem: string): string {
  let cur = stem.toLowerCase();
  for (let i = 0; i < 2; i++) {
    const next = cur.replace(TEXTURE_STATE_SUFFIX_RE, "");
    if (!next || next === cur) break;
    cur = next;
  }
  return cur;
}

function substituteStateTextureOnBlockModel(
  model: Block3DModel,
  entry: PackPreviewEntry,
  stateSource: TextureSource
): Block3DModel | null {
  const texEntries = Object.entries(model.textures || {});
  if (texEntries.length === 0) return null;

  const targetNorm = entry.stateTargetTexPath ? normalizeVfsPath(entry.stateTargetTexPath).toLowerCase() : "";
  const entryStem = entry.id.toLowerCase();
  const entryStripped = stripStateSuffixForModelMatch(entryStem);
  const nextTextures: Record<string, TextureSource> = { ...model.textures };
  let replaced = 0;

  for (const [k] of texEntries) {
    const normKey = normalizeVfsPath(k).replace(/\.(png|tga)$/i, "").toLowerCase();
    const keyStem = normKey.replace(/^textures\/blocks\//, "");
    const match =
      (targetNorm && normKey === targetNorm) ||
      texEntries.length === 1 ||
      entryStem.startsWith(`${keyStem}_`) ||
      entryStripped === stripStateSuffixForModelMatch(keyStem);
    if (match) {
      nextTextures[k] = stateSource;
      replaced++;
    }
  }

  if (replaced === 0) return null;
  return { ...model, id: entry.id, textures: nextTextures };
}

/**
 * Resolves a `PackPreviewEntry` into a Three.js-renderable `Block3DModel` or `Entity3DModel`.
 */
export async function resolveEntrySceneModel(
  entry: PackPreviewEntry,
  ctx: PackRenderContext
): Promise<Block3DModel | Entity3DModel | null> {
  if (entry.entityModel) {
    return entry.entityModel;
  }

  const paths = resolveDataPaths(ctx.meta);

  if (entry.kind === "entity" && entry.overrideTextureAsset && ctx.dataBase) {
    const entityUrl = dataPathUrl(
      ctx.dataBase,
      `${paths.models.entities}/${encodeURIComponent(entry.id)}.json`
    );
    const vanillaModel = await fetchJsonOptional<Entity3DModel>(entityUrl);
    if (vanillaModel && vanillaModel.type === "entity3d") {
      const texAsset =
        entry.id === "sheep"
          ? await maybeCompositeSheepPngSource(entry.overrideTextureAsset)
          : entry.overrideTextureAsset;
      return rewriteVanillaEntityModelWithPack(vanillaModel, texAsset, ctx);
    }
    return null;
  }

  if (entry.kind === "texture" && entry.textureGroup === "blocks" && entry.spriteSource) {
    if (entry.parentVanillaId && ctx.dataBase) {
      const blockUrl = dataPathUrl(
        ctx.dataBase,
        `${paths.models.blocks}/${encodeURIComponent(entry.parentVanillaId)}.json`
      );
      const vanillaModel = await fetchJsonOptional<Block3DModel>(blockUrl);
      if (vanillaModel && vanillaModel.type === "block3d") {
        const overridden = rewriteVanillaBlockModelWithPack(vanillaModel, ctx);
        const substituted = substituteStateTextureOnBlockModel(overridden, entry, entry.spriteSource);
        if (substituted) return substituted;
      }
    }
    if (entry.blockFaces && Object.keys(entry.blockFaces).length > 0) {
      return buildCubeFromBlockFaces(entry.id, entry.blockFaces);
    }
    return null;
  }

  if (entry.kind === "block") {
    if (entry.status === "override" && ctx.dataBase) {
      const blockUrl = dataPathUrl(
        ctx.dataBase,
        `${paths.models.blocks}/${encodeURIComponent(entry.id)}.json`
      );
      const vanillaModel = await fetchJsonOptional<Block3DModel>(blockUrl);
      if (vanillaModel && vanillaModel.type === "block3d") {
        return rewriteVanillaBlockModelWithPack(vanillaModel, ctx);
      }
    }

    if (entry.blockFaces && Object.keys(entry.blockFaces).length > 0) {
      return buildCubeFromBlockFaces(entry.id, entry.blockFaces);
    }
  }

  return null;
}

/**
 * Resolves a folded state / baby / variant option attached to a parent `PackPreviewEntry`
 * into a 3D scene model (or `null` when it should render as a crisp 2D sprite).
 */
export async function resolveVariantSceneModel(
  parentEntry: PackPreviewEntry,
  variant: PackVariantOption,
  ctx: PackRenderContext
): Promise<Block3DModel | Entity3DModel | null> {
  const paths = resolveDataPaths(ctx.meta);

  if (parentEntry.kind === "entity" && ctx.dataBase) {
    const modelIdsToTry = variant.vanillaModelId
      ? [variant.vanillaModelId, parentEntry.id]
      : [parentEntry.id];
    for (const modelId of modelIdsToTry) {
      const entityUrl = dataPathUrl(
        ctx.dataBase,
        `${paths.models.entities}/${encodeURIComponent(modelId)}.json`
      );
      const vanillaModel = await fetchJsonOptional<Entity3DModel>(entityUrl);
      if (vanillaModel && vanillaModel.type === "entity3d") {
        const texAsset =
          parentEntry.id === "sheep"
            ? await maybeCompositeSheepPngSource(variant.spriteSource)
            : variant.spriteSource;
        return rewriteVanillaEntityModelWithPack(vanillaModel, texAsset, ctx);
      }
    }
    return null;
  }

  if (parentEntry.kind === "block") {
    if (ctx.dataBase) {
      const blockUrl = dataPathUrl(
        ctx.dataBase,
        `${paths.models.blocks}/${encodeURIComponent(parentEntry.id)}.json`
      );
      const vanillaModel = await fetchJsonOptional<Block3DModel>(blockUrl);
      if (vanillaModel && vanillaModel.type === "block3d") {
        const overridden = rewriteVanillaBlockModelWithPack(vanillaModel, ctx);
        const syntheticView: PackPreviewEntry = {
          ...parentEntry,
          id: variant.id,
          stateTargetTexPath: variant.stateTargetTexPath,
        };
        const substituted = substituteStateTextureOnBlockModel(overridden, syntheticView, variant.spriteSource);
        if (substituted) return substituted;
      }
    }
    if (variant.blockFaces && Object.keys(variant.blockFaces).length > 0) {
      return buildCubeFromBlockFaces(variant.id, variant.blockFaces);
    }
    return null;
  }

  return null;
}

export function loadTextureToElement(src: TextureSource): Promise<HTMLCanvasElement | HTMLImageElement> {
  if (src.kind === "rgba-base64") {
    const bin = atob(src.rgbaBase64);
    const bytes = new Uint8ClampedArray(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const c = document.createElement("canvas");
    c.width = src.width;
    c.height = src.height;
    const ctx = c.getContext("2d");
    if (ctx) {
      ctx.putImageData(new ImageData(bytes, src.width, src.height), 0, 0);
    }
    return Promise.resolve(c);
  }
  const url = src.kind === "png-data-url" ? src.dataUrl : src.url;
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = url;
  });
}

/**
 * Renders a 2D item `TextureSource` onto a crisp nearest-neighbor transparent `size x size` PNG data URL.
 */
export async function renderSpriteToPngDataUrl(
  source: TextureSource,
  size: number
): Promise<string> {
  const el = await loadTextureToElement(source);
  const w = el.width || 16;
  const h = el.height || 16;
  const frameH = h > w && h % w === 0 ? w : h;

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, size, size);
  ctx.drawImage(el, 0, 0, w, frameH, 0, 0, size, size);
  return canvas.toDataURL("image/png");
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(",")[1] || "";
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export interface BatchExportItem {
  filename: string;
  dataUrl: string;
}

/**
 * Renders one or more entries (2D items + 3D blocks/entities) at `size` px with a shared offscreen WebGLRenderer.
 */
export async function renderEntriesBatchToPngs(
  entries: PackPreviewEntry[],
  size: number,
  ctx: PackRenderContext,
  onProgress?: (done: number, total: number) => void
): Promise<BatchExportItem[]> {
  const results: BatchExportItem[] = [];
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const renderer = createOffscreenRenderer(canvas, size);
  const textureCache = new TextureCache();

  try {
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const safeName = entry.id.replace(/[:/\\]+/g, "_");
      if (entry.kind === "item" && entry.spriteSource) {
        const dataUrl = await renderSpriteToPngDataUrl(entry.spriteSource, size);
        if (dataUrl) {
          results.push({ filename: `${entry.kind}/${safeName}.png`, dataUrl });
        }
      } else if (entry.kind === "texture" && entry.spriteSource) {
        const outPath = `texture/${entry.textureGroup ? `${entry.textureGroup}/` : ""}${safeName}.png`;
        const stateModel =
          entry.textureGroup === "blocks" && (entry.blockFaces || entry.parentVanillaId)
            ? await resolveEntrySceneModel(entry, ctx)
            : null;
        if (stateModel) {
          const out = await renderSceneToPngs(renderer, textureCache, stateModel, [size]);
          const b64 = out[size];
          if (b64) {
            results.push({ filename: outPath, dataUrl: `data:image/png;base64,${b64}` });
            onProgress?.(i + 1, entries.length);
            continue;
          }
        }
        const dataUrl = await renderSpriteToPngDataUrl(entry.spriteSource, size);
        if (dataUrl) {
          results.push({ filename: outPath, dataUrl });
        }
      } else {
        const model = await resolveEntrySceneModel(entry, ctx);
        if (model) {
          const out = await renderSceneToPngs(renderer, textureCache, model, [size]);
          const b64 = out[size];
          if (b64) {
            results.push({
              filename: `${entry.kind}/${safeName}.png`,
              dataUrl: `data:image/png;base64,${b64}`,
            });
          }
        } else if (entry.overrideTextureAsset) {
          const dataUrl = await renderSpriteToPngDataUrl(entry.overrideTextureAsset, size);
          if (dataUrl) {
            results.push({ filename: `${entry.kind}/${safeName}.png`, dataUrl });
          }
        }
      }
      onProgress?.(i + 1, entries.length);
    }
  } finally {
    textureCache.dispose();
    renderer.dispose();
  }

  return results;
}

/**
 * Packages exported PNG icons into a downloadable `.zip` Blob via `fflate`.
 */
export function buildIconsZipBlob(items: BatchExportItem[]): Blob {
  const zipInput: Record<string, Uint8Array> = {};
  for (const item of items) {
    zipInput[item.filename] = dataUrlToBytes(item.dataUrl);
  }
  const zipped = zipSync(zipInput, { level: 6 });
  const copy = new Uint8Array(zipped.byteLength);
  copy.set(zipped);
  return new Blob([copy.buffer], { type: "application/zip" });
}
