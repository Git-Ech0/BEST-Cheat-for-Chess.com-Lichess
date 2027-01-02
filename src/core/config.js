const { state, settings } = require("./state.js");
const getCgInitData = (...args) => require("../chess/chessground-adapter.js").getCgInitData(...args);
const getCgGameProxy = (...args) => require("../chess/chessground-adapter.js").getCgGameProxy(...args);
const getCcVarBoardEl = (...args) => require("../chess/cc-variants-adapter.js").getCcVarBoardEl(...args);
const getCcVarGameProxy = (...args) => require("../chess/cc-variants-adapter.js").getCcVarGameProxy(...args);
const isCcVarBoardFlipped = (...args) => require("../chess/cc-variants-adapter.js").isCcVarBoardFlipped(...args);
const detectCcVarDomVariant = (...args) => require("../chess/cc-variants-adapter.js").detectCcVarDomVariant(...args);
const getWcBoardEl = (...args) => require("../chess/worldchess-adapter.js").getWcBoardEl(...args);
const getWcGameProxy = (...args) => require("../chess/worldchess-adapter.js").getWcGameProxy(...args);
const isWorldChessBoardFlipped = (...args) => require("../chess/worldchess-adapter.js").isWorldChessBoardFlipped(...args);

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
