import * as zlib from "node:zlib";
import { decodePng, type RgbaImage } from "../../packages/pack-parser/image/png.ts";

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/** 通用逐行自适应滤波（PNG 5 种 filter），`bpp` 为像素字节宽。 */
function buildAdaptiveRaw(data: ArrayLike<number>, width: number, height: number, bpp: number): Buffer {
  const stride = width * bpp;
  const raw = Buffer.alloc((stride + 1) * height);
  const candidates: Uint8Array[] = [
    new Uint8Array(stride),
    new Uint8Array(stride),
    new Uint8Array(stride),
    new Uint8Array(stride),
    new Uint8Array(stride),
  ];

  for (let y = 0; y < height; y++) {
    const rowSrc = y * stride;
    const prevRowSrc = (y - 1) * stride;

    for (let x = 0; x < stride; x++) {
      const cur = data[rowSrc + x];
      const left = x >= bpp ? data[rowSrc + x - bpp] : 0;
      const up = y > 0 ? data[prevRowSrc + x] : 0;
      const upLeft = x >= bpp && y > 0 ? data[prevRowSrc + x - bpp] : 0;

      candidates[0][x] = cur;
      candidates[1][x] = (cur - left) & 0xff;
      candidates[2][x] = (cur - up) & 0xff;
      candidates[3][x] = (cur - ((left + up) >> 1)) & 0xff;
      candidates[4][x] = (cur - paethPredictor(left, up, upLeft)) & 0xff;
    }

    let bestFilter = 0;
    let bestScore = Infinity;
    for (let f = 0; f < 5; f++) {
      const row = candidates[f];
      let score = 0;
      for (let x = 0; x < stride; x++) {
        const v = row[x];
        score += v < 128 ? v : 256 - v;
      }
      if (score < bestScore) {
        bestScore = score;
        bestFilter = f;
      }
    }

    const dst = y * (stride + 1);
    raw[dst] = bestFilter;
    raw.set(candidates[bestFilter], dst + 1);
  }

  return raw;
}

function assemblePng(
  width: number,
  height: number,
  bitDepth: number,
  colorType: number,
  raw: Buffer,
  extraChunks: Buffer[] = []
): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = bitDepth;
  ihdr[9] = colorType;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    PNG_SIGNATURE,
    makeChunk("IHDR", ihdr),
    ...extraChunks,
    makeChunk("IDAT", compressed),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

/** RGBA（colorType 6）：保留透明通道的兜底编码。 */
function encodePngRgba(img: RgbaImage): Buffer {
  return assemblePng(img.width, img.height, 8, 6, buildAdaptiveRaw(img.data, img.width, img.height, 4));
}

function isFullyOpaque(data: ArrayLike<number>): boolean {
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] !== 255) return false;
  }
  return true;
}

/** RGB（colorType 2）：完全不透明时省掉整个 alpha 通道。 */
function encodePngRgb(img: RgbaImage): Buffer {
  const { width, height, data } = img;
  const rgb = new Uint8Array(width * height * 3);
  for (let i = 0, o = 0; i < data.length; i += 4, o += 3) {
    rgb[o] = data[i];
    rgb[o + 1] = data[i + 1];
    rgb[o + 2] = data[i + 2];
  }
  return assemblePng(width, height, 8, 2, buildAdaptiveRaw(rgb, width, height, 3));
}

/**
 * 索引色（colorType 3，1/2/4/8 bit + 可选 tRNS）。
 * 图标是 16×16 像素画的整数倍放大，去重后颜色数极少，索引色通常比 RGBA 小 2–4 倍且完全无损。
 */
function encodePngIndexed(img: RgbaImage): Buffer | null {
  const { width, height, data } = img;
  const palette: number[] = [];
  const alphas: number[] = [];
  const indexByColor = new Map<number, number>();
  const indices = new Uint8Array(width * height);

  for (let i = 0, o = 0; i < indices.length; i++, o += 4) {
    const key = (((data[o] << 24) | (data[o + 1] << 16) | (data[o + 2] << 8) | data[o + 3]) >>> 0);
    let idx = indexByColor.get(key);
    if (idx === undefined) {
      if (palette.length >= 256) return null;
      idx = palette.length;
      indexByColor.set(key, idx);
      palette.push((data[o] << 16) | (data[o + 1] << 8) | data[o + 2]);
      alphas.push(data[o + 3]);
    }
    indices[i] = idx;
  }

  const bitDepth = palette.length <= 2 ? 1 : palette.length <= 4 ? 2 : palette.length <= 16 ? 4 : 8;
  const extraChunks: Buffer[] = [makeChunk("PLTE", Buffer.from(palette.flatMap((c) => [(c >> 16) & 0xff, (c >> 8) & 0xff, c & 0xff])))];
  let tRnsLen = alphas.length;
  while (tRnsLen > 0 && alphas[tRnsLen - 1] === 255) tRnsLen--;
  if (tRnsLen > 0) {
    extraChunks.push(makeChunk("tRNS", Buffer.from(alphas.slice(0, tRnsLen))));
  }

  let raw: Buffer;
  if (bitDepth === 8) {
    raw = buildAdaptiveRaw(indices, width, height, 1);
  } else {
    // 亚字节位深：每行按 MSB 优先打包，行内不跨字节复用，统一使用 filter 0。
    const pixelsPerByte = 8 / bitDepth;
    const rowBytes = Math.ceil((width * bitDepth) / 8);
    raw = Buffer.alloc((rowBytes + 1) * height);
    for (let y = 0; y < height; y++) {
      const dst = y * (rowBytes + 1);
      raw[dst] = 0;
      for (let x = 0; x < width; x++) {
        const idx = indices[y * width + x];
        const shift = 8 - bitDepth * ((x % pixelsPerByte) + 1);
        raw[dst + 1 + Math.floor(x / pixelsPerByte)] |= idx << shift;
      }
    }
  }

  return assemblePng(width, height, bitDepth, 3, raw, extraChunks);
}

/**
 * Losslessly re-compresses an 8-bit PNG: picks the smallest of RGBA / RGB / indexed-palette
 * encodings, all with adaptive per-scanline filtering and max zlib level.
 * Returns the original buffer when nothing beats it (never enlarges output).
 */
export function optimizePngBuffer(buf: Buffer): Buffer {
  try {
    const img = decodePng(buf);
    const candidates: Buffer[] = [encodePngRgba(img)];
    if (isFullyOpaque(img.data)) {
      candidates.push(encodePngRgb(img));
    }
    const indexed = encodePngIndexed(img);
    if (indexed) candidates.push(indexed);
    let best = candidates[0];
    for (const cand of candidates) {
      if (cand.length < best.length) best = cand;
    }
    return best.length < buf.length ? best : buf;
  } catch {
    return buf;
  }
}
