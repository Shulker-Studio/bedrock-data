import * as fs from "fs";
import type { OverlayManifest } from "./cssOverlays.ts";

export interface LegacyRawData {
    simple: Record<string, string>;
    complex: Record<string, Record<string, string>>;
}

export interface PotionAuxEntry {
    aux: number;
    /** Canonical effect variant key (`null` for base water/mundane/thick/awkward bottles) */
    effectKey: string | null;
    /** Mojang `textures/items/potion_bottle_<suffix>.png` suffix (null for base bottle) */
    bottleSuffix: string | null;
    /** Mojang `textures/items/tipped_arrow_<suffix>.png` suffix (null for non-effect potions 0..4) */
    arrowSuffix: string | null;
    /** Corresponding `minecraft:arrow` data value (`aux + 1` for effect potions) */
    arrowAux: number | null;
    zh_CN: string;
    zh_TW: string;
    en_US: string;
}

/**
 * Complete official Minecraft: Bedrock Edition potion data values (0..46),
 * verified directly against Bedrock Dedicated Server `recipes/potion_type.json`
 * and `Mojang/bedrock-samples` `resource_pack/textures/items/`.
 */
export const POTION_AUX_TABLE: readonly PotionAuxEntry[] = [
    { aux: 0, effectKey: null, bottleSuffix: null, arrowSuffix: "", arrowAux: 1, zh_CN: "水瓶", zh_TW: "水瓶", en_US: "Water Bottle" },
    { aux: 1, effectKey: null, bottleSuffix: null, arrowSuffix: "", arrowAux: 2, zh_CN: "平凡的药水", zh_TW: "平凡藥水", en_US: "Mundane Potion" },
    { aux: 2, effectKey: null, bottleSuffix: null, arrowSuffix: "", arrowAux: 3, zh_CN: "平凡的药水（延长）", zh_TW: "平凡藥水（延長）", en_US: "Long Mundane Potion" },
    { aux: 3, effectKey: null, bottleSuffix: null, arrowSuffix: "", arrowAux: 4, zh_CN: "浓稠的药水", zh_TW: "濃稠藥水", en_US: "Thick Potion" },
    { aux: 4, effectKey: null, bottleSuffix: null, arrowSuffix: "", arrowAux: 5, zh_CN: "粗制的药水", zh_TW: "粗製藥水", en_US: "Awkward Potion" },
    { aux: 5, effectKey: "night_vision", bottleSuffix: "nightVision", arrowSuffix: "nightvision", arrowAux: 6, zh_CN: "夜视药水", zh_TW: "夜視藥水", en_US: "Potion of Night Vision" },
    { aux: 6, effectKey: "night_vision", bottleSuffix: "nightVision", arrowSuffix: "nightvision", arrowAux: 7, zh_CN: "夜视药水（延长）", zh_TW: "夜視藥水（延長）", en_US: "Potion of Night Vision (Long)" },
    { aux: 7, effectKey: "invisibility", bottleSuffix: "invisibility", arrowSuffix: "invisibility", arrowAux: 8, zh_CN: "隐身药水", zh_TW: "隱形藥水", en_US: "Potion of Invisibility" },
    { aux: 8, effectKey: "invisibility", bottleSuffix: "invisibility", arrowSuffix: "invisibility", arrowAux: 9, zh_CN: "隐身药水（延长）", zh_TW: "隱形藥水（延長）", en_US: "Potion of Invisibility (Long)" },
    { aux: 9, effectKey: "leaping", bottleSuffix: "jump", arrowSuffix: "leaping", arrowAux: 10, zh_CN: "跳跃药水", zh_TW: "跳躍藥水", en_US: "Potion of Leaping" },
    { aux: 10, effectKey: "leaping", bottleSuffix: "jump", arrowSuffix: "leaping", arrowAux: 11, zh_CN: "跳跃药水（延长）", zh_TW: "跳躍藥水（延長）", en_US: "Potion of Leaping (Long)" },
    { aux: 11, effectKey: "leaping", bottleSuffix: "jump", arrowSuffix: "leaping", arrowAux: 12, zh_CN: "跳跃药水 II", zh_TW: "跳躍藥水 II", en_US: "Potion of Leaping II" },
    { aux: 12, effectKey: "fire_resistance", bottleSuffix: "fireResistance", arrowSuffix: "fireres", arrowAux: 13, zh_CN: "抗火药水", zh_TW: "抗火藥水", en_US: "Potion of Fire Resistance" },
    { aux: 13, effectKey: "fire_resistance", bottleSuffix: "fireResistance", arrowSuffix: "fireres", arrowAux: 14, zh_CN: "抗火药水（延长）", zh_TW: "抗火藥水（延長）", en_US: "Potion of Fire Resistance (Long)" },
    { aux: 14, effectKey: "swiftness", bottleSuffix: "moveSpeed", arrowSuffix: "swift", arrowAux: 15, zh_CN: "迅捷药水", zh_TW: "迅捷藥水", en_US: "Potion of Swiftness" },
    { aux: 15, effectKey: "swiftness", bottleSuffix: "moveSpeed", arrowSuffix: "swift", arrowAux: 16, zh_CN: "迅捷药水（延长）", zh_TW: "迅捷藥水（延長）", en_US: "Potion of Swiftness (Long)" },
    { aux: 16, effectKey: "swiftness", bottleSuffix: "moveSpeed", arrowSuffix: "swift", arrowAux: 17, zh_CN: "迅捷药水 II", zh_TW: "迅捷藥水 II", en_US: "Potion of Swiftness II" },
    { aux: 17, effectKey: "slowness", bottleSuffix: "moveSlowdown", arrowSuffix: "slow", arrowAux: 18, zh_CN: "迟缓药水", zh_TW: "緩速藥水", en_US: "Potion of Slowness" },
    { aux: 18, effectKey: "slowness", bottleSuffix: "moveSlowdown", arrowSuffix: "slow", arrowAux: 19, zh_CN: "迟缓药水（延长）", zh_TW: "緩速藥水（延長）", en_US: "Potion of Slowness (Long)" },
    { aux: 19, effectKey: "water_breathing", bottleSuffix: "waterBreathing", arrowSuffix: "waterbreathing", arrowAux: 20, zh_CN: "水肺药水", zh_TW: "水下呼吸藥水", en_US: "Potion of Water Breathing" },
    { aux: 20, effectKey: "water_breathing", bottleSuffix: "waterBreathing", arrowSuffix: "waterbreathing", arrowAux: 21, zh_CN: "水肺药水（延长）", zh_TW: "水下呼吸藥水（延長）", en_US: "Potion of Water Breathing (Long)" },
    { aux: 21, effectKey: "healing", bottleSuffix: "heal", arrowSuffix: "healing", arrowAux: 22, zh_CN: "治疗药水", zh_TW: "治療藥水", en_US: "Potion of Healing" },
    { aux: 22, effectKey: "healing", bottleSuffix: "heal", arrowSuffix: "healing", arrowAux: 23, zh_CN: "治疗药水 II", zh_TW: "治療藥水 II", en_US: "Potion of Healing II" },
    { aux: 23, effectKey: "harming", bottleSuffix: "harm", arrowSuffix: "harm", arrowAux: 24, zh_CN: "伤害药水", zh_TW: "傷害藥水", en_US: "Potion of Harming" },
    { aux: 24, effectKey: "harming", bottleSuffix: "harm", arrowSuffix: "harm", arrowAux: 25, zh_CN: "伤害药水 II", zh_TW: "傷害藥水 II", en_US: "Potion of Harming II" },
    { aux: 25, effectKey: "poison", bottleSuffix: "poison", arrowSuffix: "poison", arrowAux: 26, zh_CN: "剧毒药水", zh_TW: "劇毒藥水", en_US: "Potion of Poison" },
    { aux: 26, effectKey: "poison", bottleSuffix: "poison", arrowSuffix: "poison", arrowAux: 27, zh_CN: "剧毒药水（延长）", zh_TW: "劇毒藥水（延長）", en_US: "Potion of Poison (Long)" },
    { aux: 27, effectKey: "poison", bottleSuffix: "poison", arrowSuffix: "poison", arrowAux: 28, zh_CN: "剧毒药水 II", zh_TW: "劇毒藥水 II", en_US: "Potion of Poison II" },
    { aux: 28, effectKey: "regeneration", bottleSuffix: "regeneration", arrowSuffix: "regen", arrowAux: 29, zh_CN: "再生药水", zh_TW: "回復藥水", en_US: "Potion of Regeneration" },
    { aux: 29, effectKey: "regeneration", bottleSuffix: "regeneration", arrowSuffix: "regen", arrowAux: 30, zh_CN: "再生药水（延长）", zh_TW: "回復藥水（延長）", en_US: "Potion of Regeneration (Long)" },
    { aux: 30, effectKey: "regeneration", bottleSuffix: "regeneration", arrowSuffix: "regen", arrowAux: 31, zh_CN: "再生药水 II", zh_TW: "回復藥水 II", en_US: "Potion of Regeneration II" },
    { aux: 31, effectKey: "strength", bottleSuffix: "damageBoost", arrowSuffix: "strength", arrowAux: 32, zh_CN: "力量药水", zh_TW: "力量藥水", en_US: "Potion of Strength" },
    { aux: 32, effectKey: "strength", bottleSuffix: "damageBoost", arrowSuffix: "strength", arrowAux: 33, zh_CN: "力量药水（延长）", zh_TW: "力量藥水（延長）", en_US: "Potion of Strength (Long)" },
    { aux: 33, effectKey: "strength", bottleSuffix: "damageBoost", arrowSuffix: "strength", arrowAux: 34, zh_CN: "力量药水 II", zh_TW: "力量藥水 II", en_US: "Potion of Strength II" },
    { aux: 34, effectKey: "weakness", bottleSuffix: "weakness", arrowSuffix: "weakness", arrowAux: 35, zh_CN: "虚弱药水", zh_TW: "虛弱藥水", en_US: "Potion of Weakness" },
    { aux: 35, effectKey: "weakness", bottleSuffix: "weakness", arrowSuffix: "weakness", arrowAux: 36, zh_CN: "虚弱药水（延长）", zh_TW: "虛弱藥水（延長）", en_US: "Potion of Weakness (Long)" },
    { aux: 36, effectKey: "wither", bottleSuffix: "wither", arrowSuffix: "wither", arrowAux: 37, zh_CN: "衰变药水", zh_TW: "凋零藥水", en_US: "Potion of Decay" },
    { aux: 37, effectKey: "turtle_master", bottleSuffix: "turtleMaster", arrowSuffix: "turtlemaster", arrowAux: 38, zh_CN: "神龟药水", zh_TW: "神龜藥水", en_US: "Potion of the Turtle Master" },
    { aux: 38, effectKey: "turtle_master", bottleSuffix: "turtleMaster", arrowSuffix: "turtlemaster", arrowAux: 39, zh_CN: "神龟药水（延长）", zh_TW: "神龜藥水（延長）", en_US: "Potion of the Turtle Master (Long)" },
    { aux: 39, effectKey: "turtle_master", bottleSuffix: "turtleMaster", arrowSuffix: "turtlemaster", arrowAux: 40, zh_CN: "神龟药水 II", zh_TW: "神龜藥水 II", en_US: "Potion of the Turtle Master II" },
    { aux: 40, effectKey: "slow_falling", bottleSuffix: "slowFall", arrowSuffix: "slowfalling", arrowAux: 41, zh_CN: "缓降药水", zh_TW: "緩降藥水", en_US: "Potion of Slow Falling" },
    { aux: 41, effectKey: "slow_falling", bottleSuffix: "slowFall", arrowSuffix: "slowfalling", arrowAux: 42, zh_CN: "缓降药水（延长）", zh_TW: "緩降藥水（延長）", en_US: "Potion of Slow Falling (Long)" },
    { aux: 42, effectKey: "slowness", bottleSuffix: "moveSlowdown", arrowSuffix: "slow", arrowAux: 43, zh_CN: "迟缓药水 IV", zh_TW: "緩速藥水 IV", en_US: "Potion of Slowness IV" },
    { aux: 43, effectKey: "wind_charged", bottleSuffix: "windCharged", arrowSuffix: "windCharged", arrowAux: 44, zh_CN: "蓄风药水", zh_TW: "蓄風藥水", en_US: "Potion of Wind Charging" },
    { aux: 44, effectKey: "weaving", bottleSuffix: "weaving", arrowSuffix: "weaving", arrowAux: 45, zh_CN: "盘丝药水", zh_TW: "編織藥水", en_US: "Potion of Weaving" },
    { aux: 45, effectKey: "oozing", bottleSuffix: "oozing", arrowSuffix: "oozing", arrowAux: 46, zh_CN: "渗浆药水", zh_TW: "滲漿藥水", en_US: "Potion of Oozing" },
    { aux: 46, effectKey: "infested", bottleSuffix: "infested", arrowSuffix: "infested", arrowAux: 47, zh_CN: "虫蚀药水", zh_TW: "蟲蝕藥水", en_US: "Potion of Infestation" },
];

export const BED_AUX_COLORS: readonly string[] = [
    "white",
    "orange",
    "magenta",
    "light_blue",
    "yellow",
    "lime",
    "pink",
    "gray",
    "light_gray",
    "cyan",
    "purple",
    "blue",
    "brown",
    "green",
    "red",
    "black",
];

/** Official Bedrock `minecraft:banner` data values 0..15 (verified against Mojang recipes) */
export const BANNER_AUX_COLORS: readonly string[] = [
    "black",
    "red",
    "green",
    "brown",
    "blue",
    "purple",
    "cyan",
    "light_gray",
    "gray",
    "pink",
    "lime",
    "yellow",
    "light_blue",
    "magenta",
    "orange",
    "white",
];

/** Map from synthetic item variant ID (e.g. `potion_night_vision`, `tipped_arrow_healing`) to Bedrock texture name */
const VARIANT_SPRITE_TEXTURE_MAP = new Map<string, string>();
const EXTRA_VARIANT_SET = new Set<string>();

// Base tipped arrow sprite (used by `arrow` data values 1..5: Splashing/Water, Mundane, Thick, Awkward)
VARIANT_SPRITE_TEXTURE_MAP.set("tipped_arrow", "tipped_arrow");
EXTRA_VARIANT_SET.add("tipped_arrow");

for (const p of POTION_AUX_TABLE) {
    if (!p.effectKey || !p.bottleSuffix) continue;
    const drinkId = `potion_${p.effectKey}`;
    const splashId = `splash_potion_${p.effectKey}`;
    const lingerId = `lingering_potion_${p.effectKey}`;
    VARIANT_SPRITE_TEXTURE_MAP.set(drinkId, `potion_bottle_${p.bottleSuffix}`);
    VARIANT_SPRITE_TEXTURE_MAP.set(splashId, `potion_bottle_splash_${p.bottleSuffix}`);
    VARIANT_SPRITE_TEXTURE_MAP.set(lingerId, `potion_bottle_lingering_${p.bottleSuffix}`);
    EXTRA_VARIANT_SET.add(drinkId);
    EXTRA_VARIANT_SET.add(splashId);
    EXTRA_VARIANT_SET.add(lingerId);

    if (p.arrowSuffix) {
        const arrowId = `tipped_arrow_${p.effectKey}`;
        VARIANT_SPRITE_TEXTURE_MAP.set(arrowId, `tipped_arrow_${p.arrowSuffix}`);
        EXTRA_VARIANT_SET.add(arrowId);
    }
}

for (const color of BED_AUX_COLORS) {
    EXTRA_VARIANT_SET.add(`${color}_bed`);
}

for (const color of BANNER_AUX_COLORS) {
    EXTRA_VARIANT_SET.add(`${color}_banner`);
}

/**
 * All synthetic item variant IDs rendered into `images_<size>/item/` so every
 * Bedrock potion (0..46), splash potion (0..46), lingering potion (0..46),
 * tipped arrow (6..47), and colored bed (0..15) has a canonical inventory icon.
 */
export const EXTRA_VARIANT_ITEMS: readonly string[] = [...EXTRA_VARIANT_SET].sort();

export function isExtraVariantItem(id: string): boolean {
    return EXTRA_VARIANT_SET.has(id);
}

/**
 * Resolves a synthetic variant item ID (potions / tipped arrows) to its exact
 * Mojang `resource_pack/textures/items/<name>.png` texture key.
 */
export function getVariantSpriteTextureName(cleanId: string): string | null {
    return VARIANT_SPRITE_TEXTURE_MAP.get(cleanId) ?? null;
}

/** Extra legacy / Java-compatible aliases applied only when the key is not already a current Bedrock ID */
const EXTRA_LEGACY_ALIASES: Record<string, string> = {
    grass: "grass_block",
    grass_path: "dirt_path",
    brick_block: "bricks",
    deadbush: "dead_bush",
    dirt_with_roots: "rooted_dirt",
    end_bricks: "end_stone_bricks",
    end_brick_stairs: "end_stone_brick_stairs",
    hardened_clay: "terracotta",
    lit_pumpkin: "jack_o_lantern",
    magma: "magma_block",
    melon_block: "melon",
    mob_spawner: "spawner",
    netherbrick: "nether_brick",
    noteblock: "note_block",
    quartz_ore: "nether_quartz_ore",
    red_nether_brick: "red_nether_bricks",
    slime: "slime_block",
    waterlily: "lily_pad",
    web: "cobweb",
    snow_layer: "snow",
    wooden_door: "oak_door",
    wooden_button: "oak_button",
    wooden_pressure_plate: "oak_pressure_plate",
    trapdoor: "oak_trapdoor",
    fence_gate: "oak_fence_gate",
    standing_sign: "oak_sign",
    wall_sign: "oak_sign",
    sign: "oak_sign",
    fish: "cod",
    reeds: "sugar_cane",
    tipped_arrow: "arrow",
    bottle_o_enchanting: "experience_bottle",
    xp_bottle: "experience_bottle",
    golden_rail: "powered_rail",
    stonecutter_block: "stonecutter",
    undyed_shulker_box: "shulker_box",
    normal_stone_slab: "stone_slab",
    normal_stone_stairs: "stone_stairs",
};

let cachedRawLegacy: LegacyRawData | null = null;

export function loadLegacyItemData(): LegacyRawData {
    if (cachedRawLegacy) return cachedRawLegacy;
    const rawText = fs.readFileSync(new URL("./legacy-item-data.json", import.meta.url), "utf8");
    cachedRawLegacy = JSON.parse(rawText) as LegacyRawData;
    return cachedRawLegacy;
}

export interface ResolveMapDocument {
    version: string;
    generatedAt: string;
    /** `"flat"`: unified `images_<size>/<id>.png` root, with `block/<id>.png` only for blocks differing from their item, and `entity/<id>.png` */
    layout: "flat";
    sizes: number[];
    imageDirs: Record<string, string>;
    /** Unified root icon IDs (`images_<size>/<id>.png`: all inventory items + block-only icons) */
    icons: string[];
    /** Distinct placed 3D block icon IDs (`images_<size>/block/<id>.png`: only blocks whose 3D form differs from `images_<size>/<id>.png`) */
    blocks: string[];
    /** Rendered entity icon IDs (`images_<size>/entity/<id>.png`) */
    entities: string[];
    /** Legacy / renamed 1-to-1 ID aliases (`old_id -> canonical_id`) */
    aliases: Record<string, string>;
    /** Legacy & active data-value mappings (`id -> { [dataValue]: canonical_id }`) */
    aux: Record<string, Record<string, string>>;
    /** Complete Bedrock potion aux metadata (0..46) */
    potions: Array<{
        aux: number;
        effect: string;
        item: string;
        splash: string;
        lingering: string;
        arrowAux: number | null;
        arrow: string | null;
        zh_CN: string;
        zh_TW: string;
        en_US: string;
    }>;
    /** Pure-CSS overlay metadata (enchantment glint, armor trims, banner pattern masks) */
    overlays?: OverlayManifest;
    /** Official Bedrock resource-pack texture paths (string or per-face map) for items & blocks */
    textures?: Record<string, string | Record<string, string>>;
}

export interface BuildResolveMapParams {
    version: string;
    generatedAt: string;
    sizes: number[];
    imageDirs: Record<string, string>;
    /** All IDs emitted at `images_<size>/<id>.png` (all items + block-only IDs) */
    renderedIcons: Iterable<string>;
    /** Only IDs emitted at `images_<size>/block/<id>.png` (distinct 3D placed blocks) */
    renderedDistinctBlocks: Iterable<string>;
    renderedEntities: Iterable<string>;
    overlays?: OverlayManifest;
    textures?: Record<string, string | Record<string, string>>;
}

/**
 * Builds the `resolve-map.json` manifest published on the `data` branch.
 * Every alias and aux entry is validated against the actually rendered PNGs so
 * lookup consumers never hit dead icon paths.
 */
export function buildResolveMap(params: BuildResolveMapParams): ResolveMapDocument {
    const iconSet = new Set(params.renderedIcons);
    const blockSet = new Set(params.renderedDistinctBlocks);
    const entitySet = new Set(params.renderedEntities);
    const hasIcon = (id: string): boolean => iconSet.has(id) || blockSet.has(id);

    const legacy = loadLegacyItemData();
    const validNs = /^[a-z0-9_]+$/;
    const aliases: Record<string, string> = {};
    const aux: Record<string, Record<string, string>> = {};

    // 1. Copy verified complex legacy aux mappings (wool, planks, dye, log, spawn_egg, etc.)
    for (const [legacyId, mapping] of Object.entries(legacy.complex)) {
        if (!validNs.test(legacyId)) continue;
        const filtered: Record<string, string> = {};
        for (const [dataVal, target] of Object.entries(mapping)) {
            const finalTarget = legacy.simple[target] ?? target;
            if (hasIcon(finalTarget)) {
                filtered[dataVal] = finalTarget;
            }
        }
        if (Object.keys(filtered).length > 0) {
            aux[legacyId] = filtered;
        }
    }

    // 2. Copy verified 1-to-1 legacy renames (chaining into complex aux tables when applicable,
    //    e.g. `concretepowder` -> `concrete_powder` -> aux 0..15)
    for (const [oldId, target] of Object.entries(legacy.simple)) {
        if (!validNs.test(oldId)) continue;
        if (aux[target] && !aux[oldId]) {
            aux[oldId] = { ...aux[target] };
        }
        if (hasIcon(target)) {
            aliases[oldId] = target;
        } else if (aux[target]?.["0"] && hasIcon(aux[target]["0"])) {
            // Default data=0 fallback when someone passes e.g. `concretepowder` with no data value
            aliases[oldId] = aux[target]["0"];
        }
    }

    // Also provide default data=0 alias for complex legacy IDs that no longer exist as standalone icons
    // (e.g. `wool` with no data value -> `white_wool`, `planks` -> `oak_planks`)
    for (const [legacyId, mapping] of Object.entries(aux)) {
        if (!hasIcon(legacyId) && !aliases[legacyId] && mapping["0"] && hasIcon(mapping["0"])) {
            aliases[legacyId] = mapping["0"];
        }
    }

    // 3. Add extra legacy / Java-compatible aliases (only when oldId is not already a current icon)
    for (const [oldId, target] of Object.entries(EXTRA_LEGACY_ALIASES)) {
        if (!hasIcon(oldId) && !aliases[oldId] && hasIcon(target)) {
            aliases[oldId] = target;
        }
    }

    // 4. Add active Bedrock multi-aux items: potions (0..46), splash potions (0..46),
    //    lingering potions (0..46), tipped arrows (0..47), and colored beds (0..15)
    const potionAux: Record<string, string> = {};
    const splashAux: Record<string, string> = {};
    const lingeringAux: Record<string, string> = {};
    const arrowAux: Record<string, string> = { "0": "arrow" };

    const potionsMeta: ResolveMapDocument["potions"] = [];

    for (const p of POTION_AUX_TABLE) {
        const drinkTarget = p.effectKey && hasIcon(`potion_${p.effectKey}`) ? `potion_${p.effectKey}` : "potion";
        const splashTarget = p.effectKey && hasIcon(`splash_potion_${p.effectKey}`) ? `splash_potion_${p.effectKey}` : "splash_potion";
        const lingerTarget = p.effectKey && hasIcon(`lingering_potion_${p.effectKey}`) ? `lingering_potion_${p.effectKey}` : "lingering_potion";
        const arrowTarget =
            p.arrowAux === null
                ? null
                : p.effectKey && hasIcon(`tipped_arrow_${p.effectKey}`)
                    ? `tipped_arrow_${p.effectKey}`
                    : hasIcon("tipped_arrow")
                        ? "tipped_arrow"
                        : null;

        if (hasIcon(drinkTarget)) potionAux[String(p.aux)] = drinkTarget;
        if (hasIcon(splashTarget)) splashAux[String(p.aux)] = splashTarget;
        if (hasIcon(lingerTarget)) lingeringAux[String(p.aux)] = lingerTarget;
        if (p.arrowAux !== null && arrowTarget) {
            arrowAux[String(p.arrowAux)] = arrowTarget;
        }

        potionsMeta.push({
            aux: p.aux,
            effect: p.effectKey ?? "water",
            item: drinkTarget,
            splash: splashTarget,
            lingering: lingerTarget,
            arrowAux: p.arrowAux,
            arrow: arrowTarget,
            zh_CN: p.zh_CN,
            zh_TW: p.zh_TW,
            en_US: p.en_US,
        });
    }

    if (Object.keys(potionAux).length > 0) aux.potion = potionAux;
    if (Object.keys(splashAux).length > 0) aux.splash_potion = splashAux;
    if (Object.keys(lingeringAux).length > 0) aux.lingering_potion = lingeringAux;
    if (Object.keys(arrowAux).length > 0) aux.arrow = arrowAux;
    if (aux.arrow) aux.tipped_arrow = { ...arrowAux };

    const bedAux: Record<string, string> = {};
    BED_AUX_COLORS.forEach((color, idx) => {
        const target = `${color}_bed`;
        if (hasIcon(target)) {
            bedAux[String(idx)] = target;
        }
    });
    if (Object.keys(bedAux).length > 0) {
        aux.bed = bedAux;
    }

    const bannerAux: Record<string, string> = {};
    BANNER_AUX_COLORS.forEach((color, idx) => {
        const target = `${color}_banner`;
        if (hasIcon(target)) {
            bannerAux[String(idx)] = target;
        }
    });
    if (Object.keys(bannerAux).length > 0) {
        aux.banner = bannerAux;
    }

    const sortRecord = <T>(rec: Record<string, T>): Record<string, T> =>
        Object.fromEntries(Object.entries(rec).sort(([a], [b]) => a.localeCompare(b)));

    return {
        version: params.version,
        generatedAt: params.generatedAt,
        layout: "flat",
        sizes: [...params.sizes].sort((a, b) => b - a),
        imageDirs: params.imageDirs,
        icons: [...iconSet].sort(),
        blocks: [...blockSet].sort(),
        entities: [...entitySet].sort(),
        aliases: sortRecord(aliases),
        aux: sortRecord(aux),
        potions: potionsMeta,
        ...(params.overlays ? { overlays: params.overlays } : {}),
        ...(params.textures ? { textures: params.textures } : {}),
    };
}

