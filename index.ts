import puppeteer, { Browser, CDPSession, HTTPResponse, Page } from "puppeteer-core";
import * as cheerio from "cheerio";
import * as fs from "fs";
import * as path from "path";

type CheerioSelection = ReturnType<cheerio.CheerioAPI>;

type FallbackMode = "2345" | "231" | "321";

type WikiContent = {
    name: "entity" | "item" | "block" | "biome" | "effect" | "enchant";
    fallbackMode: FallbackMode;
    requireHex: boolean;
    minEntries: number;
    /** Used to locate section containers or headings semantically regardless of page layout changes */
    keywords: string[];
    fallbackButton?: string;
    fallbackContent: string;
};

type WikiPage = {
    lang: string;
    url: string;
    content: WikiContent[];
};

type DataValueItem = {
    ID: string;
    Hex?: string;
    namespace: string;
    name: string;
};

type ParsedEntry = DataValueItem & {
    icon?: string;
};

type ColumnMap = {
    iconCol: number | null;
    idCol: number;
    hexCol: number | null;
    namespaceCol: number;
    nameCol: number;
    source: "header" | "fallback";
};

const OUTPUT_DIR = path.resolve(process.cwd(), "BEDataValue");
const DEBUG_DIR = path.resolve(process.cwd(), "debug");

const ZH_WIKI_CONTENT: WikiContent[] = [
    {
        name: "block",
        fallbackMode: "2345",
        requireHex: true,
        minEntries: 500,
        keywords: ["方块id", "方塊id", "方块", "方塊", "block"],
        fallbackButton: "#mw-content-text > div.mw-parser-output > div:nth-child(12) > div > span.mw-editsection-like.load-page-button > span",
        fallbackContent: "#mw-content-text > div.mw-parser-output > div:nth-child(12) > div.load-page-content > div.mw-parser-output",
    },
    {
        name: "item",
        fallbackMode: "2345",
        requireHex: true,
        minEntries: 200,
        keywords: ["物品id", "物品", "item"],
        fallbackButton: "#mw-content-text > div.mw-parser-output > div:nth-child(13) > div > span.mw-editsection-like.load-page-button > span",
        fallbackContent: "#mw-content-text > div.mw-parser-output > div:nth-child(13) > div.load-page-content > div.mw-parser-output",
    },
    {
        name: "entity",
        fallbackMode: "2345",
        requireHex: true,
        minEntries: 50,
        keywords: ["实体id", "實體id", "实体", "實體", "entity"],
        fallbackButton: "#mw-content-text > div.mw-parser-output > div:nth-child(17) > div > span.mw-editsection-like.load-page-button > span",
        fallbackContent: "#mw-content-text > div.mw-parser-output > div:nth-child(17) > div.load-page-content > div.mw-parser-output",
    },
    {
        name: "biome",
        fallbackMode: "321",
        requireHex: false,
        minEntries: 30,
        keywords: ["生物群系id", "生物群系", "生物群落", "biome"],
        fallbackButton: "#mw-content-text > div.mw-parser-output > div:nth-child(18) > div > span.mw-editsection-like.load-page-button > span",
        fallbackContent: "#mw-content-text > div.mw-parser-output > div:nth-child(18) > div.load-page-content > div.mw-parser-output > table > tbody > tr",
    },
    {
        name: "effect",
        fallbackMode: "231",
        requireHex: false,
        minEntries: 20,
        keywords: ["状态效果id", "狀態效果id", "状态效果", "狀態效果", "效果", "effect"],
        fallbackContent: "#mw-content-text > div.mw-parser-output > table:nth-child(23) > tbody > tr",
    },
    {
        name: "enchant",
        fallbackMode: "321",
        requireHex: false,
        minEntries: 20,
        keywords: ["魔咒id", "附魔id", "魔咒", "附魔", "enchant"],
        fallbackContent: "#mw-content-text > div.mw-content-ltr.mw-parser-output > table:nth-child(25) > tbody > tr",
    },
];

const WIKITASK: WikiPage[] = [
    {
        lang: "zh_CN",
        url: "https://zh.minecraft.wiki/w/%E5%9F%BA%E5%B2%A9%E7%89%88%E6%95%B0%E6%8D%AE%E5%80%BC?variant=zh-cn",
        content: ZH_WIKI_CONTENT,
    },
    {
        lang: "zh_TW",
        url: "https://zh.minecraft.wiki/w/%E5%9F%BA%E5%B2%A9%E7%89%88%E6%95%B0%E6%8D%AE%E5%80%BC?variant=zh-tw",
        content: ZH_WIKI_CONTENT,
    },
    {
        lang: "zh_HK",
        url: "https://zh.minecraft.wiki/w/%E5%9F%BA%E5%B2%A9%E7%89%88%E6%95%B0%E6%8D%AE%E5%80%BC?variant=zh-hk",
        content: ZH_WIKI_CONTENT,
    },
];

function delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function resolveChromePath(): string {
    const envPath = process.env.CHROME_PATH?.trim();
    if (envPath) {
        return envPath;
    }

    const candidates = [
        "/usr/bin/google-chrome",
        "/usr/bin/google-chrome-stable",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
        "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    ];
    for (const candidate of candidates) {
        if (fs.existsSync(candidate)) {
            return candidate;
        }
    }

    throw new Error("CHROME_PATH is not set and no system Chrome/Chromium binary was found.");
}

async function gotoWithRetry(page: Page, url: string, maxAttempts = 3): Promise<void> {
    let lastErr: unknown;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90_000 });
            await page.waitForSelector("#mw-content-text .mw-parser-output", { timeout: 60_000 });
            return;
        } catch (err) {
            lastErr = err;
            console.warn(`Navigation attempt ${attempt}/${maxAttempts} failed for ${url}:`, err);
            if (attempt < maxAttempts) {
                await delay(3000 * attempt);
            }
        }
    }
    throw lastErr;
}

/**
 * Dump DOM structure & screenshot into `debug/` when parsing fails so CI failures
 * can be diagnosed immediately without guessing what Wiki changed.
 */
async function saveDebugDiagnostics(page: Page, lang: string, reason: unknown): Promise<void> {
    try {
        fs.mkdirSync(DEBUG_DIR, { recursive: true });
        const summary = await page.evaluate(() => {
            const root = document.querySelector("#mw-content-text .mw-parser-output");
            const headings = Array.from(root?.querySelectorAll("h2, h3, h4, .mw-headline") ?? []).map((el) => ({
                tag: el.tagName,
                id: el.getAttribute("id"),
                text: (el.textContent ?? "").trim().slice(0, 80),
            }));
            const loadButtons = Array.from(root?.querySelectorAll(".load-page-button") ?? []).map((btn, idx) => {
                const container = btn.closest(".load-page") ?? btn.parentElement?.parentElement;
                const heading = container?.querySelector("h2, h3, h4, .mw-headline");
                return {
                    index: idx,
                    dataPage: container?.getAttribute("data-page") ?? btn.getAttribute("data-page"),
                    headingId: heading?.getAttribute("id"),
                    headingText: (heading?.textContent ?? "").trim().slice(0, 80),
                    sectionMark: container?.getAttribute("data-mcbe-section"),
                };
            });
            const tables = Array.from(root?.querySelectorAll("table") ?? []).map((tbl, idx) => {
                const headers = Array.from(tbl.querySelectorAll("tr")).slice(0, 2).map((tr) =>
                    Array.from(tr.querySelectorAll("th")).map((th) => (th.textContent ?? "").trim())
                );
                return {
                    index: idx,
                    sectionMark: tbl.getAttribute("data-mcbe-section") ?? tbl.closest("[data-mcbe-section]")?.getAttribute("data-mcbe-section"),
                    rowCount: tbl.querySelectorAll("tbody > tr").length,
                    headers,
                };
            });
            return {
                url: location.href,
                title: document.title,
                hasRoot: Boolean(root),
                headings,
                loadButtons,
                tables,
            };
        });

        fs.writeFileSync(
            path.join(DEBUG_DIR, `${lang}-diagnostic.json`),
            JSON.stringify({ error: String(reason), ...summary }, null, 2) + "\n",
            "utf8"
        );
        await page.screenshot({ path: path.join(DEBUG_DIR, `${lang}-error.png`), fullPage: false });
        console.info(`[debug] Saved failure diagnostics for ${lang} to ${DEBUG_DIR}`);
    } catch (diagErr) {
        console.warn(`[debug] Failed to capture diagnostics for ${lang}:`, diagErr);
    }
}

/**
 * Locate each target section on the live DOM using heading/data-page semantics
 * (auto-detecting whether the section is collapsed behind a `.load-page-button`
 * or already rendered inline as a table), falling back to legacy CSS selectors.
 */
async function locateAndExpandSections(page: Page, wikiPage: WikiPage): Promise<void> {
    for (const ct of wikiPage.content) {
        const located = await page.evaluate(
            (sectionName: string, keywords: string[], fallbackButton?: string, fallbackContent?: string) => {
                const root = document.querySelector("#mw-content-text .mw-parser-output");
                if (!root) return { found: false, needsExpand: false, method: "no-root" };

                const normalize = (text: string | null | undefined) =>
                    (text ?? "").replace(/\[.*?\]/g, "").replace(/\s+/g, "").toLowerCase();

                const lowerKeywords = keywords.map((k) => k.toLowerCase());
                const matchesKeywords = (raw: string | null | undefined) => {
                    const norm = normalize(raw);
                    if (!norm) return false;
                    return lowerKeywords.some((kw) => norm.includes(kw));
                };

                // 1. Try matching a collapsed `.load-page-button` container first
                const buttons = Array.from(root.querySelectorAll(".load-page-button"));
                for (const btn of buttons) {
                    const container = btn.closest(".load-page") ?? btn.parentElement?.parentElement;
                    if (!container || container.hasAttribute("data-mcbe-section")) continue;

                    const dataPage = container.getAttribute("data-page") ?? btn.getAttribute("data-page") ?? "";
                    const heading = container.querySelector("h2, h3, h4, .mw-headline");
                    const headingId = heading?.getAttribute("id") ?? "";
                    const headingText = heading?.textContent ?? "";

                    if (matchesKeywords(dataPage) || matchesKeywords(headingId) || matchesKeywords(headingText)) {
                        container.setAttribute("data-mcbe-section", sectionName);
                        return { found: true, needsExpand: true, method: "semantic-collapsible" };
                    }
                }

                // 2. Try matching an inline heading followed by a table (or a wrapper div containing a table)
                const children = Array.from(root.children);
                for (let i = 0; i < children.length; i++) {
                    const child = children[i];
                    const heading = child.matches("h2, h3, h4")
                        ? child
                        : child.querySelector("h2, h3, h4, .mw-headline");
                    if (!heading) continue;

                    const headingId = heading.getAttribute("id") ?? "";
                    const headingText = heading.textContent ?? "";
                    if (!matchesKeywords(headingId) && !matchesKeywords(headingText)) continue;

                    for (let j = i + 1; j < children.length; j++) {
                        const sibling = children[j];
                        if (sibling.matches("h2, .mw-heading2")) break;

                        if (sibling.querySelector(".load-page-button")) {
                            sibling.setAttribute("data-mcbe-section", sectionName);
                            return { found: true, needsExpand: true, method: "semantic-sibling-collapsible" };
                        }
                        const table = sibling.matches("table") ? sibling : sibling.querySelector("table");
                        if (table && !table.hasAttribute("data-mcbe-section")) {
                            table.setAttribute("data-mcbe-section", sectionName);
                            return { found: true, needsExpand: false, method: "semantic-inline" };
                        }
                    }
                }

                // 3. Fallback to legacy CSS selectors
                if (fallbackButton) {
                    const btnEl = document.querySelector(fallbackButton);
                    const container = btnEl?.closest(".load-page") ?? btnEl?.parentElement?.parentElement?.parentElement;
                    if (container) {
                        container.setAttribute("data-mcbe-section", sectionName);
                        return { found: true, needsExpand: true, method: "fallback-button" };
                    }
                }
                if (fallbackContent) {
                    const el = document.querySelector(fallbackContent);
                    const target = el?.closest("table") ?? el;
                    if (target) {
                        target.setAttribute("data-mcbe-section", sectionName);
                        return { found: true, needsExpand: false, method: "fallback-content" };
                    }
                }

                return { found: false, needsExpand: false, method: "none" };
            },
            ct.name,
            ct.keywords,
            ct.fallbackButton,
            ct.fallbackContent
        );

        if (!located.found) {
            throw new Error(`Failed to locate section "${ct.name}" on ${wikiPage.lang} (${located.method})`);
        }
        if (located.method.startsWith("fallback")) {
            console.warn(`[${wikiPage.lang}] Section "${ct.name}" matched via ${located.method}`);
        } else {
            console.info(`[${wikiPage.lang}] Located "${ct.name}" via ${located.method}`);
        }

        if (located.needsExpand) {
            const buttonSelector = `[data-mcbe-section="${ct.name}"] .load-page-button > span, [data-mcbe-section="${ct.name}"] .load-page-button`;
            const button = await page.$(buttonSelector);
            if (!button) {
                throw new Error(`Expand button not found for "${ct.name}" on ${wikiPage.lang}`);
            }

            await button.click();
            console.info(`[${wikiPage.lang}] Clicked expand for "${ct.name}"`);

            const tableReadySelector = `[data-mcbe-section="${ct.name}"] table tbody tr td`;
            await page.waitForSelector(tableReadySelector, { timeout: 60_000 });
            console.info(`[${wikiPage.lang}] Loaded table for "${ct.name}"`);
        }
    }
}

function getFallbackColumnMap(mode: FallbackMode): ColumnMap {
    switch (mode) {
        case "2345":
            return { iconCol: 0, idCol: 1, hexCol: 2, namespaceCol: 3, nameCol: 4, source: "fallback" };
        case "231":
            return { iconCol: null, idCol: 1, hexCol: null, namespaceCol: 2, nameCol: 0, source: "fallback" };
        case "321":
            return { iconCol: null, idCol: 2, hexCol: null, namespaceCol: 1, nameCol: 0, source: "fallback" };
    }
}

/**
 * Inspect table `<th>` headers to dynamically infer column indices so column re-ordering
 * or newly added metadata columns on the Wiki won't break parsing.
 */
function resolveColumnsFromTable(
    $: cheerio.CheerioAPI,
    table: CheerioSelection,
    ct: WikiContent
): ColumnMap {
    const headerRows = table.find("> thead > tr, > tbody > tr").slice(0, 3);
    let headers: string[] = [];

    headerRows.each((_idx, tr) => {
        const ths = $(tr).children("th");
        if (ths.length >= 3 && ths.length > headers.length) {
            headers = ths.map((_i, th) => $(th).text().replace(/\[.*?\]/g, "").replace(/\s+/g, "").toLowerCase()).get();
        }
    });

    if (headers.length < 3) {
        return getFallbackColumnMap(ct.fallbackMode);
    }

    let iconCol: number | null = null;
    let idCol: number | null = null;
    let hexCol: number | null = null;
    let namespaceCol: number | null = null;
    let nameCol: number | null = null;

    headers.forEach((h, idx) => {
        if (iconCol === null && (h === "" || /图标|圖示|纹理|紋理|图像|圖像|icon|sprite/.test(h))) {
            iconCol = idx;
            return;
        }
        if (hexCol === null && /十六|hex/.test(h)) {
            hexCol = idx;
            return;
        }
        if (
            namespaceCol === null &&
            /命名空间|命名空間|字符串|字串|资源位置|資源位置|标识|標識|英文id|名称id|名稱id|namespace|identifier/.test(h)
        ) {
            namespaceCol = idx;
            return;
        }
        if (idCol === null && (/十进|十進|数字|數字|数值|數值|dec/.test(h) || h === "id")) {
            idCol = idx;
            return;
        }
        if (
            nameCol === null &&
            /名称|名稱|翻译|翻譯|译名|譯名|方块|方塊|物品|实体|實體|生物群系|生物群落|状态效果|狀態效果|效果|魔咒|附魔|name/.test(h)
        ) {
            nameCol = idx;
        }
    });

    const hasRequired =
        idCol !== null &&
        namespaceCol !== null &&
        nameCol !== null &&
        (!ct.requireHex || hexCol !== null);

    if (hasRequired) {
        return {
            iconCol,
            idCol: idCol!,
            hexCol,
            namespaceCol: namespaceCol!,
            nameCol: nameCol!,
            source: "header",
        };
    }

    return getFallbackColumnMap(ct.fallbackMode);
}

function selectSectionTables($: cheerio.CheerioAPI, ct: WikiContent): CheerioSelection {
    const marked = $(`[data-mcbe-section="${ct.name}"]`);
    if (marked.length > 0) {
        if (marked.is("table")) {
            return marked;
        }
        // Select tables inside this section while excluding nested inner tables inside <td>
        const candidateTables = marked.find("table").filter((_idx, el) => {
            return $(el).parentsUntil(`[data-mcbe-section="${ct.name}"]`, "table").length === 0;
        });
        if (candidateTables.length > 0) {
            return candidateTables;
        }
    }

    const fallbackEl = $(ct.fallbackContent);
    if (fallbackEl.is("tr")) {
        return fallbackEl.closest("table");
    }
    return fallbackEl.find("table").filter((_idx, el) => $(el).parents("table").length === 0);
}

function parsePageHtml(html: string, wikiPage: WikiPage): Record<string, ParsedEntry[]> {
    const $ = cheerio.load(html);
    const parsed: Record<string, ParsedEntry[]> = {};

    for (const ct of wikiPage.content) {
        const tables = selectSectionTables($, ct);
        if (tables.length === 0) {
            throw new Error(`No table found for section "${ct.name}" on ${wikiPage.lang}.`);
        }

        const items: ParsedEntry[] = [];
        let invalidRows = 0;

        tables.each((_tIdx, tableEl) => {
            const table = $(tableEl);
            const colMap = resolveColumnsFromTable($, table, ct);
            if (_tIdx === 0) {
                console.info(
                    `[${wikiPage.lang}] ${ct.name} columns (${colMap.source}): id=${colMap.idCol}, hex=${colMap.hexCol}, ns=${colMap.namespaceCol}, name=${colMap.nameCol}, icon=${colMap.iconCol}`
                );
            }

            table.find("> tbody > tr").each((_rIdx, trEl) => {
                const row = $(trEl);
                const cells = row.children("td");
                if (cells.length === 0) return;

                row.find("sup").remove();

                const idVal = cells.eq(colMap.idCol).text().trim();
                const hexVal = colMap.hexCol !== null ? cells.eq(colMap.hexCol).text().trim() : undefined;
                const nsVal = cells.eq(colMap.namespaceCol).text().trim();
                const nameVal = cells.eq(colMap.nameCol).text().trim();
                const iconVal =
                    colMap.iconCol !== null
                        ? cells.eq(colMap.iconCol).find("img").attr("src")?.trim()
                        : undefined;

                if (!idVal || !nsVal || !nameVal || (ct.requireHex && !hexVal)) {
                    return;
                }

                // Sanity validation to prevent silently exporting misaligned columns after a Wiki restructure
                const validId = /^-?\d+$/.test(idVal);
                const validNs = /^[a-z0-9_.:-]+$/i.test(nsVal);
                const validHex = !ct.requireHex || (hexVal !== undefined && /^-?[0-9a-f]+$/i.test(hexVal));

                if (!validId || !validNs || !validHex) {
                    invalidRows++;
                    return;
                }

                const entry: ParsedEntry = ct.requireHex
                    ? { ID: idVal, Hex: hexVal, namespace: nsVal, name: nameVal, icon: iconVal }
                    : { ID: idVal, namespace: nsVal, name: nameVal };

                items.push(entry);
            });
        });

        console.info(
            `[${wikiPage.lang}] Parsed ${ct.name}: ${items.length} valid entries (skipped ${invalidRows} malformed rows)`
        );

        if (items.length < ct.minEntries) {
            throw new Error(
                `Section "${ct.name}" on ${wikiPage.lang} parsed only ${items.length} entries (expected >= ${ct.minEntries}). Wiki DOM or table structure may have changed.`
            );
        }

        parsed[ct.name] = items;
    }

    return parsed;
}

function writeLocaleJson(wikiPage: WikiPage, parsed: Record<string, ParsedEntry[]>): void {
    const exportData: Record<string, DataValueItem[]> = {};
    for (const [category, entries] of Object.entries(parsed)) {
        exportData[category] = entries.map(({ icon: _icon, ...item }) => item);
    }

    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    const outPath = path.join(OUTPUT_DIR, `${wikiPage.lang}.json`);
    fs.writeFileSync(outPath, JSON.stringify(exportData, null, 4) + "\n", "utf8");
    console.info(`[${wikiPage.lang}] Saved ${outPath}`);
}

/**
 * Trigger lazy-loaded images inside the browser so they populate the browser cache
 * and response listener, without making direct out-of-browser HTTP requests.
 */
async function triggerAndWaitForImages(page: Page): Promise<void> {
    console.info("[images] Triggering image loading via browser scroll...");

    await page.evaluate(() => {
        document.querySelectorAll('img[loading="lazy"]').forEach((img) => {
            img.removeAttribute("loading");
        });
    });

    await page.evaluate(async () => {
        const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
        const step = Math.max(window.innerHeight, 800);
        let y = 0;

        while (y < document.body.scrollHeight) {
            window.scrollTo(0, y);
            await sleep(250);
            y += step;
        }
        window.scrollTo(0, document.body.scrollHeight);
        await sleep(1000);
    });

    const waitDeadline = Date.now() + 45_000;
    while (Date.now() < waitDeadline) {
        const stats = await page.evaluate(() => {
            const imgs = Array.from(
                document.querySelectorAll<HTMLImageElement>(
                    '[data-mcbe-section="block"] img, [data-mcbe-section="item"] img, [data-mcbe-section="entity"] img'
                )
            );
            const loaded = imgs.filter((img) => img.complete && img.naturalWidth > 0).length;
            const pending = imgs.filter((img) => !img.complete).length;
            return { total: imgs.length, loaded, pending };
        });

        console.info(`[images] Browser image status: ${stats.loaded}/${stats.total} loaded, ${stats.pending} pending`);
        if (stats.pending === 0) {
            break;
        }
        await delay(1500);
    }
}

function getFileExtensionFromUrl(imageUrl: string): string {
    try {
        const ext = path.extname(new URL(imageUrl).pathname).toLowerCase();
        if (ext && /^\.[a-z0-9]+$/.test(ext)) {
            return ext;
        }
    } catch {
        // Fallback below
    }
    return ".png";
}

async function getResourceFromCdpCache(
    cdp: CDPSession,
    frameId: string,
    url: string
): Promise<Buffer | null> {
    try {
        const { content, base64Encoded } = await cdp.send("Page.getResourceContent", {
            frameId,
            url,
        });
        if (!content) return null;
        return Buffer.from(content, base64Encoded ? "base64" : "utf8");
    } catch {
        return null;
    }
}

async function exportImagesFromBrowserCache(
    page: Page,
    baseUrl: string,
    parsed: Record<string, ParsedEntry[]>,
    responseCache: Map<string, Buffer>
): Promise<void> {
    await triggerAndWaitForImages(page);

    const cdp = await page.createCDPSession();
    try {
        await cdp.send("Page.enable");
        const { frameTree } = await cdp.send("Page.getResourceTree");
        const frameId = frameTree.frame.id;

        const categories = ["block", "item", "entity"] as const;
        for (const category of categories) {
            const entries = parsed[category] ?? [];
            const dirPath = path.join(OUTPUT_DIR, "images", category);
            fs.mkdirSync(dirPath, { recursive: true });

            let savedFromResponse = 0;
            let savedFromCdp = 0;
            let skippedNoIcon = 0;
            let missing = 0;

            for (const entry of entries) {
                if (!entry.icon) {
                    skippedNoIcon++;
                    continue;
                }

                const fullUrl = new URL(entry.icon, baseUrl).href;
                const ext = getFileExtensionFromUrl(fullUrl);
                const safeName = entry.namespace.replace(/[<>:"/\\|?*]/g, "_");
                const filePath = path.join(dirPath, `${safeName}${ext}`);

                let buffer = responseCache.get(fullUrl) ?? null;
                if (buffer) {
                    savedFromResponse++;
                } else {
                    buffer = await getResourceFromCdpCache(cdp, frameId, fullUrl);
                    if (buffer) {
                        savedFromCdp++;
                    }
                }

                if (!buffer || buffer.length === 0) {
                    missing++;
                    continue;
                }

                fs.writeFileSync(filePath, buffer);
            }

            const totalSaved = savedFromResponse + savedFromCdp;
            console.info(
                `[images] ${category}: saved=${totalSaved} (response=${savedFromResponse}, cdp=${savedFromCdp}), noIcon=${skippedNoIcon}, missing=${missing}`
            );

            if (entries.length > 0 && totalSaved === 0) {
                throw new Error(`Failed to extract any images for category "${category}".`);
            }
        }
    } finally {
        await cdp.detach().catch(() => {});
    }
}

async function run(): Promise<void> {
    const executablePath = resolveChromePath();
    console.info(`Launching browser: ${executablePath}`);

    const browser: Browser = await puppeteer.launch({
        executablePath,
        headless: true,
        protocolTimeout: 450_000,
        defaultViewport: { width: 1440, height: 900 },
        args: [
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--disable-dev-shm-usage",
        ],
    });

    try {
        for (let i = 0; i < WIKITASK.length; i++) {
            const wikiPage = WIKITASK[i];
            const isPrimaryLocale = i === 0;
            const page = await browser.newPage();
            const imageResponseCache = new Map<string, Buffer>();

            if (isPrimaryLocale) {
                page.on("response", async (response: HTTPResponse) => {
                    try {
                        if (response.request().resourceType() !== "image") return;
                        if (!response.ok()) return;
                        const url = response.url();
                        if (imageResponseCache.has(url)) return;
                        const buf = await response.buffer();
                        if (buf.length > 0) {
                            imageResponseCache.set(url, buf);
                        }
                    } catch {
                        // Ignore aborted/redirected image responses; CDP cache serves as fallback.
                    }
                });
            }

            try {
                console.info(`[${wikiPage.lang}] Navigating to ${wikiPage.url}`);
                await gotoWithRetry(page, wikiPage.url);

                await locateAndExpandSections(page, wikiPage);

                const html = await page.content();
                const parsed = parsePageHtml(html, wikiPage);
                writeLocaleJson(wikiPage, parsed);

                if (isPrimaryLocale) {
                    await exportImagesFromBrowserCache(page, wikiPage.url, parsed, imageResponseCache);
                }
            } catch (err) {
                await saveDebugDiagnostics(page, wikiPage.lang, err);
                throw err;
            } finally {
                await page.close().catch(() => {});
                console.info(`[${wikiPage.lang}] Page closed`);
            }
        }
    } finally {
        await browser.close().catch(() => {});
        console.info("Browser closed");
    }
}

run().catch((err) => {
    console.error("Fatal error:", err);
    process.exit(1);
});
