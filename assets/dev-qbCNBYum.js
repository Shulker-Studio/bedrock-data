import{C as e,S as t,_ as n,a as r,b as i,f as a,i as o,n as s,o as c,p as l,r as u,t as ee,u as d,v as te,x as f,y as ne}from"./useSite-CyklGCF8.js";import{a as p,i as m,o as h,t as g}from"./CopyCode-DTb6qfgO.js";var _=f(),v=e(t(),1),y=o(),re=Object.keys(p).sort();function b(){let{settings:e,updateSettings:t}=ee(),{toastMsg:o,showToast:f}=s(),[_,b]=(0,v.useState)(()=>{let e=location.hash.replace(/^#/,``);return[`components`,`sprites`,`tools`,`cdn`].includes(e)?e:`components`}),[ie,ae]=(0,v.useState)(null),[x,S]=(0,v.useState)(null),[C,w]=(0,v.useState)(null),[T,oe]=(0,v.useState)(!1),[E,se]=(0,v.useState)(`inventory`),[D,O]=(0,v.useState)(`survival`),[k,A]=(0,v.useState)(`single`),[j,M]=(0,v.useState)(`crafting`),[N,P]=(0,v.useState)(`edit`),[F,I]=(0,v.useState)(``),[L,R]=(0,v.useState)(`wool:14`),[z,ce]=(0,v.useState)(`diamond_pickaxe`),[B,V]=(0,v.useState)(600),[H,le]=(0,v.useState)(3),[U,ue]=(0,v.useState)(`icons`);(0,v.useEffect)(()=>{let n=!1;return te({repo:e.repo,ref:e.ref,source:e.source,customBase:e.customBase,loader:async t=>{let[n,r,i,o]=await Promise.all([l(`${t}/meta.json`),a(`${t}/resolve-map.json`),a(`${t}/${e.locale}.json`),a(`${t}/recipes.json`)]);return{m:n,rmap:r,locDoc:i,rec:o}}}).then(({base:r,source:a,result:o})=>{if(n)return;let s=i(e.repo,a,e.customBase),c=o.rmap?{map:o.rmap,icons:new Set(o.rmap.icons||[]),blocks:new Set(o.rmap.blocks||[]),entities:new Set(o.rmap.entities||[])}:null,l={};for(let e of[`block`,`item`])for(let t of o.locDoc?.[e]||[])t?.namespace&&t?.name&&(l[t.namespace]=t.name);ae(o.m),S(o.rmap),w(c),m({baseUrl:r,uiBaseUrl:s,size:`64`,imageDirs:o.m?.imageDirs,resolveIndex:c,effectAliases:o.rmap?.overlays?.ui?.effectAliases||{},effects:o.rmap?.overlays?.ui?.effects||null,itemNames:l,creativeItems:(o.locDoc?.item||[]).map(e=>e.namespace).filter(Boolean),recipes:o.rec||null});let u=o.m?.bedrockVersion&&o.m.bedrockVersion!==`local`?`Bedrock ${o.m.bedrockVersion}`:e.ref;t({dataBase:r,uiBase:s,source:a,versionText:u}),oe(!0)}).catch(console.error),()=>{n=!0}},[e.repo,e.ref,e.source,e.customBase,e.locale]);let W=e.uiBase||c(e.repo,`data`,e.source,e.customBase),G=e.dataBase||c(e.repo,e.ref,e.source,e.customBase),K=(0,v.useMemo)(()=>{let e=``;return e=E===`inventory`?D===`survival`?`<mc-inventory mode="survival" filled="true"></mc-inventory>`:`<mc-inventory mode="${D}" tab="construction"></mc-inventory>`:E===`chests`?`<mc-chest kind="${k}" show-inventory="true"></mc-chest>`:E===`workstations`?`<mc-workstation kind="${j}" mode="${j===`crafting`||j===`furnace`?`split`:`single`}" show-inventory="true"></mc-workstation>`:E===`book`?`<mc-book mode="${N}"></mc-book>`:`<mc-hud kind="full"></mc-hud>
<mc-hud kind="effects"></mc-hud>
<mc-tooltip title="下界合金剑" rarity="rare" lines="锋利 V|抢夺 III|耐久 III|经验修补" muted="耐久: 1711 / 2031"></mc-tooltip>`,`<link rel="stylesheet" href="${W}/mc-overlays.css" />\n<script type="module" src="${W}/mc-ui.js"><\/script>\n\n${e}`},[E,D,k,j,N,W]),q=(0,v.useMemo)(()=>({icons:{label:`图标 & 贴图`,desc:`按新旧 ID / 数据值自动解析 48/64/128/256px 物品、3D 方块、实体、药水及纹饰贴图直链`,code:`import { createBedrockResolver } from "${G}/resolver.js";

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

// 4. 盔甲纹饰叠加层 & 附魔流光（同材质自动采用 _darker 深色色板）
const trimOverlay  = bedrock.trimUrl("netherite_chestplate", "netherite");
const glintTex     = bedrock.glintUrl();`},i18n:{label:`中英文翻译 & ID`,desc:`加载 zh_CN / zh_TW / en_US.json，通过新 ID、旧 ID 或数字 ID 一次查出中英文名与十六进制编码`,code:`import { createBedrockResolver } from "${G}/resolver.js";

const BASE = "${G}";
const [bedrock, zhCN, zhTW, enUS] = await Promise.all([
  createBedrockResolver({ baseUrl: BASE }),
  fetch(\`\${BASE}/zh_CN.json\`).then((r) => r.json()),
  fetch(\`\${BASE}/zh_TW.json\`).then((r) => r.json()),
  fetch(\`\${BASE}/en_US.json\`).then((r) => r.json()),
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
console.log(lookupItem("black_dye"));   // { namespace: "minecraft:black_dye", zh_CN: "黑色染料", ... }`},legacy:{label:`新旧 ID 双向转换`,desc:`利用 resolve-map.json 同时支持「旧版 ID:数据值 → 新扁平化 ID」与「新 ID → 反查所有旧版 ID/数据值」`,code:`import { createBedrockResolver } from "${G}/resolver.js";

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
console.log(reverseLegacy.get("chipped_anvil"));     // ["anvil:4", "anvil:5", "anvil:6", "anvil:7"]`},ui:{label:`耐久 & UI 组件`,desc:`零依赖原生 Web Components（背包/箱子/11种工作台/HUD）与精确耐久条计算`,code:`<!-- 1. 引入原版样式表与零依赖 Web Components（任意静态网页 / Vue / React 通用） -->
<link rel="stylesheet" href="${W}/mc-overlays.css" />
<script type="module" src="${W}/mc-ui.js"><\/script>

<!-- 2. 直接像原生 HTML 标签一样使用（支持附魔流光、耐久度条、数量角标） -->
<mc-slot item="netherite_sword" enchanted="true" damage="320"></mc-slot>
<mc-slot item="wool:14" count="64"></mc-slot>
<mc-chest kind="single" show-inventory="true"></mc-chest>
<mc-workstation kind="brewing" show-inventory="true"></mc-workstation>

<!-- 3. 或者在 JS 中单独计算精确耐久度条颜色、像素宽度与耐久附魔期望 -->
<script type="module">
  import { calcDurability } from "${G}/durability.js";
  const d = calcDurability("diamond_pickaxe", 600, { mode: "damage", unbreaking: 3 });
  // => { remaining: 961, max: 1561, percent: 62, barPixels: 8, colorHex: "#64ff00", effectiveRemaining: 3844, ... }
  console.log(d);
<\/script>`},node:{label:`Node.js / 机器人后端`,desc:`无需浏览器，在 Node.js 18+ / 插件服务端 / QQ & Discord 机器人中离线解析玩家背包 NBT`,code:`// Node.js 18+ / Cloudflare Workers / 机器人服务端均可直接运行（纯 fetch + JSON，零依赖）
const BASE = "${G}";

const [zhCN, enUS, resolveMap] = await Promise.all([
  fetch(\`\${BASE}/zh_CN.json\`).then((r) => r.json()),
  fetch(\`\${BASE}/en_US.json\`).then((r) => r.json()),
  fetch(\`\${BASE}/resolve-map.json\`).then((r) => r.json()),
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
    iconUrl: \`\${BASE}/images_\${size}/\${encodeURIComponent(canonical)}.png\`,
  };
}

// 示例：把旧存档里的 minecraft:wool (aux=14) 转为中文名 + 新 ID + 图标直链
console.log(resolveServerItem("minecraft:wool", 14));
// -> { input: "wool:14", namespace: "minecraft:red_wool", zh_CN: "红色羊毛", en_US: "Red Wool", ... }`}}),[G,W]),J=q[U],Y=x?.overlays?.ui?.assets||[],X=(0,v.useMemo)(()=>{let e=F.trim().toLowerCase();return e?Y.filter(t=>t.toLowerCase().includes(e)):Y},[Y,F]),Z=(0,v.useMemo)(()=>ne(C,L),[C,L]),Q=(0,v.useMemo)(()=>{let e=p[z]||100;return h(z,Math.min(B,e),{mode:`damage`,unbreaking:H})},[z,B,H]),de=e=>{b(e),history.replaceState(null,``,`#${e}`)},$=t=>e.dataBase?`${e.dataBase}/images_48/${t}.png`:``;return(0,y.jsx)(u,{activePillar:`dev`,settings:e,onChangeSettings:e=>t(e),toastMsg:o,children:(0,y.jsxs)(`div`,{className:`mc-sidebar-layout`,children:[(0,y.jsx)(`aside`,{className:`mc-sidebar mc-box`,children:(0,y.jsxs)(`div`,{className:`mc-sidebar-group`,children:[(0,y.jsx)(`div`,{className:`mc-sidebar-heading`,children:`开发者工具与资产`}),(0,y.jsx)(`div`,{className:`mc-sidebar-list`,children:[{key:`components`,label:`原版 UI 组件库`,icon:`crafting_table`,badge:`9`},{key:`sprites`,label:`UI 贴图素材库`,icon:`painting`,badge:String(Y.length)},{key:`tools`,label:`ID 解析 & 耐久调试`,icon:`comparator`,badge:`工具`},{key:`cdn`,label:`CDN 镜像 & 下载`,icon:`ender_chest`,badge:`10 文件`}].map(e=>(0,y.jsxs)(`button`,{type:`button`,className:`mc-btn mc-side-btn${_===e.key?` active`:``}`,onClick:()=>de(e.key),children:[(0,y.jsxs)(`span`,{className:`mc-side-btn-left`,children:[$(e.icon)&&(0,y.jsx)(`img`,{src:$(e.icon),alt:``}),(0,y.jsx)(`span`,{children:e.label})]}),(0,y.jsx)(`span`,{className:`cnt`,children:e.badge})]},e.key))})]})}),(0,y.jsxs)(`section`,{className:`mc-box`,children:[_===`components`&&(0,y.jsxs)(y.Fragment,{children:[(0,y.jsxs)(`div`,{className:`mc-box-header`,children:[(0,y.jsx)(`h1`,{className:`mc-box-title`,children:`原版基岩版 UI 组件库（mc-ui.js）`}),(0,y.jsx)(`span`,{className:`mc-box-sub`,children:`零依赖 · Light DOM 原生 Web Components · 发布于 data 分支`})]}),(0,y.jsx)(`div`,{className:`mc-toolbar`,children:[[`inventory`,`背包界面`],[`chests`,`箱子容器 (6)`],[`workstations`,`工具操作台 (11)`],[`book`,`书与笔 / 成书`],[`hud`,`HUD & Tooltip`]].map(([e,t])=>(0,y.jsx)(`button`,{type:`button`,className:`mc-btn${E===e?` active`:``}`,onClick:()=>se(e),children:t},e))}),E===`inventory`&&(0,y.jsxs)(`div`,{className:`mc-toolbar`,children:[(0,y.jsx)(`button`,{type:`button`,className:`mc-btn sm${D===`survival`?` active`:``}`,onClick:()=>O(`survival`),children:`仅背包视图`}),(0,y.jsx)(`button`,{type:`button`,className:`mc-btn sm${D===`split`?` active`:``}`,onClick:()=>O(`split`),children:`双栏视图（配方/目录 + 背包）`}),(0,y.jsx)(`button`,{type:`button`,className:`mc-btn sm${D===`full`?` active`:``}`,onClick:()=>O(`full`),children:`全宽目录`})]}),E===`chests`&&(0,y.jsx)(`div`,{className:`mc-toolbar`,children:[[`single`,`单箱子`],[`double`,`大箱子`],[`ender`,`末影箱`],[`shulker`,`潜影盒`],[`hopper`,`漏斗`],[`dispenser`,`发射器`]].map(([e,t])=>(0,y.jsx)(`button`,{type:`button`,className:`mc-btn sm${k===e?` active`:``}`,onClick:()=>A(e),children:t},e))}),E===`workstations`&&(0,y.jsx)(`div`,{className:`mc-toolbar`,children:[[`crafting`,`工作台`],[`furnace`,`熔炉`],[`enchanting`,`附魔台`],[`grindstone`,`砂轮`],[`anvil`,`铁砧`],[`brewing`,`酿造台`],[`cartography`,`制图台`],[`smithing`,`锻造台`],[`beacon`,`信标`],[`loom`,`织布机`],[`stonecutter`,`切石机`]].map(([e,t])=>(0,y.jsx)(`button`,{type:`button`,className:`mc-btn sm${j===e?` active`:``}`,onClick:()=>M(e),children:t},e))}),E===`book`&&(0,y.jsx)(`div`,{className:`mc-toolbar`,children:[[`edit`,`编辑模式`],[`sign`,`签名界面`],[`read`,`阅读模式`]].map(([e,t])=>(0,y.jsx)(`button`,{type:`button`,className:`mc-btn sm${N===e?` active`:``}`,onClick:()=>P(e),children:t},e))}),(E===`inventory`||E===`chests`||E===`workstations`)&&(0,y.jsxs)(`div`,{className:`mc-well`,style:{marginBottom:10,padding:`6px 10px`,fontSize:11,color:`#1c1c1c`},children:[(0,y.jsx)(`strong`,{children:`实时原版物品操作：`}),`左键拾取 / 合并 / 装入收纳袋 · `,(0,y.jsx)(`strong`,{children:`双击`}),`聚拢同类 · `,(0,y.jsx)(`strong`,{children:`右键`}),`分半 / 放 1 个 / 取出收纳袋 · `,(0,y.jsx)(`strong`,{children:`左/右按住拖拽`}),`平分或逐格摆放 · `,(0,y.jsx)(`strong`,{children:`长按`}),`分堆 · `,(0,y.jsx)(`strong`,{children:`Shift+左键`}),`快速转移 · 悬停收纳袋`,(0,y.jsx)(`strong`,{children:`滚轮`}),`切换选中物品（`,(0,y.jsx)(`code`,{children:`Esc`}),` 放回）`]}),(0,y.jsx)(`div`,{className:`mc-well-dark`,style:{overflowX:`auto`,minHeight:220,display:`flex`,flexWrap:`wrap`,gap:18,alignItems:`flex-start`},children:T?E===`inventory`?D===`survival`?(0,y.jsxs)(y.Fragment,{children:[(0,y.jsx)(`mc-inventory`,{mode:`survival`,filled:`true`}),(0,y.jsx)(`mc-inventory`,{mode:`survival`,filled:`false`})]}):(0,y.jsx)(`mc-inventory`,{mode:D,tab:`construction`},D):E===`chests`?(0,y.jsx)(`mc-chest`,{kind:k},k):E===`workstations`?(0,y.jsx)(`mc-workstation`,{kind:j,mode:j===`crafting`||j===`furnace`?`split`:`single`},j):E===`book`?(0,y.jsx)(`mc-book`,{mode:N},N):(0,y.jsxs)(y.Fragment,{children:[(0,y.jsx)(`mc-hud`,{kind:`full`}),(0,y.jsxs)(`div`,{style:{display:`flex`,flexDirection:`column`,gap:12},children:[(0,y.jsx)(`mc-tooltip`,{title:`下界合金剑`,rarity:`rare`,lines:`锋利 V|抢夺 III|耐久 III|经验修补`,muted:`耐久: 1711 / 2031`}),(0,y.jsx)(`mc-hud`,{kind:`effects`})]})]}):(0,y.jsx)(`div`,{style:{padding:24},children:`正在加载组件素材...`})}),(0,y.jsxs)(`div`,{className:`mc-sec-title`,children:[(0,y.jsx)(`span`,{children:`纯 HTML 引用代码（直接粘贴到任意网页即可渲染）`}),(0,y.jsx)(`button`,{type:`button`,className:`mc-btn sm primary`,onClick:()=>d(K,f),children:`复制 HTML 代码`})]}),(0,y.jsx)(`pre`,{className:`mc-code mc-copy`,title:`点击复制 HTML 代码`,onClick:()=>d(K,f),children:K})]}),_===`sprites`&&(0,y.jsxs)(y.Fragment,{children:[(0,y.jsxs)(`div`,{className:`mc-box-header`,children:[(0,y.jsx)(`h1`,{className:`mc-box-title`,children:`原版 UI 贴图素材库（overlays/ui/）`}),(0,y.jsxs)(`span`,{className:`mc-box-sub`,children:[`共 `,X.length,` 张 PNG，点击卡片复制直链`]})]}),(0,y.jsx)(`div`,{className:`mc-toolbar`,children:(0,y.jsx)(`input`,{type:`search`,className:`mc-input mc-search-grow`,value:F,onChange:e=>I(e.target.value),placeholder:`过滤 UI 贴图名称（如 heart, slot, arrow, beacon, book, tab）...`})}),(0,y.jsx)(`div`,{className:`mc-ui-asset-grid`,children:X.map(e=>{let t=`${W}/overlays/ui/${encodeURIComponent(e)}.png`;return(0,y.jsxs)(`div`,{className:`mc-ui-asset-card`,onClick:()=>d(t,f),title:`点击复制直链`,children:[(0,y.jsx)(`img`,{loading:`lazy`,src:t,alt:e}),(0,y.jsxs)(`span`,{style:{wordBreak:`break-all`},children:[e,`.png`]})]},e)})})]}),_===`tools`&&(0,y.jsxs)(y.Fragment,{children:[(0,y.jsxs)(`div`,{className:`mc-box-header`,children:[(0,y.jsx)(`h1`,{className:`mc-box-title`,children:`ID 解析器 & 耐久度计算调试台`}),(0,y.jsx)(`span`,{className:`mc-box-sub`,children:`实时验证 resolver.js 与 durability.js 输出`})]}),(0,y.jsxs)(`div`,{className:`mc-sec-title`,style:{marginTop:0},children:[(0,y.jsx)(`span`,{children:`1. 旧版 ID / 数据值实时解析（resolver.js）`}),(0,y.jsx)(`div`,{style:{display:`flex`,gap:5,flexWrap:`wrap`},children:[`wool:14`,`potion:43`,`planks:1`,`dye:15`,`spawn_egg:33`,`grass`].map(e=>(0,y.jsx)(`button`,{type:`button`,className:`mc-btn sm`,onClick:()=>R(e),children:e},e))})]}),(0,y.jsxs)(`div`,{className:`mc-well`,style:{marginBottom:16},children:[(0,y.jsx)(`div`,{className:`mc-toolbar`,style:{marginBottom:10},children:(0,y.jsx)(`input`,{type:`text`,className:`mc-input mc-search-grow`,value:L,onChange:e=>R(e.target.value),placeholder:`输入旧版 ID 或 ID:数据值，如 minecraft:wool:14 / potion:43`})}),Z&&e.dataBase?(()=>{let t=n(e.dataBase,ie,C,Z.category,Z.target,`128`);return(0,y.jsxs)(`div`,{className:`mc-resolve-banner`,style:{marginBottom:0},children:[(0,y.jsx)(`img`,{src:t,alt:Z.target,className:`mc-copy-icon`,title:`点击复制 128px 直链`,onClick:()=>d(t,f)}),(0,y.jsxs)(`div`,{style:{flex:1},children:[(0,y.jsxs)(`div`,{children:[(0,y.jsx)(`strong`,{children:`命中规则`}),`：`,Z.via]}),(0,y.jsxs)(`div`,{style:{marginTop:4,display:`flex`,flexWrap:`wrap`,gap:6,alignItems:`center`},children:[(0,y.jsx)(`span`,{children:`规范图标 ID：`}),(0,y.jsx)(g,{value:Z.target,onToast:f}),(0,y.jsx)(`span`,{children:`· 分类：`}),(0,y.jsx)(g,{value:Z.category,onToast:f})]})]}),(0,y.jsx)(`button`,{type:`button`,className:`mc-btn primary sm`,onClick:()=>d(t,f),children:`复制 128px 直链`})]})})():(0,y.jsx)(`div`,{style:{fontSize:12},children:`未命中旧版映射（或可直接按原 Namespace 访问图标）。`})]}),(0,y.jsx)(`div`,{className:`mc-sec-title`,children:(0,y.jsx)(`span`,{children:`2. 物品耐久度计算器（durability.js）`})}),(0,y.jsxs)(`div`,{className:`mc-well`,children:[(0,y.jsxs)(`div`,{style:{display:`flex`,flexWrap:`wrap`,gap:10,alignItems:`center`,marginBottom:12},children:[(0,y.jsx)(`select`,{className:`mc-select`,value:z,onChange:e=>{let t=e.target.value;ce(t);let n=p[t]||100;V(Math.round(n*.4))},children:re.map(e=>(0,y.jsxs)(`option`,{value:e,children:[e,` (max: `,p[e],`)`]},e))}),(0,y.jsxs)(`select`,{className:`mc-select`,value:H,onChange:e=>le(Number(e.target.value)),children:[(0,y.jsx)(`option`,{value:0,children:`无耐久附魔`}),(0,y.jsx)(`option`,{value:1,children:`耐久 I`}),(0,y.jsx)(`option`,{value:2,children:`耐久 II`}),(0,y.jsx)(`option`,{value:3,children:`耐久 III`})]})]}),Q&&e.dataBase&&(0,y.jsxs)(`div`,{style:{display:`flex`,flexWrap:`wrap`,gap:16,alignItems:`center`},children:[(0,y.jsx)(`span`,{className:`mc-slot`,style:{"--mc-slot-size":`68px`},children:(0,y.jsxs)(`span`,{className:`mc-icon`,style:{"--mc-size":`54px`,"--mc-icon":`url('${e.dataBase}/images_128/${z}.png')`},children:[(0,y.jsx)(`img`,{src:`${e.dataBase}/images_128/${z}.png`,alt:z}),Q.showBar&&(0,y.jsx)(`span`,{className:`mc-durability`,style:{"--mc-durability-pct":Q.cssVars[`--mc-durability-pct`],"--mc-durability-color":Q.cssVars[`--mc-durability-color`]}})]})}),(0,y.jsxs)(`div`,{style:{flex:1,minWidth:220,fontSize:12},children:[(0,y.jsxs)(`div`,{style:{display:`flex`,alignItems:`center`,gap:8,marginBottom:8},children:[(0,y.jsx)(`span`,{children:`损耗 Damage:`}),(0,y.jsx)(`input`,{type:`range`,min:0,max:Q.max,value:Math.min(B,Q.max),onChange:e=>V(Number(e.target.value)),style:{flex:1,accentColor:`#3c8527`}}),(0,y.jsxs)(`code`,{children:[Q.damage,` / `,Q.max]})]}),(0,y.jsxs)(`div`,{children:[`剩余耐久：`,(0,y.jsx)(`code`,{children:Q.remaining}),` (`,Q.percent,`%) · 耐久条像素：`,(0,y.jsxs)(`code`,{children:[Q.barPixels,`/13px`]}),` · 颜色：`,(0,y.jsx)(`span`,{style:{display:`inline-block`,width:11,height:11,background:Q.colorHex,border:`1px solid #000`,verticalAlign:`middle`,margin:`0 4px`}}),(0,y.jsx)(g,{value:Q.colorHex,onToast:f})]}),(0,y.jsxs)(`div`,{style:{marginTop:4},children:[`期望有效剩余：`,(0,y.jsxs)(`code`,{children:[`~`,Q.effectiveRemaining]}),` / `,(0,y.jsxs)(`code`,{children:[`~`,Q.effectiveMax]}),` 次`]})]})]}),Q&&(0,y.jsx)(`pre`,{className:`mc-code mc-copy`,style:{marginTop:12,marginBottom:0},title:`点击复制耐久条 HTML`,onClick:()=>d(`<span class="mc-durability" style="${Q.cssStyle}"></span>`,f),children:`<span class="mc-durability" style="${Q.cssStyle}"></span>`})]})]}),_===`cdn`&&(0,y.jsxs)(y.Fragment,{children:[(0,y.jsxs)(`div`,{className:`mc-box-header`,children:[(0,y.jsx)(`h1`,{className:`mc-box-title`,children:`CDN 镜像与核心文件下载`}),(0,y.jsxs)(`span`,{className:`mc-box-sub`,children:[`当前数据分支：`,e.ref]})]}),(0,y.jsx)(`div`,{className:`mc-sec-title`,style:{marginTop:0},children:(0,y.jsx)(`span`,{children:`1. 核心数据与脚本直链（点击文件名复制直链，↗ 打开文件）`})}),(0,y.jsx)(`div`,{className:`mc-chip-grid`,style:{gridTemplateColumns:`repeat(auto-fill, minmax(185px, 1fr))`,marginBottom:16},children:[[`zh_CN.json`,G],[`zh_TW.json`,G],[`en_US.json`,G],[`meta.json`,G],[`resolve-map.json`,G],[`recipes.json`,G],[`resolver.js`,G],[`durability.js`,G],[`mc-overlays.css`,W],[`mc-ui.js`,W]].map(([e,t])=>{let n=`${t}/${e}`;return(0,y.jsxs)(`div`,{style:{display:`flex`,gap:3},children:[(0,y.jsx)(`button`,{type:`button`,className:`mc-btn`,style:{flex:1,minWidth:0,justifyContent:`flex-start`},title:`点击复制 ${n}`,onClick:()=>d(n,f),children:(0,y.jsx)(`span`,{style:{overflow:`hidden`,textOverflow:`ellipsis`},children:e})}),(0,y.jsx)(`a`,{className:`mc-btn sm`,href:n,target:`_blank`,rel:`noopener noreferrer`,title:`新标签页打开 ${e}`,children:`↗`})]},e)})}),(0,y.jsx)(`div`,{className:`mc-sec-title`,children:(0,y.jsx)(`span`,{children:`2. 6 条 CDN 镜像线路（点击地址直接复制）`})}),(0,y.jsx)(`div`,{className:`mc-table-wrap`,style:{marginBottom:16},children:(0,y.jsxs)(`table`,{className:`mc-table`,style:{fontSize:12},children:[(0,y.jsx)(`thead`,{children:(0,y.jsxs)(`tr`,{children:[(0,y.jsx)(`th`,{children:`线路`}),(0,y.jsx)(`th`,{children:`根地址（点击复制）`}),(0,y.jsx)(`th`,{children:`操作`})]})}),(0,y.jsx)(`tbody`,{children:Object.keys(r).map(t=>{let n=r[t].build(e.repo,e.ref);return(0,y.jsxs)(`tr`,{children:[(0,y.jsx)(`td`,{children:(0,y.jsx)(`strong`,{children:r[t].label})}),(0,y.jsx)(`td`,{style:{wordBreak:`break-all`},children:(0,y.jsx)(g,{value:n,onToast:f,title:`点击复制 CDN 根地址`})}),(0,y.jsx)(`td`,{children:(0,y.jsx)(`button`,{type:`button`,className:`mc-btn sm`,onClick:()=>d(n,f),children:`复制地址`})})]},t)})})]})}),(0,y.jsxs)(`div`,{className:`mc-sec-title`,children:[(0,y.jsx)(`span`,{children:`3. 前端与服务端接入示例（点击代码块直接复制）`}),(0,y.jsx)(`button`,{type:`button`,className:`mc-btn sm primary`,onClick:()=>d(J.code,f),children:`复制当前示例`})]}),(0,y.jsx)(`div`,{className:`mc-toolbar`,style:{marginBottom:8},children:[`icons`,`i18n`,`legacy`,`ui`,`node`].map(e=>(0,y.jsx)(`button`,{type:`button`,className:`mc-btn sm${U===e?` active`:``}`,onClick:()=>ue(e),children:q[e].label},e))}),(0,y.jsx)(`div`,{style:{fontSize:12,color:`#4a4a4a`,marginBottom:6},children:J.desc}),(0,y.jsx)(`pre`,{className:`mc-code mc-copy`,title:`点击复制示例代码`,onClick:()=>d(J.code,f),children:J.code})]})]})]})})}(0,_.createRoot)(document.getElementById(`root`)).render((0,y.jsx)(b,{}));