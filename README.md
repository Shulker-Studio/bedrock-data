# bedrock-data

基于 Mojang 官方资源的 Minecraft 基岩版（Minecraft: Bedrock Edition）数据值、多语言译名与多分辨率 3D/2D 图标自动生成项目。

- **在线预览**：https://shulker-studio.github.io/bedrock-data/
- **仓库地址**：https://github.com/Shulker-Studio/bedrock-data

---

## 分支与版本结构

| 分支 / Tag | 定位 | 内容 |
| --- | --- | --- |
| **`main`** | 纯生成器源码 | `src/`（Node.js 22.18+ 原生 TypeScript 渲染管线）、`web/`（静态预览页源码）、`scripts/`（CI 脚本）、`.github/workflows/` |
| **`data`** | 纯资源产物分支 | `zh_CN.json`、`zh_TW.json`、`en_US.json`、`meta.json`、`render-hashes.json` 及四档分辨率图标目录（`images_256/`、`images_128/`、`images_64/`、`images_48/`） |
| **`v*` Tag** | 版本快照 | 所有版本标签（如 `v1.26.60`）均直接打在 `data` 分支对应提交上，不额外发布 GitHub Release |
| **`gh-pages`** | 在线预览分支 | 仅含 `index.html` 与 `.nojekyll`，打开时实时从 `data` 分支或所选 `v*` Tag 读取 JSON 与图标 |

---

## 数据内容与分辨率规格

### 1. 数据分类（`zh_CN.json` / `zh_TW.json` / `en_US.json`）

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
| `images_48/` | 48×48 | 紧凑表格、移动端小图标 |
| `images_64/` | 64×64 | 通用列表、机器人卡片、常规网页网格 |
| `images_128/` | 128×128 | 高清卡片、Retina 屏幕展示 |
| `images_256/` | 256×256 | 详情弹窗、高清素材、Wiki 信息框级展示 |

图标路径格式统一为：`images_<size>/<block|item|entity>/<namespace>.png`。

---

## CDN 与直链使用方法

将下方 URL 中的 `<ref>` 替换为：
- **`data`**：始终指向最新版本（适合展示页或自动跟随更新）
- **具体 Tag（如 `v1.26.60`）**：锁定某个 MCBE 版本（**生产环境推荐**，CDN 长期强缓存且不会因版本变更破坏结构）

### 1. jsDelivr CDN（推荐，支持全球加速与 CORS）

| 资源 | URL 模板 |
| --- | --- |
| 简体中文 JSON | `https://cdn.jsdelivr.net/gh/Shulker-Studio/bedrock-data@<ref>/zh_CN.json` |
| 繁體中文 JSON | `https://cdn.jsdelivr.net/gh/Shulker-Studio/bedrock-data@<ref>/zh_TW.json` |
| English JSON | `https://cdn.jsdelivr.net/gh/Shulker-Studio/bedrock-data@<ref>/en_US.json` |
| 版本元信息 | `https://cdn.jsdelivr.net/gh/Shulker-Studio/bedrock-data@<ref>/meta.json` |
| 方块图标 | `https://cdn.jsdelivr.net/gh/Shulker-Studio/bedrock-data@<ref>/images_128/block/grass_block.png` |
| 物品图标 | `https://cdn.jsdelivr.net/gh/Shulker-Studio/bedrock-data@<ref>/images_64/item/diamond_sword.png` |
| 实体图标 | `https://cdn.jsdelivr.net/gh/Shulker-Studio/bedrock-data@<ref>/images_256/entity/creeper.png` |

### 2. GitHub Raw（备用源，实时无 CDN 缓存延迟）

- JSON：`https://raw.githubusercontent.com/Shulker-Studio/bedrock-data/<ref>/zh_CN.json`
- 图标：`https://raw.githubusercontent.com/Shulker-Studio/bedrock-data/<ref>/images_128/entity/creeper.png`

### 3. 整包离线下载

直接下载对应版本 Tag 的压缩包（仅包含当版 JSON 与 4 档图标）：

```text
https://github.com/Shulker-Studio/bedrock-data/archive/refs/tags/v1.26.60.zip
```

### 4. 代码调用示例

```js
const REF = "v1.26.60"; // 或 "data" 获取最新
const BASE = `https://cdn.jsdelivr.net/gh/Shulker-Studio/bedrock-data@${REF}`;

const data = await fetch(`${BASE}/zh_CN.json`).then((r) => r.json());
const iconUrl = (category, namespace, size = 128) =>
  `${BASE}/images_${size}/${category}/${namespace}.png`;

console.log(data.block[0], iconUrl("block", "grass_block", 128));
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
  - **增量发布**：检测到新版本时执行增量渲染，通过 `scripts/publish-data.sh` 推送至 `data` 分支并在该提交上打 `v<version>` Tag；
  - **手动触发**：支持在 Actions 页面使用 `workflow_dispatch`，可选填 `version`（手动指定版本号）或勾选 `force`（即使 Tag 已存在也强制重跑）。
- **`.github/workflows/deploy-web.yml`**（`Deploy Web Preview`）
  - 监听 `main` 分支的 `web/**`、`scripts/deploy-web.sh` 及工作流自身变更，自动通过 `scripts/deploy-web.sh` 同步静态网页到 `gh-pages` 分支，也支持手动触发。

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
npm run generate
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
