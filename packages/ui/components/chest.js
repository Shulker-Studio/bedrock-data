/*
 * components/chest.js — 自 packages/ui/index.js 拆分而来，保持原有行为与导出不变。
 */
import { parseJsonAttr } from "../lib/dom.js";
import { escapeHtml } from "../lib/format.js";
import { hydrateInteractiveContainer } from "../lib/inventory-engine.js";
import { McBaseElement } from "../lib/runtime.js";
import { SAMPLE_BUNDLE_FULL, SAMPLE_BUNDLE_PARTIAL, SAMPLE_HOTBAR, SAMPLE_INV } from "../lib/samples.js";
import { beginSlotCapture, buildGridHtml, cloneSpec, endSlotCapture } from "../lib/slot.js";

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
