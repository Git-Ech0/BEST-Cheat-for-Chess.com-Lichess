const { RT } = require("../core/runtime.js");
const { isVisibleDomEl } = require("../core/config.js");
const { isAttackedBy, detectMoveBetweenFens } = require("./board-fen.js");
const { ChessMini } = require("./chess-mini.js");

const _WC_BOARD_SEL = '[data-component="GameLayoutCenter"] [data-cg-type="board"], [data-component="GameLayoutCenter"] .cg-board';
const _WC_START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const _WC_PAWN_PATH_RE = /M10\.46\s+7\.38|M10\.3\s+8\.26/;
const _wcCache = RT.wcCache || (RT.wcCache = {
    lastSig: "",
    fen: null,
    turn: "w",
    legalMoves: [],
    timeline: [],
    latestPly: 0,
    viewedPly: 0,
    isBrowsing: false,
    gameOver: false,
    playingAs: 1,
    _lastSyncAt: 0,
    _lastSyncPath: "",
    _boardEl: null,
    _dirty: true,
    _domOver: false,
    _domOverAt: 0,
    _mo: null,
    _moTarget: null
});

function isWorldChessHost() {
    return typeof location !== "undefined" && /(?:^|\.)worldchess\.com$/i.test(String(location.hostname || ""));
}

function getWcBoardEl() {
    if (typeof document === "undefined") return null;
    const curPath = typeof location !== "undefined" ? location.pathname : "";
    const cached = _wcCache._boardEl;
    if (cached && cached.isConnected && _wcCache._lastSyncPath === curPath && !cached.closest?.('[data-component="GameLayoutDesktopRightBoard"]')) {
        return cached;
    }
    let found = null;
    const list = document.querySelectorAll?.(_WC_BOARD_SEL) || [];
    for (const el of list) {
        if (el && !el.closest?.('[data-component="GameLayoutDesktopRightBoard"]')) { found = el; break; }
    }
    if (!found) {
        const single = document.querySelector?.(_WC_BOARD_SEL);
        if (single && !single.closest?.('[data-component="GameLayoutDesktopRightBoard"]')) found = single;
    }
    _wcCache._boardEl = found;
    _wcCache._lastSyncPath = curPath;
    _wcCache._dirty = true;
    return found;
}

const _WC_IGNORE_MUT_SEL = '.cg-highlight--hover, [data-cg-type="hover-square"], .board-highlight, .board-pm-hint, .board-ghost-layer, .board-pv-layer, .board-mb-layer, .board-tactical-layer, .board-grade-badge, .board-grade-tint, .board-defense-el, .board-pv-arrow, .board-multibest-el';
function _isWcIgnoredNode(n) {
    if (!n || n.nodeType !== 1) return false;
    try { return Boolean(n.matches?.(_WC_IGNORE_MUT_SEL) || n.closest?.(_WC_IGNORE_MUT_SEL)); } catch (_) { return false; }
}
function _ensureWcObserver(boardEl) {
    if (!boardEl || _wcCache._moTarget === boardEl || typeof MutationObserver !== "function" || typeof boardEl.nodeType !== "number") return;
    if (_wcCache._mo) { try { _wcCache._mo.disconnect(); } catch (_) {} _wcCache._mo = null; }
    _wcCache._moTarget = boardEl;
    try {
        const mo = new MutationObserver((mutations) => {
            if (!mutations || !mutations.length) return;
            for (const m of mutations) {
                if (m.type === "attributes") {
                    if (!_isWcIgnoredNode(m.target)) { _wcCache._dirty = true; return; }
                    continue;
                }
                if (_isWcIgnoredNode(m.target)) continue;
                const changed = [...(m.addedNodes || []), ...(m.removedNodes || [])];
                if (!changed.length || changed.some((n) => !_isWcIgnoredNode(n))) {
                    _wcCache._dirty = true;
                    return;
                }
            }
        });
        mo.observe(boardEl, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-square", "class", "style"] });
        const notationEl = document.querySelector?.('[data-component="GameNotationTable"], [data-component="GameNotationHorizontal"]');
        if (notationEl && typeof notationEl.nodeType === "number") {
            mo.observe(notationEl, { childList: true, subtree: true });
        }
        _wcCache._mo = mo;
    } catch (_) {}
}

function isWorldChessBoardFlipped(boardEl = null) {
    const b = boardEl || getWcBoardEl();
    if (!b) return false;
    const kids = b.children || [];
    for (const ch of kids) {
        const st = `${ch?.style?.transform || ""} ${ch?.getAttribute?.("style") || ""}`;
        if (/rotate\(\s*-?180deg\s*\)/i.test(st)) return true;
    }
    const rowFirst = b.querySelector?.(".cg-titles .row span, .cg-titles .row > *");
    const rowTxt = String(rowFirst?.textContent || "").trim().toLowerCase();
    if (rowTxt === "h") return true;
    if (rowTxt === "a") return false;
    const parentRowFirst = b.parentElement?.querySelector?.(".cg-titles .row span, .cg-titles .row > *");
    const pRowTxt = String(parentRowFirst?.textContent || "").trim().toLowerCase();
    if (pRowTxt === "h") return true;
    if (pRowTxt === "a") return false;
    return false;
}

function readWorldChessDomGrid(boardEl = null) {
    const b = boardEl || getWcBoardEl();
    if (!b || typeof b.querySelectorAll !== "function") return null;
    const pieces = b.querySelectorAll('[data-cg-type="piece"][data-square], .cg-piece[data-square]');
    if (!pieces || !pieces.length) return null;
    const grid = Array.from({ length: 8 }, () => new Array(8).fill("."));
    let placed = 0;
    let wKings = 0;
    let bKings = 0;
    for (const el of pieces) {
        if (el.style?.display === "none" || el.style?.visibility === "hidden") continue;
        let row = -1;
        let col = -1;
        const sqRaw = el.getAttribute?.("data-square");
        if (sqRaw !== null && sqRaw !== undefined && sqRaw !== "") {
            const sq = parseInt(sqRaw, 10);
            // World Chess stores piece positions as 0x88 indices (row = sq >> 4, col = sq & 7).
            if (!Number.isFinite(sq) || sq < 0 || (sq & 0x88)) continue;
            row = sq >> 4;
            col = sq & 7;
        } else {
            const tr = String(el.style?.transform || el.getAttribute?.("style") || "");
            const tm = tr.match(/translate\(\s*([\d.]+)%\s*,\s*([\d.]+)%\s*\)/i);
            if (!tm) continue;
            col = Math.round(parseFloat(tm[1]) / 100);
            row = Math.round(parseFloat(tm[2]) / 100);
            if (col < 0 || col > 7 || row < 0 || row > 7) continue;
        }
        const cls = String(el.className || "");
        const pm = cls.match(/\bcg-piece\s+([wb])([pnbrqk])\b/i) || cls.match(/\b([wb])([pnbrqk])\b/i);
        if (!pm) continue;
        const ch = pm[1].toLowerCase() === "w" ? pm[2].toUpperCase() : pm[2].toLowerCase();
        if (ch === "K") wKings++;
        else if (ch === "k") bKings++;
        grid[row][col] = ch;
        placed++;
    }
    if (!placed || wKings !== 1 || bKings !== 1) return null;
    const rowsFen = grid.map((r) => {
        let s = "";
        let emp = 0;
        for (const c of r) {
            if (c === ".") emp++;
            else {
                if (emp) { s += emp; emp = 0; }
                s += c;
            }
        }
        if (emp) s += emp;
        return s;
    }).join("/");
    let castling = "";
    if (grid[7][4] === "K") {
        if (grid[7][7] === "R") castling += "K";
        if (grid[7][0] === "R") castling += "Q";
    }
    if (grid[0][4] === "k") {
        if (grid[0][7] === "r") castling += "k";
        if (grid[0][0] === "r") castling += "q";
    }
    return { grid, rowsFen, castling: castling || "-" };
}

function readWorldChessMoves() {
    if (typeof document === "undefined") return { moves: [], isBrowsing: false };
    const desktopBtns = Array.from(document.querySelectorAll?.('[data-component="GameNotationTable"] button[id^="move_"]') || []);
    const btns = desktopBtns.length
        ? desktopBtns
        : Array.from(document.querySelectorAll?.('[data-component="GameNotationHorizontal"] button[id^="move_"]') || []);
    const byPly = new Map();
    for (const btn of btns) {
        const pm = String(btn?.id || "").match(/^move_(\d+)_/);
        if (!pm) continue;
        const ply = parseInt(pm[1], 10);
        const notaEl = btn.querySelector?.('[data-component="GameNotationMoveNotation"]');
        const rawTxt = String(notaEl ? notaEl.textContent : btn.textContent || "").trim();
        const san = rawTxt.split(/\s+/)[0] || "";
        if (!san || /^\d+\.*$/.test(san) || /^(1-0|0-1|1\/2-1\/2|½-½|\*)$/.test(san)) continue;
        const svgPath = btn.querySelector?.("svg path")?.getAttribute?.("d") || "";
        const isPawnIcon = svgPath ? _WC_PAWN_PATH_RE.test(svgPath) : null;
        if (!byPly.has(ply)) byPly.set(ply, { ply, san, isPawnIcon });
    }
    const moves = Array.from(byPly.values()).sort((a, b) => a.ply - b.ply);
    const nextBtn = document.querySelector?.('[data-component="GameNotationActions"] button[data-ix="next"], [data-component="GameMobileActions"] button[data-ix="next"]');
    const isDis = (el) => Boolean(!el || el.disabled || el.hasAttribute?.("disabled") || el.classList?.contains?.("disabled") || el.getAttribute?.("aria-disabled") === "true");
    const isBrowsing = Boolean(nextBtn && !isDis(nextBtn));
    return { moves, isBrowsing };
}

function tryPlayWorldChessMove(cm, entry) {
    const raw = String(entry?.san || "")
        .trim()
        .replace(/^0-0-0([+#!?]*)$/, "O-O-O$1")
        .replace(/^0-0([+#!?]*)$/, "O-O$1");
    if (!raw) return false;
    if ((entry?.isPawnIcon !== false || /^[NBRQKO]/.test(raw)) && cm.moveSAN(raw)) return true;

    // World Chess renders piece icons as sibling SVGs, so MoveNotation can omit the leading N/B/R/Q/K.
    const clean = raw.replace(/[+#!?]+$/g, "");
    const promoM = clean.match(/=([QRBNqrbn])$/);
    const wantPromo = promoM ? promoM[1].toLowerCase() : "";
    const core = promoM ? clean.slice(0, promoM.index) : clean;
    const isCap = core.includes("x");
    const dstM = core.match(/([a-h][1-8])$/);
    if (!dstM) return false;
    const dst = dstM[1];
    const prefix = core.slice(0, dstM.index).replace(/x/g, "");
    const disFile = prefix.match(/([a-h])/)?.[1] || "";
    const disRank = prefix.match(/([1-8])/)?.[1] || "";

    const legals = cm.genLegalMoves();
    const candidates = legals.filter((m) => {
        if (m.to !== dst) return false;
        if (wantPromo && String(m.promotion || "").toLowerCase() !== wantPromo) return false;
        if (!wantPromo && m.promotion && String(m.promotion).toLowerCase() !== "q") return false;
        if (disFile && m.from[0] !== disFile) return false;
        if (disRank && m.from[1] !== disRank) return false;
        const fromIdx = (8 - parseInt(m.from[1], 10)) * 8 + (m.from.charCodeAt(0) - 97);
        const toIdx = (8 - parseInt(m.to[1], 10)) * 8 + (m.to.charCodeAt(0) - 97);
        const isEp = cm.b[fromIdx]?.toLowerCase() === "p" && m.from[0] !== m.to[0] && cm.b[toIdx] === ".";
        const mvCap = cm.b[toIdx] !== "." || isEp;
        if (isCap && !mvCap) return false;
        if (!isCap && mvCap) return false;
        return true;
    });
    if (!candidates.length) return false;
    let chosen = null;
    if (entry?.isPawnIcon === true) {
        chosen = candidates.find((m) => cm.b[(8 - parseInt(m.from[1], 10)) * 8 + (m.from.charCodeAt(0) - 97)]?.toLowerCase() === "p") || null;
    } else if (entry?.isPawnIcon === false) {
        chosen = candidates.find((m) => cm.b[(8 - parseInt(m.from[1], 10)) * 8 + (m.from.charCodeAt(0) - 97)]?.toLowerCase() !== "p") || null;
    }
    if (!chosen && candidates.length === 1) chosen = candidates[0];
    if (!chosen) return false;
    cm.commitMove(chosen);
    return true;
}

function isWorldChessPostGameBtn(el) {
    if (!el) return false;
    const id = String(el.id || "").toLowerCase();
    if (id === "rematch" || id === "newgame" || id === "newopponent") return true;
    const txt = String(el.textContent || "").trim();
    return /\b(rematch|new\s+(?:opponent|game)|play\s+again)\b/i.test(txt);
}

function hasWorldChessPostGameControls() {
    if (typeof document === "undefined") return false;
    const btns = document.querySelectorAll?.('[data-component="GameControlActions"] button, [data-component="GameControl"] button, [data-component="GameLayoutMobileControlButtons"] button, button#rematch, button#newGame') || [];
    for (const b of btns) {
        if (b && isVisibleDomEl(b) && isWorldChessPostGameBtn(b)) return true;
    }
    return false;
}

function hasLiveWorldChessControls() {
    if (typeof document === "undefined") return false;
    // Before move 1, World Chess often renders #offerDraw / #resign disabled (or Abort inside GameControlActions).
    // Post-game Rematch (#rematch) and New Opponent (#newGame) also mount inside GameControlActions, so exclude them.
    const btns = document.querySelectorAll?.('#offerDraw, #resign, [id*="abort" i], [data-component="GameControlActions"] button') || [];
    for (const b of btns) {
        if (b && isVisibleDomEl(b) && !isWorldChessPostGameBtn(b)) return true;
    }
    return false;
}

function isWorldChessGameOver() {
    if (typeof document === "undefined") return false;
    const resRe = /\b(checkmate|checkmated|resign|resigned|time\s*out|out\s*of\s*time|stalemate|draw\s+by|game\s+drawn|draw|won|lost|victory|defeat|aborted|wins|agreement|repetition|insufficient)\b/i;

    const hdrs = document.querySelectorAll?.('[data-component="GameResultHeader"]') || [];
    for (const h of hdrs) {
        if (!isVisibleDomEl(h)) continue;
        const hTxt = String(h.textContent || "").trim();
        if (hTxt && resRe.test(hTxt)) return true;
    }

    const containers = document.querySelectorAll?.('[data-component="GameEndBanner"], [data-component="GameResultContainer"]') || [];
    for (const el of containers) {
        if (!isVisibleDomEl(el)) continue;
        const hasPaywall = Boolean(el.querySelector?.('[data-component="GameAnalysisPaywall"], #createAccount'));
        if (!hasPaywall) {
            const txt = String(el.textContent || "").trim();
            if (txt && resRe.test(txt)) return true;
        }
    }

    const scoreRe = /(?:^|[^\d])(?:1\s*[—–-]\s*0|0\s*[—–-]\s*1|1\/2\s*[—–-]\s*1\/2|½\s*[—–-]\s*½)(?:$|[^\d])/;
    const summaries = document.querySelectorAll?.('[data-component="GameResultSummary"], [data-component="GameNotationTableResult"]') || [];
    for (const s of summaries) {
        if (!isVisibleDomEl(s)) continue;
        const sTxt = String(s.textContent || "").trim();
        if (sTxt && scoreRe.test(sTxt)) return true;
    }

    // World Chess mounts GameAnalysisPaywall with an empty GameResultHeader even during live anonymous games.
    if (hasLiveWorldChessControls()) return false;
    if (hasWorldChessPostGameControls()) return true;

    const paywalls = document.querySelectorAll?.('[data-component="GameAnalysisPaywall"], #createAccount') || [];
    for (const el of paywalls) {
        if (isVisibleDomEl(el)) return true;
    }
    return false;
}

function readWorldChessClocks(game = null) {
    if (typeof document === "undefined") return null;
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    const curPath = typeof location !== "undefined" ? String(location.pathname || "") : "";
    const cc = _wcCache._clockCache;
    let oppEl = null, myEl = null, metaIncMs = null, hasInc = false;
    if (cc && cc.path === curPath && cc.oppEl?.isConnected === true && cc.myEl?.isConnected === true && (now - cc.at) < 2000) {
        oppEl = cc.oppEl;
        myEl = cc.myEl;
        metaIncMs = cc.metaIncMs;
        hasInc = cc.hasInc;
    } else {
        oppEl = document.querySelector?.('[data-component="GameLayoutOpponent"] [data-component="GamePlayerTimer"]');
        myEl = document.querySelector?.('[data-component="GameLayoutPlayer"] [data-component="GamePlayerTimer"]');
    }
    if (!oppEl || !myEl) return null;
    const { parseClockStrMs } = require("../analysis/clocks.js");
    const oppMs = parseClockStrMs(oppEl.textContent);
    const myMs = parseClockStrMs(myEl.textContent);
    if (oppMs === null || myMs === null) return null;
    if (!hasInc) {
        const hdrEl = document.querySelector?.('[class*="GameInfoHeading"], [class*="GameInfoHeaderHeading"], [data-component="GameInfoHeading"], [data-component="GameInfoHeaderHeading"]');
        const hdrTxt = String(hdrEl?.textContent || "");
        const incM = hdrTxt.match(/\d+\s*\+\s*(\d+)/);
        if (incM) metaIncMs = Math.max(0, parseInt(incM[1], 10) * 1000);
        else if (/\b\d+\s*min\b/i.test(hdrTxt)) metaIncMs = 0;
        hasInc = true;
    }
    _wcCache._clockCache = { path: curPath, oppEl, myEl, metaIncMs, hasInc, at: now };
    const pa = game?.getPlayingAs?.();
    const playingBlack = (pa === 2 || pa === "b" || pa === "black") ? true : (pa === 1 || pa === "w" || pa === "white" ? false : isWorldChessBoardFlipped(getWcBoardEl()));
    return { wMs: playingBlack ? oppMs : myMs, bMs: playingBlack ? myMs : oppMs, metaIncMs };
}

function findWcPromoTarget(want) {
    if (!want || typeof document === "undefined") return null;
    const conts = Array.from(document.querySelectorAll?.('[data-component="GameLayoutCenter"] [data-cg-type="promotion"], [data-component="GameLayoutCenter"] .cg-promotion, [data-cg-type="promotion"], .cg-promotion') || []);
    const sel = `.w${want}, .b${want}, [data-piece="${want}"], [data-piece="w${want}"], [data-piece="b${want}"], [data-piece="W${want.toUpperCase()}"], [data-piece="B${want.toUpperCase()}"]`;
    for (const cont of conts) {
        if (!cont || cont.closest?.('[data-component="GameLayoutDesktopRightBoard"]')) continue;
        if (cont.style?.display === "none" || cont.style?.visibility === "hidden") continue;
        if (typeof getComputedStyle === "function") {
            try {
                const cs = getComputedStyle(cont);
                if (cs && (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0)) continue;
            } catch (_) {}
        }
        const hit = cont.querySelector?.(sel);
        if (hit) return hit;
    }
    return null;
}

function watchWcPromoChoice(uci) {
    if (!uci || uci.length <= 4 || typeof document === "undefined") return;
    const want = uci[4].toLowerCase();
    if (!/^[qrbn]$/.test(want)) return;
    const startPath = typeof location !== "undefined" ? location.pathname : "";
    const startSess = (() => {
        try { return require("../core/state.js").state?._gameSessionSeq || 0; } catch (_) { return 0; }
    })();
    const isStillValid = () => {
        if (typeof location !== "undefined" && location.pathname !== startPath) return false;
        try { return (require("../core/state.js").state?._gameSessionSeq || 0) === startSess; } catch (_) { return true; }
    };
    let tries = 0;
    const fireDirectClick = (el, SimCursor, _pageWin, allowNativeFallback = true) => {
        const r = typeof el.getBoundingClientRect === "function" ? el.getBoundingClientRect() : null;
        const cx = r && r.width > 0 ? r.left + r.width / 2 : 0;
        const cy = r && r.height > 0 ? r.top + r.height / 2 : 0;
        const init0 = { bubbles: true, cancelable: true, composed: true, view: _pageWin, clientX: cx, clientY: cy, button: 0, buttons: 0 };
        const init1 = { ...init0, buttons: 1 };
        let firedClick = false;
        RT.syntheticActive = true;
        try {
            const pd = SimCursor.createPointerEvent("pointerdown", { ...init1, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0.5 });
            if (pd) el.dispatchEvent?.(pd);
            const md = SimCursor.createMouseEvent("mousedown", init1);
            if (md) el.dispatchEvent?.(md);
            const pu = SimCursor.createPointerEvent("pointerup", { ...init0, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
            if (pu) el.dispatchEvent?.(pu);
            const mu = SimCursor.createMouseEvent("mouseup", init0);
            if (mu) el.dispatchEvent?.(mu);
            const ck = SimCursor.createMouseEvent("click", init0);
            if (ck) {
                el.dispatchEvent?.(ck);
                firedClick = true;
            }
        } finally {
            RT.syntheticActive = false;
        }
        if (allowNativeFallback && (!firedClick || (el.isConnected !== false && findWcPromoTarget(want) === el)) && typeof el.click === "function") {
            try { el.click(); } catch (_) {}
        }
    };
    const fireClick = (el) => {
        try {
            const { isSimMouseOn, isMobileDevice, _pageWin } = require("../core/config.js");
            const { SimCursor } = require("../visuals/sim-cursor.js");
            if (isSimMouseOn() && !isMobileDevice() && !document.hidden) {
                const verifyOpen = () => {
                    setTimeout(() => {
                        if (!isStillValid()) return;
                        const still = findWcPromoTarget(want);
                        if (still) fireDirectClick(still, SimCursor, _pageWin, true);
                    }, 60);
                };
                const started = SimCursor.clickElement(el, {
                    tag: "promo",
                    fast: true,
                    rawMouseClick: true,
                    onDone: verifyOpen,
                    onCancel: () => {
                        if (!isStillValid()) return;
                        const still = findWcPromoTarget(want);
                        if (still) fireDirectClick(still, SimCursor, _pageWin, true);
                    }
                });
                if (started) return;
            }
            fireDirectClick(el, SimCursor, _pageWin, true);
        } catch (_) {
            try { el.click?.(); } catch (__) {}
        }
    };
    const poll = () => {
        if (!isStillValid()) return;
        const promoEl = findWcPromoTarget(want);
        if (promoEl) {
            fireClick(promoEl);
            return;
        }
        if (++tries < 40) setTimeout(poll, 40);
    };
    setTimeout(poll, 15);
}

function syncWcState(force = false) {
    const boardEl = getWcBoardEl();
    if (!boardEl) {
        _wcCache.fen = null;
        _wcCache.legalMoves = [];
        _wcCache.gameOver = false;
        _wcCache._dirty = true;
        return null;
    }
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    const curPath = typeof location !== "undefined" ? location.pathname : "";
    if (
        !force &&
        !_wcCache._dirty &&
        _wcCache._lastSyncAt &&
        (now - _wcCache._lastSyncAt) < 100 &&
        _wcCache._lastSyncPath === curPath &&
        _wcCache.fen
    ) {
        return _wcCache;
    }
    _ensureWcObserver(boardEl);
    const dom = readWorldChessDomGrid(boardEl);
    if (!dom) return null;
    const flipped = isWorldChessBoardFlipped(boardEl);
    const { moves, isBrowsing } = readWorldChessMoves();
    const mvSig = moves.map((m) => `${m.ply}:${m.san}:${m.isPawnIcon === true ? "p" : (m.isPawnIcon === false ? "x" : "?")}`).join(",");
    let domOver = Boolean(_wcCache._domOver);
    if (force || !_wcCache._domOverAt || (now - _wcCache._domOverAt) >= 300 || _wcCache._lastSyncPath !== curPath) {
        domOver = isWorldChessGameOver();
        _wcCache._domOver = domOver;
        _wcCache._domOverAt = now;
    }
    _wcCache._lastSyncAt = now;
    _wcCache._lastSyncPath = curPath;
    _wcCache._dirty = false;
    const sig = `${curPath}|${dom.rowsFen}|${flipped ? 1 : 0}|${isBrowsing ? 1 : 0}|${domOver ? 1 : 0}|${mvSig}`;

    if (sig !== _wcCache.lastSig) {
        _wcCache.lastSig = sig;
        const cmReplay = new ChessMini(_WC_START_FEN);
        const timeline = [{ fen: cmReplay.fen(), prevFen: null, mvInfo: null }];
        let replayOk = true;
        for (const mv of moves) {
            const prevFen = cmReplay.fen();
            if (!tryPlayWorldChessMove(cmReplay, mv)) { replayOk = false; break; }
            const currFen = cmReplay.fen();
            timeline.push({ fen: currFen, prevFen, mvInfo: detectMoveBetweenFens(prevFen, currFen) });
        }

        let finalFen = null;
        let viewedPly = timeline.length - 1;
        if (replayOk) {
            const tipIdx = timeline.findIndex((t) => t.fen.split(" ")[0] === dom.rowsFen);
            if (!isBrowsing && cmReplay.fen().split(" ")[0] === dom.rowsFen) {
                finalFen = cmReplay.fen();
                viewedPly = timeline.length - 1;
            } else if (tipIdx >= 0) {
                finalFen = timeline[tipIdx].fen;
                viewedPly = tipIdx;
            }
        }
        if (!finalFen) {
            let turn = (moves.length % 2 === 1) ? "b" : "w";
            const fullmove = Math.max(1, Math.floor(moves.length / 2) + 1);
            const testCm = new ChessMini(`${dom.rowsFen} ${turn} ${dom.castling} - 0 ${fullmove}`);
            const oppK = testCm.b.indexOf(turn === "w" ? "k" : "K");
            if (oppK >= 0 && isAttackedBy(testCm.b, oppK, turn === "w")) {
                turn = turn === "w" ? "b" : "w";
            }
            finalFen = `${dom.rowsFen} ${turn} ${dom.castling} - 0 ${fullmove}`;
        }
        const cmFinal = new ChessMini(finalFen);
        const legals = cmFinal.genLegalMoves().map((m) => ({ from: m.from, to: m.to, promotion: m.promotion }));
        _wcCache.timeline = timeline;
        _wcCache.latestPly = timeline.length - 1;
        _wcCache.viewedPly = viewedPly;
        _wcCache.isBrowsing = isBrowsing || (replayOk && viewedPly < timeline.length - 1);
        _wcCache.fen = cmFinal.fen();
        _wcCache.turn = cmFinal.turn;
        _wcCache.legalMoves = legals;
        _wcCache.playingAs = flipped ? 2 : 1;
        _wcCache.gameOver = domOver || (!_wcCache.isBrowsing && legals.length === 0);
    }
    return _wcCache;
}

function getWcGameProxy() {
    const boardEl = getWcBoardEl();
    if (!boardEl) return null;
    const snap = syncWcState();
    return {
        _isWcProxy: true,
        getVariant: () => "chess",
        getFEN: () => snap?.fen || null,
        getTurn: () => snap?.turn || null,
        getPlayingAs: () => snap?.playingAs ?? (isWorldChessBoardFlipped(boardEl) ? 2 : 1),
        isPlaying: () => Boolean(snap && !snap.gameOver && !snap.isBrowsing),
        isViewingLive: () => Boolean(snap && !snap.isBrowsing),
        isGameOver: () => Boolean(snap ? snap.gameOver : isWorldChessGameOver()),
        getLegalMoves: () => snap?.legalMoves || [],
        getBoardEl: () => boardEl
    };
}

Object.assign(exports, {
    _WC_BOARD_SEL,
    _wcCache,
    isWorldChessHost,
    getWcBoardEl,
    isWorldChessBoardFlipped,
    readWorldChessDomGrid,
    readWorldChessMoves,
    tryPlayWorldChessMove,
    isWorldChessPostGameBtn,
    hasWorldChessPostGameControls,
    hasLiveWorldChessControls,
    isWorldChessGameOver,
    readWorldChessClocks,
    findWcPromoTarget,
    watchWcPromoChoice,
    syncWcState,
    getWcGameProxy
});