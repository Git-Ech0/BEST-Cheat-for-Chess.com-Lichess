// ============================================================================
// BEST Cheat for Chess.com & Lichess v19.5.5 — 12-main.js
// Main Tick Loop, Input Capture, Live Presence & Bootstrap Entrypoint
// Generated from src/ by scripts/build.mjs (unminified, readable source).
// ============================================================================
(function () {
    "use strict";

    const __BC = (typeof globalThis !== "undefined" ? globalThis : window).__BEST_CHESS_MODULES__;
    if (!__BC) throw new Error("[BestChess] Module registry not initialized (load 01-core.js first).");

    // --- module: main/tick-loop.js ---
    __BC.define("main/tick-loop.js", function (module, exports, require) {
        const { RT } = require("core/runtime.js");
        const { state, settings } = require("core/state.js");
        const { CONFIG, sfDbg, sfDbgThrottle, isWcSite, isCgSite, isIosDevice, isMobileDevice, isPuzzlePage, isLichessTrainingNoEnginePage, isPzStopRatingReached, isMultiplayerPuzzlePage, isSupportedScriptPage, getActiveDepth, isAutoRunOn, isAutoMoveOn, isSimMouseOn, isSilentOn, isEvalBarOn, unwrapBoardEl, isVisibleDomEl, isCcPartnerBoardEl, getCcPrimaryBoardEl, getActiveGame, isBoardFlipped, detectActiveVariant, resolveUciVariantName, isFogOfWarContext, isFairyVariantContext } = require("core/config.js");
        const { _wsState } = require("hooks/ws-capture.js");
        const { stripFenPocket, getRawBoardFEN, sanitizeFEN, fenToBoard64, detectMoveBetweenFens } = require("chess/board-fen.js");
        const { ChessMini } = require("chess/chess-mini.js");
        const { _cgCache, getCgDomMoves, getCgPlayingColor, isCgGameOver } = require("chess/chessground-adapter.js");
        const { readRawClocks, readBughousePartnerState, isValidVariantFen } = require("analysis/clocks.js");
        const { isUiTargetHidden, isOverlayHidden, applyStreamerMode, applyCosmetics, injectAdBlockStyles, removeAdsFromDom } = require("features/cosmetics-streamer.js");
        const { PieceMods, BoardMods, SoundMods } = require("features/studio-mods.js");
        const { GameHistory } = require("features/game-history.js");
        const { OpeningBook } = require("chess/openings-book.js");
        const { Visuals, isActiveGameInProgress, isLiveGameActive } = require("visuals/visual-manager.js");
        const { SimCursor } = require("visuals/sim-cursor.js");
        const { GradeVisual, PromoVisual } = require("visuals/grade-promo-visuals.js");
        const { DefenseVisual } = require("visuals/tactical-overlays.js");
        const { PV, resetGradeTally, MultiBest } = require("visuals/pv-multibest.js");
        const { GhostBoard } = require("visuals/ghost-board.js");
        const { EvalBar, BughouseTooltip } = require("visuals/eval-bar.js");
        const { recoverLocalEngineCrash } = require("engines/engine-core.js");
        const { destroyGraderEngine, isLichessLobby, pumpGraderQueue, enqueueGraderFen, syncGradingToViewedState } = require("engines/grader.js");
        const { loadLocalEngine } = require("engines/loader.js");
        const { analyze, getScrambleConfig, isFlagOppActive, formatMoveResult, formatLiveResult, isUserTurn, shouldWaitForBlunderGuardGrader, triggerAutoMove } = require("analysis/dispatch.js");
        const { escapeHtml } = require("i18n/index.js");
        const { getLichessPuzzleSolutionObj } = require("puzzles/solution-reader.js");
        const { readPuzzleBattleMetrics } = require("puzzles/puzzle-pace.js");
        const { getActiveBoardEl, deselectBoardSelection, cancelHoverMove, acceptHoverMove, isStartPosFen, isPremoveBlockingTurn, hasActivePremove, clearPendingPremove, watchCcPromoChoice, dismissStaleCcPromo } = require("automation/hover-premove.js");
        const { cancelOppTurnPrecompute, scheduleOppTurnPrecompute } = require("automation/precompute.js");
        const { findSafeUnguardedMove, playCgDomClickMove, playCcVarDomClickMove, playCcDomClickMove, playMove } = require("automation/move-executor.js");
        const { checkAutoQueue, toggleAutoQueue } = require("automation/auto-queue.js");
        const { finishFenTransition, getCcDomMoveInfo, checkAutoAbortLowGames, checkAutoDraw } = require("automation/game-transitions.js");
        const { triggerStartupAnimation, applyMenuPosition } = require("ui/theme.js");
        const { syncAllUI, updateUI } = require("ui/update-ui.js");
        const { createUI } = require("ui/create-ui.js");

        function countSidePocket(fen, side) {
            const part = String(fen || "").trim().split(/\s+/)[0] || "";
            const br = part.indexOf("[");
            if (br === -1) return 0;
            const end = part.indexOf("]", br);
            const pocket = end === -1 ? part.slice(br + 1) : part.slice(br + 1, end);
            const wantUpper = (side === "w" || side === 1);
            let n = 0;
            for (const ch of pocket) {
                if (wantUpper ? (ch >= "A" && ch <= "Z") : (ch >= "a" && ch <= "z")) n++;
            }
            return n;
        }

        // --- MAIN TICK LOOP ---
        function mainLoop() {
            if (!document.body) return;
            if (document.readyState === "loading" && !document.querySelector(CONFIG.BOARD_SEL)) return;
            if (!isSupportedScriptPage()) {
                if (!state._nonGameCleared) {
                    state._nonGameCleared = true;
                    if (state.ui?.panel && !state.ui.panel.classList.contains("ui-hidden")) {
                        state.ui.panel.classList.add("ui-hidden");
                    }
                    if (state.ui?.tallyPanel) state.ui.tallyPanel.style.display = "none";
                    if (state.ui?.discordToast) {
                        state.ui.discordToast.classList.remove("visible");
                        state.ui.discordToast.style.display = "none";
                    }
                    Visuals.removeByType('bestmove');
                    Visuals.removeByType('analysis');
                    Visuals.clearPremoveHint();
                    PV.clear();
                    GhostBoard.clear();
                    PromoVisual.clear();
                    MultiBest.clear();
                    DefenseVisual.clear();
                    SimCursor.hide();
                    GradeVisual.clear();
                    EvalBar.destroy();
                    BughouseTooltip.destroy();
                }
                return;
            }
            state._nonGameCleared = false;
            if (state.ui?.panel && !isUiTargetHidden("panel") && state.ui.panel.classList.contains("ui-hidden")) {
                state.ui.panel.classList.remove("ui-hidden");
                triggerStartupAnimation();
            }
            const nowTick = performance.now();
            if (settings.autoQueue) {
                if (!state.newGameObserver) toggleAutoQueue();
                if (!state._lastAqLoopAt || (nowTick - state._lastAqLoopAt) >= 280) {
                    state._lastAqLoopAt = nowTick;
                    checkAutoQueue();
                }
            }
            const isPz = isPuzzlePage();
            const isFairyVarNow = !isPz && isFairyVariantContext();
            if (isFairyVarNow && !state._wasFairyVarMode) {
                state._wasFairyVarMode = true;
                cancelOppTurnPrecompute();
                cancelHoverMove();
                SimCursor.abortMarkings();
                SimCursor.abortAttempt();
                SimCursor.cancelIdle();
                SimCursor.hide();
                GradeVisual.clear();
                MultiBest.clear();
                DefenseVisual.clear();
                GhostBoard.clear();
                if (state.graderEngine || state.graderSearching || state.graderLoading) destroyGraderEngine();
                if (state.currentCloudRequest) {
                    try { state.currentCloudRequest.abort(); } catch (_) {}
                    state.currentCloudRequest = null;
                }
            } else if (!isFairyVarNow && state._wasFairyVarMode) {
                state._wasFairyVarMode = false;
            }
            if (isWcSite()) {
                if (!state.board || !state.board.isConnected || state.board.closest?.('[data-component="GameLayoutDesktopRightBoard"]')) {
                    state.board = require("chess/worldchess-adapter.js").getWcBoardEl() || null;
                }
            } else if (isCgSite()) {
                if (!state.board || !state.board.isConnected) {
                    state.board = document.querySelector(".round__app__board cg-container, .puzzle__board cg-container, .puz-board cg-container, .storm__board cg-container, .racer__board cg-container") ||
                        document.querySelector(".round__app__board cg-board, .puzzle__board cg-board, .puz-board cg-board, .storm__board cg-board, .racer__board cg-board, cg-board");
                    if (state.board && getComputedStyle(state.board).position === "static") state.board.style.position = "relative";
                }
            } else if (!state.board || !state.board.isConnected || isCcPartnerBoardEl(state.board) || !(unwrapBoardEl(state.board)?.game || state.board.game)) {
                const customBoard = getCcPrimaryBoardEl();
                const rawCustom = unwrapBoardEl(customBoard);
                const varBoard = (!customBoard || !(rawCustom?.game || customBoard.game))
                    ? document.querySelector("[data-board-layers].TheBoard-layers, .TheBoard-layers")
                    : null;
                const fallbackBoard = document.querySelector(CONFIG.BOARD_SEL);
                state.board = (customBoard && (rawCustom?.game || customBoard.game))
                    ? customBoard
                    : (varBoard || (fallbackBoard && !isCcPartnerBoardEl(fallbackBoard) ? fallbackBoard : null) || customBoard);
            }

            const game = getActiveGame();

            applyStreamerMode();
            applyCosmetics();
            const nowSyncMods = performance.now();
            if (!state._lastModsSyncAt || (nowSyncMods - state._lastModsSyncAt) >= 450) {
                state._lastModsSyncAt = nowSyncMods;
                if (typeof PieceMods !== "undefined") PieceMods.sync();
                if (typeof BoardMods !== "undefined") BoardMods.sync();
            }
            if (!document.hidden && (!state._lastAdSweepAt || (nowSyncMods - state._lastAdSweepAt) >= 8000)) {
                state._lastAdSweepAt = nowSyncMods;
                injectAdBlockStyles();
                if (!isCgSite() && !isWcSite()) removeAdsFromDom();
            }

            if (isEvalBarOn() && !isSilentOn() && !isOverlayHidden("evalBar")) {
                EvalBar.create();
            } else {
                EvalBar.destroy();
            }
            if (isFairyVarNow && !isSilentOn() && !isOverlayHidden("evalBar") && detectActiveVariant(game).key === "bughouse") {
                if (!state._lastBugTipAt || (nowTick - state._lastBugTipAt) >= 350) {
                    state._lastBugTipAt = nowTick;
                    BughouseTooltip.update(state.playingAs === 2 ? "b" : "w");
                }
            } else if (BughouseTooltip.el) {
                BughouseTooltip.destroy();
            }
            if (isPz) {
                if (GradeVisual.items.length || GradeVisual.interval || GradeVisual._els?.length) GradeVisual.clear();
                if (MultiBest.cands.length || MultiBest.interval) MultiBest.clear();
                if (!isSimMouseOn() && (SimCursor.active || SimCursor.dragging || SimCursor._attempt || (state.ui?.simCursor && state.ui.simCursor.style.display !== "none"))) SimCursor.hide();
                if (state.graderEngine || state.graderSearching) destroyGraderEngine();
            } else if (isSilentOn()) {
                if (GradeVisual.items.length || GradeVisual.interval || GradeVisual._els?.length) GradeVisual.clear();
            }

            let resolvedPa = null;
            if (game?.getPlayingAs) {
                try {
                    const pa = game.getPlayingAs();
                    if (pa === 1 || pa === 2 || pa === "w" || pa === "b" || pa === "white" || pa === "black") {
                        resolvedPa = (pa === 2 || pa === "b" || pa === "black") ? 2 : 1;
                        state.playingAs = resolvedPa;
                    } else {
                        state.playingAs = isBoardFlipped(state.board) ? 2 : 1;
                    }
                } catch (e) {}
            } else {
                state.playingAs = isBoardFlipped(state.board) ? 2 : 1;
            }

            const resetForNewGameState = (initFen, nowMs) => {
                state._gameSessionSeq = (state._gameSessionSeq || 0) + 1;
                if (state._maiaTimeoutId) { clearTimeout(state._maiaTimeoutId); state._maiaTimeoutId = null; }
                state._maiaReqId = null;
                state._maiaSentFen = null;
                state._hmReqId = null;
                state._hmSentFen = null;
                state._hmTimeoutCount = 0;
                state._hmLastMeta = null;
                state._hmTeamMoveMs = 0;
                state._hmOppMoveMs = 0;
                state._fowReqId = null;
                state._fowSentKey = "";
                state._lastFogSentKey = "";
                state._lastFogBestKey = "";
                state._lastFogCommittedUci = "";
                state._lastFogPrevPlayed = false;
                state._fogStableKey = "";
                state._fogStableSince = 0;
                state._fowLastMeta = null;
                state._pendingFogObs = null;
                cancelOppTurnPrecompute();
                cancelHoverMove();
                state._moveExecSeq = (state._moveExecSeq || 0) + 1;
                state._premovePlaced = null;
                state._premovePending = null;
                state._pmAttemptedOppFen = "";
                state._pmRetryAfter = 0;
                state._pmRetriedThisTurn = false;
                state._maybeSelectedSq = null;
                state._attemptedStartPosMove = false;
                state._startPosPlayAt = 0;
                state._playMoveInFlight = 0;
                state._lastPlayMoveAt = 0;
                state._premoveGraceUntil = 0;
                state._wsMovePending = null;
                state._ccMovePending = null;
                state._siteMouseDown = false;

                state._lastHoverPly = -10;
                state._hoverDropScheduled = false;
                state._hoverDropScheduledAt = 0;
                state._cgPremoveRetried = false;
                SimCursor.abortMarkings();
                SimCursor.abortAttempt();
                SimCursor.cancelCoast();
                SimCursor.resetSession();
                SimCursor._preAimedFen = "";
                SimCursor._attemptFen = "";
                state._markedThinkFen = "";
                // Keep continuous cursor coordinates across games (NEVER teleport back to real mouse on new game start).
                if (isSimMouseOn()) {
                    const livePt = SimCursor.getLivePt();
                    SimCursor.move(livePt.x, livePt.y, false);
                } else {
                    SimCursor.hide();
                }
                Visuals.removeByType('bestmove');
                Visuals.removeByType('analysis');
                Visuals.clearPremoveHint();
                PV.clear();
                DefenseVisual.clear();
                GhostBoard.clear();
                EvalBar.reset();
                GradeVisual.clear();
                state.lastGrade = null;
                state.lastUserGrade = null;
                state.lastOppGrade = null;
                state.gradeSnapshots = {};
                state.gradesByMoveKey = {};
                state.gradeTally = resetGradeTally();
                state.pendingGrades = [];
                MultiBest.clear();
                state.graderQueue = [];
                state.graderCandQueue = [];
                state.graderActiveIsCand = false;

                if (state.graderSearching && state.graderEngine && !state.graderStopSent) {
                    state.graderAborted = true;
                    state.graderStopSent = true;
                    try { state.graderEngine.postMessage("stop"); } catch (_) {}
                }
                state._blunderGuardPausedFen = "";
                state._manualAnalyzeFen = "";
                state._pendingManualAnalyze = false;
                state._bgWaitKey = "";
                state._bgWaitAt = 0;
                state._resetMateSeqIdx = 0;
                state._lastCmTargetTag = "";
                if (!isPz && settings.moveGrading && initFen) enqueueGraderFen(initFen);
                state.currentBestMove = null;
                state.currentPV = [];
                state.lastSanitizedBoardFEN = "";
                if (!resolvedPa) state.playingAs = isBoardFlipped(state.board) ? 2 : 1;
                state._autoQueuedGameKey = null;
                state.pzMoveIdx = 0;
                state.hudEvalTxt = "0.0";
                state.hudStatus = { text: "Ready", color: "#8b949e" };
                state.hudMove = "--";
                state.plannedPV = [];
                state.lastTankPly = -10;
                state.tacticalChainLeft = 0;
                state.tacticalSeqStep = 0;
                state.tacticalSeqLen = 0;
                state.tacticalSeqIntensity = 0;
                state.tacticalSeqAnchorMs = 0;
                state.lastOurPostMoveFen = null;
                state._activeAutoSkillElo = null;
                state._activeAutoSkillEval = 0;
                state.oppLastTo = null;
                state.oppLastUCI = null;
                state.oppLastWasCapture = false;
                state.oppPrevBoard64 = null;
                state.ourLastThreatenedSet = new Set();
                state.lastConcludedDepth = null;
                state._lastValidClocks = null;
                state._enteredEnabledOpening = false;

                state.top1Count = 0;

                state.nonForcedCount = 0;
                state.humanCpLossSum = 0;
                state.humanMoveCount = 0;
                state.gameFormFactor = 0.86 + Math.random() * 0.28;
                state._pendingHumanFocusMove = null;
                state.humanMomentum = 0;
                state.momentumStreak = 0;
                state.attentionMap = new Array(64).fill(0);
                state.plannedStreak = 0;
                state.lastOurFrom = null;
                state.lastOurTo = null;
                state._lastPlayedAnalyzedFen = null;
                state._lastPlayedAnalyzedMove = null;
                state.recentOurUcis = [];
                state.lastExpectedWhiteCp = null;
                state.turnStartedAt = nowMs;
                state.oppLastThinkMs = null;
                state.oppThinkHistory = [];
                state.recentThinkTimes = [];
                state.recentWhiteEvalHistory = [];
                state.winningStreakPlies = 0;
                state.sustainedWinPeakCp = 0;
                state.lastAdvantageLossShockPly = -99;
                state.lastAdvDropPly = -99;
                state._scramBurstLeft = 0;
                state.timingRegime = "EVAL";
                state.regimeMovesLeft = 2;
                state.lastConvCheckPly = -10;
                state.hasExitedTheory = false;
                state.lastTelemetryTag = "";
                state._endedSoundPlayed = false;
                state._lowClockSoundPlayed = false;
                state._liveGameActiveCache = null;
                state._domOverCache = null;
                state._pzDomOverCache = null;
                state._cachedCcClockEls = null;
                state._bugB2Eval = null;
                state._bugDropMateCache = null;
                state._lastBugPickNote = null;
                state._lastBugB2ProbeAt = 0;
                state._bugStallCheckAt = 0;
                state._bugMateWokenKey = "";
                state._bugPartnerTrust = 1.0;
                state._bugTrustSnap = null;
                state._bugEngineIsCrazyhouseFallback = false;
                state._lastMetaRefreshAt = 0;
                _cgCache._lastSyncAt = 0;


                state.fenHistory = (initFen && isValidVariantFen(initFen, detectActiveVariant(game))) ? [initFen] : [];
                state.uciHistory = [];
                state.uciHistoryValid = true;
                const initKey = (fenToBoard64(initFen)?.join("") || "") + "|w";
                state.posVisitCounts = initFen ? { [initKey]: 1 } : {};
            };

            if (state._lobbyStandby && !isLichessLobby()) {
                state._lobbyStandby = false;
                state._wasmBlockedByCsp = false;
                state._cspSwitchAttempted = false;
                state.engineStatus = "not_installed";
                if (settings.engineMode === "local" && !state.engineLoadingInProgress) loadLocalEngine();
            }
            if (location.pathname !== state.lastPagePath) {
                state._wasmBlockedByCsp = false;
                state._cspSwitchAttempted = false;
                state._lobbyStandby = false;
                state.lastPagePath = location.pathname;
                Visuals.removeByType('bestmove');
                Visuals.removeByType('analysis');
                PV.clear();
                MultiBest.clear();
                DefenseVisual.clear();
                GradeVisual.clear();
                state.lastSeenFEN = "";
                state.ccTimeline = [];
                state.ccActiveIdx = 0;
                if (isCgSite()) {
                    const wsAlreadyForNewPath = Boolean(_wsState.liveUrl && location.pathname && location.pathname.length > 4 && _wsState.liveUrl.includes(location.pathname));
                    if (!wsAlreadyForNewPath) {
                        _wsState.lastMovesByPly = {};
                        _wsState.lastFensByPly = {};
                        _wsState.liveClock = null;
                        _wsState.lastClientMove = null;
                        _wsState.ended = false;
                    }
                    _cgCache.initData = undefined;
                    _cgCache.pathAtLoad = "";
                    _cgCache.lastSig = "";
                }
                state._cgTimelineStartFen = null;
                state._cgLastLatestPly = 0;
                state.isBrowsingHistory = false;
                state.isThinking = false;
                state.currentBestMove = null;
                state.pendingManualMove = false;
                state._pzMoveLockUntil = 0;
                state._pzSettleUntil = 0;
                state._pzAttemptedMove = null;
                if (state.currentCloudRequest) {
                    try { state.currentCloudRequest.abort(); } catch (_) {}
                    state.currentCloudRequest = null;
                }
                if (state.isLocalSearching && state.localEngine) {
                    try { state.localEngine.postMessage("stop"); } catch (_) {}
                    state.isLocalSearching = false;
                }
                state._autoQueuedGameKey = null;
                state.pzMoveIdx = 0;
                state.pzSolvedCount = 0;
                state.pzBattleTotalSec = (isCgSite() && !(location.pathname || "").toLowerCase().includes("/storm")) ? 90 : 180;
                state.pzPaceTag = "";
                state._lastAutoQueuedSig = null;
                state._lastAutoQueuedPath = null;
            }

            if (game) {
                const isFogNow = !isPz && isFogOfWarContext(game);
                if (isFogNow) {
                    const { readCcFogObservation } = require("chess/cc-fog-observer.js");
                    const fogObs = readCcFogObservation(game.getBoardEl?.() || state.board);
                    if (fogObs) {
                        const nowMs = performance.now();
                        state.isBrowsingHistory = false;
                        state.playingAs = fogObs.playingAs;
                        state._fogObs = fogObs;
                        if (state._lastFogGameId !== fogObs.gameId) {
                            resetForNewGameState(fogObs.partialFen, nowMs);
                            state._lastFogGameId = fogObs.gameId;
                            state._lastFogPlayedPly = null;
                            state._lastFogPlayedAt = 0;
                            state._lastFogMoveRetry = null;
                            state._fogStableKey = "";
                            state._fogStableSince = 0;
                            try { state.localEngine?.postMessage?.({ type: "fow_reset" }); } catch (_) {}
                        }
                        state.lastSeenFEN = fogObs.partialFen;
                        // Fog of War skips the `if (raw)` block below, so enforce FoW-specific watchdogs here
                        // to prevent permanent late-game freezes if a drag/worker reply stalls.
                        const fowFlightLimit = document.hidden ? 1500 : 2500;
                        if (state._playMoveInFlight && (nowMs - state._playMoveInFlight) > fowFlightLimit) {
                            try { console.warn("[Obscuro watchdog] cleared stuck _playMoveInFlight (" + Math.round(nowMs - state._playMoveInFlight) + "ms)"); } catch (_) {}
                            state._playMoveInFlight = 0;
                        }
                        const fowBudgetMs = Number(settings.localFowTimeMs) > 0 ? Number(settings.localFowTimeMs) : 4200;
                        const fowWatchdogMs = Math.max(22000, fowBudgetMs + 14000);
                        if ((state.isThinking || state._fowReqId != null) && !state.engineLoadingInProgress && state.engineStatus === "ready" && (nowMs - (state.analysisStartTime || nowMs)) > fowWatchdogMs) {
                            try { console.warn("[Obscuro watchdog] cleared stuck fow_step reqId=" + state._fowReqId + " (" + Math.round(nowMs - (state.analysisStartTime || nowMs)) + "ms)"); } catch (_) {}
                            state._fowReqId = null;
                            state.isThinking = false;
                            state._lastFogSentKey = "";
                        }
                        const isTurnFog = isUserTurn(game);
                        const fogEngReady = Boolean(state.localEngine && state.engineStatus === "ready" && state._loadedModelId === "obscuro_fow");
                        if (!fogEngReady && isAutoRunOn() && !state.engineLoadingInProgress && state.engineStatus !== "loading" && state.engineStatus !== "error" && !isIosDevice()) {
                            loadLocalEngine();
                        }
                        const boardOkFog = Boolean(state.board && state.board.getBoundingClientRect?.().width > 0);
                        // Ignore Chess.com's brief post-move frame where our piece already moved on the board
                        // while the clock and moves-list activePly are still stale (prevents bogus same-turn rollback).
                        const fogPostMoveStale = Boolean(
                            state._lastFogPlayedPly !== null &&
                            state._lastFogPlayedPly !== undefined &&
                            fogObs.activePly === state._lastFogPlayedPly &&
                            (nowMs - (state._lastFogPlayedAt || 0)) < 2500
                        );
                        // Clear dropped-move retry tracker whenever activePly, turn, or visible board pieces (partialFen) change
                        // so a stale capture like M6 a6b5 (pcs:17->16) is never re-clicked (still tolerates fog-only flickers).
                        if (state._lastFogMoveRetry && (state._lastFogMoveRetry.ply !== fogObs.activePly || state._lastFogMoveRetry.partialFen !== fogObs.partialFen || !isTurnFog)) {
                            state._lastFogMoveRetry = null;
                        }
                        // Retry dropped DOM click-moves up to 2 times on the exact same ply & partialFen (without re-running CFR or double-committing).
                        if (
                            isAutoMoveOn() && isTurnFog && boardOkFog && !fogPostMoveStale && !state.isThinking && !state._playMoveInFlight &&
                            state._fowReqId == null && state._lastFogMoveRetry && state._lastFogMoveRetry.ply === fogObs.activePly &&
                            state._lastFogMoveRetry.partialFen === fogObs.partialFen &&
                            state._lastFogMoveRetry.tries < 2 && (nowMs - state._lastFogMoveRetry.at) >= 1200
                        ) {
                            const retryMv = state._lastFogMoveRetry.mv;
                            state._lastFogMoveRetry.tries++;
                            state._lastFogMoveRetry.at = nowMs;
                            state._lastFogCommittedUci = retryMv;
                            state._lastFogPrevPlayed = true;
                            state._lastFogPlayedPly = fogObs.activePly;
                            state._lastFogPlayedAt = nowMs;
                            try { console.warn("[Obscuro retry] re-clicking dropped move " + retryMv + " (try " + state._lastFogMoveRetry.tries + ")"); } catch (_) {}
                            state.lastSentFEN = fogObs.partialFen;
                            playMove(retryMv);
                        }
                        // Require obsKey to hold steady for 220ms before sending so Chess.com's transient
                        // pre-settle turn frames (e.g. M14 pcs:13->12 leaving stale g5:wb in ExactBelief and
                        // killing P 180->0 on M15) never poison ExactBelief.
                        if (state._fogStableKey !== fogObs.obsKey) {
                            state._fogStableKey = fogObs.obsKey;
                            state._fogStableSince = nowMs;
                        }
                        const fogObsSettled = (nowMs - (state._fogStableSince || 0)) >= 220;
                        if (isTurnFog && isAutoRunOn() && boardOkFog && !fogPostMoveStale && fogObsSettled && !state.isThinking && state._fowReqId == null && fogObs.obsKey !== state._lastFogSentKey && state.engineStatus !== "error") {
                            if (fogEngReady) {
                                require("analysis/local-analyze.js").analyzeFogOfWar(fogObs);
                            } else {
                                state._pendingFogObs = fogObs;
                            }
                        }
                        if (
                            isAutoMoveOn() && isTurnFog && boardOkFog && !fogPostMoveStale && !state.isThinking && !state._playMoveInFlight &&
                            state.currentBestMove && state._lastFogBestKey === fogObs.obsKey &&
                            (!Number.isFinite(state.moveTargetTime) || nowMs >= state.moveTargetTime)
                        ) {
                            if (state._autoMoveTimerId) { clearTimeout(state._autoMoveTimerId); state._autoMoveTimerId = null; }
                            const mvPlay = state.currentBestMove;
                            state._lastFogCommittedUci = mvPlay;
                            state._lastFogPrevPlayed = true;
                            state._lastFogBestKey = "";
                            state._lastFogPlayedPly = fogObs.activePly;
                            state._lastFogPlayedAt = nowMs;
                            state._lastFogMoveRetry = { obsKey: fogObs.obsKey, ply: fogObs.activePly, partialFen: fogObs.partialFen, mv: mvPlay, at: nowMs, tries: 0 };
                            playMove(mvPlay);
                        }
                        const fowStuckFlight = Boolean(state._playMoveInFlight && (nowMs - state._playMoveInFlight) >= 1000);
                        const fowNormalFlight = Boolean(state._playMoveInFlight && !fowStuckFlight);
                        if (
                            isAutoRunOn() && !fogObs.gameOver && fogObs.clockState !== "inactive" &&
                            (!state._lastFogSkipLogAt || (nowMs - state._lastFogSkipLogAt) >= 4000) &&
                            (isTurnFog && !state.isThinking && state._fowReqId == null && !fowNormalFlight && (fogObs.obsKey === state._lastFogSentKey || !boardOkFog || fogPostMoveStale || fowStuckFlight || state.engineStatus === "error") && !state.currentBestMove)
                        ) {
                            state._lastFogSkipLogAt = nowMs;
                            try {
                                console.warn("[Obscuro skip] " + JSON.stringify({
                                    reason: "turn_blocked",
                                    ply: fogObs.activePly,
                                    clk: fogObs.clockState,
                                    activeTurn: fogObs.activeTurn,
                                    myColor: fogObs.myColor,
                                    boardOk: boardOkFog,
                                    stale: fogPostMoveStale,
                                    inFlight: state._playMoveInFlight ? Math.round(nowMs - state._playMoveInFlight) : 0,
                                    engStatus: state.engineStatus,
                                    sameSentKey: fogObs.obsKey === state._lastFogSentKey,
                                    retryTries: state._lastFogMoveRetry ? state._lastFogMoveRetry.tries : null,
                                    retryMv: state._lastFogMoveRetry ? state._lastFogMoveRetry.mv : ""
                                }));
                            } catch (_) {}
                        }
                    } else if (isAutoRunOn() && (!state._lastFogNullLogAt || (nowTick - state._lastFogNullLogAt) >= 4000)) {
                        state._lastFogNullLogAt = nowTick;
                        try { console.warn("[Obscuro skip] " + JSON.stringify({ reason: "fog_obs_null", hasBoard: Boolean(game.getBoardEl?.() || state.board) })); } catch (_) {}
                    }
                }
                const raw = isFogNow ? null : getRawBoardFEN();
                if (raw) {
                    const clean = sanitizeFEN(raw);
                    const nowMs = performance.now();
                    const isCg = isCgSite();
                    const prevBrowsingHistory = Boolean(state.isBrowsingHistory);

                    if (isPz) {
                        const sameClean = (clean === state.lastSeenFEN);
                        state.isBrowsingHistory = false;
                        if (!sameClean) {
                            state._pzDomOverCache = null;
                            const singleMv = state.lastSeenFEN ? detectMoveBetweenFens(state.lastSeenFEN, clean).singleHalfMove : false;
                            const myChar = (state.playingAs === 2) ? "b" : "w";
                            const currSide = (clean.split(" ")[1] || "w");
                            const prevB64Pz = state.lastSeenFEN ? fenToBoard64(state.lastSeenFEN) : null;
                            const currB64Pz = fenToBoard64(clean);
                            let diffSqsPz = 0;
                            if (prevB64Pz && currB64Pz) {
                                for (let i = 0; i < 64; i++) if (prevB64Pz[i] !== currB64Pz[i]) diffSqsPz++;
                            }
                            const solvedNowPz = isCgSite() ? (document.querySelector(".puz-side__solved__text")?.textContent?.trim() || "") : "";
                            const solvedChangedPz = Boolean(state._pzLastSolvedTxt && solvedNowPz && solvedNowPz !== state._pzLastSolvedTxt);
                            state._pzLastSolvedTxt = solvedNowPz;
                            const justPlayedReplyJump = Boolean(
                                state.lastSeenFEN && !singleMv && !solvedChangedPz && diffSqsPz > 0 && diffSqsPz <= 5 &&
                                state._pzLastPlayAt && (nowMs - state._pzLastPlayAt) < 1600 &&
                                currSide === myChar && state._pzPrevFlip === isBoardFlipped(state.board)
                            );
                            const isNewPzBoard = Boolean(!state.lastSeenFEN || (!singleMv && !justPlayedReplyJump));
                            state._pzPrevFlip = isBoardFlipped(state.board);

                            const isSnapBack = Boolean(state._pzAttemptedMove && state._pzAttemptedMove.fen === clean && (nowMs - state._pzAttemptedMove.at) < 2500);
                            state._pzSearchGen = (state._pzSearchGen || 0) + 1;
                            if (state.isLocalSearching && state.localEngine) {
                                try { state.localEngine.postMessage("stop"); } catch (_) {}
                                state.isLocalSearching = false;
                                state._pendingFenceToken = 0;
                                state._pendingLocalDispatch = null;
                            }
                            if (state._autoMoveTimerId) {
                                clearTimeout(state._autoMoveTimerId);
                                state._autoMoveTimerId = null;
                            }
                            if (isNewPzBoard && !isSnapBack) {
                                if (state.lastSeenFEN) state.pzSolvedCount = (state.pzSolvedCount || 0) + 1;
                                resetForNewGameState(clean, nowMs);
                                state.lastSeenFEN = clean;
                                state._autoQueuedGameKey = null;
                state.pzMoveIdx = 0;
                                state._pzOpenedAt = nowMs;
                                state._pzSettleUntil = nowMs + 280;
                                state._pzAttemptedMove = null;
                            } else if (isSnapBack) {
                                state.isThinking = false;
                                state.currentBestMove = null;
                                state.pendingManualMove = false;
                                state.lastSeenFEN = clean;
                                state.lastSanitizedBoardFEN = clean;
                            } else {
                                if (justPlayedReplyJump || (state.lastSeenFEN.split(" ")[1] !== myChar)) {
                                    state.pzMoveIdx = (state.pzMoveIdx || 0) + 1;
                                }
                                state.isThinking = false;
                                state.currentBestMove = null;
                                state.currentPV = [];
                                state.lastCandidates = [];
                                state.pendingManualMove = false;
                                if (state.currentCloudRequest) {
                                    try { state.currentCloudRequest.abort(); } catch (_) {}
                                    state.currentCloudRequest = null;
                                }
                                Visuals.onMovePlayed();
                                PV.clear();
                                MultiBest.clear();
                                state.lastSeenFEN = clean;
                            }
                        }
                        if (!isFairyVarNow && !isSilentOn()) DefenseVisual.update(clean);
                        const isTurn = isUserTurn(game);
                        if (isTurn && isLiveGameActive() && typeof SoundMods !== "undefined" && settings.smPack !== "off" && settings.smEvtLowTime && !state._lowClockSoundPlayed) {
                            const lc = readRawClocks(game);
                            if (lc && ((state.playingAs === 2) ? lc.bMs : lc.wMs) <= getScrambleConfig().threshMs) {
                                state._lowClockSoundPlayed = true;
                                SoundMods.play("lowTime");
                            }
                        } else if (!isTurn) {
                            state._lowClockSoundPlayed = false;
                        }
                        if (
                            settings.pzBarelyBeat && isMultiplayerPuzzlePage() && isAutoMoveOn() && isTurn &&
                            state.currentBestMove && state.moveTargetTime > nowMs + 900 &&
                            (nowMs - (state._pzBbCheckAt || 0)) >= 300
                        ) {
                            state._pzBbCheckAt = nowMs;
                            const bm = readPuzzleBattleMetrics();
                            if (bm.myScore !== null && bm.oppScore !== null) {
                                const liveLead = bm.myScore - bm.oppScore;
                                if (liveLead <= 0 || (bm.remSec !== null && bm.remSec <= 12 && liveLead < 2)) {
                                    state.moveTargetTime = Math.min(state.moveTargetTime, nowMs + (liveLead <= -2 ? 120 : 420));
                                    state.calculatedDelay = (Math.max(0, state.moveTargetTime - nowMs) / 1000).toFixed(2);
                                    state.pzPaceTag = `${bm.myScore}v${bm.oppScore} (Catch-up)`;
                                    triggerAutoMove();
                                }
                            }
                        }
                        const pzFailOpen = isCgSite()
                            ? Boolean(document.querySelector(".puzzle__feedback.fail, #promotion-choice, .promotion-choice"))
                            : Boolean(document.querySelector(".promotion-window, .promotion-menu"));
                        const pzSnapLocked = Boolean(state._pzAttemptedMove && state._pzAttemptedMove.fen === clean && (nowMs - state._pzAttemptedMove.at) < 2500);
                        const isTrainingRoute = isLichessTrainingNoEnginePage();
                        const waitingForSetup = Boolean(
                            isCgSite() &&
                            !document.querySelector(".puzzle__feedback.play") &&
                            (!_cgCache.pzLastMoverColor || _cgCache.pzLastMoverColor === ((state.playingAs === 2) ? "b" : "w")) &&
                            !getLichessPuzzleSolutionObj(clean) &&
                            (isTrainingRoute || (state._pzOpenedAt && (nowMs - state._pzOpenedAt) < 1200))
                        );
                        if (isPzStopRatingReached()) {
                            if (state._autoMoveTimerId) {
                                clearTimeout(state._autoMoveTimerId);
                                state._autoMoveTimerId = null;
                            }
                            state.isThinking = false;
                            state.currentBestMove = null;
                            state.pendingManualMove = false;
                            Visuals.removeByType('bestmove');
                            Visuals.removeByType('analysis');
                            PV.clear();
                        } else {
                            if (
                                isAutoRunOn() && isTurn && !waitingForSetup &&
                                !state.isThinking && !state.isLocalSearching && !state.engineLoadingInProgress &&
                                !state.currentBestMove && !pzFailOpen && !pzSnapLocked &&
                                nowMs >= (state._pzMoveLockUntil || 0) && nowMs >= (state._pzSettleUntil || 0) &&
                                clean === state.lastSanitizedBoardFEN &&
                                (nowMs - (state._pzLastAnalyzeAt || 0)) > 1500
                            ) {
                                state.lastSanitizedBoardFEN = "";
                            }
                            if (isAutoRunOn() && isTurn && !waitingForSetup && nowMs >= (state._pzMoveLockUntil || 0) && nowMs >= (state._pzSettleUntil || 0) && clean !== state.lastSanitizedBoardFEN) {
                                analyze(getActiveDepth());
                            }
                            if (state._playMoveInFlight && (nowMs - state._playMoveInFlight) > 2500) {
                                state._playMoveInFlight = 0;
                            }
                            if (
                                isAutoMoveOn() && isTurn && !waitingForSetup && !state.isThinking && !state._playMoveInFlight &&
                                state.currentBestMove && state.lastSentFEN &&
                                clean.split(" ")[0] === state.lastSentFEN.split(" ")[0] &&
                                nowMs >= (state._pzMoveLockUntil || 0) && nowMs >= (state._pzSettleUntil || 0) &&
                                nowMs >= (state.moveTargetTime || 0)
                            ) {
                                playMove(state.currentBestMove);
                            }
                        }
                    } else if (isCg) {
                        const isNewCgGame = Boolean(!state.lastSeenFEN || (state._cgTimelineStartFen && _cgCache.startFen !== state._cgTimelineStartFen));
                        const isTakeback = Boolean(!isNewCgGame && state._cgLastLatestPly && _cgCache.latestPly < state._cgLastLatestPly);
                        state._cgTimelineStartFen = _cgCache.startFen;
                        state._cgLastLatestPly = _cgCache.latestPly;
                        state.isBrowsingHistory = (_cgCache.viewedPly < _cgCache.latestPly);

                        if (isNewCgGame) {
                            resetForNewGameState(clean, nowMs);
                            if (Array.isArray(_cgCache.timeline) && _cgCache.timeline.length > 1) {
                                state.posVisitCounts = {};
                                for (const entry of _cgCache.timeline) {
                                    if (!entry?.fen) continue;
                                    const bStr = fenToBoard64(entry.fen)?.join("");
                                    const sStr = entry.fen.split(" ")[1] || "w";
                                    if (bStr) {
                                        const k = `${bStr}|${sStr}`;
                                        state.posVisitCounts[k] = (state.posVisitCounts[k] || 0) + 1;
                                    }
                                }
                            }
                            if (clean.startsWith("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR")) {
                                state.uciHistory = _cgCache.timeline.slice(1).map(x => x.mvInfo?.uci).filter(Boolean);
                                state.uciHistoryValid = (state.uciHistory.length === _cgCache.timeline.length - 1);
                            } else {
                                state.uciHistoryValid = false;
                            }
                            state.lastSeenFEN = clean;
                            if (!isPz && typeof GameHistory !== "undefined") {
                                GameHistory.startGame(clean, game, _cgCache.startFen, _cgCache.timeline);
                                if (isLiveGameActive() && (_cgCache.timeline?.length || 0) <= 2 && typeof SoundMods !== "undefined") SoundMods.play("start");
                            }
                            const entry = _cgCache.viewedPly >= 1 ? _cgCache.timeline[_cgCache.viewedPly] : null;
                            syncGradingToViewedState(clean, entry);
                        } else if (clean !== state.lastSeenFEN || isTakeback) {
                            const prevFen = state.lastSeenFEN;
                            const mvInfo = detectMoveBetweenFens(prevFen, clean);
                            sfDbg("CG_TRANSITION", {
                                from: prevFen.split(" ")[0],
                                to: clean.split(" ")[0],
                                mv: mvInfo?.uci || null,
                                isTakeback,
                                isBrowsing: state.isBrowsingHistory,
                                viewedPly: _cgCache.viewedPly,
                                latestPly: _cgCache.latestPly,
                                playingAs: state.playingAs,
                                turn: _cgCache.turn
                            });
                            state.uciHistory = _cgCache.timeline.slice(1).map(x => x.mvInfo?.uci).filter(Boolean);
                            state.uciHistoryValid = (state.uciHistory.length === _cgCache.timeline.length - 1);
                            const entry = _cgCache.viewedPly >= 1 ? _cgCache.timeline[_cgCache.viewedPly] : null;
                            finishFenTransition(prevFen, clean, mvInfo, !state.isBrowsingHistory && !isTakeback, game, nowMs, entry);
                        }
                    } else {
                        const isWcNow = isWcSite();
                        let ccInfo;
                        if (isWcNow && game?._isWcProxy) {
                            const wcSnap = require("chess/worldchess-adapter.js")._wcCache;
                            ccInfo = { count: wcSnap?.latestPly || 0, domBrowsing: Boolean(wcSnap?.isBrowsing) };
                        } else {
                            const needDomPoll = Boolean(clean !== state.lastSeenFEN || !state._lastCcDomAt || (nowMs - state._lastCcDomAt) >= 200);
                            if (needDomPoll) {
                                state._lastCcDomAt = nowMs;
                                state._cachedCcInfo = getCcDomMoveInfo();
                            }
                            ccInfo = state._cachedCcInfo || { count: 0, domBrowsing: null };
                        }

                        const domMoveCount = ccInfo.count;
                        const isStartFen = clean.startsWith("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR");
                        let foundIdx = -1;
                        for (let i = state.ccTimeline.length - 1; i >= 0; i--) {
                            if (state.ccTimeline[i].fen === clean) { foundIdx = i; break; }
                        }
                        if (foundIdx === -1) {
                            const cleanKey = clean.split(" ").slice(0, 2).join(" ");
                            for (let i = state.ccTimeline.length - 1; i >= 0; i--) {
                                if (state.ccTimeline[i].fen.split(" ").slice(0, 2).join(" ") === cleanKey) { foundIdx = i; break; }
                            }
                        }
                        const ccOverEl = isWcNow ? null : document.querySelector('.game-result-component, .game-over-modal-content, .game-over-modal-shell-content, .game-over-modal-shell-container, [class*="game-over-modal"], .daily-game-footer-game-over');
                        const ccOverNow = isWcNow ? Boolean(game?.isGameOver?.()) : Boolean(game?.isGameOver?.() || isVisibleDomEl(ccOverEl));
                        const ccExitedGameOver = Boolean(state._ccWasGameOver && !ccOverNow);
                        const ccBoardSwapped = Boolean(state._ccBoardRef && state.board && state.board !== state._ccBoardRef);
                        state._ccWasGameOver = ccOverNow;
                        state._ccBoardRef = state.board;

                        const currParts = clean.split(" ");
                        const currPly = ((parseInt(currParts[4]?.includes("+") ? currParts[6] : currParts[5], 10) || 1) - 1) * 2 + (currParts[1] === "b" ? 1 : 0);
                        const liveViewFlag = typeof game?.isViewingLive === "function" ? game.isViewingLive() : null;
                        const isNewCcGame = Boolean(
                            !state.lastSeenFEN ||
                            !state.ccTimeline.length ||
                            ccExitedGameOver ||
                            ccBoardSwapped ||
                            (isStartFen && foundIdx === -1 && state.ccTimeline.length > 1 && ccInfo.domBrowsing !== true) ||
                            (isStartFen && foundIdx === 0 && state.ccTimeline.length > 1 && domMoveCount === 0 && currPly <= 1 && ccInfo.domBrowsing !== true) ||
                            (!game?._isCcVarProxy && currPly <= 1 && state.ccTimeline.length > 3 && domMoveCount <= 1 && ccInfo.domBrowsing !== true)
                        );

                        if (isNewCcGame) {
                            const isStartSnapBack = Boolean(
                                !ccExitedGameOver &&
                                !ccBoardSwapped &&
                                isStartFen &&
                                state._attemptedStartPosMove &&
                                state._startPosPlayAt &&
                                (nowMs - state._startPosPlayAt) < 2200 &&
                                state.ccTimeline.length <= 2 &&
                                domMoveCount === 0
                            );
                            if (isStartSnapBack) {
                                state.isThinking = false;
                                state.currentBestMove = null;
                                state.pendingManualMove = false;
                                state.ccTimeline = [{ fen: clean, prevFen: null, mvInfo: null }];
                                state.ccActiveIdx = 0;
                                state.isBrowsingHistory = false;
                                state.lastSeenFEN = clean;
                                state.lastSanitizedBoardFEN = "";
                            } else {
                                resetForNewGameState(clean, nowMs);
                                state.ccTimeline = [{ fen: clean, prevFen: null, mvInfo: null }];
                                state.ccActiveIdx = 0;
                                state.isBrowsingHistory = false;
                                state.lastSeenFEN = clean;
                                if (!isPz && typeof GameHistory !== "undefined") {
                                    GameHistory.startGame(clean, game, clean, null);
                                    if (isLiveGameActive() && typeof SoundMods !== "undefined") SoundMods.play("start");
                                }
                                syncGradingToViewedState(clean, null);
                            }
                        } else if (clean !== state.lastSeenFEN) {
                            const prevFen = state.lastSeenFEN;
                            const isBughousePocketOnly = Boolean(
                                isFairyVarNow &&
                                prevFen &&
                                stripFenPocket(prevFen) === stripFenPocket(clean) &&
                                (prevFen.split(" ")[1] || "w") === (clean.split(" ")[1] || "w") &&
                                prevFen.split(" ")[0] !== clean.split(" ")[0]
                            );
                            if (isBughousePocketOnly) {
                                const myTurnSide = clean.split(" ")[1] || "w";
                                const isStallActive = /^(?:BUG-(?:FLAG|SIT|WAIT|NOFEED)|HM-SIT)\*?$/.test(state.lastTelemetryTag || "");
                                const grewOwnPocket = countSidePocket(clean, myTurnSide) > countSidePocket(prevFen, myTurnSide);
                                const canWakeLongStall = Boolean(
                                    isStallActive && grewOwnPocket &&
                                    !state.isThinking && !state.isLocalSearching && !state._playMoveInFlight &&
                                    state.currentBestMove && (state.moveTargetTime || 0) > nowMs + 2500
                                );
                                state.lastSeenFEN = clean;
                                if (state.ccTimeline[state.ccActiveIdx]) {
                                    state.ccTimeline[state.ccActiveIdx].fen = clean;
                                }
                                if (canWakeLongStall) {
                                    if (state._autoMoveTimerId) { clearTimeout(state._autoMoveTimerId); state._autoMoveTimerId = null; }
                                    state.currentBestMove = null;
                                    state.lastSanitizedBoardFEN = "";
                                } else if (state.isThinking || state.isLocalSearching || state.currentBestMove || state._playMoveInFlight || state._autoMoveTimerId) {
                                    state.lastSanitizedBoardFEN = clean;
                                }
                            } else {
                            const mvInfo = detectMoveBetweenFens(prevFen, clean);
                            const prevParts = prevFen.split(" ");
                            const prevPly = ((parseInt(prevParts[4]?.includes("+") ? prevParts[6] : prevParts[5], 10) || 1) - 1) * 2 + (prevParts[1] === "b" ? 1 : 0);
                            // A live threefold/twofold repetition matches an earlier board+turn in ccTimeline
                            // even though the game moved forward. Never treat it as history browsing or truncate history.
                            const isForwardLiveRepeat = Boolean(
                                ccInfo.domBrowsing !== true &&
                                liveViewFlag !== false &&
                                (
                                    currPly > prevPly ||
                                    (liveViewFlag === true && currPly === prevPly) ||
                                    (domMoveCount > state.ccTimeline.length && currPly >= prevPly)
                                )
                            );

                            if (foundIdx !== -1 && !isForwardLiveRepeat) {
                                state.ccActiveIdx = foundIdx;
                                if (ccInfo.domBrowsing === false) {
                                    state.ccTimeline = state.ccTimeline.slice(0, foundIdx + 1);
                                    state.isBrowsingHistory = false;
                                } else if (ccInfo.domBrowsing === true) {
                                    state.isBrowsingHistory = true;
                                } else {
                                    state.isBrowsingHistory = (foundIdx < state.ccTimeline.length - 1);
                                }
                            } else if (!game?._isCcVarProxy && currPly < prevPly) {
                                const fwdMv = detectMoveBetweenFens(clean, state.ccTimeline[0].fen);
                                if (fwdMv.singleHalfMove && fwdMv.uci) {
                                    state.ccTimeline[0].prevFen = clean;
                                    state.ccTimeline[0].mvInfo = fwdMv;
                                }
                                state.ccTimeline.unshift({ fen: clean, prevFen: null, mvInfo: null });
                                state.ccActiveIdx = 0;
                                state.isBrowsingHistory = ccInfo.domBrowsing !== false && (state.ccTimeline.length > 1);
                            } else if (mvInfo.singleHalfMove && mvInfo.uci) {
                                if (state.ccActiveIdx < state.ccTimeline.length - 1) {
                                    state.ccTimeline = state.ccTimeline.slice(0, state.ccActiveIdx + 1);
                                }
                                state.ccTimeline.push({ fen: clean, prevFen, mvInfo });
                                state.ccActiveIdx = state.ccTimeline.length - 1;
                                state.isBrowsingHistory = (ccInfo.domBrowsing === true);
                            } else {
                                state.ccTimeline.push({ fen: clean, prevFen: null, mvInfo: null });
                                state.ccActiveIdx = state.ccTimeline.length - 1;
                                state.isBrowsingHistory = (ccInfo.domBrowsing === true);
                            }

                            if (!state.isBrowsingHistory) {
                                if (state.uciHistoryValid && mvInfo.singleHalfMove && mvInfo.uci) {
                                    state.uciHistory.push(mvInfo.uci);
                                } else {
                                    state.uciHistoryValid = false;
                                }
                            }
                            const entry = state.ccActiveIdx >= 1 ? state.ccTimeline[state.ccActiveIdx] : null;
                            finishFenTransition(prevFen, clean, mvInfo, !state.isBrowsingHistory, game, nowMs, entry);
                            }
                        } else if ((ccInfo.domBrowsing === false || (ccInfo.domBrowsing === null && liveViewFlag === true && state.ccActiveIdx >= state.ccTimeline.length - 1)) && state.isBrowsingHistory) {
                            state.isBrowsingHistory = false;
                        } else if (ccInfo.domBrowsing === true && !state.isBrowsingHistory) {
                            state.isBrowsingHistory = true;
                        }
                    }

                    if (!isPz) {
                        if (!prevBrowsingHistory && state.isBrowsingHistory) {
                            state._moveExecSeq = (state._moveExecSeq || 0) + 1;
                            if (state._autoMoveTimerId) { clearTimeout(state._autoMoveTimerId); state._autoMoveTimerId = null; }
                            state._playMoveInFlight = 0;
                            state.isThinking = false;
                            state.currentBestMove = null;
                            state.lastSanitizedBoardFEN = "";
                            SimCursor.abortAttempt();
                            cancelHoverMove();
                            cancelOppTurnPrecompute();
                            SimCursor._moveGen = (SimCursor._moveGen || 0) + 1;
                            SimCursor.active = false;
                            SimCursor.setDragging(false);
                            Visuals.removeByType('bestmove');
                            Visuals.removeByType('analysis');
                            PV.clear();
                            MultiBest.clear();
                        } else if (prevBrowsingHistory && !state.isBrowsingHistory) {
                            if (state._autoMoveTimerId) { clearTimeout(state._autoMoveTimerId); state._autoMoveTimerId = null; }
                            state.lastSanitizedBoardFEN = "";
                            state.currentBestMove = null;
                            state._attemptedStartPosMove = false;
                            state._playMoveInFlight = 0;
                            state._turnIdleSince = 0;
                            state.isThinking = false;
                            if (isCg && state.board) deselectBoardSelection(state.board);
                        }
                        if (!isFairyVarNow) {
                            if (settings.openingBook || (settings.moveGrading && !isSilentOn())) {
                                OpeningBook.ensureLoaded();
                            }
                            if ((settings.moveGrading && (!isSilentOn() || settings.blunderGuard)) || settings.autoSkill) {
                                if (state.graderReady && !state.graderSearching && state.graderQueue.length) pumpGraderQueue();
                            }
                        }
                        if (state.searchTrace?.stopSent && !state.searchTrace.stopSentAt) {
                            state.searchTrace.stopSentAt = nowMs;
                        }
                        if (state.isLocalSearching && state._searchCapDeadline && nowMs >= state._searchCapDeadline && state.localEngine && state.searchTrace && !state.searchTrace.stopSent) {
                            if (state._searchCapTimer) { clearTimeout(state._searchCapTimer); state._searchCapTimer = null; }
                            state._searchCapDeadline = 0;
                            state.searchTrace.stopSent = true;
                            state.searchTrace.stopSentAt = nowMs;
                            try { state.localEngine.postMessage("stop"); } catch (_) {}
                        }

                        const nowInGame = isActiveGameInProgress();
                        if (state._wasInActiveGame && (!nowInGame || !isSimMouseOn())) {
                            SimCursor.cancelIdle();
                            state._siteMouseDown = false;
                        }
                        state._wasInActiveGame = nowInGame;
                        if (!isSimMouseOn()) {
                            SimCursor.hide();
                        }
                        if (state._hoverState && (!nowInGame || !isSimMouseOn() || state.isBrowsingHistory)) {
                            cancelHoverMove();
                        }
                        if (nowInGame && isSimMouseOn() && !document.hidden && !state._uiDragging && !state._panelResizeActive) SimCursor.ensureIdle();
                        if (state._hoverState && (
                            document.hidden ||
                            state.searchTrace?.isScramble ||
                            (state._hoverState.phase === "moving" && (nowMs - (state._hoverState.startedAt || nowMs)) > 2400) ||
                            (state._hoverState.phase === "cancelling" && (nowMs - (state._hoverState.cancelStartedAt || state._hoverState.startedAt || nowMs)) > 1500) ||
                            (state._hoverState.phase === "verifying" && (nowMs - (state._hoverState.verifyStartedAt || state._hoverState.startedAt || nowMs)) > 6000) ||
                            (nowMs - (state._hoverState.startedAt || nowMs)) > 12000
                        )) {
                            cancelHoverMove({ smooth: false });
                        }
                        if (state._hoverDropScheduled && state._hoverDropScheduledAt && (nowMs - state._hoverDropScheduledAt) > 900) {
                            state._hoverDropScheduled = false;
                            state._hoverDropScheduledAt = 0;
                            cancelHoverMove();
                        }
                        if (state._premoveState && (document.hidden || (nowMs - (state._premoveState.startedAt || nowMs)) > (state.searchTrace?.isScramble ? 550 : 2000))) {
                            cancelOppTurnPrecompute();
                            if (document.hidden) state._precomputeScheduledFen = "";
                        }
                        if (state._premovePending && (nowMs - (state._premovePending.at || 0)) > 1200) {
                            clearPendingPremove();
                        }
                        if (SimCursor._attempt && (document.hidden || (nowMs - (SimCursor._attempt.startedAt || nowMs)) > 2600)) {
                            SimCursor.abortAttempt();
                        }
                        if (document.hidden) {
                            if (state._siteMouseDown) state._siteMouseDown = false;
                            if (SimCursor._activeMark) SimCursor.abortMarkings();
                            if (RT.syntheticRightDrag) RT.syntheticRightDrag = false;
                            if (state._precomputeLocalJob || state._maiaPrecomputeReq || state._precomputeCloudReq) {
                                cancelOppTurnPrecompute();
                            }
                        }
                        if (SimCursor.active && (document.hidden || (SimCursor._activeSince && (nowMs - SimCursor._activeSince) > 3500))) {
                            SimCursor.active = false;
                            SimCursor.setDragging(false);
                        }
                        if (state._playMoveInFlight && (nowMs - state._playMoveInFlight) > (document.hidden ? 1500 : (state.searchTrace?.isScramble ? 600 : 2200))) {
                            state._playMoveInFlight = 0;
                            state.lastSanitizedBoardFEN = "";
                        }
                        if (state._pendingFenceToken && state._pendingFenceAt && (nowMs - state._pendingFenceAt) > (state.searchTrace?.isScramble ? 300 : 1500)) {
                            state._pendingFenceToken = 0;
                            state._pendingFenceAt = 0;
                            state._pendingLocalDispatch = null;
                            state.isLocalSearching = false;
                            state.isThinking = false;
                            state.lastSanitizedBoardFEN = "";
                        }
                        const localErrCloudFallbackLoop = Boolean(
                            !isFairyVarNow &&
                            settings.engineMode === "local" &&
                            state.engineStatus === "error" &&
                            !state.engineLoadingInProgress
                        );
                        const localCloudFallbackLoop = Boolean(
                            !isFairyVarNow &&
                            settings.engineMode === "local" &&
                            (!state.localEngine || state.engineStatus !== "ready") &&
                            (isIosDevice() || localErrCloudFallbackLoop)
                        );
                        let maxThinkWatchdogMs = (settings.engineMode === "local" && !localCloudFallbackLoop)
                            ? (state.searchTrace?.isTank ? 32000 : 18000)
                            : 6500;
                        const wdClocks = state.localStartClocks || state._lastValidClocks;
                        if (wdClocks && state.lastSentFEN) {
                            const wdSide = (state.lastSentFEN.split(" ")[1] || "w");
                            const wdMyMs = wdSide === "w" ? wdClocks.wMs : wdClocks.bMs;
                            if (wdMyMs <= 35000) {
                                maxThinkWatchdogMs = Math.min(maxThinkWatchdogMs, Math.max(1500, Math.round(wdMyMs * 0.25)));
                            }
                        }
                        const stopStalled = Boolean(
                            settings.engineMode === "local" &&
                            state.isThinking &&
                            state.engineStatus === "ready" &&
                            state.searchTrace?.stopSent &&
                            state.searchTrace?.stopSentAt &&
                            (nowMs - state.searchTrace.stopSentAt) > (state.searchTrace?.isScramble ? 1500 : 2000)
                        );
                        const localDownloadingNow = Boolean(settings.engineMode === "local" && (state.engineStatus === "loading" || state.engineLoadingInProgress));
                        if (state.isThinking && !localDownloadingNow && (stopStalled || (nowMs - (state.analysisStartTime || nowMs)) > maxThinkWatchdogMs)) {
                            const maiaStalled = Boolean(state._maiaReqId != null);
                            const hmStalled = Boolean(state._hmReqId != null);
                            if (stopStalled || (maiaStalled && (state._maiaTimeoutCount || 0) >= 1) || (hmStalled && (state._hmTimeoutCount || 0) >= 1)) {
                                state._maiaReqId = null;
                                state._maiaSentFen = null;
                                state._maiaTimeoutCount = 0;
                                state._hmReqId = null;
                                state._hmSentFen = null;
                                state._hmTimeoutCount = 0;
                                recoverLocalEngineCrash(stopStalled ? "Engine search stalled" : (hmStalled ? "Hivemind inference stalled" : "Maia-3 inference stalled"));
                            } else {
                                if (maiaStalled) {
                                    state._maiaTimeoutCount = (state._maiaTimeoutCount || 0) + 1;
                                    state._maiaReqId = null;
                                    state._maiaSentFen = null;
                                }
                                if (hmStalled) {
                                    state._hmTimeoutCount = (state._hmTimeoutCount || 0) + 1;
                                    state._hmReqId = null;
                                    state._hmSentFen = null;
                                }
                                if (state.currentCloudRequest) {
                                    try { state.currentCloudRequest.abort(); } catch (_) {}
                                    state.currentCloudRequest = null;
                                }
                                if (state.isLocalSearching && state.localEngine) {
                                    try { state.localEngine.postMessage("stop"); } catch (_) {}
                                }
                                state.isThinking = false;
                                state.isLocalSearching = false;
                                state._pendingFenceToken = 0;
                                state._pendingFenceAt = 0;
                                state._fenceReadyPending = 0;
                                state._pendingLocalDispatch = null;
                                state.lastSanitizedBoardFEN = "";
                            }
                        }
                        if (!isSilentOn()) DefenseVisual.update(clean);
                        const isTurn = isUserTurn(game);
                        if (isTurn && isLiveGameActive() && typeof SoundMods !== "undefined" && settings.smPack !== "off" && settings.smEvtLowTime && !state._lowClockSoundPlayed) {
                            const lc = readRawClocks(game);
                            if (lc && ((state.playingAs === 2) ? lc.bMs : lc.wMs) <= getScrambleConfig().threshMs) {
                                state._lowClockSoundPlayed = true;
                                SoundMods.play("lowTime");
                            }
                        } else if (!isTurn) {
                            state._lowClockSoundPlayed = false;
                        }
                        const pmBusyNow = Boolean(state._premoveState || state._premovePending || state._premovePlaced || (state._premoveGraceUntil || 0) > nowMs || hasActivePremove(getActiveBoardEl()));
                        if (SimCursor._activeMark) {
                            const mkObj = SimCursor._activeMark;
                            const readyToPlayNow = Boolean(isTurn && state.currentBestMove && nowMs >= (state.moveTargetTime || 0) - 140);
                            const ourMarkExpired = Boolean(!mkObj.allowDuringOpp && (!isTurn || readyToPlayNow));
                            const oppMarkCutByMove = Boolean(mkObj.allowDuringOpp && (state._playMoveInFlight || readyToPlayNow));
                            if (document.hidden || !isSimMouseOn() || !settings.simThinkMarkings || state.isBrowsingHistory || state._panelResizeActive || pmBusyNow || ourMarkExpired || oppMarkCutByMove) {
                                SimCursor.abortMarkings();
                            }
                        }
                        if (!isTurn || nowMs >= (state._premoveGraceUntil || 0)) {
                            state._premoveGraceUntil = 0;
                        }
                        if (SimCursor._attempt && (!isSimMouseOn() || !isTurn || state.isBrowsingHistory || nowMs >= (state.moveTargetTime || 0))) {
                            SimCursor.abortAttempt();
                        }
                        if (!isFairyVarNow) {
                            if (
                                isSimMouseOn() && !document.hidden && !state._uiDragging && !state._panelResizeActive &&
                                isTurn && !state.isBrowsingHistory && !state.isThinking && !state._hoverState &&
                                !SimCursor.active && !SimCursor.dragging && !SimCursor._attempt && !SimCursor._activeMark &&
                                state.currentBestMove && state.lastSentFEN &&
                                clean.split(" ")[0] === state.lastSentFEN.split(" ")[0]
                            ) {
                                const remPre = (state.moveTargetTime || 0) - nowMs;
                                const wantRepeatMark = settings.simThinkMarkings && remPre > 650 && nowMs >= (SimCursor._nextMarkAt || 0);
                                if (settings.simThinkMarkings && !pmBusyNow && remPre > 260 && (state._markedThinkFen !== state.lastSentFEN || wantRepeatMark)) {
                                    state._markedThinkFen = state.lastSentFEN;
                                    SimCursor.drawThinkMarking(state.currentBestMove, state.lastCandidates, remPre);
                                } else if (remPre >= 950 && !SimCursor._activeMark && SimCursor._attemptFen !== state.lastSentFEN) {
                                    SimCursor._attemptFen = state.lastSentFEN;
                                    SimCursor.startAttemptMove(state.currentBestMove, state.lastCandidates, state.currentPV, remPre, state.lastSentFEN);
                                } else if (remPre > 260 && remPre < 1350 && !SimCursor._attempt && !SimCursor._activeMark && SimCursor._preAimedFen !== state.lastSentFEN) {
                                    SimCursor._preAimedFen = state.lastSentFEN;
                                    SimCursor.preAim(state.currentBestMove, state.lastCandidates, remPre, state.lastSentFEN);
                                }
                            } else if (
                                isTurn && state.isThinking && !state.isBrowsingHistory && isLiveGameActive() && isSimMouseOn() && !document.hidden &&
                                !state._uiDragging && !state._panelResizeActive && !state._hoverState && !state._premoveState &&
                                !SimCursor.active && !SimCursor.dragging && !SimCursor._attempt && !SimCursor._activeMark &&
                                settings.simThinkMarkings && nowMs >= (SimCursor._nextOppMarkAt || 0)
                            ) {
                                SimCursor.drawOppThinkMarking(clean);
                            }
                            if (
                                !isTurn && !state.isBrowsingHistory && isLiveGameActive() && isSimMouseOn() && !document.hidden && !state._uiDragging && !state._panelResizeActive &&
                                !state._hoverState && !pmBusyNow && !SimCursor.active && !SimCursor.dragging && !SimCursor._attempt && !SimCursor._activeMark
                            ) {
                                if (settings.simThinkMarkings && nowMs >= (SimCursor._nextOppMarkAt || 0)) {
                                    SimCursor.drawOppThinkMarking(clean);
                                } else if (settings.simCuriosity && Math.random() < 0.012) {
                                    SimCursor.runCuriosityHover();
                                }
                            }
                        }
                        if (!isFairyVarNow) {
                            checkAutoAbortLowGames(game, clean);
                            checkAutoDraw(clean);
                        }
                        if (state._hoverState && isTurn && !state.isBrowsingHistory && state._hoverState.phase !== "cancelling") {
                            const hs = state._hoverState;
                            const boardKey = clean.split(" ")[0];
                            const matchesExpected = Boolean(hs.readyToDrop || hs.isUnconditional || (hs.expectedNextFens && hs.expectedNextFens.has(boardKey)));
                            let hoverLegal = false;
                            if (detectActiveVariant(game).isStandard) {
                                try { hoverLegal = Boolean(new ChessMini(clean).moveUCI(hs.move)); } catch (_) {}
                            }
                            if (!hoverLegal) {
                                cancelHoverMove({ smooth: true });
                            } else if (matchesExpected) {
                                acceptHoverMove(hs, clean);
                            } else if (hs.phase !== "verifying") {
                                hs.phase = "verifying";
                                hs.verifyStartedAt = nowMs;
                                hs.readyToDrop = false;
                            } else if (!state.isThinking && state.currentBestMove && state.lastSentFEN && state.lastSentFEN.split(" ")[0] === boardKey) {
                                if (state.currentBestMove.slice(0, 4) === hs.move.slice(0, 4)) {
                                    acceptHoverMove(hs, clean);
                                } else {
                                    cancelHoverMove({ smooth: true });
                                }
                            }
                        }
                        const pmGraceActive = nowMs < (state._premoveGraceUntil || 0);
                        const activePmOnBoard = pmGraceActive && hasActivePremove(getActiveBoardEl());
                        const startPosLocked = Boolean(isStartPosFen(clean) && state._attemptedStartPosMove && state._startPosPlayAt && (nowMs - state._startPosPlayAt) < 2200);
                        const checkBoardReady = () => isCg
                            ? Boolean(state.board && (state.board.querySelector("piece") || document.querySelector(".round__app__board cg-board piece")) && state.board.getBoundingClientRect().width > 0)
                            : Boolean(state.board && state.board.getBoundingClientRect().width > 0);

                        if (state._wsMovePending) {
                            const wp = state._wsMovePending;
                            const boardKeyNow = stripFenPocket(clean);
                            if (!isTurn || state.isBrowsingHistory || isPremoveBlockingTurn() || !wp.preFen || boardKeyNow !== stripFenPocket(wp.preFen)) {
                                state._wsMovePending = null;
                            } else if ((nowMs - wp.at) >= 650) {
                                state._wsMovePending = null;
                                playCgDomClickMove(wp.uci, false);
                            }
                        }
                        if (state._ccMovePending) {
                            const cp = state._ccMovePending;
                            const boardKeyNow = stripFenPocket(clean);
                            const retryWait = cp.confirmed ? 1200 : (cp.isVar ? 550 : 420);
                            if (!isTurn || state.isBrowsingHistory || isPremoveBlockingTurn() || !cp.preFen || boardKeyNow !== stripFenPocket(cp.preFen)) {
                                state._ccMovePending = null;
                            } else if (!state._playMoveInFlight && (nowMs - cp.at) >= retryWait) {
                                state._ccMovePending = null;
                                if (PromoVisual.findContainers().length > 0) {
                                    if (cp.uci.length > 4) watchCcPromoChoice(cp.uci);
                                    else dismissStaleCcPromo();
                                } else if (cp.isVar || cp.isWc || game?._isCcVarProxy || game?._isWcProxy) {
                                    const useDragRetry = Boolean((cp.isWc || game?._isWcProxy) && !cp.tryClickFallback);
                                    playCcVarDomClickMove(cp.uci, game?.getBoardEl?.() || state.board, "", true, useDragRetry);
                                } else {
                                    playCcDomClickMove(cp.uci, cp.preFen);
                                }
                            }
                        }
                        if (
                            isTurn && !state.isBrowsingHistory && !pmGraceActive && !activePmOnBoard && !startPosLocked && !state._hoverState && !state._playMoveInFlight && !state.isThinking &&
                            state.currentBestMove && (!state.lastSentFEN || stripFenPocket(clean) !== stripFenPocket(state.lastSentFEN))
                        ) {
                            state.currentBestMove = null;
                            state.lastSanitizedBoardFEN = "";
                        }
                        const rawBgPausedHere = Boolean(state._blunderGuardPausedFen && clean && state._blunderGuardPausedFen.split(" ")[0] === clean.split(" ")[0]);
                        let bgPausedHere = rawBgPausedHere;
                        if (rawBgPausedHere && isTurn && !state.isBrowsingHistory && isAutoMoveOn() && !state._playMoveInFlight) {
                            const lateSafe = findSafeUnguardedMove(clean, "");
                            if (lateSafe?.move) {
                                state._blunderGuardPausedFen = "";
                                bgPausedHere = false;
                                state.currentBestMove = lateSafe.move;
                                state.hudMove = lateSafe.move;
                                state.currentPV = lateSafe.pvObj?.pv ? lateSafe.pvObj.pv.split(" ") : (Array.isArray(lateSafe.pvObj?.continuationArr) && lateSafe.pvObj.continuationArr.length ? lateSafe.pvObj.continuationArr.slice() : [lateSafe.move]);
                                if (!isSilentOn()) {
                                    Visuals.add(lateSafe.move, "bestmove");
                                    PV.update(state.currentPV);
                                    PromoVisual.draw();
                                }
                                state.lastSentFEN = clean;
                                state.lastSanitizedBoardFEN = clean;
                                state.moveTargetTime = nowMs;
                            }
                        }
                        if (
                            isTurn && !state.isBrowsingHistory && isAutoRunOn() && !bgPausedHere && !state._varUnsupportedClearedKey && !pmGraceActive && !activePmOnBoard && !startPosLocked && !state._hoverState &&
                            !state._playMoveInFlight && !state._wsMovePending && !state._ccMovePending && !state.isThinking && !state.currentBestMove &&
                            nowMs >= (state._cloudRetryAt || 0) &&
                            (nowMs - (state._lastPlayMoveAt || 0)) >= (state.searchTrace?.isScramble ? 90 : 1500) &&
                            clean === state.lastSanitizedBoardFEN &&
                            !((settings.engineMode === "local" || isFairyVarNow) && (state.engineLoadingInProgress || state.engineStatus === "loading" || (state.engineStatus === "error" && !localErrCloudFallbackLoop)))
                        ) {
                            if (!state._turnIdleSince) state._turnIdleSince = nowMs;
                            const idleLim = state.searchTrace?.isScramble ? 70 : (document.hidden ? 200 : 950);
                            if ((nowMs - state._turnIdleSince) >= idleLim) {
                                state._turnIdleSince = 0;
                                if (document.hidden) {
                                    state._siteMouseDown = false;
                                    state._premovePending = null;
                                    state._pendingFenceToken = 0;
                                    state._pendingFenceAt = 0;
                                    state._fenceReadyPending = 0;
                                    state._pendingLocalDispatch = null;
                                    if (state.isLocalSearching && state.localEngine) {
                                        try { state.localEngine.postMessage("stop"); } catch (_) {}
                                        state.isLocalSearching = false;
                                    }
                                }
                                state.lastSanitizedBoardFEN = "";
                            }
                        } else {
                            state._turnIdleSince = 0;
                        }
                        if (isLiveGameActive() && (nowMs - (state.turnStartedAt || nowMs)) > 2000 && (!isTurn || (isAutoMoveOn() && !state.isThinking && nowMs > (state.moveTargetTime || 0) + 500))) {
                            sfDbgThrottle("loop_diag", 1500, isTurn ? "LOOP_TURN_STALL" : "LOOP_NOT_MY_TURN", () => ({
                                isTurn,
                                playingAs: state.playingAs,
                                cgPlayingAs: isCgSite() ? getCgPlayingColor() : null,
                                cgTurn: isCgSite() ? _cgCache.turn : null,
                                cgViewed: _cgCache.viewedPly,
                                cgLatest: _cgCache.latestPly,
                                cgGameOver: isCgSite() ? _cgCache.gameOver : null,
                                browsing: state.isBrowsingHistory,
                                autoRun: settings.autoRun,
                                autoMove: settings.autoMove,
                                simMouse: isSimMouseOn(),
                                isThinking: state.isThinking,
                                isLocalSearching: state.isLocalSearching,
                                engStatus: state.engineStatus,
                                best: state.currentBestMove,
                                pmGrace: pmGraceActive,
                                activePm: activePmOnBoard,
                                startLock: startPosLocked,
                                hoverPhase: state._hoverState?.phase || null,
                                playInFlight: state._playMoveInFlight ? Math.round(nowMs - state._playMoveInFlight) : 0,
                                remTargetMs: Math.round((state.moveTargetTime || 0) - nowMs),
                                simActive: SimCursor.active,
                                simDrag: SimCursor.dragging,
                                attempt: Boolean(SimCursor._attempt),
                                wsReady: _wsState.liveWs?.readyState ?? null,
                                wsAck: _wsState.ack,
                                cleanBoard: clean.split(" ")[0],
                                sentBoard: (state.lastSentFEN || "").split(" ")[0],
                                sanBoard: (state.lastSanitizedBoardFEN || "").split(" ")[0]
                            }));
                        }
                        if (isTurn && state._premovePending) {
                            clearPendingPremove();
                        }
                        if (isTurn || state.isBrowsingHistory || !isLiveGameActive() || !settings.showPremoveSuggestion || isFairyVarNow) {
                            Visuals.clearPremoveHint();
                        }
                        const wantPmAuto = Boolean(isAutoMoveOn() && settings.autoPremove);
                        const wantPmSuggest = Boolean(settings.showPremoveSuggestion && !isSilentOn() && !isOverlayHidden("arrows"));
                        if (
                            !isFairyVarNow && !document.hidden && !isTurn && !state.isBrowsingHistory && isLiveGameActive() && (wantPmAuto || wantPmSuggest) &&
                            !isStartPosFen(clean) && !state._premovePlaced && !state._premovePending && !state._premoveState &&
                            state._pmAttemptedOppFen !== clean && !hasActivePremove(getActiveBoardEl()) &&
                            (state._precomputeScheduledFen !== clean || (state._pmRetryAfter && nowMs >= state._pmRetryAfter))
                        ) {
                            const pmClk = readRawClocks(game);
                            const pmSide = (clean.split(" ")[1] === "w") ? "b" : "w";
                            const pmMyMsNow = pmClk ? (pmSide === "w" ? pmClk.wMs : pmClk.bMs) : 60000;
                            const scrOrFlag = Boolean((settings.scrambleMode && pmClk && pmMyMsNow <= getScrambleConfig().threshMs) || isFlagOppActive(pmClk, pmSide));
                            if (wantPmSuggest || !settings.premoveScrambleOnly || scrOrFlag) {
                                state._pmRetryAfter = 0;
                                scheduleOppTurnPrecompute(clean);
                            }
                        }
                        const hoverVerifying = Boolean(state._hoverState && state._hoverState.phase === "verifying");
                        const activeVarLoop = isFairyVarNow ? detectActiveVariant(game) : null;
                        const manualAnalyzeHere = Boolean(clean && state._manualAnalyzeFen && state._manualAnalyzeFen.split(" ")[0] === clean.split(" ")[0]);
                        const varPreboardOrOver = Boolean(isFairyVarNow && !manualAnalyzeHere && game?._isCcVarProxy && (game.isGameOver?.() || !game.isPlaying?.()));
                        const varUnsupportedNow = Boolean(
                            isFairyVarNow && activeVarLoop && (
                                activeVarLoop.isLobby ||
                                varPreboardOrOver ||
                                activeVarLoop.supported === false ||
                                (state.engineStatus === "ready" && state._availableUciVariants?.size > 0 && !resolveUciVariantName(activeVarLoop, state._availableUciVariants).supported)
                            )
                        );
                        if (varUnsupportedNow) {
                            const blockedKey = varPreboardOrOver ? "preboard_or_over" : (activeVarLoop.key || "lobby");
                            if (state._varUnsupportedClearedKey !== blockedKey) {
                                state._varUnsupportedClearedKey = blockedKey;
                                if (state._autoMoveTimerId) { clearTimeout(state._autoMoveTimerId); state._autoMoveTimerId = null; }
                                if (state.isLocalSearching && state.localEngine) {
                                    try { state.localEngine.postMessage("stop"); } catch (_) {}
                                    state.isLocalSearching = false;
                                }
                                state.isThinking = false;
                                state.currentBestMove = null;
                                Visuals.removeByType('bestmove');
                                Visuals.removeByType('analysis');
                                PV.clear();
                                if (!varPreboardOrOver) EvalBar.destroy();
                                if (!varPreboardOrOver && (activeVarLoop.supported === false || (!activeVarLoop.isLobby && state._availableUciVariants?.size > 0))) {
                                    const safeLbl = escapeHtml(activeVarLoop.label || "Variant");
                                    state.lastMoveResult = formatMoveResult(safeLbl, "Unsupported", "--");
                                    state.lastLiveResult = formatLiveResult("!", { text: "Variant Unsupported", color: "#f85149" }, "", `${safeLbl} is not supported by the active engine.`);
                                }
                            }
                        } else if (state._varUnsupportedClearedKey) {
                            state._varUnsupportedClearedKey = "";
                        }
                        const engBlockedNow = Boolean(varUnsupportedNow || ((settings.engineMode === "local" || isFairyVarNow) && (state.engineLoadingInProgress || state.engineStatus === "loading" || (state.engineStatus === "error" && !localErrCloudFallbackLoop))));
                        if (
                            isFairyVarNow && activeVarLoop?.key === "bughouse" && !document.hidden && !state.isBrowsingHistory &&
                            !state.isThinking && !state.isLocalSearching && !state._precomputeLocalJob && !state._pendingFenceToken &&
                            !state._playMoveInFlight && state.engineStatus === "ready" && state.localEngine &&
                            state._loadedVariantKey === "bughouse" && state._loadedModelId !== "hivemind_bughouse" &&
                            (!isTurn || (Number.isFinite(state.moveTargetTime) && (state.moveTargetTime - nowMs) > 2200)) &&
                            (!state._lastBugB2ProbeAt || (nowMs - state._lastBugB2ProbeAt) >= 900)
                        ) {
                            const pSide = state.playingAs === 2 ? "b" : "w";
                            const pClock = readRawClocks(game, clean);
                            const myMsB2 = pClock ? (pSide === "w" ? pClock.wMs : pClock.bMs) : null;
                            if (!isMobileDevice() && settings.localPerfPreset !== "low" && (myMsB2 === null || myMsB2 > 30000)) {
                                const pNow = readBughousePartnerState(pSide);
                                if (pNow?.board2Fen && pNow.board2EvalSig && state._bugB2Eval?.sig !== pNow.board2EvalSig) {
                                    state._lastBugB2ProbeAt = nowMs;
                                    const b2Sig = pNow.board2EvalSig;
                                    const b2Side = pNow.board2Fen.split(" ")[1] || pNow.partnerColor;
                                    const b2Flip = b2Side !== pNow.partnerColor ? -1 : 1;
                                    let probeSettled = false;
                                    const job = {
                                        cp1: null, cp2: null, mate1: null, pv: null,
                                        resolve: (res) => {
                                            if (probeSettled) return;
                                            probeSettled = true;
                                            clearTimeout(b2Tid);
                                            if (res && (Number.isFinite(res.cp1) || Number.isFinite(res.mate1))) {
                                                const cpPartner = Number.isFinite(res.cp1) ? res.cp1 * b2Flip : null;
                                                const matePartner = Number.isFinite(res.mate1) && res.mate1 !== 0 ? res.mate1 * b2Flip : null;
                                                state._bugB2Eval = { sig: b2Sig, cpPartner, matePartner, bestMove: res.move || null, at: performance.now() };
                                                if (!isSilentOn() && !isOverlayHidden("evalBar")) BughouseTooltip.update(pSide);
                                            }
                                        }
                                    };
                                    const b2Tid = setTimeout(() => {
                                        if (state._precomputeLocalJob === job) {
                                            try { state.localEngine?.postMessage("stop"); } catch (_) {}
                                        }
                                    }, 550);
                                    state._precomputeLocalJob = job;
                                    state.isLocalSearching = true;
                                    try {
                                        state.localEngine.postMessage(`position fen ${pNow.board2Fen}`);
                                        state.localEngine.postMessage("go depth 5 movetime 200");
                                    } catch (_) {
                                        clearTimeout(b2Tid);
                                        state._precomputeLocalJob = null;
                                        state.isLocalSearching = false;
                                    }
                                }
                            }
                        }
                        if (
                            isFairyVarNow && activeVarLoop?.key === "bughouse" && isAutoMoveOn() && isTurn &&
                            !state.isBrowsingHistory && !state.isThinking && !state._hoverState && !state._playMoveInFlight &&
                            state.currentBestMove && Number.isFinite(state.moveTargetTime) && state.moveTargetTime > nowMs + 600 &&
                            /^(?:BUG-(?:FLAG|SIT|WAIT|NOFEED)|HM-SIT)\*?$/.test(state.lastTelemetryTag || "") &&
                            (!state._bugStallCheckAt || (nowMs - state._bugStallCheckAt) >= 400)
                        ) {
                            state._bugStallCheckAt = nowMs;
                            const sSide = clean.split(" ")[1] || "w";
                            const clksNow = readRawClocks(game, clean);
                            const myMsNow = clksNow ? (sSide === "w" ? clksNow.wMs : clksNow.bMs) : null;
                            const pState = readBughousePartnerState(sSide);
                            const pLeadNow = (pState && Number.isFinite(pState.partnerMs) && Number.isFinite(pState.partnerOppMs))
                                ? (pState.partnerMs - pState.partnerOppMs) : null;
                            const pLowNow = Boolean(pState && Number.isFinite(pState.partnerMs) && pState.partnerMs <= 15000 && (pState.partnerOppMs === null || pState.partnerMs < pState.partnerOppMs - 2000));
                            const tagNow = String(state.lastTelemetryTag || "");
                            const pMateKey = pState?.partnerDropMate ? `${clean}|${pState.partnerDropMate.piece}@${pState.partnerDropMate.sq}` : "";
                            const wakeForPartnerMate = Boolean(pMateKey && pState.partnerTurn === "partner" && state._bugMateWokenKey !== pMateKey && state.moveTargetTime > nowMs + 1200 && !state.isLocalSearching);
                            const pTrustNow = Number.isFinite(pState?.partnerTrust) ? pState.partnerTrust : 1.0;
                            const pForcedMateNow = Boolean(pState?.b2Eval && Number.isFinite(pState.b2Eval.matePartner) && pState.b2Eval.matePartner < 0 && Math.abs(pState.b2Eval.matePartner) <= 2);
                            const releaseStall = Boolean(
                                (myMsNow !== null && myMsNow <= 16000) ||
                                !pState ||
                                pLowNow ||
                                pTrustNow < 0.45 ||
                                (tagNow.startsWith("HM-SIT") && (pLeadNow === null || pLeadNow < 2000)) ||
                                (tagNow.startsWith("BUG-SIT") && ((pLeadNow === null || pLeadNow < 2000) || (pState.partnerDanger && pState.partnerNetMat <= -3) || pForcedMateNow)) ||
                                (tagNow.startsWith("BUG-FLAG") && ((pState.partnerOppMs !== null && pState.partnerOppMs > 16000) || (pLeadNow === null || pLeadNow < 4000))) ||
                                ((tagNow.startsWith("BUG-WAIT") || tagNow.startsWith("BUG-NOFEED")) && !pState.partnerDanger && !pState.enemyDropMate)
                            );
                            if (wakeForPartnerMate) {
                                state._bugMateWokenKey = pMateKey;
                                if (state._autoMoveTimerId) { clearTimeout(state._autoMoveTimerId); state._autoMoveTimerId = null; }
                                state.currentBestMove = null;
                                state.lastSanitizedBoardFEN = "";
                                state.lastTelemetryTag = "BUG-MATE!";
                            } else if (releaseStall) {
                                state.moveTargetTime = Math.min(state.moveTargetTime, nowMs + 320);
                                state.calculatedDelay = (Math.max(0, state.moveTargetTime - nowMs) / 1000).toFixed(2);
                                state.lastTelemetryTag = "BUG-REL";
                                triggerAutoMove();
                            }
                        }
                        const needAnalyzeNow = Boolean(!engBlockedNow && !bgPausedHere && !pmGraceActive && !activePmOnBoard && !startPosLocked && isAutoRunOn() && isTurn && !state.isBrowsingHistory && (!state._hoverState || hoverVerifying) && clean !== state.lastSanitizedBoardFEN);
                        const waitForBgGrader = Boolean(
                            !isPz && !isFairyVarNow && isAutoMoveOn() && isTurn && !state.isBrowsingHistory && !state.isThinking && !state._hoverState &&
                            !state._playMoveInFlight && state.currentBestMove && state.lastSentFEN &&
                            stripFenPocket(clean) === stripFenPocket(state.lastSentFEN) &&
                            (!Number.isFinite(state.moveTargetTime) || nowMs >= state.moveTargetTime) &&
                            shouldWaitForBlunderGuardGrader(clean, state.currentBestMove, nowMs, game)
                        );
                        const needPlayNow = Boolean(
                            !varUnsupportedNow && !pmGraceActive && !activePmOnBoard && !startPosLocked && isAutoMoveOn() && isTurn && !state.isBrowsingHistory && !state.isThinking && !state._hoverState &&
                            !state._playMoveInFlight && !waitForBgGrader && state.currentBestMove && state.lastSentFEN &&
                            stripFenPocket(clean) === stripFenPocket(state.lastSentFEN) &&
                            (!Number.isFinite(state.moveTargetTime) || nowMs >= state.moveTargetTime)
                        );
                        const boardReadyForPlay = (needAnalyzeNow || needPlayNow) ? checkBoardReady() : false;
                        if (needAnalyzeNow && boardReadyForPlay) analyze(getActiveDepth());
                        if (needPlayNow && boardReadyForPlay) {
                            if (state._autoMoveTimerId) {
                                clearTimeout(state._autoMoveTimerId);
                                state._autoMoveTimerId = null;
                            }
                            const prevBest = state.currentBestMove;
                            playMove(prevBest);
                            if (state.currentBestMove === prevBest && !state._playMoveInFlight && !state._blunderGuardPausedFen) {
                                state.currentBestMove = null;
                                state.lastSanitizedBoardFEN = "";
                            }
                        }

                        if (typeof GameHistory !== "undefined" && (!state._lastMetaRefreshAt || (nowMs - state._lastMetaRefreshAt) >= 750)) {
                            state._lastMetaRefreshAt = nowMs;
                            GameHistory.refreshActiveMeta(game);
                            const overNow = isCg
                                ? isCgGameOver(getCgDomMoves().hasResult)
                                : (isWcSite()
                                    ? Boolean(game?.isGameOver?.())
                                    : Boolean(game?.isGameOver?.() || document.querySelector('.game-result-component, .game-over-modal-content, .game-over-modal-shell-content, .game-over-modal-shell-container, [class*="game-over-modal"], .daily-game-footer-game-over')));
                            if (overNow) {
                                GameHistory.markGameOver(game, clean);
                                if (!state._endedSoundPlayed && typeof SoundMods !== "undefined") {
                                    state._endedSoundPlayed = true;
                                    SoundMods.play("end");
                                }
                            }
                        }
                    }
                }
            }

            const nowPromo = performance.now();
            if (PromoVisual._lastSig || state.lastRecommendedPromo || !state._lastPromoAt || (nowPromo - state._lastPromoAt) >= 160) {
                state._lastPromoAt = nowPromo;
                PromoVisual.draw();
            }

            if (!state.ui?.panel || !state.shadow) {
                createUI(); syncAllUI();
            } else if (state._shadowMount && !state._shadowMount.isConnected) {
                (document.fullscreenElement || document.webkitFullscreenElement || document.body || document.documentElement)?.appendChild(state._shadowMount);
                applyMenuPosition();
            }

            const nowUi = performance.now();
            const uiInterval = isSilentOn() ? 200 : 100;
            if (!state._lastUiTick || (nowUi - state._lastUiTick) >= uiInterval || state._lastUiThink !== state.isThinking || state._lastUiBest !== state.currentBestMove) {
                state._lastUiTick = nowUi;
                state._lastUiThink = state.isThinking;
                state._lastUiBest = state.currentBestMove;
                updateUI();
            }
        }

        Object.assign(exports, {
            mainLoop
        });
    });

    // --- module: main/input-capture.js ---
    __BC.define("main/input-capture.js", function (module, exports, require) {
        const { state, settings } = require("core/state.js");
        const { isMobileDevice, isPuzzlePage, isSupportedScriptPage, getActiveDepth, isAutoMoveOn, isSimMouseOn, isSilentOn, getMoveKeybind, getActiveGame, isFairyVariantContext } = require("core/config.js");
        const { saveSetting } = require("core/storage.js");
        const { getRawBoardFEN, sanitizeFEN } = require("chess/board-fen.js");
        const { isUiTargetHidden, isOverlayHidden } = require("features/cosmetics-streamer.js");
        const { GameHistory } = require("features/game-history.js");
        const { PieceMods, BoardMods, MouseMods } = require("features/studio-mods.js");
        const { isActiveGameInProgress, isLiveGameActive } = require("visuals/visual-manager.js");
        const { SimCursor } = require("visuals/sim-cursor.js");
        const { GhostBoard } = require("visuals/ghost-board.js");
        const { analyze, isUserTurn } = require("analysis/dispatch.js");
        const { playMove } = require("automation/move-executor.js");
        const { triggerStartupAnimation, closeModalOv, hideModalOvImmediate, applyMenuPosition } = require("ui/theme.js");
        const { updateUI } = require("ui/update-ui.js");

        // --- GLOBAL KEYBIND & PANEL INPUT CAPTURE ---
        const NON_TEXT_INPUT_TYPES = new Set(["checkbox", "radio", "range", "button", "color", "submit", "reset", "file"]);

        function isTextEditableEl(el) {
            if (!el || !el.tagName) return false;
            const tag = el.tagName.toUpperCase();
            if (tag === "TEXTAREA" || tag === "SELECT") return true;
            if (tag === "INPUT") return !NON_TEXT_INPUT_TYPES.has(String(el.type || "text").toLowerCase());
            return Boolean(el.isContentEditable);
        }

        function isTypingInScriptPanel() {
            return isTextEditableEl(state.shadow?.activeElement);
        }

        function matchesKeybindSpec(e, spec) {
            if (!spec || spec === "None") return false;
            const parts = String(spec).split("+").map((p) => p.trim()).filter(Boolean);
            if (!parts.length) return false;
            let wantCtrl = false, wantAlt = false, wantShift = false, wantMeta = false;
            const keyTokens = [];
            for (const p of parts) {
                const low = p.toLowerCase();
                if (low === "ctrl" || low === "control") wantCtrl = true;
                else if (low === "alt" || low === "option") wantAlt = true;
                else if (low === "shift") wantShift = true;
                else if (low === "meta" || low === "cmd" || low === "command") wantMeta = true;
                else keyTokens.push(low);
            }
            const main = keyTokens[keyTokens.length - 1] || "";
            if (!main) return false;
            if (Boolean(e.ctrlKey) !== wantCtrl) return false;
            if (Boolean(e.altKey) !== wantAlt) return false;
            if (Boolean(e.shiftKey) !== wantShift) return false;
            if (Boolean(e.metaKey) !== wantMeta) return false;
            const eKey = (e.key === " " ? "space" : String(e.key || "")).toLowerCase();
            if (eKey === main) return true;
            const eCode = String(e.code || "").toLowerCase();
            if (main.length === 1 && /^[a-z]$/.test(main) && eCode === `key${main}`) return true;
            if (main.length === 1 && /^[0-9]$/.test(main) && eCode === `digit${main}`) return true;
            if (main === "space" && eCode === "space") return true;
            if (eCode && eCode === main) return true;
            return false;
        }

        function isScriptShortcutKey(e) {
            const uiKey = (!settings.uiKeybind || String(settings.uiKeybind).trim() === "") ? "Alt+H" : settings.uiKeybind;
            if (uiKey !== "None" && matchesKeybindSpec(e, uiKey)) return "ui";
            const amk = settings.autoMoveKeybind;
            if (!isPuzzlePage() && !isFairyVariantContext(getActiveGame()) && amk && amk !== "None" && matchesKeybindSpec(e, amk)) return "autoMove";
            const mk = getMoveKeybind();
            if (!isAutoMoveOn() && mk && mk !== "None" && matchesKeybindSpec(e, mk)) return "move";
            return false;
        }

        let _unhideFlashTimer = 0;
        function isMobileUnhideEligible() {
            try {
                if (isMobileDevice()) return true;
                if (window.matchMedia?.("(pointer: coarse)")?.matches) return true;
                if (Number(window.innerWidth) > 0 && window.innerWidth <= 900) return true;
            } catch (_) {}
            return false;
        }

        function flashMobileUnhideSpot(mode = "armed") {
            const el = state.ui?.mobileUnhideSpot;
            if (!el || !isMobileUnhideEligible()) return;
            if (_unhideFlashTimer) { clearTimeout(_unhideFlashTimer); _unhideFlashTimer = 0; }
            el.classList.remove("is-flash", "is-preview");
            if (mode === "preview") {
                el.classList.add("is-preview");
            } else {
                el.classList.add("is-armed");
            }
            void el.offsetWidth;
            el.classList.add("is-flash");
            _unhideFlashTimer = setTimeout(() => {
                _unhideFlashTimer = 0;
                el.classList.remove("is-flash");
                if (mode === "preview" && state.uiVisible) el.classList.remove("is-preview");
            }, 3550);
        }
        state._flashMobileUnhideSpot = flashMobileUnhideSpot;

        function syncMobileUnhideSpot({ flashIfHidden = false } = {}) {
            const el = state.ui?.mobileUnhideSpot;
            if (!el) return;
            const needSpot = Boolean(!state.uiVisible && isUiTargetHidden("panel") && isMobileUnhideEligible());
            if (needSpot) {
                const wasArmed = el.classList.contains("is-armed");
                el.classList.remove("is-preview");
                el.classList.add("is-armed");
                if (flashIfHidden || !wasArmed) flashMobileUnhideSpot("armed");
            } else {
                el.classList.remove("is-armed");
                if (!el.classList.contains("is-preview")) {
                    el.classList.remove("is-flash");
                    if (_unhideFlashTimer) { clearTimeout(_unhideFlashTimer); _unhideFlashTimer = 0; }
                }
            }
        }
        state._syncMobileUnhideSpot = syncMobileUnhideSpot;

        function applyUiVisibility() {
            const prevPanelHidden = Boolean(state.ui?.panel?.classList?.contains("ui-hidden"));
            const nextPanelHidden = isUiTargetHidden("panel");
            if (state.ui?.panel) {
                state.ui.panel.classList.toggle("ui-hidden", nextPanelHidden);
            }
            syncMobileUnhideSpot({ flashIfHidden: !prevPanelHidden && nextPanelHidden });
            if (isUiTargetHidden("modals")) {
                hideModalOvImmediate(state.ui?.modalOv);
                hideModalOvImmediate(state.ui?.localModalOv);
                hideModalOvImmediate(state.ui?.advUiModalOv);
                hideModalOvImmediate(state.ui?.gradeVariantsModalOv);
                hideModalOvImmediate(state.ui?.blunderGuardModalOv);
                hideModalOvImmediate(state.ui?.checkmateTypeModalOv);
                hideModalOvImmediate(state.ui?.langModalOv);
                hideModalOvImmediate(state.ui?.musicModalOv);
                hideModalOvImmediate(state.ui?.historyModalOv);
                hideModalOvImmediate(state.ui?.studioModalOv);
                hideModalOvImmediate(state.ui?.hideItemsModalOv);
                hideModalOvImmediate(state.ui?.hideUiConfirmModalOv);
                hideModalOvImmediate(state.ui?.configSectionsModalOv);
                hideModalOvImmediate(state.ui?.configPreviewModalOv);
                hideModalOvImmediate(state.ui?.openingsModalOv);
                if (state.ui?.replayModalOv && state.ui.replayModalOv.style.display === "flex" && typeof GameHistory !== "undefined") GameHistory.closeReplay(true);
                if (state.ui?.discordToast) {
                    state.ui.discordToast.classList.remove("visible");
                    state.ui.discordToast.style.display = "none";
                }
            }
            if (isUiTargetHidden("tally") && state.ui?.tallyPanel) {
                state.ui.tallyPanel.style.display = "none";
            }
            if (state.uiVisible) {
                applyMenuPosition();
                updateUI();
                triggerStartupAnimation();
            }
            if (state.ui?.chkHideMainUi) state.ui.chkHideMainUi.checked = !state.uiVisible;
            PieceMods.apply();
            BoardMods.apply();
            MouseMods.applyStyle();
            if (typeof state._refreshOverlayVis === "function") state._refreshOverlayVis();
        }
        state._applyUiVisibility = applyUiVisibility;

        let _inputCaptureInstalled = false;
        function installInputCapture() {
            if (_inputCaptureInstalled) return;
            _inputCaptureInstalled = true;
            window.addEventListener("keydown", (e) => {
                if (state._capturingKeybind) return;
                if (state.ui?.replayModalOv?.style.display === "flex" && !state.ui.replayModalOv.classList.contains("sf-closing") && typeof GameHistory !== "undefined") {
                    const shAct = state.shadow?.activeElement;
                    const inTextInp = (shAct && ((shAct.tagName === "INPUT" && shAct.type !== "range") || shAct.tagName === "TEXTAREA" || shAct.tagName === "SELECT"));
                    if (!inTextInp && GameHistory.handleReplayKey(e)) return;
                }
                if (isTypingInScriptPanel(e)) {
                    if (e.key === "Escape") {
                        if (state.ui.replayModalOv?.style.display === "flex") { GameHistory.closeReplay(); e.stopImmediatePropagation(); return; }
                        if (state.ui.historyModalOv?.style.display === "flex") { closeModalOv(state.ui.historyModalOv); e.stopImmediatePropagation(); return; }
                        if (state.ui.openingsModalOv?.style.display === "flex") { closeModalOv(state.ui.openingsModalOv); e.stopImmediatePropagation(); return; }
                        if (state.ui.configSectionsModalOv?.style.display === "flex") { closeModalOv(state.ui.configSectionsModalOv); e.stopImmediatePropagation(); return; }
                        if (state.ui.configPreviewModalOv?.style.display === "flex") { closeModalOv(state.ui.configPreviewModalOv); e.stopImmediatePropagation(); return; }
                        if (state.ui.hideUiConfirmModalOv?.style.display === "flex") { closeModalOv(state.ui.hideUiConfirmModalOv); e.stopImmediatePropagation(); return; }
                        if (state.ui.hideItemsModalOv?.style.display === "flex") { closeModalOv(state.ui.hideItemsModalOv); e.stopImmediatePropagation(); return; }

                        if (state.ui.studioModalOv?.style.display === "flex") { closeModalOv(state.ui.studioModalOv); e.stopImmediatePropagation(); return; }
                        if (state.ui.advUiModalOv?.style.display === "flex") { closeModalOv(state.ui.advUiModalOv); e.stopImmediatePropagation(); return; }
                        if (state.ui.checkmateTypeModalOv?.style.display === "flex") { closeModalOv(state.ui.checkmateTypeModalOv); e.stopImmediatePropagation(); return; }
                        if (state.ui.blunderGuardModalOv?.style.display === "flex") { closeModalOv(state.ui.blunderGuardModalOv); e.stopImmediatePropagation(); return; }
                        if (state.ui.gradeVariantsModalOv?.style.display === "flex") { closeModalOv(state.ui.gradeVariantsModalOv); e.stopImmediatePropagation(); return; }
                        if (state.ui.langModalOv?.style.display === "flex") { closeModalOv(state.ui.langModalOv); e.stopImmediatePropagation(); return; }
                        if (state.ui.musicModalOv?.style.display === "flex") { closeModalOv(state.ui.musicModalOv); e.stopImmediatePropagation(); return; }

                        if (state.ui.modalOv?.style.display === "flex") { closeModalOv(state.ui.modalOv); e.stopImmediatePropagation(); return; }
                        if (state.ui.localModalOv?.style.display === "flex") { closeModalOv(state.ui.localModalOv); e.stopImmediatePropagation(); return; }
                    }
                    // Forcefully stop site shortcuts (e.g. f, space, arrow keys, numbers) while typing inside our shadow panel
                    e.stopPropagation();
                    if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
                    return;
                }
                if (e.key === "Escape") {
                    if (state.ui.replayModalOv?.style.display === "flex") { GameHistory.closeReplay(); return; }
                    if (state.ui.historyModalOv?.style.display === "flex") { closeModalOv(state.ui.historyModalOv); return; }
                    if (state.ui.openingsModalOv?.style.display === "flex") { closeModalOv(state.ui.openingsModalOv); return; }
                    if (state.ui.configSectionsModalOv?.style.display === "flex") { closeModalOv(state.ui.configSectionsModalOv); return; }
                    if (state.ui.configPreviewModalOv?.style.display === "flex") { closeModalOv(state.ui.configPreviewModalOv); return; }
                    if (state.ui.hideUiConfirmModalOv?.style.display === "flex") { closeModalOv(state.ui.hideUiConfirmModalOv); return; }
                    if (state.ui.hideItemsModalOv?.style.display === "flex") { closeModalOv(state.ui.hideItemsModalOv); return; }
                    if (state.ui.studioModalOv?.style.display === "flex") { closeModalOv(state.ui.studioModalOv); return; }
                    if (state.ui.advUiModalOv?.style.display === "flex") { closeModalOv(state.ui.advUiModalOv); return; }
                    if (state.ui.checkmateTypeModalOv?.style.display === "flex") { closeModalOv(state.ui.checkmateTypeModalOv); return; }
                    if (state.ui.blunderGuardModalOv?.style.display === "flex") { closeModalOv(state.ui.blunderGuardModalOv); return; }
                    if (state.ui.gradeVariantsModalOv?.style.display === "flex") { closeModalOv(state.ui.gradeVariantsModalOv); return; }
                    if (state.ui.langModalOv?.style.display === "flex") { closeModalOv(state.ui.langModalOv); return; }
                    if (state.ui.musicModalOv?.style.display === "flex") { closeModalOv(state.ui.musicModalOv); return; }
                    if (state.ui.modalOv?.style.display === "flex") { closeModalOv(state.ui.modalOv); return; }
                    if (state.ui.localModalOv?.style.display === "flex") { closeModalOv(state.ui.localModalOv); return; }
                    if (state.gradeBreakdownOpen) { state.gradeBreakdownOpen = false; updateUI(); return; }
                }
                let kind = isScriptShortcutKey(e);
                if (!kind && e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.key === "h" || e.key === "H" || e.code === "KeyH")) kind = "ui";
                if (isTextEditableEl(e.target) && !(kind === "ui" && (e.altKey || e.ctrlKey || e.metaKey))) return;

                if (kind === "ui") {
                    if (e.repeat || !isSupportedScriptPage()) return;
                    e.preventDefault();
                    e.stopPropagation();
                    if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
                    state.uiVisible = !state.uiVisible;
                    saveSetting("uiHidden", !state.uiVisible);
                    applyUiVisibility();
                    return;
                }
                if (kind === "autoMove") {
                    if (e.repeat || !isSupportedScriptPage()) return;
                    e.preventDefault();
                    e.stopPropagation();
                    if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
                    if (typeof state._setAutoMoveEnabled === "function") {
                        state._setAutoMoveEnabled(!settings.autoMove);
                    } else {
                        saveSetting("autoMove", !settings.autoMove);
                        if (state.ui?.chkMove) state.ui.chkMove.checked = Boolean(settings.autoMove);
                        updateUI();
                    }
                    return;
                }
                if (kind === "move") {
                    if (e.repeat) return;
                    e.preventDefault();
                    e.stopPropagation();
                    if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
                    const game = getActiveGame();
                    if (!game || !isUserTurn(game)) return;
                    const currentRaw = getRawBoardFEN();
                    const cleanNow = currentRaw ? sanitizeFEN(currentRaw) : "";
                    const curBoard = cleanNow ? cleanNow.split(" ")[0] : "";
                    const sentBoard = state.lastSentFEN ? state.lastSentFEN.split(" ")[0] : "";
                    const fenMatches = Boolean(curBoard && sentBoard && curBoard === sentBoard);

                    if (state.currentBestMove && fenMatches && !state.isThinking) {
                        state.pendingManualMove = false;
                        playMove(state.currentBestMove, true);
                    } else if (state.isThinking && fenMatches) {
                        state.pendingManualMove = true;
                        updateUI();
                    } else if (cleanNow) {
                        state.isThinking = false;
                        state.pendingManualMove = true;
                        analyze(getActiveDepth(), null, true);
                        updateUI();
                    }
                }
            }, true);

            ["keypress", "keyup"].forEach(evType => {
                window.addEventListener(evType, (e) => {
                    if (state._capturingKeybind) {
                        e.preventDefault();
                        e.stopPropagation();
                        if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
                        return;
                    }
                    if (isTypingInScriptPanel(e)) {
                        e.stopPropagation();
                        if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
                        return;
                    }
                    if (isTextEditableEl(e.target)) return;
                    if (isScriptShortcutKey(e)) {
                        e.preventDefault();
                        e.stopPropagation();
                        if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
                    }
                }, true);
            });

            const _isSiteInteractiveTarget = (ev) => {
                const path = typeof ev.composedPath === "function" ? ev.composedPath() : (ev.target ? [ev.target] : []);
                for (const n of path) {
                    if (!n || n.nodeType !== 1) continue;
                    const tag = n.tagName;
                    if (tag === "CG-BOARD" || tag === "CHESS-BOARD" || tag === "WC-CHESS-BOARD") return false;
                }
                const sel = 'button, a, input, textarea, select, option, label, summary, details, [role="button"], [role="link"], [role="menuitem"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"], [role="slider"], [role="option"], [role="textbox"], [role="dialog"], [contenteditable="true"], .rcontrols, .mchat, .round__side, .round__app__table, #top, nav, .site-buttons, .rm6, rm6, kwdb, .clocks, .rclock, .user-link, .dropdown, .dialogue, #modal-wrap, .board-layout-controls, .board-layout-sidebar, #board-layout-sidebar, #sb, .chat-room-component, .move-list-component, wc-simple-move-list, .live-game-buttons-component, .game-controls-controller-component, .nav-menu-area, .modal-container-component, .board-modal-component, .board-modal-container-container, [class*="game-over-modal"], [class*="cc-modal-component"], [class*="cc-button-component"], [class*="cc-close-button-component"]';
                for (const n of path) {
                    if (!n || n.nodeType !== 1) continue;
                    if (typeof n.matches === "function" && n.matches(sel)) return true;
                }
                return false;
            };

            const _blockRealMouseDuringGame = (ev) => {
                if (!ev.isTrusted || ev._sfSim) return;
                if (state._shadowMount && ev.target === state._shadowMount) return;
                if (!isSimMouseOn() || !isLiveGameActive()) return;
                if (state._wsSidebarResizing) {
                    if (ev.type === "pointermove" && typeof state._activeWsResizeMove === "function") {
                        state._activeWsResizeMove(ev);
                    } else if ((ev.type === "pointerup" || ev.type === "pointercancel") && typeof state._activeWsResizeEnd === "function") {
                        state._activeWsResizeEnd(ev);
                    }
                    if (ev.cancelable) ev.preventDefault();
                    ev.stopImmediatePropagation();
                    return;
                }
                if (state._panelResizeActive) {
                    if ((ev.type === "pointermove" || ev.type === "mousemove") && typeof state._activePanelResizeMove === "function") {
                        state._activePanelResizeMove(ev);
                    } else if ((ev.type === "pointerup" || ev.type === "mouseup") && typeof state._activePanelResizeEnd === "function") {
                        state._activePanelResizeEnd(ev);
                    } else if (ev.type === "pointercancel" && typeof state._activePanelResizeCancel === "function") {
                        state._activePanelResizeCancel(ev);
                    }
                    if (ev.cancelable) ev.preventDefault();
                    ev.stopImmediatePropagation();
                    return;
                }
                if (state._uiDragging) {
                    if (ev.type === "mousemove" || ev.type === "touchmove") {
                        if (typeof state._activeDragMove === "function") state._activeDragMove(ev);
                    } else if (ev.type === "mouseup" || ev.type === "touchend" || ev.type === "touchcancel") {
                        if (typeof state._activeDragEnd === "function") state._activeDragEnd(ev);
                    }
                    if (ev.cancelable) ev.preventDefault();
                    ev.stopImmediatePropagation();
                    return;
                }
                if (state._shadowMount && typeof ev.composedPath === "function" && ev.composedPath().includes(state._shadowMount)) return;


                const tp = ev.type;
                const isDown = (tp === "pointerdown" || tp === "mousedown" || tp === "touchstart");
                const isUp = (tp === "pointerup" || tp === "mouseup" || tp === "touchend" || tp === "touchcancel");
                const isClick = (tp === "click" || tp === "dblclick" || tp === "auxclick" || tp === "contextmenu");

                const lockSiteDuringMove = Boolean(SimCursor.active || SimCursor.dragging || state._playMoveInFlight);
                if (isDown) {
                    if (!lockSiteDuringMove && _isSiteInteractiveTarget(ev)) {
                        state._siteMouseDown = true;
                        return;
                    }
                    state._siteMouseDown = false;
                    if (ev.cancelable) ev.preventDefault();
                    ev.stopImmediatePropagation();
                    return;
                }
                if (isUp) {
                    if (!lockSiteDuringMove && (state._siteMouseDown || _isSiteInteractiveTarget(ev))) {
                        setTimeout(() => { state._siteMouseDown = false; }, 0);
                        return;
                    }
                    if (ev.cancelable) ev.preventDefault();
                    ev.stopImmediatePropagation();
                    return;
                }
                if (isClick) {
                    if (!lockSiteDuringMove && (state._siteMouseDown || _isSiteInteractiveTarget(ev))) return;
                    if (ev.cancelable) ev.preventDefault();
                    ev.stopImmediatePropagation();
                    return;
                }
                if (state._siteMouseDown) return;
                if (tp === "mousemove" && settings.showGhostBoard && !isSilentOn() && !isOverlayHidden("ghost") && !isPuzzlePage() && typeof GhostBoard !== "undefined") {
                    GhostBoard.checkHover(ev.clientX, ev.clientY);
                }
                ev.stopImmediatePropagation();
            };
            _blockRealMouseDuringGame._sfOwn = true;
            ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "dblclick", "auxclick", "contextmenu", "pointermove", "mousemove", "touchstart", "touchmove", "touchend", "touchcancel"].forEach((evT) => {
                window.addEventListener(evT, _blockRealMouseDuringGame, { capture: true, passive: false });
            });
            ["mouseover", "mouseout", "mouseenter", "mouseleave"].forEach((evT) => {
                window.addEventListener(evT, _blockRealMouseDuringGame, { capture: true, passive: true });
            });
            window.addEventListener("blur", () => { state._siteMouseDown = false; }, true);

            const _onWinRealMouseMove = (ev) => {
                if (ev.isTrusted && !ev._sfSim) {
                    state._lastMouse = { x: ev.clientX, y: ev.clientY, at: performance.now() };
                    if ((isLiveGameActive() || isActiveGameInProgress()) && isSimMouseOn()) {
                        if (!state._simMouse && !state._uiDragging && !SimCursor.active) {
                            state._simMouse = { x: ev.clientX, y: ev.clientY, at: performance.now() };
                        }
                        return;
                    }
                    const onScriptUi = Boolean(state._shadowMount && (ev.target === state._shadowMount || (typeof ev.composedPath === "function" && ev.composedPath().includes(state._shadowMount))));
                    if (!onScriptUi && !state._uiDragging && !SimCursor.active) {
                        state._simMouse = { x: ev.clientX, y: ev.clientY, at: performance.now() };
                        if (isSimMouseOn()) SimCursor.move(ev.clientX, ev.clientY, false);
                    }
                }
            };
            _onWinRealMouseMove._sfOwn = true;
            window.addEventListener("mousemove", _onWinRealMouseMove, true);



        }

        Object.assign(exports, {
            isTextEditableEl,
            isTypingInScriptPanel,
            matchesKeybindSpec,
            isScriptShortcutKey,
            isMobileUnhideEligible,
            flashMobileUnhideSpot,
            syncMobileUnhideSpot,
            applyUiVisibility,
            installInputCapture
        });
    });

    // --- module: main/live-presence.js ---
    __BC.define("main/live-presence.js", function (module, exports, require) {
        const { _NativePresenceWS } = require("hooks/ws-capture.js");

        function initLivePresence() {
            if (location.hostname.includes("lichess.org")) return;
            const WS_URL = "wss://ech0.greasyfork.workers.dev/ws";
            const LEASE_KEY = "cc_tab_hb";
            const TAB_ID = Math.random().toString(36).slice(2) + Date.now().toString(36);
            let pWs = null, retryMs = 15000, retryTimer = null, pongTimer = null, hbTimer = null, leaseTimer = null, closedByPage = false, lastPingAt = 0;
            const tryAcquireLease = () => {
                try {
                    const now = Date.now();
                    const raw = localStorage.getItem(LEASE_KEY);
                    if (raw) {
                        const obj = JSON.parse(raw);
                        if (obj && obj.id !== TAB_ID && obj.exp > now) return false;
                    }
                    localStorage.setItem(LEASE_KEY, JSON.stringify({ id: TAB_ID, exp: now + 90000 }));
                    return true;
                } catch (_) {
                    return true;
                }
            };
            const releaseLease = () => {
                try {
                    const raw = localStorage.getItem(LEASE_KEY);
                    if (raw && JSON.parse(raw)?.id === TAB_ID) localStorage.removeItem(LEASE_KEY);
                } catch (_) {}
            };
            const clearTimers = () => {
                clearTimeout(retryTimer);
                clearTimeout(pongTimer);
                clearInterval(hbTimer);
            };
            const pingNow = (timeoutMs = 10000) => {
                if (!pWs || pWs.readyState !== 1) return;
                clearTimeout(pongTimer);
                lastPingAt = Date.now();
                try {
                    pWs.send("p");
                    pongTimer = setTimeout(() => {
                        try { pWs?.close(); } catch (_) {}
                    }, timeoutMs);
                } catch (_) {
                    try { pWs?.close(); } catch (_) {}
                }
            };
            const connect = () => {
                if (closedByPage || document.visibilityState !== "visible" || (pWs && (pWs.readyState === 0 || pWs.readyState === 1))) return;
                if (!tryAcquireLease()) return;
                try {
                    const ws = new _NativePresenceWS(WS_URL);
                    let openedOk = false;
                    pWs = ws;
                    ws.onopen = () => {
                        if (pWs !== ws) return;
                        openedOk = true;
                        retryMs = 15000;
                        lastPingAt = Date.now();
                        clearInterval(hbTimer);
                        hbTimer = setInterval(() => {
                            tryAcquireLease();
                            pingNow(10000);
                        }, 600000);
                    };
                    ws.onmessage = () => {
                        clearTimeout(pongTimer);
                    };
                    ws.onclose = () => {
                        if (pWs === ws) pWs = null;
                        clearTimers();
                        if (closedByPage) return;
                        if (!openedOk) retryMs = Math.max(retryMs, 120000);
                        const jitter = Math.round(Math.random() * 15000);
                        retryTimer = setTimeout(connect, retryMs + jitter);
                        retryMs = Math.min(900000, retryMs * 2);
                    };
                    ws.onerror = () => { try { ws.close(); } catch (_) {} };
                } catch (_) {}
            };
            const startLeaseTimer = () => {
                clearInterval(leaseTimer);
                leaseTimer = setInterval(() => {
                    if (closedByPage) return;
                    if (pWs && pWs.readyState === 1) {
                        tryAcquireLease();
                    } else if (!pWs && document.visibilityState === "visible") {
                        connect();
                    }
                }, 45000);
            };
            startLeaseTimer();
            document.addEventListener("visibilitychange", () => {
                if (document.visibilityState === "visible" && !closedByPage) {
                    if (!pWs) { clearTimeout(retryTimer); connect(); }
                    else if (pWs.readyState === 1 && (Date.now() - lastPingAt) >= 480000) pingNow(8000);
                }
            });
            window.addEventListener("online", () => {
                if (!closedByPage && !pWs && document.visibilityState === "visible") { retryMs = 15000; clearTimeout(retryTimer); connect(); }
            });
            window.addEventListener("pagehide", () => {
                closedByPage = true;
                clearTimers();
                clearInterval(leaseTimer);
                leaseTimer = null;
                releaseLease();
                try { if (pWs) pWs.close(1000, "bye"); } catch (_) {}
            });
            window.addEventListener("pageshow", () => {
                if (closedByPage) { closedByPage = false; retryMs = 15000; startLeaseTimer(); connect(); }
            });
            connect();
        }

        Object.assign(exports, {
            initLivePresence
        });
    });

    // --- module: main/bootstrap.js ---
    __BC.define("main/bootstrap.js", function (module, exports, require) {
        const { RT } = require("core/runtime.js");
        const { CONFIG, isSupportedScriptPage, isPuzzlePage, isLichessTrainingNoEnginePage, isFairyVariantContext, getActiveGame } = require("core/config.js");
        const { state, settings } = require("core/state.js");
        const { loadSettings, hydrateSettingsFromGmAsync, readGmOrLs, getSiteKey } = require("core/storage.js");
        const { loadLocalEngine } = require("engines/loader.js");
        const { applyStreamerMode, applyCosmetics, initAdRemover } = require("features/cosmetics-streamer.js");
        const { installChessComPuzzleHooks } = require("puzzles/solution-reader.js");
        const { toggleAutoQueue } = require("automation/auto-queue.js");
        const { GameHistory } = require("features/game-history.js");
        const { resetCachedDb } = require("engines/cache-download.js");
        const { scheduleEnforceBounds } = require("ui/update-ui.js");
        const { mainLoop } = require("main/tick-loop.js");
        const { installInputCapture } = require("main/input-capture.js");
        const { initLivePresence } = require("main/live-presence.js");

        let _booted = false;

        function boot() {
            if (_booted) return;
            _booted = true;

            require("hooks/install.js");
            installChessComPuzzleHooks();
            installInputCapture();
            initLivePresence();

            window.addEventListener("resize", scheduleEnforceBounds);
            window.addEventListener("orientationchange", scheduleEnforceBounds);
            window.visualViewport?.addEventListener("resize", scheduleEnforceBounds);
            scheduleEnforceBounds();

            window.addEventListener("pagehide", () => {
                if (settings.saveGameHistory && state.activeGameRecord && state.activeGameRecord.moves?.length > 0) {
                    GameHistory.saveRecord(state.activeGameRecord);
                }
            });
            window.addEventListener("pageshow", (ev) => {
                state._siteMouseDown = false;
                state._uiDragging = false;
                state._panelResizeActive = false;
                if (ev?.persisted) {
                    // iOS Safari BFCache restores leave suspended IndexedDB handles dead without firing onclose.
                    resetCachedDb();
                    GameHistory.resetDb();
                    state._playMoveInFlight = 0;
                    state._hoverDropScheduled = false;
                    state._hoverDropScheduledAt = 0;
                }
                scheduleEnforceBounds();
            });

            loadSettings();
            const _preHydrateMode = settings.engineMode;
            const _preHydrateLocalId = settings.localModelId;
            const _preHydrateVarId = settings.varModelId;
            hydrateSettingsFromGmAsync(() => {
                try {
                    const isFairyHydrate = !isPuzzlePage() && isFairyVariantContext(getActiveGame());
                    const targetModelChanged = isFairyHydrate
                        ? (settings.varModelId !== _preHydrateVarId)
                        : (settings.localModelId !== _preHydrateLocalId);
                    const engineCfgChanged = settings.engineMode !== _preHydrateMode || targetModelChanged;
                    if (engineCfgChanged) {
                        if (!state.isThinking && !state.currentBestMove) state.lastSanitizedBoardFEN = "";
                        const targetModelId = isFairyHydrate ? settings.varModelId : settings.localModelId;
                        const wrongLoadedModel = Boolean(state.localEngine && state._loadedModelId && state._loadedModelId !== targetModelId);
                        if (settings.engineMode === "local" && isSupportedScriptPage() && !isPuzzlePage() && !isLichessTrainingNoEnginePage()) {
                            if (targetModelChanged) state._iosLocalPaused = false;
                            if ((!state.localEngine && !state.engineLoadingInProgress) || wrongLoadedModel) {
                                loadLocalEngine(false);
                            }
                        }
                    }
                    applyStreamerMode();
                    applyCosmetics();
                    if (state.shadow && state.ui?.panel) {
                        const { applyTheme, applyMenuPosition, applyTallyPositionAndSize } = require("ui/theme.js");
                        const { applyLanguage } = require("i18n/index.js");
                        const { syncAllUI, updateUI } = require("ui/update-ui.js");
                        const { PieceMods, BoardMods } = require("features/studio-mods.js");
                        const isMiniNow = Boolean(readGmOrLs(`bot_${getSiteKey()}_isMini`, false));
                        state.ui.panel.classList.toggle("minified", isMiniNow);
                        if (typeof state._applyUiDesign === "function" && state.ui.panel.dataset?.design !== settings.uiDesign) {
                            state._applyUiDesign(settings.uiDesign || "old");
                        }
                        applyTheme();
                        applyLanguage();
                        applyMenuPosition();
                        applyTallyPositionAndSize();
                        PieceMods.sync();
                        BoardMods.sync();
                        if (typeof state._syncConfigPresets === "function") state._syncConfigPresets();
                        toggleAutoQueue();
                        syncAllUI();
                        updateUI();
                    } else {
                        toggleAutoQueue();
                    }
                } catch (_) {}
            });
            initAdRemover();
            applyStreamerMode();
            if (document.body) toggleAutoQueue();
            else document.addEventListener("DOMContentLoaded", () => toggleAutoQueue(), { once: true });

            setInterval(mainLoop, CONFIG.LOOP_MS);
            try {
                const tickBlob = new Blob(
                    ["let tid=null; self.onmessage=(e)=>{ if(e.data){ if(!tid) tid=setInterval(()=>postMessage(1),50); } else { if(tid){clearInterval(tid);tid=null;} } };"],
                    { type: "application/javascript" }
                );
                const tickUrl = URL.createObjectURL(tickBlob);
                const tickWorker = new Worker(tickUrl);
                // Delay revocation so Safari/WebKit does not abort loading the Worker blob URL.
                setTimeout(() => { try { URL.revokeObjectURL(tickUrl); } catch (_) {} }, 5000);
                tickWorker.onmessage = () => {
                    if (document.hidden) {
                        if (RT.flushBgRafsFn) RT.flushBgRafsFn();
                        mainLoop();
                    }
                };
                const syncTickWorker = () => {
                    const nowVis = performance.now();
                    if (state._playMoveInFlight && (nowVis - state._playMoveInFlight) > (document.hidden ? 1500 : 600)) {
                        state._playMoveInFlight = 0;
                    }
                    if (state._premovePending && (nowVis - (state._premovePending.at || 0)) > 1200) {
                        state._premovePending = null;
                    }
                    if (state._hoverDropScheduled && state._hoverDropScheduledAt && (nowVis - state._hoverDropScheduledAt) > 800) {
                        state._hoverDropScheduled = false;
                        state._hoverDropScheduledAt = 0;
                    }
                    if (document.hidden) {
                        state._siteMouseDown = false;
                    } else {
                        state._uiDragging = false;
                        scheduleEnforceBounds();
                    }
                    try { tickWorker.postMessage(Boolean(document.hidden)); } catch (_) {}
                    try { mainLoop(); } catch (_) {}
                };
                document.addEventListener("visibilitychange", syncTickWorker);
                syncTickWorker();
            } catch (err) {
                try { console.warn("[BestChess] Background tick worker unavailable; tab throttling may slow automation:", err?.message || err); } catch (_) {}
            }
        }

        Object.assign(exports, { boot });
    });

})();
