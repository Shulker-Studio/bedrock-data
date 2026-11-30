/*
 * components/tooltip.js — 自 packages/ui/index.js 拆分而来，保持原有行为与导出不变。
 */
import { parseJsonAttr } from "../lib/dom.js";
import { escapeHtml, fmtOrEscape } from "../lib/format.js";
import { McBaseElement } from "../lib/runtime.js";

export class McTooltipElement extends McBaseElement {
    static get observedAttributes() {
        return ["title", "rarity", "lines", "muted", "floating"];
    }

    show(specOrHtml, x, y) {
        if (typeof specOrHtml === "string") {
            this.innerHTML = specOrHtml;
        } else if (specOrHtml && typeof specOrHtml === "object") {
            const rarityCls = specOrHtml.rarity ? ` mc-tooltip-${specOrHtml.rarity}` : "";
            const lines = Array.isArray(specOrHtml.lines) ? specOrHtml.lines : [];
            this.innerHTML = [
                specOrHtml.title ? `<div class="mc-tooltip-title${rarityCls}">${escapeHtml(specOrHtml.title)}</div>` : "",
                ...lines.map((ln) => {
                    if (typeof ln === "object" && ln) {
                        return `<div class="${escapeHtml(ln.className || "")}">${escapeHtml(ln.text)}</div>`;
                    }
                    return `<div>${escapeHtml(ln)}</div>`;
                }),
                specOrHtml.muted ? `<div class="mc-tooltip-muted">${escapeHtml(specOrHtml.muted)}</div>` : "",
            ].join("");
        }
        this.hidden = false;
        if (typeof x === "number" && typeof y === "number") {
            this.move(x, y);
        }
    }

    move(clientX, clientY) {
        const pad = 14;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const rect = this.getBoundingClientRect();
        let left = clientX + pad;
        let top = clientY - 12;
        if (left + rect.width > vw - 8) left = Math.max(8, clientX - rect.width - pad);
        if (top + rect.height > vh - 8) top = Math.max(8, vh - rect.height - 8);
        if (top < 8) top = 8;
        this.style.left = `${Math.round(left)}px`;
        this.style.top = `${Math.round(top)}px`;
    }

    hide() {
        this.hidden = true;
    }

    render() {
        this.classList.add("mc-tooltip");
        if (this.hasAttribute("floating")) {
            this.classList.add("mc-tooltip-floating");
            if (!this.innerHTML.trim()) this.hidden = true;
            return;
        }
        const title = this.getAttribute("title");
        const rarity = this.getAttribute("rarity");
        const rawLines = this.getAttribute("lines");
        const muted = this.getAttribute("muted");
        if (!title && !rawLines && !muted) return;
        const lines = rawLines
            ? (parseJsonAttr(rawLines, null) || rawLines.split("|").map((s) => s.trim()).filter(Boolean))
            : [];
        const rarityCls = rarity ? ` mc-tooltip-${rarity}` : "";
        this.innerHTML = [
            title ? `<div class="mc-tooltip-title${rarityCls}">${fmtOrEscape(title)}</div>` : "",
            ...lines.map((l) => `<div>${fmtOrEscape(l)}</div>`),
            muted ? `<div class="mc-tooltip-muted">${fmtOrEscape(muted)}</div>` : "",
        ].join("");
    }
}

/**
 * <mc-text> — Bedrock `§` formatted text.
 * Attributes: `text` (falls back to initial textContent), `shadow` (drop shadow like chat/HUD), `base` (base color hex).
 */
