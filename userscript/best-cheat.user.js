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
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@3951c7e726b541c5f20e103682eef04b17973738/dist/01-core.js#sha256=36tcfXmuW99+NmX1Ged3+J2WzU4taIcDNjuM16iUxvY=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@3951c7e726b541c5f20e103682eef04b17973738/dist/02-hooks.js#sha256=wcOvKWIx40ncQn6RcR6wbYpCQ/AUlhstg7cH3A02c0c=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@3951c7e726b541c5f20e103682eef04b17973738/dist/03-i18n.js#sha256=ZHBwkNZgY48iqG1IGjiLmq+QlFn3hwGgW5w08Z3nfuQ=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@3951c7e726b541c5f20e103682eef04b17973738/dist/04-chess.js#sha256=REvtU1wa6EfVqbR66jU1Ro03UCUWNF2NpBUz3G3r8DA=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@3951c7e726b541c5f20e103682eef04b17973738/dist/05-features.js#sha256=x0Y57yVV7PxpxXhJ30O98BwVLoFBxJMHonlOuwzoJPI=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@3951c7e726b541c5f20e103682eef04b17973738/dist/06-openings.js#sha256=MSKOsihE+4R+Ixthn9x3HLtSpJFvM3T2oEyFB1RhMe0=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@3951c7e726b541c5f20e103682eef04b17973738/dist/07-visuals.js#sha256=JZ2yfEpzOdvOj39oLihFkg7OMD4iCgIESZQzW5Zgbvw=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@3951c7e726b541c5f20e103682eef04b17973738/dist/08-engines.js#sha256=qoblkjOM66M9oHwl8Y76OE2N/8k9NtT+6jBZyIuP24Q=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@3951c7e726b541c5f20e103682eef04b17973738/dist/09-analysis.js#sha256=I80blTNOrwtpdIkXxpu08/7nICTsSFBYavxwcm6HupQ=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@3951c7e726b541c5f20e103682eef04b17973738/dist/10-puzzles-automation.js#sha256=Xp7FGM6gIxwoIBIFFNOwDhnp2+uad07JgkwS7ysP060=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@3951c7e726b541c5f20e103682eef04b17973738/dist/11-ui.js#sha256=opKj6D8+nshmeIc0SLIZi8Wp2/Bf4JHrh977Jx28YFY=
// @require       https://cdn.jsdelivr.net/gh/Git-Ech0/BEST-Cheat-for-Chess.com-Lichess@3951c7e726b541c5f20e103682eef04b17973738/dist/12-main.js#sha256=YqAjOCWq5Bfb4ilUCQoVZGew87SMgfPvXUm+WJ4NDxQ=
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
