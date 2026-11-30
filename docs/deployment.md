# bedrock-data 部署、CI 与本地运行指南

> 本文档涵盖本地环境搭建、数据构建 CLI 参数、GitHub Actions 权限配置与三条自动化工作流说明。

---

## 1. 环境要求与常用命令

- **Node.js**：`>= 22.18.0`（项目直接使用原生 TypeScript 类型剥离运行脚本与 `node --test`，无需预编译步骤）
- **无头浏览器（仅完整生成 `build:data` 需要）**：Google Chrome / Microsoft Edge / Chromium（供 `puppeteer-core` 使用）

```bash
npm ci               # 安装依赖
npm run typecheck    # 同时校验 Node 侧（tsconfig.json）与前端（tsconfig.web.json）
npm test             # 运行 tests/*.test.ts 原生单元测试
npm run build:sdk    # 构建 sdk-dist/（7 个 ESM 与 CSS 产物）
npm run build:data   # 拉取资源、增量渲染并生成 schemaVersion: 1 产物到 data-dist/
npm run dev:web      # 启动 Vite 热更新预览站（自动将本地 ./data-dist 挂载为 /data）
npm run build:web    # 构建生产静态站点到 site-dist/
npm run preview:web  # 本地预览 site-dist/
```

---

## 2. `scripts/build-data.ts` 主要参数

默认输出目录为 `./data-dist`（已在 `.gitignore` 中忽略）。

| 参数 | 说明 |
| --- | --- |
| `--auto-download` | 自动下载并缓存 Mojang `bedrock-samples` 与 Java `client.jar` |
| `--bedrock-dir <dir>` / `--java-dir <dir>` / `--meta-dir <dir>` | 手动指定本地资源包、Java 客户端资源及元数据目录 |
| `--cache-dir <dir>` | 资产缓存目录（默认 `.cache/mcbe-assets`） |
| `--force-refresh` | 忽略本地缓存重新拉取上游资产 |
| `--out <dir>` | 指定输出目录 |
| `--reuse-dir <dir>` | 指定上一版 `data` 目录，按 `render-hashes.json` 字节级复用未变更 PNG |
| `--size <px>` / `--sizes <list>` | 输出单档或多档分辨率（常用 `256,128,64,48`） |
| `--export-bedatavalue` | 导出完整 `schemaVersion: 1` 目录：`meta.json`、`data/`、`sdk/`、`icons/`、`textures/`、`overlays/`、`models/` |
| `--data-revision <n>` | 写入 `meta.json` 的 `dataRevision` 修订序号（默认 `1`） |
| `--only <ids>` | 仅处理指定样本（逗号分隔，如 `block:grass_block,item:diamond_sword,entity:creeper`） |
| `--entities-only` | 仅渲染实体条目 |
| `--dry-run` | 仅统计审计，不写 PNG |

常用开发示例：

```bash
# 1. 全量增量构建
node ./scripts/build-data.ts --auto-download --out ./data-dist --reuse-dir ./prev-data --sizes 256,128,64,48 --export-bedatavalue

# 2. 抽样调试单个方块/物品/实体（跳过无关条目）
node ./scripts/build-data.ts --auto-download --out ./preview-v1 --sizes 128,64 --export-bedatavalue --only block:oak_stairs,item:diamond_sword,entity:creeper
```

`scripts/build-sdk.ts` 支持 `--out <dir>`（默认 `./sdk-dist`）。

---

## 3. GitHub Actions 与 Pages 配置

所有工作流均仅使用 GitHub 自动注入的 `GITHUB_TOKEN`，**无需配置额外 Secret 或 PAT**。

### 3.1 仓库权限（首次启用必做）

1. **开启 Actions 写入权限**：
   - 进入仓库 **Settings -> Actions -> General**；
   - **Actions permissions** 选择 `Allow all actions and reusable workflows`；
   - **Workflow permissions** 选择 **`Read and write permissions`** 并保存。
   - 若仓库在 Organization（如 `Shulker-Studio`）下，需在组织级 **Org Settings -> Actions -> General** 放开相同权限。
2. **开启 GitHub Pages**：
   - 进入 **Settings -> Pages -> Build and deployment**；
   - **Source** 选择 **`Deploy from a branch`**；
   - **Branch** 选择 **`gh-pages`**、目录选择 **`/ (root)`** 并保存。
3. **分支保护规则注意事项**：
   - 如需保护 `main` 分支，请勿限制 `github-actions[bot]` 推送 `data` 分支、`gh-pages` 分支及新建 `v*` Tag。

### 3.2 三条工作流职责

| 工作流 | 脚本 | 触发条件 | 说明 |
| --- | --- | --- | --- |
| `.github/workflows/update-data.yml` | `scripts/ci/check-version.sh`、`detect-chrome.sh`、`fetch-prev-data.sh`、`publish-data.sh` | 每日 `02:00 UTC` 或 `workflow_dispatch`（`version` / `force` / `publish_tag`） | 检测 Mojang 官方最新 MCBE 版本；执行 `typecheck` + `test` + 增量 `build-data.ts`；推送 `data` 分支并在满足规则时打不可变 Tag |
| `.github/workflows/sync-sdk.yml` | `scripts/ci/sync-sdk.sh` | `main` 上修改 `packages/{schema,codec,resolver,renderer,ui}/**` 或 `scripts/build-sdk.ts` 或 `workflow_dispatch` | 不下载游戏资源、不启动 Chrome；拉取现有 `data` 分支，运行 `build:sdk` 覆盖 `sdk/*` 后推送 |
| `.github/workflows/deploy-web.yml` | `scripts/ci/deploy-web.sh` | `main` 上修改 `web/**`、`packages/**`、`vite.config.ts`、`package*.json` 或 `workflow_dispatch` | 运行 `typecheck` + `test` + `build:web`，同步 `site-dist/` 至 `gh-pages` 分支 |

### 3.3 不可变版本 Tag 规范

由 `scripts/ci/check-version.sh` 与 `scripts/ci/publish-data.sh` 共同保证：
- 禁止对已发布的 Tag 执行 `git push --force`，以免破坏 jsDelivr 全球边缘缓存一致性；
- 当检测版本 `<ver>` 尚未存在 `v<ver>` 时，首次发布 `v<ver>`（`dataRevision = 1`）；
- 当 `force=true` 且 `publish_tag=true` 时，若 `v<ver>` 已存在，自动递增生成不可变修订 Tag `v<ver>-r2`、`v<ver>-r3`...（并对应递升 `dataRevision`）；
- 仅 `sync-sdk.yml` 或日常只重跑数据时默认只滚动推进 `data` 分支，不额外打 Tag。
