const { state, settings } = require("../core/state.js");
const { hexToRgb } = require("../core/colors.js");
const { isPuzzlePage, isHumanModeActive, isSilentOn, isPvArrowsOn, getMainBoardEl, isCcPartnerBoardEl, getActiveGame, isBoardFlipped } = require("../core/config.js");
const { isAttackedBy, fenToBoard64 } = require("../chess/board-fen.js");
const { findCcBughouseHandPieceEl } = require("../chess/cc-variants-adapter.js");
const { isStreamerHideOverlays } = require("../features/cosmetics-streamer.js");
const { OpeningBook } = require("../chess/openings-book.js");
const { getTargetGradeDepth, GRADE_META, isBlunderGuardActive, isGradeGuarded, getGuardedActiveGradeCodes, hasGuardedGrades, gradeBadgeInnerHtml, isMaiaLocalActive } = require("./grade-promo-visuals.js");
const evalToWinPct = (...args) => require("../engines/grader.js").evalToWinPct(...args);
const initGraderEngine = (...args) => require("../engines/grader.js").initGraderEngine(...args);
const pumpGraderQueue = (...args) => require("../engines/grader.js").pumpGraderQueue(...args);
const enqueueGraderFen = (...args) => require("../engines/grader.js").enqueueGraderFen(...args);
const seeCapture = (...args) => require("../engines/grader.js").seeCapture(...args);
const recordGradeSnapshot = (...args) => require("../engines/grader.js").recordGradeSnapshot(...args);
const allowsMateIn1 = (...args) => require("../engines/grader.js").allowsMateIn1(...args);
const simulateUciFen = (...args) => require("../engines/grader.js").simulateUciFen(...args);
const classifyMoveGrade = (...args) => require("../engines/grader.js").classifyMoveGrade(...args);
const predictMoveGrade = (...args) => require("../engines/grader.js").predictMoveGrade(...args);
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
        if (!isPvArrowsOn() || isSilentOn() || isStreamerHideOverlays()) { PV.clear(); return; }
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
        if (!state.board || !state.board.isConnected || isCcPartnerBoardEl(state.board)) state.board = getMainBoardEl();
        if (!state.board) return;
        if (!isPvArrowsOn() || isSilentOn() || isStreamerHideOverlays() || !PV.lastMoves.length) { PV.clear(); return; }
        if (isBlunderGuardActive() && hasGuardedGrades()) {
            const pvFen = state.lastSentFEN || state.lastSeenFEN;
            const pred = pvFen ? predictMoveGrade(PV.lastMoves[0], pvFen) : null;
            if (pred?.meta && isGradeGuarded(pred.meta.code)) {
                PV.clear();
                return;
            }
        }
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


function getBoardOverlayBoxCss(boardEl) {
    if (boardEl?.classList?.contains?.("TheBoard-layers")) {
        const sqEl = boardEl.querySelector?.(".TheBoard-squares");
        const br = boardEl.getBoundingClientRect?.();
        const sr = sqEl?.getBoundingClientRect?.();
        if (br && sr && br.width > 0 && br.height > 0 && sr.width >= 64 && sr.height >= 64) {
            const left = Math.round(sr.left - br.left);
            const top = Math.round(sr.top - br.top);
            const width = Math.round(sr.width);
            const height = Math.round(sr.height);
            if (Math.abs(left) > 1 || Math.abs(top) > 1 || Math.abs(width - br.width) > 2 || Math.abs(height - br.height) > 2) {
                return `top:${top}px; left:${left}px; width:${width}px; height:${height}px;`;
            }
        }
    }
    return "top:0; left:0; width:100%; height:100%;";
}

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

function drawDropOverlay(move, id, color, clsName, opacity = 0.85, labelText = "", zIndex = 200, visKey = "", plyOffset = 0) {
    const boardEl = (state.board?.isConnected && !isCcPartnerBoardEl(state.board)) ? state.board : getMainBoardEl();
    if (!boardEl || !move || !move.includes("@") || move.length < 4) return false;
    state.board = boardEl;
    const isFlipped = isBoardFlipped(boardEl);
    const pieceLow = move[0].toLowerCase();
    const to = move.substring(2, 4).toLowerCase();
    const file = to.charCodeAt(0) - 97, rank = parseInt(to[1], 10) - 1;
    if (file < 0 || file > 7 || Number.isNaN(rank) || rank < 0 || rank > 7) return true;
    const col = isFlipped ? (7 - file) : file;
    const row = isFlipped ? rank : (7 - rank);
    const sqLayer = boardEl?.classList?.contains?.("TheBoard-layers") ? boardEl.querySelector?.(".TheBoard-squares") : null;
    const br = typeof boardEl.getBoundingClientRect === "function" ? boardEl.getBoundingClientRect() : null;
    const sr = sqLayer ? sqLayer.getBoundingClientRect?.() : null;
    const posCss = (br && sr && sr.width >= 64 && sr.height >= 64 && (Math.abs(sr.left - br.left) > 1 || Math.abs(sr.top - br.top) > 1 || Math.abs(sr.width - br.width) > 2 || Math.abs(sr.height - br.height) > 2))
        ? `left:${Math.round((sr.left - br.left) + (col * sr.width) / 8)}px; top:${Math.round((sr.top - br.top) + (row * sr.height) / 8)}px; width:${Math.round(sr.width / 8)}px; height:${Math.round(sr.height / 8)}px;`
        : `left:${col * 12.5}%; top:${row * 12.5}%; width:12.5%; height:12.5%;`;

    let handEl = null;
    const activeFen = state.lastSentFEN || state.lastSeenFEN || "";
    const baseIsBlack = (activeFen.split(" ")[1] || "w") === "b";
    const dropIsBlack = (plyOffset % 2 === 0) ? baseIsBlack : !baseIsBlack;
    if (/^[pnbrq]$/.test(pieceLow)) {
        handEl = findCcBughouseHandPieceEl(pieceLow, dropIsBlack, boardEl);
    }
    const hr = (handEl && typeof handEl.getBoundingClientRect === "function") ? handEl.getBoundingClientRect() : null;
    const hasHandArrow = Boolean(br && br.width > 0 && br.height > 0 && hr && hr.width > 0 && hr.height > 0);
    if (hasHandArrow) {
        try {
            if (typeof getComputedStyle === "function" && getComputedStyle(boardEl).overflow === "hidden") {
                boardEl.style.overflow = "visible";
            }
        } catch (_) {}
        const start = {
            x: ((hr.left + hr.width / 2) - br.left) / br.width * 100,
            y: ((hr.top + hr.height / 2) - br.top) / br.height * 100
        };
        const end = { x: col * 12.5 + 6.25, y: row * 12.5 + 6.25 };
        const dx = end.x - start.x, dy = end.y - start.y;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len, uy = dy / len;
        const px = -uy, py = ux;
        const scale = (settings.arrowWidth || 15) / 15;
        const headLen = 3.8 + 1.7 * (scale - 1);
        const headWidth = 3.2 + 2.0 * (scale - 1);
        const lineWidth = 1.65 * Math.pow(scale, 0.95);
        const endLineX = end.x - ux * headLen;
        const endLineY = end.y - uy * headLen;
        const ns = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(ns, "svg");
        svg.setAttribute("class", `${clsName} ${id}`.trim());
        svg.dataset.move = move;
        svg.dataset.flip = String(isFlipped);
        if (visKey) svg.dataset.visKey = visKey;
        svg.style.cssText = `position:absolute; top:0; left:0; width:100%; height:100%; overflow:visible !important; pointer-events:none; z-index:${Math.max(zIndex, 320)}; opacity:1;`;
        svg.setAttribute("viewBox", "0 0 100 100");
        const grp = document.createElementNS(ns, "g");
        grp.setAttribute("opacity", opacity);
        const casing = document.createElementNS(ns, "line");
        casing.setAttribute("x1", start.x); casing.setAttribute("y1", start.y);
        casing.setAttribute("x2", endLineX); casing.setAttribute("y2", endLineY);
        casing.setAttribute("stroke", "rgba(0,0,0,0.62)");
        casing.setAttribute("stroke-width", lineWidth + 0.9);
        casing.setAttribute("stroke-linecap", "round");
        const cap = document.createElementNS(ns, "circle");
        cap.setAttribute("cx", start.x); cap.setAttribute("cy", start.y);
        cap.setAttribute("r", Math.max(1.5, lineWidth * 1.0));
        cap.setAttribute("fill", color);
        cap.setAttribute("stroke", "#ffffff");
        cap.setAttribute("stroke-width", "0.45");
        const line = document.createElementNS(ns, "line");
        line.setAttribute("x1", start.x); line.setAttribute("y1", start.y);
        line.setAttribute("x2", endLineX); line.setAttribute("y2", endLineY);
        line.setAttribute("stroke", color);
        line.setAttribute("stroke-width", lineWidth);
        line.setAttribute("stroke-linecap", "round");
        const poly = document.createElementNS(ns, "polygon");
        poly.setAttribute("points", `${end.x},${end.y} ${endLineX + px * (headWidth / 2)},${endLineY + py * (headWidth / 2)} ${endLineX - px * (headWidth / 2)},${endLineY - py * (headWidth / 2)}`);
        poly.setAttribute("fill", color);
        poly.setAttribute("stroke", "rgba(0,0,0,0.5)");
        poly.setAttribute("stroke-width", "0.35");
        grp.appendChild(casing); grp.appendChild(cap); grp.appendChild(line); grp.appendChild(poly);
        svg.appendChild(grp);
        boardEl.appendChild(svg);
    }

    const box = document.createElement("div");
    box.className = `${clsName} ${id}`.trim();
    box.dataset.move = move;
    box.dataset.flip = String(isFlipped);
    if (visKey) box.dataset.visKey = visKey;
    box.style.cssText = `position:absolute; display:flex !important; align-items:${hasHandArrow ? "flex-start" : "center"}; justify-content:${hasHandArrow ? "flex-end" : "center"}; ${posCss} pointer-events:none !important; z-index:${zIndex}; box-sizing:border-box; border:${hasHandArrow ? "2px dashed" : "3px solid"} ${color}; border-radius:6px; background:transparent; opacity:${opacity};`;
    const badge = document.createElement("div");
    badge.textContent = labelText || `${move[0].toUpperCase()}@`;
    badge.style.cssText = `padding:${hasHandArrow ? "1px 4px" : "2px 5px"}; border-radius:6px; background:${color}; color:#0d1117; font-weight:900; font-size:${hasHandArrow ? "10px" : "11px"}; line-height:1; border:1.5px solid #fff; box-shadow:0 1px 4px rgba(0,0,0,0.65); font-family:ui-monospace,SFMono-Regular,Menlo,monospace;${hasHandArrow ? " margin:2px;" : ""}`;
    box.appendChild(badge);
    boardEl.appendChild(box);
    return true;
}

function drawPVArrow(move, id, color, index) {
    state.board = getMainBoardEl();
    if (!state.board) return;
    if (move.includes("@")) {
        drawDropOverlay(move, id, color, "board-pv-arrow pv-arrow", Math.min(1, Math.max(0.35, (settings.arrowOpacity ?? 0.85) * 0.9)), settings.pvShowNumbers ? `${index}:${move[0].toUpperCase()}@` : `${move[0].toUpperCase()}@`, 900, "", Math.max(0, (index || 1) - 1));
        return;
    }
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
    svg.style.cssText = `position:absolute; ${getBoardOverlayBoxCss(state.board)} pointer-events:none; z-index:900; filter:drop-shadow(0 0.5px 1.2px rgba(0,0,0,0.7));`;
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
    state.board = getMainBoardEl();
    if (!state.board || !move || move.length < 4) return;
    const isFlipped = isBoardFlipped(state.board);
    const color = settings.highlightColor || "#58a6ff";
    const op = settings.arrowOpacity ?? 0.85;
    const wPx = Math.min(6, Math.max(1, parseFloat(settings.outlineWidth) || 2));
    const sqs = move.includes("@") ? [move.slice(2, 4)] : [move.slice(0, 2), move.slice(2, 4)];
    const sqLayer = state.board?.classList?.contains?.("TheBoard-layers") ? state.board.querySelector?.(".TheBoard-squares") : null;
    const br = sqLayer ? state.board.getBoundingClientRect?.() : null;
    const sr = sqLayer ? sqLayer.getBoundingClientRect?.() : null;
    const hasCustomBox = Boolean(br && sr && sr.width >= 64 && sr.height >= 64 && (Math.abs(sr.left - br.left) > 1 || Math.abs(sr.top - br.top) > 1 || Math.abs(sr.width - br.width) > 2 || Math.abs(sr.height - br.height) > 2));
    for (const sq of sqs) {
        const file = sq.charCodeAt(0) - 97, rank = parseInt(sq[1], 10) - 1;
        const col = isFlipped ? (7 - file) : file;
        const row = isFlipped ? rank : (7 - rank);
        const posCss = hasCustomBox
            ? `left:${Math.round((sr.left - br.left) + (col * sr.width) / 8)}px; top:${Math.round((sr.top - br.top) + (row * sr.height) / 8)}px; width:${Math.round(sr.width / 8)}px; height:${Math.round(sr.height / 8)}px;`
            : `left:${col * 12.5}%; top:${row * 12.5}%; width:12.5%; height:12.5%;`;
        const box = document.createElement("div");
        box.className = `board-highlight ${id}`;
        box.dataset.sq = sq;
        box.dataset.flip = String(isFlipped);
        box.dataset.visKey = visKey || `${isFlipped}|outline|${color}|${wPx}|${op}`;
        box.style.cssText = `position:absolute; display:block !important; ${posCss} transform:none !important; pointer-events:none !important; z-index:200; box-sizing:border-box; border:${wPx}px solid ${color}; border-radius:2px; background:transparent; opacity:${op}; box-shadow:none;`;
        state.board.appendChild(box);
    }
}

function drawArrow(move, id, visKey = "") {
    state.board = getMainBoardEl();
    if (!state.board) return;
    const color = settings.highlightColor, opacity = settings.arrowOpacity ?? 0.85, width = settings.arrowWidth || 15;
    if (move.includes("@")) {
        drawDropOverlay(move, id, color, "board-highlight", opacity, `${move[0].toUpperCase()}@`, 200, visKey || `${isBoardFlipped(state.board)}|arrow|${color}|${settings.outlineWidth || 2}|${opacity}`, 0);
        return;
    }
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
    svg.style.cssText = `position:absolute; ${getBoardOverlayBoxCss(state.board)} pointer-events:none; z-index:200; opacity:1; filter:drop-shadow(0 0.7px 1.6px rgba(0,0,0,0.75));`;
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

    const evalList = list.some(item => item && !item.evalPending) ? list.filter(item => item && !item.evalPending) : list;
    let bestEvalCand = evalList[0] || list[0];
    let bestCandWin = -1;
    let secondCandWin = -1;
    for (const item of evalList) {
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
    const poolCap = (isBlunderGuardActive() && hasGuardedGrades()) ? Math.max(limit + 8, 12) : limit;
    const pvKeys = Object.keys(mpv || {})
        .map((k) => parseInt(k, 10))
        .filter((n) => Number.isFinite(n) && n > 0)
        .sort((a, b) => a - b);
    const raw = pvKeys.map((i) => mpv[i]).filter((p) => p && p.move);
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
        if (byMove.length >= poolCap) break;
        if (!seen.has(p.move)) {
            seen.add(p.move);
            byMove.push(p);
        }
    }
    return byMove.slice(0, poolCap).map((p, idx) => ({
        move: p.move,
        evalWhite: p.type === "mate" ? null : (p.whiteVal / 100),
        mate: p.type === "mate" ? p.whiteVal : null,
        cpMover: p.cpMover,
        rank: idx,
        side,
        evalPending: Boolean(p.evalPending)
    }));
}



const FOCUS_MODES_VERIFY_MAIA = new Set(["hyper_brilliant", "brilliant", "tal", "gambit", "traps"]);

function pvEntryToWinPct(entry, side) {
    if (!entry) return 50;
    if (entry.type === "mate") {
        const m = Number(entry.rawVal);
        if (Number.isFinite(m) && m !== 0) return m > 0 ? 99.9 : 0.1;
    }
    const cp = Number(entry.cpMover);
    if (!Number.isFinite(cp)) return 50;
    const whiteCp = side === "b" ? -cp : cp;
    return evalToWinPct(whiteCp / 100, null, side);
}

function getFocusBudgets(focus, cpMover = 0) {
    // Win-percentage budgets prevent compounding blunders and stop +10 -> +1.8 throws.
    switch (focus) {
        case "brilliant":
            return { baseMaxWinLoss: 1.2, motifMaxWinLoss: 2.0, lossWeight: 9.0, requiresSac: true };
        case "hyper_brilliant":
            return { baseMaxWinLoss: 2.0, motifMaxWinLoss: 4.0, lossWeight: 5.5, requiresSac: false };
        case "tal":
            return { baseMaxWinLoss: 2.2, motifMaxWinLoss: 4.0, lossWeight: 6.5, requiresSac: false };
        case "gambit":
            return { baseMaxWinLoss: 2.2, motifMaxWinLoss: 4.5, lossWeight: 6.5, requiresSac: false };
        case "traps":
            return { baseMaxWinLoss: 2.0, motifMaxWinLoss: 3.5, lossWeight: 7.5, requiresSac: false };
        case "aggressive":
            return { baseMaxWinLoss: 2.2, motifMaxWinLoss: 3.2, lossWeight: 7.5, requiresSac: false };
        case "initiative":
            return { baseMaxWinLoss: 1.8, motifMaxWinLoss: 2.8, lossWeight: 8.5, requiresSac: false };
        case "safety":
            return { baseMaxWinLoss: 1.8, motifMaxWinLoss: 2.5, lossWeight: 8.5, requiresSac: false };
        case "conversion":
            return { baseMaxWinLoss: 1.6, motifMaxWinLoss: 2.2, lossWeight: 9.5, requiresSac: false };
        case "custom": {
            const tolCp = Math.min(100, Math.max(10, Number(settings.focusTolerance) || 35));
            const tolWin = Math.min(6.0, Math.max(1.0, (tolCp / 100) * 5.2));
            return { baseMaxWinLoss: tolWin, motifMaxWinLoss: Math.min(6.5, tolWin * 1.15), lossWeight: 7.0, requiresSac: false };
        }
        default:
            return { baseMaxWinLoss: cpMover <= -150 ? 2.5 : 0.8, motifMaxWinLoss: 1.5, lossWeight: 10.0, requiresSac: false };
    }
}

function scoreFocusCandidate(uci, b64, side, ply, focus, geom, oppLastTo = null, moverCp = 0) {
    const pValMap = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
    const isWhite = (side === "w");
    const kChar = isWhite ? "K" : "k";
    const ekChar = isWhite ? "k" : "K";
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

    const kingExposure = (board, targetKCh, enemyW) => {
        const kIdx = board.indexOf(targetKCh);
        if (kIdx < 0) return 0;
        const kr = Math.floor(kIdx / 8), kf = kIdx % 8;
        let exp = 0;
        for (let dr = -1; dr <= 1; dr++) for (let df = -1; df <= 1; df++) {
            const rr = kr + dr, f2 = kf + df;
            if (rr >= 0 && rr <= 7 && f2 >= 0 && f2 <= 7 && isAttackedBy(board, rr * 8 + f2, enemyW)) exp++;
        }
        return exp;
    };

    const nonPawnMat = (() => {
        let m = 0;
        for (let i = 0; i < 64; i++) {
            const c = b64[i].toLowerCase();
            if (c === "q") m += 4;
            else if (c === "r") m += 2;
            else if (c === "b" || c === "n") m += 1;
        }
        return m;
    })();
    const matPhase = 1 - Math.min(24, nonPawnMat) / 24;
    const isEndgame = matPhase >= 0.65;
    const isOpening = ply <= 16 && !isEndgame;
    const isCastling = (feat.piece === "k" && Math.abs(tf - ff) === 2);
    const isForward = isWhite ? (tr < fr) : (tr > fr);
    const movedPieceVal = pValMap[feat.piece] || 0;
    const capVal = feat.capVal || 0;
    const seeDestRisk = (feat.piece !== "k" && !feat.isQueenTrade) ? seeCapture(next, ti, !isWhite) : 0;
    const netCaptureGain = feat.isCapture ? (capVal - seeDestRisk) : 0;
    const isWinningFreeMaterial = Boolean(feat.isCapture && capVal >= 3 && netCaptureGain >= 2);
    const escapesAttack = Boolean(
        feat.piece !== "k" &&
        seeCapture(b64, fi, !isWhite) >= 2 &&
        seeDestRisk === 0
    );

    const oppKingExpBefore = geom?.oppKingExposed ?? kingExposure(b64, ekChar, isWhite);
    const myKingExpBefore = geom?.myKingExposed ?? kingExposure(b64, kChar, !isWhite);
    const oppKingExpAfter = kingExposure(next, ekChar, isWhite);
    const myKingExpAfter = kingExposure(next, kChar, !isWhite);
    const oppKingExpDelta = oppKingExpAfter - oppKingExpBefore;
    const myKingExpDelta = myKingExpBefore - myKingExpAfter;

    // Threats created by the moved piece (forks / double attacks / attacking undefended or higher-value pieces).
    let newThreatsVal = 0, newThreatsCount = 0;
    const atkSqs = getAttackedSquares(next, ti);
    for (const sq of atkSqs) {
        const idx = (8 - parseInt(sq[1], 10)) * 8 + (sq.charCodeAt(0) - 97);
        const targetCh = next[idx];
        if (targetCh === ".") continue;
        const isEnemy = isWhite ? (targetCh === targetCh.toLowerCase()) : (targetCh === targetCh.toUpperCase());
        if (!isEnemy) continue;
        const tLow = targetCh.toLowerCase();
        const tv = pValMap[tLow] || 0;
        if (tLow === "k" || tv > movedPieceVal || (tv >= 1 && !isAttackedBy(next, idx, !isWhite))) {
            newThreatsVal = Math.max(newThreatsVal, tLow === "k" ? 10 : tv);
            newThreatsCount++;
        }
    }

    // Lightweight pin/skewer detector originating from the piece that just moved.
    let createsPin = false;
    let createsAbsPin = false;
    const movedLow = next[ti].toLowerCase();
    if (movedLow === "b" || movedLow === "r" || movedLow === "q") {
        const pDirs = [];
        if (movedLow === "b" || movedLow === "q") pDirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
        if (movedLow === "r" || movedLow === "q") pDirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
        for (const [dr, df] of pDirs) {
            let rr = tr + dr, ff2 = tf + df;
            let firstEnemy = null;
            while (rr >= 0 && rr < 8 && ff2 >= 0 && ff2 < 8) {
                const c = next[rr * 8 + ff2];
                if (c !== ".") {
                    const isE = isWhite ? (c === c.toLowerCase()) : (c === c.toUpperCase());
                    if (!isE) break;
                    if (!firstEnemy) {
                        firstEnemy = c.toLowerCase();
                        if (firstEnemy === "k") break;
                    } else {
                        const backLow = c.toLowerCase();
                        if (backLow === "k") { createsPin = true; createsAbsPin = true; }
                        else if ((pValMap[backLow] || 0) > (pValMap[firstEnemy] || 0)) createsPin = true;
                        break;
                    }
                }
                rr += dr; ff2 += df;
            }
            if (createsAbsPin) break;
        }
    }

    // Passed-pawn push detection.
    let isPassedPush = false;
    if (feat.piece === "p") {
        const enemyPawn = isWhite ? "p" : "P";
        let blocked = false;
        const startR = isWhite ? 0 : tr + 1;
        const endR = isWhite ? tr - 1 : 7;
        for (let f2 = Math.max(0, tf - 1); f2 <= Math.min(7, tf + 1); f2++) {
            for (let r2 = startR; r2 <= endR; r2++) {
                if (next[r2 * 8 + f2] === enemyPawn) { blocked = true; break; }
            }
            if (blocked) break;
        }
        isPassedPush = !blocked;
    }

    // Separate non-pawn sacrifice (grader.js !! criteria) from pawn gambit sacrifice.
    const pieceSacLoss = (feat.piece !== "p" && feat.piece !== "k" && !feat.isQueenTrade)
        ? Math.max(0, seeDestRisk - capVal)
        : 0;
    const pawnSacLoss = (feat.piece === "p")
        ? Math.max(0, seeDestRisk - capVal)
        : 0;
    const destLoss = pieceSacLoss;

    let indirectSacVal = 0;
    let hangingPiecesCount = 0;
    for (let idx = 0; idx < 64; idx++) {
        if (idx === ti) continue;
        const ch = next[idx];
        if (ch === ".") continue;
        const mine = isWhite ? ch === ch.toUpperCase() : ch === ch.toLowerCase();
        if (!mine) continue;
        const pv = pValMap[ch.toLowerCase()] || 0;
        if (pv < 3) continue;
        const afterSee = seeCapture(next, idx, !isWhite);
        if (afterSee >= 2) {
            hangingPiecesCount++;
            const beforeSee = b64[idx] === ch ? seeCapture(b64, idx, !isWhite) : 0;
            if (afterSee > beforeSee) {
                indirectSacVal = Math.max(indirectSacVal, afterSee - capVal);
            }
        }
    }

    let seenWQ = false, seenBQ = false, tensionPairsAfter = 0;
    for (let idx = 0; idx < 64; idx++) {
        const c = next[idx];
        if (c === ".") continue;
        if (c === "Q") seenWQ = true;
        else if (c === "q") seenBQ = true;
        if (c.toLowerCase() === "k") continue;
        const mine = isWhite ? c === c.toUpperCase() : c === c.toLowerCase();
        if (mine ? isAttackedBy(next, idx, !isWhite) : isAttackedBy(next, idx, isWhite)) {
            tensionPairsAfter++;
        }
    }
    const hasBothQueens = seenWQ && seenBQ;
    const isRealPieceSac = Boolean(!feat.isRecapture && (pieceSacLoss >= 1 || indirectSacVal >= 2));
    const isQuietSac = Boolean(isRealPieceSac && !feat.isCapture && !feat.givesCheck);
    const isFork = newThreatsCount >= 2;
    const isSharpTactic = Boolean(isRealPieceSac || isFork || createsPin || (feat.givesCheck && feat.nearEnemyKing) || (!feat.isCapture && !feat.givesCheck && newThreatsVal >= 3));
    const isBackRankDev = isOpening && (feat.piece === "n" || feat.piece === "b") && (isWhite ? (fr === 7 && tr <= 5) : (fr === 0 && tr >= 2));
    const isCentralPawnBreak = (feat.piece === "p" && tf >= 2 && tf <= 5 && feat.isCapture) || (isOpening && feat.piece === "p" && tf >= 2 && tf <= 5 && isForward);

    // Universal chess sanity components (never invert these into self-sabotage).
    let base = 0;
    if (isWinningFreeMaterial) base += 50 + capVal * 4;
    if (escapesAttack && !isRealPieceSac) base += 18;
    if (feat.isEndgamePawnPush || (isEndgame && isPassedPush)) base += 28;
    if (isPassedPush && !isEndgame) base += 10;
    if (isBackRankDev) base += 6;
    if (feat.isWeirdRookLift) base -= 16;

    // Independent style scores: each mode rewards what actually defines that style.
    let styleScore = 0;
    if (focus === "aggressive") {
        if (feat.givesCheck) styleScore += 28;
        if (feat.nearEnemyKing) styleScore += 22;
        styleScore += Math.max(0, oppKingExpDelta) * 18;
        if (isFork) styleScore += 32;
        if (createsPin) styleScore += createsAbsPin ? 24 : 14;
        if (newThreatsVal >= 3) styleScore += 18;
        if (feat.isCapture && netCaptureGain >= 0) styleScore += 14 + capVal * 2;
        if (isForward && feat.piece !== "k") styleScore += 10;
        if (isCentralPawnBreak) styleScore += 10;
        if (hasBothQueens) styleScore += 8;
        if (feat.isRetreat && !escapesAttack) styleScore -= 14;
    } else if (focus === "tal") {
        if (isRealPieceSac) styleScore += 48 + Math.min(4, Math.max(pieceSacLoss, indirectSacVal)) * 8;
        if (isQuietSac) styleScore += 24;
        if (feat.givesCheck) styleScore += 30;
        if (feat.nearEnemyKing) styleScore += 26;
        styleScore += Math.max(0, oppKingExpDelta) * 22;
        if (isFork) styleScore += 24;
        if (createsPin) styleScore += 16;
        if (hasBothQueens) styleScore += 18;
        if (isCastling && myKingExpBefore >= 2) styleScore += 16;
        if (feat.isQueenTrade && moverCp < 180) styleScore -= 28;
        if (feat.isRetreat && !escapesAttack && !isRealPieceSac) styleScore -= 16;
        if (isOpening && pawnSacLoss >= 1) styleScore += 16;
    } else if (focus === "brilliant") {
        // Aligned strictly with grader.js isTrueBrilliant (direct/indirect non-pawn sac, non-recapture).
        if (isRealPieceSac) styleScore += 95 + Math.min(5, Math.max(pieceSacLoss, indirectSacVal)) * 10;
        if (isQuietSac) styleScore += 55;
        if (isRealPieceSac && feat.givesCheck) styleScore += 26;
        if (isRealPieceSac && feat.nearEnemyKing) styleScore += 20;
        if (createsAbsPin) styleScore += 22;
        if (isFork) styleScore += 24;
        if (!feat.isCapture && !feat.givesCheck && newThreatsVal >= 3) styleScore += 18;
        if (isOpening && feat.isQueenTrade && moverCp < 200) styleScore -= 18;
    } else if (focus === "hyper_brilliant") {
        // Maximum *sound* brilliance: rewards surgical sacs, quiet intermezzos, forks, pins & king hunts —
        // NEVER pays for blindly hanging extra pieces or refusing free material!
        if (isRealPieceSac) styleScore += 110 + Math.min(5, Math.max(pieceSacLoss, indirectSacVal)) * 12;
        if (isQuietSac) styleScore += 65;
        if (isFork) styleScore += 42;
        if (createsPin) styleScore += createsAbsPin ? 38 : 24;
        if (feat.givesCheck) styleScore += 28;
        if (feat.nearEnemyKing) styleScore += 24;
        styleScore += Math.max(0, oppKingExpDelta) * 20;
        if (!feat.isCapture && !feat.givesCheck && newThreatsVal >= 3) styleScore += 26;
        if (tensionPairsAfter > 0) styleScore += Math.min(28, tensionPairsAfter * 4);
        if (hasBothQueens && moverCp < 220) styleScore += 18;
        if (isOpening && pawnSacLoss >= 1) styleScore += 18;
        if (feat.isQueenTrade && moverCp < 180) styleScore -= 38;
        if (feat.isRetreat && !escapesAttack && !isRealPieceSac) styleScore -= 16;
        if (isCastling && myKingExpBefore >= 2) styleScore += 12;
    } else if (focus === "gambit") {
        if (isOpening) {
            if (pawnSacLoss >= 1 && !feat.isRecapture && tf >= 1 && tf <= 6) styleScore += 52;
            if (isRealPieceSac) styleScore += 42;
            if (isCentralPawnBreak) styleScore += 24;
            if (isBackRankDev) styleScore += 20;
            if (feat.givesCheck) styleScore += 22;
            if (feat.nearEnemyKing) styleScore += 16;
            if (isCastling) styleScore += 12;
        } else {
            if (isRealPieceSac) styleScore += 32;
            if (feat.givesCheck) styleScore += 22;
            if (feat.nearEnemyKing) styleScore += 18;
            styleScore += Math.max(0, oppKingExpDelta) * 16;
            if (isFork) styleScore += 20;
        }
        if (feat.isQueenTrade && moverCp < 160) styleScore -= 24;
    } else if (focus === "traps") {
        if (isFork) styleScore += 46;
        if (createsPin) styleScore += createsAbsPin ? 38 : 26;
        if (!feat.isCapture && !feat.givesCheck && newThreatsVal >= 3) styleScore += 40;
        if (newThreatsVal >= 3) styleScore += 20;
        if (isRealPieceSac && !feat.givesCheck) styleScore += 36;
        if (tensionPairsAfter > 0) styleScore += Math.min(20, tensionPairsAfter * 3);
        // Only reward early f7/f2/h5/c4 moves if they ACTUALLY attack/threaten something concrete.
        const destSq = uci.slice(2, 4);
        if (ply <= 14 && (newThreatsCount >= 1 || feat.givesCheck || createsPin) &&
            (destSq === "f7" || destSq === "f2" || destSq === "h5" || destSq === "h4" || destSq === "c4" || destSq === "c5")) {
            styleScore += 14;
        }
        if (feat.isQueenTrade && moverCp < 150) styleScore -= 22;
    } else if (focus === "initiative") {
        if (isForward && feat.piece !== "k") styleScore += 22;
        if (feat.givesCheck) styleScore += 26;
        if (isBackRankDev) styleScore += 20;
        if (newThreatsCount >= 1) styleScore += 22;
        if (isFork || createsPin) styleScore += 24;
        if (isCentralPawnBreak) styleScore += 14;
        if (feat.piece === "r" && feat.score >= 16) styleScore += 16;
        if (feat.isRetreat && !escapesAttack) styleScore -= 26;
        if (feat.isQueenTrade && moverCp < 180) styleScore -= 24;
    } else if (focus === "safety") {
        if (isCastling) styleScore += 54;
        if (myKingExpDelta > 0) styleScore += myKingExpDelta * 26;
        else if (myKingExpDelta < 0) styleScore += myKingExpDelta * 20;
        if (escapesAttack) styleScore += 36;
        if (feat.isQueenTrade && (myKingExpBefore >= 2 || moverCp >= 100)) styleScore += 32;
        if (feat.isCapture && netCaptureGain >= 0 && !isRealPieceSac) styleScore += 14;
        if (feat.isRetreat && myKingExpBefore >= 2) styleScore += 12;
        if (isBackRankDev) styleScore += 14;
        if (isRealPieceSac) styleScore -= 30;
        if (hangingPiecesCount > 0) styleScore -= Math.min(28, hangingPiecesCount * 10);
        if (feat.piece === "p" && feat.score < 0) styleScore -= 26;
    } else if (focus === "conversion") {
        const isAhead = moverCp >= 120;
        const isBehind = moverCp <= -100;
        if (isAhead) {
            if (feat.isQueenTrade) styleScore += 54;
            if (feat.isCapture && netCaptureGain >= 0 && !isRealPieceSac) styleScore += 26 + capVal * 3;
            if (isPassedPush) styleScore += 34;
            if (isEndgame && feat.isKingActiveEnd) styleScore += 24;
            if (isCastling) styleScore += 20;
            if (myKingExpDelta > 0) styleScore += myKingExpDelta * 18;
            if (isRealPieceSac) styleScore -= 28;
            if (hangingPiecesCount > 0) styleScore -= Math.min(24, hangingPiecesCount * 10);
        } else if (isBehind) {
            // When losing, avoid simplifying into dead-lost endgames; seek counterplay.
            if (feat.isQueenTrade) styleScore -= 46;
            if (feat.givesCheck) styleScore += 26;
            if (isFork || createsPin || newThreatsCount >= 1) styleScore += 24;
            if (isPassedPush) styleScore += 20;
            if (tensionPairsAfter > 0) styleScore += Math.min(18, tensionPairsAfter * 3);
        } else {
            if (feat.isCapture && netCaptureGain >= 0) styleScore += 16;
            if (isPassedPush) styleScore += 24;
            if (isEndgame && feat.isKingActiveEnd) styleScore += 20;
            if (isCastling) styleScore += 24;
            if (myKingExpDelta > 0) styleScore += myKingExpDelta * 14;
            if (isRealPieceSac) styleScore -= 14;
        }
    } else if (focus === "custom") {
        const atk = Math.max(0, Math.min(100, Number(settings.focusAttack) ?? 50)) / 50; // 0..2 (1 neutral)
        const saf = Math.max(0, Math.min(100, Number(settings.focusSafety) ?? 50)) / 50;
        const sim = Math.max(0, Math.min(100, Number(settings.focusSimplify) ?? 50)) / 50;
        const atkDelta = atk - 1;
        const safDelta = saf - 1;
        const simDelta = sim - 1;
        // Positive sliders boost their theme without inverting safety/trades into self-sabotage.
        if (atkDelta > 0) {
            if (feat.givesCheck) styleScore += atkDelta * 26;
            if (feat.nearEnemyKing) styleScore += atkDelta * 22;
            if (isRealPieceSac) styleScore += atkDelta * 36;
            if (isFork || createsPin) styleScore += atkDelta * 28;
            if (newThreatsVal >= 3) styleScore += atkDelta * 16;
            styleScore += atkDelta * Math.max(0, oppKingExpDelta) * 18;
        } else if (atkDelta < 0) {
            if (isRealPieceSac) styleScore += atkDelta * 22;
            if (feat.givesCheck && !feat.isCapture) styleScore += atkDelta * 8;
        }
        if (safDelta > 0) {
            if (isCastling) styleScore += safDelta * 44;
            if (myKingExpDelta > 0) styleScore += safDelta * myKingExpDelta * 22;
            if (escapesAttack) styleScore += safDelta * 28;
            if (feat.piece === "p" && feat.score < 0) styleScore -= safDelta * 20;
            if (hangingPiecesCount > 0) styleScore -= safDelta * Math.min(20, hangingPiecesCount * 8);
        }
        if (simDelta > 0 && moverCp > -100) {
            if (feat.isQueenTrade) styleScore += simDelta * 44;
            if (feat.isCapture && netCaptureGain >= 0) styleScore += simDelta * (18 + capVal * 2);
            if (isPassedPush) styleScore += simDelta * 22;
        } else if (simDelta < 0) {
            if (feat.isQueenTrade && moverCp < 200) styleScore += simDelta * 28;
            if (hasBothQueens) styleScore += Math.abs(simDelta) * 14;
        }
    }

    return {
        feat, next, ti, destLoss, pieceSacLoss, pawnSacLoss, indirectSacVal,
        hangingPiecesCount, tensionPairsAfter, netCaptureGain, isWinningFreeMaterial,
        isRealPieceSac, isQuietSac, isFork, createsPin, isPassedPush, isSharpTactic,
        totalSacVal: pieceSacLoss + indirectSacVal,
        fScore: base + styleScore,
        isSacOrChaos: isSharpTactic
    };
}

function pickFocusMove(bestMove, mpv, fen) {
    const focus = settings.engineFocus || "balanced";
    const pv1 = mpv?.[1];
    if (!pv1 || !pv1.move) return { move: bestMove };
    const insufMode = Boolean(settings.playInsufficientDraw && (state.searchTrace?.isScramble || (pv1.cpMover ?? 0) <= -150));
    if (isHumanModeActive() || (focus === "balanced" && !insufMode)) return pv1;

    const side = (fen?.split(" ")[1] || "w");
    const b64 = fenToBoard64(fen);
    if (!b64) return pv1;

    const maxPvIdx = (focus === "hyper_brilliant") ? 7 : (focus === "brilliant" ? 6 : 5);
    const pv1Depth = pv1.depth || 0;
    const pv1Win = pvEntryToWinPct(pv1, side);
    const isPv1ShortMate = (pv1.type === "mate" && pv1.rawVal > 0 && pv1.rawVal <= 5);
    const isPv1AnyMate = (pv1.type === "mate" && pv1.rawVal > 0);
    const geom = analyzeBoardGeometry(b64, side);
    const fParts = (fen || "").split(" ");
    const ply = ((parseInt(fParts[4]?.includes("+") ? fParts[6] : fParts[5], 10) || 1) - 1) * 2 + (side === "b" ? 1 : 0);
    const isWhite = (side === "w");
    const budgets = getFocusBudgets(focus, pv1.cpMover);
    const isSacFocus = (focus === "brilliant" || focus === "hyper_brilliant");

    let bestCand = pv1, bestScore = -1e9;
    let candidateCount = 0;

    for (let i = 1; i <= maxPvIdx; i++) {
        const p = mpv?.[i];
        if (!p || !p.move) continue;
        // Reject stale shallow MultiPV lines so a pre-refutation score cannot sneak in.
        if (i > 1 && pv1Depth >= 6 && p.depth && (pv1Depth - p.depth) > 2) continue;
        // Never walk into a forced mate against us.
        if (p.type === "mate" && p.rawVal < 0) continue;
        // Never drop a forced mate for a non-mate.
        if (isPv1ShortMate && !(p.type === "mate" && p.rawVal > 0 && p.rawVal <= pv1.rawVal + (isSacFocus || focus === "tal" ? 2 : 0))) continue;
        if (isPv1AnyMate && !(p.type === "mate" && p.rawVal > 0)) continue;

        const pWin = pvEntryToWinPct(p, side);
        const winLoss = Math.max(0, pv1Win - pWin);
        const sc = scoreFocusCandidate(p.move, b64, side, ply, focus, geom, state.oppLastTo, pv1.cpMover);

        if (i > 1 && !insufMode) {
            const hasMotif = Boolean(
                focus === "brilliant"
                    ? (sc.isRealPieceSac && pWin >= 45 && pv1Win < 94)
                    : (focus === "gambit"
                        ? (sc.isRealPieceSac || (ply <= 16 && sc.pawnSacLoss >= 1))
                        : (sc.isSharpTactic || (focus === "conversion" && sc.feat.isQueenTrade && pv1.cpMover >= 120) || (focus === "safety" && sc.feat.score >= 20)))
            );
            const allowedWinLoss = hasMotif ? budgets.motifMaxWinLoss : budgets.baseMaxWinLoss;
            if (budgets.requiresSac && !hasMotif) continue;
            if (winLoss > allowedWinLoss) continue;
            // Never throw a winning or clear-edge position into equality/disadvantage.
            if (pv1Win >= 70 && pWin < 64) continue;
            if (pv1Win >= 55 && pWin < 51.5) continue;
        } else if (i > 1 && insufMode) {
            const insufCap = pv1.cpMover <= -150 ? 9.0 : 5.5;
            if (winLoss > insufCap) continue;
        }

        candidateCount++;
        let extraFocus = 0;
        if (sc.feat.repCount >= 2 && pv1.cpMover >= -60) extraFocus -= 500;
        else if (sc.feat.repCount === 1 && pv1.cpMover >= -40) extraFocus -= 55;
        // Bonus for actual grader-verified !! moves (sound non-pawn sac within <= 2.0% winLoss).
        if (isSacFocus && sc.isRealPieceSac && winLoss <= 2.0 && pWin >= 45 && pv1Win < 94) {
            extraFocus += 55;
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

        const util = sc.fScore + extraFocus - winLoss * budgets.lossWeight;
        if (util > bestScore) { bestScore = util; bestCand = p; }
    }
    return candidateCount > 0 ? bestCand : pv1;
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
    const ply = ((parseInt(fParts[4]?.includes("+") ? fParts[6] : fParts[5], 10) || 1) - 1) * 2 + (side === "b" ? 1 : 0);
    const geom = analyzeBoardGeometry(b64, side);
    const hasEvalMap = Boolean(evalMap && typeof evalMap.get === "function" && evalMap.size > 0);
    const baseEval = hasEvalMap ? evalMap.get(sorted[0].uci) : null;

    // Never deviate using a partial evalMap that lacks the baseline top Maia move.
    if (hasEvalMap && !baseEval) return sorted[0];

    const isSacFocus = (focus === "hyper_brilliant" || focus === "brilliant");
    const isExpressiveStyle = FOCUS_MODES_VERIFY_MAIA.has(focus) || focus === "initiative" || focus === "aggressive";
    const maxPool = isSacFocus ? 16 : (isExpressiveStyle ? 12 : 10);
    const baseCpMover = baseEval?.cpMover ?? 0;

    let pool;
    if (isExpressiveStyle && sorted.length > maxPool) {
        const seen = new Set();
        const topProb = sorted.slice(0, isSacFocus ? 8 : 6);
        const byStyle = sorted
            .slice(0, 24)
            .map(c => ({ c, sc: scoreFocusCandidate(c.uci, b64, side, ply, focus, geom, state.oppLastTo, baseCpMover) }))
            .sort((a, b) => b.sc.fScore - a.sc.fScore)
            .slice(0, isSacFocus ? 8 : 6)
            .map(x => x.c);
        pool = [];
        for (const c of [...topProb, ...byStyle]) {
            if (!seen.has(c.uci)) { seen.add(c.uci); pool.push(c); }
        }
    } else {
        pool = sorted.slice(0, maxPool);
    }

    const baseWinPct = baseEval
        ? pvEntryToWinPct(baseEval, side)
        : (typeof sorted[0]?.wdl?.win === "number" ? (sorted[0].wdl.win + 0.5 * (sorted[0].wdl.draw || 0)) * 100 : null);
    const isBaseShortMate = Boolean(baseEval && baseEval.type === "mate" && baseEval.rawVal > 0 && baseEval.rawVal <= 5);
    const isBaseAnyMate = Boolean(baseEval && baseEval.type === "mate" && baseEval.rawVal > 0);
    const budgets = getFocusBudgets(focus, baseCpMover);
    const probWeight = hasEvalMap ? (isSacFocus ? 22 : 34) : (isSacFocus ? 46 : 52);

    let bestCand = sorted[0], bestUtil = -1e9;
    for (const c of pool) {
        const isTop = (c.uci === sorted[0].uci);
        const sc = scoreFocusCandidate(c.uci, b64, side, ply, focus, geom, state.oppLastTo, baseCpMover);
        let winLoss = 0;

        if (hasEvalMap) {
            const ev = evalMap.get(c.uci);
            // CRITICAL: Skip any candidate not verified in evalMap so unverified pieces can NEVER sneak through!
            if (!ev) continue;
            if (ev.type === "mate" && ev.rawVal < 0) continue;
            if (!isTop) {
                if (isBaseShortMate && !(ev.type === "mate" && ev.rawVal > 0 && ev.rawVal <= baseEval.rawVal + 2)) continue;
                if (isBaseAnyMate && !(ev.type === "mate" && ev.rawVal > 0)) continue;
                const cWinPct = pvEntryToWinPct(ev, side);
                winLoss = Math.max(0, baseWinPct - cWinPct);
                const hasMotif = Boolean(
                    focus === "brilliant"
                        ? (sc.isRealPieceSac && cWinPct >= 45 && baseWinPct < 94)
                        : (sc.isSharpTactic || (focus === "gambit" && ply <= 16 && sc.pawnSacLoss >= 1))
                );
                const allowedWinLoss = hasMotif ? budgets.motifMaxWinLoss : budgets.baseMaxWinLoss;
                if (budgets.requiresSac && !hasMotif) continue;
                if (winLoss > allowedWinLoss) continue;
                if (baseWinPct >= 70 && cWinPct < 64) continue;
                if (baseWinPct >= 55 && cWinPct < 51.5) continue;
            }
        } else if (!isTop) {
            // No engine verification available: block hanging pieces, immediate Mate-in-1 hangs,
            // and low-probability heuristic overrides (since topK: 0 yields no per-candidate WDL).
            if (sc.destLoss >= 1 || sc.indirectSacVal >= 2) continue;
            const simAfter = simulateUciFen(fen, c.uci);
            if (simAfter?.fen && !simAfter.isCheckmate && allowsMateIn1(simAfter.fen)) continue;
            const hasCandWdl = typeof c.wdl?.win === "number" && baseWinPct !== null;
            const minProb = hasCandWdl ? 0.06 : Math.max(0.15, (sorted[0].probability || 0) * 0.45);
            if ((c.probability || 0) < minProb) continue;
            if (hasCandWdl) {
                const cWinPct = (c.wdl.win + 0.5 * (c.wdl.draw || 0)) * 100;
                winLoss = Math.max(0, baseWinPct - cWinPct);
                if (winLoss > Math.max(2.5, budgets.baseMaxWinLoss)) continue;
            }
        }

        const probScore = Math.log(Math.max(0.01, c.probability || 0.01)) * (probWeight * 0.22) + (c.probability || 0) * probWeight;
        let util = sc.fScore + probScore - winLoss * budgets.lossWeight;
        if (sc.feat.repCount >= 2) util -= 500;
        if (hasEvalMap && isSacFocus && sc.isRealPieceSac && winLoss <= 2.0) util += 55;
        if (util > bestUtil) { bestUtil = util; bestCand = c; }
    }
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
        const maxQueueJobs = (isBlunderGuardActive() && hasGuardedGrades()) ? cands.length : (getMultiBestCount() + 4);
        const nextJobs = [];
        for (const c of cands) {
            if (nextJobs.length >= maxQueueJobs) break;
            const nf = c._sim?.fen;
            if (nf && !c._sim.isCheckmate && !state.gradeSnapshots[nf]) {
                nextJobs.push({ parentFen: fen, fen: nf });
            }
        }
        state.graderCandQueue = nextJobs;
        if (!state.graderEngine && !state.graderLoading) initGraderEngine();
        pumpGraderQueue();
    },
    getVisibleCandidates: (cands = MultiBest.cands, fen = MultiBest.fen) => {
        if (!Array.isArray(cands) || !cands.length || !fen) return [];
        const side = (fen.split(" ")[1] || "w");
        const badgeMode = settings.multiBestBadgeMode || "both";
        const limit = getMultiBestCount();
        const guardActive = isBlunderGuardActive();
        const guardedCodes = guardActive ? getGuardedActiveGradeCodes().sort() : [];
        const pruningActive = Boolean(guardActive && guardedCodes.length > 0);
        const cgSig = Object.keys(settings.customGrades || {}).filter(k => settings.customGrades[k]).sort().join(",");
        const snapSig = `${fen}|${badgeMode}|${limit}|${pruningActive ? guardedCodes.join(",") : "off"}|${cgSig}|${state._gradeSnapRev || 0}|${Object.keys(state.gradeSnapshots || {}).length}|${cands.map(c => c?.move || "").join(",")}`;
        if (cands === MultiBest.cands && fen === MultiBest.fen && MultiBest._resolvedCache && MultiBest._resolvedCache.key === snapSig) {
            return MultiBest._resolvedCache.resolved;
        }
        const resolved = [];
        for (let idx = 0; idx < cands.length; idx++) {
            if (resolved.length >= limit) break;
            const c = cands[idx];
            if (!c?.move || c.move.length < 4) continue;
            if (pruningActive) {
                const guardPred = predictMoveGrade(c.move, fen, { cand: c, allCands: cands });
                if (guardPred?.meta && isGradeGuarded(guardPred.meta.code)) continue;
            }
            const meta = (badgeMode === "rank") ? null : gradeForCandidate(c, cands, side, fen);
            const rankNum = (typeof c.rank === "number" ? c.rank : idx) + 1;
            resolved.push({ c, meta, rankNum });
        }
        if (cands === MultiBest.cands && fen === MultiBest.fen) {
            MultiBest._resolvedCache = { key: snapSig, resolved };
        }
        return resolved;
    },
    update: (cands, fen) => {
        const poolLimit = (isBlunderGuardActive() && hasGuardedGrades()) ? Math.max(getMultiBestCount() + 8, 16) : getMultiBestCount();
        MultiBest.cands = Array.isArray(cands) ? cands.slice(0, poolLimit) : [];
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
        if (!state.board || !state.board.isConnected || isCcPartnerBoardEl(state.board)) state.board = getMainBoardEl();
        if (!state.board) return;

        const curFlip = String(isBoardFlipped(state.board));
        const badgeMode = settings.multiBestBadgeMode || "both";
        const resolved = MultiBest.getVisibleCandidates(MultiBest.cands, MultiBest.fen);

        if (!resolved.length) {
            MultiBest._firstEl = null;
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
            const arrowColor = (badgeMode === "rank") ? "#388bfd" : (meta?.color || (rankNum === 1 ? "#81b64c" : "#58a6ff"));
            if (c.move.includes("@")) {
                drawDropOverlay(c.move, "", arrowColor, "board-multibest-el", Math.min(1, Math.max(0.35, settings.arrowOpacity ?? 0.85)), badgeMode === "rank" ? `#${rankNum} ${c.move[0].toUpperCase()}@` : `${c.move[0].toUpperCase()}@`, 180 + (resolved.length - i));
                continue;
            }
            const from = c.move.slice(0, 2), to = c.move.slice(2, 4);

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
    getBoardOverlayBoxCss,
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
