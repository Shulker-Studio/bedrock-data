import * as fs from "fs";
import * as path from "path";
import { decodePng, encodePng, type RgbaImage } from "./pngCodec.ts";
import { decodeTga } from "./tga.ts";

export interface OverlayManifest {
    glint: string | null;
    trims: {
        dir: string;
        slots: string[];
        palettes: string[];
        patterns: string[];
        patternsDir: string;
        armorDir: string;
        armorMaterials: string[];
        wearables: string[];
        palettesJson: string | null;
    };
    banner: {
        dir: string;
        base: string | null;
        patterns: string[];
        shortCodes: Record<string, string>;
        colors: Record<string, string>;
        colorOrder: string[];
    };
}

export const TRIM_SLOTS = ["helmet", "chestplate", "leggings", "boots"] as const;

export const BANNER_COLOR_HEX: Record<string, string> = {
    black: "#1D1D21",
    red: "#B02E26",
    green: "#5E7C16",
    brown: "#835432",
    blue: "#3C44AA",
    purple: "#8932B8",
    cyan: "#169C9C",
    light_gray: "#9D9D97",
    gray: "#474F52",
    pink: "#F38BAA",
    lime: "#80C71F",
    yellow: "#FED83D",
    light_blue: "#3AB3DA",
    magenta: "#C74EBD",
    orange: "#F9801D",
    white: "#F9FFFE",
};

/** Official Bedrock banner/dye base color order (0=black .. 15=white) */
export const BANNER_COLOR_ORDER: readonly string[] = [
    "black",
    "red",
    "green",
    "brown",
    "blue",
    "purple",
    "cyan",
    "light_gray",
    "gray",
    "pink",
    "lime",
    "yellow",
    "light_blue",
    "magenta",
    "orange",
    "white",
];

/** Official Minecraft banner pattern short codes -> canonical pattern filename */
export const BANNER_SHORT_CODES: Record<string, string> = {
    b: "base",
    bs: "stripe_bottom",
    ts: "stripe_top",
    ls: "stripe_left",
    rs: "stripe_right",
    cs: "stripe_center",
    ms: "stripe_middle",
    drs: "stripe_downright",
    dls: "stripe_downleft",
    ss: "small_stripes",
    cr: "cross",
    sc: "straight_cross",
    ld: "diagonal_left",
    rud: "diagonal_right",
    lud: "diagonal_up_left",
    rd: "diagonal_up_right",
    vh: "half_vertical",
    vhr: "half_vertical_right",
    hh: "half_horizontal",
    hhb: "half_horizontal_bottom",
    bl: "square_bottom_left",
    br: "square_bottom_right",
    tl: "square_top_left",
    tr: "square_top_right",
    bt: "triangle_bottom",
    tt: "triangle_top",
    bts: "triangles_bottom",
    tts: "triangles_top",
    mc: "circle",
    mr: "rhombus",
    bo: "border",
    cbo: "curly_border",
    bri: "bricks",
    gra: "gradient",
    gru: "gradient_up",
    cre: "creeper",
    sku: "skull",
    flo: "flower",
    moj: "mojang",
    glb: "globe",
    pig: "piglin",
    flw: "flow",
    gus: "guster",
};

function readPaletteRgb(pngPath: string): Array<[number, number, number]> {
    const img = decodePng(fs.readFileSync(pngPath));
    const colors: Array<[number, number, number]> = [];
    const total = img.width * img.height;
    for (let i = 0; i < total; i++) {
        const o = i * 4;
        colors.push([img.data[o], img.data[o + 1], img.data[o + 2]]);
    }
    return colors;
}

function applyTrimPalette(
    template: RgbaImage,
    baseKey: Array<[number, number, number]>,
    targetPalette: Array<[number, number, number]>
): RgbaImage {
    const out = new Uint8Array(template.data.length);
    const exactMap = new Map<number, [number, number, number]>();
    const count = Math.min(baseKey.length, targetPalette.length);
    for (let i = 0; i < count; i++) {
        const [r, g, b] = baseKey[i];
        exactMap.set((r << 16) | (g << 8) | b, targetPalette[i]);
    }

    for (let o = 0; o < template.data.length; o += 4) {
        const a = template.data[o + 3];
        if (a === 0) continue;
        const r = template.data[o];
        const g = template.data[o + 1];
        const b = template.data[o + 2];
        let mapped = exactMap.get((r << 16) | (g << 8) | b);
        if (!mapped && count > 0) {
            // Nearest color match in base palette if minor rounding occurred
            let bestIdx = 0;
            let bestDist = Infinity;
            for (let i = 0; i < count; i++) {
                const dr = r - baseKey[i][0];
                const dg = g - baseKey[i][1];
                const db = b - baseKey[i][2];
                const d = dr * dr + dg * dg + db * db;
                if (d < bestDist) {
                    bestDist = d;
                    bestIdx = i;
                }
            }
            mapped = targetPalette[bestIdx];
        }
        out[o] = mapped ? mapped[0] : r;
        out[o + 1] = mapped ? mapped[1] : g;
        out[o + 2] = mapped ? mapped[2] : b;
        out[o + 3] = a;
    }

    return { width: template.width, height: template.height, data: out };
}

/**
 * Crops the 20x40 front face `(x=1..20, y=1..40)` out of a 64x64 banner texture.
 * For CSS `mask-image` patterns (`asWhiteMask: true`), encodes alpha-only white pixels
 * so `background-color` + `mask-image` tints every pattern pixel cleanly.
 */
function cropBannerFront(img: RgbaImage, asWhiteMask: boolean): RgbaImage {
    const scaleX = Math.max(1, Math.round(img.width / 64));
    const scaleY = Math.max(1, Math.round(img.height / 64));
    const x0 = 1 * scaleX;
    const y0 = 1 * scaleY;
    const w = 20 * scaleX;
    const h = 40 * scaleY;
    const out = new Uint8Array(w * h * 4);

    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const sx = Math.min(img.width - 1, x0 + x);
            const sy = Math.min(img.height - 1, y0 + y);
            const src = (sy * img.width + sx) * 4;
            const dst = (y * w + x) * 4;
            const a = img.data[src + 3];
            if (asWhiteMask) {
                // Combine alpha with luminance in case a pattern stores mask strength in grayscale
                const lum = Math.round((img.data[src] + img.data[src + 1] + img.data[src + 2]) / 3);
                const effAlpha = Math.round((a * lum) / 255);
                out[dst] = 255;
                out[dst + 1] = 255;
                out[dst + 2] = 255;
                out[dst + 3] = effAlpha;
            } else {
                out[dst] = img.data[src];
                out[dst + 1] = img.data[src + 1];
                out[dst + 2] = img.data[src + 2];
                out[dst + 3] = a;
            }
        }
    }

    return { width: w, height: h, data: out };
}

/**
 * Mojang's `enchanted_item_glint.png` in Bedrock is raw grayscale (`R=G=B`).
 * Pre-tints it with Minecraft's signature royal-violet glint color and contrast curve
 * so CSS `mix-blend-mode: screen` / `plus-lighter` matches in-game purple enchantment shimmer.
 */
function tintEnchantmentGlint(img: RgbaImage): RgbaImage {
    const out = new Uint8Array(img.data.length);
    for (let o = 0; o < img.data.length; o += 4) {
        const lum = (img.data[o] + img.data[o + 1] + img.data[o + 2]) / (3 * 255);
        // Enhance contrast so dark bands don't wash out items while bright bands glow rich purple
        const v = Math.pow(lum, 1.35);
        out[o] = Math.min(255, Math.round(v * 185));     // R: purple-violet
        out[o + 1] = Math.min(255, Math.round(v * 46));  // G: kept low so it never turns gray/white
        out[o + 2] = Math.min(255, Math.round(v * 255)); // B: full violet-blue
        out[o + 3] = img.data[o + 3];
    }
    return { width: img.width, height: img.height, data: out };
}

/**
 * Exports pure-CSS-friendly overlay assets into `<outDir>/overlays/`:
 * 1. `overlays/glint.png` — Mojang seamless enchantment glint texture pre-tinted to authentic Minecraft purple
 * 2. `overlays/trims/<slot>_<palette>.png` — 4 armor slots x all official trim material palettes (16x16 crisp PNGs)
 * 3. `overlays/banner/base.png` + `overlays/banner/<pattern>.png` — 20x40 banner fabric & pattern CSS masks
 */
export function exportCssOverlays(params: {
    bedrockDir: string;
    javaDir: string;
    outDir: string;
}): OverlayManifest {
    const { bedrockDir, javaDir, outDir } = params;
    const overlaysDir = path.join(outDir, "overlays");
    if (fs.existsSync(overlaysDir)) {
        fs.rmSync(overlaysDir, { recursive: true, force: true });
    }
    fs.mkdirSync(overlaysDir, { recursive: true });

    // 1. Enchantment glint texture (Bedrock ships grayscale; pre-tint to authentic MC purple)
    let glintRel: string | null = null;
    const glintSrc = path.join(bedrockDir, "textures", "misc", "enchanted_item_glint.png");
    if (fs.existsSync(glintSrc)) {
        const rawGlint = decodePng(fs.readFileSync(glintSrc));
        const tinted = tintEnchantmentGlint(rawGlint);
        fs.writeFileSync(path.join(overlaysDir, "glint.png"), encodePng(tinted));
        glintRel = "overlays/glint.png";
    }

    // 2. Armor trim overlays (`4 slots x N official color palettes`) + 3D armor/trim model textures
    const trimsDir = path.join(overlaysDir, "trims");
    const trimRootDir = path.join(bedrockDir, "textures", "trims");
    const palettesDir = path.join(trimRootDir, "color_palettes");
    const trimItemsDir = path.join(trimRootDir, "items");
    const trimPaletteKeyPath = path.join(palettesDir, "trim_palette.png");
    const exportedPalettes: string[] = [];
    const exportedSlots: string[] = [];
    const exportedTrimPatterns: string[] = [];
    const exportedArmorMaterials: string[] = [];
    const exportedWearables: string[] = [];
    let palettesJsonRel: string | null = null;

    if (fs.existsSync(trimPaletteKeyPath) && fs.existsSync(trimItemsDir)) {
        fs.mkdirSync(trimsDir, { recursive: true });
        const baseKey = readPaletteRgb(trimPaletteKeyPath);

        const slotTemplates = new Map<string, RgbaImage>();
        for (const slot of TRIM_SLOTS) {
            const p = path.join(trimItemsDir, `${slot}_trim.png`);
            if (fs.existsSync(p)) {
                slotTemplates.set(slot, decodePng(fs.readFileSync(p)));
                exportedSlots.push(slot);
            }
        }

        const paletteFiles = fs
            .readdirSync(palettesDir)
            .filter((f) => f.endsWith(".png") && f !== "trim_palette.png")
            .sort();

        const palettesMap: Record<string, Array<[number, number, number]>> = {};
        for (const file of paletteFiles) {
            const paletteName = file.replace(/\.png$/i, "");
            const targetColors = readPaletteRgb(path.join(palettesDir, file));
            palettesMap[paletteName] = targetColors;
            for (const [slot, tpl] of slotTemplates.entries()) {
                const colored = applyTrimPalette(tpl, baseKey, targetColors);
                fs.writeFileSync(path.join(trimsDir, `${slot}_${paletteName}.png`), encodePng(colored));
            }
            exportedPalettes.push(paletteName);
        }

        fs.writeFileSync(
            path.join(trimsDir, "palettes.json"),
            JSON.stringify({ key: baseKey, palettes: palettesMap }),
            "utf8"
        );
        palettesJsonRel = "overlays/trims/palettes.json";

        // 2b. Export 18 official 3D armor trim pattern PNGs (64x32 layer 1 + leggings layer 2)
        const trimPatternsOut = path.join(trimsDir, "patterns");
        fs.mkdirSync(trimPatternsOut, { recursive: true });
        for (const file of fs.readdirSync(trimRootDir).sort()) {
            if (!file.endsWith(".png")) continue;
            fs.copyFileSync(path.join(trimRootDir, file), path.join(trimPatternsOut, file));
            if (!file.endsWith("_leggings.png")) {
                exportedTrimPatterns.push(file.replace(/\.png$/i, ""));
            }
        }

        // 2c. Export 3D armor base textures (`diamond`, `netherite`, `gold`, `iron`, `copper`, `chain`, `leather`, `turtle`)
        //     plus `armor_stand.png` and `steve.png` for the 3D worn previewer
        const armorOut = path.join(trimsDir, "armor");
        fs.mkdirSync(armorOut, { recursive: true });
        const armorSrcDir = path.join(bedrockDir, "textures", "models", "armor");
        const armorMaterialDefs: Array<{ name: string; srcPrefix: string; hasLayer2: boolean; preferTga?: boolean }> = [
            { name: "netherite", srcPrefix: "netherite", hasLayer2: true },
            { name: "diamond", srcPrefix: "diamond", hasLayer2: true },
            { name: "iron", srcPrefix: "iron", hasLayer2: true },
            { name: "gold", srcPrefix: "gold", hasLayer2: true },
            { name: "copper", srcPrefix: "copper", hasLayer2: true },
            { name: "chainmail", srcPrefix: "chain", hasLayer2: true },
            { name: "leather", srcPrefix: "leather", hasLayer2: true, preferTga: true },
            { name: "turtle", srcPrefix: "turtle", hasLayer2: false },
        ];
        const copyArmorTex = (srcPrefix: string, layer: 1 | 2, dstName: string, preferTga?: boolean): boolean => {
            if (preferTga) {
                const tgaPath = path.join(armorSrcDir, `${srcPrefix}_${layer}.tga`);
                if (fs.existsSync(tgaPath)) {
                    const tga = decodeTga(fs.readFileSync(tgaPath));
                    fs.writeFileSync(
                        path.join(armorOut, `${dstName}_${layer}.png`),
                        encodePng({ width: tga.width, height: tga.height, data: tga.rgba })
                    );
                    return true;
                }
            }
            const pngPath = path.join(armorSrcDir, `${srcPrefix}_${layer}.png`);
            if (fs.existsSync(pngPath)) {
                fs.copyFileSync(pngPath, path.join(armorOut, `${dstName}_${layer}.png`));
                return true;
            }
            return false;
        };
        for (const mat of armorMaterialDefs) {
            const ok1 = copyArmorTex(mat.srcPrefix, 1, mat.name, mat.preferTga) ||
                (mat.name === "leather" && copyArmorTex("cloth", 1, mat.name, false));
            if (!ok1) continue;
            if (mat.hasLayer2) {
                copyArmorTex(mat.srcPrefix, 2, mat.name, mat.preferTga) ||
                    (mat.name === "leather" && copyArmorTex("cloth", 2, mat.name, false));
            }
            exportedArmorMaterials.push(mat.name);
        }
        // Export dyeable 2D leather inventory templates (`alpha=255` dyeable, `alpha=1` undyed overlay)
        const itemsTexDir = path.join(bedrockDir, "textures", "items");
        for (const slot of TRIM_SLOTS) {
            const tgaPath = path.join(itemsTexDir, `leather_${slot}.tga`);
            const pngPath = path.join(itemsTexDir, `leather_${slot}.png`);
            if (fs.existsSync(tgaPath)) {
                const tga = decodeTga(fs.readFileSync(tgaPath));
                fs.writeFileSync(
                    path.join(armorOut, `leather_item_${slot}.png`),
                    encodePng({ width: tga.width, height: tga.height, data: tga.rgba })
                );
            } else if (fs.existsSync(pngPath)) {
                fs.copyFileSync(pngPath, path.join(armorOut, `leather_item_${slot}.png`));
            }
        }
        for (const entityTex of ["armor_stand.png", "steve.png"]) {
            const src = path.join(bedrockDir, "textures", "entity", entityTex);
            if (fs.existsSync(src)) {
                fs.copyFileSync(src, path.join(armorOut, entityTex));
            }
        }

        // 2d. Export non-armor wearable textures (Elytra, Carved Pumpkin, and all 7 Mob Heads/Skulls)
        const elytraSrc = path.join(armorSrcDir, "elytra.png");
        if (fs.existsSync(elytraSrc)) {
            fs.copyFileSync(elytraSrc, path.join(armorOut, "elytra.png"));
            exportedWearables.push("elytra");
        }

        // Pack Carved Pumpkin into a 64x32 Box-UV sheet (`u=0,v=0,uw=16,uh=16,ud=16`)
        const blocksTexDir = path.join(bedrockDir, "textures", "blocks");
        const pumpkinFacePath = path.join(blocksTexDir, "pumpkin_face_off.png");
        const pumpkinSidePath = path.join(blocksTexDir, "pumpkin_side.png");
        const pumpkinTopPath = path.join(blocksTexDir, "pumpkin_top.png");
        if (fs.existsSync(pumpkinFacePath) && fs.existsSync(pumpkinSidePath) && fs.existsSync(pumpkinTopPath)) {
            const faceImg = decodePng(fs.readFileSync(pumpkinFacePath));
            const sideImg = decodePng(fs.readFileSync(pumpkinSidePath));
            const topImg = decodePng(fs.readFileSync(pumpkinTopPath));
            const s = Math.min(faceImg.width, faceImg.height);
            const sheetW = s * 4;
            const sheetH = s * 2;
            const sheet = new Uint8Array(sheetW * sheetH * 4);
            const blit = (srcImg: RgbaImage, dx: number, dy: number) => {
                const sw = Math.min(s, srcImg.width);
                const sh = Math.min(s, srcImg.height);
                for (let y = 0; y < sh; y++) {
                    for (let x = 0; x < sw; x++) {
                        const si = (y * srcImg.width + x) * 4;
                        const di = ((dy + y) * sheetW + (dx + x)) * 4;
                        sheet[di] = srcImg.data[si];
                        sheet[di + 1] = srcImg.data[si + 1];
                        sheet[di + 2] = srcImg.data[si + 2];
                        sheet[di + 3] = srcImg.data[si + 3];
                    }
                }
            };
            blit(topImg, s, 0);        // top
            blit(topImg, s * 2, 0);    // bottom
            blit(sideImg, 0, s);       // right
            blit(faceImg, s, s);       // front
            blit(sideImg, s * 2, s);   // left
            blit(sideImg, s * 3, s);   // back
            fs.writeFileSync(
                path.join(armorOut, "carved_pumpkin.png"),
                encodePng({ width: sheetW, height: sheetH, data: sheet })
            );
            exportedWearables.push("carved_pumpkin");
        }

        const skullCopies: Array<{ id: string; rel: string }> = [
            { id: "skeleton_skull", rel: path.join("textures", "entity", "skeleton", "skeleton.png") },
            { id: "wither_skeleton_skull", rel: path.join("textures", "entity", "skeleton", "wither_skeleton.png") },
            { id: "zombie_head", rel: path.join("textures", "entity", "zombie", "zombie.png") },
            { id: "creeper_head", rel: path.join("textures", "entity", "creeper", "creeper.png") },
            { id: "piglin_head", rel: path.join("textures", "entity", "piglin", "piglin.png") },
        ];
        for (const sk of skullCopies) {
            const src = path.join(bedrockDir, sk.rel);
            if (fs.existsSync(src)) {
                fs.copyFileSync(src, path.join(armorOut, `${sk.id}.png`));
                exportedWearables.push(sk.id);
            }
        }
        if (fs.existsSync(path.join(armorOut, "steve.png"))) {
            exportedWearables.push("player_head");
        }
        const dragonTgaPath = path.join(bedrockDir, "textures", "entity", "dragon", "dragon.tga");
        if (fs.existsSync(dragonTgaPath)) {
            const tga = decodeTga(fs.readFileSync(dragonTgaPath));
            // All Ender Dragon head UVs reside in the top 86 rows (v=0..85); crop height to keep PNG tiny
            const cropH = Math.min(tga.height, 86);
            const cropped = tga.rgba.subarray(0, tga.width * cropH * 4);
            fs.writeFileSync(
                path.join(armorOut, "dragon_head.png"),
                encodePng({ width: tga.width, height: cropH, data: cropped })
            );
            exportedWearables.push("dragon_head");
        }
    }

    // 3. Banner fabric base + all pattern 20x40 CSS masks
    const bannerOutDir = path.join(overlaysDir, "banner");
    let bannerBaseRel: string | null = null;
    const exportedPatterns: string[] = [];
    const javaBannerDir = path.join(javaDir, "textures", "entity", "banner");
    const bedrockBannerBaseTga = path.join(bedrockDir, "textures", "entity", "banner", "banner_base.tga");
    const javaBannerBasePng = path.join(javaDir, "textures", "entity", "banner_base.png");

    fs.mkdirSync(bannerOutDir, { recursive: true });

    // Base woven cloth texture (prefer Bedrock TGA, fallback to Java banner_base.png)
    if (fs.existsSync(bedrockBannerBaseTga)) {
        const tga = decodeTga(fs.readFileSync(bedrockBannerBaseTga));
        const front = cropBannerFront({ width: tga.width, height: tga.height, data: tga.rgba }, false);
        fs.writeFileSync(path.join(bannerOutDir, "base.png"), encodePng(front));
        bannerBaseRel = "overlays/banner/base.png";
    } else if (fs.existsSync(javaBannerBasePng)) {
        const png = decodePng(fs.readFileSync(javaBannerBasePng));
        const front = cropBannerFront(png, false);
        fs.writeFileSync(path.join(bannerOutDir, "base.png"), encodePng(front));
        bannerBaseRel = "overlays/banner/base.png";
    }

    // Individual pattern masks from Java client.jar (all 42 official overlay patterns)
    if (fs.existsSync(javaBannerDir)) {
        const files = fs
            .readdirSync(javaBannerDir)
            .filter((f) => f.endsWith(".png") && f !== "base.png" && f !== "banner_base.png")
            .sort();
        for (const file of files) {
            const name = file.replace(/\.png$/i, "");
            const decoded = decodePng(fs.readFileSync(path.join(javaBannerDir, file)));
            const mask = cropBannerFront(decoded, true);
            fs.writeFileSync(path.join(bannerOutDir, `${name}.png`), encodePng(mask));
            exportedPatterns.push(name);
        }
    }

    // Also include any Bedrock-only banner_<name>.png if not already exported
    const bedrockBannerDir = path.join(bedrockDir, "textures", "entity", "banner");
    if (fs.existsSync(bedrockBannerDir)) {
        const existingSet = new Set(exportedPatterns);
        for (const file of fs.readdirSync(bedrockBannerDir)) {
            if (!file.endsWith(".png") || !file.startsWith("banner_")) continue;
            const name = file.slice("banner_".length, -4);
            if (!name || name === "base" || existingSet.has(name)) continue;
            const decoded = decodePng(fs.readFileSync(path.join(bedrockBannerDir, file)));
            const mask = cropBannerFront(decoded, true);
            fs.writeFileSync(path.join(bannerOutDir, `${name}.png`), encodePng(mask));
            exportedPatterns.push(name);
            existingSet.add(name);
        }
    }
    exportedPatterns.sort();

    // Filter shortCodes to only patterns that were actually exported (plus `b` -> `base`)
    const validPatternSet = new Set(["base", ...exportedPatterns]);
    const shortCodes: Record<string, string> = {};
    for (const [code, name] of Object.entries(BANNER_SHORT_CODES)) {
        if (validPatternSet.has(name)) {
            shortCodes[code] = name;
        }
    }

    return {
        glint: glintRel,
        trims: {
            dir: "overlays/trims",
            slots: exportedSlots,
            palettes: exportedPalettes,
            patterns: exportedTrimPatterns,
            patternsDir: "overlays/trims/patterns",
            armorDir: "overlays/trims/armor",
            armorMaterials: exportedArmorMaterials,
            wearables: exportedWearables,
            palettesJson: palettesJsonRel,
        },
        banner: {
            dir: "overlays/banner",
            base: bannerBaseRel,
            patterns: exportedPatterns,
            shortCodes,
            colors: BANNER_COLOR_HEX,
            colorOrder: [...BANNER_COLOR_ORDER],
        },
    };
}
