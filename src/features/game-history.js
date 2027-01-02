const { state, settings } = require("../core/state.js");
const { isCgSite, isPuzzlePage, isSupportedScriptPage, isHumanModeActive, isBoardFlipped, detectActiveVariant } = require("../core/config.js");
const { isAttackedBy, fenToBoard64 } = require("../chess/board-fen.js");
const { ChessMini } = require("../chess/chess-mini.js");
const { _cgCache, getCgInitData } = require("../chess/chessground-adapter.js");
const { getClockTimesMs } = require("../analysis/clocks.js");
const { MUSIC_ICONS } = require("./music-player.js");
// lazy ref for OpeningBook from ../chess/openings-book.js
const isLiveGameActive = (...args) => require("../visuals/visual-manager.js").isLiveGameActive(...args);
const getTargetGradeDepth = (...args) => require("../visuals/grade-promo-visuals.js").getTargetGradeDepth(...args);
const isCustomGradeOn = (...args) => require("../visuals/grade-promo-visuals.js").isCustomGradeOn(...args);
const gradeBadgeInnerHtml = (...args) => require("../visuals/grade-promo-visuals.js").gradeBadgeInnerHtml(...args);
// lazy ref for GRADE_META from ../visuals/grade-promo-visuals.js
const buildArrowPathD = (...args) => require("../visuals/pv-multibest.js").buildArrowPathD(...args);
const resetGradeTally = (...args) => require("../visuals/pv-multibest.js").resetGradeTally(...args);
const evalToWinPct = (...args) => require("../engines/grader.js").evalToWinPct(...args);
const computeGap12WinPct = (...args) => require("../engines/grader.js").computeGap12WinPct(...args);
const initGraderEngine = (...args) => require("../engines/grader.js").initGraderEngine(...args);
const pumpGraderQueue = (...args) => require("../engines/grader.js").pumpGraderQueue(...args);
const classifyMoveGrade = (...args) => require("../engines/grader.js").classifyMoveGrade(...args);
const buildMoveExplanation = (...args) => require("../engines/grader.js").buildMoveExplanation(...args);
const getCloudSourceLabel = (...args) => require("../analysis/dispatch.js").getCloudSourceLabel(...args);
const getActiveModelTitle = (...args) => require("../analysis/dispatch.js").getActiveModelTitle(...args);
const triggerTransientAnim = (...args) => require("../ui/theme.js").triggerTransientAnim(...args);
const openModalOv = (...args) => require("../ui/theme.js").openModalOv(...args);
const closeModalOv = (...args) => require("../ui/theme.js").closeModalOv(...args);
const hideModalOvImmediate = (...args) => require("../ui/theme.js").hideModalOvImmediate(...args);
const { t, escapeHtml } = require("../i18n/index.js");

// --- DEDICATED GAME HISTORY & MOVIE REPLAY VIEWER ---
const PIECE_SVGS = {
    P: `<svg viewBox="0 0 45 45"><path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z" fill="#ffffff" stroke="#181b20" stroke-width="1.6" stroke-linecap="round"/></svg>`,
    N: `<svg viewBox="0 0 45 45"><g fill="none" fill-rule="evenodd" stroke="#181b20" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" fill="#ffffff"/><path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3" fill="#ffffff"/><path d="M9.5 25.5a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0z" fill="#181b20"/><path d="M14.933 15.75a.5 1.5 30 1 1-.866-.5.5 1.5 30 1 1 .866.5z" fill="#181b20"/></g></svg>`,
    B: `<svg viewBox="0 0 45 45"><g fill="none" fill-rule="evenodd" stroke="#181b20" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><g fill="#ffffff" stroke-linecap="butt"><path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z"/><path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/><path d="M25 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z"/></g><path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" stroke-linejoin="miter"/></g></svg>`,
    R: `<svg viewBox="0 0 45 45"><g fill="#ffffff" fill-rule="evenodd" stroke="#181b20" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" stroke-linecap="butt"/><path d="M34 14l-3 3H14l-3-3"/><path d="M31 17v12.5H14V17" stroke-linecap="butt" stroke-linejoin="miter"/><path d="M31 29.5l1.5 2.5h-20l1.5-2.5"/><path d="M11 14h23" fill="none" stroke-linejoin="miter"/></g></svg>`,
    Q: `<svg viewBox="0 0 45 45"><g fill="#ffffff" fill-rule="evenodd" stroke="#181b20" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="12" r="2.75"/><circle cx="14" cy="9" r="2.75"/><circle cx="22.5" cy="8" r="2.75"/><circle cx="31" cy="9" r="2.75"/><circle cx="39" cy="12" r="2.75"/><path d="M9 26c8.5-1.5 21-1.5 27 0l2-12-7 11V11l-5.5 13.5-3-15-3 15-5.5-13.5V25L7 14l2 12z" stroke-linecap="butt"/><path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" stroke-linecap="butt"/><path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" fill="none"/></g></svg>`,
    K: `<svg viewBox="0 0 45 45"><g fill="none" fill-rule="evenodd" stroke="#181b20" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22.5 11.63V6M20 8h5" stroke-linejoin="miter"/><path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" fill="#ffffff" stroke-linecap="butt" stroke-linejoin="miter"/><path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" fill="#ffffff"/><path d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0"/></g></svg>`,
    p: `<svg viewBox="0 0 45 45"><path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z" fill="#23272e" stroke="#0b0d10" stroke-width="1.6" stroke-linecap="round"/></svg>`,
    n: `<svg viewBox="0 0 45 45"><g fill="none" fill-rule="evenodd" stroke="#0b0d10" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" fill="#23272e"/><path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3" fill="#23272e"/><path d="M9.5 25.5a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0z" fill="#eceff4" stroke="#eceff4"/><path d="M14.933 15.75a.5 1.5 30 1 1-.866-.5.5 1.5 30 1 1 .866.5z" fill="#eceff4" stroke="#eceff4"/><path d="M24.55 10.4l-.45 1.45.5.15c3.15 1 5.65 2.49 7.9 6.75S35.75 29.06 35.25 39l-.05.5h2.25l.05-.5c.5-10.06-.88-16.85-3.25-21.34-2.37-4.49-5.79-6.64-9.19-7.16l-.51-.1z" fill="#eceff4" stroke="none" opacity="0.28"/></g></svg>`,
    b: `<svg viewBox="0 0 45 45"><g fill="none" fill-rule="evenodd" stroke="#0b0d10" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><g fill="#23272e" stroke-linecap="butt"><path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z"/><path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/><path d="M25 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z"/></g><path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" stroke="#eceff4" stroke-linejoin="miter"/></g></svg>`,
    r: `<svg viewBox="0 0 45 45"><g fill="#23272e" fill-rule="evenodd" stroke="#0b0d10" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 39h27v-3H9v3zM12.5 32l1.5-2.5h17l1.5 2.5h-20zM12 36v-4h21v4H12z" stroke-linecap="butt"/><path d="M14 29.5v-13h17v13H14z" stroke-linecap="butt" stroke-linejoin="miter"/><path d="M14 16.5L11 14h23l-3 2.5H14zM11 14V9h4v2h5V9h5v2h5V9h4v5H11z" stroke-linecap="butt"/><path d="M12 35.5h21M13 31.5h19M14 29.5h17M14 16.5h17M11 14h23" fill="none" stroke="#eceff4" stroke-width="1" stroke-linejoin="miter" opacity="0.72"/></g></svg>`,
    q: `<svg viewBox="0 0 45 45"><g fill="#23272e" fill-rule="evenodd" stroke="#0b0d10" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><g stroke="none"><circle cx="6" cy="12" r="2.75"/><circle cx="14" cy="9" r="2.75"/><circle cx="22.5" cy="8" r="2.75"/><circle cx="31" cy="9" r="2.75"/><circle cx="39" cy="12" r="2.75"/></g><path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z" stroke-linecap="butt"/><path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" stroke-linecap="butt"/><path d="M11 38.5a35 35 1 0 0 23 0" fill="none" stroke-linecap="butt"/><path d="M11 29a35 35 1 0 1 23 0M12.5 31.5h20M11.5 34.5a35 35 1 0 0 22 0M10.5 37.5a35 35 1 0 0 24 0" fill="none" stroke="#eceff4" stroke-width="1" opacity="0.72"/></g></svg>`,
    k: `<svg viewBox="0 0 45 45"><g fill="none" fill-rule="evenodd" stroke="#0b0d10" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22.5 11.63V6" stroke-linejoin="miter"/><path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" fill="#23272e" stroke-linecap="butt" stroke-linejoin="miter"/><path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" fill="#23272e"/><path d="M20 8h5" stroke-linejoin="miter"/><path d="M32 29.5s8.5-4 6.03-9.65C34.15 14 25 18 22.5 24.5l.01 2.1-.01-2.1C20 18 9.906 14 6.997 19.85c-2.497 5.65 4.853 9 4.853 9" stroke="#eceff4" stroke-width="1" opacity="0.72"/><path d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0" stroke="#eceff4" stroke-width="1" opacity="0.72"/></g></svg>`
};

const GameHistory = {
    DB_NAME: "sfGameHistoryDB",
    DB_VER: 1,
    STORE: "games",
    LS_KEY: "bot_game_history_fallback_v1",
    MAX_SAVED_GAMES: 200,
    _db: null,
    _saveTimer: null,
    _cachedList: [],
    _allLoaded: false,

    hydrateRecord(rec) {
        if (!rec || !Array.isArray(rec.moves)) return rec;
        for (let i = 0; i < rec.moves.length; i++) {
            const mv = rec.moves[i];
            if (mv && !mv.prevFen) {
                mv.prevFen = i === 0 ? (rec.startFen || "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1") : rec.moves[i - 1].fen;
            }
        }
        return rec;
    },

    stripRecordForStorage(rec) {
        if (!rec) return null;
        const copy = {
            ...rec,
            moves: Array.isArray(rec.moves)
                ? rec.moves.map((m) => {
                    if (!m) return m;
                    const { prevFen: _omit, ...rest } = m;
                    return rest;
                })
                : []
        };
        return JSON.parse(JSON.stringify(copy));
    },

    pruneOldGames(db) {
        if (!db) return;
        try {
            const tx = db.transaction(this.STORE, "readwrite");
            const store = tx.objectStore(this.STORE);
            const idx = store.index("startedAt");
            let count = 0;
            const req = idx.openCursor(null, "prev");
            req.onsuccess = (ev) => {
                const cur = ev.target.result;
                if (!cur) return;
                count++;
                if (count > this.MAX_SAVED_GAMES) {
                    try { cur.delete(); } catch (_) {}
                }
                cur.continue();
            };
        } catch (_) {}
    },

    loadTodayOnly(cb) {
        const startOfDay = new Date();
        startOfDay.setHours(0, 0, 0, 0);
        const dayMs = startOfDay.getTime();
        this.openDb((db) => {
            if (db && typeof IDBKeyRange !== "undefined") {
                try {
                    const req = db.transaction(this.STORE, "readonly").objectStore(this.STORE).index("startedAt").getAll(IDBKeyRange.lowerBound(dayMs));
                    req.onsuccess = (ev) => {
                        const rows = Array.isArray(ev.target.result) ? ev.target.result.map((r) => this.hydrateRecord(r)) : [];
                        rows.sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
                        this._cachedList = rows;
                        if (cb) cb(rows);
                    };
                    req.onerror = () => { if (cb) cb(this._cachedList || []); };
                    return;
                } catch (_) {}
            }
            this.loadAll(cb);
        });
    },
    _filterQuery: "",
    _filterOutcome: "all",
    _filterSite: "all",
    _replayGradQueue: [],
    _replayGradTotal: 0,
    _replayGradDone: 0,

    resetDb() {
        if (this._db) {
            try { this._db.close(); } catch (_) {}
            this._db = null;
        }
    },

    openDb(cb, opts = {}) {
        if (opts?.forceReopen) this.resetDb();
        if (this._db) { cb(this._db); return; }
        if (!Array.isArray(this._openWaiters)) this._openWaiters = [];
        this._openWaiters.push(cb);
        if (this._openInFlight) return;
        this._openInFlight = true;
        const flush = (db) => {
            this._openInFlight = false;
            const waiters = this._openWaiters;
            this._openWaiters = [];
            for (const fn of waiters) {
                try { fn(db); } catch (_) {}
            }
        };
        try {
            if (typeof indexedDB === "undefined" || !indexedDB?.open) { flush(null); return; }
            const req = indexedDB.open(this.DB_NAME, this.DB_VER);
            req.onupgradeneeded = (ev) => {
                const db = ev.target.result;
                if (!db.objectStoreNames.contains(this.STORE)) {
                    const os = db.createObjectStore(this.STORE, { keyPath: "id" });
                    os.createIndex("startedAt", "startedAt", { unique: false });
                }
            };
            req.onsuccess = (ev) => {
                const db = ev.target.result;
                this._db = db;
                try {
                    db.onclose = () => { if (this._db === db) this._db = null; };
                    db.onversionchange = () => {
                        try { db.close(); } catch (_) {}
                        if (this._db === db) this._db = null;
                    };
                } catch (_) {}
                flush(db);
            };
            req.onerror = () => flush(null);
            req.onblocked = () => flush(null);
        } catch (_) {
            flush(null);
        }
    },

    extractRatingDelta(game, rec) {
        try {
            if (isCgSite()) {
                const colCls = rec?.playingAs === "b" ? "black" : "white";
                const els = [
                    document.querySelector(".round__app .ruser-bottom rating"),
                    document.querySelector(`.game__meta__players .player.${colCls} rating`)
                ].filter(Boolean);
                for (const el of els) {
                    const txt = (el.textContent || "").replace(/\u2212/g, "-").trim();
                    const m = txt.match(/\b\d{3,4}\s*([+-]\d{1,3})\b/) || txt.match(/([+-]\d{1,3})\b/);
                    if (m) {
                        const d = parseInt(m[1], 10);
                        if (!Number.isNaN(d) && Math.abs(d) <= 150) return d;
                    }
                }
            } else {
                const modal = document.querySelector('.game-over-modal-content, .game-over-modal-shell-content, .game-result-component, [class*="game-over-modal"]');
                if (modal) {
                    const nodes = modal.querySelectorAll('[class*="rating"], [class*="change"], [class*="delta"], span');
                    for (const n of nodes) {
                        if (n.children.length > 0) continue;
                        const txt = (n.textContent || "").replace(/\u2212/g, "-").trim();
                        const m = txt.match(/^\(?([+-]\d{1,3})\)?$/);
                        if (m) {
                            const d = parseInt(m[1], 10);
                            if (!Number.isNaN(d) && Math.abs(d) <= 150) return d;
                        }
                    }
                }
            }
        } catch (_) {}
        return null;
    },

    getSessionStats() {
        const startOfDay = new Date();
        startOfDay.setHours(0, 0, 0, 0);
        const dayMs = startOfDay.getTime();
        const list = (this._cachedList || [])
            .filter(g => g && g.userOutcome && g.userOutcome !== "unfinished" && ((g.endedAt || g.startedAt || 0) >= dayMs))
            .slice()
            .sort((a, b) => (a.endedAt || a.startedAt || 0) - (b.endedAt || b.startedAt || 0));

        let wins = 0, losses = 0, draws = 0, netRating = 0, hasRating = false;
        for (let i = 0; i < list.length; i++) {
            const g = list[i];
            if (g.userOutcome === "win") wins++;
            else if (g.userOutcome === "loss") losses++;
            else if (g.userOutcome === "draw") draws++;

            let d = (typeof g.ratingDelta === "number" && !Number.isNaN(g.ratingDelta)) ? g.ratingDelta : null;
            if (d === null && i + 1 < list.length) {
                const curElo = g.playingAs === "b" ? g.blackElo : g.whiteElo;
                const nxt = list[i + 1];
                const nxtElo = nxt.playingAs === "b" ? nxt.blackElo : nxt.whiteElo;
                if (curElo && nxtElo && g.site === nxt.site) {
                    const diff = nxtElo - curElo;
                    if (Math.abs(diff) <= 150) d = diff;
                }
            }
            if (d !== null) { netRating += d; hasRating = true; }
        }

        let winStreak = 0;
        for (let i = list.length - 1; i >= 0; i--) {
            if (list[i].userOutcome === "win") winStreak++;
            else break;
        }
        return { wins, losses, draws, total: list.length, winStreak, netRating, hasRating };
    },

    refreshSessionUI() {
        const st = this.getSessionStats();
        const sh = state.shadow;
        if (!sh) return;
        const mini = sh.getElementById("sessionMiniBar");
        if (mini) {
            const dPart = st.draws > 0 ? ` - ${st.draws}D` : "";
            const rStr = st.hasRating ? `${st.netRating >= 0 ? "+" : ""}${st.netRating}` : "+0";
            const rCol = st.netRating > 0 ? "#3fb950" : (st.netRating < 0 ? "#f85149" : "#8b949e");
            const strkStr = st.winStreak >= 2 ? ` · 🔥${st.winStreak}` : "";
            const html = `<span style="color:var(--bot-t-sec); font-weight:600;">${t("sessionLbl")}</span> <span><b>${st.wins}W</b> - <b>${st.losses}L</b>${dPart} <span style="color:${rCol}; font-weight:700;">(${rStr})</span>${strkStr}</span>`;
            if (mini.dataset.lastHtml !== html) {
                mini.dataset.lastHtml = html;
                mini.innerHTML = html;
            }
        }
        const sb = sh.getElementById("ghSessionBoard");
        if (sb) {
            const wr = st.total > 0 ? `${Math.round((st.wins / st.total) * 100)}%` : "--";
            const rStr = st.hasRating ? `${st.netRating >= 0 ? "+" : ""}${st.netRating}` : "0";
            const rCol = st.netRating > 0 ? "#3fb950" : (st.netRating < 0 ? "#f85149" : "var(--bot-t)");
            sb.innerHTML = `
                <div style="display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:6px;">
                    <div class="rp-stat-card" style="padding:6px 8px; text-align:center;">
                        <div style="font-size:9.5px; color:var(--bot-t-sec); text-transform:uppercase;">${t("ghToday")}</div>
                        <div style="font-size:12.5px; font-weight:800; font-family:monospace;">${st.wins}W-${st.losses}L-${st.draws}D</div>
                    </div>
                    <div class="rp-stat-card" style="padding:6px 8px; text-align:center;">
                        <div style="font-size:9.5px; color:var(--bot-t-sec); text-transform:uppercase;">${t("ghStreak")}</div>
                        <div style="font-size:12.5px; font-weight:800; font-family:monospace; color:${st.winStreak >= 2 ? "#f59e0b" : "var(--bot-t)"};">${st.winStreak >= 2 ? "🔥 " : ""}${st.winStreak}</div>
                    </div>
                    <div class="rp-stat-card" style="padding:6px 8px; text-align:center;">
                        <div style="font-size:9.5px; color:var(--bot-t-sec); text-transform:uppercase;">${t("ghRating")}</div>
                        <div style="font-size:12.5px; font-weight:800; font-family:monospace; color:${rCol};">${rStr}</div>
                    </div>
                    <div class="rp-stat-card" style="padding:6px 8px; text-align:center;">
                        <div style="font-size:9.5px; color:var(--bot-t-sec); text-transform:uppercase;">${t("ghWinRate")}</div>
                        <div style="font-size:12.5px; font-weight:800; font-family:monospace; color:#58a6ff;">${wr}</div>
                    </div>
                </div>
            `;
        }
    },

    saveRecord(rec, force = false) {
        if (!force && !settings.saveGameHistory) return;
        if (!rec || !rec.id || !Array.isArray(rec.moves) || rec.moves.length === 0) return;
        const storedRec = this.stripRecordForStorage(rec);
        const memRec = this.hydrateRecord({
            ...storedRec,
            moves: Array.isArray(storedRec.moves) ? storedRec.moves.map((m) => (m ? { ...m } : m)) : []
        });
        const idx = this._cachedList.findIndex(g => g.id === memRec.id);
        if (idx !== -1) this._cachedList[idx] = memRec;
        else this._cachedList.unshift(memRec);
        this._cachedList.sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
        if (this._cachedList.length > this.MAX_SAVED_GAMES) {
            this._cachedList.length = this.MAX_SAVED_GAMES;
        }
        this.refreshSessionUI();

        const saveLsFallback = () => {
            try {
                const slim = this._cachedList.slice(0, 25).map((g) => this.stripRecordForStorage(g));
                localStorage.setItem(this.LS_KEY, JSON.stringify(slim));
            } catch (_) {}
        };
        const writeRec = (db, retried) => {
            if (!db) { saveLsFallback(); return; }
            const onFail = () => {
                if (!retried) {
                    this.openDb((fresh) => writeRec(fresh, true), { forceReopen: true });
                    return;
                }
                saveLsFallback();
            };
            try {
                const tx = db.transaction(this.STORE, "readwrite");
                tx.objectStore(this.STORE).put(storedRec);
                tx.onerror = onFail;
                tx.onabort = onFail;
                if (rec._finalized) tx.oncomplete = () => this.pruneOldGames(db);
            } catch (_) {
                onFail();
            }
        };
        this.openDb((db) => writeRec(db, false));
    },

    scheduleSave(rec) {
        if (!settings.saveGameHistory || !rec || !rec.moves?.length) return;
        clearTimeout(this._saveTimer);
        this._saveTimer = setTimeout(() => {
            this.saveRecord(rec);
        }, 1200);
    },

    loadAll(cb) {
        const readLsFallback = () => {
            try {
                const raw = localStorage.getItem(this.LS_KEY);
                const rows = raw ? JSON.parse(raw) : [];
                this._cachedList = Array.isArray(rows) ? rows.slice(0, this.MAX_SAVED_GAMES).map((r) => this.hydrateRecord(r)) : [];
            } catch (_) {}
            this._allLoaded = true;
            if (cb) cb(this._cachedList || []);
        };
        const runLoad = (db, retried) => {
            if (!db) { readLsFallback(); return; }
            const onFail = () => {
                if (!retried) {
                    this.openDb((fresh) => runLoad(fresh, true), { forceReopen: true });
                    return;
                }
                readLsFallback();
            };
            try {
                const rows = [];
                const req = db.transaction(this.STORE, "readonly").objectStore(this.STORE).index("startedAt").openCursor(null, "prev");
                req.onsuccess = (ev) => {
                    const cur = ev.target.result;
                    if (cur && rows.length < this.MAX_SAVED_GAMES) {
                        rows.push(this.hydrateRecord(cur.value));
                        cur.continue();
                        return;
                    }
                    this._cachedList = rows;
                    this._allLoaded = true;
                    if (cb) cb(rows);
                };
                req.onerror = onFail;
            } catch (_) {
                onFail();
            }
        };
        this.openDb((db) => runLoad(db, false));
    },

    deleteGame(id, cb) {
        this._cachedList = this._cachedList.filter(g => g.id !== id);
        this.openDb((db) => {
            if (db) {
                try {
                    const tx = db.transaction(this.STORE, "readwrite");
                    tx.objectStore(this.STORE).delete(id);
                    tx.oncomplete = () => cb && cb();
                    tx.onerror = () => cb && cb();
                    return;
                } catch (_) {}
            }
            try { localStorage.setItem(this.LS_KEY, JSON.stringify(this._cachedList)); } catch (_) {}
            if (cb) cb();
        });
    },

    clearAll(cb) {
        this._cachedList = [];
        this.openDb((db) => {
            if (db) {
                try {
                    const tx = db.transaction(this.STORE, "readwrite");
                    tx.objectStore(this.STORE).clear();
                    tx.oncomplete = () => cb && cb();
                    tx.onerror = () => cb && cb();
                    return;
                } catch (_) {}
            }
            try { localStorage.removeItem(this.LS_KEY); } catch (_) {}
            if (cb) cb();
        });
    },

    extractGameMeta(game) {
        const isCg = isCgSite();
        const paNum = (state.playingAs === 2 || isBoardFlipped(state.board)) ? 2 : 1;
        const playingAs = paNum === 2 ? "b" : "w";
        const site = location.hostname.replace(/^www\./, "") || (isCg ? "lichess.org" : "chess.com");
        let whiteName = "White", blackName = "Black", whiteElo = null, blackElo = null;
        let whiteTitle = "", blackTitle = "", timeControl = "", opening = "", gameId = "";

        const parseElo = (txt) => {
            if (!txt) return null;
            const m = String(txt).match(/\b(\d{3,4})\b/);
            return m ? parseInt(m[1], 10) : null;
        };
        const cleanUserText = (el) => {
            if (!el) return "";
            const clone = el.cloneNode(true);
            clone.querySelectorAll(".utitle, .uflair, .sf-fake-title, .sf-fake-flair, rating").forEach(n => n.remove());
            return (clone.textContent || "").replace(/\s+/g, " ").trim();
        };

        if (isCg) {
            const mId = (location.pathname || "").match(/^\/([a-zA-Z0-9]{8,12})/);
            if (mId) gameId = mId[1];
            const init = getCgInitData();
            const sameInit = (location.pathname === _cgCache.pathAtLoad && init?.data);
            if (sameInit) {
                const g = init.data.game || {};
                if (g.id) gameId = g.id;
                if (g.speed || g.perf) {
                    const clk = init.data.clock;
                    if (clk && typeof clk.initial === "number") {
                        timeControl = `${Math.round(clk.initial / 60)}+${clk.increment || 0} (${g.perf || g.speed})`;
                    } else {
                        timeControl = String(g.perf || g.speed);
                    }
                }
                if (init.data.opening?.name) opening = init.data.opening.name;
                const pSide = init.data.player;
                const oSide = init.data.opponent;
                if (pSide && oSide) {
                    const pIsW = pSide.color === "white";
                    const wObj = pIsW ? pSide : oSide;
                    const bObj = pIsW ? oSide : pSide;
                    if (wObj.user?.username || wObj.name) whiteName = wObj.user?.username || wObj.name;
                    if (bObj.user?.username || bObj.name) blackName = bObj.user?.username || bObj.name;
                    if (wObj.rating) whiteElo = wObj.rating;
                    if (bObj.rating) blackElo = bObj.rating;
                    if (wObj.user?.title) whiteTitle = wObj.user.title;
                    if (bObj.user?.title) blackTitle = bObj.user.title;
                }
            }
            const readCgPlayer = (container) => {
                if (!container) return null;
                const uEl = container.querySelector(".user-link, name, a");
                const rEl = container.querySelector("rating");
                const tEl = container.querySelector(".utitle:not(.sf-fake-title)");
                const name = cleanUserText(uEl);
                const elo = parseElo(rEl?.textContent || container.textContent);
                const title = tEl ? tEl.textContent.trim() : "";
                return { name, elo, title };
            };
            const metaW = readCgPlayer(document.querySelector(".game__meta__players .player.white"));
            const metaB = readCgPlayer(document.querySelector(".game__meta__players .player.black"));
            if (metaW?.name) whiteName = metaW.name;
            if (metaW?.elo) whiteElo = metaW.elo;
            if (metaW?.title) whiteTitle = metaW.title;
            if (metaB?.name) blackName = metaB.name;
            if (metaB?.elo) blackElo = metaB.elo;
            if (metaB?.title) blackTitle = metaB.title;

            const topU = readCgPlayer(document.querySelector(".round__app .ruser-top"));
            const botU = readCgPlayer(document.querySelector(".round__app .ruser-bottom"));
            const topIsBlack = (playingAs === "w");
            const domW = topIsBlack ? botU : topU;
            const domB = topIsBlack ? topU : botU;
            if (whiteName === "White" && domW?.name) whiteName = domW.name;
            if (!whiteElo && domW?.elo) whiteElo = domW.elo;
            if (!whiteTitle && domW?.title) whiteTitle = domW.title;
            if (blackName === "Black" && domB?.name) blackName = domB.name;
            if (!blackElo && domB?.elo) blackElo = domB.elo;
            if (!blackTitle && domB?.title) blackTitle = domB.title;

            if (!timeControl) {
                const setupTxt = document.querySelector(".game__meta .setup")?.textContent?.replace(/\s+/g, " ")?.trim();
                if (setupTxt) timeControl = setupTxt;
            }
            if (!opening) {
                const opTxt = document.querySelector(".opening__name, .game__meta .opening a, .game__meta .opening")?.textContent?.trim();
                if (opTxt) opening = opTxt;
            }
        } else {
            const mId = (location.pathname || "").match(/\/game\/(?:live|daily|computer)\/(\d+)/);
            if (mId) gameId = mId[1];
            const readCcPlayer = (sel) => {
                const box = document.querySelector(sel);
                if (!box) return null;
                const uEl = box.querySelector('[data-user-block-part="username"], .cc-user-username-component, .user-username-component, a[href*="/member/"]');
                const rEl = box.querySelector('[data-user-block-part="rating"], .cc-user-rating-white, .cc-user-rating-black, .user-tagline-rating, .user-rating');
                const tEl = box.querySelector('.cc-user-title-component:not(.sf-fake-title), [data-user-block-part="title"]:not(.sf-fake-title)');
                return {
                    name: uEl ? (uEl.dataset?.sfOrigText || uEl.textContent).replace(/\s+/g, " ").trim() : "",
                    elo: parseElo(rEl?.textContent || ""),
                    title: tEl ? tEl.textContent.trim() : ""
                };
            };
            const readCcVarPlayer = (sel) => {
                const box = document.querySelector(sel);
                if (!box) return null;
                const uEl = box.querySelector('.player-identity-username, .player-identity-name, a.player-identity-avatar, .cc-user-username-component');
                const rEl = box.querySelector('.player-identity-rating, .rating');
                const rawName = uEl
                    ? (uEl.dataset?.sfOrigText || (uEl.tagName === "A" ? (uEl.getAttribute("href") || "").split("/member/")[1] : uEl.textContent) || "")
                    : "";
                return {
                    name: rawName.replace(/\s+/g, " ").trim(),
                    elo: parseElo(rEl?.textContent || ""),
                    title: ""
                };
            };
            const readWcPlayer = (sel) => {
                const box = document.querySelector(sel);
                if (!box) return null;
                const uEl = box.querySelector('[class*="_component_name_text_"], [class*="name_text"]');
                const rEl = box.querySelector('[data-component="PlayerInfoLine"] [class*="number"]');
                return {
                    name: uEl ? (uEl.getAttribute?.("title") || uEl.textContent || "").replace(/\s+/g, " ").trim() : "",
                    elo: parseElo(rEl?.textContent || ""),
                    title: ""
                };
            };
            const topP = readCcPlayer("#board-layout-player-top, .player-top") || readCcVarPlayer(".TheBoard-layers .playerbox-top, .playerbox-top") || readWcPlayer('[data-component="GameLayoutOpponent"]');
            const botP = readCcPlayer("#board-layout-player-bottom, .player-bottom") || readCcVarPlayer(".TheBoard-layers .playerbox-bottom, .playerbox-bottom") || readWcPlayer('[data-component="GameLayoutPlayer"]');
            const domW = playingAs === "b" ? topP : botP;
            const domB = playingAs === "b" ? botP : topP;
            if (domW?.name) whiteName = domW.name;
            if (domW?.elo) whiteElo = domW.elo;
            if (domW?.title) whiteTitle = domW.title;
            if (domB?.name) blackName = domB.name;
            if (domB?.elo) blackElo = domB.elo;
            if (domB?.title) blackTitle = domB.title;

            try {
                const tc = game?.getTimeControl?.() || game?.timeControl;
                if (typeof tc === "string" && tc.trim()) timeControl = tc.trim();
                else if (tc && typeof tc === "object") {
                    const base = tc.baseTime ? Math.round(tc.baseTime / 60) : (tc.initial ? Math.round(tc.initial / 60) : null);
                    const inc = tc.increment ?? tc.incrementSeconds ?? 0;
                    if (base !== null) timeControl = `${base}+${inc}`;
                }
            } catch (_) {}
            if (!timeControl) {
                if (game?._isCcVarProxy) {
                    const clksTc = getClockTimesMs(game, state.lastSeenFEN || "");
                    if (clksTc && clksTc.wMs > 0) {
                        const mins = Math.max(0, Math.round(Math.max(clksTc.wMs, clksTc.bMs) / 60000));
                        const incS = Math.round((clksTc.incMs || 0) / 1000);
                        if (mins > 0 || incS > 0) timeControl = `${mins}+${incS}`;
                    }
                } else {
                    const tcEl = document.querySelector('.time-control-component, .game-info-component, [class*="GameInfoHeading"], [class*="GameInfoHeaderHeading"]');
                    if (tcEl) {
                        const rawTc = (tcEl.textContent || "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
                        if (rawTc && rawTc.length <= 40) timeControl = rawTc;
                    }
                }
            }
            const opEl = document.querySelector(".eco-opening-name, .opening-name-component, [data-cy='opening-name']");
            if (opEl) opening = opEl.textContent.replace(/\s+/g, " ").trim();
        }

        const vInfo = detectActiveVariant(game);
        const isVarGame = Boolean(vInfo?.requiresFairy);
        const engMode = settings.engineMode === "local" ? getActiveModelTitle() : `Cloud (${getCloudSourceLabel() || "Auto"})`;
        const engTag = isVarGame
            ? `${engMode} · ${vInfo.label || vInfo.key}`
            : (isHumanModeActive()
                ? `${engMode} · Human (${settings.humanPreset})`
                : (settings.autoSkill ? `${engMode} · Auto-Skill` : `${engMode} · ${settings.engineFocus || "balanced"}`));

        return {
            site,
            url: location.href,
            pathname: location.pathname,
            gameId,
            playingAs,
            whiteName,
            blackName,
            whiteElo,
            blackElo,
            whiteTitle,
            blackTitle,
            timeControl,
            opening,
            variant: vInfo?.key || "chess",
            variantLabel: vInfo?.label || "Standard",
            isVariant: isVarGame,
            engineSummary: engTag
        };
    },

    startGame(initFen, game, startFenOverride = null, seedTimeline = null) {
        if (!settings.saveGameHistory || isPuzzlePage() || !isSupportedScriptPage()) return;
        const prev = state.activeGameRecord;
        if (prev && prev.moves.length > 0 && !prev.endedAt) {
            this.saveRecord(prev);
        }
        const meta = this.extractGameMeta(game);
        const startFen = startFenOverride || initFen || "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
        const initClks = getClockTimesMs(game, startFen);
        const rec = {
            id: `gh_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            ...meta,
            startedAt: Date.now(),
            endedAt: null,
            startFen,
            initialClockWMs: initClks?.wMs ?? null,
            initialClockBMs: initClks?.bMs ?? null,
            incMs: initClks?.incMs ?? 0,
            result: "*",
            termination: "",
            userOutcome: "unfinished",
            pgn: "",
            _liveStarted: isLiveGameActive(),
            moves: [],
            analytics: {
                wAcc: null, bAcc: null, wAcpl: null, bAcpl: null,
                tally: resetGradeTally(),
                avgThinkW: null, avgThinkB: null, maxThinkW: null, maxThinkB: null
            }
        };

        if (Array.isArray(seedTimeline) && seedTimeline.length > 1) {
            for (let i = 1; i < seedTimeline.length; i++) {
                const e = seedTimeline[i];
                if (!e?.prevFen || !e?.mvInfo?.uci) continue;
                const san = this.safeSan(e.prevFen, e.mvInfo.uci);
                const pParts = e.prevFen.split(" ");
                const side = pParts[1] === "b" ? "b" : "w";
                const moveNum = parseInt(pParts[5], 10) || Math.ceil(i / 2);
                rec.moves.push({
                    ply: i,
                    moveNum,
                    side,
                    uci: e.mvInfo.uci,
                    san,
                    prevFen: e.prevFen,
                    fen: e.fen,
                    thinkMs: null,
                    clockWMs: null,
                    clockBMs: null,
                    evalWhite: null,
                    mate: null,
                    winPctW: null,
                    bestMove: null,
                    gap12Win: 0,
                    grade: null,
                    telemetryTag: ""
                });
            }
            this.recomputeAnalytics(rec);
        }

        state.activeGameRecord = rec;
        if (rec.moves.length > 0) this.scheduleSave(rec);
    },

    safeSan(prevFen, uci) {
        if (!uci) return "";
        if (String(uci).includes("@") || !prevFen || prevFen.includes("[") || String(prevFen).split(" ")[4]?.includes("+")) {
            return uci;
        }
        try {
            return new ChessMini(prevFen).uciToSAN(uci);
        } catch (_) {
            return uci || "";
        }
    },

    refreshActiveMeta(game) {
        if (!settings.saveGameHistory) return;
        const rec = state.activeGameRecord;
        if (!rec || rec.endedAt) return;
        const liveNow = isLiveGameActive();
        if (rec.moves.length === 0) {
            const clks = getClockTimesMs(game, rec.startFen);
            if (clks) {
                rec.initialClockWMs = clks.wMs;
                rec.initialClockBMs = clks.bMs;
                rec.incMs = clks.incMs || 0;
            }
        }
        if (rec.moves.length === 0 && liveNow && !rec._liveStarted) {
            rec._liveStarted = true;
            rec.startedAt = Date.now();
            state.turnStartedAt = performance.now();
        }
        const nowMetaMs = performance.now();
        if (rec._metaReady && rec._lastMetaScrapeAt && (nowMetaMs - rec._lastMetaScrapeAt) < 4000) return;
        rec._lastMetaScrapeAt = nowMetaMs;
        const m = this.extractGameMeta(game);
        if (liveNow || rec.moves.length > 0) {
            rec.playingAs = m.playingAs;
        }
        if (m.whiteName && m.whiteName !== "White") rec.whiteName = m.whiteName;
        if (m.blackName && m.blackName !== "Black") rec.blackName = m.blackName;
        if (m.whiteElo) rec.whiteElo = m.whiteElo;
        if (m.blackElo) rec.blackElo = m.blackElo;
        if (m.whiteTitle) rec.whiteTitle = m.whiteTitle;
        if (m.blackTitle) rec.blackTitle = m.blackTitle;
        if (m.timeControl && (!rec.timeControl || rec.timeControl.length < m.timeControl.length)) rec.timeControl = m.timeControl;
        if (m.opening) rec.opening = m.opening;
        if (m.gameId) rec.gameId = m.gameId;
        if (m.url) rec.url = m.url;
        rec.engineSummary = m.engineSummary;
        rec._metaReady = Boolean(rec.whiteName && rec.whiteName !== "White" && rec.blackName && rec.blackName !== "Black" && rec.timeControl);
    },

    recordMove(prevFen, currFen, mvInfo, clocks, thinkMs, telemetryTag = "") {
        if (!settings.saveGameHistory || isPuzzlePage() || !mvInfo?.uci) return;
        const rec = state.activeGameRecord;
        if (!rec) return;
        const last = rec.moves[rec.moves.length - 1];
        if (last && last.prevFen === prevFen && last.fen === currFen && last.uci === mvInfo.uci) return;

        const pParts = prevFen.split(" ");
        const side = pParts[1] === "b" ? "b" : "w";
        const moveNum = parseInt(pParts[5], 10) || Math.floor(rec.moves.length / 2) + 1;
        const ply = rec.moves.length + 1;
        const san = this.safeSan(prevFen, mvInfo.uci);

        const afterSnap = state.gradeSnapshots?.[currFen] || null;
        const beforeSnap = state.gradeSnapshots?.[prevFen] || null;
        const mvKey = `${prevFen}|${currFen}|${mvInfo.uci}`;
        const cachedG = state.gradesByMoveKey?.[mvKey] || null;

        const evalWhite = afterSnap?.evalWhite !== null && afterSnap?.evalWhite !== undefined ? parseFloat(afterSnap.evalWhite) : null;
        const mate = afterSnap?.isCheckmate ? (afterSnap.side === "w" ? -999 : 999) : (afterSnap?.mate ?? null);
        const winPctW = afterSnap ? evalToWinPct(evalWhite, mate, "w") : null;

        const safeThinkMs = (typeof thinkMs === "number" && Number.isFinite(thinkMs) && thinkMs >= 0 && thinkMs <= 600000)
            ? Math.round(thinkMs)
            : null;
        rec.moves.push({
            ply,
            moveNum,
            side,
            uci: mvInfo.uci,
            san,
            prevFen,
            fen: currFen,
            thinkMs: (rec.moves.length === 0 && safeThinkMs !== null && safeThinkMs > 30000) ? null : safeThinkMs,
            clockWMs: clocks?.wMs ?? null,
            clockBMs: clocks?.bMs ?? null,
            evalWhite,
            mate,
            winPctW,
            bestMove: beforeSnap?.bestMove || null,
            gap12Win: beforeSnap?.gap12Win || 0,
            grade: cachedG ? {
                code: cachedG.meta.code,
                label: cachedG.meta.label,
                symbol: cachedG.meta.symbol,
                color: cachedG.meta.color,
                winLoss: cachedG.rawWinLoss,
                depth: cachedG.depth
            } : null,
            telemetryTag: telemetryTag || ""
        });

        this.recomputeAnalytics(rec);
        this.scheduleSave(rec);
    },

    syncSnapshot(fen, snap) {
        if (!settings.saveGameHistory || !snap) return;
        const applyToRec = (rec) => {
            if (!rec || !Array.isArray(rec.moves)) return false;
            let changed = false;
            for (const mv of rec.moves) {
                if (mv.prevFen === fen && snap.bestMove && mv.bestMove !== snap.bestMove) {
                    mv.bestMove = snap.bestMove;
                    mv.gap12Win = snap.gap12Win || mv.gap12Win || 0;
                    changed = true;
                }
                if (mv.fen === fen) {
                    const ev = snap.evalWhite !== null && snap.evalWhite !== undefined ? parseFloat(snap.evalWhite) : null;
                    const mt = snap.isCheckmate ? (snap.side === "w" ? -999 : 999) : (snap.mate ?? null);
                    mv.evalWhite = ev;
                    mv.mate = mt;
                    mv.winPctW = evalToWinPct(ev, mt, "w");
                    changed = true;
                }
            }
            if (changed) {
                this.recomputeAnalytics(rec);
                this.scheduleSave(rec);
            }
            return changed;
        };
        applyToRec(state.activeGameRecord);
    },

    syncGrade(prevFen, currFen, uci, gradeObj, beforeSnap, afterSnap) {
        if (!settings.saveGameHistory) return;
        const rec = state.activeGameRecord;
        if (!rec || !Array.isArray(rec.moves) || !gradeObj) return;
        const mv = rec.moves.find(m => m.prevFen === prevFen && m.fen === currFen && m.uci === uci);
        if (!mv) return;
        mv.grade = {
            code: gradeObj.meta.code,
            label: gradeObj.meta.label,
            symbol: gradeObj.meta.symbol,
            color: gradeObj.meta.color,
            winLoss: gradeObj.rawWinLoss,
            depth: gradeObj.depth
        };
        if (beforeSnap?.bestMove) {
            mv.bestMove = beforeSnap.bestMove;
            mv.gap12Win = beforeSnap.gap12Win || 0;
        }
        if (Array.isArray(beforeSnap?.pv) && beforeSnap.pv.length) mv.bestPv = beforeSnap.pv.slice(0, 6);
        if (afterSnap) {
            mv.evalWhite = afterSnap.evalWhite !== null && afterSnap.evalWhite !== undefined ? parseFloat(afterSnap.evalWhite) : null;
            mv.mate = afterSnap.isCheckmate ? (afterSnap.side === "w" ? -999 : 999) : (afterSnap.mate ?? null);
            mv.winPctW = evalToWinPct(mv.evalWhite, mv.mate, "w");
            if (Array.isArray(afterSnap.pv) && afterSnap.pv.length) mv.afterPv = afterSnap.pv.slice(0, 6);
        }
        this.recomputeAnalytics(rec);
        this.scheduleSave(rec);
    },

    extractOutcome(game, lastFen) {
        let result = "*", termination = "";
        if (isCgSite()) {
            const resEl = document.querySelector(".result-wrap p.result, .result-wrap .result");
            const stEl = document.querySelector(".result-wrap p.status, .game__meta .status, section.status");
            const rTxt = resEl ? resEl.textContent.trim() : "";
            if (rTxt.includes("1-0")) result = "1-0";
            else if (rTxt.includes("0-1")) result = "0-1";
            else if (rTxt.includes("1/2") || rTxt.includes("½")) result = "1/2-1/2";
            if (stEl) termination = stEl.textContent.replace(/\s+/g, " ").trim();
        } else {
            try {
                const gr = game?.getResult?.();
                if (gr) {
                    const s = JSON.stringify(gr).toLowerCase();
                    if (s.includes("1-0")) result = "1-0";
                    else if (s.includes("0-1")) result = "0-1";
                    else if (s.includes("1/2") || s.includes("draw")) result = "1/2-1/2";
                }
            } catch (_) {}
            const titleEl = document.querySelector('.game-over-modal-title-component, .game-over-header-component, .game-result-component, .daily-game-footer-game-over, [data-component="GameResultHeader"], [data-component="GameResultSummary"], [data-component="GameNotationTableResult"]');
            const subEl = document.querySelector(".game-over-modal-subtitle-text, .game-over-modal-subtitle-component");
            if (titleEl) {
                const txt = titleEl.textContent.replace(/\s+/g, " ").trim();
                const subTxt = subEl ? subEl.textContent.replace(/\s+/g, " ").trim() : "";
                termination = subTxt ? `${txt} ${subTxt}` : txt;
                const low = txt.toLowerCase().replace(/[—–]/g, "-");
                if (low.includes("1-0") || low.includes("white won")) result = "1-0";
                else if (low.includes("0-1") || low.includes("black won")) result = "0-1";
                else if (low.includes("1/2") || low.includes("½") || low.includes("draw") || low.includes("stalemate") || low.includes("repetition") || low.includes("insufficient") || /tablas|nulle|remis|empate|ничья|berabere|和棋|引き分け|무승부|تعادل/i.test(low)) result = "1/2-1/2";
                else if (/you won|ganaste|gagn|gewonnen|venceu|побед|выигр|kazand|获胜|勝ち|승리|فزت/i.test(low)) result = (state.playingAs === 2 ? "0-1" : "1-0");
                else if (/you lost|perdiste|perdu|verloren|perdeu|пораж|проигр|kaybett|落败|負け|패배|خسرت/i.test(low) || (low.includes("resigned") && !low.includes("won"))) {
                    const modalTxt = (document.querySelector('.game-over-modal-shell-content, .game-over-modal-content, .game-result-component, [class*="game-over-modal"]')?.textContent || "").toLowerCase();
                    if (modalTxt.includes("white won")) result = "1-0";
                    else if (modalTxt.includes("black won")) result = "0-1";
                    else result = (state.playingAs === 2 ? "1-0" : "0-1");
                }
            }
            if (result === "*") {
                const boardRoot = (state.board?.isConnected && !require("../core/config.js").isCcPartnerBoardEl(state.board)) ? state.board : require("../core/config.js").getMainBoardEl();
                if (boardRoot?.querySelector(".animated-effect.resignwhite")) result = "0-1";
                else if (boardRoot?.querySelector(".animated-effect.resignblack")) result = "1-0";
                else if (lastFen) {
                    const winFx = boardRoot?.querySelector(".animated-effect.winner");
                    const sqM = winFx?.className?.match(/\bsquare-([1-8])([1-8])\b/);
                    const b64 = sqM ? fenToBoard64(lastFen) : null;
                    if (sqM && b64) {
                        const f = parseInt(sqM[1], 10) - 1;
                        const r = 8 - parseInt(sqM[2], 10);
                        const ch = b64[r * 8 + f];
                        if (ch === "K") result = "1-0";
                        else if (ch === "k") result = "0-1";
                    }
                }
            }
        }

        const activeVarOut = detectActiveVariant(game);
        if (result === "*" && lastFen && !activeVarOut?.requiresFairy && !lastFen.includes("[") && !String(lastFen).split(" ")[4]?.includes("+")) {
            try {
                const cm = new ChessMini(lastFen);
                if (cm.genLegalMoves().length === 0) {
                    const kIdx = cm.b.indexOf(cm.turn === "w" ? "K" : "k");
                    const inChk = kIdx >= 0 && isAttackedBy(cm.b, kIdx, cm.turn !== "w");
                    if (inChk) {
                        result = cm.turn === "w" ? "0-1" : "1-0";
                        if (!termination) termination = "Checkmate";
                    } else {
                        result = "1/2-1/2";
                        if (!termination) termination = "Stalemate";
                    }
                }
            } catch (_) {}
        }
        return { result, termination };
    },

    markGameOver(game, lastFen) {
        if (!settings.saveGameHistory) return;
        const rec = state.activeGameRecord;
        if (!rec || rec.moves.length === 0) return;
        const { result, termination } = this.extractOutcome(game, lastFen);
        const nextRes = result !== "*" ? result : rec.result;
        const nextTerm = termination || rec.termination;
        if (rec._finalized && rec.result === nextRes && rec.termination === nextTerm) return;

        rec._finalized = true;
        if (!rec.endedAt) rec.endedAt = Date.now();
        rec.result = nextRes;
        rec.termination = nextTerm;
        const domDelta = this.extractRatingDelta(game, rec);
        if (domDelta !== null) rec.ratingDelta = domDelta;

        if (rec.result === "1-0") rec.userOutcome = (rec.playingAs === "w" ? "win" : "loss");
        else if (rec.result === "0-1") rec.userOutcome = (rec.playingAs === "b" ? "win" : "loss");
        else if (rec.result === "1/2-1/2") rec.userOutcome = "draw";
        else rec.userOutcome = "unfinished";

        this.recomputeAnalytics(rec);
        this.saveRecord(rec);
    },

    evalToCpCapped(evalWhite, mate) {
        if (mate !== null && mate !== undefined && mate !== 0) {
            return mate > 0 ? 1000 : -1000;
        }
        if (evalWhite !== null && evalWhite !== undefined && !Number.isNaN(parseFloat(evalWhite))) {
            return Math.max(-1000, Math.min(1000, Math.round(parseFloat(evalWhite) * 100)));
        }
        return null;
    },

    recomputeAnalytics(rec) {
        if (!rec || !Array.isArray(rec.moves)) return;
        const tally = resetGradeTally();
        let wCpLossSum = 0, wCpCount = 0, bCpLossSum = 0, bCpCount = 0;
        let wThinkSum = 0, wThinkCnt = 0, wMaxThink = 0;
        let bThinkSum = 0, bThinkCnt = 0, bMaxThink = 0;

        for (let i = 0; i < rec.moves.length; i++) {
            const mv = rec.moves[i];
            const isW = mv.side !== "b";
            if (typeof mv.thinkMs === "number") {
                if (isW) { wThinkSum += mv.thinkMs; wThinkCnt++; wMaxThink = Math.max(wMaxThink, mv.thinkMs); }
                else { bThinkSum += mv.thinkMs; bThinkCnt++; bMaxThink = Math.max(bMaxThink, mv.thinkMs); }
            }
            if (mv.grade?.code) {
                const bucket = tally[isW ? "w" : "b"];
                if (bucket) {
                    if (bucket[mv.grade.code] === undefined) bucket[mv.grade.code] = 0;
                    bucket[mv.grade.code]++;
                    const effLoss = (mv.grade.code === "book" || mv.grade.code === "theoryPlus") ? 0 : Math.max(0, mv.grade.winLoss || 0);
                    const acc = Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * effLoss) - 3.1669));
                    bucket.accSum += acc;
                    bucket.moves++;
                }
            }
            const cpAfterW = this.evalToCpCapped(mv.evalWhite, mv.mate);
            if (cpAfterW !== null) {
                let cpBeforeW = 20;
                if (i > 0) {
                    const prevCp = this.evalToCpCapped(rec.moves[i - 1].evalWhite, rec.moves[i - 1].mate);
                    if (prevCp !== null) cpBeforeW = prevCp;
                }
                const loss = (mv.grade?.code === "book" || mv.grade?.code === "theoryPlus")
                    ? 0
                    : Math.max(0, isW ? (cpBeforeW - cpAfterW) : (cpAfterW - cpBeforeW));
                if (isW) { wCpLossSum += loss; wCpCount++; }
                else { bCpLossSum += loss; bCpCount++; }
            }
        }

        rec.analytics = {
            wAcc: tally.w.moves ? Number((tally.w.accSum / tally.w.moves).toFixed(1)) : null,
            bAcc: tally.b.moves ? Number((tally.b.accSum / tally.b.moves).toFixed(1)) : null,
            wAcpl: wCpCount ? Math.round(wCpLossSum / wCpCount) : null,
            bAcpl: bCpCount ? Math.round(bCpLossSum / bCpCount) : null,
            tally,
            avgThinkW: wThinkCnt ? Math.round(wThinkSum / wThinkCnt) : null,
            avgThinkB: bThinkCnt ? Math.round(bThinkSum / bThinkCnt) : null,
            maxThinkW: wThinkCnt ? wMaxThink : null,
            maxThinkB: bThinkCnt ? bMaxThink : null
        };
        if (rec._finalized) rec.pgn = this.buildPgn(rec);
    },

    buildPgn(rec) {
        if (!rec) return "";
        const dt = new Date(rec.startedAt || Date.now());
        const dStr = `${dt.getFullYear()}.${String(dt.getMonth() + 1).padStart(2, "0")}.${String(dt.getDate()).padStart(2, "0")}`;
        const headers = [
            `[Site "${rec.site || "?"}"]`,
            `[Date "${dStr}"]`,
            `[White "${rec.whiteName || "White"}"]`,
            `[Black "${rec.blackName || "Black"}"]`,
            `[Result "${rec.result || "*"}"]`
        ];
        if (rec.whiteElo) headers.push(`[WhiteElo "${rec.whiteElo}"]`);
        if (rec.blackElo) headers.push(`[BlackElo "${rec.blackElo}"]`);
        if (rec.timeControl) headers.push(`[TimeControl "${rec.timeControl}"]`);
        if (rec.opening) headers.push(`[Opening "${rec.opening}"]`);
        if (rec.startFen && !rec.startFen.startsWith("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR")) {
            headers.push(`[FEN "${rec.startFen}"]`);
        }
        const tokens = [];
        for (let i = 0; i < rec.moves.length; i++) {
            const mv = rec.moves[i];
            if (mv.side === "w") tokens.push(`${mv.moveNum}. ${mv.san || mv.uci}`);
            else if (i === 0) tokens.push(`${mv.moveNum}... ${mv.san || mv.uci}`);
            else tokens.push(mv.san || mv.uci);
        }
        tokens.push(rec.result || "*");
        return headers.join("\n") + "\n\n" + tokens.join(" ");
    },

    fmtMs(ms) {
        if (typeof ms !== "number" || !Number.isFinite(ms)) return "--";
        const c = Math.max(0, ms);
        if (c < 1000) return `${Math.round(c)}ms`;
        if (c < 60000) return `${(c / 1000).toFixed(1)}s`;
        const m = Math.floor(c / 60000);
        const s = Math.round((c % 60000) / 1000);
        return `${m}m ${s}s`;
    },

    fmtDate(ts) {
        try {
            const d = new Date(ts || Date.now());
            return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
        } catch (_) {
            return "";
        }
    },

    openHistoryModal() {
        if (!state.ui.historyModalOv) return;
        openModalOv(state.ui.historyModalOv);
        if (settings.saveGameHistory && state.activeGameRecord && state.activeGameRecord.moves.length > 0) {
            this.saveRecord(state.activeGameRecord);
        }
        this.loadAll(() => this.renderHistoryList());
    },

    renderHistoryList() {
        const sh = state.shadow;
        if (!sh) return;
        const listEl = sh.getElementById("ghList");
        const statsEl = sh.getElementById("ghSummary");
        if (!listEl) return;

        const q = (this._filterQuery || "").trim().toLowerCase();
        const outF = this._filterOutcome || "all";
        const siteF = this._filterSite || "all";

        const all = this._cachedList || [];
        const filtered = all.filter(g => {
            if (outF !== "all" && g.userOutcome !== outF) return false;
            if (siteF === "lichess" && !(g.site || "").includes("lichess")) return false;
            if (siteF === "chesscom" && !(g.site || "").includes("chess.com")) return false;
            if (q) {
                const hay = `${g.whiteName} ${g.blackName} ${g.opening} ${g.site} ${g.termination} ${g.result} ${g.engineSummary}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        this.refreshSessionUI();
        if (statsEl) {
            const wins = all.filter(g => g.userOutcome === "win").length;
            const losses = all.filter(g => g.userOutcome === "loss").length;
            const draws = all.filter(g => g.userOutcome === "draw").length;
            statsEl.textContent = `${filtered.length} / ${all.length} ${t("ghGames")} · ${wins}W ${losses}L ${draws}D`;
        }

        if (!filtered.length) {
            listEl.innerHTML = `<div style="padding:28px 14px; text-align:center; color:var(--bot-t-sec); font-size:12px;">${all.length ? t("ghNoMatch") : t("ghEmpty")}</div>`;
            return;
        }

        listEl.innerHTML = filtered.map(g => {
            const outBadge = g.userOutcome === "win"
                ? { txt: t("ghWinBadge"), bg: "rgba(46,160,67,0.2)", col: "#3fb950", bd: "rgba(63,185,80,0.4)" }
                : (g.userOutcome === "loss"
                    ? { txt: t("ghLossBadge"), bg: "rgba(248,81,73,0.18)", col: "#f85149", bd: "rgba(248,81,73,0.4)" }
                    : (g.userOutcome === "draw"
                        ? { txt: t("ghDrawBadge"), bg: "rgba(139,148,158,0.2)", col: "#c9d1d9", bd: "rgba(139,148,158,0.4)" }
                        : { txt: g.result === "*" ? t("ghLiveBadge") : g.result, bg: "rgba(88,166,255,0.18)", col: "#58a6ff", bd: "rgba(88,166,255,0.4)" }));
            const isW = g.playingAs !== "b";
            const wEloStr = g.whiteElo ? ` (${g.whiteElo})` : "";
            const bEloStr = g.blackElo ? ` (${g.blackElo})` : "";
            const wTitleStr = g.whiteTitle ? `<span class="gh-title-tag">${escapeHtml(g.whiteTitle)}</span> ` : "";
            const bTitleStr = g.blackTitle ? `<span class="gh-title-tag">${escapeHtml(g.blackTitle)}</span> ` : "";
            const accStr = (g.analytics?.wAcc != null || g.analytics?.bAcc != null)
                ? `${t("ghAccShort")} W:${g.analytics?.wAcc ?? "--"}% · B:${g.analytics?.bAcc ?? "--"}%`
                : t("ghUngraded");
            const siteShort = (g.site || "").includes("lichess") ? "Lichess" : ((g.site || "").includes("worldchess") ? "World Chess" : ((g.site || "").includes("chess.com") ? "Chess.com" : (g.site || "Web")));
            const mvCount = Math.ceil((g.moves?.length || 0) / 2);
            const isVarG = Boolean(g.isVariant || (g.startFen && (g.startFen.includes("[") || String(g.startFen).split(" ")[4]?.includes("+"))));
            const varBadge = isVarG ? `<span>·</span><span style="color:#d29922; font-weight:600;">${escapeHtml(g.variantLabel || g.variant || "Variant")}</span>` : "";

            const safeId = escapeHtml(g.id || "");
            return `
                <div class="gh-card" data-ghid="${safeId}">
                    <div class="gh-card-main">
                        <div class="gh-card-top">
                            <span class="gh-outcome" style="background:${outBadge.bg}; color:${outBadge.col}; border:1px solid ${outBadge.bd};">${outBadge.txt}</span>
                            <span class="gh-color-dot" title="${escapeHtml(t("ghPlayedAs"))} ${isW ? t("white") : t("black")}" style="background:${isW ? "#ffffff" : "#1f2328"}; border:1.5px solid ${isW ? "#8b949e" : "#6e7681"};"></span>
                            <span class="gh-players">${wTitleStr}${escapeHtml(g.whiteName || t("white"))}${wEloStr} <span style="color:var(--bot-t-sec); font-weight:400;">vs</span> ${bTitleStr}${escapeHtml(g.blackName || t("black"))}${bEloStr}</span>
                        </div>
                        <div class="gh-card-meta">
                            <span>${escapeHtml(siteShort)}</span>
                            ${varBadge}
                            <span>·</span>
                            <span>${this.fmtDate(g.startedAt)}</span>
                            ${g.timeControl ? `<span>·</span><span>${escapeHtml(g.timeControl)}</span>` : ""}
                            <span>·</span>
                            <span>${mvCount} ${t("ghMoves")}</span>
                            <span>·</span>
                            <span style="color:#58a6ff;">${accStr}</span>
                        </div>
                        ${(g.opening || g.termination) ? `<div class="gh-card-sub">${escapeHtml([g.opening, g.termination].filter(Boolean).join(" · "))}</div>` : ""}
                    </div>
                    <div class="gh-card-actions">
                        <button type="button" class="gh-open-btn" data-open="${safeId}">${t("ghWatch")}</button>
                        <button type="button" class="gh-del-btn" data-del="${safeId}">×</button>
                    </div>
                </div>
            `;
        }).join("");

        listEl.querySelectorAll("[data-open]").forEach(btn => {
            btn.onclick = (e) => {
                e.stopPropagation();
                const g = this._cachedList.find(x => x.id === btn.dataset.open);
                if (g) this.openReplay(g);
            };
        });
        listEl.querySelectorAll(".gh-card").forEach(card => {
            card.onclick = () => {
                const g = this._cachedList.find(x => x.id === card.dataset.ghid);
                if (g) this.openReplay(g);
            };
        });
        listEl.querySelectorAll("[data-del]").forEach(btn => {
            btn.onclick = (e) => {
                e.stopPropagation();
                this.deleteGame(btn.dataset.del, () => this.renderHistoryList());
            };
        });
    },

    fmtReplayClock(ms) {
        if (typeof ms !== "number" || Number.isNaN(ms)) return "--:--";
        const clamped = Math.max(0, ms);
        if (clamped < 10000) {
            const secs = (clamped / 1000).toFixed(1);
            return `0:${secs.padStart(4, "0")}`;
        }
        const totalSec = Math.floor(clamped / 1000);
        const m = Math.floor(totalSec / 60);
        const s = totalSec % 60;
        return `${m}:${String(s).padStart(2, "0")}`;
    },

    getSpeedConfig(spd) {
        switch (spd) {
            case "real-0.5": return { isFixed: false, mult: 0.5 };
            case "real-2":   return { isFixed: false, mult: 2 };
            case "real-4":   return { isFixed: false, mult: 4 };
            case "real-8":   return { isFixed: false, mult: 8 };
            case "fixed-1":  return { isFixed: true, fixedMs: 900, mult: 1 };
            case "real":
            default:         return { isFixed: false, mult: 1 };
        }
    },

    getClocksAtPly(g, ply) {
        if (!g || !Array.isArray(g.moves)) return { wMs: null, bMs: null };
        const m0 = g.moves[0];
        const m1 = g.moves[1];
        const baseW = g.initialClockWMs ?? (m0?.clockWMs != null && m0?.thinkMs != null ? m0.clockWMs + m0.thinkMs : (m0?.clockWMs ?? null));
        const baseB = g.initialClockBMs ?? (m1?.clockBMs != null && m1?.thinkMs != null ? m1.clockBMs + m1.thinkMs : (m0?.clockBMs ?? m1?.clockBMs ?? null));
        if (ply <= 0) return { wMs: baseW, bMs: baseB };
        let wMs = baseW, bMs = baseB;
        for (let i = 0; i < Math.min(ply, g.moves.length); i++) {
            if (typeof g.moves[i].clockWMs === "number") wMs = g.moves[i].clockWMs;
            if (typeof g.moves[i].clockBMs === "number") bMs = g.moves[i].clockBMs;
        }
        return { wMs, bMs };
    },

    openReplay(gameObj, autoPlay = true) {
        if (!gameObj || !state.ui.replayModalOv) return;
        this.stopReplay();
        this.stopReplayGrading();
        state.replayGame = JSON.parse(JSON.stringify(gameObj));
        state.replayPly = 0;
        state.replayFlipped = (state.replayGame.playingAs === "b");
        state.replayTab = "moves";
        if (!state.replaySpeed || !["real", "real-0.5", "real-2", "real-4", "real-8", "fixed-1"].includes(state.replaySpeed)) {
            state.replaySpeed = "real";
        }
        openModalOv(state.ui.replayModalOv);
        this.renderReplay();
        if (autoPlay && state.replayGame.moves?.length > 0) {
            this.togglePlay();
        }
    },

    closeReplay(instant = false) {
        this.stopReplay();
        this.stopReplayGrading();
        if (instant) {
            hideModalOvImmediate(state.ui.replayModalOv);
            state.replayGame = null;
            return;
        }
        closeModalOv(state.ui.replayModalOv, () => { state.replayGame = null; });
    },

    stopReplay() {
        state.replayPlaying = false;
        if (state._replayTimer) {
            clearTimeout(state._replayTimer);
            state._replayTimer = null;
        }
        if (state._replayTickTimer) {
            clearInterval(state._replayTickTimer);
            state._replayTickTimer = null;
        }
        state._replayFrameStartAt = 0;
        state._replayFrameDurMs = 0;
        state._replayFrameGameMs = 0;
        const btn = state.shadow?.getElementById("rpPlayBtn");
        if (btn) btn.innerHTML = MUSIC_ICONS.play;
        if (state.replayGame) this.renderReplay();
    },

    togglePlay() {
        const g = state.replayGame;
        if (!g || !g.moves?.length) return;
        if (state.replayPlaying) {
            this.stopReplay();
            return;
        }
        if (state.replayPly >= g.moves.length) {
            state.replayPly = 0;
            this.renderReplay();
        }
        state.replayPlaying = true;
        const btn = state.shadow?.getElementById("rpPlayBtn");
        if (btn) btn.innerHTML = MUSIC_ICONS.pause;
        this.scheduleNextMovieFrame();
    },

    scheduleNextMovieFrame() {
        if (!state.replayPlaying || !state.replayGame) return;
        const g = state.replayGame;
        if (state.replayPly >= g.moves.length) {
            this.stopReplay();
            return;
        }
        if (state._replayTimer) { clearTimeout(state._replayTimer); state._replayTimer = null; }
        if (state._replayTickTimer) { clearInterval(state._replayTickTimer); state._replayTickTimer = null; }

        const nextMv = g.moves[state.replayPly];
        const sc = this.getSpeedConfig(state.replaySpeed || "real");
        const gameMs = (typeof nextMv?.thinkMs === "number" && nextMv.thinkMs > 0) ? nextMv.thinkMs : 850;
        const wallDur = sc.isFixed ? sc.fixedMs : Math.max(70, Math.round(gameMs / sc.mult));
        const { wMs, bMs } = this.getClocksAtPly(g, state.replayPly);

        state._replayFrameStartAt = performance.now();
        state._replayFrameDurMs = wallDur;
        state._replayFrameGameMs = gameMs;
        state._replayStartWMs = wMs;
        state._replayStartBMs = bMs;

        this.renderLiveMovieTick(0);
        state._replayTickTimer = setInterval(() => {
            if (!state.replayPlaying || !state.replayGame) {
                clearInterval(state._replayTickTimer);
                state._replayTickTimer = null;
                return;
            }
            const elapsed = performance.now() - (state._replayFrameStartAt || 0);
            const dur = Math.max(1, state._replayFrameDurMs || 1);
            if (elapsed >= dur) {
                clearInterval(state._replayTickTimer);
                state._replayTickTimer = null;
                if (state.replayPly < g.moves.length) {
                    state.replayPly++;
                    this.renderReplay();
                    if (state.replayPly < g.moves.length) this.scheduleNextMovieFrame();
                    else this.stopReplay();
                } else {
                    this.stopReplay();
                }
            } else {
                this.renderLiveMovieTick(Math.max(0, Math.min(1, elapsed / dur)));
            }
        }, 50);
    },

    renderLiveMovieTick(frac) {
        const sh = state.shadow;
        const g = state.replayGame;
        if (!sh || !g || !state.replayPlaying) return;
        const nextMv = g.moves[state.replayPly];
        if (!nextMv) return;

        const activeSide = nextMv.side === "b" ? "b" : "w";
        const flipped = Boolean(state.replayFlipped);
        const simElapsedGameMs = frac * (state._replayFrameGameMs || 0);

        let liveW = state._replayStartWMs;
        let liveB = state._replayStartBMs;
        if (activeSide === "w" && typeof liveW === "number") liveW = Math.max(0, liveW - simElapsedGameMs);
        if (activeSide === "b" && typeof liveB === "number") liveB = Math.max(0, liveB - simElapsedGameMs);

        const topIsW = flipped;
        const topClkEl = sh.getElementById("rpClockTop");
        const botClkEl = sh.getElementById("rpClockBot");
        if (topClkEl) {
            const v = topIsW ? liveW : liveB;
            topClkEl.textContent = typeof v === "number" ? this.fmtReplayClock(v) : "--:--";
            topClkEl.classList.toggle("active-turn", (topIsW && activeSide === "w") || (!topIsW && activeSide === "b"));
        }
        if (botClkEl) {
            const v = topIsW ? liveB : liveW;
            botClkEl.textContent = typeof v === "number" ? this.fmtReplayClock(v) : "--:--";
            botClkEl.classList.toggle("active-turn", (!topIsW && activeSide === "w") || (topIsW && activeSide === "b"));
        }

        const progFill = sh.getElementById("rpLiveProgFill");
        const progTxt = sh.getElementById("rpLiveThinkTxt");
        if (progFill) progFill.style.width = `${(frac * 100).toFixed(1)}%`;
        if (progTxt) {
            const who = activeSide === "w" ? t("white") : t("black");
            const totStr = typeof nextMv.thinkMs === "number" ? this.fmtMs(nextMv.thinkMs) : "--";
            progTxt.textContent = `${who} ${t("rpThinkingDots")} ${this.fmtMs(simElapsedGameMs)} / ${totStr}`;
        }
    },

    goToPly(ply) {
        const g = state.replayGame;
        if (!g) return;
        const clamped = Math.max(0, Math.min(g.moves.length, parseInt(ply, 10) || 0));
        state.replayPly = clamped;
        this.renderReplay();
        if (state.replayPlaying) {
            if (clamped >= g.moves.length) this.stopReplay();
            else this.scheduleNextMovieFrame();
        }
    },

    handleReplayKey(e) {
        if (!state.replayGame) return false;
        if (e.key === "Escape") {
            e.preventDefault(); e.stopPropagation();
            if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
            this.closeReplay();
            return true;
        }
        if (e.key === "ArrowLeft") {
            e.preventDefault(); e.stopPropagation();
            if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
            this.stopReplay();
            this.goToPly(state.replayPly - 1);
            return true;
        }
        if (e.key === "ArrowRight") {
            e.preventDefault(); e.stopPropagation();
            if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
            this.stopReplay();
            this.goToPly(state.replayPly + 1);
            return true;
        }
        if (e.key === "Home") {
            e.preventDefault(); e.stopPropagation();
            this.stopReplay();
            this.goToPly(0);
            return true;
        }
        if (e.key === "End") {
            e.preventDefault(); e.stopPropagation();
            this.stopReplay();
            this.goToPly(state.replayGame.moves.length);
            return true;
        }
        if (e.key === " ") {
            e.preventDefault(); e.stopPropagation();
            if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
            this.togglePlay();
            return true;
        }
        if (e.key === "f" || e.key === "F") {
            e.preventDefault(); e.stopPropagation();
            state.replayFlipped = !state.replayFlipped;
            this.renderReplay();
            return true;
        }
        return false;
    },

    startReplayGrading() {
        const g = state.replayGame;
        if (!g || !g.moves?.length) return;
        if (g.isVariant || (g.startFen && (g.startFen.includes("[") || String(g.startFen).split(" ")[4]?.includes("+")))) return;
        if (state._replayGradingActive) {
            this.stopReplayGrading();
            this.renderReplay();
            return;
        }
        require("../chess/openings-book.js").OpeningBook.ensureLoaded();
        const needed = [];
        for (let i = 0; i < g.moves.length; i++) {
            const mv = g.moves[i];
            if (!mv.grade || (mv.evalWhite == null && mv.mate == null) || !mv.bestMove) {
                needed.push(i);
            }
        }
        if (!needed.length) return;
        this._replayGradQueue = needed;
        this._replayGradTotal = needed.length;
        this._replayGradDone = 0;
        this._replayGradGen = (this._replayGradGen || 0) + 1;
        state._replayGradeLoopBusy = false;
        state._replayGradingActive = true;
        initGraderEngine();
        pumpGraderQueue();
        this.renderReplay();
    },

    stopReplayGrading() {
        state._replayGradingActive = false;
        state._replayGradeLoopBusy = false;
        this._replayGradGen = (this._replayGradGen || 0) + 1;
        this._replayGradQueue = [];
        this._replayGradTotal = 0;
        this._replayGradDone = 0;
        if (state._replayGraderJob) {
            state._replayGraderJob = null;
            if (state.graderSearching && state.graderEngine && !state.graderStopSent) {
                state.graderStopSent = true;
                try { state.graderEngine.postMessage("stop"); } catch (_) {}
            }
        }
    },

    pumpReplayGrade() {
        if (!state._replayGradingActive || state._replayGradeLoopBusy || !state.replayGame || !state.graderEngine || !state.graderReady || state.graderSearching) return;
        if (!this._replayGradQueue.length) {
            this.stopReplayGrading();
            this.renderReplay();
            return;
        }
        const g = state.replayGame;
        const idx = this._replayGradQueue[0];
        const mv = g.moves[idx];
        if (!mv) {
            this._replayGradQueue.shift();
            this.pumpReplayGrade();
            return;
        }
        const myGen = this._replayGradGen || 0;
        state._replayGradeLoopBusy = true;

        const evalFenWithGrader = (fenStr) => new Promise((resolve) => {
            if (state.gradeSnapshots?.[fenStr]) {
                resolve(state.gradeSnapshots[fenStr]);
                return;
            }
            const side = (fenStr.split(" ")[1] || "w");
            const targetD = Math.min(16, getTargetGradeDepth());
            let settled = false;
            const finish = (val) => {
                if (settled) return;
                settled = true;
                clearTimeout(tid);
                resolve(val);
            };
            const job = {
                fen: fenStr,
                mpv: {},
                resolve: ({ mpv, bm }) => {
                    const p1 = mpv?.[1];
                    let snap = null;
                    if (!bm && !p1) {
                        const b64 = fenToBoard64(fenStr);
                        const kIdx = b64 ? b64.indexOf(side === "w" ? "K" : "k") : -1;
                        const inChk = kIdx >= 0 && isAttackedBy(b64, kIdx, side !== "w");
                        snap = {
                            fen: fenStr, side, bestMove: null,
                            winMover: inChk ? 0.0 : 50.0,
                            evalWhite: inChk ? (side === "w" ? "-999.00" : "999.00") : "0.00",
                            mate: inChk ? (side === "w" ? -999 : 999) : null,
                            isCheckmate: inChk, hasAltMove: false, gap12Win: 0, depth: targetD
                        };
                    } else if (p1) {
                        const evW = p1.type === "mate" ? null : (p1.whiteVal / 100).toFixed(2);
                        const mt = p1.type === "mate" ? p1.whiteVal : null;
                        snap = {
                            fen: fenStr, side,
                            bestMove: p1.move || bm || null,
                            pv: p1.pv || (bm ? [bm] : []),
                            winMover: evalToWinPct(evW, mt, side),
                            evalWhite: evW, mate: mt,
                            gap12Win: computeGap12WinPct(mpv, side),
                            isCheckmate: false,
                            hasAltMove: Boolean(mpv[2]?.move),
                            depth: p1.depth
                        };
                    }
                    if (snap) {
                        if (!state.gradeSnapshots) state.gradeSnapshots = {};
                        state.gradeSnapshots[fenStr] = snap;
                        const snapKeys = Object.keys(state.gradeSnapshots);
                        if (snapKeys.length > 120) {
                            const victim = snapKeys.find(k => k !== state.lastSeenFEN && k !== fenStr) || snapKeys[0];
                            delete state.gradeSnapshots[victim];
                        }
                    }
                    finish(snap);
                }
            };
            const tid = setTimeout(() => {
                if (state._replayGraderJob === job) {
                    state._replayGraderJob = null;
                    state.graderSearching = false;
                    try { state.graderEngine?.postMessage("stop"); } catch (_) {}
                }
                finish(null);
            }, 25000);
            state.graderSearching = true;
            state._replayGraderJob = job;
            try {
                state.graderEngine.postMessage(`position fen ${fenStr}`);
                state.graderEngine.postMessage(`go depth ${targetD}`);
            } catch (_) {
                if (state._replayGraderJob === job) {
                    state._replayGraderJob = null;
                    state.graderSearching = false;
                }
                finish(null);
            }
        });

        (async () => {
            try {
                const prevSnap = await evalFenWithGrader(mv.prevFen);
                if (!state._replayGradingActive || state.replayGame !== g || (this._replayGradGen || 0) !== myGen) return;
                const currSnap = await evalFenWithGrader(mv.fen);
                if (!state._replayGradingActive || state.replayGame !== g || (this._replayGradGen || 0) !== myGen) return;

                this._replayGradQueue.shift();
                this._replayGradDone++;
                if (prevSnap && currSnap) {
                    if (idx > 0 && g.moves[idx - 1]?.grade?.winLoss >= 10.0) prevSnap.wasOppBlunder = true;
                    const res = classifyMoveGrade(mv.prevFen, mv.fen, mv.uci, prevSnap, currSnap, false);
                    mv.bestMove = prevSnap.bestMove || mv.bestMove;
                    mv.gap12Win = prevSnap.gap12Win || 0;
                    if (Array.isArray(prevSnap.pv) && prevSnap.pv.length) mv.bestPv = prevSnap.pv.slice(0, 6);
                    if (Array.isArray(currSnap.pv) && currSnap.pv.length) mv.afterPv = currSnap.pv.slice(0, 6);
                    mv.evalWhite = currSnap.evalWhite !== null && currSnap.evalWhite !== undefined ? parseFloat(currSnap.evalWhite) : null;
                    mv.mate = currSnap.isCheckmate ? (currSnap.side === "w" ? -999 : 999) : (currSnap.mate ?? null);
                    mv.winPctW = evalToWinPct(mv.evalWhite, mv.mate, "w");
                    mv.grade = {
                        code: res.meta.code,
                        label: res.meta.label,
                        symbol: res.meta.symbol,
                        color: res.meta.color,
                        winLoss: res.winLoss,
                        depth: Math.min(prevSnap.depth || 15, currSnap.depth || 15)
                    };
                    this.recomputeAnalytics(g);
                    this.saveRecord(g, true);
                    if (state.activeGameRecord && state.activeGameRecord.id === g.id) {
                        state.activeGameRecord = JSON.parse(JSON.stringify(g));
                    }
                }
                if (!this._replayGradQueue.length) {
                    this.stopReplayGrading();
                    this.renderHistoryList();
                }
                this.renderReplay();
            } finally {
                if ((this._replayGradGen || 0) === myGen) {
                    state._replayGradeLoopBusy = false;
                    if (state._replayGradingActive) setTimeout(() => this.pumpReplayGrade(), 20);
                }
            }
        })();
    },

    renderReplay() {
        const sh = state.shadow;
        const g = state.replayGame;
        if (!sh || !g) return;
        const q = (id) => sh.getElementById(id);
        const ply = Math.max(0, Math.min(g.moves.length, state.replayPly || 0));
        const curMv = ply > 0 ? g.moves[ply - 1] : null;
        const curFen = curMv ? curMv.fen : (g.startFen || "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
        const flipped = Boolean(state.replayFlipped);

        // Header title
        const titleEl = q("rpHeaderTitle");
        if (titleEl) {
            const wE = g.whiteElo ? ` (${g.whiteElo})` : "";
            const bE = g.blackElo ? ` (${g.blackElo})` : "";
            titleEl.textContent = `${g.whiteName || "White"}${wE} vs ${g.blackName || "Black"}${bE}`;
        }
        const subEl = q("rpHeaderSub");
        if (subEl) {
            const siteShort = (g.site || "").includes("lichess") ? "Lichess" : ((g.site || "").includes("worldchess") ? "World Chess" : ((g.site || "").includes("chess.com") ? "Chess.com" : g.site));
            subEl.textContent = [siteShort, this.fmtDate(g.startedAt), g.timeControl, g.result].filter(Boolean).join(" · ");
        }

        // Player bars (top / bottom)
        const clksAt = this.getClocksAtPly(g, ply);
        const nextSide = (state.replayPlaying && g.moves[ply]) ? g.moves[ply].side : null;
        const wBar = { name: g.whiteName || "White", elo: g.whiteElo, title: g.whiteTitle, acc: g.analytics?.wAcc, clk: clksAt.wMs, isW: true, clkId: flipped ? "rpClockTop" : "rpClockBot", active: nextSide === "w" };
        const bBar = { name: g.blackName || "Black", elo: g.blackElo, title: g.blackTitle, acc: g.analytics?.bAcc, clk: clksAt.bMs, isW: false, clkId: flipped ? "rpClockBot" : "rpClockTop", active: nextSide === "b" };
        const topP = flipped ? wBar : bBar;
        const botP = flipped ? bBar : wBar;
        const renderBar = (el, p) => {
            if (!el) return;
            const clkTxt = typeof p.clk === "number" ? this.fmtReplayClock(p.clk) : "--:--";
            const accTxt = p.acc != null ? `${p.acc}%` : "";
            const tTxt = p.title ? `<span class="gh-title-tag">${escapeHtml(p.title)}</span>` : "";
            el.innerHTML = `
                <div style="display:flex; align-items:center; gap:6px; min-width:0;">
                    <span class="gh-color-dot" style="background:${p.isW ? "#ffffff" : "#1f2328"}; border:1.5px solid ${p.isW ? "#8b949e" : "#6e7681"};"></span>
                    ${tTxt}
                    <span style="font-weight:700; font-size:12px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(p.name)}</span>
                    ${p.elo ? `<span style="font-size:11px; color:var(--bot-t-sec); font-family:monospace;">(${p.elo})</span>` : ""}
                    ${accTxt ? `<span class="rp-acc-pill">${accTxt}</span>` : ""}
                </div>
                <span id="${p.clkId}" class="rp-clock ${p.active ? "active-turn" : ""}">${clkTxt}</span>
            `;
        };
        renderBar(q("rpPlayerTop"), topP);
        renderBar(q("rpPlayerBot"), botP);

        // Eval bar
        const evFill = q("rpEvalWhite");
        const evScore = q("rpEvalScore");
        const evBarInner = q("rpEvalBarInner");
        if (evBarInner) evBarInner.classList.toggle("sf-eval-flipped", flipped);
        if (evFill && evScore) {
            let pct = 50, disp = "0.0";
            const mVal = curMv?.mate;
            const evVal = curMv?.evalWhite;
            if (mVal !== null && mVal !== undefined && mVal !== 0) {
                disp = Math.abs(mVal) >= 999 ? "M0" : ("M" + Math.abs(mVal));
                pct = mVal > 0 ? 0 : 100;
            } else if (evVal !== null && evVal !== undefined && !Number.isNaN(evVal)) {
                disp = Math.abs(evVal) >= 10 ? Math.round(evVal).toString() : evVal.toFixed(1);
                if (evVal > 0 && disp !== "0.0") disp = "+" + disp;
                pct = Math.max(5, Math.min(95, 50 - (Math.atan(evVal / 2.5) / (Math.PI / 2) * 50)));
            }
            evFill.style.transform = `translate3d(0px,${pct.toFixed(2)}%,0px)`;
            evScore.textContent = disp;
            const whiteBig = pct <= 50;
            evScore.className = "sf-eval-score " + (whiteBig ? "sf-eval-dark" : "sf-eval-light");
            evScore.style.bottom = whiteBig ? "6px" : "";
            evScore.style.top = whiteBig ? "" : "6px";
        }

        // Board squares & pieces
        const isVarReplay = Boolean(g.isVariant || (g.startFen && (g.startFen.includes("[") || String(g.startFen).split(" ")[4]?.includes("+"))));
        const boardEl = q("rpBoard");
        if (boardEl) {
            const b64 = fenToBoard64(curFen) || new Array(64).fill(".");
            const isDropMv = Boolean(curMv?.uci?.includes("@"));
            const fromSq = isDropMv ? "" : (curMv?.uci?.slice(0, 2) || "");
            const toSq = curMv?.uci?.slice(2, 4) || "";
            const gMeta = curMv?.grade ? (require("../visuals/grade-promo-visuals.js").GRADE_META[curMv.grade.code] || curMv.grade) : null;

            let sqHtml = "";
            for (let row = 0; row < 8; row++) {
                for (let col = 0; col < 8; col++) {
                    const r = flipped ? (7 - row) : row;
                    const f = flipped ? (7 - col) : col;
                    const idx = r * 8 + f;
                    const alg = String.fromCharCode(97 + f) + (8 - r);
                    const isLight = (r + f) % 2 === 0;
                    const isLast = (alg === fromSq || alg === toSq);
                    const isTo = (alg === toSq);
                    const ch = b64[idx];
                    const pieceSvg = ch !== "." ? (PIECE_SVGS[ch] || "") : "";
                    const rankCoord = col === 0 ? `<span class="rp-coord-r">${8 - r}</span>` : "";
                    const fileCoord = row === 7 ? `<span class="rp-coord-f">${String.fromCharCode(97 + f)}</span>` : "";
                    const tintHtml = (isTo && gMeta) ? `<div class="rp-sq-tint" style="background:${gMeta.color};"></div>` : "";
                    const badgeHtml = (isTo && gMeta) ? `<div class="rp-sq-badge" style="background:${gMeta.color};">${gradeBadgeInnerHtml(gMeta, 11)}</div>` : "";

                    sqHtml += `<div class="rp-sq ${isLight ? "light" : "dark"}${isLast ? " last" : ""}">${rankCoord}${fileCoord}${tintHtml}${pieceSvg}${badgeHtml}</div>`;
                }
            }

            // Best-move arrow SVG overlay
            let arrowHtml = "";
            const bm = state.replayShowBest && curMv?.bestMove && curMv.bestMove.length >= 4 && !curMv.bestMove.includes("@") ? curMv.bestMove : null;
            if (bm) {
                const bFrom = bm.slice(0, 2), bTo = bm.slice(2, 4);
                const getC = (sq) => {
                    const file = sq.charCodeAt(0) - 97, rank = parseInt(sq[1], 10) - 1;
                    return flipped ? { x: (7 - file) * 12.5 + 6.25, y: rank * 12.5 + 6.25 } : { x: file * 12.5 + 6.25, y: (7 - rank) * 12.5 + 6.25 };
                };
                const start = getC(bFrom), end = getC(bTo);
                const df = Math.abs(bTo.charCodeAt(0) - bFrom.charCodeAt(0));
                const dr = Math.abs(parseInt(bTo[1], 10) - parseInt(bFrom[1], 10));
                const isKn = (df === 1 && dr === 2) || (df === 2 && dr === 1);
                const elbow = isKn ? ((Math.abs(end.x - start.x) > Math.abs(end.y - start.y)) ? { x: end.x, y: start.y } : { x: start.x, y: end.y }) : start;
                const sdx = end.x - elbow.x, sdy = end.y - elbow.y;
                const slen = Math.hypot(sdx, sdy) || 1;
                const ux = sdx / slen, uy = sdy / slen;
                const ex = end.x - ux * 3.5, ey = end.y - uy * 3.5;
                const px = -uy, py = ux;
                const col = (bm.slice(0, 4) === curMv.uci.slice(0, 4)) ? "#81b64c" : "#38bdf8";
                arrowHtml = `<svg class="rp-arrow-svg" viewBox="0 0 100 100"><g opacity="0.82"><circle cx="${start.x}" cy="${start.y}" r="0.85" fill="${col}"/><path d="${buildArrowPathD(start, elbow, ex, ey, isKn)}" fill="none" stroke="${col}" stroke-width="1.7" stroke-linecap="butt" stroke-linejoin="round"/><polygon points="${end.x},${end.y} ${ex + px * 1.65},${ey + py * 1.65} ${ex - px * 1.65},${ey - py * 1.65}" fill="${col}"/></g></svg>`;
            }
            boardEl.innerHTML = sqHtml + arrowHtml;
        }

        // Eval Curve SVG + Playhead + Grade Dots
        const curveEl = q("rpEvalCurve");
        if (curveEl) {
            const n = g.moves.length;
            const W = 400, H = 54;
            const xFor = (p) => n > 0 ? (p / n) * W : 0;
            const yFor = (winW) => {
                const v = (typeof winW === "number" && !Number.isNaN(winW)) ? winW : 50;
                return 4 + (1 - Math.max(0, Math.min(100, v)) / 100) * (H - 8);
            };
            const pts = [[0, yFor(50)]];
            let lastKnownW = 50;
            for (let i = 0; i < n; i++) {
                const mv = g.moves[i];
                if (typeof mv.winPctW === "number") lastKnownW = mv.winPctW;
                pts.push([xFor(i + 1), yFor(lastKnownW)]);
            }
            const lineStr = pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
            const areaStr = `0,${H / 2} ${lineStr} ${W},${H / 2}`;
            const dots = g.moves.map((mv, i) => {
                if (!mv.grade?.color) return "";
                const imp = ["genius", "brilliant", "checkmate", "onlyMove", "great", "interesting", "lucky", "dubious", "inaccuracy", "miss", "missPlus", "mistake", "mouseSlip", "stalemateThrow", "botez", "blunder", "superBlunder", "megaBlunder", "resign"].includes(mv.grade.code);
                if (!imp && i + 1 !== ply) return "";
                const cx = xFor(i + 1).toFixed(1);
                const cy = pts[i + 1][1].toFixed(1);
                const rad = (i + 1 === ply) ? 3.8 : 2.5;
                return `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="${mv.grade.color}" stroke="#ffffff" stroke-width="0.7"/>`;
            }).join("");
            const phX = xFor(ply).toFixed(1);
            curveEl.innerHTML = `
                <rect x="0" y="0" width="${W}" height="${H / 2}" fill="rgba(255,255,255,0.06)"/>
                <rect x="0" y="${H / 2}" width="${W}" height="${H / 2}" fill="rgba(0,0,0,0.22)"/>
                <line x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}" stroke="rgba(255,255,255,0.18)" stroke-dasharray="3 3" stroke-width="0.8"/>
                <polygon points="${areaStr}" fill="rgba(88,166,255,0.22)"/>
                <polyline points="${lineStr}" fill="none" stroke="#58a6ff" stroke-width="1.6" stroke-linejoin="round"/>
                ${dots}
                <line x1="${phX}" y1="0" x2="${phX}" y2="${H}" stroke="#f7c631" stroke-width="1.8"/>
            `;
        }

        // Scrubber & Callout
        const scrub = q("rpScrubber");
        if (scrub) {
            scrub.max = g.moves.length;
            scrub.value = ply;
        }
        const plyLbl = q("rpPlyLbl");
        if (plyLbl) plyLbl.textContent = `${ply} / ${g.moves.length}`;
        const playBtn = q("rpPlayBtn");
        if (playBtn) playBtn.innerHTML = state.replayPlaying ? MUSIC_ICONS.pause : MUSIC_ICONS.play;
        const spdSel = q("rpSpeedSel");
        if (spdSel) spdSel.value = state.replaySpeed || "real";
        const bestBtn = q("rpBestBtn");
        if (bestBtn) bestBtn.classList.toggle("active", Boolean(state.replayShowBest));

        const callout = q("rpMoveCallout");
        if (callout) {
            const liveHtml = (state.replayPlaying && ply < g.moves.length)
                ? `<div style="width:100%; display:flex; flex-direction:column; gap:3px; margin-top:2px;">
                       <div style="display:flex; justify-content:space-between; font-size:10.5px; font-family:monospace; color:var(--bot-primary);">
                           <span id="rpLiveThinkTxt">${t("thinkingDots")}</span>
                       </div>
                       <div class="rp-live-prog-wrap"><div id="rpLiveProgFill" class="rp-live-prog-fill"></div></div>
                   </div>`
                : "";
            if (!curMv) {
                callout.innerHTML = `<div style="width:100%; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;"><span style="color:var(--bot-t-sec);">${t("rpStartPos")} · ${state.replayPlaying ? t("rpPlayingReal") : t("rpPressPlay")}</span></div>${liveHtml}`;
            } else {
                const mNumStr = `${curMv.moveNum}${curMv.side === "w" ? "." : "..."} ${curMv.san || curMv.uci}`;
                const gm = curMv.grade ? (require("../visuals/grade-promo-visuals.js").GRADE_META[curMv.grade.code] || curMv.grade) : null;
                const gLbl = gm ? (t("grade_" + gm.code) || gm.label) : "";
                const gPill = gm
                    ? `<span class="rp-grade-pill" style="background:${gm.color};">${gradeBadgeInnerHtml(gm, 11)} <span>${escapeHtml(gLbl)}</span></span>`
                    : `<span style="font-size:11px; color:var(--bot-t-sec);">${t("ghUngraded")}</span>`;
                const thinkStr = typeof curMv.thinkMs === "number" ? `${t("rpThinkLbl")} ${this.fmtMs(curMv.thinkMs)}` : `${t("rpThinkLbl")} --`;
                const bestStr = curMv.bestMove ? `${t("rpBestLbl")} ${this.safeSan(curMv.prevFen, curMv.bestMove)}` : "";
                const tagStr = curMv.telemetryTag ? ` · [${curMv.telemetryTag}]` : "";
                let expHtml = "";
                if (!isVarReplay && curMv.prevFen && curMv.fen && curMv.uci && (gm || curMv.bestMove || curMv.evalWhite != null || curMv.mate != null)) {
                    const prevMvObj = ply >= 2 ? g.moves[ply - 2] : null;
                    const bSnap = { side: curMv.side, bestMove: curMv.bestMove || null, evalWhite: prevMvObj?.evalWhite ?? "0.20", mate: prevMvObj?.mate ?? null, pv: curMv.bestPv || [] };
                    const aSnap = { evalWhite: curMv.evalWhite, mate: curMv.mate, isCheckmate: curMv.mate === 999 || curMv.mate === -999 || (curMv.san || "").endsWith("#"), pv: curMv.afterPv || [] };
                    const exp = buildMoveExplanation(curMv.prevFen, curMv.fen, curMv.uci, bSnap, aSnap, gm, curMv.grade?.winLoss || 0);
                    if (exp && (exp.why || exp.line)) {
                        expHtml = `<div style="width:100%; font-size:10.5px; color:var(--bot-t); line-height:1.35; border-top:1px solid var(--bot-b); padding-top:4px; margin-top:2px;"><div>${escapeHtml(exp.why)} <span style="color:var(--bot-t-sec); font-family:monospace;">(${escapeHtml(exp.evalShift)})</span></div>${exp.line ? `<div style="color:#58a6ff; font-family:monospace; font-size:10px; margin-top:1px;">${escapeHtml(exp.line)}</div>` : ""}</div>`;
                    }
                }
                callout.innerHTML = `
                    <div style="width:100%; display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
                        <div style="display:flex; align-items:center; gap:8px; min-width:0; flex-wrap:wrap;">
                            <span style="font-family:monospace; font-weight:800; font-size:13px;">${escapeHtml(mNumStr)}</span>
                            ${gPill}
                        </div>
                        <div style="font-size:11px; color:var(--bot-t-sec); font-family:monospace; white-space:nowrap;">
                            ${thinkStr}${bestStr ? " · " + escapeHtml(bestStr) : ""}${escapeHtml(tagStr)}
                        </div>
                    </div>
                    ${expHtml}
                    ${liveHtml}
                `;
            }
        }

        // Tabs
        const tMoves = q("rpTabMoves"), tAnal = q("rpTabAnalytics");
        const pMoves = q("rpPaneMoves"), pAnal = q("rpPaneAnalytics");
        if (tMoves) tMoves.classList.toggle("active", state.replayTab !== "analytics");
        if (tAnal) tAnal.classList.toggle("active", state.replayTab === "analytics");
        if (pMoves) pMoves.style.display = state.replayTab !== "analytics" ? "flex" : "none";
        if (pAnal) pAnal.style.display = state.replayTab === "analytics" ? "flex" : "none";

        // Moves Table
        const mvListEl = q("rpMoveList");
        if (mvListEl) {
            let rowsHtml = "";
            for (let i = 0; i < g.moves.length; i += 2) {
                const wMv = g.moves[i];
                const bMv = g.moves[i + 1] || null;
                const cellHtml = (mv, pIdx) => {
                    if (!mv) return `<div class="rp-mv-cell empty"></div>`;
                    const active = (pIdx === ply);
                    const gm = mv.grade ? (require("../visuals/grade-promo-visuals.js").GRADE_META[mv.grade.code] || mv.grade) : null;
                    const badge = gm ? `<span class="rp-mv-badge" style="background:${gm.color};" title="${escapeHtml(gm.label || "")}">${gradeBadgeInnerHtml(gm, 9)}</span>` : "";
                    const tm = typeof mv.thinkMs === "number" ? `<span class="rp-mv-time">${this.fmtMs(mv.thinkMs)}</span>` : "";
                    return `<button type="button" class="rp-mv-cell ${active ? "active" : ""}" data-rply="${pIdx}"><span>${badge}<b>${escapeHtml(mv.san || mv.uci)}</b></span>${tm}</button>`;
                };
                rowsHtml += `<div class="rp-mv-row"><span class="rp-mv-num">${wMv.moveNum}.</span>${cellHtml(wMv, i + 1)}${cellHtml(bMv, i + 2)}</div>`;
            }
            mvListEl.innerHTML = rowsHtml || `<div style="padding:14px; text-align:center; color:var(--bot-t-sec); font-size:11.5px;">${t("rpNoMoves")}</div>`;
            mvListEl.querySelectorAll("[data-rply]").forEach(b => {
                b.onclick = () => { this.stopReplay(); this.goToPly(parseInt(b.dataset.rply, 10)); };
            });
            const actCell = mvListEl.querySelector(".rp-mv-cell.active");
            if (actCell) actCell.scrollIntoView({ block: "nearest" });
        }

        // Analytics Pane
        const analEl = q("rpAnalyticsBody");
        if (analEl) {
            const a = g.analytics || {};
            const tally = a.tally || resetGradeTally();
            const baseOrder = ["genius", "brilliant", "checkmate", "onlyMove", "great", "novelty", "theoryPlus", "book", "best", "lucky", "excellent", "interesting", "good", "dubious", "inaccuracy", "mistake", "miss", "missPlus", "mouseSlip", "stalemateThrow", "botez", "blunder", "superBlunder", "megaBlunder", "resign"];
            const stdSet = new Set(["brilliant", "great", "best", "excellent", "good", "book", "inaccuracy", "mistake", "miss", "blunder"]);
            const activeGradeKeys = baseOrder.filter(k => stdSet.has(k) || isCustomGradeOn(k) || (tally.w?.[k] || 0) > 0 || (tally.b?.[k] || 0) > 0);
            const gradeRows = activeGradeKeys.map(k => {
                const m = require("../visuals/grade-promo-visuals.js").GRADE_META[k];
                const trLbl = t("grade_" + m.code);
                const lbl = (trLbl && trLbl !== "grade_" + m.code) ? trLbl : m.label;
                return `<div style="display:flex; align-items:center; justify-content:space-between; padding:2px 0; font-size:11px;">
                    <span style="font-family:monospace; font-weight:700; min-width:24px; text-align:center;">${tally.w?.[k] || 0}</span>
                    <span style="display:inline-flex; align-items:center; gap:5px; color:${m.color}; font-weight:600;"><span style="display:inline-flex; width:15px; height:15px; border-radius:50%; background:${m.color}; color:#fff; font-size:8px; font-weight:900; align-items:center; justify-content:center;">${gradeBadgeInnerHtml(m, 9)}</span>${escapeHtml(lbl)}</span>
                    <span style="font-family:monospace; font-weight:700; min-width:24px; text-align:center;">${tally.b?.[k] || 0}</span>
                </div>`;
            }).join("");
            const durStr = g.endedAt && g.startedAt ? this.fmtMs(g.endedAt - g.startedAt) : "--";
            analEl.innerHTML = `
                <div class="rp-stat-grid">
                    <div class="rp-stat-card">
                        <div style="font-size:10px; color:var(--bot-t-sec); text-transform:uppercase;">${t("white")}</div>
                        <div style="font-size:17px; font-weight:800; color:var(--bot-primary); font-family:monospace;">${a.wAcc != null ? a.wAcc + "%" : "--"}</div>
                        <div style="font-size:10px; color:var(--bot-t-sec);">ACPL: ${a.wAcpl ?? "--"} · ${t("rpAvgLbl")} ${this.fmtMs(a.avgThinkW)}</div>
                    </div>
                    <div class="rp-stat-card">
                        <div style="font-size:10px; color:var(--bot-t-sec); text-transform:uppercase;">${t("black")}</div>
                        <div style="font-size:17px; font-weight:800; color:var(--bot-primary); font-family:monospace;">${a.bAcc != null ? a.bAcc + "%" : "--"}</div>
                        <div style="font-size:10px; color:var(--bot-t-sec);">ACPL: ${a.bAcpl ?? "--"} · ${t("rpAvgLbl")} ${this.fmtMs(a.avgThinkB)}</div>
                    </div>
                </div>
                <div class="rp-anal-box">${gradeRows}</div>
                <div class="rp-anal-box" style="font-size:11px; display:flex; flex-direction:column; gap:4px;">
                    <div><b>${t("rpSiteLbl")}</b> ${escapeHtml(g.site || "--")}</div>
                    <div><b>${t("rpPlayedLbl")}</b> ${this.fmtDate(g.startedAt)} (${t("rpDurLbl")} ${durStr})</div>
                    <div><b>${t("rpPlayingAsLbl")}</b> ${g.playingAs === "b" ? t("black") : t("white")} · <b>${t("rpResultLbl")}</b> ${escapeHtml(g.result || "*")}</div>
                    ${g.termination ? `<div><b>${t("rpTermLbl")}</b> ${escapeHtml(g.termination)}</div>` : ""}
                    ${g.timeControl ? `<div><b>${t("rpTcLbl")}</b> ${escapeHtml(g.timeControl)}</div>` : ""}
                    ${g.opening ? `<div><b>${t("rpOpeningLbl")}</b> ${escapeHtml(g.opening)}</div>` : ""}
                    <div><b>${t("rpMaxThinkLbl")}</b> W ${this.fmtMs(a.maxThinkW)} · B ${this.fmtMs(a.maxThinkB)}</div>
                    ${g.engineSummary ? `<div><b>${t("rpEngineLbl")}</b> ${escapeHtml(g.engineSummary)}</div>` : ""}
                </div>
            `;
        }

        // Grade Missing Moves button status
        const btnGrade = q("rpGradeBtn");
        if (btnGrade) {
            if (isVarReplay) {
                btnGrade.textContent = `${g.variantLabel || "Variant"} · No SF19 Review`;
                btnGrade.disabled = true;
            } else {
                const ungraded = g.moves.filter(m => !m.grade || (m.evalWhite == null && m.mate == null) || !m.bestMove).length;
                if (state._replayGradingActive) {
                    const tot = Math.max(1, this._replayGradTotal);
                    btnGrade.textContent = `${t("rpStopGrading")} (${this._replayGradDone}/${tot})`;
                    btnGrade.disabled = false;
                } else if (ungraded > 0) {
                    btnGrade.textContent = `${t("rpGradeMissing")} (${ungraded})`;
                    btnGrade.disabled = false;
                } else {
                    btnGrade.textContent = t("rpFullyReviewed");
                    btnGrade.disabled = true;
                }
            }
        }
    },

    bindUI() {
        const sh = state.shadow;
        if (!sh) return;
        const g = (id) => sh.getElementById(id);

        if (g("btnHistory")) g("btnHistory").onclick = () => this.openHistoryModal();
        if (g("historyModalClose")) g("historyModalClose").onclick = () => closeModalOv(state.ui.historyModalOv);
        if (g("historyModalOv")) g("historyModalOv").onclick = (e) => { if (e.target === state.ui.historyModalOv) closeModalOv(state.ui.historyModalOv); };

        if (g("ghSearchInp")) g("ghSearchInp").oninput = (e) => { this._filterQuery = e.target.value; this.renderHistoryList(); };
        if (g("ghOutcomeFilter")) g("ghOutcomeFilter").onchange = (e) => { this._filterOutcome = e.target.value; this.renderHistoryList(); };
        if (g("ghSiteFilter")) g("ghSiteFilter").onchange = (e) => { this._filterSite = e.target.value; this.renderHistoryList(); };
        if (g("ghClearAllBtn")) g("ghClearAllBtn").onclick = () => {
            if (confirm(t("ghConfirmClear"))) {
                this.clearAll(() => this.renderHistoryList());
            }
        };
        if (g("ghExportAllBtn")) g("ghExportAllBtn").onclick = () => {
            const blob = new Blob([JSON.stringify(this._cachedList || [], null, 2)], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `chess-game-history-${Date.now()}.json`;
            a.style.display = "none";
            (document.body || document.documentElement)?.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 2500);
        };

        if (g("replayModalClose")) g("replayModalClose").onclick = () => this.closeReplay();
        if (g("replayModalOv")) g("replayModalOv").onclick = (e) => { if (e.target === state.ui.replayModalOv) this.closeReplay(); };
        if (g("rpFirstBtn")) g("rpFirstBtn").onclick = () => { this.stopReplay(); this.goToPly(0); };
        if (g("rpPrevBtn")) g("rpPrevBtn").onclick = () => { this.stopReplay(); this.goToPly(state.replayPly - 1); };
        if (g("rpPlayBtn")) g("rpPlayBtn").onclick = () => this.togglePlay();
        if (g("rpNextBtn")) g("rpNextBtn").onclick = () => { this.stopReplay(); this.goToPly(state.replayPly + 1); };
        if (g("rpLastBtn")) g("rpLastBtn").onclick = () => { if (state.replayGame) { this.stopReplay(); this.goToPly(state.replayGame.moves.length); } };
        if (g("rpFlipBtn")) g("rpFlipBtn").onclick = () => { state.replayFlipped = !state.replayFlipped; this.renderReplay(); };
        if (g("rpBestBtn")) g("rpBestBtn").onclick = () => { state.replayShowBest = !state.replayShowBest; this.renderReplay(); };
        if (g("rpSpeedSel")) g("rpSpeedSel").onchange = (e) => {
            const nextSpd = e.target.value;
            state.replaySpeed = nextSpd;
            if (state.replayPlaying && state.replayGame && state.replayPly < state.replayGame.moves.length) {
                const prevDur = Math.max(1, state._replayFrameDurMs || 1);
                const prevEl = Math.max(0, performance.now() - (state._replayFrameStartAt || performance.now()));
                const frac = Math.min(0.99, prevEl / prevDur);
                const sc = this.getSpeedConfig(nextSpd);
                const gameMs = state._replayFrameGameMs || 850;
                const newWallDur = sc.isFixed ? sc.fixedMs : Math.max(70, Math.round(gameMs / sc.mult));
                state._replayFrameDurMs = newWallDur;
                state._replayFrameStartAt = performance.now() - frac * newWallDur;
            }
        };
        if (g("rpScrubber")) g("rpScrubber").oninput = (e) => {
            this.stopReplay();
            this.goToPly(parseInt(e.target.value, 10) || 0);
        };
        const curve = g("rpEvalCurve");
        if (curve) {
            const jumpFromClientX = (clientX) => {
                if (!state.replayGame?.moves?.length) return;
                const r = curve.getBoundingClientRect();
                const frac = Math.max(0, Math.min(1, (clientX - r.left) / Math.max(1, r.width)));
                this.stopReplay();
                this.goToPly(Math.round(frac * state.replayGame.moves.length));
            };
            if (this._curveMoveFn) window.removeEventListener("mousemove", this._curveMoveFn, true);
            if (this._curveUpFn) window.removeEventListener("mouseup", this._curveUpFn, true);
            let curveDragging = false;
            curve.onmousedown = (e) => { curveDragging = true; jumpFromClientX(e.clientX); };
            const onCurveMove = (e) => {
                if (!curveDragging) return;
                if (e.buttons === 0) { curveDragging = false; return; }
                jumpFromClientX(e.clientX);
            };
            const onCurveUp = () => { curveDragging = false; };
            onCurveMove._sfOwn = true;
            onCurveUp._sfOwn = true;
            this._curveMoveFn = onCurveMove;
            this._curveUpFn = onCurveUp;
            window.addEventListener("mousemove", onCurveMove, true);
            window.addEventListener("mouseup", onCurveUp, true);
        }
        if (g("rpTabMoves")) g("rpTabMoves").onclick = () => { state.replayTab = "moves"; this.renderReplay(); triggerTransientAnim(g("rpPaneMoves"), "sf-tab-enter", 280); };
        if (g("rpTabAnalytics")) g("rpTabAnalytics").onclick = () => { state.replayTab = "analytics"; this.renderReplay(); triggerTransientAnim(g("rpPaneAnalytics"), "sf-tab-enter", 280); };
        if (g("rpGradeBtn")) g("rpGradeBtn").onclick = () => this.startReplayGrading();
        if (g("rpCopyPgnBtn")) g("rpCopyPgnBtn").onclick = () => {
            if (!state.replayGame) return;
            const pgn = state.replayGame.pgn || this.buildPgn(state.replayGame);
            try { navigator.clipboard?.writeText(pgn); } catch (_) {}
            const b = g("rpCopyPgnBtn");
            if (b) { b.textContent = t("rpCopied"); setTimeout(() => { b.textContent = t("rpCopyPgn"); }, 1200); }
        };
        if (g("rpExportJsonBtn")) g("rpExportJsonBtn").onclick = () => {
            if (!state.replayGame) return;
            const blob = new Blob([JSON.stringify(state.replayGame, null, 2)], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `game-${state.replayGame.gameId || state.replayGame.id}.json`;
            a.style.display = "none";
            (document.body || document.documentElement)?.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 2500);
        };
    }
};

Object.assign(exports, {
    PIECE_SVGS,
    GameHistory
});
