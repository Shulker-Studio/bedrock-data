/**
 * Zero-dependency, Light DOM native Web Components for Minecraft Bedrock Classic UI.
 * Published as `sdk/ui.js` alongside `sdk/overlays.css`, `sdk/ui-components.css`, `sdk/durability.js` and `overlays/ui/` on the `data` branch.
 *
 * 目录结构：components/（10 个组件）、lib/（配置/格式化/图标/槽位/背包引擎等共享模块），本文件是唯一公开入口。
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

import { calcDurability, getMaxDurability } from "../resolver/durability.ts";

import { getMcUiConfig, syncUiCssVars } from "./lib/config.js";
import { configureMcUi } from "./lib/runtime.js";
import { escapeHtml, MC_FORMAT_COLORS, MC_FORMAT_STYLES, mcShadowColor, stripMcFormat, parseMcFormat, formatMcText, startMcObfuscation } from "./lib/format.js";
import { resolveItemIconUrl, resolveUiAssetUrl, resolveGlintUrl, resolveTrimOverlayUrl, resolveBannerAssetUrl, resolveEffectIconUrl, isBundleId, getMaxStackSize, getItemBundleWeight, getBundleUsedWeight } from "./lib/icons.js";
import { bindPixelScrollbar } from "./lib/dom.js";
import { buildSlotInnerHtml, buildSlotHtml, buildGridHtml } from "./lib/slot.js";
import { CREATIVE_CATEGORIES, classifyCreativeCategory, groupCreativeItems } from "./lib/creative.js";
import { McSlotElement } from "./components/slot.js";
import { McGridElement } from "./components/grid.js";
import { McTooltipElement } from "./components/tooltip.js";
import { McTextElement } from "./components/text.js";
import { McInventoryElement } from "./components/inventory.js";
import { McChestElement } from "./components/chest.js";
import { McWorkstationElement } from "./components/workstation.js";
import { McBookElement } from "./components/book.js";
import { McHudElement } from "./components/hud.js";
import { McHotbarNavElement } from "./components/hotbar.js";

export { calcDurability, getMaxDurability } from "../resolver/durability.ts";

export { getMcUiConfig, syncUiCssVars } from "./lib/config.js";
export { configureMcUi } from "./lib/runtime.js";
export { escapeHtml, MC_FORMAT_COLORS, MC_FORMAT_STYLES, mcShadowColor, stripMcFormat, parseMcFormat, formatMcText, startMcObfuscation } from "./lib/format.js";
export { resolveItemIconUrl, resolveUiAssetUrl, resolveGlintUrl, resolveTrimOverlayUrl, resolveBannerAssetUrl, resolveEffectIconUrl, isBundleId, getMaxStackSize, getItemBundleWeight, getBundleUsedWeight } from "./lib/icons.js";
export { bindPixelScrollbar } from "./lib/dom.js";
export { buildSlotInnerHtml, buildSlotHtml, buildGridHtml } from "./lib/slot.js";
export { CREATIVE_CATEGORIES, classifyCreativeCategory, groupCreativeItems } from "./lib/creative.js";
export { McSlotElement } from "./components/slot.js";
export { McGridElement } from "./components/grid.js";
export { McTooltipElement } from "./components/tooltip.js";
export { McTextElement } from "./components/text.js";
export { McInventoryElement } from "./components/inventory.js";
export { McChestElement } from "./components/chest.js";
export { McWorkstationElement } from "./components/workstation.js";
export { McBookElement } from "./components/book.js";
export { McHudElement } from "./components/hud.js";
export { McHotbarNavElement } from "./components/hotbar.js";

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
