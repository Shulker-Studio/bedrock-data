# bedrock-data

基于 Mojang 官方资源的 Minecraft 基岩版（Minecraft: Bedrock Edition）数据值、多语言译名与多分辨率 3D/2D 图标自动生成项目。

- **在线预览**：https://shulker-studio.github.io/bedrock-data/
- **仓库地址**：https://github.com/Shulker-Studio/bedrock-data
- **架构与重构规划**：[`docs/architecture.md`](./docs/architecture.md)（`refact` 分支正在推进模块化与 `schemaVersion: 1` 架构升级）

> [!NOTE]
> 当前项目仍在开发中，正式架构规范、资源包解析器与 Three.js 实时渲染模块设计见 [`docs/architecture.md`](./docs/architecture.md)。

## 目录

- [分支与版本结构](#分支与版本结构)
- [数据内容与分辨率规格](#数据内容与分辨率规格)
- [CDN 与直链使用方法](#cdn-与直链使用方法)
- [按命名空间 ID + 数据值 + 尺寸解析图标](#按命名空间-id--数据值--尺寸解析图标resolverjs--resolve-mapjson)
- [纯 CSS 动态样式与原生 UI 组件](#纯-css-动态样式附魔流光--盔甲纹饰--旗帜图案mc-overlayscss--overlays)
- [增量去重渲染机制](#增量去重渲染机制)
- [GitHub Actions 与 Pages 配置指南](#github-actions-与-pages-配置指南)
- [本地运行（需要 Node.js >= 22.18）](#本地运行需要-nodejs--2218)
- [架构与重构规划](#架构与重构规划)
- [版权声明与 Mojang 归属说明](#版权声明与-mojang-归属说明)

---

## 分支与版本结构

| 分支 / Tag | 定位 | 内容 |
| --- | --- | --- |
| **`main`** | 纯生成器源码 | `packages/`（schema / codec / resolver / pack-parser / renderer / ui 六个跨端核心包）、`web/`（Vite + React 预览站源码）、`scripts/`（数据管线与 CI 脚本）、`tests/`、`docs/`、`.github/workflows/` |
| **`refact`** | 统一架构重构分支 | 正在分阶段推进 `packages/` 核心包拆解、`@shulker-studio/bedrock-pack-parser`、`@shulker-studio/bedrock-renderer` 与 `data` 新目录规范，详见 [`docs/architecture.md`](./docs/architecture.md) |
| **`data`** | 纯资源产物分支（`schemaVersion: 1`） | 根目录仅 `meta.json`（路径真相源）；`data/`（locales / `resolve-map.json` / `recipes.json` / `render-hashes.json`）、`sdk/`（`resolver.js`、`durability.js`、`codec.js`、`ui.js`、`renderer.js`、`overlays.css`、`ui-components.css`）、`icons/48|64|128|256/`（四档图标）、`textures/`（原版 2D 贴图）、`overlays/`（glint / trims / trims3d / banner / ui）、`models/`（`blocks/` 异形方块与 `entities/` 骨骼几何，纯 IR 零 Base64） |
| **`v*` Tag** | 版本快照 | 所有版本标签（如 `v1.26.60`）均直接打在 `data` 分支对应提交上，不额外发布 GitHub Release |
| **`gh-pages`** | 在线预览分支 | 基于 Vite + React + TypeScript 构建的经典 Minecraft Classic 风格多页站点，分为三大板块：**数据图鉴**（`index.html`，物品/药水/方块/实体/状态效果/魔咒/生物群系）、**工坊**（`trims.html` Three.js 3D 盔甲与旗帜盾试衣间、`banner.html` 旗帜工坊、`text.html` 基岩版 § 颜色代码多界面预览、`form.html` Script API & LSE 表单工坊）与**开发者**（`dev.html`，`ui.js` 1:1 原版 UI 组件展厅、109 张 UI 贴图库、ID 解析与耐久调试台、CDN 镜像下载），全站桌面与移动端视觉统一，并保留 `codec.js` 与 `?embed=1` 嵌入模式 |

---

## 数据内容与分辨率规格

### 1. 数据分类（`data/locales/zh_CN.json` / `zh_TW.json` / `en_US.json`）

| 分类键 | 说明 | 图标 |
| --- | --- | --- |
| `block` | 方块（放置态 3D 渲染；屏障、结构空位、光照方块等技术性标记保持 2D 图标） | 有 |
| `item` | 物品（遵循基岩版物品栏原生 2D/3D 外观） | 有 |
| `entity` | 实体（基于基岩版 `.geo.json` 原生 3D 模型渲染） | 有 |
| `biome` | 生物群系（来自官方 `mojang-biomes.json`） | 无 |
| `effect` | 状态效果（来自官方 `mojang-effects.json`） | 无 |
| `enchant` | 魔咒 / 附魔（来自官方 `mojang-enchantments.json`） | 无 |

单条数据示例：

```json
{
  "ID": "2",
  "Hex": "2",
  "namespace": "grass_block",
  "name": "草方块"
}
```

### 2. 四档图标分辨率（均为 `16×16` 整数倍）

| 目录 | 尺寸 | 推荐场景 |
| --- | --- | --- |
| `icons/48/` | 48×48 | 紧凑表格、移动端小图标 |
| `icons/64/` | 64×64 | 通用列表、机器人卡片、常规网页网格 |
| `icons/128/` | 128×128 | 高清卡片、Retina 屏幕展示 |
| `icons/256/` | 256×256 | 详情弹窗、高清素材、Wiki 信息框级展示 |

### 3. 统一命名空间目录结构（去重、不区分方块/物品）

为了无需猜测某个 ID 算方块还是物品、同时去除 3,500+ 张重复 PNG（总体积控制在 50 MB 以内），每个分辨率目录 `icons/<size>/` 采用三层精简布局：

- **`icons/<size>/<namespace>.png`**（**主目录，优先物品栏外观**）：直接按命名空间即可获取**所有物品、所有常规 3D 方块（如 `grass_block`、`stone`）、所有纯方块（如 `water`、`lava`）以及全量药水/药箭/床变体**，无需区分 `item/` 或 `block/`。
- **`icons/<size>/block/<namespace>.png`**（**仅存差异放置态**）：**只放同时存在物品栏和放置态且外观确实不同的方块**（约 221 个，如 3D 放置态门 `wooden_door`、火把 `torch`、灯笼 `lantern`、钟 `bell`、蜡烛、铁轨、花、树苗）。
- **`icons/<size>/entity/<namespace>.png`**（**实体目录**）：所有实体 3D/2D 图标（独立存放避免与 `tnt`、`boat`、`arrow`、`painting` 等同名物品冲突）。

---

## CDN 与直链使用方法

将下方 URL 中的 `<ref>` 替换为：
- **`data`**：始终指向最新版本（适合展示页或自动跟随更新）
- **具体 Tag（如 `v1.26.60`）**：锁定某个 MCBE 版本（**生产环境推荐**，CDN 长期强缓存且不会因版本变更破坏结构）

### 1. jsDelivr CDN 与中国大陆加速镜像

将域名按地区替换即可（路径完全兼容）：

| 线路 | 域名 | 说明 |
| --- | --- | --- |
| **JSDMirror** | `https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@<ref>/...` | 中国大陆访问优化镜像 |
| **渺软公益 CDN** | `https://jsd.onmicrosoft.cn/gh/Shulker-Studio/bedrock-data@<ref>/...` | 中国大陆公益镜像 |
| **jsDelivr Gcore** | `https://gcore.jsdelivr.net/gh/Shulker-Studio/bedrock-data@<ref>/...` | jsDelivr 官方 Gcore 线路 |
| **jsDelivr Fastly** | `https://fastly.jsdelivr.net/gh/Shulker-Studio/bedrock-data@<ref>/...` | jsDelivr 官方 Fastly 线路 |
| **jsDelivr 主域** | `https://cdn.jsdelivr.net/gh/Shulker-Studio/bedrock-data@<ref>/...` | 全球默认线路 |

| 资源 | URL 模板 |
| --- | --- |
| 简体中文 JSON | `https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@<ref>/data/locales/zh_CN.json` |
| 繁體中文 JSON | `https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@<ref>/data/locales/zh_TW.json` |
| English JSON | `https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@<ref>/data/locales/en_US.json` |
| 版本元信息 | `https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@<ref>/meta.json` |
| 旧版 ID / 数据值映射表 | `https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@<ref>/data/resolve-map.json` |
| 合成与配方表 | `https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@<ref>/data/recipes.json` |
| 零依赖 JS 解析脚本（ESM） | `https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@<ref>/sdk/resolver.js` |
| 零依赖耐久计算脚本（ESM） | `https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@<ref>/sdk/durability.js` |
| 原生基岩版 UI 组件库（ESM） | `https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@<ref>/sdk/ui.js` |
| 纯 CSS 叠加样式表 | `https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@<ref>/sdk/overlays.css` |
| 组件布局样式表（背包/面板/Tooltip/HUD） | `https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@<ref>/sdk/ui-components.css` |
| 原版 2D 材质包贴图 | `https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@<ref>/textures/blocks/grass_side_carried.png` |
| 异形方块 / 实体轻量几何 IR | `https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@<ref>/models/blocks/wooden_door.json` |
| 通用物品 / 方块图标（直接按命名空间） | `https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@<ref>/icons/128/grass_block.png` |
| 药水变体图标 | `https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@<ref>/icons/128/potion_wind_charged.png` |
| 差异 3D 放置态方块（如门/火把/蜡烛等） | `https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@<ref>/icons/128/block/wooden_door.png` |
| 实体图标 | `https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@<ref>/icons/256/entity/creeper.png` |

---

## 按命名空间 ID + 数据值 + 尺寸解析图标（`sdk/resolver.js` + `data/resolve-map.json`）

`data` 分支内置 **`data/resolve-map.json`** 以及开箱即用的零依赖 ES Module **`sdk/resolver.js`**，并已完整渲染全部 47 个基岩版药水数据值（`potion` / `splash_potion` / `lingering_potion` `0..46`）、全部药箭数据值（`arrow` `1..47`）以及 16 色床（`bed` `0..15`），同时包含 1.16–1.26 官方扁平化与近期改名映射（如 `wool:14` → `red_wool`、`planks:1` → `spruce_planks`、`dye:15` → `bone_meal`、`spawn_egg:33` → `creeper_spawn_egg`、`grass` → `grass_block`、`scute` → `turtle_scute`、`chain` → `iron_chain`）。

前端或机器人**无需任何后端服务**，只需引入 `sdk/resolver.js`（或直接读取 `data/resolve-map.json`），即可本地 O(1) 拼出优先物品栏外观（`icons/<size>/<namespace>.png`）的 CDN 图片直链：

### 方式 1：直接引入 `sdk/resolver.js`（浏览器 / Node.js，推荐）

```html
<script type="module">
  import { createBedrockResolver } from "https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/sdk/resolver.js";

  // 自动跟随当前 CDN 域名拉取一次 data/resolve-map.json 并缓存
  const bedrock = await createBedrockResolver();

  bedrock.iconUrl("minecraft:wool", 14, 128);         // .../icons/128/red_wool.png
  bedrock.iconUrl("minecraft:potion", 43, 128);       // .../icons/128/potion_wind_charged.png
  bedrock.iconUrl("minecraft:splash_potion", 21, 64); // .../icons/64/splash_potion_healing.png
  bedrock.iconUrl("minecraft:bed", 14, 128);          // .../icons/128/red_bed.png
  bedrock.iconUrl("minecraft:grass", 0, 128);         // .../icons/128/grass_block.png
  bedrock.iconUrl("minecraft:water", 0, 128);         // .../icons/128/water.png
  bedrock.iconUrl("minecraft:wooden_door", 0, 128);    // .../icons/128/wooden_door.png (物品栏 2D)
  bedrock.iconUrl("minecraft:wooden_door", 0, 128, { type: "block" }); // .../icons/128/block/wooden_door.png (放置态 3D)

  // 查询原版材质包贴图路径（可直接用于基岩版表单 ActionFormData / LSE 按钮图标）
  bedrock.texturePath("minecraft:compass");           // "textures/items/compass_item"
  bedrock.texturePath("wool:14");                     // "textures/blocks/wool_colored_red"
  bedrock.texturePath("furnace", 0, "front");         // "textures/blocks/furnace_front_off"
  bedrock.texturePath("furnace", 0, "top");           // "textures/blocks/furnace_top"
  bedrock.texturePaths("furnace");                    // { up_down, front, side }
  bedrock.textureUrl("crafting_table", 0, "top");     // .../textures/blocks/crafting_table_top.png
</script>
```

### 方式 2：自行读取 `data/resolve-map.json`（Python 机器人等）

```python
import requests

BASE = "https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data"
rmap = requests.get(f"{BASE}/data/resolve-map.json", timeout=10).json()
ICONS, BLOCKS = set(rmap["icons"]), set(rmap["blocks"])

def resolve_icon_url(raw_id: str, data: int = 0, size: int = 128, prefer_block: bool = False) -> str | None:
    ns = raw_id.strip().lower().removeprefix("minecraft:")
    dv = str(data)
    aliases, aux = rmap["aliases"], rmap["aux"]
    target = aux.get(ns, {}).get(dv) or aux.get(aliases.get(ns, ""), {}).get(dv)
    if not target:
        target = ns if (ns in ICONS or ns in BLOCKS) else aliases.get(ns)
    if not target:
        return None
    folder = rmap["imageDirs"].get(str(size), f"icons/{size}")
    if prefer_block and target in BLOCKS:
        return f"{BASE}/{folder}/block/{target}.png"
    if target in ICONS:
        return f"{BASE}/{folder}/{target}.png"
    if target in BLOCKS:
        return f"{BASE}/{folder}/block/{target}.png"
    return None
```

---

## 纯 CSS 动态样式：附魔流光 / 盔甲纹饰 / 旗帜图案（`sdk/overlays.css` + `overlays/`）

`data` 分支直接附带了开箱即用的纯 CSS 样式表 **`sdk/overlays.css`**（叠加效果）与 **`sdk/ui-components.css`**（背包/面板/Tooltip/HUD），以及精简官方素材目录 **`overlays/`**（合计仅 ~35 KB）：

- `overlays/glint.png`：官方无缝附魔紫色流光贴图
- `overlays/trims/`：4 盔甲部位 × 16 矿石调色板（含同材质深色版 `*_darker`）、18 种 3D 纹饰贴图与可染色皮革底图
- `overlays/banner/base.png` + `overlays/banner/<pattern>.png`：20×40 旗帜布纹与全部 42 种图案蒙版

前端只需引入一行 CSS，无需 Canvas、无需后端：

```html
<link rel="stylesheet" href="https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/sdk/overlays.css" />

<!-- 1. 附魔物品 / 盔甲 + 纹饰 + 附魔流光 -->
<span class="mc-icon enchanted" style="--mc-size:64px;--mc-icon:url('https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/icons/128/diamond_chestplate.png')">
  <img src="https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/icons/128/diamond_chestplate.png" />
  <img class="mc-trim" src="https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/overlays/trims/chestplate_gold.png" />
</span>

<!-- 2. 多层旗帜（自动叠加官方布纹阴影，支持再加 .enchanted） -->
<span class="mc-banner" style="--mc-banner-width:48px;--mc-banner-base:#B02E26">
  <i style="--mc-layer-color:#FED83D;--mc-layer-mask:url('https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/overlays/banner/creeper.png')"></i>
  <i style="--mc-layer-color:#1D1D21;--mc-layer-mask:url('https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/overlays/banner/border.png')"></i>
</span>
```

配合 `resolver.js` 可直接获取对应 URL（自动识别盔甲部位、自动切换同材质 `_darker` 色板、支持旗帜缩写代码如 `cre` / `bo` / `bri` 与数字色号 `0..15`）：

```js
const trimUrl = bedrock.trimUrl("diamond_chestplate", "diamond"); // .../overlays/trims/chestplate_diamond_darker.png
const baseHex = bedrock.bannerColorHex("red");                    // "#B02E26"
const layers = bedrock.bannerLayers([
  { pattern: "cre", color: "yellow" },
  { pattern: "bo", color: 0 },
]);
```

### 原生基岩版 Classic UI 组件库（`sdk/ui.js`）

`data` 分支同时发布了零依赖、Light DOM 原生 Web Components 组件库 **`sdk/ui.js`**，开箱提供 10 个组件：`<mc-slot>`、`<mc-grid>`、`<mc-tooltip>`、`<mc-text>`、`<mc-inventory>`、`<mc-chest>`、`<mc-workstation>`（11 种操作台）、`<mc-book>`、`<mc-hud>`、`<mc-hotbar-nav>`：

```html
<link rel="stylesheet" href="https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/sdk/overlays.css" />
<link rel="stylesheet" href="https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/sdk/ui-components.css" />
<script type="module" src="https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/sdk/ui.js"></script>

<!-- 单个槽位（支持纹饰、附魔流光、自动耐久条、堆叠数） -->
<mc-slot item="netherite_sword" damage="320" enchanted></mc-slot>
<mc-slot item="netherite_chestplate" trim="chestplate_gold" enchanted></mc-slot>

<!-- 容器、11 种工作台、书与笔、HUD 状态条 -->
<mc-chest kind="double"></mc-chest>
<mc-workstation kind="brewing"></mc-workstation>
<mc-book mode="read"></mc-book>
<mc-hud kind="full"></mc-hud>
```

> 可在在线预览站点的「原版 UI 组件展厅」中实时预览各组件并一键复制 HTML 代码；盔甲纹饰 3D 试衣间（`trims.html`）的 `?t=` 编码现已向后兼容扩展副手字段（`o`：盾牌 / 图腾 / 3D 旗帜盾，`ob`：可选旗帜编码）。

### 2. GitHub Raw（备用源，实时无 CDN 缓存延迟）

- JSON：`https://raw.githubusercontent.com/Shulker-Studio/bedrock-data/<ref>/data/locales/zh_CN.json`
- 图标：`https://raw.githubusercontent.com/Shulker-Studio/bedrock-data/<ref>/icons/128/entity/creeper.png`

### 3. 整包离线下载

直接下载对应版本 Tag 的压缩包（仅包含当版 JSON 与 4 档图标）：

```text
https://github.com/Shulker-Studio/bedrock-data/archive/refs/tags/v1.26.60.zip
```

### 4. 代码调用示例

```js
const REF = "v1.26.60"; // 或 "data" 获取最新
const BASE = `https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@${REF}`;

const data = await fetch(`${BASE}/data/locales/zh_CN.json`).then((r) => r.json());
const iconUrl = (namespace, size = 128) =>
  `${BASE}/icons/${size}/${namespace}.png`;

console.log(data.block[0], iconUrl("grass_block", 128));
```

---

## 增量去重渲染机制

为避免每次版本更新或跨平台 / 浏览器升级导致上万张 PNG 全部产生无效 Git 变更，生成器会为每个图标计算基于「渲染器版本 + 3D/2D 几何 + 贴图原始字节」的确定性 SHA-256 哈希，并写入 `data` 分支的 `render-hashes.json`：

- CI 每次更新前通过 `scripts/fetch-prev-data.sh` 拉取已有 `data` 分支，再以 `--reuse-dir ./prev-data` 运行生成；
- 输入未发生变化的图标直接字节级复用旧 PNG，跳过浏览器渲染；
- 只有 MC 新版本新增或贴图发生变更的图标才会重新渲染并写入 `git commit`（当主动修改渲染逻辑并提升 `RENDERER_VERSION` 时，才会触发全量重渲）。

---

## GitHub Actions 与 Pages 配置指南

工作流全程仅使用 GitHub 自动注入的 `GITHUB_TOKEN`，**无需配置任何额外的 Secrets 或 Personal Access Token**。

### 1. 工作流说明

- **`.github/workflows/update-data.yml`**（`Update Bedrock Data`）
  - **定时触发**：每天 `UTC 02:00`（北京时间 `10:00`）自动检查 Mojang 官方最新基岩版版本；
  - **自动跳过**：若对应版本的 `v<version>` Tag 已存在，直接跳过后续构建与渲染；
  - **增量发布**：检测到新版本时执行增量渲染，通过 `scripts/ci/publish-data.sh` 推送至 `data` 分支并在该提交上打 `v<version>` Tag；
  - **手动触发**：支持在 Actions 页面使用 `workflow_dispatch`，可选填 `version`（手动指定版本号）或勾选 `force`（即使 Tag 已存在也强制重跑）。
- **`.github/workflows/deploy-web.yml`**（`Deploy Web Preview`）
  - 监听 `main` 分支的 `web/**`、`packages/**`、`vite.config.ts`、`package.json`、`package-lock.json`、`scripts/ci/deploy-web.sh` 及工作流自身变更，自动通过 `scripts/ci/deploy-web.sh` 同步静态网页到 `gh-pages` 分支，也支持手动触发。

### 2. 仓库与组织权限配置（必做）

1. **开启 Actions 与写入权限**：
   - 进入仓库 **Settings → Actions → General**；
   - **Actions permissions** 选择 **`Allow all actions and reusable workflows`**；
   - **Workflow permissions** 选择 **`Read and write permissions`** 并保存。
   - 若仓库位于 Organization（如 `Shulker-Studio`）下，请确保组织级 **Org Settings → Actions → General** 同样允许上述权限。
2. **激活定时任务**：
   - 仓库首次推送或迁移后，打开 **Actions** 标签页，若顶部出现提示请点击启用工作流；
   - 建议手动运行一次 **Update Bedrock Data → Run workflow** 验证权限与版本检测是否正常。
3. **开启 GitHub Pages**：
   - 进入 **Settings → Pages → Build and deployment**；
   - **Source** 选择 **`Deploy from a branch`**；
   - **Branch** 选择 **`gh-pages`**、目录选择 **`/ (root)`** 并保存。
4. **分支保护注意事项**：
   - 如需配置 Branch Protection / Rulesets，可仅保护 `main` 分支；
   - 请**不要**限制 `github-actions[bot]` 推送 `data`、`gh-pages` 分支或更新 `v*` Tag。

---

## 本地运行（需要 Node.js >= 22.18）

项目直接基于 Node.js 原生 TypeScript 支持运行，无需编译步骤：

```bash
npm ci
npm run typecheck
npm run generate      # 生成 data-dist/ 图标与 JSON 数据
npm run dev:web       # 启动 Vite 热更新预览服务（自动挂载 /data）
npm run build:web     # 构建前端多页站点到 site-dist/
```

常用参数示例（输出目录默认 `./data-dist/`，已加入 `.gitignore`）：

```bash
# 自动下载官方资源并生成 4 档全量数据与图标
node ./src/build3d.ts --auto-download --out ./data-dist --sizes 256,128,64,48 --export-bedatavalue

# 复用已有数据目录进行增量渲染
node ./src/build3d.ts --auto-download --out ./data-dist --reuse-dir ./prev-data --sizes 256,128,64,48 --export-bedatavalue

# 仅渲染指定样本进行调试
node ./src/build3d.ts --auto-download --out ./preview-3d --sizes 256,128 --only block:grass_block,item:diamond_sword,entity:creeper
```

`src/build3d.ts` 支持的主要参数：

| 参数 | 说明 |
| --- | --- |
| `--auto-download` | 自动下载并缓存 Mojang `bedrock-samples` 与 Java `client.jar` |
| `--bedrock-dir` / `--java-dir` / `--meta-dir` | 手动指定本地资源包、Java 资产及元数据目录 |
| `--cache-dir <dir>` | 自定义资产下载缓存目录（默认 `.cache/mcbe-assets`） |
| `--force-refresh` | 强制忽略缓存重新拉取官方资产 |
| `--out <dir>` | 指定生成产物输出目录 |
| `--reuse-dir <dir>` | 指定已有 `data` 目录用于基于 `render-hashes.json` 的增量复用 |
| `--size <px>` / `--sizes <list>` | 指定输出单档或多档分辨率（默认 `128`，常用 `256,128,64,48`） |
| `--export-bedatavalue` | 导出 `schemaVersion: 1` 产物：`meta.json` + `data/` + `sdk/` + `icons/<size>/` + `textures/` + `overlays/` + `models/` |
| `--export-trims3d <dir>` | 额外导出 3D 盔甲试衣间所需贴图与调色板至指定目录 |
| `--only <ids>` | 仅渲染指定条目（逗号分隔，支持 `block:` / `item:` / `entity:` 前缀） |
| `--entities-only` | 仅渲染实体条目 |
| `--dry-run` | 仅生成审计/元数据统计，不实际写入渲染 PNG |

---

## 架构与重构规划

当前项目在 `refact` 分支推进整体架构升级，重点包括：

- 抽象跨端资源包解析器 `@shulker-studio/bedrock-pack-parser`（虚拟文件系统 + 多包叠加）与纯 Three.js 渲染内核 `@shulker-studio/bedrock-renderer`（离线批渲染与网页实时 3D 预览共用）；
- 取消顶层 `src/`，收敛为 `packages/` + `web/` + `scripts/` + `tests/` + `docs/`；
- 规范化 `data` 分支布局（`schemaVersion: 1`、`meta.json` 自描述清单、`data/` / `sdk/` / `icons/` / `textures/` / `overlays/` / `models/`），控制全包体积远离 jsDelivr 50 MB 上限；
- 分离轻量 `sync-sdk.yml` 与不可变快照 Tag（`v<version>` / `v<version>-r<N>`）发布流程。

完整设计与分阶段路线图请参阅 [`docs/architecture.md`](./docs/architecture.md)。

---

## 版权声明与 Mojang 归属说明

> **NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.**
>
> 本项目并非 Minecraft 官方产品，未获得 Mojang AB 或 Microsoft 的批准，亦与 Mojang AB 或 Microsoft 没有任何关联。

### 上游官方资源来源

本项目在数据与图标生成过程中引用了以下 Mojang 官方公开发布的资源：

1. **[Mojang/bedrock-samples](https://github.com/Mojang/bedrock-samples)**：用于读取基岩版官方元数据（`metadata/vanilladata_modules/*.json`）、版本信息（`version.json`）、官方多语言文本（`resource_pack/texts/*.lang`）、官方贴图（`resource_pack/textures/`）及基岩版实体几何模型（`resource_pack/models/`、`resource_pack/entity/`）。
2. **Minecraft: Java Edition 官方客户端资源**：仅用于读取方块放置状态的 3D 几何与朝向定义（`blockstates/`、`models/`、`items/`）；渲染输出的所有材质表面均 100% 映射为基岩版官方贴图。

### 许可区分

- **源码部分（`main` / `gh-pages` 分支）**：本仓库编写的生成器源码、脚本与预览网页遵循 [LICENSE](./LICENSE)（ISC License）。
- **游戏资产与派生数据（`data` 分支）**：所有 Minecraft 方块、物品、实体贴图、渲染图标、官方译名与数据值相关知识产权均归 **Mojang AB / Microsoft** 所有；使用本项目生成的图片和数据时，请务必遵守 [Minecraft Usage Guidelines](https://www.minecraft.net/en-us/usage-guidelines) 与 [Minecraft EULA](https://www.minecraft.net/en-us/eula)。
