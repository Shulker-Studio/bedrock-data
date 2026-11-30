/*
 * components/grid.js — 自 packages/ui/index.js 拆分而来，保持原有行为与导出不变。
 */
import { parseJsonAttr } from "../lib/dom.js";
import { McBaseElement } from "../lib/runtime.js";
import { buildSlotHtml } from "../lib/slot.js";

export class McGridElement extends McBaseElement {
    static get observedAttributes() {
        return ["cols", "rows", "total", "slot-size", "items"];
    }

    constructor() {
        super();
        this._items = null;
    }

    get items() {
        return this._items;
    }

    set items(val) {
        this._items = val;
        if (this.isConnected) this.render();
    }

    render() {
        const cols = Number(this.getAttribute("cols")) || 9;
        const rows = Number(this.getAttribute("rows")) || 0;
        const slotSize = this.getAttribute("slot-size");
        this.classList.add("mc-grid");
        this.style.setProperty("--mc-cols", String(cols));
        if (slotSize) this.style.setProperty("--mc-slot-size", slotSize);

        // Preserve declarative <mc-slot> children if no `items` attribute/property was given
        const attrItems = parseJsonAttr(this.getAttribute("items"), null);
        const data = this._items ?? attrItems;
        if (data === null && this.querySelector("mc-slot")) {
            return;
        }
        const total = Number(this.getAttribute("total"))
            || (rows ? cols * rows : (Array.isArray(data) ? data.length : cols));
        const isArr = Array.isArray(data);
        let html = "";
        for (let i = 0; i < total; i++) {
            const spec = (isArr ? data[i] : data?.[i]) || null;
            html += buildSlotHtml(spec, `data-slot-idx="${i}"`);
        }
        this.innerHTML = html;
    }
}

/** 3. <mc-tooltip> */
