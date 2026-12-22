// ==UserScript==
// @name          BEST Cheat for Chess.com & Lichess (NEW Stockfish 19, Maia-3 & Humanization)
// @namespace     http://tampermonkey.net/
// @version       17.8.3-dev
// @description   Live loader for bugtesters — always fetches the newest dist/ chunks directly from GitHub main on every refresh (no Greasy Fork locks, commit-SHA pins, or SRI blocks).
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
// @run-at        document-start
// @downloadURL   https://raw.githubusercontent.com/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess/main/userscript/best-cheat.dev.user.js
// @updateURL     https://raw.githubusercontent.com/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess/main/userscript/best-cheat.dev.user.js
// ==/UserScript==

(function () {
    "use strict";

    const REPO = "Git-Ech0/BEST-Cheat-for-Chess.com-Lichess";
    const BRANCH = "main";
    const CHUNKS = [
        "01-core.js",
        "02-hooks.js",
        "03-i18n.js",
        "04-chess.js",
        "05-features.js",
        "06-openings.js",
        "07-visuals.js",
        "08-engines.js",
        "09-analysis.js",
        "10-puzzles-automation.js",
        "11-ui.js",
        "12-main.js"
    ];
    const BUST = Date.now();

    const fetchText = (url) => new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
            method: "GET",
            url,
            nocache: true,
            onload: (res) => {
                if (res.status >= 200 && res.status < 300 && res.responseText) {
                    resolve(res.responseText);
                } else {
                    reject(new Error(`HTTP ${res.status} for ${url}`));
                }
            },
            onerror: (err) => reject(new Error(`Network error for ${url}: ${err?.error || err || "unknown"}`)),
            ontimeout: () => reject(new Error(`Timeout for ${url}`))
        });
    });

    const loadChunk = async (file) => {
        const rawUrl = `https://raw.githubusercontent.com/${REPO}/${BRANCH}/dist/${file}?t=${BUST}`;
        const cdnUrl = `https://cdn.jsdelivr.net/gh/${REPO}@${BRANCH}/dist/${file}?t=${BUST}`;
        try {
            return await fetchText(rawUrl);
        } catch (rawErr) {
            console.warn(`[BestChess LIVE] raw fetch failed for ${file}, falling back to jsDelivr:`, rawErr.message);
            return await fetchText(cdnUrl);
        }
    };

    const runChunk = (code) => {
        const fn = new Function(
            "GM_getResourceText",
            "GM_getValue",
            "GM_setValue",
            "GM_xmlhttpRequest",
            "GM_info",
            "GM",
            "unsafeWindow",
            code
        );
        fn(
            typeof GM_getResourceText === "function" ? GM_getResourceText : undefined,
            typeof GM_getValue === "function" ? GM_getValue : undefined,
            typeof GM_setValue === "function" ? GM_setValue : undefined,
            typeof GM_xmlhttpRequest === "function" ? GM_xmlhttpRequest : undefined,
            typeof GM_info !== "undefined" ? GM_info : undefined,
            typeof GM !== "undefined" ? GM : undefined,
            typeof unsafeWindow !== "undefined" ? unsafeWindow : window
        );
    };

    Promise.all(CHUNKS.map(loadChunk))
        .then((sources) => {
            for (const code of sources) runChunk(code);
            const reg = (typeof globalThis !== "undefined" ? globalThis : window).__BEST_CHESS_MODULES__;
            if (!reg) {
                console.error("[BestChess LIVE] Module registry missing after loading chunks.");
                return;
            }
            reg.require("main/bootstrap.js").boot();
        })
        .catch((err) => {
            console.error("[BestChess LIVE] Failed to load latest GitHub main build:", err);
        });
})();