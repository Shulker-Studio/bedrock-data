import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  LayeredPackFileSystem,
  MemoryPackFileSystem,
  decodePng,
  decodeTga,
  encodePng,
  parseJsonWithComments,
  readJsoncFromVfs,
} from "../packages/pack-parser/index.ts";
import { renderSprite2DMultiSize } from "../scripts/data/sprite2d.ts";

describe("pack-parser", () => {
  it("supports MemoryPackFileSystem and LayeredPackFileSystem overrides", () => {
    const base = new MemoryPackFileSystem({
      "blocks.json": JSON.stringify({ stone: { textures: "stone" } }),
      "textures/blocks/stone.png": new Uint8Array([1, 2, 3]),
    });
    const override = new MemoryPackFileSystem({
      "textures/blocks/stone.png": new Uint8Array([9, 8, 7]),
      "textures/blocks/custom.png": new Uint8Array([4, 5, 6]),
    });
    const layered = new LayeredPackFileSystem([base, override]);

    assert.equal(layered.exists("blocks.json"), true);
    assert.deepEqual(layered.readBinary("textures/blocks/stone.png"), new Uint8Array([9, 8, 7]));
    assert.deepEqual(layered.listFiles("textures", [".png"]), [
      "textures/blocks/custom.png",
      "textures/blocks/stone.png",
    ]);
    assert.deepEqual(readJsoncFromVfs<{ stone: { textures: string } }>(layered, "blocks.json"), {
      stone: { textures: "stone" },
    });
  });

  it("parses JSON with BOM, line/block comments, trailing commas, and string URLs", () => {
    const raw = `\uFEFF{
      // line comment
      "url": "https://example.com/a//b", /* block comment */
      "nums": [1, 2,],
    }`;
    assert.deepEqual(parseJsonWithComments(raw), {
      url: "https://example.com/a//b",
      nums: [1, 2],
    });
  });

  it("decodes uncompressed and RLE 32-bit BGRA TGA images", () => {
    // 2x2 uncompressed BGRA top-origin
    const unc = new Uint8Array(18 + 16);
    unc[2] = 2;
    unc[12] = 2;
    unc[14] = 2;
    unc[16] = 32;
    unc[17] = 0x20;
    // Pixel 0: B=10, G=20, R=30, A=255 -> RGBA(30,20,10,255)
    unc.set([10, 20, 30, 255, 0, 255, 0, 128, 255, 0, 0, 255, 0, 0, 255, 255], 18);
    const decodedUnc = decodeTga(unc);
    assert.equal(decodedUnc.width, 2);
    assert.equal(decodedUnc.height, 2);
    assert.deepEqual([...decodedUnc.rgba.subarray(0, 8)], [30, 20, 10, 255, 0, 255, 0, 128]);

    // 2x2 RLE packet (header 0x83 = run of 4 identical pixels)
    const rle = new Uint8Array(18 + 5);
    rle[2] = 10;
    rle[12] = 2;
    rle[14] = 2;
    rle[16] = 32;
    rle[17] = 0x20;
    rle[18] = 0x83;
    rle.set([50, 60, 70, 255], 19);
    const decodedRle = decodeTga(rle);
    assert.deepEqual([...decodedRle.rgba.subarray(0, 8)], [70, 60, 50, 255, 70, 60, 50, 255]);
  });

  it("roundtrips 2x2 RGBA image via encodePng / decodePng", () => {
    const pixels = new Uint8Array([
      255, 0, 0, 255, 0, 255, 0, 255,
      0, 0, 255, 128, 255, 255, 255, 0,
    ]);
    const png = encodePng({ width: 2, height: 2, data: pixels });
    const out = decodePng(png);
    assert.equal(out.width, 2);
    assert.equal(out.height, 2);
    assert.deepEqual([...out.data], [...pixels]);
  });

  it("renders sprite2d across multiple sizes in pure Node with tint and strip cropping", () => {
    // 2x4 vertical animated strip (2 frames of 2x2): top frame white, bottom frame black
    const strip = new Uint8Array(2 * 4 * 4);
    for (let i = 0; i < 4; i++) {
      strip.set([255, 255, 255, 255], i * 4); // frame 0: white
      strip.set([0, 0, 0, 255], (4 + i) * 4); // frame 1: black
    }
    const pngMap = renderSprite2DMultiSize(
      {
        id: "test_sprite",
        type: "sprite2d",
        source: "unit-test",
        textureOriginSummary: "bedrock-tex",
        tintColor: 0x00ff00,
        asset: {
          kind: "rgba-base64",
          width: 2,
          height: 4,
          rgbaBase64: Buffer.from(strip).toString("base64"),
        },
      },
      [64, 32]
    );

    assert.equal(pngMap.size, 2);
    const img64 = decodePng(pngMap.get(64)!);
    const img32 = decodePng(pngMap.get(32)!);
    assert.equal(img64.width, 64);
    assert.equal(img64.height, 64);
    assert.equal(img32.width, 32);
    assert.equal(img32.height, 32);
    // Center pixel should be tinted green (0, 255, 0, 255) from frame 0, never black from frame 1
    const cIdx = (32 * 64 + 32) * 4;
    assert.deepEqual([...img64.data.subarray(cIdx, cIdx + 4)], [0, 255, 0, 255]);
  });
});
