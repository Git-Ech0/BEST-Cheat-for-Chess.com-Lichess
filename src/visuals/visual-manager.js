const { state, settings } = require("../core/state.js");
const { isWcSite, isCgSite, isPuzzlePage, isSupportedScriptPage, isSilentOn, unwrapBoardEl, isVisibleDomEl, getCcPrimaryBoardEl, getMainBoardEl, isCcPartnerBoardEl, getActiveGame, isBoardFlipped } = require("../core/config.js");
const { drawCgNativeArrow } = require("../chess/chessground-adapter.js");
const { isStreamerHideOverlays } = require("../features/cosmetics-streamer.js");
const isBlunderGuardActive = (...args) => require("./grade-promo-visuals.js").isBlunderGuardActive(...args);
const isGradeGuarded = (...args) => require("./grade-promo-visuals.js").isGradeGuarded(...args);
const hasGuardedGrades = (...args) => require("./grade-promo-visuals.js").hasGuardedGrades(...args);
const drawOutline = (...args) => require("./pv-multibest.js").drawOutline(...args);
const drawArrow = (...args) => require("./pv-multibest.js").drawArrow(...args);
const predictMoveGrade = (...args) => require("../engines/grader.js").predictMoveGrade(...args);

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
        line.setAttribute("d", require("./pv-multibest.js").buildArrowPathD(start, elbow, endLineX, endLineY, isKnight));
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
