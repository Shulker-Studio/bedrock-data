/*
 * lib/inventory-engine.js — 自 packages/ui/index.js 拆分而来，保持原有行为与导出不变。
 */
import { calcDurability } from "../../resolver/durability.ts";
import { escapeHtml } from "./format.js";
import { getBundleUsedWeight, getMaxStackSize, isBundleId } from "./icons.js";
import { buildSlotInnerHtml, cloneSpec, getDisplayItemName, isSameStackable } from "./slot.js";

export const invEngine = {
    cursor: null, // { item: SlotSpec, sourceHost, sourceKey }
    cursorEl: null,
    tipEl: null,
    hoverHost: null,
    hoverKey: null,
    lastPointer: { x: 0, y: 0 },
    drag: null, // { button: 0|2, host, startKey, startX, startY, active: boolean, origCursor, origSlots: Map<key, item>, targets: number[] }
    longPressTimer: null,
    longPressEl: null,
    longPressFired: false,
    lastClick: { host: null, key: -1, time: 0, itemId: "" },
    globalBound: false,
};

export function ensureCursorEl() {
    if (invEngine.cursorEl && invEngine.cursorEl.isConnected) return invEngine.cursorEl;
    const el = document.createElement("div");
    el.className = "mc-cursor-item";
    el.hidden = true;
    document.body.appendChild(el);
    invEngine.cursorEl = el;
    return el;
}

export function ensureHoverTipEl() {
    if (invEngine.tipEl && invEngine.tipEl.isConnected) return invEngine.tipEl;
    const el = document.createElement("mc-tooltip");
    el.setAttribute("floating", "");
    el.hidden = true;
    document.body.appendChild(el);
    invEngine.tipEl = el;
    return el;
}

export function renderCursorItem() {
    const el = ensureCursorEl();
    if (!invEngine.cursor || !invEngine.cursor.item) {
        el.hidden = true;
        el.innerHTML = "";
        return;
    }
    el.innerHTML = buildSlotInnerHtml(invEngine.cursor.item);
    const icon = el.querySelector(".mc-icon");
    if (icon) icon.style.setProperty("--mc-size", "32px");
    el.style.left = `${invEngine.lastPointer.x}px`;
    el.style.top = `${invEngine.lastPointer.y}px`;
    el.hidden = false;
}

export function renderSlotElement(host, key) {
    const store = host._mcSlots;
    if (!store) return;
    const entry = store[key];
    if (!entry) return;
    const slotEl = host.querySelector(`.mc-slot[data-mc-slot-key="${key}"]`);
    if (!slotEl) return;

    for (const cls of [...slotEl.classList]) {
        if (cls.startsWith("empty-")) slotEl.classList.remove(cls);
    }
    if (entry.item) {
        slotEl.innerHTML = buildSlotInnerHtml(entry.item);
    } else {
        slotEl.innerHTML = "";
        if (entry.emptyClass) slotEl.classList.add(entry.emptyClass);
    }
}

export function emitInventoryChange(host) {
    host.dispatchEvent(new CustomEvent("mc-inventory-change", {
        bubbles: true,
        composed: true,
        detail: {
            slots: (host._mcSlots || []).map((s) => ({ key: s.key, zone: s.zone, item: cloneSpec(s.item) })),
            cursor: cloneSpec(invEngine.cursor?.item || null),
        },
    }));
}

export function packIntoBundle(bundleSpec, incomingSpec, maxCount = Infinity) {
    if (!bundleSpec || !incomingSpec) return 0;
    const bId = bundleSpec.id || bundleSpec.item || "";
    const inId = incomingSpec.id || incomingSpec.item || "";
    if (!isBundleId(bId) || !inId || inId === bId && isBundleId(inId) && getBundleUsedWeight(incomingSpec) >= 60) return 0;

    if (!Array.isArray(bundleSpec.bundleItems)) bundleSpec.bundleItems = [];
    const used = getBundleUsedWeight(bundleSpec);
    const avail = 64 - used;
    if (avail <= 0) return 0;

    const unitWeight = isBundleId(inId)
        ? 4 + getBundleUsedWeight(incomingSpec)
        : Math.max(1, Math.floor(64 / getMaxStackSize(inId)));
    const inCount = Math.max(1, Number(incomingSpec.count) || 1);
    const canFit = Math.min(inCount, maxCount, Math.floor(avail / unitWeight));
    if (canFit <= 0) return 0;

    // Try merging with an existing stack inside the bundle (front-most matching stack)
    const existing = bundleSpec.bundleItems.find((s) => isSameStackable(s, incomingSpec));
    if (existing) {
        existing.count = (Number(existing.count) || 1) + canFit;
    } else {
        const added = cloneSpec(incomingSpec);
        added.count = canFit;
        bundleSpec.bundleItems.unshift(added);
        bundleSpec.bundleSelectedIdx = 0;
    }
    return canFit;
}

export function popFromBundle(bundleSpec) {
    if (!bundleSpec || !Array.isArray(bundleSpec.bundleItems) || bundleSpec.bundleItems.length === 0) return null;
    const idx = Math.max(0, Math.min(bundleSpec.bundleItems.length - 1, Number(bundleSpec.bundleSelectedIdx) || 0));
    const [popped] = bundleSpec.bundleItems.splice(idx, 1);
    bundleSpec.bundleSelectedIdx = Math.max(0, Math.min(bundleSpec.bundleItems.length - 1, idx));
    return popped || null;
}

export function buildItemTooltipHtml(spec) {
    if (!spec) return "";
    const id = String(spec.id || spec.item || "").replace(/^minecraft:/, "");
    const title = getDisplayItemName(spec);
    const rarityCls = spec.enchanted ? " mc-tooltip-rare" : "";

    if (isBundleId(id)) {
        const items = Array.isArray(spec.bundleItems) ? spec.bundleItems : [];
        const used = getBundleUsedWeight(spec);
        const pct = Math.min(100, Math.round((used / 64) * 100));
        const isFull = used >= 64;
        const selIdx = items.length > 0 ? Math.max(0, Math.min(items.length - 1, Number(spec.bundleSelectedIdx) || 0)) : -1;
        const selItem = selIdx >= 0 ? items[selIdx] : null;

        let gridHtml = "";
        if (items.length > 0) {
            const visible = items.length > 12 ? items.slice(0, 11) : items;
            const cells = visible.map((sub, i) => `
                <span class="mc-bundle-cell${i === selIdx ? " selected" : ""}">
                    ${buildSlotInnerHtml(sub)}
                </span>
            `).join("");
            const extraCell = items.length > 12 ? `<span class="mc-bundle-cell"><span class="mc-bundle-cell-more">+${items.length - 11}</span></span>` : "";
            gridHtml = `<div class="mc-bundle-grid">${cells}${extraCell}</div>`;
        }

        const selNameHtml = selItem
            ? `<div class="mc-bundle-sel-name">选中：${escapeHtml(getDisplayItemName(selItem))}${Number(selItem.count) > 1 ? ` ×${selItem.count}` : ""}</div>`
            : `<div class="mc-tooltip-muted" style="margin-bottom:5px;">空的收纳袋（拖入或点击物品装入）</div>`;

        const capHtml = `<div class="mc-bundle-cap-wrap">
            <div class="mc-bundle-cap-fill${isFull ? " full" : ""}" style="width:${pct}%;"></div>
            <span class="mc-bundle-cap-text">${isFull ? "已满 (64 / 64)" : `${used} / 64`}</span>
        </div>`;

        const hint = items.length > 0
            ? `<div class="mc-tooltip-muted" style="margin-top:5px;">右键取出选中物品 · 滚轮切换 · 左/右键装入</div>`
            : `<div class="mc-tooltip-muted" style="margin-top:5px;">拿取物品左/右键点击装入（容量 64）</div>`;

        return `<div class="mc-tooltip-title${rarityCls}">${escapeHtml(title)}</div><div class="mc-bundle-preview">${selNameHtml}${gridHtml}${capHtml}${hint}</div>`;
    }

    const lines = [];
    if (spec.enchanted) lines.push(`<div class="mc-tooltip-uncommon">已附魔</div>`);
    if (spec.trim) lines.push(`<div style="color:#AAAAAA;">盔甲纹饰：${escapeHtml(spec.trim)}</div>`);
    if (spec.damage && Number(spec.damage) > 0 && id) {
        const dur = calcDurability(id, Number(spec.damage), { mode: "damage", unbreaking: Number(spec.unbreaking) || 0 });
        if (dur) lines.push(`<div class="mc-tooltip-muted">耐久: ${dur.remaining} / ${dur.max}</div>`);
    }
    const cnt = Number(spec.count);
    if (Number.isFinite(cnt) && cnt > 1) {
        lines.push(`<div class="mc-tooltip-muted">堆叠数量: ${cnt} / ${getMaxStackSize(id)}</div>`);
    }
    lines.push(`<div class="mc-tooltip-muted">minecraft:${escapeHtml(id)}</div>`);
    return `<div class="mc-tooltip-title${rarityCls}">${escapeHtml(title)}</div>${lines.join("")}`;
}

export function refreshHoverTooltip() {
    const tip = ensureHoverTipEl();
    if (!invEngine.hoverHost || invEngine.hoverKey === null || invEngine.drag?.active) {
        tip.hide();
        return;
    }
    const entry = invEngine.hoverHost._mcSlots?.[invEngine.hoverKey];
    if (!entry) {
        tip.hide();
        return;
    }
    const item = entry.item;
    // Show Bundle preview even while holding an item on cursor so you can see remaining capacity!
    if (item && (!invEngine.cursor || isBundleId(item.id || item.item))) {
        tip.show(buildItemTooltipHtml(item), invEngine.lastPointer.x, invEngine.lastPointer.y);
    } else if (!item && !invEngine.cursor && entry.emptyTitle) {
        tip.show({ title: entry.emptyTitle, muted: "空槽位" }, invEngine.lastPointer.x, invEngine.lastPointer.y);
    } else {
        tip.hide();
    }
}

export function clearLongPress() {
    if (invEngine.longPressTimer) {
        clearTimeout(invEngine.longPressTimer);
        invEngine.longPressTimer = null;
    }
    if (invEngine.longPressEl) {
        invEngine.longPressEl.classList.remove("mc-longpress-active");
        invEngine.longPressEl = null;
    }
}

export function clearDragHighlight(host) {
    if (!host) return;
    host.querySelectorAll(".mc-slot.mc-drag-target").forEach((el) => el.classList.remove("mc-drag-target"));
}

export function applyDragDistribution(drag) {
    const { host, button, origCursor, origSlots, targets } = drag;
    const store = host._mcSlots;
    if (!store || !origCursor || targets.length === 0) return;

    // Restore snapshot before recomputing live distribution
    for (const [k, snapItem] of origSlots.entries()) {
        store[k].item = cloneSpec(snapItem);
    }

    const totalAvail = Math.max(1, Number(origCursor.count) || 1);
    const maxStack = getMaxStackSize(origCursor);
    let remaining = totalAvail;

    if (button === 0) {
        // Left-drag: evenly distribute floor(totalAvail / targets.length) per slot
        const perSlot = Math.floor(totalAvail / targets.length);
        if (perSlot >= 1) {
            for (const k of targets) {
                const entry = store[k];
                if (!entry || entry.infinite) continue;
                if (!entry.item) {
                    const placed = cloneSpec(origCursor);
                    placed.count = Math.min(maxStack, perSlot);
                    entry.item = placed;
                    remaining -= placed.count;
                } else if (isSameStackable(entry.item, origCursor)) {
                    const curCnt = Number(entry.item.count) || 1;
                    const add = Math.min(maxStack - curCnt, perSlot);
                    if (add > 0) {
                        entry.item.count = curCnt + add;
                        remaining -= add;
                    }
                }
            }
        }
    } else if (button === 2) {
        // Right-drag: place 1 item per swept slot
        for (const k of targets) {
            if (remaining <= 0) break;
            const entry = store[k];
            if (!entry || entry.infinite) continue;
            if (!entry.item) {
                const placed = cloneSpec(origCursor);
                placed.count = 1;
                entry.item = placed;
                remaining -= 1;
            } else if (isSameStackable(entry.item, origCursor)) {
                const curCnt = Number(entry.item.count) || 1;
                if (curCnt < maxStack) {
                    entry.item.count = curCnt + 1;
                    remaining -= 1;
                }
            }
        }
    }

    if (remaining > 0) {
        const nextCur = cloneSpec(origCursor);
        nextCur.count = remaining;
        invEngine.cursor = { ...invEngine.cursor, item: nextCur };
    } else {
        invEngine.cursor = null;
    }

    clearDragHighlight(host);
    for (const k of origSlots.keys()) {
        renderSlotElement(host, k);
    }
    for (const k of targets) {
        const el = host.querySelector(`.mc-slot[data-mc-slot-key="${k}"]`);
        if (el) el.classList.add("mc-drag-target");
    }
    renderCursorItem();
}

export function handleShiftTransfer(host, fromKey) {
    const store = host._mcSlots;
    const from = store?.[fromKey];
    if (!from || !from.item) return;

    // Creative catalog Shift+Click: place a full stack into hotbar/inv
    if (from.infinite) {
        const spawn = cloneSpec(from.item);
        spawn.count = getMaxStackSize(spawn);
        const destZones = ["hotbar", "inv", "container"];
        for (const z of destZones) {
            const target = store.find((s) => !s.infinite && s.zone === z && !s.item);
            if (target) {
                target.item = spawn;
                renderSlotElement(host, target.key);
                emitInventoryChange(host);
                return;
            }
        }
        return;
    }

    // Determine target zone priority: container <-> inv/hotbar, inv <-> hotbar
    let targetZones;
    if (from.zone === "hotbar") targetZones = ["inv", "container"];
    else if (from.zone === "inv") targetZones = ["container", "hotbar"];
    else targetZones = ["inv", "hotbar"];

    const candidates = [];
    for (const z of targetZones) {
        for (const s of store) {
            if (!s.infinite && s.key !== fromKey && s.zone === z) candidates.push(s);
        }
    }
    if (candidates.length === 0) return;

    let moving = cloneSpec(from.item);
    let count = Math.max(1, Number(moving.count) || 1);
    const maxStack = getMaxStackSize(moving);

    // Pass 1: merge into existing matching stacks
    if (maxStack > 1) {
        for (const dest of candidates) {
            if (count <= 0) break;
            if (dest.item && isSameStackable(dest.item, moving)) {
                const cur = Number(dest.item.count) || 1;
                const add = Math.min(maxStack - cur, count);
                if (add > 0) {
                    dest.item.count = cur + add;
                    count -= add;
                    renderSlotElement(host, dest.key);
                }
            }
        }
    }

    // Pass 2: fill first empty slot
    if (count > 0) {
        for (const dest of candidates) {
            if (!dest.item) {
                const placed = cloneSpec(moving);
                placed.count = count;
                dest.item = placed;
                count = 0;
                renderSlotElement(host, dest.key);
                break;
            }
        }
    }

    if (count <= 0) {
        from.item = null;
    } else {
        from.item.count = count;
    }
    renderSlotElement(host, fromKey);
    emitInventoryChange(host);
    refreshHoverTooltip();
}

export function handleDoubleClickGather(host, key) {
    const store = host._mcSlots;
    if (!store) return;

    // If cursor is empty, pick up the clicked slot first
    if (!invEngine.cursor?.item) {
        const entry = store[key];
        if (!entry || entry.infinite || !entry.item) return;
        invEngine.cursor = { item: cloneSpec(entry.item), sourceHost: host, sourceKey: key };
        entry.item = null;
        renderSlotElement(host, key);
    }

    const cur = invEngine.cursor.item;
    const maxStack = getMaxStackSize(cur);
    if (maxStack <= 1) return;

    let count = Math.max(1, Number(cur.count) || 1);
    if (count >= maxStack) return;

    // Pass 1: gather partial stacks first (authentic Minecraft order), then full stacks
    const passes = [
        (s) => (Number(s.item.count) || 1) < maxStack,
        () => true,
    ];
    for (const pred of passes) {
        for (const s of store) {
            if (count >= maxStack) break;
            if (s.infinite || !s.item) continue;
            if (!isSameStackable(s.item, cur) || !pred(s)) continue;
            const sCnt = Math.max(1, Number(s.item.count) || 1);
            const take = Math.min(maxStack - count, sCnt);
            count += take;
            if (sCnt - take <= 0) s.item = null;
            else s.item.count = sCnt - take;
            renderSlotElement(host, s.key);
        }
    }

    cur.count = count;
    renderCursorItem();
    emitInventoryChange(host);
}

export function handleSingleSlotAction(host, key, button, shiftKey) {
    const store = host._mcSlots;
    const entry = store?.[key];
    if (!entry) return;

    if (button === 0 && shiftKey) {
        handleShiftTransfer(host, key);
        return;
    }

    const cur = invEngine.cursor?.item || null;
    const slotItem = entry.item;

    // Creative infinite catalog slot
    if (entry.infinite) {
        if (!cur && slotItem) {
            const spawned = cloneSpec(slotItem);
            spawned.count = button === 2 ? getMaxStackSize(spawned) : 1;
            invEngine.cursor = { item: spawned, sourceHost: host, sourceKey: key };
        } else if (cur && slotItem && isSameStackable(cur, slotItem)) {
            const maxStack = getMaxStackSize(cur);
            cur.count = Math.min(maxStack, (Number(cur.count) || 1) + (button === 2 ? maxStack : 1));
        } else if (cur) {
            // Clicking catalog with another item clears cursor (like Minecraft creative trash)
            invEngine.cursor = null;
        }
        renderCursorItem();
        refreshHoverTooltip();
        return;
    }

    if (button === 0) {
        // LEFT CLICK
        if (!cur) {
            if (!slotItem) return;
            invEngine.cursor = { item: cloneSpec(slotItem), sourceHost: host, sourceKey: key };
            entry.item = null;
        } else if (!slotItem) {
            entry.item = cloneSpec(cur);
            invEngine.cursor = null;
        } else if (isBundleId(slotItem.id || slotItem.item) && !isBundleId(cur.id || cur.item)) {
            // Pack cursor item into bundle in slot
            const packed = packIntoBundle(slotItem, cur);
            if (packed > 0) {
                const left = (Number(cur.count) || 1) - packed;
                if (left <= 0) invEngine.cursor = null;
                else cur.count = left;
            }
        } else if (isBundleId(cur.id || cur.item) && !isBundleId(slotItem.id || slotItem.item)) {
            // Pack slot item into bundle on cursor
            const packed = packIntoBundle(cur, slotItem);
            if (packed > 0) {
                const left = (Number(slotItem.count) || 1) - packed;
                if (left <= 0) entry.item = null;
                else slotItem.count = left;
            }
        } else if (isSameStackable(cur, slotItem)) {
            const maxStack = getMaxStackSize(slotItem);
            const curCnt = Math.max(1, Number(cur.count) || 1);
            const slotCnt = Math.max(1, Number(slotItem.count) || 1);
            const add = Math.min(maxStack - slotCnt, curCnt);
            slotItem.count = slotCnt + add;
            if (curCnt - add <= 0) invEngine.cursor = null;
            else cur.count = curCnt - add;
        } else {
            // Swap
            const tmp = cloneSpec(slotItem);
            entry.item = cloneSpec(cur);
            invEngine.cursor = { item: tmp, sourceHost: host, sourceKey: key };
        }
    } else if (button === 2) {
        // RIGHT CLICK
        if (!cur) {
            if (!slotItem) return;
            if (isBundleId(slotItem.id || slotItem.item) && Array.isArray(slotItem.bundleItems) && slotItem.bundleItems.length > 0) {
                // Pop selected item out of bundle onto cursor!
                const popped = popFromBundle(slotItem);
                if (popped) invEngine.cursor = { item: popped, sourceHost: host, sourceKey: key };
            } else {
                // Split stack in half (ceil to cursor, floor stays in slot)
                const total = Math.max(1, Number(slotItem.count) || 1);
                const take = Math.ceil(total / 2);
                const keep = total - take;
                const picked = cloneSpec(slotItem);
                picked.count = take;
                invEngine.cursor = { item: picked, sourceHost: host, sourceKey: key };
                if (keep <= 0) entry.item = null;
                else slotItem.count = keep;
            }
        } else if (isBundleId(slotItem?.id || slotItem?.item) && !isBundleId(cur.id || cur.item)) {
            // Pack 1 item into bundle in slot
            const packed = packIntoBundle(slotItem, cur, 1);
            if (packed > 0) {
                const left = (Number(cur.count) || 1) - packed;
                if (left <= 0) invEngine.cursor = null;
                else cur.count = left;
            }
        } else if (isBundleId(cur.id || cur.item) && !slotItem) {
            // Pop top/selected item from held bundle into empty slot
            const popped = popFromBundle(cur);
            if (popped) entry.item = popped;
        } else if (!slotItem) {
            // Place 1 item into empty slot
            const placed = cloneSpec(cur);
            placed.count = 1;
            entry.item = placed;
            const left = (Number(cur.count) || 1) - 1;
            if (left <= 0) invEngine.cursor = null;
            else cur.count = left;
        } else if (isSameStackable(cur, slotItem)) {
            const maxStack = getMaxStackSize(slotItem);
            const slotCnt = Math.max(1, Number(slotItem.count) || 1);
            if (slotCnt < maxStack) {
                slotItem.count = slotCnt + 1;
                const left = (Number(cur.count) || 1) - 1;
                if (left <= 0) invEngine.cursor = null;
                else cur.count = left;
            }
        } else {
            // Swap
            const tmp = cloneSpec(slotItem);
            entry.item = cloneSpec(cur);
            invEngine.cursor = { item: tmp, sourceHost: host, sourceKey: key };
        }
    }

    renderSlotElement(host, key);
    renderCursorItem();
    emitInventoryChange(host);
    refreshHoverTooltip();
}

export function bindGlobalInvEngine() {
    if (invEngine.globalBound || typeof window === "undefined") return;
    invEngine.globalBound = true;

    window.addEventListener("pointermove", (e) => {
        invEngine.lastPointer.x = e.clientX;
        invEngine.lastPointer.y = e.clientY;
        if (invEngine.cursorEl && !invEngine.cursorEl.hidden) {
            invEngine.cursorEl.style.left = `${e.clientX}px`;
            invEngine.cursorEl.style.top = `${e.clientY}px`;
        }
        if (invEngine.tipEl && !invEngine.tipEl.hidden) {
            invEngine.tipEl.move(e.clientX, e.clientY);
        }

        // Cancel long-press if pointer moved noticeably
        if (invEngine.drag) {
            const dist = Math.hypot(e.clientX - invEngine.drag.startX, e.clientY - invEngine.drag.startY);
            if (dist > 6) clearLongPress();

            // Check drag-distribution across slots when holding a stackable item
            if (invEngine.drag.origCursor && (Number(invEngine.drag.origCursor.count) || 1) > 1) {
                const el = document.elementFromPoint(e.clientX, e.clientY);
                const slotEl = el?.closest?.(".mc-slot[data-mc-slot-key]");
                if (slotEl && invEngine.drag.host.contains(slotEl)) {
                    const k = Number(slotEl.dataset.mcSlotKey);
                    const entry = invEngine.drag.host._mcSlots?.[k];
                    const canTarget =
                        entry &&
                        !entry.infinite &&
                        (!entry.item || isSameStackable(entry.item, invEngine.drag.origCursor));
                    if (canTarget && !invEngine.drag.targets.includes(k)) {
                        if (!invEngine.drag.origSlots.has(k)) {
                            invEngine.drag.origSlots.set(k, cloneSpec(entry.item));
                        }
                        invEngine.drag.targets.push(k);
                        if (invEngine.drag.targets.length >= 2 || dist > 10) {
                            invEngine.drag.active = true;
                            if (invEngine.tipEl) invEngine.tipEl.hide();
                            applyDragDistribution(invEngine.drag);
                        }
                    }
                }
            }
        }
    });

    window.addEventListener("pointerup", (e) => {
        clearLongPress();
        const drag = invEngine.drag;
        invEngine.drag = null;

        if (invEngine.longPressFired) {
            invEngine.longPressFired = false;
            return;
        }
        if (!drag) return;

        if (drag.active) {
            clearDragHighlight(drag.host);
            emitInventoryChange(drag.host);
            refreshHoverTooltip();
            return;
        }

        // Not a drag -> execute normal click / double-click
        const now = Date.now();
        const isDbl =
            drag.button === 0 &&
            !e.shiftKey &&
            invEngine.lastClick.host === drag.host &&
            invEngine.lastClick.key === drag.startKey &&
            now - invEngine.lastClick.time < 340;

        if (isDbl && invEngine.cursor?.item) {
            handleDoubleClickGather(drag.host, drag.startKey);
            invEngine.lastClick = { host: null, key: -1, time: 0, itemId: "" };
        } else {
            handleSingleSlotAction(drag.host, drag.startKey, drag.button, e.shiftKey);
            invEngine.lastClick = {
                host: drag.host,
                key: drag.startKey,
                time: now,
                itemId: invEngine.cursor?.item?.id || "",
            };
        }
    });

    window.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && invEngine.cursor?.item) {
            // Return cursor item cleanly back to source slot or first empty slot
            const { item, sourceHost, sourceKey } = invEngine.cursor;
            const store = sourceHost?._mcSlots;
            if (store) {
                const src = store[sourceKey];
                if (src && !src.infinite && !src.item) {
                    src.item = item;
                    renderSlotElement(sourceHost, sourceKey);
                } else {
                    const empty = store.find((s) => !s.infinite && !s.item);
                    if (empty) {
                        empty.item = item;
                        renderSlotElement(sourceHost, empty.key);
                    }
                }
                emitInventoryChange(sourceHost);
            }
            invEngine.cursor = null;
            renderCursorItem();
        }
    });
}

export function hydrateInteractiveContainer(host, capturedSpecs) {
    if (host.getAttribute("interactive") === "false") return;
    host._mcSlots = capturedSpecs;
    bindGlobalInvEngine();

    if (host._mcInvBound) return;
    host._mcInvBound = true;

    host.addEventListener("contextmenu", (e) => {
        if (e.target.closest(".mc-slot[data-mc-slot-key]")) {
            e.preventDefault();
        }
    });

    host.addEventListener("pointerdown", (e) => {
        const slotEl = e.target.closest(".mc-slot[data-mc-slot-key]");
        if (!slotEl || !host.contains(slotEl)) return;
        if (e.button !== 0 && e.button !== 2) return;
        e.preventDefault();

        const key = Number(slotEl.dataset.mcSlotKey);
        const entry = host._mcSlots?.[key];
        if (!entry) return;

        invEngine.lastPointer.x = e.clientX;
        invEngine.lastPointer.y = e.clientY;
        invEngine.longPressFired = false;

        const origCursor = cloneSpec(invEngine.cursor?.item || null);
        const origSlots = new Map();
        origSlots.set(key, cloneSpec(entry.item));

        const canStartDragTarget =
            origCursor &&
            !entry.infinite &&
            (!entry.item || isSameStackable(entry.item, origCursor));

        invEngine.drag = {
            button: e.button,
            host,
            startKey: key,
            startX: e.clientX,
            startY: e.clientY,
            active: false,
            origCursor,
            origSlots,
            targets: canStartDragTarget ? [key] : [],
        };

        // Long-press (420ms stationary press on stack > 1 with empty cursor) splits half onto cursor (Bedrock touch/trackpad UX)
        if (e.button === 0 && !origCursor && !entry.infinite && entry.item && (Number(entry.item.count) || 1) > 1) {
            clearLongPress();
            slotEl.classList.add("mc-longpress-active");
            invEngine.longPressEl = slotEl;
            invEngine.longPressTimer = setTimeout(() => {
                clearLongPress();
                if (!invEngine.drag || invEngine.drag.active) return;
                invEngine.longPressFired = true;
                invEngine.drag = null;
                handleSingleSlotAction(host, key, 2, false); // Half-split onto cursor!
            }, 420);
        }
    });

    host.addEventListener("pointermove", (e) => {
        const slotEl = e.target.closest(".mc-slot[data-mc-slot-key]");
        if (!slotEl || !host.contains(slotEl)) {
            if (invEngine.hoverHost === host) {
                invEngine.hoverHost = null;
                invEngine.hoverKey = null;
                refreshHoverTooltip();
            }
            return;
        }
        const key = Number(slotEl.dataset.mcSlotKey);
        invEngine.lastPointer.x = e.clientX;
        invEngine.lastPointer.y = e.clientY;
        if (invEngine.hoverHost !== host || invEngine.hoverKey !== key) {
            invEngine.hoverHost = host;
            invEngine.hoverKey = key;
            refreshHoverTooltip();
        }
    });

    host.addEventListener("pointerleave", () => {
        if (invEngine.hoverHost === host) {
            invEngine.hoverHost = null;
            invEngine.hoverKey = null;
            refreshHoverTooltip();
        }
    });

    host.addEventListener("wheel", (e) => {
        const slotEl = e.target.closest(".mc-slot[data-mc-slot-key]");
        if (!slotEl || !host.contains(slotEl)) return;
        const key = Number(slotEl.dataset.mcSlotKey);
        const entry = host._mcSlots?.[key];
        const item = entry?.item;
        if (!item || !isBundleId(item.id || item.item) || !Array.isArray(item.bundleItems) || item.bundleItems.length <= 1) return;
        e.preventDefault();
        const dir = e.deltaY > 0 ? 1 : -1;
        const curIdx = Number(item.bundleSelectedIdx) || 0;
        item.bundleSelectedIdx = (curIdx + dir + item.bundleItems.length) % item.bundleItems.length;
        refreshHoverTooltip();
    }, { passive: false });
}
