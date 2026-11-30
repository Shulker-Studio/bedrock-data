/*
 * components/book.js — 自 packages/ui/index.js 拆分而来，保持原有行为与导出不变。
 */
import { parseJsonAttr } from "../lib/dom.js";
import { escapeHtml, fmtOrEscape } from "../lib/format.js";
import { resolveUiAssetUrl } from "../lib/icons.js";
import { McBaseElement } from "../lib/runtime.js";

export class McBookElement extends McBaseElement {
    static get observedAttributes() {
        return ["mode", "title", "author", "page", "pages"];
    }

    constructor() {
        super();
        this._bound = false;
        this._spread = 0;
        this._mode = null;
    }

    _bindOnce() {
        if (this._bound) return;
        this._bound = true;
        this.addEventListener("click", (e) => {
            const modeBtn = e.target.closest("[data-mc-book-mode]");
            if (modeBtn) {
                this._mode = modeBtn.dataset.mcBookMode;
                this.setAttribute("mode", this._mode);
                this.render();
                return;
            }
            const turnBtn = e.target.closest("[data-mc-book-turn]");
            if (turnBtn) {
                const delta = Number(turnBtn.dataset.mcBookTurn) || 0;
                this._spread = Math.max(0, this._spread + delta);
                this.render();
            }
        });
    }

    render() {
        this._bindOnce();
        const mode = this._mode || this.getAttribute("mode") || "edit";
        const defaultPages = [
            "基岩版冒险笔记\n\n第 1 天：\n在主世界出生点附近收集橡木原木与圆石，搭建了第一座庇护所。",
            "第 2 天：\n深入深板岩矿洞挖掘钻石，制作了附魔台与锻造台。\n\n下一站：下界堡垒！",
            "第 3 天：\n在织布机里设计了红金苦力怕王旗，并在锻造台为下界合金甲镶嵌了静谧纹饰。",
            "第 4 天：\n探索试炼密室，获取重锤核心与旋风棒！",
        ];
        const pages = parseJsonAttr(this.getAttribute("pages"), null) || defaultPages;
        const maxSpread = Math.max(0, Math.ceil(pages.length / 2) - 1);
        const spread = Math.min(maxSpread, Math.max(0, this._spread || Number(this.getAttribute("page")) || 0));
        this._spread = spread;

        if (mode === "sign") {
            const title = this.getAttribute("title") || "[在此处输入书名]";
            const author = this.getAttribute("author") || "未知作者";
            this.innerHTML = `<div class="mc-book-wrap">
                <div class="mc-book-cover">
                    <span class="mc-book-close" data-mc-book-mode="edit" title="返回编辑"></span>
                    <div style="text-align:center;font-size:15px;margin-bottom:18px;">输入书名：</div>
                    <div style="text-align:center;font-size:14px;color:#C8B39B;margin-bottom:22px;">${escapeHtml(title)}</div>
                    <div style="font-size:13px;margin-bottom:20px;"><span style="color:#BFA992;">作者</span>&nbsp;&nbsp;${escapeHtml(author)}</div>
                    <div style="font-size:14px;line-height:1.65;">注意！在你签名后，书籍将无法再修改。</div>
                </div>
                <div class="mc-book-btn-row">
                    <button type="button" class="mc-book-btn disabled" disabled>签名并关闭</button>
                    <button type="button" class="mc-book-btn" data-mc-book-mode="edit">取消</button>
                </div>
            </div>`;
            return;
        }

        const leftIdx = spread * 2;
        const rightIdx = leftIdx + 1;
        const leftText = pages[leftIdx] ?? "";
        const rightText = pages[rightIdx] ?? "";
        const totalP = Math.max(2, pages.length);

        this.innerHTML = `<div class="mc-book-wrap">
            <div class="mc-book-spread">
                <div class="mc-book-page left">
                    ${mode === "edit" ? `<div class="mc-book-page-num">第 ${leftIdx + 1} 页 共 ${totalP} 页</div>` : ""}
                    <div class="mc-book-body">${fmtOrEscape(leftText)}</div>
                    ${mode === "edit" ? `<img class="mc-book-edit-icon" src="${resolveUiAssetUrl("book_edit")}" alt="编辑左页" title="编辑左页" />` : ""}
                    ${spread > 0 ? `<img class="mc-book-turn left" data-mc-book-turn="-1" src="${resolveUiAssetUrl("book_page_left")}" alt="上一页" title="上一页" />` : ""}
                </div>
                <div class="mc-book-spine"></div>
                <div class="mc-book-page right">
                    <span class="mc-book-close" title="关闭"></span>
                    ${mode === "edit" ? `<div class="mc-book-page-num">第 ${rightIdx + 1} 页 共 ${totalP} 页</div>` : ""}
                    <div class="mc-book-body"${mode === "read" ? ' style="padding-top:16px;"' : ""}>${fmtOrEscape(rightText)}</div>
                    ${mode === "edit" ? `<img class="mc-book-edit-icon" src="${resolveUiAssetUrl("book_edit")}" alt="编辑右页" title="编辑右页" />` : ""}
                    ${spread < maxSpread ? `<img class="mc-book-turn right" data-mc-book-turn="1" src="${resolveUiAssetUrl("book_page_right")}" alt="下一页" title="下一页" />` : ""}
                </div>
            </div>
            ${mode === "edit" ? `<div class="mc-book-btn-row"><button type="button" class="mc-book-btn" data-mc-book-mode="sign">签名</button></div>` : ""}
        </div>`;
    }
}

/** 8. <mc-hud> */
