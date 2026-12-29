// ============================================================================
// BEST Cheat for Chess.com & Lichess v19.5.4 — 04-chess.js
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
        const { isCgSite, unwrapBoardEl, getActiveGame, getCcPrimaryBoardEl, isCcPartnerBoardEl, detectActiveVariant } = require("core/config.js");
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
            if (typeof document === "undefined" || isCgSite()) return null;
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
            if ((!fen || typeof fen !== "string") && !game?._isCcVarProxy && !isCgSite()) {
                fen = readCcDomBoardFEN(game);
            }
            if (!fen || typeof fen !== "string") return null;
            if (!game?._isCcVarProxy && !isCgSite()) {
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

    // --- module: analysis/clocks.js ---
    __BC.define("analysis/clocks.js", function (module, exports, require) {
        const { state } = require("core/state.js");
        const { isCgSite, isBoardFlipped, detectActiveVariant } = require("core/config.js");
        const { _wsState } = require("hooks/ws-capture.js");
        const { isAttackedBy, fenToBoard64 } = require("chess/board-fen.js");
        const { _cgCache, getCgInitData } = require("chess/chessground-adapter.js");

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
                if (wMs === null || bMs === null) {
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
                            const playingBlack = (state.playingAs === 2) || isBoardFlipped(state.board);
                            wMs = playingBlack ? top.ms : bot.ms;
                            bMs = playingBlack ? bot.ms : top.ms;
                        }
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
