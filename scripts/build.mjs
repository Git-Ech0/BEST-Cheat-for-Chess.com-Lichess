import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "..");
export const SRC_DIR = path.join(REPO_ROOT, "src");
export const DIST_DIR = path.join(REPO_ROOT, "dist");

export const CHUNKS = [
  {
    file: "01-core.js",
    title: "Core Runtime, Engine Registry, State, Settings & Storage",
    preamble: "bootstrapRegistry",
    modules: [
      "core/runtime.js",
      "engines/registry.js",
      "core/state.js",
      "core/colors.js",
      "core/config.js",
      "core/storage.js"
    ]
  },
  {
    file: "02-hooks.js",
    title: "Synchronous Document-Start WebSocket, RAF/Trust & Lichess Puzzle Hooks",
    modules: [
      "hooks/ws-capture.js",
      "hooks/synthetic-trust.js",
      "hooks/lichess-puzzles.js",
      "hooks/install.js"
    ],
    epilogue: '__BC.require("hooks/install.js");'
  },
  {
    file: "03-i18n.js",
    title: "Localization Dictionaries (11 Languages) & Translation Helpers",
    modules: [
      "i18n/lang-list.js",
      "i18n/en.json",
      "i18n/es.json",
      "i18n/fr.json",
      "i18n/de.json",
      "i18n/pt.json",
      "i18n/ru.json",
      "i18n/zh.json",
      "i18n/hi.json",
      "i18n/ar.json",
      "i18n/tr.json",
      "i18n/vi.json",
      "i18n/index.js"
    ]
  },
  {
    file: "04-chess.js",
    title: "ChessMini Engine, Board FEN Logic, Chessground Adapter & Clock Readers",
    modules: [
      "chess/board-fen.js",
      "chess/chess-mini.js",
      "chess/checkmate-types.js",
      "chess/chessground-adapter.js",
      "chess/cc-variants-adapter.js",
      "chess/cc-fog-observer.js",
      "chess/worldchess-adapter.js",
      "analysis/clocks.js"
    ]
  },
  {
    file: "05-features.js",
    title: "Streamer Cosmetics, Studio Mods, Background Music & Game History Replay",
    modules: [
      "features/cosmetics-streamer.js",
      "features/studio-mods.js",
      "features/music-player.js",
      "features/game-history.js",
      "features/move-audio.js"
    ]
  },
  {
    file: "06-openings.js",
    title: "Lichess Explorer, Opening Repertoire & Player-Specific Opening Books",
    modules: [
      "chess/openings-book.js",
      "chess/player-openings.js",
      "chess/openings-repertoire.js"
    ]
  },
  {
    file: "07-visuals.js",
    title: "Visual Overlays, Simulated Cursor, Tactical Pins, Ghost Board, PV & Eval Bar",
    modules: [
      "visuals/visual-manager.js",
      "visuals/sim-cursor.js",
      "visuals/grade-promo-visuals.js",
      "visuals/tactical-overlays.js",
      "visuals/pv-multibest.js",
      "visuals/ghost-board.js",
      "visuals/eval-bar.js"
    ]
  },
  {
    file: "08-engines.js",
    title: "WASM/ASM Engine Core, IndexedDB Downloader, Maia-3 ONNX Runtime & SF19 Grader",
    modules: [
      "engines/engine-core.js",
      "engines/cache-download.js",
      "engines/maia3.js",
      "engines/hivemind.js",
      "engines/obscuro-fow.js",
      "engines/grader.js",
      "engines/loader.js"
    ]
  },
  {
    file: "09-analysis.js",
    title: "Humanization Gradient, Cloud APIs, Local Analysis, Move Explainer & Best-Move Dispatch",
    modules: [
      "analysis/human-gradient.js",
      "analysis/move-explainer.js",
      "analysis/cloud-apis.js",
      "analysis/local-analyze.js",
      "analysis/dispatch.js"
    ]
  },
  {
    file: "10-puzzles-automation.js",
    title: "Puzzle Solvers, Hover/Premove, Opp-Turn Precompute, Move Execution & Auto-Queue",
    modules: [
      "puzzles/solution-reader.js",
      "puzzles/puzzle-pace.js",
      "automation/hover-premove.js",
      "automation/precompute.js",
      "automation/move-executor.js",
      "automation/auto-queue.js",
      "automation/game-transitions.js"
    ]
  },
  {
    file: "11-ui.js",
    title: "Shadow DOM Stylesheet, Templates, Theme Manager, Modal Binders & UI Sync",
    modules: [
      "ui/styles.css",
      "ui/templates/panel-html.js",
      "ui/theme.js",
      "ui/ui-elements.js",
      "ui/panel-resize.js",
      "ui/bind-helpers.js",
      "ui/bind-local-modal.js",
      "ui/bind-studio.js",
      "ui/bind-advanced-ui.js",
      "ui/config-preview.js",
      "ui/bind-visuals-modal.js",
      "ui/bind-controls.js",
      "ui/workspace-layout.js",
      "ui/create-ui.js",
      "ui/update-ui.js"
    ]
  },
  {
    file: "12-main.js",
    title: "Main Tick Loop, Input Capture, Live Presence & Bootstrap Entrypoint",
    modules: [
      "main/tick-loop.js",
      "main/input-capture.js",
      "main/live-presence.js",
      "main/bootstrap.js"
    ]
  }
];

function collectAllSrcFiles(dir, prefix = "") {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${ent.name}` : ent.name;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...collectAllSrcFiles(full, rel));
    else if (/\.(js|json|css)$/.test(ent.name)) out.push(rel);
  }
  return out;
}

const REGISTRY_BOOTSTRAP = `const root = typeof globalThis !== "undefined" ? globalThis : window;
const __BC = (root.__BEST_CHESS_MODULES__ = root.__BEST_CHESS_MODULES__ || {
    defs: Object.create(null),
    cache: Object.create(null),
    define(id, factory) {
        this.defs[id] = factory;
    },
    has(id) {
        return Boolean(this.defs[id]);
    },
    require(id) {
        if (this.cache[id]) return this.cache[id].exports;
        const factory = this.defs[id];
        if (!factory) throw new Error("[BestChess] Missing module: " + id);
        const module = { id, exports: {} };
        this.cache[id] = module;
        try {
            factory(module, module.exports, (dep) => this.require(dep));
        } catch (err) {
            delete this.cache[id];
            throw err;
        }
        return module.exports;
    }
});
`;

const CHUNK_SHARED_PREAMBLE = `const __BC = (typeof globalThis !== "undefined" ? globalThis : window).__BEST_CHESS_MODULES__;
if (!__BC) throw new Error("[BestChess] Module registry not initialized (load 01-core.js first).");
`;

function resolveModuleId(fromId, spec, knownIds) {
  const dir = path.posix.dirname(fromId);
  let resolved = path.posix.normalize(dir === "." ? spec : `${dir}/${spec}`);
  if (!/\.(js|json|css)$/.test(resolved)) resolved += ".js";
  if (!knownIds.has(resolved)) {
    throw new Error(`Unresolved require("${spec}") from "${fromId}" -> "${resolved}"`);
  }
  return resolved;
}

function rewriteRequires(code, fromId, knownIds) {
  return code.replace(/\brequire\s*\(\s*(["'])(\.\.?\/[^"']+)\1\s*\)/g, (_m, _q, spec) => {
    const targetId = resolveModuleId(fromId, spec, knownIds);
    return `require(${JSON.stringify(targetId)})`;
  });
}

function escapeTemplateLiteral(text) {
  return text.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${");
}

function indentBlock(text, spaces = 4) {
  const pad = " ".repeat(spaces);
  return text
    .split("\n")
    .map((l) => (l.length ? pad + l : l))
    .join("\n");
}

export function buildAll({ write = true, check = false, includeDevBundle = false } = {}) {
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  const allSrcFiles = new Set(collectAllSrcFiles(SRC_DIR));
  const manifestModules = new Set();

  for (const chunk of CHUNKS) {
    for (const modId of chunk.modules) {
      if (manifestModules.has(modId)) {
        throw new Error(`Duplicate module in CHUNKS manifest: ${modId}`);
      }
      if (!allSrcFiles.has(modId)) {
        throw new Error(`Missing source file on disk for manifest entry: src/${modId}`);
      }
      manifestModules.add(modId);
    }
  }
  for (const f of allSrcFiles) {
    if (!manifestModules.has(f)) {
      throw new Error(`Orphan source file not registered in CHUNKS manifest: src/${f}`);
    }
  }

  const outputs = new Map();
  const devParts = [];

  for (const chunk of CHUNKS) {
    const parts = [];
    parts.push(`// ============================================================================`);
    parts.push(`// BEST Cheat for Chess.com & Lichess v${pkg.version} — ${chunk.file}`);
    parts.push(`// ${chunk.title}`);
    parts.push(`// Generated from src/ by scripts/build.mjs (unminified, readable source).`);
    parts.push(`// ============================================================================`);
    parts.push(`(function () {`);
    parts.push(`    "use strict";`);
    parts.push("");
    parts.push(indentBlock(chunk.preamble === "bootstrapRegistry" ? REGISTRY_BOOTSTRAP : CHUNK_SHARED_PREAMBLE, 4));

    for (const modId of chunk.modules) {
      const fullPath = path.join(SRC_DIR, modId);
      const raw = fs.readFileSync(fullPath, "utf8").replace(/\r\n/g, "\n");

      parts.push(`    // --- module: ${modId} ---`);
      if (modId.endsWith(".json")) {
        const parsed = JSON.parse(raw);
        const pretty = JSON.stringify(parsed, null, 2);
        parts.push(`    __BC.define(${JSON.stringify(modId)}, function (module) {`);
        parts.push(`        module.exports = ${indentBlock(pretty, 8).trimStart()};`);
        parts.push(`    });`);
      } else if (modId.endsWith(".css")) {
        parts.push(`    __BC.define(${JSON.stringify(modId)}, function (module) {`);
        parts.push(`        module.exports = \`${escapeTemplateLiteral(raw)}\`;`);
        parts.push(`    });`);
      } else {
        // Validate module JS syntax first
        new vm.Script(`(function(exports, require, module){\n${raw}\n})`, { filename: fullPath });
        const rewritten = rewriteRequires(raw.trimEnd(), modId, manifestModules);
        parts.push(`    __BC.define(${JSON.stringify(modId)}, function (module, exports, require) {`);
        parts.push(indentBlock(rewritten, 8));
        parts.push(`    });`);
      }
      parts.push("");
    }

    if (chunk.epilogue) {
      parts.push(`    ${chunk.epilogue}`);
    }
    parts.push(`})();`);
    parts.push("");

    const chunkCode = parts.join("\n");
    // Validate syntax of generated chunk
    new vm.Script(chunkCode, { filename: chunk.file });
    outputs.set(chunk.file, chunkCode);
    if (chunk.file !== "01-core.js" && chunk.file !== "02-hooks.js") {
      devParts.push(chunkCode);
    }
  }

  if (check) {
    const stale = [];
    for (const [file, expected] of outputs) {
      const target = path.join(DIST_DIR, file);
      if (!fs.existsSync(target) || fs.readFileSync(target, "utf8").replace(/\r\n/g, "\n") !== expected) {
        stale.push(file);
      }
    }
    if (fs.existsSync(DIST_DIR)) {
      for (const ent of fs.readdirSync(DIST_DIR)) {
        if (ent !== "dev-bundle.js" && !outputs.has(ent)) {
          stale.push(`extra:${ent}`);
        }
      }
    }
    if (stale.length) {
      throw new Error(`dist/ is out of date with src/: ${stale.join(", ")}. Run "npm run build".`);
    }
    return { outputs, ok: true };
  }

  if (write) {
    fs.mkdirSync(DIST_DIR, { recursive: true });
    for (const [file, code] of outputs) {
      fs.writeFileSync(path.join(DIST_DIR, file), code, "utf8");
    }
    if (includeDevBundle) {
      const coreCode = outputs.get("01-core.js");
      const hooksCode = outputs.get("02-hooks.js");
      const fullDev = [
        coreCode,
        hooksCode,
        ...devParts,
        `globalThis.__BEST_CHESS_MODULES__.require("main/bootstrap.js").boot();\n`
      ].join("\n");
      fs.writeFileSync(path.join(DIST_DIR, "dev-bundle.js"), fullDev, "utf8");
    }
  }

  const devHotBundle = [
    ...devParts,
    `globalThis.__BEST_CHESS_MODULES__.require("main/bootstrap.js").boot();\n`
  ].join("\n");

  return { outputs, devHotBundle, ok: true };
}

export function sha256Base64(content) {
  return crypto.createHash("sha256").update(content, "utf8").digest("base64");
}

export function formatRequireBlock(outputs, ref) {
  return CHUNKS.map((chunk) => {
    const code = outputs.get(chunk.file);
    if (code === undefined) throw new Error(`Missing built chunk for @require: ${chunk.file}`);
    const hash = sha256Base64(code);
    return `// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@${ref}/dist/${chunk.file}#sha256=${hash}`;
  }).join("\n");
}

export function rewriteUserScriptRequires(src, outputs, ref) {
  const block = formatRequireBlock(outputs, ref);
  const re = /(?:^\/\/\s*@require\s+https:\/\/cdn\.jsdelivr\.net\/gh\/Git-Ech0\/BEST-Cheat-for-Chess\.com-Lichess@[^\n]+\n?)+/m;
  if (!re.test(src)) {
    throw new Error("Could not find jsDelivr @require block in userscript/best-cheat.user.js");
  }
  return src.replace(re, `${block}\n`);
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const args = new Set(process.argv.slice(2));
  const check = args.has("--check");
  const includeDev = args.has("--dev");
  const syncRequires = args.has("--sync-requires");
  const res = buildAll({ write: !check, check, includeDevBundle: includeDev });
  if (check) {
    console.log(`[build:check] All ${res.outputs.size} dist/ chunks match src/ cleanly.`);
  } else {
    const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
    let ref = `v${pkg.version}`;
    try {
      const distSha = execFileSync("git", ["log", "-1", "--format=%H", "--", "dist"], {
        cwd: REPO_ROOT,
        encoding: "utf8"
      }).trim();
      if (/^[a-f0-9]{40}$/.test(distSha)) ref = distSha;
    } catch (_) {}
    let totalBytes = 0;
    for (const [file, code] of res.outputs) {
      const kb = (Buffer.byteLength(code) / 1024).toFixed(1);
      totalBytes += Buffer.byteLength(code);
      console.log(`  built dist/${file.padEnd(26)} ${kb.padStart(7)} KB`);
    }
    console.log(`[build] Wrote ${res.outputs.size} chunks (${(totalBytes / 1024).toFixed(1)} KB total).`);
    if (syncRequires) {
      if (!/^[a-f0-9]{40}$/.test(ref)) {
        throw new Error(`Refusing to sync @require with non-SHA ref "${ref}". Commit dist/ first.`);
      }
      const userScriptPath = path.join(REPO_ROOT, "userscript", "best-cheat.user.js");
      const current = fs.readFileSync(userScriptPath, "utf8").replace(/\r\n/g, "\n");
      const updated = rewriteUserScriptRequires(current, res.outputs, ref);
      fs.writeFileSync(userScriptPath, updated, "utf8");
      console.log(`[build] Synced userscript/best-cheat.user.js @require block to ${ref} with SHA-256 SRI.`);
    } else {
      console.log(`[build] GreasyFork @require block (ref=${ref}):`);
      console.log(formatRequireBlock(res.outputs, ref));
    }
  }
}
