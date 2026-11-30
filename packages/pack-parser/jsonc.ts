import type { PackFileSystem } from "./vfs.ts";

/**
 * Parses JSON with UTF-8 BOM, JS-style `//` & `/* ... *\/` comments, and trailing commas
 * commonly present in Minecraft Bedrock JSON files.
 */
export function parseJsonWithComments<T = unknown>(rawText: string): T {
  const raw = rawText.replace(/^\uFEFF/, "");
  try {
    return JSON.parse(raw) as T;
  } catch {
    let out = "";
    let inStr = false;
    let escaped = false;
    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i];
      const next = raw[i + 1];
      if (inStr) {
        out += ch;
        if (escaped) {
          escaped = false;
        } else if (ch === "\\") {
          escaped = true;
        } else if (ch === '"') {
          inStr = false;
        }
      } else if (ch === '"') {
        inStr = true;
        out += ch;
      } else if (ch === "/" && next === "/") {
        while (i < raw.length && raw[i] !== "\n") i++;
        out += "\n";
      } else if (ch === "/" && next === "*") {
        i += 2;
        while (i < raw.length && !(raw[i] === "*" && raw[i + 1] === "/")) i++;
        i++;
      } else {
        out += ch;
      }
    }
    const cleaned = out.replace(/,\s*([}\]])/g, "$1");
    return JSON.parse(cleaned) as T;
  }
}

export function readJsoncFromVfs<T = unknown>(vfs: PackFileSystem, relPath: string): T | null {
  const text = vfs.readText(relPath);
  if (text === null) return null;
  return parseJsonWithComments<T>(text);
}
