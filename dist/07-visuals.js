// ============================================================================
// BEST Cheat for Chess.com & Lichess v19.5.5 — 07-visuals.js
// Visual Overlays, Simulated Cursor, Tactical Pins, Ghost Board, PV & Eval Bar
// Generated from src/ by scripts/build.mjs (unminified, readable source).
// ============================================================================
(function () {
    "use strict";

    const __BC = (typeof globalThis !== "undefined" ? globalThis : window).__BEST_CHESS_MODULES__;
    if (!__BC) throw new Error("[BestChess] Module registry not initialized (load 01-core.js first).");

    // --- module: visuals/visual-manager.js ---
    __BC.define("visuals/visual-manager.js", function (module, exports, require) {
        const { state, settings } = require("core/state.js");
        const { isWcSite, isCgSite, isPuzzlePage, isSupportedScriptPage, isSilentOn, unwrapBoardEl, isVisibleDomEl, getCcPrimaryBoardEl, getMainBoardEl, isCcPartnerBoardEl, getActiveGame, isBoardFlipped } = require("core/config.js");
        const { drawCgNativeArrow } = require("chess/chessground-adapter.js");
        const { isStreamerHideOverlays } = require("features/cosmetics-streamer.js");
        const isBlunderGuardActive = (...args) => require("visuals/grade-promo-visuals.js").isBlunderGuardActive(...args);
        const isGradeGuarded = (...args) => require("visuals/grade-promo-visuals.js").isGradeGuarded(...args);
        const hasGuardedGrades = (...args) => require("visuals/grade-promo-visuals.js").hasGuardedGrades(...args);
        const drawOutline = (...args) => require("visuals/pv-multibest.js").drawOutline(...args);
        const drawArrow = (...args) => require("visuals/pv-multibest.js").drawArrow(...args);
        const predictMoveGrade = (...args) => require("engines/grader.js").predictMoveGrade(...args);

        // --- VISUAL MANAGER ---
        const Visuals = {
            add: (move, type) => {
                if (!move || settings.visualType === "none") {
                    Visuals.removeByType('bestmove');
                    Visuals.removeByType('analysis');
                    return;
                }
                if (isSilentOn() || isStreamerHideOverlays()) {
                    Visuals.removeByType('bestmove');
                    Visuals.removeByType('analysis');
                    return;
                }
                if ((type === 'bestmove' || type === 'analysis') && isBlunderGuardActive() && hasGuardedGrades()) {
                    const bgFen = state.lastSentFEN || state.lastSeenFEN;
                    const pred = bgFen ? predictMoveGrade(move, bgFen) : null;
                    if (pred?.meta && isGradeGuarded(pred.meta.code)) {
                        Visuals.removeByType(type);
                        if (type === 'bestmove') Visuals.removeByType('analysis');
                        return;
                    }
                }
                if (type === 'bestmove') {
                    Visuals.removeByType('bestmove');
                    Visuals.removeByType('analysis');
                } else if (type === 'analysis') {
                    Visuals.removeByType('analysis');
                }
                const safeMoveId = String(move).replace(/[^a-zA-Z0-9_-]/g, "_");
                const id = `vis-${type}-${safeMoveId}`;
                const existingIdx = state.visuals.findIndex(v => v.id === id);
                if (existingIdx !== -1) {
                    if (!state.visuals[existingIdx].isFading) return;
                    Visuals.remove(id);
                }

                if (!settings.highlightPersist && settings.visualDuration <= 0) return;

                if (settings.visualType === "nativeArrow") {
                    if (isCgSite() && !String(move).includes("@")) {
                        state.board = getMainBoardEl();
                        drawCgNativeArrow(move, id);
                        const interval = setInterval(() => {
                            const vis = state.visuals.find(v => v.id === id);
                            if (!vis || vis.isFading) { clearInterval(interval); return; }
                            if (!document.querySelector(`.cg-bot-native.${id}`)) drawCgNativeArrow(move, id);
                        }, 120);
                        const vis = { id, move, type, interval, timeoutId: null, isFading: false, timerStarted: false, isNative: true };
                        state.visuals.push(vis);
                        if (type === 'bestmove' && !settings.highlightPersist) Visuals.startTimer(id);
                        return;
                    }
                    const cb = getCcPrimaryBoardEl();
                    state.board = (cb && cb.game) ? cb : (getMainBoardEl() || cb);
                    if (state.board?.game?.markings && !String(move).includes("@")) {
                        try {
                            state.board.game.markings.addOne({
                                type: "arrow",
                                tags: ["Arrows", id],
                                data: {
                                    from: move.substring(0, 2),
                                    to: move.substring(2, 4)
                                }
                            });
                        } catch (_) {}
                        const vis = { id, move, type, interval: null, timeoutId: null, isFading: false, timerStarted: false, isNative: true };
                        state.visuals.push(vis);
                        if (type === 'bestmove' && !settings.highlightPersist) Visuals.startTimer(id);
                        return;
                    }
                }

                Visuals.draw(id, move);
                const interval = setInterval(() => {
                    const vis = state.visuals.find(v => v.id === id);
                    if (!vis || vis.isFading) { clearInterval(interval); return; }
                    Visuals.draw(id, move);
                }, 750);

                const vis = { id, move, type, interval, timeoutId: null, isFading: false, timerStarted: false, isNative: false };
                state.visuals.push(vis);
                if (type === 'bestmove' && !settings.highlightPersist) Visuals.startTimer(id);
            },
            _elMap: {},
            draw: (id, move) => {
                if (isSilentOn() || isStreamerHideOverlays() || (settings.visualType !== "arrow" && settings.visualType !== "outline")) return;
                if (!state.board || !state.board.isConnected || isCcPartnerBoardEl(state.board)) state.board = getMainBoardEl();
                if (!state.board) return;
                const curFlip = String(isBoardFlipped(state.board));
                const curKey = `${curFlip}|${settings.visualType}|${settings.highlightColor}|${settings.outlineWidth || 2}|${settings.arrowWidth || 15}|${settings.arrowOpacity ?? 0.85}`;
                const cachedEls = Visuals._elMap[id];
                if (cachedEls && cachedEls.length && cachedEls.every(el => el.isConnected && el.parentNode === state.board && el.dataset.visKey === curKey)) {
                    return;
                }
                document.querySelectorAll(`.${id}`).forEach(el => el.remove());
                if (settings.visualType === "outline") drawOutline(move, id, curKey);
                else drawArrow(move, id, curKey);
                Visuals._elMap[id] = Array.from(state.board.getElementsByClassName(id));
            },

            startTimer: (id) => {
                const vis = state.visuals.find(v => v.id === id);
                if (!vis || vis.timerStarted) return;
                vis.timerStarted = true;
                if (settings.visualDuration <= 0) {
                    Visuals.remove(id);
                    return;
                }
                if (settings.visualFadeOut) Visuals.fadeOut(id);
                else vis.timeoutId = setTimeout(() => Visuals.remove(id), settings.visualDuration * 1000);
            },
            onMovePlayed: () => {
                Visuals.removeByType('analysis');
                Visuals.clearPremoveHint();
                state.visuals.filter(v => v.type === 'bestmove').forEach(v => Visuals.startTimer(v.id));
            },
            _pmHintKey: "",
            showPremoveHint: (move) => {
                if (!move || move.length < 4 || String(move).includes("@") || !settings.showPremoveSuggestion || isPuzzlePage() || isSilentOn() || isStreamerHideOverlays()) {
                    Visuals.clearPremoveHint();
                    return;
                }
                if (!state.board || !state.board.isConnected || isCcPartnerBoardEl(state.board)) state.board = getMainBoardEl();
                if (!state.board) return;
                const flipped = isBoardFlipped(state.board);
                const key = `${move}|${flipped}`;
                const existing = state.board.querySelector(".board-pm-hint");
                if (existing && Visuals._pmHintKey === key) return;
                Visuals.clearPremoveHint();
                Visuals._pmHintKey = key;
                const from = move.slice(0, 2), to = move.slice(2, 4);
                const getCoords = (sq) => {
                    const file = sq.charCodeAt(0) - 97, rank = parseInt(sq[1], 10) - 1;
                    return flipped ? { x: (7 - file) * 12.5 + 6.25, y: rank * 12.5 + 6.25 } : { x: file * 12.5 + 6.25, y: (7 - rank) * 12.5 + 6.25 };
                };
                const start = getCoords(from), end = getCoords(to);
                const df = Math.abs(to.charCodeAt(0) - from.charCodeAt(0));
                const dr = Math.abs(parseInt(to[1], 10) - parseInt(from[1], 10));
                const isKnight = (df === 1 && dr === 2) || (df === 2 && dr === 1);
                const elbow = isKnight ? ((Math.abs(end.x - start.x) > Math.abs(end.y - start.y)) ? { x: end.x, y: start.y } : { x: start.x, y: end.y }) : start;
                const segDx = end.x - elbow.x, segDy = end.y - elbow.y;
                const segLen = Math.hypot(segDx, segDy) || 1;
                const ux = segDx / segLen, uy = segDy / segLen;
                const endLineX = end.x - ux * 3.8, endLineY = end.y - uy * 3.8;
                const px = -uy, py = ux;
                const ns = "http://www.w3.org/2000/svg";
                const svg = document.createElementNS(ns, "svg");
                svg.setAttribute("class", "board-pm-hint");
                svg.style.cssText = "position:absolute; top:0; left:0; width:100%; height:100%; pointer-events:none; z-index:195; filter:drop-shadow(0 0.7px 1.6px rgba(0,0,0,0.72));";
                svg.setAttribute("viewBox", "0 0 100 100");
                const grp = document.createElementNS(ns, "g");
                grp.setAttribute("opacity", "0.80");
                const color = "#a855f7";
                const line = document.createElementNS(ns, "path");
                line.setAttribute("d", require("visuals/pv-multibest.js").buildArrowPathD(start, elbow, endLineX, endLineY, isKnight));
                line.setAttribute("fill", "none");
                line.setAttribute("stroke", color);
                line.setAttribute("stroke-width", "1.45");
                line.setAttribute("stroke-dasharray", "2.4 1.6");
                line.setAttribute("stroke-linecap", "round");
                const poly = document.createElementNS(ns, "polygon");
                poly.setAttribute("points", `${end.x},${end.y} ${endLineX + px * 1.55},${endLineY + py * 1.55} ${endLineX - px * 1.55},${endLineY - py * 1.55}`);
                poly.setAttribute("fill", color);
                grp.appendChild(line);
                grp.appendChild(poly);
                svg.appendChild(grp);
                state.board.appendChild(svg);
            },
            clearPremoveHint: () => {
                Visuals._pmHintKey = "";
                document.querySelectorAll(".board-pm-hint").forEach(el => el.remove());
            },
            fadeOut: (id) => {
                const vis = state.visuals.find(v => v.id === id);
                if (!vis) return;
                vis.isFading = true;
                if (vis.interval) clearInterval(vis.interval);
                const secs = settings.visualDuration;
                const els = Array.from(document.querySelectorAll(`.${id}`));
                if (vis.isNative && els.length === 0) {
                    const cb = getCcPrimaryBoardEl();
                    const board = (state.board?.isConnected && !isCcPartnerBoardEl(state.board) && (unwrapBoardEl(state.board)?.game || state.board?.game)) ? state.board : ((cb && (unwrapBoardEl(cb)?.game || cb.game)) ? cb : getMainBoardEl());
                    const sq = vis.move ? vis.move.substring(0, 4) : "";
                    if (board && sq) {
                        const roots = [board, board.shadowRoot].filter(Boolean);
                        for (const root of roots) {
                            root.querySelectorAll(`[data-arrow="${sq}"], [id="arrow-${sq}"], .arrow-${sq}`).forEach(el => els.push(el));
                        }
                    }
                }
                if (els.length > 0) {
                    els.forEach(el => {
                        el.style.setProperty("opacity", "1", "important");
                        el.style.setProperty("transition", `opacity ${secs}s cubic-bezier(0.4, 0, 0.2, 1)`, "important");
                    });
                    requestAnimationFrame(() => {
                        requestAnimationFrame(() => {
                            if (!state.visuals.some(v => v.id === id)) return;
                            els.forEach(el => el.style.setProperty("opacity", "0", "important"));
                        });
                    });
                }
                vis.timeoutId = setTimeout(() => Visuals.remove(id), secs * 1000);
            },
            remove: (id) => {
                const idx = state.visuals.findIndex(v => v.id === id);
                const vis = idx !== -1 ? state.visuals[idx] : null;
                if (vis) {
                    if (vis.interval) clearInterval(vis.interval);
                    if (vis.timeoutId) clearTimeout(vis.timeoutId);
                    state.visuals.splice(idx, 1);
                }
                delete Visuals._elMap[id];
                document.querySelectorAll(`.${id}, .cg-bot-native.${id}`).forEach(el => el.remove());


                if ((vis?.isNative || settings.visualType === "nativeArrow") && !isCgSite()) {
                    const cb = getCcPrimaryBoardEl();
                    const board = (state.board?.isConnected && !isCcPartnerBoardEl(state.board) && (unwrapBoardEl(state.board)?.game || state.board?.game)) ? state.board : ((cb && (unwrapBoardEl(cb)?.game || cb.game)) ? cb : getMainBoardEl());
                    const mk = (unwrapBoardEl(board)?.game || board?.game)?.markings;
                    if (mk) {
                        try {
                            const from = vis?.move?.substring(0, 2);
                            const to = vis?.move?.substring(2, 4);
                            let cleared = false;
                            if (typeof mk.getAll === "function" && typeof mk.removeOne === "function") {
                                const mine = (mk.getAll() || []).filter(m =>
                                    m?.tags?.includes?.(id) ||
                                    (from && to && m?.type === "arrow" && m?.data?.from === from && m?.data?.to === to)
                                );
                                for (const m of mine) mk.removeOne(m.key ?? m);
                                const stillThere = (mk.getAll() || []).some(m =>
                                    m?.tags?.includes?.(id) ||
                                    (from && to && m?.type === "arrow" && m?.data?.from === from && m?.data?.to === to)
                                );
                                cleared = !stillThere;
                            }
                            if (!cleared && typeof mk.removeAll === "function") {
                                mk.removeAll();
                            }
                        } catch (_) {}
                    }
                }
            },
            removeByType: (type) => {
                const toRemove = state.visuals.filter(v => v.type === type);
                toRemove.forEach(v => Visuals.remove(v.id));
            }
        };

        function isActiveGameInProgress() {
            if (isPuzzlePage() || state.isBrowsingHistory) return false;
            const g = getActiveGame();
            if (!g) return false;
            if (typeof g.isViewingLive === "function" && !g.isViewingLive()) return false;
            if (typeof g.isGameOver === "function" && g.isGameOver()) return false;
            if (typeof g.isPlaying === "function" && !g.isPlaying()) return false;
            return Boolean(state.lastSeenFEN);
        }

        function isLiveGameActive() {
            const now = performance.now();
            if (state._liveGameActiveCache && (now - state._liveGameActiveCache.at) < 200) {
                return state._liveGameActiveCache.val;
            }
            const compute = () => {
                if (isPuzzlePage() || !isSupportedScriptPage()) return false;
                const g = getActiveGame();
                if (!g) return false;
                if (typeof g.isGameOver === "function" && g.isGameOver()) return false;
                if (!isWcSite()) {
                    const overEls = document.querySelectorAll('.game-result-component, .game-over-modal-content, .game-over-modal-shell-content, .game-over-modal-shell-container, [class*="game-over-modal"], .daily-game-footer-game-over, .result-wrap');
                    for (const oe of overEls) { if (isVisibleDomEl(oe)) return false; }
                }
                if (isCgSite()) return document.body.classList.contains("playing") && Boolean(state.lastSeenFEN);
                let pa = null;
                try { pa = typeof g.getPlayingAs === "function" ? g.getPlayingAs() : null; } catch (_) {}
                const hasSeat = (pa === 1 || pa === 2 || pa === "w" || pa === "b" || pa === "white" || pa === "black");
                if (!hasSeat) return false;
                if (typeof g.isPlaying === "function" && !g.isPlaying()) return false;
                return Boolean(state.lastSeenFEN);
            };
            const val = compute();
            state._liveGameActiveCache = { val, at: now };
            return val;
        }

        Object.assign(exports, {
            Visuals,
            isActiveGameInProgress,
            isLiveGameActive
        });
    });

    // --- module: visuals/sim-cursor.js ---
    __BC.define("visuals/sim-cursor.js", function (module, exports, require) {
        const { RT } = require("core/runtime.js");
        const { state, settings } = require("core/state.js");
        const { _pageWin, isWcSite, isCgSite, isPuzzlePage, isSimMouseOn, isSilentOn, getActiveGame, isBoardFlipped, isFairyVariantContext } = require("core/config.js");
        const { fenToBoard64 } = require("chess/board-fen.js");
        const { ChessMini } = require("chess/chess-mini.js");
        const { readRawClocks } = require("analysis/clocks.js");
        const seeCapture = (...args) => require("engines/grader.js").seeCapture(...args);
        const { isOverlayHidden } = require("features/cosmetics-streamer.js");
        const { MouseMods, getEffectiveMouseSettings } = require("features/studio-mods.js");
        const { isActiveGameInProgress } = require("visuals/visual-manager.js");
        const isUserTurn = (...args) => require("analysis/dispatch.js").isUserTurn(...args);
        const dispatchCurvedMouseSteps = (...args) => require("automation/hover-premove.js").dispatchCurvedMouseSteps(...args);
        const getActiveBoardEl = (...args) => require("automation/hover-premove.js").getActiveBoardEl(...args);
        const getBoardGridEl = (...args) => require("automation/hover-premove.js").getBoardGridEl(...args);
        const getOffBoardCancelPt = (...args) => require("automation/hover-premove.js").getOffBoardCancelPt(...args);
        const dispatchBoardHoverPress = (...args) => require("automation/hover-premove.js").dispatchBoardHoverPress(...args);
        const dispatchBoardHoverMove = (...args) => require("automation/hover-premove.js").dispatchBoardHoverMove(...args);
        const dispatchBoardHoverRelease = (...args) => require("automation/hover-premove.js").dispatchBoardHoverRelease(...args);
        const dispatchRightClickEvent = (...args) => require("automation/hover-premove.js").dispatchRightClickEvent(...args);
        const deselectBoardSelection = (...args) => require("automation/hover-premove.js").deselectBoardSelection(...args);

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
                    return Boolean(require("automation/hover-premove.js").hasActivePremove(b));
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
    });

    // --- module: visuals/grade-promo-visuals.js ---
    __BC.define("visuals/grade-promo-visuals.js", function (module, exports, require) {
        const { getEngineById } = require("engines/registry.js");
        const { state, settings } = require("core/state.js");
        const { hexToRgb } = require("core/colors.js");
        const { isCgSite, isPuzzlePage, isSilentOn, getMainBoardEl, isCcPartnerBoardEl, getActiveGame, isBoardFlipped, positionSquareEl, isFairyVariantContext } = require("core/config.js");
        const { isOverlayHidden } = require("features/cosmetics-streamer.js");
        const getActiveBoardEl = (...args) => require("automation/hover-premove.js").getActiveBoardEl(...args);

        // --- 3RD-PARTY STOCKFISH 19 LITE MOVE GRADING ENGINE & BADGE ---
        const PROMO_CLS_RES = { q: /\b[wb]q\b/, r: /\b[wb]r\b/, b: /\b[wb]b\b/, n: /\b[wb]n\b/ };
        const getTargetGradeDepth = () => Math.min(20, Math.max(10, parseInt(settings.gradeDepth, 10) || 15));
        const GRADE_META = {
            genius:         { code: "genius",         label: "Genius",          symbol: "!!!", color: "#00d8ff" },
            brilliant:      { code: "brilliant",      label: "Brilliant",       symbol: "!!",  color: "#26c2a3" },
            checkmate:      { code: "checkmate",      label: "Checkmate",       symbol: "#",   color: "#16a34a" },
            onlyMove:       { code: "onlyMove",       label: "Only Move",       symbol: "□",   color: "#0ea5e9" },
            great:          { code: "great",          label: "Great",           symbol: "!",   color: "#749bbf" },
            novelty:        { code: "novelty",        label: "Novelty",         symbol: "N",   color: "#06b6d4" },
            theoryPlus:     { code: "theoryPlus",     label: "Theory+",         symbol: "📖+", color: "#c29b61" },
            book:           { code: "book",           label: "Book",            symbol: "📖",  color: "#a88865" },
            best:           { code: "best",           label: "Best",            symbol: "★",   color: "#81b64c" },
            lucky:          { code: "lucky",          label: "Lucky",           symbol: "🍀",  color: "#10b981" },
            excellent:      { code: "excellent",      label: "Excellent",       symbol: "👍",  color: "#96bc4b" },
            interesting:    { code: "interesting",    label: "Interesting",     symbol: "!?",  color: "#a855f7" },
            good:           { code: "good",           label: "Good",            symbol: "✓",   color: "#95b776" },
            dubious:        { code: "dubious",        label: "Dubious",         symbol: "?!",  color: "#eab308" },
            inaccuracy:     { code: "inaccuracy",     label: "Inaccuracy",      symbol: "?!",  color: "#f7c631" },
            miss:           { code: "miss",           label: "Miss",            symbol: "✕",   color: "#ff7769" },
            missPlus:       { code: "missPlus",       label: "How?!",           symbol: "‽",   color: "#f43f5e" },
            mistake:        { code: "mistake",        label: "Mistake",         symbol: "?",   color: "#e6912c" },
            mouseSlip:      { code: "mouseSlip",      label: "Mouse Slip",      symbol: "🖱",  color: "#fb923c" },
            stalemateThrow: { code: "stalemateThrow", label: "Stalemate Throw", symbol: "½?",  color: "#f97316" },
            botez:          { code: "botez",          label: "Botez Gambit",    symbol: "♛?",  color: "#e11d48" },
            blunder:        { code: "blunder",        label: "Blunder",         symbol: "??",  color: "#ca3431" },
            superBlunder:   { code: "superBlunder",   label: "Super Blunder",   symbol: "??!", color: "#991b1b" },
            megaBlunder:    { code: "megaBlunder",    label: "Mega Blunder",    symbol: "💀",  color: "#7f1d1d" },
            resign:         { code: "resign",         label: "Resign",          symbol: "🏳",  color: "#6b7280" }
        };

        const CUSTOM_GRADE_DEFS = [
            { code: "genius",         group: "Tactical & Skill",  desc: "Top-line sound sacrifice with huge eval gap or major sac (above Brilliant)." },
            { code: "checkmate",      group: "Tactical & Skill",  desc: "Move directly delivers checkmate (#) on the board." },
            { code: "onlyMove",       group: "Tactical & Skill",  desc: "Forced single move or sole survival move avoiding a losing position." },
            { code: "novelty",        group: "Tactical & Skill",  desc: "Strong first-out-of-book theoretical novelty in the opening." },
            { code: "theoryPlus",     group: "Tactical & Skill",  desc: "Deep opening theory (ply 12+) or strong theoretical novelty out of book." },
            { code: "interesting",    group: "Community & Style", desc: "Sharp, provocative, or double-edged idea (!?) creating complications." },
            { code: "lucky",          group: "Community & Style", desc: "Risky/accidental move that works, or miracle save after opponent blunder." },
            { code: "dubious",        group: "Community & Style", desc: "Overextended or borderline weakening move (?!) just shy of Inaccuracy." },
            { code: "missPlus",       group: "Meme & Blunders",   desc: "How?! — Missed a forced mate or free huge blunder from opponent." },
            { code: "mouseSlip",      group: "Meme & Blunders",   desc: "Accidental adjacent-square slip or botched castling move." },
            { code: "stalemateThrow", group: "Meme & Blunders",   desc: "Delivered stalemate or threw away an overwhelmingly winning position into a draw." },
            { code: "botez",          group: "Meme & Blunders",   desc: "Hung your own Queen for free or for inadequate compensation." },
            { code: "superBlunder",   group: "Meme & Blunders",   desc: "Catastrophic throw (35%+ win loss, winning-to-lost collapse, or hung mate-in-1)." },
            { code: "megaBlunder",    group: "Meme & Blunders",   desc: "Ultimate throw (55%+ win loss, mate-to-dead-lost, or hung mate from clear win)." },
            { code: "resign",         group: "Meme & Blunders",   desc: "Non-best move in a completely hopeless / forced-mate position." }
        ];

        const STANDARD_GRADE_CODES = ["brilliant", "great", "best", "excellent", "good", "book", "inaccuracy", "miss", "mistake", "blunder"];
        const STANDARD_GRADE_SET = new Set(STANDARD_GRADE_CODES);
        const ALL_GRADE_ORDER = [
            "genius", "brilliant", "checkmate", "onlyMove", "great", "novelty", "theoryPlus", "book",
            "best", "lucky", "excellent", "interesting", "good", "dubious", "inaccuracy", "mistake",
            "miss", "missPlus", "mouseSlip", "stalemateThrow", "botez", "blunder", "superBlunder",
            "megaBlunder", "resign"
        ];
        const BLUNDER_GUARD_PRESETS = {
            blunders: ["blunder", "superBlunder", "megaBlunder", "botez", "stalemateThrow", "mouseSlip"],
            mistakes: ["blunder", "superBlunder", "megaBlunder", "botez", "stalemateThrow", "mouseSlip", "mistake", "miss", "missPlus"],
            inaccuracies: ["blunder", "superBlunder", "megaBlunder", "botez", "stalemateThrow", "mouseSlip", "mistake", "miss", "missPlus", "inaccuracy", "dubious", "resign"]
        };
        const STD_GRADE_DESCS = {
            brilliant: "Sound non-pawn sacrifice maintaining a playable or winning edge (!!).",
            great: "Critical strong move finding a narrow edge or turning the game (!).",
            best: "Top engine move or within 0.6% win probability of optimal (★).",
            excellent: "Very strong move within 2.4% win probability of the best move.",
            good: "Playable move within 5.5% win probability of the best move.",
            book: "Recognized opening theory move from the ECO book.",
            inaccuracy: "Slight slip losing ~5.5%–10% win probability (?!).",
            miss: "Failed to capitalize on a major opponent blunder (✕).",
            mistake: "Clear error losing ~10%–20% win probability (?).",
            blunder: "Severe error losing 20%+ win probability or hanging mate/material (??)."
        };

        function isCustomGradeOn(code) {
            return Boolean(settings.customGrades && settings.customGrades[code]);
        }

        function getCustomGradeCount() {
            const cg = settings.customGrades || {};
            return CUSTOM_GRADE_DEFS.filter(d => Boolean(cg[d.code])).length;
        }

        function getActiveGradeCodes() {
            return ALL_GRADE_ORDER.filter(code => STANDARD_GRADE_SET.has(code) || isCustomGradeOn(code));
        }

        function isBlunderGuardActive(game = null) {
            return Boolean(settings.moveGrading && settings.blunderGuard && !isPuzzlePage() && !isFairyVariantContext(game ?? getActiveGame()));
        }

        function isGradeGuarded(code) {
            return Boolean(
                code &&
                code !== "pending" &&
                (STANDARD_GRADE_SET.has(code) || isCustomGradeOn(code)) &&
                settings.blunderGuardGrades &&
                settings.blunderGuardGrades[code]
            );
        }

        function getGuardedActiveGradeCodes() {
            const active = getActiveGradeCodes();
            return active.filter(code => isGradeGuarded(code));
        }

        function hasGuardedGrades() {
            return getGuardedActiveGradeCodes().length > 0;
        }

        function getGradeDesc(code) {
            if (STD_GRADE_DESCS[code]) return STD_GRADE_DESCS[code];
            const def = CUSTOM_GRADE_DEFS.find(d => d.code === code);
            return def ? def.desc : "";
        }

        function gradeIconSvg(code, px = 14) {
            const s = `width:${px}px;height:${px}px;display:block;flex-shrink:0;`;
            switch (code) {
                case "genius":
                    return `<svg viewBox="0 0 24 24" style="${s}" fill="#fff"><path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5zm0 2h14v2H5v-2z"/></svg>`;
                case "best":
                    return `<svg viewBox="0 0 24 24" style="${s}" fill="#fff"><path d="M12 2.4l2.9 5.88 6.49.94-4.7 4.58 1.11 6.46L12 17.21l-5.8 3.05 1.11-6.46-4.7-4.58 6.49-.94z"/></svg>`;
                case "onlyMove":
                    return `<svg viewBox="0 0 24 24" style="${s}" fill="none" stroke="#fff" stroke-width="2.6"><rect x="5" y="5" width="14" height="14" rx="2.5"/></svg>`;
                case "excellent":
                    return `<svg viewBox="0 0 24 24" style="${s}" fill="#fff"><path d="M2 21h4V9H2v12zm20-11c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.59 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z"/></svg>`;
                case "good":
                    return `<svg viewBox="0 0 24 24" style="${s}" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
                case "book":
                    return `<svg viewBox="0 0 24 24" style="${s}" fill="#fff"><path d="M19 3H7a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h12a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1zM7 5h10v11H7a2.98 2.98 0 0 0-1 .17V6a1 1 0 0 1 1-1zm0 14a1 1 0 0 1 0-2h10v2H7z"/></svg>`;
                case "theoryPlus":
                    return `<svg viewBox="0 0 24 24" style="${s}" fill="#fff"><path d="M14 3H6a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h12a1 1 0 0 0 1-1v-8h-2v6H6a1 1 0 0 1 0-2h7V5h1V3zm5 1V1h-2v3h-3v2h3v3h2V6h3V4h-3z"/></svg>`;
                case "lucky":
                    return `<svg viewBox="0 0 24 24" style="${s}" fill="#fff"><path d="M12 12c-2.2-2.2-2.2-5.8 0-8 2.2 2.2 2.2 5.8 0 8zm0 0c2.2-2.2 5.8-2.2 8 0-2.2 2.2-5.8 2.2-8 0zm0 0c-2.2 2.2-5.8 2.2-8 0 2.2-2.2 5.8-2.2 8 0zm0 0c2.2 2.2 2.2 5.8 0 8-1.4-1.4-1.9-3.5-1.5-5.3L7 21h2l3-9z"/></svg>`;
                case "miss":
                    return `<svg viewBox="0 0 24 24" style="${s}" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
                case "mouseSlip":
                    return `<svg viewBox="0 0 24 24" style="${s}" fill="#fff"><path d="M5 3l14 9-6.2 1.6L9.5 20 5 3z"/></svg>`;
                case "botez":
                    return `<svg viewBox="0 0 24 24" style="${s}" fill="#fff"><path d="M4 18h16v2H4v-2zm1-2L3 7l5 4 4-6 4 6 5-4-2 9H5z"/></svg>`;
                case "megaBlunder":
                    return `<svg viewBox="0 0 24 24" style="${s}" fill="#fff"><path d="M12 2a8 8 0 0 0-8 8c0 2.8 1.4 5.2 3.6 6.6V19a2 2 0 0 0 2 2h4.8a2 2 0 0 0 2-2v-2.4A7.98 7.98 0 0 0 20 10a8 8 0 0 0-8-8zM9 13a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm6 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm-4.5 5v-2h3v2h-3z"/></svg>`;
                case "resign":
                    return `<svg viewBox="0 0 24 24" style="${s}" fill="#fff"><path d="M6 3v18h2v-7h5l1 2h6V6h-5l-1-2H6z"/></svg>`;
                default:
                    return null;
            }
        }

        function gradeBadgeInnerHtml(meta, iconPx) {
            const svg = gradeIconSvg(meta.code, iconPx);
            return svg || meta.symbol;
        }

        function isMaiaLocalActive() {
            return settings.engineMode === "local" && getEngineById(settings.localModelId || "sf19_lite").format === "onnx";
        }

        const GradeVisual = {
            sq: null,
            meta: null,
            items: [],
            interval: null,
            show: (sq, meta) => {
                if (!sq || !meta || !settings.moveGrading || isSilentOn() || isOverlayHidden("grades")) { GradeVisual.clear(); return; }
                GradeVisual.sq = sq;
                GradeVisual.meta = meta;
                GradeVisual.items = [{ sq, meta, who: "Any" }];
                GradeVisual.draw();
                if (!GradeVisual.interval) GradeVisual.interval = setInterval(GradeVisual.draw, 260);
            },
            sync: () => {
                if (!settings.moveGrading || isSilentOn() || isOverlayHidden("grades")) { GradeVisual.clear(); return; }
                const disp = settings.gradeDisplay || "both";
                const u = (disp === "both" || disp === "you") ? state.lastUserGrade : null;
                const o = (disp === "both" || disp === "opp") ? state.lastOppGrade : null;
                const list = [];
                if (u?.sq && u?.meta && o?.sq && o?.meta && u.sq === o.sq) {
                    const pick = ((u.ply || 0) >= (o.ply || 0) || state.lastGrade?.who === "You") ? u : o;
                    list.push({ sq: pick.sq, meta: pick.meta, who: pick.who || "Any" });
                } else {
                    if (u?.sq && u?.meta) list.push({ sq: u.sq, meta: u.meta, who: "You" });
                    if (o?.sq && o?.meta) list.push({ sq: o.sq, meta: o.meta, who: "Opp" });
                }
                GradeVisual.items = list;
                GradeVisual.sq = list[0]?.sq || null;
                GradeVisual.meta = list[0]?.meta || null;
                if (!list.length) { GradeVisual.clear(); return; }
                GradeVisual.draw();
                if (!GradeVisual.interval) GradeVisual.interval = setInterval(GradeVisual.draw, 260);

            },
            _els: [],
            draw: () => {
                if (!GradeVisual.items.length || !settings.moveGrading || isSilentOn() || isOverlayHidden("grades")) { GradeVisual.clear(); return; }
                if (!state.board || !state.board.isConnected || isCcPartnerBoardEl(state.board)) state.board = getMainBoardEl();
                if (!state.board) return;
                const curFlip = String(isBoardFlipped(state.board));
                const sig = GradeVisual.items.map(it => `${it.who}:${it.sq}:${it.meta.code}`).join("|") + "|" + curFlip;
                const cached = GradeVisual._els;
                if (cached.length === GradeVisual.items.length && cached[0].isConnected && cached[0].parentNode === state.board && cached[0].dataset.sig === sig) return;
                document.querySelectorAll(".board-grade-badge, .board-grade-tint").forEach(el => el.remove());


                const sqPx = Math.max(36, (state.board.clientWidth || 560) / 8);
                for (const item of GradeVisual.items) {
                    const { sq, meta } = item;
                    if (!sq || !meta) continue;
                    const sqId = `${sq.charCodeAt(0) - 96}${sq.charAt(1)}`;
                    const fontPx = Math.max(11, Math.round(sqPx * (meta.symbol.length >= 3 ? 0.15 : (meta.symbol.length > 1 ? 0.19 : 0.22))));

                    const tint = document.createElement("div");
                    tint.className = `square-${sqId} board-grade-tint`;
                    tint.style.cssText = `position:absolute; pointer-events:none !important; z-index:140 !important; width:12.5%; height:12.5%; background:${meta.color}; opacity:0.22; box-sizing:border-box; transition:none !important;`;
                    positionSquareEl(tint, sq, state.board);
                    state.board.appendChild(tint);

                    const wrap = document.createElement("div");
                    wrap.className = `square-${sqId} board-grade-badge`;
                    wrap.dataset.sig = sig;
                    wrap.dataset.sq = sq;
                    wrap.dataset.code = meta.code;
                    wrap.dataset.flip = curFlip;
                    wrap.style.cssText = "position:absolute; pointer-events:none !important; z-index:260 !important; width:12.5%; height:12.5%; display:flex; justify-content:flex-end; align-items:flex-start; box-sizing:border-box; transition:none !important;";
                    positionSquareEl(wrap, sq, state.board);
                    const pill = document.createElement("div");
                    pill.innerHTML = gradeBadgeInnerHtml(meta, Math.max(12, Math.round(sqPx * 0.23)));
                    pill.style.cssText = `width:40%; height:40%; border-radius:50%; background:${meta.color}; color:#ffffff; font-weight:900; font-size:${fontPx}px; letter-spacing:-0.04em; line-height:1; display:flex; align-items:center; justify-content:center; box-shadow:0 3px 10px rgba(0,0,0,0.6), inset 0 1px 2px rgba(255,255,255,0.35); border:2px solid #ffffff; transform:translate(22%, -22%); font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;`;
                    wrap.appendChild(pill);
                    state.board.appendChild(wrap);
                }
                GradeVisual._els = Array.from(state.board.getElementsByClassName("board-grade-badge"));
            },
            clear: () => {
                if (GradeVisual.interval) { clearInterval(GradeVisual.interval); GradeVisual.interval = null; }
                GradeVisual.sq = null;
                GradeVisual.meta = null;
                GradeVisual.items = [];
                GradeVisual._els = [];
                document.querySelectorAll(".board-grade-badge, .board-grade-tint").forEach(el => el.remove());
            }

        };

        const PromoVisual = {
            _lastSig: "",
            getRecommendedPromoChar: () => {
                const pickChar = (uci) => (uci && typeof uci === "string" && /^[a-h][1-8][a-h][1-8][qrbn]$/i.test(uci)) ? uci[4].toLowerCase() : null;
                const guardOn = isBlunderGuardActive() && hasGuardedGrades();
                const guardFen = guardOn ? (state.lastSentFEN || state.lastSeenFEN) : "";
                const isAllowed = (uci) => {
                    if (!guardOn || !guardFen || !uci) return true;
                    const pred = require("engines/grader.js").predictMoveGrade(uci, guardFen);
                    return !(pred?.meta && isGradeGuarded(pred.meta.code));
                };
                let ch = pickChar(state.currentBestMove);
                if (ch && isAllowed(state.currentBestMove)) return ch;
                if (Array.isArray(state.lastCandidates)) {
                    for (const c of state.lastCandidates) {
                        ch = pickChar(c?.move);
                        if (ch && isAllowed(c.move)) return ch;
                    }
                }
                if (state.lastRecommendedPromo) {
                    const p = state.lastRecommendedPromo;
                    if (p.fen === state.lastSeenFEN || (performance.now() - (p.at || 0)) < 4000) {
                        ch = pickChar(p.move);
                        if (ch && isAllowed(p.move)) return ch;
                    }
                }
                return null;
            },
            findContainers: () => {
                const isVis = (el) => {
                    if (!el || !el.isConnected) return false;
                    const cs = getComputedStyle(el);
                    if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) return false;
                    const r = el.getBoundingClientRect();
                    return r.width > 12 && r.height > 12;
                };
                const out = [];
                const seen = new Set();
                const add = (el) => {
                    if (el && !seen.has(el) && isVis(el)) {
                        seen.add(el);
                        out.push(el);
                    }
                };
                if (isCgSite()) {
                    document.querySelectorAll("#promotion-choice, .promotion-choice").forEach(add);
                } else {
                    const boardEl = getActiveBoardEl();
                    const roots = [document, boardEl, boardEl?.shadowRoot].filter(Boolean);
                    for (const root of roots) {
                        root.querySelectorAll(".promotion-window, .promotion-menu").forEach(add);
                    }
                }
                return out;
            },
            matchPieceEl: (container, promoChar) => {
                if (!container || !promoChar) return null;
                const roleMap = { q: "queen", r: "rook", b: "bishop", n: "knight" };
                const role = roleMap[promoChar];
                if (!role) return null;

                if (isCgSite()) {
                    const pEl = container.querySelector(`piece.${role}`);
                    if (pEl) return pEl.closest("square") || pEl;
                    return null;
                }
                const items = Array.from(container.querySelectorAll(".promotion-piece, [data-piece], [data-type], button"));
                for (const el of items) {
                    const cls = String(el.className || "").toLowerCase();
                    const dp = String(el.dataset?.piece || "").toLowerCase();
                    const dt = String(el.dataset?.type || "").toLowerCase();
                    const aria = String(el.getAttribute("aria-label") || el.getAttribute("title") || "").toLowerCase();
                    if (
                        dt === promoChar ||
                        dp === promoChar ||
                        dp === `w${promoChar}` ||
                        dp === `b${promoChar}` ||
                        Boolean(PROMO_CLS_RES[promoChar]?.test(cls)) ||
                        cls.includes(role) ||
                        aria.includes(role)
                    ) {
                        return el;
                    }
                }
                return null;
            },
            clear: () => {
                PromoVisual._lastSig = "";
                const roots = [document, getActiveBoardEl(), getActiveBoardEl()?.shadowRoot].filter(Boolean);
                for (const root of roots) {
                    root.querySelectorAll(".sf-promo-overlay, .sf-promo-badge").forEach(el => el.remove());
                    root.querySelectorAll("[data-sf-promo-pos]").forEach(el => {
                        delete el.dataset.sfPromoPos;
                        el.style.position = "";
                    });
                }
            },
            draw: () => {
                if (isSilentOn() || isOverlayHidden("arrows")) {
                    if (PromoVisual._lastSig) PromoVisual.clear();
                    return;
                }
                if (!PromoVisual._lastSig && !state.lastRecommendedPromo) {
                    if (isCgSite()) {
                        if (!document.getElementById("promotion-choice")) return;
                    } else if (!document.querySelector(".promotion-window, .promotion-menu") && !state.board?.shadowRoot?.querySelector(".promotion-window, .promotion-menu")) {
                        return;
                    }
                }
                const containers = PromoVisual.findContainers();

                if (!containers.length) {
                    if (PromoVisual._lastSig) PromoVisual.clear();
                    return;
                }
                const promoChar = PromoVisual.getRecommendedPromoChar();
                if (!promoChar) {
                    if (PromoVisual._lastSig) PromoVisual.clear();
                    return;
                }
                const col = settings.highlightColor || "#00eeff";
                const { r, g, b } = hexToRgb(col);
                const sig = `${promoChar}|${col}|${containers.length}`;
                const existing = containers[0].querySelector(".sf-promo-overlay");
                if (PromoVisual._lastSig === sig && existing && existing.dataset.sig === sig) return;

                PromoVisual.clear();
                PromoVisual._lastSig = sig;
                const labelMap = { q: "Q", r: "R", b: "B", n: "N" };
                const badgeTxt = `★ ${labelMap[promoChar] || promoChar.toUpperCase()}`;

                for (const cont of containers) {
                    const target = PromoVisual.matchPieceEl(cont, promoChar);
                    if (!target) continue;
                    if (getComputedStyle(target).position === "static") {
                        target.dataset.sfPromoPos = "1";
                        target.style.position = "relative";
                    }
                    const ov = document.createElement("div");
                    ov.className = "sf-promo-overlay";
                    ov.dataset.sig = sig;
                    ov.style.cssText = `position:absolute; inset:2px; border-radius:8px; pointer-events:none !important; z-index:950 !important; border:3px solid ${col}; background:rgba(${r},${g},${b},0.16); box-shadow:0 0 14px rgba(${r},${g},${b},0.85), inset 0 0 8px rgba(${r},${g},${b},0.45); box-sizing:border-box;`;
                    const badge = document.createElement("div");
                    badge.className = "sf-promo-badge";
                    badge.textContent = badgeTxt;
                    badge.style.cssText = `position:absolute; top:3px; right:3px; padding:1px 5px; border-radius:999px; pointer-events:none !important; z-index:951 !important; background:${col}; color:#0b0f14; font-weight:900; font-size:10px; line-height:1.2; box-shadow:0 2px 6px rgba(0,0,0,0.65); border:1.5px solid #ffffff; font-family:ui-monospace,SFMono-Regular,Menlo,monospace;`;
                    target.appendChild(ov);
                    target.appendChild(badge);
                }
            }
        };

        Object.assign(exports, {
            getTargetGradeDepth,
            GRADE_META,
            STANDARD_GRADE_CODES,
            ALL_GRADE_ORDER,
            BLUNDER_GUARD_PRESETS,
            CUSTOM_GRADE_DEFS,
            isCustomGradeOn,
            getCustomGradeCount,
            getActiveGradeCodes,
            isBlunderGuardActive,
            isGradeGuarded,
            getGuardedActiveGradeCodes,
            hasGuardedGrades,
            getGradeDesc,
            gradeIconSvg,
            gradeBadgeInnerHtml,
            isMaiaLocalActive,
            GradeVisual,
            PromoVisual
        });
    });

    // --- module: visuals/tactical-overlays.js ---
    __BC.define("visuals/tactical-overlays.js", function (module, exports, require) {
        const { state, settings } = require("core/state.js");
        const { isSilentOn, getMainBoardEl, isBoardFlipped, positionSquareEl } = require("core/config.js");
        const { saveSetting } = require("core/storage.js");
        const { isAttackedBy, fenToBoard64 } = require("chess/board-fen.js");
        const { isOverlayHidden } = require("features/cosmetics-streamer.js");
        const buildArrowPathD = (...args) => require("visuals/pv-multibest.js").buildArrowPathD(...args);
        const findLeastValuableAttacker = (...args) => require("engines/grader.js").findLeastValuableAttacker(...args);
        const seeCapture = (...args) => require("engines/grader.js").seeCapture(...args);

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

        const PIN_PVAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
        const PIN_ORTHO = [[-1, 0], [1, 0], [0, -1], [0, 1]];
        const PIN_DIAG  = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
        const PIN_QUEEN = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]];

        function detectPinsForSide(b64, friendlyIsWhite, kingOnly = false) {
            if (!b64) return [];
            const oppIsWhite = !friendlyIsWhite;
            const isEnemy = (c) => c !== "." && (oppIsWhite ? c === c.toUpperCase() : c === c.toLowerCase());
            const pins = [];

            for (let pinnerIdx = 0; pinnerIdx < 64; pinnerIdx++) {
                const pCh = b64[pinnerIdx];
                if (!isEnemy(pCh)) continue;
                const pLow = pCh.toLowerCase();
                if (pLow !== "b" && pLow !== "r" && pLow !== "q") continue;
                const dirs = pLow === "r" ? PIN_ORTHO : (pLow === "b" ? PIN_DIAG : PIN_QUEEN);
                const pr = Math.floor(pinnerIdx / 8), pf = pinnerIdx % 8;
                const pinnerVal = PIN_PVAL[pLow] || 0;

                for (const [dr, df] of dirs) {
                    let rr = pr + dr, ff = pf + df;
                    let first = null;
                    while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
                        const idx = rr * 8 + ff;
                        const ch = b64[idx];
                        if (ch === ".") { rr += dr; ff += df; continue; }
                        if (isEnemy(ch)) break;
                        if (!first) {
                            first = { idx, piece: ch.toLowerCase(), val: PIN_PVAL[ch.toLowerCase()] || 0 };
                            if (first.piece === "k") break;
                            rr += dr; ff += df;
                            continue;
                        }
                        const targetPiece = ch.toLowerCase();
                        const targetVal = PIN_PVAL[targetPiece] || 0;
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
                if (isSilentOn() || isOverlayHidden("tactical") || !isAnyTacticalOverlayOn() || !nextFen) {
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
                if (isSilentOn() || isOverlayHidden("tactical") || !isAnyTacticalOverlayOn() || !DefenseVisual.fen) {
                    DefenseVisual.clear();
                    return;
                }
                state.board = getMainBoardEl();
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
    });

    // --- module: visuals/pv-multibest.js ---
    __BC.define("visuals/pv-multibest.js", function (module, exports, require) {
        const { state, settings } = require("core/state.js");
        const { hexToRgb } = require("core/colors.js");
        const { isPuzzlePage, isHumanModeActive, isSilentOn, isPvArrowsOn, getMainBoardEl, isCcPartnerBoardEl, getActiveGame, isBoardFlipped } = require("core/config.js");
        const { isAttackedBy, fenToBoard64 } = require("chess/board-fen.js");
        const { findCcBughouseHandPieceEl } = require("chess/cc-variants-adapter.js");
        const { isStreamerHideOverlays } = require("features/cosmetics-streamer.js");
        const { OpeningBook } = require("chess/openings-book.js");
        const { getTargetGradeDepth, GRADE_META, isBlunderGuardActive, isGradeGuarded, getGuardedActiveGradeCodes, hasGuardedGrades, gradeBadgeInnerHtml, isMaiaLocalActive } = require("visuals/grade-promo-visuals.js");
        const evalToWinPct = (...args) => require("engines/grader.js").evalToWinPct(...args);
        const initGraderEngine = (...args) => require("engines/grader.js").initGraderEngine(...args);
        const pumpGraderQueue = (...args) => require("engines/grader.js").pumpGraderQueue(...args);
        const enqueueGraderFen = (...args) => require("engines/grader.js").enqueueGraderFen(...args);
        const seeCapture = (...args) => require("engines/grader.js").seeCapture(...args);
        const recordGradeSnapshot = (...args) => require("engines/grader.js").recordGradeSnapshot(...args);
        const allowsMateIn1 = (...args) => require("engines/grader.js").allowsMateIn1(...args);
        const simulateUciFen = (...args) => require("engines/grader.js").simulateUciFen(...args);
        const classifyMoveGrade = (...args) => require("engines/grader.js").classifyMoveGrade(...args);
        const predictMoveGrade = (...args) => require("engines/grader.js").predictMoveGrade(...args);
        const getActiveTimelineAndIdx = (...args) => require("engines/grader.js").getActiveTimelineAndIdx(...args);
        const analyzeMoveFeatures = (...args) => require("analysis/human-gradient.js").analyzeMoveFeatures(...args);
        const analyzeBoardGeometry = (...args) => require("analysis/human-gradient.js").analyzeBoardGeometry(...args);
        const getAttackedSquares = (...args) => require("analysis/human-gradient.js").getAttackedSquares(...args);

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
    });

    // --- module: visuals/ghost-board.js ---
    __BC.define("visuals/ghost-board.js", function (module, exports, require) {
        const { state, settings } = require("core/state.js");
        const { isPuzzlePage, isSilentOn, getMainBoardEl, isBoardFlipped, isFairyVariantContext } = require("core/config.js");
        const { getRawBoardFEN, sanitizeFEN, fenToBoard64 } = require("chess/board-fen.js");
        const { ChessMini } = require("chess/chess-mini.js");
        const { isOverlayHidden } = require("features/cosmetics-streamer.js");
        const { PIECE_SVGS } = require("features/game-history.js");
        const { isBlunderGuardActive, isGradeGuarded, hasGuardedGrades } = require("visuals/grade-promo-visuals.js");
        const { MultiBest } = require("visuals/pv-multibest.js");
        const gmRequest = (...args) => require("engines/cache-download.js").gmRequest(...args);
        const simulateUciFen = (...args) => require("engines/grader.js").simulateUciFen(...args);
        const predictMoveGrade = (...args) => require("engines/grader.js").predictMoveGrade(...args);
        const analyzeMoveFeatures = (...args) => require("analysis/human-gradient.js").analyzeMoveFeatures(...args);
        const getActiveBoardEl = (...args) => require("automation/hover-premove.js").getActiveBoardEl(...args);

        // --- HOVER GHOST BOARD (PREVIEW 1-3 MOVES AHEAD ON ARROW HOVER) ---
        const GhostBoard = {
            _bound: false,
            _hoverKey: "",
            _hoverSince: 0,
            _lastClearAt: 0,
            _activeArrow: null,
            _lastClientPt: null,
            _pieceCache: {},
            _piecePending: new Set(),
            _boardHitCtx: null,
            _legalCacheFen: "",
            _legalBySq: null,
            _layerEl: null,

            ensureListener() {
                if (this._bound) return;
                this._bound = true;
                const onMove = (ev) => {
                    if (!ev.isTrusted || ev._sfSim) return;
                    this._lastClientPt = { x: ev.clientX, y: ev.clientY };
                    if (!settings.showGhostBoard || isSilentOn() || isOverlayHidden("ghost") || isPuzzlePage() || isFairyVariantContext()) {
                        if (this._activeArrow) this.clear();
                        return;
                    }
                    this.checkHover(ev.clientX, ev.clientY);
                };
                onMove._sfOwn = true;
                window.addEventListener("mousemove", onMove, { capture: true, passive: true });
            },

            getDisplayedArrows() {
                const out = [];
                const seen = new Set();
                const mpv = state.localMultiPV || {};
                if (settings.showMultiBest && Array.isArray(MultiBest.cands) && MultiBest.cands.length) {
                    const visList = MultiBest.getVisibleCandidates();
                    for (let i = 0; i < visList.length; i++) {
                        const c = visList[i]?.c;
                        if (!c?.move || c.move.length < 4) continue;
                        let pv = null;
                        for (const p of Object.values(mpv)) {
                            if (p?.move === c.move && p.pv) { pv = p.pv.split(" "); break; }
                        }
                        if (!pv && state.currentPV?.length && state.currentPV[0]?.slice(0, 4) === c.move.slice(0, 4)) {
                            pv = state.currentPV.slice();
                        }
                        if (!pv) pv = [c.move];
                        const k = c.move.slice(0, 4);
                        if (!seen.has(k)) {
                            seen.add(k);
                            out.push({ move: c.move, pv, fen: MultiBest.fen || state.lastSentFEN || state.lastSeenFEN });
                        }
                    }
                }
                if (state.currentBestMove && state.currentBestMove.length >= 4 && settings.visualType !== "none") {
                    const bgFen = state.lastSentFEN || state.lastSeenFEN;
                    const bgHidden = isBlunderGuardActive() && hasGuardedGrades() && bgFen && isGradeGuarded(predictMoveGrade(state.currentBestMove, bgFen)?.meta?.code);
                    const k = state.currentBestMove.slice(0, 4);
                    if (!bgHidden && !seen.has(k)) {
                        const pv = (Array.isArray(state.currentPV) && state.currentPV.length) ? state.currentPV.slice() : [state.currentBestMove];
                        out.push({ move: state.currentBestMove, pv, fen: bgFen });
                    }
                }
                return out;
            },

            ptSegDist(px, py, x1, y1, x2, y2) {
                const dx = x2 - x1, dy = y2 - y1;
                const len2 = dx * dx + dy * dy;
                if (len2 <= 1e-6) return Math.hypot(px - x1, py - y1);
                const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
                return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
            },

            _getBoardHitCtx() {
                const now = performance.now();
                const c = this._boardHitCtx;
                if (c && c.boardEl?.isConnected && (now - c.at) < 120) return c;
                const boardEl = getActiveBoardEl();
                if (!boardEl) { this._boardHitCtx = null; return null; }
                const rect = boardEl.getBoundingClientRect();
                if (!rect.width || !rect.height) { this._boardHitCtx = null; return null; }
                const ctx = { boardEl, rect, flipped: Boolean(isBoardFlipped(boardEl)), at: now };
                this._boardHitCtx = ctx;
                return ctx;
            },

            hitTestArrow(clientX, clientY) {
                const ctx = this._getBoardHitCtx();
                if (!ctx) return null;
                const { rect, flipped } = ctx;
                if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return null;

                const bx = ((clientX - rect.left) / rect.width) * 100;
                const by = ((clientY - rect.top) / rect.height) * 100;
                const toPct = (sq) => {
                    const f = sq.charCodeAt(0) - 97, r = parseInt(sq[1], 10) - 1;
                    return flipped ? { x: (7 - f) * 12.5 + 6.25, y: r * 12.5 + 6.25 } : { x: f * 12.5 + 6.25, y: (7 - r) * 12.5 + 6.25 };
                };

                const arrows = this.getDisplayedArrows();
                let bestHit = null, bestDist = 4.4;
                for (const arr of arrows) {
                    const from = arr.move.slice(0, 2), to = arr.move.slice(2, 4);
                    const s = toPct(from), e = toPct(to);
                    const df = Math.abs(to.charCodeAt(0) - from.charCodeAt(0));
                    const dr = Math.abs(parseInt(to[1], 10) - parseInt(from[1], 10));
                    const isKn = (df === 1 && dr === 2) || (df === 2 && dr === 1);
                    let d;
                    if (isKn) {
                        const elbow = (Math.abs(e.x - s.x) > Math.abs(e.y - s.y)) ? { x: e.x, y: s.y } : { x: s.x, y: e.y };
                        d = Math.min(this.ptSegDist(bx, by, s.x, s.y, elbow.x, elbow.y), this.ptSegDist(bx, by, elbow.x, elbow.y, e.x, e.y));
                    } else {
                        d = this.ptSegDist(bx, by, s.x, s.y, e.x, e.y);
                    }
                    if (d < bestDist) {
                        bestDist = d;
                        bestHit = arr;
                    }
                }
                return bestHit;
            },

            hitTestPieceSquare(clientX, clientY) {
                const ctx = this._getBoardHitCtx();
                if (!ctx) return null;
                const { rect, flipped } = ctx;
                if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return null;
                const col = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
                const row = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
                const f = flipped ? (7 - col) : col;
                const r = flipped ? (row + 1) : (8 - row);
                const sq = String.fromCharCode(97 + f) + r;
                const fen = state.lastSeenFEN || sanitizeFEN(getRawBoardFEN());
                if (!fen) return null;
                const b64 = fenToBoard64(fen);
                if (!b64) return null;
                const side = (fen.split(" ")[1] || "w");
                const idx = (8 - r) * 8 + f;
                const ch = b64[idx];
                if (!ch || ch === "." || (side === "w" ? ch !== ch.toUpperCase() : ch !== ch.toLowerCase())) return null;

                const cKey = `${fen}|${sq}`;
                if (this._pieceCache[cKey]) return { ...this._pieceCache[cKey], fen, sq };
                if (this._noLegalSqKey === cKey) return null;

                if (this._legalCacheFen !== fen || !this._legalBySq) {
                    const bySq = Object.create(null);
                    try {
                        const all = new ChessMini(fen).genLegalMoves();
                        for (let i = 0; i < all.length; i++) {
                            const m = all[i];
                            (bySq[m.from] || (bySq[m.from] = [])).push(m);
                        }
                    } catch (_) {}
                    this._legalCacheFen = fen;
                    this._legalBySq = bySq;
                }
                const legals = this._legalBySq[sq] || [];
                if (!legals.length) { this._noLegalSqKey = cKey; return null; }


                const mpv = state.localMultiPV || {};
                for (const p of Object.values(mpv)) {
                    if (p?.move && p.move.slice(0, 2) === sq) {
                        const pv = p.pv ? p.pv.split(" ") : [p.move];
                        return { move: p.move, pv, fen, sq };
                    }
                }
                if (state.currentBestMove && state.currentBestMove.slice(0, 2) === sq) {
                    const pv = (Array.isArray(state.currentPV) && state.currentPV.length) ? state.currentPV.slice() : [state.currentBestMove];
                    return { move: state.currentBestMove, pv, fen, sq };
                }

                if (legals.length === 1) {
                    const u = legals[0].from + legals[0].to + (legals[0].promotion || "");
                    this._pieceCache[cKey] = { move: u, pv: [u] };
                    return { move: u, pv: [u], fen, sq };
                }

                if (!this._piecePending.has(cKey)) {
                    this.fetchPieceBest(fen, sq, legals, b64, side, cKey);
                }
                return null;
            },

            fetchPieceBest(fen, sq, legals, b64, side, cKey) {
                this._piecePending.add(cKey);
                const ucis = legals.map(m => m.from + m.to + (m.promotion || "")).slice(0, 28);
                const saveAndDraw = (mv, pv) => {
                    this._piecePending.delete(cKey);
                    if (!mv) return;
                    const keys = Object.keys(this._pieceCache);
                    if (keys.length > 40) delete this._pieceCache[keys[0]];
                    this._pieceCache[cKey] = { move: mv, pv: (Array.isArray(pv) && pv.length) ? pv : [mv] };
                    if (this._lastClientPt && settings.showGhostBoard) {
                        const re = this.hitTestPieceSquare(this._lastClientPt.x, this._lastClientPt.y);
                        if (re && re.sq === sq && re.fen === fen) this.render(re);
                    }
                };
                const pickHeuristic = () => {
                    let bestU = ucis[0], bestSc = -1e9;
                    for (const u of ucis) {
                        const feat = analyzeMoveFeatures(u, b64, side, state.oppLastTo);
                        let sc = feat.score || 0;
                        const sim = simulateUciFen(fen, u);
                        if (sim?.isCheckmate) sc += 5000;
                        if (sc > bestSc) { bestSc = sc; bestU = u; }
                    }
                    return bestU;
                };
                if (state.graderReady && state.graderEngine && !state.graderSearching && !state._replayGradingActive && !state._precomputeGraderJob) {
                    let done = false;
                    const job = {
                        resolve: (res) => {
                            if (done) return;
                            done = true;
                            clearTimeout(tid);
                            saveAndDraw(res?.move || pickHeuristic(), res?.pv || null);
                        },
                        cp1: null, cp2: null, pv: null
                    };
                    const tid = setTimeout(() => {
                        if (done) return;
                        done = true;
                        if (state._precomputeGraderJob === job) {
                            state._precomputeGraderJob = null;
                            state.graderSearching = false;
                            try { state.graderEngine?.postMessage("stop"); } catch (_) {}
                        }
                        saveAndDraw(pickHeuristic(), null);
                    }, 3500);
                    state.graderSearching = true;
                    state._precomputeGraderJob = job;
                    try {
                        state.graderEngine.postMessage(`position fen ${fen}`);
                        state.graderEngine.postMessage(`go depth 10 searchmoves ${ucis.join(" ")}`);
                        return;
                    } catch (_) {
                        done = true;
                        clearTimeout(tid);
                        state.graderSearching = false;
                        state._precomputeGraderJob = null;
                    }
                }
                if (settings.engineMode === "cloud") {
                    try {
                        gmRequest({
                            method: "POST", url: "https://chess-api.com/v1",
                            headers: { "Content-Type": "application/json" },
                            data: JSON.stringify({ fen, depth: 10, maxThinkingTime: 35, searchmoves: ucis.join(" "), taskId: Math.random().toString(36).slice(2) }),
                            timeout: 1200,
                            onload: (res) => {
                                try {
                                    const j = JSON.parse(res.responseText);
                                    const it = Array.isArray(j) ? j[0] : j;
                                    const mv = it?.move || it?.bestmove || null;
                                    const cont = Array.isArray(it?.continuationArr) ? it.continuationArr : [];
                                    saveAndDraw(mv || pickHeuristic(), cont.length ? (cont[0] === mv ? cont : [mv, ...cont]) : [mv]);
                                } catch (_) { saveAndDraw(pickHeuristic(), null); }
                            },
                            onerror: () => saveAndDraw(pickHeuristic(), null),
                            ontimeout: () => saveAndDraw(pickHeuristic(), null)
                        });
                        return;
                    } catch (_) {}
                }
                saveAndDraw(pickHeuristic(), null);
            },

            checkHover(clientX, clientY) {
                if (this._lastRawPt && Math.abs(clientX - this._lastRawPt.x) < 2 && Math.abs(clientY - this._lastRawPt.y) < 2) return;
                this._lastRawPt = { x: clientX, y: clientY };
                this._lastClientPt = { x: clientX, y: clientY };
                if (this._hoverRaf) return;
                this._hoverRaf = requestAnimationFrame(() => {
                    this._hoverRaf = 0;
                    const pt = this._lastClientPt;
                    if (!pt || !settings.showGhostBoard || isSilentOn() || isOverlayHidden("ghost") || isPuzzlePage()) return;
                    this._runHoverCheck(pt.x, pt.y);
                });
            },

            _runHoverCheck(clientX, clientY) {
                const hit = this.hitTestArrow(clientX, clientY) || this.hitTestPieceSquare(clientX, clientY);

                if (!hit || !hit.fen || !Array.isArray(hit.pv) || !hit.pv.length) {
                    this._hoverKey = "";
                    this._hoverSince = 0;
                    if (this._activeArrow) this.clear();
                    return;
                }
                const key = `${hit.fen}|${hit.move}|${settings.ghostBoardPlies}|${settings.ghostBoardOpacity}`;
                if (this._activeArrow && this._hoverKey === key) {
                    this.render(hit);
                    return;
                }
                if (this._hoverKey !== key) {
                    this._hoverKey = key;
                    this._hoverSince = performance.now();
                    if (this._activeArrow) {
                        this.render(hit);
                        return;
                    }
                    setTimeout(() => {
                        if (this._hoverKey === key && this._lastClientPt) {
                            const reHit = this.hitTestArrow(this._lastClientPt.x, this._lastClientPt.y) || this.hitTestPieceSquare(this._lastClientPt.x, this._lastClientPt.y);
                            if (reHit && reHit.move === hit.move) this.render(reHit);
                        }
                    }, 65);
                }
            },

            render(arrowObj) {
                if (!settings.showGhostBoard || isSilentOn() || isOverlayHidden("ghost") || isPuzzlePage()) {
                    this.clear();
                    return;
                }
                const boardEl = getMainBoardEl();
                if (!boardEl || !arrowObj?.fen) { this.clear(); return; }
                const maxPlies = Math.min(6, Math.max(1, parseInt(settings.ghostBoardPlies, 10) || 4));
                const flipped = Boolean(isBoardFlipped(boardEl));
                const sig = `${arrowObj.fen}|${arrowObj.move}|${maxPlies}|${settings.ghostBoardOpacity}|${flipped}`;
                const existing = (this._layerEl && this._layerEl.isConnected) ? this._layerEl : document.querySelector(".board-ghost-layer");
                if (existing && boardEl.contains(existing) && existing.dataset.sig === sig) {
                    this._layerEl = existing;
                    this._activeArrow = arrowObj;
                    return;
                }

                let cm;
                try { cm = new ChessMini(arrowObj.fen); } catch (_) { this.clear(); return; }
                const origB64 = fenToBoard64(arrowObj.fen);
                if (!origB64) { this.clear(); return; }

                let steps = 0;
                let lastDestSq = "";
                for (let i = 0; i < Math.min(arrowObj.pv.length, maxPlies); i++) {
                    const u = arrowObj.pv[i];
                    if (!u || u.length < 4 || !cm.moveUCI(u)) break;
                    steps++;
                    lastDestSq = u.slice(2, 4);
                }
                if (!steps) { this.clear(); return; }

                this.clear();
                this._activeArrow = arrowObj;
                const afterB64 = cm.b;
                const op = Math.min(0.92, Math.max(0.25, parseFloat(settings.ghostBoardOpacity) || 0.65));

                const layer = document.createElement("div");
                layer.className = "board-ghost-layer";
                layer.dataset.sig = sig;
                layer.style.cssText = "position:absolute; inset:0; width:100%; height:100%; pointer-events:none !important; z-index:225 !important;";

                const sqName = (idx) => String.fromCharCode(97 + (idx % 8)) + (8 - Math.floor(idx / 8));

                for (let idx = 0; idx < 64; idx++) {
                    const origCh = origB64[idx];
                    const nextCh = afterB64[idx];
                    if (origCh === nextCh) continue;

                    const alg = sqName(idx);
                    const file = alg.charCodeAt(0) - 97, rank = parseInt(alg[1], 10) - 1;
                    const leftPct = ((flipped ? (7 - file) : file) * 12.5) + "%";
                    const topPct = ((flipped ? rank : (7 - rank)) * 12.5) + "%";

                    const cell = document.createElement("div");
                    cell.style.cssText = `position:absolute; left:${leftPct}; top:${topPct}; width:12.5%; height:12.5%; pointer-events:none !important; box-sizing:border-box; display:flex; align-items:center; justify-content:center;`;

                    if (origCh !== ".") {
                        const mask = document.createElement("div");
                        mask.style.cssText = "position:absolute; inset:3px; border-radius:6px; background:rgba(12, 16, 22, 0.72); border:1.5px dashed rgba(139, 148, 158, 0.45); pointer-events:none;";
                        cell.appendChild(mask);
                    }

                    if (nextCh !== "." && PIECE_SVGS[nextCh]) {
                        const wrap = document.createElement("div");
                        wrap.innerHTML = PIECE_SVGS[nextCh];
                        wrap.style.cssText = `position:relative; width:88%; height:88%; opacity:${op}; filter:drop-shadow(0 0 7px rgba(88, 166, 255, 0.85)); pointer-events:none; z-index:2;`;
                        const svg = wrap.querySelector("svg");
                        if (svg) svg.style.cssText = "width:100%; height:100%; display:block;";
                        cell.appendChild(wrap);

                        if (alg === lastDestSq) {
                            const tag = document.createElement("div");
                            tag.textContent = `+${steps}`;
                            tag.style.cssText = "position:absolute; bottom:2px; right:2px; padding:0 4px; border-radius:4px; background:rgba(13,17,23,0.88); color:#58a6ff; border:1px solid rgba(88,166,255,0.65); font-size:9px; font-weight:800; font-family:ui-monospace,SFMono-Regular,Menlo,monospace; z-index:3;";
                            cell.appendChild(tag);
                        }
                    }
                    layer.appendChild(cell);
                }
                boardEl.appendChild(layer);
                this._layerEl = layer;
            },

            clear() {
                this._activeArrow = null;
                if (this._layerEl) {
                    try { this._layerEl.remove(); } catch (_) {}
                    this._layerEl = null;
                }
                document.querySelectorAll(".board-ghost-layer").forEach(el => el.remove());
            }
        };

        Object.assign(exports, {
            GhostBoard
        });
    });

    // --- module: visuals/eval-bar.js ---
    __BC.define("visuals/eval-bar.js", function (module, exports, require) {
        const { state } = require("core/state.js");
        const { isWcSite, isCgSite, isSilentOn, isEvalBarOn, isBoardFlipped, getActiveGame } = require("core/config.js");
        const getCcVarBoardEl = (...args) => require("chess/cc-variants-adapter.js").getCcVarBoardEl(...args);
        const { isOverlayHidden } = require("features/cosmetics-streamer.js");
        const { t } = require("i18n/index.js");

        // --- TOGGLEABLE EVALUATION BAR ---
        const injectEvalStyles = () => {
            if (document.getElementById('real-eval-styles')) return;
            const style = document.createElement('style');
            style.id = 'real-eval-styles';
            style.innerHTML = `
                /* Chess.com: CSS Grid inside original board slot (left eval bar + square board) */
                .board-layout-chessboard.sf-cc-eval-host {
                    display: grid !important;
                    width: 100% !important;
                    max-width: 100% !important;
                    height: var(--sf-cc-eval-h, auto) !important;
                    min-height: 0 !important;
                    grid-template-columns: [evaluation] var(--sf-cc-bar-slot, 28px) [pieces] 0 [board] minmax(0, 1fr) [board-controls] var(--boardControlsWidth, auto) !important;
                    grid-template-rows: auto !important;
                    column-gap: 0 !important;
                    align-items: start !important;
                    align-content: start !important;
                    justify-items: start !important;
                    margin-left: 0 !important;
                    margin-right: 0 !important;
                    padding-left: 0 !important;
                    padding-right: 0 !important;
                    box-sizing: border-box !important;
                    overflow: visible !important;
                }
                /* Chess.com Bughouse: NEVER mutate #board-layout-pieces / wc-hand-pieces / .hand-pieces layout or grid.
                   Mount eval bar as a non-intrusive left rail strictly to the left of the native hand-pieces column. */
                .board-layout-chessboard.sf-cc-bughouse-eval {
                    overflow: visible !important;
                }
                .board-layout-chessboard.sf-cc-bughouse-eval > wc-chess-board,
                .board-layout-chessboard.sf-cc-bughouse-eval > chess-board {
                    overflow: visible !important;
                }
                .board-layout-chessboard.sf-cc-bughouse-eval #board-layout-evaluation,
                .board-layout-chessboard.sf-cc-bughouse-eval .board-layout-evaluation:not(#custom-eval-wrapper) {
                    display: none !important;
                }
                .board-layout-chessboard.sf-cc-bughouse-eval > #custom-eval-wrapper {
                    position: absolute !important;
                    top: var(--sf-cc-bug-eval-top, 0px) !important;
                    left: var(--sf-cc-bug-eval-left, -28px) !important;
                    width: var(--sf-cc-bug-eval-w, 22px) !important;
                    height: var(--sf-cc-eval-h, 100%) !important;
                    min-height: 0 !important;
                    margin: 0 !important;
                    display: flex !important;
                    align-items: stretch !important;
                    z-index: 50 !important;
                    pointer-events: none !important;
                }
                #board-layout-main:has(wc-hand-pieces) {
                    overflow: visible !important;
                }
                .board-layout-chessboard.sf-cc-eval-host > chess-board,
                .board-layout-chessboard.sf-cc-eval-host > wc-chess-board,
                .board-layout-chessboard.sf-cc-eval-host > :not(#custom-eval-wrapper):not(#board-layout-evaluation):not(#board-layout-pieces):not(#board-layout-controls):not(.board-layout-controls):not(script):not(style):not(template) {
                    grid-column: board !important;
                    grid-row: 1 !important;
                    width: 100% !important;
                    max-width: 100% !important;
                    height: auto !important;
                    aspect-ratio: 1 / 1 !important;
                    margin: 0 !important;
                    justify-self: start !important;
                    align-self: start !important;
                    min-width: 0 !important;
                    overflow: visible !important;
                }
                /* Chess.com Focus / Theatre Mode: size board purely from viewport/player space to prevent blow-up & clipping */
                body.theatre-mode .board-layout-chessboard.sf-cc-eval-host,
                body.focus-mode .board-layout-chessboard.sf-cc-eval-host,
                .board-layout-chessboard.sf-cc-eval-host.sf-cc-theatre {
                    width: auto !important;
                    max-width: 100% !important;
                    height: auto !important;
                    grid-template-columns: [evaluation] var(--sf-cc-bar-slot, 28px) [pieces] 0 [board] auto [board-controls] var(--boardControlsWidth, auto) !important;
                    grid-template-rows: minmax(0, 1fr) !important;
                    justify-content: center !important;
                    align-items: center !important;
                    margin-left: auto !important;
                    margin-right: auto !important;
                    overflow: visible !important;
                }

                body.theatre-mode .board-layout-chessboard.sf-cc-eval-host > chess-board,
                body.theatre-mode .board-layout-chessboard.sf-cc-eval-host > wc-chess-board,
                body.focus-mode .board-layout-chessboard.sf-cc-eval-host > chess-board,
                body.focus-mode .board-layout-chessboard.sf-cc-eval-host > wc-chess-board,
                .board-layout-chessboard.sf-cc-eval-host.sf-cc-theatre > chess-board,
                .board-layout-chessboard.sf-cc-eval-host.sf-cc-theatre > wc-chess-board {
                    width: var(--sf-cc-board-sz, min(100%, calc(100dvh - 150px))) !important;
                    height: var(--sf-cc-board-sz, min(100%, calc(100dvh - 150px))) !important;
                    min-width: 0 !important;
                    min-height: 0 !important;
                    max-width: 100% !important;
                    max-height: none !important;
                    aspect-ratio: 1 / 1 !important;
                    justify-self: start !important;
                    align-self: center !important;
                    overflow: visible !important;
                }
                body.theatre-mode .board-layout-chessboard.sf-cc-eval-host > #custom-eval-wrapper,
                body.focus-mode .board-layout-chessboard.sf-cc-eval-host > #custom-eval-wrapper,
                .board-layout-chessboard.sf-cc-eval-host.sf-cc-theatre > #custom-eval-wrapper {
                    height: var(--sf-cc-board-sz, var(--sf-cc-eval-h, 100%)) !important;
                    align-self: center !important;
                }
                body.theatre-mode .board-layout-chessboard.sf-cc-eval-host > #board-layout-controls,
                body.theatre-mode .board-layout-chessboard.sf-cc-eval-host > .board-layout-controls,
                body.focus-mode .board-layout-chessboard.sf-cc-eval-host > #board-layout-controls,
                body.focus-mode .board-layout-chessboard.sf-cc-eval-host > .board-layout-controls,
                .board-layout-chessboard.sf-cc-eval-host.sf-cc-theatre > #board-layout-controls,
                .board-layout-chessboard.sf-cc-eval-host.sf-cc-theatre > .board-layout-controls {
                    grid-column: board-controls !important;
                    grid-row: 1 !important;
                    height: var(--sf-cc-board-sz, auto) !important;
                    max-height: var(--sf-cc-board-sz, none) !important;
                    align-self: center !important;
                }
                /* Hide any native Chess.com evaluation bar so it cannot cover our bar */
                .board-layout-chessboard.sf-cc-eval-host #board-layout-evaluation,
                .board-layout-chessboard.sf-cc-eval-host .board-layout-evaluation:not(#custom-eval-wrapper) {
                    display: none !important;
                }
                .board-layout-chessboard.sf-cc-eval-host > #custom-eval-wrapper {
                    grid-column: evaluation !important;
                    grid-row: 1 !important;
                    display: flex !important;
                    align-items: stretch !important;
                    align-self: stretch !important;
                    width: 22px !important;
                    min-width: 0 !important;
                    margin: 0 6px 0 0 !important;
                    height: var(--sf-cc-eval-h, 100%) !important;
                    min-height: 0 !important;
                    z-index: 50 !important;
                    position: relative !important;
                }
                /* Chess.com Variants (.TheBoard-layers): overlay left rail so board rect & piece transforms remain untouched */
                .TheBoard-layers.sf-ccvar-eval-host {
                    overflow: visible !important;
                }
                .TheBoard-layers.sf-ccvar-eval-host > #custom-eval-wrapper.sf-ccvar-eval {
                    position: absolute !important;
                    top: 0 !important;
                    left: -28px !important;
                    width: 22px !important;
                    height: var(--sf-ccvar-eval-h, 100%) !important;
                    margin: 0 !important;
                    display: flex !important;
                    align-items: stretch !important;
                    z-index: 50 !important;
                    pointer-events: none !important;
                }
                @media (max-width: 960px) {
                    .TheBoard-layers.sf-ccvar-eval-host > #custom-eval-wrapper.sf-ccvar-eval {
                        left: -16px !important;
                        width: 12px !important;
                    }
                }
                @media (max-width: 540px) {
                    .TheBoard-layers.sf-ccvar-eval-host > #custom-eval-wrapper.sf-ccvar-eval {
                        left: -13px !important;
                        width: 10px !important;
                    }
                }
                .board-layout-chessboard.sf-cc-eval-host > #board-layout-controls,
                .board-layout-chessboard.sf-cc-eval-host > .board-layout-controls {
                    grid-column: board-controls !important;
                    grid-row: 1 !important;
                    align-self: start !important;
                    height: var(--sf-cc-eval-h, auto) !important;
                    max-height: var(--sf-cc-eval-h, none) !important;
                }
                /* Lichess: CSS Grid inside original board slot (left eval bar + square board) */
                .sf-cg-eval-host {
                    display: grid !important;
                    grid-template-columns: 22px minmax(0, 1fr) !important;
                    grid-template-rows: auto !important;
                    column-gap: 6px !important;
                    align-items: start !important;
                    align-content: start !important;
                    height: auto !important;
                    box-sizing: border-box !important;
                    padding: 0 !important;
                    overflow: visible !important;
                }
                .sf-cg-eval-host > #custom-eval-wrapper.sf-cg-eval {
                    grid-column: 1 !important;
                    grid-row: 1 !important;
                    position: relative !important;
                    inset: auto !important;
                    width: 100% !important;
                    min-width: 0 !important;
                    height: var(--sf-cg-eval-h, auto) !important;
                    align-self: stretch !important;
                    margin: 0 !important;
                    z-index: 50 !important;
                }
                .sf-cg-eval-host > .cg-wrap {
                    grid-column: 2 !important;
                    grid-row: 1 !important;
                    position: relative !important;
                    inset: auto !important;
                    width: 100% !important;
                    max-width: 100% !important;
                    height: auto !important;
                    aspect-ratio: 1 / 1 !important;
                    min-width: 0 !important;
                    overflow: visible !important;
                }
                @media (max-width: 799px) {
                    .sf-cg-eval-host {
                        grid-template-columns: 14px minmax(0, 1fr) !important;
                        column-gap: 4px !important;
                    }
                }
                /* Bar */
                #custom-eval-wrapper .sf-eval-bar {
                    display: block !important;
                    position: absolute !important;
                    top: 0 !important;
                    left: 0 !important;
                    right: 0 !important;
                    bottom: 0 !important;
                    width: 100% !important;
                    height: 100% !important;
                    border-radius: 4px !important;
                    overflow: hidden !important;
                    background: #262421 !important;
                    box-shadow: 0 2px 10px rgba(0,0,0,0.35);
                    user-select: none;
                }
                /* Score label */
                #custom-eval-wrapper .sf-eval-score {
                    display: block !important;
                    position: absolute !important;
                    left: 0; right: 0;
                    text-align: center;
                    font-weight: 800;
                    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
                    font-size: 9px;
                    line-height: 1.2;
                    letter-spacing: -0.04em;
                    padding: 0 1px;
                    z-index: 3 !important;
                    pointer-events: none;
                    transition: top 0.35s ease, bottom 0.35s ease, color 0.2s ease;
                    text-rendering: geometricPrecision;
                    -webkit-font-smoothing: antialiased;
                    -moz-osx-font-smoothing: grayscale;
                    transform: translateZ(0);
                }
                #custom-eval-wrapper .sf-eval-dark  { color: #262421 !important; }
                #custom-eval-wrapper .sf-eval-light { color: #ffffff !important; }
                /* Fill layers */
                #custom-eval-wrapper .sf-eval-fill {
                    display: block !important;
                    position: relative !important;
                    width: 100% !important;
                    height: 100% !important;
                    overflow: hidden !important;
                }
                #custom-eval-wrapper .sf-eval-color {
                    display: block !important;
                    position: absolute !important;
                    top: 0; left: 0;
                    width: 100% !important;
                    height: 100% !important;
                    transition: transform 0.35s cubic-bezier(0.16, 1, 0.3, 1);
                    will-change: transform;
                }
                #custom-eval-wrapper .sf-eval-black { background: #262421 !important; }
                #custom-eval-wrapper .sf-eval-draw  { background: #9e9e9e !important; transform: translate3d(0px, 100%, 0px); }
                #custom-eval-wrapper .sf-eval-white { background: #ffffff !important; }
                /* Flip the bar when playing as black */
                #custom-eval-wrapper .sf-eval-bar.sf-eval-flipped {
                    transform: scaleY(-1);
                }
                /* Counter-rotate the label so text stays upright and readable */
                #custom-eval-wrapper .sf-eval-bar.sf-eval-flipped .sf-eval-score {
                    transform: scaleY(-1);
                }
                @media (max-width: 960px) {
                    .board-layout-chessboard.sf-cc-eval-host {
                        --sf-cc-bar-slot: 16px;
                    }
                    .board-layout-chessboard.sf-cc-eval-host > #custom-eval-wrapper {
                        width: 12px !important;
                        margin: 0 4px 0 0 !important;
                    }
                    #custom-eval-wrapper .sf-eval-score {
                        font-size: 7px !important;
                    }
                }
                @media (max-width: 540px) {
                    .board-layout-chessboard.sf-cc-eval-host {
                        --sf-cc-bar-slot: 13px;
                    }
                    .board-layout-chessboard.sf-cc-eval-host > #custom-eval-wrapper {
                        width: 10px !important;
                        margin: 0 3px 0 0 !important;
                    }
                    #custom-eval-wrapper .sf-eval-score {
                        font-size: 6.5px !important;
                    }
                }
            `;
            document.head.appendChild(style);
        };

        const EvalBar = {
            el: null, whiteFill: null, scoreAbbr: null, barInner: null, _resizeBound: false, _ro: null, _roTarget: null, _bodyMo: null, _hasActiveDom: false,

            ensureObserver: (targetEl) => {
                if (!targetEl || EvalBar._roTarget === targetEl) return;
                if (EvalBar._ro) { try { EvalBar._ro.disconnect(); } catch (_) {} }
                EvalBar._roTarget = targetEl;
                if (typeof ResizeObserver === "function") {
                    EvalBar._ro = new ResizeObserver(() => {
                        if (EvalBar.el && EvalBar.el.isConnected) EvalBar.syncLayout();
                    });
                    EvalBar._ro.observe(targetEl);
                }
            },

            ensureBodyObserver: () => {
                if (EvalBar._bodyMo || isCgSite() || typeof MutationObserver !== "function" || !document.body) return;
                EvalBar._bodyMo = new MutationObserver(() => {
                    if (EvalBar.el && EvalBar.el.isConnected) EvalBar.syncLayout();
                });
                EvalBar._bodyMo.observe(document.body, { attributes: true, attributeFilter: ["class"] });
            },

            _computeTheatreBoardSize: (boardLayout) => {
                const vw = document.documentElement?.clientWidth || window.innerWidth || 1280;
                const vh = document.documentElement?.clientHeight || window.innerHeight || 800;
                const mainEl = boardLayout.closest?.('#board-layout-main');
                const topP = document.getElementById('board-layout-player-top');
                const botP = document.getElementById('board-layout-player-bottom');
                const sidebarEl = document.getElementById('board-layout-sidebar');
                const ctrlEl = boardLayout.querySelector('#board-layout-controls, .board-layout-controls');
                const evalW = vw <= 540 ? 13 : (vw <= 960 ? 16 : 28);
                const ctrlW = Math.ceil(ctrlEl?.getBoundingClientRect?.().width || 0);
                const mainRect = mainEl?.getBoundingClientRect?.();
                const topRect = topP?.getBoundingClientRect?.();
                const botRect = botP?.getBoundingClientRect?.();
                const sideRect = sidebarEl?.getBoundingClientRect?.();

                const playersStacked = Boolean(
                    (topRect && mainRect && topRect.height > 0 && topRect.height < vh * 0.25 && topRect.width > mainRect.width * 0.45) ||
                    (botRect && mainRect && botRect.height > 0 && botRect.height < vh * 0.25 && botRect.width > mainRect.width * 0.45)
                );
                const usedH = playersStacked ? ((topRect?.height || 0) + (botRect?.height || 0) + 28) : 24;
                const availH = Math.max(220, vh - usedH);
                let availW = (mainRect?.width || vw) - evalW - ctrlW - 16;
                if (sideRect && sideRect.width > 0 && mainRect && sideRect.left > mainRect.left + 200) {
                    availW = Math.min(availW, sideRect.left - mainRect.left - evalW - ctrlW - 16);
                }
                return Math.floor(Math.min(availH, Math.max(220, availW)));
            },

            syncLayout: () => {
                if (!isEvalBarOn() || isSilentOn() || isOverlayHidden("evalBar")) { EvalBar.destroy(); return; }
                EvalBar._lastSyncAt = performance.now();
                if (!EvalBar._resizeBound) {
                    EvalBar._resizeBound = true;
                    window.addEventListener('resize', () => {
                        if (EvalBar.el && EvalBar.el.isConnected) EvalBar.syncLayout();
                    });
                }
                if (isCgSite()) {
                    const cgBoardWrap = document.querySelector('.round__app__board, .puzzle__board, .puz-board, .storm__board, .racer__board');
                    if (!cgBoardWrap) return;
                    EvalBar._hasActiveDom = true;
                    if (!cgBoardWrap.classList.contains('sf-cg-eval-host')) {
                        cgBoardWrap.classList.add('sf-cg-eval-host');
                        try { window.dispatchEvent(new Event('resize')); } catch (_) {}
                    }
                    const cgCont = cgBoardWrap.querySelector('cg-container');
                    if (cgCont) EvalBar.ensureObserver(cgCont);
                    const h = cgCont?.offsetHeight || Math.round(cgCont?.getBoundingClientRect?.().height || 0);
                    if (h > 0) {
                        const val = h + 'px';
                        if (cgBoardWrap.style.getPropertyValue('--sf-cg-eval-h') !== val) {
                            cgBoardWrap.style.setProperty('--sf-cg-eval-h', val);
                        }
                    }
                } else {
                    const wcBoardWrap = isWcSite() ? document.querySelector('[data-component="GameLayoutCenter"] [data-component="GameBoard"]') : null;
                    const ccVarBoard = !wcBoardWrap ? getCcVarBoardEl() : null;
                    const hostEl = wcBoardWrap || ccVarBoard;
                    if (hostEl) {
                        EvalBar._hasActiveDom = true;
                        if (!hostEl.classList.contains('sf-ccvar-eval-host')) {
                            hostEl.classList.add('sf-ccvar-eval-host');
                        }
                        const sizeEl = wcBoardWrap ? (wcBoardWrap.querySelector('[data-cg-type="board"], .cg-board') || wcBoardWrap) : ccVarBoard;
                        EvalBar.ensureObserver(sizeEl);
                        const h = sizeEl.offsetHeight || Math.round(sizeEl.getBoundingClientRect?.().height || 0);
                        if (h > 0) {
                            const val = h + 'px';
                            if (hostEl.style.getPropertyValue('--sf-ccvar-eval-h') !== val) {
                                hostEl.style.setProperty('--sf-ccvar-eval-h', val);
                            }
                        }
                        return;
                    }
                    const boardLayout = document.querySelector('#board-layout-main .board-layout-chessboard, .board-layout-chessboard');
                    if (!boardLayout) return;
                    EvalBar._hasActiveDom = true;
                    EvalBar.ensureBodyObserver();
                    const isBughouse = Boolean(boardLayout.querySelector('wc-hand-pieces'));
                    const bEl = boardLayout.querySelector('wc-chess-board#board-single, chess-board#board-single, chess-board, wc-chess-board');
                    if (isBughouse) {
                        boardLayout.classList.remove('sf-cc-eval-host', 'sf-cc-theatre');
                        boardLayout.classList.add('sf-cc-bughouse-eval');
                        boardLayout.style.removeProperty('--sf-cc-board-sz');
                        if (EvalBar.el) {
                            EvalBar.el.style.removeProperty("transform");
                            if (EvalBar.el.dataset) EvalBar.el.dataset.sfShift = "0";
                        }
                        if (getComputedStyle?.(boardLayout)?.position === "static") {
                            boardLayout.style.position = "relative";
                            boardLayout.dataset.sfBugPos = "1";
                        }
                        if (bEl) EvalBar.ensureObserver(bEl);
                        const vw = document.documentElement?.clientWidth || window.innerWidth || 1280;
                        const barW = vw <= 540 ? 10 : (vw <= 960 ? 12 : 22);
                        const gap = vw <= 540 ? 3 : (vw <= 960 ? 4 : 6);
                        const hostRect = boardLayout.getBoundingClientRect?.();
                        const bRect = bEl?.getBoundingClientRect?.();
                        const handEl = boardLayout.querySelector('#board-layout-pieces .hand-pieces, #board-layout-pieces wc-hand-pieces, wc-hand-pieces');
                        const hRect = handEl?.getBoundingClientRect?.();
                        const h = Math.round(bRect?.height || bEl?.offsetHeight || 0);
                        if (h > 0) boardLayout.style.setProperty('--sf-cc-eval-h', h + 'px');
                        boardLayout.style.setProperty('--sf-cc-bug-eval-w', barW + 'px');
                        if (hostRect) {
                            const topPx = bRect ? Math.round(bRect.top - hostRect.top) : 0;
                            const leftRef = (hRect && hRect.width > 0 && hRect.left < (bRect?.left ?? Infinity))
                                ? hRect.left
                                : (bRect?.left ?? hostRect.left);
                            const leftPx = Math.round(leftRef - hostRect.left) - barW - gap;
                            boardLayout.style.setProperty('--sf-cc-bug-eval-top', topPx + 'px');
                            boardLayout.style.setProperty('--sf-cc-bug-eval-left', leftPx + 'px');
                        }
                        return;
                    }
                    boardLayout.classList.remove('sf-cc-bughouse-eval');
                    if (boardLayout.dataset?.sfBugPos === "1") {
                        boardLayout.style.position = "";
                        delete boardLayout.dataset.sfBugPos;
                    }
                    boardLayout.style.removeProperty('--sf-cc-bug-eval-left');
                    boardLayout.style.removeProperty('--sf-cc-bug-eval-top');
                    boardLayout.style.removeProperty('--sf-cc-bug-eval-w');
                    if (!boardLayout.classList.contains('sf-cc-eval-host')) {
                        boardLayout.classList.add('sf-cc-eval-host');
                    }
                    const isTheatre = Boolean(
                        document.body?.classList?.contains('theatre-mode') ||
                        document.body?.classList?.contains('focus-mode') ||
                        document.querySelector('.player-theatre, .focus-mode-sidebar-component')
                    );
                    boardLayout.classList.toggle('sf-cc-theatre', isTheatre);
                    const mainContainer = isTheatre ? (boardLayout.closest?.('#board-layout-main') || null) : null;
                    if (isTheatre && mainContainer) EvalBar.ensureObserver(mainContainer);
                    else if (bEl && !isTheatre) EvalBar.ensureObserver(bEl);
                    if (isTheatre) {
                        const sz = EvalBar._computeTheatreBoardSize(boardLayout);
                        if (sz > 0) {
                            const val = sz + 'px';
                            if (boardLayout.style.getPropertyValue('--sf-cc-board-sz') !== val) {
                                boardLayout.style.setProperty('--sf-cc-board-sz', val);
                            }
                            if (boardLayout.style.getPropertyValue('--sf-cc-eval-h') !== val) {
                                boardLayout.style.setProperty('--sf-cc-eval-h', val);
                            }
                        }
                    } else {
                        boardLayout.style.removeProperty('--sf-cc-board-sz');
                        const h = bEl?.offsetHeight || Math.round(bEl?.getBoundingClientRect?.().height || 0);
                        if (h > 0) {
                            const val = h + 'px';
                            if (boardLayout.style.getPropertyValue('--sf-cc-eval-h') !== val) {
                                boardLayout.style.setProperty('--sf-cc-eval-h', val);
                            }
                        }
                    }
                }
            },

            create: () => {
                if (!isEvalBarOn() || isSilentOn() || isOverlayHidden("evalBar")) { EvalBar.destroy(); return; }
                if (EvalBar.el && EvalBar.el.isConnected && EvalBar.whiteFill) {
                    if ((performance.now() - (EvalBar._lastSyncAt || 0)) >= 1200) EvalBar.syncLayout();
                    return;
                }

                injectEvalStyles();

                const cgBoardWrap = isCgSite() ? document.querySelector('.round__app__board, .puzzle__board, .puz-board, .storm__board, .racer__board') : null;
                const wcBoardWrap = (!cgBoardWrap && isWcSite()) ? document.querySelector('[data-component="GameLayoutCenter"] [data-component="GameBoard"]') : null;
                const ccVarBoard = (!cgBoardWrap && !wcBoardWrap) ? getCcVarBoardEl() : null;
                const boardLayout = cgBoardWrap || wcBoardWrap || ccVarBoard || document.querySelector('#board-layout-main .board-layout-chessboard, .board-layout-chessboard');
                if (!boardLayout) return;
                if (cgBoardWrap) {
                    cgBoardWrap.classList.add('sf-cg-eval-host');
                    const mainEl = document.querySelector('main.round, main.puzzle, .racer-app, .storm-app, main.storm, main.racer');
                    if (mainEl) mainEl.classList.add('with-cg-eval');
                } else if (wcBoardWrap || ccVarBoard) {
                    (wcBoardWrap || ccVarBoard).classList.add('sf-ccvar-eval-host');
                } else if (boardLayout.querySelector('wc-hand-pieces')) {
                    boardLayout.classList.remove('sf-cc-eval-host');
                    boardLayout.classList.add('sf-cc-bughouse-eval');
                } else {
                    boardLayout.classList.remove('sf-cc-bughouse-eval');
                    boardLayout.classList.add('sf-cc-eval-host');
                }

                const wantClass = cgBoardWrap ? 'sf-eval-wrapper sf-cg-eval' : ((wcBoardWrap || ccVarBoard) ? 'sf-eval-wrapper sf-ccvar-eval' : 'sf-eval-wrapper');
                // If already built, re-attach if host changed, re-bind refs and ensure visible
                const existing = document.getElementById('custom-eval-wrapper');
                if (existing) {
                    existing.className = wantClass;
                    if (existing.parentElement !== boardLayout) boardLayout.prepend(existing);
                    existing.style.display = 'flex';
                    EvalBar.el = existing;
                    EvalBar.barInner = existing.querySelector('.sf-eval-bar');
                    EvalBar.whiteFill = existing.querySelector('.sf-eval-white');
                    EvalBar.scoreAbbr = existing.querySelector('.sf-eval-score');
                    EvalBar.syncLayout();
                    return;
                }

                const wrapper = document.createElement('div');
                wrapper.id = 'custom-eval-wrapper';
                wrapper.className = wantClass;
                wrapper.style.cssText = 'display:flex; align-items:stretch; align-self:stretch; min-height:0; position:relative; z-index:50;';
                wrapper.innerHTML = `
                    <div class="sf-eval-bar">
                        <span class="sf-eval-score sf-eval-dark" style="bottom:8px;">0.0</span>
                        <div class="sf-eval-fill">
                            <div class="sf-eval-color sf-eval-black"></div>
                            <div class="sf-eval-color sf-eval-draw"></div>
                            <div class="sf-eval-color sf-eval-white" style="transform:translate3d(0px,50%,0px);"></div>
                        </div>
                    </div>
                `;
                boardLayout.prepend(wrapper);
                EvalBar.el = wrapper;
                EvalBar.barInner = wrapper.querySelector('.sf-eval-bar');
                EvalBar.whiteFill = wrapper.querySelector('.sf-eval-white');
                EvalBar.scoreAbbr = wrapper.querySelector('.sf-eval-score');
                EvalBar._lastRenderSig = "";
                EvalBar.syncLayout();
            },

            destroy: () => {
                if (!EvalBar._hasActiveDom && !EvalBar.el && !document.getElementById('custom-eval-wrapper')) return;
                EvalBar._hasActiveDom = false;
                if (EvalBar._ro) { try { EvalBar._ro.disconnect(); } catch (_) {} EvalBar._ro = null; EvalBar._roTarget = null; }
                if (EvalBar._bodyMo) { try { EvalBar._bodyMo.disconnect(); } catch (_) {} EvalBar._bodyMo = null; }
                const hadCgHost = document.querySelector('.sf-cg-eval-host') !== null;

                document.querySelectorAll('main.with-cg-eval').forEach(el => el.classList.remove('with-cg-eval'));
                document.querySelectorAll('.sf-cg-eval-host').forEach(el => {
                    el.classList.remove('sf-cg-eval-host');
                    el.style.removeProperty('--sf-eval-bar-w');
                    el.style.removeProperty('--sf-eval-gutter');
                    el.style.removeProperty('--sf-eval-h');
                    el.style.removeProperty('--sf-cg-eval-h');
                    el.style.height = '';
                    el.style.maxWidth = '';
                });
                document.querySelectorAll('.sf-ccvar-eval-host').forEach(el => {
                    el.classList.remove('sf-ccvar-eval-host');
                    el.style.removeProperty('--sf-ccvar-eval-h');
                });
                const boardLayout = document.querySelector('#board-layout-main .board-layout-chessboard, .board-layout-chessboard');
                if (boardLayout) {
                    boardLayout.classList.remove('sf-cc-eval-host', 'sf-cc-theatre', 'sf-cc-bughouse-eval');
                    if (boardLayout.dataset?.sfBugPos === "1") {
                        boardLayout.style.position = "";
                        delete boardLayout.dataset.sfBugPos;
                    }
                    boardLayout.style.removeProperty('--sf-cc-bug-eval-left');
                    boardLayout.style.removeProperty('--sf-cc-bug-eval-top');
                    boardLayout.style.removeProperty('--sf-cc-bug-eval-w');
                    boardLayout.style.removeProperty('--sf-cc-eval-h');
                    boardLayout.style.removeProperty('--sf-cc-board-sz');
                    boardLayout.style.removeProperty('--sf-cc-bar-slot');
                    boardLayout.style.removeProperty('--sf-cc-bar-w');
                    boardLayout.style.removeProperty('--sf-cc-gap');
                    boardLayout.style.removeProperty('--sf-cc-eval-col');
                    boardLayout.style.removeProperty('--sf-cc-board-col');
                    boardLayout.style.width = '';
                    boardLayout.style.height = '';
                    boardLayout.style.maxWidth = '';
                    const bEl = boardLayout.querySelector('chess-board, wc-chess-board');
                    if (bEl) { bEl.style.transform = ''; bEl.style.transformOrigin = ''; }
                }
                document.querySelectorAll('.round__app__board cg-container, .puzzle__board cg-container, .puz-board cg-container, .storm__board cg-container, .racer__board cg-container').forEach(el => {
                    el.style.transform = '';
                    el.style.transformOrigin = '';
                });
                document.querySelectorAll('.round__app__board .cg-wrap, .puzzle__board .cg-wrap, .puz-board .cg-wrap, .storm__board .cg-wrap, .racer__board .cg-wrap').forEach(el => {
                    el.style.width = '';
                    el.style.height = '';
                });
                const existing = document.getElementById('custom-eval-wrapper');
                if (existing) {
                    existing.style.display = 'none';
                    existing.style.removeProperty("transform");
                    if (existing.dataset) existing.dataset.sfShift = "0";
                }
                EvalBar.el = null; EvalBar.barInner = null;
                EvalBar.whiteFill = null; EvalBar.scoreAbbr = null;
                EvalBar._lastRenderSig = "";
                const styleEl = document.getElementById('real-eval-styles');
                if (styleEl) styleEl.remove();
                if (hadCgHost) {
                    try { window.dispatchEvent(new Event('resize')); } catch (_) {}
                }
            },

            _lastRenderSig: "",
            update: (evalScore, mate) => {
                if (!isEvalBarOn() || isSilentOn() || isOverlayHidden("evalBar")) { EvalBar.destroy(); return; }
                if (!EvalBar.el || !EvalBar.whiteFill) EvalBar.create();
                else if (!EvalBar._lastSyncAt || (performance.now() - EvalBar._lastSyncAt) >= 1200) EvalBar.syncLayout();
                if (!EvalBar.whiteFill || !EvalBar.scoreAbbr) return;

                const playingAsBlack = (state.playingAs === 2) || isBoardFlipped(state.board);
                let percentage = 50, displayScore = '0.0';
                const m = (mate !== null && mate !== undefined && mate !== 0) ? parseInt(mate, 10) : NaN;
                const ev = (evalScore !== null && evalScore !== undefined) ? parseFloat(evalScore) : NaN;
                if (Number.isFinite(m) && m !== 0) {
                    displayScore = (Math.abs(m) >= 999 ? 'M0' : 'M' + Math.abs(m));
                    percentage = m > 0 ? 0 : 100;
                } else if (Number.isFinite(ev)) {
                    displayScore = Math.abs(ev) >= 10 ? Math.round(ev).toString() : ev.toFixed(1);
                    if (ev > 0 && displayScore !== '0.0') displayScore = '+' + displayScore;
                    percentage = 50 - (Math.atan(ev / 2.5) / (Math.PI / 2) * 50);
                    percentage = Math.max(5, Math.min(95, percentage));
                }
                const pctStr = percentage.toFixed(2);
                const whiteIsBigger = percentage <= 50;
                const sig = `${playingAsBlack ? 1 : 0}|${pctStr}|${displayScore}|${whiteIsBigger ? 1 : 0}`;
                if (EvalBar._lastRenderSig === sig) return;
                EvalBar._lastRenderSig = sig;

                if (EvalBar.barInner) {
                    EvalBar.barInner.classList.toggle('sf-eval-flipped', playingAsBlack);
                }
                EvalBar.whiteFill.style.transform = `translate3d(0px,${pctStr}%,0px)`;
                EvalBar.scoreAbbr.innerText = displayScore;

                if (whiteIsBigger) {
                    EvalBar.scoreAbbr.className = 'sf-eval-score sf-eval-dark';
                    EvalBar.scoreAbbr.style.bottom = '8px';
                    EvalBar.scoreAbbr.style.top = '';
                } else {
                    EvalBar.scoreAbbr.className = 'sf-eval-score sf-eval-light';
                    EvalBar.scoreAbbr.style.top = '8px';
                    EvalBar.scoreAbbr.style.bottom = '';
                }
            },

            reset: () => {
                EvalBar._lastRenderSig = "";
                if (!EvalBar.whiteFill) return;
                EvalBar.whiteFill.style.transform = 'translate3d(0px,50%,0px)';
                if (EvalBar.scoreAbbr) {
                    EvalBar.scoreAbbr.innerText = '0.0';
                    EvalBar.scoreAbbr.className = 'sf-eval-score sf-eval-dark';
                    EvalBar.scoreAbbr.style.bottom = '8px';
                    EvalBar.scoreAbbr.style.top = '';
                }
            }
        };

        // --- EVAL STATUS LOGIC ---
        function getEvalStatusData(val, isMate) {
            const pa = state.playingAs || (isBoardFlipped(state.board) ? 2 : 1);
            let relativeScore = (pa === 2) ? -val : val;
            if (isMate) {
                if (relativeScore > 0) return { text: t("evalWinMate"), color: "#2ea043" };
                return { text: t("evalLoseMate"), color: "#f85149" };
            }
            if (relativeScore > 2.5) return { text: t("evalDecisiveWin"), color: "#2ea043" };
            if (relativeScore > 1.2) return { text: t("evalClearAdv"), color: "#3fb950" };
            if (relativeScore > 0.3) return { text: t("evalSlightAdv"), color: "#7ee787" };
            if (relativeScore >= -0.3) return { text: t("evalEqual"), color: "#8b949e" };
            if (relativeScore >= -1.2) return { text: t("evalSlightDis"), color: "#ffa657" };
            if (relativeScore >= -2.5) return { text: t("evalClearDis"), color: "#ff7b72" };
            return { text: t("evalDecisiveDis"), color: "#f85149" };
        }

        const BughouseTooltip = {
            el: null,
            _ensureStyles: () => {
                if (document.getElementById("sf-bughouse-tip-styles")) return;
                const style = document.createElement("style");
                style.id = "sf-bughouse-tip-styles";
                style.innerHTML = `
                    #sf-bughouse-tip {
                        width: 100%;
                        max-width: 386px;
                        box-sizing: border-box;
                        margin: 8px auto 4px;
                        padding: 8px 10px 7px;
                        border-radius: 9px;
                        background: rgba(22, 27, 34, 0.95);
                        border: 1px solid rgba(255, 255, 255, 0.12);
                        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
                        color: #e6edf3;
                        font: 600 12px/1.25 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
                        user-select: none;
                        flex-shrink: 0;
                    }
                    #sf-bughouse-tip .sf-bt-hdr {
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        gap: 8px;
                        margin-bottom: 6px;
                    }
                    #sf-bughouse-tip .sf-bt-main {
                        display: flex;
                        align-items: center;
                        gap: 6px;
                        min-width: 0;
                    }
                    #sf-bughouse-tip .sf-bt-dot {
                        width: 8px;
                        height: 8px;
                        border-radius: 50%;
                        flex-shrink: 0;
                        background: #8b949e;
                    }
                    #sf-bughouse-tip .sf-bt-headline {
                        font-size: 12px;
                        font-weight: 700;
                        color: #e6edf3;
                        line-height: 1.25;
                    }
                    #sf-bughouse-tip .sf-bt-eval {
                        font: 700 10px/1 ui-monospace, SFMono-Regular, Menlo, monospace;
                        padding: 3px 5px;
                        border-radius: 4px;
                        background: rgba(255, 255, 255, 0.08);
                        color: #c9d1d9;
                        flex-shrink: 0;
                    }
                    #sf-bughouse-tip .sf-bt-box {
                        border-radius: 7px;
                        padding: 5px 7px;
                        margin-bottom: 5px;
                    }
                    #sf-bughouse-tip .sf-bt-box-take {
                        background: rgba(46, 160, 67, 0.12);
                        border: 1px solid rgba(63, 185, 80, 0.28);
                    }
                    #sf-bughouse-tip .sf-bt-box-avoid {
                        background: rgba(248, 81, 73, 0.11);
                        border: 1px solid rgba(248, 81, 73, 0.28);
                    }
                    #sf-bughouse-tip .sf-bt-row-title {
                        font-size: 9.5px;
                        font-weight: 800;
                        letter-spacing: 0.05em;
                        text-transform: uppercase;
                        margin-bottom: 4px;
                    }
                    #sf-bughouse-tip .sf-bt-box-take .sf-bt-row-title { color: #56d364; }
                    #sf-bughouse-tip .sf-bt-box-avoid .sf-bt-row-title { color: #ff7b72; }
                    #sf-bughouse-tip .sf-bt-chips {
                        display: flex;
                        flex-wrap: wrap;
                        gap: 4px;
                        min-height: 20px;
                        align-items: center;
                    }
                    #sf-bughouse-tip .sf-bt-chip {
                        display: inline-flex;
                        align-items: center;
                        gap: 4px;
                        padding: 2px 6px;
                        border-radius: 999px;
                        font-size: 11px;
                        font-weight: 700;
                        line-height: 1.3;
                        background: rgba(255, 255, 255, 0.07);
                        color: #f0f6fc;
                        border: 1px solid rgba(255, 255, 255, 0.12);
                    }
                    #sf-bughouse-tip .sf-bt-box-take .sf-bt-chip.is-urgent {
                        background: rgba(46, 160, 67, 0.34);
                        border-color: #3fb950;
                    }
                    #sf-bughouse-tip .sf-bt-box-avoid .sf-bt-chip.is-urgent {
                        background: rgba(248, 81, 73, 0.32);
                        border-color: #f85149;
                    }
                    #sf-bughouse-tip .sf-bt-tag {
                        font-size: 9.5px;
                        font-weight: 600;
                        opacity: 0.85;
                    }
                    #sf-bughouse-tip .sf-bt-empty {
                        font-size: 11px;
                        font-weight: 500;
                        color: #8b949e;
                    }
                    #sf-bughouse-tip .sf-bt-emote {
                        width: 22px;
                        height: 22px;
                        display: inline-block;
                        flex-shrink: 0;
                        background-repeat: no-repeat;
                        background-position: center;
                        background-size: contain;
                        border-radius: 3px;
                    }
                    #sf-bughouse-tip .sf-bt-time {
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        gap: 6px;
                        margin-bottom: 5px;
                        padding: 4px 7px;
                        border-radius: 6px;
                        background: rgba(88, 166, 255, 0.12);
                        border: 1px solid rgba(88, 166, 255, 0.28);
                        font-size: 11px;
                        line-height: 1.25;
                    }
                    #sf-bughouse-tip .sf-bt-time[data-tone="good"] { background: rgba(46, 160, 67, 0.16); border-color: rgba(63, 185, 80, 0.38); }
                    #sf-bughouse-tip .sf-bt-time[data-tone="warn"] { background: rgba(210, 153, 34, 0.16); border-color: rgba(210, 153, 34, 0.4); }
                    #sf-bughouse-tip .sf-bt-time[data-tone="bad"]  { background: rgba(248, 81, 73, 0.16); border-color: rgba(248, 81, 73, 0.4); }
                    #sf-bughouse-tip .sf-bt-time-lbl { font-weight: 800; color: #f0f6fc; white-space: nowrap; }
                    #sf-bughouse-tip .sf-bt-time-dtl { font: 600 10px/1.2 ui-monospace, SFMono-Regular, Menlo, monospace; color: #c9d1d9; text-align: right; }
                    #sf-bughouse-tip .sf-bt-note {
                        font-size: 10px;
                        font-weight: 500;
                        color: #8b949e;
                        line-height: 1.25;
                        margin-top: 2px;
                    }
                `;
                (document.head || document.documentElement)?.appendChild?.(style);
            },
            _applyCcEmote: (iconEl, item) => {
                if (!iconEl) return;
                const code = item?.emote || "";
                if (code && typeof document !== "undefined" && typeof document.querySelector === "function") {
                    const src = document.querySelector(`.bughouse-emoticons-component .bughouse-emoticon-${code}`);
                    if (src && typeof getComputedStyle === "function") {
                        try {
                            const probes = [getComputedStyle(src), getComputedStyle(src, "::before"), getComputedStyle(src, "::after")];
                            for (const cs of probes) {
                                if (cs && cs.backgroundImage && cs.backgroundImage !== "none") {
                                    iconEl.className = "sf-bt-emote";
                                    if (iconEl.style) {
                                        iconEl.style.backgroundImage = cs.backgroundImage;
                                        if (cs.backgroundPosition) iconEl.style.backgroundPosition = cs.backgroundPosition;
                                        if (cs.backgroundSize) iconEl.style.backgroundSize = cs.backgroundSize;
                                        if (cs.backgroundRepeat) iconEl.style.backgroundRepeat = cs.backgroundRepeat;
                                    }
                                    return;
                                }
                            }
                        } catch (_) {}
                    }
                }
                iconEl.textContent = item.icon;
            },
            _renderChips: (container, list, emptyText) => {
                if (!container) return;
                container.innerHTML = "";
                if (!list || !list.length) {
                    const span = document.createElement("span");
                    span.className = "sf-bt-empty";
                    span.textContent = emptyText;
                    container.appendChild(span);
                    return;
                }
                for (const item of list) {
                    const chip = document.createElement("span");
                    chip.className = item.urgent ? "sf-bt-chip is-urgent" : "sf-bt-chip";
                    const icon = document.createElement("span");
                    BughouseTooltip._applyCcEmote(icon, item);
                    const name = document.createElement("span");
                    name.textContent = item.name;
                    chip.appendChild(icon);
                    chip.appendChild(name);
                    if (item.tag) {
                        const tag = document.createElement("span");
                        tag.className = "sf-bt-tag";
                        tag.textContent = item.tag;
                        chip.appendChild(tag);
                    }
                    container.appendChild(chip);
                }
            },
            update: (mySide = "w") => {
                if (isSilentOn() || isOverlayHidden("evalBar")) {
                    BughouseTooltip.destroy();
                    return;
                }
                const partnerRoot = document.querySelector?.(".bughouse-chessboard-component");
                if (!partnerRoot) {
                    BughouseTooltip.destroy();
                    return;
                }
                BughouseTooltip._ensureStyles();
                let el = BughouseTooltip.el;
                if (!el || !el.isConnected) {
                    el = document.getElementById("sf-bughouse-tip");
                }
                if (!el) {
                    el = document.createElement("div");
                    el.id = "sf-bughouse-tip";
                    el.setAttribute("role", "status");
                    el.innerHTML = `
                        <div class="sf-bt-hdr">
                            <div class="sf-bt-main"><span class="sf-bt-dot"></span><span class="sf-bt-headline"></span></div>
                            <span class="sf-bt-eval" style="display:none;"></span>
                        </div>
                        <div class="sf-bt-time" style="display:none;"><span class="sf-bt-time-lbl"></span><span class="sf-bt-time-dtl"></span></div>
                        <div class="sf-bt-box sf-bt-box-take">
                            <div class="sf-bt-row-title sf-bt-title-take"></div>
                            <div class="sf-bt-chips sf-bt-take"></div>
                        </div>
                        <div class="sf-bt-box sf-bt-box-avoid">
                            <div class="sf-bt-row-title sf-bt-title-avoid"></div>
                            <div class="sf-bt-chips sf-bt-avoid"></div>
                        </div>
                        <div class="sf-bt-note" style="display:none;"></div>
                    `;
                }
                if (el.previousElementSibling !== partnerRoot) {
                    if (typeof partnerRoot.insertAdjacentElement === "function") {
                        partnerRoot.insertAdjacentElement("afterend", el);
                    } else if (partnerRoot.parentElement?.appendChild) {
                        partnerRoot.parentElement.appendChild(el);
                    }
                }
                BughouseTooltip.el = el;
                const { readRawClocks, readBughousePartnerState, computeBughouseChatAdvice } = require("analysis/clocks.js");
                const partner = readBughousePartnerState(mySide);
                const myFen = state.lastSeenFEN || state.lastSentFEN || "";
                const myClocks = readRawClocks(getActiveGame(), myFen);
                const advice = computeBughouseChatAdvice(mySide, partner, { myFen, myClocks });
                const hasSprites = Boolean(document.querySelector?.(".bughouse-emoticons-component .bughouse-emoticon-bp"));
                const tipTitle = t("bugTipTitle");
                const takeLbl = t("bugTakeLbl");
                const avoidLbl = t("bugAvoidLbl");
                const noneLbl = t("none");
                const renderSig = `${hasSprites ? 1 : 0}|${tipTitle}|${takeLbl}|${avoidLbl}|${noneLbl}|${advice.sig}`;
                if (el.dataset?.sfSig === renderSig) return;
                if (el.dataset) el.dataset.sfSig = renderSig;
                const toneColor = advice.tone === "good" ? "#3fb950" : (advice.tone === "bad" ? "#f85149" : (advice.tone === "warn" ? "#d29922" : "#8b949e"));
                const dot = el.querySelector?.(".sf-bt-dot");
                const hl = el.querySelector?.(".sf-bt-headline");
                const ev = el.querySelector?.(".sf-bt-eval");
                const timeBox = el.querySelector?.(".sf-bt-time");
                const timeLbl = el.querySelector?.(".sf-bt-time-lbl");
                const timeDtl = el.querySelector?.(".sf-bt-time-dtl");
                const takeTitle = el.querySelector?.(".sf-bt-title-take");
                const avoidTitle = el.querySelector?.(".sf-bt-title-avoid");
                const takeBox = el.querySelector?.(".sf-bt-take");
                const avoidBox = el.querySelector?.(".sf-bt-avoid");
                const note = el.querySelector?.(".sf-bt-note");
                if (dot) dot.style.background = toneColor;
                if (hl) hl.textContent = tipTitle;
                if (takeTitle) takeTitle.textContent = takeLbl;
                if (avoidTitle) avoidTitle.textContent = avoidLbl;
                if (ev) {
                    if (advice.b2EvalTxt) {
                        ev.textContent = `B2 ${advice.b2EvalTxt}`;
                        ev.style.display = "";
                    } else {
                        ev.style.display = "none";
                    }
                }
                if (timeBox) {
                    if (advice.timeAction && advice.timeAction.label) {
                        timeBox.style.display = "";
                        if (timeBox.setAttribute) timeBox.setAttribute("data-tone", advice.timeAction.tone || "idle");
                        if (timeLbl) timeLbl.textContent = `⏱ ${advice.timeAction.label}`;
                        if (timeDtl) timeDtl.textContent = advice.timeAction.detail || "";
                    } else {
                        timeBox.style.display = "none";
                    }
                }
                BughouseTooltip._renderChips(takeBox, advice.takeList, noneLbl);
                BughouseTooltip._renderChips(avoidBox, advice.avoidList, noneLbl);
                if (note) {
                    note.textContent = advice.note || "";
                    if (note.style) note.style.display = advice.note ? "" : "none";
                }
            },
            destroy: () => {
                const el = BughouseTooltip.el || document.getElementById("sf-bughouse-tip");
                if (el) {
                    try { el.remove(); } catch (_) {}
                }
                BughouseTooltip.el = null;
            }
        };

        Object.assign(exports, {
            injectEvalStyles,
            EvalBar,
            BughouseTooltip,
            getEvalStatusData
        });
    });

})();
