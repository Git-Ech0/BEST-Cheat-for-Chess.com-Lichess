// ============================================================================
// BEST Cheat for Chess.com & Lichess v19.5.5 — 09-analysis.js
// Humanization Gradient, Cloud APIs, Local Analysis, Move Explainer & Best-Move Dispatch
// Generated from src/ by scripts/build.mjs (unminified, readable source).
// ============================================================================
(function () {
    "use strict";

    const __BC = (typeof globalThis !== "undefined" ? globalThis : window).__BEST_CHESS_MODULES__;
    if (!__BC) throw new Error("[BestChess] Module registry not initialized (load 01-core.js first).");

    // --- module: analysis/human-gradient.js ---
    __BC.define("analysis/human-gradient.js", function (module, exports, require) {
        const { getEngineById } = require("engines/registry.js");
        const { state, HUMAN_PRESETS, settings } = require("core/state.js");
        const { isCgSite, shouldLeadSimMouse, isHumanModeActive } = require("core/config.js");
        const { isAttackedBy, fenToBoard64 } = require("chess/board-fen.js");
        const { ChessMini } = require("chess/chess-mini.js");
        const { seeCapture } = require("engines/grader.js");
        const estimateCursorTrajectoryMs = (...args) => require("analysis/dispatch.js").estimateCursorTrajectoryMs(...args);
        const getScrambleConfig = (...args) => require("analysis/dispatch.js").getScrambleConfig(...args);
        const getFlagOppConfig = (...args) => require("analysis/dispatch.js").getFlagOppConfig(...args);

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
                        const gh = require("features/game-history.js").GameHistory;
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
                const hist = Array.isArray(opts.history) ? opts.history : (typeof require("features/game-history.js").GameHistory?._cachedList !== "undefined" ? require("features/game-history.js").GameHistory._cachedList : null);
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
                    : (tr?.partner !== undefined ? tr.partner : require("analysis/clocks.js").readBughousePartnerState(side));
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
            const { paceMs, taper } = require("analysis/dispatch.js").computeClockPacing(myMs + incMs * 16, myMs, matPhase, scr, hasClock, scale);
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
            const pState = partner !== null ? partner : require("analysis/clocks.js").readBughousePartnerState(side);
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
    });

    // --- module: analysis/move-explainer.js ---
    __BC.define("analysis/move-explainer.js", function (module, exports, require) {
        const { isAttackedBy, fenToBoard64 } = require("chess/board-fen.js");
        const { ChessMini } = require("chess/chess-mini.js");
        const { detectPinsForSide } = require("visuals/tactical-overlays.js");
        const { settings } = require("core/state.js");
        const { t } = require("i18n/index.js");

        const seeCaptureLazy = (...args) => require("engines/grader.js").seeCapture(...args);
        const analyzeMoveFeaturesLazy = (...args) => require("analysis/human-gradient.js").analyzeMoveFeatures(...args);
        const getAttackedSquaresLazy = (...args) => require("analysis/human-gradient.js").getAttackedSquares(...args);

        const P_VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
        const PIECE_KEY = { p: "pcPawn", n: "pcKnight", b: "pcBishop", r: "pcRook", q: "pcQueen", k: "pcKing" };
        const BAD_GRADE_CODES = new Set(["inaccuracy", "miss", "missPlus", "mistake", "blunder", "superBlunder", "megaBlunder", "dubious", "resign", "botez", "mouseSlip", "stalemateThrow"]);
        const SOUND_SAC_CODES = new Set(["genius", "brilliant", "best", "great", "interesting", "onlyMove"]);
        const CENTER_SQS = new Set(["d4", "e4", "d5", "e5"]);
        const _explainCache = new Map();

        const sqFromIdx = (idx) => String.fromCharCode(97 + (idx % 8)) + (8 - Math.floor(idx / 8));
        const idxFromSq = (sq) => (!sq || sq.length < 2) ? -1 : ((8 - parseInt(sq[1], 10)) * 8 + (sq.charCodeAt(0) - 97));
        const tr = (key, fallback) => {
            const v = t(key);
            return (v && v !== key) ? v : fallback;
        };
        const pName = (ch) => {
            const k = PIECE_KEY[(ch || "").toLowerCase()];
            return k ? tr(k, ch) : "";
        };
        const isMineCh = (ch, isW) => Boolean(ch && ch !== "." && (isW ? ch === ch.toUpperCase() : ch === ch.toLowerCase()));
        const isEnemyCh = (ch, isW) => Boolean(ch && ch !== "." && (isW ? ch === ch.toLowerCase() : ch === ch.toUpperCase()));
        const centerDist = (idx) => Math.abs((idx % 8) - 3.5) + Math.abs(Math.floor(idx / 8) - 3.5);

        function wasCaptureBetween(prevFen, uci) {
            if (!prevFen || !uci || uci.length < 4) return false;
            const b0 = fenToBoard64(prevFen);
            if (!b0) return false;
            const fromIdx = idxFromSq(uci.slice(0, 2));
            const toIdx = idxFromSq(uci.slice(2, 4));
            if (fromIdx < 0 || toIdx < 0) return false;
            if (b0[toIdx] !== ".") return true;
            return b0[fromIdx]?.toLowerCase() === "p" && (fromIdx % 8) !== (toIdx % 8);
        }

        function simMoveBoard(fen, uci) {
            if (!fen || !uci || uci.length < 4) return null;
            try {
                const cm = new ChessMini(fen);
                if (!cm.moveUCI(uci)) return null;
                const nextFen = cm.fen();
                const nextLegals = cm.genLegalMoves();
                const kIdx = cm.b.indexOf(cm.turn === "w" ? "K" : "k");
                const inCheck = kIdx >= 0 && isAttackedBy(cm.b, kIdx, cm.turn !== "w");
                return {
                    fen: nextFen,
                    b64: cm.b.slice(),
                    turn: cm.turn,
                    inCheck,
                    isCheckmate: inCheck && nextLegals.length === 0,
                    isStalemate: !inCheck && nextLegals.length === 0,
                    legalsCount: nextLegals.length
                };
            } catch (_) {
                return null;
            }
        }

        function sanAt(fen, uci) {
            try { return new ChessMini(fen).uciToSAN(uci); } catch (_) { return uci || ""; }
        }

        function pvToSan(startFen, pvArr, maxPlies = 5) {
            if (!startFen || !Array.isArray(pvArr) || !pvArr.length) return "";
            try {
                const cm = new ChessMini(startFen);
                const parts = [];
                for (let i = 0; i < Math.min(maxPlies, pvArr.length); i++) {
                    const u = pvArr[i];
                    if (!u || u.length < 4) break;
                    const s = cm.uciToSAN(u);
                    if (!cm.moveUCI(u)) break;
                    const mvN = cm.turn === "b" ? cm.full : (cm.full - 1);
                    if (cm.turn === "b") parts.push(`${mvN}. ${s}`);
                    else if (i === 0) parts.push(`${mvN}... ${s}`);
                    else parts.push(s);
                }
                return parts.join(" ");
            } catch (_) {
                return "";
            }
        }

        function formatSnapEval(snap) {
            if (!snap) return "";
            if (snap.isCheckmate) return "#";
            if (snap.mate !== null && snap.mate !== undefined && snap.mate !== 0) {
                return `${snap.mate > 0 ? "+" : "-"}M${Math.abs(snap.mate)}`;
            }
            if (snap.evalWhite !== null && snap.evalWhite !== undefined && !Number.isNaN(parseFloat(snap.evalWhite))) {
                const v = parseFloat(snap.evalWhite);
                return `${v > 0 ? "+" : ""}${v.toFixed(1)}`;
            }
            return "0.0";
        }

        function countNonPawnMat(b64) {
            let m = 0;
            for (let i = 0; i < 64; i++) {
                const c = b64[i].toLowerCase();
                if (c === "q") m += 4;
                else if (c === "r") m += 2;
                else if (c === "b" || c === "n") m += 1;
            }
            return m;
        }

        function isPassedPawn(b64, idx, isW) {
            const r = Math.floor(idx / 8), f = idx % 8;
            const oppPawn = isW ? "p" : "P";
            const startR = isW ? 0 : r + 1;
            const endR = isW ? r - 1 : 7;
            for (let ff = Math.max(0, f - 1); ff <= Math.min(7, f + 1); ff++) {
                for (let rr = startR; rr <= endR; rr++) {
                    if (b64[rr * 8 + ff] === oppPawn) return false;
                }
            }
            return true;
        }

        function areRooksConnected(b64, isW) {
            const rCh = isW ? "R" : "r";
            const backR = isW ? 7 : 0;
            const rookFiles = [];
            for (let f = 0; f < 8; f++) {
                if (b64[backR * 8 + f] === rCh) rookFiles.push(f);
            }
            if (rookFiles.length < 2) return false;
            const f1 = rookFiles[0], f2 = rookFiles[rookFiles.length - 1];
            for (let f = f1 + 1; f < f2; f++) {
                if (b64[backR * 8 + f] !== ".") return false;
            }
            return true;
        }

        function isKnightOutpost(b64, idx, isW) {
            const r = Math.floor(idx / 8), f = idx % 8;
            const inZone = isW ? (r >= 2 && r <= 4) : (r >= 3 && r <= 5);
            if (!inZone || f < 1 || f > 6) return false;
            const myP = isW ? "P" : "p";
            const oppP = isW ? "p" : "P";
            const supR = isW ? r + 1 : r - 1;
            if (supR < 0 || supR > 7) return false;
            const supported = (f > 0 && b64[supR * 8 + f - 1] === myP) || (f < 7 && b64[supR * 8 + f + 1] === myP);
            if (!supported) return false;
            const startR = isW ? 0 : r + 1;
            const endR = isW ? r - 1 : 7;
            for (const df of [-1, 1]) {
                const cf = f + df;
                if (cf < 0 || cf > 7) continue;
                for (let rr = startR; rr <= endR; rr++) {
                    if (b64[rr * 8 + cf] === oppP) return false;
                }
            }
            return true;
        }

        function findCheckers(b64, kingIdx, byIsW) {
            const checkers = [];
            if (!b64 || kingIdx < 0) return checkers;
            const kr = Math.floor(kingIdx / 8), kf = kingIdx % 8;
            const pCh = byIsW ? "P" : "p";
            const pr = byIsW ? kr + 1 : kr - 1;
            for (const df of [-1, 1]) {
                const ff = kf + df;
                if (pr >= 0 && pr < 8 && ff >= 0 && ff < 8 && b64[pr * 8 + ff] === pCh) checkers.push(pr * 8 + ff);
            }
            const nCh = byIsW ? "N" : "n";
            for (const [dr, df] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
                const rr = kr + dr, ff = kf + df;
                if (rr >= 0 && rr < 8 && ff >= 0 && ff < 8 && b64[rr * 8 + ff] === nCh) checkers.push(rr * 8 + ff);
            }
            const dirs = [
                [[-1,-1],[-1,1],[1,-1],[1,1], byIsW ? ["B","Q"] : ["b","q"]],
                [[-1,0],[1,0],[0,-1],[0,1], byIsW ? ["R","Q"] : ["r","q"]]
            ];
            for (const group of dirs) {
                const sliders = group[4];
                for (let d = 0; d < 4; d++) {
                    const [dr, df] = group[d];
                    let rr = kr + dr, ff = kf + df;
                    while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
                        const c = b64[rr * 8 + ff];
                        if (c !== ".") {
                            if (sliders.includes(c)) checkers.push(rr * 8 + ff);
                            break;
                        }
                        rr += dr; ff += df;
                    }
                }
            }
            return checkers;
        }

        function findSkewersFrom(b64, pinnerIdx, isW) {
            const ch = b64[pinnerIdx];
            const pLow = ch.toLowerCase();
            if (pLow !== "b" && pLow !== "r" && pLow !== "q") return [];
            const r0 = Math.floor(pinnerIdx / 8), f0 = pinnerIdx % 8;
            const dirs = [];
            if (pLow === "b" || pLow === "q") dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
            if (pLow === "r" || pLow === "q") dirs.push([-1,0],[1,0],[0,-1],[0,1]);
            const out = [];
            for (const [dr, df] of dirs) {
                let rr = r0 + dr, ff = f0 + df;
                let first = null;
                while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
                    const idx = rr * 8 + ff;
                    const c = b64[idx];
                    if (c !== ".") {
                        if (!isEnemyCh(c, isW)) break;
                        if (!first) {
                            first = { idx, piece: c.toLowerCase() };
                        } else {
                            const secondPiece = c.toLowerCase();
                            const v1 = first.piece === "k" ? 100 : (P_VAL[first.piece] || 0);
                            const v2 = secondPiece === "k" ? 100 : (P_VAL[secondPiece] || 0);
                            const valuableBack = v2 >= 3 || (v2 === 1 && !isAttackedBy(b64, idx, !isW));
                            if (v1 > v2 && valuableBack) {
                                out.push({
                                    front: first.piece,
                                    frontSq: sqFromIdx(first.idx),
                                    back: secondPiece,
                                    backSq: sqFromIdx(idx),
                                    frontIdx: first.idx,
                                    backIdx: idx
                                });
                            }
                            break;
                        }
                    }
                    rr += dr; ff += df;
                }
            }
            return out;
        }

        function findDiscoveredEffects(b0, b1, fromIdx, toIdx, isW) {
            const ekIdx = b1.indexOf(isW ? "k" : "K");
            const chkBefore = findCheckers(b0, ekIdx, isW);
            const chkAfter = findCheckers(b1, ekIdx, isW);
            const discCheck = chkAfter.some(i => i !== toIdx && !chkBefore.includes(i));
            let discTarget = null;
            const r0 = Math.floor(fromIdx / 8), f0 = fromIdx % 8;
            const dirs = [[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]];
            for (const [dr, df] of dirs) {
                const isDiag = dr !== 0 && df !== 0;
                const sliderOk = isW ? (isDiag ? ["B","Q"] : ["R","Q"]) : (isDiag ? ["b","q"] : ["r","q"]);
                let br = r0 - dr, bf = f0 - df;
                let backPiece = null, backSq = "";
                while (br >= 0 && br < 8 && bf >= 0 && bf < 8) {
                    const bIdx = br * 8 + bf;
                    const c = b1[bIdx];
                    if (c !== ".") {
                        if (sliderOk.includes(c)) { backPiece = c.toLowerCase(); backSq = sqFromIdx(bIdx); }
                        break;
                    }
                    br -= dr; bf -= df;
                }
                if (!backPiece) continue;
                let fr = r0 + dr, ff = f0 + df;
                while (fr >= 0 && fr < 8 && ff >= 0 && ff < 8) {
                    const idx = fr * 8 + ff;
                    const c = b1[idx];
                    if (c !== ".") {
                        if (isEnemyCh(c, isW)) {
                            const pLow = c.toLowerCase();
                            if (pLow !== "k" && ((P_VAL[pLow] || 0) >= 3 || !isAttackedBy(b1, idx, !isW))) {
                                if (!discTarget || (P_VAL[pLow] || 0) > (P_VAL[discTarget.piece] || 0)) {
                                    discTarget = { piece: pLow, sq: sqFromIdx(idx), slider: backPiece, sliderSq: backSq };
                                }
                            }
                        }
                        break;
                    }
                    fr += dr; ff += df;
                }
            }
            return { discCheck, discTarget };
        }

        function findTrappedEnemyPiece(simFen, b1, atks, isW) {
            if (!simFen || !atks || !atks.size) return null;
            try {
                let cm = null;
                let legals = null;
                for (const sq of atks) {
                    const idx = idxFromSq(sq);
                    const c = b1[idx];
                    if (!isEnemyCh(c, isW)) continue;
                    const pl = c.toLowerCase();
                    if (pl !== "n" && pl !== "b" && pl !== "r" && pl !== "q") continue;
                    const threatenedLoss = seeCaptureLazy(b1, idx, isW);
                    if (threatenedLoss < (P_VAL[pl] || 0) - 1) continue;
                    if (!cm) { cm = new ChessMini(simFen); legals = cm.genLegalMoves(); }
                    const escMoves = legals.filter(m => m.fromIdx === idx);
                    let hasSafe = false;
                    for (const m of escMoves) {
                        const capCh = b1[m.toIdx];
                        const capV = capCh !== "." ? (P_VAL[capCh.toLowerCase()] || 0) : 0;
                        const simB = cm.applySim(m);
                        const loss = seeCaptureLazy(simB, m.toIdx, isW);
                        if (capV - loss >= 0) { hasSafe = true; break; }
                    }
                    if (!hasSafe) return { piece: pl, sq };
                }
            } catch (_) {}
            return null;
        }

        function findImmediateThreatAfterMove(simFen, isW) {
            if (!simFen) return null;
            try {
                const parts = simFen.split(" ");
                parts[1] = isW ? "w" : "b";
                parts[3] = "-";
                const cm = new ChessMini(parts.join(" "));
                const oppK = cm.b.indexOf(isW ? "k" : "K");
                if (oppK < 0 || isAttackedBy(cm.b, oppK, isW)) return null;
                const legals = cm.genLegalMoves();

                let bestFork = null;
                let bestCap = null;
                for (const m of legals) {
                    const simB = cm.applySim(m);
                    const tK = simB.indexOf(isW ? "k" : "K");
                    const givesChk = tK >= 0 && isAttackedBy(simB, tK, isW);
                    if (givesChk) {
                        const sub = new ChessMini(cm.fen());
                        if (sub.moveUCI(m.from + m.to + (m.promotion || "")) && sub.genLegalMoves().length === 0) {
                            const mateSan = cm.uciToSAN(m.from + m.to + (m.promotion || ""));
                            return {
                                kind: "mate1",
                                san: mateSan,
                                detail: `${tr("expMateIn", "Mate in")} 1 (${mateSan})`,
                                text: `${tr("expThreatMate", "Threat: Mate in 1")} (${mateSan})`
                            };
                        }
                    }
                    const capCh = cm.b[m.toIdx];
                    if (capCh !== "." && isEnemyCh(capCh, isW)) {
                        const capLow = capCh.toLowerCase();
                        const capV = P_VAL[capLow] || 0;
                        if (capV >= 3 && capLow !== "k") {
                            const loss = seeCaptureLazy(simB, m.toIdx, !isW);
                            const net = capV - loss;
                            if (net >= 2 && (!bestCap || net > bestCap.net)) {
                                const san = cm.uciToSAN(m.from + m.to + (m.promotion || ""));
                                bestCap = { net, piece: capLow, sq: m.to, san };
                            }
                        }
                    }
                    if (!bestFork && m.piece !== "k") {
                        const capV = (capCh !== "." && isEnemyCh(capCh, isW)) ? (P_VAL[capCh.toLowerCase()] || 0) : 0;
                        const lossHere = seeCaptureLazy(simB, m.toIdx, !isW);
                        if (lossHere > capV) continue;
                        const atks = getAttackedSquaresLazy(simB, m.toIdx);
                        const hits = [];
                        let nonPawnHits = 0;
                        for (const sq of atks) {
                            const idx = idxFromSq(sq);
                            const c = simB[idx];
                            if (!isEnemyCh(c, isW)) continue;
                            const pl = c.toLowerCase();
                            const pv = P_VAL[pl] || 0;
                            const isGoodTarget = pl === "k" || (pv >= 3 && pv > (P_VAL[m.piece] || 0)) || (pv >= 3 && !isAttackedBy(simB, idx, !isW));
                            if (isGoodTarget) {
                                hits.push({ pl, sq });
                                if (pl !== "p") nonPawnHits++;
                            }
                        }
                        if (hits.length >= 2 && nonPawnHits >= 2) {
                            const san = cm.uciToSAN(m.from + m.to + (m.promotion || ""));
                            const targetTxt = `${pName(hits[0].pl)} ${hits[0].sq} ${tr("expAnd", "&")} ${pName(hits[1].pl)} ${hits[1].sq}`;
                            bestFork = {
                                kind: "fork",
                                san,
                                detail: `${san} (${targetTxt})`,
                                text: `${tr("expThreatFork", "Threat: Fork")} ${san} (${targetTxt})`
                            };
                        }
                    }
                }
                if (bestFork) return bestFork;
                if (bestCap) {
                    return {
                        kind: "win",
                        san: bestCap.san,
                        detail: `${bestCap.san} (${pName(bestCap.piece)} ${bestCap.sq})`,
                        text: `${tr("expThreatWin", "Threat: Attacks")} ${pName(bestCap.piece)} ${bestCap.sq} (${bestCap.san})`
                    };
                }
                return null;
            } catch (_) {
                return null;
            }
        }

        function getOpenedSliderLine(b0, b1, fromIdx, isW) {
            if (b0[fromIdx]?.toLowerCase() !== "p") return false;
            const myB = isW ? "B" : "b";
            const myQ = isW ? "Q" : "q";
            const r0 = Math.floor(fromIdx / 8), f0 = fromIdx % 8;
            for (const [dr, df] of [[-1,-1],[-1,1],[1,-1],[1,1]]) {
                let br = r0 - dr, bf = f0 - df;
                while (br >= 0 && br < 8 && bf >= 0 && bf < 8) {
                    const c = b1[br * 8 + bf];
                    if (c !== ".") {
                        if (c === myB || c === myQ) return true;
                        break;
                    }
                    br -= dr; bf -= df;
                }
            }
            return false;
        }

        function hasBatteryFrom(b1, toIdx, isW) {
            const ch = b1[toIdx];
            const pLow = ch.toLowerCase();
            if (pLow !== "q" && pLow !== "r" && pLow !== "b") return false;
            const r0 = Math.floor(toIdx / 8), f0 = Math.floor(toIdx % 8);
            const diag = [[-1,-1],[-1,1],[1,-1],[1,1]];
            const ortho = [[-1,0],[1,0],[0,-1],[0,1]];
            const check = (dirs, partners) => {
                for (const [dr, df] of dirs) {
                    let rr = r0 + dr, ff = f0 + df;
                    while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
                        const c = b1[rr * 8 + ff];
                        if (c !== ".") {
                            if (isMineCh(c, isW) && partners.includes(c.toLowerCase())) return true;
                            break;
                        }
                        rr += dr; ff += df;
                    }
                }
                return false;
            };
            if (pLow === "b") return check(diag, ["q"]);
            if (pLow === "r") return check(ortho, ["q"]);
            return check(diag, ["b"]) || check(ortho, ["r"]);
        }

        function analyzeMoveSignals(fen0, uci, opts = {}) {
            const b0 = fenToBoard64(fen0);
            const side = (fen0?.split(" ")[1] || "w");
            const isW = side === "w";
            const sim = simMoveBoard(fen0, uci);
            if (!b0 || !sim) return null;

            const b1 = sim.b64;
            const fromSq = uci.slice(0, 2);
            const toSq = uci.slice(2, 4);
            const fromIdx = idxFromSq(fromSq);
            const toIdx = idxFromSq(toSq);
            const movedRaw = b0[fromIdx];
            const movedLow = (movedRaw || "").toLowerCase();
            const movedName = pName(movedLow);
            const capRaw = b0[toIdx];
            const isEP = movedLow === "p" && (fromIdx % 8) !== (toIdx % 8) && capRaw === ".";
            const isCapture = capRaw !== "." || isEP;
            const capLow = isEP ? "p" : (capRaw !== "." ? capRaw.toLowerCase() : "");
            const capVal = isCapture ? (P_VAL[capLow] || 1) : 0;
            const feat = analyzeMoveFeaturesLazy(uci, b0, side, opts.oppLastTo || null) || {};
            const tactics = [];
            const positional = [];
            let risk = null;
            let headlinePick = null;

            const myKBefore = b0.indexOf(isW ? "K" : "k");
            const wasInCheck = myKBefore >= 0 && isAttackedBy(b0, myKBefore, !isW);
            const oppKAfter = b1.indexOf(isW ? "k" : "K");
            const checkersAfter = oppKAfter >= 0 ? findCheckers(b1, oppKAfter, isW) : [];
            const isDoubleCheck = checkersAfter.length >= 2;
            const disc = findDiscoveredEffects(b0, b1, fromIdx, toIdx, isW);
            const isCastle = movedLow === "k" && Math.abs((toIdx % 8) - (fromIdx % 8)) === 2;
            const isCastleK = isCastle && (toIdx % 8) > (fromIdx % 8);
            const isCastleQ = isCastle && (toIdx % 8) < (fromIdx % 8);
            const promoteChar = uci.length > 4 ? uci[4].toLowerCase() : "";
            const isBadGrade = BAD_GRADE_CODES.has(opts.gradeCode);
            const isGoodOrBetter = Boolean(opts.gradeCode && !isBadGrade && opts.gradeCode !== "good");

            // 1) Checkmate / Check / Double Check / Discovered Check
            if (sim.isCheckmate) {
                const txt = tr("expCheckmate", "Checkmate");
                tactics.push(txt);
                headlinePick = txt;
            } else if (isDoubleCheck) {
                const txt = tr("expDoubleCheck", "Double check");
                tactics.push(txt);
                headlinePick = txt;
            } else if (disc.discCheck) {
                const txt = tr("expDiscCheck", "Discovered check");
                tactics.push(txt);
                headlinePick = txt;
            } else if (sim.inCheck) {
                tactics.push(tr("expCheck", "Check"));
            }

            // 2) Promotion
            if (promoteChar) {
                const txt = `${tr("expPromotes", "Promotes to")} ${pName(promoteChar)}`;
                tactics.push(txt);
                if (!headlinePick) headlinePick = txt;
            }

            // 3) Check escape
            if (wasInCheck && !sim.isCheckmate) {
                const txt = movedLow === "k"
                    ? tr("expEscapesCheck", "Escapes check")
                    : (isCapture ? `${tr("expCaptures", "Captures")} ${pName(capLow)} ${toSq}` : tr("expBlocksCheck", "Blocks check"));
                tactics.push(txt);
                if (!headlinePick) headlinePick = txt;
            }

            // 4) Capture / SEE evaluation
            const destRisk = (movedLow !== "k" && !(movedLow === "q" && capLow === "q"))
                ? seeCaptureLazy(b1, toIdx, !isW)
                : 0;
            const netGain = capVal - destRisk;
            const destSacLoss = (movedLow !== "p" && movedLow !== "k" && !(movedLow === "q" && capLow === "q"))
                ? Math.max(0, destRisk - capVal)
                : 0;
            const atks = getAttackedSquaresLazy(b1, toIdx);
            const cpMover = opts.cpMover;
            const isTrulyRecapture = Boolean(opts.oppLastTo && toSq === opts.oppLastTo && opts.oppLastWasCapture === true);

            if (isCapture && !wasInCheck) {
                let capTxt;
                if (movedLow === "q" && capLow === "q") {
                    if ((cpMover ?? 0) >= 150) capTxt = tr("expTradeSimp", "Trades queens (simplifies)");
                    else if ((cpMover ?? 0) <= -150) capTxt = tr("expTradeDown", "Trades while behind");
                    else capTxt = `${tr("expTrades", "Trades")} ${movedName}`;
                } else if (isTrulyRecapture) {
                    capTxt = `${tr("expRecaptures", "Recaptures")} ${pName(capLow)}`;
                } else if (movedLow === "r" && capLow === "r") {
                    capTxt = `${tr("expTrades", "Trades")} ${pName(capLow)}`;
                } else if (capLow === "r" && (movedLow === "b" || movedLow === "n") && netGain >= 1) {
                    capTxt = tr("expWinsExchange", "Wins exchange");
                } else if (capVal >= 3 && netGain >= capVal) {
                    capTxt = `${tr("expCapturesFree", "Wins free")} ${pName(capLow)} ${toSq}`;
                } else if (capVal === (P_VAL[movedLow] || 0) && destRisk >= capVal) {
                    capTxt = `${tr("expTrades", "Trades")} ${pName(capLow)}`;
                } else {
                    capTxt = `${tr("expCaptures", "Captures")} ${pName(capLow)} ${toSq}`;
                }
                tactics.push(capTxt);
                if (!headlinePick && (capVal >= 3 && netGain >= 1)) headlinePick = capTxt;
            }

            // 5) Fork / Double attack — MUST be safe (or capturing/checking for profit) and non-trivial
            const forkSafe = destSacLoss === 0 || (isCapture && netGain >= 0);
            if (forkSafe && !sim.isCheckmate) {
                const forkTargets = [];
                let nonPawnCount = 0;
                for (const sq of atks) {
                    const idx = idxFromSq(sq);
                    const c = b1[idx];
                    if (!isEnemyCh(c, isW)) continue;
                    const pl = c.toLowerCase();
                    const pv = P_VAL[pl] || 0;
                    const goodTarget = pl === "k" || pv > (P_VAL[movedLow] || 0) || (pv >= 3 && !isAttackedBy(b1, idx, !isW));
                    if (goodTarget) {
                        forkTargets.push(`${pName(pl)} ${sq}`);
                        if (pl !== "p") nonPawnCount++;
                    }
                }
                if (forkTargets.length >= 2 && nonPawnCount >= 2) {
                    const txt = `${tr("expFork", "Forks")} ${forkTargets.slice(0, 2).join(` ${tr("expAnd", "&")} `)}`;
                    tactics.push(txt);
                    if (!headlinePick) headlinePick = txt;
                }
            }

            // 6) Discovered attack (with slider piece + square!)
            if (disc.discTarget && !disc.discCheck) {
                const dt = disc.discTarget;
                const txt = `${tr("expDiscAttack", "Discovered attack")} (${pName(dt.slider)} ${dt.sliderSq} → ${pName(dt.piece)} ${dt.sq})`;
                tactics.push(txt);
                if (!headlinePick) headlinePick = txt;
            }

            // 7) Pin / Skewer (with exact squares!)
            const pins = detectPinsForSide(b1, !isW, false).filter(p => p.pinnerIdx === toIdx);
            if (pins.length) {
                const pLow = b1[pins[0].pinnedIdx]?.toLowerCase() || "p";
                const tLow = b1[pins[0].targetIdx]?.toLowerCase() || "k";
                const txt = `${tr("expPin", "Pins")} ${pName(pLow)} ${sqFromIdx(pins[0].pinnedIdx)} ${tr("expTo", "to")} ${pName(tLow)} ${sqFromIdx(pins[0].targetIdx)}`;
                tactics.push(txt);
                if (!headlinePick) headlinePick = txt;
            }
            const skewers = findSkewersFrom(b1, toIdx, isW);
            if (skewers.length) {
                const sk = skewers[0];
                const txt = `${tr("expSkewer", "Skewers")} ${pName(sk.front)} ${sk.frontSq} → ${pName(sk.back)} ${sk.backSq}`;
                tactics.push(txt);
                if (!headlinePick) headlinePick = txt;
            }

            // 8) Direct tempo attack on valuable/undefended piece & Trapped piece check
            if (!sim.isCheckmate && destSacLoss === 0 && !isCapture) {
                const trapped = findTrappedEnemyPiece(sim.fen, b1, atks, isW);
                if (trapped) {
                    const txt = `${tr("expTraps", "Traps")} ${pName(trapped.piece)} ${trapped.sq}`;
                    tactics.push(txt);
                    if (!headlinePick) headlinePick = txt;
                } else {
                    let bestHit = null;
                    for (const sq of atks) {
                        const idx = idxFromSq(sq);
                        const c = b1[idx];
                        if (!isEnemyCh(c, isW)) continue;
                        const pl = c.toLowerCase();
                        if (pl === "k" || pl === "p") continue;
                        const pv = P_VAL[pl] || 0;
                        const undef = !isAttackedBy(b1, idx, !isW);
                        const higherVal = pv > (P_VAL[movedLow] || 0);
                        if (undef || higherVal) {
                            const score = pv + (undef ? 2 : 0) + (higherVal ? 1 : 0);
                            if (!bestHit || score > bestHit.score) bestHit = { pl, sq, undef, score };
                        }
                    }
                    if (bestHit && !pins.length && !skewers.length && !disc.discTarget) {
                        const verb = bestHit.undef ? tr("expAttacksUndef", "Hits undefended") : tr("expAttacks", "Attacks");
                        const txt = `${verb} ${pName(bestHit.pl)} ${bestHit.sq}`;
                        tactics.push(txt);
                        if (!headlinePick) headlinePick = txt;
                    }
                }
            }

            // 9) Saves attacked piece / Defends hanging ally
            const fromSeeBefore = (movedLow !== "k" && movedLow !== "p") ? seeCaptureLazy(b0, fromIdx, !isW) : 0;
            if (fromSeeBefore >= 2 && destRisk === 0 && !isCapture) {
                const txt = `${tr("expSaves", "Saves")} ${movedName} (${fromSq})`;
                tactics.push(txt);
                if (!headlinePick) headlinePick = txt;
            } else if (movedLow !== "k" && !isCapture && destSacLoss === 0) {
                for (const sq of atks) {
                    const idx = idxFromSq(sq);
                    const c = b1[idx];
                    if (!isMineCh(c, isW) || c.toLowerCase() === "k" || (P_VAL[c.toLowerCase()] || 0) < 3) continue;
                    const beforeSee = seeCaptureLazy(b0, idx, !isW);
                    const afterSee = seeCaptureLazy(b1, idx, !isW);
                    if (beforeSee >= 2 && afterSee < beforeSee) {
                        tactics.push(`${tr("expDefends", "Defends")} ${pName(c)} ${sq}`);
                        break;
                    }
                }
            }

            // 10) Sound sacrifice vs Hanging blunder (never falsely slander good/excellent moves!)
            const isBestMode = opts.mode === "best";
            const hasTacticComp = Boolean(sim.inCheck || opts.mateUs || disc.discCheck || disc.discTarget || pins.length || skewers.length);
            const evalHolds = cpMover === null || cpMover === undefined || cpMover >= -80 || hasTacticComp;
            if (destSacLoss >= 1 && !sim.isCheckmate) {
                if ((isBestMode && evalHolds) || (SOUND_SAC_CODES.has(opts.gradeCode) && !isBadGrade)) {
                    const txt = tr("expSac", "Sound sacrifice");
                    tactics.unshift(txt);
                    if (!headlinePick) headlinePick = txt;
                } else if (isBadGrade || (opts.winLoss ?? 0) >= 4.0 || (!isBestMode && !isGoodOrBetter)) {
                    risk = `${tr("expHangs", "Hangs")} ${movedName} ${tr("expOn", "on")} ${toSq}`;
                }
            } else if (!isBestMode && (isBadGrade || (opts.winLoss ?? 0) >= 4.0)) {
                for (let idx = 0; idx < 64; idx++) {
                    if (idx === toIdx) continue;
                    const c = b1[idx];
                    if (!isMineCh(c, isW) || (P_VAL[c.toLowerCase()] || 0) < 3) continue;
                    const seeA = seeCaptureLazy(b1, idx, !isW);
                    const seeB = b0[idx] === c ? seeCaptureLazy(b0, idx, !isW) : 0;
                    if (seeA >= 2 && seeA > seeB) {
                        risk = `${tr("expUndef", "Leaves undefended")} ${pName(c)} ${sqFromIdx(idx)}`;
                        break;
                    }
                }
            }

            // 11) Meaningful positional & opening concepts
            const nonPawnMat = countNonPawnMat(b0);
            const isEndgame = nonPawnMat <= 10;
            const fr = Math.floor(fromIdx / 8), ff = fromIdx % 8;
            const trk = Math.floor(toIdx / 8), tf = toIdx % 8;
            const isBackDev = (movedLow === "n" || movedLow === "b") && (isW ? (fr === 7 && trk <= 5) : (fr === 0 && trk >= 2));
            const isFianchetto = movedLow === "b" && ((isW && (toSq === "b2" || toSq === "g2")) || (!isW && (toSq === "b7" || toSq === "g7")));

            if (isCastleK) positional.push(tr("expCastleK", "Castles kingside"));
            else if (isCastleQ) positional.push(tr("expCastleQ", "Castles queenside"));
            if (isFianchetto) positional.push(tr("expFianchetto", "Fianchettoes"));
            else if (isBackDev) positional.push(`${tr("expDevelops", "Develops")} ${movedName}`);

            // Connects rooks (triggered by castling or moving the last blocker off back rank)
            if (!areRooksConnected(b0, isW) && areRooksConnected(b1, isW)) {
                positional.push(tr("expConnectsRooks", "Connects rooks"));
            }

            // Knight outpost
            if (movedLow === "n" && destSacLoss === 0 && isKnightOutpost(b1, toIdx, isW)) {
                positional.push(`${tr("expOutpost", "Strong outpost")} (${toSq})`);
            }

            // Pawn strategy
            if (movedLow === "p") {
                const promoRank = isW ? 1 : 6;
                if (!promoteChar && trk === promoRank) {
                    tactics.push(tr("expPromoThreat", "Threatens promotion"));
                } else if (isPassedPawn(b1, toIdx, isW)) {
                    if (!isPassedPawn(b0, fromIdx, isW)) positional.push(tr("expCreatesPassed", "Creates passed pawn"));
                    else if (isEndgame || (isW ? trk <= 3 : trk >= 4)) positional.push(tr("expPassedPawn", "Pushes passed pawn"));
                }
                if (CENTER_SQS.has(toSq)) {
                    positional.unshift(tr("expClaimsCenter", "Claims center"));
                    if (getOpenedSliderLine(b0, b1, fromIdx, isW)) positional.push(tr("expOpensLines", "Opens lines"));
                } else if (Array.from(atks).some(sq => CENTER_SQS.has(sq) && isEnemyCh(b0[idxFromSq(sq)], isW) && b0[idxFromSq(sq)].toLowerCase() === "p")) {
                    positional.push(tr("expChallengesCenter", "Challenges center"));
                } else if (getOpenedSliderLine(b0, b1, fromIdx, isW) && !isCapture && (fromSq === "b2" || fromSq === "g2" || fromSq === "b7" || fromSq === "g7" || fromSq === "d2" || fromSq === "e2" || fromSq === "d7" || fromSq === "e7")) {
                    positional.push(tr("expOpensLines", "Opens lines"));
                }
                if (isBadGrade && !isCapture && !isEndgame) {
                    const myKF = myKBefore >= 0 ? (myKBefore % 8) : -1;
                    const shieldPush = (myKF >= 5 && ff >= 5) || (myKF <= 2 && ff <= 2);
                    if (shieldPush && Math.abs(trk - fr) === 1) {
                        positional.push(`${tr("expWeakKing", "Weakens king shield")} (${toSq})`);
                    }
                }
            } else if (!isCastle && !isFianchetto && destSacLoss === 0) {
                if (isBackDev && Array.from(atks).some(sq => CENTER_SQS.has(sq))) {
                    positional.push(tr("expCenter", "Controls center"));
                } else if (movedLow !== "k" && movedLow !== "r" && CENTER_SQS.has(toSq)) {
                    positional.push(tr("expCenter", "Controls center"));
                } else if ((movedLow === "n" || movedLow === "b" || movedLow === "q") && centerDist(toIdx) <= centerDist(fromIdx) - 1.5 && !isBackDev) {
                    positional.push(`${tr("expCentralizes", "Centralizes")} ${movedName}`);
                }
            }

            // Rook file logic — check b1 (NOT b0!) and only when moving onto a NEW file!
            if (movedLow === "r" && destSacLoss === 0) {
                const myPawn = isW ? "P" : "p";
                const oppPawn = isW ? "p" : "P";
                let myPOnNew = false, oppPOnNew = false, otherROnNew = false, otherROnOld = false;
                let myPOnOld = false, oppPOnOld = false;
                for (let rr = 0; rr < 8; rr++) {
                    const cn = b1[rr * 8 + tf];
                    if (cn === myPawn) myPOnNew = true;
                    if (cn === oppPawn) oppPOnNew = true;
                    if (rr !== trk && cn === movedRaw) otherROnNew = true;
                    const co = b0[rr * 8 + ff];
                    if (co === myPawn) myPOnOld = true;
                    if (co === oppPawn) oppPOnOld = true;
                    if (rr !== fr && co === movedRaw) otherROnOld = true;
                }
                const fChar = toSq[0];
                if (((isW && trk === 1) || (!isW && trk === 6)) && fr !== trk) {
                    positional.push(tr("expRook7th", "Rook on 7th rank"));
                } else if (tf !== ff) {
                    if (otherROnNew && !otherROnOld) positional.push(`${tr("expDoublesRooks", "Doubles rooks")} (${fChar})`);
                    else if (!myPOnNew && !oppPOnNew && (myPOnOld || oppPOnOld)) positional.push(`${tr("expOpenFile", "Rook on open file")} (${fChar})`);
                    else if (!myPOnNew && oppPOnNew && myPOnOld) positional.push(`${tr("expSemiOpenFile", "Semi-open file")} (${fChar})`);
                }
            }

            // Queen/Rook/Bishop battery
            if (!isCapture && !isCastle && destSacLoss === 0 && (movedLow === "q" || movedLow === "b" || movedLow === "r") && hasBatteryFrom(b1, toIdx, isW)) {
                positional.push(tr("expBattery", "Forms battery"));
            }

            // Active king in endgame
            if (movedLow === "k" && !isCastle && isEndgame && tf >= 2 && tf <= 5 && trk >= 2 && trk <= 5 && centerDist(toIdx) < centerDist(fromIdx)) {
                positional.push(tr("expKingActive", "Activates king"));
            }

            // 12) Immediate threat created by the move
            let threat = null;
            if (!sim.isCheckmate && !risk && !sim.inCheck && opts.includeThreat !== false) {
                threat = findImmediateThreatAfterMove(sim.fen, isW);
            }

            return {
                sim,
                feat,
                isCapture,
                tactics,
                positional,
                risk,
                threat,
                headlinePick: headlinePick || risk || tactics[0] || threat?.detail || threat?.text || positional[0] || ""
            };
        }

        function explainMove({ mode = "best", prevFen, currFen = null, uci, pvArr = null, before = null, after = null, meta = null, winLoss = 0, oppLastTo = null, oppLastWasCapture = false, cpGap = 0, isOnlyLegal = false } = {}) {
            if (!prevFen || !uci || uci.length < 4) return null;
            const lang = settings.language || "en";
            const pvKey = Array.isArray(pvArr) ? pvArr.slice(0, 4).join(",") : "";
            const afterPv0 = Array.isArray(after?.pv) ? (after.pv[0] || "") : "";
            const evalRaw = before?.evalWhite;
            const evalBucket = (evalRaw !== null && evalRaw !== undefined && !Number.isNaN(parseFloat(evalRaw)))
                ? (Math.round(parseFloat(evalRaw) * 10) / 10).toFixed(1)
                : (before?.mate ? `M${before.mate}` : "");
            const cKey = `${lang}|${mode}|${prevFen}|${currFen || ""}|${uci}|${pvKey}|${afterPv0}|${meta?.code || ""}|${Math.round(winLoss * 10)}|${evalBucket}|${oppLastTo || ""}|${oppLastWasCapture ? 1 : 0}|${before?.bestMove || ""}|${Math.round(cpGap / 25)}|${Math.round(before?.gap12Win || 0)}|${isOnlyLegal ? 1 : 0}`;
            if (_explainCache.has(cKey)) return _explainCache.get(cKey);

            const side = before?.side || (prevFen.split(" ")[1] || "w");
            const isW = side === "w";
            const san = sanAt(prevFen, uci);
            const isBook = meta?.code === "book" || meta?.code === "theoryPlus";
            const isBad = mode === "last" && (BAD_GRADE_CODES.has(meta?.code) || winLoss >= 5.5);

            const cpMover = (() => {
                if (before?.evalWhite !== null && before?.evalWhite !== undefined && !Number.isNaN(parseFloat(before.evalWhite))) {
                    return Math.round(parseFloat(before.evalWhite) * 100) * (isW ? 1 : -1);
                }
                return null;
            })();
            const bMateUs = Boolean(before?.mate && (isW ? before.mate > 0 : before.mate < 0));
            const aMateUs = Boolean(after?.mate && (isW ? after.mate > 0 : after.mate < 0));
            const bMateThem = Boolean(before?.mate && (isW ? before.mate < 0 : before.mate > 0));
            const aMateThem = Boolean(after?.mate && (isW ? after.mate < 0 : after.mate > 0));

            const sig = analyzeMoveSignals(prevFen, uci, {
                mode,
                gradeCode: meta?.code || "",
                winLoss,
                oppLastTo,
                oppLastWasCapture,
                cpMover,
                mateUs: bMateUs || aMateUs,
                includeThreat: !isBook
            });
            const bestUci = before?.bestMove || null;
            const bestSan = bestUci ? sanAt(prevFen, bestUci) : null;
            const isBest = Boolean(bestUci && uci.slice(0, 4) === bestUci.slice(0, 4));
            const evalShift = (before && after) ? `${formatSnapEval(before)} → ${formatSnapEval(after)}` : formatSnapEval(before);
            const isCritical = mode === "best" && ((before?.gap12Win || 0) >= 12 || cpGap >= 150) && !isBook && !isOnlyLegal;

            const bullets = [];
            const seenTexts = new Set();
            const pushBullet = (kind, label, text) => {
                const clean = String(text || "").trim();
                if (!clean || seenTexts.has(clean) || bullets.length >= 5) return;
                seenTexts.add(clean);
                bullets.push({ kind, label, text: clean });
            };

            let headline = "";
            let headlineTone = "neutral";

            if (isBook) {
                headline = tr("expBook", "Opening book theory");
                headlineTone = "good";
                pushBullet("pos", tr("expLblIdea", "Idea"), headline);
            } else if (isOnlyLegal) {
                headline = tr("expOnlyMove", "Only legal move");
                headlineTone = "tactic";
                pushBullet("tactic", tr("expLblTactic", "Tactic"), headline);
            } else if (sig) {
                if (bMateUs && !aMateUs && !after?.isCheckmate) {
                    const mt = tr("expMissMate", "Misses forced mate");
                    pushBullet("bad", tr("expLblRisk", "Risk"), mt);
                    headline = mt;
                    headlineTone = "bad";
                }
                if (aMateThem && !bMateThem) {
                    const mt = `${tr("expAllowMate", "Allows mate in")} ${Math.abs(after.mate)}`;
                    pushBullet("bad", tr("expLblRisk", "Risk"), mt);
                    headline = mt;
                    headlineTone = "bad";
                }
                if (mode === "best" && bMateUs && !sig.sim.isCheckmate) {
                    const mt = `${tr("expMateIn", "Mate in")} ${Math.abs(before.mate)}`;
                    pushBullet("tactic", tr("expLblTactic", "Tactic"), mt);
                    if (!headline) headline = mt;
                    headlineTone = "tactic";
                }
                if (sig.risk) {
                    pushBullet("bad", tr("expLblRisk", "Risk"), sig.risk);
                    if (!headline) headline = sig.risk;
                    headlineTone = "bad";
                }
                if (isBad && currFen && afterPv0 && afterPv0.length >= 4) {
                    const refSan = sanAt(currFen, afterPv0);
                    const refSig = analyzeMoveSignals(currFen, afterPv0, {
                        mode: "best",
                        oppLastTo: uci.slice(2, 4),
                        oppLastWasCapture: sig.isCapture,
                        includeThreat: false
                    });
                    const whyRef = refSig?.headlinePick ? ` (${refSig.headlinePick})` : "";
                    pushBullet("bad", tr("expLblRefute", "Punish"), `${refSan}${whyRef}`);
                }
                if (sig.tactics.length) {
                    pushBullet("tactic", tr("expLblTactic", "Tactic"), sig.tactics.slice(0, 2).join(" · "));
                    if (!headline) {
                        headline = sig.tactics.slice(0, 2).join(" · ");
                        headlineTone = "tactic";
                    }
                }
                if (sig.threat && !isBad) {
                    pushBullet("threat", tr("expLblThreat", "Threat"), sig.threat.detail || sig.threat.text);
                    if (!headline) {
                        headline = sig.threat.text;
                        headlineTone = "tactic";
                    }
                }
                if (isCritical) {
                    pushBullet("good", tr("expLblCritical", "Critical"), tr("expOnlyGood", "Only good move"));
                }
                if (sig.positional.length) {
                    pushBullet("pos", tr("expLblIdea", "Idea"), sig.positional.slice(0, 2).join(" · "));
                    if (!headline) {
                        headline = sig.positional.slice(0, 2).join(" · ");
                        headlineTone = isBad ? "warn" : "good";
                    }
                }
                if (isBad && bestSan && !isBest) {
                    const bSig = analyzeMoveSignals(prevFen, bestUci, {
                        mode: "best",
                        oppLastTo,
                        oppLastWasCapture,
                        cpMover,
                        includeThreat: false
                    });
                    const whyBetter = bSig?.headlinePick ? ` — ${bSig.headlinePick}` : "";
                    pushBullet("good", tr("expLblBetter", "Better"), `${bestSan}${whyBetter}`);
                    if (headlineTone === "neutral") headlineTone = "warn";
                }
            }

            const srcPv = (isBad && bestUci && !isBest && Array.isArray(before?.pv) && before.pv.length)
                ? { fen: prevFen, pv: before.pv, isAllows: false }
                : (Array.isArray(pvArr) && pvArr.length
                    ? { fen: prevFen, pv: pvArr, isAllows: false }
                    : (currFen && Array.isArray(after?.pv) && after.pv.length
                        ? { fen: currFen, pv: after.pv, isAllows: isBad }
                        : null));
            let line = "";
            if (srcPv) {
                const sanLine = pvToSan(srcPv.fen, srcPv.pv, srcPv.isAllows ? 3 : 4);
                if (sanLine) {
                    line = `${srcPv.isAllows ? tr("expAllows", "Allows:") : tr("expPredLine", "Line:")} ${sanLine}`;
                    pushBullet("line", tr("expLblLine", "Line"), sanLine);
                }
            }

            if (!headline) {
                headline = ((cpMover ?? 0) >= 80)
                    ? tr("expCreatesPressure", "Builds pressure")
                    : (((cpMover ?? 0) <= -80) ? tr("expKeepsSafe", "Solid, safe move") : tr("expImproves", "Improves position"));
                headlineTone = "neutral";
                if (!bullets.length) pushBullet("pos", tr("expLblIdea", "Idea"), headline);
            }

            const whyCompact = bullets
                .filter(b => b.kind !== "line")
                .map(b => b.kind === "good" && isBad ? `${tr("expBestWas", "Best was")} ${b.text}` : b.text)
                .filter(Boolean)
                .slice(0, 2)
                .join(" · ");

            const res = {
                mode,
                san,
                uci,
                headline,
                headlineTone,
                evalBadge: mode === "last" ? evalShift : (before ? formatSnapEval(before) : ""),
                gradeCode: meta?.code || "",
                gradeColor: meta?.color || "",
                isCritical,
                bullets,
                why: whyCompact || headline,
                line,
                evalShift
            };
            _explainCache.set(cKey, res);
            if (_explainCache.size > 48) {
                const firstK = _explainCache.keys().next().value;
                _explainCache.delete(firstK);
            }
            return res;
        }

        Object.assign(exports, {
            explainMove,
            analyzeMoveSignals,
            findImmediateThreatAfterMove,
            findDiscoveredEffects,
            findSkewersFrom,
            findTrappedEnemyPiece,
            wasCaptureBetween,
            pvToSan
        });
    });

    // --- module: analysis/cloud-apis.js ---
    __BC.define("analysis/cloud-apis.js", function (module, exports, require) {
        const { state, HUMAN_PRESETS, settings } = require("core/state.js");
        const { isIosDevice, isPuzzlePage, shouldLeadSimMouse, isHumanModeActive, isSilentOn, getActiveGame, isFairyVariantContext } = require("core/config.js");
        const { isAttackedBy, fenToBoard64 } = require("chess/board-fen.js");
        const { ChessMini } = require("chess/chess-mini.js");
        const { getClockTimesMs } = require("analysis/clocks.js");
        const { isBlunderGuardActive, hasGuardedGrades } = require("visuals/grade-promo-visuals.js");
        const { getMultiBestCount, buildCandidatesFromMultiPV, pickFocusMove } = require("visuals/pv-multibest.js");
        const { gmRequest } = require("engines/cache-download.js");
        const { triggerFallback } = require("engines/loader.js");
        const { analyzeBoardGeometry, getLatestEvalForYou, getEvalForYouFromPV, computeAutoSkillElo, smoothAutoSkillElo, getSkillReductionProfile, eloToHumanPreset, pickAutoSkillMove, computeHumanGradientDecision, avoidUnnecessaryRepetition, isCheckmateMove } = require("analysis/human-gradient.js");
        const analyze = (...args) => require("analysis/dispatch.js").analyze(...args);
        const getScrambleConfig = (...args) => require("analysis/dispatch.js").getScrambleConfig(...args);
        const isFlagOppActive = (...args) => require("analysis/dispatch.js").isFlagOppActive(...args);
        const computeSmartScrambleBudget = (...args) => require("analysis/dispatch.js").computeSmartScrambleBudget(...args);
        const computeClockPacing = (...args) => require("analysis/dispatch.js").computeClockPacing(...args);
        const formatLiveResult = (...args) => require("analysis/dispatch.js").formatLiveResult(...args);
        const processBestMove = (...args) => require("analysis/dispatch.js").processBestMove(...args);
        const updateUI = (...args) => require("ui/update-ui.js").updateUI(...args);
        const { t } = require("i18n/index.js");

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
                ? Math.min(7, require("chess/checkmate-types.js").getMultiPvTargetForCheckmate(wantMultiPV, game))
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
                    ? (moveForLead ? require("analysis/dispatch.js").estimateCursorTrajectoryMs(moveForLead, false).totalMs : (state._lastPlannedTrajMs || 180))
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
                const cmPickCloudH = require("chess/checkmate-types.js").pickCheckmateTargetMove(chosenMove, mpv, sentFEN, { game: getActiveGame() });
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
                const cmPickCloud = require("chess/checkmate-types.js").pickCheckmateTargetMove(chosenMove, mpv, sentFEN, { game: getActiveGame() });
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
                const mvExec = require("automation/move-executor.js");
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
                        const mvExec = require("automation/move-executor.js");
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
    });

    // --- module: analysis/local-analyze.js ---
    __BC.define("analysis/local-analyze.js", function (module, exports, require) {
        const { RT } = require("core/runtime.js");
        const { getEngineById } = require("engines/registry.js");
        const { state, HUMAN_PRESETS, settings } = require("core/state.js");
        const { sfDbg, isIosDevice, isMobileDevice, isPuzzlePage, isAutoRunOn, shouldLeadSimMouse, isHumanModeActive, isBughouseContext, isBughouseSmartTimingOn, isSilentOn, getActiveGame, detectActiveVariant, resolveUciVariantName, isFogOfWarContext, isFairyVariantContext } = require("core/config.js");
        const { isAttackedBy, fenToBoard64, detectMoveBetweenFens } = require("chess/board-fen.js");
        const { ChessMini } = require("chess/chess-mini.js");
        const { getClockTimesMs, readBughousePartnerState, isValidStandardFen, isValidVariantFen } = require("analysis/clocks.js");
        const { Visuals } = require("visuals/visual-manager.js");
        const { isMaiaLocalActive, getTargetGradeDepth, isBlunderGuardActive, hasGuardedGrades } = require("visuals/grade-promo-visuals.js");
        const { PV, getMultiBestCount, buildCandidatesFromMultiPV, scoreFocusCandidate, pickFocusMove, pickMaiaFocusMove } = require("visuals/pv-multibest.js");
        const { EvalBar, getEvalStatusData } = require("visuals/eval-bar.js");
        const { setEngineStatus, sendEngineInitCommands, revokeEngineBlobUrls, isWasmCspError, getEffectiveLocalModelId, recoverLocalEngineCrash } = require("engines/engine-core.js");
        const { readCache, writeCache, deleteCache, recordCacheMeta, invalidateStorageCache, isValidBinaryPayload, registerLocalDlHandle, xhrBinary, updateProgressUI } = require("engines/cache-download.js");
        const { initGraderEngine, pumpGraderQueue } = require("engines/grader.js");
        const { loadLocalEngine } = require("engines/loader.js");
        const { encodeHivemindPlanes, generateBughouseLegalMoves, decodeHivemindResult, applyHivemindTacticalGuard } = require("engines/hivemind.js");
        const { toObscuroObservation } = require("engines/obscuro-fow.js");
        const { analyzeMoveFeatures, analyzeBoardGeometry, computeCognitiveContext, computeOpponentFingerprint, computePositionLandscape, computeNarrativeAffect, getLatestEvalForYou, getEvalForYouFromPV, computeAutoSkillElo, smoothAutoSkillElo, getSkillReductionProfile, eloToHumanPreset, pickAutoSkillMove, computeHumanTiming, computeHumanGradientDecision, computeVariantMaterialPhase, computeVariantHumanTiming, pickBughouseMove, avoidUnnecessaryRepetition, pickMaiaCandidate, isCheckmateMove } = require("analysis/human-gradient.js");
        const { prepareCloudHumanContext } = require("analysis/cloud-apis.js");
        const getScrambleConfig = (...args) => require("analysis/dispatch.js").getScrambleConfig(...args);
        const isFlagOppActive = (...args) => require("analysis/dispatch.js").isFlagOppActive(...args);
        const computeSmartScrambleBudget = (...args) => require("analysis/dispatch.js").computeSmartScrambleBudget(...args);
        const computeClockPacing = (...args) => require("analysis/dispatch.js").computeClockPacing(...args);
        const estimateCursorTrajectoryMs = (...args) => require("analysis/dispatch.js").estimateCursorTrajectoryMs(...args);
        const getActiveModelTitle = (...args) => require("analysis/dispatch.js").getActiveModelTitle(...args);
        const formatMoveResult = (...args) => require("analysis/dispatch.js").formatMoveResult(...args);
        const formatLiveResult = (...args) => require("analysis/dispatch.js").formatLiveResult(...args);
        const processBestMove = (...args) => require("analysis/dispatch.js").processBestMove(...args);
        const isUserTurn = (...args) => require("analysis/dispatch.js").isUserTurn(...args);
        const handleError = (...args) => require("analysis/dispatch.js").handleError(...args);
        const getPuzzleSolutionObj = (...args) => require("puzzles/solution-reader.js").getPuzzleSolutionObj(...args);
        const updateLocalSettingsUI = (...args) => require("ui/theme.js").updateLocalSettingsUI(...args);
        const updateUI = (...args) => require("ui/update-ui.js").updateUI(...args);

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
                    require("analysis/cloud-apis.js").analyzeCloud(fen, Math.min(18, depth), false);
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
                ? require("chess/checkmate-types.js").getMultiPvTargetForCheckmate(varWantPV, game)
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
                        const resumeDepth = resumeM.format === "onnx" ? 1 : require("core/config.js").getActiveDepth();
                        require("analysis/dispatch.js").analyze(resumeDepth, liveFen, true);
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
                        const mvExec = require("automation/move-executor.js");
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
                        ? require("core/config.js").getActiveDepth()
                        : (rawPendingD || require("core/config.js").getActiveDepth());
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
                        require("analysis/dispatch.js").analyze(pDepth, liveFen, true);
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
                                if (require("core/config.js").isPvArrowsOn()) PV.update(state.currentPV);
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
                        const cmPickHuman = require("chess/checkmate-types.js").pickCheckmateTargetMove(chosenMove, state.localMultiPV, state.lastSentFEN, { game: getActiveGame() });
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
                        const cmPickLocal = require("chess/checkmate-types.js").pickCheckmateTargetMove(chosenMove, state.localMultiPV, state.lastSentFEN, { game: getActiveGame() });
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
                        const mvExec = require("automation/move-executor.js");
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
    });

    // --- module: analysis/dispatch.js ---
    __BC.define("analysis/dispatch.js", function (module, exports, require) {
        const { LOCAL_ENGINES, getEngineById } = require("engines/registry.js");
        const { state, settings } = require("core/state.js");
        const { sfDbg, sfDbgThrottle, isCgSite, isPuzzlePage, isLichessTrainingNoEnginePage, isPzStopRatingReached, getActiveDepth, isAutoMoveOn, shouldLeadSimMouse, isHumanModeActive, isBughouseContext, isBughouseSmartTimingOn, isSilentOn, isEvalBarOn, isPvArrowsOn, getActiveDelayWindow, isVisibleDomEl, getActiveGame, isBoardFlipped, detectActiveVariant, resolveUciVariantName, isFogOfWarContext, isFairyVariantContext, isWasmThreadsSupported, isWasmSimdSupported } = require("core/config.js");
        const { _lichessSolStore } = require("hooks/lichess-puzzles.js");
        const { getRawBoardFEN, sanitizeFEN } = require("chess/board-fen.js");
        const { getClockTimesMs } = require("analysis/clocks.js");
        const { isOverlayHidden } = require("features/cosmetics-streamer.js");
        const { SoundMods } = require("features/studio-mods.js");
        const { OpeningBook } = require("chess/openings-book.js");
        const { PlayerOpeningBook } = require("chess/player-openings.js");
        const { OpeningRepertoire, getTrapBookMove } = require("chess/openings-repertoire.js");
        const { Visuals } = require("visuals/visual-manager.js");
        const { getTargetGradeDepth, isBlunderGuardActive, hasGuardedGrades, PromoVisual } = require("visuals/grade-promo-visuals.js");
        const { PV, MultiBest } = require("visuals/pv-multibest.js");
        const { EvalBar, getEvalStatusData } = require("visuals/eval-bar.js");
        const { getEffectiveLocalModelId } = require("engines/engine-core.js");
        const { computeGap12WinPct, initGraderEngine, pumpGraderQueue, enqueueGraderFen, recordGradeSnapshot, simulateUciFen } = require("engines/grader.js");
        const { getHumanTimeScale, computeWhiteFirstMoveDelayMs, computeOpeningMoveDelayMs } = require("analysis/human-gradient.js");
        const { analyzeCloud } = require("analysis/cloud-apis.js");
        const { analyzeFogOfWar, analyzeLocal } = require("analysis/local-analyze.js");
        const getPuzzleSolutionObj = (...args) => require("puzzles/solution-reader.js").getPuzzleSolutionObj(...args);
        const getTempSolCache = () => require("puzzles/solution-reader.js")._tempSolCache;
        const computePuzzleMoveDelayMs = (...args) => require("puzzles/puzzle-pace.js").computePuzzleMoveDelayMs(...args);
        const fetchLichessTrainingSolutionFallback = (...args) => require("puzzles/puzzle-pace.js").fetchLichessTrainingSolutionFallback(...args);
        const getActiveBoardEl = (...args) => require("automation/hover-premove.js").getActiveBoardEl(...args);
        const isStartPosFen = (...args) => require("automation/hover-premove.js").isStartPosFen(...args);
        const isPremoveBlockingTurn = (...args) => require("automation/hover-premove.js").isPremoveBlockingTurn(...args);
        const playMove = (...args) => require("automation/move-executor.js").playMove(...args);
        const checkBlunderGuard = (...args) => require("automation/move-executor.js").checkBlunderGuard(...args);
        const { MoveAudio } = require("features/move-audio.js");
        const triggerTransientAnim = (...args) => require("ui/theme.js").triggerTransientAnim(...args);
        const updateUI = (...args) => require("ui/update-ui.js").updateUI(...args);
        const { t, escapeHtml } = require("i18n/index.js");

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
                const fogObs = state._fogObs || require("chess/cc-fog-observer.js").readCcFogObservation(activeGameNow?.getBoardEl?.() || state.board);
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
            const { computeDragTiming } = require("automation/hover-premove.js");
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
    });

})();
