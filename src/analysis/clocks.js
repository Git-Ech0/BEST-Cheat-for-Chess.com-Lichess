const { state } = require("../core/state.js");
const { isCgSite, isBoardFlipped, detectActiveVariant } = require("../core/config.js");
const { _wsState } = require("../hooks/ws-capture.js");
const { isAttackedBy, fenToBoard64 } = require("../chess/board-fen.js");
const { _cgCache, getCgInitData } = require("../chess/chessground-adapter.js");

function parseClockStrMs(txt) {
    if (!txt) return null;
    const clean = String(txt).replace(/\s+/g, "");
    const m = clean.match(/^(?:(\d+):)?(\d{1,2}):(\d{2}(?:\.\d+)?)$/) || clean.match(/(?:(\d+):)?(\d{1,2}):(\d{2}(?:\.\d+)?)/);
    if (m) {
        const hrs = m[1] ? parseInt(m[1], 10) : 0;
        const mins = parseInt(m[2], 10);
        const secs = parseFloat(m[3]);
        return Math.max(0, Math.round((hrs * 3600 + mins * 60 + secs) * 1000));
    }
    const mDec = clean.match(/^(\d{1,2}\.\d{1,2})$/) || clean.match(/(\d{1,2}\.\d{1,2})(?!\d)/);
    if (mDec) {
        return Math.max(0, Math.round(parseFloat(mDec[1]) * 1000));
    }
    return null;
}


function fenPly(fen) {
    const parts = typeof fen === "string" ? fen.split(" ") : [];
    const full = Number(parts[4]?.includes("+") ? parts[6] : parts[5]);
    return Number.isSafeInteger(full) && full >= 1 && (parts[1] === "w" || parts[1] === "b")
        ? (full - 1) * 2 + (parts[1] === "b" ? 1 : 0) : null;
}

function readRawClocks(game, fen = state.lastSeenFEN) {
    let wMs = null, bMs = null, metaIncMs = null;
    if (isCgSite()) {
        const init = getCgInitData();
        if (location.pathname === _cgCache.pathAtLoad && typeof init?.data?.clock?.increment === "number") {
            metaIncMs = Math.max(0, Math.round(init.data.clock.increment * 1000));
        }
        const wEl = document.querySelector(".rclock-white .time");
        const bEl = document.querySelector(".rclock-black .time");
        if (wEl) wMs = parseClockStrMs(wEl.textContent);
        if (bEl) bMs = parseClockStrMs(bEl.textContent);
        if ((wMs === null || bMs === null) && _wsState.liveClock) {
            const clock = _wsState.liveClock;
            const ply = fenPly(fen);
            const elapsed = performance.now() - clock.at;
            if (ply !== null && clock.ply === ply && Number.isFinite(elapsed) && elapsed >= 0 && elapsed < 60000) {
                if (wMs === null) wMs = Math.max(0, clock.wMs - (ply % 2 === 0 ? elapsed : 0));
                if (bMs === null) bMs = Math.max(0, clock.bMs - (ply % 2 === 1 ? elapsed : 0));
            }
        }
        return (wMs !== null && bMs !== null) ? { wMs, bMs, metaIncMs } : null;
    }

    if (game?._isCcVarProxy) {
        const bEl = game.getBoardEl?.() || document.querySelector(".TheBoard-layers");
        const topEl = bEl?.querySelector?.(".playerbox-top .clock-face");
        const botEl = bEl?.querySelector?.(".playerbox-bottom .clock-face");
        const topMs = topEl ? parseClockStrMs(topEl.textContent) : null;
        const botMs = botEl ? parseClockStrMs(botEl.textContent) : null;
        if (topMs !== null && botMs !== null) {
            const playingBlack = (game.getPlayingAs?.() === 2) || isBoardFlipped(bEl);
            return { wMs: playingBlack ? topMs : botMs, bMs: playingBlack ? botMs : topMs, metaIncMs: null };
        }
    }

    try {
        if (game?.clocks) {
            const c = game.clocks;
            if (typeof c[1] === "number" && typeof c[2] === "number") { wMs = c[1]; bMs = c[2]; }
            else if (typeof c.white === "number" && typeof c.black === "number") { wMs = c.white; bMs = c.black; }
        }
        const tc = game?.getTimeControl?.() || game?.timeControl;
        if (tc && typeof tc === "object") {
            const rawInc = tc.increment ?? tc.incrementSeconds ?? tc.inc;
            if (typeof rawInc === "number") metaIncMs = Math.max(0, Math.round(rawInc * 1000));
            else if (typeof tc.timeIncrement === "number") metaIncMs = Math.max(0, Math.round(tc.timeIncrement));
        } else if (typeof tc === "string" && tc.includes("+")) {
            const p = parseInt(tc.split("+")[1], 10);
            if (!Number.isNaN(p)) metaIncMs = Math.max(0, p * 1000);
        }
    } catch (_) {}

    const rawMainLayout = document.querySelector("#board-layout-main");
    const mainLayoutEl = (rawMainLayout && (rawMainLayout.id === "board-layout-main" || rawMainLayout.classList?.contains?.("board-layout-main")) && typeof rawMainLayout.querySelector === "function")
        ? rawMainLayout
        : null;
    const clockScope = mainLayoutEl || document;
    const isPartnerClock = (el) => Boolean(el?.closest?.(".bughouse-chessboard-component, #bughouse-chessboard, #board-single-sibling"));
    const wElDirect = clockScope.querySelector(".clock-white .clock-time-monospace, .clock-white, [data-cy='clock-white']");
    const bElDirect = clockScope.querySelector(".clock-black .clock-time-monospace, .clock-black, [data-cy='clock-black']");
    const domW = (wElDirect && !isPartnerClock(wElDirect)) ? parseClockStrMs(wElDirect.textContent) : null;
    const domB = (bElDirect && !isPartnerClock(bElDirect)) ? parseClockStrMs(bElDirect.textContent) : null;
    // Guard against game.clocks reporting seconds instead of milliseconds (e.g., 600 vs 600000).
    if (domW !== null && (wMs === null || (wMs > 0 && wMs < 15000 && domW >= 15000))) wMs = domW;
    if (domB !== null && (bMs === null || (bMs > 0 && bMs < 15000 && domB >= 15000))) bMs = domB;

    if (wMs === null || bMs === null) {
        const nowC = performance.now();
        const cc = state._cachedCcClockEls;
        if (cc && cc.topEl?.isConnected && cc.botEl?.isConnected && !isPartnerClock(cc.topEl) && !isPartnerClock(cc.botEl) && (nowC - cc.at) < 2000) {
            const topMs = parseClockStrMs(cc.topEl.textContent);
            const botMs = parseClockStrMs(cc.botEl.textContent);
            if (topMs !== null && botMs !== null) {
                const playingBlack = (state.playingAs === 2) || isBoardFlipped(state.board);
                wMs = playingBlack ? topMs : botMs;
                bMs = playingBlack ? botMs : topMs;
            } else {
                state._cachedCcClockEls = null;
            }
        }
        if (wMs === null || bMs === null) {
            const candidates = clockScope.querySelectorAll('.clock-component .clock-time-monospace, [class*="clock-component"] [role="timer"], #board-layout-player-top [class*="clock"], #board-layout-player-bottom [class*="clock"], .clock-top, .clock-bottom, .clock-component, .cc-clock-component, .clock-time-monospace');
            const clocks = [];
            for (const el of candidates) {
                if (isPartnerClock(el)) continue;
                const cs = getComputedStyle(el);
                if (cs.display === "none" || cs.visibility === "hidden") continue;
                const r = el.getBoundingClientRect();
                if (r.width <= 0 || r.height <= 0) continue;
                const ms = parseClockStrMs(el.textContent);
                if (ms !== null) clocks.push({ el, top: r.top, ms });
            }

            if (clocks.length >= 2) {
                clocks.sort((a, b) => a.top - b.top);
                const top = clocks[0];
                const bot = clocks[clocks.length - 1];
                if (Math.abs(bot.top - top.top) > 30) {
                    state._cachedCcClockEls = { topEl: top.el, botEl: bot.el, at: nowC };
                    const playingBlack = (state.playingAs === 2) || isBoardFlipped(state.board);
                    wMs = playingBlack ? top.ms : bot.ms;
                    bMs = playingBlack ? bot.ms : top.ms;
                }
            }
        }
    }


    return (wMs !== null && bMs !== null) ? { wMs, bMs, metaIncMs } : null;
}

function getClockTimesMs(game, fen) {
    const raw = readRawClocks(game, fen);
    if (!raw) {
        const cached = state._lastValidClocks;
        if (cached && fen && cached.fen === fen && (performance.now() - cached.at) < 60000) {
            const elapsed = Math.max(0, performance.now() - cached.at);
            const sideNow = (fen ? fen.split(" ")[1] : cached.side) || "w";
            return {
                wMs: sideNow === "w" ? Math.max(0, Math.round(cached.wMs - elapsed)) : cached.wMs,
                bMs: sideNow === "b" ? Math.max(0, Math.round(cached.bMs - elapsed)) : cached.bMs,
                incMs: cached.incMs || 0
            };
        }
        return null;
    }
    const { wMs, bMs, metaIncMs } = raw;


    const parts = fen ? fen.split(" ") : [];
    const side = parts[1] || "w";
    const moveNum = parseInt(parts[4]?.includes("+") ? parts[6] : parts[5], 10) || 1;
    const ply = (moveNum - 1) * 2 + (side === "b" ? 1 : 0);

    if (ply === 0) {
        state._detectedIncMs = 0;
        state._prevClockW = wMs;
        state._prevClockB = bMs;
        state._prevClockPly = 0;
    } else {
        if (metaIncMs === null && state._prevClockPly !== undefined && ply > state._prevClockPly) {
            const jumpW = (state._prevClockW !== null && wMs > state._prevClockW) ? (wMs - state._prevClockW) : 0;
            const jumpB = (state._prevClockB !== null && bMs > state._prevClockB) ? (bMs - state._prevClockB) : 0;
            const jump = Math.max(jumpW, jumpB);
            if (jump > 0 && jump <= 30000) {
                const snapped = Math.max(1000, Math.round(jump / 1000) * 1000);
                state._detectedIncMs = Math.max(state._detectedIncMs || 0, snapped);
            }
        }
        state._prevClockW = wMs;
        state._prevClockB = bMs;
        state._prevClockPly = ply;
    }

    const outClocks = { wMs, bMs, incMs: metaIncMs !== null ? metaIncMs : (state._detectedIncMs || 0) };
    state._lastValidClocks = { ...outClocks, at: performance.now(), side, fen };
    return outClocks;
}


function fmtClockMs(ms) {
    const s = ms / 1000;
    const m = Math.floor(s / 60);
    const rem = (s % 60).toFixed(s < 10 ? 1 : 0).padStart(s < 10 ? 4 : 2, "0");
    return `${m}:${rem}`;
}

function isValidStandardFen(fen) {
    const chkB64 = fenToBoard64(fen);
    if (!chkB64) return false;
    let wkCount = 0, bkCount = 0;
    for (let i = 0; i < 64; i++) {
        const ch = chkB64[i];
        if (ch === "K") wkCount++;
        else if (ch === "k") bkCount++;
        if ((i < 8 || i >= 56) && (ch === "p" || ch === "P")) return false;
    }
    if (wkCount !== 1 || bkCount !== 1) return false;
    const sideChk = (String(fen).trim().split(/\s+/)[1] || "w");
    const oppKChk = chkB64.indexOf(sideChk === "w" ? "k" : "K");
    if (oppKChk >= 0 && isAttackedBy(chkB64, oppKChk, sideChk === "w")) return false;
    return true;
}

function isValidVariantFen(fen, variant = null) {
    const v = variant || detectActiveVariant();
    if (!v || !v.requiresFairy) return isValidStandardFen(fen);
    const chkB64 = fenToBoard64(fen);
    if (!chkB64) return false;
    const side = (String(fen).trim().split(/\s+/)[1] || "w");
    return side === "w" || side === "b";
}

Object.assign(exports, {
    parseClockStrMs,
    readRawClocks,
    getClockTimesMs,
    fmtClockMs,
    isValidStandardFen,
    isValidVariantFen
});
