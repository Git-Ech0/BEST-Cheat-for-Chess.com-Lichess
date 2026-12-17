const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const REPO_ROOT = path.resolve(__dirname, "..");

test("dist/ chunks match src/ and stay well below GreasyFork 2MB limit", async () => {
  const { buildAll, CHUNKS } = await import("../scripts/build.mjs");
  const checkRes = buildAll({ write: false, check: true });
  assert.equal(checkRes.ok, true);

  for (const chunk of CHUNKS) {
    const chunkPath = path.join(REPO_ROOT, "dist", chunk.file);
    assert.ok(fs.existsSync(chunkPath), `Missing dist/${chunk.file}`);
    const bytes = fs.statSync(chunkPath).size;
    assert.ok(bytes > 0 && bytes < 600 * 1024, `dist/${chunk.file} size unexpected: ${bytes}`);
  }
});

test("GreasyFork userscript stub is < 10KB and pins all @require chunks to current version tag", async () => {
  const { CHUNKS } = await import("../scripts/build.mjs");
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  const userJsPath = path.join(REPO_ROOT, "userscript", "best-cheat.user.js");
  const userJs = fs.readFileSync(userJsPath, "utf8");

  assert.ok(Buffer.byteLength(userJs) < 10 * 1024, "GreasyFork loader script should stay tiny (<10KB)");
  assert.match(userJs, new RegExp(`//\\s*@version\\s+${pkg.version.replace(/\./g, "\\.")}\\b`));
  assert.match(userJs, /\/\/\s*@run-at\s+document-start\b/);

  for (const chunk of CHUNKS) {
    const expectedUrl = `https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@v${pkg.version}/dist/${chunk.file}`;
    assert.ok(userJs.includes(expectedUrl), `Missing @require URL in best-cheat.user.js: ${expectedUrl}`);
  }

  // Verify valid JS syntax
  new vm.Script(userJs, { filename: "best-cheat.user.js" });
});

test("Dev hot-reload userscript compiles cleanly", () => {
  const devJsPath = path.join(REPO_ROOT, "userscript", "best-cheat.dev.user.js");
  const devJs = fs.readFileSync(devJsPath, "utf8");
  new vm.Script(devJs, { filename: "best-cheat.dev.user.js" });
  assert.match(devJs, /127\.0\.0\.1:8787\/dev-bundle\.js/);
});
