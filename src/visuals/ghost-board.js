const { state, settings } = require("../core/state.js");
const { isPuzzlePage, isSilentOn, getMainBoardEl, isBoardFlipped, isFairyVariantContext } = require("../core/config.js");
const { getRawBoardFEN, sanitizeFEN, fenToBoard64 } = require("../chess/board-fen.js");
const { ChessMini } = require("../chess/chess-mini.js");
const { isOverlayHidden } = require("../features/cosmetics-streamer.js");
const { PIECE_SVGS } = require("../features/game-history.js");
const { isBlunderGuardActive, isGradeGuarded, hasGuardedGrades } = require("./grade-promo-visuals.js");
const { MultiBest } = require("./pv-multibest.js");
const gmRequest = (...args) => require("../engines/cache-download.js").gmRequest(...args);
const simulateUciFen = (...args) => require("../engines/grader.js").simulateUciFen(...args);
const predictMoveGrade = (...args) => require("../engines/grader.js").predictMoveGrade(...args);
const analyzeMoveFeatures = (...args) => require("../analysis/human-gradient.js").analyzeMoveFeatures(...args);
const getActiveBoardEl = (...args) => require("../automation/hover-premove.js").getActiveBoardEl(...args);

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
