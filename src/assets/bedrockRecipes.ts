import * as fs from "fs";
import * as path from "path";

export interface RecipeTagMeta {
    icon: string;
    zh_CN: string;
    zh_TW: string;
    en_US: string;
}

export interface CompactShapedRecipe {
    t: "shaped";
    s: string[];
    p: string[];
    k: Record<string, string>;
    out: number;
}

export interface CompactShapelessRecipe {
    t: "shapeless";
    s: string[];
    in: string[];
    out: number;
}

export interface CompactFurnaceRecipe {
    t: "furnace";
    s: string[];
    in: string;
    out: number;
}

export interface CompactSmithingRecipe {
    t: "smithing";
    s: string[];
    tpl: string;
    base: string;
    add: string;
    out: number;
}

export type CompactRecipe =
    | CompactShapedRecipe
    | CompactShapelessRecipe
    | CompactFurnaceRecipe
    | CompactSmithingRecipe;

export interface BedrockRecipesBundle {
    version: string;
    generatedAt: string;
    totalRecipes: number;
    outputCount: number;
    tags: Record<string, RecipeTagMeta>;
    byOutput: Record<string, CompactRecipe[]>;
}

const RECIPE_TAGS_META: Record<string, RecipeTagMeta> = {
    "#planks": { icon: "oak_planks", zh_CN: "任意木板", zh_TW: "任意木材", en_US: "Any Planks" },
    "#logs": { icon: "oak_log", zh_CN: "任意原木", zh_TW: "任意原木", en_US: "Any Logs" },
    "#logs_that_burn": { icon: "oak_log", zh_CN: "任意可燃原木", zh_TW: "任意可燃原木", en_US: "Any Burnable Logs" },
    "#wooden_slabs": { icon: "oak_slab", zh_CN: "任意木台阶", zh_TW: "任意木半磚", en_US: "Any Wooden Slab" },
    "#wool": { icon: "white_wool", zh_CN: "任意羊毛", zh_TW: "任意羊毛", en_US: "Any Wool" },
    "#coals": { icon: "coal", zh_CN: "煤炭或木炭", zh_TW: "煤炭或木炭", en_US: "Coal or Charcoal" },
    "#stone_tool_materials": { icon: "cobblestone", zh_CN: "任意圆石/黑石/深板岩圆石", zh_TW: "任意鵝卵石/黑石/深板岩鵝卵石", en_US: "Stone Tool Materials" },
    "#stone_crafting_materials": { icon: "cobblestone", zh_CN: "任意石质合成材料", zh_TW: "任意石質合成材料", en_US: "Stone Crafting Materials" },
    "#soul_fire_base_blocks": { icon: "soul_sand", zh_CN: "灵魂沙或灵魂土", zh_TW: "靈魂砂或靈魂土", en_US: "Soul Sand or Soul Soil" },
    "#metal_nuggets": { icon: "iron_nugget", zh_CN: "任意金属粒", zh_TW: "任意金屬粒", en_US: "Any Metal Nugget" },
    "#mushrooms_for_stew": { icon: "brown_mushroom", zh_CN: "任意蘑菇", zh_TW: "任意蘑菇", en_US: "Any Mushroom" },
    "#egg": { icon: "egg", zh_CN: "任意鸡蛋", zh_TW: "任意雞蛋", en_US: "Any Egg" },
};

const SUPPORTED_STATIONS = new Set([
    "crafting_table",
    "furnace",
    "blast_furnace",
    "smoker",
    "campfire",
    "soul_campfire",
    "stonecutter",
    "smithing_table",
    "cartography_table",
]);

const STATION_ORDER: Record<string, number> = {
    crafting_table: 0,
    furnace: 1,
    blast_furnace: 2,
    smoker: 3,
    campfire: 4,
    soul_campfire: 5,
    stonecutter: 6,
    smithing_table: 7,
    cartography_table: 8,
};

interface LegacyItemData {
    simple: Record<string, string>;
    complex: Record<string, Record<string, string>>;
}

let cachedLegacyData: LegacyItemData | null = null;
function getLegacyItemData(): LegacyItemData {
    if (!cachedLegacyData) {
        const p = new URL("./legacy-item-data.json", import.meta.url);
        cachedLegacyData = JSON.parse(fs.readFileSync(p, "utf8")) as LegacyItemData;
    }
    return cachedLegacyData;
}

const RECIPE_COMPLEX_OVERRIDES: Record<string, Record<string, string>> = {
    coal: { "0": "coal", "1": "charcoal" },
    bucket: { "0": "bucket", "1": "milk_bucket", "2": "cod_bucket", "3": "salmon_bucket", "4": "tropical_fish_bucket", "5": "pufferfish_bucket", "8": "water_bucket", "10": "lava_bucket" },
    banner_pattern: {
        "0": "creeper_banner_pattern",
        "1": "skull_banner_pattern",
        "2": "flower_banner_pattern",
        "3": "mojang_banner_pattern",
        "4": "field_masoned_banner_pattern",
        "5": "bordure_indented_banner_pattern",
        "6": "piglin_banner_pattern",
        "7": "globe_banner_pattern",
    },
    boat: {
        "0": "oak_boat",
        "1": "spruce_boat",
        "2": "birch_boat",
        "3": "jungle_boat",
        "4": "acacia_boat",
        "5": "dark_oak_boat",
        "6": "mangrove_boat",
        "7": "bamboo_raft",
    },
    chest_boat: {
        "0": "oak_chest_boat",
        "1": "spruce_chest_boat",
        "2": "birch_chest_boat",
        "3": "jungle_chest_boat",
        "4": "acacia_chest_boat",
        "5": "dark_oak_chest_boat",
        "6": "mangrove_chest_boat",
        "7": "bamboo_chest_raft",
    },
    dye: {
        "0": "ink_sac",
        "1": "red_dye",
        "2": "green_dye",
        "3": "cocoa_beans",
        "4": "lapis_lazuli",
        "5": "purple_dye",
        "6": "cyan_dye",
        "7": "light_gray_dye",
        "8": "gray_dye",
        "9": "pink_dye",
        "10": "lime_dye",
        "11": "yellow_dye",
        "12": "light_blue_dye",
        "13": "magenta_dye",
        "14": "orange_dye",
        "15": "bone_meal",
        "16": "black_dye",
        "17": "brown_dye",
        "18": "blue_dye",
        "19": "white_dye",
    },
    skull: {
        "0": "skeleton_skull",
        "1": "wither_skeleton_skull",
        "2": "zombie_head",
        "3": "player_head",
        "4": "creeper_head",
        "5": "dragon_head",
        "6": "piglin_head",
    },
};

const RECIPE_SIMPLE_ALIASES: Record<string, string> = {
    emptymap: "empty_map",
    filled_map: "filled_map",
    brick_block: "brick_block",
    stonebrick: "stone_bricks",
    end_bricks: "end_bricks",
    purpur_block: "purpur_block",
    quartz_block: "quartz_block",
    red_sandstone: "red_sandstone",
    sandstone: "sandstone",
    reeds: "sugar_cane",
    waterlily: "waterlily",
    slime: "slime",
    snow: "snow",
    tnt: "tnt",
    fireworks: "firework_rocket",
    fireworkscharge: "firework_star",
    muttonraw: "mutton",
    muttoncooked: "cooked_mutton",
    fish: "cod",
    cooked_fish: "cooked_cod",
    clownfish: "tropical_fish",
    appleenchanted: "enchanted_golden_apple",
    horsearmorleather: "leather_horse_armor",
    horsearmoriron: "iron_horse_armor",
    horsearmorgold: "golden_horse_armor",
    horsearmordiamond: "diamond_horse_armor",
    wooden_door: "wooden_door",
    sign: "oak_sign",
    bed: "bed",
    banner: "banner",
    carrotonastick: "carrot_on_a_stick",
    sealantern: "sea_lantern",
    netherstar: "nether_star",
    log: "#logs",
    log2: "#logs",
    wood: "#logs",
};

const WILDCARD_TAG_MAP: Record<string, string> = {
    planks: "#planks",
    wool: "#wool",
    log: "#logs",
    log2: "#logs",
    wooden_slab: "#wooden_slabs",
    coal: "#coals",
};

function stripMc(id: string): string {
    return id.startsWith("minecraft:") ? id.slice(10) : id;
}

function normalizeItemRef(raw: unknown): { id: string; count: number } | null {
    if (!raw) return null;
    if (typeof raw === "string") {
        let s = stripMc(raw.trim());
        let dataVal: number | undefined;
        const colonIdx = s.lastIndexOf(":");
        if (colonIdx !== -1) {
            const maybeNum = Number(s.slice(colonIdx + 1));
            if (Number.isInteger(maybeNum)) {
                dataVal = maybeNum;
                s = s.slice(0, colonIdx);
            }
        }
        return { id: resolveCanonicalId(s, dataVal), count: 1 };
    }
    if (typeof raw === "object") {
        const obj = raw as { item?: string; tag?: string; data?: number; count?: number };
        const count = typeof obj.count === "number" && obj.count > 0 ? obj.count : 1;
        if (obj.tag) {
            const tagName = "#" + stripMc(obj.tag.trim());
            return { id: tagName, count };
        }
        if (obj.item) {
            let s = stripMc(obj.item.trim());
            let dataVal = typeof obj.data === "number" ? obj.data : undefined;
            const colonIdx = s.lastIndexOf(":");
            if (colonIdx !== -1) {
                const maybeNum = Number(s.slice(colonIdx + 1));
                if (Number.isInteger(maybeNum)) {
                    if (dataVal === undefined) dataVal = maybeNum;
                    s = s.slice(0, colonIdx);
                }
            }
            return { id: resolveCanonicalId(s, dataVal), count };
        }
    }
    return null;
}

function resolveCanonicalId(rawBase: string, dataVal?: number): string {
    const base = rawBase.toLowerCase();
    if (dataVal === 32767 && WILDCARD_TAG_MAP[base]) {
        return WILDCARD_TAG_MAP[base];
    }
    const legacy = getLegacyItemData();
    if (dataVal !== undefined && dataVal !== 32767) {
        const ov = RECIPE_COMPLEX_OVERRIDES[base]?.[String(dataVal)];
        if (ov) return ov;
        const mapped = legacy.complex[base]?.[String(dataVal)];
        if (mapped) return mapped;
    }
    if (RECIPE_SIMPLE_ALIASES[base]) {
        return RECIPE_SIMPLE_ALIASES[base];
    }
    if (legacy.simple[base]) {
        return legacy.simple[base];
    }
    if (dataVal === undefined || dataVal === 0 || dataVal === 32767) {
        if (base === "planks") return "#planks";
        if (base === "wool") return "#wool";
    }
    return base;
}

function recipeFingerprint(r: CompactRecipe): string {
    if (r.t === "shaped") {
        return `shaped|${r.s.join(",")}|${r.p.join("/")}|${Object.keys(r.k).sort().map((ch) => `${ch}=${r.k[ch]}`).join(",")}|${r.out}`;
    }
    if (r.t === "shapeless") {
        return `shapeless|${r.s.join(",")}|${[...r.in].sort().join(",")}|${r.out}`;
    }
    if (r.t === "furnace") {
        return `furnace|${r.in}|${r.out}`;
    }
    return `smithing|${r.tpl}|${r.base}|${r.add}|${r.out}`;
}

export function buildBedrockRecipes(recipesDir: string, version: string): BedrockRecipesBundle {
    const byOutput: Record<string, CompactRecipe[]> = {};
    const seenByOutput = new Map<string, Set<string>>();
    const furnaceMergeMap = new Map<string, CompactFurnaceRecipe>();

    if (!fs.existsSync(recipesDir)) {
        return {
            version,
            generatedAt: new Date().toISOString(),
            totalRecipes: 0,
            outputCount: 0,
            tags: RECIPE_TAGS_META,
            byOutput: {},
        };
    }

    const pushRecipe = (outputId: string, recipe: CompactRecipe) => {
        if (!outputId || outputId.startsWith("#")) return;
        if (!byOutput[outputId]) byOutput[outputId] = [];
        let seen = seenByOutput.get(outputId);
        if (!seen) {
            seen = new Set<string>();
            seenByOutput.set(outputId, seen);
        }
        const fp = recipeFingerprint(recipe);
        if (recipe.t === "furnace") {
            const mergeKey = `${outputId}::${fp}`;
            const existing = furnaceMergeMap.get(mergeKey);
            if (existing) {
                for (const st of recipe.s) {
                    if (!existing.s.includes(st)) existing.s.push(st);
                }
                existing.s.sort((a, b) => (STATION_ORDER[a] ?? 99) - (STATION_ORDER[b] ?? 99));
                return;
            }
            furnaceMergeMap.set(mergeKey, recipe);
        }
        if (seen.has(fp)) return;
        seen.add(fp);
        byOutput[outputId].push(recipe);
    };

    const files = fs.readdirSync(recipesDir).filter((f) => f.endsWith(".json")).sort();
    for (const file of files) {
        let json: Record<string, unknown>;
        try {
            json = JSON.parse(fs.readFileSync(path.join(recipesDir, file), "utf8")) as Record<string, unknown>;
        } catch {
            continue;
        }

        const typeKey = Object.keys(json).find((k) => k.startsWith("minecraft:recipe_"));
        if (!typeKey) continue;
        const body = json[typeKey] as Record<string, unknown> | undefined;
        if (!body || typeof body !== "object") continue;

        const rawTags = Array.isArray(body.tags) ? (body.tags as string[]) : [];
        if (rawTags.includes("deprecated")) continue;
        const stations = rawTags
            .map((t) => stripMc(String(t)))
            .filter((t) => SUPPORTED_STATIONS.has(t))
            .sort((a, b) => (STATION_ORDER[a] ?? 99) - (STATION_ORDER[b] ?? 99));
        if (stations.length === 0) continue;

        if (typeKey === "minecraft:recipe_shaped") {
            const pattern = Array.isArray(body.pattern) ? (body.pattern as string[]).map(String) : [];
            const keyObj = body.key && typeof body.key === "object" ? (body.key as Record<string, unknown>) : {};
            const rawRes = Array.isArray(body.result) ? body.result[0] : body.result;
            const res = normalizeItemRef(rawRes);
            if (!res || pattern.length === 0) continue;

            const k: Record<string, string> = {};
            let valid = true;
            for (const [ch, val] of Object.entries(keyObj)) {
                const ing = normalizeItemRef(val);
                if (!ing) {
                    valid = false;
                    break;
                }
                k[ch] = ing.id;
            }
            if (!valid || Object.keys(k).length === 0) continue;
            pushRecipe(res.id, { t: "shaped", s: stations, p: pattern, k, out: res.count });
        } else if (typeKey === "minecraft:recipe_shapeless") {
            const rawIngs = Array.isArray(body.ingredients) ? body.ingredients : [];
            const rawRes = Array.isArray(body.result) ? body.result[0] : body.result;
            const res = normalizeItemRef(rawRes);
            if (!res || rawIngs.length === 0) continue;

            const expanded: string[] = [];
            let valid = true;
            for (const item of rawIngs) {
                const ing = normalizeItemRef(item);
                if (!ing) {
                    valid = false;
                    break;
                }
                for (let i = 0; i < ing.count; i++) {
                    expanded.push(ing.id);
                }
            }
            if (!valid || expanded.length === 0) continue;
            pushRecipe(res.id, { t: "shapeless", s: stations, in: expanded, out: res.count });
        } else if (typeKey === "minecraft:recipe_furnace") {
            const inp = normalizeItemRef(body.input);
            const out = normalizeItemRef(body.output);
            if (!inp || !out) continue;
            pushRecipe(out.id, { t: "furnace", s: stations, in: inp.id, out: out.count });
        } else if (typeKey === "minecraft:recipe_smithing_transform") {
            const tpl = normalizeItemRef(body.template);
            const base = normalizeItemRef(body.base);
            const add = normalizeItemRef(body.addition);
            const res = normalizeItemRef(body.result);
            if (!tpl || !base || !add || !res) continue;
            pushRecipe(res.id, {
                t: "smithing",
                s: ["smithing_table"],
                tpl: tpl.id,
                base: base.id,
                add: add.id,
                out: res.count,
            });
        }
    }

    // Sort outputs alphabetically and sort each output's recipes by station priority
    const sortedByOutput: Record<string, CompactRecipe[]> = {};
    let totalRecipes = 0;
    for (const outId of Object.keys(byOutput).sort()) {
        const list = byOutput[outId].sort((a, b) => {
            const sa = STATION_ORDER[a.s[0]] ?? 99;
            const sb = STATION_ORDER[b.s[0]] ?? 99;
            if (sa !== sb) return sa - sb;
            return a.t.localeCompare(b.t);
        });
        sortedByOutput[outId] = list;
        totalRecipes += list.length;
    }

    return {
        version,
        generatedAt: new Date().toISOString(),
        totalRecipes,
        outputCount: Object.keys(sortedByOutput).length,
        tags: RECIPE_TAGS_META,
        byOutput: sortedByOutput,
    };
}
