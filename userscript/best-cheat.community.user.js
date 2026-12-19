// ==UserScript==
// @name          BEST Cheat for Chess.com & Lichess (NEW Stockfish 19, Maia-3 & Humanization) — Community Stability Patch
// @namespace     http://tampermonkey.net/
// @version       17.6.3.1
// @description   Community stability patch based on Ech0's v17.6.3 release; original author attribution retained.
// @author        Ech0
// @copyright     2026, Ech0
// @license       All Rights Reserved
// @match         https://www.chess.com/play
// @match         https://www.chess.com/play/*
// @match         https://www.chess.com/game/*
// @match         https://www.chess.com/analysis
// @match         https://www.chess.com/analysis/*
// @match         https://www.chess.com/puzzles
// @match         https://www.chess.com/puzzles/*
// @match         https://www.chess.com/daily-chess-puzzle
// @match         https://www.chess.com/daily-chess-puzzle/*
// @match         https://www.chess.com/daily
// @match         https://www.chess.com/daily/*
// @match         https://lichess.org/*
// @connect       chess-api.com
// @connect       stockfish.online
// @connect       chessvox.com
// @connect       tablebase.lichess.ovh
// @connect       unpkg.com
// @connect       cdnjs.cloudflare.com
// @connect       cdn.jsdelivr.net
// @connect       raw.githubusercontent.com
// @connect       github.com
// @connect       release-assets.githubusercontent.com
// @connect       objects.githubusercontent.com
// @connect       esm.sh
// @connect       huggingface.co
// @connect       hf.co
// @connect       cdn-lfs.hf.co
// @connect       us.aws.cdn.hf.co
// @connect       explorer.lichess.ovh
// @connect       api.chess.com
// @connect       api.audius.co
// @connect       discoveryprovider.audius.co
// @connect       api.openverse.org
// @connect       archive.org
// @connect       de1.api.radio-browser.info
// @connect       fi1.api.radio-browser.info
// @connect       at1.api.radio-browser.info
// @connect       all.api.radio-browser.info
// @connect       www.youtube.com
// @connect       api.invidious.io
// @connect       127.0.0.1
// @connect       localhost
// @connect       *
// @grant         GM_getResourceText
// @grant         GM_getValue
// @grant         GM_setValue
// @grant         GM_xmlhttpRequest
// @grant         unsafeWindow
// @resource      stockfish.js https://unpkg.com/stockfish@19.0.1/bin/stockfish-19-lite-single.js
// @require       https://cdn.jsdelivr.net/gh/Yiannismtx/BEST-Cheat-for-Chess.com-Lichess@ad7ebfce1e506ca649cc52aeb734443a447b9a9a/dist/01-core.js
// @require       https://cdn.jsdelivr.net/gh/Yiannismtx/BEST-Cheat-for-Chess.com-Lichess@ad7ebfce1e506ca649cc52aeb734443a447b9a9a/dist/02-hooks.js
// @require       https://cdn.jsdelivr.net/gh/Yiannismtx/BEST-Cheat-for-Chess.com-Lichess@ad7ebfce1e506ca649cc52aeb734443a447b9a9a/dist/03-i18n.js
// @require       https://cdn.jsdelivr.net/gh/Yiannismtx/BEST-Cheat-for-Chess.com-Lichess@ad7ebfce1e506ca649cc52aeb734443a447b9a9a/dist/04-chess.js
// @require       https://cdn.jsdelivr.net/gh/Yiannismtx/BEST-Cheat-for-Chess.com-Lichess@ad7ebfce1e506ca649cc52aeb734443a447b9a9a/dist/05-features.js
// @require       https://cdn.jsdelivr.net/gh/Yiannismtx/BEST-Cheat-for-Chess.com-Lichess@ad7ebfce1e506ca649cc52aeb734443a447b9a9a/dist/06-openings.js
// @require       https://cdn.jsdelivr.net/gh/Yiannismtx/BEST-Cheat-for-Chess.com-Lichess@ad7ebfce1e506ca649cc52aeb734443a447b9a9a/dist/07-visuals.js
// @require       https://cdn.jsdelivr.net/gh/Yiannismtx/BEST-Cheat-for-Chess.com-Lichess@ad7ebfce1e506ca649cc52aeb734443a447b9a9a/dist/08-engines.js
// @require       https://cdn.jsdelivr.net/gh/Yiannismtx/BEST-Cheat-for-Chess.com-Lichess@ad7ebfce1e506ca649cc52aeb734443a447b9a9a/dist/09-analysis.js
// @require       https://cdn.jsdelivr.net/gh/Yiannismtx/BEST-Cheat-for-Chess.com-Lichess@ad7ebfce1e506ca649cc52aeb734443a447b9a9a/dist/10-puzzles-automation.js
// @require       https://cdn.jsdelivr.net/gh/Yiannismtx/BEST-Cheat-for-Chess.com-Lichess@ad7ebfce1e506ca649cc52aeb734443a447b9a9a/dist/11-ui.js
// @require       https://cdn.jsdelivr.net/gh/Yiannismtx/BEST-Cheat-for-Chess.com-Lichess@ad7ebfce1e506ca649cc52aeb734443a447b9a9a/dist/12-main.js
// @antifeature   tracking Counts total live active users via a lightweight WebSocket (1-byte "p" keepalive ping every 10m only; zero usernames, cookies, IP logs, or game data sent or stored). Live graph: https://ech0.greasyfork.workers.dev
// @run-at        document-start
// @downloadURL none
// @updateURL none
// ==/UserScript==

(function () {
    "use strict";

    // Community stability patch. Original version-pinned modules remain unchanged.
    function installStabilityPatch(reg) {
        if (reg.__stabilityPatch17631) return;
        const originalRequire = reg.require;
        reg.require = function (id) {
            try {
                return originalRequire.call(this, id);
            } catch (error) {
                // A failed factory must not expose a half-initialized exports object.
                delete this.cache[id];
                throw error;
            }
        };

        function patchExports(id, patch) {
            if (!reg.has(id)) throw new Error("Missing required module: " + id);
            if (reg.cache[id]) {
                patch(reg.cache[id].exports);
                return;
            }
            const factory = reg.defs[id];
            reg.defs[id] = function (module, exports, require) {
                factory(module, exports, require);
                patch(module.exports);
            };
        }

        patchExports("core/state.js", ({ DEFAULT_SETTINGS, settings }) => {
            for (const key of ["openingToggles", "customGrades", "hiddenPanelItems"]) {
                if (settings[key] === DEFAULT_SETTINGS[key]) {
                    settings[key] = { ...DEFAULT_SETTINGS[key] };
                }
            }
        });

        patchExports("core/storage.js", (storage) => {
            const { settings, state, DEFAULT_SETTINGS } = reg.require("core/state.js");
            const { LOCAL_ENGINES, getEngineById } = reg.require("engines/registry.js");
            const { hexToRgb, rgbToHsl } = reg.require("core/colors.js");
            const validModels = new Set(LOCAL_ENGINES.map(engine => engine.id));
            const languages = new Set(["en", "es", "fr", "de", "pt", "ru", "zh", "hi", "ar", "tr", "vi"]);
            const layouts = new Set(["single", "double", "tabs"]);
            const originalLoadModel = storage.loadModelSettings;
            const originalLoad = storage.loadSettings;
            const originalSave = storage.saveSetting;
            const modelId = id => validModels.has(id) ? id : DEFAULT_SETTINGS.localModelId;
            const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
            const normalize = (key, value) => {
                if (key === "localModelId") return modelId(value);
                if (key === "language") return languages.has(value) ? value : DEFAULT_SETTINGS.language;
                if (key === "panelLayout") return layouts.has(value) ? value : DEFAULT_SETTINGS.panelLayout;
                if (key === "highlightColor") {
                    return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)
                        ? value : DEFAULT_SETTINGS.highlightColor;
                }
                if (["openingToggles", "customGrades", "hiddenPanelItems"].includes(key)) {
                    return isRecord(value) ? { ...value } : { ...DEFAULT_SETTINGS[key] };
                }
                return value;
            };
            const normalizeModelNumbers = (id) => {
                const defaults = getEngineById(id).defaults;
                const limits = [
                    ["localHashMB", "hashMB", 64, 1, 2048],
                    ["localMoveOverhead", "moveOverhead", 100, 0, 5000],
                    ["localSkillLevel", "skillLevel", 20, 0, 20],
                    ["localElo", "elo", 3190, 1320, 3190],
                    ["localMinThinkTime", "minThinkTime", 20, 0, 5000],
                    ["localMaiaElo", "maiaElo", 1500, 600, 2600],
                    ["localMaiaTemp", "maiaTemp", 0, 0, 1.5],
                    ["localMaiaTopP", "maiaTopP", 0.95, 0.1, 1]
                ];
                for (const [key, defaultKey, fallback, min, max] of limits) {
                    const value = Number(settings[key]);
                    const safe = Number.isFinite(value)
                        ? Math.max(min, Math.min(max, value))
                        : (defaults[defaultKey] ?? fallback);
                    settings[key] = safe;
                }
            };
            storage.saveSetting = function (key, value) {
                return originalSave(key, normalize(key, value));
            };
            storage.loadModelSettings = function (id) {
                const validId = modelId(id || settings.localModelId);
                originalLoadModel(validId);
                normalizeModelNumbers(validId);
            };
            storage.loadSettings = function () {
                originalLoad();
                const previousModel = settings.localModelId;
                for (const key of ["localModelId", "language", "panelLayout", "highlightColor",
                    "openingToggles", "customGrades", "hiddenPanelItems"]) {
                    const previous = settings[key];
                    const safe = normalize(key, previous);
                    settings[key] = safe;
                    // Do not write valid record values back unnecessarily.
                    if (safe !== previous && (!isRecord(previous) || !isRecord(safe))) {
                        originalSave(key, safe);
                    }
                }
                // The original load used an unknown model's storage prefix.
                // Reload from the recovered model's real prefix.
                if (previousModel !== settings.localModelId) {
                    storage.loadModelSettings(settings.localModelId);
                } else {
                    normalizeModelNumbers(settings.localModelId);
                }
                const hsl = rgbToHsl(...Object.values(hexToRgb(settings.highlightColor)));
                Object.assign(state, hsl);
            };
        });

        patchExports("i18n/index.js", (i18n) => {
            // Escaping quotes is needed because this helper is used inside
            // quoted HTML attributes, not just text nodes.
            i18n.escapeHtml = value => String(value)
                .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
                .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
        });

        reg.__stabilityPatch17631 = true;
    }

    try {
        const reg = (typeof globalThis !== "undefined" ? globalThis : window).__BEST_CHESS_MODULES__;
        if (!reg) {
            console.error("[BestChess] Module registry missing; ensure all @require modules loaded cleanly.");
            return;
        }
        installStabilityPatch(reg);
        reg.require("main/bootstrap.js").boot();
    } catch (err) {
        console.error("[BestChess] Bootstrap error:", err);
    }
})();
