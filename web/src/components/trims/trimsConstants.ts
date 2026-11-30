import {
  DEFAULT_LEATHER_DYE,
} from "@shulker-studio/bedrock-codec";
import type { Trims3dPalettes } from "../../lib/cdn";

export type SlotKey = "helmet" | "chestplate" | "leggings" | "boots";
export type EditSlot = "all" | SlotKey;
export type BodyMode = "stand" | "steve" | "alex";
export type OffhandKind = "none" | "shield" | "totem" | "banner_shield";

export interface PoseAngles {
  head?: [number, number, number];
  rightArm?: [number, number, number];
  leftArm?: [number, number, number];
  rightLeg?: [number, number, number];
  leftLeg?: [number, number, number];
}

export interface PieceState {
  armor: string;
  pattern: string;
  ore: string;
  dye: string;
}

export interface BoxSpec {
  u: number;
  v: number;
  w: number;
  h: number;
  d: number;
  uw?: number;
  uh?: number;
  ud?: number;
  x: number;
  y: number;
  z: number;
  mirrorX?: boolean;
  enchanted?: boolean;
}

export const POSES: Array<{ id: string; label: string; angles: PoseAngles }> = [
  { id: "default", label: "默认", angles: { rightArm: [0, 0, 8], leftArm: [0, 0, -8], rightLeg: [0, 0, 1], leftLeg: [0, 0, -1] } },
  { id: "no_pose", label: "立正", angles: {} },
  { id: "solemn", label: "庄严", angles: { head: [-14, 0, 0], rightArm: [58, -16, 4], leftArm: [28, 14, -4], rightLeg: [8, 0, 5], leftLeg: [-8, 0, -5] } },
  { id: "athena", label: "雅典娜", angles: { head: [-5, 6, 0], rightArm: [12, 0, 22], leftArm: [62, 12, -12], rightLeg: [10, 0, 4], leftLeg: [-10, 0, -4] } },
  { id: "brandish", label: "挥舞", angles: { head: [5, -10, 0], rightArm: [112, -10, 14], leftArm: [36, 16, -20], rightLeg: [14, 0, 6], leftLeg: [-14, 0, -6] } },
  { id: "honor", label: "荣誉", angles: { head: [-10, 0, 0], rightArm: [105, 42, 4], leftArm: [105, -42, -4], rightLeg: [4, 0, 3], leftLeg: [-4, 0, -3] } },
  { id: "entertain", label: "欢呼", angles: { head: [12, 0, 0], rightArm: [145, 0, 32], leftArm: [145, 0, -32], rightLeg: [12, 0, 10], leftLeg: [-12, 0, -10] } },
  { id: "salute", label: "敬礼", angles: { head: [0, 0, 0], rightArm: [115, 36, 10], leftArm: [6, 0, -10], rightLeg: [0, 0, 3], leftLeg: [0, 0, -3] } },
  { id: "riposte", label: "战斗", angles: { head: [8, -12, 0], rightArm: [85, -14, 14], leftArm: [104, 18, -32], rightLeg: [22, 0, 8], leftLeg: [-22, 0, -8] } },
  { id: "zombie", label: "僵尸", angles: { head: [-8, 0, 6], rightArm: [90, 0, 6], leftArm: [90, 0, -6], rightLeg: [15, 0, 4], leftLeg: [-15, 0, -4] } },
  { id: "cancan_a", label: "坎坎舞 A", angles: { head: [0, 15, -8], rightArm: [20, 0, 92], leftArm: [125, 0, -38], rightLeg: [80, 0, 10], leftLeg: [-14, 0, -8] } },
  { id: "cancan_b", label: "坎坎舞 B", angles: { head: [0, -15, 8], rightArm: [125, 0, 38], leftArm: [20, 0, -92], rightLeg: [-14, 0, 8], leftLeg: [80, 0, -10] } },
  { id: "hero", label: "英雄", angles: { head: [6, 18, -5], rightArm: [140, -10, 22], leftArm: [40, 15, -34], rightLeg: [20, 0, 8], leftLeg: [-24, 0, -10] } },
];
export const POSE_BY_ID = Object.fromEntries(POSES.map((p) => [p.id, p]));

export const ARMOR_MATERIALS = [
  { id: "netherite", label: "下界合金", itemPrefix: "netherite" },
  { id: "diamond", label: "钻石", itemPrefix: "diamond" },
  { id: "iron", label: "铁", itemPrefix: "iron" },
  { id: "gold", label: "金", itemPrefix: "golden" },
  { id: "copper", label: "铜", itemPrefix: "copper" },
  { id: "chainmail", label: "锁链", itemPrefix: "chainmail" },
  { id: "leather", label: "皮革", itemPrefix: "leather" },
  { id: "turtle", label: "海龟壳(头)", itemPrefix: "turtle", helmetOnly: true },
  { id: "none", label: "不穿戴", itemPrefix: "" },
];

export const SPECIAL_WEARABLES = [
  { id: "elytra", label: "鞘翅", slot: "chestplate" as SlotKey, itemId: "elytra" },
  { id: "carved_pumpkin", label: "雕刻南瓜", slot: "helmet" as SlotKey, itemId: "carved_pumpkin" },
  { id: "skeleton_skull", label: "骷髅头颅", slot: "helmet" as SlotKey, itemId: "skeleton_skull" },
  { id: "wither_skeleton_skull", label: "凋灵骷髅头", slot: "helmet" as SlotKey, itemId: "wither_skeleton_skull" },
  { id: "zombie_head", label: "僵尸的头", slot: "helmet" as SlotKey, itemId: "zombie_head" },
  { id: "creeper_head", label: "苦力怕的头", slot: "helmet" as SlotKey, itemId: "creeper_head" },
  { id: "player_head", label: "玩家的头", slot: "helmet" as SlotKey, itemId: "player_head" },
  { id: "piglin_head", label: "猪灵的头", slot: "helmet" as SlotKey, itemId: "piglin_head" },
  { id: "dragon_head", label: "龙首", slot: "helmet" as SlotKey, itemId: "dragon_head" },
];
export const SPECIAL_BY_ID = Object.fromEntries(SPECIAL_WEARABLES.map((w) => [w.id, w]));

export const PATTERN_ZH: Record<string, string> = {
  none: "无纹饰",
  bolt: "镶铆 Bolt", coast: "海岸 Coast", dune: "沙丘 Dune", eye: "眼眸 Eye",
  flow: "涡流 Flow", host: "雇主 Host", raiser: "牧民 Raiser", rib: "肋骨 Rib",
  sentry: "哨兵 Sentry", shaper: "塑造 Shaper", silence: "静谧 Silence", snout: "猪鼻 Snout",
  spire: "尖塔 Spire", tide: "潮汐 Tide", vex: "恼鬼 Vex", ward: "监守 Ward",
  wayfinder: "向导 Wayfinder", wild: "荒野 Wild",
};

export const ORE_INFO: Record<string, { label: string; color: string; itemId: string }> = {
  quartz: { label: "石英", color: "#E3D4C4", itemId: "quartz" },
  iron: { label: "铁", color: "#CECACA", itemId: "iron_ingot" },
  netherite: { label: "下界合金", color: "#625859", itemId: "netherite_ingot" },
  redstone: { label: "红石", color: "#971607", itemId: "redstone" },
  copper: { label: "铜", color: "#B4684D", itemId: "copper_ingot" },
  gold: { label: "金", color: "#DEB12D", itemId: "gold_ingot" },
  emerald: { label: "绿宝石", color: "#11A036", itemId: "emerald" },
  diamond: { label: "钻石", color: "#2CBAA8", itemId: "diamond" },
  lapis: { label: "青金石", color: "#21497B", itemId: "lapis_lazuli" },
  amethyst: { label: "紫水晶", color: "#9A5CC6", itemId: "amethyst_shard" },
  resin: { label: "树脂", color: "#FC7812", itemId: "resin_brick" },
};

export const LEATHER_DYES = [
  { name: "原色", hex: DEFAULT_LEATHER_DYE },
  { name: "白", hex: "#F9FFFE" }, { name: "橙", hex: "#F9801D" },
  { name: "品红", hex: "#C74EBD" }, { name: "淡蓝", hex: "#3AB3DA" },
  { name: "黄", hex: "#FED83D" }, { name: "黄绿", hex: "#80C71F" },
  { name: "粉", hex: "#F38BAA" }, { name: "灰", hex: "#474F52" },
  { name: "淡灰", hex: "#9D9D97" }, { name: "青", hex: "#169C9C" },
  { name: "紫", hex: "#8932B8" }, { name: "蓝", hex: "#3C44AA" },
  { name: "棕", hex: "#835432" }, { name: "绿", hex: "#5E7C16" },
  { name: "红", hex: "#B02E26" }, { name: "黑", hex: "#1D1D21" },
];

export const PRESET_SETS = [
  { id: "netherite_gold", label: "黑金静谧", armor: "netherite", pattern: "silence", ore: "gold", offhand: "banner_shield" as OffhandKind },
  { id: "diamond_amethyst", label: "钻紫哨兵", armor: "diamond", pattern: "sentry", ore: "amethyst", offhand: "shield" as OffhandKind },
  { id: "copper_emerald", label: "铜绿潮汐", armor: "copper", pattern: "tide", ore: "emerald", offhand: "totem" as OffhandKind },
  { id: "iron_redstone", label: "铁红监守", armor: "iron", pattern: "ward", ore: "redstone", offhand: "shield" as OffhandKind },
  { id: "leather_ranger", label: "翠绿游侠", armor: "leather", pattern: "wild", ore: "gold", dye: "#5E7C16", offhand: "totem" as OffhandKind },
];

export const DEFAULT_BANNER = {
  baseColor: "red",
  fabric: true,
  enchanted: false,
  layers: [
    { pattern: "gradient", color: "black" },
    { pattern: "creeper", color: "yellow" },
    { pattern: "border", color: "black" },
  ],
};

export const SLOT_ZH: Record<SlotKey, string> = {
  helmet: "头盔",
  chestplate: "胸甲",
  leggings: "护腿",
  boots: "靴子",
};

const imgCache = new Map<string, Promise<HTMLImageElement>>();
export function loadImage(url: string): Promise<HTMLImageElement> {
  const hit = imgCache.get(url);
  if (hit) return hit;
  const p = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load " + url));
    img.src = url;
  });
  imgCache.set(url, p);
  return p;
}

export function parseHexRgb(hex: string): [number, number, number] {
  const clean = String(hex || DEFAULT_LEATHER_DYE).replace(/^#/, "");
  const n = parseInt(/^[0-9a-fA-F]{6}$/.test(clean) ? clean : "A06540", 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function tintBedrockLeather(img: HTMLImageElement, hexColor: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  const imgData = ctx.getImageData(0, 0, c.width, c.height);
  const d = imgData.data;
  const [dr, dg, db] = parseHexRgb(hexColor);
  for (let o = 0; o < d.length; o += 4) {
    const a = d[o + 3];
    if (a === 0) continue;
    if (a >= 250) {
      d[o] = Math.round((d[o] * dr) / 255);
      d[o + 1] = Math.round((d[o + 1] * dg) / 255);
      d[o + 2] = Math.round((d[o + 2] * db) / 255);
      d[o + 3] = 255;
    } else {
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return c;
}

export function getArmorItemId(armorMat: string, slot: SlotKey): string | null {
  const sp = SPECIAL_BY_ID[armorMat];
  if (sp) return sp.slot === slot ? sp.itemId : null;
  const def = ARMOR_MATERIALS.find((m) => m.id === armorMat);
  if (!def || !def.itemPrefix) return null;
  if (armorMat === "turtle") return slot === "helmet" ? "turtle_helmet" : null;
  return `${def.itemPrefix}_${slot}`;
}

export function resolvePaletteName(
  palettesData: Trims3dPalettes | null,
  armorMat: string,
  ore: string
): string {
  const pals = palettesData?.palettes || {};
  if (armorMat === ore && pals[`${ore}_darker`]) return `${ore}_darker`;
  return pals[ore] ? ore : "gold";
}
