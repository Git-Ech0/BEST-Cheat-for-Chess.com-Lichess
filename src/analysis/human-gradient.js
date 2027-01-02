const { getEngineById } = require("../engines/registry.js");
const { state, HUMAN_PRESETS, settings } = require("../core/state.js");
const { isCgSite, shouldLeadSimMouse, isHumanModeActive } = require("../core/config.js");
const { isAttackedBy, fenToBoard64 } = require("../chess/board-fen.js");
const { ChessMini } = require("../chess/chess-mini.js");
const { seeCapture } = require("../engines/grader.js");
const estimateCursorTrajectoryMs = (...args) => require("./dispatch.js").estimateCursorTrajectoryMs(...args);
const getScrambleConfig = (...args) => require("./dispatch.js").getScrambleConfig(...args);
const getFlagOppConfig = (...args) => require("./dispatch.js").getFlagOppConfig(...args);

function isCheckmateMove(fen, uci) {
    if (!fen || !uci || uci.length < 4) return false;
    try {
        const cm = new ChessMini(fen);
        if (!cm.moveUCI(uci)) return false;
        const oppK = cm.b.indexOf(cm.turn === "w" ? "K" : "k");
        if (oppK < 0 || !isAttackedBy(cm.b, oppK, cm.turn !== "w")) return false;
        return cm.genLegalMoves().length === 0;
    } catch (_) {
        return false;
    }
}

function analyzeMoveFeatures(uci, b64, side, oppLastTo) {
    if (!uci || uci.length < 4 || !b64) return { score: 0, isCapture: false, isSacrifice: false, isRetreat: false, givesCheck: false, isRecapture: false, isQuietKing: false };
    const fromF = uci.charCodeAt(0) - 97, fromR = 8 - parseInt(uci[1], 10);
    const toF = uci.charCodeAt(2) - 97, toR = 8 - parseInt(uci[3], 10);
    const fromIdx = fromR * 8 + fromF, toIdx = toR * 8 + toF;
    if (fromIdx < 0 || fromIdx > 63 || toIdx < 0 || toIdx > 63) return { score: 0 };

    const rawPiece = b64[fromIdx], piece = rawPiece.toLowerCase();
    const capRaw = b64[toIdx], cap = capRaw.toLowerCase();
    const pVal = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
    const isEP = (piece === "p" && fromF !== toF && capRaw === ".");
    const isCapture = (capRaw !== "." || isEP);
    const isRecapture = !!(oppLastTo && uci.slice(2, 4) === oppLastTo && isCapture && state.oppLastWasCapture);
    const isCastling = (piece === "k" && Math.abs(toF - fromF) === 2);
    const isRetreat = (piece === "q" || piece === "b" || piece === "n") && !isCapture &&
        (side === "w" ? toR > fromR : toR < fromR);
    const isEdgePawn = (piece === "p" && (toF === 0 || toF === 7) && !isCapture && Math.abs(toR - fromR) === 1);
    const isQuietKing = (piece === "k" && !isCastling && !isCapture);
    const isCenterDev = (piece === "n" || piece === "b") && (toF >= 2 && toF <= 5) &&
        (side === "w" ? (fromR === 7 && toR <= 5) : (fromR === 0 && toR >= 2));

    // Simulate move to detect checks & sacrifices
    const nextB = b64.slice();
    nextB[toIdx] = uci.length > 4 ? (side === "w" ? uci[4].toUpperCase() : uci[4].toLowerCase()) : rawPiece;
    nextB[fromIdx] = ".";
    if (isEP) nextB[fromR * 8 + toF] = ".";

    const enemyKingChar = side === "w" ? "k" : "K";
    const enemyKingIdx = nextB.indexOf(enemyKingChar);
    const givesCheck = enemyKingIdx >= 0 && isAttackedBy(nextB, enemyKingIdx, side === "w");
    const destDefended = isAttackedBy(nextB, toIdx, side !== "w");
    const capVal = isEP ? 1 : (pVal[cap] || 0);
    const isSacrifice = destDefended && (pVal[piece] || 0) > capVal && piece !== "k";

    const nextKey = nextB.join("") + "|" + (side === "w" ? "b" : "w");
    const repCount = state.posVisitCounts?.[nextKey] || 0;
    const isKingActiveEnd = (piece === "k") && (toF >= 2 && toF <= 5) && (toR >= 2 && toR <= 5);
    const centerDist = (f, r) => Math.abs(f - 3.5) + Math.abs(r - 3.5);
    const movedTowardCenter = centerDist(toF, toR) < centerDist(fromF, fromR);
    const isForward = (side === "w" ? toR < fromR : toR > fromR);

    // Open/semi-open file check for rooks
    let hasFriendlyPawnOnToFile = false;
    const friendlyPawn = side === "w" ? "P" : "p";
    for (let rr = 0; rr < 8; rr++) {
        if (b64[rr * 8 + toF] === friendlyPawn) { hasFriendlyPawnOnToFile = true; break; }
    }
    const isOpenRookFile = (piece === "r") && !hasFriendlyPawnOnToFile;

    // Castled king-shield pawn push check
    const ourKIdx = b64.indexOf(side === "w" ? "K" : "k");
    const ourKF = ourKIdx >= 0 ? (ourKIdx % 8) : -1;
    const weakensCastledShield = (piece === "p") && !isCapture && (
        (ourKF >= 5 && fromF >= 5 && Math.abs(toR - fromR) === 1) ||
        (ourKF <= 2 && fromF <= 2 && Math.abs(toR - fromR) === 1)
    );
    const isCentralPawn = (piece === "p") && (toF >= 2 && toF <= 5) && isForward;
    const isEndgamePawnPush = (piece === "p") && (side === "w" ? toR <= 2 : toR >= 5);
    const ekR = enemyKingIdx >= 0 ? Math.floor(enemyKingIdx / 8) : -1;
    const ekF = enemyKingIdx >= 0 ? (enemyKingIdx % 8) : -1;
    const nearEnemyKing = enemyKingIdx >= 0 && piece !== "k" && (Math.abs(toR - ekR) + Math.abs(toF - ekF)) <= 3 && !isSacrifice;
    const isQueenTrade = (piece === "q" && cap === "q");

    // --- Recurring Human Chess Patterns (non-board-specific) ---
    // 1) Supported Knight Outpost (center/enemy half, pawn-backed, not kickable by adjacent enemy pawns)
    const pawnSupportR = side === "w" ? toR + 1 : toR - 1;
    const enemyPawn = side === "w" ? "p" : "P";
    const inOutpostZone = side === "w" ? (toR >= 2 && toR <= 4) : (toR >= 3 && toR <= 5);
    let isSupportedOutpost = false;
    if (piece === "n" && inOutpostZone && toF >= 1 && toF <= 6 && pawnSupportR >= 0 && pawnSupportR < 8) {
        const hasSupport = (toF > 0 && b64[pawnSupportR * 8 + toF - 1] === friendlyPawn) ||
                           (toF < 7 && b64[pawnSupportR * 8 + toF + 1] === friendlyPawn);
        let kickable = false;
        for (const df of [-1, 1]) {
            const cf = toF + df;
            if (cf < 0 || cf > 7) continue;
            const startR = side === "w" ? 0 : toR + 1;
            const endR   = side === "w" ? toR - 1 : 7;
            for (let rr = startR; rr <= endR; rr++) {
                if (b64[rr * 8 + cf] === enemyPawn) { kickable = true; break; }
            }
        }
        if (hasSupport && !kickable) isSupportedOutpost = true;
    }

    // 2) Rook on 7th/2nd rank or Doubled Rooks on same file
    const friendlyRook = side === "w" ? "R" : "r";
    const friendlyQueen = side === "w" ? "Q" : "q";
    const friendlyBishop = side === "w" ? "B" : "b";
    let hasOtherRookOnFile = false;
    let hasBattery = false;
    for (let rr = 0; rr < 8; rr++) {
        if (rr !== fromR && b64[rr * 8 + toF] === friendlyRook) hasOtherRookOnFile = true;
    }
    if (piece === "q" || piece === "b") {
        for (const [dr, df] of [[-1,-1],[-1,1],[1,-1],[1,1]]) {
            let rr = toR + dr, ff = toF + df;
            while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
                const c = b64[rr * 8 + ff];
                if (c !== ".") {
                    if ((piece === "q" && c === friendlyBishop) || (piece === "b" && c === friendlyQueen)) hasBattery = true;
                    break;
                }
                rr += dr; ff += df;
            }
        }
    }
    if (piece === "q" || piece === "r") {
        for (const [dr, df] of [[-1,0],[1,0],[0,-1],[0,1]]) {
            let rr = toR + dr, ff = toF + df;
            while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
                const c = b64[rr * 8 + ff];
                if (c !== ".") {
                    if ((piece === "q" && c === friendlyRook) || (piece === "r" && c === friendlyQueen)) hasBattery = true;
                    break;
                }
                rr += dr; ff += df;
            }
        }
    }
    const isRook7th = (piece === "r") && (side === "w" ? toR === 1 : toR === 6);
    const isDoubledRooks = (piece === "r") && hasOtherRookOnFile;
    const isBackRankDev = (piece === "n" && (side === "w" ? (fromR === 7 && toR <= 5) : (fromR === 0 && toR >= 2))) ||
                          (piece === "b" && (side === "w" ? (fromR === 7 && toR <= 5) : (fromR === 0 && toR >= 2)));
    const isWeirdRookLift = (piece === "r") && !isCapture && !givesCheck && !isOpenRookFile && !isDoubledRooks &&
                            (toF === 0 || toF === 7) && (side === "w" ? (fromR === 7 && toR === 6) : (fromR === 0 && toR === 1));
    const isPoisonedGrab = (piece === "q") && isCapture && !isRecapture && (toF <= 1 || toF >= 6) && (side === "w" ? toR <= 2 : toR >= 5) && destDefended;

    let score = 0;
    if (isCastling) score += 28;
    if (isSupportedOutpost) score += 18;
    if (isCenterDev) score += 18;
    if (isRook7th || isDoubledRooks) score += 16;
    if (isBackRankDev) score += 14;
    if (hasBattery) score += 12;
    if (movedTowardCenter && !isRetreat && piece !== "k" && piece !== "r") score += 10;
    if (isForward && (piece === "n" || piece === "b" || piece === "q")) score += 8;
    if (isOpenRookFile) score += 16;
    if (isCentralPawn) score += 10;
    if (nearEnemyKing) score += 10;
    if (givesCheck) score += 12;
    if (isRecapture) score += 18;

    if (isWeirdRookLift) score -= 28;
    if (isPoisonedGrab) score -= 18;
    if (isEdgePawn) score -= 22;
    else if (weakensCastledShield) score -= 18;
    if (isRetreat) score -= 20;
    if (isQuietKing && !isKingActiveEnd) score -= 24;
    if (piece === "r" && !isCapture && !isOpenRookFile && !isDoubledRooks && (side === "w" ? (fromR === 7 && toR === 7) : (fromR === 0 && toR === 0))) score -= 12;

    const isFreeCapture = isCapture && (!destDefended || capVal >= (pVal[piece] || 0));
    if (isFreeCapture && !isPoisonedGrab) score += 26 + capVal * 4;
    else if (isCapture && !isSacrifice && !isPoisonedGrab) score += 10 + capVal * 2;

    return { score, isCapture, isFreeCapture, capVal, isSacrifice, isRetreat, givesCheck, isRecapture, isQuietKing, isKingActiveEnd, isEndgamePawnPush, isQueenTrade, nearEnemyKing, repCount, piece, isWeirdRookLift };
}

function analyzeBoardGeometry(b64, side) {
    if (!b64) return { tensionPairs: 0, hangingUs: [], hangingThem: [], myKingExposed: 0, oppKingExposed: 0 };
    const pVal = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
    const isWhite = (side === "w");
    const isFriendly = (c) => c !== "." && (isWhite ? c === c.toUpperCase() : c === c.toLowerCase());
    const isEnemy = (c) => c !== "." && !isFriendly(c);

    let tensionPairs = 0;
    const hangingUs = [];
    const hangingThem = [];

    for (let i = 0; i < 64; i++) {
        const c = b64[i];
        if (c === "." || c.toLowerCase() === "k") continue;
        const v = pVal[c.toLowerCase()] || 0;
        const atkByW = isAttackedBy(b64, i, true);
        const atkByB = isAttackedBy(b64, i, false);
        if (isFriendly(c) && atkByB) {
            tensionPairs++;
            if (!atkByW) hangingUs.push({ idx: i, piece: c.toLowerCase(), val: v });
        } else if (isEnemy(c) && atkByW) {
            tensionPairs++;
            if (!atkByB) hangingThem.push({ idx: i, piece: c.toLowerCase(), val: v });
        }
    }

    const kingExposure = (kChar, enemyIsWhite) => {
        const kIdx = b64.indexOf(kChar);
        if (kIdx < 0) return 0;
        const kr = Math.floor(kIdx / 8), kf = kIdx % 8;
        let exp = 0;
        for (let dr = -1; dr <= 1; dr++) {
            for (let df = -1; df <= 1; df++) {
                const rr = kr + dr, ff = kf + df;
                if (rr < 0 || rr > 7 || ff < 0 || ff > 7) continue;
                if (isAttackedBy(b64, rr * 8 + ff, enemyIsWhite)) exp++;
            }
        }
        return exp;
    };

    return {
        tensionPairs,
        hangingUs,
        hangingThem,
        myKingExposed: kingExposure(isWhite ? "K" : "k", !isWhite),
        oppKingExposed: kingExposure(isWhite ? "k" : "K", isWhite)
    };
}

const HG_KNIGHT_DIRS = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
const HG_DIAG_DIRS = [[-1,-1],[-1,1],[1,-1],[1,1]];
const HG_ORTHO_DIRS = [[-1,0],[1,0],[0,-1],[0,1]];
const HG_QUEEN_DIRS = [[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]];

function getAttackedSquares(b64, fromIdx) {
    const out = new Set();
    if (!b64 || fromIdx < 0 || fromIdx > 63) return out;
    const raw = b64[fromIdx];
    if (!raw || raw === ".") return out;
    const isWhite = (raw === raw.toUpperCase());
    const p = raw.toLowerCase();
    const r = Math.floor(fromIdx / 8), f = fromIdx % 8;
    const add = (rr, ff) => {
        if (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
            const sq = String.fromCharCode(97 + ff) + (8 - rr);
            out.add(sq);
        }
    };
    if (p === "p") {
        const dr = isWhite ? -1 : 1;
        add(r + dr, f - 1); add(r + dr, f + 1);
    } else if (p === "n") {
        for (const [dr, df] of HG_KNIGHT_DIRS) add(r + dr, f + df);
    } else if (p === "k") {
        for (let dr = -1; dr <= 1; dr++) for (let df = -1; df <= 1; df++) if (dr || df) add(r + dr, f + df);
    } else {
        const dirs = p === "b" ? HG_DIAG_DIRS : (p === "r" ? HG_ORTHO_DIRS : (p === "q" ? HG_QUEEN_DIRS : []));
        for (const [dr, df] of dirs) {
            let rr = r + dr, ff = f + df;
            while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
                add(rr, ff);
                if (b64[rr * 8 + ff] !== ".") break;
                rr += dr; ff += df;
            }
        }
    }
    return out;
}

function computeCognitiveContext(chosenMove, chosenObj, chosenFeat, landscape, affect, tr) {
    const b64 = tr?.b64;
    const side = tr?.side || "w";
    const ply = tr?.ply || 0;
    const fromSq = chosenMove.slice(0, 2);
    const toSq = chosenMove.slice(2, 4);
    const fromIdx = (8 - parseInt(fromSq[1], 10)) * 8 + (fromSq.charCodeAt(0) - 97);

    // 1) Did WE threaten this exact square/king previously (either last turn OR already sitting on it before opp moved)?
    const ourThreats = state.ourLastThreatenedSet instanceof Set ? state.ourLastThreatenedSet : new Set();
    let wasOurThreatSetup = ourThreats.has(toSq);
    if (!wasOurThreatSetup && state.oppPrevBoard64 && fromIdx >= 0 && fromIdx <= 63) {
        const prevPiece = state.oppPrevBoard64[fromIdx];
        if (prevPiece && prevPiece !== "." && (side === "w" ? prevPiece === prevPiece.toUpperCase() : prevPiece === prevPiece.toLowerCase())) {
            if (getAttackedSquares(state.oppPrevBoard64, fromIdx).has(toSq)) wasOurThreatSetup = true;
        }
    }
    if (!wasOurThreatSetup && b64 && chosenFeat.givesCheck) {
        const ekSqIdx = b64.indexOf(side === "w" ? "k" : "K");
        if (ekSqIdx >= 0) {
            const ekSq = String.fromCharCode(97 + (ekSqIdx % 8)) + (8 - Math.floor(ekSqIdx / 8));
            if (ourThreats.has(ekSq)) wasOurThreatSetup = true;
        }
    }

    // 2) Did opponent's LAST move create a real new threat (ignores routine opening pawn attacks!)
    let oppCreatedThreat = !!tr?.oppGaveCheck;
    if (!oppCreatedThreat && b64 && state.oppLastTo) {
        const oppToIdx = (8 - parseInt(state.oppLastTo[1], 10)) * 8 + (state.oppLastTo.charCodeAt(0) - 97);
        const oppAtk = getAttackedSquares(b64, oppToIdx);
        const pVal = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
        const isFriendly = (c) => c !== "." && (side === "w" ? c === c.toUpperCase() : c === c.toLowerCase());
        for (const sq of oppAtk) {
            const idx = (8 - parseInt(sq[1], 10)) * 8 + (sq.charCodeAt(0) - 97);
            const ch = b64[idx];
            if (isFriendly(ch)) {
                const val = pVal[ch.toLowerCase()] || 0;
                const defended = isAttackedBy(b64, idx, side === "w");
                if (ch.toLowerCase() === "k" || (val >= 3 && !defended) || (val === 1 && !defended && ply > 8)) {
                    oppCreatedThreat = true;
                    break;
                }
            }
        }
    }

    // 3) Visual Saliency [0..1]
    let moveSaliency = 0.35;
    if (chosenFeat.isRecapture) moveSaliency += 0.45;
    if (state.lastOurTo && fromSq === state.lastOurTo) moveSaliency += 0.25;
    if (wasOurThreatSetup) moveSaliency += 0.25;
    if (chosenFeat.givesCheck && (chosenFeat.piece === "q" || chosenFeat.piece === "r")) moveSaliency += 0.18;
    if (chosenFeat.isCapture && chosenFeat.capVal >= 3) moveSaliency += 0.15;

    const sqXY = (sq) => (sq && sq.length >= 2) ? { f: sq.charCodeAt(0) - 97, r: 8 - parseInt(sq[1], 10) } : null;
    const fXY = sqXY(fromSq), tXY = sqXY(toSq), oXY = sqXY(state.oppLastTo);
    if (fXY && tXY) {
        const span = Math.max(Math.abs(tXY.f - fXY.f), Math.abs(tXY.r - fXY.r));
        if (span >= 5 && !chosenFeat.isRecapture) moveSaliency -= 0.22;
    }
    if (oXY && fXY) {
        const attnDist = Math.max(Math.abs(fXY.f - oXY.f), Math.abs(fXY.r - oXY.r));
        if (attnDist >= 5 && !wasOurThreatSetup) moveSaliency -= 0.18;
    }
    if (chosenFeat.isRetreat && !chosenFeat.givesCheck) moveSaliency -= 0.20;
    if (!chosenFeat.isCapture && !chosenFeat.givesCheck && !chosenFeat.isCastling) moveSaliency -= 0.12;
    moveSaliency = Math.max(0.05, Math.min(1.0, moveSaliency));

    // 4) Expectation Score [0..1]
    const prevMoverCp = typeof tr?.prevExpectedMoverCp === "number" ? tr.prevExpectedMoverCp : (chosenObj?.cpMover || 0);
    const suddenReversal = (prevMoverCp <= -110 && (chosenObj?.cpMover >= 150 || chosenObj?.type === "mate"));
    let expectationScore = 0.52;
    if (tr?.onPlannedLine) expectationScore += 0.34;
    if (chosenFeat.isRecapture) expectationScore += 0.26;
    if (wasOurThreatSetup) expectationScore += 0.24;
    if (affect.bailoutShock && !wasOurThreatSetup) expectationScore -= 0.45;
    if (suddenReversal && !wasOurThreatSetup) expectationScore -= 0.38;
    if (oppCreatedThreat && !tr?.onPlannedLine) expectationScore -= 0.24;
    if (tr?.oppDeviated && !chosenFeat.isRecapture) expectationScore -= 0.16;
    expectationScore = Math.max(0.0, Math.min(1.0, expectationScore));

    const forcedCheckTension = Boolean(tr?.oppGaveCheck && (tr?.legalCount || 20) <= 4 && landscape.gap12 >= 80 && !chosenFeat.isRecapture);

    return { wasOurThreatSetup, oppCreatedThreat, moveSaliency, expectationScore, suddenReversal, forcedCheckTension };
}

function computeOpponentFingerprint() {
    const hist = Array.isArray(state.oppThinkHistory) ? state.oppThinkHistory : [];
    if (hist.length < 3) return { meanMs: 1200, stdMs: 800, instantRate: 0, isRobotic: false };
    const n = hist.length;
    const mean = hist.reduce((a, b) => a + b, 0) / n;
    const variance = hist.reduce((a, b) => a + (b - mean) * (b - mean), 0) / n;
    const std = Math.sqrt(variance);
    const instantRate = hist.filter(t => t < 380).length / n;
    const cv = mean > 50 ? (std / mean) : 0;
    const isRobotic = (n >= 4 && (cv < 0.24 || instantRate >= 0.72));
    return { meanMs: mean, stdMs: std, instantRate, isRobotic };
}

function computeDepthInversion(move, deepRank, deepCp, tr) {
    const snaps = tr?.snapshotsByDepth || {};
    const depths = Object.keys(snaps).map(Number).filter(n => !Number.isNaN(n)).sort((a, b) => a - b);
    if (depths.length < 2) return { shallowRank: deepRank, rankJump: 0, cpGainFromShallow: 0, isHiddenEngineTactic: false, isPoisonedTrap: false };

    let shallowD = depths.find(d => d >= 4 && d <= 6);
    if (shallowD === undefined) shallowD = depths.find(d => d >= 2 && d <= 7);
    if (shallowD === undefined || shallowD >= depths[depths.length - 1] - 2) {
        return { shallowRank: deepRank, rankJump: 0, cpGainFromShallow: 0, isHiddenEngineTactic: false, isPoisonedTrap: false };
    }

    const sMap = snaps[shallowD] || {};
    const sEntries = Object.entries(sMap)
        .map(([idx, obj]) => ({ rank: parseInt(idx, 10), obj }))
        .filter(x => x.obj && x.obj.move)
        .sort((a, b) => a.rank - b.rank);
    if (sEntries.length < 2) return { shallowRank: deepRank, rankJump: 0, cpGainFromShallow: 0, isHiddenEngineTactic: false, isPoisonedTrap: false };

    const found = sEntries.find(x => x.obj.move === move);
    const shallowRank = found ? found.rank : (sEntries.length + 1);
    const shallowCp = found ? found.obj.cpMover : (sEntries[sEntries.length - 1].obj.cpMover - 35);
    const rankJump = shallowRank - deepRank;
    const cpGainFromShallow = deepCp - shallowCp;

    const isHiddenEngineTactic = (deepRank === 1 && rankJump >= 2 && cpGainFromShallow >= 75);
    const isPoisonedTrap = (shallowRank === 1 && rankJump <= -2 && cpGainFromShallow <= -75);

    return { shallowRank, rankJump, cpGainFromShallow, isHiddenEngineTactic, isPoisonedTrap };
}

function computePositionLandscape(mpv, tr) {
    const list = [1, 2, 3, 4, 5].map(i => mpv?.[i]).filter(p => p && p.move);
    const pv1 = list[0] || null;
    const pv2 = list[1] || null;
    const pv3 = list[2] || null;

    let sharpness = 0.25, drawLock = 0.45;
    if (pv1?.wdl && pv1.wdl.length === 3) {
        const [w, d, l] = pv1.wdl;
        drawLock = Math.max(0, Math.min(1, d / 1000));
        sharpness = Math.max(0, Math.min(1, ((2 * Math.min(w, l)) / (w + l + 1)) * (1 - drawLock * 0.65)));
    } else {
        const geom = tr?.boardGeom;
        const vol = Math.min(1, (tr?.volatilityIntegral || 0) / 80);
        const tens = geom ? Math.min(1, geom.tensionPairs / 8) : 0.25;
        sharpness = Math.max(0, Math.min(1, 0.55 * vol + 0.45 * tens));
        drawLock = Math.max(0, Math.min(1, 1 - sharpness - Math.min(0.6, Math.abs(pv1?.cpMover || 0) / 400)));
    }

    let entropy = 0;
    if (list.length > 1 && pv1) {
        const ws = list.map(p => Math.exp(-Math.max(0, pv1.cpMover - p.cpMover) / 26));
        const sum = ws.reduce((a, b) => a + b, 0) || 1;
        for (const w of ws) {
            const pr = w / sum;
            if (pr > 1e-6) entropy -= pr * Math.log(pr);
        }
    }

    const gap12 = (pv1 && pv2) ? Math.max(0, pv1.cpMover - pv2.cpMover) : 0;
    const gap23 = (pv2 && pv3) ? Math.max(0, pv2.cpMover - pv3.cpMover) : 0;

    let cliffType = "NORMAL";
    if (gap12 >= 80) cliffType = "FORCED_ONLY";
    else if (gap12 <= 22 && gap23 >= 65) cliffType = "DUAL_CLIFF";
    else if (entropy >= 1.32 && gap12 <= 18) cliffType = "OPEN_CROSSROADS";

    const lastD = tr?.lastCompletedDepth || (pv1?.depth || 10);
    const selD = pv1?.seldepth || tr?.seldepthByDepth?.[lastD] || lastD;
    const extRatio = lastD > 0 ? (selD / lastD) : 1.0;

    let branchingSpike = 1.0;
    const nPrev = tr?.nodesByDepth?.[lastD - 1];
    const nCurr = tr?.nodesByDepth?.[lastD];
    if (nPrev > 0 && nCurr > 0) branchingSpike = nCurr / nPrev;

    return { sharpness, drawLock, entropy, gap12, gap23, cliffType, extRatio, branchingSpike, lastD };
}

function computeAestheticSuspicion(uci, feat, inv, tr, landscape) {
    if (!uci || uci.length < 4) return 0;
    const geom = tr?.boardGeom || { tensionPairs: 0, hangingUs: [], myKingExposed: 0 };
    const fromF = uci.charCodeAt(0) - 97, fromR = 8 - parseInt(uci[1], 10);
    const toF = uci.charCodeAt(2) - 97, toR = 8 - parseInt(uci[3], 10);
    const fromIdx = fromR * 8 + fromF;
    let susp = 0;

    if (inv.isHiddenEngineTactic) susp += 42;
    else if (inv.rankJump >= 2 && inv.cpGainFromShallow >= 45) susp += 22;

    const isEdgePush = (feat.piece === "p") && (toF === 0 || toF === 7) && !feat.isCapture && Math.abs(toR - fromR) === 1;
    if (isEdgePush && geom.tensionPairs >= 2 && !feat.givesCheck) susp += 32;

    if (feat.isWeirdRookLift) susp += 34;

    const bigHanging = (geom.hangingUs || []).find(h => h.val >= 3);
    if (bigHanging && fromIdx !== bigHanging.idx && !feat.isCapture && !feat.givesCheck && inv.rankJump >= 1) {
        susp += 42;
    }

    if (feat.isRetreat && !feat.givesCheck && landscape.sharpness >= 0.45) susp += 26;
    if (feat.isQuietKing && !feat.isKingActiveEnd && (tr?.matPhase || 0) < 0.65 && geom.myKingExposed >= 2) susp += 34;
    if (uci.length > 4 && uci[4] !== "q") susp += 40;

    return susp;
}

function getAutoSkillBounds() {
    if (settings.engineMode === "local") {
        const m = getEngineById(settings.localModelId || "sf19_lite");
        if (m.format === "onnx") return { floor: 600, ceil: 2600 };
        if (!isHumanModeActive()) {
            if (m.hasNNUE) return { floor: 1320, ceil: 3190 };
            return { floor: 600, ceil: 2800 };
        }
    }
    return { floor: 600, ceil: 3190 };
}

function getLatestEvalForYou(fen, { requireCurrent = false } = {}) {
    const mySide = (state.playingAs === 2) ? "b" : "w";
    const readSnap = (snap) => {
        if (!snap) return null;
        if (snap.isCheckmate) return (mySide === snap.side) ? -7.0 : 7.0;
        if (snap.mate !== null && snap.mate !== undefined && snap.mate !== 0) {
            const m = Number(snap.mate);
            if (Number.isFinite(m) && m !== 0) {
                const s = (mySide === "b" ? -m : m);
                return s >= 0 ? 7.0 : -7.0;
            }
        }
        if (snap.evalWhite !== null && snap.evalWhite !== undefined) {
            const ew = parseFloat(snap.evalWhite);
            if (Number.isFinite(ew)) return mySide === "b" ? -ew : ew;
        }
        return null;
    };
    const curVal = fen ? readSnap(state.gradeSnapshots?.[fen]) : null;
    if (curVal !== null || requireCurrent) return curVal;
    const postVal = state.lastOurPostMoveFen ? readSnap(state.gradeSnapshots?.[state.lastOurPostMoveFen]) : null;
    if (postVal !== null) return postVal;
    if (typeof state.lastExpectedWhiteCp === "number") {
        const ew = state.lastExpectedWhiteCp / 100;
        return mySide === "b" ? -ew : ew;
    }
    return 0;
}

function getEvalForYouFromPV(pvObj, fen) {
    if (!pvObj) return getLatestEvalForYou(fen);
    const side = (fen?.split(" ")[1]) || "w";
    const mySide = (state.playingAs === 2) ? "b" : "w";
    if (pvObj.type === "mate") {
        const wm = (typeof pvObj.whiteVal === "number") ? pvObj.whiteVal : (side === "b" ? -pvObj.rawVal : pvObj.rawVal);
        const s = (mySide === "b") ? -wm : wm;
        return s >= 0 ? 7.0 : -7.0;
    }
    const wc = (typeof pvObj.whiteVal === "number") ? pvObj.whiteVal : (side === "b" ? -pvObj.cpMover : pvObj.cpMover);
    if (typeof wc === "number" && !Number.isNaN(wc)) {
        return (mySide === "b" ? -wc : wc) / 100;
    }
    return getLatestEvalForYou(fen);
}

function getAutoSkillFatigueInfo(overrides = {}) {
    const enabled = overrides.enabled !== undefined ? Boolean(overrides.enabled) : Boolean(settings.autoSkillFatigue);
    if (!enabled) {
        return { active: false, gamesPlayed: 0, lossStreak: 0, dropElo: 0, maxCap: 0 };
    }

    const { floor, ceil } = getAutoSkillBounds();
    const baseMin = Math.min(ceil, Math.max(floor, parseInt(settings.autoSkillMin, 10) || 1000));
    const baseMax = Math.min(ceil, Math.max(baseMin, parseInt(settings.autoSkillMax, 10) || Math.min(ceil, 2400)));
    const baseAvg = Math.min(baseMax, Math.max(baseMin, parseInt(settings.autoSkillAvg, 10) || 1600));

    let gamesPlayed = 0;
    let lossStreak = 0;
    if (Number.isFinite(overrides.gamesPlayed)) {
        gamesPlayed = Math.max(0, Math.floor(overrides.gamesPlayed));
        lossStreak = Number.isFinite(overrides.lossStreak) ? Math.max(0, Math.floor(overrides.lossStreak)) : 0;
    } else {
        let hist = [];
        if (Array.isArray(overrides.history)) {
            hist = overrides.history;
        } else {
            try {
                const gh = require("../features/game-history.js").GameHistory;
                if (Array.isArray(gh?._cachedList)) hist = gh._cachedList;
            } catch (_) {}
        }
        const nowMs = Number.isFinite(overrides.nowMs) ? overrides.nowMs : Date.now();
        const startOfDay = new Date(nowMs);
        startOfDay.setHours(0, 0, 0, 0);
        const dayMs = startOfDay.getTime();
        const todayDone = hist
            .filter((g) => g && g.userOutcome && g.userOutcome !== "unfinished" && ((g.endedAt || g.startedAt || 0) >= dayMs))
            .slice()
            .sort((a, b) => (a.endedAt || a.startedAt || 0) - (b.endedAt || b.startedAt || 0));

        // Reset fatigue session counter after a genuine >= 25-minute rest break.
        const BREAK_RESET_MS = 25 * 60 * 1000;
        let sessionGames = [];
        for (let i = 0; i < todayDone.length; i++) {
            const g = todayDone[i];
            if (sessionGames.length > 0) {
                const prev = sessionGames[sessionGames.length - 1];
                const prevEnd = prev.endedAt || prev.startedAt || 0;
                const curStart = g.startedAt || g.endedAt || 0;
                if (prevEnd > 0 && curStart > prevEnd && (curStart - prevEnd) >= BREAK_RESET_MS) {
                    sessionGames = [];
                }
            }
            sessionGames.push(g);
        }
        if (sessionGames.length > 0) {
            const lastEnd = sessionGames[sessionGames.length - 1].endedAt || sessionGames[sessionGames.length - 1].startedAt || 0;
            if (lastEnd > 0 && (nowMs - lastEnd) >= BREAK_RESET_MS) {
                sessionGames = [];
            }
        }
        gamesPlayed = Math.max(sessionGames.length, Math.max(0, parseInt(state.autoQueuePlayedCount, 10) || 0));
        if (Number.isFinite(overrides.lossStreak)) {
            lossStreak = Math.max(0, Math.floor(overrides.lossStreak));
        } else {
            for (let i = sessionGames.length - 1; i >= 0 && sessionGames[i].userOutcome === "loss"; i--) {
                lossStreak++;
            }
        }
    }

    // Scale fatigue stamina on 0-100% around 50% (exact baseline: 2g warmup, tau 14, 1.0x cap/tilt).
    const rawEnd = overrides.endurance !== undefined ? Number(overrides.endurance) : Number(settings.autoSkillEndurance);
    const endurance = Number.isFinite(rawEnd) ? Math.max(0, Math.min(100, Math.round(rawEnd))) : 50;
    const endT = endurance <= 50 ? (endurance / 50) : ((endurance - 50) / 50);
    const warmupGames = endurance <= 50 ? Math.round(endT * 2) : Math.round(2 + endT * 4);
    const tauGames = endurance <= 50 ? (5 + endT * 9) : (14 + endT * 22);
    const capMult = endurance <= 50 ? (1.5 - endT * 0.5) : (1.0 - endT * 0.55);
    const tiltMult = endurance <= 50 ? (1.6 - endT * 0.6) : (1.0 - endT * 0.6);

    const baseCap = Math.min(550, Math.round(Math.max(220, baseAvg * 0.28)));
    const maxCap = Math.max(60, Math.round(baseCap * capMult));
    const excessGames = Math.max(0, gamesPlayed - warmupGames);
    const baseDrop = excessGames > 0 ? maxCap * (1 - Math.exp(-excessGames / tauGames)) : 0;
    const tiltCap = Math.round(72 * tiltMult);
    const tiltBump = lossStreak >= 2 ? Math.min(tiltCap, (lossStreak - 1) * 18 * tiltMult) : 0;
    const dropElo = Math.round(Math.min(maxCap, baseDrop + tiltBump));
    return { active: true, gamesPlayed, lossStreak, dropElo, maxCap, endurance, warmupGames };
}

function getAutoSkillRange(opts = {}) {
    const { floor, ceil } = getAutoSkillBounds();
    const baseMin = Math.min(ceil, Math.max(floor, parseInt(settings.autoSkillMin, 10) || 1000));
    const baseMax = Math.min(ceil, Math.max(baseMin, parseInt(settings.autoSkillMax, 10) || Math.min(ceil, 2400)));
    const baseAvg = Math.min(baseMax, Math.max(baseMin, parseInt(settings.autoSkillAvg, 10) || 1600));
    if (opts && opts.includeFatigue && settings.autoSkillFatigue) {
        const f = getAutoSkillFatigueInfo(opts);
        if (f.dropElo > 0) {
            const minE = Math.max(floor, baseMin - f.dropElo);
            const maxE = Math.max(minE, Math.max(floor, baseMax - f.dropElo));
            const avgE = Math.min(maxE, Math.max(minE, baseAvg - f.dropElo));
            return { floor, ceil, minE, maxE, avgE, baseMin, baseMax, baseAvg, fatigueDrop: f.dropElo, fatigueGames: f.gamesPlayed };
        }
    }
    return { floor, ceil, minE: baseMin, maxE: baseMax, avgE: baseAvg, baseMin, baseMax, baseAvg, fatigueDrop: 0, fatigueGames: 0 };
}

function computeAutoSkillElo(evalForYou = 0) {
    const { minE, maxE, avgE } = getAutoSkillRange({ includeFatigue: true });
    // A collapsed range is a fixed setting, not a division-by-zero case.
    if (minE === maxE) return minE;

    // Deadband normal opening/noise swings (|ev| <= 0.4) at avgE and curve across ±7 pawns.
    const rawEv = Number.isFinite(evalForYou) ? evalForYou : 0;
    const absEv = Math.abs(rawEv);
    const ev = absEv <= 0.4 ? 0 : Math.max(-7, Math.min(7, Math.sign(rawEv) * (absEv - 0.4)));
    const u = Math.max(0, Math.min(1, (-ev + 7) / 14));
    const p = Math.max(0.01, Math.min(0.99, (avgE - minE) / (maxE - minE)));
    const k = Math.log(p) / Math.log(0.5);
    const s = 0.5 - 0.5 * Math.cos(Math.PI * u);
    const shaped = Math.pow(s, k);
    return Math.round(Math.min(maxE, Math.max(minE, minE + (maxE - minE) * shaped)));
}

function smoothAutoSkillElo(rawElo, engineKey = "sf", opts = {}) {
    const { minE, maxE } = getAutoSkillRange({ includeFatigue: true });
    const target = Math.round(Math.min(maxE, Math.max(minE, Number(rawElo) || minE)));
    const curGameSeq = state._gameSessionSeq || 0;
    const curFatigueOn = Boolean(settings.autoSkillFatigue);
    const isMaia = engineKey === "maia";
    const valKey = isMaia ? "_smoothedMaiaAutoElo" : "_smoothedSfAutoElo";
    const seqKey = isMaia ? "_smoothedMaiaGameSeq" : "_smoothedSfGameSeq";
    const fatKey = isMaia ? "_lastMaiaFatigueState" : "_lastSfFatigueState";
    const genKey = isMaia ? "_smoothedMaiaLastGen" : "_smoothedSfLastGen";
    if (state[seqKey] !== curGameSeq || state[fatKey] !== curFatigueOn) {
        state[valKey] = null;
        state[genKey] = -1;
        state[seqKey] = curGameSeq;
        state[fatKey] = curFatigueOn;
    }
    const prev = state[valKey];
    const hasPrev = typeof prev === "number" && Number.isFinite(prev);
    if (opts.preview) {
        return hasPrev ? Math.round(Math.min(maxE, Math.max(minE, prev))) : target;
    }
    const curGen = typeof state._activeSearchGen === "number" ? state._activeSearchGen : null;
    if (!opts.force && curGen !== null && state[genKey] === curGen && hasPrev) {
        return Math.round(Math.min(maxE, Math.max(minE, prev)));
    }
    let next = target;
    if (hasPrev) {
        const gain = isMaia ? 0.45 : 0.35;
        const maxStep = isMaia ? 110 : 80;
        const delta = Math.max(-maxStep, Math.min(maxStep, (target - prev) * gain));
        next = Math.round(Math.min(maxE, Math.max(minE, prev + delta)));
    }
    state[valKey] = next;
    if (curGen !== null) state[genKey] = curGen;
    return next;
}

function _lerpAnchors(anchors, x) {
    if (x <= anchors[0][0]) return anchors[0][1];
    if (x >= anchors[anchors.length - 1][0]) return anchors[anchors.length - 1][1];
    for (let i = 0; i < anchors.length - 1; i++) {
        const [x0, y0] = anchors[i], [x1, y1] = anchors[i + 1];
        if (x >= x0 && x <= x1) return y0 + (y1 - y0) * ((x - x0) / (x1 - x0));
    }
    return x;
}

function _clampTcInt(raw, fallback, min, max) {
    if (raw === null || raw === undefined || raw === "") return fallback;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
}

function _fmtTcPart(mins, secs) {
    if (mins > 0 && secs > 0) return `${mins}m ${secs}s`;
    if (mins > 0) return `${mins}m`;
    return `${secs}s`;
}

const AUTO_SKILL_TC_PRESETS = Object.freeze({
    bullet: Object.freeze([
        { id: "0_10_0",  label: "10 sec",  tcMin: 0, tcSec: 10, incMin: 0, incSec: 0 },
        { id: "0_20_0",  label: "20 sec",  tcMin: 0, tcSec: 20, incMin: 0, incSec: 0 },
        { id: "0_20_1",  label: "20 | 1",  tcMin: 0, tcSec: 20, incMin: 0, incSec: 1 },
        { id: "0_30_0",  label: "30 sec",  tcMin: 0, tcSec: 30, incMin: 0, incSec: 0 },
        { id: "0_30_1",  label: "30 | 1",  tcMin: 0, tcSec: 30, incMin: 0, incSec: 1 },
        { id: "0_45_0",  label: "45 sec",  tcMin: 0, tcSec: 45, incMin: 0, incSec: 0 },
        { id: "0_45_1",  label: "45 | 1",  tcMin: 0, tcSec: 45, incMin: 0, incSec: 1 },
        { id: "1_0_0",   label: "1 min",   tcMin: 1, tcSec: 0,  incMin: 0, incSec: 0 },
        { id: "1_0_1",   label: "1 | 1",   tcMin: 1, tcSec: 0,  incMin: 0, incSec: 1 },
        { id: "1_0_2",   label: "1 | 2",   tcMin: 1, tcSec: 0,  incMin: 0, incSec: 2 },
        { id: "1_30_0",  label: "1m 30s",  tcMin: 1, tcSec: 30, incMin: 0, incSec: 0 },
        { id: "2_0_0",   label: "2 min",   tcMin: 2, tcSec: 0,  incMin: 0, incSec: 0 },
        { id: "2_0_1",   label: "2 | 1",   tcMin: 2, tcSec: 0,  incMin: 0, incSec: 1 },
        { id: "2_0_2",   label: "2 | 2",   tcMin: 2, tcSec: 0,  incMin: 0, incSec: 2 }
    ]),
    blitz: Object.freeze([
        { id: "3_0_0",   label: "3 min",   tcMin: 3, tcSec: 0,  incMin: 0, incSec: 0 },
        { id: "3_0_1",   label: "3 | 1",   tcMin: 3, tcSec: 0,  incMin: 0, incSec: 1 },
        { id: "3_0_2",   label: "3 | 2",   tcMin: 3, tcSec: 0,  incMin: 0, incSec: 2 },
        { id: "3_0_3",   label: "3 | 3",   tcMin: 3, tcSec: 0,  incMin: 0, incSec: 3 },
        { id: "4_0_2",   label: "4 | 2",   tcMin: 4, tcSec: 0,  incMin: 0, incSec: 2 },
        { id: "5_0_0",   label: "5 min",   tcMin: 5, tcSec: 0,  incMin: 0, incSec: 0 },
        { id: "5_0_1",   label: "5 | 1",   tcMin: 5, tcSec: 0,  incMin: 0, incSec: 1 },
        { id: "5_0_2",   label: "5 | 2",   tcMin: 5, tcSec: 0,  incMin: 0, incSec: 2 },
        { id: "5_0_3",   label: "5 | 3",   tcMin: 5, tcSec: 0,  incMin: 0, incSec: 3 },
        { id: "5_0_5",   label: "5 | 5",   tcMin: 5, tcSec: 0,  incMin: 0, incSec: 5 },
        { id: "6_0_0",   label: "6 min",   tcMin: 6, tcSec: 0,  incMin: 0, incSec: 0 },
        { id: "7_0_0",   label: "7 min",   tcMin: 7, tcSec: 0,  incMin: 0, incSec: 0 },
        { id: "8_0_0",   label: "8 min",   tcMin: 8, tcSec: 0,  incMin: 0, incSec: 0 },
        { id: "9_0_0",   label: "9 min",   tcMin: 9, tcSec: 0,  incMin: 0, incSec: 0 }
    ]),
    rapid: Object.freeze([
        { id: "10_0_0",   label: "10 min",   tcMin: 10,  tcSec: 0, incMin: 0, incSec: 0 },
        { id: "10_0_2",   label: "10 | 2",   tcMin: 10,  tcSec: 0, incMin: 0, incSec: 2 },
        { id: "10_0_5",   label: "10 | 5",   tcMin: 10,  tcSec: 0, incMin: 0, incSec: 5 },
        { id: "10_0_10",  label: "10 | 10",  tcMin: 10,  tcSec: 0, incMin: 0, incSec: 10 },
        { id: "15_0_0",   label: "15 min",   tcMin: 15,  tcSec: 0, incMin: 0, incSec: 0 },
        { id: "15_0_5",   label: "15 | 5",   tcMin: 15,  tcSec: 0, incMin: 0, incSec: 5 },
        { id: "15_0_10",  label: "15 | 10",  tcMin: 15,  tcSec: 0, incMin: 0, incSec: 10 },
        { id: "20_0_0",   label: "20 min",   tcMin: 20,  tcSec: 0, incMin: 0, incSec: 0 },
        { id: "20_0_10",  label: "20 | 10",  tcMin: 20,  tcSec: 0, incMin: 0, incSec: 10 },
        { id: "25_0_10",  label: "25 | 10",  tcMin: 25,  tcSec: 0, incMin: 0, incSec: 10 },
        { id: "30_0_0",   label: "30 min",   tcMin: 30,  tcSec: 0, incMin: 0, incSec: 0 },
        { id: "30_0_10",  label: "30 | 10",  tcMin: 30,  tcSec: 0, incMin: 0, incSec: 10 },
        { id: "30_0_20",  label: "30 | 20",  tcMin: 30,  tcSec: 0, incMin: 0, incSec: 20 },
        { id: "45_0_0",   label: "45 min",   tcMin: 45,  tcSec: 0, incMin: 0, incSec: 0 },
        { id: "45_0_15",  label: "45 | 15",  tcMin: 45,  tcSec: 0, incMin: 0, incSec: 15 },
        { id: "45_0_45",  label: "45 | 45",  tcMin: 45,  tcSec: 0, incMin: 0, incSec: 45 },
        { id: "60_0_0",   label: "60 min",   tcMin: 60,  tcSec: 0, incMin: 0, incSec: 0 },
        { id: "60_0_10",  label: "60 | 10",  tcMin: 60,  tcSec: 0, incMin: 0, incSec: 10 },
        { id: "60_0_30",  label: "60 | 30",  tcMin: 60,  tcSec: 0, incMin: 0, incSec: 30 },
        { id: "90_0_0",   label: "90 min",   tcMin: 90,  tcSec: 0, incMin: 0, incSec: 0 },
        { id: "90_0_30",  label: "90 | 30",  tcMin: 90,  tcSec: 0, incMin: 0, incSec: 30 },
        { id: "120_0_30", label: "120 | 30", tcMin: 120, tcSec: 0, incMin: 0, incSec: 30 },
        { id: "180_0_0",  label: "180 min",  tcMin: 180, tcSec: 0, incMin: 0, incSec: 0 }
    ])
});

function getAutoSkillTcPresetById(id) {
    for (const mode of Object.keys(AUTO_SKILL_TC_PRESETS)) {
        const hit = AUTO_SKILL_TC_PRESETS[mode].find((p) => p.id === id);
        if (hit) return { ...hit, mode };
    }
    return null;
}

function resolveAutoSkillTcSelection(opts = {}) {
    const tcMin = _clampTcInt(opts.tcMin ?? settings.autoSkillTcMin, 1, 0, 180);
    const tcSec = _clampTcInt(opts.tcSec ?? settings.autoSkillTcSec, 0, 0, 59);
    const incMin = _clampTcInt(opts.incMin ?? settings.autoSkillTcIncMin, 0, 0, 60);
    const incSec = _clampTcInt(opts.incSec ?? settings.autoSkillTcIncSec, 0, 0, 59);
    const incTotal = incMin * 60 + incSec;
    for (const mode of ["bullet", "blitz", "rapid"]) {
        const hit = AUTO_SKILL_TC_PRESETS[mode].find((p) =>
            p.tcMin === tcMin && p.tcSec === tcSec && (p.incMin * 60 + p.incSec) === incTotal
        );
        if (hit) {
            return { mode, presetId: hit.id, preset: hit, presets: AUTO_SKILL_TC_PRESETS[mode] };
        }
    }
    const ccEstSec = tcMin * 60 + tcSec + incTotal * 40;
    const mode = ccEstSec < 180 ? "bullet" : (ccEstSec < 600 ? "blitz" : "rapid");
    const customLabel = `${_fmtTcPart(tcMin, tcSec)} + ${_fmtTcPart(incMin, incSec)}`;
    const customEntry = { id: "__custom__", label: customLabel, tcMin, tcSec, incMin, incSec };
    return { mode, presetId: customEntry.id, preset: customEntry, presets: [customEntry, ...AUTO_SKILL_TC_PRESETS[mode]] };
}

function getAutoSkillTimeControlSpec(opts = {}) {
    const tcMin = _clampTcInt(opts.tcMin ?? settings.autoSkillTcMin, 1, 0, 180);
    const tcSec = _clampTcInt(opts.tcSec ?? settings.autoSkillTcSec, 0, 0, 59);
    const incMin = _clampTcInt(opts.incMin ?? settings.autoSkillTcIncMin, 0, 0, 60);
    const incSec = _clampTcInt(opts.incSec ?? settings.autoSkillTcIncSec, 0, 0, 59);
    const baseTotalSec = tcMin * 60 + tcSec;
    const incTotalSec = incMin * 60 + incSec;
    const effSec = Math.max(1, baseTotalSec + incTotalSec * 25);
    const bucket = effSec < 110 ? "bullet" : (effSec < 360 ? "blitz" : (effSec < 1200 ? "rapid" : "classical"));
    const label = `${_fmtTcPart(tcMin, tcSec)} + ${_fmtTcPart(incMin, incSec)}`;
    return { tcMin, tcSec, incMin, incSec, baseSec: baseTotalSec, incSecTotal: incTotalSec, effSec, bucket, label };
}

function computeGoalRatingAutoSkillPreset(goalElo, opts = {}) {
    const goal = Math.min(3000, Math.max(600, Math.round(Number(goalElo) || 1500)));
    const siteKey = opts.siteKey || (isCgSite() ? "lichess" : "chesscom");
    const isMaia = opts.isMaia !== undefined
        ? Boolean(opts.isMaia)
        : (settings.engineMode === "local" && getEngineById(settings.localModelId || "sf19_lite").format === "onnx");
    const { floor, ceil } = opts.bounds || getAutoSkillBounds();

    const tcSpec = getAutoSkillTimeControlSpec(opts);
    const tcBucket = tcSpec.bucket;
    const effSec = tcSpec.effSec;

    // 1) Continuous time-control adjustment -> same-platform 3+0 Blitz equivalent (ChessGoals curves interpolated by effSec).
    const bulletDelta = siteKey === "chesscom"
        ? _lerpAnchors([[600, 185], [1000, 155], [1400, 115], [1800, 75], [2200, 45], [2600, 20], [3000, 0]], goal)
        : _lerpAnchors([[600, 50], [1200, 35], [1735, 20], [2200, 10], [2700, 0]], goal);
    const rapidDelta = siteKey === "chesscom"
        ? _lerpAnchors([[600, -290], [1000, -260], [1655, -155], [2110, 90], [2400, 120], [2800, 60]], goal)
        : _lerpAnchors([[600, -220], [1200, -190], [1905, -150], [2300, -50], [2700, 20]], goal);
    const classicalDelta = siteKey === "chesscom"
        ? _lerpAnchors([[600, -320], [1200, -260], [1800, -140], [2200, 70], [2700, 90]], goal)
        : _lerpAnchors([[600, -260], [1400, -210], [2000, -120], [2400, -20], [2800, 40]], goal);

    // Smoothly blend adjustment using exact effSec (60s=bullet, 180s=blitz 0, 600s=rapid, 1800s=classical/untimed).
    let tcShift = 0;
    if (effSec < 180) {
        const w = Math.max(0, Math.min(1, (180 - effSec) / 120));
        tcShift = bulletDelta * w;
    } else if (effSec <= 600) {
        const w = Math.max(0, Math.min(1, (effSec - 180) / 420));
        tcShift = rapidDelta * w;
    } else {
        const w = Math.max(0, Math.min(1, (effSec - 600) / 1200));
        tcShift = rapidDelta * (1 - w) + classicalDelta * w;
    }
    const sameSiteBlitz = goal + tcShift;

    // 2) Cross-platform convergence curve -> Lichess Blitz (Maia-3's native training scale).
    const targetLichessBlitz = siteKey === "chesscom"
        ? _lerpAnchors([[600, 1140], [800, 1290], [1200, 1555], [1500, 1755], [1700, 1885], [2000, 2075], [2200, 2200], [2400, 2340], [2700, 2580], [3000, 2860]], sameSiteBlitz)
        : sameSiteBlitz;

    // 3) Engine-family calibration: Maia-3 aligns directly with Lichess Blitz; SF/Cloud don't flag and play more uniformly.
    let rawCenter = targetLichessBlitz;
    if (!isMaia) {
        const sfTcOffset = _lerpAnchors([[60, -120], [180, -55], [600, -25], [1800, 0]], effSec);
        const sfExtAdj = _lerpAnchors([[600, -50], [1200, -20], [2000, 0], [2600, 40], [3000, 80]], targetLichessBlitz);
        rawCenter = targetLichessBlitz + sfTcOffset + sfExtAdj;
    }

    // 4) Optional mild W/L feedback trim toward 50/50 from recent decided games.
    let wlAdjust = 0;
    let wlDecided = 0;
    let winRate = null;
    try {
        const hist = Array.isArray(opts.history) ? opts.history : (typeof require("../features/game-history.js").GameHistory?._cachedList !== "undefined" ? require("../features/game-history.js").GameHistory._cachedList : null);
        if (Array.isArray(hist) && hist.length) {
            const recent = hist.filter(g => g && (g.userOutcome === "win" || g.userOutcome === "loss" || g.userOutcome === "draw") && (!g.site || g.site === siteKey)).slice(-12);
            wlDecided = recent.length;
            if (wlDecided >= 4) {
                let pts = 0;
                for (const g of recent) pts += (g.userOutcome === "win" ? 1 : (g.userOutcome === "draw" ? 0.5 : 0));
                winRate = pts / wlDecided;
                wlAdjust = Math.round(Math.max(-120, Math.min(120, (0.5 - winRate) * 280)));
            }
        }
    } catch (_) {}

    const center = Math.round(Math.min(ceil, Math.max(floor, rawCenter + wlAdjust)) / 10) * 10;
    const downSpread = Math.round(_lerpAnchors([[600, 280], [1000, 260], [1800, 210], [2500, 150], [3000, 120]], center) / 10) * 10;
    const upSpread = Math.round(_lerpAnchors([[600, 260], [1000, 250], [1800, 220], [2500, 160], [3000, 130]], center) / 10) * 10;
    const minE = Math.max(floor, Math.min(ceil, center - downSpread));
    const maxE = Math.min(ceil, Math.max(minE, center + upSpread));
    const avgE = Math.min(maxE, Math.max(minE, center));
    const siteTag = siteKey === "lichess" ? "LI" : "CC";
    const wlPart = wlDecided >= 4 ? ` · W/L ${Math.round(winRate * 100)}% (${wlAdjust >= 0 ? "+" : ""}${wlAdjust})` : "";
    return {
        goal, minE, avgE, maxE,
        tcMin: tcSpec.tcMin, tcSec: tcSpec.tcSec, incMin: tcSpec.incMin, incSec: tcSpec.incSec,
        tcBucket, tcLabel: tcSpec.label, effSec, siteKey,
        isMaia, targetLichessBlitz: Math.round(targetLichessBlitz),
        wlAdjust, wlDecided, winRate,
        summary: `${siteTag} ${tcSpec.label} · ${isMaia ? "Maia" : "SF"} -> ${minE}–${maxE} (avg ${avgE})${wlPart}`
    };
}

function getSkillReductionProfile(rawVal) {
    const raw = rawVal !== undefined && rawVal !== null ? Number(rawVal) : Number(settings.skillReduction);
    const level = Number.isFinite(raw) ? Math.max(0, Math.min(100, Math.round(raw))) : 50;
    if (level <= 0) {
        return {
            level: 0, tierKey: "srOff", label: "Off (Pure)",
            modScale: 0, extraLossCp: 0, eloDrop: 0, depthDrop: 0,
            maiaTempBoost: 0, maiaBadBias: 0, skipMoveMod: true
        };
    }
    if (level <= 50) {
        const t = level / 50;
        const tierKey = level <= 24 ? "srVeryLow" : (level <= 44 ? "srLow" : "srNormal");
        const label = level <= 24 ? "Very Low" : (level <= 44 ? "Low" : "Normal");
        return {
            level, tierKey, label,
            modScale: t, extraLossCp: 0, eloDrop: 0, depthDrop: 0,
            maiaTempBoost: 0, maiaBadBias: 0, skipMoveMod: false
        };
    }
    const u = (level - 50) / 50;
    const tierKey = level <= 55 ? "srNormal" : (level <= 79 ? "srHigh" : (level <= 99 ? "srVeryHigh" : "srExtreme"));
    const label = level <= 55 ? "Normal" : (level <= 79 ? "High" : (level <= 99 ? "Very High" : "Extreme"));
    return {
        level, tierKey, label,
        modScale: 1 + u * 2.2,
        extraLossCp: Math.round(u * 260),
        eloDrop: Math.round(u * 450),
        depthDrop: Math.round(u * 5),
        maiaTempBoost: u * 1.15,
        maiaBadBias: u,
        skipMoveMod: false
    };
}

function applySkillReductionToPreset(basePreset, sr = getSkillReductionProfile()) {
    if (!basePreset || sr.level === 50) return basePreset;
    if (sr.skipMoveMod) {
        return {
            ...basePreset,
            targetTop1: 1.0,
            targetAcpl: 0,
            temp: 1,
            critMissRate: 0,
            maxCritLoss: 0,
            baseBudget: 0,
            minEvenFloor: 0,
            minDepthAdj: 0
        };
    }
    if (sr.level < 50) {
        const s = sr.modScale;
        return {
            ...basePreset,
            targetTop1: Math.min(0.99, basePreset.targetTop1 + (1 - basePreset.targetTop1) * (1 - s) * 0.85),
            targetAcpl: Math.max(1, Math.round((basePreset.targetAcpl || 15) * Math.max(0.15, s))),
            temp: Math.max(2, (basePreset.temp || 12) * Math.max(0.25, s)),
            critMissRate: Math.max(0, (basePreset.critMissRate || 0) * s),
            maxCritLoss: Math.max(0, Math.round((basePreset.maxCritLoss || 0) * (0.4 + 0.6 * s))),
            baseBudget: Math.max(0, Math.round((basePreset.baseBudget || 0) * s)),
            minEvenFloor: Math.round((basePreset.minEvenFloor || -65) * (0.35 + 0.65 * s)),
            minDepthAdj: Math.round((basePreset.minDepthAdj || 0) * s)
        };
    }
    const u = (sr.level - 50) / 50;
    const s = sr.modScale;
    return {
        ...basePreset,
        targetTop1: Math.max(0.03, (basePreset.targetTop1 || 0.4) * Math.max(0.18, 1 - u * 0.82)),
        targetAcpl: Math.min(380, Math.round((basePreset.targetAcpl || 15) * s + sr.extraLossCp * 0.45)),
        temp: Math.min(160, (basePreset.temp || 12) * (1 + u * 2.4)),
        critMissRate: Math.min(0.96, (basePreset.critMissRate || 0.08) + u * (0.92 - (basePreset.critMissRate || 0.08))),
        maxCritLoss: Math.min(900, Math.round((basePreset.maxCritLoss || 60) * (1 + u * 1.4) + sr.extraLossCp)),
        baseBudget: Math.min(850, Math.round((basePreset.baseBudget || 30) * s + sr.extraLossCp)),
        minEvenFloor: Math.max(-950, Math.round((basePreset.minEvenFloor || -65) - sr.extraLossCp * 1.8)),
        minDepthAdj: Math.max(-12, (basePreset.minDepthAdj || 0) - sr.depthDrop),
        maxHumanDepth: Math.max(4, (basePreset.maxHumanDepth || 18) - sr.depthDrop)
    };
}

function eloToHumanPreset(elo) {
    const e = Math.min(3190, Math.max(600, Number(elo) || 1500));
    const anchors = [
        { elo: 600,  name: "beginner",     ...HUMAN_PRESETS.beginner,     suspWeight: 1.50 },
        { elo: 950,  name: "novice",       ...HUMAN_PRESETS.novice,       suspWeight: 1.40 },
        { elo: 1250, name: "casual",       ...HUMAN_PRESETS.casual,       suspWeight: 1.30 },
        { elo: 1500, name: "intermediate", ...HUMAN_PRESETS.intermediate, suspWeight: 1.22 },
        { elo: 1750, name: "club",         ...HUMAN_PRESETS.club,         suspWeight: 1.15 },
        { elo: 2050, name: "expert",       ...HUMAN_PRESETS.expert,       suspWeight: 0.95 },
        { elo: 2350, name: "master",       ...HUMAN_PRESETS.master,       suspWeight: 0.65 },
        { elo: 2550, name: "hikaru",       ...HUMAN_PRESETS.hikaru,       suspWeight: 0.38 },
        { elo: 2700, name: "gm",           ...HUMAN_PRESETS.gm,           suspWeight: 0.22 },
        { elo: 3190, name: "stealth",      ...HUMAN_PRESETS.stealth,      suspWeight: 0.10 }
    ];
    if (e <= anchors[0].elo) return anchors[0];
    if (e >= anchors[anchors.length - 1].elo) return anchors[anchors.length - 1];
    for (let i = 0; i < anchors.length - 1; i++) {
        const a = anchors[i], b = anchors[i + 1];
        if (e >= a.elo && e <= b.elo) {
            const t = (e - a.elo) / (b.elo - a.elo);
            const lerp = (x, y) => x + (y - x) * t;
            return {
                name: t < 0.5 ? a.name : b.name,
                targetTop1:    lerp(a.targetTop1,    b.targetTop1),
                targetAcpl:    lerp(a.targetAcpl,    b.targetAcpl),
                temp:          lerp(a.temp,          b.temp),
                critMissRate:  lerp(a.critMissRate,  b.critMissRate),
                maxCritLoss:   lerp(a.maxCritLoss,   b.maxCritLoss),
                baseBudget:    lerp(a.baseBudget,    b.baseBudget),
                minEvenFloor:  lerp(a.minEvenFloor,  b.minEvenFloor),
                tankScale:     lerp(a.tankScale,     b.tankScale),
                minDepthAdj:   Math.round(lerp(a.minDepthAdj, b.minDepthAdj)),
                maxHumanDepth: Math.round(lerp(a.maxHumanDepth, b.maxHumanDepth)),
                suspWeight:    lerp(a.suspWeight,    b.suspWeight)
            };
        }
    }
    return anchors[4];
}

function pickAutoSkillMove(bestMove, mpv, fen, targetElo, evalForYou = null) {
    const pv1 = mpv?.[1];
    if (!pv1 || !pv1.move) return { move: bestMove };
    const sr = getSkillReductionProfile();
    if (sr.skipMoveMod) return pv1;
    const effElo = Math.max(150, (Number(targetElo) || 1500) - sr.eloDrop);
    if (sr.level <= 50 && effElo >= 2850) return pv1;
    if (pv1.type === "mate" && pv1.rawVal > 0 && sr.level < 80 && (pv1.rawVal === 1 || (pv1.rawVal === 2 && effElo >= 900))) return pv1;

    const p = applySkillReductionToPreset(eloToHumanPreset(Math.max(600, effElo)), sr);
    const side = (fen?.split(" ")[1] || "w");
    const b64 = fenToBoard64(fen);
    const evNow = Number.isFinite(evalForYou) ? evalForYou : getEvalForYouFromPV(pv1, fen);
    const isEvenSoftening = Boolean(settings.autoSkill && evNow >= 1.2 && effElo < 2200);
    const evenBudgetBonus = isEvenSoftening
        ? Math.round(Math.min(220, Math.max(0, evNow - 1.0) * 52 * Math.max(0, (2200 - effElo) / 1400)))
        : 0;
    const maxBudget = p.baseBudget + evenBudgetBonus;
    const candFloor = isEvenSoftening ? Math.min(p.minEvenFloor, -95) : p.minEvenFloor;
    const cands = [1, 2, 3, 4, 5].map(i => mpv?.[i]).filter(x =>
        x && x.move && (pv1.cpMover - x.cpMover) <= maxBudget && x.cpMover >= candFloor
    );
    if (cands.length <= 1) return pv1;

    const temp = Math.max(4, p.temp);
    const baseLossSlope = effElo >= 2200 ? 1.15 : (0.18 + 0.55 * Math.max(0, (effElo - 600) / 1600));
    const lossSlope = isEvenSoftening ? Math.max(0.14, baseLossSlope * 0.72) : baseLossSlope;
    const topPenalty = (isEvenSoftening && effElo < 1900) ? Math.min(18, Math.max(0, (evNow - 1.0) * 4.5)) : 0;
    const scored = cands.map((x, idx) => {
        const loss = Math.max(0, pv1.cpMover - x.cpMover);
        const feat = b64 ? analyzeMoveFeatures(x.move, b64, side, state.oppLastTo) : { score: 0 };
        const u = (feat.score * 0.45) - loss * lossSlope - (idx === 0 ? topPenalty : 3);
        return { x, u };
    });
    const maxU = Math.max(...scored.map(s => s.u));
    const weights = scored.map(s => Math.exp((s.u - maxU) / temp));
    const sum = weights.reduce((a, b) => a + b, 0) || 1;
    let r = Math.random() * sum;
    for (let i = 0; i < scored.length; i++) {
        r -= weights[i];
        if (r <= 0) return scored[i].x;
    }
    return pv1;
}

function getHumanTimeScale(overrideVal) {
    const raw = (overrideVal !== undefined && overrideVal !== null) ? Number(overrideVal) : Number(settings.humanTimeScale);
    if (!Number.isFinite(raw)) return 1.0;
    return Math.min(2.5, Math.max(0.25, Math.round(raw * 20) / 20));
}

function computeWhiteFirstMoveDelayMs(clocks, isScramble = false, randFn = Math.random, timeScale = null) {
    if (isScramble) return Math.round(40 + randFn() * 80);
    const scale = getHumanTimeScale(timeScale);
    const tcEst = clocks ? (clocks.wMs + (clocks.incMs || 0) * 25) : 360000;
    const isBullet = clocks && tcEst < 110000;
    const isBlitz = clocks && tcEst >= 110000 && tcEst < 360000;
    // Easy opening move 1 stays brisk with modest, realistic spread between Bullet, Blitz, and Rapid.
    const medianMs = (isBullet ? 950 : (isBlitz ? 1180 : 1380)) * scale;
    const minMs = (isBullet ? 580 : (isBlitz ? 740 : 860)) * scale;
    const maxMs = (isBullet ? 1650 : (isBlitz ? 1950 : 2350)) * scale;
    const safeCap = (clocks && Number.isFinite(clocks.wMs) && clocks.wMs > 0) ? Math.max(250, Math.min(maxMs, clocks.wMs * 0.14)) : maxMs;
    const u1 = Math.max(1e-6, randFn()), u2 = randFn();
    const z = Math.max(-1.4, Math.min(1.6, Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)));
    return Math.round(Math.min(safeCap, Math.max(Math.min(minMs, safeCap), medianMs * Math.exp(z * 0.28))));
}

function computeOpeningMoveDelayMs(ply, clocks, { isTrap = false, isBook = false, randFn = Math.random, timeScale = null } = {}) {
    const safePly = Math.max(0, Math.floor(Number(ply) || 0));
    const scale = getHumanTimeScale(timeScale);
    const myMs = clocks ? (safePly % 2 === 1 ? clocks.bMs : clocks.wMs) : 180000;
    const incMs = clocks ? (clocks.incMs || 0) : 0;
    const effMs = clocks ? (Math.max(15000, Number.isFinite(myMs) ? myMs : 180000) + incMs * 20) : 180000;
    const secEff = Math.max(20, effMs / 1000);
    // Compressed opening scaling keeps Bullet vs Rapid close while still monotonically distinct:
    // 1+0 (~60s) -> ~0.83 | 3+0 (180s) -> 1.00 | 5+0 (300s) -> ~1.09 | 10+0 (600s) -> ~1.23 | >=15+10 -> <=1.38
    const tcMult = Math.min(1.38, Math.max(0.76, Math.pow(secEff / 180, 0.17)));

    let baseMedianMs, floorMs, ceilMs, sigma;
    if (safePly <= 1) {
        baseMedianMs = 900; floorMs = 460; ceilMs = 1700; sigma = 0.28;
    } else if (safePly <= 3) {
        baseMedianMs = 680; floorMs = 340; ceilMs = 1350; sigma = 0.30;
    } else if (safePly <= 6) {
        baseMedianMs = 820; floorMs = 390; ceilMs = 1650; sigma = 0.32;
    } else if (safePly <= 11) {
        baseMedianMs = 1080; floorMs = 460; ceilMs = 2300; sigma = 0.34;
    } else {
        baseMedianMs = 1420; floorMs = 560; ceilMs = 3200; sigma = 0.36;
    }

    if (isTrap) {
        baseMedianMs *= 1.08;
    } else if (isBook && safePly >= 4 && randFn() < 0.14) {
        baseMedianMs *= (1.22 + randFn() * 0.26);
    } else if (safePly >= 2 && safePly <= 7 && randFn() < 0.22) {
        baseMedianMs *= (0.72 + randFn() * 0.14);
    }

    const u1 = Math.max(1e-6, randFn()), u2 = randFn();
    const z = Math.max(-1.35, Math.min(1.55, Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)));
    const scaledMs = (baseMedianMs * tcMult * scale) * Math.exp(z * sigma);
    const minMs = Math.round(floorMs * Math.min(1.38, Math.max(0.76, tcMult)) * Math.min(1.6, Math.max(0.35, scale)));
    const maxMs = Math.round(ceilMs * Math.min(1.38, Math.max(0.76, tcMult)) * Math.max(0.5, scale));
    const safeCap = (clocks && Number.isFinite(myMs) && myMs > 0) ? Math.max(minMs, Math.min(maxMs, myMs * 0.12)) : maxMs;
    return Math.round(Math.min(safeCap, Math.max(minMs, scaledMs)));
}

function clampAntiFlagMs(rawMs, minFloor, baseCap, myMs, overhead, clockFrac, timeScale = 1.0) {
    const tsCap = Math.min(2.5, Math.max(0.25, Number.isFinite(timeScale) ? timeScale : 1.0));
    const safeMyMs = Number.isFinite(myMs) && myMs > 0 ? myMs : 60000;
    const capMs = Math.max(90, Math.min(Math.round(baseCap * tsCap), safeMyMs * clockFrac, safeMyMs - overhead - 220));
    const safeRaw = Number.isFinite(rawMs) ? rawMs : Math.min(capMs, minFloor);
    return { targetMs: Math.min(capMs, Math.max(Math.min(minFloor, capMs), safeRaw)), capMs };
}

function computeHumanTiming(chosenMove, chosenObj, chosenFeat, chosenInv, landscape, affect, oppProfile, ctx, tr, myMs, incMs, panic, opts = {}) {
    const rand = (opts && typeof opts.randFn === "function") ? opts.randFn : Math.random;
    const matPhase = tr?.matPhase ?? 0.2;
    const openingFactor = tr?.openingFactor ?? 0;
    const legalCount = tr?.legalCount ?? 20;
    const paceMs = tr?.paceMs || 520;
    const ply = tr?.ply || 0;
    if (state._lastTimingGameSeq !== state._gameSessionSeq) {
        state._lastTimingGameSeq = state._gameSessionSeq;
        state.flowStreak = 0;
        state.tacticalChainLeft = 0;
        state.tacticalSeqStep = 0;
        state.tacticalSeqLen = 0;
        state.tacticalSeqIntensity = 0;
        state.tacticalSeqAnchorMs = 0;
    }
    const fenNow = tr?.fen || state.lastSentFEN || "";
    const cpNow = chosenObj?.cpMover ?? 0;
    const prevMoverCp = typeof tr?.prevExpectedMoverCp === "number" ? tr.prevExpectedMoverCp : cpNow;
    const mateVal = (chosenObj && chosenObj.type === "mate") ? chosenObj.rawVal : 0;
    const isMateIn1 = (mateVal === 1) || (Boolean(fenNow) && isCheckmateMove(fenNow, chosenMove));
    const isSimpleMate2 = (mateVal === 2 && (chosenFeat.givesCheck || tr?.onPlannedLine || ctx.wasOurThreatSetup || ctx.moveSaliency >= 0.48));
    const scr = getScrambleConfig();
    const isScramble = Boolean(settings.scrambleMode && (tr?.isScramble || (tr?.hasClock && myMs <= scr.threshMs)));
    const taper = isScramble ? 1 : (settings.scrambleMode && typeof tr?.taper === "number" ? tr.taper : 0);
    const tcTotalEst = tr?.hasClock ? (myMs + incMs * 25) : 180000;
    const isBulletTc = Boolean(tr?.hasClock && tcTotalEst < 110000);
    const isBlitzTc = Boolean(tr?.hasClock && tcTotalEst >= 110000 && tcTotalEst < 360000);
    // paceMs is already scaled to the live time control; avoid double/triple compressing Bullet/Blitz.
    const timeScale = getHumanTimeScale();
    const snapTimeScale = Math.min(1.5, Math.max(0.5, timeScale));
    const fastScale = (typeof tr?.fastScale === "number" ? tr.fastScale : (tr?.hasClock ? Math.min(1, Math.max(0.28, (myMs + incMs * 16) / 180000)) : 0.75));
    const geomTension = tr?.boardGeom?.tensionPairs || 0;

    const sqXY = (sq) => (sq && sq.length >= 2) ? { f: sq.charCodeAt(0) - 97, r: 8 - parseInt(sq[1], 10) } : null;
    const fromXY = sqXY(chosenMove.slice(0, 2));
    const toXY = sqXY(chosenMove.slice(2, 4));
    const oppXY = sqXY(state.oppLastTo);
    const isCastlingMove = (chosenFeat.piece === "k" && fromXY && toXY && Math.abs(toXY.f - fromXY.f) === 2);

    const recordAndReturn = (ms, lbl) => {
        const actualElapsed = performance.now() - state.analysisStartTime;
        state.lastTelemetryTag = actualElapsed > ms + 90 ? (lbl + "*") : lbl;
        state._lastTargetThinkMs = Math.round(ms);
        if (!state.recentThinkTimes) state.recentThinkTimes = [];
        state.recentThinkTimes.push(Math.round(Math.max(ms, actualElapsed)));
        if (state.recentThinkTimes.length > 8) state.recentThinkTimes.shift();
        return ms;
    };

    const flCfg = getFlagOppConfig();
    const isFlagOpp = Boolean(
        settings.flagOppMode &&
        (tr?.isFlagOpp || (tr?.hasClock && typeof tr?.oppMs === "number" && tr.oppMs <= flCfg.threshMs && myMs > tr.oppMs + 1000))
    );
    const traj = shouldLeadSimMouse() ? estimateCursorTrajectoryMs(chosenMove, isScramble || isFlagOpp) : null;
    state._lastPlannedTrajMs = traj ? traj.totalMs : 0;

    if (isFlagOpp) {
        state._lastPlannedTrajMs = 0;
        const overhead = Math.max(25, Math.min(80, settings.localMoveOverhead || 60));
        const safeCap = Math.max(0, Math.min(myMs * 0.10, myMs - overhead - 80));
        const rawFl = flCfg.maxMs <= 0 ? 0 : Math.round(flCfg.minMs + rand() * Math.max(0, flCfg.maxMs - flCfg.minMs));
        return recordAndReturn(Math.round(Math.min(safeCap, rawFl)), "FLAG-OPP");
    }

    if (isScramble) {
        const isFullSendScr = settings.scramblePremoveMode === "fullsend";
        if (isFullSendScr) {
            state._lastPlannedTrajMs = 0;
            return recordAndReturn(0, "FULL-SEND");
        }
        if (scr.maxMs <= 0) {
            state._lastPlannedTrajMs = 0;
            return recordAndReturn(0, "SCRAM-0");
        }
        const lowScale = myMs < 11500 ? Math.max(0.12, Math.min(1.0, (myMs - 150) / 11350)) : 1.0;
        const sMin = scr.minMs <= 0 ? 0 : Math.max(10, scr.minMs * lowScale);
        const sMaxBase = Math.max(sMin, scr.maxMs * lowScale);
        const sMax = myMs <= 10000 ? Math.min(sMaxBase, Math.max(sMin, myMs * 0.045)) : sMaxBase;
        if (sMax <= 0) {
            state._lastPlannedTrajMs = 0;
            return recordAndReturn(0, "SCRAM-0");
        }
        const sSpan = Math.max(20, sMax - sMin);
        const isOnly = (legalCount <= 1);
        const isObviousM1 = isMateIn1 && (tr?.onPlannedLine || ctx.wasOurThreatSetup || chosenFeat.givesCheck || ctx.moveSaliency >= 0.42);
        const isFastReflex = !affect.winToLossShock && Boolean(
            chosenFeat.isRecapture ||
            (tr?.onPlannedLine && tr?.plannedReply && chosenMove.slice(0, 4) === tr.plannedReply.slice(0, 4)) ||
            (chosenFeat.isFreeCapture && !tr?.oppGaveCheck)
        );
        const isSurpriseOrHard = !isFullSendScr && Boolean(
            affect.winToLossShock ||
            affect.bigAdvLoss ||
            (tr?.oppGaveCheck && legalCount > 2) ||
            (ctx.oppCreatedThreat && !chosenFeat.isRecapture) ||
            (affect.bailoutShock && !ctx.wasOurThreatSetup) ||
            ctx.suddenReversal ||
            chosenFeat.isSacrifice ||
            (landscape.gap12 >= 85 && landscape.sharpness >= 0.45) ||
            (tr?.flipCount || 0) >= 1
        );

        let rawScr;
        let sTag = isFullSendScr ? "FULL-SEND" : "SCRAMBLE";
        if (isOnly) {
            rawScr = scr.minMs <= 0 ? Math.round(Math.min(sMax, 20)) : Math.min(sMax, Math.max(25, sMin * (0.55 + rand() * 0.35)));
            sTag = "SCRAM-ONLY";
            state._scramBurstLeft = (state._scramBurstLeft || 0) + 1;
        } else if (isObviousM1) {
            rawScr = scr.minMs <= 0 ? Math.round(Math.min(sMax, 25)) : Math.min(sMax, Math.max(30, sMin * (0.60 + rand() * 0.35)));
            sTag = "SCRAM-M1";
        } else if (isFastReflex) {
            rawScr = sMin + sSpan * Math.pow(rand(), 2.2) * 0.42;
            sTag = chosenFeat.isRecapture ? "SCRAM-RECAP" : "SCRAM-SNAP";
            state._scramBurstLeft = Math.max(0, (state._scramBurstLeft || 1) - 1);
        } else if (isSurpriseOrHard) {
            rawScr = sMin + sSpan * (affect.winToLossShock ? (0.55 + rand() * 0.38) : (0.42 + rand() * 0.46));
            sTag = (affect.winToLossShock || affect.bigAdvLoss) ? "SCRAM-SHOCK" : (tr?.oppGaveCheck ? "SCRAM-CHK" : "SCRAM-SHARP");
            state._scramBurstLeft = 2 + Math.floor(rand() * 3);
        } else {
            const u1 = Math.max(1e-6, rand()), u2 = rand();
            const z = Math.max(-1.4, Math.min(1.4, Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)));
            const center = Math.max(20, sMin + sSpan * (isFullSendScr ? 0.25 : 0.35));
            rawScr = scr.minMs <= 0 ? (sSpan * Math.min(0.80, Math.max(0.05, 0.25 * Math.exp(z * 0.30)))) : (center * Math.exp(z * 0.30));
            if ((state._scramBurstLeft || 0) > 0) {
                state._scramBurstLeft--;
                rawScr = sMin + sSpan * (0.04 + rand() * 0.32);
                sTag = isFullSendScr ? "FULL-FAST" : "SCRAM-FAST";
            } else {
                state._scramBurstLeft = 2 + Math.floor(rand() * 3);
                if (!isFullSendScr && rand() < 0.48) {
                    rawScr = sMin + sSpan * (0.52 + rand() * 0.42);
                    sTag = "SCRAM-SCAN";
                }
            }
        }

        const rec = Array.isArray(state.recentThinkTimes) ? state.recentThinkTimes : [];
        if (rec.length >= 3 && !isOnly && !isObviousM1 && !isFullSendScr) {
            const win3 = rec.slice(-3).concat([rawScr]);
            const wMin = Math.min(...win3), wMax = Math.max(...win3);
            if ((wMax - wMin) < Math.max(80, sSpan * 0.30)) {
                if (isFastReflex || Math.random() < 0.56) {
                    rawScr = sMin + sSpan * (0.03 + Math.random() * 0.24);
                    sTag = "SCRAM-FAST";
                } else {
                    rawScr = sMin + sSpan * (0.62 + Math.random() * 0.34);
                    sTag = "SCRAM-SCAN";
                }
            }
        }

        rawScr = Math.min(sMax, Math.max(sMin, rawScr));
        const distAdjMs = (traj && sMax > 180 && !isFullSendScr) ? Math.round(traj.distRatio * Math.min(35, sMax * 0.10)) : 0;
        const adjTarget = Math.min(sMax, Math.max(sMin, rawScr + distAdjMs));
        if (sMax <= 200 || isFullSendScr || myMs <= 10000) state._lastPlannedTrajMs = 0;
        const overhead = Math.max(25, Math.min(80, settings.localMoveOverhead || 60));
        const safeCap = Math.max(0, Math.min(myMs * 0.12, myMs - overhead - 80));
        const finalScrMs = Math.round(Math.min(safeCap, Math.max(sMin, adjTarget)));
        return recordAndReturn(finalScrMs, sTag);
    }

    if (legalCount <= 1) {
        return recordAndReturn(Math.round(125 + Math.random() * 175), "ONLY-MOVE");
    }

    // White's very first move waits a natural random moment so it never fires before the game finishes starting.
    const sideForStart = tr?.side || (fenNow ? (fenNow.split(" ")[1] || "w") : "w");
    if (ply === 0 && sideForStart === "w" && !isScramble) {
        const startClks = tr?.hasClock ? { wMs: myMs, incMs } : null;
        return recordAndReturn(computeWhiteFirstMoveDelayMs(startClks, false), "START-WAIT");
    }

    if (isMateIn1) {
        const obviousM1 = (
            tr?.onPlannedLine ||
            ctx.wasOurThreatSetup ||
            chosenFeat.givesCheck ||
            chosenFeat.isRecapture ||
            ctx.moveSaliency >= 0.35 ||
            prevMoverCp >= 100
        );
        let mateMs, mTag;
        if (obviousM1 && !ctx.suddenReversal) {
            mateMs = 150 + Math.random() * 340;
            mTag = "SNAP-M1";
        } else {
            const shockFactor = (ctx.suddenReversal ? 1.12 : 1.0) * (1.05 - ctx.moveSaliency * 0.32);
            mateMs = Math.min(1050, (340 + Math.random() * 520) * shockFactor * (1 - 0.45 * panic));
            mTag = "NOTICE-M1";
        }
        state.flowStreak = (state.flowStreak || 0) + 1;
        const overhead = Math.max(80, settings.localMoveOverhead || 100);
        const safeCap = Math.max(130, Math.min(myMs * 0.24, myMs - overhead - 200));
        return recordAndReturn(Math.round(Math.min(safeCap, Math.max(120, mateMs * snapTimeScale))), mTag);
    }

    const bigSurprise = (affect.bailoutShock && !ctx.wasOurThreatSetup) || ctx.suddenReversal || Boolean(affect.winToLossShock);
    const isQuietNonForcing = !chosenFeat.isCapture && !chosenFeat.isRecapture && !chosenFeat.givesCheck && !isCastlingMove && !chosenFeat.isEndgamePawnPush;

    // Instant reflex grab on an undefended hanging piece (minor, rook, or queen) unless check or shock reversal
    if (!bigSurprise && !tr?.oppGaveCheck && chosenFeat.isFreeCapture && (chosenFeat.capVal || 0) >= 3 && !ctx.oppCreatedThreat) {
        const isMajorCap = (chosenFeat.capVal || 0) >= 5;
        const baseSnap = isMajorCap
            ? (isBulletTc ? 170 : (isBlitzTc ? 220 : 280))
            : (isBulletTc ? 220 : (isBlitzTc ? 310 : 420));
        const spanSnap = isMajorCap
            ? (isBulletTc ? 210 : 320)
            : (isBulletTc ? 240 : 420);
        const snapMs = (baseSnap + Math.random() * spanSnap) * snapTimeScale;
        state.flowStreak = (state.flowStreak || 0) + 1;
        const overhead = Math.max(80, settings.localMoveOverhead || 100);
        const safeCap = Math.max(150, Math.min(myMs * 0.20, myMs - overhead - 200));
        return recordAndReturn(Math.round(Math.min(safeCap, snapMs * (1 - 0.35 * panic))), "SNAP-WIN");
    }

    // --- A) Momentum-Driven Markov Regime (FLOW bursts <-> EVAL <-> CAUTIOUS) ---
    if (!state.timingRegime) { state.timingRegime = "EVAL"; state.regimeMovesLeft = 2; }
    state.regimeMovesLeft = (state.regimeMovesLeft || 1) - 1;
    const isMomentumTrigger = Boolean(
        chosenFeat.isRecapture ||
        (chosenFeat.givesCheck && cpNow >= 120) ||
        tr?.onPlannedLine ||
        (cpNow >= 250 && landscape.sharpness < 0.45) ||
        (isCastlingMove && !ctx.oppCreatedThreat)
    );

    if (bigSurprise || affect.bigAdvLoss || ctx.oppCreatedThreat || tr?.isTank || ctx.forcedCheckTension) {
        state.timingRegime = "CAUTIOUS";
        state.regimeMovesLeft = 1 + Math.floor(Math.random() * 2);
        state.flowStreak = 0;
    } else if (isMomentumTrigger && state.timingRegime !== "FLOW" && Math.random() < (cpNow >= 250 ? 0.72 : 0.56)) {
        state.timingRegime = "FLOW";
        state.regimeMovesLeft = 2 + Math.floor(Math.random() * 4);
        state.flowStreak = Math.min(6, (state.flowStreak || 0) + 1);
    } else if (state.regimeMovesLeft <= 0) {
        const canFlow = (cpNow >= 200 || tr?.onPlannedLine || ctx.expectationScore >= 0.58 || landscape.sharpness < 0.42);
        const r = Math.random();
        if (state.timingRegime === "FLOW") {
            if (canFlow && (state.flowStreak || 0) < 5 && r < 0.42) {
                state.regimeMovesLeft = 1 + Math.floor(Math.random() * 2);
                state.flowStreak = (state.flowStreak || 0) + 1;
            } else {
                state.timingRegime = r < 0.78 ? "EVAL" : "CAUTIOUS";
                state.regimeMovesLeft = 1 + Math.floor(Math.random() * 2);
                state.flowStreak = 0;
            }
        } else if (state.timingRegime === "CAUTIOUS") {
            state.timingRegime = (canFlow && r < 0.62) ? "FLOW" : "EVAL";
            state.regimeMovesLeft = 2 + Math.floor(Math.random() * 2);
            state.flowStreak = state.timingRegime === "FLOW" ? 1 : 0;
        } else {
            if (canFlow && r < 0.58) {
                state.timingRegime = "FLOW";
                state.regimeMovesLeft = 2 + Math.floor(Math.random() * 3);
                state.flowStreak = 1;
            } else if (landscape.sharpness >= 0.45 && r > 0.74) {
                state.timingRegime = "CAUTIOUS";
                state.regimeMovesLeft = 1 + Math.floor(Math.random() * 2);
                state.flowStreak = 0;
            } else {
                state.timingRegime = "EVAL";
                state.regimeMovesLeft = 1 + Math.floor(Math.random() * 2);
                state.flowStreak = 0;
            }
        }
    } else if (state.timingRegime === "FLOW") {
        state.flowStreak = Math.min(6, (state.flowStreak || 0) + 1);
    }
    const isLongerTc = !isBulletTc && !isBlitzTc;
    const flowDecay = state.timingRegime === "FLOW"
        ? (isLongerTc ? Math.max(0.62, 0.74 - Math.min(3, state.flowStreak || 0) * 0.03) : Math.max(0.38, 0.52 - Math.min(3, state.flowStreak || 0) * 0.04))
        : 1.0;
    const regimeMult = state.timingRegime === "FLOW" ? flowDecay : (state.timingRegime === "CAUTIOUS" ? 1.38 : 0.94);

    // --- 1) T_saccade ---
    let T_saccade = (isScramble ? 40 : 75) + (traj ? Math.round(traj.distRatio * (80 + Math.random() * 180)) : 0);
    if (fromXY && toXY) {
        const span = Math.max(Math.abs(toXY.f - fromXY.f), Math.abs(toXY.r - fromXY.r));
        T_saccade += span * (isScramble ? 7 : 12);
        if (oppXY && !chosenFeat.isRecapture) {
            const attnJump = Math.max(Math.abs(fromXY.f - oppXY.f), Math.abs(fromXY.r - oppXY.r));
            T_saccade += attnJump * (isScramble ? 8 : 16);
            const flankSwitch = (oppXY.f <= 2 && fromXY.f >= 5) || (oppXY.f >= 5 && fromXY.f <= 2);
            if (flankSwitch && !isScramble) T_saccade += 105 + Math.random() * 125;
        }
    }
    if (isCastlingMove) T_saccade = Math.max(40, T_saccade - 75);

    // --- 2) T_recognition ---
    let T_recognition = 0;
    let tag = "CALC";
    const oppThink = tr?.oppThinkMs || 0;
    const isPlannedForcingOrSimple = chosenFeat.isCapture || chosenFeat.givesCheck || chosenFeat.isRecapture || (geomTension < 2 && landscape.gap12 < 50);
    const allowSnapAfterLongOpp = (oppThink < 9500) || chosenFeat.isRecapture || chosenFeat.isCapture || chosenFeat.givesCheck || ctx.wasOurThreatSetup;
    const isPlannedFollow = tr?.onPlannedLine && tr?.plannedReply && chosenMove.slice(0, 4) === tr.plannedReply.slice(0, 4) && isPlannedForcingOrSimple && allowSnapAfterLongOpp;
    const expectedTrapHit = ctx.wasOurThreatSetup && (affect.bailoutShock || cpNow >= 220) && !ctx.suddenReversal;
    const isAttackFlow = tr?.onPlannedLine && (cpNow >= 300 || mateVal >= 2) && (chosenFeat.givesCheck || chosenFeat.nearEnemyKing) && !bigSurprise && !chosenFeat.isSacrifice;
    const isEasyWinningConvert = !bigSurprise && !ctx.oppCreatedThreat && (cpNow >= 360 && matPhase >= 0.35 && landscape.sharpness < 0.45 && !chosenInv?.isHiddenEngineTactic && mateVal === 0 && ctx.expectationScore >= 0.48);
    const dueForConvCheck = isEasyWinningConvert && (ply - (state.lastConvCheckPly ?? -10)) >= 8 && Math.random() < 0.55;

    const isLowCrunch = Boolean(tr?.hasClock && myMs <= (isBulletTc ? 14000 : 34000) && incMs < 2500);
    const isWinningConvert = (cpNow >= 320 || mateVal >= 2);
    const isDecidedPos = (cpNow >= 550 || cpNow <= -600);
    const pvArr = chosenObj?.pv ? String(chosenObj.pv).split(" ").filter(Boolean) : [];
    const evalJump = Math.abs(cpNow - prevMoverCp);
    const isMajorTactic = Boolean(
        chosenFeat.isSacrifice ||
        chosenInv?.isHiddenEngineTactic ||
        (mateVal >= 3 && prevMoverCp < 380) ||
        (affect.bailoutShock && landscape.gap12 >= 75 && pvArr.length >= 3)
    );
    const isMediumTactic = Boolean(
        (mateVal >= 2 && !isSimpleMate2) ||
        (landscape.gap12 >= 75 && landscape.sharpness >= 0.42 && landscape.extRatio >= 1.24) ||
        ((tr?.flipCount || 0) >= 2 && (tr?.maxEvalSwing || 0) >= 65) ||
        (chosenFeat.givesCheck && pvArr.length >= 4 && (landscape.sharpness >= 0.36 || landscape.gap12 >= 55 || chosenFeat.isCapture)) ||
        (evalJump >= 110 && landscape.gap12 >= 65 && pvArr.length >= 3)
    );
    const isMinorTactic = Boolean(
        (geomTension >= 3 && landscape.sharpness >= 0.40 && (landscape.gap12 >= 50 || pvArr.length >= 4)) ||
        (!chosenFeat.isCapture && !chosenFeat.givesCheck && landscape.gap12 >= 75 && landscape.extRatio >= 1.26 && pvArr.length >= 4) ||
        (landscape.sharpness >= 0.48 && pvArr.length >= 4 && tr?.oppDeviated)
    );
    const clampVal = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const isQuietBrilliant = Boolean(!chosenFeat.isCapture && !chosenFeat.givesCheck && (chosenFeat.isSacrifice || chosenInv?.isHiddenEngineTactic));
    const pvPlies = Math.max(pvArr.length, mateVal > 0 ? mateVal * 2 - 1 : 0);
    const lenNorm = clampVal((pvPlies - 2) / 8, 0, 1.25);
    const rankJumpVal = Math.max(0, chosenInv?.rankJump || 0);
    const cpGainVal = Math.max(0, chosenInv?.cpGainFromShallow || 0);
    const extOverRaw = Math.max(0, (landscape.extRatio || 1) - 1.08);
    const lastDNorm = clampVal(((landscape.lastD || 8) - 6) / 14, 0, 1.0);
    const flipNorm = clampVal((tr?.flipCount || 0) / 3, 0, 1.0);
    const hiddenDepthScore = clampVal(
        rankJumpVal * 0.22 + cpGainVal / 260 + extOverRaw * 0.95 + lastDNorm * 0.25 + flipNorm * 0.28 + ((tr?.lastFlipDepth || 0) >= 9 ? 0.22 : 0),
        0, 1.45
    );
    let obscurityAdj = 0;
    if (isQuietBrilliant) obscurityAdj += 0.42;
    else if (chosenFeat.isSacrifice) obscurityAdj += 0.18;
    if (mateVal >= 4) obscurityAdj += clampVal((mateVal - 2) * 0.14, 0, 0.50);
    if (typeof tr?.maiaTopProb === "number" && tr.maiaTopProb < 0.28) {
        obscurityAdj += clampVal((0.28 - tr.maiaTopProb) * 1.4, 0, 0.35);
    }
    if (chosenInv?.shallowRank === 1 && !chosenInv?.isHiddenEngineTactic && (tr?.flipCount || 0) === 0 && !isQuietBrilliant) {
        obscurityAdj -= 0.28;
    }
    if ((landscape.gap12 || 0) >= 120) obscurityAdj += 0.10;
    const depthComplexity = clampVal(0.35 + lenNorm * 0.58 + hiddenDepthScore * 0.62 + obscurityAdj, 0.22, 2.0);

    const tacticSeverity = isMajorTactic ? 3 : (isMediumTactic ? 2 : (isMinorTactic ? 1 : 0));
    const isHardTactic = !isScramble && !isLowCrunch && !(isWinningConvert && myMs <= 42000 && mateVal === 0 && !chosenFeat.isSacrifice) && tacticSeverity > 0;
    const minTacticPly = isMajorTactic ? 6 : ((chosenFeat.givesCheck && pvArr.length >= 4) ? 8 : 10);
    const wasInTacticalSeq = (state.tacticalChainLeft || 0) > 0;
    const clearTacticalSeq = () => {
        state.tacticalChainLeft = 0;
        state.tacticalSeqStep = 0;
        state.tacticalSeqLen = 0;
        state.tacticalSeqIntensity = 0;
        state.tacticalSeqAnchorMs = 0;
    };
    const seqStartMinMs = isBulletTc ? 16000 : 20000;
    const seqContMinMs = isBulletTc ? 11000 : 14000;
    const canRunStart = !isLowCrunch && taper < 0.42 && myMs > seqStartMinMs && !(isDecidedPos && !isMajorTactic && mateVal === 0);
    const canRunSeq = !isLowCrunch && taper < 0.55 && myMs > seqContMinMs && !(isDecidedPos && !chosenFeat.givesCheck && !chosenFeat.isSacrifice && mateVal === 0);
    const tankCooldownOk = isMajorTactic || (ply - (state.lastTankPly ?? -12)) >= 4;
    const isTacticalStart = Boolean(
        !isScramble && canRunStart && ply >= minTacticPly && isHardTactic &&
        !wasInTacticalSeq && tankCooldownOk
    );
    let inTacticalSeq = false;
    let tacticalStepNow = 0;
    let midSeqSacBoost = false;
    const clockHeadroomMult = isBulletTc
        ? clampVal(myMs / 45000, 0.72, 1.15)
        : (isBlitzTc ? clampVal(myMs / 150000, 0.78, 1.25) : clampVal(myMs / 420000, 0.85, 1.30));
    if (isTacticalStart) {
        const rawLen = tacticSeverity === 3 ? 7 : (tacticSeverity === 2 ? 5 : 4);
        const pvBonus = pvArr.length >= 6 ? 2 : (pvArr.length >= 4 ? 1 : 0);
        const deepComboBonus = (pvPlies >= 8 && depthComplexity >= 1.2) ? 2 : (pvPlies >= 6 && depthComplexity >= 0.9 ? 1 : 0);
        const maxSeqCap = isBulletTc ? 8 : (isBlitzTc ? 11 : 13);
        const scaledPvLen = Math.round((pvPlies + pvBonus + deepComboBonus) * (isBulletTc ? 0.85 : 1.0));
        const seqLen = Math.min(maxSeqCap, Math.max(isBulletTc ? Math.max(3, rawLen - 1) : rawLen, scaledPvLen));
        state.tacticalSeqLen = seqLen;
        state.tacticalSeqStep = 0;
        state.tacticalSeqIntensity = tacticSeverity;
        state.tacticalChainLeft = seqLen - 1;
        state.tacticalSeqAnchorMs = 0;
        inTacticalSeq = true;
        tacticalStepNow = 0;
    } else if (wasInTacticalSeq) {
        const shouldAbortSeq = isScramble || !canRunSeq || (isDecidedPos && !chosenFeat.givesCheck && !chosenFeat.isSacrifice && mateVal === 0 && !tr?.oppDeviated);
        if (shouldAbortSeq) {
            clearTacticalSeq();
            inTacticalSeq = false;
        } else {
            tacticalStepNow = (state.tacticalSeqStep || 0) + 1;
            state.tacticalSeqStep = tacticalStepNow;
            state.tacticalChainLeft = Math.max(0, (state.tacticalChainLeft || 0) - 1);
            // Mid-sequence sacrifices and major forcing combos actively extend the chain and re-anchor think budget.
            if (chosenFeat.isSacrifice) {
                midSeqSacBoost = true;
                const sacExt = isBulletTc ? 3 : (isBlitzTc ? 4 : 5);
                state.tacticalChainLeft = Math.max(state.tacticalChainLeft, sacExt);
                state.tacticalSeqIntensity = 3;
                state.tacticalSeqLen = Math.max(state.tacticalSeqLen || 0, tacticalStepNow + state.tacticalChainLeft + 1);
            } else if (isMajorTactic || (tacticSeverity >= 2 && (chosenFeat.givesCheck || tr?.oppDeviated || ctx.suddenReversal))) {
                const extendTo = isBulletTc ? 3 : (isBlitzTc ? 4 : 5);
                state.tacticalChainLeft = Math.max(state.tacticalChainLeft, extendTo);
                state.tacticalSeqIntensity = Math.max(state.tacticalSeqIntensity || 1, tacticSeverity);
                state.tacticalSeqLen = Math.max(state.tacticalSeqLen || 0, tacticalStepNow + state.tacticalChainLeft + 1);
            } else if (tacticSeverity >= 1 && (chosenFeat.isCapture || chosenFeat.givesCheck || landscape.sharpness >= 0.44)) {
                state.tacticalChainLeft = Math.max(state.tacticalChainLeft, isBulletTc ? 2 : 3);
                state.tacticalSeqLen = Math.max(state.tacticalSeqLen || 0, tacticalStepNow + state.tacticalChainLeft + 1);
            }
            inTacticalSeq = true;
        }
    }

    // Smooth opening-to-middlegame complexity ramp (0.0 at ply<=5, smoothly 1.0 at ply>=19)
    const openingRamp = Math.min(1, Math.max(0, (ply - 5) / 14));
    const isOpeningPhase = (ply <= 12 && openingRamp < 0.55 && !bigSurprise && !ctx.oppCreatedThreat && !inTacticalSeq);
    const midCurve = 1.05 + 0.15 * (1 - Math.abs(matPhase - 0.35) / 0.35);
    const endCurve = 0.72 - 0.14 * Math.min(1, Math.max(0, (matPhase - 0.70) / 0.30));
    const targetCurve = matPhase < 0.70 ? midCurve : endCurve;
    const phaseCalcMult = (0.45 * (1 - openingRamp)) + (targetCurve * openingRamp);
    const midPaceScale = Math.min(2.4, Math.max(0.85, (paceMs / 1800) * (0.45 + 0.65 * openingRamp) * (matPhase < 0.70 ? 1.04 : 0.76)));
    const isNaturalCastle = Boolean(isCastlingMove && !bigSurprise && !ctx.oppCreatedThreat && !tr?.oppGaveCheck && !inTacticalSeq);
    const isMaiaConfident = Boolean(typeof tr?.maiaTopProb === "number" && tr.maiaTopProb >= 0.55 && !bigSurprise && !ctx.oppCreatedThreat && !tr?.oppGaveCheck && !inTacticalSeq);
    const isClearOnlyChoice = Boolean(landscape.gap12 >= 140 && !chosenFeat.isSacrifice && !chosenInv?.isHiddenEngineTactic && !bigSurprise && !inTacticalSeq && !isTacticalStart && !tr?.oppGaveCheck);
    const openClks = tr?.hasClock ? { wMs: myMs, bMs: myMs, incMs } : null;

    if (isScramble && !bigSurprise && !(tr?.isTank && ply >= 18)) {
        T_recognition = 65 + Math.random() * 145;
        tag = "SCRAMBLE";
    } else if (ply <= 3 && !bigSurprise && !ctx.oppCreatedThreat && !ctx.forcedCheckTension) {
        const openMs = computeOpeningMoveDelayMs(ply, openClks);
        const openTrajFloor = traj ? Math.min(myMs * 0.25, traj.totalMs + 120) : 0;
        return recordAndReturn(Math.round(Math.max(openTrajFloor, openMs)), ply <= 1 ? "OPEN-WAIT" : "BOOK");
    } else if (ply <= 3) {
        T_recognition = Math.max(220, computeOpeningMoveDelayMs(ply, openClks) - T_saccade);
        tag = "BOOK";
    } else if (ctx.forcedCheckTension) {
        T_recognition = (240 + Math.random() * 320) * Math.min(1.6, midPaceScale);
        tag = "CHK-CHOICE";
    } else if ((isSimpleMate2 || (mateVal >= 2 && (isLowCrunch || isWinningConvert))) && !bigSurprise) {
        T_recognition = (190 + Math.random() * 440) * (isLowCrunch ? 0.65 : Math.min(1.25, Math.max(0.85, paceMs / 3500)));
        tag = mateVal <= 2 ? "MATE2" : "WIN-CONV";
    } else if (isPlannedFollow && !bigSurprise && !inTacticalSeq) {
        const seqDrop = Math.min(95, (state.plannedStreak || 1) * 32);
        const snapScale = isOpeningPhase ? 1.05 : Math.min(1.8, Math.max(0.8, paceMs / (isLongerTc ? 2300 : 2800)));
        const pvBase = isLongerTc ? 340 : 185;
        T_recognition = Math.max(isLongerTc ? 280 : 70, (pvBase - seqDrop + Math.random() * 300) * snapScale);
        tag = chosenFeat.givesCheck ? "CHK-FLOW" : "PV-SNAP";
    } else if (expectedTrapHit) {
        T_recognition = (360 + Math.random() * 520) * Math.min(1.55, midPaceScale);
        tag = "TRAP-HIT";
    } else if (chosenFeat.isRecapture && !bigSurprise && !inTacticalSeq) {
        const recapBase = isLongerTc ? 260 : 85;
        T_recognition = (recapBase + Math.random() * (isLongerTc ? 340 : 220)) * Math.min(1.6, Math.max(0.8, paceMs / 3200));
        tag = "RECAP";
    } else if (isNaturalCastle) {
        const castleBase = isLongerTc ? 360 : 180;
        T_recognition = (castleBase + Math.random() * 380) * Math.min(1.6, Math.max(0.8, paceMs / 3000));
        tag = "CASTLE";
    } else if (isMaiaConfident) {
        const confDrop = Math.min(0.45, Math.max(0, (tr.maiaTopProb - 0.55) * 1.1));
        T_recognition = (200 + Math.random() * 360) * (1 - confDrop) * Math.min(1.4, Math.max(0.75, paceMs / 3000));
        tag = "MAIA-SNAP";
    } else if (!bigSurprise && !inTacticalSeq && !ctx.oppCreatedThreat && ((ply <= 9 && landscape.gap12 < 85) || (openingFactor > 0.38 && !tr?.oppDeviated && landscape.gap12 < 55))) {
        const openBookMs = computeOpeningMoveDelayMs(ply, openClks, { isBook: true });
        T_recognition = Math.max(220, openBookMs - T_saccade);
        tag = "BOOK";
    } else if (isAttackFlow && !inTacticalSeq && Math.random() < 0.72) {
        T_recognition = (240 + Math.random() * 520) * Math.min(1.8, midPaceScale);
        tag = "ATK-FLOW";
    } else if (isClearOnlyChoice) {
        const clearBase = isLongerTc ? 380 : 240;
        T_recognition = (clearBase + Math.random() * 440) * Math.min(1.6, Math.max(0.8, paceMs / 3200));
        tag = "CLEAR-BEST";
    } else if ((isEasyWinningConvert || isDecidedPos) && !inTacticalSeq && (!dueForConvCheck || isLowCrunch || cpNow >= 500 || cpNow <= -600) && (isDecidedPos || state.timingRegime === "FLOW" || isLowCrunch || Math.random() < 0.78)) {
        T_recognition = ((isQuietNonForcing ? 220 : 120) + Math.random() * 280) * (isLowCrunch ? 0.65 : Math.min(1.45, Math.max(0.75, midPaceScale)));
        tag = "CONVERT";
    } else {
        T_recognition = (180 + Math.random() * 220) * Math.min(1.5, Math.max(0.8, (paceMs / 2800) * (0.4 + 0.6 * openingRamp)));
        if (dueForConvCheck && !isLowCrunch && cpNow < 500 && myMs > 38000) {
            state.lastConvCheckPly = ply;
            T_recognition += (850 + Math.random() * 950) * Math.min(1.35, Math.max(0.95, paceMs / 3200));
            tag = "CONV-CHK";
        } else if (!state.hasExitedTheory && ply >= 12 && ((tr?.volatilityIntegral || 0) >= 28 || tr?.oppDeviated || ctx.oppCreatedThreat)) {
            state.hasExitedTheory = true;
            T_recognition += (520 + Math.random() * 720) * Math.min(1.35, Math.max(0.9, (paceMs / 3200) * openingRamp));
            tag = "THEORY-EXIT";
        }
    }

    // --- 3) T_calc ---
    let T_calc = 0;
    const isFastRoutine = !inTacticalSeq && !affect.winToLossShock && (tag === "SCRAMBLE" || tag === "MATE2" || tag === "WIN-CONV" || tag === "PV-SNAP" || tag === "CHK-FLOW" || tag === "TRAP-HIT" || tag === "RECAP" || tag === "CASTLE" || tag === "MAIA-SNAP" || tag === "CLEAR-BEST" || tag === "BOOK" || tag === "ATK-FLOW" || tag === "CONVERT");
    if (!isFastRoutine) {
        const volNorm = Math.min(1.5, (tr?.volatilityIntegral || 0) / 55);
        const extOver = Math.max(0, landscape.extRatio - 1.22);
        const entNorm = Math.min(1.4, landscape.entropy / 1.35);
        const load = 0.34 * entNorm + 0.32 * landscape.sharpness + 0.22 * volNorm + 0.20 * extOver;

        const tierMultMap = { quick: 0.48, settled_early: 0.68, deliberate: 0.96, volatile: 1.32 };
        const tierMult = tierMultMap[tr?.tier] || 0.80;
        const calcFade = (1 - 0.82 * taper);
        const calcBaseMult = isLongerTc ? 0.88 : 0.56;
        T_calc = paceMs * calcBaseMult * tierMult * regimeMult * phaseCalcMult * calcFade * ((isLongerTc ? 0.62 : 0.46) + Math.pow(load, 1.15) * 1.05);

        if (ctx.moveSaliency < 0.35) T_calc *= (1.15 + (0.35 - ctx.moveSaliency) * 0.70);
        if (ctx.expectationScore < 0.40) T_calc *= (1.12 + (0.40 - ctx.expectationScore) * 0.65);
        if (ctx.forcedCheckTension) T_calc = Math.max(T_calc, (800 + Math.random() * 1400) * Math.min(2.0, Math.max(0.45, (paceMs / 3200) * openingRamp)) * calcFade);

        if (oppThink >= 2500 && !bigSurprise && !tr?.isTank && !inTacticalSeq && ctx.expectationScore >= 0.42) {
            const baseCredit = Math.max(0.45, 1 - Math.min(0.55, (oppThink - 1800) / 13000));
            const ponderCredit = tr?.oppDeviated ? (0.52 + 0.48 * baseCredit) : baseCredit;
            T_calc *= ponderCredit;
            if (ponderCredit <= 0.62 && tag === "CALC") tag = "PONDERED";
        } else if (oppThink > 0 && oppThink < 500 && !tr?.isTank && tag === "CALC") {
            T_calc *= (1.15 + Math.random() * 0.25);
        }

        if (chosenFeat.isRetreat && !chosenFeat.givesCheck) T_calc += (260 + Math.random() * 440) * Math.min(2.0, Math.max(0.35, (paceMs / 3200) * openingRamp)) * calcFade;
        if (landscape.cliffType === "DUAL_CLIFF") {
            T_calc += (350 + Math.random() * 720) * Math.min(2.0, Math.max(0.35, (paceMs / 3200) * openingRamp)) * calcFade;
            if (tag === "CALC") tag = "DUAL";
        } else if (landscape.sharpness >= 0.52 && tag === "CALC") {
            tag = "SHARP";
        }

        if (mateVal >= 2 && !isSimpleMate2 && !isLowCrunch && prevMoverCp < 320 && myMs > 30000) {
            const minMateCalc = ((mateVal >= 3 ? 1900 : 1100) + Math.random() * 2100) * Math.min(2.0, Math.max(0.4, paceMs / 3200)) * calcFade;
            T_calc = Math.max(T_calc, minMateCalc);
            tag = "MATE-CALC";
        }

        if (canRunStart && ((isTacticalStart && ply >= minTacticPly) || (!isBulletTc && tr?.isTank && ply >= 12 && !isDecidedPos))) {
            state.lastTankPly = ply;
            const actualElapsed = performance.now() - state.analysisStartTime;
            const sevNow = isTacticalStart ? (state.tacticalSeqIntensity || tacticSeverity || 1) : 1;
            const sevBase = sevNow >= 3 ? 1.28 : (sevNow === 2 ? 1.08 : 0.94);
            const depthMult = sevBase * (0.58 + 0.88 * depthComplexity);
            const startCap = isBulletTc
                ? clampVal((2600 + depthComplexity * 900) * clockHeadroomMult, 2300, 4400)
                : (isBlitzTc
                    ? clampVal((7800 + depthComplexity * 2100) * Math.min(1.15, clockHeadroomMult), 7200, 12200)
                    : clampVal(10800 + depthComplexity * 2200, 10800, 13800));
            const tsFloor = Math.min(1.8, Math.max(0.4, timeScale));
            const startFloor = (isBulletTc ? 780 : (isBlitzTc ? 2200 : 3000)) * tsFloor;
            const baseStart = isTacticalStart
                ? Math.max(startFloor * (0.72 + 0.38 * depthComplexity) * fastScale, paceMs * depthMult * (0.94 + 0.25 * Math.min(1.2, load)))
                : Math.max(startFloor * 0.85 * fastScale, paceMs * (matPhase < 0.70 ? 1.22 : 0.98));
            const jitteredStart = baseStart * (0.86 + rand() * 0.28);
            const targetStartMs = Math.min(startCap, Math.max(startFloor * 0.65 * fastScale, jitteredStart * Math.max(0.55, calcFade)));
            if (isTacticalStart) state.tacticalSeqAnchorMs = targetStartMs;
            T_calc = Math.max(T_calc, actualElapsed + 200, targetStartMs);
            tag = isTacticalStart ? "TACTIC-START" : "TANK";
        } else if (inTacticalSeq && !isTacticalStart && canRunSeq) {
            const sevNow = state.tacticalSeqIntensity || tacticSeverity || 1;
            const seqCapMax = isBulletTc
                ? clampVal((2600 + depthComplexity * 850) * clockHeadroomMult, 2200, 4100)
                : (isBlitzTc
                    ? clampVal((7800 + depthComplexity * 1800) * Math.min(1.12, clockHeadroomMult), 6800, 11200)
                    : clampVal(10800 + depthComplexity * 1800, 10400, 12800));
            let seqAnchor = state.tacticalSeqAnchorMs > 0
                ? state.tacticalSeqAnchorMs
                : Math.min(seqCapMax, Math.max(isBulletTc ? 850 : 2100, paceMs * (sevNow >= 3 ? 1.48 : 1.24)));
            // A fresh sacrifice mid-sequence re-anchors upward relative to remaining clock so it never shrinks into a quick click.
            if (midSeqSacBoost) {
                const sacAnchorTarget = Math.min(seqCapMax, Math.max(seqAnchor * 1.12, paceMs * (1.28 + 0.35 * depthComplexity)));
                seqAnchor = sacAnchorTarget;
            }
            state.tacticalSeqAnchorMs = seqAnchor;
            const clockDecayBonus = Math.max(0, (clockHeadroomMult - 0.9) * 0.08);
            const decayBase = clampVal(0.84 + Math.min(0.09, depthComplexity * 0.05) + clockDecayBonus, 0.84, 0.94);
            const effStep = midSeqSacBoost ? 0 : Math.min(5, Math.max(1, tacticalStepNow));
            const decay = midSeqSacBoost ? 1.0 : Math.max(0.50, Math.pow(decayBase, effStep));
            const plannedForcingExec = Boolean(tr?.onPlannedLine && !midSeqSacBoost && (chosenFeat.isCapture || chosenFeat.isRecapture || chosenFeat.givesCheck));
            const offScriptVerify = Boolean(midSeqSacBoost || tr?.oppDeviated || ctx.suddenReversal || (!tr?.onPlannedLine && tacticSeverity >= 2));
            const deepStepBoost = (!plannedForcingExec && (midSeqSacBoost || chosenInv?.isHiddenEngineTactic || isQuietBrilliant || (landscape.extRatio || 1) >= 1.30)) ? 0.16 : 0;
            const stepMod = offScriptVerify
                ? (1.04 + deepStepBoost + Math.random() * 0.22)
                : (plannedForcingExec ? (0.56 + Math.random() * 0.16) : (0.86 + deepStepBoost + Math.random() * 0.22));
            const seqFloor = isBulletTc ? Math.max(420, 950 * fastScale) : Math.max(850, 1650 * fastScale);
            const seqCap = Math.min(seqCapMax, seqAnchor * (offScriptVerify ? 1.08 : 0.94));
            const rawSeqMs = Math.max(seqFloor, seqAnchor * decay * stepMod) * Math.max(0.55, calcFade);
            const targetSeqMs = Math.min(seqCap, Math.max(seqFloor * 0.78, rawSeqMs));
            T_calc = targetSeqMs;
            tag = "TACTIC-SEQ";
        }
    }

    // --- 4) T_verify ---
    let T_verify = 0;
    const isSeqTag = (tag === "TACTIC-START" || tag === "TACTIC-SEQ");
    const surpriseRamp = 0.25 + 0.75 * openingRamp;
    const verifyScale = (0.35 + 0.65 * fastScale) * (1 - 0.80 * taper);
    if (affect.winToLossShock && !isScramble && ply >= 10) {
        const dropScale = Math.min(1.65, Math.max(1.0, (affect.advDropCp || 300) / 320));
        const recapFactor = chosenFeat.isRecapture ? 0.55 : 1.0;
        const minCollapseShock = (1600 + Math.random() * 2000) * dropScale * recapFactor * surpriseRamp * verifyScale * (1 - 0.55 * panic);
        T_verify += minCollapseShock;
        tag = "COLLAPSE!";
    } else if (affect.bigAdvLoss && !isScramble && ply >= 10 && !isLowCrunch && !isSeqTag) {
        const dropScale = Math.min(1.40, Math.max(0.85, (affect.advDropCp || 200) / 240));
        const recapFactor = chosenFeat.isRecapture ? 0.45 : 1.0;
        T_verify += (650 + Math.random() * 950) * dropScale * recapFactor * surpriseRamp * verifyScale * (1 - 0.55 * panic);
        if (tag === "CALC" || tag === "SHARP" || tag === "RECAP" || tag === "CONVERT" || tag === "PV-SNAP") tag = "ADV-LOSS";
    } else if (bigSurprise && !chosenFeat.isRecapture && !isScramble && ply >= 10 && !isLowCrunch && !isSeqTag) {
        const blunderScale = Math.min(1.55, Math.max(1.0, (affect.blunderGain || 150) / 240));
        const salBoost = 1.20 - ctx.moveSaliency * 0.40;
        const minShock = (1200 + Math.random() * 1700) * blunderScale * salBoost * surpriseRamp * verifyScale * (1 - 0.55 * panic);
        T_verify += minShock;
        tag = "SURPRISE!";
    } else if (ctx.oppCreatedThreat && !tr?.onPlannedLine && !chosenFeat.isRecapture && !isScramble && !isFastRoutine && !isLowCrunch && !isSeqTag) {
        T_verify += (380 + Math.random() * 580) * surpriseRamp * verifyScale * (1 - 0.50 * panic);
        if (tag === "CALC") tag = "THREAT-CHK";
    } else if (ply >= 14 && !isLowCrunch && tr?.oppDeviated && oppThink >= 6500 && !chosenFeat.isRecapture && !isScramble && !isFastRoutine && !isSeqTag &&
               ((tr?.maxEvalSwing || 0) >= 40 || landscape.sharpness >= 0.48 || landscape.gap12 >= 50)) {
        T_verify += (380 + Math.random() * 580) * openingRamp * verifyScale * (1 - 0.55 * panic);
        tag = "OPP-TANK";
    }

    if (ply >= 10 && !isLowCrunch && (chosenInv?.isHiddenEngineTactic || isQuietBrilliant) && panic < 0.45 && taper < 0.45 && myMs > Math.max(22000, scr.threshMs) && !isFastRoutine) {
        const minEureka = (1800 + depthComplexity * 2400 + Math.random() * (1400 + depthComplexity * 1100)) * (0.35 + 0.65 * fastScale);
        if ((T_saccade + T_recognition + T_calc + T_verify) < minEureka) {
            T_verify += minEureka - (T_saccade + T_recognition + T_calc + T_verify);
            tag = "EUREKA";
        }
    }

    // --- 5) T_narrative ---
    let narrativeMult = 1.0;
    if (affect.flagMode && !bigSurprise) {
        narrativeMult *= 0.42;
        tag = "FLAG";
    } else if (isLowCrunch) {
        narrativeMult *= (isWinningConvert ? 0.52 : 0.65);
        if (isWinningConvert && tag === "CALC") tag = "CRUNCH-WIN";
    } else if (affect.conversionBias && matPhase >= 0.55 && !chosenInv?.isHiddenEngineTactic && !isFastRoutine && !bigSurprise && tag !== "CONV-CHK") {
        narrativeMult *= (state.timingRegime === "FLOW" ? 0.62 : 0.85);
    }
    if (oppProfile.isRobotic && !isFastRoutine && !isLowCrunch && !affect.flagMode && tag !== "TANK" && tag !== "TACTIC-START" && tag !== "TACTIC-SEQ" && tag !== "EUREKA" && !bigSurprise) {
        narrativeMult *= (1.08 + Math.random() * 0.18);
        if (tag === "CALC") tag = "CONTRAST";
    }

    // paceMs already incorporates timeScale, so only scale fixed recognition/verify terms to avoid double-scaling T_calc.
    const panicCompress = isScramble ? 0.45 : (1 - 0.34 * panic);
    let rawTotal = (T_saccade + ((T_recognition + T_verify) * timeScale + T_calc)) * narrativeMult * panicCompress;

    // Asymmetric momentum-driven human jitter: brisk instinctive snaps punctuated by deliberate pauses
    const u1 = Math.max(1e-6, rand()), u2 = rand();
    const isSeqJitter = (tag === "TACTIC-START" || tag === "TACTIC-SEQ");
    const zMin = isSeqJitter ? -1.25 : -1.50;
    const zMax = isSeqJitter ? 1.25 : ((ply <= 6 && tag === "BOOK") ? 0.85 : (isLowCrunch ? 1.05 : 1.65));
    const z = Math.max(zMin, Math.min(zMax, Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)));
    const sigmaJit = tag === "TACTIC-SEQ"
        ? 0.18
        : (tag === "TACTIC-START"
            ? 0.26
            : ((!isOpeningPhase && !isScramble && !isLowCrunch && paceMs >= 3200) ? 0.30 : (isLowCrunch ? 0.22 : 0.28)));
    rawTotal *= Math.exp(z * sigmaJit);
    if (tag === "TACTIC-SEQ" && typeof T_calc === "number" && state.tacticalSeqAnchorMs > 0) {
        const seqCeil = state.tacticalSeqAnchorMs * ((midSeqSacBoost || tr?.oppDeviated || ctx.suddenReversal || (!tr?.onPlannedLine && tacticSeverity >= 2)) ? 1.08 : 0.94);
        rawTotal = Math.min(rawTotal, Math.max(T_calc, seqCeil));
    }

    const normalMinBase = Math.round((isBulletTc ? 150 : (isBlitzTc ? 240 : 780)) * Math.min(1.8, Math.max(0.4, timeScale)));
    let minFloorMs = ply === 0
        ? (!isCgSite() && !isScramble ? (isBulletTc ? 340 + Math.random() * 190 : 540 + Math.random() * 280) : (isBulletTc ? 190 : 280))
        : (isLowCrunch ? (isBulletTc ? 120 : 180) : normalMinBase);
    if (!isScramble && !isLowCrunch && !isBulletTc && !affect.flagMode && state.timingRegime !== "FLOW" && ply >= 14 && isQuietNonForcing && !chosenFeat.isRecapture && !isSimpleMate2) {
        const quietScale = (0.42 + 0.58 * fastScale) * (1 - 0.72 * taper);
        minFloorMs = Math.max(120, ((chosenFeat.isRetreat || chosenFeat.isWeirdRookLift)
            ? (540 + Math.random() * 340)
            : (420 + Math.random() * 260)) * quietScale);
        rawTotal = Math.max(rawTotal, minFloorMs);
    } else if (ply === 0) {
        rawTotal = Math.max(rawTotal, minFloorMs);
    }

    if (!isScramble && settings.scrambleMode && taper > 0) {
        const scrTarget = scr.minMs + Math.random() * (scr.maxMs - scr.minMs);
        const blend = 0.85 * taper;
        rawTotal = rawTotal * (1 - blend) + scrTarget * blend;
        minFloorMs = Math.min(minFloorMs, Math.max(80, scr.minMs));
    }

    // When Human Timing is OFF, fall back to the manual Delay Window (minDelay–maxDelay).
    const isCustomTiming = !settings.humanMode;
    let customMinMs = 0, customMaxMs = 0;
    if (isCustomTiming) {
        customMinMs = Math.min(180, Math.max(0, parseFloat(settings.minDelay) || 0)) * 1000;
        customMaxMs = Math.min(180, Math.max(customMinMs / 1000, parseFloat(settings.maxDelay) || 0)) * 1000;
    }

    // --- 6) Anti-metronome tempo contrast (creates natural burst/pause cadence) ---
    const rec = Array.isArray(state.recentThinkTimes) ? state.recentThinkTimes : [];
    if (!isCustomTiming && rec.length >= 4 && ply >= 8 && !isScramble && !isLowCrunch && !isWinningConvert && !affect.flagMode && tag !== "TANK" && tag !== "TACTIC-START" && tag !== "TACTIC-SEQ" && tag !== "EUREKA" && !bigSurprise && !isSimpleMate2) {
        const recent4 = rec.slice(-4);
        const recMean = recent4.reduce((a, b) => a + b, 0) / recent4.length;
        const recVar = recent4.reduce((a, b) => a + (b - recMean) * (b - recMean), 0) / recent4.length;
        const recCV = recMean > 100 ? (Math.sqrt(recVar) / recMean) : 0;
        if (recCV < 0.28 && Math.abs(rawTotal - recMean) < recMean * 0.24) {
            const goFast = state.timingRegime === "FLOW" || Math.random() < 0.56;
            const nudge = goFast ? (0.54 + Math.random() * 0.16) : (1.35 + Math.random() * 0.37);
            rawTotal = Math.max(minFloorMs, rawTotal * nudge);
            if (goFast && tag === "CALC") tag = "FLOW-SNAP";
        }
    }

    // Smooth opening-to-middlegame ceiling scaled cleanly to paceMs
    if (!isScramble && !isCustomTiming && ply < 20 && !((tag === "TACTIC-START" || tag === "TACTIC-SEQ") && ply >= 8)) {
        const openScale = Math.min(1.45, Math.max(0.45, paceMs / 3200));
        const openCeilingMs = (ply <= 5
            ? (2200 + Math.random() * 1100) * openScale
            : (ply <= 11
                ? (3400 + (ply - 5) * 480) * openScale
                : (5600 + (ply - 11) * 680) * openScale));
        rawTotal = Math.min(rawTotal, Math.max(minFloorMs, openCeilingMs));
    }

    if (isCustomTiming) {
        const compU = Math.max(0, Math.min(1, rawTotal / Math.max(1200, paceMs * 1.6)));
        const spanMs = Math.max(0, customMaxMs - customMinMs);
        rawTotal = customMinMs + spanMs * Math.min(1, Math.max(0, 0.15 + 0.55 * compU + 0.30 * Math.random()));
        if (ply === 0 && !isCgSite() && customMaxMs >= 600) rawTotal = Math.max(rawTotal, Math.min(customMaxMs, minFloorMs));
        minFloorMs = Math.min(minFloorMs, customMinMs);
    }

    const overhead = Math.max(100, settings.localMoveOverhead || 120);
    const isTacSeqTag = (tag === "TACTIC-START" || tag === "TACTIC-SEQ" || (chosenFeat.isSacrifice && !isScramble && !isLowCrunch));
    const isLongThinkTag = (tag === "TANK" || isTacSeqTag || tag === "EUREKA" || tag === "COLLAPSE!" || tag === "SURPRISE!");
    const baseNormalCap = isBulletTc
        ? (isTacSeqTag ? 4400 : (isLongThinkTag ? 3200 : 2600))
        : (isBlitzTc
            ? (isTacSeqTag ? 12200 : (isLongThinkTag ? 10500 : 4800))
            : (isLongThinkTag ? 14000 : 7500));
    const clockFracCap = isTacSeqTag
        ? (isBulletTc ? 0.13 : 0.16)
        : (isBulletTc ? 0.085 : 0.14);
    const safeMyMs = Number.isFinite(myMs) && myMs > 0 ? myMs : 60000;
    const safeCapMs = isCustomTiming
        ? Math.max(60, Math.min(customMaxMs || 180000, safeMyMs * 0.35, safeMyMs - overhead - 200))
        : (isLowCrunch
            ? clampAntiFlagMs(0, 120, isBulletTc ? 950 : 1400, safeMyMs, overhead, 0.085, timeScale).capMs
            : clampAntiFlagMs(0, 180, baseNormalCap, safeMyMs, overhead, clockFracCap, timeScale).capMs);
    const safeRaw = Number.isFinite(rawTotal) ? rawTotal : Math.min(safeCapMs, paceMs);
    const trajFloorNorm = traj ? Math.min(safeCapMs, traj.totalMs) : minFloorMs;
    let targetTotalMs = Math.round(Math.min(safeCapMs, Math.max(minFloorMs, trajFloorNorm, safeRaw)));

    // Prevent back-to-back tactical/sacrifice moves from slamming onto identical timestamps (e.g. 1.68s -> 1.68s).
    const prevThinkRef = Number.isFinite(state._lastTargetThinkMs)
        ? state._lastTargetThinkMs
        : (Array.isArray(state.recentThinkTimes) && state.recentThinkTimes.length ? state.recentThinkTimes[state.recentThinkTimes.length - 1] : 0);
    if (isTacSeqTag && !isCustomTiming && prevThinkRef > 0 && Math.abs(targetTotalMs - prevThinkRef) <= Math.max(90, prevThinkRef * 0.06)) {
        const seqUpper = (tag === "TACTIC-SEQ" && state.tacticalSeqAnchorMs > 0)
            ? Math.min(safeCapMs, Math.round(state.tacticalSeqAnchorMs * (midSeqSacBoost ? 1.12 : 1.08)))
            : safeCapMs;
        const upRoom = seqUpper - targetTotalMs;
        const downRoom = targetTotalMs - minFloorMs;
        const stepFrac = 0.12 + Math.random() * 0.12;
        if (upRoom >= Math.max(140, targetTotalMs * 0.11) && (midSeqSacBoost || Math.random() < 0.55 || downRoom < 140)) {
            targetTotalMs = Math.round(Math.min(seqUpper, targetTotalMs * (1 + stepFrac)));
        } else if (downRoom >= Math.max(120, targetTotalMs * 0.11)) {
            targetTotalMs = Math.round(Math.max(minFloorMs, targetTotalMs * (1 - stepFrac)));
        }
    }

    return recordAndReturn(targetTotalMs, tag);
}

function computeNarrativeAffect(pv1, side, tr, myMs, oppMs, fen = "") {
    const clampAffectCp = (v) => Math.max(-650, Math.min(650, v));
    const currWhiteCpLive = pv1 ? (side === "w" ? pv1.cpMover : -pv1.cpMover) : null;
    if (!state.recentWhiteEvalHistory) state.recentWhiteEvalHistory = [];
    if (currWhiteCpLive !== null) {
        state.recentWhiteEvalHistory.push(currWhiteCpLive);
        if (state.recentWhiteEvalHistory.length > 6) state.recentWhiteEvalHistory.shift();
    }
    const prevWhiteCp = typeof state.lastExpectedWhiteCp === "number" ? state.lastExpectedWhiteCp : currWhiteCpLive;
    if (tr) {
        tr.prevExpectedMoverCp = (typeof prevWhiteCp === "number") ? (side === "w" ? prevWhiteCp : -prevWhiteCp) : (pv1?.cpMover || 0);
    }
    const prevMoverCpRef = (typeof prevWhiteCp === "number") ? (side === "w" ? prevWhiteCp : -prevWhiteCp) : (pv1?.cpMover || 0);
    const oppBlunderGain = (currWhiteCpLive !== null && prevWhiteCp !== null)
        ? ((side === "w" ? 1 : -1) * (clampAffectCp(currWhiteCpLive) - clampAffectCp(prevWhiteCp))) : 0;
    const peakRecentCp = state.recentWhiteEvalHistory.length
        ? Math.max(...state.recentWhiteEvalHistory.map(c => side === "w" ? c : -c)) : (pv1?.cpMover || 0);
    const cpNow = pv1?.cpMover || 0;
    const cpNowCapped = clampAffectCp(cpNow);
    const prevMoverCapped = clampAffectCp(prevMoverCpRef);

    const parts = (fen || "").split(" ");
    const curPly = tr?.ply ?? (((parseInt(parts[5], 10) || 1) - 1) * 2 + (side === "b" ? 1 : 0));
    const prevWinStreak = state.winningStreakPlies || 0;
    const prevWinPeak = state.sustainedWinPeakCp || 0;
    const hadSustainedWin = prevWinStreak >= 4 && prevWinPeak >= 180;
    const advShockCdOk = (curPly - (state.lastAdvantageLossShockPly ?? -99)) >= 14;
    const advDropCdOk = (curPly - (state.lastAdvDropPly ?? -99)) >= 10;

    const winToLossShock = Boolean(
        hadSustainedWin &&
        advShockCdOk &&
        cpNowCapped <= -70 &&
        (prevWinPeak - cpNowCapped) >= 260
    );
    const bigAdvLoss = Boolean(
        !winToLossShock &&
        advDropCdOk &&
        cpNowCapped < 280 &&
        prevMoverCapped >= 120 &&
        (prevMoverCapped - cpNowCapped) >= 180 &&
        (prevWinStreak >= 2 || prevMoverCapped >= 220)
    );

    if (winToLossShock) {
        state.lastAdvantageLossShockPly = curPly;
        state.lastAdvDropPly = curPly;
        state.winningStreakPlies = 0;
        state.sustainedWinPeakCp = 0;
    } else {
        if (bigAdvLoss) state.lastAdvDropPly = curPly;
        if (cpNow >= 140) {
            state.winningStreakPlies = prevWinStreak + 1;
            state.sustainedWinPeakCp = Math.max(prevWinPeak, cpNow);
        } else if (cpNow >= 60 && prevWinStreak > 0) {
            state.sustainedWinPeakCp = Math.max(cpNow, Math.round(prevWinPeak * 0.92));
        } else {
            state.winningStreakPlies = 0;
            state.sustainedWinPeakCp = 0;
        }
    }

    return {
        bailoutShock: (oppBlunderGain >= 95 && cpNow >= -80),
        blunderGain: oppBlunderGain,
        winToLossShock,
        bigAdvLoss,
        advDropCp: Math.max(0, winToLossShock ? (prevWinPeak - cpNow) : (prevMoverCpRef - cpNow)),
        missedWinTilt: (peakRecentCp >= 200 && (peakRecentCp - cpNow) >= 140),
        conversionBias: (cpNow >= 180),
        flagMode: Boolean(settings.flagOppMode && (myMs - oppMs) >= 20000 && oppMs <= 25000 && cpNow >= -180)
    };
}

function computeHumanGradientDecision(bestMove, mpv, fen, clocks, opts = {}) {
    const pickMove = opts?.pickMove !== false;
    const parts = (fen || "").split(" ");
    const side = parts[1] || "w";
    const tr = state.searchTrace || {};
    const matPhase = tr.matPhase ?? 0.2;
    const endgameFactor = Math.pow(matPhase, 1.35);

    const myMs = clocks ? (side === "w" ? clocks.wMs : clocks.bMs) : 60000;
    const oppMs = clocks ? (side === "w" ? clocks.bMs : clocks.wMs) : 60000;
    const incMs = clocks ? clocks.incMs : 0;
    const scr = getScrambleConfig();
    const effectiveMs = myMs + incMs * 16;
    const panic = (clocks && myMs <= scr.threshMs)
        ? Math.max(0.55, Math.min(1.0, 0.55 + 0.45 * (1 - myMs / Math.max(1000, scr.threshMs))))
        : (1 / (1 + Math.exp((effectiveMs - 16000) / 5500)));

    const legalCount = tr.legalCount ?? 20;
    const pv1 = mpv?.[1] || null;
    const pv2 = mpv?.[2] || null;
    const pv3 = mpv?.[3] || null;
    const pv4 = mpv?.[4] || null;
    const pv5 = mpv?.[5] || null;
    const pv6 = mpv?.[6] || null;
    const pv7 = mpv?.[7] || null;
    const b64 = tr.b64 || fenToBoard64(fen);

    const landscape = computePositionLandscape(mpv, tr);
    const oppProfile = computeOpponentFingerprint();
    const affect = computeNarrativeAffect(pv1, side, tr, myMs, oppMs, fen);

    let chosenObj = pv1;
    let chosenMove = bestMove;

    const shallowSet = new Set();
    for (const hd of [2, 3, 4, 5]) {
        if (tr.movesByDepth?.[hd]) shallowSet.add(tr.movesByDepth[hd]);
    }
    const depthOk = (p) => p && p.move && Math.abs((p.depth || 0) - (pv1?.depth || 0)) <= 2;

    const sr = getSkillReductionProfile();
    let activePresetName = settings.humanPreset || "master";
    let preset = HUMAN_PRESETS[activePresetName] || HUMAN_PRESETS.master;
    const suspWeightMap = { beginner: 1.50, novice: 1.40, casual: 1.30, intermediate: 1.22, club: 1.15, expert: 0.95, master: 0.65, tal: 0.55, hikaru: 0.38, gm: 0.22, stealth: 0.10 };
    let suspWeight = suspWeightMap[activePresetName] ?? 0.65;
    let autoEloForEv = null;
    let autoEvalNow = 0;
    if (settings.autoSkill) {
        const evForYou = getEvalForYouFromPV(pv1, fen);
        const autoElo = smoothAutoSkillElo(computeAutoSkillElo(evForYou), "sf");
        state._activeAutoSkillElo = autoElo;
        state._activeAutoSkillEval = evForYou;
        autoEloForEv = Math.max(600, autoElo - sr.eloDrop);
        autoEvalNow = evForYou;
        const dyn = eloToHumanPreset(autoEloForEv);
        preset = dyn;
        activePresetName = dyn.name;
        suspWeight = dyn.suspWeight;
    }
    preset = applySkillReductionToPreset(preset, sr);
    suspWeight = suspWeight * Math.min(2.2, sr.modScale);
    const isHighTier = sr.level <= 55 && (activePresetName === "hikaru" || activePresetName === "gm" || activePresetName === "stealth");
    const isLowTier = sr.level >= 75 || (activePresetName === "beginner" || activePresetName === "novice" || activePresetName === "casual" || activePresetName === "intermediate");
    const isHikaru = (activePresetName === "hikaru" && sr.level <= 55);
    const isImmediateMate = Boolean(
        sr.level < 95 && pv1 && (
            (isCheckmateMove(fen, pv1.move) && sr.level < 90) ||
            (pv1.type === "mate" && pv1.rawVal > 0 && sr.level < 80 && (
                pv1.rawVal === 1 ||
                (pv1.rawVal === 2 && activePresetName !== "beginner" && activePresetName !== "novice")
            ))
        )
    );

    const sqXY = (sq) => (sq && sq.length >= 2) ? { f: sq.charCodeAt(0) - 97, r: 8 - parseInt(sq[1], 10) } : null;
    const oppXY = sqXY(state.oppLastTo);
    const ourXY = sqXY(state.lastOurTo);

    const selGapEarly = ((tr.seldepthByDepth?.[landscape.lastD]) || landscape.lastD) - landscape.lastD;
    const pv1MissedEarly = pv1 ? !shallowSet.has(pv1.move) : false;
    let mom = state.humanMomentum || 0;
    let streak = state.momentumStreak || 0;

    if (streak >= 3) { mom = -0.35; streak = 0; }
    else if (pv1MissedEarly || selGapEarly >= 8 || (tr.flipCount || 0) >= 2) mom = Math.max(-0.85, mom - 0.35);
    else mom = mom * 0.65;

    const isUncertain = pv1MissedEarly || selGapEarly >= 8 || mom < -0.15;
    const isHotMomentum = !isUncertain && mom > 0.30;

    const scoreHumanIntent = (p, rankIdx, cpRef) => {
        const feat = analyzeMoveFeatures(p.move, b64, side, state.oppLastTo);
        const inv = computeDepthInversion(p.move, rankIdx, p.cpMover, tr);
        const susp = computeAestheticSuspicion(p.move, feat, inv, tr, landscape);

        let h = feat.score - susp * suspWeight;

        // Narrative & Psychological Biases
        if (cpRef >= -90 && feat.repCount >= 2) h -= 5000;
        else if (cpRef >= -60 && feat.repCount === 1) h -= 240;

        if (affect.flagMode) {
            if (feat.isQueenTrade || (feat.isCapture && feat.capVal >= 5)) h -= 22;
            if (feat.givesCheck || feat.nearEnemyKing) h += 16;
        } else if (affect.conversionBias) {
            if (feat.isCapture) h += (feat.isQueenTrade ? 38 : 24);
            if (p.wdl && p.wdl[2] <= 40) h += 12;
        } else if (Math.abs(cpRef) < 75 && feat.isQueenTrade) {
            h -= (isHikaru ? 20 : 10);
        }

        if (affect.missedWinTilt && (feat.givesCheck || feat.nearEnemyKing || feat.isCapture)) h += 14;
        if (cpRef > 60 && matPhase >= 0.65 && feat.isKingActiveEnd) h += 20;
        if (matPhase >= 0.65 && feat.isEndgamePawnPush) h += 20;
        if (cpRef < -120) {
            if (feat.isCapture && !feat.isRecapture) h -= 14;
            if (feat.givesCheck || feat.nearEnemyKing) h += 18;
        }
        if (isHotMomentum && (feat.givesCheck || feat.nearEnemyKing || feat.isCapture)) h += 12;
        if (activePresetName === "tal") {
            if (feat.givesCheck) h += 16;
            if (feat.isSacrifice) h += 24;
            if (feat.nearEnemyKing) h += 14;
            if (feat.isQueenTrade && cpRef < 150) h -= 18;
        }
        if (isUncertain) {
            if (feat.isSacrifice && !feat.isRecapture) h -= 24;
            if (feat.isCastling || feat.isQueenTrade || (!feat.isCapture && !feat.isRetreat)) h += 10;
        }

        // Horizon Gating: strongly penalize depth-12+ miracles when not in a Tank (except Stealth)
        if (inv.isHiddenEngineTactic && !tr.isTank && activePresetName !== "stealth") {
            h -= Math.round(48 * suspWeight);
        }
        // Temptation of shallow traps for lower tiers
        if (inv.isPoisonedTrap && (activePresetName === "club" || activePresetName === "expert")) {
            h += 14;
        }

        // 2D Spatial Attention Heatmap + Plan Continuity
        const toXY = sqXY(p.move.slice(2, 4));
        if (toXY && state.attentionMap) {
            const heat = state.attentionMap[toXY.r * 8 + toXY.f] || 0;
            h += heat * 8;
            if (heat < 0.15 && !feat.isCapture && !feat.givesCheck && !feat.nearEnemyKing) h -= 8;
        }
        if (state.lastOurTo && p.move.slice(0, 2) === state.lastOurTo) h += 10;
        if (oppXY && toXY) {
            const dOpp = Math.abs(toXY.f - oppXY.f) + Math.abs(toXY.r - oppXY.r);
            if (dOpp <= 2) h += 9;
            else if (Math.abs(toXY.f - oppXY.f) >= 4 && !feat.isCapture && !feat.givesCheck && !feat.nearEnemyKing) h -= 10;
        }
        if (ourXY && toXY) {
            const dOur = Math.abs(toXY.f - ourXY.f) + Math.abs(toXY.r - ourXY.r);
            if (dOur <= 2 && feat.piece !== "k") h += 6;
        }
        if (shallowSet.has(p.move)) h += 14;
        if (tr.plannedReply && p.move.slice(0, 4) === tr.plannedReply.slice(0, 4)) h += 16;

        return { feat, inv, susp, h };
    };

    const pv1Feat = analyzeMoveFeatures(pv1?.move || bestMove, b64, side, state.oppLastTo);
    const gap12Live = landscape.gap12;
    const formFactor = state.gameFormFactor || 1.0;
    const effTargetTop1 = Math.min(0.88, Math.max(0.10, preset.targetTop1 * (2 - formFactor)));
    const effTargetAcpl = Math.max(3, (preset.targetAcpl || 15) * formFactor);
    // Wait until >= 8 non-forced moves before gently nudging pacing toward target top-1 / ACPL
    // so clean opening moves never trigger a forced blunder right out of theory.
    const curTop1Rate = (state.nonForcedCount || 0) >= 8 ? (state.top1Count / state.nonForcedCount) : effTargetTop1;
    const top1Excess = Math.max(0, curTop1Rate - effTargetTop1);
    const curAcpl = (state.humanMoveCount || 0) >= 8 ? ((state.humanCpLossSum || 0) / state.humanMoveCount) : effTargetAcpl;
    const acplDeficit = Math.max(0, effTargetAcpl - curAcpl);
    const acplSurplus = Math.max(0, curAcpl - effTargetAcpl * 1.25);

    let chosenInv = { shallowRank: 1, rankJump: 0, cpGainFromShallow: 0, isHiddenEngineTactic: false, isPoisonedTrap: false };

    const hangsQueenMove = (uci, feat) => {
        if (!b64 || !uci || uci.length < 4 || feat.piece !== "q" || feat.isQueenTrade) return false;
        const ff = uci.charCodeAt(0) - 97, fr = 8 - parseInt(uci[1], 10);
        const tf = uci.charCodeAt(2) - 97, trIdx = 8 - parseInt(uci[3], 10);
        if (ff < 0 || ff > 7 || fr < 0 || fr > 7 || tf < 0 || tf > 7 || trIdx < 0 || trIdx > 7) return false;
        const nb = b64.slice();
        nb[trIdx * 8 + tf] = nb[fr * 8 + ff];
        nb[fr * 8 + ff] = ".";
        return (seeCapture(nb, trIdx * 8 + tf, side !== "w") - (feat.capVal || 0)) >= 6;
    };

    if (pickMove && !sr.skipMoveMod && pv1 && pv2 && legalCount > 2 && !isImmediateMate && myMs > 3500) {
        const cp = pv1.cpMover;
        let pickedCritMiss = false;

        if (pv1.type === "mate" && pv1.rawVal >= 3 && pv2 && depthOk(pv2) && pv2.cpMover >= 450 && activePresetName !== "stealth") {
            const pracAlts = [pv2, pv3].filter(p => depthOk(p) && p.cpMover >= 450);
            const pracChance = activePresetName === "gm" ? 0.35 : 0.62;
            if (pracAlts.length > 0 && Math.random() < pracChance) {
                const bestPrac = pracAlts.map(p => ({ p, ...scoreHumanIntent(p, 2, p.cpMover) })).sort((a, b) => b.h - a.h)[0];
                chosenObj = bestPrac.p;
                chosenMove = bestPrac.p.move;
                chosenInv = bestPrac.inv;
                pickedCritMiss = true;
            }
        }

        const freePieceFloor = (activePresetName === "beginner" || activePresetName === "novice") ? 5 : 3;
        const isFreeBigPiece = pv1Feat.isFreeCapture && (pv1Feat.capVal || 0) >= freePieceFloor;
        const skipCritMissInOpening = isHighTier && (tr.ply || 0) <= 4;
        const acplBoost = acplDeficit > 8 ? Math.min(0.05, acplDeficit / 260) : (acplSurplus > 8 ? -Math.min(0.10, acplSurplus / 80) : 0);
        if (!pickedCritMiss && gap12Live >= 40 && !pv1Feat.isRecapture && !isFreeBigPiece && !skipCritMissInOpening && preset.critMissRate > 0) {
            let safeFloor, maxLoss, missChance;
            const maxLossCap = Math.min(900, 190 + sr.extraLossCp);
            const missCap = Math.min(0.92, sr.level >= 75 ? 0.85 : 0.35);
            if (cp >= 140) {
                safeFloor = sr.level >= 75 ? Math.max(-650, cp - preset.maxCritLoss) : (isHighTier ? Math.max(95, cp - preset.maxCritLoss) : Math.max(30, cp - preset.maxCritLoss));
                maxLoss = Math.min(maxLossCap, isHighTier ? preset.maxCritLoss : (isUncertain ? (preset.maxCritLoss + 25) : preset.maxCritLoss));
                missChance = isHotMomentum ? preset.critMissRate * 0.72 : Math.min(missCap, preset.critMissRate + (isHighTier ? 0.005 : 0.02));
            } else if (cp <= -100) {
                safeFloor = cp - preset.maxCritLoss;
                maxLoss = Math.min(maxLossCap, preset.maxCritLoss);
                missChance = Math.min(missCap, preset.critMissRate + (isHighTier ? 0.005 : 0.02));
            } else {
                safeFloor = sr.level >= 75 ? preset.minEvenFloor : Math.max(-180, preset.minEvenFloor);
                maxLoss = Math.min(maxLossCap, isHighTier ? preset.maxCritLoss : (isUncertain ? (preset.maxCritLoss + 20) : preset.maxCritLoss));
                missChance = (isUncertain && !isHighTier)
                    ? Math.min(missCap, preset.critMissRate + 0.03)
                    : (isHotMomentum ? preset.critMissRate * 0.68 : preset.critMissRate);
            }
            if (landscape.sharpness >= 0.55 && !isHighTier) missChance = Math.min(missCap, missChance + 0.02);
            if (panic >= 0.74 && sr.level < 80) missChance *= 0.65;
            missChance = Math.max(0.0, Math.min(missCap, missChance + acplBoost));

            const allowQueenDrop = sr.level >= 80;
            const critAlts = [pv2, pv3, pv4, pv5, pv6, pv7]
                .map((p, i) => ({ p, rank: i + 2 }))
                .filter(x => depthOk(x.p))
                .map(x => ({ p: x.p, ...scoreHumanIntent(x.p, x.rank, cp), loss: pv1.cpMover - x.p.cpMover }))
                .filter(x => x.loss >= 20 && x.loss <= maxLoss && x.p.cpMover >= safeFloor && (allowQueenDrop || !hangsQueenMove(x.p.move, x.feat)) && x.feat.score >= (sr.level >= 75 ? -80 : (isLowTier ? -26 : -14)) && !(cp >= -60 && x.feat.repCount >= 1));

            if (critAlts.length > 0 && Math.random() < missChance) {
                // Prefer smaller natural inaccuracies over jumping straight to the biggest blunder.
                critAlts.sort((a, b) => (a.loss - b.loss) * 0.8 + (b.h - a.h) * 0.2);
                const pickIdx = (critAlts.length > 1 && Math.random() < 0.28) ? 1 : 0;
                chosenObj = critAlts[pickIdx].p;
                chosenMove = critAlts[pickIdx].p.move;
                chosenInv = critAlts[pickIdx].inv;
                pickedCritMiss = true;
            }
        }

        if (!pickedCritMiss) {
            let budgetCp;
            if (cp < -120) budgetCp = Math.round(preset.baseBudget * (isHighTier ? 1.05 : 1.15));
            else if (cp > 140) budgetCp = Math.max(isHighTier ? 18 : 38, Math.round(preset.baseBudget * (isHighTier ? 1.15 : 1.25)));
            else budgetCp = Math.round(preset.baseBudget * (1 - 0.30 * endgameFactor) * (1 - 0.40 * panic) * (1 + (isHighTier ? 0.06 : 0.16) * landscape.sharpness));

            if (acplDeficit > 8 && activePresetName !== "stealth") {
                budgetCp = Math.round(budgetCp * (1 + Math.min(0.25, acplDeficit / Math.max(16, effTargetAcpl * 2))));
            } else if (acplSurplus > 8) {
                budgetCp = Math.max(8, Math.round(budgetCp * 0.65));
            }
            if (isHighTier && (tr.ply || 0) <= 8) budgetCp = Math.min(budgetCp, activePresetName === "hikaru" ? 26 : 18);

            const pv1Repeats = pv1Feat.repCount >= 1 && cp >= -90;
            const repExtraBudget = pv1Repeats ? (pv1Feat.repCount >= 2 ? 95 : 55) : 0;
            const isAutoEvenSoft = Boolean(settings.autoSkill && autoEloForEv !== null && autoEvalNow >= 1.5 && autoEloForEv < 2100 && activePresetName !== "stealth");
            const autoEvenBudget = isAutoEvenSoft
                ? Math.round(Math.min(220, Math.max(0, autoEvalNow - 1.0) * 48 * ((2100 - autoEloForEv) / 1500)))
                : 0;
            const effBudgetCp = Math.max(budgetCp + autoEvenBudget, repExtraBudget);
            const nonCritFloor = cp >= 140
                ? (isAutoEvenSoft ? Math.min(40, Math.max(-60, cp - effBudgetCp)) : (isHighTier ? Math.max(95, cp - effBudgetCp) : (isLowTier ? -140 : 40)))
                : (cp <= -100 ? cp - effBudgetCp : preset.minEvenFloor);
            let cands = [pv1, pv2, pv3, pv4, pv5, pv6, pv7]
                .map((p, idx) => ({ p, idx }))
                .filter(x => x.p && x.p.move && (x.idx === 0 || (depthOk(x.p) && x.p.cpMover >= nonCritFloor)) && (pv1.cpMover - x.p.cpMover) <= effBudgetCp)
                .map(x => {
                    const res = scoreHumanIntent(x.p, x.idx + 1, cp);
                    const cpLoss = Math.max(0, pv1.cpMover - x.p.cpMover);
                    return { p: x.p, idx: x.idx, ...res, cpLoss };
                });
            if (cp >= -90 && cands.some(c => c.feat.repCount < 2 && c.p.cpMover >= -90)) {
                cands = cands.filter(c => c.feat.repCount < 2);
            }
            if (sr.level < 80 && !hangsQueenMove(pv1.move, pv1Feat) && cands.some(c => !hangsQueenMove(c.p.move, c.feat))) {
                cands = cands.filter(c => !hangsQueenMove(c.p.move, c.feat));
            }

            const hasCleanAlt = cands.some(c => c.idx > 0 && c.feat.score >= -10);
            const rawLossSlope = acplDeficit > 8 ? (isHighTier ? 1.15 : 0.80) : (isHighTier ? 1.35 : 0.95);
            const lossSlope = isAutoEvenSoft
                ? Math.max(0.28, rawLossSlope * (1 - Math.min(0.65, Math.max(0, autoEvalNow - 1.2) * 0.14 * ((2100 - autoEloForEv) / 1500))))
                : rawLossSlope;
            const iprNudge = (acplDeficit > 8 && hasCleanAlt && activePresetName !== "stealth") ? -Math.min(6, acplDeficit * 0.25) : 0;
            const evenTopNudge = (isAutoEvenSoft && hasCleanAlt)
                ? -Math.min(18, Math.max(0, autoEvalNow - 1.2) * 4.5 * ((2100 - autoEloForEv) / 1500))
                : 0;
            cands.forEach(c => {
                const effLoss = Math.max(0, c.cpLoss - (isHighTier ? 3 : 6));
                const top1Adj = (c.idx === 0 && hasCleanAlt && (top1Excess > 0.08 || iprNudge < 0 || evenTopNudge < 0))
                    ? (-(top1Excess * (isHighTier ? 24 : 45) + (isHighTier ? 2 : 4)) + iprNudge + evenTopNudge) : 0;
                const altFloorPenalty = (c.idx > 0 && c.feat.score < -10) ? -24 : 0;
                c.utility = c.h + top1Adj + altFloorPenalty - effLoss * lossSlope;
            });

            if (cands.length > 1) {
                const tempBase = Math.max(6, preset.temp || 14);
                const temp = landscape.cliffType === "OPEN_CROSSROADS" ? tempBase * 1.28 : tempBase;
                const maxU = Math.max(...cands.map(c => c.utility));
                const weights = cands.map(c => Math.exp((c.utility - maxU) / temp));
                const sumW = weights.reduce((a, b) => a + b, 0);
                let r = Math.random() * sumW;
                let pick = cands[0];
                for (let i = 0; i < cands.length; i++) {
                    r -= weights[i];
                    if (r <= 0) { pick = cands[i]; break; }
                }
                chosenObj = pick.p;
                chosenMove = pick.p.move || bestMove;
                chosenInv = pick.inv;
            } else if (cands.length === 1) {
                chosenInv = cands[0].inv;
            }
        }

        const finalFeat = analyzeMoveFeatures(chosenMove, b64, side, state.oppLastTo);
        if (chosenMove === pv1.move && (finalFeat.givesCheck || finalFeat.nearEnemyKing || finalFeat.isSacrifice)) {
            state.humanMomentum = Math.min(1.0, mom + 0.42);
            state.momentumStreak = streak + 1;
        } else {
            state.humanMomentum = mom;
            state.momentumStreak = Math.max(0, streak - 1);
        }

        state.nonForcedCount = (state.nonForcedCount || 0) + 1;
        if (chosenMove === pv1.move) state.top1Count = (state.top1Count || 0) + 1;
        state.humanMoveCount = (state.humanMoveCount || 0) + 1;
        const chosenLoss = Math.min(400, Math.max(0, (pv1?.cpMover || 0) - (chosenObj?.cpMover || 0)));
        state.humanCpLossSum = (state.humanCpLossSum || 0) + chosenLoss;
    } else if (pv1) {
        chosenInv = computeDepthInversion(chosenMove, 1, pv1.cpMover, tr);
    }

    const chosenFeat = analyzeMoveFeatures(chosenMove, b64, side, state.oppLastTo);

    const actualThinkMs = performance.now() - state.analysisStartTime;
    const pvArr = chosenObj?.pv ? chosenObj.pv.split(" ") : null;
    const deviatedFromPlan = tr.onPlannedLine && tr.plannedReply && chosenMove.slice(0, 4) !== tr.plannedReply.slice(0, 4);
    if (pvArr && pvArr.length >= 2 && (tr.isScramble || tr.isTank || (state.tacticalChainLeft || 0) > 0 || actualThinkMs >= 550 || chosenFeat.givesCheck || chosenFeat.isCapture || deviatedFromPlan)) {
        state.plannedPV = pvArr.slice(1);
    } else if (!tr.onPlannedLine || deviatedFromPlan || !state.plannedPV || state.plannedPV.length < 2) {
        state.plannedPV = [];
    }

    const ctx = computeCognitiveContext(chosenMove, chosenObj, chosenFeat, landscape, affect, tr);
    const targetTotalMs = computeHumanTiming(
        chosenMove, chosenObj, chosenFeat, chosenInv,
        landscape, affect, oppProfile, ctx, tr, myMs, incMs, panic
    );

    const currWhiteCp = chosenObj ? (side === "w" ? chosenObj.cpMover : -chosenObj.cpMover) : null;
    state.lastOurTo = chosenMove.slice(2, 4);
    state.lastExpectedWhiteCp = currWhiteCp;
    state._lastPlayedAnalyzedFen = fen;
    state._lastPlayedAnalyzedMove = chosenMove;

    return { move: chosenMove, pvObj: chosenObj, targetTotalMs };
}

function avoidUnnecessaryRepetition(bestMove, mpv, fen) {
    const pv1 = mpv?.[1];
    if (!pv1 || !pv1.move || pv1.cpMover < -50 || !fen) return pv1 || { move: bestMove };
    const b64 = fenToBoard64(fen);
    const side = (fen.split(" ")[1] || "w");
    if (!b64) return pv1;
    const f1 = analyzeMoveFeatures(pv1.move, b64, side, state.oppLastTo);
    if (f1.repCount < 2) return pv1;
    const alts = [2, 3, 4, 5].map(i => mpv?.[i]).filter(p => p && p.move && p.cpMover >= -50 && (pv1.cpMover - p.cpMover) <= 50);
    for (const a of alts) {
        if (analyzeMoveFeatures(a.move, b64, side, state.oppLastTo).repCount < 2) return a;
    }
    return pv1;
}

function pickMaiaCandidate(cands, temp, topP = 0.95, skillReductionVal = null) {
    if (!Array.isArray(cands) || !cands.length) return null;
    const sorted = cands.slice().sort((a, b) => (b?.probability || 0) - (a?.probability || 0));
    const sr = skillReductionVal === null ? { level: 50, skipMoveMod: false, maiaTempBoost: 0, maiaBadBias: 0 } : getSkillReductionProfile(skillReductionVal);
    if (sr.skipMoveMod) return sorted[0];
    const effTemp = (Number(temp) || 0) + sr.maiaTempBoost;
    if ((!effTemp || effTemp <= 0.05) && sr.maiaBadBias <= 0) return sorted[0];
    const baseTopP = (typeof topP === "number" && topP > 0 && topP < 1.0) ? topP : 1.0;
    const effTopP = sr.maiaBadBias > 0 ? Math.min(1.0, baseTopP + (1.0 - baseTopP) * sr.maiaBadBias) : baseTopP;
    let pool = sorted;
    if (effTopP < 1.0) {
        let acc = 0;
        pool = [];
        for (const c of sorted) {
            pool.push(c);
            acc += (c.probability || 0);
            if (acc >= effTopP) break;
        }
    }
    // Filter out near-zero-probability random blunders when plausible moves exist.
    if (sr.level < 90 && pool.length > 4 && (sorted[0]?.probability || 0) >= 0.20) {
        const trimmed = pool.filter((c, i) => i < 4 || (c.probability || 0) >= 0.005);
        if (trimmed.length >= 2) pool = trimmed;
    }
    if (!pool.length) pool = cands;
    const invT = 1 / Math.max(0.05, effTemp);
    const maxRank = Math.max(1, pool.length - 1);
    const weights = pool.map((c, idx) => {
        const baseW = Math.pow(Math.max(1e-7, c.probability || 0), invT);
        if (sr.maiaBadBias <= 0) return baseW;
        // Gently shift weight toward plausible lower-ranked moves so Skill Reduction > 50% softens play without random hangs.
        const rankFrac = idx / maxRank;
        const rankTilt = 1 + sr.maiaBadBias * (sr.level >= 95 ? 3.0 * rankFrac : 1.6 * Math.pow(rankFrac, 0.7));
        return baseW * rankTilt;
    });
    const sum = weights.reduce((a, b) => a + b, 0) || 1;
    let r = Math.random() * sum;
    for (let i = 0; i < pool.length; i++) {
        r -= weights[i];
        if (r <= 0) return pool[i];
    }
    return pool[0];
}

function computeVariantMaterialPhase(fen, variantKey) {
    const fBoard = String(fen || "").split(" ")[0] || "";
    const brIdx = fBoard.indexOf("[");
    const boardOnly = brIdx === -1 ? fBoard : fBoard.slice(0, brIdx);
    const pocketStr = brIdx === -1 ? "" : fBoard.slice(brIdx + 1).replace(/\]$/, "");
    if (variantKey === "horde") {
        let pcs = 0;
        for (const ch of boardOnly) {
            if (/[pnbrqkPNBRQK]/.test(ch)) pcs++;
        }
        return Math.max(0, Math.min(1, 1 - pcs / 52));
    }
    if (variantKey === "racingkings") {
        let wkR = 0, bkR = 0;
        const rows = boardOnly.split("/");
        for (let r = 0; r < rows.length; r++) {
            if (rows[r].includes("K")) wkR = 7 - r;
            if (rows[r].includes("k")) bkR = 7 - r;
        }
        return Math.max(0, Math.min(1, Math.max(wkR, bkR) / 7));
    }
    const wMap = { q: 4, r: 2, b: 1, n: 1 };
    let mSum = 0;
    for (const ch of boardOnly) {
        const w = wMap[ch.toLowerCase()];
        if (w) mSum += w;
    }
    if ((variantKey === "crazyhouse" || variantKey === "bughouse") && pocketStr) {
        for (const ch of pocketStr) {
            const w = wMap[ch.toLowerCase()];
            if (w) mSum += w * 0.85;
        }
    }
    if (variantKey === "antichess" || variantKey === "giveaway") {
        let pcs = 0;
        for (const ch of boardOnly) {
            if (/[pnbrqkPNBRQK]/.test(ch)) pcs++;
        }
        return Math.max(0, Math.min(1, 1 - pcs / 32));
    }
    return Math.max(0, Math.min(1, 1 - Math.min(24, mSum) / 24));
}

function computeVariantHumanTiming(chosenMove, pvObj, tr, clocks, variant, opts = {}) {
    const rand = typeof opts.randFn === "function" ? opts.randFn : Math.random;
    const nowMs = typeof opts.nowMs === "number" ? opts.nowMs : performance.now();
    const vKey = String(variant?.key || variant?.uciVariant || "chess").toLowerCase();
    const fen = tr?.fen || state.lastSentFEN || "";
    const parts = fen.split(" ");
    const side = tr?.side || parts[1] || "w";
    const ply = Number.isFinite(tr?.ply) ? tr.ply : (((parseInt(parts[4]?.includes("+") ? parts[6] : parts[5], 10) || 1) - 1) * 2 + (side === "b" ? 1 : 0));
    const hasClock = Boolean(clocks && Number.isFinite(side === "w" ? clocks.wMs : clocks.bMs));
    const myMs = hasClock ? (side === "w" ? clocks.wMs : clocks.bMs) : 180000;
    const oppMs = (clocks && Number.isFinite(side === "w" ? clocks.bMs : clocks.wMs)) ? (side === "w" ? clocks.bMs : clocks.wMs) : null;
    const incMs = hasClock ? (clocks.incMs || 0) : 0;
    const scr = getScrambleConfig();
    const scale = getHumanTimeScale(settings.varHumanTimeScale);
    const snapScale = Math.min(1.5, Math.max(0.5, scale));
    const autoBugScr = Boolean(vKey === "bughouse" && settings.varAutoMove && opts.unifiedBughouse !== false);
    const isScramble = Boolean((settings.varScrambleMode || autoBugScr) && (tr?.isScramble || (hasClock && myMs <= scr.threshMs)));
    const overhead = Math.max(25, Math.min(80, settings.localMoveOverhead || 60));

    const record = (ms, tag) => {
        const clamped = Math.max(0, Math.round(ms));
        const actualElapsed = Math.max(0, nowMs - (state.analysisStartTime || nowMs));
        state.lastTelemetryTag = actualElapsed > clamped + 90 ? (tag + "*") : tag;
        state._lastTargetThinkMs = clamped;
        if (!state.recentThinkTimes) state.recentThinkTimes = [];
        state.recentThinkTimes.push(Math.round(Math.max(clamped, actualElapsed)));
        if (state.recentThinkTimes.length > 8) state.recentThinkTimes.shift();
        return { targetTotalMs: clamped, tag: state.lastTelemetryTag };
    };

    const uci = String(chosenMove || "");
    const isDrop = uci.includes("@");
    const toSq = isDrop ? uci.slice(2, 4) : uci.slice(2, 4);
    const b64 = tr?.b64 || (fen ? fenToBoard64(fen) : null);
    let isCapture = false;
    let givesCheck = false;
    let isInstantGoal = false;
    let bugMovedLow = "";
    let bugCapLow = "";
    let bugMovedVal = 0;
    let bugCapVal = 0;
    let bugDestAttacked = false;
    let feedsPartnerHeavy = false;
    let allowsEnemyHeavyCap = false;
    const bugValMap = { p: 1, n: 3.5, b: 3, r: 5, q: 9, k: 0 };
    const mateVal = (pvObj && pvObj.type === "mate") ? pvObj.rawVal : 0;
    if (mateVal === 1) isInstantGoal = true;

    let isWinningCheckGoal = false;
    if (uci.length >= 4 && b64 && /^[a-h][1-8]$/.test(toSq)) {
        const tf = toSq.charCodeAt(0) - 97;
        const tRow = 8 - parseInt(toSq[1], 10);
        const toIdx = tRow * 8 + tf;
        if (toIdx >= 0 && toIdx < 64 && isDrop) {
            const dropCh = side === "w" ? uci[0].toUpperCase() : uci[0].toLowerCase();
            if (/^[pnbrq]$/i.test(dropCh)) {
                const nb = b64.slice();
                nb[toIdx] = dropCh;
                const ek = nb.indexOf(side === "w" ? "k" : "K");
                if (ek >= 0) givesCheck = isAttackedBy(nb, ek, side === "w");
                bugMovedLow = dropCh.toLowerCase();
                bugMovedVal = bugValMap[bugMovedLow] || 0;
                bugDestAttacked = isAttackedBy(nb, toIdx, side !== "w");
                allowsEnemyHeavyCap = bugMovedVal >= 3 && !givesCheck && mateVal <= 0 && bugDestAttacked;
            }
        } else if (toIdx >= 0 && toIdx < 64) {
            const ff = uci.charCodeAt(0) - 97;
            const fRow = 8 - parseInt(uci[1], 10);
            const fromIdx = fRow * 8 + ff;
            if (fromIdx >= 0 && fromIdx < 64) {
                const rawP = b64[fromIdx];
                const pLow = rawP.toLowerCase();
                const capCh = b64[toIdx];
                isCapture = capCh !== "." || (pLow === "p" && ff !== tf);
                bugMovedLow = pLow;
                bugCapLow = (capCh && capCh !== ".") ? capCh.toLowerCase() : (isCapture ? "p" : "");
                bugMovedVal = bugValMap[pLow] || 0;
                bugCapVal = bugCapLow ? (bugValMap[bugCapLow] || 0) : 0;
                feedsPartnerHeavy = isCapture && bugCapVal >= 3;
                if (vKey === "kingofthehill" && pLow === "k" && (toSq === "d4" || toSq === "e4" || toSq === "d5" || toSq === "e5")) {
                    isInstantGoal = true;
                }
                if (vKey === "racingkings" && pLow === "k" && toSq[1] === "8") {
                    isInstantGoal = true;
                }
                if (vKey !== "antichess" && vKey !== "giveaway" && vKey !== "racingkings") {
                    const nb = b64.slice();
                    if (vKey === "atomic" && isCapture) {
                        nb[fromIdx] = ".";
                        nb[toIdx] = ".";
                        for (let dr = -1; dr <= 1; dr++) {
                            for (let df = -1; df <= 1; df++) {
                                const rr = tRow + dr, cc = tf + df;
                                if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue;
                                const idx = rr * 8 + cc;
                                if (nb[idx] !== "." && nb[idx].toLowerCase() !== "p") nb[idx] = ".";
                            }
                        }
                        const wk = nb.indexOf("K"), bk = nb.indexOf("k");
                        const kingsAdj = wk >= 0 && bk >= 0 && Math.abs((wk >> 3) - (bk >> 3)) <= 1 && Math.abs((wk & 7) - (bk & 7)) <= 1;
                        if (wk < 0 || bk < 0) isInstantGoal = true;
                        else if (!kingsAdj) givesCheck = isAttackedBy(nb, side === "w" ? bk : wk, side === "w");
                    } else {
                        nb[toIdx] = uci.length > 4 ? (side === "w" ? uci[4].toUpperCase() : uci[4].toLowerCase()) : rawP;
                        nb[fromIdx] = ".";
                        const wk = nb.indexOf("K"), bk = nb.indexOf("k");
                        const kingsAdj = vKey === "atomic" && wk >= 0 && bk >= 0 && Math.abs((wk >> 3) - (bk >> 3)) <= 1 && Math.abs((wk & 7) - (bk & 7)) <= 1;
                        const ek = side === "w" ? bk : wk;
                        if (ek >= 0 && !kingsAdj) givesCheck = isAttackedBy(nb, ek, side === "w");
                        bugDestAttacked = isAttackedBy(nb, toIdx, side !== "w");
                        allowsEnemyHeavyCap = bugMovedVal >= 3 && !givesCheck && mateVal <= 0 &&
                            bugDestAttacked &&
                            (bugCapVal < bugMovedVal || (bugMovedVal >= 9 && bugCapVal >= 9));
                    }
                }
            }
        }
    }
    if ((vKey === "3check" || vKey === "5check") && givesCheck && parts[4] && parts[4].includes("+")) {
        const [rcW, rcB] = parts[4].split("+").map((x) => parseInt(x, 10));
        if ((side === "w" && rcW === 1) || (side === "b" && rcB === 1)) {
            isInstantGoal = true;
            isWinningCheckGoal = true;
        }
    }

    const isRecapture = Boolean(!isDrop && isCapture && tr?.oppRecapturedUs);
    const legalCount = Number.isFinite(tr?.legalCount) ? tr.legalCount : 20;
    const isOnlyMove = legalCount <= 1;

    if (isScramble) {
        if (scr.maxMs <= 0) return record(0, "SCRAM-0");
        const lowScale = myMs < 11500 ? Math.max(0.12, Math.min(1.0, (myMs - 150) / 11350)) : 1.0;
        const sMin = scr.minMs <= 0 ? 0 : Math.max(10, scr.minMs * lowScale);
        const sMaxBase = Math.max(sMin, scr.maxMs * lowScale);
        const sMax = myMs <= 10000 ? Math.min(sMaxBase, Math.max(sMin, myMs * 0.045)) : sMaxBase;
        if (sMax <= 0) return record(0, "SCRAM-0");
        const sSpan = Math.max(20, sMax - sMin);
        let rawScr, tag;
        if (isOnlyMove) {
            rawScr = scr.minMs <= 0 ? Math.min(sMax, 20) : Math.min(sMax, Math.max(25, sMin * (0.55 + rand() * 0.35)));
            tag = "SCRAM-ONLY";
        } else if (isInstantGoal) {
            rawScr = scr.minMs <= 0 ? Math.min(sMax, 25) : Math.min(sMax, Math.max(30, sMin * (0.60 + rand() * 0.35)));
            tag = "SCRAM-M1";
        } else if (isRecapture || (isCapture && (vKey === "antichess" || vKey === "giveaway"))) {
            rawScr = sMin + sSpan * Math.pow(rand(), 2.1) * 0.40;
            tag = "SCRAM-CAP";
        } else if ((tr?.flipCount || 0) >= 2 || (tr?.maxEvalSwing || 0) >= 120) {
            rawScr = sMin + sSpan * (0.45 + rand() * 0.45);
            tag = "SCRAM-SHOCK";
        } else if (rand() < 0.45) {
            rawScr = sMin + sSpan * (0.05 + rand() * 0.30);
            tag = "SCRAM-FAST";
        } else {
            rawScr = sMin + sSpan * (0.42 + rand() * 0.45);
            tag = "SCRAM-SCAN";
        }
        const safeCap = Math.max(0, Math.min(myMs * 0.12, myMs - overhead - 80));
        return record(Math.min(safeCap, Math.max(sMin, rawScr)), tag);
    }

    if (isOnlyMove) {
        return record(Math.round(130 + rand() * 190), "ONLY-MOVE");
    }

    const paceFactorMap = {
        racingkings: 0.68,
        antichess: 0.72,
        giveaway: 0.72,
        bughouse: 0.64,
        crazyhouse: 0.78,
        kingofthehill: 0.80,
        "3check": 0.82,
        "5check": 0.84,
        atomic: 0.84,
        horde: 0.85,
        seirawan: 0.85,
        extinction: 0.85,
        losers: 0.82,
        chess960: 0.95,
        chess: 0.95
    };
    const vPaceMult = paceFactorMap[vKey] ?? 0.85;

    if (ply === 0 && side === "w") {
        const startClks = hasClock ? { wMs: myMs, incMs } : null;
        return record(computeWhiteFirstMoveDelayMs(startClks, false, rand, scale) * Math.max(0.85, vPaceMult), "START-WAIT");
    }

    if (isInstantGoal) {
        const snapMs = (160 + rand() * 300) * snapScale;
        const safeCap = Math.max(120, Math.min(myMs * 0.22, myMs - overhead - 180));
        const goalTag = isWinningCheckGoal ? "CHK-WIN" : (vKey === "kingofthehill" ? "HILL-WIN" : (vKey === "racingkings" ? "RACE-WIN" : "SNAP-M1"));
        return record(Math.min(safeCap, snapMs), goalTag);
    }

    // Bughouse partner-aware eval-relative stall vs. speed timing (4-clock lead, board-2 threats/eval, don't-feed/feed-partner).
    let bugCtx = null;
    if (vKey === "bughouse") {
        const partner = opts.partner !== undefined
            ? opts.partner
            : (tr?.partner !== undefined ? tr.partner : require("./clocks.js").readBughousePartnerState(side));
        if (partner) {
            const pMs = Number.isFinite(partner.partnerMs) ? partner.partnerMs : null;
            const pOppMs = Number.isFinite(partner.partnerOppMs) ? partner.partnerOppMs : null;
            const has4Clocks = hasClock && oppMs !== null && pMs !== null && pOppMs !== null;
            const pTimeLead = (pMs !== null && pOppMs !== null) ? (pMs - pOppMs) : null;
            const myTimeLead = (hasClock && oppMs !== null) ? (myMs - oppMs) : null;
            const partnerFlagging = Boolean(has4Clocks && pOppMs <= 10000 && pMs > pOppMs + 3000);
            const partnerLow = Boolean(pMs !== null && pMs <= 15000 && (pOppMs === null || pMs < pOppMs - 2000));
            const bugCpMover = mateVal > 0 ? 3000 : (mateVal < 0 ? -3000 : (typeof pvObj?.cpMover === "number" ? pvObj.cpMover : (typeof pvObj?.rawVal === "number" ? pvObj.rawVal : 0)));
            const weWinning = bugCpMover >= 300;
            const weLosing = bugCpMover <= -250;
            const weCrushed = bugCpMover <= -500;
            const pTrust = Number.isFinite(partner.partnerTrust)
                ? Math.max(0, Math.min(1, partner.partnerTrust))
                : (Number.isFinite(state._bugPartnerTrust) ? Math.max(0, Math.min(1, state._bugPartnerTrust)) : 1.0);
            const pMate = partner.partnerDropMate || null;
            const eMate = partner.enemyDropMate || null;
            const b2Ev = partner.b2Eval || null;
            const feedsPartnerMate = Boolean(isCapture && pMate && bugCapLow === pMate.piece);
            const allowsEnemyMate = Boolean(eMate && bugDestAttacked && bugMovedLow === eMate.piece && mateVal <= 0);
            const partnerUrgentFeed = Boolean(feedsPartnerHeavy && (partner.partnerDanger || (partner.partnerNetMat !== null && partner.partnerNetMat <= -3) || (b2Ev && Number.isFinite(b2Ev.cpPartner) && b2Ev.cpPartner <= -350)) && !allowsEnemyMate);
            const safeSitCap = Math.max(0, Math.min(6000, Math.round(myMs * 0.10), myMs - Math.max(16000, overhead + 2000)));
            bugCtx = {
                partner, pMs, pOppMs, has4Clocks, pTimeLead, myTimeLead, pTrust,
                partnerFlagging, partnerLow, bugCpMover, weWinning, weLosing, weCrushed,
                pMate, eMate, b2Ev, feedsPartnerMate, allowsEnemyMate, partnerUrgentFeed, safeSitCap
            };
            if (feedsPartnerMate && !allowsEnemyMate && pTrust >= 0.45 && partner.partnerTurn === "partner") {
                const mateFeedMs = Math.max(110, Math.min(340, (130 + rand() * 130) * snapScale));
                const safeCapMate = Math.max(90, Math.min(myMs * 0.12, myMs - overhead - 160));
                return record(Math.min(safeCapMate, mateFeedMs), "BUG-MATE");
            }
            if (!partnerLow && !partnerUrgentFeed && pTrust >= 0.5 && safeSitCap >= 2000 && myMs >= 22000) {
                const canFlagSit = Boolean(
                    !weWinning && has4Clocks && myMs > pOppMs + 6000 &&
                    pOppMs <= 12000 && pTimeLead >= 6000
                );
                if (canFlagSit) {
                    const baseSit = Math.max(2500, Math.min(6000, Math.max(2600, pOppMs * 0.45), myMs * 0.09));
                    return record(Math.min(safeSitCap, baseSit * (0.85 + rand() * 0.25)), "BUG-FLAG");
                }
                const canCrushSit = Boolean(
                    weCrushed && has4Clocks && pTimeLead >= 4000
                );
                const canLosingLeadSit = Boolean(
                    weLosing && has4Clocks && pTimeLead >= 10000
                );
                if (canCrushSit || canLosingLeadSit) {
                    const baseSit = Math.max(2200, Math.min(5800, myMs * 0.08));
                    return record(Math.min(safeSitCap, baseSit * (0.85 + rand() * 0.25)), "BUG-SIT");
                }
            }
        }
    }

    const matPhase = computeVariantMaterialPhase(fen, vKey);
    const { paceMs, taper } = require("./dispatch.js").computeClockPacing(myMs + incMs * 16, myMs, matPhase, scr, hasClock, scale);
    const tcTotalEst = hasClock ? (myMs + incMs * 25) : 180000;
    const isBullet = hasClock && tcTotalEst < 110000;
    const isBlitz = hasClock && tcTotalEst >= 110000 && tcTotalEst < 360000;
    const presetV = HUMAN_PRESETS[settings.varHumanPreset] || HUMAN_PRESETS.master;

    if (ply <= 3 && !givesCheck && (tr?.flipCount || 0) < 2) {
        const openClks = hasClock ? { wMs: myMs, bMs: myMs, incMs } : null;
        const openMs = computeOpeningMoveDelayMs(ply, openClks, { randFn: rand, timeScale: scale }) * vPaceMult;
        return record(Math.max(150, openMs), "OPEN");
    }

    // 3-check / 5-check urgency when either player has <= 1 check left
    let checkUrgency = 1.0;
    if ((vKey === "3check" || vKey === "5check") && parts[4] && parts[4].includes("+")) {
        const [rcW, rcB] = parts[4].split("+").map((x) => parseInt(x, 10));
        if (Number.isFinite(rcW) && Number.isFinite(rcB) && (rcW <= 1 || rcB <= 1)) {
            checkUrgency = 1.24;
        }
    }

    // MultiPV spread & PV depth complexity for Fairy-Stockfish positional pacing
    const mpvMap = tr?.multiPV || state.localMultiPV || {};
    const mpv1 = mpvMap[1] || pvObj || null;
    const mpv2 = mpvMap[2] || null;
    const varGap12 = (mpv1 && mpv2 && typeof mpv1.cpMover === "number" && typeof mpv2.cpMover === "number")
        ? Math.max(0, mpv1.cpMover - mpv2.cpMover)
        : null;
    const pvLen = mpv1?.pv ? String(mpv1.pv).trim().split(/\s+/).filter(Boolean).length : 0;

    // Variant-specific positional signals covering all supported Fairy variants
    let posMult = 1.0;
    let posTag = "";
    if (b64) {
        if (vKey === "kingofthehill") {
            const wk = b64.indexOf("K"), bk = b64.indexOf("k");
            const hillDist = (idx) => {
                if (idx < 0) return 9;
                const r = idx >> 3, c = idx & 7;
                return Math.min(
                    Math.max(Math.abs(r - 3), Math.abs(c - 3)),
                    Math.max(Math.abs(r - 3), Math.abs(c - 4)),
                    Math.max(Math.abs(r - 4), Math.abs(c - 3)),
                    Math.max(Math.abs(r - 4), Math.abs(c - 4))
                );
            };
            const dMin = Math.min(hillDist(wk), hillDist(bk));
            if (dMin <= 1) { posMult = 1.18; posTag = "HILL-RACE"; }
        } else if (vKey === "racingkings") {
            const wk = b64.indexOf("K"), bk = b64.indexOf("k");
            const wRank = wk >= 0 ? (8 - (wk >> 3)) : 1;
            const bRank = bk >= 0 ? (8 - (bk >> 3)) : 1;
            if (Math.max(wRank, bRank) >= 6) { posMult = 1.15; posTag = "KING-RACE"; }
        } else if (vKey === "extinction") {
            const counts = {};
            for (const ch of b64) {
                if (ch !== "." && ch.toLowerCase() !== "p") counts[ch] = (counts[ch] || 0) + 1;
            }
            if (Object.values(counts).some((c) => c === 1)) { posMult = 1.22; posTag = "EXTINCT"; }
        } else if (vKey === "crazyhouse" || vKey === "bughouse") {
            const brIdx = fen.indexOf("[");
            const pocketCnt = brIdx !== -1 ? fen.slice(brIdx + 1, fen.indexOf("]", brIdx)).length : 0;
            if (pocketCnt >= 4) { posMult = 1.16; posTag = "POCKET"; }
        } else if (vKey === "horde") {
            let wPawns = 0;
            for (const ch of b64) if (ch === "P") wPawns++;
            if (wPawns <= 14) { posMult = 1.14; posTag = "END-HORDE"; }
        } else if (vKey === "seirawan") {
            const brIdx = fen.indexOf("[");
            if (brIdx !== -1) { posMult = 1.10; posTag = "GATE"; }
        }
    }

    let mult = vPaceMult * checkUrgency * posMult;
    let tag = posTag || "VAR-PACE";
    if ((vKey === "antichess" || vKey === "giveaway" || vKey === "losers") && isCapture) {
        mult *= 0.52;
        tag = "FORCE-CAP";
    } else if (isRecapture) {
        mult *= 0.56;
        tag = "RECAP";
    } else if (isDrop) {
        mult *= (givesCheck ? 0.78 : 0.92);
        tag = givesCheck ? "DROP-CHK" : "DROP";
    } else if (givesCheck) {
        mult *= 0.86;
        tag = "CHECK";
    } else if (isCapture && vKey === "atomic") {
        mult *= 0.82;
        tag = "BOOM";
    } else if (varGap12 !== null && varGap12 <= 30 && pvLen >= 3) {
        mult *= 1.18;
        tag = "GAP-CLOSE";
    } else if (varGap12 !== null && varGap12 >= 180) {
        mult *= 0.76;
        tag = "GAP-CLEAR";
    }

    const flips = tr?.flipCount || 0;
    const swing = tr?.maxEvalSwing || 0;
    const isVolatile = flips >= 2 || swing >= 120;
    if (isVolatile) {
        mult *= 1.32;
        tag = "THINK";
    }

    let bugHoldCapBoost = false;
    let bugFastFloor = false;
    if (bugCtx) {
        const { partner, has4Clocks, pTimeLead, myTimeLead, partnerLow, bugCpMover, weWinning, weLosing, pOppMs, b2Ev, allowsEnemyMate } = bugCtx;
        const pDanger = Boolean(partner.partnerDanger);
        const pMatBad = (partner.partnerNetMat !== null && partner.partnerNetMat <= -2) || (b2Ev && Number.isFinite(b2Ev.cpPartner) && b2Ev.cpPartner <= -250);
        // Smooth eval-relative bughouse tempo: push fast when winning, slow safely when losing.
        const bugEvalMult = bugCpMover >= 450 ? 0.62
            : (bugCpMover >= 200 ? 0.78
            : (bugCpMover <= -450 ? 1.55
            : (bugCpMover <= -200 ? 1.28 : 1.0)));
        if (allowsEnemyMate && myMs >= 16000 && !partnerLow) {
            mult *= 1.45;
            tag = "BUG-NOFEED";
            bugHoldCapBoost = true;
        } else if (feedsPartnerHeavy && (pDanger || pMatBad) && !(pDanger && allowsEnemyHeavyCap && (partner.partnerOppHandQ > 0 || bugMovedVal >= 9))) {
            mult *= 0.42;
            tag = "BUG-FEED";
            bugFastFloor = true;
        } else if (partnerLow) {
            mult *= 0.50;
            tag = "BUG-SPEED";
            bugFastFloor = true;
        } else if ((weWinning && has4Clocks && pTimeLead < -5000) || (has4Clocks && myTimeLead >= 10000 && pTimeLead < -4000 && !weLosing)) {
            mult *= 0.55;
            tag = "BUG-PUSH";
            bugFastFloor = true;
        } else if (allowsEnemyHeavyCap && pDanger && myMs >= 20000 && !partnerLow && bugCtx.pTrust >= 0.45) {
            mult *= 1.35;
            tag = "BUG-NOFEED";
            bugHoldCapBoost = true;
        } else if (pDanger && !feedsPartnerHeavy && myMs >= 22000 && bugCpMover < 150 && !partnerLow && bugCtx.pTrust >= 0.45 && (!has4Clocks || pTimeLead >= 2000)) {
            mult *= 1.25;
            tag = "BUG-WAIT";
            bugHoldCapBoost = true;
        } else {
            mult *= bugEvalMult;
            if (bugCpMover >= 350 && (tag === "VAR-PACE" || tag === "POCKET")) tag = "BUG-PRESS";
            else if (bugCpMover <= -200 && (tag === "VAR-PACE" || tag === "POCKET")) tag = "BUG-HOLD";
        }
    }

    // Preset variance & tank modulation
    const sigma = Math.min(0.42, Math.max(0.20, 0.24 + (presetV.tankScale || 1) * 0.06));
    const u1 = Math.max(1e-6, rand()), u2 = rand();
    const z = Math.max(-1.45, Math.min(1.55, Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)));
    let targetMs = paceMs * mult * Math.exp(z * sigma);

    if (isVolatile && !isBullet && myMs > 25000 && rand() < Math.min(0.35, 0.16 * (presetV.tankScale || 1))) {
        targetMs += (700 + rand() * 1400) * (presetV.tankScale || 1) * Math.max(0.5, scale);
        tag = "TANK";
    }

    // Anti-metronome contrast
    const rec = Array.isArray(state.recentThinkTimes) ? state.recentThinkTimes : [];
    if (rec.length >= 4 && !isVolatile && ply >= 6) {
        const win4 = rec.slice(-4);
        const mean = win4.reduce((a, b) => a + b, 0) / win4.length;
        const std = Math.sqrt(win4.reduce((a, b) => a + (b - mean) * (b - mean), 0) / win4.length);
        if (mean > 120 && (std / mean) < 0.25 && Math.abs(targetMs - mean) < mean * 0.22) {
            targetMs *= (rand() < 0.55 ? (0.58 + rand() * 0.14) : (1.30 + rand() * 0.30));
        }
    }

    if (settings.varScrambleMode && taper > 0) {
        const scrTarget = scr.minMs + rand() * Math.max(0, scr.maxMs - scr.minMs);
        targetMs = targetMs * (1 - 0.85 * taper) + scrTarget * (0.85 * taper);
    }

    const normalFloor = Math.round((bugFastFloor ? 90 : (isBullet ? 150 : (isBlitz ? 210 : 320))) * Math.min(1.5, Math.max(0.45, scale)));
    const baseCap = bugHoldCapBoost ? Math.max(9000, isBullet ? 2400 : (isBlitz ? 5200 : 8800)) : (isBullet ? 2400 : (isBlitz ? 5200 : 8800));
    const clamped = clampAntiFlagMs(targetMs, normalFloor, baseCap, myMs, overhead, bugHoldCapBoost ? 0.18 : (isBullet ? 0.09 : 0.15), scale);
    return record(clamped.targetMs, tag);
}

function pickBughouseMove(bestMove, mpvMap, fen, partner = null, opts = {}) {
    if (!mpvMap || !fen) return { move: bestMove, pvObj: mpvMap?.[1] || null, swapped: false, reason: "" };
    const cands = Object.keys(mpvMap)
        .sort((a, b) => Number(a) - Number(b))
        .map((k) => mpvMap[k])
        .filter((c) => c && c.move);
    if (cands.length < 2) return { move: bestMove, pvObj: cands[0] || null, swapped: false, reason: "" };
    const top = cands[0];
    // Never throw away our own forced mate on Board 1 for a partner heuristic.
    if (top.type === "mate" && top.rawVal > 0) {
        return { move: top.move, pvObj: top, swapped: false, reason: "" };
    }
    const side = (fen.split(" ")[1] || "w");
    const pState = partner !== null ? partner : require("./clocks.js").readBughousePartnerState(side);
    if (!pState) return { move: bestMove, pvObj: top, swapped: false, reason: "" };

    const b64 = fenToBoard64(fen);
    if (!b64) return { move: bestMove, pvObj: top, swapped: false, reason: "" };
    const topCp = top.type === "mate"
        ? (top.rawVal > 0 ? 30000 - top.rawVal * 100 : -30000 - top.rawVal * 100)
        : (typeof top.cpMover === "number" ? top.cpMover : 0);
    const weWinning = topCp >= 300;
    const weLosing = topCp <= -150 || (top.type === "mate" && top.rawVal < 0);
    const pMs = Number.isFinite(pState.partnerMs) ? pState.partnerMs : null;
    const pOppMs = Number.isFinite(pState.partnerOppMs) ? pState.partnerOppMs : null;
    const pLead = (pMs !== null && pOppMs !== null) ? (pMs - pOppMs) : null;
    const partnerLow = Boolean(pMs !== null && pMs <= 15000 && (pOppMs === null || pMs < pOppMs - 2000));
    const partnerFlagging = Boolean(pOppMs !== null && pLead !== null && pOppMs <= 12000 && pLead >= 6000);
    const pMate = pState.partnerDropMate || null;
    const eMate = pState.enemyDropMate || null;
    const pTh = pState.partnerThreats || null;
    const eTh = pState.enemyThreats || null;
    const b2Ev = pState.b2Eval || null;
    // Depth-5 Fairy-Stockfish probes only reliably detect mate-in-1/2 on Board 2.
    const pHasForcedMate = Boolean(b2Ev && Number.isFinite(b2Ev.matePartner) && b2Ev.matePartner > 0 && b2Ev.matePartner <= 2);
    const pNeedFeed = Boolean(
        pState.partnerDanger || partnerLow ||
        (Number.isFinite(pState.partnerNetMat) && pState.partnerNetMat <= -3) ||
        (b2Ev && Number.isFinite(b2Ev.cpPartner) && b2Ev.cpPartner <= -350)
    );
    const pAvoidGive = Boolean(
        eMate || pState.partnerDanger || pState.partnerOppHandQ > 0 || partnerFlagging || pHasForcedMate ||
        (b2Ev && Number.isFinite(b2Ev.cpPartner) && b2Ev.cpPartner <= -350)
    );
    const hasBoard2CheckBias = Boolean(
        (pTh && Object.values(pTh).some((x) => x && x.checkSq)) ||
        (eTh && Object.values(eTh).some((x) => x && x.checkSq))
    );
    if (!pMate && !pNeedFeed && !pAvoidGive && !hasBoard2CheckBias) {
        return { move: top.move, pvObj: top, swapped: false, reason: "" };
    }
    if (top.type === "cp" && topCp >= 900 && !eMate && !(pMate && pState.partnerTurn === "partner")) {
        return { move: top.move, pvObj: top, swapped: false, reason: "" };
    }
    // Self-preservation gate: when Board 1 is losing or getting mated, only dodge verified enemy drop-mates.
    if (weLosing && !eMate) {
        return { move: top.move, pvObj: top, swapped: false, reason: "" };
    }

    const rawTrust = Number.isFinite(pState.partnerTrust)
        ? pState.partnerTrust
        : (Number.isFinite(state._bugPartnerTrust) ? state._bugPartnerTrust : 1.0);
    const trust = Math.max(0, Math.min(1, rawTrust));
    const effTrust = trust * (opts.isCrazyhouseFallback ? 0.55 : 1.0);

    let maxLossBase;
    if (weLosing) {
        maxLossBase = eMate ? 55 : 0;
    } else if (pMate && pState.partnerTurn === "partner") {
        maxLossBase = trust < 0.45 ? 45 : Math.round(180 * effTrust);
    } else if (eMate) {
        maxLossBase = topCp >= 600 ? 220 : (weWinning ? 120 : 90);
    } else if (pNeedFeed) {
        maxLossBase = Math.round((weWinning ? 85 : 55) * effTrust);
    } else if (pAvoidGive || partnerFlagging || pHasForcedMate) {
        maxLossBase = Math.round((weWinning ? 45 : 35) * effTrust);
    } else {
        maxLossBase = Math.round(45 * effTrust);
    }
    if (maxLossBase <= 0) {
        return { move: top.move, pvObj: top, swapped: false, reason: "" };
    }

    const vals = { p: 1, n: 3.5, b: 3, r: 5, q: 9, k: 0 };
    const minDepth = Math.max(1, (top.depth || 1) - 1);

    let bestPick = null;
    let bestScore = -Infinity;
    let bestReason = "";
    for (const c of cands) {
        if ((c.depth || 0) < minDepth && c !== top) continue;
        if (c.type === "mate" && c.rawVal < 0) {
            if (!(top.type === "mate" && top.rawVal < 0 && c.rawVal <= top.rawVal)) continue;
        }
        const candCp = c.type === "mate"
            ? (c.rawVal > 0 ? 30000 - c.rawVal * 100 : -30000 - c.rawVal * 100)
            : (typeof c.cpMover === "number" ? c.cpMover : 0);
        const lossCp = Math.max(0, topCp - candCp);
        if (lossCp > maxLossBase) continue;
        // Never turn a solid/winning Board 1 into a losing position (< -80cp) just to help a partner.
        if (c !== top && topCp >= 0 && candCp < -80 && !eMate) continue;

        const uci = String(c.move || "");
        const isDrop = uci.includes("@");
        const toSq = uci.slice(2, 4);
        if (!/^[a-h][1-8]$/.test(toSq)) continue;
        const tf = toSq.charCodeAt(0) - 97;
        const tRow = 8 - parseInt(toSq[1], 10);
        const toIdx = (tRow << 3) + tf;
        const nb = b64.slice();
        let movedLow = "", capLow = "", isCapture = false, givesCheck = false;
        if (isDrop) {
            movedLow = uci[0].toLowerCase();
            if (!(movedLow in vals)) continue;
            nb[toIdx] = side === "w" ? movedLow.toUpperCase() : movedLow;
        } else {
            const ff = uci.charCodeAt(0) - 97;
            const fRow = 8 - parseInt(uci[1], 10);
            const fromIdx = (fRow << 3) + ff;
            if (fromIdx < 0 || fromIdx >= 64) continue;
            const rawP = b64[fromIdx];
            if (rawP === ".") continue;
            movedLow = rawP.toLowerCase();
            const capCh = b64[toIdx];
            if (capCh !== ".") { isCapture = true; capLow = capCh.toLowerCase(); }
            else if (movedLow === "p" && ff !== tf) { isCapture = true; capLow = "p"; }
            nb[toIdx] = uci.length > 4 ? (side === "w" ? uci[4].toUpperCase() : uci[4].toLowerCase()) : rawP;
            nb[fromIdx] = ".";
        }
        const ek = nb.indexOf(side === "w" ? "k" : "K");
        if (ek >= 0) givesCheck = isAttackedBy(nb, ek, side === "w");
        const attackedByOpp = isAttackedBy(nb, toIdx, side !== "w");
        const defendedByUs = isAttackedBy(nb, toIdx, side === "w");
        const movedVal = vals[movedLow] || 0;
        const capVal = capLow ? (vals[capLow] || 0) : 0;
        // SEE-lite risk check: only treat piece as hanging when undefended or traded down/Q-for-Q.
        const riskyHang = attackedByOpp && (
            !defendedByUs ||
            capVal < movedVal ||
            movedVal >= 9
        );
        const isPMateFeed = Boolean(pMate && capLow === pMate.piece && pState.partnerTurn === "partner" && trust >= 0.45);

        let bonus = 0;
        let reason = "";
        if (isPMateFeed) {
            bonus += Math.round(220 * effTrust);
            reason = `Fed ${capLow.toUpperCase()} for mate!`;
        }
        if (eMate) {
            if (attackedByOpp && movedLow === eMate.piece && (riskyHang || movedVal >= 3)) {
                bonus -= pState.partnerTurn === "opp" ? 260 : 180;
            } else if (!attackedByOpp && !isCapture) {
                bonus += 45;
                if (!reason) reason = `Dodged ${eMate.piece}-mate`;
            }
        }
        if (!weLosing && pTh && capLow && pTh[capLow]?.checkSq && !pMate) {
            bonus += Math.round(((partnerLow || pState.partnerDanger) ? 55 : 32) * effTrust);
            if (!reason) reason = `Fed ${capLow.toUpperCase()} check`;
        }
        if (eTh && riskyHang && movedLow && eTh[movedLow]?.checkSq && !eMate) {
            bonus -= Math.round(((partnerLow || pState.partnerDanger) ? 65 : 42) * effTrust);
            if (!reason && c !== top) reason = `Avoided ${movedLow}-check`;
        }
        if (!weLosing && pNeedFeed && capVal >= 3) {
            bonus += Math.round(capVal * (pState.partnerDanger ? 10 : 6) * effTrust);
            if (!reason) reason = `Fed ${capLow.toUpperCase()} to partner`;
        }
        if (!weLosing && givesCheck && (partnerLow || weWinning) && !(pAvoidGive && riskyHang && movedVal >= 3)) {
            bonus += Math.round(24 * effTrust);
        }
        if (pAvoidGive && riskyHang && movedVal >= 3 && !isPMateFeed) {
            bonus -= Math.round(movedVal * 12);
        }
        if ((partnerFlagging || pHasForcedMate) && !isPMateFeed) {
            if (!isCapture && !attackedByOpp) {
                bonus += Math.round(40 * effTrust);
                if (!reason) reason = "Quiet hold";
            } else if (riskyHang && movedVal >= 3) {
                bonus -= Math.round(55 * effTrust);
            }
        }
        const total = -lossCp + bonus;
        if (total > bestScore) {
            bestScore = total;
            bestPick = c;
            bestReason = reason;
        }
    }
    if (!bestPick) return { move: top.move, pvObj: top, swapped: false, reason: "" };
    const swapped = bestPick.move !== top.move;
    if (swapped && !bestReason) {
        bestReason = (eMate || pAvoidGive) ? "Picked safer move" : "Partner-aware pick";
    }
    return { move: bestPick.move, pvObj: bestPick, swapped, reason: swapped ? bestReason : "" };
}

Object.assign(exports, {
    clampAntiFlagMs,
    computeVariantMaterialPhase,
    computeVariantHumanTiming,
    pickBughouseMove,
    analyzeMoveFeatures,
    analyzeBoardGeometry,
    getAttackedSquares,
    computeCognitiveContext,
    computeOpponentFingerprint,
    computeDepthInversion,
    computePositionLandscape,
    computeAestheticSuspicion,
    getAutoSkillBounds,
    getAutoSkillFatigueInfo,
    getAutoSkillRange,
    getLatestEvalForYou,
    getEvalForYouFromPV,
    AUTO_SKILL_TC_PRESETS,
    getAutoSkillTcPresetById,
    resolveAutoSkillTcSelection,
    getAutoSkillTimeControlSpec,
    computeAutoSkillElo,
    smoothAutoSkillElo,
    computeGoalRatingAutoSkillPreset,
    getSkillReductionProfile,
    applySkillReductionToPreset,
    eloToHumanPreset,
    pickAutoSkillMove,
    computeNarrativeAffect,
    computeHumanTiming,
    computeHumanGradientDecision,
    avoidUnnecessaryRepetition,
    pickMaiaCandidate,
    isCheckmateMove,
    getHumanTimeScale,
    computeWhiteFirstMoveDelayMs,
    computeOpeningMoveDelayMs
});
