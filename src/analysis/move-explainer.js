const { isAttackedBy, fenToBoard64 } = require("../chess/board-fen.js");
const { ChessMini } = require("../chess/chess-mini.js");
const { detectPinsForSide } = require("../visuals/tactical-overlays.js");
const { t } = require("../i18n/index.js");

const seeCaptureLazy = (...args) => require("../engines/grader.js").seeCapture(...args);
const analyzeMoveFeaturesLazy = (...args) => require("./human-gradient.js").analyzeMoveFeatures(...args);
const getAttackedSquaresLazy = (...args) => require("./human-gradient.js").getAttackedSquares(...args);

const P_VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const PIECE_KEY = { p: "pcPawn", n: "pcKnight", b: "pcBishop", r: "pcRook", q: "pcQueen", k: "pcKing" };
const BAD_GRADE_CODES = new Set(["inaccuracy", "miss", "missPlus", "mistake", "blunder", "superBlunder", "megaBlunder", "dubious", "resign"]);
const SOUND_SAC_CODES = new Set(["genius", "brilliant", "best", "great", "interesting", "onlyMove"]);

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
                    if (v1 > v2 && v2 >= 1) {
                        out.push({ front: first.piece, back: secondPiece, frontIdx: first.idx, backIdx: idx });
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
        // Look backward from fromIdx for one of our sliding pieces
        let br = r0 - dr, bf = f0 - df;
        let backPiece = null;
        while (br >= 0 && br < 8 && bf >= 0 && bf < 8) {
            const c = b1[br * 8 + bf];
            if (c !== ".") { if (sliderOk.includes(c)) backPiece = c.toLowerCase(); break; }
            br -= dr; bf -= df;
        }
        if (!backPiece) continue;
        // Look forward from fromIdx for an enemy high-value or undefended target
        let fr = r0 + dr, ff = f0 + df;
        while (fr >= 0 && fr < 8 && ff >= 0 && ff < 8) {
            const idx = fr * 8 + ff;
            const c = b1[idx];
            if (c !== ".") {
                if (isEnemyCh(c, isW)) {
                    const pLow = c.toLowerCase();
                    if (pLow !== "k" && ((P_VAL[pLow] || 0) >= 3 || !isAttackedBy(b1, idx, !isW))) {
                        if (!discTarget || (P_VAL[pLow] || 0) > (P_VAL[discTarget.piece] || 0)) {
                            discTarget = { piece: pLow, sq: sqFromIdx(idx) };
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

function findImmediateThreatAfterMove(simFen, isW) {
    if (!simFen) return null;
    try {
        // Flip side to move to check what our piece(s) threaten if the opponent does nothing.
        const parts = simFen.split(" ");
        parts[1] = isW ? "w" : "b";
        parts[3] = "-";
        const nullFen = parts.join(" ");
        const cm = new ChessMini(nullFen);
        const legals = cm.genLegalMoves();
        const oppK = cm.b.indexOf(isW ? "k" : "K");
        if (oppK < 0) return null;
        // Avoid illegal positions where opponent king can already be captured
        if (isAttackedBy(cm.b, oppK, isW)) return null;

        let bestFork = null;
        let bestCap = null;
        for (const m of legals) {
            const simB = cm.applySim(m);
            const tK = simB.indexOf(isW ? "k" : "K");
            const givesChk = tK >= 0 && isAttackedBy(simB, tK, isW);
            if (givesChk) {
                const sub = new ChessMini(cm.fen());
                if (sub.moveUCI(m.from + m.to + (m.promotion || "")) && sub.genLegalMoves().length === 0) {
                    return { kind: "mate1", text: tr("expThreatMate", "Threat: Mate in 1") };
                }
            }
            const capCh = cm.b[m.toIdx];
            if (capCh !== "." && isEnemyCh(capCh, isW)) {
                const capLow = capCh.toLowerCase();
                const capV = P_VAL[capLow] || 0;
                if (capV >= 1 && capLow !== "k") {
                    const loss = seeCaptureLazy(simB, m.toIdx, !isW);
                    const net = capV - loss;
                    if (net >= 2 && (!bestCap || net > bestCap.net)) {
                        bestCap = { net, piece: capLow, sq: m.to };
                    }
                }
            }
            if (!bestFork && (m.piece === "n" || m.piece === "q" || m.piece === "b" || m.piece === "r" || m.piece === "p")) {
                const atks = getAttackedSquaresLazy(simB, m.toIdx);
                const hits = [];
                for (const sq of atks) {
                    const idx = idxFromSq(sq);
                    const c = simB[idx];
                    if (!isEnemyCh(c, isW)) continue;
                    const pl = c.toLowerCase();
                    if (pl === "k" || ((P_VAL[pl] || 0) >= 3 && (P_VAL[pl] || 0) > (P_VAL[m.piece] || 0)) || ((P_VAL[pl] || 0) >= 3 && !isAttackedBy(simB, idx, !isW))) {
                        hits.push(pl);
                    }
                }
                if (hits.length >= 2 && seeCaptureLazy(simB, m.toIdx, !isW) <= 0) {
                    const san = cm.uciToSAN(m.from + m.to + (m.promotion || ""));
                    bestFork = { kind: "fork", text: `${tr("expThreatFork", "Threat: Fork")} ${san} (${pName(hits[0])} ${tr("expAnd", "&")} ${pName(hits[1])})` };
                }
            }
        }
        if (bestFork) return bestFork;
        if (bestCap) return { kind: "win", text: `${tr("expThreatWin", "Threat: Attacks")} ${pName(bestCap.piece)} ${bestCap.sq}` };
        return null;
    } catch (_) {
        return null;
    }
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
            : (isCapture ? `${tr("expCaptures", "Captures")} ${pName(capLow)}` : tr("expBlocksCheck", "Blocks check"));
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

    if (isCapture && !wasInCheck) {
        let capTxt;
        if (movedLow === "q" && capLow === "q") {
            capTxt = (opts.cpMover ?? 0) >= 120
                ? tr("expTradeSimp", "Trades queens (simplifies)")
                : ((opts.cpMover ?? 0) <= -120 ? tr("expTradeDown", "Trades while behind") : `${tr("expTrades", "Trades")} ${movedName}`);
        } else if (opts.oppLastTo && toSq === opts.oppLastTo) {
            capTxt = `${tr("expRecaptures", "Recaptures")} ${pName(capLow)}`;
        } else if (movedLow === "r" && (capLow === "r")) {
            capTxt = `${tr("expTrades", "Trades")} ${pName(capLow)}`;
        } else if (capLow === "r" && (movedLow === "b" || movedLow === "n") && netGain >= 1) {
            capTxt = tr("expWinsExchange", "Wins exchange");
        } else if (capVal >= 3 && netGain >= capVal) {
            capTxt = `${tr("expCapturesFree", "Wins free")} ${pName(capLow)}`;
        } else if (capVal === (P_VAL[movedLow] || 0) && destRisk >= capVal) {
            capTxt = `${tr("expTrades", "Trades")} ${pName(capLow)}`;
        } else {
            capTxt = `${tr("expCaptures", "Captures")} ${pName(capLow)}`;
        }
        tactics.push(capTxt);
        if (!headlinePick && (capVal >= 3 && netGain >= 1)) headlinePick = capTxt;
    }

    // 5) Fork / Double attack
    const atks = getAttackedSquaresLazy(b1, toIdx);
    const forkTargets = [];
    for (const sq of atks) {
        const idx = idxFromSq(sq);
        const c = b1[idx];
        if (!isEnemyCh(c, isW)) continue;
        const pl = c.toLowerCase();
        if (pl === "k" || (P_VAL[pl] || 0) > (P_VAL[movedLow] || 0) || !isAttackedBy(b1, idx, !isW)) {
            forkTargets.push(pName(pl));
        }
    }
    if (forkTargets.length >= 2) {
        const txt = `${tr("expFork", "Forks")} ${forkTargets.slice(0, 2).join(` ${tr("expAnd", "&")} `)}`;
        tactics.push(txt);
        if (!headlinePick) headlinePick = txt;
    }

    // 6) Discovered attack
    if (disc.discTarget && !disc.discCheck) {
        const txt = `${tr("expDiscAttack", "Discovered attack")} (${pName(disc.discTarget.piece)} ${disc.discTarget.sq})`;
        tactics.push(txt);
        if (!headlinePick) headlinePick = txt;
    }

    // 7) Pin / Skewer
    const pins = detectPinsForSide(b1, !isW, false).filter(p => p.pinnerIdx === toIdx);
    if (pins.length) {
        const pLow = b1[pins[0].pinnedIdx]?.toLowerCase() || "p";
        const tLow = b1[pins[0].targetIdx]?.toLowerCase() || "k";
        const txt = `${tr("expPin", "Pins")} ${pName(pLow)} ${tr("expTo", "to")} ${pName(tLow)}`;
        tactics.push(txt);
        if (!headlinePick) headlinePick = txt;
    }
    const skewers = findSkewersFrom(b1, toIdx, isW);
    if (skewers.length) {
        const txt = `${tr("expSkewer", "Skewers")} ${pName(skewers[0].front)} → ${pName(skewers[0].back)}`;
        tactics.push(txt);
        if (!headlinePick) headlinePick = txt;
    }

    // 8) Saves attacked piece / Defends hanging ally
    const fromSeeBefore = (movedLow !== "k" && movedLow !== "p") ? seeCaptureLazy(b0, fromIdx, !isW) : 0;
    if (fromSeeBefore >= 2 && destRisk === 0 && !isCapture) {
        const txt = `${tr("expSaves", "Saves")} ${movedName}`;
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

    // 9) Hanging piece vs Sound sacrifice & indirect undefended piece
    const isSoundCode = opts.mode === "best" || SOUND_SAC_CODES.has(opts.gradeCode);
    if (destSacLoss >= 1) {
        if (isSoundCode && !BAD_GRADE_CODES.has(opts.gradeCode)) {
            const txt = tr("expSac", "Sound sacrifice");
            tactics.unshift(txt);
            if (!headlinePick) headlinePick = txt;
        } else {
            risk = `${tr("expHangs", "Hangs")} ${movedName} ${tr("expOn", "on")} ${toSq}`;
        }
    } else {
        for (let idx = 0; idx < 64; idx++) {
            if (idx === toIdx) continue;
            const c = b1[idx];
            if (!isMineCh(c, isW) || (P_VAL[c.toLowerCase()] || 0) < 3) continue;
            const seeA = seeCaptureLazy(b1, idx, !isW);
            const seeB = b0[idx] === c ? seeCaptureLazy(b0, idx, !isW) : 0;
            if (seeA >= 2 && seeA > seeB) {
                if (opts.mode === "last" && BAD_GRADE_CODES.has(opts.gradeCode)) {
                    risk = `${tr("expUndef", "Leaves undefended")} ${pName(c)} ${sqFromIdx(idx)}`;
                }
                break;
            }
        }
    }

    // 10) Positional concepts (beginner-friendly, concise!)
    const nonPawnMat = countNonPawnMat(b0);
    const isEndgame = nonPawnMat <= 10;
    const fr = Math.floor(fromIdx / 8), ff = fromIdx % 8;
    const trk = Math.floor(toIdx / 8), tf = toIdx % 8;
    const isBackDev = (movedLow === "n" || movedLow === "b") && (isW ? (fr === 7 && trk <= 5) : (fr === 0 && trk >= 2));

    if (isCastleK) positional.push(tr("expCastleK", "Castles kingside"));
    else if (isCastleQ) positional.push(tr("expCastleQ", "Castles queenside"));
    if (isBackDev) positional.push(`${tr("expDevelops", "Develops")} ${movedName}`);

    const centerSq = (tf === 3 || tf === 4) && (trk === 3 || trk === 4);
    const attacksCenter = Array.from(atks).some(sq => sq === "d4" || sq === "e4" || sq === "d5" || sq === "e5");
    if (!isCastle && (centerSq || (movedLow !== "k" && attacksCenter && isBackDev))) {
        positional.push(tr("expCenter", "Controls center"));
    }

    if (movedLow === "p") {
        const promoRank = isW ? 1 : 6;
        if (!promoteChar && trk === promoRank) {
            tactics.push(tr("expPromoThreat", "Threatens promotion"));
        } else if (isPassedPawn(b1, toIdx, isW) && (isEndgame || (isW ? trk <= 3 : trk >= 4))) {
            positional.push(tr("expPassedPawn", "Pushes passed pawn"));
        }
        // King shield warning on inaccurate moves
        if (opts.mode === "last" && BAD_GRADE_CODES.has(opts.gradeCode) && !isCapture) {
            const myKF = myKBefore >= 0 ? (myKBefore % 8) : -1;
            const shieldPush = (myKF >= 5 && ff >= 5) || (myKF <= 2 && ff <= 2);
            if (shieldPush && Math.abs(trk - fr) === 1 && !isEndgame) {
                positional.push(tr("expWeakKing", "Weakens king shield"));
            }
        }
    }

    if (movedLow === "r") {
        const myPawn = isW ? "P" : "p";
        let hasMyPawn = false, hasOtherRook = false;
        for (let rr = 0; rr < 8; rr++) {
            if (b0[rr * 8 + tf] === myPawn) hasMyPawn = true;
            if (rr !== fr && b0[rr * 8 + tf] === movedRaw) hasOtherRook = true;
        }
        if ((isW && trk === 1) || (!isW && trk === 6)) positional.push(tr("expRook7th", "Rook on 7th rank"));
        else if (hasOtherRook) positional.push(tr("expDoublesRooks", "Doubles rooks"));
        else if (!hasMyPawn) positional.push(tr("expOpenFile", "Rook on open file"));
    }

    if (movedLow === "k" && !isCastle && isEndgame && tf >= 2 && tf <= 5 && trk >= 2 && trk <= 5) {
        positional.push(tr("expKingActive", "Activates king"));
    }

    // 11) Immediate threat created by the move (only if not checkmate and no hanging blunder)
    let threat = null;
    if (!sim.isCheckmate && !risk && !sim.inCheck && opts.includeThreat !== false) {
        threat = findImmediateThreatAfterMove(sim.fen, isW);
    }

    return {
        sim,
        feat,
        tactics,
        positional,
        risk,
        threat,
        headlinePick: headlinePick || risk || tactics[0] || positional[0] || threat?.text || ""
    };
}

function explainMove({ mode = "best", prevFen, currFen = null, uci, pvArr = null, before = null, after = null, meta = null, winLoss = 0, oppLastTo = null, isOnlyLegal = false } = {}) {
    if (!prevFen || !uci || uci.length < 4) return null;
    const side = before?.side || (prevFen.split(" ")[1] || "w");
    const isW = side === "w";
    const san = sanAt(prevFen, uci);
    const isBook = meta?.code === "book" || meta?.code === "theoryPlus";
    const isBad = mode === "last" && (BAD_GRADE_CODES.has(meta?.code) || winLoss >= 5.5);

    const cpMover = (() => {
        if (before?.evalWhite !== null && before?.evalWhite !== undefined && !Number.isNaN(parseFloat(before.evalWhite))) {
            return Math.round(parseFloat(before.evalWhite) * 100) * (isW ? 1 : -1);
        }
        return 0;
    })();

    const sig = analyzeMoveSignals(prevFen, uci, {
        mode,
        gradeCode: meta?.code || "",
        oppLastTo,
        cpMover,
        includeThreat: !isBook
    });
    const bestUci = before?.bestMove || null;
    const bestSan = bestUci ? sanAt(prevFen, bestUci) : null;
    const isBest = Boolean(bestUci && uci.slice(0, 4) === bestUci.slice(0, 4));
    const evalShift = (before && after) ? `${formatSnapEval(before)} → ${formatSnapEval(after)}` : formatSnapEval(before);

    const bullets = [];
    const seenTexts = new Set();
    const pushBullet = (kind, label, text) => {
        const clean = String(text || "").trim();
        if (!clean || seenTexts.has(clean) || bullets.length >= 4) return;
        seenTexts.add(clean);
        bullets.push({ kind, label, text: clean });
    };

    let headline = "";
    let headlineTone = "neutral";

    if (isBook) {
        headline = tr("expBook", "Opening book move");
        headlineTone = "good";
        pushBullet("pos", tr("expLblIdea", "Idea"), headline);
    } else if (isOnlyLegal) {
        headline = tr("expOnlyMove", "Only legal move");
        headlineTone = "tactic";
        pushBullet("tactic", tr("expLblTactic", "Tactic"), headline);
    } else if (sig) {
        const bMateUs = Boolean(before?.mate && (isW ? before.mate > 0 : before.mate < 0));
        const aMateUs = Boolean(after?.mate && (isW ? after.mate > 0 : after.mate < 0));
        const bMateThem = Boolean(before?.mate && (isW ? before.mate < 0 : before.mate > 0));
        const aMateThem = Boolean(after?.mate && (isW ? after.mate < 0 : after.mate > 0));

        if (bMateUs && !aMateUs && !after?.isCheckmate) {
            pushBullet("bad", tr("expLblRisk", "Risk"), tr("expMissMate", "Misses forced mate"));
            headline = tr("expMissMate", "Misses forced mate");
            headlineTone = "bad";
        }
        if (aMateThem && !bMateThem) {
            const mt = `${tr("expAllowMate", "Allows mate in")} ${Math.abs(after.mate)}`;
            pushBullet("bad", tr("expLblRisk", "Risk"), mt);
            headline = mt;
            headlineTone = "bad";
        }
        if (sig.risk) {
            pushBullet("bad", tr("expLblRisk", "Risk"), sig.risk);
            if (!headline) headline = sig.risk;
            headlineTone = "bad";
        }
        if (sig.tactics.length) {
            pushBullet("tactic", tr("expLblTactic", "Tactic"), sig.tactics.slice(0, 2).join(" · "));
            if (!headline) {
                headline = sig.tactics.slice(0, 2).join(" · ");
                headlineTone = "tactic";
            }
        }
        if (sig.threat && !isBad) {
            pushBullet("threat", tr("expLblThreat", "Threat"), sig.threat.text.replace(/^[^:]+:\s*/, ""));
            if (!headline) {
                headline = sig.threat.text;
                headlineTone = "tactic";
            }
        }
        if (sig.positional.length) {
            pushBullet("pos", tr("expLblIdea", "Idea"), sig.positional.slice(0, 2).join(" · "));
            if (!headline) {
                headline = sig.positional.slice(0, 2).join(" · ");
                headlineTone = isBad ? "warn" : "good";
            }
        }
        if (isBad && bestSan && !isBest) {
            const bSig = analyzeMoveSignals(prevFen, bestUci, { mode: "best", oppLastTo, cpMover, includeThreat: false });
            const whyBetter = bSig?.headlinePick ? ` (${bSig.headlinePick})` : "";
            pushBullet("good", tr("expLblBetter", "Better"), `${bestSan}${whyBetter}`);
            if (headlineTone === "neutral") headlineTone = "warn";
        }
    }

    // Concise predicted continuation line (max 4 plies)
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
        headline = (cpMover >= 80)
            ? tr("expCreatesPressure", "Builds pressure")
            : ((cpMover <= -80) ? tr("expKeepsSafe", "Solid, safe move") : tr("expImproves", "Improves position"));
        headlineTone = "neutral";
        if (!bullets.length) pushBullet("pos", tr("expLblIdea", "Idea"), headline);
    }

    const whyCompact = bullets
        .filter(b => b.kind !== "line")
        .map(b => b.kind === "good" && isBad ? `${tr("expBestWas", "Best was")} ${b.text}` : b.text)
        .filter(Boolean)
        .slice(0, 2)
        .join(" · ");

    return {
        mode,
        san,
        uci,
        headline,
        headlineTone,
        evalBadge: mode === "last" ? evalShift : (before ? formatSnapEval(before) : ""),
        gradeCode: meta?.code || "",
        gradeColor: meta?.color || "",
        bullets,
        // Back-compatibility fields used by Report Panel & Replay Analytics:
        why: whyCompact || headline,
        line,
        evalShift
    };
}

Object.assign(exports, {
    explainMove,
    analyzeMoveSignals,
    findImmediateThreatAfterMove,
    findDiscoveredEffects,
    findSkewersFrom,
    pvToSan
});