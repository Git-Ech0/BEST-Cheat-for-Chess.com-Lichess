const { LOCAL_ENGINES, getEngineById } = require("../engines/registry.js");
const { state, settings } = require("../core/state.js");
const { sfDbg, sfDbgThrottle, isCgSite, isPuzzlePage, isLichessTrainingNoEnginePage, isPzStopRatingReached, getActiveDepth, isAutoMoveOn, shouldLeadSimMouse, isHumanModeActive, isBughouseContext, isBughouseSmartTimingOn, isSilentOn, isEvalBarOn, isPvArrowsOn, getActiveDelayWindow, isVisibleDomEl, getActiveGame, isBoardFlipped, detectActiveVariant, resolveUciVariantName, isFogOfWarContext, isFairyVariantContext, isWasmThreadsSupported, isWasmSimdSupported } = require("../core/config.js");
const { _lichessSolStore } = require("../hooks/lichess-puzzles.js");
const { getRawBoardFEN, sanitizeFEN } = require("../chess/board-fen.js");
const { getClockTimesMs } = require("./clocks.js");
const { isOverlayHidden } = require("../features/cosmetics-streamer.js");
const { SoundMods } = require("../features/studio-mods.js");
const { OpeningBook } = require("../chess/openings-book.js");
const { PlayerOpeningBook } = require("../chess/player-openings.js");
const { OpeningRepertoire, getTrapBookMove } = require("../chess/openings-repertoire.js");
const { Visuals } = require("../visuals/visual-manager.js");
const { getTargetGradeDepth, isBlunderGuardActive, hasGuardedGrades, PromoVisual } = require("../visuals/grade-promo-visuals.js");
const { PV, MultiBest } = require("../visuals/pv-multibest.js");
const { EvalBar, getEvalStatusData } = require("../visuals/eval-bar.js");
const { getEffectiveLocalModelId } = require("../engines/engine-core.js");
const { computeGap12WinPct, initGraderEngine, pumpGraderQueue, enqueueGraderFen, recordGradeSnapshot, simulateUciFen } = require("../engines/grader.js");
const { getHumanTimeScale, computeWhiteFirstMoveDelayMs, computeOpeningMoveDelayMs } = require("./human-gradient.js");
const { analyzeCloud } = require("./cloud-apis.js");
const { analyzeFogOfWar, analyzeLocal } = require("./local-analyze.js");
const getPuzzleSolutionObj = (...args) => require("../puzzles/solution-reader.js").getPuzzleSolutionObj(...args);
const getTempSolCache = () => require("../puzzles/solution-reader.js")._tempSolCache;
const computePuzzleMoveDelayMs = (...args) => require("../puzzles/puzzle-pace.js").computePuzzleMoveDelayMs(...args);
const fetchLichessTrainingSolutionFallback = (...args) => require("../puzzles/puzzle-pace.js").fetchLichessTrainingSolutionFallback(...args);
const getActiveBoardEl = (...args) => require("../automation/hover-premove.js").getActiveBoardEl(...args);
const isStartPosFen = (...args) => require("../automation/hover-premove.js").isStartPosFen(...args);
const isPremoveBlockingTurn = (...args) => require("../automation/hover-premove.js").isPremoveBlockingTurn(...args);
const playMove = (...args) => require("../automation/move-executor.js").playMove(...args);
const checkBlunderGuard = (...args) => require("../automation/move-executor.js").checkBlunderGuard(...args);
const { MoveAudio } = require("../features/move-audio.js");
const triggerTransientAnim = (...args) => require("../ui/theme.js").triggerTransientAnim(...args);
const updateUI = (...args) => require("../ui/update-ui.js").updateUI(...args);
const { t, escapeHtml } = require("../i18n/index.js");

// --- ANALYSIS ENGINE DISPATCH ---
function analyze(depth = getActiveDepth(), fenOverride = null, isRetry = false) {
    if (state.isThinking && !fenOverride && !isRetry) {
        const stuckMs = isPuzzlePage() ? 12000 : 35000;
        const elap = performance.now() - (state.analysisStartTime || 0);
        if (elap < stuckMs) {
            sfDbgThrottle("an_skip_think", 1000, "ANALYZE_SKIP_THINKING", () => ({ elapsedMs: Math.round(elap), lastSentFEN: state.lastSentFEN }));
            return;
        }
        sfDbg("ANALYZE_FORCE_UNSTICK_THINKING", { elapsedMs: Math.round(elap) });
        state.isThinking = false;
    }
    if (state.currentCloudRequest) {
        try { state.currentCloudRequest.abort(); } catch (_) {}
        state.currentCloudRequest = null;
    }
    const isPz = isPuzzlePage();
    const activeGameNow = getActiveGame();
    if (!isPz && isFogOfWarContext(activeGameNow)) {
        const fogObs = state._fogObs || require("../chess/cc-fog-observer.js").readCcFogObservation(activeGameNow?.getBoardEl?.() || state.board);
        if (fogObs) analyzeFogOfWar(fogObs);
        return;
    }
    const isVarCtx = !isPz && isFairyVariantContext(activeGameNow);
    if (isPz || isVarCtx) depth = getActiveDepth();
    let finalFEN = fenOverride || sanitizeFEN(getRawBoardFEN());
    if (!finalFEN) return;
    state._blunderGuardPausedFen = "";
    const isNewPos = finalFEN !== state.lastSentFEN;
    state.lastSentFEN = finalFEN;
    if (!fenOverride) state.lastSanitizedBoardFEN = finalFEN;
    if (isNewPos && !isRetry) {
        state.currentBestMove = null;
        state.pendingManualMove = false;
    }
    state._activeSearchGen = (state._pzSearchGen = (state._pzSearchGen || 0) + 1);
    state.isThinking = true;
    state.analysisStartTime = performance.now();
    if (isPz) state._pzLastAnalyzeAt = state.analysisStartTime;
    if (isPz) {
        state._chosenDelayMs = 0;
        state.moveTargetTime = performance.now();
        state.calculatedDelay = "0.00";
    } else if ((!isVarCtx && settings.humanMode) || (isVarCtx && (isBughouseContext(getActiveGame()) ? isBughouseSmartTimingOn(getActiveGame()) : settings.varHumanMode))) {
        // Keep moveTargetTime infinite and display "..." until timing computes the real delay
        // so the HUD never flashes 0.00s and auto-move cannot fire prematurely on retry/edge paths.
        state._chosenDelayMs = 0;
        state.moveTargetTime = Infinity;
        state.calculatedDelay = "...";
    } else {
        const { minSec, maxSec } = getActiveDelayWindow();
        const minMs = minSec * 1000;
        const maxMs = maxSec * 1000;
        let delay = Math.random() * (maxMs - minMs) + minMs;
        const scrOn = isVarCtx ? Boolean(settings.varScrambleMode) : Boolean(settings.scrambleMode);
        const flagOn = !isVarCtx && Boolean(settings.flagOppMode);
        if (scrOn || flagOn) {
            const clksNow = getClockTimesMs(getActiveGame(), finalFEN);
            const sideNow = (finalFEN.split(" ")[1] || "w");
            const myMsNow = clksNow ? (sideNow === "w" ? clksNow.wMs : clksNow.bMs) : null;
            const scrNow = getScrambleConfig();
            if (scrOn && myMsNow !== null && myMsNow <= scrNow.threshMs) {
                const isFsNow = !isVarCtx && settings.scramblePremoveMode === "fullsend";
                const scrB = computeSmartScrambleBudget(scrNow, myMsNow, isFsNow, false);
                delay = (isFsNow || scrB.targetMaxMs <= 0)
                    ? 0
                    : Math.round(scrB.targetMinMs + Math.random() * Math.max(0, scrB.targetMaxMs - scrB.targetMinMs));
            } else if (flagOn && isFlagOppActive(clksNow, sideNow)) {
                const flCfg = getFlagOppConfig();
                delay = flCfg.maxMs <= 0
                    ? 0
                    : Math.round(flCfg.minMs + Math.random() * Math.max(0, flCfg.maxMs - flCfg.minMs));
            }
        }
        state._chosenDelayMs = delay;
        state.moveTargetTime = state.analysisStartTime + delay;
        state.calculatedDelay = (delay / 1000).toFixed(2);
    }

    if (isPz) {
        if (isCgSite() && typeof _lichessSolStore.grabInit === "function") _lichessSolStore.grabInit();
        const emitPzSol = (pzSol) => {
            state.isThinking = false;
            const sSide = (finalFEN.split(" ")[1] || "w");
            state.lastCandidates = [{
                move: pzSol.uci,
                evalWhite: pzSol.evalWhite ?? 0,
                mate: pzSol.mate ?? null,
                cpMover: pzSol.mate ? 29900 : 500,
                rank: 0,
                side: sSide,
                evalPending: false
            }];
            processBestMove(
                pzSol.uci,
                pzSol.evalWhite !== null && pzSol.evalWhite !== undefined ? String(pzSol.evalWhite) : null,
                pzSol.mate ?? null,
                pzSol.line?.length ? pzSol.line : [pzSol.uci],
                null,
                "0.00",
                "Solution",
                true
            );
            updateUI();
        };
        const pzSol = getPuzzleSolutionObj(finalFEN);
        if (pzSol && pzSol.uci) {
            emitPzSol(pzSol);
            return;
        }
        const noEngineTraining = isLichessTrainingNoEnginePage();
        if (isCgSite() && (noEngineTraining || !isRetry)) {
            let waits = 0;
            const maxWaits = noEngineTraining ? 300 : (_lichessSolStore.inflightCount > 0 ? 18 : 6);
            const waitForBatch = () => {
                if (finalFEN !== state.lastSentFEN || !isPuzzlePage()) return;
                if (typeof _lichessSolStore.grabInit === "function") _lichessSolStore.grabInit();
                const lateSol = getPuzzleSolutionObj(finalFEN);
                if (lateSol && lateSol.uci) {
                    emitPzSol(lateSol);
                    return;
                }
                if (noEngineTraining && waits >= 3 && _lichessSolStore.inflightCount === 0) {
                    fetchLichessTrainingSolutionFallback();
                }
                if (++waits < maxWaits) {
                    setTimeout(waitForBatch, noEngineTraining ? 30 : 25);
                    return;
                }
                if (noEngineTraining) {
                    state.isThinking = false;
                    state.currentBestMove = null;
                    state.pendingManualMove = false;
                    state.lastMoveResult = formatMoveResult("Puzzle Solution", "Waiting...", "--");
                    updateUI();
                    return;
                }
                const effM = getEngineById(getEffectiveLocalModelId());
                if (state.localEngine && state.engineStatus === "ready" && effM.format !== "onnx") {
                    analyzeLocal(finalFEN, Math.max(22, depth));
                } else if (settings.engineMode === "local" && state.engineStatus !== "error" && effM.format !== "onnx") {
                    analyzeLocal(finalFEN, Math.max(22, depth));
                } else {
                    analyzeCloud(finalFEN, Math.max(18, depth), true);
                }
            };
            setTimeout(waitForBatch, 25);
            return;
        }
        const runPzFallbackEngine = (retryFlag) => {
            if (noEngineTraining) return;
            const effM = getEngineById(getEffectiveLocalModelId());
            if (state.localEngine && state.engineStatus === "ready" && effM.format !== "onnx") {
                analyzeLocal(finalFEN, Math.max(20, depth));
            } else if (settings.engineMode === "local" && state.engineStatus !== "error" && effM.format !== "onnx") {
                analyzeLocal(finalFEN, Math.max(20, depth));
            } else {
                analyzeCloud(finalFEN, Math.max(18, depth), retryFlag);
            }
        };
        if (!isCgSite() && !isRetry && !noEngineTraining) {
            const sinceOpen = performance.now() - (state._pzOpenedAt || 0);
            const ccSolCache = getTempSolCache();
            if (ccSolCache.inflightCount > 0 || sinceOpen < 500) {
                let waits = 0;
                const maxWaits = ccSolCache.inflightCount > 0 ? 16 : 6;
                const waitForCcSol = () => {
                    if (finalFEN !== state.lastSentFEN || !isPuzzlePage()) return;
                    const lateSol = getPuzzleSolutionObj(finalFEN);
                    if (lateSol && lateSol.uci) {
                        emitPzSol(lateSol);
                        return;
                    }
                    if (++waits < maxWaits && (ccSolCache.inflightCount > 0 || waits < 5)) {
                        setTimeout(waitForCcSol, 30);
                        return;
                    }
                    runPzFallbackEngine(true);
                };
                setTimeout(waitForCcSol, 30);
                return;
            }
        }
        runPzFallbackEngine(isRetry);
        return;
    }

    const fPartsDisp = finalFEN.split(" ");
    const sideDisp = fPartsDisp[1] || "w";
    const plyDisp = ((parseInt(fPartsDisp[4]?.includes("+") ? fPartsDisp[6] : fPartsDisp[5], 10) || 1) - 1) * 2 + (sideDisp === "b" ? 1 : 0);
    const isWhiteMove1 = sideDisp === "w" && plyDisp === 0;

    const activeDispatchVar = detectActiveVariant(getActiveGame());
    if (!isPz && isVarCtx) {
        const activeVarModel = getEngineById(state._loadedModelId || settings.varModelId || "fairy_st");
        const engReadyVars = (state.engineStatus === "ready" && activeVarModel.isFairy && !activeVarModel.isHivemind)
            ? state._availableUciVariants
            : null;
        const varOk = activeDispatchVar.supported !== false && !activeDispatchVar.isLobby && resolveUciVariantName(activeDispatchVar, engReadyVars).supported;
        if (!varOk) {
            state.isThinking = false;
            state.currentBestMove = null;
            state.pendingManualMove = false;
            if (!activeDispatchVar.isLobby) {
                state.lastMoveResult = formatMoveResult(escapeHtml(activeDispatchVar.label || "Variant"), "Unsupported", "--");
                state.lastLiveResult = formatLiveResult("!", { text: "Variant Unsupported", color: "#f85149" }, "", `${escapeHtml(activeDispatchVar.label || "This variant")} is not supported by the active engine.`);
            }
            updateUI();
            return;
        }
    }
    const rawTrapHit = (isPz || isVarCtx || !activeDispatchVar.isStandard || (settings.openingBook && settings.forceOpening)) ? null : getTrapBookMove(finalFEN);
    const trapHit = (rawTrapHit && isBlunderGuardActive() && checkBlunderGuard(rawTrapHit.uci, finalFEN).triggered) ? null : rawTrapHit;
    if (trapHit) {
        state.isThinking = false;
        state.localMultiPV = {};
        if (settings.engineMode !== "local") state.lastCloudSource = "__trap__";
        state.lastCandidates = [{ move: trapHit.uci, evalWhite: 0, mate: null, cpMover: 0, rank: 0, side: sideDisp, evalPending: true }];
        if (settings.humanMode) {
            const trapClks = getClockTimesMs(getActiveGame(), finalFEN);
            const myMsTrap = trapClks ? (sideDisp === "w" ? trapClks.wMs : trapClks.bMs) : 180000;
            const scrTrap = getScrambleConfig();
            const isTrapScr = Boolean(settings.scrambleMode && trapClks && myMsTrap <= scrTrap.threshMs);
            const trapB = isTrapScr ? computeSmartScrambleBudget(scrTrap, myMsTrap, settings.scramblePremoveMode === "fullsend", false) : null;
            const trapWait = isTrapScr
                ? ((settings.scramblePremoveMode === "fullsend" || trapB.targetMaxMs <= 0) ? 0 : Math.round(trapB.targetMinMs + Math.random() * Math.max(0, trapB.targetMaxMs - trapB.targetMinMs)))
                : (isWhiteMove1 ? computeWhiteFirstMoveDelayMs(trapClks, false) : computeOpeningMoveDelayMs(plyDisp, trapClks, { isTrap: true }));
            const simLead = (shouldLeadSimMouse() && !isTrapScr) ? estimateCursorTrajectoryMs(trapHit.uci, false).totalMs : 0;
            const effTrapDelay = isTrapScr ? trapWait : Math.max(isWhiteMove1 ? 450 : 140, trapWait - simLead);
            state._chosenDelayMs = effTrapDelay;
            state.moveTargetTime = performance.now() + effTrapDelay;
            state.lastTelemetryTag = isTrapScr
                ? (settings.scramblePremoveMode === "fullsend" ? "FULL-SEND" : "SCRAMBLE")
                : (isWhiteMove1 ? "START-WAIT" : "TRAP-BOOK");
            processBestMove(trapHit.uci, "0.00", null, [trapHit.uci], null, "0.01", trapHit.name, true);
            state.calculatedDelay = (trapWait / 1000).toFixed(2);
        } else {
            processBestMove(trapHit.uci, "0.00", null, [trapHit.uci], null, "0.01", trapHit.name, true);
        }
        updateUI();
        return;
    }

    if (!isPz && !isVarCtx && activeDispatchVar.isStandard && settings.openingBook) {
        if (!OpeningBook.loaded) OpeningBook.ensureLoaded();
        if (settings.playerBookEnabled && !PlayerOpeningBook.moves && !PlayerOpeningBook.loading) PlayerOpeningBook.ensureLoaded();
        const rawBookHit = OpeningRepertoire.pickMove(finalFEN);
        const bookHit = (rawBookHit && rawBookHit.uci && isBlunderGuardActive() && checkBlunderGuard(rawBookHit.uci, finalFEN).triggered) ? null : rawBookHit;
        if (bookHit && bookHit.uci) {
            state.isThinking = false;
            state.localMultiPV = {};
            if (settings.engineMode !== "local") state.lastCloudSource = bookHit.sourceKey || "__book__";
            const sideToMove = sideDisp;
            state.lastCandidates = [{ move: bookHit.uci, evalWhite: 0, mate: null, cpMover: 0, rank: 0, side: sideToMove, evalPending: true }];
            state.lastOurTo = bookHit.uci.slice(2, 4);
            const clocksBook = getClockTimesMs(getActiveGame(), finalFEN);
            const myMsBook = clocksBook ? (sideToMove === "w" ? clocksBook.wMs : clocksBook.bMs) : 180000;
            const scrBook = getScrambleConfig();
            const isBookScr = Boolean(settings.scrambleMode && clocksBook && myMsBook <= scrBook.threshMs);
            const bookB = isBookScr ? computeSmartScrambleBudget(scrBook, myMsBook, settings.scramblePremoveMode === "fullsend", false) : null;
            if (settings.humanMode) {
                let openWait;
                if (isBookScr) {
                    openWait = (settings.scramblePremoveMode === "fullsend" || bookB.targetMaxMs <= 0) ? 0 : Math.round(bookB.targetMinMs + Math.random() * Math.max(0, bookB.targetMaxMs - bookB.targetMinMs));
                    state.lastTelemetryTag = settings.scramblePremoveMode === "fullsend" ? "FULL-SEND" : "SCRAMBLE";
                } else if (isWhiteMove1) {
                    openWait = computeWhiteFirstMoveDelayMs(clocksBook, false);
                    state.lastTelemetryTag = "START-WAIT";
                } else {
                    openWait = computeOpeningMoveDelayMs(plyDisp, clocksBook, { isBook: true });
                    state.lastTelemetryTag = bookHit.tag || (plyDisp <= 1 ? "OPEN-WAIT" : "BOOK");
                }
                const bookTraj = (shouldLeadSimMouse() && !isBookScr) ? estimateCursorTrajectoryMs(bookHit.uci, false) : null;
                const simLeadMs = bookTraj ? bookTraj.totalMs : 0;
                openWait = isBookScr ? openWait : Math.max(simLeadMs + (isWhiteMove1 ? 450 : 140), openWait);
                const effBookDelay = isBookScr
                    ? openWait
                    : Math.max(isWhiteMove1 ? 450 : 140, openWait - simLeadMs);
                state._chosenDelayMs = effBookDelay;
                state.moveTargetTime = performance.now() + effBookDelay;
                processBestMove(bookHit.uci, "0.00", null, [bookHit.uci], null, "0.00", bookHit.label, true);
                state.calculatedDelay = (openWait / 1000).toFixed(2);
            } else {
                if (isBookScr) {
                    state._chosenDelayMs = (settings.scramblePremoveMode === "fullsend" || bookB.targetMaxMs <= 0) ? 0 : Math.round(bookB.targetMinMs + Math.random() * Math.max(0, bookB.targetMaxMs - bookB.targetMinMs));
                    state.lastTelemetryTag = settings.scramblePremoveMode === "fullsend" ? "FULL-SEND" : "SCRAMBLE";
                }
                const bookDelayMs = state._chosenDelayMs || 0;
                state.moveTargetTime = state.analysisStartTime + bookDelayMs;
                state.calculatedDelay = (bookDelayMs / 1000).toFixed(2);
                processBestMove(bookHit.uci, "0.00", null, [bookHit.uci], null, "0.00", bookHit.label, true);
            }
            updateUI();
            return;
        }
    }


    if (!isSilentOn()) updateUI();
    sfDbg("ANALYZE_START", { mode: settings.engineMode, model: getEffectiveLocalModelId(), depth, isRetry, fen: finalFEN });

    const activeDispatchM = getEngineById(state._loadedModelId || getEffectiveLocalModelId());
    const safeDispatchDepth = (!isPz && !isVarCtx && activeDispatchM.format !== "onnx" && depth === 1 && settings.autoSkill)
        ? Math.min(18, activeDispatchM.maxDepth)
        : depth;
    if (settings.engineMode === "local" || isFairyVariantContext(getActiveGame())) {
        try { analyzeLocal(finalFEN, safeDispatchDepth); }
        catch (err) { sfDbg("ANALYZE_LOCAL_THROW", err?.message || String(err)); handleError("Local Analysis Error", err); }
    } else {
        analyzeCloud(finalFEN, safeDispatchDepth, isRetry);
    }

}

function estimateCursorTrajectoryMs(move, isScramble = false) {
    const { computeDragTiming } = require("../automation/hover-premove.js");
    const boardEl = getActiveBoardEl();
    const isDrop = typeof move === "string" && move.includes("@");
    const sq = (s, rect, flipped) => {
        if (!s || s.length < 2 || !/^[a-h][1-8]$/i.test(s)) return null;
        const f = s.toLowerCase().charCodeAt(0) - 97, r = parseInt(s[1], 10) - 1;
        const col = flipped ? (7 - f) : f;
        const row = flipped ? r : (7 - r);
        return { x: rect.left + (col + 0.5) * (rect.width / 8), y: rect.top + (row + 0.5) * (rect.height / 8) };
    };
    const rect = boardEl?.getBoundingClientRect?.();
    if (!rect || !rect.width || !rect.height || !move || move.length < 4) {
        return computeDragTiming(null, null, null, 512, { isScramble, deterministic: true, applySpeed: true, noSettle: Boolean(isScramble), kind: isDrop ? "variant" : "move" });
    }
    const flipped = isBoardFlipped(boardEl);
    const center = { x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.5 };
    const a = isDrop ? center : (sq(move.slice(0, 2), rect, flipped) || center);
    const b = sq(move.slice(2, 4), rect, flipped) || a;
    const curStart = (state._simMouse && Number.isFinite(state._simMouse.x) && Number.isFinite(state._simMouse.y))
        ? state._simMouse
        : center;
    return computeDragTiming(curStart, a, b, rect.width, {
        isScramble,
        fullSend: Boolean(isScramble && settings.scramblePremoveMode === "fullsend"),
        deterministic: true,
        applySpeed: true,
        noSettle: Boolean(isScramble),
        kind: isDrop ? "variant" : "move"
    });
}

function getScrambleConfig() {
    const isVar = !isPuzzlePage() && isFairyVariantContext();
    const isBugUnified = isVar && isBughouseContext() && Boolean(settings.varAutoMove) && !settings.varScrambleMode;
    if (isBugUnified) {
        return { threshMs: 10000, minMs: 120, maxMs: 450 };
    }
    const threshSec = Math.min(60, Math.max(1, parseInt(isVar ? settings.varScrambleThresholdSec : settings.scrambleThresholdSec, 10) || 13));
    const rawMin = parseFloat(isVar ? settings.varScrambleMinDelay : settings.scrambleMinDelay);
    const rawMax = parseFloat(isVar ? settings.varScrambleMaxDelay : settings.scrambleMaxDelay);
    const minS = Number.isNaN(rawMin) ? 0.2 : Math.min(3.0, Math.max(0.0, rawMin));
    const maxS = Number.isNaN(rawMax) ? Math.max(minS, 0.7) : Math.min(3.0, Math.max(minS, rawMax));
    return { threshMs: threshSec * 1000, minMs: Math.round(minS * 1000), maxMs: Math.round(maxS * 1000) };
}

function getFlagOppConfig() {
    const threshSec = Math.min(10, Math.max(1, parseInt(settings.flagOppThresholdSec, 10) || 3));
    const rawMin = parseFloat(settings.flagOppMinDelay);
    const rawMax = parseFloat(settings.flagOppMaxDelay);
    const minS = Number.isNaN(rawMin) ? 0.0 : Math.min(3.0, Math.max(0.0, rawMin));
    const maxS = Number.isNaN(rawMax) ? Math.max(minS, 0.1) : Math.min(3.0, Math.max(minS, rawMax));
    return { threshMs: threshSec * 1000, minMs: Math.round(minS * 1000), maxMs: Math.round(maxS * 1000) };
}

function isFlagOppActive(clocks, side = "w") {
    if (isPuzzlePage() || isFairyVariantContext() || !settings.flagOppMode || !clocks) return false;
    const myMs = side === "w" ? clocks.wMs : clocks.bMs;
    const oppMs = side === "w" ? clocks.bMs : clocks.wMs;
    if (!Number.isFinite(myMs) || !Number.isFinite(oppMs)) return false;
    const cfg = getFlagOppConfig();
    return oppMs <= cfg.threshMs && myMs > oppMs + 1000;
}

function computeSmartScrambleBudget(scr, myMs = 15000, isFullSend = false, isFlagOpp = false) {
    const safeMyMs = (Number.isFinite(myMs) && myMs > 0) ? myMs : 15000;
    const overhead = Math.max(25, Math.min(80, settings.localMoveOverhead || 60));
    const clockCapMs = Math.max(0, Math.min(safeMyMs * 0.12, safeMyMs - overhead - 80));
    if (isFlagOpp || isFullSend) {
        return { maxDepth: 3, searchMs: 22, targetMinMs: 0, targetMaxMs: 0, clockCapMs };
    }
    const rawMax = Number.isFinite(scr?.maxMs) ? scr.maxMs : 700;
    const rawMin = Number.isFinite(scr?.minMs) ? scr.minMs : 0;
    const effMaxMs = rawMax <= 0 ? 0 : Math.min(clockCapMs, rawMax);
    const effMinMs = effMaxMs <= 0 ? 0 : Math.min(effMaxMs, Math.max(0, rawMin));
    if (effMaxMs <= 0) {
        return { maxDepth: 4, searchMs: 22, targetMinMs: 0, targetMaxMs: 0, clockCapMs };
    }
    // Use ~82% of the target delay window for real calculation so Smart mode stays both fast and strong.
    const searchMs = Math.max(35, Math.min(effMaxMs, Math.round(effMaxMs * 0.82)));
    let maxDepth;
    if (effMaxMs >= 1500 && safeMyMs >= 9000) maxDepth = 13;
    else if (effMaxMs >= 950 && safeMyMs >= 6000) maxDepth = 12;
    else if (effMaxMs >= 600 && safeMyMs >= 4500) maxDepth = 10;
    else if (effMaxMs >= 350 && safeMyMs >= 3000) maxDepth = 8;
    else if (effMaxMs >= 180 && safeMyMs >= 2000) maxDepth = 7;
    else if (effMaxMs >= 90) maxDepth = 5;
    else maxDepth = 4;
    if (safeMyMs < 2000) maxDepth = Math.min(maxDepth, 4);
    else if (safeMyMs < 3500) maxDepth = Math.min(maxDepth, 6);
    else if (safeMyMs < 5500) maxDepth = Math.min(maxDepth, 8);
    return { maxDepth, searchMs, targetMinMs: effMinMs, targetMaxMs: effMaxMs, clockCapMs };
}

function computeClockPacing(effectiveMs, myMs, matPhase, scr, hasClock, timeScale = null) {
    const scale = getHumanTimeScale(timeScale);
    const approachSpanMs = Math.max(12000, scr.threshMs * 1.5);
    let taper = 0;
    if (hasClock) {
        if (myMs <= scr.threshMs) taper = 1;
        else if (myMs < scr.threshMs + approachSpanMs) {
            const u = 1 - (myMs - scr.threshMs) / approachSpanMs;
            taper = u * u * (3 - 2 * u);
        }
    }
    const fastScale = hasClock ? Math.min(1, Math.max(0.28, effectiveMs / 180000)) : 0.75;
    // Calibrated human per-move medians:
    // ~60s (1+0 bullet) -> ~970ms | ~180s (3+0 blitz) -> ~2300ms | ~300s (5+0) -> ~3100ms | ~600s (10+0) -> ~4000ms | >=15+10 -> ~4600ms cap
    const secEff = Math.max(10, effectiveMs / 1000);
    const smoothPaceMs = Math.min(4500, Math.max(360, Math.pow(secEff, 0.62) * 68));
    const estMovesLeft = Math.max(22, Math.round(40 - Math.min(0.65, matPhase) * 18));
    const reservePace = Math.max(300, Math.min(4800, (effectiveMs * 0.72) / estMovesLeft));
    const basePaceMs = Math.min(4600, Math.max(360, smoothPaceMs * 0.68 + reservePace * 0.32));
    const rawPaceMs = Math.min(11500, Math.max(120, basePaceMs * scale));
    const scrMidMs = (scr.minMs + scr.maxMs) * 0.5;
    let paceMs = Math.max(scr.minMs <= 0 ? 120 : 200, rawPaceMs * (1 - 0.65 * taper) + scrMidMs * (0.65 * taper));
    if (hasClock && myMs < 35000 && effectiveMs < 55000) {
        paceMs = Math.min(paceMs, Math.max(scrMidMs + 180, myMs * 0.042));
    }
    return { paceMs, taper, fastScale };
}


function tSafe(key, fallback) {
    const val = t(key);
    return (val && val !== key) ? val : fallback;
}

function getCloudSourceLabel() {
    if (state.lastCloudSource === "__book__") return tSafe("openingBookShort", "Opening Book");
    if (state.lastCloudSource === "__trap__") return tSafe("trapBookShort", "Trap Book");
    return state.lastCloudSource || "";
}

function getActiveModelTitle() {
    const gameNow = getActiveGame();
    if (isFogOfWarContext(gameNow)) {
        const fow = LOCAL_ENGINES.find(e => e.id === "obscuro_fow");
        return fow ? fow.label.replace(/\s*\(.*\)/, "").trim() : "Obscuro CFR + Stockfish";
    }
    const isFairyCtx = isFairyVariantContext(gameNow);
    if (settings.engineMode === "local" || isFairyCtx) {
        const loaded = state._loadedModelId ? LOCAL_ENGINES.find(e => e.id === state._loadedModelId) : null;
        if (loaded && (!isFairyCtx || (loaded.isFairy && !loaded.fogOnly))) {
            return loaded.label.replace(/\s*\(.*\)/, "").trim();
        }
        const prefVarM = isFairyCtx && settings.varModelId ? LOCAL_ENGINES.find(e => e.id === settings.varModelId) : null;
        const prefVarOk = Boolean(prefVarM && prefVarM.isFairy && !prefVarM.fogOnly && (!prefVarM.bughouseOnly || isBughouseContext(gameNow)) && (!prefVarM.requiresIsolation || (isWasmThreadsSupported() && isWasmSimdSupported())));
        const m = isFairyCtx
            ? (prefVarOk ? prefVarM : LOCAL_ENGINES.find(e => e.id === ((isWasmThreadsSupported() && isWasmSimdSupported()) ? "fairy_mt" : "fairy_st")))
            : LOCAL_ENGINES.find(e => e.id === getEffectiveLocalModelId());
        return m ? m.label.replace(/\s*\(.*\)/, "").trim() : (isFairyCtx ? "Fairy-Stockfish" : "Stockfish Local");
    }
    if (state.lastCloudSource === "__book__" || state.lastCloudSource === "__trap__") {
        return getCloudSourceLabel();
    }
    const srcLbl = getCloudSourceLabel();
    const cloudLbl = tSafe("cloud", "Cloud");
    const sfCloudLbl = tSafe("sfCloud", "Stockfish Cloud");
    return srcLbl ? `${cloudLbl} · ${srcLbl}` : sfCloudLbl;
}



function formatMoveResult(activeTitle, statusText, moveText) {
    return `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; height:16px; min-height:16px; max-height:16px; overflow:hidden;">
            <span style="font-size:10px; color:#58a6ff; font-weight:700; letter-spacing:0.04em; text-transform:uppercase; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; min-width:0;">${activeTitle}</span>
            <span style="font-size:11px; color:#8b949e; font-family:monospace; font-variant-numeric:tabular-nums; white-space:nowrap; flex-shrink:0;">${statusText}</span>
        </div>
        <div style="font-size:20px; font-weight:800; color:var(--bot-primary); letter-spacing:0.04em; margin-top:2px; height:24px; min-height:24px; max-height:24px; line-height:24px; font-family:ui-monospace, SFMono-Regular, Menlo, monospace; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
            ${moveText}
        </div>
    `;
}

function formatLiveResult(scoreTxt, statusData, durHtml, pvStr) {
    return `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; height:24px; min-height:24px; max-height:24px; overflow:hidden;">
            <div style="display:flex; align-items:center; gap:8px; min-width:0; overflow:hidden;">
                <span class="score-pill">${scoreTxt}</span>
                <span style="font-size:12px; color:${statusData.color}; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; min-width:0;">${statusData.text}</span>
            </div>
            <span style="font-size:11px; color:#8b949e; font-variant-numeric:tabular-nums; white-space:nowrap; flex-shrink:0;">${durHtml}</span>
        </div>
        <div style="margin-top:2px; height:18px; min-height:18px; max-height:18px; line-height:18px; font-size:11px; color:#8b949e; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-family:ui-monospace, SFMono-Regular, Menlo, monospace;">
            <span style="color:#6e7681; font-weight:600;">${t("bestLineLbl")}</span> ${pvStr}
        </div>
    `;
}

function updateCalculatedDelay() {
    const { minSec: min, maxSec: max } = getActiveDelayWindow();
    const tgtEl = isFairyVariantContext() ? state.ui.varDelayDisplay : state.ui.delayDisplay;
    if (min === 0 && max === 0) {
        state.calculatedDelay = "0.0";
        if (tgtEl) tgtEl.textContent = t("delayInstant");
    } else {
        const d = (Math.random() * (max - min) + min).toFixed(2);
        state.calculatedDelay = d;
        if (tgtEl) tgtEl.textContent = `${t("nextDelayLbl")} ${d}s`;
    }
}

function processBestMove(bestMove, evalScore, mate, continuationArr, winChance, duration, depth = null, isFinal = false) {
    const isPz = isPuzzlePage();
    const isVarCtx = !isPz && isFairyVariantContext(getActiveGame());
    sfDbg("BESTMOVE", {
        bestMove,
        isFinal,
        duration,
        depth,
        autoMove: isAutoMoveOn(),
        userTurn: isUserTurn(getActiveGame()),
        humanMode: settings.humanMode,
        moveTargetInMs: Math.round((state.moveTargetTime || 0) - performance.now()),
        fen: state.lastSentFEN
    });
    const isFreshMoveFlash = Boolean(bestMove && bestMove !== state._lastFlashBestMove);
    if (bestMove) state._lastFlashBestMove = bestMove;
    state.currentBestMove = bestMove;
    if (isFreshMoveFlash && !isSilentOn() && !isOverlayHidden("arrows")) {
        const firstHero = state.shadow?.querySelector("#heroGrid .hero-card");
        if (firstHero) triggerTransientAnim(firstHero, "sf-move-flash", 540);
    }
    state.currentPV = continuationArr || (bestMove ? [bestMove] : []);
    if (bestMove && /^[a-h][1-8][a-h][1-8][qrbn]$/i.test(bestMove)) {
        state.lastRecommendedPromo = { move: bestMove.toLowerCase(), fen: state.lastSentFEN, at: performance.now() };
    }
    if (!isSilentOn()) PromoVisual.draw();
    if (!isSilentOn()) {
        if (isFinal || !state.isThinking) Visuals.add(bestMove, 'bestmove');
        else Visuals.add(bestMove, 'analysis');
        if (isPvArrowsOn()) PV.update(state.currentPV);
        else PV.clear();
        if (!isPz && !isVarCtx && settings.showMultiBest && state.lastCandidates?.length) MultiBest.update(state.lastCandidates, state.lastSentFEN);
        else MultiBest.clear();
    }
    const evalNum = (evalScore !== null && evalScore !== undefined) ? parseFloat(evalScore) : null;
    const parsedMate = (mate !== null && mate !== undefined && mate !== 0) ? parseInt(mate, 10) : NaN;
    const mateNum = (Number.isFinite(parsedMate) && parsedMate !== 0) ? parsedMate : null;
    const graderCoveringCur = Boolean(!isPz && !isVarCtx && settings.moveGrading && state.graderReady && (state.gradeSnapshots?.[state.lastSentFEN] || (state.graderSearching && state.graderActiveFen === state.lastSeenFEN && !state.graderActiveIsCand && (state.graderLiveDepth || 0) >= 5)));
    if (!isSilentOn() && !graderCoveringCur) {
        EvalBar.update(evalNum, mateNum);
    }
    let scoreTxt = "0.0", pvStr = "None", numericValForStatus = 0, isMate = false;
    if (mateNum !== null) {
        isMate = true; numericValForStatus = mateNum;
        scoreTxt = `M${Math.abs(mateNum)}`; if (mateNum < 0) scoreTxt = "-" + scoreTxt;
    } else if (evalNum !== null && !Number.isNaN(evalNum)) {
        numericValForStatus = evalNum;
        scoreTxt = (evalNum > 0 ? "+" : "") + evalNum;
    }
    if (continuationArr && continuationArr.length) pvStr = continuationArr.slice(0, 10).join(" ");
    const statusData = getEvalStatusData(numericValForStatus, isMate);
    const srcLbl = getCloudSourceLabel();
    const durHtml = (!isPz && settings.engineMode === "cloud" && srcLbl)
        ? `${srcLbl}${duration ? ` · ${duration}s` : ""}`
        : (duration ? `(${duration}s)` : "");
    state.lastConcludedDepth = depth || null;
    let wcHtml = "";
    const depthLbl = (depth && (typeof depth === "number" || /^\d+$/.test(String(depth)))) ? `Depth ${depth}` : (depth || "");
    if (depthLbl && winChance) wcHtml = `${depthLbl} · ${Math.round(winChance)}%`;
    else if (depthLbl) wcHtml = `${depthLbl}${duration ? ` · ${duration}s` : ""}`;
    else if (winChance) wcHtml = `${Math.round(winChance)}% win`;

    const activeTitle = getActiveModelTitle();
    if (!graderCoveringCur) {
        state.hudEvalTxt = scoreTxt;
        state.hudStatus = statusData;
    }
    state.hudMove = bestMove || "--";
    state.lastMoveResult = formatMoveResult(activeTitle, wcHtml, bestMove || "--");
    state.lastLiveResult = formatLiveResult(scoreTxt, statusData, durHtml, pvStr);

    const humanTimingActive = !isPz && Boolean(isVarCtx ? (isBughouseContext(getActiveGame()) ? isBughouseSmartTimingOn(getActiveGame()) : settings.varHumanMode) : settings.humanMode);
    if (!isPz && !isVarCtx && !isHumanModeActive() && state.lastSentFEN) {
        state._lastPlayedAnalyzedFen = state.lastSentFEN;
        state._lastPlayedAnalyzedMove = bestMove;
        if (Array.isArray(continuationArr) && continuationArr.length >= 2 && continuationArr[0]?.slice(0, 4) === bestMove?.slice(0, 4)) {
            state.plannedPV = continuationArr.slice(1);
        }
    }
    if (isPz) {
        const pzMs = computePuzzleMoveDelayMs(bestMove, mateNum);
        state.moveTargetTime = state.analysisStartTime + pzMs;
        state.calculatedDelay = (Math.max(0, state.moveTargetTime - performance.now()) / 1000).toFixed(2);
    } else if (!humanTimingActive) {
        let effDelayMs = state._chosenDelayMs || 0;
        if (state.searchTrace?.isScramble) {
            const scrCfg = getScrambleConfig();
            const isFsPm = !isVarCtx && settings.scramblePremoveMode === "fullsend";
            if (isFsPm || scrCfg.maxMs <= 0) {
                effDelayMs = 0;
                state.lastTelemetryTag = isFsPm ? "FULL-SEND" : "SCRAM-0";
            } else {
                state.lastTelemetryTag = "SCRAMBLE";
            }
            // Anchor to analysisStartTime so engine calculation overlaps with the delay window instead of stacking after it.
            const baseAt = state.analysisStartTime || performance.now();
            state.moveTargetTime = baseAt + effDelayMs;
            state.calculatedDelay = (Math.max(0, effDelayMs) / 1000).toFixed(2);
        } else if (state.searchTrace?.isFlagOpp) {
            const flCfg = getFlagOppConfig();
            if (flCfg.maxMs <= 0) effDelayMs = 0;
            state.lastTelemetryTag = "FLAG-OPP";
            const baseAt = state.analysisStartTime || performance.now();
            state.moveTargetTime = baseAt + effDelayMs;
            state.calculatedDelay = (Math.max(0, effDelayMs) / 1000).toFixed(2);
        } else {
            state.moveTargetTime = performance.now() + effDelayMs;
            state.calculatedDelay = (effDelayMs / 1000).toFixed(2);
        }
    } else if (!Number.isFinite(state.moveTargetTime)) {
        const fbMs = 800;
        state.moveTargetTime = performance.now() + fbMs;
        if (state.calculatedDelay === "...") state.calculatedDelay = (fbMs / 1000).toFixed(2);
    }

    if (!isPz && !isVarCtx && settings.moveGrading) {
        const mLocal = settings.engineMode === "local" ? getEngineById(settings.localModelId || "sf19_lite") : null;
        const fullStrength = (!mLocal || mLocal.format !== "onnx") &&
            !settings.autoSkill && !settings.searchMoves.trim() &&
            (settings.engineMode !== "local" || (settings.localSkillLevel === 20 && !settings.localLimitStrength));
        const snapD = Math.max(parseInt(depth, 10) || 0, parseInt(state.localMultiPV?.[1]?.depth, 10) || 0);
        if (fullStrength && isFinal && state.lastSentFEN && (mateNum !== null || snapD >= Math.max(9, getTargetGradeDepth() - 4))) {

            const pv1 = state.localMultiPV?.[1];
            const snapMove = pv1?.move || bestMove;
            const snapEval = pv1 ? (pv1.type === "mate" ? null : (pv1.whiteVal / 100).toFixed(2)) : (evalNum !== null ? String(evalNum) : null);
            const snapMate = pv1 ? (pv1.type === "mate" ? pv1.whiteVal : null) : mateNum;
            const snapSide = (state.lastSentFEN.split(" ")[1] || "w");
            recordGradeSnapshot(state.lastSentFEN, {
                bestMove: snapMove,
                pv: pv1?.pv ? pv1.pv.split(" ") : (Array.isArray(continuationArr) ? continuationArr : [snapMove]),
                evalWhite: snapEval,
                mate: snapMate,
                gap12Win: computeGap12WinPct(state.localMultiPV, snapSide),
                hasAltMove: state.localMultiPV?.[2] ? Boolean(state.localMultiPV[2].move) : true,
                depth: Math.max(snapD, getTargetGradeDepth())
            });
        }
    }
    if (!isPz && !isVarCtx && (settings.moveGrading || settings.autoSkill)) {
        if (isBlunderGuardActive() && hasGuardedGrades()) {
            if (!state.graderEngine && !state.graderLoading) initGraderEngine();
            if (state.lastSentFEN && !state.gradeSnapshots?.[state.lastSentFEN]) {
                enqueueGraderFen(state.lastSentFEN, true);
            }
            if (isFinal && bestMove && state.lastSentFEN && !String(bestMove).includes("@")) {
                const afterSim = simulateUciFen(state.lastSentFEN, bestMove);
                if (afterSim?.fen && !afterSim.isCheckmate && !state.gradeSnapshots?.[afterSim.fen]) {
                    enqueueGraderFen(afterSim.fen, true);
                }
            }
        }
        pumpGraderQueue();
    }
    if (isFinal && !isPuzzlePage() && typeof SoundMods !== "undefined") SoundMods.play("ready");
    if (isFinal && bestMove && settings.moveAudio && typeof MoveAudio !== "undefined") {
        if (!(!isPz && !isVarCtx && isBlunderGuardActive() && checkBlunderGuard(bestMove, state.lastSentFEN).triggered)) {
            MoveAudio.speakBest(bestMove, state.lastSentFEN);
        }
    }
    if (isAutoMoveOn()) {
        state.pendingManualMove = false;
        triggerAutoMove();
    } else if (state.pendingManualMove) {
        state.pendingManualMove = false;
        const game = getActiveGame();
        if (game && isUserTurn(game) && state.currentBestMove) playMove(state.currentBestMove, true);
    }

}

function isUserTurn(game) {
    if (!game || state.isBrowsingHistory) return false;
    if (typeof game.isViewingLive === "function" && !game.isViewingLive()) return false;
    const isPz = isPuzzlePage();
    let playingAs = null;
    let turn = null;
    try {
        if (typeof game.getPlayingAs === "function") playingAs = game.getPlayingAs();
        if (typeof game.getTurn === "function") turn = game.getTurn();
    } catch (_) { return false; }

    const norm = (v) => {
        if (v === 1 || v === "w" || v === "white") return 1;
        if (v === 2 || v === "b" || v === "black") return 2;
        return null;
    };
    let pNorm = norm(playingAs);
    const tNorm = norm(turn);

    if (isPz) {
        if (typeof game.isGameOver === "function" && game.isGameOver()) return false;
        if (!isCgSite() && typeof game.getMode === "function") {
            const modeName = game.getMode()?.name;
            if (modeName && modeName !== "playing") return false;
        }
        if (pNorm === null) pNorm = isBoardFlipped(state.board) ? 2 : 1;
        if (tNorm === null) return false;
        const nowPzUt = performance.now();
        if (!state._pzDomOverCache || (nowPzUt - state._pzDomOverCache.at) >= 120) {
            let pzOver = false;
            if (isCgSite()) {
                pzOver = Boolean(
                    document.querySelector(".puzzle__feedback.win, .puzzle__feedback.loss, .puzzle__feedback.after, .storm--end, .storm--post, .storm--pre, .racer--pre, .racer--post, .racer__post, .racer__results") ||
                    (document.querySelector(".racer-app, .racer") && !document.querySelector(".racer--racing")) ||
                    (document.querySelector(".storm-app, .storm") && !document.querySelector(".storm--play"))
                );
            } else {
                pzOver = Boolean(document.querySelector(".game-result-component, .game-over-modal-content, .battle-over-buttons-button"));
            }
            state._pzDomOverCache = { val: pzOver, at: nowPzUt };
        }
        if (state._pzDomOverCache.val) return false;
        return pNorm === tNorm;
    }

    // If player has no assigned playing seat (not in a game, spectator, or waiting screen)
    if (pNorm === null || tNorm === null) return false;
    if (typeof game.isPlaying === "function" && !game.isPlaying()) return false;
    if (typeof game.isGameOver === "function" && game.isGameOver()) return false;

    const nowUt = performance.now();
    if (!state._domOverCache || (nowUt - state._domOverCache.at) >= 140) {
        const overEls = document.querySelectorAll('.game-result-component, .game-over-modal-content, .game-over-modal-shell-content, .game-over-modal-shell-container, [class*="game-over-modal"], .daily-game-footer-game-over, .result-wrap');
        let anyVisibleOver = false;
        for (const el of overEls) {
            if (isVisibleDomEl(el)) { anyVisibleOver = true; break; }
        }
        state._domOverCache = { val: anyVisibleOver, at: nowUt };
    }
    if (state._domOverCache.val) return false;


    return pNorm === tNorm;
}

function shouldWaitForBlunderGuardGrader(fen, move, nowMs = performance.now(), game = null) {
    if (isPuzzlePage() || !fen || !move || !isBlunderGuardActive(game) || !hasGuardedGrades()) return false;
    if (!state.graderReady || !state.graderEngine || state.searchTrace?.isScramble || state.searchTrace?.isFlagOpp) return false;
    const bgWaitKey = `${fen}|${move}`;
    const afterBg = !String(move).includes("@") ? simulateUciFen(fen, move) : null;
    const missingSnap = !state.gradeSnapshots?.[fen] || (afterBg?.fen && !afterBg.isCheckmate && !state.gradeSnapshots?.[afterBg.fen]);
    if (!missingSnap) {
        if (state._bgWaitKey === bgWaitKey) state._bgWaitKey = "";
        return false;
    }
    const clkBg = getClockTimesMs(game || getActiveGame(), fen);
    const sideBg = (String(fen).split(" ")[1] || "w");
    const myMsBg = clkBg ? (sideBg === "w" ? clkBg.wMs : clkBg.bMs) : null;
    const maxWaitMs = (myMsBg !== null && myMsBg <= 20000) ? 650 : 2200;
    if (state._bgWaitKey !== bgWaitKey) {
        state._bgWaitKey = bgWaitKey;
        state._bgWaitAt = nowMs;
        if (!state.gradeSnapshots?.[fen]) enqueueGraderFen(fen, true);
        if (afterBg?.fen && !afterBg.isCheckmate && !state.gradeSnapshots?.[afterBg.fen]) enqueueGraderFen(afterBg.fen, true);
    }
    const keepWaiting = (nowMs - (state._bgWaitAt || nowMs)) < maxWaitMs;
    if (!keepWaiting && state._bgWaitKey === bgWaitKey) state._bgWaitKey = "";
    return keepWaiting;
}

function triggerAutoMove() {
    if (state._autoMoveTimerId) {
        clearTimeout(state._autoMoveTimerId);
        state._autoMoveTimerId = null;
    }
    const game = getActiveGame();
    if (!isAutoMoveOn() || !state.currentBestMove || !game || !isUserTurn(game) || isPzStopRatingReached()) {
        sfDbg("TRIGGER_AM_SKIP", {
            autoMove: isAutoMoveOn(),
            best: state.currentBestMove,
            hasGame: Boolean(game),
            userTurn: game ? isUserTurn(game) : false,
            pzStop: isPzStopRatingReached()
        });
        return;
    }
    if (!isPuzzlePage()) {
        if (isPremoveBlockingTurn()) { sfDbg("TRIGGER_AM_SKIP_PM"); return; }
        const spPending = Boolean(state._attemptedStartPosMove && state._startPosPlayAt && (performance.now() - state._startPosPlayAt) < 2200);
        if (isStartPosFen(state.lastSentFEN) && spPending) { sfDbg("TRIGGER_AM_SKIP_STARTPOS"); return; }
    }
    const expectedMove = state.currentBestMove;
    const expectedFen = state.lastSentFEN;
    const wait = Math.max(0, state.moveTargetTime - performance.now());
    sfDbg("TRIGGER_AM_ARMED", { expectedMove, waitMs: Math.round(wait) });
    if (wait <= 4) {
        if (shouldWaitForBlunderGuardGrader(expectedFen, expectedMove, performance.now(), game)) {
            state._autoMoveTimerId = setTimeout(triggerAutoMove, 90);
            return;
        }
        playMove(expectedMove);
        return;
    }
    state._autoMoveTimerId = setTimeout(() => {
        state._autoMoveTimerId = null;
        const liveGame = getActiveGame();
        if (!isAutoMoveOn() || !liveGame || !isUserTurn(liveGame) || isPzStopRatingReached()) {
            sfDbg("TIMER_AM_ABORT_TURN", { autoMove: isAutoMoveOn(), userTurn: liveGame ? isUserTurn(liveGame) : false });
            return;
        }
        if (state.lastSentFEN !== expectedFen || state.currentBestMove !== expectedMove) {
            sfDbg("TIMER_AM_ABORT_STALE", { sameFen: state.lastSentFEN === expectedFen, curBest: state.currentBestMove, expectedMove });
            return;
        }
        if (!isPuzzlePage()) {
            if (isPremoveBlockingTurn()) { sfDbg("TIMER_AM_ABORT_PM"); return; }
            const spPending = Boolean(state._attemptedStartPosMove && state._startPosPlayAt && (performance.now() - state._startPosPlayAt) < 2200);
            if (isStartPosFen(expectedFen) && spPending) { sfDbg("TIMER_AM_ABORT_STARTPOS"); return; }
            if (shouldWaitForBlunderGuardGrader(expectedFen, expectedMove, performance.now(), liveGame)) {
                state._autoMoveTimerId = setTimeout(triggerAutoMove, 90);
                return;
            }
        }
        playMove(expectedMove);
    }, wait);
}


function handleError(type, err) {
    state.isThinking = false;
    state.pendingManualMove = false;
    console.error(type, err);
    state.lastMoveResult = formatMoveResult(escapeHtml(getActiveModelTitle()), "Error", "--");
    state.lastLiveResult = formatLiveResult("!", { text: escapeHtml(type), color: "#f85149" }, "", escapeHtml(err?.message || String(err || "Check console")));
    updateUI();
}

Object.assign(exports, {
    analyze,
    estimateCursorTrajectoryMs,
    getScrambleConfig,
    getFlagOppConfig,
    isFlagOppActive,
    computeSmartScrambleBudget,
    computeClockPacing,
    tSafe,
    getCloudSourceLabel,
    getActiveModelTitle,
    formatMoveResult,
    formatLiveResult,
    updateCalculatedDelay,
    processBestMove,
    isUserTurn,
    shouldWaitForBlunderGuardGrader,
    triggerAutoMove,
    handleError
});
