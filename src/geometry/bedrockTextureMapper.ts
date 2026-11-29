import * as fs from "fs";
import * as path from "path";
import {
    type BedrockFaceTextures,
    BedrockPack,
    type ResolvedBedrockTexture,
    stripMcPrefix,
} from "../assets/bedrockPack.ts";
import { compositeDyeableItemTga, compositeOverlayTga, decodeTga, type DecodedImage } from "../assets/tga.ts";
import { type FaceDir, JavaModelLoader } from "./javaModelLoader.ts";

export type TextureOrigin = "bedrock" | "java-fallback";

export interface MappedTexturePayload {
    /** Stable cache key for browser texture deduplication */
    key: string;
    /** Either a PNG file path or an already-decoded RGBA image (for TGA / composited overlay TGA) */
    kind: "png-file" | "rgba";
    filePath?: string;
    rgba?: DecodedImage;
    origin: TextureOrigin;
    /** True if the texture already has Bedrock's baked biome/carried color and must NOT be tinted again */
    preTinted: boolean;
    /** True if the texture requires translucent alpha blending (e.g. water, stained glass, ice) */
    translucent: boolean;
    /** True if back faces should be culled (e.g. clear glass cube so interior lines don't clutter) */
    frontSideOnly?: boolean;
    /** Optional skip flag when an overlay face is already baked into the base face (e.g. grass_side.tga) */
    skipFace?: boolean;
}

export interface TextureMappingStats {
    bedrockHits: number;
    javaFallbacks: number;
    missing: number;
    fallbackSamples: Map<string, number>;
}

const DEFAULT_GRASS_OVERLAY_COLOR = "#79c05a";

/**
 * Explicit Java texture basename (under `textures/block/`) -> Bedrock texture candidate names.
 */
const JAVA_TO_BEDROCK_BLOCK_TEX: Record<string, string[]> = {
    // Grass & Dirt
    grass_block_top: ["grass_top", "grass_carried"],
    grass_block_side: ["grass_side"],
    grass_block_side_overlay: ["grass_side"],
    grass_block_snow: ["grass_side_snowed"],
    dirt_path_top: ["grass_path_top"],
    dirt_path_side: ["grass_path_side"],
    rooted_dirt: ["dirt_with_roots"],
    podzol_top: ["dirt_podzol_top"],
    podzol_side: ["dirt_podzol_side"],
    mycelium_top: ["mycelium_top"],
    mycelium_side: ["mycelium_side"],

    // Leaves (prefer carried or TGA fancy leaves)
    oak_leaves: ["leaves_oak_carried", "leaves_oak"],
    spruce_leaves: ["leaves_spruce_carried", "leaves_spruce"],
    birch_leaves: ["leaves_birch_carried", "leaves_birch"],
    jungle_leaves: ["leaves_jungle_carried", "leaves_jungle"],
    acacia_leaves: ["leaves_acacia_carried", "leaves_acacia"],
    dark_oak_leaves: ["leaves_big_oak_carried", "leaves_big_oak"],
    mangrove_leaves: ["mangrove_leaves_carried", "mangrove_leaves"],
    azalea_leaves: ["azalea_leaves"],
    flowering_azalea_leaves: ["azalea_leaves_flowers"],

    // Planks & Logs & Saplings
    oak_planks: ["planks_oak"],
    spruce_planks: ["planks_spruce"],
    birch_planks: ["planks_birch"],
    jungle_planks: ["planks_jungle"],
    acacia_planks: ["planks_acacia"],
    dark_oak_planks: ["planks_big_oak"],
    oak_log: ["log_oak"],
    oak_log_top: ["log_oak_top"],
    spruce_log: ["log_spruce"],
    spruce_log_top: ["log_spruce_top"],
    birch_log: ["log_birch"],
    birch_log_top: ["log_birch_top"],
    jungle_log: ["log_jungle"],
    jungle_log_top: ["log_jungle_top"],
    acacia_log: ["log_acacia"],
    acacia_log_top: ["log_acacia_top"],
    dark_oak_log: ["log_big_oak"],
    dark_oak_log_top: ["log_big_oak_top"],
    oak_sapling: ["sapling_oak"],
    spruce_sapling: ["sapling_spruce"],
    birch_sapling: ["sapling_birch"],
    jungle_sapling: ["sapling_jungle"],
    acacia_sapling: ["sapling_acacia"],
    dark_oak_sapling: ["sapling_roofed_oak"],

    // Flowers & Plants
    poppy: ["flower_rose"],
    dandelion: ["flower_dandelion"],
    blue_orchid: ["flower_blue_orchid"],
    allium: ["flower_allium"],
    azure_bluet: ["flower_houstonia"],
    red_tulip: ["flower_tulip_red"],
    orange_tulip: ["flower_tulip_orange"],
    white_tulip: ["flower_tulip_white"],
    pink_tulip: ["flower_tulip_pink"],
    oxeye_daisy: ["flower_oxeye_daisy"],
    cornflower: ["flower_cornflower"],
    lily_of_the_valley: ["flower_lily_of_the_valley"],
    wither_rose: ["flower_wither_rose"],
    short_grass: ["tallgrass"],
    fern: ["fern"],
    dead_bush: ["deadbush"],
    lily_pad: ["waterlily"],
    sugar_cane: ["reeds"],
    cobweb: ["web"],
    sweet_berry_bush_stage0: ["sweet_berry_bush_stage0"],
    nether_wart_stage0: ["nether_wart_stage_0"],
    wheat_stage0: ["wheat_stage_0"],

    // Functional blocks & Redstone
    torch: ["torch_on"],
    redstone_torch: ["redstone_torch_on"],
    redstone_torch_off: ["redstone_torch_off"],
    furnace_front: ["furnace_front_off"],
    blast_furnace_front: ["blast_furnace_front_off"],
    smoker_front: ["smoker_front_off"],
    dispenser_front: ["dispenser_front_horizontal"],
    dropper_front: ["dropper_front_horizontal"],
    note_block: ["noteblock"],
    spawner: ["mob_spawner"],
    redstone_lamp: ["redstone_lamp_off"],
    comparator: ["comparator_off"],
    repeater: ["repeater_off"],
    piston_top: ["piston_top_normal"],
    piston_top_sticky: ["piston_top_sticky"],
    jack_o_lantern: ["pumpkin_face_on"],
    carved_pumpkin: ["pumpkin_face_off"],

    // Stone / Bricks / Minerals / Fluids
    bricks: ["brick"],
    nether_bricks: ["nether_brick"],
    red_nether_bricks: ["red_nether_brick"],
    stone_bricks: ["stonebrick"],
    mossy_stone_bricks: ["stonebrick_mossy"],
    cracked_stone_bricks: ["stonebrick_cracked"],
    chiseled_stone_bricks: ["stonebrick_carved"],
    end_stone_bricks: ["end_bricks"],
    terracotta: ["hardened_clay"],
    slime_block: ["slime"],
    magma: ["magma"],
    water_still: ["water_still_grey", "water_still"],
    water_flow: ["water_flow_grey", "water_flow"],
    lava_still: ["lava_still"],
    lava_flow: ["lava_flow"],
    smooth_stone: ["stone_slab_top"],
    smooth_stone_slab_side: ["stone_slab_side"],
    quartz_block_top: ["quartz_block_top"],
    quartz_block_side: ["quartz_block_side"],
    sandstone: ["sandstone_normal"],
    red_sandstone: ["red_sandstone_normal"],
    prismarine_bricks: ["prismarine_bricks"],
    dark_prismarine: ["prismarine_dark"],
    granite: ["stone_granite"],
    polished_granite: ["stone_granite_smooth"],
    diorite: ["stone_diorite"],
    polished_diorite: ["stone_diorite_smooth"],
    andesite: ["stone_andesite"],
    polished_andesite: ["stone_andesite_smooth"],
    nether_quartz_ore: ["quartz_ore"],
    dried_kelp_top: ["dried_kelp_top"],
    melon_side: ["melon_side"],
    melon_top: ["melon_top"],
    oak_door_top: ["door_wood_upper"],
    oak_door_bottom: ["door_wood_lower"],
    iron_door_top: ["door_iron_upper"],
    iron_door_bottom: ["door_iron_lower"],
    oak_trapdoor: ["trapdoor"],
    iron_chain: ["chain"],
    stonecutter_saw: ["stonecutter2_saw"],
    stonecutter_top: ["stonecutter2_top"],
    stonecutter_side: ["stonecutter2_side"],
    stonecutter_bottom: ["stonecutter2_bottom"],
    end_portal_frame_side: ["endframe_side"],
    end_portal_frame_top: ["endframe_top"],
    end_portal_frame_eye: ["endframe_eye"],
    big_dripleaf_side: ["big_dripleaf_side1"],
    big_dripleaf_tip: ["big_dripleaf_side2"],
    big_dripleaf_stem: ["big_dripleaf_stem"],
    big_dripleaf_top: ["big_dripleaf_top"],
    dried_ghast_hydration_0_north: ["dried_ghast_state_1_front"],
    dried_ghast_hydration_0_south: ["dried_ghast_state_1_back"],
    dried_ghast_hydration_0_east: ["dried_ghast_state_1_right"],
    dried_ghast_hydration_0_west: ["dried_ghast_state_1_left"],
    dried_ghast_hydration_0_top: ["dried_ghast_state_1_top"],
    dried_ghast_hydration_0_bottom: ["dried_ghast_state_1_bottom"],
    dried_ghast_hydration_0_tentacles: ["dried_ghast_state_1_tentacles"],
    shelf_mushroom_stage0: ["shelf_mushroom_small"],
    shelf_mushroom_stage1: ["shelf_mushroom_large"],
    shelf_mushroom_particle: ["shelf_mushroom_small"],
    cave_vines_plant_lit: ["cave_vines_body_berries"],
    cave_vines_lit: ["cave_vines_head_berries"],
    cave_vines_plant: ["cave_vines_body"],
    cave_vines: ["cave_vines_head"],
    nether_portal: ["portal"],
    tripwire: ["trip_wire"],
};

const TRANSLUCENT_PATTERNS = [
    "water_still",
    "water_flow",
    "stained_glass",
    "glass_black",
    "glass_blue",
    "glass_brown",
    "glass_cyan",
    "glass_gray",
    "glass_green",
    "glass_light_blue",
    "glass_lime",
    "glass_magenta",
    "glass_orange",
    "glass_pink",
    "glass_purple",
    "glass_red",
    "glass_silver",
    "glass_white",
    "glass_yellow",
    "ice",
    "slime",
    "honey_block",
    "tinted_glass",
    "nether_portal",
];

function isTranslucentTexture(name: string): boolean {
    const lower = name.toLowerCase();
    if (lower.includes("packed_ice") || lower.includes("blue_ice") || lower.includes("frosted_ice")) {
        return false;
    }
    return TRANSLUCENT_PATTERNS.some((p) => lower.includes(p));
}

function deriveDynamicBedrockCandidates(javaBaseName: string): string[] {
    const candidates: string[] = [];
    const add = (c: string) => {
        if (c && !candidates.includes(c)) candidates.push(c);
    };

    const explicit = JAVA_TO_BEDROCK_BLOCK_TEX[javaBaseName];
    if (explicit) explicit.forEach(add);

    // Corals & Coral Fans (check BEFORE bare `javaBaseName` so `tube_coral` hits `coral_plant_blue` instead of block cube)
    const coralMatch = javaBaseName.match(/^(dead_)?(tube|brain|bubble|fire|horn)_(coral_block|coral_fan|coral)$/);
    if (coralMatch) {
        const [, dead, ctype, kindPart] = coralMatch;
        const cMap: Record<string, string> = {
            tube: "blue",
            brain: "pink",
            bubble: "purple",
            fire: "red",
            horn: "yellow",
        };
        const col = cMap[ctype];
        const suf = dead ? "_dead" : "";
        if (kindPart === "coral") add(`coral_plant_${col}${suf}`);
        if (kindPart === "coral_fan") add(`coral_fan_${col}${suf}`);
        if (kindPart === "coral_block") add(`coral_${col}${suf}`);
    }

    // Direct name
    add(javaBaseName);

    // Colored blocks: Java `<color>_wool` -> Bedrock `wool_colored_<color>`
    const colorMatch = javaBaseName.match(
        /^(white|orange|magenta|light_blue|yellow|lime|pink|gray|light_gray|cyan|purple|blue|brown|green|red|black)_(.+)$/
    );
    if (colorMatch) {
        const [, color, rest] = colorMatch;
        const beColor = color === "light_gray" ? "silver" : color;
        if (rest === "wool") add(`wool_colored_${beColor}`);
        if (rest === "concrete") add(`concrete_${beColor}`);
        if (rest === "concrete_powder") add(`concrete_powder_${beColor}`);
        if (rest === "terracotta") add(`hardened_clay_stained_${beColor}`);
        if (rest === "stained_glass") add(`glass_${beColor}`);
        if (rest === "stained_glass_pane_top") add(`glass_pane_top_${beColor}`);
        if (rest === "glazed_terracotta") add(`glazed_terracotta_${beColor}`);
        if (rest === "shulker_box") add(`shulker_top_${beColor}`);
        if (rest === "candle") add(`candles/${color}_candle`);
        if (beColor !== color) add(`${beColor}_${rest}`);
    }

    // Doors: `<wood>_door_top` / `bottom` -> `door_<wood>_upper` / `lower`
    const doorMatch = javaBaseName.match(/^([a-z_]+)_door_(top|bottom)$/);
    if (doorMatch) {
        const [, mat, part] = doorMatch;
        const bePart = part === "top" ? "upper" : "lower";
        const beMat = mat === "dark_oak" ? "dark_oak" : mat === "oak" ? "wood" : mat;
        add(`door_${beMat}_${bePart}`);
        add(`${mat}_door_${bePart}`);
    }

    // Tall plants: `<name>_top` / `bottom`
    if (javaBaseName.endsWith("_top") || javaBaseName.endsWith("_bottom")) {
        add(javaBaseName.replace(/_top$/, "_upper").replace(/_bottom$/, "_lower"));
    }

    // Furnace/machine fronts that append `_off` in Bedrock
    if (javaBaseName.endsWith("_front")) {
        add(`${javaBaseName}_off`);
    }

    // Logs/wood/stripped: `stripped_oak_log` -> `stripped_oak_log`
    // Dark oak -> big_oak
    if (javaBaseName.includes("dark_oak")) {
        add(javaBaseName.replace("dark_oak", "big_oak"));
    }

    // Leaves carried fallback
    if (javaBaseName.endsWith("_leaves")) {
        const wood = javaBaseName.replace(/_leaves$/, "");
        add(`leaves_${wood}_carried`);
        add(`leaves_${wood}`);
        add(`${javaBaseName}_carried`);
    }

    return candidates;
}

export class BedrockTextureMapper {
    public readonly bedrock: BedrockPack;
    public readonly java: JavaModelLoader;
    public readonly stats: TextureMappingStats = {
        bedrockHits: 0,
        javaFallbacks: 0,
        missing: 0,
        fallbackSamples: new Map(),
    };
    private readonly payloadCache = new Map<string, MappedTexturePayload>();

    constructor(bedrock: BedrockPack, java: JavaModelLoader) {
        this.bedrock = bedrock;
        this.java = java;
    }

    private materializeBedrockTexture(
        resolved: ResolvedBedrockTexture,
        overrideOverlayColor?: string
    ): MappedTexturePayload {
        const overlayColor = overrideOverlayColor ?? resolved.overlayColor;
        const translucent = isTranslucentTexture(resolved.relPath);
        const baseLower = path.basename(resolved.filePath).toLowerCase();
        const frontSideOnly = baseLower === "glass.png" || baseLower.startsWith("glass_");
        const cacheKey = `be:${resolved.filePath}|ov=${overlayColor ?? ""}|c=${resolved.isCarried ? 1 : 0}`;
        const cached = this.payloadCache.get(cacheKey);
        if (cached) return cached;

        let payload: MappedTexturePayload;
        if (resolved.format === "tga") {
            const rawBuf = fs.readFileSync(resolved.filePath);
            let decoded = decodeTga(rawBuf);
            let preTinted = Boolean(resolved.isCarried) || baseLower.includes("stonecutter2_saw");
            if (overlayColor) {
                decoded = compositeOverlayTga(decoded, overlayColor);
                preTinted = true;
            } else if (resolved.relPath.includes("items/")) {
                const defaultItemTint =
                    baseLower.startsWith("leather_")
                        ? "#a06540"
                        : baseLower === "fireworks_charge.tga"
                            ? "#8a8a8a"
                            : baseLower === "wolf_armor_dyed.tga"
                                ? "#d7a098"
                                : null;
                if (defaultItemTint) {
                    decoded = compositeDyeableItemTga(decoded, defaultItemTint);
                    preTinted = true;
                }
            } else if (resolved.relPath.includes("entity/")) {
                // Bedrock entity TGAs (`enderman.tga`, `spider.tga`, `blaze.tga`, `phantom.tga`, `drowned.tga`)
                // use low non-zero alpha (e.g. a=3 on Enderman's purple eyes!) to encode emissive glow, NOT transparency.
                // Promote emissive pixels (0 < a < 255, or non-black pixels in fully-emissive `blaze.tga`) to opaque a=255.
                const isBlaze = baseLower === "blaze.tga";
                const out = new Uint8Array(decoded.rgba);
                for (let i = 0; i < out.length; i += 4) {
                    const a = out[i + 3];
                    if (a > 0 && a < 255) {
                        out[i + 3] = 255;
                    } else if (isBlaze && a === 0 && (out[i] || out[i + 1] || out[i + 2])) {
                        out[i + 3] = 255;
                    }
                }
                decoded = { width: decoded.width, height: decoded.height, rgba: out };
            }
            payload = {
                key: cacheKey,
                kind: "rgba",
                rgba: decoded,
                origin: "bedrock",
                preTinted,
                translucent,
                frontSideOnly,
            };
        } else {
            // PNG file — note: Bedrock `grass_carried.png` and `*_carried.png` are pre-colored!
            const preTinted =
                Boolean(resolved.isCarried) ||
                baseLower.includes("_carried") ||
                baseLower === "grass_carried.png";
            payload = {
                key: cacheKey,
                kind: "png-file",
                filePath: resolved.filePath,
                origin: "bedrock",
                preTinted,
                translucent,
                frontSideOnly,
            };
        }

        this.payloadCache.set(cacheKey, payload);
        return payload;
    }

    /**
     * Maps a texture reference from a Java model (or special block entity) to a Bedrock-first texture payload.
     */
    public mapTexture(
        texRef: string,
        blockId: string,
        faceDir: FaceDir,
        blockFacesCache?: BedrockFaceTextures | null
    ): MappedTexturePayload | null {
        const cleanRef = stripMcPrefix(texRef);

        // 0. Direct `bedrock:` explicit reference (from Bedrock-exclusive or special block entity geometry)
        if (cleanRef.startsWith("bedrock:")) {
            const rel = cleanRef.slice("bedrock:".length);
            const preferTga = rel.includes("leaves") || rel.includes("grass_side") || rel.includes("entity/sheep/sheep");
            const file = this.bedrock.resolveTextureFile(rel, preferTga);
            if (file) {
                this.stats.bedrockHits++;
                // Bedrock `sheep.tga` uses alpha as dye-mask (a=0 is white wool, a=255 is face/skin)
                const sheepOverlay = rel.includes("entity/sheep/sheep") ? "#f2f2f2" : undefined;
                return this.materializeBedrockTexture(
                    {
                        relPath: rel,
                        filePath: file.filePath,
                        format: file.format,
                    },
                    sheepOverlay
                );
            }
            this.stats.missing++;
            return null;
        }

        // 1. Special case: Java's two-layer `grass_block` (`grass_block_side` + `grass_block_side_overlay`)
        // Bedrock stores both dirt (a=0) and tintable grass (a=255) in a single `grass_side.tga`!
        // Composite `grass_side.tga` with `#79c05a` onto the base side face, and skip the duplicate overlay face
        // to eliminate WebGL z-fighting while staying 100% Bedrock!
        if (cleanRef === "block/grass_block_side_overlay") {
            const sideFile = this.bedrock.resolveTextureFile("textures/blocks/grass_side", true);
            if (sideFile && sideFile.format === "tga") {
                this.stats.bedrockHits++;
                return {
                    key: "skip:grass_side_overlay",
                    kind: "png-file",
                    origin: "bedrock",
                    preTinted: true,
                    translucent: false,
                    skipFace: true,
                };
            }
        }
        if (cleanRef === "block/grass_block_side") {
            const carriedSide = this.bedrock.resolveTerrainKey("grass_carried", 0, true);
            if (carriedSide && carriedSide.format === "tga") {
                this.stats.bedrockHits++;
                return this.materializeBedrockTexture(
                    carriedSide,
                    carriedSide.overlayColor ?? DEFAULT_GRASS_OVERLAY_COLOR
                );
            }
        }
        if (cleanRef === "block/grass_block_top") {
            // Prefer grayscale `grass_top.png` tinted by Java `tintindex: 0` (or `grass_carried.png` if present)
            const grassTop = this.bedrock.resolveTextureFile("textures/blocks/grass_top", false);
            if (grassTop) {
                this.stats.bedrockHits++;
                return this.materializeBedrockTexture({
                    relPath: "textures/blocks/grass_top",
                    filePath: grassTop.filePath,
                    format: grassTop.format,
                    isCarried: false,
                });
            }
        }

        // 2. Entity textures (e.g. `entity/chest/normal`, `entity/bed/red`, `entity/shulker/shulker_undyed`)
        if (cleanRef.startsWith("entity/")) {
            const beEntity = this.bedrock.resolveTextureFile(`textures/${cleanRef}`, false);
            if (beEntity) {
                this.stats.bedrockHits++;
                return this.materializeBedrockTexture({
                    relPath: `textures/${cleanRef}`,
                    filePath: beEntity.filePath,
                    format: beEntity.format,
                });
            }
        }

        // 3. Block textures: try Bedrock name candidates FIRST (100% Bedrock priority!)
        if (cleanRef.startsWith("block/")) {
            const baseName = cleanRef.slice("block/".length);
            const candidates = deriveDynamicBedrockCandidates(baseName);

            for (const cand of candidates) {
                // First check terrain_texture.json (captures overlay_color / carried info!)
                const viaTerrain = this.bedrock.resolveTerrainKey(cand, 0, cand.includes("_carried"));
                if (viaTerrain) {
                    this.stats.bedrockHits++;
                    return this.materializeBedrockTexture(viaTerrain);
                }
                // Then direct file index in textures/blocks/
                const viaFile = this.bedrock.resolveBlockTextureByName(cand);
                if (viaFile) {
                    this.stats.bedrockHits++;
                    return this.materializeBedrockTexture({
                        ...viaFile,
                        isCarried: cand.includes("_carried"),
                    });
                }
            }

            // 4. Fallback to block's own `blocks.json` slot texture for this face direction
            // Skip for `*_hanging_sign` whose Java 3D template uses a dedicated 32x32 alpha atlas with chains.
            if (!baseName.endsWith("_hanging_sign")) {
                const faces =
                    blockFacesCache !== undefined ? blockFacesCache : this.bedrock.getBlockFaceTextures(blockId, true);
                if (faces) {
                    const slotTex = faces[faceDir] ?? faces.side ?? faces.up;
                    if (slotTex) {
                        this.stats.bedrockHits++;
                        return this.materializeBedrockTexture(slotTex);
                    }
                }
            }
        }

        // 5. Item textures referenced inside a block model
        if (cleanRef.startsWith("item/")) {
            const baseName = cleanRef.slice("item/".length);
            const beItem = this.bedrock.getItemSpriteTexture(baseName);
            if (beItem) {
                this.stats.bedrockHits++;
                return this.materializeBedrockTexture(beItem);
            }
        }

        // 6. Final fallback: Java texture (recorded in statistics)
        const javaPath = this.java.resolveJavaTexturePath(cleanRef);
        if (javaPath) {
            this.stats.javaFallbacks++;
            this.stats.fallbackSamples.set(cleanRef, (this.stats.fallbackSamples.get(cleanRef) ?? 0) + 1);
            const key = `je:${javaPath}`;
            const cached = this.payloadCache.get(key);
            if (cached) return cached;
            const payload: MappedTexturePayload = {
                key,
                kind: "png-file",
                filePath: javaPath,
                origin: "java-fallback",
                preTinted: false,
                translucent: isTranslucentTexture(cleanRef),
            };
            this.payloadCache.set(key, payload);
            return payload;
        }

        this.stats.missing++;
        return null;
    }
}
