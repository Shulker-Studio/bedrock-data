import { decodePng, encodePng } from "../../packages/pack-parser/image/png.ts";
import type { Sprite2DModel } from "../../packages/schema/index.ts";

interface SpriteSourcePixels {
  width: number;
  height: number;
  rgba: Uint8Array;
}

function decodeSpriteSource(job: Sprite2DModel): SpriteSourcePixels {
  const asset = job.asset;
  let width = 0;
  let height = 0;
  let rgba: Uint8Array;

  if (asset.kind === "png-data-url" && asset.dataUrl) {
    const commaIdx = asset.dataUrl.indexOf(",");
    const base64 = commaIdx >= 0 ? asset.dataUrl.slice(commaIdx + 1) : asset.dataUrl;
    const decoded = decodePng(Buffer.from(base64, "base64"));
    width = decoded.width;
    height = decoded.height;
    rgba = decoded.data;
  } else if (asset.kind === "rgba-base64") {
    width = asset.width ?? 16;
    height = asset.height ?? 16;
    rgba = new Uint8Array(Buffer.from(asset.rgbaBase64 ?? "", "base64"));
  } else {
    throw new Error(`Unsupported Sprite2DModel texture source kind: ${asset.kind}`);
  }

  // Crop first frame if vertical animated strip (height is multiple of width)
  const frameHeight = height > width && height % width === 0 ? width : height;
  const frameBytes = width * frameHeight * 4;
  const cropped = frameHeight === height ? rgba : rgba.subarray(0, frameBytes);

  return { width, height: frameHeight, rgba: cropped };
}

/**
 * Renders a 2D pixel-art sprite across all requested square PNG sizes directly in Node.js
 * using nearest-neighbor sampling and optional tint multiplication (no Chromium round-trip).
 */
export function renderSprite2DMultiSize(job: Sprite2DModel, sizes: number[]): Map<number, Buffer> {
  const src = decodeSpriteSource(job);
  const uniqueSizes = [...new Set(sizes)].sort((a, b) => b - a);
  const result = new Map<number, Buffer>();

  const hasTint = job.tintColor !== undefined;
  const tr = hasTint ? ((job.tintColor! >> 16) & 0xff) / 255 : 1;
  const tg = hasTint ? ((job.tintColor! >> 8) & 0xff) / 255 : 1;
  const tb = hasTint ? (job.tintColor! & 0xff) / 255 : 1;

  for (const size of uniqueSizes) {
    const out = new Uint8Array(size * size * 4);
    const pad = Math.max(4, Math.round(size * 0.0625));
    const avail = Math.max(1, size - pad * 2);
    const aspect = src.width / src.height;
    let dw = avail;
    let dh = avail;
    if (aspect > 1) dh = Math.max(1, Math.round(avail / aspect));
    else if (aspect < 1) dw = Math.max(1, Math.round(avail * aspect));

    const dx = Math.round((size - dw) / 2);
    const dy = Math.round((size - dh) / 2);

    for (let y = 0; y < dh; y++) {
      const dstY = dy + y;
      if (dstY < 0 || dstY >= size) continue;
      const srcY = Math.min(src.height - 1, Math.floor((y * src.height) / dh));
      for (let x = 0; x < dw; x++) {
        const dstX = dx + x;
        if (dstX < 0 || dstX >= size) continue;
        const srcX = Math.min(src.width - 1, Math.floor((x * src.width) / dw));
        const sIdx = (srcY * src.width + srcX) * 4;
        const a = src.rgba[sIdx + 3];
        if (a === 0) continue;

        const dIdx = (dstY * size + dstX) * 4;
        if (hasTint) {
          out[dIdx] = Math.round(src.rgba[sIdx] * tr);
          out[dIdx + 1] = Math.round(src.rgba[sIdx + 1] * tg);
          out[dIdx + 2] = Math.round(src.rgba[sIdx + 2] * tb);
        } else {
          out[dIdx] = src.rgba[sIdx];
          out[dIdx + 1] = src.rgba[sIdx + 1];
          out[dIdx + 2] = src.rgba[sIdx + 2];
        }
        out[dIdx + 3] = a;
      }
    }

    result.set(size, encodePng({ width: size, height: size, data: out }));
  }

  return result;
}
