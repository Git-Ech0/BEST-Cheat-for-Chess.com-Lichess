const { state } = require("../core/state.js");
const { ChessMini } = require("../chess/chess-mini.js");
const { isAttackedBy, fenToBoard64, stripFenPocket } = require("../chess/board-fen.js");
const { revokeEngineBlobUrls } = require("./engine-core.js");
const { ensureOrtCjsBundle } = require("./maia3.js");

const HIVEMIND_MODEL_URL = "https://huggingface.co/aminwoo/bughouse-twin-s-clock/resolve/main/twin-s-clock.onnx";
const HIVEMIND_CHANNELS_PER_BOARD = 39;
const HIVEMIND_TOTAL_CHANNELS = 78;
const HIVEMIND_MAX_NUM_DROPS = 16.0;
const HIVEMIND_MAX_NO_PROGRESS = 50.0;
const HIVEMIND_POLICY_SIZE = 4672;

// Exact order from aminwoo/hivemind src/hivemind/domain/move2planes.py
const HM_DROPS = "pnrbq";
const HM_QUEEN_DIRS = [
    [0, 1],   // N
    [1, 1],   // NE
    [1, 0],   // E
    [1, -1],  // SE
    [0, -1],  // S
    [-1, -1], // SW
    [-1, 0],  // W
    [-1, 1]   // NW
];
const HM_KNIGHT_DIRS = [
    [1, 2],   // N
    [2, 1],   // NE
    [2, -1],  // E
    [1, -2],  // SE
    [-1, -2], // S
    [-2, -1], // SW
    [-2, 1],  // W
    [-1, 2]   // NW
];
const HM_UNDERPROMO_DIRS = [
    [-1, 1],  // NW
    [0, 1],   // N
    [1, 1]    // NE
];
const HM_PIECE_TYPES = ["p", "n", "b", "r", "q", "k"];
const HM_POCKET_TYPES = ["p", "n", "b", "r", "q"];

function sqNameToIdxA1(sq) {
    if (!sq || sq.length < 2) return -1;
    const f = sq.charCodeAt(0) - 97;
    const r = parseInt(sq[1], 10) - 1;
    if (f < 0 || f > 7 || r < 0 || r > 7) return -1;
    return r * 8 + f;
}

function orientSq(sqA1, flip) {
    return flip ? (sqA1 ^ 56) : sqA1;
}

function parseFenPocketMap(fen) {
    const counts = {
        w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
        b: { p: 0, n: 0, b: 0, r: 0, q: 0 }
    };
    const s = String(fen || "");
    const open = s.indexOf("[");
    if (open < 0) return counts;
    const close = s.indexOf("]", open);
    if (close < 0) return counts;
    const pocket = s.slice(open + 1, close);
    for (const ch of pocket) {
        const low = ch.toLowerCase();
        if (!(low in counts.w)) continue;
        if (ch === ch.toUpperCase()) counts.w[low]++;
        else counts.b[low]++;
    }
    return counts;
}

function parseFenMeta(fen) {
    // Preserve full FEN metadata (turn, castling, ep, halfmove, fullmove); stripFenPocket only returns the board-placement field.
    const rawParts = String(fen || "").trim().split(/\s+/);
    const boardPart = stripFenPocket(rawParts[0] || "").replace(/~/g, "");
    const turn = rawParts[1] === "b" ? "b" : "w";
    const castling = rawParts[2] || "-";
    const epRaw = rawParts[3] && rawParts[3] !== "-" ? rawParts[3].toLowerCase() : "-";
    const halfmove = Math.max(0, parseInt(rawParts[4], 10) || 0);
    const fullmove = Math.max(1, parseInt(rawParts[5], 10) || 1);
    const clean = `${boardPart} ${turn} ${castling} ${epRaw} ${halfmove} ${fullmove}`;
    const epSq = epRaw !== "-" ? sqNameToIdxA1(epRaw) : -1;
    const b64 = fenToBoard64(clean);
    return {
        clean,
        boardPart,
        turn,
        castling,
        epSq,
        halfmove,
        fullmove,
        b64,
        pockets: parseFenPocketMap(fen)
    };
}

function computeClockLeadPlane(leadMs, aheadMoveTimeMs) {
    if (!Number.isFinite(leadMs) || leadMs === 0) return 0;
    const denom = Math.max(100, Number(aheadMoveTimeMs) || 1500);
    const moves = Math.abs(leadMs) / denom;
    const size = Math.min(1.0, Math.log2(1.0 + moves) / 10.0);
    return leadMs > 0 ? size : -size;
}

function computeClockSpeedPlane(teamMoveTimeMs, oppMoveTimeMs) {
    const tm = Math.max(100, Number(teamMoveTimeMs) || 1500);
    const om = Math.max(100, Number(oppMoveTimeMs) || 1500);
    const raw = Math.log2(tm / om) / 5.0;
    return Math.max(-1.0, Math.min(1.0, raw));
}

function fillConstPlane(out, ch, val) {
    if (val === 0) return;
    const off = ch * 64;
    for (let i = 0; i < 64; i++) out[off + i] = val;
}

function encodeSingleBoardPlanes(out, baseCh, meta, firstColor, flip, shared) {
    const secondColor = firstColor === "w" ? "b" : "w";
    let ch = baseCh;

    // 0-11: Piece positions (first color P..K, second color P..K)
    const b64 = meta.b64;
    for (const color of [firstColor, secondColor]) {
        for (let pi = 0; pi < 6; pi++) {
            const target = color === "w" ? HM_PIECE_TYPES[pi].toUpperCase() : HM_PIECE_TYPES[pi];
            if (b64) {
                const off = ch * 64;
                for (let row = 0; row < 8; row++) {
                    const rankA1 = 7 - row;
                    for (let file = 0; file < 8; file++) {
                        if (b64[row * 8 + file] === target) {
                            out[off + orientSq(rankA1 * 8 + file, flip)] = 1.0;
                        }
                    }
                }
            }
            ch++;
        }
    }

    // 12-21: Pocket piece counts (P, N, B, R, Q / 16.0)
    for (const color of [firstColor, secondColor]) {
        const pk = meta.pockets[color];
        for (const pt of HM_POCKET_TYPES) {
            fillConstPlane(out, ch, Math.min(1.0, (pk[pt] || 0) / HIVEMIND_MAX_NUM_DROPS));
            ch++;
        }
    }

    // 22-23: Promoted pieces (first, second) — optional bitsets
    if (Array.isArray(shared.promoted?.[firstColor])) {
        const off = ch * 64;
        for (const sq of shared.promoted[firstColor]) out[off + orientSq(sq, flip)] = 1.0;
    }
    ch++;
    if (Array.isArray(shared.promoted?.[secondColor])) {
        const off = ch * 64;
        for (const sq of shared.promoted[secondColor]) out[off + orientSq(sq, flip)] = 1.0;
    }
    ch++;

    // 24: En passant square
    if (meta.epSq >= 0) {
        out[ch * 64 + orientSq(meta.epSq, flip)] = 1.0;
    }
    ch++;

    // 25: Side to move == firstColor
    fillConstPlane(out, ch, meta.turn === firstColor ? 1.0 : 0.0);
    ch++;

    // 26: Constant 1.0 plane
    fillConstPlane(out, ch, 1.0);
    ch++;

    // 27-30: Castling rights (first OO, first OOO, second OO, second OOO)
    const cast = meta.castling || "";
    const fOO = firstColor === "w" ? "K" : "k";
    const fOOO = firstColor === "w" ? "Q" : "q";
    const sOO = secondColor === "w" ? "K" : "k";
    const sOOO = secondColor === "w" ? "Q" : "q";
    fillConstPlane(out, ch++, cast.includes(fOO) ? 1.0 : 0.0);
    fillConstPlane(out, ch++, cast.includes(fOOO) ? 1.0 : 0.0);
    fillConstPlane(out, ch++, cast.includes(sOO) ? 1.0 : 0.0);
    fillConstPlane(out, ch++, cast.includes(sOOO) ? 1.0 : 0.0);

    // 31: Has time advantage (can sit)
    fillConstPlane(out, ch++, shared.hasTimeAdvantage ? 1.0 : 0.0);

    // 32-33: Last move from / to
    const lm = shared.lastMove;
    if (lm && typeof lm === "string" && lm.length >= 4) {
        const isDrop = lm.includes("@");
        if (!isDrop) {
            const fIdx = sqNameToIdxA1(lm.slice(0, 2).toLowerCase());
            if (fIdx >= 0) out[ch * 64 + orientSq(fIdx, flip)] = 1.0;
        }
        ch++;
        const tIdx = sqNameToIdxA1(lm.slice(2, 4).toLowerCase());
        if (tIdx >= 0) out[ch * 64 + orientSq(tIdx, flip)] = 1.0;
        ch++;
    } else {
        ch += 2;
    }

    // 34: Halfmove clock
    fillConstPlane(out, ch++, Math.min(meta.halfmove, HIVEMIND_MAX_NO_PROGRESS) / HIVEMIND_MAX_NO_PROGRESS);

    // 35-36: Repetition >= 2 and >= 3
    const rep = shared.repetitions || 0;
    fillConstPlane(out, ch++, rep >= 2 ? 1.0 : 0.0);
    fillConstPlane(out, ch++, rep >= 3 ? 1.0 : 0.0);

    // 37-38: Clock lead & speed planes
    fillConstPlane(out, ch++, shared.leadPlane);
    fillConstPlane(out, ch++, shared.speedPlane);
}

/**
 * Encodes both bughouse boards + 4-clock state into exact Float32Array[78 * 64]
 * matching aminwoo/hivemind engine/src/environment/planes.cc bit-for-bit.
 */
function encodeHivemindPlanes(opts = {}) {
    const out = new Float32Array(HIVEMIND_TOTAL_CHANNELS * 64);
    const teamSide = (opts.teamSide === "b" || opts.teamSide === 2) ? "b" : "w";
    const oppSide = teamSide === "w" ? "b" : "w";
    const defaultStart = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR[] w KQkq - 0 1";
    const metaA = parseFenMeta(opts.fenA || defaultStart);
    const metaB = parseFenMeta(opts.fenB || defaultStart);

    const has4 = Number.isFinite(opts.myMs) && Number.isFinite(opts.myOppMs) &&
        Number.isFinite(opts.partnerMs) && Number.isFinite(opts.partnerOppMs);
    let leadMs = 0;
    if (has4) {
        leadMs = Math.min(opts.myMs, opts.partnerMs) - Math.min(opts.myOppMs, opts.partnerOppMs);
    } else if (Number.isFinite(opts.myMs) && Number.isFinite(opts.myOppMs)) {
        leadMs = opts.myMs - opts.myOppMs;
    }
    const teamMoveMs = Number.isFinite(opts.teamMoveMs) && opts.teamMoveMs > 0 ? opts.teamMoveMs : 1500;
    const oppMoveMs = Number.isFinite(opts.oppMoveMs) && opts.oppMoveMs > 0 ? opts.oppMoveMs : 1500;
    const aheadMoveMs = leadMs > 0 ? teamMoveMs : oppMoveMs;
    const sharedBase = {
        hasTimeAdvantage: leadMs > 0,
        leadPlane: computeClockLeadPlane(leadMs, aheadMoveMs),
        speedPlane: computeClockSpeedPlane(teamMoveMs, oppMoveMs)
    };

    // Board 0 (channels 0..38): teamSide moves up (flip when teamSide === "b")
    encodeSingleBoardPlanes(out, 0, metaA, teamSide, teamSide === "b", {
        ...sharedBase,
        lastMove: opts.lastMoveA || null,
        repetitions: opts.repetitionsA || 0,
        promoted: null
    });
    // Board 1 (channels 39..77): opposite color moves up (flip when teamSide === "w")
    encodeSingleBoardPlanes(out, HIVEMIND_CHANNELS_PER_BOARD, metaB, oppSide, teamSide === "w", {
        ...sharedBase,
        lastMove: opts.lastMoveB || null,
        repetitions: opts.repetitionsB || 0,
        promoted: null
    });
    return out;
}

/**
 * Maps a UCI move (or drop like "P@e4", or "pass") to exact Hivemind 4672 policy index
 * matching src/hivemind/domain/move2planes.py bit-for-bit.
 */
function uciToHivemindIdx(uci, teamSide = "w") {
    const raw = String(uci || "").trim();
    if (!raw) return -1;
    if (raw === "pass") return 0;
    const flip = (teamSide === "b" || teamSide === 2);

    if (raw.includes("@")) {
        const dropCh = raw[0].toLowerCase();
        const dIdx = HM_DROPS.indexOf(dropCh);
        if (dIdx < 0) return -1;
        const sq = sqNameToIdxA1(raw.slice(2, 4).toLowerCase());
        if (sq < 0) return -1;
        const oSq = orientSq(sq, flip);
        const r0 = oSq >> 3;
        if (dropCh === "p" && (r0 === 0 || r0 === 7)) return -1;
        return (1 + dIdx) * 64 + oSq;
    }

    if (raw.length < 4) return -1;
    const fromA1 = sqNameToIdxA1(raw.slice(0, 2).toLowerCase());
    const toA1 = sqNameToIdxA1(raw.slice(2, 4).toLowerCase());
    if (fromA1 < 0 || toA1 < 0) return -1;
    const oFrom = orientSq(fromA1, flip);
    const oTo = orientSq(toA1, flip);
    const fc = oFrom & 7, fr = oFrom >> 3;
    const tc = oTo & 7, tr = oTo >> 3;
    const df = tc - fc, dr = tr - fr;
    const promo = raw.length >= 5 ? raw[4].toLowerCase() : "";

    // Knight underpromotion (planes 70..72: NW, N, NE on rank 7 -> 8)
    if (promo === "n") {
        if (fr !== 6) return -1;
        for (let di = 0; di < HM_UNDERPROMO_DIRS.length; di++) {
            if (HM_UNDERPROMO_DIRS[di][0] === df && HM_UNDERPROMO_DIRS[di][1] === dr) {
                return (70 + di) * 64 + oFrom;
            }
        }
        return -1;
    }
    // Hivemind 4672 policy encodes only queen promo (sliding planes) and knight underpromo.
    if (promo && promo !== "q") return -1;

    // Knight moves (planes 62..69)
    for (let ki = 0; ki < HM_KNIGHT_DIRS.length; ki++) {
        if (HM_KNIGHT_DIRS[ki][0] === df && HM_KNIGHT_DIRS[ki][1] === dr) {
            return (62 + ki) * 64 + oFrom;
        }
    }

    // Queen/sliding moves (planes 6..61)
    const steps = Math.max(Math.abs(df), Math.abs(dr));
    if (steps >= 1 && steps <= 7 && (df === 0 || dr === 0 || Math.abs(df) === Math.abs(dr))) {
        const uf = df === 0 ? 0 : (df > 0 ? 1 : -1);
        const ur = dr === 0 ? 0 : (dr > 0 ? 1 : -1);
        for (let di = 0; di < HM_QUEEN_DIRS.length; di++) {
            if (HM_QUEEN_DIRS[di][0] === uf && HM_QUEEN_DIRS[di][1] === ur) {
                const plane = 6 + di * 7 + (steps - 1);
                return plane * 64 + oFrom;
            }
        }
    }
    return -1;
}

/**
 * Generates all legal standard + bughouse pocket drop UCI moves for the side to move.
 */
function generateBughouseLegalMoves(fen) {
    const meta = parseFenMeta(fen);
    if (!meta.b64) return [];
    const out = [];
    const seen = new Set();
    try {
        const cm = new ChessMini(meta.clean);
        const legals = cm.genLegalMoves();
        for (const mv of legals) {
            const uci = `${mv.from}${mv.to}${mv.promotion || ""}`;
            if (!seen.has(uci)) {
                seen.add(uci);
                out.push(uci);
            }
        }
    } catch (_) {
        return out;
    }

    const myColor = meta.turn;
    const isWhite = myColor === "w";
    const pk = meta.pockets[myColor];
    const hasAnyDrop = pk.p > 0 || pk.n > 0 || pk.b > 0 || pk.r > 0 || pk.q > 0;
    if (!hasAnyDrop) return out;

    const myKingIdx = meta.b64.indexOf(isWhite ? "K" : "k");
    const inCheckNow = myKingIdx >= 0 && isAttackedBy(meta.b64, myKingIdx, !isWhite);
    const dropPieces = [];
    for (const pt of ["p", "n", "b", "r", "q"]) {
        if (pk[pt] > 0) dropPieces.push(pt);
    }

    for (let row = 0; row < 8; row++) {
        for (let file = 0; file < 8; file++) {
            const idx = row * 8 + file;
            if (meta.b64[idx] !== ".") continue;
            const sq = String.fromCharCode(97 + file) + (8 - row);
            if (inCheckNow && myKingIdx >= 0) {
                const sim = meta.b64.slice();
                sim[idx] = isWhite ? "N" : "n";
                if (isAttackedBy(sim, myKingIdx, !isWhite)) continue;
            }
            for (const pt of dropPieces) {
                if (pt === "p" && (row === 0 || row === 7)) continue;
                const uci = `${pt.toUpperCase()}@${sq}`;
                if (!seen.has(uci)) {
                    seen.add(uci);
                    out.push(uci);
                }
            }
        }
    }
    return out;
}

/**
 * Decodes raw Hivemind outputs into legal move probabilities (masked softmax) + value/WDL/passProb.
 */
function decodeHivemindResult(rawResult, legalMoves, teamSide = "w") {
    const piA = rawResult?.piA || null;
    if (!piA || piA.length < HIVEMIND_POLICY_SIZE || !Array.isArray(legalMoves) || !legalMoves.length) {
        return null;
    }
    let maxLogit = -Infinity;
    const scored = [];
    for (const uci of legalMoves) {
        const idx = uciToHivemindIdx(uci, teamSide);
        if (idx < 0 || idx >= HIVEMIND_POLICY_SIZE) continue;
        const v = Number(piA[idx]);
        if (!Number.isFinite(v)) continue;
        if (v > maxLogit) maxLogit = v;
        scored.push({ uci, idx, logit: v });
    }
    if (!scored.length) return null;

    // Only slot 0 represents "pass" (sit/wait); slots 1..63 of plane 0 are unused logits.
    const rawPassLogit = Number(piA[0]);
    const passLogit = Number.isFinite(rawPassLogit) ? rawPassLogit : -Infinity;
    const normMax = Number.isFinite(passLogit) && passLogit > maxLogit ? passLogit : maxLogit;

    let sumExp = 0;
    for (const s of scored) {
        s.exp = Math.exp(Math.max(-60, s.logit - normMax));
        sumExp += s.exp;
    }
    const passExp = Number.isFinite(passLogit) ? Math.exp(Math.max(-60, passLogit - normMax)) : 0;
    const totalDenom = Math.max(1e-12, sumExp + passExp);

    const candidates = scored
        .map((s) => ({ uci: s.uci, probability: s.exp / totalDenom, logit: s.logit }))
        .sort((a, b) => b.probability - a.probability);
    const passProb = passExp / totalDenom;

    let value = 0;
    if (Number.isFinite(rawResult?.value)) {
        value = Math.max(-1, Math.min(1, Number(rawResult.value)));
    }
    let wdl = null;
    if (rawResult?.wdl && rawResult.wdl.length >= 3) {
        const w0 = Number(rawResult.wdl[0]), d0 = Number(rawResult.wdl[1]), l0 = Number(rawResult.wdl[2]);
        if (Number.isFinite(w0) && Number.isFinite(d0) && Number.isFinite(l0)) {
            const mx = Math.max(w0, d0, l0);
            const ew = Math.exp(w0 - mx), ed = Math.exp(d0 - mx), el = Math.exp(l0 - mx);
            const sm = ew + ed + el || 1;
            wdl = { win: ew / sm, draw: ed / sm, loss: el / sm };
        }
    }
    const movesLeft = Number.isFinite(rawResult?.movesLeft) ? Math.max(0, Number(rawResult.movesLeft)) : null;

    return {
        bestMove: candidates[0].uci,
        passProb,
        value,
        wdl,
        movesLeft,
        candidates: candidates.slice(0, 12)
    };
}

/**
 * Lightweight 1-ply tactical & teammate safety guard over raw Hivemind 1-node policy output:
 * catches immediate mates-in-1, avoids hanging heavy pieces / enemy drop-mate feeds,
 * and boosts partner mate-feeds when trusted. Also applies optional temperature sampling.
 */
function applyHivemindTacticalGuard(decoded, fen, partner = null, opts = {}) {
    if (!decoded || !Array.isArray(decoded.candidates) || !decoded.candidates.length) return decoded;
    const enabled = opts.enabled !== false;
    const temp = Math.max(0, Math.min(1.0, Number(opts.temp) || 0));
    const rand = typeof opts.randFn === "function" ? opts.randFn : Math.random;
    const cands = decoded.candidates.slice(0, 12);
    if (!enabled) {
        if (temp <= 0.02 || cands.length < 2) return decoded;
        const weights = cands.slice(0, 5).map((c) => Math.pow(Math.max(1e-6, c.probability || 0), 1 / Math.max(0.15, temp)));
        const wSum = weights.reduce((a, b) => a + b, 0) || 1;
        let r = rand() * wSum;
        for (let i = 0; i < weights.length; i++) {
            r -= weights[i];
            if (r <= 0) return { ...decoded, bestMove: cands[i].uci, guardNote: "" };
        }
        return decoded;
    }

    const meta = parseFenMeta(fen);
    const b64 = meta.b64;
    if (!b64) return decoded;
    const side = meta.turn;
    const isW = side === "w";
    const oppColor = isW ? "b" : "w";
    const oppPk = meta.pockets[oppColor];
    const oppHandCnt = (oppPk.p || 0) + (oppPk.n || 0) + (oppPk.b || 0) + (oppPk.r || 0) + (oppPk.q || 0);
    const vals = { p: 1, n: 3.5, b: 3, r: 5, q: 9, k: 0 };
    const pTrustRaw = partner && Number.isFinite(partner.partnerTrust) ? partner.partnerTrust : 1.0;
    const trust = Math.max(0, Math.min(1, pTrustRaw));
    const pMate = partner?.partnerDropMate || null;
    const eMate = partner?.enemyDropMate || null;
    const pTh = partner?.partnerThreats || null;
    const eTh = partner?.enemyThreats || null;
    const pLow = Boolean(partner && Number.isFinite(partner.partnerMs) && partner.partnerMs <= 15000 && (partner.partnerOppMs === null || partner.partnerMs < partner.partnerOppMs - 2000));
    const pNeedFeed = Boolean(partner && (partner.partnerDanger || pLow || (Number.isFinite(partner.partnerNetMat) && partner.partnerNetMat <= -3)));
    const pAvoidGive = Boolean(partner && (eMate || partner.partnerDanger || partner.partnerOppHandQ > 0));

    const inspectCand = (uci) => {
        const isDrop = uci.includes("@");
        const toSq = uci.slice(2, 4);
        if (!/^[a-h][1-8]$/.test(toSq)) return null;
        const tf = toSq.charCodeAt(0) - 97;
        const tRow = 8 - parseInt(toSq[1], 10);
        const toIdx = (tRow << 3) + tf;
        const nb = b64.slice();
        let movedLow = "", capLow = "", isCapture = false;
        if (isDrop) {
            movedLow = uci[0].toLowerCase();
            if (!(movedLow in vals)) return null;
            nb[toIdx] = isW ? movedLow.toUpperCase() : movedLow;
        } else {
            const ff = uci.charCodeAt(0) - 97;
            const fRow = 8 - parseInt(uci[1], 10);
            const fromIdx = (fRow << 3) + ff;
            if (fromIdx < 0 || fromIdx >= 64) return null;
            const rawP = b64[fromIdx];
            if (rawP === ".") return null;
            movedLow = rawP.toLowerCase();
            const capCh = b64[toIdx];
            if (capCh !== ".") { isCapture = true; capLow = capCh.toLowerCase(); }
            else if (movedLow === "p" && ff !== tf) {
                isCapture = true;
                capLow = "p";
                nb[(fRow << 3) + tf] = "."; // Clear en passant captured pawn
            }
            nb[toIdx] = uci.length > 4 ? (isW ? uci[4].toUpperCase() : uci[4].toLowerCase()) : rawP;
            nb[fromIdx] = ".";
        }
        const effPiece = (!isDrop && uci.length > 4) ? uci[4].toLowerCase() : movedLow;
        const ek = nb.indexOf(isW ? "k" : "K");
        const givesCheck = ek >= 0 && isAttackedBy(nb, ek, isW);
        let isMate1 = false;
        if (givesCheck && ek >= 0) {
            const kR = ek >> 3, kF = ek & 7;
            const isBlockableSlider = (effPiece === "b" || effPiece === "r" || effPiece === "q") &&
                Math.max(Math.abs(tRow - kR), Math.abs(tf - kF)) >= 2;
            if (!(isBlockableSlider && oppHandCnt > 0)) {
                try {
                    const cm = new ChessMini();
                    cm.b = nb;
                    cm.turn = oppColor;
                    cm.castling = "-";
                    cm.ep = -1;
                    if (cm.genLegalMoves().length === 0) isMate1 = true;
                } catch (_) {}
            }
        }
        const attackedByOpp = isAttackedBy(nb, toIdx, !isW);
        const defendedByUs = isAttackedBy(nb, toIdx, isW);
        const movedVal = vals[movedLow] || 0;
        const capVal = capLow ? (vals[capLow] || 0) : 0;
        const riskyHang = attackedByOpp && (!defendedByUs || capVal + 0.5 < movedVal || movedVal >= 9);
        const feedsPartnerMate = Boolean(isCapture && pMate && capLow === pMate.piece && partner?.partnerTurn === "partner" && trust >= 0.45);
        const allowsEnemyMate = Boolean(eMate && attackedByOpp && movedLow === eMate.piece && (riskyHang || movedVal >= 3));
        return { uci, movedLow, capLow, isCapture, movedVal, capVal, givesCheck, isMate1, attackedByOpp, defendedByUs, riskyHang, feedsPartnerMate, allowsEnemyMate };
    };

    const evaluated = [];
    for (let i = 0; i < cands.length; i++) {
        const c = cands[i];
        const info = inspectCand(c.uci);
        if (!info) continue;
        if (info.isMate1) {
            return {
                ...decoded,
                bestMove: c.uci,
                guardNote: "Mate in 1!",
                candidates: [c, ...cands.filter((x) => x !== c)]
            };
        }
        let score = Math.log(Math.max(1e-6, c.probability || 0));
        let reason = "";
        if (info.allowsEnemyMate) {
            score -= 4.5;
        }
        if (info.riskyHang && info.movedVal >= 5 && !info.feedsPartnerMate) {
            score -= 2.6;
        } else if (info.riskyHang && info.movedVal >= 3 && !info.feedsPartnerMate) {
            score -= 1.3;
        }
        if (pAvoidGive && info.riskyHang && info.movedVal >= 3 && !info.feedsPartnerMate) {
            score -= 0.9 * trust;
        }
        if (info.feedsPartnerMate) {
            score += 3.0 * trust;
            reason = `Fed ${info.capLow.toUpperCase()} for mate!`;
        }
        if (pNeedFeed && info.capVal >= 3) {
            score += (info.capVal >= 9 ? 1.8 : 0.9) * trust;
            if (!reason) reason = `Fed ${info.capLow.toUpperCase()} to partner`;
        }
        if (pTh && info.capLow && pTh[info.capLow]?.checkSq && !pMate) {
            score += 0.6 * trust;
            if (!reason) reason = `Fed ${info.capLow.toUpperCase()} check`;
        }
        if (eTh && info.riskyHang && info.movedLow && eTh[info.movedLow]?.checkSq && !eMate) {
            score -= 0.8 * trust;
        }
        if (info.givesCheck && !info.riskyHang) {
            score += 0.35;
        }
        evaluated.push({ c, info, score, reason, isTop: i === 0 });
    }
    if (!evaluated.length) return decoded;
    const topEv = evaluated.find((x) => x.isTop) || evaluated[0];
    evaluated.sort((a, b) => b.score - a.score);
    let pick = evaluated[0];
    // Don't swap off the top policy move for a tiny low-prob alternative unless top blunders or pick feeds a mate.
    if (pick !== topEv && pick.c.probability < 0.008 && !topEv.info.allowsEnemyMate && !(topEv.info.riskyHang && topEv.info.movedVal >= 5) && !pick.info.feedsPartnerMate) {
        pick = topEv;
    }
    if (temp > 0.02 && evaluated.length >= 2 && !pick.info.feedsPartnerMate && !topEv.info.allowsEnemyMate) {
        const topSet = evaluated.slice(0, 4);
        const mx = Math.max(...topSet.map((x) => x.score));
        const weights = topSet.map((x) => Math.exp((x.score - mx) / Math.max(0.18, temp)));
        const wSum = weights.reduce((a, b) => a + b, 0) || 1;
        let r = rand() * wSum;
        for (let i = 0; i < topSet.length; i++) {
            r -= weights[i];
            if (r <= 0) { pick = topSet[i]; break; }
        }
    }
    let guardNote = "";
    if (pick !== topEv) {
        guardNote = pick.reason || (topEv.info.allowsEnemyMate ? `Dodged ${eMate.piece}-mate` : (topEv.info.riskyHang ? `Saved ${topEv.info.movedLow.toUpperCase()}` : "Tactical guard"));
    }
    return {
        ...decoded,
        bestMove: pick.c.uci,
        guardNote,
        candidates: [pick.c, ...cands.filter((x) => x !== pick.c)]
    };
}

/**
 * Spawns a lightweight ONNX Runtime Blob Worker for Hivemind twin-s-clock.onnx,
 * reusing the existing cached onnxruntime-web@1.22.0 runtime bundle from maia3.js.
 */
function spawnHivemindWorker(bundle, model, db) {
    revokeEngineBlobUrls();
    const blobUrls = [];
    const ortBundle = ensureOrtCjsBundle(bundle, db);
    const rawWasm = ArrayBuffer.isView(ortBundle.ortWasm)
        ? new Uint8Array(ortBundle.ortWasm.buffer, ortBundle.ortWasm.byteOffset, ortBundle.ortWasm.byteLength)
        : new Uint8Array(ortBundle.ortWasm || 0);
    const ortEntryUrl = ortBundle.ortEntryUrl;
    const ortEntryCjs = ortBundle.cjsModules?.[ortEntryUrl] || "";

    const workerCode = `
function _fmtHmErr(e) {
    if (!e) return "Unknown Hivemind worker error";
    var inner = e.error || e.reason || null;
    if (inner) {
        if (typeof inner === "string") return inner;
        if (inner.message) return (inner.name ? inner.name + ": " : "") + inner.message;
        try { return String(inner); } catch (_) { return "Worker error"; }
    }
    return e.message || String(e);
}
self.addEventListener("error", function(err) {
    self.postMessage({ type: "error", message: _fmtHmErr(err) });
});
self.addEventListener("unhandledrejection", function(ev) {
    self.postMessage({ type: "error", message: "Unhandled Rejection: " + _fmtHmErr(ev) });
});
try {
    var _noopCache = {
        match: async () => undefined,
        matchAll: async () => [],
        put: async () => {},
        add: async () => {},
        addAll: async () => {},
        delete: async () => false,
        keys: async () => []
    };
    Object.defineProperty(self, "caches", {
        value: {
            open: async () => _noopCache,
            match: async () => undefined,
            has: async () => false,
            delete: async () => false,
            keys: async () => []
        },
        configurable: true
    });
} catch (_) {}

function _f32ToF16(val) {
    var f32 = new Float32Array(1);
    var u32 = new Uint32Array(f32.buffer);
    f32[0] = val;
    var x = u32[0];
    var bits = (x >> 16) & 0x8000;
    var m = (x >> 12) & 0x07ff;
    var e = (x >> 23) & 0xff;
    if (e < 103) return bits;
    if (e > 142) {
        bits |= 0x7c00;
        bits |= ((e == 255) ? 0 : 1) && (x & 0x007fffff);
        return bits;
    }
    if (e < 113) {
        m |= 0x0800;
        bits |= (m >> (114 - e)) + ((m >> (113 - e)) & 1);
        return bits;
    }
    bits |= ((e - 112) << 10) | (m >> 1);
    bits += m & 1;
    return bits;
}
function _f16ToF32(h) {
    var s = (h & 0x8000) >> 15;
    var e = (h & 0x7c00) >> 10;
    var f = h & 0x03ff;
    if (e === 0) return (s ? -1 : 1) * Math.pow(2, -14) * (f / 1024);
    if (e === 31) return f ? NaN : ((s ? -1 : 1) * Infinity);
    return (s ? -1 : 1) * Math.pow(2, e - 15) * (1 + f / 1024);
}
function _toF32Array(tensor) {
    if (!tensor || !tensor.data) return null;
    if (tensor.type === "float16" && tensor.data instanceof Uint16Array) {
        var u16 = tensor.data;
        var out = new Float32Array(u16.length);
        for (var i = 0; i < u16.length; i++) out[i] = _f16ToF32(u16[i]);
        return out;
    }
    return tensor.data instanceof Float32Array ? tensor.data : Float32Array.from(tensor.data);
}

const _gmPending = new Map();
let _gmSeq = 0;
let _ortWasmBytes = null;
const _origFetch = typeof self.fetch === "function" ? self.fetch.bind(self) : null;
self.fetch = function(input, init) {
    const url = (typeof input === "string") ? input : (input && input.url ? input.url : String(input));
    if ((url === "__ort_wasm_bin__" || (url.includes("ort-wasm") && url.endsWith(".wasm"))) && _ortWasmBytes && _ortWasmBytes.byteLength > 0) {
        return Promise.resolve(new Response(_ortWasmBytes, {
            status: 200,
            headers: { "Content-Type": "application/wasm", "Content-Length": String(_ortWasmBytes.byteLength) }
        }));
    }
    if (url.startsWith("blob:") || url.startsWith("data:")) {
        if (_origFetch) return _origFetch(input, init);
    }
    return new Promise((resolve, reject) => {
        const id = ++_gmSeq;
        _gmPending.set(id, { resolve, reject, url });
        self.postMessage({ type: "gm_fetch", id, url });
    });
};

const __noopDynImport = () => Promise.reject(new Error("Dynamic import unsupported"));
const __mods = Object.create(null);
const __modPromises = Object.create(null);
const __modFactories = Object.create(null);
async function __req(id, stack) {
    if (__mods[id]) {
        if (__modPromises[id] && (!stack || !stack.has(id))) await __modPromises[id];
        return __mods[id];
    }
    const fn = __modFactories[id];
    if (!fn) throw new Error("Missing ORT module: " + id);
    const exp = { __esModule: true };
    __mods[id] = exp;
    const nextStack = new Set(stack);
    nextStack.add(id);
    const reqScoped = (dep) => __req(dep, nextStack);
    const reqDefScoped = async (dep) => { const m = await __req(dep, nextStack); return (m && "default" in m) ? m.default : m; };
    const p = (async () => { await fn(reqScoped, reqDefScoped, exp, __ortDynImport); })();
    __modPromises[id] = p;
    await p;
    return exp;
}
const __ortDynImport = async (u) => {
    const s = String(u || "");
    if (!s || s === "__ort_wasm_mjs__" || s.includes("ort-wasm")) return await __req("__ort_wasm_mjs__");
    throw new Error("Unexpected dynamic import in Hivemind ORT worker: " + s);
};
__modFactories["__ort_wasm_mjs__"] = async function(__req, __reqDef, __exp, __dyn) {
"use strict";
${ortBundle.cjsOrtMjs}
};
__modFactories[${JSON.stringify(ortEntryUrl)}] = async function(__req, __reqDef, __exp, __dyn) {
"use strict";
${ortEntryCjs}
};

let ort = null, _session = null, _inputName = "data", _inputType = "float32";
const _lockedWasmPaths = { mjs: "__ort_wasm_mjs__", wasm: "__ort_wasm_bin__" };
self.onmessage = async (ev) => {
    const d = ev.data;
    if (!d || typeof d !== "object") return;
    if (d.type === "gm_fetch_res") {
        const p = _gmPending.get(d.id);
        if (!p) return;
        _gmPending.delete(d.id);
        if (!d.ok) {
            p.reject(new Error(d.error || ("HTTP " + (d.status || 0))));
            return;
        }
        p.resolve(new Response(d.buffer, { status: d.status || 200, headers: { "Content-Type": "application/octet-stream" } }));
        return;
    }
    if (d.type === "hm_init") {
        try {
            if (d.ortWasm) _ortWasmBytes = new Uint8Array(d.ortWasm);
            self.postMessage({ type: "phase", stage: "booting", pct: 35, phase: "Booting Hivemind Runtime", detail: "Loading ONNX Runtime..." });
            ort = await __req(${JSON.stringify(ortEntryUrl)});
            try {
                ort.env.wasm.numThreads = 1;
                ort.env.wasm.proxy = false;
                ort.env.wasm.wasmPaths = _lockedWasmPaths;
                if (_ortWasmBytes && _ortWasmBytes.byteLength > 0) ort.env.wasm.wasmBinary = _ortWasmBytes;
            } catch (_) {}
            self.postMessage({ type: "phase", stage: "downloading", pct: 45, phase: "Loading Hivemind Model", detail: "Fetching twin-s-clock.onnx..." });
            const resp = await self.fetch(d.onnxUrl);
            if (!resp.ok) throw new Error("Failed to download twin-s-clock.onnx (HTTP " + resp.status + ")");
            const onnxBytes = new Uint8Array(await resp.arrayBuffer());
            if (onnxBytes.byteLength < 100000) throw new Error("Invalid twin-s-clock.onnx size: " + onnxBytes.byteLength);
            self.postMessage({ type: "phase", stage: "compiling", pct: 95, phase: "Compiling Hivemind ONNX", detail: "Building inference session..." });
            _session = await ort.InferenceSession.create(onnxBytes, {
                executionProviders: ["wasm"],
                graphOptimizationLevel: "all",
                intraOpNumThreads: 1
            });
            _inputName = (_session.inputNames && _session.inputNames[0]) || "data";
            try {
                const md = _session.inputMetadata;
                const meta = Array.isArray(md)
                    ? (md.find((m) => m && m.name === _inputName) || md[0])
                    : (md && md[_inputName]);
                if (meta && meta.type) _inputType = String(meta.type);
            } catch (_) {}
            self.postMessage({ type: "ready" });
        } catch (err) {
            self.postMessage({ type: "error", message: _fmtHmErr(err) });
        }
        return;
    }
    if (d.type === "hm_predict") {
        try {
            if (!_session || !ort) throw new Error("Hivemind not initialized");
            const planesF32 = d.planes instanceof Float32Array ? d.planes : new Float32Array(d.planes);
            const runWithType = async (dtype) => {
                let inputTensor;
                if (dtype === "float16") {
                    const f16 = new Uint16Array(planesF32.length);
                    for (let i = 0; i < planesF32.length; i++) f16[i] = _f32ToF16(planesF32[i]);
                    inputTensor = new ort.Tensor("float16", f16, [1, 78, 8, 8]);
                } else {
                    inputTensor = new ort.Tensor("float32", planesF32, [1, 78, 8, 8]);
                }
                const feeds = {};
                feeds[_inputName] = inputTensor;
                return await _session.run(feeds);
            };
            let out;
            try {
                out = await runWithType(_inputType);
            } catch (runErr) {
                const em = String(runErr?.message || runErr || "");
                if (/float16|tensor\(float\)|input data type/i.test(em)) {
                    const altType = _inputType === "float16" ? "float32" : "float16";
                    out = await runWithType(altType);
                    _inputType = altType;
                } else {
                    throw runErr;
                }
            }
            const piAT = out.pi_a || (out[_session.outputNames?.[1]]);
            const piBT = out.pi_b || (out[_session.outputNames?.[2]]);
            const valT = out.value || (out[_session.outputNames?.[0]]);
            const wdlT = out.wdl_out || null;
            const mlT = out.moves_left || null;
            const piA = _toF32Array(piAT);
            const piB = _toF32Array(piBT);
            const valArr = _toF32Array(valT);
            const wdlArr = _toF32Array(wdlT);
            const mlArr = _toF32Array(mlT);
            const result = {
                piA: piA ? Array.from(piA) : null,
                piB: piB ? Array.from(piB) : null,
                value: valArr ? valArr[0] : 0,
                wdl: wdlArr ? Array.from(wdlArr) : null,
                movesLeft: mlArr ? mlArr[0] : null
            };
            self.postMessage({ type: "hm_result", reqId: d.reqId, result });
        } catch (err) {
            self.postMessage({ type: "error", reqId: d.reqId, message: _fmtHmErr(err) });
        }
    }
};
`;
    const workerBlobUrl = URL.createObjectURL(new Blob([workerCode], { type: "application/javascript" }));
    blobUrls.push(workerBlobUrl);
    state._engineBlobUrls = blobUrls;
    const w = new Worker(workerBlobUrl);
    w._maiaModel = model;
    w._maiaDb = db;
    w._ortWasmBytes = rawWasm;
    return w;
}

Object.assign(exports, {
    HIVEMIND_MODEL_URL,
    HIVEMIND_CHANNELS_PER_BOARD,
    HIVEMIND_TOTAL_CHANNELS,
    HIVEMIND_POLICY_SIZE,
    encodeHivemindPlanes,
    uciToHivemindIdx,
    generateBughouseLegalMoves,
    decodeHivemindResult,
    applyHivemindTacticalGuard,
    spawnHivemindWorker
});