/*
 * lib/slot.js — 自 packages/ui/index.js 拆分而来，保持原有行为与导出不变。
 */
import { calcDurability } from "../../resolver/durability.ts";
import { config } from "./config.js";
import { escapeHtml } from "./format.js";
import { getBundleUsedWeight, getMaxStackSize, isBundleId, resolveBannerAssetUrl, resolveGlintUrl, resolveItemIconUrl, resolveTrimOverlayUrl } from "./icons.js";

export function cloneSpec(spec) {
    if (!spec) return null;
    return {
        ...spec,
        customBar: spec.customBar ? { ...spec.customBar } : undefined,
        banner: spec.banner ? { ...spec.banner, layers: Array.isArray(spec.banner.layers) ? spec.banner.layers.map((l) => ({ ...l })) : [] } : undefined,
        bundleItems: Array.isArray(spec.bundleItems) ? spec.bundleItems.map((b) => cloneSpec(b)) : undefined,
    };
}

export function isSameStackable(a, b) {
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

export let _activeSlotCapture = null;

export function beginSlotCapture(zoneDefault = "container") {
    _activeSlotCapture = { specs: [], zoneDefault };
}

export function endSlotCapture() {
    const res = _activeSlotCapture ? _activeSlotCapture.specs : [];
    _activeSlotCapture = null;
    return res;
}

export const DEFAULT_ITEM_LABELS = {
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

export function getDisplayItemName(spec) {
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
