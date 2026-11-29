/**
 * Canonical Minecraft Bedrock Edition brewing recipe definitions for all 47 potion aux values (0..46).
 * Every ingredient ID is verified against `data-dist/images_64/<id>.png`.
 */

export interface BrewIngredient {
  id: string;
  name: string;
}

export interface PotionRecipeDef {
  /** Direct parent potion aux, or null for Water Bottle / unbrewable */
  fromAux: number | null;
  /** Direct brewing ingredient added to `fromAux` */
  ingredient?: BrewIngredient;
  /** Optional alternative parent aux and its ingredient */
  altFromAux?: number;
  altIngredient?: BrewIngredient;
  /** Short note when unbrewable or special (e.g. Water Bottle, Mundane, Bedrock-exclusive Decay) */
  note?: string;
}

const ING = {
  nether_wart: { id: "nether_wart", name: "下界疣" },
  redstone: { id: "redstone", name: "红石" },
  glowstone_dust: { id: "glowstone_dust", name: "萤石粉" },
  fermented_spider_eye: { id: "fermented_spider_eye", name: "发酵蛛眼" },
  golden_carrot: { id: "golden_carrot", name: "金胡萝卜" },
  rabbit_foot: { id: "rabbit_foot", name: "兔子脚" },
  magma_cream: { id: "magma_cream", name: "岩浆膏" },
  sugar: { id: "sugar", name: "糖" },
  pufferfish: { id: "pufferfish", name: "河豚" },
  glistering_melon_slice: { id: "glistering_melon_slice", name: "闪烁的西瓜片" },
  spider_eye: { id: "spider_eye", name: "蜘蛛眼" },
  ghast_tear: { id: "ghast_tear", name: "恶魂之泪" },
  blaze_powder: { id: "blaze_powder", name: "烈焰粉" },
  turtle_helmet: { id: "turtle_helmet", name: "海龟壳" },
  phantom_membrane: { id: "phantom_membrane", name: "幻翼膜" },
  breeze_rod: { id: "breeze_rod", name: "旋风棒" },
  web: { id: "web", name: "蜘蛛网" },
  slime: { id: "slime", name: "黏液块" },
  stone: { id: "stone", name: "石头" },
} as const;

export const POTION_RECIPES: Record<number, PotionRecipeDef> = {
  0: { fromAux: null, note: "玻璃瓶对水源装水获得" },
  1: { fromAux: 0, ingredient: ING.sugar, note: "水瓶 + 糖/兔脚/蜘蛛眼/西瓜片/恶魂之泪/岩浆膏/烈焰粉等" },
  2: { fromAux: 0, ingredient: ING.redstone, note: "水瓶 + 红石（延长平凡药水）" },
  3: { fromAux: 0, ingredient: ING.glowstone_dust },
  4: { fromAux: 0, ingredient: ING.nether_wart },

  5: { fromAux: 4, ingredient: ING.golden_carrot },
  6: { fromAux: 5, ingredient: ING.redstone },
  7: { fromAux: 5, ingredient: ING.fermented_spider_eye },
  8: { fromAux: 7, ingredient: ING.redstone, altFromAux: 6, altIngredient: ING.fermented_spider_eye },

  9: { fromAux: 4, ingredient: ING.rabbit_foot },
  10: { fromAux: 9, ingredient: ING.redstone },
  11: { fromAux: 9, ingredient: ING.glowstone_dust },

  12: { fromAux: 4, ingredient: ING.magma_cream },
  13: { fromAux: 12, ingredient: ING.redstone },

  14: { fromAux: 4, ingredient: ING.sugar },
  15: { fromAux: 14, ingredient: ING.redstone },
  16: { fromAux: 14, ingredient: ING.glowstone_dust },

  17: { fromAux: 14, ingredient: ING.fermented_spider_eye, altFromAux: 9, altIngredient: ING.fermented_spider_eye },
  18: { fromAux: 17, ingredient: ING.redstone, altFromAux: 15, altIngredient: ING.fermented_spider_eye },
  42: { fromAux: 17, ingredient: ING.glowstone_dust },

  19: { fromAux: 4, ingredient: ING.pufferfish },
  20: { fromAux: 19, ingredient: ING.redstone },

  21: { fromAux: 4, ingredient: ING.glistering_melon_slice },
  22: { fromAux: 21, ingredient: ING.glowstone_dust },

  23: { fromAux: 21, ingredient: ING.fermented_spider_eye, altFromAux: 25, altIngredient: ING.fermented_spider_eye },
  24: { fromAux: 23, ingredient: ING.glowstone_dust, altFromAux: 22, altIngredient: ING.fermented_spider_eye },

  25: { fromAux: 4, ingredient: ING.spider_eye },
  26: { fromAux: 25, ingredient: ING.redstone },
  27: { fromAux: 25, ingredient: ING.glowstone_dust },

  28: { fromAux: 4, ingredient: ING.ghast_tear },
  29: { fromAux: 28, ingredient: ING.redstone },
  30: { fromAux: 28, ingredient: ING.glowstone_dust },

  31: { fromAux: 4, ingredient: ING.blaze_powder },
  32: { fromAux: 31, ingredient: ING.redstone },
  33: { fromAux: 31, ingredient: ING.glowstone_dust },

  34: { fromAux: 0, ingredient: ING.fermented_spider_eye, note: "无需下界疣，直接由水瓶酿造" },
  35: { fromAux: 34, ingredient: ING.redstone },

  36: { fromAux: null, note: "基岩版独占，无法酿造（沼泽女巫小屋炼药锅 / 创造模式 / 指令获取）" },

  37: { fromAux: 4, ingredient: ING.turtle_helmet },
  38: { fromAux: 37, ingredient: ING.redstone },
  39: { fromAux: 37, ingredient: ING.glowstone_dust },

  40: { fromAux: 4, ingredient: ING.phantom_membrane },
  41: { fromAux: 40, ingredient: ING.redstone },

  43: { fromAux: 4, ingredient: ING.breeze_rod },
  44: { fromAux: 4, ingredient: ING.web },
  45: { fromAux: 4, ingredient: ING.slime },
  46: { fromAux: 4, ingredient: ING.stone },
};

export interface BrewStep {
  fromAux: number;
  ingredient: BrewIngredient;
  toAux: number;
}

/**
 * Unwinds the full brewing step chain from Water Bottle (aux 0) to the target potion.
 */
export function getBrewingChain(aux: number): BrewStep[] {
  const steps: BrewStep[] = [];
  const visited = new Set<number>();
  let cur = aux;
  while (cur > 0 && !visited.has(cur)) {
    visited.add(cur);
    const def = POTION_RECIPES[cur];
    if (!def || def.fromAux === null || !def.ingredient) break;
    steps.unshift({ fromAux: def.fromAux, ingredient: def.ingredient, toAux: cur });
    cur = def.fromAux;
  }
  return steps;
}
