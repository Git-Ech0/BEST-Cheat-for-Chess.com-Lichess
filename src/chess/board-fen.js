const { state } = require("../core/state.js");
const { isWcSite, isCgSite, unwrapBoardEl, getActiveGame, getCcPrimaryBoardEl, isCcPartnerBoardEl, detectActiveVariant } = require("../core/config.js");
const readCcBughousePocket = (...args) => require("./cc-variants-adapter.js").readCcBughousePocket(...args);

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
