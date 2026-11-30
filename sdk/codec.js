// packages/codec/index.ts
/**
* Standalone zero-dependency codec for Minecraft Bedrock Banner (`?b=`) and
* Armor Trim (`?t=`) compact numeric JSON / Base64URL parameters.
*
* Completely decoupled from item textures and `resolve-map.json` — works in
* browsers, Node.js, edge runtimes, and bots with zero network requests.
*
* All ID arrays below are APPEND-ONLY: existing indices never change across
* Minecraft updates; new Mojang additions are only appended to the end.
*/
var BANNER_COLORS = [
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
	"white"
];
var BANNER_COLOR_HEX = {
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
	white: "#F9FFFE"
};
var BANNER_PATTERNS = [
	"border",
	"bricks",
	"circle",
	"creeper",
	"cross",
	"curly_border",
	"diagonal_left",
	"diagonal_right",
	"diagonal_up_left",
	"diagonal_up_right",
	"flow",
	"flower",
	"globe",
	"gradient",
	"gradient_up",
	"guster",
	"half_horizontal",
	"half_horizontal_bottom",
	"half_vertical",
	"half_vertical_right",
	"mojang",
	"piglin",
	"rhombus",
	"skull",
	"small_stripes",
	"square_bottom_left",
	"square_bottom_right",
	"square_top_left",
	"square_top_right",
	"straight_cross",
	"stripe_bottom",
	"stripe_center",
	"stripe_downleft",
	"stripe_downright",
	"stripe_left",
	"stripe_middle",
	"stripe_right",
	"stripe_top",
	"triangle_bottom",
	"triangle_top",
	"triangles_bottom",
	"triangles_top"
];
var BANNER_SHORT_CODES = {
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
	gus: "guster"
};
var TRIM_SLOTS = [
	"helmet",
	"chestplate",
	"leggings",
	"boots"
];
var DEFAULT_LEATHER_DYE = "#A06540";
var TRIM_ARMORS = [
	"none",
	"leather",
	"chainmail",
	"iron",
	"gold",
	"diamond",
	"netherite",
	"copper",
	"turtle",
	"elytra",
	"carved_pumpkin",
	"skeleton_skull",
	"wither_skeleton_skull",
	"zombie_head",
	"creeper_head",
	"player_head",
	"piglin_head",
	"dragon_head"
];
var NON_TRIMMABLE_WEARABLES = /* @__PURE__ */ new Set([
	"elytra",
	"carved_pumpkin",
	"skeleton_skull",
	"wither_skeleton_skull",
	"zombie_head",
	"creeper_head",
	"player_head",
	"piglin_head",
	"dragon_head"
]);
var TRIM_PATTERNS = [
	"none",
	"bolt",
	"coast",
	"dune",
	"eye",
	"flow",
	"host",
	"raiser",
	"rib",
	"sentry",
	"shaper",
	"silence",
	"snout",
	"spire",
	"tide",
	"vex",
	"ward",
	"wayfinder",
	"wild"
];
var TRIM_ORES = [
	"quartz",
	"iron",
	"netherite",
	"redstone",
	"copper",
	"gold",
	"emerald",
	"diamond",
	"lapis",
	"amethyst",
	"resin"
];
var TRIM_OFFHANDS = [
	"none",
	"shield",
	"totem",
	"banner_shield"
];
var TRIM_POSES = [
	"default",
	"no_pose",
	"solemn",
	"athena",
	"brandish",
	"honor",
	"entertain",
	"salute",
	"riposte",
	"zombie",
	"cancan_a",
	"cancan_b",
	"hero"
];
function encodeBase64Url(obj) {
	const bytes = new TextEncoder().encode(JSON.stringify(obj));
	let bin = "";
	for (const b of bytes) bin += String.fromCharCode(b);
	return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function decodeBase64Url(str) {
	const norm = String(str || "").trim().replace(/-/g, "+").replace(/_/g, "/");
	const pad = norm.length % 4 === 0 ? "" : "=".repeat(4 - norm.length % 4);
	const bin = atob(norm + pad);
	const bytes = new Uint8Array(bin.length);
	for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
	return JSON.parse(new TextDecoder().decode(bytes));
}
function resolveBannerColor(value, fallback = "white") {
	if (typeof value === "number" || /^\d+$/.test(String(value))) return BANNER_COLORS[Number(value)] || fallback;
	const s = String(value || "").trim().toLowerCase().replace(/^silver$/, "light_gray");
	return BANNER_COLOR_HEX[s] ? s : fallback;
}
function resolveBannerPattern(value) {
	if (typeof value === "number" || /^\d+$/.test(String(value))) return BANNER_PATTERNS[Number(value)] || null;
	const s = String(value || "").trim().toLowerCase();
	const canonical = BANNER_SHORT_CODES[s] || s;
	return BANNER_PATTERNS.includes(canonical) ? canonical : null;
}
/**
* Builds the compact numeric JSON payload for a banner:
* - Default (`fabric=true, enchanted=false`): `[baseColorIdx, [patternIdx, colorIdx], ...]`
* - With flags: `{ b: baseColorIdx, l: [[patternIdx, colorIdx], ...], f?: 0, e?: 1 }`
*/
function buildBannerPayload(banner) {
	const colorIdx = (name) => {
		const i = BANNER_COLORS.indexOf(resolveBannerColor(name, "white"));
		return i >= 0 ? i : 15;
	};
	const patIdx = (name) => {
		const canonical = resolveBannerPattern(name);
		const i = canonical ? BANNER_PATTERNS.indexOf(canonical) : -1;
		return i >= 0 ? i : name;
	};
	const baseIdx = colorIdx(banner?.baseColor ?? "white");
	const layers = (banner?.layers || []).map((ly) => [patIdx(ly.pattern), colorIdx(ly.color)]);
	const fabric = banner?.fabric !== false;
	const enchanted = Boolean(banner?.enchanted);
	if (fabric && !enchanted) return [baseIdx, ...layers];
	const payload = {
		b: baseIdx,
		l: layers
	};
	if (!fabric) payload.f = 0;
	if (enchanted) payload.e = 1;
	return payload;
}
function encodeBanner(banner) {
	return encodeBase64Url(buildBannerPayload(banner));
}
function asRecord(val) {
	return val && typeof val === "object" && !Array.isArray(val) ? val : null;
}
/**
* Decodes a Base64URL string (or already-parsed JSON object/array) into normalized banner state:
* `{ baseColor, layers: [{ pattern, color }], fabric, enchanted }`
*/
function decodeBanner(input) {
	const parsed = typeof input === "string" ? decodeBase64Url(input) : input;
	const result = {
		baseColor: "white",
		layers: [],
		fabric: true,
		enchanted: false
	};
	let rawLayers = null;
	if (Array.isArray(parsed)) {
		if (parsed.length > 0 && !Array.isArray(parsed[0]) && typeof parsed[0] !== "object") {
			result.baseColor = resolveBannerColor(parsed[0], "white");
			rawLayers = parsed.slice(1);
		} else rawLayers = parsed;
	} else {
		const obj = asRecord(parsed);
		if (obj) {
			const baseVal = obj.b ?? obj.base ?? obj.Base;
			if (baseVal !== void 0) result.baseColor = resolveBannerColor(baseVal, "white");
			if (obj.f !== void 0 || obj.fabric !== void 0) result.fabric = Boolean(obj.f ?? obj.fabric);
			if (obj.e !== void 0 || obj.enchanted !== void 0) result.enchanted = Boolean(obj.e ?? obj.enchanted);
			rawLayers = Array.isArray(obj.l) && obj.l || Array.isArray(obj.layers) && obj.layers || Array.isArray(obj.patterns) && obj.patterns || Array.isArray(obj.Patterns) && obj.Patterns || null;
		}
	}
	if (rawLayers) for (const item of rawLayers) {
		const itemObj = asRecord(item);
		const pRaw = Array.isArray(item) ? item[0] : itemObj?.pattern ?? itemObj?.Pattern ?? itemObj?.p;
		const cRaw = Array.isArray(item) ? item[1] : itemObj?.color ?? itemObj?.Color ?? itemObj?.c;
		const pat = resolveBannerPattern(pRaw);
		if (pat) result.layers.push({
			pattern: pat,
			color: resolveBannerColor(cRaw, "white")
		});
	}
	return result;
}
function resolveFromTable(table, value, fallback) {
	if (typeof value === "number" || /^\d+$/.test(String(value))) return table[Number(value)] || fallback;
	const s = String(value || "").trim().toLowerCase();
	return table.includes(s) ? s : fallback;
}
function normalizeDyeHex(raw) {
	const clean = String(raw || "").trim().replace(/^#/, "");
	return /^[0-9a-fA-F]{6}$/.test(clean) ? "#" + clean.toUpperCase() : DEFAULT_LEATHER_DYE;
}
/**
* Builds the compact numeric JSON payload for a 4-slot armor trim loadout:
* - Each slot (helmet, chestplate, leggings, boots):
*   - `0` when unequipped (`armor === "none"`)
*   - `[armorIdx]` when untrimmed and default color
*   - `[armorIdx, patternIdx, oreIdx]` when trimmed
*   - `[1, patternIdx, oreIdx, "RRGGBB"]` when custom-dyed leather
* - Default (`bodyMode="stand", enchanted=false`): `[slot0, slot1, slot2, slot3]`
* - With flags: `{ p: [...], m?: 1, e?: 1 }` (`m=1` -> `"steve"`)
*/
function buildTrimsPayload(config) {
	const idxOf = (arr, val, fallback) => {
		const i = arr.indexOf(val);
		return i >= 0 ? i : fallback;
	};
	const pieces = config?.pieces || {};
	const piecesArr = TRIM_SLOTS.map((slot) => {
		const pc = pieces[slot] || {};
		const armorName = pc.armor || "none";
		const aIdx = idxOf(TRIM_ARMORS, armorName, 0);
		if (aIdx === 0) return 0;
		if (NON_TRIMMABLE_WEARABLES.has(armorName)) return [aIdx];
		const pIdx = idxOf(TRIM_PATTERNS, pc.pattern || "none", 0);
		const oIdx = idxOf(TRIM_ORES, pc.ore || "gold", 5);
		const dye = normalizeDyeHex(pc.dye);
		if (armorName === "leather" && dye !== "#A06540") return [
			aIdx,
			pIdx,
			oIdx,
			dye.slice(1)
		];
		if (pIdx === 0) return [aIdx];
		return [
			aIdx,
			pIdx,
			oIdx
		];
	});
	const bodyMode = config?.bodyMode === "steve" ? "steve" : config?.bodyMode === "alex" ? "alex" : "stand";
	const enchanted = Boolean(config?.enchanted);
	const offhand = resolveFromTable(TRIM_OFFHANDS, config?.offhand || "none", "none");
	const offhandIdx = TRIM_OFFHANDS.indexOf(offhand);
	const pose = resolveFromTable(TRIM_POSES, config?.pose || "default", "default");
	const poseIdx = TRIM_POSES.indexOf(pose);
	const hasOffhandBanner = offhand === "banner_shield" && config?.offhandBanner;
	if (bodyMode === "stand" && !enchanted && offhandIdx === 0 && poseIdx === 0) return piecesArr;
	const payload = { p: piecesArr };
	if (bodyMode === "steve") payload.m = 1;
	else if (bodyMode === "alex") payload.m = 2;
	if (enchanted) payload.e = 1;
	if (offhandIdx > 0) payload.o = offhandIdx;
	if (hasOffhandBanner) payload.ob = buildBannerPayload(config.offhandBanner);
	if (poseIdx > 0) payload.a = poseIdx;
	return payload;
}
function encodeTrims(config) {
	return encodeBase64Url(buildTrimsPayload(config));
}
/**
* Decodes a Base64URL string (or parsed JSON) into normalized armor trim state.
*/
function decodeTrims(input) {
	const parsed = typeof input === "string" ? decodeBase64Url(input) : input;
	const result = {
		bodyMode: "stand",
		pose: "default",
		enchanted: false,
		offhand: "none",
		offhandBanner: null,
		pieces: {
			helmet: {
				armor: "none",
				pattern: "none",
				ore: "gold",
				dye: DEFAULT_LEATHER_DYE
			},
			chestplate: {
				armor: "none",
				pattern: "none",
				ore: "gold",
				dye: DEFAULT_LEATHER_DYE
			},
			leggings: {
				armor: "none",
				pattern: "none",
				ore: "gold",
				dye: DEFAULT_LEATHER_DYE
			},
			boots: {
				armor: "none",
				pattern: "none",
				ore: "gold",
				dye: DEFAULT_LEATHER_DYE
			}
		}
	};
	const obj = asRecord(parsed);
	const rawPieces = Array.isArray(parsed) ? parsed : Array.isArray(obj?.p) ? obj.p : null;
	if (obj) {
		if (obj.m === 1 || obj.body === "steve") result.bodyMode = "steve";
		else if (obj.m === 2 || obj.body === "alex") result.bodyMode = "alex";
		else if (obj.m === 0 || obj.body === "stand") result.bodyMode = "stand";
		if (obj.a !== void 0 || obj.pose !== void 0) result.pose = resolveFromTable(TRIM_POSES, obj.a ?? obj.pose, "default");
		if (obj.e !== void 0 || obj.enchanted !== void 0) result.enchanted = Boolean(obj.e ?? obj.enchanted);
		if (obj.o !== void 0 || obj.offhand !== void 0) result.offhand = resolveFromTable(TRIM_OFFHANDS, obj.o ?? obj.offhand, "none");
		if (obj.ob !== void 0 || obj.offhandBanner !== void 0) try {
			result.offhandBanner = decodeBanner(obj.ob ?? obj.offhandBanner);
		} catch {
			result.offhandBanner = null;
		}
	}
	if (rawPieces) TRIM_SLOTS.forEach((slot, idx) => {
		const entry = rawPieces[idx];
		if (entry === 0 || entry === "none" || entry === null || entry === void 0) result.pieces[slot] = {
			armor: "none",
			pattern: "none",
			ore: "gold",
			dye: DEFAULT_LEATHER_DYE
		};
		else if (Array.isArray(entry)) {
			const armor = resolveFromTable(TRIM_ARMORS, entry[0], "none");
			const untrimmable = NON_TRIMMABLE_WEARABLES.has(armor);
			result.pieces[slot] = {
				armor,
				pattern: !untrimmable && entry.length >= 2 ? resolveFromTable(TRIM_PATTERNS, entry[1], "none") : "none",
				ore: entry.length >= 3 ? resolveFromTable(TRIM_ORES, entry[2], "gold") : "gold",
				dye: normalizeDyeHex(entry[3])
			};
		}
	});
	else {
		const piecesObj = asRecord(obj?.pieces);
		if (piecesObj) for (const slot of TRIM_SLOTS) {
			const pc = asRecord(piecesObj[slot]);
			if (pc) {
				const armor = resolveFromTable(TRIM_ARMORS, pc.armor, "none");
				const untrimmable = NON_TRIMMABLE_WEARABLES.has(armor);
				result.pieces[slot] = {
					armor,
					pattern: untrimmable ? "none" : resolveFromTable(TRIM_PATTERNS, pc.pattern, "none"),
					ore: resolveFromTable(TRIM_ORES, pc.ore, "gold"),
					dye: normalizeDyeHex(pc.dye)
				};
			}
		}
	}
	return result;
}
export { BANNER_COLORS, BANNER_COLOR_HEX, BANNER_PATTERNS, BANNER_SHORT_CODES, DEFAULT_LEATHER_DYE, NON_TRIMMABLE_WEARABLES, TRIM_ARMORS, TRIM_OFFHANDS, TRIM_ORES, TRIM_PATTERNS, TRIM_POSES, TRIM_SLOTS, buildBannerPayload, buildTrimsPayload, decodeBanner, decodeBase64Url, decodeTrims, encodeBanner, encodeBase64Url, encodeTrims, resolveBannerColor, resolveBannerPattern };
