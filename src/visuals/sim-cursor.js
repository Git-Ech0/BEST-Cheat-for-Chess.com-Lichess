const { RT } = require("../core/runtime.js");
const { state, settings } = require("../core/state.js");
const { _pageWin, isWcSite, isCgSite, isPuzzlePage, isSimMouseOn, isSilentOn, getActiveGame, isBoardFlipped, isFairyVariantContext } = require("../core/config.js");
const { fenToBoard64 } = require("../chess/board-fen.js");
const { ChessMini } = require("../chess/chess-mini.js");
const { readRawClocks } = require("../analysis/clocks.js");
const seeCapture = (...args) => require("../engines/grader.js").seeCapture(...args);
const { isOverlayHidden } = require("../features/cosmetics-streamer.js");
const { MouseMods, getEffectiveMouseSettings } = require("../features/studio-mods.js");
const { isActiveGameInProgress } = require("./visual-manager.js");
const isUserTurn = (...args) => require("../analysis/dispatch.js").isUserTurn(...args);
const dispatchCurvedMouseSteps = (...args) => require("../automation/hover-premove.js").dispatchCurvedMouseSteps(...args);
const getActiveBoardEl = (...args) => require("../automation/hover-premove.js").getActiveBoardEl(...args);
const getBoardGridEl = (...args) => require("../automation/hover-premove.js").getBoardGridEl(...args);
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
    _uiClickGen: 0,
    _uiClickState: null,
    _uiClickTimer: 0,
    _drawnMarksFen: "",
    _drawnMarksCount: 0,
    _nextMarkAt: 0,
    _nextOppMarkAt: 0,
    _markBranchIdx: 0,
    _oppBranchIdx: 0,
    _recentPlanSigs: [],
    _lastPlanFen: "",
    _lastPlanPassCount: 0,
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
                maxMarkings: 12,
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
            maxMarkings: 6,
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
            const clk = readRawClocks(g);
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
        SimCursor._oppBranchIdx = 0;
        SimCursor._recentPlanSigs = [];
        SimCursor._lastPlanFen = "";
        SimCursor._lastPlanPassCount = 0;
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

    _constructSimEvent: (ctors, type, init) => {
        const uniq = [];
        for (const c of ctors) if (typeof c === "function" && !uniq.includes(c)) uniq.push(c);
        if (!uniq.length) return null;
        const safeInit = (init && typeof init === "object") ? init : {};
        for (const Ctor of uniq) {
            try {
                const ev = new Ctor(type, safeInit);
                try { ev._sfSim = true; } catch (_) {}
                return ev;
            } catch (_) {}
        }
        // Safari/WebKit rejects cross-realm `view` on synthetic MouseEvent/PointerEvent.
        const stripped = { ...safeInit };
        delete stripped.view;
        delete stripped.movementX;
        delete stripped.movementY;
        for (const Ctor of uniq) {
            try {
                const ev = new Ctor(type, stripped);
                try { ev._sfSim = true; } catch (_) {}
                return ev;
            } catch (_) {}
        }
        return null;
    },

    createMouseEvent: (type, init = {}) => SimCursor._constructSimEvent(
        [_pageWin.MouseEvent, (typeof MouseEvent === "function" ? MouseEvent : null)],
        type,
        init
    ),

    createPointerEvent: (type, init = {}) => SimCursor._constructSimEvent(
        [_pageWin.PointerEvent, (typeof PointerEvent === "function" ? PointerEvent : null)],
        type,
        init
    ),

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
        const rect = getBoardGridEl(boardEl).getBoundingClientRect();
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
        const hostParent = document.fullscreenElement || document.webkitFullscreenElement || document.body || document.documentElement;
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
                #simCursor.hover-piece .sim-ring {
                    transform: scale(0.88);
                    opacity: 0.42;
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
                    transition: transform 0.06s cubic-bezier(0.2, 0.8, 0.2, 1);
                }
                #simCursor.dragging svg {
                    transform: scale(0.94) translateY(0.4px);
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
        if (state._uiDragging || state._panelResizeActive || !isSimMouseOn() || isFairyVariantContext()) return;
        const now = performance.now();
        const perf = SimCursor.getPerfProfile();
        const minGap = perf.tier === "low" ? 55 : (perf.tier === "high" ? 26 : 36);
        if ((now - SimCursor._lastBoardMoveAt) < minGap) return;
        SimCursor._lastBoardMoveAt = now;
        const boardEl = getActiveBoardEl();
        if (!boardEl) return;
        try {
            const init = SimCursor.makeMouseInit(x, y, 0, true);
            if (!isCgSite()) {
                const pe = SimCursor.createPointerEvent("pointermove", { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
                if (pe) boardEl.dispatchEvent(pe);
            }
            const ev = SimCursor.createMouseEvent("mousemove", init);
            if (ev) boardEl.dispatchEvent(ev);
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
        if (state._panelResizeActive || !isSimMouseOn() || isPuzzlePage() || isFairyVariantContext() || document.hidden || SimCursor.active || SimCursor.dragging || SimCursor._attempt || SimCursor._activeMark || state._hoverState) return;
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
                const init = SimCursor.makeMouseInit(x, y, 0, true);
                if (!isCgSite()) {
                    const pe = SimCursor.createPointerEvent("pointermove", { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
                    if (pe) boardEl.dispatchEvent(pe);
                }
                const ev = SimCursor.createMouseEvent("mousemove", init);
                if (ev) boardEl.dispatchEvent(ev);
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
    _isPremoveBusy: (boardEl = null) => {
        if (state._premoveState || state._premovePending || state._premovePlaced || (state._premoveGraceUntil || 0) > performance.now()) return true;
        const b = boardEl || getActiveBoardEl();
        if (!b) return false;
        try {
            return Boolean(require("../automation/hover-premove.js").hasActivePremove(b));
        } catch (_) {
            return false;
        }
    },

    abortMarkings: () => {
        SimCursor._markGen = (SimCursor._markGen || 0) + 1;
        if (SimCursor._markTimer) { clearTimeout(SimCursor._markTimer); SimCursor._markTimer = 0; }
        const mk = SimCursor._activeMark;
        if (!mk) return false;
        mk.aborted = true;
        SimCursor._activeMark = null;
        const el = state.ui?.simCursor;
        if (el) el.classList.remove("marking");
        const wasPressed = Boolean(mk.pressed && mk.boardEl);
        if (wasPressed) {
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
        return wasPressed;
    },

    clearThinkMarkings: (boardEl = null, opts = {}) => {
        if (!state._simThinkingMarked) return;
        state._simThinkingMarked = false;
        SimCursor._drawnMarksFen = "";
        SimCursor._drawnMarksCount = 0;
        if (isFairyVariantContext()) return;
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
        // Never emit that left-click while a premove is active/pending or it cancels the premove.
        if (opts?.skipDomClear || SimCursor._isPremoveBusy(b)) return;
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

    _pieceAttackers: (b64, sq, byWhite) => {
        if (!b64 || !sq || sq.length < 2) return [];
        const tr = 8 - parseInt(sq[1], 10), tf = sq.charCodeAt(0) - 97;
        if (tr < 0 || tr > 7 || tf < 0 || tf > 7) return [];
        const pVals = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 10 };
        const isSide = (ch) => ch !== "." && (byWhite ? ch === ch.toUpperCase() : ch === ch.toLowerCase());
        const out = [];
        const addSq = (rr, ff, expectTypes) => {
            if (rr < 0 || rr > 7 || ff < 0 || ff > 7) return false;
            const c = b64[rr * 8 + ff];
            if (c !== ".") {
                if (isSide(c) && expectTypes.includes(c.toLowerCase())) {
                    out.push({ sq: SimCursor._sqIdxToName(rr * 8 + ff), val: pVals[c.toLowerCase()] || 1, piece: c.toLowerCase() });
                }
                return true;
            }
            return false;
        };
        const pRow = byWhite ? tr + 1 : tr - 1;
        addSq(pRow, tf - 1, ["p"]);
        addSq(pRow, tf + 1, ["p"]);
        for (const [dr, df] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) addSq(tr + dr, tf + df, ["n"]);
        for (let dr = -1; dr <= 1; dr++) for (let df = -1; df <= 1; df++) if (dr || df) addSq(tr + dr, tf + df, ["k"]);
        for (const [dr, df] of [[-1,-1],[-1,1],[1,-1],[1,1]]) {
            let rr = tr + dr, ff = tf + df;
            while (rr >= 0 && rr <= 7 && ff >= 0 && ff <= 7) {
                if (addSq(rr, ff, ["b", "q"])) break;
                rr += dr; ff += df;
            }
        }
        for (const [dr, df] of [[-1,0],[1,0],[0,-1],[0,1]]) {
            let rr = tr + dr, ff = tf + df;
            while (rr >= 0 && rr <= 7 && ff >= 0 && ff <= 7) {
                if (addSq(rr, ff, ["r", "q"])) break;
                rr += dr; ff += df;
            }
        }
        return out.sort((a, b) => a.val - b.val);
    },

    _discoveredTargetsFromMove: (b64Before, b64After, fromSq, enemyIsWhite) => {
        if (!b64Before || !b64After || !fromSq || fromSq.length < 2) return [];
        const r0 = 8 - parseInt(fromSq[1], 10), f0 = fromSq.charCodeAt(0) - 97;
        if (r0 < 0 || r0 > 7 || f0 < 0 || f0 > 7) return [];
        const isFriendly = (ch) => ch !== "." && (enemyIsWhite ? ch === ch.toLowerCase() : ch === ch.toUpperCase());
        const isEnemy = (ch) => ch !== "." && (enemyIsWhite ? ch === ch.toUpperCase() : ch === ch.toLowerCase());
        const pVals = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 10 };
        const found = [];
        for (const [dr, df, sliders] of [
            [-1,-1,["b","q"]], [-1,1,["b","q"]], [1,-1,["b","q"]], [1,1,["b","q"]],
            [-1,0,["r","q"]], [1,0,["r","q"]], [0,-1,["r","q"]], [0,1,["r","q"]]
        ]) {
            let br = r0 - dr, bf = f0 - df, sliderSq = null;
            while (br >= 0 && br <= 7 && bf >= 0 && bf <= 7) {
                const c = b64After[br * 8 + bf];
                if (c !== ".") {
                    if (isFriendly(c) && sliders.includes(c.toLowerCase())) sliderSq = SimCursor._sqIdxToName(br * 8 + bf);
                    break;
                }
                br -= dr; bf -= df;
            }
            if (!sliderSq) continue;
            let fr = r0 + dr, ff = f0 + df;
            while (fr >= 0 && fr <= 7 && ff >= 0 && ff <= 7) {
                const c = b64After[fr * 8 + ff];
                if (c !== ".") {
                    if (isEnemy(c)) found.push({ fromSq: sliderSq, toSq: SimCursor._sqIdxToName(fr * 8 + ff), val: pVals[c.toLowerCase()] || 1 });
                    break;
                }
                fr += dr; ff += df;
            }
        }
        return found.sort((a, b) => b.val - a.val);
    },

    _scoreTacticalMove: (cm, mv, targetSq = null) => {
        const pVals = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
        const isW = cm.turn === "w";
        const capCh = cm.b[mv.toIdx];
        const isEp = mv.piece === "p" && mv.toIdx === cm.ep && capCh === ".";
        const capV = isEp ? 1 : (capCh !== "." ? (pVals[capCh.toLowerCase()] || 0) : 0);
        const pcV = pVals[mv.piece] || 0;
        let sc = 0;
        if (targetSq && mv.to === targetSq) sc += 42;
        if (capV > 0) sc += 28 + capV * 5;
        if (mv.piece === "k" && Math.abs((mv.toIdx % 8) - mv.fromF) === 2) sc += 20;
        if (["d4","e4","d5","e5"].includes(mv.to)) sc += 11;
        else if (["c4","f4","c5","f5","c3","f3","c6","f6"].includes(mv.to)) sc += 7;
        if (mv.piece === "n" || mv.piece === "b") {
            const backR = isW ? 7 : 0;
            if (mv.fromR === backR) sc += 9;
        }
        if (mv.promotion) sc += 45;
        try {
            const simB = cm.applySim(mv);
            const oppKIdx = simB.indexOf(isW ? "k" : "K");
            if (oppKIdx >= 0) {
                const oppK = cm.sqName(oppKIdx);
                const chks = SimCursor._pieceAttackers(simB, oppK, isW);
                if (chks.length) {
                    sc += 34;
                    const cmNext = new ChessMini(cm.fen());
                    cmNext.commitMove(mv);
                    if (cmNext.genLegalMoves().length === 0) sc += 250;
                }
            }
            const loss = seeCapture(simB, mv.toIdx, !isW);
            const net = capV - loss;
            if (pcV >= 3 && net <= -2) sc -= (pcV * 14 + 20);
            else if (capV === 0 && loss >= 1 && pcV >= 1) sc -= (pcV * 9 + 12);
            const hits = SimCursor._pieceAttackedTargets(simB, mv.to, isW);
            if (hits.length >= 2) sc += 18;
            else if (hits.length === 1 && hits[0].val >= 5) sc += 12;
        } catch (_) {}
        return sc;
    },

    _pickBestSaneMoves: (cm, targetSq = null, limit = 4) => {
        const legals = cm.genLegalMoves();
        if (!legals.length) return [];
        const scored = legals.map(m => ({ m, uci: m.from + m.to + (m.promotion || ""), sc: SimCursor._scoreTacticalMove(cm, m, targetSq) }))
            .sort((a, b) => b.sc - a.sc);
        const topSc = scored[0].sc;
        return scored.filter(x => x.sc >= Math.max(-15, topSc - 55)).slice(0, limit);
    },

    _rememberPlanSig: (sig) => {
        if (!Array.isArray(SimCursor._recentPlanSigs)) SimCursor._recentPlanSigs = [];
        SimCursor._recentPlanSigs.push(sig);
        if (SimCursor._recentPlanSigs.length > 8) SimCursor._recentPlanSigs.shift();
    },

    _clkProfCache: null,
    _getLiveClockProfile: () => {
        const now = performance.now();
        const perf = SimCursor.getPerfProfile();
        if (SimCursor._clkProfCache && SimCursor._clkProfCache.tier === perf.tier && (now - SimCursor._clkProfCache.at) < 250) {
            return SimCursor._clkProfCache.val;
        }
        const fallback = { myMs: 60000, isBullet: false, isHyper: false, maxPlanMarks: perf.maxMarkings, skipOppMarks: false, freqMult: 1.0 };
        let val = fallback;
        try {
            const g = getActiveGame();
            const clk = readRawClocks(g);
            if (clk) {
                const myMs = state.playingAs === 2 ? clk.bMs : clk.wMs;
                const effMs = myMs + (clk.metaIncMs || 0) * 18;
                const isHyper = myMs <= 12000;
                const isBullet = effMs < 110000 || myMs <= 25000;
                let maxPlanMarks = perf.maxMarkings;
                let skipOppMarks = false;
                let freqMult = 1.0;
                if (myMs <= 6000) {
                    maxPlanMarks = 0;
                    skipOppMarks = true;
                    freqMult = Infinity;
                } else if (myMs <= 12000) {
                    maxPlanMarks = Math.min(perf.maxMarkings, 1);
                    skipOppMarks = true;
                    freqMult = 2.2;
                } else if (myMs <= 25000) {
                    maxPlanMarks = Math.min(perf.maxMarkings, 2);
                    freqMult = 1.8;
                } else if (myMs <= 60000 || effMs < 110000) {
                    maxPlanMarks = Math.min(perf.maxMarkings, perf.tier === "high" ? 4 : 3);
                    freqMult = 1.45;
                }
                val = { myMs, isBullet, isHyper, maxPlanMarks, skipOppMarks, freqMult };
            }
        } catch (_) {}
        SimCursor._clkProfCache = { at: now, tier: perf.tier, val };
        return val;
    },

    _mkStep: (fromSq, toSq, fast = false, branchBreak = false) => {
        const cp = SimCursor._getLiveClockProfile();
        const med = cp.isHyper
            ? (fromSq === toSq ? 26 : 34)
            : (cp.isBullet
                ? (fromSq === toSq ? 40 : 54)
                : (fromSq === toSq ? (fast ? 82 : 108) : (fast ? 96 : 128)));
        const lo = cp.isHyper ? 15 : (cp.isBullet ? 22 : 55);
        const hi = cp.isHyper ? 52 : (cp.isBullet ? 88 : 230);
        return {
            fromSq,
            toSq,
            branchBreak,
            mods: SimCursor._plainMarkMods(),
            dwellMs: Math.round(SimCursor._clamp(SimCursor._logNorm(med, 0.24), lo, hi))
        };
    },

    _buildMarkingPlan: (bestMove, candidates, remMs) => {
        const perf = SimCursor.getPerfProfile();
        if (perf.maxMarkings <= 0 || !bestMove || bestMove.length < 4) return [];
        const plan = [];
        const seen = new Set();
        const cp = SimCursor._getLiveClockProfile();
        const capMarks = Math.min(perf.maxMarkings, cp.maxPlanMarks ?? perf.maxMarkings);
        if (capMarks <= 0) return [];
        const rawSteps = remMs >= 3600
            ? perf.maxMarkings
            : (remMs >= 1900 ? Math.min(perf.maxMarkings, Math.max(4, perf.maxMarkings - 2)) : (remMs >= 900 ? Math.min(perf.maxMarkings, 4) : 2));
        const maxSteps = Math.min(capMarks, rawSteps);
        const fast = cp.isBullet || remMs < 2500;
        const pushUnique = (fromSq, toSq, branchBreak = false) => {
            if (!fromSq || !toSq || fromSq.length !== 2 || toSq.length !== 2) return false;
            const k = `${fromSq}>${toSq}`;
            if (seen.has(k) || plan.length >= maxSteps) return false;
            seen.add(k);
            plan.push(SimCursor._mkStep(fromSq, toSq, fast, branchBreak));
            return true;
        };

        const fenNow = state.lastSentFEN || state.lastSeenFEN || "";
        const side = (fenNow.split(" ")[1] || "w");
        const bmFrom = bestMove.slice(0, 2), bmTo = bestMove.slice(2, 4);
        const cands = Array.isArray(candidates) ? candidates.filter(c => c?.move && c.move.length >= 4) : [];
        const pv = Array.isArray(state.currentPV) ? state.currentPV.filter(m => typeof m === "string" && m.length >= 4) : [];
        const oppSq = (state.oppLastTo && state.oppLastTo.length === 2) ? state.oppLastTo : null;

        if (fenNow !== SimCursor._lastPlanFen) {
            SimCursor._lastPlanFen = fenNow;
            SimCursor._lastPlanPassCount = 0;
        }
        const passNum = SimCursor._lastPlanPassCount++;

        // Always anchor cleanly to bestMove when time is tight so we never draw an irrelevant move right before playing!
        if (remMs < 850) {
            pushUnique(bmFrom, bmTo);
            if (pv[1] && plan.length < maxSteps) pushUnique(pv[1].slice(0, 2), pv[1].slice(2, 4));
            if (plan.length < maxSteps) pushUnique(bmTo, bmTo);
            return plan.slice(0, maxSteps);
        }

        const buildExchange = (fen, moveUci, outSteps, isBreak = false) => {
            let cm;
            try { cm = new ChessMini(fen); } catch (_) { return; }
            const toSq = moveUci.slice(2, 4);
            const fromSq = moveUci.slice(0, 2);
            if (!cm.moveUCI(moveUci)) return;
            outSteps.push([fromSq, toSq, isBreak]);
            const nextSide = cm.turn;
            const oppReplies = SimCursor._pickBestSaneMoves(cm, toSq, 2);
            if (oppReplies.length) {
                const r0 = oppReplies[0];
                outSteps.push([r0.m.from, r0.m.to, false]);
                try {
                    const cm2 = new ChessMini(cm.fen());
                    cm2.commitMove(r0.m);
                    const ourRecaps = SimCursor._pickBestSaneMoves(cm2, r0.m.to, 2);
                    if (ourRecaps.length) {
                        outSteps.push([ourRecaps[0].m.from, ourRecaps[0].m.to, false]);
                        const cm3 = new ChessMini(cm2.fen());
                        cm3.commitMove(ourRecaps[0].m);
                        const hits = SimCursor._pieceAttackedTargets(cm3.b, ourRecaps[0].m.to, nextSide === "w").slice(0, 2);
                        for (const h of hits) outSteps.push([ourRecaps[0].m.to, h.sq, false]);
                    }
                } catch (_) {}
            }
        };

        const appendMode = (mode) => {
            const buf = [];
            if (mode === "pv_chain") {
                const srcPv = (pv.length >= 2 && pv[0].slice(0, 4) === bestMove.slice(0, 4)) ? pv : [bestMove, ...pv.filter(m => m.slice(0, 4) !== bestMove.slice(0, 4))];
                const cap = Math.min(maxSteps, Math.min(srcPv.length, 6));
                for (let i = 0; i < cap; i++) buf.push([srcPv[i].slice(0, 2), srcPv[i].slice(2, 4), false]);
                // Extend short PV legally with best tactical follow-up
                if (fenNow && buf.length < maxSteps - 1) {
                    try {
                        const cm = new ChessMini(fenNow);
                        let lastTo = null;
                        for (let i = 0; i < cap; i++) {
                            if (!cm.moveUCI(srcPv[i])) break;
                            lastTo = srcPv[i].slice(2, 4);
                        }
                        for (let extra = 0; extra < 2 && buf.length < maxSteps - 1; extra++) {
                            const bestNext = SimCursor._pickBestSaneMoves(cm, lastTo, 1)[0];
                            if (!bestNext) break;
                            buf.push([bestNext.m.from, bestNext.m.to, false]);
                            lastTo = bestNext.m.to;
                            cm.commitMove(bestNext.m);
                        }
                        if (lastTo) buf.push([lastTo, lastTo, false]);
                    } catch (_) {}
                }
            } else if (mode === "candidate_duel") {
                // Compare #2/#3 real candidates + opponent refutation, then visibly anchor back to bestMove!
                const alts = cands.filter(c => c.move.slice(0, 4) !== bestMove.slice(0, 4)).slice(0, 2);
                for (const alt of alts) {
                    buildExchange(fenNow, alt.move, buf, buf.length > 0);
                    if (buf.length >= Math.max(2, maxSteps - 3)) break;
                }
                buf.push([bmFrom, bmTo, buf.length > 0]);
                if (pv[1] && pv[0]?.slice(0, 4) === bestMove.slice(0, 4)) buf.push([pv[1].slice(0, 2), pv[1].slice(2, 4), false]);
                if (pv[2] && pv[0]?.slice(0, 4) === bestMove.slice(0, 4)) buf.push([pv[2].slice(0, 2), pv[2].slice(2, 4), false]);
                buf.push([bmTo, bmTo, false]);
            } else if (mode === "capture_exchange") {
                buildExchange(fenNow, bestMove, buf, false);
                if (fenNow) {
                    try {
                        const cm = new ChessMini(fenNow);
                        if (cm.moveUCI(bestMove)) {
                            const defMe = SimCursor._pieceAttackers(cm.b, bmTo, side === "w").slice(0, 2);
                            const atkOpp = SimCursor._pieceAttackers(cm.b, bmTo, side !== "w").slice(0, 2);
                            for (const a of atkOpp) buf.push([a.sq, bmTo, true]);
                            for (const d of defMe) buf.push([d.sq, bmTo, false]);
                        }
                    } catch (_) {}
                }
                buf.push([bmTo, bmTo, false]);
            } else if (mode === "fork_discovered") {
                buf.push([bmFrom, bmTo, false]);
                if (fenNow) {
                    try {
                        const cm0 = new ChessMini(fenNow);
                        const bBefore = cm0.b.slice();
                        if (cm0.moveUCI(bestMove)) {
                            const direct = SimCursor._pieceAttackedTargets(cm0.b, bmTo, side !== "w").slice(0, 3);
                            for (const t of direct) buf.push([bmTo, t.sq, false]);
                            const disc = SimCursor._discoveredTargetsFromMove(bBefore, cm0.b, bmFrom, side !== "w").slice(0, 2);
                            for (const dt of disc) buf.push([dt.fromSq, dt.toSq, true]);
                            if (direct.length) buf.push([direct[0].sq, direct[0].sq, false]);
                        }
                    } catch (_) {}
                }
                if (pv[1] && pv[0]?.slice(0, 4) === bestMove.slice(0, 4)) buf.push([pv[1].slice(0, 2), pv[1].slice(2, 4), true]);
                buf.push([bmFrom, bmTo, true]);
            } else if (mode === "opp_threat_answer") {
                if (oppSq && fenNow) {
                    buf.push([oppSq, oppSq, false]);
                    try {
                        const cm = new ChessMini(fenNow);
                        const threats = SimCursor._pieceAttackedTargets(cm.b, oppSq, side === "w").slice(0, 2);
                        for (const th of threats) buf.push([oppSq, th.sq, false]);
                    } catch (_) {}
                }
                buf.push([bmFrom, bmTo, buf.length > 0]);
                if (pv[1] && pv[0]?.slice(0, 4) === bestMove.slice(0, 4)) buf.push([pv[1].slice(0, 2), pv[1].slice(2, 4), false]);
                if (pv[2] && pv[0]?.slice(0, 4) === bestMove.slice(0, 4)) buf.push([pv[2].slice(0, 2), pv[2].slice(2, 4), false]);
                buf.push([bmTo, bmTo, false]);
            } else if (mode === "defense_escape" && fenNow) {
                try {
                    const cm = new ChessMini(fenNow);
                    const myIsW = side === "w";
                    const pVals = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 10 };
                    const threatened = [];
                    for (let i = 0; i < 64; i++) {
                        const ch = cm.b[i];
                        if (ch === "." || ch.toLowerCase() === "p") continue;
                        if (myIsW ? ch === ch.toUpperCase() : ch === ch.toLowerCase()) {
                            const sq = SimCursor._sqIdxToName(i);
                            const atks = SimCursor._pieceAttackers(cm.b, sq, !myIsW);
                            if (atks.length) threatened.push({ sq, val: pVals[ch.toLowerCase()] || 1, atk: atks[0] });
                        }
                    }
                    threatened.sort((a, b) => b.val - a.val);
                    for (const th of threatened.slice(0, 2)) {
                        buf.push([th.atk.sq, th.sq, buf.length > 0]);
                        buf.push([th.sq, th.sq, false]);
                    }
                } catch (_) {}
                buf.push([bmFrom, bmTo, buf.length > 0]);
                if (pv[1] && pv[0]?.slice(0, 4) === bestMove.slice(0, 4)) buf.push([pv[1].slice(0, 2), pv[1].slice(2, 4), false]);
            } else {
                // plan_anchor: crisp bestMove -> PV continuation -> destination highlight
                buf.push([bmFrom, bmTo, false]);
                for (let i = 1; i < Math.min(pv.length, 4); i++) {
                    if (pv[0]?.slice(0, 4) === bestMove.slice(0, 4)) buf.push([pv[i].slice(0, 2), pv[i].slice(2, 4), false]);
                }
                buf.push([bmTo, bmTo, false]);
            }
            return buf;
        };

        const modes = [];
        if (pv.length >= 2) modes.push("pv_chain");
        if (cands.length >= 2) modes.push("candidate_duel");
        if (fenNow) {
            modes.push("capture_exchange", "fork_discovered", "defense_escape");
        }
        if (oppSq) modes.push("opp_threat_answer");
        modes.push("plan_anchor");

        const recent = Array.isArray(SimCursor._recentPlanSigs) ? SimCursor._recentPlanSigs : [];
        let bestBuf = [];
        const offset = (SimCursor._markBranchIdx = (SimCursor._markBranchIdx || 0) + 1) + passNum;
        for (let k = 0; k < modes.length; k++) {
            const mName = modes[(offset + k) % modes.length];
            const candidateBuf = appendMode(mName);
            const sig = `me:${fenNow.split(" ")[0]}:${mName}:${candidateBuf.slice(0, 4).map(x => `${x[0]}>${x[1]}`).join(",")}`;
            if (!recent.includes(sig) && candidateBuf.length >= 2) {
                bestBuf = candidateBuf;
                SimCursor._rememberPlanSig(sig);
                break;
            }
            if (candidateBuf.length > bestBuf.length) {
                bestBuf = candidateBuf;
            }
        }
        for (const [f, t, brk] of bestBuf) pushUnique(f, t, brk);
        // Ensure we always include bestMove itself in our-turn plan so it aligns with the move being played!
        if (!seen.has(`${bmFrom}>${bmTo}`) && plan.length >= 1) {
            if (plan.length < maxSteps) pushUnique(bmFrom, bmTo, true);
            else plan[plan.length - 1] = SimCursor._mkStep(bmFrom, bmTo, fast, true);
        }
        if (plan.length < Math.min(maxSteps, 2) && pv[1]) pushUnique(pv[1].slice(0, 2), pv[1].slice(2, 4), false);
        if (plan.length < Math.min(maxSteps, 2)) pushUnique(bmTo, bmTo, false);
        return plan.slice(0, maxSteps);
    },

    _buildOppMarkingPlan: (cleanFen) => {
        const perf = SimCursor.getPerfProfile();
        const cp = SimCursor._getLiveClockProfile();
        if (perf.maxMarkings <= 0 || !cleanFen || cp.skipOppMarks || cp.maxPlanMarks <= 0) return [];
        const plan = [];
        const seen = new Set();
        const baseOppSteps = perf.tier === "high" ? (5 + Math.floor(Math.random() * 6)) : (3 + Math.floor(Math.random() * 4));
        const maxSteps = Math.min(perf.maxMarkings, cp.maxPlanMarks, baseOppSteps);
        const pushUnique = (fromSq, toSq, branchBreak = false) => {
            if (!fromSq || !toSq || fromSq.length !== 2 || toSq.length !== 2) return false;
            const k = `${fromSq}>${toSq}`;
            if (seen.has(k) || plan.length >= maxSteps) return false;
            seen.add(k);
            plan.push(SimCursor._mkStep(fromSq, toSq, true, branchBreak));
            return true;
        };

        let cm;
        try { cm = new ChessMini(cleanFen); } catch (_) { return []; }
        const legals = cm.genLegalMoves();
        if (!legals.length) return [];

        const pv = Array.isArray(state.plannedPV) ? state.plannedPV.filter(m => typeof m === "string" && m.length >= 4) : [];
        const topOppMoves = SimCursor._pickBestSaneMoves(cm, state.lastOurTo || null, 4);
        const oppModes = [];
        if (pv.length >= 2) oppModes.push("planned_pv_walk");
        oppModes.push("opp_top_threat_refutation", "opp_double_compare", "our_weakness_check", "real_piece_route", "position_scan");

        const recent = Array.isArray(SimCursor._recentPlanSigs) ? SimCursor._recentPlanSigs : [];
        const offset = (SimCursor._oppBranchIdx = (SimCursor._oppBranchIdx || 0) + 1);

        const buildOppMode = (mode) => {
            const buf = [];
            if (mode === "planned_pv_walk") {
                const cap = Math.min(maxSteps, Math.min(pv.length, 5));
                for (let i = 0; i < cap; i++) buf.push([pv[i].slice(0, 2), pv[i].slice(2, 4), false]);
                const lastSq = pv[Math.min(cap - 1, pv.length - 1)]?.slice(2, 4);
                if (lastSq) buf.push([lastSq, lastSq, false]);
            } else if (mode === "opp_top_threat_refutation" && topOppMoves.length) {
                const idx = offset % Math.min(topOppMoves.length, 3);
                const pick = topOppMoves[idx];
                buf.push([pick.m.from, pick.m.to, false]);
                try {
                    const cm2 = new ChessMini(cleanFen);
                    cm2.commitMove(pick.m);
                    const ourAns = SimCursor._pickBestSaneMoves(cm2, pick.m.to, 2);
                    if (ourAns.length) {
                        buf.push([ourAns[0].m.from, ourAns[0].m.to, false]);
                        const cm3 = new ChessMini(cm2.fen());
                        cm3.commitMove(ourAns[0].m);
                        const hits = SimCursor._pieceAttackedTargets(cm3.b, ourAns[0].m.to, cm3.turn === "w").slice(0, 2);
                        for (const h of hits) buf.push([ourAns[0].m.to, h.sq, false]);
                        const oppNext = SimCursor._pickBestSaneMoves(cm3, ourAns[0].m.to, 1)[0];
                        if (oppNext) buf.push([oppNext.m.from, oppNext.m.to, true]);
                    }
                } catch (_) {}
            } else if (mode === "opp_double_compare" && topOppMoves.length >= 2) {
                for (let i = 0; i < Math.min(2, topOppMoves.length); i++) {
                    const oppM = topOppMoves[i];
                    buf.push([oppM.m.from, oppM.m.to, i > 0]);
                    try {
                        const cm2 = new ChessMini(cleanFen);
                        cm2.commitMove(oppM.m);
                        const ourR = SimCursor._pickBestSaneMoves(cm2, oppM.m.to, 1)[0];
                        if (ourR) buf.push([ourR.m.from, ourR.m.to, false]);
                    } catch (_) {}
                }
                if (state.lastOurTo) buf.push([state.lastOurTo, state.lastOurTo, true]);
            } else if (mode === "our_weakness_check") {
                const myIsW = state.playingAs !== 2;
                const pVals = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 10 };
                const attackedOurs = [];
                for (let i = 0; i < 64; i++) {
                    const ch = cm.b[i];
                    if (ch === ".") continue;
                    if (myIsW ? ch === ch.toUpperCase() : ch === ch.toLowerCase()) {
                        const sq = SimCursor._sqIdxToName(i);
                        const atks = SimCursor._pieceAttackers(cm.b, sq, !myIsW);
                        if (atks.length) {
                            const defs = SimCursor._pieceAttackers(cm.b, sq, myIsW);
                            attackedOurs.push({ sq, val: pVals[ch.toLowerCase()] || 1, atk: atks[0], def: defs[0] || null, undef: defs.length === 0 });
                        }
                    }
                }
                attackedOurs.sort((a, b) => (b.undef - a.undef) || (b.val - a.val));
                for (const a of attackedOurs.slice(0, 3)) {
                    buf.push([a.atk.sq, a.sq, buf.length > 0]);
                    if (a.def) buf.push([a.def.sq, a.sq, false]);
                    else buf.push([a.sq, a.sq, false]);
                }
                if (!buf.length && state.lastOurTo) {
                    const defs = SimCursor._pieceAttackers(cm.b, state.lastOurTo, myIsW);
                    buf.push([state.lastOurTo, state.lastOurTo, false]);
                    for (const d of defs.slice(0, 2)) buf.push([d.sq, state.lastOurTo, false]);
                }
            } else if (mode === "real_piece_route") {
                // Real 2-hop maneuver plan for one of our actual active pieces on the board!
                const myIsW = state.playingAs !== 2;
                const flipParts = cleanFen.split(" ");
                flipParts[1] = myIsW ? "w" : "b";
                try {
                    const cmMe = new ChessMini(flipParts.join(" "));
                    const myMoves = cmMe.genLegalMoves().filter(m => m.piece === "n" || m.piece === "b" || m.piece === "r" || m.piece === "q");
                    if (myMoves.length) {
                        const center = new Set(["d4","e4","d5","e5","c4","f4","c5","f5","d6","e6","d3","e3"]);
                        const ranked = myMoves.map(m => {
                            let sc = center.has(m.to) ? 18 : 0;
                            const simB = cmMe.applySim(m);
                            const hits = SimCursor._pieceAttackedTargets(simB, m.to, !myIsW);
                            sc += hits.length * 10;
                            const loss = seeCapture(simB, m.toIdx, !myIsW);
                            if (loss >= 1 && cmMe.b[m.toIdx] === ".") sc -= 30;
                            return { m, sc };
                        }).sort((a, b) => b.sc - a.sc);
                        const startM = ranked[offset % Math.min(3, ranked.length)];
                        if (startM) {
                            buf.push([startM.m.from, startM.m.to, false]);
                            const cmStep = new ChessMini(cmMe.fen());
                            cmStep.commitMove(startM.m);
                            const hits = SimCursor._pieceAttackedTargets(cmStep.b, startM.m.to, !myIsW).slice(0, 2);
                            for (const h of hits) buf.push([startM.m.to, h.sq, false]);
                            const hop2Moves = cmStep.genLegalMoves().filter(m => m.from === startM.m.to);
                            if (hop2Moves.length) {
                                const h2 = hop2Moves.sort((a, b) => SimCursor._scoreTacticalMove(cmStep, b, null) - SimCursor._scoreTacticalMove(cmStep, a, null))[0];
                                if (h2) buf.push([h2.from, h2.to, false]);
                            }
                        }
                    }
                } catch (_) {}
            } else {
                // position_scan: highlight real tensioned/contested center squares + enemy king ring / last move
                const ekChar = state.playingAs === 2 ? "K" : "k";
                const ekIdx = cm.b.indexOf(ekChar);
                const keySqs = [];
                if (state.lastOurTo) keySqs.push(state.lastOurTo);
                for (const sq of ["d4","e4","d5","e5","c4","f4","c5","f5"]) {
                    const aW = SimCursor._pieceAttackers(cm.b, sq, true).length;
                    const aB = SimCursor._pieceAttackers(cm.b, sq, false).length;
                    if (aW > 0 && aB > 0) keySqs.push(sq);
                }
                if (ekIdx >= 0) {
                    const er = Math.floor(ekIdx / 8), ef = ekIdx % 8;
                    for (const [dr, df] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]) {
                        const rr = er + dr, ff = ef + df;
                        if (rr >= 0 && rr <= 7 && ff >= 0 && ff <= 7) keySqs.push(SimCursor._sqIdxToName(rr * 8 + ff));
                    }
                }
                const uniq = [...new Set(keySqs)];
                for (const sq of uniq.slice(0, Math.min(maxSteps, 5))) buf.push([sq, sq, false]);
            }
            return buf;
        };

        let bestBuf = [];
        for (let k = 0; k < oppModes.length; k++) {
            const mName = oppModes[(offset + k) % oppModes.length];
            const candBuf = buildOppMode(mName);
            const sig = `opp:${cleanFen.split(" ")[0]}:${mName}:${candBuf.slice(0, 4).map(x => `${x[0]}>${x[1]}`).join(",")}`;
            if (!recent.includes(sig) && candBuf.length >= 2) {
                bestBuf = candBuf;
                SimCursor._rememberPlanSig(sig);
                break;
            }
            if (candBuf.length > bestBuf.length) bestBuf = candBuf;
        }
        for (const [f, t, brk] of bestBuf) pushUnique(f, t, brk);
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

        if (clearFirst && state._simThinkingMarked) {
            const safeToClearCg = !SimCursor.dragging && !state._hoverState && !SimCursor._isPremoveBusy(boardEl);
            SimCursor.clearThinkMarkings(boardEl, { skipDomClear: isCgSite() && !safeToClearCg });
        }

        let stepIdx = 0;
        let prevToSq = "";
        const finishAll = () => {
            if (mkGen === SimCursor._markGen && onDone) {
                try { onDone(); } catch (_) {}
            }
        };
        const shouldStopNow = () => {
            if (state._playMoveInFlight || SimCursor._isPremoveBusy(boardEl)) return true;
            if (!allowDuringOpp) return Boolean(stopAtMs && performance.now() > stopAtMs);
            // Allow opponent-turn calculations to carry smoothly into our turn until a move is actually ready to fire.
            return Boolean(isUserTurn(getActiveGame()) && state.currentBestMove && state.moveTargetTime && performance.now() >= state.moveTargetTime - 150);
        };

        const runNextMark = () => {
            if (state._panelResizeActive || mkGen !== SimCursor._markGen || !isSimMouseOn() || !settings.simThinkMarkings || document.hidden) return;
            if (state._hoverState || SimCursor.dragging) return;
            if (shouldStopNow()) { finishAll(); return; }
            if (stepIdx >= plan.length) { finishAll(); return; }

            const cp = SimCursor._getLiveClockProfile();
            const item = plan[stepIdx++];
            const isBranchSwitch = Boolean(item.branchBreak || (prevToSq && item.fromSq !== prevToSq));
            prevToSq = item.toSq;
            const curPt = SimCursor.getLivePt(boardEl);
            const p1 = SimCursor.sqToClientPt(item.fromSq, 0.34, curPt, cp.isBullet, 0.20);
            const isArrow = item.toSq !== item.fromSq;
            const p2 = isArrow ? SimCursor.sqToClientPt(item.toSq, 0.34, p1, cp.isBullet, 0.20) : p1;
            if (!p1 || !p2) { finishAll(); return; }

            const dToStart = Math.hypot(p1.x - curPt.x, p1.y - curPt.y);
            const moveDur = cp.isHyper
                ? SimCursor._clamp(35 + dToStart * 0.22, 42, 115)
                : (cp.isBullet ? SimCursor._clamp(56 + dToStart * 0.34, 65, 180) : SimCursor._clamp(140 + dToStart * 0.68, 155, 430));
            const markObj = { boardEl, fromPt: p1, fromSq: item.fromSq, toSq: item.toSq, isArrow, allowDuringOpp, mods: SimCursor._plainMarkMods(), pressed: false, aborted: false };
            SimCursor._activeMark = markObj;

            const hoverToStart = (x, y) => {
                try {
                    const ev = SimCursor.createMouseEvent("mousemove", SimCursor.makeMouseInit(x, y, 0, true));
                    if (ev) boardEl.dispatchEvent(ev);
                } catch (_) {}
            };

            dispatchCurvedMouseSteps(curPt, p1, moveDur, hoverToStart, () => {
                if (state._panelResizeActive || mkGen !== SimCursor._markGen || markObj.aborted || !isSimMouseOn() || document.hidden) {
                    if (SimCursor._activeMark === markObj) SimCursor._activeMark = null;
                    return;
                }
                if (shouldStopNow()) {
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
                SimCursor._drawnMarksCount = (SimCursor._drawnMarksCount || 0) + 1;
                dispatchRightClickEvent(boardEl, "down", p1, markObj.mods, item.fromSq);

                const betweenGap = () => {
                    if (cp.isHyper) {
                        return isBranchSwitch
                            ? Math.round(SimCursor._clamp(SimCursor._logNorm(120, 0.22), 75, 185))
                            : Math.round(SimCursor._clamp(SimCursor._logNorm(70, 0.22), 45, 120));
                    }
                    if (cp.isBullet) {
                        return isBranchSwitch
                            ? Math.round(SimCursor._clamp(SimCursor._logNorm(200, 0.24), 125, 310))
                            : Math.round(SimCursor._clamp(SimCursor._logNorm(120, 0.24), 75, 195));
                    }
                    return isBranchSwitch
                        ? Math.round(SimCursor._clamp(SimCursor._logNorm(490, 0.28), 320, 820))
                        : Math.round(SimCursor._clamp(SimCursor._logNorm(290, 0.26), 190, 480));
                };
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
                        if (stepIdx < plan.length && !shouldStopNow()) {
                            SimCursor._markTimer = setTimeout(runNextMark, betweenGap());
                        } else {
                            finishAll();
                        }
                    }, item.dwellMs);
                    return;
                }

                const dragDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
                const dragDur = cp.isHyper
                    ? SimCursor._clamp(40 + dragDist * 0.25, 45, 130)
                    : (cp.isBullet ? SimCursor._clamp(62 + dragDist * 0.36, 70, 200) : SimCursor._clamp(155 + dragDist * 0.72, 175, 490));
                const settleMs = cp.isHyper
                    ? Math.round(SimCursor._clamp(SimCursor._logNorm(16, 0.20), 10, 26))
                    : (cp.isBullet ? Math.round(SimCursor._clamp(SimCursor._logNorm(26, 0.22), 16, 44)) : Math.round(SimCursor._clamp(SimCursor._logNorm(56, 0.24), 36, 95)));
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
                                if (stepIdx < plan.length && !shouldStopNow()) {
                                    SimCursor._markTimer = setTimeout(runNextMark, betweenGap());
                                } else {
                                    finishAll();
                                }
                            }, item.dwellMs);
                        },
                        () => SimCursor.abortMarkings(),
                        { kind: "mark" }
                    );
                }, settleMs);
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
        if (state._panelResizeActive || !settings.simThinkMarkings || !isSimMouseOn() || isPuzzlePage() || isFairyVariantContext() || document.hidden) return;
        if (SimCursor.active || SimCursor.dragging || SimCursor._attempt || SimCursor._activeMark || state._hoverState) return;
        const cp = SimCursor._getLiveClockProfile();
        if (cp.myMs <= 6000 || cp.maxPlanMarks <= 0 || remMs < (cp.isBullet ? 450 : 260)) return;
        const boardEl = getActiveBoardEl();
        if (!boardEl || !bestMove || bestMove.length < 4 || SimCursor._isPremoveBusy(boardEl)) return;
        const plan = SimCursor._buildMarkingPlan(bestMove, candidates, remMs);
        if (!plan.length) return;

        const fenNow = state.lastSentFEN || state.lastSeenFEN || "";
        const perf = SimCursor.getPerfProfile();
        const clutterLim = Math.max(2, Math.min(perf.tier === "high" ? 9 : 5, cp.maxPlanMarks + 1));
        const shouldClear = fenNow === SimCursor._drawnMarksFen && (SimCursor._drawnMarksCount || 0) >= clutterLim;
        SimCursor._drawnMarksFen = fenNow;
        const mult = Number.isFinite(cp.freqMult) ? cp.freqMult : 2.5;
        const baseCd = perf.tier === "high" ? 1500 : 2100;
        const spanCd = perf.tier === "high" ? 1300 : 1300;
        SimCursor._nextMarkAt = performance.now() + (baseCd + Math.random() * spanCd) * mult;
        SimCursor._executeMarkingPlan(boardEl, plan, {
            allowDuringOpp: false,
            clearFirst: shouldClear,
            stopAtMs: (state.moveTargetTime || (performance.now() + remMs)) - (cp.isBullet ? 220 : 260)
        });
    },

    drawOppThinkMarking: (cleanFen) => {
        if (state._panelResizeActive || !settings.simThinkMarkings || !isSimMouseOn() || isPuzzlePage() || isFairyVariantContext() || document.hidden) return;
        if (SimCursor.active || SimCursor.dragging || SimCursor._attempt || SimCursor._activeMark || state._hoverState) return;
        const cp = SimCursor._getLiveClockProfile();
        if (cp.myMs <= 6000 || cp.skipOppMarks || cp.maxPlanMarks <= 0) return;
        const boardEl = getActiveBoardEl();
        if (!boardEl || !cleanFen || SimCursor._isPremoveBusy(boardEl)) return;
        const perf = SimCursor.getPerfProfile();
        if (perf.maxMarkings <= 0) return;

        const mult = Number.isFinite(cp.freqMult) ? cp.freqMult : 2.5;
        const clutterLim = Math.max(2, Math.min(perf.tier === "high" ? 10 : 6, cp.maxPlanMarks + 1));
        if (state._simThinkingMarked && (SimCursor._drawnMarksCount || 0) >= clutterLim && Math.random() < 0.55) {
            const safeClear = !SimCursor.dragging && !state._hoverState && !SimCursor._isPremoveBusy(boardEl);
            SimCursor.clearThinkMarkings(boardEl, { skipDomClear: isCgSite() && !safeClear });
            SimCursor._nextOppMarkAt = performance.now() + (950 + Math.random() * 850) * mult;
            return;
        }
        const plan = SimCursor._buildOppMarkingPlan(cleanFen);
        if (!plan.length) {
            SimCursor._nextOppMarkAt = performance.now() + 1400 * mult;
            return;
        }
        const gapBase = (perf.tier === "high" ? 1400 : 2000) * mult;
        const gapSpan = (perf.tier === "high" ? 1500 : 1800) * mult;
        SimCursor._nextOppMarkAt = performance.now() + gapBase + Math.random() * gapSpan;
        SimCursor._executeMarkingPlan(boardEl, plan, {
            allowDuringOpp: true,
            clearFirst: state._simThinkingMarked && (SimCursor._drawnMarksCount || 0) >= clutterLim,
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
            : (isWcSite()
                ? document.querySelector('[data-component="GameLayoutOpponent"] [class*="_component_name_text_"], [data-component="GameLayoutOpponent"] [class*="name_text"]')
                : document.querySelector('#board-layout-player-top [data-user-block-part="username"], .player-top .cc-user-username-component'));
        if (!el) return;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        state._lastCuriosityAt = now;
        const cur = SimCursor.getLivePt();
        const tgt = { x: r.left + r.width * (0.28 + Math.random() * 0.44), y: r.top + r.height * 0.5 };
        const dist = Math.hypot(tgt.x - cur.x, tgt.y - cur.y);
        const dur = SimCursor._clamp(190 + dist * 0.55, 220, 560);
        dispatchCurvedMouseSteps(cur, tgt, dur, (x, y) => {
            const ev = SimCursor.createMouseEvent("mousemove", SimCursor.makeMouseInit(x, y, 0, true));
            if (ev) el.dispatchEvent(ev);
        }, () => {
            try {
                const over = SimCursor.createMouseEvent("mouseover", SimCursor.makeMouseInit(tgt.x, tgt.y, 0, true));
                if (over) el.dispatchEvent(over);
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
        if (state._panelResizeActive || !isSimMouseOn() || isPuzzlePage() || isFairyVariantContext() || document.hidden || SimCursor.active || SimCursor.dragging || SimCursor._attempt || SimCursor._activeMark || state._hoverState) return;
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
                const init = SimCursor.makeMouseInit(x, y, 0, true);
                if (!isCgSite()) {
                    const pe = SimCursor.createPointerEvent("pointermove", { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
                    if (pe) boardEl.dispatchEvent(pe);
                }
                const ev = SimCursor.createMouseEvent("mousemove", init);
                if (ev) boardEl.dispatchEvent(ev);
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
        if (state._panelResizeActive || state._uiDragging || SimCursor._idleTimer || SimCursor._idleRaf || SimCursor.active || SimCursor.dragging || SimCursor._attempt || SimCursor._activeMark || SimCursor._uiClickState || state._hoverState || state._premoveState || state._playMoveInFlight) return;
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
            const effM = getEffectiveMouseSettings();
            const arcM = SimCursor._clamp(parseFloat(effM.mmArcMult) ?? 1.0, 0, 2.0);
            const tremM = SimCursor._clamp(parseFloat(effM.mmTremorMult) ?? 1.0, 0, 2.0);
            const dx = target.x - cur.x, dy = target.y - cur.y;
            const dist = Math.hypot(dx, dy);
            const nx = -dy / dist, ny = dx / dist;
            const arc = (Math.random() - 0.5) * Math.min(24, dist * 0.18) * arcM;
            const cx = (cur.x + target.x) / 2 + nx * arc;
            const cy = (cur.y + target.y) / 2 + ny * arc;
            const dur = SimCursor._clamp(230 + dist * 2.0 + Math.random() * 170, 260, 900);
            const alpha = 0.88 + Math.random() * 0.14;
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
                const ou = SimCursor._stepOU(dt, 0.14 * perf.tremorGain * tremM, 75);
                const slow = perf.dualTremor ? SimCursor._stepSlowOU(dt, 0.08 * tremM, 300) : { x: 0, y: 0 };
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

    _hoverFenCache: "",
    _hoverB64Cache: null,
    _hoverRectCache: null,
    _hoverFlippedCache: false,
    _hoverRectAt: 0,
    isPointOverPiece: (x, y) => {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
        const fen = state.lastSeenFEN || state.lastSentFEN || "";
        if (!fen) return false;
        const boardEl = getActiveBoardEl();
        if (!boardEl) return false;
        const now = performance.now();
        let rect = SimCursor._hoverRectCache;
        if (!rect || SimCursor._hoverRectEl !== boardEl || (now - SimCursor._hoverRectAt) > 120) {
            rect = getBoardGridEl(boardEl).getBoundingClientRect?.();
            SimCursor._hoverRectCache = rect || null;
            SimCursor._hoverFlippedCache = Boolean(isBoardFlipped(boardEl));
            SimCursor._hoverRectEl = boardEl;
            SimCursor._hoverRectAt = now;
        }
        if (!rect || rect.width <= 0 || rect.height <= 0) return false;
        if (x < rect.left || x >= rect.right || y < rect.top || y >= rect.bottom) return false;
        const col = Math.floor(((x - rect.left) / rect.width) * 8);
        const row = Math.floor(((y - rect.top) / rect.height) * 8);
        if (col < 0 || col > 7 || row < 0 || row > 7) return false;
        const flipped = SimCursor._hoverFlippedCache;
        const bRow = flipped ? (7 - row) : row;
        const bCol = flipped ? (7 - col) : col;
        if (SimCursor._hoverFenCache !== fen) {
            SimCursor._hoverFenCache = fen;
            SimCursor._hoverB64Cache = fenToBoard64(fen);
        }
        const b64 = SimCursor._hoverB64Cache;
        if (!b64) return false;
        const ch = b64[bRow * 8 + bCol];
        if (!ch || ch === ".") return false;
        const myWhite = state.playingAs === 1 ? true : (state.playingAs === 2 ? false : ((fen.split(" ")[1] || "w") === "w"));
        return myWhite ? (ch === ch.toUpperCase()) : (ch === ch.toLowerCase());
    },

    move: (x, y, isSimulated = false) => {
        const sRoot = SimCursor.ensureLayer();
        const el = state.ui?.simCursor;
        if (!el || !sRoot) return;
        const eff = getEffectiveMouseSettings();
        const hiddenCur = !isSimMouseOn() || isSilentOn() || isOverlayHidden("studioMouse") || document.hidden;
        if (!Number.isFinite(x) || !Number.isFinite(y) || hiddenCur) {
            if (hiddenCur) el.style.display = "none";
            if (typeof MouseMods !== "undefined") MouseMods._lastTrailPt = null;
            return;
        }
        const isOverPiece = !SimCursor.dragging && !SimCursor._uiClickState && !el.classList.contains("marking") && SimCursor.isPointOverPiece(x, y);
        if (el.classList.contains("hover-piece") !== isOverPiece) {
            el.classList.toggle("hover-piece", isOverPiece);
        }
        if (typeof MouseMods !== "undefined") MouseMods.applyStyle();
        const wantDisp = eff.mmShape === "hidden" ? "none" : "block";
        if (el.style.display !== wantDisp) el.style.display = wantDisp;
        el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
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
        if (state._panelResizeActive || !pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y) || document.hidden || !isSimMouseOn()) return;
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
            if (state._panelResizeActive || SimCursor.active || SimCursor._activeMark || SimCursor._uiClickState || state._hoverState || !isSimMouseOn()) { SimCursor._coastRaf = 0; return; }
            const now = Number.isFinite(ts) ? ts : performance.now();
            if (t0 === null) { t0 = now; prevTs = now; }
            const dt = Math.max(1, now - prevTs);
            prevTs = now;
            const u = SimCursor._clamp((now - t0) / dur, 0, 1);
            const ease = 1 - Math.pow(1 - u, 3.2);
            const ou = SimCursor._stepOU(dt, 0.12, 65);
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
        if (SimCursor.dragging) el.classList.remove("hover-piece");
        if (typeof MouseMods !== "undefined") MouseMods.applyStyle();
    },

    abortUiClick: (callCancel = true) => {
        SimCursor._uiClickGen = (SimCursor._uiClickGen || 0) + 1;
        if (SimCursor._uiClickTimer) { clearTimeout(SimCursor._uiClickTimer); SimCursor._uiClickTimer = 0; }
        const prev = SimCursor._uiClickState;
        if (!prev) return false;
        SimCursor._uiClickState = null;
        if (prev.pressed) {
            prev.pressed = false;
            SimCursor.setDragging(false);
        }
        SimCursor.active = false;
        if (callCancel && typeof prev.onCancel === "function") {
            try { prev.onCancel(); } catch (_) {}
        }
        return true;
    },

    clickElement: (el, opts = {}) => {
        const canClick = typeof opts.canClick === "function" ? opts.canClick : null;
        const onDone = typeof opts.onDone === "function" ? opts.onDone : null;
        const onCancel = typeof opts.onCancel === "function" ? opts.onCancel : null;
        const isElReady = (target) => {
            if (!target || target.isConnected === false) return false;
            if (target.disabled || target.getAttribute?.("aria-disabled") === "true" || target.dataset?.disabled === "true" || target.dataset?.loading === "true") return false;
            if (typeof getComputedStyle === "function") {
                try {
                    const cs = getComputedStyle(target);
                    if (cs && (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0)) return false;
                } catch (_) {}
            }
            if (typeof target.getBoundingClientRect === "function") {
                const r = target.getBoundingClientRect();
                return Boolean(r && r.width > 0 && r.height > 0);
            }
            return true;
        };
        const fireDirect = (target) => {
            if (!isElReady(target) || (canClick && !canClick())) {
                if (onCancel) try { onCancel(); } catch (_) {}
                return false;
            }
            RT.syntheticActive = true;
            try {
                if (opts.rawMouseClick) {
                    const r = target.getBoundingClientRect?.();
                    const pt = (r && r.width > 0 && r.height > 0) ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: 0, y: 0 };
                    const init0 = { ...SimCursor.makeMouseInit(pt.x, pt.y, 0, true), button: 0, buttons: 0 };
                    const init1 = { ...init0, buttons: 1 };
                    const pd = SimCursor.createPointerEvent("pointerdown", { ...init1, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0.5 });
                    if (pd) target.dispatchEvent(pd);
                    const md = SimCursor.createMouseEvent("mousedown", init1);
                    if (md) target.dispatchEvent(md);
                    const pu = SimCursor.createPointerEvent("pointerup", { ...init0, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
                    if (pu) target.dispatchEvent(pu);
                    const mu = SimCursor.createMouseEvent("mouseup", init0);
                    if (mu) target.dispatchEvent(mu);
                    const ck = SimCursor.createMouseEvent("click", init0);
                    if (ck) target.dispatchEvent(ck);
                } else {
                    target.click?.();
                }
            } catch (_) {} finally {
                RT.syntheticActive = false;
            }
            if (onDone) try { onDone(true); } catch (_) {}
            return true;
        };

        if (!isElReady(el) || (canClick && !canClick())) {
            if (onCancel) try { onCancel(); } catch (_) {}
            return false;
        }
        const useSim = Boolean(
            isSimMouseOn() &&
            !isPuzzlePage() &&
            !isSilentOn() &&
            !isOverlayHidden("studioMouse") &&
            !document.hidden &&
            typeof el.getBoundingClientRect === "function" &&
            !state._panelResizeActive &&
            !state._uiDragging
        );
        if (!useSim) return fireDirect(el);

        const rect = el.getBoundingClientRect();
        if (!rect || rect.width <= 0 || rect.height <= 0) return fireDirect(el);

        if (SimCursor._uiClickState?.el === el && (performance.now() - SimCursor._uiClickState.startedAt) < 2500) {
            return false;
        }
        SimCursor.abortMarkings();
        SimCursor.abortAttempt();
        SimCursor.cancelCoast();
        SimCursor.cancelIdle();
        if (SimCursor._uiClickState) SimCursor.abortUiClick(true);

        const pickPt = (r) => {
            const padX = Math.min(6, r.width * 0.18);
            const padY = Math.min(5, r.height * 0.20);
            const maxOx = Math.max(0, r.width * 0.28);
            const maxOy = Math.max(0, r.height * 0.25);
            const ox = SimCursor._clamp(SimCursor._gauss() * r.width * 0.14, -maxOx, maxOx);
            const oy = SimCursor._clamp(SimCursor._gauss() * r.height * 0.14, -maxOy, maxOy);
            return {
                x: SimCursor._clamp(r.left + r.width / 2 + ox, r.left + padX, r.right - padX),
                y: SimCursor._clamp(r.top + r.height / 2 + oy, r.top + padY, r.bottom - padY)
            };
        };

        const uiGen = (SimCursor._uiClickGen = (SimCursor._uiClickGen || 0) + 1);
        const clickObj = { el, tag: opts.tag || "ui", pressed: false, startedAt: performance.now(), onCancel };
        SimCursor._uiClickState = clickObj;
        const cancelSelf = () => {
            if (SimCursor._uiClickState === clickObj) SimCursor.abortUiClick(true);
        };
        const curStart = SimCursor.getLivePt();
        const tgtPt = pickPt(rect);
        const dist = Math.hypot(tgtPt.x - curStart.x, tgtPt.y - curStart.y);
        const fast = Boolean(opts.fast);
        const moveDur = fast
            ? SimCursor._clamp(Math.max(70, dist / 2.6, 65 + 42 * Math.log2(1 + dist / 60)), 75, 220)
            : SimCursor._clamp(Math.max(150, dist / 1.15, 120 + 68 * Math.log2(1 + dist / 60)), 160, 620);

        const emitEnterHover = (target, pt) => {
            RT.syntheticActive = true;
            try {
                const init = { ...SimCursor.makeMouseInit(pt.x, pt.y, 0, true), button: 0, buttons: 0 };
                const peOver = SimCursor.createPointerEvent("pointerover", { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
                if (peOver) target.dispatchEvent?.(peOver);
                const meOver = SimCursor.createMouseEvent("mouseover", init);
                if (meOver) target.dispatchEvent?.(meOver);
                const peEnter = SimCursor.createPointerEvent("pointerenter", { ...init, bubbles: false, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
                if (peEnter) target.dispatchEvent?.(peEnter);
                const meEnter = SimCursor.createMouseEvent("mouseenter", { ...init, bubbles: false });
                if (meEnter) target.dispatchEvent?.(meEnter);
                const peMove = SimCursor.createPointerEvent("pointermove", { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
                if (peMove) target.dispatchEvent?.(peMove);
                const meMove = SimCursor.createMouseEvent("mousemove", init);
                if (meMove) target.dispatchEvent?.(meMove);
            } catch (_) {} finally {
                RT.syntheticActive = false;
            }
        };

        const pressAndRelease = (target, pt) => {
            if (uiGen !== SimCursor._uiClickGen || SimCursor._uiClickState !== clickObj) return;
            if (!isElReady(target) || (canClick && !canClick())) { cancelSelf(); return; }
            const liveRect = target.getBoundingClientRect();
            const livePt = (Math.hypot((liveRect.left + liveRect.width / 2) - pt.x, (liveRect.top + liveRect.height / 2) - pt.y) > Math.max(14, liveRect.width * 0.45))
                ? pickPt(liveRect)
                : pt;
            state._simMouse = { x: livePt.x, y: livePt.y, at: performance.now() };
            SimCursor.move(livePt.x, livePt.y, false);
            SimCursor.setDragging(true);
            clickObj.pressed = true;
            RT.syntheticActive = true;
            try {
                const init1 = { ...SimCursor.makeMouseInit(livePt.x, livePt.y, 1, true), button: 0, buttons: 1 };
                const pd = SimCursor.createPointerEvent("pointerdown", { ...init1, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0.5 });
                if (pd) target.dispatchEvent?.(pd);
                const md = SimCursor.createMouseEvent("mousedown", init1);
                if (md) target.dispatchEvent?.(md);
            } catch (_) {} finally {
                RT.syntheticActive = false;
            }
            const holdMs = Number.isFinite(opts.holdMs)
                ? opts.holdMs
                : (fast ? Math.round(24 + Math.random() * 24) : Math.round(SimCursor._clamp(SimCursor._logNorm(68, 0.25), 42, 125)));
            SimCursor._uiClickTimer = setTimeout(() => {
                SimCursor._uiClickTimer = 0;
                if (uiGen !== SimCursor._uiClickGen || SimCursor._uiClickState !== clickObj) return;
                clickObj.pressed = false;
                SimCursor.setDragging(false);
                SimCursor._uiClickState = null;
                SimCursor.active = false;
                if (!isElReady(target) || (canClick && !canClick())) {
                    if (onCancel) try { onCancel(); } catch (_) {}
                    return;
                }
                RT.syntheticActive = true;
                try {
                    const init0 = { ...SimCursor.makeMouseInit(livePt.x, livePt.y, 0, true), button: 0, buttons: 0 };
                    const pu = SimCursor.createPointerEvent("pointerup", { ...init0, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
                    if (pu) target.dispatchEvent?.(pu);
                    const mu = SimCursor.createMouseEvent("mouseup", init0);
                    if (mu) target.dispatchEvent?.(mu);
                    if (opts.rawMouseClick) {
                        const ck = SimCursor.createMouseEvent("click", init0);
                        if (ck) target.dispatchEvent?.(ck);
                    } else {
                        target.click?.();
                    }
                } catch (_) {} finally {
                    RT.syntheticActive = false;
                }
                if (onDone) try { onDone(true); } catch (_) {}
            }, holdMs);
        };

        SimCursor.setDragging(false);
        dispatchCurvedMouseSteps(curStart, tgtPt, moveDur,
            (x, y) => {
                if (uiGen !== SimCursor._uiClickGen || SimCursor._uiClickState !== clickObj) return;
                if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
                    RT.syntheticActive = true;
                    try {
                        const init = { ...SimCursor.makeMouseInit(x, y, 0, true), button: 0, buttons: 0 };
                        const ev = SimCursor.createMouseEvent("mousemove", init);
                        if (ev) el.dispatchEvent?.(ev);
                    } catch (_) {} finally {
                        RT.syntheticActive = false;
                    }
                }
            },
            () => {
                if (uiGen !== SimCursor._uiClickGen || SimCursor._uiClickState !== clickObj) return;
                if (!isElReady(el) || (canClick && !canClick())) { cancelSelf(); return; }
                const liveRect = el.getBoundingClientRect();
                const settlePt = (tgtPt.x >= liveRect.left && tgtPt.x <= liveRect.right && tgtPt.y >= liveRect.top && tgtPt.y <= liveRect.bottom)
                    ? tgtPt
                    : pickPt(liveRect);
                emitEnterHover(el, settlePt);
                const settleMs = Number.isFinite(opts.settleMs)
                    ? opts.settleMs
                    : (fast ? Math.round(25 + Math.random() * 30) : Math.round(SimCursor._clamp(SimCursor._logNorm(95, 0.30), 55, 175)));
                SimCursor._uiClickTimer = setTimeout(() => {
                    SimCursor._uiClickTimer = 0;
                    pressAndRelease(el, settlePt);
                }, settleMs);
            },
            cancelSelf,
            { kind: "ui_click", noSettle: fast }
        );
        return true;
    },

    hide: () => {
        SimCursor.abortUiClick(true);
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
            el.classList.remove("dragging", "marking", "hover-piece");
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