const { state, HUMAN_PRESETS, settings } = require("../core/state.js");
const { isIosDevice, isPuzzlePage, shouldLeadSimMouse, isHumanModeActive, isSilentOn, getActiveGame, isFairyVariantContext } = require("../core/config.js");
const { isAttackedBy, fenToBoard64 } = require("../chess/board-fen.js");
const { ChessMini } = require("../chess/chess-mini.js");
const { getClockTimesMs } = require("./clocks.js");
const { isBlunderGuardActive, hasGuardedGrades } = require("../visuals/grade-promo-visuals.js");
const { getMultiBestCount, buildCandidatesFromMultiPV, pickFocusMove } = require("../visuals/pv-multibest.js");
const { gmRequest } = require("../engines/cache-download.js");
const { triggerFallback } = require("../engines/loader.js");
const { analyzeBoardGeometry, getLatestEvalForYou, getEvalForYouFromPV, computeAutoSkillElo, smoothAutoSkillElo, getSkillReductionProfile, eloToHumanPreset, pickAutoSkillMove, computeHumanGradientDecision, avoidUnnecessaryRepetition, isCheckmateMove } = require("./human-gradient.js");
const analyze = (...args) => require("./dispatch.js").analyze(...args);
const getScrambleConfig = (...args) => require("./dispatch.js").getScrambleConfig(...args);
const isFlagOppActive = (...args) => require("./dispatch.js").isFlagOppActive(...args);
const computeSmartScrambleBudget = (...args) => require("./dispatch.js").computeSmartScrambleBudget(...args);
const computeClockPacing = (...args) => require("./dispatch.js").computeClockPacing(...args);
const formatLiveResult = (...args) => require("./dispatch.js").formatLiveResult(...args);
const processBestMove = (...args) => require("./dispatch.js").processBestMove(...args);
const updateUI = (...args) => require("../ui/update-ui.js").updateUI(...args);
const { t } = require("../i18n/index.js");

function prepareCloudHumanContext(fen, requestedDepth, maxApiDepth) {
    const isPz = isPuzzlePage();
    const game = getActiveGame();
    const clocks = (!isPz && (settings.humanMode || settings.scrambleMode || settings.flagOppMode)) ? getClockTimesMs(game, fen) : null;
    state.localStartClocks = clocks;
    state.localEval = null; state.localMate = null; state.localPV = null; state.localDepth = null;
    state.localMultiPV = {};

    const fParts = fen.split(" ");
    const fBoard = fParts[0] || "";
    const sideToMove = fParts[1] || "w";
    const fMoveNum = parseInt(fParts[5], 10) || 1;
    const fPly = (fMoveNum - 1) * 2 + (sideToMove === "b" ? 1 : 0);

    const myMs = clocks ? (sideToMove === "w" ? clocks.wMs : clocks.bMs) : 180000;
    const oppMs = clocks ? (sideToMove === "w" ? clocks.bMs : clocks.wMs) : 180000;
    const incMs = clocks ? clocks.incMs : 0;
    const effectiveMs = myMs + incMs * 16;
    const scr = getScrambleConfig();
    const isScramble = Boolean(!isPz && settings.scrambleMode && clocks && myMs <= scr.threshMs);
    const isFlagOpp = Boolean(!isPz && isFlagOppActive(clocks, sideToMove));
    const isFastSpam = isScramble || isFlagOpp;

    const b64Now = fenToBoard64(fen);
    const oppRecapturedUs = !!(state.lastOurTo && state.oppLastTo && state.lastOurTo === state.oppLastTo);
    const ourKingIdx = b64Now ? b64Now.indexOf(sideToMove === "w" ? "K" : "k") : -1;
    const oppGaveCheck = ourKingIdx >= 0 && isAttackedBy(b64Now, ourKingIdx, sideToMove !== "w");

    let onPlannedLine = false;
    let plannedReply = null;
    let oppDeviated = false;
    let surpriseBase = 0;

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

    const wMap = { q: 4, r: 2, b: 1, n: 1 };
    let mSum = 0;
    for (const ch of fBoard) { const w = wMap[ch.toLowerCase()]; if (w) mSum += w; }
    const matPhase = 1 - Math.min(24, mSum) / 24;
    const openingFactor = Math.exp(-Math.pow(fPly / 8, 2));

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
    const { paceMs, taper, fastScale } = computeClockPacing(effectiveMs, myMs, matPhase, scr, Boolean(clocks));
    const scrambleDrop = effectiveMs < 15000 ? Math.round((15000 - effectiveMs) / 3800) : 0;
    const legalLen = typeof game?.getLegalMoves === "function" ? game.getLegalMoves().length : 20;
    const useHuman = isHumanModeActive();
    let activeHumanElo = null;
    if (useHuman && settings.autoSkill) {
        activeHumanElo = smoothAutoSkillElo(computeAutoSkillElo(getLatestEvalForYou(fen)), "sf", { preview: true });
        state._activeAutoSkillElo = activeHumanElo;
    }
    const preset = (useHuman && settings.autoSkill)
        ? eloToHumanPreset(activeHumanElo)
        : (HUMAN_PRESETS[settings.humanPreset] || HUMAN_PRESETS.master);
    const depthAdj = useHuman ? preset.minDepthAdj : 0;
    const rawHumanMaxD = useHuman ? (preset.maxHumanDepth || maxApiDepth) : maxApiDepth;
    const humanMaxD = (useHuman && settings.autoSkill) ? Math.max(10, rawHumanMaxD) : rawHumanMaxD;
    const isFullSendCloud = settings.scramblePremoveMode === "fullsend";
    const scrBudgetCloud = computeSmartScrambleBudget(scr, myMs, isFullSendCloud, isFlagOpp);
    const scrCapD = isFullSendCloud ? 4 : scrBudgetCloud.maxDepth;

    let actualDepth = Math.min(requestedDepth, maxApiDepth, humanMaxD);
    if (isFlagOpp) {
        actualDepth = Math.min(actualDepth, 4);
    } else if (isScramble) {
        actualDepth = Math.min(actualDepth, scrCapD);
    } else if (useHuman) {
        const effCloudCap = Math.min(maxApiDepth, humanMaxD);
        const midTimeBoost = Math.round(timeDepthBonus * (1 - openingFactor * 0.65));
        const rawCloudD = onPlannedLine
            ? Math.round(10 + 2 * matPhase + Math.max(0, depthAdj - 1) + Math.min(4, midTimeBoost) - scrambleDrop)
            : Math.round(12 - 2.0 * openingFactor + 3 * Math.pow(matPhase, 1.2) + midTimeBoost - scrambleDrop + depthAdj);
        const taperedCloudD = (settings.humanMode && clocks)
            ? Math.round(rawCloudD * (1 - taper) + scrCapD * taper)
            : rawCloudD;
        actualDepth = Math.max(Math.min(4, effCloudCap), Math.min(effCloudCap, taperedCloudD));
    } else if (!isPz && settings.humanMode && clocks) {
        const rawMaxD = Math.round(14 + timeDepthBonus - 2 * scrambleDrop + 2 * matPhase);
        const taperedMaxD = Math.round(rawMaxD * (1 - taper * 0.65) + scrCapD * (taper * 0.65));
        actualDepth = Math.max(Math.min(8, maxApiDepth), Math.min(maxApiDepth, taperedMaxD));
    }

    const pNameNow = preset.name || settings.humanPreset || "master";
    const maxPVForPreset = (pNameNow === "hikaru" || pNameNow === "gm" || pNameNow === "stealth") ? 3 : 5;
    const bgNeedMultiCloud = Boolean(!isPz && isBlunderGuardActive(game) && hasGuardedGrades());
    const isFastBookOrForced = (!settings.showMultiBest && !bgNeedMultiCloud && fPly <= 2) || legalLen <= 1;

    if (isFastSpam) {
        actualDepth = Math.min(actualDepth, isFlagOpp ? 4 : scrCapD);
    } else if (clocks && myMs <= 22000 && incMs < 2000 && actualDepth > 8) {
        actualDepth = Math.min(actualDepth, 8);
    }
    const srCloud = getSkillReductionProfile();
    if (!isPz && !settings.autoSkill && srCloud.depthDrop > 0) {
        actualDepth = Math.max(4, actualDepth - srCloud.depthDrop);
    }
    const mbWant = (!isPz && !isSilentOn() && settings.showMultiBest) ? getMultiBestCount() : 1;
    const bgMultiWant = bgNeedMultiCloud
        ? Math.min(8, Math.max(mbWant + 4, 6))
        : 1;
    const effMbWant = Math.max(mbWant, bgMultiWant);
    const srMultiCloud = Boolean(!isPz && srCloud.level > 50);
    const focusActive = Boolean(!isPz && ((settings.engineFocus && settings.engineFocus !== "balanced") || settings.playInsufficientDraw));
    const needFocusMulti = !useHuman && ((!isPz && settings.autoSkill) || srMultiCloud || effMbWant > 1 || focusActive);
    const baseCloudPV = (!isPz && (settings.autoSkill || srMultiCloud || focusActive))
        ? (settings.engineFocus === "hyper_brilliant" ? 7 : (settings.engineFocus === "brilliant" ? 6 : 5))
        : effMbWant;
    const nonHumanPV = Math.max(effMbWant, baseCloudPV);
    const crunchLowClock = Boolean(useHuman && clocks && myMs <= 22000 && incMs < 2000);
    const midCrunch = Boolean(useHuman && clocks && myMs <= 35000 && incMs < 2000);
    const humanScrPV = (useHuman && !isFullSendCloud && scr.maxMs > 100 && myMs > 6000 && preset.critMissRate > 0) ? Math.min(2, maxPVForPreset) : 1;
    const scrWantPV = (isFullSendCloud || scr.maxMs <= 100 || (clocks && myMs <= 8000)) ? 1 : Math.max(mbWant, humanScrPV);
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
        ? Math.min(rawWantPV, Math.max(mbWant, isScramble ? 1 : (bgNeedMultiCloud ? Math.min(4, effMbWant) : 2)))
        : rawWantPV;

    const cmTargetCloudMPV = (!isPz && !isFastSpam)
        ? Math.min(7, require("../chess/checkmate-types.js").getMultiPvTargetForCheckmate(wantMultiPV, game))
        : wantMultiPV;
    const finalMultiPV = Math.min(cmTargetCloudMPV, Math.max(1, legalLen));
    const boardGeom = analyzeBoardGeometry(b64Now, sideToMove);

    state.searchTrace = {
        phase: "deep",
        fen,
        expectedMultiPV: finalMultiPV,
        timeDepthBonus,
        paceMs,
        taper,
        fastScale,
        openingFactor,
        matPhase,
        ply: fPly,
        legalCount: legalLen,
        b64: b64Now,
        side: sideToMove,
        hasClock: Boolean(clocks),
        isScramble,
        isFlagOpp,
        scrambleMaxMs: scr.maxMs,
        scrSearchMs: isScramble ? scrBudgetCloud.searchMs : 0,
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
        isTank: false,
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
        tier: null
    };

    return { actualDepth, wantMultiPV: finalMultiPV, clocks, game };
}

function parseCloudResultToPVEntry(item, sideToMove) {
    if (!item) return null;
    const mv = item.move || item.bestmove || item.lan;
    if (!mv) return null;
    const dNum = parseInt(item.depth, 10) || 12;
    const dbg = typeof item.debug === "string" ? item.debug : "";
    const selM = dbg.match(/\bseldepth (\d+)/);
    const nodesM = dbg.match(/\bnodes (\d+)/);
    const mpvM = dbg.match(/\bmultipv (\d+)/);
    const pvM = dbg.match(/\bpv (.*)/);

    const selD = selM ? parseInt(selM[1], 10) : dNum;
    const nodesVal = nodesM ? parseInt(nodesM[1], 10) : null;
    const mpvIdx = mpvM ? parseInt(mpvM[1], 10) : null;

    let pvStr = pvM ? pvM[1].trim() : "";
    const contArr = Array.isArray(item.continuationArr) ? item.continuationArr : [];
    if (!pvStr) {
        const fullArr = (contArr[0] === mv) ? contArr : [mv, ...contArr];
        pvStr = fullArr.join(" ");
    }

    const mateRaw = (item.mate !== null && item.mate !== undefined && item.mate !== "" && parseInt(item.mate, 10) !== 0)
        ? parseInt(item.mate, 10) : null;
    let type = "cp", whiteVal = 0, rawVal = 0, cpMover = 0;
    if (mateRaw !== null && !Number.isNaN(mateRaw)) {
        type = "mate";
        whiteVal = mateRaw;
        rawVal = (sideToMove === "b") ? -mateRaw : mateRaw;
        cpMover = rawVal > 0 ? (30000 - rawVal * 100) : (-30000 - rawVal * 100);
    } else {
        const cpWhite = (item.centipawns !== undefined && item.centipawns !== null && !Number.isNaN(parseInt(item.centipawns, 10)))
            ? parseInt(item.centipawns, 10)
            : Math.round((parseFloat(item.eval) || 0) * 100);
        whiteVal = cpWhite;
        rawVal = (sideToMove === "b") ? -cpWhite : cpWhite;
        cpMover = rawVal;
    }

    return {
        mpvIdx,
        entry: {
            depth: dNum,
            seldepth: selD,
            type,
            rawVal,
            whiteVal,
            cpMover,
            wdl: null,
            nodes: nodesVal,
            pv: pvStr,
            move: mv,
            evalPawns: item.eval,
            mate: mateRaw,
            continuationArr: contArr,
            winChance: item.winChance
        }
    };
}

function finalizeCloudHumanMove(fallbackObj, sentFEN, depth, duration) {
    if (sentFEN && sentFEN !== state.lastSentFEN) return;
    state.isThinking = false;
    const mpv = state.localMultiPV || {};
    const pv1 = mpv[1] || fallbackObj;
    let chosenMove = pv1?.move;
    let chosenEval = pv1?.evalPawns ?? (pv1 ? (pv1.whiteVal / 100).toFixed(2) : 0);
    let chosenMate = pv1?.mate ?? null;
    let chosenPV = pv1?.continuationArr?.length ? pv1.continuationArr : (pv1?.pv ? pv1.pv.split(" ") : null);
    let chosenWin = pv1?.winChance ?? null;
    let chosenDepth = pv1?.depth || depth;

    const useHuman = isHumanModeActive();
    const useHumanTiming = !isPuzzlePage() && Boolean(settings.humanMode);
    const applyHumanTiming = (ms, mv = "") => {
        const isScrNow = Boolean(state.searchTrace?.isScramble);
        const moveForLead = mv || chosenMove || state.currentBestMove || "";
        const simLeadMs = (shouldLeadSimMouse() && !isScrNow)
            ? (moveForLead ? require("./dispatch.js").estimateCursorTrajectoryMs(moveForLead, false).totalMs : (state._lastPlannedTrajMs || 180))
            : 0;
        const isWhiteStart = state.searchTrace?.ply === 0 && state.searchTrace?.side === "w" && !isScrNow;
        const minPostLead = isWhiteStart ? 450 : (isScrNow ? 0 : 120);
        state.moveTargetTime = state.analysisStartTime + Math.max(minPostLead, ms - simLeadMs);
        state.calculatedDelay = (Math.max(0, ms) / 1000).toFixed(2);
    };
    if (useHuman && chosenMove) {
        const tr = state.searchTrace;
        if (tr && !tr.tier) {
            tr.tier = tr.onPlannedLine ? "settled_early" : (tr.flipCount > 0 ? "volatile" : "deliberate");
        }
        const decision = computeHumanGradientDecision(chosenMove, mpv, sentFEN, state.localStartClocks, { pickMove: true });
        chosenMove = decision.move;
        if (decision.pvObj) {
            chosenMate = decision.pvObj.type === "mate" ? decision.pvObj.whiteVal : null;
            chosenEval = decision.pvObj.type === "mate" ? null : (decision.pvObj.whiteVal / 100).toFixed(2);
            chosenWin = decision.pvObj.winChance ?? chosenWin;
            if (decision.pvObj.continuationArr?.length) chosenPV = decision.pvObj.continuationArr;
            else if (decision.pvObj.pv) chosenPV = decision.pvObj.pv.split(" ");
            chosenDepth = decision.pvObj.depth || chosenDepth;
        }
        const cmPickCloudH = require("../chess/checkmate-types.js").pickCheckmateTargetMove(chosenMove, mpv, sentFEN, { game: getActiveGame() });
        if (cmPickCloudH && cmPickCloudH.move) {
            chosenMove = cmPickCloudH.move;
            chosenMate = cmPickCloudH.type === "mate" ? cmPickCloudH.whiteVal : null;
            chosenEval = cmPickCloudH.type === "mate" ? null : (cmPickCloudH.whiteVal / 100).toFixed(2);
            chosenWin = cmPickCloudH.winChance ?? chosenWin;
            if (cmPickCloudH.continuationArr?.length) chosenPV = cmPickCloudH.continuationArr;
            else if (cmPickCloudH.pv) chosenPV = cmPickCloudH.pv.split(" ");
            if (state._lastCmTargetTag) state.lastTelemetryTag = state._lastCmTargetTag;
        }
        if (useHumanTiming) applyHumanTiming(decision.targetTotalMs, chosenMove);
    } else if (!isPuzzlePage() && !useHuman && chosenMove) {
        const srCur = getSkillReductionProfile();
        let picked = null;
        if (srCur.skipMoveMod) {
            picked = pv1 || null;
        } else if (settings.autoSkill) {
            const snapEv = getLatestEvalForYou(sentFEN, { requireCurrent: true });
            const evForYou = snapEv !== null ? snapEv : getEvalForYouFromPV(pv1, sentFEN);
            const autoElo = smoothAutoSkillElo(computeAutoSkillElo(evForYou), "sf");
            state._activeAutoSkillElo = autoElo;
            state._activeAutoSkillEval = evForYou;
            picked = pickAutoSkillMove(chosenMove, mpv, sentFEN, autoElo, evForYou);
        } else if (srCur.level > 50 && Object.keys(mpv).length > 1) {
            picked = pickAutoSkillMove(chosenMove, mpv, sentFEN, Math.max(600, 1800 - srCur.eloDrop * 2));
        } else if ((settings.engineFocus && settings.engineFocus !== "balanced") || settings.playInsufficientDraw) {
            picked = pickFocusMove(chosenMove, mpv, sentFEN);
        } else {
            picked = avoidUnnecessaryRepetition(chosenMove, mpv, sentFEN);
        }
        const cmPickCloud = require("../chess/checkmate-types.js").pickCheckmateTargetMove(chosenMove, mpv, sentFEN, { game: getActiveGame() });
        if (cmPickCloud && cmPickCloud.move) {
            picked = cmPickCloud;
            if (state._lastCmTargetTag) state.lastTelemetryTag = state._lastCmTargetTag;
        }
        if (picked && picked.move) {
            chosenMove = picked.move;
            chosenMate = picked.type === "mate" ? picked.whiteVal : null;
            chosenEval = picked.type === "mate" ? null : (picked.whiteVal / 100).toFixed(2);
            chosenWin = picked.winChance ?? chosenWin;
            if (picked.continuationArr?.length) chosenPV = picked.continuationArr;
            else if (picked.pv) chosenPV = picked.pv.split(" ");
        }
        if (useHumanTiming) {
            const tr = state.searchTrace;
            if (tr && !tr.tier) {
                tr.tier = tr.onPlannedLine ? "settled_early" : (tr.flipCount > 0 ? "volatile" : "deliberate");
            }
            const timingDecision = computeHumanGradientDecision(chosenMove, mpv, sentFEN, state.localStartClocks, { pickMove: false });
            applyHumanTiming(timingDecision.targetTotalMs, chosenMove);
        }
    }
    state.lastCandidates = buildCandidatesFromMultiPV(mpv, sentFEN, chosenMove);
    if (!isPuzzlePage() && isBlunderGuardActive() && hasGuardedGrades() && sentFEN && chosenMove) {
        const mvExec = require("../automation/move-executor.js");
        const bgChk = mvExec.checkBlunderGuard(chosenMove, sentFEN, { cand: state.lastCandidates[0], allCands: state.lastCandidates });
        if (bgChk.triggered) {
            const safeAlt = mvExec.findSafeUnguardedMove(sentFEN, chosenMove, state.lastCandidates);
            if (safeAlt?.move) {
                chosenMove = safeAlt.move;
                if (safeAlt.pvObj) {
                    chosenMate = safeAlt.pvObj.type === "mate" ? safeAlt.pvObj.whiteVal : null;
                    chosenEval = safeAlt.pvObj.type === "mate" ? null : (typeof safeAlt.pvObj.whiteVal === "number" ? (safeAlt.pvObj.whiteVal / 100).toFixed(2) : chosenEval);
                    chosenWin = safeAlt.pvObj.winChance ?? chosenWin;
                    if (safeAlt.pvObj.continuationArr?.length) chosenPV = safeAlt.pvObj.continuationArr;
                    else if (safeAlt.pvObj.pv) chosenPV = safeAlt.pvObj.pv.split(" ");
                    else chosenPV = [chosenMove];
                    chosenDepth = safeAlt.pvObj.depth || chosenDepth;
                } else {
                    chosenPV = [chosenMove];
                }
                state.lastOurTo = chosenMove.slice(2, 4);
                if (state._lastPlayedAnalyzedFen === sentFEN) state._lastPlayedAnalyzedMove = chosenMove;
                state.lastCandidates = buildCandidatesFromMultiPV(mpv, sentFEN, chosenMove);
            }
        }
    }

    processBestMove(chosenMove, chosenEval, chosenMate, chosenPV, chosenWin, duration, chosenDepth, true);
    updateUI();
}

const CLOUD_APIS = ["chessapi", "chessvox", "sfonline"];
const CLOUD_API_LABELS = {
    chessapi: "chess-api.com",
    chessvox: "chessvox.com",
    sfonline: "stockfish.online",
    tablebase: "tablebase.lichess.ovh"
};

function countFenPieces(fen) {
    const b = (fen || "").split(" ")[0] || "";
    let n = 0;
    for (let i = 0; i < b.length; i++) {
        const c = b.charCodeAt(i);
        if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122)) n++;
    }
    return n;
}

function getCloudTimeoutMs(clocks, fen, isWs = false) {
    if (state.searchTrace?.isFlagOpp) return isWs ? 360 : 300;
    if (state.searchTrace?.isScramble) {
        if (settings.scramblePremoveMode === "fullsend") return isWs ? 360 : 300;
        const smartMs = Number(state.searchTrace?.scrSearchMs) || 350;
        return Math.max(isWs ? 420 : 360, Math.min(1800, Math.round(smartMs + (isWs ? 260 : 200))));
    }
    if (!clocks) return isWs ? 3000 : 2600;
    const side = (fen?.split(" ")[1]) || "w";
    const myMs = side === "w" ? clocks.wMs : clocks.bMs;
    if (myMs <= 12000) return isWs ? 900 : 750;
    if (myMs <= 20000) return isWs ? 1600 : 1350;
    if (myMs <= 60000) return isWs ? 2400 : 2000;
    return isWs ? 4200 : 3500;
}

function parseRetryAfterMs(res, defMs = 45000) {
    try {
        const hdrs = String(res?.responseHeaders || "");
        const m = hdrs.match(/^retry-after:\s*(\d+)/im);
        if (m) return Math.min(120000, Math.max(10000, parseInt(m[1], 10) * 1000));
    } catch (_) {}
    return defMs;
}

function pickNextCloudApi(tried) {
    const now = performance.now();
    const cur = CLOUD_APIS.includes(state.activeCloudApi) ? state.activeCloudApi : "chessapi";
    const order = [cur, ...CLOUD_APIS.filter(a => a !== cur)];
    const candidates = order.filter(a => !tried.has(a));
    if (!candidates.length) return null;
    const ready = candidates.find(a => now >= (state.cloudCooldowns?.[a] || 0));
    if (ready) return ready;
    return candidates.sort((a, b) => (state.cloudCooldowns?.[a] || 0) - (state.cloudCooldowns?.[b] || 0))[0];
}

function canCloudFallbackInLocal() {
    if (isPuzzlePage()) return true;
    if (settings.engineMode !== "local") return true;
    if (isFairyVariantContext(getActiveGame())) return false;
    if (state.localEngine && state.engineStatus === "ready") return false;
    return Boolean(
        !state.engineLoadingInProgress &&
        state.engineStatus !== "loading" &&
        (state._localCloudFallbackActive || isIosDevice() || state.engineStatus === "error")
    );
}

function analyzeCloud(finalFEN, depth, isRetry) {
    if (!canCloudFallbackInLocal()) return;
    if (!isPuzzlePage() && settings.engineMode === "local") state._localCloudFallbackActive = true;
    const ctx = prepareCloudHumanContext(finalFEN, depth, 18);
    const tried = new Set();
    const now = performance.now();
    const canTablebase = Boolean(
        !isPuzzlePage() &&
        !(state.searchTrace?.isScramble || state.searchTrace?.isFlagOpp) &&
        !(settings.searchMoves || "").trim() &&
        countFenPieces(finalFEN) <= 7 &&
        now >= (state.cloudCooldowns?.tablebase || 0)
    );
    if (canTablebase) {
        analyzeTablebase(finalFEN, ctx, () => {
            if (finalFEN !== state.lastSentFEN || !canCloudFallbackInLocal()) return;
            dispatchCloudApi(finalFEN, depth, isRetry, tried, ctx);
        });
        return;
    }
    dispatchCloudApi(finalFEN, depth, isRetry, tried, ctx);
}

function dispatchCloudApi(finalFEN, depth, isRetry, tried, ctx) {
    if (finalFEN !== state.lastSentFEN || !canCloudFallbackInLocal()) return;
    const api = pickNextCloudApi(tried);
    if (!api) {
        triggerFallback();
        return;
    }
    state.activeCloudApi = api;
    const label = CLOUD_API_LABELS[api];
    state.lastLiveResult = formatLiveResult("...", { text: isRetry ? `${t("retryingLbl")} (${label})...` : `${label}...`, color: "#58a6ff" }, "", t("analyzingDots"));
    updateUI();

    const onFail = (reason, cooldownMs = 45000) => {
        if (finalFEN !== state.lastSentFEN || !canCloudFallbackInLocal()) return;
        tried.add(api);
        if (!state.cloudCooldowns) state.cloudCooldowns = {};
        state.cloudCooldowns[api] = performance.now() + cooldownMs;
        const next = pickNextCloudApi(tried);
        if (next) {
            state.activeCloudApi = next;
            state.lastLiveResult = formatLiveResult("!", { text: `${label} ${t("failedArrow")} -> ${CLOUD_API_LABELS[next]}`, color: "#d29922" }, "", reason || t("switchingEndpoint"));
            updateUI();
            dispatchCloudApi(finalFEN, depth, isRetry, tried, ctx);
        } else {
            triggerFallback();
        }
    };

    if (api === "chessapi") analyzeChessApi(finalFEN, ctx, isRetry, onFail);
    else if (api === "chessvox") analyzeChessVox(finalFEN, ctx, onFail);
    else analyzeSFOnlineFast(finalFEN, ctx, onFail);
}

function analyzeTablebase(finalFEN, ctx, onMiss) {
    let aborted = false;
    const url = `https://tablebase.lichess.ovh/standard?fen=${encodeURIComponent(finalFEN)}`;
    state.lastLiveResult = formatLiveResult("...", { text: "tablebase.lichess.ovh...", color: "#58a6ff" }, "", t("checkingTb"));
    updateUI();

    const req = gmRequest({
        method: "GET", url,
        headers: { "Accept": "application/json" },
        timeout: 1400,
        onload: (res) => {
            if (aborted || finalFEN !== state.lastSentFEN || !canCloudFallbackInLocal()) return;
            if (res.status === 429) {
                if (!state.cloudCooldowns) state.cloudCooldowns = {};
                state.cloudCooldowns.tablebase = performance.now() + parseRetryAfterMs(res, 60000);
                onMiss();
                return;
            }
            if (res.status !== 200) { onMiss(); return; }
            try {
                const data = JSON.parse(res.responseText);
                if (!data || !data.category || data.category === "unknown" || !Array.isArray(data.moves) || !data.moves.length) {
                    onMiss();
                    return;
                }
                const sideToMove = (finalFEN.split(" ")[1] || "w");
                const limit = Math.max(1, ctx.wantMultiPV || 1);
                state.localMultiPV = {};
                const topMoves = data.moves.slice(0, limit);
                topMoves.forEach((mv, idx) => {
                    if (!mv?.uci) return;
                    const cat = mv.category || "draw";
                    let type = "cp", rawVal = 0, whiteVal = 0, cpMover = 0, mateVal = null;
                    if (cat === "loss" || cat === "syzygy-loss") {
                        if (typeof mv.dtm === "number") {
                            mateVal = Math.max(1, Math.ceil((Math.abs(mv.dtm) + 1) / 2));
                            type = "mate";
                            rawVal = mateVal;
                            whiteVal = sideToMove === "b" ? -mateVal : mateVal;
                            cpMover = 30000 - mateVal * 100;
                        } else {
                            cpMover = Math.max(800, 2500 - Math.abs(mv.dtz || 0) * 5);
                            rawVal = cpMover;
                            whiteVal = sideToMove === "b" ? -cpMover : cpMover;
                        }
                    } else if (cat === "win" || cat === "syzygy-win") {
                        if (typeof mv.dtm === "number") {
                            mateVal = -Math.max(1, Math.ceil((Math.abs(mv.dtm) + 1) / 2));
                            type = "mate";
                            rawVal = mateVal;
                            whiteVal = sideToMove === "b" ? -mateVal : mateVal;
                            cpMover = -30000 + Math.abs(mateVal) * 100;
                        } else {
                            cpMover = -Math.max(800, 2500 - Math.abs(mv.dtz || 0) * 5);
                            rawVal = cpMover;
                            whiteVal = sideToMove === "b" ? -cpMover : cpMover;
                        }
                    } else if (cat === "maybe-loss") {
                        cpMover = 350; rawVal = 350; whiteVal = sideToMove === "b" ? -350 : 350;
                    } else if (cat === "maybe-win") {
                        cpMover = -350; rawVal = -350; whiteVal = sideToMove === "b" ? 350 : -350;
                    }
                    state.localMultiPV[idx + 1] = {
                        depth: 18,
                        seldepth: 18,
                        type,
                        rawVal,
                        whiteVal,
                        cpMover,
                        wdl: null,
                        nodes: null,
                        pv: mv.uci,
                        move: mv.uci,
                        evalPawns: type === "mate" ? null : (whiteVal / 100).toFixed(2),
                        mate: type === "mate" ? whiteVal : null,
                        continuationArr: [mv.uci]
                    };
                });
                if (!state.localMultiPV[1]?.move) { onMiss(); return; }
                state.lastCloudSource = "tablebase.lichess.ovh";
                const dur = ((performance.now() - state.analysisStartTime) / 1000).toFixed(2);
                finalizeCloudHumanMove(state.localMultiPV[1], finalFEN, "Syzygy", dur);
            } catch (_) {
                onMiss();
            }
        },
        onerror: () => {
            if (aborted) return;
            if (!state.cloudCooldowns) state.cloudCooldowns = {};
            state.cloudCooldowns.tablebase = performance.now() + 30000;
            onMiss();
        },
        ontimeout: () => {
            if (aborted) return;
            if (!state.cloudCooldowns) state.cloudCooldowns = {};
            state.cloudCooldowns.tablebase = performance.now() + 20000;
            onMiss();
        }
    });
    state.currentCloudRequest = {
        abort: () => {
            aborted = true;
            try { req?.abort(); } catch (_) {}
        }
    };
}

function analyzeChessApi(finalFEN, ctx, isRetry, onFail) {
    const actualDepth = ctx.actualDepth;
    const wantMultiPV = ctx.wantMultiPV;
    const wsReady = performance.now() >= (state._cloudWsCooldownUntil || 0);
    if (wantMultiPV > 1 && wsReady && typeof WebSocket !== "undefined") {
        analyzeCloudWS(finalFEN, actualDepth, wantMultiPV, isRetry, ctx, () => {
            if (finalFEN !== state.lastSentFEN || !canCloudFallbackInLocal()) return;
            state._cloudWsCooldownUntil = performance.now() + 90000;
            analyzeCloudPost(finalFEN, actualDepth, wantMultiPV, isRetry, ctx, onFail);
        }, onFail);
    } else {
        analyzeCloudPost(finalFEN, actualDepth, wantMultiPV, isRetry, ctx, onFail);
    }
}

function analyzeCloudWS(finalFEN, actualDepth, wantMultiPV, isRetry, ctx, fallbackToPost, onFail) {
    let ws = null;
    let settled = false;
    let gotBestmove = false;
    let connTimer = null;
    let settleTimer = null;
    let totalTimer = null;
    const sideToMove = (finalFEN.split(" ")[1] || "w");
    const taskId = Math.random().toString(36).substring(7);
    const byDepthMoveMap = {};

    const cleanup = () => {
        if (connTimer) { clearTimeout(connTimer); connTimer = null; }
        if (settleTimer) { clearTimeout(settleTimer); settleTimer = null; }
        if (totalTimer) { clearTimeout(totalTimer); totalTimer = null; }
        if (ws) {
            ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null;
            try { if (ws.readyState === 0 || ws.readyState === 1) ws.close(); } catch (_) {}
            ws = null;
        }
    };

    const finishWS = () => {
        if (settled) return;
        settled = true;
        cleanup();
        const byMove = new Map();
        for (const p of Object.values(state.localMultiPV)) {
            if (!p || !p.move) continue;
            const prev = byMove.get(p.move);
            if (!prev || p.depth >= prev.depth) byMove.set(p.move, p);
        }
        const pvList = Array.from(byMove.values()).sort((a, b) => b.cpMover - a.cpMover);
        if (!pvList.length) {
            fallbackToPost();
            return;
        }
        state.localMultiPV = {};
        pvList.forEach((p, idx) => { state.localMultiPV[idx + 1] = p; });
        state.lastCloudSource = "chess-api.com";
        const dur = ((performance.now() - state.analysisStartTime) / 1000).toFixed(2);
        finalizeCloudHumanMove(state.localMultiPV[1], finalFEN, actualDepth, dur);
    };

    const triggerPostFallback = () => {
        if (settled) return;
        settled = true;
        cleanup();
        fallbackToPost();
    };

    state.currentCloudRequest = { abort: () => { settled = true; cleanup(); } };

    try {
        ws = new WebSocket("wss://chess-api.com/v1");
    } catch (_) {
        triggerPostFallback();
        return;
    }

    const myMs = ctx.clocks ? (sideToMove === "w" ? ctx.clocks.wMs : ctx.clocks.bMs) : 60000;
    connTimer = setTimeout(() => triggerPostFallback(), (state.searchTrace?.isFlagOpp || (state.searchTrace?.isScramble && settings.scramblePremoveMode === "fullsend")) ? 220 : (state.searchTrace?.isScramble ? 420 : (myMs <= 60000 ? 700 : 950)));
    totalTimer = setTimeout(() => {
        if (settled) return;
        if (state.localMultiPV?.[1]?.move) finishWS();
        else {
            settled = true;
            cleanup();
            onFail("chess-api WS timeout", 45000);
        }
    }, getCloudTimeoutMs(ctx.clocks, finalFEN, true));

    ws.onopen = () => {
        if (settled) return;
        if (connTimer) { clearTimeout(connTimer); connTimer = null; }
        const scrThink = (state.searchTrace?.isScramble || state.searchTrace?.isFlagOpp)
            ? ((state.searchTrace?.isFlagOpp || settings.scramblePremoveMode === "fullsend") ? 10 : Math.min(90, Math.max(25, Math.round((state.searchTrace.scrSearchMs || state.searchTrace.scrambleMaxMs || 400) * 0.14))))
            : ((!isPuzzlePage() && settings.maxThinkingTime > 0) ? Math.min(settings.maxThinkingTime, 100) : 90);
        const payload = {
            fen: finalFEN,
            depth: actualDepth,
            variants: wantMultiPV,
            maxThinkingTime: scrThink,
            taskId
        };
        if (!isPuzzlePage() && settings.searchMoves.trim()) payload.searchmoves = settings.searchMoves.trim();
        if (ws && ws.readyState === 1) {
            try { ws.send(JSON.stringify(payload)); } catch (_) { triggerPostFallback(); }
        } else {
            triggerPostFallback();
        }
    };

    ws.onmessage = (ev) => {
        if (settled || finalFEN !== state.lastSentFEN || !canCloudFallbackInLocal()) return;
        let data;
        try { data = JSON.parse(ev.data); } catch (_) { return; }
        if (!data || data.error || data.status === "error") {
            const errText = data?.error || data?.message || "";
            if (errText.includes("HIGH_USAGE")) {
                settled = true;
                cleanup();
                onFail("chess-api HIGH_USAGE", 65000);
                return;
            }
            triggerPostFallback();
            return;
        }
        if (data.type === "info") return;
        const parsed = parseCloudResultToPVEntry(data, sideToMove);
        if (!parsed) return;

        const { mpvIdx, entry } = parsed;
        const dNum = entry.depth;
        if (!byDepthMoveMap[dNum]) byDepthMoveMap[dNum] = [];
        let rank = mpvIdx;
        if (!rank) {
            const existingIdx = byDepthMoveMap[dNum].findIndex(m => m === entry.move);
            if (existingIdx !== -1) rank = existingIdx + 1;
            else {
                byDepthMoveMap[dNum].push(entry.move);
                rank = byDepthMoveMap[dNum].length;
            }
        }
        if (rank <= wantMultiPV) state.localMultiPV[rank] = entry;

        const tr = state.searchTrace;
        if (tr) {
            if (!tr.snapshotsByDepth[dNum]) tr.snapshotsByDepth[dNum] = {};
            tr.snapshotsByDepth[dNum][rank] = entry;
            if (rank === 1) {
                let prevMove = null;
                for (let k = dNum - 1; k >= 1; k--) {
                    if (tr.movesByDepth[k]) { prevMove = tr.movesByDepth[k]; break; }
                }
                if (prevMove && prevMove !== entry.move) {
                    tr.flipCount++;
                    tr.lastFlipDepth = dNum;
                }
                const prevEval = tr.evalByDepth[dNum - 1];
                const evalDelta = (typeof prevEval === "number") ? Math.abs(entry.cpMover - prevEval) : 0;
                const flipAdd = (prevMove && prevMove !== entry.move) ? 35 : 0;
                tr.volatilityIntegral = (tr.volatilityIntegral || 0) + dNum * (flipAdd + Math.min(200, evalDelta)) * 0.08;
                tr.movesByDepth[dNum] = entry.move;
                tr.evalByDepth[dNum] = entry.cpMover;
                tr.seldepthByDepth[dNum] = entry.seldepth;
                if (entry.nodes !== null) tr.nodesByDepth[dNum] = entry.nodes;
                tr.lastCompletedDepth = dNum;
                const refEval = tr.evalByDepth[Math.max(1, dNum - 3)];
                if (typeof refEval === "number") {
                    tr.maxEvalSwing = Math.max(tr.maxEvalSwing, Math.abs(entry.cpMover - refEval));
                }
            }
        }

        if (data.type === "bestmove" || (isHumanModeActive() && rank === 1 && (
            (entry.type === "mate" && entry.rawVal === 1 && dNum >= 2) ||
            isCheckmateMove(finalFEN, entry.move)
        ))) {
            gotBestmove = true;
            finishWS();
        } else if (dNum >= actualDepth && Object.keys(state.localMultiPV).length >= wantMultiPV && !settleTimer) {
            settleTimer = setTimeout(() => { if (!settled) { gotBestmove = true; finishWS(); } }, 200);
        }
    };

    ws.onerror = () => {
        if (!gotBestmove) triggerPostFallback();
    };
    ws.onclose = () => {
        if (!settled && !gotBestmove) {
            if (state.localMultiPV?.[1]?.move) finishWS();
            else triggerPostFallback();
        }
    };
}

function analyzeCloudPost(finalFEN, actualDepth, wantMultiPV, isRetry, ctx, onFail) {
    let aborted = false;
    let activeReq = null;
    state.currentCloudRequest = {
        abort: () => {
            aborted = true;
            try { activeReq?.abort(); } catch (_) {}
        }
    };

    const scrThink = (state.searchTrace?.isScramble || state.searchTrace?.isFlagOpp)
        ? ((state.searchTrace?.isFlagOpp || settings.scramblePremoveMode === "fullsend") ? 10 : Math.min(90, Math.max(25, Math.round((state.searchTrace.scrSearchMs || state.searchTrace.scrambleMaxMs || 400) * 0.14))))
        : ((!isPuzzlePage() && settings.maxThinkingTime > 0) ? Math.min(settings.maxThinkingTime, 100) : 90);
    const payload = {
        fen: finalFEN,
        depth: actualDepth,
        maxThinkingTime: scrThink,
        taskId: Math.random().toString(36).substring(7),
    };
    if (wantMultiPV > 1) payload.variants = wantMultiPV;
    if (!isPuzzlePage() && settings.searchMoves.trim()) payload.searchmoves = settings.searchMoves.trim();

    const reqTimeout = getCloudTimeoutMs(ctx.clocks, finalFEN, false);
    activeReq = gmRequest({
        method: "POST", url: "https://chess-api.com/v1",
        headers: { "Content-Type": "application/json" },
        data: JSON.stringify(payload), timeout: reqTimeout,
        onload: (res) => {
            if (!aborted) handleCloudResponse(res, finalFEN, actualDepth, isRetry, wantMultiPV, ctx, () => aborted, (r) => { activeReq = r; }, onFail);
        },
        onerror: () => { if (!aborted) onFail("chess-api network error", 45000); },
        ontimeout: () => { if (!aborted) onFail(`chess-api timeout (${(reqTimeout / 1000).toFixed(1)}s)`, 45000); },
    });
}

function analyzeSFOnlineFast(finalFEN, ctx, onFail) {
    let aborted = false;
    const actualDepth = Math.min(15, Math.max(1, ctx.actualDepth));
    const url = `https://stockfish.online/api/s/v2.php?fen=${encodeURIComponent(finalFEN)}&depth=${actualDepth}&mode=bestmove`;
    const reqTimeout = getCloudTimeoutMs(ctx.clocks, finalFEN, false);
    const req = gmRequest({
        method: "GET", url, timeout: reqTimeout,
        onload: (res) => {
            if (aborted || finalFEN !== state.lastSentFEN || !canCloudFallbackInLocal()) return;
            if (res.status === 429) { onFail("stockfish.online 429", parseRetryAfterMs(res, 60000)); return; }
            if (res.status !== 200) { onFail(`stockfish.online HTTP ${res.status}`, 45000); return; }
            try {
                const data = JSON.parse(res.responseText);
                if (!data?.success || !data?.bestmove) { onFail("stockfish.online empty response", 45000); return; }
                const bestMove = data.bestmove.split(" ")[1] || data.bestmove;
                const duration = ((performance.now() - state.analysisStartTime) / 1000).toFixed(2);
                const sideToMove = (finalFEN.split(" ")[1] || "w");
                const contArr = data.continuation ? data.continuation.split(" ") : [];
                const parsed = parseCloudResultToPVEntry({
                    move: bestMove,
                    eval: data.evaluation,
                    mate: data.mate,
                    depth: actualDepth,
                    continuationArr: contArr
                }, sideToMove);
                if (!parsed) { onFail("stockfish.online parse error", 45000); return; }
                state.localMultiPV = { 1: parsed.entry };
                state.lastCloudSource = "stockfish.online";
                finalizeCloudHumanMove(parsed.entry, finalFEN, actualDepth, duration);
            } catch (_) {
                onFail("stockfish.online JSON error", 45000);
            }
        },
        onerror: () => { if (!aborted) onFail("stockfish.online network error", 45000); },
        ontimeout: () => { if (!aborted) onFail(`stockfish.online timeout (${(reqTimeout / 1000).toFixed(1)}s)`, 45000); },
    });
    state.currentCloudRequest = {
        abort: () => {
            aborted = true;
            try { req?.abort(); } catch (_) {}
        }
    };
}

function analyzeChessVox(finalFEN, ctx, onFail) {
    let aborted = false;
    const voxDepth = Math.min(16, Math.max(1, ctx.actualDepth));
    const url = `https://chessvox.com/api/v1/best-move?fen=${encodeURIComponent(finalFEN)}&depth=${voxDepth}`;
    const reqTimeout = getCloudTimeoutMs(ctx.clocks, finalFEN, false);
    const toUciFromSan = (fenStr, tok) => {
        if (!tok) return null;
        if (/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(tok)) return tok.toLowerCase();
        try {
            const cm = new ChessMini(fenStr);
            const legals = cm.genLegalMoves();
            const prevB = cm.fen();
            if (!cm.moveSAN(tok)) return null;
            const afterBoard = cm.fen().split(" ")[0];
            for (const lm of legals) {
                const p = new ChessMini(prevB);
                p.commitMove(lm);
                if (p.fen().split(" ")[0] === afterBoard) return lm.from + lm.to + (lm.promotion || "");
            }
        } catch (_) {}
        return null;
    };
    const req = gmRequest({
        method: "GET", url,
        headers: { "Accept": "application/json" },
        timeout: reqTimeout,
        onload: (res) => {
            if (aborted || finalFEN !== state.lastSentFEN || !canCloudFallbackInLocal()) return;
            if (res.status === 429) { onFail("chessvox.com 429", parseRetryAfterMs(res, 35000)); return; }
            if (res.status !== 200) { onFail(`chessvox.com HTTP ${res.status}`, 45000); return; }
            try {
                const data = JSON.parse(res.responseText);
                if (!data || data.error) { onFail(data?.error || "chessvox.com error", 45000); return; }
                const sideToMove = (finalFEN.split(" ")[1] || "w");
                const isBlackTurn = (data.sideToMove === "black") || (sideToMove === "b");
                const rawMove = data.bestMove?.uci || data.uci || data.best_move?.uci ||
                    (typeof data.bestMove === "string" ? data.bestMove : null) ||
                    (typeof data.best_move === "string" ? data.best_move : null) ||
                    data.move || data.san || null;
                const bestMove = toUciFromSan(finalFEN, rawMove);
                if (!bestMove) { onFail("chessvox.com missing move", 45000); return; }

                const rawMateIn = (data.mateIn !== undefined && data.mateIn !== null) ? parseInt(data.mateIn, 10) : NaN;
                let mateVal = (Number.isFinite(rawMateIn) && rawMateIn !== 0)
                    ? (isBlackTurn ? -rawMateIn : rawMateIn)
                    : (data.mate ?? data.evaluation?.mate ?? data.score?.mate ?? data.eval?.mate ?? null);

                let cpWhite = (typeof data.scoreCp === "number" && !Number.isNaN(data.scoreCp))
                    ? (isBlackTurn ? -data.scoreCp : data.scoreCp)
                    : (data.centipawns ?? data.cp ?? data.evaluation?.centipawns ?? data.evaluation?.cp ?? data.score?.cp ?? null);

                let evalPawns = null;
                if (cpWhite === null || cpWhite === undefined) {
                    const rawEv = data.evaluation?.pawns ?? data.evaluation ?? data.eval ?? data.score?.pawns ?? data.score ?? null;
                    if (typeof rawEv === "number" && !Number.isNaN(rawEv)) {
                        evalPawns = rawEv;
                        cpWhite = Math.round(rawEv * 100);
                    } else if (typeof rawEv === "string") {
                        const mM = rawEv.trim().match(/^([+-])?M(\d+)$/i);
                        if (mM && mateVal === null) {
                            mateVal = (mM[1] === "-" ? -1 : 1) * parseInt(mM[2], 10);
                        } else {
                            const f = parseFloat(rawEv);
                            if (!Number.isNaN(f)) {
                                evalPawns = f;
                                cpWhite = Math.round(f * 100);
                            }
                        }
                    }
                } else {
                    evalPawns = (cpWhite / 100).toFixed(2);
                }

                const rawLine = data.pv?.uci || data.uciLine || data.uci_line || data.pv || data.mainLine?.uci || data.main_line?.uci ||
                    (typeof data.mainLine === "string" ? data.mainLine : null) ||
                    (typeof data.main_line === "string" ? data.main_line : null) ||
                    data.line || data.continuation || null;
                let contArr = [];
                if (Array.isArray(rawLine)) contArr = rawLine.filter(x => typeof x === "string" && /^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(x)).map(x => x.toLowerCase());
                else if (typeof rawLine === "string") contArr = rawLine.trim().split(/\s+/).filter(x => /^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(x)).map(x => x.toLowerCase());
                if (!contArr.length || contArr[0] !== bestMove) contArr = [bestMove, ...contArr.filter(x => x !== bestMove)];

                const parsed = parseCloudResultToPVEntry({
                    move: bestMove,
                    centipawns: cpWhite,
                    eval: evalPawns,
                    mate: mateVal,
                    depth: parseInt(data.depth, 10) || voxDepth,
                    continuationArr: contArr
                }, sideToMove);
                if (!parsed) { onFail("chessvox.com parse error", 45000); return; }
                state.localMultiPV = { 1: parsed.entry };
                state.lastCloudSource = "chessvox.com";
                const duration = ((performance.now() - state.analysisStartTime) / 1000).toFixed(2);
                finalizeCloudHumanMove(parsed.entry, finalFEN, parsed.entry.depth, duration);
            } catch (_) {
                onFail("chessvox.com JSON error", 45000);
            }
        },
        onerror: () => { if (!aborted) onFail("chessvox.com network error", 45000); },
        ontimeout: () => { if (!aborted) onFail(`chessvox.com timeout (${(reqTimeout / 1000).toFixed(1)}s)`, 45000); },
    });
    state.currentCloudRequest = {
        abort: () => {
            aborted = true;
            try { req?.abort(); } catch (_) {}
        }
    };
}

function handleCloudResponse(response, sentFEN, depth, isRetry, wantMultiPV = 1, ctx = null, isAborted = () => false, setActiveReq = () => {}, onFail = () => triggerFallback()) {
    if (isAborted() || (sentFEN && sentFEN !== state.lastSentFEN) || !canCloudFallbackInLocal()) return;
    const respText = typeof response?.responseText === "string" ? response.responseText : "";
    if (respText.includes("HIGH_USAGE") || response?.status === 429) {
        onFail("chess-api rate limited", parseRetryAfterMs(response, 65000));
        return;
    }
    try {
        if (response.status !== 200) throw new Error(`HTTP ${response.status}`);
        const rawData = JSON.parse(response.responseText);
        const items = Array.isArray(rawData) ? rawData : [rawData];
        const result = items[0];
        if (!result || result.error || result.status === "error") {
            const errText = result?.error || result?.message || "Unknown Error";
            if (errText.includes("HIGH_USAGE")) { onFail("chess-api HIGH_USAGE", 65000); return; }
            if ((errText.includes("FEN") || errText.includes("VALIDATION")) && !isRetry) {
                const parts = sentFEN.split(" ");
                if (parts.length >= 4 && parts[3] !== "-") { parts[3] = "-"; state.isThinking = false; analyze(depth, parts.join(" "), true); return; }
            }
            onFail(errText, 45000);
            return;
        }
        if (!(result.move || result.bestmove)) { onFail("chess-api missing move", 45000); return; }

        const sideToMove = (sentFEN.split(" ")[1] || "w");
        const pvEntries = items.map(it => parseCloudResultToPVEntry(it, sideToMove)?.entry).filter(Boolean);
        pvEntries.sort((a, b) => b.cpMover - a.cpMover);
        state.localMultiPV = {};
        pvEntries.forEach((p, idx) => { state.localMultiPV[idx + 1] = p; });
        state.lastCloudSource = "chess-api.com";

        if (!isHumanModeActive() && wantMultiPV <= 1) {
            state.isThinking = false;
            if (!isPuzzlePage() && settings.autoSkill && state.localMultiPV?.[1]) {
                const evForYou = getEvalForYouFromPV(state.localMultiPV[1], sentFEN);
                state._activeAutoSkillEval = evForYou;
                state._activeAutoSkillElo = smoothAutoSkillElo(computeAutoSkillElo(evForYou), "sf");
            }
            state.lastCandidates = buildCandidatesFromMultiPV(state.localMultiPV, sentFEN);
            let fastMove = result.move || result.bestmove;
            let fastEval = result.eval;
            let fastMate = result.mate;
            let fastPV = result.continuationArr;
            if (!isPuzzlePage() && isBlunderGuardActive() && hasGuardedGrades() && sentFEN && fastMove) {
                const mvExec = require("../automation/move-executor.js");
                const bgFast = mvExec.checkBlunderGuard(fastMove, sentFEN, { cand: state.lastCandidates[0], allCands: state.lastCandidates });
                if (bgFast.triggered) {
                    const safeAlt = mvExec.findSafeUnguardedMove(sentFEN, fastMove, state.lastCandidates);
                    if (safeAlt?.move) {
                        fastMove = safeAlt.move;
                        fastPV = safeAlt.pvObj?.continuationArr?.length ? safeAlt.pvObj.continuationArr : (safeAlt.pvObj?.pv ? safeAlt.pvObj.pv.split(" ") : [fastMove]);
                        if (safeAlt.pvObj) {
                            fastMate = safeAlt.pvObj.type === "mate" ? safeAlt.pvObj.whiteVal : null;
                            fastEval = safeAlt.pvObj.type === "mate" ? null : (typeof safeAlt.pvObj.whiteVal === "number" ? (safeAlt.pvObj.whiteVal / 100).toFixed(2) : fastEval);
                        }
                        state.lastCandidates = buildCandidatesFromMultiPV(state.localMultiPV, sentFEN, fastMove);
                    }
                }
            }
            const duration = ((performance.now() - state.analysisStartTime) / 1000).toFixed(2);
            processBestMove(fastMove, fastEval, fastMate, fastPV, result.winChance, duration, depth, true);
            updateUI();
            return;
        }

        const finishPost = () => {
            if (isAborted() || sentFEN !== state.lastSentFEN || !canCloudFallbackInLocal()) return;
            const dur = ((performance.now() - state.analysisStartTime) / 1000).toFixed(2);
            finalizeCloudHumanMove(state.localMultiPV[1] || pvEntries[0], sentFEN, depth, dur);
        };

        const myMsPost = ctx?.clocks ? (sideToMove === "w" ? ctx.clocks.wMs : ctx.clocks.bMs) : 60000;
        if (Object.keys(state.localMultiPV).length < 2 && wantMultiPV > 1 && !settings.searchMoves.trim() && myMsPost > 12000) {
            const game = getActiveGame();
            const legalUci = typeof game?.getLegalMoves === "function"
                ? [...new Set(game.getLegalMoves().map(m => m.from + m.to + (m.promotion || "")))]
                : [];
            const fetchNextAlt = (rankIdx) => {
                if (isAborted() || sentFEN !== state.lastSentFEN || !canCloudFallbackInLocal()) return;
                const taken = new Set(Object.values(state.localMultiPV).map(p => p.move));
                const remaining = legalUci.filter(u => !taken.has(u));
                if (!remaining.length || rankIdx > Math.min(6, wantMultiPV)) { finishPost(); return; }
                const altPayload = {
                    fen: sentFEN,
                    depth: Math.min(depth, 10),
                    maxThinkingTime: 40,
                    searchmoves: remaining.slice(0, 26).join(" "),
                    taskId: Math.random().toString(36).substring(7)
                };
                const req = gmRequest({
                    method: "POST", url: "https://chess-api.com/v1",
                    headers: { "Content-Type": "application/json" },
                    data: JSON.stringify(altPayload), timeout: 1400,
                    onload: (r2) => {
                        try {
                            const j2 = JSON.parse(r2.responseText);
                            const it2 = Array.isArray(j2) ? j2[0] : j2;
                            const p2 = parseCloudResultToPVEntry(it2, sideToMove)?.entry;
                            if (p2 && !taken.has(p2.move)) state.localMultiPV[rankIdx] = p2;
                        } catch (_) {}
                        fetchNextAlt(rankIdx + 1);
                    },
                    onerror: () => finishPost(),
                    ontimeout: () => finishPost()
                });
                setActiveReq(req);
            };
            fetchNextAlt(2);
        } else {
            finishPost();
        }
    } catch (e) { onFail("chess-api parse error", 45000); }
    updateUI();
}

Object.assign(exports, {
    canCloudFallbackInLocal,
    prepareCloudHumanContext,
    parseCloudResultToPVEntry,
    finalizeCloudHumanMove,
    CLOUD_APIS,
    CLOUD_API_LABELS,
    countFenPieces,
    getCloudTimeoutMs,
    parseRetryAfterMs,
    pickNextCloudApi,
    analyzeCloud,
    dispatchCloudApi,
    analyzeTablebase,
    analyzeChessApi,
    analyzeCloudWS,
    analyzeCloudPost,
    analyzeSFOnlineFast,
    analyzeChessVox,
    handleCloudResponse
});
