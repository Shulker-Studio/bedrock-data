export interface PackFileSystem {
  exists(relPath: string): boolean;
  readText(relPath: string): string | null;
  readBinary(relPath: string): Uint8Array | null;
  listFiles(relDir?: string, extFilter?: string[]): string[];
  resolveAbsolutePath?(relPath: string): string | null;
}

export function normalizeVfsPath(p: string): string {
  const clean = String(p || "")
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/\/+$/, "");
  const parts: string[] = [];
  for (const seg of clean.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") {
      parts.pop();
    } else {
      parts.push(seg);
    }
  }
  return parts.join("/");
}

export class MemoryPackFileSystem implements PackFileSystem {
  private readonly files = new Map<string, Uint8Array>();

  constructor(initialEntries: Record<string, string | Uint8Array> = {}) {
    for (const [k, v] of Object.entries(initialEntries)) {
      this.setFile(k, v);
    }
  }

  public setFile(relPath: string, content: string | Uint8Array): void {
    const norm = normalizeVfsPath(relPath);
    if (!norm) return;
    if (typeof content === "string") {
      this.files.set(norm, new TextEncoder().encode(content));
    } else {
      this.files.set(norm, content);
    }
  }

  public exists(relPath: string): boolean {
    return this.files.has(normalizeVfsPath(relPath));
  }

  public readText(relPath: string): string | null {
    const bin = this.readBinary(relPath);
    if (!bin) return null;
    return new TextDecoder("utf-8").decode(bin);
  }

  public readBinary(relPath: string): Uint8Array | null {
    return this.files.get(normalizeVfsPath(relPath)) ?? null;
  }

  public listFiles(relDir = "", extFilter?: string[]): string[] {
    const prefix = normalizeVfsPath(relDir);
    const exts = extFilter?.map((e) => e.toLowerCase());
    const out: string[] = [];
    for (const key of this.files.keys()) {
      if (prefix && key !== prefix && !key.startsWith(`${prefix}/`)) continue;
      if (exts && exts.length > 0) {
        const lower = key.toLowerCase();
        if (!exts.some((e) => lower.endsWith(e))) continue;
      }
      out.push(key);
    }
    return out.sort();
  }
}

/**
 * Composes multiple `PackFileSystem` layers from lowest priority (index 0)
 * to highest priority (last index), matching Minecraft resource pack stacking.
 */
export class LayeredPackFileSystem implements PackFileSystem {
  private readonly layers: PackFileSystem[];

  constructor(layers: PackFileSystem[]) {
    this.layers = [...layers];
  }

  public exists(relPath: string): boolean {
    for (let i = this.layers.length - 1; i >= 0; i--) {
      if (this.layers[i].exists(relPath)) return true;
    }
    return false;
  }

  public readText(relPath: string): string | null {
    for (let i = this.layers.length - 1; i >= 0; i--) {
      const hit = this.layers[i].readText(relPath);
      if (hit !== null) return hit;
    }
    return null;
  }

  public readBinary(relPath: string): Uint8Array | null {
    for (let i = this.layers.length - 1; i >= 0; i--) {
      const hit = this.layers[i].readBinary(relPath);
      if (hit !== null) return hit;
    }
    return null;
  }

  public resolveAbsolutePath(relPath: string): string | null {
    for (let i = this.layers.length - 1; i >= 0; i--) {
      const layer = this.layers[i];
      if (layer.exists(relPath)) {
        return layer.resolveAbsolutePath?.(relPath) ?? null;
      }
    }
    return null;
  }

  public listFiles(relDir = "", extFilter?: string[]): string[] {
    const merged = new Set<string>();
    for (const layer of this.layers) {
      for (const file of layer.listFiles(relDir, extFilter)) {
        merged.add(normalizeVfsPath(file));
      }
    }
    return [...merged].sort();
  }
}
