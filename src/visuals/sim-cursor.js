const { RT } = require("../core/runtime.js");
const { state, settings } = require("../core/state.js");
const { CONFIG, _pageWin, isCgSite, isPuzzlePage, isSimMouseOn, isSilentOn, getActiveGame, isBoardFlipped } = require("../core/config.js");
const { fenToBoard64 } = require("../chess/board-fen.js");
const { ChessMini } = require("../chess/chess-mini.js");
const { readRawClocks } = require("../analysis/clocks.js");
const { isOverlayHidden } = require("../features/cosmetics-streamer.js");
const { MouseMods, getEffectiveMouseSettings } = require("../features/studio-mods.js");
const { isActiveGameInProgress } = require("./visual-manager.js");
const isUserTurn = (...args) => require("../analysis/dispatch.js").isUserTurn(...args);
const dispatchCurvedMouseSteps = (...args) => require("../automation/hover-premove.js").dispatchCurvedMouseSteps(...args);
const getActiveBoardEl = (...args) => require("../automation/hover-premove.js").getActiveBoardEl(...args);
const getOffBoardCancelPt = (...args) => require("../automation/hover-premove.js").getOffBoardCancelPt(...args);
const dispatchBoardHoverPress = (...args) => require("../automation/hover-premove.js").dispatchBoardHoverPress(...args);
const dispatchBoardHoverMove = (...args) => require("../automation/hover-premove.js").dispatchBoardHoverMove(...args);
const dispatchBoardHoverRelease = (...args) => require("../automation/hover-premove.js").dispatchBoardHoverRelease(...args);
const dispatchRightClickEvent = (...args) => require("../automation/hover-premove.js").dispatchRightClickEvent(...args);
const deselectBoardSelection = (...args) => require("../automation/hover-premove.js").deselectBoardSelection(...args);

// --- BIOMECHANICAL HUMAN MOUSE & THINKING-MARKING SIMULATION ENGINE ---
// Implements:
//   * Continuous zero-teleport live cursor kinematics (position + velocity carryover)
//   * Coupled wrist/forearm pivot curvature blended by movement distance & handedness
//   * Asymmetric minimum-jerk velocity skew (early peak, visual-feedback braking tail)
//   * Meyer overlapping corrective submovements (0/1/2 stages scaled by perf preset)
//   * Harris-Wolpert signal-dependent motor noise (variance proportional to velocity)
//   * Dual-band physiological tremor (7.8-12.5 Hz + 1.4-2.8 Hz postural/respiratory)
//   * Correlated 2D Ornstein-Uhlenbeck velocity drift with low-pass inertia filtering
//   * Fitts's law effective-width ID + session fatigue + clock-pressure adrenaline curve
//   * Performance-coupled adaptive HID polling cadence & sub-pixel quantization
//   * Zero-teleport curved right-click square highlighting & temporary tactical arrows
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
    _markGen: 0,
    _activeMark: null,
    _markTimer: 0,
    _drawnMarksFen: "",
    _drawnMarksCount: 0,
    _nextMarkAt: 0,
    _nextOppMarkAt: 0,
    _markBranchIdx: 0,
    _lastMoveEndAt: 0,
    _lastEvtPt: null,
    _vx: 0,
    _vy: 0,
    _ouX: 0,
    _ouY: 0,
    _ouSlowX: 0,
    _ouSlowY: 0,
    _sessionMoveCount: 0,
    _sessionStartAt: performance.now(),
    _handSide: (Math.random() < 0.85 ? 1 : -1),
    _chromeY: 76 + Math.floor(Math.random() * 24),
    _ctxMenuBlocker: null,

    _gauss: () => {
        const u1 = Math.max(1e-7, Math.random());
        const u2 = Math.random();
        return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    },
    _logNorm: (median, sigma) => median * Math.exp(sigma * SimCursor._gauss()),
    _clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),

    getPerfProfile: () => {
        const p = settings.localPerfPreset || "standard";
        if (p === "low") {
            return {
                tier: "low",
                maxSubmovements: 0,
                pollMinMs: 18,
                pollSpanMs: 8,
                tremorGain: 0.55,
                dualTremor: false,
                signalNoise: 0.15,
                maxMarkings: 0,
                allowCuriosity: false,
                idleScale: 1.55,
                trailStepScale: 1.7
            };
        }
        if (p === "high") {
            return {
                tier: "high",
                maxSubmovements: 2,
                pollMinMs: 6,
                pollSpanMs: 6,
                tremorGain: 1.15,
                dualTremor: true,
                signalNoise: 0.45,
                maxMarkings: 8,
                allowCuriosity: true,
                idleScale: 0.9,
                trailStepScale: 0.85
            };
        }
        return {
            tier: "standard",
            maxSubmovements: 1,
            pollMinMs: 11,
            pollSpanMs: 7,
            tremorGain: 1.0,
            dualTremor: true,
            signalNoise: 0.30,
            maxMarkings: 4,
            allowCuriosity: true,
            idleScale: 1.0,
            trailStepScale: 1.0
        };
    },

    // Session fatigue & clock-pressure adrenaline modulators
    getBiomechanicalContext: () => {
        const mins = Math.max(0, (performance.now() - (SimCursor._sessionStartAt || performance.now())) / 60000);
        const fatigue = Math.min(1, Math.max(0, mins * 0.018 + (SimCursor._sessionMoveCount || 0) * 0.004));
        let pressure = 0;
        try {
            const g = getActiveGame();
            const clk = g ? readRawClocks(g) : null;
            if (clk) {
                const side = (state.lastSentFEN?.split(" ")[1] || "w");
                const myMs = side === "w" ? clk.wMs : clk.bMs;
                const effMs = myMs + (clk.metaIncMs || 0) * 14;
                if (effMs < 45000) pressure = SimCursor._clamp(1 - effMs / 45000, 0, 1);
            }
        } catch (_) {}
        return {
            fatigue,
            pressure,
            // Under time pressure: faster ballistic speed, tighter arc, less overshoot, slightly elevated tremor.
            speedFactor: 1 + pressure * 0.55 - fatigue * 0.08,
            arcFactor: 1 - pressure * 0.28 + fatigue * 0.06,
            overshootFactor: 1 - pressure * 0.45 + fatigue * 0.14,
            tremorFactor: 1 + pressure * 0.32 + fatigue * 0.22,
            dwellFactor: 1 - pressure * 0.48 + fatigue * 0.08
        };
    },

    _stepOU: (dtMs, sigma = 0.75, tauMs = 42) => {
        const dt = SimCursor._clamp(dtMs || 16, 1, 60);
        const decay = Math.exp(-dt / tauMs);
        const diff = sigma * Math.sqrt(Math.max(0, 1 - decay * decay));
        SimCursor._ouX = SimCursor._ouX * decay + SimCursor._gauss() * diff;
        SimCursor._ouY = SimCursor._ouY * decay + SimCursor._gauss() * diff;
        return { x: SimCursor._ouX, y: SimCursor._ouY };
    },

    _stepSlowOU: (dtMs, sigma = 0.55, tauMs = 240) => {
        const dt = SimCursor._clamp(dtMs || 16, 1, 80);
        const decay = Math.exp(-dt / tauMs);
        const diff = sigma * Math.sqrt(Math.max(0, 1 - decay * decay));
        SimCursor._ouSlowX = SimCursor._ouSlowX * decay + SimCursor._gauss() * diff;
        SimCursor._ouSlowY = SimCursor._ouSlowY * decay + SimCursor._gauss() * diff;
        return { x: SimCursor._ouSlowX, y: SimCursor._ouSlowY };
    },

    resetSession: () => {
        SimCursor._sessionMoveCount = 0;
        SimCursor._sessionStartAt = performance.now();
        SimCursor._drawnMarksFen = "";
        SimCursor._drawnMarksCount = 0;
        SimCursor._nextMarkAt = 0;
        SimCursor._nextOppMarkAt = 0;
        SimCursor._markBranchIdx = 0;
    },

    // Returns the continuous live cursor position; NEVER teleports back to real mouse mid-session.
    getLivePt: (boardEl = null) => {
        if (state._simMouse && Number.isFinite(state._simMouse.x) && Number.isFinite(state._simMouse.y)) {
            return { x: state._simMouse.x, y: state._simMouse.y };
        }
        const b = boardEl || getActiveBoardEl();
        const rect = b?.getBoundingClientRect?.();
        if (rect && rect.width > 0 && rect.height > 0) {
            const x = rect.left + rect.width * (SimCursor._handSide >= 0 ? (0.56 + Math.random() * 0.24) : (0.20 + Math.random() * 0.24));
            const y = rect.top + rect.height * (0.58 + Math.random() * 0.24);
            state._simMouse = { x, y, at: performance.now() };
            return { x, y };
        }
        const fallback = (state._lastMouse && Number.isFinite(state._lastMouse.x) && Number.isFinite(state._lastMouse.y))
            ? { x: state._lastMouse.x, y: state._lastMouse.y }
            : { x: Math.round((window.innerWidth || 1280) * 0.52), y: Math.round((window.innerHeight || 720) * 0.56) };
        state._simMouse = { x: fallback.x, y: fallback.y, at: performance.now() };
        return fallback;
    },

    makeMouseInit: (x, y, btns = 0, bubble = true, extra = null) => {
        const cx = Number.isFinite(x) ? x : 0;
        const cy = Number.isFinite(y) ? y : 0;
        const prev = SimCursor._lastEvtPt;
        // Guard movementX/Y against impossible single-frame jumps
        const rawMx = prev ? Math.round(cx - prev.x) : 0;
        const rawMy = prev ? Math.round(cy - prev.y) : 0;
        const mx = SimCursor._clamp(rawMx, -180, 180);
        const my = SimCursor._clamp(rawMy, -180, 180);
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
            button: extra?.button ?? 0,
            buttons: btns,
            shiftKey: Boolean(extra?.shiftKey),
            altKey: Boolean(extra?.altKey),
            ctrlKey: Boolean(extra?.ctrlKey),
            metaKey: Boolean(extra?.metaKey)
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

    _installContextMenuBlocker: () => {
        if (SimCursor._ctxMenuBlocker) return;
        const fn = (ev) => {
            if (!RT.syntheticRightDrag && !ev._sfSim) return;
            if (ev.cancelable) ev.preventDefault();
            ev.stopImmediatePropagation?.();
        };
        SimCursor._ctxMenuBlocker = fn;
        try { window.addEventListener("contextmenu", fn, { capture: true, passive: false }); } catch (_) {}
    },
    _removeContextMenuBlocker: () => {
        if (!SimCursor._ctxMenuBlocker) return;
        const fn = SimCursor._ctxMenuBlocker;
        SimCursor._ctxMenuBlocker = null;
        try { window.removeEventListener("contextmenu", fn, true); } catch (_) {}
    },

    sqToClientPt: (sq, spread = 0.52, fromPt = null, fast = false, maxFrac = 0.30) => {
        const boardEl = getActiveBoardEl();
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
                const edgePull = fast ? 0.10 : 0.045;
                biasX = -(dx / d) * sqW * edgePull;
                biasY = -(dy / d) * sqH * edgePull;
            }
        }
        const sig = spread * 0.25;
        const ox = SimCursor._clamp(SimCursor._gauss() * sig * sqW + biasX, -maxFrac * sqW, maxFrac * sqW);
        const oy = SimCursor._clamp(SimCursor._gauss() * sig * sqH + biasY, -maxFrac * sqH, maxFrac * sqH);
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
                    transition: transform 0.12s ease, opacity 0.12s ease, border-color 0.12s ease;
                }
                #simCursor.dragging .sim-ring {
                    transform: scale(1.1);
                    opacity: 0.9;
                }
                #simCursor.marking .sim-ring {
                    transform: scale(0.95);
                    opacity: 0.8;
                    border-color: #3fb950;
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
                #simCursor.marking svg {
                    transform: scale(0.93);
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
        if (state._uiDragging || state._panelResizeActive || !isSimMouseOn()) return;
        const now = performance.now();
        const perf = SimCursor.getPerfProfile();
        const minGap = perf.tier === "low" ? 55 : (perf.tier === "high" ? 26 : 36);
        if ((now - SimCursor._lastBoardMoveAt) < minGap) return;
        SimCursor._lastBoardMoveAt = now;
        const boardEl = getActiveBoardEl();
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
        const boardEl = getActiveBoardEl();
        if (!boardEl) return null;
        const rect = boardEl.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        const sqW = rect.width / 8;
        const clampPt = (x, y) => ({
            x: SimCursor._clamp(x, rect.left - 16, rect.right + 16),
            y: SimCursor._clamp(y, rect.top - 16, rect.bottom + 16)
        });

        const game = getActiveGame();
        const isTurn = Boolean(game && isUserTurn(game));
        const remWait = state.moveTargetTime ? (state.moveTargetTime - performance.now()) : 0;
        const justMoved = (performance.now() - (SimCursor._lastMoveEndAt || 0)) < 1200;
        const roll = Math.random();

        if (justMoved && !isTurn && roll < 0.72) {
            const restX = rect.left + rect.width * (SimCursor._handSide >= 0 ? (0.46 + Math.random() * 0.44) : (0.10 + Math.random() * 0.44));
            const restY = rect.top + rect.height * (0.60 + Math.random() * 0.34);
            return clampPt(restX, restY);
        }

        if (isTurn && remWait > 800 && state.currentBestMove && roll < 0.50) {
            const candSq = (roll < 0.17 && state.lastCandidates?.[1]?.move)
                ? state.lastCandidates[1].move.slice(0, 2)
                : (roll < 0.30 ? state.currentBestMove.slice(2, 4) : state.currentBestMove.slice(0, 2));
            const pt = SimCursor.sqToClientPt(candSq, 0.78, cur, false);
            if (pt) return clampPt(pt.x, pt.y);
        }

        if (roll < 0.34 && state.oppLastTo) {
            const pt = SimCursor.sqToClientPt(state.oppLastTo, 0.85, cur, false);
            if (pt) return clampPt(pt.x, pt.y);
        }

        // Visual reading saccade around central board tension
        if (roll < 0.54) {
            const centerSqs = ["d4", "e4", "d5", "e5", "c4", "f4", "c5", "f5"];
            const sq = centerSqs[Math.floor(Math.random() * centerSqs.length)];
            const pt = SimCursor.sqToClientPt(sq, 0.9, cur, false);
            if (pt) return clampPt(pt.x, pt.y);
        }

        if (roll < 0.76) {
            const zoneX = rect.left + rect.width * (0.22 + Math.random() * 0.58);
            const zoneY = rect.top + rect.height * (0.54 + Math.random() * 0.38);
            return clampPt(zoneX, zoneY);
        }

        const angle = Math.random() * Math.PI * 2;
        const dist = SimCursor._clamp(12 + Math.random() * 38, 8, sqW * 1.15);
        return clampPt(cur.x + Math.cos(angle) * dist, cur.y + Math.sin(angle) * dist);
    },

    preAim: (bestMove, candidates, remMs, fen) => {
        SimCursor.cancelIdle();
        if (state._panelResizeActive || !isSimMouseOn() || isPuzzlePage() || document.hidden || SimCursor.active || SimCursor.dragging || SimCursor._attempt || SimCursor._activeMark || state._hoverState) return;
        const boardEl = getActiveBoardEl();
        if (!boardEl) return;
        const rect = boardEl.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const sqW = rect.width / 8;
        const curStart = SimCursor.getLivePt(boardEl);
        const fromSq = bestMove.slice(0, 2);
        const targetPt = SimCursor.sqToClientPt(fromSq, 0.50, curStart, false);
        if (!targetPt) return;
        if (Math.hypot(targetPt.x - curStart.x, targetPt.y - curStart.y) < sqW * 0.42) return;

        const paGen = (SimCursor._preAimGen = (SimCursor._preAimGen || 0) + 1);
        const isScr = Boolean(state.searchTrace?.isScramble);
        const altSq = (!isScr && remMs > 760 && Array.isArray(candidates) && candidates[1]?.move && candidates[1].move.slice(0, 2) !== fromSq && Math.random() < 0.32)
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
            if (paGen !== SimCursor._preAimGen || !isSimMouseOn() || state.lastSentFEN !== fen || SimCursor._activeMark) return;
            dispatchCurvedMouseSteps(startP, endP, durMs, fireHover, null, null, { kind: "preaim" });
        };

        if (altSq) {
            const altPt = SimCursor.sqToClientPt(altSq, 0.72, curStart, false);
            if (altPt) {
                const d1 = Math.hypot(altPt.x - curStart.x, altPt.y - curStart.y);
                const dur1 = SimCursor._clamp(95 + d1 * 0.58, 115, 270);
                dispatchCurvedMouseSteps(curStart, altPt, dur1, fireHover, () => {
                    if (paGen !== SimCursor._preAimGen || !isSimMouseOn() || state.lastSentFEN !== fen || SimCursor._activeMark) return;
                    const pauseMs = Math.round(SimCursor._clamp(SimCursor._logNorm(160, 0.30), 90, 290));
                    setTimeout(() => {
                        const liveNow = SimCursor.getLivePt(boardEl);
                        const finalPt = SimCursor.sqToClientPt(fromSq, 0.50, liveNow, false) || targetPt;
                        const d2 = Math.hypot(finalPt.x - liveNow.x, finalPt.y - liveNow.y);
                        const dur2 = SimCursor._clamp(90 + d2 * 0.56, 110, 280);
                        goTarget(liveNow, finalPt, dur2);
                    }, pauseMs);
                }, null, { kind: "preaim" });
                return;
            }
        }
        const dist = Math.hypot(targetPt.x - curStart.x, targetPt.y - curStart.y);
        const dur = SimCursor._clamp(110 + dist * 0.65, 130, 350);
        goTarget(curStart, targetPt, dur);
    },

    // --- ZERO-TELEPORT RIGHT-CLICK SQUARE HIGHLIGHTING & TEMPORARY ARROW DRAWING ---
    abortMarkings: () => {
        SimCursor._markGen = (SimCursor._markGen || 0) + 1;
        if (SimCursor._markTimer) { clearTimeout(SimCursor._markTimer); SimCursor._markTimer = 0; }
        const mk = SimCursor._activeMark;
        if (!mk) return;
        mk.aborted = true;
        SimCursor._activeMark = null;
        const el = state.ui?.simCursor;
        if (el) el.classList.remove("marking");
        if (mk.pressed && mk.boardEl) {
            mk.pressed = false;
            const livePt = SimCursor.getLivePt(mk.boardEl);
            const relPt = mk.isArrow ? livePt : (mk.fromPt || livePt);
            try {
                dispatchRightClickEvent(mk.boardEl, "up", relPt, mk.mods || {}, mk.toSq || mk.fromSq);
            } catch (_) {}
        }
        RT.syntheticRightDrag = false;
        SimCursor._removeContextMenuBlocker();
        SimCursor.active = false;
    },

    clearThinkMarkings: (boardEl = null, opts = {}) => {
        if (!state._simThinkingMarked) return;
        state._simThinkingMarked = false;
        SimCursor._drawnMarksFen = "";
        SimCursor._drawnMarksCount = 0;
        const b = boardEl || getActiveBoardEl();
        if (!b) return;
        if (!isCgSite()) {
            // Preserve nativeArrow best-move arrow if enabled.
            if (settings.visualType !== "nativeArrow") {
                try { b.game?.markings?.removeAll?.(); } catch (_) {}
            } else {
                try {
                    const mk = b.game?.markings;
                    if (typeof mk?.getAll === "function" && typeof mk?.removeOne === "function") {
                        for (const m of (mk.getAll() || [])) {
                            if (!m?.tags?.some?.(t => String(t).startsWith("vis-"))) mk.removeOne(m.key ?? m);
                        }
                    }
                } catch (_) {}
            }
            return;
        }
        // On Lichess, left-clicking an empty square safely dismisses user right-click shapes without leaving a selection.
        if (opts?.skipDomClear) return;
        try {
            const hasShapes = b.ownerDocument?.querySelector("svg.cg-shapes g g, svg.cg-shapes line, svg.cg-shapes circle");
            if (!hasShapes) return;
            const rawFen = state.lastSeenFEN || state.lastSentFEN || "";
            const b64 = rawFen ? fenToBoard64(rawFen) : null;
            if (!b64) return;
            // Pick a quiet empty edge square on the board.
            let safeSq = null;
            for (const cand of ["a4", "h4", "a5", "h5", "b4", "g4", "a3", "h3"]) {
                const idx = (8 - parseInt(cand[1], 10)) * 8 + (cand.charCodeAt(0) - 97);
                if (b64[idx] === ".") { safeSq = cand; break; }
            }
            if (!safeSq) return;
            const pt = SimCursor.sqToClientPt(safeSq, 0.25, null, true, 0.22);
            if (!pt) return;
            dispatchBoardHoverPress(b, pt, safeSq);
            dispatchBoardHoverRelease(b, pt, null);
        } catch (_) {}
    },

    _plainMarkMods: () => ({ shiftKey: false, altKey: false }),

    _sqIdxToName: (idx) => String.fromCharCode(97 + (idx % 8)) + (8 - Math.floor(idx / 8)),

    _pieceAttackedTargets: (b64, fromSq, enemyIsWhite) => {
        if (!b64 || !fromSq || fromSq.length < 2) return [];
        const r0 = 8 - parseInt(fromSq[1], 10), f0 = fromSq.charCodeAt(0) - 97;
        if (r0 < 0 || r0 > 7 || f0 < 0 || f0 > 7) return [];
        const raw = b64[r0 * 8 + f0];
        if (!raw || raw === ".") return [];
        const p = raw.toLowerCase();
        const isEnemy = (ch) => ch !== "." && (enemyIsWhite ? ch === ch.toUpperCase() : ch === ch.toLowerCase());
        const pVals = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 10 };
        const hits = [];
        const check = (rr, ff) => {
            if (rr < 0 || rr > 7 || ff < 0 || ff > 7) return false;
            const c = b64[rr * 8 + ff];
            if (isEnemy(c)) hits.push({ sq: SimCursor._sqIdxToName(rr * 8 + ff), val: pVals[c.toLowerCase()] || 1 });
            return c !== ".";
        };
        if (p === "p") {
            const dr = enemyIsWhite ? 1 : -1;
            check(r0 + dr, f0 - 1); check(r0 + dr, f0 + 1);
        } else if (p === "n") {
            for (const [dr, df] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) check(r0 + dr, f0 + df);
        } else if (p === "k") {
            for (let dr = -1; dr <= 1; dr++) for (let df = -1; df <= 1; df++) if (dr || df) check(r0 + dr, f0 + df);
        } else {
            const dirs = [];
            if (p === "b" || p === "q") dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
            if (p === "r" || p === "q") dirs.push([-1,0],[1,0],[0,-1],[0,1]);
            for (const [dr, df] of dirs) {
                let rr = r0 + dr, ff = f0 + df;
                while (rr >= 0 && rr <= 7 && ff >= 0 && ff <= 7) {
                    if (check(rr, ff)) break;
                    rr += dr; ff += df;
                }
            }
        }
        return hits.sort((a, b) => b.val - a.val);
    },

    _mkStep: (fromSq, toSq, fast = false) => ({
        fromSq,
        toSq,
        mods: SimCursor._plainMarkMods(),
        dwellMs: Math.round(SimCursor._clamp(SimCursor._logNorm(fast ? 52 : 70, 0.28), 34, 120))
    }),

    _buildMarkingPlan: (bestMove, candidates, remMs) => {
        const perf = SimCursor.getPerfProfile();
        if (perf.maxMarkings <= 0 || !bestMove || bestMove.length < 4) return [];
        const plan = [];
        const seen = new Set();
        const pushUnique = (fromSq, toSq, fast = false) => {
            if (!fromSq || !toSq || fromSq.length !== 2 || toSq.length !== 2) return;
            const k = `${fromSq}>${toSq}`;
            if (seen.has(k) || plan.length >= perf.maxMarkings) return;
            seen.add(k);
            plan.push(SimCursor._mkStep(fromSq, toSq, fast));
        };

        const fenNow = state.lastSentFEN || state.lastSeenFEN || "";
        const side = (fenNow.split(" ")[1] || "w");
        const cands = Array.isArray(candidates) ? candidates.filter(c => c?.move && c.move.length >= 4) : [];
        const pv = Array.isArray(state.currentPV) ? state.currentPV.filter(m => typeof m === "string" && m.length >= 4) : [];
        const oppSq = (state.oppLastTo && state.oppLastTo.length === 2) ? state.oppLastTo : null;
        const maxSteps = remMs >= 3000 ? perf.maxMarkings : (remMs >= 1700 ? Math.min(perf.maxMarkings, 5) : (remMs >= 1050 ? Math.min(perf.maxMarkings, 3) : 2));
        const fast = remMs < 2200;
        const branchIdx = SimCursor._markBranchIdx = (SimCursor._markBranchIdx || 0) + 1;

        // Rotate calculation styles — ALL single-color (plain right-click, no Shift/Alt).
        const mode = (branchIdx % 4 === 0 && pv.length < 2) ? 2 : (branchIdx % 4);
        if (mode === 0 && pv.length >= 2) {
            // Full chained PV calculation (our move -> opp reply -> follow-up -> counter)
            const pvCap = Math.min(maxSteps, Math.min(pv.length, 5));
            for (let i = 0; i < pvCap; i++) pushUnique(pv[i].slice(0, 2), pv[i].slice(2, 4), fast);
            const endSq = pv[Math.min(pvCap - 1, pv.length - 1)]?.slice(2, 4);
            if (endSq && plan.length < maxSteps) pushUnique(endSq, endSq, fast);
        } else if (mode === 1 && cands.length >= 2) {
            // Compare top candidate ideas and trace each candidate's immediate post-move target
            const altIdx = Math.min(cands.length - 1, 1 + (branchIdx % Math.max(1, Math.min(3, cands.length - 1))));
            const chosenCands = [cands[altIdx], cands[0], ...cands.slice(1, 4)].filter(Boolean);
            for (const c of chosenCands) {
                if (plan.length >= maxSteps) break;
                pushUnique(c.move.slice(0, 2), c.move.slice(2, 4), fast);
                if (fenNow && plan.length < maxSteps) {
                    try {
                        const cm = new ChessMini(fenNow);
                        if (cm.moveUCI(c.move)) {
                            const hits = SimCursor._pieceAttackedTargets(cm.b, c.move.slice(2, 4), side !== "w");
                            if (hits.length) pushUnique(c.move.slice(2, 4), hits[0].sq, fast);
                            else if (Math.random() < 0.45) pushUnique(c.move.slice(2, 4), c.move.slice(2, 4), fast);
                        }
                    } catch (_) {}
                }
            }
        } else if (mode === 2 && fenNow) {
            // Post-move tactical threat, fork & battery scan via ChessMini
            const srcMove = (cands[1]?.move && Math.random() < 0.35) ? cands[1].move : bestMove;
            pushUnique(srcMove.slice(0, 2), srcMove.slice(2, 4), fast);
            try {
                const cm = new ChessMini(fenNow);
                if (cm.moveUCI(srcMove)) {
                    const targets = SimCursor._pieceAttackedTargets(cm.b, srcMove.slice(2, 4), side !== "w").slice(0, 3);
                    for (const t of targets) {
                        if (plan.length >= maxSteps) break;
                        pushUnique(srcMove.slice(2, 4), t.sq, fast);
                    }
                    if (targets.length && plan.length < maxSteps) pushUnique(targets[0].sq, targets[0].sq, fast);
                }
            } catch (_) {}
            if (oppSq && plan.length < maxSteps) pushUnique(oppSq, oppSq, fast);
            const fallbackCap = Math.min(maxSteps, 4);
            if (plan.length < fallbackCap && srcMove === bestMove && pv.length >= 2) {
                for (let i = 1; i < pv.length && plan.length < fallbackCap && i <= 3; i++) {
                    pushUnique(pv[i].slice(0, 2), pv[i].slice(2, 4), fast);
                }
            }
            if (plan.length < fallbackCap) {
                for (const c of cands) {
                    if (plan.length >= fallbackCap) break;
                    pushUnique(c.move.slice(0, 2), c.move.slice(2, 4), fast);
                }
            }
        } else {
            // Mixed tactical scan: opp threat -> bestMove -> PV continuation -> alt ideas
            if (oppSq) pushUnique(oppSq, oppSq, fast);
            pushUnique(bestMove.slice(0, 2), bestMove.slice(2, 4), fast);
            if (pv[1] && plan.length < maxSteps) pushUnique(pv[1].slice(0, 2), pv[1].slice(2, 4), fast);
            if (pv[2] && plan.length < maxSteps) pushUnique(pv[2].slice(0, 2), pv[2].slice(2, 4), fast);
            if (cands[1]?.move && plan.length < maxSteps) pushUnique(cands[1].move.slice(0, 2), cands[1].move.slice(2, 4), fast);
            if (cands[2]?.move && plan.length < maxSteps) pushUnique(cands[2].move.slice(0, 2), cands[2].move.slice(2, 4), fast);
        }

        return plan.slice(0, maxSteps);
    },

    _buildOppMarkingPlan: (cleanFen) => {
        const perf = SimCursor.getPerfProfile();
        if (perf.maxMarkings <= 0 || !cleanFen) return [];
        const plan = [];
        const seen = new Set();
        const maxSteps = Math.min(perf.maxMarkings, perf.tier === "high" ? (3 + Math.floor(Math.random() * 5)) : (2 + Math.floor(Math.random() * 3)));
        const pushUnique = (fromSq, toSq) => {
            if (!fromSq || !toSq || fromSq.length !== 2 || toSq.length !== 2) return;
            const k = `${fromSq}>${toSq}`;
            if (seen.has(k) || plan.length >= maxSteps) return;
            seen.add(k);
            plan.push(SimCursor._mkStep(fromSq, toSq, true));
        };

        const pv = Array.isArray(state.plannedPV) ? state.plannedPV.filter(m => typeof m === "string" && m.length >= 4) : [];
        const roll = Math.random();

        // 1) Planned opponent-response calculation line
        if (pv.length >= 2 && roll < 0.44) {
            const cap = Math.min(maxSteps, Math.min(pv.length, 4));
            for (let i = 0; i < cap; i++) pushUnique(pv[i].slice(0, 2), pv[i].slice(2, 4));
            const lastSq = pv[Math.min(cap - 1, pv.length - 1)]?.slice(2, 4);
            if (lastSq && plan.length < maxSteps) pushUnique(lastSq, lastSq);
            return plan;
        }

        let cm;
        try { cm = new ChessMini(cleanFen); } catch (_) { return []; }
        const legals = cm.genLegalMoves();
        if (!legals.length) return [];

        // 2) Speculative opponent threat calculation (if they play X -> I reply Y -> targets from Y)
        if (roll < 0.70) {
            const scored = legals.map(m => {
                let sc = Math.random() * 12;
                if (state.lastOurTo && m.to === state.lastOurTo) sc += 30;
                const cap = cm.b[m.toIdx];
                if (cap && cap !== ".") sc += 20;
                if (["d4","e4","d5","e5","c4","f4","c5","f5"].includes(m.to)) sc += 8;
                return { m, sc };
            }).sort((a, b) => b.sc - a.sc);
            const pick = scored[Math.floor(Math.random() * Math.min(4, scored.length))];
            if (pick) {
                pushUnique(pick.m.from, pick.m.to);
                try {
                    const cm2 = new ChessMini(cleanFen);
                    cm2.commitMove(pick.m);
                    const replies = cm2.genLegalMoves();
                    if (replies.length) {
                        const rPick = replies
                            .sort((a, b) => ((b.to === pick.m.to ? 25 : 0) + (cm2.b[b.toIdx] !== "." ? 15 : 0) + Math.random() * 10) - ((a.to === pick.m.to ? 25 : 0) + (cm2.b[a.toIdx] !== "." ? 15 : 0) + Math.random() * 10))[0];
                        if (rPick) {
                            pushUnique(rPick.from, rPick.to);
                            const cm3 = new ChessMini(cm2.fen());
                            cm3.commitMove(rPick);
                            const hits = SimCursor._pieceAttackedTargets(cm3.b, rPick.to, cm3.turn === "w").slice(0, 2);
                            for (const h of hits) pushUnique(rPick.to, h.sq);
                        }
                    }
                } catch (_) {}
                if (scored[1] && scored[1].m.to !== pick.m.to) pushUnique(scored[1].m.from, scored[1].m.to);
                if (plan.length < maxSteps && state.lastOurTo) pushUnique(state.lastOurTo, state.lastOurTo);
            }
            return plan;
        }

        // 3) Pure boredom waiting doodles: square clusters, knight hops, ray sweeps, or piece patrols
        const bStyle = Math.floor(Math.random() * 4);
        if (bStyle === 0) {
            const pool = Math.random() < 0.5
                ? ["d4", "e4", "d5", "e5", "c4", "f4", "c5", "f5"]
                : (() => {
                    const ekChar = state.playingAs === 2 ? "K" : "k";
                    const ekIdx = cm.b.indexOf(ekChar);
                    if (ekIdx < 0) return ["d4", "e4", "d5", "e5"];
                    const er = Math.floor(ekIdx / 8), ef = ekIdx % 8;
                    const ring = [];
                    for (let dr = -1; dr <= 1; dr++) for (let df = -1; df <= 1; df++) {
                        const rr = er + dr, ff = ef + df;
                        if (rr >= 0 && rr <= 7 && ff >= 0 && ff <= 7) ring.push(SimCursor._sqIdxToName(rr * 8 + ff));
                    }
                    return ring;
                })();
            for (const sq of pool.slice().sort(() => Math.random() - 0.5)) pushUnique(sq, sq);
        } else if (bStyle === 1) {
            const files = "abcdefgh";
            let f = 2 + Math.floor(Math.random() * 4), r = 3 + Math.floor(Math.random() * 3);
            for (let i = 0; i < maxSteps; i++) {
                const jumps = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]
                    .map(([dr, df]) => [r + dr, f + df])
                    .filter(([nr, nf]) => nr >= 1 && nr <= 8 && nf >= 0 && nf <= 7);
                if (!jumps.length) break;
                const [nr, nf] = jumps[Math.floor(Math.random() * jumps.length)];
                pushUnique(files[f] + r, files[nf] + nr);
                r = nr; f = nf;
            }
        } else if (bStyle === 2) {
            // Diagonal or file sweep doodle across key squares
            const files = "abcdefgh";
            const diag = Math.random() < 0.5;
            if (diag) {
                const startR = Math.random() < 0.5 ? 2 : 1;
                const len = Math.min(maxSteps, 4);
                for (let i = 0; i < len; i++) {
                    const r1 = startR + i, f1 = 1 + i;
                    const r2 = r1 + 1, f2 = f1 + 1;
                    if (r2 <= 8 && f2 <= 7) pushUnique(files[f1] + r1, files[f2] + r2);
                }
            } else {
                const col = 2 + Math.floor(Math.random() * 4);
                const rStart = Math.random() < 0.5 ? 2 : 7;
                const rEnd = rStart === 2 ? 7 : 2;
                pushUnique(files[col] + rStart, files[col] + rEnd);
                pushUnique(files[col] + rEnd, files[col] + rEnd);
            }
        } else {
            const myIsW = state.playingAs !== 2;
            const myPcs = [];
            for (let i = 0; i < 64; i++) {
                const ch = cm.b[i];
                if (ch === "." || ch.toLowerCase() === "p" || ch.toLowerCase() === "k") continue;
                if (myIsW ? ch === ch.toUpperCase() : ch === ch.toLowerCase()) myPcs.push(SimCursor._sqIdxToName(i));
            }
            if (myPcs.length) {
                const src = myPcs[Math.floor(Math.random() * myPcs.length)];
                const hits = SimCursor._pieceAttackedTargets(cm.b, src, !myIsW);
                if (hits.length) {
                    for (const h of hits.slice(0, maxSteps)) pushUnique(src, h.sq);
                } else {
                    for (const sq of myPcs.sort(() => Math.random() - 0.5).slice(0, maxSteps)) pushUnique(sq, sq);
                }
            }
        }
        return plan;
    },

    _executeMarkingPlan: (boardEl, plan, opts = {}) => {
        if (!boardEl || !Array.isArray(plan) || !plan.length) return;
        const allowDuringOpp = Boolean(opts.allowDuringOpp);
        const clearFirst = Boolean(opts.clearFirst);
        const onDone = opts.onDone || null;
        const stopAtMs = opts.stopAtMs || 0;

        SimCursor.cancelIdle();
        SimCursor.cancelCoast();
        const mkGen = (SimCursor._markGen = (SimCursor._markGen || 0) + 1);
        SimCursor._drawnMarksCount = 0;

        if (clearFirst && state._simThinkingMarked) {
            const safeToClearCg = !SimCursor.dragging && !state._hoverState && !state._premoveState;
            SimCursor.clearThinkMarkings(boardEl, { skipDomClear: isCgSite() && !safeToClearCg });
        }

        let stepIdx = 0;
        const finishAll = () => {
            if (mkGen === SimCursor._markGen && onDone) {
                try { onDone(); } catch (_) {}
            }
        };
        const runNextMark = () => {
            if (mkGen !== SimCursor._markGen || !isSimMouseOn() || !settings.simThinkMarkings || document.hidden) return;
            if (state._hoverState || SimCursor.dragging) return;
            if (!allowDuringOpp && stopAtMs && performance.now() > stopAtMs) { finishAll(); return; }
            if (allowDuringOpp && isUserTurn(getActiveGame())) { finishAll(); return; }
            if (stepIdx >= plan.length) { finishAll(); return; }

            const item = plan[stepIdx++];
            const curPt = SimCursor.getLivePt(boardEl);
            const p1 = SimCursor.sqToClientPt(item.fromSq, 0.36, curPt, false, 0.22);
            const isArrow = item.toSq !== item.fromSq;
            const p2 = isArrow ? SimCursor.sqToClientPt(item.toSq, 0.36, p1, false, 0.22) : p1;
            if (!p1 || !p2) { finishAll(); return; }

            const dToStart = Math.hypot(p1.x - curPt.x, p1.y - curPt.y);
            const moveDur = SimCursor._clamp(74 + dToStart * 0.42, 85, 240);
            const markObj = { boardEl, fromPt: p1, fromSq: item.fromSq, toSq: item.toSq, isArrow, mods: SimCursor._plainMarkMods(), pressed: false, aborted: false };
            SimCursor._activeMark = markObj;

            const hoverToStart = (x, y) => {
                try {
                    const ME = _pageWin.MouseEvent || MouseEvent;
                    const ev = new ME("mousemove", SimCursor.makeMouseInit(x, y, 0, true));
                    ev._sfSim = true;
                    boardEl.dispatchEvent(ev);
                } catch (_) {}
            };

            dispatchCurvedMouseSteps(curPt, p1, moveDur, hoverToStart, () => {
                if (mkGen !== SimCursor._markGen || markObj.aborted || !isSimMouseOn() || document.hidden) {
                    if (SimCursor._activeMark === markObj) SimCursor._activeMark = null;
                    return;
                }
                if (!allowDuringOpp && stopAtMs && performance.now() > stopAtMs) {
                    if (SimCursor._activeMark === markObj) SimCursor._activeMark = null;
                    finishAll();
                    return;
                }
                if (allowDuringOpp && isUserTurn(getActiveGame())) {
                    if (SimCursor._activeMark === markObj) SimCursor._activeMark = null;
                    finishAll();
                    return;
                }
                const el = state.ui?.simCursor;
                if (el) el.classList.add("marking");
                SimCursor._installContextMenuBlocker();
                RT.syntheticRightDrag = true;
                markObj.pressed = true;
                state._simThinkingMarked = true;
                SimCursor._drawnMarksCount++;
                dispatchRightClickEvent(boardEl, "down", p1, markObj.mods, item.fromSq);

                const betweenGap = () => Math.round(SimCursor._clamp(SimCursor._logNorm(135, 0.30), 70, 270));
                if (!isArrow) {
                    const slipPt = { x: p1.x + SimCursor._gauss() * 1.1, y: p1.y + 0.3 + Math.random() * 1.0 };
                    SimCursor._markTimer = setTimeout(() => {
                        SimCursor._markTimer = 0;
                        if (mkGen !== SimCursor._markGen || markObj.aborted) return;
                        markObj.pressed = false;
                        dispatchRightClickEvent(boardEl, "up", slipPt, markObj.mods, item.fromSq);
                        RT.syntheticRightDrag = false;
                        SimCursor._removeContextMenuBlocker();
                        if (el) el.classList.remove("marking");
                        if (SimCursor._activeMark === markObj) SimCursor._activeMark = null;
                        state._simMouse = { x: slipPt.x, y: slipPt.y, at: performance.now() };
                        if (stepIdx < plan.length && (allowDuringOpp || !stopAtMs || performance.now() < stopAtMs)) {
                            SimCursor._markTimer = setTimeout(runNextMark, betweenGap());
                        } else {
                            finishAll();
                        }
                    }, item.dwellMs);
                    return;
                }

                const dragDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
                const dragDur = SimCursor._clamp(88 + dragDist * 0.45, 96, 285);
                SimCursor._markTimer = setTimeout(() => {
                    SimCursor._markTimer = 0;
                    if (mkGen !== SimCursor._markGen || markObj.aborted) { SimCursor.abortMarkings(); return; }
                    dispatchCurvedMouseSteps(p1, p2, dragDur,
                        (x, y) => dispatchRightClickEvent(boardEl, "move", { x, y }, markObj.mods, ""),
                        () => {
                            if (mkGen !== SimCursor._markGen || markObj.aborted) { SimCursor.abortMarkings(); return; }
                            SimCursor._markTimer = setTimeout(() => {
                                SimCursor._markTimer = 0;
                                if (mkGen !== SimCursor._markGen || markObj.aborted) return;
                                markObj.pressed = false;
                                dispatchRightClickEvent(boardEl, "up", p2, markObj.mods, item.toSq);
                                RT.syntheticRightDrag = false;
                                SimCursor._removeContextMenuBlocker();
                                if (el) el.classList.remove("marking");
                                if (SimCursor._activeMark === markObj) SimCursor._activeMark = null;
                                state._simMouse = { x: p2.x, y: p2.y, at: performance.now() };
                                if (stepIdx < plan.length && (allowDuringOpp || !stopAtMs || performance.now() < stopAtMs)) {
                                    SimCursor._markTimer = setTimeout(runNextMark, betweenGap());
                                } else {
                                    finishAll();
                                }
                            }, item.dwellMs);
                        },
                        () => SimCursor.abortMarkings(),
                        { kind: "mark" }
                    );
                }, Math.round(SimCursor._clamp(SimCursor._logNorm(28, 0.25), 18, 52)));
            }, () => {
                if (SimCursor._activeMark === markObj) SimCursor._activeMark = null;
                RT.syntheticRightDrag = false;
                SimCursor._removeContextMenuBlocker();
                SimCursor.active = false;
            }, { kind: "mark" });
        };

        runNextMark();
    },

    drawThinkMarking: (bestMove, candidates, remMs = 1500) => {
        if (state._panelResizeActive || !settings.simThinkMarkings || !isSimMouseOn() || isPuzzlePage() || document.hidden) return;
        if (SimCursor.active || SimCursor.dragging || SimCursor._attempt || SimCursor._activeMark || state._hoverState) return;
        if (state.searchTrace?.isScramble || remMs < 650) return;
        const boardEl = getActiveBoardEl();
        if (!boardEl || !bestMove || bestMove.length < 4) return;
        const plan = SimCursor._buildMarkingPlan(bestMove, candidates, remMs);
        if (!plan.length) return;

        const fenNow = state.lastSentFEN || state.lastSeenFEN || "";
        const isFreshBranch = fenNow === SimCursor._drawnMarksFen;
        SimCursor._drawnMarksFen = fenNow;
        const perf = SimCursor.getPerfProfile();
        SimCursor._nextMarkAt = performance.now() + (perf.tier === "high" ? (850 + Math.random() * 850) : (1300 + Math.random() * 1200));
        SimCursor._executeMarkingPlan(boardEl, plan, {
            allowDuringOpp: false,
            clearFirst: isFreshBranch && Math.random() < 0.72,
            stopAtMs: (state.moveTargetTime || (performance.now() + remMs)) - 340
        });
    },

    drawOppThinkMarking: (cleanFen) => {
        if (state._panelResizeActive || !settings.simThinkMarkings || !isSimMouseOn() || isPuzzlePage() || document.hidden) return;
        if (SimCursor.active || SimCursor.dragging || SimCursor._attempt || SimCursor._activeMark || state._hoverState || state._premoveState) return;
        const boardEl = getActiveBoardEl();
        if (!boardEl || !cleanFen) return;
        const perf = SimCursor.getPerfProfile();
        if (perf.maxMarkings <= 0) return;

        if (state._simThinkingMarked && Math.random() < 0.22) {
            const safeClear = !SimCursor.dragging && !state._hoverState && !state._premoveState;
            SimCursor.clearThinkMarkings(boardEl, { skipDomClear: isCgSite() && !safeClear });
            SimCursor._nextOppMarkAt = performance.now() + (500 + Math.random() * 600);
            return;
        }
        const plan = SimCursor._buildOppMarkingPlan(cleanFen);
        if (!plan.length) {
            SimCursor._nextOppMarkAt = performance.now() + 1100;
            return;
        }
        const gapBase = perf.tier === "high" ? 900 : 1400;
        const gapSpan = perf.tier === "high" ? 1300 : 1850;
        SimCursor._nextOppMarkAt = performance.now() + gapBase + Math.random() * gapSpan;
        SimCursor._executeMarkingPlan(boardEl, plan, {
            allowDuringOpp: true,
            clearFirst: state._simThinkingMarked && Math.random() < 0.65,
            onDone: () => {
                SimCursor._nextOppMarkAt = performance.now() + gapBase + Math.random() * gapSpan;
            }
        });
    },

    runCuriosityHover: () => {
        const perf = SimCursor.getPerfProfile();
        if (state._panelResizeActive || !perf.allowCuriosity || !settings.simCuriosity || !isSimMouseOn() || isPuzzlePage() || document.hidden) return;
        if (SimCursor.active || SimCursor.dragging || SimCursor._activeMark || state._hoverState) return;
        const now = performance.now();
        if (state._lastCuriosityAt && (now - state._lastCuriosityAt) < 42000) return;
        const el = isCgSite()
            ? document.querySelector(".round__app .ruser-top .user-link, .game__meta__players .user-link")
            : document.querySelector('#board-layout-player-top [data-user-block-part="username"], .player-top .cc-user-username-component');
        if (!el) return;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        state._lastCuriosityAt = now;
        const cur = SimCursor.getLivePt();
        const tgt = { x: r.left + r.width * (0.28 + Math.random() * 0.44), y: r.top + r.height * 0.5 };
        const ME = _pageWin.MouseEvent || MouseEvent;
        const dist = Math.hypot(tgt.x - cur.x, tgt.y - cur.y);
        const dur = SimCursor._clamp(190 + dist * 0.55, 220, 560);
        dispatchCurvedMouseSteps(cur, tgt, dur, (x, y) => {
            const ev = new ME("mousemove", SimCursor.makeMouseInit(x, y, 0, true));
            ev._sfSim = true;
            el.dispatchEvent(ev);
        }, () => {
            try {
                const over = new ME("mouseover", SimCursor.makeMouseInit(tgt.x, tgt.y, 0, true));
                over._sfSim = true;
                el.dispatchEvent(over);
            } catch (_) {}
            // Smoothly return toward idle board zone after a brief glance
            setTimeout(() => {
                if (SimCursor.active || SimCursor.dragging || state._hoverState || !isSimMouseOn()) return;
                SimCursor.ensureIdle();
            }, Math.round(SimCursor._clamp(SimCursor._logNorm(680, 0.35), 350, 1450)));
        }, null, { kind: "idle" });
    },

    abortAttempt: () => {
        SimCursor._attemptGen = (SimCursor._attemptGen || 0) + 1;
        const att = SimCursor._attempt;
        if (!att) return;
        att.aborted = true;
        SimCursor._attempt = null;
        SimCursor._moveGen = (SimCursor._moveGen || 0) + 1;
        if (att.holdTimer) clearTimeout(att.holdTimer);
        if (att.pressed && att.boardEl) {
            att.pressed = false;
            // Release strictly off-board so an aborted attempt NEVER plays a legal move or teleports visibly onto a target square.
            const cancelPt = getOffBoardCancelPt(att.boardEl, att.fromPt || SimCursor.getLivePt(att.boardEl));
            dispatchBoardHoverMove(att.boardEl, cancelPt, 1);
            dispatchBoardHoverRelease(att.boardEl, cancelPt, null);
            deselectBoardSelection(att.boardEl, att.fromSq, att.fromPt);
        }
        SimCursor.setDragging(false);
        SimCursor.active = false;
    },

    startAttemptMove: (bestMove, candidates, pvArr, remMs, fen) => {
        SimCursor.cancelIdle();
        if (state._panelResizeActive || !isSimMouseOn() || isPuzzlePage() || document.hidden || SimCursor.active || SimCursor.dragging || SimCursor._attempt || SimCursor._activeMark || state._hoverState) return;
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

        const attMult = SimCursor._clamp(parseFloat(getEffectiveMouseSettings().mmAttemptMult) ?? 1.0, 0.0, 2.0);
        const perfMult = SimCursor.getPerfProfile().tier === "low" ? 0.5 : 1.0;
        const triggerProb = ((isTense && alts.length) ? 0.60 : (alts.length ? 0.34 : 0.22)) * attMult * perfMult;
        if (Math.random() > triggerProb) return;

        let alt = null;
        if (alts.length === 1) alt = alts[0];
        else if (alts.length > 1) alt = Math.random() < 0.76 ? alts[0] : alts[1];

        const curStart = SimCursor.getLivePt(boardEl);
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

        const canDragAttempt = Boolean(alt && ownPieceAtAlt && !kingRookConflict && !sameFromBest && remMs >= 1500 && Math.random() < (isTense ? 0.58 : 0.40));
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
            const fromPt = SimCursor.sqToClientPt(altFrom, 0.42, curStart, false, 0.24);
            const fullToPt = SimCursor.sqToClientPt(altTo, 0.46, fromPt, false, 0.24);
            if (!fromPt || !fullToPt) return;
            const frac = 0.42 + Math.random() * 0.42;
            const partPt = {
                x: fromPt.x + (fullToPt.x - fromPt.x) * frac,
                y: fromPt.y + (fullToPt.y - fromPt.y) * frac
            };
            const att = { boardEl, fromPt, fromSq: altFrom, pressed: false, holdTimer: null, aborted: false, startedAt: performance.now() };
            SimCursor._attempt = att;
            const budget = Math.max(850, remMs - 260);
            const jit = () => SimCursor._clamp(SimCursor._logNorm(1.0, 0.16), 0.76, 1.32);
            const preMs = SimCursor._clamp(budget * 0.22 * jit(), 105, 260);
            const outMs = SimCursor._clamp(budget * 0.26 * jit(), 125, 310);
            const holdMs = SimCursor._clamp(budget * 0.28 * jit(), 145, 500);
            const backMs = SimCursor._clamp(budget * 0.22 * jit(), 115, 265);
            const dwellMs = Math.round(SimCursor._clamp(SimCursor._logNorm(28, 0.36), 16, 68));
            const fromSlip = {
                x: fromPt.x + (0.4 + Math.random() * 1.4) * (SimCursor._handSide || 1),
                y: fromPt.y + (0.6 + Math.random() * 1.5)
            };
            const putBackPt = {
                x: fromPt.x + SimCursor._clamp(SimCursor._gauss() * 1.8, -4, 4),
                y: fromPt.y + SimCursor._clamp(SimCursor._gauss() * 1.8, -4, 4)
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
                                            dispatchBoardHoverMove(boardEl, putBackPt, 1);
                                            dispatchBoardHoverRelease(boardEl, putBackPt, null, false, altFrom);
                                            deselectBoardSelection(boardEl, altFrom, putBackPt);
                                        }
                                        SimCursor.setDragging(false);
                                        SimCursor.active = false;
                                        if (SimCursor._attempt === att) SimCursor._attempt = null;
                                    },
                                    () => SimCursor.abortAttempt(),
                                    { kind: "return" }
                                );
                            }, holdMs);
                        },
                        () => SimCursor.abortAttempt(),
                        { kind: "attempt" }
                    );
                }, dwellMs);
            }, () => {
                if (SimCursor._attempt === att) SimCursor._attempt = null;
                SimCursor.setDragging(false);
                SimCursor.active = false;
            }, { kind: "attempt" });
            return;
        }

        const sqHops = [altFrom, altTo];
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
            const nextP = SimCursor.sqToClientPt(sqHops[hopIdx++], 0.62, prevP, false);
            if (!nextP) {
                if (SimCursor._attempt === att) SimCursor._attempt = null;
                return;
            }
            const d = Math.hypot(nextP.x - prevP.x, nextP.y - prevP.y);
            const hopDur = SimCursor._clamp(85 + d * 0.55, 105, 250);
            dispatchCurvedMouseSteps(prevP, nextP, hopDur, fireHover, () => {
                prevP = nextP;
                if (attGen !== SimCursor._attemptGen || att.aborted || !isSimMouseOn() || state.lastSentFEN !== fen) {
                    if (SimCursor._attempt === att) SimCursor._attempt = null;
                    return;
                }
                const pauseMs = Math.round(SimCursor._clamp(SimCursor._logNorm(145, 0.28), 85, 260));
                att.holdTimer = setTimeout(runHop, pauseMs);
            }, () => {
                if (SimCursor._attempt === att) SimCursor._attempt = null;
                SimCursor.active = false;
            }, { kind: "attempt" });
        };
        runHop();
    },

    ensureIdle: () => {
        const effIdle = getEffectiveMouseSettings().mmIdleFreq || "normal";
        if (effIdle === "off") return;
        if (state._panelResizeActive || state._uiDragging || SimCursor._idleTimer || SimCursor._idleRaf || SimCursor.active || SimCursor.dragging || SimCursor._attempt || SimCursor._activeMark || state._hoverState || state._premoveState || state._playMoveInFlight) return;
        if (document.hidden || isPuzzlePage() || !isSimMouseOn() || !isActiveGameInProgress()) return;
        if (SimCursor._preAimedFen && SimCursor._preAimedFen === state.lastSentFEN) return;
        const perf = SimCursor.getPerfProfile();
        const justMoved = (performance.now() - (SimCursor._lastMoveEndAt || 0)) < 900;
        const idleScale = (effIdle === "low" ? 1.85 : (effIdle === "high" ? 0.55 : 1.0)) * perf.idleScale;
        const delay = (justMoved ? (280 + Math.random() * 520) : SimCursor._clamp(SimCursor._logNorm(1400, 0.45), 420, 3400)) * idleScale;
        SimCursor._idleTimer = setTimeout(() => {
            SimCursor._idleTimer = 0;
            if (state._panelResizeActive || state._uiDragging || SimCursor.active || SimCursor.dragging || SimCursor._attempt || SimCursor._activeMark || state._hoverState || document.hidden || isPuzzlePage() || !isSimMouseOn() || !isActiveGameInProgress()) return;
            if (SimCursor._preAimedFen && SimCursor._preAimedFen === state.lastSentFEN) return;
            const cur = SimCursor.getLivePt();
            SimCursor.move(cur.x, cur.y, false);
            const target = SimCursor.pickIdleTarget(cur);
            if (!target || Math.hypot(target.x - cur.x, target.y - cur.y) < 3) {
                SimCursor.ensureIdle();
                return;
            }
            const dx = target.x - cur.x, dy = target.y - cur.y;
            const dist = Math.hypot(dx, dy);
            const nx = -dy / dist, ny = dx / dist;
            const arc = (Math.random() - 0.5) * Math.min(28, dist * 0.24);
            const cx = (cur.x + target.x) / 2 + nx * arc;
            const cy = (cur.y + target.y) / 2 + ny * arc;
            const dur = SimCursor._clamp(210 + dist * 2.1 + Math.random() * 180, 240, 920);
            const alpha = 0.74 + Math.random() * 0.14;
            let t0 = null, prevTs = null;

            const step = (now) => {
                if (state._panelResizeActive || state._uiDragging || SimCursor.active || SimCursor.dragging || SimCursor._attempt || SimCursor._activeMark || state._hoverState || document.hidden || isPuzzlePage() || !isSimMouseOn() || !isActiveGameInProgress()) {
                    SimCursor._idleRaf = 0;
                    return;
                }
                if (t0 === null) { t0 = now; prevTs = now; }
                const dt = Math.max(1, now - prevTs);
                prevTs = now;
                const u = Math.min(1, (now - t0) / dur);
                const w = Math.pow(u, alpha);
                const s = w * w * w * (10 + w * (-15 + 6 * w));
                const omt = 1 - s;
                const ou = SimCursor._stepOU(dt, 0.42 * perf.tremorGain, 58);
                const slow = perf.dualTremor ? SimCursor._stepSlowOU(dt, 0.35, 250) : { x: 0, y: 0 };
                const env = u < 0.96 ? Math.sin(Math.PI * u) : 0;
                const x = omt * omt * cur.x + 2 * omt * s * cx + s * s * target.x + (ou.x + slow.x) * env;
                const y = omt * omt * cur.y + 2 * omt * s * cy + s * s * target.y + (ou.y + slow.y) * env;
                SimCursor._vx = (x - (state._simMouse?.x ?? x)) / dt;
                SimCursor._vy = (y - (state._simMouse?.y ?? y)) / dt;
                state._simMouse = { x, y, at: now };
                SimCursor.move(x, y, false);
                SimCursor.emitGentleBoardMove(x, y);
                if (u < 1) {
                    SimCursor._idleRaf = requestAnimationFrame(step);
                } else {
                    SimCursor._idleRaf = 0;
                    SimCursor._vx = 0;
                    SimCursor._vy = 0;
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
            const perf = SimCursor.getPerfProfile();
            const minGap = perf.tier === "low" ? 26 : (perf.tier === "high" ? 9 : 13);
            if ((now - SimCursor._lastTrailAt) >= minGap) {
                SimCursor._lastTrailAt = now;
                if (typeof MouseMods !== "undefined") MouseMods.spawnTrail(sRoot, x, y);
            }
        } else if (typeof MouseMods !== "undefined") {
            MouseMods._lastTrailPt = null;
        }
    },

    coastFrom: (pt, dirX, dirY, speedHint = 1.0) => {
        SimCursor.cancelCoast();
        SimCursor.cancelIdle();
        SimCursor._lastMoveEndAt = performance.now();
        SimCursor._sessionMoveCount = (SimCursor._sessionMoveCount || 0) + 1;
        SimCursor._preAimedFen = "";
        if (state._panelResizeActive || !pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y) || document.hidden || isPuzzlePage() || !isSimMouseOn()) return;
        const len = Math.hypot(dirX || 0, dirY || 0) || 1;
        const ux = (dirX || 0) / len, uy = (dirY || 0) / len;
        const px = -uy, py = ux;
        const driftMag = SimCursor._clamp(SimCursor._logNorm(12 * SimCursor._clamp(speedHint, 0.5, 1.8), 0.36), 4, 28);
        const sideMag = SimCursor._gauss() * 4.5 + (SimCursor._handSide || 1) * 2.4;
        const endX = SimCursor._clamp(pt.x + ux * driftMag + px * sideMag, 8, (window.innerWidth || 1280) - 8);
        const endY = SimCursor._clamp(pt.y + uy * driftMag + py * sideMag, 8, (window.innerHeight || 720) - 8);
        const dur = 75 + Math.random() * 95;
        let t0 = null, prevTs = null;
        const step = (ts) => {
            if (state._panelResizeActive || SimCursor.active || SimCursor._activeMark || state._hoverState || isPuzzlePage() || !isSimMouseOn()) { SimCursor._coastRaf = 0; return; }
            const now = Number.isFinite(ts) ? ts : performance.now();
            if (t0 === null) { t0 = now; prevTs = now; }
            const dt = Math.max(1, now - prevTs);
            prevTs = now;
            const u = SimCursor._clamp((now - t0) / dur, 0, 1);
            const ease = 1 - Math.pow(1 - u, 3.2);
            const ou = SimCursor._stepOU(dt, 0.35, 50);
            const fade = 1 - u;
            const x = pt.x + (endX - pt.x) * ease + ou.x * fade;
            const y = pt.y + (endY - pt.y) * ease + ou.y * fade;
            if (Number.isFinite(x) && Number.isFinite(y)) {
                SimCursor._vx = (x - (state._simMouse?.x ?? x)) / dt;
                SimCursor._vy = (y - (state._simMouse?.y ?? y)) / dt;
                state._simMouse = { x, y, at: now };
                SimCursor.move(x, y, false);
                SimCursor.emitGentleBoardMove(x, y);
            }
            if (u < 1) SimCursor._coastRaf = requestAnimationFrame(step);
            else {
                SimCursor._coastRaf = 0;
                SimCursor._vx = 0;
                SimCursor._vy = 0;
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
        SimCursor.abortMarkings();
        SimCursor.abortAttempt();
        SimCursor._moveGen = (SimCursor._moveGen || 0) + 1;
        SimCursor._preAimGen = (SimCursor._preAimGen || 0) + 1;
        SimCursor._preAimedFen = "";
        SimCursor._attemptFen = "";
        SimCursor.active = false;
        SimCursor.cancelCoast();
        SimCursor.cancelIdle();
        SimCursor.dragging = false;
        SimCursor._vx = 0;
        SimCursor._vy = 0;
        if (typeof MouseMods !== "undefined") MouseMods._lastTrailPt = null;
        const el = state.ui?.simCursor;
        if (el) {
            el.classList.remove("dragging", "marking");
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