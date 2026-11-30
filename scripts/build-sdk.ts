import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { build as viteBuild } from "vite";

const ROOT = path.resolve(import.meta.dirname, "..");

interface SdkEntrySpec {
  entry: string;
  outFile: string;
  external?: string[];
}

const SDK_ENTRIES: SdkEntrySpec[] = [
  {
    entry: path.join(ROOT, "packages", "resolver", "durability.ts"),
    outFile: "durability.js",
  },
  {
    entry: path.join(ROOT, "packages", "resolver", "resolver.ts"),
    outFile: "resolver.js",
  },
  {
    entry: path.join(ROOT, "packages", "codec", "index.ts"),
    outFile: "codec.js",
  },
  {
    entry: path.join(ROOT, "packages", "ui", "index.js"),
    outFile: "ui.js",
  },
  {
    entry: path.join(ROOT, "packages", "renderer", "index.ts"),
    outFile: "renderer.js",
    external: ["three"],
  },
];

export async function buildSdkToDir(outDir: string): Promise<string[]> {
  const absOut = path.resolve(outDir);
  fs.mkdirSync(absOut, { recursive: true });
  const emitted: string[] = [];

  for (const spec of SDK_ENTRIES) {
    await viteBuild({
      configFile: false,
      logLevel: "silent",
      build: {
        outDir: absOut,
        emptyOutDir: false,
        minify: false,
        target: "es2022",
        lib: {
          entry: spec.entry,
          formats: ["es"],
          fileName: () => spec.outFile,
        },
        rollupOptions: spec.external ? { external: spec.external } : undefined,
      },
    });
    emitted.push(spec.outFile);
  }

  for (const cssFile of ["overlays.css", "ui-components.css"]) {
    const cssSrc = path.join(ROOT, "packages", "ui", "styles", cssFile);
    fs.copyFileSync(cssSrc, path.join(absOut, cssFile));
    emitted.push(cssFile);
  }

  return emitted;
}

function parseOutArg(argv: string[]): string {
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--out" && argv[i + 1]) {
      return argv[i + 1];
    }
  }
  return path.join(ROOT, "sdk-dist");
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  const outDir = parseOutArg(process.argv.slice(2));
  buildSdkToDir(outDir)
    .then((files) => {
      console.log(`Built ${files.length} SDK files to ${outDir}: ${files.join(", ")}`);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
