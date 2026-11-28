# mcbe_identifier

基于 Mojang 官方 `bedrock-samples` 的 Minecraft 基岩版（MCBE）数据值与 3D/2D 图标自动生成项目。

## 分支结构

| 分支 | 作用 | 内容 |
| --- | --- | --- |
| **`main`** | 纯生成器源码 | `src/`（Node 22+ 原生 TS 渲染管线）、`web/`（预览网页源码）、GitHub Actions 工作流 |
| **`data`** | 纯资源产物分支（所有 `v*` Tag 均打在此分支） | `zh_CN.json` / `zh_TW.json` / `en_US.json` / `meta.json` + 三档分辨率图标 `images/` (128px)、`images_64/` (64px)、`images_32/` (32px) |
| **`gh-pages`** | 静态网页预览分支（直连 GitHub Pages） | `index.html`，实时从 `data` 分支或任意历史版本 `v*` Tag 读取 JSON 与图标 |

## 数据分类（`zh_CN.json` / `zh_TW.json` / `en_US.json`）

- `block`：放置态 3D 方块（技术性标记方块如屏障、结构空位、光照方块保持 2D 图标）
- `item`：基岩版物品栏原生 2D/3D 外观
- `entity`：基岩版 `.geo.json` 原生 3D 实体渲染
- `biome`：官方 `mojang-biomes.json` 生物群系 ID 与译名
- `effect`：官方 `mojang-effects.json` 状态效果 ID 与译名
- `enchant`：官方 `mojang-enchantments.json` 魔咒 ID 与译名
- `particle`：官方 `resource_pack/particles/*.json` 粒子标识符与译名

## 直接引用资源（CDN / Raw）

将 `<ref>` 替换为 `data`（最新）或具体版本 Tag（例如 `v1.26.66`）：

- jsDelivr CDN：`https://cdn.jsdelivr.net/gh/LeafKnife/mcbe_identifier@<ref>/zh_CN.json`
- 图标直链：`https://cdn.jsdelivr.net/gh/LeafKnife/mcbe_identifier@<ref>/images/entity/creeper.png`（可选 `images/` 128px、`images_64/` 64px、`images_32/` 32px）
- GitHub Raw：`https://raw.githubusercontent.com/LeafKnife/mcbe_identifier/<ref>/zh_CN.json`

## 本地运行（需要 Node.js >= 22.18）

```bash
npm ci
npm run typecheck
npm run generate
```

生成结果默认输出到 `./data-dist/`（已加入 `.gitignore`）。

## GitHub Pages 配置

在 GitHub 仓库 **Settings → Pages → Build and deployment** 中将 Source 设为 **Deploy from a branch**，选择 `gh-pages` 分支的 `/ (root)` 目录即可上线在线预览。
