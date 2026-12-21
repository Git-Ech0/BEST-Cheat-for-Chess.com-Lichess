const { state, settings } = require("../core/state.js");
const { isHumanModeActive } = require("../core/config.js");
const { ChessMini } = require("./chess-mini.js");
const openCache = (...args) => require("../engines/cache-download.js").openCache(...args);
const readCache = (...args) => require("../engines/cache-download.js").readCache(...args);
const writeCache = (...args) => require("../engines/cache-download.js").writeCache(...args);
const gmRequest = (...args) => require("../engines/cache-download.js").gmRequest(...args);
const xhrText = (...args) => require("../engines/cache-download.js").xhrText(...args);
const eloToHumanPreset = (...args) => require("../analysis/human-gradient.js").eloToHumanPreset(...args);

// --- LICHESS OPENING BOOK & EXPLORER ---
const OpeningBook = {
    epdSet: null,
    bookMoves: null,
    loading: false,
    loaded: false,
    explorerCache: {},
    explorerPending: new Set(),
    explorerCallbacks: {},
    explorerBlocked: false,
    callbacks: [],

    epdKey: (fen) => {
        const p = String(fen || "").trim().split(/\s+/);
        return p.length >= 3 ? `${p[0]} ${p[1]} ${p[2]}` : "";
    },

    isBookPosition: (fen) => {
        const k = OpeningBook.epdKey(fen);
        if (!k) return false;
        if (OpeningBook.explorerCache[k] === true) return true;
        return Boolean(OpeningBook.epdSet && OpeningBook.epdSet.has(k));
    },

    pickMove: (fen) => {
        if (!fen || !OpeningBook.loaded || !OpeningBook.bookMoves || settings.searchMoves?.trim()) return null;
        const parts = String(fen).trim().split(/\s+/);
        const side = parts[1] || "w";
        const moveNum = parseInt(parts[5], 10) || 1;
        const ply = (moveNum - 1) * 2 + (side === "b" ? 1 : 0);
        let maxBookPly = 14;
        if (isHumanModeActive()) {
            const hp = settings.autoSkill
                ? (eloToHumanPreset(state._activeAutoSkillElo || settings.autoSkillAvg).name)
                : (settings.humanPreset || "master");
            if (hp === "beginner") maxBookPly = 4;
            else if (hp === "novice") maxBookPly = 6;
            else if (hp === "casual") maxBookPly = 8;
            else if (hp === "intermediate") maxBookPly = 10;
            else if (hp === "club") maxBookPly = 12;
        }
        if (ply > maxBookPly) return null;
        const k = OpeningBook.epdKey(fen);
        const entries = k ? OpeningBook.bookMoves[k] : null;
        if (!Array.isArray(entries) || !entries.length) return null;
        let cm;
        try { cm = new ChessMini(fen); } catch (_) { return null; }
        const legals = cm.genLegalMoves();
        const valid = [];
        for (const item of entries) {
            const uci = item[0], san = item[1], cnt = item[2] || 1;
            if (!uci || uci.length < 4) continue;
            const ok = legals.some(m => (m.from + m.to + (m.promotion || "")) === uci);
            if (ok) valid.push({ uci, san: san || uci, count: cnt });
        }
        if (!valid.length) return null;
        const maxC = Math.max(...valid.map(v => v.count));
        const pool = valid.length > 1
            ? valid.filter(v => v.count >= 2 || v.count >= maxC * 0.25)
            : valid;
        const finalPool = pool.length ? pool : valid;
        const weights = finalPool.map(v => Math.pow(Math.max(1, v.count), 0.45));
        const sum = weights.reduce((a, b) => a + b, 0) || 1;
        let r = Math.random() * sum;
        for (let i = 0; i < finalPool.length; i++) {
            r -= weights[i];
            if (r <= 0) return finalPool[i];
        }
        return finalPool[0];
    },

    ensureLoaded: (onReady) => {
        if (onReady && typeof onReady === "function") OpeningBook.callbacks.push(onReady);
        if (OpeningBook.loaded) {
            while (OpeningBook.callbacks.length) {
                try { OpeningBook.callbacks.shift()(); } catch (_) {}
            }
            return;
        }
        if (OpeningBook.loading) return;
        OpeningBook.loading = true;
        const cacheKey = "lichess_openings_book_v2";
        const finish = (data, markLoaded = true) => {
            if (markLoaded) {
                OpeningBook.epdSet = new Set(data?.epds || []);
                OpeningBook.bookMoves = data?.moves || {};
                OpeningBook.loaded = true;
            }
            OpeningBook.loading = false;
            while (OpeningBook.callbacks.length) {
                try { OpeningBook.callbacks.shift()(); } catch (_) {}
            }
        };
        openCache((_, db) => {
            const fetchTsvs = () => {
                const files = ["a", "b", "c", "d", "e"];
                const urls = files.map(f => `https://cdn.jsdelivr.net/gh/lichess-org/chess-openings@master/${f}.tsv`);
                Promise.all(urls.map(u => new Promise(res => xhrText(u, res, () => res(""))))).then(async (texts) => {
                    const set = new Set();
                    const moveCounts = {};
                    let parsedRows = 0;
                    for (const txt of texts) {
                        if (!txt) continue;
                        const lines = txt.split(/\r?\n/);
                        for (let i = 1; i < lines.length; i++) {
                            if ((++parsedRows & 63) === 0) await new Promise(r => setTimeout(r, 0));
                            const cols = lines[i].split("\t");
                            if (cols.length < 3) continue;
                            const tokens = cols[2].replace(/\{[^}]*\}/g, " ").replace(/\d+\.+/g, " ").trim().split(/\s+/);
                            if (!tokens.length || !tokens[0]) continue;
                            const cm = new ChessMini();
                            for (let pIdx = 0; pIdx < tokens.length; pIdx++) {
                                const tok = tokens[pIdx];
                                const beforeFen = cm.fen();
                                const beforeKey = OpeningBook.epdKey(beforeFen);
                                const legals = pIdx < 16 ? cm.genLegalMoves() : null;
                                if (!cm.moveSAN(tok)) break;
                                const afterFen = cm.fen();
                                set.add(OpeningBook.epdKey(afterFen));
                                if (legals && beforeKey) {
                                    const afterBoard = afterFen.split(" ")[0];
                                    let uci = "";
                                    for (const lm of legals) {
                                        const probe = new ChessMini(beforeFen);
                                        probe.commitMove(lm);
                                        if (probe.fen().split(" ")[0] === afterBoard) {
                                            uci = lm.from + lm.to + (lm.promotion || "");
                                            break;
                                        }
                                    }
                                    if (uci) {
                                        if (!moveCounts[beforeKey]) moveCounts[beforeKey] = {};
                                        const prev = moveCounts[beforeKey][uci];
                                        if (prev) prev[2]++;
                                        else moveCounts[beforeKey][uci] = [uci, tok, 1];
                                    }
                                }
                            }
                        }
                    }
                    const movesOut = {};
                    for (const [k, mapObj] of Object.entries(moveCounts)) {
                        movesOut[k] = Object.values(mapObj).sort((a, b) => b[2] - a[2]).slice(0, 10);
                    }
                    const payload = { epds: Array.from(set), moves: movesOut };
                    if (payload.epds.length > 0) {
                        if (db) writeCache(db, cacheKey, payload);
                        finish(payload, true);
                    } else {
                        finish(payload, false);
                    }
                }).catch(() => finish({ epds: [], moves: {} }, false));
            };
            if (db) {
                readCache(db, cacheKey, (__, cached) => {
                    if (cached && Array.isArray(cached.epds) && cached.epds.length > 100 && cached.moves) finish(cached);
                    else fetchTsvs();
                });
            } else {
                fetchTsvs();
            }
        });
    },

    probeExplorer: (fen, onDone) => {
        const k = OpeningBook.epdKey(fen);
        if (!k || OpeningBook.explorerBlocked || OpeningBook.explorerCache[k] !== undefined) {
            if (typeof onDone === "function") onDone();
            return;
        }
        if (typeof onDone === "function") {
            if (!OpeningBook.explorerCallbacks[k]) OpeningBook.explorerCallbacks[k] = [];
            OpeningBook.explorerCallbacks[k].push(onDone);
        }
        if (OpeningBook.explorerPending.has(k)) return;
        OpeningBook.explorerPending.add(k);
        const finish = (hit) => {
            OpeningBook.explorerPending.delete(k);
            OpeningBook.explorerCache[k] = hit;
            const cacheKeys = Object.keys(OpeningBook.explorerCache);
            if (cacheKeys.length > 500) delete OpeningBook.explorerCache[cacheKeys[0]];
            const cbs = OpeningBook.explorerCallbacks[k];
            delete OpeningBook.explorerCallbacks[k];
            if (Array.isArray(cbs)) {
                for (const cb of cbs) { try { cb(hit); } catch (_) {} }
            }
        };
        const url = `https://explorer.lichess.ovh/masters?fen=${encodeURIComponent(fen)}&moves=6`;
        try {
            gmRequest({
                method: "GET",
                url,
                headers: { "Accept": "application/json" },
                timeout: 1800,
                onload: (r) => {
                    if (r.status === 401 || r.status === 403 || r.status === 429) {
                        OpeningBook.explorerBlocked = true;
                        finish(false);
                        return;
                    }
                    if (r.status === 200) {
                        try {
                            const d = JSON.parse(r.responseText);
                            const games = (d.white || 0) + (d.draws || 0) + (d.black || 0);
                            finish(Boolean(d.opening || games >= 3));
                            return;
                        } catch (_) {}
                    }
                    finish(false);
                },
                onerror: () => finish(false),
                ontimeout: () => finish(false)
            });
        } catch (_) {
            finish(false);
        }
    }
};

Object.assign(exports, {
    OpeningBook
});
