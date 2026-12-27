// ============================================================================
// BEST Cheat for Chess.com & Lichess v19.5.2 — 06-openings.js
// Lichess Explorer, Opening Repertoire & Player-Specific Opening Books
// Generated from src/ by scripts/build.mjs (unminified, readable source).
// ============================================================================
(function () {
    "use strict";

    const __BC = (typeof globalThis !== "undefined" ? globalThis : window).__BEST_CHESS_MODULES__;
    if (!__BC) throw new Error("[BestChess] Module registry not initialized (load 01-core.js first).");

    // --- module: chess/openings-book.js ---
    __BC.define("chess/openings-book.js", function (module, exports, require) {
        const { state, settings } = require("core/state.js");
        const { isHumanModeActive } = require("core/config.js");
        const { ChessMini } = require("chess/chess-mini.js");
        const openCache = (...args) => require("engines/cache-download.js").openCache(...args);
        const readCache = (...args) => require("engines/cache-download.js").readCache(...args);
        const writeCache = (...args) => require("engines/cache-download.js").writeCache(...args);
        const gmRequest = (...args) => require("engines/cache-download.js").gmRequest(...args);
        const xhrText = (...args) => require("engines/cache-download.js").xhrText(...args);
        const eloToHumanPreset = (...args) => require("analysis/human-gradient.js").eloToHumanPreset(...args);

        // --- LICHESS OPENING BOOK & EXPLORER ---
        const CUSTOM_BOOK_CACHE_KEY = "custom_opening_book_v1";

        const OpeningBook = {
            epdSet: null,
            bookMoves: null,
            customMoves: null,
            customMeta: null,
            customLoaded: false,
            loading: false,
            loaded: false,
            explorerCache: {},
            explorerPending: new Set(),
            explorerCallbacks: {},
            explorerBlocked: false,
            callbacks: [],

            stripMoveTokens: (str) => {
                let s = String(str || "")
                    .replace(/\[[^\]]*\]\s*/g, " ")
                    .replace(/\{[\s\S]*?\}/g, " ")
                    .replace(/;[^\r\n]*/g, " ");
                let prev;
                do {
                    prev = s;
                    s = s.replace(/\([^()]*\)/g, " ");
                } while (s !== prev);
                return s
                    .replace(/\$\d+/g, " ")
                    .replace(/\d+\.+/g, " ")
                    .trim()
                    .split(/\s+/)
                    .filter(tok => tok && !/^(1-0|0-1|1\/2-1\/2|½-½|\*)$/.test(tok));
            },

            parseCustomBook: (rawText, fileName = "custom-book") => {
                const txt = String(rawText || "").trim();
                if (!txt) return { ok: false, error: "Empty file." };
                const movesOut = {};
                let gamesCount = 0;

                const addEntry = (epd, uci, san, cnt = 1) => {
                    if (!epd || !uci || uci.length < 4) return;
                    if (!movesOut[epd]) movesOut[epd] = {};
                    const prev = movesOut[epd][uci];
                    if (prev) prev[2] += Math.max(1, cnt);
                    else movesOut[epd][uci] = [uci, san || uci, Math.max(1, cnt)];
                };

                const indexLine = (tokens) => {
                    if (!Array.isArray(tokens) || !tokens.length) return false;
                    const cm = new ChessMini();
                    let any = false;
                    const maxPly = Math.min(24, tokens.length);
                    for (let ply = 0; ply < maxPly; ply++) {
                        const tok = String(tokens[ply] || "").trim();
                        if (!tok) break;
                        const beforeFen = cm.fen();
                        const beforeKey = OpeningBook.epdKey(beforeFen);
                        const legals = cm.genLegalMoves();
                        const ok = /^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(tok)
                            ? cm.moveUCI(tok.toLowerCase())
                            : cm.moveSAN(tok);
                        if (!ok) break;
                        const afterBoard = cm.fen().split(" ")[0];
                        let uci = "";
                        for (const lm of legals) {
                            const probe = new ChessMini(beforeFen);
                            probe.commitMove(lm);
                            if (probe.fen().split(" ")[0] === afterBoard) {
                                uci = lm.from + lm.to + (lm.promotion || "");
                                break;
                            }
                        }
                        if (uci && beforeKey) {
                            addEntry(beforeKey, uci, tok, 1);
                            any = true;
                        }
                    }
                    return any;
                };

                const looksPgnHeader = /^\[\s*[A-Za-z][A-Za-z0-9_]*\s+"/.test(txt);
                const looksJson = txt.startsWith("{") || (txt.startsWith("[") && !looksPgnHeader);
                if (looksJson) {
                    try {
                        const data = JSON.parse(txt);
                        if (Array.isArray(data)) {
                            for (const line of data) {
                                if (typeof line === "string" && indexLine(OpeningBook.stripMoveTokens(line))) gamesCount++;
                            }
                        } else if (data && typeof data === "object") {
                            const mapSrc = (data.moves && typeof data.moves === "object") ? data.moves : data;
                            for (const [epd, entries] of Object.entries(mapSrc)) {
                                if (!Array.isArray(entries)) continue;
                                for (const item of entries) {
                                    if (Array.isArray(item) && item[0]) addEntry(epd, String(item[0]).toLowerCase(), item[1] || item[0], Number(item[2]) || 1);
                                    else if (item && typeof item === "object" && item.uci) addEntry(epd, String(item.uci).toLowerCase(), item.san || item.uci, Number(item.count) || 1);
                                }
                            }
                            gamesCount = Object.keys(movesOut).length ? 1 : 0;
                        }
                    } catch (_) {
                        return { ok: false, error: "Invalid JSON." };
                    }
                } else {
                    const chunks = /\[\s*Event\s+"/i.test(txt)
                        ? txt.split(/(?=\[\s*Event\s+")/i)
                        : txt.split(/\r?\n\s*\r?\n+|\r?\n/);
                    for (const ch of chunks) {
                        const toks = OpeningBook.stripMoveTokens(ch);
                        if (toks.length && indexLine(toks)) gamesCount++;
                    }
                }

                const finalized = {};
                for (const [k, mapObj] of Object.entries(movesOut)) {
                    finalized[k] = Object.values(mapObj).sort((a, b) => b[2] - a[2]).slice(0, 12);
                }
                const posCount = Object.keys(finalized).length;
                if (!posCount) return { ok: false, error: "No valid moves found." };
                return {
                    ok: true,
                    moves: finalized,
                    meta: {
                        name: String(fileName || "custom-book").slice(0, 64),
                        gamesCount,
                        posCount,
                        savedAt: Date.now()
                    }
                };
            },

            pickCustomMove: (fen) => {
                if (!settings.customBookEnabled || !OpeningBook.customMoves || !fen || settings.searchMoves?.trim()) return null;
                const parts = String(fen).trim().split(/\s+/);
                const side = parts[1] || "w";
                const moveNum = parseInt(parts[5], 10) || 1;
                const ply = (moveNum - 1) * 2 + (side === "b" ? 1 : 0);
                if (ply > 24) return null;
                const k = OpeningBook.epdKey(fen);
                const entries = k ? OpeningBook.customMoves[k] : null;
                if (!Array.isArray(entries) || !entries.length) return null;
                let cm;
                try { cm = new ChessMini(fen); } catch (_) { return null; }
                const legals = cm.genLegalMoves();
                const valid = [];
                for (const item of entries) {
                    const uci = item[0], san = item[1], cnt = item[2] || 1;
                    if (uci && legals.some(m => (m.from + m.to + (m.promotion || "")) === uci)) {
                        valid.push({ uci, san: san || uci, count: cnt });
                    }
                }
                if (!valid.length) return null;
                const weights = valid.map(v => Math.pow(Math.max(1, v.count), 0.72));
                const sum = weights.reduce((a, b) => a + b, 0) || 1;
                let r = Math.random() * sum;
                for (let i = 0; i < valid.length; i++) {
                    r -= weights[i];
                    if (r <= 0) return valid[i];
                }
                return valid[0];
            },

            ensureCustomLoaded: (onDone) => {
                if (OpeningBook.customLoaded) { if (onDone) onDone(); return; }
                OpeningBook.customLoaded = true;
                openCache((_, db) => {
                    if (!db) { if (onDone) onDone(); return; }
                    readCache(db, CUSTOM_BOOK_CACHE_KEY, (__, cached) => {
                        if (cached && cached.moves && !cached.cleared && cached.meta?.posCount > 0) {
                            OpeningBook.customMoves = cached.moves;
                            OpeningBook.customMeta = cached.meta;
                        }
                        if (onDone) onDone();
                    });
                });
            },

            saveCustomBook: (parsed, onDone) => {
                if (!parsed || !parsed.ok) { if (onDone) onDone(); return; }
                OpeningBook.customMoves = parsed.moves;
                OpeningBook.customMeta = parsed.meta;
                OpeningBook.customLoaded = true;
                openCache((_, db) => {
                    if (db) writeCache(db, CUSTOM_BOOK_CACHE_KEY, { moves: parsed.moves, meta: parsed.meta, cleared: false });
                    if (onDone) onDone();
                });
            },

            clearCustomBook: (onDone) => {
                OpeningBook.customMoves = null;
                OpeningBook.customMeta = null;
                OpeningBook.customLoaded = true;
                openCache((_, db) => {
                    if (db) writeCache(db, CUSTOM_BOOK_CACHE_KEY, { moves: null, meta: null, cleared: true });
                    if (onDone) onDone();
                });
            },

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
    });

    // --- module: chess/player-openings.js ---
    __BC.define("chess/player-openings.js", function (module, exports, require) {
        const { state, settings } = require("core/state.js");
        const { saveSetting } = require("core/storage.js");
        const { ChessMini } = require("chess/chess-mini.js");
        const { GameHistory } = require("features/game-history.js");
        const { OpeningBook } = require("chess/openings-book.js");
        // lazy ref for OPENING_CATALOG from ./openings-repertoire.js
        // lazy ref for OpeningRepertoire from ./openings-repertoire.js
        const openCache = (...args) => require("engines/cache-download.js").openCache(...args);
        const readCache = (...args) => require("engines/cache-download.js").readCache(...args);
        const writeCache = (...args) => require("engines/cache-download.js").writeCache(...args);
        const gmRequest = (...args) => require("engines/cache-download.js").gmRequest(...args);

        // --- PLAYER-SPECIFIC OPENING BOOK (BY USERNAME / GAME HISTORY) ---
        const PlayerOpeningBook = {
            moves: null,
            movesByOp: null,
            gamesCount: 0,
            posCount: 0,
            loading: false,
            loadedKey: "",
            statusState: null,

            stripPgnMoves(pgnBody) {
                return require("chess/openings-repertoire.js").OpeningRepertoire.stripTokens(pgnBody);
            },

            buildFromGames(parsedGames) {
                const counts = {};
                const countsByOp = {};
                const opHits = {};
                let totalW = 0, totalB = 0;
                let usedGames = 0;

                for (const g of parsedGames) {
                    if (!g || !Array.isArray(g.tokens) || !g.tokens.length || (g.side !== "w" && g.side !== "b")) continue;
                    const opId = require("chess/openings-repertoire.js").OpeningRepertoire.classifyGame(g.tokens, g.eco || "", g.openingName || "");
                    if (g.side === "w") totalW++;
                    else totalB++;
                    if (opId) {
                        if (!opHits[opId]) opHits[opId] = { w: 0, b: 0 };
                        opHits[opId][g.side]++;
                    }

                    const cm = new ChessMini();
                    let okAny = false;
                    const maxPly = Math.min(16, g.tokens.length);
                    for (let ply = 0; ply < maxPly; ply++) {
                        const tok = g.tokens[ply];
                        const beforeFen = cm.fen();
                        const turnSide = cm.turn;
                        const legals = (turnSide === g.side) ? cm.genLegalMoves() : null;
                        const movedOk = /^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(tok)
                            ? cm.moveUCI(tok.toLowerCase())
                            : cm.moveSAN(tok);
                        if (!movedOk) break;
                        if (turnSide === g.side && legals) {
                            const afterBoard = cm.fen().split(" ")[0];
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
                                const k = OpeningBook.epdKey(beforeFen);
                                if (k) {
                                    if (!counts[k]) counts[k] = {};
                                    const prev = counts[k][uci];
                                    if (prev) prev[2]++;
                                    else counts[k][uci] = [uci, tok, 1];
                                    if (opId) {
                                        if (!countsByOp[opId]) countsByOp[opId] = {};
                                        if (!countsByOp[opId][k]) countsByOp[opId][k] = {};
                                        const prevOp = countsByOp[opId][k][uci];
                                        if (prevOp) prevOp[2]++;
                                        else countsByOp[opId][k][uci] = [uci, tok, 1];
                                    }
                                    okAny = true;
                                }
                            }
                        }
                    }
                    if (okAny) usedGames++;
                }

                const movesOut = {};
                for (const [k, mapObj] of Object.entries(counts)) {
                    movesOut[k] = Object.values(mapObj).sort((a, b) => b[2] - a[2]).slice(0, 8);
                }
                const movesByOpOut = {};
                for (const [opId, posMap] of Object.entries(countsByOp)) {
                    movesByOpOut[opId] = {};
                    for (const [k, mapObj] of Object.entries(posMap)) {
                        movesByOpOut[opId][k] = Object.values(mapObj).sort((a, b) => b[2] - a[2]).slice(0, 8);
                    }
                }
                const statsById = {};
                for (const op of require("chess/openings-repertoire.js").OPENING_CATALOG) {
                    const wCount = opHits[op.id]?.w || 0;
                    const bCount = opHits[op.id]?.b || 0;
                    statsById[op.id] = {
                        wCount,
                        bCount,
                        wPct: totalW > 0 ? Number(((wCount / totalW) * 100).toFixed(1)) : 0,
                        bPct: totalB > 0 ? Number(((bCount / totalB) * 100).toFixed(1)) : 0
                    };
                }
                return {
                    moves: movesOut,
                    movesByOp: movesByOpOut,
                    statsById,
                    totalW,
                    totalB,
                    gamesCount: usedGames,
                    posCount: Object.keys(movesOut).length
                };
            },

            pickMove(fen) {
                if (!settings.playerBookEnabled || !this.moves || !fen || settings.searchMoves?.trim()) return null;
                const parts = String(fen).trim().split(/\s+/);
                const side = parts[1] || "w";
                const moveNum = parseInt(parts[5], 10) || 1;
                const ply = (moveNum - 1) * 2 + (side === "b" ? 1 : 0);
                if (ply > 16) return null;
                const k = OpeningBook.epdKey(fen);
                const entries = k ? this.moves[k] : null;
                if (!Array.isArray(entries) || !entries.length) return null;
                let cm;
                try { cm = new ChessMini(fen); } catch (_) { return null; }
                const legals = cm.genLegalMoves();
                const valid = [];
                for (const item of entries) {
                    const uci = item[0], san = item[1], cnt = item[2] || 1;
                    if (!uci || uci.length < 4) continue;
                    if (legals.some(m => (m.from + m.to + (m.promotion || "")) === uci)) {
                        valid.push({ uci, san: san || uci, count: cnt });
                    }
                }
                if (!valid.length) return null;
                const weights = valid.map(v => Math.pow(Math.max(1, v.count), 0.78));
                const sum = weights.reduce((a, b) => a + b, 0) || 1;
                let r = Math.random() * sum;
                for (let i = 0; i < valid.length; i++) {
                    r -= weights[i];
                    if (r <= 0) return valid[i];
                }
                return valid[0];
            },

            getCacheKey(site, user) {
                return `player_book_v2_${site}_${String(user || "").trim().toLowerCase()}`;
            },

            ensureLoaded(onDone) {
                if (!settings.playerBookEnabled) { if (onDone) onDone(); return; }
                const site = settings.playerBookSite || "chesscom";
                const user = String(settings.playerBookUser || "").trim();
                if (site !== "local" && !user) { if (onDone) onDone(); return; }
                const key = this.getCacheKey(site, user);
                if (this.loadedKey === key && this.moves) { if (onDone) onDone(); return; }
                openCache((_, db) => {
                    if (!db) { if (onDone) onDone(); return; }
                    readCache(db, key, (__, cached) => {
                        if (cached && cached.moves && cached.posCount > 0) {
                            this.moves = cached.moves;
                            this.movesByOp = cached.movesByOp || {};
                            this.gamesCount = cached.gamesCount || 0;
                            this.posCount = cached.posCount || 0;
                            this.loadedKey = key;
                            this.statusState = { type: "loaded" };
                            if (!settings.openingPlayerStats && cached.statsById) {
                                saveSetting("openingPlayerStats", {
                                    user: site === "local" ? "Local History" : user,
                                    site,
                                    totalW: cached.totalW || 0,
                                    totalB: cached.totalB || 0,
                                    scannedGames: cached.gamesCount || 0,
                                    byId: cached.statsById
                                });
                            }
                            require("chess/openings-repertoire.js").OpeningRepertoire.syncUi();
                        }
                        if (onDone) onDone();
                    });
                });
            },

            syncUiLabel() {
                require("chess/openings-repertoire.js").OpeningRepertoire.syncUi();
            },

            async scan(siteOverride = null, userOverride = null) {
                const site = siteOverride || settings.playerBookSite || "chesscom";
                const user = String(userOverride !== null ? userOverride : (settings.playerBookUser || "")).trim();
                if (site !== "local" && !user) {
                    this.statusState = { type: "no_user" };
                    require("chess/openings-repertoire.js").OpeningRepertoire.syncUi();
                    return;
                }
                this.loading = true;
                this.moves = null;
                this.movesByOp = null;
                this.gamesCount = 0;
                this.posCount = 0;
                this.statusState = site === "local" ? { type: "scanning_local" } : { type: "scanning_user", user, site };
                require("chess/openings-repertoire.js").OpeningRepertoire.syncUi();

                try {
                    const parsedGames = [];
                    if (site === "local") {
                        const rows = await new Promise(res => GameHistory.loadAll(res));
                        for (const g of (rows || [])) {
                            if (!g || !Array.isArray(g.moves) || !g.moves.length) continue;
                            const tokens = g.moves.slice(0, 16).map(m => m.san || m.uci).filter(Boolean);
                            parsedGames.push({ side: g.playingAs === "b" ? "b" : "w", tokens, eco: "", openingName: g.opening || "" });
                        }
                    } else if (site === "chesscom") {
                        const uLow = user.toLowerCase();
                        const archRes = await new Promise((resolve, reject) => {
                            gmRequest({
                                method: "GET",
                                url: `https://api.chess.com/pub/player/${encodeURIComponent(uLow)}/games/archives`,
                                headers: { "Accept": "application/json" },
                                timeout: 9000,
                                onload: (r) => {
                                    if (r.status !== 200) { reject(new Error(`HTTP ${r.status}`)); return; }
                                    try { resolve(JSON.parse(r.responseText)); } catch (err) { reject(err); }
                                },
                                onerror: () => reject(new Error("Network error")),
                                ontimeout: () => reject(new Error("Timeout"))
                            });
                        });
                        const archives = Array.isArray(archRes?.archives) ? archRes.archives.slice(-3).reverse() : [];
                        for (const url of archives) {
                            if (parsedGames.length >= 220) break;
                            try {
                                const mData = await new Promise((resolve, reject) => {
                                    gmRequest({
                                        method: "GET", url,
                                        headers: { "Accept": "application/json" },
                                        timeout: 11000,
                                        onload: (r) => {
                                            if (r.status !== 200) { reject(new Error(`HTTP ${r.status}`)); return; }
                                            try { resolve(JSON.parse(r.responseText)); } catch (err) { reject(err); }
                                        },
                                        onerror: () => reject(new Error("Network error")),
                                        ontimeout: () => reject(new Error("Timeout"))
                                    });
                                });
                                const games = Array.isArray(mData?.games) ? mData.games : [];
                                for (let i = games.length - 1; i >= 0 && parsedGames.length < 220; i--) {
                                    const g = games[i];
                                    if (!g || (g.rules && g.rules !== "chess") || !g.pgn) continue;
                                    if (/\[SetUp\s+"1"\]/i.test(g.pgn) || /\[FEN\s+"/i.test(g.pgn)) continue;
                                    const isW = String(g.white?.username || "").toLowerCase() === uLow;
                                    const isB = String(g.black?.username || "").toLowerCase() === uLow;
                                    if (!isW && !isB) continue;
                                    const ecoM = g.pgn.match(/\[ECO\s+"([^"]+)"\]/i);
                                    const opM = g.pgn.match(/\[Opening\s+"([^"]+)"\]/i);
                                    const ecoUrlM = g.pgn.match(/\[ECOUrl\s+"([^"]+)"\]/i);
                                    const rawUrlName = (ecoUrlM?.[1] || g.eco || "").split("/openings/").pop()?.split("?")[0]?.replace(/-/g, " ") || "";
                                    parsedGames.push({
                                        side: isW ? "w" : "b",
                                        tokens: this.stripPgnMoves(g.pgn),
                                        eco: ecoM?.[1] || "",
                                        openingName: opM?.[1] || rawUrlName
                                    });
                                }
                            } catch (_) {}
                        }
                    } else if (site === "lichess") {
                        const uLow = user.toLowerCase();
                        const ndjson = await new Promise((resolve, reject) => {
                            gmRequest({
                                method: "GET",
                                url: `https://lichess.org/api/games/user/${encodeURIComponent(user)}?max=160&perfType=bullet,blitz,rapid,classical&pgnInJson=false&clocks=false&evals=false&opening=true`,
                                headers: { "Accept": "application/x-ndjson" },
                                timeout: 12000,
                                onload: (r) => r.status === 200 ? resolve(r.responseText || "") : reject(new Error(`HTTP ${r.status}`)),
                                onerror: () => reject(new Error("Network error")),
                                ontimeout: () => reject(new Error("Timeout"))
                            });
                        });
                        const lines = ndjson.split(/\r?\n/).filter(Boolean);
                        for (const ln of lines) {
                            try {
                                const g = JSON.parse(ln);
                                if (!g || (g.variant && g.variant !== "standard") || !g.moves) continue;
                                if (g.initialFen && g.initialFen !== "startpos") continue;
                                const wId = String(g.players?.white?.user?.id || g.players?.white?.user?.name || "").toLowerCase();
                                const bId = String(g.players?.black?.user?.id || g.players?.black?.user?.name || "").toLowerCase();
                                const isW = wId === uLow;
                                const isB = bId === uLow;
                                if (!isW && !isB) continue;
                                parsedGames.push({
                                    side: isW ? "w" : "b",
                                    tokens: String(g.moves).trim().split(/\s+/),
                                    eco: g.opening?.eco || "",
                                    openingName: g.opening?.name || ""
                                });
                            } catch (_) {}
                        }
                    }

                    const built = this.buildFromGames(parsedGames);
                    const key = this.getCacheKey(site, user);

                    if (built.posCount > 0) {
                        this.moves = built.moves;
                        this.movesByOp = built.movesByOp;
                        this.gamesCount = built.gamesCount;
                        this.posCount = built.posCount;
                        this.loadedKey = key;
                        const newToggles = {};
                        for (const op of require("chess/openings-repertoire.js").OPENING_CATALOG) {
                            const st = built.statsById[op.id];
                            newToggles[op.id] = { w: (st?.wCount || 0) > 0, b: (st?.bCount || 0) > 0 };
                        }
                        saveSetting("openingToggles", newToggles);
                        saveSetting("openingPlayerStats", {
                            user: site === "local" ? "Local History" : user,
                            site,
                            totalW: built.totalW,
                            totalB: built.totalB,
                            scannedGames: built.gamesCount,
                            byId: built.statsById
                        });
                        saveSetting("playerBookEnabled", true);
                        saveSetting("openingBook", true);
                        if (state.ui?.chkOpeningBook) state.ui.chkOpeningBook.checked = true;
                        this.statusState = { type: "loaded" };
                        openCache((_, db) => {
                            if (db) writeCache(db, key, { ...built, savedAt: Date.now() });
                        });
                    } else {
                        this.moves = null;
                        this.movesByOp = null;
                        this.gamesCount = 0;
                        this.posCount = 0;
                        this.loadedKey = "";
                        this.statusState = { type: "no_games" };
                    }
                } catch (err) {
                    this.moves = null;
                    this.movesByOp = null;
                    this.gamesCount = 0;
                    this.posCount = 0;
                    this.loadedKey = "";
                    this.statusState = { type: "failed", err: err?.message || "Error" };
                } finally {
                    this.loading = false;
                    require("chess/openings-repertoire.js").OpeningRepertoire.renderList();
                    require("chess/openings-repertoire.js").OpeningRepertoire.syncUi();
                }
            }
        };

        Object.assign(exports, {
            PlayerOpeningBook
        });
    });

    // --- module: chess/openings-repertoire.js ---
    __BC.define("chess/openings-repertoire.js", function (module, exports, require) {
        const { state, settings } = require("core/state.js");
        const { _pageWin, isCgSite, isHumanModeActive } = require("core/config.js");
        const { saveSetting } = require("core/storage.js");
        const { ChessMini } = require("chess/chess-mini.js");
        const { OpeningBook } = require("chess/openings-book.js");
        const { PlayerOpeningBook } = require("chess/player-openings.js");
        const eloToHumanPreset = (...args) => require("analysis/human-gradient.js").eloToHumanPreset(...args);
        const openModalOv = (...args) => require("ui/theme.js").openModalOv(...args);
        const closeModalOv = (...args) => require("ui/theme.js").closeModalOv(...args);
        const getPieceSvgs = () => require("features/game-history.js").PIECE_SVGS || {};
        const seeCapture = (...args) => require("engines/grader.js").seeCapture(...args);
        const { t, escapeHtml } = require("i18n/index.js");

        const START_BOARD64 = new ChessMini().b.slice();

        // --- COMPREHENSIVE OPENING REPERTOIRE & PLAYER OPENING BOOK ---
        const OPENING_CATALOG = [
            { id: "italian", name: "Italian Game", eco: "C50", cat: "e4", lines: ["1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3", "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. d3 Bc5 5. c3"] },
            { id: "giuoco_piano", name: "Giuoco Piano", eco: "C53", cat: "e4", lines: ["1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4 exd4 6. cxd4 Bb4+"] },
            { id: "two_knights", name: "Two Knights Defense", eco: "C55", cat: "e4", lines: ["1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Na5", "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. d4 exd4 5. O-O"] },
            { id: "evans_gambit", name: "Evans Gambit", eco: "C51", cat: "gambit", lines: ["1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. b4 Bxb4 5. c3 Ba5"] },
            { id: "ruy_lopez", name: "Ruy Lopez (Spanish)", eco: "C60", cat: "e4", lines: ["1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7", "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6 dxc6"] },
            { id: "berlin_defense", name: "Berlin Defense", eco: "C65", cat: "e4", lines: ["1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6 4. O-O Nxe4 5. d4 Nd6"] },
            { id: "scotch_game", name: "Scotch Game", eco: "C45", cat: "e4", lines: ["1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Nxd4 Bc5", "1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Nxd4 Nf6"] },
            { id: "scotch_gambit", name: "Scotch Gambit", eco: "C44", cat: "gambit", lines: ["1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Bc4 Bc5 5. c3"] },
            { id: "petrov", name: "Petrov's Defense", eco: "C42", cat: "e4", lines: ["1. e4 e5 2. Nf3 Nf6 3. Nxe5 d6 4. Nf3 Nxe4 5. d4 d5"] },
            { id: "philidor", name: "Philidor Defense", eco: "C41", cat: "e4", lines: ["1. e4 e5 2. Nf3 d6 3. d4 exd4 4. Nxd4 Nf6 5. Nc3"] },
            { id: "vienna_game", name: "Vienna Game", eco: "C25", cat: "e4", lines: ["1. e4 e5 2. Nc3 Nf6 3. Bc4 Nxe4 4. Qh5 Nd6", "1. e4 e5 2. Nc3 Nc6 3. Bc4 Nf6 4. d3"] },
            { id: "vienna_gambit", name: "Vienna Gambit", eco: "C29", cat: "gambit", lines: ["1. e4 e5 2. Nc3 Nf6 3. f4 d5 4. fxe5 Nxe4"] },
            { id: "bishops_opening", name: "Bishop's Opening", eco: "C23", cat: "e4", lines: ["1. e4 e5 2. Bc4 Nf6 3. d3 Nc6 4. Nf3", "1. e4 e5 2. Bc4 Bc5 3. Nf3 Nc6 4. c3"] },
            { id: "four_knights", name: "Four Knights Game", eco: "C47", cat: "e4", lines: ["1. e4 e5 2. Nf3 Nc6 3. Nc3 Nf6 4. Bb5 Bb4 5. O-O"] },
            { id: "ponziani", name: "Ponziani Opening", eco: "C44", cat: "e4", lines: ["1. e4 e5 2. Nf3 Nc6 3. c3 Nf6 4. d4"] },
            { id: "danish_gambit", name: "Danish Gambit", eco: "C21", cat: "gambit", lines: ["1. e4 e5 2. d4 exd4 3. c3 dxc3 4. Bc4 cxb2 5. Bxb2"] },
            { id: "center_game", name: "Center Game", eco: "C21", cat: "e4", lines: ["1. e4 e5 2. d4 exd4 3. Qxd4 Nc6 4. Qe3"] },
            { id: "kings_gambit", name: "King's Gambit", eco: "C30", cat: "gambit", lines: ["1. e4 e5 2. f4 exf4 3. Nf3 g5 4. h4 g4", "1. e4 e5 2. f4 Bc5 3. Nf3 d6 4. Nc3"] },
            { id: "latvian_gambit", name: "Latvian Gambit", eco: "C40", cat: "gambit", lines: ["1. e4 e5 2. Nf3 f5 3. Nxe5 Qf6 4. d4 d6"] },
            { id: "elephant_gambit", name: "Elephant Gambit", eco: "C40", cat: "gambit", lines: ["1. e4 e5 2. Nf3 d5 3. exd5 e4 4. Qe2"] },
            { id: "sicilian_open", name: "Sicilian Defense (Open)", eco: "B20", cat: "e4", lines: ["1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3", "1. e4 c5 2. Nf3 Nc6 3. d4 cxd4 4. Nxd4", "1. e4 c5 2. Nf3 e6 3. d4 cxd4 4. Nxd4"] },
            { id: "sicilian_najdorf", name: "Sicilian Najdorf", eco: "B90", cat: "e4", lines: ["1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Be3 e5"] },
            { id: "sicilian_dragon", name: "Sicilian Dragon", eco: "B70", cat: "e4", lines: ["1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 g6 6. Be3 Bg7"] },
            { id: "sicilian_scheveningen", name: "Sicilian Classical / Schev.", eco: "B80", cat: "e4", lines: ["1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 e6", "1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 Nc6"] },
            { id: "sicilian_sveshnikov", name: "Sicilian Sveshnikov", eco: "B33", cat: "e4", lines: ["1. e4 c5 2. Nf3 Nc6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 e5"] },
            { id: "sicilian_acc_dragon", name: "Sicilian Accel. Dragon", eco: "B35", cat: "e4", lines: ["1. e4 c5 2. Nf3 Nc6 3. d4 cxd4 4. Nxd4 g6 5. Nc3 Bg7"] },
            { id: "sicilian_taimanov", name: "Sicilian Taimanov / Kan", eco: "B44", cat: "e4", lines: ["1. e4 c5 2. Nf3 e6 3. d4 cxd4 4. Nxd4 Nc6 5. Nc3 Qc7", "1. e4 c5 2. Nf3 e6 3. d4 cxd4 4. Nxd4 a6"] },
            { id: "sicilian_alapin", name: "Sicilian Alapin", eco: "B22", cat: "e4", lines: ["1. e4 c5 2. c3 Nf6 3. e5 Nd5 4. d4", "1. e4 c5 2. c3 d5 3. exd5 Qxd5 4. d4"] },
            { id: "sicilian_closed", name: "Sicilian Closed / Grand Prix", eco: "B23", cat: "e4", lines: ["1. e4 c5 2. Nc3 Nc6 3. g3 g6 4. Bg2 Bg7", "1. e4 c5 2. Nc3 Nc6 3. f4 g6 4. Nf3"] },
            { id: "sicilian_rossolimo", name: "Sicilian Rossolimo / Moscow", eco: "B30", cat: "e4", lines: ["1. e4 c5 2. Nf3 Nc6 3. Bb5 g6", "1. e4 c5 2. Nf3 d6 3. Bb5+ Bd7"] },
            { id: "smith_morra", name: "Smith-Morra Gambit", eco: "B21", cat: "gambit", lines: ["1. e4 c5 2. d4 cxd4 3. c3 dxc3 4. Nxc3"] },
            { id: "french_defense", name: "French Defense", eco: "C00", cat: "e4", lines: ["1. e4 e6 2. d4 d5 3. Nc3 Nf6 4. Bg5 Be7", "1. e4 e6 2. d4 d5 3. Nc3 Bb4 4. e5 c5", "1. e4 e6 2. d4 d5 3. Nd2 Nf6 4. e5 Nfd7"] },
            { id: "french_advance", name: "French Advance / Exchange", eco: "C02", cat: "e4", lines: ["1. e4 e6 2. d4 d5 3. e5 c5 4. c3 Nc6", "1. e4 e6 2. d4 d5 3. exd5 exd5 4. Bd3"] },
            { id: "caro_kann", name: "Caro-Kann Defense", eco: "B10", cat: "e4", lines: ["1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Bf5", "1. e4 c6 2. d4 d5 3. e5 Bf5 4. Nf3 e6", "1. e4 c6 2. d4 d5 3. exd5 cxd5 4. c4 Nf6"] },
            { id: "scandinavian", name: "Scandinavian Defense", eco: "B01", cat: "e4", lines: ["1. e4 d5 2. exd5 Qxd5 3. Nc3 Qa5 4. d4", "1. e4 d5 2. exd5 Nf6 3. d4 Nxd5 4. Nf3"] },
            { id: "pirc_defense", name: "Pirc Defense", eco: "B07", cat: "e4", lines: ["1. e4 d6 2. d4 Nf6 3. Nc3 g6 4. Nf3 Bg7"] },
            { id: "modern_defense", name: "Modern Defense", eco: "B06", cat: "e4", lines: ["1. e4 g6 2. d4 Bg7 3. Nc3 d6 4. f4"] },
            { id: "alekhine", name: "Alekhine's Defense", eco: "B02", cat: "e4", lines: ["1. e4 Nf6 2. e5 Nd5 3. d4 d6 4. Nf3"] },
            { id: "owens_defense", name: "Owen's Defense", eco: "B00", cat: "e4", lines: ["1. e4 b6 2. d4 Bb7 3. Bd3 e6"] },
            { id: "nimzowitsch_defense", name: "Nimzowitsch Defense", eco: "B00", cat: "e4", lines: ["1. e4 Nc6 2. d4 d5 3. e5 Bf5"] },
            { id: "queens_gambit", name: "Queen's Gambit", eco: "D06", cat: "d4", lines: ["1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Be7", "1. d4 d5 2. c4 dxc4 3. Nf3 Nf6 4. e3"] },
            { id: "qgd", name: "Queen's Gambit Declined", eco: "D30", cat: "d4", lines: ["1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. cxd5 exd5 5. Bg5", "1. d4 d5 2. c4 e6 3. Nf3 Nf6 4. Nc3 Be7"] },
            { id: "slav_defense", name: "Slav Defense", eco: "D10", cat: "d4", lines: ["1. d4 d5 2. c4 c6 3. Nf3 Nf6 4. Nc3 dxc4 5. a4 Bf5", "1. d4 d5 2. c4 c6 3. Nf3 Nf6 4. Nc3 e6"] },
            { id: "tarrasch_defense", name: "Tarrasch Defense", eco: "D32", cat: "d4", lines: ["1. d4 d5 2. c4 e6 3. Nc3 c5 4. cxd5 exd5"] },
            { id: "albin_countergambit", name: "Albin Countergambit", eco: "D08", cat: "gambit", lines: ["1. d4 d5 2. c4 e5 3. dxe5 d4 4. Nf3 Nc6"] },
            { id: "london_system", name: "London System", eco: "D02", cat: "d4", lines: ["1. d4 d5 2. Bf4 Nf6 3. e3 e6 4. Nf3 c5", "1. d4 Nf6 2. Bf4 g6 3. e3 Bg7 4. Nf3", "1. d4 Nf6 2. Nf3 e6 3. Bf4 c5 4. e3"] },
            { id: "jobava_london", name: "Jobava London", eco: "D01", cat: "d4", lines: ["1. d4 d5 2. Nc3 Nf6 3. Bf4 e6 4. e3", "1. d4 Nf6 2. Nc3 d5 3. Bf4 c5"] },
            { id: "colle_system", name: "Colle System", eco: "D05", cat: "d4", lines: ["1. d4 d5 2. Nf3 Nf6 3. e3 e6 4. Bd3 c5 5. c3"] },
            { id: "trompowsky", name: "Trompowsky Attack", eco: "A45", cat: "d4", lines: ["1. d4 Nf6 2. Bg5 Ne4 3. Bf4 c5 4. f3", "1. d4 Nf6 2. Bg5 e6 3. e4 h6"] },
            { id: "torre_attack", name: "Torre Attack", eco: "A46", cat: "d4", lines: ["1. d4 Nf6 2. Nf3 e6 3. Bg5 c5 4. e3"] },
            { id: "veresov", name: "Richter-Veresov Attack", eco: "D01", cat: "d4", lines: ["1. d4 d5 2. Nc3 Nf6 3. Bg5 Bf5"] },
            { id: "catalan", name: "Catalan Opening", eco: "E01", cat: "d4", lines: ["1. d4 Nf6 2. c4 e6 3. g3 d5 4. Bg2 Be7 5. Nf3"] },
            { id: "nimzo_indian", name: "Nimzo-Indian Defense", eco: "E20", cat: "d4", lines: ["1. d4 Nf6 2. c4 e6 3. Nc3 Bb4 4. e3 O-O 5. Bd3", "1. d4 Nf6 2. c4 e6 3. Nc3 Bb4 4. Qc2 d5"] },
            { id: "queens_indian", name: "Queen's Indian Defense", eco: "E12", cat: "d4", lines: ["1. d4 Nf6 2. c4 e6 3. Nf3 b6 4. g3 Bb7 5. Bg2"] },
            { id: "bogo_indian", name: "Bogo-Indian Defense", eco: "E11", cat: "d4", lines: ["1. d4 Nf6 2. c4 e6 3. Nf3 Bb4+ 4. Bd2 Qe7"] },
            { id: "kings_indian", name: "King's Indian Defense", eco: "E60", cat: "d4", lines: ["1. d4 Nf6 2. c4 g6 3. Nc3 Bg7 4. e4 d6 5. Nf3 O-O", "1. d4 Nf6 2. Nf3 g6 3. c4 Bg7 4. g3 O-O"] },
            { id: "grunfeld", name: "Grünfeld Defense", eco: "D80", cat: "d4", lines: ["1. d4 Nf6 2. c4 g6 3. Nc3 d5 4. cxd5 Nxd5 5. e4 Nxc3"] },
            { id: "benoni", name: "Benoni Defense", eco: "A60", cat: "d4", lines: ["1. d4 Nf6 2. c4 c5 3. d5 e6 4. Nc3 exd5 5. cxd5 d6"] },
            { id: "benko_gambit", name: "Benko Gambit", eco: "A57", cat: "gambit", lines: ["1. d4 Nf6 2. c4 c5 3. d5 b5 4. cxb5 a6 5. bxa6 Bxa6"] },
            { id: "dutch_defense", name: "Dutch Defense", eco: "A80", cat: "d4", lines: ["1. d4 f5 2. g3 Nf6 3. Bg2 e6 4. Nf3", "1. d4 f5 2. c4 Nf6 3. g3 g6 4. Bg2 Bg7"] },
            { id: "budapest_gambit", name: "Budapest Gambit", eco: "A52", cat: "gambit", lines: ["1. d4 Nf6 2. c4 e5 3. dxe5 Ng4 4. Bf4 Nc6"] },
            { id: "old_indian", name: "Old Indian Defense", eco: "A53", cat: "d4", lines: ["1. d4 Nf6 2. c4 d6 3. Nc3 e5 4. Nf3"] },
            { id: "chigorin_defense", name: "Chigorin Defense", eco: "D07", cat: "d4", lines: ["1. d4 d5 2. c4 Nc6 3. Nc3 Nf6 4. Nf3"] },
            { id: "blackmar_diemer", name: "Blackmar-Diemer Gambit", eco: "D00", cat: "gambit", lines: ["1. d4 d5 2. e4 dxe4 3. Nc3 Nf6 4. f3"] },
            { id: "english_opening", name: "English Opening", eco: "A10", cat: "flank", lines: ["1. c4 e5 2. Nc3 Nf6 3. Nf3 Nc6 4. g3", "1. c4 c5 2. Nc3 Nc6 3. g3 g6 4. Bg2", "1. c4 Nf6 2. Nc3 e6 3. Nf3 d5 4. d4"] },
            { id: "reti_opening", name: "Réti Opening", eco: "A04", cat: "flank", lines: ["1. Nf3 d5 2. c4 d4 3. g3 Nc6 4. Bg2", "1. Nf3 d5 2. g3 Nf6 3. Bg2 c6 4. O-O"] },
            { id: "kings_indian_attack", name: "King's Indian Attack", eco: "A07", cat: "flank", lines: ["1. Nf3 d5 2. g3 Nf6 3. Bg2 e6 4. O-O Be7 5. d3", "1. e4 e6 2. d3 d5 3. Nd2 Nf6 4. Ngf3"] },
            { id: "nimzo_larsen", name: "Nimzo-Larsen Attack", eco: "A01", cat: "flank", lines: ["1. b3 e5 2. Bb2 Nc6 3. e3 d5 4. Bb5", "1. b3 d5 2. Bb2 Nf6 3. e3"] },
            { id: "birds_opening", name: "Bird's Opening", eco: "A02", cat: "flank", lines: ["1. f4 d5 2. Nf3 Nf6 3. e3 g6 4. b3"] },
            { id: "polish_orangutan", name: "Polish (Orangutan)", eco: "A00", cat: "flank", lines: ["1. b4 e5 2. Bb2 Bxb4 3. Bxe5 Nf6"] },
            { id: "benko_fianchetto", name: "King's Fianchetto (1. g3)", eco: "A00", cat: "flank", lines: ["1. g3 d5 2. Bg2 e5 3. d3 Nf6"] },
            { id: "van_geet", name: "Dunst / Van Geet (1. Nc3)", eco: "A00", cat: "flank", lines: ["1. Nc3 d5 2. e4 d4 3. Nce2 e5"] },
            { id: "stafford_gambit", name: "Stafford Gambit", eco: "C42", cat: "gambit", lines: ["1. e4 e5 2. Nf3 Nf6 3. Nxe5 Nc6 4. Nxc6 dxc6 5. d3 Bc5"] },
            { id: "englund_gambit", name: "Englund Gambit", eco: "A40", cat: "gambit", lines: ["1. d4 e5 2. dxe5 Nc6 3. Nf3 Qe7 4. Bf4 Qb4+ 5. Bd2 Qxb2"] },
            { id: "rousseau_gambit", name: "Rousseau Gambit", eco: "C50", cat: "gambit", lines: ["1. e4 e5 2. Nf3 Nc6 3. Bc4 f5 4. d3"] },
            { id: "blackburne_shilling", name: "Blackburne Shilling Gambit", eco: "C50", cat: "gambit", lines: ["1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4"] },
            { id: "halloween_gambit", name: "Halloween Gambit", eco: "C47", cat: "gambit", lines: ["1. e4 e5 2. Nf3 Nc6 3. Nc3 Nf6 4. Nxe5"] },
            { id: "tennison_gambit", name: "Tennison Gambit", eco: "A06", cat: "gambit", lines: ["1. Nf3 d5 2. e4 dxe4 3. Ng5 Nf6 4. d3", "1. e4 d5 2. Nf3 dxe4 3. Ng5 Nf6 4. d3"] },
            { id: "scholars_mate", name: "Wayward Queen / Scholar's", eco: "C20", cat: "gambit", lines: ["1. e4 e5 2. Qh5 Nc6 3. Bc4 g6 4. Qf3 Nf6 5. Ne2"] },
            { id: "fried_liver", name: "Fried Liver Attack", eco: "C57", cat: "gambit", lines: ["1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Na5"] },
            { id: "traxler", name: "Traxler Counterattack", eco: "C57", cat: "gambit", lines: ["1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 Bc5"] },
            { id: "nakhmanson_gambit", name: "Nakhmanson Gambit", eco: "C55", cat: "gambit", lines: ["1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. d4 exd4 5. O-O Nxe4 6. Re1"] },
            { id: "staunton_gambit", name: "Staunton Gambit", eco: "A83", cat: "gambit", lines: ["1. d4 f5 2. e4 fxe4 3. Nc3 Nf6 4. Bg5"] },
            { id: "icelandic_gambit", name: "Icelandic-Palme Gambit", eco: "B01", cat: "gambit", lines: ["1. e4 d5 2. exd5 Nf6 3. c4 e6 4. dxe6 Bxe6"] },
            {
                id: "alien_gambit", name: "Alien Gambit", eco: "B15", cat: "gambit", maxPly: 22,
                lines: [
                    "1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Nf6 5. Ng5 h6 6. Nxf7 Kxf7 7. Nf3 Kg8 8. Bc4+ e6 9. O-O Bd6 10. Re1",
                    "1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Nf6 5. Ng5 h6 6. Nxf7 Kxf7 7. Nf3 Bg4 8. Ne5+ Ke8 9. Nxg4 Nxg4 10. Qxg4",
                    "1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Nf6 5. Ng5 h6 6. Nxf7 Kxf7 7. Nf3 Bf5 8. Ne5+ Kg8 9. Bc4+ e6 10. g4 Be4 11. Bxe6+",
                    "1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Nf6 5. Ng5 h6 6. Nxf7 Kxf7 7. Nf3 e6 8. Ne5+ Kg8 9. Bd3",
                    "1. e4 c6 2. d4 d5 3. Nd2 dxe4 4. Nxe4 Nf6 5. Ng5 h6 6. Nxf7 Kxf7 7. Nf3 c5 8. Ne5+ Kg8 9. Bc4+ e6 10. c3"
                ]
            },
            {
                id: "martian_gambit", name: "Martian Gambit", eco: "B18", cat: "gambit", maxPly: 22,
                lines: [
                    "1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Bf5 5. Ng5 Bg6 6. N1f3 h6 7. Ne6 fxe6 8. Ne5 Bf7 9. Bc4 Nd7 10. Nxf7 Kxf7 11. Qg4",
                    "1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Bf5 5. Ng5 Bg6 6. N1f3 h6 7. Ne6 fxe6 8. Ne5 Bf5 9. g4 Bh7 10. Bd3 Bxd3 11. Qxd3",
                    "1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Bf5 5. Ng5 Bg6 6. N1f3 h6 7. Ne6 fxe6 8. Ne5 Bh7 9. Bd3 Bxd3 10. Qxd3",
                    "1. e4 c6 2. d4 d5 3. Nd2 dxe4 4. Nxe4 Bf5 5. Ng5 Bg6 6. N1f3 h6 7. Ne6 fxe6 8. Ne5 Bf5 9. g4 Be4 10. f3 Bh7 11. Bd3",
                    "1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Bf5 5. Ng5 Bg6 6. N1f3 h6 7. Ne6 fxe6 8. Ne5 Bf5 9. g4 Bh7 10. Bd3 Nf6 11. g5"
                ]
            }
        ];

        const OpeningRepertoire = {
            _built: false,
            movesByOp: {},
            seqsByOp: {},
            epdToOps: {},
            epdToMoveOps: {},
            _customSig: "",
            _customChainsIdx: [],
            _customEpdMap: {},
            activeCat: "all",
            activeTab: "catalog",
            _builder: {
                editingId: null,
                name: "",
                side: "w",
                flipped: false,
                moves: [],
                selectedSq: null,
                status: "",
                statusTone: ""
            },

            stripTokens(str) {
                let s = String(str || "")
                    .replace(/\[[^\]]*\]\s*/g, " ")
                    .replace(/\{[\s\S]*?\}/g, " ")
                    .replace(/;[^\r\n]*/g, " ");
                let prev;
                do {
                    prev = s;
                    s = s.replace(/\([^()]*\)/g, " ");
                } while (s !== prev);
                return s
                    .replace(/\$\d+/g, " ")
                    .replace(/\d+\.+/g, " ")
                    .trim()
                    .split(/\s+/)
                    .filter(tok => tok && !/^(1-0|0-1|1\/2-1\/2|½-½|\*)$/.test(tok));
            },

            _compileLineSteps(lineStr, maxPlies = 40) {
                const toks = this.stripTokens(lineStr);
                const cm = new ChessMini();
                const steps = [];
                for (let ply = 0; ply < toks.length && ply < maxPlies; ply++) {
                    const tok = toks[ply];
                    const beforeFen = cm.fen();
                    const beforeKey = OpeningBook.epdKey(beforeFen);
                    const beforeBoard = cm.b.slice();
                    const side = cm.turn;
                    const legals = cm.genLegalMoves();
                    const ok = /^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(tok)
                        ? cm.moveUCI(tok.toLowerCase())
                        : cm.moveSAN(tok);
                    if (!ok) break;
                    const afterFen = cm.fen();
                    const afterBoard = afterFen.split(" ")[0];
                    let matchedMove = null;
                    for (const lm of legals) {
                        const probe = new ChessMini(beforeFen);
                        probe.commitMove(lm);
                        if (probe.fen().split(" ")[0] === afterBoard) {
                            matchedMove = lm;
                            break;
                        }
                    }
                    if (!matchedMove) break;
                    const uci = matchedMove.from + matchedMove.to + (matchedMove.promotion || "");
                    let san = tok;
                    if (/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(tok)) {
                        try { san = new ChessMini(beforeFen).uciToSAN(uci); } catch (_) { san = tok; }
                    }
                    const isCapStep = Boolean(
                        beforeBoard[matchedMove.toIdx] !== "." ||
                        (matchedMove.piece === "p" && (matchedMove.fromIdx % 8) !== (matchedMove.toIdx % 8))
                    );
                    steps.push({
                        ply,
                        side,
                        uci,
                        san,
                        isCapture: isCapStep,
                        fromIdx: matchedMove.fromIdx,
                        toIdx: matchedMove.toIdx,
                        pieceChar: beforeBoard[matchedMove.fromIdx],
                        beforeKey,
                        beforeBoard,
                        afterKey: OpeningBook.epdKey(afterFen)
                    });
                }
                return steps;
            },

            initIndex() {
                if (this._built) return;
                this._built = true;
                this.movesByOp = {};
                this.seqsByOp = {};
                this.epdToOps = {};
                this.epdToMoveOps = {};

                for (const op of OPENING_CATALOG) {
                    const opMap = {};
                    const opSeqs = [];
                    this.movesByOp[op.id] = opMap;
                    this.seqsByOp[op.id] = opSeqs;
                    for (const line of op.lines) {
                        const steps = this._compileLineSteps(line, 40);
                        if (!steps.length) continue;
                        opSeqs.push(steps);
                        for (const st of steps) {
                            if (st.beforeKey) {
                                if (!opMap[st.beforeKey]) opMap[st.beforeKey] = [];
                                if (!opMap[st.beforeKey].some(m => m.uci === st.uci)) {
                                    opMap[st.beforeKey].push({ uci: st.uci, san: st.san });
                                }
                                if (!this.epdToMoveOps[st.beforeKey]) this.epdToMoveOps[st.beforeKey] = new Set();
                                this.epdToMoveOps[st.beforeKey].add(op);
                            }
                            if (st.afterKey) {
                                if (!this.epdToOps[st.afterKey]) this.epdToOps[st.afterKey] = [];
                                const existing = this.epdToOps[st.afterKey].find(x => x.opId === op.id);
                                if (!existing) this.epdToOps[st.afterKey].push({ opId: op.id, ply: st.ply + 1 });
                                else if (st.ply + 1 > existing.ply) existing.ply = st.ply + 1;
                            }
                        }
                    }
                }
            },

            getCustomChains() {
                return Array.isArray(settings.customOpeningChains) ? settings.customOpeningChains : [];
            },

            ensureCustomChainsIndex() {
                const chains = this.getCustomChains();
                const sig = JSON.stringify(chains.map(c => [c.id, c.name, c.line, c.w !== false, c.b !== false]));
                if (sig === this._customSig) return;
                this._customSig = sig;
                this._customChainsIdx = [];
                this._customEpdMap = {};
                for (const ch of chains) {
                    if (!ch || !ch.line) continue;
                    const steps = this._compileLineSteps(ch.line, 40);
                    if (!steps.length) continue;
                    const entry = {
                        id: ch.id,
                        name: ch.name || "Custom Chain",
                        line: ch.line,
                        w: ch.w !== false,
                        b: ch.b !== false,
                        maxPly: steps.length,
                        seqs: [steps]
                    };
                    this._customChainsIdx.push(entry);
                    for (const st of steps) {
                        if (!st.beforeKey) continue;
                        if (!this._customEpdMap[st.beforeKey]) this._customEpdMap[st.beforeKey] = [];
                        this._customEpdMap[st.beforeKey].push({ chain: entry, uci: st.uci, san: st.san });
                    }
                }
            },

            _pickClosestFromSources(sources, side, ply, curBoard, legalSet, curFen = null) {
                const pVals = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
                const isEnemyCh = (ch) => ch !== "." && (side === "w" ? ch === ch.toLowerCase() : ch === ch.toUpperCase());
                const isOwnCh = (ch) => ch !== "." && (side === "w" ? ch === ch.toUpperCase() : ch === ch.toLowerCase());
                const isSafeForcedMove = (st) => {
                    if (!curFen) return true;
                    try {
                        const cmProbe = new ChessMini(curFen);
                        if (!cmProbe.moveUCI(st.uci)) return false;
                        const bAfter = cmProbe.b;
                        const oppIsW = (side === "b");
                        const pLow = st.pieceChar.toLowerCase();
                        const destCur = curBoard[st.toIdx];
                        const capVal = destCur !== "." ? (pVals[destCur.toLowerCase()] || 0) : (st.isCapture ? 1 : 0);
                        if (pLow !== "k") {
                            const destSee = seeCapture(bAfter, st.toIdx, oppIsW);
                            const netLoss = destSee - capVal;
                            if (pLow === "p" ? netLoss >= 2 : netLoss >= 1) return false;
                        }
                        for (let idx = 0; idx < 64; idx++) {
                            if (idx === st.toIdx) continue;
                            const ch = bAfter[idx];
                            if (!isOwnCh(ch)) continue;
                            if ((pVals[ch.toLowerCase()] || 0) < 3) continue;
                            const seeAfter = seeCapture(bAfter, idx, oppIsW);
                            if (seeAfter - capVal >= 2) {
                                const seeBefore = curBoard[idx] === ch ? seeCapture(curBoard, idx, oppIsW) : 0;
                                if (seeAfter > seeBefore) return false;
                            }
                        }
                        return true;
                    } catch (_) {
                        return false;
                    }
                };

                let bestScore = -Infinity;
                let tied = [];
                for (const src of sources) {
                    const seqList = src.seqs || [];
                    for (const steps of seqList) {
                        if (!steps.length || ply >= steps.length + 2) continue;
                        const candPlies = [];
                        if (ply < steps.length && steps[ply].side === side && legalSet.has(steps[ply].uci)) {
                            candPlies.push(ply);
                        } else {
                            for (let delta = 1; delta <= 2; delta++) {
                                for (const p of [ply + delta, ply - delta]) {
                                    if (p < 0 || p >= steps.length) continue;
                                    const st = steps[p];
                                    if (st.side !== side || !legalSet.has(st.uci)) continue;
                                    if (curBoard[st.fromIdx] !== st.pieceChar) continue;
                                    if (p < ply && curBoard[st.toIdx] === st.pieceChar) continue;
                                    candPlies.push(p);
                                }
                                if (candPlies.length) break;
                            }
                        }
                        for (const p of candPlies) {
                            const st = steps[p];
                            if (curBoard[st.fromIdx] !== st.pieceChar) continue;
                            const destCur = curBoard[st.toIdx];
                            const isEpCand = st.pieceChar.toLowerCase() === "p" && (st.fromIdx % 8) !== (st.toIdx % 8) && destCur === ".";
                            if (st.isCapture && destCur === "." && !isEpCand) continue;
                            if (!st.isCapture && destCur !== ".") continue;

                            const refB = st.beforeBoard;
                            let oppMovedInRef = 0, oppMatched = 0, oppMismatched = 0;
                            let score = 0;
                            for (let sq = 0; sq < 64; sq++) {
                                const c = curBoard[sq];
                                const r = refB[sq];
                                const s0 = START_BOARD64[sq];
                                if (isEnemyCh(r) && r !== s0) {
                                    oppMovedInRef++;
                                    if (c === r) oppMatched++;
                                    else oppMismatched++;
                                } else if (isEnemyCh(s0) && r === "." && c === s0) {
                                    oppMismatched++;
                                }
                                if (c !== "." && c === r) {
                                    if (s0 === c) score += 1;
                                    else {
                                        const isOurs = side === "w" ? (c === c.toUpperCase()) : (c === c.toLowerCase());
                                        score += isOurs ? 6 : 7;
                                    }
                                } else if (c !== r && r !== "." && s0 === r) {
                                    score -= 1;
                                }
                            }
                            if (oppMovedInRef >= 2 && oppMatched === 0) continue;
                            if (oppMovedInRef >= 2 && oppMismatched >= oppMovedInRef + 2 && oppMatched < Math.ceil(oppMovedInRef * 0.5)) continue;
                            if (!isSafeForcedMove(st)) continue;

                            score -= Math.abs(p - ply) * 4;
                            score += Math.min(4, steps.length - 1 - p) * 0.4;
                            if (score > bestScore + 0.5) {
                                bestScore = score;
                                tied = [{ uci: st.uci, san: st.san, name: src.name, isCustom: Boolean(src.isCustom), score }];
                            } else if (Math.abs(score - bestScore) <= 0.5) {
                                tied.push({ uci: st.uci, san: st.san, name: src.name, isCustom: Boolean(src.isCustom), score });
                            }
                        }
                    }
                }
                if (!tied.length) return null;
                return tied[Math.floor(Math.random() * tied.length)];
            },

            classifyGame(tokens, eco = "", openingName = "") {
                this.initIndex();
                const cm = new ChessMini();
                let bestCands = [];
                const maxP = Math.min(14, tokens.length);

                for (let p = 0; p < maxP; p++) {
                    if (!cm.moveSAN(tokens[p])) break;
                    const k = OpeningBook.epdKey(cm.fen());
                    const hits = k ? this.epdToOps[k] : null;
                    if (hits && hits.length) {
                        const plyNow = p + 1;
                        if (plyNow >= 2 || hits.length === 1) {
                            bestCands = hits.map(h => h.opId);
                        }
                    }
                }

                const nameLow = String(openingName || "").toLowerCase().replace(/[-_:]/g, " ");
                const ecoLow = String(eco || "").trim().toUpperCase();
                const matchByMeta = (pool) => {
                    if (nameLow) {
                        let bestOp = null, bestScore = 0;
                        for (const op of pool) {
                            const words = op.name.toLowerCase().replace(/[()\/'.-]/g, " ").split(/\s+/).filter(w => w.length >= 3 && !/^(the|and|game|defense|opening|attack|system|gambit|open|closed)$/.test(w));
                            let sc = 0;
                            for (const w of words) {
                                if (nameLow.includes(w)) sc += w.length;
                            }
                            if (sc > bestScore) { bestScore = sc; bestOp = op.id; }
                        }
                        if (bestOp) return bestOp;
                    }
                    if (ecoLow) {
                        const ecoHit = pool.find(op => op.eco === ecoLow);
                        if (ecoHit) return ecoHit.id;
                    }
                    return null;
                };

                if (bestCands.length === 1) return bestCands[0];
                if (bestCands.length > 1) {
                    const candPool = OPENING_CATALOG.filter(op => bestCands.includes(op.id));
                    const metaHit = matchByMeta(candPool);
                    if (metaHit) return metaHit;
                    return bestCands[0];
                }
                const globalHit = matchByMeta(OPENING_CATALOG);
                return globalHit || null;
            },

            isPlayerModeActive() {
                return Boolean(settings.playerBookEnabled && settings.openingPlayerStats && settings.openingPlayerStats.byId);
            },

            getToggle(opId) {
                const entry = settings.openingToggles?.[opId];
                return {
                    w: entry ? (entry.w !== false) : true,
                    b: entry ? (entry.b !== false) : true
                };
            },

            setToggle(opId, side, on) {
                const cur = this.getToggle(opId);
                const next = { ...(settings.openingToggles || {}), [opId]: { w: side === "w" ? Boolean(on) : cur.w, b: side === "b" ? Boolean(on) : cur.b } };
                saveSetting("openingToggles", next);
            },

            setAllToggles(wVal, bVal) {
                if (wVal === true && bVal === true) {
                    saveSetting("openingToggles", {});
                } else {
                    const next = {};
                    for (const op of OPENING_CATALOG) {
                        const cur = this.getToggle(op.id);
                        next[op.id] = {
                            w: wVal === null ? cur.w : Boolean(wVal),
                            b: bVal === null ? cur.b : Boolean(bVal)
                        };
                    }
                    saveSetting("openingToggles", next);
                }
                this.renderList();
                this.syncUi();
            },

            toggleSideAll(side) {
                let onCount = 0;
                for (const op of OPENING_CATALOG) {
                    if (this.getToggle(op.id)[side]) onCount++;
                }
                const nextVal = onCount <= OPENING_CATALOG.length / 2;
                if (side === "w") this.setAllToggles(nextVal, null);
                else this.setAllToggles(null, nextVal);
            },

            getCounts() {
                let wOn = 0, bOn = 0, cwOn = 0, cbOn = 0;
                for (const op of OPENING_CATALOG) {
                    const tg = this.getToggle(op.id);
                    if (tg.w) wOn++;
                    if (tg.b) bOn++;
                }
                const chains = this.getCustomChains();
                for (const ch of chains) {
                    if (ch.w !== false) cwOn++;
                    if (ch.b !== false) cbOn++;
                }
                return { wOn, bOn, total: OPENING_CATALOG.length, cwOn, cbOn, cTotal: chains.length };
            },

            fmtPct(pct) {
                const p = Number(pct) || 0;
                if (p <= 0) return "1%";
                if (p >= 10) return `${Math.round(p)}%`;
                return `${p.toFixed(1).replace(/\.0$/, "")}%`;
            },

            pickMove(fen) {
                if (!fen || !settings.openingBook || settings.searchMoves?.trim()) return null;
                if (settings.customBookEnabled) {
                    if (!OpeningBook.customLoaded) OpeningBook.ensureCustomLoaded();
                    const customHit = OpeningBook.pickCustomMove(fen);
                    if (customHit && customHit.uci) {
                        return {
                            uci: customHit.uci,
                            san: customHit.san,
                            label: `${t("customBookShort")} (${customHit.san})`,
                            sourceKey: "__book__",
                            tag: "CUSTOM-BOOK"
                        };
                    }
                }
                this.initIndex();
                this.ensureCustomChainsIndex();

                const parts = String(fen).trim().split(/\s+/);
                const side = parts[1] || "w";
                const moveNum = parseInt(parts[5], 10) || 1;
                const ply = (moveNum - 1) * 2 + (side === "b" ? 1 : 0);
                const forceOn = Boolean(settings.forceOpening);

                let maxBookPly = forceOn ? 40 : 16;
                if (!forceOn && isHumanModeActive()) {
                    const hp = settings.autoSkill
                        ? (eloToHumanPreset(state._activeAutoSkillElo || settings.autoSkillAvg).name)
                        : (settings.humanPreset || "master");
                    if (hp === "beginner") maxBookPly = 4;
                    else if (hp === "novice") maxBookPly = 6;
                    else if (hp === "casual") maxBookPly = 8;
                    else if (hp === "intermediate") maxBookPly = 10;
                    else if (hp === "club") maxBookPly = 12;
                    else maxBookPly = 14;
                }
                const k = OpeningBook.epdKey(fen);
                if (!k) return null;
                const moveOpsAtPos = this.epdToMoveOps[k];
                if (moveOpsAtPos) {
                    for (const op of moveOpsAtPos) {
                        if (op.maxPly && (this.getToggle(op.id)[side]) && op.maxPly > maxBookPly) {
                            maxBookPly = op.maxPly;
                        }
                    }
                }
                const enabledChains = this._customChainsIdx.filter(ch => ch[side]);
                if (enabledChains.length && !forceOn) {
                    const maxChainPly = Math.max(...enabledChains.map(c => c.maxPly || 0));
                    if (maxChainPly > maxBookPly) maxBookPly = maxChainPly;
                }
                if (ply > maxBookPly) return null;

                let cm;
                try { cm = new ChessMini(fen); } catch (_) { return null; }
                const legals = cm.genLegalMoves();
                const legalSet = new Set(legals.map(m => m.from + m.to + (m.promotion || "")));
                const isLegal = (uci) => uci && uci.length >= 4 && legalSet.has(uci);

                // 1) Exact match in enabled Custom Opening Chains takes priority over catalog openings.
                const chainHits = this._customEpdMap[k];
                if (chainHits && chainHits.length) {
                    const validChainHits = chainHits.filter(h => h.chain[side] && isLegal(h.uci));
                    if (validChainHits.length) {
                        const picked = validChainHits[Math.floor(Math.random() * validChainHits.length)];
                        state._enteredEnabledOpening = true;
                        return {
                            uci: picked.uci,
                            san: picked.san,
                            label: `${picked.chain.name} (${picked.san})`,
                            sourceKey: "__book__",
                            tag: "CHAIN"
                        };
                    }
                }

                const playerActive = this.isPlayerModeActive();
                const pStats = settings.openingPlayerStats?.byId || {};
                const pMovesByOp = PlayerOpeningBook.movesByOp || {};
                const counts = this.getCounts();
                const enabledSideCount = side === "w" ? counts.wOn : counts.bOn;
                if (enabledSideCount === 0 && enabledChains.length === 0 && !playerActive) return null;
                const playerHasExactPosMoves = Boolean(playerActive && Array.isArray(PlayerOpeningBook.moves?.[k]) && PlayerOpeningBook.moves[k].length > 0);

                const moveAcc = {};
                const addWeight = (uci, san, w, opObj, pctVal) => {
                    if (!isLegal(uci) || w <= 0) return;
                    if (!moveAcc[uci]) moveAcc[uci] = { uci, san: san || uci, weight: 0, bestOp: opObj, bestOpW: -1, pctVal };
                    moveAcc[uci].weight += w;
                    if (w > moveAcc[uci].bestOpW) {
                        moveAcc[uci].bestOpW = w;
                        moveAcc[uci].bestOp = opObj;
                        moveAcc[uci].pctVal = pctVal;
                    }
                };

                const candOps = playerActive ? OPENING_CATALOG : (this.epdToMoveOps[k] || null);
                if (candOps) {
                    for (const op of candOps) {
                        const tg = this.getToggle(op.id);
                        if (!tg[side]) continue;

                        const st = pStats[op.id];
                        const rawPct = side === "w" ? (st?.wPct || 0) : (st?.bPct || 0);
                        const opWeight = playerActive ? (rawPct > 0 ? rawPct : 1.0) : 1.0;

                        const pEntries = playerActive ? (pMovesByOp[op.id]?.[k] || null) : null;
                        if (Array.isArray(pEntries) && pEntries.length) {
                            const validP = pEntries.filter(item => isLegal(item[0]));
                            if (validP.length) {
                                const totC = validP.reduce((s, it) => s + Math.max(1, it[2] || 1), 0) || 1;
                                for (const item of validP) {
                                    addWeight(item[0], item[1], opWeight * (Math.max(1, item[2] || 1) / totC), op, rawPct);
                                }
                                continue;
                            }
                        }

                        if (!playerHasExactPosMoves) {
                            const cEntries = this.movesByOp[op.id]?.[k];
                            if (Array.isArray(cEntries) && cEntries.length) {
                                const validC = cEntries.filter(e => isLegal(e.uci));
                                if (validC.length) {
                                    const share = opWeight / validC.length;
                                    for (const item of validC) {
                                        addWeight(item.uci, item.san, share, op, rawPct);
                                    }
                                }
                            }
                        }
                    }
                }


                const pool = Object.values(moveAcc);
                if (pool.length) {
                    state._enteredEnabledOpening = true;
                    const totalW = pool.reduce((s, x) => s + x.weight, 0) || 1;
                    let r = Math.random() * totalW;
                    let picked = pool[0];
                    for (const item of pool) {
                        r -= item.weight;
                        if (r <= 0) { picked = item; break; }
                    }
                    const opName = picked.bestOp?.name || t("grade_book");
                    const lbl = playerActive
                        ? `${t("playerBookShort")} · ${opName} (${this.fmtPct(picked.pctVal || 1)})`
                        : `${opName} (${picked.san})`;
                    return {
                        uci: picked.uci,
                        san: picked.san,
                        label: lbl,
                        sourceKey: "__book__",
                        tag: playerActive ? "PLAYER-BOOK" : "BOOK"
                    };
                }

                if (playerActive && PlayerOpeningBook.moves && (!this.epdToOps[k] || ply <= 4 || state._enteredEnabledOpening || playerHasExactPosMoves)) {
                    const pHit = PlayerOpeningBook.pickMove(fen);
                    if (pHit && pHit.uci) {
                        state._enteredEnabledOpening = true;
                        return {
                            uci: pHit.uci,
                            san: pHit.san,
                            label: `${t("playerBookShort")} (${pHit.san})`,
                            sourceKey: "__book__",
                            tag: "PLAYER-BOOK"
                        };
                    }
                }

                // Force Opening mode: stay in the closest matching enabled chain/opening until it runs out or becomes illegal.
                if (forceOn) {
                    if (enabledChains.length) {
                        const chainSrcs = enabledChains.map(c => ({ name: c.name, seqs: c.seqs, isCustom: true }));
                        const closestChain = this._pickClosestFromSources(chainSrcs, side, ply, cm.b, legalSet, fen);
                        if (closestChain) {
                            state._enteredEnabledOpening = true;
                            return {
                                uci: closestChain.uci,
                                san: closestChain.san,
                                label: `${closestChain.name} (${closestChain.san})`,
                                sourceKey: "__book__",
                                tag: "CHAIN*"
                            };
                        }
                    }
                    if (enabledSideCount > 0) {
                        const opSrcs = OPENING_CATALOG
                            .filter(op => this.getToggle(op.id)[side] && this.seqsByOp[op.id]?.length)
                            .map(op => ({ name: op.name, seqs: this.seqsByOp[op.id], isCustom: false }));
                        const closestOp = this._pickClosestFromSources(opSrcs, side, ply, cm.b, legalSet, fen);
                        if (closestOp) {
                            state._enteredEnabledOpening = true;
                            return {
                                uci: closestOp.uci,
                                san: closestOp.san,
                                label: `${closestOp.name} (${closestOp.san})`,
                                sourceKey: "__book__",
                                tag: "FORCE-OPEN"
                            };
                        }
                    }
                    return null;
                }

                if (playerActive && PlayerOpeningBook.moves && (!this.epdToOps[k] || ply <= 4 || state._enteredEnabledOpening)) {
                    const pHit = PlayerOpeningBook.pickMove(fen);
                    if (pHit && pHit.uci) {
                        return {
                            uci: pHit.uci,
                            san: pHit.san,
                            label: `${t("playerBookShort")} (${pHit.san})`,
                            sourceKey: "__book__",
                            tag: "PLAYER-BOOK"
                        };
                    }
                }

                const mostlyAllOn = enabledSideCount >= Math.floor(OPENING_CATALOG.length * 0.85);
                if (mostlyAllOn || (ply >= 4 && state._enteredEnabledOpening)) {
                    const bHit = OpeningBook.pickMove(fen);
                    if (bHit && bHit.uci) {
                        return {
                            uci: bHit.uci,
                            san: bHit.san,
                            label: `${t("grade_book")} (${bHit.san})`,
                            sourceKey: "__book__",
                            tag: "BOOK"
                        };
                    }
                }
                return null;
            },

            renderList() {
                const sh = state.shadow;
                if (!sh) return;
                const listEl = sh.getElementById("openingsCatalogList");
                if (!listEl) return;

                const playerActive = this.isPlayerModeActive();
                const pById = settings.openingPlayerStats?.byId || {};
                const cat = this.activeCat || "all";
                let items = OPENING_CATALOG.filter(op => cat === "all" || op.cat === cat);

                if (playerActive) {
                    items = items.slice().sort((a, b) => {
                        const ta = this.getToggle(a.id), tb = this.getToggle(b.id);
                        const aOn = (ta.w || ta.b) ? 1 : 0;
                        const bOn = (tb.w || tb.b) ? 1 : 0;
                        if (aOn !== bOn) return bOn - aOn;
                        const sa = pById[a.id], sb = pById[b.id];
                        const pa = (ta.w ? (sa?.wPct || 0) : 0) + (ta.b ? (sa?.bPct || 0) : 0);
                        const pb = (tb.w ? (sb?.wPct || 0) : 0) + (tb.b ? (sb?.bPct || 0) : 0);
                        return pb - pa;
                    });
                }

                listEl.innerHTML = items.map(op => {
                    const tg = this.getToggle(op.id);
                    const anyOn = tg.w || tg.b;
                    const st = pById[op.id];
                    let pctHtml = "";
                    if (playerActive && anyOn) {
                        const wBadge = tg.w ? `<span class="op-pct op-pct-w" title="White Frequency">W ${this.fmtPct(st?.wPct || 0)}</span>` : "";
                        const bBadge = tg.b ? `<span class="op-pct op-pct-b" title="Black Frequency">B ${this.fmtPct(st?.bPct || 0)}</span>` : "";
                        pctHtml = `<div class="op-pct-wrap">${wBadge}${bBadge}</div>`;
                    }
                    return `
                        <div class="op-row ${anyOn ? "on" : "off"}" data-opid="${op.id}">
                            <div class="op-info">
                                <div class="op-name">${escapeHtml(op.name)}</div>
                                <div class="op-meta">${escapeHtml(op.eco)} · ${escapeHtml(op.lines[0])}</div>
                            </div>
                            <div class="op-right">
                                ${pctHtml}
                                <button type="button" class="op-ctog op-wtog ${tg.w ? "on" : ""}" data-opside="w" data-op="${op.id}" title="Play as White">W</button>
                                <button type="button" class="op-ctog op-btog ${tg.b ? "on" : ""}" data-opside="b" data-op="${op.id}" title="Play as Black">B</button>
                            </div>
                        </div>
                    `;
                }).join("");

                listEl.querySelectorAll(".op-ctog").forEach(btn => {
                    btn.onclick = () => {
                        const opId = btn.dataset.op;
                        const side = btn.dataset.opside;
                        if (!opId || (side !== "w" && side !== "b")) return;
                        const cur = this.getToggle(opId);
                        this.setToggle(opId, side, !cur[side]);
                        this.updateRowDom(opId);
                        this.syncUi();
                    };
                });
            },

            updateRowDom(opId) {
                const sh = state.shadow;
                if (!sh) return;
                const row = sh.querySelector(`#openingsCatalogList .op-row[data-opid="${opId}"]`);
                if (!row) return;
                const tg = this.getToggle(opId);
                const anyOn = tg.w || tg.b;
                row.classList.toggle("on", anyOn);
                row.classList.toggle("off", !anyOn);
                const wBtn = row.querySelector('.op-wtog');
                const bBtn = row.querySelector('.op-btog');
                if (wBtn) wBtn.classList.toggle("on", tg.w);
                if (bBtn) bBtn.classList.toggle("on", tg.b);

                const rightEl = row.querySelector(".op-right");
                if (!rightEl) return;
                const oldPct = rightEl.querySelector(".op-pct-wrap");
                if (oldPct) oldPct.remove();

                if (this.isPlayerModeActive() && anyOn) {
                    const st = settings.openingPlayerStats?.byId?.[opId];
                    const wrap = document.createElement("div");
                    wrap.className = "op-pct-wrap";
                    wrap.innerHTML = (tg.w ? `<span class="op-pct op-pct-w" title="White Frequency">W ${this.fmtPct(st?.wPct || 0)}</span>` : "") +
                                     (tg.b ? `<span class="op-pct op-pct-b" title="Black Frequency">B ${this.fmtPct(st?.bPct || 0)}</span>` : "");
                    rightEl.insertBefore(wrap, rightEl.firstChild);
                }
            },

            syncUi() {
                this.ensureCustomChainsIndex();
                const sh = state.shadow;
                if (!sh) return;
                const counts = this.getCounts();
                const playerActive = this.isPlayerModeActive();
                const pStats = settings.openingPlayerStats;

                const btn = sh.getElementById("btnOpenings");
                if (btn) {
                    const cSuffix = counts.cTotal > 0 ? ` +${counts.cTotal}C` : "";
                    if (playerActive && pStats?.user) {
                        btn.textContent = `${pStats.user} (${counts.wOn}W/${counts.bOn}B${cSuffix})`;
                    } else if (counts.wOn === counts.total && counts.bOn === counts.total) {
                        btn.textContent = `${t("openingsAllOn")} (${counts.total})${cSuffix}`;
                    } else {
                        btn.textContent = `${counts.wOn}W / ${counts.bOn}B${cSuffix}`;
                    }
                }
                const chkForcePanel = sh.getElementById("chkForceOpening");
                if (chkForcePanel) chkForcePanel.checked = Boolean(settings.forceOpening);
                const chkForceModal = sh.getElementById("chkOpeningsForce");
                if (chkForceModal) chkForceModal.checked = Boolean(settings.forceOpening);
                const tabCat = sh.getElementById("opTabCatalog");
                const tabCh = sh.getElementById("opTabChains");
                const paneCat = sh.getElementById("opPaneCatalog");
                const paneCh = sh.getElementById("opPaneChains");
                const onChainsTab = this.activeTab === "chains";
                if (tabCat) tabCat.classList.toggle("active", !onChainsTab);
                if (tabCh) {
                    tabCh.classList.toggle("active", onChainsTab);
                    tabCh.textContent = counts.cTotal > 0 ? `${t("opTabChains")} (${counts.cTotal})` : t("opTabChains");
                }
                if (paneCat) paneCat.style.display = onChainsTab ? "none" : "flex";
                if (paneCh) paneCh.style.display = onChainsTab ? "flex" : "none";

                const siteSel = sh.getElementById("selOpeningsPlayerSite");
                const userInp = sh.getElementById("inpOpeningsPlayerUser");
                const clearBtn = sh.getElementById("btnOpeningsPlayerClear");
                const statusLbl = sh.getElementById("lblOpeningsPlayerStatus");
                if (siteSel && siteSel.value !== (settings.playerBookSite || "chesscom")) {
                    siteSel.value = settings.playerBookSite || "chesscom";
                }
                if (userInp) {
                    userInp.disabled = ((settings.playerBookSite || "chesscom") === "local");
                    if (document.activeElement !== userInp && sh.activeElement !== userInp) {
                        userInp.value = settings.playerBookUser || "";
                    }
                }
                if (clearBtn) clearBtn.style.display = playerActive ? "inline-flex" : "none";

                if (statusLbl) {
                    const st = PlayerOpeningBook.statusState;
                    if (st) {
                        if (st.type === "no_user") statusLbl.textContent = t("pbErrNoUser");
                        else if (st.type === "scanning_local") statusLbl.textContent = t("pbScanningLocal");
                        else if (st.type === "scanning_user") statusLbl.textContent = `${t("pbScanningUser")} ${st.user} (${st.site})...`;
                        else if (st.type === "no_games") statusLbl.textContent = t("pbNoGames");
                        else if (st.type === "failed") statusLbl.textContent = `${t("pbScanFailed")} (${st.err})`;
                        else if (st.type === "no_detect") statusLbl.textContent = t("pbErrDetect");
                        else if (st.type === "loaded" && playerActive && pStats) {
                            statusLbl.textContent = `${t("openingsEmulating")}: ${pStats.user} (${pStats.scannedGames} ${t("ghGames")} · ${counts.wOn}W / ${counts.bOn}B)`;
                        } else {
                            statusLbl.textContent = t("openingsNoPlayer");
                        }
                    } else if (playerActive && pStats) {
                        statusLbl.textContent = `${t("openingsEmulating")}: ${pStats.user} (${pStats.scannedGames} ${t("ghGames")} · ${counts.wOn}W / ${counts.bOn}B)`;
                    } else {
                        statusLbl.textContent = t("openingsNoPlayer");
                    }
                    statusLbl.style.color = playerActive ? "#3fb950" : "var(--bot-t-sec)";
                }

                const cbStatus = sh.getElementById("lblCustomBookStatus");
                const cbClear = sh.getElementById("btnCustomBookClear");
                const cbActive = Boolean(settings.customBookEnabled && OpeningBook.customMeta?.posCount > 0);
                if (cbClear) cbClear.style.display = cbActive ? "inline-flex" : "none";
                if (cbStatus) {
                    if (this._customBookError) {
                        cbStatus.textContent = this._customBookError;
                        cbStatus.style.color = "#f85149";
                    } else if (cbActive && OpeningBook.customMeta) {
                        cbStatus.textContent = `${OpeningBook.customMeta.name} (${OpeningBook.customMeta.posCount} ${t("pbPosShort")})`;
                        cbStatus.style.color = "#3fb950";
                    } else {
                        cbStatus.textContent = t("customBookNone");
                        cbStatus.style.color = "var(--bot-t-sec)";
                    }
                }

                sh.querySelectorAll("#openingsCats .help-chip").forEach(chip => {
                    chip.classList.toggle("active", chip.dataset.opcat === (this.activeCat || "all"));
                });
            },

            bindUI() {
                const sh = state.shadow;
                if (!sh) return;
                const g = (id) => sh.getElementById(id);
                const ov = g("openingsModalOv");

                if (settings.customBookEnabled) OpeningBook.ensureCustomLoaded(() => this.syncUi());
                if (g("btnOpenings") && ov) {
                    g("btnOpenings").onclick = () => {
                        OpeningBook.ensureCustomLoaded(() => this.syncUi());
                        openModalOv(ov, () => {
                            this.renderList();
                            this.renderChainsView();
                            this.syncUi();
                        });
                    };
                }
                if (g("openingsModalClose") && ov) g("openingsModalClose").onclick = () => closeModalOv(ov);
                if (ov) ov.onclick = (e) => { if (e.target === ov) closeModalOv(ov); };

                if (g("chkOpeningsForce")) {
                    g("chkOpeningsForce").onchange = (e) => {
                        const on = Boolean(e.target.checked);
                        saveSetting("forceOpening", on);
                        if (on && !settings.openingBook) {
                            saveSetting("openingBook", true);
                            if (state.ui?.chkOpeningBook) state.ui.chkOpeningBook.checked = true;
                            if (state.ui?.rowOpeningBookOpts) state.ui.rowOpeningBookOpts.style.display = "flex";
                        }
                        this.syncUi();
                    };
                }
                if (g("opTabCatalog")) {
                    g("opTabCatalog").onclick = () => {
                        this.activeTab = "catalog";
                        this.syncUi();
                    };
                }
                if (g("opTabChains")) {
                    g("opTabChains").onclick = () => {
                        this.activeTab = "chains";
                        this.renderChainsView();
                        this.syncUi();
                    };
                }
                this._bindChainBuilderUI();

                sh.querySelectorAll("#openingsCats .help-chip").forEach(btn => {
                    btn.onclick = () => {
                        this.activeCat = btn.dataset.opcat || "all";
                        this.renderList();
                        this.syncUi();
                    };
                });

                if (g("btnOpeningsAllOn")) g("btnOpeningsAllOn").onclick = () => this.setAllToggles(true, true);
                if (g("btnOpeningsAllOff")) g("btnOpeningsAllOff").onclick = () => this.setAllToggles(false, false);
                if (g("btnOpeningsToggleW")) g("btnOpeningsToggleW").onclick = () => this.toggleSideAll("w");
                if (g("btnOpeningsToggleB")) g("btnOpeningsToggleB").onclick = () => this.toggleSideAll("b");

                if (g("selOpeningsPlayerSite")) {
                    g("selOpeningsPlayerSite").onchange = (e) => {
                        saveSetting("playerBookSite", e.target.value);
                        PlayerOpeningBook.loadedKey = "";
                        PlayerOpeningBook.moves = null;
                        PlayerOpeningBook.movesByOp = null;
                        this.syncUi();
                    };
                }
                if (g("inpOpeningsPlayerUser")) {
                    g("inpOpeningsPlayerUser").onchange = (e) => saveSetting("playerBookUser", String(e.target.value || "").trim());
                    g("inpOpeningsPlayerUser").onkeydown = (e) => {
                        if (e.key === "Enter") {
                            e.preventDefault();
                            const u = String(e.target.value || "").trim();
                            saveSetting("playerBookUser", u);
                            PlayerOpeningBook.scan(settings.playerBookSite, u);
                        }
                    };
                }
                if (g("btnOpeningsPlayerMine")) {
                    g("btnOpeningsPlayerMine").onclick = () => {
                        const isCg = isCgSite() || location.hostname.includes("lichess.org");
                        let me = "";
                        if (isCg) {
                            const tagEl = document.getElementById("user_tag");
                            me = (document.body.dataset.username || document.body.dataset.user || tagEl?.dataset?.sfOrigText || tagEl?.textContent || "").trim();
                            saveSetting("playerBookSite", "lichess");
                        } else {
                            me = (_pageWin.context?.user?.username || document.querySelector("[data-user-username], .nav-user-popover-username")?.textContent || "").trim();
                            saveSetting("playerBookSite", "chesscom");
                        }
                        if (me) {
                            saveSetting("playerBookUser", me);
                            this.syncUi();
                            PlayerOpeningBook.scan(settings.playerBookSite, me);
                        } else {
                            PlayerOpeningBook.statusState = { type: "no_detect" };
                            this.syncUi();
                        }
                    };
                }
                if (g("btnOpeningsPlayerScan")) {
                    g("btnOpeningsPlayerScan").onclick = () => {
                        const inp = g("inpOpeningsPlayerUser");
                        const u = inp ? inp.value.trim() : settings.playerBookUser;
                        saveSetting("playerBookUser", u);
                        PlayerOpeningBook.scan(settings.playerBookSite, u);
                    };
                }
                if (g("btnOpeningsPlayerClear")) {
                    g("btnOpeningsPlayerClear").onclick = () => {
                        saveSetting("playerBookEnabled", false);
                        saveSetting("openingPlayerStats", null);
                        saveSetting("openingToggles", {});
                        PlayerOpeningBook.moves = null;
                        PlayerOpeningBook.movesByOp = null;
                        PlayerOpeningBook.loadedKey = "";
                        PlayerOpeningBook.statusState = null;
                        this.renderList();
                        this.syncUi();
                    };
                }
                if (g("btnCustomBookUpload") && g("inpCustomBookFile")) {
                    g("btnCustomBookUpload").onclick = () => g("inpCustomBookFile").click();
                    g("inpCustomBookFile").onchange = async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (!file) return;
                        this._customBookError = "";
                        try {
                            const text = typeof file.text === "function"
                                ? await file.text()
                                : await new Promise((resolve, reject) => {
                                    const fr = new FileReader();
                                    fr.onload = () => resolve(String(fr.result || ""));
                                    fr.onerror = () => reject(fr.error || new Error("Read failed"));
                                    fr.readAsText(file);
                                });
                            const parsed = OpeningBook.parseCustomBook(text, file.name || "custom-book");
                            if (!parsed.ok) {
                                this._customBookError = parsed.error || t("customBookFail");
                                this.syncUi();
                                return;
                            }
                            saveSetting("customBookEnabled", true);
                            saveSetting("openingBook", true);
                            if (state.ui?.chkOpeningBook) state.ui.chkOpeningBook.checked = true;
                            OpeningBook.saveCustomBook(parsed, () => this.syncUi());
                        } catch (err) {
                            this._customBookError = `${t("customBookFail")} (${err?.message || "err"})`;
                            this.syncUi();
                        }
                    };
                }
                if (g("btnCustomBookClear")) {
                    g("btnCustomBookClear").onclick = () => {
                        this._customBookError = "";
                        saveSetting("customBookEnabled", false);
                        OpeningBook.clearCustomBook(() => this.syncUi());
                    };
                }
                this.syncUi();
            },

            _formatMovesLine(moves) {
                if (!Array.isArray(moves) || !moves.length) return "";
                const parts = [];
                for (let i = 0; i < moves.length; i++) {
                    const m = moves[i];
                    const san = typeof m === "string" ? m : (m.san || m.uci);
                    if (i % 2 === 0) parts.push(`${Math.floor(i / 2) + 1}. ${san}`);
                    else parts.push(san);
                }
                return parts.join(" ");
            },

            _loadBuilderFromLine(rawStr) {
                const steps = this._compileLineSteps(rawStr, 40);
                if (!steps.length) {
                    this._builder.status = t("opChainLoadFail");
                    this._builder.statusTone = "err";
                    this.renderChainsView();
                    return false;
                }
                this._builder.moves = steps.map(s => ({ uci: s.uci, san: s.san }));
                this._builder.selectedSq = null;
                this._builder.status = `${t("opChainLoaded")} ${steps.length} ${t("ghMoves")}.`;
                this._builder.statusTone = "ok";
                this.renderChainsView();
                return true;
            },

            renderChainsView() {
                const sh = state.shadow;
                if (!sh) return;
                const listEl = sh.getElementById("opChainList");
                const boardEl = sh.getElementById("opBuilderBoard");
                const hintEl = sh.getElementById("opBuilderHint");
                const movesEl = sh.getElementById("opBuilderMoves");
                const statusEl = sh.getElementById("opBuilderStatus");
                const nameInp = sh.getElementById("inpOpChainName");
                const saveBtn = sh.getElementById("btnOpChainSave");
                const sideSel = sh.getElementById("selOpChainSide");
                const b = this._builder;

                if (listEl) {
                    const chains = this.getCustomChains();
                    if (!chains.length) {
                        listEl.innerHTML = `<div class="op-chain-empty">${escapeHtml(t("opChainEmpty"))}</div>`;
                    } else {
                        listEl.innerHTML = chains.map(ch => {
                            const anyOn = ch.w !== false || ch.b !== false;
                            return `
                                <div class="op-row ${anyOn ? "on" : "off"}" data-cid="${escapeHtml(ch.id)}">
                                    <div class="op-info">
                                        <div class="op-name">${escapeHtml(ch.name)}</div>
                                        <div class="op-meta">${escapeHtml(ch.line)}</div>
                                    </div>
                                    <div class="op-right">
                                        <button type="button" class="op-ctog op-wtog ${ch.w !== false ? "on" : ""}" data-cside="w" data-cid="${escapeHtml(ch.id)}" title="Play as White">W</button>
                                        <button type="button" class="op-ctog op-btog ${ch.b !== false ? "on" : ""}" data-cside="b" data-cid="${escapeHtml(ch.id)}" title="Play as Black">B</button>
                                        <button type="button" class="btn-action-secondary op-chain-edit" data-cedit="${escapeHtml(ch.id)}" title="Edit">✎</button>
                                        <button type="button" class="btn-action-secondary op-chain-del" data-cdel="${escapeHtml(ch.id)}" title="Delete">×</button>
                                    </div>
                                </div>
                            `;
                        }).join("");
                        listEl.querySelectorAll("[data-cside]").forEach(btn => {
                            btn.onclick = () => {
                                const cid = btn.dataset.cid;
                                const sKey = btn.dataset.cside;
                                const next = this.getCustomChains().map(c => c.id === cid ? { ...c, [sKey]: c[sKey] === false } : c);
                                saveSetting("customOpeningChains", next);
                                this.ensureCustomChainsIndex();
                                this.renderChainsView();
                                this.syncUi();
                            };
                        });
                        listEl.querySelectorAll("[data-cedit]").forEach(btn => {
                            btn.onclick = () => {
                                const ch = this.getCustomChains().find(c => c.id === btn.dataset.cedit);
                                if (!ch) return;
                                b.editingId = ch.id;
                                b.name = ch.name;
                                b.side = (ch.w !== false && ch.b === false) ? "w" : ((ch.b !== false && ch.w === false) ? "b" : "both");
                                b.flipped = b.side === "b";
                                b.moves = this._compileLineSteps(ch.line, 40).map(s => ({ uci: s.uci, san: s.san }));
                                b.selectedSq = null;
                                b.status = `${t("opChainEditing")} "${ch.name}"`;
                                b.statusTone = "info";
                                this.renderChainsView();
                            };
                        });
                        listEl.querySelectorAll("[data-cdel]").forEach(btn => {
                            btn.onclick = () => {
                                const cid = btn.dataset.cdel;
                                const next = this.getCustomChains().filter(c => c.id !== cid);
                                saveSetting("customOpeningChains", next);
                                if (b.editingId === cid) { b.editingId = null; b.name = ""; b.moves = []; b.selectedSq = null; }
                                this.ensureCustomChainsIndex();
                                this.renderChainsView();
                                this.syncUi();
                            };
                        });
                    }
                }

                if (nameInp && document.activeElement !== nameInp && sh.activeElement !== nameInp) {
                    nameInp.value = b.name || "";
                }
                if (sideSel && sideSel.value !== b.side) sideSel.value = b.side;
                if (saveBtn) saveBtn.textContent = b.editingId ? t("opChainUpdate") : t("opChainSave");
                if (statusEl) {
                    statusEl.textContent = b.status || "";
                    statusEl.style.color = b.statusTone === "err" ? "#f85149" : (b.statusTone === "ok" ? "#3fb950" : "var(--bot-t-sec)");
                }

                const cm = new ChessMini();
                for (const m of b.moves) { if (!cm.moveUCI(m.uci)) break; }
                const legals = cm.genLegalMoves();
                const turnLbl = cm.turn === "w" ? t("white") : t("black");
                const moveNo = Math.floor(b.moves.length / 2) + 1;
                if (hintEl) {
                    if (b.selectedSq) {
                        const count = legals.filter(m => m.from === b.selectedSq).length;
                        hintEl.textContent = `${turnLbl} · ${b.selectedSq.toUpperCase()} (${count} move${count === 1 ? "" : "s"}) — ${t("opBuilderTapDest")}`;
                    } else {
                        const pieceCol = cm.turn === "w" ? t("white").toLowerCase() : t("black").toLowerCase();
                        hintEl.textContent = `${turnLbl} (${moveNo}) — ${t("opBuilderTapPiece").replace("{color}", pieceCol)}`;
                    }
                }

                if (movesEl) {
                    if (!b.moves.length) {
                        movesEl.innerHTML = `<span class="op-mv-empty">${escapeHtml(t("opBuilderNoMoves"))}</span>`;
                    } else {
                        movesEl.innerHTML = b.moves.map((m, idx) => {
                            const num = idx % 2 === 0 ? `<span class="op-mv-num">${Math.floor(idx / 2) + 1}.</span>` : "";
                            return `${num}<button type="button" class="op-mv-chip" data-rew="${idx + 1}" title="Rewind to this move">${escapeHtml(m.san)}</button>`;
                        }).join("");
                        movesEl.querySelectorAll("[data-rew]").forEach(btn => {
                            btn.onclick = () => {
                                const keep = parseInt(btn.dataset.rew, 10) || 0;
                                b.moves = b.moves.slice(0, keep);
                                b.selectedSq = null;
                                b.status = "";
                                this.renderChainsView();
                            };
                        });
                    }
                }

                if (boardEl) {
                    const svgs = getPieceSvgs();
                    const targetMap = new Map();
                    if (b.selectedSq) {
                        for (const lm of legals) {
                            if (lm.from !== b.selectedSq) continue;
                            // Prefer queen promotion for one-click beginner flow
                            if (!targetMap.has(lm.to) || lm.promotion === "q") targetMap.set(lm.to, lm);
                        }
                    }
                    const lastMv = b.moves.length ? b.moves[b.moves.length - 1].uci : "";
                    const lastFrom = lastMv.slice(0, 2), lastTo = lastMv.slice(2, 4);
                    let html = "";
                    for (let row = 0; row < 8; row++) {
                        for (let col = 0; col < 8; col++) {
                            const r = b.flipped ? (7 - row) : row;
                            const f = b.flipped ? (7 - col) : col;
                            const idx = r * 8 + f;
                            const sq = String.fromCharCode(97 + f) + (8 - r);
                            const ch = cm.b[idx];
                            const isLight = (r + f) % 2 === 0;
                            const isSel = sq === b.selectedSq;
                            const isLast = sq === lastFrom || sq === lastTo;
                            const mv = targetMap.get(sq);
                            const isCap = Boolean(mv && (ch !== "." || (mv.piece === "p" && mv.toIdx === cm.ep)));
                            const rankC = col === 0 ? `<span class="op-coord-r">${8 - r}</span>` : "";
                            const fileC = row === 7 ? `<span class="op-coord-f">${String.fromCharCode(97 + f)}</span>` : "";
                            const dot = mv ? `<span class="${isCap ? "op-cap-ring" : "op-legal-dot"}"></span>` : "";
                            const pc = ch !== "." ? (svgs[ch] || `<span class="op-pc-txt">${ch}</span>`) : "";
                            html += `<button type="button" class="op-sq ${isLight ? "light" : "dark"}${isSel ? " sel" : ""}${isLast ? " last" : ""}${mv ? " dest" : ""}" data-sq="${sq}">${rankC}${fileC}${pc}${dot}</button>`;
                        }
                    }
                    boardEl.innerHTML = html;
                    boardEl.querySelectorAll(".op-sq").forEach(btn => {
                        btn.onclick = () => {
                            const sq = btn.dataset.sq;
                            if (!sq) return;
                            const hitMv = targetMap.get(sq);
                            if (hitMv) {
                                const uci = hitMv.from + hitMv.to + (hitMv.promotion || "");
                                const san = cm.uciToSAN(uci);
                                b.moves.push({ uci, san });
                                b.selectedSq = null;
                                b.status = "";
                                this.renderChainsView();
                                return;
                            }
                            if (b.selectedSq === sq) {
                                b.selectedSq = null;
                                this.renderChainsView();
                                return;
                            }
                            if (legals.some(m => m.from === sq)) {
                                b.selectedSq = sq;
                                this.renderChainsView();
                            }
                        };
                    });
                }
            },

            _bindChainBuilderUI() {
                const sh = state.shadow;
                if (!sh) return;
                const g = (id) => sh.getElementById(id);
                const b = this._builder;

                if (g("inpOpChainName")) g("inpOpChainName").oninput = (e) => { b.name = e.target.value; };
                if (g("selOpChainSide")) {
                    g("selOpChainSide").onchange = (e) => {
                        b.side = e.target.value;
                        b.flipped = b.side === "b";
                        this.renderChainsView();
                    };
                }
                if (g("btnOpBuilderUndo")) {
                    g("btnOpBuilderUndo").onclick = () => {
                        if (b.moves.length) b.moves.pop();
                        b.selectedSq = null;
                        b.status = "";
                        this.renderChainsView();
                    };
                }
                if (g("btnOpBuilderFlip")) {
                    g("btnOpBuilderFlip").onclick = () => {
                        b.flipped = !b.flipped;
                        this.renderChainsView();
                    };
                }
                if (g("btnOpBuilderClear")) {
                    g("btnOpBuilderClear").onclick = () => {
                        b.moves = [];
                        b.selectedSq = null;
                        b.status = "";
                        this.renderChainsView();
                    };
                }
                if (g("btnOpChainNew")) {
                    g("btnOpChainNew").onclick = () => {
                        b.editingId = null;
                        b.name = "";
                        b.moves = [];
                        b.selectedSq = null;
                        b.status = "";
                        this.renderChainsView();
                    };
                }
                sh.querySelectorAll("[data-opstart]").forEach(btn => {
                    btn.onclick = () => {
                        const mv = btn.dataset.opstart || "";
                        if (!mv) { b.moves = []; b.selectedSq = null; b.status = ""; this.renderChainsView(); return; }
                        this._loadBuilderFromLine(`1. ${mv}`);
                    };
                });
                if (g("btnOpChainLoadText") && g("inpOpChainText")) {
                    g("btnOpChainLoadText").onclick = () => {
                        const raw = g("inpOpChainText").value.trim();
                        if (!raw) return;
                        if (this._loadBuilderFromLine(raw)) g("inpOpChainText").value = "";
                    };
                }
                if (g("btnOpChainSave")) {
                    g("btnOpChainSave").onclick = () => {
                        if (!b.moves.length) {
                            b.status = t("opChainNeedMove");
                            b.statusTone = "err";
                            this.renderChainsView();
                            return;
                        }
                        const nameInp = g("inpOpChainName");
                        const rawName = (nameInp ? nameInp.value : b.name).trim();
                        const name = rawName.slice(0, 60) || `My Opening ${this.getCustomChains().length + 1}`;
                        const line = this._formatMovesLine(b.moves);
                        const wOn = b.side !== "b";
                        const bOn = b.side !== "w";
                        const cur = this.getCustomChains().slice();
                        if (b.editingId) {
                            const idx = cur.findIndex(c => c.id === b.editingId);
                            if (idx >= 0) cur[idx] = { ...cur[idx], name, line, w: wOn, b: bOn };
                            else cur.push({ id: b.editingId, name, line, w: wOn, b: bOn });
                        } else {
                            cur.push({ id: `chain_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`, name, line, w: wOn, b: bOn });
                        }
                        saveSetting("customOpeningChains", cur);
                        if (!settings.openingBook) {
                            saveSetting("openingBook", true);
                            if (state.ui?.chkOpeningBook) state.ui.chkOpeningBook.checked = true;
                            if (state.ui?.rowOpeningBookOpts) state.ui.rowOpeningBookOpts.style.display = "flex";
                        }
                        this.ensureCustomChainsIndex();
                        b.editingId = null;
                        b.name = "";
                        b.moves = [];
                        b.selectedSq = null;
                        b.status = `${t("opChainSaved")} "${name}"`;
                        b.statusTone = "ok";
                        this.renderChainsView();
                        this.syncUi();
                    };
                }
            }
        };


        const OPENING_TRAP_BOOK = {
            // White traps (Scholar's Mate, Smith-Morra, Tennison, Fried Liver)
            "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq": { uci: "e2e4", name: "Scholar's / Trap Open" },
            "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq": { uci: "d1h5", name: "Scholar's Mate Setup" },
            "r1bqkbnr/pppp1ppp/2n5/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq": { uci: "f1c4", name: "Scholar's Mate Threat" },
            "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq": { uci: "h5f7", name: "Scholar's Mate!" },
            "r1bqkbnr/pppp1p1p/2n3p1/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq": { uci: "h5f3", name: "Scholar's Mate (Qf3)" },
            "rnbqkbnr/pppp1p1p/6p1/4p2Q/4P3/8/PPPP1PPP/RNBQKBNR w KQkq": { uci: "h5e5", name: "Scholar's Fork Trap" },
            "rnbqkb1r/pppp1ppp/5n2/4p2Q/4P3/8/PPPP1PPP/RNBQKBNR w KQkq": { uci: "h5e5", name: "Scholar's Qxe5+" },
            "rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq": { uci: "d2d4", name: "Smith-Morra Gambit" },
            "rnbqkbnr/pp1ppppp/8/8/3pP3/8/PPP2PPP/RNBQKBNR w KQkq": { uci: "c2c3", name: "Smith-Morra Gambit" },
            "rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq": { uci: "g1f3", name: "Tennison Gambit" },
            "rnbqkbnr/ppp1pppp/8/8/4p3/5N2/PPPP1PPP/RNBQKB1R w KQkq": { uci: "f3g5", name: "Tennison ICBM Trap" },
            "r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq": { uci: "f3g5", name: "Fried Liver Attack" },
            "r1bqkb1r/ppp2ppp/2n5/3np1N1/2B5/8/PPPP1PPP/RNBQK2R w KQkq": { uci: "g5f7", name: "Fried Liver Sacrifice" },
            // Black traps (Englund Gambit, Stafford Gambit, Blackburne Shilling)
            "rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq": { uci: "e7e5", name: "Englund Gambit" },
            "rnbqkbnr/pppp1ppp/8/4P3/8/8/PPP1PPPP/RNBQKBNR b KQkq": { uci: "b8c6", name: "Englund Gambit" },
            "r1bqkbnr/pppp1ppp/2n5/4P3/8/5N2/PPP1PPPP/RNBQKB1R b KQkq": { uci: "d8e7", name: "Englund Trap" },
            "r1bqkbnr/ppppqppp/2n5/4P3/5B2/5N2/PPP1PPPP/RN1QKB1R b KQkq": { uci: "e7b4", name: "Englund Fork!" },
            "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq": { uci: "g8f6", name: "Stafford Trap Setup" },
            "rnbqkb1r/pppp1ppp/5n2/4p3/4P3/8/PPPP1PPP/RNBQKB1R b KQkq": { uci: "b8c6", name: "Stafford Gambit" },
            "r1bqkb1r/pppp1ppp/2N2n2/4p3/4P3/8/PPPP1PPP/RNBQKB1R b KQkq": { uci: "d7c6", name: "Stafford Gambit" },
            "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq": { uci: "c6d4", name: "Blackburne Shilling" },
            "r1bqkbnr/pppp1ppp/8/4N3/2BnP3/8/PPPP1PPP/RNBQK2R b KQkq": { uci: "d8g5", name: "Blackburne Trap!" },
            "r1b1kbnr/pppp1Npp/8/6q1/2BnP3/8/PPPP1PPP/RNBQK2R b KQkq": { uci: "g5g2", name: "Blackburne Qxg2!" }
        };

        function getTrapBookMove(fen) {
            if (isHumanModeActive() || settings.engineFocus !== "traps" || !fen) return null;
            const p = String(fen).trim().split(/\s+/);
            if (p.length < 3) return null;
            const entry = OPENING_TRAP_BOOK[`${p[0]} ${p[1]} ${p[2]}`];
            if (!entry) return null;
            try {
                const cm = new ChessMini(fen);
                if (!cm.moveUCI(entry.uci)) return null;
                return entry;
            } catch (_) {
                return null;
            }
        }

        Object.assign(exports, {
            OPENING_CATALOG,
            OpeningRepertoire,
            OPENING_TRAP_BOOK,
            getTrapBookMove
        });
    });

})();
