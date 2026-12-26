const { state, settings } = require("./state.js");
const getCgInitData = (...args) => require("../chess/chessground-adapter.js").getCgInitData(...args);
const getCgGameProxy = (...args) => require("../chess/chessground-adapter.js").getCgGameProxy(...args);
const getCcVarBoardEl = (...args) => require("../chess/cc-variants-adapter.js").getCcVarBoardEl(...args);
const getCcVarGameProxy = (...args) => require("../chess/cc-variants-adapter.js").getCcVarGameProxy(...args);
const isCcVarBoardFlipped = (...args) => require("../chess/cc-variants-adapter.js").isCcVarBoardFlipped(...args);
const detectCcVarDomVariant = (...args) => require("../chess/cc-variants-adapter.js").detectCcVarDomVariant(...args);

// --- CONFIGURATION ---
const CONFIG = {
    BOARD_SEL: ".round__app__board cg-container, .round__app__board cg-board, .puzzle__board cg-container, .puzzle__board cg-board, .puz-board cg-container, .puz-board cg-board, .storm__board cg-container, .storm__board cg-board, .racer__board cg-container, .racer__board cg-board, cg-board, chess-board, wc-chess-board, [data-board-layers].TheBoard-layers, .TheBoard-layers, #board, .board",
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
function isSimMouseOn() { return !isPuzzlePage() && !isFairyVariantContext() && isAutoMoveOn() && Boolean(settings.simulateMouse); }
function shouldLeadSimMouse() { return isSimMouseOn() && !isMobileDevice() && !document.hidden; }
function isHumanModeActive() { return !isPuzzlePage() && !isFairyVariantContext() && Boolean(settings.humanMode); }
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

function getActiveGame() {
    if (isCgSite()) return getCgGameProxy();
    const cur = unwrapBoardEl(state.board);
    if (state.board?.isConnected && (cur?.game || state.board.game)) return cur?.game || state.board.game;
    const cb = document.querySelector("chess-board#board-primary, wc-chess-board#board-primary, chess-board, wc-chess-board");
    const rawCb = unwrapBoardEl(cb);
    if (rawCb?.game || cb?.game) return rawCb?.game || cb?.game;
    if (getCcVarBoardEl()) return getCcVarGameProxy();
    return null;
}


function isBoardFlipped(boardEl) {
    const b = boardEl || state.board;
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
    if (!isCgSite() || !el || !alg || alg.length < 2) return;
    const flipped = isBoardFlipped(boardEl);
    const file = alg.charCodeAt(0) - 97;
    const rank = parseInt(alg[1], 10) - 1;
    el.style.left = ((flipped ? (7 - file) : file) * 12.5) + "%";
    el.style.top = ((flipped ? rank : (7 - rank)) * 12.5) + "%";
}

const _VARIANT_INFO_MAP = {
    chess:         { key: "chess",         uciVariant: "chess",         isChess960: false, isStandard: true,  requiresFairy: false },
    standard:      { key: "chess",         uciVariant: "chess",         isChess960: false, isStandard: true,  requiresFairy: false },
    fromposition:  { key: "chess",         uciVariant: "chess",         isChess960: false, isStandard: true,  requiresFairy: false },
    chess960:      { key: "chess960",      uciVariant: "chess",         isChess960: true,  isStandard: false, requiresFairy: false },
    fischerrandom: { key: "chess960",      uciVariant: "chess",         isChess960: true,  isStandard: false, requiresFairy: false },
    crazyhouse:    { key: "crazyhouse",    uciVariant: "crazyhouse",    isChess960: false, isStandard: false, requiresFairy: true  },
    antichess:     { key: "antichess",     uciVariant: "antichess",     isChess960: false, isStandard: false, requiresFairy: true  },
    giveaway:      { key: "giveaway",      uciVariant: "giveaway",      isChess960: false, isStandard: false, requiresFairy: true  },
    atomic:        { key: "atomic",        uciVariant: "atomic",        isChess960: false, isStandard: false, requiresFairy: true  },
    horde:         { key: "horde",         uciVariant: "horde",         isChess960: false, isStandard: false, requiresFairy: true  },
    kingofthehill: { key: "kingofthehill", uciVariant: "kingofthehill", isChess960: false, isStandard: false, requiresFairy: true  },
    koth:          { key: "kingofthehill", uciVariant: "kingofthehill", isChess960: false, isStandard: false, requiresFairy: true  },
    racingkings:   { key: "racingkings",   uciVariant: "racingkings",   isChess960: false, isStandard: false, requiresFairy: true  },
    "3check":      { key: "3check",        uciVariant: "3check",        isChess960: false, isStandard: false, requiresFairy: true  },
    threecheck:    { key: "3check",        uciVariant: "3check",        isChess960: false, isStandard: false, requiresFairy: true  },
    "5check":      { key: "5check",        uciVariant: "5check",        isChess960: false, isStandard: false, requiresFairy: true  },
    fivecheck:     { key: "5check",        uciVariant: "5check",        isChess960: false, isStandard: false, requiresFairy: true  },
    seirawan:      { key: "seirawan",      uciVariant: "seirawan",      isChess960: false, isStandard: false, requiresFairy: true  },
    schess:        { key: "seirawan",      uciVariant: "seirawan",      isChess960: false, isStandard: false, requiresFairy: true  },
    extinction:    { key: "extinction",    uciVariant: "extinction",    isChess960: false, isStandard: false, requiresFairy: true  },
    losers:        { key: "losers",        uciVariant: "losers",        isChess960: false, isStandard: false, requiresFairy: true  }
};

function normalizeVariantKey(raw) {
    if (!raw || typeof raw !== "string") return { ..._VARIANT_INFO_MAP.chess };
    const clean = raw.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!clean) return { ..._VARIANT_INFO_MAP.chess };
    if (_VARIANT_INFO_MAP[clean]) return { ..._VARIANT_INFO_MAP[clean] };
    if (clean.includes("fischer") || clean.includes("chess960") || clean.includes("960")) return { ..._VARIANT_INFO_MAP.chess960 };
    if (clean.includes("crazyhouse")) return { ..._VARIANT_INFO_MAP.crazyhouse };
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
    return { ..._VARIANT_INFO_MAP.chess };
}

function isCcVariantsPage() {
    if (typeof location === "undefined" || !String(location.hostname || "").includes("chess.com")) return false;
    const p = getNormalizedPath();
    return /^\/variants(\/|$)/.test(p) || Boolean(getCcVarBoardEl());
}

function isFairyVariantContext(game = null) {
    if (isPuzzlePage()) return false;
    if (isCcVariantsPage()) return true;
    return Boolean(detectActiveVariant(game ?? getActiveGame()).requiresFairy);
}

function detectActiveVariant(game = null) {
    try {
        const isLichessHost = typeof location !== "undefined" && String(location.hostname || "").includes("lichess.org");
        if (isCgSite() || isLichessHost) {
            const init = getCgInitData();
            const initVar = init?.data?.game?.variant?.key;
            if (initVar) return normalizeVariantKey(initVar);
            if (typeof document !== "undefined") {
                const domEl = document.querySelector?.(".game__meta .setup .variant-link, .game__meta__infos .variant-link, .variant-link");
                const txt = domEl?.textContent?.trim();
                if (txt) {
                    const parsed = normalizeVariantKey(txt);
                    if (!parsed.isStandard) return parsed;
                }
                if (document.querySelector?.(".pocket-top, .pocket-bottom, .pocket")) return normalizeVariantKey("crazyhouse");
            }
            return { ..._VARIANT_INFO_MAP.chess };
        }
        const g = game || (() => {
            const cb = typeof document !== "undefined" ? document.querySelector?.("chess-board#board-primary, wc-chess-board#board-primary, chess-board, wc-chess-board") : null;
            const rawCb = unwrapBoardEl(cb);
            return rawCb?.game || cb?.game || null;
        })();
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
                const parsed = normalizeVariantKey(c);
                if (!parsed.isStandard || /^standard|chess$/i.test(c.trim())) return parsed;
            }
        }
        const path = getNormalizedPath();
        const vm = path.match(/^\/variants\/([^/]+)/);
        if (vm && vm[1]) {
            const parsed = normalizeVariantKey(vm[1]);
            if (!parsed.isStandard) return parsed;
        }
        if (/^\/play\/online\/[^/]*960/.test(path)) return { ..._VARIANT_INFO_MAP.chess960 };
        const ccVarBoard = getCcVarBoardEl();
        if (ccVarBoard) {
            const domVar = detectCcVarDomVariant(ccVarBoard);
            if (!domVar.isStandard) return domVar;
        }
    } catch (_) {}
    return { ..._VARIANT_INFO_MAP.chess };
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
            0x0a, 0x0a, 0x01, 0x08, 0x00, 0x41, 0x00, 0xfd, 0x0f, 0x0b
        ]));
    } catch (_) {
        return false;
    }
}

function isWasmThreadsSupported() {
    try {
        const isolated = typeof crossOriginIsolated !== "undefined" ? Boolean(crossOriginIsolated) : false;
        return Boolean(
            isolated &&
            typeof SharedArrayBuffer === "function" &&
            typeof Atomics === "object" &&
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
    isPvArrowsOn,
    getMoveKeybind,
    getActiveDelayWindow,
    unwrapBoardEl,
    isVisibleDomEl,
    getActiveGame,
    isBoardFlipped,
    positionSquareEl,
    normalizeVariantKey,
    isCcVariantsPage,
    isFairyVariantContext,
    detectActiveVariant,
    isWasmSupported,
    isWasmSimdSupported,
    isWasmThreadsSupported
});
