/*
 * components/workstation.js — 自 packages/ui/index.js 拆分而来，保持原有行为与导出不变。
 */
import { config } from "../lib/config.js";
import { classifyCreativeCategory } from "../lib/creative.js";
import { bindPixelScrollbar } from "../lib/dom.js";
import { escapeHtml } from "../lib/format.js";
import { resolveBannerAssetUrl, resolveEffectIconUrl, resolveItemIconUrl, resolveUiAssetUrl } from "../lib/icons.js";
import { hydrateInteractiveContainer } from "../lib/inventory-engine.js";
import { recipeToCraftingGrid } from "../lib/recipes.js";
import { McBaseElement } from "../lib/runtime.js";
import { WS_HOTBAR_ITEMS, WS_INV_ITEMS } from "../lib/samples.js";
import { beginSlotCapture, buildGridHtml, buildSlotHtml, endSlotCapture } from "../lib/slot.js";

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
