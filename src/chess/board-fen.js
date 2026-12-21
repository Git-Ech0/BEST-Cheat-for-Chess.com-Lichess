const { state } = require("../core/state.js");
const { unwrapBoardEl, getActiveGame } = require("../core/config.js");

// --- BOARD FEN LOGIC ---
function getRawBoardFEN() {
    const game = getActiveGame();
    if (!game) return null;
    try {
        if (typeof game.getFEN === "function") return game.getFEN();
        if (typeof game.fen === "string") return game.fen;
        if (game.getPosition) return game.getPosition();
    } catch (e) {}
    return null;
}

function sanitizeFEN(rawFEN) {
    if (!rawFEN || typeof rawFEN !== "string") return "";
    let parts = rawFEN.trim().split(/\s+/);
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


function isAttackedBy(b64, sqIdx, attackerIsWhite) {
    if (!b64 || sqIdx < 0 || sqIdx > 63) return false;
    const r = Math.floor(sqIdx / 8), f = sqIdx % 8;
    const isAtk = (ch) => ch !== "." && (attackerIsWhite ? ch === ch.toUpperCase() : ch === ch.toLowerCase());
    const at = (rr, ff) => (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) ? b64[rr * 8 + ff] : ".";

    // Pawns
    const pr = attackerIsWhite ? r + 1 : r - 1;
    const pCh = attackerIsWhite ? "P" : "p";
    if (at(pr, f - 1) === pCh || at(pr, f + 1) === pCh) return true;

    // Knights
    const nCh = attackerIsWhite ? "N" : "n";
    for (const [dr, df] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
        if (at(r + dr, f + df) === nCh) return true;
    }
    // King
    const kCh = attackerIsWhite ? "K" : "k";
    for (let dr = -1; dr <= 1; dr++) for (let df = -1; df <= 1; df++) {
        if ((dr || df) && at(r + dr, f + df) === kCh) return true;
    }
    // Orthogonal (R / Q)
    for (const [dr, df] of [[-1,0],[1,0],[0,-1],[0,1]]) {
        let rr = r + dr, ff = f + df;
        while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
            const c = b64[rr * 8 + ff];
            if (c !== ".") {
                if (isAtk(c) && (c.toLowerCase() === "r" || c.toLowerCase() === "q")) return true;
                break;
            }
            rr += dr; ff += df;
        }
    }
    // Diagonal (B / Q)
    for (const [dr, df] of [[-1,-1],[-1,1],[1,-1],[1,1]]) {
        let rr = r + dr, ff = f + df;
        while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
            const c = b64[rr * 8 + ff];
            if (c !== ".") {
                if (isAtk(c) && (c.toLowerCase() === "b" || c.toLowerCase() === "q")) return true;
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
    const boardPart = String(fen).split(" ")[0];
    if (!boardPart) return null;
    const hit = _fen64Cache.get(boardPart);
    if (hit) return hit.slice();
    const rows = boardPart.split("/");
    if (rows.length !== 8) return null;
    const out = [];
    for (const r of rows) {
        for (const ch of r) {
            if (ch >= "1" && ch <= "8") {
                for (let k = 0; k < parseInt(ch, 10); k++) out.push(".");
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
    getRawBoardFEN,
    sanitizeFEN,
    isAttackedBy,
    _fen64Cache,
    fenToBoard64,
    detectMoveBetweenFens
});
