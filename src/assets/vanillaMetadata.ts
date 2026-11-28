import * as fs from "fs";
import * as path from "path";
import { BedrockPack, readJsonWithComments, stripMcPrefix } from "./bedrockPack.ts";

export type SupportedLocale = "zh_CN" | "zh_TW" | "en_US";

export interface DataValueEntry {
    ID?: string;
    Hex?: string;
    namespace: string;
    name: string;
}

export interface DataValueDocument {
    entity: DataValueEntry[];
    item: DataValueEntry[];
    block: DataValueEntry[];
    biome: DataValueEntry[];
    effect: DataValueEntry[];
    enchant: DataValueEntry[];
    particle: DataValueEntry[];
}

interface LocaleTriplet {
    zh_CN: string;
    zh_TW: string;
    zh_HK?: string;
    en_US?: string;
}

function toTitleCase(id: string): string {
    return id
        .replace(/^minecraft:/, "")
        .split(/[_\s]+/)
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
}

function toHexString(num: number): string {
    if (num < 0) {
        return "-" + Math.abs(num).toString(16).toUpperCase();
    }
    return num.toString(16).toUpperCase();
}

/** Official Bedrock entity numeric IDs (for backward compatibility with BEDataValue consumers) */
const ENTITY_NUMERIC_IDS: Record<string, number> = {
    chicken: 10, cow: 11, pig: 12, sheep: 13, wolf: 14, villager: 15, mooshroom: 16, squid: 17, rabbit: 18, bat: 19,
    iron_golem: 20, snow_golem: 21, ocelot: 22, horse: 23, donkey: 24, mule: 25, skeleton_horse: 26, zombie_horse: 27,
    polar_bear: 28, llama: 29, parrot: 30, dolphin: 31, zombie: 32, creeper: 33, skeleton: 34, spider: 35,
    zombie_pigman: 36, slime: 37, enderman: 38, silverfish: 39, cave_spider: 40, ghast: 41, magma_cube: 42, blaze: 43,
    zombie_villager: 44, witch: 45, stray: 46, husk: 47, wither_skeleton: 48, guardian: 49, elder_guardian: 50,
    npc: 51, wither: 52, ender_dragon: 53, shulker: 54, endermite: 55, agent: 56, vindicator: 57, phantom: 58,
    ravager: 59, armor_stand: 61, tripod_camera: 62, player: 63, item: 64, tnt: 65, falling_block: 66,
    moving_block: 67, xp_bottle: 68, xp_orb: 69, eye_of_ender_signal: 70, ender_crystal: 71, fireworks_rocket: 72,
    thrown_trident: 73, turtle: 74, cat: 75, shulker_bullet: 76, fishing_hook: 77, chalkboard: 78,
    dragon_fireball: 79, arrow: 80, snowball: 81, egg: 82, painting: 83, minecart: 84, fireball: 85,
    splash_potion: 86, ender_pearl: 87, leash_knot: 88, wither_skull: 89, boat: 90, wither_skull_dangerous: 91,
    lightning_bolt: 93, small_fireball: 94, area_effect_cloud: 95, hopper_minecart: 96, tnt_minecart: 97,
    chest_minecart: 98, command_block_minecart: 100, lingering_potion: 101, llama_spit: 102, evocation_fang: 103,
    evocation_illager: 104, vex: 105, ice_bomb: 106, balloon: 107, pufferfish: 108, salmon: 109, drowned: 110,
    tropicalfish: 111, cod: 112, panda: 113, pillager: 114, villager_v2: 115, zombie_villager_v2: 116, shield: 117,
    wandering_trader: 118, elder_guardian_ghost: 120, fox: 121, bee: 122, piglin: 123, hoglin: 124, strider: 125,
    zoglin: 126, piglin_brute: 127, goat: 128, glow_squid: 129, axolotl: 130, warden: 131, frog: 132, tadpole: 133,
    allay: 134, firefly: 135, camel: 138, sniffer: 139, breeze: 140, breeze_wind_charge_projectile: 141,
    armadillo: 142, wind_charge_projectile: 143, bogged: 144, ominous_item_spawner: 145, creaking: 146,
    happy_ghast: 147, copper_golem: 148, nautilus: 149, zombie_nautilus: 150, parched: 151, camel_husk: 152,
    sulfur_cube: 153, cushion: 154, trader_llama: 157, chest_boat: 218,
};

/** Official Bedrock biome translations (Bedrock `.lang` does not ship `biome.*` keys) */
const BIOME_TRANSLATIONS: Record<string, LocaleTriplet> = {
    ocean: { zh_CN: "海洋", zh_TW: "海洋", zh_HK: "海洋", en_US: "Ocean" },
    plains: { zh_CN: "平原", zh_TW: "平原", zh_HK: "平原", en_US: "Plains" },
    desert: { zh_CN: "沙漠", zh_TW: "沙漠", zh_HK: "沙漠", en_US: "Desert" },
    extreme_hills: { zh_CN: "风袭丘陵", zh_TW: "風蝕丘陵", zh_HK: "風襲丘陵地", en_US: "Windswept Hills" },
    forest: { zh_CN: "森林", zh_TW: "森林", zh_HK: "森林", en_US: "Forest" },
    taiga: { zh_CN: "针叶林", zh_TW: "針葉林", zh_HK: "針葉林", en_US: "Taiga" },
    swampland: { zh_CN: "沼泽", zh_TW: "沼澤", zh_HK: "沼澤地", en_US: "Swamp" },
    river: { zh_CN: "河流", zh_TW: "河流", zh_HK: "河流", en_US: "River" },
    hell: { zh_CN: "下界荒地", zh_TW: "地獄荒原", zh_HK: "地獄荒原", en_US: "Nether Wastes" },
    the_end: { zh_CN: "末地", zh_TW: "終界", zh_HK: "終界", en_US: "The End" },
    legacy_frozen_ocean: { zh_CN: "冻洋（旧版）", zh_TW: "寒凍海洋（舊版）", zh_HK: "冰洋（舊版）", en_US: "Legacy Frozen Ocean" },
    frozen_river: { zh_CN: "冻河", zh_TW: "寒凍河流", zh_HK: "冰河", en_US: "Frozen River" },
    ice_plains: { zh_CN: "雪原", zh_TW: "雪原", zh_HK: "雪原", en_US: "Snowy Plains" },
    ice_mountains: { zh_CN: "雪山", zh_TW: "冰雪山地", zh_HK: "雪山", en_US: "Snowy Mountains" },
    mushroom_island: { zh_CN: "蘑菇岛", zh_TW: "蘑菇地", zh_HK: "蘑菇地", en_US: "Mushroom Fields" },
    mushroom_island_shore: { zh_CN: "蘑菇岛岸", zh_TW: "蘑菇地海岸", zh_HK: "蘑菇地海岸", en_US: "Mushroom Field Shore" },
    beach: { zh_CN: "沙滩", zh_TW: "沙灘", zh_HK: "沙灘", en_US: "Beach" },
    desert_hills: { zh_CN: "沙漠丘陵", zh_TW: "沙漠丘陵", zh_HK: "沙漠丘陵地", en_US: "Desert Hills" },
    forest_hills: { zh_CN: "繁茂的丘陵", zh_TW: "疏林丘陵", zh_HK: "疏林丘陵地", en_US: "Wooded Hills" },
    taiga_hills: { zh_CN: "针叶林丘陵", zh_TW: "針葉林丘陵", zh_HK: "針葉林丘陵地", en_US: "Taiga Hills" },
    extreme_hills_edge: { zh_CN: "山地边缘", zh_TW: "山地邊緣", zh_HK: "山地邊緣", en_US: "Mountain Edge" },
    jungle: { zh_CN: "丛林", zh_TW: "叢林", zh_HK: "叢林", en_US: "Jungle" },
    jungle_hills: { zh_CN: "丛林丘陵", zh_TW: "叢林丘陵", zh_HK: "叢林丘陵地", en_US: "Jungle Hills" },
    jungle_edge: { zh_CN: "稀疏丛林", zh_TW: "稀疏叢林", zh_HK: "稀疏叢林", en_US: "Sparse Jungle" },
    deep_ocean: { zh_CN: "深海", zh_TW: "深海", zh_HK: "深海", en_US: "Deep Ocean" },
    stone_beach: { zh_CN: "石岸", zh_TW: "石岸", zh_HK: "石岸", en_US: "Stony Shore" },
    cold_beach: { zh_CN: "积雪沙滩", zh_TW: "冰雪沙灘", zh_HK: "冰雪沙灘", en_US: "Snowy Beach" },
    birch_forest: { zh_CN: "桦木森林", zh_TW: "樺木森林", zh_HK: "樺木森林", en_US: "Birch Forest" },
    birch_forest_hills: { zh_CN: "桦木森林丘陵", zh_TW: "樺木森林丘陵", zh_HK: "樺木森林丘陵地", en_US: "Birch Forest Hills" },
    roofed_forest: { zh_CN: "黑森林", zh_TW: "黑森林", zh_HK: "黑森林", en_US: "Dark Forest" },
    cold_taiga: { zh_CN: "积雪针叶林", zh_TW: "冰雪針葉林", zh_HK: "冰雪針葉林", en_US: "Snowy Taiga" },
    cold_taiga_hills: { zh_CN: "积雪针叶林丘陵", zh_TW: "冰雪針葉林丘陵", zh_HK: "冰雪針葉林丘陵地", en_US: "Snowy Taiga Hills" },
    mega_taiga: { zh_CN: "原始松木针叶林", zh_TW: "原生松木針葉林", zh_HK: "原始松樹針葉林", en_US: "Old Growth Pine Taiga" },
    mega_taiga_hills: { zh_CN: "巨型针叶林丘陵", zh_TW: "巨木針葉林丘陵", zh_HK: "巨木針葉林丘陵地", en_US: "Giant Tree Taiga Hills" },
    extreme_hills_plus_trees: { zh_CN: "风袭森林", zh_TW: "風蝕森林", zh_HK: "風襲森林", en_US: "Windswept Forest" },
    savanna: { zh_CN: "热带草原", zh_TW: "莽原", zh_HK: "熱帶稀樹草原", en_US: "Savanna" },
    savanna_plateau: { zh_CN: "热带高原", zh_TW: "莽原高地", zh_HK: "熱帶稀樹草原高地", en_US: "Savanna Plateau" },
    mesa: { zh_CN: "恶地", zh_TW: "惡地", zh_HK: "惡地", en_US: "Badlands" },
    mesa_plateau_stone: { zh_CN: "繁茂的恶地高原", zh_TW: "繁茂的惡地高地", zh_HK: "繁茂的惡地高地", en_US: "Wooded Badlands" },
    mesa_plateau: { zh_CN: "恶地高原", zh_TW: "惡地高地", zh_HK: "惡地高地", en_US: "Badlands Plateau" },
    warm_ocean: { zh_CN: "暖水海洋", zh_TW: "溫暖海洋", zh_HK: "温暖海洋", en_US: "Warm Ocean" },
    deep_warm_ocean: { zh_CN: "暖水深海", zh_TW: "溫暖深海", zh_HK: "温暖深海", en_US: "Deep Warm Ocean" },
    lukewarm_ocean: { zh_CN: "温水海洋", zh_TW: "溫和海洋", zh_HK: "温和海洋", en_US: "Lukewarm Ocean" },
    deep_lukewarm_ocean: { zh_CN: "温水深海", zh_TW: "溫和深海", zh_HK: "温和深海", en_US: "Deep Lukewarm Ocean" },
    cold_ocean: { zh_CN: "冷水海洋", zh_TW: "寒冷海洋", zh_HK: "寒冷海洋", en_US: "Cold Ocean" },
    deep_cold_ocean: { zh_CN: "冷水深海", zh_TW: "寒冷深海", zh_HK: "寒冷深海", en_US: "Deep Cold Ocean" },
    frozen_ocean: { zh_CN: "冻洋", zh_TW: "寒凍海洋", zh_HK: "冰洋", en_US: "Frozen Ocean" },
    deep_frozen_ocean: { zh_CN: "冰冻深海", zh_TW: "寒凍深海", zh_HK: "寒凍深海", en_US: "Deep Frozen Ocean" },
    bamboo_jungle: { zh_CN: "竹林", zh_TW: "竹林", zh_HK: "竹林", en_US: "Bamboo Jungle" },
    bamboo_jungle_hills: { zh_CN: "竹林丘陵", zh_TW: "竹林丘陵", zh_HK: "竹林丘陵地", en_US: "Bamboo Jungle Hills" },
    sunflower_plains: { zh_CN: "向日葵平原", zh_TW: "向日葵平原", zh_HK: "向日葵平原", en_US: "Sunflower Plains" },
    desert_mutated: { zh_CN: "沙漠湖泊", zh_TW: "沙漠湖泊", zh_HK: "沙漠湖泊", en_US: "Desert Lakes" },
    extreme_hills_mutated: { zh_CN: "风袭沙砾丘陵", zh_TW: "風蝕礫質丘陵", zh_HK: "風襲砂礫丘陵地", en_US: "Windswept Gravelly Hills" },
    flower_forest: { zh_CN: "繁花森林", zh_TW: "繁花森林", zh_HK: "繁花森林", en_US: "Flower Forest" },
    taiga_mutated: { zh_CN: "针叶林山地", zh_TW: "針葉林山地", zh_HK: "針葉林山地", en_US: "Taiga Mountains" },
    swampland_mutated: { zh_CN: "沼泽丘陵", zh_TW: "沼澤丘陵", zh_HK: "沼澤地丘陵地", en_US: "Swamp Hills" },
    ice_plains_spikes: { zh_CN: "冰刺之地", zh_TW: "冰刺", zh_HK: "冰刺之地", en_US: "Ice Spikes" },
    jungle_mutated: { zh_CN: "丛林变种", zh_TW: "特化叢林", zh_HK: "特化叢林", en_US: "Modified Jungle" },
    jungle_edge_mutated: { zh_CN: "丛林边缘变种", zh_TW: "特化叢林邊緣", zh_HK: "特化叢林邊緣", en_US: "Modified Jungle Edge" },
    birch_forest_mutated: { zh_CN: "原始桦木森林", zh_TW: "原生樺木森林", zh_HK: "原始樺木森林", en_US: "Old Growth Birch Forest" },
    birch_forest_hills_mutated: { zh_CN: "高大桦木丘陵", zh_TW: "高樺木丘陵", zh_HK: "高樺木丘陵地", en_US: "Tall Birch Hills" },
    roofed_forest_mutated: { zh_CN: "黑森林丘陵", zh_TW: "黑森林丘陵", zh_HK: "黑森林丘陵地", en_US: "Dark Forest Hills" },
    cold_taiga_mutated: { zh_CN: "积雪针叶林山地", zh_TW: "冰雪針葉林山地", zh_HK: "冰雪針葉林山地", en_US: "Snowy Taiga Mountains" },
    redwood_taiga_mutated: { zh_CN: "原始云杉针叶林", zh_TW: "原生杉木針葉林", zh_HK: "原始雲杉針葉林", en_US: "Old Growth Spruce Taiga" },
    redwood_taiga_hills_mutated: { zh_CN: "巨型云杉针叶林丘陵", zh_TW: "巨杉針葉林丘陵", zh_HK: "巨杉針葉林丘陵地", en_US: "Giant Spruce Taiga Hills" },
    extreme_hills_plus_trees_mutated: { zh_CN: "沙砾山地+", zh_TW: "礫質山地+", zh_HK: "砂礫山地+", en_US: "Modified Gravelly Mountains" },
    savanna_mutated: { zh_CN: "风袭热带草原", zh_TW: "風蝕莽原", zh_HK: "風襲熱帶稀樹草原", en_US: "Windswept Savanna" },
    savanna_plateau_mutated: { zh_CN: "破碎的热带高原", zh_TW: "零碎莽原高地", zh_HK: "零散熱帶稀樹草原高地", en_US: "Shattered Savanna Plateau" },
    mesa_bryce: { zh_CN: "风蚀恶地", zh_TW: "侵蝕惡地", zh_HK: "侵蝕惡地", en_US: "Eroded Badlands" },
    mesa_plateau_stone_mutated: { zh_CN: "繁茂的恶地高原变种", zh_TW: "特化疏林惡地高地", zh_HK: "特化疏林惡地高地", en_US: "Modified Wooded Badlands Plateau" },
    mesa_plateau_mutated: { zh_CN: "恶地高原变种", zh_TW: "特化惡地高地", zh_HK: "特化惡地高地", en_US: "Modified Badlands Plateau" },
    soulsand_valley: { zh_CN: "灵魂沙峡谷", zh_TW: "靈魂砂谷", zh_HK: "靈魂砂谷", en_US: "Soul Sand Valley" },
    crimson_forest: { zh_CN: "绯红森林", zh_TW: "緋紅森林", zh_HK: "猩紅森林", en_US: "Crimson Forest" },
    warped_forest: { zh_CN: "诡异森林", zh_TW: "扭曲森林", zh_HK: "迷離森林", en_US: "Warped Forest" },
    basalt_deltas: { zh_CN: "玄武岩三角洲", zh_TW: "玄武岩三角洲", zh_HK: "玄武巖三角洲", en_US: "Basalt Deltas" },
    jagged_peaks: { zh_CN: "尖峭山峰", zh_TW: "尖峭山峰", zh_HK: "尖峯", en_US: "Jagged Peaks" },
    frozen_peaks: { zh_CN: "冰封山峰", zh_TW: "霜凍山峰", zh_HK: "冰峯", en_US: "Frozen Peaks" },
    snowy_slopes: { zh_CN: "积雪山坡", zh_TW: "雪坡", zh_HK: "雪坡", en_US: "Snowy Slopes" },
    grove: { zh_CN: "雪林", zh_TW: "雪林", zh_HK: "雪林", en_US: "Grove" },
    meadow: { zh_CN: "草甸", zh_TW: "草甸", zh_HK: "草甸", en_US: "Meadow" },
    lush_caves: { zh_CN: "繁茂洞穴", zh_TW: "蒼鬱洞窟", zh_HK: "茂盛洞穴", en_US: "Lush Caves" },
    dripstone_caves: { zh_CN: "溶洞", zh_TW: "鐘乳石洞窟", zh_HK: "溶洞", en_US: "Dripstone Caves" },
    stony_peaks: { zh_CN: "裸岩山峰", zh_TW: "裸岩山峰", zh_HK: "石峯", en_US: "Stony Peaks" },
    deep_dark: { zh_CN: "深暗之域", zh_TW: "深淵", zh_HK: "深暗之域", en_US: "Deep Dark" },
    mangrove_swamp: { zh_CN: "红树林沼泽", zh_TW: "紅樹林沼澤", zh_HK: "紅樹林沼澤地", en_US: "Mangrove Swamp" },
    cherry_grove: { zh_CN: "樱花树林", zh_TW: "櫻花樹林", zh_HK: "櫻花樹林", en_US: "Cherry Grove" },
    pale_garden: { zh_CN: "苍白之园", zh_TW: "蒼白之園", zh_HK: "蒼白之園", en_US: "Pale Garden" },
    sulfur_caves: { zh_CN: "硫黄洞穴", zh_TW: "硫磺洞窟", zh_HK: "硫磺洞穴", en_US: "Sulfur Caves" },
    dappled_forest: { zh_CN: "斑驳森林", zh_TW: "斑駁森林", zh_HK: "斑駁森林", en_US: "Dappled Forest" },
    ice_caves: { zh_CN: "冰洞", zh_TW: "冰洞", zh_HK: "冰洞", en_US: "Ice Caves" },
};

/** Official Bedrock effect numeric IDs & `.lang` key mapping */
const EFFECT_META: Record<string, { id?: number; langKeys: string[]; fallback?: LocaleTriplet }> = {
    speed: { id: 1, langKeys: ["potion.moveSpeed"] },
    slowness: { id: 2, langKeys: ["potion.moveSlowdown"] },
    haste: { id: 3, langKeys: ["potion.digSpeed"] },
    mining_fatigue: { id: 4, langKeys: ["potion.digSlowDown"] },
    strength: { id: 5, langKeys: ["potion.damageBoost"] },
    instant_health: { id: 6, langKeys: ["potion.heal"] },
    instant_damage: { id: 7, langKeys: ["potion.harm"] },
    jump_boost: { id: 8, langKeys: ["potion.jump"] },
    nausea: { id: 9, langKeys: ["potion.confusion"] },
    regeneration: { id: 10, langKeys: ["potion.regeneration"] },
    resistance: { id: 11, langKeys: ["potion.resistance"] },
    fire_resistance: { id: 12, langKeys: ["potion.fireResistance"] },
    water_breathing: { id: 13, langKeys: ["potion.waterBreathing"] },
    invisibility: { id: 14, langKeys: ["potion.invisibility"] },
    blindness: { id: 15, langKeys: ["potion.blindness"] },
    night_vision: { id: 16, langKeys: ["potion.nightVision"] },
    hunger: { id: 17, langKeys: ["potion.hunger"] },
    weakness: { id: 18, langKeys: ["potion.weakness"] },
    poison: { id: 19, langKeys: ["potion.poison"] },
    wither: { id: 20, langKeys: ["potion.wither"] },
    health_boost: { id: 21, langKeys: ["potion.healthBoost"] },
    absorption: { id: 22, langKeys: ["potion.absorption"] },
    saturation: { id: 23, langKeys: ["potion.saturation"] },
    levitation: { id: 24, langKeys: ["potion.levitation"] },
    fatal_poison: {
        id: 25,
        langKeys: [],
        fallback: { zh_CN: "中毒（致命）", zh_TW: "中毒（致命）", zh_HK: "中毒（致命）", en_US: "Fatal Poison" },
    },
    conduit_power: { id: 26, langKeys: ["potion.conduitPower"] },
    slow_falling: { id: 27, langKeys: ["potion.slowFalling"] },
    bad_omen: { id: 28, langKeys: ["effect.badOmen"] },
    village_hero: { id: 29, langKeys: ["effect.villageHero"] },
    darkness: { id: 30, langKeys: ["effect.darkness"] },
    trial_omen: { id: 31, langKeys: ["effect.trial_omen"] },
    wind_charged: { id: 32, langKeys: ["effect.wind_charged", "potion.windCharged"] },
    weaving: { id: 33, langKeys: ["effect.weaving", "potion.weaving"] },
    oozing: { id: 34, langKeys: ["effect.oozing", "potion.oozing"] },
    infested: { id: 35, langKeys: ["effect.infested", "potion.infested"] },
    raid_omen: { id: 36, langKeys: ["effect.raid_omen"] },
    breath_of_the_nautilus: { id: 37, langKeys: ["effect.customNautilus"] },
    freezing: {
        langKeys: ["effect.freezing"],
        fallback: { zh_CN: "冰冻", zh_TW: "冰凍", zh_HK: "冰凍", en_US: "Freezing" },
    },
};

/** Official Bedrock enchantment numeric IDs & `.lang` key mapping (42/42 directly from Bedrock `.lang`!) */
const ENCHANT_META: Record<string, { id?: number; langKeys: string[] }> = {
    protection: { id: 0, langKeys: ["enchantment.protect.all"] },
    fire_protection: { id: 1, langKeys: ["enchantment.protect.fire"] },
    feather_falling: { id: 2, langKeys: ["enchantment.protect.fall"] },
    blast_protection: { id: 3, langKeys: ["enchantment.protect.explosion"] },
    projectile_protection: { id: 4, langKeys: ["enchantment.protect.projectile"] },
    thorns: { id: 5, langKeys: ["enchantment.thorns"] },
    respiration: { id: 6, langKeys: ["enchantment.oxygen"] },
    depth_strider: { id: 7, langKeys: ["enchantment.waterWalker"] },
    aqua_affinity: { id: 8, langKeys: ["enchantment.waterWorker"] },
    sharpness: { id: 9, langKeys: ["enchantment.damage.all"] },
    smite: { id: 10, langKeys: ["enchantment.damage.undead"] },
    bane_of_arthropods: { id: 11, langKeys: ["enchantment.damage.arthropods"] },
    knockback: { id: 12, langKeys: ["enchantment.knockback"] },
    fire_aspect: { id: 13, langKeys: ["enchantment.fire"] },
    looting: { id: 14, langKeys: ["enchantment.lootBonus"] },
    efficiency: { id: 15, langKeys: ["enchantment.digging"] },
    silk_touch: { id: 16, langKeys: ["enchantment.untouching"] },
    unbreaking: { id: 17, langKeys: ["enchantment.durability"] },
    fortune: { id: 18, langKeys: ["enchantment.lootBonusDigger"] },
    power: { id: 19, langKeys: ["enchantment.arrowDamage"] },
    punch: { id: 20, langKeys: ["enchantment.arrowKnockback"] },
    flame: { id: 21, langKeys: ["enchantment.arrowFire"] },
    bow_infinity: { id: 22, langKeys: ["enchantment.arrowInfinite"] },
    luck_of_the_sea: { id: 23, langKeys: ["enchantment.lootBonusFishing"] },
    lure: { id: 24, langKeys: ["enchantment.fishingSpeed"] },
    frost_walker: { id: 25, langKeys: ["enchantment.frostwalker"] },
    mending: { id: 26, langKeys: ["enchantment.mending"] },
    binding: { id: 27, langKeys: ["enchantment.curse.binding"] },
    vanishing: { id: 28, langKeys: ["enchantment.curse.vanishing"] },
    impaling: { id: 29, langKeys: ["enchantment.tridentImpaling"] },
    riptide: { id: 30, langKeys: ["enchantment.tridentRiptide"] },
    loyalty: { id: 31, langKeys: ["enchantment.tridentLoyalty"] },
    channeling: { id: 32, langKeys: ["enchantment.tridentChanneling"] },
    multishot: { id: 33, langKeys: ["enchantment.crossbowMultishot"] },
    piercing: { id: 34, langKeys: ["enchantment.crossbowPiercing"] },
    quick_charge: { id: 35, langKeys: ["enchantment.crossbowQuickCharge"] },
    soul_speed: { id: 36, langKeys: ["enchantment.soul_speed"] },
    swift_sneak: { id: 37, langKeys: ["enchantment.swift_sneak"] },
    wind_burst: { id: 38, langKeys: ["enchantment.heavy_weapon.windburst"] },
    density: { id: 39, langKeys: ["enchantment.heavy_weapon.density"] },
    breach: { id: 40, langKeys: ["enchantment.heavy_weapon.breach"] },
    lunge: { id: 41, langKeys: ["enchantment.lunge"] },
};

/** Readable Chinese/English translations for Bedrock particle identifiers (`resource_pack/particles/*.json`) */
const PARTICLE_TRANSLATIONS: Record<string, LocaleTriplet> = {
    arrow_spell_emitter: { zh_CN: "药箭效果粒子", zh_TW: "藥水箭效果粒子" },
    balloon_gas_particle: { zh_CN: "气球气体粒子", zh_TW: "氣球氣體粒子" },
    basic_bubble_particle: { zh_CN: "基础气泡", zh_TW: "基礎氣泡" },
    basic_bubble_particle_manual: { zh_CN: "基础气泡（手动）", zh_TW: "基礎氣泡（手動）" },
    basic_crit_particle: { zh_CN: "暴击粒子", zh_TW: "暴擊粒子" },
    basic_flame_particle: { zh_CN: "火焰粒子", zh_TW: "火焰粒子" },
    basic_portal_particle: { zh_CN: "传送门粒子", zh_TW: "傳送門粒子" },
    basic_smoke_particle: { zh_CN: "基础烟雾", zh_TW: "基礎煙霧" },
    biome_tinted_leaves_particle: { zh_CN: "群系染色落叶", zh_TW: "生態域染色落葉" },
    bleach: { zh_CN: "漂白剂粒子", zh_TW: "漂白劑粒子" },
    block_destruct: { zh_CN: "方块破坏粒子", zh_TW: "方塊破壞粒子" },
    block_slide: { zh_CN: "方块滑落粒子", zh_TW: "方塊滑落粒子" },
    blue_flame_particle: { zh_CN: "灵魂火焰粒子", zh_TW: "靈魂火焰粒子" },
    breaking_item_icon: { zh_CN: "物品碎裂粒子", zh_TW: "物品碎裂粒子" },
    breaking_item_terrain: { zh_CN: "方块物品碎裂粒子", zh_TW: "方塊物品碎裂粒子" },
    breeze_ground_particle: { zh_CN: "旋风人地面粒子", zh_TW: "旋風人地面粒子" },
    breeze_wind_explosion_emitter: { zh_CN: "旋风人风爆粒子", zh_TW: "旋風人風爆粒子" },
    bubble_column_bubble: { zh_CN: "气泡柱气泡", zh_TW: "氣泡柱氣泡" },
    bubble_column_down_particle: { zh_CN: "下降气泡柱粒子", zh_TW: "下降氣泡柱粒子" },
    bubble_column_up_particle: { zh_CN: "上升气泡柱粒子", zh_TW: "上升氣泡柱粒子" },
    camera_shoot_explosion: { zh_CN: "相机闪光烟雾", zh_TW: "相機閃光煙霧" },
    campfire_smoke_particle: { zh_CN: "营火烟雾", zh_TW: "營火煙霧" },
    campfire_tall_smoke_particle: { zh_CN: "营火高烟柱", zh_TW: "營火高煙柱" },
    candle_flame_particle: { zh_CN: "蜡烛火焰", zh_TW: "蠟燭火焰" },
    cauldron_bubble_particle: { zh_CN: "炼药锅气泡", zh_TW: "鍋釜氣泡" },
    cauldron_explosion_emitter: { zh_CN: "炼药锅爆炸烟雾", zh_TW: "鍋釜爆炸煙霧" },
    cauldron_spell_emitter: { zh_CN: "炼药锅药水粒子", zh_TW: "鍋釜藥水粒子" },
    cauldron_splash_particle: { zh_CN: "炼药锅水花", zh_TW: "鍋釜水花" },
    cherry_leaves_particle: { zh_CN: "樱花花瓣粒子", zh_TW: "櫻花花瓣粒子" },
    colored_flame_particle: { zh_CN: "彩色火焰粒子", zh_TW: "彩色火焰粒子" },
    conduit_absorb_particle: { zh_CN: "潮涌核心吸收粒子", zh_TW: "海靈核心吸收粒子" },
    conduit_attack_emitter: { zh_CN: "潮涌核心攻击粒子", zh_TW: "海靈核心攻擊粒子" },
    conduit_particle: { zh_CN: "潮涌核心符文粒子", zh_TW: "海靈核心符文粒子" },
    creaking_crumble_body: { zh_CN: "嘎枝躯干碎屑", zh_TW: "嘎枝軀幹碎屑" },
    creaking_crumble_head: { zh_CN: "嘎枝头部碎屑", zh_TW: "嘎枝頭部碎屑" },
    creaking_heart_trail: { zh_CN: "嘎枝之心轨迹粒子", zh_TW: "嘎枝之心軌跡粒子" },
    critical_hit_emitter: { zh_CN: "暴击发射器", zh_TW: "暴擊發射器" },
    crop_growth_area_emitter: { zh_CN: "骨粉区域催熟粒子", zh_TW: "骨粉區域催熟粒子" },
    crop_growth_emitter: { zh_CN: "作物催熟粒子", zh_TW: "作物催熟粒子" },
    death_explosion_emitter: { zh_CN: "生物死亡烟雾", zh_TW: "生物死亡煙霧" },
    dolphin_move_particle: { zh_CN: "海豚游动水花", zh_TW: "海豚游動水花" },
    dragon_breath_fire: { zh_CN: "龙息火焰", zh_TW: "龍息火焰" },
    dragon_breath_lingering: { zh_CN: "滞留龙息粒子", zh_TW: "滯留龍息粒子" },
    dragon_breath_trail: { zh_CN: "龙息轨迹粒子", zh_TW: "龍息軌跡粒子" },
    dragon_death_explosion_emitter: { zh_CN: "末影龙死亡爆炸", zh_TW: "終界龍死亡爆炸" },
    dragon_destroy_block: { zh_CN: "末影龙破坏方块粒子", zh_TW: "終界龍破壞方塊粒子" },
    dragon_dying_explosion: { zh_CN: "末影龙濒死爆炸", zh_TW: "終界龍瀕死爆炸" },
    dust_plume: { zh_CN: "尘埃烟柱", zh_TW: "塵埃煙柱" },
    egg_destroy_emitter: { zh_CN: "蛋碎裂粒子", zh_TW: "蛋碎裂粒子" },
    electric_spark_particle: { zh_CN: "电火花粒子", zh_TW: "電火花粒子" },
    elephant_tooth_paste_vapor_particle: { zh_CN: "大象牙膏蒸汽", zh_TW: "大象牙膏蒸汽" },
    enchanting_table_particle: { zh_CN: "附魔台符文粒子", zh_TW: "附魔台符文粒子" },
    end_chest: { zh_CN: "末影箱粒子", zh_TW: "終界箱粒子" },
    endrod: { zh_CN: "末地烛粒子", zh_TW: "終界燭粒子" },
    evocation_fang_particle: { zh_CN: "唤魔者尖牙粒子", zh_TW: "喚魔者尖牙粒子" },
    evoker_spell: { zh_CN: "唤魔者施法粒子", zh_TW: "喚魔者施法粒子" },
    explosion_manual: { zh_CN: "爆炸粒子（手动）", zh_TW: "爆炸粒子（手動）" },
    explosion_particle: { zh_CN: "爆炸粒子", zh_TW: "爆炸粒子" },
    eye_of_ender_bubble_particle: { zh_CN: "末影之眼气泡粒子", zh_TW: "終界之眼氣泡粒子" },
    eyeblossom_close: { zh_CN: "眼眸花闭合粒子", zh_TW: "眼眸花閉合粒子" },
    eyeblossom_open: { zh_CN: "眼眸花绽放粒子", zh_TW: "眼眸花綻放粒子" },
    eyeofender_death_explode_particle: { zh_CN: "末影之眼碎裂粒子", zh_TW: "終界之眼碎裂粒子" },
    falling_border_dust_particle: { zh_CN: "边境方块下落粒子", zh_TW: "邊境方塊下落粒子" },
    falling_dust: { zh_CN: "下落尘埃", zh_TW: "下落塵埃" },
    falling_dust_concrete_powder_particle: { zh_CN: "混凝土粉末下落粒子", zh_TW: "混凝土粉末下落粒子" },
    falling_dust_dragon_egg_particle: { zh_CN: "龙蛋下落粒子", zh_TW: "龍蛋下落粒子" },
    falling_dust_gravel_particle: { zh_CN: "沙砾下落粒子", zh_TW: "礫石下落粒子" },
    falling_dust_red_sand_particle: { zh_CN: "红沙下落粒子", zh_TW: "紅沙下落粒子" },
    falling_dust_sand_particle: { zh_CN: "沙子下落粒子", zh_TW: "沙子下落粒子" },
    falling_dust_scaffolding_particle: { zh_CN: "脚手架下落粒子", zh_TW: "鷹架下落粒子" },
    falling_dust_top_snow_particle: { zh_CN: "积雪下落粒子", zh_TW: "積雪下落粒子" },
    firefly_particle: { zh_CN: "萤火虫粒子", zh_TW: "螢火蟲粒子" },
    fish_hook_particle: { zh_CN: "鱼钩水花粒子", zh_TW: "魚鉤水花粒子" },
    fish_pos_particle: { zh_CN: "鱼群轨迹粒子", zh_TW: "魚群軌跡粒子" },
    geyser_base: { zh_CN: "间歇泉底座粒子", zh_TW: "間歇泉底座粒子" },
    geyser_plume: { zh_CN: "间歇泉喷柱粒子", zh_TW: "間歇泉噴柱粒子" },
    geyser_poof: { zh_CN: "间歇泉烟雾粒子", zh_TW: "間歇泉煙霧粒子" },
    glow_particle: { zh_CN: "发光粒子", zh_TW: "發光粒子" },
    green_flame_particle: { zh_CN: "绿色火焰粒子", zh_TW: "綠色火焰粒子" },
    guardian_attack_particle: { zh_CN: "守卫者光束粒子", zh_TW: "深海守衛光束粒子" },
    guardian_water_move_particle: { zh_CN: "守卫者游动气泡", zh_TW: "深海守衛游動氣泡" },
    heart_particle: { zh_CN: "爱心粒子", zh_TW: "愛心粒子" },
    honey_drip_particle: { zh_CN: "蜂蜜滴落粒子", zh_TW: "蜂蜜滴落粒子" },
    huge_explosion_emitter: { zh_CN: "巨大爆炸粒子", zh_TW: "巨大爆炸粒子" },
    huge_explosion_lab_misc_emitter: { zh_CN: "实验台巨大爆炸", zh_TW: "實驗台巨大爆炸" },
    ice_evaporation_emitter: { zh_CN: "冰蒸发水汽", zh_TW: "冰蒸發水汽" },
    infested_ambient: { zh_CN: "寄生环境粒子", zh_TW: "蟲蝕環境粒子" },
    infested_emitter: { zh_CN: "寄生爆发粒子", zh_TW: "蟲蝕爆發粒子" },
    ink_emitter: { zh_CN: "墨汁喷射粒子", zh_TW: "墨汁噴射粒子" },
    knockback_roar_particle: { zh_CN: "劫掠兽咆哮冲击波", zh_TW: "劫掠獸咆哮衝擊波" },
    lab_table_heatblock_dust_particle: { zh_CN: "热块尘埃粒子", zh_TW: "熱塊塵埃粒子" },
    lab_table_misc_mystical_particle: { zh_CN: "实验台神秘粒子", zh_TW: "實驗台神秘粒子" },
    large_explosion: { zh_CN: "大型爆炸粒子", zh_TW: "大型爆炸粒子" },
    lava_drip_particle: { zh_CN: "熔岩滴落粒子", zh_TW: "熔岩滴落粒子" },
    lava_particle: { zh_CN: "熔岩火星粒子", zh_TW: "熔岩火星粒子" },
    llama_spit_smoke: { zh_CN: "羊驼唾沫粒子", zh_TW: "駱馬唾沫粒子" },
    magic_critical_hit_emitter: { zh_CN: "附魔暴击粒子", zh_TW: "附魔暴擊粒子" },
    magnesium_salts_emitter: { zh_CN: "镁盐粒子", zh_TW: "鎂鹽粒子" },
    misc_fire_vapor_particle: { zh_CN: "火焰蒸汽粒子", zh_TW: "火焰蒸汽粒子" },
    mob_block_spawn_emitter: { zh_CN: "刷怪笼生成烟雾", zh_TW: "生怪磚生成煙霧" },
    mob_portal: { zh_CN: "末影生物传送粒子", zh_TW: "終界生物傳送粒子" },
    mobflame_emitter: { zh_CN: "生物着火火焰", zh_TW: "生物著火火焰" },
    mobflame_single: { zh_CN: "单簇生物火焰", zh_TW: "單簇生物火焰" },
    mobspell_ambient: { zh_CN: "信标药水环境粒子", zh_TW: "烽火台藥水環境粒子" },
    mobspell_emitter: { zh_CN: "药水效果粒子", zh_TW: "藥水效果粒子" },
    mobspell_lingering: { zh_CN: "滞留药水粒子", zh_TW: "滯留藥水粒子" },
    mycelium_dust_particle: { zh_CN: "菌丝孢子粒子", zh_TW: "菌絲孢子粒子" },
    nautilus_bubbles_particle: { zh_CN: "鹦鹉螺气泡粒子", zh_TW: "鸚鵡螺氣泡粒子" },
    nectar_drip_particle: { zh_CN: "花蜜滴落粒子", zh_TW: "花蜜滴落粒子" },
    note_particle: { zh_CN: "音符粒子", zh_TW: "音符粒子" },
    noxious_gas_particle: { zh_CN: "毒气粒子", zh_TW: "毒氣粒子" },
    obsidian_glow_dust_particle: { zh_CN: "哭泣黑曜石光尘", zh_TW: "哭泣黑曜石光塵" },
    obsidian_tear_particle: { zh_CN: "哭泣黑曜石泪滴", zh_TW: "哭泣黑曜石淚滴" },
    ominous_spawning_particle: { zh_CN: "不祥试炼生成粒子", zh_TW: "不祥試煉生成粒子" },
    oozing_ambient: { zh_CN: "渗浆环境粒子", zh_TW: "滲漿環境粒子" },
    oozing_emitter: { zh_CN: "渗浆爆发粒子", zh_TW: "滲漿爆發粒子" },
    orange_poplar_leaves_particle: { zh_CN: "橙色白杨落叶", zh_TW: "橙色白楊落葉" },
    pale_oak_leaves_particle: { zh_CN: "苍白橡木落叶", zh_TW: "蒼白橡木落葉" },
    pause_mob_growth: { zh_CN: "暂停生物生长粒子", zh_TW: "暫停生物生長粒子" },
    phantom_trail_particle: { zh_CN: "幻翼尾迹粒子", zh_TW: "夜魅尾跡粒子" },
    portal_directional: { zh_CN: "定向传送门粒子", zh_TW: "定向傳送門粒子" },
    portal_east_west: { zh_CN: "东西向传送门粒子", zh_TW: "東西向傳送門粒子" },
    portal_north_south: { zh_CN: "南北向传送门粒子", zh_TW: "南北向傳送門粒子" },
    portal_reverse_particle: { zh_CN: "反向传送门粒子", zh_TW: "反向傳送門粒子" },
    raid_omen_ambient: { zh_CN: "袭击之兆环境粒子", zh_TW: "襲擊之兆環境粒子" },
    raid_omen_emitter: { zh_CN: "袭击之兆粒子", zh_TW: "襲擊之兆粒子" },
    rain_splash_particle: { zh_CN: "雨水飞溅粒子", zh_TW: "雨水飛濺粒子" },
    red_poplar_leaves_particle: { zh_CN: "红色白杨落叶", zh_TW: "紅色白楊落葉" },
    redstone_ore_dust_particle: { zh_CN: "红石矿石发光粒子", zh_TW: "紅石礦發光粒子" },
    redstone_repeater_dust_particle: { zh_CN: "红石中继器粒子", zh_TW: "紅石中繼器粒子" },
    redstone_torch_dust_particle: { zh_CN: "红石火把粒子", zh_TW: "紅石火把粒子" },
    redstone_wire_dust_particle: { zh_CN: "红石线尘埃粒子", zh_TW: "紅石線塵埃粒子" },
    reset_mob_growth: { zh_CN: "重置生物生长粒子", zh_TW: "重置生物生長粒子" },
    rising_border_dust_particle: { zh_CN: "边境方块上升粒子", zh_TW: "邊境方塊上升粒子" },
    sculk_charge_particle: { zh_CN: "幽匿充能粒子", zh_TW: "伏聆充能粒子" },
    sculk_charge_pop_particle: { zh_CN: "幽匿充能消散粒子", zh_TW: "伏聆充能消散粒子" },
    sculk_sensor_redstone_particle: { zh_CN: "幽匿感测体红石粒子", zh_TW: "伏聆振測器紅石粒子" },
    sculk_soul_particle: { zh_CN: "幽匿灵魂粒子", zh_TW: "伏聆靈魂粒子" },
    shriek_particle: { zh_CN: "幽匿尖啸体音波", zh_TW: "伏聆嘯口音波" },
    shulker_bullet: { zh_CN: "潜影弹尾迹粒子", zh_TW: "界伏彈尾跡粒子" },
    silverfish_grief_emitter: { zh_CN: "蠹虫钻块烟雾", zh_TW: "蠹魚鑽塊煙霧" },
    small_flame_particle: { zh_CN: "小型火焰粒子", zh_TW: "小型火焰粒子" },
    small_soul_fire_flame: { zh_CN: "小型灵魂火焰", zh_TW: "小型靈魂火焰" },
    smash_ground_particle: { zh_CN: "重锤砸地尘土", zh_TW: "重鎚砸地塵土" },
    smash_ground_particle_center: { zh_CN: "重锤砸地中心尘土", zh_TW: "重鎚砸地中心塵土" },
    sneeze: { zh_CN: "熊猫喷嚏粒子", zh_TW: "貓熊噴嚏粒子" },
    snowflake_particle: { zh_CN: "雪花粒子", zh_TW: "雪花粒子" },
    sonic_explosion: { zh_CN: "监守者音爆粒子", zh_TW: "伏守者音爆粒子" },
    soul_particle: { zh_CN: "灵魂粒子", zh_TW: "靈魂粒子" },
    sparkler_emitter: { zh_CN: "烟花棒火花粒子", zh_TW: "煙火棒火花粒子" },
    splash_spell_emitter: { zh_CN: "喷溅药水粒子", zh_TW: "噴濺藥水粒子" },
    sponge_absorb_water_particle: { zh_CN: "海绵吸水粒子", zh_TW: "海綿吸水粒子" },
    spore_blossom_ambient_particle: { zh_CN: "孢子花环境粒子", zh_TW: "孢子花環境粒子" },
    spore_blossom_shower_particle: { zh_CN: "孢子花飘落粒子", zh_TW: "孢子花飄落粒子" },
    squid_flee_particle: { zh_CN: "鱿鱼逃逸气泡", zh_TW: "魷魚逃逸氣泡" },
    squid_ink_bubble: { zh_CN: "鱿鱼墨汁气泡", zh_TW: "魷魚墨汁氣泡" },
    squid_move_particle: { zh_CN: "鱿鱼游动气泡", zh_TW: "魷魚游動氣泡" },
    stalactite_lava_drip_particle: { zh_CN: "钟乳石滴落熔岩", zh_TW: "鐘乳石滴落熔岩" },
    stalactite_water_drip_particle: { zh_CN: "钟乳石滴落水滴", zh_TW: "鐘乳石滴落水滴" },
    stunned_emitter: { zh_CN: "眩晕粒子", zh_TW: "眩暈粒子" },
    sulfur_bubble_particle: { zh_CN: "硫磺气泡粒子", zh_TW: "硫磺氣泡粒子" },
    sulfur_cube_goo: { zh_CN: "硫磺史莱姆黏液粒子", zh_TW: "硫磺史萊姆黏液粒子" },
    totem_manual: { zh_CN: "不死图腾粒子（手动）", zh_TW: "不死圖騰粒子（手動）" },
    totem_particle: { zh_CN: "不死图腾粒子", zh_TW: "不死圖騰粒子" },
    trial_omen_ambient: { zh_CN: "试炼之兆环境粒子", zh_TW: "試煉之兆環境粒子" },
    trial_omen_emitter: { zh_CN: "试炼之兆粒子", zh_TW: "試煉之兆粒子" },
    trial_omen_single: { zh_CN: "单枚试炼之兆粒子", zh_TW: "單枚試煉之兆粒子" },
    trial_spawner_detection: { zh_CN: "试炼刷怪笼侦测粒子", zh_TW: "試煉生怪磚偵測粒子" },
    trial_spawner_detection_ominous: { zh_CN: "不祥试炼刷怪笼侦测粒子", zh_TW: "不祥試煉生怪磚偵測粒子" },
    underwater_torch_particle: { zh_CN: "水下火把气泡", zh_TW: "水下火把氣泡" },
    vault_connection_particle: { zh_CN: "宝库连接粒子", zh_TW: "寶庫連接粒子" },
    vibration_signal: { zh_CN: "振动信号粒子", zh_TW: "振動訊號粒子" },
    villager_angry: { zh_CN: "村民愤怒粒子", zh_TW: "村民憤怒粒子" },
    villager_happy: { zh_CN: "村民愉悦粒子", zh_TW: "村民愉悅粒子" },
    warden_dig: { zh_CN: "监守者钻地粒子", zh_TW: "伏守者鑽地粒子" },
    water_drip_particle: { zh_CN: "水滴粒子", zh_TW: "水滴粒子" },
    water_evaporation_actor_emitter: { zh_CN: "水蒸发烟雾（实体）", zh_TW: "水蒸發煙霧（實體）" },
    water_evaporation_bucket_emitter: { zh_CN: "下界倒水蒸发烟雾", zh_TW: "地獄倒水蒸發煙霧" },
    water_evaporation_manual: { zh_CN: "水蒸发烟雾（手动）", zh_TW: "水蒸發煙霧（手動）" },
    water_splash_particle: { zh_CN: "水花飞溅粒子", zh_TW: "水花飛濺粒子" },
    water_splash_particle_manual: { zh_CN: "水花飞溅（手动）", zh_TW: "水花飛濺（手動）" },
    water_wake_particle: { zh_CN: "水面波纹粒子", zh_TW: "水面波紋粒子" },
    wax_particle: { zh_CN: "涂蜡粒子", zh_TW: "塗蠟粒子" },
    weaving_ambient: { zh_CN: "盘丝环境粒子", zh_TW: "編織環境粒子" },
    weaving_emitter: { zh_CN: "盘丝爆发粒子", zh_TW: "編織爆發粒子" },
    white_smoke_particle: { zh_CN: "白色烟雾粒子", zh_TW: "白色煙霧粒子" },
    wind_charged_ambient: { zh_CN: "蓄风环境粒子", zh_TW: "蓄風環境粒子" },
    wind_charged_emitter: { zh_CN: "蓄风爆发粒子", zh_TW: "蓄風爆發粒子" },
    wind_explosion_emitter: { zh_CN: "风弹爆炸粒子", zh_TW: "風彈爆炸粒子" },
    witchspell_emitter: { zh_CN: "女巫魔药粒子", zh_TW: "女巫魔藥粒子" },
    wither_boss_invulnerable: { zh_CN: "凋灵无敌护盾粒子", zh_TW: "凋零無敵護盾粒子" },
    yellow_poplar_leaves_particle: { zh_CN: "黄色白杨落叶", zh_TW: "黃色白楊落葉" },
};

function parseLangFile(filePath: string): Map<string, string> {
    const map = new Map<string, string>();
    if (!fs.existsSync(filePath)) return map;
    const raw = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
    for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eq = trimmed.indexOf("=");
        if (eq <= 0) continue;
        const key = trimmed.slice(0, eq).trim();
        const val = trimmed.slice(eq + 1).split("\t#")[0].trim();
        if (val) map.set(key, val);
    }
    return map;
}

function pickFromTriplet(t: LocaleTriplet | undefined, locale: SupportedLocale, fallbackId: string): string {
    if (!t) return toTitleCase(fallbackId);
    if (locale === "zh_CN") return t.zh_CN || toTitleCase(fallbackId);
    if (locale === "zh_TW") return t.zh_TW || t.zh_CN || toTitleCase(fallbackId);
    return t.en_US || toTitleCase(fallbackId);
}

function loadVanillaModuleItems<T>(metaDir: string, filename: string): T[] {
    const p = path.join(metaDir, filename);
    if (!fs.existsSync(p)) return [];
    const data = readJsonWithComments<{ data_items?: T[] }>(p);
    return Array.isArray(data?.data_items) ? data.data_items : [];
}

function loadParticleIds(resourcePackDir: string): string[] {
    const dir = path.join(resourcePackDir, "particles");
    if (!fs.existsSync(dir)) return [];
    const ids = new Set<string>();
    for (const f of fs.readdirSync(dir)) {
        if (!f.endsWith(".json")) continue;
        try {
            const raw = fs.readFileSync(path.join(dir, f), "utf8");
            const m = raw.match(/"identifier"\s*:\s*"([^"]+)"/);
            if (m) ids.add(stripMcPrefix(m[1]));
        } catch {
            // ignore unreadable particle file
        }
    }
    return [...ids].sort((a, b) => a.localeCompare(b));
}

/**
 * Generates formal `BEDataValue/{zh_CN,zh_TW,en_US}.json` documents directly from
 * official Mojang `bedrock-samples` metadata (`vanilladata_modules/*.json`, `particles/*.json`, `texts/*.lang`).
 */
export function buildAllLocaleDataValueDocs(
    bedrock: BedrockPack,
    metaDir: string
): Record<SupportedLocale, DataValueDocument> {
    const textsDir = path.join(bedrock.resourcePackDir, "texts");
    const langMaps: Record<SupportedLocale, Map<string, string>> = {
        zh_CN: parseLangFile(path.join(textsDir, "zh_CN.lang")),
        zh_TW: parseLangFile(path.join(textsDir, "zh_TW.lang")),
        en_US: parseLangFile(path.join(textsDir, "en_US.lang")),
    };

    const rawBlocks = loadVanillaModuleItems<{ name: string; raw_id?: number }>(metaDir, "mojang-blocks.json");
    const rawItems = loadVanillaModuleItems<{ name: string; raw_id?: number }>(metaDir, "mojang-items.json");
    const rawEntities = loadVanillaModuleItems<{ name: string }>(metaDir, "mojang-entities.json");
    const rawBiomes = loadVanillaModuleItems<{ id: number; name: string }>(metaDir, "mojang-biomes.json");
    const rawEffects = loadVanillaModuleItems<{ name: string }>(metaDir, "mojang-effects.json");
    const rawEnchants = loadVanillaModuleItems<{ name: string }>(metaDir, "mojang-enchantments.json");
    const particleIds = loadParticleIds(bedrock.resourcePackDir);

    const lookupLang = (keys: string[], locale: SupportedLocale): string | undefined => {
        const primary = langMaps[locale];
        for (const k of keys) {
            const v = primary.get(k);
            if (v) return v;
        }
        for (const k of keys) {
            const v = langMaps.en_US.get(k);
            if (v) return v;
        }
        return undefined;
    };

    const buildForLocale = (locale: SupportedLocale): DataValueDocument => {
        const locKey = locale;

        const block: DataValueEntry[] = rawBlocks
            .map((b) => {
                const ns = stripMcPrefix(b.name);
                const loc = bedrock.getLocalization("block", ns);
                const name = loc[locKey] ?? loc.en_US ?? toTitleCase(ns);
                const entry: DataValueEntry = { namespace: ns, name };
                if (typeof b.raw_id === "number") {
                    entry.ID = String(b.raw_id);
                    entry.Hex = toHexString(b.raw_id);
                }
                return entry;
            })
            .sort((a, b) => Number(a.ID ?? 999999) - Number(b.ID ?? 999999) || a.namespace.localeCompare(b.namespace));

        const item: DataValueEntry[] = rawItems
            .map((it) => {
                const ns = stripMcPrefix(it.name);
                const loc = bedrock.getLocalization("item", ns);
                const name = loc[locKey] ?? loc.en_US ?? toTitleCase(ns);
                const entry: DataValueEntry = { namespace: ns, name };
                if (typeof it.raw_id === "number") {
                    entry.ID = String(it.raw_id);
                    entry.Hex = toHexString(it.raw_id);
                }
                return entry;
            })
            .sort((a, b) => Number(a.ID ?? 999999) - Number(b.ID ?? 999999) || a.namespace.localeCompare(b.namespace));

        const entity: DataValueEntry[] = rawEntities
            .map((ent) => {
                const ns = stripMcPrefix(ent.name);
                const loc = bedrock.getLocalization("entity", ns);
                const name = loc[locKey] ?? loc.en_US ?? toTitleCase(ns);
                const numId = ENTITY_NUMERIC_IDS[ns];
                const entry: DataValueEntry = { namespace: ns, name };
                if (numId !== undefined) {
                    entry.ID = String(numId);
                    entry.Hex = toHexString(numId);
                }
                return entry;
            })
            .sort((a, b) => Number(a.ID ?? 999999) - Number(b.ID ?? 999999) || a.namespace.localeCompare(b.namespace));

        const biome: DataValueEntry[] = rawBiomes
            .map((bm) => {
                const ns = stripMcPrefix(bm.name);
                const name = pickFromTriplet(BIOME_TRANSLATIONS[ns], locale, ns);
                return {
                    ID: String(bm.id),
                    namespace: ns,
                    name,
                };
            })
            .sort((a, b) => Number(a.ID ?? 999999) - Number(b.ID ?? 999999));

        const effect: DataValueEntry[] = rawEffects
            .map((ef) => {
                const ns = stripMcPrefix(ef.name);
                const meta = EFFECT_META[ns];
                const fromLang = meta ? lookupLang(meta.langKeys, locale) : lookupLang([`effect.${ns}`, `potion.${ns}`], locale);
                const name = fromLang ?? pickFromTriplet(meta?.fallback, locale, ns);
                const entry: DataValueEntry = { namespace: ns, name };
                if (meta?.id !== undefined) entry.ID = String(meta.id);
                return entry;
            })
            .sort((a, b) => Number(a.ID ?? 999999) - Number(b.ID ?? 999999) || a.namespace.localeCompare(b.namespace));

        const enchant: DataValueEntry[] = rawEnchants
            .map((en) => {
                const ns = stripMcPrefix(en.name);
                const meta = ENCHANT_META[ns];
                const fromLang = meta
                    ? lookupLang(meta.langKeys, locale)
                    : lookupLang([`enchantment.${ns}`], locale);
                const name = fromLang ?? toTitleCase(ns);
                const entry: DataValueEntry = { namespace: ns, name };
                if (meta?.id !== undefined) entry.ID = String(meta.id);
                return entry;
            })
            .sort((a, b) => Number(a.ID ?? 999999) - Number(b.ID ?? 999999) || a.namespace.localeCompare(b.namespace));

        const particle: DataValueEntry[] = particleIds.map((ns) => ({
            namespace: ns,
            name: pickFromTriplet(PARTICLE_TRANSLATIONS[ns], locale, ns),
        }));

        return { entity, item, block, biome, effect, enchant, particle };
    };

    return {
        zh_CN: buildForLocale("zh_CN"),
        zh_TW: buildForLocale("zh_TW"),
        en_US: buildForLocale("en_US"),
    };
}
