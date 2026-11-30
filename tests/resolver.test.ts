import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ResolveMapDocument } from "../packages/schema/index.ts";
import {
  createBedrockResolver,
  resolveIcon,
  resolveTexturePath,
  resolveTexturePaths,
} from "../packages/resolver/index.ts";

const MOCK_MAP: ResolveMapDocument = {
  version: "1.26.60.5",
  generatedAt: "2026-11-30T00:00:00.000Z",
  layout: "flat",
  sizes: [256, 128, 64, 48],
  imageDirs: {
    "48": "images_48",
    "64": "images_64",
    "128": "images_128",
    "256": "images_256",
  },
  icons: [
    "red_wool",
    "light_gray_wool",
    "potion_wind_charged",
    "oak_door",
    "stone",
    "diamond_chestplate",
  ],
  blocks: ["oak_door"],
  entities: ["creeper"],
  aliases: {
    stonecutter_block: "stonecutter",
  },
  aux: {
    wool: { "14": "red_wool" },
    potion: { "43": "potion_wind_charged" },
  },
  potions: [],
  overlays: {
    glint: "overlays/glint.png",
    trims: {
      dir: "overlays/trims",
      slots: ["helmet", "chestplate", "leggings", "boots"],
      palettes: ["gold", "diamond", "diamond_darker"],
    },
    banner: {
      dir: "overlays/banner",
      base: "overlays/banner/base.png",
      patterns: ["creeper", "border"],
      shortCodes: { cre: "creeper", bo: "border" },
      colors: { black: "#1D1D21", yellow: "#FED83D", white: "#F9FFFE" },
      colorOrder: ["black", "red", "green", "brown", "blue", "purple", "cyan", "light_gray", "gray", "pink", "lime", "yellow", "light_blue", "magenta", "orange", "white"],
    },
    ui: {
      dir: "overlays/ui",
      effectsDir: "overlays/ui/effects",
      assets: ["cell_image"],
      effects: ["speed"],
      effectAliases: { swiftness: "speed" },
    },
  },
  textures: {
    compass: "textures/items/compass_item",
    furnace: {
      front: "textures/blocks/furnace_front_off",
      up_down: "textures/blocks/furnace_top",
      side: "textures/blocks/furnace_side",
    },
  },
};

describe("resolver", () => {
  it("resolves legacy aux IDs, silver aliases, placed block priority, entities, and size snapping", () => {
    assert.equal(resolveIcon(MOCK_MAP, "minecraft:wool", 14, 128)?.relativePath, "images_128/red_wool.png");
    assert.equal(resolveIcon(MOCK_MAP, "potion:43", 0, 64)?.relativePath, "images_64/potion_wind_charged.png");
    assert.equal(resolveIcon(MOCK_MAP, "silver_wool", 0, 120)?.relativePath, "images_128/light_gray_wool.png");
    assert.equal(resolveIcon(MOCK_MAP, "oak_door", 0, 128)?.relativePath, "images_128/oak_door.png");
    assert.equal(resolveIcon(MOCK_MAP, "oak_door", 0, 128, { type: "block" })?.relativePath, "images_128/block/oak_door.png");
    assert.equal(resolveIcon(MOCK_MAP, "stone", 0, 128, { type: "block" })?.relativePath, "images_128/stone.png");
    assert.equal(resolveIcon(MOCK_MAP, "creeper", 0, 256, { type: "entity" })?.relativePath, "images_256/entity/creeper.png");
  });

  it("resolves resource-pack texture paths and face aliases", () => {
    assert.deepEqual(resolveTexturePaths(MOCK_MAP, "compass"), { default: "textures/items/compass_item" });
    assert.equal(resolveTexturePath(MOCK_MAP, "furnace"), "textures/blocks/furnace_front_off");
    assert.equal(resolveTexturePath(MOCK_MAP, "furnace", 0, "top"), "textures/blocks/furnace_top");
    assert.equal(resolveTexturePath(MOCK_MAP, "furnace", 0, "bottom"), "textures/blocks/furnace_top");
  });

  it("creates BedrockResolver and resolves URLs for trims, banners, UI, and effects", async () => {
    const bedrock = await createBedrockResolver({
      baseUrl: "https://cdn.example.com/bedrock-data@data",
      map: MOCK_MAP,
    });

    assert.equal(bedrock.iconUrl("wool", 14, 128), "https://cdn.example.com/bedrock-data@data/images_128/red_wool.png");
    assert.equal(
      bedrock.textureUrl("furnace", 0, "top"),
      "https://cdn.example.com/bedrock-data@data/textures/blocks/furnace_top.png"
    );
    assert.equal(
      bedrock.trimUrl("diamond_chestplate", "diamond"),
      "https://cdn.example.com/bedrock-data@data/overlays/trims/chestplate_diamond_darker.png"
    );
    assert.equal(
      bedrock.trimUrl("diamond_chestplate", "gold_ingot"),
      "https://cdn.example.com/bedrock-data@data/overlays/trims/chestplate_gold.png"
    );
    assert.equal(
      bedrock.bannerPatternUrl("cre"),
      "https://cdn.example.com/bedrock-data@data/overlays/banner/creeper.png"
    );
    assert.equal(bedrock.bannerColorHex(11), "#FED83D");
    assert.deepEqual(bedrock.bannerLayers([{ pattern: "bo", color: 0 }]), [
      {
        pattern: "border",
        colorHex: "#1D1D21",
        maskUrl: "https://cdn.example.com/bedrock-data@data/overlays/banner/border.png",
      },
    ]);
    assert.equal(bedrock.uiUrl("cell_image"), "https://cdn.example.com/bedrock-data@data/overlays/ui/cell_image.png");
    assert.equal(bedrock.effectUrl("swiftness"), "https://cdn.example.com/bedrock-data@data/overlays/ui/effects/speed.png");
  });
});
