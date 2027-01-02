// ============================================================================
// BEST Cheat for Chess.com & Lichess v19.5.5 — 01-core.js
// Core Runtime, Engine Registry, State, Settings & Storage
// Generated from src/ by scripts/build.mjs (unminified, readable source).
// ============================================================================
(function () {
    "use strict";

    const root = typeof globalThis !== "undefined" ? globalThis : window;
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

    // --- module: core/runtime.js ---
    __BC.define("core/runtime.js", function (module, exports, require) {
        // Shared mutable runtime state inside the isolated userscript sandbox.
        const root = typeof globalThis !== "undefined" ? globalThis : window;

        const RT = (root.__BEST_CHESS_RT__ = root.__BEST_CHESS_RT__ || {
            syntheticActive: false,
            flushBgRafsFn: null,
            sfUiMount: null,
            sfUiRoot: null,
            engineInitTimer: null,
            ingestLichessPuzzlePayload: null,
            hookCcWsInstance: null,
            lichessSolStore: {
                pendingPayloads: [],
                stepsById: {},
                byBoard: {},
                fetchedIds: new Set(),
                inflightCount: 0,
                grabInit: null
            },
            cgCache: {
                initData: undefined,
                pathAtLoad: typeof location !== "undefined" ? location.pathname : "",
                lastHref: "",
                lastInitScanAt: 0,
                lastDomMovesSig: "",
                timeline: [],
                startFen: "",
                viewedPly: 0,
                latestPly: 0,
                playedMoves: 0,
                lastPlyCount: 0,
                playingColor: null,
                gameOver: false,
                lastSyncAt: 0
            }
        });

        Object.assign(exports, { RT });
    });

    // --- module: engines/registry.js ---
    __BC.define("engines/registry.js", function (module, exports, require) {
        const STOCKFISH_ICON = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 20h14v2H5v-2zm1-1c0-5.5 1.8-11.5 5.2-15.8L12.8 5l1.8-2 .7 2.5L19 8.5c.5.5.2 2.3-1 2.7l-2.8.4c-1.2.2-2-.6-2.4-1.4.4 2.8 3.4 5 4.8 8.8H6z"/></svg>`;

        // --- LOCAL ENGINE REGISTRY ---
        const LOCAL_ENGINES = [
            {
                id:              "sf20_dev_single",
                label:           "Stockfish 20 Dev (NNUE · 131 MB)",
                cdn:             "github",
                format:          "sfweb_st",
                cacheKey:        "sf20_dev_single",
                requiresIsolation: false,
                requiresSimd:    true,
                jsUrl:           "https://github.com/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess/releases/download/sf20-dev-wasm/sf20-dev-single.js",
                wasmUrl:         "https://github.com/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess/releases/download/sf20-dev-wasm/sf20-dev-single.wasm",
                manifestUrl:     "https://github.com/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess/releases/download/sf20-dev-wasm/sf20-dev-manifest.json",
                nnueUrl:         "https://tests.stockfishchess.org/api/nn/nn-bddd9d57eb87.nnue",
                nnueDefaultName: "nn-bddd9d57eb87.nnue",
                nnueCacheKey:    "sf20_dev_single_nnue",
                nnueApproxBytes: 137363456,
                fileAliasesJs:   ["sf20-dev-single.js", "sf20_dev_single.js"],
                fileAliasesWasm: ["sf20-dev-single.wasm", "sf20_dev_single.wasm"],
                fileAliasesNnue: ["nn-bddd9d57eb87.nnue", "sf20_dev_single.nnue"],
                approxBytes:     138500000,
                maxDepth:        25,
                hasHash:         true,
                hasMoveOverhead: true,
                hasSlowMover:    false,
                hasSkillLevel:   true,
                hasNNUE:         true,
                hasWDL:          true,
                hasContempt:     false,
                hasMinThink:     true,
                defaults: { hashMB: 128, moveOverhead: 100, skillLevel: 20,
                            limitStrength: false, elo: 3190, showWDL: false, minThinkTime: 0 },
            },
            {
                id:              "sf20_dev",
                label:           "Stockfish 20 Dev MT (Isolated · 131 MB)",
                cdn:             "jsdelivr",
                format:          "sfweb",
                cacheKey:        "sf20_dev",
                requiresIsolation: true,
                requiresSimd:    true,
                jsUrl:           "https://cdn.jsdelivr.net/npm/@lichess-org/stockfish-web@0.6.1/sf_dev.js",
                wasmUrl:         "https://cdn.jsdelivr.net/npm/@lichess-org/stockfish-web@0.6.1/sf_dev.wasm",
                nnueUrl:         "https://tests.stockfishchess.org/api/nn/nn-bddd9d57eb87.nnue",
                nnueCacheKey:    "sf20_dev_nnue",
                nnueApproxBytes: 137363456,
                fileAliasesJs:   ["sf_dev.js", "sf20_dev.js"],
                fileAliasesWasm: ["sf_dev.wasm", "sf20_dev.wasm"],
                fileAliasesNnue: ["nn-bddd9d57eb87.nnue", "sf20_dev.nnue"],
                approxBytes:     138000000,
                maxDepth:        25,
                hasHash:         true,
                hasMoveOverhead: true,
                hasSlowMover:    false,
                hasSkillLevel:   true,
                hasNNUE:         true,
                hasWDL:          true,
                hasContempt:     false,
                hasMinThink:     true,
                defaults: { hashMB: 128, moveOverhead: 100, skillLevel: 20,
                            limitStrength: false, elo: 3190, showWDL: false, minThinkTime: 0 },
            },
            {
                id:              "sf19_lite",
                label:           "Stockfish 19 Lite (Latest NNUE · 1.8 MB)",
                cdn:             "github",
                format:          "wasm",
                cacheKey:        "sf19_lite",
                jsUrl:           "https://github.com/nmrugg/stockfish.js/releases/download/v19.0.1/stockfish-19-lite-single.js",
                wasmUrl:         "https://github.com/nmrugg/stockfish.js/releases/download/v19.0.1/stockfish-19-lite-single.wasm",
                approxBytes:     1845971,
                maxDepth:        25,
                hasHash:         true,
                hasMoveOverhead: true,
                hasSlowMover:    false,
                hasSkillLevel:   true,
                hasNNUE:         true,
                hasWDL:          true,
                hasContempt:     false,
                hasMinThink:     true,
                defaults: { hashMB: 64, moveOverhead: 100, skillLevel: 20,
                            limitStrength: false, elo: 3190, showWDL: false, minThinkTime: 20 },
            },
            {
                id:              "sf19_full",
                label:           "Stockfish 19 Full (Full NNUE · 94.6 MB)",
                cdn:             "github",
                format:          "wasm",
                cacheKey:        "sf19_full",
                jsUrl:           "https://github.com/nmrugg/stockfish.js/releases/download/v19.0.1/stockfish-19-single.js",
                wasmUrl:         "https://github.com/nmrugg/stockfish.js/releases/download/v19.0.1/stockfish-19-single.wasm",
                approxBytes:     99169054,
                maxDepth:        25,
                hasHash:         true,
                hasMoveOverhead: true,
                hasSlowMover:    false,
                hasSkillLevel:   true,
                hasNNUE:         true,
                hasWDL:          true,
                hasContempt:     false,
                hasMinThink:     true,
                defaults: { hashMB: 128, moveOverhead: 100, skillLevel: 20,
                            limitStrength: false, elo: 3190, showWDL: false, minThinkTime: 0 },
            },
            {
                id:              "sf19_asm",
                label:           "Stockfish 19 asm.js (Zero WASM · Pure JS)",
                cdn:             "github",
                format:          "asmjs",
                cacheKey:        "sf19_asm",
                jsUrl:           "https://github.com/nmrugg/stockfish.js/releases/download/v19.0.1/stockfish-19-asm.js",
                wasmUrl:         null,
                approxBytes:     3155627,
                maxDepth:        22,
                hasHash:         true,
                hasMoveOverhead: true,
                hasSlowMover:    false,
                hasSkillLevel:   true,
                hasNNUE:         false,
                hasWDL:          true,
                hasContempt:     false,
                hasMinThink:     true,
                defaults: { hashMB: 32, moveOverhead: 100, skillLevel: 20, minThinkTime: 20 },
            },
            {
                id:              "sf18_lite",
                label:           "Stockfish 18.0.8 Lite (NNUE · 6.9 MB)",
                cdn:             "unpkg",
                format:          "wasm",
                cacheKey:        "sf18_lite",
                jsUrl:           "https://unpkg.com/stockfish@18.0.8/bin/stockfish-18-lite-single.js",
                wasmUrl:         "https://unpkg.com/stockfish@18.0.8/bin/stockfish-18-lite-single.wasm",
                approxBytes:     7240000,
                maxDepth:        25,
                hasHash:         true,
                hasMoveOverhead: true,
                hasSlowMover:    false,
                hasSkillLevel:   true,
                hasNNUE:         true,
                hasWDL:          true,
                hasContempt:     false,
                hasMinThink:     true,
                defaults: { hashMB: 64, moveOverhead: 100, skillLevel: 20,
                            limitStrength: false, elo: 3190, showWDL: false, minThinkTime: 0 },
            },
            {
                id:              "sf18_05",
                label:           "Stockfish 18.0.5 Full (Full NNUE · 108 MB)",
                cdn:             "unpkg",
                format:          "wasm",
                cacheKey:        "sf18_05",
                jsUrl:           "https://unpkg.com/stockfish@18.0.5/bin/stockfish-18-single.js",
                wasmUrl:         "https://unpkg.com/stockfish@18.0.5/bin/stockfish-18-single.wasm",
                approxBytes:     113000000,
                maxDepth:        25,
                hasHash:         true,
                hasMoveOverhead: true,
                hasSlowMover:    false,
                hasSkillLevel:   true,
                hasNNUE:         true,
                hasWDL:          true,
                hasContempt:     false,
                hasMinThink:     true,
                defaults: { hashMB: 128, moveOverhead: 100, skillLevel: 20,
                            limitStrength: false, elo: 3190, showWDL: false, minThinkTime: 0 },
            },
            {
                id:              "sf17_1_lite",
                label:           "Stockfish 17.1 Lite (NNUE · 7.0 MB)",
                cdn:             "unpkg",
                format:          "wasm",
                cacheKey:        "sf17_1_lite",
                jsUrl:           "https://unpkg.com/stockfish@17.1.0/src/stockfish-17.1-lite-single-03e3232.js",
                wasmUrl:         "https://unpkg.com/stockfish@17.1.0/src/stockfish-17.1-lite-single-03e3232.wasm",
                approxBytes:     7340000,
                maxDepth:        25,
                hasHash:         true,
                hasMoveOverhead: true,
                hasSlowMover:    false,
                hasSkillLevel:   true,
                hasNNUE:         true,
                hasWDL:          true,
                hasContempt:     false,
                hasMinThink:     true,
                defaults: { hashMB: 64, moveOverhead: 100, skillLevel: 20,
                            limitStrength: false, elo: 3190, showWDL: false, minThinkTime: 0 },
            },
            {
                id:              "sf16_00",
                label:           "Stockfish 16.0 (NNUE · Ultra Light 0.5 MB)",
                cdn:             "jsdelivr",
                format:          "wasm",
                cacheKey:        "sf16_00",
                jsUrl:           "https://cdn.jsdelivr.net/npm/stockfish@16.0.0/src/stockfish-nnue-16-single.js",
                wasmUrl:         "https://cdn.jsdelivr.net/npm/stockfish@16.0.0/src/stockfish-nnue-16-single.wasm",
                approxBytes:     139594,
                maxDepth:        25,
                hasHash:         true,
                hasMoveOverhead: true,
                hasSlowMover:    false,
                hasSkillLevel:   true,
                hasNNUE:         true,
                hasWDL:          true,
                hasContempt:     false,
                hasMinThink:     true,
                defaults: { hashMB: 64, moveOverhead: 100, skillLevel: 20,
                            limitStrength: false, elo: 3190, showWDL: false, minThinkTime: 20 },
            },
            {
                id:              "sf11_00",
                label:           "Stockfish 11.0 (Classical HCE · 1.3 MB)",
                cdn:             "jsdelivr",
                format:          "wasm",
                cacheKey:        "sf11_00",
                jsUrl:           "https://cdn.jsdelivr.net/npm/stockfish@11.0.0/src/stockfish.js",
                wasmUrl:         "https://cdn.jsdelivr.net/npm/stockfish@11.0.0/src/stockfish.wasm",
                approxBytes:     409317,
                maxDepth:        20,
                hasHash:         true,
                hasMoveOverhead: false,
                hasSlowMover:    true,
                hasSkillLevel:   true,
                hasNNUE:         false,
                hasWDL:          false,
                hasContempt:     true,
                hasMinThink:     true,
                defaults: { hashMB: 32, slowMover: 100, skillLevel: 20,
                            contempt: 24, minThinkTime: 20 },
            },
            {
                id:              "sf10_02",
                label:           "Stockfish 10.0.2 (asm.js · 1.5 MB)",
                cdn:             "cdnjs",
                format:          "asmjs",
                cacheKey:        "sf10_02",
                jsUrl:           "https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js",
                wasmUrl:         null,
                approxBytes:     1500000,
                maxDepth:        20,
                hasHash:         true,
                hasMoveOverhead: false,
                hasSlowMover:    true,
                hasSkillLevel:   true,
                hasNNUE:         false,
                hasWDL:          false,
                hasContempt:     true,
                hasMinThink:     true,
                defaults: { hashMB: 32, slowMover: 100, skillLevel: 20,
                            contempt: 24, minThinkTime: 20 },
            },
            {
                id:              "sf9_00",
                label:           "Stockfish 9.0.0 (asm.js · 1.2 MB)",
                cdn:             "cdnjs",
                format:          "asmjs",
                cacheKey:        "sf9_00",
                jsUrl:           "https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/9.0.0/stockfish.js",
                wasmUrl:         null,
                approxBytes:     1200000,
                maxDepth:        18,
                hasHash:         true,
                hasMoveOverhead: false,
                hasSlowMover:    true,
                hasSkillLevel:   true,
                hasNNUE:         false,
                hasWDL:          false,
                hasContempt:     true,
                hasMinThink:     true,
                defaults: { hashMB: 16, slowMover: 100, skillLevel: 20,
                            contempt: 24, minThinkTime: 20 },
            },
            {
                id:              "maia3_5m",
                label:           "Maia-3 5M (Human-Like NN · ~21 MB)",
                cdn:             "jsdelivr",
                format:          "onnx",
                maiaVariant:     "5m",
                onnxUrl:         "https://cdn.jsdelivr.net/npm/maia3-js@0.2.0/models/maia3_5m.onnx",
                approxBytes:     22550022,
                cacheKey:        "maia3_5m",
                maxDepth:        1,
                hasHash:         false,
                hasMoveOverhead: false,
                hasSlowMover:    false,
                hasSkillLevel:   false,
                hasNNUE:         false,
                hasWDL:          true,
                hasContempt:     false,
                hasMinThink:     false,
                hasMaiaElo:      true,
                defaults: { maiaElo: 1500, maiaTemp: 0.0, maiaTopP: 0.95 },
            },
            {
                id:              "maia3_23m",
                label:           "Maia-3 23M (Human-Like NN · ~88 MB)",
                cdn:             "huggingface",
                format:          "onnx",
                maiaVariant:     "23m",
                onnxUrl:         "https://huggingface.co/cemoss17/maia3-onnx/resolve/main/maia3_23m.onnx",
                approxBytes:     92628155,
                cacheKey:        "maia3_23m",
                maxDepth:        1,
                hasHash:         false,
                hasMoveOverhead: false,
                hasSlowMover:    false,
                hasSkillLevel:   false,
                hasNNUE:         false,
                hasWDL:          true,
                hasContempt:     false,
                hasMinThink:     false,
                hasMaiaElo:      true,
                defaults: { maiaElo: 1500, maiaTemp: 0.0, maiaTopP: 0.95 },
            },
            {
                id:              "maia3_79m",
                label:           "Maia-3 79M (Full Human NN · ~299 MB)",
                cdn:             "huggingface",
                format:          "onnx",
                maiaVariant:     "79m",
                onnxUrl:         "https://huggingface.co/cemoss17/maia3-onnx/resolve/main/maia3_79m.onnx",
                approxBytes:     313330925,
                cacheKey:        "maia3_79m",
                maxDepth:        1,
                hasHash:         false,
                hasMoveOverhead: false,
                hasSlowMover:    false,
                hasSkillLevel:   false,
                hasNNUE:         false,
                hasWDL:          true,
                hasContempt:     false,
                hasMinThink:     false,
                hasMaiaElo:      true,
                defaults: { maiaElo: 1500, maiaTemp: 0.0, maiaTopP: 0.95 },
            },
            {
                id:              "fairy_st",
                label:           "Fairy-Stockfish ST (MV-SF10 WASM · Works Everywhere)",
                cdn:             "cdnjs",
                format:          "wasm",
                cacheKey:        "fairy_st",
                isFairy:         true,
                hasVariant:      true,
                hasChess960:     true,
                apiStyle:        "worker",
                requiresIsolation: false,
                requiresSimd:    false,
                jsUrl:           "https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.wasm.js",
                wasmUrl:         "https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.wasm",
                asmFallbackUrl:  "https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js",
                fileAliasesJs:   ["fairy-stockfish-single.js", "fairy-stockfish.js", "stockfish.wasm.js", "stockfish.js"],
                fileAliasesWasm: ["fairy-stockfish-single.wasm", "fairy-stockfish.wasm", "stockfish.wasm"],
                approxBytes:     580000,
                maxDepth:        20,
                hasHash:         true,
                hasMoveOverhead: false,
                hasSlowMover:    true,
                hasSkillLevel:   true,
                hasNNUE:         false,
                hasWDL:          false,
                hasContempt:     true,
                hasMinThink:     true,
                maxHashMB:       16,
                defaults: { hashMB: 16, slowMover: 100, skillLevel: 20, contempt: 24, minThinkTime: 20 },
            },
            {
                id:              "fairy_mt",
                label:           "Fairy-Stockfish NNUE WASM (Threaded · Isolated Pages)",
                cdn:             "jsdelivr",
                format:          "wasm",
                cacheKey:        "fairy_mt",
                isFairy:         true,
                hasVariant:      true,
                hasChess960:     true,
                apiStyle:        "emscripten_factory",
                requiresIsolation: true,
                requiresSimd:    true,
                jsUrl:           "https://cdn.jsdelivr.net/npm/fairy-stockfish-nnue.wasm@1.1.12/stockfish.js",
                wasmUrl:         "https://cdn.jsdelivr.net/npm/fairy-stockfish-nnue.wasm@1.1.12/stockfish.wasm",
                workerUrl:       "https://cdn.jsdelivr.net/npm/fairy-stockfish-nnue.wasm@1.1.12/stockfish.worker.js",
                fileAliasesJs:   ["fairy-stockfish-mt.js", "stockfish.js"],
                fileAliasesWasm: ["fairy-stockfish-mt.wasm", "stockfish.wasm"],
                fileAliasesWorker: ["fairy-stockfish-mt.worker.js", "stockfish.worker.js"],
                approxBytes:     1710000,
                maxDepth:        22,
                hasHash:         true,
                hasMoveOverhead: true,
                hasSlowMover:    false,
                hasSkillLevel:   true,
                hasNNUE:         false,
                hasWDL:          false,
                hasContempt:     true,
                hasMinThink:     true,
                defaults: { hashMB: 64, moveOverhead: 100, skillLevel: 20, contempt: 24, minThinkTime: 20 },
            },
            {
                id:              "hivemind_bughouse",
                label:           "Hivemind Twin-S Clock (2-Board ONNX · Bughouse Only)",
                cdn:             "huggingface",
                format:          "onnx",
                isHivemind:      true,
                isFairy:         true,
                bughouseOnly:    true,
                cacheKey:        "hivemind_bughouse",
                onnxUrl:         "https://huggingface.co/aminwoo/bughouse-twin-s-clock/resolve/main/twin-s-clock.onnx",
                fileAliasesOnnx: ["twin-s-clock.onnx", "hivemind_bughouse.onnx"],
                approxBytes:     4000000,
                maxDepth:        1,
                hasHash:         false,
                hasMoveOverhead: false,
                hasSlowMover:    false,
                hasSkillLevel:   false,
                hasNNUE:         false,
                hasWDL:          true,
                hasContempt:     false,
                hasMinThink:     false,
                hasMaiaElo:      false,
                defaults: { hmTemp: 0.0, hmSitThresh: 0.50, hmTacticalGuard: true },
            },
            {
                id:              "obscuro_fow",
                label:           "Obscuro CFR + Stockfish (Fog of War Only)",
                cdn:             "jsdelivr",
                format:          "obscuro",
                isObscuro:       true,
                isFairy:         true,
                fogOnly:         true,
                cacheKey:        "obscuro_fow",
                approxBytes:     2000000,
                maxDepth:        1,
                hasHash:         false,
                hasMoveOverhead: false,
                hasSlowMover:    false,
                hasSkillLevel:   false,
                hasNNUE:         false,
                hasWDL:          true,
                hasContempt:     false,
                hasMinThink:     false,
                hasMaiaElo:      false,
                defaults: { fowDifficulty: 100, fowTimeMs: 0, fowWorlds: 48, fowMaxRounds: 100, fowSfDepth: 4 },
            },
        ];

        const getEngineById = (id) => LOCAL_ENGINES.find(e => e.id === id) || LOCAL_ENGINES.find(e => e.id === "sf19_lite") || LOCAL_ENGINES[0];

        Object.assign(exports, {
            STOCKFISH_ICON,
            LOCAL_ENGINES,
            getEngineById
        });
    });

    // --- module: core/state.js ---
    __BC.define("core/state.js", function (module, exports, require) {
        // --- STATE MANAGEMENT ---
        const state = {
            board: null,
            isThinking: false,
            ui: {},
            lastSentFEN: "",
            lastSanitizedBoardFEN: "",
            lastMoveResult: "Awaiting next move...",
            lastLiveResult: "Start a match to see live engine recommendations.",
            moveTargetTime: 0,
            calculatedDelay: 0,
            localEngine: null,
            engineLoadingInProgress: false,
            engineStatus: "not_installed",
            currentCloudRequest: null,
            activeCloudApi: "chessapi",
            cloudCooldowns: { chessapi: 0, chessvox: 0, sfonline: 0, tablebase: 0 },
            lastCloudSource: "",
            currentBestMove: null,
            currentPV: [],
            tacticalChainLeft: 0,
            tacticalSeqStep: 0,
            tacticalSeqLen: 0,
            tacticalSeqIntensity: 0,
            tacticalSeqAnchorMs: 0,
            analysisStartTime: 0,
            h: 180, s: 100, l: 50,
            newGameObserver: null,
            queueTimeout: null,
            localEval: null,
            localMate: null,
            localPV: null,
            localDepth: null,
            lastSeenFEN: "",
            playingAs: null,
            pendingManualMove: false,
            lastGrade: null,
            lastUserGrade: null,
            lastOppGrade: null,
            _chosenDelayMs: 0,
            gradeSnapshots: {},
            gradesByMoveKey: {},
            ccTimeline: [],
            ccActiveIdx: 0,
            isBrowsingHistory: false,
            lastPagePath: typeof location !== "undefined" ? location.pathname : "/",
            pendingGrades: [],
            graderEngine: null,
            graderReady: false,
            graderLoading: false,
            graderSearching: false,
            graderQueue: [],
            graderActiveFen: null,
            graderMultiPV: {},
            graderLiveDepth: 0,
            graderStopSent: false,
            graderAborted: false,
            graderMode: "grade",
            graderActiveIsCand: false,
            graderCandQueue: [],
            graderBlobUrls: [],

            uiVisible: true,
            hudEvalTxt: "0.0",
            hudStatus: { text: "Ready", color: "#8b949e" },
            hudMove: "--",
            gradeTally: null,
            gradeBreakdownOpen: false,
            explainerMode: "best",
            explainerOpen: true,
            lastBestExplain: null,
            activeMainTab: "engine",
            activeWsTab: "engine",
            lastCandidates: [],
            visuals: [],
            shadow: null,
            pzMoveIdx: 0,
            pzSolvedCount: 0,
            pzBattleTotalSec: 180,
            pzPaceTag: "",
            activeGameRecord: null,
            replayGame: null,
            replayPly: 0,
            replayPlaying: false,
            replaySpeed: "real",
            replayFlipped: false,
            replayShowBest: true,
            replayTab: "moves",
            _replayTimer: null,
            _replayTickTimer: null,
            _replayFrameStartAt: 0,
            _replayFrameDurMs: 0,
            _replayFrameGameMs: 0,
            _replayStartWMs: null,
            _replayStartBMs: null,
            autoQueuePlayedCount: 0,
            _gameSessionSeq: 0,
            _replayGraderJob: null,
            _replayGradingActive: false
        };

        const HUMAN_PRESETS = {
            beginner:     { targetTop1: 0.22, targetAcpl: 95,  temp: 38, critMissRate: 0.22, maxCritLoss: 165, baseBudget: 145, minEvenFloor: -170, tankScale: 0.25, minDepthAdj: -6, maxHumanDepth: 8  },
            novice:       { targetTop1: 0.28, targetAcpl: 72,  temp: 30, critMissRate: 0.17, maxCritLoss: 130, baseBudget: 115, minEvenFloor: -135, tankScale: 0.35, minDepthAdj: -5, maxHumanDepth: 9  },
            casual:       { targetTop1: 0.34, targetAcpl: 55,  temp: 24, critMissRate: 0.12, maxCritLoss: 100, baseBudget: 88,  minEvenFloor: -105, tankScale: 0.45, minDepthAdj: -4, maxHumanDepth: 10 },
            intermediate: { targetTop1: 0.39, targetAcpl: 42,  temp: 19, critMissRate: 0.09, maxCritLoss: 80,  baseBudget: 68,  minEvenFloor: -85,  tankScale: 0.55, minDepthAdj: -3, maxHumanDepth: 11 },
            club:         { targetTop1: 0.44, targetAcpl: 30,  temp: 15, critMissRate: 0.06, maxCritLoss: 62,  baseBudget: 50,  minEvenFloor: -65,  tankScale: 0.65, minDepthAdj: -2, maxHumanDepth: 12 },
            expert:       { targetTop1: 0.50, targetAcpl: 20,  temp: 12, critMissRate: 0.03, maxCritLoss: 48,  baseBudget: 34,  minEvenFloor: -48,  tankScale: 0.80, minDepthAdj: -1, maxHumanDepth: 14 },
            master:       { targetTop1: 0.56, targetAcpl: 13,  temp: 9,  critMissRate: 0.015, maxCritLoss: 36, baseBudget: 24,  minEvenFloor: -36,  tankScale: 1.00, minDepthAdj:  0, maxHumanDepth: 17 },
            tal:          { targetTop1: 0.57, targetAcpl: 15,  temp: 10, critMissRate: 0.02, maxCritLoss: 42,  baseBudget: 32,  minEvenFloor: -42,  tankScale: 1.08, minDepthAdj:  1, maxHumanDepth: 19 },
            hikaru:       { targetTop1: 0.63, targetAcpl: 10,  temp: 7,  critMissRate: 0.01, maxCritLoss: 28,  baseBudget: 18,  minEvenFloor: -28,  tankScale: 1.15, minDepthAdj:  1, maxHumanDepth: 20 },
            gm:           { targetTop1: 0.72, targetAcpl: 6,   temp: 5,  critMissRate: 0.005, maxCritLoss: 20, baseBudget: 10,  minEvenFloor: -18,  tankScale: 1.20, minDepthAdj:  3, maxHumanDepth: 22 },
            stealth:      { targetTop1: 0.82, targetAcpl: 4,   temp: 3,  critMissRate: 0.00, maxCritLoss: 0,   baseBudget: 5,   minEvenFloor: -10,  tankScale: 1.10, minDepthAdj:  4, maxHumanDepth: 25 }
        };

        const DEFAULT_SETTINGS = {
            engineMode: "cloud",
            depth: 18,
            autoFallback: true,
            humanMode: false,
            humanPreset: "master",
            humanTimingMode: "auto",
            humanTimeScale: 1.0,
            skillReduction: 50,
            openingBook: true,
            forceOpening: false,
            customOpeningChains: [],
            playerBookEnabled: false,
            playerBookSite: "chesscom",
            playerBookUser: "",
            openingToggles: {},
            openingPlayerStats: null,
            scrambleMode: false,

            scrambleThresholdSec: 13,
            scrambleMinDelay: 0.2,
            scrambleMaxDelay: 0.7,
            scramblePremoveMode: "smart",
            flagOppMode: false,
            flagOppThresholdSec: 3,
            flagOppMinDelay: 0.0,
            flagOppMaxDelay: 0.1,
            moveKeybind: "None",
            autoMoveKeybind: "None",
            uiKeybind: "Alt+H",
            panelLayout: "double",
            compactMode: false,
            panicHideOverlays: true,
            streamerMousePreset: "custom",
            streamerHideTargets: {
                panel: true,
                tally: true,
                evalBar: true,
                arrows: true,
                grades: true,
                tactical: true,
                ghost: true,
                studioBoard: true,
                studioMouse: true,
                modals: true
            },
            moveAudio: false,
            moveAudioMode: "best",
            moveAudioStyle: "standard",
            moveAudioRate: 1.0,
            moveAudioVolume: 0.9,
            language: "en",
            autoQueueDelay: 2,
            autoQueueMinDelay: 2,
            autoQueueMaxDelay: 5,
            autoQueueMaxGames: 0,
            autoQueueHumanDelay: false,
            autoRematch: false,
            autoRematchMode: "accept",
            autoRematchDelay: 1.5,
            autoRematchDeclineChance: 0,
            customBookEnabled: false,
            uiDesign: "old",
            uiPreset: "basic",
            menuAnimationLevel: "low",
            advAccentColor: "#58a6ff",
            advCardStyle: "glass",
            advGradientBg: true,
            advRadius: 14,
            advBlur: 22,
            advGlow: 55,
            advDensity: "normal",
            advFontScale: 100,
            advHeaderStyle: "gradient",
            advAnimations: true,
            advScorePillStyle: "tinted",
            maxThinkingTime: 0,
            searchMoves: "",
            autoRun: true,
            streamerMode: false,
            streamerStyle: "blur",
            streamerHideOverlays: false,
            streamerFakeName: "",
            streamerFakeCountry: "off",
            streamerFakeAvatar: "",
            uiHidden: false,
            hideUiConfirmed: false,
            fakeTitle: "off",
            fakeMembership: "off",
            saveGameHistory: true,
            moveGrading: false,
            showMoveExplainer: false,
            gradeDepth: 15,
            gradeOrder: "silent",
            gradeDisplay: "both",
            gradeEngine: "sf19_lite",
            customGrades: {},
            autoMove: false,
            blunderGuard: false,
            blunderGuardGrades: {
                blunder: true,
                superBlunder: true,
                megaBlunder: true,
                botez: true,
                stalemateThrow: true,
                mouseSlip: true
            },
            autoPremove: false,
            premoveScrambleOnly: false,
            showPremoveSuggestion: false,
            autoHover: true,
            autoQueue: false,
            autoAbortLowGames: false,
            autoAbortMinGames: 150,
            autoDrawEnabled: false,
            playInsufficientDraw: false,
            checkmateTypeEnabled: false,
            checkmateAutoDisable: true,
            checkmateTypes: {},
            showEvalBar: true,
            showPVArrows: false,
            showMultiBest: false,
            multiBestCount: 3,
            multiBestBadgeMode: "both",
            simulateMouse: false,
            simThinkMarkings: false,
            simCuriosity: false,
            pieceDefenseDisplay: "off",
            showDefenseBoxes: false,
            showThreatArrows: false,
            showPinOverlays: false,
            pinScope: "all",
            pieceDefenseSide: "you",
            engineFocus: "balanced",
            maiaFocus: "balanced",
            focusAttack: 50,
            focusSafety: 50,
            focusSimplify: 50,
            focusTolerance: 35,
            autoSkill: false,
            autoSkillFatigue: false,
            autoSkillEndurance: 50,
            autoSkillGoalElo: 1500,
            autoSkillTcMin: 1,
            autoSkillTcSec: 0,
            autoSkillTcIncMin: 0,
            autoSkillTcIncSec: 0,
            autoSkillMin: 1320,
            autoSkillAvg: 1600,
            autoSkillMax: 2200,
            pzDepth: 14,
            pzAutoMove: true,
            pzSimulateMouse: false,
            pzMoveKeybind: "None",
            pzSpeed: "medium",
            pzBarelyBeat: false,
            pzStopRatingEnabled: false,
            pzStopRating: 3999,
            showGhostBoard: false,
            ghostBoardPlies: 4,
            ghostBoardOpacity: 0.65,
            pvDepth: 5,
            pvShowNumbers: false,
            pvCustomGradient: false,
            pvStartColor: "#FFFF00",
            pvEndColor: "#FF0000",
            minDelay: 0,
            maxDelay: 0,
            highlightColor: "#58a6ff",
            visualType: "arrow",
            outlineWidth: 2,
            arrowOpacity: 0.85,
            arrowWidth: 15,
            visualDuration: 0.6,
            visualFadeOut: true,
            highlightPersist: true,
            pmEnabled: false,
            pmPreset: "site",
            pmStyle: "classic",
            pmWhiteFill: "#ffffff",
            pmWhiteStroke: "#181b20",
            pmBlackFill: "#23272e",
            pmBlackStroke: "#0b0d10",
            pmScale: 100,
            pmWhiteOpacity: 100,
            pmBlackOpacity: 100,
            pmShadowBlur: 4,
            pmShadowColor: "#000000",
            pmWhiteGlow: 0,
            pmBlackGlow: 0,
            pmHue: 0,
            pmSaturate: 100,
            pmBrightness: 100,
            pmContrast: 100,
            pmAnimMs: -1,
            bmEnabled: false,
            bmPreset: "site",
            bmLightColor: "#eeeed2",
            bmDarkColor: "#769656",
            bmTexture: "flat",
            bmTexStrength: 35,
            bmLastMoveColor: "#f6f669",
            bmLastMoveOpacity: 50,
            bmCheckColor: "#e63946",
            bmBorderWidth: 0,
            bmBorderColor: "#1f2937",
            bmRadius: 6,
            bmTileBevel: 0,
            bmCoordsMode: "site",
            bmCoordsColor: "#a0aec0",
            bmBrightness: 100,
            bmContrast: 100,
            bmSaturate: 100,
            mmPreset: "default",
            mmShape: "arrow",
            mmSize: 20,
            mmColor: "#ffffff",
            mmStroke: "#0d1117",
            mmOpacity: 100,
            mmRingEnabled: false,
            mmRingColor: "#58a6ff",
            mmRingSize: 18,
            mmTrailEnabled: false,
            mmTrailStyle: "dots",
            mmTrailColor: "#58a6ff",
            mmTrailWidth: 4,
            mmTrailFadeMs: 260,
            mmClickRipple: false,
            mmSpeedMult: 1.0,
            mmArcMult: 1.05,
            mmHandedness: "right",
            mmOvershootRate: 48,
            mmTremorMult: 1.0,
            mmDwellMult: 1.0,
            mmIdleFreq: "normal",
            mmPreAimRate: 74,
            mmAttemptMult: 1.0,
            mmZigZag: 0,
            smPack: "off",
            smVolume: 65,
            smPitch: 1.0,
            smWarmth: 4200,
            smReverb: 15,
            smEvtMove: true,
            smEvtCapture: true,
            smEvtCheck: true,
            smEvtCastle: true,
            smEvtPromo: true,
            smEvtStart: true,
            smEvtEnd: true,
            smEvtLowTime: true,
            smEvtBestReady: false,
            themeBg: "rgba(15, 19, 24, 0.94)",
            themeText: "#f0f6fc",
            themeBorder: "rgba(255,255,255,0.12)",
            themePrimary: "#2ea043",
            menuOpacity: 0.96,
            menuPosition: "top-right",
            varAutoRun: true,
            varAutoMove: false,
            varSimulateMouse: false,
            varAutoHover: true,
            varDepth: 16,
            varMinDelay: 0,
            varMaxDelay: 0,
            varMoveKeybind: "None",
            varHumanMode: false,
            varHumanPreset: "master",
            varHumanTimeScale: 1.0,
            varScrambleMode: false,
            varScrambleThresholdSec: 13,
            varScrambleMinDelay: 0.2,
            varScrambleMaxDelay: 0.7,
            varShowEvalBar: true,
            varShowPVArrows: false,
            varModelId: "fairy_st",
            localModelId: "sf19_lite",
            localPerfPreset: "standard",
            localHashMB: 64,
            localMoveOverhead: 100,
            localSkillLevel: 20,
            localLimitStrength: false,
            localElo: 3190,
            localShowWDL: false,
            localMinThinkTime: 20,
            localSlowMover: 100,
            localContempt: 24,
            localMaiaElo: 1500,
            localMaiaTemp: 0.0,
            localMaiaTopP: 0.95,
            localHmTemp: 0.0,
            localHmSitThresh: 0.50,
            localHmTacticalGuard: true,
            localFowDifficulty: 100,
            localFowTimeMs: 0,
            localFowWorlds: 48,
            localFowMaxRounds: 100,
            localFowSfDepth: 4,
            localServerUrl: "",
            localServerDirect: true,
            musicTab: "youtube",
            musicGenre: "ambient",
            radioCategory: "top40",
            ytCategory: "lofi",
            musicVolume: 0.45,
            musicLoop: false,
            musicShuffle: true,
            hiddenPanelItems: {},
            collapsedSubpanels: {},
        };
        const settings = {
            ...DEFAULT_SETTINGS,
            openingToggles: { ...DEFAULT_SETTINGS.openingToggles },
            customOpeningChains: [],
            customGrades: { ...DEFAULT_SETTINGS.customGrades },
            blunderGuardGrades: { ...DEFAULT_SETTINGS.blunderGuardGrades },
            checkmateTypes: { ...DEFAULT_SETTINGS.checkmateTypes },
            hiddenPanelItems: { ...DEFAULT_SETTINGS.hiddenPanelItems },
            collapsedSubpanels: { ...DEFAULT_SETTINGS.collapsedSubpanels },
            streamerHideTargets: { ...DEFAULT_SETTINGS.streamerHideTargets }
        };

        Object.assign(exports, {
            state,
            HUMAN_PRESETS,
            DEFAULT_SETTINGS,
            settings
        });
    });

    // --- module: core/colors.js ---
    __BC.define("core/colors.js", function (module, exports, require) {
        // --- COLOR HELPERS ---
        const hexToRgb = (hex) => {
            const r = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
            return r ? { r: parseInt(r[1], 16), g: parseInt(r[2], 16), b: parseInt(r[3], 16) } : { r: 0, g: 0, b: 0 };
        };
        const rgbToHex = (r, g, b) => "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
        const rgbToHsl = (r, g, b) => {
            r /= 255; g /= 255; b /= 255;
            const max = Math.max(r, g, b), min = Math.min(r, g, b);
            let h, s, l = (max + min) / 2;
            if (max === min) h = s = 0;
            else {
                const d = max - min;
                s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
                switch (max) {
                    case r: h = (g - b) / d + (g < b ? 6 : 0); break;
                    case g: h = (b - r) / d + 2; break;
                    case b: h = (r - g) / d + 4; break;
                }
                h /= 6;
            }
            return { h: h * 360, s: s * 100, l: l * 100 };
        };
        const hslToRgb = (h, s, l) => {
            let r, g, b;
            h /= 360; s /= 100; l /= 100;
            if (s === 0) r = g = b = l;
            else {
                const hue2rgb = (p, q, t) => {
                    if (t < 0) t += 1;
                    if (t > 1) t -= 1;
                    if (t < 1 / 6) return p + (q - p) * 6 * t;
                    if (t < 1 / 2) return q;
                    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
                    return p;
                };
                const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
                const p = 2 * l - q;
                r = hue2rgb(p, q, h + 1 / 3);
                g = hue2rgb(p, q, h);
                b = hue2rgb(p, q, h - 1 / 3);
            }
            return { r: Math.round(r * 255), g: Math.round(g * 255), b: Math.round(b * 255) };
        };

        Object.assign(exports, {
            hexToRgb,
            rgbToHex,
            rgbToHsl,
            hslToRgb
        });
    });

    // --- module: core/config.js ---
    __BC.define("core/config.js", function (module, exports, require) {
        const { state, settings } = require("core/state.js");
        const getCgInitData = (...args) => require("chess/chessground-adapter.js").getCgInitData(...args);
        const getCgGameProxy = (...args) => require("chess/chessground-adapter.js").getCgGameProxy(...args);
        const getCcVarBoardEl = (...args) => require("chess/cc-variants-adapter.js").getCcVarBoardEl(...args);
        const getCcVarGameProxy = (...args) => require("chess/cc-variants-adapter.js").getCcVarGameProxy(...args);
        const isCcVarBoardFlipped = (...args) => require("chess/cc-variants-adapter.js").isCcVarBoardFlipped(...args);
        const detectCcVarDomVariant = (...args) => require("chess/cc-variants-adapter.js").detectCcVarDomVariant(...args);
        const getWcBoardEl = (...args) => require("chess/worldchess-adapter.js").getWcBoardEl(...args);
        const getWcGameProxy = (...args) => require("chess/worldchess-adapter.js").getWcGameProxy(...args);
        const isWorldChessBoardFlipped = (...args) => require("chess/worldchess-adapter.js").isWorldChessBoardFlipped(...args);

        // --- CONFIGURATION ---
        const CONFIG = {
            BOARD_SEL: '.round__app__board cg-container, .round__app__board cg-board, .puzzle__board cg-container, .puzzle__board cg-board, .puz-board cg-container, .puz-board cg-board, .storm__board cg-container, .storm__board cg-board, .racer__board cg-container, .racer__board cg-board, [data-component="GameLayoutCenter"] [data-cg-type="board"], [data-component="GameLayoutCenter"] .cg-board, cg-board, chess-board, wc-chess-board, [data-board-layers].TheBoard-layers, .TheBoard-layers, #board, .board',
            LOOP_MS: 25,

            API: { MAX_DEPTH: 18, MAX_TIME: 2000 }
        };

        const _pageWin = (typeof unsafeWindow !== "undefined") ? unsafeWindow : (typeof window !== "undefined" ? window : globalThis);
        const _sfDbgThrottleMap = {};
        function sfDbg(tag, data = null) {
            if (!state._sfDebug) return;
            try {
                const ts = (performance.now() / 1000).toFixed(2);
                if (data !== null && data !== undefined) {
                    const txt = typeof data === "string" ? data : JSON.stringify(data);
                    console.log(`[SF-DBG +${ts}s] ${tag} ${txt}`);
                } else {
                    console.log(`[SF-DBG +${ts}s] ${tag}`);
                }
            } catch (_) {}
        }
        function sfDbgThrottle(key, ms, tag, dataFn) {
            const now = performance.now();
            if (_sfDbgThrottleMap[key] && (now - _sfDbgThrottleMap[key]) < ms) return;
            _sfDbgThrottleMap[key] = now;
            sfDbg(tag, typeof dataFn === "function" ? dataFn() : dataFn);
        }

        function getScriptVersion() {
            let raw = "";
            try {
                if (typeof GM_info !== "undefined" && GM_info?.script?.version) raw = String(GM_info.script.version);
                else if (typeof GM !== "undefined" && GM?.info?.script?.version) raw = String(GM.info.script.version);
            } catch (_) {}
            raw = raw.trim();
            if (!raw) return "dev";
            return /^v/i.test(raw) ? raw : `v${raw}`;
        }

        function isWcSite() {
            return typeof location !== "undefined" && /(?:^|\.)worldchess\.com$/i.test(String(location.hostname || ""));
        }

        function isCgSite() {
            if (isWcSite()) return false;
            if (location.hostname.includes("lichess.org")) {
                if (getNormalizedPath() === "/") return Boolean(document.querySelector(".round__app__board cg-board, main.round"));
                return Boolean(document.querySelector(".round__app__board cg-board, main.round, .puzzle__board cg-board, .puz-board cg-board, .storm__board cg-board, .racer__board cg-board, cg-board"));
            }
            if (location.hostname.includes("chess.com")) return false;
            return Boolean(document.querySelector(".round__app__board cg-board, main.round"));
        }

        function getNormalizedPath() {
            const raw = (location.pathname || "/").toLowerCase();
            return raw.replace(/^\/[a-z]{2}(?:-[a-z]{2})?(?=\/|$)/, "") || "/";
        }

        function isSafariOrWebKit() {
            try {
                const ua = navigator.userAgent || "";
                if (/iPhone|iPad|iPod/i.test(ua)) return true;
                if (/AppleWebKit/i.test(ua) && !/Chrome|Chromium|CriOS|Edg|EdgiOS|OPR|Firefox|FxiOS|Brave/i.test(ua)) return true;
            } catch (_) {}
            return false;
        }

        function isXraySandbox() {
            try {
                return typeof exportFunction === "function" && typeof window !== "undefined" && _pageWin !== window;
            } catch (_) {
                return false;
            }
        }

        function exportPageFn(fn, targetScope = _pageWin) {
            if (typeof fn !== "function") return fn;
            if (isXraySandbox()) {
                try {
                    return exportFunction(fn, targetScope);
                } catch (_) {
                    return null;
                }
            }
            return fn;
        }

        function assignPageFn(targetScope, prop, fn) {
            if (!targetScope || !prop || typeof fn !== "function") return false;
            if (isXraySandbox()) {
                try {
                    exportFunction(fn, targetScope, { defineAs: prop });
                    return true;
                } catch (_) {
                    return false;
                }
            }
            try {
                targetScope[prop] = fn;
                return true;
            } catch (_) {
                return false;
            }
        }

        function wrapPageCtor(OrigCtor, onConstruct) {
            if (typeof OrigCtor !== "function") return null;
            const PageProxy = _pageWin.Proxy || (typeof Proxy === "function" ? Proxy : null);
            if (typeof PageProxy !== "function") return null;
            const rawConstruct = function (target, args) {
                const a0 = args ? args[0] : undefined;
                const a1 = args ? args[1] : undefined;
                const hasP = Boolean(args && args.length > 1 && a1 !== undefined);
                const instance = hasP ? new target(a0, a1) : new target(a0);
                try {
                    if (typeof onConstruct === "function") onConstruct(instance, a0);
                } catch (_) {}
                return instance;
            };
            try {
                if (isXraySandbox()) {
                    if (typeof cloneInto === "function") {
                        const cloned = cloneInto({}, _pageWin);
                        exportFunction(rawConstruct, cloned, { defineAs: "construct" });
                        return new PageProxy(OrigCtor, cloned);
                    }
                    const expConstruct = exportPageFn(rawConstruct, _pageWin);
                    if (!expConstruct) return null;
                    return new PageProxy(OrigCtor, { construct: expConstruct });
                }
                return new PageProxy(OrigCtor, { construct: rawConstruct });
            } catch (_) {
                return null;
            }
        }

        function isIosDevice() {
            try {
                const ua = navigator.userAgent || "";
                if (/iPhone|iPad|iPod/i.test(ua)) return true;
                // iPadOS Safari defaults to a desktop Macintosh UA string.
                if (/Macintosh/i.test(ua) && Number(navigator.maxTouchPoints) > 1) return true;
            } catch (_) {}
            return false;
        }

        function isMobileDevice() {
            try {
                if (isIosDevice()) return true;
                const ua = navigator.userAgent || "";
                if (/Android|Mobile|Kiwi/i.test(ua)) return true;
                if (window.matchMedia?.("(pointer: coarse)")?.matches && window.innerWidth <= 900) return true;
            } catch (_) {}
            return false;
        }

        function isMobileOrLowRam() {
            if (isMobileDevice()) return true;
            try {
                if (typeof navigator.deviceMemory === "number" && navigator.deviceMemory <= 4) return true;
            } catch (_) {}
            return false;
        }

        function isPuzzlePage() {
            const p = getNormalizedPath();
            if (location.hostname.includes("lichess.org")) {
                if (/^\/(training\/(themes|dashboard)|storm\/dashboard)(\/|$)/.test(p)) return false;
                return /^\/(training|streak|storm|racer)(\/|$)/.test(p) || Boolean(document.querySelector(".puzzle__board, .puz-board, .racer-app, .storm-app, .storm__board, .racer__board"));
            }
            if (/^\/puzzles\/(leaderboard|stats|history)(\/|$)/.test(p)) return false;
            return /^\/(puzzles|daily|daily-chess-puzzle)(\/|$)/.test(p);
        }

        function isLichessTrainingNoEnginePage() {
            return location.hostname.includes("lichess.org") && /^\/(training|streak)(\/|$)/.test(getNormalizedPath());
        }

        function isLichessTrainingPage() {
            return location.hostname.includes("lichess.org") && /^\/training(\/|$)/.test(getNormalizedPath());
        }

        function getLichessTrainingRating() {
            if (!isLichessTrainingPage()) return null;
            const el = document.querySelector(".puzzle__side__user__rating strong");
            if (!el) return null;
            const m = (el.textContent || "").trim().match(/\d+/);
            return m ? parseInt(m[0], 10) : null;
        }

        function isPzStopRatingReached() {
            if (!settings.pzStopRatingEnabled || !isLichessTrainingPage()) return false;
            const cur = getLichessTrainingRating();
            const target = parseInt(settings.pzStopRating, 10) || 0;
            return cur !== null && target > 0 && cur >= target;
        }

        function isMultiplayerPuzzlePage() {
            const p = getNormalizedPath();
            if (location.hostname.includes("lichess.org")) {
                return /^\/racer(\/|$)/.test(p) || Boolean(document.querySelector(".racer-app, .racer__board, .racer__race"));
            }
            return /^\/puzzles\/battles?(\/|$)/.test(p) || Boolean(document.querySelector(".battle-sidebar-playing-component"));
        }

        function isMultiplayerMode() {
            if (isPuzzlePage()) return isMultiplayerPuzzlePage();
            const p = getNormalizedPath();
            if (!isCgSite()) {
                if (/^\/(play\/(computer|bots|coach)|game\/computer|analysis|practice|endgames|lessons|vision|drills|classroom|coach|explorer|solo-chess)(\/|$)/.test(p)) return false;
            } else {
                if (/^\/(analysis|editor|practice|study|learn|coordinates)(\/|$)/.test(p)) return false;
                if (getCgInitData()?.data?.opponent?.ai) return false;
            }
            return true;
        }

        function isSupportedScriptPage() {
            if (isWcSite()) return true;
            const p = getNormalizedPath();
            if (isPuzzlePage()) return true;
            if (location.hostname.includes("lichess.org")) {
                if (p === "/") return true;
                if (/^\/(analysis|editor|study|practice|learn|coordinates|training\/(themes|dashboard)|storm\/dashboard|tv|watch|broadcast|forum|inbox|team|player|account)(\/|$)/.test(p)) return false;
                return Boolean(document.querySelector(".round__app__board cg-board, main.round cg-board"));
            }
            if (p === "/" || /^\/home(\/|$)/.test(p)) return true;
            if (/^\/(analysis|practice|endgames|drills|solo-chess|lessons|vision|classroom|explorer|stats|settings|messages|friends|clubs|watch|tv|news|articles|forum|events|courses|terms|members|play\/online\/(tournaments|watch)|puzzles\/(leaderboard|stats|history))(\/|$)/.test(p)) return false;
            return /^\/(play|game|live|challenge|variants)(\/|$)/.test(p) || Boolean(document.querySelector("chess-board, wc-chess-board, [data-board-layers].TheBoard-layers, .TheBoard-layers"));
        }

        function getActiveDepth() {
            if (isPuzzlePage()) return Math.max(18, parseInt(settings.pzDepth, 10) || 18);
            if (isFairyVariantContext()) return Math.min(22, Math.max(1, parseInt(settings.varDepth, 10) || 16));
            return settings.depth;
        }
        function isAutoRunOn() { return isPuzzlePage() ? true : (isFairyVariantContext() ? Boolean(settings.varAutoRun) : Boolean(settings.autoRun)); }
        function isAutoMoveOn() { return isPuzzlePage() ? Boolean(settings.pzAutoMove) : (isFairyVariantContext() ? Boolean(settings.varAutoMove) : Boolean(settings.autoMove)); }
        function isSimMouseOn() {
            if (isPuzzlePage()) return isAutoMoveOn() && Boolean(settings.pzSimulateMouse);
            return isAutoMoveOn() && Boolean(isFairyVariantContext() ? settings.varSimulateMouse : settings.simulateMouse);
        }
        function shouldLeadSimMouse() { return isSimMouseOn() && !isMobileDevice() && !document.hidden; }
        function isHumanModeActive() { return !isPuzzlePage() && !isFairyVariantContext() && Boolean(settings.humanMode); }
        function isBughouseContext(game = null) {
            if (isPuzzlePage()) return false;
            if (isCcBughousePage()) return true;
            return detectActiveVariant(game ?? getActiveGame()).key === "bughouse";
        }
        function isBughouseSmartTimingOn(game = null) {
            return isBughouseContext(game) && Boolean(settings.varAutoMove);
        }
        function isSilentOn() { return Boolean(settings.streamerMode && settings.streamerHideOverlays); }
        function isEvalBarOn() { return isPuzzlePage() ? false : (isFairyVariantContext() ? Boolean(settings.varShowEvalBar) : Boolean(settings.showEvalBar)); }
        function isPvArrowsOn() { return isFairyVariantContext() ? Boolean(settings.varShowPVArrows) : Boolean(settings.showPVArrows); }
        function getMoveKeybind() { return isPuzzlePage() ? (settings.pzMoveKeybind || "None") : (isFairyVariantContext() ? (settings.varMoveKeybind || "None") : (settings.moveKeybind || "None")); }
        function getActiveDelayWindow() {
            const rawMin = isFairyVariantContext() ? settings.varMinDelay : settings.minDelay;
            const rawMax = isFairyVariantContext() ? settings.varMaxDelay : settings.maxDelay;
            const minSec = Math.min(180, Math.max(0, parseFloat(rawMin) || 0));
            const maxSec = Math.min(180, Math.max(minSec, parseFloat(rawMax) || 0));
            return { minSec, maxSec };
        }

        function unwrapBoardEl(el) {
            if (!el) return null;
            try { return el.wrappedJSObject || el; } catch (_) { return el; }
        }

        function isVisibleDomEl(el) {
            if (!el) return false;
            try {
                const cs = typeof getComputedStyle === "function" ? getComputedStyle(el) : null;
                if (cs && (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0)) return false;
                if (typeof el.getBoundingClientRect === "function") {
                    const r = el.getBoundingClientRect();
                    return r.width > 0 && r.height > 0;
                }
            } catch (_) {}
            return true;
        }

        function isCcPartnerBoardEl(el) {
            if (!el) return false;
            if (el.id === "board-single-sibling" || el.id === "bughouse-chessboard") return true;
            return Boolean(el.closest?.(".bughouse-chessboard-component, #bughouse-chessboard, #board-single-sibling"));
        }

        function getCcPrimaryBoardEl() {
            if (typeof document === "undefined") return null;
            const mainSel = "wc-chess-board#board-primary, chess-board#board-primary, #board-layout-main wc-chess-board, #board-layout-main chess-board, wc-chess-board#board-single, chess-board#board-single";
            const preferred = document.querySelector?.(mainSel);
            if (preferred && !isCcPartnerBoardEl(preferred)) return preferred;
            const all = document.querySelectorAll?.("wc-chess-board, chess-board") || [];
            for (const el of all) {
                if (el && !isCcPartnerBoardEl(el)) return el;
            }
            const fallback = document.querySelector?.("chess-board#board-primary, wc-chess-board#board-primary, chess-board, wc-chess-board");
            return (fallback && !isCcPartnerBoardEl(fallback)) ? fallback : null;
        }

        function getMainBoardEl() {
            if (typeof document === "undefined") return null;
            if (isWcSite()) return getWcBoardEl() || null;
            if (isCgSite()) return document.querySelector?.(CONFIG.BOARD_SEL) || null;
            const primary = getCcPrimaryBoardEl();
            if (primary) return primary;
            const varBoard = getCcVarBoardEl();
            if (varBoard) return varBoard;
            const list = document.querySelectorAll?.(CONFIG.BOARD_SEL) || [];
            for (const el of list) {
                if (el && !isCcPartnerBoardEl(el)) return el;
            }
            const fb = document.querySelector?.(CONFIG.BOARD_SEL);
            return (fb && !isCcPartnerBoardEl(fb)) ? fb : null;
        }

        function getActiveGame() {
            if (isWcSite()) return getWcGameProxy();
            if (isCgSite()) return getCgGameProxy();
            const cur = unwrapBoardEl(state.board);
            if (state.board?.isConnected && !isCcPartnerBoardEl(state.board) && (cur?.game || state.board.game)) return cur?.game || state.board.game;
            const cb = getCcPrimaryBoardEl();
            const rawCb = unwrapBoardEl(cb);
            if (rawCb?.game || cb?.game) return rawCb?.game || cb?.game;
            if (getCcVarBoardEl()) return getCcVarGameProxy();
            return null;
        }


        function isBoardFlipped(boardEl) {
            const rawB = boardEl || state.board;
            const b = (rawB && !isCcPartnerBoardEl(rawB)) ? rawB : getMainBoardEl();
            if (isWcSite()) return isWorldChessBoardFlipped(b);
            if (b?.classList?.contains("flipped")) return true;
            const cgWrap = b?.closest?.(".cg-wrap") || (isCgSite() ? document.querySelector(".round__app__board .cg-wrap, .puzzle__board .cg-wrap, .puz-board .cg-wrap, .storm__board .cg-wrap, .racer__board .cg-wrap, .cg-wrap") : null);
            if (cgWrap?.classList?.contains("orientation-black")) return true;
            if (cgWrap?.classList?.contains("orientation-white")) return false;
            if (isCgSite()) return false;
            if (b?.classList?.contains?.("TheBoard-layers") || b?.closest?.(".TheBoard-layers")) {
                return isCcVarBoardFlipped(b.classList?.contains?.("TheBoard-layers") ? b : b.closest(".TheBoard-layers"));
            }
            if (!b) return false;
            const g = getActiveGame();
            if (g?.getPlayingAs) {
                const pa = g.getPlayingAs();
                if (pa === "b" || pa === 2 || pa === "black") return true;
            }
            return false;
        }

        function positionSquareEl(el, alg, boardEl) {
            if ((!isCgSite() && !isWcSite()) || !el || !alg || alg.length < 2) return;
            const flipped = isBoardFlipped(boardEl);
            const file = alg.charCodeAt(0) - 97;
            const rank = parseInt(alg[1], 10) - 1;
            el.style.left = ((flipped ? (7 - file) : file) * 12.5) + "%";
            el.style.top = ((flipped ? rank : (7 - rank)) * 12.5) + "%";
        }

        const _VARIANT_INFO_MAP = {
            chess:         { key: "chess",         label: "Standard",         uciVariant: "chess",         isChess960: false, isStandard: true,  requiresFairy: false, supported: true },
            standard:      { key: "chess",         label: "Standard",         uciVariant: "chess",         isChess960: false, isStandard: true,  requiresFairy: false, supported: true },
            fromposition:  { key: "chess",         label: "Standard",         uciVariant: "chess",         isChess960: false, isStandard: true,  requiresFairy: false, supported: true },
            chess960:      { key: "chess960",      label: "Chess960",         uciVariant: "chess",         isChess960: true,  isStandard: false, requiresFairy: false, supported: true },
            fischerrandom: { key: "chess960",      label: "Chess960",         uciVariant: "chess",         isChess960: true,  isStandard: false, requiresFairy: false, supported: true },
            crazyhouse:    { key: "crazyhouse",    label: "Crazyhouse",       uciVariant: "crazyhouse",    isChess960: false, isStandard: false, requiresFairy: true,  supported: true },
            bughouse:        { key: "bughouse",    label: "Bughouse",         uciVariant: "bughouse",      isChess960: false, isStandard: false, requiresFairy: true,  supported: true },
            doublesbughouse: { key: "bughouse",    label: "Bughouse",         uciVariant: "bughouse",      isChess960: false, isStandard: false, requiresFairy: true,  supported: true },
            antichess:     { key: "antichess",     label: "Antichess",        uciVariant: "antichess",     isChess960: false, isStandard: false, requiresFairy: true,  supported: true },
            giveaway:      { key: "giveaway",      label: "Giveaway",         uciVariant: "giveaway",      isChess960: false, isStandard: false, requiresFairy: true,  supported: true },
            atomic:        { key: "atomic",        label: "Atomic",           uciVariant: "atomic",        isChess960: false, isStandard: false, requiresFairy: true,  supported: true },
            horde:         { key: "horde",         label: "Horde",            uciVariant: "horde",         isChess960: false, isStandard: false, requiresFairy: true,  supported: true },
            kingofthehill: { key: "kingofthehill", label: "King of the Hill", uciVariant: "kingofthehill", isChess960: false, isStandard: false, requiresFairy: true,  supported: true },
            koth:          { key: "kingofthehill", label: "King of the Hill", uciVariant: "kingofthehill", isChess960: false, isStandard: false, requiresFairy: true,  supported: true },
            racingkings:   { key: "racingkings",   label: "Racing Kings",     uciVariant: "racingkings",   isChess960: false, isStandard: false, requiresFairy: true,  supported: true },
            "3check":      { key: "3check",        label: "3-Check",          uciVariant: "3check",        isChess960: false, isStandard: false, requiresFairy: true,  supported: true },
            threecheck:    { key: "3check",        label: "3-Check",          uciVariant: "3check",        isChess960: false, isStandard: false, requiresFairy: true,  supported: true },
            "5check":      { key: "5check",        label: "5-Check",          uciVariant: "5check",        isChess960: false, isStandard: false, requiresFairy: true,  supported: true },
            fivecheck:     { key: "5check",        label: "5-Check",          uciVariant: "5check",        isChess960: false, isStandard: false, requiresFairy: true,  supported: true },
            seirawan:      { key: "seirawan",      label: "Seirawan",         uciVariant: "seirawan",      isChess960: false, isStandard: false, requiresFairy: true,  supported: true },
            schess:        { key: "seirawan",      label: "Seirawan",         uciVariant: "seirawan",      isChess960: false, isStandard: false, requiresFairy: true,  supported: true },
            extinction:    { key: "extinction",    label: "Extinction",       uciVariant: "extinction",    isChess960: false, isStandard: false, requiresFairy: true,  supported: true },
            losers:        { key: "losers",        label: "Losers",           uciVariant: "losers",        isChess960: false, isStandard: false, requiresFairy: true,  supported: true },
            fogofwar:      { key: "fog-of-war",    label: "Fog of War",       uciVariant: "fog-of-war",    isChess960: false, isStandard: false, requiresFairy: true,  isFogOfWar: true, supported: true }
        };

        const _CC_VAR_NON_VARIANT_SLUGS = new Set([
            "game", "custom", "hub", "play", "leaderboard", "puzzles", "stats", "rules", "help", "tournaments", "watch", "learn"
        ]);

        function formatVariantSlugLabel(raw) {
            const cleaned = String(raw || "").trim().replace(/[-_]+/g, " ").replace(/\s+/g, " ");
            if (!cleaned) return "Unknown";
            return cleaned.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
        }

        function makeUnsupportedVariant(raw) {
            const slug = String(raw || "unknown").trim().toLowerCase().replace(/[^a-z0-9-]/g, "") || "unknown";
            return {
                key: slug,
                label: formatVariantSlugLabel(raw),
                uciVariant: slug,
                isChess960: false,
                isStandard: false,
                requiresFairy: true,
                supported: false
            };
        }

        function resolveUciVariantName(variant, availVars = null) {
            const v = variant || _VARIANT_INFO_MAP.chess;
            if (v.isFogOfWar) return { uciVariant: "fog-of-war", supported: true };
            if (v.supported === false) return { uciVariant: v.uciVariant || v.key || "unknown", supported: false };
            let target = String(v.uciVariant || v.key || "chess").toLowerCase();
            if (availVars && availVars.size > 0) {
                if (availVars.has(target)) return { uciVariant: target, supported: true };
                if (target === "antichess" && availVars.has("giveaway")) return { uciVariant: "giveaway", supported: true };
                if (target === "giveaway" && availVars.has("antichess")) return { uciVariant: "antichess", supported: true };
                if (target === "bughouse" && availVars.has("crazyhouse")) return { uciVariant: "crazyhouse", supported: true };
                return { uciVariant: target, supported: false };
            }
            return { uciVariant: target, supported: true };
        }

        function normalizeVariantKey(raw) {
            if (!raw || typeof raw !== "string") return { ..._VARIANT_INFO_MAP.chess };
            const clean = raw.toLowerCase().replace(/[^a-z0-9]/g, "");
            if (!clean) return { ..._VARIANT_INFO_MAP.chess };
            if (_VARIANT_INFO_MAP[clean]) return { ..._VARIANT_INFO_MAP[clean] };
            if (clean.includes("fischer") || clean.includes("chess960") || clean.includes("960")) return { ..._VARIANT_INFO_MAP.chess960 };
            if (clean.includes("crazyhouse")) return { ..._VARIANT_INFO_MAP.crazyhouse };
            if (clean.includes("bughouse")) return { ..._VARIANT_INFO_MAP.bughouse };
            if (clean.includes("antichess")) return { ..._VARIANT_INFO_MAP.antichess };
            if (clean.includes("giveaway")) return { ..._VARIANT_INFO_MAP.giveaway };
            if (clean.includes("atomic")) return { ..._VARIANT_INFO_MAP.atomic };
            if (clean.includes("horde")) return { ..._VARIANT_INFO_MAP.horde };
            if (clean.includes("kingofthehill") || clean.includes("koth")) return { ..._VARIANT_INFO_MAP.kingofthehill };
            if (clean.includes("racingkings")) return { ..._VARIANT_INFO_MAP.racingkings };
            if (clean.includes("threecheck") || clean.includes("3check")) return { ..._VARIANT_INFO_MAP["3check"] };
            if (clean.includes("fivecheck") || clean.includes("5check")) return { ..._VARIANT_INFO_MAP["5check"] };
            if (clean.includes("seirawan") || clean.includes("schess")) return { ..._VARIANT_INFO_MAP.seirawan };
            if (clean.includes("extinction")) return { ..._VARIANT_INFO_MAP.extinction };
            if (clean.includes("losers")) return { ..._VARIANT_INFO_MAP.losers };
            if (clean.includes("fogofwar")) return { ..._VARIANT_INFO_MAP.fogofwar };
            return { ..._VARIANT_INFO_MAP.chess };
        }

        function isKnownVariantString(raw) {
            if (!raw || typeof raw !== "string") return false;
            const clean = raw.toLowerCase().replace(/[^a-z0-9]/g, "");
            if (!clean) return false;
            if (_VARIANT_INFO_MAP[clean]) return true;
            return /^(960|fischer|fischerrandom|chess960|crazyhouse|bughouse|doublesbughouse|antichess|giveaway|atomic|horde|kingofthehill|koth|racingkings|threecheck|3check|fivecheck|5check|seirawan|schess|extinction|losers|fogofwar)(chess)?$/.test(clean);
        }

        function isCcBughousePage() {
            if (typeof location === "undefined" || !String(location.hostname || "").includes("chess.com")) return false;
            const p = getNormalizedPath();
            if (/^\/play\/online\/doubles-bughouse(\/|$)/.test(p)) return true;
            if (typeof document !== "undefined") {
                const handOrPartner = document.querySelector?.("wc-hand-pieces, .bughouse-chessboard-component, #bughouse-chessboard, #board-single-sibling");
                if (handOrPartner && (
                    String(handOrPartner.tagName || "").toUpperCase() === "WC-HAND-PIECES" ||
                    handOrPartner.classList?.contains?.("bughouse-chessboard-component") ||
                    handOrPartner.id === "bughouse-chessboard" ||
                    handOrPartner.id === "board-single-sibling"
                )) return true;
                const mainRating = document.querySelector?.('#board-layout-main [rating-type="bughouse"]');
                if (mainRating && mainRating.getAttribute?.("rating-type") === "bughouse") return true;
            }
            return false;
        }

        function isCcVariantsPage() {
            if (typeof location === "undefined" || !String(location.hostname || "").includes("chess.com")) return false;
            const p = getNormalizedPath();
            return /^\/variants(\/|$)/.test(p) || isCcBughousePage() || Boolean(getCcVarBoardEl());
        }

        function isFogOfWarContext(game = null) {
            if (isPuzzlePage()) return false;
            const v = detectActiveVariant(game ?? getActiveGame());
            return Boolean(v?.isFogOfWar);
        }

        function isFairyVariantContext(game = null) {
            if (isPuzzlePage() || isWcSite()) return false;
            if (isCcVariantsPage()) return true;
            const v = detectActiveVariant(game ?? getActiveGame());
            return Boolean(v.requiresFairy || v.supported === false);
        }

        function detectActiveVariant(game = null) {
            try {
                if (isWcSite()) return { ..._VARIANT_INFO_MAP.chess };
                const isLichessHost = typeof location !== "undefined" && String(location.hostname || "").includes("lichess.org");
                if (isCgSite() || isLichessHost) {
                    const init = getCgInitData();
                    const initVar = init?.data?.game?.variant?.key;
                    if (initVar) {
                        if (!isKnownVariantString(initVar)) return makeUnsupportedVariant(init?.data?.game?.variant?.name || initVar);
                        return normalizeVariantKey(initVar);
                    }
                    if (typeof document !== "undefined") {
                        const domEl = document.querySelector?.(".game__meta .setup .variant-link, .game__meta__infos .variant-link, .variant-link");
                        const txt = domEl?.textContent?.trim();
                        if (txt) {
                            if (!isKnownVariantString(txt)) return makeUnsupportedVariant(txt);
                            const parsed = normalizeVariantKey(txt);
                            if (!parsed.isStandard) return parsed;
                        }
                        if (document.querySelector?.(".pocket-top, .pocket-bottom, .pocket")) return normalizeVariantKey("crazyhouse");
                    }
                    return { ..._VARIANT_INFO_MAP.chess };
                }
                const g = game || (() => {
                    const cb = getCcPrimaryBoardEl();
                    const rawCb = unwrapBoardEl(cb);
                    return rawCb?.game || cb?.game || null;
                })();
                if (isCcBughousePage()) {
                    return { ..._VARIANT_INFO_MAP.bughouse };
                }
                if (g?._isCcFogProxy) {
                    return { ..._VARIANT_INFO_MAP.fogofwar };
                }
                // Skip rawCandidates for ccVarGameProxy so a fallback "chess" never masks /variants lobby,
                // .TheBoard-fogPreview, or URL/DOM variant detection (e.g. Giveaway on /variants/game/*).
                if (!g?._isCcVarProxy) {
                    const rawCandidates = [
                        g?.getVariant?.(),
                        g?.getOptions?.()?.variant,
                        g?.getOptions?.()?.gameType,
                        g?.options?.variant,
                        g?.getHeaders?.()?.Variant,
                        g?.headers?.Variant
                    ];
                    for (const c of rawCandidates) {
                        if (typeof c === "string" && c.trim()) {
                            if (!isKnownVariantString(c)) return makeUnsupportedVariant(c);
                            const parsed = normalizeVariantKey(c);
                            if (!parsed.isStandard || /^(standard|chess)$/i.test(c.trim())) return parsed;
                        }
                    }
                }
                const path = getNormalizedPath();
                const ccVarBoard = getCcVarBoardEl();
                const ccVarVisible = Boolean(ccVarBoard && isVisibleDomEl(ccVarBoard));
                if (ccVarBoard?.querySelector?.(".TheBoard-fogPreview") || ccVarBoard?.querySelector?.(".TheBoard-squares[data-fog-animation]") || ccVarBoard?.querySelector?.(".TheBoard-squares .square[data-fogged]")) {
                    return { ..._VARIANT_INFO_MAP.fogofwar };
                }
                const vm = path.match(/^\/variants\/([^/]+)/);
                if (vm && vm[1]) {
                    const slug = vm[1].toLowerCase();
                    if (!_CC_VAR_NON_VARIANT_SLUGS.has(slug)) {
                        if (!isKnownVariantString(slug)) return makeUnsupportedVariant(slug);
                        const parsed = normalizeVariantKey(slug);
                        if (!parsed.isStandard) return parsed;
                        return parsed;
                    }
                }
                if (/^\/play\/online\/[^/]*960/.test(path)) return { ..._VARIANT_INFO_MAP.chess960 };
                if (/^\/variants\/?$/.test(path) && !ccVarVisible) {
                    return { ..._VARIANT_INFO_MAP.chess, isLobby: true, label: "Lobby" };
                }
                if (ccVarBoard) {
                    const domVar = detectCcVarDomVariant(ccVarBoard);
                    if (!domVar.isStandard) return domVar;
                    if (/^\/variants(\/|$)/.test(path)) {
                        if (!ccVarVisible) return { ..._VARIANT_INFO_MAP.chess, isLobby: true, label: "Lobby" };
                        return { ..._VARIANT_INFO_MAP.chess, isAutoFallback: true, label: "Auto (Standard)" };
                    }
                }
                if (/^\/variants\/?$/.test(path)) {
                    return { ..._VARIANT_INFO_MAP.chess, isLobby: true, label: "Lobby" };
                }
                if (vm && vm[1] && _CC_VAR_NON_VARIANT_SLUGS.has(vm[1].toLowerCase())) {
                    return { ..._VARIANT_INFO_MAP.chess, isLobby: !ccVarVisible, isAutoFallback: ccVarVisible, label: ccVarVisible ? "Auto (Standard)" : "Lobby" };
                }
            } catch (_) {}
            return { ..._VARIANT_INFO_MAP.chess };
        }

        function getVariantDisplayInfo(game = null) {
            const v = detectActiveVariant(game);
            if (v.isLobby) return { text: "Lobby", state: "idle", variant: v };
            if (v.supported === false) return { text: `${v.label} · Unsupported`, state: "bad", variant: v };
            const avail = state._availableUciVariants;
            if (v.requiresFairy && avail && avail.size > 0 && !resolveUciVariantName(v, avail).supported) {
                return { text: `${v.label} · Unsupported`, state: "bad", variant: v };
            }
            if (v.isAutoFallback) return { text: v.label || "Auto (Standard)", state: "warn", variant: v };
            return { text: v.label || "Standard", state: "ok", variant: v };
        }

        function isWasmSupported() {
            try {
                return typeof WebAssembly === "object" &&
                    typeof WebAssembly.validate === "function" &&
                    WebAssembly.validate(new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]));
            } catch (_) {
                return false;
            }
        }

        function isWasmSimdSupported() {
            try {
                if (!isWasmSupported()) return false;
                // Minimal module executing i32x4.splat(0)
                return WebAssembly.validate(new Uint8Array([
                    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
                    0x01, 0x05, 0x01, 0x60, 0x00, 0x01, 0x7b,
                    0x03, 0x02, 0x01, 0x00,
                    0x0a, 0x08, 0x01, 0x06, 0x00, 0x41, 0x00, 0xfd, 0x11, 0x0b
                ]));
            } catch (_) {
                return false;
            }
        }

        function isWasmThreadsSupported() {
            try {
                const pageIsolated = typeof _pageWin?.crossOriginIsolated !== "undefined" ? Boolean(_pageWin.crossOriginIsolated) : false;
                const isolated = (typeof crossOriginIsolated !== "undefined" && Boolean(crossOriginIsolated)) || pageIsolated;
                const hasSab = typeof SharedArrayBuffer === "function" || typeof _pageWin?.SharedArrayBuffer === "function";
                const hasAtomics = typeof Atomics === "object" || typeof _pageWin?.Atomics === "object";
                return Boolean(
                    isolated &&
                    hasSab &&
                    hasAtomics &&
                    isWasmSupported()
                );
            } catch (_) {
                return false;
            }
        }

        Object.assign(exports, {
            CONFIG,
            _pageWin,
            _sfDbgThrottleMap,
            sfDbg,
            sfDbgThrottle,
            getScriptVersion,
            isWcSite,
            isCgSite,
            getNormalizedPath,
            isSafariOrWebKit,
            isXraySandbox,
            exportPageFn,
            assignPageFn,
            wrapPageCtor,
            isIosDevice,
            isMobileDevice,
            isMobileOrLowRam,
            isPuzzlePage,
            isLichessTrainingNoEnginePage,
            isLichessTrainingPage,
            getLichessTrainingRating,
            isPzStopRatingReached,
            isMultiplayerPuzzlePage,
            isMultiplayerMode,
            isSupportedScriptPage,
            getActiveDepth,
            isAutoRunOn,
            isAutoMoveOn,
            isSimMouseOn,
            shouldLeadSimMouse,
            isHumanModeActive,
            isBughouseContext,
            isBughouseSmartTimingOn,
            isSilentOn,
            isEvalBarOn,
            isPvArrowsOn,
            getMoveKeybind,
            getActiveDelayWindow,
            unwrapBoardEl,
            isVisibleDomEl,
            isCcPartnerBoardEl,
            getCcPrimaryBoardEl,
            getMainBoardEl,
            getActiveGame,
            isBoardFlipped,
            positionSquareEl,
            normalizeVariantKey,
            resolveUciVariantName,
            isCcBughousePage,
            isCcVariantsPage,
            isFogOfWarContext,
            isFairyVariantContext,
            detectActiveVariant,
            getVariantDisplayInfo,
            isWasmSupported,
            isWasmSimdSupported,
            isWasmThreadsSupported
        });
    });

    // --- module: core/storage.js ---
    __BC.define("core/storage.js", function (module, exports, require) {
        const { LOCAL_ENGINES, getEngineById } = require("engines/registry.js");
        const { state, DEFAULT_SETTINGS, settings } = require("core/state.js");
        const VALID_MODEL_IDS = new Set(LOCAL_ENGINES.map((e) => e.id));
        const VALID_LANGUAGES = new Set(["en", "es", "fr", "de", "pt", "ru", "zh", "hi", "ar", "tr", "vi"]);
        const VALID_LAYOUTS = new Set(["single", "double", "tabs"]);
        const VALID_UI_DESIGNS = new Set(["old", "new"]);
        const VALID_MOVE_AUDIO_MODES = new Set(["best", "played", "both"]);
        const VALID_MOVE_AUDIO_STYLES = new Set(["standard", "semantic"]);
        const VALID_STREAMER_STYLES = new Set(["off", "blur", "hide"]);
        const VALID_STREAMER_MOUSE_PRESETS = new Set(["custom", "win11", "win_dark", "macos", "macos_light", "linux_adwaita", "chromeos", "stealth_sys"]);
        const RECORD_SETTING_KEYS = new Set(["openingToggles", "customGrades", "blunderGuardGrades", "checkmateTypes", "hiddenPanelItems", "collapsedSubpanels", "streamerHideTargets"]);
        const isPlainRecord = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
        const clampNum = (raw, fallback, min, max) => {
            const n = Number(raw);
            return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
        };
        function normalizeSettingValue(key, val) {
            if (key === "localModelId") return VALID_MODEL_IDS.has(val) ? val : DEFAULT_SETTINGS.localModelId;
            if (key === "varModelId") return (VALID_MODEL_IDS.has(val) && getEngineById(val).isFairy) ? val : DEFAULT_SETTINGS.varModelId;
            if (key === "language") return VALID_LANGUAGES.has(val) ? val : DEFAULT_SETTINGS.language;
            if (key === "panelLayout") return VALID_LAYOUTS.has(val) ? val : DEFAULT_SETTINGS.panelLayout;
            if (key === "uiDesign") return VALID_UI_DESIGNS.has(val) ? val : DEFAULT_SETTINGS.uiDesign;
            if (key === "highlightColor") return (typeof val === "string" && /^#[0-9a-f]{6}$/i.test(val)) ? val : DEFAULT_SETTINGS.highlightColor;
            if (key === "moveAudioMode") return VALID_MOVE_AUDIO_MODES.has(val) ? val : DEFAULT_SETTINGS.moveAudioMode;
            if (key === "moveAudioStyle") return VALID_MOVE_AUDIO_STYLES.has(val) ? val : DEFAULT_SETTINGS.moveAudioStyle;
            if (key === "moveAudioRate") return clampNum(val, DEFAULT_SETTINGS.moveAudioRate, 0.7, 1.6);
            if (key === "moveAudioVolume") return clampNum(val, DEFAULT_SETTINGS.moveAudioVolume, 0.1, 1.0);
            if (key === "streamerStyle") return VALID_STREAMER_STYLES.has(val) ? val : DEFAULT_SETTINGS.streamerStyle;
            if (key === "streamerMousePreset") return VALID_STREAMER_MOUSE_PRESETS.has(val) ? val : DEFAULT_SETTINGS.streamerMousePreset;
            if (key === "streamerFakeName") return typeof val === "string" ? val.trim().slice(0, 32) : "";
            if (key === "streamerFakeAvatar") {
                if (typeof val !== "string") return "";
                const s = val.trim();
                if (!s) return "";
                if (/^https:\/\/[^\s"'<>]{4,512}$/i.test(s)) return s;
                if (/^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]{16,350000}$/i.test(s)) return s;
                return "";
            }
            if (key === "streamerFakeCountry") {
                if (typeof val !== "string") return "off";
                const c = val.trim();
                if (!c || c.toLowerCase() === "off") return "off";
                const up = c.toUpperCase();
                return /^[A-Z]{2,3}$/.test(up) ? up : "off";
            }
            if (key === "customOpeningChains") return sanitizeCustomOpeningChains(val);
            if (RECORD_SETTING_KEYS.has(key)) return isPlainRecord(val) ? { ...val } : { ...DEFAULT_SETTINGS[key] };
            return val;
        }
        const { hexToRgb, rgbToHsl } = require("core/colors.js");
        const { isCgSite, isIosDevice, isFairyVariantContext, getScriptVersion } = require("core/config.js");

        // --- SAVE/LOAD HELPERS ---
        // In-memory mirror hydrated from async GM.getValue (needed on iOS Safari Userscripts app where sync GM_getValue is absent).
        const _gmAsyncCache = new Map();
        const _gmDirtyKeys = new Set();
        let _gmHydrateInFlight = false;
        let _gmHydrated = false;
        function hasAsyncOnlyGm() {
            return typeof GM_getValue !== "function" && typeof GM !== "undefined" && typeof GM.getValue === "function";
        }
        function gmGetSync(storageKey) {
            try {
                if (typeof GM_getValue === "function") {
                    const v = GM_getValue(storageKey);
                    if (v !== undefined && v !== null) return v;
                }
            } catch (_) {}
            if (_gmAsyncCache.has(storageKey)) {
                const cv = _gmAsyncCache.get(storageKey);
                if (cv !== undefined && cv !== null) return cv;
            }
            return undefined;
        }
        // --- LOCAL STORAGE HELPERS ---
        function lsGet(key, def) {
            try { const r = localStorage.getItem(key); if (r !== null) return JSON.parse(r); } catch(_) {}
            return def;
        }
        function lsSet(key, val) {
            try { localStorage.setItem(key, JSON.stringify(val)); } catch(_) {}
        }

        function getSiteKey() {
            const h = (location.hostname || "").toLowerCase();
            if (h.includes("lichess")) return "cg";
            if (h.includes("worldchess")) return "wc";
            if (h.includes("chess.com")) return "cc";
            return isCgSite() ? "cg" : "cc";
        }

        const SITE_UI_DEFAULTS = {
            cc: {
                menuPosition: "top-right",
                panel: {
                    single: { w: "390px", h: "auto", minW: 390 },
                    double: { w: "560px", h: "auto", minW: 500 },
                    tabs:   { w: "390px", h: "auto", minW: 390 },
                    puzzle: { w: "438px", h: "auto", minW: 390 },
                    new:    { w: "860px", h: "620px", minW: 620 }
                },
                tally: { w: "276px", h: "auto", minW: 240, minH: 180, x: "auto", y: 64, right: 340 }
            },
            cg: {
                menuPosition: "top-right",
                panel: {
                    single: { w: "390px", h: "auto", minW: 390 },
                    double: { w: "560px", h: "auto", minW: 500 },
                    tabs:   { w: "390px", h: "auto", minW: 390 },
                    puzzle: { w: "438px", h: "auto", minW: 390 },
                    new:    { w: "860px", h: "620px", minW: 620 }
                },
                tally: { w: "276px", h: "auto", minW: 240, minH: 180, x: "auto", y: 64, right: 340 }
            },
            wc: {
                menuPosition: "top-right",
                panel: {
                    single: { w: "390px", h: "auto", minW: 390 },
                    double: { w: "560px", h: "auto", minW: 500 },
                    tabs:   { w: "390px", h: "auto", minW: 390 },
                    puzzle: { w: "438px", h: "auto", minW: 390 },
                    new:    { w: "860px", h: "620px", minW: 620 }
                },
                tally: { w: "276px", h: "auto", minW: 240, minH: 180, x: "auto", y: 64, right: 340 }
            }
        };

        const SITE_ONLY_KEYS = new Set(["menuPosition"]);

        function gmSave(storageKey, val) {
            _gmDirtyKeys.add(storageKey);
            let gmOk = false;
            try { if (typeof GM_setValue === "function") { GM_setValue(storageKey, val); gmOk = true; } } catch(_) {}
            const shouldMirrorAsync = !gmOk || isIosDevice();
            if (shouldMirrorAsync) {
                _gmAsyncCache.set(storageKey, val);
                try { if (typeof GM !== "undefined" && typeof GM.setValue === "function") { Promise.resolve(GM.setValue(storageKey, val)).catch(() => {}); } } catch(_) {}
                lsSet(storageKey, val);
            }
        }

        function saveSetting(key, val) {
            const safeVal = normalizeSettingValue(key, val);
            settings[key] = safeVal;
            if (MODEL_ONLY_KEYS.has(key)) return;
            const storageKey = SITE_ONLY_KEYS.has(key) ? `bot_${getSiteKey()}_${key}` : `bot_${key}`;
            gmSave(storageKey, safeVal);
        }

        const MODEL_SETTING_LIMITS = {
            localHashMB: ["hashMB", 64, 1, 2048],
            localMoveOverhead: ["moveOverhead", 100, 0, 5000],
            localSkillLevel: ["skillLevel", 20, 0, 20],
            localElo: ["elo", 3190, 1320, 3190],
            localMinThinkTime: ["minThinkTime", 20, 0, 5000],
            localSlowMover: ["slowMover", 100, 10, 1000],
            localContempt: ["contempt", 24, -100, 100],
            localMaiaElo: ["maiaElo", 1500, 600, 2600],
            localMaiaTemp: ["maiaTemp", 0.0, 0.0, 1.5],
            localMaiaTopP: ["maiaTopP", 0.95, 0.1, 1.0],
            localHmTemp: ["hmTemp", 0.0, 0.0, 1.0],
            localHmSitThresh: ["hmSitThresh", 0.50, 0.15, 0.90],
            localFowDifficulty: ["fowDifficulty", 100, 0, 100],
            localFowTimeMs: ["fowTimeMs", 0, 0, 30000],
            localFowWorlds: ["fowWorlds", 48, 4, 64],
            localFowMaxRounds: ["fowMaxRounds", 100, 5, 100],
            localFowSfDepth: ["fowSfDepth", 4, 1, 8]
        };
        function saveModelSetting(key, val, modelId) {
            const rawMid = modelId || settings.localModelId || DEFAULT_SETTINGS.localModelId;
            const mid = VALID_MODEL_IDS.has(rawMid) ? rawMid : DEFAULT_SETTINGS.localModelId;
            let safeVal = val;
            if (key === "localLimitStrength" || key === "localShowWDL" || key === "localHmTacticalGuard") {
                safeVal = Boolean(val);
            } else if (Object.prototype.hasOwnProperty.call(MODEL_SETTING_LIMITS, key)) {
                const [defKey, fallback, min, max] = MODEL_SETTING_LIMITS[key];
                const d = getEngineById(mid).defaults || {};
                safeVal = clampNum(val, d[defKey] ?? fallback, min, max);
            }
            settings[key] = safeVal;
            gmSave(`m_${mid}_${key}`, safeVal);
        }

        function loadModelSettings(modelId) {
            const validId = VALID_MODEL_IDS.has(modelId) ? modelId : DEFAULT_SETTINGS.localModelId;
            const m = getEngineById(validId);
            const d = m.defaults;
            const g = (k, def) => {
                const v = gmGetSync(`m_${validId}_${k}`);
                if (v !== undefined && v !== null) return v;
                const lsVal = lsGet(`m_${validId}_${k}`, def);
                return (lsVal !== undefined && lsVal !== null) ? lsVal : def;
            };
            settings.localHashMB = clampNum(g("localHashMB", d.hashMB ?? 64), d.hashMB ?? 64, 1, 2048);
            settings.localMoveOverhead = clampNum(g("localMoveOverhead", d.moveOverhead ?? 100), d.moveOverhead ?? 100, 0, 5000);
            settings.localSkillLevel = clampNum(g("localSkillLevel", d.skillLevel ?? 20), d.skillLevel ?? 20, 0, 20);
            settings.localLimitStrength = Boolean(g("localLimitStrength", d.limitStrength ?? false));
            settings.localElo = clampNum(g("localElo", d.elo ?? 3190), d.elo ?? 3190, 1320, 3190);
            settings.localShowWDL = Boolean(g("localShowWDL", d.showWDL ?? false));
            settings.localMinThinkTime = clampNum(g("localMinThinkTime", d.minThinkTime ?? 20), d.minThinkTime ?? 20, 0, 5000);
            settings.localSlowMover = clampNum(g("localSlowMover", d.slowMover ?? 100), d.slowMover ?? 100, 10, 1000);
            settings.localContempt = clampNum(g("localContempt", d.contempt ?? 24), d.contempt ?? 24, -100, 100);
            settings.localMaiaElo = clampNum(g("localMaiaElo", d.maiaElo ?? 1500), d.maiaElo ?? 1500, 600, 2600);
            settings.localMaiaTemp = clampNum(g("localMaiaTemp", d.maiaTemp ?? 0.0), d.maiaTemp ?? 0.0, 0.0, 1.5);
            settings.localMaiaTopP = clampNum(g("localMaiaTopP", d.maiaTopP ?? 0.95), d.maiaTopP ?? 0.95, 0.1, 1.0);
            settings.localHmTemp = clampNum(g("localHmTemp", d.hmTemp ?? 0.0), d.hmTemp ?? 0.0, 0.0, 1.0);
            settings.localHmSitThresh = clampNum(g("localHmSitThresh", d.hmSitThresh ?? 0.50), d.hmSitThresh ?? 0.50, 0.15, 0.90);
            settings.localHmTacticalGuard = Boolean(g("localHmTacticalGuard", d.hmTacticalGuard ?? true));
            settings.localFowDifficulty = clampNum(g("localFowDifficulty", d.fowDifficulty ?? 100), d.fowDifficulty ?? 100, 0, 100);
            settings.localFowTimeMs = clampNum(g("localFowTimeMs", d.fowTimeMs ?? 0), d.fowTimeMs ?? 0, 0, 30000);
            settings.localFowWorlds = clampNum(g("localFowWorlds", d.fowWorlds ?? 48), d.fowWorlds ?? 48, 4, 64);
            settings.localFowMaxRounds = clampNum(g("localFowMaxRounds", d.fowMaxRounds ?? 100), d.fowMaxRounds ?? 100, 5, 100);
            settings.localFowSfDepth = clampNum(g("localFowSfDepth", d.fowSfDepth ?? 4), d.fowSfDepth ?? 4, 1, 8);
        }

        // Keys managed exclusively by loadModelSettings — do not load via bot_ prefix
        const MODEL_ONLY_KEYS = new Set([
            "localHashMB","localMoveOverhead","localSkillLevel","localLimitStrength",
            "localElo","localShowWDL","localMinThinkTime","localSlowMover","localContempt",
            "localMaiaElo","localMaiaTemp","localMaiaTopP",
            "localHmTemp","localHmSitThresh","localHmTacticalGuard",
            "localFowDifficulty","localFowTimeMs","localFowWorlds","localFowMaxRounds","localFowSfDepth"
        ]);

        function loadSettings() {
            const site = getSiteKey();
            // Avoid overwriting persisted GM.getValue entries with defaults before async hydration finishes on iOS Safari.
            const skipAutoSaves = hasAsyncOnlyGm() && !_gmHydrated;
            Object.keys(DEFAULT_SETTINGS).forEach((k) => {
                // Skip model-specific keys — loadModelSettings() handles them
                if (MODEL_ONLY_KEYS.has(k)) return;
                const storageKey = SITE_ONLY_KEYS.has(k) ? `bot_${site}_${k}` : `bot_${k}`;
                let saved = gmGetSync(storageKey);
                // null is treated as missing (some GM implementations return null)
                if (saved === undefined || saved === null) {
                    saved = undefined;
                    // Fall back to localStorage
                    try { const raw = localStorage.getItem(storageKey); if (raw !== null) saved = JSON.parse(raw); } catch(_) {}
                }
                if (saved !== undefined && saved !== null) {
                    settings[k] = saved;
                } else if (SITE_ONLY_KEYS.has(k) && SITE_UI_DEFAULTS[site]?.[k] !== undefined) {
                    settings[k] = SITE_UI_DEFAULTS[site][k];
                }
            });
            if (settings.engineMode === "sfonline") settings.engineMode = "cloud";
            for (const k of ["localModelId", "varModelId", "language", "panelLayout", "uiDesign", "highlightColor", "moveAudioMode", "moveAudioStyle", "moveAudioRate", "moveAudioVolume", "streamerStyle", "streamerMousePreset", "streamerFakeName", "streamerFakeCountry", "streamerFakeAvatar", "openingToggles", "customOpeningChains", "customGrades", "blunderGuardGrades", "checkmateTypes", "hiddenPanelItems", "collapsedSubpanels", "streamerHideTargets"]) {
                const prev = settings[k];
                const safe = normalizeSettingValue(k, prev);
                settings[k] = safe;
                const changed = safe !== prev && (
                    Array.isArray(prev) && Array.isArray(safe)
                        ? JSON.stringify(prev) !== JSON.stringify(safe)
                        : (!isPlainRecord(prev) || !isPlainRecord(safe))
                );
                if (changed && !skipAutoSaves) {
                    gmSave(SITE_ONLY_KEYS.has(k) ? `bot_${site}_${k}` : `bot_${k}`, safe);
                }
            }
            // Merge legacy silentMode / pzSilentMode into unified Streamer Mode
            let legSilent = gmGetSync("bot_silentMode");
            if (legSilent === undefined || legSilent === null) legSilent = lsGet("bot_silentMode", false);
            let legPzSilent = gmGetSync("bot_pzSilentMode");
            if (legPzSilent === undefined || legPzSilent === null) legPzSilent = lsGet("bot_pzSilentMode", false);
            const hasStreamerSaved = gmGetSync("bot_streamerMode");
            let lsStreamer = null;
            try { lsStreamer = localStorage.getItem("bot_streamerMode"); } catch (_) {}
            if ((hasStreamerSaved === undefined || hasStreamerSaved === null) && lsStreamer === null && (legSilent === true || legPzSilent === true)) {
                settings.streamerMode = true;
                settings.streamerHideOverlays = true;
                if (!skipAutoSaves) {
                    gmSave("bot_streamerMode", true);
                    gmSave("bot_streamerHideOverlays", true);
                }
            }
            if (!settings.uiKeybind || String(settings.uiKeybind).trim() === "") {
                settings.uiKeybind = "Alt+H";
            }
            settings.streamerHideTargets = {
                ...DEFAULT_SETTINGS.streamerHideTargets,
                ...(isPlainRecord(settings.streamerHideTargets) ? settings.streamerHideTargets : {})
            };
            const gmBox = gmGetSync("bot_showDefenseBoxes");
            const gmArr = gmGetSync("bot_showThreatArrows");
            const lsBox = lsGet("bot_showDefenseBoxes", undefined);
            const lsArr = lsGet("bot_showThreatArrows", undefined);
            if ((gmBox === undefined || gmBox === null) && lsBox === undefined && (settings.pieceDefenseDisplay === "boxes" || settings.pieceDefenseDisplay === "both")) {
                settings.showDefenseBoxes = true;
            }
            if ((gmArr === undefined || gmArr === null) && lsArr === undefined && (settings.pieceDefenseDisplay === "arrows" || settings.pieceDefenseDisplay === "both")) {
                settings.showThreatArrows = true;
            }
            const gmMinQ = gmGetSync("bot_autoQueueMinDelay");
            const hasMinQ = gmMinQ !== undefined && gmMinQ !== null;
            let lsMinQ = null;
            try { lsMinQ = localStorage.getItem("bot_autoQueueMinDelay"); } catch (_) {}
            if (!hasMinQ && lsMinQ === null && settings.autoQueueDelay && settings.autoQueueDelay !== 2) {
                settings.autoQueueMinDelay = Math.max(0.5, Number(settings.autoQueueDelay) || 2);
                settings.autoQueueMaxDelay = Math.max(settings.autoQueueMinDelay, Number(settings.autoQueueDelay) || 2);
            }
            const parsedDepth = parseInt(settings.depth, 10);
            if (!Number.isFinite(parsedDepth) || parsedDepth < 1 || parsedDepth > 30 || (settings.autoSkill && parsedDepth === 1)) {
                settings.depth = DEFAULT_SETTINGS.depth;
                if (!skipAutoSaves) gmSave("bot_depth", settings.depth);
            } else {
                settings.depth = parsedDepth;
            }
            loadModelSettings(isFairyVariantContext() ? (settings.varModelId || "fairy_st") : (settings.localModelId || "sf19_lite"));
            let savedQCount = gmGetSync("bot_autoQueuePlayedCount");
            if (savedQCount === undefined || savedQCount === null) savedQCount = lsGet("bot_autoQueuePlayedCount", 0);
            state.autoQueuePlayedCount = settings.autoQueue ? Math.max(0, parseInt(savedQCount, 10) || 0) : 0;
            if (!settings.autoQueue && !skipAutoSaves) gmSave("bot_autoQueuePlayedCount", 0);
            state.uiVisible = !settings.uiHidden;
            // Init HSL from loaded highlightColor so color picker is correct on first load
            try {
                const { r, g, b } = hexToRgb(settings.highlightColor || "#00eeff");
                const _hsl = rgbToHsl(r, g, b);
                state.h = _hsl.h; state.s = _hsl.s; state.l = _hsl.l;
            } catch(_) { state.h = 185; state.s = 100; state.l = 50; }
        }

        const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);
        const SITE_KEYS = ["cc", "cg"];
        const SITE_LAYOUT_FORMATS = ["single", "double", "tabs", "puzzle", "new"];
        const SITE_LAYOUT_POSITIONS = ["top-left", "top-right", "bottom-left", "bottom-right"];
        const VALID_MENU_POSITIONS = new Set(["custom", ...SITE_LAYOUT_POSITIONS]);
        const COLOR_HEX_KEYS = new Set([
            "highlightColor", "advAccentColor", "pvStartColor", "pvEndColor",
            "pmWhiteFill", "pmWhiteStroke", "pmBlackFill", "pmBlackStroke", "pmShadowColor",
            "bmLightColor", "bmDarkColor", "bmLastMoveColor", "bmCheckColor", "bmBorderColor", "bmCoordsColor",
            "mmColor", "mmStroke", "mmRingColor", "mmTrailColor",
            "themeText", "themePrimary"
        ]);
        const COLOR_CSS_KEYS = new Set(["themeBg", "themeBorder"]);
        const NUMERIC_SETTING_LIMITS = {
            depth: [1, 30],
            maxThinkingTime: [0, 600],
            gradeDepth: [10, 20],
            pzDepth: [1, 30],
            pvDepth: [1, 15],
            arrowWidth: [8, 45],
            arrowOpacity: [0.2, 1],
            outlineWidth: [1, 6],
            visualDuration: [0, 5],
            menuOpacity: [0.2, 1],
            moveAudioRate: [0.7, 1.6],
            moveAudioVolume: [0.1, 1],
            multiBestCount: [1, 5],
            ghostBoardPlies: [2, 6],
            ghostBoardOpacity: [0.25, 0.9],
            autoAbortMinGames: [1, 5000],
            scrambleThresholdSec: [1, 60],
            scrambleMinDelay: [0, 3],
            scrambleMaxDelay: [0, 3],
            flagOppThresholdSec: [1, 10],
            flagOppMinDelay: [0, 3],
            flagOppMaxDelay: [0, 3],
            autoQueueDelay: [0.5, 180],
            autoQueueMinDelay: [0.5, 180],
            autoQueueMaxDelay: [0.5, 180],
            autoQueueMaxGames: [0, 999],
            autoRematchDelay: [0.3, 60],
            autoRematchDeclineChance: [0, 100],
            minDelay: [0, 180],
            maxDelay: [0, 180],
            varDepth: [1, 22],
            varMinDelay: [0, 180],
            varMaxDelay: [0, 180],
            varHumanTimeScale: [0.25, 2.5],
            varScrambleThresholdSec: [1, 60],
            varScrambleMinDelay: [0, 3],
            varScrambleMaxDelay: [0, 3],
            focusAttack: [0, 100],
            focusSafety: [0, 100],
            focusSimplify: [0, 100],
            focusTolerance: [10, 100],
            autoSkillTcMin: [0, 180],
            autoSkillTcSec: [0, 59],
            autoSkillTcIncMin: [0, 60],
            autoSkillTcIncSec: [0, 59],
            autoSkillMin: [600, 3190],
            autoSkillAvg: [600, 3190],
            autoSkillMax: [600, 3190],
            autoSkillEndurance: [0, 100],
            humanTimeScale: [0.25, 2.5],
            skillReduction: [0, 100],
            pzStopRating: [400, 5000],
            advRadius: [6, 22],
            advBlur: [0, 32],
            advGlow: [0, 100],
            advFontScale: [90, 115],
            pmScale: [65, 115],
            pmWhiteOpacity: [20, 100],
            pmBlackOpacity: [20, 100],
            pmShadowBlur: [0, 20],
            pmWhiteGlow: [0, 16],
            pmBlackGlow: [0, 16],
            pmHue: [0, 360],
            pmSaturate: [0, 200],
            pmBrightness: [50, 150],
            pmContrast: [50, 150],
            pmAnimMs: [-1, 300],
            bmTexStrength: [0, 100],
            bmLastMoveOpacity: [0, 100],
            bmBorderWidth: [0, 12],
            bmRadius: [0, 20],
            bmTileBevel: [0, 100],
            bmBrightness: [60, 140],
            bmContrast: [60, 140],
            bmSaturate: [0, 180],
            mmSize: [10, 40],
            mmOpacity: [0, 100],
            mmRingSize: [10, 36],
            mmTrailWidth: [2, 12],
            mmTrailFadeMs: [80, 650],
            mmSpeedMult: [0.4, 2.5],
            mmArcMult: [0, 2],
            mmOvershootRate: [0, 100],
            mmTremorMult: [0, 2],
            mmDwellMult: [0.3, 2],
            mmPreAimRate: [0, 100],
            mmAttemptMult: [0, 2],
            mmZigZag: [0, 100],
            smVolume: [0, 100],
            smPitch: [0.6, 1.6],
            smWarmth: [400, 8000],
            smReverb: [0, 100],
            musicVolume: [0, 1]
        };

        function isSafeCssColor(val) {
            if (typeof val !== "string") return false;
            const s = val.trim();
            if (!s || s.length > 64) return false;
            if (/[;<>{}()]/.test(s) && !/^(?:rgba?|hsla?)\(\s*[\d.,%\s]+\)$/i.test(s)) return false;
            if (/url\s*\(/i.test(s)) return false;
            return /^(?:#[0-9a-f]{3,8}|(?:rgba?|hsla?)\(\s*[\d.,%\s]+\)|transparent)$/i.test(s);
        }

        function sanitizeOpeningToggles(raw) {
            if (!isPlainRecord(raw)) return null;
            const out = {};
            for (const rk of Object.keys(raw)) {
                if (UNSAFE_KEYS.has(rk)) continue;
                const entry = raw[rk];
                if (isPlainRecord(entry)) {
                    out[rk] = {
                        w: entry.w !== false,
                        b: entry.b !== false
                    };
                } else if (typeof entry === "boolean") {
                    out[rk] = { w: entry, b: entry };
                }
            }
            return out;
        }

        function sanitizeRecordObject(key, raw) {
            if (key === "openingToggles") return sanitizeOpeningToggles(raw);
            if (!isPlainRecord(raw)) return null;
            const out = key === "streamerHideTargets" ? { ...DEFAULT_SETTINGS.streamerHideTargets } : {};
            for (const rk of Object.keys(raw)) {
                if (UNSAFE_KEYS.has(rk)) continue;
                if (typeof raw[rk] === "boolean") out[rk] = raw[rk];
            }
            return out;
        }

        function sanitizeCustomOpeningChains(raw) {
            if (!Array.isArray(raw)) return [];
            const out = [];
            const seen = new Set();
            for (const item of raw) {
                if (!isPlainRecord(item)) continue;
                const line = typeof item.line === "string" ? item.line.trim().slice(0, 600) : "";
                if (!line) continue;
                let id = typeof item.id === "string" ? item.id.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48) : "";
                if (!id || UNSAFE_KEYS.has(id) || seen.has(id)) {
                    id = `chain_${out.length + 1}_${Math.abs(line.length * 31 + out.length)}`;
                }
                seen.add(id);
                const name = (typeof item.name === "string" && item.name.trim()) ? item.name.trim().slice(0, 60) : `Custom Chain ${out.length + 1}`;
                out.push({
                    id,
                    name,
                    line,
                    w: item.w !== false,
                    b: item.b !== false
                });
                if (out.length >= 100) break;
            }
            return out;
        }

        function sanitizeOpeningPlayerStats(raw) {
            if (raw === null) return null;
            if (!isPlainRecord(raw) || !isPlainRecord(raw.byId)) return undefined;
            const byId = {};
            for (const id of Object.keys(raw.byId)) {
                if (UNSAFE_KEYS.has(id)) continue;
                const st = raw.byId[id];
                if (!isPlainRecord(st)) continue;
                byId[id] = {
                    wCount: Math.max(0, parseInt(st.wCount, 10) || 0),
                    bCount: Math.max(0, parseInt(st.bCount, 10) || 0),
                    wPct: clampNum(st.wPct, 0, 0, 100),
                    bPct: clampNum(st.bPct, 0, 0, 100)
                };
            }
            const site = (raw.site === "lichess" || raw.site === "local" || raw.site === "chesscom") ? raw.site : "chesscom";
            return {
                user: String(raw.user || "").slice(0, 80),
                site,
                totalW: Math.max(0, parseInt(raw.totalW, 10) || 0),
                totalB: Math.max(0, parseInt(raw.totalB, 10) || 0),
                scannedGames: Math.max(0, parseInt(raw.scannedGames, 10) || 0),
                byId
            };
        }

        function cloneSettingVal(key, val) {
            if (key === "openingToggles" && isPlainRecord(val)) {
                const out = {};
                for (const rk of Object.keys(val)) {
                    if (UNSAFE_KEYS.has(rk)) continue;
                    const e = val[rk];
                    out[rk] = isPlainRecord(e) ? { w: e.w !== false, b: e.b !== false } : { w: Boolean(e), b: Boolean(e) };
                }
                return out;
            }
            if (key === "customOpeningChains") {
                return sanitizeCustomOpeningChains(val);
            }
            if (key === "openingPlayerStats" && isPlainRecord(val)) {
                return sanitizeOpeningPlayerStats(val) ?? null;
            }
            if (RECORD_SETTING_KEYS.has(key)) {
                return isPlainRecord(val) ? { ...val } : { ...DEFAULT_SETTINGS[key] };
            }
            return val;
        }

        function readGmOrLs(key, fallback = undefined) {
            let v = gmGetSync(key);
            if (v === undefined || v === null) v = lsGet(key, fallback);
            return (v === undefined || v === null) ? fallback : v;
        }

        function sanitizeDimValue(raw, fallback) {
            if (raw === "auto" || raw === "" || raw === null || raw === undefined) return fallback;
            if (typeof raw === "number" && Number.isFinite(raw) && raw > 0 && raw <= 10000) return `${Math.round(raw)}px`;
            if (typeof raw === "string") {
                const s = raw.trim();
                if (s.toLowerCase() === "auto") return "auto";
                const m = s.match(/^(\d+(?:\.\d+)?)\s*(?:px)?$/i);
                if (m) {
                    const n = Number(m[1]);
                    if (Number.isFinite(n) && n > 0 && n <= 10000) return `${Math.round(n)}px`;
                }
            }
            return fallback;
        }

        function sanitizeOffsetValue(raw, fallback) {
            if (raw === "auto" && fallback === "auto") return "auto";
            if (raw === "" || raw === null || raw === undefined) return fallback;
            if (typeof raw === "string" && raw.trim().toLowerCase() === "auto") return "auto";
            const n = Number(raw);
            if (Number.isFinite(n) && n >= 0 && n <= 10000) return Math.round(n);
            return fallback;
        }

        function readSiteLayout(site) {
            const s = site === "cg" ? "cg" : "cc";
            const def = SITE_UI_DEFAULTS[s] || SITE_UI_DEFAULTS.cc;
            const rawMenuPos = readGmOrLs(`bot_${s}_menuPosition`, def.menuPosition);
            const out = {
                menuPosition: VALID_MENU_POSITIONS.has(rawMenuPos) ? rawMenuPos : def.menuPosition,
                isMini: Boolean(readGmOrLs(`bot_${s}_isMini`, false)),
                pX: sanitizeOffsetValue(readGmOrLs(`bot_${s}_pX`, "auto"), "auto"),
                pY: sanitizeOffsetValue(readGmOrLs(`bot_${s}_pY`, 0), 0),
                tallyW: sanitizeDimValue(readGmOrLs(`bot_${s}_tallyW`, def.tally.w), def.tally.w),
                tallyH: sanitizeDimValue(readGmOrLs(`bot_${s}_tallyH`, def.tally.h), def.tally.h),
                tallyX: sanitizeOffsetValue(readGmOrLs(`bot_${s}_tallyX`, def.tally.x), def.tally.x),
                tallyY: sanitizeOffsetValue(readGmOrLs(`bot_${s}_tallyY`, def.tally.y), def.tally.y)
            };
            for (const fmt of SITE_LAYOUT_FORMATS) {
                const pd = def.panel[fmt] || { w: "390px", h: "auto" };
                out[`panelW_${fmt}`] = sanitizeDimValue(readGmOrLs(`bot_${s}_panelW_${fmt}`, pd.w), pd.w);
                out[`panelH_${fmt}`] = sanitizeDimValue(readGmOrLs(`bot_${s}_panelH_${fmt}`, pd.h), pd.h);
            }
            for (const pos of SITE_LAYOUT_POSITIONS) {
                out[`panelOffsetX_${pos}`] = sanitizeOffsetValue(readGmOrLs(`bot_${s}_panelOffsetX_${pos}`, ""), "");
                out[`panelOffsetY_${pos}`] = sanitizeOffsetValue(readGmOrLs(`bot_${s}_panelOffsetY_${pos}`, ""), "");
            }
            return out;
        }

        function sanitizeSiteLayoutEntry(site, raw) {
            if (!isPlainRecord(raw)) return null;
            const s = site === "cg" ? "cg" : "cc";
            const def = SITE_UI_DEFAULTS[s] || SITE_UI_DEFAULTS.cc;
            const out = {};
            if (typeof raw.menuPosition === "string" && VALID_MENU_POSITIONS.has(raw.menuPosition)) {
                out.menuPosition = raw.menuPosition;
            }
            if (typeof raw.isMini === "boolean") out.isMini = raw.isMini;
            if ("pX" in raw) out.pX = sanitizeOffsetValue(raw.pX, "auto");
            if ("pY" in raw) out.pY = sanitizeOffsetValue(raw.pY, 0);
            if ("tallyW" in raw) out.tallyW = sanitizeDimValue(raw.tallyW, def.tally.w);
            if ("tallyH" in raw) out.tallyH = sanitizeDimValue(raw.tallyH, def.tally.h);
            if ("tallyX" in raw) out.tallyX = sanitizeOffsetValue(raw.tallyX, def.tally.x);
            if ("tallyY" in raw) out.tallyY = sanitizeOffsetValue(raw.tallyY, def.tally.y);
            for (const fmt of SITE_LAYOUT_FORMATS) {
                const pd = def.panel[fmt] || { w: "390px", h: "auto" };
                if (`panelW_${fmt}` in raw) out[`panelW_${fmt}`] = sanitizeDimValue(raw[`panelW_${fmt}`], pd.w);
                if (`panelH_${fmt}` in raw) out[`panelH_${fmt}`] = sanitizeDimValue(raw[`panelH_${fmt}`], pd.h);
            }
            for (const pos of SITE_LAYOUT_POSITIONS) {
                if (`panelOffsetX_${pos}` in raw) out[`panelOffsetX_${pos}`] = sanitizeOffsetValue(raw[`panelOffsetX_${pos}`], "");
                if (`panelOffsetY_${pos}` in raw) out[`panelOffsetY_${pos}`] = sanitizeOffsetValue(raw[`panelOffsetY_${pos}`], "");
            }
            return Object.keys(out).length ? out : null;
        }

        function readSavedModelSetting(modelId, key) {
            const validId = VALID_MODEL_IDS.has(modelId) ? modelId : DEFAULT_SETTINGS.localModelId;
            const m = getEngineById(validId);
            const d = m.defaults || {};
            let v = gmGetSync(`m_${validId}_${key}`);
            if (v === undefined || v === null) v = lsGet(`m_${validId}_${key}`, undefined);
            if (key === "localLimitStrength" || key === "localShowWDL" || key === "localHmTacticalGuard") {
                if (v !== undefined && v !== null) return Boolean(v);
                if (key === "localHmTacticalGuard") return Boolean(d.hmTacticalGuard ?? true);
                return key === "localLimitStrength" ? Boolean(d.limitStrength ?? false) : Boolean(d.showWDL ?? false);
            }
            if (Object.prototype.hasOwnProperty.call(MODEL_SETTING_LIMITS, key)) {
                const [defKey, fallback, min, max] = MODEL_SETTING_LIMITS[key];
                const defVal = d[defKey] ?? fallback;
                return clampNum(v !== undefined && v !== null ? v : defVal, defVal, min, max);
            }
            return v;
        }

        const CONFIG_SECTIONS = [
            {
                id: "engine",
                label: "Engine & Analysis",
                children: [
                    { id: "engine_mode", label: "Mode, Depth & Focus", keys: ["engineMode", "depth", "autoFallback", "autoRun", "maxThinkingTime", "searchMoves", "engineFocus", "maiaFocus", "focusAttack", "focusSafety", "focusSimplify", "focusTolerance", "playInsufficientDraw", "checkmateTypeEnabled", "checkmateAutoDisable", "checkmateTypes"] },
                    { id: "engine_autoskill", label: "Auto-Skill, Fatigue & Skill Reduction", keys: ["autoSkill", "autoSkillFatigue", "autoSkillEndurance", "autoSkillGoalElo", "autoSkillTcMin", "autoSkillTcSec", "autoSkillTcIncMin", "autoSkillTcIncSec", "autoSkillMin", "autoSkillAvg", "autoSkillMax", "skillReduction"] },
                    { id: "engine_grading", label: "Move Grading, Explainer & Variants", keys: ["moveGrading", "showMoveExplainer", "gradeDepth", "gradeOrder", "gradeDisplay", "gradeEngine", "customGrades", "blunderGuard", "blunderGuardGrades"] }
                ]
            },
            {
                id: "automation",
                label: "Automation & Timing",
                children: [
                    { id: "auto_move", label: "Auto-Move, Mouse & Premove", keys: ["autoMove", "autoMoveKeybind", "moveKeybind", "simulateMouse", "simThinkMarkings", "simCuriosity", "autoPremove", "premoveScrambleOnly", "autoHover", "minDelay", "maxDelay"] },
                    { id: "auto_human", label: "Human Timing & Scramble", keys: ["humanMode", "humanPreset", "humanTimingMode", "humanTimeScale", "scrambleMode", "scrambleThresholdSec", "scrambleMinDelay", "scrambleMaxDelay", "scramblePremoveMode", "flagOppMode", "flagOppThresholdSec", "flagOppMinDelay", "flagOppMaxDelay"] },
                    { id: "auto_queue", label: "Auto-Queue, Rematch & Match", keys: ["autoQueue", "autoQueueHumanDelay", "autoQueueDelay", "autoQueueMinDelay", "autoQueueMaxDelay", "autoQueueMaxGames", "autoRematch", "autoRematchMode", "autoRematchDelay", "autoRematchDeclineChance", "autoAbortLowGames", "autoAbortMinGames", "autoDrawEnabled"] },
                    { id: "auto_puzzles", label: "Puzzles", keys: ["pzDepth", "pzAutoMove", "pzSimulateMouse", "pzMoveKeybind", "pzSpeed", "pzBarelyBeat", "pzStopRatingEnabled", "pzStopRating"] },
                    { id: "auto_variants", label: "Variants (Isolated)", keys: ["varAutoRun", "varAutoMove", "varSimulateMouse", "varAutoHover", "varDepth", "varMinDelay", "varMaxDelay", "varMoveKeybind", "varHumanMode", "varHumanPreset", "varHumanTimeScale", "varScrambleMode", "varScrambleThresholdSec", "varScrambleMinDelay", "varScrambleMaxDelay", "varShowEvalBar", "varShowPVArrows", "varModelId"] }
                ]
            },
            {
                id: "visuals",
                label: "Visuals & Appearance",
                children: [
                    { id: "vis_board", label: "Highlights, Arrows & Eval Bar", keys: ["visualType", "outlineWidth", "arrowOpacity", "arrowWidth", "visualDuration", "visualFadeOut", "highlightPersist", "highlightColor", "showPVArrows", "pvDepth", "pvShowNumbers", "pvCustomGradient", "pvStartColor", "pvEndColor", "showMultiBest", "multiBestCount", "multiBestBadgeMode", "showGhostBoard", "ghostBoardPlies", "ghostBoardOpacity", "showPremoveSuggestion", "showEvalBar"] },
                    { id: "vis_tactical", label: "Tactical Overlays & Pins", keys: ["pieceDefenseDisplay", "showDefenseBoxes", "showThreatArrows", "showPinOverlays", "pinScope", "pieceDefenseSide"] },
                    { id: "vis_theme", label: "Theme, Layout & Panel UI", keys: ["panelLayout", "uiDesign", "compactMode", "panicHideOverlays", "menuOpacity", "menuPosition", "themeBg", "themeText", "themeBorder", "themePrimary", "menuAnimationLevel", "language", "uiKeybind", "uiHidden", "hideUiConfirmed", "hiddenPanelItems", "collapsedSubpanels"] },
                    { id: "vis_adv", label: "Advanced UI Style", prefix: /^adv[A-Z]/, keys: ["uiPreset"] },
                    { id: "vis_streamer", label: "Streamer & Cosmetics", keys: ["streamerMode", "streamerStyle", "streamerHideOverlays", "streamerMousePreset", "streamerHideTargets", "streamerFakeName", "streamerFakeCountry", "streamerFakeAvatar", "fakeTitle", "fakeMembership"] }
                ]
            },
            {
                id: "studio",
                label: "Customization Studio",
                children: [
                    { id: "studio_pieces", label: "Pieces", prefix: /^pm[A-Z]/ },
                    { id: "studio_board", label: "Board", prefix: /^bm[A-Z]/ },
                    { id: "studio_mouse", label: "Mouse & Physics", prefix: /^mm[A-Z]/ },
                    { id: "studio_sounds", label: "Sound Packs", prefix: /^sm[A-Z]/ }
                ]
            },
            {
                id: "openings",
                label: "Openings & Books",
                children: [
                    { id: "op_repertoire", label: "Repertoire & Custom Book", keys: ["openingBook", "forceOpening", "customOpeningChains", "openingToggles", "customBookEnabled"] },
                    { id: "op_player", label: "Player Opening Book", keys: ["playerBookEnabled", "playerBookSite", "playerBookUser", "openingPlayerStats"] }
                ]
            },
            {
                id: "audio",
                label: "Audio, Music & History",
                children: [
                    { id: "aud_tts", label: "Move Audio (TTS)", keys: ["moveAudio", "moveAudioMode", "moveAudioStyle", "moveAudioRate", "moveAudioVolume"] },
                    { id: "aud_music", label: "Background Music", keys: ["musicTab", "musicGenre", "radioCategory", "ytCategory", "musicVolume", "musicLoop", "musicShuffle"] },
                    { id: "aud_history", label: "Game History", keys: ["saveGameHistory"] }
                ]
            },
            {
                id: "models",
                label: "Local Engines & Models",
                children: [
                    { id: "mod_global", label: "Active Model & Server", keys: ["localModelId", "localPerfPreset", "localServerUrl", "localServerDirect"] },
                    { id: "mod_stockfish", label: "Stockfish Models", modelKind: "uci" },
                    { id: "mod_maia", label: "ONNX Models (Maia-3 & Hivemind)", modelKind: "onnx" }
                ]
            },
            {
                id: "layout",
                label: "Site Layouts & Positions",
                children: [
                    { id: "lay_cc", label: "Chess.com Layout", siteKey: "cc" },
                    { id: "lay_cg", label: "Lichess Layout", siteKey: "cg" }
                ]
            }
        ];

        function getAllConfigSectionIds() {
            const out = [];
            for (const sec of CONFIG_SECTIONS) {
                for (const ch of sec.children) out.push(ch.id);
            }
            return out;
        }

        function expandSelectedSections(selectedIds) {
            if (!selectedIds) return null;
            const raw = selectedIds instanceof Set ? selectedIds : new Set(Array.isArray(selectedIds) ? selectedIds : []);
            const expanded = new Set();
            for (const sec of CONFIG_SECTIONS) {
                const wholeOn = raw.has(sec.id);
                for (const ch of sec.children) {
                    if (wholeOn || raw.has(ch.id)) expanded.add(ch.id);
                }
            }
            return expanded;
        }

        function filterConfigBySections(configObj, selectedIds = null) {
            if (!configObj || typeof configObj !== "object") return configObj;
            const expanded = expandSelectedSections(selectedIds);
            if (!expanded) return configObj;

            const allowedKeys = new Set();
            const allowedSites = new Set();
            let wantUci = false;
            let wantOnnx = false;

            for (const sec of CONFIG_SECTIONS) {
                for (const ch of sec.children) {
                    if (!expanded.has(ch.id)) continue;
                    if (Array.isArray(ch.keys)) {
                        for (const k of ch.keys) allowedKeys.add(k);
                    }
                    if (ch.prefix) {
                        for (const dk of Object.keys(DEFAULT_SETTINGS)) {
                            if (!MODEL_ONLY_KEYS.has(dk) && ch.prefix.test(dk)) allowedKeys.add(dk);
                        }
                    }
                    if (ch.modelKind === "uci") wantUci = true;
                    if (ch.modelKind === "onnx") wantOnnx = true;
                    if (ch.siteKey) allowedSites.add(ch.siteKey);
                }
            }

            const outSettings = {};
            for (const [k, v] of Object.entries(configObj.settings || {})) {
                if (allowedKeys.has(k)) outSettings[k] = v;
            }

            const outModels = {};
            if (wantUci || wantOnnx) {
                for (const [mid, entry] of Object.entries(configObj.modelSettings || {})) {
                    const isOnnx = getEngineById(mid).format === "onnx";
                    if ((isOnnx && wantOnnx) || (!isOnnx && wantUci)) {
                        outModels[mid] = entry;
                    }
                }
            }

            const outLayout = {};
            for (const [s, entry] of Object.entries(configObj.siteLayout || {})) {
                if (allowedSites.has(s)) outLayout[s] = entry;
            }

            const res = { ...configObj, settings: outSettings, modelSettings: outModels, siteLayout: outLayout };
            if (configObj.meta && typeof configObj.meta === "object") {
                const validCount = Object.keys(outSettings).length +
                    Object.values(outModels).reduce((acc, o) => acc + Object.keys(o || {}).length, 0) +
                    Object.values(outLayout).reduce((acc, o) => acc + Object.keys(o || {}).length, 0);
                res.meta = { ...configObj.meta, validCount };
            }
            return res;
        }

        function getAvailableSectionsForConfig(configObj) {
            const out = new Set();
            if (!configObj || typeof configObj !== "object") return out;
            const sKeys = Object.keys(configObj.settings || {});
            const mIds = Object.keys(configObj.modelSettings || {});
            const lKeys = Object.keys(configObj.siteLayout || {});

            for (const sec of CONFIG_SECTIONS) {
                for (const ch of sec.children) {
                    let hit = false;
                    if (Array.isArray(ch.keys) && ch.keys.some((k) => sKeys.includes(k))) hit = true;
                    if (!hit && ch.prefix && sKeys.some((k) => ch.prefix.test(k))) hit = true;
                    if (!hit && ch.modelKind === "uci" && mIds.some((mid) => getEngineById(mid).format !== "onnx")) hit = true;
                    if (!hit && ch.modelKind === "onnx" && mIds.some((mid) => getEngineById(mid).format === "onnx")) hit = true;
                    if (!hit && ch.siteKey && lKeys.includes(ch.siteKey)) hit = true;
                    if (hit) out.add(ch.id);
                }
            }
            return out;
        }

        function exportConfigPayload(options = {}) {
            const outSettings = {};
            for (const k of Object.keys(DEFAULT_SETTINGS)) {
                if (MODEL_ONLY_KEYS.has(k)) continue;
                outSettings[k] = cloneSettingVal(k, settings[k]);
            }
            const modelSettings = {};
            for (const eng of LOCAL_ENGINES) {
                const entry = {};
                for (const mk of MODEL_ONLY_KEYS) {
                    entry[mk] = readSavedModelSetting(eng.id, mk);
                }
                modelSettings[eng.id] = entry;
            }
            const siteLayout = {};
            for (const s of SITE_KEYS) {
                siteLayout[s] = readSiteLayout(s);
            }
            const full = {
                app: "best-cheat-for-chess-lichess",
                format: 2,
                version: getScriptVersion(),
                exportedAt: new Date().toISOString(),
                settings: outSettings,
                modelSettings,
                siteLayout
            };
            if (options && options.sections) {
                const expanded = expandSelectedSections(options.sections);
                const filtered = filterConfigBySections(full, expanded);
                filtered.sections = Array.from(expanded);
                return filtered;
            }
            return full;
        }

        function parseImportedConfig(rawText) {
            let data;
            try {
                data = JSON.parse(String(rawText || ""));
            } catch (_) {
                return { ok: false, error: "Invalid JSON file." };
            }
            if (!isPlainRecord(data)) {
                return { ok: false, error: "Config file must be a JSON object." };
            }
            const rawSettings = isPlainRecord(data.settings) ? data.settings : data;
            const cleanSettings = {};
            let ignoredCount = 0;

            for (const key of Object.keys(rawSettings)) {
                if (UNSAFE_KEYS.has(key)) continue;
                if (!Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, key) || MODEL_ONLY_KEYS.has(key)) {
                    if (!isPlainRecord(data.settings) && ["app", "format", "version", "exportedAt", "modelSettings", "siteLayout"].includes(key)) continue;
                    ignoredCount++;
                    continue;
                }
                let val = rawSettings[key];
                const defVal = DEFAULT_SETTINGS[key];
                if (key === "visualType" && val === "boxes") val = "arrow";
                if (key === "engineMode" && val === "sfonline") val = "cloud";

                if (key === "customOpeningChains") {
                    if (!Array.isArray(val)) { ignoredCount++; continue; }
                    cleanSettings[key] = sanitizeCustomOpeningChains(val);
                } else if (key === "openingPlayerStats") {
                    const ps = sanitizeOpeningPlayerStats(val);
                    if (ps === undefined) { ignoredCount++; continue; }
                    cleanSettings[key] = ps;
                } else if (RECORD_SETTING_KEYS.has(key)) {
                    const rec = sanitizeRecordObject(key, val);
                    if (!rec) { ignoredCount++; continue; }
                    cleanSettings[key] = rec;
                } else if (typeof defVal === "boolean") {
                    if (typeof val !== "boolean") { ignoredCount++; continue; }
                    cleanSettings[key] = val;
                } else if (typeof defVal === "number") {
                    const num = Number(val);
                    if (!Number.isFinite(num)) { ignoredCount++; continue; }
                    const lim = NUMERIC_SETTING_LIMITS[key];
                    cleanSettings[key] = lim ? Math.max(lim[0], Math.min(lim[1], num)) : num;
                } else if (typeof defVal === "string") {
                    if (typeof val !== "string") { ignoredCount++; continue; }
                    if (COLOR_HEX_KEYS.has(key)) {
                        cleanSettings[key] = /^#[0-9a-f]{6}$/i.test(val.trim()) ? val.trim() : defVal;
                    } else if (COLOR_CSS_KEYS.has(key)) {
                        cleanSettings[key] = isSafeCssColor(val) ? val.trim() : defVal;
                    } else if (key === "menuPosition") {
                        cleanSettings[key] = VALID_MENU_POSITIONS.has(val) ? val : defVal;
                    } else {
                        cleanSettings[key] = normalizeSettingValue(key, val);
                    }
                }
            }

            const cleanModelSettings = {};
            if (isPlainRecord(data.modelSettings)) {
                for (const mid of Object.keys(data.modelSettings)) {
                    if (UNSAFE_KEYS.has(mid) || !VALID_MODEL_IDS.has(mid)) { ignoredCount++; continue; }
                    const rawModel = data.modelSettings[mid];
                    if (!isPlainRecord(rawModel)) { ignoredCount++; continue; }
                    const mDef = getEngineById(mid).defaults || {};
                    const entry = {};
                    for (const mk of Object.keys(rawModel)) {
                        if (UNSAFE_KEYS.has(mk) || !MODEL_ONLY_KEYS.has(mk)) { ignoredCount++; continue; }
                        const rv = rawModel[mk];
                        if (mk === "localLimitStrength" || mk === "localShowWDL" || mk === "localHmTacticalGuard") {
                            if (typeof rv !== "boolean") { ignoredCount++; continue; }
                            entry[mk] = rv;
                        } else if (Object.prototype.hasOwnProperty.call(MODEL_SETTING_LIMITS, mk)) {
                            const num = Number(rv);
                            if (!Number.isFinite(num)) { ignoredCount++; continue; }
                            const [defKey, fallback, min, max] = MODEL_SETTING_LIMITS[mk];
                            entry[mk] = clampNum(num, mDef[defKey] ?? fallback, min, max);
                        }
                    }
                    if (Object.keys(entry).length) cleanModelSettings[mid] = entry;
                }
            }

            const cleanSiteLayout = {};
            if (isPlainRecord(data.siteLayout)) {
                for (const s of Object.keys(data.siteLayout)) {
                    if (UNSAFE_KEYS.has(s) || !SITE_KEYS.includes(s)) { ignoredCount++; continue; }
                    const entry = sanitizeSiteLayoutEntry(s, data.siteLayout[s]);
                    if (entry) cleanSiteLayout[s] = entry;
                }
            }

            const totalKeys = Object.keys(cleanSettings).length +
                Object.values(cleanModelSettings).reduce((acc, obj) => acc + Object.keys(obj).length, 0) +
                Object.values(cleanSiteLayout).reduce((acc, obj) => acc + Object.keys(obj).length, 0);
            if (totalKeys === 0) {
                return { ok: false, error: "No valid settings found in this config file." };
            }

            return {
                ok: true,
                meta: {
                    format: Number(data.format) || 1,
                    version: typeof data.version === "string" ? data.version : "",
                    exportedAt: typeof data.exportedAt === "string" ? data.exportedAt : "",
                    validCount: totalKeys,
                    ignoredCount
                },
                settings: cleanSettings,
                modelSettings: cleanModelSettings,
                siteLayout: cleanSiteLayout
            };
        }

        function diffOpeningToggles(beforeObj, afterObj) {
            const b = isPlainRecord(beforeObj) ? beforeObj : {};
            const a = isPlainRecord(afterObj) ? afterObj : {};
            const allIds = Array.from(new Set([...Object.keys(b), ...Object.keys(a)])).sort();
            const changed = [];
            for (const id of allIds) {
                const bw = b[id] ? (b[id].w !== false) : true;
                const bb = b[id] ? (b[id].b !== false) : true;
                const aw = a[id] ? (a[id].w !== false) : true;
                const ab = a[id] ? (a[id].b !== false) : true;
                if (bw !== aw || bb !== ab) {
                    const parts = [];
                    if (bw !== aw) parts.push(`W:${bw ? "On" : "Off"}→${aw ? "On" : "Off"}`);
                    if (bb !== ab) parts.push(`B:${bb ? "On" : "Off"}→${ab ? "On" : "Off"}`);
                    changed.push(`${id} (${parts.join(", ")})`);
                }
            }
            return changed;
        }

        function summarizePlayerStats(ps) {
            if (!ps || !isPlainRecord(ps)) return "None";
            return `${ps.user || "Unknown"} (${ps.site || "chesscom"}, ${ps.scannedGames || 0}g)`;
        }

        function diffRecordValues(beforeObj, afterObj) {
            const b = isPlainRecord(beforeObj) ? beforeObj : {};
            const a = isPlainRecord(afterObj) ? afterObj : {};
            const allKeys = Array.from(new Set([...Object.keys(b), ...Object.keys(a)])).sort();
            const changed = [];
            for (const k of allKeys) {
                const bv = Boolean(b[k]);
                const av = Boolean(a[k]);
                if (bv !== av) changed.push(`${k}: ${bv ? "On" : "Off"} → ${av ? "On" : "Off"}`);
            }
            return changed;
        }

        function diffImportedConfig(parsed) {
            const diffs = [];
            if (!parsed || !parsed.ok) return diffs;
            for (const key of Object.keys(parsed.settings || {})) {
                const before = settings[key];
                const after = parsed.settings[key];
                if (key === "openingToggles") {
                    const rd = diffOpeningToggles(before, after);
                    if (rd.length) diffs.push({ scope: "general", key, before, after, recordDiff: rd });
                } else if (key === "customOpeningChains") {
                    const bArr = sanitizeCustomOpeningChains(before);
                    const aArr = sanitizeCustomOpeningChains(after);
                    if (JSON.stringify(bArr) !== JSON.stringify(aArr)) {
                        diffs.push({
                            scope: "general",
                            key,
                            before: `${bArr.length} chain${bArr.length === 1 ? "" : "s"}`,
                            after: `${aArr.length} chain${aArr.length === 1 ? "" : "s"}`
                        });
                    }
                } else if (key === "openingPlayerStats") {
                    const bs = JSON.stringify(before || null);
                    const as = JSON.stringify(after || null);
                    if (bs !== as) {
                        diffs.push({
                            scope: "general",
                            key,
                            before: summarizePlayerStats(before),
                            after: summarizePlayerStats(after)
                        });
                    }
                } else if (RECORD_SETTING_KEYS.has(key)) {
                    const rd = diffRecordValues(before, after);
                    if (rd.length) diffs.push({ scope: "general", key, before, after, recordDiff: rd });
                } else if (before !== after) {
                    diffs.push({ scope: "general", key, before, after });
                }
            }
            const activeMid = parsed.settings?.localModelId || settings.localModelId || DEFAULT_SETTINGS.localModelId;
            for (const mid of Object.keys(parsed.modelSettings || {})) {
                const eng = getEngineById(mid);
                const entry = parsed.modelSettings[mid];
                for (const mk of Object.keys(entry)) {
                    const before = (mid === activeMid && settings[mk] !== undefined) ? settings[mk] : readSavedModelSetting(mid, mk);
                    const after = entry[mk];
                    if (before !== after) {
                        diffs.push({ scope: "model", modelId: mid, modelLabel: eng.label || mid, key: mk, before, after });
                    }
                }
            }
            for (const s of Object.keys(parsed.siteLayout || {})) {
                const curLayout = readSiteLayout(s);
                const nextLayout = parsed.siteLayout[s];
                const siteLabel = s === "cg" ? "Lichess" : "Chess.com";
                for (const lk of Object.keys(nextLayout)) {
                    if (curLayout[lk] !== nextLayout[lk]) {
                        diffs.push({ scope: "layout", site: s, siteLabel, key: lk, before: curLayout[lk], after: nextLayout[lk] });
                    }
                }
            }
            return diffs;
        }

        function applyImportedConfig(parsed) {
            if (!parsed || !parsed.ok) return { appliedSettings: 0, appliedModels: 0, appliedLayouts: 0 };
            let appliedSettings = 0;
            let appliedModels = 0;
            let appliedLayouts = 0;
            for (const [key, val] of Object.entries(parsed.settings || {})) {
                if (key === "openingPlayerStats") {
                    const cloned = cloneSettingVal(key, val);
                    settings[key] = cloned;
                    gmSave(`bot_${key}`, cloned);
                } else {
                    saveSetting(key, cloneSettingVal(key, val));
                }
                appliedSettings++;
            }
            for (const [mid, entry] of Object.entries(parsed.modelSettings || {})) {
                for (const [mk, mv] of Object.entries(entry)) {
                    saveModelSetting(mk, mv, mid);
                    appliedModels++;
                }
            }
            const curSite = getSiteKey();
            for (const [s, entry] of Object.entries(parsed.siteLayout || {})) {
                for (const [lk, lv] of Object.entries(entry)) {
                    gmSave(`bot_${s}_${lk}`, lv);
                    if (s === curSite && lk === "menuPosition") settings.menuPosition = lv;
                    appliedLayouts++;
                }
            }
            loadModelSettings(isFairyVariantContext() ? (settings.varModelId || "fairy_st") : (settings.localModelId || DEFAULT_SETTINGS.localModelId));
            state.uiVisible = !settings.uiHidden;
            try {
                const { r, g, b } = hexToRgb(settings.highlightColor || DEFAULT_SETTINGS.highlightColor);
                const hsl = rgbToHsl(r, g, b);
                state.h = hsl.h; state.s = hsl.s; state.l = hsl.l;
            } catch (_) {}
            return { appliedSettings, appliedModels, appliedLayouts };
        }

        let _gmHydrateStarted = false;
        async function hydrateSettingsFromGmAsync(onDone = null, opts = {}) {
            if (_gmHydrateStarted && !opts?.force) return false;
            if (typeof GM === "undefined" || typeof GM.getValue !== "function") return false;
            _gmHydrateStarted = true;
            const site = getSiteKey();
            const keys = [];
            const seen = new Set();
            const addKey = (k) => { if (k && !seen.has(k)) { seen.add(k); keys.push(k); } };
            for (const k of Object.keys(DEFAULT_SETTINGS)) {
                if (MODEL_ONLY_KEYS.has(k)) continue;
                addKey(SITE_ONLY_KEYS.has(k) ? `bot_${site}_${k}` : `bot_${k}`);
            }
            for (const eng of LOCAL_ENGINES) {
                for (const mk of MODEL_ONLY_KEYS) addKey(`m_${eng.id}_${mk}`);
            }
            for (const s of SITE_KEYS) {
                addKey(`bot_${s}_menuPosition`);
                addKey(`bot_${s}_isMini`);
                addKey(`bot_${s}_pX`);
                addKey(`bot_${s}_pY`);
                addKey(`bot_${s}_wsSidebarW`);
                addKey(`bot_${s}_tallyW`);
                addKey(`bot_${s}_tallyH`);
                addKey(`bot_${s}_tallyX`);
                addKey(`bot_${s}_tallyY`);
                for (const fmt of SITE_LAYOUT_FORMATS) {
                    addKey(`bot_${s}_panelW_${fmt}`);
                    addKey(`bot_${s}_panelH_${fmt}`);
                }
                for (const pos of SITE_LAYOUT_POSITIONS) {
                    addKey(`bot_${s}_panelOffsetX_${pos}`);
                    addKey(`bot_${s}_panelOffsetY_${pos}`);
                }
            }
            addKey("bot_autoQueuePlayedCount");
            addKey("bot_pendingRematchPath");
            addKey("bot_configPresets_v1");
            addKey("bot_discordToastSeen_v1");
            addKey("bot_silentMode");
            addKey("bot_pzSilentMode");

            _gmHydrateInFlight = true;
            _gmDirtyKeys.clear();
            let changed = false;
            try {
                const batchSize = 24;
                for (let i = 0; i < keys.length; i += batchSize) {
                    const slice = keys.slice(i, i + batchSize);
                    await Promise.all(slice.map(async (k) => {
                        try {
                            const val = await GM.getValue(k);
                            if (val !== undefined && val !== null && !_gmDirtyKeys.has(k)) {
                                const prev = _gmAsyncCache.get(k);
                                const isDiff = (typeof val === "object" && typeof prev === "object" && prev !== null)
                                    ? (JSON.stringify(prev) !== JSON.stringify(val))
                                    : (prev !== val);
                                if (isDiff) {
                                    _gmAsyncCache.set(k, val);
                                    lsSet(k, val);
                                    changed = true;
                                }
                            }
                        } catch (_) {}
                    }));
                }
                _gmHydrated = true;
            } finally {
                _gmHydrateInFlight = false;
            }
            if (changed) {
                loadSettings();
                if (typeof onDone === "function") {
                    try { onDone(true); } catch (_) {}
                }
            }
            return changed;
        }

        Object.assign(exports, {
            lsGet,
            lsSet,
            readGmOrLs,
            getSiteKey,
            SITE_UI_DEFAULTS,
            SITE_ONLY_KEYS,
            SITE_KEYS,
            SITE_LAYOUT_FORMATS,
            SITE_LAYOUT_POSITIONS,
            gmSave,
            hydrateSettingsFromGmAsync,
            saveSetting,
            saveModelSetting,
            loadModelSettings,
            MODEL_ONLY_KEYS,
            loadSettings,
            CONFIG_SECTIONS,
            getAllConfigSectionIds,
            expandSelectedSections,
            filterConfigBySections,
            getAvailableSectionsForConfig,
            readSavedModelSetting,
            readSiteLayout,
            exportConfigPayload,
            parseImportedConfig,
            diffImportedConfig,
            applyImportedConfig
        });
    });

})();
