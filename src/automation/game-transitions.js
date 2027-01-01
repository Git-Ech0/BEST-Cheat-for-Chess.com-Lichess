const { state, settings } = require("../core/state.js");
const { isWcSite, isCgSite, isPuzzlePage, isMultiplayerMode, isAutoMoveOn, detectActiveVariant, isFairyVariantContext, isBughouseContext, isBughouseSmartTimingOn } = require("../core/config.js");
const { _wsState } = require("../hooks/ws-capture.js");
const { fenToBoard64 } = require("../chess/board-fen.js");
const { ChessMini } = require("../chess/chess-mini.js");
const { readRawClocks, getClockTimesMs, isValidVariantFen } = require("../analysis/clocks.js");
const { SoundMods } = require("../features/studio-mods.js");
const { GameHistory } = require("../features/game-history.js");
const { MoveAudio } = require("../features/move-audio.js");
const { Visuals, isLiveGameActive } = require("../visuals/visual-manager.js");
const { SimCursor } = require("../visuals/sim-cursor.js");
const { PromoVisual } = require("../visuals/grade-promo-visuals.js");
const { PV, MultiBest } = require("../visuals/pv-multibest.js");
const { GhostBoard } = require("../visuals/ghost-board.js");
const { gmRequest } = require("../engines/cache-download.js");
const { enqueueGraderFen, syncGradingToViewedState } = require("../engines/grader.js");
const { getAttackedSquares, getLatestEvalForYou } = require("../analysis/human-gradient.js");
const { isUserTurn } = require("../analysis/dispatch.js");
const { getActiveBoardEl, cancelHoverMove, acceptHoverMove, hasActivePremove } = require("./hover-premove.js");
const { cancelOppTurnPrecompute, scheduleOppTurnPrecompute } = require("./precompute.js");

function finishFenTransition(prevFen, clean, mvInfo, trackMove, game, nowMs, timelineEntry) {
    if (trackMove) {
        const prevParts = prevFen.split(" ");
        const currParts = clean.split(" ");
        const myChar = (state.playingAs === 2) ? "b" : "w";
        if (prevParts[1] === myChar && mvInfo.to) {
            state.lastOurFrom = mvInfo.from || (mvInfo.uci ? mvInfo.uci.slice(0, 2) : null);
            state.lastOurTo = mvInfo.to;
            if (mvInfo.uci) {
                if (!Array.isArray(state.recentOurUcis)) state.recentOurUcis = [];
                state.recentOurUcis.push(mvInfo.uci);
                if (state.recentOurUcis.length > 6) state.recentOurUcis.shift();
            }
            state.lastOurPostMoveFen = clean;
            if (settings.autoSkill && !settings.moveGrading) enqueueGraderFen(clean, true);
            const bAfterUs = fenToBoard64(clean);
            const sqToIdx = (8 - parseInt(mvInfo.to[1], 10)) * 8 + (mvInfo.to.charCodeAt(0) - 97);
            state.ourLastThreatenedSet = bAfterUs ? getAttackedSquares(bAfterUs, sqToIdx) : new Set();
        } else if (mvInfo.uci) {
            state.oppLastTo = mvInfo.to;
            state.oppLastUCI = mvInfo.uci;
            state.oppLastWasCapture = !!mvInfo.wasCapture;
            state.oppPrevBoard64 = fenToBoard64(prevFen);
            if (settings.autoSkill && !settings.moveGrading) enqueueGraderFen(clean, true);
        }
        const moveThinkMs = (typeof state.turnStartedAt === "number") ? Math.max(0, Math.round(nowMs - state.turnStartedAt)) : null;
        if (prevParts[1] !== currParts[1] && currParts[1] === myChar && typeof state.turnStartedAt === "number") {
            const oppElapsed = Math.max(0, nowMs - state.turnStartedAt);
            state.oppLastThinkMs = oppElapsed;
            if (!Array.isArray(state.oppThinkHistory)) state.oppThinkHistory = [];
            state.oppThinkHistory.push(oppElapsed);
            if (state.oppThinkHistory.length > 12) state.oppThinkHistory.shift();
        }
        if (!Array.isArray(state.fenHistory)) state.fenHistory = [];
        if (isValidVariantFen(clean, detectActiveVariant(game)) && state.fenHistory[state.fenHistory.length - 1] !== clean) {
            state.fenHistory.push(clean);
            if (state.fenHistory.length > 10) state.fenHistory.shift();
        }
        state.turnStartedAt = nowMs;
        state._lastRecordedThinkMs = moveThinkMs;
        if (!state.posVisitCounts) state.posVisitCounts = {};
        const pKey = (fenToBoard64(clean)?.join("") || clean.split(" ")[0]) + "|" + (currParts[1] || "w");
        state.posVisitCounts[pKey] = (state.posVisitCounts[pKey] || 0) + 1;
        if (Array.isArray(state.plannedPV) && state.plannedPV.length) {
            if (mvInfo?.uci) {
                if (prevParts[1] !== myChar) {
                    if (state.plannedPV[0]?.slice(0, 4) !== mvInfo.uci.slice(0, 4)) state.plannedPV = [];
                } else {
                    const isFreshAnalyzed = Boolean(
                        state._lastPlayedAnalyzedFen === prevFen &&
                        state._lastPlayedAnalyzedMove?.slice(0, 4) === mvInfo.uci.slice(0, 4)
                    );
                    if (!isFreshAnalyzed) {
                        if (state.plannedPV.length >= 2 && state.plannedPV[1]?.slice(0, 4) === mvInfo.uci.slice(0, 4)) {
                            state.plannedPV = state.plannedPV.slice(2);
                        } else {
                            state.plannedPV = [];
                        }
                    }
                }
            } else if (!isFairyVariantContext(game) && prevParts[1] === currParts[1] && prevParts[1] !== myChar) {
                let matched2Ply = false;
                if (state.plannedPV.length >= 2) {
                    try {
                        const cmJump = new ChessMini(prevFen);
                        if (cmJump.moveUCI(state.plannedPV[0]) && cmJump.moveUCI(state.plannedPV[1]) && cmJump.fen().split(" ")[0] === clean.split(" ")[0]) {
                            state.oppLastUCI = state.plannedPV[0];
                            state.oppLastTo = state.plannedPV[0].slice(2, 4);
                            state.lastOurTo = state.plannedPV[1].slice(2, 4);
                            state.plannedPV = state.plannedPV.slice(2);
                            matched2Ply = true;
                        }
                    } catch (_) {}
                }
                if (!matched2Ply) state.plannedPV = [];
            }
        }
    }
    if (state._autoMoveTimerId) {
        clearTimeout(state._autoMoveTimerId);
        state._autoMoveTimerId = null;
    }
    state._blunderGuardPausedFen = "";
    state._manualAnalyzeFen = "";
    state._pendingManualAnalyze = false;
    state._playMoveInFlight = 0;
    state._wsMovePending = null;
    state._ccMovePending = null;
    state._turnIdleSince = 0;
    state._hoverDropScheduled = false;
    state._hoverDropScheduledAt = 0;
    state._attemptedStartPosMove = false;
    SimCursor._moveGen = (SimCursor._moveGen || 0) + 1;
    SimCursor._preAimGen = (SimCursor._preAimGen || 0) + 1;
    SimCursor._preAimedFen = "";
    SimCursor._attemptFen = "";
    SimCursor.active = false;
    SimCursor.setDragging(false);
    state.isThinking = false;
    state._pzSearchGen = (state._pzSearchGen || 0) + 1;
    if (state._maiaTimeoutId) {
        clearTimeout(state._maiaTimeoutId);
        state._maiaTimeoutId = null;
    }
    state._maiaReqId = null;
    state._hmReqId = null;
    state._hmSentFen = null;
    state._hmTimeoutCount = 0;
    if (state._pendingFenceToken) {
        state._pendingFenceToken = 0;
        state._pendingFenceAt = 0;
        state._pendingLocalDispatch = null;
    }
    if (state.isLocalSearching && state.localEngine) {
        try { state.localEngine.postMessage("stop"); } catch (_) {}
        if (state._searchCapTimer) { clearTimeout(state._searchCapTimer); state._searchCapTimer = null; state._searchCapDeadline = 0; }
        if (state.searchTrace) state.searchTrace.gen = -1;
    }
    state.currentBestMove = null;
    state.currentPV = [];
    state.lastCandidates = [];
    state.graderCandQueue = [];
    state.pendingManualMove = false;
    if (state.currentCloudRequest) {
        try { state.currentCloudRequest.abort(); } catch (_) {}
        state.currentCloudRequest = null;
    }
    if (isFairyVariantContext(game) ? (isBughouseContext(game) ? isBughouseSmartTimingOn(game) : settings.varHumanMode) : settings.humanMode) getClockTimesMs(game, clean);
    if (state.isBrowsingHistory) {
        Visuals.removeByType('bestmove');
        Visuals.removeByType('analysis');
        state.lastSanitizedBoardFEN = "";
    } else {
        Visuals.onMovePlayed();
    }
    PV.clear();
    GhostBoard.clear();
    MultiBest.clear();
    const _hadPm = Boolean((state._premovePlaced || (state._premovePending && hasActivePremove(getActiveBoardEl(), state._premovePending.move))) && !state.isBrowsingHistory && clean.split(" ")[1] === ((state.playingAs === 2) ? "b" : "w"));
    SimCursor.abortMarkings();
    SimCursor.clearThinkMarkings(getActiveBoardEl(), { skipDomClear: true });
    state._markedThinkFen = "";
    SimCursor._nextMarkAt = 0;
    SimCursor._nextOppMarkAt = nowMs + 550 + Math.random() * 650;
    const _pmGraceMs = state.searchTrace?.isScramble
        ? (isCgSite() ? 55 : 40)
        : (isCgSite() ? 90 : 65);
    state._premoveGraceUntil = (_hadPm && hasActivePremove(getActiveBoardEl())) ? (nowMs + _pmGraceMs) : 0;
    if (state._hoverState) {
        const hs = state._hoverState;
        const activeVarTr = detectActiveVariant(game);
        const myTurnNow = !state.isBrowsingHistory && clean.split(" ")[1] === ((state.playingAs === 2) ? "b" : "w");
        if (!myTurnNow || !activeVarTr.isStandard) {
            cancelHoverMove({ smooth: false });
        } else {
            let hoverLegal = false;
            try { hoverLegal = Boolean(new ChessMini(clean).moveUCI(hs.move)); } catch (_) {}
            const boardKey = clean.split(" ")[0];
            const matchesExpected = Boolean(hs.isUnconditional || (hs.expectedNextFens && hs.expectedNextFens.has(boardKey)));
            if (!hoverLegal) {
                cancelHoverMove({ smooth: true });
            } else if (matchesExpected) {
                // Keep hover alive even if still moving or just started putting back, and commit smoothly onto destination!
                acceptHoverMove(hs, clean);
            } else {
                // Unexpected opponent reply where hovered move is still legal: hold steady and verify with engine before deciding!
                hs.phase = "verifying";
                hs.readyToDrop = false;
                if (hs.abandonTimer) { clearTimeout(hs.abandonTimer); hs.abandonTimer = 0; }
            }
        }
    }
    SimCursor.abortAttempt();
    cancelOppTurnPrecompute();
    state._premovePlaced = null;
    state._premovePending = null;
    state._maybeSelectedSq = null;
    state._pmAttemptedOppFen = "";
    state._pmRetryAfter = 0;
    state._pmRetriedThisTurn = false;
    state.lastRecommendedPromo = null;
    PromoVisual.clear();
    state._precomputeScheduledFen = "";
    state.lastSeenFEN = clean;
    if (trackMove && !isPuzzlePage() && mvInfo?.uci && typeof MoveAudio !== "undefined" && settings.moveAudio) {
        MoveAudio.speakPlayed(prevFen, mvInfo.uci);
    }
    if (trackMove && !isPuzzlePage() && mvInfo?.uci && typeof GameHistory !== "undefined") {
        const moverWasUs = (prevFen.split(" ")[1] || "w") === ((state.playingAs === 2) ? "b" : "w");
        GameHistory.recordMove(prevFen, clean, mvInfo, readRawClocks(game), state._lastRecordedThinkMs, moverWasUs ? (state.lastTelemetryTag || "") : "");
        if (moverWasUs) state.lastTelemetryTag = "";
    }
    if (trackMove && !isPuzzlePage() && typeof SoundMods !== "undefined") {
        const san = mvInfo?.uci ? GameHistory.safeSan(prevFen, mvInfo.uci) : "";
        if (san.includes("#") || san.includes("+")) SoundMods.play("check");
        else if (mvInfo?.uci && mvInfo.uci.length > 4) SoundMods.play("promo");
        else if (san === "O-O" || san === "O-O-O") SoundMods.play("castle");
        else if (mvInfo?.wasCapture) SoundMods.play("capture");
        else SoundMods.play("move");
    }
    syncGradingToViewedState(clean, timelineEntry);
    if (trackMove && !isPuzzlePage() && !isFairyVariantContext(game) && mvInfo?.uci && (prevFen.split(" ")[1] || "w") === ((state.playingAs === 2) ? "b" : "w")) {
        try {
            require("../chess/checkmate-types.js").handleAchievedCheckmate(prevFen, mvInfo.uci, { game });
        } catch (_) {}
    }
    if (trackMove && !isPuzzlePage() && !isFairyVariantContext(game) && isLiveGameActive() && !isUserTurn(game) && isAutoMoveOn()) {
        scheduleOppTurnPrecompute(clean);
    }
}

function getCcDomMoveInfo() {
    if (isWcSite()) {
        const { moves, isBrowsing } = require("../chess/worldchess-adapter.js").readWorldChessMoves();
        return { count: moves.length, domBrowsing: isBrowsing };
    }
    let count = 0;
    let domBrowsing = null;
    const roots = [document];
    document.querySelectorAll("wc-simple-move-list, chess-move-list, .move-list").forEach(el => {
        if (el?.shadowRoot) roots.push(el.shadowRoot);
    });
    // Word-boundary regex and move-list-scoped button query prevent unrelated buttons (e.g. chat "Send" or "Add Friend") from falsely tripping isBrowsingHistory.
    const fwdRe = /\b(next|forward|last|end|siguiente|adelante|suivant|dernier|weiter|vor|próximo|вперед|вперёд|конец|下一|最后|sonraki|ileri|التالي)\b/i;
    const isMoveNavBtn = (b) => Boolean(
        b?.dataset?.cy === "move-list-forward" ||
        b?.dataset?.cy === "move-list-last" ||
        b?.closest?.("wc-simple-move-list, chess-move-list, .move-list, .move-list-buttons-component, .move-list-buttons, .live-game-buttons-component, .game-controls-controller-component")
    );
    for (const root of roots) {
        const nodes = root.querySelectorAll(".move-list [data-ply], .node, [data-node], .vertical-move-list .node, .move-text-component, [data-whole-move-number]");
        if (nodes.length > count) count = nodes.length;
        const btns = root.querySelectorAll('[data-cy="move-list-forward"], [data-cy="move-list-last"], .move-list-buttons-component button, .move-list-buttons button, .live-game-buttons-component button[aria-label], .game-controls-controller-component button[aria-label], button[aria-label]');
        for (const b of btns) {
            if (root === document && !isMoveNavBtn(b)) continue;
            const meta = `${b.dataset?.cy || ""} ${b.getAttribute("aria-label") || ""} ${b.title || ""}`;
            if (fwdRe.test(meta) && !/auto|flip|review|analy|send|friend|puzzle|lesson|game|offer|abort|resign|draw|rematch|new|chat|share|close/i.test(meta)) {
                const isDis = Boolean(b.disabled || b.classList.contains("disabled") || b.getAttribute("aria-disabled") === "true");
                if (!isDis) domBrowsing = true;
                else if (domBrowsing === null) domBrowsing = false;
            }
        }
        const nodeItems = Array.from(root.querySelectorAll(".node, [data-node]"))
            .filter(n => !n.classList.contains("result") && /[a-h1-8O]/.test(n.textContent || ""));
        if (nodeItems.length > 0 && domBrowsing === null) {
            const sel = nodeItems.findLast ? nodeItems.findLast(n => n.classList.contains("selected") || n.classList.contains("active")) : null;
            if (sel) {
                const lastN = nodeItems[nodeItems.length - 1];
                domBrowsing = (sel !== lastN);
            }
        }
    }
    return { count, domBrowsing };
}

function checkAutoAbortLowGames(game, cleanFen) {
    const isOpeningFen = (fen) => {
        const parts = (typeof fen === "string" ? fen : "").trim().split(/\s+/);
        const hasChecks = Boolean(parts[4] && parts[4].includes("+"));
        return (parts.length === 6 || (parts.length === 7 && hasChecks)) && /^[wb]$/.test(parts[1]) && (hasChecks ? parts[6] : parts[5]) === "1";
    };
    if (settings.autoAbortLowGames !== true || isPuzzlePage() || !isMultiplayerMode() || !isLiveGameActive() || state.isBrowsingHistory || !isOpeningFen(cleanFen)) return;
    const gKey = `${location.pathname}|${state._gameSessionSeq || 0}`;
    if (state._abortCheckedGameKey === gKey) return;
    const minGames = Math.max(1, parseInt(settings.autoAbortMinGames, 10) || 150);
    const minAgeMs = 14 * 86400000;
    let abortIssued = false;
    const canAbortNow = () => (
        settings.autoAbortLowGames === true && !isPuzzlePage() && isMultiplayerMode() &&
        isLiveGameActive() && !state.isBrowsingHistory && state._abortCheckedGameKey === gKey &&
        `${location.pathname}|${state._gameSessionSeq || 0}` === gKey &&
        isOpeningFen(state.lastSeenFEN) && state.lastSeenFEN === cleanFen
    );
    const isBtnReady = (b) => Boolean(
        b && !b.disabled &&
        b.getAttribute?.("data-disabled") !== "true" &&
        b.getAttribute?.("aria-disabled") !== "true" &&
        b.getAttribute?.("data-loading") !== "true"
    );
    const isAbortText = (b) => /\babort\b/i.test(`${b?.textContent || ""} ${b?.getAttribute?.("aria-label") || ""}`);
    const findCcConfirmAbortBtn = (excludeBtn = null) => {
        const nodes = document.querySelectorAll('button[data-variant="danger"], [class*="cc-button-danger"], [role="dialog"] button, [class*="modal"] button');
        return Array.from(nodes).find((b) => {
            if (b === excludeBtn || !isBtnReady(b)) return false;
            const txt = (b.textContent || "").trim();
            return /^abort$/i.test(txt) || (b.getAttribute?.("data-variant") === "danger" && isAbortText(b));
        }) || null;
    };
    const clickAbortEl = (target, onClicked = null) => {
        if (typeof SimCursor !== "undefined" && typeof SimCursor?.clickElement === "function") {
            SimCursor.clickElement(target, { tag: "abort", fast: true, canClick: canAbortNow, onDone: onClicked });
            return;
        }
        if (!canAbortNow()) return;
        try { target.click(); } catch (_) {}
        if (typeof onClicked === "function") onClicked();
    };
    const doAbort = () => {
        if (abortIssued || !canAbortNow()) return;
        abortIssued = true;
        if (isCgSite()) {
            const btn = document.querySelector(".rcontrols button.abort");
            if (btn && !btn.disabled) clickAbortEl(btn);
            else if (_wsState.liveWs && _wsState.liveWs.readyState === 1) {
                try { _wsState.liveWs.send(JSON.stringify({ t: "abort" })); } catch (_) {}
            }
        } else {
            const confirmAlreadyOpen = findCcConfirmAbortBtn();
            if (confirmAlreadyOpen) { clickAbortEl(confirmAlreadyOpen); return; }
            const btn = document.querySelector('[data-cy="abort-button"], button[aria-label*="Abort" i], .abort-button-component') ||
                Array.from(document.querySelectorAll(".live-game-buttons-component button, .game-controls-controller-component button, .board-layout-sidebar button")).find(isAbortText);
            if (isBtnReady(btn)) {
                clickAbortEl(btn, () => {
                    // Chess.com shows a confirmation modal with a danger "Abort" button after the initial click.
                    let tries = 0;
                    const clickConfirm = () => {
                        if (!canAbortNow()) return;
                        const confirmBtn = findCcConfirmAbortBtn(btn);
                        if (confirmBtn) { clickAbortEl(confirmBtn); return; }
                        if (++tries < 12) setTimeout(clickConfirm, 150);
                    };
                    setTimeout(clickConfirm, 150);
                });
            } else if (typeof game?.abort === "function") {
                try { game.abort(); } catch (_) {}
            }
        }
    };
    if (isCgSite()) {
        const oppCol = state.playingAs === 2 ? "white" : "black";
        const el = document.querySelector(`.game__meta__players .player.${oppCol} .user-link, .round__app .ruser-top .user-link`);
        const rawHref = el?.getAttribute("href") || "";
        const hm = rawHref.match(/\/@\/([^/?#]+)/);
        const opp = (hm ? hm[1] : (el?.childNodes?.[0]?.textContent || "")).trim();
        if (!opp || /^anonymous$/i.test(opp)) return;
        state._abortCheckedGameKey = gKey;
        gmRequest({
            method: "GET",
            url: `https://lichess.org/api/user/${encodeURIComponent(opp)}`,
            headers: { "Accept": "application/json" },
            timeout: 4500,
            onload: (r) => {
                if (r.status !== 200 || state._abortCheckedGameKey !== gKey) return;
                try {
                    const d = JSON.parse(r.responseText);
                    const total = d?.count?.all;
                    const createdAt = d?.createdAt;
                    const validTotal = Number.isSafeInteger(total) && total >= 0;
                    const validAge = Number.isFinite(createdAt) && createdAt > 0 && createdAt <= Date.now();
                    if ((validTotal && total <= minGames) || (validAge && Date.now() - createdAt < minAgeMs)) doAbort();
                } catch (_) {}
            }
        });
    } else {
        const el = document.querySelector('#board-layout-player-top [data-user-block-part="username"], .player-top .cc-user-username-component, .player-top .user-username-component');
        const opp = (el?.textContent || "").trim().toLowerCase();
        if (!opp || /^guest/i.test(opp)) return;
        state._abortCheckedGameKey = gKey;
        let totalGames = null, joinedMs = null;
        const evalCheck = () => {
            if (state._abortCheckedGameKey !== gKey) return;
            if ((totalGames !== null && totalGames <= minGames) || (joinedMs !== null && (Date.now() - joinedMs) < minAgeMs)) doAbort();
        };
        gmRequest({
            method: "GET", url: `https://api.chess.com/pub/player/${encodeURIComponent(opp)}/stats`,
            headers: { "Accept": "application/json" }, timeout: 4500,
            onload: (r) => {
                if (r.status !== 200) return;
                try {
                    const s = JSON.parse(r.responseText);
                    let sum = 0, records = 0;
                    for (const k of ["chess_bullet", "chess_blitz", "chess_rapid", "chess_daily"]) {
                        const rec = s?.[k]?.record;
                        if (rec == null) continue;
                        const counts = [rec.win, rec.loss, rec.draw];
                        if (!counts.every(n => Number.isSafeInteger(n) && n >= 0)) return;
                        sum += counts.reduce((a, b) => a + b, 0);
                        records++;
                    }
                    if (!records || !Number.isSafeInteger(sum)) return;
                    totalGames = sum;
                    evalCheck();
                } catch (_) {}
            }
        });
        gmRequest({
            method: "GET", url: `https://api.chess.com/pub/player/${encodeURIComponent(opp)}`,
            headers: { "Accept": "application/json" }, timeout: 4500,
            onload: (r) => {
                if (r.status !== 200) return;
                try {
                    const p = JSON.parse(r.responseText);
                    if (Number.isFinite(p?.joined) && p.joined > 0 && p.joined * 1000 <= Date.now()) { joinedMs = p.joined * 1000; evalCheck(); }
                } catch (_) {}
            }
        });
    }
}

function checkAutoDraw(cleanFen) {
    if (settings.autoDrawEnabled !== true || state.isBrowsingHistory || isPuzzlePage() || !isMultiplayerMode() || !isLiveGameActive()) return;
    const now = performance.now();
    if (state._autoDrawCheckAt && (now - state._autoDrawCheckAt) < 1200) return;
    state._autoDrawCheckAt = now;
    const parts = (cleanFen || "").split(" ");
    const ply = ((parseInt(parts[4]?.includes("+") ? parts[6] : parts[5], 10) || 1) - 1) * 2 + (parts[1] === "b" ? 1 : 0);
    // Never use an unknown or earlier position's evaluation for a draw action.
    const ev = getLatestEvalForYou(cleanFen, { requireCurrent: true });
    if (!Number.isFinite(ev)) return;
    const nonK = (parts[0] || "").replace(/[^qrbnpQRBNP]/g, "").length;
    const shouldAccept = ev <= -2.5 || (ply >= 56 && Math.abs(ev) <= 0.15);
    const shouldOffer = (!state._drawOfferedGameSeq || state._drawOfferedGameSeq !== state._gameSessionSeq) &&
        ((ply >= 36 && ev <= -6.0) || (ply >= 68 && nonK <= 6 && Math.abs(ev) <= 0.15));
    const simDraw = (typeof SimCursor !== "undefined" && typeof SimCursor?.clickElement === "function") ? SimCursor : null;
    if (state._playMoveInFlight || simDraw?._uiClickState?.tag === "draw") return;
    const drawSeq = state._gameSessionSeq;
    const canDrawNow = () => settings.autoDrawEnabled === true && !state.isBrowsingHistory && !isPuzzlePage() && isMultiplayerMode() && isLiveGameActive() && state._gameSessionSeq === drawSeq;
    const clickDrawEl = (target, onCancel = null) => {
        if (simDraw) {
            simDraw.clickElement(target, { tag: "draw", canClick: canDrawNow, onCancel });
            return;
        }
        if (!canDrawNow()) {
            if (typeof onCancel === "function") onCancel();
            return;
        }
        try { target.click(); } catch (_) {}
    };
    if (isCgSite()) {
        const acc = document.querySelector(".rcontrols .draw-yes, .rcontrols button.draw.glowing");
        if (acc && !acc.disabled && shouldAccept) {
            clickDrawEl(acc);
            return;
        }
        if (shouldOffer) {
            const offer = document.querySelector(".rcontrols button.draw:not(.active):not(.disabled)");
            if (offer && !offer.disabled) {
                state._drawOfferedGameSeq = drawSeq;
                clickDrawEl(offer, () => { if (state._drawOfferedGameSeq === drawSeq) state._drawOfferedGameSeq = null; });
            }
        }
    } else {
        const acc = document.querySelector('[data-cy="draw-accept-button"], button[aria-label*="Accept Draw" i]') ||
            Array.from(document.querySelectorAll(".draw-offer-component button, .live-game-buttons-component button")).find(b => /accept/i.test(b.textContent || "") && !/decline/i.test(b.textContent || ""));
        if (acc && !acc.disabled && shouldAccept) {
            clickDrawEl(acc);
            return;
        }
        if (shouldOffer) {
            const offer = isWcSite()
                ? document.querySelector("#offerDraw")
                : (document.querySelector('[data-cy="draw-button"], button[aria-label*="Offer Draw" i]') ||
                    Array.from(document.querySelectorAll(".live-game-buttons-component button")).find(b => /\bdraw\b/i.test(`${b.textContent || ""} ${b.getAttribute("aria-label") || ""}`) && !/decline|accept/i.test(b.textContent || "")));
            if (offer && !offer.disabled) {
                state._drawOfferedGameSeq = drawSeq;
                clickDrawEl(offer, () => { if (state._drawOfferedGameSeq === drawSeq) state._drawOfferedGameSeq = null; });
            }
        }
    }
}

Object.assign(exports, {
    finishFenTransition,
    getCcDomMoveInfo,
    checkAutoAbortLowGames,
    checkAutoDraw
});
