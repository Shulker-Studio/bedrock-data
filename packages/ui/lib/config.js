/*
 * lib/config.js — 自 packages/ui/index.js 拆分而来，保持原有行为与导出不变。
 */

export const DEFAULT_CDN_BASE = "https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data";

export function inferDefaultBaseUrl() {
    try {
        const href = import.meta?.url;
        if (href && /^https?:\/\//i.test(href)) {
            const u = new URL(href);
            // If hosted on a CDN data branch (e.g. .../bedrock-data@data/sdk/ui.js), reuse its origin/dir.
            if (!u.pathname.includes("/shared/") && !u.pathname.includes("/src/")) {
                return u.href.replace(/\/[^/]*$/, "").replace(/\/sdk$/, "");
            }
        }
    } catch {}
    return DEFAULT_CDN_BASE;
}

export const config = {
    baseUrl: inferDefaultBaseUrl(),
    uiBaseUrl: "", // Defaults to baseUrl when empty; lets sites pin UI sprites to latest `data` while switching `ref`
    size: "64",
    imageDirs: { "48": "icons/48", "64": "icons/64", "128": "icons/128", "256": "icons/256" },
    resolveIndex: null, // Optional { blocks: Set<string>, entities: Set<string>, icons: Set<string> }
    effectAliases: {},
    effects: null,
    itemNames: {}, // Optional Record<string, string> for localized hover tooltips
    creativeCatalog: null, // Optional { construction, nature, equipment, items, search }
    recipes: null, // Optional Bedrock recipes.json bundle { tags, byOutput }
};

export const UI_CSS_VAR_FILES = {
    "--mc-slot-bg": "overlays/ui/cell_image.png",
    "--mc-slot-selected-bg": "overlays/ui/selected_hotbar_slot.png",
    "--mc-panel-bg": "overlays/ui/dialog_background_opaque.png",
    "--mc-glint-url": "overlays/glint.png",
    "--mc-banner-fabric": "overlays/banner/base.png",
    "--mc-empty-helmet": "overlays/ui/empty_armor_slot_helmet.png",
    "--mc-empty-chestplate": "overlays/ui/empty_armor_slot_chestplate.png",
    "--mc-empty-leggings": "overlays/ui/empty_armor_slot_leggings.png",
    "--mc-empty-boots": "overlays/ui/empty_armor_slot_boots.png",
    "--mc-empty-shield": "overlays/ui/empty_armor_slot_shield.png",
    "--mc-empty-trash": "overlays/ui/trash.png",
    "--mc-empty-template": "overlays/ui/empty_slot_template.png",
    "--mc-empty-armor-tool": "overlays/ui/empty_slot_armor_tool.png",
    "--mc-empty-ingot": "overlays/ui/empty_slot_ingot.png",
    "--mc-empty-lapis": "overlays/ui/empty_slot_lapis.png",
    "--mc-empty-blaze": "overlays/ui/empty_slot_blaze_powder.png",
    "--mc-empty-bottle": "overlays/ui/empty_slot_bottle.png",
    "--mc-empty-banner": "overlays/ui/empty_slot_banner.png",
    "--mc-empty-dye": "overlays/ui/empty_slot_dye.png",
    "--mc-empty-pattern": "overlays/ui/empty_slot_pattern.png",
    "--mc-empty-beacon-ingot": "overlays/ui/empty_slot_beacon_ingot.png",
    "--mc-xp-empty": "overlays/ui/experience_bar_empty.png",
    "--mc-xp-full": "overlays/ui/experience_bar_full.png",
    "--mc-effect-bg": "overlays/ui/effect_background.png",
    "--mc-effect-ambient-bg": "overlays/ui/effect_background_ambient.png",
    "--mc-close-btn": "overlays/ui/close_button.png",
    "--mc-close-icon": "overlays/ui/close_button.png",
    "--mc-tab-back": "overlays/ui/tab_top_back.png",
    "--mc-tab-front": "overlays/ui/tab_top_front.png",
    "--mc-group-plus": "overlays/ui/group_plus.png",
    "--mc-scroll-rail": "overlays/ui/scroll_rail.png",
    "--mc-scroll-handle": "overlays/ui/scroll_handle.png",
    "--mc-arrow-inactive": "overlays/ui/arrow_inactive.png",
    "--mc-arrow-active": "overlays/ui/arrow_active.png",
    "--mc-crossout": "overlays/ui/crossout.png",
    "--mc-flame-empty": "overlays/ui/furnace_flame_empty.png",
    "--mc-flame-full": "overlays/ui/furnace_flame_full.png",
    "--mc-plus-img": "overlays/ui/anvil_plus.png",
    "--mc-enchant-active": "overlays/ui/enchant_btn_active.png",
    "--mc-enchant-dark": "overlays/ui/enchant_btn_dark.png",
    "--mc-brew-fuel-empty": "overlays/ui/brewing_fuel_bar_empty.png",
    "--mc-brew-fuel-full": "overlays/ui/brewing_fuel_bar_full.png",
    "--mc-brew-arrow-empty": "overlays/ui/brewing_arrow_empty.png",
    "--mc-brew-arrow-full": "overlays/ui/brewing_arrow_full.png",
    "--mc-brew-bubbles-empty": "overlays/ui/brewing_bubbles_empty.png",
    "--mc-brew-bubbles-full": "overlays/ui/brewing_bubbles_full.png",
    "--mc-beacon-btn": "overlays/ui/beacon_btn.png",
    "--mc-beacon-btn-locked": "overlays/ui/beacon_btn_locked.png",
    "--mc-book-edge-left": "overlays/ui/book_edge_left.png",
    "--mc-book-edge-right": "overlays/ui/book_edge_right.png",
    "--mc-book-cover": "overlays/ui/book_cover.png",
};

export function getMcUiConfig() {
    return {
        ...config,
        effectiveUiBase: (config.uiBaseUrl || config.baseUrl).replace(/\/+$/, ""),
        effectiveBase: config.baseUrl.replace(/\/+$/, ""),
    };
}

export function syncUiCssVars(targetRoot = typeof document !== "undefined" ? document.documentElement : null) {
    if (!targetRoot) return;
    const uiBase = (config.uiBaseUrl || config.baseUrl).replace(/\/+$/, "");
    for (const [cssVar, rel] of Object.entries(UI_CSS_VAR_FILES)) {
        targetRoot.style.setProperty(cssVar, `url("${uiBase}/${rel}")`);
    }
}
