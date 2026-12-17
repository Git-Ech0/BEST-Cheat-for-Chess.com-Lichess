const { state, settings } = require("../core/state.js");
const { CONFIG, isSilentOn, isBoardFlipped, positionSquareEl } = require("../core/config.js");
const { saveSetting } = require("../core/storage.js");
const { isAttackedBy, fenToBoard64 } = require("../chess/board-fen.js");
const { isStreamerHideOverlays } = require("../features/cosmetics-streamer.js");
const buildArrowPathD = (...args) => require("./pv-multibest.js").buildArrowPathD(...args);
const findLeastValuableAttacker = (...args) => require("../engines/grader.js").findLeastValuableAttacker(...args);
const seeCapture = (...args) => require("../engines/grader.js").seeCapture(...args);

function isAnyTacticalOverlayOn() {

    return Boolean(settings.showDefenseBoxes || settings.showThreatArrows || settings.showPinOverlays);
}

function syncTacticalDisplaySetting() {
    const b = Boolean(settings.showDefenseBoxes);
    const a = Boolean(settings.showThreatArrows);
    const p = Boolean(settings.showPinOverlays);
    const val = (b && a) ? "both" : (b ? "boxes" : (a ? "arrows" : (p ? "pins" : "off")));
    saveSetting("pieceDefenseDisplay", val);
}

function detectPinsForSide(b64, friendlyIsWhite, kingOnly = false) {
    if (!b64) return [];
    const pVal = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
    const ortho = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const diag  = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
    const oppIsWhite = !friendlyIsWhite;
    const isFriendly = (c) => c !== "." && (friendlyIsWhite ? c === c.toUpperCase() : c === c.toLowerCase());
    const isEnemy = (c) => c !== "." && (oppIsWhite ? c === c.toUpperCase() : c === c.toLowerCase());
    const pins = [];

    for (let pinnerIdx = 0; pinnerIdx < 64; pinnerIdx++) {
        const pCh = b64[pinnerIdx];
        if (!isEnemy(pCh)) continue;
        const pLow = pCh.toLowerCase();
        if (pLow !== "b" && pLow !== "r" && pLow !== "q") continue;
        const dirs = pLow === "r" ? ortho : (pLow === "b" ? diag : ortho.concat(diag));
        const pr = Math.floor(pinnerIdx / 8), pf = pinnerIdx % 8;
        const pinnerVal = pVal[pLow] || 0;

        for (const [dr, df] of dirs) {
            let rr = pr + dr, ff = pf + df;
            let first = null;
            while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
                const idx = rr * 8 + ff;
                const ch = b64[idx];
                if (ch === ".") { rr += dr; ff += df; continue; }
                if (isEnemy(ch)) break;
                if (!first) {
                    first = { idx, piece: ch.toLowerCase(), val: pVal[ch.toLowerCase()] || 0 };
                    if (first.piece === "k") break;
                    rr += dr; ff += df;
                    continue;
                }
                const targetPiece = ch.toLowerCase();
                const targetVal = pVal[targetPiece] || 0;
                const isAbsolute = (targetPiece === "k");
                if (isAbsolute) {
                    pins.push({ pinnerIdx, pinnedIdx: first.idx, targetIdx: idx, isAbsolute: true, friendlyIsWhite });
                } else if (!kingOnly && targetVal >= 3) {
                    const targetDefended = isAttackedBy(b64, idx, friendlyIsWhite);
                    const isRel = (targetVal > first.val && (pinnerVal < targetVal || !targetDefended)) ||
                                  (targetVal >= 5 && !targetDefended && first.val === targetVal);
                    if (isRel) {
                        pins.push({ pinnerIdx, pinnedIdx: first.idx, targetIdx: idx, isAbsolute: false, friendlyIsWhite });
                    }
                }
                break;
            }
        }
    }
    return pins;
}

// --- DEFENDED / UNDEFENDED, THREAT ARROWS & PINS OVERLAY ---
const DefenseVisual = {
    fen: "",
    lastSig: "",
    lastBoard: null,
    hadEls: false,
    interval: null,
    update: (fen) => {
        const nextFen = fen || state.lastSeenFEN || "";
        if (isSilentOn() || isStreamerHideOverlays() || !isAnyTacticalOverlayOn() || !nextFen) {
            if (DefenseVisual.hadEls || DefenseVisual.interval) DefenseVisual.clear();
            return;
        }
        if (DefenseVisual.fen === nextFen && DefenseVisual.lastBoard?.isConnected && DefenseVisual.interval) return;
        DefenseVisual.fen = nextFen;
        DefenseVisual.draw();
        if (!DefenseVisual.interval) DefenseVisual.interval = setInterval(DefenseVisual.draw, 280);
    },

    clear: () => {
        if (DefenseVisual.interval) { clearInterval(DefenseVisual.interval); DefenseVisual.interval = null; }
        DefenseVisual.lastSig = "";
        DefenseVisual.lastBoard = null;
        DefenseVisual.hadEls = false;
        document.querySelectorAll(".board-defense-el").forEach(el => el.remove());
    },
    draw: () => {
        if (isSilentOn() || isStreamerHideOverlays() || !isAnyTacticalOverlayOn() || !DefenseVisual.fen) {
            DefenseVisual.clear();
            return;
        }
        state.board = document.querySelector(CONFIG.BOARD_SEL);
        if (!state.board) return;
        const curFlip = String(isBoardFlipped(state.board));
        const showBoxes = Boolean(settings.showDefenseBoxes);
        const showArrows = Boolean(settings.showThreatArrows);
        const showPins = Boolean(settings.showPinOverlays);
        const pinScope = settings.pinScope || "all";
        const sideOpt = settings.pieceDefenseSide || "you";
        const sig = `${DefenseVisual.fen}|${showBoxes?1:0}|${showArrows?1:0}|${showPins?1:0}|${pinScope}|${sideOpt}|${state.playingAs || 1}|${curFlip}`;
        const existing = document.querySelector(".board-defense-el");
        if (DefenseVisual.lastSig === sig && DefenseVisual.lastBoard === state.board && (!DefenseVisual.hadEls || (existing && state.board.contains(existing)))) return;
        document.querySelectorAll(".board-defense-el").forEach(el => el.remove());
        DefenseVisual.lastSig = sig;
        DefenseVisual.lastBoard = state.board;
        let drewAny = false;

        const b64 = fenToBoard64(DefenseVisual.fen);
        if (!b64) return;

        const myIsWhite = (state.playingAs !== 2);
        const isFlipped = isBoardFlipped(state.board);
        const sqPx = Math.max(36, (state.board.clientWidth || 560) / 8);

        const sqName = (idx) => String.fromCharCode(97 + (idx % 8)) + (8 - Math.floor(idx / 8));
        const getCoords = (sq) => {
            const file = sq.charCodeAt(0) - 97, rank = parseInt(sq[1], 10) - 1;
            return isFlipped ? { x: (7 - file) * 12.5 + 6.25, y: rank * 12.5 + 6.25 } : { x: file * 12.5 + 6.25, y: (7 - rank) * 12.5 + 6.25 };
        };
        const ns = "http://www.w3.org/2000/svg";
        let svgLayer = null;
        const ensureSvgLayer = () => {
            if (svgLayer) return svgLayer;
            svgLayer = document.createElementNS(ns, "svg");
            svgLayer.setAttribute("class", "board-defense-el");
            svgLayer.dataset.sig = sig;
            svgLayer.style.cssText = "position:absolute; top:0; left:0; width:100%; height:100%; pointer-events:none; z-index:175; filter:drop-shadow(0 0.5px 1.2px rgba(0,0,0,0.75));";
            svgLayer.setAttribute("viewBox", "0 0 100 100");
            state.board.appendChild(svgLayer);
            drewAny = true;
            return svgLayer;
        };

        const pins = [];
        if (showPins) {
            const kingOnly = (pinScope === "king");
            if (sideOpt === "you" || sideOpt === "both") pins.push(...detectPinsForSide(b64, myIsWhite, kingOnly));
            if (sideOpt === "opp" || sideOpt === "both") pins.push(...detectPinsForSide(b64, !myIsWhite, kingOnly));
        }
        const pinnedByIdx = {};
        for (const pin of pins) {
            const prev = pinnedByIdx[pin.pinnedIdx];
            if (!prev || (pin.isAbsolute && !prev.isAbsolute)) pinnedByIdx[pin.pinnedIdx] = pin;
        }

        if (showBoxes || showArrows) {
            for (let idx = 0; idx < 64; idx++) {
                const ch = b64[idx];
                if (ch === "." || ch.toLowerCase() === "k") continue;
                const pieceIsWhite = (ch === ch.toUpperCase());
                if (sideOpt === "you" && pieceIsWhite !== myIsWhite) continue;
                if (sideOpt === "opp" && pieceIsWhite === myIsWhite) continue;

                const isDefended = isAttackedBy(b64, idx, pieceIsWhite);
                const isAttacked = isAttackedBy(b64, idx, !pieceIsWhite);
                const seeLoss = isAttacked ? seeCapture(b64, idx, !pieceIsWhite) : 0;
                const isThreatened = isAttacked && (!isDefended || seeLoss > 0);
                const alg = sqName(idx);

                if (showBoxes) {
                    const sqId = `${alg.charCodeAt(0) - 96}${alg.charAt(1)}`;
                    const box = document.createElement("div");
                    box.className = `square-${sqId} board-defense-el`;
                    box.dataset.sig = sig;
                    let borderCol, bgCol, bw;
                    if (isThreatened) {
                        borderCol = "rgba(248, 81, 73, 0.92)";
                        bgCol = "rgba(248, 81, 73, 0.24)";
                        bw = 2.5;
                    } else if (!isDefended) {
                        borderCol = "rgba(247, 198, 49, 0.82)";
                        bgCol = "rgba(247, 198, 49, 0.16)";
                        bw = 2;
                    } else {
                        borderCol = "rgba(63, 185, 80, 0.45)";
                        bgCol = "rgba(63, 185, 80, 0.10)";
                        bw = 1.5;
                    }
                    box.style.cssText = `position:absolute; pointer-events:none !important; z-index:135 !important; width:12.5%; height:12.5%; box-sizing:border-box; border:${bw}px solid ${borderCol}; background:${bgCol}; border-radius:4px;`;
                    positionSquareEl(box, alg, state.board);
                    state.board.appendChild(box);
                    drewAny = true;
                }

                if (showArrows && isThreatened) {
                    const atk = findLeastValuableAttacker(b64, idx, !pieceIsWhite);
                    if (!atk) continue;
                    const fromSq = sqName(atk.idx);
                    const start = getCoords(fromSq), end = getCoords(alg);
                    const df = Math.abs(alg.charCodeAt(0) - fromSq.charCodeAt(0));
                    const dr = Math.abs(parseInt(alg[1], 10) - parseInt(fromSq[1], 10));
                    const isKnight = (df === 1 && dr === 2) || (df === 2 && dr === 1);
                    let elbow = start;
                    if (isKnight) {
                        elbow = (Math.abs(end.x - start.x) > Math.abs(end.y - start.y))
                            ? { x: end.x, y: start.y }
                            : { x: start.x, y: end.y };
                    }
                    const segDx = end.x - elbow.x, segDy = end.y - elbow.y;
                    const segLen = Math.hypot(segDx, segDy) || 1;
                    const ux = segDx / segLen, uy = segDy / segLen;
                    const headLen = 3.2, headWidth = 2.8, lineWidth = 1.25;
                    const endLineX = end.x - ux * headLen, endLineY = end.y - uy * headLen;
                    const px = -uy, py = ux;

                    const svg = ensureSvgLayer();
                    const grp = document.createElementNS(ns, "g");
                    grp.setAttribute("opacity", "0.86");

                    const path = document.createElementNS(ns, "path");
                    path.setAttribute("d", buildArrowPathD(start, elbow, endLineX, endLineY, isKnight));
                    path.setAttribute("fill", "none");
                    path.setAttribute("stroke", "#f85149");
                    path.setAttribute("stroke-width", lineWidth);
                    path.setAttribute("stroke-dasharray", "2.2 1.4");
                    path.setAttribute("stroke-linecap", "butt");
                    path.setAttribute("stroke-linejoin", "round");

                    const poly = document.createElementNS(ns, "polygon");
                    poly.setAttribute("points", `${end.x},${end.y} ${endLineX + px * (headWidth / 2)},${endLineY + py * (headWidth / 2)} ${endLineX - px * (headWidth / 2)},${endLineY - py * (headWidth / 2)}`);
                    poly.setAttribute("fill", "#f85149");

                    grp.appendChild(path);
                    grp.appendChild(poly);
                    svg.appendChild(grp);
                }
            }
        }

        if (showPins && pins.length) {
            const svg = ensureSvgLayer();
            const pinColFor = (pin) => {
                if (sideOpt === "both") {
                    return (pin.friendlyIsWhite === myIsWhite)
                        ? (pin.isAbsolute ? "#e879f9" : "#c084fc")
                        : (pin.isAbsolute ? "#38bdf8" : "#60a5fa");
                }
                return pin.isAbsolute ? "#d946ef" : "#a855f7";
            };

            for (const pin of pins) {
                const pinnerPt = getCoords(sqName(pin.pinnerIdx));
                const pinnedPt = getCoords(sqName(pin.pinnedIdx));
                const targetPt = getCoords(sqName(pin.targetIdx));
                const col = pinColFor(pin);

                const dx = pinnedPt.x - pinnerPt.x, dy = pinnedPt.y - pinnerPt.y;
                const len = Math.hypot(dx, dy) || 1;
                const ux = dx / len, uy = dy / len;
                const px = -uy, py = ux;
                const ringR = 4.6;
                const arrowTipX = pinnedPt.x - ux * (ringR + 0.35);
                const arrowTipY = pinnedPt.y - uy * (ringR + 0.35);
                const arrowBaseX = arrowTipX - ux * 2.5;
                const arrowBaseY = arrowTipY - uy * 2.5;

                const grp = document.createElementNS(ns, "g");
                const aura = document.createElementNS(ns, "line");
                aura.setAttribute("x1", pinnerPt.x); aura.setAttribute("y1", pinnerPt.y);
                aura.setAttribute("x2", targetPt.x); aura.setAttribute("y2", targetPt.y);
                aura.setAttribute("stroke", col);
                aura.setAttribute("stroke-width", "2.1");
                aura.setAttribute("stroke-linecap", "round");
                aura.setAttribute("opacity", "0.2");

                const frontRay = document.createElementNS(ns, "line");
                frontRay.setAttribute("x1", pinnerPt.x); frontRay.setAttribute("y1", pinnerPt.y);
                frontRay.setAttribute("x2", arrowBaseX); frontRay.setAttribute("y2", arrowBaseY);
                frontRay.setAttribute("stroke", col);
                frontRay.setAttribute("stroke-width", "1.05");
                frontRay.setAttribute("stroke-linecap", "round");
                frontRay.setAttribute("opacity", "0.9");

                const backRay = document.createElementNS(ns, "line");
                backRay.setAttribute("x1", pinnedPt.x + ux * ringR); backRay.setAttribute("y1", pinnedPt.y + uy * ringR);
                backRay.setAttribute("x2", targetPt.x - ux * 4.8); backRay.setAttribute("y2", targetPt.y - uy * 4.8);
                backRay.setAttribute("stroke", col);
                backRay.setAttribute("stroke-width", "0.8");
                backRay.setAttribute("stroke-dasharray", "1.5 1.3");
                backRay.setAttribute("opacity", "0.72");

                const tip = document.createElementNS(ns, "polygon");
                tip.setAttribute("points", `${arrowTipX},${arrowTipY} ${arrowBaseX + px * 1.35},${arrowBaseY + py * 1.35} ${arrowBaseX - px * 1.35},${arrowBaseY - py * 1.35}`);
                tip.setAttribute("fill", col);
                tip.setAttribute("opacity", "0.95");

                const pinRing = document.createElementNS(ns, "circle");
                pinRing.setAttribute("cx", pinnedPt.x); pinRing.setAttribute("cy", pinnedPt.y);
                pinRing.setAttribute("r", ringR);
                pinRing.setAttribute("fill", "none");
                pinRing.setAttribute("stroke", col);
                pinRing.setAttribute("stroke-width", pin.isAbsolute ? "0.85" : "0.65");
                pinRing.setAttribute("opacity", "0.9");

                const targetRing = document.createElementNS(ns, "circle");
                targetRing.setAttribute("cx", targetPt.x); targetRing.setAttribute("cy", targetPt.y);
                targetRing.setAttribute("r", "4.8");
                targetRing.setAttribute("fill", "none");
                targetRing.setAttribute("stroke", col);
                targetRing.setAttribute("stroke-width", "0.6");
                targetRing.setAttribute("stroke-dasharray", "1.6 1.2");
                targetRing.setAttribute("opacity", "0.65");

                grp.appendChild(aura);
                grp.appendChild(frontRay);
                grp.appendChild(backRay);
                grp.appendChild(tip);
                grp.appendChild(pinRing);
                grp.appendChild(targetRing);
                svg.insertBefore(grp, svg.firstChild);
            }

            const pinSvg = `<svg viewBox="0 0 24 24" style="width:${Math.max(10, Math.round(sqPx * 0.19))}px;height:${Math.max(10, Math.round(sqPx * 0.19))}px;display:block;" fill="#ffffff"><path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z"/></svg>`;
            for (const pin of Object.values(pinnedByIdx)) {
                const alg = sqName(pin.pinnedIdx);
                const sqId = `${alg.charCodeAt(0) - 96}${alg.charAt(1)}`;
                const col = pinColFor(pin);

                if (!showBoxes) {
                    const frame = document.createElement("div");
                    frame.className = `square-${sqId} board-defense-el`;
                    frame.dataset.sig = sig;
                    frame.style.cssText = `position:absolute; pointer-events:none !important; z-index:136 !important; width:12.5%; height:12.5%; box-sizing:border-box; border:2px solid ${col}; background:radial-gradient(closest-side, rgba(168,85,247,0.18), rgba(168,85,247,0.06)); border-radius:4px;`;
                    positionSquareEl(frame, alg, state.board);
                    state.board.appendChild(frame);
                }

                const wrap = document.createElement("div");
                wrap.className = `square-${sqId} board-defense-el`;
                wrap.dataset.sig = sig;
                wrap.style.cssText = "position:absolute; pointer-events:none !important; z-index:255 !important; width:12.5%; height:12.5%; display:flex; justify-content:flex-start; align-items:flex-start; box-sizing:border-box;";
                positionSquareEl(wrap, alg, state.board);
                const badge = document.createElement("div");
                badge.innerHTML = pinSvg;
                badge.style.cssText = `width:36%; height:36%; border-radius:50%; background:${col}; display:flex; align-items:center; justify-content:center; box-shadow:0 2px 8px rgba(0,0,0,0.6), inset 0 1px 1px rgba(255,255,255,0.35); border:1.5px solid #ffffff; transform:translate(-18%, -18%);`;
                wrap.appendChild(badge);
                state.board.appendChild(wrap);
                drewAny = true;
            }
        }
        DefenseVisual.hadEls = drewAny;
        DefenseVisual._firstEl = drewAny ? (state.board.querySelector(".board-defense-el") || null) : null;
    }
};

Object.assign(exports, {
    isAnyTacticalOverlayOn,
    syncTacticalDisplaySetting,
    detectPinsForSide,
    DefenseVisual
});
