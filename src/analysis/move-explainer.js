const { isAttackedBy, fenToBoard64 } = require("../chess/board-fen.js");
const { ChessMini } = require("../chess/chess-mini.js");
const { detectPinsForSide } = require("../visuals/tactical-overlays.js");
const { settings } = require("../core/state.js");
const { t } = require("../i18n/index.js");

const seeCaptureLazy = (...args) => require("../engines/grader.js").seeCapture(...args);
const analyzeMoveFeaturesLazy = (...args) => require("./human-gradient.js").analyzeMoveFeatures(...args);
const getAttackedSquaresLazy = (...args) => require("./human-gradient.js").getAttackedSquares(...args);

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