import * as fs from "node:fs";
import * as path from "node:path";
import { normalizeVfsPath, type PackFileSystem } from "../../packages/pack-parser/vfs.ts";

export class NodePackFileSystem implements PackFileSystem {
  private readonly rootDir: string;

  constructor(rootDir: string) {
    this.rootDir = path.resolve(rootDir);
  }

  public resolveAbsolutePath(relPath: string): string | null {
    const norm = normalizeVfsPath(relPath);
    const full = path.resolve(this.rootDir, norm);
    if (full !== this.rootDir && !full.startsWith(this.rootDir + path.sep)) {
      return null;
    }
    return full;
  }

  public exists(relPath: string): boolean {
    const full = this.resolveAbsolutePath(relPath);
    return full !== null && fs.existsSync(full) && fs.statSync(full).isFile();
  }

  public readText(relPath: string): string | null {
    const full = this.resolveAbsolutePath(relPath);
    if (!full || !fs.existsSync(full) || !fs.statSync(full).isFile()) return null;
    return fs.readFileSync(full, "utf8");
  }

  public readBinary(relPath: string): Uint8Array | null {
    const full = this.resolveAbsolutePath(relPath);
    if (!full || !fs.existsSync(full) || !fs.statSync(full).isFile()) return null;
    return fs.readFileSync(full);
  }

  public listFiles(relDir = "", extFilter?: string[]): string[] {
    const base = relDir ? this.resolveAbsolutePath(relDir) : this.rootDir;
    if (!base || !fs.existsSync(base)) return [];
    const exts = extFilter?.map((e) => e.toLowerCase());
    const out: string[] = [];

    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (entry.isFile()) {
          const rel = path.relative(this.rootDir, full).replace(/\\/g, "/");
          if (exts && exts.length > 0) {
            const lower = rel.toLowerCase();
            if (!exts.some((e) => lower.endsWith(e))) continue;
          }
          out.push(rel);
        }
      }
    };

    walk(base);
    return out.sort();
  }
}
