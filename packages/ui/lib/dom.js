/*
 * lib/dom.js — 自 packages/ui/index.js 拆分而来，保持原有行为与导出不变。
 */

export function parseJsonAttr(raw, fallback = null) {
    if (!raw) return fallback;
    try {
        return JSON.parse(raw);
    } catch {
        return fallback;
    }
}

export function bindPixelScrollbar(scrollEl, railEl) {
    if (!scrollEl || !railEl) return () => {};
    railEl.classList.add("interactive");

    const updateThumb = () => {
        const sh = scrollEl.scrollHeight;
        const ch = scrollEl.clientHeight;
        if (sh <= ch + 1) {
            railEl.style.setProperty("--mc-scroll-top", "0%");
            railEl.style.setProperty("--mc-scroll-thumb", "100%");
            return;
        }
        const thumbPct = Math.max(12, Math.min(92, (ch / sh) * 100));
        const maxTop = 100 - thumbPct;
        const ratio = scrollEl.scrollTop / (sh - ch);
        railEl.style.setProperty("--mc-scroll-thumb", `${thumbPct.toFixed(2)}%`);
        railEl.style.setProperty("--mc-scroll-top", `${(ratio * maxTop).toFixed(2)}%`);
    };

    const scrollToClientY = (clientY) => {
        const rect = railEl.getBoundingClientRect();
        if (rect.height <= 0) return;
        const thumbPct = parseFloat(railEl.style.getPropertyValue("--mc-scroll-thumb")) || 25;
        const thumbPx = (thumbPct / 100) * rect.height;
        const trackPx = Math.max(1, rect.height - thumbPx);
        const rel = Math.max(0, Math.min(1, (clientY - rect.top - thumbPx / 2) / trackPx));
        scrollEl.scrollTop = rel * Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
    };

    let dragging = false;
    const onPointerDown = (e) => {
        e.preventDefault();
        dragging = true;
        railEl.classList.add("dragging");
        if (railEl.setPointerCapture) railEl.setPointerCapture(e.pointerId);
        scrollToClientY(e.clientY);
    };
    const onPointerMove = (e) => {
        if (!dragging) return;
        scrollToClientY(e.clientY);
    };
    const onPointerUp = () => {
        dragging = false;
        railEl.classList.remove("dragging");
    };

    scrollEl.addEventListener("scroll", updateThumb, { passive: true });
    railEl.addEventListener("pointerdown", onPointerDown);
    railEl.addEventListener("pointermove", onPointerMove);
    railEl.addEventListener("pointerup", onPointerUp);
    railEl.addEventListener("pointercancel", onPointerUp);
    requestAnimationFrame(updateThumb);
    return updateThumb;
}

// ============================================================================
// Bundle Weight / Capacity & Stack Size Helpers (Minecraft 1.21.2+ Rules)
// ============================================================================
