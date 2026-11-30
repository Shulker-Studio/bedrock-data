import * as THREE from "three";
import type { TextureSource } from "../schema/index.ts";

export interface LoadTextureOptions {
  cropAnimatedStrip?: boolean;
  fallbackWidth?: number;
  fallbackHeight?: number;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

export async function loadTextureSource(
  source: TextureSource,
  options: LoadTextureOptions = {}
): Promise<HTMLCanvasElement | HTMLImageElement> {
  const cropAnimatedStrip = options.cropAnimatedStrip ?? false;

  if (source.kind === "url" || source.kind === "png-data-url") {
    const src = source.kind === "url" ? source.url : source.dataUrl;
    const img = await loadImage(src);
    if (cropAnimatedStrip && img.height > img.width && img.height % img.width === 0) {
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.width;
      const ctx = c.getContext("2d");
      ctx?.drawImage(img, 0, 0, img.width, img.width, 0, 0, img.width, img.width);
      return c;
    }
    return img;
  }

  const width = source.width ?? options.fallbackWidth ?? 16;
  const height = source.height ?? options.fallbackHeight ?? 16;
  const bin = atob(source.rgbaBase64 ?? "");
  const bytes = new Uint8ClampedArray(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  const frameH = cropAnimatedStrip && height > width && height % width === 0 ? width : height;
  const c = document.createElement("canvas");
  c.width = width;
  c.height = frameH;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.putImageData(new ImageData(bytes, width, height), 0, 0, 0, 0, width, frameH);
  }
  return c;
}

function makePixelTexture(canvasOrImg: HTMLCanvasElement | HTMLImageElement): THREE.Texture {
  const tex = new THREE.Texture(canvasOrImg);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export class TextureCache {
  private readonly cache = new Map<string, THREE.Texture>();

  public get(key: string): THREE.Texture | undefined {
    return this.cache.get(key);
  }

  public async getBlockTexture(key: string, source: TextureSource): Promise<THREE.Texture> {
    const existing = this.cache.get(key);
    if (existing) return existing;

    const loaded = await loadTextureSource(source, { cropAnimatedStrip: true });
    const tex = makePixelTexture(loaded);
    this.cache.set(key, tex);
    return tex;
  }

  public async getEntityTexture(
    key: string,
    base: TextureSource,
    overlay?: TextureSource,
    baseTint?: number,
    fallbackSize: [number, number] = [64, 64]
  ): Promise<THREE.Texture> {
    const existing = this.cache.get(key);
    if (existing) return existing;

    let loaded = await loadTextureSource(base, {
      cropAnimatedStrip: false,
      fallbackWidth: fallbackSize[0],
      fallbackHeight: fallbackSize[1],
    });

    if (overlay || baseTint !== undefined) {
      const w0 = loaded.width || fallbackSize[0];
      const h0 = loaded.height || fallbackSize[1];
      const comp = document.createElement("canvas");
      comp.width = w0;
      comp.height = h0;
      const ctx = comp.getContext("2d")!;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(loaded, 0, 0, w0, h0);
      if (baseTint !== undefined) {
        const tr = ((baseTint >> 16) & 0xff) / 255;
        const tg = ((baseTint >> 8) & 0xff) / 255;
        const tb = (baseTint & 0xff) / 255;
        const imgData = ctx.getImageData(0, 0, w0, h0);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] > 0) {
            d[i] = Math.round(d[i] * tr);
            d[i + 1] = Math.round(d[i + 1] * tg);
            d[i + 2] = Math.round(d[i + 2] * tb);
          }
        }
        ctx.putImageData(imgData, 0, 0);
      }
      if (overlay) {
        const ovSrc = await loadTextureSource(overlay, {
          cropAnimatedStrip: false,
          fallbackWidth: w0,
          fallbackHeight: h0,
        });
        ctx.drawImage(ovSrc, 0, 0, w0, h0);
      }
      loaded = comp;
    }

    const tex = makePixelTexture(loaded);
    this.cache.set(key, tex);
    return tex;
  }

  public dispose(): void {
    for (const tex of this.cache.values()) {
      tex.dispose();
    }
    this.cache.clear();
  }
}
