import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import puppeteer, { type Browser, type Page } from "puppeteer-core";
import { build as viteBuild } from "vite";
import type { RenderSceneModel } from "../../packages/schema/index.ts";
import { renderSprite2DMultiSize } from "./sprite2d.ts";

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter((p): p is string => Boolean(p));

export function resolveChromePath(): string {
  for (const cand of CHROME_CANDIDATES) {
    if (fs.existsSync(cand)) return cand;
  }
  throw new Error("No Chromium/Edge executable found. Set CHROME_PATH environment variable.");
}

async function bundleRendererModule(): Promise<string> {
  const entry = path.resolve(import.meta.dirname, "../../packages/renderer/index.ts");
  const result = await viteBuild({
    configFile: false,
    logLevel: "silent",
    build: {
      write: false,
      minify: false,
      target: "es2022",
      lib: {
        entry,
        formats: ["es"],
        fileName: () => "renderer.js",
      },
    },
  });

  const outputs = Array.isArray(result) ? result : [result];
  for (const out of outputs) {
    if ("output" in out) {
      const chunk = out.output.find((item) => item.type === "chunk");
      if (chunk && chunk.type === "chunk") {
        return chunk.code;
      }
    }
  }
  throw new Error("Failed to bundle @shulker-studio/bedrock-renderer for headless host");
}

export class ThreeBatchRenderer {
  private readonly size: number;
  private browser: Browser | null = null;
  private page: Page | null = null;
  private profileDir: string | null = null;
  private initPromise: Promise<void> | null = null;

  constructor(size = 128) {
    this.size = size;
  }

  public async init(): Promise<void> {
    if (this.page) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const chromePath = resolveChromePath();
      const rendererCode = await bundleRendererModule();
      this.profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "mcbe-3d-edge-"));

      this.browser = await puppeteer.launch({
        executablePath: chromePath,
        headless: true,
        userDataDir: this.profileDir,
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--use-gl=angle",
          "--use-angle=swiftshader",
          "--enable-unsafe-swiftshader",
        ],
      });

      this.page = await this.browser.newPage();
      await this.page.setViewport({ width: this.size, height: this.size, deviceScaleFactor: 1 });
      await this.page.setContent(
        `<!DOCTYPE html><html><body style="margin:0;padding:0;background:transparent;overflow:hidden;"><canvas id="c" width="${this.size}" height="${this.size}"></canvas></body></html>`
      );

      await this.page.evaluate(async (modCode: string, size: number) => {
        const modUrl = URL.createObjectURL(new Blob([modCode], { type: "application/javascript" }));
        const dynamicImport = new Function("u", "return import(u)") as (u: string) => Promise<Record<string, unknown>>;
        const mcRenderer = await dynamicImport(modUrl);
        URL.revokeObjectURL(modUrl);

        const w = window as unknown as Record<string, unknown>;
        const canvas = document.getElementById("c") as HTMLCanvasElement;
        const createOffscreen = mcRenderer.createOffscreenRenderer as (c: HTMLCanvasElement, s: number) => unknown;
        const TextureCacheCtor = mcRenderer.TextureCache as new () => unknown;

        w.__mcRenderer = mcRenderer;
        w.__renderer = createOffscreen(canvas, size);
        w.__texCache = new TextureCacheCtor();
      }, rendererCode, this.size);
    })();

    return this.initPromise;
  }

  public async renderJobMultiSize(job: RenderSceneModel, sizes: number[]): Promise<Map<number, Buffer>> {
    if (job.type === "sprite2d") {
      return renderSprite2DMultiSize(job, sizes);
    }

    await this.init();
    if (!this.page) {
      throw new Error("ThreeBatchRenderer failed to initialize browser page");
    }

    const base64BySize = await this.page.evaluate(
      async (model: RenderSceneModel, targetSizes: number[]) => {
        const w = window as unknown as {
          __mcRenderer: {
            renderSceneToPngs: (
              renderer: unknown,
              cache: unknown,
              m: RenderSceneModel,
              s: number[]
            ) => Promise<Record<number, string>>;
          };
          __renderer: unknown;
          __texCache: unknown;
        };
        return w.__mcRenderer.renderSceneToPngs(w.__renderer, w.__texCache, model, targetSizes);
      },
      job,
      sizes
    );

    const out = new Map<number, Buffer>();
    for (const [k, b64] of Object.entries(base64BySize)) {
      if (b64) {
        out.set(Number(k), Buffer.from(b64, "base64"));
      }
    }
    return out;
  }

  public async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
      this.page = null;
      this.initPromise = null;
    }
    if (this.profileDir) {
      try {
        fs.rmSync(this.profileDir, { recursive: true, force: true });
      } catch {
        // Ignore temp cleanup errors on Windows
      }
      this.profileDir = null;
    }
  }
}
