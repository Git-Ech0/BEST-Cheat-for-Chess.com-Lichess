const { state, settings } = require("../core/state.js");
const { saveSetting } = require("../core/storage.js");
const { ChessMini } = require("./chess-mini.js");
const { GameHistory } = require("../features/game-history.js");
const { OpeningBook } = require("./openings-book.js");
// lazy ref for OPENING_CATALOG from ./openings-repertoire.js
// lazy ref for OpeningRepertoire from ./openings-repertoire.js
const openCache = (...args) => require("../engines/cache-download.js").openCache(...args);
const readCache = (...args) => require("../engines/cache-download.js").readCache(...args);
const writeCache = (...args) => require("../engines/cache-download.js").writeCache(...args);
const gmRequest = (...args) => require("../engines/cache-download.js").gmRequest(...args);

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
        return require("./openings-repertoire.js").OpeningRepertoire.stripTokens(pgnBody);
    },

    buildFromGames(parsedGames) {
        const counts = {};
        const countsByOp = {};
        const opHits = {};
        let totalW = 0, totalB = 0;
        let usedGames = 0;

        for (const g of parsedGames) {
            if (!g || !Array.isArray(g.tokens) || !g.tokens.length || (g.side !== "w" && g.side !== "b")) continue;
            const opId = require("./openings-repertoire.js").OpeningRepertoire.classifyGame(g.tokens, g.eco || "", g.openingName || "");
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
        for (const op of require("./openings-repertoire.js").OPENING_CATALOG) {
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
                    require("./openings-repertoire.js").OpeningRepertoire.syncUi();
                }
                if (onDone) onDone();
            });
        });
    },

    syncUiLabel() {
        require("./openings-repertoire.js").OpeningRepertoire.syncUi();
    },

    async scan(siteOverride = null, userOverride = null) {
        const site = siteOverride || settings.playerBookSite || "chesscom";
        const user = String(userOverride !== null ? userOverride : (settings.playerBookUser || "")).trim();
        if (site !== "local" && !user) {
            this.statusState = { type: "no_user" };
            require("./openings-repertoire.js").OpeningRepertoire.syncUi();
            return;
        }
        this.loading = true;
        this.moves = null;
        this.movesByOp = null;
        this.gamesCount = 0;
        this.posCount = 0;
        this.statusState = site === "local" ? { type: "scanning_local" } : { type: "scanning_user", user, site };
        require("./openings-repertoire.js").OpeningRepertoire.syncUi();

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
                for (const op of require("./openings-repertoire.js").OPENING_CATALOG) {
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
            require("./openings-repertoire.js").OpeningRepertoire.renderList();
            require("./openings-repertoire.js").OpeningRepertoire.syncUi();
        }
    }
};

Object.assign(exports, {
    PlayerOpeningBook
});
