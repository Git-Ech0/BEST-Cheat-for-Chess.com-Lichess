// ============================================================================
// BEST Cheat for Chess.com & Lichess v19.5.5 — 04-chess.js
// ChessMini Engine, Board FEN Logic, Chessground Adapter & Clock Readers
// Generated from src/ by scripts/build.mjs (unminified, readable source).
// ============================================================================
(function () {
    "use strict";

    const __BC = (typeof globalThis !== "undefined" ? globalThis : window).__BEST_CHESS_MODULES__;
    if (!__BC) throw new Error("[BestChess] Module registry not initialized (load 01-core.js first).");

    // --- module: chess/board-fen.js ---
    __BC.define("chess/board-fen.js", function (module, exports, require) {
        const { state } = require("core/state.js");
        const { isWcSite, isCgSite, unwrapBoardEl, getActiveGame, getCcPrimaryBoardEl, isCcPartnerBoardEl, detectActiveVariant } = require("core/config.js");
        const readCcBughousePocket = (...args) => require("chess/cc-variants-adapter.js").readCcBughousePocket(...args);

        function normalizePocketBoardPart(boardPart) {
            if (!boardPart || typeof boardPart !== "string" || boardPart.includes("[")) return boardPart;
            const slashRows = boardPart.split("/");
            if (slashRows.length === 9) {
                const base = slashRows.slice(0, 8).join("/");
                const tail = slashRows[8].trim();
                return tail && /^[pnbrqPNBRQ]+$/.test(tail) ? `${base}[${tail}]` : base;
            }
            return boardPart;
        }

        function stripFenPocket(fen) {
            if (!fen || typeof fen !== "string") return "";
            const boardPart = fen.trim().split(/\s+/)[0] || "";
            const br = boardPart.indexOf("[");
            return br === -1 ? boardPart : boardPart.slice(0, br);
        }

        function readCcDomBoardFEN(game = null) {
            if (typeof document === "undefined" || isCgSite() || isWcSite()) return null;
            const candBoard = (state.board?.isConnected && !isCcPartnerBoardEl(state.board)) ? state.board : getCcPrimaryBoardEl();
            const boardEl = unwrapBoardEl(candBoard) || candBoard;
            if (!boardEl || typeof boardEl.querySelectorAll !== "function") return null;
            const pieceEls = boardEl.querySelectorAll(".piece");
            if (!pieceEls || !pieceEls.length) return null;
            const grid = Array.from({ length: 8 }, () => new Array(8).fill("."));
            let placed = 0;
            for (const el of pieceEls) {
                const cls = String(el?.className || "");
                const pm = cls.match(/\b([wb])([pnbrqk])\b/i);
                const sm = cls.match(/\bsquare-(\d)(\d)\b/);
                if (!pm || !sm) continue;
                const file = parseInt(sm[1], 10) - 1;
                const rank = parseInt(sm[2], 10) - 1;
                if (file < 0 || file > 7 || rank < 0 || rank > 7) continue;
                const row = 7 - rank;
                grid[row][file] = pm[1].toLowerCase() === "w" ? pm[2].toUpperCase() : pm[2].toLowerCase();
                placed++;
            }
            if (!placed) return null;
            let boardPart = grid.map((r) => {
                let s = "", emp = 0;
                for (const c of r) {
                    if (c === ".") emp++;
                    else { if (emp) { s += emp; emp = 0; } s += c; }
                }
                if (emp) s += emp;
                return s;
            }).join("/");
            let side = "w";
            try {
                const rawTurn = game?.getTurn?.();
                if (rawTurn === 2 || rawTurn === "b" || rawTurn === "black") side = "b";
                else if (rawTurn === 1 || rawTurn === "w" || rawTurn === "white") side = "w";
                else {
                    const activeClk = document.querySelector?.("#board-layout-main .clock-component.clock-player-turn");
                    if (activeClk?.classList?.contains?.("clock-black")) side = "b";
                    else if (activeClk?.classList?.contains?.("clock-white")) side = "w";
                    else {
                    const hls = boardEl.querySelectorAll?.(".highlight") || [];
                    for (const hl of hls) {
                        const hm = String(hl?.className || "").match(/\bsquare-(\d)(\d)\b/);
                        if (!hm) continue;
                        const ch = grid[8 - parseInt(hm[2], 10)]?.[parseInt(hm[1], 10) - 1];
                        if (ch && ch !== ".") {
                            side = ch === ch.toUpperCase() ? "b" : "w";
                            break;
                        }
                    }
                    }
                }
            } catch (_) {}
            let castling = "";
            if (grid[7][4] === "K") {
                if (grid[7][7] === "R") castling += "K";
                if (grid[7][0] === "R") castling += "Q";
            }
            if (grid[0][4] === "k") {
                if (grid[0][7] === "r") castling += "k";
                if (grid[0][0] === "r") castling += "q";
            }
            return `${boardPart} ${side} ${castling || "-"} - 0 1`;
        }

        // --- BOARD FEN LOGIC ---
        function getRawBoardFEN() {
            const game = getActiveGame();
            let fen = null;
            if (game) {
                try {
                    if (typeof game.getFEN === "function") fen = game.getFEN();
                    else if (typeof game.fen === "string") fen = game.fen;
                    else if (game.getPosition) fen = game.getPosition();
                } catch (e) {}
            }
            if ((!fen || typeof fen !== "string") && !game?._isCcVarProxy && !game?._isWcProxy && !isCgSite() && !isWcSite()) {
                fen = readCcDomBoardFEN(game);
            }
            if (!fen || typeof fen !== "string") return null;
            if (!game?._isCcVarProxy && !game?._isWcProxy && !isCgSite() && !isWcSite()) {
                const parts = fen.trim().split(/\s+/);
                if (parts[0]) {
                    const normalized = normalizePocketBoardPart(parts[0]);
                    if (normalized !== parts[0]) {
                        parts[0] = normalized;
                        fen = parts.join(" ");
                    }
                }
                if (!fen.includes("[")) {
                    const v = detectActiveVariant(game);
                    if (v.key === "bughouse" || v.key === "crazyhouse") {
                        const pocket = readCcBughousePocket(unwrapBoardEl(state.board) || state.board);
                        if (pocket) {
                            const p2 = fen.trim().split(/\s+/);
                            if (p2[0]) {
                                p2[0] = `${p2[0]}[${pocket}]`;
                                fen = p2.join(" ");
                            }
                        }
                    }
                }
            }
            return fen;
        }

        function sanitizeFEN(rawFEN) {
            if (!rawFEN || typeof rawFEN !== "string") return "";
            let parts = rawFEN.trim().split(/\s+/);
            if (parts[0]) parts[0] = normalizePocketBoardPart(parts[0]);
            if (parts.length < 4) {
                let activeColor = "w";
                const rawBoardGame = unwrapBoardEl(state.board)?.game || state.board?.game;
                if (rawBoardGame) {
                    let rawTurn = null;
                    if (typeof rawBoardGame.getTurn === "function") rawTurn = rawBoardGame.getTurn();
                    else if (typeof rawBoardGame.getPlayingAs === "function") rawTurn = rawBoardGame.getPlayingAs();
                    if (rawTurn === 2 || rawTurn === "b" || rawTurn === "black") activeColor = "b";
                    else if (rawTurn === 1 || rawTurn === "w" || rawTurn === "white") activeColor = "w";
                }
                if (parts.length === 1) parts = [parts[0], activeColor, "KQkq", "-", "0", "1"];
                else if (parts.length === 2) parts = [parts[0], parts[1], "KQkq", "-", "0", "1"];
                else if (parts.length === 3) parts = [parts[0], parts[1], parts[2], "-", "0", "1"];
            }
            if (parts[3] && parts[3] !== "-") parts[3] = parts[3].toLowerCase();
            return parts.join(" ");
        }


        const BF_KNIGHT_DIRS = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
        const BF_ORTHO_DIRS = [[-1,0],[1,0],[0,-1],[0,1]];
        const BF_DIAG_DIRS = [[-1,-1],[-1,1],[1,-1],[1,1]];

        function isAttackedBy(b64, sqIdx, attackerIsWhite) {
            if (!b64 || sqIdx < 0 || sqIdx > 63) return false;
            const r = sqIdx >> 3, f = sqIdx & 7;

            // Pawns
            const pr = attackerIsWhite ? r + 1 : r - 1;
            if (pr >= 0 && pr < 8) {
                const pCh = attackerIsWhite ? "P" : "p";
                const pRowOff = pr << 3;
                if ((f > 0 && b64[pRowOff + f - 1] === pCh) || (f < 7 && b64[pRowOff + f + 1] === pCh)) return true;
            }

            // Knights
            const nCh = attackerIsWhite ? "N" : "n";
            for (let i = 0; i < 8; i++) {
                const rr = r + BF_KNIGHT_DIRS[i][0], ff = f + BF_KNIGHT_DIRS[i][1];
                if (rr >= 0 && rr < 8 && ff >= 0 && ff < 8 && b64[(rr << 3) + ff] === nCh) return true;
            }
            // King
            const kCh = attackerIsWhite ? "K" : "k";
            for (let dr = -1; dr <= 1; dr++) {
                const rr = r + dr;
                if (rr < 0 || rr >= 8) continue;
                const rowOff = rr << 3;
                for (let df = -1; df <= 1; df++) {
                    if (!dr && !df) continue;
                    const ff = f + df;
                    if (ff >= 0 && ff < 8 && b64[rowOff + ff] === kCh) return true;
                }
            }
            // Orthogonal (R / Q)
            const rCh = attackerIsWhite ? "R" : "r";
            const qCh = attackerIsWhite ? "Q" : "q";
            for (let i = 0; i < 4; i++) {
                const dr = BF_ORTHO_DIRS[i][0], df = BF_ORTHO_DIRS[i][1];
                let rr = r + dr, ff = f + df;
                while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
                    const c = b64[(rr << 3) + ff];
                    if (c !== ".") {
                        if (c === rCh || c === qCh) return true;
                        break;
                    }
                    rr += dr; ff += df;
                }
            }
            // Diagonal (B / Q)
            const bCh = attackerIsWhite ? "B" : "b";
            for (let i = 0; i < 4; i++) {
                const dr = BF_DIAG_DIRS[i][0], df = BF_DIAG_DIRS[i][1];
                let rr = r + dr, ff = f + df;
                while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
                    const c = b64[(rr << 3) + ff];
                    if (c !== ".") {
                        if (c === bCh || c === qCh) return true;
                        break;
                    }
                    rr += dr; ff += df;
                }
            }
            return false;
        }


        const _fen64Cache = new Map();
        function fenToBoard64(fen) {
            if (!fen) return null;
            const fenStr = typeof fen === "string" ? fen : String(fen);
            const spIdx = fenStr.indexOf(" ");
            let boardPart = spIdx === -1 ? fenStr : fenStr.slice(0, spIdx);
            if (!boardPart) return null;
            const hit = _fen64Cache.get(boardPart);
            if (hit) return hit.slice();
            // Strip Crazyhouse pocket notation ([PNBRQpnbrq]) and promoted-piece markers (~)
            let cleanBoard = normalizePocketBoardPart(boardPart);
            const brIdx = cleanBoard.indexOf("[");
            if (brIdx !== -1) cleanBoard = cleanBoard.slice(0, brIdx);
            if (cleanBoard.includes("~")) cleanBoard = cleanBoard.replace(/~/g, "");
            const rows = cleanBoard.split("/");
            if (rows.length !== 8) return null;
            const out = [];
            for (let ri = 0; ri < 8; ri++) {
                const r = rows[ri];
                for (let ci = 0; ci < r.length; ci++) {
                    const ch = r[ci];
                    if (ch >= "1" && ch <= "8") {
                        const n = ch.charCodeAt(0) - 48;
                        for (let k = 0; k < n; k++) out.push(".");
                    } else {
                        out.push(ch);
                    }
                }
            }
            if (out.length !== 64) return null;
            if (_fen64Cache.size >= 48) {
                const firstKey = _fen64Cache.keys().next().value;
                if (firstKey) _fen64Cache.delete(firstKey);
            }
            _fen64Cache.set(boardPart, out);
            return out.slice();
        }


        function detectMoveBetweenFens(prevFen, currFen) {
            const a = fenToBoard64(prevFen), b = fenToBoard64(currFen);
            if (!a || !b) return { to: null, uci: null, singleHalfMove: false };
            const prevSide = (prevFen.split(" ")[1] || "w");
            const currSide = (currFen.split(" ")[1] || "w");
            if (prevSide === currSide) return { to: null, uci: null, singleHalfMove: false };

            const moverIsWhite = (prevSide === "w");
            const isMoverPiece = (ch) => ch !== "." && (moverIsWhite ? ch === ch.toUpperCase() : ch === ch.toLowerCase());
            const froms = [], tos = [];
            const sqOf = (i) => String.fromCharCode(97 + (i % 8)) + (8 - Math.floor(i / 8));
            for (let i = 0; i < 64; i++) {
                if (a[i] !== b[i]) {
                    if (isMoverPiece(a[i]) && b[i] === ".") froms.push({ idx: i, sq: sqOf(i), piece: a[i].toLowerCase(), raw: a[i] });
                    if (isMoverPiece(b[i])) tos.push({ idx: i, sq: sqOf(i), piece: b[i].toLowerCase(), raw: b[i] });
                }
            }
            if (froms.length === 0 && tos.length === 1 && String(prevFen || "").includes("[")) {
                const dropSq = tos[0].sq;
                const dropPiece = tos[0].piece.toUpperCase();
                return { from: null, to: dropSq, uci: `${dropPiece}@${dropSq}`, singleHalfMove: true, isDrop: true, wasCapture: false };
            }
            if (!tos.length || !froms.length || froms.length > 2 || tos.length > 2) return { to: null, uci: null, singleHalfMove: false };
            const toObj = tos.find(c => c.piece === "k") || tos[0];
            // Handle pawn promotion (froms has 'p', tos has 'q'/'r'/'b'/'n')
            const fromObj = froms.find(c => c.piece === toObj.piece) || froms.find(c => c.piece === "p") || froms[0];
            let promo = "";
            if (fromObj.piece === "p" && toObj.piece !== "p") {
                const toRank = Math.floor(toObj.idx / 8);
                if (toRank === 0 || toRank === 7) promo = toObj.piece;
            }
            const fromF = fromObj.idx % 8, toF = toObj.idx % 8;
            const wasCapture = (a[toObj.idx] !== ".") || (fromObj.piece === "p" && fromF !== toF && a[toObj.idx] === ".");
            return { from: fromObj.sq, to: toObj.sq, uci: fromObj.sq + toObj.sq + promo, singleHalfMove: true, wasCapture };
        }

        Object.assign(exports, {
            stripFenPocket,
            getRawBoardFEN,
            sanitizeFEN,
            isAttackedBy,
            _fen64Cache,
            fenToBoard64,
            detectMoveBetweenFens
        });
    });

    // --- module: chess/chess-mini.js ---
    __BC.define("chess/chess-mini.js", function (module, exports, require) {
        const { isAttackedBy } = require("chess/board-fen.js");

        const CM_PROMOS = ["q", "r", "b", "n"];
        const CM_KNIGHT_DIRS = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
        const CM_BISHOP_DIRS = [[-1,-1],[-1,1],[1,-1],[1,1]];
        const CM_ROOK_DIRS = [[-1,0],[1,0],[0,-1],[0,1]];
        const CM_QUEEN_DIRS = [[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]];

        // --- ZERO-DEPENDENCY CHESS STATE TRACKER (FULL FEN / LEGAL MOVES / SAN) ---
        class ChessMini {
            constructor(fen) {
                this.load(fen || "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
            }
            load(fen) {
                const parts = String(fen).trim().split(/\s+/);
                const rows = (parts[0] || "8/8/8/8/8/8/8/8").split("/");
                this.b = new Array(64).fill(".");
                for (let r = 0; r < 8 && r < rows.length; r++) {
                    let c = 0;
                    for (const ch of rows[r]) {
                        if (ch >= "1" && ch <= "8") c += parseInt(ch, 10);
                        else if (c < 8) this.b[r * 8 + c++] = ch;
                    }
                }
                this.turn = parts[1] === "b" ? "b" : "w";
                this.castling = parts[2] || "-";
                if (parts[3] && /^[a-h][1-8]$/i.test(parts[3])) {
                    const ep = parts[3].toLowerCase();
                    this.ep = (8 - parseInt(ep[1], 10)) * 8 + (ep.charCodeAt(0) - 97);
                } else {
                    this.ep = -1;
                }
                this.half = parseInt(parts[4], 10) || 0;
                this.full = parseInt(parts[5], 10) || 1;
            }
            sqName(idx) {
                return String.fromCharCode(97 + (idx % 8)) + (8 - Math.floor(idx / 8));
            }
            fen() {
                const rows = [];
                for (let r = 0; r < 8; r++) {
                    let s = "", empty = 0;
                    for (let f = 0; f < 8; f++) {
                        const ch = this.b[r * 8 + f];
                        if (ch === ".") empty++;
                        else { if (empty) { s += empty; empty = 0; } s += ch; }
                    }
                    if (empty) s += empty;
                    rows.push(s);
                }
                const epStr = this.ep >= 0 ? this.sqName(this.ep) : "-";
                return `${rows.join("/")} ${this.turn} ${this.castling || "-"} ${epStr} ${this.half} ${this.full}`;
            }
            isFriendly(ch, side = this.turn) {
                return ch !== "." && (side === "w" ? ch === ch.toUpperCase() : ch === ch.toLowerCase());
            }
            isEnemy(ch, side = this.turn) {
                return ch !== "." && !this.isFriendly(ch, side);
            }
            genLegalMoves() {
                const side = this.turn;
                const isW = side === "w";
                const oppK = isW ? "k" : "K";
                const moves = [];
                const push = (fromIdx, toIdx, promo = "") => {
                    if (this.b[toIdx] === oppK) return;
                    moves.push({
                        fromIdx, toIdx,
                        from: this.sqName(fromIdx),
                        to: this.sqName(toIdx),
                        fromF: fromIdx % 8,
                        fromR: Math.floor(fromIdx / 8),
                        piece: this.b[fromIdx].toLowerCase(),
                        promotion: promo
                    });
                };
                for (let idx = 0; idx < 64; idx++) {
                    const raw = this.b[idx];
                    if (!this.isFriendly(raw, side)) continue;
                    const p = raw.toLowerCase();
                    const r = Math.floor(idx / 8), f = idx % 8;
                    if (p === "p") {
                        const dir = isW ? -1 : 1;
                        const startR = isW ? 6 : 1;
                        const promoR = isW ? 0 : 7;
                        const r1 = r + dir;
                        if (r1 >= 0 && r1 < 8) {
                            const t1 = r1 * 8 + f;
                            if (this.b[t1] === ".") {
                                if (r1 === promoR) { for (const pr of CM_PROMOS) push(idx, t1, pr); }
                                else {
                                    push(idx, t1);
                                    if (r === startR) {
                                        const t2 = (r + dir * 2) * 8 + f;
                                        if (this.b[t2] === ".") push(idx, t2);
                                    }
                                }
                            }
                            for (const df of [-1, 1]) {
                                const cf = f + df;
                                if (cf < 0 || cf > 7) continue;
                                const tc = r1 * 8 + cf;
                                if (this.isEnemy(this.b[tc], side) || tc === this.ep) {
                                    if (r1 === promoR) { for (const pr of CM_PROMOS) push(idx, tc, pr); }
                                    else push(idx, tc);
                                }
                            }
                        }
                    } else if (p === "n") {
                        for (const [dr, df] of CM_KNIGHT_DIRS) {
                            const rr = r + dr, ff = f + df;
                            if (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
                                const tc = rr * 8 + ff;
                                if (!this.isFriendly(this.b[tc], side)) push(idx, tc);
                            }
                        }
                    } else if (p === "k") {
                        for (let dr = -1; dr <= 1; dr++) for (let df = -1; df <= 1; df++) {
                            if (!dr && !df) continue;
                            const rr = r + dr, ff = f + df;
                            if (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
                                const tc = rr * 8 + ff;
                                if (!this.isFriendly(this.b[tc], side)) push(idx, tc);
                            }
                        }
                        if (isW && idx === 60) {
                            if (this.castling.includes("K") && this.b[61] === "." && this.b[62] === "." && this.b[63] === "R" &&
                                !isAttackedBy(this.b, 60, false) && !isAttackedBy(this.b, 61, false) && !isAttackedBy(this.b, 62, false)) {
                                push(60, 62);
                            }
                            if (this.castling.includes("Q") && this.b[59] === "." && this.b[58] === "." && this.b[57] === "." && this.b[56] === "R" &&
                                !isAttackedBy(this.b, 60, false) && !isAttackedBy(this.b, 59, false) && !isAttackedBy(this.b, 58, false)) {
                                push(60, 58);
                            }
                        } else if (!isW && idx === 4) {
                            if (this.castling.includes("k") && this.b[5] === "." && this.b[6] === "." && this.b[7] === "r" &&
                                !isAttackedBy(this.b, 4, true) && !isAttackedBy(this.b, 5, true) && !isAttackedBy(this.b, 6, true)) {
                                push(4, 6);
                            }
                            if (this.castling.includes("q") && this.b[3] === "." && this.b[2] === "." && this.b[1] === "." && this.b[0] === "r" &&
                                !isAttackedBy(this.b, 4, true) && !isAttackedBy(this.b, 3, true) && !isAttackedBy(this.b, 2, true)) {
                                push(4, 2);
                            }
                        }
                    } else {
                        const dirs = p === "b" ? CM_BISHOP_DIRS : (p === "r" ? CM_ROOK_DIRS : (p === "q" ? CM_QUEEN_DIRS : []));
                        for (const [dr, df] of dirs) {
                            let rr = r + dr, ff = f + df;
                            while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
                                const tc = rr * 8 + ff;
                                if (this.b[tc] === ".") push(idx, tc);
                                else {
                                    if (this.isEnemy(this.b[tc], side)) push(idx, tc);
                                    break;
                                }
                                rr += dr; ff += df;
                            }
                        }
                    }
                }
                const kChar = isW ? "K" : "k";
                return moves.filter(mv => {
                    const sim = this.applySim(mv);
                    const kIdx = sim.indexOf(kChar);
                    return kIdx >= 0 && !isAttackedBy(sim, kIdx, !isW);
                });
            }
            applySim(mv) {
                const sim = this.b.slice();
                const isW = this.turn === "w";
                const raw = sim[mv.fromIdx];
                if (mv.piece === "p" && mv.toIdx === this.ep && sim[mv.toIdx] === ".") {
                    sim[mv.fromR * 8 + (mv.toIdx % 8)] = ".";
                }
                sim[mv.toIdx] = mv.promotion ? (isW ? mv.promotion.toUpperCase() : mv.promotion.toLowerCase()) : raw;
                sim[mv.fromIdx] = ".";
                if (mv.piece === "k" && Math.abs((mv.toIdx % 8) - mv.fromF) === 2) {
                    if (mv.toIdx === 62) { sim[61] = sim[63]; sim[63] = "."; }
                    else if (mv.toIdx === 58) { sim[59] = sim[56]; sim[56] = "."; }
                    else if (mv.toIdx === 6) { sim[5] = sim[7]; sim[7] = "."; }
                    else if (mv.toIdx === 2) { sim[3] = sim[0]; sim[0] = "."; }
                }
                return sim;
            }
            commitMove(mv) {
                const isW = this.turn === "w";
                const cap = this.b[mv.toIdx];
                this.b = this.applySim(mv);
                if (mv.piece === "p" || cap !== ".") this.half = 0;
                else this.half++;
                if (mv.piece === "p" && Math.abs(Math.floor(mv.toIdx / 8) - mv.fromR) === 2) {
                    this.ep = ((mv.fromR + Math.floor(mv.toIdx / 8)) / 2) * 8 + mv.fromF;
                } else {
                    this.ep = -1;
                }
                let c = this.castling === "-" ? "" : this.castling;
                if (mv.fromIdx === 60) c = c.replace(/[KQ]/g, "");
                if (mv.fromIdx === 4)  c = c.replace(/[kq]/g, "");
                if (mv.fromIdx === 63 || mv.toIdx === 63) c = c.replace("K", "");
                if (mv.fromIdx === 56 || mv.toIdx === 56) c = c.replace("Q", "");
                if (mv.fromIdx === 7  || mv.toIdx === 7)  c = c.replace("k", "");
                if (mv.fromIdx === 0  || mv.toIdx === 0)  c = c.replace("q", "");
                this.castling = c || "-";
                if (!isW) this.full++;
                this.turn = isW ? "b" : "w";
            }
            moveUCI(uci) {
                if (!uci || uci.length < 4) return false;
                const from = uci.slice(0, 2), to = uci.slice(2, 4), promo = uci[4] ? uci[4].toLowerCase() : "";
                const mv = this.genLegalMoves().find(m => m.from === from && m.to === to && (!promo || m.promotion === promo));
                if (!mv) return false;
                this.commitMove(mv);
                return true;
            }
            moveSAN(san) {
                if (!san) return false;
                const clean = String(san).trim().replace(/[+#!?]+$/g, "");
                if (!clean) return false;
                const legals = this.genLegalMoves();
                if (clean === "O-O" || clean === "0-0") {
                    const mv = legals.find(m => m.piece === "k" && (m.toIdx % 8) - m.fromF === 2);
                    if (mv) { this.commitMove(mv); return true; }
                    return false;
                }
                if (clean === "O-O-O" || clean === "0-0-0") {
                    const mv = legals.find(m => m.piece === "k" && (m.toIdx % 8) - m.fromF === -2);
                    if (mv) { this.commitMove(mv); return true; }
                    return false;
                }
                const m = clean.match(/^([KQRBN])?([a-h])?([1-8])?x?([a-h][1-8])(?:=([QRBN]))?$/);
                if (!m) return false;
                const piece = (m[1] || "P").toLowerCase();
                const fromF = m[2] ? (m[2].charCodeAt(0) - 97) : -1;
                const fromR = m[3] ? (8 - parseInt(m[3], 10)) : -1;
                const toSq = m[4];
                const promo = m[5] ? m[5].toLowerCase() : "";
                const mv = legals.find(x =>
                    x.piece === piece && x.to === toSq &&
                    (!promo || x.promotion === promo) &&
                    (fromF < 0 || x.fromF === fromF) &&
                    (fromR < 0 || x.fromR === fromR)
                );
                if (!mv) return false;
                this.commitMove(mv);
                return true;
            }
            uciToSAN(uci) {
                if (!uci || uci.length < 4) return uci || "";
                const from = uci.slice(0, 2), to = uci.slice(2, 4), promo = uci[4] ? uci[4].toLowerCase() : "";
                const legals = this.genLegalMoves();
                const mv = legals.find(m => m.from === from && m.to === to && (!promo || m.promotion === promo));
                if (!mv) return uci;
                if (mv.piece === "k" && Math.abs((mv.toIdx % 8) - mv.fromF) === 2) {
                    const base = (mv.toIdx % 8) === 6 ? "O-O" : "O-O-O";
                    const simCm = new ChessMini(this.fen());
                    simCm.commitMove(mv);
                    const oppK = simCm.b.indexOf(simCm.turn === "w" ? "K" : "k");
                    if (oppK >= 0 && isAttackedBy(simCm.b, oppK, simCm.turn !== "w")) {
                        return base + (simCm.genLegalMoves().length === 0 ? "#" : "+");
                    }
                    return base;
                }
                const isCap = (this.b[mv.toIdx] !== ".") || (mv.piece === "p" && (mv.toIdx % 8) !== mv.fromF);
                let disambig = "";
                if (mv.piece !== "p" && mv.piece !== "k") {
                    const others = legals.filter(o => o.piece === mv.piece && o.to === mv.to && o.fromIdx !== mv.fromIdx);
                    if (others.length) {
                        const sameFile = others.some(o => o.fromF === mv.fromF);
                        const sameRank = others.some(o => o.fromR === mv.fromR);
                        if (!sameFile) disambig = mv.from[0];
                        else if (!sameRank) disambig = mv.from[1];
                        else disambig = mv.from;
                    }
                } else if (mv.piece === "p" && isCap) {
                    disambig = mv.from[0];
                }
                const pLetter = mv.piece === "p" ? "" : mv.piece.toUpperCase();
                const capSym = isCap ? "x" : "";
                const promoSym = mv.promotion ? ("=" + mv.promotion.toUpperCase()) : "";
                const simCm = new ChessMini(this.fen());
                simCm.commitMove(mv);
                const oppK = simCm.b.indexOf(simCm.turn === "w" ? "K" : "k");
                let chk = "";
                if (oppK >= 0 && isAttackedBy(simCm.b, oppK, simCm.turn !== "w")) {
                    chk = simCm.genLegalMoves().length === 0 ? "#" : "+";
                }
                return `${pLetter}${disambig}${capSym}${mv.to}${promoSym}${chk}`;
            }
        }

        Object.assign(exports, {
            ChessMini
        });
    });

    // --- module: chess/checkmate-types.js ---
    __BC.define("chess/checkmate-types.js", function (module, exports, require) {
        const { state, settings } = require("core/state.js");
        const { isPuzzlePage, isFairyVariantContext, getActiveGame } = require("core/config.js");
        const { isAttackedBy } = require("chess/board-fen.js");
        const { ChessMini } = require("chess/chess-mini.js");

        const CM_GROUPS = [
            { id: "piece",    label: "Mating Piece" },
            { id: "delivery", label: "Delivery Mechanism" },
            { id: "pattern",  label: "Classic Named Patterns" },
            { id: "opening",  label: "Opening & Speed Mates" },
            { id: "endgame",  label: "Endgame & Bare-King" },
            { id: "special",  label: "Ultra-Specific & Challenge" }
        ];

        // Ordered from most general (lowest specificity) to most specific (highest specificity).
        // When auto-disable is active, ONLY the single highest-specificity matched enabled type is disabled.
        const CHECKMATE_CATALOG = [
            // --- Group 1: Mating Piece (10–18) ---
            { id: "piece_queen",             group: "piece",    specificity: 10, name: "Queen Mate",                      desc: "Checkmate delivered by a Queen." },
            { id: "piece_rook",              group: "piece",    specificity: 12, name: "Rook Mate",                       desc: "Checkmate delivered by a Rook." },
            { id: "piece_bishop",            group: "piece",    specificity: 14, name: "Bishop Mate",                     desc: "Checkmate delivered by a Bishop." },
            { id: "piece_knight",            group: "piece",    specificity: 15, name: "Knight Mate",                     desc: "Checkmate delivered by a Knight." },
            { id: "piece_pawn",              group: "piece",    specificity: 18, name: "Pawn Mate",                       desc: "Checkmate delivered by a Pawn." },

            // --- Group 2: Delivery Mechanism (16–56) ---
            { id: "deliv_quiet",             group: "delivery", specificity: 16, name: "Non-Capture Mate",                desc: "Checkmating move does not capture any piece." },
            { id: "deliv_contact",           group: "delivery", specificity: 19, name: "Contact (Point-Blank) Mate",      desc: "Mating piece checks directly adjacent to the enemy King." },
            { id: "deliv_capture",           group: "delivery", specificity: 20, name: "Capture Mate",                    desc: "Checkmate delivered by capturing an enemy piece." },
            { id: "deliv_discovered",        group: "delivery", specificity: 21, name: "Discovered Check Mate",           desc: "Moving one piece uncovers checkmate from a piece behind it." },
            { id: "deliv_king_discovery",    group: "delivery", specificity: 22, name: "King Mate (Discovered)",          desc: "Moving your own King reveals checkmate from behind." },
            { id: "deliv_long_range",        group: "delivery", specificity: 24, name: "Long-Range Mate (5+ Squares)",    desc: "Sliding piece delivers mate from at least 5 squares away." },
            { id: "deliv_double_check",      group: "delivery", specificity: 26, name: "Double Check Mate",               desc: "Two friendly pieces simultaneously deliver checkmate." },
            { id: "deliv_promotion_q",       group: "delivery", specificity: 28, name: "Queen Promotion Mate (=Q#)",      desc: "Pawn promotes to a Queen and delivers checkmate." },
            { id: "deliv_underpromo_r",      group: "delivery", specificity: 36, name: "Rook Underpromotion Mate (=R#)",  desc: "Pawn underpromotes to a Rook for checkmate." },
            { id: "deliv_underpromo_b",      group: "delivery", specificity: 40, name: "Bishop Underpromotion Mate (=B#)",desc: "Pawn underpromotes to a Bishop for checkmate." },
            { id: "deliv_underpromo_n",      group: "delivery", specificity: 42, name: "Knight Underpromotion Mate (=N#)",desc: "Pawn underpromotes to a Knight for checkmate." },
            { id: "deliv_en_passant",        group: "delivery", specificity: 48, name: "En Passant Mate (e.p.#)",         desc: "Checkmate delivered by an en passant capture." },
            { id: "deliv_castle_k",          group: "delivery", specificity: 50, name: "Kingside Castling Mate (O-O#)",   desc: "Checkmate delivered by kingside castling." },
            { id: "deliv_castle_q",          group: "delivery", specificity: 52, name: "Queenside Castling Mate (O-O-O#)",desc: "Checkmate delivered by queenside castling." },
            { id: "deliv_en_passant_disc",   group: "delivery", specificity: 56, name: "Discovered En Passant Mate",      desc: "En passant capture uncovers a discovered checkmate." },

            // --- Group 3: Classic Named Patterns (55–82) ---
            { id: "pat_back_rank",           group: "pattern",  specificity: 55, name: "Back-Rank Mate",                  desc: "Rook or Queen mates King trapped behind own pieces on back rank." },
            { id: "pat_corridor",            group: "pattern",  specificity: 56, name: "Corridor Mate",                   desc: "Major piece mates King trapped along an edge rank or file." },
            { id: "pat_box",                 group: "pattern",  specificity: 56, name: "Box Mate (K+Q)",                  desc: "Queen supported by King mates enemy King on the rim." },
            { id: "pat_ladder",              group: "pattern",  specificity: 57, name: "Ladder / Lawnmower Mate",         desc: "Two major pieces (R/Q) cover adjacent edge ranks or files." },
            { id: "pat_corner",              group: "pattern",  specificity: 58, name: "Corner Mate",                     desc: "Enemy King checkmated on a1, h1, a8, or h8." },
            { id: "pat_kiss_of_death",       group: "pattern",  specificity: 60, name: "Kiss of Death",                   desc: "Defended Queen mates adjacent to enemy King." },
            { id: "pat_railroad",            group: "pattern",  specificity: 62, name: "Railroad Mate",                   desc: "Rook/Queen mates on an edge file with adjacent file sealed." },
            { id: "pat_hook",                group: "pattern",  specificity: 64, name: "Hook Mate",                       desc: "Rook defended by Knight which is defended by Pawn." },
            { id: "pat_david_goliath",       group: "pattern",  specificity: 65, name: "David & Goliath Mate",            desc: "Pawn mates King boxed in near the edge or by its own pieces." },
            { id: "pat_balestra",            group: "pattern",  specificity: 66, name: "Balestra Mate",                   desc: "Bishop delivers mate while Queen controls escape squares." },
            { id: "pat_kill_box",            group: "pattern",  specificity: 66, name: "Kill Box Mate",                   desc: "Rook and Queen form a tight box around the enemy King." },
            { id: "pat_max_lange",           group: "pattern",  specificity: 66, name: "Max Lange's Mate",                desc: "Queen defended by Bishop delivers mate near the castled corner." },
            { id: "pat_triangle",            group: "pattern",  specificity: 67, name: "Triangle Mate",                   desc: "Queen and Rook cooperate around the rim King in a triangle." },
            { id: "pat_blind_swine",         group: "pattern",  specificity: 68, name: "Blind Swine Mate",                desc: "Two connected Rooks on the 7th/2nd rank trap the King." },
            { id: "pat_damiano",             group: "pattern",  specificity: 68, name: "Damiano's Mate",                  desc: "Queen supported by a Pawn or Bishop on g7/g2/h7/h2." },
            { id: "pat_anastasia",           group: "pattern",  specificity: 70, name: "Anastasia's Mate",                desc: "Knight takes two escape squares while Rook/Queen mates on rim file." },
            { id: "pat_opera",               group: "pattern",  specificity: 70, name: "Opera Mate",                      desc: "Rook on back rank supported by a Bishop." },
            { id: "pat_lolli",               group: "pattern",  specificity: 70, name: "Lolli's Mate",                    desc: "Queen mated directly in front of a supporting pawn on the 6th/3rd." },
            { id: "pat_greco",               group: "pattern",  specificity: 70, name: "Greco's Mate",                    desc: "Rook or Queen mates corner King boxed by Bishop diagonal." },
            { id: "pat_arabian",             group: "pattern",  specificity: 72, name: "Arabian Mate",                    desc: "Rook and Knight mate enemy King in a board corner." },
            { id: "pat_epaulette",           group: "pattern",  specificity: 72, name: "Epaulette Mate",                  desc: "Enemy King flanked by two of its own pieces on either side." },
            { id: "pat_pillsbury",           group: "pattern",  specificity: 72, name: "Pillsbury's Mate",                desc: "Rook mates castled corner King cut off by a fianchetto/long Bishop." },
            { id: "pat_morphy",              group: "pattern",  specificity: 72, name: "Morphy's Mate",                   desc: "Bishop mates corner King pinned along Rook's open file." },
            { id: "pat_double_bishop",       group: "pattern",  specificity: 72, name: "Two Bishops Mate",                desc: "Pair of Bishops seal adjacent diagonals against corner King." },
            { id: "pat_mayet",               group: "pattern",  specificity: 73, name: "Mayet's Mate",                    desc: "Rook supported by a long-range Bishop on the corner file/rank." },
            { id: "pat_reti",                group: "pattern",  specificity: 73, name: "Réti's Mate",                     desc: "Bishop defended by Rook mates King boxed by own pawns." },
            { id: "pat_boden",               group: "pattern",  specificity: 74, name: "Boden's Mate",                    desc: "Two criss-crossing Bishops trap and mate the enemy King." },
            { id: "pat_swallow_tail",        group: "pattern",  specificity: 74, name: "Swallow's Tail Mate",             desc: "Defended Queen mates King blocked by two pieces behind diagonally." },
            { id: "pat_dovetail",            group: "pattern",  specificity: 74, name: "Dovetail (Cozio's) Mate",         desc: "Defended Queen diagonal contact mate; two pieces block behind." },
            { id: "pat_minor_box",           group: "pattern",  specificity: 74, name: "Minor-Piece Box Mate",            desc: "Only minor pieces and King trap and mate the enemy King." },
            { id: "pat_vukovic",             group: "pattern",  specificity: 75, name: "Vuković Mate",                    desc: "Rook supported by Knight and King mates on the edge." },
            { id: "pat_smothered",           group: "pattern",  specificity: 76, name: "Smothered Mate",                  desc: "Knight mates King completely surrounded by its own pieces." },
            { id: "pat_suffocation",         group: "pattern",  specificity: 78, name: "Suffocation Mate",                desc: "Knight mates corner King while Bishop cuts off escape." },
            { id: "pat_blackburne",          group: "pattern",  specificity: 78, name: "Blackburne's Mate",               desc: "Knight and two Bishops weave a mating net around the King." },
            { id: "pat_bishop_knight",       group: "pattern",  specificity: 80, name: "Bishop & Knight Mate",            desc: "Bare-king corner mate with Bishop, Knight, and King." },
            { id: "pat_twin_knight",         group: "pattern",  specificity: 82, name: "Two Knights Mate",                desc: "Knight checkmate when you have two Knights (no Q/R/B)." },

            // --- Group 4: Opening & Speed Mates (84–86) ---
            { id: "open_smothered",          group: "opening",  specificity: 84, name: "Early Smothered Mate (≤7 moves)", desc: "Smothered checkmate achieved in 14 plies or fewer." },
            { id: "open_scholars",           group: "opening",  specificity: 85, name: "Scholar's Mate (≤5 moves)",       desc: "Queen captures f7/f2 with mate in 10 plies or fewer." },
            { id: "open_fools",              group: "opening",  specificity: 86, name: "Fool's Mate (≤2 moves)",          desc: "Checkmate delivered on ply 4 or earlier." },

            // --- Group 5: Endgame & Bare-King (20–79) ---
            { id: "end_edge_king",           group: "endgame",  specificity: 20, name: "Rim / Edge King Mate",            desc: "Enemy King checkmated on the a/h file or 1st/8th rank." },
            { id: "end_open_zero_blocker",   group: "endgame",  specificity: 61, name: "Open Air Mate (No Blockers)",     desc: "Enemy King has zero adjacent friendly pieces blocking escape." },
            { id: "end_queen_only",          group: "endgame",  specificity: 62, name: "Lone Queen & King Mate",          desc: "Only King and Queen remain on our side at checkmate." },
            { id: "end_pure_center",         group: "endgame",  specificity: 63, name: "Center-Board Mate (c3–f6)",       desc: "Enemy King mated inside the central 4×4 square." },
            { id: "end_two_rooks",           group: "endgame",  specificity: 64, name: "Two Rooks Bare-King Mate",        desc: "Only King and two Rooks remain against bare King." },
            { id: "end_rook_only",           group: "endgame",  specificity: 65, name: "Lone Rook & King Mate",           desc: "Only King and one Rook remain on our side at checkmate." },
            { id: "end_pawn_only",           group: "endgame",  specificity: 79, name: "Lone Pawn & King Mate",           desc: "Pawn mates while we hold no Queen, Rook, Bishop, or Knight." },

            // --- Group 6: Ultra-Specific & Challenge Mates (30–100) ---
            { id: "spec_quiet_mate",         group: "special",  specificity: 30, name: "Silent Contact-Free Mate",        desc: "Non-capture, non-contact checkmate delivered from afar." },
            { id: "spec_disambig_file",      group: "special",  specificity: 88, name: "File-Disambiguated Mate",         desc: "Mate requiring file disambiguation (e.g. Rae1#)." },
            { id: "spec_pawn_backrank",      group: "special",  specificity: 90, name: "Back-Rank Pawn Mate",             desc: "Pawn checkmates enemy King trapped on the 8th or 1st rank." },
            { id: "spec_king_center",        group: "special",  specificity: 92, name: "Center King-Discovery Mate",      desc: "King moves to discover checkmate against a King in the center." },
            { id: "spec_disambig_double",    group: "special",  specificity: 94, name: "Doubly Disambiguated Mate",       desc: "Mate requiring both file and rank disambiguation (e.g. Qh4e1#)." },
            { id: "spec_castle_disc",        group: "special",  specificity: 95, name: "Castling Discovered Mate",        desc: "Castling itself uncovers a discovered checkmate." },
            { id: "spec_underpromo_n_smoth", group: "special",  specificity: 96, name: "Underpromo Knight Smothered Mate",desc: "Pawn underpromotes to a Knight to deliver smothered mate." },
            { id: "spec_reset_white_like",   group: "special",  specificity: 98, name: "Reset Checkmate",                 desc: "Rebuild home back rank & run Aman's Qd1#/Qd8# reset mate." },
            { id: "spec_reset_double",       group: "special",  specificity: 100,name: "Double Reset Checkmate",          desc: "Deliver mate with all 8 home-rank pieces restored on starting squares." }
        ];

        const CHECKMATE_BY_ID = Object.create(null);
        CHECKMATE_CATALOG.forEach((entry, idx) => {
            CHECKMATE_BY_ID[entry.id] = { ...entry, order: idx };
        });

        const CHECKMATE_PRESETS = {
            classic: ["pat_smothered", "pat_arabian", "pat_anastasia", "pat_boden", "pat_opera", "pat_epaulette", "pat_dovetail", "pat_swallow_tail", "pat_back_rank", "pat_blind_swine", "pat_hook"],
            endgame: ["piece_pawn", "piece_knight", "piece_bishop", "pat_bishop_knight", "pat_double_bishop", "pat_twin_knight", "end_rook_only", "end_pawn_only", "end_pure_center"],
            rare:    ["deliv_en_passant", "deliv_en_passant_disc", "deliv_castle_k", "deliv_castle_q", "deliv_underpromo_n", "deliv_underpromo_b", "deliv_underpromo_r", "deliv_king_discovery", "spec_underpromo_n_smoth", "spec_disambig_double", "spec_reset_white_like", "spec_reset_double"]
        };

        // Aman Hambleton's verified 20-move Reset Checkmate finale sequences.
        const RESET_SEQ_WHITE = [
            "d1e2", "e2g2", "h1h3", "h3f3", "g2g4", "f3f5", "g4g6", "f5f6", "g6g7", "g7f8",
            "f6d6", "d6d8", "f8e7", "d8d6", "e7c7", "d6d2", "d2h2", "h2h1", "c7d6", "d6d1"
        ];
        const RESET_SEQ_BLACK = [
            "d8e7", "e7g7", "h8h6", "h6f6", "g7g5", "f6f4", "g5g3", "f4f3", "g3g2", "g2f1",
            "f3d3", "d3d1", "f1e2", "d1d3", "e2c2", "d3d7", "d7h7", "h7h8", "c2d3", "d3d8"
        ];

        const HOME_RANK_WHITE = ["R", "N", "B", "Q", "K", "B", "N", "R"];
        const HOME_RANK_BLACK = ["r", "n", "b", "q", "k", "b", "n", "r"];

        const PIECE_VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

        function pieceAttacksSq(b64, fromIdx, toIdx) {
            if (!b64 || fromIdx < 0 || fromIdx > 63 || toIdx < 0 || toIdx > 63 || fromIdx === toIdx) return false;
            const ch = b64[fromIdx];
            if (ch === ".") return false;
            const isW = ch === ch.toUpperCase();
            const lo = ch.toLowerCase();
            const fr = Math.floor(fromIdx / 8), ff = fromIdx % 8;
            const tr = Math.floor(toIdx / 8), tf = toIdx % 8;
            const dr = tr - fr, df = tf - ff;
            const adr = Math.abs(dr), adf = Math.abs(df);
            if (lo === "p") return dr === (isW ? -1 : 1) && adf === 1;
            if (lo === "n") return (adr === 1 && adf === 2) || (adr === 2 && adf === 1);
            if (lo === "k") return adr <= 1 && adf <= 1;
            const isDiag = adr === adf;
            const isOrtho = dr === 0 || df === 0;
            if (lo === "b" && !isDiag) return false;
            if (lo === "r" && !isOrtho) return false;
            if (lo === "q" && !isDiag && !isOrtho) return false;
            const sr = Math.sign(dr), sf = Math.sign(df);
            let r = fr + sr, f = ff + sf;
            while (r !== tr || f !== tf) {
                if (b64[r * 8 + f] !== ".") return false;
                r += sr; f += sf;
            }
            return true;
        }

        function getOwnIndices(b64, ch) {
            const out = [];
            for (let i = 0; i < 64; i++) if (b64[i] === ch) out.push(i);
            return out;
        }

        function isCheckmateTargetingActive(game = null) {
            if (!settings.checkmateTypeEnabled || isPuzzlePage() || isFairyVariantContext(game ?? getActiveGame())) return false;
            return getEnabledCheckmateIds().length > 0;
        }

        function getEnabledCheckmateIds() {
            const map = settings.checkmateTypes || {};
            const out = [];
            for (const entry of CHECKMATE_CATALOG) {
                if (map[entry.id]) out.push(entry.id);
            }
            return out;
        }

        function countEnabledCheckmates() {
            return getEnabledCheckmateIds().length;
        }

        function getHighestSpecificityMatch(matchedIds, enabledOnly = true) {
            if (!Array.isArray(matchedIds) || !matchedIds.length) return null;
            const map = settings.checkmateTypes || {};
            let best = null;
            for (const id of matchedIds) {
                const entry = CHECKMATE_BY_ID[id];
                if (!entry) continue;
                if (enabledOnly && !map[id]) continue;
                if (!best || entry.specificity > best.specificity || (entry.specificity === best.specificity && entry.order > best.order)) {
                    best = entry;
                }
            }
            return best;
        }

        function getCheckersOfKing(b64, kIdx, attackerIsW) {
            const checkers = [];
            if (!b64 || kIdx < 0 || kIdx > 63) return checkers;
            const kr = Math.floor(kIdx / 8), kf = kIdx % 8;
            const isAtt = (ch) => ch !== "." && (attackerIsW ? ch === ch.toUpperCase() : ch === ch.toLowerCase());

            // Pawns
            const pDir = attackerIsW ? 1 : -1;
            const pr = kr + pDir;
            if (pr >= 0 && pr < 8) {
                for (const df of [-1, 1]) {
                    const pf = kf + df;
                    if (pf >= 0 && pf < 8) {
                        const idx = pr * 8 + pf;
                        if (b64[idx] === (attackerIsW ? "P" : "p")) checkers.push({ idx, piece: "p", r: pr, f: pf });
                    }
                }
            }
            // Knights
            const nDirs = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
            for (const [dr, df] of nDirs) {
                const rr = kr + dr, ff = kf + df;
                if (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
                    const idx = rr * 8 + ff;
                    if (b64[idx] === (attackerIsW ? "N" : "n")) checkers.push({ idx, piece: "n", r: rr, f: ff });
                }
            }
            // Orthogonal sliders (R, Q)
            const oDirs = [[-1,0],[1,0],[0,-1],[0,1]];
            for (const [dr, df] of oDirs) {
                let rr = kr + dr, ff = kf + df;
                while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
                    const idx = rr * 8 + ff;
                    const c = b64[idx];
                    if (c !== ".") {
                        if (isAtt(c) && (c.toLowerCase() === "r" || c.toLowerCase() === "q")) {
                            checkers.push({ idx, piece: c.toLowerCase(), r: rr, f: ff });
                        }
                        break;
                    }
                    rr += dr; ff += df;
                }
            }
            // Diagonal sliders (B, Q)
            const dDirs = [[-1,-1],[-1,1],[1,-1],[1,1]];
            for (const [dr, df] of dDirs) {
                let rr = kr + dr, ff = kf + df;
                while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
                    const idx = rr * 8 + ff;
                    const c = b64[idx];
                    if (c !== ".") {
                        if (isAtt(c) && (c.toLowerCase() === "b" || c.toLowerCase() === "q")) {
                            checkers.push({ idx, piece: c.toLowerCase(), r: rr, f: ff });
                        }
                        break;
                    }
                    rr += dr; ff += df;
                }
            }
            return checkers;
        }

        function getEscapeSqInfo(b64, ekIdx, attackerIsW) {
            const kr = Math.floor(ekIdx / 8), kf = ekIdx % 8;
            const isDef = (ch) => ch !== "." && (attackerIsW ? ch === ch.toLowerCase() : ch === ch.toUpperCase());
            let friendlyBlockers = 0;
            let totalAdj = 0;
            const adj = [];
            for (let dr = -1; dr <= 1; dr++) for (let df = -1; df <= 1; df++) {
                if (!dr && !df) continue;
                const rr = kr + dr, ff = kf + df;
                if (rr < 0 || rr > 7 || ff < 0 || ff > 7) continue;
                totalAdj++;
                const idx = rr * 8 + ff;
                const c = b64[idx];
                const blockedByOwn = isDef(c);
                if (blockedByOwn) friendlyBlockers++;
                adj.push({ idx, r: rr, f: ff, dr, df, ch: c, blockedByOwn, attacked: isAttackedBy(b64, idx, attackerIsW) });
            }
            return { friendlyBlockers, totalAdj, adj };
        }

        function countOwnPieces(b64, isW) {
            const out = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0, total: 0, nonK: 0, lightB: 0, darkB: 0 };
            for (let i = 0; i < 64; i++) {
                const c = b64[i];
                if (c === ".") continue;
                const mine = isW ? (c === c.toUpperCase()) : (c === c.toLowerCase());
                if (!mine) continue;
                const lo = c.toLowerCase();
                out[lo]++;
                out.total++;
                if (lo !== "k") out.nonK++;
                if (lo === "b") {
                    const r = Math.floor(i / 8), f = i % 8;
                    if ((r + f) % 2 === 0) out.lightB++;
                    else out.darkB++;
                }
            }
            return out;
        }

        function countHomeRankRestored(b64, isW) {
            const target = isW ? HOME_RANK_WHITE : HOME_RANK_BLACK;
            const row = isW ? 7 : 0;
            let count = 0;
            for (let f = 0; f < 8; f++) {
                if (b64[row * 8 + f] === target[f]) count++;
            }
            return count;
        }

        function classifyCheckmate(prevFen, uci, opts = {}) {
            if (!prevFen || !uci || uci.length < 4 || String(uci).includes("@")) return { isMate: false, matched: [], highest: null };
            let cmBefore, legals, mv;
            try {
                cmBefore = new ChessMini(prevFen);
                legals = cmBefore.genLegalMoves();
                const from = uci.slice(0, 2).toLowerCase(), to = uci.slice(2, 4).toLowerCase(), promo = uci[4] ? uci[4].toLowerCase() : "";
                mv = legals.find(m => m.from === from && m.to === to && (!promo || m.promotion === promo));
                if (!mv) return { isMate: false, matched: [], highest: null };
            } catch (_) {
                return { isMate: false, matched: [], highest: null };
            }

            const attackerSide = cmBefore.turn;
            const attackerIsW = attackerSide === "w";
            const wasCapture = cmBefore.b[mv.toIdx] !== "." || (mv.piece === "p" && mv.toIdx === cmBefore.ep);
            const wasEP = mv.piece === "p" && mv.toIdx === cmBefore.ep && cmBefore.b[mv.toIdx] === ".";
            const wasCastleK = mv.piece === "k" && ((mv.toIdx % 8) - mv.fromF === 2);
            const wasCastleQ = mv.piece === "k" && ((mv.toIdx % 8) - mv.fromF === -2);

            const samePieceOthers = (mv.piece !== "p" && mv.piece !== "k")
                ? legals.filter(o => o.piece === mv.piece && o.to === mv.to && o.fromIdx !== mv.fromIdx)
                : [];
            const disambigFile = samePieceOthers.length > 0 && !samePieceOthers.some(o => o.fromF === mv.fromF);
            const disambigDouble = samePieceOthers.length > 0 && samePieceOthers.some(o => o.fromF === mv.fromF) && samePieceOthers.some(o => o.fromR === mv.fromR);

            const cmAfter = new ChessMini(prevFen);
            cmAfter.commitMove(mv);
            const ekIdx = cmAfter.b.indexOf(attackerIsW ? "k" : "K");
            if (ekIdx < 0) return { isMate: false, matched: [], highest: null };
            const checkers = getCheckersOfKing(cmAfter.b, ekIdx, attackerIsW);
            if (!checkers.length || cmAfter.genLegalMoves().length !== 0) {
                return { isMate: false, matched: [], highest: null };
            }

            const b = cmAfter.b;
            const ekR = Math.floor(ekIdx / 8), ekF = ekIdx % 8;
            const isCorner = (ekR === 0 || ekR === 7) && (ekF === 0 || ekF === 7);
            const isEdgeRank = (ekR === 0 || ekR === 7);
            const isEdgeFile = (ekF === 0 || ekF === 7);
            const isEdge = isEdgeRank || isEdgeFile;
            const isCenter = (ekR >= 2 && ekR <= 5 && ekF >= 2 && ekF <= 5);
            const ply = Number.isFinite(opts.ply) ? opts.ply : (((cmAfter.full - 1) * 2) + (cmAfter.turn === "b" ? 1 : 0));

            const matched = new Set();
            const primaryChecker = checkers[0];
            const movingPieceEndIdx = wasCastleK ? (attackerIsW ? 61 : 5) : (wasCastleQ ? (attackerIsW ? 59 : 3) : mv.toIdx);
            const directCheck = checkers.some(c => c.idx === movingPieceEndIdx);
            const discoveredCheck = checkers.some(c => c.idx !== movingPieceEndIdx && !(wasCastleK || wasCastleQ));
            const castleDiscCheck = (wasCastleK || wasCastleQ) && checkers.some(c => c.idx !== movingPieceEndIdx);
            const doubleCheck = checkers.length >= 2;
            const mainPiece = (directCheck ? (checkers.find(c => c.idx === movingPieceEndIdx) || primaryChecker) : primaryChecker).piece;

            const chebyDist = Math.max(Math.abs(primaryChecker.r - ekR), Math.abs(primaryChecker.f - ekF));
            const isContact = checkers.some(c => Math.max(Math.abs(c.r - ekR), Math.abs(c.f - ekF)) === 1);
            const isLongRange = checkers.some(c => Math.max(Math.abs(c.r - ekR), Math.abs(c.f - ekF)) >= 5);

            // Mating piece
            if (mainPiece === "q" || checkers.some(c => c.piece === "q")) matched.add("piece_queen");
            if (mainPiece === "r" || checkers.some(c => c.piece === "r")) matched.add("piece_rook");
            if (mainPiece === "b" || checkers.some(c => c.piece === "b")) matched.add("piece_bishop");
            if (mainPiece === "n" || checkers.some(c => c.piece === "n")) matched.add("piece_knight");
            if (mainPiece === "p" || checkers.some(c => c.piece === "p")) matched.add("piece_pawn");

            // Delivery mechanism
            if (wasCapture) matched.add("deliv_capture");
            else matched.add("deliv_quiet");
            if (isContact) matched.add("deliv_contact");
            if (isLongRange) matched.add("deliv_long_range");
            if (discoveredCheck) matched.add("deliv_discovered");
            if (discoveredCheck && mv.piece === "k") {
                matched.add("deliv_king_discovery");
                if (isCenter) matched.add("spec_king_center");
            }
            if (doubleCheck) matched.add("deliv_double_check");
            if (mv.promotion === "q") matched.add("deliv_promotion_q");
            if (mv.promotion === "r") matched.add("deliv_underpromo_r");
            if (mv.promotion === "b") matched.add("deliv_underpromo_b");
            if (mv.promotion === "n") matched.add("deliv_underpromo_n");
            if (wasEP) {
                matched.add("deliv_en_passant");
                if (discoveredCheck) matched.add("deliv_en_passant_disc");
            }
            if (wasCastleK) matched.add("deliv_castle_k");
            if (wasCastleQ) matched.add("deliv_castle_q");
            if (castleDiscCheck) matched.add("spec_castle_disc");
            if (!wasCapture && !isContact && chebyDist >= 2) matched.add("spec_quiet_mate");
            if (disambigFile) matched.add("spec_disambig_file");
            if (disambigDouble) matched.add("spec_disambig_double");

            // Board geometry & escape square analysis
            const esc = getEscapeSqInfo(b, ekIdx, attackerIsW);
            const attCnt = countOwnPieces(b, attackerIsW);
            const defCnt = countOwnPieces(b, !attackerIsW);
            const enemyBackRow = attackerIsW ? 0 : 7;
            const enemyForwardDir = attackerIsW ? 1 : -1;
            const attackerPawnChar = attackerIsW ? "P" : "p";
            const isDef = (ch) => ch !== "." && (attackerIsW ? ch === ch.toLowerCase() : ch === ch.toUpperCase());
            const isAtt = (ch) => ch !== "." && (attackerIsW ? ch === ch.toUpperCase() : ch === ch.toLowerCase());
            const hasFriendlyDefenderOf = (idx) => isAttackedBy(b, idx, attackerIsW);
            const ownHomeRestored = countHomeRankRestored(b, attackerIsW);

            if (isEdge) matched.add("end_edge_king");
            if (isCorner) matched.add("pat_corner");
            if (isCenter) matched.add("end_pure_center");
            if (esc.friendlyBlockers === 0) matched.add("end_open_zero_blocker");

            // Smothered Mate
            const isSmothered = mainPiece === "n" && esc.totalAdj > 0 && esc.friendlyBlockers === esc.totalAdj;
            if (isSmothered) {
                matched.add("pat_smothered");
                if (ply <= 14) matched.add("open_smothered");
                if (mv.promotion === "n") matched.add("spec_underpromo_n_smoth");
            }

            // Back-Rank Mate
            const isMajorBackRank = (mainPiece === "r" || mainPiece === "q") && ekR === enemyBackRow && primaryChecker.r === enemyBackRow;
            if (isMajorBackRank) {
                const frontRow = enemyBackRow + enemyForwardDir;
                let frontBlocked = 0;
                let frontCols = 0;
                for (let df = -1; df <= 1; df++) {
                    const ff = ekF + df;
                    if (ff < 0 || ff > 7) continue;
                    frontCols++;
                    if (isDef(b[frontRow * 8 + ff])) frontBlocked++;
                }
                if (frontBlocked >= Math.min(2, frontCols) && frontBlocked === frontCols) {
                    matched.add("pat_back_rank");
                }
                matched.add("pat_corridor");
            }
            if (mainPiece === "p" && ekR === enemyBackRow) matched.add("spec_pawn_backrank");
            if (mainPiece === "p" && (isEdge || esc.friendlyBlockers >= 2)) matched.add("pat_david_goliath");

            // Ladder / Lawnmower Mate (2 major pieces on adjacent edge ranks/files)
            if (isEdge && (mainPiece === "r" || mainPiece === "q")) {
                const otherMajors = [];
                for (let i = 0; i < 64; i++) {
                    if (i === primaryChecker.idx) continue;
                    const c = b[i];
                    if (isAtt(c) && (c.toLowerCase() === "r" || c.toLowerCase() === "q")) {
                        otherMajors.push({ r: Math.floor(i / 8), f: i % 8 });
                    }
                }
                if (otherMajors.some(m => (ekR === enemyBackRow || ekR === (attackerIsW ? 7 : 0)) && Math.abs(m.r - ekR) === 1 && primaryChecker.r === ekR)) {
                    matched.add("pat_ladder");
                } else if (otherMajors.some(m => (ekF === 0 || ekF === 7) && Math.abs(m.f - ekF) === 1 && primaryChecker.f === ekF)) {
                    matched.add("pat_ladder");
                    matched.add("pat_railroad");
                }
            }

            // Kiss of Death (defended Queen adjacent to enemy King)
            if (mainPiece === "q" && isContact && hasFriendlyDefenderOf(primaryChecker.idx)) {
                matched.add("pat_kiss_of_death");
                const myKIdx = b.indexOf(attackerIsW ? "K" : "k");
                if (myKIdx >= 0 && Math.max(Math.abs(Math.floor(myKIdx / 8) - ekR), Math.abs((myKIdx % 8) - ekF)) <= 2) {
                    matched.add("pat_box");
                }
            }

            // Arabian Mate (Corner King + adjacent Rook guarded by Knight 2x2 from the corner)
            if (isCorner && mainPiece === "r" && isContact) {
                const nSupportsArabian = b.some((c, idx) => {
                    if (c !== (attackerIsW ? "N" : "n")) return false;
                    const nr = Math.floor(idx / 8), nf = idx % 8;
                    const is2x2 = Math.abs(nr - ekR) === 2 && Math.abs(nf - ekF) === 2;
                    const guardsR = (Math.abs(nr - primaryChecker.r) === 1 && Math.abs(nf - primaryChecker.f) === 2) ||
                                    (Math.abs(nr - primaryChecker.r) === 2 && Math.abs(nf - primaryChecker.f) === 1);
                    return is2x2 && guardsR;
                });
                if (nSupportsArabian) matched.add("pat_arabian");
            }

            // Anastasia's Mate (Edge file, N on same rank 3 files away controls both inner escape squares, R/Q mates on edge file)
            if (isEdgeFile && (mainPiece === "r" || mainPiece === "q") && primaryChecker.f === ekF && !isCorner) {
                const myNCh = attackerIsW ? "N" : "n";
                const hasAnastasiaN = getOwnIndices(b, myNCh).some(ni => {
                    const nr = Math.floor(ni / 8), nf = ni % 8;
                    return nr === ekR && Math.abs(nf - ekF) === 3;
                });
                if (hasAnastasiaN && esc.friendlyBlockers >= 1) matched.add("pat_anastasia");
            }

            // Epaulette Mate (two enemy pieces flanking the King symmetrically)
            const flankL = ekF > 0 ? b[ekR * 8 + (ekF - 1)] : ".";
            const flankR = ekF < 7 ? b[ekR * 8 + (ekF + 1)] : ".";
            const flankU = ekR > 0 ? b[(ekR - 1) * 8 + ekF] : ".";
            const flankD = ekR < 7 ? b[(ekR + 1) * 8 + ekF] : ".";
            if (((isDef(flankL) && isDef(flankR)) && (primaryChecker.f === ekF)) ||
                ((isDef(flankU) && isDef(flankD)) && (primaryChecker.r === ekR))) {
                if (!isSmothered && (mainPiece === "q" || mainPiece === "r")) matched.add("pat_epaulette");
            }

            // Swallow's Tail & Dovetail (Queen contact mate with 2 diagonal friendly blockers behind King)
            if (mainPiece === "q" && isContact && hasFriendlyDefenderOf(primaryChecker.idx)) {
                const dr = Math.sign(ekR - primaryChecker.r), df = Math.sign(ekF - primaryChecker.f);
                if (dr === 0 || df === 0) {
                    // Orthogonal check -> Swallow's Tail checks diagonal squares behind King
                    const br = ekR + dr, bf = ekF + df;
                    if (br >= 0 && br < 8 && bf >= 0 && bf < 8) {
                        const b1 = dr !== 0 ? (bf > 0 ? b[br * 8 + (bf - 1)] : ".") : (br > 0 ? b[(br - 1) * 8 + bf] : ".");
                        const b2 = dr !== 0 ? (bf < 7 ? b[br * 8 + (bf + 1)] : ".") : (br < 7 ? b[(br + 1) * 8 + bf] : ".");
                        if (isDef(b1) && isDef(b2)) matched.add("pat_swallow_tail");
                    }
                } else {
                    // Diagonal check -> Dovetail checks the two orthogonal squares behind King
                    const b1 = (ekR + dr >= 0 && ekR + dr < 8) ? b[(ekR + dr) * 8 + ekF] : ".";
                    const b2 = (ekF + df >= 0 && ekF + df < 8) ? b[ekR * 8 + (ekF + df)] : ".";
                    if (isDef(b1) && isDef(b2)) matched.add("pat_dovetail");
                }
            }

            const myBIdxs = getOwnIndices(b, attackerIsW ? "B" : "b");
            const myRIdxs = getOwnIndices(b, attackerIsW ? "R" : "r");
            const myQIdxs = getOwnIndices(b, attackerIsW ? "Q" : "q");
            const myNIdxs = getOwnIndices(b, attackerIsW ? "N" : "n");
            const openEsc = esc.adj.filter(s => !s.blockedByOwn);

            // Boden's Mate (2 Bishops on criss-crossing diagonals with clear line-of-sight)
            if (mainPiece === "b" && myBIdxs.length >= 2) {
                const otherBs = myBIdxs.filter(bi => bi !== primaryChecker.idx);
                const cutsEscape = otherBs.some(bi => openEsc.some(s => pieceAttacksSq(b, bi, s.idx)));
                if (cutsEscape && esc.friendlyBlockers >= 1) matched.add("pat_boden");
                if (isCorner && attCnt.lightB >= 1 && attCnt.darkB >= 1 && cutsEscape) matched.add("pat_double_bishop");
            }

            // Balestra Mate (Bishop mates while Queen actually guards an escape square)
            if (mainPiece === "b" && myQIdxs.length >= 1 && myQIdxs.some(qi => openEsc.some(s => pieceAttacksSq(b, qi, s.idx)))) {
                matched.add("pat_balestra");
            }

            // Opera Mate / Mayet's Mate / Morphy's / Pillsbury's / Réti's / Greco's (verified line-of-sight)
            if (mainPiece === "r" && myBIdxs.length >= 1) {
                const bSupportsR = myBIdxs.some(bi => pieceAttacksSq(b, bi, primaryChecker.idx));
                if (ekR === enemyBackRow && bSupportsR) {
                    matched.add("pat_opera");
                    if (isCorner || ekF === 1 || ekF === 6) matched.add("pat_mayet");
                }
                if (isCorner && myBIdxs.some(bi => openEsc.some(s => pieceAttacksSq(b, bi, s.idx)))) {
                    matched.add("pat_pillsbury");
                }
            }
            if (mainPiece === "b" && myRIdxs.length >= 1) {
                const rGuardsEsc = myRIdxs.some(ri => openEsc.some(s => pieceAttacksSq(b, ri, s.idx)));
                const rDefendsB = myRIdxs.some(ri => pieceAttacksSq(b, ri, primaryChecker.idx));
                if (isCorner && rGuardsEsc) matched.add("pat_morphy");
                if (rDefendsB && esc.friendlyBlockers >= 1) matched.add("pat_reti");
            }
            if ((mainPiece === "q" || mainPiece === "r") && isEdgeFile && myBIdxs.length >= 1 && esc.friendlyBlockers >= 1 &&
                myBIdxs.some(bi => openEsc.some(s => pieceAttacksSq(b, bi, s.idx)) || pieceAttacksSq(b, bi, primaryChecker.idx))) {
                matched.add("pat_greco");
            }

            // Hook Mate (Rook defended by Knight defended by Pawn)
            if (mainPiece === "r" && isContact) {
                const knights = [];
                for (let i = 0; i < 64; i++) if (b[i] === (attackerIsW ? "N" : "n")) knights.push(i);
                const hookHit = knights.some(ni => {
                    const nr = Math.floor(ni / 8), nf = ni % 8;
                    const guardsR = (Math.abs(nr - primaryChecker.r) === 1 && Math.abs(nf - primaryChecker.f) === 2) ||
                                    (Math.abs(nr - primaryChecker.r) === 2 && Math.abs(nf - primaryChecker.f) === 1);
                    if (!guardsR) return false;
                    const pRow = nr + (attackerIsW ? 1 : -1);
                    return pRow >= 0 && pRow < 8 && (
                        (nf > 0 && b[pRow * 8 + (nf - 1)] === attackerPawnChar) ||
                        (nf < 7 && b[pRow * 8 + (nf + 1)] === attackerPawnChar)
                    );
                });
                if (hookHit) matched.add("pat_hook");
            }

            // Blind Swine (2 connected Rooks on enemy's 2nd/7th rank)
            const seventhRow = attackerIsW ? 1 : 6;
            if (mainPiece === "r" && (ekR === enemyBackRow || ekR === seventhRow)) {
                const rOn7 = myRIdxs.filter(i => Math.floor(i / 8) === seventhRow);
                const connectedOn7 = rOn7.length >= 2 && rOn7.some((a, ai) => rOn7.slice(ai + 1).some(c => pieceAttacksSq(b, a, c)));
                if (connectedOn7) matched.add("pat_blind_swine");
            }

            // Damiano's / Lolli's / Max Lange's
            if (mainPiece === "q" && isContact) {
                const suppRow = primaryChecker.r + (attackerIsW ? 1 : -1);
                const pawnSup = suppRow >= 0 && suppRow < 8 && (
                    (primaryChecker.f > 0 && b[suppRow * 8 + (primaryChecker.f - 1)] === attackerPawnChar) ||
                    (primaryChecker.f < 7 && b[suppRow * 8 + (primaryChecker.f + 1)] === attackerPawnChar)
                );
                if (pawnSup) {
                    matched.add("pat_damiano");
                    if (primaryChecker.r === (attackerIsW ? 1 : 6) && esc.friendlyBlockers >= 1) matched.add("pat_lolli");
                }
                if (isEdge && myBIdxs.some(bi => pieceAttacksSq(b, bi, primaryChecker.idx))) matched.add("pat_max_lange");
            }

            // Kill Box / Triangle (R + Q both actively coordinating around the King)
            if ((mainPiece === "r" || mainPiece === "q") && myQIdxs.length >= 1 && myRIdxs.length >= 1 && isEdge) {
                const qActive = myQIdxs.some(qi => qi === primaryChecker.idx || openEsc.some(s => pieceAttacksSq(b, qi, s.idx)) || pieceAttacksSq(b, qi, primaryChecker.idx));
                const rActive = myRIdxs.some(ri => ri === primaryChecker.idx || openEsc.some(s => pieceAttacksSq(b, ri, s.idx)) || pieceAttacksSq(b, ri, primaryChecker.idx));
                if (qActive && rActive) {
                    matched.add("pat_kill_box");
                    const defendedByPartner = (mainPiece === "r" ? myQIdxs : myRIdxs).some(pi => pieceAttacksSq(b, pi, primaryChecker.idx));
                    if (isContact && defendedByPartner) matched.add("pat_triangle");
                }
            }

            // Suffocation / Blackburne's / Vuković (verified piece involvement)
            if (mainPiece === "n" && isCorner && myBIdxs.some(bi => openEsc.some(s => pieceAttacksSq(b, bi, s.idx)))) {
                matched.add("pat_suffocation");
            }
            if (mainPiece === "n" && myBIdxs.length >= 2 && isEdge) {
                const activeBs = myBIdxs.filter(bi => openEsc.some(s => pieceAttacksSq(b, bi, s.idx)));
                if (activeBs.length >= 2) matched.add("pat_blackburne");
            }
            if (mainPiece === "r" && isEdge && myNIdxs.some(ni => pieceAttacksSq(b, ni, primaryChecker.idx))) {
                const myKIdx = b.indexOf(attackerIsW ? "K" : "k");
                if (myKIdx >= 0 && Math.max(Math.abs(Math.floor(myKIdx / 8) - ekR), Math.abs((myKIdx % 8) - ekF)) <= 2) {
                    matched.add("pat_vukovic");
                }
            }

            // Endgame & Minor-Piece mates
            if (attCnt.q === 0 && attCnt.r === 0 && attCnt.p === 0) {
                matched.add("pat_minor_box");
                if (attCnt.b === 1 && attCnt.n === 1 && isCorner) matched.add("pat_bishop_knight");
                if (attCnt.b === 0 && attCnt.n === 2) matched.add("pat_twin_knight");
            }
            if (attCnt.nonK === 1 && attCnt.q === 1) matched.add("end_queen_only");
            if (attCnt.nonK === 1 && attCnt.r === 1) matched.add("end_rook_only");
            if (attCnt.nonK === 2 && attCnt.r === 2 && defCnt.nonK === 0) matched.add("end_two_rooks");
            if (mainPiece === "p" && attCnt.q === 0 && attCnt.r === 0 && attCnt.b === 0 && attCnt.n === 0) matched.add("end_pawn_only");

            // Opening mates
            if (ply <= 4) matched.add("open_fools");
            if (ply <= 10 && mainPiece === "q" && wasCapture && (mv.to === "f7" || mv.to === "f2")) matched.add("open_scholars");

            // Reset Checkmates (require bare enemy King so early mates like Scholar's Mate never false-match)
            const isResetFinaleSq = mv.to === (attackerIsW ? "d1" : "d8");
            if (defCnt.nonK === 0 && mainPiece === "q" && ownHomeRestored >= 7 && (isResetFinaleSq || ownHomeRestored === 8)) {
                matched.add("spec_reset_white_like");
                if (ownHomeRestored === 8 && isResetFinaleSq) matched.add("spec_reset_double");
            }

            const matchedArr = Array.from(matched).sort((a, z) => (CHECKMATE_BY_ID[z]?.specificity || 0) - (CHECKMATE_BY_ID[a]?.specificity || 0));
            return {
                isMate: true,
                matched: matchedArr,
                highest: getHighestSpecificityMatch(matchedArr, false),
                highestEnabled: getHighestSpecificityMatch(matchedArr, true),
                san: cmBefore.uciToSAN(uci)
            };
        }

        function isDrawRiskMove(cmBefore, mv, fenAfter) {
            if (!cmBefore || !mv || !fenAfter) return true;
            const cmAfter = new ChessMini(fenAfter);
            const ekIdx = cmAfter.b.indexOf(cmAfter.turn === "w" ? "K" : "k");
            const inCheck = ekIdx >= 0 && isAttackedBy(cmAfter.b, ekIdx, cmAfter.turn !== "w");
            const legalsAfter = cmAfter.genLegalMoves();
            // Stalemate check
            if (legalsAfter.length === 0 && !inCheck) return true;
            // 50-move draw guard
            if (cmAfter.half >= 94) return true;
            // Threefold repetition guard
            const bKey = fenAfter.split(" ")[0];
            const sideKey = cmAfter.turn;
            const fullKey = `${cmAfter.b.join("")}|${sideKey}`;
            if ((state.posVisitCounts?.[fullKey] || 0) >= 2) return true;
            if (state.fenHistory?.slice(-8).filter(f => f && f.split(" ")[0] === bKey && f.split(" ")[1] === sideKey).length >= 2) return true;
            return false;
        }

        // Reset Checkmate state machine: Cleanup -> Rebuild/Park -> Aman's 20-move finale (verified legal at every step).
        function stepResetCheckmate(fen, side, pv1, legals) {
            if (!fen || !Array.isArray(legals) || !legals.length) return null;
            const isW = side === "w";
            const cm = new ChessMini(fen);
            if (cm.half >= 86) return null; // Never risk 50-move draw

            const attCnt = countOwnPieces(cm.b, isW);
            const defCnt = countOwnPieces(cm.b, !isW);
            const homeRow = isW ? 7 : 0;
            const targetHome = isW ? HOME_RANK_WHITE : HOME_RANK_BLACK;

            // Need enough material (at least Q+R+B+N surviving or promotable pawns)
            const needTotal = { r: 2, n: 2, b: 2, q: 1 };
            const missing = Math.max(0, needTotal.r - attCnt.r) +
                            Math.max(0, needTotal.n - attCnt.n) +
                            Math.max(0, needTotal.b - attCnt.b) +
                            Math.max(0, needTotal.q - attCnt.q);
            if (missing > attCnt.p) return null;
            if (attCnt.q < 1 && attCnt.p < 1) return null;

            const isHungToBareKing = (simCm, sqIdx) => {
                const ekIdx = simCm.b.indexOf(isW ? "k" : "K");
                if (ekIdx < 0) return true;
                const kr = Math.floor(ekIdx / 8), kf = ekIdx % 8;
                const sr = Math.floor(sqIdx / 8), sf = sqIdx % 8;
                return Math.max(Math.abs(kr - sr), Math.abs(kf - sf)) <= 1 && !isAttackedBy(simCm.b, sqIdx, isW);
            };

            // Phase 1: Safe cleanup when enemy still has non-king pieces and position is crushing
            if (defCnt.nonK > 0 && (pv1?.cpMover >= 900 || (pv1?.type === "mate" && pv1.rawVal > 0))) {
                let bestCap = null;
                let bestCapVal = -1;
                for (const m of legals) {
                    const victim = cm.b[m.toIdx];
                    if (victim === ".") continue;
                    const val = PIECE_VAL[victim.toLowerCase()] || 0;
                    if (val <= 0) continue;
                    const sim = new ChessMini(fen);
                    sim.commitMove(m);
                    if (isDrawRiskMove(cm, m, sim.fen())) continue;
                    if (isAttackedBy(sim.b, m.toIdx, !isW) && !isAttackedBy(sim.b, m.toIdx, isW)) continue;
                    if (val > bestCapVal) { bestCapVal = val; bestCap = m; }
                }
                if (bestCap) return { uci: bestCap.from + bestCap.to + (bestCap.promotion || ""), phase: "RESET-CLEANUP" };
                return null;
            }

            // Phase 3: Check if Aman's 20-move finale sequence can continue cleanly when enemy has only King
            if (defCnt.nonK === 0) {
                const seq = isW ? RESET_SEQ_WHITE : RESET_SEQ_BLACK;
                const stepIdx = state._resetMateSeqIdx || 0;
                if (stepIdx < seq.length) {
                    const wantUci = seq[stepIdx];
                    const found = legals.find(m => (m.from + m.to + (m.promotion || "")) === wantUci);
                    if (found) {
                        const simCm = new ChessMini(fen);
                        simCm.commitMove(found);
                        const nextFen = simCm.fen();
                        const ekIdx = simCm.b.indexOf(isW ? "k" : "K");
                        const oppKOnBad = (isW && ekIdx === (5 * 8 + 6)) || (!isW && ekIdx === (2 * 8 + 6));
                        if (!oppKOnBad && !isHungToBareKing(simCm, found.toIdx) && !isDrawRiskMove(cm, found, nextFen)) {
                            // Only start sequence from index 0 once all 8 home-rank pieces are restored
                            if (stepIdx > 0 || countHomeRankRestored(cm.b, isW) === 8) {
                                state._resetMateSeqIdx = stepIdx + 1;
                                return { uci: wantUci, phase: `RESET ${stepIdx + 1}/${seq.length}` };
                            }
                        }
                    }
                }
                // Reset sequence index if we drifted out of the scripted line
                if (stepIdx > 0) state._resetMateSeqIdx = 0;
            }

            // Phase 2: When enemy has only King, promote missing pieces (underpromote when needed) & steer home
            if (defCnt.nonK === 0 && (pv1?.cpMover >= 900 || (pv1?.type === "mate" && pv1.rawVal > 0))) {
                // 2a) Promote pawns into whichever piece is missing first
                const promoMoves = legals.filter(m => m.promotion);
                if (promoMoves.length) {
                    const wantOrder = [
                        attCnt.q < 1 ? "q" : null,
                        attCnt.r < 2 ? "r" : null,
                        attCnt.b < 2 ? "b" : null,
                        attCnt.n < 2 ? "n" : null
                    ].filter(Boolean);
                    for (const pr of wantOrder) {
                        const pm = promoMoves.find(m => m.promotion === pr);
                        if (pm) {
                            const sim = new ChessMini(fen);
                            sim.commitMove(pm);
                            if (!isHungToBareKing(sim, pm.toIdx) && !isDrawRiskMove(cm, pm, sim.fen())) {
                                return { uci: pm.from + pm.to + pm.promotion, phase: `RESET-PROMO=${pr.toUpperCase()}` };
                            }
                        }
                    }
                }
                // 2b) Move an off-home piece directly onto its open home square
                for (let f = 0; f < 8; f++) {
                    const homeIdx = homeRow * 8 + f;
                    const wantCh = targetHome[f];
                    if (cm.b[homeIdx] === wantCh) continue;
                    const moveHome = legals.find(m => m.toIdx === homeIdx && cm.b[m.fromIdx] === wantCh);
                    if (moveHome) {
                        const sim = new ChessMini(fen);
                        sim.commitMove(moveHome);
                        if (!isHungToBareKing(sim, moveHome.toIdx) && !isDrawRiskMove(cm, moveHome, sim.fen())) {
                            return { uci: moveHome.from + moveHome.to, phase: "RESET-PARK" };
                        }
                    }
                }
                // 2c) Multi-move parking: move an off-home piece closer to its target home square
                let bestStep = null;
                let bestImprove = 0;
                for (let f = 0; f < 8; f++) {
                    const homeIdx = homeRow * 8 + f;
                    const wantCh = targetHome[f];
                    if (cm.b[homeIdx] === wantCh) continue;
                    const hr = Math.floor(homeIdx / 8), hf = homeIdx % 8;
                    for (const m of legals) {
                        if (cm.b[m.fromIdx] !== wantCh) continue;
                        const dBefore = Math.abs(m.fromR - hr) + Math.abs(m.fromF - hf);
                        const dAfter = Math.abs(Math.floor(m.toIdx / 8) - hr) + Math.abs((m.toIdx % 8) - hf);
                        const gain = dBefore - dAfter;
                        if (gain <= bestImprove) continue;
                        const sim = new ChessMini(fen);
                        sim.commitMove(m);
                        if (isHungToBareKing(sim, m.toIdx) || isDrawRiskMove(cm, m, sim.fen())) continue;
                        bestImprove = gain;
                        bestStep = m;
                    }
                }
                if (bestStep) return { uci: bestStep.from + bestStep.to, phase: "RESET-PARK" };
            }
            return null;
        }

        function getNeededPieceBias(enabledIds) {
            const need = new Set();
            for (const id of enabledIds) {
                if (id.includes("bishop") || id === "pat_boden" || id === "pat_opera" || id === "pat_balestra" || id === "pat_morphy" || id === "pat_pillsbury" || id === "pat_reti" || id === "pat_blackburne" || id === "pat_suffocation" || id === "pat_mayet") need.add("b");
                if (id.includes("knight") || id === "pat_smothered" || id === "pat_arabian" || id === "pat_anastasia" || id === "pat_hook" || id === "pat_vukovic" || id === "pat_blackburne" || id === "pat_suffocation" || id === "pat_twin_knight" || id === "pat_bishop_knight") need.add("n");
                if (id.includes("rook") || id === "pat_back_rank" || id === "pat_blind_swine" || id === "pat_arabian" || id === "pat_anastasia" || id === "pat_opera" || id === "pat_hook" || id === "pat_kill_box" || id === "pat_triangle") need.add("r");
                if (id.includes("pawn") || id === "deliv_en_passant" || id === "deliv_en_passant_disc" || id.includes("underpromo") || id === "pat_david_goliath" || id === "spec_pawn_backrank" || id === "spec_reset_white_like" || id === "spec_reset_double") need.add("p");
                if (id.includes("castle")) { need.add("k"); need.add("r"); }
                if (id.includes("queen") || id === "pat_kiss_of_death" || id === "pat_dovetail" || id === "pat_swallow_tail" || id === "pat_damiano" || id === "pat_lolli" || id === "pat_box") need.add("q");
            }
            return need;
        }

        function getMultiPvTargetForCheckmate(baseCount, game = null) {
            if (!isCheckmateTargetingActive(game)) return baseCount;
            return Math.max(baseCount, 9);
        }

        // Intercepts winning positions to steer toward the highest-specificity enabled checkmate target.
        // Strictly preserves guaranteed victory (never blunders stalemate, repetition, 50-move, or losing line).
        function pickCheckmateTargetMove(bestMove, mpv, fen, opts = {}) {
            const pv1 = mpv?.[1];
            if (!isCheckmateTargetingActive(opts.game) || !fen || !pv1 || !pv1.move) return null;
            if (state.searchTrace?.isScramble || state.searchTrace?.isFlagOpp) return null;
            const myMs = state.searchTrace?.myMs;
            if (Number.isFinite(myMs) && myMs <= 12000) return null;

            const enabledIds = getEnabledCheckmateIds();
            if (!enabledIds.length) return null;

            const isWinningMate = pv1.type === "mate" && pv1.rawVal > 0;
            const isCrushing = (typeof pv1.cpMover === "number" && pv1.cpMover >= 900);
            const isStrongEdge = (typeof pv1.cpMover === "number" && pv1.cpMover >= 550);
            if (!isWinningMate && !isCrushing && !isStrongEdge) return null;

            let cm, legals;
            try {
                cm = new ChessMini(fen);
                legals = cm.genLegalMoves();
            } catch (_) {
                return null;
            }
            if (!legals.length || cm.half >= 94) return null;
            const side = cm.turn;
            const isW = side === "w";
            const ply = ((cm.full - 1) * 2) + (isW ? 0 : 1);

            // 1) Scan ALL legal Mate-in-1 moves locally first (guarantees instant matching mate even if SF picked a different M1).
            let bestM1 = null;
            let bestM1Spec = -1;
            let anyM1 = null;
            for (const m of legals) {
                const uci = m.from + m.to + (m.promotion || "");
                const res = classifyCheckmate(fen, uci, { ply });
                if (!res.isMate) continue;
                if (!anyM1) anyM1 = { move: uci, res };
                if (res.highestEnabled && res.highestEnabled.specificity > bestM1Spec) {
                    bestM1Spec = res.highestEnabled.specificity;
                    bestM1 = { move: uci, res };
                }
            }
            if (bestM1) {
                state._lastCmTargetTag = `CM: ${bestM1.res.highestEnabled.name}`;
                return {
                    move: bestM1.move,
                    type: "mate",
                    whiteVal: isW ? 1 : -1,
                    rawVal: 1,
                    cpMover: 29900,
                    pv: bestM1.move,
                    cmTarget: bestM1.res.highestEnabled
                };
            }

            // 2) Inspect MultiPV mate lines for exact matches at PV leaf.
            const pvKeys = Object.keys(mpv || {}).map(Number).filter(n => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
            let bestPvMatch = null;
            let bestPvSpec = -1;
            for (const k of pvKeys) {
                const entry = mpv[k];
                if (!entry?.move || entry.type !== "mate" || entry.rawVal <= 0) continue;
                const line = typeof entry.pv === "string" ? entry.pv.trim().split(/\s+/).filter(Boolean) : [entry.move];
                if (line.length < 1 || line.length > 20) continue;
                const walk = new ChessMini(fen);
                let prevWalkFen = fen;
                let lastUci = "";
                let okWalk = true;
                for (const step of line) {
                    prevWalkFen = walk.fen();
                    if (!walk.moveUCI(step)) { okWalk = false; break; }
                    lastUci = step;
                }
                if (!okWalk || !lastUci) continue;
                const cls = classifyCheckmate(prevWalkFen, lastUci, { ply: ply + line.length - 1 });
                if (cls.isMate && cls.highestEnabled && cls.highestEnabled.specificity > bestPvSpec) {
                    bestPvSpec = cls.highestEnabled.specificity;
                    bestPvMatch = { entry, cls };
                }
            }
            if (bestPvMatch) {
                state._lastCmTargetTag = `CM: ${bestPvMatch.cls.highestEnabled.name}`;
                return bestPvMatch.entry;
            }

            // Only steer away from default bestMove when overwhelmingly winning (forced mate or >= +9.0).
            if (!isWinningMate && !isCrushing) return null;

            // 3) Reset Checkmate phased planner (when Reset Mate is enabled)
            const wantReset = enabledIds.includes("spec_reset_white_like") || enabledIds.includes("spec_reset_double");
            if (wantReset) {
                const rStep = stepResetCheckmate(fen, side, pv1, legals);
                if (rStep) {
                    const matchPv = pvKeys.map(k => mpv[k]).find(p => p?.move === rStep.uci);
                    // Verify step is either in safe winning MultiPV or enemy has only King (cannot refute!)
                    const defCnt = countOwnPieces(cm.b, !isW);
                    const safeToPlay = defCnt.nonK === 0 || (rStep.phase === "RESET-CLEANUP" && isCrushing) || (matchPv && (matchPv.type === "mate" ? matchPv.rawVal > 0 : (matchPv.cpMover ?? 0) >= 600));
                    if (safeToPlay) {
                        state._lastCmTargetTag = rStep.phase;
                        return matchPv || {
                            move: rStep.uci,
                            type: pv1.type,
                            whiteVal: pv1.whiteVal,
                            rawVal: pv1.rawVal,
                            cpMover: pv1.cpMover,
                            pv: rStep.uci
                        };
                    }
                }
            }

            // 4) Piece-preservation / castling / underpromotion / non-mate deferral steering across safe winning MultiPV lines
            const needed = getNeededPieceBias(enabledIds);
            const wantCastleK = enabledIds.includes("deliv_castle_k");
            const wantCastleQ = enabledIds.includes("deliv_castle_q");
            const wantUnderN = enabledIds.includes("deliv_underpromo_n") || enabledIds.includes("spec_underpromo_n_smoth");
            const wantUnderB = enabledIds.includes("deliv_underpromo_b");
            const wantUnderR = enabledIds.includes("deliv_underpromo_r");
            const wantNoM1Yet = Boolean(anyM1 && cm.half < 82);

            let bestSteer = null;
            let bestSteerScore = -1e9;
            for (const k of pvKeys) {
                const entry = mpv[k];
                if (!entry?.move) continue;
                // Never lose a forced win or drop below +6.0
                if (entry.type === "mate" && entry.rawVal < 0) continue;
                if (entry.type !== "mate" && (entry.cpMover ?? -9999) < 600) continue;

                const mvObj = legals.find(m => (m.from + m.to + (m.promotion || "")) === entry.move);
                if (!mvObj) continue;
                const simCm = new ChessMini(fen);
                simCm.commitMove(mvObj);
                const nf = simCm.fen();
                if (isDrawRiskMove(cm, mvObj, nf)) continue;

                let sc = 0;
                const movedRes = classifyCheckmate(fen, entry.move, { ply });
                if (movedRes.isMate && !movedRes.highestEnabled && wantNoM1Yet) sc -= 400; // Defer unwanted mate-in-1 safely

                // Reward preserving castling rights when castling mate is desired
                if (wantCastleK && simCm.castling.includes(isW ? "K" : "k")) sc += 45;
                if (wantCastleQ && simCm.castling.includes(isW ? "Q" : "q")) sc += 45;
                if ((wantCastleK || wantCastleQ) && mvObj.piece === "k" && Math.abs((mvObj.toIdx % 8) - mvObj.fromF) !== 2) sc -= 60;

                // Reward underpromotions when requested
                if (wantUnderN && mvObj.promotion === "n") sc += 120;
                if (wantUnderB && mvObj.promotion === "b") sc += 120;
                if (wantUnderR && mvObj.promotion === "r") sc += 120;

                // Reward advancing pawns toward promotion when pawn/underpromo/reset mate is desired
                if ((wantUnderN || wantUnderB || wantUnderR || needed.has("p")) && mvObj.piece === "p") {
                    sc += (isW ? (6 - Math.floor(mvObj.toIdx / 8)) : Math.floor(mvObj.toIdx / 8)) * 4;
                }
                // Slight preference for moving/activating needed mating pieces safely
                if (needed.has(mvObj.piece) && !movedRes.isMate) sc += 8;
                // Prefer keeping winning advantage huge
                if (entry.type === "mate" && entry.rawVal > 0) sc += 25 - Math.min(20, entry.rawVal);
                else sc += Math.min(20, Math.floor((entry.cpMover || 0) / 150));

                if (sc > bestSteerScore) { bestSteerScore = sc; bestSteer = entry; }
            }
            if (bestSteer && bestSteer.move !== pv1.move) {
                state._lastCmTargetTag = "CM-STEER";
                return bestSteer;
            }
            return null;
        }

        // Auto-disables ONLY the single highest-specificity enabled toggle when a checkmate is achieved by us.
        function handleAchievedCheckmate(prevFen, uci, opts = {}) {
            if (!prevFen || !uci || isPuzzlePage() || isFairyVariantContext(opts.game ?? getActiveGame())) return null;
            const res = classifyCheckmate(prevFen, uci, opts);
            if (!res.isMate) return null;
            state._lastAchievedCheckmate = { ...res, at: performance.now() };
            state._resetMateSeqIdx = 0;

            if (!settings.checkmateTypeEnabled || !settings.checkmateAutoDisable) return res;
            const hit = res.highestEnabled;
            if (!hit) return res;

            const { saveSetting } = require("core/storage.js");
            const next = { ...(settings.checkmateTypes || {}), [hit.id]: false };
            saveSetting("checkmateTypes", next);
            if (typeof state._updateCheckmateTypeBtn === "function") state._updateCheckmateTypeBtn();
            if (typeof state._renderCheckmateTypeModal === "function" && state.ui?.checkmateTypeModalOv?.style?.display === "flex") {
                state._renderCheckmateTypeModal();
            }
            try {
                const formatLiveResult = require("analysis/dispatch.js").formatLiveResult;
                state.lastLiveResult = formatLiveResult("#", { text: `Checkmate Achieved!`, color: "#3fb950" }, "", `Disabled: ${hit.name} (S${hit.specificity})`);
            } catch (_) {}
            return { ...res, disabledId: hit.id, disabledName: hit.name };
        }

        Object.assign(exports, {
            CM_GROUPS,
            CHECKMATE_CATALOG,
            CHECKMATE_BY_ID,
            CHECKMATE_PRESETS,
            RESET_SEQ_WHITE,
            RESET_SEQ_BLACK,
            isCheckmateTargetingActive,
            getEnabledCheckmateIds,
            countEnabledCheckmates,
            getHighestSpecificityMatch,
            classifyCheckmate,
            stepResetCheckmate,
            getMultiPvTargetForCheckmate,
            pickCheckmateTargetMove,
            handleAchievedCheckmate
        });
    });

    // --- module: chess/chessground-adapter.js ---
    __BC.define("chess/chessground-adapter.js", function (module, exports, require) {
        const { RT } = require("core/runtime.js");
        const { isPuzzlePage, isBoardFlipped, detectActiveVariant } = require("core/config.js");
        const { _wsState } = require("hooks/ws-capture.js");
        const { isAttackedBy, detectMoveBetweenFens } = require("chess/board-fen.js");
        const { ChessMini } = require("chess/chess-mini.js");
        const isValidStandardFen = (...args) => require("analysis/clocks.js").isValidStandardFen(...args);

        // --- CHESSGROUND / LIVE GAME ADAPTER ---
        const _cgCache = RT.cgCache;
        const CG_ROLE_ENTRIES = [["pawn", "p"], ["knight", "n"], ["bishop", "b"], ["rook", "r"], ["queen", "q"], ["king", "k"]];

        function getCgInitData() {
            if (_cgCache.initData !== undefined && _cgCache.pathAtLoad === location.pathname) {
                return _cgCache.initData;
            }
            try {
                const el = document.getElementById("page-init-data");
                if (el && el.textContent) {
                    _cgCache.initData = JSON.parse(el.textContent);
                    _cgCache.pathAtLoad = location.pathname;
                    return _cgCache.initData;
                }
                if (document.readyState !== "loading") {
                    _cgCache.initData = null;
                    _cgCache.pathAtLoad = location.pathname;
                }
            } catch (_) {
                _cgCache.initData = null;
                _cgCache.pathAtLoad = location.pathname;
            }
            return _cgCache.initData ?? null;
        }

        function getCgDomMoves() {
            const roundApp = document.querySelector(".round__app");
            if (!roundApp) return { sans: [], hasResult: false, activeIdx: -1, atStart: false, isBrowsing: false };
            const navWrap = roundApp.querySelector("rm6 rb1, rm6 .buttons") ||
                roundApp.querySelector("button.repeatable[data-ply], button.repeatable[data-act]")?.parentElement ||
                null;
            const moveWidget = navWrap?.parentElement;
            const moveListEl = roundApp.querySelector("rm6 l4x, l4x") || moveWidget?.children?.[1];
            let repBtns = navWrap ? Array.from(navWrap.querySelectorAll("button.repeatable")) : [];
            if (repBtns.length < 4 && navWrap) {
                repBtns = Array.from(navWrap.querySelectorAll("button")).filter(b =>
                    !b.classList.contains("flip") &&
                    b.getAttribute("data-icon") !== "" &&
                    !/flip/i.test(`${b.title || ""} ${b.getAttribute("aria-label") || ""}`)
                );
            }
            const prevBtn = repBtns.length >= 4 ? repBtns[1] : (repBtns[0] || null);
            const nextBtn = repBtns.length >= 4 ? repBtns[2] : (repBtns[1] || null);
            const lastBtn = repBtns.length >= 4 ? repBtns[3] : null;
            const isDis = (b) => Boolean(!b || b.disabled || b.classList.contains("disabled") || b.getAttribute("aria-disabled") === "true");
            const isBrowsing = Boolean((nextBtn && !isDis(nextBtn)) || (lastBtn && !isDis(lastBtn)));
            if (!moveListEl) return { sans: [], hasResult: false, activeIdx: -1, atStart: false, isBrowsing };
            const sans = [];
            let hasResult = false;
            let activeIdx = -1;
            const kwdbNodes = moveListEl.querySelectorAll("kwdb");
            const items = kwdbNodes.length ? Array.from(kwdbNodes) : Array.from(moveListEl.children);
            for (const child of items) {
                if (child.tagName === "DIV" || child.tagName === "I5Z" || child.classList.contains("result-wrap")) {
                    if (child.classList.contains("result-wrap")) hasResult = true;
                    continue;
                }
                const txt = child.textContent.trim().split(/\s+/)[0] || "";
                if (!txt || /^\d+\.*$/.test(txt)) continue;
                if (/^(1-0|0-1|1\/2-1\/2|½-½|\*)$/.test(txt)) { hasResult = true; continue; }
                sans.push(txt);
                if (child.classList.contains("a1t") || child.classList.contains("active") || child.getAttribute("aria-current") || child.querySelector?.(".a1t, .active")) {
                    activeIdx = sans.length;
                }
            }
            if (moveListEl.querySelector(".result-wrap")) hasResult = true;
            const atStart = Boolean(sans.length > 0 && activeIdx === -1 && prevBtn && isDis(prevBtn) && isBrowsing);
            return { sans, hasResult, activeIdx, atStart, isBrowsing };
        }

        function getCgPlayingColor() {
            if (!document.body.classList.contains("playing")) return null;
            const userTagEl = document.getElementById("user_tag");
            const myUser = (document.body.dataset.user || document.body.dataset.username || userTagEl?.dataset?.sfOrigText || userTagEl?.textContent || "").trim().toLowerCase();
            if (myUser) {
                const readLinkUser = (el) => {
                    if (!el) return "";
                    const href = el.getAttribute("href") || "";
                    const m = href.match(/\/@\/([^/?#]+)/);
                    if (m) return m[1].toLowerCase();
                    for (const n of el.childNodes) {
                        if (n.nodeType === 3 && n.textContent.trim()) return n.textContent.trim().toLowerCase();
                    }
                    return el.textContent.trim().toLowerCase();
                };
                const wName = readLinkUser(document.querySelector(".game__meta__players .player.white .user-link"));
                const bName = readLinkUser(document.querySelector(".game__meta__players .player.black .user-link"));
                if (wName && wName === myUser) return 1;
                if (bName && bName === myUser) return 2;
            }
            if (document.querySelector(".rcontrols .rematch.white")) return 1;
            if (document.querySelector(".rcontrols .rematch.black")) return 2;
            const botClock = document.querySelector(".rclock-bottom");
            if (botClock?.classList.contains("rclock-black")) return 2;
            if (botClock?.classList.contains("rclock-white")) return 1;
            const cgWrap = document.querySelector(".round__app__board .cg-wrap");
            if (cgWrap?.classList.contains("orientation-black")) return 2;
            if (cgWrap?.classList.contains("orientation-white")) return 1;
            const init = getCgInitData();
            if (location.pathname === _cgCache.pathAtLoad && init?.data?.player?.color) {
                return init.data.player.color === "black" ? 2 : 1;
            }
            return null;
        }

        function isCgGameOver(domHasResult) {
            if (_wsState.ended || domHasResult) return true;
            if (document.querySelector(".result-wrap, .rcontrols .follow-up .new-opponent")) return true;
            const stEl = document.querySelector(".game__meta .status, section.status");
            if (stEl) {
                const st = stEl.textContent.toLowerCase();
                if (/checkmate|resign|time out|stalemate|draw|aborted|no start|cancel|victorious|mate|cheat/.test(st)) return true;
            }
            return false;
        }

        function readCgDomBoardState() {
            const boardEl = document.querySelector(".puzzle__board cg-board, .puz-board cg-board, .storm__board cg-board, .racer__board cg-board, cg-board");
            if (!boardEl) return null;
            const rect = boardEl.getBoundingClientRect();
            const bw = boardEl.clientWidth || rect.width;
            const bh = boardEl.clientHeight || rect.height;
            if (!bw || !bh) return null;
            const wrap = boardEl.closest(".cg-wrap");
            const flipped = Boolean(wrap?.classList?.contains("orientation-black"));
            const sqW = bw / 8, sqH = bh / 8;
            const grid = Array.from({ length: 8 }, () => new Array(8).fill("."));
            const roleEntries = CG_ROLE_ENTRIES;
            const pieceAtKey = {};
            let wKings = 0, bKings = 0;

            const animTol = Math.max(3.5, sqW * 0.08);
            let isAnimating = false;
            const parseColRow = (el, checkAnim = false) => {
                const tr = el.style?.transform || "";
                if (!tr.includes("%")) {
                    const m = tr.match(/translate(?:3d)?\(\s*(-?[\d.]+)px(?:\s*,\s*(-?[\d.]+)px)?/);
                    if (m) {
                        const tx = parseFloat(m[1]) || 0;
                        const ty = m[2] !== undefined ? (parseFloat(m[2]) || 0) : 0;
                        const col = Math.round(tx / sqW);
                        const row = Math.round(ty / sqH);
                        if (checkAnim && (el.classList.contains("anim") || Math.abs(tx - col * sqW) > animTol || Math.abs(ty - row * sqH) > animTol)) {
                            isAnimating = true;
                            return null;
                        }
                        return { col, row };
                    }
                }
                const er = el.getBoundingClientRect();
                if (!er.width) return null;
                return { col: Math.round((er.left - rect.left) / (rect.width / 8)), row: Math.round((er.top - rect.top) / (rect.height / 8)) };
            };

            const shouldCheckAnim = !(_cgCache.animSince && document.hidden && (performance.now() - _cgCache.animSince) >= 250);
            boardEl.querySelectorAll("piece").forEach(p => {
                if (p.classList.contains("ghost") || p.classList.contains("fading") || p.style?.display === "none") return;
                const pos = parseColRow(p, shouldCheckAnim);
                if (!pos) return;
                const { col, row } = pos;
                if (col < 0 || col > 7 || row < 0 || row > 7) return;
                const isW = p.classList.contains("white");
                const isB = p.classList.contains("black");
                if (!isW && !isB) return;
                let ch = null;
                for (const [k, v] of roleEntries) {
                    if (p.classList.contains(k)) { ch = isW ? v.toUpperCase() : v; break; }
                }
                if (!ch) return;
                if (ch === "K") wKings++;
                if (ch === "k") bKings++;
                const r = flipped ? (7 - row) : row;
                const f = flipped ? (7 - col) : col;
                grid[r][f] = ch;
                pieceAtKey[`${col},${row}`] = isW ? "w" : "b";
            });
            if (isAnimating) {
                if (!_cgCache.animSince) _cgCache.animSince = performance.now();
                return null;
            }
            _cgCache.animSince = 0;
            const activeVarDom = detectActiveVariant();
            if (!activeVarDom.requiresFairy && (wKings !== 1 || bKings !== 1)) return null;

            let lastMoverColor = null;
            const lastMoveSqs = [];
            boardEl.querySelectorAll("square.last-move").forEach(sq => {
                if (sq.style?.display === "none" || getComputedStyle(sq).display === "none") return;
                const pos = parseColRow(sq, false);
                if (!pos) return;
                const pc = pieceAtKey[`${pos.col},${pos.row}`];
                if (pc) lastMoverColor = pc;
                const r = flipped ? (7 - pos.row) : pos.row;
                const f = flipped ? (7 - pos.col) : pos.col;
                if (r >= 0 && r < 8 && f >= 0 && f < 8) lastMoveSqs.push({ r, f, pc: pc || null });
            });

            const fbPlay = document.querySelector(".puzzle__feedback.play .player piece");
            const fbTurn = fbPlay ? (fbPlay.classList.contains("black") ? "b" : (fbPlay.classList.contains("white") ? "w" : null)) : null;
            const playerColor = flipped ? "b" : "w";
            let turn = fbTurn || (lastMoverColor ? (lastMoverColor === "w" ? "b" : "w") : playerColor);
            const rowsFen = grid.map(r => {
                let s = "", emp = 0;
                for (const c of r) {
                    if (c === ".") emp++;
                    else { if (emp) { s += emp; emp = 0; } s += c; }
                }
                if (emp) s += emp;
                return s;
            }).join("/");

            let castling = "";
            if (grid[7][4] === "K") {
                if (grid[7][7] === "R") castling += "K";
                if (grid[7][0] === "R") castling += "Q";
            }
            if (grid[0][4] === "k") {
                if (grid[0][7] === "r") castling += "k";
                if (grid[0][0] === "r") castling += "q";
            }
            let epSq = "-";
            if (lastMoveSqs.length === 2 && lastMoverColor && turn !== lastMoverColor) {
                const dst = lastMoveSqs.find(s => s.pc === lastMoverColor);
                const src = lastMoveSqs.find(s => !s.pc);
                if (dst && src && dst.f === src.f) {
                    if (lastMoverColor === "w" && src.r === 6 && dst.r === 4 && grid[4][dst.f] === "P") {
                        epSq = String.fromCharCode(97 + dst.f) + "3";
                    } else if (lastMoverColor === "b" && src.r === 1 && dst.r === 3 && grid[3][dst.f] === "p") {
                        epSq = String.fromCharCode(97 + dst.f) + "6";
                    }
                }
            }
            let fen = `${rowsFen} ${turn} ${castling || "-"} ${epSq} 0 1`;
            let cm = null;
            let legals = [];
            if (!activeVarDom.requiresFairy && !activeVarDom.isChess960) {
                cm = new ChessMini(fen);
                const oppKIdx = cm.b.indexOf(turn === "w" ? "k" : "K");
                if (oppKIdx >= 0 && isAttackedBy(cm.b, oppKIdx, turn === "w")) {
                    if (!fbTurn) {
                        turn = (turn === "w") ? "b" : "w";
                        fen = `${rowsFen} ${turn} ${castling || "-"} - 0 1`;
                        cm = new ChessMini(fen);
                        const altOppK = cm.b.indexOf(turn === "w" ? "k" : "K");
                        if (altOppK >= 0 && isAttackedBy(cm.b, altOppK, turn === "w")) return null;
                    } else {
                        return null;
                    }
                }
                legals = cm.genLegalMoves().map(m => ({ from: m.from, to: m.to, promotion: m.promotion }));
            }
            const nextBtn = document.querySelector(".puzzle__controls button[data-act='next']");
            const viewingHistory = Boolean(nextBtn && !nextBtn.disabled);
            const racerApp = document.querySelector(".racer-app, .racer");
            const racerNotActive = Boolean(racerApp && (!racerApp.classList.contains("racer--racing") || racerApp.classList.contains("racer--post") || racerApp.classList.contains("racer--pre")));
            const stormApp = document.querySelector(".storm-app, .storm");
            const stormNotActive = Boolean(stormApp && (!stormApp.classList.contains("storm--play") || stormApp.classList.contains("storm--end") || stormApp.classList.contains("storm--post") || stormApp.classList.contains("storm--pre")));
            const notManipulable = Boolean(wrap && !wrap.classList.contains("manipulable"));
            const ended = Boolean(
                racerNotActive ||
                stormNotActive ||
                notManipulable ||
                document.querySelector(".puzzle__feedback.win, .puzzle__feedback.loss, .puzzle__feedback.after, .storm--end, .racer--post, .racer__post, .racer__results") ||
                (cm ? legals.length === 0 : false)
            );
            return {
                fen: cm ? cm.fen() : fen,
                turn,
                lastMoverColor,
                playingAs: flipped ? 2 : 1,
                legalMoves: legals,
                gameOver: ended,
                viewingLive: !viewingHistory
            };
        }

        function syncCgState() {
            const _syncNow = performance.now();
            let _hasNewWsPly = false;
            if (!isPuzzlePage() && _wsState.lastMovesByPly) {
                for (const k in _wsState.lastMovesByPly) {
                    if ((parseInt(k, 10) || 0) > (_cgCache.latestPly || 0)) { _hasNewWsPly = true; break; }
                }
            }
            if (!_hasNewWsPly && _cgCache._lastSyncAt && (_syncNow - _cgCache._lastSyncAt) < 15 && _cgCache._lastSyncPath === location.pathname) {
                return;
            }
            _cgCache._lastSyncAt = _syncNow;
            _cgCache._lastSyncPath = location.pathname;
            if (isPuzzlePage()) {

                const pz = readCgDomBoardState();
                if (pz) {
                    _cgCache.pzInvalid = false;
                    _cgCache.fen = pz.fen;
                    _cgCache.turn = pz.turn;
                    _cgCache.pzLastMoverColor = pz.lastMoverColor;
                    _cgCache.legalMoves = pz.legalMoves;
                    _cgCache.gameOver = pz.gameOver;
                    _cgCache.playingAs = pz.playingAs;
                    _cgCache.pzViewingLive = pz.viewingLive;
                    _cgCache.viewedPly = 0;
                    _cgCache.latestPly = 0;
                    _cgCache.timeline = [{ fen: pz.fen, prevFen: null, mvInfo: null }];
                } else {
                    _cgCache.pzInvalid = true;
                }
                return;
            }
            _cgCache.pzInvalid = false;
            const init = getCgInitData();
            const sameInitialPage = (location.pathname === _cgCache.pathAtLoad);
            const startFen = (sameInitialPage && init?.data?.steps?.[0]?.fen)
                ? init.data.steps[0].fen
                : "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
            const { sans, hasResult, activeIdx, atStart, isBrowsing } = getCgDomMoves();
            const wsCount = Object.keys(_wsState.lastMovesByPly).length;
            const initSteps = (sameInitialPage && Array.isArray(init?.data?.steps)) ? init.data.steps : [];
            const maxInitPly = Math.max(0, initSteps.length - 1);
            const maxWsPly = Object.keys(_wsState.lastMovesByPly).reduce((mx, k) => Math.max(mx, parseInt(k, 10) || 0), 0);
            const totalTarget = Math.max(sans.length, maxInitPly, maxWsPly);
            const viewedPly = totalTarget === 0 ? 0 : (!isBrowsing ? totalTarget : (atStart ? 0 : (activeIdx >= 1 && activeIdx < totalTarget ? activeIdx : Math.max(0, totalTarget - 1))));
            const domSnap = !isBrowsing ? readCgDomBoardState() : null;
            const domBoardSig = domSnap?.fen ? domSnap.fen.split(" ")[0] : "";
            const sig = `${location.pathname}|${startFen}|${sans.length}|${sans[sans.length - 1] || ""}|${wsCount}|${viewedPly}|${isBrowsing ? 1 : 0}|${domBoardSig}`;
            if (sig !== _cgCache.lastSig) {
                if (!isBrowsing && !domBoardSig && _cgCache.timeline?.length > 1 && totalTarget < _cgCache.latestPly) {
                    _cgCache.lastSig = sig;
                    return;
                }
                _cgCache.lastSig = sig;
                _cgCache.startFen = startFen;
                const activeVarSync = detectActiveVariant();
                if (activeVarSync.requiresFairy || activeVarSync.isChess960) {
                    const normVarFen = (rawFen, plyIdx) => {
                        if (!rawFen) return startFen;
                        const ps = String(rawFen).trim().split(/\s+/);
                        if (ps.length >= 4) return ps.join(" ");
                        return `${ps[0]} ${(plyIdx % 2 === 1) ? "b" : "w"} - - 0 ${Math.floor(plyIdx / 2) + 1}`;
                    };
                    const timeline = [{ fen: normVarFen(startFen, 0), prevFen: null, mvInfo: null }];
                    for (let i = 1; i < initSteps.length; i++) {
                        const f = normVarFen(initSteps[i]?.fen, i);
                        const u = initSteps[i]?.uci || null;
                        timeline.push({ fen: f, prevFen: timeline[timeline.length - 1].fen, mvInfo: u ? { from: u.includes("@") ? null : u.slice(0, 2), to: u.includes("@") ? u.slice(2, 4) : u.slice(2, 4), uci: u, singleHalfMove: true, isDrop: u.includes("@") } : null });
                    }
                    for (let p = timeline.length; p <= totalTarget; p++) {
                        const wsFen = _wsState.lastFensByPly?.[p];
                        const wsUci = _wsState.lastMovesByPly[p] || null;
                        if (wsFen) {
                            timeline.push({
                                fen: normVarFen(wsFen, p),
                                prevFen: timeline[timeline.length - 1].fen,
                                mvInfo: wsUci ? { from: wsUci.includes("@") ? null : wsUci.slice(0, 2), to: wsUci.slice(2, 4), uci: wsUci, singleHalfMove: true, isDrop: wsUci.includes("@") } : null
                            });
                        }
                    }
                    const safeViewed = !isBrowsing ? (timeline.length - 1) : Math.min(viewedPly, timeline.length - 1);
                    const tip = timeline[safeViewed] || timeline[timeline.length - 1];
                    const tipFen = tip.fen;
                    _cgCache.timeline = timeline;
                    _cgCache.latestPly = timeline.length - 1;
                    _cgCache.viewedPly = safeViewed;
                    _cgCache.fen = tipFen;
                    _cgCache.turn = (tipFen.split(" ")[1] === "b") ? "b" : "w";
                    _cgCache.legalMoves = [];
                    _cgCache.gameOver = isCgGameOver(hasResult);
                    return;
                }
                const cm = new ChessMini(startFen);
                const timeline = [{ fen: cm.fen(), prevFen: null, mvInfo: null }];
                let ply = 0;
                for (let i = 1; i < initSteps.length; i++) {
                    const uci = initSteps[i]?.uci;
                    if (uci) {
                        const prevFen = cm.fen();
                        if (cm.moveUCI(uci)) {
                            const currFen = cm.fen();
                            const mvInfo = detectMoveBetweenFens(prevFen, currFen);
                            timeline.push({ fen: currFen, prevFen, mvInfo: mvInfo.uci ? mvInfo : { from: uci.slice(0, 2), to: uci.slice(2, 4), uci, singleHalfMove: true } });
                            ply++;
                        }
                    }
                }
                for (let p = ply + 1; p <= totalTarget; p++) {
                    const prevFen = cm.fen();
                    const wsUci = _wsState.lastMovesByPly[p];
                    let moved = false;
                    if (wsUci && cm.moveUCI(wsUci)) moved = true;
                    else {
                        const san = sans[p - 1];
                        if (san && cm.moveSAN(san)) moved = true;
                    }
                    if (!moved) {
                        const wsFen = _wsState.lastFensByPly?.[p];
                        if (wsFen) {
                            if (wsFen.split(" ").length >= 4) {
                                cm.load(wsFen);
                            } else {
                                cm.load(`${wsFen} ${(p % 2 === 1) ? "b" : "w"} - - 0 ${Math.floor(p / 2) + 1}`);
                                let cast = "";
                                if (cm.b[60] === "K") { if (cm.b[63] === "R") cast += "K"; if (cm.b[56] === "R") cast += "Q"; }
                                if (cm.b[4] === "k")  { if (cm.b[7] === "r")  cast += "k"; if (cm.b[0] === "r")  cast += "q"; }
                                cm.castling = cast || "-";
                            }
                            if (isValidStandardFen(cm.fen())) {
                                timeline.push({ fen: cm.fen(), prevFen, mvInfo: detectMoveBetweenFens(prevFen, cm.fen()) });
                            } else {
                                cm.load(prevFen);
                            }
                        }
                        continue;
                    }
                    const currFen = cm.fen();
                    const mvInfo = detectMoveBetweenFens(prevFen, currFen);
                    timeline.push({ fen: currFen, prevFen, mvInfo });
                }
                if (!isBrowsing && domSnap?.fen) {
                    const tlLast = timeline[timeline.length - 1];
                    const tlPrev = timeline.length >= 2 ? timeline[timeline.length - 2] : null;
                    if (tlLast && domBoardSig && domBoardSig !== tlLast.fen.split(" ")[0]) {
                        if (!(tlPrev && domBoardSig === tlPrev.fen.split(" ")[0])) {
                            const cmCatch = new ChessMini(tlLast.fen);
                            const matchMv = cmCatch.genLegalMoves().find(m => {
                                const p = new ChessMini(tlLast.fen);
                                p.commitMove(m);
                                return p.fen().split(" ")[0] === domBoardSig;
                            });
                            if (matchMv) {
                                const prevF = cmCatch.fen();
                                cmCatch.commitMove(matchMv);
                                const currF = cmCatch.fen();
                                const uci = matchMv.from + matchMv.to + (matchMv.promotion || "");
                                timeline.push({ fen: currF, prevFen: prevF, mvInfo: { from: matchMv.from, to: matchMv.to, uci, singleHalfMove: true, wasCapture: false } });
                            } else {
                                timeline.push({ fen: domSnap.fen, prevFen: null, mvInfo: null });
                            }
                        }
                    }
                }
                const safeViewed = !isBrowsing ? (timeline.length - 1) : Math.min(viewedPly, timeline.length - 1);
                const viewedEntry = timeline[safeViewed] || timeline[timeline.length - 1];
                const cmView = new ChessMini(viewedEntry.fen);
                _cgCache.timeline = timeline;
                _cgCache.latestPly = timeline.length - 1;
                _cgCache.viewedPly = safeViewed;
                _cgCache.fen = cmView.fen();
                _cgCache.turn = cmView.turn;
                _cgCache.legalMoves = cmView.genLegalMoves().map(m => ({ from: m.from, to: m.to, promotion: m.promotion }));
            }
            _cgCache.gameOver = isCgGameOver(hasResult) || (_cgCache.viewedPly >= _cgCache.latestPly && _cgCache.legalMoves.length === 0);
        }

        function getCgGameProxy() {
            syncCgState();
            const isPz = isPuzzlePage();
            return {
                _isCgProxy: true,
                getVariant: () => detectActiveVariant().key,
                getFEN: () => _cgCache.pzInvalid ? null : _cgCache.fen,
                getTurn: () => _cgCache.turn,
                getPlayingAs: () => isPz ? (_cgCache.playingAs || (document.querySelector(".cg-wrap.orientation-black") ? 2 : 1)) : getCgPlayingColor(),
                isPlaying: () => isPz ? !_cgCache.gameOver : (document.body.classList.contains("playing") && _cgCache.viewedPly >= _cgCache.latestPly),
                isViewingLive: () => isPz ? (_cgCache.pzViewingLive !== false) : (_cgCache.viewedPly >= _cgCache.latestPly),
                isGameOver: () => _cgCache.gameOver,
                getLegalMoves: () => _cgCache.legalMoves
            };
        }

        function drawCgNativeArrow(move, id) {
            const svg = document.querySelector(".round__app__board svg.cg-shapes, .puzzle__board svg.cg-shapes, .puz-board svg.cg-shapes, .storm__board svg.cg-shapes, .racer__board svg.cg-shapes, svg.cg-shapes");
            if (!svg || !move || move.length < 4 || String(move).includes("@")) return;
            const g = svg.querySelector("g") || svg;
            g.querySelectorAll(`.cg-bot-native.${id}`).forEach(el => el.remove());
            const flipped = isBoardFlipped();
            const sqToCg = (sq) => {
                const f = sq.charCodeAt(0) - 97, r = parseInt(sq[1], 10) - 1;
                return { x: flipped ? (3.5 - f) : (f - 3.5), y: flipped ? (r - 3.5) : (3.5 - r) };
            };
            const a = sqToCg(move.slice(0, 2)), b = sqToCg(move.slice(2, 4));
            const dx = b.x - a.x, dy = b.y - a.y;
            const len = Math.hypot(dx, dy);
            if (!len) return;
            const ux = dx / len, uy = dy / len, px = -uy, py = ux;
            const headLen = 0.42, headW = 0.36;
            const ex = b.x - ux * headLen, ey = b.y - uy * headLen;
            const ns = "http://www.w3.org/2000/svg";
            const grp = document.createElementNS(ns, "g");
            grp.setAttribute("class", `cg-bot-native ${id}`);
            grp.setAttribute("opacity", "0.45");
            const line = document.createElementNS(ns, "line");
            line.setAttribute("x1", a.x); line.setAttribute("y1", a.y);
            line.setAttribute("x2", ex); line.setAttribute("y2", ey);
            line.setAttribute("stroke", "#15781B");
            line.setAttribute("stroke-width", "0.15625");
            line.setAttribute("stroke-linecap", "round");
            const poly = document.createElementNS(ns, "polygon");
            poly.setAttribute("points", `${b.x},${b.y} ${ex + px * (headW / 2)},${ey + py * (headW / 2)} ${ex - px * (headW / 2)},${ey - py * (headW / 2)}`);
            poly.setAttribute("fill", "#15781B");
            grp.appendChild(line);
            grp.appendChild(poly);
            g.appendChild(grp);
        }

        Object.assign(exports, {
            _cgCache,
            getCgInitData,
            getCgDomMoves,
            getCgPlayingColor,
            isCgGameOver,
            readCgDomBoardState,
            syncCgState,
            getCgGameProxy,
            drawCgNativeArrow
        });
    });

    // --- module: chess/cc-variants-adapter.js ---
    __BC.define("chess/cc-variants-adapter.js", function (module, exports, require) {
        const { RT } = require("core/runtime.js");
        const { getNormalizedPath, isVisibleDomEl, normalizeVariantKey } = require("core/config.js");

        const _CC_VAR_SEL = "[data-board-layers].TheBoard-layers, .TheBoard-layers";
        const _CC_BUGHOUSE_PARTNER_SEL = ".bughouse-chessboard-component, #bughouse-chessboard, #board-single-sibling";
        const _ccVarCache = RT.ccVarCache || (RT.ccVarCache = {
            path: "",
            castling: null,
            lastPieceCount: 0,
            lastFen: "",
            lastBoardPart: "",
            lastTurn: "",
            fullmove: 1
        });

        function resetCcVarCache() {
            _ccVarCache.path = "";
            _ccVarCache.castling = null;
            _ccVarCache.lastPieceCount = 0;
            _ccVarCache.lastFen = "";
            _ccVarCache.lastBoardPart = "";
            _ccVarCache.lastTurn = "";
            _ccVarCache.fullmove = 1;
        }

        function isInsideBughousePartnerBoard(el) {
            if (!el || typeof el.closest !== "function") return false;
            return Boolean(el.closest(_CC_BUGHOUSE_PARTNER_SEL));
        }

        function getCcBughouseHandRoot(boardEl = null) {
            if (typeof document === "undefined") return null;
            const boardId = boardEl?.id || "";
            const selectors = [
                ...(boardId ? [`#board-layout-pieces wc-hand-pieces[board-id="${boardId}"]`, `wc-hand-pieces[board-id="${boardId}"]`] : []),
                "#board-layout-main #board-layout-pieces wc-hand-pieces",
                "#board-layout-pieces wc-hand-pieces",
                "#board-layout-main wc-hand-pieces",
                "wc-hand-pieces"
            ];
            for (const sel of selectors) {
                const list = document.querySelectorAll?.(sel) || [];
                for (const el of list) {
                    if (el && !isInsideBughousePartnerBoard(el) && (String(el.tagName || "").toUpperCase() === "WC-HAND-PIECES" || el.querySelector?.("[data-hand-piece]"))) {
                        return el;
                    }
                }
                const single = document.querySelector?.(sel);
                if (single && !isInsideBughousePartnerBoard(single) && (String(single.tagName || "").toUpperCase() === "WC-HAND-PIECES" || single.querySelector?.("[data-hand-piece]"))) {
                    return single;
                }
            }
            return null;
        }

        function readCcBughousePocket(boardEl = null) {
            const handRoot = getCcBughouseHandRoot(boardEl);
            if (!handRoot) return null;
            const roots = [handRoot, handRoot.shadowRoot].filter(Boolean);
            const bankWhite = { Q: 0, R: 0, B: 0, N: 0, P: 0 };
            const bankBlack = { Q: 0, R: 0, B: 0, N: 0, P: 0 };
            const seen = new Set();
            for (const r of roots) {
                const items = r.querySelectorAll?.("[data-hand-piece]") || [];
                for (const el of items) {
                    if (!el || seen.has(el) || isInsideBughousePartnerBoard(el)) continue;
                    seen.add(el);
                    if (el.hasAttribute?.("hidden") || el.classList?.contains?.("empty")) continue;
                    if (el.style?.display === "none" || el.style?.visibility === "hidden") continue;
                    const code = String(el.getAttribute?.("data-hand-piece") || "").toLowerCase();
                    const m = code.match(/^([wb])([pnbrq])$/);
                    if (!m) continue;
                    const cntEl = el.querySelector?.(".hand-piece-count");
                    let cnt = 1;
                    if (cntEl) {
                        const parsedCnt = parseInt(String(cntEl.textContent || "").trim(), 10);
                        if (Number.isFinite(parsedCnt)) cnt = parsedCnt;
                    }
                    if (cnt <= 0) continue;
                    const pCh = m[2].toUpperCase();
                    if (m[1] === "w") bankWhite[pCh] += cnt;
                    else bankBlack[pCh] += cnt;
                }
            }
            let pocket = "";
            for (const k of ["Q", "R", "B", "N", "P"]) pocket += k.repeat(bankWhite[k]);
            for (const k of ["Q", "R", "B", "N", "P"]) pocket += k.toLowerCase().repeat(bankBlack[k]);
            return pocket;
        }

        function findCcBughouseHandPieceEl(dropPiece, isBlack, boardEl = null) {
            const pLow = String(dropPiece || "").toLowerCase();
            if (!/^[pnbrq]$/.test(pLow)) return null;
            const code = `${isBlack ? "b" : "w"}${pLow}`;
            const handRoot = getCcBughouseHandRoot(boardEl);
            if (!handRoot) return null;
            const roots = [handRoot, handRoot.shadowRoot].filter(Boolean);
            for (const r of roots) {
                const el = r.querySelector?.(`[data-hand-piece="${code}"]`);
                if (!el || el.hasAttribute?.("hidden") || el.classList?.contains?.("empty") || el.style?.display === "none" || el.style?.visibility === "hidden") continue;
                const cntEl = el.querySelector?.(".hand-piece-count");
                if (cntEl) {
                    const parsedCnt = parseInt(String(cntEl.textContent || "").trim(), 10);
                    if (Number.isFinite(parsedCnt) && parsedCnt <= 0) continue;
                }
                return el;
            }
            return null;
        }

        function getCcVarBoardEl() {
            if (typeof document === "undefined") return null;
            return document.querySelector?.(_CC_VAR_SEL) || null;
        }

        function parseRgbLuminance(str) {
            const m = String(str || "").match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
            if (!m) return null;
            return 0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3]);
        }

        function parseTranslatePx(styleStr) {
            const m = String(styleStr || "").match(/translate(?:3d)?\(\s*(-?[\d.]+)px\s*,\s*(-?[\d.]+)px/i);
            if (!m) return null;
            const x = parseFloat(m[1]);
            const y = parseFloat(m[2]);
            return (Number.isFinite(x) && Number.isFinite(y)) ? { x, y } : null;
        }

        function getBoxColor(boxEl) {
            if (!boxEl) return null;
            const pid = boxEl.querySelector?.(".player-identity-player[data-player]")?.getAttribute?.("data-player");
            if (pid === "0") return "w";
            if (pid === "2") return "b";
            const bgTargets = [
                boxEl.querySelector?.(".clock-face"),
                boxEl.querySelector?.(".player-identity-avatar img")
            ].filter(Boolean);
            for (const el of bgTargets) {
                const bg = el.style?.backgroundColor || "";
                const lum = parseRgbLuminance(bg);
                if (lum !== null) {
                    if (lum >= 150) return "w";
                    if (lum <= 125) return "b";
                }
            }
            return null;
        }

        function getBoxActiveBrightness(boxEl) {
            if (!boxEl) return null;
            const targets = [
                boxEl.querySelector?.(".clock-face"),
                boxEl.querySelector?.(".player-identity-avatar img")
            ].filter(Boolean);
            for (const el of targets) {
                const flt = String(el.style?.filter || "");
                const m = flt.match(/brightness\(\s*([\d.]+)%\s*\)/i);
                if (m) return parseFloat(m[1]);
            }
            return null;
        }

        function isCcVarBoardFlipped(boardEl = null) {
            const b = boardEl || getCcVarBoardEl();
            if (!b) return false;
            const botBox = b.querySelector?.(".playerbox-bottom");
            const topBox = b.querySelector?.(".playerbox-top");
            const botCol = getBoxColor(botBox);
            if (botCol === "b") return true;
            if (botCol === "w") return false;
            const topCol = getBoxColor(topBox);
            if (topCol === "w") return true;
            if (topCol === "b") return false;

            const pieces = b.querySelectorAll?.(".TheBoard-pieces .piece[data-piece][data-color]") || [];
            let wSum = 0, wN = 0, bSum = 0, bN = 0;
            for (const p of pieces) {
                if (p.hasAttribute?.("data-bank") || p.hasAttribute?.("data-dead")) continue;
                const pos = parseTranslatePx(p.getAttribute?.("style") || p.style?.transform || "");
                if (!pos || pos.x < -5 || pos.y < -5) continue;
                const dc = p.getAttribute?.("data-color");
                if (dc === "5") { wSum += pos.y; wN++; }
                else if (dc === "6") { bSum += pos.y; bN++; }
            }
            if (wN > 0 && bN > 0) return (wSum / wN) < (bSum / bN);
            return false;
        }

        function detectCcVarDomVariant(boardEl = null) {
            const b = boardEl || getCcVarBoardEl();
            const path = getNormalizedPath();
            if (/^\/play\/online\/doubles-bughouse(\/|$)/.test(path)) {
                return normalizeVariantKey("bughouse");
            }
            const vm = path.match(/^\/variants\/([^/]+)/);
            if (vm && vm[1]) {
                const parsed = normalizeVariantKey(vm[1]);
                if (!parsed.isStandard) return parsed;
            }
            if (b) {
                if (b.querySelector?.(".TheBoard-fogPreview") || b.querySelector?.(".TheBoard-squares[data-fog-animation]") || b.querySelector?.(".TheBoard-squares .square[data-fogged]")) {
                    return normalizeVariantKey("fog-of-war");
                }
                if (b.querySelector?.(".TheBoard-bankSquares, .TheBoard-pieces .piece[data-bank]")) {
                    return normalizeVariantKey("crazyhouse");
                }
                if (b.querySelector?.(".TheBoard-pieces .piece[data-lives]")) {
                    return normalizeVariantKey("3check");
                }
            }
            if (typeof document !== "undefined") {
                if (document.querySelector?.('img[src*="/variants/fog.svg"]')) {
                    return normalizeVariantKey("fog-of-war");
                }
                const fogTitleEl = document.querySelector?.(".board-panel-header-title");
                if (fogTitleEl && /\bfog\s+of\s+war\b/i.test(String(fogTitleEl.textContent || ""))) {
                    return normalizeVariantKey("fog-of-war");
                }
                const titleEls = document.querySelectorAll?.('[data-variant], .variant-name, .game-header-title, .game-overview-variant, h1') || [];
                const candidates = [];
                for (const el of titleEls) {
                    const attrV = el?.getAttribute?.("data-variant");
                    if (attrV) candidates.push(attrV);
                    const txt = (el?.textContent || "").trim();
                    if (txt && txt.length <= 60) candidates.push(txt);
                }
                if (document.title) candidates.push(document.title);
                for (const raw of candidates) {
                    const low = String(raw || "").toLowerCase();
                    if (/\bgiveaway\b/.test(low)) return normalizeVariantKey("giveaway");
                    if (/\bantichess\b/.test(low)) return normalizeVariantKey("antichess");
                    if (/\batomic\b/.test(low)) return normalizeVariantKey("atomic");
                    if (/\bbughouse\b/.test(low)) return normalizeVariantKey("bughouse");
                    if (/\bcrazyhouse\b/.test(low)) return normalizeVariantKey("crazyhouse");
                    if (/\bhorde\b/.test(low)) return normalizeVariantKey("horde");
                    if (/\bking of the hill\b|\bkoth\b/.test(low)) return normalizeVariantKey("kingofthehill");
                    if (/\bracing kings\b/.test(low)) return normalizeVariantKey("racingkings");
                    if (/\b3[\s-]*check\b|\bthree[\s-]*check\b/.test(low)) return normalizeVariantKey("3check");
                    if (/\b5[\s-]*check\b|\bfive[\s-]*check\b/.test(low)) return normalizeVariantKey("5check");
                    if (/\bseirawan\b|\bs-chess\b/.test(low)) return normalizeVariantKey("seirawan");
                    if (/\bextinction\b/.test(low)) return normalizeVariantKey("extinction");
                    if (/\blosers\b/.test(low)) return normalizeVariantKey("losers");
                    if (/\bfog\s+of\s+war\b/.test(low)) return normalizeVariantKey("fog-of-war");
                    if (/\bchess\s*960\b|\bfischer\s*random\b/.test(low)) return normalizeVariantKey("chess960");
                }
            }
            return normalizeVariantKey("chess");
        }

        function readCcVarSquareSize(boardEl, pieceCoords) {
            const rect = boardEl?.getBoundingClientRect?.();
            if (rect && rect.width >= 64) return rect.width / 8;
            const sqEl = boardEl?.querySelector?.(".TheBoard-squares .square");
            const sqRect = sqEl?.getBoundingClientRect?.();
            if (sqRect && sqRect.width >= 8) return sqRect.width;

            const vals = [];
            for (const pt of pieceCoords) {
                if (pt.x > 1) vals.push(pt.x);
                if (pt.y > 1) vals.push(pt.y);
            }
            if (vals.length) {
                const maxV = Math.max(...vals);
                const candidates = [];
                const uniq = Array.from(new Set(vals.map((v) => Math.round(v * 100) / 100))).sort((a, b) => a - b);
                if (uniq.length >= 2) {
                    for (let i = 1; i < uniq.length; i++) {
                        const diff = uniq[i] - uniq[i - 1];
                        if (diff >= 12) candidates.push(diff);
                    }
                }
                for (let k = 7; k >= 1; k--) candidates.push(maxV / k);
                for (const step of candidates) {
                    if (step < 12 || step > 240) continue;
                    let ok = true;
                    for (const v of vals) {
                        const idx = Math.round(v / step);
                        if (idx < 0 || idx > 7 || Math.abs(v - idx * step) > step * 0.08) { ok = false; break; }
                    }
                    if (ok) return step;
                }
            }
            return 69;
        }

        function getCcVarClockState(boardEl) {
            const boxes = Array.from(boardEl?.querySelectorAll?.(".playerbox-component") || []);
            const activeColors = [];
            let dimmedCount = 0;
            let measuredCount = 0;
            for (const box of boxes) {
                const br = getBoxActiveBrightness(box);
                const col = getBoxColor(box);
                if (br !== null) {
                    measuredCount++;
                    if (br >= 95 && col) activeColors.push(col);
                    else if (br < 95) dimmedCount++;
                }
            }
            if (activeColors.length === 1) {
                return { state: "active", activeColor: activeColors[0], activeCount: 1, dimmedCount, measuredCount, totalBoxes: boxes.length };
            }
            // Both clocks explicitly dimmed (e.g. brightness(70%)) means preboard (not started) or game ended.
            if (dimmedCount >= 2 || (boxes.length >= 2 && measuredCount >= 2 && activeColors.length === 0)) {
                return { state: "inactive", activeColor: null, activeCount: activeColors.length, dimmedCount, measuredCount, totalBoxes: boxes.length };
            }
            return { state: "unknown", activeColor: null, activeCount: activeColors.length, dimmedCount, measuredCount, totalBoxes: boxes.length };
        }

        function detectCcVarTurn(boardEl) {
            const clk = getCcVarClockState(boardEl);
            if (clk.state === "active" && clk.activeColor) return clk.activeColor;
            if (clk.state === "inactive") return null;

            const hls = boardEl?.querySelectorAll?.(".TheBoard-squares .square[data-highlight]") || [];
            let has5 = false, has6 = false;
            for (const sq of hls) {
                const v = sq.getAttribute?.("data-highlight");
                if (v === "5") has5 = true;
                else if (v === "6") has6 = true;
            }
            if (has5 && !has6) return "b";
            if (has6 && !has5) return "w";
            return "w";
        }

        function getCcVarHighlightedSquares(boardEl, flipped) {
            const cols = boardEl?.querySelectorAll?.(".TheBoard-squares > div") || [];
            const out = [];
            for (let col = 0; col < Math.min(8, cols.length); col++) {
                const sqs = cols[col].querySelectorAll?.(".square") || [];
                for (let row = 0; row < Math.min(8, sqs.length); row++) {
                    const hl = sqs[row].getAttribute?.("data-highlight");
                    if (hl === "5" || hl === "6") {
                        const f = flipped ? (7 - col) : col;
                        const r = flipped ? (7 - row) : row;
                        out.push({ r, f, hl });
                    }
                }
            }
            return out;
        }

        function deriveCcVarCastling(grid, variant, totalPieces) {
            const curPath = typeof location !== "undefined" ? location.pathname : "";
            if (_ccVarCache.path !== curPath || (totalPieces === 32 && _ccVarCache.lastPieceCount < 32)) {
                _ccVarCache.path = curPath;
                _ccVarCache.castling = null;
                _ccVarCache.lastBoardPart = "";
                _ccVarCache.lastTurn = "";
                _ccVarCache.fullmove = 1;
            }
            _ccVarCache.lastPieceCount = totalPieces;

            const wRow = grid[7];
            const bRow = grid[0];
            const wk = wRow.indexOf("K");
            const bk = bRow.indexOf("k");

            if (!variant.isChess960) {
                let c = "";
                if (wk === 4) {
                    if (wRow[7] === "R") c += "K";
                    if (wRow[0] === "R") c += "Q";
                }
                if (bk === 4) {
                    if (bRow[7] === "r") c += "k";
                    if (bRow[0] === "r") c += "q";
                }
                return c || "-";
            }

            if (!_ccVarCache.castling) {
                const wRooks = [];
                const bRooks = [];
                for (let f = 0; f < 8; f++) {
                    if (wRow[f] === "R") wRooks.push(f);
                    if (bRow[f] === "r") bRooks.push(f);
                }
                if (wk > 0 && wk < 7 && wk === bk) {
                    _ccVarCache.castling = {
                        wk,
                        bk,
                        wLeft: wRooks.find((f) => f < wk) ?? -1,
                        wRight: wRooks.slice().reverse().find((f) => f > wk) ?? -1,
                        bLeft: bRooks.find((f) => f < bk) ?? -1,
                        bRight: bRooks.slice().reverse().find((f) => f > bk) ?? -1
                    };
                } else {
                    return "-";
                }
            }

            const st = _ccVarCache.castling;
            if (wk !== st.wk) { st.wLeft = -1; st.wRight = -1; }
            else {
                if (st.wLeft >= 0 && wRow[st.wLeft] !== "R") st.wLeft = -1;
                if (st.wRight >= 0 && wRow[st.wRight] !== "R") st.wRight = -1;
            }
            if (bk !== st.bk) { st.bLeft = -1; st.bRight = -1; }
            else {
                if (st.bLeft >= 0 && bRow[st.bLeft] !== "r") st.bLeft = -1;
                if (st.bRight >= 0 && bRow[st.bRight] !== "r") st.bRight = -1;
            }

            let c960 = "";
            if (st.wRight >= 0) c960 += String.fromCharCode(65 + st.wRight);
            if (st.wLeft >= 0) c960 += String.fromCharCode(65 + st.wLeft);
            if (st.bRight >= 0) c960 += String.fromCharCode(97 + st.bRight);
            if (st.bLeft >= 0) c960 += String.fromCharCode(97 + st.bLeft);
            return c960 || "-";
        }

        function isCcVarGameOver(boardEl = null) {
            if (typeof document === "undefined") return false;
            const hardOver = document.querySelectorAll?.('.game-result-component, .game-over-modal-content, .game-over-modal-shell-content, .game-over-modal-shell-container, [class*="game-over-modal"], .daily-game-footer-game-over') || [];
            for (const el of hardOver) {
                if (isVisibleDomEl(el)) return true;
            }
            const modals = document.querySelectorAll?.(".modal-base-contentWrap") || [];
            for (const m of modals) {
                if (isVisibleDomEl(m) && /\b(won|lost|draw|checkmate|resign|time out|aborted|stalemate|rating|game over|victory|defeat)\b/i.test(m.textContent || "")) {
                    return true;
                }
            }
            if (boardEl) {
                const livesEls = boardEl.querySelectorAll?.(".TheBoard-pieces .piece[data-piece='K'][data-lives]") || [];
                for (const el of livesEls) {
                    if (parseInt(el.getAttribute("data-lives"), 10) === 0) return true;
                }
            }
            return false;
        }

        function readCcVarBoardState(variantOverride = null) {
            const boardEl = getCcVarBoardEl();
            if (!boardEl) return null;
            if (boardEl.querySelector?.(".TheBoard-fogPreview") || boardEl.querySelector?.(".TheBoard-squares[data-fog-animation]") || boardEl.querySelector?.(".TheBoard-squares .square[data-fogged]")) return null;
            const variant = variantOverride || detectCcVarDomVariant(boardEl);
            const flipped = isCcVarBoardFlipped(boardEl);
            const pieceEls = Array.from(boardEl.querySelectorAll?.(".TheBoard-pieces .piece[data-piece][data-color]") || []);
            const onBoard = [];
            const bankWhite = { Q: 0, R: 0, B: 0, N: 0, P: 0 };
            const bankBlack = { Q: 0, R: 0, B: 0, N: 0, P: 0 };
            let wLives = 3, bLives = 3;
            let hasLives = false;
            let totalPieces = 0;

            for (const p of pieceEls) {
                if (p.hasAttribute?.("data-dead")) continue;
                const rawPiece = String(p.getAttribute?.("data-piece") || "").toUpperCase();
                const dc = p.getAttribute?.("data-color");
                if (!/^[PNBRQK]$/.test(rawPiece) || (dc !== "5" && dc !== "6")) continue;
                const isW = dc === "5";

                if (p.hasAttribute?.("data-bank")) {
                    const cnt = Math.max(1, parseInt(p.getAttribute?.("count"), 10) || 1);
                    totalPieces += cnt;
                    if (rawPiece !== "K") {
                        if (isW) bankWhite[rawPiece] += cnt;
                        else bankBlack[rawPiece] += cnt;
                    }
                    continue;
                }

                const pos = parseTranslatePx(p.getAttribute?.("style") || p.style?.transform || "");
                if (!pos) continue;
                totalPieces++;
                if (rawPiece === "K" && p.hasAttribute?.("data-lives")) {
                    hasLives = true;
                    const lv = parseInt(p.getAttribute?.("data-lives"), 10);
                    if (Number.isFinite(lv)) {
                        if (isW) wLives = lv;
                        else bLives = lv;
                    }
                }
                onBoard.push({ rawPiece, isW, x: pos.x, y: pos.y });
            }

            if (!onBoard.length) return null;
            const sqSize = readCcVarSquareSize(boardEl, onBoard);
            const tol = Math.max(3, sqSize * 0.12);
            const grid = Array.from({ length: 8 }, () => new Array(8).fill("."));
            let wKings = 0, bKings = 0;
            let wOnBoard = 0, bOnBoard = 0;

            for (const item of onBoard) {
                const col = Math.round(item.x / sqSize);
                const row = Math.round(item.y / sqSize);
                if (col < 0 || col > 7 || row < 0 || row > 7) continue;
                if (Math.abs(item.x - col * sqSize) > tol || Math.abs(item.y - row * sqSize) > tol) return null;
                const ch = item.isW ? item.rawPiece : item.rawPiece.toLowerCase();
                if (item.isW) wOnBoard++;
                else bOnBoard++;
                if (ch === "K") wKings++;
                else if (ch === "k") bKings++;
                const r = flipped ? (7 - row) : row;
                const f = flipped ? (7 - col) : col;
                grid[r][f] = ch;
            }

            if (!variant.requiresFairy && (wKings !== 1 || bKings !== 1)) return null;

            let rowsFen = grid.map((r) => {
                let s = "", emp = 0;
                for (const c of r) {
                    if (c === ".") emp++;
                    else { if (emp) { s += emp; emp = 0; } s += c; }
                }
                if (emp) s += emp;
                return s;
            }).join("/");

            let pocket = "";
            const hasBanks = Boolean(boardEl.querySelector?.(".TheBoard-bankSquares, .TheBoard-pieces .piece[data-bank]"));
            if (variant.key === "crazyhouse" || hasBanks) {
                for (const k of ["Q", "R", "B", "N", "P"]) pocket += k.repeat(bankWhite[k]);
                for (const k of ["Q", "R", "B", "N", "P"]) pocket += k.toLowerCase().repeat(bankBlack[k]);
                if (variant.key === "crazyhouse" || pocket.length > 0) rowsFen += `[${pocket}]`;
            }

            const clkState = getCcVarClockState(boardEl);
            const activeTurn = detectCcVarTurn(boardEl);
            const turn = activeTurn || _ccVarCache.lastTurn || "w";
            const castling = deriveCcVarCastling(grid, variant, totalPieces);

            let epSq = "-";
            const hls = getCcVarHighlightedSquares(boardEl, flipped);
            if (hls.length === 2 && hls[0].f === hls[1].f) {
                const lastCol = hls[0].hl === "5" ? "w" : "b";
                if (lastCol !== turn) {
                    const dr = Math.abs(hls[0].r - hls[1].r);
                    if (dr === 2) {
                        const topR = Math.min(hls[0].r, hls[1].r);
                        const botR = Math.max(hls[0].r, hls[1].r);
                        if (lastCol === "w" && botR === 6 && topR === 4 && grid[4][hls[0].f] === "P") {
                            epSq = String.fromCharCode(97 + hls[0].f) + "3";
                        } else if (lastCol === "b" && topR === 1 && botR === 3 && grid[3][hls[0].f] === "p") {
                            epSq = String.fromCharCode(97 + hls[0].f) + "6";
                        }
                    }
                }
            }

            if (!_ccVarCache.fullmove || _ccVarCache.fullmove < 1) _ccVarCache.fullmove = 1;
            if (rowsFen !== _ccVarCache.lastBoardPart) {
                if (_ccVarCache.lastTurn === "b" && turn === "w") {
                    _ccVarCache.fullmove += 1;
                }
                _ccVarCache.lastBoardPart = rowsFen;
                _ccVarCache.lastTurn = turn;
            }
            // Fairy-Stockfish / python-chess 3check FEN: remaining_checks[WHITE]=bLives, remaining_checks[BLACK]=wLives.
            const checkPart = (variant.key === "3check" || hasLives) ? ` ${bLives}+${wLives}` : "";
            const fen = `${rowsFen} ${turn} ${castling} ${epSq}${checkPart} 0 ${_ccVarCache.fullmove}`;
            _ccVarCache.lastFen = fen;

            const sideEliminated = Boolean(wOnBoard === 0 || bOnBoard === 0);
            const gameOver = Boolean(isCcVarGameOver(boardEl) || sideEliminated);
            return {
                fen,
                turn,
                activeTurn: gameOver ? null : activeTurn,
                clockState: clkState.state,
                playingAs: flipped ? 2 : 1,
                flipped,
                gameOver,
                variant,
                sqSize,
                hasBanks,
                wLives,
                bLives,
                pocket
            };
        }

        function getCcVarGameProxy() {
            const boardEl = getCcVarBoardEl();
            if (!boardEl) return null;
            const { isCcFogBoard, readCcFogObservation } = require("chess/cc-fog-observer.js");
            if (isCcFogBoard(boardEl)) {
                const fObs = readCcFogObservation(boardEl);
                return {
                    _isCcVarProxy: true,
                    _isCcFogProxy: true,
                    getVariant: () => "fog-of-war",
                    getFEN: () => fObs?.partialFen || null,
                    getTurn: () => fObs ? fObs.activeTurn : null,
                    getPlayingAs: () => fObs?.playingAs ?? (isCcVarBoardFlipped(boardEl) ? 2 : 1),
                    isPlaying: () => Boolean(fObs && !fObs.gameOver && fObs.clockState !== "inactive" && fObs.activeTurn !== null),
                    isViewingLive: () => true,
                    isGameOver: () => Boolean(fObs ? fObs.gameOver : isCcVarGameOver(boardEl)),
                    getBoardEl: () => boardEl,
                    getFogObservation: () => fObs
                };
            }
            const snap = readCcVarBoardState();
            return {
                _isCcVarProxy: true,
                getVariant: () => (snap?.variant || detectCcVarDomVariant(boardEl)).key,
                getFEN: () => snap?.fen || null,
                getTurn: () => snap ? snap.activeTurn : null,
                getPlayingAs: () => snap?.playingAs ?? (isCcVarBoardFlipped(boardEl) ? 2 : 1),
                isPlaying: () => Boolean(snap && !snap.gameOver && snap.clockState !== "inactive" && snap.activeTurn !== null),
                isViewingLive: () => true,
                isGameOver: () => Boolean(snap ? snap.gameOver : isCcVarGameOver(boardEl)),
                getBoardEl: () => boardEl
            };
        }

        Object.assign(exports, {
            _CC_VAR_SEL,
            _CC_BUGHOUSE_PARTNER_SEL,
            _ccVarCache,
            resetCcVarCache,
            isInsideBughousePartnerBoard,
            getCcBughouseHandRoot,
            readCcBughousePocket,
            findCcBughouseHandPieceEl,
            getCcVarBoardEl,
            parseTranslatePx,
            getCcVarClockState,
            isCcVarBoardFlipped,
            detectCcVarDomVariant,
            detectCcVarTurn,
            isCcVarGameOver,
            readCcVarBoardState,
            getCcVarGameProxy
        });
    });

    // --- module: chess/cc-fog-observer.js ---
    __BC.define("chess/cc-fog-observer.js", function (module, exports, require) {
        const { getCcVarBoardEl, parseTranslatePx, getCcVarClockState, isCcVarBoardFlipped, isCcVarGameOver } = require("chess/cc-variants-adapter.js");
        const { parseClockStrMs } = require("analysis/clocks.js");

        function _gridToAlg(gridRow, gridCol) {
            if (gridRow < 0 || gridRow > 7 || gridCol < 0 || gridCol > 7) return "";
            return String.fromCharCode(97 + gridCol) + (8 - gridRow);
        }

        function _parseFoggedAttr(raw) {
            const m = String(raw || "").trim().match(/^(\d+)\s*;\s*(\d+)$/);
            if (!m) return null;
            const col = parseInt(m[1], 10);
            const row = parseInt(m[2], 10);
            if (col < 0 || col > 7 || row < 0 || row > 7) return null;
            return { col, row };
        }

        function _readFogSquareSize(boardEl, pieceCoords) {
            const rect = boardEl?.getBoundingClientRect?.();
            if (rect && rect.width >= 64) return rect.width / 8;
            const sqEl = boardEl?.querySelector?.(".TheBoard-squares .square");
            const sqRect = sqEl?.getBoundingClientRect?.();
            if (sqRect && sqRect.width >= 8) return sqRect.width;

            const vals = [];
            for (const pt of pieceCoords) {
                if (pt.x > 1) vals.push(pt.x);
                if (pt.y > 1) vals.push(pt.y);
            }
            if (vals.length) {
                const maxV = Math.max(...vals);
                const uniq = Array.from(new Set(vals.map((v) => Math.round(v * 100) / 100))).sort((a, b) => a - b);
                const candidates = [];
                for (let i = 1; i < uniq.length; i++) {
                    const diff = uniq[i] - uniq[i - 1];
                    if (diff >= 12) candidates.push(diff);
                }
                for (let k = 7; k >= 1; k--) candidates.push(maxV / k);
                for (const step of candidates) {
                    if (step < 12 || step > 240) continue;
                    let ok = true;
                    for (const v of vals) {
                        const idx = Math.round(v / step);
                        if (idx < 0 || idx > 7 || Math.abs(v - idx * step) > step * 0.08) { ok = false; break; }
                    }
                    if (ok) return step;
                }
            }
            return 69;
        }

        function isCcFogBoard(boardEl = null) {
            const b = boardEl || getCcVarBoardEl();
            if (!b) return false;
            if (b.querySelector?.(".TheBoard-fogPreview")) return true;
            if (b.querySelector?.(".TheBoard-squares[data-fog-animation]")) return true;
            if (b.querySelector?.(".TheBoard-squares .square[data-fogged]")) return true;
            const root = typeof document !== "undefined" ? document : null;
            if (root) {
                const titleEl = root.querySelector?.(".board-panel-header-title");
                if (titleEl && /\bfog\s+of\s+war\b/i.test(String(titleEl.textContent || ""))) return true;
                const iconEl = root.querySelector?.('img[src*="/variants/fog.svg"]');
                if (iconEl) return true;
            }
            return false;
        }

        function readCcFogGameId(root = null) {
            const doc = root || (typeof document !== "undefined" ? document : null);
            const chatEl = doc?.querySelector?.("#loadedGameChat") || null;
            if (chatEl) {
                const m = String(chatEl.textContent || "").match(/Game\s*#\s*(\d+)\s*started/i);
                if (m && m[1]) return m[1];
            }
            const p = typeof location !== "undefined" ? String(location.pathname || "") : "";
            return p || "";
        }

        function readCcFogMoveList(root = null) {
            const doc = root || (typeof document !== "undefined" ? document : null);
            const listEl = doc?.querySelector?.(".moves-moves-list") || null;
            if (!listEl) return { moves: [], activePly: 0, myMoves: [], hiddenOpponentPlies: 0 };

            const rows = Array.from(listEl.querySelectorAll?.(".moves-table-row") || []);
            const moves = [];
            let activePly = 0;
            let hiddenOpponentPlies = 0;
            let ply = 0;

            for (const row of rows) {
                const nrTxt = String(row.querySelector?.(".moves-full-move-nr")?.textContent || "").trim();
                const fullmove = parseInt(nrTxt, 10) || (Math.floor(ply / 2) + 1);
                const pointers = Array.from(row.querySelectorAll?.(".moves-table-cell.moves-move .moves-pointer") || []);
                for (let idx = 0; idx < pointers.length; idx++) {
                    const ptr = pointers[idx];
                    const txt = String(ptr.textContent || "").replace(/\s+/g, " ").trim();
                    if (!txt) continue;
                    ply++;
                    const color = idx === 0 ? "w" : "b";
                    const hidden = txt === "?";
                    const highlighted = Boolean(ptr.classList?.contains?.("moves-hl-move"));
                    const title = String(ptr.getAttribute?.("title") || "").trim();
                    if (highlighted) activePly = ply;
                    if (hidden) hiddenOpponentPlies++;
                    moves.push({ ply, fullmove, color, text: txt, hidden, highlighted, title });
                }
            }
            if (!activePly && moves.length) activePly = moves.length;
            const myMoves = moves.filter((m) => !m.hidden).map((m) => ({ ply: m.ply, fullmove: m.fullmove, color: m.color, san: m.text }));
            return { moves, activePly, myMoves, hiddenOpponentPlies };
        }

        function _buildPartialFen(grid, turn) {
            const rows = grid.map((r) => {
                let s = "";
                let emp = 0;
                for (const ch of r) {
                    if (ch === ".") {
                        emp++;
                    } else {
                        if (emp) { s += emp; emp = 0; }
                        s += ch;
                    }
                }
                if (emp) s += emp;
                return s;
            });
            return `${rows.join("/")} ${turn}`;
        }

        function readCcFogObservation(boardEl = null, opts = {}) {
            const b = boardEl || getCcVarBoardEl();
            if (!b || !isCcFogBoard(b)) return null;
            const doc = opts.root || (typeof document !== "undefined" ? document : null);
            const flipped = isCcVarBoardFlipped(b);
            const playingAs = flipped ? 2 : 1;
            const myColor = flipped ? "b" : "w";

            const pieceEls = Array.from(b.querySelectorAll?.(".TheBoard-pieces .piece[data-piece][data-color]") || []);
            const rawPieces = [];
            for (const p of pieceEls) {
                if (p.hasAttribute?.("data-dead") || p.hasAttribute?.("data-bank")) continue;
                const rawPiece = String(p.getAttribute?.("data-piece") || "").toUpperCase();
                const dc = p.getAttribute?.("data-color");
                if (!/^[PNBRQK]$/.test(rawPiece) || (dc !== "5" && dc !== "6")) continue;
                const pos = parseTranslatePx(p.getAttribute?.("style") || p.style?.transform || "");
                if (!pos) continue;
                rawPieces.push({ rawPiece, dataColor: dc, color: dc === "5" ? "w" : "b", x: pos.x, y: pos.y });
            }
            if (!rawPieces.length) return null;

            const sqSize = _readFogSquareSize(b, rawPieces);
            const tol = Math.max(3, sqSize * 0.12);

            const fogMask = new Array(64).fill(false);
            const colEls = Array.from(b.querySelectorAll?.(".TheBoard-squares > div") || []);
            let sawFogAttr = false;
            for (let colIdx = 0; colIdx < Math.min(8, colEls.length); colIdx++) {
                const sqEls = Array.from(colEls[colIdx].querySelectorAll?.(".square") || []);
                for (let rowIdx = 0; rowIdx < Math.min(8, sqEls.length); rowIdx++) {
                    const sqEl = sqEls[rowIdx];
                    if (!sqEl.hasAttribute?.("data-fogged")) continue;
                    sawFogAttr = true;
                    const parsed = _parseFoggedAttr(sqEl.getAttribute("data-fogged"));
                    const col = parsed ? parsed.col : colIdx;
                    const row = parsed ? parsed.row : rowIdx;
                    const gridRow = flipped ? (7 - row) : row;
                    const gridCol = flipped ? (7 - col) : col;
                    fogMask[gridRow * 8 + gridCol] = true;
                }
            }
            if (!sawFogAttr) {
                const directFogEls = Array.from(b.querySelectorAll?.(".TheBoard-squares .square[data-fogged]") || []);
                for (const sqEl of directFogEls) {
                    const parsed = _parseFoggedAttr(sqEl.getAttribute?.("data-fogged"));
                    if (!parsed) continue;
                    sawFogAttr = true;
                    const gridRow = flipped ? (7 - parsed.row) : parsed.row;
                    const gridCol = flipped ? (7 - parsed.col) : parsed.col;
                    fogMask[gridRow * 8 + gridCol] = true;
                }
            }

            const grid = Array.from({ length: 8 }, (_, r) =>
                Array.from({ length: 8 }, (__, f) => (fogMask[r * 8 + f] ? "?" : "."))
            );
            const ownPieces = [];
            const enemyPieces = [];
            const seenSquares = new Set();

            for (const item of rawPieces) {
                const col = Math.round(item.x / sqSize);
                const row = Math.round(item.y / sqSize);
                if (col < 0 || col > 7 || row < 0 || row > 7) continue;
                if (Math.abs(item.x - col * sqSize) > tol || Math.abs(item.y - row * sqSize) > tol) return null;
                const gridRow = flipped ? (7 - row) : row;
                const gridCol = flipped ? (7 - col) : col;
                const sq = _gridToAlg(gridRow, gridCol);
                // Reject transient mid-capture frames where Chess.com briefly renders both the captured
                // piece and capturing piece on the same square (before marking the captured one data-dead).
                if (seenSquares.has(sq)) return null;
                seenSquares.add(sq);
                const ch = item.color === "w" ? item.rawPiece : item.rawPiece.toLowerCase();
                // A rendered piece is always visible; clear fog flag defensively if ever out of sync.
                fogMask[gridRow * 8 + gridCol] = false;
                grid[gridRow][gridCol] = ch;
                const rec = { square: sq, piece: item.rawPiece, color: item.color, dataColor: item.dataColor };
                if (item.color === myColor) ownPieces.push(rec);
                else enemyPieces.push(rec);
            }

            const fogged = [];
            const visibleMask = new Array(64);
            for (let i = 0; i < 64; i++) {
                visibleMask[i] = !fogMask[i];
                if (fogMask[i]) fogged.push(_gridToAlg(Math.floor(i / 8), i % 8));
            }
            fogged.sort();
            ownPieces.sort((a, b) => a.square.localeCompare(b.square));
            enemyPieces.sort((a, b) => a.square.localeCompare(b.square));

            const moveInfo = readCcFogMoveList(doc);

            // On White's move 1 Chess.com may render all 32 pieces before applying data-fogged;
            // synthesize the exact initial Fog of War mask (ranks 5-8 fogged, 0 enemy visible)
            // instead of skipping move 1 (which would force ExactBelief to start at turn 2 and die).
            const isWhiteStartUnfogged = (
                fogged.length === 0 &&
                myColor === "w" &&
                moveInfo.activePly === 0 &&
                ownPieces.length === 16 &&
                ownPieces.every((p) => p.square[1] === "1" || p.square[1] === "2")
            );
            if (isWhiteStartUnfogged) {
                enemyPieces.length = 0;
                fogged.length = 0;
                for (let r = 0; r < 8; r++) {
                    for (let f = 0; f < 8; f++) {
                        const idx = r * 8 + f;
                        if (r < 4) {
                            fogMask[idx] = true;
                            visibleMask[idx] = false;
                            grid[r][f] = "?";
                            fogged.push(_gridToAlg(r, f));
                        } else {
                            fogMask[idx] = false;
                            visibleMask[idx] = true;
                            if (r < 6) grid[r][f] = ".";
                        }
                    }
                }
                fogged.sort();
            } else if (fogged.length === 0 && (ownPieces.length + enemyPieces.length >= 30 || b.querySelector?.(".TheBoard-fogPreview"))) {
                // Never emit an unfogged mid-game pre-mask frame — ExactBelief cannot recover if poisoned.
                return null;
            }
            const clkState = getCcVarClockState(b);
            let activeTurn = clkState.state === "active" ? clkState.activeColor : null;
            if (!activeTurn && clkState.state !== "inactive" && moveInfo.activePly > 0) {
                activeTurn = moveInfo.activePly % 2 === 1 ? "b" : "w";
            }
            const turn = activeTurn || (moveInfo.activePly % 2 === 1 ? "b" : "w");

            const topClk = b.querySelector?.(".playerbox-top .clock-face");
            const botClk = b.querySelector?.(".playerbox-bottom .clock-face");
            const topMs = topClk ? parseClockStrMs(topClk.textContent) : null;
            const botMs = botClk ? parseClockStrMs(botClk.textContent) : null;
            const clocks = (topMs !== null && botMs !== null)
                ? { wMs: flipped ? topMs : botMs, bMs: flipped ? botMs : topMs }
                : null;

            const gameId = readCcFogGameId(doc);
            const gameOver = Boolean(isCcVarGameOver(b));
            const partialFen = _buildPartialFen(grid, turn);
            const obsKey = `${gameId}|${moveInfo.activePly}|${partialFen}|${fogged.join(",")}`;

            return {
                gameId,
                playingAs,
                myColor,
                flipped,
                turn,
                activeTurn: gameOver ? null : activeTurn,
                clockState: clkState.state,
                clocks,
                gameOver,
                sqSize,
                grid,
                fogMask,
                visibleMask,
                fogged,
                ownPieces,
                enemyPieces,
                partialFen,
                obsKey,
                moves: moveInfo.moves,
                activePly: moveInfo.activePly,
                myMoves: moveInfo.myMoves,
                hiddenOpponentPlies: moveInfo.hiddenOpponentPlies
            };
        }

        Object.assign(exports, {
            isCcFogBoard,
            readCcFogGameId,
            readCcFogMoveList,
            readCcFogObservation
        });
    });

    // --- module: chess/worldchess-adapter.js ---
    __BC.define("chess/worldchess-adapter.js", function (module, exports, require) {
        const { RT } = require("core/runtime.js");
        const { isVisibleDomEl } = require("core/config.js");
        const { isAttackedBy, detectMoveBetweenFens } = require("chess/board-fen.js");
        const { ChessMini } = require("chess/chess-mini.js");

        const _WC_BOARD_SEL = '[data-component="GameLayoutCenter"] [data-cg-type="board"], [data-component="GameLayoutCenter"] .cg-board';
        const _WC_START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
        const _WC_PAWN_PATH_RE = /M10\.46\s+7\.38|M10\.3\s+8\.26/;
        const _wcCache = RT.wcCache || (RT.wcCache = {
            lastSig: "",
            fen: null,
            turn: "w",
            legalMoves: [],
            timeline: [],
            latestPly: 0,
            viewedPly: 0,
            isBrowsing: false,
            gameOver: false,
            playingAs: 1,
            _lastSyncAt: 0,
            _lastSyncPath: "",
            _boardEl: null,
            _dirty: true,
            _domOver: false,
            _domOverAt: 0,
            _mo: null,
            _moTarget: null
        });

        function isWorldChessHost() {
            return typeof location !== "undefined" && /(?:^|\.)worldchess\.com$/i.test(String(location.hostname || ""));
        }

        function getWcBoardEl() {
            if (typeof document === "undefined") return null;
            const curPath = typeof location !== "undefined" ? location.pathname : "";
            const cached = _wcCache._boardEl;
            if (cached && cached.isConnected && _wcCache._lastSyncPath === curPath && !cached.closest?.('[data-component="GameLayoutDesktopRightBoard"]')) {
                return cached;
            }
            let found = null;
            const list = document.querySelectorAll?.(_WC_BOARD_SEL) || [];
            for (const el of list) {
                if (el && !el.closest?.('[data-component="GameLayoutDesktopRightBoard"]')) { found = el; break; }
            }
            if (!found) {
                const single = document.querySelector?.(_WC_BOARD_SEL);
                if (single && !single.closest?.('[data-component="GameLayoutDesktopRightBoard"]')) found = single;
            }
            _wcCache._boardEl = found;
            _wcCache._lastSyncPath = curPath;
            _wcCache._dirty = true;
            return found;
        }

        const _WC_IGNORE_MUT_SEL = '.cg-highlight--hover, [data-cg-type="hover-square"], .board-highlight, .board-pm-hint, .board-ghost-layer, .board-pv-layer, .board-mb-layer, .board-tactical-layer, .board-grade-badge, .board-grade-tint, .board-defense-el, .board-pv-arrow, .board-multibest-el';
        function _isWcIgnoredNode(n) {
            if (!n || n.nodeType !== 1) return false;
            try { return Boolean(n.matches?.(_WC_IGNORE_MUT_SEL) || n.closest?.(_WC_IGNORE_MUT_SEL)); } catch (_) { return false; }
        }
        function _ensureWcObserver(boardEl) {
            if (!boardEl || _wcCache._moTarget === boardEl || typeof MutationObserver !== "function" || typeof boardEl.nodeType !== "number") return;
            if (_wcCache._mo) { try { _wcCache._mo.disconnect(); } catch (_) {} _wcCache._mo = null; }
            _wcCache._moTarget = boardEl;
            try {
                const mo = new MutationObserver((mutations) => {
                    if (!mutations || !mutations.length) return;
                    for (const m of mutations) {
                        if (m.type === "attributes") {
                            if (!_isWcIgnoredNode(m.target)) { _wcCache._dirty = true; return; }
                            continue;
                        }
                        if (_isWcIgnoredNode(m.target)) continue;
                        const changed = [...(m.addedNodes || []), ...(m.removedNodes || [])];
                        if (!changed.length || changed.some((n) => !_isWcIgnoredNode(n))) {
                            _wcCache._dirty = true;
                            return;
                        }
                    }
                });
                mo.observe(boardEl, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-square", "class", "style"] });
                const notationEl = document.querySelector?.('[data-component="GameNotationTable"], [data-component="GameNotationHorizontal"]');
                if (notationEl && typeof notationEl.nodeType === "number") {
                    mo.observe(notationEl, { childList: true, subtree: true });
                }
                _wcCache._mo = mo;
            } catch (_) {}
        }

        function isWorldChessBoardFlipped(boardEl = null) {
            const b = boardEl || getWcBoardEl();
            if (!b) return false;
            const kids = b.children || [];
            for (const ch of kids) {
                const st = `${ch?.style?.transform || ""} ${ch?.getAttribute?.("style") || ""}`;
                if (/rotate\(\s*-?180deg\s*\)/i.test(st)) return true;
            }
            const rowFirst = b.querySelector?.(".cg-titles .row span, .cg-titles .row > *");
            const rowTxt = String(rowFirst?.textContent || "").trim().toLowerCase();
            if (rowTxt === "h") return true;
            if (rowTxt === "a") return false;
            const parentRowFirst = b.parentElement?.querySelector?.(".cg-titles .row span, .cg-titles .row > *");
            const pRowTxt = String(parentRowFirst?.textContent || "").trim().toLowerCase();
            if (pRowTxt === "h") return true;
            if (pRowTxt === "a") return false;
            return false;
        }

        function readWorldChessDomGrid(boardEl = null) {
            const b = boardEl || getWcBoardEl();
            if (!b || typeof b.querySelectorAll !== "function") return null;
            const pieces = b.querySelectorAll('[data-cg-type="piece"][data-square], .cg-piece[data-square]');
            if (!pieces || !pieces.length) return null;
            const grid = Array.from({ length: 8 }, () => new Array(8).fill("."));
            let placed = 0;
            let wKings = 0;
            let bKings = 0;
            for (const el of pieces) {
                if (el.style?.display === "none" || el.style?.visibility === "hidden") continue;
                let row = -1;
                let col = -1;
                const sqRaw = el.getAttribute?.("data-square");
                if (sqRaw !== null && sqRaw !== undefined && sqRaw !== "") {
                    const sq = parseInt(sqRaw, 10);
                    // World Chess stores piece positions as 0x88 indices (row = sq >> 4, col = sq & 7).
                    if (!Number.isFinite(sq) || sq < 0 || (sq & 0x88)) continue;
                    row = sq >> 4;
                    col = sq & 7;
                } else {
                    const tr = String(el.style?.transform || el.getAttribute?.("style") || "");
                    const tm = tr.match(/translate\(\s*([\d.]+)%\s*,\s*([\d.]+)%\s*\)/i);
                    if (!tm) continue;
                    col = Math.round(parseFloat(tm[1]) / 100);
                    row = Math.round(parseFloat(tm[2]) / 100);
                    if (col < 0 || col > 7 || row < 0 || row > 7) continue;
                }
                const cls = String(el.className || "");
                const pm = cls.match(/\bcg-piece\s+([wb])([pnbrqk])\b/i) || cls.match(/\b([wb])([pnbrqk])\b/i);
                if (!pm) continue;
                const ch = pm[1].toLowerCase() === "w" ? pm[2].toUpperCase() : pm[2].toLowerCase();
                if (ch === "K") wKings++;
                else if (ch === "k") bKings++;
                grid[row][col] = ch;
                placed++;
            }
            if (!placed || wKings !== 1 || bKings !== 1) return null;
            const rowsFen = grid.map((r) => {
                let s = "";
                let emp = 0;
                for (const c of r) {
                    if (c === ".") emp++;
                    else {
                        if (emp) { s += emp; emp = 0; }
                        s += c;
                    }
                }
                if (emp) s += emp;
                return s;
            }).join("/");
            let castling = "";
            if (grid[7][4] === "K") {
                if (grid[7][7] === "R") castling += "K";
                if (grid[7][0] === "R") castling += "Q";
            }
            if (grid[0][4] === "k") {
                if (grid[0][7] === "r") castling += "k";
                if (grid[0][0] === "r") castling += "q";
            }
            return { grid, rowsFen, castling: castling || "-" };
        }

        function readWorldChessMoves() {
            if (typeof document === "undefined") return { moves: [], isBrowsing: false };
            const desktopBtns = Array.from(document.querySelectorAll?.('[data-component="GameNotationTable"] button[id^="move_"]') || []);
            const btns = desktopBtns.length
                ? desktopBtns
                : Array.from(document.querySelectorAll?.('[data-component="GameNotationHorizontal"] button[id^="move_"]') || []);
            const byPly = new Map();
            for (const btn of btns) {
                const pm = String(btn?.id || "").match(/^move_(\d+)_/);
                if (!pm) continue;
                const ply = parseInt(pm[1], 10);
                const notaEl = btn.querySelector?.('[data-component="GameNotationMoveNotation"]');
                const rawTxt = String(notaEl ? notaEl.textContent : btn.textContent || "").trim();
                const san = rawTxt.split(/\s+/)[0] || "";
                if (!san || /^\d+\.*$/.test(san) || /^(1-0|0-1|1\/2-1\/2|½-½|\*)$/.test(san)) continue;
                const svgPath = btn.querySelector?.("svg path")?.getAttribute?.("d") || "";
                const isPawnIcon = svgPath ? _WC_PAWN_PATH_RE.test(svgPath) : null;
                if (!byPly.has(ply)) byPly.set(ply, { ply, san, isPawnIcon });
            }
            const moves = Array.from(byPly.values()).sort((a, b) => a.ply - b.ply);
            const nextBtn = document.querySelector?.('[data-component="GameNotationActions"] button[data-ix="next"], [data-component="GameMobileActions"] button[data-ix="next"]');
            const isDis = (el) => Boolean(!el || el.disabled || el.hasAttribute?.("disabled") || el.classList?.contains?.("disabled") || el.getAttribute?.("aria-disabled") === "true");
            const isBrowsing = Boolean(nextBtn && !isDis(nextBtn));
            return { moves, isBrowsing };
        }

        function tryPlayWorldChessMove(cm, entry) {
            const raw = String(entry?.san || "")
                .trim()
                .replace(/^0-0-0([+#!?]*)$/, "O-O-O$1")
                .replace(/^0-0([+#!?]*)$/, "O-O$1");
            if (!raw) return false;
            if ((entry?.isPawnIcon !== false || /^[NBRQKO]/.test(raw)) && cm.moveSAN(raw)) return true;

            // World Chess renders piece icons as sibling SVGs, so MoveNotation can omit the leading N/B/R/Q/K.
            const clean = raw.replace(/[+#!?]+$/g, "");
            const promoM = clean.match(/=([QRBNqrbn])$/);
            const wantPromo = promoM ? promoM[1].toLowerCase() : "";
            const core = promoM ? clean.slice(0, promoM.index) : clean;
            const isCap = core.includes("x");
            const dstM = core.match(/([a-h][1-8])$/);
            if (!dstM) return false;
            const dst = dstM[1];
            const prefix = core.slice(0, dstM.index).replace(/x/g, "");
            const disFile = prefix.match(/([a-h])/)?.[1] || "";
            const disRank = prefix.match(/([1-8])/)?.[1] || "";

            const legals = cm.genLegalMoves();
            const candidates = legals.filter((m) => {
                if (m.to !== dst) return false;
                if (wantPromo && String(m.promotion || "").toLowerCase() !== wantPromo) return false;
                if (!wantPromo && m.promotion && String(m.promotion).toLowerCase() !== "q") return false;
                if (disFile && m.from[0] !== disFile) return false;
                if (disRank && m.from[1] !== disRank) return false;
                const fromIdx = (8 - parseInt(m.from[1], 10)) * 8 + (m.from.charCodeAt(0) - 97);
                const toIdx = (8 - parseInt(m.to[1], 10)) * 8 + (m.to.charCodeAt(0) - 97);
                const isEp = cm.b[fromIdx]?.toLowerCase() === "p" && m.from[0] !== m.to[0] && cm.b[toIdx] === ".";
                const mvCap = cm.b[toIdx] !== "." || isEp;
                if (isCap && !mvCap) return false;
                if (!isCap && mvCap) return false;
                return true;
            });
            if (!candidates.length) return false;
            let chosen = null;
            if (entry?.isPawnIcon === true) {
                chosen = candidates.find((m) => cm.b[(8 - parseInt(m.from[1], 10)) * 8 + (m.from.charCodeAt(0) - 97)]?.toLowerCase() === "p") || null;
            } else if (entry?.isPawnIcon === false) {
                chosen = candidates.find((m) => cm.b[(8 - parseInt(m.from[1], 10)) * 8 + (m.from.charCodeAt(0) - 97)]?.toLowerCase() !== "p") || null;
            }
            if (!chosen && candidates.length === 1) chosen = candidates[0];
            if (!chosen) return false;
            cm.commitMove(chosen);
            return true;
        }

        function isWorldChessPostGameBtn(el) {
            if (!el) return false;
            const id = String(el.id || "").toLowerCase();
            if (id === "rematch" || id === "newgame" || id === "newopponent") return true;
            const txt = String(el.textContent || "").trim();
            return /\b(rematch|new\s+(?:opponent|game)|play\s+again)\b/i.test(txt);
        }

        function hasWorldChessPostGameControls() {
            if (typeof document === "undefined") return false;
            const btns = document.querySelectorAll?.('[data-component="GameControlActions"] button, [data-component="GameControl"] button, [data-component="GameLayoutMobileControlButtons"] button, button#rematch, button#newGame') || [];
            for (const b of btns) {
                if (b && isVisibleDomEl(b) && isWorldChessPostGameBtn(b)) return true;
            }
            return false;
        }

        function hasLiveWorldChessControls() {
            if (typeof document === "undefined") return false;
            // Before move 1, World Chess often renders #offerDraw / #resign disabled (or Abort inside GameControlActions).
            // Post-game Rematch (#rematch) and New Opponent (#newGame) also mount inside GameControlActions, so exclude them.
            const btns = document.querySelectorAll?.('#offerDraw, #resign, [id*="abort" i], [data-component="GameControlActions"] button') || [];
            for (const b of btns) {
                if (b && isVisibleDomEl(b) && !isWorldChessPostGameBtn(b)) return true;
            }
            return false;
        }

        function isWorldChessGameOver() {
            if (typeof document === "undefined") return false;
            const resRe = /\b(checkmate|checkmated|resign|resigned|time\s*out|out\s*of\s*time|stalemate|draw\s+by|game\s+drawn|draw|won|lost|victory|defeat|aborted|wins|agreement|repetition|insufficient)\b/i;

            const hdrs = document.querySelectorAll?.('[data-component="GameResultHeader"]') || [];
            for (const h of hdrs) {
                if (!isVisibleDomEl(h)) continue;
                const hTxt = String(h.textContent || "").trim();
                if (hTxt && resRe.test(hTxt)) return true;
            }

            const containers = document.querySelectorAll?.('[data-component="GameEndBanner"], [data-component="GameResultContainer"]') || [];
            for (const el of containers) {
                if (!isVisibleDomEl(el)) continue;
                const hasPaywall = Boolean(el.querySelector?.('[data-component="GameAnalysisPaywall"], #createAccount'));
                if (!hasPaywall) {
                    const txt = String(el.textContent || "").trim();
                    if (txt && resRe.test(txt)) return true;
                }
            }

            const scoreRe = /(?:^|[^\d])(?:1\s*[—–-]\s*0|0\s*[—–-]\s*1|1\/2\s*[—–-]\s*1\/2|½\s*[—–-]\s*½)(?:$|[^\d])/;
            const summaries = document.querySelectorAll?.('[data-component="GameResultSummary"], [data-component="GameNotationTableResult"]') || [];
            for (const s of summaries) {
                if (!isVisibleDomEl(s)) continue;
                const sTxt = String(s.textContent || "").trim();
                if (sTxt && scoreRe.test(sTxt)) return true;
            }

            // World Chess mounts GameAnalysisPaywall with an empty GameResultHeader even during live anonymous games.
            if (hasLiveWorldChessControls()) return false;
            if (hasWorldChessPostGameControls()) return true;

            const paywalls = document.querySelectorAll?.('[data-component="GameAnalysisPaywall"], #createAccount') || [];
            for (const el of paywalls) {
                if (isVisibleDomEl(el)) return true;
            }
            return false;
        }

        function readWorldChessClocks(game = null) {
            if (typeof document === "undefined") return null;
            const now = typeof performance !== "undefined" ? performance.now() : Date.now();
            const curPath = typeof location !== "undefined" ? String(location.pathname || "") : "";
            const cc = _wcCache._clockCache;
            let oppEl = null, myEl = null, metaIncMs = null, hasInc = false;
            if (cc && cc.path === curPath && cc.oppEl?.isConnected === true && cc.myEl?.isConnected === true && (now - cc.at) < 2000) {
                oppEl = cc.oppEl;
                myEl = cc.myEl;
                metaIncMs = cc.metaIncMs;
                hasInc = cc.hasInc;
            } else {
                oppEl = document.querySelector?.('[data-component="GameLayoutOpponent"] [data-component="GamePlayerTimer"]');
                myEl = document.querySelector?.('[data-component="GameLayoutPlayer"] [data-component="GamePlayerTimer"]');
            }
            if (!oppEl || !myEl) return null;
            const { parseClockStrMs } = require("analysis/clocks.js");
            const oppMs = parseClockStrMs(oppEl.textContent);
            const myMs = parseClockStrMs(myEl.textContent);
            if (oppMs === null || myMs === null) return null;
            if (!hasInc) {
                const hdrEl = document.querySelector?.('[class*="GameInfoHeading"], [class*="GameInfoHeaderHeading"], [data-component="GameInfoHeading"], [data-component="GameInfoHeaderHeading"]');
                const hdrTxt = String(hdrEl?.textContent || "");
                const incM = hdrTxt.match(/\d+\s*\+\s*(\d+)/);
                if (incM) metaIncMs = Math.max(0, parseInt(incM[1], 10) * 1000);
                else if (/\b\d+\s*min\b/i.test(hdrTxt)) metaIncMs = 0;
                hasInc = true;
            }
            _wcCache._clockCache = { path: curPath, oppEl, myEl, metaIncMs, hasInc, at: now };
            const pa = game?.getPlayingAs?.();
            const playingBlack = (pa === 2 || pa === "b" || pa === "black") ? true : (pa === 1 || pa === "w" || pa === "white" ? false : isWorldChessBoardFlipped(getWcBoardEl()));
            return { wMs: playingBlack ? oppMs : myMs, bMs: playingBlack ? myMs : oppMs, metaIncMs };
        }

        function findWcPromoTarget(want) {
            if (!want || typeof document === "undefined") return null;
            const conts = Array.from(document.querySelectorAll?.('[data-component="GameLayoutCenter"] [data-cg-type="promotion"], [data-component="GameLayoutCenter"] .cg-promotion, [data-cg-type="promotion"], .cg-promotion') || []);
            const sel = `.w${want}, .b${want}, [data-piece="${want}"], [data-piece="w${want}"], [data-piece="b${want}"], [data-piece="W${want.toUpperCase()}"], [data-piece="B${want.toUpperCase()}"]`;
            for (const cont of conts) {
                if (!cont || cont.closest?.('[data-component="GameLayoutDesktopRightBoard"]')) continue;
                if (cont.style?.display === "none" || cont.style?.visibility === "hidden") continue;
                if (typeof getComputedStyle === "function") {
                    try {
                        const cs = getComputedStyle(cont);
                        if (cs && (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0)) continue;
                    } catch (_) {}
                }
                const hit = cont.querySelector?.(sel);
                if (hit) return hit;
            }
            return null;
        }

        function watchWcPromoChoice(uci) {
            if (!uci || uci.length <= 4 || typeof document === "undefined") return;
            const want = uci[4].toLowerCase();
            if (!/^[qrbn]$/.test(want)) return;
            const startPath = typeof location !== "undefined" ? location.pathname : "";
            const startSess = (() => {
                try { return require("core/state.js").state?._gameSessionSeq || 0; } catch (_) { return 0; }
            })();
            const isStillValid = () => {
                if (typeof location !== "undefined" && location.pathname !== startPath) return false;
                try { return (require("core/state.js").state?._gameSessionSeq || 0) === startSess; } catch (_) { return true; }
            };
            let tries = 0;
            const fireDirectClick = (el, SimCursor, _pageWin, allowNativeFallback = true) => {
                const r = typeof el.getBoundingClientRect === "function" ? el.getBoundingClientRect() : null;
                const cx = r && r.width > 0 ? r.left + r.width / 2 : 0;
                const cy = r && r.height > 0 ? r.top + r.height / 2 : 0;
                const init0 = { bubbles: true, cancelable: true, composed: true, view: _pageWin, clientX: cx, clientY: cy, button: 0, buttons: 0 };
                const init1 = { ...init0, buttons: 1 };
                let firedClick = false;
                RT.syntheticActive = true;
                try {
                    const pd = SimCursor.createPointerEvent("pointerdown", { ...init1, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0.5 });
                    if (pd) el.dispatchEvent?.(pd);
                    const md = SimCursor.createMouseEvent("mousedown", init1);
                    if (md) el.dispatchEvent?.(md);
                    const pu = SimCursor.createPointerEvent("pointerup", { ...init0, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
                    if (pu) el.dispatchEvent?.(pu);
                    const mu = SimCursor.createMouseEvent("mouseup", init0);
                    if (mu) el.dispatchEvent?.(mu);
                    const ck = SimCursor.createMouseEvent("click", init0);
                    if (ck) {
                        el.dispatchEvent?.(ck);
                        firedClick = true;
                    }
                } finally {
                    RT.syntheticActive = false;
                }
                if (allowNativeFallback && (!firedClick || (el.isConnected !== false && findWcPromoTarget(want) === el)) && typeof el.click === "function") {
                    try { el.click(); } catch (_) {}
                }
            };
            const fireClick = (el) => {
                try {
                    const { isSimMouseOn, isMobileDevice, _pageWin } = require("core/config.js");
                    const { SimCursor } = require("visuals/sim-cursor.js");
                    if (isSimMouseOn() && !isMobileDevice() && !document.hidden) {
                        const verifyOpen = () => {
                            setTimeout(() => {
                                if (!isStillValid()) return;
                                const still = findWcPromoTarget(want);
                                if (still) fireDirectClick(still, SimCursor, _pageWin, true);
                            }, 60);
                        };
                        const started = SimCursor.clickElement(el, {
                            tag: "promo",
                            fast: true,
                            rawMouseClick: true,
                            onDone: verifyOpen,
                            onCancel: () => {
                                if (!isStillValid()) return;
                                const still = findWcPromoTarget(want);
                                if (still) fireDirectClick(still, SimCursor, _pageWin, true);
                            }
                        });
                        if (started) return;
                    }
                    fireDirectClick(el, SimCursor, _pageWin, true);
                } catch (_) {
                    try { el.click?.(); } catch (__) {}
                }
            };
            const poll = () => {
                if (!isStillValid()) return;
                const promoEl = findWcPromoTarget(want);
                if (promoEl) {
                    fireClick(promoEl);
                    return;
                }
                if (++tries < 40) setTimeout(poll, 40);
            };
            setTimeout(poll, 15);
        }

        function syncWcState(force = false) {
            const boardEl = getWcBoardEl();
            if (!boardEl) {
                _wcCache.fen = null;
                _wcCache.legalMoves = [];
                _wcCache.gameOver = false;
                _wcCache._dirty = true;
                return null;
            }
            const now = typeof performance !== "undefined" ? performance.now() : Date.now();
            const curPath = typeof location !== "undefined" ? location.pathname : "";
            if (
                !force &&
                !_wcCache._dirty &&
                _wcCache._lastSyncAt &&
                (now - _wcCache._lastSyncAt) < 100 &&
                _wcCache._lastSyncPath === curPath &&
                _wcCache.fen
            ) {
                return _wcCache;
            }
            _ensureWcObserver(boardEl);
            const dom = readWorldChessDomGrid(boardEl);
            if (!dom) return null;
            const flipped = isWorldChessBoardFlipped(boardEl);
            const { moves, isBrowsing } = readWorldChessMoves();
            const mvSig = moves.map((m) => `${m.ply}:${m.san}:${m.isPawnIcon === true ? "p" : (m.isPawnIcon === false ? "x" : "?")}`).join(",");
            let domOver = Boolean(_wcCache._domOver);
            if (force || !_wcCache._domOverAt || (now - _wcCache._domOverAt) >= 300 || _wcCache._lastSyncPath !== curPath) {
                domOver = isWorldChessGameOver();
                _wcCache._domOver = domOver;
                _wcCache._domOverAt = now;
            }
            _wcCache._lastSyncAt = now;
            _wcCache._lastSyncPath = curPath;
            _wcCache._dirty = false;
            const sig = `${curPath}|${dom.rowsFen}|${flipped ? 1 : 0}|${isBrowsing ? 1 : 0}|${domOver ? 1 : 0}|${mvSig}`;

            if (sig !== _wcCache.lastSig) {
                _wcCache.lastSig = sig;
                const cmReplay = new ChessMini(_WC_START_FEN);
                const timeline = [{ fen: cmReplay.fen(), prevFen: null, mvInfo: null }];
                let replayOk = true;
                for (const mv of moves) {
                    const prevFen = cmReplay.fen();
                    if (!tryPlayWorldChessMove(cmReplay, mv)) { replayOk = false; break; }
                    const currFen = cmReplay.fen();
                    timeline.push({ fen: currFen, prevFen, mvInfo: detectMoveBetweenFens(prevFen, currFen) });
                }

                let finalFen = null;
                let viewedPly = timeline.length - 1;
                if (replayOk) {
                    const tipIdx = timeline.findIndex((t) => t.fen.split(" ")[0] === dom.rowsFen);
                    if (!isBrowsing && cmReplay.fen().split(" ")[0] === dom.rowsFen) {
                        finalFen = cmReplay.fen();
                        viewedPly = timeline.length - 1;
                    } else if (tipIdx >= 0) {
                        finalFen = timeline[tipIdx].fen;
                        viewedPly = tipIdx;
                    }
                }
                if (!finalFen) {
                    let turn = (moves.length % 2 === 1) ? "b" : "w";
                    const fullmove = Math.max(1, Math.floor(moves.length / 2) + 1);
                    const testCm = new ChessMini(`${dom.rowsFen} ${turn} ${dom.castling} - 0 ${fullmove}`);
                    const oppK = testCm.b.indexOf(turn === "w" ? "k" : "K");
                    if (oppK >= 0 && isAttackedBy(testCm.b, oppK, turn === "w")) {
                        turn = turn === "w" ? "b" : "w";
                    }
                    finalFen = `${dom.rowsFen} ${turn} ${dom.castling} - 0 ${fullmove}`;
                }
                const cmFinal = new ChessMini(finalFen);
                const legals = cmFinal.genLegalMoves().map((m) => ({ from: m.from, to: m.to, promotion: m.promotion }));
                _wcCache.timeline = timeline;
                _wcCache.latestPly = timeline.length - 1;
                _wcCache.viewedPly = viewedPly;
                _wcCache.isBrowsing = isBrowsing || (replayOk && viewedPly < timeline.length - 1);
                _wcCache.fen = cmFinal.fen();
                _wcCache.turn = cmFinal.turn;
                _wcCache.legalMoves = legals;
                _wcCache.playingAs = flipped ? 2 : 1;
                _wcCache.gameOver = domOver || (!_wcCache.isBrowsing && legals.length === 0);
            }
            return _wcCache;
        }

        function getWcGameProxy() {
            const boardEl = getWcBoardEl();
            if (!boardEl) return null;
            const snap = syncWcState();
            return {
                _isWcProxy: true,
                getVariant: () => "chess",
                getFEN: () => snap?.fen || null,
                getTurn: () => snap?.turn || null,
                getPlayingAs: () => snap?.playingAs ?? (isWorldChessBoardFlipped(boardEl) ? 2 : 1),
                isPlaying: () => Boolean(snap && !snap.gameOver && !snap.isBrowsing),
                isViewingLive: () => Boolean(snap && !snap.isBrowsing),
                isGameOver: () => Boolean(snap ? snap.gameOver : isWorldChessGameOver()),
                getLegalMoves: () => snap?.legalMoves || [],
                getBoardEl: () => boardEl
            };
        }

        Object.assign(exports, {
            _WC_BOARD_SEL,
            _wcCache,
            isWorldChessHost,
            getWcBoardEl,
            isWorldChessBoardFlipped,
            readWorldChessDomGrid,
            readWorldChessMoves,
            tryPlayWorldChessMove,
            isWorldChessPostGameBtn,
            hasWorldChessPostGameControls,
            hasLiveWorldChessControls,
            isWorldChessGameOver,
            readWorldChessClocks,
            findWcPromoTarget,
            watchWcPromoChoice,
            syncWcState,
            getWcGameProxy
        });
    });

    // --- module: analysis/clocks.js ---
    __BC.define("analysis/clocks.js", function (module, exports, require) {
        const { state } = require("core/state.js");
        const { isWcSite, isCgSite, isBoardFlipped, detectActiveVariant } = require("core/config.js");
        const { _wsState } = require("hooks/ws-capture.js");
        const { isAttackedBy, fenToBoard64 } = require("chess/board-fen.js");
        const { _cgCache, getCgInitData } = require("chess/chessground-adapter.js");
        const readWorldChessClocks = (...args) => require("chess/worldchess-adapter.js").readWorldChessClocks(...args);

        function parseClockStrMs(txt) {
            if (!txt) return null;
            const clean = String(txt).replace(/\s+/g, "");
            const m = clean.match(/^(?:(\d+):)?(\d{1,2}):(\d{2}(?:\.\d+)?)$/) || clean.match(/(?:(\d+):)?(\d{1,2}):(\d{2}(?:\.\d+)?)/);
            if (m) {
                const hrs = m[1] ? parseInt(m[1], 10) : 0;
                const mins = parseInt(m[2], 10);
                const secs = parseFloat(m[3]);
                return Math.max(0, Math.round((hrs * 3600 + mins * 60 + secs) * 1000));
            }
            const mDec = clean.match(/^(\d{1,2}\.\d{1,2})$/) || clean.match(/(\d{1,2}\.\d{1,2})(?!\d)/);
            if (mDec) {
                return Math.max(0, Math.round(parseFloat(mDec[1]) * 1000));
            }
            return null;
        }


        function fenPly(fen) {
            const parts = typeof fen === "string" ? fen.split(" ") : [];
            const full = Number(parts[4]?.includes("+") ? parts[6] : parts[5]);
            return Number.isSafeInteger(full) && full >= 1 && (parts[1] === "w" || parts[1] === "b")
                ? (full - 1) * 2 + (parts[1] === "b" ? 1 : 0) : null;
        }

        function readRawClocks(game, fen = state.lastSeenFEN) {
            let wMs = null, bMs = null, metaIncMs = null;
            if (isCgSite()) {
                const init = getCgInitData();
                if (location.pathname === _cgCache.pathAtLoad && typeof init?.data?.clock?.increment === "number") {
                    metaIncMs = Math.max(0, Math.round(init.data.clock.increment * 1000));
                }
                const wEl = document.querySelector(".rclock-white .time");
                const bEl = document.querySelector(".rclock-black .time");
                if (wEl) wMs = parseClockStrMs(wEl.textContent);
                if (bEl) bMs = parseClockStrMs(bEl.textContent);
                if ((wMs === null || bMs === null) && _wsState.liveClock) {
                    const clock = _wsState.liveClock;
                    const ply = fenPly(fen);
                    const elapsed = performance.now() - clock.at;
                    if (ply !== null && clock.ply === ply && Number.isFinite(elapsed) && elapsed >= 0 && elapsed < 60000) {
                        if (wMs === null) wMs = Math.max(0, clock.wMs - (ply % 2 === 0 ? elapsed : 0));
                        if (bMs === null) bMs = Math.max(0, clock.bMs - (ply % 2 === 1 ? elapsed : 0));
                    }
                }
                return (wMs !== null && bMs !== null) ? { wMs, bMs, metaIncMs } : null;
            }

            if (game?._isWcProxy || isWcSite()) {
                return readWorldChessClocks(game);
            }

            if (game?._isCcVarProxy) {
                const bEl = game.getBoardEl?.() || document.querySelector(".TheBoard-layers");
                const topEl = bEl?.querySelector?.(".playerbox-top .clock-face");
                const botEl = bEl?.querySelector?.(".playerbox-bottom .clock-face");
                const topMs = topEl ? parseClockStrMs(topEl.textContent) : null;
                const botMs = botEl ? parseClockStrMs(botEl.textContent) : null;
                if (topMs !== null && botMs !== null) {
                    const playingBlack = (game.getPlayingAs?.() === 2) || isBoardFlipped(bEl);
                    return { wMs: playingBlack ? topMs : botMs, bMs: playingBlack ? botMs : topMs, metaIncMs: null };
                }
            }

            try {
                if (game?.clocks) {
                    const c = game.clocks;
                    if (typeof c[1] === "number" && typeof c[2] === "number") { wMs = c[1]; bMs = c[2]; }
                    else if (typeof c.white === "number" && typeof c.black === "number") { wMs = c.white; bMs = c.black; }
                }
                const tc = game?.getTimeControl?.() || game?.timeControl;
                if (tc && typeof tc === "object") {
                    const rawInc = tc.increment ?? tc.incrementSeconds ?? tc.inc;
                    if (typeof rawInc === "number") metaIncMs = Math.max(0, Math.round(rawInc * 1000));
                    else if (typeof tc.timeIncrement === "number") metaIncMs = Math.max(0, Math.round(tc.timeIncrement));
                } else if (typeof tc === "string" && tc.includes("+")) {
                    const p = parseInt(tc.split("+")[1], 10);
                    if (!Number.isNaN(p)) metaIncMs = Math.max(0, p * 1000);
                }
            } catch (_) {}

            const rawMainLayout = document.querySelector("#board-layout-main");
            const mainLayoutEl = (rawMainLayout && (rawMainLayout.id === "board-layout-main" || rawMainLayout.classList?.contains?.("board-layout-main")) && typeof rawMainLayout.querySelector === "function")
                ? rawMainLayout
                : null;
            const clockScope = mainLayoutEl || document;
            const isPartnerClock = (el) => Boolean(el?.closest?.(".bughouse-chessboard-component, #bughouse-chessboard, #board-single-sibling"));
            const wElDirect = clockScope.querySelector(".clock-white .clock-time-monospace, .clock-white, [data-cy='clock-white']");
            const bElDirect = clockScope.querySelector(".clock-black .clock-time-monospace, .clock-black, [data-cy='clock-black']");
            const domW = (wElDirect && !isPartnerClock(wElDirect)) ? parseClockStrMs(wElDirect.textContent) : null;
            const domB = (bElDirect && !isPartnerClock(bElDirect)) ? parseClockStrMs(bElDirect.textContent) : null;
            // Guard against game.clocks reporting seconds instead of milliseconds (e.g., 600 vs 600000).
            if (domW !== null && (wMs === null || (wMs > 0 && wMs < 15000 && domW >= 15000))) wMs = domW;
            if (domB !== null && (bMs === null || (bMs > 0 && bMs < 15000 && domB >= 15000))) bMs = domB;

            if (wMs === null || bMs === null) {
                const nowC = performance.now();
                const cc = state._cachedCcClockEls;
                if (cc && cc.topEl?.isConnected && cc.botEl?.isConnected && !isPartnerClock(cc.topEl) && !isPartnerClock(cc.botEl) && (nowC - cc.at) < 2000) {
                    const topMs = parseClockStrMs(cc.topEl.textContent);
                    const botMs = parseClockStrMs(cc.botEl.textContent);
                    if (topMs !== null && botMs !== null) {
                        const playingBlack = (state.playingAs === 2) || isBoardFlipped(state.board);
                        wMs = playingBlack ? topMs : botMs;
                        bMs = playingBlack ? botMs : topMs;
                    } else {
                        state._cachedCcClockEls = null;
                    }
                }
                const curClockPath = typeof location !== "undefined" ? (location.pathname || "") : "";
                const skipScan = Boolean(state._ccClockScanFailPath === curClockPath && state._ccClockScanFailAt && (nowC - state._ccClockScanFailAt) < 500);
                if ((wMs === null || bMs === null) && !skipScan) {
                    const candidates = clockScope.querySelectorAll('.clock-component .clock-time-monospace, [class*="clock-component"] [role="timer"], #board-layout-player-top [class*="clock"], #board-layout-player-bottom [class*="clock"], .clock-top, .clock-bottom, .clock-component, .cc-clock-component, .clock-time-monospace');
                    const clocks = [];
                    for (const el of candidates) {
                        if (isPartnerClock(el)) continue;
                        const cs = getComputedStyle(el);
                        if (cs.display === "none" || cs.visibility === "hidden") continue;
                        const r = el.getBoundingClientRect();
                        if (r.width <= 0 || r.height <= 0) continue;
                        const ms = parseClockStrMs(el.textContent);
                        if (ms !== null) clocks.push({ el, top: r.top, ms });
                    }

                    if (clocks.length >= 2) {
                        clocks.sort((a, b) => a.top - b.top);
                        const top = clocks[0];
                        const bot = clocks[clocks.length - 1];
                        if (Math.abs(bot.top - top.top) > 30) {
                            state._cachedCcClockEls = { topEl: top.el, botEl: bot.el, at: nowC };
                            state._ccClockScanFailAt = 0;
                            state._ccClockScanFailPath = "";
                            const playingBlack = (state.playingAs === 2) || isBoardFlipped(state.board);
                            wMs = playingBlack ? top.ms : bot.ms;
                            bMs = playingBlack ? bot.ms : top.ms;
                        }
                    }
                    if (wMs === null || bMs === null) {
                        state._ccClockScanFailAt = nowC;
                        state._ccClockScanFailPath = curClockPath;
                    }
                }
            }


            return (wMs !== null && bMs !== null) ? { wMs, bMs, metaIncMs } : null;
        }

        function getClockTimesMs(game, fen) {
            const raw = readRawClocks(game, fen);
            if (!raw) {
                const cached = state._lastValidClocks;
                if (cached && fen && cached.fen === fen && (performance.now() - cached.at) < 60000) {
                    const elapsed = Math.max(0, performance.now() - cached.at);
                    const sideNow = (fen ? fen.split(" ")[1] : cached.side) || "w";
                    return {
                        wMs: sideNow === "w" ? Math.max(0, Math.round(cached.wMs - elapsed)) : cached.wMs,
                        bMs: sideNow === "b" ? Math.max(0, Math.round(cached.bMs - elapsed)) : cached.bMs,
                        incMs: cached.incMs || 0
                    };
                }
                return null;
            }
            const { wMs, bMs, metaIncMs } = raw;


            const parts = fen ? fen.split(" ") : [];
            const side = parts[1] || "w";
            const moveNum = parseInt(parts[4]?.includes("+") ? parts[6] : parts[5], 10) || 1;
            const ply = (moveNum - 1) * 2 + (side === "b" ? 1 : 0);

            if (ply === 0) {
                state._detectedIncMs = 0;
                state._prevClockW = wMs;
                state._prevClockB = bMs;
                state._prevClockPly = 0;
            } else {
                if (metaIncMs === null && state._prevClockPly !== undefined && ply > state._prevClockPly) {
                    const jumpW = (state._prevClockW !== null && wMs > state._prevClockW) ? (wMs - state._prevClockW) : 0;
                    const jumpB = (state._prevClockB !== null && bMs > state._prevClockB) ? (bMs - state._prevClockB) : 0;
                    const jump = Math.max(jumpW, jumpB);
                    if (jump > 0 && jump <= 30000) {
                        const snapped = Math.max(1000, Math.round(jump / 1000) * 1000);
                        state._detectedIncMs = Math.max(state._detectedIncMs || 0, snapped);
                    }
                }
                state._prevClockW = wMs;
                state._prevClockB = bMs;
                state._prevClockPly = ply;
            }

            const outClocks = { wMs, bMs, incMs: metaIncMs !== null ? metaIncMs : (state._detectedIncMs || 0) };
            state._lastValidClocks = { ...outClocks, at: performance.now(), side, fen };
            return outClocks;
        }


        function fmtClockMs(ms) {
            const s = ms / 1000;
            const m = Math.floor(s / 60);
            const rem = (s % 60).toFixed(s < 10 ? 1 : 0).padStart(s < 10 ? 4 : 2, "0");
            return `${m}:${rem}`;
        }

        function isValidStandardFen(fen) {
            const chkB64 = fenToBoard64(fen);
            if (!chkB64) return false;
            let wkCount = 0, bkCount = 0;
            for (let i = 0; i < 64; i++) {
                const ch = chkB64[i];
                if (ch === "K") wkCount++;
                else if (ch === "k") bkCount++;
                if ((i < 8 || i >= 56) && (ch === "p" || ch === "P")) return false;
            }
            if (wkCount !== 1 || bkCount !== 1) return false;
            const sideChk = (String(fen).trim().split(/\s+/)[1] || "w");
            const oppKChk = chkB64.indexOf(sideChk === "w" ? "k" : "K");
            if (oppKChk >= 0 && isAttackedBy(chkB64, oppKChk, sideChk === "w")) return false;
            return true;
        }

        function isValidVariantFen(fen, variant = null) {
            const v = variant || detectActiveVariant();
            if (!v || !v.requiresFairy) return isValidStandardFen(fen);
            const chkB64 = fenToBoard64(fen);
            if (!chkB64) return false;
            const side = (String(fen).trim().split(/\s+/)[1] || "w");
            return side === "w" || side === "b";
        }

        function readBughousePartnerState(mySide = "w") {
            const root = document.querySelector?.(".bughouse-chessboard-component, #bughouse-chessboard");
            if (!root || typeof root.querySelector !== "function") return null;
            const partnerColor = (mySide === "b" || mySide === 2) ? "w" : "b";
            const partnerOppColor = partnerColor === "w" ? "b" : "w";

            let partnerMs = null;
            let partnerOppMs = null;
            let partnerTurn = null;
            const clockNodes = typeof root.querySelectorAll === "function"
                ? Array.from(root.querySelectorAll(".bughouse-player-clock, .clock-component"))
                : [];
            const readClkMs = (el) => {
                if (!el) return null;
                const face = el.querySelector?.(".clock-time-monospace, [role='timer']") || el;
                return parseClockStrMs(face.textContent);
            };
            const hasCls = (el, cls) => Boolean(el?.classList?.contains?.(cls) || new RegExp(`(?:^|\\s)${cls}(?:\\s|$)`).test(el?.className || ""));
            for (const clk of clockNodes) {
                const ms = readClkMs(clk);
                if (ms === null) continue;
                const isW = hasCls(clk, "clock-white");
                const isB = hasCls(clk, "clock-black");
                let role = null;
                if (isW || isB) {
                    role = (isW ? "w" : "b") === partnerColor ? "partner" : "opp";
                } else if (hasCls(clk, "clock-bottom") || clk.closest?.(".bughouse-player-bottom")) {
                    role = "partner";
                } else if (hasCls(clk, "clock-top") || clk.closest?.(".bughouse-player-top")) {
                    role = "opp";
                }
                if (role === "partner") partnerMs = ms;
                else if (role === "opp") partnerOppMs = ms;
                if (role && hasCls(clk, "clock-player-turn")) partnerTurn = role;
            }
            if (partnerMs === null || partnerOppMs === null) {
                const wClk = root.querySelector(".clock-white .clock-time-monospace, .clock-white");
                const bClk = root.querySelector(".clock-black .clock-time-monospace, .clock-black");
                const wMs = readClkMs(wClk);
                const bMs = readClkMs(bClk);
                if (wMs !== null && bMs !== null) {
                    if (partnerMs === null) partnerMs = partnerColor === "w" ? wMs : bMs;
                    if (partnerOppMs === null) partnerOppMs = partnerColor === "w" ? bMs : wMs;
                }
            }

            const pBoard = root.querySelector("#board-single-sibling") || document.querySelector?.("#board-single-sibling") || root;
            const pieceVals = { p: 1, n: 3.5, b: 3, r: 5, q: 9, k: 0 };
            let wMat = 0, bMat = 0;
            let wHandMat = 0, bHandMat = 0;
            let partnerHandCnt = 0;
            let partnerOppHandQ = 0;
            let partnerOppHandCnt = 0;
            let partnerKingSq = null;
            const oppPieces = [];
            const b64 = new Array(64).fill(".");
            const boardPieces = (pBoard && typeof pBoard.querySelectorAll === "function")
                ? Array.from(pBoard.querySelectorAll(".piece"))
                : [];
            for (const pe of boardPieces) {
                const clsStr = String(pe.className || "");
                const pm = clsStr.match(/\b([wb])([pnbrqk])\b/);
                if (!pm) continue;
                const c = pm[1], t = pm[2];
                const v = pieceVals[t] || 0;
                if (c === "w") wMat += v;
                else bMat += v;
                const sm = clsStr.match(/\bsquare-([1-8])([1-8])\b/);
                if (sm) {
                    const f1 = parseInt(sm[1], 10), r1 = parseInt(sm[2], 10);
                    b64[(8 - r1) * 8 + (f1 - 1)] = c === "w" ? t.toUpperCase() : t;
                    const sq = { f: f1, r: r1, t };
                    if (c === partnerColor && t === "k") partnerKingSq = sq;
                    else if (c === partnerOppColor) oppPieces.push(sq);
                }
            }
            const handNodes = (pBoard && typeof pBoard.querySelectorAll === "function")
                ? Array.from(pBoard.querySelectorAll(".hand-piece[data-hand-piece]"))
                : [];
            const handCounts = { Q: 0, R: 0, B: 0, N: 0, P: 0, q: 0, r: 0, b: 0, n: 0, p: 0 };
            for (const he of handNodes) {
                const code = String(he.getAttribute?.("data-hand-piece") || "").toLowerCase();
                if (code.length < 2) continue;
                const c = code[0], t = code[1];
                if ((c !== "w" && c !== "b") || !(t in pieceVals)) continue;
                const cntEl = he.querySelector?.(".hand-piece-count");
                const parsedCnt = cntEl ? parseInt(String(cntEl.textContent || "").trim(), 10) : 1;
                if (parsedCnt === 0) continue;
                const cnt = Number.isFinite(parsedCnt) && parsedCnt > 0 ? parsedCnt : 1;
                const hKey = c === "w" ? t.toUpperCase() : t;
                if (hKey in handCounts) handCounts[hKey] += cnt;
                const v = (pieceVals[t] || 0) * cnt;
                if (c === "w") wHandMat += v;
                else bHandMat += v;
                if (c === partnerColor) partnerHandCnt += cnt;
                else {
                    partnerOppHandCnt += cnt;
                    if (t === "q") partnerOppHandQ += cnt;
                }
            }
            if (partnerMs === null && partnerOppMs === null && boardPieces.length === 0 && handNodes.length === 0) {
                return null;
            }
            let partnerOppNearKing = 0;
            if (partnerKingSq) {
                for (const op of oppPieces) {
                    const df = Math.abs(op.f - partnerKingSq.f);
                    const dr = Math.abs(op.r - partnerKingSq.r);
                    if (Math.max(df, dr) <= 2) partnerOppNearKing += (op.t === "q" ? 2 : 1);
                }
            }
            const partnerMatDiff = Number((partnerColor === "w" ? (wMat - bMat) : (bMat - wMat)).toFixed(2));
            const partnerHandDiff = Number((partnerColor === "w" ? (wHandMat - bHandMat) : (bHandMat - wHandMat)).toFixed(2));
            const partnerNetMat = Number((partnerMatDiff + partnerHandDiff * 0.75).toFixed(2));
            const hasBoardData = boardPieces.length > 0 || handNodes.length > 0;
            const partnerDanger = Boolean(
                hasBoardData && (
                    partnerNetMat <= -4 ||
                    partnerOppNearKing >= 3 ||
                    (partnerOppHandQ > 0 && partnerOppNearKing >= 2) ||
                    (partnerOppHandQ > 0 && partnerOppHandCnt >= 3 && partnerNetMat < 2)
                )
            );
            let enemyDropMate = null;
            let partnerDropMate = null;
            let enemyThreats = null;
            let partnerThreats = null;
            let board2Fen = null;
            let board2EvalSig = "";
            let b2Eval = null;
            if (hasBoardData) {
                const pocketOrder = "QRBNPqrnbp";
                let pocketStr = "";
                for (const k of pocketOrder) {
                    if (handCounts[k] > 0) pocketStr += k.repeat(Math.min(12, handCounts[k]));
                }
                let wkCount = 0, bkCount = 0, wkIdx = -1, bkIdx = -1;
                for (let i = 0; i < 64; i++) {
                    if (b64[i] === "K") { wkCount++; wkIdx = i; }
                    else if (b64[i] === "k") { bkCount++; bkIdx = i; }
                }
                const b2Turn = partnerTurn === "opp" ? partnerOppColor : partnerColor;
                const nonMoverK = b2Turn === "w" ? bkIdx : wkIdx;
                const kingsValid = wkCount === 1 && bkCount === 1 && nonMoverK >= 0 && !isAttackedBy(b64, nonMoverK, b2Turn === "w");
                if (kingsValid) {
                    const rows = [];
                    for (let r = 0; r < 8; r++) {
                        let rowStr = "", emp = 0;
                        for (let f = 0; f < 8; f++) {
                            const ch = b64[(r << 3) + f];
                            if (ch === ".") emp++;
                            else { if (emp) { rowStr += emp; emp = 0; } rowStr += ch; }
                        }
                        if (emp) rowStr += emp;
                        rows.push(rowStr);
                    }
                    board2Fen = `${rows.join("/")}[${pocketStr}] ${b2Turn} - - 0 1`;
                    board2EvalSig = `${rows.join("/")}[${pocketStr}]|${b2Turn}|${partnerColor}`;
                    if (state._bugB2Eval && state._bugB2Eval.sig === board2EvalSig) {
                        b2Eval = state._bugB2Eval;
                    }
                }
                const sig = `${b64.join("")}|${partnerColor}|${partnerHandCnt}|${partnerOppHandCnt}`;
                const cached = state._bugDropMateCache;
                if (cached && cached.sig === sig && cached.enemyThreats && cached.partnerThreats) {
                    enemyThreats = cached.enemyThreats;
                    partnerThreats = cached.partnerThreats;
                    enemyDropMate = cached.enemyDropMate;
                    partnerDropMate = cached.partnerDropMate;
                } else {
                    enemyThreats = findBoard2DropThreats(b64, partnerOppColor, partnerHandCnt);
                    partnerThreats = findBoard2DropThreats(b64, partnerColor, partnerOppHandCnt);
                    const firstMate = (th) => {
                        for (const p of ["p", "n", "b", "r", "q"]) {
                            if (th[p]?.mateSq) return { piece: p, sq: th[p].mateSq };
                        }
                        return null;
                    };
                    enemyDropMate = firstMate(enemyThreats);
                    partnerDropMate = firstMate(partnerThreats);
                    state._bugDropMateCache = { sig, enemyThreats, partnerThreats, enemyDropMate, partnerDropMate };
                }
            }
            let partnerTrust = Number.isFinite(state._bugPartnerTrust) ? Math.max(0.15, Math.min(1.0, state._bugPartnerTrust)) : 1.0;
            if (hasBoardData) {
                const b2BoardSig = `${b64.join("")}|${partnerColor}`;
                const snap = state._bugTrustSnap || null;
                if (snap && snap.boardSig !== b2BoardSig) {
                    if (snap.partnerTurn === "partner" && partnerTurn === "opp" && snap.partnerDropMate && !partnerDropMate) {
                        if (Number.isFinite(partnerNetMat) && Number.isFinite(snap.partnerNetMat) && partnerNetMat <= snap.partnerNetMat + 1) {
                            partnerTrust = Math.max(0.15, Number((partnerTrust - 0.45).toFixed(2)));
                        }
                    }
                    if (Number.isFinite(snap.partnerNetMat) && Number.isFinite(partnerNetMat) && (snap.partnerNetMat - partnerNetMat) >= 4) {
                        partnerTrust = Math.max(0.15, Number((partnerTrust - 0.30).toFixed(2)));
                    }
                }
                state._bugPartnerTrust = partnerTrust;
                state._bugTrustSnap = {
                    boardSig: b2BoardSig,
                    partnerTurn,
                    partnerDropMate: Boolean(partnerDropMate),
                    partnerNetMat
                };
            }
            return {
                partnerColor,
                partnerMs,
                partnerOppMs,
                partnerTurn,
                partnerMatDiff,
                partnerNetMat,
                partnerHandCnt,
                partnerOppHandCnt,
                partnerOppHandQ,
                partnerOppNearKing,
                partnerDanger,
                enemyDropMate,
                partnerDropMate,
                enemyThreats,
                partnerThreats,
                board2Fen,
                board2EvalSig,
                b2Eval,
                partnerTrust,
                hasBoardData
            };
        }

        function findBoard2DropThreats(b64, attackerColor, defenderHandCnt = 0) {
            const empty = { p: null, n: null, b: null, r: null, q: null };
            if (!b64 || b64.length !== 64) return empty;
            const attackerIsWhite = attackerColor === "w";
            const defK = b64.indexOf(attackerIsWhite ? "k" : "K");
            if (defK < 0) return empty;
            const kR = defK >> 3, kF = defK & 7;
            const { ChessMini } = require("chess/chess-mini.js");
            const sqName = (idx) => String.fromCharCode(97 + (idx & 7)) + (8 - (idx >> 3));
            const knightDirs = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
            const diagDirs = [[-1,-1],[-1,1],[1,-1],[1,1]];
            const orthoDirs = [[-1,0],[1,0],[0,-1],[0,1]];
            const collectRay = (dirs) => {
                const out = [];
                for (const [dr, df] of dirs) {
                    let rr = kR + dr, ff = kF + df;
                    while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
                        const idx = (rr << 3) + ff;
                        if (b64[idx] !== ".") break;
                        out.push(idx);
                        rr += dr; ff += df;
                    }
                }
                return out;
            };
            const scanPiece = (pieceLow, sqList) => {
                let mateSq = null;
                let checkSq = null;
                for (const sqIdx of sqList) {
                    const nb = b64.slice();
                    nb[sqIdx] = attackerIsWhite ? pieceLow.toUpperCase() : pieceLow;
                    const r = sqIdx >> 3, f = sqIdx & 7;
                    const isBlockable = (pieceLow === "b" || pieceLow === "r" || pieceLow === "q") &&
                        Math.max(Math.abs(r - kR), Math.abs(f - kF)) >= 2;
                    if (!mateSq && !(isBlockable && defenderHandCnt > 0)) {
                        const cm = new ChessMini();
                        cm.b = nb;
                        cm.turn = attackerIsWhite ? "b" : "w";
                        cm.castling = "-";
                        cm.ep = -1;
                        if (cm.genLegalMoves().length === 0) {
                            mateSq = sqName(sqIdx);
                            break;
                        }
                    }
                    if (!checkSq) {
                        const defHits = isAttackedBy(nb, sqIdx, !attackerIsWhite);
                        const attDefs = isAttackedBy(nb, sqIdx, attackerIsWhite);
                        if (!defHits || (pieceLow !== "q" && attDefs)) {
                            checkSq = sqName(sqIdx);
                        }
                    }
                }
                return (mateSq || checkSq) ? { mateSq, checkSq } : null;
            };

            const pawnSqs = [];
            const pr = attackerIsWhite ? kR + 1 : kR - 1;
            if (pr >= 1 && pr <= 6) {
                if (kF > 0 && b64[(pr << 3) + kF - 1] === ".") pawnSqs.push((pr << 3) + kF - 1);
                if (kF < 7 && b64[(pr << 3) + kF + 1] === ".") pawnSqs.push((pr << 3) + kF + 1);
            }
            const knightSqs = [];
            for (const [dr, df] of knightDirs) {
                const rr = kR + dr, ff = kF + df;
                if (rr < 0 || rr > 7 || ff < 0 || ff > 7) continue;
                const sq = (rr << 3) + ff;
                if (b64[sq] === ".") knightSqs.push(sq);
            }
            const diagSqs = collectRay(diagDirs);
            const orthoSqs = collectRay(orthoDirs);
            return {
                p: scanPiece("p", pawnSqs),
                n: scanPiece("n", knightSqs),
                b: scanPiece("b", diagSqs),
                r: scanPiece("r", orthoSqs),
                q: scanPiece("q", [...diagSqs, ...orthoSqs])
            };
        }

        function findBoard2DropMateThreat(b64, attackerColor, defenderHandCnt = 0) {
            const th = findBoard2DropThreats(b64, attackerColor, defenderHandCnt);
            for (const p of ["p", "n", "b", "r", "q"]) {
                if (th[p]?.mateSq) return { piece: p, sq: th[p].mateSq };
            }
            return null;
        }

        function computeBughouseFeedAdvice(partner) {
            const { t } = require("i18n/index.js");
            const meta = {
                p: { name: t("pcPawn"),   icon: "♟" },
                n: { name: t("pcKnight"), icon: "♞" },
                b: { name: t("pcBishop"), icon: "♝" },
                r: { name: t("pcRook"),   icon: "♜" },
                q: { name: t("pcQueen"),  icon: "♛" }
            };
            const tagMate = t("bugTagMate");
            const tagCheck = t("bugTagCheck");
            const tagFast = t("bugTagFast");
            const tagHelp = t("bugTagHelp");
            const tagBlock = t("bugTagBlock");
            const tagHold = t("bugTagHold");
            const tagWait = t("bugTagWait");
            const tagDangerUrg = t("bugTagDangerUrg");
            const tagDanger = t("bugTagDanger");
            const tipTitle = t("bugTipTitle");
            const order = ["q", "r", "n", "b", "p"];
            const b2Ev = partner?.b2Eval || null;
            const b2EvalTxt = (() => {
                if (!b2Ev) return "";
                if (Number.isFinite(b2Ev.matePartner) && b2Ev.matePartner !== 0) {
                    return b2Ev.matePartner > 0 ? `M${b2Ev.matePartner}` : `-M${Math.abs(b2Ev.matePartner)}`;
                }
                if (Number.isFinite(b2Ev.cpPartner)) {
                    const p = b2Ev.cpPartner / 100;
                    return `${p > 0 ? "+" : ""}${p.toFixed(1)}`;
                }
                return "";
            })();
            const defaultNote = (state._lastBugPickNote && (performance.now() - (state._lastBugPickNote.at || 0)) < 12000 && state._lastBugPickNote.reason)
                ? `${t("bugBotLbl")}: ${state._lastBugPickNote.reason}`
                : "";
            const mkItem = (piece, tag, urgent = false, emote = `b${piece}`) => ({
                piece,
                emote,
                name: meta[piece].name,
                icon: meta[piece].icon,
                tag,
                urgent
            });
            const computeTimeAction = (mySideArg, pObj, myClksArg = null) => {
                const myIsW = !(mySideArg === "b" || mySideArg === 2);
                const myMsT = myClksArg && Number.isFinite(myIsW ? myClksArg.wMs : myClksArg.bMs) ? (myIsW ? myClksArg.wMs : myClksArg.bMs) : null;
                const myOppMsT = myClksArg && Number.isFinite(myIsW ? myClksArg.bMs : myClksArg.wMs) ? (myIsW ? myClksArg.bMs : myClksArg.wMs) : null;
                const pMsT = pObj && Number.isFinite(pObj.partnerMs) ? pObj.partnerMs : null;
                const pOppMsT = pObj && Number.isFinite(pObj.partnerOppMs) ? pObj.partnerOppMs : null;
                const has4T = myMsT !== null && myOppMsT !== null && pMsT !== null && pOppMsT !== null;
                const teamLeadMs = has4T ? (Math.min(myMsT, pMsT) - Math.min(myOppMsT, pOppMsT)) : ((myMsT !== null && myOppMsT !== null) ? (myMsT - myOppMsT) : null);
                const leadStr = teamLeadMs !== null ? `${teamLeadMs >= 0 ? "+" : "-"}${(Math.abs(teamLeadMs) / 1000).toFixed(0)}s` : "";
                const hmMeta = (state._hmLastMeta && (performance.now() - (state._hmLastMeta.at || 0)) < 20000) ? state._hmLastMeta : null;
                const hmStr = hmMeta ? ` · HM W${Math.round((hmMeta.passProb || 0) * 100)}%` : "";
                if (myMsT !== null && myMsT <= 10000) {
                    return { tone: "bad", label: "MOVE FAST", detail: `Low clock (${fmtClockMs(myMsT)})${hmStr}` };
                }
                if (pObj?.partnerDropMate && pObj.partnerTurn === "partner") {
                    return { tone: "good", label: "FEED MATE NOW", detail: `Partner has ${pObj.partnerDropMate.piece.toUpperCase()}@${pObj.partnerDropMate.sq}#` };
                }
                if (pMsT !== null && pMsT <= 15000 && (pOppMsT === null || pMsT < pOppMsT - 2000)) {
                    return { tone: "good", label: "SPEED UP", detail: `Partner low (${fmtClockMs(pMsT)})${leadStr ? ` · ${leadStr}` : ""}` };
                }
                if (pOppMsT !== null && pMsT !== null && pOppMsT <= 12000 && (pMsT - pOppMsT) >= 4000) {
                    return { tone: "warn", label: "SIT / HOLD", detail: `Flagging partner opp (${fmtClockMs(pOppMsT)})${leadStr ? ` · ${leadStr}` : ""}${hmStr}` };
                }
                if (hmMeta?.neuralSit && teamLeadMs !== null && teamLeadMs > 0) {
                    return { tone: "warn", label: `WAIT ${(hmMeta.recMs / 1000).toFixed(1)}s`, detail: `Clock lead ${leadStr}${hmStr}` };
                }
                const tagNow = String(state.lastTelemetryTag || "").replace(/\*$/, "");
                if (/^BUG-(?:SIT|WAIT|NOFEED|FLAG)$/.test(tagNow) && Number.isFinite(state._lastTargetThinkMs) && state._lastTargetThinkMs >= 1400) {
                    return { tone: "warn", label: `HOLD ${(state._lastTargetThinkMs / 1000).toFixed(1)}s`, detail: `${tagNow}${leadStr ? ` · Lead ${leadStr}` : ""}` };
                }
                if (tagNow === "BUG-PUSH") {
                    return { tone: "good", label: "PUSH TEMPO", detail: `Burn opp clock${leadStr ? ` · ${leadStr}` : ""}` };
                }
                if (teamLeadMs !== null) {
                    return teamLeadMs >= 8000
                        ? { tone: "warn", label: "CAN WAIT", detail: `Team lead ${leadStr}${hmStr}` }
                        : (teamLeadMs <= -8000
                            ? { tone: "bad", label: "PLAY FAST", detail: `Team down ${leadStr}${hmStr}` }
                            : { tone: "idle", label: "EVEN PACE", detail: `Lead ${leadStr}${hmStr}` });
                }
                return hmMeta ? { tone: hmMeta.neuralSit ? "warn" : "idle", label: hmMeta.neuralSit ? `WAIT ${(hmMeta.recMs / 1000).toFixed(1)}s` : `PLAY ${(hmMeta.recMs / 1000).toFixed(1)}s`, detail: `Wait ${Math.round((hmMeta.passProb || 0) * 100)}%` } : null;
            };
            const timeAction = computeTimeAction(partner?.partnerColor === "w" ? "b" : "w", partner, null);
            const finish = (tone, headline, takeList, avoidList, note = defaultNote) => ({
                tone,
                title: tipTitle,
                headline,
                takeList,
                avoidList,
                b2EvalTxt,
                timeAction,
                note,
                sig: `${tipTitle}|${tone}|${headline}|${takeList.map(x => `${x.piece}:${x.tag}:${x.urgent ? 1 : 0}`).join(",")}|${avoidList.map(x => `${x.piece}:${x.tag}:${x.urgent ? 1 : 0}`).join(",")}|${b2EvalTxt}|${timeAction ? `${timeAction.label}:${timeAction.detail}` : ""}|${note}`
            });
            if (!partner) {
                return finish("idle", t("bugWaitPartner"), [], [], "");
            }

            const pMs = Number.isFinite(partner.partnerMs) ? partner.partnerMs : null;
            const pOppMs = Number.isFinite(partner.partnerOppMs) ? partner.partnerOppMs : null;
            const pLead = (pMs !== null && pOppMs !== null) ? (pMs - pOppMs) : null;
            const partnerLow = Boolean(pMs !== null && pMs <= 15000 && (pOppMs === null || pMs < pOppMs - 2000));
            const oppFlagging = Boolean(pOppMs !== null && pLead !== null && ((pOppMs <= 12000 && pLead >= 4000) || (pOppMs <= 25000 && pLead >= 18000)));
            const pForcedMate = Boolean(b2Ev && Number.isFinite(b2Ev.matePartner) && b2Ev.matePartner > 0);
            const pGettingMated = Boolean(b2Ev && Number.isFinite(b2Ev.matePartner) && b2Ev.matePartner < 0);
            const pNetMat = Number.isFinite(partner.partnerNetMat) ? partner.partnerNetMat : 0;

            const pTh = { ...(partner.partnerThreats || {}) };
            if (partner.partnerDropMate?.piece && !pTh[partner.partnerDropMate.piece]?.mateSq) {
                pTh[partner.partnerDropMate.piece] = { ...(pTh[partner.partnerDropMate.piece] || {}), mateSq: partner.partnerDropMate.sq };
            }
            const eTh = { ...(partner.enemyThreats || {}) };
            if (partner.enemyDropMate?.piece && !eTh[partner.enemyDropMate.piece]?.mateSq) {
                eTh[partner.enemyDropMate.piece] = { ...(eTh[partner.enemyDropMate.piece] || {}), mateSq: partner.enemyDropMate.sq };
            }

            const takeMap = new Map();
            const avoidMap = new Map();
            const setTake = (p, tag, urgent = false) => {
                const cur = takeMap.get(p);
                if (!cur || (urgent && !cur.urgent)) takeMap.set(p, mkItem(p, tag, urgent));
            };
            const setAvoid = (p, tag, urgent = false) => {
                const cur = avoidMap.get(p);
                if (!cur || (urgent && !cur.urgent)) avoidMap.set(p, mkItem(p, tag, urgent, `no-b${p}`));
            };

            // 1) Independent per-piece scan for teammate CAPTURE list (gives pieces to teammate).
            for (const p of order) {
                if (pTh[p]?.mateSq) setTake(p, tagMate, true);
                else if (pTh[p]?.checkSq && (p !== "p" || partner.partnerDanger || pNetMat < 0 || partnerLow)) setTake(p, tagCheck, false);
            }
            if (!oppFlagging && !pForcedMate) {
                if (pNetMat <= -3.5 || (b2Ev && Number.isFinite(b2Ev.cpPartner) && b2Ev.cpPartner <= -500) || (partner.partnerDanger && pNetMat < 1) || partnerLow) {
                    setTake("q", partnerLow ? tagFast : tagHelp, partnerLow || pNetMat <= -5);
                }
                if (pNetMat <= -2.5 || (b2Ev && Number.isFinite(b2Ev.cpPartner) && b2Ev.cpPartner <= -300) || (partner.partnerDanger && pNetMat < 0) || partnerLow) {
                    setTake("r", tagHelp, false);
                }
                if (pNetMat <= -1.5 || partnerLow) {
                    setTake("n", tagHelp, false);
                }
                if (pNetMat <= -2.5) {
                    setTake("b", tagHelp, false);
                }
                if (partner.partnerDanger && (partner.partnerHandCnt || 0) === 0) {
                    setTake("p", tagBlock, false);
                }
            }

            // 2) Independent per-piece scan for DON'T GIVE list (protects teammate from enemy drops).
            for (const p of order) {
                if (eTh[p]?.mateSq) setAvoid(p, tagMate, true);
                else if (eTh[p]?.checkSq && (partner.partnerDanger || (partner.partnerOppNearKing || 0) >= 2 || p === "q" || p === "r" || p === "n")) {
                    setAvoid(p, tagCheck, false);
                }
            }
            if (oppFlagging) {
                for (const p of order) setAvoid(p, tagHold, true);
            } else if (pForcedMate) {
                for (const p of order) setAvoid(p, tagWait, false);
            } else if (pGettingMated) {
                for (const p of order) setAvoid(p, tagDangerUrg, true);
            } else if (partner.partnerDanger || (partner.partnerOppHandQ || 0) > 0) {
                setAvoid("q", tagDanger, true);
                setAvoid("r", tagDanger, false);
                setAvoid("n", tagDanger, false);
                if ((partner.partnerOppNearKing || 0) >= 3 || (partner.partnerOppHandQ || 0) > 0) {
                    setAvoid("b", tagDanger, false);
                }
            }

            const takeList = order.map(p => takeMap.get(p)).filter(Boolean);
            const avoidList = order.map(p => avoidMap.get(p)).filter(Boolean);
            const urgentTake = takeList.find(x => x.urgent && x.tag === tagMate);
            const urgentAvoid = avoidList.find(x => x.urgent && x.tag === tagMate);

            let tone = "idle";
            let headline = t("bugPlayNormal");
            if (urgentTake && partner.partnerTurn === "partner") {
                tone = "good";
                headline = `Take a ${urgentTake.name} (mate)`;
            } else if (urgentAvoid) {
                tone = "bad";
                headline = `Don't give a ${urgentAvoid.name} (mate)`;
            } else if (urgentTake) {
                tone = "good";
                headline = `Take a ${urgentTake.name} (mate)`;
            } else if (pForcedMate) {
                tone = "warn";
                headline = `Don't give pieces (M${b2Ev.matePartner})`;
            } else if (pGettingMated) {
                tone = "bad";
                headline = `Don't give pieces (-M${Math.abs(b2Ev.matePartner)})`;
            } else if (oppFlagging) {
                tone = "warn";
                headline = `Don't give pieces (${fmtClockMs(pOppMs)})`;
            } else if (partnerLow) {
                tone = "good";
                headline = `Take pieces fast (${fmtClockMs(pMs)})`;
            } else if (avoidList.length && takeList.length) {
                tone = "warn";
                headline = `Take ${takeList[0].name} · Don't give ${avoidList[0].name}`;
            } else if (avoidList.length) {
                tone = "bad";
                headline = `Don't give ${avoidList.map(x => x.name).slice(0, 2).join(", ")}`;
            } else if (takeList.length) {
                tone = "good";
                headline = `Take ${takeList.map(x => x.name).slice(0, 2).join(", ")}`;
            }
            return finish(tone, headline, takeList, avoidList);
        }

        function parseBugFenHandCounts(fen) {
            const counts = { Q: 0, R: 0, B: 0, N: 0, P: 0, q: 0, r: 0, b: 0, n: 0, p: 0 };
            const s = String(fen || "");
            const open = s.indexOf("[");
            if (open < 0) return counts;
            const close = s.indexOf("]", open);
            if (close < 0) return counts;
            const pocket = s.slice(open + 1, close);
            for (const ch of pocket) {
                if (ch in counts) counts[ch]++;
            }
            return counts;
        }

        function computeBughouseChatAdvice(mySide = "w", partner = null, opts = {}) {
            const { t } = require("i18n/index.js");
            const myFen = opts.myFen !== undefined ? String(opts.myFen || "") : String(state.lastSeenFEN || state.lastSentFEN || "");
            const myB64 = myFen ? fenToBoard64(myFen) : null;
            if (!myB64) return computeBughouseFeedAdvice(partner);

            const myColor = (mySide === "b" || mySide === 2) ? "b" : "w";
            const oppColor = myColor === "w" ? "b" : "w";
            const myFlip = myColor === "b" ? -1 : 1;
            const meta = {
                p: { name: t("pcPawn"),   icon: "♟" },
                n: { name: t("pcKnight"), icon: "♞" },
                b: { name: t("pcBishop"), icon: "♝" },
                r: { name: t("pcRook"),   icon: "♜" },
                q: { name: t("pcQueen"),  icon: "♛" }
            };
            const order = ["q", "r", "n", "b", "p"];
            const tagMate = t("bugTagMate");
            const tagCheck = t("bugTagCheck");
            const tagFast = t("bugTagFast");
            const tagHelp = t("bugTagHelp");
            const tagBlock = t("bugTagBlock");
            const tagHold = t("bugTagHold");
            const tagWait = t("bugTagWait");
            const tagDangerUrg = t("bugTagDangerUrg");
            const tagDanger = t("bugTagDanger");
            const tipTitle = t("bugTipTitle");

            const handCounts = parseBugFenHandCounts(myFen);
            const pieceVals = { p: 1, n: 3.5, b: 3, r: 5, q: 9, k: 0 };
            let wMat = 0, bMat = 0, wHandMat = 0, bHandMat = 0;
            let myKingSq = null;
            const oppPieces = [];
            for (let i = 0; i < 64; i++) {
                const ch = myB64[i];
                if (ch === ".") continue;
                const c = ch === ch.toUpperCase() ? "w" : "b";
                const pt = ch.toLowerCase();
                const v = pieceVals[pt] || 0;
                if (c === "w") wMat += v;
                else bMat += v;
                const f1 = (i & 7) + 1;
                const r1 = 8 - (i >> 3);
                if (c === myColor && pt === "k") myKingSq = { f: f1, r: r1 };
                else if (c === oppColor) oppPieces.push({ f: f1, r: r1, t: pt });
            }
            let myHandCnt = 0, oppHandCnt = 0, oppHandQ = 0;
            for (const k of Object.keys(handCounts)) {
                const cnt = handCounts[k];
                if (!cnt) continue;
                const c = k === k.toUpperCase() ? "w" : "b";
                const pt = k.toLowerCase();
                const v = (pieceVals[pt] || 0) * cnt;
                if (c === "w") wHandMat += v;
                else bHandMat += v;
                if (c === myColor) myHandCnt += cnt;
                else {
                    oppHandCnt += cnt;
                    if (pt === "q") oppHandQ += cnt;
                }
            }
            let myOppNearKing = 0;
            if (myKingSq) {
                for (const op of oppPieces) {
                    if (Math.max(Math.abs(op.f - myKingSq.f), Math.abs(op.r - myKingSq.r)) <= 2) {
                        myOppNearKing += (op.t === "q" ? 2 : 1);
                    }
                }
            }
            const myMatDiff = myColor === "w" ? (wMat - bMat) : (bMat - wMat);
            const myHandDiff = myColor === "w" ? (wHandMat - bHandMat) : (bHandMat - wHandMat);
            const myNetMat = Number((myMatDiff + myHandDiff * 0.75).toFixed(2));
            const myDanger = Boolean(
                myNetMat <= -4 ||
                myOppNearKing >= 3 ||
                (oppHandQ > 0 && myOppNearKing >= 2) ||
                (oppHandQ > 0 && oppHandCnt >= 3 && myNetMat < 2)
            );

            const b1Sig = `${myB64.join("")}|${myColor}|${myHandCnt}|${oppHandCnt}`;
            let myAttackTh, oppThreatTh;
            const cached = state._bugB1DropCache;
            if (cached && cached.sig === b1Sig && cached.myAttackTh && cached.oppThreatTh) {
                myAttackTh = cached.myAttackTh;
                oppThreatTh = cached.oppThreatTh;
            } else {
                myAttackTh = findBoard2DropThreats(myB64, myColor, oppHandCnt);
                oppThreatTh = findBoard2DropThreats(myB64, oppColor, myHandCnt);
                state._bugB1DropCache = { sig: b1Sig, myAttackTh, oppThreatTh };
            }

            const myClks = opts.myClocks !== undefined ? opts.myClocks : null;
            const myMs = myClks && Number.isFinite(myColor === "w" ? myClks.wMs : myClks.bMs) ? (myColor === "w" ? myClks.wMs : myClks.bMs) : null;
            const myOppMs = myClks && Number.isFinite(myColor === "w" ? myClks.bMs : myClks.wMs) ? (myColor === "w" ? myClks.bMs : myClks.wMs) : null;
            const pMs = partner && Number.isFinite(partner.partnerMs) ? partner.partnerMs : null;
            const pOppMs = partner && Number.isFinite(partner.partnerOppMs) ? partner.partnerOppMs : null;
            const pTimeLead = (pMs !== null && pOppMs !== null) ? (pMs - pOppMs) : null;
            const myLow = Boolean(myMs !== null && myMs <= 15000 && (myOppMs === null || myMs < myOppMs - 2000));
            const pLow = Boolean(pMs !== null && pMs <= 15000 && (pOppMs === null || pMs < pOppMs - 2000));
            const myOppFlagging = Boolean(myOppMs !== null && myMs !== null && ((myOppMs <= 12000 && myMs - myOppMs >= 4000) || (myOppMs <= 25000 && myMs - myOppMs >= 18000)));

            let myCp = null;
            let myMate = null;
            if (opts.myCp !== undefined) myCp = opts.myCp;
            else if (state.localEval !== null && state.localEval !== undefined && !Number.isNaN(parseFloat(state.localEval))) {
                myCp = Math.round(parseFloat(state.localEval) * 100) * myFlip;
            }
            if (opts.myMate !== undefined) myMate = opts.myMate;
            else if (state.localMate !== null && state.localMate !== undefined && parseInt(state.localMate, 10) !== 0 && !Number.isNaN(parseInt(state.localMate, 10))) {
                myMate = parseInt(state.localMate, 10) * myFlip;
            }
            const myForceMate = Boolean(myMate !== null && myMate > 0);
            const myGettingMated = Boolean(myMate !== null && myMate < 0);
            const myWinning = Boolean(myForceMate || (myCp !== null && myCp >= 350));
            const myCrushed = Boolean(myGettingMated || (myCp !== null && myCp <= -450));

            const b2Ev = partner?.b2Eval || null;
            const b2EvalTxt = (() => {
                if (!b2Ev) return "";
                if (Number.isFinite(b2Ev.matePartner) && b2Ev.matePartner !== 0) {
                    return b2Ev.matePartner > 0 ? `M${b2Ev.matePartner}` : `-M${Math.abs(b2Ev.matePartner)}`;
                }
                if (Number.isFinite(b2Ev.cpPartner)) {
                    const p = b2Ev.cpPartner / 100;
                    return `${p > 0 ? "+" : ""}${p.toFixed(1)}`;
                }
                return "";
            })();
            const defaultNote = (state._lastBugPickNote && (performance.now() - (state._lastBugPickNote.at || 0)) < 12000 && state._lastBugPickNote.reason)
                ? `${t("bugBotLbl")}: ${state._lastBugPickNote.reason}`
                : "";

            const takeMap = new Map();
            const avoidMap = new Map();
            const mkPieceItem = (emote, p, tag, urgent = false) => ({
                piece: p,
                emote,
                name: meta[p].name,
                icon: meta[p].icon,
                tag,
                urgent
            });
            const mkActionItem = (emote, name, icon, urgent = false) => ({
                piece: "",
                emote,
                name,
                icon,
                tag: "",
                urgent
            });
            const setTake = (p, tag, urgent = false) => {
                const cur = takeMap.get(p);
                if (!cur || (urgent && !cur.urgent)) takeMap.set(p, mkPieceItem(`b${p}`, p, tag, urgent));
            };
            const setAvoid = (p, tag, urgent = false) => {
                const cur = avoidMap.get(p);
                if (!cur || (urgent && !cur.urgent)) avoidMap.set(p, mkPieceItem(`no-b${p}`, p, tag, urgent));
            };

            for (const p of order) {
                if (myAttackTh[p]?.mateSq) setTake(p, tagMate, true);
                else if (myAttackTh[p]?.checkSq && (p !== "p" || myDanger || myNetMat < 0 || myLow || (myCp !== null && myCp >= 150))) {
                    setTake(p, tagCheck, false);
                }
            }
            if (!myOppFlagging && !myForceMate) {
                if (myNetMat <= -3.5 || (myCp !== null && myCp <= -450) || (myDanger && myNetMat < 1) || myLow) {
                    setTake("q", myLow ? tagFast : tagHelp, myLow || myNetMat <= -5);
                }
                if (myNetMat <= -2.5 || (myCp !== null && myCp <= -300) || (myDanger && myNetMat < 0) || myLow) {
                    setTake("r", tagHelp, false);
                }
                if (myNetMat <= -1.5 || myLow) setTake("n", tagHelp, false);
                if (myNetMat <= -2.5) setTake("b", tagHelp, false);
                if (myDanger && myHandCnt === 0) setTake("p", tagBlock, false);
            }

            for (const p of order) {
                if (oppThreatTh[p]?.mateSq) setAvoid(p, tagMate, true);
                else if (oppThreatTh[p]?.checkSq && (myDanger || myOppNearKing >= 2 || p === "q" || p === "r" || p === "n")) {
                    setAvoid(p, tagCheck, false);
                }
            }
            if (myOppFlagging) {
                for (const p of order) setAvoid(p, tagHold, true);
            } else if (myForceMate) {
                for (const p of order) setAvoid(p, tagWait, false);
            } else if (myGettingMated) {
                for (const p of order) setAvoid(p, tagDangerUrg, true);
            } else if (myDanger || oppHandQ > 0) {
                setAvoid("q", tagDanger, true);
                setAvoid("r", tagDanger, false);
                setAvoid("n", tagDanger, false);
                if (myOppNearKing >= 3 || oppHandQ > 0) setAvoid("b", tagDanger, false);
            }

            const takeList = order.map(p => takeMap.get(p)).filter(Boolean);
            const avoidList = order.map(p => avoidMap.get(p)).filter(Boolean);
            const urgentTake = takeList.find(x => x.urgent && x.tag === tagMate);
            const urgentAvoid = avoidList.find(x => x.urgent && x.tag === tagMate);

            const wantSt = Boolean(
                myOppFlagging ||
                myGettingMated ||
                (myCrushed && (pTimeLead === null || pTimeLead >= -4000)) ||
                (myDanger && myNetMat <= -3 && pTimeLead !== null && pTimeLead >= 5000)
            );
            const wantNt = Boolean(
                myOppFlagging ||
                myForceMate ||
                myGettingMated ||
                urgentAvoid ||
                myDanger ||
                oppHandQ > 0
            );
            const wantTp = Boolean(
                !wantNt &&
                !myOppFlagging &&
                !myForceMate &&
                (takeList.length >= 2 || myNetMat <= -2.5 || (myCp !== null && myCp <= -300) || myLow)
            );
            const wantMo = Boolean(
                !wantSt &&
                ((myMs !== null && myMs <= 10000) || (pLow && pMs !== null && pMs <= 10000))
            );
            const wantNs = Boolean(
                !wantSt &&
                (myLow || (myWinning && pTimeLead !== null && pTimeLead > 15000 && !myDanger))
            );

            if (wantTp) takeList.unshift(mkActionItem("tp", t("bugEmoteTp"), "⇄", Boolean(urgentTake || myLow)));
            if (wantMo) takeList.unshift(mkActionItem("mo", t("bugEmoteMo"), "»", true));
            else if (wantNs) takeList.unshift(mkActionItem("ns", t("bugEmoteNs"), "⚡", Boolean(myLow)));
            if (wantSt) avoidList.unshift(mkActionItem("st", t("bugEmoteSt"), "⏸", Boolean(myOppFlagging || myGettingMated)));
            if (wantNt) avoidList.unshift(mkActionItem("nt", t("bugEmoteNt"), "⊘", Boolean(myOppFlagging || myGettingMated || urgentAvoid)));

            let tone = "idle";
            let headline = t("bugPlayNormal");
            if (urgentTake) {
                tone = "good";
                headline = `Take a ${urgentTake.name} (mate)`;
            } else if (urgentAvoid) {
                tone = "bad";
                headline = `Don't give a ${urgentAvoid.name} (mate)`;
            } else if (myForceMate) {
                tone = "warn";
                headline = `Don't give pieces (M${myMate})`;
            } else if (myGettingMated) {
                tone = "bad";
                headline = `Don't give pieces (-M${Math.abs(myMate)})`;
            } else if (myOppFlagging) {
                tone = "warn";
                headline = `Don't give pieces (${fmtClockMs(myOppMs)})`;
            } else if (myLow) {
                tone = "good";
                headline = `Take pieces fast (${fmtClockMs(myMs)})`;
            } else if (avoidList.length && takeList.length) {
                tone = "warn";
                headline = `${takeList[0].name} · ${avoidList[0].name}`;
            } else if (avoidList.length) {
                tone = "bad";
                headline = `Don't give ${avoidList.map(x => x.name).slice(0, 2).join(", ")}`;
            } else if (takeList.length) {
                tone = "good";
                headline = `Take ${takeList.map(x => x.name).slice(0, 2).join(", ")}`;
            }

            const has4T = myMs !== null && myOppMs !== null && pMs !== null && pOppMs !== null;
            const teamLeadMs = has4T ? (Math.min(myMs, pMs) - Math.min(myOppMs, pOppMs)) : ((myMs !== null && myOppMs !== null) ? (myMs - myOppMs) : null);
            const leadStr = teamLeadMs !== null ? `${teamLeadMs >= 0 ? "+" : "-"}${(Math.abs(teamLeadMs) / 1000).toFixed(0)}s` : "";
            const hmMeta = (state._hmLastMeta && (performance.now() - (state._hmLastMeta.at || 0)) < 20000) ? state._hmLastMeta : null;
            const hmStr = hmMeta ? ` · HM W${Math.round((hmMeta.passProb || 0) * 100)}%` : "";
            let timeAction = null;
            if (myLow) {
                timeAction = { tone: "bad", label: "MOVE FAST", detail: `Your clock low (${fmtClockMs(myMs)})${hmStr}` };
            } else if (myOppFlagging) {
                timeAction = { tone: "warn", label: "FLAG OPP", detail: `Hold & push (${fmtClockMs(myOppMs)})${leadStr ? ` · ${leadStr}` : ""}` };
            } else if (partner?.partnerDropMate && partner.partnerTurn === "partner") {
                timeAction = { tone: "good", label: "FEED MATE NOW", detail: `Partner has ${partner.partnerDropMate.piece.toUpperCase()}@${partner.partnerDropMate.sq}#` };
            } else if (pLow) {
                timeAction = { tone: "good", label: "SPEED UP", detail: `Partner low (${fmtClockMs(pMs)})${leadStr ? ` · ${leadStr}` : ""}` };
            } else if (pMs !== null && pOppMs !== null && pOppMs <= 12000 && (pMs - pOppMs) >= 4000) {
                timeAction = { tone: "warn", label: "SIT / HOLD", detail: `Flagging partner opp (${fmtClockMs(pOppMs)})${leadStr ? ` · ${leadStr}` : ""}${hmStr}` };
            } else if (hmMeta?.neuralSit && teamLeadMs !== null && teamLeadMs > 0) {
                timeAction = { tone: "warn", label: `WAIT ${(hmMeta.recMs / 1000).toFixed(1)}s`, detail: `Lead ${leadStr}${hmStr}` };
            } else if (/^BUG-(?:SIT|WAIT|NOFEED|FLAG)$/.test(String(state.lastTelemetryTag || "").replace(/\*$/, "")) && Number.isFinite(state._lastTargetThinkMs) && state._lastTargetThinkMs >= 1400) {
                timeAction = { tone: "warn", label: `HOLD ${(state._lastTargetThinkMs / 1000).toFixed(1)}s`, detail: `${String(state.lastTelemetryTag || "").replace(/\*$/, "")}${leadStr ? ` · ${leadStr}` : ""}` };
            } else if (String(state.lastTelemetryTag || "").replace(/\*$/, "") === "BUG-PUSH") {
                timeAction = { tone: "good", label: "PUSH TEMPO", detail: `Burn opp clock${leadStr ? ` · ${leadStr}` : ""}` };
            } else if (teamLeadMs !== null) {
                timeAction = teamLeadMs >= 8000
                    ? { tone: "warn", label: "CAN WAIT", detail: `Team lead ${leadStr}${hmStr}` }
                    : (teamLeadMs <= -8000
                        ? { tone: "bad", label: "PLAY FAST", detail: `Team down ${leadStr}${hmStr}` }
                        : { tone: "idle", label: "EVEN PACE", detail: `Lead ${leadStr}${hmStr}` });
            } else if (hmMeta) {
                timeAction = { tone: hmMeta.neuralSit ? "warn" : "idle", label: hmMeta.neuralSit ? `WAIT ${(hmMeta.recMs / 1000).toFixed(1)}s` : `PLAY ${(hmMeta.recMs / 1000).toFixed(1)}s`, detail: `Wait ${Math.round((hmMeta.passProb || 0) * 100)}%` };
            }

            return {
                tone,
                title: tipTitle,
                headline,
                takeList,
                avoidList,
                b2EvalTxt,
                timeAction,
                note: defaultNote,
                sig: `${tipTitle}|${tone}|${headline}|${takeList.map(x => `${x.emote}:${x.tag}:${x.urgent ? 1 : 0}`).join(",")}|${avoidList.map(x => `${x.emote}:${x.tag}:${x.urgent ? 1 : 0}`).join(",")}|${b2EvalTxt}|${timeAction ? `${timeAction.label}:${timeAction.detail}` : ""}|${defaultNote}`
            };
        }

        Object.assign(exports, {
            parseClockStrMs,
            readRawClocks,
            getClockTimesMs,
            readBughousePartnerState,
            findBoard2DropThreats,
            findBoard2DropMateThreat,
            computeBughouseFeedAdvice,
            computeBughouseChatAdvice,
            fmtClockMs,
            isValidStandardFen,
            isValidVariantFen
        });
    });

})();
