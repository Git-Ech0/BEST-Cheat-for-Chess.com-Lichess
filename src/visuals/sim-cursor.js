const { RT } = require("../core/runtime.js");
const { state, settings } = require("../core/state.js");
const { CONFIG, _pageWin, isCgSite, isPuzzlePage, isSimMouseOn, isSilentOn, getActiveGame, isBoardFlipped } = require("../core/config.js");
const { fenToBoard64 } = require("../chess/board-fen.js");
const { isOverlayHidden } = require("../features/cosmetics-streamer.js");
const { MouseMods, getEffectiveMouseSettings } = require("../features/studio-mods.js");
const { isActiveGameInProgress } = require("./visual-manager.js");
const isUserTurn = (...args) => require("../analysis/dispatch.js").isUserTurn(...args);
const dispatchCurvedMouseSteps = (...args) => require("../automation/hover-premove.js").dispatchCurvedMouseSteps(...args);
const getActiveBoardEl = (...args) => require("../automation/hover-premove.js").getActiveBoardEl(...args);
const findCcHitTarget = (...args) => require("../automation/hover-premove.js").findCcHitTarget(...args);
const dispatchBoardHoverPress = (...args) => require("../automation/hover-premove.js").dispatchBoardHoverPress(...args);
const dispatchBoardHoverMove = (...args) => require("../automation/hover-premove.js").dispatchBoardHoverMove(...args);
const dispatchBoardHoverRelease = (...args) => require("../automation/hover-premove.js").dispatchBoardHoverRelease(...args);

const SimCursor = {
    active: false,
    dragging: false,
    _coastRaf: 0,
    _idleTimer: 0,
    _idleRaf: 0,
    _lastTrailAt: 0,
    _lastBoardMoveAt: 0,
    _moveGen: 0,
    _preAimGen: 0,
    _preAimedFen: "",
    _attemptGen: 0,
    _attemptFen: "",
    _attempt: null,
    _lastMoveEndAt: 0,
    _lastEvtPt: null,
    _ouX: 0,
    _ouY: 0,
    _handSide: (Math.random() < 0.85 ? 1 : -1),
    _chromeY: 76 + Math.floor(Math.random() * 24),
    _gauss: () => Math.sqrt(-2 * Math.log(Math.max(1e-7, Math.random()))) * Math.cos(2 * Math.PI * Math.random()),
    _logNorm: (median, sigma) => median * Math.exp(sigma * SimCursor._gauss()),
    _stepOU: (dtMs, sigma = 0.75, tauMs = 42) => {
        const dt = Math.max(1, Math.min(60, dtMs || 16));
        const decay = Math.exp(-dt / tauMs);
        const diff = sigma * Math.sqrt(Math.max(0, 1 - decay * decay));
        SimCursor._ouX = SimCursor._ouX * decay + SimCursor._gauss() * diff;
        SimCursor._ouY = SimCursor._ouY * decay + SimCursor._gauss() * diff;
        return { x: SimCursor._ouX, y: SimCursor._ouY };
    },
    makeMouseInit: (x, y, btns = 0, bubble = true) => {
        const cx = Number.isFinite(x) ? x : 0;
        const cy = Number.isFinite(y) ? y : 0;
        const prev = SimCursor._lastEvtPt;
        const mx = prev ? Math.round(cx - prev.x) : 0;
        const my = prev ? Math.round(cy - prev.y) : 0;
        SimCursor._lastEvtPt = { x: cx, y: cy };
        return {
            bubbles: bubble,
            cancelable: true,
            composed: bubble,
            view: _pageWin,
            clientX: cx,
            clientY: cy,
            screenX: Math.round((window.screenX || 0) + cx),
            screenY: Math.round((window.screenY || 0) + SimCursor._chromeY + cy),
            movementX: mx,
            movementY: my,
            button: 0,
            buttons: btns
        };
    },
    cancelCoast: () => {
        if (SimCursor._coastRaf) {
            cancelAnimationFrame(SimCursor._coastRaf);
            SimCursor._coastRaf = 0;
        }
    },
    cancelIdle: () => {
        if (SimCursor._idleTimer) {
            clearTimeout(SimCursor._idleTimer);
            SimCursor._idleTimer = 0;
        }
        if (SimCursor._idleRaf) {
            cancelAnimationFrame(SimCursor._idleRaf);
            SimCursor._idleRaf = 0;
        }
    },
    sqToClientPt: (sq, spread = 0.55, fromPt = null, fast = false) => {
        const boardEl = isCgSite()
            ? document.querySelector(".round__app__board cg-board, cg-board")
            : (state.board || document.querySelector(CONFIG.BOARD_SEL));
        if (!boardEl || !sq || sq.length < 2) return null;
        const rect = boardEl.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        const flipped = isBoardFlipped(boardEl);
        const f = sq.charCodeAt(0) - 97, r = parseInt(sq[1], 10) - 1;
        if (f < 0 || f > 7 || r < 0 || r > 7) return null;
        const col = flipped ? (7 - f) : f;
        const row = flipped ? r : (7 - r);
        const sqW = rect.width / 8, sqH = rect.height / 8;
        const cx = rect.left + (col + 0.5) * sqW;
        const cy = rect.top + (row + 0.5) * sqH;
        let biasX = 0, biasY = 0;
        if (fromPt && Number.isFinite(fromPt.x) && Number.isFinite(fromPt.y)) {
            const dx = cx - fromPt.x, dy = cy - fromPt.y;
            const d = Math.hypot(dx, dy);
            if (d > sqW * 0.75) {
                const edgePull = fast ? 0.11 : 0.05;
                biasX = -(dx / d) * sqW * edgePull;
                biasY = -(dy / d) * sqH * edgePull;
            }
        }
        const clamp = (v, lim) => Math.max(-lim, Math.min(lim, v));
        const sig = spread * 0.28;
        const ox = clamp(SimCursor._gauss() * sig, 0.34) * sqW + biasX;
        const oy = clamp(SimCursor._gauss() * sig, 0.34) * sqH + biasY;
        return { x: cx + ox, y: cy + oy };
    },
    ensureLayer: () => {
        const hostParent = document.fullscreenElement || document.body || document.documentElement;
        if (!hostParent) return null;
        if (state._simCursorMount && state._simCursorMount.isConnected && state._simCursorShadow) {
            if (state._simCursorMount.parentNode !== hostParent) {
                if (state._shadowMount && state._shadowMount.parentNode === hostParent) {
                    hostParent.insertBefore(state._simCursorMount, state._shadowMount);
                } else {
                    hostParent.appendChild(state._simCursorMount);
                }
            }
            return state._simCursorShadow;
        }
        const mount = document.createElement("div");
        mount.style.cssText = "position:fixed; top:0; left:0; width:0; height:0; border:none; padding:0; margin:0; z-index:2147483646; pointer-events:none !important;";
        const sRoot = mount.attachShadow({ mode: "closed" });
        sRoot.innerHTML = `
            <style>
                :host { all: initial; }
                #simCursor, #simCursor *, .sim-cursor-trail {
                    pointer-events: none !important;
                    user-select: none !important;
                }
                #simCursor {
                    position: fixed;
                    left: 0;
                    top: 0;
                    width: 22px;
                    height: 22px;
                    z-index: 2;
                    display: none;
                    will-change: transform;
                    transform: translate3d(-100px, -100px, 0);
                    filter: drop-shadow(0 1.5px 3px rgba(0, 0, 0, 0.55));
                }
                #simCursor .sim-ring {
                    position: absolute;
                    left: -9px;
                    top: -9px;
                    width: 18px;
                    height: 18px;
                    border-radius: 50%;
                    border: 1.5px solid #58a6ff;
                    background: rgba(88, 166, 255, 0.18);
                    opacity: 0;
                    transform: scale(0.55);
                    transition: transform 0.12s ease, opacity 0.12s ease;
                }
                #simCursor.dragging .sim-ring {
                    transform: scale(1.1);
                    opacity: 0.9;
                }
                #simCursor svg {
                    position: relative;
                    width: 20px;
                    height: 20px;
                    margin: -1.5px 0 0 -2px;
                    display: block;
                    transform-origin: 2px 1.5px;
                    transition: transform 0.08s ease;
                }
                #simCursor.dragging svg {
                    transform: scale(0.88);
                }
                .sim-cursor-trail {
                    position: fixed;
                    left: 0;
                    top: 0;
                    width: 4px;
                    height: 4px;
                    border-radius: 50%;
                    background: rgba(88, 166, 255, 0.45);
                    pointer-events: none !important;
                    z-index: 1;
                    opacity: 0.45;
                    transform: translate3d(-50%, -50%, 0);
                    transition: opacity 0.26s ease, transform 0.26s ease;
                }
            </style>
            <div id="simCursor" aria-hidden="true">
                <div class="sim-ring"></div>
                <svg viewBox="0 0 24 24" fill="none">
                    <path d="M2 1.5L17.5 11.2L10.4 13.0L14.0 20.2L11.4 21.5L7.8 14.3L2.2 18.6V1.5Z" fill="#ffffff" stroke="#0d1117" stroke-width="1.6" stroke-linejoin="round"/>
                </svg>
            </div>
        `;
        if (state._shadowMount && state._shadowMount.parentNode === hostParent) {
            hostParent.insertBefore(mount, state._shadowMount);
        } else {
            hostParent.appendChild(mount);
        }
        state._simCursorMount = mount;
        state._simCursorShadow = sRoot;
        state.ui.simCursor = sRoot.getElementById("simCursor");
        return sRoot;
    },
    emitGentleBoardMove: (x, y) => {
        if (state._uiDragging || !isSimMouseOn()) return;
        const now = performance.now();
        if ((now - SimCursor._lastBoardMoveAt) < 36) return;
        SimCursor._lastBoardMoveAt = now;
        const boardEl = isCgSite()
            ? document.querySelector(".round__app__board cg-board, cg-board")
            : (state.board || document.querySelector(CONFIG.BOARD_SEL));
        if (!boardEl) return;
        try {
            const ME = _pageWin.MouseEvent || MouseEvent;
            const PE = _pageWin.PointerEvent || PointerEvent;
            const init = SimCursor.makeMouseInit(x, y, 0, true);
            if (typeof PE === "function" && !isCgSite()) {
                const pe = new PE("pointermove", { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
                pe._sfSim = true;
                boardEl.dispatchEvent(pe);
            }
            const ev = new ME("mousemove", init);
            ev._sfSim = true;
            boardEl.dispatchEvent(ev);
        } catch (_) {}
    },
    pickIdleTarget: (cur) => {
        const boardEl = isCgSite()
            ? document.querySelector(".round__app__board cg-board, cg-board")
            : (state.board || document.querySelector(CONFIG.BOARD_SEL));
        if (!boardEl) return null;
        const rect = boardEl.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        const sqW = rect.width / 8;
        const clampPt = (x, y) => ({
            x: Math.max(rect.left - 18, Math.min(rect.right + 18, x)),
            y: Math.max(rect.top - 18, Math.min(rect.bottom + 18, y))
        });

        const game = getActiveGame();
        const isTurn = Boolean(game && isUserTurn(game));
        const remWait = state.moveTargetTime ? (state.moveTargetTime - performance.now()) : 0;
        const justMoved = (performance.now() - (SimCursor._lastMoveEndAt || 0)) < 1100;
        const roll = Math.random();

        if (justMoved && !isTurn && roll < 0.72) {
            const restX = rect.left + rect.width * (SimCursor._handSide > 0 ? (0.45 + Math.random() * 0.48) : (0.07 + Math.random() * 0.48));
            const restY = rect.top + rect.height * (0.62 + Math.random() * 0.34);
            return clampPt(restX, restY);
        }

        if (isTurn && remWait > 850 && state.currentBestMove && roll < 0.48) {
            const candSq = (roll < 0.16 && state.lastCandidates?.[1]?.move)
                ? state.lastCandidates[1].move.slice(0, 2)
                : state.currentBestMove.slice(0, 2);
            const pt = SimCursor.sqToClientPt(candSq, 0.85, cur, false);
            if (pt) return clampPt(pt.x, pt.y);
        }

        if (roll < 0.34 && state.oppLastTo) {
            const pt = SimCursor.sqToClientPt(state.oppLastTo, 0.95, cur, false);
            if (pt) return clampPt(pt.x, pt.y);
        }

        if (roll < 0.64) {
            const zoneX = rect.left + rect.width * (0.24 + Math.random() * 0.58);
            const zoneY = rect.top + rect.height * (0.56 + Math.random() * 0.38);
            return clampPt(zoneX, zoneY);
        }

        const angle = Math.random() * Math.PI * 2;
        const dist = Math.max(8, Math.min(sqW * 1.15, 10 + Math.random() * 34));
        return clampPt(cur.x + Math.cos(angle) * dist, cur.y + Math.sin(angle) * dist);
    },
    preAim: (bestMove, candidates, remMs, fen) => {
        SimCursor.cancelIdle();
        if (!isSimMouseOn() || isPuzzlePage() || document.hidden || SimCursor.active || SimCursor.dragging || SimCursor._attempt) return;
        const boardEl = getActiveBoardEl();
        if (!boardEl) return;
        const rect = boardEl.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const sqW = rect.width / 8;
        const curStart = (state._simMouse && Number.isFinite(state._simMouse.x))
            ? state._simMouse
            : { x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.5 };
        const fromSq = bestMove.slice(0, 2);
        const targetPt = SimCursor.sqToClientPt(fromSq, 0.55, curStart, false);
        if (!targetPt) return;
        if (Math.hypot(targetPt.x - curStart.x, targetPt.y - curStart.y) < sqW * 0.45) return;

        const paGen = (SimCursor._preAimGen = (SimCursor._preAimGen || 0) + 1);
        const isScr = Boolean(state.searchTrace?.isScramble);
        const altSq = (!isScr && remMs > 760 && Array.isArray(candidates) && candidates[1]?.move && candidates[1].move.slice(0, 2) !== fromSq && Math.random() < 0.30)
            ? candidates[1].move.slice(0, 2)
            : null;
        const effM = getEffectiveMouseSettings();
        if (!altSq && (Math.random() * 100) > (effM.mmPreAimRate ?? 74)) return;

        const fireHover = (x, y) => {
            try {
                const ME = _pageWin.MouseEvent || MouseEvent;
                const PE = _pageWin.PointerEvent || PointerEvent;
                const init = SimCursor.makeMouseInit(x, y, 0, true);
                if (typeof PE === "function" && !isCgSite()) {
                    const pe = new PE("pointermove", { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
                    pe._sfSim = true;
                    boardEl.dispatchEvent(pe);
                }
                const ev = new ME("mousemove", init);
                ev._sfSim = true;
                boardEl.dispatchEvent(ev);
            } catch (_) {}
        };

        const goTarget = (startP, endP, durMs) => {
            if (paGen !== SimCursor._preAimGen || !isSimMouseOn() || state.lastSentFEN !== fen) return;
            dispatchCurvedMouseSteps(startP, endP, durMs, fireHover);
        };

        if (altSq) {
            const altPt = SimCursor.sqToClientPt(altSq, 0.75, curStart, false);
            if (altPt) {
                const d1 = Math.hypot(altPt.x - curStart.x, altPt.y - curStart.y);
                const dur1 = Math.min(260, Math.max(110, 95 + d1 * 0.55));
                dispatchCurvedMouseSteps(curStart, altPt, dur1, fireHover, () => {
                    if (paGen !== SimCursor._preAimGen || !isSimMouseOn() || state.lastSentFEN !== fen) return;
                    const pauseMs = Math.round(Math.min(280, Math.max(95, SimCursor._logNorm(155, 0.30))));
                    setTimeout(() => {
                        const finalPt = SimCursor.sqToClientPt(fromSq, 0.55, altPt, false) || targetPt;
                        const d2 = Math.hypot(finalPt.x - altPt.x, finalPt.y - altPt.y);
                        const dur2 = Math.min(280, Math.max(110, 90 + d2 * 0.55));
                        goTarget(altPt, finalPt, dur2);
                    }, pauseMs);
                });
                return;
            }
        }
        const dist = Math.hypot(targetPt.x - curStart.x, targetPt.y - curStart.y);
        const dur = Math.min(340, Math.max(130, 110 + dist * 0.65));
        goTarget(curStart, targetPt, dur);
    },
    drawThinkMarking: (bestMove, candidates) => {
        if (!settings.simThinkMarkings || !isSimMouseOn() || isPuzzlePage() || document.hidden || SimCursor.active || SimCursor.dragging || state._hoverState) return;
        const boardEl = getActiveBoardEl();
        if (!boardEl || !bestMove || bestMove.length < 4) return;
        const pickCand = (Array.isArray(candidates) && candidates.length > 1 && Math.random() < 0.45) ? candidates[1].move : bestMove;
        if (!pickCand || pickCand.length < 4) return;
        const fromSq = pickCand.slice(0, 2);
        const toSq = Math.random() < 0.38 ? fromSq : pickCand.slice(2, 4);
        const p1 = SimCursor.sqToClientPt(fromSq, 0.45, null, false);
        const p2 = (toSq === fromSq) ? p1 : SimCursor.sqToClientPt(toSq, 0.45, p1, false);
        if (!p1 || !p2) return;
        const ME = _pageWin.MouseEvent || MouseEvent;
        const fireR = (tp, pt, btns, sqHint) => {
            const tgt = isCgSite() ? boardEl : findCcHitTarget(boardEl, pt, sqHint);
            const ev = new ME(tp, { ...SimCursor.makeMouseInit(pt.x, pt.y, btns, true), button: 2, buttons: btns });
            ev._sfSim = true;
            RT.syntheticActive = true;
            try { tgt.dispatchEvent(ev); } finally { RT.syntheticActive = false; }
        };
        state._simThinkingMarked = true;
        SimCursor.move(p1.x, p1.y, true);
        fireR("mousedown", p1, 2, fromSq);
        setTimeout(() => {
            if (toSq !== fromSq) {
                SimCursor.move(p2.x, p2.y, true);
                fireR("mousemove", p2, 2, toSq);
            }
            fireR("mouseup", p2, 0, toSq);
            state._simMouse = { x: p2.x, y: p2.y, at: performance.now() };
        }, 45);
    },
    runCuriosityHover: () => {
        if (!settings.simCuriosity || !isSimMouseOn() || isPuzzlePage() || document.hidden || SimCursor.active || SimCursor.dragging || state._hoverState) return;
        const now = performance.now();
        if (state._lastCuriosityAt && (now - state._lastCuriosityAt) < 42000) return;
        const el = isCgSite()
            ? document.querySelector(".round__app .ruser-top .user-link, .game__meta__players .user-link")
            : document.querySelector('#board-layout-player-top [data-user-block-part="username"], .player-top .cc-user-username-component');
        if (!el) return;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        state._lastCuriosityAt = now;
        const cur = state._simMouse || { x: r.left + r.width / 2, y: r.bottom + 80 };
        const tgt = { x: r.left + r.width * (0.3 + Math.random() * 0.4), y: r.top + r.height * 0.5 };
        const ME = _pageWin.MouseEvent || MouseEvent;
        dispatchCurvedMouseSteps(cur, tgt, 260, (x, y) => {
            const ev = new ME("mousemove", SimCursor.makeMouseInit(x, y, 0, true));
            ev._sfSim = true;
            el.dispatchEvent(ev);
        }, () => {
            try {
                const over = new ME("mouseover", SimCursor.makeMouseInit(tgt.x, tgt.y, 0, true));
                over._sfSim = true;
                el.dispatchEvent(over);
            } catch (_) {}
        });
    },
    abortAttempt: () => {
        SimCursor._attemptGen = (SimCursor._attemptGen || 0) + 1;
        const att = SimCursor._attempt;
        if (!att) return;
        att.aborted = true;
        SimCursor._attempt = null;
        SimCursor._moveGen = (SimCursor._moveGen || 0) + 1;
        if (att.holdTimer) clearTimeout(att.holdTimer);
        if (att.pressed && att.boardEl && att.fromPt) {
            att.pressed = false;
            dispatchBoardHoverMove(att.boardEl, att.fromPt, 1);
            dispatchBoardHoverRelease(att.boardEl, att.fromPt, null);
            if (isCgSite()) {
                const selEl = att.boardEl.querySelector("square.selected");
                if (selEl && selEl.style.display !== "none" && getComputedStyle(selEl).display !== "none") {
                    dispatchBoardHoverPress(att.boardEl, att.fromPt, att.fromSq);
                    dispatchBoardHoverRelease(att.boardEl, att.fromPt, null);
                }
            }
            SimCursor.move(att.fromPt.x, att.fromPt.y, false);
        }
        SimCursor.setDragging(false);
        SimCursor.active = false;
    },
    startAttemptMove: (bestMove, candidates, pvArr, remMs, fen) => {
        SimCursor.cancelIdle();
        if (!isSimMouseOn() || isPuzzlePage() || document.hidden || SimCursor.active || SimCursor.dragging || SimCursor._attempt) return;
        const tr = state.searchTrace || {};
        if (tr.isScramble || remMs < 950) return;
        const boardEl = getActiveBoardEl();
        if (!boardEl) return;
        const rect = boardEl.getBoundingClientRect();
        if (!rect.width || !rect.height) return;

        const cands = Array.isArray(candidates) ? candidates : [];
        const pv1Cp = (typeof cands[0]?.cpMover === "number") ? cands[0].cpMover : 0;
        const gap12 = (cands[0] && cands[1] && typeof cands[1].cpMover === "number") ? Math.max(0, pv1Cp - cands[1].cpMover) : 999;
        const geomTension = tr.boardGeom?.tensionPairs || 0;
        const isTense = Boolean(tr.isTank || (tr.flipCount || 0) >= 1 || geomTension >= 3 || gap12 <= 85 || remMs >= 2400);
        const maxDrop = isTense ? 140 : 75;
        const alts = cands.slice(1).filter(c => c?.move && c.move !== bestMove && c.move.length >= 4 && (typeof c.cpMover !== "number" || (pv1Cp - c.cpMover) <= maxDrop));
        const hasPvTrace = Array.isArray(pvArr) && pvArr.length >= 3;
        if (!alts.length && !hasPvTrace) return;

        const attMult = Math.min(2.0, Math.max(0.0, parseFloat(getEffectiveMouseSettings().mmAttemptMult) ?? 1.0));
        const triggerProb = ((isTense && alts.length) ? 0.64 : (alts.length ? 0.36 : 0.24)) * attMult;
        if (Math.random() > triggerProb) return;

        let alt = null;
        if (alts.length === 1) alt = alts[0];
        else if (alts.length > 1) alt = Math.random() < 0.76 ? alts[0] : alts[1];

        const curStart = (state._simMouse && Number.isFinite(state._simMouse.x))
            ? state._simMouse
            : { x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.5 };
        const b64 = tr.b64 || fenToBoard64(fen);
        const side = (fen.split(" ")[1] || "w");
        const altFrom = alt ? alt.move.slice(0, 2) : pvArr[0].slice(0, 2);
        const altTo = alt ? alt.move.slice(2, 4) : pvArr[0].slice(2, 4);
        const fromIdx = (8 - parseInt(altFrom[1], 10)) * 8 + (altFrom.charCodeAt(0) - 97);
        const chFrom = (b64 && fromIdx >= 0 && fromIdx < 64) ? b64[fromIdx] : ".";
        const ownPieceAtAlt = chFrom !== "." && (side === "w" ? chFrom === chFrom.toUpperCase() : chFrom === chFrom.toLowerCase());
        const chToIdx = (8 - parseInt(bestMove[1], 10)) * 8 + (bestMove.charCodeAt(0) - 97);
        const chBest = (b64 && chToIdx >= 0 && chToIdx < 64) ? b64[chToIdx].toLowerCase() : "";
        const kingRookConflict = (chFrom.toLowerCase() === "k" && chBest === "r");
        const sameFromBest = (altFrom === bestMove.slice(0, 2));

        const canDragAttempt = Boolean(alt && ownPieceAtAlt && !kingRookConflict && !sameFromBest && remMs >= 1500 && Math.random() < (isTense ? 0.62 : 0.44));
        const attGen = (SimCursor._attemptGen = (SimCursor._attemptGen || 0) + 1);
        const fireHover = (x, y) => {
            try {
                const ME = _pageWin.MouseEvent || MouseEvent;
                const PE = _pageWin.PointerEvent || PointerEvent;
                const init = SimCursor.makeMouseInit(x, y, 0, true);
                if (typeof PE === "function" && !isCgSite()) {
                    const pe = new PE("pointermove", { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
                    pe._sfSim = true;
                    boardEl.dispatchEvent(pe);
                }
                const ev = new ME("mousemove", init);
                ev._sfSim = true;
                boardEl.dispatchEvent(ev);
            } catch (_) {}
        };

        if (canDragAttempt) {
            const fromPt = SimCursor.sqToClientPt(altFrom, 0.46, curStart, false);
            const fullToPt = SimCursor.sqToClientPt(altTo, 0.54, fromPt, false);
            if (!fromPt || !fullToPt) return;
            const frac = 0.44 + Math.random() * 0.46;
            const partPt = {
                x: fromPt.x + (fullToPt.x - fromPt.x) * frac,
                y: fromPt.y + (fullToPt.y - fromPt.y) * frac
            };
            const att = { boardEl, fromPt, fromSq: altFrom, pressed: false, holdTimer: null, aborted: false, startedAt: performance.now() };
            SimCursor._attempt = att;
            const budget = Math.max(850, remMs - 260);
            const jit = () => Math.max(0.76, Math.min(1.32, SimCursor._logNorm(1.0, 0.16)));
            const preMs = Math.min(260, Math.max(105, budget * 0.22 * jit()));
            const outMs = Math.min(310, Math.max(125, budget * 0.26 * jit()));
            const holdMs = Math.min(500, Math.max(145, budget * 0.28 * jit()));
            const backMs = Math.min(265, Math.max(115, budget * 0.22 * jit()));
            const dwellMs = Math.round(Math.min(68, Math.max(16, SimCursor._logNorm(28, 0.36))));
            const fromSlip = {
                x: fromPt.x + (0.4 + Math.random() * 1.4) * SimCursor._handSide,
                y: fromPt.y + (0.6 + Math.random() * 1.5)
            };
            const putBackPt = {
                x: fromPt.x + Math.max(-4, Math.min(4, SimCursor._gauss() * 1.8)),
                y: fromPt.y + Math.max(-4, Math.min(4, SimCursor._gauss() * 1.8))
            };

            dispatchCurvedMouseSteps(curStart, fromPt, preMs, fireHover, () => {
                if (attGen !== SimCursor._attemptGen || att.aborted || !isSimMouseOn() || state.lastSentFEN !== fen) {
                    if (SimCursor._attempt === att) SimCursor._attempt = null;
                    return;
                }
                SimCursor.setDragging(true);
                dispatchBoardHoverPress(boardEl, fromPt, altFrom);
                att.pressed = true;
                att.holdTimer = setTimeout(() => {
                    if (attGen !== SimCursor._attemptGen || att.aborted || !isSimMouseOn() || state.lastSentFEN !== fen) {
                        SimCursor.abortAttempt();
                        return;
                    }
                    dispatchBoardHoverMove(boardEl, fromSlip, 1);
                    dispatchCurvedMouseSteps(fromSlip, partPt, outMs,
                        (x, y) => dispatchBoardHoverMove(boardEl, { x, y }, 1),
                        () => {
                            if (attGen !== SimCursor._attemptGen || att.aborted || !isSimMouseOn() || state.lastSentFEN !== fen) {
                                SimCursor.abortAttempt();
                                return;
                            }
                            att.holdTimer = setTimeout(() => {
                                if (attGen !== SimCursor._attemptGen || att.aborted || !isSimMouseOn() || state.lastSentFEN !== fen) {
                                    SimCursor.abortAttempt();
                                    return;
                                }
                                dispatchCurvedMouseSteps(partPt, putBackPt, backMs,
                                    (x, y) => dispatchBoardHoverMove(boardEl, { x, y }, 1),
                                    () => {
                                        if (att.pressed) {
                                            att.pressed = false;
                                            dispatchBoardHoverRelease(boardEl, putBackPt, null);
                                            if (isCgSite()) {
                                                const selEl = boardEl.querySelector("square.selected");
                                                if (selEl && selEl.style.display !== "none" && getComputedStyle(selEl).display !== "none") {
                                                    dispatchBoardHoverPress(boardEl, putBackPt, altFrom);
                                                    dispatchBoardHoverRelease(boardEl, putBackPt, null);
                                                }
                                            }
                                        }
                                        SimCursor.setDragging(false);
                                        SimCursor.active = false;
                                        if (SimCursor._attempt === att) SimCursor._attempt = null;
                                    },
                                    () => SimCursor.abortAttempt()
                                );
                            }, holdMs);
                        },
                        () => SimCursor.abortAttempt()
                    );
                }, dwellMs);
            }, () => {
                if (SimCursor._attempt === att) SimCursor._attempt = null;
                SimCursor.setDragging(false);
                SimCursor.active = false;
            });
            return;
        }

        const sqHops = [];
        sqHops.push(altFrom, altTo);
        if (remMs >= 1450) {
            const replySq = (pvArr && pvArr[1] && pvArr[1].length >= 4) ? pvArr[1].slice(2, 4) : bestMove.slice(0, 2);
            if (replySq !== altTo) sqHops.push(replySq);
        }
        const att = { boardEl, fromPt: curStart, fromSq: altFrom, pressed: false, holdTimer: null, aborted: false, startedAt: performance.now() };
        SimCursor._attempt = att;
        let hopIdx = 0;
        let prevP = curStart;
        const runHop = () => {
            if (attGen !== SimCursor._attemptGen || att.aborted || !isSimMouseOn() || state.lastSentFEN !== fen || hopIdx >= sqHops.length) {
                if (SimCursor._attempt === att) SimCursor._attempt = null;
                return;
            }
            const nextP = SimCursor.sqToClientPt(sqHops[hopIdx++], 0.65, prevP, false);
            if (!nextP) {
                if (SimCursor._attempt === att) SimCursor._attempt = null;
                return;
            }
            const d = Math.hypot(nextP.x - prevP.x, nextP.y - prevP.y);
            const hopDur = Math.min(250, Math.max(105, 85 + d * 0.55));
            dispatchCurvedMouseSteps(prevP, nextP, hopDur, fireHover, () => {
                prevP = nextP;
                if (attGen !== SimCursor._attemptGen || att.aborted || !isSimMouseOn() || state.lastSentFEN !== fen) {
                    if (SimCursor._attempt === att) SimCursor._attempt = null;
                    return;
                }
                const pauseMs = Math.round(Math.min(260, Math.max(85, SimCursor._logNorm(145, 0.28))));
                att.holdTimer = setTimeout(runHop, pauseMs);
            }, () => {
                if (SimCursor._attempt === att) SimCursor._attempt = null;
                SimCursor.active = false;
            });
        };
        runHop();
    },
    ensureIdle: () => {
        const effIdle = getEffectiveMouseSettings().mmIdleFreq || "normal";
        if (effIdle === "off") return;
        if (SimCursor._idleTimer || SimCursor._idleRaf || SimCursor.active || SimCursor.dragging || SimCursor._attempt || state._hoverState || state._premoveState || state._premovePlaced || state._playMoveInFlight) return;
        if (document.hidden || isPuzzlePage() || !isSimMouseOn() || !isActiveGameInProgress()) return;
        if (SimCursor._preAimedFen && SimCursor._preAimedFen === state.lastSentFEN) return;
        const justMoved = (performance.now() - (SimCursor._lastMoveEndAt || 0)) < 900;
        const idleScale = effIdle === "low" ? 1.85 : (effIdle === "high" ? 0.55 : 1.0);
        const delay = (justMoved ? (280 + Math.random() * 520) : Math.max(420, Math.min(3400, SimCursor._logNorm(1450, 0.45)))) * idleScale;
        SimCursor._idleTimer = setTimeout(() => {
            SimCursor._idleTimer = 0;
            if (SimCursor.active || SimCursor.dragging || SimCursor._attempt || document.hidden || isPuzzlePage() || !isSimMouseOn() || !isActiveGameInProgress()) return;
            if (SimCursor._preAimedFen && SimCursor._preAimedFen === state.lastSentFEN) return;
            let cur = state._simMouse;
            if (!cur) {
                const bEl = getActiveBoardEl();
                const r = bEl?.getBoundingClientRect?.();
                if (!r || !r.width || !r.height) { SimCursor.ensureIdle(); return; }
                cur = {
                    x: r.left + r.width * (0.38 + Math.random() * 0.28),
                    y: r.top + r.height * (0.58 + Math.random() * 0.28),
                    at: performance.now()
                };
                state._simMouse = cur;
                SimCursor.move(cur.x, cur.y, false);
            }
            const target = SimCursor.pickIdleTarget(cur);
            if (!target || Math.hypot(target.x - cur.x, target.y - cur.y) < 3) {
                SimCursor.ensureIdle();
                return;
            }
            const dx = target.x - cur.x, dy = target.y - cur.y;
            const dist = Math.hypot(dx, dy);
            const nx = -dy / dist, ny = dx / dist;
            const arc = (Math.random() - 0.5) * Math.min(24, dist * 0.22);
            const cx = (cur.x + target.x) / 2 + nx * arc;
            const cy = (cur.y + target.y) / 2 + ny * arc;
            const dur = Math.min(880, Math.max(240, 210 + dist * 2.1 + Math.random() * 180));
            const alpha = 0.76 + Math.random() * 0.12;
            let t0 = null, prevTs = null;

            const step = (now) => {
                if (SimCursor.active || SimCursor.dragging || SimCursor._attempt || document.hidden || isPuzzlePage() || !isSimMouseOn() || !isActiveGameInProgress()) {
                    SimCursor._idleRaf = 0;
                    return;
                }
                if (t0 === null) { t0 = now; prevTs = now; }
                const dt = now - prevTs;
                prevTs = now;
                const u = Math.min(1, (now - t0) / dur);
                const w = Math.pow(u, alpha);
                const s = w * w * w * (10 + w * (-15 + 6 * w));
                const omt = 1 - s;
                const ou = SimCursor._stepOU(dt, 0.45, 55);
                const env = u < 0.96 ? Math.sin(Math.PI * u) : 0;
                const x = omt * omt * cur.x + 2 * omt * s * cx + s * s * target.x + ou.x * env;
                const y = omt * omt * cur.y + 2 * omt * s * cy + s * s * target.y + ou.y * env;
                state._simMouse = { x, y, at: now };
                SimCursor.move(x, y, false);
                SimCursor.emitGentleBoardMove(x, y);
                if (u < 1) {
                    SimCursor._idleRaf = requestAnimationFrame(step);
                } else {
                    SimCursor._idleRaf = 0;
                    SimCursor.ensureIdle();
                }
            };
            SimCursor._idleRaf = requestAnimationFrame(step);
        }, delay);
    },
    move: (x, y, isSimulated = false) => {
        const sRoot = SimCursor.ensureLayer();
        const el = state.ui?.simCursor;
        if (!el || !sRoot) return;
        const eff = getEffectiveMouseSettings();
        const hiddenCur = isPuzzlePage() || !isSimMouseOn() || isSilentOn() || isOverlayHidden("studioMouse") || document.hidden;
        if (!Number.isFinite(x) || !Number.isFinite(y) || hiddenCur) {
            if (hiddenCur) el.style.display = "none";
            if (typeof MouseMods !== "undefined") MouseMods._lastTrailPt = null;
            return;
        }
        if (typeof MouseMods !== "undefined") MouseMods.applyStyle();
        el.style.display = eff.mmShape === "hidden" ? "none" : "block";
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        const now = performance.now();
        if (isSimulated) {
            if ((now - SimCursor._lastTrailAt) >= 12) {
                SimCursor._lastTrailAt = now;
                if (typeof MouseMods !== "undefined") MouseMods.spawnTrail(sRoot, x, y);
            }
        } else if (typeof MouseMods !== "undefined") {
            MouseMods._lastTrailPt = null;
        }
    },
    coastFrom: (pt, dirX, dirY) => {
        SimCursor.cancelCoast();
        SimCursor.cancelIdle();
        SimCursor._lastMoveEndAt = performance.now();
        SimCursor._preAimedFen = "";
        if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y) || document.hidden || isPuzzlePage() || !isSimMouseOn()) return;
        const len = Math.hypot(dirX || 0, dirY || 0) || 1;
        const ux = (dirX || 0) / len, uy = (dirY || 0) / len;
        const px = -uy, py = ux;
        const driftMag = Math.min(24, Math.max(4, SimCursor._logNorm(11, 0.38)));
        const sideMag = SimCursor._gauss() * 4.5 + SimCursor._handSide * 2.5;
        const endX = Math.max(8, Math.min(window.innerWidth - 8, pt.x + ux * driftMag + px * sideMag));
        const endY = Math.max(8, Math.min(window.innerHeight - 8, pt.y + uy * driftMag + py * sideMag));
        const dur = 75 + Math.random() * 85;
        let t0 = null, prevTs = null;
        const step = (ts) => {
            if (SimCursor.active || isPuzzlePage() || !isSimMouseOn()) { SimCursor._coastRaf = 0; return; }
            const now = Number.isFinite(ts) ? ts : performance.now();
            if (t0 === null) { t0 = now; prevTs = now; }
            const dt = now - prevTs;
            prevTs = now;
            const u = Math.max(0, Math.min(1, (now - t0) / dur));
            const ease = 1 - Math.pow(1 - u, 3.2);
            const ou = SimCursor._stepOU(dt, 0.35, 50);
            const fade = 1 - u;
            const x = pt.x + (endX - pt.x) * ease + ou.x * fade;
            const y = pt.y + (endY - pt.y) * ease + ou.y * fade;
            if (Number.isFinite(x) && Number.isFinite(y)) {
                state._simMouse = { x, y, at: now };
                SimCursor.move(x, y, false);
                SimCursor.emitGentleBoardMove(x, y);
            }
            if (u < 1) SimCursor._coastRaf = requestAnimationFrame(step);
            else {
                SimCursor._coastRaf = 0;
                SimCursor.ensureIdle();
            }
        };
        SimCursor._coastRaf = requestAnimationFrame(step);
    },
    setDragging: (dragging) => {
        SimCursor.dragging = Boolean(dragging);
        if (typeof MouseMods !== "undefined") {
            MouseMods._lastTrailPt = null;
            if (SimCursor.dragging && state._simMouse) MouseMods.spawnClickRipple(state._simMouse.x, state._simMouse.y);
        }
        const el = state.ui?.simCursor;
        if (!el) return;
        el.classList.toggle("dragging", SimCursor.dragging);
    },
    hide: () => {
        SimCursor.abortAttempt();
        SimCursor._moveGen = (SimCursor._moveGen || 0) + 1;
        SimCursor._preAimGen = (SimCursor._preAimGen || 0) + 1;
        SimCursor._preAimedFen = "";
        SimCursor._attemptFen = "";
        SimCursor.active = false;
        SimCursor.cancelCoast();
        SimCursor.cancelIdle();
        SimCursor.dragging = false;
        if (typeof MouseMods !== "undefined") MouseMods._lastTrailPt = null;
        const el = state.ui?.simCursor;
        if (el) {
            el.classList.remove("dragging");
            el.style.display = "none";
        }
        if (state._simCursorShadow) {
            state._simCursorShadow.querySelectorAll(".sim-cursor-trail").forEach(d => d.remove());
        }
    }
};

Object.assign(exports, {
    SimCursor
});
