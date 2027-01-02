const { RT } = require("../core/runtime.js");
const { getEngineById } = require("../engines/registry.js");
const { state, HUMAN_PRESETS, settings } = require("../core/state.js");
const { sfDbg, isIosDevice, isMobileDevice, isPuzzlePage, isAutoRunOn, shouldLeadSimMouse, isHumanModeActive, isBughouseContext, isBughouseSmartTimingOn, isSilentOn, getActiveGame, detectActiveVariant, resolveUciVariantName, isFogOfWarContext, isFairyVariantContext } = require("../core/config.js");
const { isAttackedBy, fenToBoard64, detectMoveBetweenFens } = require("../chess/board-fen.js");
const { ChessMini } = require("../chess/chess-mini.js");
const { getClockTimesMs, readBughousePartnerState, isValidStandardFen, isValidVariantFen } = require("./clocks.js");
const { Visuals } = require("../visuals/visual-manager.js");
const { isMaiaLocalActive, getTargetGradeDepth, isBlunderGuardActive, hasGuardedGrades } = require("../visuals/grade-promo-visuals.js");
const { PV, getMultiBestCount, buildCandidatesFromMultiPV, scoreFocusCandidate, pickFocusMove, pickMaiaFocusMove } = require("../visuals/pv-multibest.js");
const { EvalBar, getEvalStatusData } = require("../visuals/eval-bar.js");
const { setEngineStatus, sendEngineInitCommands, revokeEngineBlobUrls, isWasmCspError, getEffectiveLocalModelId, recoverLocalEngineCrash } = require("../engines/engine-core.js");
const { readCache, writeCache, deleteCache, recordCacheMeta, invalidateStorageCache, isValidBinaryPayload, registerLocalDlHandle, xhrBinary, updateProgressUI } = require("../engines/cache-download.js");
const { initGraderEngine, pumpGraderQueue } = require("../engines/grader.js");
const { loadLocalEngine } = require("../engines/loader.js");
const { encodeHivemindPlanes, generateBughouseLegalMoves, decodeHivemindResult, applyHivemindTacticalGuard } = require("../engines/hivemind.js");
const { toObscuroObservation } = require("../engines/obscuro-fow.js");
const { analyzeMoveFeatures, analyzeBoardGeometry, computeCognitiveContext, computeOpponentFingerprint, computePositionLandscape, computeNarrativeAffect, getLatestEvalForYou, getEvalForYouFromPV, computeAutoSkillElo, smoothAutoSkillElo, getSkillReductionProfile, eloToHumanPreset, pickAutoSkillMove, computeHumanTiming, computeHumanGradientDecision, computeVariantMaterialPhase, computeVariantHumanTiming, pickBughouseMove, avoidUnnecessaryRepetition, pickMaiaCandidate, isCheckmateMove } = require("./human-gradient.js");
const { prepareCloudHumanContext } = require("./cloud-apis.js");
const getScrambleConfig = (...args) => require("./dispatch.js").getScrambleConfig(...args);
const isFlagOppActive = (...args) => require("./dispatch.js").isFlagOppActive(...args);
const computeSmartScrambleBudget = (...args) => require("./dispatch.js").computeSmartScrambleBudget(...args);
const computeClockPacing = (...args) => require("./dispatch.js").computeClockPacing(...args);
const estimateCursorTrajectoryMs = (...args) => require("./dispatch.js").estimateCursorTrajectoryMs(...args);
const getActiveModelTitle = (...args) => require("./dispatch.js").getActiveModelTitle(...args);
const formatMoveResult = (...args) => require("./dispatch.js").formatMoveResult(...args);
const formatLiveResult = (...args) => require("./dispatch.js").formatLiveResult(...args);
const processBestMove = (...args) => require("./dispatch.js").processBestMove(...args);
const isUserTurn = (...args) => require("./dispatch.js").isUserTurn(...args);
const handleError = (...args) => require("./dispatch.js").handleError(...args);
const getPuzzleSolutionObj = (...args) => require("../puzzles/solution-reader.js").getPuzzleSolutionObj(...args);
const updateLocalSettingsUI = (...args) => require("../ui/theme.js").updateLocalSettingsUI(...args);
const updateUI = (...args) => require("../ui/update-ui.js").updateUI(...args);

function postToLocal(cmd) {
    if (!state.localEngine) return false;
    try { state.localEngine.postMessage(cmd); return true; } catch (_) { return false; }
}

// Stockfish NNUE UCI_Elo is already calibrated for 1320-3190 — avoid subtracting an extra -120 penalty.
function computeSfCalElo(effAutoElo) {
    const e = Number(effAutoElo) || 1500;
    if (e >= 1320) return Math.min(3190, Math.round(e));
    return Math.round(Math.max(1000, e));
}

function applyAutoSkillUciCmds(targetCmds, m, autoElo, sr, maxDepth, isScramble = false) {
    const srDrop = sr?.eloDrop || 0;
    const effAutoElo = Math.max(150, (Number(autoElo) || 1500) - srDrop);
    const sfCalElo = computeSfCalElo(effAutoElo);
    let cappedDepth = null;
    let weakened = true;
    if ((sr?.level ?? 50) <= 50 && effAutoElo >= 2850) {
        weakened = false;
        if (m.hasNNUE) targetCmds.push("setoption name UCI_LimitStrength value false");
        if (m.hasSkillLevel) targetCmds.push("setoption name Skill Level value 20");
    } else if (m.hasNNUE) {
        // Keep NNUE UCI_LimitStrength active at >=1320 (instead of jumping to Skill Level 12) and soften sub-1320 via MultiPV.
        targetCmds.push("setoption name UCI_LimitStrength value true");
        targetCmds.push(`setoption name UCI_Elo value ${Math.min(3190, Math.max(1320, sfCalElo))}`);
        if (m.hasSkillLevel) targetCmds.push("setoption name Skill Level value 20");
        if (!isScramble && effAutoElo < 1320) {
            const capD = Math.max(7, Math.min(12, Math.round(7 + ((Math.max(600, effAutoElo) - 600) / 720) * 5)));
            cappedDepth = Math.min(maxDepth, capD);
        }
    } else {
        if (m.hasSkillLevel) {
            const sk = Math.round(((Math.min(1320, Math.max(600, effAutoElo)) - 600) / 720) * 5);
            targetCmds.push(`setoption name Skill Level value ${Math.min(20, Math.max(0, sk))}`);
        }
        if (!isScramble && effAutoElo < 1320) {
            const capD = Math.max(6, Math.min(11, Math.round(6 + ((Math.max(600, effAutoElo) - 600) / 720) * 5)));
            cappedDepth = Math.min(maxDepth, capD);
        }
    }
    return { effAutoElo, sfCalElo, cappedDepth, weakened };
}

// A rolling FEN cache is not proof of where the recorded moves began.
// Verify that the complete recorded sequence actually reaches this position.
function hasMatchingUciHistory(fen) {
    if (!state.uciHistoryValid || !Array.isArray(state.uciHistory) || !state.uciHistory.length) return false;
    const parts = fen.split(" ");
    const ply = (Number(parts[5]) - 1) * 2 + (parts[1] === "b" ? 1 : 0);
    if (!Number.isSafeInteger(ply) || state.uciHistory.length !== ply) return false;
    try {
        const replay = new ChessMini();
        for (const move of state.uciHistory) {
            if (typeof move !== "string" || !replay.moveUCI(move)) return false;
        }
        const actual = replay.fen().split(" ");
        // En passant representation can differ across board providers.
        return actual.slice(0, 3).join(" ") === parts.slice(0, 3).join(" ");
    } catch (_) {
        return false;
    }
}

// Keep only the contiguous trailing FEN chain immediately preceding `fen` so missed
// poll frames, snapbacks, or DOM glitches never feed scrambled history planes to Maia-3.
function getContiguousPriorFens(fen, history, maxCount = 7) {
    if (!fen || !Array.isArray(history) || !history.length || !isValidStandardFen(fen)) return [];
    const boardOnly = (f) => String(f || "").split(" ")[0];
    const sideOf = (f) => String(f || "").split(" ")[1] || "";
    const fullmoveOf = (f) => {
        const n = parseInt(String(f || "").split(" ")[5], 10);
        return Number.isFinite(n) && n > 0 ? n : null;
    };
    const out = [];
    let nextFen = fen;
    let idx = history.length - 1;
    while (idx >= 0 && history[idx] && boardOnly(history[idx]) === boardOnly(fen) && sideOf(history[idx]) === sideOf(fen)) {
        idx--;
    }
    while (idx >= 0 && out.length < maxCount) {
        const prevFen = history[idx];
        idx--;
        if (!prevFen || !isValidStandardFen(prevFen)) break;
        const pSide = sideOf(prevFen);
        const nSide = sideOf(nextFen);
        if (!pSide || !nSide || pSide === nSide) break;
        const pFull = fullmoveOf(prevFen);
        const nFull = fullmoveOf(nextFen);
        if (pFull !== null && nFull !== null) {
            const expFull = pSide === "b" ? pFull + 1 : pFull;
            if (nFull !== expFull) break;
        }
        if (!detectMoveBetweenFens(prevFen, nextFen).singleHalfMove) break;
        out.push(prevFen);
        nextFen = prevFen;
    }
    return out.reverse();
}

function analyzeFogOfWar(fogObs) {
    if (!fogObs || !fogObs.ownPieces || !fogObs.obsKey) {
        state.isThinking = false;
        return;
    }
    if (!state.localEngine || state.engineStatus !== "ready" || state._loadedModelId !== "obscuro_fow") {
        state._pendingFogObs = fogObs;
        state.isThinking = false;
        if (state.engineStatus !== "error" && !isIosDevice() && !state.engineLoadingInProgress && state.engineStatus !== "loading") {
            loadLocalEngine();
        }
        updateUI();
        return;
    }
    if (fogObs.gameId && state._lastFogGameId && state._lastFogGameId !== fogObs.gameId) {
        try { state.localEngine.postMessage({ type: "fow_reset" }); } catch (_) {}
        state._lastFogCommittedUci = "";
        state._lastFogPrevPlayed = false;
    }
    state._lastFogGameId = fogObs.gameId;
    const obs = toObscuroObservation(fogObs, {
        fowDifficulty: settings.localFowDifficulty,
        fowTimeMs: settings.localFowTimeMs,
        fowWorlds: settings.localFowWorlds,
        fowMaxRounds: settings.localFowMaxRounds
    });
    if (!obs) {
        state.isThinking = false;
        return;
    }
    const reqId = (state._fowRequestSeq = (state._fowRequestSeq || 0) + 1);
    state._fowReqId = reqId;
    state._fowSentKey = fogObs.obsKey;
    state._lastFogSentKey = fogObs.obsKey;
    state.isThinking = true;
    state.analysisStartTime = performance.now();
    state.lastSentFEN = fogObs.partialFen;
    state.lastSanitizedBoardFEN = fogObs.obsKey;
    const committedUci = state._lastFogCommittedUci || "";
    const autoCommitPrev = Boolean(state._lastFogPrevPlayed);
    state._lastFogCommittedUci = "";
    state._lastFogPrevPlayed = false;
    state.lastLiveResult = formatLiveResult("...", { text: "Obscuro Thinking...", color: "#58a6ff" }, "", "Maintaining belief set...");
    updateUI();
    try {
        state.localEngine.postMessage({
            type: "fow_step",
            reqId,
            gameId: fogObs.gameId || "default",
            observation: obs,
            sfDepth: settings.localFowSfDepth,
            committedUci,
            autoCommitPrev
        });
    } catch (_) {
        state._fowReqId = null;
        state.isThinking = false;
        state._lastFogSentKey = "";
    }
}

function analyzeLocal(fen, depth) {
    if (isFogOfWarContext(getActiveGame()) && state._fogObs) {
        analyzeFogOfWar(state._fogObs);
        return;
    }
    const activeVar = detectActiveVariant(getActiveGame());
    if (activeVar.isLobby || activeVar.supported === false) {
        state.isThinking = false;
        state.currentBestMove = null;
        if (activeVar.supported === false) {
            state.lastMoveResult = formatMoveResult(activeVar.label || "Variant", "Unsupported", "--");
            state.lastLiveResult = formatLiveResult("!", { text: "Variant Unsupported", color: "#f85149" }, "", `${activeVar.label || "This variant"} is not supported.`);
            updateUI();
        }
        return;
    }
    if (!isValidVariantFen(fen, activeVar)) {
        sfDbg("LOCAL_INVALID_FEN", { fen, variant: activeVar.key });
        state.isThinking = false;
        state.lastSanitizedBoardFEN = "";
        if (state._pendingManualAnalyze) {
            state._pendingManualAnalyze = false;
            state.lastMoveResult = formatMoveResult(getActiveModelTitle(), "Invalid FEN", "--");
            state.lastLiveResult = formatLiveResult("!", { text: "Invalid Position FEN", color: "#f85149" }, "", String(fen || "").slice(0, 80) || "Empty FEN");
            updateUI();
        }
        return;
    }
    if (!state.localEngine || state.engineStatus !== "ready") {
        sfDbg("LOCAL_NOT_READY", { hasEngine: Boolean(state.localEngine), status: state.engineStatus, loading: state.engineLoadingInProgress, standby: Boolean(state._lobbyStandby) });
        const localErrCloudFallback = Boolean(
            !isFairyVariantContext(getActiveGame()) &&
            state.engineStatus === "error" &&
            !state.engineLoadingInProgress
        );
        if ((isIosDevice() || localErrCloudFallback) && !state.engineLoadingInProgress && state.engineStatus !== "loading") {
            // Standard Cloud APIs do not understand Fairy variants — prompt to launch Fairy-Stockfish instead.
            if (isFairyVariantContext(getActiveGame())) {
                state.isThinking = false;
                if (state.engineStatus !== "error") {
                    const msg = `Open Local Engines to launch Fairy-Stockfish for ${activeVar.key}.`;
                    state.lastMoveResult = formatMoveResult(getActiveModelTitle(), "Variant", activeVar.key);
                    state.lastLiveResult = formatLiveResult("!", { text: "Needs Fairy-Stockfish", color: "#d29922" }, "", msg);
                    updateUI();
                }
                return;
            }
            // Keep games alive after opening book ends when Local mode is paused on iOS or errored — fall back to Cloud without overwriting settings.engineMode.
            state._localCloudFallbackActive = true;
            state._cloudRetryAt = 0;
            require("./cloud-apis.js").analyzeCloud(fen, Math.min(18, depth), false);
            return;
        }
        state.pendingFen = fen;
        state.pendingDepth = depth;
        state.isThinking = false;
        if (state._pendingManualAnalyze) {
            state.lastLiveResult = formatLiveResult("...", { text: state.engineStatus === "error" ? "Restarting Engine..." : "Waiting for Engine...", color: "#58a6ff" }, "", `Status: ${state.engineStatus || "idle"}`);
            updateUI();
        }
        // Never clear lastSanitizedBoardFEN while engineStatus === "error" — that caused a 40Hz retry/lag loop!
        if (state.engineStatus !== "error" && !isIosDevice() && !state.localEngine && !state.engineLoadingInProgress && state.engineStatus !== "loading") {
            loadLocalEngine();
        }
        return;
    }
    state._localCloudFallbackActive = false;
    const gTarget = settings.moveGrading ? getTargetGradeDepth() : 10;
    const gNeeded = state.graderActiveFen === state.lastSeenFEN || state.pendingGrades.some(pg => pg.prevFen === state.graderActiveFen || pg.currFen === state.graderActiveFen);
    const gNearDone = (state.graderLiveDepth || 0) >= Math.max(8, gTarget - 2) && gNeeded && !state.graderActiveIsCand;
    if (settings.gradeOrder !== "priority" && state.graderSearching && state.graderEngine && !state.graderStopSent && !gNearDone) {
        const yieldedFen = state.graderActiveFen;
        state.graderAborted = true;
        state.graderStopSent = true;
        try { state.graderEngine.postMessage("stop"); } catch (_) {}
        if (yieldedFen && !state.gradeSnapshots[yieldedFen] && !state.graderQueue.includes(yieldedFen)) {
            state.graderQueue.unshift(yieldedFen);
        }
    }
    const effLocalId = state._loadedModelId || getEffectiveLocalModelId();
    const m = getEngineById(effLocalId);
    if (isFairyVariantContext(getActiveGame()) && !m.isFairy) {
        state.isThinking = false;
        state.lastMoveResult = formatMoveResult(getActiveModelTitle(), "Variant", activeVar.key);
        state.lastLiveResult = formatLiveResult("!", { text: "Needs Fairy-Stockfish", color: "#d29922" }, "", `Select Fairy-Stockfish ST/MT for ${activeVar.key}.`);
        updateUI();
        return;
    }
    if (m.isFairy && !m.isHivemind && state._availableUciVariants?.size > 0 && !resolveUciVariantName(activeVar, state._availableUciVariants).supported) {
        state.isThinking = false;
        state.currentBestMove = null;
        state.lastMoveResult = formatMoveResult(getActiveModelTitle(), "Unsupported", "--");
        state.lastLiveResult = formatLiveResult("!", { text: "Variant Unsupported", color: "#f85149" }, "", `${activeVar.label || activeVar.key} is not supported by ${getActiveModelTitle()}.`);
        updateUI();
        return;
    }
    if (m.format === "onnx" && m.isHivemind) {
        if (!isBughouseContext(getActiveGame())) {
            state.isThinking = false;
            state.lastMoveResult = formatMoveResult(getActiveModelTitle(), "Bughouse Only", "--");
            state.lastLiveResult = formatLiveResult("!", { text: "Bughouse Only", color: "#d29922" }, "", "Select Fairy-Stockfish ST/MT for other variants.");
            updateUI();
            return;
        }
        const gameNow = getActiveGame();
        const hmSide = (fen.split(" ")[1] === "b") ? "b" : "w";
        const hmClks = getClockTimesMs(gameNow, fen);
        const hmPartner = readBughousePartnerState(hmSide);
        const myMs = hmClks ? (hmSide === "w" ? hmClks.wMs : hmClks.bMs) : null;
        const myOppMs = hmClks ? (hmSide === "w" ? hmClks.bMs : hmClks.wMs) : null;
        // Use smoothed non-stall move times so HM-SIT 4s waits never poison Hivemind's clock lead/speed planes.
        if (Number.isFinite(state.oppLastThinkMs) && state.oppLastThinkMs >= 120 && state.oppLastThinkMs <= 4000) {
            state._hmOppMoveMs = state._hmOppMoveMs > 0
                ? Math.round(state._hmOppMoveMs * 0.7 + state.oppLastThinkMs * 0.3)
                : Math.round(state.oppLastThinkMs);
        }
        const teamMoveMs = Math.max(150, Math.min(3000, Number(state._hmTeamMoveMs) || 1200));
        const oppMoveMs = Math.max(150, Math.min(3000, Number(state._hmOppMoveMs) || 1200));
        const posKeyA = (fenToBoard64(fen)?.join("") || "") + "|" + hmSide;
        const repCountA = posKeyA && state.posVisitCounts ? (state.posVisitCounts[posKeyA] || 0) : 0;
        const legalMoves = generateBughouseLegalMoves(fen);
        if (!legalMoves.length) {
            state.isThinking = false;
            updateUI();
            return;
        }
        const planes = encodeHivemindPlanes({
            fenA: fen,
            fenB: hmPartner?.board2Fen || "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR[] w KQkq - 0 1",
            teamSide: hmSide,
            myMs,
            myOppMs,
            partnerMs: hmPartner?.partnerMs ?? null,
            partnerOppMs: hmPartner?.partnerOppMs ?? null,
            teamMoveMs,
            oppMoveMs,
            lastMoveA: state.oppLastUCI || null,
            repetitionsA: repCountA
        });
        const reqId = (state._hmRequestSeq = (state._hmRequestSeq || 0) + 1);
        state._hmReqId = reqId;
        state._hmSentFen = fen;
        state._hmSentAt = performance.now();
        state._hmLegalMoves = legalMoves;
        state._hmTeamSide = hmSide;
        state._hmClocks = hmClks;
        state._hmPartner = hmPartner;
        state.lastLiveResult = formatLiveResult("...", { text: "Hivemind Thinking...", color: "#58a6ff" }, "", "Evaluating both boards...");
        updateUI();
        try {
            state.localEngine.postMessage({ type: "hm_predict", reqId, planes }, [planes.buffer]);
        } catch (_) {
            try {
                state.localEngine.postMessage({ type: "hm_predict", reqId, planes });
            } catch (__) {
                state._hmReqId = null;
                state.isThinking = false;
                state.lastSanitizedBoardFEN = "";
            }
        }
        return;
    }
    if (m.format === "onnx") {
        const ctx = prepareCloudHumanContext(fen, 1, 1);
        const reqId = (state._maiaRequestSeq = (state._maiaRequestSeq || 0) + 1);
        state._maiaReqId = reqId;
        const maiaSide = (fen.split(" ")[1] || "w");
        const maiaMyMs = ctx.clocks ? (maiaSide === "w" ? ctx.clocks.wMs : ctx.clocks.bMs) : 180000;
        const maiaAvgMs = Number(state._maiaAvgLatencyMs) || 0;
        const maiaLowClock = Boolean(ctx.clocks && (ctx.isScramble || maiaMyMs <= 20000 || (maiaAvgMs > 0 && maiaAvgMs > maiaMyMs * 0.14)));
        const priorFens = !maiaLowClock ? getContiguousPriorFens(fen, state.fenHistory, 7) : [];
        const canUsePriorMoves = !maiaLowClock && hasMatchingUciHistory(fen);
        let elo = Math.min(2600, Math.max(600, Number(settings.localMaiaElo) || 1500));
        const curGameSeq = state._gameSessionSeq || 0;
        const curFatigueOn = Boolean(settings.autoSkillFatigue);
        if (state._smoothedMaiaGameSeq !== curGameSeq || state._lastMaiaFatigueState !== curFatigueOn) {
            state._smoothedMaiaAutoElo = null;
            state._smoothedMaiaGameSeq = curGameSeq;
            state._lastMaiaFatigueState = curFatigueOn;
        }
        state._maiaSentFen = fen;
        state._maiaSentAt = performance.now();
        state._maiaClocks = ctx.clocks;
        if (state._maiaTimeoutId) { clearTimeout(state._maiaTimeoutId); state._maiaTimeoutId = null; }
        // Fast SF19 grader safety bailout if Maia-3 risks flagging the clock or the worker already has an un-abortable predict in flight.
        const useCriticalGrader = Boolean(
            ctx.clocks &&
            ((state._maiaInFlight || 0) > 0 && ctx.isScramble ||
                (m.id === "maia3_79m" && (maiaMyMs <= 8000 || (ctx.isScramble && maiaAvgMs > maiaMyMs * 0.35))) ||
                (ctx.isScramble && maiaAvgMs > 0 && maiaAvgMs > maiaMyMs * 0.25)) &&
            state.graderEngine && state.graderReady && !state.graderSearching && !state._precomputeGraderJob && !state._maiaFocusJob
        );
        if (useCriticalGrader) {
            state._maiaReqId = null;
            const gJob = {
                resolve: (gRes) => {
                    state.isThinking = false;
                    const gMv = gRes?.move;
                    if (gMv && fen === state.lastSentFEN) {
                        processBestMove(gMv, "0.00", null, gRes?.pv?.length ? gRes.pv : [gMv], 50, "0.10", "SF Fast", true);
                        updateUI();
                    }
                },
                cp1: null, cp2: null, pv: null
            };
            state.graderSearching = true;
            state._precomputeGraderJob = gJob;
            try {
                state.graderEngine.postMessage(`position fen ${fen}`);
                state.graderEngine.postMessage("go depth 5 movetime 250");
                return;
            } catch (_) {
                state.graderSearching = false;
                state._precomputeGraderJob = null;
                state._maiaReqId = reqId;
            }
        }
        const dispatchMaiaPredict = (evOverride = null) => {
            if (state._maiaReqId !== reqId || state._maiaSentFen !== fen) return;
            if (settings.autoSkill) {
                const evForYou = evOverride !== null ? evOverride : getLatestEvalForYou(fen);
                const rawAutoElo = Math.min(2600, Math.max(600, computeAutoSkillElo(evForYou)));
                elo = Math.min(2600, Math.max(600, smoothAutoSkillElo(rawAutoElo, "maia")));
                state._activeAutoSkillElo = elo;
                state._activeAutoSkillEval = evForYou;
            } else {
                state._smoothedMaiaAutoElo = null;
            }
            state._lastMaiaElo = elo;
            if (ctx.clocks && (ctx.isScramble || maiaMyMs <= 14000)) {
                const timeoutMs = Math.min(1800, Math.max(450, Math.round(maiaMyMs * 0.22)));
                state._maiaTimeoutId = setTimeout(() => {
                    state._maiaTimeoutId = null;
                    if (state._maiaReqId !== reqId || state._maiaSentFen !== fen) return;
                    state._maiaReqId = null;
                    state._maiaTimeoutCount = (state._maiaTimeoutCount || 0) + 1;
                    state.isThinking = false;
                    if (state.graderEngine && state.graderReady && !state.graderSearching && !state._precomputeGraderJob) {
                        const fJob = {
                            resolve: (gRes) => {
                                if (gRes?.move && fen === state.lastSentFEN) {
                                    processBestMove(gRes.move, "0.00", null, gRes?.pv?.length ? gRes.pv : [gRes.move], 50, "0.20", "SF Backup", true);
                                    updateUI();
                                }
                            },
                            cp1: null, cp2: null, pv: null
                        };
                        state.graderSearching = true;
                        state._precomputeGraderJob = fJob;
                        try {
                            state.graderEngine.postMessage(`position fen ${fen}`);
                            state.graderEngine.postMessage("go depth 5 movetime 220");
                            return;
                        } catch (_) {
                            state.graderSearching = false;
                            state._precomputeGraderJob = null;
                        }
                    }
                    // Avoid stacking another un-cancellable predict on top of a still-running worker; restart only if repeatedly stuck.
                    if ((state._maiaTimeoutCount || 0) >= 2) {
                        recoverLocalEngineCrash("Maia-3 inference stalled");
                        return;
                    }
                    if ((state._maiaInFlight || 0) <= 0) state.lastSanitizedBoardFEN = "";
                    updateUI();
                }, timeoutMs);
            }
            state.lastLiveResult = formatLiveResult("...", { text: `Maia-3 (${elo}) Thinking...`, color: "#58a6ff" }, "", maiaLowClock ? "Fast neural pass (low clock)..." : "Running neural forward pass...");
            updateUI();
            state._maiaInFlight = (state._maiaInFlight || 0) + 1;
            try {
                state.localEngine.postMessage({
                    type: "predict",
                    reqId,
                    fen,
                    priorMoves: canUsePriorMoves ? state.uciHistory.slice() : null,
                    priorFens,
                    selfElo: elo,
                    oppoElo: elo
                });
            } catch (_) {
                state._maiaInFlight = Math.max(0, (state._maiaInFlight || 0) - 1);
                if (state._maiaTimeoutId) { clearTimeout(state._maiaTimeoutId); state._maiaTimeoutId = null; }
                state._maiaReqId = null;
                state.isThinking = false;
                state.lastSanitizedBoardFEN = "";
            }
        };
        const needMaiaEvalProbe = Boolean(
            settings.autoSkill &&
            !state.gradeSnapshots?.[fen] &&
            !ctx.isScramble &&
            maiaMyMs > 12000 &&
            state.graderEngine &&
            state.graderReady &&
            !state.graderSearching &&
            !state._precomputeGraderJob &&
            !state._replayGraderJob &&
            !state._maiaFocusJob
        );
        if (needMaiaEvalProbe) {
            let probeDone = false;
            const finishProbe = (gRes) => {
                if (probeDone) return;
                probeDone = true;
                clearTimeout(probeTid);
                let evOut = null;
                if (gRes && typeof gRes.cp1 === "number") {
                    evOut = Math.max(-7, Math.min(7, gRes.cp1 / 100));
                }
                dispatchMaiaPredict(evOut);
            };
            const probeJob = { resolve: finishProbe, cp1: null, cp2: null, pv: null };
            const probeTid = setTimeout(() => {
                if (state._precomputeGraderJob === probeJob) {
                    try { state.graderEngine?.postMessage("stop"); } catch (_) {}
                }
                finishProbe(null);
            }, 180);
            state.graderSearching = true;
            state._precomputeGraderJob = probeJob;
            state.lastLiveResult = formatLiveResult("...", { text: "Auto-Skill Check...", color: "#58a6ff" }, "", "Measuring position...");
            updateUI();
            try {
                state.graderEngine.postMessage(`position fen ${fen}`);
                state.graderEngine.postMessage("go depth 9 movetime 150");
                return;
            } catch (_) {
                clearTimeout(probeTid);
                state.graderSearching = false;
                state._precomputeGraderJob = null;
            }
        }
        dispatchMaiaPredict(null);
        return;
    }
    state.localEval = null; state.localMate = null; state.localPV = null; state.localDepth = null;
    state.localMultiPV = {};
    state.searchTrace = {
        movesByDepth: {},
        evalByDepth: {},
        seldepthByDepth: {},
        nodesByDepth: {},
        wdlByDepth: {},
        snapshotsByDepth: {},
        volatilityIntegral: 0,
        flipCount: 0,
        lastFlipDepth: 0,
        maxEvalSwing: 0,
        lastCompletedDepth: 0,
        stopSent: false,
        tier: null
    };
    const isVarMode = isFairyVariantContext(getActiveGame());
    const isBughouseVar = isVarMode && activeVar.key === "bughouse";
    const srLocal = isVarMode ? { level: 0, depthDrop: 0 } : getSkillReductionProfile();
    const effMaxD = (!isVarMode && settings.localPerfPreset === "low") ? Math.min(15, m.maxDepth) : m.maxDepth;
    const varPresetDepthCapMap = {
        beginner: 5, novice: 7, casual: 9, intermediate: 11, club: 13,
        expert: 15, master: 17, tal: 18, hikaru: 18, gm: 22, stealth: 22
    };
    const rawVarDepth = parseInt(settings.varDepth, 10) || depth || 16;
    const varPresetCap = (isVarMode && settings.varHumanMode && !isBughouseVar)
        ? (varPresetDepthCapMap[settings.varHumanPreset || "master"] || 17)
        : 22;
    // Never let a stale Maia depth=1 lock standard Stockfish when Auto-Skill manages strength.
    const rawStdDepth = (!isVarMode && !isPuzzlePage() && settings.autoSkill && (!Number.isFinite(depth) || depth <= 1))
        ? Math.min(18, effMaxD)
        : (parseInt(depth, 10) || 18);
    let actualDepth = Math.min(isVarMode ? Math.min(rawVarDepth, varPresetCap) : rawStdDepth, effMaxD);
    if (!isPuzzlePage() && !isVarMode && !settings.autoSkill && srLocal.depthDrop > 0) {
        actualDepth = Math.max(4, actualDepth - srLocal.depthDrop);
    }

    // Clear and stop any lingering opp-turn precompute job so it can NEVER swallow the foreground bestmove.
    let stoppedPrecompute = false;
    if (state._precomputeLocalJob) {
        const staleJob = state._precomputeLocalJob;
        state._precomputeLocalJob = null;
        stoppedPrecompute = postToLocal("stop");
        if (staleJob.resolve) try { staleJob.resolve(null); } catch (_) {}
    }
    const wasSearching = Boolean(state.isLocalSearching);
    const searchToken = (state._localSearchSeq = (state._localSearchSeq || 0) + 1);
    const cmds = [];
    const preVarCmds = [];
    const varChanged = Boolean((m.isFairy || !activeVar.isStandard) && state._loadedVariantKey !== activeVar.key);
    if (varChanged) {
        if (m.isFairy) {
            const resVar = resolveUciVariantName(activeVar, state._availableUciVariants);
            if (!resVar.supported) {
                state.isThinking = false;
                state.isLocalSearching = false;
                return;
            }
            const effUciVar = (resVar.uciVariant === "bughouse" && m.id === "fairy_st" && (!state._availableUciVariants || !state._availableUciVariants.has("bughouse")))
                ? "crazyhouse"
                : resVar.uciVariant;
            state._bugEngineIsCrazyhouseFallback = Boolean(activeVar.key === "bughouse" && effUciVar === "crazyhouse");
            preVarCmds.push(`setoption name UCI_Variant value ${effUciVar}`);
        } else {
            state._bugEngineIsCrazyhouseFallback = false;
        }
        if (!state._availableEngineOptions?.size || state._availableEngineOptions.has("uci_chess960")) {
            preVarCmds.push(`setoption name UCI_Chess960 value ${activeVar.isChess960 ? "true" : "false"}`);
        }
        preVarCmds.push("ucinewgame");
        state._loadedVariantKey = activeVar.key;
        state._lastVarContempt = null;
    }
    state.isLocalSearching = true;

    const isPz = isPuzzlePage();
    const game = getActiveGame();
    const useHuman = !isVarMode && isHumanModeActive();
    const useVarHuman = isVarMode && (isBughouseVar ? isBughouseSmartTimingOn(game) : Boolean(settings.varHumanMode));
    const clocks = (!isPz && (
        (!isVarMode && (settings.humanMode || settings.scrambleMode || settings.flagOppMode)) ||
        (isVarMode && (useVarHuman || settings.varScrambleMode))
    )) ? getClockTimesMs(game, fen) : null;
    state.localStartClocks = clocks;

    const fParts = fen.split(" ");
    const fBoard = fParts[0] || "";
    const sideToMove = fParts[1] || "w";
    const fMoveNum = parseInt(fParts[4]?.includes("+") ? fParts[6] : fParts[5], 10) || 1;
    const fPly = (fMoveNum - 1) * 2 + (sideToMove === "b" ? 1 : 0);

    const myMs = clocks ? (sideToMove === "w" ? clocks.wMs : clocks.bMs) : 180000;
    const oppMs = clocks ? (sideToMove === "w" ? clocks.bMs : clocks.wMs) : 180000;
    const incMs = clocks ? clocks.incMs : 0;
    const effectiveMs = myMs + incMs * 16;
    const scr = getScrambleConfig();
    const varScrOn = Boolean(settings.varScrambleMode || (isBughouseVar && settings.varAutoMove));
    const isScramble = Boolean(!isPz && (isVarMode ? varScrOn : settings.scrambleMode) && clocks && myMs <= scr.threshMs);
    const isFlagOpp = Boolean(!isPz && !isVarMode && isFlagOppActive(clocks, sideToMove));
    const isFastSpam = isScramble || isFlagOpp;

    // Check if opponent walked into our calculated PV line or surprised us
    let onPlannedLine = false;
    let plannedReply = null;
    let oppDeviated = false;
    let surpriseBase = 0;
    const b64Now = fenToBoard64(fen);
    const oppRecapturedUs = !!(state.lastOurTo && state.oppLastTo && state.lastOurTo === state.oppLastTo);
    const ourKingIdx = b64Now ? b64Now.indexOf(sideToMove === "w" ? "K" : "k") : -1;
    const oppGaveCheck = ourKingIdx >= 0 && isAttackedBy(b64Now, ourKingIdx, sideToMove !== "w");

    if (isHumanModeActive() && Array.isArray(state.plannedPV) && state.plannedPV.length >= 2 && state.oppLastUCI) {
        if (state.plannedPV[0].slice(0, 4) === state.oppLastUCI.slice(0, 4)) {
            onPlannedLine = true;
            plannedReply = state.plannedPV[1];
            state.plannedPV = state.plannedPV.slice(2);
        } else {
            oppDeviated = true;
            state.plannedPV = [];
            if (!oppRecapturedUs) {
                surpriseBase += 0.45;
                if (oppGaveCheck) surpriseBase += 0.30;
            }
        }
    } else if (isHumanModeActive() && fPly >= 8 && !oppRecapturedUs && oppGaveCheck) {
        surpriseBase += 0.35;
    }

    const matPhase = isVarMode
        ? computeVariantMaterialPhase(fen, activeVar.key)
        : (() => {
            const wMap = { q: 4, r: 2, b: 1, n: 1 };
            let mSum = 0;
            for (const ch of fBoard) { const w = wMap[ch.toLowerCase()]; if (w) mSum += w; }
            return 1 - Math.min(24, mSum) / 24;
        })();
    const isEndgame = matPhase >= 0.72;
    const openingFactor = Math.exp(-Math.pow(fPly / 8, 2));
    // Update 2D Spatial Attention Heatmap (64 squares)
    if (!state.attentionMap || state.attentionMap.length !== 64) state.attentionMap = new Array(64).fill(0);
    for (let i = 0; i < 64; i++) state.attentionMap[i] *= 0.62;
    const spikeHeat = (sq, amt) => {
        if (!sq || sq.length < 2) return;
        const sf = sq.charCodeAt(0) - 97, sr = 8 - parseInt(sq[1], 10);
        for (let dr = -2; dr <= 2; dr++) for (let df = -2; df <= 2; df++) {
            const rr = sr + dr, ff = sf + df;
            if (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
                const dist = Math.abs(dr) + Math.abs(df);
                state.attentionMap[rr * 8 + ff] = Math.min(2.5, state.attentionMap[rr * 8 + ff] + amt / (1 + dist));
            }
        }
    };
    spikeHeat(state.oppLastTo, 1.2);
    spikeHeat(state.lastOurTo, 0.7);
    state.plannedStreak = onPlannedLine ? (state.plannedStreak || 0) + 1 : 0;

    const timeDepthBonus = !clocks ? 0 : (effectiveMs >= 420000 ? 5 : (effectiveMs >= 240000 ? 4 : (effectiveMs >= 120000 ? 2 : (effectiveMs >= 60000 ? 1 : 0))));
    const { paceMs, taper, fastScale } = computeClockPacing(effectiveMs, myMs, matPhase, scr, Boolean(clocks), isVarMode ? settings.varHumanTimeScale : settings.humanTimeScale);
    const scrambleDrop = effectiveMs < 15000 ? Math.round((15000 - effectiveMs) / 3800) : 0;
    const rawLegalLen = typeof game?.getLegalMoves === "function" ? game.getLegalMoves().length : 20;
    const legalLen = (rawLegalLen === 0 && (activeVar.requiresFairy || activeVar.isChess960)) ? 20 : rawLegalLen;

    let activeHumanElo = null;
    const autoSkillPreviewElo = (!isPz && !isVarMode && settings.autoSkill)
        ? smoothAutoSkillElo(computeAutoSkillElo(getLatestEvalForYou(fen)), "sf", { preview: true })
        : null;
    if (useHuman && settings.autoSkill) {
        activeHumanElo = autoSkillPreviewElo;
        state._activeAutoSkillElo = activeHumanElo;
    }
    const preset = (useHuman && settings.autoSkill)
        ? eloToHumanPreset(activeHumanElo)
        : (HUMAN_PRESETS[settings.humanPreset] || HUMAN_PRESETS.master);
    const depthAdj = useHuman ? preset.minDepthAdj : 0;
    const midTimeBoost = Math.round(timeDepthBonus * (1 - openingFactor * 0.65));
    const rawHumanCeiling = useHuman ? (preset.maxHumanDepth || 25) : 25;
    // Keep Auto-Skill searches deep enough to avoid shallow tactical blindness.
    const humanCeiling = (useHuman && settings.autoSkill) ? Math.max(10, rawHumanCeiling) : rawHumanCeiling;

    const isFullSendMode = !isVarMode && settings.scramblePremoveMode === "fullsend";
    const scrBudget = computeSmartScrambleBudget(scr, myMs, isFullSendMode, isFlagOpp);
    const midCeiling = matPhase >= 0.50 ? 22 : (19 + Math.min(2, Math.floor(timeDepthBonus / 2)));
    const scrCapD = scrBudget.maxDepth;
    const tankMaxD = isFastSpam
        ? Math.min(actualDepth, scrCapD, humanCeiling)
        : (useHuman ? Math.min(actualDepth, isEndgame ? 24 : midCeiling, humanCeiling) : Math.min(actualDepth, isEndgame ? 25 : 22));
    const rawQuickD = Math.max(4, Math.min(17, 9 + Math.round(matPhase * 2) + Math.max(0, depthAdj) + midTimeBoost - (scrambleDrop > 0 ? 1 : 0)));
    const quickStopD = isFastSpam
        ? Math.min(scrCapD, 7, tankMaxD)
        : Math.min(tankMaxD, Math.round(rawQuickD * (1 - taper) + Math.min(scrCapD, 7) * taper));
    const rawBaseD = onPlannedLine
        ? Math.round(10 + 2 * matPhase + Math.max(0, depthAdj - 1) + midTimeBoost - scrambleDrop)
        : Math.round(12 - 2.0 * openingFactor + 3 * Math.pow(matPhase, 1.3) + midTimeBoost - scrambleDrop + depthAdj);
    const taperedBaseD = Math.round(rawBaseD * (1 - taper) + scrCapD * taper);
    const baseFloorD = Math.min(4, tankMaxD);
    const baseStopD = isFastSpam
        ? Math.min(scrCapD, 9, tankMaxD)
        : Math.max(baseFloorD, Math.min(tankMaxD, taperedBaseD));
    const tankCooldown = myMs > 180000 ? 6 : 9;
    const inLiveChainStart = (state.tacticalChainLeft || 0) > 0;
    const canTank = useHuman && !isScramble && taper < 0.38 && !onPlannedLine && myMs > Math.max(22000, scr.threshMs + 6000) && effectiveMs > 28000 && fPly >= 14 && (fPly - (state.lastTankPly ?? -12)) >= tankCooldown;
    const canTacTank = useHuman && !isScramble && taper < 0.42 && myMs > Math.max(18000, scr.threshMs + 4000) && fPly >= 8 && (inLiveChainStart || (fPly - (state.lastTankPly ?? -12)) >= 4);
    const tankCapMs = Math.round(Math.min(11500, Math.min(myMs * 0.11, effectiveMs * 0.048 * (0.55 + 0.45 * fastScale) * preset.tankScale * (0.85 + Math.random() * 0.35))));

    let useHistory = false;
    if (!isPz && !activeVar.requiresFairy && !activeVar.isChess960 && state.uciHistoryValid && Array.isArray(state.uciHistory) && state.uciHistory.length === fPly) {
        try {
            const cmHist = new ChessMini();
            let okHist = true;
            for (const u of state.uciHistory) {
                if (!cmHist.moveUCI(u)) { okHist = false; break; }
            }
            const histFen = cmHist.fen();
            if (okHist && histFen.split(" ")[0] === fen.split(" ")[0] && histFen.split(" ")[1] === (fen.split(" ")[1] || "w")) {
                useHistory = true;
            } else {
                state.uciHistoryValid = false;
            }
        } catch (_) {
            state.uciHistoryValid = false;
        }
    }
    if (isFastSpam) {
        actualDepth = Math.min(actualDepth, scrCapD);
    } else if (clocks && myMs <= 22000 && incMs < 2000 && actualDepth > 8) {
        actualDepth = Math.min(actualDepth, 8);
    }
    const posCmd = useHistory
        ? (state.uciHistory.length > 0 ? `position startpos moves ${state.uciHistory.join(" ")}` : "position startpos")
        : `position fen ${fen}`;
    const goDeepCmd = isFastSpam
        ? `go depth ${Math.min(actualDepth, scrCapD)}`
        : ((!isPz && !isVarMode && settings.humanMode && clocks)
            ? (useHuman && humanCeiling <= 13
                ? `go depth ${tankMaxD}`
                : `go wtime ${clocks.wMs} btime ${clocks.bMs} winc ${clocks.incMs} binc ${clocks.incMs}`)
            : `go depth ${useHuman ? Math.min(actualDepth, humanCeiling, 16) : actualDepth}`);

    const pNameNow = preset.name || settings.humanPreset || "master";
    const maxPVForPreset = (pNameNow === "hikaru" || pNameNow === "gm" || pNameNow === "stealth") ? 3 : ((pNameNow === "beginner" || pNameNow === "novice" || pNameNow === "casual" || pNameNow === "intermediate" || pNameNow === "club") ? 7 : 5);
    const bgNeedMulti = Boolean(!isPz && !isVarMode && isBlunderGuardActive(game) && hasGuardedGrades());
    const isFastBookOrForced = (!settings.showMultiBest && !bgNeedMulti && fPly <= 2) || legalLen <= 1;
    const mbWant = (!isPz && !isVarMode && !isSilentOn() && settings.showMultiBest) ? getMultiBestCount() : 1;
    const bgMultiWant = bgNeedMulti
        ? Math.min(12, Math.max(mbWant + 6, 9))
        : 1;
    const effMbWant = Math.max(mbWant, bgMultiWant);
    const srMultiActive = Boolean(!isPz && !isVarMode && srLocal.level > 50);
    const focusActive = Boolean(!isPz && !isVarMode && ((settings.engineFocus && settings.engineFocus !== "balanced") || settings.playInsufficientDraw));
    const needAutoSkillMultiPV = Boolean(
        !isPz && !isVarMode && settings.autoSkill &&
        ((!m.hasNNUE && !m.hasSkillLevel) || (autoSkillPreviewElo !== null && (autoSkillPreviewElo - (srLocal?.eloDrop || 0)) < 1320))
    );
    const needFocusMulti = !isVarMode && !useHuman && (needAutoSkillMultiPV || srMultiActive || effMbWant > 1 || focusActive);
    const baseFocusPV = (!isPz && !isVarMode && (needAutoSkillMultiPV || srMultiActive || focusActive))
        ? (settings.engineFocus === "hyper_brilliant" ? 7 : (settings.engineFocus === "brilliant" ? 6 : 5))
        : effMbWant;
    const nonHumanPV = Math.max(effMbWant, baseFocusPV);
    const crunchLowClock = Boolean(useHuman && clocks && myMs <= 22000 && incMs < 2000);
    const midCrunch = Boolean(useHuman && clocks && myMs <= 35000 && incMs < 2000);
    const humanScrPV = (useHuman && !isFullSendMode && scr.maxMs > 100 && myMs > 6000 && preset.critMissRate > 0) ? Math.min(2, maxPVForPreset) : 1;
    const scrWantPV = (isFullSendMode || scr.maxMs <= 100 || (clocks && myMs <= 6000)) ? 1 : Math.max(mbWant, humanScrPV);
    const rawWantPV = isFlagOpp
        ? 1
        : (isScramble
        ? scrWantPV
        : (crunchLowClock
            ? Math.max(mbWant, humanScrPV)
            : ((!useHuman && !needFocusMulti) || isFastBookOrForced
                ? 1
                : (!useHuman ? nonHumanPV : Math.max(effMbWant, !settings.humanMode ? Math.min(3, maxPVForPreset) : (myMs > scr.threshMs ? maxPVForPreset : (myMs > 9000 ? Math.min(3, maxPVForPreset) : humanScrPV)))))));
    const wantMultiPV = midCrunch
        ? Math.min(rawWantPV, Math.max(mbWant, isScramble ? 1 : (bgNeedMulti ? Math.min(4, effMbWant) : 2)))
        : rawWantPV;

    const varPresetPvMap = {
        beginner: 5, novice: 5, casual: 5, intermediate: 4, club: 4,
        expert: 3, master: 3, tal: 3, hikaru: 3, gm: 3, stealth: 2
    };
    const bugPvWant = activeVar.key === "bughouse"
        ? ((isMobileDevice() || settings.localPerfPreset === "low" || (clocks && myMs <= 35000)) ? 2 : 3)
        : 1;
    const varWantPV = isVarMode
        ? (isScramble
            ? 1
            : Math.max(
                bugPvWant,
                (!isSilentOn() && settings.showMultiBest) ? getMultiBestCount() : 1,
                useVarHuman ? (varPresetPvMap[settings.varHumanPreset || "master"] || 3) : 1
            ))
        : wantMultiPV;
    const cmTargetMPV = (!isPz && !isVarMode && !isFastSpam)
        ? require("../chess/checkmate-types.js").getMultiPvTargetForCheckmate(varWantPV, game)
        : varWantPV;
    const finalMultiPV = Math.min(cmTargetMPV, Math.max(1, legalLen));
    // Let Smart scramble use ~82% of the active move's delay window (or budget cap) for real search strength.
    const chosenScrDelay = (!useHuman && isScramble && !isFullSendMode && state._chosenDelayMs > 0)
        ? Math.min(scrBudget.clockCapMs, state._chosenDelayMs)
        : 0;
    const smartScrSearchMs = chosenScrDelay > 0
        ? Math.max(35, Math.min(scrBudget.searchMs, Math.round(chosenScrDelay * 0.82)))
        : (useHuman ? Math.min(scrBudget.searchMs, Math.max(22, Math.round(scrBudget.targetMaxMs * 0.78))) : scrBudget.searchMs);
    const scrCapMs = isFullSendMode ? 22 : (scr.maxMs <= 0 ? 18 : smartScrSearchMs);
    const nonHumanScrCap = isFullSendMode ? 22 : (scr.maxMs <= 0 ? 22 : smartScrSearchMs);
    const rawHumanCap = onPlannedLine ? Math.min(2400, Math.max(220, paceMs * 0.45)) : Math.min(8200, Math.max(320, paceMs * 1.05));
    const rawNonHumanCap = Math.min(26000, Math.max(420, effectiveMs * (effectiveMs < 90000 ? 0.034 : 0.055)));
    let routineCapMs = isFlagOpp
        ? 22
        : (isScramble
            ? (useHuman ? scrCapMs : nonHumanScrCap)
            : (useHuman
                ? Math.round(rawHumanCap * (1 - taper * 0.85) + scrCapMs * (taper * 0.85))
                : Math.round(rawNonHumanCap * (1 - taper * 0.70) + nonHumanScrCap * (taper * 0.70))));
    if (clocks && myMs <= 28000 && incMs < 2000 && !isScramble) {
        routineCapMs = Math.min(routineCapMs, Math.max(45, Math.round(myMs * 0.025)));
    }

    if (state._searchCapTimer) { clearTimeout(state._searchCapTimer); state._searchCapTimer = null; state._searchCapDeadline = 0; }
    const armStopTimer = (ms) => {
        if (state._searchCapTimer) clearTimeout(state._searchCapTimer);
        state._searchCapDeadline = performance.now() + Math.round(ms);
        state._searchCapTimer = setTimeout(() => {
            state._searchCapTimer = null;
            state._searchCapDeadline = 0;
            if (state.isLocalSearching && state.localEngine && state.searchTrace && !state.searchTrace.stopSent) {
                state.searchTrace.stopSent = true;
                postToLocal("stop");
            }
        }, Math.round(ms));
    };

    const boardGeom = analyzeBoardGeometry(b64Now, sideToMove);

    Object.assign(state.searchTrace, {
        phase: "deep",
        fen,
        gen: state._activeSearchGen,
        posCmd,
        goDeepCmd,
        routineCapMs,
        armStopTimer,
        expectedMultiPV: finalMultiPV,
        timeDepthBonus,
        quickStopD,
        baseStopD,
        hardStopD: isScramble ? Math.min(scrCapD, baseStopD) : Math.min(tankMaxD, Math.round((baseStopD + 3) * (1 - taper) + scrCapD * taper)),
        tankMaxD,
        paceMs,
        taper,
        fastScale,
        openingFactor,
        matPhase,
        ply: fPly,
        legalCount: legalLen,
        isStandardVariant: activeVar.isStandard,
        variantKey: activeVar.key,
        b64: b64Now,
        side: sideToMove,
        hasClock: Boolean(clocks),
        isScramble,
        isFlagOpp,
        scrambleMaxMs: scr.maxMs,
        scrSearchMs: isScramble ? scrCapMs : 0,
        myMs,
        oppMs,
        incMs,
        oppThinkMs: state.oppLastThinkMs ?? null,
        boardGeom,
        onPlannedLine,
        plannedReply,
        oppDeviated,
        oppRecapturedUs,
        oppGaveCheck,
        surpriseBase,
        canTank,
        canTacTank,
        isTank: false,
        tankCapMs
    });

    const wantWDL = Boolean(m.hasWDL && (useHuman || settings.localShowWDL));
    if (m.hasWDL && state._lastShowWDL !== wantWDL) {
        cmds.push(`setoption name UCI_ShowWDL value ${wantWDL}`);
        state._lastShowWDL = wantWDL;
    }
    if (state._lastMultiPV !== finalMultiPV) {
        cmds.push(`setoption name MultiPV value ${finalMultiPV}`);
        state._lastMultiPV = finalMultiPV;
    }
    let pendingContempt = null;
    if (isVarMode && activeVar.key === "bughouse" && m.hasContempt && (!state._availableEngineOptions?.size || state._availableEngineOptions.has("contempt"))) {
        const bp = readBughousePartnerState(sideToMove);
        const pMsB = bp && Number.isFinite(bp.partnerMs) ? bp.partnerMs : null;
        const pOppMsB = bp && Number.isFinite(bp.partnerOppMs) ? bp.partnerOppMs : null;
        const pLeadB = (pMsB !== null && pOppMsB !== null) ? (pMsB - pOppMsB) : null;
        const pLowB = Boolean(pMsB !== null && pMsB <= 15000 && (pOppMsB === null || pMsB < pOppMsB - 2000));
        const pFlagB = Boolean(pOppMsB !== null && pLeadB !== null && ((pOppMsB <= 12000 && pLeadB >= 4000) || (pOppMsB <= 25000 && pLeadB >= 18000)));
        const pMateWin = Boolean(bp?.b2Eval && Number.isFinite(bp.b2Eval.matePartner) && bp.b2Eval.matePartner > 0 && Math.abs(bp.b2Eval.matePartner) <= 2);
        const safeBaseContempt = Math.min(15, Math.max(0, parseInt(settings.localContempt, 10) || 0));
        const wantContempt = (pFlagB || bp?.enemyDropMate || pMateWin)
            ? 0
            : ((pLowB || bp?.partnerDropMate) ? 15 : safeBaseContempt);
        if (wantContempt !== state._lastVarContempt) {
            cmds.push(`setoption name Contempt value ${wantContempt}`);
            pendingContempt = wantContempt;
        }
    }
    if (isPz) {
        state._pzForcedFullStrength = true;
        if (m.hasNNUE) cmds.push("setoption name UCI_LimitStrength value false");
        if (m.hasSkillLevel) cmds.push("setoption name Skill Level value 20");
        if (m.hasMinThink && settings.localMinThinkTime > 20) cmds.push("setoption name Minimum Thinking Time value 20");
        if (m.hasSlowMover && settings.localSlowMover !== 100) cmds.push("setoption name Slow Mover value 100");
    } else if (state._pzForcedFullStrength || state._scrForcedFast || (!isVarMode && !useHuman && !settings.autoSkill && state._humanForcedFullStrength)) {
        if (!isFastSpam) {
            const restoreStrength = Boolean(!isVarMode && !useHuman && !settings.autoSkill && (state._pzForcedFullStrength || state._humanForcedFullStrength));
            state._pzForcedFullStrength = false;
            state._scrForcedFast = false;
            if (!isVarMode && !useHuman && !settings.autoSkill) state._humanForcedFullStrength = false;
            if (restoreStrength) {
                if (m.hasNNUE) {
                    cmds.push(`setoption name UCI_LimitStrength value ${settings.localLimitStrength}`);
                    cmds.push(`setoption name UCI_Elo value ${settings.localElo}`);
                }
                if (m.hasSkillLevel) cmds.push(`setoption name Skill Level value ${settings.localSkillLevel}`);
            }
            if (m.hasMinThink) cmds.push(`setoption name Minimum Thinking Time value ${settings.localMinThinkTime}`);
            if (m.hasSlowMover) cmds.push(`setoption name Slow Mover value ${settings.localSlowMover}`);
            if (m.hasMoveOverhead) cmds.push(`setoption name Move Overhead value ${settings.localMoveOverhead}`);
        }
    }
    if (!isPz && isFastSpam && !state._scrForcedFast) {
        state._scrForcedFast = true;
        if (m.hasMinThink && settings.localMinThinkTime > 0) cmds.push("setoption name Minimum Thinking Time value 0");
        if (m.hasSlowMover && settings.localSlowMover !== 10) cmds.push("setoption name Slow Mover value 10");
        if (m.hasMoveOverhead && settings.localMoveOverhead > 10) cmds.push("setoption name Move Overhead value 10");
    }
    if (!isPz && useHuman) {
        state._humanForcedFullStrength = true;
        if (m.hasNNUE) cmds.push("setoption name UCI_LimitStrength value false");
        if (m.hasSkillLevel) cmds.push("setoption name Skill Level value 20");
    }
    let goFinalCmd = goDeepCmd;
    if (!isPz && !isVarMode && settings.autoSkill && !useHuman && !isFastSpam) {
        state._humanForcedFullStrength = true;
        if (!state.gradeSnapshots?.[fen] && (m.hasNNUE || m.hasSkillLevel)) {
            state.searchTrace.phase = "autoskill_eval";
            state.searchTrace.modelRef = m;
            if (m.hasNNUE) cmds.push("setoption name UCI_LimitStrength value false");
            if (m.hasSkillLevel) cmds.push("setoption name Skill Level value 20");
            if (state._lastMultiPV !== 1) {
                cmds.push("setoption name MultiPV value 1");
                state._lastMultiPV = 1;
            }
            cmds.push(posCmd, "go depth 11");
            state.lastLiveResult = formatLiveResult("...", { text: "Auto-Skill Check...", color: "#58a6ff" }, "", "Measuring position...");
            updateUI();
            if (wasSearching) {
                state._pendingFenceToken = searchToken;
                state._pendingFenceAt = performance.now();
                state._fenceReadyPending = (state._fenceReadyPending || 0) + 1;
                state._pendingLocalDispatch = { cmds, armMs: 4000, fen, gen: state._activeSearchGen };
                if (!postToLocal("stop") || !postToLocal("isready")) {
                    state._pendingFenceToken = 0;
                    state._fenceReadyPending = 0;
                    state._pendingLocalDispatch = null;
                    state.isLocalSearching = false;
                    state.isThinking = false;
                    state.lastSanitizedBoardFEN = "";
                }
            } else {
                state._pendingFenceToken = 0;
                state._pendingFenceAt = 0;
                armStopTimer(4000);
                if (!cmds.every((cmd) => postToLocal(cmd))) {
                    if (state._searchCapTimer) { clearTimeout(state._searchCapTimer); state._searchCapTimer = null; state._searchCapDeadline = 0; }
                    state.isLocalSearching = false;
                    state.isThinking = false;
                    state.lastSanitizedBoardFEN = "";
                }
            }
            return;
        }
        const evForYou = getLatestEvalForYou(fen);
        const autoElo = smoothAutoSkillElo(computeAutoSkillElo(evForYou), "sf");
        state._activeAutoSkillElo = autoElo;
        state._activeAutoSkillEval = evForYou;
        const cal = applyAutoSkillUciCmds(cmds, m, autoElo, srLocal, actualDepth, isScramble);
        if (cal.cappedDepth !== null) goFinalCmd = `go depth ${cal.cappedDepth}`;
        state.searchTrace.wasWeakened = Boolean(cal.weakened);
    } else if (!isPz && !isVarMode && !useHuman && (settings.localLimitStrength || (settings.localSkillLevel ?? 20) < 20 || srLocal.level > 50)) {
        state.searchTrace.wasWeakened = true;
    }
    const varCapMs = (useVarHuman && clocks)
        ? Math.round(Math.min(Math.max(260, paceMs * 0.95), Math.max(220, myMs * (myMs <= 25000 ? 0.04 : 0.10)), 6500))
        : routineCapMs;
    const armMs = (!isPz && ((useVarHuman && clocks) || (!isVarMode && settings.humanMode && clocks) || isFastSpam))
        ? (isVarMode && !isScramble ? varCapMs : routineCapMs)
        : 0;
    const needFence = wasSearching || varChanged;
    cmds.push(posCmd, goFinalCmd);
    state.lastLiveResult = formatLiveResult("...", { text: "Analyzing...", color: "#58a6ff" }, "", "Calculating...");
    updateUI();
    if (needFence) {
        state._pendingFenceToken = searchToken;
        state._pendingFenceAt = performance.now();
        state._fenceReadyPending = (state._fenceReadyPending || 0) + 1;
        state._pendingLocalDispatch = { cmds, armMs, fen, gen: state._activeSearchGen, contempt: pendingContempt };
        let fenceOk = (wasSearching && !stoppedPrecompute) ? postToLocal("stop") : true;
        if (fenceOk && preVarCmds.length) fenceOk = preVarCmds.every((c) => postToLocal(c));
        if (fenceOk) fenceOk = postToLocal("isready");
        if (!fenceOk) {
            state._pendingFenceToken = 0;
            state._fenceReadyPending = 0;
            state._pendingLocalDispatch = null;
            state.isLocalSearching = false;
            state.isThinking = false;
            state.lastSanitizedBoardFEN = "";
        }
    } else {
        state._pendingFenceToken = 0;
        state._pendingFenceAt = 0;
        if (armMs > 0) armStopTimer(armMs);
        if (cmds.every((cmd) => postToLocal(cmd))) {
            if (pendingContempt !== null) state._lastVarContempt = pendingContempt;
        } else {
            if (state._searchCapTimer) { clearTimeout(state._searchCapTimer); state._searchCapTimer = null; state._searchCapDeadline = 0; }
            state.isLocalSearching = false;
            state.isThinking = false;
            state.lastSanitizedBoardFEN = "";
        }
    }
}


function handleLocalMessage(e) {
    if (e?.currentTarget && state.localEngine && state.localEngine !== e.currentTarget) return;
    if (e.data && typeof e.data === "object") {
        const d = e.data;
        const m = getEngineById(settings.localModelId);
        if (d.type === "gm_fetch") {
            const worker = state.localEngine;
            const db = worker?._maiaDb || null;
            const isOnnx = d.url.includes(".onnx");
            const modelCacheKey = worker?._maiaModel?.cacheKey || m.cacheKey;
            const onnxKey = modelCacheKey + "_onnx";
            const extraAliases = Array.isArray(worker?._maiaModel?.fileAliasesOnnx) ? worker._maiaModel.fileAliasesOnnx : [];
            const aliases = isOnnx ? [...extraAliases, `${modelCacheKey}.onnx`, ...(worker?._maiaModel?.isHivemind ? [] : ["maia3.onnx"])] : [];
            const skipIdbWrite = Boolean(isOnnx && settings.localServerUrl && settings.localServerDirect);
            let replied = false;
            const replyErr = (errMsg) => {
                if (replied || !worker || state.localEngine !== worker) return;
                replied = true;
                try { worker.postMessage({ type: "gm_fetch_res", id: d.id, ok: false, error: errMsg || "Fetch error" }); } catch (_) {}
            };
            const replyBuf = (buf, status = 200) => {
                if (replied || !worker || state.localEngine !== worker) return;
                replied = true;
                if (isOnnx) {
                    state._maiaInitStage = "compiling";
                    state._lastDlProgressAt = performance.now();
                    updateProgressUI(Math.max(state._loadingPct || 95, 98), `Compiling ${getActiveModelTitle()}`, "Building ONNX session...");
                }
                try {
                    const ab = (buf instanceof Uint8Array)
                        ? ((buf.byteOffset === 0 && buf.byteLength === buf.buffer.byteLength) ? buf.buffer : buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
                        : buf;
                    try {
                        worker.postMessage({ type: "gm_fetch_res", id: d.id, ok: true, status, buffer: ab }, [ab]);
                    } catch (_) {
                        worker.postMessage({ type: "gm_fetch_res", id: d.id, ok: true, status, buffer: ab });
                    }
                } catch (postErr) {
                    try { worker.postMessage({ type: "gm_fetch_res", id: d.id, ok: false, error: postErr?.message || "Worker transfer failed" }); } catch (_) {}
                }
            };
            const modelInfo = worker?._maiaModel || m;
            const fetchRemote = () => {
                const basePct = Math.max(5, state._loadingPct || 5);
                const spanPct = Math.max(10, 98 - basePct);
                state._maiaInitStage = "downloading";
                state._lastDlProgressAt = performance.now();
                updateProgressUI(basePct, isOnnx ? `Downloading ${getActiveModelTitle()}` : `Loading ${getActiveModelTitle()}`, isOnnx ? "Connecting to model host..." : "Fetching asset...");
                registerLocalDlHandle(xhrBinary(d.url,
                    (bytes) => {
                        if (!worker || state.localEngine !== worker) return;
                        if (!bytes || (isOnnx && !isValidBinaryPayload(bytes, d.url))) {
                            replyErr("Invalid ONNX payload");
                            return;
                        }
                        if (db && isOnnx && !skipIdbWrite) {
                            state._maiaInitStage = "saving";
                            state._lastDlProgressAt = performance.now();
                            updateProgressUI(98, `Saving ${getActiveModelTitle()}`, `Writing ${((bytes.byteLength || bytes.length || 0) / 1048576).toFixed(1)} MB to IndexedDB...`);
                            writeCache(db, onnxKey, bytes, (res) => {
                                if (!res?.ok) {
                                    state._cacheSaveWarning = res?.quota
                                        ? "Storage quota full — running in RAM only (not saved across refresh)."
                                        : `Cache save failed (${res?.errorName || res?.error || "IDB error"}) — running in RAM only.`;
                                    try { console.warn("[BestChess] Maia-3 ONNX cache save failed:", state._cacheSaveWarning); } catch (_) {}
                                    updateLocalSettingsUI();
                                } else {
                                    state._cacheSaveWarning = "";
                                }
                                replyBuf(bytes, 200);
                            });
                            return;
                        }
                        replyBuf(bytes, 200);
                    },
                    (err) => replyErr(err?.message || "Fetch error"),
                    (pct, txt) => {
                        if (state.localEngine !== worker) return;
                        if (isOnnx) {
                            state._maiaInitStage = "downloading";
                            const mapped = Math.min(98, Math.max(state._loadingPct || basePct, basePct + Math.round((pct / 100) * spanPct)));
                            updateProgressUI(mapped, `Downloading ${getActiveModelTitle()}`, txt);
                        } else {
                            state._lastDlProgressAt = performance.now();
                        }
                    },
                    aliases,
                    { db, cacheKey: isOnnx ? (modelCacheKey + "_onnx_dl") : "", skipIdbWrite, approxBytes: modelInfo?.approxBytes || 0 }
                ));
            };
            if (db && isOnnx) {
                state._maiaInitStage = "downloading";
                updateProgressUI(Math.max(state._loadingPct || 35, 35), `Loading ${getActiveModelTitle()}`, "Checking model cache...");
                readCache(db, onnxKey, (_, cached) => {
                    let cBytes = null;
                    try {
                        cBytes = cached ? (cached instanceof Uint8Array ? cached : new Uint8Array(cached)) : null;
                    } catch (_) { cBytes = null; }
                    sfDbg("LOCAL_ONNX_READ", { modelId: modelInfo?.id || m.id, key: onnxKey, bytes: cBytes?.byteLength || 0 });
                    if (cBytes && isValidBinaryPayload(cBytes, d.url)) {
                        state._cacheSaveWarning = "";
                        recordCacheMeta(db, onnxKey, cBytes);
                        updateProgressUI(92, "Found ONNX in IndexedDB", "Loading cached weights...");
                        replyBuf(cBytes, 200);
                    } else {
                        if (cached) deleteCache(db, onnxKey);
                        fetchRemote();
                    }
                });
            } else {
                fetchRemote();
            }
            return;
        }
        if (d.type === "phase") {
            if (d.stage) state._maiaInitStage = d.stage;
            const nextPct = typeof d.pct === "number" ? Math.max(state._loadingPct || 0, d.pct) : (state._loadingPct || 35);
            updateProgressUI(nextPct, d.phase || state._loadingPhase || `Loading ${getActiveModelTitle()}`, d.detail || state._loadingDetail || "");
            return;
        }
        if (d.type === "progress") {
            state._lastDlProgressAt = performance.now();
            if (d.total > 0) {
                const rawPct = Math.min(98, Math.round((d.loaded / d.total) * 100));
                const pct = Math.max(state._loadingPct || 0, rawPct);
                const loadedMB = (d.loaded / 1048576).toFixed(2);
                const totalMB = (d.total / 1048576).toFixed(2);
                updateProgressUI(pct, `Loading ${getActiveModelTitle()}`, `${loadedMB}/${totalMB} MB (${pct}%)`);
            } else if (d.loaded > 0) {
                updateProgressUI(state._loadingPct || 35, `Loading ${getActiveModelTitle()}`, `${(d.loaded / 1048576).toFixed(2)} MB loaded...`);
            }
            return;
        }
        if (d.type === "fow_uci") {
            const worker = state.localEngine;
            const bridge = worker?._fowSfBridge;
            if (!bridge) {
                try { worker?.postMessage({ type: "fow_uci_res", id: d.id, lines: null }); } catch (_) {}
                return;
            }
            bridge.run(d.cmds, d.timeoutMs).then((lines) => {
                if (state.localEngine !== worker) return;
                try { worker.postMessage({ type: "fow_uci_res", id: d.id, lines }); } catch (_) {}
            }).catch(() => {
                if (state.localEngine !== worker) return;
                try { worker.postMessage({ type: "fow_uci_res", id: d.id, lines: null }); } catch (_) {}
            });
            return;
        }
        if (d.type === "fow_uci_stop") {
            try { state.localEngine?._fowSfBridge?.stop(); } catch (_) {}
            return;
        }
        if (d.type === "fow_result") {
            if (d.reqId == null || d.reqId !== state._fowReqId) return;
            state._fowReqId = null;
            state.isThinking = false;
            const res = d.result || {};
            if (res.ignoreStale) {
                if (res.replayAuto && res.bestMove) {
                    state.currentBestMove = res.bestMove;
                    state._lastFogBestKey = state._fowSentKey;
                    state.moveTargetTime = performance.now();
                }
                updateUI();
                return;
            }
            if (res.waitingForFog) {
                state._lastFogSentKey = "";
                updateUI();
                return;
            }
            const bestMove = res.bestMove || null;
            const sfStats = state.localEngine?._fowSfBridge?.getStats?.() || null;
            const skPart = sfStats?.skippedIllegal > 0 ? `/sk${sfStats.skippedIllegal}` : "";
            const sfTag = !sfStats ? ""
                : (sfStats.status === "error"
                    ? `SF:ERR`
                    : (sfStats.timeouts > 0 ? `SF:${sfStats.modelId || "ok"} ${sfStats.okCalls}/TO${sfStats.timeouts}${skPart}` : `SF:${sfStats.modelId || sfStats.status}(${sfStats.okCalls})${skPart}`));
            const ls = res.leafStats || null;
            const fbTotal = ls ? ((ls.engineLeaves || 0) + (ls.fallbackLeaves || 0)) : 0;
            const fbTag = (ls && ls.fallbackLeaves > 0) ? `FB:${ls.fallbackLeaves}/${fbTotal}` : "";
            const beliefSize = Number(res.beliefSize) || 0;
            const beliefBase = res.beliefExact ? `|P|=${beliefSize}` : (res.beliefApprox ? `~${beliefSize}` : (res.beliefSampled ? `S=${beliefSize}` : `|P|=${beliefSize}`));
            const beliefTag = [beliefBase, sfTag, fbTag].filter(Boolean).join(" · ");
            const duration = ((performance.now() - state.analysisStartTime) / 1000).toFixed(2);
            state._fowLastMeta = { ...res, sfStats, obsKey: state._fowSentKey, at: performance.now() };
            try {
                const dbg = res.debug || {};
                console.log(`[Obscuro M${dbg.turn ?? "?"}] ` + JSON.stringify({
                    ...dbg,
                    ms: Math.round(Number(duration) * 1000),
                    move: bestMove,
                    val: typeof res.value === "number" ? Number(res.value.toFixed(4)) : null,
                    cands: Array.isArray(res.candidates) ? res.candidates : [],
                    sf: sfStats
                }));
            } catch (_) {}
            if (!bestMove) {
                state.lastMoveResult = formatMoveResult(getActiveModelTitle(), beliefTag, "None");
                state.lastLiveResult = formatLiveResult("0.0", { text: "No Legal Move", color: "#8b949e" }, `(${duration}s)`, sfStats?.lastError ? `${beliefTag} · ${sfStats.lastError}` : beliefTag);
                updateUI();
                return;
            }
            state._lastFogBestKey = state._fowSentKey;
            state._lastFogMoveRetry = null;
            const cands = Array.isArray(res.candidates) ? res.candidates : [];
            const cSummary = cands.slice(0, 3).map((c) => `${c.uci} ${Math.round((c.probability || 0) * 100)}%`).join(" · ");
            const rawVal = (typeof res.value === "number" && Number.isFinite(res.value)) ? res.value : null;
            const evalStr = rawVal !== null ? rawVal.toFixed(2) : null;
            state.lastCandidates = cands.slice(0, 5).map((c, idx) => ({
                move: c.uci,
                evalWhite: rawVal ?? 0,
                mate: null,
                cpMover: rawVal !== null ? Math.round(rawVal * 100) : 0,
                rank: idx,
                side: state._fogObs?.myColor || "w"
            }));
            processBestMove(bestMove, evalStr, null, [bestMove], null, duration, beliefTag, true);
            state.lastMoveResult = formatMoveResult(getActiveModelTitle(), `${beliefTag} · ${duration}s`, bestMove);
            const scoreTxt = evalStr !== null ? ((rawVal > 0 ? "+" : "") + evalStr) : "FoW";
            const statusData = sfStats?.status === "error"
                ? { text: "SF Offline!", color: "#f85149" }
                : (evalStr !== null ? getEvalStatusData(rawVal, false) : { text: beliefBase, color: "#58a6ff" });
            const sfWarn = sfStats?.status === "error" && sfStats.lastError ? sfStats.lastError : "";
            state.lastLiveResult = formatLiveResult(scoreTxt, statusData, `(${duration}s)`, sfWarn || (cSummary ? `${beliefTag} · ${cSummary}` : `${beliefTag} · ${bestMove}`));
            updateUI();
            return;
        }
        if (d.type === "ready") {
            if (RT.engineInitTimer) { clearTimeout(RT.engineInitTimer); RT.engineInitTimer = null; }
            state._maiaInitStage = "";
            state._maiaInFlight = 0;
            state.engineLoadingInProgress = false;
            revokeEngineBlobUrls();
            setEngineStatus("ready", "");
            const readyM = getEngineById(state._loadedModelId || getEffectiveLocalModelId());
            const readySub = readyM.isObscuro ? "FoW Ready" : (readyM.isHivemind ? "2-Board ONNX" : `Elo ${settings.localMaiaElo}`);
            state.lastMoveResult = formatMoveResult(getActiveModelTitle(), readySub, "Ready");
            state.lastLiveResult = formatLiveResult("0.0", { text: "Ready", color: "#8b949e" }, "", "Waiting for turn...");
            updateUI();
            if (readyM.isObscuro) {
                try { state.localEngine?._fowSfBridge?.warmup?.(); } catch (_) {}
                const pendFog = state._pendingFogObs;
                state._pendingFogObs = null;
                state.isThinking = false;
                if (pendFog && isUserTurn(getActiveGame()) && isAutoRunOn()) {
                    analyzeFogOfWar(pendFog);
                }
                return;
            }
            if (!isFairyVariantContext() && (settings.moveGrading || settings.autoSkill || (settings.showMultiBest && isMaiaLocalActive()))) {
                initGraderEngine();
            }
            const liveGame = getActiveGame();
            const manualResume = Boolean(state._pendingManualAnalyze && state.pendingFen);
            const liveFen = manualResume
                ? state.pendingFen
                : ((!isPuzzlePage() && !state.isBrowsingHistory && state.lastSeenFEN) ? state.lastSeenFEN : state.pendingFen);
            const shouldResume = Boolean(
                liveFen &&
                state.pendingFen &&
                (manualResume || isPuzzlePage() || (liveGame && isUserTurn(liveGame) && isAutoRunOn()))
            );
            state.pendingFen = null;
            state.pendingDepth = null;
            state._pendingManualAnalyze = false;
            state.isThinking = false;
            state.lastSanitizedBoardFEN = shouldResume ? liveFen : "";
            if (shouldResume) {
                const resumeM = getEngineById(state._loadedModelId || getEffectiveLocalModelId());
                const resumeDepth = resumeM.format === "onnx" ? 1 : require("../core/config.js").getActiveDepth();
                require("./dispatch.js").analyze(resumeDepth, liveFen, true);
            }
            return;
        }
        if (d.type === "error") {
            const isHmErr = Boolean(d.reqId != null && d.reqId === state._hmReqId);
            const isFowErr = Boolean(d.reqId != null && d.reqId === state._fowReqId);
            const curOnnxIsHm = Boolean(getEngineById(state._loadedModelId || settings.varModelId || settings.localModelId).isHivemind);
            const curIsFow = Boolean(getEngineById(state._loadedModelId || settings.localModelId).isObscuro);
            if (d.reqId != null && !isHmErr && !isFowErr) state._maiaInFlight = Math.max(0, (state._maiaInFlight || 0) - 1);
            if (state._maiaPrecomputeReq && d.reqId === state._maiaPrecomputeReq.reqId) {
                const pReq = state._maiaPrecomputeReq;
                state._maiaPrecomputeReq = null;
                if (pReq.resolve) pReq.resolve(null);
                return;
            }
            // Ignore late errors from cancelled/superseded requests.
            if (d.reqId != null && !isHmErr && !isFowErr && d.reqId !== state._maiaReqId) return;
            if (state._maiaTimeoutId) { clearTimeout(state._maiaTimeoutId); state._maiaTimeoutId = null; }
            if (RT.engineInitTimer) { clearTimeout(RT.engineInitTimer); RT.engineInitTimer = null; }
            state.isThinking = false;
            state.pendingManualMove = false;
            const errTitle = (isFowErr || curIsFow) ? "Obscuro FoW Error" : ((isHmErr || curOnnxIsHm) ? "Hivemind Error" : "Maia-3 Error");
            const maiaErrMsg = isWasmCspError(d.message)
                ? ((state._wasmBlockedByCsp = true), "This site's Content Security Policy blocks WebAssembly/ONNX in Workers. Use Stockfish 19 asm.js (Zero WASM) or Cloud mode.")
                : (d.message || "Worker error");
            handleError(errTitle, maiaErrMsg);
            if (!d.reqId) {
                state._maiaInitStage = "";
                state._maiaInFlight = 0;
                state._hmReqId = null;
                state._fowReqId = null;
                if (state.localEngine) {
                    try { state.localEngine.terminate(); } catch (_) {}
                }
                state.localEngine = null;
                state._loadedModelId = "";
                setEngineStatus("error", maiaErrMsg);
                state.engineLoadingInProgress = false;
                state.lastSanitizedBoardFEN = "";
            } else if (isFowErr) {
                state._fowReqId = null;
                const failedKey = state._fowSentKey;
                setTimeout(() => {
                    if (!state.isThinking && !state.currentBestMove && failedKey && state._lastFogSentKey === failedKey) {
                        state._lastFogSentKey = "";
                    }
                }, 1500);
            } else if (isHmErr) {
                state._hmReqId = null;
                const failedFen = state._hmSentFen;
                setTimeout(() => {
                    if (!state.isThinking && !state.currentBestMove && failedFen && state.lastSanitizedBoardFEN === failedFen) {
                        state.lastSanitizedBoardFEN = "";
                    }
                }, 1000);
            } else if (d.reqId === state._maiaReqId) {
                state._maiaReqId = null;
                const failedFen = state._maiaSentFen;
                setTimeout(() => {
                    if (!state.isThinking && !state.currentBestMove && failedFen && state.lastSanitizedBoardFEN === failedFen) {
                        state.lastSanitizedBoardFEN = "";
                    }
                }, 1000);
            }
            updateUI();
            updateLocalSettingsUI();
            return;
        }
        if (d.type === "hm_result") {
            if (d.reqId == null || d.reqId !== state._hmReqId) return;
            state._hmReqId = null;
            if (state._hmSentFen !== state.lastSentFEN) return;
            state.isThinking = false;
            const hmSide = state._hmTeamSide || "w";
            const hmClks = state._hmClocks;
            const hmPartner = state._hmPartner;
            const rawDecoded = decodeHivemindResult(d.result, state._hmLegalMoves, hmSide);
            if (!rawDecoded || !rawDecoded.bestMove) {
                state.lastMoveResult = formatMoveResult(getActiveModelTitle(), "Done", "None");
                updateUI();
                return;
            }
            const decoded = applyHivemindTacticalGuard(rawDecoded, state.lastSentFEN, hmPartner, {
                enabled: settings.localHmTacticalGuard !== false,
                temp: settings.localHmTemp ?? 0.0
            });
            const myMs = hmClks ? (hmSide === "w" ? hmClks.wMs : hmClks.bMs) : 180000;
            const myOppMs = hmClks ? (hmSide === "w" ? hmClks.bMs : hmClks.wMs) : 180000;
            const winMover = decoded.wdl
                ? Math.max(0.01, Math.min(0.99, decoded.wdl.win + 0.5 * decoded.wdl.draw))
                : Math.max(0.01, Math.min(0.99, (decoded.value + 1) / 2));
            const winWhite = hmSide === "b" ? (1 - winMover) : winMover;
            const evalWhitePawns = (-Math.log(1 / winWhite - 1) / 0.368208).toFixed(2);
            const duration = ((performance.now() - state.analysisStartTime) / 1000).toFixed(2);
            const topProb = decoded.candidates?.[0]?.probability ?? 0;
            const passProb = Number(decoded.passProb) || 0;
            const sitRatio = passProb / Math.max(1e-6, passProb + topProb);
            const sitThresh = Math.max(0.15, Math.min(0.90, Number(settings.localHmSitThresh ?? 0.50)));
            const pMs = hmPartner && Number.isFinite(hmPartner.partnerMs) ? hmPartner.partnerMs : null;
            const pOppMs = hmPartner && Number.isFinite(hmPartner.partnerOppMs) ? hmPartner.partnerOppMs : null;
            const has4 = hmClks && pMs !== null && pOppMs !== null;
            const leadMs = has4 ? (Math.min(myMs, pMs) - Math.min(myOppMs, pOppMs)) : (hmClks ? (myMs - myOppMs) : 0);
            const scrCfgHm = getScrambleConfig();
            const isScrNow = Boolean(hmClks && myMs <= scrCfgHm.threshMs);
            const pLowHm = Boolean(pMs !== null && pMs <= 15000 && (pOppMs === null || pMs < pOppMs - 2000));
            const pUrgentFeedHm = Boolean(hmPartner?.partnerDropMate && hmPartner.partnerTurn === "partner" && (hmPartner.partnerTrust ?? 1) >= 0.45);
            const pDangerHm = Boolean(hmPartner?.partnerDanger && Number.isFinite(hmPartner?.partnerNetMat) && hmPartner.partnerNetMat <= -3);
            const neuralSit = Boolean(!isScrNow && !pLowHm && !pUrgentFeedHm && !pDangerHm && myMs >= 18000 && leadMs > 0 && sitRatio >= sitThresh && !decoded.guardNote);

            state._hmTimeoutCount = 0;
            const evalCpMover = Math.round(parseFloat(evalWhitePawns) * 100) * (hmSide === "b" ? -1 : 1);
            state.searchTrace = {
                ...(state.searchTrace || {}),
                fen: state.lastSentFEN,
                side: hmSide,
                variantKey: "bughouse",
                isStandardVariant: false,
                isScramble: isScrNow,
                isFlagOpp: false
            };
            state.localEval = evalWhitePawns;
            state.localMate = null;
            state.localPV = decoded.bestMove;
            state.localMultiPV = {};
            state.lastCandidates = decoded.candidates.slice(0, 5).map((c, idx) => ({
                move: c.uci,
                evalWhite: parseFloat(evalWhitePawns),
                mate: null,
                cpMover: evalCpMover,
                rank: idx,
                side: hmSide
            }));
            if (decoded.guardNote) {
                state._lastBugPickNote = { fen: state.lastSentFEN, move: decoded.bestMove, reason: decoded.guardNote, at: performance.now() };
            } else {
                state._lastBugPickNote = null;
            }
            // Always compute recommended timing (even when Auto-Move is OFF) so the user & tooltip always get time-management advice.
            let recMs;
            let recTag;
            if (neuralSit) {
                const tScale = Math.max(0.35, Math.min(2.0, Number(settings.varHumanTimeScale) || 1.0));
                recMs = Math.min(4800, Math.max(1400, Math.round(Math.min(leadMs * 0.25, myMs * 0.08) * tScale)));
                recTag = "HM-SIT";
            } else {
                const hmTiming = computeVariantHumanTiming(
                    decoded.bestMove,
                    { type: "cp", rawVal: evalCpMover, cpMover: evalCpMover },
                    { fen: state.lastSentFEN, side: hmSide, legalCount: state._hmLegalMoves?.length || 20, partner: hmPartner },
                    hmClks,
                    { key: "bughouse" }
                );
                recMs = hmTiming.targetTotalMs;
                recTag = String(hmTiming.tag || "HM-PLAY").replace(/\*$/, "");
                if (recMs >= 120 && recMs <= 3500) {
                    state._hmTeamMoveMs = state._hmTeamMoveMs > 0
                        ? Math.round(state._hmTeamMoveMs * 0.7 + recMs * 0.3)
                        : Math.round(recMs);
                }
            }
            state._hmLastMeta = {
                fen: state.lastSentFEN,
                passProb,
                topProb,
                sitRatio,
                leadMs,
                neuralSit,
                recMs,
                recTag,
                movesLeft: decoded.movesLeft,
                guardNote: decoded.guardNote || "",
                at: performance.now()
            };
            state.lastTelemetryTag = recTag;
            state._lastTargetThinkMs = recMs;
            state.calculatedDelay = (Math.max(0, recMs) / 1000).toFixed(2);
            if (isBughouseSmartTimingOn(getActiveGame())) {
                const simLeadMs = (shouldLeadSimMouse() && !isScrNow)
                    ? estimateCursorTrajectoryMs(decoded.bestMove, false).totalMs
                    : 0;
                state.moveTargetTime = state.analysisStartTime + Math.max(isScrNow ? 0 : 120, recMs - simLeadMs);
            }
            processBestMove(decoded.bestMove, evalWhitePawns, null, [decoded.bestMove], Math.round(winMover * 100), duration, decoded.guardNote ? `HM·${decoded.guardNote}` : "Hivemind", true);
            const waitPct = Math.round(passProb * 100);
            const cSummary = decoded.candidates.slice(0, 3).map((c) => `${c.uci} ${Math.round((c.probability || 0) * 100)}%`).join(" · ");
            const timeTxt = neuralSit ? `WAIT ${(recMs / 1000).toFixed(1)}s (${waitPct}%)` : `PLAY ${(recMs / 1000).toFixed(1)}s${waitPct >= 10 ? ` · W${waitPct}%` : ""}`;
            state.lastLiveResult = formatLiveResult(
                (parseFloat(evalWhitePawns) > 0 ? "+" : "") + evalWhitePawns,
                getEvalStatusData(parseFloat(evalWhitePawns), false),
                timeTxt,
                cSummary || decoded.bestMove
            );
            updateUI();
            return;
        }
        if (d.type === "result") {
            state._maiaInFlight = Math.max(0, (state._maiaInFlight || 0) - 1);
            if (state._maiaPrecomputeReq && d.reqId === state._maiaPrecomputeReq.reqId) {
                const pReq = state._maiaPrecomputeReq;
                state._maiaPrecomputeReq = null;
                const pRes = d.result || {};
                const pCands = Array.isArray(pRes.candidates) ? pRes.candidates : [];
                const pPick = pickMaiaCandidate(pCands, settings.localMaiaTemp, settings.localMaiaTopP) || (pRes.bestMove ? { uci: pRes.bestMove, probability: 1 } : null);
                const pMove = pPick?.uci || pRes.bestMove || null;
                const pWin = (typeof pRes.winProbability === "number") ? pRes.winProbability : 0.5;
                const pCp = Math.round((-Math.log(1 / Math.min(0.99, Math.max(0.01, pWin)) - 1) / 0.368208) * 100);
                if (pReq.resolve) pReq.resolve({ move: pMove, cp1: pCp, cp2: null });
                return;
            }
            if (d.reqId == null || d.reqId !== state._maiaReqId) return;
            if (state._maiaTimeoutId) { clearTimeout(state._maiaTimeoutId); state._maiaTimeoutId = null; }
            state._maiaReqId = null;
            state._maiaTimeoutCount = 0;
            if (state._maiaSentAt > 0) {
                const lat = Math.max(10, performance.now() - state._maiaSentAt);
                state._maiaAvgLatencyMs = state._maiaAvgLatencyMs > 0 ? Math.round(state._maiaAvgLatencyMs * 0.65 + lat * 0.35) : Math.round(lat);
            }
            if (state._maiaSentFen !== state.lastSentFEN) return;
            state.isThinking = false;
            const res = d.result || {};
            const cands = Array.isArray(res.candidates) ? res.candidates : [];
            const sideToMove = (state.lastSentFEN?.split(" ")[1]) || "w";
            let winMover = (typeof res.winProbability === "number") ? res.winProbability : 0.5;
            const maiaFocus = (!isPuzzlePage() && settings.maiaFocus) ? settings.maiaFocus : "balanced";
            const sentFenLocal = state.lastSentFEN;
            const sentGenLocal = state._activeSearchGen;
            const finishMaiaResult = (pickedOverride = null) => {
                if (sentFenLocal !== state.lastSentFEN || sentGenLocal !== state._activeSearchGen) return;
                const picked = pickedOverride ||
                    (maiaFocus !== "balanced" ? pickMaiaFocusMove(cands, sentFenLocal, maiaFocus) : null) ||
                    pickMaiaCandidate(cands, settings.localMaiaTemp, settings.localMaiaTopP, settings.skillReduction) ||
                    (res.bestMove ? { uci: res.bestMove, probability: 1 } : null);
                const chosenMove = picked?.uci || res.bestMove;
                if (!chosenMove) {
                    state.lastMoveResult = formatMoveResult(getActiveModelTitle(), "Done", "None");
                    updateUI();
                    return;
                }
                if (picked?.wdl && typeof picked.wdl.win === "number") {
                    winMover = picked.wdl.win + 0.5 * (picked.wdl.draw || 0);
                }
                const pWhite = Math.min(0.99, Math.max(0.01, sideToMove === "b" ? (1 - winMover) : winMover));
                const evalWhitePawns = (-Math.log(1 / pWhite - 1) / 0.368208).toFixed(2);
                const cpWhiteNow = Math.round(parseFloat(evalWhitePawns) * 100);
                const duration = ((performance.now() - state.analysisStartTime) / 1000).toFixed(2);

            if (isHumanModeActive()) {
                const tr = state.searchTrace || {};
                const b64 = tr.b64 || fenToBoard64(state.lastSentFEN);
                const feat = analyzeMoveFeatures(chosenMove, b64, sideToMove, state.oppLastTo);
                const clocks = state._maiaClocks;
                const myMs = clocks ? (sideToMove === "w" ? clocks.wMs : clocks.bMs) : 180000;
                const oppMs = clocks ? (sideToMove === "w" ? clocks.bMs : clocks.wMs) : 180000;
                const incMs = clocks ? clocks.incMs : 0;
                const panic = (clocks && myMs <= getScrambleConfig().threshMs)
                    ? Math.max(0.55, Math.min(1.0, 0.55 + 0.45 * (1 - myMs / Math.max(1000, getScrambleConfig().threshMs))))
                    : (1 / (1 + Math.exp(((myMs + incMs * 16) - 16000) / 5500)));
                const cpMover = sideToMove === "w" ? cpWhiteNow : -cpWhiteNow;
                const chosenObj = { depth: 1, seldepth: 1, type: "cp", rawVal: cpMover, whiteVal: cpWhiteNow, cpMover, move: chosenMove };
                const landscape = computePositionLandscape({ 1: chosenObj }, tr);
                if (cands.length > 1) {
                    const pNorm = cands.slice(0, 6).map(c => Math.max(1e-6, c.probability || 0));
                    const pSum = pNorm.reduce((a, b) => a + b, 0) || 1;
                    let ent = 0;
                    for (const pv of pNorm) {
                        const pr = pv / pSum;
                        ent -= pr * Math.log(pr);
                    }
                    landscape.entropy = ent;
                }
                const topProb = (typeof picked?.probability === "number") ? picked.probability : (cands[0]?.probability ?? 0);
                tr.maiaTopProb = topProb;
                tr.tier = topProb >= 0.55 ? "quick" : (topProb >= 0.32 ? "settled_early" : "deliberate");
                const oppProfile = computeOpponentFingerprint();
                const affect = computeNarrativeAffect(chosenObj, sideToMove, tr, myMs, oppMs, state.lastSentFEN);
                const ctx = computeCognitiveContext(chosenMove, chosenObj, feat, landscape, affect, tr);
                const targetTotalMs = computeHumanTiming(
                    chosenMove, chosenObj, feat, { shallowRank: 1, rankJump: 0, cpGainFromShallow: 0, isHiddenEngineTactic: false, isPoisonedTrap: false },
                    landscape, affect, oppProfile, ctx, tr, myMs, incMs, panic
                );
                const safeTargetMs = Number.isFinite(targetTotalMs) ? Math.max(0, targetTotalMs) : 500;
                state.lastOurTo = chosenMove.slice(2, 4);
                const isScrMaia = Boolean(state.searchTrace?.isScramble);
                const simLeadMs = (shouldLeadSimMouse() && !isScrMaia)
                    ? (chosenMove ? estimateCursorTrajectoryMs(chosenMove, false).totalMs : (state._lastPlannedTrajMs || 180))
                    : 0;
                state.moveTargetTime = state.analysisStartTime + Math.max(isScrMaia ? 0 : 120, safeTargetMs - simLeadMs);
                state.calculatedDelay = (safeTargetMs / 1000).toFixed(2);
            }
            if (!settings.autoSkill || !state.gradeSnapshots?.[sentFenLocal]) {
                state.lastExpectedWhiteCp = cpWhiteNow;
            }

            const cpMaia = Math.round(parseFloat(evalWhitePawns) * 100) * (sideToMove === "b" ? -1 : 1);
            const maiaList = [];
            const maiaSeen = new Set();
            if (chosenMove) {
                maiaSeen.add(chosenMove);
                maiaList.push(chosenMove);
            }
            const maiaLimit = (isBlunderGuardActive(getActiveGame()) && hasGuardedGrades()) ? Math.min(cands.length, Math.max(getMultiBestCount() + 8, 12)) : getMultiBestCount();
            for (const mc of cands) {
                if (maiaList.length >= maiaLimit) break;
                if (mc?.uci && !maiaSeen.has(mc.uci)) {
                    maiaSeen.add(mc.uci);
                    maiaList.push(mc.uci);
                }
            }
            state.lastCandidates = maiaList.map((uci, idx) => ({
                move: uci,
                evalWhite: parseFloat(evalWhitePawns),
                mate: null,
                cpMover: cpMaia,
                rank: idx,
                side: sideToMove,
                evalPending: true
            }));

            let finalMaiaMove = chosenMove;
            if (!isPuzzlePage() && isBlunderGuardActive(getActiveGame()) && hasGuardedGrades()) {
                const mvExec = require("../automation/move-executor.js");
                const bgMaia = mvExec.checkBlunderGuard(finalMaiaMove, sentFenLocal, { cand: state.lastCandidates[0], allCands: state.lastCandidates });
                if (bgMaia.triggered) {
                    const safeAlt = mvExec.findSafeUnguardedMove(sentFenLocal, finalMaiaMove, state.lastCandidates);
                    if (safeAlt?.move) {
                        finalMaiaMove = safeAlt.move;
                        if (isHumanModeActive()) state.lastOurTo = finalMaiaMove.slice(2, 4);
                        const movedIdx = state.lastCandidates.findIndex(c => c.move === finalMaiaMove);
                        if (movedIdx > 0) {
                            const [hit] = state.lastCandidates.splice(movedIdx, 1);
                            state.lastCandidates.unshift(hit);
                            state.lastCandidates.forEach((c, idx) => { c.rank = idx; });
                        }
                    }
                }
            }
            const finalCand = (finalMaiaMove !== chosenMove) ? (cands.find(c => c.uci === finalMaiaMove) || picked) : picked;
            const probPct = finalCand?.probability ? Math.round(finalCand.probability * 100) : null;
            const candSummary = cands.slice(0, 4).map(c => `${c.uci} (${Math.round((c.probability || 0) * 100)}%)`).join(" · ") || finalMaiaMove;
            const usedMaiaElo = state._lastMaiaElo || settings.localMaiaElo;
            const maiaTempNum = Number(settings.localMaiaTemp) || 0;
            const maiaMeta = `Elo ${usedMaiaElo}${probPct !== null ? ` · ${probPct}%` : ""}${maiaTempNum > 0.05 ? ` · T${maiaTempNum.toFixed(1)}` : ""}`;
            processBestMove(finalMaiaMove, evalWhitePawns, null, [finalMaiaMove], winMover * 100, duration, null, true);
            state.lastMoveResult = formatMoveResult(getActiveModelTitle(), maiaMeta, finalMaiaMove);
            const statusData = getEvalStatusData(parseFloat(evalWhitePawns), false);
            const scoreTxt = (parseFloat(evalWhitePawns) > 0 ? "+" : "") + evalWhitePawns;
            if (!(settings.moveGrading && state.graderReady)) {
                state.hudEvalTxt = scoreTxt;
                state.hudStatus = statusData;
            }
            state.hudMove = finalMaiaMove;
            state.lastLiveResult = formatLiveResult(scoreTxt, statusData, `(${duration}s)`, candSummary);
                updateUI();
                if (!isPuzzlePage() && !isFairyVariantContext() && (settings.moveGrading || settings.autoSkill)) pumpGraderQueue();
            };

            // Verify tactical Maia-3 focus modes with the background SF grader (MultiPV=1 for 2x deeper checks).
            const _mNeedsVerify = ["hyper_brilliant", "brilliant", "tal", "gambit", "traps"].includes(maiaFocus);
            const _mClkSide = sideToMove === "w" ? "wMs" : "bMs";
            const _mClkMs = state._maiaClocks ? state._maiaClocks[_mClkSide] : 180000;
            const _mSafeClock = !state._maiaClocks || (!state.searchTrace?.isScramble && (state.searchTrace?.taper || 0) < 0.45 && _mClkMs > 18000);
            const canVerifyFocus = Boolean(
                !isPuzzlePage() &&
                !isIosDevice() &&
                _mSafeClock &&
                _mNeedsVerify &&
                cands.length > 1 &&
                state.graderEngine &&
                state.graderReady &&
                !state.graderSearching &&
                !state._precomputeGraderJob &&
                !state._replayGraderJob &&
                !state._maiaFocusJob
            );
            if (!canVerifyFocus) {
                finishMaiaResult(null);
                return;
            }
            const b64Now = fenToBoard64(sentFenLocal);
            const fP = String(sentFenLocal).split(" ");
            const plyNow = ((parseInt(fP[5], 10) || 1) - 1) * 2 + (sideToMove === "b" ? 1 : 0);
            const geomNow = b64Now ? analyzeBoardGeometry(b64Now, sideToMove) : null;
            const sortedC = cands.filter(c => c?.uci).slice().sort((a, b) => (b.probability || 0) - (a.probability || 0));
            const verifyList = [];
            const seenU = new Set();
            const addV = (c) => { if (c?.uci && !seenU.has(c.uci)) { seenU.add(c.uci); verifyList.push(c); } };
            addV(sortedC[0]);
            if (b64Now && geomNow) {
                sortedC.slice(0, 24)
                    .map(c => ({ c, sc: scoreFocusCandidate(c.uci, b64Now, sideToMove, plyNow, maiaFocus, geomNow, state.oppLastTo) }))
                    .sort((a, b) => b.sc.fScore - a.sc.fScore)
                    .slice(0, 4)
                    .forEach(x => addV(x.c));
            } else {
                sortedC.slice(1, 4).forEach(addV);
            }
            state.isThinking = true;
            const evalMap = new Map();
            const verifyDepth = _mClkMs > 45000 ? 10 : 9;
            const deadline = performance.now() + (_mClkMs > 45000 ? 2200 : 1500);
            (async () => {
                try {
                    try { state.graderEngine?.postMessage("setoption name MultiPV value 1"); } catch (_) {}
                    for (const cand of verifyList) {
                        if (sentFenLocal !== state.lastSentFEN || sentGenLocal !== state._activeSearchGen || performance.now() > deadline) break;
                        let timedOut = false;
                        const ev = await new Promise((resolve) => {
                            if (!state.graderEngine || !state.graderReady || state.graderSearching) { resolve(null); return; }
                            let done = false;
                            const finish = (v) => { if (done) return; done = true; clearTimeout(tId); resolve(v); };
                            let fenAfter = "";
                            try {
                                const cmAfter = new ChessMini(sentFenLocal);
                                if (cmAfter.moveUCI(cand.uci)) fenAfter = cmAfter.fen();
                            } catch (_) {}
                            const job = { fenAfter, resolve: finish };
                            const tId = setTimeout(() => {
                                if (state._maiaFocusJob === job) {
                                    timedOut = true;
                                    state._maiaFocusJob = null;
                                    state.graderSearching = false;
                                    state.graderAborted = true;
                                    state.graderStopSent = true;
                                    try { state.graderEngine?.postMessage("stop"); } catch (_) {}
                                }
                                finish(null);
                            }, 550);
                            state._maiaFocusJob = job;
                            state.graderSearching = true;
                            try {
                                state.graderEngine.postMessage(`position fen ${sentFenLocal} moves ${cand.uci}`);
                                state.graderEngine.postMessage(`go depth ${verifyDepth}`);
                            } catch (_) {
                                state._maiaFocusJob = null;
                                state.graderSearching = false;
                                finish(null);
                            }
                        });
                        if (ev) {
                            evalMap.set(cand.uci, {
                                type: ev.type,
                                rawVal: ev.type === "mate" ? (ev.rawVal === 0 ? 1 : -ev.rawVal) : -ev.rawVal,
                                cpMover: -ev.cpMover
                            });
                        }
                        // Never queue another search over an un-fenced stop on timeout.
                        if (timedOut) break;
                        // Abort early if even the top Maia move couldn't verify (prevents blind deviations).
                        if (cand.uci === sortedC[0].uci && !ev) break;
                    }
                } finally {
                    try { state.graderEngine?.postMessage("setoption name MultiPV value 2"); } catch (_) {}
                }
                if (sentFenLocal !== state.lastSentFEN || sentGenLocal !== state._activeSearchGen) return;
                state.isThinking = false;
                const bestVerified = pickMaiaFocusMove(cands, sentFenLocal, maiaFocus, evalMap.size ? evalMap : null);
                finishMaiaResult(bestVerified);
            })();
        }
        return;
    }
    const rawMsg = typeof e.data === "string" ? e.data : (e.data?.toString ? e.data.toString() : null);
    const msg = typeof rawMsg === "string" ? rawMsg.trim() : null;
    if (!msg) return;

    if (msg.startsWith("worker_err:")) {
        const errDetail = msg.substring(11);
        console.error("[Engine Worker Internal Error]", errDetail);
        if (recoverLocalEngineCrash(errDetail)) return;
        setEngineStatus("error", errDetail);
        state.lastMoveResult = "❌ Engine Error: " + errDetail;
        updateUI();
        updateLocalSettingsUI();
        return;
    }

    if (state._awaitingInitStage === "uci" && msg.startsWith("option name ")) {
        const optM = msg.match(/^option name (.+?) type /);
        if (optM && optM[1]) {
            const optName = optM[1].trim().toLowerCase();
            if (!state._availableEngineOptions) state._availableEngineOptions = new Set();
            state._availableEngineOptions.add(optName);
            if (optName === "uci_variant") {
                const vars = Array.from(msg.matchAll(/\bvar\s+([^\s]+)/gi)).map((x) => x[1].toLowerCase());
                state._availableUciVariants = new Set(vars);
            }
        }
        return;
    }

    if (msg === "uciok" || msg.startsWith("uciok")) {
        if (state._awaitingInitStage === "uci") {
            state._awaitingInitStage = "ready";
            const initId = state._awaitingInitModelId || state._loadedModelId || settings.localModelId;
            state._awaitingInitModelId = null;
            sendEngineInitCommands(initId);
            postToLocal("isready");
            return;
        }
    }

    if (msg === "uciok" || msg.startsWith("uciok") || msg === "readyok") {
        if (RT.engineInitTimer) { clearTimeout(RT.engineInitTimer); RT.engineInitTimer = null; }
        state._awaitingInitStage = "";
        if (msg === "readyok" && (state._fenceReadyPending || 0) > 0) {
            state._fenceReadyPending--;
        }
        if (msg === "readyok" && state._pendingFenceToken) {
            if ((state._fenceReadyPending || 0) > 0) {
                return;
            }
            const job = state._pendingLocalDispatch;
            state._pendingFenceToken = 0;
            state._pendingFenceAt = 0;
            state._pendingLocalDispatch = null;
            const isManualJob = Boolean(job?.fen && state._manualAnalyzeFen && job.fen.split(" ")[0] === state._manualAnalyzeFen.split(" ")[0]);
            const staleJob = Boolean(
                !job ||
                (job.fen && job.fen !== state.lastSentFEN) ||
                (!isManualJob && !isPuzzlePage() && !state.isBrowsingHistory && state.lastSeenFEN && job.fen && job.fen !== state.lastSeenFEN) ||
                (job.gen && job.gen !== state._pzSearchGen) ||
                (isPuzzlePage() && state.lastSentFEN && getPuzzleSolutionObj(state.lastSentFEN)?.uci)
            );
            if (staleJob) {
                state.isLocalSearching = false;
                state.isThinking = false;
                if (!isPuzzlePage() && !state.currentBestMove) state.lastSanitizedBoardFEN = "";
                return;
            }
            if (Array.isArray(job.cmds)) {
                if (job.armMs > 0 && state.searchTrace?.armStopTimer) state.searchTrace.armStopTimer(job.armMs);
                if (job.cmds.every((cmd) => postToLocal(cmd)) && job.contempt !== null && job.contempt !== undefined) {
                    state._lastVarContempt = job.contempt;
                }
            }
            return;
        }
        if (state.engineStatus !== "ready") {
            state.isLocalSearching = false;
            state.engineLoadingInProgress = false;
            state._pendingFenceToken = 0;
            state._pendingLocalDispatch = null;
            state._scrForcedFast = false;
            revokeEngineBlobUrls(true);
            setEngineStatus("ready", "");
            state.lastMoveResult = formatMoveResult(getActiveModelTitle(), "Ready", "--");
            state.lastLiveResult = formatLiveResult("0.0", { text: "Ready", color: "#8b949e" }, "", "Waiting for turn...");
            updateUI();
            if (!isFairyVariantContext() && (settings.moveGrading || settings.autoSkill || (settings.showMultiBest && isMaiaLocalActive()))) {
                initGraderEngine();
            }
            const liveGame = getActiveGame();
            const manualResume = Boolean(state._pendingManualAnalyze && state.pendingFen);
            const liveFen = manualResume
                ? state.pendingFen
                : ((!isPuzzlePage() && !state.isBrowsingHistory && state.lastSeenFEN) ? state.lastSeenFEN : state.pendingFen);
            const activeResumeM = getEngineById(state._loadedModelId || getEffectiveLocalModelId());
            const rawPendingD = state.pendingDepth;
            const pDepth = (activeResumeM.format !== "onnx" && rawPendingD === 1)
                ? require("../core/config.js").getActiveDepth()
                : (rawPendingD || require("../core/config.js").getActiveDepth());
            const shouldResume = Boolean(
                liveFen &&
                state.pendingFen &&
                (manualResume || isPuzzlePage() || (liveGame && isUserTurn(liveGame) && isAutoRunOn()))
            );
            state.pendingFen = null;
            state.pendingDepth = null;
            state._pendingManualAnalyze = false;
            state.isThinking = false;
            state.lastSanitizedBoardFEN = shouldResume ? liveFen : "";
            if (shouldResume) {
                require("./dispatch.js").analyze(pDepth, liveFen, true);
            }
        }
        return;
    }
    if (state._pendingFenceToken) {
        return;
    }
    if (state._precomputeLocalJob) {
        const job = state._precomputeLocalJob;
        if (msg.startsWith("info") && msg.includes("depth") && msg.includes("score") && !msg.includes("upperbound") && !msg.includes("lowerbound")) {
            const mpvM = msg.match(/ multipv (\d+)/);
            const pvIdx = mpvM ? parseInt(mpvM[1], 10) : 1;
            const scM = msg.match(/score (cp|mate) (-?\d+)/);
            const pvM = msg.match(/ pv (.*)/);
            if (scM) {
                const rawM = parseInt(scM[2], 10);
                const cp = scM[1] === "mate" ? (rawM > 0 ? 30000 : -30000) : rawM;
                if (pvIdx === 1) {
                    job.cp1 = cp;
                    job.mate1 = scM[1] === "mate" ? rawM : null;
                } else if (pvIdx === 2) job.cp2 = cp;
            }
            if (pvIdx === 1 && pvM) job.pv = pvM[1].trim().split(" ").filter(Boolean);
        } else if (msg.startsWith("bestmove")) {
            const bm = msg.split(" ")[1];
            state._precomputeLocalJob = null;
            state.isLocalSearching = false;
            if (job.resolve) job.resolve({ move: (bm && bm !== "(none)") ? bm : null, cp1: job.cp1 ?? null, cp2: job.cp2 ?? null, mate1: job.mate1 ?? null, pv: job.pv || (bm && bm !== "(none)" ? [bm] : []) });
        }
        return;
    }

    if (msg.startsWith("info") && msg.includes("depth") && msg.includes("score")) {
        if (state.searchTrace?.fen && state.searchTrace.fen !== state.lastSentFEN) return;
        if (state.searchTrace?.gen && state.searchTrace.gen !== state._pzSearchGen) return;
        const depthMatch = msg.match(/depth (\d+)/);
        const scoreMatch = msg.match(/score (cp|mate) (-?\d+)/);
        const pvMatch = msg.match(/ pv (.*)/);
        const mpvMatch = msg.match(/ multipv (\d+)/);
        const pvIdx = mpvMatch ? parseInt(mpvMatch[1], 10) : 1;

        if (depthMatch && scoreMatch) {
            const depth = depthMatch[1];
            const rawVal = parseInt(scoreMatch[2], 10);
            const type = scoreMatch[1];
            const pv = pvMatch ? pvMatch[1].trim() : "";
            const cpMover = (type === "mate")
                ? (rawVal > 0 ? 30000 - rawVal * 100 : -30000 - rawVal * 100)
                : rawVal;

            let whiteVal = rawVal;
            const fenParts = state.lastSentFEN ? state.lastSentFEN.split(" ") : [];
            const sideToMove = fenParts.length > 1 ? fenParts[1] : "w";
            if (sideToMove === "b") whiteVal = -whiteVal;

            const dNum = parseInt(depth, 10);
            const firstMove = pv ? pv.split(" ")[0] : null;
            const isBound = msg.includes("upperbound") || msg.includes("lowerbound");
            const headerPart = pvMatch ? msg.slice(0, pvMatch.index) : msg;
            const selM = headerPart.match(/\bseldepth (\d+)/);
            const wdlM = headerPart.match(/\bwdl (\d+) (\d+) (\d+)/);
            const nodesM = headerPart.match(/\bnodes (\d+)/);
            const selD = selM ? parseInt(selM[1], 10) : dNum;
            const wdlArr = wdlM ? [parseInt(wdlM[1], 10), parseInt(wdlM[2], 10), parseInt(wdlM[3], 10)] : null;
            const nodesVal = nodesM ? parseInt(nodesM[1], 10) : null;

            const pvEntry = {
                depth: dNum,
                seldepth: selD,
                type,
                rawVal,
                whiteVal,
                cpMover,
                wdl: wdlArr,
                nodes: nodesVal,
                pv,
                move: firstMove
            };

            if (!state.localMultiPV) state.localMultiPV = {};
            if (!isBound) state.localMultiPV[pvIdx] = pvEntry;

            const tr = state.searchTrace;
            if (tr && tr.phase === "deep" && !isBound && firstMove) {
                if (!tr.snapshotsByDepth[dNum]) tr.snapshotsByDepth[dNum] = {};
                tr.snapshotsByDepth[dNum][pvIdx] = pvEntry;

                if (pvIdx === 1) {
                    let prevMove = null;
                    for (let k = dNum - 1; k >= 1; k--) {
                        if (tr.movesByDepth[k]) { prevMove = tr.movesByDepth[k]; break; }
                    }
                    if (prevMove && prevMove !== firstMove) {
                        tr.flipCount++;
                        tr.lastFlipDepth = dNum;
                    }
                    const prevEval = tr.evalByDepth[dNum - 1];
                    const evalDelta = (typeof prevEval === "number") ? Math.abs(cpMover - prevEval) : 0;
                    const flipAdd = (prevMove && prevMove !== firstMove) ? 35 : 0;
                    tr.volatilityIntegral = (tr.volatilityIntegral || 0) + dNum * (flipAdd + Math.min(200, evalDelta)) * 0.08;

                    tr.movesByDepth[dNum] = firstMove;
                    tr.evalByDepth[dNum] = cpMover;
                    tr.seldepthByDepth[dNum] = selD;
                    if (nodesVal !== null) tr.nodesByDepth[dNum] = nodesVal;
                    if (wdlArr) tr.wdlByDepth[dNum] = wdlArr;
                    tr.lastCompletedDepth = dNum;

                    const refEval = tr.evalByDepth[Math.max(1, dNum - 3)];
                    if (typeof refEval === "number") {
                        tr.maxEvalSwing = Math.max(tr.maxEvalSwing, Math.abs(cpMover - refEval));
                    }
                }

                if (!isPuzzlePage() && tr.isStandardVariant !== false && settings.localPerfPreset === "low" && dNum >= 15 && !tr.stopSent) {
                    tr.stopSent = true;
                    if (state._searchCapTimer) { clearTimeout(state._searchCapTimer); state._searchCapTimer = null; state._searchCapDeadline = 0; }
                    postToLocal("stop");
                }
                const mpv1Now = state.localMultiPV?.[1];
                if (isHumanModeActive() && !tr.stopSent && tr.isStandardVariant !== false && mpv1Now && (
                    (mpv1Now.type === "mate" && mpv1Now.rawVal === 1 && (dNum >= 2 || isCheckmateMove(tr.fen, mpv1Now.move))) ||
                    (mpv1Now.move && dNum >= 1 && isCheckmateMove(tr.fen, mpv1Now.move))
                )) {
                    tr.stopSent = true;
                    tr.isTank = false;
                    tr.tier = "quick";
                    if (state._searchCapTimer) { clearTimeout(state._searchCapTimer); state._searchCapTimer = null; state._searchCapDeadline = 0; }
                    postToLocal("stop");
                }

                if ((tr.isScramble || tr.isFlagOpp) && !tr.stopSent && dNum >= (tr.hardStopD || 3)) {
                    tr.stopSent = true;
                    tr.isTank = false;
                    tr.tier = "quick";
                    if (state._searchCapTimer) { clearTimeout(state._searchCapTimer); state._searchCapTimer = null; state._searchCapDeadline = 0; }
                    postToLocal("stop");
                }
                // Live controller: brisk on routine/planned moves, upgrades to a real Tank on turning points
                if (isHumanModeActive() && !tr.isScramble && !tr.stopSent &&
                    tr.lastCompletedDepth === dNum && pvIdx >= (tr.expectedMultiPV || 1)) {
                    let streak = 1;
                    const curM = tr.movesByDepth[dNum];
                    for (let k = dNum - 1; k >= 1; k--) {
                        if (tr.movesByDepth[k] === curM) streak++;
                        else if (tr.movesByDepth[k]) break;
                    }
                    const baseD = tr.baseStopD || 15;
                    const hardD = tr.hardStopD || 19;
                    const selGap = (tr.seldepthByDepth[dNum] || dNum) - dNum;

                    const mpv1 = state.localMultiPV?.[1];
                    const mpv2 = state.localMultiPV?.[2];
                    const liveGap12 = (mpv2 && mpv2.depth === dNum && mpv1)
                        ? (mpv1.cpMover - mpv2.cpMover) : 0;
                    const liveWhiteCp = mpv1 ? (sideToMove === "w" ? mpv1.cpMover : -mpv1.cpMover) : null;
                    const liveSurpriseEval = (liveWhiteCp !== null && typeof state.lastExpectedWhiteCp === "number")
                        ? Math.abs(liveWhiteCp - state.lastExpectedWhiteCp) : 0;

                    const pv1MateVal = (mpv1 && mpv1.type === "mate") ? mpv1.rawVal : 0;
                    const isFastMate = (pv1MateVal >= 1 && pv1MateVal <= 2);
                    const isAlreadyCrushing = mpv1 && (mpv1.cpMover >= 350 || mpv1.cpMover <= -450);
                    const mpv3 = state.localMultiPV?.[3];
                    const isStrategicCrossroads = Boolean(
                        mpv1 && mpv3 && mpv3.depth === dNum &&
                        dNum >= 11 && tr.ply >= 16 &&
                        (tr.ply - (state.lastTankPly ?? -16)) >= 16 &&
                        Math.abs(mpv1.cpMover) <= 185 &&
                        (mpv1.cpMover - mpv3.cpMover) <= 22 &&
                        Math.random() < 0.35
                    );

                    const qFeatLive = analyzeMoveFeatures(curM, tr.b64, tr.side, state.oppLastTo);
                    const inLiveTacSeq = (state.tacticalChainLeft || 0) > 0;
                    const isLiveTac = Boolean(
                        (tr.ply >= 8 && qFeatLive.isSacrifice) ||
                        (pv1MateVal >= 3 && !isFastMate) ||
                        (tr.ply >= 8 && qFeatLive.givesCheck && liveGap12 >= 65 && selGap >= 6) ||
                        (tr.ply >= 10 && liveGap12 >= (inLiveTacSeq ? 70 : 85) && selGap >= (inLiveTacSeq ? 6 : 8)) ||
                        (tr.ply >= 10 && tr.flipCount >= 2 && tr.maxEvalSwing >= 65)
                    );
                    // Upgrade to a real deep Human Tank on genuine turning points, tactical starts, or strategic crossroads
                    const wantTacUpgrade = Boolean(tr.canTacTank && isLiveTac && dNum >= 8);
                    const wantGeneralUpgrade = Boolean(tr.canTank && dNum >= 10 && (
                        (tr.surpriseBase || 0) >= 0.65 ||
                        liveSurpriseEval >= 70 ||
                        tr.lastFlipDepth >= 9 ||
                        tr.maxEvalSwing >= 75 ||
                        selGap >= 10 ||
                        liveGap12 >= 95 ||
                        (tr.oppDeviated && selGap >= 6) ||
                        (pv1MateVal >= 4) ||
                        isStrategicCrossroads
                    ));
                    if (!isFastMate && !isAlreadyCrushing && !tr.isTank && (tr.legalCount > 2 || liveGap12 >= 120) && (wantTacUpgrade || wantGeneralUpgrade)) {
                        tr.isTank = true;
                        tr.tier = "volatile";
                        if (tr.armStopTimer && tr.tankCapMs) tr.armStopTimer(tr.tankCapMs);
                    }

                    if (isFastMate && dNum >= 6) {
                        tr.stopSent = true;
                        tr.isTank = false;
                        tr.tier = "quick";
                        if (state._searchCapTimer) { clearTimeout(state._searchCapTimer); state._searchCapTimer = null; state._searchCapDeadline = 0; }
                        postToLocal("stop");
                    } else if (tr.isTank) {
                        // Respect hard ceiling (<=17-19 midgame, <=22 endgame)
                        if (dNum >= (tr.tankMaxD || 18) || (dNum >= baseD + 3 && streak >= 6)) {
                            tr.stopSent = true;
                            if (state._searchCapTimer) { clearTimeout(state._searchCapTimer); state._searchCapTimer = null; state._searchCapDeadline = 0; }
                            postToLocal("stop");
                        }
                    } else {
                        const qFeat = analyzeMoveFeatures(curM, tr.b64, tr.side, state.oppLastTo);
                        const weirdSurprise = !tr.onPlannedLine && !qFeat.isRecapture && (liveSurpriseEval >= 70 || (tr.oppDeviated && selGap >= 6));
                        const isQuickFeature = !weirdSurprise && (
                            qFeat.isRecapture ||
                            (qFeat.isFreeCapture && Math.abs(liveGap12) < 50 && !tr.oppDeviated) ||
                            (tr.legalCount <= 2) ||
                            (tr.openingFactor > 0.35 && (qFeat.isCastling || qFeat.isCenterDev))
                        );
                        const isQuietStable = !weirdSurprise && tr.flipCount === 0 && tr.maxEvalSwing < 30 && selGap < 7 && !tr.oppGaveCheck && !qFeat.isSacrifice;
                        const isPlannedMatch = tr.onPlannedLine && tr.plannedReply && curM.slice(0, 4) === tr.plannedReply.slice(0, 4) && tr.maxEvalSwing < 80 &&
                            (qFeat.isCapture || qFeat.givesCheck || qFeat.isRecapture || ((tr.boardGeom?.tensionPairs || 0) < 2 && Math.abs(liveGap12) < 50));

                        let shouldStop = false;
                        let tier = "deliberate";

                        const tBonus = tr.timeDepthBonus || 0;
                        const midStopBoost = Math.round(tBonus * (1 - tr.openingFactor * 0.65));
                        if (tr.legalCount <= 1 && dNum >= 4) {
                            shouldStop = true;
                            tier = "quick";
                        } else if (tr.ply <= 6 && !tr.oppDeviated && liveSurpriseEval < 65 && dNum >= (7 + Math.min(2, tBonus))) {
                            shouldStop = true;
                            tier = "quick";
                        } else if (isPlannedMatch && dNum >= (7 + Math.min(6, midStopBoost + 1))) {
                            shouldStop = true;
                            tier = "quick";
                        } else if (qFeat.isRecapture && !weirdSurprise && liveGap12 >= 90 && dNum >= (7 + Math.min(5, midStopBoost))) {
                            shouldStop = true;
                            tier = "quick";
                        } else if ((isQuickFeature || (isQuietStable && liveGap12 < 50)) && dNum >= (tr.quickStopD || 10)) {
                            shouldStop = true;
                            tier = "quick";
                        } else if (dNum >= hardD) {
                            shouldStop = true;
                            tier = tr.lastFlipDepth >= baseD ? "volatile" : "deliberate";
                        } else if (tr.lastFlipDepth <= 2 && streak >= Math.max(4, baseD - 3) && tr.maxEvalSwing < 65 && selGap < 9) {
                            if (dNum >= baseD) { shouldStop = true; tier = "settled_early"; }
                        } else if (tr.lastFlipDepth <= 5 && streak >= Math.max(4, baseD - 5) && tr.maxEvalSwing < 90) {
                            if (dNum >= baseD) { shouldStop = true; tier = "settled_early"; }
                        } else if (streak >= 4 && dNum >= baseD + 1) {
                            shouldStop = true;
                            tier = "deliberate";
                        }

                        if (shouldStop) {
                            tr.stopSent = true;
                            tr.tier = tier;
                            if (state._searchCapTimer) { clearTimeout(state._searchCapTimer); state._searchCapTimer = null; state._searchCapDeadline = 0; }
                            postToLocal("stop");
                        }
                    }
                }
            }

            if (pvIdx === 1 && (!tr || tr.phase === "deep")) {
                if (type === "mate") { state.localMate = whiteVal; state.localEval = null; }
                else { state.localMate = null; state.localEval = (whiteVal / 100).toFixed(2); }
                state.localPV = pv; state.localDepth = depth;
                if (pv) state.currentPV = pv.split(" ");
                const nowInfoMs = performance.now();
                const isFirstOrFinalInfo = Boolean(tr?.stopSent || !state._lastLocalInfoUiAt || (nowInfoMs - state._lastLocalInfoUiAt) >= 120);
                if (!isSilentOn() && isFirstOrFinalInfo) {
                    state._lastLocalInfoUiAt = nowInfoMs;
                    const graderCoveringCur = Boolean(!isPuzzlePage() && !isFairyVariantContext() && settings.moveGrading && state.graderReady && (state.gradeSnapshots?.[state.lastSentFEN] || (state.graderSearching && state.graderActiveFen === state.lastSeenFEN && !state.graderActiveIsCand && (state.graderLiveDepth || 0) >= 5)));
                    if (!graderCoveringCur) {
                        EvalBar.update(type === "mate" ? null : parseFloat(state.localEval), type === "mate" ? whiteVal : null);
                    }
                    let scoreTxt;
                    if (type === "mate") { scoreTxt = "M" + Math.abs(whiteVal); if (whiteVal < 0) scoreTxt = "-" + scoreTxt; }
                    else { scoreTxt = (whiteVal > 0 ? "+" : "") + (whiteVal / 100).toFixed(2); }
                    const evalVal = type === "mate" ? whiteVal : parseFloat(state.localEval);
                    const statusData = getEvalStatusData(evalVal, type === "mate");
                    const duration = ((nowInfoMs - state.analysisStartTime) / 1000).toFixed(2);
                    if (!graderCoveringCur) {
                        state.hudEvalTxt = scoreTxt;
                        state.hudStatus = statusData;
                    }
                    if (pv) {
                        const best = pv.split(" ")[0];
                        state.hudMove = best;
                        const minPreviewD = tr?.isStandardVariant === false ? 2 : 6;
                        if (dNum >= minPreviewD && settings.visualType !== "nativeArrow") Visuals.add(best, 'analysis');
                        if (require("../core/config.js").isPvArrowsOn()) PV.update(state.currentPV);
                        state.lastMoveResult = formatMoveResult(getActiveModelTitle(), `D${depth}${tr?.isStandardVariant === false ? ` · ${duration}s` : ""}`, best);
                    }
                    const pvStr = pv ? pv.split(" ").slice(0, 10).join(" ") : "None";
                    state.lastLiveResult = formatLiveResult(scoreTxt, statusData, `(${duration}s)`, pvStr);
                    updateUI();
                }
            }
        }
    }
    if (msg.startsWith("bestmove")) {
        if (state.searchTrace && state.searchTrace.phase === "autoskill_eval" && !isFairyVariantContext(getActiveGame())) {
            const tr = state.searchTrace;
            if ((tr.fen && tr.fen !== state.lastSentFEN) || (tr.gen && tr.gen !== state._pzSearchGen)) {
                state.isLocalSearching = false;
                state.isThinking = false;
                return;
            }
            const pv1 = state.localMultiPV?.[1];
            const evForYou = getEvalForYouFromPV(pv1, tr.fen);
            const autoElo = smoothAutoSkillElo(computeAutoSkillElo(evForYou), "sf");
            state._activeAutoSkillElo = autoElo;
            state._activeAutoSkillEval = evForYou;
            tr.phase = "deep";
            const m = tr.modelRef || getEngineById(settings.localModelId || "sf19_lite");
            const srEval = getSkillReductionProfile();
            const cmds2 = [];
            const depthMatchGo = String(tr.goDeepCmd || "").match(/go depth (\d+)/);
            const baseGoDepth = depthMatchGo ? parseInt(depthMatchGo[1], 10) : (settings.depth || 18);
            const cal2 = applyAutoSkillUciCmds(cmds2, m, autoElo, srEval, baseGoDepth, Boolean(tr.isScramble));
            tr.wasWeakened = Boolean(cal2.weakened);
            const goCmd2 = cal2.cappedDepth !== null ? `go depth ${cal2.cappedDepth}` : tr.goDeepCmd;
            let wantMPV = tr.expectedMultiPV || 1;
            if (cal2.effAutoElo < 1320 && !tr.isScramble && !tr.isFlagOpp) {
                wantMPV = Math.max(wantMPV, 4);
                tr.expectedMultiPV = wantMPV;
            }
            if (state._lastMultiPV !== wantMPV) {
                cmds2.push(`setoption name MultiPV value ${wantMPV}`);
                state._lastMultiPV = wantMPV;
            }
            state.localMultiPV = {};
            if (settings.humanMode && state.localStartClocks && tr.armStopTimer && tr.routineCapMs) {
                tr.armStopTimer(tr.routineCapMs);
            }
            cmds2.push("ucinewgame", tr.posCmd, goCmd2);
            state.lastLiveResult = formatLiveResult("...", { text: `Analyzing (${autoElo} Elo)...`, color: "#58a6ff" }, "", "Calculating...");
            updateUI();
            cmds2.forEach(c => postToLocal(c));
            return;
        }
        if (state._searchCapTimer) { clearTimeout(state._searchCapTimer); state._searchCapTimer = null; state._searchCapDeadline = 0; }
        state.isLocalSearching = false;
        state.isThinking = false;
        if ((state.searchTrace?.fen && state.searchTrace.fen !== state.lastSentFEN) ||
            (state.searchTrace?.gen && state.searchTrace.gen !== state._pzSearchGen) ||
            (isPuzzlePage() && state.lastSentFEN && getPuzzleSolutionObj(state.lastSentFEN)?.uci)) {
            return;
        }
        const parts = msg.split(" ");
        const bestMove = parts[1];
        if (bestMove && bestMove !== "(none)") {
            const bmVar = detectActiveVariant(getActiveGame());
            if (isFairyVariantContext(getActiveGame()) && (bmVar.isLobby || bmVar.supported === false || (state._availableUciVariants?.size > 0 && !resolveUciVariantName(bmVar, state._availableUciVariants).supported))) {
                state.currentBestMove = null;
                updateUI();
                return;
            }
            let chosenMove = bestMove;
            let chosenEval = state.localEval;
            let chosenMate = state.localMate;
            let chosenPV = state.localPV ? state.localPV.split(" ") : null;

            const isVarMsg = !isPuzzlePage() && isFairyVariantContext(getActiveGame());
            const useBugUnifiedMsg = isVarMsg && bmVar.key === "bughouse" && isBughouseSmartTimingOn(getActiveGame());
            const useHumanTiming = !isPuzzlePage() && Boolean(isVarMsg ? (bmVar.key === "bughouse" ? useBugUnifiedMsg : settings.varHumanMode) : settings.humanMode);
            const applyHumanTiming = (ms, mv = "") => {
                const isScrNow = Boolean(state.searchTrace?.isScramble);
                const moveForLead = mv || chosenMove || state.currentBestMove || "";
                const simLeadMs = (shouldLeadSimMouse() && !isScrNow)
                    ? (moveForLead ? estimateCursorTrajectoryMs(moveForLead, false).totalMs : (state._lastPlannedTrajMs || 180))
                    : 0;
                const isWhiteStart = state.searchTrace?.ply === 0 && state.searchTrace?.side === "w" && !isScrNow;
                const minPostLead = isWhiteStart ? 450 : (isScrNow ? 0 : 120);
                state.moveTargetTime = state.analysisStartTime + Math.max(minPostLead, ms - simLeadMs);
                state.calculatedDelay = (Math.max(0, ms) / 1000).toFixed(2);
            };
            if (isVarMsg) {
                const vPresetName = settings.varHumanPreset || "master";
                const vMpvList = Object.keys(state.localMultiPV || {})
                    .sort((a, b) => Number(a) - Number(b))
                    .map((k) => state.localMultiPV[k])
                    .filter((p) => p && p.move);
                if (useHumanTiming && bmVar.key !== "bughouse" && vMpvList.length >= 2) {
                    const top = vMpvList[0];
                    const isTopMate = top.type === "mate" && top.rawVal > 0;
                    const cpBandMap = {
                        beginner: 220, novice: 165, casual: 120, intermediate: 85,
                        club: 55, expert: 32, master: 18, tal: 28, hikaru: 14, gm: 8, stealth: 0
                    };
                    const maxDrop = cpBandMap[vPresetName] ?? 18;
                    const mixProbMap = {
                        beginner: 0.55, novice: 0.45, casual: 0.36, intermediate: 0.28,
                        club: 0.20, expert: 0.14, master: 0.08, tal: 0.18, hikaru: 0.06, gm: 0.03, stealth: 0
                    };
                    const mixProb = mixProbMap[vPresetName] ?? 0.08;
                    if (!isTopMate && maxDrop > 0 && Math.random() < mixProb) {
                        const viable = vMpvList.slice(1).filter((c) => {
                            if (c.type === "mate" && c.rawVal < 0) return false;
                            return (typeof c.cpMover === "number" && typeof top.cpMover === "number")
                                ? (top.cpMover - c.cpMover) <= maxDrop
                                : false;
                        });
                        if (viable.length) {
                            const pick = viable[Math.floor(Math.random() * viable.length)];
                            chosenMove = pick.move;
                            chosenMate = pick.type === "mate" ? pick.whiteVal : null;
                            chosenEval = pick.type === "mate" ? null : (pick.whiteVal / 100).toFixed(2);
                            if (pick.pv) chosenPV = pick.pv.split(" ");
                        }
                    }
                }
                if (bmVar.key === "bughouse" && vMpvList.length >= 2) {
                    const bPick = pickBughouseMove(chosenMove, state.localMultiPV, state.lastSentFEN, null, {
                        isCrazyhouseFallback: Boolean(state._bugEngineIsCrazyhouseFallback)
                    });
                    if (bPick && bPick.move && bPick.pvObj) {
                        if (bPick.swapped || bPick.reason) {
                            chosenMove = bPick.move;
                            chosenMate = bPick.pvObj.type === "mate" ? bPick.pvObj.whiteVal : null;
                            chosenEval = bPick.pvObj.type === "mate" ? null : (bPick.pvObj.whiteVal / 100).toFixed(2);
                            if (bPick.pvObj.pv) chosenPV = bPick.pvObj.pv.split(" ");
                            state._lastBugPickNote = { fen: state.lastSentFEN, move: bPick.move, reason: bPick.reason, at: performance.now() };
                        } else {
                            state._lastBugPickNote = null;
                        }
                    }
                } else if (bmVar.key === "bughouse") {
                    state._lastBugPickNote = null;
                }
                if (useHumanTiming) {
                    const vTiming = computeVariantHumanTiming(
                        chosenMove,
                        vMpvList.find((p) => p.move === chosenMove) || state.localMultiPV?.[1] || null,
                        { ...(state.searchTrace || {}), multiPV: state.localMultiPV || {} },
                        state.localStartClocks,
                        bmVar
                    );
                    applyHumanTiming(vTiming.targetTotalMs, chosenMove);
                }
            } else if (isHumanModeActive()) {
                const decision = computeHumanGradientDecision(bestMove, state.localMultiPV, state.lastSentFEN, state.localStartClocks, { pickMove: true });
                chosenMove = decision.move;
                if (decision.pvObj) {
                    chosenMate = decision.pvObj.type === "mate" ? decision.pvObj.whiteVal : null;
                    chosenEval = decision.pvObj.type === "mate" ? null : (decision.pvObj.whiteVal / 100).toFixed(2);
                    if (decision.pvObj.pv) chosenPV = decision.pvObj.pv.split(" ");
                }
                const cmPickHuman = require("../chess/checkmate-types.js").pickCheckmateTargetMove(chosenMove, state.localMultiPV, state.lastSentFEN, { game: getActiveGame() });
                if (cmPickHuman && cmPickHuman.move) {
                    chosenMove = cmPickHuman.move;
                    chosenMate = cmPickHuman.type === "mate" ? cmPickHuman.whiteVal : null;
                    chosenEval = cmPickHuman.type === "mate" ? null : (cmPickHuman.whiteVal / 100).toFixed(2);
                    if (cmPickHuman.pv) chosenPV = cmPickHuman.pv.split(" ");
                    if (state._lastCmTargetTag) state.lastTelemetryTag = state._lastCmTargetTag;
                }
                if (useHumanTiming) applyHumanTiming(decision.targetTotalMs, chosenMove);
            } else if (!isPuzzlePage()) {
                const srCur = getSkillReductionProfile();
                let picked = null;
                if (srCur.skipMoveMod) {
                    picked = state.localMultiPV?.[1] || null;
                } else if (settings.autoSkill) {
                    const pv1 = state.localMultiPV?.[1];
                    const snapEv = getLatestEvalForYou(state.lastSentFEN, { requireCurrent: true });
                    const evForYou = snapEv !== null ? snapEv : getEvalForYouFromPV(pv1, state.lastSentFEN);
                    const autoElo = smoothAutoSkillElo(computeAutoSkillElo(evForYou), "sf");
                    state._activeAutoSkillElo = autoElo;
                    state._activeAutoSkillEval = evForYou;
                    const mCur = getEngineById(settings.localModelId || "sf19_lite");
                    const effSfElo = Math.max(150, autoElo - srCur.eloDrop);
                    if (((!mCur.hasNNUE && !mCur.hasSkillLevel) || effSfElo < 1320) && Object.keys(state.localMultiPV || {}).length > 1) {
                        picked = pickAutoSkillMove(bestMove, state.localMultiPV, state.lastSentFEN, autoElo, evForYou);
                    }
                } else if (srCur.level > 50 && Object.keys(state.localMultiPV || {}).length > 1) {
                    picked = pickAutoSkillMove(bestMove, state.localMultiPV, state.lastSentFEN, Math.max(600, 1800 - srCur.eloDrop * 2));
                } else if ((settings.engineFocus && settings.engineFocus !== "balanced") || settings.playInsufficientDraw) {
                    picked = pickFocusMove(bestMove, state.localMultiPV, state.lastSentFEN);
                } else {
                    picked = avoidUnnecessaryRepetition(bestMove, state.localMultiPV, state.lastSentFEN);
                }
                const cmPickLocal = require("../chess/checkmate-types.js").pickCheckmateTargetMove(chosenMove, state.localMultiPV, state.lastSentFEN, { game: getActiveGame() });
                if (cmPickLocal && cmPickLocal.move) {
                    picked = cmPickLocal;
                    if (state._lastCmTargetTag) state.lastTelemetryTag = state._lastCmTargetTag;
                }
                if (picked && picked.move) {
                    chosenMove = picked.move;
                    chosenMate = picked.type === "mate" ? picked.whiteVal : null;
                    chosenEval = picked.type === "mate" ? null : (picked.whiteVal / 100).toFixed(2);
                    if (picked.pv) chosenPV = picked.pv.split(" ");
                }
                if (useHumanTiming) {
                    const timingDecision = computeHumanGradientDecision(chosenMove, state.localMultiPV, state.lastSentFEN, state.localStartClocks, { pickMove: false });
                    applyHumanTiming(timingDecision.targetTotalMs, chosenMove);
                }
            }
            const msgVar = detectActiveVariant(getActiveGame());
            if (state.lastSentFEN && !msgVar.requiresFairy && !msgVar.isChess960) {
                let moveLegal = true;
                try {
                    moveLegal = new ChessMini(state.lastSentFEN).moveUCI(chosenMove);
                } catch (_) {}
                if (!moveLegal) {
                    state.uciHistoryValid = false;
                    state.lastSanitizedBoardFEN = "";
                    state.currentBestMove = null;
                    updateUI();
                    return;
                }
            }
            state.lastCandidates = buildCandidatesFromMultiPV(state.localMultiPV, state.lastSentFEN, chosenMove);
            if (!isPuzzlePage() && !isVarMsg && isBlunderGuardActive(getActiveGame()) && hasGuardedGrades() && state.lastSentFEN) {
                const mvExec = require("../automation/move-executor.js");
                const bgChk = mvExec.checkBlunderGuard(chosenMove, state.lastSentFEN, { cand: state.lastCandidates[0], allCands: state.lastCandidates });
                if (bgChk.triggered) {
                    const safeAlt = mvExec.findSafeUnguardedMove(state.lastSentFEN, chosenMove, state.lastCandidates);
                    if (safeAlt?.move) {
                        chosenMove = safeAlt.move;
                        if (safeAlt.pvObj) {
                            chosenMate = safeAlt.pvObj.type === "mate" ? safeAlt.pvObj.whiteVal : null;
                            chosenEval = safeAlt.pvObj.type === "mate" ? null : (typeof safeAlt.pvObj.whiteVal === "number" ? (safeAlt.pvObj.whiteVal / 100).toFixed(2) : (safeAlt.pvObj.evalWhite != null ? String(safeAlt.pvObj.evalWhite) : chosenEval));
                            chosenPV = safeAlt.pvObj.pv ? safeAlt.pvObj.pv.split(" ") : [chosenMove];
                        } else {
                            chosenPV = [chosenMove];
                        }
                        state.lastOurTo = chosenMove.slice(2, 4);
                        if (state._lastPlayedAnalyzedFen === state.lastSentFEN) state._lastPlayedAnalyzedMove = chosenMove;
                        state.lastCandidates = buildCandidatesFromMultiPV(state.localMultiPV, state.lastSentFEN, chosenMove);
                    }
                }
            }

            const duration = ((performance.now() - state.analysisStartTime) / 1000).toFixed(2);
            processBestMove(chosenMove, chosenEval, chosenMate, chosenPV, null, duration, state.localDepth, true);
        } else {
            state.lastMoveResult = formatMoveResult(getActiveModelTitle(), "Done", "None");
            if (!isPuzzlePage() && isUserTurn(getActiveGame()) && (getActiveGame()?.getLegalMoves?.()?.length || 0) > 0) {
                state.lastSanitizedBoardFEN = "";
            }
        }
        updateUI();
        if (!isPuzzlePage() && !isFairyVariantContext() && (settings.moveGrading || settings.autoSkill)) pumpGraderQueue();
    }
}

Object.assign(exports, {
    computeSfCalElo,
    applyAutoSkillUciCmds,
    getContiguousPriorFens,
    analyzeFogOfWar,
    analyzeLocal,
    handleLocalMessage
});
