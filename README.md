# BEST Cheat for Chess.com & Lichess

Modular source repository for **BEST Cheat for Chess.com & Lichess (Stockfish 19, Maia-3 & Humanization)**, engineered so a lightweight GreasyFork userscript (`< 4 KB`) loads all runtime modules cleanly from GitHub via jsDelivr without hitting GreasyFork's 2 MB single-script size limit.


## Community stability patch (17.6.3.3)

This fork contains a separate community patch for Ech0's v17.6.3 release, shared with the copyright holder's permission. The unmodified upstream loader and original license are retained.

**[Community-patch userscript](userscript/best-cheat.community.user.js)** — version 17.6.3.3, with all 12 module links pinned to the fork's immutable patched revision. Do not run this alongside the upstream loader. Automatic upstream updates are disabled for the community loader.

### Changes in 17.6.3.3

- Prevent delayed account checks from aborting a different game or a game after Auto-Abort is disabled.
- Reject non-boolean enable settings, missing or malformed statistics, and stale positions before aborting; suppress duplicate abort requests.
- Four mocked regressions in `tests/abort-safety.test.js` fail on the original code and pass with these guards. Live site behavior and the cause of the reported match aborts remain unverified.

### Changes in 17.6.3.2

- Fix HTTP 200 binary-download rejection for cross-realm ArrayBuffers, typed-array views, Blob and byte-array responses.
- Handle promise-only userscript request APIs without duplicate completion and try ordinary browser fetch if a manager provides an unusable binary response.
- Retain WASM header validation and report empty or unsupported binary payloads explicitly.
- All seven binary regression tests pass locally (`tests/binary-download.test.js`), including reproduction of the original Maia-3 HTTP 200 error. iPad/Safari installation remains unverified.

### Earlier changes (17.6.3.1)

- Recover from failed module initialization instead of keeping incomplete exports in the cache.
- Validate saved engine identifiers and reload the correct model-specific settings.
- Repair invalid language, panel layout, highlight color, and record preferences.
- Bound saved model numeric settings to the existing UI limits.
- Isolate mutable default objects and escape both kinds of quotation marks in HTML attributes.

Regression coverage: `tests/community-stability.test.js`. Core and localization regression checks were verified with mocked browser storage. Live browser integration and external engine availability are not verified.

## Why This Repo Exists

At **v17.6.0**, the monolithic userscript exceeded **2.13 MB** (33,000+ lines), crossing GreasyFork's 2 MB script ceiling.
This repository decomposes the entire codebase into logical CommonJS-style modules under `src/`, compiles them into **12 ordered, unminified runtime chunks** under `dist/`, and provides:

1. **GreasyFork Production Loader (`userscript/best-cheat.user.js`)** — A tiny loader script containing the `==UserScript==` header and 12 version-pinned `@require` chunks served over jsDelivr (`@v17.6.2`).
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
│   └── bugfixes-regression.test.js # Regression checks for WS moves, UCI handshake, CSP & clocks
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

Because `userscript/best-cheat.user.js` uses **version-tagged jsDelivr `@require` URLs** (`...@v17.6.2/dist/01-core.js`), GreasyFork users never receive mismatched code while you push work-in-progress commits to `main`, and GreasyFork's strict `@require` caching stays clean across releases.

> **License & Contributions:** Copyright © 2026 Ech0 — **All Rights Reserved**. Unauthorized copying, mirroring, or redistribution is prohibited. External pull requests are disabled on the upstream repository. This community fork welcomes pull requests proposing fixes for review; the original copyright and license remain unchanged.

### Release Steps
```bash
# Preview changes & run full build/tests without modifying files or committing
npm run release -- 17.6.1 --dry-run

# Bump version, rebuild dist/, update @version/@require tags, test, commit, tag v17.6.1, and push
npm run release -- 17.6.1 --push
```

### Updating GreasyFork
1. Run `npm run release -- <new-version> --push`.
2. Open `userscript/best-cheat.user.js` and paste its entire contents (`< 4 KB`) into GreasyFork as the script update.
3. Done — jsDelivr automatically serves the tagged `v<new-version>` `dist/*.js` chunks globally over CDN.

> **Important GreasyFork note:** GreasyFork requires external `@require` scripts to be unminified, readable JavaScript from allowed CDNs (`cdn.jsdelivr.net`, etc.). `scripts/build.mjs` keeps every chunk unminified and readable specifically for GreasyFork compliance.
