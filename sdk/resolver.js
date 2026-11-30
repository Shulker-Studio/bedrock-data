// packages/resolver/durability.ts
/**
* Zero-dependency Minecraft Bedrock Edition item durability calculator & lookup table.
*/
var TOOL_TYPES = [
	"sword",
	"pickaxe",
	"axe",
	"shovel",
	"hoe",
	"spear"
];
var TOOL_TIER_DURABILITY = {
	wooden: 59,
	stone: 131,
	copper: 190,
	iron: 250,
	golden: 32,
	diamond: 1561,
	netherite: 2031
};
var ARMOR_SLOT_MULTIPLIER = {
	helmet: 11,
	chestplate: 16,
	leggings: 15,
	boots: 13
};
var ARMOR_TIER_FACTOR = {
	leather: 5,
	golden: 7,
	copper: 11,
	chainmail: 15,
	iron: 15,
	diamond: 33,
	netherite: 37
};
var SPECIAL_DURABILITY = {
	turtle_helmet: 275,
	elytra: 432,
	shield: 336,
	bow: 384,
	crossbow: 464,
	trident: 250,
	mace: 500,
	flint_and_steel: 64,
	shears: 238,
	fishing_rod: 384,
	carrot_on_a_stick: 25,
	warped_fungus_on_a_stick: 100,
	brush: 64,
	wolf_armor: 64
};
var DURABILITY_ALIASES = {
	turtle_shell: "turtle_helmet",
	broken_elytra: "elytra"
};
/** Complete canonical Bedrock Edition item max durability table (`ItemDurabilityComponent.maxDurability`) */
var ITEM_DURABILITY = Object.freeze((() => {
	const map = {};
	for (const [tier, max] of Object.entries(TOOL_TIER_DURABILITY)) for (const tool of TOOL_TYPES) map[`${tier}_${tool}`] = max;
	for (const [tier, factor] of Object.entries(ARMOR_TIER_FACTOR)) for (const [slot, mult] of Object.entries(ARMOR_SLOT_MULTIPLIER)) map[`${tier}_${slot}`] = factor * mult;
	Object.assign(map, SPECIAL_DURABILITY);
	return map;
})());
/** Normalizes a Minecraft item identifier (`minecraft:gold_pickaxe` -> `golden_pickaxe`) */
function normalizeItemId(rawId) {
	const id = String(rawId ?? "").trim().toLowerCase().replace(/^minecraft:/, "");
	if (!id) return "";
	if (DURABILITY_ALIASES[id]) return DURABILITY_ALIASES[id];
	if (id.startsWith("gold_") && ITEM_DURABILITY[`golden_${id.slice(5)}`]) return `golden_${id.slice(5)}`;
	if (id.startsWith("wood_") && ITEM_DURABILITY[`wooden_${id.slice(5)}`]) return `wooden_${id.slice(5)}`;
	return id;
}
/** Returns true if the item uses Minecraft's armor Unbreaking durability formula */
function isArmorItem(rawId) {
	const id = normalizeItemId(rawId);
	return /_(helmet|chestplate|leggings|boots)$/.test(id);
}
/** Returns the official Bedrock max durability for an item, or `null` if the item has no durability */
function getMaxDurability(rawId) {
	const val = ITEM_DURABILITY[normalizeItemId(rawId)];
	return typeof val === "number" ? val : null;
}
/**
* Computes Minecraft's exact HSV durability bar color (`H = ratio / 3`, `S = 1`, `V = 1`):
* `1.0` -> `#00FF00` (green), `0.5` -> `#FFFF00` (yellow), `0.0` -> `#FF0000` (red).
*/
function durabilityColorHex(ratio) {
	const t = Math.max(0, Math.min(1, Number(ratio) || 0));
	let r;
	let g;
	if (t >= .5) {
		r = Math.round((1 - (t - .5) * 2) * 255);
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
function expectedEffectiveDurability(durability, unbreakingLevel = 0, armor = false) {
	const base = Math.max(0, Number(durability) || 0);
	const lvl = Math.max(0, Math.floor(Number(unbreakingLevel) || 0));
	if (lvl === 0) return base;
	if (armor) return Math.round(base / (.6 + .4 / (lvl + 1)));
	return Math.round(base * (lvl + 1));
}
/**
* Calculates full durability state and ready-to-bind CSS variables for `.mc-durability`.
*/
function calcDurability(rawId, value = 0, options = {}) {
	const id = normalizeItemId(rawId);
	const max = typeof options.max === "number" && Number.isFinite(options.max) && options.max > 0 ? Math.floor(options.max) : getMaxDurability(id);
	if (!max) return null;
	const mode = options.mode === "remaining" ? "remaining" : "damage";
	const num = Number(value);
	const safeVal = Number.isFinite(num) ? num : 0;
	const damage = mode === "remaining" ? Math.max(0, Math.min(max, Math.round(max - safeVal))) : Math.max(0, Math.min(max, Math.round(safeVal)));
	const remaining = max - damage;
	const ratio = remaining / max;
	const percent = Math.round(ratio * 100);
	const barPixels = Math.max(0, Math.min(13, Math.round(ratio * 13)));
	const barWidthPct = Number((barPixels / 13 * 100).toFixed(2));
	const colorHex = durabilityColorHex(ratio);
	const showBar = damage > 0;
	const broken = remaining <= 0;
	const unbreaking = Math.max(0, Math.floor(Number(options.unbreaking) || 0));
	const armor = isArmorItem(id);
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
		effectiveRemaining: expectedEffectiveDurability(remaining, unbreaking, armor),
		effectiveMax: expectedEffectiveDurability(max, unbreaking, armor),
		cssVars: {
			"--mc-durability-pct": `${barWidthPct}%`,
			"--mc-durability-color": colorHex
		},
		cssStyle: `--mc-durability-pct:${barWidthPct}%;--mc-durability-color:${colorHex}`
	};
}
// packages/resolver/resolver.ts
var DEFAULT_SIZE = 128;
var TEXTURE_FACE_PRIORITY = [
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
	"block"
];
var TEXTURE_FACE_ALIASES = {
	top: ["up", "up_down"],
	up: ["up", "up_down"],
	bottom: ["down", "up_down"],
	down: ["down", "up_down"],
	front: ["front", "north"],
	north: [
		"north",
		"front",
		"side"
	],
	back: ["back", "south"],
	side: [
		"side",
		"east",
		"west",
		"south"
	]
};
function normalizeId(raw) {
	return String(raw ?? "").trim().toLowerCase().replace(/^minecraft:/, "");
}
function parseIdAndData(rawId, data = 0) {
	let cleanId = normalizeId(rawId);
	let dataVal = data;
	if (cleanId.includes(":")) {
		const i = cleanId.lastIndexOf(":");
		const tail = cleanId.slice(i + 1);
		if (/^-?\d+$/.test(tail)) {
			if (dataVal === void 0 || dataVal === null || dataVal === "" || dataVal === 0) dataVal = tail;
			cleanId = cleanId.slice(0, i);
		}
	}
	const dv = dataVal === void 0 || dataVal === null || dataVal === "" ? "0" : String(dataVal).trim();
	const candidates = cleanId.startsWith("silver_") ? [cleanId, cleanId.replace(/^silver_/, "light_gray_")] : [cleanId];
	return {
		cleanId,
		dv,
		candidates
	};
}
function snapSize(requested, availableSizes) {
	const sizes = Array.isArray(availableSizes) && availableSizes.length > 0 ? availableSizes.map(Number).filter((n) => Number.isFinite(n) && n > 0) : [
		256,
		128,
		64,
		48
	];
	const num = Number(requested);
	if (!Number.isFinite(num) || num <= 0) return sizes.includes(DEFAULT_SIZE) ? DEFAULT_SIZE : sizes[0];
	let best = sizes[0];
	let bestDiff = Math.abs(num - best);
	for (const s of sizes) {
		const diff = Math.abs(num - s);
		if (diff < bestDiff || diff === bestDiff && s > best) {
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
		entities: new Set(map.entities || [])
	};
}
function isLookupIndex(value) {
	return value.icons instanceof Set;
}
/**
* Resolves `(id, data, size)` against `resolve-map.json`.
*/
function resolveIcon(indexOrMap, rawId, data = 0, size = DEFAULT_SIZE, options = {}) {
	const { map, icons, blocks, entities } = isLookupIndex(indexOrMap) ? indexOrMap : buildLookupIndex(indexOrMap);
	const { cleanId, dv, candidates } = parseIdAndData(rawId, data);
	if (!cleanId) return null;
	const prefType = String(options.type || "item").trim().toLowerCase();
	const aliases = map.aliases || {};
	const aux = map.aux || {};
	const pick = (candidate) => {
		if (!candidate) return null;
		if (prefType === "entity") return entities.has(candidate) ? {
			slot: "entity",
			target: candidate
		} : null;
		if (prefType === "block") {
			if (blocks.has(candidate)) return {
				slot: "block",
				target: candidate
			};
			if (icons.has(candidate)) return {
				slot: "root",
				target: candidate
			};
			return null;
		}
		if (icons.has(candidate)) return {
			slot: "root",
			target: candidate
		};
		if (blocks.has(candidate)) return {
			slot: "block",
			target: candidate
		};
		if (entities.has(candidate)) return {
			slot: "entity",
			target: candidate
		};
		return null;
	};
	let hit = null;
	for (const cand of candidates) {
		const auxTarget = aux[cand]?.[dv] ?? aux[aliases[cand]]?.[dv];
		if (auxTarget) {
			hit = pick(auxTarget) ?? pick(aliases[auxTarget]);
			if (hit) break;
		}
	}
	if (!hit) for (const cand of candidates) {
		hit = pick(cand);
		if (hit) break;
	}
	if (!hit) {
		for (const cand of candidates) if (aliases[cand]) {
			hit = pick(aliases[cand]);
			if (hit) break;
		}
	}
	if (!hit) return null;
	const snapped = snapSize(size, map.sizes);
	const dir = map.imageDirs?.[String(snapped)] || `icons/${snapped}`;
	const encoded = encodeURIComponent(hit.target);
	const relativePath = hit.slot === "root" ? `${dir}/${encoded}.png` : `${dir}/${hit.slot}/${encoded}.png`;
	return {
		category: hit.slot,
		target: hit.target,
		size: snapped,
		dir,
		relativePath
	};
}
/**
* Resolves `(id, data)` to its official Bedrock resource-pack texture path map.
*/
function resolveTexturePaths(indexOrMap, rawId, data = 0) {
	const map = isLookupIndex(indexOrMap) ? indexOrMap.map : indexOrMap;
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
	for (const cand of candidates) if (aliases[cand]) {
		const hit = pick(aliases[cand]);
		if (hit) return hit;
	}
	return null;
}
/**
* Resolves `(id, data, face?)` to a single official Bedrock resource-pack texture path string.
*/
function resolveTexturePath(indexOrMap, rawId, data = 0, face) {
	const paths = resolveTexturePaths(indexOrMap, rawId, data);
	if (!paths) return null;
	if (face !== void 0 && face !== null && String(face).trim() !== "") {
		const cleanFace = String(face).trim().toLowerCase();
		if (paths[cleanFace]) return paths[cleanFace];
		const fallbacks = TEXTURE_FACE_ALIASES[cleanFace];
		if (fallbacks) {
			for (const key of fallbacks) if (paths[key]) return paths[key];
		}
		if (paths.default) return paths.default;
		return null;
	}
	for (const key of TEXTURE_FACE_PRIORITY) if (paths[key]) return paths[key];
	const firstKey = Object.keys(paths)[0];
	return firstKey ? paths[firstKey] : null;
}
/**
* Loads `resolve-map.json` once from the same CDN base as `resolver.js` (or a custom `baseUrl`)
* and returns a fast synchronous icon URL resolver.
*/
async function createBedrockResolver(options = {}) {
	const inferredBase = new URL("data:video/mp2t;base64,ZXhwb3J0ICogZnJvbSAiLi9kdXJhYmlsaXR5LnRzIjsKZXhwb3J0ICogZnJvbSAiLi9yZXNvbHZlci50cyI7Cg==", "" + import.meta.url).href.replace(/\/+$/, "").replace(/\/sdk$/, "");
	const baseUrl = String(options.baseUrl || inferredBase).replace(/\/+$/, "");
	const fetchImpl = options.fetch || globalThis.fetch;
	let map = options.map;
	if (!map) {
		const res = await fetchImpl(`${baseUrl}/data/resolve-map.json`);
		if (!res.ok) throw new Error(`Failed to load data/resolve-map.json (${res.status}) from ${baseUrl}`);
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
	const resolver = {
		baseUrl,
		map,
		resolve(id, data = 0, size = DEFAULT_SIZE, opts = {}) {
			const r = resolveIcon(index, id, data, size, opts);
			return r ? {
				...r,
				url: `${baseUrl}/${r.relativePath}`
			} : null;
		},
		iconUrl(id, data = 0, size = DEFAULT_SIZE, opts = {}) {
			const r = resolveIcon(index, id, data, size, opts);
			return r ? `${baseUrl}/${r.relativePath}` : null;
		},
		texturePath(id, data = 0, face = void 0) {
			return resolveTexturePath(index, id, data, face);
		},
		texturePaths(id, data = 0) {
			return resolveTexturePaths(index, id, data);
		},
		textureUrl(id, data = 0, face = void 0) {
			const p = resolveTexturePath(index, id, data, face);
			if (!p) return null;
			const encoded = p.replace(/^\/+/, "").replace(/\.(png|tga)$/i, "").split("/").map(encodeURIComponent).join("/");
			return `${baseUrl}/${encoded}.png`;
		},
		glintUrl() {
			return overlays?.glint ? `${baseUrl}/${overlays.glint}` : `${baseUrl}/overlays/glint.png`;
		},
		trimUrl(armorId, material) {
			const cleanArmor = normalizeId(armorId);
			const slotMatch = cleanArmor.match(/(helmet|chestplate|leggings|boots)$/);
			const slot = slotMatch ? slotMatch[1] : cleanArmor;
			if (![
				"helmet",
				"chestplate",
				"leggings",
				"boots"
			].includes(slot)) return null;
			const mat = normalizeId(material).replace(/_(ingot|crystal|shard|dust|brick)$/, "").replace(/^golden$/, "gold");
			if (!mat) return null;
			const armorMatMatch = cleanArmor.match(/^(leather|chainmail|iron|golden|gold|diamond|netherite|copper)_/);
			const armorMat = armorMatMatch ? armorMatMatch[1].replace(/^golden$/, "gold") : "";
			const darker = `${mat}_darker`;
			const chosenPalette = armorMat && armorMat === mat && (trimPaletteSet.size === 0 || trimPaletteSet.has(darker)) ? darker : mat;
			if (trimPaletteSet.size > 0 && !trimPaletteSet.has(chosenPalette)) return null;
			const dir = overlays?.trims?.dir || "overlays/trims";
			return `${baseUrl}/${dir}/${slot}_${chosenPalette}.png`;
		},
		bannerBaseUrl() {
			return overlays?.banner?.base ? `${baseUrl}/${overlays.banner.base}` : `${baseUrl}/overlays/banner/base.png`;
		},
		bannerPatternUrl(pattern) {
			const raw = normalizeId(pattern);
			const canonical = bannerShortCodes[raw] || raw;
			if (canonical === "base") return resolver.bannerBaseUrl();
			if (bannerPatternSet.size > 0 && !bannerPatternSet.has(canonical)) return null;
			const dir = overlays?.banner?.dir || "overlays/banner";
			return `${baseUrl}/${dir}/${encodeURIComponent(canonical)}.png`;
		},
		bannerColorHex(color) {
			if (typeof color === "number" || /^\d+$/.test(String(color))) {
				const name = bannerColorOrder[Number(color)];
				return name && bannerColors[name] || "#F9FFFE";
			}
			const clean = normalizeId(color).replace(/^silver$/, "light_gray");
			if (clean.startsWith("#")) return clean;
			return bannerColors[clean] || "#F9FFFE";
		},
		bannerLayers(layers) {
			if (!Array.isArray(layers)) return [];
			const out = [];
			for (const layer of layers) {
				if (!layer) continue;
				const maskUrl = resolver.bannerPatternUrl(layer.pattern);
				if (!maskUrl) continue;
				const rawPat = normalizeId(layer.pattern);
				out.push({
					pattern: bannerShortCodes[rawPat] || rawPat,
					colorHex: resolver.bannerColorHex(layer.color),
					maskUrl
				});
			}
			return out;
		},
		uiUrl(name) {
			const clean = normalizeId(name).replace(/\.png$/i, "");
			if (!clean) return null;
			if (uiAssetSet.size > 0 && !uiAssetSet.has(clean)) return null;
			const dir = overlays?.ui?.dir || "overlays/ui";
			return `${baseUrl}/${dir}/${encodeURIComponent(clean)}.png`;
		},
		effectUrl(effectId) {
			const raw = normalizeId(effectId).replace(/_effect$/, "");
			if (!raw) return null;
			const canonical = effectAliases[raw] || raw;
			if (effectSet.size > 0 && !effectSet.has(canonical)) return null;
			const dir = overlays?.ui?.effectsDir || "overlays/ui/effects";
			return `${baseUrl}/${dir}/${encodeURIComponent(canonical)}.png`;
		},
		maxDurability(id) {
			return getMaxDurability(id);
		},
		durability(id, value = 0, opts = {}) {
			return calcDurability(id, value, opts);
		}
	};
	return resolver;
}
export { ITEM_DURABILITY, buildLookupIndex, calcDurability, createBedrockResolver, durabilityColorHex, expectedEffectiveDurability, getMaxDurability, isArmorItem, resolveIcon, resolveTexturePath, resolveTexturePaths };
