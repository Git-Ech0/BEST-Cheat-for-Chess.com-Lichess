const { RT } = require("../core/runtime.js");
const { getNormalizedPath, isVisibleDomEl, normalizeVariantKey } = require("../core/config.js");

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
    const { isCcFogBoard, readCcFogObservation } = require("./cc-fog-observer.js");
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