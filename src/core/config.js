const { state, settings } = require("./state.js");
const getCgInitData = (...args) => require("../chess/chessground-adapter.js").getCgInitData(...args);
const getCgGameProxy = (...args) => require("../chess/chessground-adapter.js").getCgGameProxy(...args);

// --- CONFIGURATION ---
const CONFIG = {
    BOARD_SEL: ".round__app__board cg-container, .round__app__board cg-board, .puzzle__board cg-container, .puzzle__board cg-board, .puz-board cg-container, .puz-board cg-board, .storm__board cg-container, .storm__board cg-board, .racer__board cg-container, .racer__board cg-board, cg-board, chess-board, wc-chess-board, #board, .board",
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

function isCgSite() {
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
    const p = getNormalizedPath();
    if (isPuzzlePage()) return true;
    if (location.hostname.includes("lichess.org")) {
        if (p === "/") return true;
        if (/^\/(analysis|editor|study|practice|learn|coordinates|training\/(themes|dashboard)|storm\/dashboard|tv|watch|broadcast|forum|inbox|team|player|account)(\/|$)/.test(p)) return false;
        return Boolean(document.querySelector(".round__app__board cg-board, main.round cg-board"));
    }
    if (p === "/" || /^\/(analysis|practice|endgames|drills|solo-chess|lessons|vision|classroom|explorer|home|stats|settings|messages|friends|clubs|watch|tv|news|articles|forum|events|courses|terms|members|play\/online\/(tournaments|watch)|puzzles\/(leaderboard|stats|history))(\/|$)/.test(p)) return false;
    return /^\/(play|game|live|challenge)(\/|$)/.test(p) || Boolean(document.querySelector("chess-board, wc-chess-board"));
}

function getActiveDepth() { return isPuzzlePage() ? Math.max(18, parseInt(settings.pzDepth, 10) || 18) : settings.depth; }
function isAutoRunOn() { return isPuzzlePage() ? true : Boolean(settings.autoRun); }
function isAutoMoveOn() { return isPuzzlePage() ? Boolean(settings.pzAutoMove) : Boolean(settings.autoMove); }
function isSimMouseOn() { return !isPuzzlePage() && isAutoMoveOn() && Boolean(settings.simulateMouse); }
function shouldLeadSimMouse() { return isSimMouseOn() && !isMobileDevice() && !document.hidden; }
function isHumanModeActive() { return !isPuzzlePage() && Boolean(settings.humanMode); }
function isSilentOn() { return Boolean(settings.streamerMode && settings.streamerHideOverlays); }
function isEvalBarOn() { return isPuzzlePage() ? false : Boolean(settings.showEvalBar); }
function getMoveKeybind() { return isPuzzlePage() ? (settings.pzMoveKeybind || "None") : (settings.moveKeybind || "None"); }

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

function getActiveGame() {
    if (isCgSite()) return getCgGameProxy();
    const cur = unwrapBoardEl(state.board);
    if (state.board?.isConnected && (cur?.game || state.board.game)) return cur?.game || state.board.game;
    const cb = document.querySelector("chess-board#board-primary, wc-chess-board#board-primary, chess-board, wc-chess-board");
    const rawCb = unwrapBoardEl(cb);
    return rawCb?.game || cb?.game || null;
}


function isBoardFlipped(boardEl) {
    const b = boardEl || state.board;
    if (b?.classList?.contains("flipped")) return true;
    const cgWrap = b?.closest?.(".cg-wrap") || (isCgSite() ? document.querySelector(".round__app__board .cg-wrap, .puzzle__board .cg-wrap, .puz-board .cg-wrap, .storm__board .cg-wrap, .racer__board .cg-wrap, .cg-wrap") : null);
    if (cgWrap?.classList?.contains("orientation-black")) return true;
    if (cgWrap?.classList?.contains("orientation-white")) return false;
    if (isCgSite()) return false;
    if (!b) return false;
    const g = getActiveGame();
    if (g?.getPlayingAs) {
        const pa = g.getPlayingAs();
        if (pa === "b" || pa === 2 || pa === "black") return true;
    }
    return false;
}

function positionSquareEl(el, alg, boardEl) {
    if (!isCgSite() || !el || !alg || alg.length < 2) return;
    const flipped = isBoardFlipped(boardEl);
    const file = alg.charCodeAt(0) - 97;
    const rank = parseInt(alg[1], 10) - 1;
    el.style.left = ((flipped ? (7 - file) : file) * 12.5) + "%";
    el.style.top = ((flipped ? rank : (7 - rank)) * 12.5) + "%";
}

Object.assign(exports, {
    CONFIG,
    _pageWin,
    _sfDbgThrottleMap,
    sfDbg,
    sfDbgThrottle,
    getScriptVersion,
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
    isSilentOn,
    isEvalBarOn,
    getMoveKeybind,
    unwrapBoardEl,
    isVisibleDomEl,
    getActiveGame,
    isBoardFlipped,
    positionSquareEl
});
