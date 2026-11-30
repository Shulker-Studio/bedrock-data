import fs from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import { defineConfig, type Connect, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const ROOT = path.resolve(import.meta.dirname);
const DATA_DIST = path.join(ROOT, "data-dist");

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

function serveLocalDataPlugin(): Plugin {
  const attach = (middlewares: Connect.Server) => {
    middlewares.use("/data", (req: IncomingMessage, res: ServerResponse, next: Connect.NextFunction) => {
      let rel: string;
      try {
        rel = decodeURIComponent((req.url || "/").split("?")[0]).replace(/^\/+/, "");
      } catch {
        res.statusCode = 400;
        res.end("Bad Request");
        return;
      }
      const file = path.resolve(DATA_DIST, rel);
      if (file !== DATA_DIST && !file.startsWith(DATA_DIST + path.sep)) {
        res.statusCode = 403;
        res.end("Forbidden");
        return;
      }
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        next();
        return;
      }
      const ext = path.extname(file).toLowerCase();
      res.setHeader("Content-Type", MIME[ext] || "application/octet-stream");
      res.setHeader("Access-Control-Allow-Origin", "*");
      fs.createReadStream(file).pipe(res);
    });
  };
  return {
    name: "serve-local-data-dist",
    configureServer(server) {
      attach(server.middlewares);
    },
    configurePreviewServer(server) {
      attach(server.middlewares);
    },
  };
}

export default defineConfig({
  root: path.join(ROOT, "web"),
  base: "./",
  resolve: {
    alias: {
      "@shulker-studio/bedrock-schema": path.join(ROOT, "packages", "schema", "index.ts"),
      "@shulker-studio/bedrock-codec": path.join(ROOT, "packages", "codec", "index.ts"),
      "@shulker-studio/bedrock-resolver/durability": path.join(ROOT, "packages", "resolver", "durability.ts"),
      "@shulker-studio/bedrock-resolver": path.join(ROOT, "packages", "resolver", "index.ts"),
      "@shulker-studio/bedrock-renderer": path.join(ROOT, "packages", "renderer", "index.ts"),
      "@shulker-studio/bedrock-pack-parser/browser": path.join(ROOT, "packages", "pack-parser", "browser.ts"),
      "@shulker-studio/bedrock-pack-parser": path.join(ROOT, "packages", "pack-parser", "index.ts"),
      "@shulker-studio/bedrock-ui/overlays.css": path.join(ROOT, "packages", "ui", "styles", "overlays.css"),
      "@shulker-studio/bedrock-ui/ui-components.css": path.join(ROOT, "packages", "ui", "styles", "ui-components.css"),
      "@shulker-studio/bedrock-ui": path.join(ROOT, "packages", "ui", "index.js"),
    },
  },
  plugins: [react(), serveLocalDataPlugin()],
  build: {
    outDir: path.join(ROOT, "site-dist"),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: path.join(ROOT, "web", "index.html"),
        trims: path.join(ROOT, "web", "trims.html"),
        banner: path.join(ROOT, "web", "banner.html"),
        text: path.join(ROOT, "web", "text.html"),
        form: path.join(ROOT, "web", "form.html"),
        pack: path.join(ROOT, "web", "pack.html"),
        dev: path.join(ROOT, "web", "dev.html"),
      },
    },
  },
});
