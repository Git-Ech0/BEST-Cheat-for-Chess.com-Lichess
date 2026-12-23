// ==UserScript==
// @name          BEST Cheat for Chess.com & Lichess (NEW Stockfish 19, Maia-3 & Humanization)
// @namespace     http://tampermonkey.net/
// @version       18.0.0
// @description   High-performance Chess.com & Lichess assistant with all newest and most powerful models, countless customization options, and the most advanced Chess.com/Lichess engine analysis system ever created.
// @author        Ech0
// @copyright     2026, Ech0
// @license       All Rights Reserved
// @match         https://www.chess.com/*
// @match         https://lichess.org/*
// @connect       chess-api.com
// @connect       stockfish.online
// @connect       chessvox.com
// @connect       tablebase.lichess.ovh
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
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@73909a341e79c488cafdb4f7cfe30f2761ee2e58/dist/01-core.js#sha256=KTvKrwPQPmNPLlbbRp8L7G1NkfnYQ1KOONC1gnoWo/s=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@73909a341e79c488cafdb4f7cfe30f2761ee2e58/dist/02-hooks.js#sha256=dYqAYeFlIVj5SWNTeuxyearGI045wA7drsuEWUWF54o=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@73909a341e79c488cafdb4f7cfe30f2761ee2e58/dist/03-i18n.js#sha256=wwyBP3WJCQnvoTAFFFEOwM3tVRDe17lKvJftuvsfqIk=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@73909a341e79c488cafdb4f7cfe30f2761ee2e58/dist/04-chess.js#sha256=g7b+OJK0GyCdWNrwV+X9P65m0ZvYtY/HhiguhPdu7gw=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@73909a341e79c488cafdb4f7cfe30f2761ee2e58/dist/05-features.js#sha256=ifDEbHsh4tNyUc1Tan8o4ReZ/oD0Ek0H7xTu3dgEgfg=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@73909a341e79c488cafdb4f7cfe30f2761ee2e58/dist/06-openings.js#sha256=v6oOMde0Ux/m9CAii28RR/6N6WqcLgIswi+EQ2X24/c=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@73909a341e79c488cafdb4f7cfe30f2761ee2e58/dist/07-visuals.js#sha256=iiGaDryTIYpMaPBRbYaUWCVMQFXdSUySA2sq7p+xb0k=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@73909a341e79c488cafdb4f7cfe30f2761ee2e58/dist/08-engines.js#sha256=BLkbO/l8NtCzypk/9rJufyPJPcEfa6Vx4yPJvgptqto=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@73909a341e79c488cafdb4f7cfe30f2761ee2e58/dist/09-analysis.js#sha256=gCk5lPnHddOnnRN6/i/WI+/sgYuXhPwyUTt+rRQBsvQ=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@73909a341e79c488cafdb4f7cfe30f2761ee2e58/dist/10-puzzles-automation.js#sha256=4rw/TvmrKcDMzbcDAijJaBBCN5jSSZvKnwO57jiODIE=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@73909a341e79c488cafdb4f7cfe30f2761ee2e58/dist/11-ui.js#sha256=RvQGK1oQ7s21K8X5TTW6Bzh6MJ3tbX8r8b6iIWiXV50=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@73909a341e79c488cafdb4f7cfe30f2761ee2e58/dist/12-main.js#sha256=Jxi5B52gBlI6/8At4ta3mbk1IhQjcMkABHGpG+6oSIU=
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
