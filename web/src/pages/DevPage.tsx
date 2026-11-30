import React, { useEffect, useMemo, useState } from "react";
import { ITEM_DURABILITY, calcDurability } from "@shulker-studio/bedrock-resolver/durability";
import { configureMcUi } from "@shulker-studio/bedrock-ui";
import { ClassicShell } from "../components/ClassicShell";
import { CopyCode } from "../components/CopyCode";
import {
  CDN_SOURCES,
  type CdnSourceKey,
  type ResolveIndex,
  buildCdnBaseUrl,
  buildPreservedQuery,
  copyText,
  dataPathUrl,
  fetchJsonOptional,
  fetchJsonStrict,
  getResourceTexturePaths,
  iconDirFor,
  iconUrlFor,
  loadWithFallback,
  resolveDataPaths,
  resolveLegacyQuery,
  resolveUiBaseUrl,
} from "../lib/cdn";
import { useSiteSettings, useToast } from "../lib/useSite";

type DevTab = "components" | "sprites" | "tools" | "cdn";
type UiPreset = "inventory" | "chests" | "workstations" | "book" | "hud" | "text";
type ExampleTab = "icons" | "i18n" | "legacy" | "ui" | "node";

const DURABLE_ITEMS = Object.keys(ITEM_DURABILITY).sort();

export function DevPage() {
  const { settings, updateSettings } = useSiteSettings();
  const { toastMsg, showToast } = useToast();

  const [tab, setTab] = useState<DevTab>(() => {
    const h = location.hash.replace(/^#/, "");
    return (["components", "sprites", "tools", "cdn"].includes(h) ? h : "components") as DevTab;
  });

  const [meta, setMeta] = useState<any>(null);
  const [resolveMap, setResolveMap] = useState<any>(null);
  const [resolveIndex, setResolveIndex] = useState<ResolveIndex | null>(null);
  const [ready, setReady] = useState(false);

  // Component Studio state
  const [uiPreset, setUiPreset] = useState<UiPreset>("inventory");
  const [invMode, setInvMode] = useState<"survival" | "split" | "full">("survival");
  const [invFilled, setInvFilled] = useState(true);
  const [chestKind, setChestKind] = useState("single");
  const [wsKind, setWsKind] = useState("crafting");
  const [bookMode, setBookMode] = useState("edit");

  // Sprite gallery state
  const [spriteQuery, setSpriteQuery] = useState("");

  // Dev tools state
  const [resolveInput, setResolveInput] = useState("wool:14");
  const [durItem, setDurItem] = useState("diamond_pickaxe");
  const [durDamage, setDurDamage] = useState(600);
  const [durUnbreaking, setDurUnbreaking] = useState(3);
  const [exampleTab, setExampleTab] = useState<ExampleTab>("icons");

  useEffect(() => {
    let cancelled = false;
    loadWithFallback({
      repo: settings.repo,
      ref: settings.ref,
      source: settings.source,
      customBase: settings.customBase,
      loader: async (base) => {
        const m = await fetchJsonStrict<any>(`${base}/meta.json`);
        const paths = resolveDataPaths(m);
        const [rmap, locDoc, rec] = await Promise.all([
          fetchJsonOptional(dataPathUrl(base, paths.resolveMap)),
          fetchJsonOptional(dataPathUrl(base, paths.locales[settings.locale])),
          fetchJsonOptional(dataPathUrl(base, paths.recipes)),
        ]);
        return { m, paths, rmap, locDoc, rec };
      },
    })
      .then(({ base, source, result }) => {
        if (cancelled) return;
        const uiBase = resolveUiBaseUrl(settings.repo, source, settings.customBase);
        const rIdx: ResolveIndex | null = result.rmap
          ? {
              map: result.rmap,
              icons: new Set(result.rmap.icons || []),
              blocks: new Set(result.rmap.blocks || []),
              entities: new Set(result.rmap.entities || []),
            }
          : null;
        const itemNames: Record<string, string> = {};
        for (const cat of ["block", "item"]) {
          for (const entry of result.locDoc?.[cat] || []) {
            if (entry?.namespace && entry?.name) itemNames[entry.namespace] = entry.name;
          }
        }
        setMeta(result.m);
        setResolveMap(result.rmap);
        setResolveIndex(rIdx);
        configureMcUi({
          baseUrl: base,
          uiBaseUrl: uiBase,
          size: "64",
          imageDirs: result.paths.icons,
          resolveIndex: rIdx,
          effectAliases: result.rmap?.overlays?.ui?.effectAliases || {},
          effects: result.rmap?.overlays?.ui?.effects || null,
          itemNames,
          creativeItems: (result.locDoc?.item || []).map((x: any) => x.namespace).filter(Boolean),
          recipes: result.rec || null,
        });
        const ver = result.m?.bedrockVersion && result.m.bedrockVersion !== "local"
          ? `Bedrock ${result.m.bedrockVersion}`
          : settings.ref;
        updateSettings({ dataBase: base, uiBase, source, versionText: ver, dataPaths: result.paths });
        setReady(true);
      })
      .catch(console.error);
    return () => { cancelled = true; };
  }, [settings.repo, settings.ref, settings.source, settings.customBase, settings.locale]);

  const cdnOrigin = settings.uiBase || buildCdnBaseUrl(settings.repo, "data", settings.source, settings.customBase);
  const dataOrigin = settings.dataBase || buildCdnBaseUrl(settings.repo, settings.ref, settings.source, settings.customBase);
  // 当前数据分支的路径真相源：代码示例与直链一律由它推导，避免把目录布局写死在字符串里。
  const dp = settings.dataPaths ?? resolveDataPaths(null);
  const dataUrl = (rel: string) => dataPathUrl(dataOrigin, rel);

  const componentSnippet = useMemo(() => {
    let body = "";
    if (uiPreset === "inventory") {
      body = invMode === "survival"
        ? `<mc-inventory mode="survival" filled="${invFilled ? "true" : "false"}"></mc-inventory>`
        : `<mc-inventory mode="${invMode}" tab="construction"></mc-inventory>`;
    } else if (uiPreset === "chests") body = `<mc-chest kind="${chestKind}" show-inventory="true"></mc-chest>`;
    else if (uiPreset === "workstations") body = `<mc-workstation kind="${wsKind}" mode="${wsKind === "crafting" || wsKind === "furnace" ? "split" : "single"}" show-inventory="true"></mc-workstation>`;
    else if (uiPreset === "book") body = `<mc-book mode="${bookMode}"></mc-book>`;
    else if (uiPreset === "text") {
      body = `<mc-text shadow text="§l§g基岩版 §s钻石 §u紫水晶 §v树脂 §r§o斜体 §r§kHello§r §k乱码"></mc-text>\n<mc-tooltip title="§l§6传送菜单" lines="§7点击选择目的地|§a§l在线 32 人" muted="minecraft:ender_pearl"></mc-tooltip>`;
    } else body = `<mc-hud kind="full"></mc-hud>\n<mc-hud kind="effects"></mc-hud>\n<mc-tooltip title="下界合金剑" rarity="rare" lines="锋利 V|抢夺 III|耐久 III|经验修补" muted="耐久: 1711 / 2031"></mc-tooltip>`;
    return `<link rel="stylesheet" href="${dataUrl(dp.sdk.overlaysCss)}" />\n<link rel="stylesheet" href="${dataUrl(dp.sdk.uiComponentsCss ?? "sdk/ui-components.css")}" />\n<script type="module" src="${dataUrl(dp.sdk.ui)}"></script>\n\n${body}`;
  }, [uiPreset, invMode, invFilled, chestKind, wsKind, bookMode, dataUrl, dp]);

  const integrationExamples = useMemo<Record<ExampleTab, { label: string; desc: string; code: string }>>(() => ({
    icons: {
      label: "图标 & 贴图",
      desc: "按新旧 ID / 数据值自动解析 48/64/128/256px 物品、3D 方块、实体、药水及纹饰贴图直链",
      code: `import { createBedrockResolver } from "${dataUrl(dp.sdk.resolver)}";

const bedrock = await createBedrockResolver();

// 1. 标准扁平化 ID（支持 48 / 64 / 128 / 256px）
const swordUrl = bedrock.iconUrl("minecraft:diamond_sword", 0, 128);

// 2. 旧版 ID:数据值 & 药水/药箭/刷怪蛋自动解析
const redWoolUrl   = bedrock.iconUrl("wool", 14, 128);        // -> red_wool.png
const boneMealUrl  = bedrock.iconUrl("dye:15", 0, 64);        // -> bone_meal.png
const windPotion   = bedrock.iconUrl("potion:43", 0, 128);    // -> potion_wind_charged.png
const creeperEgg   = bedrock.iconUrl("spawn_egg", 33, 64);    // -> creeper_spawn_egg.png

// 3. 区分物品栏图标 / 放置态 3D 方块 / 实体渲染图
const campItem     = bedrock.iconUrl("campfire", 0, 128);                      // 物品栏 2D
const campBlock    = bedrock.iconUrl("campfire", 0, 128, { type: "block" });   // 放置态 3D
const creeperMob   = bedrock.iconUrl("creeper", 0, 256, { type: "entity" });   // 实体 3D

// 4. 查询原版材质包贴图路径（适用于基岩版表单 ActionFormData / LSE 按钮图标）
const compassTex   = bedrock.texturePath("minecraft:compass");             // "textures/items/compass_item"
const redWoolTex   = bedrock.texturePath("wool:14");                       // "textures/blocks/wool_colored_red"
const furnaceFront = bedrock.texturePath("furnace", 0, "front");           // "textures/blocks/furnace_front_off"
const furnaceTop   = bedrock.texturePath("furnace", 0, "top");             // "textures/blocks/furnace_top"
const furnaceAll   = bedrock.texturePaths("furnace");                      // { up_down, front, side }
const craftTopUrl  = bedrock.textureUrl("crafting_table", 0, "top");       // .../textures/blocks/crafting_table_top.png

// 5. 盔甲纹饰叠加层 & 附魔流光（同材质自动采用 _darker 深色色板）
const trimOverlay  = bedrock.trimUrl("netherite_chestplate", "netherite");
const glintTex     = bedrock.glintUrl();`,
    },
    i18n: {
      label: "中英文翻译 & ID",
      desc: "加载 zh_CN / zh_TW / en_US.json，通过新 ID、旧 ID 或数字 ID 一次查出中英文名与十六进制编码",
      code: `import { createBedrockResolver } from "${dataUrl(dp.sdk.resolver)}";

const BASE = "${dataOrigin}";
const [bedrock, zhCN, zhTW, enUS] = await Promise.all([
  createBedrockResolver({ baseUrl: BASE }),
  fetch(\`\${BASE}/${dp.locales.zh_CN}\`).then((r) => r.json()),
  fetch(\`\${BASE}/${dp.locales.zh_TW}\`).then((r) => r.json()),
  fetch(\`\${BASE}/${dp.locales.en_US}\`).then((r) => r.json()),
]);

// 按分类建立 namespace 与数字 ID 索引（分类：item / block / entity / effect / enchant / biome）
const indexByNs = (doc, cat) => new Map(doc[cat].map((x) => [x.namespace, x]));
const cnItems = indexByNs(zhCN, "item");
const twItems = indexByNs(zhTW, "item");
const enItems = indexByNs(enUS, "item");

// 兼容旧版输入（如 "wool:14" / "totem" / "minecraft:diamond_sword"）统一查翻译 + 数字 ID + 图标
function lookupItem(input, data = 0, size = 128) {
  const hit = bedrock.resolve(input, data, size);
  const ns = hit?.target ?? String(input).replace(/^minecraft:/, "");
  const entry = cnItems.get(ns);
  const numId = entry?.ID !== undefined ? Number(entry.ID) : null;
  return {
    namespace: \`minecraft:\${ns}\`,
    zh_CN: entry?.name ?? ns,
    zh_TW: twItems.get(ns)?.name ?? ns,
    en_US: enItems.get(ns)?.name ?? ns,
    numericId: numId,
    hex: entry?.Hex ? \`0x\${entry.Hex}\` : null,
    int16Hex: numId !== null && numId < 0 ? "0x" + (numId & 0xffff).toString(16).toUpperCase().padStart(4, "0") : null,
    iconUrl: hit?.url ?? null,
  };
}

console.log(lookupItem("wool:14"));     // { namespace: "minecraft:red_wool", zh_CN: "红色羊毛", en_US: "Red Wool", ... }
console.log(lookupItem("totem"));       // { namespace: "minecraft:totem_of_undying", zh_CN: "不死图腾", ... }
console.log(lookupItem("black_dye"));   // { namespace: "minecraft:black_dye", zh_CN: "黑色染料", ... }`,
    },
    legacy: {
      label: "新旧 ID 双向转换",
      desc: "利用 resolve-map.json 同时支持「旧版 ID:数据值 → 新扁平化 ID」与「新 ID → 反查所有旧版 ID/数据值」",
      code: `import { createBedrockResolver } from "${dataUrl(dp.sdk.resolver)}";

const bedrock = await createBedrockResolver();
const { aux = {}, aliases = {} } = bedrock.map;

// 1. 正向：旧版 ID:数据值 / 旧别名 -> 最新扁平化 Namespace
console.log(bedrock.resolve("wool", 14)?.target);       // "red_wool"
console.log(bedrock.resolve("dye", 15)?.target);        // "bone_meal"
console.log(bedrock.resolve("dye", 16)?.target);        // "black_dye"
console.log(bedrock.resolve("totem")?.target);          // "totem_of_undying"
console.log(bedrock.resolve("record_13")?.target);      // "music_disc_13"
console.log(bedrock.resolve("spawn_egg", 33)?.target);  // "creeper_spawn_egg"

// 2. 反向：从新扁平化 ID 反查对应的全部旧版 ID / 数据值
const reverseLegacy = new Map();
const push = (ns, tag) => {
  if (!reverseLegacy.has(ns)) reverseLegacy.set(ns, []);
  if (!reverseLegacy.get(ns).includes(tag)) reverseLegacy.get(ns).push(tag);
};

const auxParents = new Set(Object.keys(aux));
for (const [legacyId, dvMap] of Object.entries(aux)) {
  if (["potion", "splash_potion", "lingering_potion", "arrow", "tipped_arrow"].includes(legacyId)) continue;
  for (const [dv, target] of Object.entries(dvMap)) push(target, \`\${legacyId}:\${dv}\`);
}
for (const [alias, target] of Object.entries(aliases)) {
  if (!auxParents.has(alias) && alias !== target) push(target, alias);
}

console.log(reverseLegacy.get("red_wool"));          // ["wool:14"]
console.log(reverseLegacy.get("bone_meal"));         // ["dye:15"]
console.log(reverseLegacy.get("totem_of_undying"));  // ["totem"]
console.log(reverseLegacy.get("chipped_anvil"));     // ["anvil:4", "anvil:5", "anvil:6", "anvil:7"]`,
    },
    ui: {
      label: "耐久 & UI 组件",
      desc: "零依赖原生 Web Components（背包/箱子/11种工作台/HUD）与精确耐久条计算",
      code: `<!-- 1. 引入原版样式表与零依赖 Web Components（任意静态网页 / Vue / React 通用） -->
<link rel="stylesheet" href="${dataUrl(dp.sdk.overlaysCss)}" />
<link rel="stylesheet" href="${dataUrl(dp.sdk.uiComponentsCss ?? "sdk/ui-components.css")}" />
<script type="module" src="${dataUrl(dp.sdk.ui)}"></script>

<!-- 2. 直接像原生 HTML 标签一样使用（支持附魔流光、耐久度条、数量角标） -->
<mc-slot item="netherite_sword" enchanted="true" damage="320"></mc-slot>
<mc-slot item="wool:14" count="64"></mc-slot>
<mc-chest kind="single" show-inventory="true"></mc-chest>
<mc-workstation kind="brewing" show-inventory="true"></mc-workstation>

<!-- 3. 或者在 JS 中单独计算精确耐久度条颜色、像素宽度与耐久附魔期望 -->
<script type="module">
  import { calcDurability } from "${dataOrigin}/durability.js";
  const d = calcDurability("diamond_pickaxe", 600, { mode: "damage", unbreaking: 3 });
  // => { remaining: 961, max: 1561, percent: 62, barPixels: 8, colorHex: "#64ff00", effectiveRemaining: 3844, ... }
  console.log(d);
</script>`,
    },
    node: {
      label: "Node.js / 机器人后端",
      desc: "无需浏览器，在 Node.js 18+ / 插件服务端 / QQ & Discord 机器人中离线解析玩家背包 NBT",
      code: `// Node.js 18+ / Cloudflare Workers / 机器人服务端均可直接运行（纯 fetch + JSON，零依赖）
const BASE = "${dataOrigin}";

const [zhCN, enUS, resolveMap] = await Promise.all([
  fetch(\`\${BASE}/${dp.locales.zh_CN}\`).then((r) => r.json()),
  fetch(\`\${BASE}/${dp.locales.en_US}\`).then((r) => r.json()),
  fetch(\`\${BASE}/${dp.resolveMap}\`).then((r) => r.json()),
]);

const cnByNs = new Map(zhCN.item.map((x) => [x.namespace, x]));
const enByNs = new Map(enUS.item.map((x) => [x.namespace, x]));

/** 解析服务器插件/存档 NBT 里的物品对象 { name: "minecraft:wool", aux: 14 } */
export function resolveServerItem(rawName, auxVal = 0, size = 128) {
  const clean = String(rawName).replace(/^minecraft:/, "").toLowerCase();
  const dv = String(auxVal ?? 0);
  const canonical =
    resolveMap.aux?.[clean]?.[dv] ??
    resolveMap.aliases?.[clean] ??
    clean;

  const zh = cnByNs.get(canonical);
  const en = enByNs.get(canonical);
  return {
    input: auxVal ? \`\${clean}:\${dv}\` : clean,
    namespace: \`minecraft:\${canonical}\`,
    zh_CN: zh?.name ?? canonical,
    en_US: en?.name ?? canonical,
    numericId: zh?.ID ?? null,
    iconUrl: \`\${BASE}/icons/\${size}/\${encodeURIComponent(canonical)}.png\`,
  };
}

// 示例：把旧存档里的 minecraft:wool (aux=14) 转为中文名 + 新 ID + 图标直链
console.log(resolveServerItem("minecraft:wool", 14));
// -> { input: "wool:14", namespace: "minecraft:red_wool", zh_CN: "红色羊毛", en_US: "Red Wool", ... }`,
    },
  }), [dataOrigin, cdnOrigin]);

  const activeExample = integrationExamples[exampleTab];

  const uiAssets: string[] = resolveMap?.overlays?.ui?.assets || [];
  const filteredAssets = useMemo(() => {
    const q = spriteQuery.trim().toLowerCase();
    return q ? uiAssets.filter((a) => a.toLowerCase().includes(q)) : uiAssets;
  }, [uiAssets, spriteQuery]);

  const resolverHit = useMemo(() => resolveLegacyQuery(resolveIndex, resolveInput), [resolveIndex, resolveInput]);
  const durInfo = useMemo(() => {
    const max = (ITEM_DURABILITY as Record<string, number>)[durItem] || 100;
    const clamped = Math.min(durDamage, max);
    return calcDurability(durItem, clamped, { mode: "damage", unbreaking: durUnbreaking });
  }, [durItem, durDamage, durUnbreaking]);

  const switchTab = (next: DevTab) => {
    setTab(next);
    history.replaceState(null, "", `#${next}`);
  };

  const sideIcon = (ns: string) => (settings.dataBase ? `${settings.dataBase}/${iconDirFor(settings.dataPaths, "48")}/${ns}.png` : "");

  return (
    <ClassicShell
      activePillar="dev"
      settings={settings}
      onChangeSettings={(patch) => updateSettings(patch)}
      toastMsg={toastMsg}
    >
      <div className="mc-sidebar-layout">
        {/* Left Classic Sidebar */}
        <aside className="mc-sidebar mc-box">
          <div className="mc-sidebar-group">
            <div className="mc-sidebar-heading">开发者工具与资产</div>
            <div className="mc-sidebar-list">
              {[
                { key: "components" as DevTab, label: "原版 UI 组件库", icon: "crafting_table", badge: "10" },
                { key: "sprites" as DevTab, label: "UI 贴图素材库", icon: "painting", badge: String(uiAssets.length) },
                { key: "tools" as DevTab, label: "ID 解析 & 耐久调试", icon: "comparator", badge: "工具" },
                { key: "cdn" as DevTab, label: "CDN 镜像 & 下载", icon: "ender_chest", badge: "10 文件" },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`mc-btn mc-side-btn${tab === item.key ? " active" : ""}`}
                  onClick={() => switchTab(item.key)}
                >
                  <span className="mc-side-btn-left">
                    {sideIcon(item.icon) && <img src={sideIcon(item.icon)} alt="" />}
                    <span>{item.label}</span>
                  </span>
                  <span className="cnt">{item.badge}</span>
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Right Main Area */}
        <section className="mc-box">
          {tab === "components" && (
            <>
              <div className="mc-box-header">
                <h1 className="mc-box-title">原版基岩版 UI 组件库（sdk/ui.js）</h1>
                <span className="mc-box-sub">零依赖 · Light DOM 原生 Web Components · 发布于 data 分支</span>
              </div>

              <div className="mc-toolbar">
                {([
                  ["inventory", "背包界面"],
                  ["chests", "箱子容器 (6)"],
                  ["workstations", "工具操作台 (11)"],
                  ["book", "书与笔 / 成书"],
                  ["hud", "HUD & Tooltip"],
                  ["text", "§ 文本格式化"],
                ] as const).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    className={`mc-btn${uiPreset === k ? " active" : ""}`}
                    onClick={() => setUiPreset(k)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {uiPreset === "inventory" && (
                <div className="mc-toolbar">
                  <button type="button" className={`mc-btn sm${invMode === "survival" ? " active" : ""}`} onClick={() => setInvMode("survival")}>仅背包视图</button>
                  <button type="button" className={`mc-btn sm${invMode === "split" ? " active" : ""}`} onClick={() => setInvMode("split")}>双栏视图（配方/目录 + 背包）</button>
                  <button type="button" className={`mc-btn sm${invMode === "full" ? " active" : ""}`} onClick={() => setInvMode("full")}>全宽目录</button>
                  {invMode === "survival" && (
                    <label className="mc-check-btn" style={{ padding: "4px 8px", fontSize: 11 }}>
                      <input type="checkbox" checked={invFilled} onChange={(e) => setInvFilled(e.target.checked)} /> 填充示例物品
                    </label>
                  )}
                </div>
              )}

              {uiPreset === "chests" && (
                <div className="mc-toolbar">
                  {[["single", "单箱子"], ["double", "大箱子"], ["ender", "末影箱"], ["shulker", "潜影盒"], ["hopper", "漏斗"], ["dispenser", "发射器"]].map(([k, lbl]) => (
                    <button key={k} type="button" className={`mc-btn sm${chestKind === k ? " active" : ""}`} onClick={() => setChestKind(k)}>{lbl}</button>
                  ))}
                </div>
              )}

              {uiPreset === "workstations" && (
                <div className="mc-toolbar">
                  {[
                    ["crafting", "工作台"], ["furnace", "熔炉"], ["enchanting", "附魔台"],
                    ["grindstone", "砂轮"], ["anvil", "铁砧"], ["brewing", "酿造台"],
                    ["cartography", "制图台"], ["smithing", "锻造台"], ["beacon", "信标"],
                    ["loom", "织布机"], ["stonecutter", "切石机"],
                  ].map(([k, lbl]) => (
                    <button key={k} type="button" className={`mc-btn sm${wsKind === k ? " active" : ""}`} onClick={() => setWsKind(k)}>{lbl}</button>
                  ))}
                </div>
              )}

              {uiPreset === "book" && (
                <div className="mc-toolbar">
                  {[["edit", "编辑模式"], ["sign", "签名界面"], ["read", "阅读模式"]].map(([k, lbl]) => (
                    <button key={k} type="button" className={`mc-btn sm${bookMode === k ? " active" : ""}`} onClick={() => setBookMode(k)}>{lbl}</button>
                  ))}
                </div>
              )}

              {(uiPreset === "inventory" || uiPreset === "chests" || uiPreset === "workstations") && (
                <div className="mc-well" style={{ marginBottom: 10, padding: "6px 10px", fontSize: 11, color: "#1c1c1c" }}>
                  <strong>实时原版物品操作：</strong>
                  左键拾取 / 合并 / 装入收纳袋 · <strong>双击</strong>聚拢同类 · <strong>右键</strong>分半 / 放 1 个 / 取出收纳袋 · <strong>左/右按住拖拽</strong>平分或逐格摆放 · <strong>长按</strong>分堆 · <strong>Shift+左键</strong>快速转移 · 悬停收纳袋<strong>滚轮</strong>切换选中物品（<code>Esc</code> 放回）
                </div>
              )}

              <div className="mc-well-dark" style={{ overflowX: "auto", minHeight: 220, display: "flex", flexWrap: "wrap", gap: 18, alignItems: "flex-start" }}>
                {!ready ? (
                  <div style={{ padding: 24 }}>正在加载组件素材...</div>
                ) : uiPreset === "inventory" ? (
                  invMode === "survival" ? (
                    <mc-inventory key={`survival-${invFilled}`} mode="survival" filled={invFilled ? "true" : "false"} />
                  ) : (
                    <mc-inventory key={invMode} mode={invMode} tab="construction" />
                  )
                ) : uiPreset === "chests" ? (
                  <mc-chest key={chestKind} kind={chestKind} />
                ) : uiPreset === "workstations" ? (
                  <mc-workstation key={wsKind} kind={wsKind} mode={wsKind === "crafting" || wsKind === "furnace" ? "split" : "single"} />
                ) : uiPreset === "book" ? (
                  <mc-book key={bookMode} mode={bookMode} />
                ) : uiPreset === "text" ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <mc-text shadow text="§l§g基岩版 §s钻石 §u紫水晶 §v树脂 §r§o斜体 §r§kHello§r §k乱码" style={{ fontSize: 16 }} />
                      <a className="mc-btn sm primary" href={`./text.html${buildPreservedQuery()}`}>
                        打开完整「文本颜色代码」工坊 →
                      </a>
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "flex-start" }}>
                      <mc-tooltip title="§l§6传送菜单" lines="§7点击选择目的地|§a§l在线 32 人" muted="minecraft:ender_pearl" />
                      <div className="mc-form-btn" style={{ width: 220 }}>
                        <mc-text text={"§l§6传送菜单\n§7点击选择目的地"} />
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <mc-hud kind="full" />
                    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                      <mc-tooltip title="下界合金剑" rarity="rare" lines="锋利 V|抢夺 III|耐久 III|经验修补" muted="耐久: 1711 / 2031" />
                      <mc-hud kind="effects" />
                    </div>
                  </>
                )}
              </div>

              <div className="mc-sec-title">
                <span>纯 HTML 引用代码（直接粘贴到任意网页即可渲染）</span>
                <button type="button" className="mc-btn sm primary" onClick={() => copyText(componentSnippet, showToast)}>
                  复制 HTML 代码
                </button>
              </div>
              <pre
                className="mc-code mc-copy"
                title="点击复制 HTML 代码"
                onClick={() => copyText(componentSnippet, showToast)}
              >
                {componentSnippet}
              </pre>
            </>
          )}

          {tab === "sprites" && (
            <>
              <div className="mc-box-header">
                <h1 className="mc-box-title">原版 UI 贴图素材库（overlays/ui/）</h1>
                <span className="mc-box-sub">共 {filteredAssets.length} 张 PNG，点击卡片复制直链</span>
              </div>

              <div className="mc-toolbar">
                <input
                  type="search"
                  className="mc-input mc-search-grow"
                  value={spriteQuery}
                  onChange={(e) => setSpriteQuery(e.target.value)}
                  placeholder="过滤 UI 贴图名称（如 heart, slot, arrow, beacon, book, tab）..."
                />
              </div>

              <div className="mc-ui-asset-grid">
                {filteredAssets.map((name) => {
                  const u = `${cdnOrigin}/overlays/ui/${encodeURIComponent(name)}.png`;
                  return (
                    <div key={name} className="mc-ui-asset-card" onClick={() => copyText(u, showToast)} title="点击复制直链">
                      <img loading="lazy" src={u} alt={name} />
                      <span style={{ wordBreak: "break-all" }}>{name}.png</span>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {tab === "tools" && (
            <>
              <div className="mc-box-header">
                <h1 className="mc-box-title">ID 解析器 &amp; 耐久度计算调试台</h1>
                <span className="mc-box-sub">实时验证 resolver.js 与 durability.js 输出</span>
              </div>

              <div className="mc-sec-title" style={{ marginTop: 0 }}>
                <span>1. 旧版 ID / 数据值实时解析（resolver.js）</span>
                <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
                  {["wool:14", "potion:43", "planks:1", "dye:15", "spawn_egg:33", "grass"].map((ex) => (
                    <button key={ex} type="button" className="mc-btn sm" onClick={() => setResolveInput(ex)}>{ex}</button>
                  ))}
                </div>
              </div>

              <div className="mc-well" style={{ marginBottom: 16 }}>
                <div className="mc-toolbar" style={{ marginBottom: 10 }}>
                  <input
                    type="text"
                    className="mc-input mc-search-grow"
                    value={resolveInput}
                    onChange={(e) => setResolveInput(e.target.value)}
                    placeholder="输入旧版 ID 或 ID:数据值，如 minecraft:wool:14 / potion:43"
                  />
                </div>
                {resolverHit && settings.dataBase ? (() => {
                  const resUrl = iconUrlFor(settings.dataBase, meta, resolveIndex, resolverHit.category, resolverHit.target, "128");
                  const texFaces = getResourceTexturePaths(resolveIndex, resolverHit.target);
                  return (
                    <div className="mc-resolve-banner" style={{ marginBottom: 0 }}>
                      <img
                        src={resUrl}
                        alt={resolverHit.target}
                        className="mc-copy-icon"
                        title="点击复制 128px 直链"
                        onClick={() => copyText(resUrl, showToast)}
                      />
                      <div style={{ flex: 1 }}>
                        <div><strong>命中规则</strong>：{resolverHit.via}</div>
                        <div style={{ marginTop: 4, display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                          <span>规范图标 ID：</span>
                          <CopyCode value={resolverHit.target} onToast={showToast} />
                          <span>· 分类：</span>
                          <CopyCode value={resolverHit.category} onToast={showToast} />
                        </div>
                        {texFaces.length > 0 && (
                          <div style={{ marginTop: 4, display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                            <span>材质包路径：</span>
                            {texFaces.map((fc) => (
                              <span key={fc.key} style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                                {fc.label && <span style={{ fontSize: 11, color: "#444" }}>{fc.label}</span>}
                                <CopyCode value={fc.path} onToast={showToast} />
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        className="mc-btn primary sm"
                        onClick={() => copyText(resUrl, showToast)}
                      >
                        复制 128px 直链
                      </button>
                    </div>
                  );
                })() : (
                  <div style={{ fontSize: 12 }}>未命中旧版映射（或可直接按原 Namespace 访问图标）。</div>
                )}
              </div>

              <div className="mc-sec-title"><span>2. 物品耐久度计算器（durability.js）</span></div>
              <div className="mc-well">
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginBottom: 12 }}>
                  <select
                    className="mc-select"
                    value={durItem}
                    onChange={(e) => {
                      const next = e.target.value;
                      setDurItem(next);
                      const max = (ITEM_DURABILITY as Record<string, number>)[next] || 100;
                      setDurDamage(Math.round(max * 0.4));
                    }}
                  >
                    {DURABLE_ITEMS.map((id) => (
                      <option key={id} value={id}>
                        {id} (max: {(ITEM_DURABILITY as Record<string, number>)[id]})
                      </option>
                    ))}
                  </select>

                  <select className="mc-select" value={durUnbreaking} onChange={(e) => setDurUnbreaking(Number(e.target.value))}>
                    <option value={0}>无耐久附魔</option>
                    <option value={1}>耐久 I</option>
                    <option value={2}>耐久 II</option>
                    <option value={3}>耐久 III</option>
                  </select>
                </div>

                {durInfo && settings.dataBase && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center" }}>
                    <span className="mc-slot" style={{ ["--mc-slot-size" as any]: "68px" }}>
                      <span
                        className="mc-icon"
                        style={{
                          ["--mc-size" as any]: "54px",
                          ["--mc-icon" as any]: `url('${settings.dataBase}/${iconDirFor(settings.dataPaths, "128")}/${durItem}.png')`,
                        }}
                      >
                        <img src={`${settings.dataBase}/${iconDirFor(settings.dataPaths, "128")}/${durItem}.png`} alt={durItem} />
                        {durInfo.showBar && (
                          <span
                            className="mc-durability"
                            style={{
                              ["--mc-durability-pct" as any]: durInfo.cssVars["--mc-durability-pct"],
                              ["--mc-durability-color" as any]: durInfo.cssVars["--mc-durability-color"],
                            }}
                          />
                        )}
                      </span>
                    </span>

                    <div style={{ flex: 1, minWidth: 220, fontSize: 12 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                        <span>损耗 Damage:</span>
                        <input
                          type="range"
                          min={0}
                          max={durInfo.max}
                          value={Math.min(durDamage, durInfo.max)}
                          onChange={(e) => setDurDamage(Number(e.target.value))}
                          style={{ flex: 1, accentColor: "#3c8527" }}
                        />
                        <code>{durInfo.damage} / {durInfo.max}</code>
                      </div>
                      <div>
                        剩余耐久：<code>{durInfo.remaining}</code> ({durInfo.percent}%) · 耐久条像素：<code>{durInfo.barPixels}/13px</code> · 颜色：
                        <span style={{ display: "inline-block", width: 11, height: 11, background: durInfo.colorHex, border: "1px solid #000", verticalAlign: "middle", margin: "0 4px" }} />
                        <CopyCode value={durInfo.colorHex} onToast={showToast} />
                      </div>
                      <div style={{ marginTop: 4 }}>
                        期望有效剩余：<code>~{durInfo.effectiveRemaining}</code> / <code>~{durInfo.effectiveMax}</code> 次
                      </div>
                    </div>
                  </div>
                )}

                {durInfo && (
                  <pre
                    className="mc-code mc-copy"
                    style={{ marginTop: 12, marginBottom: 0 }}
                    title="点击复制耐久条 HTML"
                    onClick={() => copyText(`<span class="mc-durability" style="${durInfo.cssStyle}"></span>`, showToast)}
                  >
                    {`<span class="mc-durability" style="${durInfo.cssStyle}"></span>`}
                  </pre>
                )}
              </div>
            </>
          )}

          {tab === "cdn" && (
            <>
              <div className="mc-box-header">
                <h1 className="mc-box-title">CDN 镜像与核心文件下载</h1>
                <span className="mc-box-sub">当前数据分支：{settings.ref}</span>
              </div>

              <div className="mc-sec-title" style={{ marginTop: 0 }}><span>1. 核心数据与脚本直链（点击文件名复制直链，↗ 打开文件）</span></div>
              <div className="mc-chip-grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(185px, 1fr))", marginBottom: 16 }}>
                {[
                  [dp.locales.zh_CN, dataOrigin],
                  [dp.locales.zh_TW, dataOrigin],
                  [dp.locales.en_US, dataOrigin],
                  ["meta.json", dataOrigin],
                  [dp.resolveMap, dataOrigin],
                  [dp.recipes, dataOrigin],
                  [dp.sdk.resolver, dataOrigin],
                  [dp.sdk.durability, dataOrigin],
                  [dp.sdk.overlaysCss, dataOrigin],
                  [dp.sdk.uiComponentsCss ?? "sdk/ui-components.css", dataOrigin],
                  [dp.sdk.ui, dataOrigin],
                ].map(([file, origin]) => {
                  const fileUrl = `${origin}/${file}`;
                  return (
                    <div key={file} style={{ display: "flex", gap: 3 }}>
                      <button
                        type="button"
                        className="mc-btn"
                        style={{ flex: 1, minWidth: 0, justifyContent: "flex-start" }}
                        title={`点击复制 ${fileUrl}`}
                        onClick={() => copyText(fileUrl, showToast)}
                      >
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{file}</span>
                      </button>
                      <a
                        className="mc-btn sm"
                        href={fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`新标签页打开 ${file}`}
                      >
                        ↗
                      </a>
                    </div>
                  );
                })}
              </div>

              <div className="mc-sec-title"><span>2. 6 条 CDN 镜像线路（点击地址直接复制）</span></div>
              <div className="mc-table-wrap" style={{ marginBottom: 16 }}>
                <table className="mc-table" style={{ fontSize: 12 }}>
                  <thead>
                    <tr>
                      <th>线路</th>
                      <th>根地址（点击复制）</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(Object.keys(CDN_SOURCES) as CdnSourceKey[]).map((k) => {
                      const url = CDN_SOURCES[k].build(settings.repo, settings.ref);
                      return (
                        <tr key={k}>
                          <td><strong>{CDN_SOURCES[k].label}</strong></td>
                          <td style={{ wordBreak: "break-all" }}>
                            <CopyCode value={url} onToast={showToast} title="点击复制 CDN 根地址" />
                          </td>
                          <td>
                            <button type="button" className="mc-btn sm" onClick={() => copyText(url, showToast)}>
                              复制地址
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mc-sec-title">
                <span>3. 前端与服务端接入示例（点击代码块直接复制）</span>
                <button
                  type="button"
                  className="mc-btn sm primary"
                  onClick={() => copyText(activeExample.code, showToast)}
                >
                  复制当前示例
                </button>
              </div>
              <div className="mc-toolbar" style={{ marginBottom: 8 }}>
                {(["icons", "i18n", "legacy", "ui", "node"] as ExampleTab[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={`mc-btn sm${exampleTab === k ? " active" : ""}`}
                    onClick={() => setExampleTab(k)}
                  >
                    {integrationExamples[k].label}
                  </button>
                ))}
              </div>
              <div style={{ fontSize: 12, color: "#4a4a4a", marginBottom: 6 }}>
                {activeExample.desc}
              </div>
              <pre
                className="mc-code mc-copy"
                title="点击复制示例代码"
                onClick={() => copyText(activeExample.code, showToast)}
              >
                {activeExample.code}
              </pre>
            </>
          )}
        </section>
      </div>
    </ClassicShell>
  );
}
