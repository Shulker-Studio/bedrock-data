/*
 * lib/samples.js — 自 packages/ui/index.js 拆分而来，保持原有行为与导出不变。
 */
import { cloneSpec } from "./slot.js";

export const SAMPLE_HOTBAR = {
    0: { id: "netherite_sword", damage: 320, enchanted: true, selected: true, title: "下界合金剑" },
    1: { id: "netherite_pickaxe", damage: 640, enchanted: true, title: "下界合金镐" },
    2: { id: "netherite_axe", damage: 210, enchanted: true, title: "下界合金斧" },
    3: { id: "bow", damage: 140, enchanted: true, title: "弓" },
    4: { id: "torch", count: 64 },
    5: { id: "cobblestone", count: 64 },
    6: { id: "golden_carrot", count: 48 },
    7: { id: "water_bucket" },
    8: { id: "firework_rocket", count: 32 },
};

export const SAMPLE_BUNDLE_PARTIAL = {
    id: "bundle",
    title: "收纳袋",
    bundleItems: [
        { id: "diamond", count: 8 },
        { id: "ender_pearl", count: 4 },
        { id: "golden_apple", count: 6 },
        { id: "torch", count: 16 },
    ],
};

export const SAMPLE_BUNDLE_FULL = {
    id: "blue_bundle",
    title: "蓝色收纳袋",
    bundleItems: [
        { id: "emerald", count: 24 },
        { id: "iron_ingot", count: 20 },
        { id: "gold_ingot", count: 12 },
        { id: "netherite_ingot", count: 8 },
    ],
};

export const SAMPLE_INV = {
    0: { id: "arrow", count: 64 },
    1: { id: "ender_pearl", count: 16 },
    2: { id: "golden_apple", count: 12 },
    3: { id: "oak_planks", count: 64 },
    4: { id: "iron_ingot", count: 38 },
    5: { id: "diamond", count: 24 },
    6: { id: "ender_chest", count: 2 },
    7: { id: "crafting_table" },
    8: { id: "undyed_shulker_box" },
    9: cloneSpec(SAMPLE_BUNDLE_PARTIAL),
    10: cloneSpec(SAMPLE_BUNDLE_FULL),
    11: { id: "red_bundle", title: "红色收纳袋", bundleItems: [] },
    12: { id: "diamond", count: 16 },
    13: { id: "oak_planks", count: 24 },
};

export const WS_INV_ITEMS = {
    0: { id: "crafting_table", count: 64 },
    1: cloneSpec(SAMPLE_BUNDLE_PARTIAL),
    2: { id: "oak_planks", count: 64 },
    12: cloneSpec(SAMPLE_BUNDLE_FULL),
};

export const WS_HOTBAR_ITEMS = {
    0: { id: "enchanting_table", count: 64 },
    1: { id: "grindstone", count: 64 },
    2: { id: "anvil", count: 64 },
    3: { id: "brewing_stand", count: 64 },
    4: { id: "furnace", count: 64 },
    5: { id: "cartography_table", count: 64 },
    6: { id: "smithing_table", count: 64 },
    7: { id: "beacon", count: 64 },
    8: { id: "loom", count: 64 },
};

// ============================================================================
// Bedrock Official 4-Tab Creative Inventory Classification
// ============================================================================
