/**
 * Zero-dependency ES Module icon resolver for Shulker-Studio/bedrock-data.
 * Load directly from any CDN mirror (`data` branch or `v*` tag):
 *
 *   import { createBedrockResolver } from "https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/resolver.js";
 *   const bedrock = await createBedrockResolver();
 *   const url = bedrock.iconUrl("minecraft:wool", 14, 128);
 */

import {
    ITEM_DURABILITY,
    calcDurability,
    durabilityColorHex,
    expectedEffectiveDurability,
    getMaxDurability,
    isArmorItem,
} from "./durability.js";

export {
    ITEM_DURABILITY,
    calcDurability,
    durabilityColorHex,
    expectedEffectiveDurability,
    getMaxDurability,
    isArmorItem,
};

const DEFAULT_SIZE = 128;

const TEXTURE_FACE_PRIORITY = [
    "default",
    "item",
    "front",
    "up",
    "up_down",
    "side",
    "back",
    "down",
    "north",
    "south",
    "east",
    "west",
    "pot",
    "block",
];

const TEXTURE_FACE_ALIASES = {
    top: ["up", "up_down"],
    up: ["up", "up_down"],
    bottom: ["down", "up_down"],
    down: ["down", "up_down"],
    front: ["front", "north"],
    north: ["north", "front", "side"],
    back: ["back", "south"],
    side: ["side", "east", "west", "south"],
};

function normalizeId(raw) {
    return String(raw ?? "")
        .trim()
        .toLowerCase()
        .replace(/^minecraft:/, "");
}

function parseIdAndData(rawId, data = 0) {
    let cleanId = normalizeId(rawId);
    let dataVal = data;

    // Support `wool:14` / `minecraft:potion:43` shorthand
    if (cleanId.includes(":")) {
        const i = cleanId.lastIndexOf(":");
        const tail = cleanId.slice(i + 1);
        if (/^-?\d+$/.test(tail)) {
            if (dataVal === undefined || dataVal === null || dataVal === "" || dataVal === 0) {
                dataVal = tail;
            }
            cleanId = cleanId.slice(0, i);
        }
    }

    const dv = dataVal === undefined || dataVal === null || dataVal === "" ? "0" : String(dataVal).trim();
    const candidates = cleanId.startsWith("silver_")
        ? [cleanId, cleanId.replace(/^silver_/, "light_gray_")]
        : [cleanId];

    return { cleanId, dv, candidates };
}

function snapSize(requested, availableSizes) {
    const sizes = Array.isArray(availableSizes) && availableSizes.length > 0
        ? availableSizes.map(Number).filter((n) => Number.isFinite(n) && n > 0)
        : [256, 128, 64, 48];
    const num = Number(requested);
    if (!Number.isFinite(num) || num <= 0) {
        return sizes.includes(DEFAULT_SIZE) ? DEFAULT_SIZE : sizes[0];
    }
    let best = sizes[0];
    let bestDiff = Math.abs(num - best);
    for (const s of sizes) {
        const diff = Math.abs(num - s);
        if (diff < bestDiff || (diff === bestDiff && s > best)) {
            best = s;
            bestDiff = diff;
        }
    }
    return best;
}

function buildLookupIndex(map) {
    return {
        map,
        icons: new Set(map.icons || []),
        blocks: new Set(map.blocks || []),
        entities: new Set(map.entities || []),
    };
}

/**
 * Resolves `(id, data, size)` against `resolve-map.json`.
 *
 * - Default (`type` omitted or `"item"`): returns `images_<size>/<target>.png`
 *   (covers all inventory items, shared 3D blocks, block-only entries, and potion/arrow/bed variants).
 * - `options.type === "block"`: returns `images_<size>/block/<target>.png` when the block's placed 3D form
 *   differs from its inventory form, otherwise falls back to `images_<size>/<target>.png`.
 * - `options.type === "entity"`: returns `images_<size>/entity/<target>.png`.
 */
export function resolveIcon(indexOrMap, rawId, data = 0, size = DEFAULT_SIZE, options = {}) {
    const idx = indexOrMap.icons instanceof Set ? indexOrMap : buildLookupIndex(indexOrMap);
    const { map, icons, blocks, entities } = idx;

    const { cleanId, dv, candidates } = parseIdAndData(rawId, data);
    if (!cleanId) return null;

    const prefType = String(options.type || "item").trim().toLowerCase();
    const aliases = map.aliases || {};
    const aux = map.aux || {};

    const pick = (candidate) => {
        if (!candidate) return null;
        if (prefType === "entity") {
            return entities.has(candidate) ? { slot: "entity", target: candidate } : null;
        }
        if (prefType === "block") {
            if (blocks.has(candidate)) return { slot: "block", target: candidate };
            if (icons.has(candidate)) return { slot: "root", target: candidate };
            return null;
        }
        if (icons.has(candidate)) return { slot: "root", target: candidate };
        if (blocks.has(candidate)) return { slot: "block", target: candidate };
        if (entities.has(candidate)) return { slot: "entity", target: candidate };
        return null;
    };

    let hit = null;
    // 1. Check `(id, data)` table (legacy flattened IDs, potions 0..46, arrows 6..47, beds 0..15)
    for (const cand of candidates) {
        const auxTarget = aux[cand]?.[dv] ?? aux[aliases[cand]]?.[dv];
        if (auxTarget) {
            hit = pick(auxTarget) ?? pick(aliases[auxTarget]);
            if (hit) break;
        }
    }
    // 2. Direct canonical ID
    if (!hit) {
        for (const cand of candidates) {
            hit = pick(cand);
            if (hit) break;
        }
    }
    // 3. 1-to-1 legacy alias
    if (!hit) {
        for (const cand of candidates) {
            if (aliases[cand]) {
                hit = pick(aliases[cand]);
                if (hit) break;
            }
        }
    }
    if (!hit) return null;

    const snapped = snapSize(size, map.sizes);
    const dir = map.imageDirs?.[String(snapped)] || `images_${snapped}`;
    const encoded = encodeURIComponent(hit.target);
    const relativePath = hit.slot === "root" ? `${dir}/${encoded}.png` : `${dir}/${hit.slot}/${encoded}.png`;
    return {
        category: hit.slot,
        target: hit.target,
        size: snapped,
        dir,
        relativePath,
    };
}

/**
 * Resolves `(id, data)` to its official Bedrock resource-pack texture path map
 * (e.g. `{ default: "textures/items/compass_item" }` or `{ front, up, side, down }` for multi-face blocks),
 * or `null` if the item/block has no standard 2D resource-pack icon texture (e.g. 3D-only mob heads/banners/shield).
 */
export function resolveTexturePaths(indexOrMap, rawId, data = 0) {
    const map = indexOrMap?.map || indexOrMap;
    const textures = map?.textures;
    if (!textures) return null;

    const { cleanId, dv, candidates } = parseIdAndData(rawId, data);
    if (!cleanId) return null;

    const aliases = map.aliases || {};
    const aux = map.aux || {};

    const pick = (candidate) => {
        if (!candidate) return null;
        const entry = textures[candidate];
        if (!entry) return null;
        if (typeof entry === "string") return { default: entry };
        if (typeof entry === "object") return { ...entry };
        return null;
    };

    for (const cand of candidates) {
        const auxTarget = aux[cand]?.[dv] ?? aux[aliases[cand]]?.[dv];
        if (auxTarget) {
            const hit = pick(auxTarget) ?? pick(aliases[auxTarget]);
            if (hit) return hit;
        }
    }
    for (const cand of candidates) {
        const hit = pick(cand);
        if (hit) return hit;
    }
    for (const cand of candidates) {
        if (aliases[cand]) {
            const hit = pick(aliases[cand]);
            if (hit) return hit;
        }
    }
    return null;
}

/**
 * Resolves `(id, data, face?)` to a single official Bedrock resource-pack texture path string
 * (e.g. `"textures/items/compass_item"` or `"textures/blocks/furnace_front_off"`),
 * ready for use in `ActionFormData.button(text, iconPath)` / LSE `addButton(text, iconPath)`.
 */
export function resolveTexturePath(indexOrMap, rawId, data = 0, face = undefined) {
    const paths = resolveTexturePaths(indexOrMap, rawId, data);
    if (!paths) return null;

    if (face !== undefined && face !== null && String(face).trim() !== "") {
        const cleanFace = String(face).trim().toLowerCase();
        if (paths[cleanFace]) return paths[cleanFace];
        const fallbacks = TEXTURE_FACE_ALIASES[cleanFace];
        if (fallbacks) {
            for (const key of fallbacks) {
                if (paths[key]) return paths[key];
            }
        }
        if (paths.default) return paths.default;
        return null;
    }

    for (const key of TEXTURE_FACE_PRIORITY) {
        if (paths[key]) return paths[key];
    }
    const firstKey = Object.keys(paths)[0];
    return firstKey ? paths[firstKey] : null;
}

/**
 * Loads `resolve-map.json` once from the same CDN base as `resolver.js` (or a custom `baseUrl`)
 * and returns a fast synchronous icon URL resolver.
 */
export async function createBedrockResolver(options = {}) {
    const inferredBase = new URL(".", import.meta.url).href.replace(/\/+$/, "");
    const baseUrl = String(options.baseUrl || inferredBase).replace(/\/+$/, "");
    const fetchImpl = options.fetch || globalThis.fetch;

    let map = options.map;
    if (!map) {
        const res = await fetchImpl(`${baseUrl}/resolve-map.json`);
        if (!res.ok) {
            throw new Error(`Failed to load resolve-map.json (${res.status}) from ${baseUrl}`);
        }
        map = await res.json();
    }

    const index = buildLookupIndex(map);
    const overlays = map.overlays || null;
    const trimPaletteSet = new Set(overlays?.trims?.palettes || []);
    const bannerPatternSet = new Set(overlays?.banner?.patterns || []);
    const bannerShortCodes = overlays?.banner?.shortCodes || {};
    const bannerColors = overlays?.banner?.colors || {};
    const bannerColorOrder = overlays?.banner?.colorOrder || [];
    const uiAssetSet = new Set(overlays?.ui?.assets || []);
    const effectSet = new Set(overlays?.ui?.effects || []);
    const effectAliases = overlays?.ui?.effectAliases || {};

    return {
        baseUrl,
        map,
        resolve(id, data = 0, size = DEFAULT_SIZE, opts = {}) {
            const r = resolveIcon(index, id, data, size, opts);
            return r ? { ...r, url: `${baseUrl}/${r.relativePath}` } : null;
        },
        iconUrl(id, data = 0, size = DEFAULT_SIZE, opts = {}) {
            const r = resolveIcon(index, id, data, size, opts);
            return r ? `${baseUrl}/${r.relativePath}` : null;
        },
        /** Resolves official Bedrock resource-pack texture path (e.g. `textures/items/compass_item`), with optional `face` (`front`/`top`/`bottom`/`side`/`item`) */
        texturePath(id, data = 0, face = undefined) {
            return resolveTexturePath(index, id, data, face);
        },
        /** Resolves all official Bedrock resource-pack texture faces for an item/block (`{ default }` or `{ front, up, side, ... }`) */
        texturePaths(id, data = 0) {
            return resolveTexturePaths(index, id, data);
        },
        /** Resolves a direct PNG URL to the exported raw 2D Bedrock resource-pack texture (`textures/...png`) */
        textureUrl(id, data = 0, face = undefined) {
            const p = resolveTexturePath(index, id, data, face);
            if (!p) return null;
            const encoded = p.replace(/^\/+/, "").replace(/\.(png|tga)$/i, "").split("/").map(encodeURIComponent).join("/");
            return `${baseUrl}/${encoded}.png`;
        },
        /** Official seamless purple enchantment glint texture (`overlays/glint.png`) */
        glintUrl() {
            return overlays?.glint ? `${baseUrl}/${overlays.glint}` : `${baseUrl}/overlays/glint.png`;
        },
        /**
         * Resolves a pure-CSS armor trim overlay PNG (`overlays/trims/<slot>_<palette>.png`).
         * Automatically detects armor slot and applies `_darker` palette when armor material matches trim material.
         */
        trimUrl(armorId, material) {
            const cleanArmor = normalizeId(armorId);
            const slotMatch = cleanArmor.match(/(helmet|chestplate|leggings|boots)$/);
            const slot = slotMatch ? slotMatch[1] : cleanArmor;
            if (!["helmet", "chestplate", "leggings", "boots"].includes(slot)) return null;

            let mat = normalizeId(material)
                .replace(/_(ingot|crystal|shard|dust|brick)$/, "")
                .replace(/^golden$/, "gold");
            if (!mat) return null;

            const armorMatMatch = cleanArmor.match(/^(leather|chainmail|iron|golden|gold|diamond|netherite|copper)_/);
            const armorMat = armorMatMatch ? armorMatMatch[1].replace(/^golden$/, "gold") : "";
            const darker = `${mat}_darker`;
            const chosenPalette =
                armorMat && armorMat === mat && (trimPaletteSet.size === 0 || trimPaletteSet.has(darker))
                    ? darker
                    : mat;

            if (trimPaletteSet.size > 0 && !trimPaletteSet.has(chosenPalette)) return null;
            const dir = overlays?.trims?.dir || "overlays/trims";
            return `${baseUrl}/${dir}/${slot}_${chosenPalette}.png`;
        },
        /** Banner woven cloth texture (`overlays/banner/base.png`) */
        bannerBaseUrl() {
            return overlays?.banner?.base ? `${baseUrl}/${overlays.banner.base}` : `${baseUrl}/overlays/banner/base.png`;
        },
        /** Resolves a banner pattern mask URL (`overlays/banner/<pattern>.png`), accepting short codes (e.g. `cre`) or full names (`creeper`) */
        bannerPatternUrl(pattern) {
            const raw = normalizeId(pattern);
            const canonical = bannerShortCodes[raw] || raw;
            if (canonical === "base") return this.bannerBaseUrl();
            if (bannerPatternSet.size > 0 && !bannerPatternSet.has(canonical)) return null;
            const dir = overlays?.banner?.dir || "overlays/banner";
            return `${baseUrl}/${dir}/${encodeURIComponent(canonical)}.png`;
        },
        /** Resolves a dye color name (`red`, `yellow`, ...) or Bedrock banner color index (`0..15`) to hex RGB */
        bannerColorHex(color) {
            if (typeof color === "number" || /^\d+$/.test(String(color))) {
                const name = bannerColorOrder[Number(color)];
                return (name && bannerColors[name]) || "#F9FFFE";
            }
            const clean = normalizeId(color).replace(/^silver$/, "light_gray");
            if (clean.startsWith("#")) return clean;
            return bannerColors[clean] || "#F9FFFE";
        },
        /** Maps `[{ pattern, color }, ...]` into ready-to-bind CSS layer objects `{ pattern, colorHex, maskUrl }` */
        bannerLayers(layers) {
            if (!Array.isArray(layers)) return [];
            const out = [];
            for (const layer of layers) {
                if (!layer) continue;
                const maskUrl = this.bannerPatternUrl(layer.pattern);
                if (!maskUrl) continue;
                out.push({
                    pattern: bannerShortCodes[normalizeId(layer.pattern)] || normalizeId(layer.pattern),
                    colorHex: this.bannerColorHex(layer.color),
                    maskUrl,
                });
            }
            return out;
        },
        /** Resolves a curated vanilla Bedrock UI texture (`overlays/ui/<name>.png`) */
        uiUrl(name) {
            const clean = normalizeId(name).replace(/\.png$/i, "");
            if (!clean) return null;
            if (uiAssetSet.size > 0 && !uiAssetSet.has(clean)) return null;
            const dir = overlays?.ui?.dir || "overlays/ui";
            return `${baseUrl}/${dir}/${encodeURIComponent(clean)}.png`;
        },
        /** Resolves an official Bedrock status effect icon (`overlays/ui/effects/<id>.png`) */
        effectUrl(effectId) {
            const raw = normalizeId(effectId).replace(/_effect$/, "");
            if (!raw) return null;
            const canonical = effectAliases[raw] || raw;
            if (effectSet.size > 0 && !effectSet.has(canonical)) return null;
            const dir = overlays?.ui?.effectsDir || "overlays/ui/effects";
            return `${baseUrl}/${dir}/${encodeURIComponent(canonical)}.png`;
        },
        /** Returns official Bedrock max durability for an item, or `null` if non-damageable */
        maxDurability(id) {
            return getMaxDurability(id);
        },
        /** Calculates durability ratio, exact vanilla bar color, pixel width, and CSS variables */
        durability(id, value = 0, opts = {}) {
            return calcDurability(id, value, opts);
        },
    };
}
