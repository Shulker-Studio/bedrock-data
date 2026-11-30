/*
 * lib/recipes.js — 自 packages/ui/index.js 拆分而来，保持原有行为与导出不变。
 */
import { config } from "./config.js";

export function resolveRecipeIngredientId(rawId) {
    if (!rawId) return "";
    if (rawId.startsWith("#")) {
        return config.recipes?.tags?.[rawId]?.icon || rawId.slice(1);
    }
    return rawId;
}

export function getRecipeIngredientTitle(rawId) {
    if (!rawId) return "";
    if (rawId.startsWith("#")) {
        const t = config.recipes?.tags?.[rawId];
        return t ? `${t.zh_CN} (${rawId})` : rawId;
    }
    return config.itemNames?.[rawId] || rawId;
}

export function recipeToCraftingGrid(recipe) {
    const grid = {};
    if (!recipe) return grid;
    if (recipe.t === "shaped" && Array.isArray(recipe.p) && recipe.k) {
        for (let r = 0; r < Math.min(3, recipe.p.length); r++) {
            const row = recipe.p[r];
            for (let c = 0; c < Math.min(3, row.length); c++) {
                const ch = row[c];
                if (ch && ch !== " " && recipe.k[ch]) {
                    const raw = recipe.k[ch];
                    grid[r * 3 + c] = {
                        id: resolveRecipeIngredientId(raw),
                        title: getRecipeIngredientTitle(raw),
                    };
                }
            }
        }
    } else if (recipe.t === "shapeless" && Array.isArray(recipe.in)) {
        recipe.in.slice(0, 9).forEach((raw, idx) => {
            grid[idx] = {
                id: resolveRecipeIngredientId(raw),
                title: getRecipeIngredientTitle(raw),
            };
        });
    }
    return grid;
}
