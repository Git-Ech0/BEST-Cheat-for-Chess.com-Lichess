const { RT } = require("../core/runtime.js");
const { getEngineById } = require("../engines/registry.js");
const { state, settings } = require("../core/state.js");
const { _pageWin, sfDbg, isCgSite, isMobileDevice, isPuzzlePage, isAutoRunOn, isAutoMoveOn, isSimMouseOn, isHumanModeActive, isFairyVariantContext, getActiveGame, isBoardFlipped } = require("../core/config.js");
const { getEffectiveLocalModelId } = require("../engines/engine-core.js");
const { saveSetting } = require("../core/storage.js");
const { _wsState, _cgDocMoves, _cgDocUps, _cgDocTouchEnds } = require("../hooks/ws-capture.js");
const { getRawBoardFEN, sanitizeFEN } = require("../chess/board-fen.js");
const { ChessMini } = require("../chess/chess-mini.js");
const { readRawClocks } = require("../analysis/clocks.js");
const { SoundMods } = require("../features/studio-mods.js");
const { Visuals } = require("../visuals/visual-manager.js");
const { SimCursor } = require("../visuals/sim-cursor.js");
const { PromoVisual } = require("../visuals/grade-promo-visuals.js");
const { evalToWinPct, seeCapture, simulateUciFen } = require("../engines/grader.js");
const { getScrambleConfig, getFlagOppConfig, isUserTurn } = require("../analysis/dispatch.js");
const formatLiveResult = (...args) => require("../analysis/dispatch.js").formatLiveResult(...args);
const updateUI = (...args) => require("../ui/update-ui.js").updateUI(...args);
const { dispatchCurvedMouseSteps, watchCgPromoChoice, watchCcPromoChoice, dismissStaleCcPromo, deselectBoardSelection, cancelHoverMove, completeHoverDrop, isStartPosFen, isPremoveBlockingTurn, hasActivePremove, clearPendingPremove, getActiveBoardEl, getBoardGridEl, dispatchBoardHoverPress, dispatchBoardHoverMove, dispatchBoardHoverRelease, getSqClientPt } = require("./hover-premove.js");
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

function checkBlunderGuard(move, fen) {
    if (!settings.blunderGuard || isPuzzlePage() || !move || move.length < 4 || !fen) {
        return { triggered: false, reason: "" };
    }
    const side = fen.split(" ")[1] || "w";
    const boardTurnKey = fen.split(" ").slice(0, 2).join(" ");
    const samePos = Boolean(state.lastSentFEN && state.lastSentFEN.split(" ")[0] === fen.split(" ")[0]);
    const pv1 = samePos ? state.localMultiPV?.[1] : null;
    const eqMove = (a, b) => Boolean(a && b && a.slice(0, 4) === b.slice(0, 4) && (a.length <= 4 || b.length <= 4 || a[4] === b[4]));
    const effModel = getEngineById(state._loadedModelId || getEffectiveLocalModelId());
    const isVarCtx = isFairyVariantContext(getActiveGame());
    const hasTraceWeak = Boolean(samePos && state.searchTrace && typeof state.searchTrace.wasWeakened === "boolean");
    const autoSkillWeak = hasTraceWeak ? state.searchTrace.wasWeakened : Boolean(settings.autoSkill && !isHumanModeActive());
    const isPrimaryWeakened = Boolean(
        (samePos && state.searchTrace?.wasWeakened) ||
        effModel.format === "onnx" ||
        (!isVarCtx && settings.engineMode === "local" && (
            settings.localLimitStrength ||
            (settings.localSkillLevel ?? 20) < 20 ||
            autoSkillWeak ||
            (settings.skillReduction ?? 50) > 50
        ))
    );

    const snaps = state.gradeSnapshots || {};
    const snap = snaps[fen] || Object.values(snaps).find((s) => s && s.fen && s.fen.split(" ").slice(0, 2).join(" ") === boardTurnKey) || null;
    if (snap && snap.bestMove && eqMove(snap.bestMove, move)) {
        return { triggered: false, reason: "" };
    }

    const afterSim = !String(move).includes("@") ? simulateUciFen(fen, move) : null;
    if (afterSim?.isCheckmate) {
        return { triggered: false, reason: "" };
    }

    let fullStrengthVerified = false;
    if (snap && snap.bestMove) {
        const afterFen = afterSim?.fen || "";
        const afterKey = afterFen ? afterFen.split(" ").slice(0, 2).join(" ") : "";
        const afterSnap = afterFen
            ? (snaps[afterFen] || Object.values(snaps).find((s) => s && s.fen && s.fen.split(" ").slice(0, 2).join(" ") === afterKey) || null)
            : null;
        if (afterSnap) {
            fullStrengthVerified = true;
            const chosenWin = 100 - afterSnap.winMover;
            const winLoss = Math.max(0, snap.winMover - chosenWin);
            const snapMateForMover = snap.mate ? (side === "b" ? -snap.mate : snap.mate) : 0;
            const afterMateForMover = afterSnap.mate ? (side === "b" ? -afterSnap.mate : afterSnap.mate) : 0;
            const walksIntoMate = (afterMateForMover < 0) && !(snapMateForMover < 0);
            const dropsShortMate = (snapMateForMover > 0 && snapMateForMover <= 5) && !(afterMateForMover > 0);
            if (walksIntoMate) return { triggered: true, reason: "Walks into forced mate" };
            if (dropsShortMate) return { triggered: true, reason: "Misses forced mate" };
            if (winLoss >= 15.0) return { triggered: true, reason: `-${winLoss.toFixed(0)}% win chance` };
        } else if ((snap.gap12Win || 0) >= 15.0) {
            return { triggered: true, reason: `-${snap.gap12Win.toFixed(0)}% win chance` };
        }
    }

    if (!isPrimaryWeakened && pv1 && pv1.move) {
        if (eqMove(pv1.move, move)) {
            return { triggered: false, reason: "" };
        }
        const pv1Win = evalToWinPct(pv1.type === "mate" ? null : pv1.whiteVal / 100, pv1.type === "mate" ? pv1.whiteVal : null, side);
        let chosenEntry = Object.values(state.localMultiPV || {}).find((p) => p && eqMove(p.move, move)) || null;
        if (!chosenEntry && Array.isArray(state.lastCandidates)) {
            const cand = state.lastCandidates.find((c) => c && !c.evalPending && eqMove(c.move, move));
            if (cand) {
                chosenEntry = {
                    type: cand.mate != null ? "mate" : "cp",
                    whiteVal: cand.mate != null ? cand.mate : Math.round((cand.evalWhite || 0) * 100),
                    rawVal: cand.mate != null ? (side === "b" ? -cand.mate : cand.mate) : cand.cpMover
                };
            }
        }
        if (chosenEntry) {
            fullStrengthVerified = true;
            const chosenWin = evalToWinPct(
                chosenEntry.type === "mate" ? null : chosenEntry.whiteVal / 100,
                chosenEntry.type === "mate" ? chosenEntry.whiteVal : null,
                side
            );
            const winLoss = Math.max(0, pv1Win - chosenWin);
            const walksIntoMate = (chosenEntry.type === "mate" && chosenEntry.rawVal < 0) && !(pv1.type === "mate" && pv1.rawVal < 0);
            const dropsShortMate = (pv1.type === "mate" && pv1.rawVal > 0 && pv1.rawVal <= 5) && !(chosenEntry.type === "mate" && chosenEntry.rawVal > 0);
            if (walksIntoMate) return { triggered: true, reason: "Walks into forced mate" };
            if (dropsShortMate) return { triggered: true, reason: "Misses forced mate" };
            if (winLoss >= 15.0) return { triggered: true, reason: `-${winLoss.toFixed(0)}% win chance` };
        }
    }

    if (!fullStrengthVerified && !String(move).includes("@")) {
        try {
            const cm = new ChessMini(fen);
            const bBefore = cm.b.slice();
            const ff = move.charCodeAt(0) - 97, fr = 8 - parseInt(move[1], 10);
            const tf = move.charCodeAt(2) - 97, tr = 8 - parseInt(move[3], 10);
            const fromIdx = fr * 8 + ff, toIdx = tr * 8 + tf;
            if (fromIdx >= 0 && fromIdx < 64 && toIdx >= 0 && toIdx < 64 && cm.moveUCI(move)) {
                const pVals = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
                const movedLow = bBefore[fromIdx].toLowerCase();
                const capCh = bBefore[toIdx];
                const isEp = movedLow === "p" && ff !== tf && capCh === ".";
                const capVal = isEp ? 1 : (capCh !== "." ? (pVals[capCh.toLowerCase()] || 0) : 0);
                const oppIsW = side !== "w";
                if (movedLow !== "k") {
                    const destSee = seeCapture(cm.b, toIdx, oppIsW);
                    if ((destSee - capVal) >= 3) {
                        return { triggered: true, reason: `Hangs material (-${destSee - capVal})` };
                    }
                }
                let leftHangLoss = 0;
                for (let idx = 0; idx < 64; idx++) {
                    if (idx === toIdx) continue;
                    const ch = cm.b[idx];
                    if (ch === "." || ch.toLowerCase() === "k") continue;
                    const isMine = (side === "w") ? (ch === ch.toUpperCase()) : (ch === ch.toLowerCase());
                    if (!isMine || (pVals[ch.toLowerCase()] || 0) < 3) continue;
                    const seeAfter = seeCapture(cm.b, idx, oppIsW);
                    if (seeAfter >= 3) {
                        const seeBefore = (bBefore[idx] === ch) ? seeCapture(bBefore, idx, oppIsW) : 0;
                        if (seeAfter > seeBefore && (seeAfter - Math.max(0, seeBefore) - capVal) >= 3) {
                            leftHangLoss = Math.max(leftHangLoss, seeAfter - Math.max(0, seeBefore) - capVal);
                        }
                    }
                }
                if (leftHangLoss >= 3) {
                    return { triggered: true, reason: `Leaves material hanging (-${leftHangLoss})` };
                }
            }
        } catch (_) {}
    }
    return { triggered: false, reason: "" };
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
    cancelOppTurnPrecompute();
    cancelHoverMove();
    SimCursor.abortMarkings();
    SimCursor.abortAttempt();
    SimCursor.hide();
    saveSetting("autoMove", false);
    if (state.ui?.chkMove) state.ui.chkMove.checked = false;
    if (state.ui?.rowAutoMoveOpts) state.ui.rowAutoMoveOpts.style.display = "none";
    if (state.ui?.rowMoveKeybind) state.ui.rowMoveKeybind.style.display = "flex";
    state.lastLiveResult = formatLiveResult("!!", { text: "Blunder Guard: Auto-Move Paused", color: "#f85149" }, "", `Blocked ${move} (${reason || "blunder"})`);
    playBlunderGuardAlertSound();
    updateUI();
}

function playCcVarDomClickMove(uci, boardElOverride = null, preFen = "", forceInstant = false) {
    const boardEl = boardElOverride || getActiveBoardEl();
    if (!boardEl || !uci || uci.length < 4) return false;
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
        if (holdMs > 0) setTimeout(fireUp, holdMs);
        else fireUp();
    };
    let srcTarget = null;
    let srcPt = null;
    if (isDrop) {
        const dropPiece = uci[0].toUpperCase();
        const myCol = (state.playingAs === 2 || isBoardFlipped(boardEl)) ? "6" : "5";
        srcTarget = boardEl.querySelector?.(`.TheBoard-pieces .piece[data-bank][data-piece="${dropPiece}"][data-color="${myCol}"]`) || null;
        if (!srcTarget) return false;
        const r = srcTarget.getBoundingClientRect?.();
        srcPt = (r && r.width > 0 && r.height > 0) ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : toPt;
    } else {
        const fromSq = uci.slice(0, 2).toLowerCase();
        srcPt = getSqClientPt(boardEl, fromSq, "center");
        if (!srcPt) return false;
        srcTarget = hitSqTarget(srcPt);
    }
    const useCurvedVar = Boolean(!forceInstant && isSimMouseOn() && !isMobileDevice() && !document.hidden);
    if (useCurvedVar) {
        const gridRect = getBoardGridEl(boardEl)?.getBoundingClientRect?.();
        const curStart = SimCursor.getLivePt(boardEl);
        const sqW = Math.max(24, (gridRect?.width || 440) / 8);
        const preDist = Math.hypot(srcPt.x - curStart.x, srcPt.y - curStart.y);
        const moveDist = Math.hypot(toPt.x - srcPt.x, toPt.y - srcPt.y);
        const preMs = Math.max(105, preDist / 1.35, 85 + 52 * Math.log2(1 + preDist / sqW));
        const moveMs = Math.max(120, moveDist / 1.25, 95 + 56 * Math.log2(1 + moveDist / sqW));
        const myFlight = performance.now();
        state._playMoveInFlight = myFlight;
        state._ccMovePending = null;
        const clearFlight = () => {
            if (state._playMoveInFlight === myFlight) state._playMoveInFlight = 0;
            SimCursor.setDragging(false);
            SimCursor.active = false;
        };
        const emitVarHover = (x, y) => {
            SimCursor.move(x, y, true);
        };
        // Variant boards use clean click-source -> glide -> click-dest (no stuck drag state or broken pointer capture).
        SimCursor.setDragging(false);
        dispatchCurvedMouseSteps(curStart, srcPt, preMs,
            emitVarHover,
            () => {
                if (!boardEl.isConnected || !isSimMouseOn() || !isUserTurn(getActiveGame())) { clearFlight(); return; }
                const liveSrc = isDrop ? srcTarget : hitSqTarget(srcPt);
                clickAt(liveSrc, srcPt, 34, () => {
                    if (!boardEl.isConnected || !isSimMouseOn() || !isUserTurn(getActiveGame())) { clearFlight(); return; }
                    setTimeout(() => {
                        if (!boardEl.isConnected || !isSimMouseOn() || !isUserTurn(getActiveGame())) { clearFlight(); return; }
                        dispatchCurvedMouseSteps(srcPt, toPt, moveMs,
                            emitVarHover,
                            () => {
                                if (!boardEl.isConnected || !isUserTurn(getActiveGame())) { clearFlight(); return; }
                                setTimeout(() => {
                                    if (!boardEl.isConnected) { clearFlight(); return; }
                                    clickAt(hitSqTarget(toPt), toPt, 32, () => {
                                        if (!isDrop && uci.length > 4) watchCcPromoChoice(uci);
                                        if (preFen) state._ccMovePending = { uci, preFen, at: performance.now(), isVar: true };
                                        SimCursor.coastFrom(toPt, toPt.x - srcPt.x, toPt.y - srcPt.y);
                                        clearFlight();
                                    });
                                }, 24);
                            },
                            clearFlight,
                            { kind: "move" }
                        );
                    }, 36);
                });
            },
            clearFlight,
            { kind: "move" }
        );
        return true;
    }
    clickAt(srcTarget, srcPt, 0, () => {
        setTimeout(() => {
            if (isCgSite() || !boardEl.isConnected) return;
            clickAt(hitSqTarget(toPt), toPt, 0, () => {
                if (!isDrop && uci.length > 4) watchCcPromoChoice(uci);
                if (!forceInstant && preFen) state._ccMovePending = { uci, preFen, at: performance.now(), isVar: true };
            });
        }, 32);
    });
    return true;
}

function playCcDomClickMove(uci) {
    const boardEl = getActiveBoardEl();
    if (!boardEl || !uci || uci.length < 4) return false;
    if (boardEl.classList?.contains?.("TheBoard-layers") || /^[pnbrq]@[a-h][1-8]$/i.test(uci)) {
        return playCcVarDomClickMove(uci, boardEl);
    }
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
        const isFs = Boolean((state.searchTrace?.isFlagOpp && getFlagOppConfig().maxMs <= 200) || (state.searchTrace?.isScramble && settings.scramblePremoveMode === "fullsend"));
        const scrSpeedJit = Math.max(0.84, Math.min(1.18, SimCursor._logNorm(1.0, 0.10)));
        const preMs = isFs
            ? Math.min(22, Math.max(8, preDist / 16.0))
            : (isScr
                ? Math.min(42, Math.max(10, preDist / 7.0)) * scrSpeedJit
                : Math.max(135, preDist / 1.15, fitts(preDist, 105, 68)) * Math.max(0.84, Math.min(1.22, SimCursor._logNorm(1.0, 0.12))));
        const dragMs = isFs
            ? Math.min(26, Math.max(10, dragDist / 15.0))
            : (isScr
                ? Math.min(48, Math.max(12, dragDist / 6.5)) * scrSpeedJit
                : Math.max(155, dragDist / 1.05, fitts(dragDist, 118, 76)) * Math.max(0.84, Math.min(1.22, SimCursor._logNorm(1.0, 0.12))));
        const dwellMs = isFs ? 1 : Math.round((isScr ? (2 + Math.random() * 3) : Math.min(78, Math.max(24, SimCursor._logNorm(42, 0.32)))) * Math.min(2.0, Math.max(0.3, parseFloat(settings.mmDwellMult) || 1.0)));
        const relMs = isFs ? 1 : (isScr ? Math.round(2 + Math.random() * 2) : Math.round(Math.min(64, Math.max(18, SimCursor._logNorm(32, 0.32)))));
        const useClickClick = false;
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
                        },
                        { kind: "drag", noSettle: isScr, ultraFast: isFs }
                    );
                }, dwellMs);
            },
            () => {
                SimCursor.setDragging(false);
                SimCursor.active = false;
                finishCgOnce();
            },
            { kind: "move", noSettle: isScr, ultraFast: isFs }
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
        if (document.querySelector("#promotion-choice, .promotion-choice")) return;
        if (state._pzSearchGen !== startGen || getRawBoardFEN() !== beforeSnap || !isUserTurn(getActiveGame())) return;
        firePtrAndMouse(boardEl, "mousedown", "pointerdown", a.x, a.y, 1, true);
        setTimeout(() => {
            fireCgMove(mid.x, mid.y);
            fireTrusted(pageDoc, mkPtr("pointermove", mid.x, mid.y, 1, true));
            fireCgMove(b.x, b.y);
            fireTrusted(pageDoc, mkPtr("pointermove", b.x, b.y, 1, true));
            setTimeout(() => {
                fireCgUp(b.x, b.y);
                fireTrusted(pageDoc, mkPtr("pointerup", b.x, b.y, 0, true));
            }, 12);
        }, 12);
    };

    runInstantClickMove();
    setTimeout(runTimerDragFallback, document.hidden ? 1150 : 120);
    watchPromo();
    return true;
}

function playMove(move, isManual = false) {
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
    if (preFen && state.lastSentFEN && preFen.split(" ")[0] !== state.lastSentFEN.split(" ")[0]) {
        if (state._hoverState) cancelHoverMove({ smooth: false });
        state.currentBestMove = null;
        state.lastSanitizedBoardFEN = "";
        return;
    }
    const isPz = isPuzzlePage();
    if (!isManual && !isPz && settings.blunderGuard && isAutoMoveOn() && preFen) {
        const bg = checkBlunderGuard(move, preFen);
        if (bg.triggered) {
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
            if (liveRaw && sanitizeFEN(liveRaw).split(" ")[0] !== state.lastSentFEN.split(" ")[0]) {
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
                setTimeout(() => {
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
                    if (!state.isBrowsingHistory && nowRaw && preFen && sanitizeFEN(nowRaw).split(" ")[0] === preFen.split(" ")[0] && isUserTurn(getActiveGame())) {
                        if (!wsAlreadySent) sendViaWs();
                        setTimeout(() => {
                            const r2 = getRawBoardFEN();
                            if (r2 && preFen && !isPremoveBlockingTurn() && sanitizeFEN(r2).split(" ")[0] === preFen.split(" ")[0] && isUserTurn(getActiveGame())) {
                                state.lastSanitizedBoardFEN = "";
                            }
                        }, scrCfgCg ? 80 : 260);
                    }
                }, scrCfgCg ? 15 : 180);
            });
            if (started) return;
            state._playMoveInFlight = 0;
        }

        sendViaWs();
        return;
    }
    if (game._isCcVarProxy) {
        Visuals.onMovePlayed();
        state.currentBestMove = null;
        state.pendingManualMove = false;
        const ok = playCcVarDomClickMove(move, game.getBoardEl?.() || state.board, preFen, false);
        if (!ok) state.lastSanitizedBoardFEN = "";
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
                    const preDist = Math.hypot(a.x - curStart.x, a.y - curStart.y);
                    const dragDist = Math.hypot(b.x - a.x, b.y - a.y);
                    const fitts = (d, base, slope) => base + slope * Math.log2(1 + (Number.isFinite(d) ? d : 120) / Math.max(24, sqW));
                    const scrSpeedJit = Math.max(0.84, Math.min(1.18, SimCursor._logNorm(1.0, 0.10)));
                    const preMs = isFullSendCc
                        ? Math.min(22, Math.max(8, preDist / 16.0))
                        : (isScr
                            ? Math.min(42, Math.max(10, preDist / 7.0)) * scrSpeedJit
                            : Math.max(135, preDist / 1.15, fitts(preDist, 105, 68)) * Math.max(0.84, Math.min(1.22, SimCursor._logNorm(1.0, 0.12))));
                    const dragMs = isFullSendCc
                        ? Math.min(26, Math.max(10, dragDist / 15.0))
                        : (isScr
                            ? Math.min(48, Math.max(12, dragDist / 6.5)) * scrSpeedJit
                            : Math.max(155, dragDist / 1.05, fitts(dragDist, 118, 76)) * Math.max(0.84, Math.min(1.22, SimCursor._logNorm(1.0, 0.12))));
                    const dwellMs = isFullSendCc ? 1 : Math.round((isScr ? (2 + Math.random() * 3) : Math.min(78, Math.max(24, SimCursor._logNorm(42, 0.32)))) * Math.min(2.0, Math.max(0.3, parseFloat(settings.mmDwellMult) || 1.0)));
                    const relMs = isFullSendCc ? 1 : (isScr ? Math.round(2 + Math.random() * 2) : Math.round(Math.min(64, Math.max(18, SimCursor._logNorm(32, 0.32)))));
                    const promoUciCc = from + to + (payload.promotion || "");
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
                        const liveG = getActiveGame();
                        const liveRaw = getRawBoardFEN();
                        const preBoard = preFen ? preFen.split(" ")[0] : "";
                        const liveBoard = liveRaw ? sanitizeFEN(liveRaw).split(" ")[0] : "";
                        if (commitFallback && liveG && isUserTurn(liveG) && !hasActivePremove(state.board) && (!liveBoard || !preBoard || liveBoard === preBoard)) {
                            if (PromoVisual.findContainers().length > 0) dismissStaleCcPromo();
                            try { liveG.move(payload); } catch (_) {}
                            if (payload.promotion) watchCcPromoChoice(promoUciCc);
                            if (!isStartPosFen(preFen)) {
                                // Unthrottled tickWorker fallback if the tab goes hidden right after drag completes.
                                state._ccMovePending = { uci: promoUciCc, preFen, at: performance.now() };
                            }
                        } else if (!isStartPosFen(preFen) && liveBoard && preBoard && liveBoard === preBoard) {
                            state._ccMovePending = { uci: promoUciCc, preFen, at: performance.now() };
                        }
                        if (dropPt) SimCursor.coastFrom(dropPt, dropPt.x - a.x, dropPt.y - a.y);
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
                    SimCursor.setDragging(false);
                    dispatchCurvedMouseSteps(curStart, a, preMs,
                        (x, y) => dispatchBoardHoverMove(state.board, { x, y }, 0),
                        () => {
                            if (!isSimMouseOn() || document.hidden) { finishCcMove(b); return; }
                            SimCursor.setDragging(true);
                            dispatchBoardHoverPress(state.board, a, from);
                            ccPressed = true;
                            const aSlip = { x: a.x + (0.4 + Math.random() * 1.4) * SimCursor._handSide, y: a.y + (0.6 + Math.random() * 1.6) };
                            setTimeout(() => {
                                if (!isSimMouseOn() || document.hidden) { finishCcMove(b); return; }
                                dispatchBoardHoverMove(state.board, aSlip, 1);
                                dispatchCurvedMouseSteps(aSlip, b, dragMs,
                                    (x, y) => dispatchBoardHoverMove(state.board, { x, y }, 1),
                                    () => {
                                        setTimeout(() => {
                                            const bSlip = isScr ? b : { x: b.x + SimCursor._gauss() * 0.7, y: b.y + 0.4 + Math.random() * 0.8 };
                                            finishCcMove(bSlip);
                                        }, relMs);
                                    },
                                    () => finishCcMove(b),
                                    { kind: "drag", noSettle: isScr, ultraFast: isFullSendCc }
                                );
                            }, dwellMs);
                        },
                        () => finishCcMove(b),
                        { kind: "move", noSettle: isScr, ultraFast: isFullSendCc }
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
                // Retry via unthrottled mainLoop/tickWorker (including move 1 on vs-bots) so silent move drops never stall.
                state._ccMovePending = { uci: promoUci, preFen, at: performance.now() };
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
    checkBlunderGuard,
    triggerBlunderGuardPause,
    playCgDomClickMove,
    playCcVarDomClickMove,
    playCcDomClickMove,
    playMove
});
