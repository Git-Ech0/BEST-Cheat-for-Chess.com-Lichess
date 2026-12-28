const { state } = require("../core/state.js");
const { isCgSite, isBoardFlipped, detectActiveVariant } = require("../core/config.js");
const { _wsState } = require("../hooks/ws-capture.js");
const { isAttackedBy, fenToBoard64 } = require("../chess/board-fen.js");
const { _cgCache, getCgInitData } = require("../chess/chessground-adapter.js");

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
    const { ChessMini } = require("../chess/chess-mini.js");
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
    const { t } = require("../i18n/index.js");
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
    const mkItem = (piece, tag, urgent = false) => ({
        piece,
        name: meta[piece].name,
        icon: meta[piece].icon,
        tag,
        urgent
    });
    const finish = (tone, headline, takeList, avoidList, note = defaultNote) => ({
        tone,
        title: tipTitle,
        headline,
        takeList,
        avoidList,
        b2EvalTxt,
        note,
        sig: `${tipTitle}|${tone}|${headline}|${takeList.map(x => `${x.piece}:${x.tag}:${x.urgent ? 1 : 0}`).join(",")}|${avoidList.map(x => `${x.piece}:${x.tag}:${x.urgent ? 1 : 0}`).join(",")}|${b2EvalTxt}|${note}`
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
        if (!cur || (urgent && !cur.urgent)) avoidMap.set(p, mkItem(p, tag, urgent));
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

Object.assign(exports, {
    parseClockStrMs,
    readRawClocks,
    getClockTimesMs,
    readBughousePartnerState,
    findBoard2DropThreats,
    findBoard2DropMateThreat,
    computeBughouseFeedAdvice,
    fmtClockMs,
    isValidStandardFen,
    isValidVariantFen
});
