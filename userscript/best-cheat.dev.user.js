// ==UserScript==
// @name          BEST Cheat for Chess.com & Lichess [DEV Hot-Reload]
// @namespace     http://tampermonkey.net/
// @version       17.6.8-dev
// @description   Local development loader for BEST Cheat for Chess.com & Lichess. Run `npm run dev` and refresh to load live edits from 127.0.0.1:8787.
// @author        Ech0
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
// @connect       127.0.0.1
// @connect       localhost
// @connect       github.com
// @connect       release-assets.githubusercontent.com
// @connect       objects.githubusercontent.com
// @connect       esm.sh
// @connect       huggingface.co
// @connect       hf.co
// @connect       *
// @grant         GM_getResourceText
// @grant         GM_getValue
// @grant         GM_setValue
// @grant         GM_xmlhttpRequest
// @grant         unsafeWindow
// @resource      stockfish.js https://unpkg.com/stockfish@19.0.1/bin/stockfish-19-lite-single.js
// @require       http://127.0.0.1:8787/dist/01-core.js
// @require       http://127.0.0.1:8787/dist/02-hooks.js
// @run-at        document-start
// ==/UserScript==

(function () {
    "use strict";
    const DEV_URL = `http://127.0.0.1:8787/dev-bundle.js?t=${Date.now()}`;
    GM_xmlhttpRequest({
        method: "GET",
        url: DEV_URL,
        onload: (res) => {
            if (res.status < 200 || res.status >= 300 || !res.responseText) {
                console.error("[BestChess DEV] Failed to load dev bundle:", res.status, DEV_URL);
                return;
            }
            try {
                const run = new Function(
                    "GM_getResourceText",
                    "GM_getValue",
                    "GM_setValue",
                    "GM_xmlhttpRequest",
                    "GM_info",
                    "GM",
                    "unsafeWindow",
                    res.responseText
                );
                run(
                    typeof GM_getResourceText === "function" ? GM_getResourceText : undefined,
                    typeof GM_getValue === "function" ? GM_getValue : undefined,
                    typeof GM_setValue === "function" ? GM_setValue : undefined,
                    typeof GM_xmlhttpRequest === "function" ? GM_xmlhttpRequest : undefined,
                    typeof GM_info !== "undefined" ? GM_info : undefined,
                    typeof GM !== "undefined" ? GM : undefined,
                    typeof unsafeWindow !== "undefined" ? unsafeWindow : window
                );
            } catch (err) {
                console.error("[BestChess DEV] Runtime error:", err);
            }
        },
        onerror: (err) => {
            console.error("[BestChess DEV] Cannot reach http://127.0.0.1:8787 — is `npm run dev` running?", err);
        }
    });
})();
