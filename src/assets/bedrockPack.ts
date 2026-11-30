import * as fs from "fs";
import * as path from "path";
import { getVariantSpriteTextureName } from "./legacyItemMap.ts";

export interface TerrainTextureVariant {
    path: string;
    overlay_color?: string;
    tint_color?: string;
}

export interface BedrockBlockDef {
    textures?: string | Record<string, string>;
    carried_textures?: string | Record<string, string>;
    isotropic?: boolean | Record<string, boolean>;
    sound?: string;
}

export interface ResolvedBedrockTexture {
    /** Relative path inside resource_pack (without extension), e.g. `textures/blocks/grass_side` */
    relPath: string;
    /** Absolute file path on disk */
    filePath: string;
    format: "png" | "tga";
    /** Present for Bedrock overlay-masked TGAs like `grass_side.tga` */
    overlayColor?: string;
    /** Present for Bedrock tint-colored textures */
    tintColor?: string;
    /** True when resolved from `carried_textures` (already pre-colored in Bedrock!) */
    isCarried?: boolean;
}

export interface BedrockFaceTextures {
    up?: ResolvedBedrockTexture;
    down?: ResolvedBedrockTexture;
    north?: ResolvedBedrockTexture;
    south?: ResolvedBedrockTexture;
    east?: ResolvedBedrockTexture;
    west?: ResolvedBedrockTexture;
    side?: ResolvedBedrockTexture;
}

export interface BedrockMetadataEntry {
    name: string;
    raw_id?: number;
    command_name?: string;
    serialization_id?: string;
}

export interface BedrockMetadata {
    blocks: BedrockMetadataEntry[];
    items: BedrockMetadataEntry[];
    entities: BedrockMetadataEntry[];
    biomes: BedrockMetadataEntry[];
    effects: BedrockMetadataEntry[];
    enchantments: BedrockMetadataEntry[];
}

export interface LocalizationMap {
    zh_CN: Map<string, string>;
    zh_TW: Map<string, string>;
    en_US: Map<string, string>;
}

/**
 * Strips UTF-8 BOM and JS-style comments (`//` and `/* ... *\/`) occasionally found in Bedrock JSONs.
 */
export function readJsonWithComments<T = unknown>(filePath: string): T | null {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
    try {
        return JSON.parse(raw) as T;
    } catch {
        // Strip // comments outside strings and /* */ block comments
        let out = "";
        let inStr = false;
        let escaped = false;
        for (let i = 0; i < raw.length; i++) {
            const ch = raw[i];
            const next = raw[i + 1];
            if (inStr) {
                out += ch;
                if (escaped) {
                    escaped = false;
                } else if (ch === "\\") {
                    escaped = true;
                } else if (ch === '"') {
                    inStr = false;
                }
            } else {
                if (ch === '"') {
                    inStr = true;
                    out += ch;
                } else if (ch === "/" && next === "/") {
                    while (i < raw.length && raw[i] !== "\n") i++;
                    out += "\n";
                } else if (ch === "/" && next === "*") {
                    i += 2;
                    while (i < raw.length && !(raw[i] === "*" && raw[i + 1] === "/")) i++;
                    i++;
                } else {
                    out += ch;
                }
            }
        }
        // Remove trailing commas before } or ]
        const cleaned = out.replace(/,\s*([}\]])/g, "$1");
        return JSON.parse(cleaned) as T;
    }
}

export function parseBedrockLangFile(filePath: string): Map<string, string> {
    const map = new Map<string, string>();
    if (!fs.existsSync(filePath)) return map;
    const raw = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
    for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("##") || trimmed.startsWith("#")) continue;
        const eqIdx = line.indexOf("=");
        if (eqIdx <= 0) continue;
        const key = line.slice(0, eqIdx).trim();
        // Bedrock .lang files frequently append `\t#` or ` # comment` at EOL
        let val = line.slice(eqIdx + 1);
        const hashIdx = val.indexOf("\t#");
        if (hashIdx >= 0) {
            val = val.slice(0, hashIdx);
        } else {
            val = val.replace(/\s+#.*$/, "");
        }
        val = val.trim();
        if (key && val) {
            map.set(key, val);
        }
    }
    return map;
}

export function stripMcPrefix(id: string): string {
    return id.replace(/^minecraft:/, "");
}

/**
 * Bedrock `blocks.json` sometimes uses legacy short names (e.g. `grass` for `grass_block`).
 */
const BLOCK_JSON_ALIASES: Record<string, string[]> = {
    grass_block: ["grass"],
    dirt_path: ["grass_path"],
    bricks: ["brick_block"],
    dead_bush: ["deadbush"],
    rooted_dirt: ["dirt_with_roots"],
    end_stone_bricks: ["end_bricks"],
    end_stone_brick_stairs: ["end_brick_stairs"],
    terracotta: ["hardened_clay"],
    jack_o_lantern: ["lit_pumpkin"],
    magma_block: ["magma"],
    melon: ["melon_block"],
    spawner: ["mob_spawner"],
    nether_bricks: ["netherbrick"],
    note_block: ["noteblock"],
    nether_quartz_ore: ["quartz_ore"],
    red_nether_bricks: ["red_nether_brick"],
    slime_block: ["slime"],
    lily_pad: ["waterlily"],
    cobweb: ["web"],
    snow: ["snow_layer"],
    flowering_azalea_leaves: ["azalea_leaves_flowered"],
    shulker_box: ["undyed_shulker_box", "shulker_box"],
    red_bed: ["bed"],
    oak_fence_gate: ["fence_gate"],
    oak_trapdoor: ["trapdoor"],
    oak_button: ["wooden_button"],
    oak_door: ["wooden_door"],
    oak_pressure_plate: ["wooden_pressure_plate"],
    stonecutter: ["stonecutter_block"],
    powered_rail: ["golden_rail"],
    stone_slab: ["normal_stone_slab"],
    stone_stairs: ["normal_stone_stairs"],
};

const TIER_INDEX: Record<string, number> = {
    wooden: 0,
    wood: 0,
    stone: 1,
    iron: 2,
    golden: 3,
    gold: 3,
    diamond: 4,
    netherite: 5,
    copper: 6,
};

const ARMOR_TIER_INDEX: Record<string, number> = {
    leather: 0,
    chainmail: 1,
    iron: 2,
    golden: 3,
    diamond: 4,
    netherite: 5,
    copper: 6,
};

const BED_COLOR_INDEX: Record<string, number> = {
    white: 0,
    orange: 1,
    magenta: 2,
    light_blue: 3,
    yellow: 4,
    lime: 5,
    pink: 6,
    gray: 7,
    light_gray: 8,
    silver: 8,
    cyan: 9,
    purple: 10,
    blue: 11,
    brown: 12,
    green: 13,
    red: 14,
    black: 15,
};

const BEDROCK_ITEM_ALIASES: Record<string, string[]> = {
    clock: ["clock_item"],
    compass: ["compass_item", "compass_atlas"],
    lodestone_compass: ["lodestonecompass_item", "lodestonecompass_atlas", "compass_item"],
    crossbow: ["crossbow_standby"],
    enchanted_golden_apple: ["apple_golden"],
    bow: ["bow_standby"],
    book: ["book_normal"],
    beef: ["beef_raw"],
    porkchop: ["porkchop_raw"],
    chicken: ["chicken_raw"],
    mutton: ["mutton_raw"],
    rabbit: ["rabbit_raw"],
    cod: ["fish_raw"],
    cooked_cod: ["fish_cooked"],
    salmon: ["fish_salmon_raw"],
    cooked_salmon: ["fish_salmon_cooked"],
    tropical_fish: ["fish_clownfish_raw"],
    pufferfish: ["fish_pufferfish_raw"],
    minecart: ["minecart_normal"],
    chest_minecart: ["minecart_chest"],
    hopper_minecart: ["minecart_hopper"],
    tnt_minecart: ["minecart_tnt"],
    furnace_minecart: ["minecart_furnace"],
    command_block_minecart: ["minecart_command_block"],
    firework_rocket: ["fireworks"],
    firework_star: ["fireworks_charge"],
    fire_charge: ["fireball"],
    glass_bottle: ["potion_bottle_empty"],
    potion: ["potion_bottle_drinkable"],
    splash_potion: ["potion_bottle_splash"],
    lingering_potion: ["potion_bottle_lingering"],
    experience_bottle: ["experience_bottle"],
    melon_slice: ["melon"],
    glistering_melon_slice: ["melon_speckled"],
    fermented_spider_eye: ["spider_eye_fermented"],
    bone_meal: ["dye_powder_white"],
    ink_sac: ["dye_powder_black"],
    cocoa_beans: ["dye_powder_brown"],
    lapis_lazuli: ["dye_powder_blue"],
    glow_ink_sac: ["dye_powder_glow"],
    iron_chain: ["chain"],
    chain: ["chain"],
    bell: ["villagebell"],
    oak_door: ["door_wood"],
    wooden_door: ["door_wood"],
    iron_door: ["door_iron"],
    spruce_door: ["door_spruce"],
    birch_door: ["door_birch"],
    jungle_door: ["door_jungle"],
    acacia_door: ["door_acacia"],
    dark_oak_door: ["door_dark_oak"],
    oak_standing_sign: ["sign"],
    standing_sign: ["sign"],
    spruce_standing_sign: ["sign_spruce"],
    birch_standing_sign: ["sign_birch"],
    jungle_standing_sign: ["sign_jungle"],
    acacia_standing_sign: ["sign_acacia"],
    darkoak_standing_sign: ["sign_darkoak"],
    crimson_standing_sign: ["sign_crimson"],
    warped_standing_sign: ["sign_warped"],
    mangrove_standing_sign: ["mangrove_sign"],
    bamboo_standing_sign: ["bamboo_sign"],
    cherry_standing_sign: ["cherry_sign"],
    pale_oak_standing_sign: ["pale_oak_sign"],
    dark_oak_sign: ["sign_darkoak"],
    oak_sign: ["sign"],
    spruce_sign: ["sign_spruce"],
    birch_sign: ["sign_birch"],
    jungle_sign: ["sign_jungle"],
    acacia_sign: ["sign_acacia"],
    crimson_sign: ["sign_crimson"],
    warped_sign: ["sign_warped"],
    candle: ["candles/candle"],
    golden_horse_armor: ["gold_horse_armor"],
    golden_nautilus_armor: ["gold_nautilus_armor"],
    golden_spear: ["gold_spear"],
    wooden_spear: ["wood_spear"],
    banner: ["banner_pattern"],
    ender_eye: ["ender_eye"],
    writable_book: ["book_writable"],
    written_book: ["book_written"],
    enchanted_book: ["book_enchanted"],
    filled_map: ["map_filled"],
    map: ["map_empty"],
    empty_map: ["map_empty"],
    slime_ball: ["slimeball"],
    totem_of_undying: ["totem"],
    nether_wart: ["nether_wart"],
    redstone: ["redstone_dust"],
    wheat_seeds: ["seeds_wheat"],
    melon_seeds: ["seeds_melon"],
    pumpkin_seeds: ["seeds_pumpkin"],
    beetroot_seeds: ["seeds_beetroot"],
    torchflower_seeds: ["torchflower_seeds"],
    frame: ["item_frame"],
    glow_frame: ["glow_item_frame"],
    sugar_cane: ["reeds"],
    light_blue_bundle: ["bundle_light_blue"],
    light_gray_bundle: ["bundle_light_gray"],
    light_blue_harness: ["harness/harness_light_blue"],
    light_gray_harness: ["harness/harness_light_gray"],
    popped_chorus_fruit: ["chorus_fruit_popped"],
    powder_snow_bucket: ["bucket_powder_snow"],
    sulfur_cube_bucket: ["bucket_sulfur_cube"],
    tropical_fish_bucket: ["bucket_tropical"],
    turtle_scute: ["turtle_shell_piece"],
};

const DYE_COLOR_INDEX: Record<string, number> = {
    black: 0,
    red: 1,
    green: 2,
    brown: 3,
    blue: 4,
    purple: 5,
    cyan: 6,
    light_gray: 7,
    gray: 8,
    pink: 9,
    lime: 10,
    yellow: 11,
    light_blue: 12,
    magenta: 13,
    orange: 14,
    white: 15,
};

export class BedrockPack {
    public readonly resourcePackDir: string;
    public readonly blocksJson: Record<string, BedrockBlockDef>;
    public readonly terrainTextures: Record<string, { textures?: unknown }>;
    public readonly itemTextures: Record<string, { textures?: unknown }>;
    public readonly lang: LocalizationMap;
    private readonly fileCache = new Map<string, { filePath: string; format: "png" | "tga" } | null>();
    private readonly blockFileIndex = new Map<string, string>();
    private readonly itemFileIndex = new Map<string, string>();

    constructor(resourcePackDir: string) {
        this.resourcePackDir = path.resolve(resourcePackDir);
        const blocksRaw = readJsonWithComments<Record<string, BedrockBlockDef>>(
            path.join(this.resourcePackDir, "blocks.json")
        );
        this.blocksJson = blocksRaw ?? {};

        const terrainRaw = readJsonWithComments<{ texture_data?: Record<string, { textures?: unknown }> }>(
            path.join(this.resourcePackDir, "textures", "terrain_texture.json")
        );
        this.terrainTextures = terrainRaw?.texture_data ?? {};

        const itemRaw = readJsonWithComments<{ texture_data?: Record<string, { textures?: unknown }> }>(
            path.join(this.resourcePackDir, "textures", "item_texture.json")
        );
        this.itemTextures = itemRaw?.texture_data ?? {};

        this.lang = {
            zh_CN: parseBedrockLangFile(path.join(this.resourcePackDir, "texts", "zh_CN.lang")),
            zh_TW: parseBedrockLangFile(path.join(this.resourcePackDir, "texts", "zh_TW.lang")),
            en_US: parseBedrockLangFile(path.join(this.resourcePackDir, "texts", "en_US.lang")),
        };

        this.indexTextureDir(path.join(this.resourcePackDir, "textures", "blocks"), this.blockFileIndex);
        this.indexTextureDir(path.join(this.resourcePackDir, "textures", "items"), this.itemFileIndex);
    }

    private indexTextureDir(dir: string, target: Map<string, string>, prefix = ""): void {
        if (!fs.existsSync(dir)) return;
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                this.indexTextureDir(full, target, prefix ? `${prefix}/${entry.name}` : entry.name);
                continue;
            }
            const lower = entry.name.toLowerCase();
            if (
                (!lower.endsWith(".png") && !lower.endsWith(".tga")) ||
                lower.endsWith("_mers.tga") ||
                lower.endsWith("_mer.tga") ||
                lower.endsWith("_normal.tga") ||
                lower.endsWith("_heightmap.tga") ||
                lower.endsWith("_mers.png")
            ) {
                continue;
            }
            const baseName = lower.replace(/\.(png|tga)$/, "");
            const key = prefix ? `${prefix}/${baseName}` : baseName;
            // Prefer .tga over opaque .png only when not already set, or prefer .png if standard.
            // Specifically for leaves/grass_side, Bedrock uses .tga for alpha-capable textures and _opaque.png separately.
            const existing = target.get(key);
            if (!existing || (lower.endsWith(".tga") && existing.endsWith(".png"))) {
                target.set(key, full);
            }
            // Also index bare filename if unique
            if (prefix && !target.has(baseName)) {
                target.set(baseName, full);
            }
        }
    }

    /**
     * Resolves a relative resource pack path (e.g. `textures/blocks/grass_side`) to an existing `.tga` or `.png` file.
     * Prefers `.tga` when `preferTga` is true (important for Bedrock alpha-masked textures), otherwise checks `.png` then `.tga`.
     */
    public resolveTextureFile(
        relPath: string,
        preferTga = false
    ): { filePath: string; format: "png" | "tga" } | null {
        const clean = relPath.replace(/\\/g, "/").replace(/\.(png|tga)$/i, "");
        const cacheKey = `${preferTga ? "T:" : "P:"}${clean}`;
        if (this.fileCache.has(cacheKey)) {
            return this.fileCache.get(cacheKey) ?? null;
        }

        const exts: Array<"png" | "tga"> = preferTga ? ["tga", "png"] : ["png", "tga"];
        for (const ext of exts) {
            const candidate = path.join(this.resourcePackDir, `${clean}.${ext}`);
            if (fs.existsSync(candidate)) {
                const res = { filePath: candidate, format: ext };
                this.fileCache.set(cacheKey, res);
                return res;
            }
        }
        this.fileCache.set(cacheKey, null);
        return null;
    }

    public resolveBlockTextureByName(name: string): ResolvedBedrockTexture | null {
        const clean = name.toLowerCase().replace(/^minecraft:/, "").replace(/^textures\/blocks\//, "");
        const found = this.blockFileIndex.get(clean);
        if (!found) return null;
        const format: "png" | "tga" = found.toLowerCase().endsWith(".tga") ? "tga" : "png";
        const relPath = path
            .relative(this.resourcePackDir, found)
            .replace(/\\/g, "/")
            .replace(/\.(png|tga)$/i, "");
        return { relPath, filePath: found, format };
    }

    public resolveItemTextureByName(name: string): ResolvedBedrockTexture | null {
        const clean = name.toLowerCase().replace(/^minecraft:/, "").replace(/^textures\/items\//, "");
        const found = this.itemFileIndex.get(clean);
        if (!found) return null;
        const format: "png" | "tga" = found.toLowerCase().endsWith(".tga") ? "tga" : "png";
        const relPath = path
            .relative(this.resourcePackDir, found)
            .replace(/\\/g, "/")
            .replace(/\.(png|tga)$/i, "");
        return { relPath, filePath: found, format };
    }

    public resolveTerrainKey(
        terrainKey: string | undefined,
        variantIndex = 0,
        isCarried = false
    ): ResolvedBedrockTexture | null {
        if (!terrainKey) return null;
        const entry = this.terrainTextures[terrainKey];
        if (!entry?.textures) return null;

        const raw = entry.textures;
        let pick: unknown;
        if (Array.isArray(raw)) {
            pick = raw[variantIndex] ?? raw[0];
        } else {
            pick = raw;
        }

        let relPath: string | undefined;
        let overlayColor: string | undefined;
        let tintColor: string | undefined;

        if (typeof pick === "string") {
            relPath = pick;
        } else if (pick && typeof pick === "object") {
            const obj = pick as TerrainTextureVariant;
            relPath = obj.path;
            overlayColor = obj.overlay_color;
            tintColor = obj.tint_color;
        }

        if (!relPath) return null;
        // Prefer TGA when overlay_color is defined or for leaves/grass_side
        const preferTga = Boolean(overlayColor) || relPath.includes("leaves") || relPath.includes("grass_side");
        const resolved = this.resolveTextureFile(relPath, preferTga);
        if (!resolved) return null;

        return {
            relPath,
            filePath: resolved.filePath,
            format: resolved.format,
            overlayColor,
            tintColor,
            isCarried,
        };
    }

    public getBlockDef(blockId: string): { key: string; def: BedrockBlockDef } | null {
        const clean = stripMcPrefix(blockId);
        if (this.blocksJson[clean]) {
            return { key: clean, def: this.blocksJson[clean] };
        }
        const aliases = BLOCK_JSON_ALIASES[clean];
        if (aliases) {
            for (const alias of aliases) {
                if (this.blocksJson[alias]) {
                    return { key: alias, def: this.blocksJson[alias] };
                }
            }
        }
        return null;
    }

    /**
     * Resolves a Bedrock block's official face textures from `blocks.json` + `terrain_texture.json`.
     * When `preferCarried` is true, uses `carried_textures` first (important for Bedrock inventory appearance
     * such as `grass` carried side with `#79c05a` overlay and `oak_leaves_carried`!).
     */
    public getBlockFaceTextures(blockId: string, preferCarried = true): BedrockFaceTextures | null {
        const hit = this.getBlockDef(blockId);
        if (!hit) return null;
        const { def } = hit;

        const extractFaces = (
            spec: string | Record<string, string> | undefined,
            isCarried: boolean
        ): BedrockFaceTextures | null => {
            if (!spec) return null;
            if (typeof spec === "string") {
                const tex = this.resolveTerrainKey(spec, 0, isCarried);
                if (!tex) return null;
                return { up: tex, down: tex, north: tex, south: tex, east: tex, west: tex, side: tex };
            }
            const side = this.resolveTerrainKey(spec.side, 0, isCarried) ?? undefined;
            const up = this.resolveTerrainKey(spec.up, 0, isCarried) ?? side;
            const down = this.resolveTerrainKey(spec.down, 0, isCarried) ?? up;
            const north = this.resolveTerrainKey(spec.north, 0, isCarried) ?? side ?? up;
            const south = this.resolveTerrainKey(spec.south, 0, isCarried) ?? side ?? up;
            const east = this.resolveTerrainKey(spec.east, 0, isCarried) ?? side ?? up;
            const west = this.resolveTerrainKey(spec.west, 0, isCarried) ?? side ?? up;
            if (!up && !north && !side) return null;
            return { up, down, north, south, east, west, side: side ?? north };
        };

        const carried = preferCarried ? extractFaces(def.carried_textures, true) : null;
        const placed = extractFaces(def.textures, false);

        if (carried && placed) {
            return {
                up: carried.up ?? placed.up,
                down: carried.down ?? placed.down,
                north: carried.north ?? placed.north,
                south: carried.south ?? placed.south,
                east: carried.east ?? placed.east,
                west: carried.west ?? placed.west,
                side: carried.side ?? placed.side,
            };
        }
        return carried ?? placed;
    }

    /**
     * Resolves an item's 2D official Bedrock texture from `item_texture.json` or `textures/items/`.
     */
    public getItemSpriteTexture(itemId: string): ResolvedBedrockTexture | null {
        const clean = stripMcPrefix(itemId);

        // 0. Synthetic potion / tipped-arrow variant sprites (e.g. `potion_night_vision`, `tipped_arrow_healing`)
        const variantTex = getVariantSpriteTextureName(clean);
        if (variantTex) {
            const r = this.resolveItemTextureByName(variantTex);
            if (r) return r;
        }

        const resolveItemKey = (key: string, idx = 0): ResolvedBedrockTexture | null => {
            const entry = this.itemTextures[key];
            if (!entry?.textures) return null;
            const raw = entry.textures;
            const pick = Array.isArray(raw) ? raw[idx] ?? raw[0] : raw;
            const rel = typeof pick === "string" ? pick : (pick as { path?: string })?.path;
            if (!rel) return null;
            const file = this.resolveTextureFile(rel, false);
            if (!file) return null;
            return { relPath: rel, filePath: file.filePath, format: file.format };
        };

        // 1. Spawn eggs (prefer new crisp `spawn_eggs/spawn_egg_<mob>` in Bedrock!)
        if (clean.endsWith("_spawn_egg")) {
            const mob = clean.replace(/_spawn_egg$/, "");
            const mobAliases = [
                mob,
                mob === "zombie_pigman" ? "zombified_piglin" : "",
                mob === "tropical_fish" ? "tropicalfish" : "",
                mob === "mooshroom" ? "mushroomcow" : "",
            ].filter(Boolean);

            for (const m of mobAliases) {
                const r =
                    resolveItemKey(`spawn_egg_${m}`) ??
                    this.resolveItemTextureByName(`spawn_eggs/spawn_egg_${m}`) ??
                    this.resolveItemTextureByName(`egg_${m}`);
                if (r) return r;
            }
        }

        // 1.5 Explicit Bedrock item texture aliases & music discs (`music_disc_*` -> `record_*`)
        if (clean.startsWith("music_disc_")) {
            const disc = clean.slice("music_disc_".length);
            const r =
                resolveItemKey(`record_${disc}`) ??
                this.resolveItemTextureByName(`record_${disc}`) ??
                this.resolveItemTextureByName(clean);
            if (r) return r;
        }
        // Normalize all standing/wall sign block IDs (`wall_sign`, `bamboo_wall_sign`, `darkoak_standing_sign`, `poplar_wall_sign`, etc.) -> 2D sign item sprite
        if (
            clean === "wall_sign" ||
            clean === "standing_sign" ||
            clean.endsWith("_wall_sign") ||
            clean.endsWith("_standing_sign")
        ) {
            const canonicalSign =
                clean === "wall_sign" || clean === "standing_sign"
                    ? "oak_sign"
                    : clean.replace(/^darkoak_/, "dark_oak_").replace(/_(standing|wall)_sign$/, "_sign");
            const signAliases = [canonicalSign, ...(BEDROCK_ITEM_ALIASES[canonicalSign] ?? [])];
            for (const alias of signAliases) {
                const r = resolveItemKey(alias) ?? this.resolveItemTextureByName(alias);
                if (r) return r;
            }
        }
        const itemAliases = BEDROCK_ITEM_ALIASES[clean];
        if (itemAliases) {
            for (const alias of itemAliases) {
                const r = resolveItemKey(alias) ?? this.resolveItemTextureByName(alias);
                if (r) return r;
            }
        }
        // Colored bundles/harnesses using silver instead of light_gray
        if (clean.startsWith("light_gray_")) {
            const alt = clean.replace(/^light_gray_/, "silver_");
            const r = resolveItemKey(alt) ?? this.resolveItemTextureByName(alt);
            if (r) return r;
        }

        // 2. Direct lookup in item_texture.json
        const directKey = resolveItemKey(clean);
        if (directKey) return directKey;

        // 3. Tiered tools/weapons: `<tier>_<tool>` -> item_texture.json[`<tool>`][tierIdx]
        const toolMatch = clean.match(/^(wooden|wood|stone|iron|golden|gold|diamond|netherite|copper)_(sword|pickaxe|axe|shovel|hoe)$/);
        if (toolMatch) {
            const [, tier, tool] = toolMatch;
            const idx = TIER_INDEX[tier];
            const r = resolveItemKey(tool, idx) ?? this.resolveItemTextureByName(`${tier === "wooden" ? "wood" : tier === "golden" ? "gold" : tier}_${tool}`);
            if (r) return r;
        }

        // 4. Armor: `<tier>_(helmet|chestplate|leggings|boots)`
        const armorMatch = clean.match(/^(leather|chainmail|iron|golden|diamond|netherite|copper)_(helmet|chestplate|leggings|boots)$/);
        if (armorMatch) {
            const [, tier, slot] = armorMatch;
            const idx = ARMOR_TIER_INDEX[tier];
            const r = resolveItemKey(slot, idx) ?? this.resolveItemTextureByName(`${tier === "golden" ? "gold" : tier}_${slot}`);
            if (r) return r;
        }

        // 5. Beds: `<color>_bed`
        const bedMatch = clean.match(/^([a-z_]+)_bed$/);
        if (bedMatch && bedMatch[1] in BED_COLOR_INDEX) {
            const r = resolveItemKey("bed", BED_COLOR_INDEX[bedMatch[1]]);
            if (r) return r;
        }

        // 6. Dyes: `<color>_dye`
        const dyeMatch = clean.match(/^([a-z_]+)_dye$/);
        if (dyeMatch && dyeMatch[1] in DYE_COLOR_INDEX) {
            const r = resolveItemKey("dye_powder", DYE_COLOR_INDEX[dyeMatch[1]]);
            if (r) return r;
        }

        // 7. Boats: `<wood>_boat`, `<wood>_chest_boat`
        const boatMatch = clean.match(/^([a-z_]+)_(chest_)?boat$/);
        if (boatMatch) {
            const [, wood, chest] = boatMatch;
            const w = wood === "dark_oak" ? "darkoak" : wood;
            const r =
                this.resolveItemTextureByName(`${chest ? "chest_" : ""}boat_${w}`) ??
                this.resolveItemTextureByName(`${wood}_${chest ? "chest_" : ""}boat`);
            if (r) return r;
        }

        // 7.5 Candles: `<color>_candle` -> `candles/<color>_candle`
        if (clean.endsWith("_candle")) {
            const r = this.resolveItemTextureByName(`candles/${clean}`);
            if (r) return r;
        }

        // 8. Direct file in textures/items/
        const directFile = this.resolveItemTextureByName(clean);
        if (directFile) return directFile;

        // 8.5 Waxed copper items (e.g. waxed_copper_chain -> copper_chain)
        if (clean.startsWith("waxed_")) {
            const unwaxed = clean.slice("waxed_".length);
            const r = resolveItemKey(unwaxed) ?? this.resolveItemTextureByName(unwaxed);
            if (r) return r;
        }

        // 9. Common name flips: e.g. `golden_apple` -> `apple_golden`, `raw_beef` -> `beef_raw`
        const parts = clean.split("_");
        if (parts.length === 2) {
            const flipped = `${parts[1]}_${parts[0]}`;
            const r = resolveItemKey(flipped) ?? this.resolveItemTextureByName(flipped);
            if (r) return r;
        }

        return null;
    }

    /**
     * Resolves an inventory 2D sprite for blocks whose in-game inventory icon is flat 2D
     * (doors, rails, torches, lanterns, candles, campfires, brewing_stand, cauldron, hopper,
     * bell, chain, signs, iron_bars, ladder, lever, tripwire_hook, flowers, saplings, bamboo, etc.).
     */
    public getInventory2DBlockSprite(blockId: string): ResolvedBedrockTexture | null {
        const clean = stripMcPrefix(blockId);

        // 1. Prefer dedicated Bedrock 2D item texture (textures/items/* & item_texture.json)
        const itemTex = this.getItemSpriteTexture(clean);
        if (itemTex) return itemTex;

        // 2. Fallback to Bedrock block flat texture for blocks whose inventory sprite is their block PNG
        const blockSpriteAliases: Record<string, string[]> = {
            rail: ["rail_normal"],
            golden_rail: ["rail_golden"],
            powered_rail: ["rail_golden"],
            detector_rail: ["rail_detector"],
            activator_rail: ["rail_activator"],
            torch: ["torch_on"],
            redstone_torch: ["redstone_torch_on"],
            soul_torch: ["soul_torch"],
            copper_torch: ["copper_torch"],
            lever: ["lever"],
            tripwire_hook: ["trip_wire_source"],
            iron_bars: ["iron_bars"],
            ladder: ["ladder"],
            poppy: ["flower_rose"],
            dandelion: ["flower_dandelion"],
            blue_orchid: ["flower_blue_orchid"],
            allium: ["flower_allium"],
            azure_bluet: ["flower_houstonia"],
            red_tulip: ["flower_tulip_red"],
            orange_tulip: ["flower_tulip_orange"],
            white_tulip: ["flower_tulip_white"],
            pink_tulip: ["flower_tulip_pink"],
            oxeye_daisy: ["flower_oxeye_daisy"],
            cornflower: ["flower_cornflower"],
            lily_of_the_valley: ["flower_lily_of_the_valley"],
            wither_rose: ["flower_wither_rose"],
            waterlily: ["waterlily"],
            lily_pad: ["waterlily"],
            cobweb: ["web"],
            web: ["web"],
            deadbush: ["deadbush"],
            dead_bush: ["deadbush"],
            pointed_dripstone: ["pointed_dripstone_down_tip"],
            sulfur_spike: ["sulfur_spike_down_tip"],
            amethyst_cluster: ["amethyst_cluster"],
            large_amethyst_bud: ["large_amethyst_bud"],
            medium_amethyst_bud: ["medium_amethyst_bud"],
            small_amethyst_bud: ["small_amethyst_bud"],
            oak_sapling: ["sapling_oak"],
            spruce_sapling: ["sapling_spruce"],
            birch_sapling: ["sapling_birch"],
            jungle_sapling: ["sapling_jungle"],
            acacia_sapling: ["sapling_acacia"],
            dark_oak_sapling: ["sapling_roofed_oak"],
            brown_mushroom: ["mushroom_brown"],
            red_mushroom: ["mushroom_red"],
            open_eyeblossom: ["eyeblossom_blooming"],
            closed_eyeblossom: ["eyeblossom_dormant"],
            frog_spawn: ["frogspawn"],
            frogspawn: ["frogspawn"],
            sunflower: ["double_plant_sunflower_front"],
            lilac: ["double_plant_syringa_top"],
            rose_bush: ["double_plant_rose_top"],
            peony: ["double_plant_paeonia_top"],
            tall_grass: ["double_plant_grass_carried", "double_plant_grass_top"],
            large_fern: ["double_plant_fern_carried", "double_plant_fern_top"],
            short_grass: ["tallgrass_carried", "tallgrass"],
            fern: ["fern_carried", "fern"],
            pale_hanging_moss: ["pale_hanging_moss_middle"],
            twisting_vines: ["twisting_vines_base"],
            pitcher_plant: ["pitcher_crop_top"],
        };

        // Corals & coral fans -> Bedrock `coral_plant_<color>(_dead)?` / `coral_fan_<color>(_dead)?`
        const coralMatch = clean.match(/^(dead_)?(tube|brain|bubble|fire|horn)_(coral|coral_fan)$/);
        if (coralMatch) {
            const [, dead, ctype, kindPart] = coralMatch;
            const colorMap: Record<string, string> = {
                tube: "blue",
                brain: "pink",
                bubble: "purple",
                fire: "red",
                horn: "yellow",
            };
            const col = colorMap[ctype];
            const texName =
                kindPart === "coral_fan"
                    ? `coral_fan_${col}${dead ? "_dead" : ""}`
                    : `coral_plant_${col}${dead ? "_dead" : ""}`;
            const hit = this.resolveBlockTextureByName(texName);
            if (hit) return hit;
        }

        const unwaxed = clean.startsWith("waxed_") ? clean.slice("waxed_".length) : "";
        const cands = [...(blockSpriteAliases[clean] ?? []), clean, ...(unwaxed ? [unwaxed] : [])];
        for (const c of cands) {
            const hit = this.resolveBlockTextureByName(c);
            if (hit) return hit;
        }
        return null;
    }

    /**
     * Resolves official Bedrock localized display names (zh_CN, zh_TW, en_US) for any entry kind.
     */
    public getLocalization(
        kind: "block" | "item" | "entity" | "biome" | "effect" | "enchant",
        rawId: string
    ): { zh_CN: string | null; zh_TW: string | null; en_US: string | null } {
        const id = stripMcPrefix(rawId);

        // Music discs (`music_disc_<track>`) & `disc_fragment_5` combine official `.name` + `.desc` keys in Bedrock `.lang`
        if (kind === "item" && id.startsWith("music_disc_")) {
            const track = id.slice("music_disc_".length);
            const fmt = (map: Map<string, string>, isZh: boolean): string | null => {
                const base = map.get("item.record.name");
                const desc = map.get(`item.record_${track}.desc`);
                if (base && desc) return isZh ? `${base}（${desc}）` : `${base} (${desc})`;
                return desc ?? base ?? null;
            };
            return {
                zh_CN: fmt(this.lang.zh_CN, true),
                zh_TW: fmt(this.lang.zh_TW, true),
                en_US: fmt(this.lang.en_US, false),
            };
        }
        if (kind === "item" && id === "disc_fragment_5") {
            const fmt = (map: Map<string, string>, isZh: boolean): string | null => {
                const base = map.get("item.disc_fragment.name");
                const desc = map.get("item.disc_fragment_5.desc");
                if (base && desc) return isZh ? `${base}（${desc}）` : `${base} (${desc})`;
                return base ?? null;
            };
            return {
                zh_CN: fmt(this.lang.zh_CN, true),
                zh_TW: fmt(this.lang.zh_TW, true),
                en_US: fmt(this.lang.en_US, false),
            };
        }

        const candidates = this.buildLangKeyCandidates(kind, id);

        const lookup = (map: Map<string, string>): string | null => {
            for (const key of candidates) {
                const val = map.get(key);
                if (val) return val;
            }
            return null;
        };

        return {
            zh_CN: lookup(this.lang.zh_CN),
            zh_TW: lookup(this.lang.zh_TW),
            en_US: lookup(this.lang.en_US),
        };
    }

    private buildLangKeyCandidates(
        kind: "block" | "item" | "entity" | "biome" | "effect" | "enchant",
        id: string
    ): string[] {
        const keys: string[] = [];
        const add = (k: string) => {
            if (!keys.includes(k)) keys.push(k);
        };

        if (kind === "block") {
            add(`tile.${id}.name`);
            // Mob heads & skulls use `item.skull.<type>.name` in Bedrock lang files
            const skullLangMap: Record<string, string> = {
                player_head: "item.skull.char.name",
                creeper_head: "item.skull.creeper.name",
                dragon_head: "item.skull.dragon.name",
                piglin_head: "item.skull.piglin.name",
                skeleton_skull: "item.skull.skeleton.name",
                wither_skeleton_skull: "item.skull.wither.name",
                zombie_head: "item.skull.zombie.name",
            };
            if (skullLangMap[id]) add(skullLangMap[id]);
            // Flowers under `tile.red_flower.<id>.name` / `tile.yellow_flower.dandelion.name`
            const flowerMap: Record<string, string> = {
                poppy: "tile.red_flower.poppy.name",
                blue_orchid: "tile.red_flower.blueOrchid.name",
                allium: "tile.red_flower.allium.name",
                azure_bluet: "tile.red_flower.houstonia.name",
                red_tulip: "tile.red_flower.tulipRed.name",
                orange_tulip: "tile.red_flower.tulipOrange.name",
                white_tulip: "tile.red_flower.tulipWhite.name",
                pink_tulip: "tile.red_flower.tulipPink.name",
                oxeye_daisy: "tile.red_flower.oxeyeDaisy.name",
                cornflower: "tile.red_flower.cornflower.name",
                lily_of_the_valley: "tile.red_flower.lilyOfTheValley.name",
                dandelion: "tile.yellow_flower.dandelion.name",
            };
            if (flowerMap[id]) add(flowerMap[id]);

            // Fences in Bedrock use `tile.fence.name` (oak) and `tile.<wood>Fence.name`
            const fenceLangMap: Record<string, string> = {
                oak_fence: "tile.fence.name",
                spruce_fence: "tile.spruceFence.name",
                birch_fence: "tile.birchFence.name",
                jungle_fence: "tile.jungleFence.name",
                acacia_fence: "tile.acaciaFence.name",
                dark_oak_fence: "tile.darkOakFence.name",
            };
            if (fenceLangMap[id]) add(fenceLangMap[id]);

            // Stone, plant, mushroom, prismarine, purpur, infested & special block variants in Bedrock `.lang`
            const blockLangMap: Record<string, string> = {
                stone: "tile.stone.stone.name",
                granite: "tile.stone.granite.name",
                polished_granite: "tile.stone.graniteSmooth.name",
                diorite: "tile.stone.diorite.name",
                polished_diorite: "tile.stone.dioriteSmooth.name",
                andesite: "tile.stone.andesite.name",
                polished_andesite: "tile.stone.andesiteSmooth.name",
                coarse_dirt: "tile.dirt.coarse.name",
                sponge: "tile.sponge.dry.name",
                wet_sponge: "tile.sponge.wet.name",
                short_grass: "tile.tallgrass.grass.name",
                fern: "tile.tallgrass.fern.name",
                sunflower: "tile.double_plant.sunflower.name",
                lilac: "tile.double_plant.syringa.name",
                tall_grass: "tile.double_plant.grass.name",
                large_fern: "tile.double_plant.fern.name",
                rose_bush: "tile.double_plant.rose.name",
                peony: "tile.double_plant.paeonia.name",
                seagrass: "tile.seagrass.seagrass.name",
                crimson_roots: "tile.crimson_roots.crimsonRoots.name",
                warped_roots: "tile.warped_roots.warpedRoots.name",
                prismarine: "tile.prismarine.rough.name",
                prismarine_bricks: "tile.prismarine.bricks.name",
                dark_prismarine: "tile.prismarine.dark.name",
                sea_lantern: "tile.seaLantern.name",
                purpur_block: "tile.purpur_block.default.name",
                purpur_pillar: "tile.purpur_block.lines.name",
                brown_mushroom_block: "tile.brown_mushroom_block.cap.name",
                mushroom_stem: "tile.brown_mushroom_block.stem.name",
                trip_wire: "tile.tripWire.name",
                infested_stone: "tile.monster_egg.stone.name",
                infested_cobblestone: "tile.monster_egg.cobble.name",
                infested_stone_bricks: "tile.monster_egg.brick.name",
                infested_mossy_stone_bricks: "tile.monster_egg.mossybrick.name",
                infested_cracked_stone_bricks: "tile.monster_egg.crackedbrick.name",
                infested_chiseled_stone_bricks: "tile.monster_egg.chiseledbrick.name",
                chiseled_stone_bricks: "tile.stonebrick.chiseled.name",
                mossy_stone_bricks: "tile.stonebrick.mossy.name",
                cracked_stone_bricks: "tile.stonebrick.cracked.name",
                stone_bricks: "tile.stonebrick.default.name",
                chiseled_sandstone: "tile.sandstone.chiseled.name",
                cut_sandstone: "tile.sandstone.cut.name",
                smooth_sandstone: "tile.sandstone.smooth.name",
                chiseled_red_sandstone: "tile.red_sandstone.chiseled.name",
                cut_red_sandstone: "tile.red_sandstone.cut.name",
                smooth_red_sandstone: "tile.red_sandstone.smooth.name",
                chiseled_quartz_block: "tile.quartz_block.chiseled.name",
                quartz_pillar: "tile.quartz_block.lines.name",
                smooth_quartz: "tile.quartz_block.smooth.name",
                chipped_anvil: "tile.anvil.slightlyDamaged.name",
                damaged_anvil: "tile.anvil.veryDamaged.name",
            };
            if (blockLangMap[id]) add(blockLangMap[id]);

            // Stripped legacy wood blocks (`stripped_<wood>_wood` -> `tile.wood.stripped.<wood>.name`)
            const strippedWoodMatch = id.match(/^stripped_(oak|spruce|birch|jungle|acacia|dark_oak)_wood$/);
            if (strippedWoodMatch) {
                add(`tile.wood.stripped.${strippedWoodMatch[1]}.name`);
            }

            // Corals
            const coralColorMap: Record<string, string> = {
                tube: "blue",
                brain: "pink",
                bubble: "purple",
                fire: "red",
                horn: "yellow",
            };
            const coralMatch = id.match(/^(dead_)?(tube|brain|bubble|fire|horn)_(coral_block|coral_fan|coral)$/);
            if (coralMatch) {
                const [, dead, ctype, kindPart] = coralMatch;
                const col = coralColorMap[ctype];
                if (kindPart === "coral_block") add(`tile.coral_block.${col}${dead ? "_dead" : ""}.name`);
                if (kindPart === "coral") add(`tile.coral.${col}${dead ? "_dead" : ""}.name`);
                if (kindPart === "coral_fan") add(`tile.${dead ? "coral_fan_dead" : "coral_fan"}.${col}_fan.name`);
            }

            // Bedrock colored / variant blocks often use `tile.<base>.<variant>.name`
            const colorMatch = id.match(
                /^(white|orange|magenta|light_blue|yellow|lime|pink|gray|light_gray|silver|cyan|purple|blue|brown|green|red|black)_(.+)$/
            );
            if (colorMatch) {
                const [, color, base] = colorMatch;
                const beColor = color === "light_gray" ? "silver" : color === "light_blue" ? "lightBlue" : color;
                const pascalColor = color
                    .split("_")
                    .map((s) => s[0].toUpperCase() + s.slice(1))
                    .join("");
                const bePascalColor = color === "light_gray" ? "Silver" : pascalColor;
                add(`tile.${base}.${beColor}.name`);
                add(`tile.${base}.${color}.name`);
                add(`item.${base}.${beColor}.name`);
                if (base === "terracotta") add(`tile.stained_hardened_clay.${beColor}.name`);
                if (base === "concrete_powder") add(`tile.concretePowder.${beColor}.name`);
                if (base === "stained_glass") add(`tile.stained_glass.${beColor}.name`);
                if (base === "stained_glass_pane") add(`tile.stained_glass_pane.${beColor}.name`);
                if (base === "glazed_terracotta") {
                    add(`tile.glazedTerracotta.${color}.name`);
                    add(`tile.glazedTerracotta.${beColor}.name`);
                }
                if (base === "shulker_box") {
                    add(`tile.shulkerBox${bePascalColor}.name`);
                    add(`tile.shulkerBox${pascalColor}.name`);
                }
                if (base === "bed") {
                    add(`item.bed.${beColor}.name`);
                    add(`item.bed.${color}.name`);
                }
            }
            const woodMatch = id.match(/^(oak|spruce|birch|jungle|acacia|dark_oak|mangrove|cherry|bamboo|crimson|warped|pale_oak)_(.+)$/);
            if (woodMatch) {
                const [, wood, base] = woodMatch;
                const beWood = wood === "dark_oak" ? "big_oak" : wood;
                add(`tile.${base}.${beWood}.name`);
                add(`tile.${base}.${wood}.name`);
                if (base === "planks") add(`tile.planks.${beWood}.name`);
                if (base === "leaves") {
                    add(`tile.leaves.${beWood}.name`);
                    add(`tile.leaves2.${beWood}.name`);
                }
                if (base === "log") {
                    add(`tile.log.${beWood}.name`);
                    add(`tile.log2.${beWood}.name`);
                }
                if (base === "sapling") add(`tile.sapling.${beWood}.name`);
                if (base === "slab" || base === "double_slab") add(`tile.wooden_slab.${beWood}.name`);
                if (base === "fence") add(`tile.fence.${beWood}.name`);
            }
            // Slabs & double slabs under stone_slab / double_stone_slab (1..4)
            if (id.endsWith("_slab") || id.endsWith("_double_slab")) {
                const isDouble = id.endsWith("_double_slab");
                const mat = id.replace(/_(double_)?slab$/, "");
                const slabSpecials: Record<string, [string, string]> = {
                    smooth_stone: ["stone_slab", "stone"],
                    sandstone: ["stone_slab", "sand"],
                    cobblestone: ["stone_slab", "cobble"],
                    brick: ["stone_slab", "brick"],
                    stone_brick: ["stone_slab", "smoothStoneBrick"],
                    prismarine: ["stone_slab2", "prismarine.rough"],
                    dark_prismarine: ["stone_slab2", "prismarine.dark"],
                    prismarine_brick: ["stone_slab2", "prismarine.bricks"],
                    smooth_sandstone: ["stone_slab2", "sandstone.smooth"],
                    end_stone_brick: ["stone_slab3", "end_brick"],
                    smooth_red_sandstone: ["stone_slab3", "red_sandstone.smooth"],
                    polished_andesite: ["stone_slab3", "andesite.smooth"],
                    polished_diorite: ["stone_slab3", "diorite.smooth"],
                    polished_granite: ["stone_slab3", "granite.smooth"],
                    normal_stone: ["stone_slab4", "stone"],
                };
                const sp = slabSpecials[mat];
                if (sp) {
                    if (isDouble) add(`tile.double_${sp[0]}.${sp[1]}.name`);
                    add(`tile.${sp[0]}.${sp[1]}.name`);
                }
                if (isDouble) {
                    add(`tile.double_stone_slab.${mat}.name`);
                    add(`tile.double_stone_slab2.${mat}.name`);
                    add(`tile.double_stone_slab3.${mat}.name`);
                    add(`tile.double_stone_slab4.${mat}.name`);
                }
                add(`tile.stone_slab.${mat}.name`);
                add(`tile.stone_slab2.${mat}.name`);
                add(`tile.stone_slab3.${mat}.name`);
                add(`tile.stone_slab4.${mat}.name`);
            }
            if (id.endsWith("_wall")) {
                const mat = id.replace(/_wall$/, "");
                add(`tile.cobblestone_wall.${mat}.name`);
                if (mat === "cobblestone") add("tile.cobblestone_wall.normal.name");
                if (mat === "mossy_cobblestone") add("tile.cobblestone_wall.mossy.name");
                if (mat === "stone_brick") add("tile.cobblestone_wall.stone_brick.name");
                if (mat === "end_stone_brick") add("tile.cobblestone_wall.end_brick.name");
            }
            if (id === "grass_block") add("tile.grass.name");
            if (id === "border_block") add("tile.border_block.name");
            if (id === "undyed_shulker_box" || id === "shulker_box") {
                add("tile.undyed_shulker_box.name");
                add("tile.shulkerBox.name");
                add("container.shulkerbox");
            }
            if (id.endsWith("_stairs")) {
                add(`tile.stairs_${id.replace(/_stairs$/, "")}.name`);
            }
            // Fallback to item.<id>.name for blocks that are named under item.*
            add(`item.${id}.name`);
            // Strip wax/oxidized/lit prefixes if needed
            const aliasList = BLOCK_JSON_ALIASES[id];
            if (aliasList) {
                for (const a of aliasList) {
                    add(`tile.${a}.name`);
                    add(`item.${a}.name`);
                }
            }
        } else if (kind === "item") {
            add(`item.${id}.name`);
            // Bundles (`item.bundle`, `item.<color>_bundle`) omit `.name` in Bedrock `.lang`
            add(`item.${id}`);

            // Official Bedrock legacy / camelCase item `.lang` key mappings
            const itemLangMap: Record<string, string[]> = {
                enchanted_golden_apple: ["item.appleEnchanted.name"],
                totem_of_undying: ["item.totem.name"],
                turtle_scute: ["item.turtle_shell_piece.name"],
                lodestone_compass: ["item.lodestonecompass.name"],
                firework_rocket: ["item.fireworks.name", "entity.fireworks_rocket.name"],
                firework_star: ["item.fireworksCharge.name"],
                fire_charge: ["item.fireball.name"],
                nether_star: ["item.netherStar.name"],
                carrot_on_a_stick: ["item.carrotOnAStick.name"],
                empty_map: ["item.emptyMap.name"],
                filled_map: ["item.map.name"],
                sugar_cane: ["item.reeds.name"],
                melon_slice: ["item.melon.name"],
                glistering_melon_slice: ["item.speckled_melon.name"],
                popped_chorus_fruit: ["item.chorus_fruit_popped.name"],
                mutton: ["item.muttonRaw.name"],
                cooked_mutton: ["item.muttonCooked.name"],
                cod: ["item.fish.name", "entity.cod.name"],
                cooked_cod: ["item.cooked_fish.name"],
                tropical_fish: ["item.clownfish.name", "entity.tropicalfish.name"],
                leather_horse_armor: ["item.horsearmorleather.name"],
                iron_horse_armor: ["item.horsearmoriron.name"],
                golden_horse_armor: ["item.horsearmorgold.name"],
                diamond_horse_armor: ["item.horsearmordiamond.name"],
                oak_sign: ["item.sign.name"],
                dark_oak_sign: ["item.darkoak_sign.name"],
                bamboo_raft: ["item.boat.bamboo.name"],
                bamboo_chest_raft: ["item.chest_boat.bamboo.name", "entity.chest_raft.name"],
                banner: ["tile.standing_banner.name"],
                potion: ["entity.splash_potion.name"],
                lingering_potion: ["entity.lingering_potion.name"],
                bone_meal: ["item.dye.white.name"],
                cocoa_beans: ["item.dye.brown.name"],
                ink_sac: ["item.dye.black.name"],
                lapis_lazuli: ["item.dye.blue.name"],
                water_bucket: ["item.bucketWater.name"],
                lava_bucket: ["item.bucketLava.name"],
                milk_bucket: ["item.milk.name"],
                powder_snow_bucket: ["item.bucketPowderSnow.name"],
                cod_bucket: ["item.bucketFish.name"],
                salmon_bucket: ["item.bucketSalmon.name"],
                tropical_fish_bucket: ["item.bucketTropical.name"],
                pufferfish_bucket: ["item.bucketPuffer.name"],
                axolotl_bucket: ["item.bucketAxolotl.name"],
                tadpole_bucket: ["item.bucketTadpole.name"],
                sulfur_cube_bucket: ["item.bucketSulfurCube.name"],
            };
            if (itemLangMap[id]) {
                for (const k of itemLangMap[id]) add(k);
            }

            if (id.endsWith("_spawn_egg")) {
                const mob = id.replace(/_spawn_egg$/, "");
                add(`item.spawn_egg.entity.${mob}.name`);
                if (mob === "zombie_pigman" || mob === "zombified_piglin") add("item.spawn_egg.entity.zombie_pigman.name");
                if (mob === "evoker") add("item.spawn_egg.entity.evocation_illager.name");
                if (mob === "tropical_fish") add("item.spawn_egg.entity.tropicalfish.name");
            }
            if (id.endsWith("_dye")) {
                const color = id.replace(/_dye$/, "");
                const beColor = color === "light_gray" ? "silver" : color === "light_blue" ? "lightBlue" : color;
                // Prefer `*_new.name` so black/brown/blue/white_dye map to Black/Brown/Blue/White Dye instead of Ink Sac/Cocoa/Lapis/Bone Meal
                add(`item.dye.${beColor}_new.name`);
                add(`item.dye.${beColor}.name`);
                add(`item.dye.${color}.name`);
            }
            if (id.endsWith("_bed")) {
                const color = id.replace(/_bed$/, "");
                const beColor = color === "light_gray" ? "silver" : color === "light_blue" ? "lightBlue" : color;
                add(`item.bed.${beColor}.name`);
                add(`item.bed.${color}.name`);
            }
            if (id.endsWith("_boat")) {
                const wood = id.replace(/_boat$/, "");
                add(`item.boat.${wood}.name`);
                if (wood === "dark_oak") add("item.boat.big_oak.name");
            }
            if (id.endsWith("_chest_boat")) {
                const wood = id.replace(/_chest_boat$/, "");
                add(`item.chest_boat.${wood}.name`);
                if (wood === "dark_oak") add("item.chest_boat.big_oak.name");
            }
            // Many items in mojang-items.json are block items!
            for (const bk of this.buildLangKeyCandidates("block", id)) {
                add(bk);
            }
        } else if (kind === "entity") {
            add(`entity.${id}.name`);
            if (id.endsWith("_v2")) add(`entity.${id.replace(/_v2$/, "")}.name`);
            if (id === "player") add("entity.player.name");
            if (id === "villager_v2") add("entity.villager.name");
            if (id === "zombie_villager_v2") add("entity.zombie_villager.name");
            if (id === "mooshroom") add("entity.mooshroom.name");
            if (id === "iron_golem") add("entity.iron_golem.name");
            if (id === "snow_golem") add("entity.snow_golem.name");
            if (id === "tnt") add("entity.tnt.name");
            if (id === "falling_block") add("entity.falling_block.name");
            if (id === "xp_orb") add("entity.xp_orb.name");
            if (id === "xp_bottle") add("entity.xp_bottle.name");
            if (id === "eye_of_ender_signal") add("entity.eye_of_ender_signal.name");
            if (id === "ender_crystal") add("entity.ender_crystal.name");
        } else if (kind === "effect") {
            add(`effect.${id}`);
            add(`potion.${id}`);
        } else if (kind === "enchant") {
            add(`enchantment.${id}`);
            add(`enchantment.protect.${id}`);
            add(`enchantment.damage.${id}`);
        } else if (kind === "biome") {
            add(`biome.${id}.name`);
        }

        return keys;
    }
}

export type BedrockTexturePathEntry = string | Record<string, string>;

const MOB_HEAD_IDS = new Set([
    "skull",
    "skeleton_skull",
    "wither_skeleton_skull",
    "zombie_head",
    "player_head",
    "creeper_head",
    "dragon_head",
    "piglin_head",
]);

const NON_ICON_ENTITY_BLOCK_IDS = new Set([
    "banner",
    "standing_banner",
    "wall_banner",
    "shield",
]);

/**
 * Resolves official Bedrock resource-pack texture paths (without file extension,
 * e.g. `textures/items/compass_item` or `{ up, front, side, down }`) for items and blocks,
 * suitable for ActionFormData / LSE button icons and catalog inspection.
 */
export function buildBedrockTexturePaths(
    bedrock: BedrockPack,
    ids: Iterable<string>
): Record<string, BedrockTexturePathEntry> {
    const out: Record<string, BedrockTexturePathEntry> = {};
    const norm = (p: string | undefined | null): string | null => {
        if (!p) return null;
        const clean = p.replace(/\\/g, "/").replace(/^\/+/, "").replace(/\.(png|tga)$/i, "");
        return clean || null;
    };

    const sortedIds = [...new Set(ids)].sort((a, b) => a.localeCompare(b));
    for (const rawId of sortedIds) {
        const id = stripMcPrefix(rawId);

        // Mob heads/skulls, banners, and shield are rendered from 3D entity models in Bedrock
        // (blocks.json only assigns break-particle textures like `soul_sand` / `planks_oak`).
        if (MOB_HEAD_IDS.has(id) || NON_ICON_ENTITY_BLOCK_IDS.has(id)) {
            continue;
        }

        const itemPath = norm(bedrock.getItemSpriteTexture(id)?.relPath);
        const faces = bedrock.getBlockFaceTextures(id, true);

        // Beds & signs only use planks_* in blocks.json for break particles; expose their 2D item sprite cleanly.
        const isParticleOnlyBlock =
            id === "bed" ||
            id.endsWith("_bed") ||
            id === "standing_sign" ||
            id === "wall_sign" ||
            id.endsWith("_sign");
        if (itemPath && isParticleOnlyBlock) {
            out[id] = itemPath;
            continue;
        }

        if (!faces) {
            const fallback = itemPath ?? norm(bedrock.getInventory2DBlockSprite(id)?.relPath);
            if (fallback && !fallback.startsWith("textures/entity/")) out[id] = fallback;
            continue;
        }

        const up = norm(faces.up?.relPath);
        const down = norm(faces.down?.relPath);
        const north = norm(faces.north?.relPath);
        const south = norm(faces.south?.relPath);
        const east = norm(faces.east?.relPath);
        const west = norm(faces.west?.relPath);
        const allSix = [up, down, north, south, east, west].filter((x): x is string => Boolean(x));
        if (allSix.length === 0) {
            if (itemPath && !itemPath.startsWith("textures/entity/")) out[id] = itemPath;
            continue;
        }

        const uniqueSix = new Set(allSix);
        if (uniqueSix.size === 1) {
            const single = allSix[0];
            if (itemPath && itemPath !== single) {
                out[id] = { item: itemPath, block: single };
            } else {
                out[id] = single;
            }
            continue;
        }

        const rec: Record<string, string> = {};
        const usedPaths = new Set<string>();
        const put = (key: string, val: string | null) => {
            if (!val || usedPaths.has(val) || rec[key]) return;
            rec[key] = val;
            usedPaths.add(val);
        };

        if (itemPath && !itemPath.startsWith("textures/entity/")) put("item", itemPath);

        const horiz: Array<["north" | "south" | "east" | "west", string | null]> = [
            ["north", north],
            ["south", south],
            ["east", east],
            ["west", west],
        ];
        const counts = new Map<string, number>();
        for (const [, p] of horiz) {
            if (p) counts.set(p, (counts.get(p) ?? 0) + 1);
        }

        let majPath: string | null = null;
        let majCount = 0;
        for (const [p, cnt] of counts.entries()) {
            if (cnt > majCount || (cnt === majCount && majPath && /side/i.test(p) && !/side/i.test(majPath))) {
                majPath = p;
                majCount = cnt;
            }
        }

        // Semantic key inference for horizontal directional faces
        const semanticKeyFor = (dir: string, p: string, nonMajCount: number): string => {
            const base = p.split("/").pop() || p;
            if (/(?:^|_)(front|face)(?:_|$)/i.test(base) && !rec.front) return "front";
            if (/(?:^|_)back(?:_|$)/i.test(base) && !rec.back) return "back";
            if (/(?:^|_)top(?:_|$)/i.test(base) && !rec.up && !rec.up_down) return "up";
            if (/(?:^|_)bottom(?:_|$)/i.test(base) && !rec.down && !rec.up_down) return "down";
            if (/(?:^|_)pot(?:_|$)/i.test(base) && !rec.pot) return "pot";
            if (nonMajCount === 1 && !rec.front) return "front";
            return dir;
        };

        // Add vertical faces unless they duplicate the horizontal majority `side` (e.g. barrel, stained_glass_pane)
        if (up && down && up === down) {
            if (up !== majPath) put("up_down", up);
        } else {
            if (up && up !== majPath) put("up", up);
            if (down && down !== majPath) put("down", down);
        }

        if (counts.size === 1 && majPath) {
            put("side", majPath);
        } else if (majPath && majCount >= 2) {
            const nonMaj: Array<[string, string]> = [];
            const seenNonMaj = new Set<string>();
            for (const [dir, p] of horiz) {
                if (p && p !== majPath && !seenNonMaj.has(p)) {
                    seenNonMaj.add(p);
                    nonMaj.push([dir, p]);
                }
            }
            for (const [dir, p] of nonMaj) {
                put(semanticKeyFor(dir, p, nonMaj.length), p);
            }
            put("side", majPath);
        } else {
            for (const [dir, p] of horiz) {
                if (p) put(semanticKeyFor(dir, p, counts.size), p);
            }
        }

        const keys = Object.keys(rec);
        if (keys.length === 1) {
            out[id] = rec[keys[0]];
        } else if (keys.length > 1) {
            out[id] = rec;
        }
    }

    return out;
}

export function loadBedrockMetadata(metaDir: string): BedrockMetadata {
    const readList = (fileName: string, arrayKey: string): BedrockMetadataEntry[] => {
        const fp = path.join(metaDir, fileName);
        const data = readJsonWithComments<Record<string, unknown>>(fp);
        if (!data) return [];
        const arr = data[arrayKey];
        if (!Array.isArray(arr)) return [];
        return arr as BedrockMetadataEntry[];
    };

    return {
        blocks: readList("mojang-blocks.json", "data_items"),
        items: readList("mojang-items.json", "data_items"),
        entities: readList("mojang-entities.json", "data_items"),
        biomes: readList("mojang-biomes.json", "data_items"),
        effects: readList("mojang-effects.json", "data_items"),
        enchantments: readList("mojang-enchantments.json", "data_items"),
    };
}
