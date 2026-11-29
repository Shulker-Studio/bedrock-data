import * as fs from "fs";
import * as path from "path";
import { BedrockPack, readJsonWithComments, stripMcPrefix } from "./bedrockPack.ts";

export type SupportedLocale = "zh_CN" | "zh_TW" | "en_US";

export interface DataValueEntry {
    ID?: string;
    Hex?: string;
    namespace: string;
    name: string;
    maxLevel?: number;
}

export interface DataValueDocument {
    entity: DataValueEntry[];
    item: DataValueEntry[];
    block: DataValueEntry[];
    biome: DataValueEntry[];
    effect: DataValueEntry[];
    enchant: DataValueEntry[];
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

/** Official Bedrock enchantment numeric IDs, max levels & `.lang` key mapping (42/42 directly from Bedrock `.lang`!) */
const ENCHANT_META: Record<string, { id?: number; maxLevel: number; langKeys: string[] }> = {
    protection: { id: 0, maxLevel: 4, langKeys: ["enchantment.protect.all"] },
    fire_protection: { id: 1, maxLevel: 4, langKeys: ["enchantment.protect.fire"] },
    feather_falling: { id: 2, maxLevel: 4, langKeys: ["enchantment.protect.fall"] },
    blast_protection: { id: 3, maxLevel: 4, langKeys: ["enchantment.protect.explosion"] },
    projectile_protection: { id: 4, maxLevel: 4, langKeys: ["enchantment.protect.projectile"] },
    thorns: { id: 5, maxLevel: 3, langKeys: ["enchantment.thorns"] },
    respiration: { id: 6, maxLevel: 3, langKeys: ["enchantment.oxygen"] },
    depth_strider: { id: 7, maxLevel: 3, langKeys: ["enchantment.waterWalker"] },
    aqua_affinity: { id: 8, maxLevel: 1, langKeys: ["enchantment.waterWorker"] },
    sharpness: { id: 9, maxLevel: 5, langKeys: ["enchantment.damage.all"] },
    smite: { id: 10, maxLevel: 5, langKeys: ["enchantment.damage.undead"] },
    bane_of_arthropods: { id: 11, maxLevel: 5, langKeys: ["enchantment.damage.arthropods"] },
    knockback: { id: 12, maxLevel: 2, langKeys: ["enchantment.knockback"] },
    fire_aspect: { id: 13, maxLevel: 2, langKeys: ["enchantment.fire"] },
    looting: { id: 14, maxLevel: 3, langKeys: ["enchantment.lootBonus"] },
    efficiency: { id: 15, maxLevel: 5, langKeys: ["enchantment.digging"] },
    silk_touch: { id: 16, maxLevel: 1, langKeys: ["enchantment.untouching"] },
    unbreaking: { id: 17, maxLevel: 3, langKeys: ["enchantment.durability"] },
    fortune: { id: 18, maxLevel: 3, langKeys: ["enchantment.lootBonusDigger"] },
    power: { id: 19, maxLevel: 5, langKeys: ["enchantment.arrowDamage"] },
    punch: { id: 20, maxLevel: 2, langKeys: ["enchantment.arrowKnockback"] },
    flame: { id: 21, maxLevel: 1, langKeys: ["enchantment.arrowFire"] },
    bow_infinity: { id: 22, maxLevel: 1, langKeys: ["enchantment.arrowInfinite"] },
    luck_of_the_sea: { id: 23, maxLevel: 3, langKeys: ["enchantment.lootBonusFishing"] },
    lure: { id: 24, maxLevel: 3, langKeys: ["enchantment.fishingSpeed"] },
    frost_walker: { id: 25, maxLevel: 2, langKeys: ["enchantment.frostwalker"] },
    mending: { id: 26, maxLevel: 1, langKeys: ["enchantment.mending"] },
    binding: { id: 27, maxLevel: 1, langKeys: ["enchantment.curse.binding"] },
    vanishing: { id: 28, maxLevel: 1, langKeys: ["enchantment.curse.vanishing"] },
    impaling: { id: 29, maxLevel: 5, langKeys: ["enchantment.tridentImpaling"] },
    riptide: { id: 30, maxLevel: 3, langKeys: ["enchantment.tridentRiptide"] },
    loyalty: { id: 31, maxLevel: 3, langKeys: ["enchantment.tridentLoyalty"] },
    channeling: { id: 32, maxLevel: 1, langKeys: ["enchantment.tridentChanneling"] },
    multishot: { id: 33, maxLevel: 1, langKeys: ["enchantment.crossbowMultishot"] },
    piercing: { id: 34, maxLevel: 4, langKeys: ["enchantment.crossbowPiercing"] },
    quick_charge: { id: 35, maxLevel: 3, langKeys: ["enchantment.crossbowQuickCharge"] },
    soul_speed: { id: 36, maxLevel: 3, langKeys: ["enchantment.soul_speed"] },
    swift_sneak: { id: 37, maxLevel: 3, langKeys: ["enchantment.swift_sneak"] },
    wind_burst: { id: 38, maxLevel: 3, langKeys: ["enchantment.heavy_weapon.windburst"] },
    density: { id: 39, maxLevel: 5, langKeys: ["enchantment.heavy_weapon.density"] },
    breach: { id: 40, maxLevel: 4, langKeys: ["enchantment.heavy_weapon.breach"] },
    lunge: { id: 41, maxLevel: 3, langKeys: ["enchantment.lunge"] },
};

/**
 * Official fallbacks for entries that Mojang's vanilla `bedrock-samples` `.lang` omits
 * (Education Edition chemistry pack, Light Block levels 0-15, Petrified Oak Slab, Splash Potion, and preview entries).
 */
const COLOR_ZH_CN: Record<string, string> = {
    white: "白色", orange: "橙色", magenta: "品红色", light_blue: "淡蓝色",
    yellow: "黄色", lime: "黄绿色", pink: "粉红色", gray: "灰色",
    light_gray: "淡灰色", cyan: "青色", purple: "紫色", blue: "蓝色",
    brown: "棕色", green: "绿色", red: "红色", black: "黑色",
};
const COLOR_ZH_TW: Record<string, string> = {
    white: "白色", orange: "橙色", magenta: "洋紅色", light_blue: "淺藍色",
    yellow: "黃色", lime: "淺綠色", pink: "粉紅色", gray: "灰色",
    light_gray: "淺灰色", cyan: "青色", purple: "紫色", blue: "藍色",
    brown: "棕色", green: "綠色", red: "紅色", black: "黑色",
};

// Periodic table 1..118 (index 0 = Unknown Element `???`)
const ELEMENTS_ZH_CN = [
    "未知元素", "氢", "氦", "锂", "铍", "硼", "碳", "氮", "氧", "氟", "氖",
    "钠", "镁", "铝", "硅", "磷", "硫", "氯", "氩", "钾", "钙",
    "钪", "钛", "钒", "铬", "锰", "铁", "钴", "镍", "铜", "锌",
    "镓", "锗", "砷", "硒", "溴", "氪", "铷", "锶", "钇", "锆",
    "铌", "钼", "锝", "钌", "铑", "钯", "银", "镉", "铟", "锡",
    "锑", "碲", "碘", "氙", "铯", "钡", "镧", "铈", "镨", "钕",
    "钷", "钐", "铕", "钆", "铽", "镝", "钬", "铒", "铥", "镱",
    "镥", "铪", "钽", "钨", "铼", "锇", "铱", "铂", "金", "汞",
    "铊", "铅", "铋", "钋", "砹", "氡", "钫", "镭", "锕", "钍",
    "镤", "铀", "镎", "钚", "镅", "锔", "锫", "锎", "锿", "镄",
    "钔", "锘", "铹", "𬬻", "𬭊", "𬭳", "𬭛", "𬭶", "鿏", "𫟼",
    "𬬭", "鿔", "鿭", "𫓧", "镆", "𫟷", "鿬", "鿫",
];
const ELEMENTS_ZH_TW = [
    "未知元素", "氫", "氦", "鋰", "鈹", "硼", "碳", "氮", "氧", "氟", "氖",
    "鈉", "鎂", "鋁", "矽", "磷", "硫", "氯", "氬", "鉀", "鈣",
    "鈧", "鈦", "釩", "鉻", "錳", "鐵", "鈷", "鎳", "銅", "鋅",
    "鎵", "鍺", "砷", "硒", "溴", "氪", "銣", "鍶", "釔", "鋯",
    "鈮", "鉬", "鎝", "釕", "銠", "鈀", "銀", "鎘", "銦", "錫",
    "銻", "碲", "碘", "氙", "銫", "鋇", "鑭", "鈰", "鐠", "釹",
    "鉕", "釤", "銪", "釓", "鋱", "鏑", "鈥", "鉺", "銩", "鐿",
    "鎦", "鉿", "鉭", "鎢", "錸", "鋨", "銥", "鉑", "金", "汞",
    "鉈", "鉛", "鉍", "釙", "砈", "氡", "鍅", "鐳", "錒", "釷",
    "鏷", "鈾", "錼", "鈽", "鋂", "鋦", "鉳", "鉲", "鑀", "鐨",
    "鍆", "鍩", "鐒", "鑪", "𨧀", "𨭎", "𨨏", "𨭆", "䥑", "鐽",
    "錀", "鎶", "鉨", "鈇", "鏌", "鉝", "鿬", "鿫",
];
const ELEMENTS_EN = [
    "Unknown Element (???)", "Hydrogen (H)", "Helium (He)", "Lithium (Li)", "Beryllium (Be)", "Boron (B)",
    "Carbon (C)", "Nitrogen (N)", "Oxygen (O)", "Fluorine (F)", "Neon (Ne)",
    "Sodium (Na)", "Magnesium (Mg)", "Aluminum (Al)", "Silicon (Si)", "Phosphorus (P)",
    "Sulfur (S)", "Chlorine (Cl)", "Argon (Ar)", "Potassium (K)", "Calcium (Ca)",
    "Scandium (Sc)", "Titanium (Ti)", "Vanadium (V)", "Chromium (Cr)", "Manganese (Mn)",
    "Iron (Fe)", "Cobalt (Co)", "Nickel (Ni)", "Copper (Cu)", "Zinc (Zn)",
    "Gallium (Ga)", "Germanium (Ge)", "Arsenic (As)", "Selenium (Se)", "Bromine (Br)",
    "Krypton (Kr)", "Rubidium (Rb)", "Strontium (Sr)", "Yttrium (Y)", "Zirconium (Zr)",
    "Niobium (Nb)", "Molybdenum (Mo)", "Technetium (Tc)", "Ruthenium (Ru)", "Rhodium (Rh)",
    "Palladium (Pd)", "Silver (Ag)", "Cadmium (Cd)", "Indium (In)", "Tin (Sn)",
    "Antimony (Sb)", "Tellurium (Te)", "Iodine (I)", "Xenon (Xe)", "Cesium (Cs)",
    "Barium (Ba)", "Lanthanum (La)", "Cerium (Ce)", "Praseodymium (Pr)", "Neodymium (Nd)",
    "Promethium (Pm)", "Samarium (Sm)", "Europium (Eu)", "Gadolinium (Gd)", "Terbium (Tb)",
    "Dysprosium (Dy)", "Holmium (Ho)", "Erbium (Er)", "Thulium (Tm)", "Ytterbium (Yb)",
    "Lutetium (Lu)", "Hafnium (Hf)", "Tantalum (Ta)", "Tungsten (W)", "Rhenium (Re)",
    "Osmium (Os)", "Iridium (Ir)", "Platinum (Pt)", "Gold (Au)", "Mercury (Hg)",
    "Thallium (Tl)", "Lead (Pb)", "Bismuth (Bi)", "Polonium (Po)", "Astatine (At)",
    "Radon (Rn)", "Francium (Fr)", "Radium (Ra)", "Actinium (Ac)", "Thorium (Th)",
    "Protactinium (Pa)", "Uranium (U)", "Neptunium (Np)", "Plutonium (Pu)", "Americium (Am)",
    "Curium (Cm)", "Berkelium (Bk)", "Californium (Cf)", "Einsteinium (Es)", "Fermium (Fm)",
    "Mendelevium (Md)", "Nobelium (No)", "Lawrencium (Lr)", "Rutherfordium (Rf)", "Dubnium (Db)",
    "Seaborgium (Sg)", "Bohrium (Bh)", "Hassium (Hs)", "Meitnerium (Mt)", "Darmstadtium (Ds)",
    "Roentgenium (Rg)", "Copernicium (Cn)", "Nihonium (Nh)", "Flerovium (Fl)", "Moscovium (Mc)",
    "Livermorium (Lv)", "Tennessine (Ts)", "Oganesson (Og)",
];

const EXTRA_TRANSLATIONS: Record<string, LocaleTriplet> = {
    splash_potion: { zh_CN: "喷溅药水", zh_TW: "飛濺藥水", en_US: "Splash Potion" },
    petrified_oak_slab: { zh_CN: "石化橡木台阶", zh_TW: "石化橡木半磚", en_US: "Petrified Oak Slab" },
    petrified_oak_double_slab: { zh_CN: "石化橡木双层台阶", zh_TW: "石化橡木雙層半磚", en_US: "Petrified Oak Double Slab" },
    compound_creator: { zh_CN: "化合物创建器", zh_TW: "化合物建立器", en_US: "Compound Creator" },
    material_reducer: { zh_CN: "材料分解器", zh_TW: "材料分解器", en_US: "Material Reducer" },
    element_constructor: { zh_CN: "元素构造器", zh_TW: "元素建構器", en_US: "Element Constructor" },
    lab_table: { zh_CN: "实验台", zh_TW: "實驗桌", en_US: "Lab Table" },
    chemical_heat: { zh_CN: "热块", zh_TW: "熱能塊", en_US: "Heat Block" },
    underwater_torch: { zh_CN: "水下火把", zh_TW: "水下火把", en_US: "Underwater Torch" },
    underwater_tnt: { zh_CN: "水下 TNT", zh_TW: "水下 TNT", en_US: "Underwater TNT" },
    colored_torch_red: { zh_CN: "红色火把", zh_TW: "紅色火把", en_US: "Red Torch" },
    colored_torch_blue: { zh_CN: "蓝色火把", zh_TW: "藍色火把", en_US: "Blue Torch" },
    colored_torch_green: { zh_CN: "绿色火把", zh_TW: "綠色火把", en_US: "Green Torch" },
    colored_torch_purple: { zh_CN: "紫色火把", zh_TW: "紫色火把", en_US: "Purple Torch" },
    hard_glass: { zh_CN: "强化玻璃", zh_TW: "強化玻璃", en_US: "Hardened Glass" },
    hard_glass_pane: { zh_CN: "强化玻璃板", zh_TW: "強化玻璃片", en_US: "Hardened Glass Pane" },
    // Upcoming Bedrock Preview entries not yet present in release `.lang`
    frostbite: { zh_CN: "霜咬怪", zh_TW: "霜咬怪", en_US: "Frostbite" },
    frostbite_spawn_egg: { zh_CN: "霜咬怪生成蛋", zh_TW: "霜咬怪生怪蛋", en_US: "Frostbite Spawn Egg" },
    ice_ball: { zh_CN: "冰球", zh_TW: "冰球", en_US: "Ice Ball" },
    icicle: { zh_CN: "冰柱", zh_TW: "冰柱", en_US: "Icicle" },
    ice_crystal: { zh_CN: "冰晶", zh_TW: "冰晶", en_US: "Ice Crystal" },
    disc_press: { zh_CN: "唱片压制机", zh_TW: "唱片壓製機", en_US: "Disc Press" },
};

function resolveExtraFallback(ns: string, locale: SupportedLocale): string | undefined {
    const direct = EXTRA_TRANSLATIONS[ns];
    if (direct) return pickFromTriplet(direct, locale, ns);

    const lightMatch = ns.match(/^light_block_(\d+)$/);
    if (lightMatch) {
        const lvl = lightMatch[1];
        if (locale === "zh_CN") return `光源方块 ${lvl}`;
        if (locale === "zh_TW") return `光源方塊 ${lvl}`;
        return `Light Block ${lvl}`;
    }

    const elemMatch = ns.match(/^element_(\d+)$/);
    if (elemMatch) {
        const n = Number(elemMatch[1]);
        if (n >= 0 && n < ELEMENTS_EN.length) {
            if (locale === "zh_CN") return n === 0 ? "未知元素 (???)" : `元素 ${n}：${ELEMENTS_ZH_CN[n]}`;
            if (locale === "zh_TW") return n === 0 ? "未知元素 (???)" : `元素 ${n}：${ELEMENTS_ZH_TW[n]}`;
            return ELEMENTS_EN[n];
        }
    }

    const hardGlassMatch = ns.match(/^hard_([a-z_]+)_stained_glass(_pane)?$/);
    if (hardGlassMatch) {
        const [, color, pane] = hardGlassMatch;
        if (COLOR_ZH_CN[color]) {
            if (locale === "zh_CN") return `强化${COLOR_ZH_CN[color]}染色玻璃${pane ? "板" : ""}`;
            if (locale === "zh_TW") return `強化${COLOR_ZH_TW[color]}染色玻璃${pane ? "片" : ""}`;
            return `Hardened ${toTitleCase(color)} Stained Glass${pane ? " Pane" : ""}`;
        }
    }

    return undefined;
}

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

/**
 * Generates formal `{zh_CN,zh_TW,en_US}.json` documents directly from
 * official Mojang `bedrock-samples` metadata (`vanilladata_modules/*.json`, `texts/*.lang`).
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
                const name = loc[locKey] ?? resolveExtraFallback(ns, locKey) ?? loc.en_US ?? toTitleCase(ns);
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
                const name = loc[locKey] ?? resolveExtraFallback(ns, locKey) ?? loc.en_US ?? toTitleCase(ns);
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
                const name = loc[locKey] ?? resolveExtraFallback(ns, locKey) ?? loc.en_US ?? toTitleCase(ns);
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
                if (meta?.maxLevel !== undefined) entry.maxLevel = meta.maxLevel;
                return entry;
            })
            .sort((a, b) => Number(a.ID ?? 999999) - Number(b.ID ?? 999999) || a.namespace.localeCompare(b.namespace));

        return { entity, item, block, biome, effect, enchant };
    };

    return {
        zh_CN: buildForLocale("zh_CN"),
        zh_TW: buildForLocale("zh_TW"),
        en_US: buildForLocale("en_US"),
    };
}
