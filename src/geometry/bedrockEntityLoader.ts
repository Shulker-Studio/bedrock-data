import * as fs from "fs";
import * as path from "path";
import { BedrockPack, readJsonWithComments, type ResolvedBedrockTexture, stripMcPrefix } from "../assets/bedrockPack.ts";
import type { FaceDir } from "./javaModelLoader.ts";

export interface BedrockCubeFaceUv {
    uv: [number, number];
    uv_size: [number, number];
    uv_rotation?: number;
}

export interface BedrockRawCube {
    origin?: [number, number, number];
    size?: [number, number, number];
    uv?: [number, number] | Partial<Record<FaceDir, BedrockCubeFaceUv>>;
    inflate?: number;
    mirror?: boolean;
    pivot?: [number, number, number];
    rotation?: [number, number, number];
}

export interface BedrockRawBone {
    name: string;
    parent?: string;
    pivot?: [number, number, number];
    rotation?: [number, number, number];
    bind_pose_rotation?: [number, number, number];
    inflate?: number;
    mirror?: boolean;
    neverRender?: boolean;
    reset?: boolean;
    cubes?: BedrockRawCube[];
}

export interface ParsedBedrockGeo {
    identifier: string;
    parentId?: string;
    textureWidth: number;
    textureHeight: number;
    /** False when legacy 1.8 JSON omitted texturewidth/textureheight (should match actual texture file dimensions) */
    explicitTextureSize: boolean;
    bones: BedrockRawBone[];
}

export interface EntityBoneSpec {
    name: string;
    parent?: string;
    pivot: [number, number, number];
    /** Propagating bone rotation (applies to cubes AND child bones) */
    rotation: [number, number, number];
    /** Optional animation setup translation offset [dx, dy, dz] applied to this bone's group */
    positionOffset?: [number, number, number];
    /** Optional animation setup scale [sx, sy, sz] applied to this bone's group */
    scale?: [number, number, number];
    /** Legacy 1.8 `bind_pose_rotation` (applies ONLY to this bone's own cubes, NOT child bones!) */
    bindPoseRotation?: [number, number, number];
    /** Optional translucency (e.g. `slime`'s translucent outer jelly shell `geometry.slime.armor`) */
    translucentOpacity?: number;
    neverRender: boolean;
    cubes: EntityCubeSpec[];
}

export interface EntityCubeFaceUvSpec {
    /** Pixel coordinates [u1, v1, u2, v2] in texture space (0..textureWidth, 0..textureHeight) */
    uv: [number, number, number, number];
    rotation?: number;
}

export interface EntityCubeSpec {
    from: [number, number, number];
    to: [number, number, number];
    pivot?: [number, number, number];
    rotation?: [number, number, number];
    faces: Partial<Record<FaceDir, EntityCubeFaceUvSpec>>;
}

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

interface BonePoseOverride {
    rotation?: [number, number, number];
    bindPoseRotation?: [number, number, number];
    positionOffset?: [number, number, number];
    scale?: [number, number, number];
}

const GUARDIAN_POSE: Record<string, BonePoseOverride> = {
    eye: { positionOffset: [0, 0, -8.25] },
    tailpart1: { positionOffset: [-1.5, 0, 14] },
    tailpart2: { positionOffset: [0.5, 0, 6] },
    // 12 radial spikes around the Guardian body (derived from official `animation.guardian.setup` & `spikes`)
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
    // Classic crouched 8-leg pose from `animation.spider.default_leg_pose`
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
    // 3 concentric floating rod rings derived from `animation.blaze.move`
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

/**
 * Static setup poses derived directly from Mojang's official `resource_pack/animations/*.animation.json`
 * for entities whose `.geo.json` relies on runtime animation setup (quadruped horizontal torso, crossed arms,
 * Enderman head/arms alignment, Guardian spikes, Ender Crystal floating rotation, Ender Dragon wings, Tripod legs).
 */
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
        if (format === "png") {
            return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
        }
        return { width: buf[12] | (buf[13] << 8), height: buf[14] | (buf[15] << 8) };
    } catch {
        return null;
    }
}

/**
 * Computes Bedrock Box UV pixel coordinates `[u1, v1, u2, v2]` for all 6 faces of a cube.
 */
function buildBoxFaces(
    size: [number, number, number],
    uvOrigin: [number, number],
    mirror: boolean
): Partial<Record<FaceDir, EntityCubeFaceUvSpec>> {
    const w = Math.floor(size[0]);
    const h = Math.floor(size[1]);
    const d = Math.floor(size[2]);
    const [u, v] = uvOrigin;

    // Official Bedrock Box UV layout:
    // In Bedrock's coordinate system, `-X` (west) is the mob's right side (`[u, v+d]`),
    // `+X` (east) is the mob's left side (`[u+d+w, v+d]`), and `north` (-Z) runs from `-X` (`u+d`) to `+X` (`u+d+w`).
    // Match ThreeRenderer's face corner orientations so every seam (e.g. `skeleton_horse` outer leg bones) aligns cleanly.
    let up: [number, number, number, number] = [u + d, v + d, u + d + w, v];
    let down: [number, number, number, number] = [u + d + w, v, u + d + w + w, v + d];
    let north: [number, number, number, number] = [u + d + w, v + d, u + d, v + d + h];
    let south: [number, number, number, number] = [u + d + w + d + w, v + d, u + d + w + d, v + d + h];
    let west: [number, number, number, number] = [u + d, v + d, u, v + d + h];
    let east: [number, number, number, number] = [u + d + w + d, v + d, u + d + w, v + d + h];

    if (mirror) {
        const flipU = (r: [number, number, number, number]): [number, number, number, number] => [r[2], r[1], r[0], r[3]];
        up = flipU(up);
        down = flipU(down);
        north = flipU(north);
        south = flipU(south);
        const oldEast = east;
        east = flipU(west);
        west = flipU(oldEast);
    }

    const faces: Partial<Record<FaceDir, EntityCubeFaceUvSpec>> = {};
    if (w > 0 && d > 0) {
        faces.up = { uv: up };
        faces.down = { uv: down };
    }
    if (w > 0 && h > 0) {
        faces.north = { uv: north };
        faces.south = { uv: south };
    }
    if (d > 0 && h > 0) {
        faces.east = { uv: east };
        faces.west = { uv: west };
    }
    // Support 0-thickness flat planes (e.g. `parrot` feather [0,5,4], `tropicalfish` fins [0,4,6], wings, tufts)
    // In Minecraft/Bedrock Box UV, `east` face still starts at `v + d` even when `w === 0`!
    if (w === 0 && d > 0 && h > 0) {
        faces.east = { uv: [u, v + d, u + d, v + d + h] };
    }
    if (h === 0 && w > 0 && d > 0) {
        faces.up = { uv: [u + d + w, v + d, u + d, v] };
    }
    if (d === 0 && w > 0 && h > 0) {
        faces.north = { uv: [u, v, u + w, v + h] };
    }
    return faces;
}

function buildPerFaceUvs(
    perFace: Partial<Record<FaceDir, BedrockCubeFaceUv>>,
    size: [number, number, number]
): Partial<Record<FaceDir, EntityCubeFaceUvSpec>> {
    const out: Partial<Record<FaceDir, EntityCubeFaceUvSpec>> = {};
    const [sx, sy, sz] = size;
    const dirs: FaceDir[] = ["up", "down", "north", "south", "east", "west"];
    for (const dir of dirs) {
        const spec = perFace[dir];
        if (!spec || !Array.isArray(spec.uv)) continue;
        const [u, v] = spec.uv;
        const defaultSize: [number, number] =
            dir === "east" || dir === "west" ? [sz, sy] : dir === "north" || dir === "south" ? [sx, sy] : [sx, sz];
        const [uw, vh] = Array.isArray(spec.uv_size) ? spec.uv_size : defaultSize;
        if (uw === 0 && vh === 0) continue;
        if (dir === "up") {
            // Bedrock per-face `up` UV aligns top edge with -Z and left edge with +X
            out[dir] = { uv: [u + uw, v + vh, u, v], rotation: spec.uv_rotation ?? 0 };
        } else if (dir === "down") {
            out[dir] = { uv: [u + uw, v, u, v + vh], rotation: spec.uv_rotation ?? 0 };
        } else {
            out[dir] = { uv: [u, v, u + uw, v + vh], rotation: spec.uv_rotation ?? 0 };
        }
    }
    return out;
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

        // Modern format (1.12.0+): `{ "minecraft:geometry": [ { description: {...}, bones: [...] } ] }`
        const modernList = data["minecraft:geometry"];
        if (Array.isArray(modernList)) {
            for (const raw of modernList) {
                if (!raw || typeof raw !== "object") continue;
                const obj = raw as {
                    description?: { identifier?: string; texture_width?: number; texture_height?: number };
                    bones?: BedrockRawBone[];
                };
                const fullId = obj.description?.identifier;
                if (!fullId) continue;
                const [id, parentId] = fullId.split(":");
                this.geometries.set(id, {
                    identifier: id,
                    parentId: parentId || undefined,
                    textureWidth: obj.description?.texture_width ?? 64,
                    textureHeight: obj.description?.texture_height ?? 64,
                    explicitTextureSize:
                        obj.description?.texture_width !== undefined && obj.description?.texture_height !== undefined,
                    bones: Array.isArray(obj.bones) ? obj.bones : [],
                });
            }
            return;
        }

        // Legacy format (1.8.0 / 1.10.0 / mobs.json): `{ "geometry.foo[:geometry.parent]": { texturewidth, textureheight, bones } }`
        for (const [key, val] of Object.entries(data)) {
            if (!key.startsWith("geometry.") || !val || typeof val !== "object") continue;
            const obj = val as {
                texturewidth?: number;
                textureheight?: number;
                bones?: BedrockRawBone[];
            };
            const [id, parentId] = key.split(":");
            this.geometries.set(id, {
                identifier: id,
                parentId: parentId || undefined,
                textureWidth: obj.texturewidth ?? 64,
                textureHeight: obj.textureheight ?? 32,
                explicitTextureSize: obj.texturewidth !== undefined && obj.textureheight !== undefined,
                bones: Array.isArray(obj.bones) ? obj.bones : [],
            });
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
        if (depth > 10) return null;
        const geo = this.geometries.get(geoId);
        if (!geo) return null;
        if (!geo.parentId) return geo;

        const parent = this.resolveGeoWithInheritance(geo.parentId, depth + 1);
        if (!parent) return geo;

        // Merge bones: child bones override parent bones with the same name (unless reset=true replaces cleanly).
        // For `geometry.sheep.v1.8` (wool coat inheriting `geometry.sheep.sheared.v1.8`), keep BOTH inner sheared skin cubes and outer wool cubes!
        const appendParentCubes = geo.identifier.startsWith("geometry.sheep") && Boolean(geo.parentId?.includes("sheared"));
        const boneMap = new Map<string, BedrockRawBone>();
        for (const b of parent.bones) {
            boneMap.set(b.name, { ...b });
        }
        for (const b of geo.bones) {
            const existing = boneMap.get(b.name);
            if (!existing || b.reset) {
                boneMap.set(b.name, { ...b });
            } else {
                const mergedCubes =
                    appendParentCubes && existing.cubes && b.cubes
                        ? [...existing.cubes, ...b.cubes]
                        : b.cubes ?? existing.cubes;
                boneMap.set(b.name, {
                    ...existing,
                    ...b,
                    cubes: mergedCubes,
                });
            }
        }
        return {
            identifier: geo.identifier,
            textureWidth: geo.explicitTextureSize ? geo.textureWidth : parent.textureWidth,
            textureHeight: geo.explicitTextureSize ? geo.textureHeight : parent.textureHeight,
            explicitTextureSize: geo.explicitTextureSize || parent.explicitTextureSize,
            bones: [...boneMap.values()],
        };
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

        const bones: EntityBoneSpec[] = geo.bones.map((bone) => {
            const boneMirror = Boolean(bone.mirror);
            const boneInflate = bone.inflate ?? 0;
            const pose = poseOverrides?.[bone.name];
            const rot: [number, number, number] = pose?.rotation ?? bone.rotation ?? [0, 0, 0];
            const bindPoseRot: [number, number, number] | undefined =
                pose?.bindPoseRotation ?? bone.bind_pose_rotation;
            const pivot: [number, number, number] = bone.pivot ?? [0, 0, 0];
            const neverRender = Boolean(bone.neverRender) || Boolean(hiddenBones?.has(bone.name));

            const cubes: EntityCubeSpec[] = [];
            if (!neverRender && Array.isArray(bone.cubes)) {
                for (const c of bone.cubes) {
                    if (!c.origin || !c.size) continue;
                    const inf = c.inflate ?? boneInflate;
                    const [ox, oy, oz] = c.origin;
                    const [sx, sy, sz] = c.size;
                    if (sx === 0 && sy === 0 && sz === 0) continue;

                    const from: [number, number, number] = [ox - inf, oy - inf, oz - inf];
                    const to: [number, number, number] = [ox + sx + inf, oy + sy + inf, oz + sz + inf];

                    let faces: Partial<Record<FaceDir, EntityCubeFaceUvSpec>> = {};
                    if (c.uv === undefined || Array.isArray(c.uv)) {
                        const mirror = c.mirror !== undefined ? Boolean(c.mirror) : boneMirror;
                        faces = buildBoxFaces([sx, sy, sz], c.uv ?? [0, 0], mirror);
                    } else if (typeof c.uv === "object") {
                        faces = buildPerFaceUvs(c.uv, [sx, sy, sz]);
                    }
                    if (Object.keys(faces).length === 0) continue;

                    cubes.push({
                        from,
                        to,
                        pivot: c.pivot,
                        rotation: c.rotation,
                        faces,
                    });
                }
            }

            return {
                name: bone.name,
                parent: bone.parent,
                pivot,
                rotation: rot,
                positionOffset: pose?.positionOffset,
                scale: pose?.scale,
                bindPoseRotation: bindPoseRot,
                neverRender,
                cubes,
            };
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
}
