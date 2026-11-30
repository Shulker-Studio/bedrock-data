import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import type { ResolveMapDocument } from "../packages/schema/index.ts";
import {
  type ParsedBedrockGeo,
  analyzeLayeredPacks,
  buildMemoryPackFromFiles,
  parseBedrockGeoJson,
  readImageDimensionsFromBytes,
  resolveGeoInheritance,
  splitMcaddonPackRoots,
} from "../packages/pack-parser/browser.ts";

function makeTga32(width: number, height: number, rgbaPixel: [number, number, number, number]): Uint8Array {
  const header = new Uint8Array(18);
  header[2] = 2;
  header[12] = width & 0xff;
  header[13] = (width >> 8) & 0xff;
  header[14] = height & 0xff;
  header[15] = (height >> 8) & 0xff;
  header[16] = 32;
  header[17] = 0x20;
  const out = new Uint8Array(18 + width * height * 4);
  out.set(header, 0);
  for (let i = 0; i < width * height; i++) {
    const o = 18 + i * 4;
    out[o] = rgbaPixel[2];
    out[o + 1] = rgbaPixel[1];
    out[o + 2] = rgbaPixel[0];
    out[o + 3] = rgbaPixel[3];
  }
  return out;
}

function makeFakePngBytes(width: number, height: number): Uint8Array {
  const buf = new Uint8Array(24);
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const view = new DataView(buf.buffer);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  return buf;
}

describe("pack-parser browser & layered Add-On analysis", () => {
  it("keeps browser entrypoint and all transitive modules free of node: imports", () => {
    const files = [
      "packages/pack-parser/browser.ts",
      "packages/pack-parser/vfs.ts",
      "packages/pack-parser/jsonc.ts",
      "packages/pack-parser/image/tga.ts",
      "packages/pack-parser/bedrock/geoCore.ts",
    ];
    for (const rel of files) {
      const content = fs.readFileSync(path.resolve(rel), "utf8");
      assert.equal(
        /(?:from|import)\s+["']node:/.test(content),
        false,
        `${rel} must not import node:* modules`
      );
    }
  });

  it("strips nested top-level folder wrappers and splits .mcaddon resource roots", () => {
    const enc = (s: string) => new TextEncoder().encode(s);
    const singlePack = buildMemoryPackFromFiles({
      "MyPack/manifest.json": enc(
        JSON.stringify({
          header: { name: "Nested Pack", version: [2, 1, 0] },
          modules: [{ type: "resources" }],
        })
      ),
      "MyPack/textures/items/custom_gem.png": makeFakePngBytes(16, 16),
      "__MACOSX/MyPack/._manifest.json": enc("junk"),
    });

    assert.equal(singlePack.rootPrefix, "MyPack");
    assert.equal(singlePack.manifest?.name, "Nested Pack");
    assert.equal(singlePack.manifest?.version, "2.1.0");
    assert.equal(singlePack.vfs.exists("textures/items/custom_gem.png"), true);
    assert.equal(singlePack.vfs.exists("manifest.json"), true);

    const addonRoots = splitMcaddonPackRoots({
      "addon_bp/manifest.json": enc(JSON.stringify({ modules: [{ type: "data" }] })),
      "addon_rp/manifest.json": enc(JSON.stringify({ modules: [{ type: "resources" }] })),
    });
    assert.deepEqual(addonRoots, ["addon_rp"]);
  });

  it("analyzes stacked texture override packs + custom entity .geo.json + custom block .geo.json", () => {
    const enc = (s: string) => new TextEncoder().encode(s);

    // Layer 0 (lower priority): overrides diamond_block + adds custom entity myaddon:crystal_golem with TGA texture
    const lowLayer = buildMemoryPackFromFiles({
      "LowPack/manifest.json": enc(
        JSON.stringify({ header: { name: "Low Base Pack", version: [1, 0, 0] }, modules: [{ type: "resources" }] })
      ),
      "LowPack/textures/blocks/diamond_block.png": makeFakePngBytes(16, 16),
      "LowPack/textures/entity/crystal_golem.tga": makeTga32(32, 32, [10, 200, 250, 255]),
      "LowPack/entity/crystal_golem.entity.json": enc(
        JSON.stringify({
          format_version: "1.10.0",
          "minecraft:client_entity": {
            description: {
              identifier: "myaddon:crystal_golem",
              textures: { default: "textures/entity/crystal_golem" },
              geometry: { default: "geometry.crystal_golem" },
            },
          },
        })
      ),
      "LowPack/models/entity/crystal_golem.geo.json": enc(
        JSON.stringify({
          format_version: "1.12.0",
          "minecraft:geometry": [
            {
              description: { identifier: "geometry.crystal_golem", texture_width: 32, texture_height: 32 },
              bones: [
                {
                  name: "body",
                  pivot: [0, 8, 0],
                  cubes: [{ origin: [-4, 0, -4], size: [8, 12, 8], uv: [0, 0] }],
                },
              ],
            },
          ],
        })
      ),
    });

    // Layer 1 (higher priority): overrides diamond_block again + adds custom block .geo.json + custom item
    const highLayer = buildMemoryPackFromFiles({
      "HighPack/manifest.json": enc(
        JSON.stringify({ header: { name: "High Override Pack", version: [1, 2, 0] }, modules: [{ type: "resources" }] })
      ),
      "HighPack/textures/blocks/diamond_block.png": makeFakePngBytes(32, 32),
      "HighPack/textures/blocks/pedestal.png": makeFakePngBytes(16, 16),
      "HighPack/models/blocks/pedestal.geo.json": enc(
        JSON.stringify({
          format_version: "1.12.0",
          "minecraft:geometry": [
            {
              description: { identifier: "geometry.pedestal", texture_width: 16, texture_height: 16 },
              bones: [
                {
                  name: "base",
                  pivot: [0, 0, 0],
                  cubes: [{ origin: [-6, 0, -6], size: [12, 4, 12], uv: [0, 0] }],
                },
              ],
            },
          ],
        })
      ),
      "HighPack/textures/items/ruby_sword.png": makeFakePngBytes(16, 16),
      "HighPack/textures/item_texture.json": enc(
        JSON.stringify({
          texture_data: {
            ruby_sword: { textures: "textures/items/ruby_sword" },
          },
        })
      ),
      "HighPack/texts/zh_CN.lang": enc(
        [
          "entity.myaddon:crystal_golem.name=水晶傀儡",
          "item.ruby_sword.name=红宝石剑",
        ].join("\n")
      ),
    });

    const mockResolveMap: ResolveMapDocument = {
      version: "1.26.60.5",
      generatedAt: "2026-11-30T00:00:00.000Z",
      sizes: [128],
      imageDirs: { "128": "icons/128" },
      icons: ["diamond_block"],
      blocks: [],
      entities: ["creeper"],
      aliases: {},
      aux: {},
      potions: [],
      textures: {
        diamond_block: "textures/blocks/diamond_block",
      },
    };

    const result = analyzeLayeredPacks(
      [
        { id: "low", name: "Low Base Pack", vfs: lowLayer.vfs, manifest: lowLayer.manifest },
        { id: "high", name: "High Override Pack", vfs: highLayer.vfs, manifest: highLayer.manifest },
      ],
      {
        resolveMap: mockResolveMap,
        names: { diamond_block: "钻石块" },
      }
    );

    const diamond = result.entries.find((e) => e.kind === "block" && e.id === "diamond_block");
    assert.ok(diamond);
    assert.equal(diamond.status, "override");
    assert.equal(diamond.displayName, "钻石块");
    // Higher-priority layer owns the final overridden diamond_block texture
    assert.equal(diamond.sourcePackName, "High Override Pack");
    assert.equal(diamond.blockFaces?.up?.kind, "png-data-url");

    const golem = result.entries.find((e) => e.kind === "entity" && e.id === "myaddon:crystal_golem");
    assert.ok(golem);
    assert.equal(golem.status, "custom");
    assert.equal(golem.displayName, "水晶傀儡");
    assert.equal(golem.entityModel?.type, "entity3d");
    assert.equal(golem.entityModel?.bones.length, 1);
    assert.equal(golem.entityModel?.textureAsset.kind, "rgba-base64");

    const pedestal = result.entries.find((e) => e.kind === "block" && e.id === "pedestal");
    assert.ok(pedestal);
    assert.equal(pedestal.status, "custom");
    assert.equal(pedestal.entityModel?.type, "entity3d");

    const sword = result.entries.find((e) => e.kind === "item" && e.id === "ruby_sword");
    assert.ok(sword);
    assert.equal(sword.status, "custom");
    assert.equal(sword.displayName, "红宝石剑");
    assert.equal(sword.spriteSource?.kind, "png-data-url");
  });

  it("handles legacy 1.8 .geo.json inheritance and reads PNG/TGA dimensions without Buffer", () => {
    const geos = parseBedrockGeoJson({
      "geometry.parent_mob": {
        texturewidth: 64,
        textureheight: 32,
        bones: [{ name: "body", pivot: [0, 0, 0], cubes: [{ origin: [-2, 0, -2], size: [4, 4, 4], uv: [0, 0] }] }],
      },
      "geometry.child_mob:geometry.parent_mob": {
        bones: [{ name: "hat", pivot: [0, 6, 0], cubes: [{ origin: [-3, 4, -3], size: [6, 2, 6], uv: [0, 16] }] }],
      },
    });
    const map = new Map<string, ParsedBedrockGeo>(geos.map((g) => [g.identifier, g]));
    const resolved = resolveGeoInheritance(map, "geometry.child_mob");
    assert.ok(resolved);
    assert.equal(resolved.textureWidth, 64);
    assert.equal(resolved.textureHeight, 32);
    assert.equal(resolved.bones.length, 2);

    assert.deepEqual(readImageDimensionsFromBytes(makeFakePngBytes(64, 128), "png"), { width: 64, height: 128 });
    assert.deepEqual(readImageDimensionsFromBytes(makeTga32(32, 16, [0, 0, 0, 255]), "tga"), {
      width: 32,
      height: 16,
    });
  });
});
