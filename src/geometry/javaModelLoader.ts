import * as fs from "fs";
import * as path from "path";
import { readJsonWithComments, stripMcPrefix } from "../assets/bedrockPack.ts";

export type FaceDir = "up" | "down" | "north" | "south" | "east" | "west";

export interface ModelDisplayTransform {
    rotation?: [number, number, number];
    translation?: [number, number, number];
    scale?: [number, number, number];
}

export interface ModelElementFace {
    uv?: [number, number, number, number];
    texture: string;
    rotation?: number;
    tintindex?: number;
    cullface?: string;
}

export interface ModelElementRotation {
    origin: [number, number, number];
    axis: "x" | "y" | "z";
    angle: number;
    rescale?: boolean;
}

export interface ModelElement {
    from: [number, number, number];
    to: [number, number, number];
    rotation?: ModelElementRotation;
    shade?: boolean;
    shade_direction_override?: string;
    faces: Partial<Record<FaceDir, ModelElementFace>>;
}

export interface ResolvedModelPart {
    elements: ModelElement[];
    textures: Record<string, string>;
    rotX: number;
    rotY: number;
    /** Optional per-part display.gui override */
    displayGui?: ModelDisplayTransform;
}

export interface LoadedJavaBlock {
    javaId: string;
    parts: ResolvedModelPart[];
    displayGui?: ModelDisplayTransform;
    /** Official tint color extracted from Java 1.21.4+/26.3 items/*.json if available */
    itemTintColor?: number;
    /** Whether this model was loaded from a 3D inventory model or placed blockstate */
    modelSource: "java-item-block3d" | "java-blockstate" | "java-direct-block" | "java-fluid";
}

interface RawJavaModel {
    parent?: string;
    textures?: Record<string, string>;
    elements?: ModelElement[];
    display?: Record<string, ModelDisplayTransform>;
    gui_light?: string;
}

interface RawVariantApply {
    model: string;
    x?: number;
    y?: number;
    uvlock?: boolean;
}

interface RawBlockstate {
    variants?: Record<string, RawVariantApply | RawVariantApply[]>;
    multipart?: Array<{
        when?: Record<string, string | boolean | number> | { OR?: Array<Record<string, string | boolean | number>>; AND?: Array<Record<string, string | boolean | number>> };
        apply: RawVariantApply | RawVariantApply[];
    }>;
}

interface RawJavaItemDef {
    model?: RawJavaItemModelNode;
}

interface RawJavaItemModelNode {
    type?: string;
    model?: string;
    base?: string;
    tints?: Array<{ type?: string; value?: number; default?: number }>;
    models?: RawJavaItemModelNode[];
    fallback?: RawJavaItemModelNode;
    on_false?: RawJavaItemModelNode;
    on_true?: RawJavaItemModelNode;
}

/**
 * Known Bedrock ID -> Java ID aliases for geometry lookup.
 */
export const BEDROCK_TO_JAVA_ALIAS: Record<string, string> = {
    grass: "grass_block",
    azalea_leaves_flowered: "flowering_azalea_leaves",
    bed: "red_bed",
    brick_block: "bricks",
    deadbush: "dead_bush",
    dirt_with_roots: "rooted_dirt",
    empty_map: "map",
    end_brick_stairs: "end_stone_brick_stairs",
    end_bricks: "end_stone_bricks",
    fence_gate: "oak_fence_gate",
    frame: "item_frame",
    frog_spawn: "frogspawn",
    glow_frame: "glow_item_frame",
    golden_rail: "powered_rail",
    grass_path: "dirt_path",
    hardened_clay: "terracotta",
    lit_pumpkin: "jack_o_lantern",
    lit_furnace: "furnace",
    lit_blast_furnace: "blast_furnace",
    lit_smoker: "smoker",
    lit_redstone_lamp: "redstone_lamp",
    lit_redstone_ore: "redstone_ore",
    lit_deepslate_redstone_ore: "deepslate_redstone_ore",
    lodestone_compass: "compass",
    magma: "magma_block",
    melon_block: "melon",
    mob_spawner: "spawner",
    nether_brick: "nether_bricks",
    netherbrick: "nether_brick",
    normal_stone_slab: "stone_slab",
    normal_stone_stairs: "stone_stairs",
    noteblock: "note_block",
    prismarine_bricks_stairs: "prismarine_brick_stairs",
    quartz_ore: "nether_quartz_ore",
    red_nether_brick: "red_nether_bricks",
    silver_glazed_terracotta: "light_gray_glazed_terracotta",
    slime: "slime_block",
    small_dripleaf_block: "small_dripleaf",
    snow_layer: "snow",
    stonecutter_block: "stonecutter",
    trapdoor: "oak_trapdoor",
    undyed_shulker_box: "shulker_box",
    waterlily: "lily_pad",
    waxed_copper: "waxed_copper_block",
    web: "cobweb",
    wooden_button: "oak_button",
    wooden_door: "oak_door",
    wooden_pressure_plate: "oak_pressure_plate",
    standing_sign: "oak_sign",
    wall_sign: "oak_sign",
    darkoak_standing_sign: "dark_oak_sign",
    darkoak_wall_sign: "dark_oak_sign",
    standing_banner: "white_banner",
    wall_banner: "white_wall_banner",
    reeds: "sugar_cane",
    beetroot: "beetroots",
    yellow_flower: "dandelion",
    red_flower: "poppy",
    tallgrass: "short_grass",
    double_plant: "sunflower",
    flowing_water: "water",
    flowing_lava: "lava",
    unlit_redstone_torch: "redstone_torch",
    unpowered_repeater: "repeater",
    powered_repeater: "repeater",
    unpowered_comparator: "comparator",
    powered_comparator: "comparator",
    daylight_detector_inverted: "daylight_detector",
    zombie_pigman_spawn_egg: "zombified_piglin_spawn_egg",
    piston_arm_collision: "piston_head",
    sticky_piston_arm_collision: "piston_head_sticky",
    cave_vines_body_with_berries: "cave_vines_plant_lit",
    cave_vines_head_with_berries: "cave_vines_lit",
    portal: "nether_portal",
    trip_wire: "tripwire",
};

/**
 * Blocks that should always be rendered in their 3D placed block form.
 * Empty by default so all blocks match authentic in-game Bedrock inventory appearance
 * (2D sprite when inventory uses a flat sprite, 3D model when inventory uses a 3D block).
 */
const PREFER_PLACED_3D_MODELS = new Set<string>([]);

export function mapBedrockIdToJavaId(bedrockId: string, preserveWallSign = false): string {
    const clean = stripMcPrefix(bedrockId);
    if (preserveWallSign) {
        if (clean === "wall_sign") return "oak_wall_sign";
        if (clean === "darkoak_wall_sign") return "dark_oak_wall_sign";
        if (clean.endsWith("_wall_sign")) return clean.replace(/^darkoak_/, "dark_oak_");
    }
    if (BEDROCK_TO_JAVA_ALIAS[clean]) return BEDROCK_TO_JAVA_ALIAS[clean];
    // Education Edition hardened glass & panes reuse standard glass geometry & textures
    if (clean.startsWith("hard_") && (clean.endsWith("_glass") || clean.endsWith("_glass_pane"))) {
        return clean.slice("hard_".length);
    }
    if (clean.endsWith("_standing_sign")) {
        return clean.replace(/^darkoak_/, "dark_oak_").replace(/_standing_sign$/, "_sign");
    }
    if (clean.endsWith("_wall_sign")) {
        return clean.replace(/^darkoak_/, "dark_oak_").replace(/_wall_sign$/, "_sign");
    }
    if (clean.endsWith("_double_slab")) {
        return clean.replace(/_double_slab$/, "_slab");
    }
    if (clean.startsWith("silver_")) {
        return clean.replace(/^silver_/, "light_gray_");
    }
    return clean;
}

export function resolveTextureVariable(
    textures: Record<string, unknown>,
    ref: unknown,
    depth = 0
): string | null {
    if (!ref || depth > 12) return null;
    if (typeof ref === "object") {
        const obj = ref as { sprite?: string; texture?: string; path?: string };
        return resolveTextureVariable(textures, obj.sprite ?? obj.texture ?? obj.path, depth + 1);
    }
    if (typeof ref !== "string") return null;
    if (ref.startsWith("#")) {
        const key = ref.slice(1);
        return resolveTextureVariable(textures, textures[key], depth + 1);
    }
    // Handle Mojang models that omit the leading `#` on a texture key (e.g. `heavy_core.json`: `"texture": "all"`)
    if (!ref.includes("/") && !ref.includes(":") && Object.prototype.hasOwnProperty.call(textures, ref)) {
        return resolveTextureVariable(textures, textures[ref], depth + 1);
    }
    return stripMcPrefix(ref);
}

export class JavaModelLoader {
    public readonly javaAssetsDir: string;
    private readonly modelCache = new Map<string, { textures: Record<string, string>; elements: ModelElement[] | null; displayGui?: ModelDisplayTransform } | null>();

    constructor(javaAssetsDir: string) {
        this.javaAssetsDir = path.resolve(javaAssetsDir);
    }

    public resolveModel(
        modelRef: string,
        depth = 0
    ): { textures: Record<string, string>; elements: ModelElement[] | null; displayGui?: ModelDisplayTransform } | null {
        if (!modelRef || depth > 16) return null;
        const clean = stripMcPrefix(modelRef);
        if (this.modelCache.has(clean)) {
            return this.modelCache.get(clean) ?? null;
        }

        const modelPath = path.join(this.javaAssetsDir, "models", `${clean}.json`);
        const data = readJsonWithComments<RawJavaModel>(modelPath);
        if (!data) {
            this.modelCache.set(clean, null);
            return null;
        }

        let parent: { textures: Record<string, string>; elements: ModelElement[] | null; displayGui?: ModelDisplayTransform } | null = null;
        if (data.parent && !data.parent.startsWith("builtin/") && !data.parent.startsWith("minecraft:builtin/")) {
            parent = this.resolveModel(data.parent, depth + 1);
        }

        const textures: Record<string, string> = {
            ...(parent?.textures ?? {}),
            ...(data.textures ?? {}),
        };
        const elements = data.elements ?? parent?.elements ?? null;
        const displayGui = data.display?.gui ?? parent?.displayGui;

        const resolved = { textures, elements, displayGui };
        this.modelCache.set(clean, resolved);
        return resolved;
    }

    private extractItemModelInfo(node: RawJavaItemModelNode | undefined): {
        modelRefs: string[];
        tintColor?: number;
    } {
        if (!node) return { modelRefs: [] };

        let tintColor: number | undefined;
        if (Array.isArray(node.tints) && node.tints.length > 0) {
            const t0 = node.tints[0];
            if (t0.type === "minecraft:potion") {
                // Bedrock potion/tipped-arrow sprites are already pre-colored (bottle + cork + liquid);
                // applying Java's layer-0 liquid tint to the entire sprite darkens the glass and cork.
            } else if (t0.type === "minecraft:constant" && typeof t0.value === "number") {
                tintColor = t0.value & 0xffffff;
            } else if (t0.type === "minecraft:grass") {
                tintColor = 0x79c05a;
            } else if (t0.type === "minecraft:foliage" || t0.type === "minecraft:dry_foliage") {
                tintColor = 0x59ae30;
            } else if (typeof t0.default === "number") {
                tintColor = t0.default & 0xffffff;
            }
        }

        const t = node.type ?? "";
        if (t === "minecraft:model" && node.model) {
            return { modelRefs: [stripMcPrefix(node.model)], tintColor };
        }
        if (t === "minecraft:composite" && Array.isArray(node.models)) {
            const refs: string[] = [];
            for (const child of node.models) {
                const sub = this.extractItemModelInfo(child);
                refs.push(...sub.modelRefs);
                if (tintColor === undefined && sub.tintColor !== undefined) tintColor = sub.tintColor;
            }
            return { modelRefs: refs, tintColor };
        }
        if (t === "minecraft:select" && node.fallback) {
            return this.extractItemModelInfo(node.fallback);
        }
        if (t === "minecraft:condition" && node.on_false) {
            return this.extractItemModelInfo(node.on_false);
        }
        return { modelRefs: [], tintColor };
    }

    private pickDefaultVariant(
        variants: Record<string, RawVariantApply | RawVariantApply[]>,
        javaId = ""
    ): RawVariantApply | null {
        const entries = Object.entries(variants);
        if (entries.length === 0) return null;
        if (variants[""]) {
            const v = variants[""];
            return Array.isArray(v) ? v[0] : v;
        }

        const isCampfire = javaId.includes("campfire");
        const isHopper = javaId === "hopper";
        const isBell = javaId === "bell";
        const isAmethyst = javaId === "amethyst_cluster" || javaId.endsWith("_amethyst_bud");

        // Prefer facing=north so orientable blocks face the viewer under standard display.gui [30, 225, 0]
        const preferredTokens: Array<[string, number]> = [
            ["facing=down", isHopper ? 10 : 0],
            ["facing=up", isAmethyst ? 10 : 0],
            ["attachment=floor", isBell ? 10 : 0],
            ["face=floor", 10],
            ["shape=north_south", 10],
            ["thickness=tip", 8],
            ["vertical_direction=up", 6],
            ["facing=north", 6],
            ["facing=east", 3],
            ["facing=south", 2],
            ["half=bottom", 4],
            ["half=lower", 4],
            ["type=bottom", 4],
            ["shape=straight", 4],
            ["tilt=none", 6],
            ["open=false", 3],
            ["hinge=left", 3],
            ["powered=false", 3],
            ["short=false", 4],
            ["type=normal", 4],
            ["lit=true", isCampfire ? 8 : 0],
            ["lit=false", isCampfire ? 0 : 3],
            ["waterlogged=false", 2],
            ["axis=y", 4],
            ["rotation=0", 5],
            ["age=0", 2],
            ["level=0", 2],
            ["attached=false", 2],
            ["hanging=false", 4],
            ["part=foot", 2],
            ["in_wall=false", 2],
            ["stage=0", 2],
            ["eggs=1", 2],
            ["pickles=1", 2],
            ["bites=0", 4],
            ["moisture=0", 2],
            ["layers=1", 2],
            ["flower_amount=4", 4],
            ["segment_amount=4", 4],
        ];

        let best = entries[0][1];
        let bestScore = -1;
        for (const [key, val] of entries) {
            const tokens = key.split(",");
            let score = 0;
            for (const [tok, weight] of preferredTokens) {
                if (weight > 0 && tokens.includes(tok)) score += weight;
            }
            if (score > bestScore) {
                bestScore = score;
                best = val;
            }
        }
        return Array.isArray(best) ? best[0] : best;
    }

    private matchesDefaultMultipartWhen(
        when: Record<string, unknown> | undefined
    ): boolean {
        if (!when) return true;
        if ("OR" in when && Array.isArray(when.OR)) {
            return when.OR.some((sub) => this.matchesDefaultMultipartWhen(sub as Record<string, unknown>));
        }
        if ("AND" in when && Array.isArray(when.AND)) {
            return when.AND.every((sub) => this.matchesDefaultMultipartWhen(sub as Record<string, unknown>));
        }

        for (const [prop, rawExpected] of Object.entries(when)) {
            const expectedValues = String(rawExpected).split("|");
            // Default placed state: boolean flags are false, except wall `up` post which is true
            if (prop === "up") {
                if (!expectedValues.includes("true")) return false;
            } else if (
                prop.startsWith("has_bottle_") ||
                prop === "north" ||
                prop === "south" ||
                prop === "east" ||
                prop === "west" ||
                prop === "down" ||
                prop === "open" ||
                prop === "powered" ||
                prop === "lit" ||
                prop === "occupied" ||
                prop === "locked"
            ) {
                if (!expectedValues.includes("false") && !expectedValues.includes("none")) return false;
            } else {
                // Unknown multipart condition: skip unless it explicitly matches "false" or "none" or "0"
                if (
                    !expectedValues.includes("false") &&
                    !expectedValues.includes("none") &&
                    !expectedValues.includes("0")
                ) {
                    return false;
                }
            }
        }
        return true;
    }

    /**
     * Checks Java `items/<id>.json` to determine whether this block is displayed as a flat 2D
     * sprite in the in-game inventory (e.g. doors, rails, torches, lanterns, candles, campfires,
     * brewing_stand, cauldron, hopper, bell, chain, signs, iron_bars, ladder, lever, flowers, bamboo).
     */
    public getInventorySpriteInfo(bedrockId: string): { is2D: boolean; tintColor?: number } {
        const clean = stripMcPrefix(bedrockId);
        // Special alias: Java 26.3 renamed `chain` to `iron_chain`
        const javaId = clean === "chain" ? "iron_chain" : mapBedrockIdToJavaId(clean);

        const itemDefPath = path.join(this.javaAssetsDir, "items", `${javaId}.json`);
        const itemDef = readJsonWithComments<RawJavaItemDef>(itemDefPath);
        if (!itemDef?.model) return { is2D: false };

        const info = this.extractItemModelInfo(itemDef.model);
        if (info.modelRefs.length === 0) return { is2D: false };

        // If every model reference points to an `item/...` model whose parent is item/generated or item/handheld (no 3D block elements)
        const isAllFlatItem = info.modelRefs.every((ref) => {
            if (!ref.startsWith("item/")) return false;
            const resolved = this.resolveModel(ref);
            // Flat item models have no 3D `elements` (they inherit from builtin/generated)
            return !resolved?.elements || resolved.elements.length === 0;
        });

        return { is2D: isAllFlatItem, tintColor: info.tintColor };
    }

    public loadBlock(bedrockId: string, opts?: { preferPlaced3D?: boolean }): LoadedJavaBlock | null {
        const preferPlaced3D = Boolean(opts?.preferPlaced3D);
        const javaId = mapBedrockIdToJavaId(bedrockId, preferPlaced3D);

        // Handle fluids explicitly (Java water/lava models only define `particle`, no geometry elements)
        if (javaId === "water" || javaId === "lava") {
            const tex = javaId === "water" ? "block/water_still" : "block/lava_still";
            const isWater = javaId === "water";
            return {
                javaId,
                modelSource: "java-fluid",
                // Crisp Bedrock plains water cyan-blue tint
                itemTintColor: isWater ? 0x38a8f0 : undefined,
                displayGui: { rotation: [30, 225, 0], translation: [0, 0, 0], scale: [0.625, 0.625, 0.625] },
                parts: [
                    {
                        rotX: 0,
                        rotY: 0,
                        textures: { top: tex, side: tex },
                        elements: [
                            {
                                from: [0, 0, 0],
                                to: [16, isWater ? 14 : 16, 16],
                                faces: {
                                    up: { texture: "#top", uv: [0, 0, 16, 16], tintindex: isWater ? 0 : undefined },
                                    down: { texture: "#top", uv: [0, 0, 16, 16], tintindex: isWater ? 0 : undefined },
                                    north: { texture: "#side", uv: [0, 2, 16, 16], tintindex: isWater ? 0 : undefined },
                                    south: { texture: "#side", uv: [0, 2, 16, 16], tintindex: isWater ? 0 : undefined },
                                    east: { texture: "#side", uv: [0, 2, 16, 16], tintindex: isWater ? 0 : undefined },
                                    west: { texture: "#side", uv: [0, 2, 16, 16], tintindex: isWater ? 0 : undefined },
                                },
                            },
                        ],
                    },
                ],
            };
        }

        // 1. Inspect Java items/<javaId>.json for official inventory 3D block model & tints
        const itemDefPath = path.join(this.javaAssetsDir, "items", `${javaId}.json`);
        const itemDef = readJsonWithComments<RawJavaItemDef>(itemDefPath);
        const itemInfo = this.extractItemModelInfo(itemDef?.model);

        const preferPlaced = PREFER_PLACED_3D_MODELS.has(javaId) || PREFER_PLACED_3D_MODELS.has(stripMcPrefix(bedrockId));

        // If item definition points exclusively to 3D `block/...` models (not flat `item/...` sprites)
        // and this block isn't in PREFER_PLACED_3D_MODELS, use that exact inventory model!
        if (!preferPlaced && itemInfo.modelRefs.length > 0 && itemInfo.modelRefs.every((r) => r.startsWith("block/"))) {
            const parts: ResolvedModelPart[] = [];
            let displayGui: ModelDisplayTransform | undefined;
            for (const ref of itemInfo.modelRefs) {
                const resolved = this.resolveModel(ref);
                if (resolved?.elements && resolved.elements.length > 0) {
                    parts.push({
                        elements: resolved.elements,
                        textures: resolved.textures,
                        rotX: 0,
                        rotY: 0,
                        displayGui: resolved.displayGui,
                    });
                    if (!displayGui && resolved.displayGui) displayGui = resolved.displayGui;
                }
            }
            if (parts.length > 0) {
                return this.normalizeBedrockOrientation({
                    javaId,
                    parts,
                    displayGui,
                    itemTintColor: itemInfo.tintColor,
                    modelSource: "java-item-block3d",
                });
            }
        }

        // 2. Check for dedicated `block/<javaId>_inventory` model (fences, walls, buttons, shelves, etc.)
        if (!preferPlaced) {
            const invResolved = this.resolveModel(`block/${javaId}_inventory`);
            if (invResolved?.elements && invResolved.elements.length > 0) {
                return this.normalizeBedrockOrientation({
                    javaId,
                    parts: [
                        {
                            elements: invResolved.elements,
                            textures: invResolved.textures,
                            rotX: 0,
                            rotY: 0,
                            displayGui: invResolved.displayGui,
                        },
                    ],
                    displayGui: invResolved.displayGui,
                    itemTintColor: itemInfo.tintColor,
                    modelSource: "java-item-block3d",
                });
            }
        }

        // 3. Load from Java blockstates/<javaId>.json (variants & multipart; strip `waxed_` if Java shares unwaxed blockstate)
        let bsPath = path.join(this.javaAssetsDir, "blockstates", `${javaId}.json`);
        if (!fs.existsSync(bsPath) && javaId.startsWith("waxed_")) {
            const unwaxedBs = path.join(this.javaAssetsDir, "blockstates", `${javaId.slice("waxed_".length)}.json`);
            if (fs.existsSync(unwaxedBs)) bsPath = unwaxedBs;
        }
        const bs = readJsonWithComments<RawBlockstate>(bsPath);
        const parts: ResolvedModelPart[] = [];
        let displayGui: ModelDisplayTransform | undefined;

        const addApply = (apply: RawVariantApply | RawVariantApply[], yOffset = 0) => {
            const chosen = Array.isArray(apply) ? apply[0] : apply;
            if (!chosen?.model) return;
            const resolved = this.resolveModel(chosen.model);
            if (!resolved?.elements || resolved.elements.length === 0) return;
            const elements =
                yOffset === 0
                    ? resolved.elements
                    : resolved.elements.map((el) => ({
                          ...el,
                          from: [el.from[0], el.from[1] + yOffset, el.from[2]] as [number, number, number],
                          to: [el.to[0], el.to[1] + yOffset, el.to[2]] as [number, number, number],
                          rotation: el.rotation
                              ? {
                                    ...el.rotation,
                                    origin: [
                                        el.rotation.origin[0],
                                        el.rotation.origin[1] + yOffset,
                                        el.rotation.origin[2],
                                    ] as [number, number, number],
                                }
                              : undefined,
                      }));
            parts.push({
                elements,
                textures: resolved.textures,
                rotX: chosen.x ?? 0,
                rotY: chosen.y ?? 0,
                displayGui: resolved.displayGui,
            });
            if (!displayGui && resolved.displayGui) displayGui = resolved.displayGui;
        };

        if (bs?.variants) {
            const keys = Object.keys(bs.variants);
            const hasLowerAndUpper =
                preferPlaced3D &&
                keys.some((k) => k.split(",").includes("half=lower")) &&
                keys.some((k) => k.split(",").includes("half=upper"));

            if (hasLowerAndUpper) {
                const lowerVariants: Record<string, RawVariantApply | RawVariantApply[]> = {};
                const upperVariants: Record<string, RawVariantApply | RawVariantApply[]> = {};
                for (const [k, v] of Object.entries(bs.variants)) {
                    const toks = k.split(",");
                    if (toks.includes("half=lower")) lowerVariants[k] = v;
                    if (toks.includes("half=upper")) upperVariants[k] = v;
                }
                const chosenLower = this.pickDefaultVariant(lowerVariants, javaId);
                const chosenUpper = this.pickDefaultVariant(upperVariants, javaId);
                if (chosenLower) addApply(chosenLower, 0);
                if (chosenUpper) addApply(chosenUpper, 16);
                // Frame 2-block-tall placed models (doors, double-tall flowers/grass) centered nicely in 64x64
                if (parts.length === 2) {
                    const isDoor = javaId.endsWith("_door");
                    displayGui = {
                        rotation: isDoor ? [24, 135, 0] : [22, 225, 0],
                        translation: [0, -3.2, 0],
                        scale: isDoor ? [0.43, 0.43, 0.43] : [0.42, 0.42, 0.42],
                    };
                }
            } else {
                const chosen = this.pickDefaultVariant(bs.variants, javaId);
                if (chosen) addApply(chosen);
            }
        } else if (bs?.multipart) {
            for (const rule of bs.multipart) {
                if (this.matchesDefaultMultipartWhen(rule.when as Record<string, unknown> | undefined)) {
                    addApply(rule.apply);
                }
            }
            if (parts.length === 0 && bs.multipart.length > 0) {
                addApply(bs.multipart[0].apply);
            }
        }

        if (parts.length > 0) {
            return this.normalizeBedrockOrientation({
                javaId,
                parts,
                displayGui,
                itemTintColor: itemInfo.tintColor,
                modelSource: "java-blockstate",
            });
        }

        // 4. Direct `models/block/<javaId>.json` fallback
        const direct = this.resolveModel(`block/${javaId}`);
        if (direct?.elements && direct.elements.length > 0) {
            return this.normalizeBedrockOrientation({
                javaId,
                parts: [
                    {
                        elements: direct.elements,
                        textures: direct.textures,
                        rotX: 0,
                        rotY: 0,
                        displayGui: direct.displayGui,
                    },
                ],
                displayGui: direct.displayGui,
                itemTintColor: itemInfo.tintColor,
                modelSource: "java-direct-block",
            });
        }

        return null;
    }

    /**
     * Align Java GUI inventory conventions to real Bedrock Edition inventory conventions:
     * - Stairs: Bedrock places the upper step along +Z under standard [30, 225, 0] rotation,
     *   so top plank/brick grain runs parallel to the step edge (bottom-left -> top-right)
     *   with 1:1 non-stretched UVs, matching in-game Bedrock screenshots.
     * - Fences, walls, fence gates: Bedrock uses [30, 225, 0] instead of Java's [30, 135, 0],
     *   running posts from top-left to bottom-right.
     */
    private normalizeBedrockOrientation(loaded: LoadedJavaBlock): LoadedJavaBlock {
        const id = loaded.javaId;

        if (id.endsWith("_stairs") && loaded.parts.length === 1) {
            const orig = loaded.parts[0];
            const topTex = orig.textures.top ? "#top" : orig.textures.side ? "#side" : "#all";
            const bottomTex = orig.textures.bottom ? "#bottom" : topTex;
            const sideTex = orig.textures.side ? "#side" : topTex;

            const bedrockStairElements: ModelElement[] = [
                {
                    from: [0, 0, 0],
                    to: [16, 8, 16],
                    faces: {
                        down: { uv: [0, 0, 16, 16], texture: bottomTex },
                        up: { uv: [0, 0, 16, 16], texture: topTex },
                        north: { uv: [0, 8, 16, 16], texture: sideTex },
                        south: { uv: [0, 8, 16, 16], texture: sideTex },
                        east: { uv: [0, 8, 16, 16], texture: sideTex },
                        west: { uv: [0, 8, 16, 16], texture: sideTex },
                    },
                },
                {
                    from: [0, 8, 8],
                    to: [16, 16, 16],
                    faces: {
                        up: { uv: [0, 8, 16, 16], texture: topTex },
                        north: { uv: [0, 0, 16, 8], texture: sideTex },
                        south: { uv: [0, 0, 16, 8], texture: sideTex },
                        east: { uv: [0, 0, 8, 8], texture: sideTex },
                        west: { uv: [8, 0, 16, 8], texture: sideTex },
                    },
                },
            ];

            const bedrockGui: ModelDisplayTransform = {
                rotation: [30, 225, 0],
                translation: loaded.displayGui?.translation ?? [0, 0, 0],
                scale: loaded.displayGui?.scale ?? [0.625, 0.625, 0.625],
            };

            return {
                ...loaded,
                displayGui: bedrockGui,
                parts: [
                    {
                        ...orig,
                        rotX: 0,
                        rotY: 0,
                        displayGui: bedrockGui,
                        elements: bedrockStairElements,
                    },
                ],
            };
        }

        if (id.endsWith("_wall") && loaded.parts.length === 1) {
            const orig = loaded.parts[0];
            const wallTex = orig.textures.wall ? "#wall" : orig.textures.side ? "#side" : "#all";
            // Bedrock Edition renders walls in inventory as TWO square end posts with a wide lower
            // connecting bridge in the middle (posts 6px each, middle bridge 8px long).
            const bedrockWallElements: ModelElement[] = [
                // End post 1 (z = -2..4, 7x16x6)
                {
                    from: [4.5, 0, -2],
                    to: [11.5, 16, 4],
                    faces: {
                        down: { uv: [4.5, 10, 11.5, 16], texture: wallTex },
                        up: { uv: [4.5, 0, 11.5, 6], texture: wallTex },
                        north: { uv: [4.5, 0, 11.5, 16], texture: wallTex },
                        south: { uv: [4.5, 0, 11.5, 16], texture: wallTex },
                        west: { uv: [0, 0, 6, 16], texture: wallTex },
                        east: { uv: [10, 0, 16, 16], texture: wallTex },
                    },
                },
                // End post 2 (z = 12..18, 7x16x6)
                {
                    from: [4.5, 0, 12],
                    to: [11.5, 16, 18],
                    faces: {
                        down: { uv: [4.5, 0, 11.5, 6], texture: wallTex },
                        up: { uv: [4.5, 10, 11.5, 16], texture: wallTex },
                        north: { uv: [4.5, 0, 11.5, 16], texture: wallTex },
                        south: { uv: [4.5, 0, 11.5, 16], texture: wallTex },
                        west: { uv: [10, 0, 16, 16], texture: wallTex },
                        east: { uv: [0, 0, 6, 16], texture: wallTex },
                    },
                },
                // Connecting lower wall between the two posts (z = 4..12, 5x13x8)
                {
                    from: [5.5, 0, 4],
                    to: [10.5, 13, 12],
                    faces: {
                        down: { uv: [5.5, 4, 10.5, 12], texture: wallTex },
                        up: { uv: [5.5, 4, 10.5, 12], texture: wallTex },
                        west: { uv: [4, 3, 12, 16], texture: wallTex },
                        east: { uv: [4, 3, 12, 16], texture: wallTex },
                    },
                },
            ];
            const bedrockGui: ModelDisplayTransform = {
                rotation: [30, 135, 0],
                translation: loaded.displayGui?.translation ?? [0, 0, 0],
                scale: [0.56, 0.56, 0.56],
            };
            return {
                ...loaded,
                displayGui: bedrockGui,
                parts: [
                    {
                        ...orig,
                        rotX: 0,
                        rotY: 0,
                        displayGui: bedrockGui,
                        elements: bedrockWallElements,
                    },
                ],
            };
        }

        if (
            id.endsWith("_fence") &&
            loaded.displayGui?.rotation &&
            loaded.displayGui.rotation[1] === 135
        ) {
            const bedrockGui: ModelDisplayTransform = {
                ...loaded.displayGui,
                rotation: [loaded.displayGui.rotation[0], 225, loaded.displayGui.rotation[2]],
            };
            return {
                ...loaded,
                displayGui: bedrockGui,
                parts: loaded.parts.map((p) => ({ ...p, displayGui: bedrockGui })),
            };
        }

        // Glazed terracotta: Bedrock Edition inventory rotates side faces -90deg relative to Java's
        // template_glazed_terracotta.json and rotates top/bottom 90deg so all 3 visible faces
        // (up, east, north) align symmetrically to Bedrock's in-game inventory icon.
        if (id.endsWith("_glazed_terracotta") && loaded.parts.length === 1) {
            const orig = loaded.parts[0];
            const tex = orig.textures.pattern ? "#pattern" : orig.textures.all ? "#all" : "#particle";
            const bedrockGlazedElements: ModelElement[] = [
                {
                    from: [0, 0, 0],
                    to: [16, 16, 16],
                    faces: {
                        down: { uv: [0, 0, 16, 16], texture: tex, rotation: 90 },
                        up: { uv: [0, 0, 16, 16], texture: tex, rotation: 90 },
                        north: { uv: [0, 0, 16, 16], texture: tex, rotation: 0 },
                        east: { uv: [0, 0, 16, 16], texture: tex, rotation: 90 },
                        south: { uv: [0, 0, 16, 16], texture: tex, rotation: 180 },
                        west: { uv: [0, 0, 16, 16], texture: tex, rotation: 270 },
                    },
                },
            ];
            return {
                ...loaded,
                parts: [{ ...orig, elements: bedrockGlazedElements }],
            };
        }

        // Spore blossom hangs from y=15.7; shift down and use a flatter angle matching Bedrock inventory
        if (id === "spore_blossom") {
            const bedrockGui: ModelDisplayTransform = {
                rotation: [10, 225, 0],
                translation: [0, -4.5, 0],
                scale: [0.74, 0.74, 0.74],
            };
            return {
                ...loaded,
                displayGui: bedrockGui,
                parts: loaded.parts.map((p) => ({ ...p, displayGui: bedrockGui })),
            };
        }

        // Fence gate geometry is built along the X axis, so Y=135 aligns it top-left -> bottom-right like Bedrock inventory
        if (id.endsWith("_fence_gate")) {
            const baseRot = loaded.displayGui?.rotation ?? [30, 225, 0];
            const bedrockGui: ModelDisplayTransform = {
                rotation: [baseRot[0], 135, baseRot[2]],
                translation: loaded.displayGui?.translation ?? [0, 0, 0],
                scale: loaded.displayGui?.scale ?? [0.625, 0.625, 0.625],
            };
            return {
                ...loaded,
                displayGui: bedrockGui,
                parts: loaded.parts.map((p) => ({ ...p, displayGui: bedrockGui })),
            };
        }

        return loaded;
    }

    public resolveJavaTexturePath(texRef: string): string | null {
        const clean = stripMcPrefix(texRef);
        const p = path.join(this.javaAssetsDir, "textures", `${clean}.png`);
        return fs.existsSync(p) ? p : null;
    }
}
