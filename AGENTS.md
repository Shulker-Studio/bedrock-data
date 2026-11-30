# AGENTS.md

Repository rules and non-obvious invariants for coding agents working in `bedrock-data`.

## Hard Invariants

- **Browser purity**: Keep `packages/schema`, `packages/codec`, `packages/resolver`, `packages/renderer`, `packages/ui`, and `packages/pack-parser/browser.ts` (including every transitive module it imports) free of `node:*` imports. Place Node filesystem, Puppeteer, and CLI code inside `scripts/`.
- **Relative `.ts` imports for Node 22+**: Cross-package imports inside `packages/`, `scripts/`, and `tests/` must use explicit relative `.ts` paths so `node --test` and `node ./scripts/...` run with native type stripping. Reserve `@shulker-studio/*` path aliases strictly for `web/src/` (`tsconfig.web.json` + `vite.config.ts`).
- **Strict TypeScript without `any`**: Keep zero `any` annotations or casts across `web/src/` and `packages/pack-parser/browser.ts`. Stay compatible with `erasableSyntaxOnly` and `verbatimModuleSyntax` (`tsconfig.json`).
- **Lean home page**: Keep `site-dist/index.html` free of eager `three`, `fflate`, and `pack-parser` imports. Lazy-load 3D viewers and pack tools only on demand.
- **Display vs share URL decoupling**: Runtime web fetches may append a short commit SHA when `ref === "data"` to bypass CDN branch caching (`web/src/hooks/useBedrockData.ts`), while user-copied links, commands, and generated SDK snippets must always output clean `@data` or `@v<tag>` references.
- **Branch separation & 50 MB budget**: Commit zero Mojang game textures or `data-dist/` outputs to `main`. Keep `data` branch output well below the 50 MB jsDelivr cap (`npm run verify:data`: 47 MB warn, 49 MB hard fail).

## Domain & Build Gotchas

- **Pure Bedrock textures vs Java geometry**: All textures, metadata, recipes, lang strings, and entity `.geo.json` models come exclusively from `Mojang/bedrock-samples`. Java `client.jar` (`assets/minecraft/{blockstates,models,items}`) supplies only vanilla 3D block geometry JSON missing from `bedrock-samples`; every rendered face still maps 100% to Bedrock textures.
- **Explicit local paths for `build-data.ts`**: When running `scripts/build-data.ts` with local directories, pass `--java-dir .cache/mcbe-assets/java-assets/assets/minecraft` and `--meta-dir .cache/mcbe-assets/bedrock-samples-main/metadata/vanilladata_modules`.
- **Immutable tags & `data` branch concurrency**: Never force-push existing `v*` tags. Both `.github/workflows/sync-sdk.yml` and `.github/workflows/update-data.yml` push to `data` — wait for `sync-sdk.yml` to finish after pushing `main` before manually dispatching `update-data.yml`.
- **Windows local cache seeding**: Populate `./data-dist` from `origin/data` via `git archive --format=zip origin/data -o .cache/data-origin.zip` then `tar -xf`; avoid piping binary `git archive --format=tar` through PowerShell `|`. Puppeteer/Edge batch rendering may also require running outside restricted sandboxes on Windows.

## Verification Gates

Run the verification set matching your change before finishing:
- **Any TypeScript / UI / parser change**: `npm run typecheck`, `npm test`, and `npm run build:web`
- **SDK runtime change** (`packages/{schema,codec,resolver,renderer,ui}/` or `scripts/build-sdk.ts`): also `npm run build:sdk`
- **Data pipeline / `data-dist` change** (`scripts/`): also `npm run verify:data`

## Reference Docs (Read On Demand)

- [`docs/api.md`](./docs/api.md) — read when modifying `meta.json`, `data/*`, `models/*`, `overlays/*`, or `sdk/*` public contracts.
- [`docs/architecture.md`](./docs/architecture.md) — read when modifying `packages/` boundaries, pack parsing, 3D geometry/rendering, or locating source/test files by feature area.
- [`docs/deployment.md`](./docs/deployment.md) — read when modifying `scripts/build-data.ts` flags, `.github/workflows/*`, or release tag / incremental cache workflows.
