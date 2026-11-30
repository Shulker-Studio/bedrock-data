/*
 * lib/icons.js — 自 packages/ui/index.js 拆分而来，保持原有行为与导出不变。
 */
import { getMaxDurability } from "../../resolver/durability.ts";
import { config } from "./config.js";

export function resolveItemIconUrl(itemId, size = config.size, category = "item") {
    const clean = String(itemId || "").trim().replace(/^minecraft:/, "");
    if (!clean) return "";
    const base = config.baseUrl.replace(/\/+$/, "");
    const sz = String(size || config.size || "64");
    const dir = config.imageDirs?.[sz] || `icons/${sz}`;
    const enc = encodeURIComponent(clean);
    if (category === "entity") return `${base}/${dir}/entity/${enc}.png`;
    if (category === "block" && config.resolveIndex?.blocks?.has(clean)) {
        return `${base}/${dir}/block/${enc}.png`;
    }
    return `${base}/${dir}/${enc}.png`;
}

export function resolveUiAssetUrl(name) {
    const uiBase = (config.uiBaseUrl || config.baseUrl).replace(/\/+$/, "");
    return `${uiBase}/overlays/ui/${encodeURIComponent(name)}.png`;
}

export function resolveGlintUrl() {
    const uiBase = (config.uiBaseUrl || config.baseUrl).replace(/\/+$/, "");
    return `${uiBase}/overlays/glint.png`;
}

export function resolveTrimOverlayUrl(trimName) {
    const uiBase = (config.uiBaseUrl || config.baseUrl).replace(/\/+$/, "");
    return `${uiBase}/overlays/trims/${encodeURIComponent(trimName)}.png`;
}

export function resolveBannerAssetUrl(rel) {
    const uiBase = (config.uiBaseUrl || config.baseUrl).replace(/\/+$/, "");
    return `${uiBase}/overlays/banner/${rel}`;
}

export function resolveEffectIconUrl(effectId) {
    const clean = String(effectId || "").trim().replace(/^minecraft:/, "");
    if (!clean) return "";
    const canonical = config.effectAliases?.[clean] || clean;
    if (Array.isArray(config.effects) && !config.effects.includes(canonical)) return "";
    const uiBase = (config.uiBaseUrl || config.baseUrl).replace(/\/+$/, "");
    return `${uiBase}/overlays/ui/effects/${encodeURIComponent(canonical)}.png`;
}

/**
 * Binds an interactive Bedrock pixel scrollbar (`.mc-scrollbar.interactive`) to a scrollable container.
 * Returns an update function that can be called after content resizes.
 */

export const STACK_16_IDS = new Set([
    "ender_pearl", "egg", "snowball", "honey_bottle", "bucket", "armor_stand", "banner",
]);

export const STACK_1_RE = /(?:^|_)(?:sword|pickaxe|axe|shovel|hoe|spear|helmet|chestplate|leggings|boots|bow|crossbow|trident|mace|shield|elytra|totem_of_undying|potion|shulker_box|bed|boat|raft|minecart|bucket|horse_armor|wolf_armor|saddle|shears|flint_and_steel|fishing_rod|carrot_on_a_stick|warped_fungus_on_a_stick|spyglass|brush|goat_horn|music_disc|enchanted_book|writable_book|written_book|bundle)$/;

export const STACK_16_RE = /(?:^|_)(?:sign|hanging_sign|banner)$/;

export function isBundleId(id) {
    const clean = String(id || "").replace(/^minecraft:/, "");
    return clean === "bundle" || clean.endsWith("_bundle");
}

export function getMaxStackSize(specOrId) {
    const id = String(typeof specOrId === "string" ? specOrId : (specOrId?.id || specOrId?.item || "")).replace(/^minecraft:/, "");
    if (!id) return 64;
    if (STACK_16_IDS.has(id) || STACK_16_RE.test(id)) return 16;
    if (STACK_1_RE.test(id) || getMaxDurability(id)) return 1;
    return 64;
}

export function getItemBundleWeight(spec) {
    if (!spec) return 0;
    const id = String(spec.id || spec.item || "").replace(/^minecraft:/, "");
    if (!id) return 0;
    if (isBundleId(id)) return 4 + getBundleUsedWeight(spec);
    const maxStack = getMaxStackSize(id);
    const unitWeight = Math.max(1, Math.floor(64 / maxStack));
    const cnt = Math.max(1, Number(spec.count) || 1);
    return unitWeight * cnt;
}

export function getBundleUsedWeight(bundleSpec) {
    if (!bundleSpec || !Array.isArray(bundleSpec.bundleItems)) return 0;
    let total = 0;
    for (const sub of bundleSpec.bundleItems) {
        total += getItemBundleWeight(sub);
    }
    return total;
}
