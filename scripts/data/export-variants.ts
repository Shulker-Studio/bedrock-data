import * as fs from "node:fs";
import * as path from "node:path";
import type { BedrockEntityLoader, BedrockPack, BedrockTextureMapper } from "../../packages/pack-parser/index.ts";
import { decodePng, encodePng } from "../../packages/pack-parser/image/png.ts";
import { compositeOverlayTga, decodeTga } from "../../packages/pack-parser/image/tga.ts";
import type {
  BlockPropertyDef,
  BlockStateVariantSpec,
  BlockStatesEntry,
  Entity3DModel,
  EntityFormVariantSpec,
  ResolveMapDocument,
  VariantsManifest,
} from "../../packages/schema/index.ts";
import { rewriteEntityModelToUrls } from "./export-models.ts";
import { optimizePngBuffer } from "./png-optimize.ts";

interface MojangBlockPropertyRaw {
  name?: string;
  type?: string;
  values?: Array<{ value?: unknown }>;
}

interface MojangBlockItemRaw {
  name?: string;
  properties?: Array<{ name?: string }>;
}

interface MojangBlocksJson {
  block_properties?: MojangBlockPropertyRaw[];
  data_items?: MojangBlockItemRaw[];
}

const SKIP_TEX_SUFFIX_RE = /(?:_mers|_mer|_normal|_heightmap)\.(?:png|tga)$/i;

const BLOCK_STATE_CROP_ALIASES: Record<string, string> = {
  beetroots: "beetroot",
  carrots: "carrot",
  potatoes: "potato",
  melon_stem: "melon_seeds",
  pumpkin_stem: "pumpkin_seeds",
  sweet_berry_bush: "sweet_berries",
  cocoa: "cocoa_beans",
  torchflower_crop: "torchflower",
  pitcher_crop: "pitcher_plant",
  reeds: "sugar_cane",
};

const STATE_SUFFIX_STRIP_RE =
  /_(?:stage_\d+|level_\d+|age_\d+|phase_\d+|front_honey|front_on|front_off|front_lit|top_open|top_on|top_off|top_lit|top_bloom|side_on|side_off|side_lit|side_active|side_ejecting|back_lit|back_on|back_off|inner_top|inner_bottom|open_front|open_back|honey|open|closed|lit_powered|lit|unlit|on|off|powered|unpowered|inverted|active|inactive|bloom|triggered|crafting|ejecting|occupied|empty|full|awakened|sleeping|dormant|shooting|charged)$/;

function stripMc(name: string): string {
  return String(name || "").trim().replace(/^minecraft:/i, "");
}

function normRelNoExt(rel: string): string {
  return rel.replace(/\\/g, "/").replace(/^\/+/, "").replace(/\.(png|tga)$/i, "");
}

function formatBlockStateLabel(stem: string, parentId: string): { key: string; label: string } {
  const lower = stem.toLowerCase();
  const stageMatch = lower.match(/_stage_(\d+)$/);
  if (stageMatch) {
    return { key: `stage_${stageMatch[1]}`, label: `阶段 ${stageMatch[1]}` };
  }
  const levelMatch = lower.match(/_(?:level|age|phase)_(\d+)$/);
  if (levelMatch) {
    return { key: `level_${levelMatch[1]}`, label: `阶段 ${levelMatch[1]}` };
  }

  let key = lower.startsWith(`${parentId}_`) ? lower.slice(parentId.length + 1) : lower;
  const labelMap: Array<[RegExp, string]> = [
    [/honey/, "满蜜"],
    [/open/, "打开"],
    [/lit_powered/, "点亮+充能"],
    [/powered/, "充能"],
    [/(?:^|_)on$|_lit$|^lit/, "开启 / 点亮"],
    [/inverted/, "反向"],
    [/bloom/, "绽放"],
    [/ejecting/, "喷出战利品"],
    [/triggered/, "触发"],
    [/crafting/, "合成中"],
    [/active/, "激活"],
    [/sleeping/, "休眠"],
    [/occupied/, "已占用"],
    [/filled/, "已填充"],
    [/dry/, "干燥"],
    [/wet/, "湿润"],
    [/snowy/, "覆雪"],
    [/sticky/, "粘性"],
  ];

  const labels: string[] = [];
  for (const [re, zh] of labelMap) {
    if (re.test(key) && !labels.includes(zh)) labels.push(zh);
  }
  if (labels.length === 0) {
    key = key.replace(/[^a-z0-9_]+/g, "_");
    labels.push(key);
  }
  return { key, label: labels.join("·") };
}

function materializeTextureToPng(params: {
  bedrockDir: string;
  outDir: string;
  relNoExt: string;
  writtenSet: Set<string>;
  preferTga?: boolean;
  isSheep?: boolean;
}): { exportedRel: string; width: number; height: number } | null {
  const { bedrockDir, outDir, relNoExt, writtenSet, preferTga, isSheep } = params;
  const clean = normRelNoExt(relNoExt);
  const outRel = `${clean}.png`;
  const dstPath = path.join(outDir, ...outRel.split("/"));

  const exts: Array<"png" | "tga"> = preferTga ? ["tga", "png"] : ["png", "tga"];
  let foundPath = "";
  let foundExt: "png" | "tga" = "png";
  for (const ext of exts) {
    const cand = path.join(bedrockDir, ...clean.split("/")) + `.${ext}`;
    if (fs.existsSync(cand)) {
      foundPath = cand;
      foundExt = ext;
      break;
    }
  }
  if (!foundPath) return null;

  if (writtenSet.has(outRel) && fs.existsSync(dstPath)) {
    const pngInfo = decodePng(fs.readFileSync(dstPath));
    return { exportedRel: outRel, width: pngInfo.width, height: pngInfo.height };
  }

  let width = 16;
  let height = 16;
  fs.mkdirSync(path.dirname(dstPath), { recursive: true });

  if (foundExt === "tga") {
    let img = decodeTga(fs.readFileSync(foundPath));
    width = img.width;
    height = img.height;
    const baseLower = path.basename(clean).toLowerCase();
    if (isSheep || clean.includes("entity/sheep/sheep")) {
      img = compositeOverlayTga(img, "#f2f2f2");
    } else if (clean === "textures/blocks/grass_side") {
      img = compositeOverlayTga(img, "#79c05a");
    } else if (clean.startsWith("textures/entity/")) {
      const out = new Uint8Array(img.rgba);
      const isBlaze = baseLower === "blaze";
      for (let i = 0; i < out.length; i += 4) {
        const a = out[i + 3];
        if (a > 0 && a < 255) {
          out[i + 3] = 255;
        } else if (isBlaze && a === 0 && (out[i] || out[i + 1] || out[i + 2])) {
          out[i + 3] = 255;
        }
      }
      img = { width: img.width, height: img.height, rgba: out };
    }
    const pngBuf = optimizePngBuffer(encodePng({ width: img.width, height: img.height, data: img.rgba }));
    fs.writeFileSync(dstPath, pngBuf);
  } else {
    const raw = fs.readFileSync(foundPath);
    const pngInfo = decodePng(raw);
    width = pngInfo.width;
    height = pngInfo.height;
    fs.writeFileSync(dstPath, raw);
  }

  writtenSet.add(outRel);
  return { exportedRel: outRel, width, height };
}

function resolveBlockParentId(
  stem: string,
  vanillaBlockIds: ReadonlySet<string>,
  resolveMap: ResolveMapDocument
): string | undefined {
  let cur = stem.toLowerCase();
  for (let pass = 0; pass < 3; pass++) {
    const next = cur.replace(STATE_SUFFIX_STRIP_RE, "");
    if (!next || next === cur) break;
    const cropAlias = BLOCK_STATE_CROP_ALIASES[next] || next;
    const resolved = resolveMap.aliases?.[cropAlias] || cropAlias;
    if (vanillaBlockIds.has(resolved) && resolveMap.textures?.[resolved]) {
      return resolved;
    }
    cur = next;
  }

  const cropDirect = BLOCK_STATE_CROP_ALIASES[cur];
  if (cropDirect && vanillaBlockIds.has(cropDirect) && resolveMap.textures?.[cropDirect]) {
    return cropDirect;
  }

  const parts = stem.toLowerCase().split("_");
  for (let len = parts.length - 1; len >= 1; len--) {
    const prefix = parts.slice(0, len).join("_");
    if (prefix.length < 3) continue;
    const mapped = BLOCK_STATE_CROP_ALIASES[prefix] || prefix;
    const resolved = resolveMap.aliases?.[mapped] || mapped;
    if (vanillaBlockIds.has(resolved) && resolveMap.textures?.[resolved]) {
      return resolved;
    }
  }
  return undefined;
}

const VARIANT_STRIP_RE =
  /_(?:off|on|lit|unlit|closed|open|honey|powered|unpowered|inverted|active|inactive|bloom|triggered|crafting|ejecting|occupied|empty|full|sleeping|dormant|stage_\d+|level_\d+|age_\d+|phase_\d+)$/;

function stripVariantWord(s: string): string {
  let cur = s.toLowerCase();
  for (let i = 0; i < 2; i++) {
    const next = cur.replace(VARIANT_STRIP_RE, "");
    if (!next || next === cur) break;
    cur = next;
  }
  return cur;
}

function matchBlockFaceForState(
  stem: string,
  parentId: string,
  resolveMap: ResolveMapDocument
): { faceTextures: Record<string, string>; replaceTexPath: string } | null {
  const spec = resolveMap.textures?.[parentId];
  if (!spec) return null;

  const entries: Array<[string, string]> = [];
  if (typeof spec === "string") {
    const norm = normRelNoExt(spec);
    if (norm.startsWith("textures/blocks/")) entries.push(["default", norm]);
  } else {
    for (const [fk, tp] of Object.entries(spec)) {
      if (fk === "item" || typeof tp !== "string") continue;
      const norm = normRelNoExt(tp);
      if (norm.startsWith("textures/blocks/")) entries.push([fk, norm]);
    }
  }
  if (entries.length === 0) return null;

  const lowerStem = stem.toLowerCase();
  // Skip if this texture IS already one of the parent's default face textures
  if (entries.some(([, rel]) => rel.replace(/^textures\/blocks\//, "").toLowerCase() === lowerStem)) {
    return null;
  }

  // Filter out pure directional/side/off noise or unused internal parts that don't represent distinct active states
  const isRecognizableState =
    STATE_SUFFIX_STRIP_RE.test(lowerStem) ||
    /_(?:honey|open|on|lit|powered|inverted|bloom|triggered|crafting|ejecting|active|sleeping|stage_\d+|level_\d+)$/.test(
      lowerStem
    );
  if (!isRecognizableState) return null;

  const stripped = stripVariantWord(lowerStem);
  let matched = entries.filter(([, rel]) => {
    const baseStem = rel.replace(/^textures\/blocks\//, "").toLowerCase();
    return lowerStem.startsWith(`${baseStem}_`) || stripped === stripVariantWord(baseStem);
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

  const relPath = `textures/blocks/${stem}`;
  const faceTextures: Record<string, string> = {};
  for (const [fk] of matched) {
    if (fk === "default" || fk === "block") {
      faceTextures.all = relPath;
    } else if (fk === "up_down") {
      if (lowerStem.includes("_top") && !lowerStem.includes("_bottom")) faceTextures.up = relPath;
      else if (lowerStem.includes("_bottom") && !lowerStem.includes("_top")) faceTextures.down = relPath;
      else {
        faceTextures.up = relPath;
        faceTextures.down = relPath;
      }
    } else if (fk === "front") {
      faceTextures.north = relPath;
    } else if (fk === "back") {
      faceTextures.south = relPath;
    } else {
      faceTextures[fk] = relPath;
    }
  }

  return {
    faceTextures,
    replaceTexPath: matched[0][1],
  };
}

export function exportVariantsBundle(params: {
  bedrockDir: string;
  metaDir: string;
  outDir: string;
  bedrockVersion: string;
  generatedAt: string;
  bedrock: BedrockPack;
  entityLoader: BedrockEntityLoader;
  mapper: BedrockTextureMapper;
  resolveMap: ResolveMapDocument;
  entityIds: string[];
  localeBlockIds: ReadonlySet<string>;
  dryRun?: boolean;
}): {
  manifest: VariantsManifest;
  babyModels: number;
  blockVisualStates: number;
  entityVariants: number;
  extraTextures: number;
} {
  const {
    bedrockDir,
    metaDir,
    outDir,
    bedrockVersion,
    generatedAt,
    entityLoader,
    resolveMap,
    entityIds,
    localeBlockIds,
    dryRun,
  } = params;

  const propertyDefs: Record<string, BlockPropertyDef> = {};
  const blocks: Record<string, BlockStatesEntry> = {};

  // 1. Parse mojang-blocks.json for official block state property schemas
  const directMojangBlocks = path.join(metaDir, "mojang-blocks.json");
  const nestedMojangBlocks = path.join(metaDir, "vanilladata_modules", "mojang-blocks.json");
  const mojangBlocksPath = fs.existsSync(directMojangBlocks) ? directMojangBlocks : nestedMojangBlocks;
  if (fs.existsSync(mojangBlocksPath)) {
    const raw = JSON.parse(fs.readFileSync(mojangBlocksPath, "utf8")) as MojangBlocksJson;
    for (const p of raw.block_properties || []) {
      if (!p.name || !Array.isArray(p.values)) continue;
      const t: BlockPropertyDef["type"] =
        p.type === "bool" || p.type === "int" ? p.type : "string";
      propertyDefs[p.name] = {
        type: t,
        values: p.values
          .map((v) => v?.value)
          .filter((v): v is string | number | boolean =>
            typeof v === "string" || typeof v === "number" || typeof v === "boolean"
          ),
      };
    }

    for (const item of raw.data_items || []) {
      if (!item.name || !Array.isArray(item.properties) || item.properties.length === 0) continue;
      const id = stripMc(item.name);
      const props = item.properties.map((p) => String(p?.name || "")).filter(Boolean);
      if (props.length > 0) {
        blocks[id] = { properties: props };
      }
    }
  }

  // Track already exported files under outDir/textures so we never double-write
  const writtenSet = new Set<string>();
  const counter = { extraTextures: 0 };

  // 2. Scan textures/blocks for visual state textures
  const allBlockIds = new Set<string>([...localeBlockIds, ...resolveMap.blocks, ...Object.keys(blocks)]);
  const blocksTexDir = path.join(bedrockDir, "textures", "blocks");
  let blockVisualStates = 0;

  if (fs.existsSync(blocksTexDir)) {
    const texFiles = fs.readdirSync(blocksTexDir).sort();
    for (const file of texFiles) {
      if (!/\.(?:png|tga)$/i.test(file) || SKIP_TEX_SUFFIX_RE.test(file)) continue;
      const stem = file.replace(/\.(?:png|tga)$/i, "");
      const parentId = resolveBlockParentId(stem, allBlockIds, resolveMap);
      if (!parentId) continue;

      const matched = matchBlockFaceForState(stem, parentId, resolveMap);
      if (!matched) continue;

      if (!dryRun) {
        const res = materializeTextureToPng({
          bedrockDir,
          outDir,
          relNoExt: `textures/blocks/${stem}`,
          writtenSet,
        });
        if (!res) continue;
        counter.extraTextures++;
      }

      const { key, label } = formatBlockStateLabel(stem, parentId);
      const entry = blocks[parentId] || {};
      const list: BlockStateVariantSpec[] = entry.visualStates || [];
      const uniqueKey = list.some((v) => v.key === key) ? stem : key;
      list.push({
        key: uniqueKey,
        label,
        faceTextures: matched.faceTextures,
        replaceTexPath: matched.replaceTexPath,
      });
      entry.visualStates = list;
      blocks[parentId] = entry;
      blockVisualStates++;
    }
  }

  // Sort visualStates cleanly (numbered stages ascending, otherwise alphabetical)
  for (const entry of Object.values(blocks)) {
    if (!entry.visualStates || entry.visualStates.length <= 1) continue;
    entry.visualStates.sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true }));
  }

  // 3. Export Baby Entity 3D Models (`models/entities/<id>__baby.json`) & Adult Visual Variants
  const entities: Record<string, EntityFormVariantSpec[]> = {};
  let babyModels = 0;
  let entityVariants = 0;

  const entitiesDir = path.join(outDir, "models", "entities");
  if (!dryRun) {
    fs.mkdirSync(entitiesDir, { recursive: true });
  }

  for (const entityId of entityIds) {
    const list: EntityFormVariantSpec[] = [];

    const babyLoaded = entityLoader.loadBabyEntity(entityId);
    if (babyLoaded && babyLoaded.kind === "entity3d" && babyLoaded.texture && babyLoaded.bones) {
      const baseRel = normRelNoExt(babyLoaded.texture.relPath);
      let basePngPath = baseRel;
      let ovPngPath: string | undefined;

      if (!dryRun) {
        const mat = materializeTextureToPng({
          bedrockDir,
          outDir,
          relNoExt: baseRel,
          writtenSet,
          preferTga: baseRel.includes("sheep"),
          isSheep: baseRel.includes("sheep"),
        });
        if (mat) {
          basePngPath = normRelNoExt(mat.exportedRel);
          counter.extraTextures++;
        }
        if (babyLoaded.overlayTexture) {
          const ovRel = normRelNoExt(babyLoaded.overlayTexture.relPath);
          const ovMat = materializeTextureToPng({
            bedrockDir,
            outDir,
            relNoExt: ovRel,
            writtenSet,
          });
          if (ovMat) {
            ovPngPath = normRelNoExt(ovMat.exportedRel);
            counter.extraTextures++;
          }
        }

        const rawModel: Entity3DModel = {
          id: `${entityId}__baby`,
          type: "entity3d",
          source: "bedrock-entity-baby-geo",
          textureOriginSummary: "bedrock-tex",
          textureKey: basePngPath,
          textureAsset: { kind: "url", url: `${basePngPath}.png` },
          ...(ovPngPath ? { overlayTextureAsset: { kind: "url", url: `${ovPngPath}.png` } } : {}),
          textureWidth: babyLoaded.textureWidth ?? 64,
          textureHeight: babyLoaded.textureHeight ?? 64,
          bones: babyLoaded.bones,
          cameraRotation: babyLoaded.cameraRotation ?? [22, 215, 0],
          ...(babyLoaded.baseTintColor !== undefined ? { baseTintColor: babyLoaded.baseTintColor } : {}),
        };

        const cleanModel = rewriteEntityModelToUrls(
          rawModel,
          bedrockDir,
          outDir,
          writtenSet,
          counter
        );
        fs.writeFileSync(
          path.join(entitiesDir, `${entityId}__baby.json`),
          JSON.stringify(cleanModel),
          "utf8"
        );
      }

      list.push({
        key: "baby",
        label: "幼年",
        isBaby: true,
        modelId: `${entityId}__baby`,
        texturePath: basePngPath,
        ...(ovPngPath ? { overlayTexturePath: ovPngPath } : {}),
      });
      babyModels++;
      entityVariants++;
    }

    // Read default adult entity texture path from exported entity JSON if present
    let adultDefaultTex: string | undefined;
    const adultJsonPath = path.join(entitiesDir, `${entityId}.json`);
    if (fs.existsSync(adultJsonPath)) {
      try {
        const adultModel = JSON.parse(fs.readFileSync(adultJsonPath, "utf8")) as Entity3DModel;
        if (adultModel.textureAsset?.kind === "url") {
          adultDefaultTex = adultModel.textureAsset.url;
        }
      } catch {
        // ignore
      }
    }

    // Only list visual variants for entities that actually have an adult 3D model
    if (fs.existsSync(adultJsonPath) || dryRun) {
      const variants = entityLoader.listEntityVisualVariants(entityId, adultDefaultTex);
      for (const v of variants) {
        let exportedTex = normRelNoExt(v.texturePath);
        let overlayTex: string | undefined;

        if ((entityId === "villager_v2" || entityId === "zombie_villager_v2") && adultDefaultTex) {
          // On v2 villagers, biome variants (`desert`, `jungle`, etc.) replace the biome overlay layer
          if (v.texturePath.includes("/biomes/")) {
            overlayTex = exportedTex;
            exportedTex = normRelNoExt(adultDefaultTex);
          }
        }

        if (!dryRun) {
          const srcToMat = overlayTex || exportedTex;
          const mat = materializeTextureToPng({
            bedrockDir,
            outDir,
            relNoExt: srcToMat,
            writtenSet,
            preferTga: srcToMat.includes("sheep"),
            isSheep: srcToMat.includes("sheep"),
          });
          if (!mat) continue;
          counter.extraTextures++;
        }

        list.push({
          key: v.key,
          label: v.label,
          texturePath: exportedTex,
          ...(overlayTex ? { overlayTexturePath: overlayTex } : {}),
        });
        entityVariants++;
      }
    }

    if (list.length > 0) {
      entities[entityId] = list;
    }
  }

  const manifest: VariantsManifest = {
    version: bedrockVersion,
    generatedAt,
    propertyDefs,
    blocks,
    entities,
  };

  const dataDir = path.join(outDir, "data");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(path.join(dataDir, "variants.json"), JSON.stringify(manifest), "utf8");

  return {
    manifest,
    babyModels,
    blockVisualStates,
    entityVariants,
    extraTextures: counter.extraTextures,
  };
}
