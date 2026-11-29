/**
 * Pure TypeScript TGA image decoder and Bedrock texture compositing helpers.
 * Supports 8/16/24/32-bit uncompressed (types 2, 3) and RLE-compressed (types 10, 11) TGA files,
 * properly respecting image descriptor origin bits (top-to-bottom vs bottom-to-top, left vs right).
 */

export interface DecodedImage {
    width: number;
    height: number;
    /** Row-major top-to-bottom RGBA pixel buffer (length = width * height * 4). */
    rgba: Uint8Array;
}

export function decodeTga(buf: Uint8Array): DecodedImage {
    if (buf.length < 18) {
        throw new Error(`Invalid TGA buffer: too short (${buf.length} bytes)`);
    }

    const idLength = buf[0];
    const colorMapType = buf[1];
    const imageType = buf[2];
    const colorMapLength = buf[5] | (buf[6] << 8);
    const colorMapEntrySize = buf[7];
    const width = buf[12] | (buf[13] << 8);
    const height = buf[14] | (buf[15] << 8);
    const pixelDepth = buf[16];
    const imageDescriptor = buf[17];

    if (width === 0 || height === 0) {
        throw new Error(`Invalid TGA dimensions: ${width}x${height}`);
    }

    const bytesPerPixel = Math.ceil(pixelDepth / 8);
    if (![1, 2, 3, 4].includes(bytesPerPixel)) {
        throw new Error(`Unsupported TGA bit depth: ${pixelDepth}`);
    }

    const isTrueColor = imageType === 2 || imageType === 10;
    const isGrayscale = imageType === 3 || imageType === 11;
    const isRle = imageType === 10 || imageType === 11;

    if (!isTrueColor && !isGrayscale) {
        throw new Error(`Unsupported TGA image type: ${imageType}`);
    }

    let offset = 18 + idLength;
    if (colorMapType === 1) {
        offset += colorMapLength * Math.ceil(colorMapEntrySize / 8);
    }

    const pixelCount = width * height;
    const raw = new Uint8Array(pixelCount * 4);

    const readPixelAt = (dstIndex: number): void => {
        if (isGrayscale) {
            const v = buf[offset++];
            const a = bytesPerPixel === 2 ? buf[offset++] : 255;
            raw[dstIndex] = v;
            raw[dstIndex + 1] = v;
            raw[dstIndex + 2] = v;
            raw[dstIndex + 3] = a;
            return;
        }
        if (bytesPerPixel === 2) {
            const lo = buf[offset++];
            const hi = buf[offset++];
            const val = lo | (hi << 8);
            const r = ((val >> 10) & 0x1f) * 8;
            const g = ((val >> 5) & 0x1f) * 8;
            const b = (val & 0x1f) * 8;
            const a = (val & 0x8000) !== 0 ? 255 : 255;
            raw[dstIndex] = r;
            raw[dstIndex + 1] = g;
            raw[dstIndex + 2] = b;
            raw[dstIndex + 3] = a;
            return;
        }
        const b = buf[offset++];
        const g = buf[offset++];
        const r = buf[offset++];
        const a = bytesPerPixel === 4 ? buf[offset++] : 255;
        raw[dstIndex] = r;
        raw[dstIndex + 1] = g;
        raw[dstIndex + 2] = b;
        raw[dstIndex + 3] = a;
    };

    if (!isRle) {
        for (let i = 0; i < pixelCount; i++) {
            readPixelAt(i * 4);
        }
    } else {
        let i = 0;
        while (i < pixelCount && offset < buf.length) {
            const packetHeader = buf[offset++];
            const count = (packetHeader & 0x7f) + 1;
            if ((packetHeader & 0x80) !== 0) {
                // Run-length packet
                const baseIdx = i * 4;
                readPixelAt(baseIdx);
                const r = raw[baseIdx];
                const g = raw[baseIdx + 1];
                const b = raw[baseIdx + 2];
                const a = raw[baseIdx + 3];
                i++;
                for (let k = 1; k < count && i < pixelCount; k++, i++) {
                    const idx = i * 4;
                    raw[idx] = r;
                    raw[idx + 1] = g;
                    raw[idx + 2] = b;
                    raw[idx + 3] = a;
                }
            } else {
                // Raw packet
                for (let k = 0; k < count && i < pixelCount; k++, i++) {
                    readPixelAt(i * 4);
                }
            }
        }
    }

    const topOrigin = (imageDescriptor & 0x20) !== 0;
    const rightOrigin = (imageDescriptor & 0x10) !== 0;

    if (topOrigin && !rightOrigin) {
        return { width, height, rgba: raw };
    }

    const rgba = new Uint8Array(pixelCount * 4);
    for (let y = 0; y < height; y++) {
        const srcY = topOrigin ? y : height - 1 - y;
        for (let x = 0; x < width; x++) {
            const srcX = rightOrigin ? width - 1 - x : x;
            const srcIdx = (srcY * width + srcX) * 4;
            const dstIdx = (y * width + x) * 4;
            rgba[dstIdx] = raw[srcIdx];
            rgba[dstIdx + 1] = raw[srcIdx + 1];
            rgba[dstIdx + 2] = raw[srcIdx + 2];
            rgba[dstIdx + 3] = raw[srcIdx + 3];
        }
    }

    return { width, height, rgba };
}

export function parseHexColor(hex: string | number): [number, number, number] {
    if (typeof hex === "number") {
        return [(hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff];
    }
    const clean = hex.trim().replace(/^#/, "");
    const num = parseInt(clean, 16);
    if (Number.isNaN(num)) {
        return [255, 255, 255];
    }
    return [(num >> 16) & 0xff, (num >> 8) & 0xff, num & 0xff];
}

/**
 * Composites Bedrock's alpha-masked overlay TGA format (e.g. `grass_side.tga`, `snow_grass_side.tga`).
 * Verified against Mojang's official `bedrock-samples` pixels:
 *   - Pixels with `alpha = 255` contain grayscale grass/overlay intensity to be multiplied by `overlayColor`.
 *   - Pixels with `alpha = 0` contain the full-color untinted base texture (e.g., brown dirt).
 *   - The resulting block face is fully opaque (`alpha = 255`).
 */
export function compositeOverlayTga(image: DecodedImage, overlayColor: string | number): DecodedImage {
    const [tr, tg, tb] = parseHexColor(overlayColor);
    const fr = tr / 255;
    const fg = tg / 255;
    const fb = tb / 255;

    const out = new Uint8Array(image.rgba.length);
    for (let i = 0; i < image.rgba.length; i += 4) {
        const r = image.rgba[i];
        const g = image.rgba[i + 1];
        const b = image.rgba[i + 2];
        const t = image.rgba[i + 3] / 255;

        out[i] = Math.min(255, Math.round(r * (1 - t + t * fr)));
        out[i + 1] = Math.min(255, Math.round(g * (1 - t + t * fg)));
        out[i + 2] = Math.min(255, Math.round(b * (1 - t + t * fb)));
        out[i + 3] = 255;
    }

    return { width: image.width, height: image.height, rgba: out };
}

/**
 * Composites Bedrock's dyeable item TGA format (`leather_helmet.tga`, `leather_leggings.tga`,
 * `leather_boots.tga`, `leather_horse_armor.tga`, `fireworks_charge.tga`, `wolf_armor_dyed.tga`).
 * Verified directly against Mojang's official `bedrock-samples` pixel buffers:
 *   - `alpha === 0`: transparent background.
 *   - `0 < alpha < 128` (typically a=3, 4, 29, 30): static undyeable detail pixels with final RGB baked in
 *     (promoted to opaque `alpha = 255` without tinting).
 *   - `alpha >= 128` (a=255): grayscale dyeable mask pixels multiplied by `tintColor` (`alpha = 255`).
 */
export function compositeDyeableItemTga(image: DecodedImage, tintColor: string | number): DecodedImage {
    const [tr, tg, tb] = parseHexColor(tintColor);
    const fr = tr / 255;
    const fg = tg / 255;
    const fb = tb / 255;

    const out = new Uint8Array(image.rgba.length);
    for (let i = 0; i < image.rgba.length; i += 4) {
        const r = image.rgba[i];
        const g = image.rgba[i + 1];
        const b = image.rgba[i + 2];
        const a = image.rgba[i + 3];

        if (a === 0) {
            out[i] = 0;
            out[i + 1] = 0;
            out[i + 2] = 0;
            out[i + 3] = 0;
        } else if (a < 128) {
            // Static undyeable color pixel -> promote to fully opaque
            out[i] = r;
            out[i + 1] = g;
            out[i + 2] = b;
            out[i + 3] = 255;
        } else {
            // Dyeable grayscale pixel -> multiply by default item tint color
            out[i] = Math.min(255, Math.round(r * fr));
            out[i + 1] = Math.min(255, Math.round(g * fg));
            out[i + 2] = Math.min(255, Math.round(b * fb));
            out[i + 3] = 255;
        }
    }

    return { width: image.width, height: image.height, rgba: out };
}

/**
 * Extracts only the untinted base (`alpha == 0`) or only the tintable overlay (`alpha > 0`)
 * from a Bedrock alpha-masked overlay TGA (useful when mapping onto Java's two-layer `grass_block` model).
 */
export function splitOverlayTga(image: DecodedImage): { base: DecodedImage; overlay: DecodedImage } {
    const base = new Uint8Array(image.rgba.length);
    const overlay = new Uint8Array(image.rgba.length);

    for (let i = 0; i < image.rgba.length; i += 4) {
        const r = image.rgba[i];
        const g = image.rgba[i + 1];
        const b = image.rgba[i + 2];
        const a = image.rgba[i + 3];

        // Base layer: opaque dirt (keep original RGB, alpha=255)
        base[i] = r;
        base[i + 1] = g;
        base[i + 2] = b;
        base[i + 3] = 255;

        // Overlay layer: only where alpha > 0 (grayscale grass pixels to be tinted)
        overlay[i] = r;
        overlay[i + 1] = g;
        overlay[i + 2] = b;
        overlay[i + 3] = a;
    }

    return {
        base: { width: image.width, height: image.height, rgba: base },
        overlay: { width: image.width, height: image.height, rgba: overlay },
    };
}
