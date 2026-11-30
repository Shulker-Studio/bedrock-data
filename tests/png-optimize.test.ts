import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decodePng, encodePng } from "../packages/pack-parser/image/png.ts";
import { optimizePngBuffer } from "../scripts/data/png-optimize.ts";

describe("png-optimize", () => {
  it("preserves exact RGBA pixels losslessly and never enlarges output", () => {
    const width = 32;
    const height = 32;
    const data = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        data[i] = (x * 8) & 0xff;
        data[i + 1] = (y * 8) & 0xff;
        data[i + 2] = ((x + y) * 4) & 0xff;
        data[i + 3] = 255;
      }
    }

    const basePng = encodePng({ width, height, data }, 1);
    const optimized = optimizePngBuffer(basePng);

    assert.ok(optimized.length <= basePng.length);
    const decoded = decodePng(optimized);
    assert.equal(decoded.width, width);
    assert.equal(decoded.height, height);
    assert.deepEqual([...decoded.data], [...data]);
  });
});

function makePixelArt(width: number, height: number, palette: number[][]): Uint8Array {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c = palette[(x + y) % palette.length];
      const i = (y * width + x) * 4;
      data[i] = c[0];
      data[i + 1] = c[1];
      data[i + 2] = c[2];
      data[i + 3] = c[3];
    }
  }
  return data;
}

describe("png-optimize 调色板 / RGB 编码", () => {
  const cases: Array<{ name: string; palette: number[][] }> = [
    { name: "2 色（1 bit 索引）", palette: [[0, 0, 0, 255], [255, 255, 255, 0]] },
    { name: "4 色（2 bit 索引）", palette: [[10, 20, 30, 255], [40, 50, 60, 255], [70, 80, 90, 128], [0, 0, 0, 0]] },
    {
      name: "16 色（4 bit 索引）",
      palette: Array.from({ length: 16 }, (_, i) => [i * 16, 255 - i * 16, i * 8, i === 0 ? 0 : 255]),
    },
    {
      name: "256 色（8 bit 索引）",
      palette: Array.from({ length: 256 }, (_, i) => [i, (i * 7) % 256, (i * 13) % 256, i < 32 ? 0 : 255]),
    },
  ];

  for (const c of cases) {
    it(`无损往返 ${c.name}`, () => {
      const width = 64;
      const height = 64;
      const data = makePixelArt(width, height, c.palette);
      const basePng = encodePng({ width, height, data });
      const optimized = optimizePngBuffer(basePng);
      const decoded = decodePng(optimized);
      assert.deepEqual([...decoded.data], [...data]);
      assert.ok(optimized.length <= basePng.length);
    });
  }

  it("完全不透明图像走 RGB 且比 RGBA 更小", () => {
    const width = 32;
    const height = 32;
    const data = new Uint8Array(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      const o = i * 4;
      data[o] = (i * 37) & 0xff;
      data[o + 1] = (i * 91) & 0xff;
      data[o + 2] = (i * 13) & 0xff;
      data[o + 3] = 255;
    }
    const basePng = encodePng({ width, height, data });
    const optimized = optimizePngBuffer(basePng);
    assert.ok(optimized.length < basePng.length);
    assert.deepEqual([...decodePng(optimized).data], [...data]);
  });

  it("颜色数超过 256 时回退到 RGBA/RGB 编码且仍然无损", () => {
    const width = 64;
    const height = 64;
    const data = new Uint8Array(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      const o = i * 4;
      data[o] = i & 0xff;
      data[o + 1] = (i >> 8) & 0xff;
      data[o + 2] = (i * 3) & 0xff;
      data[o + 3] = 255;
    }
    const basePng = encodePng({ width, height, data });
    const optimized = optimizePngBuffer(basePng);
    assert.deepEqual([...decodePng(optimized).data], [...data]);
  });
});
