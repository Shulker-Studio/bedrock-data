import * as crypto from "node:crypto";
import type { RenderSceneModel } from "../../packages/schema/index.ts";

/**
 * Bump this constant whenever camera framing, lighting, shaders, or downscaling logic
 * changes intentionally so incremental runs re-render existing icons.
 */
export const RENDERER_VERSION = "v2";

export interface RenderHashManifest {
  rendererVersion: string;
  sizes: number[];
  imageDirs: Record<string, string>;
  icons: Record<string, string>;
}

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map((v) => stableStringify(v)).join(",") + "]";
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  const parts: string[] = [];
  for (const k of keys) {
    if (obj[k] === undefined) continue;
    parts.push(JSON.stringify(k) + ":" + stableStringify(obj[k]));
  }
  return "{" + parts.join(",") + "}";
}

export function computeJobHash(job: RenderSceneModel): string {
  const hash = crypto.createHash("sha256");
  hash.update(RENDERER_VERSION);
  hash.update("\0");
  hash.update(stableStringify(job));
  return hash.digest("hex").slice(0, 24);
}
