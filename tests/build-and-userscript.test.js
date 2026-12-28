const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");

const REPO_ROOT = path.resolve(__dirname, "..");

test("dist/ chunks match src/ and stay well below GreasyFork 2MB limit", async () => {
  const { buildAll, CHUNKS } = await import("../scripts/build.mjs");
  const checkRes = buildAll({ write: false, check: true });
  assert.equal(checkRes.ok, true);

  for (const chunk of CHUNKS) {
    const chunkPath = path.join(REPO_ROOT, "dist", chunk.file);
    assert.ok(fs.existsSync(chunkPath), `Missing dist/${chunk.file}`);
    const bytes = fs.statSync(chunkPath).size;
    assert.ok(bytes > 0 && bytes < 1024 * 1024, `dist/${chunk.file} size unexpected: ${bytes}`);
  }
});

test("GreasyFork userscript stub is < 10KB and pins all @require chunks with valid SRI hashes", async () => {
  const { CHUNKS, sha256Base64 } = await import("../scripts/build.mjs");
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  const userJsPath = path.join(REPO_ROOT, "userscript", "best-cheat.user.js");
  const userJs = fs.readFileSync(userJsPath, "utf8").replace(/\r\n/g, "\n");

  assert.ok(Buffer.byteLength(userJs) < 10 * 1024, "GreasyFork loader script should stay tiny (<10KB)");
  assert.match(userJs, new RegExp(`//\\s*@version\\s+${pkg.version.replace(/\./g, "\\.")}\\b`));
  assert.match(userJs, /\/\/\s*@run-at\s+document-start\b/);

  const verEsc = pkg.version.replace(/\./g, "\\.");
  const pinnedRefs = new Set();
  const pinnedHashes = new Map();
  for (const chunk of CHUNKS) {
    const re = new RegExp(
      `^//\\s*@require\\s+https://cdn\\.jsdelivr\\.net/gh/Git-Ech0/BEST-Cheat-for-Chess\\.com-Lichess@([a-f0-9]{40}|v${verEsc})/dist/${chunk.file.replace(/\./g, "\\.")}#sha256=([A-Za-z0-9+/]{43}=)$`,
      "m"
    );
    const m = userJs.match(re);
    assert.ok(m, `Missing valid SRI-pinned @require for dist/${chunk.file}`);
    pinnedRefs.add(m[1]);
    pinnedHashes.set(chunk.file, m[2]);
  }

  assert.equal(pinnedRefs.size, 1, `All @require chunks must share one ref, found: ${[...pinnedRefs].join(", ")}`);
  const [pinnedRef] = pinnedRefs;
  const requireLocalDistMatch = process.env.VERIFY_DIST_SRI === "1" || pinnedRef === `v${pkg.version}`;

  if (requireLocalDistMatch) {
    for (const chunk of CHUNKS) {
      const distCode = fs.readFileSync(path.join(REPO_ROOT, "dist", chunk.file), "utf8").replace(/\r\n/g, "\n");
      assert.equal(
        pinnedHashes.get(chunk.file),
        sha256Base64(distCode),
        `SRI hash mismatch for dist/${chunk.file} against local dist/`
      );
    }
  } else {
    let hasCommit = false;
    try {
      execFileSync("git", ["cat-file", "-e", `${pinnedRef}^{commit}`], { cwd: REPO_ROOT, stdio: "ignore" });
      hasCommit = true;
    } catch (_) {}
    if (hasCommit) {
      for (const chunk of CHUNKS) {
        const committed = execFileSync("git", ["show", `${pinnedRef}:dist/${chunk.file}`], {
          cwd: REPO_ROOT,
          encoding: "utf8",
          maxBuffer: 16 * 1024 * 1024
        }).replace(/\r\n/g, "\n");
        assert.equal(
          pinnedHashes.get(chunk.file),
          sha256Base64(committed),
          `SRI hash mismatch for dist/${chunk.file} at pinned commit ${pinnedRef}`
        );
      }
    }
  }

  // Verify valid JS syntax
  new vm.Script(userJs, { filename: "best-cheat.user.js" });
});

test("Live GitHub dev/tester userscript compiles cleanly and covers all chunks", async () => {
  const { CHUNKS } = await import("../scripts/build.mjs");
  const devJsPath = path.join(REPO_ROOT, "userscript", "best-cheat.dev.user.js");
  const devJs = fs.readFileSync(devJsPath, "utf8");
  new vm.Script(devJs, { filename: "best-cheat.dev.user.js" });
  assert.match(devJs, /raw\.githubusercontent\.com/);
  assert.match(devJs, /cdn\.jsdelivr\.net\/gh/);
  for (const chunk of CHUNKS) {
    assert.ok(devJs.includes(`"${chunk.file}"`), `Missing chunk in best-cheat.dev.user.js: ${chunk.file}`);
  }
});
