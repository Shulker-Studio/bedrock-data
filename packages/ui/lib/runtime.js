/*
 * lib/runtime.js — 自 packages/ui/index.js 拆分而来，保持原有行为与导出不变。
 */
import { config, getMcUiConfig, syncUiCssVars } from "./config.js";
import { groupCreativeItems } from "./creative.js";

export const mountedInstances = new Set();

export function configureMcUi(next = {}) {
    if (typeof next.baseUrl === "string" && next.baseUrl.trim()) {
        config.baseUrl = next.baseUrl.trim().replace(/\/+$/, "");
    }
    if (typeof next.uiBaseUrl === "string") {
        config.uiBaseUrl = next.uiBaseUrl.trim().replace(/\/+$/, "");
    }
    if (next.size !== undefined && next.size !== null) {
        config.size = String(next.size);
    }
    if (next.imageDirs && typeof next.imageDirs === "object") {
        config.imageDirs = { ...config.imageDirs, ...next.imageDirs };
    }
    if ("resolveIndex" in next) {
        config.resolveIndex = next.resolveIndex || null;
    }
    if (next.effectAliases && typeof next.effectAliases === "object") {
        config.effectAliases = { ...next.effectAliases };
    }
    if (Array.isArray(next.effects)) {
        config.effects = next.effects;
    }
    if (next.itemNames && typeof next.itemNames === "object") {
        config.itemNames = { ...config.itemNames, ...next.itemNames };
    }
    if (next.creativeCatalog && typeof next.creativeCatalog === "object") {
        config.creativeCatalog = next.creativeCatalog;
    } else if (Array.isArray(next.creativeItems)) {
        config.creativeCatalog = groupCreativeItems(next.creativeItems);
    }
    if (next.recipes && typeof next.recipes === "object") {
        config.recipes = next.recipes;
    }
    syncUiCssVars();
    for (const inst of mountedInstances) {
        if (typeof inst.render === "function") inst.render();
    }
    return getMcUiConfig();
}

export const BaseElement = typeof HTMLElement !== "undefined" ? HTMLElement : class {};

export class McBaseElement extends BaseElement {
    connectedCallback() {
        mountedInstances.add(this);
        this.render();
    }
    disconnectedCallback() {
        mountedInstances.delete(this);
    }
    attributeChangedCallback() {
        if (this.isConnected) this.render();
    }
    render() {}
}

/** 1. <mc-slot> */
