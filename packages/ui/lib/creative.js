/*
 * lib/creative.js — 自 packages/ui/index.js 拆分而来，保持原有行为与导出不变。
 */

export const CREATIVE_CATEGORIES = [
    { id: "construction", title: "建筑", en: "Construction", icon: "tab_construction", itemIcon: "brick_block" },
    { id: "nature", title: "自然", en: "Nature", icon: "tab_nature", itemIcon: "grass_block" },
    { id: "equipment", title: "装备", en: "Equipment", icon: "tab_equipment", itemIcon: "diamond_sword" },
    { id: "items", title: "物品", en: "Items", icon: "tab_items", itemIcon: "red_bed" },
];

export const CREATIVE_EQUIPMENT_EXACT = new Set([
    "bow", "crossbow", "trident", "mace", "shield", "elytra", "turtle_helmet", "wolf_armor",
    "saddle", "totem_of_undying", "flint_and_steel", "shears", "fishing_rod", "brush", "spyglass",
    "lead", "clock", "compass", "recovery_compass", "carrot_on_a_stick", "warped_fungus_on_a_stick",
    "goat_horn", "wind_charge", "fire_charge", "snowball", "ender_pearl", "ender_eye", "bundle",
    "arrow", "spectral_arrow", "tipped_arrow", "potion", "splash_potion", "lingering_potion",
    "experience_bottle", "enchanted_book", "firework_rocket", "firework_star",
]);

export const CREATIVE_EQUIPMENT_RE = /(?:^|_)(?:sword|pickaxe|axe|shovel|hoe|spear|helmet|chestplate|leggings|boots|horse_armor|nautilus_armor|harness|bundle)$|^(?:potion|splash_potion|lingering_potion|arrow)_/;

export const CREATIVE_NATURE_EXACT = new Set([
    "grass_block", "dirt", "coarse_dirt", "rooted_dirt", "podzol", "mycelium", "grass_path",
    "dirt_with_roots", "mud", "muddy_mangrove_roots", "clay", "gravel", "sand", "red_sand",
    "snow", "snow_layer", "ice", "packed_ice", "blue_ice", "frosted_ice",
    "stone", "granite", "diorite", "andesite", "deepslate", "calcite", "tuff",
    "dripstone_block", "pointed_dripstone", "netherrack", "crimson_nylium", "warped_nylium",
    "soul_sand", "soul_soil", "basalt", "blackstone", "end_stone", "obsidian", "crying_obsidian",
    "bedrock", "magma", "glowstone", "shroomlight", "amethyst_block", "budding_amethyst",
    "amethyst_cluster", "moss_block", "moss_carpet", "sponge", "wet_sponge",
    "honey_block", "honeycomb_block", "slime", "ochre_froglight", "verdant_froglight",
    "pearlescent_froglight", "frog_spawn", "dried_kelp_block", "hay_block", "bone_block",
    "nether_wart_block", "warped_wart_block", "resin_block", "resin_clump", "cobweb",
    "bamboo_block", "stripped_bamboo_block", "mangrove_roots", "pale_hanging_moss",
    "creaking_heart", "sniffer_egg", "turtle_egg", "dragon_egg", "bee_nest", "monster_egg",
    "dandelion", "golden_dandelion", "poppy", "blue_orchid", "allium", "azure_bluet", "oxeye_daisy", "cornflower",
    "lily_of_the_valley", "wither_rose", "torchflower", "sunflower", "lilac", "rose_bush", "peony",
    "pink_petals", "wildflowers", "eyeblossom", "open_eyeblossom", "closed_eyeblossom",
    "cactus", "cactus_flower", "bamboo", "sugar_cane", "kelp", "seagrass", "sea_pickle",
    "waterlily", "lily_pad", "vine", "glow_lichen", "hanging_roots", "weeping_vines",
    "twisting_vines", "big_dripleaf", "small_dripleaf", "spore_blossom", "deadbush",
    "short_grass", "tall_grass", "fern", "large_fern", "leaf_litter", "bush", "firefly_bush",
    "short_dry_grass", "tall_dry_grass", "crimson_roots", "warped_roots", "nether_sprouts",
    "crimson_fungus", "warped_fungus", "wheat", "nether_wart", "cocoa_beans", "pumpkin",
    "carved_pumpkin", "lit_pumpkin", "melon_block", "sweet_berries", "glow_berries",
    "apple", "golden_apple", "enchanted_golden_apple", "melon_slice", "glistering_melon_slice",
    "carrot", "golden_carrot", "potato", "baked_potato", "poisonous_potato", "beetroot",
    "beetroot_soup", "mushroom_stew", "rabbit_stew", "suspicious_stew", "bread", "cookie", "cake",
    "pumpkin_pie", "beef", "cooked_beef", "porkchop", "cooked_porkchop", "chicken", "cooked_chicken",
    "mutton", "cooked_mutton", "rabbit", "cooked_rabbit", "cod", "cooked_cod", "salmon",
    "cooked_salmon", "tropical_fish", "pufferfish", "dried_kelp", "rotten_flesh", "spider_eye",
    "honey_bottle", "milk_bucket", "egg", "blue_egg", "brown_egg", "chorus_fruit",
    "popped_chorus_fruit", "chorus_flower", "chorus_plant", "ancient_debris", "gilded_blackstone",
    "farmland", "powder_snow", "red_flower", "yellow_flower", "double_plant",
]);

export const CREATIVE_NATURE_RE = /(?:^|_)(?:log|wood|stem|hyphae|leaves|sapling|propagule|ore|spawn_egg|seeds|tulip|mushroom|mushroom_block|coral|coral_block|coral_fan|amethyst_bud)$|^(?:azalea|flowering_azalea|suspicious_|infested_|pale_moss|sculk|cave_vines|pitcher_|torchflower|raw_[a-z]+_block$)/;

export const CREATIVE_ITEMS_EXACT = new Set([
    "crafting_table", "furnace", "blast_furnace", "smoker", "anvil", "chipped_anvil", "damaged_anvil",
    "enchanting_table", "brewing_stand", "beacon", "conduit", "loom", "stonecutter_block", "stonecutter",
    "grindstone", "smithing_table", "cartography_table", "fletching_table", "composter", "lectern",
    "cauldron", "bell", "campfire", "soul_campfire", "bookshelf", "chiseled_bookshelf", "jukebox",
    "noteblock", "decorated_pot", "flower_pot", "armor_stand", "painting", "frame", "glow_frame",
    "chest", "trapped_chest", "ender_chest", "barrel", "respawn_anchor", "end_rod", "lightning_rod",
    "end_crystal", "tnt", "beehive", "lodestone", "trial_spawner", "vault", "crafter", "dried_ghast",
    "redstone", "repeater", "comparator", "observer", "piston", "sticky_piston", "dispenser",
    "dropper", "hopper", "lever", "tripwire_hook", "daylight_detector", "target", "banner",
    "command_block", "chain_command_block", "repeating_command_block", "structure_block",
    "structure_void", "jigsaw", "barrier", "deny", "allow", "border_block",
]);

export const CREATIVE_ITEMS_RE = /(?:^|_)(?:shulker_box|bed|sign|hanging_sign|shelf|candle|lantern|torch|button|pressure_plate|rail|minecart|boat|chest_boat|raft|chest_raft|dye|music_disc|smithing_template|pottery_sherd|banner_pattern|skull|head|bucket|nugget|ingot|shard|dust|powder|rod|feather|leather|hide|bone|string|slime_ball|magma_cream|tear|pearl|eye|star|heart|shell|scale|scute|horn|fang|claw|membrane|ink_sac|glow_ink_sac|wax|honeycomb|resin_brick|brick|netherbrick|coal|charcoal|diamond|emerald|quartz|flint|clay_ball|paper|book|map|bowl|bottle|stick|sugar|wheat|fermented_spider_eye|blaze_rod|breeze_rod|heavy_core|trial_key|key|copper_golem_statue)$|^(?:element_|compound_|chemistry_|light_block_|hard_)/;

export const CREATIVE_CONSTRUCTION_EXACT = new Set([
    "cobblestone", "mossy_cobblestone", "glass", "glass_pane", "tinted_glass", "hardened_clay",
    "sandstone", "red_sandstone", "brick_block", "nether_brick", "red_nether_brick", "end_bricks",
    "purpur_block", "quartz_block", "prismarine", "prismarine_bricks", "dark_prismarine",
    "sea_lantern", "redstone_lamp", "iron_bars", "chain", "ladder", "scaffolding", "bamboo_mosaic",
    "packed_mud", "mud_bricks", "reinforced_deepslate", "iron_block", "gold_block", "diamond_block",
    "emerald_block", "lapis_block", "coal_block", "redstone_block", "netherite_block", "copper_block",
    "resin_bricks", "bamboo_planks", "iron_door", "wooden_door", "iron_trapdoor", "trapdoor",
    "fence_gate", "cobblestone_wall",
]);

export const CREATIVE_CONSTRUCTION_RE = /(?:^|_)(?:planks|stairs|slab|wall|fence|fence_gate|door|trapdoor|bricks|tiles|pillar|wool|carpet|terracotta|concrete|concrete_powder|glass|glass_pane|grate|bulb|bars|chain|mosaic|copper|stone_bricks|blackstone|sandstone|quartz|prismarine|purpur|deepslate|tuff|granite|diorite|andesite|basalt)$|^(?:polished_|cut_|chiseled_|smooth_|cracked_|mossy_|cobbled_|waxed_|exposed_|weathered_|oxidized_)/;

export function classifyCreativeCategory(itemId) {
    const id = String(itemId || "").trim().replace(/^minecraft:/, "").toLowerCase();
    if (!id) return "items";
    if (CREATIVE_EQUIPMENT_EXACT.has(id) || CREATIVE_EQUIPMENT_RE.test(id)) return "equipment";
    if (CREATIVE_ITEMS_EXACT.has(id)) return "items";
    if (CREATIVE_NATURE_EXACT.has(id)) return "nature";
    if (CREATIVE_ITEMS_RE.test(id)) return "items";
    if (CREATIVE_CONSTRUCTION_EXACT.has(id) || CREATIVE_CONSTRUCTION_RE.test(id)) return "construction";
    if (CREATIVE_NATURE_RE.test(id)) return "nature";
    return "items";
}

export function groupCreativeItems(itemIds) {
    const groups = { construction: [], nature: [], equipment: [], items: [], search: [] };
    const seen = new Set();
    for (const raw of itemIds || []) {
        const id = String(raw || "").trim().replace(/^minecraft:/, "");
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const cat = classifyCreativeCategory(id);
        groups[cat].push(id);
        groups.search.push(id);
    }
    return groups;
}
