/*
 * components/slot.js — 自 packages/ui/index.js 拆分而来，保持原有行为与导出不变。
 */
import { parseJsonAttr } from "../lib/dom.js";
import { escapeHtml } from "../lib/format.js";
import { McBaseElement } from "../lib/runtime.js";
import { buildSlotInnerHtml } from "../lib/slot.js";

export class McSlotElement extends McBaseElement {
    static get observedAttributes() {
        return [
            "item", "category", "size", "count", "damage", "unbreaking", "trim",
            "enchanted", "selected", "active", "highlight", "large", "empty",
            "group-plus", "label", "title", "href", "icon-src", "bar-pct", "bar-color",
            "banner-base", "banner-layers", "bundle-items", "interactive", "index",
        ];
    }

    constructor() {
        super();
        this._spec = null;
        this._boundEvents = false;
    }

    get spec() {
        return this._spec || this._specFromAttrs();
    }

    set spec(val) {
        this._spec = val || null;
        if (this.isConnected) this.render();
    }

    _specFromAttrs() {
        const bannerBase = this.getAttribute("banner-base");
        const bannerLayers = parseJsonAttr(this.getAttribute("banner-layers"), []);
        const bundleItems = parseJsonAttr(this.getAttribute("bundle-items"), null);
        const barPct = this.getAttribute("bar-pct");
        return {
            id: this.getAttribute("item") || "",
            category: this.getAttribute("category") || "item",
            size: this.getAttribute("size") || "64",
            count: this.getAttribute("count") ? Number(this.getAttribute("count")) : undefined,
            damage: this.getAttribute("damage") ? Number(this.getAttribute("damage")) : undefined,
            unbreaking: this.getAttribute("unbreaking") ? Number(this.getAttribute("unbreaking")) : 0,
            trim: this.getAttribute("trim") || "",
            enchanted: this.hasAttribute("enchanted"),
            selected: this.hasAttribute("selected"),
            active: this.hasAttribute("active"),
            highlight: this.hasAttribute("highlight"),
            large: this.hasAttribute("large"),
            empty: this.getAttribute("empty") || "",
            groupPlus: this.hasAttribute("group-plus"),
            label: this.getAttribute("label") || "",
            title: this.getAttribute("title") || this.getAttribute("label") || "",
            href: this.getAttribute("href") || "",
            iconSrc: this.getAttribute("icon-src") || "",
            customBar: barPct ? { pct: barPct, color: this.getAttribute("bar-color") || "#00FF00" } : null,
            banner: bannerBase ? { baseHex: bannerBase, layers: bannerLayers } : null,
            bundleItems: Array.isArray(bundleItems) ? bundleItems : undefined,
            interactive: this.hasAttribute("interactive"),
            index: this.getAttribute("index") !== null ? Number(this.getAttribute("index")) : undefined,
        };
    }

    _bindOnce() {
        if (this._boundEvents) return;
        this._boundEvents = true;
        this.addEventListener("click", (e) => {
            const s = this.spec;
            this.dispatchEvent(new CustomEvent("mc-slot-click", {
                bubbles: true,
                composed: true,
                detail: { item: s.id || s.item || "", index: s.index, spec: s, slotEl: this, originalEvent: e },
            }));
        });
        this.addEventListener("contextmenu", (e) => {
            const s = this.spec;
            if (!s.id && !s.item) return;
            this.dispatchEvent(new CustomEvent("mc-slot-contextmenu", {
                bubbles: true,
                composed: true,
                detail: { item: s.id || s.item || "", index: s.index, spec: s, slotEl: this, originalEvent: e },
            }));
        });
    }

    render() {
        this._bindOnce();
        const s = this.spec;
        this.classList.add("mc-slot");
        this.classList.toggle("selected", Boolean(s.selected));
        this.classList.toggle("mc-slot-active", Boolean(s.active));
        this.classList.toggle("mc-slot-highlight", Boolean(s.highlight));
        this.classList.toggle("mc-slot-lg", Boolean(s.large));
        this.classList.toggle("mc-slot-interactive", Boolean(s.interactive || s.href));

        for (const cls of [...this.classList]) {
            if (cls.startsWith("empty-")) this.classList.remove(cls);
        }
        const hasContent = Boolean(s.id || s.item || s.iconSrc || s.banner);
        if (!hasContent && (s.emptyClass || s.empty)) {
            this.classList.add(s.emptyClass || `empty-${s.empty}`);
        }
        if (s.title && !this.hasAttribute("title") && !s.suppressNativeTitle) {
            this.setAttribute("title", s.title);
        }
        const inner = hasContent ? buildSlotInnerHtml(s) : "";
        this.innerHTML = s.href && inner
            ? `<a class="mc-slot-link" href="${escapeHtml(s.href)}">${inner}</a>`
            : inner;
    }
}

/** 2. <mc-grid> */
