/*
 * components/hud.js — 自 packages/ui/index.js 拆分而来，保持原有行为与导出不变。
 */
import { escapeHtml } from "../lib/format.js";
import { resolveEffectIconUrl, resolveUiAssetUrl } from "../lib/icons.js";
import { McBaseElement } from "../lib/runtime.js";

export class McHudElement extends McBaseElement {
    static get observedAttributes() {
        return ["kind", "value", "max", "effects", "ambient"];
    }

    _mkPips(val, max, bgName, fullName, halfName, emptyName = "") {
        const count = Math.ceil(max / 2);
        return `<div class="mc-hud-row">${Array.from({ length: count }, (_, i) => {
            const rem = val - i * 2;
            const fg = rem >= 2 ? fullName : rem === 1 ? halfName : emptyName;
            const bgStyle = bgName ? ` style="background-image:url('${resolveUiAssetUrl(bgName)}')"` : "";
            return `<span class="mc-hud-pip"${bgStyle}>${fg ? `<img src="${resolveUiAssetUrl(fg)}" alt="" />` : ""}</span>`;
        }).join("")}</div>`;
    }

    render() {
        const kind = (this.getAttribute("kind") || "full").toLowerCase();
        const val = this.hasAttribute("value") ? Number(this.getAttribute("value")) : 15;
        const max = this.hasAttribute("max") ? Number(this.getAttribute("max")) : 20;

        if (kind === "hearts") { this.innerHTML = this._mkPips(val, max, "heart_background", "heart", "heart_half"); return; }
        if (kind === "absorption") { this.innerHTML = this._mkPips(val, max, "heart_background", "absorption_heart", "absorption_heart_half"); return; }
        if (kind === "poison") { this.innerHTML = this._mkPips(val, max, "heart_background", "poison_heart", "poison_heart_half"); return; }
        if (kind === "wither") { this.innerHTML = this._mkPips(val, max, "heart_background", "wither_heart", "wither_heart_half"); return; }
        if (kind === "freeze") { this.innerHTML = this._mkPips(val, max, "heart_background", "freeze_heart", "freeze_heart_half"); return; }
        if (kind === "armor") { this.innerHTML = this._mkPips(val, max, "", "armor_full", "armor_half", "armor_empty"); return; }
        if (kind === "hunger") { this.innerHTML = this._mkPips(val, max, "hunger_background", "hunger_full", "hunger_half"); return; }
        if (kind === "bubbles") { this.innerHTML = this._mkPips(val, max, "", "bubble", "bubble_pop"); return; }
        if (kind === "xp") {
            const pct = Math.max(0, Math.min(100, this.hasAttribute("value") ? Number(this.getAttribute("value")) : 68));
            this.innerHTML = `<div class="mc-xp-bar" style="--mc-xp-width:180px;--mc-xp-pct:${pct}%"><i></i></div>`;
            return;
        }
        if (kind === "effects") {
            const list = (this.getAttribute("effects") || "speed,strength,regeneration,night_vision,fire_resistance,conduit_power")
                .split(",").map((s) => s.trim()).filter(Boolean);
            const forceAmbient = this.hasAttribute("ambient");
            this.innerHTML = `<div style="display:flex;gap:6px;flex-wrap:wrap;">${list.map((ef, i) => {
                const u = resolveEffectIconUrl(ef);
                const amb = forceAmbient || (!this.hasAttribute("effects") && i >= 4);
                return u ? `<span class="mc-effect-badge${amb ? " ambient" : ""}" title="${escapeHtml(ef)}"><img src="${u}" alt="${escapeHtml(ef)}" /></span>` : "";
            }).join("")}</div>`;
            return;
        }

        // Default `full` HUD showcase
        this.innerHTML = `<div style="display:flex;flex-direction:column;gap:6px;">
            ${this._mkPips(17, 20, "", "armor_full", "armor_half", "armor_empty")}
            ${this._mkPips(15, 20, "heart_background", "heart", "heart_half")}
            ${this._mkPips(15, 20, "heart_background", "absorption_heart", "absorption_heart_half")}
            ${this._mkPips(15, 20, "heart_background", "poison_heart", "poison_heart_half")}
            ${this._mkPips(15, 20, "heart_background", "wither_heart", "wither_heart_half")}
            ${this._mkPips(15, 20, "heart_background", "freeze_heart", "freeze_heart_half")}
            ${this._mkPips(17, 20, "hunger_background", "hunger_full", "hunger_half")}
            ${this._mkPips(13, 20, "", "bubble", "bubble_pop")}
            <div class="mc-xp-bar" style="--mc-xp-width:180px;--mc-xp-pct:68%"><i></i></div>
        </div>`;
    }
}

/** 9. <mc-hotbar-nav> */
