const { RT } = require("../core/runtime.js");
const { state, settings } = require("../core/state.js");
const { _pageWin, sfDbg, isCgSite, isMobileDevice, isPuzzlePage, isAutoRunOn, isSimMouseOn, getActiveGame, isBoardFlipped } = require("../core/config.js");
const { _wsState, _cgDocMoves, _cgDocUps, _cgDocTouchEnds } = require("../hooks/ws-capture.js");
const { getRawBoardFEN, sanitizeFEN } = require("../chess/board-fen.js");
const { readRawClocks } = require("../analysis/clocks.js");
const { Visuals } = require("../visuals/visual-manager.js");
const { SimCursor } = require("../visuals/sim-cursor.js");
const { PromoVisual } = require("../visuals/grade-promo-visuals.js");
const { getScrambleConfig, isUserTurn } = require("../analysis/dispatch.js");
const { dispatchCurvedMouseSteps, watchCgPromoChoice, watchCcPromoChoice, dismissStaleCcPromo, deselectBoardSelection, cancelHoverMove, completeHoverDrop, isStartPosFen, isPremoveBlockingTurn, hasActivePremove, getActiveBoardEl, dispatchBoardHoverPress, dispatchBoardHoverMove, dispatchBoardHoverRelease, getSqClientPt } = require("./hover-premove.js");

function playCcDomClickMove(uci) {
    const boardEl = getActiveBoardEl();
    if (!boardEl || !uci || uci.length < 4) return false;
    const fromSq = uci.slice(0, 2), toSq = uci.slice(2, 4);
    const fromPt = getSqClientPt(boardEl, fromSq, "center");
    const toPt = getSqClientPt(boardEl, toSq, "center");
    if (!fromPt || !toPt) return false;
    dispatchBoardHoverPress(boardEl, fromPt, fromSq, false);
    dispatchBoardHoverRelease(boardEl, fromPt, null, true, fromSq, false);
    setTimeout(() => {
        if (isCgSite()) return;
        dispatchBoardHoverPress(boardEl, toPt, toSq, false);
        dispatchBoardHoverRelease(boardEl, toPt, uci, true, toSq, false);
        if (uci.length > 4) watchCcPromoChoice(uci);
    }, 20);
    return true;
}

function playCgDomClickMove(move, curved = false, onFinished = null) {
    const boardEl = document.querySelector(".puzzle__board cg-board, .puz-board cg-board, .storm__board cg-board, .racer__board cg-board, .round__app__board cg-board, cg-board");
    if (!boardEl) {
        sfDbg("CG_CLICK_NO_BOARD", { move, curved });
        return false;
    }
    const rect = boardEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    const flipped = isBoardFlipped(boardEl);
    const sqW = rect.width / 8, sqH = rect.height / 8;
    const sqCenter = (sq, jitter = false) => {
        const f = sq.charCodeAt(0) - 97, r = parseInt(sq[1], 10) - 1;
        const col = flipped ? (7 - f) : f;
        const row = flipped ? r : (7 - r);
        const jx = jitter ? ((Math.random() + Math.random()) * 0.5 - 0.5) * sqW * 0.44 : 0;
        const jy = jitter ? ((Math.random() + Math.random()) * 0.5 - 0.5) * sqH * 0.44 : 0;
        return { x: rect.left + (col + 0.5) * sqW + jx, y: rect.top + (row + 0.5) * sqH + jy };
    };
    const fallbackStart = { x: rect.left + rect.width * (0.42 + Math.random() * 0.16), y: rect.top + rect.height * (0.42 + Math.random() * 0.16) };
    const candStart = state._simMouse || state._lastMouse;
    const curStart = (candStart && Number.isFinite(candStart.x) && Number.isFinite(candStart.y)) ? candStart : fallbackStart;
    const isScr = Boolean(state.searchTrace?.isScramble);
    const a = curved ? (SimCursor.sqToClientPt(move.slice(0, 2), 0.52, curStart, isScr) || sqCenter(move.slice(0, 2), true)) : sqCenter(move.slice(0, 2), false);
    const b = curved ? (SimCursor.sqToClientPt(move.slice(2, 4), 0.52, a, isScr) || sqCenter(move.slice(2, 4), true)) : sqCenter(move.slice(2, 4), false);
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const beforeSnap = getRawBoardFEN();
    const startGen = state._pzSearchGen;
    const ME = _pageWin.MouseEvent || MouseEvent;
    const pageDoc = _pageWin.document || document;

    const PE = _pageWin.PointerEvent || PointerEvent;
    const fireTrusted = (target, evObj) => {
        RT.syntheticActive = true;
        try { target.dispatchEvent(evObj); } finally { RT.syntheticActive = false; }
    };

    const mkMouse = (type, x, y, btns, bubble = true) => {
        const ev = new ME(type, SimCursor.makeMouseInit(x, y, btns, bubble));
        ev._sfSim = true;
        return ev;
    };

    const firePtrAndMouse = (target, mType, pType, x, y, btns, bubble = true) => {
        if (typeof PE === "function") {
            try {
                const pe = new PE(pType, { ...SimCursor.makeMouseInit(x, y, btns, bubble), pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: btns ? 0.5 : 0 });
                pe._sfSim = true;
                fireTrusted(target, pe);
            } catch (_) {}
        }
        fireTrusted(target, mkMouse(mType, x, y, btns, bubble));
    };

    const isSelVisible = () => {
        const selEl = boardEl.querySelector("square.selected");
        return Boolean(selEl && selEl.style.display !== "none" && getComputedStyle(selEl).display !== "none");
    };

    const dispatchCgDoc = (list, evObj) => {
        if (Array.isArray(list) && list.length) {
            RT.syntheticActive = true;
            try {
                for (const fn of list.slice()) {
                    try { fn.call(pageDoc, evObj); } catch (_) {}
                }
            } finally {
                RT.syntheticActive = false;
            }
            return true;
        }
        return false;
    };

    const fireCgUp = (x, y) => {
        const upEv = mkMouse("mouseup", x, y, 0, false);
        if (!dispatchCgDoc(_cgDocUps, upEv)) fireTrusted(pageDoc, upEv);
    };

    const fireCgMove = (x, y, btns = 1) => {
        const mvEv = mkMouse("mousemove", x, y, btns, false);
        if (!dispatchCgDoc(_cgDocMoves, mvEv)) fireTrusted(pageDoc, mvEv);
    };

    const watchPromo = () => {
        if (move.length <= 4) return;
        const pMap = { q: "queen", r: "rook", b: "bishop", n: "knight" };
        const role = pMap[move[4].toLowerCase()] || "queen";
        let tries = 0;
        const pollPromo = () => {
            const choice = document.querySelector(`#promotion-choice piece.${role}, .promotion-choice piece.${role}`);
            if (choice) {
                const cr = choice.getBoundingClientRect();
                const cx = cr.left + cr.width / 2, cy = cr.top + cr.height / 2;
                fireTrusted(choice, mkMouse("mousedown", cx, cy, 1, true));
                fireTrusted(choice, mkMouse("mouseup", cx, cy, 0, true));
                fireTrusted(choice, mkMouse("click", cx, cy, 0, true));
                return;
            }
            if (++tries < 30) setTimeout(pollPromo, 40);
        };
        setTimeout(pollPromo, 30);
    };

    if (curved) {
        const preDist = Math.hypot(a.x - curStart.x, a.y - curStart.y);
        const dragDist = Math.hypot(b.x - a.x, b.y - a.y);
        const fitts = (d, base, slope) => base + slope * Math.log2(1 + (Number.isFinite(d) ? d : 120) / Math.max(24, sqW));
        const scrSpeedJit = Math.max(0.84, Math.min(1.18, SimCursor._logNorm(1.0, 0.10)));
        const preMs = isScr
            ? Math.min(70, Math.max(14, preDist / 4.8)) * scrSpeedJit
            : Math.max(46, preDist / 1.85, fitts(preDist, 52, 42)) * Math.max(0.78, Math.min(1.32, SimCursor._logNorm(1.0, 0.14)));
        const dragMs = isScr
            ? Math.min(78, Math.max(16, dragDist / 4.5)) * scrSpeedJit
            : Math.max(56, dragDist / 1.75, fitts(dragDist, 60, 48)) * Math.max(0.78, Math.min(1.32, SimCursor._logNorm(1.0, 0.14)));
        const dwellMs = Math.round((isScr ? (4 + Math.random() * 5) : Math.min(72, Math.max(15, SimCursor._logNorm(29, 0.38)))) * Math.min(2.0, Math.max(0.3, parseFloat(settings.mmDwellMult) || 1.0)));
        const relMs = isScr ? Math.round(3 + Math.random() * 4) : Math.round(Math.min(62, Math.max(12, SimCursor._logNorm(24, 0.40))));
        const useClickClick = !isScr && !isSelVisible() && dragDist > sqW * 1.2 && Math.random() < 0.24;
        const pressSlip = (pt) => ({
            x: pt.x + (0.4 + Math.random() * 1.4) * SimCursor._handSide,
            y: pt.y + (0.6 + Math.random() * 1.6)
        });
        let cgDoneSent = false;
        let cgWatchdog = 0;
        const finishCgOnce = () => {
            if (cgDoneSent) return;
            cgDoneSent = true;
            if (cgWatchdog) { clearTimeout(cgWatchdog); cgWatchdog = 0; }
            if (onFinished) onFinished();
        };
        sfDbg("CG_CLICK_CURVED_START", { move, preMs: Math.round(preMs), dragMs: Math.round(dragMs), useClickClick, cgMovesHooks: _cgDocMoves.length, cgUpsHooks: _cgDocUps.length });
        cgWatchdog = setTimeout(() => {
            if (!cgDoneSent) {
                sfDbg("CG_CLICK_WATCHDOG_FIRED", { move });
                SimCursor.setDragging(false);
                SimCursor.active = false;
                finishCgOnce();
            }
        }, Math.round(preMs + dragMs + 900));

        SimCursor.setDragging(false);
        dispatchCurvedMouseSteps(curStart, a, preMs,
            (x, y) => fireTrusted(boardEl, mkMouse("mousemove", x, y, 0, true)),
            () => {
                if (!isSimMouseOn()) { finishCgOnce(); return; }
                if (isSelVisible()) deselectBoardSelection(boardEl);
                if (useClickClick) {
                    const aClick = pressSlip(a);
                    SimCursor.setDragging(true);
                    fireTrusted(boardEl, mkMouse("mousedown", a.x, a.y, 1, true));
                    setTimeout(() => {
                        fireCgUp(aClick.x, aClick.y);
                        SimCursor.setDragging(false);
                        state._simMouse = { x: aClick.x, y: aClick.y, at: performance.now() };
                        SimCursor.move(aClick.x, aClick.y, false);
                        if (!isSimMouseOn()) { finishCgOnce(); return; }
                        const midGap = Math.round(Math.min(145, Math.max(48, SimCursor._logNorm(82, 0.28))));
                        setTimeout(() => {
                            if (!isSimMouseOn()) { finishCgOnce(); return; }
                            dispatchCurvedMouseSteps(aClick, b, dragMs * 0.92,
                                (x, y) => fireTrusted(boardEl, mkMouse("mousemove", x, y, 0, true)),
                                () => {
                                    setTimeout(() => {
                                        if (!isSimMouseOn()) { finishCgOnce(); return; }
                                        const bClick = pressSlip(b);
                                        SimCursor.setDragging(true);
                                        fireTrusted(boardEl, mkMouse("mousedown", b.x, b.y, 1, true));
                                        setTimeout(() => {
                                            fireCgUp(bClick.x, bClick.y);
                                            SimCursor.setDragging(false);
                                            SimCursor.active = false;
                                            SimCursor.coastFrom(bClick, bClick.x - aClick.x, bClick.y - aClick.y);
                                            watchPromo();
                                            finishCgOnce();
                                        }, Math.round(14 + Math.random() * 24));
                                    }, relMs);
                                },
                                () => {
                                    SimCursor.setDragging(false);
                                    SimCursor.active = false;
                                    finishCgOnce();
                                }
                            );
                        }, midGap);
                    }, Math.round(16 + Math.random() * 26));
                    return;
                }
                SimCursor.setDragging(true);
                fireTrusted(boardEl, mkMouse("mousedown", a.x, a.y, 1, true));
                const aSlip = pressSlip(a);
                setTimeout(() => {
                    if (!isSimMouseOn()) {
                        fireCgUp(a.x, a.y);
                        SimCursor.setDragging(false);
                        SimCursor.active = false;
                        finishCgOnce();
                        return;
                    }
                    fireCgMove(aSlip.x, aSlip.y, 1);
                    dispatchCurvedMouseSteps(aSlip, b, dragMs,
                        (x, y) => fireCgMove(x, y, 1),
                        () => {
                            setTimeout(() => {
                                const bSlip = isScr ? b : { x: b.x + SimCursor._gauss() * 0.7, y: b.y + 0.4 + Math.random() * 0.8 };
                                fireCgUp(bSlip.x, bSlip.y);
                                SimCursor.setDragging(false);
                                SimCursor.active = false;
                                SimCursor.coastFrom(bSlip, bSlip.x - a.x, bSlip.y - a.y);
                                watchPromo();
                                finishCgOnce();
                            }, relMs);
                        },
                        () => {
                            fireCgUp(a.x, a.y);
                            SimCursor.setDragging(false);
                            SimCursor.active = false;
                            finishCgOnce();
                        }
                    );
                }, dwellMs);
            },
            () => {
                SimCursor.setDragging(false);
                SimCursor.active = false;
                finishCgOnce();
            }
        );
        return true;
    }

    const fireCgTouchTap = (x, y) => {
        if (!isMobileDevice() || typeof _pageWin.Touch !== "function" && typeof Touch !== "function") return;
        try {
            const TouchCtor = _pageWin.Touch || Touch;
            const TouchEvtCtor = _pageWin.TouchEvent || TouchEvent;
            const tObj = new TouchCtor({
                identifier: Date.now() % 10000,
                target: boardEl,
                clientX: x,
                clientY: y,
                pageX: x + window.scrollX,
                pageY: y + window.scrollY,
                screenX: x,
                screenY: y
            });
            const ts = new TouchEvtCtor("touchstart", { bubbles: true, cancelable: true, composed: true, touches: [tObj], targetTouches: [tObj], changedTouches: [tObj] });
            const te = new TouchEvtCtor("touchend", { bubbles: true, cancelable: true, composed: true, touches: [], targetTouches: [], changedTouches: [tObj] });
            ts._sfSim = true; te._sfSim = true;
            fireTrusted(boardEl, ts);
            if (Array.isArray(_cgDocTouchEnds) && _cgDocTouchEnds.length) {
                RT.syntheticActive = true;
                try { for (const fn of _cgDocTouchEnds.slice()) { try { fn.call(pageDoc, te); } catch (_) {} } } finally { RT.syntheticActive = false; }
            } else {
                fireTrusted(pageDoc, te);
            }
        } catch (_) {}
    };

    const runInstantClickMove = () => {
        if (isSelVisible()) {
            firePtrAndMouse(boardEl, "mousedown", "pointerdown", a.x, a.y, 1, true);
            fireCgUp(a.x, a.y);
            if (typeof PE === "function") try { fireTrusted(pageDoc, new PE("pointerup", { ...SimCursor.makeMouseInit(a.x, a.y, 0, true), pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 })); } catch (_) {}
            if (!isSelVisible()) {
                firePtrAndMouse(boardEl, "mousedown", "pointerdown", a.x, a.y, 1, true);
                fireCgUp(a.x, a.y);
                if (typeof PE === "function") try { fireTrusted(pageDoc, new PE("pointerup", { ...SimCursor.makeMouseInit(a.x, a.y, 0, true), pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 })); } catch (_) {}
            }
        } else {
            firePtrAndMouse(boardEl, "mousedown", "pointerdown", a.x, a.y, 1, true);
            fireCgUp(a.x, a.y);
            if (typeof PE === "function") try { fireTrusted(pageDoc, new PE("pointerup", { ...SimCursor.makeMouseInit(a.x, a.y, 0, true), pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 })); } catch (_) {}
            if (isMobileDevice() && !isSelVisible()) fireCgTouchTap(a.x, a.y);
        }
        firePtrAndMouse(boardEl, "mousedown", "pointerdown", b.x, b.y, 1, true);
        fireCgUp(b.x, b.y);
        if (typeof PE === "function") try { fireTrusted(pageDoc, new PE("pointerup", { ...SimCursor.makeMouseInit(b.x, b.y, 0, true), pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 })); } catch (_) {}
        if (isMobileDevice() && isSelVisible()) fireCgTouchTap(b.x, b.y);
    };

    const runTimerDragFallback = () => {
        if (document.querySelector("#promotion-choice, .promotion-choice")) return;
        if (state._pzSearchGen !== startGen || getRawBoardFEN() !== beforeSnap || !isUserTurn(getActiveGame())) return;
        firePtrAndMouse(boardEl, "mousedown", "pointerdown", a.x, a.y, 1, true);
        setTimeout(() => {
            fireCgMove(mid.x, mid.y);
            if (typeof PE === "function") try { fireTrusted(pageDoc, new PE("pointermove", { ...SimCursor.makeMouseInit(mid.x, mid.y, 1, true), pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0.5 })); } catch (_) {}
            fireCgMove(b.x, b.y);
            if (typeof PE === "function") try { fireTrusted(pageDoc, new PE("pointermove", { ...SimCursor.makeMouseInit(b.x, b.y, 1, true), pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0.5 })); } catch (_) {}
            setTimeout(() => {
                fireCgUp(b.x, b.y);
                if (typeof PE === "function") try { fireTrusted(pageDoc, new PE("pointerup", { ...SimCursor.makeMouseInit(b.x, b.y, 0, true), pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 })); } catch (_) {}
            }, 12);
        }, 12);
    };

    runInstantClickMove();
    setTimeout(runTimerDragFallback, document.hidden ? 1150 : 120);
    watchPromo();
    return true;
}

function playMove(move, isManual = false) {
    SimCursor.abortAttempt();
    SimCursor._preAimGen = (SimCursor._preAimGen || 0) + 1;
    SimCursor._preAimedFen = "";
    if (state._autoMoveTimerId) {
        clearTimeout(state._autoMoveTimerId);
        state._autoMoveTimerId = null;
    }
    const game = getActiveGame();
    if (!game || !isUserTurn(game)) {
        sfDbg("PLAY_ABORT_NOT_TURN", { move, isManual, hasGame: Boolean(game), userTurn: game ? isUserTurn(game) : false });
        return;
    }
    if (state._hoverState) {
        if (state._hoverState.move.slice(0, 4) === move.slice(0, 4)) {
            completeHoverDrop(move);
            return;
        }
        cancelHoverMove();
    }
    const from = move.substring(0, 2), to = move.substring(2, 4);
    const currentRaw = getRawBoardFEN();
    const preFen = currentRaw ? sanitizeFEN(currentRaw) : "";
    if (preFen && state.lastSentFEN && preFen.split(" ")[0] !== state.lastSentFEN.split(" ")[0]) {
        state.currentBestMove = null;
        state.lastSanitizedBoardFEN = "";
        return;
    }
    const isPz = isPuzzlePage();
    if (!isPz) {
        if (!isManual && isPremoveBlockingTurn()) return;
        if (isStartPosFen(preFen)) {
            const spPending = Boolean(state._attemptedStartPosMove && state._startPosPlayAt && (performance.now() - state._startPosPlayAt) < 2200);
            if (spPending && !isManual) return;
            state._attemptedStartPosMove = true;
            state._startPosPlayAt = performance.now();
        }
        state._lastPlayMoveAt = performance.now();
    }

    if (isCgSite()) {
        const legals = typeof game.getLegalMoves === "function" ? game.getLegalMoves() : [];
        const hasPromoChoice = legals.some(m => m.from === from && m.to === to && m.promotion);
        const promotion = hasPromoChoice ? (move.length > 4 ? move.substring(4, 5).toLowerCase() : "q") : "";
        const uci = from + to + promotion;
        const match = legals.find(m => m.from === from && m.to === to && (!promotion || String(m.promotion || "").toLowerCase() === promotion));
        if (legals.length && !match) {
            state.currentBestMove = null;
            state.lastSanitizedBoardFEN = "";
            return;
        }
        if (isPz) {
            const pzPreFen = state.lastSentFEN;
            state._pzLastPlayAt = performance.now();
            state._pzMoveLockUntil = state._pzLastPlayAt + 480;
            state._pzAttemptedMove = { fen: pzPreFen, move: uci, at: state._pzLastPlayAt };
            Visuals.onMovePlayed();
            state.currentBestMove = null;
            state.pendingManualMove = false;
            playCgDomClickMove(uci);
            setTimeout(() => {
                if (!isPuzzlePage() || !isAutoRunOn()) return;
                if (document.querySelector("#promotion-choice, .promotion-choice")) return;
                const nowRaw = getRawBoardFEN();
                if (nowRaw && sanitizeFEN(nowRaw) === pzPreFen && isUserTurn(getActiveGame())) {
                    state.lastSanitizedBoardFEN = "";
                }
            }, 550);
            return;
        }
        const sendViaWs = (attempt = 0) => {
            if (!isUserTurn(getActiveGame()) || isPremoveBlockingTurn()) {
                sfDbg("WS_SEND_ABORT", { uci, attempt, userTurn: isUserTurn(getActiveGame()), pm: isPremoveBlockingTurn() });
                return;
            }
            const liveRaw = getRawBoardFEN();
            if (liveRaw && sanitizeFEN(liveRaw).split(" ")[0] !== state.lastSentFEN.split(" ")[0]) {
                sfDbg("WS_SEND_BOARD_CHANGED", { uci });
                return;
            }
            if (_wsState.liveWs && _wsState.liveWs.readyState === 1) {
                _wsState.ack = (_wsState.ack || 0) + 1;
                sfDbg("WS_SEND_MOVE", { uci, ack: _wsState.ack, wsUrl: _wsState.liveWs.url });
                try {
                    _wsState.liveWs.send(JSON.stringify({ t: "move", d: { u: uci, a: _wsState.ack } }));
                    // Safety fallback if WS silently drops or rejects the move
                    setTimeout(() => {
                        if (isPremoveBlockingTurn() || state.isBrowsingHistory) return;
                        const nowRaw = getRawBoardFEN();
                        if (nowRaw && preFen && sanitizeFEN(nowRaw).split(" ")[0] === preFen.split(" ")[0] && isUserTurn(getActiveGame())) {
                            playCgDomClickMove(uci, false);
                        }
                    }, 650);
                } catch (_) {
                    if (!isPremoveBlockingTurn()) playCgDomClickMove(uci, false);
                }
            } else if (attempt < 6) {
                setTimeout(() => sendViaWs(attempt + 1), 80);
            } else if (!isPremoveBlockingTurn()) {
                sfDbg("WS_UNAVAILABLE_FALLBACK_CLICK", { uci, hasWs: Boolean(_wsState.liveWs), readyState: _wsState.liveWs?.readyState });
                playCgDomClickMove(uci, false);
            }
        };
        Visuals.onMovePlayed();
        state.currentBestMove = null;
        state.pendingManualMove = false;
        const myClocksCg = isSimMouseOn() ? readRawClocks(game) : null;
        const myRemCg = myClocksCg ? ((state.playingAs === 2 || preFen.split(" ")[1] === "b") ? myClocksCg.bMs : myClocksCg.wMs) : 60000;
        const scrCfgCg = state.searchTrace?.isScramble ? getScrambleConfig() : null;
        const instantScrCg = Boolean(scrCfgCg && (settings.scramblePremoveMode === "fullsend" || (scrCfgCg.minMs <= 0 && (scrCfgCg.maxMs <= 150 || (parseFloat(state.calculatedDelay) || 0) <= 0.06))));
        // Underpromotions must bypass Lichess DOM auto-queen by sending exact 5-char UCI over WS.
        const isUnderpromoCg = Boolean(promotion && promotion !== "q");
        if (!isUnderpromoCg && isSimMouseOn() && !isMobileDevice() && !document.hidden && myRemCg >= 2000 && !instantScrCg) {
            state._playMoveInFlight = performance.now();
            const started = playCgDomClickMove(uci, true, () => {
                setTimeout(() => {
                    state._playMoveInFlight = 0;
                    if (document.querySelector("#promotion-choice, .promotion-choice")) {
                        watchCgPromoChoice(uci);
                        return;
                    }
                    if (isPremoveBlockingTurn()) return;
                    const nowRaw = getRawBoardFEN();
                    const wsAlreadySent = Boolean(
                        _wsState.lastClientMove &&
                        _wsState.lastClientMove.ws === _wsState.liveWs &&
                        (performance.now() - _wsState.lastClientMove.at) < 2000 &&
                        _wsState.lastClientMove.uci?.slice(0, 4) === uci.slice(0, 4)
                    );
                    if (!state.isBrowsingHistory && nowRaw && preFen && sanitizeFEN(nowRaw).split(" ")[0] === preFen.split(" ")[0] && isUserTurn(getActiveGame())) {
                        if (!wsAlreadySent) sendViaWs();
                        setTimeout(() => {
                            const r2 = getRawBoardFEN();
                            if (r2 && preFen && !isPremoveBlockingTurn() && sanitizeFEN(r2).split(" ")[0] === preFen.split(" ")[0] && isUserTurn(getActiveGame())) {
                                state.lastSanitizedBoardFEN = "";
                            }
                        }, scrCfgCg ? 120 : 260);
                    }
                }, scrCfgCg ? 40 : 180);
            });
            if (started) return;
            state._playMoveInFlight = 0;
        }

        sendViaWs();
        return;
    }
    if (typeof game.getLegalMoves === "function") {
        const wantPromo = move.length > 4 ? move.substring(4, 5).toLowerCase() : "";
        const legals = game.getLegalMoves();
        const m = legals.find(x => x.from === from && x.to === to && (!wantPromo || !x.promotion || String(x.promotion).toLowerCase() === wantPromo))
            || legals.find(x => x.from === from && x.to === to);
        if (m) {
            if (isPz) {
                state._pzLastPlayAt = performance.now();
                state._pzMoveLockUntil = state._pzLastPlayAt + 340;
                state._pzAttemptedMove = { fen: state.lastSentFEN, move: from + to + wantPromo, at: state._pzLastPlayAt };
            }
            Visuals.onMovePlayed();
            state.currentBestMove = null;
            state.pendingManualMove = false;
            const myClocksCc = (!isPz && isSimMouseOn()) ? readRawClocks(game) : null;
            const myRemCc = myClocksCc ? ((state.playingAs === 2 || preFen.split(" ")[1] === "b") ? myClocksCc.bMs : myClocksCc.wMs) : 60000;
            const scrCfgCc = state.searchTrace?.isScramble ? getScrambleConfig() : null;
            const lowClockSkipDrag = isMobileDevice() || myRemCc < 2000 || Boolean(scrCfgCc && (myRemCc <= 8000 || settings.scramblePremoveMode === "fullsend" || (scrCfgCc.minMs <= 0 && (scrCfgCc.maxMs <= 150 || (parseFloat(state.calculatedDelay) || 0) <= 0.06))));
            const useCurvedCc = Boolean(!isPz && isSimMouseOn() && !document.hidden && !lowClockSkipDrag && state.board);
            const payload = { ...m, animate: Boolean(useCurvedCc && !state.searchTrace?.isScramble), userGenerated: true };
            const resolvedPromo = wantPromo || (m.promotion ? String(m.promotion).toLowerCase() : "");
            if (resolvedPromo) payload.promotion = resolvedPromo;
            if (useCurvedCc) {
                const rect = state.board.getBoundingClientRect();
                if (rect.width > 0 && rect.height > 0) {
                    const flipped = isBoardFlipped(state.board);
                    const sqW = rect.width / 8, sqH = rect.height / 8;
                    const fallbackStart = { x: rect.left + rect.width * (0.42 + Math.random() * 0.16), y: rect.top + rect.height * (0.42 + Math.random() * 0.16) };
                    const candStart = state._simMouse || state._lastMouse;
                    const curStart = (candStart && Number.isFinite(candStart.x) && Number.isFinite(candStart.y)) ? candStart : fallbackStart;
                    const isScr = Boolean(state.searchTrace?.isScramble);
                    const sqPt = (sq, fromRef) => {
                        const p = SimCursor.sqToClientPt(sq, 0.52, fromRef, isScr);
                        if (p) return p;
                        const f = sq.charCodeAt(0) - 97, r = parseInt(sq[1], 10) - 1;
                        const col = flipped ? (7 - f) : f;
                        const row = flipped ? r : (7 - r);
                        return { x: rect.left + (col + 0.5) * sqW, y: rect.top + (row + 0.5) * sqH };
                    };
                    const a = sqPt(from, curStart), b = sqPt(to, a);
                    const preDist = Math.hypot(a.x - curStart.x, a.y - curStart.y);
                    const dragDist = Math.hypot(b.x - a.x, b.y - a.y);
                    const fitts = (d, base, slope) => base + slope * Math.log2(1 + (Number.isFinite(d) ? d : 120) / Math.max(24, sqW));
                    const scrSpeedJit = Math.max(0.84, Math.min(1.18, SimCursor._logNorm(1.0, 0.10)));
                    const preMs = isScr
                        ? Math.min(70, Math.max(14, preDist / 4.8)) * scrSpeedJit
                        : Math.max(46, preDist / 1.85, fitts(preDist, 52, 42)) * Math.max(0.78, Math.min(1.32, SimCursor._logNorm(1.0, 0.14)));
                    const dragMs = isScr
                        ? Math.min(78, Math.max(16, dragDist / 4.5)) * scrSpeedJit
                        : Math.max(56, dragDist / 1.75, fitts(dragDist, 60, 48)) * Math.max(0.78, Math.min(1.32, SimCursor._logNorm(1.0, 0.14)));
                    const dwellMs = Math.round((isScr ? (4 + Math.random() * 5) : Math.min(72, Math.max(15, SimCursor._logNorm(29, 0.38)))) * Math.min(2.0, Math.max(0.3, parseFloat(settings.mmDwellMult) || 1.0)));
                    const relMs = isScr ? Math.round(3 + Math.random() * 4) : Math.round(Math.min(62, Math.max(12, SimCursor._logNorm(24, 0.40))));
                    const useClickClick = !isScr && dragDist > sqW * 1.2 && Math.random() < 0.24;
                    const ME = _pageWin.MouseEvent || MouseEvent;
                    const PE = _pageWin.PointerEvent || PointerEvent;
                    const fireMove = (target, x, y, btns = 0) => {
                        try {
                            const init = SimCursor.makeMouseInit(x, y, btns, true);
                            if (typeof PE === "function") {
                                const pe = new PE("pointermove", { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: btns ? 0.5 : 0 });
                                pe._sfSim = true;
                                target.dispatchEvent(pe);
                            }
                            const me = new ME("mousemove", init);
                            me._sfSim = true;
                            target.dispatchEvent(me);
                        } catch (_) {}
                    };
                    let ccMoveDone = false;
                    let ccWatchdog = 0;
                    const finishCcMove = (endPt) => {
                        if (ccMoveDone) return;
                        ccMoveDone = true;
                        if (ccWatchdog) { clearTimeout(ccWatchdog); ccWatchdog = 0; }
                        state._playMoveInFlight = 0;
                        SimCursor.setDragging(false);
                        SimCursor.active = false;
                        const liveG = getActiveGame();
                        const liveRaw = getRawBoardFEN();
                        if (liveG && isUserTurn(liveG) && !hasActivePremove(state.board) && (!liveRaw || !preFen || sanitizeFEN(liveRaw).split(" ")[0] === preFen.split(" ")[0])) {
                            if (PromoVisual.findContainers().length > 0) dismissStaleCcPromo();
                            try { liveG.move(payload); } catch (_) {}
                            if (payload.promotion) watchCcPromoChoice(from + to + payload.promotion);
                            if (!isStartPosFen(preFen)) {
                                setTimeout(() => {
                                    const rChk = getRawBoardFEN();
                                    const gChk = getActiveGame();
                                    if (gChk && isUserTurn(gChk) && !hasActivePremove(state.board) && rChk && preFen && sanitizeFEN(rChk).split(" ")[0] === preFen.split(" ")[0]) {
                                        if (PromoVisual.findContainers().length > 0) {
                                            if (payload.promotion) { watchCcPromoChoice(from + to + payload.promotion); return; }
                                            dismissStaleCcPromo();
                                        }
                                        try { gChk.move(payload); } catch (_) {}
                                        setTimeout(() => {
                                            const rChk2 = getRawBoardFEN();
                                            if (rChk2 && preFen && !hasActivePremove(state.board) && sanitizeFEN(rChk2).split(" ")[0] === preFen.split(" ")[0] && isUserTurn(getActiveGame())) {
                                                state.lastSanitizedBoardFEN = "";
                                            }
                                        }, isScr ? 75 : 160);
                                    }
                                }, isScr ? 60 : 200);
                            }
                        }
                        if (endPt) SimCursor.coastFrom(endPt, endPt.x - a.x, endPt.y - a.y);
                    };

                    const lockFen = state.lastSentFEN;
                    if (lockFen) state.lastSanitizedBoardFEN = lockFen;
                    state._playMoveInFlight = performance.now();
                    ccWatchdog = setTimeout(() => {
                        if (!ccMoveDone) finishCcMove(b);
                    }, Math.max(1200, Math.round(preMs + dwellMs + dragMs + relMs + 400)));
                    SimCursor.setDragging(false);
                    dispatchCurvedMouseSteps(curStart, a, preMs,
                        (x, y) => fireMove(state.board, x, y, 0),
                        () => {
                            if (!isSimMouseOn() || document.hidden) { finishCcMove(b); return; }
                            if (useClickClick) {
                                const aClick = { x: a.x + (0.4 + Math.random() * 1.4) * SimCursor._handSide, y: a.y + (0.6 + Math.random() * 1.6) };
                                SimCursor.setDragging(true);
                                setTimeout(() => {
                                    SimCursor.setDragging(false);
                                    fireMove(state.board, aClick.x, aClick.y, 0);
                                    if (!isSimMouseOn() || document.hidden) { finishCcMove(b); return; }
                                    const midGap = Math.round(Math.min(145, Math.max(48, SimCursor._logNorm(82, 0.28))));
                                    setTimeout(() => {
                                        if (!isSimMouseOn() || document.hidden) { finishCcMove(b); return; }
                                        dispatchCurvedMouseSteps(aClick, b, dragMs * 0.92,
                                            (x, y) => fireMove(state.board, x, y, 0),
                                            () => {
                                                setTimeout(() => {
                                                    if (!isSimMouseOn() || document.hidden) { finishCcMove(b); return; }
                                                    SimCursor.setDragging(true);
                                                    setTimeout(() => finishCcMove(b), Math.round(14 + Math.random() * 24));
                                                }, relMs);
                                            },
                                            () => finishCcMove(b)
                                        );
                                    }, midGap);
                                }, Math.round(16 + Math.random() * 26));
                                return;
                            }
                            SimCursor.setDragging(true);
                            const aSlip = { x: a.x + (0.4 + Math.random() * 1.4) * SimCursor._handSide, y: a.y + (0.6 + Math.random() * 1.6) };
                            setTimeout(() => {
                                if (!isSimMouseOn() || document.hidden) { finishCcMove(b); return; }
                                fireMove(state.board, aSlip.x, aSlip.y, 1);
                                dispatchCurvedMouseSteps(aSlip, b, dragMs,
                                    (x, y) => fireMove(state.board, x, y, 1),
                                    () => {
                                        setTimeout(() => {
                                            const bSlip = isScr ? b : { x: b.x + SimCursor._gauss() * 0.7, y: b.y + 0.4 + Math.random() * 0.8 };
                                            finishCcMove(bSlip);
                                        }, relMs);
                                    },
                                    () => finishCcMove(b)
                                );
                            }, dwellMs);
                        },
                        () => finishCcMove(b)
                    );
                    return;
                }
            }
            const promoUci = from + to + (payload.promotion || "");
            try {
                game.move(payload);
                if (payload.promotion) watchCcPromoChoice(promoUci);
            } catch (_) {
                if (!playCcDomClickMove(promoUci)) state.lastSanitizedBoardFEN = "";
            }
            if (!isStartPosFen(preFen)) {
                setTimeout(() => {
                    if (isPremoveBlockingTurn() || state.isBrowsingHistory) return;
                    const nowRaw = getRawBoardFEN();
                    if (nowRaw && preFen && sanitizeFEN(nowRaw).split(" ")[0] === preFen.split(" ")[0] && isUserTurn(getActiveGame())) {
                        if (PromoVisual.findContainers().length > 0) {
                            if (payload.promotion) { watchCcPromoChoice(promoUci); return; }
                            dismissStaleCcPromo();
                        }
                        playCcDomClickMove(promoUci);
                    }
                }, 320);
            }
            return;
        } else {
            if (playCcDomClickMove(from + to + wantPromo)) return;
            state.currentBestMove = null;
            state.lastSanitizedBoardFEN = "";
        }
    } else if (move && move.length >= 4) {
        Visuals.onMovePlayed();
        state.currentBestMove = null;
        state.pendingManualMove = false;
        playCcDomClickMove(move);
    }
}

Object.assign(exports, {
    playCgDomClickMove,
    playCcDomClickMove,
    playMove
});
