/*
 * components/inventory.js — 自 packages/ui/index.js 拆分而来，保持原有行为与导出不变。
 */
import { config } from "../lib/config.js";
import { classifyCreativeCategory } from "../lib/creative.js";
import { bindPixelScrollbar } from "../lib/dom.js";
import { escapeHtml } from "../lib/format.js";
import { resolveItemIconUrl, resolveUiAssetUrl } from "../lib/icons.js";
import { hydrateInteractiveContainer } from "../lib/inventory-engine.js";
import { McBaseElement } from "../lib/runtime.js";
import { SAMPLE_HOTBAR, SAMPLE_INV } from "../lib/samples.js";
import { beginSlotCapture, buildGridHtml, buildSlotHtml, endSlotCapture } from "../lib/slot.js";

const DEFAULT_CREATIVE_TABS = [
    { id: "construction", title: "建筑", icon: "tab_construction", grouped: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 13, 14, 19, 21], items: ["oak_planks", "cobblestone_wall", "oak_fence", "fence_gate", "stone_stairs", "wooden_door", "trapdoor", "iron_bars", "glass", "glass_pane", "ladder", "scaffolding", "brick_block", "smooth_stone_slab", "stone_bricks", "cobblestone", "mossy_cobblestone", "deepslate", "sandstone", "obsidian", "dried_kelp_block", "copper_block", "iron_block", "gold_block", "emerald_block", "diamond_block", "lapis_block", "raw_copper_block", "raw_iron_block", "glowstone", "quartz_block", "chiseled_quartz_block", "quartz_pillar", "smooth_quartz", "white_concrete", "prismarine", "prismarine_bricks", "dark_prismarine", "slime", "honey_block", "honeycomb_block", "magma", "hay_block", "bone_block", "red_sandstone", "chiseled_red_sandstone", "nether_brick", "red_nether_brick", "chiseled_nether_bricks"] },
    { id: "equipment", title: "装备", icon: "tab_equipment", grouped: [0, 1, 2, 3, 4, 5, 14, 15, 16, 17], items: ["netherite_helmet", "netherite_chestplate", "netherite_leggings", "netherite_boots", "netherite_sword", "netherite_pickaxe", "netherite_axe", "netherite_shovel", "netherite_hoe", "netherite_spear", "mace", "trident", "bow", "crossbow", "shield", "elytra", "turtle_helmet", "diamond_sword", "diamond_pickaxe", "diamond_axe", "diamond_shovel", "diamond_hoe", "diamond_spear", "copper_sword", "copper_pickaxe", "copper_spear", "iron_sword", "iron_pickaxe", "flint_and_steel", "shears", "fishing_rod", "brush", "spyglass", "wolf_armor", "saddle", "totem_of_undying", "arrow", "firework_rocket", "golden_apple", "enchanted_golden_apple", "potion_healing", "splash_potion_healing", "lingering_potion_healing", "experience_bottle", "lead", "name_tag", "compass", "clock", "recovery_compass"] },
    { id: "items", title: "物品", icon: "tab_items", grouped: [0, 1, 2, 3, 7, 8, 9, 10], items: ["red_bed", "water_bucket", "lava_bucket", "milk_bucket", "crafting_table", "furnace", "blast_furnace", "smoker", "anvil", "enchanting_table", "brewing_stand", "smithing_table", "loom", "cartography_table", "grindstone", "stonecutter", "chest", "ender_chest", "undyed_shulker_box", "barrel", "hopper", "dispenser", "dropper", "observer", "piston", "sticky_piston", "beacon", "conduit", "jukebox", "bell", "torch", "lantern", "soul_lantern", "campfire", "bookshelf", "tnt", "coal", "iron_ingot", "copper_ingot", "gold_ingot", "diamond", "emerald", "netherite_ingot", "lapis_lazuli", "redstone", "amethyst_shard", "ender_pearl", "ender_eye", "nether_star"] },
    { id: "nature", title: "自然", icon: "tab_nature", grouped: [0, 1, 2, 3, 7, 8, 9, 14, 15], items: ["grass_block", "dirt", "podzol", "mycelium", "sand", "red_sand", "gravel", "oak_log", "spruce_log", "birch_log", "cherry_log", "oak_leaves", "cherry_leaves", "oak_sapling", "cherry_sapling", "poppy", "dandelion", "blue_orchid", "sunflower", "wheat", "carrot", "potato", "beetroot", "pumpkin", "carved_pumpkin", "melon_block", "cactus", "sugar_cane", "bamboo", "kelp", "moss_block", "sculk", "amethyst_cluster", "ice", "packed_ice", "blue_ice", "snow", "clay", "bee_nest", "brown_mushroom", "red_mushroom", "crimson_fungus", "warped_fungus", "vine", "lily_pad", "sweet_berries", "glow_berries", "apple", "golden_carrot"] },
    { id: "search", title: "所有物品", icon: "tab_search", grouped: [], items: ["beacon", "conduit", "dragon_egg", "dragon_head", "elytra", "netherite_sword", "mace", "trident", "enchanting_table", "anvil", "brewing_stand", "smithing_table", "crafting_table", "furnace", "blast_furnace", "smoker", "chest", "ender_chest", "undyed_shulker_box", "barrel", "hopper", "dispenser", "dropper", "observer", "piston", "sticky_piston", "redstone_lamp", "daylight_detector", "jukebox", "bell", "lodestone", "respawn_anchor", "decorated_pot", "trial_spawner", "vault", "crafter", "heavy_core", "breeze_rod", "wind_charge", "ominous_trial_key", "music_disc_pigstep", "goat_horn", "silence_armor_trim_smithing_template", "creeper_head", "piglin_head", "skeleton_skull", "wither_skeleton_skull", "zombie_head", "carved_pumpkin"] },
];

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
