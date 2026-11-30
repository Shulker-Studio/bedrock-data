import * as fs from "node:fs";
import type {
  Block3DModel,
  FaceDir,
  ModelDisplayTransform,
  RenderFaceSpec,
  RenderPartSpec,
  RenderSceneModel,
  TextureSource,
} from "../schema/index.ts";
import { BedrockEntityLoader } from "./bedrock/entityGeo.ts";
import { BedrockPack, stripMcPrefix } from "./bedrock/pack.ts";
import { JavaModelLoader, type ResolvedModelPart, resolveTextureVariable } from "./geometry/javaModels.ts";
import { getSpecialBlockEntityGeometry, buildBedrockExclusiveModel } from "./geometry/specialBlocks.ts";
import { BedrockTextureMapper, type MappedTexturePayload } from "./geometry/textureMapper.ts";

export const DEFAULT_TINT_COLORS: Record<string, number> = {
  grass: 0x79c05a,
  foliage: 0x59ae30,
  spruce: 0x619961,
  birch: 0x80a755,
  water: 0x3f76e4,
  lily: 0x208030,
  redstone: 0xcc1100,
  stem: 0xa0c030,
};

export function getDefaultTintColor(blockId: string, itemTintColor?: number): number {
  if (itemTintColor !== undefined) return itemTintColor;
  const id = stripMcPrefix(blockId);
  if (id.includes("spruce_leaves")) return DEFAULT_TINT_COLORS.spruce;
  if (id.includes("birch_leaves")) return DEFAULT_TINT_COLORS.birch;
  if (id.includes("leaves") || id.includes("vine")) return DEFAULT_TINT_COLORS.foliage;
  if (id.includes("water")) return DEFAULT_TINT_COLORS.water;
  if (id.includes("lily") || id.includes("waterlily")) return DEFAULT_TINT_COLORS.lily;
  if (id.includes("redstone")) return DEFAULT_TINT_COLORS.redstone;
  if (id.includes("stem")) return DEFAULT_TINT_COLORS.stem;
  return DEFAULT_TINT_COLORS.grass;
}

/**
 * Boosts framing scale for tiny 3D placed blocks (flowers, torches, lanterns, candles, pots,
 * rails, chains, levers, bells, cakes, etc.) so they fill the icon nicely.
 */
export function adjustDisplayGuiForBlock(
  id: string,
  displayGui?: ModelDisplayTransform
): ModelDisplayTransform | undefined {
  const clean = stripMcPrefix(id);
  if (
    clean === "torch" ||
    clean === "soul_torch" ||
    clean === "redstone_torch" ||
    clean === "copper_torch"
  ) {
    return { rotation: [24, 225, 0], translation: [0, 1.8, 0], scale: [1.05, 1.05, 1.05] };
  }
  if (clean !== "sea_lantern" && (clean === "lantern" || clean === "soul_lantern" || clean.endsWith("_lantern"))) {
    return { rotation: [26, 225, 0], translation: [0, 1.8, 0], scale: [0.95, 0.95, 0.95] };
  }
  if (clean === "candle" || clean.endsWith("_candle")) {
    return { rotation: [24, 225, 0], translation: [0, 4.0, 0], scale: [1.25, 1.25, 1.25] };
  }
  if (clean === "flower_pot") {
    return { rotation: [28, 225, 0], translation: [0, 3.2, 0], scale: [1.15, 1.15, 1.15] };
  }
  if (clean === "chain" || clean === "iron_chain" || clean.endsWith("_chain")) {
    return { rotation: [24, 205, 0], translation: [0, 0, 0], scale: [0.85, 0.85, 0.85] };
  }
  if (clean === "lever" || clean === "tripwire_hook") {
    return { rotation: [28, 225, 0], translation: [0, 2.0, 0], scale: [0.98, 0.98, 0.98] };
  }
  if (clean === "turtle_egg" || clean === "sea_pickle") {
    return { rotation: [28, 225, 0], translation: [0, 2.5, 0], scale: [1.05, 1.05, 1.05] };
  }
  if (clean === "cake") {
    return { rotation: [30, 225, 0], translation: [0, 1.2, 0], scale: [0.68, 0.68, 0.68] };
  }
  if (clean === "bell") {
    return { rotation: [26, 225, 0], translation: [0, 0.2, 0], scale: [0.72, 0.72, 0.72] };
  }
  if (clean === "rail" || clean.endsWith("_rail")) {
    return { rotation: [45, 225, 0], translation: [0, 1.8, 0], scale: [0.66, 0.66, 0.66] };
  }
  if (clean === "waterlily" || clean === "lily_pad") {
    return { rotation: [45, 225, 0], translation: [0, 2.0, 0], scale: [0.70, 0.70, 0.70] };
  }
  if (
    clean === "poppy" ||
    clean === "dandelion" ||
    clean.endsWith("_tulip") ||
    clean === "blue_orchid" ||
    clean === "allium" ||
    clean === "cornflower" ||
    clean === "oxeye_daisy" ||
    clean === "azure_bluet" ||
    clean === "lily_of_the_valley" ||
    clean === "wither_rose" ||
    clean === "brown_mushroom" ||
    clean === "red_mushroom" ||
    clean === "open_eyeblossom" ||
    clean === "closed_eyeblossom"
  ) {
    return { rotation: [22, 225, 0], translation: [0, 0.8, 0], scale: [0.85, 0.85, 0.85] };
  }
  if (clean === "brewing_stand") {
    return { rotation: [28, 225, 0], translation: [0, 0.4, 0], scale: [0.68, 0.68, 0.68] };
  }
  if (clean === "enchanting_table") {
    return { rotation: [30, 225, 0], translation: [0, -0.3, 0], scale: [0.625, 0.625, 0.625] };
  }
  return displayGui;
}

function normalizeDisplayGui(displayGui?: ModelDisplayTransform): {
  rotation: [number, number, number];
  translation: [number, number, number];
  scale: [number, number, number];
} {
  return {
    rotation: displayGui?.rotation ?? [30, 225, 0],
    translation: displayGui?.translation ?? [0, 0, 0],
    scale: displayGui?.scale ?? [0.625, 0.625, 0.625],
  };
}

export interface TextureEncoder {
  encodeFilePng(filePath: string): TextureSource;
  encodePayload(payload: MappedTexturePayload): TextureSource;
}

export function createTextureEncoder(dryRun = false): TextureEncoder {
  const pngDataUrlCache = new Map<string, string>();

  const readPngDataUrl = (filePath: string): string => {
    const cached = pngDataUrlCache.get(filePath);
    if (cached !== undefined) return cached;
    const dataUrl = "data:image/png;base64," + fs.readFileSync(filePath).toString("base64");
    pngDataUrlCache.set(filePath, dataUrl);
    return dataUrl;
  };

  return {
    encodeFilePng(filePath: string): TextureSource {
      if (dryRun) return { kind: "png-data-url", dataUrl: "" };
      return { kind: "png-data-url", dataUrl: readPngDataUrl(filePath) };
    },
    encodePayload(payload: MappedTexturePayload): TextureSource {
      if (dryRun) return { kind: "png-data-url", dataUrl: "" };
      if (payload.kind === "rgba" && payload.rgba) {
        return {
          kind: "rgba-base64",
          width: payload.rgba.width,
          height: payload.rgba.height,
          rgbaBase64: Buffer.from(payload.rgba.rgba).toString("base64"),
        };
      }
      if (payload.filePath) {
        return { kind: "png-data-url", dataUrl: readPngDataUrl(payload.filePath) };
      }
      throw new Error(`Invalid MappedTexturePayload: ${payload.key}`);
    },
  };
}

export function buildBlockRenderModel(
  rawId: string,
  kind: "block" | "item",
  bedrock: BedrockPack,
  java: JavaModelLoader,
  mapper: BedrockTextureMapper,
  dryRun = false,
  encoder: TextureEncoder = createTextureEncoder(dryRun)
): RenderSceneModel | null {
  const id = stripMcPrefix(rawId);

  const special = getSpecialBlockEntityGeometry(id, bedrock, kind);
  let parts: ResolvedModelPart[] = [];
  let displayGui: ModelDisplayTransform | undefined;
  let itemTintColor: number | undefined;
  let source = "java-geo+bedrock-tex";

  const isAlways2DBlock =
    id === "barrier" || id === "structure_void" || /^light_block_\d+$/.test(id);
  const invSpriteInfo = !special?.replace ? java.getInventorySpriteInfo(id) : { is2D: false };
  if (!special?.replace && (kind === "item" || isAlways2DBlock)) {
    const beSprite =
      kind === "item" && !invSpriteInfo.is2D && !isAlways2DBlock
        ? bedrock.getItemSpriteTexture(id)
        : bedrock.getInventory2DBlockSprite(id);
    if (beSprite) {
      const payload = mapper.mapTexture(`bedrock:${beSprite.relPath}`, id, "north");
      if (payload) {
        const needsLilyTint = id === "waterlily" || id === "lily_pad";
        const spriteTint = needsLilyTint ? DEFAULT_TINT_COLORS.lily : invSpriteInfo.tintColor;
        return {
          id,
          type: "sprite2d",
          source: kind === "item" ? "bedrock-item-2d" : "bedrock-technical-2d",
          textureOriginSummary: "bedrock-tex",
          asset: encoder.encodePayload(payload),
          tintColor: payload.preTinted ? undefined : spriteTint,
        };
      }
    }
    if (kind === "item") {
      const javaItemPng = java.resolveJavaTexturePath(`item/${id}`);
      if (javaItemPng && (!bedrock.getBlockDef(id) || invSpriteInfo.is2D)) {
        mapper.stats.javaFallbacks++;
        return {
          id,
          type: "sprite2d",
          source: "java-item-2d",
          textureOriginSummary: "java-tex",
          asset: encoder.encodeFilePng(javaItemPng),
        };
      }
    }
  }

  if (special?.replace) {
    parts = special.parts;
    displayGui = special.displayGui;
    source = special.sourceLabel;
  } else {
    const loadedJava = java.loadBlock(id, { preferPlaced3D: kind === "block" });
    if (loadedJava && loadedJava.parts.length > 0) {
      parts = loadedJava.parts;
      displayGui = loadedJava.displayGui;
      itemTintColor = loadedJava.itemTintColor;
      source = loadedJava.modelSource;
      if (special && !special.replace) {
        parts = [...parts, ...special.parts];
        source = special.sourceLabel;
      }
    } else {
      const beExclusive = buildBedrockExclusiveModel(id, bedrock, java);
      if (beExclusive) {
        parts = beExclusive.parts;
        displayGui = beExclusive.displayGui;
        source = beExclusive.sourceLabel;
      }
    }
  }

  if (parts.length === 0) {
    const fallbackSprite = bedrock.getItemSpriteTexture(id);
    if (fallbackSprite) {
      const payload = mapper.mapTexture(`bedrock:${fallbackSprite.relPath}`, id, "north");
      if (payload) {
        return {
          id,
          type: "sprite2d",
          source: "bedrock-item-fallback",
          textureOriginSummary: "bedrock-tex",
          asset: encoder.encodePayload(payload),
        };
      }
    }
    return null;
  }

  const blockFacesCache = bedrock.getBlockFaceTextures(id, true);
  const textures: Record<string, TextureSource> = {};
  let bedrockFaces = 0;
  let javaFaces = 0;

  const renderParts: RenderPartSpec[] = parts.map((part) => ({
    rotX: part.rotX,
    rotY: part.rotY,
    elements: part.elements.map((el) => {
      const faces: Partial<Record<FaceDir, RenderFaceSpec>> = {};
      for (const [rawDir, face] of Object.entries(el.faces ?? {})) {
        if (!face) continue;
        const dir = rawDir as FaceDir;
        const resolvedRef = resolveTextureVariable(part.textures, face.texture);
        if (!resolvedRef) continue;
        const mapped = mapper.mapTexture(resolvedRef, id, dir, blockFacesCache);
        if (!mapped || mapped.skipFace) continue;

        if (mapped.origin === "bedrock") bedrockFaces++;
        else javaFaces++;

        if (!textures[mapped.key]) {
          textures[mapped.key] = encoder.encodePayload(mapped);
        }

        faces[dir] = {
          texKey: mapped.key,
          uv: face.uv ?? null,
          rotation: face.rotation ?? 0,
          tintindex: face.tintindex ?? -1,
          preTinted: mapped.preTinted,
          translucent: mapped.translucent,
          frontSideOnly: mapped.frontSideOnly,
        };
      }
      return {
        from: el.from,
        to: el.to,
        rotation: el.rotation ?? null,
        shade: el.shade !== false,
        shadeOverrideUp: el.shade_direction_override === "up",
        faces,
      };
    }),
  }));

  if (bedrockFaces === 0 && javaFaces === 0) {
    return null;
  }

  const textureOriginSummary: Block3DModel["textureOriginSummary"] =
    javaFaces === 0 ? "bedrock-tex" : bedrockFaces === 0 ? "java-tex" : "mixed-tex";

  const adjustedGui = adjustDisplayGuiForBlock(id, displayGui);

  return {
    id,
    type: "block3d",
    source,
    textureOriginSummary,
    tintColor: getDefaultTintColor(id, itemTintColor),
    translucentOpacity: id === "water" || id === "flowing_water" ? 0.78 : undefined,
    displayGui: normalizeDisplayGui(adjustedGui),
    parts: renderParts,
    textures,
  };
}

export function buildEntityRenderModel(
  rawId: string,
  bedrock: BedrockPack,
  java: JavaModelLoader,
  mapper: BedrockTextureMapper,
  entityLoader: BedrockEntityLoader,
  dryRun = false,
  encoder: TextureEncoder = createTextureEncoder(dryRun)
): RenderSceneModel | null {
  const id = stripMcPrefix(rawId);
  const loaded = entityLoader.loadEntity(id);
  if (!loaded) return null;

  if (loaded.kind === "block-alias" && loaded.blockAliasId) {
    const blockJob = buildBlockRenderModel(loaded.blockAliasId, "block", bedrock, java, mapper, dryRun, encoder);
    if (blockJob) {
      return { ...blockJob, id, source: loaded.source };
    }
    return null;
  }

  if (loaded.kind === "sprite2d" && loaded.texture) {
    const payload = mapper.mapTexture(`bedrock:${loaded.texture.relPath}`, id, "north");
    if (!payload) return null;
    return {
      id,
      type: "sprite2d",
      source: loaded.source,
      textureOriginSummary: "bedrock-tex",
      asset: encoder.encodePayload(payload),
    };
  }

  if (loaded.kind === "entity3d" && loaded.texture && loaded.bones) {
    const payload = mapper.mapTexture(`bedrock:${loaded.texture.relPath}`, id, "north");
    if (!payload) return null;
    const overlayPayload = loaded.overlayTexture
      ? mapper.mapTexture(`bedrock:${loaded.overlayTexture.relPath}`, id, "north")
      : null;
    let cargoBlock: Block3DModel | undefined;
    if (loaded.cargoBlockId) {
      const cargoJob = buildBlockRenderModel(loaded.cargoBlockId, "block", bedrock, java, mapper, dryRun, encoder);
      if (cargoJob && cargoJob.type === "block3d") {
        cargoBlock = cargoJob;
      }
    }
    const texKeyParts = [payload.key];
    if (overlayPayload) texKeyParts.push(overlayPayload.key);
    if (loaded.baseTintColor !== undefined) texKeyParts.push(`tint=${loaded.baseTintColor.toString(16)}`);
    return {
      id,
      type: "entity3d",
      source: loaded.source,
      textureOriginSummary: "bedrock-tex",
      textureKey: texKeyParts.join("+"),
      textureAsset: encoder.encodePayload(payload),
      overlayTextureAsset: overlayPayload ? encoder.encodePayload(overlayPayload) : undefined,
      textureWidth: loaded.textureWidth ?? 64,
      textureHeight: loaded.textureHeight ?? 64,
      bones: loaded.bones,
      cameraRotation: loaded.cameraRotation ?? [22, 215, 0],
      baseTintColor: loaded.baseTintColor,
      cargoBlock,
      cargoTransform: loaded.cargoTransform,
      cullBackfaces: loaded.cullBackfaces,
    };
  }

  return null;
}
