// ==UserScript==
// @name          BEST Cheat for Chess.com & Lichess (NEW Stockfish 19, Maia-3 & Humanization)
// @namespace     http://tampermonkey.net/
// @version       19.5.5
// @description   High-performance Chess.com & Lichess assistant with all newest and most powerful models, countless customization options, and the most advanced Chess.com/Lichess engine analysis system ever created.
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
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@1ad65555125aa2a034d6326305add3e5d05322f5/dist/01-core.js#sha256=v7ZEIFbKtSyX46zUsnckMZvl3UL8yfu/dc4mEEyzvI4=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@1ad65555125aa2a034d6326305add3e5d05322f5/dist/02-hooks.js#sha256=ot0FKvXObjxqDRuypa9SmgJiY91NZY1ZpQ7G/Uox9KI=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@1ad65555125aa2a034d6326305add3e5d05322f5/dist/03-i18n.js#sha256=qGlZ4d/od2mMYml9vjcSsahXR6y71gobhn9wsPYwC8E=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@1ad65555125aa2a034d6326305add3e5d05322f5/dist/04-chess.js#sha256=9cfLF3HASbGjrl+INy+q4uwp82KlSR8CTXbZNoCWSo0=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@1ad65555125aa2a034d6326305add3e5d05322f5/dist/05-features.js#sha256=rI84+izJEOlrDIWV5z0+5YFkIO6sz5ex5Yx9NoDcdVw=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@1ad65555125aa2a034d6326305add3e5d05322f5/dist/06-openings.js#sha256=nnBQcEVBhuCT/vMeCfYeIzRw2Zq6dIunxOTXQ+T0TO4=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@1ad65555125aa2a034d6326305add3e5d05322f5/dist/07-visuals.js#sha256=sm7h8q5HCazNI7N+LM2dk7NpBmSOlCTcsfEzst5fm9g=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@1ad65555125aa2a034d6326305add3e5d05322f5/dist/08-engines.js#sha256=QGBqii5hQOyYgzcuTlvgEIrEO70+fBgZYilAwLSJa7o=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@1ad65555125aa2a034d6326305add3e5d05322f5/dist/09-analysis.js#sha256=WQ4exn32UcjGWgUMHQ1B0PFGL0doe+tRmwHel8wwQlU=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@1ad65555125aa2a034d6326305add3e5d05322f5/dist/10-puzzles-automation.js#sha256=xmJkzJNur2aBMI3Vm4O5I5j3ZRi7TgZrQUMjJkgBIec=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@1ad65555125aa2a034d6326305add3e5d05322f5/dist/11-ui.js#sha256=thyD5eJ24igXeDjAJyBQ3NhIGknOzGvdf6usiMOJfCw=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@1ad65555125aa2a034d6326305add3e5d05322f5/dist/12-main.js#sha256=92EOqlJaferGi9QaBURbACAMHZcz8GUiXB3ER1orD18=
// @antifeature   tracking Counts total live active users via a lightweight WebSocket (1-byte "p" keepalive ping every 10m only; zero usernames, cookies, IP logs, or game data sent or stored). Live graph: https://ech0.greasyfork.workers.dev
// @run-at        document-start
// @downloadURL https://update.greasyfork.org/scripts/557044/BEST%20Cheat%20for%20Chesscom%20%20Lichess%20%28NEW%20Stockfish%2019%2C%20Maia-3%20%20Humanization%29.user.js
// @updateURL https://update.greasyfork.org/scripts/557044/BEST%20Cheat%20for%20Chesscom%20%20Lichess%20%28NEW%20Stockfish%2019%2C%20Maia-3%20%20Humanization%29.meta.js
// ==/UserScript==

(function () {
    "use strict";
    try {
        const reg = (typeof globalThis !== "undefined" ? globalThis : window).__BEST_CHESS_MODULES__;
        if (!reg) {
            console.error("[BestChess] Module registry missing; ensure all @require modules loaded cleanly.");
            return;
        }
        reg.require("main/bootstrap.js").boot();
    } catch (err) {
        console.error("[BestChess] Bootstrap error:", err);
    }
})();
