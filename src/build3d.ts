import * as crypto from "crypto";
import * as fs from "fs";
import * as path from "path";
import {
    BedrockPack,
    buildBedrockTexturePaths,
    loadBedrockMetadata,
    stripMcPrefix,
} from "./assets/bedrockPack.ts";
import { ensureOfficialAssets } from "./assets/downloadAssets.ts";
import { buildBedrockRecipes } from "./assets/bedrockRecipes.ts";
import {
    exportBedrockTextures,
    exportCssOverlays,
    exportTrims3dAssets,
    type OverlayManifest,
} from "./assets/cssOverlays.ts";
import { buildResolveMap, EXTRA_VARIANT_ITEMS, isExtraVariantItem } from "./assets/legacyItemMap.ts";
import { buildAllLocaleDataValueDocs } from "./assets/vanillaMetadata.ts";
import {
    BedrockTextureMapper,
    type MappedTexturePayload,
} from "./geometry/bedrockTextureMapper.ts";
import {
    type FaceDir,
    JavaModelLoader,
    type ModelDisplayTransform,
    type ResolvedModelPart,
    resolveTextureVariable,
} from "./geometry/javaModelLoader.ts";
import {
    buildBedrockExclusiveModel,
    getSpecialBlockEntityGeometry,
} from "./geometry/specialBlocks.ts";
import { BedrockEntityLoader } from "./geometry/bedrockEntityLoader.ts";
import {
    type Block3DRenderJob,
    type EncodedTextureAsset,
    normalizeDisplayGui,
    type RenderFaceSpec,
    type RenderJob,
    type RenderPartSpec,
    ThreeBatchRenderer,
} from "./renderer/threeRenderer.ts";

/**
 * Bump this constant whenever camera framing, lighting, shaders, or downscaling logic
 * changes intentionally so incremental runs re-render existing icons.
 */
const RENDERER_VERSION = "v2";

interface RenderHashManifest {
    rendererVersion: string;
    sizes: number[];
    imageDirs: Record<string, string>;
    icons: Record<string, string>;
}

function stableStringify(value: unknown): string {
    if (value === null || typeof value !== "object") {
        return JSON.stringify(value);
    }
    if (Array.isArray(value)) {
        return "[" + value.map((v) => stableStringify(v)).join(",") + "]";
    }
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj).sort();
    const parts: string[] = [];
    for (const k of keys) {
        if (obj[k] === undefined) continue;
        parts.push(JSON.stringify(k) + ":" + stableStringify(obj[k]));
    }
    return "{" + parts.join(",") + "}";
}

function computeJobHash(job: RenderJob): string {
    const hash = crypto.createHash("sha256");
    hash.update(RENDERER_VERSION);
    hash.update("\0");
    hash.update(stableStringify(job));
    return hash.digest("hex").slice(0, 24);
}

export interface CliOptions {
    bedrockDir?: string;
    javaDir?: string;
    metaDir?: string;
    autoDownload: boolean;
    cacheDir: string;
    forceRefresh: boolean;
    outDir: string;
    reuseDir?: string;
    size: number;
    sizes: number[];
    exportBeDataValue: boolean;
    exportTrims3dDir?: string;
    onlyIds?: string[];
    entitiesOnly: boolean;
    dryRun: boolean;
}

export interface EntryAuditRecord {
    id: string;
    kind: "block" | "item" | "entity";
    rawId?: number;
    zh_CN: string | null;
    zh_TW: string | null;
    en_US: string | null;
    renderType: "block3d" | "entity3d" | "sprite2d" | "missing";
    source: string;
    textureOrigin: "bedrock-tex" | "mixed-tex" | "java-tex" | "none";
    /** True when a block icon is byte-identical to `item/<id>.png` and shares that file */
    sharedWithItem?: boolean;
}

const DEFAULT_TINT_COLORS: Record<string, number> = {
    grass: 0x79c05a,
    foliage: 0x59ae30,
    spruce: 0x619961,
    birch: 0x80a755,
    water: 0x3f76e4,
    lily: 0x208030,
    redstone: 0xcc1100,
    stem: 0xa0c030,
};

function getDefaultTintColor(blockId: string, itemTintColor?: number): number {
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
 * Boost framing scale for tiny 3D placed blocks (flowers, torches, lanterns, candles, pots,
 * rails, chains, levers, bells, cakes, etc.) so they fill the icon nicely.
 */
function adjustDisplayGuiForBlock(id: string, displayGui?: ModelDisplayTransform): ModelDisplayTransform | undefined {
    const clean = stripMcPrefix(id);
    if (
        clean === "torch" ||
        clean === "soul_torch" ||
        clean === "redstone_torch" ||
        clean === "copper_torch"
    ) {
        return {
            rotation: [24, 225, 0],
            translation: [0, 1.8, 0],
            scale: [1.05, 1.05, 1.05],
        };
    }
    if (clean !== "sea_lantern" && (clean === "lantern" || clean === "soul_lantern" || clean.endsWith("_lantern"))) {
        return {
            rotation: [26, 225, 0],
            translation: [0, 1.8, 0],
            scale: [0.95, 0.95, 0.95],
        };
    }
    if (clean === "candle" || clean.endsWith("_candle")) {
        return {
            rotation: [24, 225, 0],
            translation: [0, 4.0, 0],
            scale: [1.25, 1.25, 1.25],
        };
    }
    if (clean === "flower_pot") {
        return {
            rotation: [28, 225, 0],
            translation: [0, 3.2, 0],
            scale: [1.15, 1.15, 1.15],
        };
    }
    if (clean === "chain" || clean === "iron_chain" || clean.endsWith("_chain")) {
        return {
            rotation: [24, 205, 0],
            translation: [0, 0, 0],
            scale: [0.85, 0.85, 0.85],
        };
    }
    if (clean === "lever" || clean === "tripwire_hook") {
        return {
            rotation: [28, 225, 0],
            translation: [0, 2.0, 0],
            scale: [0.98, 0.98, 0.98],
        };
    }
    if (clean === "turtle_egg" || clean === "sea_pickle") {
        return {
            rotation: [28, 225, 0],
            translation: [0, 2.5, 0],
            scale: [1.05, 1.05, 1.05],
        };
    }
    if (clean === "cake") {
        return {
            rotation: [30, 225, 0],
            translation: [0, 1.2, 0],
            scale: [0.68, 0.68, 0.68],
        };
    }
    if (clean === "bell") {
        return {
            rotation: [26, 225, 0],
            translation: [0, 0.2, 0],
            scale: [0.72, 0.72, 0.72],
        };
    }
    if (clean === "rail" || clean.endsWith("_rail")) {
        return {
            rotation: [45, 225, 0],
            translation: [0, 1.8, 0],
            scale: [0.66, 0.66, 0.66],
        };
    }
    if (clean === "waterlily" || clean === "lily_pad") {
        return {
            rotation: [45, 225, 0],
            translation: [0, 2.0, 0],
            scale: [0.70, 0.70, 0.70],
        };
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
        return {
            rotation: [22, 225, 0],
            translation: [0, 0.8, 0],
            scale: [0.85, 0.85, 0.85],
        };
    }
    if (clean === "brewing_stand") {
        return {
            rotation: [28, 225, 0],
            translation: [0, 0.4, 0],
            scale: [0.68, 0.68, 0.68],
        };
    }
    if (clean === "enchanting_table") {
        return {
            rotation: [30, 225, 0],
            translation: [0, -0.3, 0],
            scale: [0.625, 0.625, 0.625],
        };
    }
    return displayGui;
}

function encodeAssetFromPayload(payload: MappedTexturePayload, dryRun: boolean): EncodedTextureAsset {
    if (dryRun) {
        return { kind: "png-data-url", dataUrl: "" };
    }
    if (payload.kind === "rgba" && payload.rgba) {
        return {
            kind: "rgba-base64",
            width: payload.rgba.width,
            height: payload.rgba.height,
            rgbaBase64: Buffer.from(payload.rgba.rgba).toString("base64"),
        };
    }
    if (payload.filePath) {
        return {
            kind: "png-data-url",
            dataUrl: "data:image/png;base64," + fs.readFileSync(payload.filePath).toString("base64"),
        };
    }
    throw new Error(`Invalid MappedTexturePayload: ${payload.key}`);
}

export function buildRenderJob(
    rawId: string,
    kind: "block" | "item",
    bedrock: BedrockPack,
    java: JavaModelLoader,
    mapper: BedrockTextureMapper,
    dryRun = false
): RenderJob | null {
    const id = stripMcPrefix(rawId);

    // 1. Check special 3D BlockEntities & panes/bars first (chest, bed, shulker_box, decorated_pot, conduit, skulls, banners, glass_pane, placed iron/copper bars)
    const special = getSpecialBlockEntityGeometry(id, bedrock, kind);
    let parts: ResolvedModelPart[] = [];
    let displayGui: ModelDisplayTransform | undefined;
    let itemTintColor: number | undefined;
    let source = "java-geo+bedrock-tex";

    // 2. Dual-form Bedrock Convention:
    //    - Technical invisible marker blocks (`barrier`, `structure_void`, `light_block_0..15`) have no
    //      in-world 3D cube and are ALWAYS rendered as their official 2D Bedrock billboard sprites.
    //    - `kind === "item"`: Follow authentic Bedrock inventory form (2D sprite for pure items and
    //      inventory-2D blocks; 3D for inventory-3D blocks).
    //    - `kind === "block"`: Render the placed 3D block form directly (only falling back to 2D sprite
    //      below if the block has no 3D placed geometry).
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
                    asset: encodeAssetFromPayload(payload, dryRun),
                    tintColor: payload.preTinted ? undefined : spriteTint,
                };
            }
        }
        // Check Java 2D item texture fallback only for pure items not defined as Bedrock blocks
        if (kind === "item") {
            const javaItemPng = java.resolveJavaTexturePath(`item/${id}`);
            if (javaItemPng && (!bedrock.getBlockDef(id) || invSpriteInfo.is2D)) {
                mapper.stats.javaFallbacks++;
                return {
                    id,
                    type: "sprite2d",
                    source: "java-item-2d",
                    textureOriginSummary: "java-tex",
                    asset: dryRun
                        ? { kind: "png-data-url", dataUrl: "" }
                        : {
                              kind: "png-data-url",
                              dataUrl: "data:image/png;base64," + fs.readFileSync(javaItemPng).toString("base64"),
                          },
                };
            }
        }
    }

    // 3. 3D block resolution pipeline:
    if (special?.replace) {
        parts = special.parts;
        displayGui = special.displayGui;
        source = special.sourceLabel;
    } else {
        // Load Java 3D block geometry (`preferPlaced3D: true` for `block` kind so dual-form blocks render placed 3D models)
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
            // Bedrock-exclusive / Bedrock-early block geometry synthesizer (border_block, allow, deny, black_concrete_stairs, etc.)
            const beExclusive = buildBedrockExclusiveModel(id, bedrock, java);
            if (beExclusive) {
                parts = beExclusive.parts;
                displayGui = beExclusive.displayGui;
                source = beExclusive.sourceLabel;
            }
        }
    }

    if (parts.length === 0) {
        // Last resort for block-kind items that only have a 2D item texture (e.g. barrier, light, structure_void)
        const fallbackSprite = bedrock.getItemSpriteTexture(id);
        if (fallbackSprite) {
            const payload = mapper.mapTexture(`bedrock:${fallbackSprite.relPath}`, id, "north");
            if (payload) {
                return {
                    id,
                    type: "sprite2d",
                    source: "bedrock-item-fallback",
                    textureOriginSummary: "bedrock-tex",
                    asset: encodeAssetFromPayload(payload, dryRun),
                };
            }
        }
        return null;
    }

    const blockFacesCache = bedrock.getBlockFaceTextures(id, true);
    const textures: Record<string, EncodedTextureAsset> = {};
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
                    textures[mapped.key] = encodeAssetFromPayload(mapped, dryRun);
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

    const textureOriginSummary: Block3DRenderJob["textureOriginSummary"] =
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

export function buildEntityRenderJob(
    rawId: string,
    bedrock: BedrockPack,
    java: JavaModelLoader,
    mapper: BedrockTextureMapper,
    entityLoader: BedrockEntityLoader,
    dryRun = false
): RenderJob | null {
    const id = stripMcPrefix(rawId);
    const loaded = entityLoader.loadEntity(id);
    if (!loaded) return null;

    if (loaded.kind === "block-alias" && loaded.blockAliasId) {
        const blockJob = buildRenderJob(loaded.blockAliasId, "block", bedrock, java, mapper, dryRun);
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
            asset: encodeAssetFromPayload(payload, dryRun),
        };
    }

    if (loaded.kind === "entity3d" && loaded.texture && loaded.bones) {
        const payload = mapper.mapTexture(`bedrock:${loaded.texture.relPath}`, id, "north");
        if (!payload) return null;
        const overlayPayload = loaded.overlayTexture
            ? mapper.mapTexture(`bedrock:${loaded.overlayTexture.relPath}`, id, "north")
            : null;
        let cargoBlock: Block3DRenderJob | undefined;
        if (loaded.cargoBlockId) {
            const cargoJob = buildRenderJob(loaded.cargoBlockId, "block", bedrock, java, mapper, dryRun);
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
            textureAsset: encodeAssetFromPayload(payload, dryRun),
            overlayTextureAsset: overlayPayload ? encodeAssetFromPayload(overlayPayload, dryRun) : undefined,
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

function parseCliArgs(argv: string[]): CliOptions {
    const opts: Partial<CliOptions> = {
        autoDownload: false,
        cacheDir: path.resolve(process.cwd(), ".cache", "mcbe-assets"),
        forceRefresh: false,
        size: 128,
        sizes: [],
        exportBeDataValue: false,
        entitiesOnly: false,
        dryRun: false,
    };

    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        const next = argv[i + 1];
        if (arg === "--bedrock-dir" && next) {
            opts.bedrockDir = next;
            i++;
        } else if (arg === "--java-dir" && next) {
            opts.javaDir = next;
            i++;
        } else if (arg === "--meta-dir" && next) {
            opts.metaDir = next;
            i++;
        } else if (arg === "--auto-download") {
            opts.autoDownload = true;
        } else if (arg === "--cache-dir" && next) {
            opts.cacheDir = next;
            i++;
        } else if (arg === "--force-refresh") {
            opts.forceRefresh = true;
        } else if (arg === "--out" && next) {
            opts.outDir = next;
            i++;
        } else if (arg === "--reuse-dir" && next) {
            opts.reuseDir = next;
            i++;
        } else if (arg === "--size" && next) {
            opts.size = parseInt(next, 10) || 128;
            i++;
        } else if (arg === "--sizes" && next) {
            opts.sizes = next
                .split(",")
                .map((s) => parseInt(s.trim(), 10))
                .filter((n) => Number.isFinite(n) && n > 0);
            i++;
        } else if (arg === "--export-bedatavalue") {
            opts.exportBeDataValue = true;
        } else if (arg === "--export-trims3d" && next) {
            opts.exportTrims3dDir = next;
            i++;
        } else if (arg === "--only" && next) {
            opts.onlyIds = next
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean);
            i++;
        } else if (arg === "--entities-only") {
            opts.entitiesOnly = true;
        } else if (arg === "--dry-run") {
            opts.dryRun = true;
        }
    }

    if (!opts.outDir || (!opts.autoDownload && (!opts.bedrockDir || !opts.javaDir))) {
        console.error(
            "Usage: node ./src/build3d.ts (--auto-download | --bedrock-dir <rp> --java-dir <assets/minecraft> [--meta-dir <meta>]) --out <outDir> [--reuse-dir <prevDataDir>] [--sizes 256,128,64,48] [--export-bedatavalue] [--only id1,id2] [--dry-run]"
        );
        process.exit(1);
    }

    const resolvedSizes =
        opts.sizes && opts.sizes.length > 0
            ? [...new Set(opts.sizes)].sort((a, b) => b - a)
            : [opts.size ?? 128];
    opts.sizes = resolvedSizes;
    opts.size = resolvedSizes[0];

    return opts as CliOptions;
}

const KNOWN_ITEM_ONLY_IDS = new Set([
    "diamond_sword",
    "creeper_spawn_egg",
]);

async function main(): Promise<void> {
    const opts = parseCliArgs(process.argv.slice(2));
    fs.mkdirSync(opts.outDir, { recursive: true });

    let bedrockDir = opts.bedrockDir;
    let javaDir = opts.javaDir;
    let metaDir = opts.metaDir;
    let recipesDir: string | undefined;
    let bedrockVersion = "local";
    let javaVersion = "local";

    if (opts.autoDownload) {
        const prepared = await ensureOfficialAssets({
            cacheDir: opts.cacheDir,
            forceRefresh: opts.forceRefresh,
        });
        bedrockDir = prepared.bedrockResourcePackDir;
        metaDir = prepared.bedrockMetaDir;
        recipesDir = prepared.bedrockRecipesDir;
        javaDir = prepared.javaAssetsDir;
        bedrockVersion = prepared.bedrockVersion;
        javaVersion = prepared.javaVersion;
    } else if (metaDir) {
        const autoRecipesDir = path.join(metaDir, "..", "..", "behavior_pack", "recipes");
        if (fs.existsSync(autoRecipesDir)) {
            recipesDir = autoRecipesDir;
        }
        for (const cand of [path.join(metaDir, "version.json"), path.join(metaDir, "..", "..", "version.json")]) {
            if (fs.existsSync(cand)) {
                try {
                    const v = JSON.parse(fs.readFileSync(cand, "utf8")) as { latest?: { version?: string } };
                    if (v.latest?.version) {
                        bedrockVersion = v.latest.version;
                        break;
                    }
                } catch {
                    // ignore
                }
            }
        }
    }

    if (!bedrockDir || !javaDir) {
        throw new Error("Missing resolved bedrockDir or javaDir");
    }

    const bedrock = new BedrockPack(bedrockDir);
    const java = new JavaModelLoader(javaDir);
    const mapper = new BedrockTextureMapper(bedrock, java);
    const entityLoader = new BedrockEntityLoader(bedrock);

    const meta = metaDir ? loadBedrockMetadata(metaDir) : null;
    const blockIdSet = new Set<string>((meta?.blocks ?? []).map((b) => stripMcPrefix(b.name)));

    type TargetItem = { id: string; kind: "block" | "item" | "entity"; rawId?: number };
    const targets: TargetItem[] = [];

    if (opts.onlyIds && opts.onlyIds.length > 0) {
        for (const raw of opts.onlyIds) {
            // Support optional `item:foo`, `block:foo`, or `entity:foo` prefix
            if (raw.startsWith("item:")) {
                targets.push({ id: raw.slice(5), kind: "item" });
            } else if (raw.startsWith("block:")) {
                targets.push({ id: raw.slice(6), kind: "block" });
            } else if (raw.startsWith("entity:")) {
                targets.push({ id: raw.slice(7), kind: "entity" });
            } else {
                const isItem =
                    KNOWN_ITEM_ONLY_IDS.has(raw) ||
                    isExtraVariantItem(raw) ||
                    raw.endsWith("_spawn_egg") ||
                    raw.endsWith("_sword") ||
                    (!blockIdSet.has(raw) && Boolean(bedrock.getItemSpriteTexture(raw)) && !bedrock.getBlockDef(raw));
                targets.push({ id: raw, kind: isItem ? "item" : "block" });
            }
        }
    } else if (meta) {
        if (!opts.entitiesOnly) {
            for (const b of meta.blocks) {
                targets.push({ id: stripMcPrefix(b.name), kind: "block", rawId: b.raw_id });
            }
            const seenItems = new Set<string>();
            for (const it of meta.items) {
                const clean = stripMcPrefix(it.name);
                seenItems.add(clean);
                targets.push({ id: clean, kind: "item", rawId: it.raw_id });
            }
            for (const variantId of EXTRA_VARIANT_ITEMS) {
                if (!seenItems.has(variantId)) {
                    seenItems.add(variantId);
                    targets.push({ id: variantId, kind: "item" });
                }
            }
        }
        for (const ent of meta.entities) {
            const clean = stripMcPrefix(ent.name);
            targets.push({ id: clean, kind: "entity", rawId: ent.raw_id });
        }
    } else {
        for (const k of Object.keys(bedrock.blocksJson)) {
            if (k === "format_version") continue;
            targets.push({ id: k, kind: "block" });
        }
    }

    const jobs: Array<{ target: TargetItem; job: RenderJob }> = [];
    const auditRecords: EntryAuditRecord[] = [];

    for (const t of targets) {
        const loc = bedrock.getLocalization(t.kind, t.id);
        const job =
            t.kind === "entity"
                ? buildEntityRenderJob(t.id, bedrock, java, mapper, entityLoader, opts.dryRun)
                : buildRenderJob(t.id, t.kind, bedrock, java, mapper, opts.dryRun);
        if (job) {
            jobs.push({ target: t, job });
            auditRecords.push({
                id: t.id,
                kind: t.kind,
                rawId: t.rawId,
                zh_CN: loc.zh_CN,
                zh_TW: loc.zh_TW,
                en_US: loc.en_US,
                renderType: job.type,
                source: job.source,
                textureOrigin: job.textureOriginSummary,
            });
        } else {
            auditRecords.push({
                id: t.id,
                kind: t.kind,
                rawId: t.rawId,
                zh_CN: loc.zh_CN,
                zh_TW: loc.zh_TW,
                en_US: loc.en_US,
                renderType: "missing",
                source: "none",
                textureOrigin: "none",
            });
        }
    }

    // Unified flat namespace layout:
    //   - `images_<size>/<id>.png`: ALL inventory items (incl. shared 3D blocks & potion/bed variants)
    //     PLUS block-only entries that have no item counterpart (`water`, `lava`, etc.).
    //   - `images_<size>/block/<id>.png`: ONLY blocks that ALSO have an item entry AND differ visually
    //     from their inventory appearance (e.g. doors, torches, lanterns, bells, candles, rails, flowers).
    //   - `images_<size>/entity/<id>.png`: ALL entities.
    const isFullRender = !opts.onlyIds?.length && !opts.entitiesOnly;
    const primarySize = opts.sizes[0];
    const imageFolderForSize = (sizeVal: number): string => {
        if (opts.exportBeDataValue) {
            return `images_${sizeVal}`;
        }
        return sizeVal === primarySize ? "icons" : `icons_${sizeVal}`;
    };
    const resolveRelFileForEntry = (slot: "root" | "block" | "entity", id: string): string => {
        if (slot === "root") return `${id}.png`;
        return `${slot}/${id}.png`;
    };
    const resolveHashKeyForEntry = (slot: "root" | "block" | "entity", id: string): string => {
        if (slot === "root") return id;
        return `${slot}/${id}`;
    };

    const nextIconsHashes: Record<string, string> = {};
    let reusedCount = 0;
    let renderedCount = 0;
    let dedupedCount = 0;

    const jobEntriesWithHash = jobs.map((entry) => ({
        ...entry,
        jobHash: computeJobHash(entry.job),
    }));
    const itemHashById = new Map<string, string>();
    for (const entry of jobEntriesWithHash) {
        if (entry.target.kind === "item") {
            itemHashById.set(entry.target.id, entry.jobHash);
        }
    }

    type EmittedJob = {
        target: TargetItem;
        job: RenderJob;
        jobHash: string;
        slot: "root" | "block" | "entity";
        hashKey: string;
        relFile: string;
    };

    const sharedBlockIds = new Set<string>();
    const distinctBlockIds = new Set<string>();
    const rootIconIds = new Set<string>();
    const emittedJobs: EmittedJob[] = [];

    for (const entry of jobEntriesWithHash) {
        const { target, job, jobHash } = entry;
        if (target.kind === "entity") {
            emittedJobs.push({
                target,
                job,
                jobHash,
                slot: "entity",
                hashKey: resolveHashKeyForEntry("entity", target.id),
                relFile: resolveRelFileForEntry("entity", target.id),
            });
            continue;
        }
        if (target.kind === "item") {
            rootIconIds.add(target.id);
            emittedJobs.push({
                target,
                job,
                jobHash,
                slot: "root",
                hashKey: resolveHashKeyForEntry("root", target.id),
                relFile: resolveRelFileForEntry("root", target.id),
            });
            continue;
        }
        // target.kind === "block":
        const itemHash = itemHashById.get(target.id);
        if (itemHash === undefined) {
            // Block-only (no item counterpart, e.g. `water`, `lava`) -> place directly in root `<id>.png`
            rootIconIds.add(target.id);
            emittedJobs.push({
                target,
                job,
                jobHash,
                slot: "root",
                hashKey: resolveHashKeyForEntry("root", target.id),
                relFile: resolveRelFileForEntry("root", target.id),
            });
        } else if (itemHash === jobHash) {
            // Identical to `item` -> already emitted in root `<id>.png`, skip duplicate!
            sharedBlockIds.add(target.id);
        } else {
            // Has both item & block with distinct visual forms -> keep placed 3D under `block/<id>.png`
            distinctBlockIds.add(target.id);
            emittedJobs.push({
                target,
                job,
                jobHash,
                slot: "block",
                hashKey: resolveHashKeyForEntry("block", target.id),
                relFile: resolveRelFileForEntry("block", target.id),
            });
        }
    }

    for (const rec of auditRecords) {
        if (rec.kind === "block" && sharedBlockIds.has(rec.id)) {
            rec.sharedWithItem = true;
        }
    }

    if (!opts.dryRun && emittedJobs.length > 0) {
        let prevManifest: RenderHashManifest | null = null;
        // Map previous hash -> relative PNG path inside `images_<size>/` (supports migrating from old `item/` & `block/` folders!)
        const prevRelByHash = new Map<string, string>();
        const prevRelByKey = new Map<string, { hash: string; relFile: string }>();
        if (opts.reuseDir) {
            const prevManifestPath = path.join(opts.reuseDir, "render-hashes.json");
            if (fs.existsSync(prevManifestPath)) {
                try {
                    prevManifest = JSON.parse(fs.readFileSync(prevManifestPath, "utf8")) as RenderHashManifest;
                    if (prevManifest?.rendererVersion === RENDERER_VERSION && prevManifest.icons) {
                        for (const [k, h] of Object.entries(prevManifest.icons)) {
                            const relFile = `${k}.png`;
                            prevRelByKey.set(k, { hash: h, relFile });
                            if (!prevRelByHash.has(h)) {
                                prevRelByHash.set(h, relFile);
                            }
                        }
                    }
                } catch {
                    prevManifest = null;
                }
            }
        }

        const outAbs = path.resolve(opts.outDir);
        const reuseAbs = opts.reuseDir ? path.resolve(opts.reuseDir) : null;
        const inPlaceReuse = reuseAbs !== null && reuseAbs === outAbs;

        if (opts.exportBeDataValue && isFullRender && !inPlaceReuse) {
            for (const s of opts.sizes) {
                const sizeDir = path.join(opts.outDir, imageFolderForSize(s));
                if (fs.existsSync(sizeDir)) {
                    fs.rmSync(sizeDir, { recursive: true, force: true });
                }
                fs.mkdirSync(sizeDir, { recursive: true });
            }
        }

        const renderGroupsByHash = new Map<string, { job: RenderJob; items: EmittedJob[] }>();
        const validFilesByDir = new Map<string, Set<string>>();

        for (const entry of emittedJobs) {
            const { job, jobHash, hashKey, relFile } = entry;
            nextIconsHashes[hashKey] = jobHash;

            for (const s of opts.sizes) {
                const dstFile = path.join(opts.outDir, imageFolderForSize(s), relFile);
                const subDir = path.dirname(dstFile);
                let set = validFilesByDir.get(subDir);
                if (!set) {
                    set = new Set();
                    validFilesByDir.set(subDir, set);
                }
                set.add(path.basename(dstFile));
            }

            let canReuse = false;
            if (opts.reuseDir && prevManifest && prevManifest.rendererVersion === RENDERER_VERSION) {
                const exactPrev = prevRelByKey.get(hashKey);
                const prevRel =
                    exactPrev && exactPrev.hash === jobHash
                        ? exactPrev.relFile
                        : prevRelByHash.get(jobHash);
                if (prevRel) {
                    const srcPaths = opts.sizes.map((s) => {
                        const prevFolder = prevManifest!.imageDirs?.[String(s)] ?? imageFolderForSize(s);
                        return {
                            size: s,
                            src: path.join(opts.reuseDir!, prevFolder, prevRel),
                            dst: path.join(opts.outDir, imageFolderForSize(s), relFile),
                        };
                    });
                    if (srcPaths.every((p) => fs.existsSync(p.src))) {
                        for (const p of srcPaths) {
                            if (path.resolve(p.src) !== path.resolve(p.dst)) {
                                fs.mkdirSync(path.dirname(p.dst), { recursive: true });
                                fs.copyFileSync(p.src, p.dst);
                            }
                        }
                        canReuse = true;
                        reusedCount++;
                    }
                }
            }

            if (!canReuse) {
                const existingGroup = renderGroupsByHash.get(jobHash);
                if (existingGroup) {
                    existingGroup.items.push(entry);
                    dedupedCount++;
                } else {
                    renderGroupsByHash.set(jobHash, { job, items: [entry] });
                }
            }
        }

        // Remove obsolete icons when updating an existing output directory in-place
        if (opts.exportBeDataValue && isFullRender && inPlaceReuse) {
            for (const s of opts.sizes) {
                const sizeRoot = path.join(opts.outDir, imageFolderForSize(s));
                for (const sub of ["", "block", "entity"]) {
                    const dir = sub ? path.join(sizeRoot, sub) : sizeRoot;
                    if (!fs.existsSync(dir)) continue;
                    const keep = validFilesByDir.get(dir) ?? new Set<string>();
                    for (const file of fs.readdirSync(dir)) {
                        if (file.endsWith(".png") && !keep.has(file)) {
                            fs.unlinkSync(path.join(dir, file));
                        }
                    }
                }
            }
        }

        const uniqueRenderGroups = [...renderGroupsByHash.values()];
        if (uniqueRenderGroups.length > 0) {
            const renderer = new ThreeBatchRenderer(primarySize);
            await renderer.init();
            const t0 = Date.now();
            try {
                let doneCount = 0;
                for (const { job, items: groupItems } of uniqueRenderGroups) {
                    const buffersBySize = await renderer.renderJobMultiSize(job, opts.sizes);
                    for (const em of groupItems) {
                        for (const [s, png] of buffersBySize.entries()) {
                            const dst = path.join(opts.outDir, imageFolderForSize(s), em.relFile);
                            fs.mkdirSync(path.dirname(dst), { recursive: true });
                            fs.writeFileSync(dst, png);
                        }
                    }
                    doneCount++;
                    renderedCount++;
                    if (!opts.exportBeDataValue || doneCount % 250 === 0 || doneCount === uniqueRenderGroups.length) {
                        const first = groupItems[0];
                        const extra = groupItems.length > 1 ? ` (+${groupItems.length - 1} shared)` : "";
                        console.log(
                            `[${doneCount}/${uniqueRenderGroups.length}] Rendered [${first.slot}] ${first.target.id}${extra} -> ${job.type} (${job.source}, ${job.textureOriginSummary})`
                        );
                    }
                }
            } finally {
                await renderer.close();
            }
            console.log(
                `Incremental summary: ${reusedCount} reused, ${renderedCount} rendered, ${dedupedCount} deduped in-run, ${sharedBlockIds.size} blocks shared in root x [${opts.sizes.join(", ")}px] in ${Date.now() - t0}ms`
            );
        } else {
            console.log(
                `Incremental summary: all ${reusedCount} icons reused unchanged (${sharedBlockIds.size} blocks shared in root, 0 rendered, Chromium skipped)`
            );
        }
    }

    // Compute detailed coverage report
    const summarize = (kind: "block" | "item" | "entity") => {
        const subset = auditRecords.filter((r) => r.kind === kind);
        const total = subset.length;
        const resolved = subset.filter((r) => r.renderType !== "missing").length;
        const bedrockPure = subset.filter((r) => r.textureOrigin === "bedrock-tex").length;
        const mixed = subset.filter((r) => r.textureOrigin === "mixed-tex").length;
        const javaOnly = subset.filter((r) => r.textureOrigin === "java-tex").length;
        const zhCN = subset.filter((r) => Boolean(r.zh_CN)).length;
        const zhTW = subset.filter((r) => Boolean(r.zh_TW)).length;
        const enUS = subset.filter((r) => Boolean(r.en_US)).length;
        const missingIds = subset.filter((r) => r.renderType === "missing").map((r) => r.id);
        return {
            total,
            resolved,
            resolvedRate: total ? `${((resolved / total) * 100).toFixed(2)}%` : "0%",
            bedrockPure,
            bedrockOrMixed: bedrockPure + mixed,
            bedrockHitRateAmongResolved: resolved ? `${(((bedrockPure + mixed) / resolved) * 100).toFixed(2)}%` : "0%",
            bedrockPureRateAmongResolved: resolved ? `${((bedrockPure / resolved) * 100).toFixed(2)}%` : "0%",
            mixed,
            javaOnly,
            localization: {
                zh_CN: zhCN,
                zh_CN_rate: total ? `${((zhCN / total) * 100).toFixed(2)}%` : "0%",
                zh_TW: zhTW,
                zh_TW_rate: total ? `${((zhTW / total) * 100).toFixed(2)}%` : "0%",
                en_US: enUS,
                en_US_rate: total ? `${((enUS / total) * 100).toFixed(2)}%` : "0%",
            },
            missingCount: missingIds.length,
            missingSample: missingIds.slice(0, 30),
        };
    };

    const totalFaces = mapper.stats.bedrockHits + mapper.stats.javaFallbacks;
    const topFallbacks = [...mapper.stats.fallbackSamples.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 20);

    const report = {
        generatedAt: new Date().toISOString(),
        dryRun: opts.dryRun,
        size: opts.size,
        faceTextureStats: {
            bedrockHits: mapper.stats.bedrockHits,
            javaFallbacks: mapper.stats.javaFallbacks,
            missingFaces: mapper.stats.missing,
            bedrockFaceHitRate: totalFaces ? `${((mapper.stats.bedrockHits / totalFaces) * 100).toFixed(2)}%` : "0%",
            topJavaFallbacks: topFallbacks,
        },
        blocks: summarize("block"),
        items: summarize("item"),
        entities: summarize("entity"),
    };

    if (opts.exportBeDataValue && metaDir) {
        const docs = buildAllLocaleDataValueDocs(bedrock, metaDir);
        for (const [locale, doc] of Object.entries(docs)) {
            fs.writeFileSync(path.join(opts.outDir, `${locale}.json`), JSON.stringify(doc, null, 2), "utf8");
        }
        const imageDirsMap = Object.fromEntries(
            opts.sizes.map((s) => [String(s), imageFolderForSize(s)])
        );
        const renderedEntityIds = auditRecords
            .filter((r) => r.kind === "entity" && r.renderType !== "missing")
            .map((r) => r.id);

        let overlaysManifest: OverlayManifest | undefined;
        if (!opts.dryRun) {
            overlaysManifest = exportCssOverlays({
                bedrockDir,
                javaDir,
                outDir: opts.outDir,
            });
            fs.copyFileSync(
                new URL("./assets/mc-overlays.css", import.meta.url),
                path.join(opts.outDir, "mc-overlays.css")
            );
            console.log(
                `Exported CSS overlays: glint=${Boolean(overlaysManifest.glint)}, trims=${overlaysManifest.trims.slots.length}x${overlaysManifest.trims.palettes.length}, bannerPatterns=${overlaysManifest.banner.patterns.length}, ui=${overlaysManifest.ui.assets.length}, effects=${overlaysManifest.ui.effects.length}`
            );
            if (opts.exportTrims3dDir) {
                const t3d = exportTrims3dAssets({
                    bedrockDir,
                    outDir: opts.exportTrims3dDir,
                });
                console.log(
                    `Exported 3D Armor Studio assets to ${opts.exportTrims3dDir}: patterns=${t3d.patterns.length}, armors=${t3d.armorMaterials.length}, wearables=${t3d.wearables.length}`
                );
            }
        }

        const texturePathIds = [
            ...rootIconIds,
            ...distinctBlockIds,
            ...docs.zh_CN.item.map((x) => x.namespace),
            ...docs.zh_CN.block.map((x) => x.namespace),
        ];
        const texturePaths = buildBedrockTexturePaths(bedrock, texturePathIds);
        if (!opts.dryRun) {
            const exportedTex = exportBedrockTextures({
                bedrockDir,
                outDir: opts.outDir,
                texturePaths,
            });
            console.log(
                `Exported raw Bedrock textures: ${exportedTex.total} (${exportedTex.copiedPng} png + ${exportedTex.convertedTga} tga->png)`
            );
        }

        const resolveMap = buildResolveMap({
            version: bedrockVersion,
            generatedAt: report.generatedAt,
            sizes: opts.sizes,
            imageDirs: imageDirsMap,
            renderedIcons: rootIconIds,
            renderedDistinctBlocks: distinctBlockIds,
            renderedEntities: renderedEntityIds,
            overlays: overlaysManifest,
            textures: texturePaths,
        });
        fs.writeFileSync(path.join(opts.outDir, "resolve-map.json"), JSON.stringify(resolveMap), "utf8");
        const recipesBundle = recipesDir ? buildBedrockRecipes(recipesDir, bedrockVersion) : null;
        if (recipesBundle && recipesBundle.totalRecipes > 0) {
            fs.writeFileSync(path.join(opts.outDir, "recipes.json"), JSON.stringify(recipesBundle), "utf8");
            console.log(
                `Exported Bedrock recipes.json: ${recipesBundle.totalRecipes} recipes across ${recipesBundle.outputCount} outputs`
            );
        }
        fs.copyFileSync(new URL("./assets/resolverClient.js", import.meta.url), path.join(opts.outDir, "resolver.js"));
        fs.copyFileSync(new URL("./assets/durability.js", import.meta.url), path.join(opts.outDir, "durability.js"));
        fs.copyFileSync(new URL("./assets/mcUi.js", import.meta.url), path.join(opts.outDir, "mc-ui.js"));

        const metaSummary = {
            generatedAt: report.generatedAt,
            bedrockVersion,
            javaGeometryVersion: javaVersion,
            rendererVersion: RENDERER_VERSION,
            layout: "flat",
            imageSizes: opts.sizes,
            imageDirs: imageDirsMap,
            locales: Object.keys(docs),
            resolveMap: "resolve-map.json",
            recipesFile: recipesBundle && recipesBundle.totalRecipes > 0 ? "recipes.json" : undefined,
            resolverScript: "resolver.js",
            durabilityScript: "durability.js",
            overlaysCss: "mc-overlays.css",
            uiScript: "mc-ui.js",
            counts: {
                block: docs.zh_CN.block.length,
                item: docs.zh_CN.item.length,
                entity: docs.zh_CN.entity.length,
                biome: docs.zh_CN.biome.length,
                effect: docs.zh_CN.effect.length,
                enchant: docs.zh_CN.enchant.length,
                potionAux: resolveMap.potions.length,
                itemVariants: EXTRA_VARIANT_ITEMS.length,
                recipes: recipesBundle?.totalRecipes ?? 0,
            },
            renderedIcons: {
                root: rootIconIds.size,
                distinctBlock: distinctBlockIds.size,
                blockSharedInRoot: sharedBlockIds.size,
                entity: renderedEntityIds.length,
                reused: reusedCount,
                rendered: renderedCount,
                deduped: dedupedCount,
                bedrockFaceHitRate: report.faceTextureStats.bedrockFaceHitRate,
            },
        };
        fs.writeFileSync(path.join(opts.outDir, "meta.json"), JSON.stringify(metaSummary, null, 2), "utf8");
        if (!opts.dryRun && Object.keys(nextIconsHashes).length > 0) {
            const sortedIcons = Object.fromEntries(
                Object.entries(nextIconsHashes).sort(([a], [b]) => a.localeCompare(b))
            );
            const hashManifest: RenderHashManifest = {
                rendererVersion: RENDERER_VERSION,
                sizes: opts.sizes,
                imageDirs: imageDirsMap,
                icons: sortedIcons,
            };
            fs.writeFileSync(
                path.join(opts.outDir, "render-hashes.json"),
                JSON.stringify(hashManifest, null, 2),
                "utf8"
            );
        }
        console.log(
            `Exported BEDataValue JSONs (${Object.keys(docs).join(", ")}) + meta.json + resolve-map.json + render-hashes.json to ${opts.outDir}`
        );
    } else {
        fs.writeFileSync(path.join(opts.outDir, "coverage-report.json"), JSON.stringify(report, null, 2), "utf8");
        fs.writeFileSync(path.join(opts.outDir, "metadata.json"), JSON.stringify(auditRecords, null, 2), "utf8");
    }

    console.log("\n=== Coverage Report ===");
    console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
