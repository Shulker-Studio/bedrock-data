import type { PotionMetaEntry } from "../../../packages/schema/index.ts";

export type EffectPolarity = "beneficial" | "harmful" | "neutral";

export interface EffectMetaInfo {
  polarity: EffectPolarity;
  color: string;
  summary: string;
  sources: string[];
  potionEffectKeys?: string[];
  fallbackItemIcon?: string;
}

export const EFFECT_POLARITY_META: Record<EffectPolarity, { label: string; bg: string; fg: string; border: string }> = {
  beneficial: { label: "正面增益", bg: "#2e6f22", fg: "#ffffff", border: "#184212" },
  harmful: { label: "负面减益", bg: "#9e2d24", fg: "#ffffff", border: "#55130f" },
  neutral: { label: "中性状态", bg: "#5d6470", fg: "#ffffff", border: "#2f343b" },
};

export const EFFECT_META: Record<string, EffectMetaInfo> = {
  speed: {
    polarity: "beneficial",
    color: "#33EBFF",
    summary: "每级提升约 20% 移动速度并略微放大视野",
    sources: ["迅捷药水", "信标 (一级)", "命令 /effect"],
    potionEffectKeys: ["swiftness"],
  },
  slowness: {
    polarity: "harmful",
    color: "#8BAFE0",
    summary: "每级降低约 15% 移动速度；IV 级（神龟药水）接近定身",
    sources: ["迟缓药水 / 神龟药水", "流浪者箭矢", "命令 /effect"],
    potionEffectKeys: ["slowness", "turtle_master"],
  },
  haste: {
    polarity: "beneficial",
    color: "#D9C043",
    summary: "每级提升 20% 挖掘速度与 10% 攻击挥动速度",
    sources: ["信标 (二级)", "命令 /effect"],
  },
  mining_fatigue: {
    polarity: "harmful",
    color: "#4A4217",
    summary: "大幅降低方块破坏速度与挥动速度（III 级几乎无法徒手挖矿）",
    sources: ["远古守卫者", "命令 /effect"],
  },
  strength: {
    polarity: "beneficial",
    color: "#FFC700",
    summary: "基岩版按乘法与额外基数显著增强近战攻击伤害",
    sources: ["力量药水", "信标 (三级)", "命令 /effect"],
    potionEffectKeys: ["strength"],
  },
  instant_health: {
    polarity: "beneficial",
    color: "#F82423",
    summary: "立即恢复生命值（对亡灵生物改为造成等量伤害）",
    sources: ["治疗药水", "命令 /effect"],
    potionEffectKeys: ["healing"],
    fallbackItemIcon: "potion_healing",
  },
  instant_damage: {
    polarity: "harmful",
    color: "#A9656A",
    summary: "立即造成穿透护甲的魔法伤害（对亡灵生物改为治疗）",
    sources: ["伤害药水", "命令 /effect"],
    potionEffectKeys: ["harming"],
    fallbackItemIcon: "potion_harming",
  },
  jump_boost: {
    polarity: "beneficial",
    color: "#FDFF84",
    summary: "每级增加约 0.5 格跳跃高度并每级减免 1 点摔落伤害",
    sources: ["跳跃药水", "信标 (二级)", "命令 /effect"],
    potionEffectKeys: ["leaping"],
  },
  nausea: {
    polarity: "harmful",
    color: "#551D4A",
    summary: "使屏幕视野产生持续波浪扭曲效果，影响瞄准",
    sources: ["食用河豚", "穿行下界传送门", "命令 /effect"],
  },
  regeneration: {
    polarity: "beneficial",
    color: "#CD5CAB",
    summary: "随时间周期性自动恢复生命值",
    sources: ["再生药水", "金苹果 / 附魔金苹果", "美西螈助战", "信标 (四级)"],
    potionEffectKeys: ["regeneration"],
  },
  resistance: {
    polarity: "beneficial",
    color: "#9146F0",
    summary: "每级减免 20% 来自大多数伤害源的伤害（含摔落、爆炸）",
    sources: ["神龟药水", "附魔金苹果", "信标 (三级)"],
    potionEffectKeys: ["turtle_master"],
  },
  fire_resistance: {
    polarity: "beneficial",
    color: "#FF9900",
    summary: "完全免疫火焰、熔岩、烈焰人火球与炽足兽岩浆块伤害",
    sources: ["抗火药水", "附魔金苹果", "不死图腾"],
    potionEffectKeys: ["fire_resistance"],
  },
  water_breathing: {
    polarity: "beneficial",
    color: "#98DAC0",
    summary: "停止水下氧气消耗，同时在水下获得清晰视野",
    sources: ["水肺药水", "海龟壳", "食用河豚"],
    potionEffectKeys: ["water_breathing"],
  },
  invisibility: {
    polarity: "beneficial",
    color: "#F6F6F6",
    summary: "隐藏实体本体模型并大幅缩短生物侦测距离（穿戴盔甲或手持物品仍可见）",
    sources: ["隐身药水", "流浪商人夜间自饮"],
    potionEffectKeys: ["invisibility"],
  },
  blindness: {
    polarity: "harmful",
    color: "#1F1F23",
    summary: "视线被黑雾收缩至数格以内，且无法疾跑或触发暴击",
    sources: ["幻术师", "迷之炖菜 (滨菊)", "命令 /effect"],
  },
  night_vision: {
    polarity: "beneficial",
    color: "#C2FF66",
    summary: "在黑暗洞穴与水下将视觉亮度提升至最高（不改变实体生成规则）",
    sources: ["夜视药水", "迷之炖菜 (金蒲公英等)", "命令 /effect"],
    potionEffectKeys: ["night_vision"],
  },
  hunger: {
    polarity: "harmful",
    color: "#587653",
    summary: "加速消耗饱食度与饥饿值（饥饿条变绿）",
    sources: ["尸壳攻击", "食用腐肉 / 生鸡肉 / 河豚"],
  },
  weakness: {
    polarity: "harmful",
    color: "#484D48",
    summary: "降低近战攻击伤害（也是治愈僵尸村民的必需前置状态）",
    sources: ["虚弱药水", "迷之炖菜 (郁金香)", "女巫投掷"],
    potionEffectKeys: ["weakness"],
  },
  poison: {
    polarity: "harmful",
    color: "#87A363",
    summary: "周期性造成非致命伤害（生命值最低降至 1 点即 0.5 颗心）",
    sources: ["剧毒药水", "洞穴蜘蛛", "蜜蜂蛰刺", "河豚 / 毒马铃薯"],
    potionEffectKeys: ["poison"],
  },
  wither: {
    polarity: "harmful",
    color: "#736156",
    summary: "周期性造成可致命的凋零伤害，血条变黑使当前血量难以看清",
    sources: ["衰变药水 (基岩版独有)", "凋灵 / 凋灵骷髅", "凋灵玫瑰"],
    potionEffectKeys: ["wither"],
  },
  health_boost: {
    polarity: "beneficial",
    color: "#F87D23",
    summary: "每级永久（在状态持续期间）增加 4 点（2 颗心）生命值上限",
    sources: ["命令 /effect"],
  },
  absorption: {
    polarity: "beneficial",
    color: "#2552A5",
    summary: "每级额外提供 4 点（2 颗心）不可再生黄色吸收护盾值",
    sources: ["金苹果 / 附魔金苹果", "不死图腾", "命令 /effect"],
  },
  saturation: {
    polarity: "beneficial",
    color: "#F82423",
    summary: "每刻持续恢复饥饿值与饱和度",
    sources: ["迷之炖菜 (蒲公英 / 蓝兰花)", "命令 /effect"],
    fallbackItemIcon: "golden_carrot",
  },
  levitation: {
    polarity: "harmful",
    color: "#CEFFFF",
    summary: "使受影响实体失重并持续向上漂浮（状态消失后可能高空坠落）",
    sources: ["潜影贝弹丸", "命令 /effect"],
  },
  fatal_poison: {
    polarity: "harmful",
    color: "#4E9331",
    summary: "基岩版专属致命剧毒效果，可持续扣血直至目标死亡",
    sources: ["给鹦鹉喂食曲奇", "命令 /effect"],
  },
  conduit_power: {
    polarity: "beneficial",
    color: "#1DC2D1",
    summary: "水中同时获得夜视、水下呼吸与水下急迫效果",
    sources: ["水下激活的潮涌核心"],
  },
  slow_falling: {
    polarity: "beneficial",
    color: "#F3CFB9",
    summary: "大幅减缓下落速度并完全免疫摔落伤害（踩踏耕地也不会破坏）",
    sources: ["缓降药水", "命令 /effect"],
    potionEffectKeys: ["slow_falling"],
  },
  bad_omen: {
    polarity: "neutral",
    color: "#0B6138",
    summary: "触发灾厄前兆（进入村庄转为袭击之兆，接近试炼刷怪笼转为试炼之兆）",
    sources: ["饮用不祥之瓶", "击败袭击队长"],
  },
  village_hero: {
    polarity: "beneficial",
    color: "#44FF44",
    summary: "守卫村庄胜利奖励：与村民交易大幅打折并可能获赠物品",
    sources: ["成功击退村庄袭击"],
  },
  darkness: {
    polarity: "harmful",
    color: "#292721",
    summary: "定期脉动压暗周围亮度，限制远距离视野",
    sources: ["幽匿尖啸体", "监守者"],
  },
  trial_omen: {
    polarity: "neutral",
    color: "#16A6A6",
    summary: "不祥事件前置：使附近试炼刷怪笼升级为更危险、奖励更好的不祥试炼",
    sources: ["携带凶兆靠近试炼刷怪笼"],
  },
  wind_charged: {
    polarity: "harmful",
    color: "#BDC9FF",
    summary: "受影响生物死亡时释放一团风爆冲击波击退附近实体",
    sources: ["蓄风药水", "风爆挑战不祥试炼"],
    potionEffectKeys: ["wind_charged"],
  },
  weaving: {
    polarity: "harmful",
    color: "#78695A",
    summary: "受影响生物死亡时在周围生成 2–3 个蜘蛛网（非玩家生物亦可快速穿网）",
    sources: ["盘丝药水", "命令 /effect"],
    potionEffectKeys: ["weaving"],
  },
  oozing: {
    polarity: "harmful",
    color: "#99FFA3",
    summary: "受影响生物死亡时生成 2 只中型史莱姆",
    sources: ["渗浆药水", "命令 /effect"],
    potionEffectKeys: ["oozing"],
  },
  infested: {
    polarity: "harmful",
    color: "#8C9B8C",
    summary: "受影响生物受伤害时有 10% 概率在原地刷出 1–2 只蠹虫",
    sources: ["寄生药水", "命令 /effect"],
    potionEffectKeys: ["infested"],
  },
  raid_omen: {
    polarity: "neutral",
    color: "#DE4058",
    summary: "携带凶兆进入村庄后开始 30 秒倒计时，结束时在村庄发动袭击",
    sources: ["携带凶兆进入村庄范围"],
  },
  breath_of_the_nautilus: {
    polarity: "beneficial",
    color: "#289C8E",
    summary: "骑乘鹦鹉螺（Nautilus）时锁定并保持当前水下氧气值不减少",
    sources: ["骑乘驯服的鹦鹉螺"],
  },
  freezing: {
    polarity: "harmful",
    color: "#9DE2FF",
    summary: "进入细雪后逐渐累积冻结，达到上限后每 2 秒受到冰冻伤害并降低移速",
    sources: ["陷落细雪方块中（穿任意皮革装备可免疫）"],
  },
};

export function getEffectMeta(namespace: string): EffectMetaInfo {
  return (
    EFFECT_META[namespace] || {
      polarity: "neutral",
      color: "#999999",
      summary: "基岩版官方状态效果",
      sources: ["命令 /effect"],
    }
  );
}

export function findPotionsForEffect(
  effectNs: string,
  potions: readonly PotionMetaEntry[]
): PotionMetaEntry[] {
  const keys = EFFECT_META[effectNs]?.potionEffectKeys;
  if (!keys || keys.length === 0 || potions.length === 0) return [];
  const keySet = new Set(keys);
  return potions.filter((p) => keySet.has(p.effect));
}

export type EnchantEquipGroupId =
  | "helmet"
  | "chestplate"
  | "leggings"
  | "boots"
  | "sword"
  | "axe"
  | "pickaxe"
  | "shovel"
  | "hoe"
  | "bow"
  | "crossbow"
  | "trident"
  | "mace"
  | "spear"
  | "fishing_rod"
  | "shears"
  | "shield"
  | "elytra"
  | "flint_and_steel"
  | "brush"
  | "carrot_on_a_stick"
  | "warped_fungus_on_a_stick"
  | "carved_pumpkin";

export type EnchantCategoryBucket = "armor" | "melee" | "ranged" | "tool" | "universal";

export interface EnchantEquipGroupDef {
  id: EnchantEquipGroupId;
  label: string;
  iconItem: string;
  bucket: Exclude<EnchantCategoryBucket, "universal">;
}

export const ENCHANT_EQUIP_GROUPS: Record<EnchantEquipGroupId, EnchantEquipGroupDef> = {
  helmet: { id: "helmet", label: "头盔 / 海龟壳", iconItem: "diamond_helmet", bucket: "armor" },
  chestplate: { id: "chestplate", label: "胸甲", iconItem: "diamond_chestplate", bucket: "armor" },
  leggings: { id: "leggings", label: "护腿", iconItem: "diamond_leggings", bucket: "armor" },
  boots: { id: "boots", label: "靴子", iconItem: "diamond_boots", bucket: "armor" },
  sword: { id: "sword", label: "剑", iconItem: "diamond_sword", bucket: "melee" },
  axe: { id: "axe", label: "斧", iconItem: "diamond_axe", bucket: "melee" },
  pickaxe: { id: "pickaxe", label: "镐", iconItem: "diamond_pickaxe", bucket: "tool" },
  shovel: { id: "shovel", label: "锹", iconItem: "diamond_shovel", bucket: "tool" },
  hoe: { id: "hoe", label: "锄", iconItem: "diamond_hoe", bucket: "tool" },
  bow: { id: "bow", label: "弓", iconItem: "bow", bucket: "ranged" },
  crossbow: { id: "crossbow", label: "弩", iconItem: "crossbow", bucket: "ranged" },
  trident: { id: "trident", label: "三叉戟", iconItem: "trident", bucket: "ranged" },
  mace: { id: "mace", label: "重锤", iconItem: "mace", bucket: "melee" },
  spear: { id: "spear", label: "长矛", iconItem: "diamond_spear", bucket: "melee" },
  fishing_rod: { id: "fishing_rod", label: "钓鱼竿", iconItem: "fishing_rod", bucket: "tool" },
  shears: { id: "shears", label: "剪刀", iconItem: "shears", bucket: "tool" },
  shield: { id: "shield", label: "盾牌", iconItem: "shield", bucket: "armor" },
  elytra: { id: "elytra", label: "鞘翅", iconItem: "elytra", bucket: "armor" },
  flint_and_steel: { id: "flint_and_steel", label: "打火石", iconItem: "flint_and_steel", bucket: "tool" },
  brush: { id: "brush", label: "刷子", iconItem: "brush", bucket: "tool" },
  carrot_on_a_stick: { id: "carrot_on_a_stick", label: "胡萝卜钓竿", iconItem: "carrot_on_a_stick", bucket: "tool" },
  warped_fungus_on_a_stick: { id: "warped_fungus_on_a_stick", label: "诡异菌钓竿", iconItem: "warped_fungus_on_a_stick", bucket: "tool" },
  carved_pumpkin: { id: "carved_pumpkin", label: "雕刻南瓜", iconItem: "carved_pumpkin", bucket: "armor" },
};

const ALL_ARMOR: EnchantEquipGroupId[] = ["helmet", "chestplate", "leggings", "boots"];
const ALL_MINING_TOOLS: EnchantEquipGroupId[] = ["pickaxe", "shovel", "axe", "hoe"];
const ALL_DURABLE_ITEMS: EnchantEquipGroupId[] = [
  "helmet",
  "chestplate",
  "leggings",
  "boots",
  "sword",
  "axe",
  "pickaxe",
  "shovel",
  "hoe",
  "bow",
  "crossbow",
  "trident",
  "mace",
  "spear",
  "fishing_rod",
  "shears",
  "shield",
  "elytra",
  "flint_and_steel",
  "brush",
  "carrot_on_a_stick",
  "warped_fungus_on_a_stick",
];

export interface EnchantMetaInfo {
  summary: string;
  primaryTargets: EnchantEquipGroupId[];
  anvilTargets?: EnchantEquipGroupId[];
  conflicts: string[];
  isTreasure?: boolean;
  isCurse?: boolean;
}

export const ENCHANT_META: Record<string, EnchantMetaInfo> = {
  protection: {
    summary: "全面减免来自物理、魔法、火焰、爆炸等大部分类型伤害",
    primaryTargets: ALL_ARMOR,
    conflicts: ["fire_protection", "blast_protection", "projectile_protection"],
  },
  fire_protection: {
    summary: "额外大幅减免火焰/岩浆伤害，并缩短着火持续时间",
    primaryTargets: ALL_ARMOR,
    conflicts: ["protection", "blast_protection", "projectile_protection"],
  },
  feather_falling: {
    summary: "大幅减免高空摔落与末影珍珠传送伤害（可与其他保护类叠加）",
    primaryTargets: ["boots"],
    conflicts: [],
  },
  blast_protection: {
    summary: "大幅减免 TNT、苦力怕等爆炸伤害并减少爆炸击退距离",
    primaryTargets: ALL_ARMOR,
    conflicts: ["protection", "fire_protection", "projectile_protection"],
  },
  projectile_protection: {
    summary: "大幅减免箭矢、三叉戟、烈焰人火球等弹射物伤害",
    primaryTargets: ALL_ARMOR,
    conflicts: ["protection", "fire_protection", "blast_protection"],
  },
  thorns: {
    summary: "受击时概率反弹部分伤害给攻击者（会额外损耗盔甲耐久）",
    primaryTargets: ["chestplate"],
    anvilTargets: ["helmet", "leggings", "boots"],
    conflicts: [],
  },
  respiration: {
    summary: "每级延长水下 15 秒呼吸时间并略微改善水下能见度",
    primaryTargets: ["helmet"],
    conflicts: [],
  },
  depth_strider: {
    summary: "显著提高水下移动速度，III 级水下行走接近陆地速度",
    primaryTargets: ["boots"],
    conflicts: ["frost_walker"],
  },
  aqua_affinity: {
    summary: "移除水下漂浮与浸水挖掘时的速度惩罚（I 级即满级）",
    primaryTargets: ["helmet"],
    conflicts: [],
  },
  sharpness: {
    summary: "无差别提高对所有生物的近战附加伤害",
    primaryTargets: ["sword", "axe"],
    conflicts: ["smite", "bane_of_arthropods"],
  },
  smite: {
    summary: "对亡灵生物（僵尸、骷髅、凋灵、猪灵僵尸等）造成高额额外伤害",
    primaryTargets: ["sword", "axe", "mace"],
    conflicts: ["sharpness", "bane_of_arthropods", "density", "breach"],
  },
  bane_of_arthropods: {
    summary: "对节肢生物（蜘蛛、洞穴蜘蛛、蠹虫、末影螨、蜜蜂）大幅增伤并附加缓慢 IV",
    primaryTargets: ["sword", "axe", "mace"],
    conflicts: ["sharpness", "smite", "density", "breach"],
  },
  knockback: {
    summary: "增强近战攻击击退目标的距离",
    primaryTargets: ["sword"],
    conflicts: [],
  },
  fire_aspect: {
    summary: "攻击使目标着火；可瞬间烤熟掉落生肉（基岩版也可点燃未点亮的蜡烛/营火/TNT）",
    primaryTargets: ["sword", "mace"],
    conflicts: [],
  },
  looting: {
    summary: "增加生物死亡掉落物数量上限并提高稀有战利品掉率",
    primaryTargets: ["sword"],
    conflicts: [],
  },
  efficiency: {
    summary: "大幅提升工具挖掘对应方块的效率，并提高斧头破盾概率",
    primaryTargets: ALL_MINING_TOOLS,
    anvilTargets: ["shears"],
    conflicts: [],
  },
  silk_touch: {
    summary: "挖掘时直接采集方块本体（如草方块、矿石原矿、玻璃、书架、蜂巢）",
    primaryTargets: ALL_MINING_TOOLS,
    anvilTargets: ["shears"],
    conflicts: ["fortune"],
  },
  unbreaking: {
    summary: "每次消耗耐久时按概率免除损耗，相当于成倍延长装备使用寿命",
    primaryTargets: ["helmet", "chestplate", "leggings", "boots", "sword", "axe", "pickaxe", "shovel", "hoe", "bow", "crossbow", "trident", "mace", "spear", "fishing_rod"],
    anvilTargets: ["shears", "shield", "elytra", "flint_and_steel", "brush", "carrot_on_a_stick", "warped_fungus_on_a_stick"],
    conflicts: [],
  },
  fortune: {
    summary: "挖掘矿石、农作物、沙砾时提高掉落数量或稀有产物概率",
    primaryTargets: ALL_MINING_TOOLS,
    conflicts: ["silk_touch"],
  },
  power: {
    summary: "显著提高弓箭命中伤害",
    primaryTargets: ["bow"],
    conflicts: [],
  },
  punch: {
    summary: "增强弓箭命中目标后的击退距离",
    primaryTargets: ["bow"],
    conflicts: [],
  },
  flame: {
    summary: "射出燃烧箭矢引燃目标（命中 TNT 亦可引爆）",
    primaryTargets: ["bow"],
    conflicts: [],
  },
  bow_infinity: {
    summary: "背包至少有 1 支普通箭时即可无限发射普通箭矢（不适用于药箭/光灵箭）",
    primaryTargets: ["bow"],
    conflicts: ["mending"],
  },
  luck_of_the_sea: {
    summary: "钓鱼时提高宝藏掉率并降低垃圾掉率",
    primaryTargets: ["fishing_rod"],
    conflicts: [],
  },
  lure: {
    summary: "每级缩短钓鱼等待鱼咬钩的平均时间约 5 秒",
    primaryTargets: ["fishing_rod"],
    conflicts: [],
  },
  frost_walker: {
    summary: "行走在水面上时将周围水临时冻结为霜冰（并免疫岩浆块/营火烫伤）",
    primaryTargets: ["boots"],
    conflicts: ["depth_strider"],
    isTreasure: true,
  },
  mending: {
    summary: "拾取经验球时优先消耗经验修复手中或身上穿戴的损坏装备耐久",
    primaryTargets: [],
    anvilTargets: ALL_DURABLE_ITEMS,
    conflicts: ["bow_infinity"],
    isTreasure: true,
  },
  binding: {
    summary: "穿戴后无法主动脱下，直至装备损坏或角色死亡（创造模式除外）",
    primaryTargets: [],
    anvilTargets: ["helmet", "chestplate", "leggings", "boots", "elytra", "carved_pumpkin"],
    conflicts: [],
    isTreasure: true,
    isCurse: true,
  },
  vanishing: {
    summary: "携带者死亡时该物品直接消失而不掉落（启用死亡不掉落规则时除外）",
    primaryTargets: [],
    anvilTargets: [...ALL_DURABLE_ITEMS, "carved_pumpkin"],
    conflicts: [],
    isTreasure: true,
    isCurse: true,
  },
  impaling: {
    summary: "基岩版中对所有处于水中或雨中的生物（不仅限水生生物）造成额外伤害",
    primaryTargets: ["trident"],
    conflicts: [],
  },
  riptide: {
    summary: "在水中或雨中投掷三叉戟时带动玩家高速向瞄准方向冲刺突进",
    primaryTargets: ["trident"],
    conflicts: ["loyalty", "channeling"],
  },
  loyalty: {
    summary: "投掷三叉戟命中后自动飞回玩家手中（掉入虚空在基岩版会回传）",
    primaryTargets: ["trident"],
    conflicts: ["riptide"],
  },
  channeling: {
    summary: "雷暴天气投掷三叉戟命中露天目标时召唤闪电（可转化苦力怕/猪/村民）",
    primaryTargets: ["trident"],
    conflicts: ["riptide"],
  },
  multishot: {
    summary: "仅消耗 1 支箭（或烟花火箭）同时向正前与左右扇形射出 3 发",
    primaryTargets: ["crossbow"],
    conflicts: ["piercing"],
  },
  piercing: {
    summary: "弩箭可穿透多个实体与盾牌，且落地箭矢仍可回收",
    primaryTargets: ["crossbow"],
    conflicts: ["multishot"],
  },
  quick_charge: {
    summary: "每级缩短弩 0.25 秒装填上弦时间，III 级装填快于满蓄力弓",
    primaryTargets: ["crossbow"],
    conflicts: [],
  },
  soul_speed: {
    summary: "在灵魂沙与灵魂土上大幅提升移动速度（仅猪灵以物易物或堡垒遗迹获取）",
    primaryTargets: [],
    anvilTargets: ["boots"],
    conflicts: [],
    isTreasure: true,
  },
  swift_sneak: {
    summary: "显著提高潜行状态移动速度（仅远古城市箱子获取）",
    primaryTargets: [],
    anvilTargets: ["leggings"],
    conflicts: [],
    isTreasure: true,
  },
  wind_burst: {
    summary: "重锤重击命中时释放风爆将自己再次弹向高空以连击（不祥宝库专属战利品）",
    primaryTargets: [],
    anvilTargets: ["mace"],
    conflicts: [],
    isTreasure: true,
  },
  density: {
    summary: "根据下落高度按每格额外增加重锤重击伤害",
    primaryTargets: ["mace"],
    conflicts: ["breach", "smite", "bane_of_arthropods"],
  },
  breach: {
    summary: "使重锤攻击无视目标高比例护甲减伤（III–IV 级显著压制满附魔钻/下界合金甲）",
    primaryTargets: ["mace"],
    conflicts: ["density", "smite", "bane_of_arthropods"],
  },
  lunge: {
    summary: "使长矛冲刺突击具有更强推进位移效果（基岩版长矛专属魔咒）",
    primaryTargets: ["spear"],
    conflicts: [],
  },
};

export function getEnchantMeta(namespace: string): EnchantMetaInfo {
  return (
    ENCHANT_META[namespace] || {
      summary: "基岩版官方魔咒",
      primaryTargets: [],
      conflicts: [],
    }
  );
}

export function getEnchantCategoryBuckets(meta: EnchantMetaInfo): EnchantCategoryBucket[] {
  const allTargets = [...meta.primaryTargets, ...(meta.anvilTargets || [])];
  if (allTargets.length >= 18) return ["universal"];
  const set = new Set<EnchantCategoryBucket>();
  for (const t of allTargets) {
    const def = ENCHANT_EQUIP_GROUPS[t];
    if (def) set.add(def.bucket);
  }
  return [...set];
}
