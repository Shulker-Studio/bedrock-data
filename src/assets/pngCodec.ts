import * as zlib from "zlib";

export interface RgbaImage {
    width: number;
    height: number;
    /** Row-major RGBA bytes (`width * height * 4`) */
    data: Uint8Array;
}

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function paethPredictor(a: number, b: number, c: number): number {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    if (pa <= pb && pa <= pc) return a;
    if (pb <= pc) return b;
    return c;
}

const ADAM7_PASSES: ReadonlyArray<{ x0: number; y0: number; dx: number; dy: number }> = [
    { x0: 0, y0: 0, dx: 8, dy: 8 },
    { x0: 4, y0: 0, dx: 8, dy: 8 },
    { x0: 0, y0: 4, dx: 4, dy: 8 },
    { x0: 2, y0: 0, dx: 4, dy: 4 },
    { x0: 0, y0: 2, dx: 2, dy: 4 },
    { x0: 1, y0: 0, dx: 2, dy: 2 },
    { x0: 0, y0: 1, dx: 1, dy: 2 },
];

function unfilterPass(
    inflated: Buffer,
    inPosRef: { pos: number },
    passWidth: number,
    passHeight: number,
    channels: number,
    bitDepth: number
): Uint8Array {
    const bpp = Math.max(1, Math.ceil((channels * bitDepth) / 8));
    const stride = Math.ceil((passWidth * channels * bitDepth) / 8);
    const raw = new Uint8Array(passHeight * stride);
    for (let y = 0; y < passHeight; y++) {
        const filter = inflated[inPosRef.pos++];
        const rowStart = y * stride;
        for (let x = 0; x < stride; x++) {
            const byte = inflated[inPosRef.pos++];
            const left = x >= bpp ? raw[rowStart + x - bpp] : 0;
            const up = y > 0 ? raw[rowStart - stride + x] : 0;
            const upLeft = x >= bpp && y > 0 ? raw[rowStart - stride + x - bpp] : 0;
            let val: number;
            switch (filter) {
                case 0:
                    val = byte;
                    break;
                case 1:
                    val = (byte + left) & 0xff;
                    break;
                case 2:
                    val = (byte + up) & 0xff;
                    break;
                case 3:
                    val = (byte + ((left + up) >> 1)) & 0xff;
                    break;
                case 4:
                    val = (byte + paethPredictor(left, up, upLeft)) & 0xff;
                    break;
                default:
                    throw new Error(`Unsupported PNG filter ${filter}`);
            }
            raw[rowStart + x] = val;
        }
    }
    return raw;
}

function writePixelRgba(
    out: Uint8Array,
    dst: number,
    raw: Uint8Array,
    rowStart: number,
    x: number,
    colorType: number,
    bitDepth: number,
    palette: Uint8Array | null,
    trns: Uint8Array | null
): void {
    if (colorType === 6) {
        const s = rowStart + x * 4;
        out[dst] = raw[s];
        out[dst + 1] = raw[s + 1];
        out[dst + 2] = raw[s + 2];
        out[dst + 3] = raw[s + 3];
    } else if (colorType === 2) {
        const s = rowStart + x * 3;
        const r = raw[s];
        const g = raw[s + 1];
        const b = raw[s + 2];
        let a = 255;
        if (trns && trns.length >= 6) {
            const tr = (trns[0] << 8) | trns[1];
            const tg = (trns[2] << 8) | trns[3];
            const tb = (trns[4] << 8) | trns[5];
            if (r === tr && g === tg && b === tb) a = 0;
        }
        out[dst] = r;
        out[dst + 1] = g;
        out[dst + 2] = b;
        out[dst + 3] = a;
    } else if (colorType === 4) {
        const s = rowStart + x * 2;
        const v = raw[s];
        out[dst] = v;
        out[dst + 1] = v;
        out[dst + 2] = v;
        out[dst + 3] = raw[s + 1];
    } else if (colorType === 0) {
        const v = raw[rowStart + x];
        let a = 255;
        if (trns && trns.length >= 2 && v === ((trns[0] << 8) | trns[1])) {
            a = 0;
        }
        out[dst] = v;
        out[dst + 1] = v;
        out[dst + 2] = v;
        out[dst + 3] = a;
    } else if (colorType === 3) {
        if (!palette) throw new Error("Indexed PNG missing PLTE");
        let idx: number;
        if (bitDepth === 8) {
            idx = raw[rowStart + x];
        } else {
            const pixelsPerByte = 8 / bitDepth;
            const byteVal = raw[rowStart + Math.floor(x / pixelsPerByte)];
            const shift = 8 - bitDepth * ((x % pixelsPerByte) + 1);
            idx = (byteVal >> shift) & ((1 << bitDepth) - 1);
        }
        out[dst] = palette[idx * 3] ?? 0;
        out[dst + 1] = palette[idx * 3 + 1] ?? 0;
        out[dst + 2] = palette[idx * 3 + 2] ?? 0;
        out[dst + 3] = trns && idx < trns.length ? trns[idx] : 255;
    }
}

/**
 * Minimal zero-dependency 8-bit PNG decoder supporting color types 0 (G), 2 (RGB),
 * 3 (Indexed + tRNS), 4 (GA), and 6 (RGBA), all 5 scanline filters, and Adam7 interlacing.
 */
export function decodePng(buf: Buffer): RgbaImage {
    if (buf.length < 33 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
        throw new Error("Invalid PNG signature");
    }

    let width = 0;
    let height = 0;
    let bitDepth = 0;
    let colorType = 0;
    let interlace = 0;
    let palette: Uint8Array | null = null;
    let trns: Uint8Array | null = null;
    const idatChunks: Buffer[] = [];

    let offset = 8;
    while (offset + 8 <= buf.length) {
        const len = buf.readUInt32BE(offset);
        const type = buf.subarray(offset + 4, offset + 8).toString("ascii");
        const chunkData = buf.subarray(offset + 8, offset + 8 + len);
        offset += 12 + len;

        if (type === "IHDR") {
            width = chunkData.readUInt32BE(0);
            height = chunkData.readUInt32BE(4);
            bitDepth = chunkData[8];
            colorType = chunkData[9];
            interlace = chunkData[12];
        } else if (type === "PLTE") {
            palette = new Uint8Array(chunkData);
        } else if (type === "tRNS") {
            trns = new Uint8Array(chunkData);
        } else if (type === "IDAT") {
            idatChunks.push(chunkData);
        } else if (type === "IEND") {
            break;
        }
    }

    if (interlace !== 0 && interlace !== 1) {
        throw new Error(`Unsupported PNG interlace=${interlace}`);
    }
    if (bitDepth !== 8 && !(colorType === 3 && (bitDepth === 1 || bitDepth === 2 || bitDepth === 4))) {
        throw new Error(`Unsupported PNG bitDepth=${bitDepth} colorType=${colorType}`);
    }

    const channels =
        colorType === 0 ? 1 : colorType === 2 ? 3 : colorType === 3 ? 1 : colorType === 4 ? 2 : colorType === 6 ? 4 : 0;
    if (channels === 0) {
        throw new Error(`Unsupported PNG colorType=${colorType}`);
    }

    const inflated = zlib.inflateSync(Buffer.concat(idatChunks));
    const inPosRef = { pos: 0 };
    const out = new Uint8Array(width * height * 4);

    if (interlace === 0) {
        const stride = Math.ceil((width * channels * bitDepth) / 8);
        const raw = unfilterPass(inflated, inPosRef, width, height, channels, bitDepth);
        for (let y = 0; y < height; y++) {
            const rowStart = y * stride;
            for (let x = 0; x < width; x++) {
                writePixelRgba(out, (y * width + x) * 4, raw, rowStart, x, colorType, bitDepth, palette, trns);
            }
        }
    } else {
        for (const pass of ADAM7_PASSES) {
            const pw = Math.ceil((width - pass.x0) / pass.dx);
            const ph = Math.ceil((height - pass.y0) / pass.dy);
            if (pw <= 0 || ph <= 0) continue;
            const stride = Math.ceil((pw * channels * bitDepth) / 8);
            const raw = unfilterPass(inflated, inPosRef, pw, ph, channels, bitDepth);
            for (let py = 0; py < ph; py++) {
                const rowStart = py * stride;
                const dy = pass.y0 + py * pass.dy;
                for (let px = 0; px < pw; px++) {
                    const dx = pass.x0 + px * pass.dx;
                    writePixelRgba(out, (dy * width + dx) * 4, raw, rowStart, px, colorType, bitDepth, palette, trns);
                }
            }
        }
    }

    return { width, height, data: out };
}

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

/**
 * Encodes an RGBA pixel buffer as a standard 8-bit RGBA PNG.
 */
export function encodePng(img: RgbaImage): Buffer {
    const { width, height, data } = img;
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // RGBA
    ihdr[10] = 0; // compression
    ihdr[11] = 0; // filter
    ihdr[12] = 0; // interlace

    const stride = width * 4;
    const raw = Buffer.alloc((stride + 1) * height);
    for (let y = 0; y < height; y++) {
        const dst = y * (stride + 1);
        raw[dst] = 0; // filter None
        const src = y * stride;
        raw.set(data.subarray(src, src + stride), dst + 1);
    }

    const compressed = zlib.deflateSync(raw, { level: 9 });
    return Buffer.concat([
        PNG_SIGNATURE,
        makeChunk("IHDR", ihdr),
        makeChunk("IDAT", compressed),
        makeChunk("IEND", Buffer.alloc(0)),
    ]);
}
