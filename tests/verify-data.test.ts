import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, it } from "node:test";
import { verifyDataDist } from "../scripts/verify-data.ts";

const tempDirs: string[] = [];

function writeFile(filePath: string, content: string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, "utf8");
}

function createValidFixture(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bedrock-verify-data-"));
  tempDirs.push(root);

  const meta = {
    schemaVersion: 1,
    bedrockVersion: "1.26.60.5",
    dataRevision: 1,
    rendererVersion: "v2",
    generatedAt: "2026-11-30T00:00:00.000Z",
    paths: {
      locales: {
        zh_CN: "data/locales/zh_CN.json",
        zh_TW: "data/locales/zh_TW.json",
        en_US: "data/locales/en_US.json",
      },
      resolveMap: "data/resolve-map.json",
      recipes: "data/recipes.json",
      renderHashes: "data/render-hashes.json",
      icons: {
        "48": "icons/48",
        "64": "icons/64",
        "128": "icons/128",
        "256": "icons/256",
      },
      textures: "textures",
      overlays: "overlays",
      trims3d: "overlays/trims3d",
      models: {
        blocks: "models/blocks",
        entities: "models/entities",
      },
      sdk: {
        resolver: "sdk/resolver.js",
        durability: "sdk/durability.js",
        codec: "sdk/codec.js",
        ui: "sdk/ui.js",
        overlaysCss: "sdk/overlays.css",
        uiComponentsCss: "sdk/ui-components.css",
        renderer: "sdk/renderer.js",
      },
    },
    counts: {
      block: 1,
      item: 1,
      entity: 1,
      biome: 0,
      effect: 0,
      enchant: 0,
      potionAux: 0,
      itemVariants: 0,
      recipes: 0,
    },
  };

  writeFile(path.join(root, "meta.json"), JSON.stringify(meta));
  for (const loc of ["zh_CN", "zh_TW", "en_US"]) {
    writeFile(
      path.join(root, `data/locales/${loc}.json`),
      JSON.stringify({ item: [], block: [], entity: [] })
    );
  }
  writeFile(path.join(root, "data/resolve-map.json"), JSON.stringify({ icons: ["diamond"] }));
  writeFile(path.join(root, "data/recipes.json"), JSON.stringify({ byOutput: {} }));
  writeFile(path.join(root, "data/render-hashes.json"), JSON.stringify({ items: {} }));

  for (const sz of ["48", "64", "128", "256"]) {
    writeFile(path.join(root, `icons/${sz}/diamond.png`), "png");
  }
  writeFile(path.join(root, "textures/items/diamond.png"), "png");
  writeFile(path.join(root, "overlays/glint.png"), "png");
  writeFile(
    path.join(root, "overlays/trims3d/manifest.json"),
    JSON.stringify({ palettesJson: "palettes.json", patternsDir: "patterns", armorDir: "armor" })
  );
  writeFile(path.join(root, "overlays/trims3d/palettes.json"), JSON.stringify({ key: [], palettes: {} }));

  for (const rel of Object.values(meta.paths.sdk)) {
    writeFile(path.join(root, rel), "export {};\n");
  }

  writeFile(
    path.join(root, "models/blocks/oak_stairs.json"),
    JSON.stringify({
      id: "oak_stairs",
      type: "block3d",
      textures: { up: { kind: "url", url: "textures/blocks/planks_oak.png" } },
    })
  );
  writeFile(
    path.join(root, "models/entities/creeper.json"),
    JSON.stringify({
      id: "creeper",
      type: "entity3d",
      textureAsset: { kind: "url", url: "textures/entity/creeper/creeper.png" },
    })
  );

  return root;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("verify-data", () => {
  it("passes on a valid schema v1 fixture", () => {
    const dir = createValidFixture();
    const report = verifyDataDist(dir);
    assert.equal(report.ok, true, report.errors.join("\n"));
    assert.equal(report.warnings.length, 0);
    assert.equal(report.scannedModelFiles, 2);
  });

  it("emits warning above warnMb and fails above maxMb", () => {
    const dir = createValidFixture();
    const warnReport = verifyDataDist(dir, { warnMb: 0.0001, maxMb: 1 });
    assert.equal(warnReport.ok, true);
    assert.equal(warnReport.warnings.length, 1);

    const failReport = verifyDataDist(dir, { warnMb: 0.00001, maxMb: 0.0001 });
    assert.equal(failReport.ok, false);
    assert.ok(failReport.errors.some((e) => e.includes("exceeds")));
  });

  it("detects schema version mismatch, missing SDK artifact, and corrupt JSON", () => {
    const dir = createValidFixture();
    const metaPath = path.join(dir, "meta.json");
    const meta = JSON.parse(fs.readFileSync(metaPath, "utf8")) as { schemaVersion: number };
    meta.schemaVersion = 2;
    fs.writeFileSync(metaPath, JSON.stringify(meta));
    fs.rmSync(path.join(dir, "sdk/renderer.js"));
    fs.writeFileSync(path.join(dir, "overlays/trims3d/manifest.json"), "{broken");
    fs.writeFileSync(path.join(dir, "data/locales/zh_CN.json"), "{broken");

    const report = verifyDataDist(dir);
    assert.equal(report.ok, false);
    assert.ok(report.errors.some((e) => e.includes("schemaVersion")));
    assert.ok(report.errors.some((e) => e.includes("paths.sdk.renderer")));
    assert.ok(report.errors.some((e) => e.includes("trims3d/manifest.json")));
    assert.ok(report.errors.some((e) => e.includes("paths.locales.zh_CN")));
  });

  it("rejects inline data:image, host absolute paths, file:// URLs, and .tga paths in model JSONs", () => {
    const cases: Array<{ label: string; value: string; expectSub: string }> = [
      { label: "data-url", value: "data:image/png;base64,AAAA", expectSub: "data:image" },
      { label: "win-path", value: "C:\\Users\\dev\\tex.png", expectSub: "Windows absolute path" },
      { label: "unix-path", value: "/home/runner/work/tex.png", expectSub: "Unix host absolute path" },
      { label: "file-url", value: "file:///tmp/tex.png", expectSub: "file:// URL" },
      { label: "tga-path", value: "textures/blocks/dirt.tga", expectSub: ".tga texture reference" },
    ];

    for (const c of cases) {
      const dir = createValidFixture();
      writeFile(
        path.join(dir, "models/blocks/bad.json"),
        JSON.stringify({ id: c.label, textures: { up: { kind: "url", url: c.value } } })
      );
      const report = verifyDataDist(dir);
      assert.equal(report.ok, false, `Expected failure for ${c.label}`);
      assert.ok(
        report.errors.some((e) => e.includes(c.expectSub)),
        `Expected "${c.expectSub}" in errors for ${c.label}, got: ${report.errors.join("; ")}`
      );
    }
  });

  it("passes against local ./data-dist when present", () => {
    const localDist = path.resolve("data-dist");
    if (!fs.existsSync(localDist)) return;
    const report = verifyDataDist(localDist);
    assert.equal(report.ok, true, report.errors.join("\n"));
    assert.ok(report.scannedModelFiles > 0);
  });
});
