// ==UserScript==
// @name          BEST Cheat for Chess.com & Lichess (NEW Stockfish 19, Maia-3 & Humanization)
// @namespace     http://tampermonkey.net/
// @version       19.5.5-dev
// @description   Live loader for bugtesters — works across all browsers/managers (MV2/MV3 & strict CSP via @require from main, plus live refresh on every reload when eval is allowed).
// @author        Ech0
// @copyright     2026, Ech0
// @license       All Rights Reserved
// @match         https://www.chess.com/*
// @match         https://lichess.org/*
// @match         https://worldchess.com/*
// @match         https://*.worldchess.com/*
// @match         https://*.pleasedontblockchess.com/*
// @match         https://*.justdoinghomework.com/*
// @match         https://*.superhardalgebraproblems.com/*
// @match         https://*.schoolschoolschool.com/*
// @match         https://*.c4355.com/*
// @match         https://*.plansformyfuture.com/*
// @match         https://*.schoolnetworkadminsarethebest.com/*
// @match         https://*.chezz.xyz/*
// @connect       chess-api.com
// @connect       stockfish.online
// @connect       chessvox.com
// @connect       tablebase.lichess.ovh
// @connect       tests.stockfishchess.org
// @connect       unpkg.com
// @connect       cdnjs.cloudflare.com
// @connect       cdn.jsdelivr.net
// @connect       fastly.jsdelivr.net
// @connect       gcore.jsdelivr.net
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
// @grant         GM.getResourceText
// @grant         GM.getValue
// @grant         GM.setValue
// @grant         GM.xmlHttpRequest
// @grant         unsafeWindow
// @resource      stockfish.js https://unpkg.com/stockfish@19.0.1/bin/stockfish-19-lite-single.js
// @require       https://raw.githubusercontent.com/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess/main/dist/01-core.js
// @require       https://raw.githubusercontent.com/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess/main/dist/02-hooks.js
// @require       https://raw.githubusercontent.com/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess/main/dist/03-i18n.js
// @require       https://raw.githubusercontent.com/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess/main/dist/04-chess.js
// @require       https://raw.githubusercontent.com/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess/main/dist/05-features.js
// @require       https://raw.githubusercontent.com/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess/main/dist/06-openings.js
// @require       https://raw.githubusercontent.com/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess/main/dist/07-visuals.js
// @require       https://raw.githubusercontent.com/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess/main/dist/08-engines.js
// @require       https://raw.githubusercontent.com/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess/main/dist/09-analysis.js
// @require       https://raw.githubusercontent.com/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess/main/dist/10-puzzles-automation.js
// @require       https://raw.githubusercontent.com/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess/main/dist/11-ui.js
// @require       https://raw.githubusercontent.com/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess/main/dist/12-main.js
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
    const getRegistry = () =>
        (typeof globalThis !== "undefined" ? globalThis.__BEST_CHESS_MODULES__ : undefined) ||
        (typeof window !== "undefined" ? window.__BEST_CHESS_MODULES__ : undefined);

    let booted = false;
    const bootRegistry = (label) => {
        if (booted) return;
        const reg = getRegistry();
        if (!reg) {
            console.error("[BestChess LIVE] Module registry missing; cannot boot.");
            return;
        }
        booted = true;
        try {
            reg.require("main/bootstrap.js").boot();
        } catch (err) {
            console.error(`[BestChess LIVE] Bootstrap error (${label}):`, err);
        }
    };

    const fetchText = (url) => new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
            method: "GET",
            url,
            nocache: true,
            timeout: 12000,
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

    const canEvalInSandbox = () => {
        try {
            return eval("1") === 1;
        } catch (_) {
            return false;
        }
    };

    const checkForRemoteUpdate = () => {
        fetchText(`https://raw.githubusercontent.com/${REPO}/${BRANCH}/package.json?t=${BUST}`)
            .then((txt) => {
                const remoteVer = JSON.parse(txt)?.version;
                const reg = getRegistry();
                const localVer = reg?.has?.("core/config.js") ? reg.require("core/config.js").getScriptVersion?.() : "";
                if (remoteVer && localVer && remoteVer !== String(localVer).replace(/^v/i, "")) {
                    console.info(`[BestChess LIVE] Newer GitHub main build v${remoteVer} is available (loaded v${localVer}). Run "Check for userscript updates" to refresh @require chunks under strict CSP.`);
                }
            })
            .catch(() => {});
    };

    const hotSwapAllowed = (id) =>
        id !== "core/runtime.js" &&
        id !== "core/state.js" &&
        !id.startsWith("hooks/");

    const preloadedReg = getRegistry();
    if (!canEvalInSandbox()) {
        if (preloadedReg) {
            bootRegistry("@require");
            checkForRemoteUpdate();
        } else {
            console.error("[BestChess LIVE] Strict CSP blocks eval() and @require chunks did not load. Reinstall best-cheat.dev.user.js with intact @require headers.");
        }
        return;
    }

    Promise.all(CHUNKS.map(loadChunk))
        .then((sources) => {
            const existing = getRegistry();
            if (existing?.cache) {
                for (const id of Object.keys(existing.cache)) {
                    if (hotSwapAllowed(id)) delete existing.cache[id];
                }
            }
            for (let i = 0; i < sources.length; i++) {
                eval(`${sources[i]}\n//# sourceURL=bestchess-${CHUNKS[i]}`);
            }
            bootRegistry("live");
        })
        .catch((err) => {
            if (getRegistry()) {
                console.warn("[BestChess LIVE] Live fetch/eval failed, booting @require chunks instead:", err?.message || err);
                bootRegistry("@require-fallback");
            } else {
                console.error("[BestChess LIVE] Failed to load latest GitHub main build:", err);
            }
        });
})();