const { getEngineById } = require("../engines/registry.js");
const { state, settings } = require("../core/state.js");
const { hexToRgb } = require("../core/colors.js");
const { isWcSite, isCgSite, isPuzzlePage, isSilentOn, getMainBoardEl, isCcPartnerBoardEl, getActiveGame, isBoardFlipped, positionSquareEl, isFairyVariantContext } = require("../core/config.js");
const { isOverlayHidden } = require("../features/cosmetics-streamer.js");
const getActiveBoardEl = (...args) => require("../automation/hover-premove.js").getActiveBoardEl(...args);

// --- 3RD-PARTY STOCKFISH 19 LITE MOVE GRADING ENGINE & BADGE ---
const PROMO_CLS_RES = { q: /\b[wb]q\b/, r: /\b[wb]r\b/, b: /\b[wb]b\b/, n: /\b[wb]n\b/ };
const getTargetGradeDepth = () => Math.min(20, Math.max(10, parseInt(settings.gradeDepth, 10) || 15));
const GRADE_META = {
    genius:         { code: "genius",         label: "Genius",          symbol: "!!!", color: "#00d8ff" },
    brilliant:      { code: "brilliant",      label: "Brilliant",       symbol: "!!",  color: "#26c2a3" },
    checkmate:      { code: "checkmate",      label: "Checkmate",       symbol: "#",   color: "#16a34a" },
    onlyMove:       { code: "onlyMove",       label: "Only Move",       symbol: "□",   color: "#0ea5e9" },
    great:          { code: "great",          label: "Great",           symbol: "!",   color: "#749bbf" },
    novelty:        { code: "novelty",        label: "Novelty",         symbol: "N",   color: "#06b6d4" },
    theoryPlus:     { code: "theoryPlus",     label: "Theory+",         symbol: "📖+", color: "#c29b61" },
    book:           { code: "book",           label: "Book",            symbol: "📖",  color: "#a88865" },
    best:           { code: "best",           label: "Best",            symbol: "★",   color: "#81b64c" },
    lucky:          { code: "lucky",          label: "Lucky",           symbol: "🍀",  color: "#10b981" },
    excellent:      { code: "excellent",      label: "Excellent",       symbol: "👍",  color: "#96bc4b" },
    interesting:    { code: "interesting",    label: "Interesting",     symbol: "!?",  color: "#a855f7" },
    good:           { code: "good",           label: "Good",            symbol: "✓",   color: "#95b776" },
    dubious:        { code: "dubious",        label: "Dubious",         symbol: "?!",  color: "#eab308" },
    inaccuracy:     { code: "inaccuracy",     label: "Inaccuracy",      symbol: "?!",  color: "#f7c631" },
    miss:           { code: "miss",           label: "Miss",            symbol: "✕",   color: "#ff7769" },
    missPlus:       { code: "missPlus",       label: "How?!",           symbol: "‽",   color: "#f43f5e" },
    mistake:        { code: "mistake",        label: "Mistake",         symbol: "?",   color: "#e6912c" },
    mouseSlip:      { code: "mouseSlip",      label: "Mouse Slip",      symbol: "🖱",  color: "#fb923c" },
    stalemateThrow: { code: "stalemateThrow", label: "Stalemate Throw", symbol: "½?",  color: "#f97316" },
    botez:          { code: "botez",          label: "Botez Gambit",    symbol: "♛?",  color: "#e11d48" },
    blunder:        { code: "blunder",        label: "Blunder",         symbol: "??",  color: "#ca3431" },
    superBlunder:   { code: "superBlunder",   label: "Super Blunder",   symbol: "??!", color: "#991b1b" },
    megaBlunder:    { code: "megaBlunder",    label: "Mega Blunder",    symbol: "💀",  color: "#7f1d1d" },
    resign:         { code: "resign",         label: "Resign",          symbol: "🏳",  color: "#6b7280" }
};

const CUSTOM_GRADE_DEFS = [
    { code: "genius",         group: "Tactical & Skill",  desc: "Top-line sound sacrifice with huge eval gap or major sac (above Brilliant)." },
    { code: "checkmate",      group: "Tactical & Skill",  desc: "Move directly delivers checkmate (#) on the board." },
    { code: "onlyMove",       group: "Tactical & Skill",  desc: "Forced single move or sole survival move avoiding a losing position." },
    { code: "novelty",        group: "Tactical & Skill",  desc: "Strong first-out-of-book theoretical novelty in the opening." },
    { code: "theoryPlus",     group: "Tactical & Skill",  desc: "Deep opening theory (ply 12+) or strong theoretical novelty out of book." },
    { code: "interesting",    group: "Community & Style", desc: "Sharp, provocative, or double-edged idea (!?) creating complications." },
    { code: "lucky",          group: "Community & Style", desc: "Risky/accidental move that works, or miracle save after opponent blunder." },
    { code: "dubious",        group: "Community & Style", desc: "Overextended or borderline weakening move (?!) just shy of Inaccuracy." },
    { code: "missPlus",       group: "Meme & Blunders",   desc: "How?! — Missed a forced mate or free huge blunder from opponent." },
    { code: "mouseSlip",      group: "Meme & Blunders",   desc: "Accidental adjacent-square slip or botched castling move." },
    { code: "stalemateThrow", group: "Meme & Blunders",   desc: "Delivered stalemate or threw away an overwhelmingly winning position into a draw." },
    { code: "botez",          group: "Meme & Blunders",   desc: "Hung your own Queen for free or for inadequate compensation." },
    { code: "superBlunder",   group: "Meme & Blunders",   desc: "Catastrophic throw (35%+ win loss, winning-to-lost collapse, or hung mate-in-1)." },
    { code: "megaBlunder",    group: "Meme & Blunders",   desc: "Ultimate throw (55%+ win loss, mate-to-dead-lost, or hung mate from clear win)." },
    { code: "resign",         group: "Meme & Blunders",   desc: "Non-best move in a completely hopeless / forced-mate position." }
];

const STANDARD_GRADE_CODES = ["brilliant", "great", "best", "excellent", "good", "book", "inaccuracy", "miss", "mistake", "blunder"];
const STANDARD_GRADE_SET = new Set(STANDARD_GRADE_CODES);
const ALL_GRADE_ORDER = [
    "genius", "brilliant", "checkmate", "onlyMove", "great", "novelty", "theoryPlus", "book",
    "best", "lucky", "excellent", "interesting", "good", "dubious", "inaccuracy", "mistake",
    "miss", "missPlus", "mouseSlip", "stalemateThrow", "botez", "blunder", "superBlunder",
    "megaBlunder", "resign"
];
const BLUNDER_GUARD_PRESETS = {
    blunders: ["blunder", "superBlunder", "megaBlunder", "botez", "stalemateThrow", "mouseSlip"],
    mistakes: ["blunder", "superBlunder", "megaBlunder", "botez", "stalemateThrow", "mouseSlip", "mistake", "miss", "missPlus"],
    inaccuracies: ["blunder", "superBlunder", "megaBlunder", "botez", "stalemateThrow", "mouseSlip", "mistake", "miss", "missPlus", "inaccuracy", "dubious", "resign"]
};
const STD_GRADE_DESCS = {
    brilliant: "Sound non-pawn sacrifice maintaining a playable or winning edge (!!).",
    great: "Critical strong move finding a narrow edge or turning the game (!).",
    best: "Top engine move or within 0.6% win probability of optimal (★).",
    excellent: "Very strong move within 2.4% win probability of the best move.",
    good: "Playable move within 5.5% win probability of the best move.",
    book: "Recognized opening theory move from the ECO book.",
    inaccuracy: "Slight slip losing ~5.5%–10% win probability (?!).",
    miss: "Failed to capitalize on a major opponent blunder (✕).",
    mistake: "Clear error losing ~10%–20% win probability (?).",
    blunder: "Severe error losing 20%+ win probability or hanging mate/material (??)."
};

function isCustomGradeOn(code) {
    return Boolean(settings.customGrades && settings.customGrades[code]);
}

function getCustomGradeCount() {
    const cg = settings.customGrades || {};
    return CUSTOM_GRADE_DEFS.filter(d => Boolean(cg[d.code])).length;
}

function getActiveGradeCodes() {
    return ALL_GRADE_ORDER.filter(code => STANDARD_GRADE_SET.has(code) || isCustomGradeOn(code));
}

function isBlunderGuardActive(game = null) {
    return Boolean(settings.moveGrading && settings.blunderGuard && !isPuzzlePage() && !isFairyVariantContext(game ?? getActiveGame()));
}

function isGradeGuarded(code) {
    return Boolean(
        code &&
        code !== "pending" &&
        (STANDARD_GRADE_SET.has(code) || isCustomGradeOn(code)) &&
        settings.blunderGuardGrades &&
        settings.blunderGuardGrades[code]
    );
}

function getGuardedActiveGradeCodes() {
    const active = getActiveGradeCodes();
    return active.filter(code => isGradeGuarded(code));
}

function hasGuardedGrades() {
    return getGuardedActiveGradeCodes().length > 0;
}

function getGradeDesc(code) {
    if (STD_GRADE_DESCS[code]) return STD_GRADE_DESCS[code];
    const def = CUSTOM_GRADE_DEFS.find(d => d.code === code);
    return def ? def.desc : "";
}

function gradeIconSvg(code, px = 14) {
    const s = `width:${px}px;height:${px}px;display:block;flex-shrink:0;`;
    switch (code) {
        case "genius":
            return `<svg viewBox="0 0 24 24" style="${s}" fill="#fff"><path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5zm0 2h14v2H5v-2z"/></svg>`;
        case "best":
            return `<svg viewBox="0 0 24 24" style="${s}" fill="#fff"><path d="M12 2.4l2.9 5.88 6.49.94-4.7 4.58 1.11 6.46L12 17.21l-5.8 3.05 1.11-6.46-4.7-4.58 6.49-.94z"/></svg>`;
        case "onlyMove":
            return `<svg viewBox="0 0 24 24" style="${s}" fill="none" stroke="#fff" stroke-width="2.6"><rect x="5" y="5" width="14" height="14" rx="2.5"/></svg>`;
        case "excellent":
            return `<svg viewBox="0 0 24 24" style="${s}" fill="#fff"><path d="M2 21h4V9H2v12zm20-11c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.59 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z"/></svg>`;
        case "good":
            return `<svg viewBox="0 0 24 24" style="${s}" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
        case "book":
            return `<svg viewBox="0 0 24 24" style="${s}" fill="#fff"><path d="M19 3H7a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h12a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1zM7 5h10v11H7a2.98 2.98 0 0 0-1 .17V6a1 1 0 0 1 1-1zm0 14a1 1 0 0 1 0-2h10v2H7z"/></svg>`;
        case "theoryPlus":
            return `<svg viewBox="0 0 24 24" style="${s}" fill="#fff"><path d="M14 3H6a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h12a1 1 0 0 0 1-1v-8h-2v6H6a1 1 0 0 1 0-2h7V5h1V3zm5 1V1h-2v3h-3v2h3v3h2V6h3V4h-3z"/></svg>`;
        case "lucky":
            return `<svg viewBox="0 0 24 24" style="${s}" fill="#fff"><path d="M12 12c-2.2-2.2-2.2-5.8 0-8 2.2 2.2 2.2 5.8 0 8zm0 0c2.2-2.2 5.8-2.2 8 0-2.2 2.2-5.8 2.2-8 0zm0 0c-2.2 2.2-5.8 2.2-8 0 2.2-2.2 5.8-2.2 8 0zm0 0c2.2 2.2 2.2 5.8 0 8-1.4-1.4-1.9-3.5-1.5-5.3L7 21h2l3-9z"/></svg>`;
        case "miss":
            return `<svg viewBox="0 0 24 24" style="${s}" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
        case "mouseSlip":
            return `<svg viewBox="0 0 24 24" style="${s}" fill="#fff"><path d="M5 3l14 9-6.2 1.6L9.5 20 5 3z"/></svg>`;
        case "botez":
            return `<svg viewBox="0 0 24 24" style="${s}" fill="#fff"><path d="M4 18h16v2H4v-2zm1-2L3 7l5 4 4-6 4 6 5-4-2 9H5z"/></svg>`;
        case "megaBlunder":
            return `<svg viewBox="0 0 24 24" style="${s}" fill="#fff"><path d="M12 2a8 8 0 0 0-8 8c0 2.8 1.4 5.2 3.6 6.6V19a2 2 0 0 0 2 2h4.8a2 2 0 0 0 2-2v-2.4A7.98 7.98 0 0 0 20 10a8 8 0 0 0-8-8zM9 13a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm6 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm-4.5 5v-2h3v2h-3z"/></svg>`;
        case "resign":
            return `<svg viewBox="0 0 24 24" style="${s}" fill="#fff"><path d="M6 3v18h2v-7h5l1 2h6V6h-5l-1-2H6z"/></svg>`;
        default:
            return null;
    }
}

function gradeBadgeInnerHtml(meta, iconPx) {
    const svg = gradeIconSvg(meta.code, iconPx);
    return svg || meta.symbol;
}

function isMaiaLocalActive() {
    return settings.engineMode === "local" && getEngineById(settings.localModelId || "sf19_lite").format === "onnx";
}

const GradeVisual = {
    sq: null,
    meta: null,
    items: [],
    interval: null,
    show: (sq, meta) => {
        if (!sq || !meta || !settings.moveGrading || isSilentOn() || isOverlayHidden("grades")) { GradeVisual.clear(); return; }
        GradeVisual.sq = sq;
        GradeVisual.meta = meta;
        GradeVisual.items = [{ sq, meta, who: "Any" }];
        GradeVisual.draw();
        if (!GradeVisual.interval) GradeVisual.interval = setInterval(GradeVisual.draw, 260);
    },
    sync: () => {
        if (!settings.moveGrading || isSilentOn() || isOverlayHidden("grades")) { GradeVisual.clear(); return; }
        const disp = settings.gradeDisplay || "both";
        const u = (disp === "both" || disp === "you") ? state.lastUserGrade : null;
        const o = (disp === "both" || disp === "opp") ? state.lastOppGrade : null;
        const list = [];
        if (u?.sq && u?.meta && o?.sq && o?.meta && u.sq === o.sq) {
            const pick = ((u.ply || 0) >= (o.ply || 0) || state.lastGrade?.who === "You") ? u : o;
            list.push({ sq: pick.sq, meta: pick.meta, who: pick.who || "Any" });
        } else {
            if (u?.sq && u?.meta) list.push({ sq: u.sq, meta: u.meta, who: "You" });
            if (o?.sq && o?.meta) list.push({ sq: o.sq, meta: o.meta, who: "Opp" });
        }
        GradeVisual.items = list;
        GradeVisual.sq = list[0]?.sq || null;
        GradeVisual.meta = list[0]?.meta || null;
        if (!list.length) { GradeVisual.clear(); return; }
        GradeVisual.draw();
        if (!GradeVisual.interval) GradeVisual.interval = setInterval(GradeVisual.draw, 260);

    },
    _els: [],
    draw: () => {
        if (!GradeVisual.items.length || !settings.moveGrading || isSilentOn() || isOverlayHidden("grades")) { GradeVisual.clear(); return; }
        if (!state.board || !state.board.isConnected || isCcPartnerBoardEl(state.board)) state.board = getMainBoardEl();
        if (!state.board) return;
        if (isWcSite() && typeof getComputedStyle === "function" && getComputedStyle(state.board)?.position === "static") {
            state.board.style.position = "relative";
        }
        const curFlip = String(isBoardFlipped(state.board));
        const sig = GradeVisual.items.map(it => `${it.who}:${it.sq}:${it.meta.code}`).join("|") + "|" + curFlip;
        const cached = GradeVisual._els;
        if (cached.length === GradeVisual.items.length && cached[0].isConnected && cached[0].parentNode === state.board && cached[0].dataset.sig === sig) return;
        document.querySelectorAll(".board-grade-badge, .board-grade-tint").forEach(el => el.remove());


        const sqPx = Math.max(36, (state.board.clientWidth || 560) / 8);
        for (const item of GradeVisual.items) {
            const { sq, meta } = item;
            if (!sq || !meta) continue;
            const sqId = `${sq.charCodeAt(0) - 96}${sq.charAt(1)}`;
            const fontPx = Math.max(11, Math.round(sqPx * (meta.symbol.length >= 3 ? 0.15 : (meta.symbol.length > 1 ? 0.19 : 0.22))));

            const tint = document.createElement("div");
            tint.className = `square-${sqId} board-grade-tint`;
            tint.style.cssText = `position:absolute; pointer-events:none !important; z-index:140 !important; width:12.5%; height:12.5%; background:${meta.color}; opacity:0.22; box-sizing:border-box; transition:none !important;`;
            positionSquareEl(tint, sq, state.board);
            state.board.appendChild(tint);

            const wrap = document.createElement("div");
            wrap.className = `square-${sqId} board-grade-badge`;
            wrap.dataset.sig = sig;
            wrap.dataset.sq = sq;
            wrap.dataset.code = meta.code;
            wrap.dataset.flip = curFlip;
            wrap.style.cssText = "position:absolute; pointer-events:none !important; z-index:260 !important; width:12.5%; height:12.5%; display:flex; justify-content:flex-end; align-items:flex-start; box-sizing:border-box; transition:none !important;";
            positionSquareEl(wrap, sq, state.board);
            const pill = document.createElement("div");
            pill.innerHTML = gradeBadgeInnerHtml(meta, Math.max(12, Math.round(sqPx * 0.23)));
            pill.style.cssText = `width:40%; height:40%; border-radius:50%; background:${meta.color}; color:#ffffff; font-weight:900; font-size:${fontPx}px; letter-spacing:-0.04em; line-height:1; display:flex; align-items:center; justify-content:center; box-shadow:0 3px 10px rgba(0,0,0,0.6), inset 0 1px 2px rgba(255,255,255,0.35); border:2px solid #ffffff; transform:translate(22%, -22%); font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;`;
            wrap.appendChild(pill);
            state.board.appendChild(wrap);
        }
        GradeVisual._els = Array.from(state.board.getElementsByClassName("board-grade-badge"));
    },
    clear: () => {
        if (GradeVisual.interval) { clearInterval(GradeVisual.interval); GradeVisual.interval = null; }
        GradeVisual.sq = null;
        GradeVisual.meta = null;
        GradeVisual.items = [];
        GradeVisual._els = [];
        document.querySelectorAll(".board-grade-badge, .board-grade-tint").forEach(el => el.remove());
    }

};

const PromoVisual = {
    _lastSig: "",
    getRecommendedPromoChar: () => {
        const pickChar = (uci) => (uci && typeof uci === "string" && /^[a-h][1-8][a-h][1-8][qrbn]$/i.test(uci)) ? uci[4].toLowerCase() : null;
        const guardOn = isBlunderGuardActive() && hasGuardedGrades();
        const guardFen = guardOn ? (state.lastSentFEN || state.lastSeenFEN) : "";
        const isAllowed = (uci) => {
            if (!guardOn || !guardFen || !uci) return true;
            const pred = require("../engines/grader.js").predictMoveGrade(uci, guardFen);
            return !(pred?.meta && isGradeGuarded(pred.meta.code));
        };
        let ch = pickChar(state.currentBestMove);
        if (ch && isAllowed(state.currentBestMove)) return ch;
        if (Array.isArray(state.lastCandidates)) {
            for (const c of state.lastCandidates) {
                ch = pickChar(c?.move);
                if (ch && isAllowed(c.move)) return ch;
            }
        }
        if (state.lastRecommendedPromo) {
            const p = state.lastRecommendedPromo;
            if (p.fen === state.lastSeenFEN || (performance.now() - (p.at || 0)) < 4000) {
                ch = pickChar(p.move);
                if (ch && isAllowed(p.move)) return ch;
            }
        }
        return null;
    },
    findContainers: () => {
        const isVis = (el) => {
            if (!el || !el.isConnected) return false;
            const cs = getComputedStyle(el);
            if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) return false;
            const r = el.getBoundingClientRect();
            return r.width > 12 && r.height > 12;
        };
        const out = [];
        const seen = new Set();
        const add = (el) => {
            if (el && !seen.has(el) && isVis(el)) {
                seen.add(el);
                out.push(el);
            }
        };
        if (isCgSite()) {
            document.querySelectorAll("#promotion-choice, .promotion-choice").forEach(add);
        } else if (isWcSite()) {
            document.querySelectorAll('[data-component="GameLayoutCenter"] [data-cg-type="promotion"], [data-component="GameLayoutCenter"] .cg-promotion, [data-cg-type="promotion"], .cg-promotion').forEach(el => {
                if (!el?.closest?.('[data-component="GameLayoutDesktopRightBoard"]')) add(el);
            });
        } else {
            const boardEl = getActiveBoardEl();
            const roots = [document, boardEl, boardEl?.shadowRoot].filter(Boolean);
            for (const root of roots) {
                root.querySelectorAll(".promotion-window, .promotion-menu").forEach(add);
            }
        }
        return out;
    },
    matchPieceEl: (container, promoChar) => {
        if (!container || !promoChar) return null;
        const roleMap = { q: "queen", r: "rook", b: "bishop", n: "knight" };
        const role = roleMap[promoChar];
        if (!role) return null;

        if (isCgSite()) {
            const pEl = container.querySelector(`piece.${role}`);
            if (pEl) return pEl.closest("square") || pEl;
            return null;
        }
        if (isWcSite()) {
            return container.querySelector(`.w${promoChar}, .b${promoChar}, [data-piece="${promoChar}"], [data-piece="w${promoChar}"], [data-piece="b${promoChar}"]`);
        }
        const items = Array.from(container.querySelectorAll(".promotion-piece, [data-piece], [data-type], button"));
        for (const el of items) {
            const cls = String(el.className || "").toLowerCase();
            const dp = String(el.dataset?.piece || "").toLowerCase();
            const dt = String(el.dataset?.type || "").toLowerCase();
            const aria = String(el.getAttribute("aria-label") || el.getAttribute("title") || "").toLowerCase();
            if (
                dt === promoChar ||
                dp === promoChar ||
                dp === `w${promoChar}` ||
                dp === `b${promoChar}` ||
                Boolean(PROMO_CLS_RES[promoChar]?.test(cls)) ||
                cls.includes(role) ||
                aria.includes(role)
            ) {
                return el;
            }
        }
        return null;
    },
    clear: () => {
        PromoVisual._lastSig = "";
        const roots = [document, getActiveBoardEl(), getActiveBoardEl()?.shadowRoot].filter(Boolean);
        for (const root of roots) {
            root.querySelectorAll(".sf-promo-overlay, .sf-promo-badge").forEach(el => el.remove());
            root.querySelectorAll("[data-sf-promo-pos]").forEach(el => {
                delete el.dataset.sfPromoPos;
                el.style.position = "";
            });
        }
    },
    draw: () => {
        if (isSilentOn() || isOverlayHidden("arrows")) {
            if (PromoVisual._lastSig) PromoVisual.clear();
            return;
        }
        if (!PromoVisual._lastSig && !state.lastRecommendedPromo) {
            if (isCgSite()) {
                if (!document.getElementById("promotion-choice")) return;
            } else if (isWcSite()) {
                if (!document.querySelector('[data-cg-type="promotion"], .cg-promotion')) return;
            } else if (!document.querySelector(".promotion-window, .promotion-menu") && !state.board?.shadowRoot?.querySelector(".promotion-window, .promotion-menu")) {
                return;
            }
        }
        const containers = PromoVisual.findContainers();

        if (!containers.length) {
            if (PromoVisual._lastSig) PromoVisual.clear();
            return;
        }
        const promoChar = PromoVisual.getRecommendedPromoChar();
        if (!promoChar) {
            if (PromoVisual._lastSig) PromoVisual.clear();
            return;
        }
        const col = settings.highlightColor || "#00eeff";
        const { r, g, b } = hexToRgb(col);
        const sig = `${promoChar}|${col}|${containers.length}`;
        const existing = containers[0].querySelector(".sf-promo-overlay");
        if (PromoVisual._lastSig === sig && existing && existing.dataset.sig === sig) return;

        PromoVisual.clear();
        PromoVisual._lastSig = sig;
        const labelMap = { q: "Q", r: "R", b: "B", n: "N" };
        const badgeTxt = `★ ${labelMap[promoChar] || promoChar.toUpperCase()}`;

        for (const cont of containers) {
            const target = PromoVisual.matchPieceEl(cont, promoChar);
            if (!target) continue;
            if (getComputedStyle(target).position === "static") {
                target.dataset.sfPromoPos = "1";
                target.style.position = "relative";
            }
            const ov = document.createElement("div");
            ov.className = "sf-promo-overlay";
            ov.dataset.sig = sig;
            ov.style.cssText = `position:absolute; inset:2px; border-radius:8px; pointer-events:none !important; z-index:950 !important; border:3px solid ${col}; background:rgba(${r},${g},${b},0.16); box-shadow:0 0 14px rgba(${r},${g},${b},0.85), inset 0 0 8px rgba(${r},${g},${b},0.45); box-sizing:border-box;`;
            const badge = document.createElement("div");
            badge.className = "sf-promo-badge";
            badge.textContent = badgeTxt;
            badge.style.cssText = `position:absolute; top:3px; right:3px; padding:1px 5px; border-radius:999px; pointer-events:none !important; z-index:951 !important; background:${col}; color:#0b0f14; font-weight:900; font-size:10px; line-height:1.2; box-shadow:0 2px 6px rgba(0,0,0,0.65); border:1.5px solid #ffffff; font-family:ui-monospace,SFMono-Regular,Menlo,monospace;`;
            target.appendChild(ov);
            target.appendChild(badge);
        }
    }
};

Object.assign(exports, {
    getTargetGradeDepth,
    GRADE_META,
    STANDARD_GRADE_CODES,
    ALL_GRADE_ORDER,
    BLUNDER_GUARD_PRESETS,
    CUSTOM_GRADE_DEFS,
    isCustomGradeOn,
    getCustomGradeCount,
    getActiveGradeCodes,
    isBlunderGuardActive,
    isGradeGuarded,
    getGuardedActiveGradeCodes,
    hasGuardedGrades,
    getGradeDesc,
    gradeIconSvg,
    gradeBadgeInnerHtml,
    isMaiaLocalActive,
    GradeVisual,
    PromoVisual
});
