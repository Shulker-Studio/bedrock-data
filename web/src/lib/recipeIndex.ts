import type { BedrockRecipesBundle, CompactRecipe } from "../../../packages/schema/index.ts";

export interface RecipeUsageEntry {
  outputId: string;
  recipe: CompactRecipe;
  recipeIndex: number;
  station: string;
  matchedVia: string;
  viaTag: boolean;
}

export interface RecipeUsageIndex {
  byIngredient: Map<string, RecipeUsageEntry[]>;
  byStation: Map<string, RecipeUsageEntry[]>;
}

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

export const ITEM_TO_STATION: Record<string, string> = {
  crafting_table: "crafting_table",
  furnace: "furnace",
  blast_furnace: "blast_furnace",
  smoker: "smoker",
  campfire: "campfire",
  soul_campfire: "soul_campfire",
  stonecutter_block: "stonecutter",
  stonecutter: "stonecutter",
  smithing_table: "smithing_table",
  cartography_table: "cartography_table",
};

const WOOD_TYPES = [
  "oak",
  "spruce",
  "birch",
  "jungle",
  "acacia",
  "dark_oak",
  "mangrove",
  "cherry",
  "bamboo",
  "crimson",
  "warped",
  "pale_oak",
] as const;

const PLANKS_ITEMS = new Set<string>(WOOD_TYPES.map((w) => `${w}_planks`));
const WOODEN_SLAB_ITEMS = new Set<string>(WOOD_TYPES.map((w) => `${w}_slab`));

const OVERWORLD_LOG_WOODS = [
  "oak",
  "spruce",
  "birch",
  "jungle",
  "acacia",
  "dark_oak",
  "mangrove",
  "cherry",
  "pale_oak",
] as const;

const BURNABLE_LOG_ITEMS = new Set<string>([
  ...OVERWORLD_LOG_WOODS.flatMap((w) => [
    `${w}_log`,
    `stripped_${w}_log`,
    `${w}_wood`,
    `stripped_${w}_wood`,
  ]),
  "bamboo_block",
  "stripped_bamboo_block",
]);

const NON_BURNABLE_LOG_ITEMS = new Set<string>([
  "crimson_stem",
  "stripped_crimson_stem",
  "crimson_hyphae",
  "stripped_crimson_hyphae",
  "warped_stem",
  "stripped_warped_stem",
  "warped_hyphae",
  "stripped_warped_hyphae",
]);

const WOOL_ITEMS = new Set<string>([
  "wool",
  "white_wool",
  "orange_wool",
  "magenta_wool",
  "light_blue_wool",
  "yellow_wool",
  "lime_wool",
  "pink_wool",
  "gray_wool",
  "light_gray_wool",
  "cyan_wool",
  "purple_wool",
  "blue_wool",
  "brown_wool",
  "green_wool",
  "red_wool",
  "black_wool",
]);

const COAL_ITEMS = new Set<string>(["coal", "charcoal"]);
const STONE_MATERIAL_ITEMS = new Set<string>(["cobblestone", "blackstone", "cobbled_deepslate"]);
const SOUL_FIRE_BASE_ITEMS = new Set<string>(["soul_sand", "soul_soil"]);
const METAL_NUGGET_ITEMS = new Set<string>(["iron_nugget", "gold_nugget", "copper_nugget"]);
const STEW_MUSHROOM_ITEMS = new Set<string>(["brown_mushroom", "red_mushroom"]);
const EGG_ITEMS = new Set<string>(["egg", "blue_egg", "brown_egg"]);

function normalizeNamespace(ns: string): string {
  return String(ns || "").trim().toLowerCase().replace(/^minecraft:/, "");
}

/**
 * 提取一条配方所需的全部去重原料 ID（含 `#tag`）。
 */
export function extractRecipeIngredients(rec: CompactRecipe): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  const push = (id: string | undefined) => {
    const clean = String(id || "").trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    result.push(clean);
  };

  if (rec.t === "shaped") {
    for (const val of Object.values(rec.k || {})) push(val);
  } else if (rec.t === "shapeless") {
    for (const val of rec.in || []) push(val);
  } else if (rec.t === "furnace") {
    push(rec.in);
  } else if (rec.t === "smithing") {
    push(rec.tpl);
    push(rec.base);
    push(rec.add);
  }
  return result;
}

/**
 * 将常见原版物品安全映射至 `recipes.json` 实际使用的通用合成标签（`#tag`）。
 */
export function getCraftingTagsForItem(ns: string): string[] {
  const clean = normalizeNamespace(ns);
  if (!clean) return [];

  const tags: string[] = [];
  if (PLANKS_ITEMS.has(clean)) tags.push("#planks");
  if (BURNABLE_LOG_ITEMS.has(clean)) {
    tags.push("#logs", "#logs_that_burn");
  } else if (NON_BURNABLE_LOG_ITEMS.has(clean)) {
    tags.push("#logs");
  }
  if (WOODEN_SLAB_ITEMS.has(clean)) tags.push("#wooden_slabs");
  if (WOOL_ITEMS.has(clean)) tags.push("#wool");
  if (COAL_ITEMS.has(clean)) tags.push("#coals");
  if (STONE_MATERIAL_ITEMS.has(clean)) {
    tags.push("#stone_tool_materials", "#stone_crafting_materials");
  }
  if (SOUL_FIRE_BASE_ITEMS.has(clean)) tags.push("#soul_fire_base_blocks");
  if (METAL_NUGGET_ITEMS.has(clean)) tags.push("#metal_nuggets");
  if (STEW_MUSHROOM_ITEMS.has(clean)) tags.push("#mushrooms_for_stew");
  if (EGG_ITEMS.has(clean)) tags.push("#egg");
  return tags;
}

function compareUsageEntry(a: RecipeUsageEntry, b: RecipeUsageEntry): number {
  const sa = STATION_ORDER[a.station] ?? 99;
  const sb = STATION_ORDER[b.station] ?? 99;
  if (sa !== sb) return sa - sb;
  const cmpOut = a.outputId.localeCompare(b.outputId);
  if (cmpOut !== 0) return cmpOut;
  return a.recipeIndex - b.recipeIndex;
}

/**
 * 基于 `BedrockRecipesBundle.byOutput` 在内存中一次性构建原料与工作站的反向索引。
 */
export function buildRecipeUsageIndex(bundle: BedrockRecipesBundle | null | undefined): RecipeUsageIndex {
  const byIngredient = new Map<string, RecipeUsageEntry[]>();
  const byStation = new Map<string, RecipeUsageEntry[]>();
  if (!bundle || !bundle.byOutput) {
    return { byIngredient, byStation };
  }

  for (const [outputId, list] of Object.entries(bundle.byOutput)) {
    if (!Array.isArray(list)) continue;
    for (let recipeIndex = 0; recipeIndex < list.length; recipeIndex++) {
      const recipe = list[recipeIndex];
      const primaryStation = recipe.s[0] || "crafting_table";

      for (const ing of extractRecipeIngredients(recipe)) {
        const entry: RecipeUsageEntry = {
          outputId,
          recipe,
          recipeIndex,
          station: primaryStation,
          matchedVia: ing,
          viaTag: ing.startsWith("#"),
        };
        let bucket = byIngredient.get(ing);
        if (!bucket) {
          bucket = [];
          byIngredient.set(ing, bucket);
        }
        bucket.push(entry);
      }

      for (const station of recipe.s) {
        let bucket = byStation.get(station);
        if (!bucket) {
          bucket = [];
          byStation.set(station, bucket);
        }
        bucket.push({
          outputId,
          recipe,
          recipeIndex,
          station,
          matchedVia: station,
          viaTag: false,
        });
      }
    }
  }

  for (const bucket of byIngredient.values()) {
    bucket.sort(compareUsageEntry);
  }
  for (const bucket of byStation.values()) {
    bucket.sort(compareUsageEntry);
  }

  return { byIngredient, byStation };
}

/**
 * 查询某物品作为原料（精确匹配 + 通用标签）可用于合成的全部配方，精确匹配优先且按配方去重。
 */
export function lookupIngredientUsages(
  index: RecipeUsageIndex | null | undefined,
  namespace: string
): RecipeUsageEntry[] {
  if (!index) return [];
  const clean = normalizeNamespace(namespace);
  if (!clean) return [];

  const merged: RecipeUsageEntry[] = [];
  const seen = new Set<string>();

  const appendFromKey = (key: string) => {
    const list = index.byIngredient.get(key);
    if (!list) return;
    for (const item of list) {
      const dedupKey = `${item.outputId}::${item.recipeIndex}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);
      merged.push(item);
    }
  };

  appendFromKey(clean);
  for (const tag of getCraftingTagsForItem(clean)) {
    appendFromKey(tag);
  }

  merged.sort(compareUsageEntry);
  return merged;
}

/**
 * 查询某工作站物品（如 `smithing_table`、`stonecutter_block`）对应的配方列表。
 */
export function lookupStationUsages(
  index: RecipeUsageIndex | null | undefined,
  namespace: string
): RecipeUsageEntry[] {
  if (!index) return [];
  const clean = normalizeNamespace(namespace);
  const station = ITEM_TO_STATION[clean];
  if (!station) return [];
  return index.byStation.get(station) || [];
}
