const { getCcVarBoardEl, parseTranslatePx, getCcVarClockState, isCcVarBoardFlipped, isCcVarGameOver } = require("./cc-variants-adapter.js");
const { parseClockStrMs } = require("../analysis/clocks.js");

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