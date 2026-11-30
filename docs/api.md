# bedrock-data 数据协议与 SDK API 参考

> 本文档说明 `data` 分支（`schemaVersion: 1`）的 JSON 数据格式、目录清单，以及 `sdk/` 发布的零依赖 ES Module 与 CSS 使用方式。

---

## 1. CDN 与源地址

所有产物发布于 `data` 分支及不可变版本快照 Tag（`v<mcVersion>` / `v<mcVersion>-r<N>`）：

| 线路 | URL 前缀 | 适用场景 |
| --- | --- | --- |
| **JSDMirror** | `https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@<ref>/` | 中国大陆访问加速 |
| **渺软公益 CDN** | `https://jsd.onmicrosoft.cn/gh/Shulker-Studio/bedrock-data@<ref>/` | 中国大陆备用加速 |
| **jsDelivr (Gcore)** | `https://gcore.jsdelivr.net/gh/Shulker-Studio/bedrock-data@<ref>/` | 全球 / Gcore 线路 |
| **jsDelivr (Fastly)** | `https://fastly.jsdelivr.net/gh/Shulker-Studio/bedrock-data@<ref>/` | 全球 / Fastly 线路 |
| **jsDelivr (主域)** | `https://cdn.jsdelivr.net/gh/Shulker-Studio/bedrock-data@<ref>/` | 全球默认线路 |
| **GitHub Raw** | `https://raw.githubusercontent.com/Shulker-Studio/bedrock-data/<ref>/` | 无缓存实时读取（注意 Raw 无目录索引且不带 CORS 缓存） |

将 `<ref>` 替换为：
- **`data`**：跟随最新数据与 SDK 更新；
- **`v1.26.60` / `v1.26.60-r2`**：生产环境推荐，锁定不可变快照与 CDN 长期缓存。

**整包离线下载**：直接获取指定版本 Tag 压缩包（替换对应版本号）：

```text
https://github.com/Shulker-Studio/bedrock-data/archive/refs/tags/v1.26.60.zip
```

---

## 2. `meta.json` 路径真相源（`schemaVersion: 1`）

消费端应优先拉取根目录 `meta.json`，再按 `paths` 读取实际资源位置，避免硬编码路径：

```json
{
  "schemaVersion": 1,
  "bedrockVersion": "1.26.60.5",
  "dataRevision": 1,
  "rendererVersion": "v2",
  "generatedAt": "2026-11-30T00:00:00.000Z",
  "paths": {
    "locales": {
      "zh_CN": "data/locales/zh_CN.json",
      "zh_TW": "data/locales/zh_TW.json",
      "en_US": "data/locales/en_US.json"
    },
    "resolveMap": "data/resolve-map.json",
    "recipes": "data/recipes.json",
    "variants": "data/variants.json",
    "renderHashes": "data/render-hashes.json",
    "icons": {
      "48": "icons/48",
      "64": "icons/64",
      "128": "icons/128",
      "256": "icons/256"
    },
    "textures": "textures",
    "overlays": "overlays",
    "trims3d": "overlays/trims3d",
    "models": {
      "blocks": "models/blocks",
      "entities": "models/entities"
    },
    "sdk": {
      "resolver": "sdk/resolver.js",
      "durability": "sdk/durability.js",
      "codec": "sdk/codec.js",
      "ui": "sdk/ui.js",
      "overlaysCss": "sdk/overlays.css",
      "uiComponentsCss": "sdk/ui-components.css",
      "renderer": "sdk/renderer.js"
    }
  }
}
```

完整 TypeScript 类型定义见 [`packages/schema/index.ts`](../packages/schema/index.ts)（`MetaSummary`、`MetaPathsV1`）。

---

## 3. 结构化数据文件与资源目录

### 3.1 `data/locales/{zh_CN,zh_TW,en_US}.json`

结构遵循 `DataValueDocument`：

```json
{
  "block": [{ "ID": "2", "Hex": "2", "namespace": "grass_block", "name": "草方块" }],
  "item": [{ "ID": "276", "Hex": "114", "namespace": "diamond_sword", "name": "钻石剑" }],
  "entity": [{ "ID": "33", "Hex": "21", "namespace": "creeper", "name": "苦力怕" }],
  "biome": [{ "ID": "1", "Hex": "1", "namespace": "plains", "name": "平原" }],
  "effect": [{ "ID": "1", "Hex": "1", "namespace": "speed", "name": "迅捷" }],
  "enchant": [{ "ID": "9", "Hex": "9", "maxLevel": 5, "namespace": "sharpness", "name": "锋利" }]
}
```

### 3.2 `data/resolve-map.json`

提供旧版命名空间别名、数字数据值（`aux`）扁平化映射、47 项药水元数据、原版 2D 贴图路径索引与 `overlays` 清单：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `icons` | `string[]` | 存在于 `icons/<size>/<ns>.png` 的命名空间集合（物品栏优先外观） |
| `blocks` | `string[]` | 存在差异放置态渲染（`icons/<size>/block/<ns>.png`）的方块集合 |
| `entities` | `string[]` | 存在于 `icons/<size>/entity/<ns>.png` 的实体集合 |
| `aliases` | `Record<string, string>` | 改名/兼容映射（如 `grass` → `grass_block`、`chain` → `iron_chain`） |
| `aux` | `Record<string, Record<string, string>>` | 旧版 `id:data` 映射（如 `wool["14"]` → `red_wool`、`potion["43"]` → `potion_wind_charged`） |
| `potions` | `PotionMetaEntry[]` | 全量药水 / 喷溅 / 滞留 / 药箭对应 `aux` 与三语译名 |
| `textures` | `Record<string, string \| Record<string, string>>` | 物品或方块贴图路径（如 `compass` → `"textures/items/compass_item"`；`furnace` → `{ front, up_down, side }`） |
| `overlays` | `OverlayManifest` | `glint`、`trims`、`banner`、`ui`（含 `effectsDir`、`effects`、`effectAliases`）索引 |

### 3.3 `data/recipes.json`

按输出物品 ID 聚合的紧凑配方库（`BedrockRecipesBundle`），支持四种工作台类型：
- `shaped`（有序合成：`p` 网格图案 + `k` 键表）
- `shapeless`（无序合成：`in` 原料数组）
- `furnace`（烧炼/烟熏/营火：`in` 单一原料）
- `smithing`（锻造台升级/盔甲纹饰：`tpl` + `base` + `add`）

### 3.4 `data/variants.json`

导出方块状态属性定义、可视化方块状态与实体成年/幼年/变种 3D 形态清单（`VariantsManifest`）：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `blockProperties` | `Record<string, BlockPropertyDef[]>` | 来自基岩版官方 `mojang-blocks.json` 的方块状态属性名与合法枚举值 |
| `blockStates` | `Record<string, BlockStatesEntry>` | 支持直观切换渲染的视觉状态列表（`variants` 含 `id`、`props`、`textures` 等贴图覆盖） |
| `entityVariants` | `Record<string, EntityFormVariantSpec[]>` | 实体可选形态（含成年 `adult`、幼年 `baby` 与各外观变种；若带 `model`，指向如 `models/entities/pig__baby.json`） |

### 3.5 `icons/`、`textures/`、`overlays/` 与 `models/`

- **`icons/{48,64,128,256}/`**：四档透明背景 PNG（均为 `16×16` 整数倍），采用三层去重目录布局：
  - `icons/<size>/<namespace>.png`：主目录，优先物品栏外观（涵盖全部物品、常规 3D 方块、纯方块与药水/药箭/床变体）；
  - `icons/<size>/block/<namespace>.png`：仅存放同时存在物品栏和放置态且外观不同的方块（如 `wooden_door`、`torch`、`lantern`、`bell`）；
  - `icons/<size>/entity/<namespace>.png`：实体图标目录（与同名物品隔离）。
- **`textures/`**：基岩版原版 2D PNG 贴图（供表单图标直连与前端实时 3D 渲染引用）。
- **`overlays/`**：
  - `glint.png`：附魔无缝流光；
  - `trims/`：2D 盔甲纹饰叠加图；
  - `trims3d/`：3D 盔甲纹饰贴图、`manifest.json` 与 `palettes.json`；
  - `banner/`：20×40 旗帜布纹与 42 种图案蒙版；
  - `ui/` 与 `ui/effects/`：Classic UI 贴图与状态效果 HUD 图标。
- **`models/{blocks,entities}/<ns>.json`**：纯数据 Scene IR（`Block3DModel` / `Entity3DModel`），贴图全部引用相对 `textures/...` 路径，不含 Base64 或本机磁盘路径。幼年实体模型保存为 `models/entities/<id>__baby.json`；**标准六面体方块不落盘模型 JSON**，由消费端通过 `resolve-map.json` 中的 `textures` 结合 `createStandardCubeModel` 直接合成。

### 3.6 非 JS 语言直读 `resolve-map.json` 示例（Python）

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

## 4. `sdk/` 运行时 API

所有 JS 文件均为 **Zero-dependency ES Module**（`renderer.js` 仅声明 `three` 为 external peer dependency）。

### 4.1 `sdk/resolver.js`

```js
import {
  createBedrockResolver,
  calcDurability,
  getMaxDurability,
} from "https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/sdk/resolver.js";

// 默认自动以自身 URL 为基准拉取 data/resolve-map.json
const bedrock = await createBedrockResolver();

bedrock.iconUrl("minecraft:wool", 14, 128);                 // .../icons/128/red_wool.png
bedrock.iconUrl("wooden_door", 0, 128, { type: "block" }); // .../icons/128/block/wooden_door.png
bedrock.iconUrl("creeper", 0, 256, { type: "entity" });    // .../icons/256/entity/creeper.png

bedrock.texturePath("furnace", 0, "front"); // "textures/blocks/furnace_front_off"
bedrock.texturePaths("furnace");            // { up_down, front, side }
bedrock.textureUrl("furnace", 0, "front");  // .../textures/blocks/furnace_front_off.png

bedrock.trimUrl("diamond_chestplate", "diamond"); // 自动匹配 _darker 同材色板
bedrock.bannerLayers([{ pattern: "cre", color: "yellow" }, { pattern: "bo", color: 0 }]);

bedrock.effectUrl("speed"); // .../overlays/ui/effects/speed.png
bedrock.maxDurability("diamond_pickaxe"); // 1561
bedrock.durability("diamond_pickaxe", 600, { mode: "damage", unbreaking: 3 });
```

`createBedrockResolver(options?)` 支持参数：
- `baseUrl`：自定义数据根 URL（默认自动剥离 `/sdk/resolver.js` 推导）；
- `fetch`：自定义 `fetch` 实现（Node 测试/代理场景适用）；
- `map`：直接传入已缓存的 `ResolveMapDocument` 跳过网络请求。

### 4.2 `sdk/durability.js`

独立导出耐久与配色工具（已同样重导出在 `resolver.js` 中）：
- `ITEM_DURABILITY`：基岩版耐久查表；
- `getMaxDurability(id)`、`isArmorItem(id)`、`durabilityColorHex(ratio)`；
- `expectedEffectiveDurability(id, unbreakingLevel)`；
- `calcDurability(id, value, { mode?: "damage" | "remaining", unbreaking?: number })`。

### 4.3 `sdk/codec.js`

URL 参数共享紧凑编解码器（供 `trims.html`、`banner.html` 与机器人/插件互通）：
- `encodeBanner(state)` / `decodeBanner(input)` / `buildBannerPayload(state)`；
- `encodeTrims(state)` / `decodeTrims(input)` / `buildTrimsPayload(state)`（向后兼容扩展副手 `o` 与可选旗帜 `ob` 字段）；
- `encodeBase64Url(payload)` / `decodeBase64Url(str)`；
- 常量：`BANNER_COLORS`、`BANNER_PATTERNS`、`BANNER_COLOR_HEX`、`TRIM_SLOTS`、`TRIM_MATS`、`DEFAULT_LEATHER_DYE`。

### 4.4 `sdk/overlays.css` + `sdk/ui-components.css` + `sdk/ui.js`

无需 Canvas 即可用纯 CSS 渲染附魔流光、盔甲纹饰与多层旗帜，或配合 Web Components 直接拼装面板：

```html
<link rel="stylesheet" href="https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/sdk/overlays.css" />
<link rel="stylesheet" href="https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/sdk/ui-components.css" />
<script type="module" src="https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/sdk/ui.js"></script>

<!-- 1. 纯 CSS 附魔盔甲 + 纹饰 -->
<span class="mc-icon enchanted" style="--mc-size:64px;--mc-icon:url('https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/icons/128/diamond_chestplate.png')">
  <img src="https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/icons/128/diamond_chestplate.png" />
  <img class="mc-trim" src="https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/overlays/trims/chestplate_gold.png" />
</span>

<!-- 2. 纯 CSS 多层旗帜 -->
<span class="mc-banner" style="--mc-banner-width:48px;--mc-banner-base:#B02E26">
  <i style="--mc-layer-color:#FED83D;--mc-layer-mask:url('https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/overlays/banner/creeper.png')"></i>
  <i style="--mc-layer-color:#1D1D21;--mc-layer-mask:url('https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/overlays/banner/border.png')"></i>
</span>

<!-- 3. 原生 Web Components -->
<mc-slot item="netherite_sword" damage="320" enchanted></mc-slot>
<mc-chest kind="double"></mc-chest>
<mc-workstation kind="brewing"></mc-workstation>
<mc-book mode="read"></mc-book>
<mc-hud kind="full"></mc-hud>
```

`sdk/ui.js` 提供 10 个原生 Light DOM Web Components：`<mc-slot>`、`<mc-grid>`、`<mc-tooltip>`、`<mc-text>`、`<mc-inventory>`、`<mc-chest>`、`<mc-workstation>`（11 种操作台）、`<mc-book>`、`<mc-hud>`、`<mc-hotbar-nav>`，并导出 `configureMcUi`、`formatMcText`、`parseMcFormat`、`stripMcFormat`、`startMcObfuscation`、`CREATIVE_CATEGORIES`、`classifyCreativeCategory`。

### 4.5 `sdk/renderer.js`

纯 Three.js 渲染内核（`external: ["three"]`，需宿主通过 bundler 或 `<script type="importmap">` 提供 `"three"`）：

```js
import {
  mountInteractiveViewer,
  createStandardCubeModel,
} from "https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/sdk/renderer.js";

const viewer = mountInteractiveViewer(containerEl);
const model = await fetch("https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/models/blocks/oak_stairs.json").then((r) => r.json());
// 注意把 model.textures 里的相对路径转为完整 CDN URL 后传入：
await viewer.setModel(model);
```
