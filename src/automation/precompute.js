const { getEngineById } = require("../engines/registry.js");
const { state, settings } = require("../core/state.js");
const { isPuzzlePage, isAutoMoveOn, isSimMouseOn, getActiveDepth, getActiveGame, detectActiveVariant } = require("../core/config.js");
const { isAttackedBy, fenToBoard64 } = require("../chess/board-fen.js");
const { ChessMini } = require("../chess/chess-mini.js");
const { getClockTimesMs, isValidStandardFen } = require("../analysis/clocks.js");
const { Visuals, isLiveGameActive } = require("../visuals/visual-manager.js");
const { isSilentOn } = require("../core/config.js");
const { isOverlayHidden } = require("../features/cosmetics-streamer.js");
const { SimCursor } = require("../visuals/sim-cursor.js");
const { gmRequest } = require("../engines/cache-download.js");
const { isBlunderGuardActive, isGradeGuarded } = require("../visuals/grade-promo-visuals.js");
const { seeCapture, predictMoveGrade } = require("../engines/grader.js");
const { analyzeMoveFeatures, getLatestEvalForYou, computeAutoSkillElo } = require("../analysis/human-gradient.js");
const { getScrambleConfig, isFlagOppActive, computeSmartScrambleBudget, isUserTurn } = require("../analysis/dispatch.js");
const { getActiveBoardEl, getOffBoardCancelPt, dispatchBoardHoverMove, dispatchBoardHoverRelease, deselectBoardSelection, isStartPosFen, hasActivePremove, clearPendingPremove, startHoverMove, tryPremoveMove } = require("./hover-premove.js");

function cancelOppTurnPrecompute() {
    state._precomputeGen = (state._precomputeGen || 0) + 1;
    state._cgPremoveRetried = false;
    if (state._precomputeLocalJob) {
        const j = state._precomputeLocalJob;
        state._precomputeLocalJob = null;
        try { if (state.localEngine) state.localEngine.postMessage("stop"); } catch (_) {}
        if (j.resolve) j.resolve(null);
    }
    if (state._precomputeGraderJob) {
        const gj = state._precomputeGraderJob;
        state._precomputeGraderJob = null;
        if (gj.resolve) gj.resolve(null);
    }
    if (state._maiaPrecomputeReq) {
        const mr = state._maiaPrecomputeReq;
        state._maiaPrecomputeReq = null;
        if (mr.resolve) mr.resolve(null);
    }
    if (state._precomputeCloudReq) {
        try { state._precomputeCloudReq.abort(); } catch (_) {}
        state._precomputeCloudReq = null;
    }
    if (state._premovePending) {
        clearPendingPremove();
    }
    if (state._premoveState) {
        const pm = state._premoveState;
        pm.aborted = true;
        if (pm.stepTimer) { clearTimeout(pm.stepTimer); pm.stepTimer = 0; }
        if (pm.verifyTimer) { clearTimeout(pm.verifyTimer); pm.verifyTimer = 0; }
        state._premoveState = null;
        if (!state._playMoveInFlight && !state._hoverState) {
            SimCursor._moveGen = (SimCursor._moveGen || 0) + 1;
        }
        if (pm.pressed && pm.boardEl) {
            pm.pressed = false;
            const cancelPt = getOffBoardCancelPt(pm.boardEl, pm.fromPt);
            dispatchBoardHoverMove(pm.boardEl, cancelPt, 1);
            dispatchBoardHoverRelease(pm.boardEl, cancelPt, null);
            deselectBoardSelection(pm.boardEl, pm.fromSq || null, pm.fromPt);
        }
        if (!pm.released && pm.oppFen && state._pmAttemptedOppFen === pm.oppFen) {
            state._pmAttemptedOppFen = "";
        }
        if (!state._playMoveInFlight && !state._hoverState) {
            SimCursor.setDragging(false);
            SimCursor.active = false;
        }
    }
}

function probeLocalSfPrecompute(fenStr, depth, gen, timeoutMs = 1800) {
    return new Promise((resolve) => {
        if (gen !== state._precomputeGen || !state.localEngine || state.engineStatus !== "ready" || state.isLocalSearching || state.isThinking || state._pendingFenceToken) {
            resolve(null);
            return;
        }
        let settled = false;
        const finish = (v) => {
            if (settled) return;
            settled = true;
            clearTimeout(tid);
            resolve(v);
        };
        const job = { resolve: finish, cp1: null, cp2: null };
        const tid = setTimeout(() => {
            if (state._precomputeLocalJob === job) {
                state._precomputeLocalJob = null;
                state.isLocalSearching = false;
                try { state.localEngine?.postMessage("stop"); } catch (_) {}
            }
            finish(null);
        }, timeoutMs);
        state._precomputeLocalJob = job;
        state.isLocalSearching = true;
        if (state._lastMultiPV !== 1) {
            state.localEngine.postMessage("setoption name MultiPV value 1");
            state._lastMultiPV = 1;
        }
        state.localEngine.postMessage(`position fen ${fenStr}`);
        state.localEngine.postMessage(`go depth ${depth}`);
    });
}

function probeGraderPrecompute(fenStr, depth, gen, timeoutMs = 1800) {
    return new Promise((resolve) => {
        if (gen !== state._precomputeGen || !state.graderEngine || !state.graderReady || state.graderSearching) {
            resolve(null);
            return;
        }
        let settled = false;
        const finish = (v) => {
            if (settled) return;
            settled = true;
            clearTimeout(tid);
            resolve(v);
        };
        const job = { resolve: finish, cp1: null, cp2: null };
        const tid = setTimeout(() => {
            if (state._precomputeGraderJob === job) {
                state._precomputeGraderJob = null;
                state.graderSearching = false;
                try { state.graderEngine?.postMessage("stop"); } catch (_) {}
            }
            finish(null);
        }, timeoutMs);
        state._precomputeGraderJob = job;
        state.graderSearching = true;
        state.graderEngine.postMessage(`position fen ${fenStr}`);
        state.graderEngine.postMessage(`go depth ${depth}`);
    });
}

function probeMaiaPrecompute(fenStr, gen, timeoutMs = 1800) {
    return new Promise((resolve) => {
        // Allow one concurrent probe in normal mode (reqId-isolated), but never pile up >=2 un-abortable predicts on the worker.
        if (gen !== state._precomputeGen || !state.localEngine || state.engineStatus !== "ready" || (state._maiaInFlight || 0) >= 2) {
            resolve(null);
            return;
        }
        let settled = false;
        let reqId = 0;
        const finish = (v) => {
            if (settled) return;
            settled = true;
            clearTimeout(tid);
            resolve(v);
        };
        const tid = setTimeout(() => {
            if (state._maiaPrecomputeReq?.reqId === reqId) state._maiaPrecomputeReq = null;
            finish(null);
        }, timeoutMs);
        // Allocate a unique ID without replacing the active foreground request.
        reqId = (state._maiaRequestSeq = (state._maiaRequestSeq || 0) + 1);
        if (state._maiaPrecomputeReq?.resolve) state._maiaPrecomputeReq.resolve(null);
        state._maiaPrecomputeReq = { reqId, resolve: finish };
        let elo = Math.min(2600, Math.max(600, Number(settings.localMaiaElo) || 1500));
        if (settings.autoSkill) {
            elo = Math.min(2600, Math.max(600, computeAutoSkillElo(getLatestEvalForYou(fenStr))));
        }
        const { getContiguousPriorFens } = require("../analysis/local-analyze.js");
        const priorFens = getContiguousPriorFens(fenStr, state.fenHistory, 6);
        state._maiaInFlight = (state._maiaInFlight || 0) + 1;
        try {
            state.localEngine.postMessage({ type: "predict", reqId, fen: fenStr, priorFens, selfElo: elo, oppoElo: elo });
        } catch (_) {
            state._maiaInFlight = Math.max(0, (state._maiaInFlight || 0) - 1);
            if (state._maiaPrecomputeReq?.reqId === reqId) state._maiaPrecomputeReq = null;
            finish(null);
        }
    });
}

function probeCloudPrecompute(fenStr, depth, gen, fastScr = false, timeoutMs = 0) {
    return new Promise((resolve) => {
        if (gen !== state._precomputeGen || performance.now() < (state.cloudCooldowns?.chessapi || 0)) { resolve(null); return; }
        let done = false;
        const finish = (v) => { if (!done) { done = true; state._precomputeCloudReq = null; resolve(v); } };
        const markCooldown = (ms) => {
            if (!state.cloudCooldowns) state.cloudCooldowns = {};
            state.cloudCooldowns.chessapi = Math.max(state.cloudCooldowns.chessapi || 0, performance.now() + ms);
        };
        try {
            const req = gmRequest({
                method: "POST",
                url: "https://chess-api.com/v1",
                headers: { "Content-Type": "application/json" },
                data: JSON.stringify({ fen: fenStr, depth: fastScr ? Math.min(7, Math.max(3, depth)) : Math.min(12, Math.max(6, depth)), maxThinkingTime: fastScr ? 12 : 35, taskId: Math.random().toString(36).slice(2) }),
                timeout: timeoutMs > 0 ? timeoutMs : (fastScr ? 280 : 1100),
                onload: (res) => {
                    if (res.status === 429) { markCooldown(45000); finish(null); return; }
                    if (gen !== state._precomputeGen || res.status !== 200) { finish(null); return; }
                    try {
                        const txt = res.responseText || "";
                        if (txt.includes("HIGH_USAGE")) { markCooldown(45000); finish(null); return; }
                        const j = JSON.parse(txt);
                        const it = Array.isArray(j) ? j[0] : j;
                        const mv = it?.move || it?.bestmove || it?.lan || null;
                        const cp = (typeof it?.centipawns === "number") ? it.centipawns : (it?.eval !== undefined ? Math.round(parseFloat(it.eval) * 100) : null);
                        const cont = Array.isArray(it?.continuationArr) ? it.continuationArr : [];
                        const pv = cont.length ? (cont[0] === mv ? cont : [mv, ...cont]) : (mv ? [mv] : []);
                        finish(mv ? { move: mv, cp1: cp, cp2: null, pv } : null);
                    } catch (_) { finish(null); }
                },
                onerror: () => { if (fastScr) markCooldown(15000); finish(null); },
                ontimeout: () => { if (fastScr) markCooldown(15000); finish(null); }
            });
            state._precomputeCloudReq = req;
        } catch (_) { finish(null); }
    });
}

async function runOppTurnPrecompute(oppFen, gen) {
    if (!detectActiveVariant(getActiveGame()).isStandard) return;
    if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame())) return;
    const autoMvOn = isAutoMoveOn();
    const suggestPm = Boolean(settings.showPremoveSuggestion && !isSilentOn() && !isOverlayHidden("arrows"));
    if (!autoMvOn && !suggestPm) return;
    let cmOpp;
    try { cmOpp = new ChessMini(oppFen); } catch (_) { return; }
    const oppLegals = cmOpp.genLegalMoves();
    if (!oppLegals.length) return;

    const perf = settings.localPerfPreset || "standard";
    if (perf === "low") return;

    const curOppParts = oppFen.split(" ");
    const curOppPly = ((parseInt(curOppParts[5], 10) || 1) - 1) * 2 + (curOppParts[1] === "b" ? 1 : 0);
    if (curOppPly === 0) return;
    const pliesSinceHover = curOppPly - (state._lastHoverPly ?? -10);

    const isOnnx = settings.engineMode === "local" && getEngineById(settings.localModelId || "sf19_lite").format === "onnx";
    const hasLocalSf = (settings.engineMode === "local" && !isOnnx && state.engineStatus === "ready" && state.localEngine) || (state.graderReady && state.graderEngine);
    const pmClocks = getClockTimesMs(getActiveGame(), oppFen);
    const pmMyTurn = curOppParts[1] === "w" ? "b" : "w";
    const pmMyMs = pmClocks ? (pmMyTurn === "w" ? pmClocks.wMs : pmClocks.bMs) : 60000;
    const scrPm = getScrambleConfig();
    const isFlagOppPm = Boolean(isFlagOppActive(pmClocks, pmMyTurn));
    const isScrPm = Boolean((settings.scrambleMode && pmClocks && pmMyMs <= scrPm.threshMs) || isFlagOppPm);
    const hasNonStdGoal = Boolean(
        settings.autoSkill ||
        settings.playInsufficientDraw ||
        settings.checkmateTypeEnabled ||
        (settings.engineFocus && settings.engineFocus !== "balanced")
    );
    const canPremoveRun = Boolean(!document.hidden && settings.autoPremove && autoMvOn && (isScrPm || (!settings.premoveScrambleOnly && !hasNonStdGoal && !isOnnx)));
    const canComputePm = Boolean(canPremoveRun || suggestPm);
    const canHoverRun = Boolean(autoMvOn && !isScrPm && !document.hidden && settings.autoHover && isSimMouseOn() && !state._premovePlaced && pliesSinceHover >= (oppLegals.length <= 2 ? 2 : 4));
    if (!canComputePm && !canHoverRun) return;
    const isMoveLegalOnFen = (fenStr, uci) => {
        if (!fenStr || !uci || uci.length < 4) return false;
        try { return Boolean(new ChessMini(fenStr).moveUCI(uci)); } catch (_) { return false; }
    };
    const emitHintOnly = (move, targetFen = null) => {
        if (!suggestPm || !settings.showPremoveSuggestion) return;
        if (isBlunderGuardActive() && targetFen) {
            const pred = predictMoveGrade(move, targetFen);
            if (pred?.meta && isGradeGuarded(pred.meta.code)) return;
        }
        Visuals.showPremoveHint(move);
    };
    const emitSuggestedPremove = (move, targetFen = null) => {
        if (isBlunderGuardActive() && targetFen) {
            const pred = predictMoveGrade(move, targetFen);
            if (pred?.meta && isGradeGuarded(pred.meta.code)) return;
        }
        if (canPremoveRun) tryPremoveMove(move, oppFen);
        if (suggestPm && settings.showPremoveSuggestion) Visuals.showPremoveHint(move);
    };
    const pmMatCount = (curOppParts[0] || "").replace(/[^qrbnpQRBNP]/g, "").length;
    const isEndgamePm = pmMatCount <= 10;

    const oppB64 = fenToBoard64(oppFen);
    const oppSide = cmOpp.turn;
    const mySide = oppSide === "w" ? "b" : "w";
    const hasOurPieceAt = (sq) => {
        if (!oppB64 || !sq || sq.length < 2) return false;
        const idx = (8 - parseInt(sq[1], 10)) * 8 + (sq.charCodeAt(0) - 97);
        if (idx < 0 || idx > 63) return false;
        const ch = oppB64[idx];
        return ch !== "." && (mySide === "w" ? ch === ch.toUpperCase() : ch === ch.toLowerCase());
    };

    const plannedOpp = (Array.isArray(state.plannedPV) && state.plannedPV[0]) ? state.plannedPV[0].slice(0, 4) : null;
    const plannedReply = (Array.isArray(state.plannedPV) && state.plannedPV[1]) ? state.plannedPV[1] : null;
    const oppReplies = oppLegals.map(m => {
        const u = m.from + m.to + (m.promotion || "");
        const p = new ChessMini(oppFen);
        p.commitMove(m);
        const nf = p.fen();
        const isRecapToLast = Boolean(state.lastOurTo && u.slice(2, 4) === state.lastOurTo);
        let prio = 0;
        if (plannedOpp && u.slice(0, 4) === plannedOpp) prio += 100;
        if (isRecapToLast) prio += 90;
        const feat = oppB64 ? analyzeMoveFeatures(u, oppB64, oppSide, state.lastOurTo) : null;
        if (feat?.givesCheck) prio += 50;
        if (feat?.isCapture) prio += 25 + (feat.capVal || 0);
        return { uci: u, nextFen: nf, prio, isRecapToLast, isPlanned: Boolean(plannedOpp && u.slice(0, 4) === plannedOpp) };
    }).sort((a, b) => b.prio - a.prio);

    const waitFlagClear = async (chkFn, maxMs = 90) => {
        const t0 = performance.now();
        while (chkFn() && (performance.now() - t0) < maxMs) {
            if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame())) return false;
            await new Promise(r => setTimeout(r, 10));
        }
        return !chkFn();
    };

    const isValidPremoveGeometry = (b64, uci) => {
        if (!b64 || !uci || uci.length < 4) return false;
        if (uci.length > 4 && uci[4].toLowerCase() !== "q") return false;
        const ff = uci.charCodeAt(0) - 97, fr = 8 - parseInt(uci[1], 10);
        const tf = uci.charCodeAt(2) - 97, tr = 8 - parseInt(uci[3], 10);
        if (ff < 0 || ff > 7 || fr < 0 || fr > 7 || tf < 0 || tf > 7 || tr < 0 || tr > 7) return false;
        if (ff === tf && fr === tr) return false;
        const ch = b64[fr * 8 + ff];
        if (!ch || ch === ".") return false;
        const mine = (mySide === "w") ? (ch === ch.toUpperCase()) : (ch === ch.toLowerCase());
        if (!mine) return false;
        const p = ch.toLowerCase();
        const df = Math.abs(tf - ff), dr = Math.abs(tr - fr);
        if (p === "p") {
            const fwd = (mySide === "w") ? (fr - tr) : (tr - fr);
            const startR = (mySide === "w") ? 6 : 1;
            return (df === 0 && (fwd === 1 || (fr === startR && fwd === 2))) || (df === 1 && fwd === 1);
        }
        if (p === "n") return (df === 1 && dr === 2) || (df === 2 && dr === 1);
        if (p === "b") return df === dr;
        if (p === "r") return df === 0 || dr === 0;
        if (p === "q") return df === dr || df === 0 || dr === 0;
        if (p === "k") return (df <= 1 && dr <= 1) || (dr === 0 && df === 2 && ff === 4);
        return false;
    };

    const pickInstantHeuristicPremove = (targetFen, oppMoveToSq) => {
        try {
            const cm = new ChessMini(targetFen);
            const legals = cm.genLegalMoves();
            if (!legals.length) return null;
            const tb64 = cm.b;
            const pVals = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
            let bestU = null, bestSc = -1e9;
            for (const m of legals) {
                const u = m.from + m.to + (m.promotion || "");
                if (!isValidPremoveGeometry(oppB64, u)) continue;
                const capCh = tb64[m.toIdx];
                const capV = capCh !== "." ? (pVals[capCh.toLowerCase()] || 0) : 0;
                const pcV = pVals[m.piece] || 0;
                let sc = 0;
                if (oppMoveToSq && m.to === oppMoveToSq) sc += 80 + capV * 10;
                else if (capV > 0) sc += 40 + (capV - pcV * 0.4) * 8;
                if (m.piece === "p") sc += (mySide === "w" ? (7 - m.fromR) : m.fromR) * 3;
                else if (m.piece === "k" && Math.abs((m.toIdx % 8) - m.fromF) === 2) sc += 30;
                else if (m.piece === "k") sc -= 18;
                const simB = cm.applySim(m);
                const oppKIdx = simB.indexOf(mySide === "w" ? "k" : "K");
                if (oppKIdx >= 0 && isAttackedBy(simB, oppKIdx, mySide === "w")) sc += 22;
                if (pcV >= 3 && seeCapture(simB, m.toIdx, mySide !== "w") > capV) sc -= (pcV * 12);
                if (sc > bestSc) { bestSc = sc; bestU = u; }
            }
            return bestU;
        } catch (_) { return null; }
    };

    const isFullSendModePm = Boolean(isScrPm && settings.scramblePremoveMode === "fullsend");
    const smartPmBudget = computeSmartScrambleBudget(scrPm, pmMyMs, isFullSendModePm, isFlagOppPm);
    const probeTimeoutMs = isFullSendModePm ? 120 : (isScrPm ? Math.max(280, Math.min(900, smartPmBudget.searchMs || 450)) : 2400);
    const probeBestMove = async (fenStr, depth = 7) => {
        if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame())) return null;
        if (isOnnx && state.localEngine && state.engineStatus === "ready") {
            const maiaSlowForScr = isScrPm && ((Number(state._maiaAvgLatencyMs) || 0) > 180 || (state._maiaInFlight || 0) > 0);
            if (!maiaSlowForScr) {
                return await probeMaiaPrecompute(fenStr, gen, probeTimeoutMs);
            }
        }
        if (settings.engineMode === "local" && !isOnnx && state.localEngine && state.engineStatus === "ready") {
            if ((state.isLocalSearching || state._pendingFenceToken) && isScrPm) {
                await waitFlagClear(() => state.isLocalSearching || state._pendingFenceToken, isFullSendModePm ? 20 : 40);
            }
            if (!state.isLocalSearching && !state.isThinking && !state._pendingFenceToken) {
                return await probeLocalSfPrecompute(fenStr, depth, gen, probeTimeoutMs);
            }
        }
        if (state.graderReady && state.graderEngine) {
            if (state.graderSearching && isScrPm) {
                state.graderAborted = true;
                state.graderStopSent = true;
                try { state.graderEngine.postMessage("stop"); } catch (_) {}
                await waitFlagClear(() => state.graderSearching, isFullSendModePm ? 20 : 35);
            }
            if (!state.graderSearching) {
                return await probeGraderPrecompute(fenStr, depth, gen, probeTimeoutMs);
            }
        }
        if (settings.engineMode === "cloud") {
            if (isScrPm && (pmMyMs <= 6000 || performance.now() < (state.cloudCooldowns?.chessapi || 0))) return null;
            return await probeCloudPrecompute(fenStr, isScrPm ? Math.min(5, depth) : Math.min(10, depth + 2), gen, isScrPm, isFullSendModePm ? 200 : (isScrPm ? 280 : 1100));
        }
        return null;
    };

    const isDrawRepetition = (move, fenAfterOpp, oppToSq, cpEst) => {
        if (cpEst !== null && cpEst < -90) return false;
        const bNext = fenToBoard64(fenAfterOpp);
        const sNext = fenAfterOpp.split(" ")[1] || "w";
        return Boolean(bNext && analyzeMoveFeatures(move, bNext, sNext, oppToSq).repCount >= 2);
    };

    const pValMapPm = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
    const isPremoveTacticallySafe = (candMove, targetFen, checkReplies = oppReplies, topOppRef = null, allowConditionalCapture = false) => {
        if (!candMove || candMove.length < 4 || !hasOurPieceAt(candMove.slice(0, 2))) return false;
        if (candMove.length > 4 && candMove[4].toLowerCase() !== "q") return false;
        let legalOnTarget = false;
        try { legalOnTarget = Boolean(new ChessMini(targetFen).moveUCI(candMove)); } catch (_) {}
        if (!legalOnTarget) return false;

        const fromF = candMove.charCodeAt(0) - 97, fromR = 8 - parseInt(candMove[1], 10);
        const toF = candMove.charCodeAt(2) - 97, toR = 8 - parseInt(candMove[3], 10);
        const fromIdx = fromR * 8 + fromF, toIdx = toR * 8 + toF;
        if (fromIdx < 0 || fromIdx > 63 || toIdx < 0 || toIdx > 63) return false;

        if (!isValidPremoveGeometry(oppB64, candMove)) return false;

        const oppIsW = (oppSide === "w");
        const movedRaw = oppB64 ? oppB64[fromIdx] : ".";
        const movedVal = pValMapPm[movedRaw.toLowerCase()] || 0;
        const forcingSet = new Set();
        if (topOppRef) forcingSet.add(topOppRef);
        for (const fr of oppReplies) {
            if (forcingSet.size >= 5) break;
            if (fr.isRecapToLast || fr.prio >= 25) forcingSet.add(fr);
        }

        for (const r of checkReplies) {
            let cmAfter;
            try {
                cmAfter = new ChessMini(r.nextFen);
                if (!cmAfter.moveUCI(candMove)) continue;
            } catch (_) { continue; }

            const bBefore = fenToBoard64(r.nextFen);
            const bAfter = fenToBoard64(cmAfter.fen());
            if (!bBefore || !bAfter) return false;

            const movedCh = bBefore[fromIdx].toLowerCase();
            const capCh = bBefore[toIdx];
            const isEP = (movedCh === "p" && fromF !== toF && capCh === ".");
            const capVal = isEP ? 1 : (pValMapPm[capCh.toLowerCase()] || 0);
            const destLoss = seeCapture(bAfter, toIdx, oppIsW) - capVal;

            if (movedVal >= 3) {
                if (capVal > 0 && destLoss >= 1) return false;
                if (destLoss >= 2) return false;
            } else if (capVal > 0 && destLoss >= 1) {
                return false;
            }

            if (forcingSet.has(r)) {
                const relaxUnrelatedHang = isScrPm && pmMyMs <= 8000;
                const minHangVal = relaxUnrelatedHang ? 9 : 3;
                const minSeeLoss = relaxUnrelatedHang ? 5 : 2;
                for (let idx = 0; idx < 64; idx++) {
                    if (idx === toIdx) continue;
                    const ch = bAfter[idx];
                    if (ch === "." || ch.toLowerCase() === "k") continue;
                    const mine = (mySide === "w") ? (ch === ch.toUpperCase()) : (ch === ch.toLowerCase());
                    if (!mine) continue;
                    const pv = pValMapPm[ch.toLowerCase()] || 0;
                    if (pv < minHangVal) continue;
                    const seeAfter = seeCapture(bAfter, idx, oppIsW);
                    if (seeAfter >= minSeeLoss) {
                        const seeBeforeReply = (bBefore[idx] === ch) ? seeCapture(bBefore, idx, oppIsW) : 0;
                        if (seeAfter > seeBeforeReply) return false;
                    }
                }
            }
        }
        return true;
    };

    if (canComputePm && !state._premovePlaced && !state._premovePending && (canPremoveRun ? state._pmAttemptedOppFen !== oppFen : true) && !hasActivePremove(getActiveBoardEl())) {
        const isFullSend = Boolean(isScrPm && settings.scramblePremoveMode === "fullsend");
        const targetVerifyDepth = hasLocalSf ? Math.min(14, Math.max(10, getActiveDepth())) : 10;
        const smartScrPmDepth = Math.min(10, Math.max(5, smartPmBudget.maxDepth - 1));
        const probeDepth = isScrPm ? (isFullSend ? 2 : smartScrPmDepth) : targetVerifyDepth;
        const recapReplies = oppReplies.filter(r => r.isRecapToLast);

        // 0) Instant 0ms Recapture Fast Path — FULL SEND or critical low clock (Smart mode prefers real depth-verified recaptures when time allows).
        if ((isFullSend || (isScrPm && pmMyMs <= 5500)) && recapReplies.length >= 1 && state.lastOurTo && curOppPly >= 1) {
            const r0 = recapReplies[0];
            let instantRecap = null;
            if (plannedOpp && r0.uci.slice(0, 4) === plannedOpp && plannedReply && plannedReply.slice(2, 4) === state.lastOurTo) {
                if (isMoveLegalOnFen(r0.nextFen, plannedReply)) instantRecap = plannedReply;
            }
            if (!instantRecap) {
                try {
                    const cmR = new ChessMini(r0.nextFen);
                    const pValsR = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
                    const recaps = cmR.genLegalMoves()
                        .filter(m => m.to === state.lastOurTo && isValidPremoveGeometry(oppB64, m.from + m.to + (m.promotion || "")))
                        .map(m => {
                            const u = m.from + m.to + (m.promotion || "");
                            const pcV = pValsR[m.piece] || 0;
                            const simB = cmR.applySim(m);
                            const loss = seeCapture(simB, m.toIdx, mySide !== "w");
                            return { u, pcV, loss };
                        })
                        .sort((a, b) => (a.loss - b.loss) || (a.pcV - b.pcV));
                    if (recaps.length && (isFullSend || recaps[0].loss <= 1)) {
                        instantRecap = recaps[0].u;
                    }
                } catch (_) {}
            }
            if (instantRecap && isValidPremoveGeometry(oppB64, instantRecap) && !isDrawRepetition(instantRecap, r0.nextFen, r0.uci.slice(2, 4), 0)) {
                if (isFullSend || isPremoveTacticallySafe(instantRecap, r0.nextFen, recapReplies, r0, true)) {
                    emitSuggestedPremove(instantRecap, r0.nextFen);
                    return;
                }
            }
        }

        // 1) Forced single reply -> guaranteed engine outcome (safe in both normal and scramble play).
        if (oppReplies.length === 1) {
            const onlyRes = await probeBestMove(oppReplies[0].nextFen, isScrPm ? probeDepth : targetVerifyDepth);
            if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || (!canPremoveRun && !suggestPm)) return;
            const onlyMove = onlyRes?.move || (isFullSend ? pickInstantHeuristicPremove(oppReplies[0].nextFen, oppReplies[0].uci.slice(2, 4)) : null);
            if (onlyMove && hasOurPieceAt(onlyMove.slice(0, 2)) && !isDrawRepetition(onlyMove, oppReplies[0].nextFen, oppReplies[0].uci.slice(2, 4), onlyRes?.cp1 ?? 0)) {
                if (isMoveLegalOnFen(oppReplies[0].nextFen, onlyMove)) {
                    emitSuggestedPremove(onlyMove, oppReplies[0].nextFen);
                    return;
                }
            }
        }

        // 2) Instant 0ms Planned-PV Fast Path — FULL SEND or low clock (Smart mode verifies with engine depth first).
        if ((isFullSend || (isScrPm && pmMyMs <= 5500)) && plannedOpp && plannedReply && curOppPly >= 1) {
            const pOppEntry = oppReplies.find(r => r.isPlanned);
            if (pOppEntry) {
                if (isMoveLegalOnFen(pOppEntry.nextFen, plannedReply) && hasOurPieceAt(plannedReply.slice(0, 2)) && !isDrawRepetition(plannedReply, pOppEntry.nextFen, pOppEntry.uci.slice(2, 4), 0)) {
                    const plausibleSet = [pOppEntry, ...oppReplies.filter(r => r !== pOppEntry && (r.isRecapToLast || r.prio >= 45)).slice(0, 2)];
                    if (isFullSend || isPremoveTacticallySafe(plannedReply, pOppEntry.nextFen, plausibleSet, pOppEntry, true)) {
                        emitSuggestedPremove(plannedReply, pOppEntry.nextFen);
                        return;
                    }
                }
            }
        }

        // 3) Full Send Ultra-Fast Path: single depth-2 probe OR immediate heuristic fallback (zero double-search stalls!)
        if (isFullSend && curOppPly >= 1) {
            const topOppFs = oppReplies.find(r => r.isPlanned) || recapReplies[0] || oppReplies[0];
            let fsMove = null;
            if (pmMyMs > 4000) {
                const oppPredFs = await probeBestMove(oppFen, 2);
                if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || (!canPremoveRun && !suggestPm)) return;
                if (oppPredFs?.move) {
                    const predEntry = oppReplies.find(r => r.uci.slice(0, 4) === oppPredFs.move.slice(0, 4));
                    if (predEntry && Array.isArray(oppPredFs.pv) && oppPredFs.pv.length >= 2 && oppPredFs.pv[0]?.slice(0, 4) === predEntry.uci.slice(0, 4)) {
                        fsMove = oppPredFs.pv[1];
                        state.plannedPV = oppPredFs.pv.slice();
                    }
                }
            }
            if (!fsMove) {
                fsMove = pickInstantHeuristicPremove(topOppFs.nextFen, topOppFs.uci.slice(2, 4));
            }
            if (!fsMove) {
                const quickResFs = await probeBestMove(topOppFs.nextFen, 2);
                if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || (!canPremoveRun && !suggestPm)) return;
                fsMove = quickResFs?.move || null;
            }
            if (fsMove && isValidPremoveGeometry(oppB64, fsMove) && !isDrawRepetition(fsMove, topOppFs.nextFen, topOppFs.uci.slice(2, 4), 0)) {
                emitSuggestedPremove(fsMove, topOppFs.nextFen);
                return;
            }
            state._pmRetryAfter = performance.now() + 140;
            return;
        }

        // 4) Self-cancelling Recapture Premove onto our last moved square.
        // Outside scramble: ONLY allow if our piece is still on lastOurTo, strictly illegal on ALL non-recapture replies, AND the exact same engine best move on ALL recapture replies.
        const maxRecapVerify = isScrPm ? 1 : (hasLocalSf ? 6 : 2);
        if (recapReplies.length >= 1 && recapReplies.length <= maxRecapVerify && state.lastOurTo && hasOurPieceAt(state.lastOurTo)) {
            const r0 = recapReplies[0];
            const recapCand = await probeBestMove(r0.nextFen, probeDepth);
            if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || (!canPremoveRun && !suggestPm)) return;
            const mvR = recapCand?.move;
            if (mvR && mvR.slice(2, 4) === state.lastOurTo &&
                isPremoveTacticallySafe(mvR, r0.nextFen, recapReplies, r0, true) &&
                !isDrawRepetition(mvR, r0.nextFen, r0.uci.slice(2, 4), recapCand.cp1)) {
                let allRecapsGuaranteed = true;
                if (!isScrPm) {
                    // Must self-cancel if opponent does NOT capture our piece on lastOurTo.
                    for (const nr of oppReplies) {
                        if (!nr.isRecapToLast && isMoveLegalOnFen(nr.nextFen, mvR)) {
                            allRecapsGuaranteed = false;
                            break;
                        }
                    }
                    // Must produce the exact same engine best move for EVERY possible recapture piece.
                    if (allRecapsGuaranteed) {
                        for (let i = 1; i < recapReplies.length; i++) {
                            const rr = recapReplies[i];
                            if (!isMoveLegalOnFen(rr.nextFen, mvR)) continue;
                            const rrRes = await probeBestMove(rr.nextFen, probeDepth);
                            if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || (!canPremoveRun && !suggestPm)) return;
                            if (!rrRes?.move || rrRes.move !== mvR || isDrawRepetition(mvR, rr.nextFen, rr.uci.slice(2, 4), rrRes.cp1)) {
                                allRecapsGuaranteed = false;
                                break;
                            }
                        }
                    }
                }
                if (allRecapsGuaranteed) {
                    emitSuggestedPremove(mvR, r0.nextFen);
                    return;
                }
            }
        }

        // 5) Small forced / endgame subset: outside scramble, verify ALL legal opponent replies.
        // Every reply must either make candMove strictly illegal (self-cancelling) OR return the exact same engine best move.
        const smallCap = hasLocalSf ? (isScrPm ? 10 : 8) : 3;
        if (oppReplies.length <= smallCap) {
            const seed = oppReplies[0];
            const firstRes = await probeBestMove(seed.nextFen, probeDepth);
            if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || (!canPremoveRun && !suggestPm)) return;
            const candMove = firstRes?.move;
            const checkSubset = isScrPm ? oppReplies.slice(0, 3) : oppReplies;
            if (candMove && isPremoveTacticallySafe(candMove, seed.nextFen, checkSubset, seed, true) && !isDrawRepetition(candMove, seed.nextFen, seed.uci.slice(2, 4), firstRes.cp1)) {
                let allGood = true;
                if (!isScrPm) {
                    for (let i = 1; i < oppReplies.length; i++) {
                        const r = oppReplies[i];
                        if (!isMoveLegalOnFen(r.nextFen, candMove)) continue;
                        const res = await probeBestMove(r.nextFen, probeDepth);
                        if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || (!canPremoveRun && !suggestPm)) return;
                        if (!res?.move || res.move !== candMove || isDrawRepetition(candMove, r.nextFen, r.uci.slice(2, 4), res.cp1)) {
                            allGood = false;
                            break;
                        }
                    }
                }
                if (allGood) {
                    emitSuggestedPremove(candMove, seed.nextFen);
                    return;
                }
            }
        }

        // 6) Scramble-only speed premove (or visual-only suggestion arrow outside scramble — NEVER auto-premoves unverified lines!).
        if ((isScrPm || suggestPm) && curOppPly >= (isScrPm ? 1 : 3)) {
            let topOpp = oppReplies.find(r => r.isPlanned) || null;
            let directReplyMove = null;
            let directCp = 0;

            if (!topOpp && oppReplies.length > 1) {
                const oppPred = await probeBestMove(oppFen, isScrPm ? probeDepth : 6);
                if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || (!canPremoveRun && !suggestPm)) return;
                if (oppPred?.move) {
                    topOpp = oppReplies.find(r => r.uci === oppPred.move) || oppReplies.find(r => r.uci.slice(0, 4) === oppPred.move.slice(0, 4)) || null;
                    if (topOpp && Array.isArray(oppPred.pv) && oppPred.pv.length >= 2 && oppPred.pv[0]?.slice(0, 4) === topOpp.uci.slice(0, 4)) {
                        directReplyMove = oppPred.pv[1];
                        directCp = oppPred.cp1 ?? 0;
                        state.plannedPV = oppPred.pv.slice();
                    }
                }
            }
            if (!topOpp) topOpp = recapReplies[0] || oppReplies[0];

            let candMove = directReplyMove;
            let candCp = directCp;
            if (!candMove && topOpp.isPlanned && plannedReply) {
                if (isMoveLegalOnFen(topOpp.nextFen, plannedReply)) candMove = plannedReply;
            }
            if (!candMove) {
                const candRes = await probeBestMove(topOpp.nextFen, isScrPm ? probeDepth : 5);
                if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || (!canPremoveRun && !suggestPm)) return;
                candMove = candRes?.move || null;
                candCp = candRes?.cp1 ?? 0;
            }
            if (!candMove && isScrPm && (isFullSend || pmMyMs <= 3500)) {
                candMove = pickInstantHeuristicPremove(topOpp.nextFen, topOpp.uci.slice(2, 4));
            }
            if (candMove && isValidPremoveGeometry(oppB64, candMove) && !isDrawRepetition(candMove, topOpp.nextFen, topOpp.uci.slice(2, 4), candCp)) {
                const isSelfCancelRecap = Boolean(state.lastOurTo && candMove.slice(2, 4) === state.lastOurTo);
                if (isSelfCancelRecap && isPremoveTacticallySafe(candMove, topOpp.nextFen, recapReplies.length ? recapReplies : [topOpp], topOpp, true)) {
                    if (isScrPm) emitSuggestedPremove(candMove, topOpp.nextFen);
                    else emitHintOnly(candMove, topOpp.nextFen);
                    return;
                }
                const plausibleReplies = [topOpp, ...oppReplies.filter(r => r !== topOpp && (r.isRecapToLast || r.prio >= 45)).slice(0, isScrPm ? 2 : 3)];
                if (isPremoveTacticallySafe(candMove, topOpp.nextFen, plausibleReplies, topOpp, true)) {
                    if (isScrPm) emitSuggestedPremove(candMove, topOpp.nextFen);
                    else emitHintOnly(candMove, topOpp.nextFen);
                    return;
                }
            } else if (isScrPm && !candMove) {
                state._pmRetryAfter = performance.now() + 140;
            }
        }
    }

    if (!canHoverRun || state._premovePlaced) return;
    const hoverStartAt = performance.now();

    // Selective expected-line hover from our already-calculated PV
    if (plannedOpp && plannedReply && hasOurPieceAt(plannedReply.slice(0, 2))) {
        const pEntry = oppReplies.find(r => r.isPlanned);
        if (pEntry) {
            const pHoverProb = pEntry.isRecapToLast ? 0.36 : 0.16;
            if (Math.random() <= pHoverProb) {
                let pLegal = false;
                try { pLegal = Boolean(new ChessMini(pEntry.nextFen).moveUCI(plannedReply)); } catch (_) {}
                if (pLegal && !isDrawRepetition(plannedReply, pEntry.nextFen, pEntry.uci.slice(2, 4), 0)) {
                    const expectedBoards = new Set([pEntry.nextFen.split(" ")[0]]);
                    const hoverDelay = pEntry.isRecapToLast
                        ? Math.round(Math.min(420, Math.max(170, SimCursor._logNorm(245, 0.25))))
                        : Math.round(Math.min(560, Math.max(210, SimCursor._logNorm(320, 0.28))));
                    setTimeout(() => {
                        if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isSimMouseOn() || !settings.autoHover) return;
                        state._lastHoverPly = curOppPly;
                        startHoverMove(plannedReply, oppFen, { isUnconditional: false, expectedNextFens: expectedBoards });
                    }, hoverDelay);
                    return;
                }
            }
        }
    }

    // Predict opponent's #1 likely reply (recapture or quick depth-6 probe) & occasionally hover our best response
    let topOppEntry = oppReplies.find(r => r.isRecapToLast) || null;
    if (!topOppEntry && oppReplies.length > 1) {
        const oppProbe = await probeBestMove(oppFen, 6);
        if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isSimMouseOn() || !settings.autoHover) return;
        if (oppProbe?.move) {
            topOppEntry = oppReplies.find(r => r.uci === oppProbe.move) || oppReplies.find(r => r.uci.slice(0, 4) === oppProbe.move.slice(0, 4)) || null;
        }
    }
    if (!topOppEntry) topOppEntry = oppReplies[0];

    const ourReplyRes = await probeBestMove(topOppEntry.nextFen, 7);
    if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isSimMouseOn() || !settings.autoHover) return;
    const candHover = ourReplyRes?.move;
    if (!candHover || !hasOurPieceAt(candHover.slice(0, 2))) return;
    if (isDrawRepetition(candHover, topOppEntry.nextFen, topOppEntry.uci.slice(2, 4), ourReplyRes.cp1)) return;

    let currentlyLegal = false;
    try { currentlyLegal = Boolean(new ChessMini(oppFen).moveUCI(candHover)); } catch (_) {}
    const hoverProb = (oppLegals.length <= 2 || topOppEntry.isRecapToLast || !currentlyLegal) ? 0.34 : (perf === "standard" ? 0.12 : 0.18);
    if (Math.random() > hoverProb) return;

    const expectedBoards = new Set([topOppEntry.nextFen.split(" ")[0]]);
    const secondaryReplies = oppReplies.filter(r => r !== topOppEntry && (r.isRecapToLast || r.prio >= 50)).slice(0, perf === "standard" ? 1 : 2);
    for (const sec of secondaryReplies) {
        try {
            if (!new ChessMini(sec.nextFen).moveUCI(candHover)) continue;
        } catch (_) { continue; }
        const secRes = await probeBestMove(sec.nextFen, 6);
        if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isSimMouseOn() || !settings.autoHover) return;
        if (secRes?.move === candHover) expectedBoards.add(sec.nextFen.split(" ")[0]);
    }

    const elapsedHover = performance.now() - hoverStartAt;
    const targetReactMs = Math.round(Math.min(540, Math.max(185, SimCursor._logNorm(290, 0.28))));
    const remHoverWait = Math.max(0, targetReactMs - elapsedHover);
    if (remHoverWait > 25) {
        setTimeout(() => {
            if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isSimMouseOn() || !settings.autoHover) return;
            state._lastHoverPly = curOppPly;
            startHoverMove(candHover, oppFen, { isUnconditional: oppLegals.length === 1, expectedNextFens: expectedBoards });
        }, remHoverWait);
    } else {
        if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isSimMouseOn() || !settings.autoHover) return;
        state._lastHoverPly = curOppPly;
        startHoverMove(candHover, oppFen, { isUnconditional: oppLegals.length === 1, expectedNextFens: expectedBoards });
    }
}

function scheduleOppTurnPrecompute(oppFen) {
    if (!detectActiveVariant(getActiveGame()).isStandard) { cancelOppTurnPrecompute(); return; }
    if ((settings.localPerfPreset || "standard") === "low") { cancelOppTurnPrecompute(); return; }
    const wantSuggestOnly = Boolean(settings.showPremoveSuggestion && !isSilentOn() && !isOverlayHidden("arrows"));
    const wantAutoWork = Boolean(isAutoMoveOn() && (settings.autoPremove || (settings.autoHover && isSimMouseOn())));
    if (!oppFen || isStartPosFen(oppFen) || isPuzzlePage() || !isLiveGameActive() || (!wantAutoWork && !wantSuggestOnly) || isUserTurn(getActiveGame())) {
        cancelOppTurnPrecompute();
        return;
    }
    if (settings.searchMoves?.trim()) return;
    // Never abort an already in-flight, pending, or placed premove when re-checking the same position.
    if (state._premovePlaced || state._premovePending || state._premoveState || state._pmAttemptedOppFen === oppFen || hasActivePremove(getActiveBoardEl())) return;
    cancelOppTurnPrecompute();
    state._precomputeScheduledFen = oppFen;
    const gen = state._precomputeGen;
    const clksNow = getClockTimesMs(getActiveGame(), oppFen);
    const oppSideNow = (oppFen.split(" ")[1] || "w");
    const myMsNow = clksNow ? (oppSideNow === "w" ? clksNow.bMs : clksNow.wMs) : 60000;
    const mySideNow = oppSideNow === "w" ? "b" : "w";
    const fastStart = Boolean((settings.scrambleMode && clksNow && myMsNow <= getScrambleConfig().threshMs) || isFlagOppActive(clocksOrNull(clksNow), mySideNow));
    if (fastStart) {
        runOppTurnPrecompute(oppFen, gen);
    } else {
        setTimeout(() => {
            if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || (!isAutoMoveOn() && !settings.showPremoveSuggestion)) return;
            runOppTurnPrecompute(oppFen, gen);
        }, 30);
    }
    function clocksOrNull(c) { return c || null; }
}

Object.assign(exports, {
    cancelOppTurnPrecompute,
    probeLocalSfPrecompute,
    probeGraderPrecompute,
    probeMaiaPrecompute,
    probeCloudPrecompute,
    runOppTurnPrecompute,
    scheduleOppTurnPrecompute
});
