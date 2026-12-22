# BEST Cheat for Chess.com & Lichess

Modular source repository for **BEST Cheat for Chess.com & Lichess (Stockfish 19, Maia-3 & Humanization)**, engineered so a lightweight GreasyFork userscript (`< 4 KB`) loads all runtime modules cleanly from GitHub via jsDelivr without hitting GreasyFork's 2 MB single-script size limit.

## Why This Repo Exists

At **v17.6.0**, the monolithic userscript exceeded **2.13 MB** (33,000+ lines), crossing GreasyFork's 2 MB script ceiling.
This repository decomposes the entire codebase into logical CommonJS-style modules under `src/`, compiles them into **12 ordered, unminified runtime chunks** under `dist/`, and provides:

1. **GreasyFork Production Loader (`userscript/best-cheat.user.js`)** — A tiny loader script containing the `==UserScript==` header and 12 immutable commit-SHA + `#sha256=` SRI-pinned `@require` chunks served over jsDelivr.
2. **Local Hot-Reload Dev Workflow (`npm run dev`)** — Watches `src/` for changes, rebuilds in milliseconds, and serves `/dev-bundle.js` from `http://127.0.0.1:8787` to `userscript/best-cheat.dev.user.js`.
3. **Automated Tests & Freshness Checks (`npm test`, `npm run build:check`)** — Validates `ChessMini` move generation, all 11 i18n JSON dictionaries, chunk integrity, and full document-start boot order inside a Node VM sandbox.
4. **One-Command Releases (`npm run release -- <version> --push`)** — Syncs `package.json`, rebuilds `dist/`, updates `@version` and `@require` tags in `userscript/best-cheat.user.js`, runs tests, commits, tags `v<version>`, and optionally pushes to GitHub.

---

## Repository Structure

```text
BEST-Cheat-for-Chess.com-Lichess/
├── src/
│   ├── core/                    # Runtime shared state, config, settings, storage, colors
│   ├── hooks/                   # Document-start WebSocket, rAF/isTrusted, Lichess puzzle hooks
│   ├── chess/                   # ChessMini tracker, board FEN, Chessground adapter, openings
│   ├── visuals/                 # VisualManager, SimCursor, tactical pins, ghost board, PV, eval bar
│   ├── engines/                 # Engine registry, WASM/ASM core, IDB cache/downloader, Maia-3, SF19 grader
│   ├── analysis/                # Clocks, cloud APIs, local analysis, humanization gradient, dispatch
│   ├── puzzles/                 # Chess.com & Lichess puzzle solution readers & battle pacing
│   ├── automation/              # Hover/premove, opp-turn precompute, move executor, auto-queue, transitions
│   ├── features/                # Streamer cosmetics, studio mods, music/radio player, game history/replay
│   ├── i18n/                    # 11 language JSON dictionaries + translation helpers
│   ├── ui/                      # Shadow DOM CSS, HTML templates, theme manager, modal binders, UI sync
│   └── main/                    # 50ms tick loop, input/keybind capture, live presence, bootstrap
├── dist/                        # 12 compiled, unminified chunks loaded via @require
├── userscript/
│   ├── best-cheat.user.js       # Production GreasyFork loader (<4 KB)
│   └── best-cheat.dev.user.js   # Local hot-reload dev loader (points to 127.0.0.1:8787)
├── scripts/
│   ├── build.mjs                # Zero-dependency bundler & --check freshness validator
│   ├── dev-server.mjs           # File watcher + HTTP server for local dev & local engine assets
│   └── release.mjs              # Version bump + dist build + @require tag sync + git tag/push
├── tests/
│   ├── chess-mini.test.js          # Move generation, castling, en passant, promotion, SAN, FEN tests
│   ├── i18n.test.js                # Validates all 11 language JSON packs
│   ├── build-and-userscript.test.js # Verifies dist/ sync, chunk sizes, and @require tags
│   ├── runtime-boot.test.js        # Boots all 12 dist/ chunks + loader in a VM sandbox
│   ├── bugfixes-regression.test.js # Regression checks for WS moves, UCI handshake, CSP & clocks
│   ├── abort-safety.test.js        # Guards delayed account checks & auto-abort safety
│   └── binary-download.test.js     # Binary download cross-realm & fallback regressions
└── .github/workflows/ci.yml     # Runs build:check & tests on push/PR/tags
```

---

## Development & Testing Workflow

Requires **Node.js >= 18** (no external `npm install` packages needed).

```bash
# 1. Verify build matches src/ and run all tests
npm run build:check
npm test

# 2. Start local hot-reload dev server (watches src/ and serves on http://127.0.0.1:8787)
npm run dev
```

### Using the Local Dev Userscript
1. Run `npm run dev`.
2. Install `userscript/best-cheat.dev.user.js` in Tampermonkey (disable the production script while developing).
3. Edit any module under `src/`, save, and refresh Chess.com or Lichess — changes take effect immediately without pushing to GitHub.
4. *(Optional)* Place local `.wasm` / `.onnx` engine binaries in a `local-engines/` folder (ignored or kept alongside) and set Local Server URL in the script to `http://127.0.0.1:8787/local-engines` to serve them straight from the dev server.

---

## Publishing Updates (GitHub + GreasyFork)

Because `userscript/best-cheat.user.js` uses **immutable 40-char commit-SHA + `#sha256=` SRI-pinned jsDelivr `@require` URLs** (`...@<commit-sha>/dist/01-core.js#sha256=<base64>`), GreasyFork accepts the CDN links, users never receive mismatched code while you push work-in-progress commits to `main`, and every chunk is integrity-verified by the userscript manager.

> **License & Contributions:** Copyright © 2026 Ech0 — **All Rights Reserved**. Unauthorized copying, mirroring, or redistribution is prohibited. External pull requests are disabled on this repository.

### Release Steps
```bash
# Preview changes & run full build/tests without modifying files or committing
npm run release -- 17.6.6 --dry-run

# Bump version, rebuild dist/, update @version/@require tags, test, commit, tag v17.6.6, and push
npm run release -- 17.6.6 --push
```

### Updating GreasyFork
1. Run `npm run release -- <new-version> --push` (commits `dist/` first, then pins `userscript/best-cheat.user.js` to that commit SHA and SHA-256 SRI hashes).
2. Open `userscript/best-cheat.user.js` and paste its entire contents into GreasyFork as the script update.
3. Done — jsDelivr serves the immutable commit-pinned `dist/*.js` chunks globally over CDN.

> **Important GreasyFork note:** GreasyFork requires external `@require` scripts to be unminified, readable JavaScript from allowed CDNs (`cdn.jsdelivr.net`, etc.). `scripts/build.mjs` keeps every chunk unminified and readable specifically for GreasyFork compliance.
