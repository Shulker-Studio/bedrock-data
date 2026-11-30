/**
 * Zero-dependency, Light DOM native Web Components for Minecraft Bedrock Classic UI.
 * Published alongside `mc-overlays.css`, `durability.js`, and `overlays/ui/` on the `data` branch.
 *
 * Components:
 *   <mc-slot>        Single inventory slot (icon, trim, glint, durability bar, stack count, banner, empty icon)
 *   <mc-grid>        N-column slot grid (declarative children or JSON/JS data binding)
 *   <mc-tooltip>     Authentic purple-bordered tooltip (inline or floating pointer-follow)
 *   <mc-text>        Bedrock `§` formatted text (also: formatMcText / parseMcFormat / stripMcFormat)
 *   <mc-inventory>   Survival / Split Creative / Full-width Creative inventory
 *   <mc-chest>       Single / Double / Ender / Shulker / Hopper / Dispenser container
 *   <mc-workstation> All 11 Bedrock workstations (Crafting, Furnace, Enchanting, Grindstone, Anvil,
 *                    Brewing, Cartography, Smithing, Beacon, Loom, Stonecutter)
 *   <mc-book>        Book & Quill (edit / sign) and Written Book (read) with interactive page turning
 *   <mc-hud>         Hearts, Absorption, Poison, Wither, Freeze, Armor, Hunger, Bubbles, XP bar, Effects
 *   <mc-hotbar-nav>  Protruding 9-slot global hotbar navigation dock
 */

import { calcDurability, getMaxDurability } from "./durability.js";

const DEFAULT_CDN_BASE = "https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data";

function inferDefaultBaseUrl() {
    try {
        const href = import.meta?.url;
        if (href && /^https?:\/\//i.test(href)) {
            const u = new URL(href);
            // If hosted on a CDN data branch (e.g. .../bedrock-data@data/mc-ui.js), reuse its origin/dir.
            if (!u.pathname.includes("/shared/") && !u.pathname.includes("/src/")) {
                return u.href.replace(/\/[^/]*$/, "");
            }
        }
    } catch {}
    return DEFAULT_CDN_BASE;
}

const config = {
    baseUrl: inferDefaultBaseUrl(),
    uiBaseUrl: "", // Defaults to baseUrl when empty; lets sites pin UI sprites to latest `data` while switching `ref`
    size: "64",
    imageDirs: { "48": "images_48", "64": "images_64", "128": "images_128", "256": "images_256" },
    resolveIndex: null, // Optional { blocks: Set<string>, entities: Set<string>, icons: Set<string> }
    effectAliases: {},
    effects: null,
    itemNames: {}, // Optional Record<string, string> for localized hover tooltips
    creativeCatalog: null, // Optional { construction, nature, equipment, items, search }
    recipes: null, // Optional Bedrock recipes.json bundle { tags, byOutput }
};

const mountedInstances = new Set();

const UI_CSS_VAR_FILES = {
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

export function configureMcUi(next = {}) {
    if (typeof next.baseUrl === "string" && next.baseUrl.trim()) {
        config.baseUrl = next.baseUrl.trim().replace(/\/+$/, "");
    }
    if (typeof next.uiBaseUrl === "string") {
        config.uiBaseUrl = next.uiBaseUrl.trim().replace(/\/+$/, "");
    }
    if (next.size !== undefined && next.size !== null) {
        config.size = String(next.size);
    }
    if (next.imageDirs && typeof next.imageDirs === "object") {
        config.imageDirs = { ...config.imageDirs, ...next.imageDirs };
    }
    if ("resolveIndex" in next) {
        config.resolveIndex = next.resolveIndex || null;
    }
    if (next.effectAliases && typeof next.effectAliases === "object") {
        config.effectAliases = { ...next.effectAliases };
    }
    if (Array.isArray(next.effects)) {
        config.effects = next.effects;
    }
    if (next.itemNames && typeof next.itemNames === "object") {
        config.itemNames = { ...config.itemNames, ...next.itemNames };
    }
    if (next.creativeCatalog && typeof next.creativeCatalog === "object") {
        config.creativeCatalog = next.creativeCatalog;
    } else if (Array.isArray(next.creativeItems)) {
        config.creativeCatalog = groupCreativeItems(next.creativeItems);
    }
    if (next.recipes && typeof next.recipes === "object") {
        config.recipes = next.recipes;
    }
    syncUiCssVars();
    for (const inst of mountedInstances) {
        if (typeof inst.render === "function") inst.render();
    }
    return getMcUiConfig();
}

export function escapeHtml(s) {
    return String(s ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

/**
 * Bedrock `§` formatting codes.
 * - 0-9 / a-f: classic 16 colors; g: Minecoin gold; h-v: trim material colors (BE 1.19.80+ / 1.21.50+ for `§v`)
 * - k / l / o / r: obfuscated / bold / italic / reset
 * Unlike Java Edition, Bedrock has no strikethrough/underline (`§m` / `§n` are material colors),
 * and a color code does NOT clear bold/italic/obfuscated — only `§r` does.
 */
export const MC_FORMAT_COLORS = Object.freeze({
    "0": { name: "black", zh: "黑色", hex: "#000000" },
    "1": { name: "dark_blue", zh: "深蓝色", hex: "#0000AA" },
    "2": { name: "dark_green", zh: "深绿色", hex: "#00AA00" },
    "3": { name: "dark_aqua", zh: "湖蓝色", hex: "#00AAAA" },
    "4": { name: "dark_red", zh: "深红色", hex: "#AA0000" },
    "5": { name: "dark_purple", zh: "紫色", hex: "#AA00AA" },
    "6": { name: "gold", zh: "金色", hex: "#FFAA00" },
    "7": { name: "gray", zh: "灰色", hex: "#AAAAAA" },
    "8": { name: "dark_gray", zh: "深灰色", hex: "#555555" },
    "9": { name: "blue", zh: "蓝色", hex: "#5555FF" },
    a: { name: "green", zh: "绿色", hex: "#55FF55" },
    b: { name: "aqua", zh: "天蓝色", hex: "#55FFFF" },
    c: { name: "red", zh: "红色", hex: "#FF5555" },
    d: { name: "light_purple", zh: "粉红色", hex: "#FF55FF" },
    e: { name: "yellow", zh: "黄色", hex: "#FFFF55" },
    f: { name: "white", zh: "白色", hex: "#FFFFFF" },
    g: { name: "minecoin_gold", zh: "硬币金", hex: "#DDD605", bedrockOnly: true },
    h: { name: "material_quartz", zh: "石英色", hex: "#E3D4D1", bedrockOnly: true },
    i: { name: "material_iron", zh: "铁色", hex: "#CECACA", bedrockOnly: true },
    j: { name: "material_netherite", zh: "下界合金色", hex: "#443A3B", bedrockOnly: true },
    m: { name: "material_redstone", zh: "红石色", hex: "#971607", bedrockOnly: true },
    n: { name: "material_copper", zh: "铜色", hex: "#B4684D", bedrockOnly: true },
    p: { name: "material_gold", zh: "金材料色", hex: "#DEB12D", bedrockOnly: true },
    q: { name: "material_emerald", zh: "绿宝石色", hex: "#47A036", bedrockOnly: true },
    s: { name: "material_diamond", zh: "钻石色", hex: "#2CBAA8", bedrockOnly: true },
    t: { name: "material_lapis", zh: "青金石色", hex: "#21497B", bedrockOnly: true },
    u: { name: "material_amethyst", zh: "紫水晶色", hex: "#9A5CC6", bedrockOnly: true },
    v: { name: "material_resin", zh: "树脂色", hex: "#EB7114", bedrockOnly: true },
});

export const MC_FORMAT_STYLES = Object.freeze({
    k: { name: "obfuscated", zh: "随机字符" },
    l: { name: "bold", zh: "粗体" },
    o: { name: "italic", zh: "斜体" },
    r: { name: "reset", zh: "重置" },
});

/** Minecraft text shadow = text color at 25% brightness (same rule on Bedrock & Java). */
export function mcShadowColor(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ""));
    if (!m) return "#3F3F3F";
    const n = parseInt(m[1], 16);
    const q = (v) => Math.floor(v / 4).toString(16).padStart(2, "0");
    return `#${q((n >> 16) & 255)}${q((n >> 8) & 255)}${q(n & 255)}`.toUpperCase();
}

/** Removes every `§x` pair (and dangling trailing `§`). */
export function stripMcFormat(text) {
    return String(text ?? "").replace(/§[\s\S]?/g, "");
}

/**
 * Parses Bedrock `§` text into styled runs:
 * `[{ text, color: "#RRGGBB" | null, bold, italic, obfuscated }]`.
 * `color: null` means "inherit the control's base color" (e.g. light button text turns white on hover).
 */
export function parseMcFormat(text) {
    const src = String(text ?? "");
    const runs = [];
    let st = { color: null, bold: false, italic: false, obfuscated: false };
    let buf = "";
    const flush = () => {
        if (buf) runs.push({ text: buf, ...st });
        buf = "";
    };
    for (let i = 0; i < src.length; i++) {
        const ch = src[i];
        if (ch === "§" && i + 1 < src.length) {
            const code = src[i + 1].toLowerCase();
            const color = MC_FORMAT_COLORS[code];
            if (color || MC_FORMAT_STYLES[code]) {
                flush();
                if (color) st = { ...st, color: color.hex };
                else if (code === "l") st = { ...st, bold: true };
                else if (code === "o") st = { ...st, italic: true };
                else if (code === "k") st = { ...st, obfuscated: true };
                else if (code === "r") st = { color: null, bold: false, italic: false, obfuscated: false };
                i++;
                continue;
            }
            // Unknown codes are swallowed by the game renderer as well
            i++;
            continue;
        }
        if (ch === "§") continue;
        buf += ch;
    }
    flush();
    return runs;
}

/**
 * Mojang `default8.png` / `ascii.png` (CP437) character-width buckets (1..8 px).
 * Vanilla `§k` only swaps glyphs within the same pixel width — never generating random CJK kanji.
 */
const OBFUSCATE_BUCKETS = Object.freeze({
    1: "!',.:;i|¡",
    2: "`lí",
    3: "\"()*I[]t{}",
    4: "<>fkªº▌⌡°ⁿ²",
    5: "#$%&+-/0123456789=?ABCDEFGHJKLMNOPQRSTUVWXYZ\\^_abcdeghjmnopqrsuvwxyzÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥ƒáóúñÑ¿¬½¼│┤╡╕╛┐┘∈±≥≤÷∙■",
    6: "@~«»≡≈√",
    7: "░╢╖╣║╗╝╜∅⌠",
    8: "░▒▓└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┌█▄▌▐▀",
});

const OBFUSCATE_WIDTH_MAP = (() => {
    const map = new Map();
    for (const [w, chars] of Object.entries(OBFUSCATE_BUCKETS)) {
        const width = Number(w);
        for (const ch of chars) {
            if (!map.has(ch)) map.set(ch, width);
        }
    }
    return map;
})();

function getObfuscateWidth(ch) {
    const known = OBFUSCATE_WIDTH_MAP.get(ch);
    if (known) return known;
    const cp = ch.codePointAt(0) || 0;
    // Full-width / CJK ideographs, kana, hangul, full-width punctuation
    if (
        (cp >= 0x1100 && cp <= 0x11ff) ||
        (cp >= 0x2e80 && cp <= 0xa4cf) ||
        (cp >= 0xac00 && cp <= 0xd7af) ||
        (cp >= 0xf900 && cp <= 0xfaff) ||
        (cp >= 0xfe30 && cp <= 0xfe6f) ||
        (cp >= 0xff00 && cp <= 0xff60) ||
        (cp >= 0xffe0 && cp <= 0xffe6)
    ) {
        return 8;
    }
    return 5;
}

function randomObfuscateGlyph(width) {
    const pool = OBFUSCATE_BUCKETS[width] || OBFUSCATE_BUCKETS[5];
    return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Renders Bedrock `§` text to safe HTML spans. Wrap the result in an element with class
 * `mc-text` (add `mc-text-shadow` for HUD/chat/tooltip style drop shadow).
 */
export function formatMcText(text) {
    return parseMcFormat(text)
        .map((r) => {
            const cls = ["mc-fmt"];
            if (r.bold) cls.push("mc-fmt-l");
            if (r.italic) cls.push("mc-fmt-o");
            if (r.obfuscated) cls.push("mc-fmt-k");
            const style = r.color ? ` style="color:${r.color};--mc-fmt-shadow:${mcShadowColor(r.color)}"` : "";
            if (r.obfuscated) {
                const body = Array.from(r.text)
                    .map((ch) => {
                        if (ch === "\n" || ch === "\r" || ch === " " || ch === "\t") return ch;
                        const w = getObfuscateWidth(ch);
                        return `<span class="mc-k-ch mc-kw-${w}" data-mc-kw="${w}">${escapeHtml(randomObfuscateGlyph(w))}</span>`;
                    })
                    .join("");
                return `<span class="${cls.join(" ")}"${style} data-mc-k="1">${body}</span>`;
            }
            const body = escapeHtml(r.text);
            return `<span class="${cls.join(" ")}"${style}>${body}</span>`;
        })
        .join("");
}

let obfuscateTimer = 0;

/** Starts one shared ~28 fps timer that scrambles every `.mc-k-ch` glyph on the page (Bedrock `§k`). */
export function startMcObfuscation() {
    if (obfuscateTimer || typeof document === "undefined") return;
    obfuscateTimer = window.setInterval(() => {
        const glyphs = document.querySelectorAll(".mc-k-ch[data-mc-kw]");
        for (const el of glyphs) {
            const w = Number(el.getAttribute("data-mc-kw")) || 5;
            el.textContent = randomObfuscateGlyph(w);
        }
    }, 35);
}

function fmtOrEscape(s) {
    const str = String(s ?? "");
    if (!str.includes("§")) return escapeHtml(str);
    if (str.includes("§k") || str.includes("§K")) startMcObfuscation();
    return formatMcText(str);
}

function parseJsonAttr(raw, fallback = null) {
    if (!raw) return fallback;
    try {
        return JSON.parse(raw);
    } catch {
        return fallback;
    }
}

export function resolveItemIconUrl(itemId, size = config.size, category = "item") {
    const clean = String(itemId || "").trim().replace(/^minecraft:/, "");
    if (!clean) return "";
    const base = config.baseUrl.replace(/\/+$/, "");
    const sz = String(size || config.size || "64");
    const dir = config.imageDirs?.[sz] || `images_${sz}`;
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
export function bindPixelScrollbar(scrollEl, railEl) {
    if (!scrollEl || !railEl) return () => {};
    railEl.classList.add("interactive");

    const updateThumb = () => {
        const sh = scrollEl.scrollHeight;
        const ch = scrollEl.clientHeight;
        if (sh <= ch + 1) {
            railEl.style.setProperty("--mc-scroll-top", "0%");
            railEl.style.setProperty("--mc-scroll-thumb", "100%");
            return;
        }
        const thumbPct = Math.max(12, Math.min(92, (ch / sh) * 100));
        const maxTop = 100 - thumbPct;
        const ratio = scrollEl.scrollTop / (sh - ch);
        railEl.style.setProperty("--mc-scroll-thumb", `${thumbPct.toFixed(2)}%`);
        railEl.style.setProperty("--mc-scroll-top", `${(ratio * maxTop).toFixed(2)}%`);
    };

    const scrollToClientY = (clientY) => {
        const rect = railEl.getBoundingClientRect();
        if (rect.height <= 0) return;
        const thumbPct = parseFloat(railEl.style.getPropertyValue("--mc-scroll-thumb")) || 25;
        const thumbPx = (thumbPct / 100) * rect.height;
        const trackPx = Math.max(1, rect.height - thumbPx);
        const rel = Math.max(0, Math.min(1, (clientY - rect.top - thumbPx / 2) / trackPx));
        scrollEl.scrollTop = rel * Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
    };

    let dragging = false;
    const onPointerDown = (e) => {
        e.preventDefault();
        dragging = true;
        railEl.classList.add("dragging");
        if (railEl.setPointerCapture) railEl.setPointerCapture(e.pointerId);
        scrollToClientY(e.clientY);
    };
    const onPointerMove = (e) => {
        if (!dragging) return;
        scrollToClientY(e.clientY);
    };
    const onPointerUp = () => {
        dragging = false;
        railEl.classList.remove("dragging");
    };

    scrollEl.addEventListener("scroll", updateThumb, { passive: true });
    railEl.addEventListener("pointerdown", onPointerDown);
    railEl.addEventListener("pointermove", onPointerMove);
    railEl.addEventListener("pointerup", onPointerUp);
    railEl.addEventListener("pointercancel", onPointerUp);
    requestAnimationFrame(updateThumb);
    return updateThumb;
}

// ============================================================================
// Bundle Weight / Capacity & Stack Size Helpers (Minecraft 1.21.2+ Rules)
// ============================================================================
const STACK_16_IDS = new Set([
    "ender_pearl", "egg", "snowball", "honey_bottle", "bucket", "armor_stand", "banner",
]);
const STACK_1_RE = /(?:^|_)(?:sword|pickaxe|axe|shovel|hoe|spear|helmet|chestplate|leggings|boots|bow|crossbow|trident|mace|shield|elytra|totem_of_undying|potion|shulker_box|bed|boat|raft|minecart|bucket|horse_armor|wolf_armor|saddle|shears|flint_and_steel|fishing_rod|carrot_on_a_stick|warped_fungus_on_a_stick|spyglass|brush|goat_horn|music_disc|enchanted_book|writable_book|written_book|bundle)$/;
const STACK_16_RE = /(?:^|_)(?:sign|hanging_sign|banner)$/;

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

function cloneSpec(spec) {
    if (!spec) return null;
    return {
        ...spec,
        customBar: spec.customBar ? { ...spec.customBar } : undefined,
        banner: spec.banner ? { ...spec.banner, layers: Array.isArray(spec.banner.layers) ? spec.banner.layers.map((l) => ({ ...l })) : [] } : undefined,
        bundleItems: Array.isArray(spec.bundleItems) ? spec.bundleItems.map((b) => cloneSpec(b)) : undefined,
    };
}

function isSameStackable(a, b) {
    if (!a || !b) return false;
    const idA = a.id || a.item || "";
    const idB = b.id || b.item || "";
    if (!idA || idA !== idB) return false;
    if (getMaxStackSize(idA) <= 1) return false;
    if (Boolean(a.enchanted) !== Boolean(b.enchanted)) return false;
    if ((a.trim || "") !== (b.trim || "")) return false;
    if ((Number(a.damage) || 0) !== (Number(b.damage) || 0)) return false;
    return true;
}

// Active slot capture during render() so every container slot auto-hydrates for live interaction
let _activeSlotCapture = null;
function beginSlotCapture(zoneDefault = "container") {
    _activeSlotCapture = { specs: [], zoneDefault };
}
function endSlotCapture() {
    const res = _activeSlotCapture ? _activeSlotCapture.specs : [];
    _activeSlotCapture = null;
    return res;
}

const DEFAULT_ITEM_LABELS = {
    netherite_sword: "下界合金剑", netherite_pickaxe: "下界合金镐", netherite_axe: "下界合金斧",
    netherite_helmet: "下界合金头盔", netherite_chestplate: "下界合金胸甲", netherite_leggings: "下界合金护腿", netherite_boots: "下界合金靴子",
    diamond_sword: "钻石剑", diamond_pickaxe: "钻石镐", diamond: "钻石", diamond_block: "钻石块",
    emerald: "绿宝石", emerald_block: "绿宝石块", iron_ingot: "铁锭", iron_block: "铁块", gold_ingot: "金锭", gold_block: "金块",
    netherite_ingot: "下界合金锭", netherite_block: "下界合金块", copper_block: "铜块", coal: "煤炭", raw_iron: "粗铁",
    bow: "弓", arrow: "箭", torch: "火把", cobblestone: "圆石", oak_planks: "橡木木板", oak_log: "橡木原木",
    stick: "木棍", golden_carrot: "金胡萝卜", golden_apple: "金苹果", enchanted_golden_apple: "附魔金苹果",
    water_bucket: "水桶", firework_rocket: "焰火火箭", ender_pearl: "末影珍珠", ender_chest: "末影箱",
    crafting_table: "工作台", furnace: "熔炉", enchanting_table: "附魔台", grindstone: "砂轮", anvil: "铁砧",
    brewing_stand: "酿造台", cartography_table: "制图台", smithing_table: "锻造台", beacon: "信标", loom: "织布机",
    shield: "盾牌", elytra: "鞘翅", mace: "重锤", totem_of_undying: "不死图腾", enchanted_book: "附魔书",
    bundle: "收纳袋", blue_bundle: "蓝色收纳袋", red_bundle: "红色收纳袋", undyed_shulker_box: "潜影盒",
    red_shulker_box: "红色潜影盒", blue_shulker_box: "蓝色潜影盒", lime_shulker_box: "黄绿色潜影盒",
    purple_shulker_box: "紫色潜影盒", cyan_shulker_box: "青色潜影盒", yellow_shulker_box: "黄色潜影盒", black_shulker_box: "黑色潜影盒",
    blaze_powder: "烈焰粉", nether_wart: "下界疣", potion_healing: "治疗药水", filled_map: "地图", glass_pane: "玻璃板",
    redstone: "红石粉", repeater: "红石中继器", comparator: "红石比较器", observer: "侦测器", sticky_piston: "黏性活塞",
    hopper: "漏斗", slime: "黏液块", honey_block: "蜂蜜块", target: "标靶", tnt: "TNT", fire_charge: "火焰弹",
    nether_star: "下界之星", experience_bottle: "附魔之瓶", iron_pickaxe: "铁镐",
};

function getDisplayItemName(spec) {
    if (!spec) return "";
    const id = String(spec.id || spec.item || "").replace(/^minecraft:/, "");
    return spec.title || spec.label || config.itemNames?.[id] || DEFAULT_ITEM_LABELS[id] || id;
}

export function buildSlotInnerHtml(spec) {
    if (!spec) return "";

    // Mini banner slot (e.g. Banner Studio hotbar nav icon or Loom preview)
    if (spec.banner) {
        const baseColor = spec.banner.baseHex || "#B02E26";
        const layers = Array.isArray(spec.banner.layers) ? spec.banner.layers : [];
        const width = spec.banner.width || "14px";
        const layersHtml = layers
            .map((ly) => {
                const maskUrl = ly.maskUrl || resolveBannerAssetUrl(`${encodeURIComponent(ly.pattern)}.png`);
                return `<i style="--mc-layer-color:${escapeHtml(ly.colorHex || ly.color || "#FED83D")};--mc-layer-mask:url('${maskUrl}')"></i>`;
            })
            .join("");
        return `<span class="mc-banner${spec.enchanted ? " enchanted" : ""}" style="--mc-banner-width:${escapeHtml(width)};--mc-banner-base:${escapeHtml(baseColor)};--mc-banner-fabric:url('${resolveBannerAssetUrl("base.png")}');--mc-glint-url:url('${resolveGlintUrl()}')">${layersHtml}</span>`;
    }

    const itemId = spec.id || spec.item;
    const iconSrc = spec.iconSrc || (itemId ? resolveItemIconUrl(itemId, spec.size || "64", spec.category || "item") : "");
    if (!iconSrc) return "";

    let barStyle = "";
    let isBundleBar = false;
    if (itemId && isBundleId(itemId) && Array.isArray(spec.bundleItems) && spec.bundleItems.length > 0) {
        const used = getBundleUsedWeight(spec);
        const pct = Math.min(100, Math.max(8, Math.round((used / 64) * 100)));
        const col = used >= 64 ? "#F66A5A" : "#6C8CFF";
        barStyle = `--mc-durability-pct:${pct}%;--mc-durability-color:${col}`;
        isBundleBar = true;
    } else if (spec.customBar && spec.customBar.pct) {
        barStyle = `--mc-durability-pct:${spec.customBar.pct};--mc-durability-color:${spec.customBar.color || "#00FF00"}`;
    } else if (spec.damage !== undefined && spec.damage !== null && spec.damage !== "" && Number(spec.damage) > 0 && itemId) {
        const dur = calcDurability(itemId, Number(spec.damage), {
            mode: "damage",
            unbreaking: Number(spec.unbreaking) || 0,
        });
        if (dur && dur.showBar) barStyle = dur.cssStyle;
    }

    const trimUrl = spec.trimSrc || (spec.trim ? resolveTrimOverlayUrl(spec.trim) : "");
    const countNum = Number(spec.count);
    const countHtml = Number.isFinite(countNum) && countNum > 1 ? `<span class="mc-count">${countNum}</span>` : "";
    const groupHtml = spec.groupPlus ? `<span class="mc-slot-group-plus"></span>` : "";

    return `<span class="mc-icon${spec.enchanted ? " enchanted" : ""}" style="--mc-icon:url('${iconSrc}');--mc-glint-url:url('${resolveGlintUrl()}')">
        <img src="${iconSrc}" alt="${escapeHtml(spec.alt || itemId || "")}" loading="lazy" />
        ${trimUrl ? `<img class="mc-trim" src="${trimUrl}" alt="" loading="lazy" />` : ""}
        ${barStyle ? `<span class="mc-durability${isBundleBar ? " mc-bundle-bar" : ""}" style="${barStyle}"></span>` : ""}
        ${countHtml}
    </span>${groupHtml}`;
}

export function buildSlotHtml(spec = null, extraAttrs = "") {
    let captureAttr = "";
    let suppressTitle = Boolean(spec?.suppressNativeTitle);
    if (_activeSlotCapture) {
        const slotKey = _activeSlotCapture.specs.length;
        const zoneMatch = extraAttrs.match(/data-mc-slot-zone="([^"]+)"/);
        const zone = zoneMatch ? zoneMatch[1] : _activeSlotCapture.zoneDefault;
        const hasItem = Boolean(spec && (spec.id || spec.item || spec.iconSrc || spec.banner));
        _activeSlotCapture.specs.push({
            key: slotKey,
            zone,
            infinite: zone === "catalog",
            emptyClass: spec?.emptyClass || (spec?.empty ? `empty-${spec.empty}` : ""),
            emptyTitle: (!hasItem && spec?.title) ? spec.title : "",
            item: hasItem ? cloneSpec(spec) : null,
        });
        captureAttr = `data-mc-slot-key="${slotKey}"`;
        suppressTitle = true; // Use custom purple <mc-tooltip> instead of browser native title
    }

    const mergedAttrs = [captureAttr, extraAttrs].filter(Boolean).join(" ");

    if (!spec || (!spec.id && !spec.item && !spec.iconSrc && !spec.banner)) {
        const cls = [
            "mc-slot",
            spec?.emptyClass || (spec?.empty ? `empty-${spec.empty}` : ""),
            spec?.selected ? "selected" : "",
            spec?.active ? "mc-slot-active" : "",
            spec?.highlight ? "mc-slot-highlight" : "",
            spec?.large ? "mc-slot-lg" : "",
            spec?.interactive ? "mc-slot-interactive" : "",
        ].filter(Boolean).join(" ");
        const title = spec?.title && !suppressTitle ? ` title="${escapeHtml(spec.title)}"` : "";
        return `<span class="${cls}"${title}${mergedAttrs ? " " + mergedAttrs : ""}></span>`;
    }
    const cls = [
        "mc-slot",
        spec.selected ? "selected" : "",
        spec.active ? "mc-slot-active" : "",
        spec.highlight ? "mc-slot-highlight" : "",
        spec.large ? "mc-slot-lg" : "",
        spec.interactive ? "mc-slot-interactive" : "",
    ].filter(Boolean).join(" ");
    const title = spec.title || spec.label || spec.id || spec.item || "";
    const titleAttr = title && !suppressTitle ? ` title="${escapeHtml(title)}"` : "";
    const inner = buildSlotInnerHtml(spec);
    if (spec.href) {
        return `<span class="${cls}"${titleAttr}${mergedAttrs ? " " + mergedAttrs : ""}><a class="mc-slot-link" href="${escapeHtml(spec.href)}">${inner}</a></span>`;
    }
    return `<span class="${cls}"${titleAttr}${mergedAttrs ? " " + mergedAttrs : ""}>${inner}</span>`;
}

export function buildGridHtml(cols, total, items = {}, extraSlotFn = null) {
    const isArr = Array.isArray(items);
    let cells = "";
    for (let i = 0; i < total; i++) {
        const item = isArr ? items[i] : items?.[i];
        const extra = extraSlotFn ? extraSlotFn(item || null, i) : "";
        cells += buildSlotHtml(item || null, extra);
    }
    return `<div class="mc-grid" style="--mc-cols:${cols}">${cells}</div>`;
}

// Shared realistic sample inventories for instant zero-config declarative demos
const SAMPLE_HOTBAR = {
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

const SAMPLE_BUNDLE_PARTIAL = {
    id: "bundle",
    title: "收纳袋",
    bundleItems: [
        { id: "diamond", count: 8 },
        { id: "ender_pearl", count: 4 },
        { id: "golden_apple", count: 6 },
        { id: "torch", count: 16 },
    ],
};

const SAMPLE_BUNDLE_FULL = {
    id: "blue_bundle",
    title: "蓝色收纳袋",
    bundleItems: [
        { id: "emerald", count: 24 },
        { id: "iron_ingot", count: 20 },
        { id: "gold_ingot", count: 12 },
        { id: "netherite_ingot", count: 8 },
    ],
};

const SAMPLE_INV = {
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

const WS_INV_ITEMS = {
    0: { id: "crafting_table", count: 64 },
    1: cloneSpec(SAMPLE_BUNDLE_PARTIAL),
    2: { id: "oak_planks", count: 64 },
    12: cloneSpec(SAMPLE_BUNDLE_FULL),
};

const WS_HOTBAR_ITEMS = {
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
export const CREATIVE_CATEGORIES = [
    { id: "construction", title: "建筑", en: "Construction", icon: "tab_construction", itemIcon: "brick_block" },
    { id: "nature", title: "自然", en: "Nature", icon: "tab_nature", itemIcon: "grass_block" },
    { id: "equipment", title: "装备", en: "Equipment", icon: "tab_equipment", itemIcon: "diamond_sword" },
    { id: "items", title: "物品", en: "Items", icon: "tab_items", itemIcon: "red_bed" },
];

const CREATIVE_EQUIPMENT_EXACT = new Set([
    "bow", "crossbow", "trident", "mace", "shield", "elytra", "turtle_helmet", "wolf_armor",
    "saddle", "totem_of_undying", "flint_and_steel", "shears", "fishing_rod", "brush", "spyglass",
    "lead", "clock", "compass", "recovery_compass", "carrot_on_a_stick", "warped_fungus_on_a_stick",
    "goat_horn", "wind_charge", "fire_charge", "snowball", "ender_pearl", "ender_eye", "bundle",
    "arrow", "spectral_arrow", "tipped_arrow", "potion", "splash_potion", "lingering_potion",
    "experience_bottle", "enchanted_book", "firework_rocket", "firework_star",
]);

const CREATIVE_EQUIPMENT_RE = /(?:^|_)(?:sword|pickaxe|axe|shovel|hoe|spear|helmet|chestplate|leggings|boots|horse_armor|nautilus_armor|harness|bundle)$|^(?:potion|splash_potion|lingering_potion|arrow)_/;

const CREATIVE_NATURE_EXACT = new Set([
    "grass_block", "dirt", "coarse_dirt", "rooted_dirt", "podzol", "mycelium", "grass_path",
    "dirt_with_roots", "mud", "muddy_mangrove_roots", "clay", "gravel", "sand", "red_sand",
    "snow", "snow_layer", "ice", "packed_ice", "blue_ice", "frosted_ice",
    "stone", "granite", "diorite", "andesite", "deepslate", "calcite", "tuff",
    "dripstone_block", "pointed_dripstone", "netherrack", "crimson_nylium", "warped_nylium",
    "soul_sand", "soul_soil", "basalt", "blackstone", "end_stone", "obsidian", "crying_obsidian",
    "bedrock", "magma", "glowstone", "shroomlight", "amethyst_block", "budding_amethyst",
    "amethyst_cluster", "moss_block", "moss_carpet", "sponge", "wet_sponge",
    "honey_block", "honeycomb_block", "slime", "ochre_froglight", "verdant_froglight",
    "pearlescent_froglight", "frog_spawn", "dried_kelp_block", "hay_block", "bone_block",
    "nether_wart_block", "warped_wart_block", "resin_block", "resin_clump", "cobweb",
    "bamboo_block", "stripped_bamboo_block", "mangrove_roots", "pale_hanging_moss",
    "creaking_heart", "sniffer_egg", "turtle_egg", "dragon_egg", "bee_nest", "monster_egg",
    "dandelion", "golden_dandelion", "poppy", "blue_orchid", "allium", "azure_bluet", "oxeye_daisy", "cornflower",
    "lily_of_the_valley", "wither_rose", "torchflower", "sunflower", "lilac", "rose_bush", "peony",
    "pink_petals", "wildflowers", "eyeblossom", "open_eyeblossom", "closed_eyeblossom",
    "cactus", "cactus_flower", "bamboo", "sugar_cane", "kelp", "seagrass", "sea_pickle",
    "waterlily", "lily_pad", "vine", "glow_lichen", "hanging_roots", "weeping_vines",
    "twisting_vines", "big_dripleaf", "small_dripleaf", "spore_blossom", "deadbush",
    "short_grass", "tall_grass", "fern", "large_fern", "leaf_litter", "bush", "firefly_bush",
    "short_dry_grass", "tall_dry_grass", "crimson_roots", "warped_roots", "nether_sprouts",
    "crimson_fungus", "warped_fungus", "wheat", "nether_wart", "cocoa_beans", "pumpkin",
    "carved_pumpkin", "lit_pumpkin", "melon_block", "sweet_berries", "glow_berries",
    "apple", "golden_apple", "enchanted_golden_apple", "melon_slice", "glistering_melon_slice",
    "carrot", "golden_carrot", "potato", "baked_potato", "poisonous_potato", "beetroot",
    "beetroot_soup", "mushroom_stew", "rabbit_stew", "suspicious_stew", "bread", "cookie", "cake",
    "pumpkin_pie", "beef", "cooked_beef", "porkchop", "cooked_porkchop", "chicken", "cooked_chicken",
    "mutton", "cooked_mutton", "rabbit", "cooked_rabbit", "cod", "cooked_cod", "salmon",
    "cooked_salmon", "tropical_fish", "pufferfish", "dried_kelp", "rotten_flesh", "spider_eye",
    "honey_bottle", "milk_bucket", "egg", "blue_egg", "brown_egg", "chorus_fruit",
    "popped_chorus_fruit", "chorus_flower", "chorus_plant", "ancient_debris", "gilded_blackstone",
    "farmland", "powder_snow", "red_flower", "yellow_flower", "double_plant",
]);

const CREATIVE_NATURE_RE = /(?:^|_)(?:log|wood|stem|hyphae|leaves|sapling|propagule|ore|spawn_egg|seeds|tulip|mushroom|mushroom_block|coral|coral_block|coral_fan|amethyst_bud)$|^(?:azalea|flowering_azalea|suspicious_|infested_|pale_moss|sculk|cave_vines|pitcher_|torchflower|raw_[a-z]+_block$)/;

const CREATIVE_ITEMS_EXACT = new Set([
    "crafting_table", "furnace", "blast_furnace", "smoker", "anvil", "chipped_anvil", "damaged_anvil",
    "enchanting_table", "brewing_stand", "beacon", "conduit", "loom", "stonecutter_block", "stonecutter",
    "grindstone", "smithing_table", "cartography_table", "fletching_table", "composter", "lectern",
    "cauldron", "bell", "campfire", "soul_campfire", "bookshelf", "chiseled_bookshelf", "jukebox",
    "noteblock", "decorated_pot", "flower_pot", "armor_stand", "painting", "frame", "glow_frame",
    "chest", "trapped_chest", "ender_chest", "barrel", "respawn_anchor", "end_rod", "lightning_rod",
    "end_crystal", "tnt", "beehive", "lodestone", "trial_spawner", "vault", "crafter", "dried_ghast",
    "redstone", "repeater", "comparator", "observer", "piston", "sticky_piston", "dispenser",
    "dropper", "hopper", "lever", "tripwire_hook", "daylight_detector", "target", "banner",
    "command_block", "chain_command_block", "repeating_command_block", "structure_block",
    "structure_void", "jigsaw", "barrier", "deny", "allow", "border_block",
]);

const CREATIVE_ITEMS_RE = /(?:^|_)(?:shulker_box|bed|sign|hanging_sign|shelf|candle|lantern|torch|button|pressure_plate|rail|minecart|boat|chest_boat|raft|chest_raft|dye|music_disc|smithing_template|pottery_sherd|banner_pattern|skull|head|bucket|nugget|ingot|shard|dust|powder|rod|feather|leather|hide|bone|string|slime_ball|magma_cream|tear|pearl|eye|star|heart|shell|scale|scute|horn|fang|claw|membrane|ink_sac|glow_ink_sac|wax|honeycomb|resin_brick|brick|netherbrick|coal|charcoal|diamond|emerald|quartz|flint|clay_ball|paper|book|map|bowl|bottle|stick|sugar|wheat|fermented_spider_eye|blaze_rod|breeze_rod|heavy_core|trial_key|key|copper_golem_statue)$|^(?:element_|compound_|chemistry_|light_block_|hard_)/;

const CREATIVE_CONSTRUCTION_EXACT = new Set([
    "cobblestone", "mossy_cobblestone", "glass", "glass_pane", "tinted_glass", "hardened_clay",
    "sandstone", "red_sandstone", "brick_block", "nether_brick", "red_nether_brick", "end_bricks",
    "purpur_block", "quartz_block", "prismarine", "prismarine_bricks", "dark_prismarine",
    "sea_lantern", "redstone_lamp", "iron_bars", "chain", "ladder", "scaffolding", "bamboo_mosaic",
    "packed_mud", "mud_bricks", "reinforced_deepslate", "iron_block", "gold_block", "diamond_block",
    "emerald_block", "lapis_block", "coal_block", "redstone_block", "netherite_block", "copper_block",
    "resin_bricks", "bamboo_planks", "iron_door", "wooden_door", "iron_trapdoor", "trapdoor",
    "fence_gate", "cobblestone_wall",
]);

const CREATIVE_CONSTRUCTION_RE = /(?:^|_)(?:planks|stairs|slab|wall|fence|fence_gate|door|trapdoor|bricks|tiles|pillar|wool|carpet|terracotta|concrete|concrete_powder|glass|glass_pane|grate|bulb|bars|chain|mosaic|copper|stone_bricks|blackstone|sandstone|quartz|prismarine|purpur|deepslate|tuff|granite|diorite|andesite|basalt)$|^(?:polished_|cut_|chiseled_|smooth_|cracked_|mossy_|cobbled_|waxed_|exposed_|weathered_|oxidized_)/;

export function classifyCreativeCategory(itemId) {
    const id = String(itemId || "").trim().replace(/^minecraft:/, "").toLowerCase();
    if (!id) return "items";
    if (CREATIVE_EQUIPMENT_EXACT.has(id) || CREATIVE_EQUIPMENT_RE.test(id)) return "equipment";
    if (CREATIVE_ITEMS_EXACT.has(id)) return "items";
    if (CREATIVE_NATURE_EXACT.has(id)) return "nature";
    if (CREATIVE_ITEMS_RE.test(id)) return "items";
    if (CREATIVE_CONSTRUCTION_EXACT.has(id) || CREATIVE_CONSTRUCTION_RE.test(id)) return "construction";
    if (CREATIVE_NATURE_RE.test(id)) return "nature";
    return "items";
}

export function groupCreativeItems(itemIds) {
    const groups = { construction: [], nature: [], equipment: [], items: [], search: [] };
    const seen = new Set();
    for (const raw of itemIds || []) {
        const id = String(raw || "").trim().replace(/^minecraft:/, "");
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const cat = classifyCreativeCategory(id);
        groups[cat].push(id);
        groups.search.push(id);
    }
    return groups;
}

function resolveRecipeIngredientId(rawId) {
    if (!rawId) return "";
    if (rawId.startsWith("#")) {
        return config.recipes?.tags?.[rawId]?.icon || rawId.slice(1);
    }
    return rawId;
}

function getRecipeIngredientTitle(rawId) {
    if (!rawId) return "";
    if (rawId.startsWith("#")) {
        const t = config.recipes?.tags?.[rawId];
        return t ? `${t.zh_CN} (${rawId})` : rawId;
    }
    return config.itemNames?.[rawId] || rawId;
}

function recipeToCraftingGrid(recipe) {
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

const DEFAULT_CREATIVE_TABS = [
    { id: "construction", title: "建筑", icon: "tab_construction", grouped: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 13, 14, 19, 21], items: ["oak_planks", "cobblestone_wall", "oak_fence", "fence_gate", "stone_stairs", "wooden_door", "trapdoor", "iron_bars", "glass", "glass_pane", "ladder", "scaffolding", "brick_block", "smooth_stone_slab", "stone_bricks", "cobblestone", "mossy_cobblestone", "deepslate", "sandstone", "obsidian", "dried_kelp_block", "copper_block", "iron_block", "gold_block", "emerald_block", "diamond_block", "lapis_block", "raw_copper_block", "raw_iron_block", "glowstone", "quartz_block", "chiseled_quartz_block", "quartz_pillar", "smooth_quartz", "white_concrete", "prismarine", "prismarine_bricks", "dark_prismarine", "slime", "honey_block", "honeycomb_block", "magma", "hay_block", "bone_block", "red_sandstone", "chiseled_red_sandstone", "nether_brick", "red_nether_brick", "chiseled_nether_bricks"] },
    { id: "equipment", title: "装备", icon: "tab_equipment", grouped: [0, 1, 2, 3, 4, 5, 14, 15, 16, 17], items: ["netherite_helmet", "netherite_chestplate", "netherite_leggings", "netherite_boots", "netherite_sword", "netherite_pickaxe", "netherite_axe", "netherite_shovel", "netherite_hoe", "netherite_spear", "mace", "trident", "bow", "crossbow", "shield", "elytra", "turtle_helmet", "diamond_sword", "diamond_pickaxe", "diamond_axe", "diamond_shovel", "diamond_hoe", "diamond_spear", "copper_sword", "copper_pickaxe", "copper_spear", "iron_sword", "iron_pickaxe", "flint_and_steel", "shears", "fishing_rod", "brush", "spyglass", "wolf_armor", "saddle", "totem_of_undying", "arrow", "firework_rocket", "golden_apple", "enchanted_golden_apple", "potion_healing", "splash_potion_healing", "lingering_potion_healing", "experience_bottle", "lead", "name_tag", "compass", "clock", "recovery_compass"] },
    { id: "items", title: "物品", icon: "tab_items", grouped: [0, 1, 2, 3, 7, 8, 9, 10], items: ["red_bed", "water_bucket", "lava_bucket", "milk_bucket", "crafting_table", "furnace", "blast_furnace", "smoker", "anvil", "enchanting_table", "brewing_stand", "smithing_table", "loom", "cartography_table", "grindstone", "stonecutter", "chest", "ender_chest", "undyed_shulker_box", "barrel", "hopper", "dispenser", "dropper", "observer", "piston", "sticky_piston", "beacon", "conduit", "jukebox", "bell", "torch", "lantern", "soul_lantern", "campfire", "bookshelf", "tnt", "coal", "iron_ingot", "copper_ingot", "gold_ingot", "diamond", "emerald", "netherite_ingot", "lapis_lazuli", "redstone", "amethyst_shard", "ender_pearl", "ender_eye", "nether_star"] },
    { id: "nature", title: "自然", icon: "tab_nature", grouped: [0, 1, 2, 3, 7, 8, 9, 14, 15], items: ["grass_block", "dirt", "podzol", "mycelium", "sand", "red_sand", "gravel", "oak_log", "spruce_log", "birch_log", "cherry_log", "oak_leaves", "cherry_leaves", "oak_sapling", "cherry_sapling", "poppy", "dandelion", "blue_orchid", "sunflower", "wheat", "carrot", "potato", "beetroot", "pumpkin", "carved_pumpkin", "melon_block", "cactus", "sugar_cane", "bamboo", "kelp", "moss_block", "sculk", "amethyst_cluster", "ice", "packed_ice", "blue_ice", "snow", "clay", "bee_nest", "brown_mushroom", "red_mushroom", "crimson_fungus", "warped_fungus", "vine", "lily_pad", "sweet_berries", "glow_berries", "apple", "golden_carrot"] },
    { id: "search", title: "所有物品", icon: "tab_search", grouped: [], items: ["beacon", "conduit", "dragon_egg", "dragon_head", "elytra", "netherite_sword", "mace", "trident", "enchanting_table", "anvil", "brewing_stand", "smithing_table", "crafting_table", "furnace", "blast_furnace", "smoker", "chest", "ender_chest", "undyed_shulker_box", "barrel", "hopper", "dispenser", "dropper", "observer", "piston", "sticky_piston", "redstone_lamp", "daylight_detector", "jukebox", "bell", "lodestone", "respawn_anchor", "decorated_pot", "trial_spawner", "vault", "crafter", "heavy_core", "breeze_rod", "wind_charge", "ominous_trial_key", "music_disc_pigstep", "goat_horn", "silence_armor_trim_smithing_template", "creeper_head", "piglin_head", "skeleton_skull", "wither_skeleton_skull", "zombie_head", "carved_pumpkin"] },
];

const CHEST_PRESETS = {
    single: { title: "箱子", cols: 9, slots: 27, items: { 0: { id: "diamond", count: 32 }, 1: { id: "emerald", count: 64 }, 2: { id: "iron_ingot", count: 64 }, 3: { id: "gold_ingot", count: 45 }, 4: { id: "netherite_ingot", count: 8 }, 9: { id: "oak_log", count: 64 }, 10: { id: "cobblestone", count: 64 }, 11: { id: "torch", count: 64 }, 18: { id: "enchanted_book", enchanted: true }, 19: { id: "totem_of_undying" }, 20: cloneSpec(SAMPLE_BUNDLE_PARTIAL), 21: cloneSpec(SAMPLE_BUNDLE_FULL) } },
    double: { title: "大箱子", cols: 9, slots: 54, items: { 0: { id: "diamond_block", count: 16 }, 1: { id: "netherite_block", count: 4 }, 2: { id: "emerald_block", count: 32 }, 3: { id: "gold_block", count: 64 }, 4: { id: "iron_block", count: 64 }, 5: { id: "copper_block", count: 64 }, 9: { id: "netherite_helmet", trim: "helmet_gold", enchanted: true }, 10: { id: "netherite_chestplate", trim: "chestplate_gold", enchanted: true }, 11: { id: "netherite_leggings", trim: "leggings_gold", enchanted: true }, 12: { id: "netherite_boots", trim: "boots_gold", enchanted: true }, 13: { id: "elytra", damage: 80, enchanted: true }, 14: { id: "mace", enchanted: true }, 27: { id: "golden_apple", count: 64 }, 28: { id: "enchanted_golden_apple", count: 6 }, 29: { id: "ender_pearl", count: 16 }, 30: { id: "firework_rocket", count: 64 }, 45: { id: "undyed_shulker_box" }, 46: { id: "red_shulker_box" }, 47: { id: "blue_shulker_box" }, 48: { id: "lime_shulker_box" } } },
    ender: { title: "末影箱", cols: 9, slots: 27, items: { 0: { id: "elytra", enchanted: true }, 1: { id: "totem_of_undying" }, 2: { id: "totem_of_undying" }, 3: { id: "enchanted_golden_apple", count: 8 }, 4: { id: "beacon", count: 2 }, 5: { id: "nether_star", count: 3 }, 9: { id: "purple_shulker_box" }, 10: { id: "cyan_shulker_box" }, 11: { id: "yellow_shulker_box" }, 12: { id: "black_shulker_box" }, 18: { id: "firework_rocket", count: 64 }, 19: { id: "experience_bottle", count: 64 } } },
    shulker: { title: "紫色潜影盒", cols: 9, slots: 27, items: { 0: { id: "redstone", count: 64 }, 1: { id: "repeater", count: 64 }, 2: { id: "comparator", count: 64 }, 3: { id: "observer", count: 64 }, 4: { id: "sticky_piston", count: 64 }, 5: { id: "hopper", count: 64 }, 6: { id: "slime", count: 64 }, 7: { id: "honey_block", count: 64 }, 8: { id: "target", count: 16 } } },
    hopper: { title: "漏斗", cols: 5, slots: 5, items: { 0: { id: "iron_ingot", count: 41 }, 1: { id: "stick" }, 2: { id: "stick" }, 3: { id: "stick" }, 4: { id: "stick" } } },
    dispenser: { title: "发射器", cols: 3, slots: 9, items: { 0: { id: "arrow", count: 64 }, 1: { id: "arrow", count: 64 }, 2: { id: "arrow", count: 64 }, 4: { id: "fire_charge", count: 64 }, 7: { id: "tnt", count: 64 } } },
};

// ============================================================================
// Interactive Minecraft Inventory Engine (Click, Double-Click, Right-Click,
// Shift-Click, Left/Right Hold-Drag Distribute, Long-Press Split, Bundle Preview)
// ============================================================================
const invEngine = {
    cursor: null, // { item: SlotSpec, sourceHost, sourceKey }
    cursorEl: null,
    tipEl: null,
    hoverHost: null,
    hoverKey: null,
    lastPointer: { x: 0, y: 0 },
    drag: null, // { button: 0|2, host, startKey, startX, startY, active: boolean, origCursor, origSlots: Map<key, item>, targets: number[] }
    longPressTimer: null,
    longPressEl: null,
    longPressFired: false,
    lastClick: { host: null, key: -1, time: 0, itemId: "" },
    globalBound: false,
};

function ensureCursorEl() {
    if (invEngine.cursorEl && invEngine.cursorEl.isConnected) return invEngine.cursorEl;
    const el = document.createElement("div");
    el.className = "mc-cursor-item";
    el.hidden = true;
    document.body.appendChild(el);
    invEngine.cursorEl = el;
    return el;
}

function ensureHoverTipEl() {
    if (invEngine.tipEl && invEngine.tipEl.isConnected) return invEngine.tipEl;
    const el = document.createElement("mc-tooltip");
    el.setAttribute("floating", "");
    el.hidden = true;
    document.body.appendChild(el);
    invEngine.tipEl = el;
    return el;
}

function renderCursorItem() {
    const el = ensureCursorEl();
    if (!invEngine.cursor || !invEngine.cursor.item) {
        el.hidden = true;
        el.innerHTML = "";
        return;
    }
    el.innerHTML = buildSlotInnerHtml(invEngine.cursor.item);
    const icon = el.querySelector(".mc-icon");
    if (icon) icon.style.setProperty("--mc-size", "32px");
    el.style.left = `${invEngine.lastPointer.x}px`;
    el.style.top = `${invEngine.lastPointer.y}px`;
    el.hidden = false;
}

function renderSlotElement(host, key) {
    const store = host._mcSlots;
    if (!store) return;
    const entry = store[key];
    if (!entry) return;
    const slotEl = host.querySelector(`.mc-slot[data-mc-slot-key="${key}"]`);
    if (!slotEl) return;

    for (const cls of [...slotEl.classList]) {
        if (cls.startsWith("empty-")) slotEl.classList.remove(cls);
    }
    if (entry.item) {
        slotEl.innerHTML = buildSlotInnerHtml(entry.item);
    } else {
        slotEl.innerHTML = "";
        if (entry.emptyClass) slotEl.classList.add(entry.emptyClass);
    }
}

function emitInventoryChange(host) {
    host.dispatchEvent(new CustomEvent("mc-inventory-change", {
        bubbles: true,
        composed: true,
        detail: {
            slots: (host._mcSlots || []).map((s) => ({ key: s.key, zone: s.zone, item: cloneSpec(s.item) })),
            cursor: cloneSpec(invEngine.cursor?.item || null),
        },
    }));
}

function packIntoBundle(bundleSpec, incomingSpec, maxCount = Infinity) {
    if (!bundleSpec || !incomingSpec) return 0;
    const bId = bundleSpec.id || bundleSpec.item || "";
    const inId = incomingSpec.id || incomingSpec.item || "";
    if (!isBundleId(bId) || !inId || inId === bId && isBundleId(inId) && getBundleUsedWeight(incomingSpec) >= 60) return 0;

    if (!Array.isArray(bundleSpec.bundleItems)) bundleSpec.bundleItems = [];
    const used = getBundleUsedWeight(bundleSpec);
    const avail = 64 - used;
    if (avail <= 0) return 0;

    const unitWeight = isBundleId(inId)
        ? 4 + getBundleUsedWeight(incomingSpec)
        : Math.max(1, Math.floor(64 / getMaxStackSize(inId)));
    const inCount = Math.max(1, Number(incomingSpec.count) || 1);
    const canFit = Math.min(inCount, maxCount, Math.floor(avail / unitWeight));
    if (canFit <= 0) return 0;

    // Try merging with an existing stack inside the bundle (front-most matching stack)
    const existing = bundleSpec.bundleItems.find((s) => isSameStackable(s, incomingSpec));
    if (existing) {
        existing.count = (Number(existing.count) || 1) + canFit;
    } else {
        const added = cloneSpec(incomingSpec);
        added.count = canFit;
        bundleSpec.bundleItems.unshift(added);
        bundleSpec.bundleSelectedIdx = 0;
    }
    return canFit;
}

function popFromBundle(bundleSpec) {
    if (!bundleSpec || !Array.isArray(bundleSpec.bundleItems) || bundleSpec.bundleItems.length === 0) return null;
    const idx = Math.max(0, Math.min(bundleSpec.bundleItems.length - 1, Number(bundleSpec.bundleSelectedIdx) || 0));
    const [popped] = bundleSpec.bundleItems.splice(idx, 1);
    bundleSpec.bundleSelectedIdx = Math.max(0, Math.min(bundleSpec.bundleItems.length - 1, idx));
    return popped || null;
}

function buildItemTooltipHtml(spec) {
    if (!spec) return "";
    const id = String(spec.id || spec.item || "").replace(/^minecraft:/, "");
    const title = getDisplayItemName(spec);
    const rarityCls = spec.enchanted ? " mc-tooltip-rare" : "";

    if (isBundleId(id)) {
        const items = Array.isArray(spec.bundleItems) ? spec.bundleItems : [];
        const used = getBundleUsedWeight(spec);
        const pct = Math.min(100, Math.round((used / 64) * 100));
        const isFull = used >= 64;
        const selIdx = items.length > 0 ? Math.max(0, Math.min(items.length - 1, Number(spec.bundleSelectedIdx) || 0)) : -1;
        const selItem = selIdx >= 0 ? items[selIdx] : null;

        let gridHtml = "";
        if (items.length > 0) {
            const visible = items.length > 12 ? items.slice(0, 11) : items;
            const cells = visible.map((sub, i) => `
                <span class="mc-bundle-cell${i === selIdx ? " selected" : ""}">
                    ${buildSlotInnerHtml(sub)}
                </span>
            `).join("");
            const extraCell = items.length > 12 ? `<span class="mc-bundle-cell"><span class="mc-bundle-cell-more">+${items.length - 11}</span></span>` : "";
            gridHtml = `<div class="mc-bundle-grid">${cells}${extraCell}</div>`;
        }

        const selNameHtml = selItem
            ? `<div class="mc-bundle-sel-name">选中：${escapeHtml(getDisplayItemName(selItem))}${Number(selItem.count) > 1 ? ` ×${selItem.count}` : ""}</div>`
            : `<div class="mc-tooltip-muted" style="margin-bottom:5px;">空的收纳袋（拖入或点击物品装入）</div>`;

        const capHtml = `<div class="mc-bundle-cap-wrap">
            <div class="mc-bundle-cap-fill${isFull ? " full" : ""}" style="width:${pct}%;"></div>
            <span class="mc-bundle-cap-text">${isFull ? "已满 (64 / 64)" : `${used} / 64`}</span>
        </div>`;

        const hint = items.length > 0
            ? `<div class="mc-tooltip-muted" style="margin-top:5px;">右键取出选中物品 · 滚轮切换 · 左/右键装入</div>`
            : `<div class="mc-tooltip-muted" style="margin-top:5px;">拿取物品左/右键点击装入（容量 64）</div>`;

        return `<div class="mc-tooltip-title${rarityCls}">${escapeHtml(title)}</div><div class="mc-bundle-preview">${selNameHtml}${gridHtml}${capHtml}${hint}</div>`;
    }

    const lines = [];
    if (spec.enchanted) lines.push(`<div class="mc-tooltip-uncommon">已附魔</div>`);
    if (spec.trim) lines.push(`<div style="color:#AAAAAA;">盔甲纹饰：${escapeHtml(spec.trim)}</div>`);
    if (spec.damage && Number(spec.damage) > 0 && id) {
        const dur = calcDurability(id, Number(spec.damage), { mode: "damage", unbreaking: Number(spec.unbreaking) || 0 });
        if (dur) lines.push(`<div class="mc-tooltip-muted">耐久: ${dur.remaining} / ${dur.max}</div>`);
    }
    const cnt = Number(spec.count);
    if (Number.isFinite(cnt) && cnt > 1) {
        lines.push(`<div class="mc-tooltip-muted">堆叠数量: ${cnt} / ${getMaxStackSize(id)}</div>`);
    }
    lines.push(`<div class="mc-tooltip-muted">minecraft:${escapeHtml(id)}</div>`);
    return `<div class="mc-tooltip-title${rarityCls}">${escapeHtml(title)}</div>${lines.join("")}`;
}

function refreshHoverTooltip() {
    const tip = ensureHoverTipEl();
    if (!invEngine.hoverHost || invEngine.hoverKey === null || invEngine.drag?.active) {
        tip.hide();
        return;
    }
    const entry = invEngine.hoverHost._mcSlots?.[invEngine.hoverKey];
    if (!entry) {
        tip.hide();
        return;
    }
    const item = entry.item;
    // Show Bundle preview even while holding an item on cursor so you can see remaining capacity!
    if (item && (!invEngine.cursor || isBundleId(item.id || item.item))) {
        tip.show(buildItemTooltipHtml(item), invEngine.lastPointer.x, invEngine.lastPointer.y);
    } else if (!item && !invEngine.cursor && entry.emptyTitle) {
        tip.show({ title: entry.emptyTitle, muted: "空槽位" }, invEngine.lastPointer.x, invEngine.lastPointer.y);
    } else {
        tip.hide();
    }
}

function clearLongPress() {
    if (invEngine.longPressTimer) {
        clearTimeout(invEngine.longPressTimer);
        invEngine.longPressTimer = null;
    }
    if (invEngine.longPressEl) {
        invEngine.longPressEl.classList.remove("mc-longpress-active");
        invEngine.longPressEl = null;
    }
}

function clearDragHighlight(host) {
    if (!host) return;
    host.querySelectorAll(".mc-slot.mc-drag-target").forEach((el) => el.classList.remove("mc-drag-target"));
}

function applyDragDistribution(drag) {
    const { host, button, origCursor, origSlots, targets } = drag;
    const store = host._mcSlots;
    if (!store || !origCursor || targets.length === 0) return;

    // Restore snapshot before recomputing live distribution
    for (const [k, snapItem] of origSlots.entries()) {
        store[k].item = cloneSpec(snapItem);
    }

    const totalAvail = Math.max(1, Number(origCursor.count) || 1);
    const maxStack = getMaxStackSize(origCursor);
    let remaining = totalAvail;

    if (button === 0) {
        // Left-drag: evenly distribute floor(totalAvail / targets.length) per slot
        const perSlot = Math.floor(totalAvail / targets.length);
        if (perSlot >= 1) {
            for (const k of targets) {
                const entry = store[k];
                if (!entry || entry.infinite) continue;
                if (!entry.item) {
                    const placed = cloneSpec(origCursor);
                    placed.count = Math.min(maxStack, perSlot);
                    entry.item = placed;
                    remaining -= placed.count;
                } else if (isSameStackable(entry.item, origCursor)) {
                    const curCnt = Number(entry.item.count) || 1;
                    const add = Math.min(maxStack - curCnt, perSlot);
                    if (add > 0) {
                        entry.item.count = curCnt + add;
                        remaining -= add;
                    }
                }
            }
        }
    } else if (button === 2) {
        // Right-drag: place 1 item per swept slot
        for (const k of targets) {
            if (remaining <= 0) break;
            const entry = store[k];
            if (!entry || entry.infinite) continue;
            if (!entry.item) {
                const placed = cloneSpec(origCursor);
                placed.count = 1;
                entry.item = placed;
                remaining -= 1;
            } else if (isSameStackable(entry.item, origCursor)) {
                const curCnt = Number(entry.item.count) || 1;
                if (curCnt < maxStack) {
                    entry.item.count = curCnt + 1;
                    remaining -= 1;
                }
            }
        }
    }

    if (remaining > 0) {
        const nextCur = cloneSpec(origCursor);
        nextCur.count = remaining;
        invEngine.cursor = { ...invEngine.cursor, item: nextCur };
    } else {
        invEngine.cursor = null;
    }

    clearDragHighlight(host);
    for (const k of origSlots.keys()) {
        renderSlotElement(host, k);
    }
    for (const k of targets) {
        const el = host.querySelector(`.mc-slot[data-mc-slot-key="${k}"]`);
        if (el) el.classList.add("mc-drag-target");
    }
    renderCursorItem();
}

function handleShiftTransfer(host, fromKey) {
    const store = host._mcSlots;
    const from = store?.[fromKey];
    if (!from || !from.item) return;

    // Creative catalog Shift+Click: place a full stack into hotbar/inv
    if (from.infinite) {
        const spawn = cloneSpec(from.item);
        spawn.count = getMaxStackSize(spawn);
        const destZones = ["hotbar", "inv", "container"];
        for (const z of destZones) {
            const target = store.find((s) => !s.infinite && s.zone === z && !s.item);
            if (target) {
                target.item = spawn;
                renderSlotElement(host, target.key);
                emitInventoryChange(host);
                return;
            }
        }
        return;
    }

    // Determine target zone priority: container <-> inv/hotbar, inv <-> hotbar
    let targetZones;
    if (from.zone === "hotbar") targetZones = ["inv", "container"];
    else if (from.zone === "inv") targetZones = ["container", "hotbar"];
    else targetZones = ["inv", "hotbar"];

    const candidates = [];
    for (const z of targetZones) {
        for (const s of store) {
            if (!s.infinite && s.key !== fromKey && s.zone === z) candidates.push(s);
        }
    }
    if (candidates.length === 0) return;

    let moving = cloneSpec(from.item);
    let count = Math.max(1, Number(moving.count) || 1);
    const maxStack = getMaxStackSize(moving);

    // Pass 1: merge into existing matching stacks
    if (maxStack > 1) {
        for (const dest of candidates) {
            if (count <= 0) break;
            if (dest.item && isSameStackable(dest.item, moving)) {
                const cur = Number(dest.item.count) || 1;
                const add = Math.min(maxStack - cur, count);
                if (add > 0) {
                    dest.item.count = cur + add;
                    count -= add;
                    renderSlotElement(host, dest.key);
                }
            }
        }
    }

    // Pass 2: fill first empty slot
    if (count > 0) {
        for (const dest of candidates) {
            if (!dest.item) {
                const placed = cloneSpec(moving);
                placed.count = count;
                dest.item = placed;
                count = 0;
                renderSlotElement(host, dest.key);
                break;
            }
        }
    }

    if (count <= 0) {
        from.item = null;
    } else {
        from.item.count = count;
    }
    renderSlotElement(host, fromKey);
    emitInventoryChange(host);
    refreshHoverTooltip();
}

function handleDoubleClickGather(host, key) {
    const store = host._mcSlots;
    if (!store) return;

    // If cursor is empty, pick up the clicked slot first
    if (!invEngine.cursor?.item) {
        const entry = store[key];
        if (!entry || entry.infinite || !entry.item) return;
        invEngine.cursor = { item: cloneSpec(entry.item), sourceHost: host, sourceKey: key };
        entry.item = null;
        renderSlotElement(host, key);
    }

    const cur = invEngine.cursor.item;
    const maxStack = getMaxStackSize(cur);
    if (maxStack <= 1) return;

    let count = Math.max(1, Number(cur.count) || 1);
    if (count >= maxStack) return;

    // Pass 1: gather partial stacks first (authentic Minecraft order), then full stacks
    const passes = [
        (s) => (Number(s.item.count) || 1) < maxStack,
        () => true,
    ];
    for (const pred of passes) {
        for (const s of store) {
            if (count >= maxStack) break;
            if (s.infinite || !s.item) continue;
            if (!isSameStackable(s.item, cur) || !pred(s)) continue;
            const sCnt = Math.max(1, Number(s.item.count) || 1);
            const take = Math.min(maxStack - count, sCnt);
            count += take;
            if (sCnt - take <= 0) s.item = null;
            else s.item.count = sCnt - take;
            renderSlotElement(host, s.key);
        }
    }

    cur.count = count;
    renderCursorItem();
    emitInventoryChange(host);
}

function handleSingleSlotAction(host, key, button, shiftKey) {
    const store = host._mcSlots;
    const entry = store?.[key];
    if (!entry) return;

    if (button === 0 && shiftKey) {
        handleShiftTransfer(host, key);
        return;
    }

    const cur = invEngine.cursor?.item || null;
    const slotItem = entry.item;

    // Creative infinite catalog slot
    if (entry.infinite) {
        if (!cur && slotItem) {
            const spawned = cloneSpec(slotItem);
            spawned.count = button === 2 ? getMaxStackSize(spawned) : 1;
            invEngine.cursor = { item: spawned, sourceHost: host, sourceKey: key };
        } else if (cur && slotItem && isSameStackable(cur, slotItem)) {
            const maxStack = getMaxStackSize(cur);
            cur.count = Math.min(maxStack, (Number(cur.count) || 1) + (button === 2 ? maxStack : 1));
        } else if (cur) {
            // Clicking catalog with another item clears cursor (like Minecraft creative trash)
            invEngine.cursor = null;
        }
        renderCursorItem();
        refreshHoverTooltip();
        return;
    }

    if (button === 0) {
        // LEFT CLICK
        if (!cur) {
            if (!slotItem) return;
            invEngine.cursor = { item: cloneSpec(slotItem), sourceHost: host, sourceKey: key };
            entry.item = null;
        } else if (!slotItem) {
            entry.item = cloneSpec(cur);
            invEngine.cursor = null;
        } else if (isBundleId(slotItem.id || slotItem.item) && !isBundleId(cur.id || cur.item)) {
            // Pack cursor item into bundle in slot
            const packed = packIntoBundle(slotItem, cur);
            if (packed > 0) {
                const left = (Number(cur.count) || 1) - packed;
                if (left <= 0) invEngine.cursor = null;
                else cur.count = left;
            }
        } else if (isBundleId(cur.id || cur.item) && !isBundleId(slotItem.id || slotItem.item)) {
            // Pack slot item into bundle on cursor
            const packed = packIntoBundle(cur, slotItem);
            if (packed > 0) {
                const left = (Number(slotItem.count) || 1) - packed;
                if (left <= 0) entry.item = null;
                else slotItem.count = left;
            }
        } else if (isSameStackable(cur, slotItem)) {
            const maxStack = getMaxStackSize(slotItem);
            const curCnt = Math.max(1, Number(cur.count) || 1);
            const slotCnt = Math.max(1, Number(slotItem.count) || 1);
            const add = Math.min(maxStack - slotCnt, curCnt);
            slotItem.count = slotCnt + add;
            if (curCnt - add <= 0) invEngine.cursor = null;
            else cur.count = curCnt - add;
        } else {
            // Swap
            const tmp = cloneSpec(slotItem);
            entry.item = cloneSpec(cur);
            invEngine.cursor = { item: tmp, sourceHost: host, sourceKey: key };
        }
    } else if (button === 2) {
        // RIGHT CLICK
        if (!cur) {
            if (!slotItem) return;
            if (isBundleId(slotItem.id || slotItem.item) && Array.isArray(slotItem.bundleItems) && slotItem.bundleItems.length > 0) {
                // Pop selected item out of bundle onto cursor!
                const popped = popFromBundle(slotItem);
                if (popped) invEngine.cursor = { item: popped, sourceHost: host, sourceKey: key };
            } else {
                // Split stack in half (ceil to cursor, floor stays in slot)
                const total = Math.max(1, Number(slotItem.count) || 1);
                const take = Math.ceil(total / 2);
                const keep = total - take;
                const picked = cloneSpec(slotItem);
                picked.count = take;
                invEngine.cursor = { item: picked, sourceHost: host, sourceKey: key };
                if (keep <= 0) entry.item = null;
                else slotItem.count = keep;
            }
        } else if (isBundleId(slotItem?.id || slotItem?.item) && !isBundleId(cur.id || cur.item)) {
            // Pack 1 item into bundle in slot
            const packed = packIntoBundle(slotItem, cur, 1);
            if (packed > 0) {
                const left = (Number(cur.count) || 1) - packed;
                if (left <= 0) invEngine.cursor = null;
                else cur.count = left;
            }
        } else if (isBundleId(cur.id || cur.item) && !slotItem) {
            // Pop top/selected item from held bundle into empty slot
            const popped = popFromBundle(cur);
            if (popped) entry.item = popped;
        } else if (!slotItem) {
            // Place 1 item into empty slot
            const placed = cloneSpec(cur);
            placed.count = 1;
            entry.item = placed;
            const left = (Number(cur.count) || 1) - 1;
            if (left <= 0) invEngine.cursor = null;
            else cur.count = left;
        } else if (isSameStackable(cur, slotItem)) {
            const maxStack = getMaxStackSize(slotItem);
            const slotCnt = Math.max(1, Number(slotItem.count) || 1);
            if (slotCnt < maxStack) {
                slotItem.count = slotCnt + 1;
                const left = (Number(cur.count) || 1) - 1;
                if (left <= 0) invEngine.cursor = null;
                else cur.count = left;
            }
        } else {
            // Swap
            const tmp = cloneSpec(slotItem);
            entry.item = cloneSpec(cur);
            invEngine.cursor = { item: tmp, sourceHost: host, sourceKey: key };
        }
    }

    renderSlotElement(host, key);
    renderCursorItem();
    emitInventoryChange(host);
    refreshHoverTooltip();
}

function bindGlobalInvEngine() {
    if (invEngine.globalBound || typeof window === "undefined") return;
    invEngine.globalBound = true;

    window.addEventListener("pointermove", (e) => {
        invEngine.lastPointer.x = e.clientX;
        invEngine.lastPointer.y = e.clientY;
        if (invEngine.cursorEl && !invEngine.cursorEl.hidden) {
            invEngine.cursorEl.style.left = `${e.clientX}px`;
            invEngine.cursorEl.style.top = `${e.clientY}px`;
        }
        if (invEngine.tipEl && !invEngine.tipEl.hidden) {
            invEngine.tipEl.move(e.clientX, e.clientY);
        }

        // Cancel long-press if pointer moved noticeably
        if (invEngine.drag) {
            const dist = Math.hypot(e.clientX - invEngine.drag.startX, e.clientY - invEngine.drag.startY);
            if (dist > 6) clearLongPress();

            // Check drag-distribution across slots when holding a stackable item
            if (invEngine.drag.origCursor && (Number(invEngine.drag.origCursor.count) || 1) > 1) {
                const el = document.elementFromPoint(e.clientX, e.clientY);
                const slotEl = el?.closest?.(".mc-slot[data-mc-slot-key]");
                if (slotEl && invEngine.drag.host.contains(slotEl)) {
                    const k = Number(slotEl.dataset.mcSlotKey);
                    const entry = invEngine.drag.host._mcSlots?.[k];
                    const canTarget =
                        entry &&
                        !entry.infinite &&
                        (!entry.item || isSameStackable(entry.item, invEngine.drag.origCursor));
                    if (canTarget && !invEngine.drag.targets.includes(k)) {
                        if (!invEngine.drag.origSlots.has(k)) {
                            invEngine.drag.origSlots.set(k, cloneSpec(entry.item));
                        }
                        invEngine.drag.targets.push(k);
                        if (invEngine.drag.targets.length >= 2 || dist > 10) {
                            invEngine.drag.active = true;
                            if (invEngine.tipEl) invEngine.tipEl.hide();
                            applyDragDistribution(invEngine.drag);
                        }
                    }
                }
            }
        }
    });

    window.addEventListener("pointerup", (e) => {
        clearLongPress();
        const drag = invEngine.drag;
        invEngine.drag = null;

        if (invEngine.longPressFired) {
            invEngine.longPressFired = false;
            return;
        }
        if (!drag) return;

        if (drag.active) {
            clearDragHighlight(drag.host);
            emitInventoryChange(drag.host);
            refreshHoverTooltip();
            return;
        }

        // Not a drag -> execute normal click / double-click
        const now = Date.now();
        const isDbl =
            drag.button === 0 &&
            !e.shiftKey &&
            invEngine.lastClick.host === drag.host &&
            invEngine.lastClick.key === drag.startKey &&
            now - invEngine.lastClick.time < 340;

        if (isDbl && invEngine.cursor?.item) {
            handleDoubleClickGather(drag.host, drag.startKey);
            invEngine.lastClick = { host: null, key: -1, time: 0, itemId: "" };
        } else {
            handleSingleSlotAction(drag.host, drag.startKey, drag.button, e.shiftKey);
            invEngine.lastClick = {
                host: drag.host,
                key: drag.startKey,
                time: now,
                itemId: invEngine.cursor?.item?.id || "",
            };
        }
    });

    window.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && invEngine.cursor?.item) {
            // Return cursor item cleanly back to source slot or first empty slot
            const { item, sourceHost, sourceKey } = invEngine.cursor;
            const store = sourceHost?._mcSlots;
            if (store) {
                const src = store[sourceKey];
                if (src && !src.infinite && !src.item) {
                    src.item = item;
                    renderSlotElement(sourceHost, sourceKey);
                } else {
                    const empty = store.find((s) => !s.infinite && !s.item);
                    if (empty) {
                        empty.item = item;
                        renderSlotElement(sourceHost, empty.key);
                    }
                }
                emitInventoryChange(sourceHost);
            }
            invEngine.cursor = null;
            renderCursorItem();
        }
    });
}

function hydrateInteractiveContainer(host, capturedSpecs) {
    if (host.getAttribute("interactive") === "false") return;
    host._mcSlots = capturedSpecs;
    bindGlobalInvEngine();

    if (host._mcInvBound) return;
    host._mcInvBound = true;

    host.addEventListener("contextmenu", (e) => {
        if (e.target.closest(".mc-slot[data-mc-slot-key]")) {
            e.preventDefault();
        }
    });

    host.addEventListener("pointerdown", (e) => {
        const slotEl = e.target.closest(".mc-slot[data-mc-slot-key]");
        if (!slotEl || !host.contains(slotEl)) return;
        if (e.button !== 0 && e.button !== 2) return;
        e.preventDefault();

        const key = Number(slotEl.dataset.mcSlotKey);
        const entry = host._mcSlots?.[key];
        if (!entry) return;

        invEngine.lastPointer.x = e.clientX;
        invEngine.lastPointer.y = e.clientY;
        invEngine.longPressFired = false;

        const origCursor = cloneSpec(invEngine.cursor?.item || null);
        const origSlots = new Map();
        origSlots.set(key, cloneSpec(entry.item));

        const canStartDragTarget =
            origCursor &&
            !entry.infinite &&
            (!entry.item || isSameStackable(entry.item, origCursor));

        invEngine.drag = {
            button: e.button,
            host,
            startKey: key,
            startX: e.clientX,
            startY: e.clientY,
            active: false,
            origCursor,
            origSlots,
            targets: canStartDragTarget ? [key] : [],
        };

        // Long-press (420ms stationary press on stack > 1 with empty cursor) splits half onto cursor (Bedrock touch/trackpad UX)
        if (e.button === 0 && !origCursor && !entry.infinite && entry.item && (Number(entry.item.count) || 1) > 1) {
            clearLongPress();
            slotEl.classList.add("mc-longpress-active");
            invEngine.longPressEl = slotEl;
            invEngine.longPressTimer = setTimeout(() => {
                clearLongPress();
                if (!invEngine.drag || invEngine.drag.active) return;
                invEngine.longPressFired = true;
                invEngine.drag = null;
                handleSingleSlotAction(host, key, 2, false); // Half-split onto cursor!
            }, 420);
        }
    });

    host.addEventListener("pointermove", (e) => {
        const slotEl = e.target.closest(".mc-slot[data-mc-slot-key]");
        if (!slotEl || !host.contains(slotEl)) {
            if (invEngine.hoverHost === host) {
                invEngine.hoverHost = null;
                invEngine.hoverKey = null;
                refreshHoverTooltip();
            }
            return;
        }
        const key = Number(slotEl.dataset.mcSlotKey);
        invEngine.lastPointer.x = e.clientX;
        invEngine.lastPointer.y = e.clientY;
        if (invEngine.hoverHost !== host || invEngine.hoverKey !== key) {
            invEngine.hoverHost = host;
            invEngine.hoverKey = key;
            refreshHoverTooltip();
        }
    });

    host.addEventListener("pointerleave", () => {
        if (invEngine.hoverHost === host) {
            invEngine.hoverHost = null;
            invEngine.hoverKey = null;
            refreshHoverTooltip();
        }
    });

    host.addEventListener("wheel", (e) => {
        const slotEl = e.target.closest(".mc-slot[data-mc-slot-key]");
        if (!slotEl || !host.contains(slotEl)) return;
        const key = Number(slotEl.dataset.mcSlotKey);
        const entry = host._mcSlots?.[key];
        const item = entry?.item;
        if (!item || !isBundleId(item.id || item.item) || !Array.isArray(item.bundleItems) || item.bundleItems.length <= 1) return;
        e.preventDefault();
        const dir = e.deltaY > 0 ? 1 : -1;
        const curIdx = Number(item.bundleSelectedIdx) || 0;
        item.bundleSelectedIdx = (curIdx + dir + item.bundleItems.length) % item.bundleItems.length;
        refreshHoverTooltip();
    }, { passive: false });
}

const BaseElement = typeof HTMLElement !== "undefined" ? HTMLElement : class {};

class McBaseElement extends BaseElement {
    connectedCallback() {
        mountedInstances.add(this);
        this.render();
    }
    disconnectedCallback() {
        mountedInstances.delete(this);
    }
    attributeChangedCallback() {
        if (this.isConnected) this.render();
    }
    render() {}
}

/** 1. <mc-slot> */
export class McSlotElement extends McBaseElement {
    static get observedAttributes() {
        return [
            "item", "category", "size", "count", "damage", "unbreaking", "trim",
            "enchanted", "selected", "active", "highlight", "large", "empty",
            "group-plus", "label", "title", "href", "icon-src", "bar-pct", "bar-color",
            "banner-base", "banner-layers", "bundle-items", "interactive", "index",
        ];
    }

    constructor() {
        super();
        this._spec = null;
        this._boundEvents = false;
    }

    get spec() {
        return this._spec || this._specFromAttrs();
    }

    set spec(val) {
        this._spec = val || null;
        if (this.isConnected) this.render();
    }

    _specFromAttrs() {
        const bannerBase = this.getAttribute("banner-base");
        const bannerLayers = parseJsonAttr(this.getAttribute("banner-layers"), []);
        const bundleItems = parseJsonAttr(this.getAttribute("bundle-items"), null);
        const barPct = this.getAttribute("bar-pct");
        return {
            id: this.getAttribute("item") || "",
            category: this.getAttribute("category") || "item",
            size: this.getAttribute("size") || "64",
            count: this.getAttribute("count") ? Number(this.getAttribute("count")) : undefined,
            damage: this.getAttribute("damage") ? Number(this.getAttribute("damage")) : undefined,
            unbreaking: this.getAttribute("unbreaking") ? Number(this.getAttribute("unbreaking")) : 0,
            trim: this.getAttribute("trim") || "",
            enchanted: this.hasAttribute("enchanted"),
            selected: this.hasAttribute("selected"),
            active: this.hasAttribute("active"),
            highlight: this.hasAttribute("highlight"),
            large: this.hasAttribute("large"),
            empty: this.getAttribute("empty") || "",
            groupPlus: this.hasAttribute("group-plus"),
            label: this.getAttribute("label") || "",
            title: this.getAttribute("title") || this.getAttribute("label") || "",
            href: this.getAttribute("href") || "",
            iconSrc: this.getAttribute("icon-src") || "",
            customBar: barPct ? { pct: barPct, color: this.getAttribute("bar-color") || "#00FF00" } : null,
            banner: bannerBase ? { baseHex: bannerBase, layers: bannerLayers } : null,
            bundleItems: Array.isArray(bundleItems) ? bundleItems : undefined,
            interactive: this.hasAttribute("interactive"),
            index: this.getAttribute("index") !== null ? Number(this.getAttribute("index")) : undefined,
        };
    }

    _bindOnce() {
        if (this._boundEvents) return;
        this._boundEvents = true;
        this.addEventListener("click", (e) => {
            const s = this.spec;
            this.dispatchEvent(new CustomEvent("mc-slot-click", {
                bubbles: true,
                composed: true,
                detail: { item: s.id || s.item || "", index: s.index, spec: s, slotEl: this, originalEvent: e },
            }));
        });
        this.addEventListener("contextmenu", (e) => {
            const s = this.spec;
            if (!s.id && !s.item) return;
            this.dispatchEvent(new CustomEvent("mc-slot-contextmenu", {
                bubbles: true,
                composed: true,
                detail: { item: s.id || s.item || "", index: s.index, spec: s, slotEl: this, originalEvent: e },
            }));
        });
    }

    render() {
        this._bindOnce();
        const s = this.spec;
        this.classList.add("mc-slot");
        this.classList.toggle("selected", Boolean(s.selected));
        this.classList.toggle("mc-slot-active", Boolean(s.active));
        this.classList.toggle("mc-slot-highlight", Boolean(s.highlight));
        this.classList.toggle("mc-slot-lg", Boolean(s.large));
        this.classList.toggle("mc-slot-interactive", Boolean(s.interactive || s.href));

        for (const cls of [...this.classList]) {
            if (cls.startsWith("empty-")) this.classList.remove(cls);
        }
        const hasContent = Boolean(s.id || s.item || s.iconSrc || s.banner);
        if (!hasContent && (s.emptyClass || s.empty)) {
            this.classList.add(s.emptyClass || `empty-${s.empty}`);
        }
        if (s.title && !this.hasAttribute("title") && !s.suppressNativeTitle) {
            this.setAttribute("title", s.title);
        }
        const inner = hasContent ? buildSlotInnerHtml(s) : "";
        this.innerHTML = s.href && inner
            ? `<a class="mc-slot-link" href="${escapeHtml(s.href)}">${inner}</a>`
            : inner;
    }
}

/** 2. <mc-grid> */
export class McGridElement extends McBaseElement {
    static get observedAttributes() {
        return ["cols", "rows", "total", "slot-size", "items"];
    }

    constructor() {
        super();
        this._items = null;
    }

    get items() {
        return this._items;
    }

    set items(val) {
        this._items = val;
        if (this.isConnected) this.render();
    }

    render() {
        const cols = Number(this.getAttribute("cols")) || 9;
        const rows = Number(this.getAttribute("rows")) || 0;
        const slotSize = this.getAttribute("slot-size");
        this.classList.add("mc-grid");
        this.style.setProperty("--mc-cols", String(cols));
        if (slotSize) this.style.setProperty("--mc-slot-size", slotSize);

        // Preserve declarative <mc-slot> children if no `items` attribute/property was given
        const attrItems = parseJsonAttr(this.getAttribute("items"), null);
        const data = this._items ?? attrItems;
        if (data === null && this.querySelector("mc-slot")) {
            return;
        }
        const total = Number(this.getAttribute("total"))
            || (rows ? cols * rows : (Array.isArray(data) ? data.length : cols));
        const isArr = Array.isArray(data);
        let html = "";
        for (let i = 0; i < total; i++) {
            const spec = (isArr ? data[i] : data?.[i]) || null;
            html += buildSlotHtml(spec, `data-slot-idx="${i}"`);
        }
        this.innerHTML = html;
    }
}

/** 3. <mc-tooltip> */
export class McTooltipElement extends McBaseElement {
    static get observedAttributes() {
        return ["title", "rarity", "lines", "muted", "floating"];
    }

    show(specOrHtml, x, y) {
        if (typeof specOrHtml === "string") {
            this.innerHTML = specOrHtml;
        } else if (specOrHtml && typeof specOrHtml === "object") {
            const rarityCls = specOrHtml.rarity ? ` mc-tooltip-${specOrHtml.rarity}` : "";
            const lines = Array.isArray(specOrHtml.lines) ? specOrHtml.lines : [];
            this.innerHTML = [
                specOrHtml.title ? `<div class="mc-tooltip-title${rarityCls}">${escapeHtml(specOrHtml.title)}</div>` : "",
                ...lines.map((ln) => {
                    if (typeof ln === "object" && ln) {
                        return `<div class="${escapeHtml(ln.className || "")}">${escapeHtml(ln.text)}</div>`;
                    }
                    return `<div>${escapeHtml(ln)}</div>`;
                }),
                specOrHtml.muted ? `<div class="mc-tooltip-muted">${escapeHtml(specOrHtml.muted)}</div>` : "",
            ].join("");
        }
        this.hidden = false;
        if (typeof x === "number" && typeof y === "number") {
            this.move(x, y);
        }
    }

    move(clientX, clientY) {
        const pad = 14;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const rect = this.getBoundingClientRect();
        let left = clientX + pad;
        let top = clientY - 12;
        if (left + rect.width > vw - 8) left = Math.max(8, clientX - rect.width - pad);
        if (top + rect.height > vh - 8) top = Math.max(8, vh - rect.height - 8);
        if (top < 8) top = 8;
        this.style.left = `${Math.round(left)}px`;
        this.style.top = `${Math.round(top)}px`;
    }

    hide() {
        this.hidden = true;
    }

    render() {
        this.classList.add("mc-tooltip");
        if (this.hasAttribute("floating")) {
            this.classList.add("mc-tooltip-floating");
            if (!this.innerHTML.trim()) this.hidden = true;
            return;
        }
        const title = this.getAttribute("title");
        const rarity = this.getAttribute("rarity");
        const rawLines = this.getAttribute("lines");
        const muted = this.getAttribute("muted");
        if (!title && !rawLines && !muted) return;
        const lines = rawLines
            ? (parseJsonAttr(rawLines, null) || rawLines.split("|").map((s) => s.trim()).filter(Boolean))
            : [];
        const rarityCls = rarity ? ` mc-tooltip-${rarity}` : "";
        this.innerHTML = [
            title ? `<div class="mc-tooltip-title${rarityCls}">${fmtOrEscape(title)}</div>` : "",
            ...lines.map((l) => `<div>${fmtOrEscape(l)}</div>`),
            muted ? `<div class="mc-tooltip-muted">${fmtOrEscape(muted)}</div>` : "",
        ].join("");
    }
}

/**
 * <mc-text> — Bedrock `§` formatted text.
 * Attributes: `text` (falls back to initial textContent), `shadow` (drop shadow like chat/HUD), `base` (base color hex).
 */
export class McTextElement extends McBaseElement {
    static get observedAttributes() {
        return ["text", "shadow", "base"];
    }

    render() {
        if (!this.hasAttribute("text") && this.__mcInitialText === undefined) {
            this.__mcInitialText = this.textContent || "";
        }
        const text = this.getAttribute("text") ?? this.__mcInitialText ?? "";
        const base = this.getAttribute("base");
        this.classList.add("mc-text");
        this.classList.toggle("mc-text-shadow", this.hasAttribute("shadow") && this.getAttribute("shadow") !== "false");
        if (base) {
            this.style.color = base;
            this.style.setProperty("--mc-fmt-shadow", mcShadowColor(base));
        }
        if (/§k/i.test(text)) startMcObfuscation();
        this.innerHTML = formatMcText(text);
    }
}

/** 4. <mc-inventory> */
export class McInventoryElement extends McBaseElement {
    static get observedAttributes() {
        return ["mode", "tab", "filled", "show-mode-bar", "slot-size"];
    }

    constructor() {
        super();
        this._bound = false;
        this._mode = null;
        this._tab = null;
        this._searchQuery = "";
        this._data = null;
    }

    get mode() {
        return this._mode || this.getAttribute("mode") || "survival";
    }

    set mode(v) {
        this._mode = v;
        this.setAttribute("mode", v);
    }

    set data(val) {
        this._data = val;
        if (this.isConnected) this.render();
    }

    _getResolvedTabs() {
        if (this._data?.tabs) return this._data.tabs;
        const cc = config.creativeCatalog;
        if (!cc) return DEFAULT_CREATIVE_TABS;
        const mergeUnique = (head, tail) => {
            const seen = new Set();
            const out = [];
            for (const x of [...(head || []), ...(tail || [])]) {
                if (x && !seen.has(x)) {
                    seen.add(x);
                    out.push(x);
                }
            }
            return out;
        };
        return DEFAULT_CREATIVE_TABS.map((t) => ({
            ...t,
            items: t.id === "search"
                ? mergeUnique(t.items, cc.search)
                : mergeUnique(t.items.filter((id) => classifyCreativeCategory(id) === t.id), cc[t.id]),
        }));
    }

    _filterItems(items, query) {
        const q = String(query || "").trim().toLowerCase();
        if (!q) return items;
        const qClean = q.replace(/^minecraft:/, "");
        return items.filter((id) => {
            if (id.toLowerCase().includes(qClean)) return true;
            const localized = config.itemNames?.[id];
            return Boolean(localized && localized.toLowerCase().includes(q));
        });
    }

    _bindOnce() {
        if (this._bound) return;
        this._bound = true;
        this.addEventListener("input", (e) => {
            const inp = e.target.closest("[data-mc-creative-search]");
            if (!inp) return;
            this._searchQuery = inp.value;
            this._updateCatalogGridOnly();
        });
        this.addEventListener("click", (e) => {
            const modeBtn = e.target.closest("[data-mc-inv-mode]");
            if (modeBtn) {
                const next = modeBtn.dataset.mcInvMode;
                this._mode = next;
                this.setAttribute("mode", next);
                this.dispatchEvent(new CustomEvent("mc-mode-change", { bubbles: true, composed: true, detail: { mode: next } }));
                return;
            }
            const tabBtn = e.target.closest("[data-mc-creative-tab]");
            if (tabBtn) {
                const nextTab = tabBtn.dataset.mcCreativeTab;
                this._tab = nextTab;
                if (nextTab !== "search") this._searchQuery = "";
                this.setAttribute("tab", nextTab);
                this.dispatchEvent(new CustomEvent("mc-tab-change", { bubbles: true, composed: true, detail: { tab: nextTab } }));
                return;
            }
            const slotEl = e.target.closest("[data-mc-slot-id]");
            if (slotEl) {
                this.dispatchEvent(new CustomEvent("mc-slot-click", {
                    bubbles: true,
                    composed: true,
                    detail: {
                        item: slotEl.dataset.mcSlotId,
                        zone: slotEl.dataset.mcSlotZone || "catalog",
                        index: Number(slotEl.dataset.mcSlotIdx || 0),
                    },
                }));
            }
        });
    }

    _updateCatalogGridOnly() {
        const sc = this.querySelector(".mc-catalog-scroll");
        const countEl = this.querySelector("[data-mc-creative-count]");
        const rail = this.querySelector(".mc-scrollbar");
        if (!sc) return;
        const tabs = this._getResolvedTabs();
        const activeTabId = this._tab || this.getAttribute("tab") || tabs[0].id;
        const curTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
        const mode = this.mode;
        const isFull = mode === "full" || mode === "book";
        const cols = isFull ? 17 : 7;
        const filtered = curTab.id === "search" ? this._filterItems(curTab.items, this._searchQuery) : curTab.items;
        const maxShow = this._searchQuery.trim() ? 340 : (isFull ? 255 : 210);
        const pool = filtered.slice(0, maxShow);
        const minSlots = isFull ? 119 : 56;
        const totalSlots = Math.max(minSlots, Math.ceil(pool.length / cols) * cols);

        const isInteractive = this.getAttribute("interactive") !== "false";
        const existingStore = Array.isArray(this._mcSlots) ? this._mcSlots.filter((s) => s.zone !== "catalog") : [];
        const baseKey = existingStore.length;

        const gridItems = {};
        pool.forEach((id, idx) => { gridItems[idx] = { id, interactive: true }; });
        if (isInteractive) beginSlotCapture("catalog");
        sc.innerHTML = buildGridHtml(cols, totalSlots, gridItems, (it, idx) =>
            it ? `data-mc-slot-id="${escapeHtml(it.id)}" data-mc-slot-zone="catalog" data-mc-slot-idx="${idx}"` : `data-mc-slot-zone="catalog" data-mc-slot-idx="${idx}"`
        );
        if (isInteractive) {
            const captured = endSlotCapture();
            const merged = [...existingStore];
            sc.querySelectorAll(".mc-slot[data-mc-slot-key]").forEach((el) => {
                const localKey = Number(el.dataset.mcSlotKey);
                const entry = captured[localKey];
                if (!entry) return;
                const newKey = merged.length;
                entry.key = newKey;
                el.dataset.mcSlotKey = String(newKey);
                merged.push(entry);
            });
            // Keep key indices aligned for non-catalog slots
            for (let i = 0; i < existingStore.length; i++) existingStore[i].key = i;
            this._mcSlots = merged;
            void baseKey;
        }
        if (countEl) {
            countEl.textContent = `${curTab.title} (${filtered.length})`;
        }
        sc.scrollTop = 0;
        if (rail) bindPixelScrollbar(sc, rail);
    }

    _mkModeBar(activeKey) {
        if (this.getAttribute("show-mode-bar") === "false") return "";
        return `<div class="mc-mode-bar">
            <button type="button" class="mc-mode-btn${activeKey === "full" ? " active" : ""}" data-mc-inv-mode="full" title="全宽创造目录"><img src="${resolveUiAssetUrl("tab_creative_split")}" alt="full" /></button>
            <button type="button" class="mc-mode-btn${activeKey === "split" ? " active" : ""}" data-mc-inv-mode="split" title="双栏视图"><img src="${resolveUiAssetUrl("tab_recipe_book")}" alt="split" /></button>
            <button type="button" class="mc-mode-btn${activeKey === "survival" ? " active" : ""}" data-mc-inv-mode="survival" title="仅背包视图"><img src="${resolveUiAssetUrl("tab_inventory")}" alt="survival" /></button>
            <span class="mc-mode-glyph" title="帮助">?</span>
            <span class="mc-mode-glyph" title="关闭"><img src="${resolveUiAssetUrl("close_button_light")}" width="13" height="13" style="image-rendering:pixelated;" alt="×" /></span>
        </div>`;
    }

    _mkSurvivalPane(filled, modeKey) {
        const d = this._data || {};
        const armorSlots = d.armor
            ? d.armor.map((s) => buildSlotHtml(s)).join("")
            : filled
                ? [
                    buildSlotHtml({ id: "netherite_helmet", trim: "helmet_gold", damage: 50, enchanted: true }),
                    buildSlotHtml({ id: "elytra", damage: 140, enchanted: true }),
                    buildSlotHtml({ id: "netherite_leggings", trim: "leggings_gold", damage: 90, enchanted: true }),
                    buildSlotHtml({ id: "netherite_boots", trim: "boots_gold", damage: 40, enchanted: true }),
                ].join("")
                : [
                    buildSlotHtml({ empty: "helmet", title: "头盔槽" }),
                    buildSlotHtml({ empty: "chestplate", title: "胸甲槽" }),
                    buildSlotHtml({ empty: "leggings", title: "护腿槽" }),
                    buildSlotHtml({ empty: "boots", title: "靴子槽" }),
                ].join("");
        const offhand = d.offhand !== undefined
            ? buildSlotHtml(d.offhand)
            : filled
                ? buildSlotHtml({ id: "shield", damage: 60 })
                : buildSlotHtml({ empty: "shield", title: "副手盾牌槽" });
        const craftItems = d.craftItems || (filled ? { 0: { id: "oak_planks" }, 1: { id: "oak_planks" }, 2: { id: "oak_planks" }, 3: { id: "oak_planks" } } : {});
        const craftOut = d.craftOutput !== undefined ? d.craftOutput : (filled ? { id: "crafting_table" } : null);
        const invItems = d.inventory || (filled ? SAMPLE_INV : {});
        const hotbarItems = d.hotbar || (filled ? SAMPLE_HOTBAR : { 0: { id: "oak_planks", count: 64 } });
        const slotSizeStyle = this.getAttribute("slot-size") ? ` style="--mc-slot-size:${escapeHtml(this.getAttribute("slot-size"))}"` : "";

        return `<div class="mc-gui"${slotSizeStyle}>
            ${this._mkModeBar(modeKey)}
            <div class="mc-panel">
                <div class="mc-inv-top-grid">
                    <div class="mc-inv-armor">${armorSlots}</div>
                    <div class="mc-player-box mc-inv-player">
                        <img src="${resolveItemIconUrl("armor_stand", "128", "entity")}" alt="player" />
                    </div>
                    <div class="mc-inv-offhand">${offhand}</div>
                    <div class="mc-inv-craft-label">合成</div>
                    <div class="mc-inv-craft-grid">${buildGridHtml(2, 4, craftItems)}</div>
                    <span class="mc-progress-arrow mc-inv-craft-arrow" style="width:30px;height:22px;"></span>
                    <div class="mc-inv-craft-out">${buildSlotHtml(craftOut)}</div>
                </div>
                ${buildGridHtml(9, 27, invItems, (it, idx) => `data-mc-slot-zone="inv" data-mc-slot-idx="${idx}"${it ? ` data-mc-slot-id="${escapeHtml(it.id || it.item || "")}"` : ""}`)}
                <div class="mc-inv-hotbar">${buildGridHtml(9, 9, hotbarItems, (it, idx) => `data-mc-slot-zone="hotbar" data-mc-slot-idx="${idx}"${it ? ` data-mc-slot-id="${escapeHtml(it.id || it.item || "")}"` : ""}`)}</div>
            </div>
        </div>`;
    }

    render() {
        this._bindOnce();
        const mode = this.mode;
        const filled = this.getAttribute("filled") !== "false";
        const isInteractive = this.getAttribute("interactive") !== "false";
        if (isInteractive) beginSlotCapture("container");
        if (mode === "survival" || mode === "inv") {
            this.innerHTML = this._mkSurvivalPane(filled, "survival");
            if (isInteractive) hydrateInteractiveContainer(this, endSlotCapture());
            return;
        }

        const tabs = this._getResolvedTabs();
        const activeTabId = this._tab || this.getAttribute("tab") || tabs[0].id;
        const curTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
        const grpSet = new Set(curTab.grouped || []);
        const leftTabsHtml = tabs.slice(0, -1).map((t) => `
            <button type="button" class="mc-tab${t.id === curTab.id ? " active" : ""}" data-mc-creative-tab="${escapeHtml(t.id)}" title="${escapeHtml(t.title)} (${t.items.length})">
                <img src="${resolveUiAssetUrl(t.icon)}" alt="${escapeHtml(t.title)}" />
            </button>
        `).join("");
        const searchTab = tabs[tabs.length - 1];
        const searchBarHtml = curTab.id === "search"
            ? `<div class="mc-anvil-input" style="height:26px;margin-bottom:6px;gap:6px;width:100%;box-sizing:border-box;"><img src="${resolveUiAssetUrl("tab_search")}" width="15" height="15" style="image-rendering:pixelated;filter:grayscale(1) brightness(1.5);" alt="" /><input type="text" data-mc-creative-search value="${escapeHtml(this._searchQuery)}" placeholder="搜索物品（中文 / ID）..." style="flex:1;min-width:0;background:transparent;border:0;outline:none;color:#FFFFFF;font-size:12px;font-family:inherit;" /></div>`
            : "";

        const filteredPool = curTab.id === "search" ? this._filterItems(curTab.items, this._searchQuery) : curTab.items;
        const isFull = mode === "full" || mode === "book";
        const cols = isFull ? 17 : 7;
        const maxShow = isFull ? 255 : 210;
        const pool = filteredPool.slice(0, maxShow);
        const minSlots = isFull ? 119 : 56;
        const totalSlots = Math.max(minSlots, Math.ceil(pool.length / cols) * cols);

        if (isFull) {
            const wideItems = {};
            pool.forEach((id, idx) => {
                wideItems[idx] = { id, interactive: true, groupPlus: !config.creativeCatalog && curTab.id !== "search" && grpSet.has(idx % 28) };
            });
            const wideTabs = leftTabsHtml + `<button type="button" class="mc-tab${searchTab.id === curTab.id ? " active" : ""}" style="margin-left:18px;" data-mc-creative-tab="${escapeHtml(searchTab.id)}" title="搜索所有物品 (${searchTab.items.length})"><img src="${resolveUiAssetUrl(searchTab.icon)}" alt="搜索" /></button>`;
            const wideH = curTab.id === "search" ? 250 : 282;
            const hotbarHtml = buildGridHtml(9, 9, this._data?.hotbar || { 0: { id: "oak_planks", count: 64 } }, (it, idx) => `data-mc-slot-zone="hotbar" data-mc-slot-idx="${idx}"`);
            const catalogHtml = buildGridHtml(cols, totalSlots, wideItems, (it, idx) =>
                it ? `data-mc-slot-id="${escapeHtml(it.id)}" data-mc-slot-zone="catalog" data-mc-slot-idx="${idx}"` : `data-mc-slot-zone="catalog" data-mc-slot-idx="${idx}"`
            );
            this.innerHTML = `<div class="mc-gui" style="--mc-slot-size:${escapeHtml(this.getAttribute("slot-size") || "36px")};">
                <div class="mc-creative-toprow">
                    <div class="mc-creative-tabs">${wideTabs}</div>
                    ${this._mkModeBar("full")}
                </div>
                <div class="mc-panel" style="position:relative;">
                    <div data-mc-creative-count style="text-align:right;margin-bottom:5px;font-size:13px;font-weight:600;color:#4A4A4A;line-height:18px;">${escapeHtml(curTab.title)} (${filteredPool.length})</div>
                    ${searchBarHtml}
                    <div class="mc-catalog-viewport scrollable" style="height:${wideH}px;max-height:${wideH}px;">
                        <div class="mc-catalog-scroll">${catalogHtml}</div>
                        <div class="mc-scrollbar interactive"></div>
                    </div>
                </div>
                <div class="mc-hotbar-dock">
                    <div class="mc-panel">${hotbarHtml}</div>
                </div>
            </div>`;
        } else {
            const gridItems = {};
            pool.forEach((id, idx) => { gridItems[idx] = { id, interactive: true, groupPlus: !config.creativeCatalog && grpSet.has(idx) }; });
            const tabBar = leftTabsHtml + `<button type="button" class="mc-tab${searchTab.id === curTab.id ? " active" : ""}" style="margin-left:auto;" data-mc-creative-tab="${escapeHtml(searchTab.id)}" title="搜索所有物品 (${searchTab.items.length})"><img src="${resolveUiAssetUrl(searchTab.icon)}" alt="搜索" /></button>`;
            const splitH = curTab.id === "search" ? 266 : 298;
            const survivalPaneHtml = this._mkSurvivalPane(false, "split");
            const catalogHtml = buildGridHtml(cols, totalSlots, gridItems, (it, idx) =>
                it ? `data-mc-slot-id="${escapeHtml(it.id)}" data-mc-slot-zone="catalog" data-mc-slot-idx="${idx}"` : `data-mc-slot-zone="catalog" data-mc-slot-idx="${idx}"`
            );
            this.innerHTML = `<div class="mc-bedrock-split">
                <div class="mc-gui">
                    <div class="mc-creative-tabs">${tabBar}</div>
                    <div class="mc-panel">
                        <div data-mc-creative-count style="text-align:right;margin-bottom:5px;font-size:13px;font-weight:600;color:#4A4A4A;line-height:18px;">${escapeHtml(curTab.title)} (${filteredPool.length})</div>
                        ${searchBarHtml}
                        <div class="mc-catalog-viewport scrollable" style="height:${splitH}px;max-height:${splitH}px;">
                            <div class="mc-catalog-scroll">${catalogHtml}</div>
                            <div class="mc-scrollbar interactive"></div>
                        </div>
                    </div>
                </div>
                ${survivalPaneHtml}
            </div>`;
        }

        if (isInteractive) hydrateInteractiveContainer(this, endSlotCapture());

        const sc = this.querySelector(".mc-catalog-scroll");
        const rail = this.querySelector(".mc-scrollbar");
        if (sc && rail) bindPixelScrollbar(sc, rail);
    }
}

/** 5. <mc-chest> */
export class McChestElement extends McBaseElement {
    static get observedAttributes() {
        return ["kind", "title", "show-inventory", "items", "interactive"];
    }

    constructor() {
        super();
        this._items = null;
    }

    set items(val) {
        this._items = val;
        if (this.isConnected) this.render();
    }

    render() {
        const kind = this.getAttribute("kind") || "single";
        const preset = CHEST_PRESETS[kind] || CHEST_PRESETS.single;
        const title = this.getAttribute("title") || preset.title;
        const showInv = this.getAttribute("show-inventory") !== "false";
        const items = this._items ?? parseJsonAttr(this.getAttribute("items"), null) ?? preset.items;
        const isInteractive = this.getAttribute("interactive") !== "false";

        if (isInteractive) beginSlotCapture("container");
        this.innerHTML = `<div class="mc-gui"><div class="mc-panel">
            <div class="mc-gui-header"><span>${escapeHtml(title)}</span><span class="mc-gui-close"></span></div>
            <div style="display:flex;justify-content:center;">${buildGridHtml(preset.cols, preset.slots, items, (_, idx) => `data-mc-slot-zone="container" data-mc-slot-idx="${idx}"`)}</div>
            ${showInv ? `<div class="mc-gui-label">物品栏</div>${buildGridHtml(9, 27, SAMPLE_INV, (_, idx) => `data-mc-slot-zone="inv" data-mc-slot-idx="${idx}"`)}<div class="mc-inv-hotbar">${buildGridHtml(9, 9, SAMPLE_HOTBAR, (_, idx) => `data-mc-slot-zone="hotbar" data-mc-slot-idx="${idx}"`)}</div>` : ""}
        </div></div>`;
        if (isInteractive) hydrateInteractiveContainer(this, endSlotCapture());
    }
}

/** 6. <mc-workstation> (All 11 Bedrock Workstations) */
export class McWorkstationElement extends McBaseElement {
    static get observedAttributes() {
        return ["kind", "mode", "show-inventory", "progress", "burn", "fuel", "bubbles", "rename"];
    }

    constructor() {
        super();
        this._bound = false;
        this._mode = null;
        this._craftTab = "equipment";
        this._craftQuery = "";
        this._craftOut = "diamond_pickaxe";
        this._craftVariantIdx = 0;
        this._furnaceTab = "ore";
        this._furnaceQuery = "";
        this._furnacePair = { out: "iron_ingot", in: "raw_iron" };
        this._stoneInput = "stone";
        this._stoneOut = "chiseled_stone_bricks";
        this._smithingPreset = "trim";
    }

    _getCraftingCatalog() {
        const byOut = config.recipes?.byOutput;
        const groups = { construction: [], equipment: [], items: [], nature: [], search: [] };
        if (byOut && typeof byOut === "object") {
            const seen = new Set();
            const priority = ["diamond_pickaxe", "diamond_sword", "crafting_table", "furnace", "chest", "torch", "stick", "oak_planks", "bed", "shield", "bow", "anvil", "enchanting_table", "brewing_stand", "beacon", "piston", "hopper", "observer", "rail", "tnt", "bookshelf", "lantern", "campfire", "bucket", "cake", "bread", "golden_apple"];
            const allKeys = [...priority.filter((k) => byOut[k]), ...Object.keys(byOut)];
            for (const outId of allKeys) {
                if (seen.has(outId)) continue;
                const list = byOut[outId];
                if (!Array.isArray(list)) continue;
                const craftList = list.filter((r) => (r.t === "shaped" || r.t === "shapeless") && r.s?.includes("crafting_table"));
                if (craftList.length === 0) continue;
                seen.add(outId);
                const cat = classifyCreativeCategory(outId);
                groups[cat].push(outId);
                groups.search.push(outId);
            }
            return groups;
        }
        const fallback = ["diamond_pickaxe", "stick", "white_bed", "red_bed", "torch", "soul_torch", "copper_torch", "lantern", "candle", "crafting_table", "cartography_table", "fletching_table", "smithing_table", "beehive", "campfire", "furnace", "blast_furnace", "smoker", "brewing_stand", "anvil", "grindstone", "enchanting_table", "bookshelf", "chest", "barrel", "ender_chest", "hopper", "dispenser", "dropper"];
        for (const id of fallback) {
            groups[classifyCreativeCategory(id)].push(id);
            groups.search.push(id);
        }
        return groups;
    }

    _getCraftingRecipesFor(outId) {
        const list = config.recipes?.byOutput?.[outId];
        if (Array.isArray(list)) {
            const crafts = list.filter((r) => (r.t === "shaped" || r.t === "shapeless") && r.s?.includes("crafting_table"));
            if (crafts.length > 0) return crafts;
        }
        if (outId === "diamond_pickaxe") {
            return [{ t: "shaped", s: ["crafting_table"], p: ["XXX", " # ", " # "], k: { X: "diamond", "#": "stick" }, out: 1 }];
        }
        return [];
    }

    _getFurnaceCatalog() {
        const byOut = config.recipes?.byOutput;
        const groups = { food: [], ore: [], block: [], search: [] };
        if (byOut && typeof byOut === "object") {
            for (const [outId, list] of Object.entries(byOut)) {
                if (!Array.isArray(list)) continue;
                for (const r of list) {
                    if (r.t !== "furnace") continue;
                    const rec = { out: outId, in: r.in, s: r.s || ["furnace"], count: r.out || 1 };
                    if (rec.s.includes("smoker") || rec.s.includes("campfire")) groups.food.push(rec);
                    else if (rec.s.includes("blast_furnace")) groups.ore.push(rec);
                    else groups.block.push(rec);
                    groups.search.push(rec);
                }
            }
            return groups;
        }
        const fallback = [
            { out: "iron_ingot", in: "raw_iron", s: ["furnace", "blast_furnace"], count: 1 },
            { out: "gold_ingot", in: "raw_gold", s: ["furnace", "blast_furnace"], count: 1 },
            { out: "copper_ingot", in: "raw_copper", s: ["furnace", "blast_furnace"], count: 1 },
            { out: "cooked_beef", in: "beef", s: ["furnace", "smoker", "campfire"], count: 1 },
            { out: "cooked_chicken", in: "chicken", s: ["furnace", "smoker", "campfire"], count: 1 },
            { out: "glass", in: "sand", s: ["furnace"], count: 1 },
            { out: "stone", in: "cobblestone", s: ["furnace"], count: 1 },
            { out: "smooth_stone", in: "stone", s: ["furnace"], count: 1 },
        ];
        for (const rec of fallback) {
            if (rec.s.includes("smoker")) groups.food.push(rec);
            else if (rec.s.includes("blast_furnace")) groups.ore.push(rec);
            else groups.block.push(rec);
            groups.search.push(rec);
        }
        return groups;
    }

    _getStonecutterGroups() {
        const byOut = config.recipes?.byOutput;
        const map = new Map();
        if (byOut && typeof byOut === "object") {
            for (const [outId, list] of Object.entries(byOut)) {
                if (!Array.isArray(list)) continue;
                for (const r of list) {
                    if (r.t === "shapeless" && r.s?.includes("stonecutter") && Array.isArray(r.in) && r.in.length === 1) {
                        const inp = r.in[0];
                        if (!map.has(inp)) map.set(inp, []);
                        map.get(inp).push({ id: outId, count: r.out || 1 });
                    }
                }
            }
        }
        if (map.size === 0) {
            map.set("stone", [
                { id: "chiseled_stone_bricks", count: 1 },
                { id: "stone_slab", count: 2 },
                { id: "stone_stairs", count: 1 },
                { id: "stone_bricks", count: 1 },
                { id: "stone_brick_slab", count: 2 },
                { id: "stone_brick_stairs", count: 1 },
                { id: "stone_brick_wall", count: 1 },
            ]);
            map.set("cobblestone", [
                { id: "cobblestone_slab", count: 2 },
                { id: "stone_stairs", count: 1 },
                { id: "cobblestone_wall", count: 1 },
            ]);
        }
        const featured = ["stone", "cobblestone", "cobbled_deepslate", "blackstone", "copper_block", "quartz_block", "tuff", "sandstone", "prismarine", "mud_bricks"];
        const ordered = [];
        for (const k of featured) {
            if (map.has(k)) ordered.push([k, map.get(k)]);
        }
        for (const [k, v] of map.entries()) {
            if (!featured.includes(k) && v.length >= 3) ordered.push([k, v]);
        }
        return ordered;
    }

    _getSmithingPresets() {
        const presets = [
            {
                key: "trim",
                label: "盔甲纹饰",
                tpl: { id: "silence_armor_trim_smithing_template", title: "寂静盔甲纹饰锻造模板" },
                base: { id: "netherite_chestplate" },
                add: { id: "gold_ingot", count: 8 },
                out: { id: "netherite_chestplate", trim: "chestplate_gold", title: "纹饰成品" },
            },
        ];
        const byOut = config.recipes?.byOutput;
        if (byOut && typeof byOut === "object") {
            const preferred = ["netherite_sword", "netherite_pickaxe", "netherite_chestplate", "netherite_helmet", "netherite_axe", "netherite_leggings", "netherite_boots", "netherite_shovel", "netherite_hoe"];
            for (const outId of preferred) {
                const rec = (byOut[outId] || []).find((r) => r.t === "smithing");
                if (rec) {
                    presets.push({
                        key: outId,
                        label: config.itemNames?.[outId] || outId,
                        tpl: { id: rec.tpl },
                        base: { id: rec.base },
                        add: { id: rec.add },
                        out: { id: outId, count: rec.out > 1 ? rec.out : undefined },
                    });
                }
            }
        }
        return presets;
    }

    _filterIds(list, query) {
        const q = String(query || "").trim().toLowerCase();
        if (!q) return list;
        const qClean = q.replace(/^minecraft:/, "");
        return list.filter((id) => {
            if (id.toLowerCase().includes(qClean)) return true;
            const n = config.itemNames?.[id];
            return Boolean(n && n.toLowerCase().includes(q));
        });
    }

    _bindOnce() {
        if (this._bound) return;
        this._bound = true;
        this.addEventListener("input", (e) => {
            const cInp = e.target.closest("[data-mc-craft-search]");
            if (cInp) {
                this._craftQuery = cInp.value;
                this._updateCraftBookOnly();
                return;
            }
            const fInp = e.target.closest("[data-mc-furnace-search]");
            if (fInp) {
                this._furnaceQuery = fInp.value;
                this._updateFurnaceBookOnly();
            }
        });
        this.addEventListener("click", (e) => {
            const btn = e.target.closest("[data-mc-ws-mode]");
            if (btn) {
                this._mode = btn.dataset.mcWsMode;
                this.setAttribute("mode", this._mode);
                this.dispatchEvent(new CustomEvent("mc-mode-change", { bubbles: true, composed: true, detail: { mode: this._mode, kind: this.getAttribute("kind") } }));
                return;
            }
            const cTab = e.target.closest("[data-mc-craft-tab]");
            if (cTab) {
                this._craftTab = cTab.dataset.mcCraftTab;
                if (this._craftTab !== "search") this._craftQuery = "";
                this.render();
                return;
            }
            const cPick = e.target.closest("[data-mc-craft-pick]");
            if (cPick) {
                const outId = cPick.dataset.mcCraftPick;
                if (this._craftOut === outId) {
                    const list = this._getCraftingRecipesFor(outId);
                    this._craftVariantIdx = list.length > 1 ? (this._craftVariantIdx + 1) % list.length : 0;
                } else {
                    this._craftOut = outId;
                    this._craftVariantIdx = 0;
                }
                this.render();
                return;
            }
            const cVar = e.target.closest("[data-mc-craft-cycle]");
            if (cVar) {
                const list = this._getCraftingRecipesFor(this._craftOut);
                if (list.length > 1) {
                    this._craftVariantIdx = (this._craftVariantIdx + 1) % list.length;
                    this.render();
                }
                return;
            }
            const fTab = e.target.closest("[data-mc-furnace-tab]");
            if (fTab) {
                this._furnaceTab = fTab.dataset.mcFurnaceTab;
                if (this._furnaceTab !== "search") this._furnaceQuery = "";
                this.render();
                return;
            }
            const fPick = e.target.closest("[data-mc-furnace-out]");
            if (fPick) {
                this._furnacePair = { out: fPick.dataset.mcFurnaceOut, in: fPick.dataset.mcFurnaceIn };
                this.render();
                return;
            }
            const sInp = e.target.closest("[data-mc-stone-input]");
            if (sInp) {
                this._stoneInput = sInp.dataset.mcStoneInput;
                const groups = this._getStonecutterGroups();
                const found = groups.find(([k]) => k === this._stoneInput);
                this._stoneOut = found?.[1]?.[0]?.id || "";
                this.render();
                return;
            }
            const sOut = e.target.closest("[data-mc-stone-out]");
            if (sOut) {
                this._stoneOut = sOut.dataset.mcStoneOut;
                this.render();
                return;
            }
            const smPick = e.target.closest("[data-mc-smith-pick]");
            if (smPick) {
                this._smithingPreset = smPick.dataset.mcSmithPick;
                this.render();
            }
        });
    }

    _updateCraftBookOnly() {
        const sc = this.querySelector("[data-mc-craft-scroll]");
        const rail = this.querySelector("[data-mc-craft-rail]");
        const cntEl = this.querySelector("[data-mc-craft-count]");
        if (!sc) return;
        const catalog = this._getCraftingCatalog();
        const rawList = catalog[this._craftTab] || catalog.search;
        const list = this._craftTab === "search" ? this._filterIds(rawList, this._craftQuery) : rawList;
        const shown = list.slice(0, 210);
        const tabLabels = { construction: "建筑", equipment: "装备", items: "物品", nature: "自然", search: "全部配方" };
        if (cntEl) cntEl.textContent = `${tabLabels[this._craftTab] || "配方"} (${list.length})`;
        sc.innerHTML = `<div class="mc-grid" style="--mc-cols:7;--mc-slot-size:38px;">${shown.map((id) => {
            const active = id === this._craftOut;
            const title = config.itemNames?.[id] ? `${config.itemNames[id]} (${id})` : id;
            return `<button type="button" class="mc-slot mc-slot-interactive${active ? " mc-slot-active" : ""}" data-mc-craft-pick="${escapeHtml(id)}" title="点击载入配方：${escapeHtml(title)}" style="padding:0;cursor:pointer;"><span class="mc-icon"><img loading="lazy" src="${resolveItemIconUrl(id, "64")}" alt="${escapeHtml(id)}" /></span></button>`;
        }).join("")}</div>`;
        sc.scrollTop = 0;
        if (rail) bindPixelScrollbar(sc, rail);
    }

    _updateFurnaceBookOnly() {
        const sc = this.querySelector("[data-mc-furnace-scroll]");
        const rail = this.querySelector("[data-mc-furnace-rail]");
        const cntEl = this.querySelector("[data-mc-furnace-count]");
        if (!sc) return;
        const catalog = this._getFurnaceCatalog();
        const rawList = catalog[this._furnaceTab] || catalog.search;
        const q = this._furnaceQuery.trim().toLowerCase();
        const list = q
            ? rawList.filter((r) => r.out.includes(q) || r.in.includes(q) || (config.itemNames?.[r.out] || "").toLowerCase().includes(q) || (config.itemNames?.[r.in] || "").toLowerCase().includes(q))
            : rawList;
        const tabLabels = { food: "食物", ore: "矿石与金属", block: "方块与杂项", search: "全部熔炼" };
        if (cntEl) cntEl.textContent = `${tabLabels[this._furnaceTab] || "熔炼"} (${list.length})`;
        sc.innerHTML = `<div class="mc-grid" style="--mc-cols:7;--mc-slot-size:38px;">${list.map((rec) => {
            const active = this._furnacePair.out === rec.out && this._furnacePair.in === rec.in;
            const inLabel = config.itemNames?.[rec.in] || rec.in;
            const outLabel = config.itemNames?.[rec.out] || rec.out;
            return `<button type="button" class="mc-slot mc-slot-interactive${active ? " mc-slot-active" : ""}" data-mc-furnace-out="${escapeHtml(rec.out)}" data-mc-furnace-in="${escapeHtml(rec.in)}" title="${escapeHtml(`${inLabel} → ${outLabel}`)}" style="padding:0;cursor:pointer;${active ? "" : "background:#6F6F6F;"}"><span class="mc-icon"><img loading="lazy" src="${resolveItemIconUrl(rec.out, "64")}" alt="${escapeHtml(rec.out)}" /></span></button>`;
        }).join("")}</div>`;
        sc.scrollTop = 0;
        if (rail) bindPixelScrollbar(sc, rail);
    }

    _mkWsInv(showLabel = true) {
        if (this.getAttribute("show-inventory") === "false") return "";
        return `${showLabel ? `<div class="mc-gui-label">物品栏</div>` : ""}${buildGridHtml(9, 27, WS_INV_ITEMS, (_, idx) => `data-mc-slot-zone="inv" data-mc-slot-idx="${idx}"`)}<div class="mc-inv-hotbar">${buildGridHtml(9, 9, WS_HOTBAR_ITEMS, (_, idx) => `data-mc-slot-zone="hotbar" data-mc-slot-idx="${idx}"`)}</div>`;
    }

    render() {
        this._bindOnce();
        const isInteractive = this.getAttribute("interactive") !== "false";
        if (isInteractive) beginSlotCapture("container");
        this._renderWorkstationBody();
        if (isInteractive) hydrateInteractiveContainer(this, endSlotCapture());
        const cSc = this.querySelector("[data-mc-craft-scroll]");
        const cRail = this.querySelector("[data-mc-craft-rail]");
        if (cSc && cRail) bindPixelScrollbar(cSc, cRail);
        const fSc = this.querySelector("[data-mc-furnace-scroll]");
        const fRail = this.querySelector("[data-mc-furnace-rail]");
        if (fSc && fRail) bindPixelScrollbar(fSc, fRail);
    }

    _renderWorkstationBody() {
        const kind = (this.getAttribute("kind") || "crafting").toLowerCase();
        const mode = this._mode || this.getAttribute("mode") || "single";
        const isSplit = mode === "split";
        const invHtml = this._mkWsInv(true);

        if (kind === "crafting") {
            const craftRecipes = this._getCraftingRecipesFor(this._craftOut);
            const activeRec = craftRecipes[this._craftVariantIdx % Math.max(1, craftRecipes.length)] || craftRecipes[0] || null;
            const gridData = activeRec
                ? recipeToCraftingGrid(activeRec)
                : { 0: { id: "diamond" }, 1: { id: "diamond" }, 2: { id: "diamond" }, 4: { id: "stick" }, 7: { id: "stick" } };
            const outCount = activeRec && activeRec.out > 1 ? activeRec.out : undefined;
            const outLabel = config.itemNames?.[this._craftOut] || this._craftOut;
            const variantBtn = craftRecipes.length > 1
                ? `<button type="button" data-mc-craft-cycle title="切换同产物其他合成配方" style="margin-left:6px;padding:1px 6px;font-size:11px;font-weight:700;border:1px solid #555;background:#DEDEDE;color:#222;cursor:pointer;">配方 ${(this._craftVariantIdx % craftRecipes.length) + 1}/${craftRecipes.length} ▸</button>`
                : "";
            const rightPane = `<div class="mc-gui">
                <div class="mc-mode-bar">
                    <button type="button" class="mc-mode-btn${isSplit ? " active" : ""}" data-mc-ws-mode="split" title="双栏：配方书 + 工作台"><img src="${resolveUiAssetUrl("tab_recipe_book")}" alt="split" /></button>
                    <button type="button" class="mc-mode-btn${!isSplit ? " active" : ""}" data-mc-ws-mode="single" title="单栏：仅工作台"><img src="${resolveUiAssetUrl("tab_inventory")}" alt="single" /></button>
                    <span class="mc-mode-glyph">?</span>
                    <span class="mc-mode-glyph"><img src="${resolveUiAssetUrl("close_button_light")}" width="13" height="13" style="image-rendering:pixelated;" alt="×" /></span>
                </div>
                <div class="mc-panel">
                    <div style="display:flex;align-items:center;gap:18px;padding:2px 26px 8px 42px;">
                        <div style="display:flex;flex-direction:column;align-items:center;">
                            <div style="font-size:13px;font-weight:600;color:#4A4A4A;margin-bottom:4px;display:flex;align-items:center;">
                                <span>合成</span>${variantBtn}
                            </div>
                            ${buildGridHtml(3, 9, gridData)}
                        </div>
                        <span class="mc-progress-arrow" style="margin-top:18px;width:40px;height:28px;"></span>
                        <span style="margin-top:18px;">${buildSlotHtml({ id: this._craftOut, count: outCount, title: outLabel, large: true })}</span>
                    </div>
                    ${invHtml}
                </div>
            </div>`;
            if (!isSplit) {
                this.innerHTML = rightPane;
                return;
            }
            const catalog = this._getCraftingCatalog();
            const tabDefs = [
                { id: "construction", title: "建筑", icon: "tab_construction" },
                { id: "equipment", title: "装备", icon: "tab_equipment" },
                { id: "items", title: "物品", icon: "tab_items" },
                { id: "nature", title: "自然", icon: "tab_nature" },
            ];
            const rawList = catalog[this._craftTab] || catalog.search;
            const list = this._craftTab === "search" ? this._filterIds(rawList, this._craftQuery) : rawList;
            const shown = list.slice(0, 210);
            const curLabel = tabDefs.find((t) => t.id === this._craftTab)?.title || "全部配方";
            const searchBar = this._craftTab === "search"
                ? `<div class="mc-anvil-input" style="height:26px;margin-bottom:6px;gap:6px;width:100%;box-sizing:border-box;"><img src="${resolveUiAssetUrl("tab_search")}" width="15" height="15" style="image-rendering:pixelated;filter:grayscale(1) brightness(1.5);" alt="" /><input type="text" data-mc-craft-search value="${escapeHtml(this._craftQuery)}" placeholder="搜索配方..." style="flex:1;min-width:0;background:transparent;border:0;outline:none;color:#FFFFFF;font-size:12px;font-family:inherit;" /></div>`
                : "";
            const viewH = this._craftTab === "search" ? 266 : 298;
            this.innerHTML = `<div class="mc-bedrock-split">
                <div class="mc-gui">
                    <div class="mc-creative-tabs">
                        ${tabDefs.map((t) => `<button type="button" class="mc-tab${this._craftTab === t.id ? " active" : ""}" data-mc-craft-tab="${t.id}" title="${t.title} (${(catalog[t.id] || []).length})"><img src="${resolveUiAssetUrl(t.icon)}" alt="${t.title}" /></button>`).join("")}
                        <button type="button" class="mc-tab${this._craftTab === "search" ? " active" : ""}" style="margin-left:auto;" data-mc-craft-tab="search" title="搜索全部配方 (${catalog.search.length})"><img src="${resolveUiAssetUrl("tab_search")}" alt="搜索" /></button>
                    </div>
                    <div class="mc-panel">
                        <div data-mc-craft-count style="text-align:right;margin-bottom:5px;font-size:13px;font-weight:600;color:#4A4A4A;line-height:18px;">${escapeHtml(curLabel)} (${list.length})</div>
                        ${searchBar}
                        <div class="mc-catalog-viewport scrollable" style="height:${viewH}px;max-height:${viewH}px;">
                            <div class="mc-catalog-scroll" data-mc-craft-scroll>
                                <div class="mc-grid" style="--mc-cols:7;--mc-slot-size:38px;">
                                    ${shown.map((id) => {
                                        const active = id === this._craftOut;
                                        const title = config.itemNames?.[id] ? `${config.itemNames[id]} (${id})` : id;
                                        return `<button type="button" class="mc-slot mc-slot-interactive${active ? " mc-slot-active" : ""}" data-mc-craft-pick="${escapeHtml(id)}" title="点击载入配方：${escapeHtml(title)}" style="padding:0;cursor:pointer;"><span class="mc-icon"><img loading="lazy" src="${resolveItemIconUrl(id, "64")}" alt="${escapeHtml(id)}" /></span></button>`;
                                    }).join("")}
                                </div>
                            </div>
                            <div class="mc-scrollbar interactive" data-mc-craft-rail></div>
                        </div>
                    </div>
                </div>
                ${rightPane}
            </div>`;
            return;
        }

        if (kind === "furnace") {
            const burn = this.getAttribute("burn") || "72%";
            const prog = this.getAttribute("progress") || "65%";
            const fIn = this._furnacePair?.in || "raw_iron";
            const fOut = this._furnacePair?.out || "iron_ingot";
            const rightPane = `<div class="mc-gui">
                <div class="mc-mode-bar">
                    <button type="button" class="mc-mode-btn${isSplit ? " active" : ""}" data-mc-ws-mode="split" title="双栏：熔炼配方书 + 熔炉"><img src="${resolveUiAssetUrl("tab_recipe_book")}" alt="split" /></button>
                    <button type="button" class="mc-mode-btn${!isSplit ? " active" : ""}" data-mc-ws-mode="single" title="单栏：仅熔炉"><img src="${resolveUiAssetUrl("tab_inventory")}" alt="single" /></button>
                    <span class="mc-mode-glyph">?</span>
                    <span class="mc-mode-glyph"><img src="${resolveUiAssetUrl("close_button_light")}" width="13" height="13" style="image-rendering:pixelated;" alt="×" /></span>
                </div>
                <div class="mc-panel">
                    <div style="text-align:center;font-size:13px;font-weight:600;color:#4A4A4A;margin-bottom:6px;">熔炉</div>
                    <div style="display:flex;align-items:center;justify-content:center;gap:24px;padding:6px 12px 14px;">
                        <div style="display:flex;flex-direction:column;align-items:center;gap:10px;">
                            ${buildSlotHtml({ id: fIn, count: 32 })}
                            <span class="mc-furnace-flame" style="--mc-burn:${escapeHtml(burn)}"><i></i></span>
                            ${buildSlotHtml({ id: "coal", count: 16 })}
                        </div>
                        <span class="mc-progress-arrow" style="--mc-progress:${escapeHtml(prog)};width:44px;height:30px;"><i></i></span>
                        ${buildSlotHtml({ id: fOut, count: 18, large: true })}
                    </div>
                    ${invHtml}
                </div>
            </div>`;
            if (!isSplit) {
                this.innerHTML = rightPane;
                return;
            }
            const fCat = this._getFurnaceCatalog();
            const fTabs = [
                { id: "food", title: "食物", icon: resolveItemIconUrl("cooked_chicken", "48") },
                { id: "ore", title: "矿石与金属", icon: resolveItemIconUrl("gold_ingot", "48") },
                { id: "block", title: "方块与杂项", icon: resolveItemIconUrl("glass", "48") },
            ];
            const rawList = fCat[this._furnaceTab] || fCat.search;
            const q = this._furnaceQuery.trim().toLowerCase();
            const list = q
                ? rawList.filter((r) => r.out.includes(q) || r.in.includes(q) || (config.itemNames?.[r.out] || "").toLowerCase().includes(q) || (config.itemNames?.[r.in] || "").toLowerCase().includes(q))
                : rawList;
            const curLabel = fTabs.find((t) => t.id === this._furnaceTab)?.title || "全部熔炼";
            const searchBar = this._furnaceTab === "search"
                ? `<div class="mc-anvil-input" style="height:26px;margin-bottom:6px;gap:6px;width:100%;box-sizing:border-box;"><img src="${resolveUiAssetUrl("tab_search")}" width="15" height="15" style="image-rendering:pixelated;filter:grayscale(1) brightness(1.5);" alt="" /><input type="text" data-mc-furnace-search value="${escapeHtml(this._furnaceQuery)}" placeholder="搜索熔炼..." style="flex:1;min-width:0;background:transparent;border:0;outline:none;color:#FFFFFF;font-size:12px;font-family:inherit;" /></div>`
                : "";
            const viewH = this._furnaceTab === "search" ? 248 : 280;
            this.innerHTML = `<div class="mc-bedrock-split">
                <div class="mc-gui">
                    <div class="mc-creative-tabs">
                        ${fTabs.map((t) => `<button type="button" class="mc-tab${this._furnaceTab === t.id ? " active" : ""}" data-mc-furnace-tab="${t.id}" title="${t.title} (${(fCat[t.id] || []).length})"><img src="${t.icon}" alt="${t.title}" /></button>`).join("")}
                        <button type="button" class="mc-tab${this._furnaceTab === "search" ? " active" : ""}" style="margin-left:auto;" data-mc-furnace-tab="search" title="搜索全部熔炼 (${fCat.search.length})"><img src="${resolveUiAssetUrl("tab_search")}" alt="搜索" /></button>
                    </div>
                    <div class="mc-panel">
                        <div data-mc-furnace-count style="display:flex;align-items:center;justify-content:flex-end;gap:6px;margin-bottom:5px;font-size:13px;font-weight:600;color:#4A4A4A;">
                            <span>${escapeHtml(curLabel)} (${list.length})</span>
                        </div>
                        ${searchBar}
                        <div class="mc-catalog-viewport scrollable" style="height:${viewH}px;max-height:${viewH}px;">
                            <div class="mc-catalog-scroll" data-mc-furnace-scroll>
                                <div class="mc-grid" style="--mc-cols:7;--mc-slot-size:38px;">
                                    ${list.map((rec) => {
                                        const active = fOut === rec.out && fIn === rec.in;
                                        const inLabel = config.itemNames?.[rec.in] || rec.in;
                                        const outLabel = config.itemNames?.[rec.out] || rec.out;
                                        return `<button type="button" class="mc-slot mc-slot-interactive${active ? " mc-slot-active" : ""}" data-mc-furnace-out="${escapeHtml(rec.out)}" data-mc-furnace-in="${escapeHtml(rec.in)}" title="${escapeHtml(`${inLabel} → ${outLabel}`)}" style="padding:0;cursor:pointer;${active ? "" : "background:#6F6F6F;"}"><span class="mc-icon"><img loading="lazy" src="${resolveItemIconUrl(rec.out, "64")}" alt="${escapeHtml(rec.out)}" /></span></button>`;
                                    }).join("")}
                                </div>
                            </div>
                            <div class="mc-scrollbar interactive" data-mc-furnace-rail></div>
                        </div>
                    </div>
                </div>
                ${rightPane}
            </div>`;
            return;
        }

        if (kind === "enchanting") {
            this.innerHTML = `<div class="mc-gui"><div class="mc-panel">
                <div class="mc-gui-header" style="margin-bottom:8px;"><span>附魔台</span><span class="mc-gui-close"></span></div>
                <div style="display:grid;grid-template-columns:112px 1fr;gap:12px;align-items:center;width:342px;margin-bottom:8px;">
                    <div style="display:flex;flex-direction:column;align-items:center;gap:12px;">
                        <img src="${resolveItemIconUrl("enchanted_book", "64")}" width="48" height="48" style="image-rendering:pixelated;" alt="book" />
                        <div style="display:flex;gap:6px;">
                            ${buildSlotHtml({ id: "diamond_pickaxe" })}
                            ${buildSlotHtml({ empty: "lapis", title: "青金石槽" })}
                        </div>
                    </div>
                    <div style="border:2px solid #373737;border-right-color:#FFFFFF;border-bottom-color:#FFFFFF;background:#4E4639;display:flex;flex-direction:column;">
                        <div class="mc-enchant-btn"><span style="display:inline-flex;align-items:center;gap:6px;"><img src="${resolveUiAssetUrl("enchant_lvl_1")}" width="20" height="20" alt="" />效率 II ...?</span><span class="mc-enchant-lvl">7</span></div>
                        <div class="mc-enchant-btn"><span style="display:inline-flex;align-items:center;gap:6px;"><img src="${resolveUiAssetUrl("enchant_lvl_2")}" width="20" height="20" alt="" />耐久 III ...?</span><span class="mc-enchant-lvl">18</span></div>
                        <div class="mc-enchant-btn locked"><span style="display:inline-flex;align-items:center;gap:6px;"><img src="${resolveUiAssetUrl("enchant_lvl_3")}" width="20" height="20" alt="" />时运 III ...?</span><span class="mc-enchant-lvl">30</span></div>
                    </div>
                </div>
                ${invHtml}
            </div></div>`;
            return;
        }

        if (kind === "grindstone") {
            this.innerHTML = `<div class="mc-gui"><div class="mc-panel">
                <div class="mc-gui-header"><span>修复与祛魔</span><span class="mc-gui-close"></span></div>
                <div style="display:flex;align-items:center;justify-content:center;gap:34px;width:342px;height:132px;">
                    <div style="display:flex;flex-direction:column;gap:8px;">
                        ${buildSlotHtml({ id: "iron_pickaxe", damage: 180, enchanted: true, title: "待修复/祛魔物品 1" })}
                        ${buildSlotHtml({ id: "iron_pickaxe", damage: 140, title: "待合并物品 2" })}
                    </div>
                    <span class="mc-progress-arrow" style="width:46px;height:32px;"></span>
                    ${buildSlotHtml({ id: "iron_pickaxe", damage: 58, title: "成品" })}
                </div>
                ${invHtml}
            </div></div>`;
            return;
        }

        if (kind === "anvil") {
            const rename = this.getAttribute("rename") || "神级钻石剑";
            this.innerHTML = `<div class="mc-gui"><div class="mc-panel">
                <div style="display:flex;align-items:flex-start;gap:12px;width:342px;margin-bottom:16px;">
                    <img src="${resolveUiAssetUrl("anvil_icon")}" width="58" height="58" style="image-rendering:pixelated;flex-shrink:0;" alt="anvil" />
                    <div style="flex:1;min-width:0;">
                        <div class="mc-gui-header" style="margin-bottom:8px;"><span style="flex:1;text-align:center;">物品修复和命名</span><span class="mc-gui-close"></span></div>
                        <div class="mc-anvil-input" style="background:#8B8B8B;height:32px;font-size:13px;color:#FFFFFF;">${escapeHtml(rename)}</div>
                    </div>
                </div>
                <div style="display:flex;align-items:center;justify-content:space-between;width:342px;padding:0 26px 8px;box-sizing:border-box;">
                    ${buildSlotHtml({ id: "diamond_sword", damage: 520 })}
                    <span class="mc-ui-plus" style="width:28px;height:28px;"></span>
                    ${buildSlotHtml({ id: "enchanted_book", enchanted: true })}
                    <span class="mc-progress-arrow" style="width:42px;height:28px;"></span>
                    ${buildSlotHtml({ id: "diamond_sword", damage: 180, enchanted: true })}
                </div>
                <div style="text-align:right;font-size:12px;font-weight:700;color:#2E7D00;margin-bottom:2px;">附魔花费: 7</div>
                ${invHtml}
            </div></div>`;
            return;
        }

        if (kind === "brewing") {
            const fuel = this.getAttribute("fuel") || "80%";
            const bubbles = this.getAttribute("bubbles") || "68%";
            const prog = this.getAttribute("progress") || "60%";
            this.innerHTML = `<div class="mc-gui"><div class="mc-panel">
                <div class="mc-gui-header" style="margin-bottom:2px;"><span style="flex:1;text-align:center;">酿造台</span><span class="mc-gui-close"></span></div>
                <div class="mc-brewing-stage">
                    <div style="left:10px;top:6px;">${buildSlotHtml({ id: "blaze_powder", count: 12 })}</div>
                    <img src="${resolveUiAssetUrl("brewing_fuel_pipes")}" style="left:48px;top:22px;width:60px;height:44px;image-rendering:pixelated;" alt="" />
                    <span class="mc-brew-fuel-bar" style="left:104px;top:58px;width:44px;height:10px;--mc-fuel:${escapeHtml(fuel)}"><i></i></span>
                    <span class="mc-brew-bubbles" style="left:116px;top:2px;--mc-bubbles:${escapeHtml(bubbles)}"><i></i></span>
                    <div style="left:152px;top:6px;">${buildSlotHtml({ id: "nether_wart", count: 24 })}</div>
                    <img src="${resolveUiAssetUrl("brewing_pipes")}" style="left:138px;top:44px;width:68px;height:54px;image-rendering:pixelated;" alt="" />
                    <span class="mc-brew-arrow" style="left:202px;top:6px;--mc-progress:${escapeHtml(prog)}"><i></i></span>
                    <div style="left:104px;top:80px;">${buildSlotHtml({ id: "potion_healing" })}</div>
                    <div style="left:152px;top:98px;">${buildSlotHtml({ id: "potion_healing" })}</div>
                    <div style="left:200px;top:80px;">${buildSlotHtml({ empty: "bottle", title: "药水瓶槽" })}</div>
                </div>
                ${invHtml}
            </div></div>`;
            return;
        }

        if (kind === "cartography") {
            this.innerHTML = `<div style="display:inline-flex;align-items:flex-start;">
                <div class="mc-gui"><div class="mc-panel">
                    <div style="text-align:center;font-size:13px;font-weight:600;color:#4A4A4A;margin-bottom:4px;">制图台</div>
                    <div style="font-size:12px;color:#4A4A4A;margin-bottom:3px;">地图名称</div>
                    <div class="mc-anvil-input" style="width:342px;box-sizing:border-box;margin-bottom:12px;height:34px;font-size:13px;background:#5E5E5E;border:2px solid #000000;box-shadow:inset 1px 1px 0 #3C3C3C;">主世界地图 #0</div>
                    <div style="display:flex;align-items:center;justify-content:space-between;width:342px;margin-bottom:10px;">
                        <div style="display:flex;flex-direction:column;align-items:center;gap:6px;">
                            ${buildSlotHtml({ id: "filled_map", title: "地图槽" })}
                            <span class="mc-ui-plus" style="width:22px;height:22px;"></span>
                            ${buildSlotHtml({ id: "glass_pane", count: 4, title: "纸 / 玻璃板 / 空地图" })}
                        </div>
                        <span class="mc-progress-arrow" style="width:36px;height:26px;"></span>
                        <img src="${resolveUiAssetUrl("cartography_table_glass")}" width="124" height="124" style="image-rendering:pixelated;border:2px solid #000;" alt="map preview" />
                        <span class="mc-progress-arrow" style="width:36px;height:26px;"></span>
                        ${buildSlotHtml({ id: "filled_map", large: true, title: "成品地图" })}
                    </div>
                    ${invHtml}
                </div></div>
                <div class="mc-side-tab">
                    <img src="${resolveUiAssetUrl("close_button_light")}" width="13" height="13" style="image-rendering:pixelated;" alt="×" />
                    <span style="font-size:14px;font-weight:700;line-height:1;">?</span>
                </div>
            </div>`;
            return;
        }

        if (kind === "smithing") {
            const presets = this._getSmithingPresets();
            const cur = presets.find((p) => p.key === this._smithingPreset) || presets[0];
            this.innerHTML = `<div class="mc-gui">
                <div class="mc-mode-bar">
                    <span class="mc-mode-glyph">?</span>
                    <span class="mc-mode-glyph"><img src="${resolveUiAssetUrl("close_button_light")}" width="13" height="13" style="image-rendering:pixelated;" alt="×" /></span>
                </div>
                <div class="mc-panel">
                    ${presets.length > 1 ? `<div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px;max-width:342px;">
                        ${presets.slice(0, 7).map((p) => `<button type="button" data-mc-smith-pick="${escapeHtml(p.key)}" title="${escapeHtml(p.label)}" style="display:inline-flex;align-items:center;gap:4px;padding:2px 6px;font-size:11px;font-weight:700;border:2px solid ${p.key === cur.key ? "#3c8527" : "#666"};background:${p.key === cur.key ? "#d9f0ce" : "#d8d8d8"};color:#222;cursor:pointer;"><img src="${resolveItemIconUrl(p.out.id, "48")}" width="16" height="16" style="image-rendering:pixelated;" alt="" /><span>${escapeHtml(p.label)}</span></button>`).join("")}
                    </div>` : ""}
                    <div style="display:flex;align-items:center;justify-content:space-between;width:342px;padding:2px 4px 12px;box-sizing:border-box;">
                        <div>
                            <div style="display:flex;align-items:center;gap:14px;margin-bottom:14px;">
                                <img src="${resolveUiAssetUrl("smithing_icon")}" width="52" height="52" style="image-rendering:pixelated;" alt="smithing" />
                                <span style="font-size:15px;font-weight:600;color:#4A4A4A;">升级装备</span>
                            </div>
                            <div style="display:flex;align-items:center;gap:10px;">
                                <div style="display:inline-flex;">
                                    ${buildSlotHtml(cur.tpl)}
                                    ${buildSlotHtml(cur.base)}
                                    ${buildSlotHtml(cur.add)}
                                </div>
                                <span class="mc-progress-arrow" style="width:36px;height:24px;"></span>
                                ${buildSlotHtml(cur.out)}
                            </div>
                        </div>
                        <img src="${resolveItemIconUrl("armor_stand", "128", "entity")}" width="76" height="106" style="object-fit:contain;image-rendering:pixelated;" alt="armor stand" />
                    </div>
                    ${invHtml}
                </div>
            </div>`;
            return;
        }

        if (kind === "beacon") {
            const efBtn = (ef, label) => {
                const u = resolveEffectIconUrl(ef);
                return `<span class="mc-beacon-btn locked" style="width:38px;height:38px;" title="${escapeHtml(label)}">${u ? `<img src="${u}" width="24" height="24" alt="${ef}" />` : ""}</span>`;
            };
            this.innerHTML = `<div class="mc-gui"><div class="mc-panel" style="padding:4px 14px 8px;">
                <div style="display:flex;align-items:flex-start;justify-content:center;gap:10px;">
                    <div style="width:14px;"></div>
                    <div class="mc-beacon-panel-dark">
                        <div class="mc-beacon-col">
                            <div class="mc-beacon-title">主要效果</div>
                            <div class="mc-beacon-row"><img class="mc-beacon-pyramid" src="${resolveUiAssetUrl("pyramid_level_1")}" alt="tier1" /><div class="mc-beacon-row-btns">${efBtn("speed", "速度")}${efBtn("haste", "急迫")}</div></div>
                            <div class="mc-beacon-row"><img class="mc-beacon-pyramid" src="${resolveUiAssetUrl("pyramid_level_2")}" alt="tier2" /><div class="mc-beacon-row-btns">${efBtn("resistance", "抗性")}${efBtn("jump_boost", "跳跃提升")}</div></div>
                            <div class="mc-beacon-row"><img class="mc-beacon-pyramid" src="${resolveUiAssetUrl("pyramid_level_3")}" alt="tier3" /><div class="mc-beacon-row-btns">${efBtn("strength", "力量")}</div></div>
                        </div>
                        <div class="mc-beacon-col">
                            <div class="mc-beacon-title">次要效果</div>
                            <img class="mc-beacon-pyramid" src="${resolveUiAssetUrl("pyramid_level_4")}" style="width:46px;height:38px;margin:2px 0 4px;" alt="tier4" />
                            <div class="mc-beacon-row-btns">${efBtn("regeneration", "生命恢复")}</div>
                        </div>
                    </div>
                    <span class="mc-gui-close" style="margin-top:4px;"></span>
                </div>
                <div style="display:flex;align-items:center;justify-content:center;gap:6px;margin:14px 0 14px;">
                    ${["netherite_ingot", "emerald", "diamond", "gold_ingot", "iron_ingot"].map((m, idx) =>
                        `<img src="${resolveItemIconUrl(m, "48")}" width="28" height="28" style="image-rendering:pixelated;" title="${m}" />` +
                        (idx < 4 ? `<img src="${resolveUiAssetUrl("beacon_separator")}" width="8" height="26" style="image-rendering:pixelated;" alt="" />` : "")
                    ).join("")}
                    <span style="margin-left:10px;">${buildSlotHtml({ id: "diamond", count: 8, title: "支付矿物" })}</span>
                    <span class="mc-beacon-btn locked" style="width:40px;height:40px;margin-left:6px;" title="确认"><img src="${resolveUiAssetUrl("beacon_confirm")}" width="26" height="26" alt="confirm" /></span>
                    <span class="mc-beacon-btn" style="width:40px;height:40px;" title="取消"><img src="${resolveUiAssetUrl("beacon_cancel")}" width="26" height="26" alt="cancel" /></span>
                </div>
                <div style="display:flex;flex-direction:column;align-items:center;">${this._mkWsInv(false)}</div>
            </div></div>`;
            return;
        }

        if (kind === "loom") {
            const loomPats = ["border", "circle", "cross", "diagonal_left", "diagonal_right", "diagonal_up_left", "diagonal_up_right", "gradient", "gradient_up", "half_horizontal", "half_horizontal_bottom", "half_vertical", "half_vertical_right", "rhombus", "small_stripes", "square_bottom_left", "square_bottom_right", "square_top_left", "square_top_right", "straight_cross", "stripe_bottom", "stripe_center", "stripe_downleft", "stripe_downright", "stripe_left", "stripe_middle", "stripe_right", "stripe_top", "triangle_bottom", "triangle_top", "triangles_bottom", "triangles_top"];
            this.innerHTML = `<div class="mc-bedrock-split">
                <div class="mc-gui" style="margin-top:30px;"><div class="mc-panel">
                    <div class="mc-charcoal-well" style="width:254px;">
                        <div style="display:grid;grid-template-columns:repeat(7,34px);gap:1px;">
                            ${loomPats.map((pat) => `
                                <span class="mc-loom-tile${pat === "cross" ? " active" : ""}" title="${pat}">
                                    <span class="mc-banner" style="--mc-banner-width:13px;--mc-banner-base:#4A4A4A;--mc-banner-fabric:url('${resolveBannerAssetUrl("base.png")}')">
                                        <i style="--mc-layer-color:#FFFFFF;--mc-layer-mask:url('${resolveBannerAssetUrl(`${pat}.png`)}')"></i>
                                    </span>
                                </span>
                            `).join("")}
                        </div>
                    </div>
                </div></div>
                <div class="mc-gui">
                    <div class="mc-mode-bar" style="height:34px;box-sizing:border-box;">
                        <span class="mc-mode-glyph">?</span>
                        <span class="mc-mode-glyph"><img src="${resolveUiAssetUrl("close_button_light")}" width="13" height="13" style="image-rendering:pixelated;" alt="×" /></span>
                    </div>
                    <div class="mc-panel">
                        <div style="text-align:center;font-size:13px;font-weight:600;color:#4A4A4A;margin-bottom:8px;">织布机</div>
                        <div style="display:flex;align-items:center;justify-content:center;gap:12px;width:342px;padding:6px 4px 10px;box-sizing:border-box;">
                            <div style="display:inline-flex;gap:3px;">
                                ${buildSlotHtml({ empty: "banner", title: "旗帜槽" })}
                                ${buildSlotHtml({ empty: "dye", title: "染料槽" })}
                                ${buildSlotHtml({ empty: "pattern", title: "图案槽" })}
                            </div>
                            <span class="mc-progress-arrow" style="width:36px;height:26px;"></span>
                            ${buildSlotHtml({ id: "white_wool", title: "成品旗帜槽" })}
                            <div class="mc-loom-preview">
                                <span class="mc-banner" style="--mc-banner-width:26px;--mc-banner-base:#B02E26;--mc-banner-fabric:url('${resolveBannerAssetUrl("base.png")}')">
                                    <i style="--mc-layer-color:#FED83D;--mc-layer-mask:url('${resolveBannerAssetUrl("cross.png")}')"></i>
                                </span>
                            </div>
                        </div>
                        ${invHtml}
                    </div>
                </div>
            </div>`;
            return;
        }

        if (kind === "stonecutter") {
            const groups = this._getStonecutterGroups();
            const activeGroup = groups.find(([k]) => k === this._stoneInput) || groups[0];
            const inputId = activeGroup[0];
            const recipes = activeGroup[1];
            const curOut = recipes.find((r) => r.id === this._stoneOut) || recipes[0];
            this.innerHTML = `<div class="mc-bedrock-split">
                <div class="mc-gui" style="margin-top:32px;"><div class="mc-panel">
                    <div style="display:flex;flex-wrap:wrap;gap:3px;max-width:214px;margin-bottom:6px;">
                        ${groups.slice(0, 12).map(([k]) => {
                            const lbl = config.itemNames?.[k] || k;
                            const isAct = k === inputId;
                            return `<button type="button" data-mc-stone-input="${escapeHtml(k)}" title="切换输入石材：${escapeHtml(lbl)}" style="width:32px;height:32px;padding:2px;display:inline-flex;align-items:center;justify-content:center;border:2px solid ${isAct ? "#3c8527" : "#555"};background:${isAct ? "#d9f0ce" : "#8b8b8b"};cursor:pointer;"><img src="${resolveItemIconUrl(k, "48")}" width="24" height="24" style="image-rendering:pixelated;" alt="${escapeHtml(k)}" /></button>`;
                        }).join("")}
                    </div>
                    <div class="mc-stone-well">
                        ${recipes.map((r) => {
                            const lbl = config.itemNames?.[r.id] || r.id;
                            const isAct = curOut && r.id === curOut.id;
                            return `<button type="button" class="mc-stone-tile${isAct ? " active" : ""}" data-mc-stone-out="${escapeHtml(r.id)}" title="${escapeHtml(`${lbl} ×${r.count}`)}" style="padding:0;cursor:pointer;">
                                <img src="${resolveItemIconUrl(r.id, "64")}" alt="${escapeHtml(r.id)}" />
                                ${r.count > 1 ? `<span class="mc-count">${r.count}</span>` : ""}
                            </button>`;
                        }).join("")}
                    </div>
                </div></div>
                <div class="mc-gui">
                    <div class="mc-close-tab-top"><img src="${resolveUiAssetUrl("close_button_light")}" width="13" height="13" style="image-rendering:pixelated;" alt="×" /></div>
                    <div class="mc-panel">
                        <div style="text-align:center;font-size:13px;font-weight:600;color:#4A4A4A;margin-bottom:14px;">切石机</div>
                        <div style="display:flex;align-items:center;justify-content:center;gap:18px;width:342px;padding:10px 10px 22px;box-sizing:border-box;">
                            ${buildSlotHtml({ id: inputId, count: 64, title: config.itemNames?.[inputId] || inputId })}
                            <span class="mc-progress-arrow" style="width:40px;height:26px;"></span>
                            ${buildSlotHtml(curOut ? { id: curOut.id, count: curOut.count > 1 ? curOut.count : undefined, large: true, title: config.itemNames?.[curOut.id] || curOut.id } : null)}
                        </div>
                        ${this.getAttribute("show-inventory") !== "false" ? `<div class="mc-gui-label">物品栏</div>${buildGridHtml(9, 27, {})}<div class="mc-inv-hotbar">${buildGridHtml(9, 9, { 0: { id: inputId, count: 64 }, 1: { id: "oak_planks", count: 64 }, 2: { id: "oak_planks", count: 64 } })}</div>` : ""}
                    </div>
                </div>
            </div>`;
        }
    }
}

/** 7. <mc-book> */
export class McBookElement extends McBaseElement {
    static get observedAttributes() {
        return ["mode", "title", "author", "page", "pages"];
    }

    constructor() {
        super();
        this._bound = false;
        this._spread = 0;
        this._mode = null;
    }

    _bindOnce() {
        if (this._bound) return;
        this._bound = true;
        this.addEventListener("click", (e) => {
            const modeBtn = e.target.closest("[data-mc-book-mode]");
            if (modeBtn) {
                this._mode = modeBtn.dataset.mcBookMode;
                this.setAttribute("mode", this._mode);
                this.render();
                return;
            }
            const turnBtn = e.target.closest("[data-mc-book-turn]");
            if (turnBtn) {
                const delta = Number(turnBtn.dataset.mcBookTurn) || 0;
                this._spread = Math.max(0, this._spread + delta);
                this.render();
            }
        });
    }

    render() {
        this._bindOnce();
        const mode = this._mode || this.getAttribute("mode") || "edit";
        const defaultPages = [
            "基岩版冒险笔记\n\n第 1 天：\n在主世界出生点附近收集橡木原木与圆石，搭建了第一座庇护所。",
            "第 2 天：\n深入深板岩矿洞挖掘钻石，制作了附魔台与锻造台。\n\n下一站：下界堡垒！",
            "第 3 天：\n在织布机里设计了红金苦力怕王旗，并在锻造台为下界合金甲镶嵌了静谧纹饰。",
            "第 4 天：\n探索试炼密室，获取重锤核心与旋风棒！",
        ];
        const pages = parseJsonAttr(this.getAttribute("pages"), null) || defaultPages;
        const maxSpread = Math.max(0, Math.ceil(pages.length / 2) - 1);
        const spread = Math.min(maxSpread, Math.max(0, this._spread || Number(this.getAttribute("page")) || 0));
        this._spread = spread;

        if (mode === "sign") {
            const title = this.getAttribute("title") || "[在此处输入书名]";
            const author = this.getAttribute("author") || "未知作者";
            this.innerHTML = `<div class="mc-book-wrap">
                <div class="mc-book-cover">
                    <span class="mc-book-close" data-mc-book-mode="edit" title="返回编辑"></span>
                    <div style="text-align:center;font-size:15px;margin-bottom:18px;">输入书名：</div>
                    <div style="text-align:center;font-size:14px;color:#C8B39B;margin-bottom:22px;">${escapeHtml(title)}</div>
                    <div style="font-size:13px;margin-bottom:20px;"><span style="color:#BFA992;">作者</span>&nbsp;&nbsp;${escapeHtml(author)}</div>
                    <div style="font-size:14px;line-height:1.65;">注意！在你签名后，书籍将无法再修改。</div>
                </div>
                <div class="mc-book-btn-row">
                    <button type="button" class="mc-book-btn disabled" disabled>签名并关闭</button>
                    <button type="button" class="mc-book-btn" data-mc-book-mode="edit">取消</button>
                </div>
            </div>`;
            return;
        }

        const leftIdx = spread * 2;
        const rightIdx = leftIdx + 1;
        const leftText = pages[leftIdx] ?? "";
        const rightText = pages[rightIdx] ?? "";
        const totalP = Math.max(2, pages.length);

        this.innerHTML = `<div class="mc-book-wrap">
            <div class="mc-book-spread">
                <div class="mc-book-page left">
                    ${mode === "edit" ? `<div class="mc-book-page-num">第 ${leftIdx + 1} 页 共 ${totalP} 页</div>` : ""}
                    <div class="mc-book-body">${fmtOrEscape(leftText)}</div>
                    ${mode === "edit" ? `<img class="mc-book-edit-icon" src="${resolveUiAssetUrl("book_edit")}" alt="编辑左页" title="编辑左页" />` : ""}
                    ${spread > 0 ? `<img class="mc-book-turn left" data-mc-book-turn="-1" src="${resolveUiAssetUrl("book_page_left")}" alt="上一页" title="上一页" />` : ""}
                </div>
                <div class="mc-book-spine"></div>
                <div class="mc-book-page right">
                    <span class="mc-book-close" title="关闭"></span>
                    ${mode === "edit" ? `<div class="mc-book-page-num">第 ${rightIdx + 1} 页 共 ${totalP} 页</div>` : ""}
                    <div class="mc-book-body"${mode === "read" ? ' style="padding-top:16px;"' : ""}>${fmtOrEscape(rightText)}</div>
                    ${mode === "edit" ? `<img class="mc-book-edit-icon" src="${resolveUiAssetUrl("book_edit")}" alt="编辑右页" title="编辑右页" />` : ""}
                    ${spread < maxSpread ? `<img class="mc-book-turn right" data-mc-book-turn="1" src="${resolveUiAssetUrl("book_page_right")}" alt="下一页" title="下一页" />` : ""}
                </div>
            </div>
            ${mode === "edit" ? `<div class="mc-book-btn-row"><button type="button" class="mc-book-btn" data-mc-book-mode="sign">签名</button></div>` : ""}
        </div>`;
    }
}

/** 8. <mc-hud> */
export class McHudElement extends McBaseElement {
    static get observedAttributes() {
        return ["kind", "value", "max", "effects", "ambient"];
    }

    _mkPips(val, max, bgName, fullName, halfName, emptyName = "") {
        const count = Math.ceil(max / 2);
        return `<div class="mc-hud-row">${Array.from({ length: count }, (_, i) => {
            const rem = val - i * 2;
            const fg = rem >= 2 ? fullName : rem === 1 ? halfName : emptyName;
            const bgStyle = bgName ? ` style="background-image:url('${resolveUiAssetUrl(bgName)}')"` : "";
            return `<span class="mc-hud-pip"${bgStyle}>${fg ? `<img src="${resolveUiAssetUrl(fg)}" alt="" />` : ""}</span>`;
        }).join("")}</div>`;
    }

    render() {
        const kind = (this.getAttribute("kind") || "full").toLowerCase();
        const val = this.hasAttribute("value") ? Number(this.getAttribute("value")) : 15;
        const max = this.hasAttribute("max") ? Number(this.getAttribute("max")) : 20;

        if (kind === "hearts") { this.innerHTML = this._mkPips(val, max, "heart_background", "heart", "heart_half"); return; }
        if (kind === "absorption") { this.innerHTML = this._mkPips(val, max, "heart_background", "absorption_heart", "absorption_heart_half"); return; }
        if (kind === "poison") { this.innerHTML = this._mkPips(val, max, "heart_background", "poison_heart", "poison_heart_half"); return; }
        if (kind === "wither") { this.innerHTML = this._mkPips(val, max, "heart_background", "wither_heart", "wither_heart_half"); return; }
        if (kind === "freeze") { this.innerHTML = this._mkPips(val, max, "heart_background", "freeze_heart", "freeze_heart_half"); return; }
        if (kind === "armor") { this.innerHTML = this._mkPips(val, max, "", "armor_full", "armor_half", "armor_empty"); return; }
        if (kind === "hunger") { this.innerHTML = this._mkPips(val, max, "hunger_background", "hunger_full", "hunger_half"); return; }
        if (kind === "bubbles") { this.innerHTML = this._mkPips(val, max, "", "bubble", "bubble_pop"); return; }
        if (kind === "xp") {
            const pct = Math.max(0, Math.min(100, this.hasAttribute("value") ? Number(this.getAttribute("value")) : 68));
            this.innerHTML = `<div class="mc-xp-bar" style="--mc-xp-width:180px;--mc-xp-pct:${pct}%"><i></i></div>`;
            return;
        }
        if (kind === "effects") {
            const list = (this.getAttribute("effects") || "speed,strength,regeneration,night_vision,fire_resistance,conduit_power")
                .split(",").map((s) => s.trim()).filter(Boolean);
            const forceAmbient = this.hasAttribute("ambient");
            this.innerHTML = `<div style="display:flex;gap:6px;flex-wrap:wrap;">${list.map((ef, i) => {
                const u = resolveEffectIconUrl(ef);
                const amb = forceAmbient || (!this.hasAttribute("effects") && i >= 4);
                return u ? `<span class="mc-effect-badge${amb ? " ambient" : ""}" title="${escapeHtml(ef)}"><img src="${u}" alt="${escapeHtml(ef)}" /></span>` : "";
            }).join("")}</div>`;
            return;
        }

        // Default `full` HUD showcase
        this.innerHTML = `<div style="display:flex;flex-direction:column;gap:6px;">
            ${this._mkPips(17, 20, "", "armor_full", "armor_half", "armor_empty")}
            ${this._mkPips(15, 20, "heart_background", "heart", "heart_half")}
            ${this._mkPips(15, 20, "heart_background", "absorption_heart", "absorption_heart_half")}
            ${this._mkPips(15, 20, "heart_background", "poison_heart", "poison_heart_half")}
            ${this._mkPips(15, 20, "heart_background", "wither_heart", "wither_heart_half")}
            ${this._mkPips(15, 20, "heart_background", "freeze_heart", "freeze_heart_half")}
            ${this._mkPips(17, 20, "hunger_background", "hunger_full", "hunger_half")}
            ${this._mkPips(13, 20, "", "bubble", "bubble_pop")}
            <div class="mc-xp-bar" style="--mc-xp-width:180px;--mc-xp-pct:68%"><i></i></div>
        </div>`;
    }
}

/** 9. <mc-hotbar-nav> */
export class McHotbarNavElement extends McBaseElement {
    static get observedAttributes() {
        return ["active", "items", "slot-size"];
    }

    constructor() {
        super();
        this._items = null;
        this._bound = false;
        this._tip = null;
    }

    get items() {
        return this._items || parseJsonAttr(this.getAttribute("items"), []);
    }

    set items(val) {
        this._items = Array.isArray(val) ? val : null;
        if (this.isConnected) this.render();
    }

    _ensureTooltip() {
        if (this._tip && this._tip.isConnected) return this._tip;
        const tip = document.createElement("mc-tooltip");
        tip.setAttribute("floating", "");
        tip.hidden = true;
        document.body.appendChild(tip);
        this._tip = tip;
        return tip;
    }

    _bindOnce() {
        if (this._bound) return;
        this._bound = true;
        this.addEventListener("click", (e) => {
            const slot = e.target.closest("[data-nav-key]");
            if (!slot) return;
            const key = slot.dataset.navKey;
            const navItem = this.items.find((x) => x.key === key);
            if (!navItem) return;
            const ev = new CustomEvent("mc-nav-select", {
                bubbles: true,
                composed: true,
                cancelable: true,
                detail: { key, item: navItem },
            });
            const allowed = this.dispatchEvent(ev);
            if (allowed && navItem.href && !slot.querySelector("a.mc-slot-link")) {
                location.href = navItem.href;
            }
        });
        this.addEventListener("pointermove", (e) => {
            const slot = e.target.closest("[data-nav-key]");
            if (!slot) {
                if (this._tip) this._tip.hide();
                return;
            }
            const navItem = this.items.find((x) => x.key === slot.dataset.navKey);
            if (!navItem) return;
            const tip = this._ensureTooltip();
            tip.show({
                title: navItem.label || navItem.key,
                rarity: navItem.rarity || "rare",
                lines: navItem.desc ? [navItem.desc] : [],
                muted: navItem.muted || "",
            }, e.clientX, e.clientY);
        });
        this.addEventListener("pointerleave", () => {
            if (this._tip) this._tip.hide();
        });
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        if (this._tip && this._tip.isConnected) this._tip.remove();
        this._tip = null;
    }

    render() {
        this._bindOnce();
        const list = this.items;
        const activeKey = this.getAttribute("active") || "";
        const slotSize = this.getAttribute("slot-size") || "44px";
        const slotsHtml = Array.from({ length: 9 }, (_, i) => {
            const it = list[i];
            if (!it) return buildSlotHtml(null);
            const isActive = it.key === activeKey;
            const spec = {
                id: it.icon,
                category: it.category || "item",
                trim: it.trim || "",
                enchanted: Boolean(it.enchanted),
                banner: it.banner || null,
                active: isActive,
                interactive: true,
                href: it.externalHref || "",
                suppressNativeTitle: true,
            };
            return buildSlotHtml(spec, `data-nav-key="${escapeHtml(it.key)}" role="button" tabindex="0" aria-label="${escapeHtml(it.label || it.key)}"`);
        }).join("");

        this.innerHTML = `<div class="mc-hotbar-nav-wrap">
            <div class="mc-gui mc-hotbar-dock" style="--mc-slot-size:${escapeHtml(slotSize)};">
                <div class="mc-panel">
                    <div class="mc-grid" style="--mc-cols:9;">${slotsHtml}</div>
                </div>
            </div>
        </div>`;
    }
}

export function registerMcUiComponents() {
    if (typeof customElements === "undefined") return;
    const defs = [
        ["mc-slot", McSlotElement],
        ["mc-grid", McGridElement],
        ["mc-tooltip", McTooltipElement],
        ["mc-text", McTextElement],
        ["mc-inventory", McInventoryElement],
        ["mc-chest", McChestElement],
        ["mc-workstation", McWorkstationElement],
        ["mc-book", McBookElement],
        ["mc-hud", McHudElement],
        ["mc-hotbar-nav", McHotbarNavElement],
    ];
    for (const [tag, ctor] of defs) {
        if (!customElements.get(tag)) {
            customElements.define(tag, ctor);
        }
    }
}

if (typeof window !== "undefined") {
    registerMcUiComponents();
    syncUiCssVars();
}

export { calcDurability, getMaxDurability };
