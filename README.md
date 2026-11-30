# bedrock-data

基于 Mojang 官方资源的 Minecraft 基岩版（Minecraft: Bedrock Edition）数据值、多语言译名、配方、Classic UI 组件库与多分辨率 3D/2D 图标自动生成项目。

- **在线预览**：https://shulker-studio.github.io/bedrock-data/
- **仓库地址**：https://github.com/Shulker-Studio/bedrock-data
- **文档中心**：
  - [架构与模块化设计（`docs/architecture.md`）](./docs/architecture.md)
  - [数据协议与 SDK API 参考（`docs/api.md`）](./docs/api.md)
  - [部署、GitHub Actions 与本地运行指南（`docs/deployment.md`）](./docs/deployment.md)
  - [后续演进路线图与新会话执行手册（`docs/roadmap.md`）](./docs/roadmap.md)

## 目录

- [分支与版本结构](#分支与版本结构)
- [数据内容与分辨率规格](#数据内容与分辨率规格)
- [CDN 与直链使用方法](#cdn-与直链使用方法)
- [按命名空间与数据值解析（sdk/resolver.js）](#按命名空间与数据值解析sdkresolverjs)
- [纯 CSS 动态样式与原生 UI 组件](#纯-css-动态样式与原生-ui-组件)
- [本地开发快速开始](#本地开发快速开始)
- [版权声明与 Mojang 归属说明](#版权声明与-mojang-归属说明)

---

## 分支与版本结构

| 分支 / Tag | 定位 | 内容 |
| --- | --- | --- |
| **`main`** | 纯生成器源码 | `packages/`（`schema` / `codec` / `resolver` / `pack-parser` / `renderer` / `ui`）、`web/`（Vite + React 预览站）、`scripts/`、`tests/`、`docs/`、`.github/workflows/` |
| **`data`** | 纯资源产物分支（`schemaVersion: 1`） | `meta.json`（路径真相源）；`data/`（locales / `resolve-map.json` / `recipes.json` / `render-hashes.json`）、`sdk/`（7 个零依赖 ESM/CSS）、`icons/48|64|128|256/`、`textures/`、`overlays/`、`models/` |
| **`v*` Tag** | 不可变版本快照 | 打在 `data` 分支对应提交上（`v1.26.60` 或修订快照 `v1.26.60-r2`） |
| **`gh-pages`** | 在线预览分支 | Classic 风格多页预览站（图鉴 `index.html`、工坊 `trims.html` / `banner.html` / `text.html` / `form.html`、开发者 `dev.html`），支持 `?embed=1` 与弹窗按需 3D 预览 |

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

## 按命名空间与数据值解析（`sdk/resolver.js`）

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

## 纯 CSS 动态样式与原生 UI 组件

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

## 本地开发快速开始

需要 **Node.js >= 22.18**（直接基于原生 TypeScript 类型剥离运行，无需额外转译步骤）：

```bash
npm ci               # 安装依赖
npm run typecheck    # 校验全量核心包、脚本与前端类型
npm test             # 运行 Node 原生单元测试
npm run build:sdk    # 构建零依赖 ESM/CSS 运行时至 sdk-dist/
npm run build:data   # 下载官方资产并增量生成 data-dist/（等价于 npm run generate）
npm run dev:web      # 启动 Vite 热更新预览站（自动将 ./data-dist 挂载为 /data）
npm run build:web    # 构建静态多页站点到 site-dist/
```

更详细的数据字段、SDK API、CLI 参数与 GitHub Actions 自动化配置，请参阅：
- [`docs/api.md`](./docs/api.md)：`meta.json` / `data/` / `models/` 数据契约及 `sdk/*` API 用法
- [`docs/deployment.md`](./docs/deployment.md)：本地构建参数、不可变版本 Tag 与三条 GitHub Actions 工作流说明
- [`docs/architecture.md`](./docs/architecture.md)：跨端核心包架构与阶段化重构记录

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
