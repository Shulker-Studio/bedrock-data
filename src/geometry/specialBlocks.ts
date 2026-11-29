import * as path from "path";
import * as fs from "fs";
import { BedrockPack, stripMcPrefix } from "../assets/bedrockPack.ts";
import {
    type FaceDir,
    JavaModelLoader,
    type ModelDisplayTransform,
    type ModelElement,
    type ModelElementFace,
    type ResolvedModelPart,
} from "./javaModelLoader.ts";

export interface SpecialBlockGeometry {
    /** If true, replaces the Java block model completely; if false, overlays on top of it (e.g. enchanting table book) */
    replace: boolean;
    parts: ResolvedModelPart[];
    displayGui?: ModelDisplayTransform;
    sourceLabel: string;
}

const ALL_DIRS: FaceDir[] = ["up", "down", "north", "south", "east", "west"];

function cubeFaces(tex: Record<FaceDir, string>): Partial<Record<FaceDir, ModelElementFace>> {
    return {
        up: { texture: tex.up },
        down: { texture: tex.down },
        north: { texture: tex.north },
        south: { texture: tex.south },
        east: { texture: tex.east },
        west: { texture: tex.west },
    };
}

/**
 * Generates exact Bedrock-texture-verified 3D geometry for Minecraft BlockEntities
 * (chest, trapped_chest, ender_chest, copper chests, beds, shulker boxes, enchanting table floating book, etc.).
 * All pixel UVs below were verified directly against Mojang's official `bedrock-samples` entity PNGs.
 */
export function getSpecialBlockEntityGeometry(
    rawId: string,
    bedrock: BedrockPack,
    kind: "block" | "item" = "block"
): SpecialBlockGeometry | null {
    const id = stripMcPrefix(rawId);

    // 1. Chests (normal, trapped, ender, copper variants)
    // Verified against `bedrock/textures/entity/chest/normal.png` (64x64):
    //   Lid top solid wood = (14,0)-(28,14), Lid bottom hollow = (28,0)-(42,14)
    //   Lid front (with latch notch) = (14,14)-(28,19), sides = (0,14)-(14,19) & (28,14)-(42,19), back = (42,14)-(56,19)
    //   Base bottom wood = (28,19)-(42,33), Base front = (14,33)-(28,43), sides = (0,33)-(14,43) & (28,33)-(42,43), back = (42,33)-(56,43)
    //   Latch = (0,0)-(6,5)
    if (
        id === "chest" ||
        id === "trapped_chest" ||
        id === "ender_chest" ||
        id.endsWith("_copper_chest") ||
        id === "copper_chest"
    ) {
        let texRel = "textures/entity/chest/normal";
        if (id === "ender_chest") texRel = "textures/entity/chest/ender";
        else if (id === "trapped_chest") texRel = "textures/entity/chest/trapped";
        else if (id.includes("oxidized")) texRel = "textures/entity/chest/copper_oxidized";
        else if (id.includes("weathered")) texRel = "textures/entity/chest/copper_weathered";
        else if (id.includes("exposed")) texRel = "textures/entity/chest/copper_exposed";
        else if (id.includes("copper_chest")) texRel = "textures/entity/chest/copper_default";

        const hasBedrockTex = bedrock.resolveTextureFile(texRel, false) !== null;
        const texRef = hasBedrockTex ? `bedrock:${texRel}` : texRel.replace(/^textures\//, "");

        const u = (px: number) => px / 4; // 64x64 -> 16 UV units
        return {
            replace: true,
            sourceLabel: hasBedrockTex ? "bedrock-entity-3d" : "java-entity-3d",
            // Standard GUI angle [30, 225, 0]: north (-Z) faces front-right directly toward camera!
            displayGui: { rotation: [30, 225, 0], translation: [0, 0, 0], scale: [0.625, 0.625, 0.625] },
            parts: [
                {
                    rotX: 0,
                    rotY: 0,
                    textures: { chest: texRef },
                    elements: [
                        // Base box [1, 0, 1] -> [15, 9.5, 15] (omitting hidden top to prevent any seam)
                        {
                            from: [1, 0, 1],
                            to: [15, 9.5, 15],
                            faces: {
                                down: { texture: "#chest", uv: [u(28), u(19), u(42), u(33)] },
                                north: { texture: "#chest", uv: [u(14), u(33.5), u(28), u(43)] },
                                south: { texture: "#chest", uv: [u(42), u(33.5), u(56), u(43)] },
                                east: { texture: "#chest", uv: [u(0), u(33.5), u(14), u(43)] },
                                west: { texture: "#chest", uv: [u(28), u(33.5), u(42), u(43)] },
                            },
                        },
                        // Lid box [1, 9.5, 1] -> [15, 14.5, 15]
                        {
                            from: [1, 9.5, 1],
                            to: [15, 14.5, 15],
                            faces: {
                                up: { texture: "#chest", uv: [u(14), u(0), u(28), u(14)] },
                                down: { texture: "#chest", uv: [u(28), u(0), u(42), u(14)] },
                                north: { texture: "#chest", uv: [u(14), u(14), u(28), u(19)] },
                                south: { texture: "#chest", uv: [u(42), u(14), u(56), u(19)] },
                                east: { texture: "#chest", uv: [u(0), u(14), u(14), u(19)] },
                                west: { texture: "#chest", uv: [u(28), u(14), u(42), u(19)] },
                            },
                        },
                        // Silver metal latch protruding on the north (-Z) front face [7, 7, 0] -> [9, 11, 1]
                        {
                            from: [7, 7, 0],
                            to: [9, 11, 1],
                            faces: {
                                up: { texture: "#chest", uv: [u(1), u(0), u(3), u(1)] },
                                down: { texture: "#chest", uv: [u(3), u(0), u(5), u(1)] },
                                north: { texture: "#chest", uv: [u(1), u(1), u(3), u(5)] },
                                south: { texture: "#chest", uv: [u(4), u(1), u(6), u(5)] },
                                east: { texture: "#chest", uv: [u(0), u(1), u(1), u(5)] },
                                west: { texture: "#chest", uv: [u(3), u(1), u(4), u(5)] },
                            },
                        },
                    ],
                },
            ],
        };
    }

    // 2. Beds (`bed`, `<color>_bed`, `straw_bed`)
    // In Minecraft: Bedrock Edition:
    //   - Inventory items (`kind === "item"`): use dedicated 2D pixel-art item icons
    //     (`textures/items/bed_<color>.png` and `textures/items/straw_bed.png`) — return `null` here
    //     so `build3d.ts` renders the official Bedrock 2D item sprite!
    //   - Placed blocks (`kind === "block"`): render full 3D placed bed geometry.
    if (id === "bed" || id.endsWith("_bed")) {
        if (kind === "item") {
            return null;
        }

        // 2a. Straw Bed (`straw_bed`): load official Bedrock 3D `straw_bed_head.geo.json` + `straw_bed_foot.geo.json`
        if (id === "straw_bed") {
            const headPath = path.join(bedrock.resourcePackDir, "models", "blocks", "straw_bed_head.geo.json");
            const footPath = path.join(bedrock.resourcePackDir, "models", "blocks", "straw_bed_foot.geo.json");
            if (fs.existsSync(headPath) && fs.existsSync(footPath)) {
                const elements: ModelElement[] = [];
                const loadGeo = (filePath: string, zShift: number) => {
                    const geoJson = JSON.parse(fs.readFileSync(filePath, "utf8")) as {
                        "minecraft:geometry"?: Array<{
                            description?: { texture_width?: number; texture_height?: number };
                            bones?: Array<{
                                cubes?: Array<{
                                    origin: [number, number, number];
                                    size: [number, number, number];
                                    uv?: Record<string, { uv: [number, number]; uv_size: [number, number]; uv_rotation?: number }>;
                                }>;
                            }>;
                        }>;
                    };
                    const geo = geoJson["minecraft:geometry"]?.[0];
                    const tw = geo?.description?.texture_width || 16;
                    const th = geo?.description?.texture_height || 16;
                    const su = 16 / tw;
                    const sv = 16 / th;
                    for (const bone of geo?.bones ?? []) {
                        for (const cube of bone.cubes ?? []) {
                            const [ox, oy, oz] = cube.origin;
                            const [sx, sy, sz] = cube.size;
                            const from: [number, number, number] = [ox + 8, oy, oz + 8 + zShift];
                            const to: [number, number, number] = [
                                ox + 8 + sx,
                                oy + sy,
                                oz + 8 + sz + zShift,
                            ];
                            const faces: Partial<Record<FaceDir, ModelElementFace>> = {};
                            for (const dir of ALL_DIRS) {
                                const f = cube.uv?.[dir];
                                if (!f) continue;
                                const [u0, v0] = f.uv;
                                const [us, vs] = f.uv_size;
                                // Slight 0.015 UV inset avoids sampling adjacent opaque texels on thin frill quads
                                const eps = 0.015;
                                const uStart = u0 * su + (us >= 0 ? eps : -eps);
                                const vStart = v0 * sv + (vs >= 0 ? eps : -eps);
                                const uEnd = (u0 + us) * su - (us >= 0 ? eps : -eps);
                                const vEnd = (v0 + vs) * sv - (vs >= 0 ? eps : -eps);
                                faces[dir] = {
                                    texture: "#straw",
                                    uv: [uStart, vStart, uEnd, vEnd],
                                    rotation: f.uv_rotation,
                                };
                            }
                            if (Object.keys(faces).length > 0) {
                                elements.push({ from, to, faces });
                            }
                        }
                    }
                };
                // Foot spans z = -8..+8, Head spans z = +8..+24 (pillow at +Z)
                loadGeo(footPath, -8);
                loadGeo(headPath, 8);
                if (elements.length > 0) {
                    return {
                        replace: true,
                        sourceLabel: "bedrock-geo-3d",
                        // Rotation [30, 135, 0] puts pillow (+Z) at back-right and foot (-Z) at front-left
                        displayGui: { rotation: [30, 135, 0], translation: [0, 1.2, 0], scale: [0.41, 0.41, 0.41] },
                        parts: [
                            {
                                rotX: 0,
                                rotY: 0,
                                textures: { straw: "bedrock:textures/blocks/straw_bed" },
                                elements,
                            },
                        ],
                    };
                }
            }
        }

        // 2b. Standard Wool Beds (`bed`, `<color>_bed`) placed 3D geometry
        // Verified against `bedrock/textures/entity/bed/red.png` (64x64):
        const rawColor = id === "bed" ? "red" : id.replace(/_bed$/, "");
        const beColor = rawColor === "light_gray" ? "silver" : rawColor;
        const texRel = `textures/entity/bed/${beColor}`;
        const fallbackRel = `textures/entity/bed/${rawColor}`;
        const resolvedRel =
            bedrock.resolveTextureFile(texRel, false) !== null
                ? texRel
                : bedrock.resolveTextureFile(fallbackRel, false) !== null
                    ? fallbackRel
                    : "textures/entity/bed/red";
        const texRef = `bedrock:${resolvedRel}`;
        const u = (px: number) => px / 4; // 64x64

        const legBoxes: Array<[number, number, number, number, number, number]> = [
            [0, 0, -8, 3, 3, -5],
            [13, 0, -8, 16, 3, -5],
            [0, 0, 21, 3, 3, 24],
            [13, 0, 21, 16, 3, 24],
        ];

        const legElements: ModelElement[] = legBoxes.map(([x1, y1, z1, x2, y2, z2]) => ({
            from: [x1, y1, z1],
            to: [x2, y2, z2],
            faces: {
                up: { texture: "#bed", uv: [u(3), u(38), u(6), u(41)] },
                down: { texture: "#bed", uv: [u(6), u(38), u(9), u(41)] },
                north: { texture: "#bed", uv: [u(0), u(41), u(3), u(44)] },
                south: { texture: "#bed", uv: [u(3), u(41), u(6), u(44)] },
                east: { texture: "#bed", uv: [u(6), u(41), u(9), u(44)] },
                west: { texture: "#bed", uv: [u(9), u(41), u(12), u(44)] },
            },
        }));

        return {
            replace: true,
            sourceLabel: "bedrock-entity-3d",
            // Rotation [30, 315, 0]: matches in-game Bedrock inventory (pillow at back-right, foot at front-left)
            displayGui: { rotation: [30, 315, 0], translation: [0, 0.5, 0], scale: [0.47, 0.47, 0.47] },
            parts: [
                {
                    rotX: 0,
                    rotY: 0,
                    textures: { bed: texRef },
                    elements: [
                        {
                            from: [0, 3, -8],
                            to: [16, 9, 24],
                            faces: {
                                up: { texture: "#bed", uv: [u(6), u(6), u(22), u(38)] },
                                down: { texture: "#bed", uv: [u(28), u(6), u(44), u(38)] },
                                // Vertical flip so mattress (y=2..6) is on top and wood (y=0..2) is on bottom
                                north: { texture: "#bed", uv: [u(6), u(6), u(22), u(0)] },
                                south: { texture: "#bed", uv: [u(22), u(6), u(38), u(0)] },
                                // Verified pixel orientation: rotation 270 puts x=6 (mattress) at top, y=6 (pillow) at north (-8)
                                west: { texture: "#bed", uv: [u(0), u(6), u(6), u(38)], rotation: 270 },
                                // Verified pixel orientation: rotation 90 puts x=22 (mattress) at top, y=6 (pillow) at north (-8)
                                east: { texture: "#bed", uv: [u(22), u(6), u(28), u(38)], rotation: 90 },
                            },
                        },
                        ...legElements,
                    ],
                },
            ],
        };
    }

    // 3. Shulker Boxes (`shulker_box`, `undyed_shulker_box`, `<color>_shulker_box`)
    // Verified against `bedrock/textures/entity/shulker/shulker_undyed.png` (64x64):
    //   Lid top = (16,0)-(32,16), Lid sides (height 12, interlocking teeth) = (0..64, 16..28)
    //   Base bottom spiral = (32,28)-(48,44), Base sides (height 8, interlocking teeth) = (0..64, 44..52)
    if (id === "shulker_box" || id === "undyed_shulker_box" || id.endsWith("_shulker_box")) {
        let colorKey = "undyed";
        if (id !== "shulker_box" && id !== "undyed_shulker_box") {
            const rawColor = id.replace(/_shulker_box$/, "");
            colorKey = rawColor === "light_gray" ? "silver" : rawColor;
        }
        const texRel = `textures/entity/shulker/shulker_${colorKey}`;
        const fallbackRel = "textures/entity/shulker/shulker_undyed";
        const resolvedRel = bedrock.resolveTextureFile(texRel, false) ? texRel : fallbackRel;
        const texRef = `bedrock:${resolvedRel}`;
        const u = (px: number) => px / 4; // 64x64

        return {
            replace: true,
            sourceLabel: "bedrock-entity-3d",
            displayGui: { rotation: [30, 225, 0], translation: [0, 0, 0], scale: [0.625, 0.625, 0.625] },
            parts: [
                {
                    rotX: 0,
                    rotY: 0,
                    textures: { shulker: texRef },
                    elements: [
                        // Base shell [0, 0, 0] -> [16, 8, 16]
                        {
                            from: [0, 0, 0],
                            to: [16, 8, 16],
                            faces: {
                                down: { texture: "#shulker", uv: [u(32), u(28), u(48), u(44)] },
                                north: { texture: "#shulker", uv: [u(16), u(44), u(32), u(52)] },
                                south: { texture: "#shulker", uv: [u(48), u(44), u(64), u(52)] },
                                east: { texture: "#shulker", uv: [u(0), u(44), u(16), u(52)] },
                                west: { texture: "#shulker", uv: [u(32), u(44), u(48), u(52)] },
                            },
                        },
                        // Lid shell [-0.02, 4, -0.02] -> [16.02, 16, 16.02] (tiny 0.02 offset eliminates z-fighting on teeth)
                        {
                            from: [-0.02, 4, -0.02],
                            to: [16.02, 16, 16.02],
                            faces: {
                                up: { texture: "#shulker", uv: [u(16), u(0), u(32), u(16)] },
                                north: { texture: "#shulker", uv: [u(16), u(16), u(32), u(28)] },
                                south: { texture: "#shulker", uv: [u(48), u(16), u(64), u(28)] },
                                east: { texture: "#shulker", uv: [u(0), u(16), u(16), u(28)] },
                                west: { texture: "#shulker", uv: [u(32), u(16), u(48), u(28)] },
                            },
                        },
                    ],
                },
            ],
        };
    }

    // 4. Decorated Pot (`decorated_pot`)
    // Verified against `bedrock/textures/blocks/decorated_pot_base.png` (32x32) & `decorated_pot_side.png` (16x16):
    //   Base 32x32 -> u(px) = px/2:
    //     Rim top (with dark opening): (8,0)-(16,8), Rim bottom: (16,0)-(24,8)
    //     Rim sides (8x3): (0..32, 8..11)
    //     Neck sides (6x1): (0..24, 11..12)
    //     Body top/bottom (14x14): (0,13)-(14,27) & (14,13)-(28,27)
    //   Side 16x16: full 14x16 terracotta body face at [1,0,15,16]
    if (id === "decorated_pot") {
        const baseRef = "bedrock:textures/blocks/decorated_pot_base";
        const sideRef = "bedrock:textures/blocks/decorated_pot_side";
        const u = (px: number) => px / 2;
        return {
            replace: true,
            sourceLabel: "bedrock-entity-3d",
            displayGui: { rotation: [30, 225, 0], translation: [0, -1.2, 0], scale: [0.56, 0.56, 0.56] },
            parts: [
                {
                    rotX: 0,
                    rotY: 0,
                    textures: { base: baseRef, side: sideRef },
                    elements: [
                        // Pot body [1,0,1] -> [15,16,15]
                        {
                            from: [1, 0, 1],
                            to: [15, 16, 15],
                            faces: {
                                up: { texture: "#base", uv: [u(0), u(13), u(14), u(27)] },
                                down: { texture: "#base", uv: [u(14), u(13), u(28), u(27)] },
                                north: { texture: "#side", uv: [1, 0, 15, 16] },
                                south: { texture: "#side", uv: [1, 0, 15, 16] },
                                east: { texture: "#side", uv: [1, 0, 15, 16] },
                                west: { texture: "#side", uv: [1, 0, 15, 16] },
                            },
                        },
                        // Pot neck [5,16,5] -> [11,17,11]
                        {
                            from: [5, 16, 5],
                            to: [11, 17, 11],
                            faces: {
                                north: { texture: "#base", uv: [u(0), u(11), u(6), u(12)] },
                                south: { texture: "#base", uv: [u(6), u(11), u(12), u(12)] },
                                east: { texture: "#base", uv: [u(12), u(11), u(18), u(12)] },
                                west: { texture: "#base", uv: [u(18), u(11), u(24), u(12)] },
                            },
                        },
                        // Pot rim/lip [4,17,4] -> [12,20,12]
                        {
                            from: [4, 17, 4],
                            to: [12, 20, 12],
                            faces: {
                                up: { texture: "#base", uv: [u(8), u(0), u(16), u(8)] },
                                down: { texture: "#base", uv: [u(16), u(0), u(24), u(8)] },
                                north: { texture: "#base", uv: [u(0), u(8), u(8), u(11)] },
                                south: { texture: "#base", uv: [u(8), u(8), u(16), u(11)] },
                                east: { texture: "#base", uv: [u(16), u(8), u(24), u(11)] },
                                west: { texture: "#base", uv: [u(24), u(8), u(32), u(11)] },
                            },
                        },
                    ],
                },
            ],
        };
    }

    // 5. Conduit (`conduit`)
    // Verified against `bedrock/textures/blocks/conduit_base.png` (24x12): exact 6x6x6 MC Box UV!
    if (id === "conduit") {
        const texRef = "bedrock:textures/blocks/conduit_base";
        const u = (px: number) => (px * 16) / 24;
        const v = (py: number) => (py * 16) / 12;
        return {
            replace: true,
            sourceLabel: "bedrock-entity-3d",
            displayGui: { rotation: [30, 225, 0], translation: [0, 0, 0], scale: [1.05, 1.05, 1.05] },
            parts: [
                {
                    rotX: 0,
                    rotY: 0,
                    textures: { conduit: texRef },
                    elements: [
                        {
                            from: [5, 5, 5],
                            to: [11, 11, 11],
                            faces: {
                                up: { texture: "#conduit", uv: [u(6), v(0), u(12), v(6)] },
                                down: { texture: "#conduit", uv: [u(12), v(0), u(18), v(6)] },
                                east: { texture: "#conduit", uv: [u(0), v(6), u(6), v(12)] },
                                north: { texture: "#conduit", uv: [u(6), v(6), u(12), v(12)] },
                                west: { texture: "#conduit", uv: [u(12), v(6), u(18), v(12)] },
                                south: { texture: "#conduit", uv: [u(18), v(6), u(24), v(12)] },
                            },
                        },
                    ],
                },
            ],
        };
    }

    // 6. Mob Heads & Skulls (`skeleton_skull`, `wither_skeleton_skull`, `zombie_head`, `creeper_head`, `player_head`, `piglin_head`, `dragon_head`)
    // Verified against Bedrock official entity textures (64x32, 64x64, 256x256)
    const skullTextures: Record<string, { rel: string; h: number }> = {
        skeleton_skull: { rel: "textures/entity/skeleton/skeleton", h: 32 },
        wither_skeleton_skull: { rel: "textures/entity/skeleton/wither_skeleton", h: 32 },
        zombie_head: { rel: "textures/entity/zombie/zombie", h: 32 },
        creeper_head: { rel: "textures/entity/creeper/creeper", h: 32 },
        player_head: { rel: "textures/entity/steve", h: 64 },
    };
    if (skullTextures[id]) {
        const info = skullTextures[id];
        const texRef = `bedrock:${info.rel}`;
        const u = (px: number) => px / 4; // 64px wide -> 16 units
        const v = (py: number) => (py * 16) / info.h;
        return {
            replace: true,
            sourceLabel: "bedrock-entity-3d",
            displayGui: { rotation: [30, 225, 0], translation: [0, 0, 0], scale: [1.0, 1.0, 1.0] },
            parts: [
                {
                    rotX: 0,
                    rotY: 0,
                    textures: { head: texRef },
                    elements: [
                        {
                            from: [4, 4, 4],
                            to: [12, 12, 12],
                            faces: {
                                up: { texture: "#head", uv: [u(8), v(0), u(16), v(8)] },
                                down: { texture: "#head", uv: [u(16), v(0), u(24), v(8)] },
                                east: { texture: "#head", uv: [u(0), v(8), u(8), v(16)] },
                                north: { texture: "#head", uv: [u(8), v(8), u(16), v(16)] },
                                west: { texture: "#head", uv: [u(16), v(8), u(24), v(16)] },
                                south: { texture: "#head", uv: [u(24), v(8), u(32), v(16)] },
                            },
                        },
                    ],
                },
            ],
        };
    }

    // 6b. Piglin Head (`piglin_head`) — verified against `bedrock/textures/entity/piglin/piglin.png` (64x64)
    if (id === "piglin_head") {
        const texRef = "bedrock:textures/entity/piglin/piglin";
        const u = (px: number) => px / 4; // 64x64 -> 16 units
        return {
            replace: true,
            sourceLabel: "bedrock-entity-3d",
            displayGui: { rotation: [30, 225, 0], translation: [0, 0, 0], scale: [0.85, 0.85, 0.85] },
            parts: [
                {
                    rotX: 0,
                    rotY: 0,
                    textures: { piglin: texRef },
                    elements: [
                        // Main head (10x8x8): [3,4,4] -> [13,12,12]
                        {
                            from: [3, 4, 4],
                            to: [13, 12, 12],
                            faces: {
                                up: { texture: "#piglin", uv: [u(8), u(0), u(18), u(8)] },
                                down: { texture: "#piglin", uv: [u(18), u(0), u(28), u(8)] },
                                east: { texture: "#piglin", uv: [u(0), u(8), u(8), u(16)] },
                                north: { texture: "#piglin", uv: [u(8), u(8), u(18), u(16)] },
                                west: { texture: "#piglin", uv: [u(18), u(8), u(26), u(16)] },
                                south: { texture: "#piglin", uv: [u(26), u(8), u(36), u(16)] },
                            },
                        },
                        // Snout (4x4x1): [6,4,3] -> [10,8,4]
                        {
                            from: [6, 4, 3],
                            to: [10, 8, 4],
                            faces: {
                                up: { texture: "#piglin", uv: [u(32), u(1), u(36), u(2)] },
                                down: { texture: "#piglin", uv: [u(36), u(1), u(40), u(2)] },
                                east: { texture: "#piglin", uv: [u(31), u(2), u(32), u(6)] },
                                north: { texture: "#piglin", uv: [u(32), u(2), u(36), u(6)] },
                                west: { texture: "#piglin", uv: [u(36), u(2), u(37), u(6)] },
                                south: { texture: "#piglin", uv: [u(37), u(2), u(41), u(6)] },
                            },
                        },
                        // Right & left ivory tusks (1x2x1)
                        {
                            from: [5, 4, 3],
                            to: [6, 6, 4],
                            faces: {
                                up: { texture: "#piglin", uv: [u(3), u(0), u(4), u(1)] },
                                down: { texture: "#piglin", uv: [u(4), u(0), u(5), u(1)] },
                                north: { texture: "#piglin", uv: [u(3), u(1), u(4), u(3)] },
                                east: { texture: "#piglin", uv: [u(2), u(1), u(3), u(3)] },
                                west: { texture: "#piglin", uv: [u(4), u(1), u(5), u(3)] },
                            },
                        },
                        {
                            from: [10, 4, 3],
                            to: [11, 6, 4],
                            faces: {
                                up: { texture: "#piglin", uv: [u(3), u(4), u(4), u(5)] },
                                down: { texture: "#piglin", uv: [u(4), u(4), u(5), u(5)] },
                                north: { texture: "#piglin", uv: [u(3), u(5), u(4), u(7)] },
                                east: { texture: "#piglin", uv: [u(2), u(5), u(3), u(7)] },
                                west: { texture: "#piglin", uv: [u(4), u(5), u(5), u(7)] },
                            },
                        },
                        // Right floppy ear (x=2..3, tilted outward around [3,10,8])
                        {
                            from: [2, 5, 6],
                            to: [3, 10, 10],
                            rotation: { origin: [3, 10, 8], axis: "z", angle: -22.5 },
                            faces: {
                                up: { texture: "#piglin", uv: [u(43), u(6), u(44), u(10)] },
                                down: { texture: "#piglin", uv: [u(44), u(6), u(45), u(10)] },
                                north: { texture: "#piglin", uv: [u(43), u(10), u(44), u(15)] },
                                south: { texture: "#piglin", uv: [u(48), u(10), u(49), u(15)] },
                                east: { texture: "#piglin", uv: [u(39), u(10), u(43), u(15)] },
                                west: { texture: "#piglin", uv: [u(44), u(10), u(48), u(15)] },
                            },
                        },
                        // Left floppy ear (x=13..14, tilted outward around [13,10,8])
                        {
                            from: [13, 5, 6],
                            to: [14, 10, 10],
                            rotation: { origin: [13, 10, 8], axis: "z", angle: 22.5 },
                            faces: {
                                up: { texture: "#piglin", uv: [u(55), u(6), u(56), u(10)] },
                                down: { texture: "#piglin", uv: [u(56), u(6), u(57), u(10)] },
                                north: { texture: "#piglin", uv: [u(55), u(10), u(56), u(15)] },
                                south: { texture: "#piglin", uv: [u(60), u(10), u(61), u(15)] },
                                east: { texture: "#piglin", uv: [u(51), u(10), u(55), u(15)] },
                                west: { texture: "#piglin", uv: [u(56), u(10), u(60), u(15)] },
                            },
                        },
                    ],
                },
            ],
        };
    }

    // 6c. Ender Dragon Head (`dragon_head`) — verified against `bedrock/textures/entity/dragon/dragon.tga` (256x256)
    if (id === "dragon_head") {
        const texRef = "bedrock:textures/entity/dragon/dragon";
        const u = (px: number) => px / 16; // 256x256 -> 16 units
        return {
            replace: true,
            sourceLabel: "bedrock-entity-3d",
            displayGui: { rotation: [28, 225, 0], translation: [0, -0.5, 0], scale: [0.68, 0.68, 0.68] },
            parts: [
                {
                    rotX: 0,
                    rotY: 0,
                    textures: { dragon: texRef },
                    elements: [
                        // Main cranium (8x8x8): [4,4,8] -> [12,12,16]
                        {
                            from: [4, 4, 8],
                            to: [12, 12, 16],
                            faces: {
                                up: { texture: "#dragon", uv: [u(128), u(30), u(144), u(46)] },
                                down: { texture: "#dragon", uv: [u(144), u(30), u(160), u(46)] },
                                east: { texture: "#dragon", uv: [u(112), u(46), u(128), u(62)] },
                                north: { texture: "#dragon", uv: [u(128), u(46), u(144), u(62)] },
                                west: { texture: "#dragon", uv: [u(144), u(46), u(160), u(62)] },
                                south: { texture: "#dragon", uv: [u(160), u(46), u(176), u(62)] },
                            },
                        },
                        // Upper snout (6x2x8): [5,6.5,0] -> [11,8.5,8] (dragon.tga snout height is 4px: y=60..64)
                        {
                            from: [5, 6.5, 0],
                            to: [11, 8.5, 8],
                            faces: {
                                up: { texture: "#dragon", uv: [u(192), u(44), u(204), u(60)] },
                                down: { texture: "#dragon", uv: [u(204), u(44), u(216), u(60)] },
                                east: { texture: "#dragon", uv: [u(176), u(60), u(192), u(64)] },
                                north: { texture: "#dragon", uv: [u(192), u(60), u(204), u(64)] },
                                west: { texture: "#dragon", uv: [u(204), u(60), u(220), u(64)] },
                                south: { texture: "#dragon", uv: [u(220), u(60), u(232), u(64)] },
                            },
                        },
                        // Lower jaw (6x2x8): [5,4.2,0] -> [11,6.2,8]
                        {
                            from: [5, 4.2, 0],
                            to: [11, 6.2, 8],
                            faces: {
                                up: { texture: "#dragon", uv: [u(192), u(65), u(204), u(81)] },
                                down: { texture: "#dragon", uv: [u(204), u(65), u(216), u(81)] },
                                east: { texture: "#dragon", uv: [u(176), u(81), u(192), u(85)] },
                                north: { texture: "#dragon", uv: [u(192), u(81), u(204), u(85)] },
                                west: { texture: "#dragon", uv: [u(204), u(81), u(220), u(85)] },
                                south: { texture: "#dragon", uv: [u(220), u(81), u(232), u(85)] },
                            },
                        },
                        // Left & right horns (1x2x3)
                        ...[
                            [5.2, 12, 11.5, 6.2, 14, 14.5],
                            [9.8, 12, 11.5, 10.8, 14, 14.5],
                        ].map(([x1, y1, z1, x2, y2, z2]): ModelElement => ({
                            from: [x1, y1, z1],
                            to: [x2, y2, z2],
                            faces: {
                                up: { texture: "#dragon", uv: [u(6), u(0), u(8), u(6)] },
                                down: { texture: "#dragon", uv: [u(8), u(0), u(10), u(6)] },
                                east: { texture: "#dragon", uv: [u(0), u(6), u(6), u(10)] },
                                north: { texture: "#dragon", uv: [u(6), u(6), u(8), u(10)] },
                                west: { texture: "#dragon", uv: [u(8), u(6), u(14), u(10)] },
                                south: { texture: "#dragon", uv: [u(14), u(6), u(16), u(10)] },
                            },
                        })),
                        // Left & right nostrils (1x1x2)
                        ...[
                            [5.5, 8.5, 1, 6.5, 9.5, 3],
                            [9.5, 8.5, 1, 10.5, 9.5, 3],
                        ].map(([x1, y1, z1, x2, y2, z2]): ModelElement => ({
                            from: [x1, y1, z1],
                            to: [x2, y2, z2],
                            faces: {
                                up: { texture: "#dragon", uv: [u(116), u(0), u(118), u(4)] },
                                down: { texture: "#dragon", uv: [u(118), u(0), u(120), u(4)] },
                                east: { texture: "#dragon", uv: [u(112), u(4), u(116), u(6)] },
                                north: { texture: "#dragon", uv: [u(116), u(4), u(118), u(6)] },
                                west: { texture: "#dragon", uv: [u(118), u(4), u(122), u(6)] },
                                south: { texture: "#dragon", uv: [u(122), u(4), u(124), u(6)] },
                            },
                        })),
                    ],
                },
            ],
        };
    }

    // 6d. Bamboo Fence Gate (`bamboo_fence_gate`)
    // Bedrock's `textures/blocks/bamboo_fence_gate.png` uses a dedicated UV atlas distinct from Java's
    // `template_custom_fence_gate.json` (outer posts x=0..2, horizontal bars x=3..7, inner posts x=8..13).
    if (id === "bamboo_fence_gate") {
        const texRef = "bedrock:textures/blocks/bamboo_fence_gate";
        const elements: ModelElement[] = [
            // Left outer post [0,5,7] -> [2,16,9]
            {
                from: [0, 5, 7],
                to: [2, 16, 9],
                faces: {
                    up: { texture: "#gate", uv: [0, 0, 2, 2] },
                    down: { texture: "#gate", uv: [0, 0, 2, 2] },
                    north: { texture: "#gate", uv: [0, 2, 2, 13] },
                    south: { texture: "#gate", uv: [0, 2, 2, 13] },
                    east: { texture: "#gate", uv: [0, 2, 2, 13] },
                    west: { texture: "#gate", uv: [0, 2, 2, 13] },
                },
            },
            // Right outer post [14,5,7] -> [16,16,9]
            {
                from: [14, 5, 7],
                to: [16, 16, 9],
                faces: {
                    up: { texture: "#gate", uv: [0, 0, 2, 2] },
                    down: { texture: "#gate", uv: [0, 0, 2, 2] },
                    north: { texture: "#gate", uv: [0, 2, 2, 13] },
                    south: { texture: "#gate", uv: [0, 2, 2, 13] },
                    east: { texture: "#gate", uv: [0, 2, 2, 13] },
                    west: { texture: "#gate", uv: [0, 2, 2, 13] },
                },
            },
            // Inner vertical post of left door [6,6,7] -> [8,15,9]
            {
                from: [6, 6, 7],
                to: [8, 15, 9],
                faces: {
                    up: { texture: "#gate", uv: [8, 1, 10, 3] },
                    down: { texture: "#gate", uv: [8, 1, 10, 3] },
                    north: { texture: "#gate", uv: [8, 3, 10, 12] },
                    south: { texture: "#gate", uv: [8, 3, 10, 12] },
                    east: { texture: "#gate", uv: [8, 3, 10, 12] },
                    west: { texture: "#gate", uv: [8, 3, 10, 12] },
                },
            },
            // Inner vertical post of right door [8,6,7] -> [10,15,9]
            {
                from: [8, 6, 7],
                to: [10, 15, 9],
                faces: {
                    up: { texture: "#gate", uv: [11, 1, 13, 3] },
                    down: { texture: "#gate", uv: [11, 1, 13, 3] },
                    north: { texture: "#gate", uv: [11, 3, 13, 12] },
                    south: { texture: "#gate", uv: [11, 3, 13, 12] },
                    east: { texture: "#gate", uv: [11, 3, 13, 12] },
                    west: { texture: "#gate", uv: [11, 3, 13, 12] },
                },
            },
            // Lower horizontal bar left [2,6,7] -> [6,9,9]
            {
                from: [2, 6, 7],
                to: [6, 9, 9],
                faces: {
                    up: { texture: "#gate", uv: [3, 1, 7, 3] },
                    down: { texture: "#gate", uv: [3, 1, 7, 3] },
                    north: { texture: "#gate", uv: [3, 9, 7, 12] },
                    south: { texture: "#gate", uv: [3, 9, 7, 12] },
                },
            },
            // Upper horizontal bar left [2,12,7] -> [6,15,9]
            {
                from: [2, 12, 7],
                to: [6, 15, 9],
                faces: {
                    up: { texture: "#gate", uv: [3, 1, 7, 3] },
                    down: { texture: "#gate", uv: [3, 1, 7, 3] },
                    north: { texture: "#gate", uv: [3, 3, 7, 6] },
                    south: { texture: "#gate", uv: [3, 3, 7, 6] },
                },
            },
            // Lower horizontal bar right [10,6,7] -> [14,9,9]
            {
                from: [10, 6, 7],
                to: [14, 9, 9],
                faces: {
                    up: { texture: "#gate", uv: [3, 1, 7, 3] },
                    down: { texture: "#gate", uv: [3, 1, 7, 3] },
                    north: { texture: "#gate", uv: [3, 9, 7, 12] },
                    south: { texture: "#gate", uv: [3, 9, 7, 12] },
                },
            },
            // Upper horizontal bar right [10,12,7] -> [14,15,9]
            {
                from: [10, 12, 7],
                to: [14, 15, 9],
                faces: {
                    up: { texture: "#gate", uv: [3, 1, 7, 3] },
                    down: { texture: "#gate", uv: [3, 1, 7, 3] },
                    north: { texture: "#gate", uv: [3, 3, 7, 6] },
                    south: { texture: "#gate", uv: [3, 3, 7, 6] },
                },
            },
        ];
        return {
            replace: true,
            sourceLabel: "bedrock-fence-gate-3d",
            displayGui: { rotation: [30, 135, 0], translation: [0, -1, 0], scale: [0.8, 0.8, 0.8] },
            parts: [{ rotX: 0, rotY: 0, textures: { gate: texRef }, elements }],
        };
    }

    // 7. Standing Banners (`banner`, `standing_banner`, `wall_banner`, `<color>_banner`)
    if (id === "banner" || id === "standing_banner" || id.endsWith("_banner")) {
        const woodRef = "bedrock:textures/blocks/planks_oak";
        const rawColor =
            id === "banner" || id === "standing_banner" || id === "wall_banner"
                ? "white"
                : id.replace(/_banner$/, "");
        const beColor = rawColor === "light_gray" ? "silver" : rawColor;
        const woolCandidate = `textures/blocks/wool_colored_${beColor}`;
        const clothRef = bedrock.resolveTextureFile(woolCandidate, false)
            ? `bedrock:${woolCandidate}`
            : "bedrock:textures/blocks/wool_colored_white";
        return {
            replace: true,
            sourceLabel: "bedrock-entity-3d",
            displayGui: { rotation: [22, 225, 0], translation: [0, -0.6, 0], scale: [0.58, 0.58, 0.58] },
            parts: [
                {
                    rotX: 0,
                    rotY: 0,
                    textures: { wood: woodRef, cloth: clothRef },
                    elements: [
                        // Wooden pole (slightly shorter below cloth like Bedrock inventory banner)
                        {
                            from: [7, -2, 7.5],
                            to: [9, 20, 9.5],
                            faces: cubeFaces({ up: "#wood", down: "#wood", north: "#wood", south: "#wood", east: "#wood", west: "#wood" }),
                        },
                        // Horizontal crossbar
                        {
                            from: [1, 18.5, 7.5],
                            to: [15, 20.5, 9.5],
                            faces: cubeFaces({ up: "#wood", down: "#wood", north: "#wood", south: "#wood", east: "#wood", west: "#wood" }),
                        },
                        // Hanging banner cloth facing north (-Z)
                        {
                            from: [1, 0, 6.4],
                            to: [15, 19.5, 7.5],
                            faces: cubeFaces({ up: "#cloth", down: "#cloth", north: "#cloth", south: "#cloth", east: "#cloth", west: "#cloth" }),
                        },
                    ],
                },
            ],
        };
    }

    // 7b. Shield (`shield`) — verified against Bedrock official 64x64 `textures/entity/shield.png`
    // and `models/entity/shield.geo.json` (plate 12x22x1 at uv [0,0], handle 2x6x6 at uv [26,0]).
    if (id === "shield" && bedrock.resolveTextureFile("textures/entity/shield", false)) {
        const u = (px: number) => px / 4; // 64x64 -> 16 UV units
        return {
            replace: true,
            sourceLabel: "bedrock-entity-3d",
            displayGui: { rotation: [15, -25, -5], translation: [0, 0, 0], scale: [0.65, 0.65, 0.65] },
            parts: [
                {
                    rotX: 0,
                    rotY: 0,
                    textures: { shield: "bedrock:textures/entity/shield" },
                    elements: [
                        // Shield plate (12x22x1), centered at [8, 8, 8], riveted front facing south (+Z)
                        {
                            from: [2, -3, 7.5],
                            to: [14, 19, 8.5],
                            faces: {
                                up: { texture: "#shield", uv: [u(1), u(0), u(13), u(1)] },
                                down: { texture: "#shield", uv: [u(13), u(0), u(25), u(1)] },
                                west: { texture: "#shield", uv: [u(0), u(1), u(1), u(23)] },
                                south: { texture: "#shield", uv: [u(1), u(1), u(13), u(23)] },
                                east: { texture: "#shield", uv: [u(13), u(1), u(14), u(23)] },
                                north: { texture: "#shield", uv: [u(14), u(1), u(26), u(23)] },
                            },
                        },
                        // Rear iron/wood grip handle (2x6x6) protruding behind the plate along -Z
                        {
                            from: [7, 5, 1.5],
                            to: [9, 11, 7.5],
                            faces: {
                                up: { texture: "#shield", uv: [u(32), u(0), u(34), u(6)] },
                                down: { texture: "#shield", uv: [u(34), u(0), u(36), u(6)] },
                                west: { texture: "#shield", uv: [u(26), u(6), u(32), u(12)] },
                                south: { texture: "#shield", uv: [u(32), u(6), u(34), u(12)] },
                                east: { texture: "#shield", uv: [u(34), u(6), u(40), u(12)] },
                                north: { texture: "#shield", uv: [u(40), u(6), u(42), u(12)] },
                            },
                        },
                    ],
                },
            ],
        };
    }

    // 8. Glass Panes (`glass_pane`, `<color>_stained_glass_pane`, `hard_glass_pane`, `hard_<color>_stained_glass_pane`)
    // Matches real Bedrock inventory screenshot: sleek tilted vertical glass panel with edge rim!
    const cleanPaneId = id.startsWith("hard_") ? id.slice("hard_".length) : id;
    if (cleanPaneId === "glass_pane" || cleanPaneId.endsWith("_stained_glass_pane")) {
        let faceTex = "bedrock:textures/blocks/glass";
        let edgeTex = "bedrock:textures/blocks/glass_pane_top";
        if (cleanPaneId.endsWith("_stained_glass_pane")) {
            const rawColor = cleanPaneId.replace(/_stained_glass_pane$/, "");
            const beColor = rawColor === "light_gray" ? "silver" : rawColor;
            if (bedrock.resolveTextureFile(`textures/blocks/glass_${beColor}`, false)) {
                faceTex = `bedrock:textures/blocks/glass_${beColor}`;
            }
            if (bedrock.resolveTextureFile(`textures/blocks/glass_pane_top_${beColor}`, false)) {
                edgeTex = `bedrock:textures/blocks/glass_pane_top_${beColor}`;
            }
        }
        return {
            replace: true,
            sourceLabel: "bedrock-pane-3d",
            displayGui: { rotation: [30, 135, 0], translation: [0, 0, 0], scale: [0.625, 0.625, 0.625] },
            parts: [
                {
                    rotX: 0,
                    rotY: 0,
                    textures: { pane: faceTex, edge: edgeTex },
                    elements: [
                        {
                            from: [0, 0, 7],
                            to: [16, 16, 9],
                            faces: {
                                up: { texture: "#edge", uv: [7, 0, 9, 16], rotation: 90 },
                                down: { texture: "#edge", uv: [7, 0, 9, 16], rotation: 90 },
                                north: { texture: "#pane", uv: [0, 0, 16, 16] },
                                south: { texture: "#pane", uv: [0, 0, 16, 16] },
                                east: { texture: "#edge", uv: [7, 0, 9, 16] },
                                west: { texture: "#edge", uv: [7, 0, 9, 16] },
                            },
                        },
                    ],
                },
            ],
        };
    }

    // 8b. Placed 3D Iron Bars & Copper Bars (`iron_bars`, `*_copper_bars`, `waxed_*_copper_bars`)
    // As `item` they stay 2D Bedrock inventory sprites; as `block` they render as a placed vertical 3D bar panel!
    const cleanBarsId = id.startsWith("waxed_") ? id.slice("waxed_".length) : id;
    if (kind === "block" && (cleanBarsId === "iron_bars" || cleanBarsId.endsWith("_copper_bars") || cleanBarsId === "copper_bars")) {
        const texRel = `textures/blocks/${cleanBarsId}`;
        if (bedrock.resolveTextureFile(texRel, false)) {
            const texRef = `bedrock:${texRel}`;
            return {
                replace: true,
                sourceLabel: "bedrock-bars-3d",
                displayGui: { rotation: [30, 135, 0], translation: [0, 0, 0], scale: [0.64, 0.64, 0.64] },
                parts: [
                    {
                        rotX: 0,
                        rotY: 0,
                        textures: { bars: texRef },
                        elements: [
                            {
                                from: [0, 0, 7],
                                to: [16, 16, 9],
                                faces: {
                                    up: { texture: "#bars", uv: [7, 0, 9, 16], rotation: 90 },
                                    down: { texture: "#bars", uv: [7, 0, 9, 16], rotation: 90 },
                                    north: { texture: "#bars", uv: [0, 0, 16, 16] },
                                    south: { texture: "#bars", uv: [0, 0, 16, 16] },
                                    east: { texture: "#bars", uv: [7, 0, 9, 16] },
                                    west: { texture: "#bars", uv: [7, 0, 9, 16] },
                                },
                            },
                        ],
                    },
                ],
            };
        }
    }

    // 8c. Placed 3D Bell Body (`bell`) — Java `bell_floor.json` only includes the stone posts and wood crossbar,
    // because the golden bell body is a BlockEntity. Overlay the official 32x32 Bedrock `entity/bell/bell.png`!
    if (kind === "block" && id === "bell") {
        const u = (px: number) => px / 2; // 32x32 -> 16 units
        return {
            replace: false,
            sourceLabel: "bedrock-bell-3d",
            parts: [
                {
                    rotX: 0,
                    rotY: 0,
                    textures: {
                        bell: "bedrock:textures/entity/bell/bell",
                    },
                    elements: [
                        // Main golden bell body [5, 6, 5] -> [11, 13, 11] hanging beneath the y=13 wooden bar
                        {
                            from: [5, 6, 5],
                            to: [11, 13, 11],
                            faces: {
                                up: { texture: "#bell", uv: [u(6), u(0), u(12), u(6)] },
                                down: { texture: "#bell", uv: [u(12), u(0), u(18), u(6)] },
                                east: { texture: "#bell", uv: [u(0), u(6), u(6), u(13)] },
                                north: { texture: "#bell", uv: [u(6), u(6), u(12), u(13)] },
                                west: { texture: "#bell", uv: [u(12), u(6), u(18), u(13)] },
                                south: { texture: "#bell", uv: [u(18), u(6), u(24), u(13)] },
                            },
                        },
                        // Flared lower bell rim [4, 4, 4] -> [12, 6, 12]
                        {
                            from: [4, 4, 4],
                            to: [12, 6, 12],
                            faces: {
                                up: { texture: "#bell", uv: [u(8), u(13), u(16), u(21)] },
                                down: { texture: "#bell", uv: [u(16), u(13), u(24), u(21)] },
                                east: { texture: "#bell", uv: [u(0), u(21), u(8), u(23)] },
                                north: { texture: "#bell", uv: [u(8), u(21), u(16), u(23)] },
                                west: { texture: "#bell", uv: [u(16), u(21), u(24), u(23)] },
                                south: { texture: "#bell", uv: [u(24), u(21), u(32), u(23)] },
                            },
                        },
                    ],
                },
            ],
        };
    }

    // 8d. Placed 3D Chains (`chain`, `iron_chain`, `copper_chain`, `*_copper_chain`, `waxed_*_copper_chain`)
    // Bedrock splits chain links into two 16x16 textures (`chain1.png` + `chain2.png`, strip at x=0..3)
    // instead of Java's combined `iron_chain.png`. Render two perpendicular interlocking crossed planes!
    const cleanChainId = id.startsWith("waxed_") ? id.slice("waxed_".length) : id;
    if (
        kind === "block" &&
        (cleanChainId === "chain" || cleanChainId === "iron_chain" || cleanChainId === "copper_chain" || cleanChainId.endsWith("_copper_chain"))
    ) {
        const prefix = cleanChainId === "iron_chain" || cleanChainId === "chain" ? "chain" : cleanChainId;
        const rel1 = `textures/blocks/${prefix}1`;
        const rel2 = `textures/blocks/${prefix}2`;
        if (bedrock.resolveTextureFile(rel1, false) && bedrock.resolveTextureFile(rel2, false)) {
            const c1 = `bedrock:${rel1}`;
            const c2 = `bedrock:${rel2}`;
            return {
                replace: true,
                sourceLabel: "bedrock-chain-3d",
                // Offset Y slightly from 225deg (205deg) so BOTH perpendicular ±45deg chain planes are visible and interlock cleanly!
                displayGui: { rotation: [24, 205, 0], translation: [0, 0, 0], scale: [0.85, 0.85, 0.85] },
                parts: [
                    {
                        rotX: 0,
                        rotY: 0,
                        textures: { c1, c2 },
                        elements: [
                            {
                                from: [6.5, 0, 8],
                                to: [9.5, 16, 8],
                                shade: false,
                                rotation: { origin: [8, 8, 8], axis: "y", angle: 45 },
                                faces: {
                                    north: { texture: "#c1", uv: [0, 0, 3, 16] },
                                    south: { texture: "#c1", uv: [0, 0, 3, 16] },
                                },
                            },
                            {
                                from: [6.5, 0, 8],
                                to: [9.5, 16, 8],
                                shade: false,
                                rotation: { origin: [8, 8, 8], axis: "y", angle: -45 },
                                faces: {
                                    north: { texture: "#c2", uv: [0, 0, 3, 16] },
                                    south: { texture: "#c2", uv: [0, 0, 3, 16] },
                                },
                            },
                        ],
                    },
                ],
            };
        }
    }

    // 8e. Placed 3D Hanging Signs (`*_hanging_sign`) — verified against Bedrock official 64x32
    // `textures/entity/<wood>_hanging_sign.png` (board at (0,12), crossbar at (0,0), chains at (0,6) & (6,6)).
    if (kind === "block" && id.endsWith("_hanging_sign")) {
        const texRel = `textures/entity/${id}`;
        if (bedrock.resolveTextureFile(texRel, false)) {
            const u = (px: number) => px / 4; // 64px wide -> 16 units
            const v = (py: number) => py / 2; // 32px tall -> 16 units
            return {
                replace: true,
                sourceLabel: "bedrock-hanging-sign-3d",
                displayGui: { rotation: [24, 225, 0], translation: [0, 0, 0], scale: [0.68, 0.68, 0.68] },
                parts: [
                    {
                        rotX: 0,
                        rotY: 0,
                        textures: { hsign: `bedrock:${texRel}` },
                        elements: [
                            // Top horizontal wooden crossbar [0, 14, 6] -> [16, 16, 10]
                            {
                                from: [0, 14, 6],
                                to: [16, 16, 10],
                                faces: {
                                    up: { texture: "#hsign", uv: [u(4), v(0), u(20), v(4)] },
                                    down: { texture: "#hsign", uv: [u(20), v(0), u(36), v(4)] },
                                    east: { texture: "#hsign", uv: [u(0), v(4), u(4), v(6)] },
                                    north: { texture: "#hsign", uv: [u(4), v(4), u(20), v(6)] },
                                    west: { texture: "#hsign", uv: [u(20), v(4), u(24), v(6)] },
                                    south: { texture: "#hsign", uv: [u(24), v(4), u(40), v(6)] },
                                },
                            },
                            // Hanging wooden sign board [1, 0, 7] -> [15, 10, 9]
                            {
                                from: [1, 0, 7],
                                to: [15, 10, 9],
                                faces: {
                                    up: { texture: "#hsign", uv: [u(2), v(12), u(16), v(14)] },
                                    down: { texture: "#hsign", uv: [u(16), v(12), u(30), v(14)] },
                                    east: { texture: "#hsign", uv: [u(0), v(14), u(2), v(24)] },
                                    north: { texture: "#hsign", uv: [u(2), v(14), u(16), v(24)] },
                                    west: { texture: "#hsign", uv: [u(16), v(14), u(18), v(24)] },
                                    south: { texture: "#hsign", uv: [u(18), v(14), u(32), v(24)] },
                                },
                            },
                            // Left & right crossed iron chains [y=10..15] at x=3 and x=13
                            ...[3, 13].flatMap((cx): ModelElement[] => [
                                {
                                    from: [cx - 1.5, 10, 8],
                                    to: [cx + 1.5, 15, 8],
                                    shade: false,
                                    rotation: { origin: [cx, 12.5, 8], axis: "y", angle: 45 },
                                    faces: {
                                        north: { texture: "#hsign", uv: [u(0), v(6), u(3), v(12)] },
                                        south: { texture: "#hsign", uv: [u(0), v(6), u(3), v(12)] },
                                    },
                                },
                                {
                                    from: [cx - 1.5, 10, 8],
                                    to: [cx + 1.5, 15, 8],
                                    shade: false,
                                    rotation: { origin: [cx, 12.5, 8], axis: "y", angle: -45 },
                                    faces: {
                                        north: { texture: "#hsign", uv: [u(6), v(6), u(9), v(12)] },
                                        south: { texture: "#hsign", uv: [u(6), v(6), u(9), v(12)] },
                                    },
                                },
                            ]),
                        ],
                    },
                ],
            };
        }
    }

    // 8f. Unknown placeholder block (`unknown`) — official Bedrock `textures/blocks/missing_tile.png`
    if (id === "unknown" && bedrock.resolveTextureFile("textures/blocks/missing_tile", false)) {
        const ref = "bedrock:textures/blocks/missing_tile";
        return {
            replace: true,
            sourceLabel: "bedrock-unknown-cube",
            displayGui: { rotation: [30, 225, 0], translation: [0, 0, 0], scale: [0.625, 0.625, 0.625] },
            parts: [
                {
                    rotX: 0,
                    rotY: 0,
                    textures: { all: ref },
                    elements: [
                        {
                            from: [0, 0, 0],
                            to: [16, 16, 16],
                            faces: cubeFaces({
                                up: "#all",
                                down: "#all",
                                north: "#all",
                                south: "#all",
                                east: "#all",
                                west: "#all",
                            }),
                        },
                    ],
                },
            ],
        };
    }

    // 8g. Copper Golem Statues (`*copper_golem_statue`) — verified against Bedrock 64x64
    // `textures/entity/copper_golem/copper_golem{,_exposed,_weathered,_oxidized}.png`.
    if (id === "copper_golem_statue" || id.endsWith("_copper_golem_statue")) {
        let texRel = "textures/entity/copper_golem/copper_golem";
        if (id.includes("oxidized")) texRel = "textures/entity/copper_golem/copper_golem_oxidized";
        else if (id.includes("weathered")) texRel = "textures/entity/copper_golem/copper_golem_weathered";
        else if (id.includes("exposed")) texRel = "textures/entity/copper_golem/copper_golem_exposed";
        if (bedrock.resolveTextureFile(texRel, false)) {
            const u = (px: number) => px / 4; // 64x64 -> 16 units
            return {
                replace: true,
                sourceLabel: "bedrock-entity-3d",
                displayGui: { rotation: [24, 225, 0], translation: [0, -1.6, 0], scale: [0.56, 0.56, 0.56] },
                parts: [
                    {
                        rotX: 0,
                        rotY: 0,
                        textures: { golem: `bedrock:${texRel}` },
                        elements: [
                            // Right leg [4, 0, 6] -> [8, 5, 10]
                            {
                                from: [4, 0, 6],
                                to: [8, 5, 10],
                                faces: {
                                    up: { texture: "#golem", uv: [u(4), u(27), u(8), u(31)] },
                                    down: { texture: "#golem", uv: [u(8), u(27), u(12), u(31)] },
                                    east: { texture: "#golem", uv: [u(0), u(31), u(4), u(36)] },
                                    north: { texture: "#golem", uv: [u(4), u(31), u(8), u(36)] },
                                    west: { texture: "#golem", uv: [u(8), u(31), u(12), u(36)] },
                                    south: { texture: "#golem", uv: [u(12), u(31), u(16), u(36)] },
                                },
                            },
                            // Left leg [8, 0, 6] -> [12, 5, 10]
                            {
                                from: [8, 0, 6],
                                to: [12, 5, 10],
                                faces: {
                                    up: { texture: "#golem", uv: [u(20), u(27), u(24), u(31)] },
                                    down: { texture: "#golem", uv: [u(24), u(27), u(28), u(31)] },
                                    east: { texture: "#golem", uv: [u(16), u(31), u(20), u(36)] },
                                    north: { texture: "#golem", uv: [u(20), u(31), u(24), u(36)] },
                                    west: { texture: "#golem", uv: [u(24), u(31), u(28), u(36)] },
                                    south: { texture: "#golem", uv: [u(28), u(31), u(32), u(36)] },
                                },
                            },
                            // Body [4, 5, 5] -> [12, 11, 11]
                            {
                                from: [4, 5, 5],
                                to: [12, 11, 11],
                                faces: {
                                    up: { texture: "#golem", uv: [u(6), u(15), u(14), u(21)] },
                                    down: { texture: "#golem", uv: [u(14), u(15), u(22), u(21)] },
                                    east: { texture: "#golem", uv: [u(0), u(21), u(6), u(27)] },
                                    north: { texture: "#golem", uv: [u(6), u(21), u(14), u(27)] },
                                    west: { texture: "#golem", uv: [u(14), u(21), u(20), u(27)] },
                                    south: { texture: "#golem", uv: [u(20), u(21), u(28), u(27)] },
                                },
                            },
                            // Right arm [1, 2, 6] -> [4, 11, 10]
                            {
                                from: [1, 2, 6],
                                to: [4, 11, 10],
                                faces: {
                                    up: { texture: "#golem", uv: [u(40), u(16), u(43), u(20)] },
                                    down: { texture: "#golem", uv: [u(43), u(16), u(46), u(20)] },
                                    east: { texture: "#golem", uv: [u(36), u(20), u(40), u(30)] },
                                    north: { texture: "#golem", uv: [u(40), u(20), u(43), u(30)] },
                                    west: { texture: "#golem", uv: [u(43), u(20), u(47), u(30)] },
                                    south: { texture: "#golem", uv: [u(47), u(20), u(50), u(30)] },
                                },
                            },
                            // Left arm [12, 2, 6] -> [15, 11, 10]
                            {
                                from: [12, 2, 6],
                                to: [15, 11, 10],
                                faces: {
                                    up: { texture: "#golem", uv: [u(54), u(16), u(57), u(20)] },
                                    down: { texture: "#golem", uv: [u(57), u(16), u(60), u(20)] },
                                    east: { texture: "#golem", uv: [u(50), u(20), u(54), u(30)] },
                                    north: { texture: "#golem", uv: [u(54), u(20), u(57), u(30)] },
                                    west: { texture: "#golem", uv: [u(57), u(20), u(61), u(30)] },
                                    south: { texture: "#golem", uv: [u(61), u(20), u(64), u(30)] },
                                },
                            },
                            // Head [4, 11, 3] -> [12, 16, 13]
                            {
                                from: [4, 11, 3],
                                to: [12, 16, 13],
                                faces: {
                                    up: { texture: "#golem", uv: [u(10), u(0), u(18), u(10)] },
                                    down: { texture: "#golem", uv: [u(18), u(0), u(26), u(10)] },
                                    east: { texture: "#golem", uv: [u(0), u(10), u(10), u(15)] },
                                    north: { texture: "#golem", uv: [u(10), u(10), u(18), u(15)] },
                                    west: { texture: "#golem", uv: [u(18), u(10), u(28), u(15)] },
                                    south: { texture: "#golem", uv: [u(28), u(10), u(36), u(15)] },
                                },
                            },
                            // Nose [7, 10, 1] -> [9, 13, 3]
                            {
                                from: [7, 10, 1],
                                to: [9, 13, 3],
                                faces: {
                                    up: { texture: "#golem", uv: [u(58), u(0), u(60), u(2)] },
                                    down: { texture: "#golem", uv: [u(60), u(0), u(62), u(2)] },
                                    east: { texture: "#golem", uv: [u(56), u(2), u(58), u(5)] },
                                    north: { texture: "#golem", uv: [u(58), u(2), u(60), u(5)] },
                                    west: { texture: "#golem", uv: [u(60), u(2), u(62), u(5)] },
                                    south: { texture: "#golem", uv: [u(62), u(2), u(64), u(5)] },
                                },
                            },
                            // Lightning rod antenna stem [7, 16, 7] -> [9, 19, 9]
                            {
                                from: [7, 16, 7],
                                to: [9, 19, 9],
                                faces: {
                                    east: { texture: "#golem", uv: [u(37), u(10), u(39), u(14)] },
                                    north: { texture: "#golem", uv: [u(39), u(10), u(41), u(14)] },
                                    west: { texture: "#golem", uv: [u(41), u(10), u(43), u(14)] },
                                    south: { texture: "#golem", uv: [u(43), u(10), u(45), u(14)] },
                                },
                            },
                            // Antenna top bulb [6, 19, 6] -> [10, 23, 10]
                            {
                                from: [6, 19, 6],
                                to: [10, 23, 10],
                                faces: {
                                    up: { texture: "#golem", uv: [u(41), u(0), u(45), u(4)] },
                                    down: { texture: "#golem", uv: [u(45), u(0), u(49), u(4)] },
                                    east: { texture: "#golem", uv: [u(37), u(4), u(41), u(8)] },
                                    north: { texture: "#golem", uv: [u(41), u(4), u(45), u(8)] },
                                    west: { texture: "#golem", uv: [u(45), u(4), u(49), u(8)] },
                                    south: { texture: "#golem", uv: [u(49), u(4), u(53), u(8)] },
                                },
                            },
                        ],
                    },
                ],
            };
        }
    }

    // 9. Scaffolding (`scaffolding`)
    // Bedrock renders scaffolding in inventory as a complete bamboo frame with both TOP and BOTTOM
    // perimeter crossbars (matching Bedrock `scaffolding_side.tga` which has a 2px bottom bar),
    // unlike Java's `scaffolding_stable.json` which omits the bottom perimeter rails.
    if (id === "scaffolding") {
        const topRef = "bedrock:textures/blocks/scaffolding_top";
        const sideRef = "bedrock:textures/blocks/scaffolding_side";
        const bottomRef = "bedrock:textures/blocks/scaffolding_bottom";
        const elements: ModelElement[] = [
            // Top woven platform
            {
                from: [0, 15.98, 0],
                to: [16, 16, 16],
                faces: {
                    up: { texture: "#top", uv: [0, 0, 16, 16] },
                    down: { texture: "#top", uv: [0, 16, 16, 0] },
                },
            },
            // 4 corner posts (2x16x2)
            ...[
                [0, 0, 0, 2, 16, 2],
                [0, 0, 14, 2, 16, 16],
                [14, 0, 14, 16, 16, 16],
                [14, 0, 0, 16, 16, 2],
            ].map(([x1, y1, z1, x2, y2, z2]): ModelElement => ({
                from: [x1, y1, z1],
                to: [x2, y2, z2],
                faces: {
                    north: { texture: "#side", uv: [0, 0, 2, 16] },
                    south: { texture: "#side", uv: [0, 0, 2, 16] },
                    east: { texture: "#side", uv: [0, 0, 2, 16] },
                    west: { texture: "#side", uv: [0, 0, 2, 16] },
                    down: { texture: "#bottom", uv: [0, 0, 2, 2] },
                },
            })),
            // Top 4 perimeter rails (y=14..16, uses top bar with rope knots uv [2,0,14,2])
            {
                from: [2, 14, 0],
                to: [14, 16, 2],
                faces: {
                    north: { texture: "#side", uv: [2, 0, 14, 2] },
                    south: { texture: "#side", uv: [2, 0, 14, 2] },
                    down: { texture: "#bottom", uv: [2, 0, 14, 2] },
                },
            },
            {
                from: [2, 14, 14],
                to: [14, 16, 16],
                faces: {
                    north: { texture: "#side", uv: [2, 0, 14, 2] },
                    south: { texture: "#side", uv: [2, 0, 14, 2] },
                    down: { texture: "#bottom", uv: [2, 14, 14, 16] },
                },
            },
            {
                from: [14, 14, 2],
                to: [16, 16, 14],
                faces: {
                    east: { texture: "#side", uv: [2, 0, 14, 2] },
                    west: { texture: "#side", uv: [2, 0, 14, 2] },
                    down: { texture: "#bottom", uv: [14, 2, 16, 14] },
                },
            },
            {
                from: [0, 14, 2],
                to: [2, 16, 14],
                faces: {
                    east: { texture: "#side", uv: [2, 0, 14, 2] },
                    west: { texture: "#side", uv: [2, 0, 14, 2] },
                    down: { texture: "#bottom", uv: [0, 2, 2, 14] },
                },
            },
            // Bottom 4 perimeter rails (y=0..2, uses bottom yellow bamboo bar uv [2,14,14,16])
            {
                from: [2, 0, 0],
                to: [14, 2, 2],
                faces: {
                    up: { texture: "#bottom", uv: [2, 0, 14, 2] },
                    down: { texture: "#bottom", uv: [2, 0, 14, 2] },
                    north: { texture: "#side", uv: [2, 14, 14, 16] },
                    south: { texture: "#side", uv: [2, 14, 14, 16] },
                },
            },
            {
                from: [2, 0, 14],
                to: [14, 2, 16],
                faces: {
                    up: { texture: "#bottom", uv: [2, 14, 14, 16] },
                    down: { texture: "#bottom", uv: [2, 14, 14, 16] },
                    north: { texture: "#side", uv: [2, 14, 14, 16] },
                    south: { texture: "#side", uv: [2, 14, 14, 16] },
                },
            },
            {
                from: [14, 0, 2],
                to: [16, 2, 14],
                faces: {
                    up: { texture: "#bottom", uv: [14, 2, 16, 14] },
                    down: { texture: "#bottom", uv: [14, 2, 16, 14] },
                    east: { texture: "#side", uv: [2, 14, 14, 16] },
                    west: { texture: "#side", uv: [2, 14, 14, 16] },
                },
            },
            {
                from: [0, 0, 2],
                to: [2, 2, 14],
                faces: {
                    up: { texture: "#bottom", uv: [0, 2, 2, 14] },
                    down: { texture: "#bottom", uv: [0, 2, 2, 14] },
                    east: { texture: "#side", uv: [2, 14, 14, 16] },
                    west: { texture: "#side", uv: [2, 14, 14, 16] },
                },
            },
        ];
        return {
            replace: true,
            sourceLabel: "bedrock-scaffolding-3d",
            displayGui: { rotation: [30, 225, 0], translation: [0, 0, 0], scale: [0.625, 0.625, 0.625] },
            parts: [{ rotX: 0, rotY: 0, textures: { top: topRef, side: sideRef, bottom: bottomRef }, elements }],
        };
    }

    return null;
}

/**
 * Synthesizes 3D geometry for Bedrock-exclusive and Bedrock-early blocks
 * (e.g. `border_block` as a wall, `allow`, `deny`, `element_*`, `black_concrete_stairs`, `*_slab`, `*_wall`, etc.)
 * using 100% Bedrock official `blocks.json` + `terrain_texture.json` textures.
 */
export function buildBedrockExclusiveModel(
    rawId: string,
    bedrock: BedrockPack,
    java: JavaModelLoader
): SpecialBlockGeometry | null {
    const id = stripMcPrefix(rawId);

    const resolveFacesForId = (targetId: string): Record<FaceDir, string> | null => {
        const beFaces = bedrock.getBlockFaceTextures(targetId, true);
        if (beFaces) {
            const pick = (d: FaceDir) => beFaces[d] ?? beFaces.side ?? beFaces.up;
            const any = pick("up") ?? pick("north");
            if (any) {
                const map: Record<FaceDir, string> = {
                    up: `bedrock:${(pick("up") ?? any).relPath}`,
                    down: `bedrock:${(pick("down") ?? any).relPath}`,
                    north: `bedrock:${(pick("north") ?? any).relPath}`,
                    south: `bedrock:${(pick("south") ?? any).relPath}`,
                    east: `bedrock:${(pick("east") ?? any).relPath}`,
                    west: `bedrock:${(pick("west") ?? any).relPath}`,
                };
                return map;
            }
        }
        // Try direct file match in Bedrock textures/blocks
        const directBe = bedrock.resolveBlockTextureByName(targetId);
        if (directBe) {
            const ref = `bedrock:${directBe.relPath}`;
            return { up: ref, down: ref, north: ref, south: ref, east: ref, west: ref };
        }
        // Try color-normalized Bedrock texture name (e.g. black_concrete -> concrete_black)
        const colorMatch = targetId.match(
            /^(white|orange|magenta|light_blue|yellow|lime|pink|gray|light_gray|silver|cyan|purple|blue|brown|green|red|black)_(.+)$/
        );
        if (colorMatch) {
            const [, color, base] = colorMatch;
            const beColor = color === "light_gray" ? "silver" : color;
            const cands = [
                `${base}_${beColor}`,
                `${base}_colored_${beColor}`,
                base === "terracotta" ? `hardened_clay_stained_${beColor}` : "",
                base === "wool" ? `wool_colored_${beColor}` : "",
            ].filter(Boolean);
            for (const c of cands) {
                const found = bedrock.resolveBlockTextureByName(c);
                if (found) {
                    const ref = `bedrock:${found.relPath}`;
                    return { up: ref, down: ref, north: ref, south: ref, east: ref, west: ref };
                }
            }
        }
        // Java fallback for base material texture
        const javaPng = path.join(java.javaAssetsDir, "textures", "block", `${targetId}.png`);
        if (fs.existsSync(javaPng)) {
            const ref = `block/${targetId}`;
            return { up: ref, down: ref, north: ref, south: ref, east: ref, west: ref };
        }
        return null;
    };

    let faceRefs = resolveFacesForId(id);

    // Derive material texture from base block for Bedrock-early stairs/slabs/walls/fences/buttons/pressure_plates
    if (!faceRefs && /_(stairs|double_slab|slab|wall|fence|fence_gate|button|pressure_plate|trapdoor)$/.test(id)) {
        const baseId = id.replace(/_(stairs|double_slab|slab|wall|fence|fence_gate|button|pressure_plate|trapdoor)$/, "");
        faceRefs = resolveFacesForId(baseId) ?? resolveFacesForId(`${baseId}_planks`) ?? resolveFacesForId(`${baseId}s`);
    }

    if (!faceRefs) return null;

    const textures: Record<string, string> = {};
    for (const d of ALL_DIRS) textures[d] = faceRefs[d];
    const stdFaces = cubeFaces({
        up: "#up",
        down: "#down",
        north: "#north",
        south: "#south",
        east: "#east",
        west: "#west",
    });

    // `border_block` and `*_wall`: Bedrock inventory wall geometry (two end posts with wide 8px middle bridge)
    if (id === "border_block" || id.endsWith("_wall")) {
        const wallElements: ModelElement[] = [
            // End post 1 (z = -2..4)
            {
                from: [4.5, 0, -2],
                to: [11.5, 16, 4],
                faces: {
                    down: { uv: [4.5, 10, 11.5, 16], texture: "#down" },
                    up: { uv: [4.5, 0, 11.5, 6], texture: "#up" },
                    north: { uv: [4.5, 0, 11.5, 16], texture: "#north" },
                    south: { uv: [4.5, 0, 11.5, 16], texture: "#south" },
                    west: { uv: [0, 0, 6, 16], texture: "#west" },
                    east: { uv: [10, 0, 16, 16], texture: "#east" },
                },
            },
            // End post 2 (z = 12..18)
            {
                from: [4.5, 0, 12],
                to: [11.5, 16, 18],
                faces: {
                    down: { uv: [4.5, 0, 11.5, 6], texture: "#down" },
                    up: { uv: [4.5, 10, 11.5, 16], texture: "#up" },
                    north: { uv: [4.5, 0, 11.5, 16], texture: "#north" },
                    south: { uv: [4.5, 0, 11.5, 16], texture: "#south" },
                    west: { uv: [10, 0, 16, 16], texture: "#west" },
                    east: { uv: [0, 0, 6, 16], texture: "#east" },
                },
            },
            // Connecting lower middle wall (z = 4..12, length 8, height 13)
            {
                from: [5.5, 0, 4],
                to: [10.5, 13, 12],
                faces: {
                    down: { uv: [5.5, 4, 10.5, 12], texture: "#down" },
                    up: { uv: [5.5, 4, 10.5, 12], texture: "#up" },
                    west: { uv: [4, 3, 12, 16], texture: "#west" },
                    east: { uv: [4, 3, 12, 16], texture: "#east" },
                },
            },
        ];
        return {
            replace: true,
            sourceLabel: "bedrock-exclusive-wall",
            displayGui: { rotation: [30, 135, 0], translation: [0, 0, 0], scale: [0.56, 0.56, 0.56] },
            parts: [{ rotX: 0, rotY: 0, textures, elements: wallElements }],
        };
    }

    // `*_stairs`: Bedrock orientation (upper step along +Z under [30, 225, 0]) so top texture runs parallel to step edge
    if (id.endsWith("_stairs")) {
        const stairElements: ModelElement[] = [
            {
                from: [0, 0, 0],
                to: [16, 8, 16],
                faces: {
                    down: { uv: [0, 0, 16, 16], texture: "#down" },
                    up: { uv: [0, 0, 16, 16], texture: "#up" },
                    north: { uv: [0, 8, 16, 16], texture: "#north" },
                    south: { uv: [0, 8, 16, 16], texture: "#south" },
                    west: { uv: [0, 8, 16, 16], texture: "#west" },
                    east: { uv: [0, 8, 16, 16], texture: "#east" },
                },
            },
            {
                from: [0, 8, 8],
                to: [16, 16, 16],
                faces: {
                    up: { uv: [0, 8, 16, 16], texture: "#up" },
                    north: { uv: [0, 0, 16, 8], texture: "#north" },
                    south: { uv: [0, 0, 16, 8], texture: "#south" },
                    east: { uv: [0, 0, 8, 8], texture: "#east" },
                    west: { uv: [8, 0, 16, 8], texture: "#west" },
                },
            },
        ];
        return {
            replace: true,
            sourceLabel: "bedrock-exclusive-stairs",
            displayGui: { rotation: [30, 225, 0], translation: [0, 0, 0], scale: [0.625, 0.625, 0.625] },
            parts: [{ rotX: 0, rotY: 0, textures, elements: stairElements }],
        };
    }

    // `*_slab` (half block; skip double slabs like `double_cut_copper_slab` or `*_double_slab`)
    if (id.endsWith("_slab") && !id.includes("double_")) {
        return {
            replace: true,
            sourceLabel: "bedrock-exclusive-slab",
            displayGui: { rotation: [30, 225, 0], translation: [0, 0, 0], scale: [0.625, 0.625, 0.625] },
            parts: [{ rotX: 0, rotY: 0, textures, elements: [{ from: [0, 0, 0], to: [16, 8, 16], faces: stdFaces }] }],
        };
    }

    // `*_carpet`
    if (id.endsWith("_carpet")) {
        return {
            replace: true,
            sourceLabel: "bedrock-exclusive-carpet",
            displayGui: { rotation: [30, 225, 0], translation: [0, 0, 0], scale: [0.625, 0.625, 0.625] },
            parts: [{ rotX: 0, rotY: 0, textures, elements: [{ from: [0, 0, 0], to: [16, 1, 16], faces: stdFaces }] }],
        };
    }

    // `*_pressure_plate`
    if (id.endsWith("_pressure_plate")) {
        return {
            replace: true,
            sourceLabel: "bedrock-exclusive-plate",
            displayGui: { rotation: [30, 225, 0], translation: [0, 0, 0], scale: [0.625, 0.625, 0.625] },
            parts: [{ rotX: 0, rotY: 0, textures, elements: [{ from: [1, 0, 1], to: [15, 1, 15], faces: stdFaces }] }],
        };
    }

    // `*_button`
    if (id.endsWith("_button")) {
        return {
            replace: true,
            sourceLabel: "bedrock-exclusive-button",
            displayGui: { rotation: [30, 225, 0], translation: [0, 0, 0], scale: [0.85, 0.85, 0.85] },
            parts: [{ rotX: 0, rotY: 0, textures, elements: [{ from: [5, 6, 6], to: [11, 10, 10], faces: stdFaces }] }],
        };
    }

    // Standard full cube (`allow`, `deny`, `element_*`, `camera`, `glowingobsidian`, `netherreactor`, etc.)
    return {
        replace: true,
        sourceLabel: "bedrock-exclusive-cube",
        displayGui: { rotation: [30, 225, 0], translation: [0, 0, 0], scale: [0.625, 0.625, 0.625] },
        parts: [{ rotX: 0, rotY: 0, textures, elements: [{ from: [0, 0, 0], to: [16, 16, 16], faces: stdFaces }] }],
    };
}
