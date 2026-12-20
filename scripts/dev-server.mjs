import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { buildAll, DIST_DIR, REPO_ROOT, SRC_DIR } from "./build.mjs";

const PORT = parseInt(process.env.DEV_PORT || "8787", 10);
const LOCAL_ENGINES_DIR = path.join(REPO_ROOT, "local-engines");

let latestBuild = buildAll({ write: true, includeDevBundle: false });
let buildError = null;
let rebuildTimer = null;

function triggerRebuild(changedFile) {
  clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(() => {
    const start = performance.now();
    try {
      latestBuild = buildAll({ write: true, includeDevBundle: false });
      buildError = null;
      const ms = (performance.now() - start).toFixed(1);
      console.log(`[dev] Rebuilt in ${ms}ms (${changedFile})`);
    } catch (err) {
      buildError = err;
      console.error(`[dev] Build failed after change in ${changedFile}:`, err.message);
    }
  }, 40);
}

try {
  const watcher = fs.watch(SRC_DIR, { recursive: true }, (_event, filename) => {
    if (filename) triggerRebuild(filename);
  });
  watcher.on("error", (err) => console.error("[dev] Watch error:", err.message));
} catch (err) {
  console.error("[dev] Recursive watch unavailable:", err.message);
}

const MIME_TYPES = {
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".wasm": "application/wasm",
  ".onnx": "application/octet-stream",
  ".mjs": "application/javascript; charset=utf-8"
};

const server = http.createServer((req, res) => {
  let urlPath;
  try {
    urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
  } catch (_) {
    res.writeHead(400);
    res.end("Bad request");
    return;
  }
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  if (urlPath === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: !buildError, error: buildError?.message || null }));
    return;
  }

  if (urlPath === "/dev-bundle.js") {
    if (buildError) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(`Build error: ${buildError.message}`);
      return;
    }
    res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
    res.end(latestBuild.devHotBundle);
    return;
  }

  const serveSafeFile = (baseDir, relPath) => {
    let realBase, target;
    try {
      realBase = fs.realpathSync(baseDir);
      const resolved = path.resolve(realBase, relPath);
      if (!resolved.startsWith(realBase + path.sep)) return false;
      target = fs.realpathSync(resolved);
      if (!target.startsWith(realBase + path.sep) || fs.statSync(target).isDirectory()) return false;
    } catch (_) {
      return false;
    }
    const ext = path.extname(target);
    const stream = fs.createReadStream(target);
    stream.on("error", () => {
      if (!res.headersSent) res.writeHead(500);
      res.end("Read error");
    });
    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
    stream.pipe(res);
    return true;
  };

  if (urlPath.startsWith("/dist/")) {
    if (!serveSafeFile(DIST_DIR, urlPath.slice("/dist/".length))) {
      res.writeHead(404);
      res.end("Not found");
    }
    return;
  }

  if (urlPath.startsWith("/local-engines/") && fs.existsSync(LOCAL_ENGINES_DIR)) {
    if (!serveSafeFile(LOCAL_ENGINES_DIR, urlPath.slice("/local-engines/".length))) {
      res.writeHead(404);
      res.end("Not found");
    }
    return;
  }

  res.writeHead(404);
  res.end("Not found");
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[dev] Serving hot-reload bundle at http://127.0.0.1:${PORT}/dev-bundle.js`);
  console.log(`[dev] Serving dist chunks at http://127.0.0.1:${PORT}/dist/`);
  console.log(`[dev] Watching src/ for edits...`);
});
