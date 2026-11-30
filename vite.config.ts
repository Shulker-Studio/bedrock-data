import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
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
  const attach = (middlewares: any) => {
    middlewares.use("/data", (req: any, res: any, next: any) => {
      const rel = decodeURIComponent((req.url || "/").split("?")[0]).replace(/^\/+/, "");
      const file = path.join(DATA_DIST, rel);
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
  publicDir: path.join(ROOT, "web", "public"),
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
        dev: path.join(ROOT, "web", "dev.html"),
      },
    },
  },
});
