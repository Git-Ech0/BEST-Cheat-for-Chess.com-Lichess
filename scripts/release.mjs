import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { buildAll, CHUNKS, REPO_ROOT } from "./build.mjs";

const args = process.argv.slice(2);
const versionArg = args.find((a) => !a.startsWith("-"));
const doPush = args.includes("--push");
const dryRun = args.includes("--dry-run");

if (!versionArg || !/^\d+\.\d+\.\d+$/.test(versionArg)) {
  console.error("Usage: npm run release -- <semver> [--push] [--dry-run]");
  console.error("Example: npm run release -- 17.6.1 --push");
  process.exit(1);
}

const tagName = `v${versionArg}`;
const pkgPath = path.join(REPO_ROOT, "package.json");
const userScriptPath = path.join(REPO_ROOT, "userscript", "best-cheat.user.js");
const devScriptPath = path.join(REPO_ROOT, "userscript", "best-cheat.dev.user.js");

const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
pkg.version = versionArg;

if (!dryRun) {
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n", "utf8");
}

// Rebuild dist/ with updated version banner
buildAll({ write: !dryRun, includeDevBundle: false });

// Sync @version and @require jsDelivr tag URLs in userscript/best-cheat.user.js
let userScript = fs.readFileSync(userScriptPath, "utf8").replace(/\r\n/g, "\n");
userScript = userScript.replace(/(\/\/\s*@version\s+)\S+/, `$1${versionArg}`);
userScript = userScript.replace(
  /(https:\/\/cdn\.jsdelivr\.net\/gh\/Git-Ech0\/BEST-Cheat-for-Chess\.com-Lichess@)[^/]+(\/dist\/)/g,
  `$1${tagName}$2`
);

// Verify every CHUNKS file is present in @require
for (const chunk of CHUNKS) {
  const expectedUrl = `https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@${tagName}/dist/${chunk.file}`;
  if (!userScript.includes(expectedUrl)) {
    throw new Error(`Missing @require in best-cheat.user.js: ${expectedUrl}`);
  }
}

let devScript = fs.readFileSync(devScriptPath, "utf8").replace(/\r\n/g, "\n");
devScript = devScript.replace(/(\/\/\s*@version\s+)\S+/, `$1${versionArg}-dev`);

if (!dryRun) {
  fs.writeFileSync(userScriptPath, userScript, "utf8");
  fs.writeFileSync(devScriptPath, devScript, "utf8");
}

console.log("[release] Running test suite...");
const testFiles = fs.readdirSync(path.join(REPO_ROOT, "tests")).filter((f) => f.endsWith(".test.js")).sort().map((f) => `tests/${f}`);
execFileSync("node", ["--test", ...testFiles], {
  cwd: REPO_ROOT,
  stdio: "inherit"
});

if (dryRun) {
  console.log(`[release] Dry run complete for ${tagName}. No files modified or tagged.`);
  process.exit(0);
}

execFileSync("git", ["add", "package.json", "dist", "userscript"], { cwd: REPO_ROOT, stdio: "inherit" });
execFileSync("git", ["commit", "-m", `release: ${tagName}`], { cwd: REPO_ROOT, stdio: "inherit" });
execFileSync("git", ["tag", "-a", tagName, "-m", `Release ${tagName}`], { cwd: REPO_ROOT, stdio: "inherit" });

if (doPush) {
  execFileSync("git", ["push", "origin", "main", "--tags"], { cwd: REPO_ROOT, stdio: "inherit" });
  console.log(`[release] Pushed ${tagName} to GitHub!`);
} else {
  console.log(`[release] Committed & tagged ${tagName}. Run: git push origin main --tags`);
}
