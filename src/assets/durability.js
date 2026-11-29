/**
 * Zero-dependency Minecraft Bedrock Edition item durability calculator & lookup table.
 * Published on the `data` branch (`durability.js`) — works in browsers, Node.js,
 * edge runtimes, and chat bots with zero network requests.
 *
 * Usage:
 *   import { getMaxDurability, calcDurability } from "https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/durability.js";
 *
 *   const info = calcDurability("minecraft:diamond_pickaxe", 1200); // default mode: "damage" (Bedrock NBT Damage)
 *   // -> { max: 1561, damage: 1200, remaining: 361, ratio: 0.231..., colorHex: "#FF7600", barPixels: 3, showBar: true, cssStyle: "..." }
 *
 *   const byRem = calcDurability("elytra", 100, { mode: "remaining", unbreaking: 3 });
 */

const TOOL_TYPES = ["sword", "pickaxe", "axe", "shovel", "hoe", "spear"];

const TOOL_TIER_DURABILITY = {
    wooden: 59,
    stone: 131,
    copper: 190,
    iron: 250,
    golden: 32,
    diamond: 1561,
    netherite: 2031,
};

const ARMOR_SLOT_MULTIPLIER = {
    helmet: 11,
    chestplate: 16,
    leggings: 15,
    boots: 13,
};

const ARMOR_TIER_FACTOR = {
    leather: 5,
    golden: 7,
    copper: 11,
    chainmail: 15,
    iron: 15,
    diamond: 33,
    netherite: 37,
};

const SPECIAL_DURABILITY = {
    turtle_helmet: 275,
    elytra: 432,
    shield: 336,
    bow: 384,
    crossbow: 464,
    trident: 250,
    mace: 500,
    flint_and_steel: 64,
    shears: 238,
    fishing_rod: 384, // Bedrock Edition fishing rod has 384 durability (Java has 64)
    carrot_on_a_stick: 25,
    warped_fungus_on_a_stick: 100,
    brush: 64,
    wolf_armor: 64,
};

const DURABILITY_ALIASES = {
    turtle_shell: "turtle_helmet",
    broken_elytra: "elytra",
};

/** Complete canonical Bedrock Edition item max durability table (`ItemDurabilityComponent.maxDurability`) */
export const ITEM_DURABILITY = Object.freeze((() => {
    const map = {};
    for (const [tier, max] of Object.entries(TOOL_TIER_DURABILITY)) {
        for (const tool of TOOL_TYPES) {
            map[`${tier}_${tool}`] = max;
        }
    }
    for (const [tier, factor] of Object.entries(ARMOR_TIER_FACTOR)) {
        for (const [slot, mult] of Object.entries(ARMOR_SLOT_MULTIPLIER)) {
            map[`${tier}_${slot}`] = factor * mult;
        }
    }
    Object.assign(map, SPECIAL_DURABILITY);
    return map;
})());

/** Normalizes a Minecraft item identifier (`minecraft:gold_pickaxe` -> `golden_pickaxe`) */
export function normalizeItemId(rawId) {
    let id = String(rawId ?? "")
        .trim()
        .toLowerCase()
        .replace(/^minecraft:/, "");
    if (!id) return "";
    if (DURABILITY_ALIASES[id]) return DURABILITY_ALIASES[id];
    if (id.startsWith("gold_") && ITEM_DURABILITY[`golden_${id.slice(5)}`]) {
        return `golden_${id.slice(5)}`;
    }
    if (id.startsWith("wood_") && ITEM_DURABILITY[`wooden_${id.slice(5)}`]) {
        return `wooden_${id.slice(5)}`;
    }
    return id;
}

/** Returns true if the item uses Minecraft's armor Unbreaking durability formula */
export function isArmorItem(rawId) {
    const id = normalizeItemId(rawId);
    return /_(helmet|chestplate|leggings|boots)$/.test(id);
}

/** Returns the official Bedrock max durability for an item, or `null` if the item has no durability */
export function getMaxDurability(rawId) {
    const id = normalizeItemId(rawId);
    const val = ITEM_DURABILITY[id];
    return typeof val === "number" ? val : null;
}

/**
 * Computes Minecraft's exact HSV durability bar color (`H = ratio / 3`, `S = 1`, `V = 1`):
 * `1.0` -> `#00FF00` (green), `0.5` -> `#FFFF00` (yellow), `0.0` -> `#FF0000` (red).
 */
export function durabilityColorHex(ratio) {
    const t = Math.max(0, Math.min(1, Number(ratio) || 0));
    let r, g;
    if (t >= 0.5) {
        r = Math.round((1 - (t - 0.5) * 2) * 255);
        g = 255;
    } else {
        r = 255;
        g = Math.round(t * 2 * 255);
    }
    const hex = (n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, "0").toUpperCase();
    return `#${hex(r)}${hex(g)}00`;
}

/**
 * Estimates expected effective durability under Minecraft's Unbreaking enchantment:
 * - Armor: `durability / (0.6 + 0.4 / (level + 1))`
 * - Tools / Weapons / Elytra: `durability * (level + 1)`
 */
export function expectedEffectiveDurability(durability, unbreakingLevel = 0, armor = false) {
    const base = Math.max(0, Number(durability) || 0);
    const lvl = Math.max(0, Math.floor(Number(unbreakingLevel) || 0));
    if (lvl === 0) return base;
    if (armor) {
        return Math.round(base / (0.6 + 0.4 / (lvl + 1)));
    }
    return Math.round(base * (lvl + 1));
}

/**
 * Calculates full durability state and ready-to-bind CSS variables for `.mc-durability`.
 *
 * @param {string} rawId - Item ID (e.g. `"diamond_pickaxe"`, `"minecraft:elytra"`).
 * @param {number} value - Damage taken (`mode: "damage"`, default — matches Bedrock NBT `Damage`)
 *                         or remaining durability (`mode: "remaining"`).
 * @param {{ mode?: "damage" | "remaining", max?: number, unbreaking?: number }} [options]
 */
export function calcDurability(rawId, value = 0, options = {}) {
    const id = normalizeItemId(rawId);
    const max =
        typeof options.max === "number" && Number.isFinite(options.max) && options.max > 0
            ? Math.floor(options.max)
            : getMaxDurability(id);
    if (!max) return null;

    const mode = options.mode === "remaining" ? "remaining" : "damage";
    const num = Number(value);
    const safeVal = Number.isFinite(num) ? num : 0;

    const damage =
        mode === "remaining"
            ? Math.max(0, Math.min(max, Math.round(max - safeVal)))
            : Math.max(0, Math.min(max, Math.round(safeVal)));
    const remaining = max - damage;
    const ratio = remaining / max;
    const percent = Math.round(ratio * 100);
    const barPixels = Math.max(0, Math.min(13, Math.round(ratio * 13)));
    const barWidthPct = Number(((barPixels / 13) * 100).toFixed(2));
    const colorHex = durabilityColorHex(ratio);
    const showBar = damage > 0;
    const broken = remaining <= 0;

    const unbreaking = Math.max(0, Math.floor(Number(options.unbreaking) || 0));
    const armor = isArmorItem(id);
    const effectiveRemaining = expectedEffectiveDurability(remaining, unbreaking, armor);
    const effectiveMax = expectedEffectiveDurability(max, unbreaking, armor);

    const cssVars = {
        "--mc-durability-pct": `${barWidthPct}%`,
        "--mc-durability-color": colorHex,
    };
    const cssStyle = `--mc-durability-pct:${barWidthPct}%;--mc-durability-color:${colorHex}`;

    return {
        id,
        max,
        damage,
        remaining,
        ratio,
        percent,
        barPixels,
        barWidthPct,
        colorHex,
        showBar,
        broken,
        unbreaking,
        effectiveRemaining,
        effectiveMax,
        cssVars,
        cssStyle,
    };
}
