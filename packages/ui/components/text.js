/*
 * components/text.js — 自 packages/ui/index.js 拆分而来，保持原有行为与导出不变。
 */
import { formatMcText, mcShadowColor, startMcObfuscation } from "../lib/format.js";
import { McBaseElement } from "../lib/runtime.js";

export class McTextElement extends McBaseElement {
    static get observedAttributes() {
        return ["text", "shadow", "base"];
    }

    render() {
        if (!this.hasAttribute("text") && this.__mcInitialText === undefined) {
            this.__mcInitialText = this.textContent || "";
        }
        const text = this.getAttribute("text") ?? this.__mcInitialText ?? "";
        const base = this.getAttribute("base");
        this.classList.add("mc-text");
        this.classList.toggle("mc-text-shadow", this.hasAttribute("shadow") && this.getAttribute("shadow") !== "false");
        if (base) {
            this.style.color = base;
            this.style.setProperty("--mc-fmt-shadow", mcShadowColor(base));
        }
        if (/§k/i.test(text)) startMcObfuscation();
        this.innerHTML = formatMcText(text);
    }
}

/** 4. <mc-inventory> */
