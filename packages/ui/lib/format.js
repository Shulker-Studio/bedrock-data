/*
 * lib/format.js — 自 packages/ui/index.js 拆分而来，保持原有行为与导出不变。
 */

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

export const OBFUSCATE_BUCKETS = Object.freeze({
    1: "!',.:;i|¡",
    2: "`lí",
    3: "\"()*I[]t{}",
    4: "<>fkªº▌⌡°ⁿ²",
    5: "#$%&+-/0123456789=?ABCDEFGHJKLMNOPQRSTUVWXYZ\\^_abcdeghjmnopqrsuvwxyzÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥ƒáóúñÑ¿¬½¼│┤╡╕╛┐┘∈±≥≤÷∙■",
    6: "@~«»≡≈√",
    7: "░╢╖╣║╗╝╜∅⌠",
    8: "░▒▓└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┌█▄▌▐▀",
});

export const OBFUSCATE_WIDTH_MAP = (() => {
    const map = new Map();
    for (const [w, chars] of Object.entries(OBFUSCATE_BUCKETS)) {
        const width = Number(w);
        for (const ch of chars) {
            if (!map.has(ch)) map.set(ch, width);
        }
    }
    return map;
})();

export function getObfuscateWidth(ch) {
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

export function randomObfuscateGlyph(width) {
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

export let obfuscateTimer = 0;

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

export function fmtOrEscape(s) {
    const str = String(s ?? "");
    if (!str.includes("§")) return escapeHtml(str);
    if (str.includes("§k") || str.includes("§K")) startMcObfuscation();
    return formatMcText(str);
}
