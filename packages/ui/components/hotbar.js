/*
 * components/hotbar.js — 自 packages/ui/index.js 拆分而来，保持原有行为与导出不变。
 */
import { parseJsonAttr } from "../lib/dom.js";
import { escapeHtml } from "../lib/format.js";
import { McBaseElement } from "../lib/runtime.js";
import { buildSlotHtml } from "../lib/slot.js";

export class McHotbarNavElement extends McBaseElement {
    static get observedAttributes() {
        return ["active", "items", "slot-size"];
    }

    constructor() {
        super();
        this._items = null;
        this._bound = false;
        this._tip = null;
    }

    get items() {
        return this._items || parseJsonAttr(this.getAttribute("items"), []);
    }

    set items(val) {
        this._items = Array.isArray(val) ? val : null;
        if (this.isConnected) this.render();
    }

    _ensureTooltip() {
        if (this._tip && this._tip.isConnected) return this._tip;
        const tip = document.createElement("mc-tooltip");
        tip.setAttribute("floating", "");
        tip.hidden = true;
        document.body.appendChild(tip);
        this._tip = tip;
        return tip;
    }

    _bindOnce() {
        if (this._bound) return;
        this._bound = true;
        this.addEventListener("click", (e) => {
            const slot = e.target.closest("[data-nav-key]");
            if (!slot) return;
            const key = slot.dataset.navKey;
            const navItem = this.items.find((x) => x.key === key);
            if (!navItem) return;
            const ev = new CustomEvent("mc-nav-select", {
                bubbles: true,
                composed: true,
                cancelable: true,
                detail: { key, item: navItem },
            });
            const allowed = this.dispatchEvent(ev);
            if (allowed && navItem.href && !slot.querySelector("a.mc-slot-link")) {
                location.href = navItem.href;
            }
        });
        this.addEventListener("pointermove", (e) => {
            const slot = e.target.closest("[data-nav-key]");
            if (!slot) {
                if (this._tip) this._tip.hide();
                return;
            }
            const navItem = this.items.find((x) => x.key === slot.dataset.navKey);
            if (!navItem) return;
            const tip = this._ensureTooltip();
            tip.show({
                title: navItem.label || navItem.key,
                rarity: navItem.rarity || "rare",
                lines: navItem.desc ? [navItem.desc] : [],
                muted: navItem.muted || "",
            }, e.clientX, e.clientY);
        });
        this.addEventListener("pointerleave", () => {
            if (this._tip) this._tip.hide();
        });
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        if (this._tip && this._tip.isConnected) this._tip.remove();
        this._tip = null;
    }

    render() {
        this._bindOnce();
        const list = this.items;
        const activeKey = this.getAttribute("active") || "";
        const slotSize = this.getAttribute("slot-size") || "44px";
        const slotsHtml = Array.from({ length: 9 }, (_, i) => {
            const it = list[i];
            if (!it) return buildSlotHtml(null);
            const isActive = it.key === activeKey;
            const spec = {
                id: it.icon,
                category: it.category || "item",
                trim: it.trim || "",
                enchanted: Boolean(it.enchanted),
                banner: it.banner || null,
                active: isActive,
                interactive: true,
                href: it.externalHref || "",
                suppressNativeTitle: true,
            };
            return buildSlotHtml(spec, `data-nav-key="${escapeHtml(it.key)}" role="button" tabindex="0" aria-label="${escapeHtml(it.label || it.key)}"`);
        }).join("");

        this.innerHTML = `<div class="mc-hotbar-nav-wrap">
            <div class="mc-gui mc-hotbar-dock" style="--mc-slot-size:${escapeHtml(slotSize)};">
                <div class="mc-panel">
                    <div class="mc-grid" style="--mc-cols:9;">${slotsHtml}</div>
                </div>
            </div>
        </div>`;
    }
}
