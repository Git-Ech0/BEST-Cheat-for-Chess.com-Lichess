const { state, settings } = require("../core/state.js");
const { isPuzzlePage, isFairyVariantContext, getActiveGame } = require("../core/config.js");
const { isAttackedBy } = require("./board-fen.js");
const { ChessMini } = require("./chess-mini.js");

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

    const { saveSetting } = require("../core/storage.js");
    const next = { ...(settings.checkmateTypes || {}), [hit.id]: false };
    saveSetting("checkmateTypes", next);
    if (typeof state._updateCheckmateTypeBtn === "function") state._updateCheckmateTypeBtn();
    if (typeof state._renderCheckmateTypeModal === "function" && state.ui?.checkmateTypeModalOv?.style?.display === "flex") {
        state._renderCheckmateTypeModal();
    }
    try {
        const formatLiveResult = require("../analysis/dispatch.js").formatLiveResult;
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