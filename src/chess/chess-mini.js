const { isAttackedBy } = require("./board-fen.js");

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
