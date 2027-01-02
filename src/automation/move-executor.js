const { RT } = require("../core/runtime.js");
const { state, settings } = require("../core/state.js");
const { _pageWin, sfDbg, isWcSite, isCgSite, isMobileDevice, isPuzzlePage, isAutoRunOn, isSimMouseOn, isSilentOn, getMainBoardEl, isCcPartnerBoardEl, getActiveGame, isBoardFlipped } = require("../core/config.js");
const { saveSetting } = require("../core/storage.js");
const { _wsState, _cgDocMoves, _cgDocUps, _cgDocTouchEnds } = require("../hooks/ws-capture.js");
const { stripFenPocket, getRawBoardFEN, sanitizeFEN } = require("../chess/board-fen.js");
const findCcBughouseHandPieceEl = (...args) => require("../chess/cc-variants-adapter.js").findCcBughouseHandPieceEl(...args);
const { readRawClocks } = require("../analysis/clocks.js");
const { SoundMods } = require("../features/studio-mods.js");
const { Visuals } = require("../visuals/visual-manager.js");
const { SimCursor } = require("../visuals/sim-cursor.js");
const { isBlunderGuardActive, isGradeGuarded, PromoVisual } = require("../visuals/grade-promo-visuals.js");
const { PV, MultiBest } = require("../visuals/pv-multibest.js");
const { predictMoveGrade } = require("../engines/grader.js");
const { getScrambleConfig, getFlagOppConfig, isUserTurn } = require("../analysis/dispatch.js");
const formatLiveResult = (...args) => require("../analysis/dispatch.js").formatLiveResult(...args);
const updateUI = (...args) => require("../ui/update-ui.js").updateUI(...args);
const { nextExecToken, isExecActive, computeDragTiming, dispatchCurvedMouseSteps, watchCgPromoChoice, watchCcPromoChoice, dismissStaleCcPromo, deselectBoardSelection, cancelHoverMove, completeHoverDrop, isStartPosFen, isPremoveBlockingTurn, hasActivePremove, clearPendingPremove, getActiveBoardEl, getBoardGridEl, dispatchBoardHoverPress, dispatchBoardHoverMove, dispatchBoardHoverRelease, getSqClientPt } = require("./hover-premove.js");
const cancelOppTurnPrecompute = (...args) => require("./precompute.js").cancelOppTurnPrecompute(...args);

function playBlunderGuardAlertSound() {
    try { SoundMods.play("lowTime"); } catch (_) {}
    try {
        const AudioCtx = _pageWin.AudioContext || _pageWin.webkitAudioContext || (typeof AudioContext === "function" ? AudioContext : null);
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const now = ctx.currentTime;
        const playTone = (freq, startOff, dur) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "triangle";
            osc.frequency.setValueAtTime(freq, now + startOff);
            gain.gain.setValueAtTime(0.001, now + startOff);
            gain.gain.exponentialRampToValueAtTime(0.14, now + startOff + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.001, now + startOff + dur);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now + startOff);
            osc.stop(now + startOff + dur + 0.02);
        };
        playTone(660, 0, 0.11);
        playTone(440, 0.13, 0.18);
        setTimeout(() => { try { ctx.close(); } catch (_) {} }, 500);
    } catch (_) {}
}

function checkBlunderGuard(move, fen, opts = null) {
    if (!isBlunderGuardActive() || !move || move.length < 4 || !fen) {
        return { triggered: false, reason: "", grade: null };
    }
    const pred = predictMoveGrade(move, fen, opts || undefined);
    if (!pred?.meta || !isGradeGuarded(pred.meta.code)) {
        return { triggered: false, reason: "", grade: pred?.meta || null };
    }
    const extra = pred.winLoss >= 1
        ? `-${pred.winLoss.toFixed(0)}% win`
        : (pred.hangLoss >= 3 ? `Hangs -${pred.hangLoss}` : "");
    const reason = extra ? `${pred.meta.label} (${extra})` : pred.meta.label;
    return { triggered: true, reason, grade: pred.meta };
}

function findSafeUnguardedMove(fen, blockedMove = "", poolOverride = null) {
    if (!fen || !isBlunderGuardActive()) return null;
    const blocked = String(blockedMove || "").toLowerCase();
    const boardTurnKey = String(fen).split(" ").slice(0, 2).join(" ");
    const samePos = Boolean(state.lastSentFEN && state.lastSentFEN.split(" ").slice(0, 2).join(" ") === boardTurnKey);
    const mpv = samePos ? (state.localMultiPV || {}) : {};
    const mpvEntries = Object.keys(mpv)
        .map((k) => parseInt(k, 10))
        .filter((n) => Number.isFinite(n) && n > 0)
        .sort((a, b) => a - b)
        .map((k) => mpv[k])
        .filter((p) => p && p.move);
    const pvMap = new Map();
    for (const p of mpvEntries) {
        if (!pvMap.has(p.move.toLowerCase())) pvMap.set(p.move.toLowerCase(), p);
    }
    const side = (fen.split(" ")[1] || "w");
    const pool = [];
    const seen = new Set();
    const pushCand = (c) => {
        const mv = c?.move;
        if (!mv || typeof mv !== "string" || mv.length < 4) return;
        const key = mv.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        pool.push(c);
    };
    if (Array.isArray(poolOverride)) poolOverride.forEach(pushCand);
    if (samePos && Array.isArray(state.lastCandidates)) state.lastCandidates.forEach(pushCand);
    for (const p of mpvEntries) {
        pushCand({
            move: p.move,
            evalWhite: p.type === "mate" ? null : (typeof p.whiteVal === "number" ? (p.whiteVal / 100) : null),
            mate: p.type === "mate" ? p.whiteVal : (p.mate ?? null),
            cpMover: p.cpMover,
            side,
            evalPending: Boolean(p.evalPending)
        });
    }
    const snaps = state.gradeSnapshots || {};
    const snap = snaps[fen] || Object.values(snaps).find((s) => s && s.fen && s.fen.split(" ").slice(0, 2).join(" ") === boardTurnKey) || null;
    const ordered = [];
    const orderedSeen = new Set();
    const pushOrdered = (c) => {
        const mv = c?.move;
        if (!mv || typeof mv !== "string" || mv.length < 4) return;
        const key = mv.toLowerCase();
        if (orderedSeen.has(key)) return;
        orderedSeen.add(key);
        ordered.push(c);
    };
    // Always prioritize the full-strength grader's bestMove over weakened/pending candidates.
    if (snap?.bestMove) {
        const snapCand = {
            move: snap.bestMove,
            evalWhite: snap.evalWhite != null ? parseFloat(snap.evalWhite) : null,
            mate: snap.mate ?? null,
            side,
            evalPending: false
        };
        pushCand(snapCand);
        pushOrdered(snapCand);
    }
    for (const c of pool) pushOrdered(c);
    if (!ordered.length) return null;
    const { ChessMini } = require("../chess/chess-mini.js");
    const { predictMoveGrade } = require("../engines/grader.js");
    let unverifiedFallback = null;
    for (const cand of ordered) {
        if (blocked && cand.move.toLowerCase() === blocked) continue;
        try {
            if (!String(cand.move).includes("@") && !new ChessMini(fen).moveUCI(cand.move)) continue;
        } catch (_) {}
        const pred = predictMoveGrade(cand.move, fen, { cand, allCands: pool });
        if (pred?.meta && isGradeGuarded(pred.meta.code)) continue;
        const pick = {
            move: cand.move,
            cand,
            allCands: pool,
            pvObj: pvMap.get(cand.move.toLowerCase()) || null
        };
        if (pred?.verified || (snap?.bestMove && cand.move.toLowerCase() === snap.bestMove.toLowerCase()) || !cand.evalPending) {
            return pick;
        }
        if (!unverifiedFallback) unverifiedFallback = pick;
    }
    return unverifiedFallback;
}

function triggerBlunderGuardPause(move, reason) {
    if (state._autoMoveTimerId) {
        clearTimeout(state._autoMoveTimerId);
        state._autoMoveTimerId = null;
    }
    const curRaw = getRawBoardFEN();
    const curClean = curRaw ? sanitizeFEN(curRaw) : "";
    const pauseFen = curClean || state.lastSentFEN || "";
    state._blunderGuardPausedFen = pauseFen;
    if (pauseFen) state.lastSanitizedBoardFEN = pauseFen;
    state.currentBestMove = null;
    state._playMoveInFlight = 0;
    state.pendingManualMove = false;
    state._siteMouseDown = false;
    Visuals.removeByType("bestmove");
    Visuals.removeByType("analysis");
    PV.clear();
    if (settings.showMultiBest) MultiBest.draw();
    PromoVisual.draw();
    cancelOppTurnPrecompute();
    cancelHoverMove();
    SimCursor.abortMarkings();
    SimCursor.abortAttempt();
    if (!isSimMouseOn()) SimCursor.hide();
    // Keep Auto-Move active so Blunder Guard filters guarded moves without disabling automation.
    const autoOn = Boolean(settings.autoMove);
    const title = autoOn ? "Blunder Guard: Move Filtered (Auto-Move Active)" : "Blunder Guard: Move Blocked";
    state.lastLiveResult = formatLiveResult("!!", { text: title, color: "#f85149" }, "", `Blocked ${move} (${reason || "guarded grade"})`);
    playBlunderGuardAlertSound();
    updateUI();
}

function playCcVarDomClickMove(uci, boardElOverride = null, preFen = "", forceInstant = false, forceDrag = false) {
    const boardEl = boardElOverride || getActiveBoardEl();
    if (!boardEl || !uci || uci.length < 4) return false;
    const isWc = isWcSite();
    SimCursor.abortMarkings();
    SimCursor.abortAttempt();
    SimCursor.cancelCoast();
    SimCursor.cancelIdle();
    const isDrop = /^[pnbrq]@[a-h][1-8]$/i.test(uci);
    const toSq = uci.slice(2, 4).toLowerCase();
    const toPt = getSqClientPt(boardEl, toSq, "center");
    if (!toPt) return false;
    const isOwnOverlay = (el) => Boolean(el && (el === state._shadowMount || el === state._simCursorMount || el.closest?.(".board-highlight, .board-pv-arrow, .board-multibest-el, .sf-overlay, .cg-bot-native")));
    const hitSqTarget = (pt) => {
        try {
            const el = document.elementFromPoint?.(pt.x, pt.y);
            if (el && !isOwnOverlay(el) && (el === boardEl || boardEl.contains?.(el))) return el;
        } catch (_) {}
        return getBoardGridEl(boardEl) || boardEl;
    };
    const clickAt = (target, pt, holdMs = 0, afterUp = null) => {
        if (!target || !pt) { if (afterUp) afterUp(); return; }
        const init0 = { ...SimCursor.makeMouseInit(pt.x, pt.y, 0, true), button: 0, buttons: 0 };
        const init1 = { ...init0, buttons: 1 };
        const fireDown = () => {
            RT.syntheticActive = true;
            try {
                const pd = SimCursor.createPointerEvent("pointerdown", { ...init1, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0.5 });
                if (pd) target.dispatchEvent(pd);
                const md = SimCursor.createMouseEvent("mousedown", init1);
                if (md) target.dispatchEvent(md);
            } catch (_) {} finally {
                RT.syntheticActive = false;
            }
        };
        const fireUp = () => {
            RT.syntheticActive = true;
            try {
                const pu = SimCursor.createPointerEvent("pointerup", { ...init0, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
                if (pu) target.dispatchEvent(pu);
                const mu = SimCursor.createMouseEvent("mouseup", init0);
                if (mu) target.dispatchEvent(mu);
                const ck = SimCursor.createMouseEvent("click", init0);
                if (ck) target.dispatchEvent(ck);
            } catch (_) {} finally {
                RT.syntheticActive = false;
            }
            if (afterUp) afterUp();
        };
        fireDown();
        if (holdMs > 0 && !document.hidden) setTimeout(fireUp, holdMs);
        else fireUp();
    };
    let srcTarget = null;
    let srcPt = null;
    if (isDrop) {
        const dropPiece = uci[0].toUpperCase();
        const fenTurn = (preFen || state.lastSentFEN || state.lastSeenFEN || "").split(" ")[1];
        const isBlk = (fenTurn === "b" || fenTurn === "w")
            ? (fenTurn === "b")
            : ((state.playingAs === 1 || state.playingAs === 2) ? (state.playingAs === 2) : isBoardFlipped(boardEl));
        const myCol = isBlk ? "6" : "5";
        srcTarget = boardEl.querySelector?.(`.TheBoard-pieces .piece[data-bank][data-piece="${dropPiece}"][data-color="${myCol}"]`)
            || findCcBughouseHandPieceEl(dropPiece, isBlk, boardEl)
            || null;
        if (!srcTarget) return false;
        const r = srcTarget.getBoundingClientRect?.();
        srcPt = (r && r.width > 0 && r.height > 0) ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : toPt;
    } else {
        const fromSq = uci.slice(0, 2).toLowerCase();
        srcPt = getSqClientPt(boardEl, fromSq, "center");
        if (!srcPt) return false;
        srcTarget = hitSqTarget(srcPt);
    }
    const execTok = nextExecToken();
    if (forceDrag && !isDrop) {
        const dragFlight = performance.now();
        state._playMoveInFlight = dragFlight;
        const clearDragFlight = () => { if (state._playMoveInFlight === dragFlight) state._playMoveInFlight = 0; };
        const emitDrag = (type, pType, pt, btns) => {
            const init = { ...SimCursor.makeMouseInit(pt.x, pt.y, btns, true), button: 0, buttons: btns };
            RT.syntheticActive = true;
            try {
                const pe = SimCursor.createPointerEvent(pType, { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: btns ? 0.5 : 0 });
                if (pe) srcTarget.dispatchEvent(pe);
                const me = SimCursor.createMouseEvent(type, init);
                if (me) srcTarget.dispatchEvent(me);
            } catch (_) {} finally {
                RT.syntheticActive = false;
            }
        };
        emitDrag("mousedown", "pointerdown", srcPt, 1);
        const step = (frac) => ({ x: srcPt.x + (toPt.x - srcPt.x) * frac, y: srcPt.y + (toPt.y - srcPt.y) * frac });
        const finishDrag = () => {
            if (!boardEl.isConnected || !isExecActive(execTok)) { emitDrag("mouseup", "pointerup", srcPt, 0); clearDragFlight(); return; }
            emitDrag("mousemove", "pointermove", step(0.45), 1);
            emitDrag("mousemove", "pointermove", step(0.85), 1);
            emitDrag("mousemove", "pointermove", toPt, 1);
            emitDrag("mouseup", "pointerup", toPt, 0);
            clearDragFlight();
            if (uci.length > 4) {
                if (isWc) require("../chess/worldchess-adapter.js").watchWcPromoChoice(uci);
                else watchCcPromoChoice(uci);
            }
        };
        if (document.hidden) finishDrag();
        else setTimeout(finishDrag, 24);
        return true;
    }
    const useCurvedVar = Boolean(!forceInstant && isSimMouseOn() && !isMobileDevice() && !document.hidden);
    if (useCurvedVar) {
        const isScrVar = Boolean(state.searchTrace?.isScramble);
        const gridRect = getBoardGridEl(boardEl)?.getBoundingClientRect?.();
        const curStart = SimCursor.getLivePt(boardEl);
        const vt = computeDragTiming(curStart, srcPt, toPt, gridRect?.width || 440, { kind: "variant", isScramble: isScrVar });
        const myFlight = performance.now();
        state._playMoveInFlight = myFlight;
        state._ccMovePending = null;
        const clearFlight = () => {
            if (state._playMoveInFlight === myFlight) state._playMoveInFlight = 0;
            SimCursor.setDragging(false);
            SimCursor.active = false;
        };
        const varIsCurrent = () => boardEl.isConnected && isExecActive(execTok, { checkSim: true });
        const emitVarHover = (x, y) => { if (varIsCurrent()) SimCursor.move(x, y, true); };
        const runVarGap = (fn, ms) => (document.hidden ? fn() : setTimeout(fn, ms));
        SimCursor.setDragging(false);
        dispatchCurvedMouseSteps(curStart, srcPt, vt.preMs,
            emitVarHover,
            () => {
                if (!varIsCurrent()) { clearFlight(); return; }
                const liveSrc = isDrop ? srcTarget : hitSqTarget(srcPt);
                clickAt(liveSrc, srcPt, vt.dwellMs, () => {
                    if (!varIsCurrent()) { clearFlight(); return; }
                    runVarGap(() => {
                        if (!varIsCurrent()) { clearFlight(); return; }
                        dispatchCurvedMouseSteps(srcPt, toPt, vt.dragMs,
                            emitVarHover,
                            () => {
                                if (!boardEl.isConnected || !isExecActive(execTok)) { clearFlight(); return; }
                                runVarGap(() => {
                                    if (!boardEl.isConnected || !isExecActive(execTok)) { clearFlight(); return; }
                                    clickAt(hitSqTarget(toPt), toPt, vt.relMs, () => {
                                        if (!isDrop && uci.length > 4) {
                                            if (isWc) require("../chess/worldchess-adapter.js").watchWcPromoChoice(uci);
                                            else watchCcPromoChoice(uci);
                                        }
                                        if (preFen) state._ccMovePending = { uci, preFen, at: performance.now(), isVar: true, isWc };
                                        SimCursor.coastFrom(toPt, toPt.x - srcPt.x, toPt.y - srcPt.y);
                                        clearFlight();
                                    });
                                }, isScrVar ? 8 : 24);
                            },
                            clearFlight,
                            { kind: "move", noSettle: isScrVar, isCurrent: varIsCurrent }
                        );
                    }, isScrVar ? 8 : 36);
                });
            },
            clearFlight,
            { kind: "move", noSettle: isScrVar, isCurrent: varIsCurrent }
        );
        return true;
    }
    const fastFlight = performance.now();
    state._playMoveInFlight = fastFlight;
    const clearFastFlight = () => { if (state._playMoveInFlight === fastFlight) state._playMoveInFlight = 0; };
    const finishFastClick = () => {
        if (isCgSite() || !boardEl.isConnected || !isExecActive(execTok)) { clearFastFlight(); return; }
        clickAt(hitSqTarget(toPt), toPt, 0, () => {
            clearFastFlight();
            if (!isDrop && uci.length > 4) {
                if (isWc) require("../chess/worldchess-adapter.js").watchWcPromoChoice(uci);
                else watchCcPromoChoice(uci);
            }
            if (!forceInstant && preFen) state._ccMovePending = { uci, preFen, at: performance.now(), isVar: true, isWc };
        });
    };
    clickAt(srcTarget, srcPt, 0, () => {
        if (document.hidden) finishFastClick();
        else setTimeout(finishFastClick, 32);
    });
    return true;
}

function playCcDomClickMove(uci, preFen = "") {
    const boardEl = getActiveBoardEl();
    if (!boardEl || !uci || uci.length < 4) return false;
    if (boardEl.classList?.contains?.("TheBoard-layers") || /^[pnbrq]@[a-h][1-8]$/i.test(uci)) {
        return playCcVarDomClickMove(uci, boardEl, preFen);
    }
    const fromSq = uci.slice(0, 2), toSq = uci.slice(2, 4);
    const fromPt = getSqClientPt(boardEl, fromSq, "center");
    const toPt = getSqClientPt(boardEl, toSq, "center");
    if (!fromPt || !toPt) return false;
    const execTok = nextExecToken();
    const myFlight = performance.now();
    state._playMoveInFlight = myFlight;
    const completeCcClick = () => {
        if (state._playMoveInFlight === myFlight) state._playMoveInFlight = 0;
        if (isCgSite() || !boardEl.isConnected || !isExecActive(execTok)) return;
        dispatchBoardHoverPress(boardEl, toPt, toSq, false);
        dispatchBoardHoverRelease(boardEl, toPt, uci, true, toSq, false);
        if (uci.length > 4) watchCcPromoChoice(uci);
    };
    dispatchBoardHoverPress(boardEl, fromPt, fromSq, false);
    dispatchBoardHoverRelease(boardEl, fromPt, null, true, fromSq, false);
    if (document.hidden) completeCcClick();
    else setTimeout(completeCcClick, 20);
    return true;
}

function playCgDomClickMove(move, curved = false, onFinished = null) {
    if (!move || move.length < 4 || String(move).includes("@")) return false;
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
    const curStart = isSimMouseOn() ? SimCursor.getLivePt(boardEl) : { x: rect.left + rect.width * (0.42 + Math.random() * 0.16), y: rect.top + rect.height * (0.42 + Math.random() * 0.16) };
    const isScr = Boolean(state.searchTrace?.isScramble || state.searchTrace?.isFlagOpp);
    const a = curved ? (SimCursor.sqToClientPt(move.slice(0, 2), 0.52, curStart, isScr) || sqCenter(move.slice(0, 2), true)) : sqCenter(move.slice(0, 2), false);
    const b = curved ? (SimCursor.sqToClientPt(move.slice(2, 4), 0.52, a, isScr) || sqCenter(move.slice(2, 4), true)) : sqCenter(move.slice(2, 4), false);
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const beforeSnap = getRawBoardFEN();
    const startGen = state._pzSearchGen;
    const execTok = nextExecToken();
    const pageDoc = _pageWin.document || document;

    const fireTrusted = (target, evObj) => {
        if (!target || !evObj) return;
        RT.syntheticActive = true;
        try { target.dispatchEvent(evObj); } finally { RT.syntheticActive = false; }
    };

    const mkMouse = (type, x, y, btns, bubble = true) =>
        SimCursor.createMouseEvent(type, SimCursor.makeMouseInit(x, y, btns, bubble));

    const mkPtr = (type, x, y, btns, bubble = true) =>
        SimCursor.createPointerEvent(type, { ...SimCursor.makeMouseInit(x, y, btns, bubble), pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: btns ? 0.5 : 0 });

    const firePtrAndMouse = (target, mType, pType, x, y, btns, bubble = true) => {
        const pe = mkPtr(pType, x, y, btns, bubble);
        if (pe) fireTrusted(target, pe);
        fireTrusted(target, mkMouse(mType, x, y, btns, bubble));
    };

    const isSelVisible = () => {
        const selEl = boardEl.querySelector("square.selected");
        return Boolean(selEl && selEl.style.display !== "none" && getComputedStyle(selEl).display !== "none");
    };

    const dispatchCgDoc = (list, evObj) => {
        if (!evObj) return false;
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

    const watchPromo = () => { watchCgPromoChoice(move); };

    if (curved) {
        const isFs = Boolean((state.searchTrace?.isFlagOpp && getFlagOppConfig().maxMs <= 200) || (state.searchTrace?.isScramble && settings.scramblePremoveMode === "fullsend"));
        const cgT = computeDragTiming(curStart, a, b, rect.width, { isScramble: isScr, fullSend: isFs });
        const { preMs, dragMs, dwellMs, relMs } = cgT;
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
        sfDbg("CG_CLICK_CURVED_START", { move, preMs: Math.round(preMs), dragMs: Math.round(dragMs), cgMovesHooks: _cgDocMoves.length, cgUpsHooks: _cgDocUps.length });
        cgWatchdog = setTimeout(() => {
            if (!cgDoneSent) {
                sfDbg("CG_CLICK_WATCHDOG_FIRED", { move });
                SimCursor.setDragging(false);
                SimCursor.active = false;
                finishCgOnce();
            }
        }, Math.round(preMs + dragMs + 900));

        const runCgStep = (fn, ms) => (document.hidden ? fn() : setTimeout(fn, ms));
        SimCursor.setDragging(false);
        const cgIsCurrent = () => !cgDoneSent && isExecActive(execTok, { checkSim: true });
        dispatchCurvedMouseSteps(curStart, a, preMs,
            (x, y) => { if (cgIsCurrent()) fireTrusted(boardEl, mkMouse("mousemove", x, y, 0, true)); },
            () => {
                if (!cgIsCurrent()) { finishCgOnce(); return; }
                if (isSelVisible()) deselectBoardSelection(boardEl);
                SimCursor.setDragging(true);
                fireTrusted(boardEl, mkMouse("mousedown", a.x, a.y, 1, true));
                const aSlip = pressSlip(a);
                runCgStep(() => {
                    if (!cgIsCurrent()) {
                        fireCgUp(a.x, a.y);
                        SimCursor.setDragging(false);
                        SimCursor.active = false;
                        finishCgOnce();
                        return;
                    }
                    fireCgMove(aSlip.x, aSlip.y, 1);
                    dispatchCurvedMouseSteps(aSlip, b, dragMs,
                        (x, y) => { if (!cgDoneSent) fireCgMove(x, y, 1); },
                        () => {
                            runCgStep(() => {
                                if (!isExecActive(execTok, { checkTurn: false })) {
                                    fireCgUp(a.x, a.y);
                                    SimCursor.setDragging(false);
                                    SimCursor.active = false;
                                    finishCgOnce();
                                    return;
                                }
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
                        },
                        { kind: "drag", noSettle: isScr, ultraFast: isFs, isCurrent: () => !cgDoneSent && isExecActive(execTok, { checkTurn: false }) }
                    );
                }, dwellMs);
            },
            () => {
                SimCursor.setDragging(false);
                SimCursor.active = false;
                finishCgOnce();
            },
            { kind: "move", noSettle: isScr, ultraFast: isFs, isCurrent: cgIsCurrent }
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
            fireTrusted(pageDoc, mkPtr("pointerup", a.x, a.y, 0, true));
            if (!isSelVisible()) {
                firePtrAndMouse(boardEl, "mousedown", "pointerdown", a.x, a.y, 1, true);
                fireCgUp(a.x, a.y);
                fireTrusted(pageDoc, mkPtr("pointerup", a.x, a.y, 0, true));
            }
        } else {
            firePtrAndMouse(boardEl, "mousedown", "pointerdown", a.x, a.y, 1, true);
            fireCgUp(a.x, a.y);
            fireTrusted(pageDoc, mkPtr("pointerup", a.x, a.y, 0, true));
            if (isMobileDevice() && !isSelVisible()) fireCgTouchTap(a.x, a.y);
        }
        firePtrAndMouse(boardEl, "mousedown", "pointerdown", b.x, b.y, 1, true);
        fireCgUp(b.x, b.y);
        fireTrusted(pageDoc, mkPtr("pointerup", b.x, b.y, 0, true));
        if (isMobileDevice() && isSelVisible()) fireCgTouchTap(b.x, b.y);
    };

    const runTimerDragFallback = () => {
        if (!isExecActive(execTok)) return;
        if (document.querySelector("#promotion-choice, .promotion-choice")) return;
        if (state._pzSearchGen !== startGen || stripFenPocket(sanitizeFEN(getRawBoardFEN() || "")) !== stripFenPocket(sanitizeFEN(beforeSnap || ""))) return;
        firePtrAndMouse(boardEl, "mousedown", "pointerdown", a.x, a.y, 1, true);
        const finishDrag = () => {
            fireCgUp(b.x, b.y);
            fireTrusted(pageDoc, mkPtr("pointerup", b.x, b.y, 0, true));
        };
        const moveDrag = () => {
            if (!isExecActive(execTok)) { fireCgUp(a.x, a.y); return; }
            fireCgMove(mid.x, mid.y);
            fireTrusted(pageDoc, mkPtr("pointermove", mid.x, mid.y, 1, true));
            fireCgMove(b.x, b.y);
            fireTrusted(pageDoc, mkPtr("pointermove", b.x, b.y, 1, true));
            if (document.hidden) finishDrag();
            else setTimeout(finishDrag, 12);
        };
        if (document.hidden) moveDrag();
        else setTimeout(moveDrag, 12);
    };

    runInstantClickMove();
    setTimeout(runTimerDragFallback, document.hidden ? 1150 : 120);
    watchPromo();
    return true;
}

function playMove(move, isManual = false, _bgDepth = 0) {
    SimCursor.abortMarkings();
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
    // Ensure any lingering premove drag or verification timer is cleanly stopped before taking over the board/cursor.
    if (state._premoveState || state._premovePending) {
        cancelOppTurnPrecompute();
        clearPendingPremove();
    }
    const from = move.substring(0, 2), to = move.substring(2, 4);
    const currentRaw = getRawBoardFEN();
    const preFen = currentRaw ? sanitizeFEN(currentRaw) : "";
    if (preFen && state.lastSentFEN && stripFenPocket(preFen) !== stripFenPocket(state.lastSentFEN)) {
        if (state._hoverState) cancelHoverMove({ smooth: false });
        state.currentBestMove = null;
        state.lastSanitizedBoardFEN = "";
        if (game._isCcFogProxy) {
            state._lastFogSentKey = "";
            state._lastFogBestKey = "";
            state._lastFogMoveRetry = null;
        }
        return;
    }
    const isPz = isPuzzlePage();
    if (!isPz && isBlunderGuardActive(game) && preFen) {
        const bg = checkBlunderGuard(move, preFen);
        if (bg.triggered) {
            if (!isManual && _bgDepth < 1) {
                const safeAlt = findSafeUnguardedMove(preFen, move);
                if (safeAlt?.move && safeAlt.move.toLowerCase() !== move.toLowerCase()) {
                    state._blunderGuardPausedFen = "";
                    state.currentBestMove = safeAlt.move;
                    state.hudMove = safeAlt.move;
                    if (safeAlt.pvObj?.pv) state.currentPV = safeAlt.pvObj.pv.split(" ");
                    else if (Array.isArray(safeAlt.pvObj?.continuationArr) && safeAlt.pvObj.continuationArr.length) state.currentPV = safeAlt.pvObj.continuationArr.slice();
                    else state.currentPV = [safeAlt.move];
                    if (!isSilentOn()) {
                        Visuals.add(safeAlt.move, "bestmove");
                        PV.update(state.currentPV);
                        PromoVisual.draw();
                    }
                    playMove(safeAlt.move, false, _bgDepth + 1);
                    return;
                }
            }
            triggerBlunderGuardPause(move, bg.reason);
            return;
        }
    }
    if (state._hoverState) {
        if (state._hoverState.move.slice(0, 4) === move.slice(0, 4)) {
            completeHoverDrop(move, { isManual });
            return;
        }
        // Smoothly cancel the hovered piece and play the real move right after release so it never teleports or snaps awkwardly.
        cancelHoverMove({ smooth: true, onDone: () => playMove(move, isManual) });
        return;
    }
    SimCursor.clearThinkMarkings(getActiveBoardEl(), { skipDomClear: isCgSite() });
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
        const isDropMove = /^[pnbrq]@[a-h][1-8]$/i.test(move);
        const legals = isDropMove ? [] : (typeof game.getLegalMoves === "function" ? game.getLegalMoves() : []);
        const hasPromoChoice = !isDropMove && legals.some(m => m.from === from && m.to === to && m.promotion);
        const promotion = hasPromoChoice ? (move.length > 4 ? move.substring(4, 5).toLowerCase() : "q") : "";
        const uci = isDropMove ? (move[0].toUpperCase() + move.slice(1).toLowerCase()) : (from + to + promotion);
        const match = isDropMove ? null : legals.find(m => m.from === from && m.to === to && (!promotion || String(m.promotion || "").toLowerCase() === promotion));
        if (legals.length && !match) {
            state.currentBestMove = null;
            state.lastSanitizedBoardFEN = "";
            return;
        }
        if (isPz) {
            const pzPreFen = state.lastSentFEN;
            const nowPzCg = performance.now();
            state._pzLastPlayAt = nowPzCg;
            state._pzAttemptedMove = { fen: pzPreFen, move: uci, at: nowPzCg };
            Visuals.onMovePlayed();
            state.currentBestMove = null;
            state.pendingManualMove = false;
            const useCurvedCgPz = Boolean(isSimMouseOn() && !isMobileDevice() && !document.hidden);
            if (useCurvedCgPz) {
                const pzCgFlightId = nowPzCg;
                state._playMoveInFlight = pzCgFlightId;
                state._pzMoveLockUntil = nowPzCg + 1200;
                const started = playCgDomClickMove(uci, true, () => {
                    if (state._playMoveInFlight === pzCgFlightId) state._playMoveInFlight = 0;
                    state._pzMoveLockUntil = performance.now() + 260;
                    setTimeout(() => {
                        if (!isPuzzlePage() || !isAutoRunOn()) return;
                        if (document.querySelector("#promotion-choice, .promotion-choice")) return;
                        const nowRaw = getRawBoardFEN();
                        if (nowRaw && sanitizeFEN(nowRaw) === pzPreFen && isUserTurn(getActiveGame())) {
                            state.lastSanitizedBoardFEN = "";
                        }
                    }, 350);
                });
                if (started) return;
                if (state._playMoveInFlight === pzCgFlightId) state._playMoveInFlight = 0;
            }
            state._pzMoveLockUntil = nowPzCg + 480;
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
            if (liveRaw && state.lastSentFEN && stripFenPocket(sanitizeFEN(liveRaw)) !== stripFenPocket(state.lastSentFEN)) {
                sfDbg("WS_SEND_BOARD_CHANGED", { uci });
                return;
            }
            if (_wsState.liveWs && _wsState.liveWs.readyState === 1) {
                _wsState.ack = (_wsState.ack || 0) + 1;
                sfDbg("WS_SEND_MOVE", { uci, ack: _wsState.ack, wsUrl: _wsState.liveWs.url });
                try {
                    _wsState.liveWs.send(JSON.stringify({ t: "move", d: { u: uci, a: _wsState.ack } }));
                    // Retry via unthrottled mainLoop/tickWorker so background-tab setTimeout throttling never drops fallback.
                    state._wsMovePending = { uci, preFen, at: performance.now() };
                } catch (_) {
                    if (!isPremoveBlockingTurn()) playCgDomClickMove(uci, false);
                }
            } else if (!document.hidden && attempt < 6) {
                setTimeout(() => sendViaWs(attempt + 1), 80);
            } else if (!isPremoveBlockingTurn()) {
                sfDbg("WS_UNAVAILABLE_FALLBACK_CLICK", { uci, hidden: Boolean(document.hidden), hasWs: Boolean(_wsState.liveWs), readyState: _wsState.liveWs?.readyState });
                playCgDomClickMove(uci, false);
            }
        };
        Visuals.onMovePlayed();
        state.currentBestMove = null;
        state.pendingManualMove = false;
        const myClocksCg = isSimMouseOn() ? readRawClocks(game) : null;
        const myRemCg = myClocksCg ? ((state.playingAs === 2 || preFen.split(" ")[1] === "b") ? myClocksCg.bMs : myClocksCg.wMs) : 60000;
        const scrCfgCg = state.searchTrace?.isScramble ? getScrambleConfig() : null;
        const flagCfgCg = state.searchTrace?.isFlagOpp ? getFlagOppConfig() : null;
        const isFullSendCg = Boolean(scrCfgCg && settings.scramblePremoveMode === "fullsend");
        const instantScrCg = Boolean(
            (!isFullSendCg && scrCfgCg && (myRemCg <= 8000 || scrCfgCg.maxMs <= 200 || (scrCfgCg.minMs <= 0 && (parseFloat(state.calculatedDelay) || 0) <= 0.12))) ||
            (flagCfgCg && flagCfgCg.maxMs <= 200)
        );
        // Underpromotions must bypass Lichess DOM auto-queen by sending exact 5-char UCI over WS.
        const isUnderpromoCg = Boolean(promotion && promotion !== "q");
        const minRemMouseCg = isFullSendCg ? 400 : 2000;
        if (!isDropMove && !isUnderpromoCg && isSimMouseOn() && !isMobileDevice() && !document.hidden && myRemCg >= minRemMouseCg && !instantScrCg) {
            const myCgFlightId = performance.now();
            state._playMoveInFlight = myCgFlightId;
            const started = playCgDomClickMove(uci, true, () => {
                const afterCgCurved = () => {
                    if (state._playMoveInFlight === myCgFlightId) state._playMoveInFlight = 0;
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
                    if (!state.isBrowsingHistory && nowRaw && preFen && stripFenPocket(sanitizeFEN(nowRaw)) === stripFenPocket(preFen) && isUserTurn(getActiveGame())) {
                        if (!wsAlreadySent) sendViaWs();
                        if (!document.hidden) {
                            setTimeout(() => {
                                const r2 = getRawBoardFEN();
                                if (r2 && preFen && !isPremoveBlockingTurn() && stripFenPocket(sanitizeFEN(r2)) === stripFenPocket(preFen) && isUserTurn(getActiveGame())) {
                                    state.lastSanitizedBoardFEN = "";
                                }
                            }, scrCfgCg ? 80 : 260);
                        }
                    }
                };
                if (document.hidden) afterCgCurved();
                else setTimeout(afterCgCurved, scrCfgCg ? 15 : 180);
            });
            if (started) return;
            state._playMoveInFlight = 0;
        }

        sendViaWs();
        return;
    }
    if (game._isWcProxy) {
        Visuals.onMovePlayed();
        state.currentBestMove = null;
        state.pendingManualMove = false;
        const targetBoard = game.getBoardEl?.() || state.board || getMainBoardEl();
        if (!targetBoard) { state.lastSanitizedBoardFEN = ""; return; }
        const fromSq = from.toLowerCase();
        const toSq = to.toLowerCase();
        const promo = move.length > 4 ? move.slice(4, 5).toLowerCase() : "";
        const uciWc = fromSq + toSq + promo;
        const rect = targetBoard.getBoundingClientRect?.();
        if (rect && rect.width > 0 && rect.height > 0 && isSimMouseOn() && !isMobileDevice() && !document.hidden) {
            const curStart = SimCursor.getLivePt(targetBoard);
            const isScrWc = Boolean(state.searchTrace?.isScramble || state.searchTrace?.isFlagOpp);
            const a = SimCursor.sqToClientPt(fromSq, 0.50, curStart, isScrWc) || getSqClientPt(targetBoard, fromSq, "center");
            const b = SimCursor.sqToClientPt(toSq, 0.50, a, isScrWc) || getSqClientPt(targetBoard, toSq, "center");
            if (a && b) {
                const { preMs, dragMs, dwellMs, relMs } = computeDragTiming(curStart, a, b, rect.width, { isScramble: isScrWc });
                const execTok = nextExecToken();
                const wcFlight = performance.now();
                let wcPressed = false;
                let wcDone = false;
                const finishWc = (endPt) => {
                    if (wcDone) return;
                    wcDone = true;
                    if (wcWatchdog) { clearTimeout(wcWatchdog); wcWatchdog = 0; }
                    if (state._playMoveInFlight === wcFlight) state._playMoveInFlight = 0;
                    const dropPt = endPt || b;
                    if (wcPressed) {
                        wcPressed = false;
                        dispatchBoardHoverMove(targetBoard, dropPt, 1);
                        dispatchBoardHoverRelease(targetBoard, dropPt, promo ? uciWc : null, false, toSq);
                    }
                    SimCursor.setDragging(false);
                    SimCursor.active = false;
                    SimCursor.coastFrom(dropPt, dropPt.x - a.x, dropPt.y - a.y);
                    if (preFen) state._ccMovePending = { uci: uciWc, preFen, at: performance.now(), isWc: true, tryClickFallback: true };
                };
                state._playMoveInFlight = wcFlight;
                let wcWatchdog = setTimeout(() => { if (!wcDone) finishWc(b); }, Math.max(1200, Math.round(preMs + dwellMs + dragMs + relMs + 450)));
                SimCursor.setDragging(false);
                const wcIsCurrent = () => !wcDone && targetBoard.isConnected && isExecActive(execTok, { checkSim: true });
                dispatchCurvedMouseSteps(curStart, a, preMs,
                    (x, y) => { if (wcIsCurrent()) dispatchBoardHoverMove(targetBoard, { x, y }, 0); },
                    () => {
                        if (!wcIsCurrent()) { finishWc(b); return; }
                        SimCursor.setDragging(true);
                        dispatchBoardHoverPress(targetBoard, a, fromSq);
                        wcPressed = true;
                        const aSlip = { x: a.x + (0.4 + Math.random() * 1.2) * SimCursor._handSide, y: a.y + (0.5 + Math.random() * 1.4) };
                        setTimeout(() => {
                            if (!wcIsCurrent()) { finishWc(b); return; }
                            dispatchBoardHoverMove(targetBoard, aSlip, 1);
                            dispatchCurvedMouseSteps(aSlip, b, dragMs,
                                (x, y) => { if (!wcDone) dispatchBoardHoverMove(targetBoard, { x, y }, 1); },
                                () => {
                                    setTimeout(() => {
                                        const bSlip = isScrWc ? b : { x: b.x + SimCursor._gauss() * 0.65, y: b.y + 0.4 + Math.random() * 0.7 };
                                        finishWc(bSlip);
                                    }, relMs);
                                },
                                () => finishWc(b),
                                { kind: "drag", noSettle: isScrWc, isCurrent: () => !wcDone }
                            );
                        }, dwellMs);
                    },
                    () => finishWc(b),
                    { kind: "move", noSettle: isScrWc, isCurrent: wcIsCurrent }
                );
                return;
            }
        }
        const okWc = playCcVarDomClickMove(uciWc, targetBoard, preFen, true, true);
        if (okWc && preFen) state._ccMovePending = { uci: uciWc, preFen, at: performance.now(), isWc: true, tryClickFallback: true };
        else if (!okWc) state.lastSanitizedBoardFEN = "";
        return;
    }
    if (game._isCcVarProxy || /^[pnbrq]@[a-h][1-8]$/i.test(move)) {
        Visuals.onMovePlayed();
        state.currentBestMove = null;
        state.pendingManualMove = false;
        const rawTarget = game.getBoardEl?.() || state.board;
        const targetBoard = (rawTarget && !isCcPartnerBoardEl(rawTarget)) ? rawTarget : getMainBoardEl();
        const ok = playCcVarDomClickMove(move, targetBoard, preFen, false);
        if (!ok) {
            state.lastSanitizedBoardFEN = "";
            if (game._isCcFogProxy) {
                state._lastFogBestKey = "";
                state._lastFogSentKey = "";
            }
        }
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
            const flagCfgCc = state.searchTrace?.isFlagOpp ? getFlagOppConfig() : null;
            const isFullSendCc = Boolean(scrCfgCc && settings.scramblePremoveMode === "fullsend");
            const lowClockSkipDrag = isMobileDevice() || myRemCc < (isFullSendCc ? 400 : 2000) || Boolean((!isFullSendCc && scrCfgCc && (myRemCc <= 10000 || scrCfgCc.maxMs <= 200 || (scrCfgCc.minMs <= 0 && (parseFloat(state.calculatedDelay) || 0) <= 0.12))) || (flagCfgCc && flagCfgCc.maxMs <= 200));
            const useCurvedCc = Boolean(isSimMouseOn() && !document.hidden && !lowClockSkipDrag && state.board);
            const payload = { ...m, animate: Boolean(useCurvedCc && !state.searchTrace?.isScramble), userGenerated: true };
            const resolvedPromo = wantPromo || (m.promotion ? String(m.promotion).toLowerCase() : "");
            if (resolvedPromo) payload.promotion = resolvedPromo;
            if (useCurvedCc) {
                const rect = state.board.getBoundingClientRect();
                if (rect.width > 0 && rect.height > 0) {
                    const flipped = isBoardFlipped(state.board);
                    const sqW = rect.width / 8, sqH = rect.height / 8;
                    const curStart = SimCursor.getLivePt(state.board);
                    const isScr = Boolean(state.searchTrace?.isScramble || state.searchTrace?.isFlagOpp);
                    const sqPt = (sq, fromRef) => {
                        const p = SimCursor.sqToClientPt(sq, 0.52, fromRef, isScr);
                        if (p) return p;
                        const f = sq.charCodeAt(0) - 97, r = parseInt(sq[1], 10) - 1;
                        const col = flipped ? (7 - f) : f;
                        const row = flipped ? r : (7 - r);
                        return { x: rect.left + (col + 0.5) * sqW, y: rect.top + (row + 0.5) * sqH };
                    };
                    const a = sqPt(from, curStart), b = sqPt(to, a);
                    const ccT = computeDragTiming(curStart, a, b, rect.width, { isScramble: isScr, fullSend: isFullSendCc });
                    const { preMs, dragMs, dwellMs, relMs } = ccT;
                    const promoUciCc = from + to + (payload.promotion || "");
                    const execTok = nextExecToken();
                    let ccPressed = false;
                    let ccMoveDone = false;
                    let ccWatchdog = 0;
                    const myCcFlightId = performance.now();
                    const finishCcMove = (endPt, commitFallback = true) => {
                        if (ccMoveDone) return;
                        ccMoveDone = true;
                        if (ccWatchdog) { clearTimeout(ccWatchdog); ccWatchdog = 0; }
                        if (state._playMoveInFlight === myCcFlightId) state._playMoveInFlight = 0;
                        const dropPt = endPt || b;
                        if (ccPressed) {
                            ccPressed = false;
                            dispatchBoardHoverMove(state.board, dropPt, 1);
                            dispatchBoardHoverRelease(state.board, dropPt, payload.promotion ? promoUciCc : null, false, to);
                        }
                        SimCursor.setDragging(false);
                        SimCursor.active = false;
                        if (dropPt) SimCursor.coastFrom(dropPt, dropPt.x - a.x, dropPt.y - a.y);
                        if (!commitFallback) return;
                        // Give Chess.com's drag handler a short beat to commit before falling back to game.move() (avoids double-submits).
                        const commitCcFallback = () => {
                            if (!isExecActive(execTok)) return;
                            const liveG = getActiveGame();
                            const liveRaw = getRawBoardFEN();
                            const preBoard = preFen ? stripFenPocket(preFen) : "";
                            const liveBoard = liveRaw ? stripFenPocket(sanitizeFEN(liveRaw)) : "";
                            if (liveG && isUserTurn(liveG) && !hasActivePremove(state.board) && (!liveBoard || !preBoard || liveBoard === preBoard)) {
                                if (PromoVisual.findContainers().length > 0) dismissStaleCcPromo();
                                let okFb = false;
                                try {
                                    const rFb = liveG.move(payload);
                                    okFb = rFb !== false && rFb !== null;
                                } catch (_) { okFb = false; }
                                if (payload.promotion) watchCcPromoChoice(promoUciCc);
                                if (!isStartPosFen(preFen)) {
                                    state._ccMovePending = { uci: promoUciCc, preFen, at: performance.now(), confirmed: okFb };
                                }
                            }
                        };
                        if (document.hidden) commitCcFallback();
                        else setTimeout(commitCcFallback, isScr ? 25 : 70);
                    };

                    const lockFen = state.lastSentFEN;
                    if (lockFen) state.lastSanitizedBoardFEN = lockFen;
                    state._playMoveInFlight = myCcFlightId;
                    if (isPz) {
                        state._pzMoveLockUntil = Math.max(state._pzMoveLockUntil || 0, myCcFlightId + Math.round(preMs + dwellMs + dragMs + relMs + 280));
                    }
                    ccWatchdog = setTimeout(() => {
                        if (!ccMoveDone) finishCcMove(b);
                    }, Math.max(1200, Math.round(preMs + dwellMs + dragMs + relMs + 400)));
                    const runCcStep = (fn, ms) => (document.hidden ? fn() : setTimeout(fn, ms));
                    SimCursor.setDragging(false);
                    const ccIsCurrent = () => !ccMoveDone && isSimMouseOn() && !document.hidden;
                    dispatchCurvedMouseSteps(curStart, a, preMs,
                        (x, y) => { if (ccIsCurrent()) dispatchBoardHoverMove(state.board, { x, y }, 0); },
                        () => {
                            if (!ccIsCurrent()) { finishCcMove(b); return; }
                            SimCursor.setDragging(true);
                            dispatchBoardHoverPress(state.board, a, from);
                            ccPressed = true;
                            const aSlip = { x: a.x + (0.4 + Math.random() * 1.4) * SimCursor._handSide, y: a.y + (0.6 + Math.random() * 1.6) };
                            runCcStep(() => {
                                if (!ccIsCurrent()) { finishCcMove(b); return; }
                                dispatchBoardHoverMove(state.board, aSlip, 1);
                                dispatchCurvedMouseSteps(aSlip, b, dragMs,
                                    (x, y) => { if (!ccMoveDone) dispatchBoardHoverMove(state.board, { x, y }, 1); },
                                    () => {
                                        runCcStep(() => {
                                            const bSlip = isScr ? b : { x: b.x + SimCursor._gauss() * 0.7, y: b.y + 0.4 + Math.random() * 0.8 };
                                            finishCcMove(bSlip);
                                        }, relMs);
                                    },
                                    () => finishCcMove(b),
                                    { kind: "drag", noSettle: isScr, ultraFast: isFullSendCc, isCurrent: () => !ccMoveDone && !document.hidden }
                                );
                            }, dwellMs);
                        },
                        () => finishCcMove(b),
                        { kind: "move", noSettle: isScr, ultraFast: isFullSendCc, isCurrent: ccIsCurrent }
                    );
                    return;
                }
            }
            const promoUci = from + to + (payload.promotion || "");
            let movedOk = false;
            try {
                const res = game.move(payload);
                movedOk = res !== false && res !== null;
                if (payload.promotion) watchCcPromoChoice(promoUci);
            } catch (_) {
                movedOk = false;
            }
            if (!movedOk) {
                try {
                    const minimal = { from, to, animate: false };
                    if (payload.promotion) minimal.promotion = payload.promotion;
                    const res2 = game.move(minimal);
                    movedOk = res2 !== false && res2 !== null;
                    if (payload.promotion) watchCcPromoChoice(promoUci);
                } catch (_) {
                    movedOk = false;
                }
            }
            if (!movedOk) {
                if (!playCcDomClickMove(promoUci)) state.lastSanitizedBoardFEN = "";
            }
            if (preFen) {
                // Retry via unthrottled mainLoop/tickWorker; confirmed moves get a wider lag window to prevent double-clicks.
                state._ccMovePending = { uci: promoUci, preFen, at: performance.now(), confirmed: movedOk };
            }
            return;
        } else {
            // Never fall back to DOM-clicking an empty square or opponent's piece when game.getLegalMoves() rejects a move.
            let fromIsOpponent = false;
            if (preFen && !/^[pnbrq]@[a-h][1-8]$/i.test(move) && /^[a-h][1-8]$/i.test(from)) {
                const { fenToBoard64 } = require("../chess/board-fen.js");
                const b64Chk = fenToBoard64(preFen);
                const fIdx = (8 - parseInt(from[1], 10)) * 8 + (from.toLowerCase().charCodeAt(0) - 97);
                const ch = (b64Chk && fIdx >= 0 && fIdx < 64) ? b64Chk[fIdx] : ".";
                const myIsW = (state.playingAs === 2) ? false : ((state.playingAs === 1) ? true : ((preFen.split(" ")[1] || "w") !== "b"));
                if (ch === "." || (myIsW ? ch !== ch.toUpperCase() : ch !== ch.toLowerCase())) {
                    fromIsOpponent = true;
                }
            }
            if (!fromIsOpponent && playCcDomClickMove(from + to + wantPromo, preFen)) return;
            state.currentBestMove = null;
            state.lastSanitizedBoardFEN = "";
        }
    } else if (move && move.length >= 4) {
        Visuals.onMovePlayed();
        state.currentBestMove = null;
        state.pendingManualMove = false;
        playCcDomClickMove(move, preFen);
    }
}

Object.assign(exports, {
    checkBlunderGuard,
    findSafeUnguardedMove,
    triggerBlunderGuardPause,
    playCgDomClickMove,
    playCcVarDomClickMove,
    playCcDomClickMove,
    playMove
});
