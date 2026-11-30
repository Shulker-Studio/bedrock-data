import * as fs from "node:fs";
import * as path from "node:path";
import { encodePng } from "../../packages/pack-parser/image/png.ts";
import { decodeTga } from "../../packages/pack-parser/image/tga.ts";
import type {
  Block3DModel,
  Entity3DModel,
  RenderPartSpec,
  RenderSceneModel,
  TextureSource,
} from "../../packages/schema/index.ts";
import { optimizePngBuffer } from "./png-optimize.ts";

function arraysEqual(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

export function isStandardFullCube(model: Block3DModel): boolean {
  if (model.tintColor !== 0xffffff && model.tintColor !== 0x79c05a) return false;
  if (model.translucentOpacity !== undefined) return false;
  if (
    !arraysEqual(model.displayGui.rotation, [30, 225, 0]) ||
    !arraysEqual(model.displayGui.translation, [0, 0, 0]) ||
    !arraysEqual(model.displayGui.scale, [0.625, 0.625, 0.625])
  ) {
    return false;
  }
  if (model.parts.length !== 1) return false;
  const part = model.parts[0];
  if (part.rotX !== 0 || part.rotY !== 0 || part.elements.length !== 1) return false;
  const el = part.elements[0];
  if (
    !arraysEqual(el.from, [0, 0, 0]) ||
    !arraysEqual(el.to, [16, 16, 16]) ||
    el.rotation !== null ||
    !el.shade ||
    el.shadeOverrideUp
  ) {
    return false;
  }
  const faces = Object.values(el.faces);
  if (faces.length !== 6) return false;
  for (const face of faces) {
    if (!face) return false;
    if (face.uv !== null || face.rotation !== 0 || face.tintindex >= 0 || face.translucent) {
      return false;
    }
  }
  return true;
}

function deriveRelativeTextureUrl(rawKey: string, fallbackPrefix: string): string {
  if (rawKey.startsWith("be:")) {
    const body = rawKey.slice(3).split("|")[0].replace(/\\/g, "/");
    const idx = body.lastIndexOf("/textures/");
    const rel = idx >= 0 ? body.slice(idx + 1) : body;
    return rel.replace(/\.(png|tga)$/i, "") + ".png";
  }
  if (rawKey.startsWith("je:")) {
    const body = rawKey.slice(3).replace(/\\/g, "/");
    const idx = body.lastIndexOf("/textures/");
    const rel = idx >= 0 ? body.slice(idx + "/textures/".length) : path.posix.basename(body);
    return `textures/java/${rel.replace(/\.(png|tga)$/i, "")}.png`;
  }
  if (rawKey.startsWith("textures/")) {
    return rawKey.replace(/\.(png|tga)$/i, "") + ".png";
  }
  return `${fallbackPrefix}/${rawKey.replace(/[^a-zA-Z0-9_/-]/g, "_")}.png`;
}

function ensureTextureMaterialized(params: {
  rawKey: string;
  source: TextureSource;
  relUrl: string;
  bedrockDir: string;
  outDir: string;
  writtenSet: Set<string>;
}): boolean {
  const { rawKey, source, relUrl, bedrockDir, outDir, writtenSet } = params;
  if (writtenSet.has(relUrl)) return false;

  const dstPath = path.join(outDir, ...relUrl.split("/"));
  if (fs.existsSync(dstPath)) {
    writtenSet.add(relUrl);
    return false;
  }

  fs.mkdirSync(path.dirname(dstPath), { recursive: true });

  if (source.kind === "png-data-url" && source.dataUrl) {
    const commaIdx = source.dataUrl.indexOf(",");
    const b64 = commaIdx >= 0 ? source.dataUrl.slice(commaIdx + 1) : source.dataUrl;
    const buf = optimizePngBuffer(Buffer.from(b64, "base64"));
    fs.writeFileSync(dstPath, buf);
    writtenSet.add(relUrl);
    return true;
  }

  if (source.kind === "rgba-base64" && source.rgbaBase64) {
    const rgba = new Uint8Array(Buffer.from(source.rgbaBase64, "base64"));
    const png = optimizePngBuffer(
      encodePng({
        width: source.width ?? 16,
        height: source.height ?? 16,
        data: rgba,
      })
    );
    fs.writeFileSync(dstPath, png);
    writtenSet.add(relUrl);
    return true;
  }

  // Fallback: copy/convert directly from bedrockDir if key references a resource_pack path
  if (rawKey.startsWith("be:")) {
    const diskPath = rawKey.slice(3).split("|")[0];
    if (fs.existsSync(diskPath)) {
      if (diskPath.toLowerCase().endsWith(".tga")) {
        const tga = decodeTga(fs.readFileSync(diskPath));
        fs.writeFileSync(
          dstPath,
          optimizePngBuffer(encodePng({ width: tga.width, height: tga.height, data: tga.rgba }))
        );
      } else {
        fs.copyFileSync(diskPath, dstPath);
      }
      writtenSet.add(relUrl);
      return true;
    }
  }

  const cleanRel = relUrl.replace(/\.png$/i, "");
  const srcPng = path.join(bedrockDir, ...cleanRel.split("/")) + ".png";
  if (fs.existsSync(srcPng)) {
    fs.copyFileSync(srcPng, dstPath);
    writtenSet.add(relUrl);
    return true;
  }
  return false;
}

function rewriteBlockModelToUrls(
  model: Block3DModel,
  bedrockDir: string,
  outDir: string,
  writtenSet: Set<string>,
  counter: { extraTextures: number }
): Block3DModel {
  const keyMap = new Map<string, string>();
  const nextTextures: Record<string, TextureSource> = {};

  for (const [origKey, src] of Object.entries(model.textures)) {
    const relUrl = deriveRelativeTextureUrl(origKey, `textures/models/${model.id}`);
    keyMap.set(origKey, relUrl);
    if (!nextTextures[relUrl]) {
      if (ensureTextureMaterialized({ rawKey: origKey, source: src, relUrl, bedrockDir, outDir, writtenSet })) {
        counter.extraTextures++;
      }
      nextTextures[relUrl] = { kind: "url", url: relUrl };
    }
  }

  const nextParts: RenderPartSpec[] = model.parts.map((part) => ({
    ...part,
    elements: part.elements.map((el) => {
      const nextFaces: typeof el.faces = {};
      for (const [dir, face] of Object.entries(el.faces)) {
        if (!face) continue;
        nextFaces[dir as keyof typeof el.faces] = {
          ...face,
          texKey: keyMap.get(face.texKey) ?? face.texKey,
        };
      }
      return { ...el, faces: nextFaces };
    }),
  }));

  return {
    ...model,
    parts: nextParts,
    textures: nextTextures,
  };
}

export function rewriteEntityModelToUrls(
  model: Entity3DModel,
  bedrockDir: string,
  outDir: string,
  writtenSet: Set<string>,
  counter: { extraTextures: number }
): Entity3DModel {
  const [baseKeyPart, overlayKeyPart] = model.textureKey.split("+");
  const baseUrl = deriveRelativeTextureUrl(baseKeyPart || model.id, `textures/entity/${model.id}`);
  if (
    ensureTextureMaterialized({
      rawKey: baseKeyPart || model.id,
      source: model.textureAsset,
      relUrl: baseUrl,
      bedrockDir,
      outDir,
      writtenSet,
    })
  ) {
    counter.extraTextures++;
  }

  let nextOverlay: TextureSource | undefined;
  const cleanKeyParts = [baseUrl];
  if (model.overlayTextureAsset) {
    const ovKey = overlayKeyPart && !overlayKeyPart.startsWith("tint=") ? overlayKeyPart : `${model.id}_overlay`;
    const ovUrl = deriveRelativeTextureUrl(ovKey, `textures/entity/${model.id}`);
    if (
      ensureTextureMaterialized({
        rawKey: ovKey,
        source: model.overlayTextureAsset,
        relUrl: ovUrl,
        bedrockDir,
        outDir,
        writtenSet,
      })
    ) {
      counter.extraTextures++;
    }
    nextOverlay = { kind: "url", url: ovUrl };
    cleanKeyParts.push(ovUrl);
  }
  if (model.baseTintColor !== undefined) {
    cleanKeyParts.push(`tint=${model.baseTintColor.toString(16)}`);
  }

  const nextCargo = model.cargoBlock
    ? rewriteBlockModelToUrls(model.cargoBlock, bedrockDir, outDir, writtenSet, counter)
    : undefined;

  return {
    ...model,
    textureKey: cleanKeyParts.join("+"),
    textureAsset: { kind: "url", url: baseUrl },
    overlayTextureAsset: nextOverlay,
    cargoBlock: nextCargo,
  };
}

export function exportLightweightModels(params: {
  jobs: Array<{ target: { id: string; kind: "block" | "item" | "entity" }; job: RenderSceneModel }>;
  bedrockDir: string;
  outDir: string;
}): { blocks: number; entities: number; extraTextures: number } {
  const { jobs, bedrockDir, outDir } = params;
  const blocksDir = path.join(outDir, "models", "blocks");
  const entitiesDir = path.join(outDir, "models", "entities");
  fs.mkdirSync(blocksDir, { recursive: true });
  fs.mkdirSync(entitiesDir, { recursive: true });

  const blockCandidates = new Map<string, { kind: "block" | "item"; model: Block3DModel }>();
  const entityCandidates = new Map<string, Entity3DModel>();

  for (const { target, job } of jobs) {
    if (job.type === "block3d") {
      if (target.kind === "entity") continue;
      if (isStandardFullCube(job)) continue;
      const existing = blockCandidates.get(target.id);
      if (!existing || target.kind === "block") {
        blockCandidates.set(target.id, { kind: target.kind, model: job });
      }
    } else if (job.type === "entity3d" && target.kind === "entity") {
      entityCandidates.set(target.id, job);
    }
  }

  const writtenSet = new Set<string>();
  const counter = { extraTextures: 0 };

  let blockCount = 0;
  for (const [id, { model }] of blockCandidates.entries()) {
    const clean = rewriteBlockModelToUrls(model, bedrockDir, outDir, writtenSet, counter);
    fs.writeFileSync(path.join(blocksDir, `${id}.json`), JSON.stringify(clean), "utf8");
    blockCount++;
  }

  let entityCount = 0;
  for (const [id, model] of entityCandidates.entries()) {
    const clean = rewriteEntityModelToUrls(model, bedrockDir, outDir, writtenSet, counter);
    fs.writeFileSync(path.join(entitiesDir, `${id}.json`), JSON.stringify(clean), "utf8");
    entityCount++;
  }

  return {
    blocks: blockCount,
    entities: entityCount,
    extraTextures: counter.extraTextures,
  };
}
