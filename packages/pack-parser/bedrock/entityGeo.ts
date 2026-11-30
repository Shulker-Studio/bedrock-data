import * as fs from "node:fs";
import * as path from "node:path";
import type {
  EntityBoneSpec,
  EntityCubeFaceUvSpec,
  EntityCubeSpec,
} from "../../schema/index.ts";
import {
  type BedrockCubeFaceUv,
  type BedrockRawBone,
  type BedrockRawCube,
  type BonePoseOverride,
  type ParsedBedrockGeo,
  buildBoxFaces,
  convertGeoBonesToEntitySpec,
  parseBedrockGeoJson,
  readImageDimensionsFromBytes,
  resolveGeoInheritance,
} from "./geoCore.ts";
import { BedrockPack, readJsonWithComments, type ResolvedBedrockTexture, stripMcPrefix } from "./pack.ts";

export type {
  BedrockCubeFaceUv,
  BedrockRawBone,
  BedrockRawCube,
  EntityBoneSpec,
  EntityCubeFaceUvSpec,
  EntityCubeSpec,
  ParsedBedrockGeo,
};

export interface LoadedBedrockEntity {
    entityId: string;
    kind: "entity3d" | "sprite2d" | "block-alias";
    /** If `kind === "block-alias"`, reuse this block ID's 3D render job (e.g. `tnt`) */
    blockAliasId?: string;
    /** Resolved official Bedrock texture */
    texture?: ResolvedBedrockTexture;
    /** Optional second layer texture composited over the base texture (e.g. villager_v2 biome clothes, trader_llama carpet) */
    overlayTexture?: ResolvedBedrockTexture;
    textureWidth?: number;
    textureHeight?: number;
    bones?: EntityBoneSpec[];
    /** Camera Euler rotation [rx, ry, rz] in degrees */
    cameraRotation?: [number, number, number];
    /** Optional flat tint multiplier applied to the base texture BEFORE compositing overlayTexture */
    baseTintColor?: number;
    /** Optional 3D block ID to mount inside/on the entity (e.g. minecart cargo, snow_golem carved pumpkin head) */
    cargoBlockId?: string;
    /** Optional explicit placement transform for `cargoBlockId` (omit for auto-seated minecart cargo) */
    cargoTransform?: { position: [number, number, number]; scale: number; rotY?: number };
    /** Optional backface culling (FrontSide) for hollow alpha-cutout skeletons */
    cullBackfaces?: boolean;
    source: string;
}

interface ClientEntityEntry {
    file: string;
    formatVersion: string;
    geometry: Record<string, string>;
    textures: Record<string, string>;
}

const ITEM_SPRITE_ENTITY_TEXTURES: Record<string, string[]> = {
    egg: ["egg"],
    ender_pearl: ["ender_pearl"],
    eye_of_ender_signal: ["ender_eye"],
    lingering_potion: ["potion_bottle_lingering"],
    snowball: ["snowball"],
    splash_potion: ["potion_bottle_splash"],
    xp_bottle: ["experience_bottle"],
    boat: ["boat_oak", "oak_boat"],
    chest_boat: ["oak_chest_boat", "chest_boat_oak"],
    dragon_fireball: ["dragon_fireball"],
    fireball: ["fireball"],
    small_fireball: ["fireball"],
    fireworks_rocket: ["fireworks"],
};

/**
 * Preferred texture keys when an entity's `textures` map has variants instead of `default`.
 */
const PREFERRED_TEX_KEYS: Record<string, string[]> = {
    axolotl: ["lucy", "wild", "default"],
    cat: ["tabby", "tuxedo", "red", "default"],
    cow: ["temperate", "default"],
    elder_guardian: ["elder", "default"],
    pig: ["temperate", "default"],
    chicken: ["temperate", "default"],
    frog: ["temperate", "default"],
    fox: ["red", "default"],
    horse: ["brown", "chestnut", "white", "default"],
    llama: ["creamy", "white", "default"],
    trader_llama: ["creamy", "white", "default"],
    mooshroom: ["red", "default"],
    ocelot: ["wild", "default"],
    panda: ["default", "normal"],
    parrot: ["red_blue", "blue", "default"],
    rabbit: ["brown", "white", "default"],
    sheep: ["default", "white"],
    tropicalfish: ["a", "b", "default"],
    villager: ["default", "villager"],
    villager_v2: ["default", "villager"],
    zombie_villager: ["default"],
    zombie_villager_v2: ["default"],
    wolf: ["default", "pale", "woods"],
    shulker: ["undyed", "purple", "default"],
    painting: ["default"],
    boat: ["oak", "default"],
    chest_boat: ["oak", "default"],
};

const PREFERRED_GEO_KEYS: Record<string, string[]> = {
    villager_v2: ["default"],
    zombie_villager_v2: ["default"],
    cow: ["temperate", "default"],
    pig: ["temperate", "default"],
    chicken: ["temperate", "default"],
    pufferfish: ["large", "mid", "default"],
    tropicalfish: ["tropicalfish_a", "default"],
    sheep: ["default", "sheared"],
};

/** Force specific entities onto clean static geometries when `.v1.8` relies on runtime animation setup */
const FORCE_GEO_OVERRIDE: Record<string, string> = {
    chest_minecart: "geometry.minecart",
    hopper_minecart: "geometry.minecart",
    tnt_minecart: "geometry.minecart",
    command_block_minecart: "geometry.minecart",
};

/** Bones hidden by default animation/equipment state (unequipped wild mobs, non-sleeping forms, etc.) */
const HIDDEN_BONES_BY_ENTITY: Record<string, Set<string>> = {
    armadillo: new Set(["body_rolled_up"]),
    fox: new Set(["head_sleeping"]),
    llama: new Set(["chest1", "chest2"]),
    trader_llama: new Set(["chest1", "chest2"]),
    horse: new Set(["Saddle", "Bridle", "BitL", "BitR", "ReinsL", "ReinsR", "BagL", "BagR", "MuleEarL", "MuleEarR"]),
    skeleton_horse: new Set(["Saddle", "Bridle", "BitL", "BitR", "ReinsL", "ReinsR", "BagL", "BagR", "MuleEarL", "MuleEarR", "EarL", "EarR", "Tail"]),
    zombie_horse: new Set(["Saddle", "Bridle", "BitL", "BitR", "ReinsL", "ReinsR", "BagL", "BagR", "MuleEarL", "MuleEarR"]),
    donkey: new Set(["Saddle", "Bridle", "BitL", "BitR", "ReinsL", "ReinsR", "BagL", "BagR", "EarL", "EarR"]),
    mule: new Set(["Saddle", "Bridle", "BitL", "BitR", "ReinsL", "ReinsR", "BagL", "BagR", "EarL", "EarR"]),
    camel: new Set(["saddle", "bridle", "reins"]),
    camel_husk: new Set(["saddle", "bridle", "reins"]),
    villager_v2: new Set(["helmet", "brim"]),
    zombie_villager_v2: new Set(["helmet", "brim"]),
    ender_dragon: new Set(["rearlegtip", "rearlegtip1", "frontlegtip", "frontlegtip1", "rearfoot", "rearfoot1", "frontfoot", "frontfoot1"]),
};

const GUARDIAN_POSE: Record<string, BonePoseOverride> = {
    eye: { positionOffset: [0, 0, -8.25] },
    tailpart1: { positionOffset: [-1.5, 0, 14] },
    tailpart2: { positionOffset: [0.5, 0, 6] },
    spikepart0: { positionOffset: [0, -9, 7], rotation: [-45, 0, 0] },
    spikepart1: { positionOffset: [0, -9, -7], rotation: [45, 0, 0] },
    spikepart2: { positionOffset: [7, -9, 0], rotation: [0, 0, -45] },
    spikepart3: { positionOffset: [-7, -9, 0], rotation: [0, 0, 45] },
    spikepart4: { positionOffset: [-7, -16, -7], rotation: [90, -45, 0] },
    spikepart5: { positionOffset: [7, -16, -7], rotation: [90, 45, 0] },
    spikepart6: { positionOffset: [7, -16, 7], rotation: [90, 135, 0] },
    spikepart7: { positionOffset: [-7, -16, 7], rotation: [90, -135, 0] },
    spikepart8: { positionOffset: [0, -23, 7], rotation: [-135, 0, 0] },
    spikepart9: { positionOffset: [0, -23, -7], rotation: [135, 0, 0] },
    spikepart10: { positionOffset: [7, -23, 0], rotation: [0, 0, -135] },
    spikepart11: { positionOffset: [-7, -23, 0], rotation: [0, 0, 135] },
};

const VILLAGER_ARMS_POSE: Record<string, BonePoseOverride> = {
    arms: { positionOffset: [0, -1, -1], rotation: [-43, 0, 0] },
};

const CAT_POSE: Record<string, BonePoseOverride> = {
    body: { bindPoseRotation: [90, 0, 0] },
    tail1: { bindPoseRotation: [90, 0, 0], rotation: [22, 0, 0] },
    tail2: { bindPoseRotation: [90, 0, 0], rotation: [26, 0, 0] },
};

const SPIDER_POSE: Record<string, BonePoseOverride> = {
    leg0: { rotation: [0, -42, 38] },
    leg1: { rotation: [0, 42, -38] },
    leg2: { rotation: [0, -18, 30] },
    leg3: { rotation: [0, 18, -30] },
    leg4: { rotation: [0, 18, 30] },
    leg5: { rotation: [0, -18, -30] },
    leg6: { rotation: [0, 42, 38] },
    leg7: { rotation: [0, -42, -38] },
};

const BLAZE_POSE: Record<string, BonePoseOverride> = {
    upperBodyParts0: { positionOffset: [7.2, 2.0, 2.8] },
    upperBodyParts1: { positionOffset: [-4.8, 1.5, 7.2] },
    upperBodyParts2: { positionOffset: [-9.2, 2.5, -4.8] },
    upperBodyParts3: { positionOffset: [2.8, 1.8, -9.2] },
    upperBodyParts4: { positionOffset: [4.0, -3.0, 4.0] },
    upperBodyParts5: { positionOffset: [-6.0, -2.5, 4.0] },
    upperBodyParts6: { positionOffset: [-6.0, -3.5, -6.0] },
    upperBodyParts7: { positionOffset: [4.0, -2.8, -6.0] },
    upperBodyParts8: { positionOffset: [3.5, -11.0, 1.3] },
    upperBodyParts9: { positionOffset: [-3.3, -10.5, 3.5] },
    upperBodyParts10: { positionOffset: [-5.5, -11.5, -3.3] },
    upperBodyParts11: { positionOffset: [1.3, -10.8, -5.5] },
};

const ENTITY_POSE_OVERRIDES: Record<string, Record<string, BonePoseOverride>> = {
    cat: CAT_POSE,
    ocelot: CAT_POSE,
    spider: SPIDER_POSE,
    cave_spider: SPIDER_POSE,
    blaze: BLAZE_POSE,
    wolf: {
        body: { bindPoseRotation: [90, 0, 0] },
        upperBody: { bindPoseRotation: [90, 0, 0], positionOffset: [0, 0, -5] },
        tail: { rotation: [55, 0, 0] },
    },
    fox: {
        body: { bindPoseRotation: [90, 0, 0] },
        tail: { bindPoseRotation: [90, 0, 0] },
    },
    llama: { body: { bindPoseRotation: [90, 0, 0] } },
    trader_llama: { body: { bindPoseRotation: [90, 0, 0] } },
    polar_bear: { body: { bindPoseRotation: [90, 0, 0] } },
    villager: VILLAGER_ARMS_POSE,
    villager_v2: VILLAGER_ARMS_POSE,
    witch: VILLAGER_ARMS_POSE,
    wandering_trader: VILLAGER_ARMS_POSE,
    evocation_illager: VILLAGER_ARMS_POSE,
    enderman: {
        head: { positionOffset: [0, 14, 0] },
        hat: { positionOffset: [0, -14, 0] },
        rightArm: { positionOffset: [-2, 0, 0] },
    },
    ender_crystal: {
        outerglass: { positionOffset: [0, 14, 0], rotation: [39.2, 14.5, -39.2] },
        innerglass: { scale: [0.875, 0.875, 0.875], rotation: [39.2, 14.5, -39.2] },
        crystal: { scale: [0.875, 0.875, 0.875], rotation: [219.2, 14.5, -39.2] },
    },
    guardian: GUARDIAN_POSE,
    elder_guardian: GUARDIAN_POSE,
    ender_dragon: {
        neck: { positionOffset: [0, -6, -13] },
        head: { positionOffset: [0, -6, -26] },
        wing: { rotation: [8, 0, -16] },
        wingtip: { positionOffset: [-9.8, 10.4, 2], rotation: [8, 0, 14] },
        wing1: { scale: [-1, 1, 1], rotation: [8, 0, 16] },
        wingtip1: { positionOffset: [121.8, 10.4, 2], scale: [-1, 1, 1], rotation: [8, 0, -14] },
        rearleg: { rotation: [55, 0, 0] },
        rearleg1: { rotation: [55, 0, 0] },
        frontleg: { rotation: [70, 0, 0] },
        frontleg1: { rotation: [70, 0, 0] },
    },
    tripod_camera: {
        leg0: { rotation: [22, 45, 0] },
        leg1: { rotation: [22, 135, 0] },
        leg2: { rotation: [22, -135, 0] },
        leg3: { rotation: [22, -45, 0] },
    },
    snow_golem: {
        // Symmetric downward-angled stick arms from `animation.snowgolem.arms`
        arm1: { positionOffset: [3.0, -2.5, 0], rotation: [0, 0, -52] },
        arm2: { positionOffset: [-3.0, -2.5, 0], scale: [-1, 1, 1], rotation: [0, 0, 52] },
    },
};

const ENTITY_BASE_TINT_COLORS: Record<string, number> = {
    tropicalfish: 0xf9801d,
};

/** Optional official Bedrock second-layer overlay texture composited on top of the base skin */
const ENTITY_OVERLAY_TEXTURES: Record<string, string> = {
    villager_v2: "textures/entity/villager2/biomes/biome_plains",
    zombie_villager_v2: "textures/entity/zombie_villager2/biomes/biome-plains-zombie",
    trader_llama: "textures/entity/llama/decor/trader_llama_decor",
    tropicalfish: "textures/entity/fish/tropical_a_pattern_1",
};

const ENTITY_ATTACHED_BLOCKS: Record<
    string,
    { blockId: string; transform?: { position: [number, number, number]; scale: number; rotY?: number } }
> = {
    chest_minecart: { blockId: "chest" },
    hopper_minecart: { blockId: "hopper" },
    tnt_minecart: { blockId: "tnt" },
    command_block_minecart: { blockId: "command_block" },
    snow_golem: { blockId: "carved_pumpkin", transform: { position: [0, 19.8, 0], scale: 0.625, rotY: 0 } },
};

function readTexturePixelDimensions(filePath: string, format: "png" | "tga"): { width: number; height: number } | null {
    try {
        const fd = fs.openSync(filePath, "r");
        const buf = Buffer.alloc(24);
        fs.readSync(fd, buf, 0, 24, 0);
        fs.closeSync(fd);
        return readImageDimensionsFromBytes(buf, format);
    } catch {
        return null;
    }
}

function scoreEntityFile(entry: ClientEntityEntry): number {
    let score = 0;
    const f = entry.file.toLowerCase();
    if (f.includes("v3")) score += 30;
    else if (f.includes("v2")) score += 20;
    else if (f.includes("v1.0") || f.includes("_v1")) score -= 20;
    const fv = entry.formatVersion || "";
    if (fv.startsWith("1.10") || fv.startsWith("1.12") || fv.startsWith("1.2")) score += 10;
    return score;
}

export class BedrockEntityLoader {
    private readonly bedrock: BedrockPack;
    private readonly geometries = new Map<string, ParsedBedrockGeo>();
    private readonly clientEntities = new Map<string, ClientEntityEntry>();

    constructor(bedrock: BedrockPack) {
        this.bedrock = bedrock;
        this.loadAllGeometries();
        this.loadAllClientEntities();
    }

    private indexGeoFile(filePath: string): void {
        const data = readJsonWithComments<Record<string, unknown>>(filePath);
        if (!data) return;
        for (const parsed of parseBedrockGeoJson(data)) {
            this.geometries.set(parsed.identifier, parsed);
        }
    }

    private loadAllGeometries(): void {
        const modelsDir = path.join(this.bedrock.resourcePackDir, "models");
        const mobsPath = path.join(modelsDir, "mobs.json");
        if (fs.existsSync(mobsPath)) {
            this.indexGeoFile(mobsPath);
        }

        const entityModelsDir = path.join(modelsDir, "entity");
        if (fs.existsSync(entityModelsDir)) {
            const files = fs
                .readdirSync(entityModelsDir)
                .filter((f) => f.endsWith(".json"))
                // Load legacy `.v1.0.` first so newer files win on duplicate identifiers
                .sort((a, b) => {
                    const aLegacy = a.includes(".v1.0.") ? 0 : 1;
                    const bLegacy = b.includes(".v1.0.") ? 0 : 1;
                    return aLegacy - bLegacy || a.localeCompare(b);
                });
            for (const f of files) {
                this.indexGeoFile(path.join(entityModelsDir, f));
            }
        }
    }

    private loadAllClientEntities(): void {
        const entityDir = path.join(this.bedrock.resourcePackDir, "entity");
        if (!fs.existsSync(entityDir)) return;

        const grouped = new Map<string, ClientEntityEntry[]>();
        for (const f of fs.readdirSync(entityDir)) {
            if (!f.endsWith(".json")) continue;
            const data = readJsonWithComments<Record<string, unknown>>(path.join(entityDir, f));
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
            const id = stripMcPrefix(desc.identifier);
            const entry: ClientEntityEntry = {
                file: f,
                formatVersion: String(data?.format_version ?? ""),
                geometry: desc.geometry ?? {},
                textures: desc.textures ?? {},
            };
            const arr = grouped.get(id) ?? [];
            arr.push(entry);
            grouped.set(id, arr);
        }

        for (const [id, entries] of grouped.entries()) {
            entries.sort((a, b) => scoreEntityFile(b) - scoreEntityFile(a));
            this.clientEntities.set(id, entries[0]);
        }
    }

    private resolveGeoWithInheritance(geoId: string, depth = 0): ParsedBedrockGeo | null {
        return resolveGeoInheritance(this.geometries, geoId, depth);
    }

    private pickFromRecord(
        rec: Record<string, string>,
        preferredKeys: string[] | undefined,
        fallbackFilter?: (key: string, val: string) => boolean
    ): string | null {
        if (preferredKeys) {
            for (const k of preferredKeys) {
                if (rec[k]) return rec[k];
            }
        }
        if (rec.default) return rec.default;
        for (const [k, v] of Object.entries(rec)) {
            if (!fallbackFilter || fallbackFilter(k, v)) return v;
        }
        const vals = Object.values(rec);
        return vals.length > 0 ? vals[0] : null;
    }

    public loadEntity(rawId: string): LoadedBedrockEntity | null {
        const id = stripMcPrefix(rawId);

        // Special entity alias: `tnt` renders as the 3D TNT block
        if (id === "tnt") {
            return {
                entityId: id,
                kind: "block-alias",
                blockAliasId: "tnt",
                source: "bedrock-entity-block-alias",
            };
        }

        // Item-sprite entities (snowball, egg, ender_pearl, potions, boats without .geo.json)
        if (ITEM_SPRITE_ENTITY_TEXTURES[id]) {
            for (const alias of ITEM_SPRITE_ENTITY_TEXTURES[id]) {
                const tex = this.bedrock.getItemSpriteTexture(alias) ?? this.bedrock.resolveItemTextureByName(alias);
                if (tex) {
                    return {
                        entityId: id,
                        kind: "sprite2d",
                        texture: tex,
                        source: "bedrock-entity-sprite2d",
                    };
                }
            }
        }

        const ce = this.clientEntities.get(id);
        if (!ce) return null;

        // Pick primary geometry (avoid baby / armor / saddle / charged / wool overlay geometries)
        const geoId =
            FORCE_GEO_OVERRIDE[id] ??
            this.pickFromRecord(
                ce.geometry,
                PREFERRED_GEO_KEYS[id],
                (k, v) =>
                    !k.includes("baby") &&
                    !k.includes("charged") &&
                    !k.includes("armor") &&
                    !k.includes("saddle") &&
                    !v.includes("baby")
            );
        if (!geoId) return null;

        // Pick primary texture (avoid emissive eyes / sheared / baby / collar overlays)
        const texRel = this.pickFromRecord(
            ce.textures,
            PREFERRED_TEX_KEYS[id],
            (k, v) =>
                !k.includes("baby") &&
                !k.includes("eye") &&
                !k.includes("glow") &&
                !k.includes("saddle") &&
                !k.includes("armor") &&
                !k.includes("collar") &&
                !k.includes("overlay") &&
                !v.includes("baby")
        );
        if (!texRel) return null;

        const resolvedTex = this.bedrock.resolveTextureFile(texRel, false);
        if (!resolvedTex) return null;
        const texture: ResolvedBedrockTexture = {
            relPath: texRel,
            filePath: resolvedTex.filePath,
            format: resolvedTex.format,
        };

        if (geoId === "geometry.item_sprite") {
            return {
                entityId: id,
                kind: "sprite2d",
                texture,
                source: "bedrock-entity-sprite2d",
            };
        }

        const geo = this.resolveGeoWithInheritance(geoId);
        if (!geo || geo.bones.length === 0) return null;

        const hiddenBones = HIDDEN_BONES_BY_ENTITY[id];
        const poseOverrides = ENTITY_POSE_OVERRIDES[id];

        // When legacy 1.8 .geo.json omits texturewidth/textureheight (e.g. `sheep.geo.json`, `villager.geo.json`),
        // match the actual texture file's pixel dimensions (e.g. 64x64) instead of guessing 64x32!
        let textureWidth = geo.textureWidth;
        let textureHeight = geo.textureHeight;
        if (!geo.explicitTextureSize) {
            const actualDims = readTexturePixelDimensions(texture.filePath, texture.format);
            if (actualDims && actualDims.width > 0 && actualDims.height > 0) {
                textureWidth = actualDims.width;
                textureHeight = actualDims.height;
            }
        }

        const bones: EntityBoneSpec[] = convertGeoBonesToEntitySpec(geo, {
            hiddenBones,
            poseOverrides,
        });

        // Append Slime's official translucent outer gel shell (`geometry.slime.armor` `cube` bone)
        if (id === "slime") {
            const armorGeo = this.resolveGeoWithInheritance("geometry.slime.armor");
            const outerCubeBone = armorGeo?.bones.find((b) => b.name === "cube");
            const rawCube = outerCubeBone?.cubes?.[0];
            if (outerCubeBone && rawCube?.origin && rawCube.size) {
                const [ox, oy, oz] = rawCube.origin;
                const [sx, sy, sz] = rawCube.size;
                const faces = buildBoxFaces(
                    [sx, sy, sz],
                    Array.isArray(rawCube.uv) ? rawCube.uv : [0, 0],
                    Boolean(rawCube.mirror)
                );
                bones.push({
                    name: "slime_outer",
                    pivot: outerCubeBone.pivot ?? [0, 24, 0],
                    rotation: [0, 0, 0],
                    translucentOpacity: 0.6,
                    neverRender: false,
                    cubes: [
                        {
                            from: [ox, oy, oz],
                            to: [ox + sx, oy + sy, oz + sz],
                            faces,
                        },
                    ],
                });
            }
        }

        const totalCubes = bones.reduce((acc, b) => acc + b.cubes.length, 0);
        if (totalCubes === 0) return null;

        let overlayTexture: ResolvedBedrockTexture | undefined;
        const overlayRel = ENTITY_OVERLAY_TEXTURES[id];
        if (overlayRel) {
            const resolvedOv = this.bedrock.resolveTextureFile(overlayRel, false);
            if (resolvedOv) {
                overlayTexture = {
                    relPath: overlayRel,
                    filePath: resolvedOv.filePath,
                    format: resolvedOv.format,
                };
            }
        }

        return {
            entityId: id,
            kind: "entity3d",
            texture,
            overlayTexture,
            textureWidth,
            textureHeight,
            bones,
            cameraRotation: id === "ender_dragon" ? [28, 225, 0] : [22, 215, 0],
            baseTintColor: ENTITY_BASE_TINT_COLORS[id],
            cargoBlockId: ENTITY_ATTACHED_BLOCKS[id]?.blockId,
            cargoTransform: ENTITY_ATTACHED_BLOCKS[id]?.transform,
            source: "bedrock-geo-3d",
        };
    }

    public loadBabyEntity(rawId: string): LoadedBedrockEntity | null {
        const id = stripMcPrefix(rawId);
        const ce = this.clientEntities.get(id);
        if (!ce) return null;

        let babyGeoId: string | null = ce.geometry.baby || null;
        if (!babyGeoId) {
            for (const [k, v] of Object.entries(ce.geometry)) {
                if ((/baby/i.test(k) || /baby/i.test(v)) && !/armor|saddle|decor/i.test(k)) {
                    babyGeoId = v;
                    break;
                }
            }
        }
        if (!babyGeoId) return null;

        const geo = this.resolveGeoWithInheritance(babyGeoId);
        if (!geo || geo.bones.length === 0) return null;

        const preferredBabyKeys = [
            "baby",
            "baby_default",
            "baby_pale_default",
            "baby_lucy",
            "baby_tabby",
            "baby_base_brown",
            "baby_brown",
            "baby_creamy",
            "baby_red",
            "baby_wild",
            "baby_base",
            "baby_donkey",
            "baby_mule",
            "baby_skeleton",
            "baby_zombie",
        ];
        const babyTexRel =
            this.pickFromRecord(
                ce.textures,
                preferredBabyKeys,
                (k, v) =>
                    (/baby/i.test(k) || /baby/i.test(v)) &&
                    !/armor|collar|markings|decor|tame|angry|sleep|eye|glow|cold|warm|snow|suffocated|desert|jungle|savanna|swamp|taiga|plains/i.test(
                        k
                    )
            ) ??
            this.pickFromRecord(ce.textures, PREFERRED_TEX_KEYS[id]);
        if (!babyTexRel) return null;

        const resolvedTex = this.bedrock.resolveTextureFile(babyTexRel, babyTexRel.includes("sheep"));
        if (!resolvedTex) return null;
        const texture: ResolvedBedrockTexture = {
            relPath: babyTexRel,
            filePath: resolvedTex.filePath,
            format: resolvedTex.format,
        };

        let textureWidth = geo.textureWidth;
        let textureHeight = geo.textureHeight;
        if (!geo.explicitTextureSize) {
            const actualDims = readTexturePixelDimensions(texture.filePath, texture.format);
            if (actualDims && actualDims.width > 0 && actualDims.height > 0) {
                textureWidth = actualDims.width;
                textureHeight = actualDims.height;
            }
        }

        const bones: EntityBoneSpec[] = convertGeoBonesToEntitySpec(geo, {
            hiddenBones: HIDDEN_BONES_BY_ENTITY[id],
        });
        if (bones.reduce((acc, b) => acc + b.cubes.length, 0) === 0) return null;

        let overlayTexture: ResolvedBedrockTexture | undefined;
        const babyOverlayRel = ce.textures.baby_plains;
        if (babyOverlayRel) {
            const resolvedOv = this.bedrock.resolveTextureFile(babyOverlayRel, false);
            if (resolvedOv) {
                overlayTexture = {
                    relPath: babyOverlayRel,
                    filePath: resolvedOv.filePath,
                    format: resolvedOv.format,
                };
            }
        }

        return {
            entityId: `${id}__baby`,
            kind: "entity3d",
            texture,
            overlayTexture,
            textureWidth,
            textureHeight,
            bones,
            cameraRotation: [22, 215, 0],
            baseTintColor: ENTITY_BASE_TINT_COLORS[id],
            source: "bedrock-entity-baby-geo",
        };
    }

    public listEntityVisualVariants(
        rawId: string,
        adultDefaultTexRel?: string
    ): Array<{ key: string; label: string; texturePath: string }> {
        const id = stripMcPrefix(rawId);
        const ce = this.clientEntities.get(id);
        if (!ce) return [];

        const defaultNorm = adultDefaultTexRel
            ? adultDefaultTexRel.replace(/\\/g, "/").replace(/\.(png|tga)$/i, "").toLowerCase()
            : "";

        const out: Array<{ key: string; label: string; texturePath: string }> = [];
        const seenPaths = new Set<string>();
        if (defaultNorm) seenPaths.add(defaultNorm);

        for (const [k, rawPath] of Object.entries(ce.textures)) {
            if (!rawPath || typeof rawPath !== "string") continue;
            const kl = k.toLowerCase();
            const vl = rawPath.toLowerCase();
            if (
                /baby|armor|collar|saddle|markings|decor|eye|glow|overlay|sheared|sleep|base\d|level_|prof_|^default$/.test(
                    kl
                ) ||
                /_baby(?:$|_)|baby_/i.test(vl)
            ) {
                continue;
            }
            // Skip villager profession/biome layers on `villager_v2` (they composite differently)
            if ((id === "villager_v2" || id === "zombie_villager_v2") && /villager/.test(kl)) continue;

            const norm = rawPath.replace(/\\/g, "/").replace(/\.(png|tga)$/i, "");
            const normLower = norm.toLowerCase();
            if (seenPaths.has(normLower)) continue;
            seenPaths.add(normLower);

            const resolved = this.bedrock.resolveTextureFile(norm, norm.includes("sheep"));
            if (!resolved) continue;

            out.push({
                key: k,
                label: formatEntityVariantLabel(k),
                texturePath: norm,
            });
            if (out.length >= 12) break;
        }
        return out;
    }
}

const ENTITY_VARIANT_ZH: Record<string, string> = {
    angry: "愤怒",
    nectar: "采蜜",
    angry_nectar: "愤怒采蜜",
    warm: "暖带",
    cold: "寒带",
    temperate: "温带",
    arctic: "北极雪狐",
    snow: "雪地",
    snowy: "雪地",
    red: "红色",
    brown: "棕色",
    white: "白色",
    black: "黑色",
    gray: "灰色",
    creamy: "奶油色",
    chestnut: "栗色",
    darkbrown: "深棕",
    blue: "蓝色",
    cyan: "青色",
    gold: "金色",
    wild: "野生",
    lucy: "露西粉",
    tabby: "虎斑",
    tuxedo: "奶牛猫",
    siamese: "暹罗",
    british: "英短",
    calico: "三花",
    persian: "波斯",
    ragdoll: "布偶",
    jellie: "Jellie",
    all_black: "黑猫",
    shooting: "发射",
    suffocated: "受冻",
    screaming: "尖叫",
    charged: "闪电充能",
    invulnerable: "无敌护盾",
    pale: "苍白",
    ashen: "灰白",
    rusty: "锈棕",
    spotted: "斑点",
    striped: "条纹",
    woods: "森林",
    lazy: "懒惰",
    worried: "发愁",
    playful: "顽皮",
    weak: "虚弱",
    aggressive: "好斗",
    splotched: "斑点",
    salt: "胡椒盐",
    toast: "Toast",
    green: "绿色",
    silver: "银色",
    yellow_blue: "黄蓝",
    tame: "驯服",
    dry: "干燥",
    wet: "湿润",
    desert: "沙漠",
    jungle: "丛林",
    plains: "平原",
    savanna: "热带草原",
    swamp: "沼泽",
    taiga: "针叶林",
    desert_zombie: "沙漠",
    jungle_zombie: "丛林",
    plains_zombie: "平原",
    savanna_zombie: "热带草原",
    swamp_zombie: "沼泽",
    taiga_zombie: "针叶林",
};

function formatEntityVariantLabel(key: string): string {
    const clean = key.toLowerCase().replace(/^base_/, "").replace(/_default$/, "");
    if (ENTITY_VARIANT_ZH[clean]) return ENTITY_VARIANT_ZH[clean];
    const parts = clean.split("_").map((p) => ENTITY_VARIANT_ZH[p] || p);
    return parts.join("·");
}
