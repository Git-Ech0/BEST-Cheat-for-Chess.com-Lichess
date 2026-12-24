const { state, settings } = require("../core/state.js");
const { hexToRgb } = require("../core/colors.js");
const { CONFIG, isPuzzlePage, isHumanModeActive, isSilentOn, getActiveGame, isBoardFlipped } = require("../core/config.js");
const { isAttackedBy, fenToBoard64 } = require("../chess/board-fen.js");
const { isStreamerHideOverlays } = require("../features/cosmetics-streamer.js");
const { OpeningBook } = require("../chess/openings-book.js");
const { getTargetGradeDepth, GRADE_META, gradeBadgeInnerHtml, isMaiaLocalActive } = require("./grade-promo-visuals.js");
const evalToWinPct = (...args) => require("../engines/grader.js").evalToWinPct(...args);
const initGraderEngine = (...args) => require("../engines/grader.js").initGraderEngine(...args);
const pumpGraderQueue = (...args) => require("../engines/grader.js").pumpGraderQueue(...args);
const enqueueGraderFen = (...args) => require("../engines/grader.js").enqueueGraderFen(...args);
const seeCapture = (...args) => require("../engines/grader.js").seeCapture(...args);
const recordGradeSnapshot = (...args) => require("../engines/grader.js").recordGradeSnapshot(...args);
const simulateUciFen = (...args) => require("../engines/grader.js").simulateUciFen(...args);
const classifyMoveGrade = (...args) => require("../engines/grader.js").classifyMoveGrade(...args);
const getActiveTimelineAndIdx = (...args) => require("../engines/grader.js").getActiveTimelineAndIdx(...args);
const analyzeMoveFeatures = (...args) => require("../analysis/human-gradient.js").analyzeMoveFeatures(...args);
const analyzeBoardGeometry = (...args) => require("../analysis/human-gradient.js").analyzeBoardGeometry(...args);
const getAttackedSquares = (...args) => require("../analysis/human-gradient.js").getAttackedSquares(...args);

// --- PV MANAGER ---
const PV = {
    interval: null,
    lastMoves: [],
    update: (pvMoves) => {
        PV.lastMoves = pvMoves || [];
        if (!settings.showPVArrows || isSilentOn() || isStreamerHideOverlays()) { PV.clear(); return; }
        PV.draw();
        if (!PV.interval) PV.interval = setInterval(PV.draw, 250);
    },

    _lastSig: "",
    _firstEl: null,
    clear: () => {
        if (PV.interval) { clearInterval(PV.interval); PV.interval = null; }
        PV._lastSig = "";
        PV._firstEl = null;
        document.querySelectorAll('.board-pv-arrow').forEach(el => el.remove());
    },
    draw: () => {
        if (!state.board || !state.board.isConnected) state.board = document.querySelector(CONFIG.BOARD_SEL);
        if (!state.board) return;
        if (!settings.showPVArrows || isSilentOn() || isStreamerHideOverlays() || !PV.lastMoves.length) { PV.clear(); return; }
        const curFlip = String(isBoardFlipped(state.board));
        const limit = Math.min(PV.lastMoves.length, settings.pvDepth);
        const pvSig = `${curFlip}|${limit}|${settings.highlightColor}|${settings.pvCustomGradient}|${settings.pvStartColor}|${settings.pvEndColor}|${settings.pvShowNumbers}|${settings.arrowWidth}|${settings.arrowOpacity}|${PV.lastMoves.slice(0, limit).join(",")}`;
        if (PV._lastSig === pvSig && PV._firstEl && PV._firstEl.isConnected && PV._firstEl.parentNode === state.board) return;
        PV._lastSig = pvSig;
        const existing = document.querySelector('.board-pv-arrow');
        if (existing && !state.board.contains(existing)) PV.clear();

        for (let i = 0; i < limit; i++) {
            const move = PV.lastMoves[i];
            const id = `board-pv-arrow-${i}`;
            const el = document.querySelector(`.${id}`);
            if (el && state.board.contains(el)) {
                if (el.dataset.move === move && el.dataset.flip === curFlip) continue;
                el.remove();
            } else if (el) el.remove();
            let color = settings.highlightColor;
            if (settings.pvCustomGradient) {
                const start = hexToRgb(settings.pvStartColor);
                const end = hexToRgb(settings.pvEndColor);
                const factor = limit === 1 ? 0 : i / (limit - 1);
                const r = Math.round(start.r + factor * (end.r - start.r));
                const g = Math.round(start.g + factor * (end.g - start.g));
                const b = Math.round(start.b + factor * (end.b - start.b));
                color = `rgb(${r},${g},${b})`;
            }
            drawPVArrow(move, id, color, i + 1);
        }
        let i = limit;
        while (document.querySelector(`.board-pv-arrow-${i}`)) {
            document.querySelectorAll(`.board-pv-arrow-${i}`).forEach(e => e.remove());
            i++;
        }
        PV._firstEl = state.board.querySelector(".board-pv-arrow");
    }
};


function buildArrowPathD(start, elbow, endLineX, endLineY, isKnight) {
    if (!isKnight) return `M ${start.x} ${start.y} L ${endLineX} ${endLineY}`;
    const d1x = elbow.x - start.x, d1y = elbow.y - start.y;
    const d2x = endLineX - elbow.x, d2y = endLineY - elbow.y;
    const l1 = Math.hypot(d1x, d1y) || 1, l2 = Math.hypot(d2x, d2y) || 1;
    const rad = Math.min(2.4, l1 * 0.35, l2 * 0.35);
    const eInX = elbow.x - (d1x / l1) * rad, eInY = elbow.y - (d1y / l1) * rad;
    const eOutX = elbow.x + (d2x / l2) * rad, eOutY = elbow.y + (d2y / l2) * rad;
    return `M ${start.x} ${start.y} L ${eInX} ${eInY} Q ${elbow.x} ${elbow.y} ${eOutX} ${eOutY} L ${endLineX} ${endLineY}`;
}

function drawPVArrow(move, id, color, index) {
    state.board = document.querySelector(CONFIG.BOARD_SEL);
    if (!state.board) return;
    const isFlipped = isBoardFlipped(state.board);
    const from = move.substring(0, 2), to = move.substring(2, 4);
    const getCoords = (sq) => {
        const file = sq.charCodeAt(0) - 97, rank = parseInt(sq[1]) - 1;
        return isFlipped ? { x: (7 - file) * 12.5 + 6.25, y: rank * 12.5 + 6.25 } : { x: file * 12.5 + 6.25, y: (7 - rank) * 12.5 + 6.25 };
    };
    const start = getCoords(from), end = getCoords(to);
    const dx = end.x - start.x, dy = end.y - start.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len === 0) return;
    const scale = (settings.arrowWidth || 15) / 15;
    const headLen = 3.6 + 1.5 * (scale - 1), headWidth = 3.0 + 1.8 * (scale - 1), lineWidth = 1.35 * Math.pow(scale, 0.95);
    const df = Math.abs(to.charCodeAt(0) - from.charCodeAt(0));
    const dr = Math.abs(parseInt(to[1], 10) - parseInt(from[1], 10));
    const isKnight = (df === 1 && dr === 2) || (df === 2 && dr === 1);
    let elbow = start;
    if (isKnight) {
        elbow = (Math.abs(dx) > Math.abs(dy)) ? { x: end.x, y: start.y } : { x: start.x, y: end.y };
    }
    const segDx = end.x - elbow.x, segDy = end.y - elbow.y;
    const segLen = Math.hypot(segDx, segDy) || 1;
    const ux = segDx / segLen, uy = segDy / segLen;
    const endLineX = end.x - ux * headLen, endLineY = end.y - uy * headLen;
    const px = -uy, py = ux;
    const baseOp = settings.arrowOpacity ?? 0.85;
    const stepOp = Math.min(1, Math.max(0.32, baseOp * Math.max(0.55, 1 - (index - 1) * 0.08)));
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", `board-pv-arrow pv-arrow ${id}`);
    svg.dataset.move = move;
    svg.dataset.flip = String(isFlipped);
    svg.style.cssText = "position:absolute; top:0; left:0; width:100%; height:100%; pointer-events:none; z-index:900; filter:drop-shadow(0 0.5px 1.2px rgba(0,0,0,0.7));";
    svg.setAttribute("viewBox", "0 0 100 100");
    const grp = document.createElementNS(ns, "g");
    grp.setAttribute("opacity", stepOp);
    const cap = document.createElementNS(ns, "circle");
    cap.setAttribute("cx", start.x); cap.setAttribute("cy", start.y); cap.setAttribute("r", lineWidth / 2);
    cap.setAttribute("fill", color);
    const line = document.createElementNS(ns, "path");
    line.setAttribute("d", buildArrowPathD(start, elbow, endLineX, endLineY, isKnight));
    line.setAttribute("fill", "none");
    line.setAttribute("stroke", color); line.setAttribute("stroke-width", lineWidth);
    line.setAttribute("stroke-linecap", "butt"); line.setAttribute("stroke-linejoin", "round");
    const poly = document.createElementNS(ns, "polygon");
    poly.setAttribute("points", `${end.x},${end.y} ${endLineX + px * (headWidth / 2)},${endLineY + py * (headWidth / 2)} ${endLineX - px * (headWidth / 2)},${endLineY - py * (headWidth / 2)}`);
    poly.setAttribute("fill", color);
    grp.appendChild(cap); grp.appendChild(line); grp.appendChild(poly);
    svg.appendChild(grp);
    if (settings.pvShowNumbers) {
        const mx = isKnight ? (start.x + (elbow.x - start.x) * 0.72) : ((start.x + end.x) / 2);
        const my = isKnight ? (start.y + (elbow.y - start.y) * 0.72) : ((start.y + end.y) / 2);
        const badgeBg = document.createElementNS(ns, "circle");
        badgeBg.setAttribute("cx", mx); badgeBg.setAttribute("cy", my); badgeBg.setAttribute("r", "1.95");
        badgeBg.setAttribute("fill", "#0d1117"); badgeBg.setAttribute("stroke", "#ffffff"); badgeBg.setAttribute("stroke-width", "0.3");
        const text = document.createElementNS(ns, "text");
        text.setAttribute("x", mx); text.setAttribute("y", my);
        text.setAttribute("dy", "0.34em"); text.setAttribute("text-anchor", "middle");
        text.setAttribute("fill", "#ffffff"); text.setAttribute("font-size", "2.1");
        text.setAttribute("font-weight", "800"); text.textContent = index;
        svg.appendChild(badgeBg); svg.appendChild(text);
    }
    state.board.appendChild(svg);
}

function drawOutline(move, id, visKey = "") {
    state.board = document.querySelector(CONFIG.BOARD_SEL);
    if (!state.board || !move || move.length < 4) return;
    const isFlipped = isBoardFlipped(state.board);
    const color = settings.highlightColor || "#58a6ff";
    const op = settings.arrowOpacity ?? 0.85;
    const wPx = Math.min(6, Math.max(1, parseFloat(settings.outlineWidth) || 2));
    for (const sq of [move.slice(0, 2), move.slice(2, 4)]) {
        const file = sq.charCodeAt(0) - 97, rank = parseInt(sq[1], 10) - 1;
        const leftPct = ((isFlipped ? (7 - file) : file) * 12.5) + "%";
        const topPct = ((isFlipped ? rank : (7 - rank)) * 12.5) + "%";
        const box = document.createElement("div");
        box.className = `board-highlight ${id}`;
        box.dataset.sq = sq;
        box.dataset.flip = String(isFlipped);
        box.dataset.visKey = visKey || `${isFlipped}|outline|${color}|${wPx}|${op}`;
        box.style.cssText = `position:absolute; display:block !important; left:${leftPct}; top:${topPct}; width:12.5%; height:12.5%; transform:none !important; pointer-events:none !important; z-index:200; box-sizing:border-box; border:${wPx}px solid ${color}; border-radius:2px; background:transparent; opacity:${op}; box-shadow:none;`;
        state.board.appendChild(box);
    }
}

function drawArrow(move, id, visKey = "") {
    state.board = document.querySelector(CONFIG.BOARD_SEL);
    if (!state.board) return;
    const color = settings.highlightColor, opacity = settings.arrowOpacity ?? 0.85, width = settings.arrowWidth || 15;
    const isFlipped = isBoardFlipped(state.board);
    const from = move.substring(0, 2), to = move.substring(2, 4);
    const getCoords = (sq) => {
        const file = sq.charCodeAt(0) - 97, rank = parseInt(sq[1]) - 1;
        return isFlipped ? { x: (7 - file) * 12.5 + 6.25, y: rank * 12.5 + 6.25 } : { x: file * 12.5 + 6.25, y: (7 - rank) * 12.5 + 6.25 };
    };
    const start = getCoords(from), end = getCoords(to);
    const dx = end.x - start.x, dy = end.y - start.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len === 0) return;
    const scale = width / 15, headLen = 3.8 + 1.7 * (scale - 1), headWidth = 3.2 + 2.0 * (scale - 1), lineWidth = 1.65 * Math.pow(scale, 0.95);
    const df = Math.abs(to.charCodeAt(0) - from.charCodeAt(0));
    const dr = Math.abs(parseInt(to[1], 10) - parseInt(from[1], 10));
    const isKnight = (df === 1 && dr === 2) || (df === 2 && dr === 1);
    let elbow = start;
    if (isKnight) {
        elbow = (Math.abs(dx) > Math.abs(dy)) ? { x: end.x, y: start.y } : { x: start.x, y: end.y };
    }
    const segDx = end.x - elbow.x, segDy = end.y - elbow.y;
    const segLen = Math.hypot(segDx, segDy) || 1;
    const ux = segDx / segLen, uy = segDy / segLen;
    const endLineX = end.x - ux * headLen, endLineY = end.y - uy * headLen;
    const px = -uy, py = ux;
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", `board-highlight ${id}`);
    svg.dataset.flip = String(isFlipped);
    svg.dataset.visKey = visKey || `${isFlipped}|arrow|${color}|${settings.outlineWidth || 2}|${opacity}`;
    svg.style.cssText = "position:absolute; top:0; left:0; width:100%; height:100%; pointer-events:none; z-index:200; opacity:1; filter:drop-shadow(0 0.7px 1.6px rgba(0,0,0,0.75));";
    svg.setAttribute("viewBox", "0 0 100 100");
    const grp = document.createElementNS(ns, "g");
    grp.setAttribute("opacity", opacity);
    const cap = document.createElementNS(ns, "circle");
    cap.setAttribute("cx", start.x); cap.setAttribute("cy", start.y); cap.setAttribute("r", lineWidth / 2);
    cap.setAttribute("fill", color);
    const line = document.createElementNS(ns, "path");
    line.setAttribute("d", buildArrowPathD(start, elbow, endLineX, endLineY, isKnight));
    line.setAttribute("fill", "none");
    line.setAttribute("stroke", color); line.setAttribute("stroke-width", lineWidth);
    line.setAttribute("stroke-linecap", "butt");
    line.setAttribute("stroke-linejoin", "round");
    const polygon = document.createElementNS(ns, "polygon");
    polygon.setAttribute("points", `${end.x},${end.y} ${endLineX + px * (headWidth / 2)},${endLineY + py * (headWidth / 2)} ${endLineX - px * (headWidth / 2)},${endLineY - py * (headWidth / 2)}`);
    polygon.setAttribute("fill", color);
    grp.appendChild(cap); grp.appendChild(line); grp.appendChild(polygon);
    svg.appendChild(grp);
    state.board.appendChild(svg);
}

// --- MULTI-BEST CANDIDATE ARROWS, TALLY & ENGINE FOCUS ---
function resetGradeTally() {
    const blank = () => ({
        genius: 0, brilliant: 0, checkmate: 0, onlyMove: 0, great: 0, novelty: 0, theoryPlus: 0, book: 0, best: 0, lucky: 0,
        excellent: 0, interesting: 0, good: 0, dubious: 0, inaccuracy: 0, miss: 0, missPlus: 0, mistake: 0,
        mouseSlip: 0, stalemateThrow: 0, botez: 0, blunder: 0, superBlunder: 0, megaBlunder: 0, resign: 0, accSum: 0, moves: 0
    });
    return { w: blank(), b: blank() };
}

function recordGradeInTally(side, meta, winLoss) {
    if (!state.gradeTally) state.gradeTally = resetGradeTally();
    const bucket = state.gradeTally[side === "b" ? "b" : "w"];
    if (bucket && meta?.code) {
        if (bucket[meta.code] === undefined) bucket[meta.code] = 0;
        bucket[meta.code]++;
        const effLoss = (meta.code === "book" || meta.code === "theoryPlus") ? 0 : Math.max(0, winLoss);
        const acc = Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * effLoss) - 3.1669));
        bucket.accSum += acc;
        bucket.moves++;
    }
}

function getTallyAccText(side) {
    const b = state.gradeTally?.[side];
    if (!b || !b.moves) return "--";
    return (b.accSum / b.moves).toFixed(1) + "%";
}

function gradeForCandidate(cand, allCands, side, fen) {
    if (!cand?.move || !fen) return GRADE_META.best;
    const list = Array.isArray(allCands) && allCands.length ? allCands : [cand];
    if (!cand._sim || cand._simParent !== fen) {
        cand._sim = simulateUciFen(fen, cand.move);
        cand._simParent = fen;
    }
    const nextFen = cand._sim?.fen;
    const gSnap = state.gradeSnapshots?.[fen] || null;
    const nextSnap = nextFen ? (state.gradeSnapshots?.[nextFen] || null) : null;

    let bestEvalCand = list[0];
    let bestCandWin = -1;
    let secondCandWin = -1;
    for (const item of list) {
        const w = evalToWinPct(item.evalWhite, item.mate, side);
        if (w > bestCandWin) {
            secondCandWin = bestCandWin;
            bestCandWin = w;
            bestEvalCand = item;
        } else if (w > secondCandWin) {
            secondCandWin = w;
        }
    }

    let before = gSnap;
    if (!before) {
        const legals = typeof getActiveGame()?.getLegalMoves === "function" ? getActiveGame().getLegalMoves() : null;
        const hasAlt = legals ? legals.length > 1 : (list.length > 1);
        const gap12 = (list.length > 1 && secondCandWin >= 0) ? Math.max(0, bestCandWin - secondCandWin) : 0;
        before = {
            side,
            bestMove: bestEvalCand?.move || cand.move,
            winMover: bestCandWin >= 0 ? bestCandWin : 50,
            gap12Win: gap12,
            hasAltMove: hasAlt,
            wasOppBlunder: false
        };
    }

    const { timeline, idx } = getActiveTimelineAndIdx();
    if (!before.wasOppBlunder && timeline && timeline.length > 1) {
        const prevE = (timeline[idx]?.fen === fen) ? timeline[idx] : timeline.find(e => e.fen === fen);
        const prevPrevSnap = prevE?.prevFen ? state.gradeSnapshots?.[prevE.prevFen] : null;
        if (prevPrevSnap) {
            const oppLoss = Math.max(0, prevPrevSnap.winMover - (100 - before.winMover));
            if (oppLoss >= 10.0) before.wasOppBlunder = true;
        }
    }

    let after = nextSnap;
    const isPendingEval = Boolean(cand.evalPending && !after);
    if (!after) {
        if (cand._sim?.isCheckmate) {
            after = { winMover: 0.0, isCheckmate: true };
        } else {
            const cWin = evalToWinPct(cand.evalWhite, cand.mate, side);
            after = { winMover: 100 - cWin, isCheckmate: false };
        }
    }

    if (!nextFen) return GRADE_META.best;

    const res = classifyMoveGrade(fen, nextFen, cand.move, before, after, false);
    if (res.pendingBook) {
        OpeningBook.ensureLoaded(() => MultiBest.draw());
    } else if (res.pendingExplorer) {
        OpeningBook.probeExplorer(nextFen, () => MultiBest.draw());
    }
    if (isPendingEval && !res.isBookMove && !after.isCheckmate) {
        return { code: "pending", label: "Evaluating", symbol: "…", color: "#58a6ff" };
    }
    return res.meta;
}

function getMultiBestCount() {
    return Math.min(5, Math.max(1, parseInt(settings.multiBestCount, 10) || 3));
}

function buildCandidatesFromMultiPV(mpv, fen, chosenMove = null) {
    const side = (fen?.split(" ")[1] || "w");
    const limit = getMultiBestCount();
    const raw = [1, 2, 3, 4, 5].map(i => mpv?.[i]).filter(p => p && p.move);
    const byMove = [];
    const seen = new Set();
    if (chosenMove) {
        const match = raw.find(p => p.move === chosenMove) || raw.find(p => p.move.slice(0, 4) === chosenMove.slice(0, 4));
        if (match) {
            seen.add(match.move);
            byMove.push(match);
        } else if (raw[0]) {
            seen.add(chosenMove);
            byMove.push({
                move: chosenMove,
                type: raw[0].type,
                whiteVal: raw[0].whiteVal,
                cpMover: raw[0].cpMover,
                evalPending: true
            });
        }
    }
    for (const p of raw) {
        if (byMove.length >= limit) break;
        if (!seen.has(p.move)) {
            seen.add(p.move);
            byMove.push(p);
        }
    }
    return byMove.slice(0, limit).map((p, idx) => ({
        move: p.move,
        evalWhite: p.type === "mate" ? null : (p.whiteVal / 100),
        mate: p.type === "mate" ? p.whiteVal : null,
        cpMover: p.cpMover,
        rank: idx,
        side,
        evalPending: Boolean(p.evalPending)
    }));
}



function scoreFocusCandidate(uci, b64, side, ply, focus, geom, oppLastTo = null) {
    const pValMap = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
    const isWhite = (side === "w");
    const kChar = isWhite ? "K" : "k";
    const feat = analyzeMoveFeatures(uci, b64, side, oppLastTo);
    const next = b64.slice();
    const ff = uci.charCodeAt(0) - 97, fr = 8 - parseInt(uci[1], 10);
    const tf = uci.charCodeAt(2) - 97, tr = 8 - parseInt(uci[3], 10);
    const fi = fr * 8 + ff, ti = tr * 8 + tf;
    const raw = next[fi];
    if (raw.toLowerCase() === "p" && ff !== tf && next[ti] === ".") next[fr * 8 + tf] = ".";
    next[ti] = uci.length > 4 ? (isWhite ? uci[4].toUpperCase() : uci[4].toLowerCase()) : raw;
    next[fi] = ".";
    if (raw.toLowerCase() === "k" && Math.abs(tf - ff) === 2) {
        if (ti === 62) { next[61] = next[63]; next[63] = "."; }
        else if (ti === 58) { next[59] = next[56]; next[56] = "."; }
        else if (ti === 6)  { next[5]  = next[7];  next[7]  = "."; }
        else if (ti === 2)  { next[3]  = next[0];  next[0]  = "."; }
    }

    const kingExposure = (board, kCh, enemyW) => {
        const kIdx = board.indexOf(kCh);
        if (kIdx < 0) return 0;
        const kr = Math.floor(kIdx / 8), kf = kIdx % 8;
        let exp = 0;
        for (let dr = -1; dr <= 1; dr++) for (let df = -1; df <= 1; df++) {
            const rr = kr + dr, f2 = kf + df;
            if (rr >= 0 && rr <= 7 && f2 >= 0 && f2 <= 7 && isAttackedBy(board, rr * 8 + f2, enemyW)) exp++;
        }
        return exp;
    };

    const isCastling = (feat.piece === "k" && Math.abs(tf - ff) === 2);
    const isForward = isWhite ? (tr < fr) : (tr > fr);
    const escapesAttack = (feat.piece !== "k" && seeCapture(b64, fi, !isWhite) > 0 && seeCapture(next, ti, !isWhite) === 0);
    const kingExpDelta = geom.myKingExposed - kingExposure(next, kChar, !isWhite);
    const oppKingExpAfter = kingExposure(next, isWhite ? "k" : "K", isWhite);

    let newThreatsVal = 0, newThreatsCount = 0;
    const atkSqs = getAttackedSquares(next, ti);
    for (const sq of atkSqs) {
        const idx = (8 - parseInt(sq[1], 10)) * 8 + (sq.charCodeAt(0) - 97);
        const targetCh = next[idx];
        if (targetCh === ".") continue;
        const isEnemy = isWhite ? (targetCh === targetCh.toLowerCase()) : (targetCh === targetCh.toUpperCase());
        if (isEnemy) {
            const tv = pValMap[targetCh.toLowerCase()] || 0;
            if (tv > (pValMap[feat.piece] || 0) || !isAttackedBy(next, idx, !isWhite)) {
                newThreatsVal = Math.max(newThreatsVal, tv);
                newThreatsCount++;
            }
        }
    }

    const destLoss = (feat.piece !== "p" && feat.piece !== "k" && !feat.isQueenTrade)
        ? Math.max(0, seeCapture(next, ti, !isWhite) - (feat.capVal || 0))
        : 0;
    let indirectSacVal = 0, hangingPiecesCount = 0, totalSacVal = destLoss;
    for (let idx = 0; idx < 64; idx++) {
        if (idx === ti) continue;
        const ch = next[idx];
        if (ch === ".") continue;
        const mine = isWhite ? ch === ch.toUpperCase() : ch === ch.toLowerCase();
        if (!mine) continue;
        const pv = pValMap[ch.toLowerCase()] || 0;
        if (pv < 1) continue;
        const afterSee = seeCapture(next, idx, !isWhite);
        if (afterSee >= 1) {
            hangingPiecesCount++;
            const beforeSee = b64[idx] === ch ? seeCapture(b64, idx, !isWhite) : 0;
            if (afterSee > beforeSee) {
                indirectSacVal = Math.max(indirectSacVal, afterSee);
                totalSacVal += Math.min(9, afterSee);
            }
        }
    }

    let tensionPairsAfter = 0;
    let hasBothQueens = false, seenWQ = false, seenBQ = false;
    for (let idx = 0; idx < 64; idx++) {
        const c = next[idx];
        if (c === ".") continue;
        if (c === "Q") seenWQ = true;
        if (c === "q") seenBQ = true;
        if (c.toLowerCase() === "k") continue;
        const mine = isWhite ? c === c.toUpperCase() : c === c.toLowerCase();
        if (mine ? isAttackedBy(next, idx, !isWhite) : isAttackedBy(next, idx, isWhite)) {
            tensionPairsAfter++;
        }
    }
    hasBothQueens = seenWQ && seenBQ;

    let atkW = 0, safW = 0, simW = 0;
    if (focus === "aggressive")          { atkW = 1.50; safW = -0.15; simW = -0.45; }
    else if (focus === "tal")            { atkW = 1.70; safW = -0.35; simW = -0.90; }
    else if (focus === "brilliant")      { atkW = 1.20; safW = -0.15; simW = -0.60; }
    else if (focus === "hyper_brilliant"){ atkW = 1.95; safW = -0.55; simW = -1.65; }
    else if (focus === "gambit")         { atkW = 1.60; safW = -0.35; simW = -0.85; }
    else if (focus === "traps")          { atkW = 1.45; safW = -0.25; simW = -0.80; }
    else if (focus === "initiative")     { atkW = 1.25; safW = -0.10; simW = -0.65; }
    else if (focus === "safety")         { safW = 1.65; atkW = -0.30; simW =  0.55; }
    else if (focus === "conversion")     { simW = 1.75; safW =  0.75; atkW = -0.25; }
    else if (focus === "custom") {
        atkW = ((Number(settings.focusAttack) ?? 50) - 50) / 22;
        safW = ((Number(settings.focusSafety) ?? 50) - 50) / 22;
        simW = ((Number(settings.focusSimplify) ?? 50) - 50) / 22;
    }

    let atkPart = 0;
    if (feat.givesCheck) atkPart += (focus === "gambit" || focus === "tal" || focus === "hyper_brilliant" ? 32 : 24);
    if (feat.isSacrifice && feat.piece !== "p") atkPart += (focus === "gambit" || focus === "tal" || focus === "brilliant" || focus === "hyper_brilliant" ? 74 : 26);
    else if (feat.isSacrifice && feat.piece === "p") atkPart += (focus === "gambit" || focus === "hyper_brilliant" ? 46 : 16);
    if (indirectSacVal >= 3) atkPart += (focus === "gambit" || focus === "tal" || focus === "brilliant" || focus === "hyper_brilliant" ? 66 : 22);
    else if (indirectSacVal >= 1) atkPart += (focus === "gambit" || focus === "hyper_brilliant" ? 40 : 12);
    if (focus === "gambit" && ply <= 12 && feat.piece === "p" && !feat.isCapture && tf >= 1 && tf <= 5) atkPart += 22;
    if (feat.nearEnemyKing) atkPart += (focus === "tal" ? 32 : 20);
    if (newThreatsVal >= 3) atkPart += 18;
    else if (newThreatsVal >= 1) atkPart += 8;
    if (feat.isCapture && !feat.isQueenTrade) atkPart += 12;
    if (isForward && feat.piece !== "k") atkPart += 8;
    if (feat.isEndgamePawnPush || feat.score >= 16) atkPart += 8;

    let styleBonus = 0;
    const destSq = uci.slice(2, 4);
    if (focus === "tal") {
        styleBonus += oppKingExpAfter * 10;
        if (hasBothQueens) styleBonus += 26;
        if (feat.nearEnemyKing && (feat.isSacrifice || destLoss >= 1 || indirectSacVal >= 1)) styleBonus += 38;
        if (feat.isQueenTrade) styleBonus -= 48;
    } else if (focus === "traps") {
        if (newThreatsCount >= 2) styleBonus += 36;
        if (newThreatsVal >= 3) styleBonus += 20;
        if (!feat.isCapture && !feat.givesCheck && newThreatsVal >= 3) styleBonus += 28;
        if (ply <= 14 && (destSq === "f7" || destSq === "f2" || destSq === "h5" || destSq === "h4" || destSq === "c4" || destSq === "c5")) styleBonus += 22;
    } else if (focus === "initiative") {
        if (isForward && feat.piece !== "k") styleBonus += 18;
        if (feat.givesCheck) styleBonus += 16;
        if (newThreatsCount >= 1) styleBonus += 16;
        if (feat.isRetreat) styleBonus -= 28;
        if (feat.isQueenTrade) styleBonus -= 26;
    } else if (focus === "brilliant") {
        if (!feat.isRecapture && (destLoss >= 1 || indirectSacVal >= 1)) styleBonus += 85;
        if (!feat.isCapture && !feat.givesCheck && indirectSacVal >= 1) styleBonus += 42;
    }

    let safPart = 0;
    if (isCastling) safPart += 44;
    if (kingExpDelta > 0) safPart += kingExpDelta * 20;
    if (escapesAttack) safPart += (focus === "safety" ? 40 : 28);
    if (feat.isRetreat) safPart += 16;
    if (feat.isQueenTrade && geom.myKingExposed >= 2) safPart += 26;
    if (feat.isSacrifice || indirectSacVal >= 2) safPart -= 30;
    if (focus === "safety") safPart -= hangingPiecesCount * 14;
    if (feat.isWeirdRookLift) safPart -= 18;
    if (feat.piece === "p" && feat.score < 0) safPart -= 20;

    let simPart = 0;
    if (feat.isQueenTrade) simPart += 42;
    else if (feat.isCapture && feat.capVal >= 3) simPart += 28;
    else if (feat.isCapture) simPart += 16;
    if (focus === "conversion" && feat.isCapture && destLoss === 0 && indirectSacVal === 0) simPart += 18;
    if (feat.isEndgamePawnPush || feat.isKingActiveEnd) simPart += 24;
    if (focus === "conversion") simPart -= hangingPiecesCount * 16;
    if (feat.isSacrifice || indirectSacVal >= 2) simPart -= 22;

    let hyperBonus = 0;
    if (focus === "hyper_brilliant") {
        // Reward maximum mutual tension, multi-piece sacs, quiet intermezzos, king danger & queen retention.
        hyperBonus += totalSacVal * 34;
        if (!feat.isRecapture && (destLoss >= 1 || indirectSacVal >= 1)) hyperBonus += 140;
        if (!feat.isCapture && !feat.givesCheck && (destLoss >= 2 || indirectSacVal >= 2)) hyperBonus += 95;
        hyperBonus += tensionPairsAfter * 14;
        hyperBonus += hangingPiecesCount * 22;
        hyperBonus += Math.max(0, newThreatsCount - 1) * 28;
        hyperBonus += oppKingExpAfter * 12;
        if (hasBothQueens) hyperBonus += 45;
        if (feat.isQueenTrade) hyperBonus -= 220;
        else if (feat.isCapture && feat.capVal >= 3 && destLoss === 0 && indirectSacVal === 0) hyperBonus -= 55;
        if (feat.isRetreat && indirectSacVal === 0) hyperBonus -= 40;
    }

    return {
        feat, next, ti, destLoss, indirectSacVal, totalSacVal, hangingPiecesCount, tensionPairsAfter,
        fScore: atkW * atkPart + safW * safPart + simW * simPart + styleBonus + hyperBonus,
        isSacOrChaos: Boolean(destLoss >= 1 || indirectSacVal >= 1 || feat.isSacrifice || feat.givesCheck || feat.nearEnemyKing)
    };
}

function pickFocusMove(bestMove, mpv, fen) {
    const focus = settings.engineFocus || "balanced";
    const insufMode = Boolean(settings.playInsufficientDraw && (state.searchTrace?.isScramble || (mpv?.[1]?.cpMover ?? 0) <= -150));
    if (isHumanModeActive() || (focus === "balanced" && !insufMode)) return mpv?.[1] || { move: bestMove };
    const pv1 = mpv?.[1];
    if (!pv1 || !pv1.move) return { move: bestMove };
    const isHyper = focus === "hyper_brilliant";
    if (!isHyper && pv1.type === "mate" && pv1.rawVal > 0 && pv1.rawVal <= 4) return pv1;

    const side = (fen?.split(" ")[1] || "w");
    const b64 = fenToBoard64(fen);
    if (!b64) return pv1;

    let maxDrop;
    if (isHyper) {
        if (pv1.type === "mate" && pv1.rawVal > 0) maxDrop = 29000;
        else if (pv1.cpMover >= 220) maxDrop = Math.max(180, pv1.cpMover - 180);
        else if (pv1.cpMover >= 70) maxDrop = Math.max(90, pv1.cpMover - 45);
        else maxDrop = 140;
    } else {
        maxDrop = focus === "custom"
            ? Math.min(100, Math.max(10, Number(settings.focusTolerance) || 35))
            : ((focus === "tal" || focus === "brilliant") ? 85
                : (focus === "gambit" ? 75
                : (focus === "traps" ? 80
                : (focus === "conversion" ? (pv1.cpMover >= 250 ? 75 : 50)
                : (focus === "aggressive" ? 60 : 55)))));
    }
    if (insufMode) maxDrop = Math.max(maxDrop, pv1.cpMover <= -150 ? 120 : 90);

    const maxPvIdx = isHyper ? 7 : 5;
    const cands = [];
    for (let i = 1; i <= maxPvIdx; i++) {
        const p = mpv?.[i];
        if (!p || !p.move) continue;
        if (p.type === "mate" && p.rawVal < 0) continue;
        if (isHyper) {
            // Strictly enforce "still winning" when pv1 is winning / mating.
            if (pv1.type === "mate" && pv1.rawVal > 0) {
                if (!((p.type === "mate" && p.rawVal > 0) || p.cpMover >= 450)) continue;
            } else if (pv1.cpMover >= 220) {
                if (p.cpMover < 180) continue;
            } else if (pv1.cpMover >= 70) {
                if (p.cpMover < 45) continue;
            } else if ((pv1.cpMover - p.cpMover) > maxDrop || p.cpMover < -80) {
                continue;
            }
        } else {
            if ((pv1.cpMover - p.cpMover) > maxDrop) continue;
            if (pv1.cpMover >= 180 && p.cpMover < 90) continue;
        }
        cands.push(p);
    }
    if (cands.length <= 1) return pv1;

    const geom = analyzeBoardGeometry(b64, side);
    const fParts = (fen || "").split(" ");
    const ply = ((parseInt(fParts[5], 10) || 1) - 1) * 2 + (side === "b" ? 1 : 0);
    const isWhite = (side === "w");
    const lossWeight = isHyper ? 0.06
        : (focus === "gambit" ? 0.34
        : (focus === "traps" || focus === "conversion" ? 0.42
        : (focus === "aggressive" || focus === "custom" ? 0.44 : 0.46)));

    let bestCand = pv1, bestScore = -1e9;
    for (const p of cands) {
        const sc = scoreFocusCandidate(p.move, b64, side, ply, focus, geom, state.oppLastTo);
        const cpLoss = Math.max(0, pv1.cpMover - p.cpMover);
        let extraFocus = 0;
        if (sc.feat.repCount >= 2 && pv1.cpMover >= -60) extraFocus -= 500;
        else if (sc.feat.repCount === 1 && pv1.cpMover >= -40) extraFocus -= 55;
        if (focus === "brilliant" && !sc.feat.isRecapture && p.cpMover >= -50) {
            if (sc.destLoss >= 1 || sc.indirectSacVal >= 2) extraFocus += 120;
        }
        if (insufMode) {
            const oppCapCh = b64[sc.ti];
            if (oppCapCh !== "." && oppCapCh.toLowerCase() === "p") extraFocus += 55;
            else if (sc.feat.isCapture) extraFocus += 42;
            let ePawns = 0, eMaj = 0;
            for (let k = 0; k < 64; k++) {
                const ch = sc.next[k];
                if (ch === "." || ch.toLowerCase() === "k") continue;
                const isEnemy = isWhite ? ch === ch.toLowerCase() : ch === ch.toUpperCase();
                if (!isEnemy) continue;
                if (ch.toLowerCase() === "p") ePawns++;
                else eMaj++;
            }
            if (ePawns === 0 && eMaj <= 1) extraFocus += 80;
        }
        const util = sc.fScore + extraFocus - cpLoss * lossWeight;
        if (util > bestScore) { bestScore = util; bestCand = p; }
    }
    return bestCand;
}

function pickMaiaFocusMove(cands, fen, focusOverride = null, evalMap = null) {
    if (!Array.isArray(cands) || !cands.length || !fen) return null;
    const focus = focusOverride || settings.maiaFocus || "balanced";
    const sorted = cands.filter(c => c?.uci).slice().sort((a, b) => (b.probability || 0) - (a.probability || 0));
    if (!sorted.length) return null;
    if (focus === "balanced") return sorted[0];
    const b64 = fenToBoard64(fen);
    if (!b64) return sorted[0];
    const fParts = String(fen).split(" ");
    const side = fParts[1] || "w";
    const ply = ((parseInt(fParts[5], 10) || 1) - 1) * 2 + (side === "b" ? 1 : 0);
    const geom = analyzeBoardGeometry(b64, side);
    const isHyper = focus === "hyper_brilliant";
    const isSacStyle = (isHyper || focus === "tal" || focus === "brilliant" || focus === "gambit");
    const isExpressiveStyle = (isSacStyle || focus === "traps" || focus === "initiative");
    const maxPool = isHyper ? 20 : (isExpressiveStyle ? 14 : 10);

    // For expressive/sacrificial styles, gather top likely moves AND top style-matching moves.
    let pool;
    if ((isHyper || isExpressiveStyle) && sorted.length > maxPool) {
        const seen = new Set();
        const topProb = sorted.slice(0, isHyper ? 10 : 8);
        const byStyle = sorted
            .map(c => ({ c, sc: scoreFocusCandidate(c.uci, b64, side, ply, focus, geom, state.oppLastTo) }))
            .sort((a, b) => b.sc.fScore - a.sc.fScore)
            .slice(0, isHyper ? 10 : 6)
            .map(x => x.c);
        pool = [];
        for (const c of [...topProb, ...byStyle]) {
            if (!seen.has(c.uci)) { seen.add(c.uci); pool.push(c); }
        }
    } else {
        pool = sorted.slice(0, maxPool);
    }

    const baseEval = evalMap ? evalMap.get(sorted[0].uci) : null;
    const baseWin = baseEval
        ? (baseEval.type === "mate" && baseEval.rawVal > 0 ? 30000 : baseEval.cpMover)
        : (typeof sorted[0]?.wdl?.win === "number" ? (sorted[0].wdl.win + 0.5 * (sorted[0].wdl.draw || 0)) * 100 : null);
    const probWeight = isHyper ? 18 : (isSacStyle ? 36 : (isExpressiveStyle ? 42 : 52));

    let bestCand = sorted[0], bestUtil = -1e9;
    let foundAnyVerified = false;
    for (const c of pool) {
        const sc = scoreFocusCandidate(c.uci, b64, side, ply, focus, geom, state.oppLastTo);
        // Guard non-sacrificial personalities against hanging major material for nothing.
        if (!isSacStyle && sc.destLoss >= 3 && c.uci !== sorted[0].uci && !evalMap) continue;
        const ev = evalMap ? evalMap.get(c.uci) : null;
        if (ev) {
            if (ev.type === "mate" && ev.rawVal < 0) continue;
            if (isHyper && baseEval) {
                if (baseEval.type === "mate" && baseEval.rawVal > 0) {
                    if (!((ev.type === "mate" && ev.rawVal > 0) || ev.cpMover >= 450)) continue;
                } else if (baseEval.cpMover >= 220) {
                    if (ev.cpMover < 180) continue;
                } else if (baseEval.cpMover >= 70) {
                    if (ev.cpMover < 45) continue;
                } else if (ev.cpMover < -80 || (baseEval.cpMover - ev.cpMover) > 140) {
                    continue;
                }
            }
            foundAnyVerified = true;
        } else if (isHyper && typeof c.wdl?.win === "number" && baseWin !== null && !evalMap) {
            const cWinPct = (c.wdl.win + 0.5 * (c.wdl.draw || 0)) * 100;
            if (baseWin >= 70 && cWinPct < 65) continue;
            if (baseWin >= 55 && cWinPct < 52) continue;
            if (baseWin - cWinPct > 14) continue;
        } else if (!isHyper && !evalMap && typeof c.wdl?.win === "number" && baseWin !== null && c.uci !== sorted[0].uci) {
            const cWinPct = (c.wdl.win + 0.5 * (c.wdl.draw || 0)) * 100;
            if (baseWin - cWinPct > (isSacStyle ? 11 : 8)) continue;
        }
        const probScore = Math.log(Math.max(0.002, c.probability || 0.002)) * (probWeight * 0.24) + (c.probability || 0) * probWeight;
        let util = sc.fScore + probScore;
        if (sc.feat.repCount >= 2) util -= 500;
        if (ev && isHyper && baseEval && baseEval.type !== "mate") {
            util -= Math.max(0, baseEval.cpMover - ev.cpMover) * 0.06;
        }
        if (util > bestUtil) { bestUtil = util; bestCand = c; }
    }
    if (evalMap && isHyper && !foundAnyVerified) return sorted[0];
    return bestCand;
}

const MultiBest = {
    cands: [],
    fen: "",
    interval: null,
    queueCandidates: (cands, fen) => {
        if (!fen || !Array.isArray(cands) || !cands.length) return;
        for (const c of cands) {
            if (!c?.move) continue;
            if (!c._sim || c._simParent !== fen) {
                c._sim = simulateUciFen(fen, c.move);
                c._simParent = fen;
            }
            if (c._sim?.isCheckmate && c._sim.fen && !state.gradeSnapshots[c._sim.fen]) {
                const oppSide = (c._sim.fen.split(" ")[1] || "w");
                recordGradeSnapshot(c._sim.fen, {
                    bestMove: null,
                    winMover: 0.0,
                    evalWhite: oppSide === "w" ? "-999.00" : "999.00",
                    mate: 0,
                    isCheckmate: true,
                    hasAltMove: false,
                    depth: getTargetGradeDepth()
                });
            }
        }
        if (isPuzzlePage()) return;
        const badgeMode = settings.multiBestBadgeMode || "both";
        const wantGrader = settings.moveGrading || (settings.showMultiBest && badgeMode !== "rank" && isMaiaLocalActive());

        if (!wantGrader || isSilentOn()) return;
        if (!state.gradeSnapshots[fen]) enqueueGraderFen(fen, false);
        const nextJobs = [];
        for (const c of cands) {
            const nf = c._sim?.fen;
            if (nf && !c._sim.isCheckmate && !state.gradeSnapshots[nf]) {
                nextJobs.push({ parentFen: fen, fen: nf });
            }
        }
        state.graderCandQueue = nextJobs;
        if (!state.graderEngine && !state.graderLoading) initGraderEngine();
        pumpGraderQueue();
    },
    update: (cands, fen) => {
        MultiBest.cands = Array.isArray(cands) ? cands.slice(0, getMultiBestCount()) : [];
        MultiBest.fen = fen || "";
        MultiBest._resolvedCache = null;
        if (!settings.showMultiBest || isSilentOn() || isStreamerHideOverlays() || !MultiBest.cands.length) {
            MultiBest.clear();
            return;
        }
        MultiBest.queueCandidates(MultiBest.cands, MultiBest.fen);
        MultiBest.draw();
        if (!MultiBest.interval) MultiBest.interval = setInterval(MultiBest.draw, 280);
    },
    clear: () => {
        if (MultiBest.interval) { clearInterval(MultiBest.interval); MultiBest.interval = null; }
        MultiBest.cands = [];
        MultiBest._resolvedCache = null;
        MultiBest._firstEl = null;
        state.graderCandQueue = [];
        document.querySelectorAll(".board-multibest-el").forEach(el => el.remove());
    },
    draw: () => {
        if (!settings.showMultiBest || isSilentOn() || isStreamerHideOverlays() || !MultiBest.cands.length) { MultiBest.clear(); return; }
        if (!state.board || !state.board.isConnected) state.board = document.querySelector(CONFIG.BOARD_SEL);
        if (!state.board) return;

        const curFlip = String(isBoardFlipped(state.board));
        const side = (MultiBest.fen.split(" ")[1] || "w");

        const badgeMode = settings.multiBestBadgeMode || "both";
        const limit = getMultiBestCount();
        const snapSig = `${MultiBest.fen}|${badgeMode}|${limit}|${state._gradeSnapRev || 0}|${Object.keys(state.gradeSnapshots || {}).length}|${MultiBest.cands.map(c => c?.move || "").join(",")}`;
        let resolved;
        if (MultiBest._resolvedCache && MultiBest._resolvedCache.key === snapSig) {
            resolved = MultiBest._resolvedCache.resolved;
        } else {
            resolved = [];
            for (let idx = 0; idx < Math.min(MultiBest.cands.length, limit); idx++) {
                const c = MultiBest.cands[idx];
                if (!c?.move || c.move.length < 4) continue;
                const meta = (badgeMode === "rank") ? null : gradeForCandidate(c, MultiBest.cands, side, MultiBest.fen);
                const rankNum = (typeof c.rank === "number" ? c.rank : idx) + 1;
                resolved.push({ c, meta, rankNum });
            }
            MultiBest._resolvedCache = { key: snapSig, resolved };
        }

        if (!resolved.length) {
            document.querySelectorAll(".board-multibest-el").forEach(el => el.remove());
            return;
        }

        const sig = resolved.map(r => `${r.c.move}:${r.rankNum}:${r.meta ? r.meta.code : "rank"}`).join(",") + "|" + curFlip + "|" + badgeMode;

        const cachedEl = MultiBest._firstEl;
        if (cachedEl && cachedEl.isConnected && cachedEl.parentNode === state.board && cachedEl.dataset.sig === sig) return;
        MultiBest._firstEl = null;
        document.querySelectorAll(".board-multibest-el").forEach(el => el.remove());


        const isFlipped = isBoardFlipped(state.board);
        const getCoords = (sq) => {
            const file = sq.charCodeAt(0) - 97, rank = parseInt(sq[1], 10) - 1;
            return isFlipped ? { x: (7 - file) * 12.5 + 6.25, y: rank * 12.5 + 6.25 } : { x: file * 12.5 + 6.25, y: (7 - rank) * 12.5 + 6.25 };
        };

        const sqCounts = {};
        const sqPx = Math.max(36, (state.board.clientWidth || 560) / 8);
        const ns = "http://www.w3.org/2000/svg";

        for (let i = resolved.length - 1; i >= 0; i--) {
            const { c, meta, rankNum } = resolved[i];
            const from = c.move.slice(0, 2), to = c.move.slice(2, 4);
            const arrowColor = (badgeMode === "rank") ? "#388bfd" : (meta?.color || (rankNum === 1 ? "#81b64c" : "#58a6ff"));

            const opacity = Math.min(1, Math.max(0.25, (settings.arrowOpacity ?? 0.85) * Math.max(0.58, 1 - (rankNum - 1) * 0.10)));
            const scale = ((settings.arrowWidth || 15) / 15) * (rankNum === 1 ? 1 : Math.max(0.74, 0.88 - (rankNum - 2) * 0.04));

            const start = getCoords(from), end = getCoords(to);
            const df = Math.abs(to.charCodeAt(0) - from.charCodeAt(0));
            const dr = Math.abs(parseInt(to[1], 10) - parseInt(from[1], 10));
            const isKnight = (df === 1 && dr === 2) || (df === 2 && dr === 1);

            const headLen = 3.6 + 1.6 * (scale - 1), headWidth = 3.1 + 1.9 * (scale - 1), lineWidth = 1.65 * Math.pow(scale, 0.95);
            let elbow = start;
            if (isKnight) {
                elbow = (Math.abs(end.x - start.x) > Math.abs(end.y - start.y))
                    ? { x: end.x, y: start.y }
                    : { x: start.x, y: end.y };
            }
            const segDx = end.x - elbow.x, segDy = end.y - elbow.y;
            const segLen = Math.hypot(segDx, segDy) || 1;
            const ux = segDx / segLen, uy = segDy / segLen;
            const endLineX = end.x - ux * headLen, endLineY = end.y - uy * headLen;
            const px = -uy, py = ux;

            const svg = document.createElementNS(ns, "svg");
            svg.setAttribute("class", "board-multibest-el");
            svg.dataset.sig = sig;
            svg.style.cssText = `position:absolute; top:0; left:0; width:100%; height:100%; pointer-events:none; z-index:${180 + (resolved.length - i)}; filter:drop-shadow(0 0.6px 1.5px rgba(0,0,0,0.72));`;
            svg.setAttribute("viewBox", "0 0 100 100");

            const dStr = buildArrowPathD(start, elbow, endLineX, endLineY, isKnight);
            const headPts = `${end.x},${end.y} ${endLineX + px * (headWidth / 2)},${endLineY + py * (headWidth / 2)} ${endLineX - px * (headWidth / 2)},${endLineY - py * (headWidth / 2)}`;

            const grp = document.createElementNS(ns, "g");
            grp.setAttribute("opacity", opacity);

            const cap = document.createElementNS(ns, "circle");
            cap.setAttribute("cx", start.x);
            cap.setAttribute("cy", start.y);
            cap.setAttribute("r", lineWidth / 2);
            cap.setAttribute("fill", arrowColor);

            const path = document.createElementNS(ns, "path");
            path.setAttribute("d", dStr);
            path.setAttribute("fill", "none");
            path.setAttribute("stroke", arrowColor);
            path.setAttribute("stroke-width", lineWidth);
            path.setAttribute("stroke-linecap", "butt");
            path.setAttribute("stroke-linejoin", "round");

            const poly = document.createElementNS(ns, "polygon");
            poly.setAttribute("points", headPts);
            poly.setAttribute("fill", arrowColor);

            grp.appendChild(cap);
            grp.appendChild(path);
            grp.appendChild(poly);
            svg.appendChild(grp);
            state.board.appendChild(svg);

            const mid = isKnight
                ? { x: start.x + (elbow.x - start.x) * 0.75, y: start.y + (elbow.y - start.y) * 0.75 }
                : { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
            const midKey = `${Math.round(mid.x)}_${Math.round(mid.y)}`;
            const offsetIdx = sqCounts[midKey] || 0;
            sqCounts[midKey] = offsetIdx + 1;
            const shiftX = offsetIdx ? ((offsetIdx % 2 === 1 ? 1 : -1) * Math.ceil(offsetIdx / 2) * 85) : 0;

            const badgeWrap = document.createElement("div");
            badgeWrap.className = "board-multibest-el";
            badgeWrap.dataset.sig = sig;
            badgeWrap.style.cssText = `position:absolute; pointer-events:none !important; z-index:${240 + (resolved.length - i)} !important; left:${mid.x}%; top:${mid.y}%; width:4.25%; height:4.25%; min-width:18px; min-height:18px; transform:translate(calc(-50% + ${shiftX}%), -50%); display:flex; align-items:center; justify-content:center; box-sizing:border-box;`;
            const isTopEnginePick = (rankNum === 1);
            if (badgeMode === "rank") {
                const rankOnlyPill = document.createElement("div");
                const rankFontPx = Math.max(10, Math.round(sqPx * 0.17));
                rankOnlyPill.textContent = `#${rankNum}`;
                rankOnlyPill.style.cssText = `min-width:100%; height:100%; padding:0 5px; border-radius:999px; background:${isTopEnginePick ? "#1f6feb" : "#0d1117"}; color:#fff; font-weight:900; font-size:${rankFontPx}px; line-height:1; display:flex; align-items:center; justify-content:center; box-shadow:0 2px 6px rgba(0,0,0,0.6); border:1.5px solid #fff; font-family:ui-monospace,SFMono-Regular,Menlo,monospace;`;
                badgeWrap.appendChild(rankOnlyPill);
            } else {
                const pill = document.createElement("div");
                const fontPx = Math.max(10, Math.round(sqPx * 0.17));
                pill.innerHTML = gradeBadgeInnerHtml(meta, Math.max(10, Math.round(sqPx * 0.19)));
                pill.style.cssText = `width:100%; height:100%; border-radius:50%; background:${meta.color}; color:#fff; font-weight:900; font-size:${fontPx}px; letter-spacing:-0.04em; line-height:1; display:flex; align-items:center; justify-content:center; box-shadow:0 2px 6px rgba(0,0,0,0.55); border:1.5px solid #fff; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;`;
                badgeWrap.appendChild(pill);

                if (badgeMode === "both") {
                    const rankTag = document.createElement("div");
                    const tagFontPx = Math.max(8, Math.round(sqPx * 0.13));
                    rankTag.textContent = `#${rankNum}`;
                    rankTag.style.cssText = `position:absolute; bottom:-3px; right:-5px; padding:0 3px; height:${Math.max(12, tagFontPx + 3)}px; border-radius:6px; background:${isTopEnginePick ? "#1f6feb" : "#0d1117"}; color:#fff; font-weight:800; font-size:${tagFontPx}px; line-height:1; display:flex; align-items:center; justify-content:center; border:1px solid #fff; box-shadow:0 1px 4px rgba(0,0,0,0.65); font-family:ui-monospace,SFMono-Regular,Menlo,monospace;`;
                    badgeWrap.appendChild(rankTag);
                }
            }

            state.board.appendChild(badgeWrap);
            if (!MultiBest._firstEl) MultiBest._firstEl = badgeWrap;
        }
    }
};

Object.assign(exports, {
    PV,
    buildArrowPathD,
    drawPVArrow,
    drawOutline,
    drawArrow,
    resetGradeTally,
    recordGradeInTally,
    getTallyAccText,
    gradeForCandidate,
    getMultiBestCount,
    buildCandidatesFromMultiPV,
    scoreFocusCandidate,
    pickFocusMove,
    pickMaiaFocusMove,
    MultiBest
});
