const { state, settings } = require("../core/state.js");
const { hexToRgb } = require("../core/colors.js");
const { _pageWin } = require("../core/config.js");
const { isUiTargetHidden, isOverlayHidden } = require("./cosmetics-streamer.js");
// lazy ref for PIECE_SVGS from ./game-history.js
// lazy ref for SimCursor from ../visuals/sim-cursor.js
const getActiveBoardEl = (...args) => require("../automation/hover-premove.js").getActiveBoardEl(...args);

const REALISTIC_MOUSE_PRESETS = {
    win11: {
        label: "Windows 11",
        mmShape: "arrow", mmSize: 22, mmColor: "#ffffff", mmStroke: "#000000", mmOpacity: 100,
        mmRingEnabled: false, mmTrailEnabled: false, mmClickRipple: false,
        mmSpeedMult: 1.02, mmArcMult: 1.05, mmHandedness: "right", mmOvershootRate: 44, mmTremorMult: 0.95, mmDwellMult: 0.98, mmIdleFreq: "normal", mmPreAimRate: 74, mmAttemptMult: 1.0, mmZigZag: 0
    },
    win_dark: {
        label: "Windows Dark",
        mmShape: "win_dark", mmSize: 22, mmColor: "#0a0a0c", mmStroke: "#ffffff", mmOpacity: 100,
        mmRingEnabled: false, mmTrailEnabled: false, mmClickRipple: false,
        mmSpeedMult: 1.04, mmArcMult: 1.0, mmHandedness: "right", mmOvershootRate: 42, mmTremorMult: 0.9, mmDwellMult: 0.95, mmIdleFreq: "normal", mmPreAimRate: 72, mmAttemptMult: 0.95, mmZigZag: 0
    },
    macos: {
        label: "macOS Pointer",
        mmShape: "mac", mmSize: 22, mmColor: "#000000", mmStroke: "#ffffff", mmOpacity: 100,
        mmRingEnabled: false, mmTrailEnabled: false, mmClickRipple: false,
        mmSpeedMult: 0.98, mmArcMult: 1.12, mmHandedness: "right", mmOvershootRate: 46, mmTremorMult: 0.92, mmDwellMult: 1.04, mmIdleFreq: "normal", mmPreAimRate: 72, mmAttemptMult: 1.0, mmZigZag: 0
    },
    macos_light: {
        label: "macOS Light",
        mmShape: "mac", mmSize: 22, mmColor: "#ffffff", mmStroke: "#111827", mmOpacity: 100,
        mmRingEnabled: false, mmTrailEnabled: false, mmClickRipple: false,
        mmSpeedMult: 0.96, mmArcMult: 1.15, mmHandedness: "right", mmOvershootRate: 48, mmTremorMult: 1.0, mmDwellMult: 1.06, mmIdleFreq: "normal", mmPreAimRate: 70, mmAttemptMult: 1.05, mmZigZag: 0
    },
    linux_adwaita: {
        label: "Linux (Adwaita)",
        mmShape: "linux_adwaita", mmSize: 23, mmColor: "#141414", mmStroke: "#ffffff", mmOpacity: 100,
        mmRingEnabled: false, mmTrailEnabled: false, mmClickRipple: false,
        mmSpeedMult: 1.0, mmArcMult: 0.96, mmHandedness: "neutral", mmOvershootRate: 40, mmTremorMult: 0.88, mmDwellMult: 0.96, mmIdleFreq: "normal", mmPreAimRate: 75, mmAttemptMult: 0.9, mmZigZag: 0
    },
    chromeos: {
        label: "ChromeOS",
        mmShape: "chromeos", mmSize: 21, mmColor: "#111111", mmStroke: "#ffffff", mmOpacity: 100,
        mmRingEnabled: false, mmTrailEnabled: false, mmClickRipple: false,
        mmSpeedMult: 1.08, mmArcMult: 0.94, mmHandedness: "right", mmOvershootRate: 38, mmTremorMult: 0.85, mmDwellMult: 0.92, mmIdleFreq: "low", mmPreAimRate: 76, mmAttemptMult: 0.85, mmZigZag: 0
    },
    stealth_sys: {
        label: "System Invisible",
        mmShape: "hidden", mmSize: 18, mmColor: "#ffffff", mmStroke: "#000000", mmOpacity: 0,
        mmRingEnabled: false, mmTrailEnabled: false, mmClickRipple: false,
        mmSpeedMult: 1.02, mmArcMult: 1.05, mmHandedness: "right", mmOvershootRate: 46, mmTremorMult: 1.0, mmDwellMult: 1.0, mmIdleFreq: "normal", mmPreAimRate: 74, mmAttemptMult: 1.0, mmZigZag: 0
    }
};

function getEffectiveMouseSettings() {
    const pKey = settings.streamerMousePreset || "custom";
    if (settings.streamerMode && pKey !== "custom" && REALISTIC_MOUSE_PRESETS[pKey]) {
        return { ...settings, ...REALISTIC_MOUSE_PRESETS[pKey] };
    }
    return settings;
}

// --- CUSTOM PIECE, BOARD, MOUSE & SOUND MODIFICATION ENGINES ---
const PIECE_PRESETS = {
    site:       { label: "Site Default", enabled: false },
    glass:      { label: "Frosted Glass", enabled: true, style: "glass", wF: "#e0f7fa", wS: "#164e63", bF: "#1e293b", bS: "#38bdf8", scale: 100, wOp: 94, bOp: 92, shB: 8, shC: "#000000", wG: 6, bG: 6, hue: 0, sat: 110, bri: 104, con: 105 },
    obsGold:    { label: "Obsidian & Gold", enabled: true, style: "classic", wF: "#f6d365", wS: "#5c4108", bF: "#141619", bS: "#d4af37", scale: 100, wOp: 100, bOp: 100, shB: 7, shC: "#000000", wG: 4, bG: 0, hue: 0, sat: 105, bri: 100, con: 108 },
    emCarbon:   { label: "Emerald & Carbon", enabled: true, style: "classic", wF: "#a7f3d0", wS: "#064e3b", bF: "#111827", bS: "#10b981", scale: 100, wOp: 100, bOp: 100, shB: 6, shC: "#000000", wG: 5, bG: 3, hue: 0, sat: 105, bri: 100, con: 105 },
    ivoryWal:   { label: "Ivory & Walnut", enabled: true, style: "classic", wF: "#fdf6e3", wS: "#4a3520", bF: "#5c3a21", bS: "#26160a", scale: 100, wOp: 100, bOp: 100, shB: 5, shC: "#1a0f07", wG: 0, bG: 0, hue: 0, sat: 100, bri: 100, con: 102 },
    midCyan:    { label: "Midnight Cyan", enabled: true, style: "glass", wF: "#cffafe", wS: "#0e7490", bF: "#0f172a", bS: "#22d3ee", scale: 98, wOp: 96, bOp: 96, shB: 8, shC: "#000000", wG: 8, bG: 6, hue: 0, sat: 115, bri: 102, con: 105 },
    crimOnyx:   { label: "Crimson & Onyx", enabled: true, style: "classic", wF: "#fecdd3", wS: "#881337", bF: "#181216", bS: "#f43f5e", scale: 100, wOp: 100, bOp: 100, shB: 6, shC: "#000000", wG: 3, bG: 3, hue: 0, sat: 110, bri: 100, con: 108 },
    blueprint:  { label: "Blueprint Outline", enabled: true, style: "outline", wF: "#ffffff", wS: "#93c5fd", bF: "#000000", bS: "#3b82f6", scale: 96, wOp: 100, bOp: 100, shB: 2, shC: "#000000", wG: 4, bG: 4, hue: 0, sat: 100, bri: 105, con: 100 },
    monoMin:    { label: "Monochrome Silhouette", enabled: true, style: "silhouette", wF: "#f3f4f6", wS: "#111827", bF: "#1f2937", bS: "#d1d5db", scale: 92, wOp: 100, bOp: 100, shB: 3, shC: "#000000", wG: 0, bG: 0, hue: 0, sat: 0, bri: 100, con: 110 },
    royalPurp:  { label: "Royal Amethyst", enabled: true, style: "glass", wF: "#f3e8ff", wS: "#581c87", bF: "#1e1b2e", bS: "#a855f7", scale: 100, wOp: 98, bOp: 96, shB: 7, shC: "#000000", wG: 6, bG: 5, hue: 0, sat: 110, bri: 102, con: 105 },
    ghost:      { label: "Ghostly Translucent", enabled: true, style: "outline", wF: "#e2e8f0", wS: "#e2e8f0", bF: "#94a3b8", bS: "#64748b", scale: 96, wOp: 68, bOp: 58, shB: 6, shC: "#000000", wG: 5, bG: 2, hue: 0, sat: 80, bri: 105, con: 100 },
    retroGrn:   { label: "Phosphor Terminal", enabled: true, style: "outline", wF: "#86efac", wS: "#22c55e", bF: "#052e16", bS: "#16a34a", scale: 95, wOp: 100, bOp: 100, shB: 0, shC: "#000000", wG: 6, bG: 3, hue: 0, sat: 120, bri: 105, con: 110 }
};

const BOARD_PRESETS = {
    site:       { label: "Site Default", enabled: false },
    tournGreen: { label: "Tournament Green", enabled: true, light: "#eeeed2", dark: "#769656", tex: "canvas", texS: 20, lm: "#f6f669", lmOp: 52, chk: "#e63946", bw: 0, bc: "#1f2937", rad: 4, bev: 0, coordCol: "#769656" },
    obsGlass:   { label: "Obsidian Glass", enabled: true, light: "#16202a", dark: "#0b1117", tex: "metal", texS: 35, lm: "#38bdf8", lmOp: 28, chk: "#f43f5e", bw: 2, bc: "#1e3a4c", rad: 10, bev: 25, coordCol: "#64748b" },
    midSlate:   { label: "Midnight Slate", enabled: true, light: "#2c3545", dark: "#1b212c", tex: "flat", texS: 0, lm: "#58a6ff", lmOp: 32, chk: "#ef4444", bw: 2, bc: "#334155", rad: 8, bev: 15, coordCol: "#94a3b8" },
    walnut:     { label: "Walnut Classic", enabled: true, light: "#f0d9b5", dark: "#b58863", tex: "wood", texS: 55, lm: "#cdd26a", lmOp: 55, chk: "#d90429", bw: 6, bc: "#4a2c16", rad: 6, bev: 18, coordCol: "#8d6342" },
    nordFrost:  { label: "Nordic Frost", enabled: true, light: "#dce6f2", dark: "#7d99b8", tex: "marble", texS: 30, lm: "#60a5fa", lmOp: 42, chk: "#e11d48", bw: 2, bc: "#64748b", rad: 8, bev: 10, coordCol: "#475569" },
    emCyber:    { label: "Emerald Matrix", enabled: true, light: "#112822", dark: "#081512", tex: "grid", texS: 45, lm: "#10b981", lmOp: 30, chk: "#f43f5e", bw: 2, bc: "#065f46", rad: 10, bev: 20, coordCol: "#34d399" },
    roseQ:      { label: "Rose Quartz", enabled: true, light: "#f3e1e6", dark: "#b06e82", tex: "marble", texS: 35, lm: "#fbbf24", lmOp: 42, chk: "#be123c", bw: 3, bc: "#88495c", rad: 8, bev: 12, coordCol: "#7a3b4e" },
    royalVio:   { label: "Royal Violet", enabled: true, light: "#2b233d", dark: "#191426", tex: "canvas", texS: 25, lm: "#a855f7", lmOp: 35, chk: "#f43f5e", bw: 2, bc: "#4c1d95", rad: 10, bev: 18, coordCol: "#a78bfa" },
    marbleGold: { label: "Marble & Gold", enabled: true, light: "#e8e3d9", dark: "#3a3f47", tex: "marble", texS: 60, lm: "#eab308", lmOp: 42, chk: "#dc2626", bw: 4, bc: "#9a7b2c", rad: 6, bev: 20, coordCol: "#c5a049" },
    monoInk:    { label: "Monochrome Ink", enabled: true, light: "#d1d5db", dark: "#374151", tex: "flat", texS: 0, lm: "#9ca3af", lmOp: 48, chk: "#ef4444", bw: 2, bc: "#111827", rad: 4, bev: 0, coordCol: "#6b7280" },
    retroTerm:  { label: "Retro Grid", enabled: true, light: "#0c2214", dark: "#040f08", tex: "grid", texS: 70, lm: "#22c55e", lmOp: 34, chk: "#ef4444", bw: 2, bc: "#16a34a", rad: 4, bev: 10, coordCol: "#22c55e" }
};

const MOUSE_PRESETS = {
    default:   { label: "Default Pointer", shape: "arrow", size: 20, col: "#ffffff", strk: "#0d1117", op: 100, rOn: false, rCol: "#58a6ff", rSz: 18, tOn: false, tSty: "dots", tCol: "#58a6ff", tW: 4, tFade: 260, rip: false, spd: 1.0, arc: 1.05, hand: "right", over: 48, trem: 1.0, dwell: 1.0, idle: "normal", pre: 74, att: 1.0 },
    precPro:   { label: "Precision Pro", shape: "crosshair", size: 22, col: "#38bdf8", strk: "#082f49", op: 95, rOn: true, rCol: "#38bdf8", rSz: 16, tOn: true, tSty: "ribbon", tCol: "#38bdf8", tW: 2.5, tFade: 180, rip: true, spd: 1.35, arc: 0.55, hand: "right", over: 18, trem: 0.45, dwell: 0.75, idle: "low", pre: 85, att: 0.4 },
    stealthG:  { label: "Stealth Ghost", shape: "dot", size: 12, col: "#e2e8f0", strk: "#0f172a", op: 55, rOn: false, rCol: "#94a3b8", rSz: 14, tOn: false, tSty: "dots", tCol: "#94a3b8", tW: 3, tFade: 140, rip: false, spd: 1.05, arc: 1.15, hand: "right", over: 52, trem: 1.15, dwell: 1.05, idle: "normal", pre: 65, att: 1.1 },
    blitzSnap: { label: "Blitz Snap", shape: "ring", size: 18, col: "#3fb950", strk: "#052e16", op: 95, rOn: true, rCol: "#3fb950", rSz: 14, tOn: true, tSty: "sparks", tCol: "#3fb950", tW: 3.5, tFade: 150, rip: true, spd: 1.75, arc: 0.45, hand: "right", over: 12, trem: 0.5, dwell: 0.55, idle: "low", pre: 90, att: 0.25 },
    glassFlow: { label: "Streamlined Glass", shape: "mac", size: 22, col: "#111827", strk: "#f8fafc", op: 92, rOn: true, rCol: "#e2e8f0", rSz: 20, tOn: true, tSty: "ribbon", tCol: "#cbd5e1", tW: 3, tFade: 280, rip: true, spd: 0.95, arc: 1.05, hand: "right", over: 40, trem: 0.9, dwell: 1.0, idle: "normal", pre: 70, att: 1.0 },
    cyberRet:  { label: "Cyber Reticle", shape: "crosshair", size: 24, col: "#10b981", strk: "#022c22", op: 100, rOn: true, rCol: "#34d399", rSz: 22, tOn: true, tSty: "sparks", tCol: "#10b981", tW: 4, tFade: 320, rip: true, spd: 1.15, arc: 0.85, hand: "neutral", over: 30, trem: 0.75, dwell: 0.9, idle: "high", pre: 80, att: 0.8 },
    relaxHand: { label: "Relaxed Hand", shape: "hand", size: 24, col: "#fde68a", strk: "#451a03", op: 96, rOn: true, rCol: "#f59e0b", rSz: 20, tOn: true, tSty: "dots", tCol: "#fbbf24", tW: 4, tFade: 300, rip: false, spd: 0.78, arc: 1.35, hand: "right", over: 62, trem: 1.3, dwell: 1.25, idle: "high", pre: 55, att: 1.35 },
    macDark:   { label: "macOS Dark", shape: "mac", size: 20, col: "#0a0a0a", strk: "#ffffff", op: 100, rOn: false, rCol: "#ffffff", rSz: 16, tOn: false, tSty: "dots", tCol: "#ffffff", tW: 3, tFade: 200, rip: false, spd: 1.0, arc: 1.0, hand: "right", over: 42, trem: 0.95, dwell: 1.0, idle: "normal", pre: 72, att: 1.0 },
    minDot:    { label: "Minimal Dot", shape: "dot", size: 14, col: "#f43f5e", strk: "#fff1f2", op: 90, rOn: true, rCol: "#fb7185", rSz: 18, tOn: true, tSty: "ribbon", tCol: "#f43f5e", tW: 3, tFade: 220, rip: true, spd: 1.2, arc: 0.9, hand: "right", over: 35, trem: 0.85, dwell: 0.85, idle: "normal", pre: 75, att: 0.9 },
    invisPhys: { label: "Invisible Physics", shape: "hidden", size: 18, col: "#ffffff", strk: "#000000", op: 0, rOn: false, rCol: "#58a6ff", rSz: 16, tOn: false, tSty: "dots", tCol: "#58a6ff", tW: 3, tFade: 150, rip: false, spd: 1.0, arc: 1.0, hand: "right", over: 46, trem: 1.0, dwell: 1.0, idle: "normal", pre: 72, att: 1.0 }
};

const SOUND_PACKS = [
    { id: "off",     label: "Off (Muted)" },
    { id: "wood",    label: "Classic Wood" },
    { id: "crisp",   label: "Tournament Crisp" },
    { id: "lichess", label: "Lichess Clean" },
    { id: "mech",    label: "Mechanical Thock" },
    { id: "glass",   label: "Glass / Crystal" },
    { id: "bubble",  label: "Soft Bubble" },
    { id: "retro",   label: "Retro 8-Bit" },
    { id: "synth",   label: "Sci-Fi Synth" },
    { id: "tick",    label: "Minimal Click" },
    { id: "zen",     label: "Zen Chime" },
    { id: "stone",   label: "Heavy Stone" }
];

const safeHexCol = (v, fb) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v)) ? v : fb;

const PieceMods = {
    _lastSig: "",
    _svgCache: {},
    buildSvgDataUri(pieceKey) {
        const isW = pieceKey === pieceKey.toUpperCase();
        const sty = settings.pmStyle || "classic";
        const fill = safeHexCol(isW ? settings.pmWhiteFill : settings.pmBlackFill, isW ? "#ffffff" : "#23272e");
        const stroke = safeHexCol(isW ? settings.pmWhiteStroke : settings.pmBlackStroke, isW ? "#181b20" : "#0b0d10");
        const cKey = `${pieceKey}|${sty}|${fill}|${stroke}`;
        if (this._svgCache[cKey]) return this._svgCache[cKey];
        const raw = require("./game-history.js").PIECE_SVGS[pieceKey] || "";
        if (!raw) return "";
        const detailCol = isW ? stroke : (sty === "outline" ? stroke : (fill === "#23272e" ? "#eceff4" : stroke));
        const mainFill = sty === "outline" ? "none" : (sty === "glass" ? `url(#g_${isW ? "w" : "b"})` : fill);
        const mainStroke = sty === "silhouette" ? fill : stroke;
        let body = raw.replace(/^<svg[^>]*>/i, "").replace(/<\/svg>$/i, "");
        if (isW) {
            body = body.replace(/fill="#ffffff"/gi, `fill="${mainFill}"`).replace(/stroke="#181b20"/gi, `stroke="${mainStroke}"`).replace(/fill="#181b20"/gi, `fill="${detailCol}"`);
        } else {
            body = body.replace(/fill="#23272e"/gi, `fill="${mainFill}"`).replace(/stroke="#0b0d10"/gi, `stroke="${mainStroke}"`).replace(/stroke="#eceff4"/gi, `stroke="${detailCol}"`).replace(/fill="#eceff4"/gi, `fill="${detailCol}"`);
        }
        if (sty === "outline") body = body.replace(/stroke-width="[\d.]+"/gi, `stroke-width="2.1"`);
        const defs = sty === "glass"
            ? `<defs><linearGradient id="g_${isW ? "w" : "b"}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${fill}" stop-opacity="0.92"/><stop offset="100%" stop-color="${stroke}" stop-opacity="0.55"/></linearGradient></defs>`
            : "";
        const uri = `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45">${defs}${body}</svg>`)}")`;
        const cacheKeys = Object.keys(this._svgCache);
        if (cacheKeys.length >= 60) delete this._svgCache[cacheKeys[0]];
        this._svgCache[cKey] = uri;
        return uri;
    },
    buildCss() {
        if (!settings.pmEnabled || isUiTargetHidden("studioBoard")) return "";
        const scale = Math.min(115, Math.max(65, parseInt(settings.pmScale, 10) || 100));
        const wOp = Math.min(100, Math.max(20, parseInt(settings.pmWhiteOpacity, 10) ?? 100)) / 100;
        const bOp = Math.min(100, Math.max(20, parseInt(settings.pmBlackOpacity, 10) ?? 100)) / 100;
        const shB = Math.max(0, parseInt(settings.pmShadowBlur, 10) || 0);
        const shC = settings.pmShadowColor || "#000000";
        const wG = Math.max(0, parseInt(settings.pmWhiteGlow, 10) || 0);
        const bG = Math.max(0, parseInt(settings.pmBlackGlow, 10) || 0);
        const hue = parseInt(settings.pmHue, 10) || 0;
        const sat = parseInt(settings.pmSaturate, 10) ?? 100;
        const bri = parseInt(settings.pmBrightness, 10) ?? 100;
        const con = parseInt(settings.pmContrast, 10) ?? 100;
        const animMs = parseInt(settings.pmAnimMs, 10);
        const makeFilter = (glowPx, glowCol) => {
            const f = [];
            if (hue !== 0) f.push(`hue-rotate(${hue}deg)`);
            if (sat !== 100) f.push(`saturate(${sat}%)`);
            if (bri !== 100) f.push(`brightness(${bri}%)`);
            if (con !== 100) f.push(`contrast(${con}%)`);
            if (shB > 0) f.push(`drop-shadow(0 ${Math.max(1, Math.round(shB * 0.35))}px ${shB}px ${shC})`);
            if (glowPx > 0) f.push(`drop-shadow(0 0 ${glowPx}px ${glowCol})`);
            return f.length ? `filter: ${f.join(" ")} !important;` : "";
        };
        const wFilt = makeFilter(wG, settings.pmWhiteStroke || "#ffffff");
        const bFilt = makeFilter(bG, settings.pmBlackStroke || "#58a6ff");
        const animCss = animMs >= 0 ? `transition: transform ${animMs}ms ease !important;` : "";
        const map = [
            ["P", "white.pawn",   "wp"], ["N", "white.knight", "wn"], ["B", "white.bishop", "wb"],
            ["R", "white.rook",   "wr"], ["Q", "white.queen",  "wq"], ["K", "white.king",   "wk"],
            ["p", "black.pawn",   "bp"], ["n", "black.knight", "bn"], ["b", "black.bishop", "bb"],
            ["r", "black.rook",   "br"], ["q", "black.queen",  "bq"], ["k", "black.king",   "bk"]
        ];
        let rules = `
            cg-board piece, chess-board .piece, wc-chess-board .piece, .piece {
                background-size: ${scale}% ${scale}% !important;
                background-position: center center !important;
                background-repeat: no-repeat !important;
                ${animCss}
            }
            cg-board piece.white, chess-board .piece[class*="w"], wc-chess-board .piece[class*="w"], .piece.wp, .piece.wn, .piece.wb, .piece.wr, .piece.wq, .piece.wk {
                opacity: ${wOp} !important;
                ${wFilt}
            }
            cg-board piece.black, chess-board .piece[class*="b"], wc-chess-board .piece[class*="b"], .piece.bp, .piece.bn, .piece.bb, .piece.br, .piece.bq, .piece.bk {
                opacity: ${bOp} !important;
                ${bFilt}
            }
        `;
        for (const [k, cgCls, ccCls] of map) {
            const uri = this.buildSvgDataUri(k);
            rules += `
                cg-board piece.${cgCls},
                chess-board .piece.${ccCls},
                wc-chess-board .piece.${ccCls},
                .piece.${ccCls} {
                    background-image: ${uri} !important;
                }
            `;
        }
        return rules;
    },
    apply() {
        const css = this.buildCss();
        const sig = css ? `${settings.pmPreset}|${settings.pmStyle}|${settings.pmWhiteFill}|${settings.pmBlackFill}|${settings.pmWhiteStroke}|${settings.pmBlackStroke}|${settings.pmScale}|${settings.pmWhiteOpacity}|${settings.pmBlackOpacity}|${settings.pmShadowBlur}|${settings.pmShadowColor}|${settings.pmWhiteGlow}|${settings.pmBlackGlow}|${settings.pmHue}|${settings.pmSaturate}|${settings.pmBrightness}|${settings.pmContrast}|${settings.pmAnimMs}` : "off";
        const targets = [document.head || document.documentElement];
        const b = getActiveBoardEl();
        if (b?.shadowRoot) targets.push(b.shadowRoot);
        for (const root of targets) {
            if (!root) continue;
            let el = root.querySelector("#sf-custom-pieces-css");
            if (!css) { if (el) el.remove(); continue; }
            if (!el) { el = document.createElement("style"); el.id = "sf-custom-pieces-css"; root.appendChild(el); }
            if (el.dataset.sig !== sig) { el.dataset.sig = sig; el.textContent = css; }
        }
        this._lastSig = sig;
    },
    sync() {
        if (isUiTargetHidden("studioBoard")) return;
        if (!settings.pmEnabled && this._lastSig === "off") return;
        const b = getActiveBoardEl();
        if (settings.pmEnabled && b?.shadowRoot && !b.shadowRoot.querySelector("#sf-custom-pieces-css")) this.apply();
        else if (settings.pmEnabled && !document.querySelector("#sf-custom-pieces-css")) this.apply();
    }
};

const BoardMods = {
    _lastSig: "",
    buildBoardUri() {
        const light = safeHexCol(settings.bmLightColor, "#eeeed2");
        const dark = safeHexCol(settings.bmDarkColor, "#769656");
        const tex = settings.bmTexture || "flat";
        const ts = Math.min(100, Math.max(0, parseInt(settings.bmTexStrength, 10) ?? 35)) / 100;
        const bev = Math.min(100, Math.max(0, parseInt(settings.bmTileBevel, 10) || 0)) / 100;
        let squares = "";
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const isL = (r + c) % 2 === 0;
                const x = c * 100, y = r * 100;
                squares += `<rect x="${x}" y="${y}" width="100" height="100" fill="${isL ? light : dark}"/>`;
                if (bev > 0) squares += `<rect x="${x + 1}" y="${y + 1}" width="98" height="98" fill="none" stroke="rgba(255,255,255,${(0.14 * bev).toFixed(3)})" stroke-width="2"/>`;
            }
        }
        let overlay = "";
        if (tex !== "flat" && ts > 0) {
            if (tex === "grid") {
                overlay = `<pattern id="pt" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M 25 0 L 0 0 0 25" fill="none" stroke="rgba(0,255,180,${(0.18 * ts).toFixed(3)})" stroke-width="1"/></pattern><rect width="800" height="800" fill="url(#pt)"/>`;
            } else if (tex === "wood") {
                overlay = `<filter id="wf"><feTurbulence type="fractalNoise" baseFrequency="0.015 0.14" numOctaves="3" seed="7"/><feColorMatrix type="matrix" values="0 0 0 0 0.15  0 0 0 0 0.08  0 0 0 0 0.02  0 0 0 ${(0.28 * ts).toFixed(3)} 0"/></filter><rect width="800" height="800" filter="url(#wf)"/>`;
            } else if (tex === "marble") {
                overlay = `<filter id="mf"><feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="4" seed="19"/><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 ${(0.22 * ts).toFixed(3)} 0"/></filter><rect width="800" height="800" filter="url(#mf)"/>`;
            } else if (tex === "metal") {
                overlay = `<filter id="mtf"><feTurbulence type="fractalNoise" baseFrequency="0.45 0.02" numOctaves="2" seed="3"/><feColorMatrix type="matrix" values="0 0 0 0 0.7  0 0 0 0 0.85  0 0 0 0 1  0 0 0 ${(0.18 * ts).toFixed(3)} 0"/></filter><rect width="800" height="800" filter="url(#mtf)"/>`;
            } else if (tex === "canvas") {
                overlay = `<pattern id="cp" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 4h8M4 0v8" stroke="rgba(0,0,0,${(0.16 * ts).toFixed(3)})" stroke-width="1"/></pattern><rect width="800" height="800" fill="url(#cp)"/>`;
            }
        }
        return `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800">${squares}${overlay}</svg>`)}")`;
    },
    buildCss() {
        if (!settings.bmEnabled || isUiTargetHidden("studioBoard")) return "";
        const uri = this.buildBoardUri();
        const lmHex = settings.bmLastMoveColor || "#f6f669";
        const lmOp = Math.min(100, Math.max(0, parseInt(settings.bmLastMoveOpacity, 10) ?? 50)) / 100;
        const { r: lr, g: lg, b: lb } = hexToRgb(lmHex);
        const chkHex = settings.bmCheckColor || "#e63946";
        const { r: cr, g: cg, b: cb } = hexToRgb(chkHex);
        const bw = Math.max(0, parseInt(settings.bmBorderWidth, 10) || 0);
        const bc = settings.bmBorderColor || "#1f2937";
        const rad = Math.max(0, parseInt(settings.bmRadius, 10) || 0);
        const bri = parseInt(settings.bmBrightness, 10) ?? 100;
        const con = parseInt(settings.bmContrast, 10) ?? 100;
        const sat = parseInt(settings.bmSaturate, 10) ?? 100;
        const filt = (bri !== 100 || con !== 100 || sat !== 100) ? `filter: brightness(${bri}%) contrast(${con}%) saturate(${sat}%) !important;` : "";
        const coordsMode = settings.bmCoordsMode || "site";
        const coordsCol = settings.bmCoordsColor || "#a0aec0";
        let coordsCss = "";
        if (coordsMode === "hide") coordsCss = `coords, .coordinates, svg.coordinates { display: none !important; opacity: 0 !important; }`;
        else if (coordsMode === "show") coordsCss = `coords, coords coord, .coordinates text, svg.coordinates text { display: flex !important; opacity: 1 !important; color: ${coordsCol} !important; fill: ${coordsCol} !important; }`;
        return `
            .is2d cg-board::before,
            cg-board,
            chess-board,
            wc-chess-board,
            chess-board .board,
            wc-chess-board .board {
                background-image: ${uri} !important;
                background-size: 100% 100% !important;
                border-radius: ${rad}px !important;
                ${filt}
            }
            :host, .cg-wrap, chess-board, wc-chess-board {
                box-sizing: border-box !important;
                border-radius: ${rad}px !important;
                ${bw > 0 ? `border: ${bw}px solid ${bc} !important; overflow: hidden !important;` : ""}
            }
            cg-board square.last-move { background-color: rgba(${lr}, ${lg}, ${lb}, ${lmOp}) !important; }
            chess-board .highlight:not([class*="premove"]):not([style*="244, 42, 50"]):not([style*="#f42a32"]), wc-chess-board .highlight:not([class*="premove"]):not([style*="244, 42, 50"]):not([style*="#f42a32"]) { background-color: ${lmHex} !important; opacity: ${lmOp} !important; }
            cg-board square.check { background: radial-gradient(ellipse at center, rgba(${cr}, ${cg}, ${cb}, 0.92) 0%, rgba(${cr}, ${cg}, ${cb}, 0.35) 55%, rgba(${cr}, ${cg}, ${cb}, 0) 80%) !important; }
            ${coordsCss}
        `;
    },
    apply() {
        const css = this.buildCss();
        const sig = css ? `${settings.bmPreset}|${settings.bmLightColor}|${settings.bmDarkColor}|${settings.bmTexture}|${settings.bmTexStrength}|${settings.bmLastMoveColor}|${settings.bmLastMoveOpacity}|${settings.bmCheckColor}|${settings.bmBorderWidth}|${settings.bmBorderColor}|${settings.bmRadius}|${settings.bmTileBevel}|${settings.bmCoordsMode}|${settings.bmCoordsColor}|${settings.bmBrightness}|${settings.bmContrast}|${settings.bmSaturate}` : "off";
        const targets = [document.head || document.documentElement];
        const b = getActiveBoardEl();
        if (b?.shadowRoot) targets.push(b.shadowRoot);
        for (const root of targets) {
            if (!root) continue;
            let el = root.querySelector("#sf-custom-board-css");
            if (!css) { if (el) el.remove(); continue; }
            if (!el) { el = document.createElement("style"); el.id = "sf-custom-board-css"; root.appendChild(el); }
            if (el.dataset.sig !== sig) { el.dataset.sig = sig; el.textContent = css; }
        }
        this._lastSig = sig;
    },
    sync() {
        if (isUiTargetHidden("studioBoard")) return;
        if (!settings.bmEnabled && this._lastSig === "off") return;
        const b = getActiveBoardEl();
        if (settings.bmEnabled && b?.shadowRoot && !b.shadowRoot.querySelector("#sf-custom-board-css")) this.apply();
        else if (settings.bmEnabled && !document.querySelector("#sf-custom-board-css")) this.apply();
    }
};

const MouseMods = {
    _isDarkHex(hex) {
        const { r, g, b } = hexToRgb(safeHexCol(hex, "#ffffff"));
        return (0.299 * r + 0.587 * g + 0.114 * b) < 120;
    },
    _handSvg(fill, stroke, crease, sw, palmD, creaseD) {
        return `<svg viewBox="0 0 24 24" fill="none"><path d="${palmD}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/><path d="${palmD}" fill="${fill}"/><path d="${creaseD}" stroke="${crease}" stroke-width="1.05" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`;
    },
    getShapeSvg(shape, col, stroke, mode = "normal") {
        const isGrab = mode === "grab";
        const isGrabbing = mode === "grabbing";
        const isDark = this._isDarkHex(col);

        // Custom geometric shapes morph cleanly between idle -> hover (lock) -> drag (clamped grip).
        if (shape === "crosshair") {
            if (isGrabbing) {
                return `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="5.5" stroke="${stroke}" stroke-width="3"/><circle cx="12" cy="12" r="5.5" stroke="${col}" stroke-width="1.7"/><path d="M12 3v4.5M12 16.5v4.5M3 12h4.5M16.5 12h4.5" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round"/><path d="M12 3v4.5M12 16.5v4.5M3 12h4.5M16.5 12h4.5" stroke="${col}" stroke-width="1.7" stroke-linecap="round"/><polygon points="12,9.2 14.8,12 12,14.8 9.2,12" fill="${col}" stroke="${stroke}" stroke-width="0.9"/></svg>`;
            }
            if (isGrab) {
                return `<svg viewBox="0 0 24 24" fill="none"><path d="M7.5 4.5H5.2A1.2 1.2 0 0 0 4 5.7V8M16.5 4.5h2.3A1.2 1.2 0 0 1 20 5.7V8M7.5 19.5H5.2A1.2 1.2 0 0 1 4 18.3V16M16.5 19.5h2.3a1.2 1.2 0 0 0 1.2-1.2V16" stroke="${stroke}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M7.5 4.5H5.2A1.2 1.2 0 0 0 4 5.7V8M16.5 4.5h2.3A1.2 1.2 0 0 1 20 5.7V8M7.5 19.5H5.2A1.2 1.2 0 0 1 4 18.3V16M16.5 19.5h2.3a1.2 1.2 0 0 0 1.2-1.2V16" stroke="${col}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="5" stroke="${stroke}" stroke-width="2.4"/><circle cx="12" cy="12" r="5" stroke="${col}" stroke-width="1.3"/><circle cx="12" cy="12" r="1.9" fill="${col}"/></svg>`;
            }
            return `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="7" stroke="${stroke}" stroke-width="3"/><circle cx="12" cy="12" r="7" stroke="${col}" stroke-width="1.6"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5" stroke="${stroke}" stroke-width="3" stroke-linecap="round"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5" stroke="${col}" stroke-width="1.6" stroke-linecap="round"/><circle cx="12" cy="12" r="1.8" fill="${col}"/></svg>`;
        }
        if (shape === "dot") {
            if (isGrabbing) {
                return `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8.2" stroke="${col}" stroke-width="1.8" stroke-opacity="0.72"/><circle cx="12" cy="12" r="5.4" fill="${col}" stroke="${stroke}" stroke-width="2.2"/></svg>`;
            }
            if (isGrab) {
                return `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9.4" stroke="${stroke}" stroke-width="2.8" stroke-opacity="0.55"/><circle cx="12" cy="12" r="9.4" stroke="${col}" stroke-width="1.4" stroke-opacity="0.88"/><circle cx="12" cy="12" r="5.8" fill="${col}" stroke="${stroke}" stroke-width="2.1"/></svg>`;
            }
            return `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="7.5" fill="${col}" stroke="${stroke}" stroke-width="2.4"/></svg>`;
        }
        if (shape === "ring") {
            if (isGrabbing) {
                return `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="6.2" stroke="${stroke}" stroke-width="4"/><circle cx="12" cy="12" r="6.2" stroke="${col}" stroke-width="2.2"/><circle cx="12" cy="12" r="3.0" fill="${col}" stroke="${stroke}" stroke-width="0.9"/></svg>`;
            }
            if (isGrab) {
                return `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8.5" stroke="${stroke}" stroke-width="4"/><circle cx="12" cy="12" r="8.5" stroke="${col}" stroke-width="2.3"/><path d="M12 1.8v3.2M12 19v3.2M1.8 12h3.2M19 12h3.2" stroke="${stroke}" stroke-width="2.6" stroke-linecap="round"/><path d="M12 1.8v3.2M12 19v3.2M1.8 12h3.2M19 12h3.2" stroke="${col}" stroke-width="1.3" stroke-linecap="round"/><circle cx="12" cy="12" r="2.2" fill="${col}"/></svg>`;
            }
            return `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8" stroke="${stroke}" stroke-width="4"/><circle cx="12" cy="12" r="8" stroke="${col}" stroke-width="2.2"/><circle cx="12" cy="12" r="2.2" fill="${col}"/></svg>`;
        }

        // Hand cursor silhouettes tailored per OS/theme for authentic grab & grabbing transitions.
        if (isGrab || isGrabbing || shape === "hand") {
            const creaseCol = isDark ? "rgba(255,255,255,0.68)" : stroke;
            if (shape === "mac") {
                // Authentic macOS gloved white open hand / closed fist regardless of arrow fill polarity.
                if (isGrabbing) {
                    return this._handSvg(
                        "#ffffff", "#111827", "#111827", "2.3",
                        "M7.4 10.6C7.4 9.2 9.4 9.2 9.5 10.4C9.5 8.8 12.1 8.8 12.1 10.2C12.2 8.7 14.8 8.8 14.8 10.3C14.9 9.2 17.2 9.3 17.2 10.8V14.3C17.2 17.8 14.7 20.1 11.4 20.1H10.5C7.8 20.1 6.0 18.2 5.4 15.6L4.9 13.4C4.6 12.1 6.1 11.4 6.9 12.4L7.4 13.0Z",
                        "M9.5 10.2V13.4M12.1 10.1V13.4M14.8 10.2V13.5M7.4 12.8L7.4 14.3"
                    );
                }
                return this._handSvg(
                    "#ffffff", "#111827", "#111827", "2.2",
                    "M8.4 11.1V5.6C8.4 4.4 10.3 4.4 10.3 5.6V10.0V4.0C10.3 2.8 12.3 2.8 12.3 4.0V9.9V4.4C12.3 3.2 14.3 3.2 14.3 4.4V10.3V6.3C14.3 5.1 16.2 5.1 16.2 6.3V13.5C16.2 17.4 14.0 20.0 10.6 20.0H10.0C7.5 20.0 5.9 18.4 4.9 16.0L3.4 12.5C2.9 11.4 4.3 10.5 5.2 11.4L7.6 13.6V11.1C7.6 10.2 8.4 10.1 8.4 11.1Z",
                    "M10.3 9.8V12.0M12.3 9.7V12.0M14.3 10.1V12.3M7.9 13.3L8.8 14.5"
                );
            }
            if (shape === "linux_adwaita") {
                // Rounded GNOME Adwaita dark hand with crisp thick white halo & subtle grey finger lines.
                if (isGrabbing) {
                    return this._handSvg(
                        col, stroke, "rgba(255,255,255,0.62)", "2.9",
                        "M7.6 10.8C7.6 9.1 9.8 9.0 9.9 10.3C10.1 8.6 12.5 8.6 12.6 10.1C12.8 8.7 15.1 8.8 15.2 10.4C15.5 9.3 17.5 9.5 17.5 11.2V14.7C17.5 18.2 15.0 20.4 11.7 20.4H10.5C7.9 20.4 6.1 18.5 5.3 15.9L4.7 13.7C4.3 12.2 6.0 11.3 6.9 12.5L7.6 13.4Z",
                        "M9.9 10.2V13.6M12.6 10.1V13.6M15.2 10.3V13.7M7.5 13.2L7.7 14.6"
                    );
                }
                return this._handSvg(
                    col, stroke, "rgba(255,255,255,0.62)", "2.8",
                    "M8.0 11.6V6.2C8.0 4.7 10.1 4.7 10.1 6.2V10.4V4.2C10.1 2.7 12.3 2.7 12.3 4.2V10.2V4.7C12.3 3.2 14.5 3.2 14.5 4.7V10.6V6.6C14.5 5.2 16.5 5.2 16.5 6.6V13.8C16.5 17.8 14.2 20.4 10.7 20.4H9.9C7.2 20.4 5.6 18.6 4.7 16.2L3.5 12.9C3.0 11.5 4.6 10.6 5.6 11.7L7.5 13.8Z",
                    "M10.1 10.2V12.6M12.3 10.0V12.5M14.5 10.4V12.7"
                );
            }
            if (shape === "chromeos") {
                // Bold Material / ChromeOS pan & grabbing hand with thick crisp white border.
                if (isGrabbing) {
                    return this._handSvg(
                        col, stroke, "rgba(255,255,255,0.72)", "3.1",
                        "M7.5 11.2C7.5 9.6 9.8 9.6 9.9 10.9C10.0 9.1 12.4 9.1 12.5 10.7C12.6 9.2 15.0 9.2 15.1 10.8C15.2 9.6 17.3 9.8 17.3 11.3V15.4C17.3 18.3 15.2 20.2 12.4 20.2H10.2C7.7 20.2 6.0 18.6 5.3 16.3L4.8 14.1C4.5 12.7 6.1 11.9 6.9 13.0L7.5 13.8Z",
                        "M9.9 10.7V13.9M12.5 10.6V13.9M15.1 10.7V14.0"
                    );
                }
                return this._handSvg(
                    col, stroke, "rgba(255,255,255,0.72)", "3.1",
                    "M8.4 11.4V5.8C8.4 4.5 10.4 4.5 10.4 5.8V10.1V4.0C10.4 2.7 12.4 2.7 12.4 4.0V10.0V4.6C12.4 3.3 14.4 3.3 14.4 4.6V10.5V6.6C14.4 5.3 16.4 5.3 16.4 6.6V14.0C16.4 17.9 14.3 20.2 10.8 20.2H9.9C7.4 20.2 5.7 18.6 4.8 16.1L3.6 12.8C3.2 11.6 4.7 10.8 5.6 11.8L7.6 13.9Z",
                    "M10.4 9.9V12.2M12.4 9.8V12.2M14.4 10.3V12.4"
                );
            }
            // Windows 11 / Windows Dark / Custom Hand: distinct relaxed idle, perked grab, and closed grabbing fist.
            if (isGrabbing) {
                return this._handSvg(
                    col, stroke, creaseCol, shape === "win_dark" ? "2.4" : "2.1",
                    "M7.4 10.7C7.4 9.2 9.6 9.1 9.7 10.4C9.8 8.8 12.2 8.8 12.3 10.3C12.4 8.9 14.8 8.9 14.9 10.4C15.0 9.3 17.1 9.4 17.1 11.0V14.8C17.1 18.0 14.8 20.2 11.7 20.2H10.4C7.7 20.2 5.9 18.4 5.3 15.8L4.8 13.6C4.4 12.2 6.0 11.4 6.9 12.5L7.4 13.2Z",
                    "M9.7 10.2V13.4M12.3 10.1V13.4M14.9 10.2V13.5M7.3 13.0L7.5 14.4"
                );
            }
            if (shape === "hand" && !isGrab) {
                // Relaxed resting open palm when not hovering a piece.
                return this._handSvg(
                    col, stroke, creaseCol, "2.0",
                    "M9.4 11.2V5.0C9.4 3.9 11.2 3.9 11.2 5.0V10.4V4.6C11.2 3.5 13.0 3.5 13.0 4.6V10.5V5.4C13.0 4.3 14.8 4.3 14.8 5.4V11.0V7.2C14.8 6.1 16.5 6.1 16.5 7.2V14.1C16.5 17.8 14.2 20.3 10.9 20.3H9.9C7.5 20.3 5.9 18.7 5.1 16.4L4.2 13.5C3.8 12.4 5.2 11.6 6.1 12.5L8.2 14.4V11.2Z",
                    "M11.2 10.3V12.7M13.0 10.4V12.8M14.8 10.8V13.0"
                );
            }
            return this._handSvg(
                col, stroke, creaseCol, shape === "win_dark" ? "2.4" : "2.0",
                "M8.4 11.2V5.4C8.4 4.2 10.3 4.2 10.3 5.4V10.0V3.8C10.3 2.6 12.3 2.6 12.3 3.8V9.9V4.3C12.3 3.1 14.3 3.1 14.3 4.3V10.4V6.2C14.3 5.0 16.2 5.0 16.2 6.2V13.6C16.2 17.5 14.1 20.2 10.6 20.2H9.9C7.3 20.2 5.7 18.6 4.8 16.1L3.6 12.7C3.2 11.6 4.6 10.7 5.5 11.6L7.6 13.8V11.2Z",
                "M10.3 9.8V12.2M12.3 9.7V12.2M14.3 10.2V12.4M7.7 13.6L8.7 14.8"
            );
        }

        // Authentic OS-specific cursor silhouettes using outer-only fill-over-stroke rendering
        const outerArrow = (d, sw) => `<svg viewBox="0 0 24 24" fill="none"><path d="${d}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/><path d="${d}" fill="${col}"/></svg>`;
        if (shape === "mac") return outerArrow("M5.5 2V17.4L9.2 13.9L11.6 19.6L13.5 18.8L11.1 13.1L16.2 13.0L5.5 2Z", "2.8");
        if (shape === "win_dark") return outerArrow("M4 2L17.4 13.4H10.5L13.5 19.6L11.2 20.7L8.2 14.5L4 18.2V2Z", "2.4");
        if (shape === "linux_adwaita") return outerArrow("M4.5 2.5C4.5 1.85 5.25 1.5 5.75 1.95L17.5 12.1C18.0 12.55 17.75 13.4 17.05 13.5L11.5 14.1L13.9 19.1C14.15 19.6 13.9 20.2 13.4 20.45L12.1 21.05C11.6 21.3 11.0 21.05 10.75 20.55L8.4 15.55L5.7 18.05C5.2 18.5 4.5 18.15 4.5 17.5V2.5Z", "2.6");
        if (shape === "chromeos") return outerArrow("M5.5 2.2L16.6 12.0L11.2 12.8L13.6 18.2L11.6 19.1L9.2 13.7L5.5 17.1V2.2Z", "3.2");
        return outerArrow("M4 2L17.4 13.4H10.5L13.5 19.6L11.2 20.7L8.2 14.5L4 18.2V2Z", "2.2");
    },
    applyStyle(modeOverride = null) {
        const sRoot = state._simCursorShadow;
        const el = state.ui?.simCursor;
        if (!sRoot || !el) return;
        const eff = getEffectiveMouseSettings();
        const hideCur = isOverlayHidden("studioMouse") || eff.mmShape === "hidden";
        const shape = eff.mmShape || "arrow";
        const isMarking = el.classList.contains("marking");
        const mode = modeOverride || (isMarking ? "normal" : (el.classList.contains("dragging") ? "grabbing" : (el.classList.contains("hover-piece") ? "grab" : "normal")));
        const sz = Math.min(40, Math.max(10, parseInt(eff.mmSize, 10) || 20));
        const op = Math.min(100, Math.max(0, parseInt(eff.mmOpacity, 10) ?? 100)) / 100;
        const col = safeHexCol(eff.mmColor, "#ffffff");
        const strk = safeHexCol(eff.mmStroke, "#0d1117");
        const rOn = Boolean(eff.mmRingEnabled);
        const rCol = safeHexCol(eff.mmRingColor, "#58a6ff");
        const rSz = Math.min(36, Math.max(10, parseInt(eff.mmRingSize, 10) || 18));
        const svgWrap = el.querySelector("svg");
        if (hideCur) {
            el.style.opacity = "0";
        } else {
            el.style.opacity = String(op);
            const sig = `${shape}|${mode}|${col}|${strk}`;
            if (el.dataset.msig !== sig) {
                el.dataset.msig = sig;
                const tmp = document.createElement("div");
                tmp.innerHTML = this.getShapeSvg(shape, col, strk, mode);
                const newSvg = tmp.firstElementChild;
                if (svgWrap && newSvg) svgWrap.replaceWith(newSvg);
            }
            const curSvg = el.querySelector("svg");
            if (curSvg) {
                const isCustomGeom = (shape === "crosshair" || shape === "dot" || shape === "ring");
                const isHandPose = !isCustomGeom && (shape === "hand" || mode === "grab" || mode === "grabbing");
                const hotspots = {
                    arrow: [4 / 24, 2 / 24],
                    win_dark: [4 / 24, 2 / 24],
                    mac: [5.5 / 24, 2 / 24],
                    linux_adwaita: [4.5 / 24, 2.5 / 24],
                    chromeos: [5.5 / 24, 2.2 / 24]
                };
                const handHs = mode === "grabbing" ? [11.2 / 24, 13.0 / 24] : [11.0 / 24, 11.8 / 24];
                const renderSz = isHandPose ? Math.round(sz * 1.08) : sz;
                const hs = isHandPose ? handHs : (hotspots[shape] || [4 / 24, 2 / 24]);
                const ox = isCustomGeom ? (renderSz / 2) : (hs[0] * renderSz);
                const oy = isCustomGeom ? (renderSz / 2) : (hs[1] * renderSz);
                curSvg.style.width = `${renderSz}px`;
                curSvg.style.height = `${renderSz}px`;
                curSvg.style.margin = `-${oy.toFixed(2)}px 0 0 -${ox.toFixed(2)}px`;
                curSvg.style.transformOrigin = `${ox.toFixed(2)}px ${oy.toFixed(2)}px`;
            }
        }
        const ring = el.querySelector(".sim-ring");
        if (ring) {
            ring.style.display = (rOn && !hideCur) ? "block" : "none";
            ring.style.width = `${rSz}px`;
            ring.style.height = `${rSz}px`;
            ring.style.left = `-${rSz / 2}px`;
            ring.style.top = `-${rSz / 2}px`;
            ring.style.borderColor = rCol;
            const { r, g, b } = hexToRgb(rCol);
            ring.style.background = `rgba(${r},${g},${b},0.18)`;
        }
        if (eff.mmHandedness === "left") require("../visuals/sim-cursor.js").SimCursor._handSide = -1;
        else if (eff.mmHandedness === "right") require("../visuals/sim-cursor.js").SimCursor._handSide = 1;
        else require("../visuals/sim-cursor.js").SimCursor._handSide = 0;
    },
    _lastTrailPt: null,
    spawnTrail(sRoot, x, y) {
        const eff = getEffectiveMouseSettings();
        if (!eff.mmTrailEnabled || eff.mmShape === "hidden" || isOverlayHidden("studioMouse")) {
            this._lastTrailPt = null;
            return;
        }
        const style = eff.mmTrailStyle || "dots";
        const col = eff.mmTrailColor || "#58a6ff";
        const w = Math.min(12, Math.max(2, parseFloat(eff.mmTrailWidth) || 4));
        const fadeMs = Math.min(650, Math.max(80, parseInt(eff.mmTrailFadeMs, 10) || 260));
        const { r, g, b } = hexToRgb(col);
        const now = performance.now();
        const prev = (this._lastTrailPt && (now - this._lastTrailPt.at) < 140) ? this._lastTrailPt : null;
        this._lastTrailPt = { x, y, at: now };

        const sx = prev ? prev.x : x;
        const sy = prev ? prev.y : y;
        const dist = Math.hypot(x - sx, y - sy);
        const perfScale = (settings.localPerfPreset === "low") ? 1.7 : (settings.localPerfPreset === "high" ? 0.85 : 1.0);
        const stepPx = (style === "ribbon" ? Math.max(2, w * 0.55) : (style === "sparks" ? Math.max(5, w * 1.4) : Math.max(6, w * 1.8))) * perfScale;
        const count = prev ? Math.min(settings.localPerfPreset === "low" ? 4 : 8, Math.max(1, Math.floor(dist / stepPx))) : 1;

        for (let i = 1; i <= count; i++) {
            const t = i / count;
            const px = sx + (x - sx) * t;
            const py = sy + (y - sy) * t;
            const jx = style === "sparks" ? (Math.random() - 0.5) * 4.2 : 0;
            const jy = style === "sparks" ? (Math.random() - 0.5) * 4.2 : 0;
            const dot = document.createElement("div");
            dot.className = "sim-cursor-trail";
            dot.style.left = `${(px + jx).toFixed(1)}px`;
            dot.style.top = `${(py + jy).toFixed(1)}px`;
            dot.style.width = `${style === "ribbon" ? w * 1.35 : w}px`;
            dot.style.height = `${style === "ribbon" ? w * 1.35 : w}px`;
            dot.style.background = `rgba(${r},${g},${b},${style === "ribbon" ? 0.34 : 0.52})`;
            if (style === "sparks") dot.style.boxShadow = `0 0 5px ${col}`;
            dot.style.transition = `opacity ${fadeMs}ms ease, transform ${fadeMs}ms ease`;
            sRoot.appendChild(dot);
            requestAnimationFrame(() => {
                dot.style.opacity = "0";
                dot.style.transform = `translate3d(-50%, -50%, 0) scale(${style === "sparks" ? 1.25 : 0.35})`;
            });
            setTimeout(() => dot.remove(), fadeMs + 30);
        }
    },
    spawnClickRipple(x, y) {
        const eff = getEffectiveMouseSettings();
        const sRoot = state._simCursorShadow;
        if (!sRoot || !eff.mmClickRipple || eff.mmShape === "hidden" || isOverlayHidden("studioMouse")) return;
        const col = eff.mmRingColor || "#58a6ff";
        const rip = document.createElement("div");
        rip.className = "sim-cursor-trail";
        rip.style.left = `${x.toFixed(1)}px`;
        rip.style.top = `${y.toFixed(1)}px`;
        rip.style.width = "14px";
        rip.style.height = "14px";
        rip.style.background = "transparent";
        rip.style.border = `2px solid ${col}`;
        rip.style.opacity = "0.85";
        rip.style.transition = "opacity 0.32s ease, transform 0.32s ease";
        sRoot.appendChild(rip);
        requestAnimationFrame(() => {
            rip.style.opacity = "0";
            rip.style.transform = "translate3d(-50%, -50%, 0) scale(2.2)";
        });
        setTimeout(() => rip.remove(), 340);
    }
};

const SoundMods = {
    _ctx: null,
    ensureCtx() {
        if (!this._ctx) {
            const AC = _pageWin.AudioContext || window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            this._ctx = new AC();
        }
        if (this._ctx.state === "suspended") {
            try { Promise.resolve(this._ctx.resume()).catch(() => {}); } catch (_) {}
        }
        return this._ctx;
    },
    play(evt, packOverride = null) {
        const pack = packOverride || settings.smPack || "off";
        if (pack === "off") return;
        const evMap = {
            move: settings.smEvtMove, capture: settings.smEvtCapture, check: settings.smEvtCheck,
            castle: settings.smEvtCastle, promo: settings.smEvtPromo, start: settings.smEvtStart,
            end: settings.smEvtEnd, lowTime: settings.smEvtLowTime, ready: settings.smEvtBestReady
        };
        if (!packOverride && evMap[evt] === false) return;
        const ctx = this.ensureCtx();
        if (!ctx) return;
        const vol = Math.min(1, Math.max(0, (parseFloat(settings.smVolume) ?? 65) / 100));
        if (vol <= 0) return;
        const pitch = Math.min(1.6, Math.max(0.6, parseFloat(settings.smPitch) || 1.0));
        const warmth = Math.min(9000, Math.max(400, parseFloat(settings.smWarmth) || 4200));
        const rev = Math.min(1, Math.max(0, (parseFloat(settings.smReverb) || 0) / 100));
        const now = ctx.currentTime;
        const master = ctx.createGain();
        const lpf = ctx.createBiquadFilter();
        lpf.type = "lowpass";
        lpf.frequency.setValueAtTime(warmth, now);
        master.gain.setValueAtTime(vol * 0.45, now);
        lpf.connect(master);
        master.connect(ctx.destination);
        let del = null, fb = null;
        if (rev > 0.03) {
            del = ctx.createDelay(0.4);
            fb = ctx.createGain();
            del.delayTime.setValueAtTime(0.065 + rev * 0.08, now);
            fb.gain.setValueAtTime(rev * 0.28, now);
            master.connect(del); del.connect(fb); fb.connect(del); del.connect(ctx.destination);
        }
        setTimeout(() => {
            try { lpf.disconnect(); } catch (_) {}
            try { master.disconnect(); } catch (_) {}
            if (del) try { del.disconnect(); } catch (_) {}
            if (fb) try { fb.disconnect(); } catch (_) {}
        }, rev > 0.03 ? 1600 : 800);
        const tone = (type, f1, f2, dur, gain = 0.6, delay = 0) => {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(Math.max(40, f1 * pitch), now + delay);
            if (f2 && f2 !== f1) osc.frequency.exponentialRampToValueAtTime(Math.max(40, f2 * pitch), now + delay + dur);
            g.gain.setValueAtTime(0.0001, now + delay);
            g.gain.linearRampToValueAtTime(gain, now + delay + 0.004);
            g.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
            osc.connect(g); g.connect(lpf);
            osc.start(now + delay); osc.stop(now + delay + dur + 0.02);
        };
        const noise = (dur, filterHz, gain = 0.35, delay = 0) => {
            const len = Math.max(256, Math.floor(ctx.sampleRate * dur));
            const buf = ctx.createBuffer(1, len, ctx.sampleRate);
            const ch = buf.getChannelData(0);
            for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
            const src = ctx.createBufferSource();
            src.buffer = buf;
            const bp = ctx.createBiquadFilter();
            bp.type = "bandpass";
            bp.frequency.setValueAtTime(filterHz * pitch, now + delay);
            bp.Q.setValueAtTime(2.2, now + delay);
            const g = ctx.createGain();
            g.gain.setValueAtTime(gain, now + delay);
            g.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
            src.connect(bp); bp.connect(g); g.connect(lpf);
            src.start(now + delay);
        };
        if (pack === "wood" || pack === "crisp" || pack === "stone") {
            const base = pack === "stone" ? 135 : (pack === "crisp" ? 260 : 185);
            const nf = pack === "stone" ? 700 : (pack === "crisp" ? 1800 : 1100);
            if (evt === "move") { tone("triangle", base, base * 0.55, 0.065, 0.7); noise(0.045, nf, 0.4); }
            else if (evt === "capture") { tone("triangle", base * 1.4, base * 0.48, 0.09, 0.85); noise(0.07, nf * 1.35, 0.7); }
            else if (evt === "castle") { tone("triangle", base, base * 0.55, 0.06, 0.65); tone("triangle", base * 1.15, base * 0.6, 0.06, 0.65, 0.075); noise(0.04, nf, 0.35, 0.075); }
            else if (evt === "check") { tone("sine", 560, 420, 0.14, 0.55); noise(0.06, nf * 1.5, 0.45); }
            else if (evt === "promo") { tone("triangle", 440, 660, 0.14, 0.6); tone("triangle", 660, 880, 0.16, 0.5, 0.07); }
            else if (evt === "start") { tone("triangle", 330, 440, 0.12, 0.45); tone("triangle", 440, 554, 0.14, 0.45, 0.08); }
            else if (evt === "end") { tone("triangle", 523, 392, 0.18, 0.5); tone("triangle", 392, 261, 0.24, 0.45, 0.12); }
            else if (evt === "lowTime") { tone("sine", 780, 740, 0.07, 0.35); }
            else if (evt === "ready") { tone("sine", 620, 680, 0.05, 0.22); }
        } else if (pack === "lichess" || pack === "tick") {
            const dur = pack === "tick" ? 0.028 : 0.055;
            if (evt === "move") { tone("sine", pack === "tick" ? 950 : 320, 140, dur, 0.55); }
            else if (evt === "capture") { tone("triangle", 460, 110, 0.075, 0.75); noise(0.04, 1500, 0.45); }
            else if (evt === "castle") { tone("sine", 340, 150, 0.05, 0.5); tone("sine", 390, 170, 0.05, 0.5, 0.07); }
            else if (evt === "check") { tone("sawtooth", 580, 380, 0.11, 0.3); }
            else if (evt === "promo") { tone("sine", 523, 1046, 0.15, 0.5); }
            else if (evt === "start") { tone("sine", 440, 587, 0.1, 0.4); }
            else if (evt === "end") { tone("sine", 587, 392, 0.18, 0.45); }
            else if (evt === "lowTime") { tone("sine", 880, 880, 0.06, 0.32); }
            else if (evt === "ready") { tone("sine", 740, 740, 0.035, 0.2); }
        } else if (pack === "mech") {
            if (evt === "move") { tone("square", 210, 95, 0.03, 0.35); noise(0.035, 2400, 0.55); }
            else if (evt === "capture") { tone("square", 290, 85, 0.045, 0.45); noise(0.05, 3100, 0.75); }
            else if (evt === "castle") { noise(0.03, 2400, 0.5); noise(0.03, 2600, 0.5, 0.065); }
            else if (evt === "check") { tone("square", 620, 440, 0.09, 0.35); noise(0.04, 3400, 0.5); }
            else if (evt === "promo") { tone("triangle", 520, 920, 0.12, 0.45); noise(0.04, 2800, 0.45); }
            else { tone("triangle", 400, 520, 0.09, 0.35); }
        } else if (pack === "glass" || pack === "zen") {
            const f = pack === "zen" ? 528 : 1180;
            if (evt === "move") { tone("sine", f, f * 0.98, 0.14, 0.42); }
            else if (evt === "capture") { tone("sine", f * 1.25, f * 1.22, 0.18, 0.5); tone("sine", f * 1.88, f * 1.85, 0.14, 0.25); }
            else if (evt === "castle") { tone("sine", f, f, 0.12, 0.38); tone("sine", f * 1.25, f * 1.25, 0.14, 0.38, 0.08); }
            else if (evt === "check") { tone("sine", f * 1.5, f * 1.12, 0.22, 0.5); }
            else if (evt === "promo") { tone("sine", f, f, 0.12, 0.35); tone("sine", f * 1.5, f * 1.5, 0.18, 0.4, 0.07); }
            else if (evt === "start") { tone("sine", f * 0.75, f, 0.2, 0.38); }
            else if (evt === "end") { tone("sine", f, f * 0.66, 0.26, 0.4); }
            else if (evt === "lowTime") { tone("sine", f * 1.6, f * 1.6, 0.08, 0.28); }
            else if (evt === "ready") { tone("sine", f * 1.12, f * 1.12, 0.06, 0.18); }
        } else if (pack === "bubble") {
            if (evt === "move") { tone("sine", 240, 560, 0.075, 0.55); }
            else if (evt === "capture") { tone("sine", 320, 780, 0.09, 0.65); }
            else if (evt === "castle") { tone("sine", 220, 480, 0.065, 0.5); tone("sine", 270, 590, 0.065, 0.5, 0.075); }
            else if (evt === "check") { tone("sine", 420, 880, 0.12, 0.55); }
            else { tone("sine", 360, 720, 0.11, 0.45); }
        } else if (pack === "retro") {
            if (evt === "move") { tone("square", 330, 220, 0.055, 0.28); }
            else if (evt === "capture") { tone("square", 440, 140, 0.09, 0.34); }
            else if (evt === "castle") { tone("square", 262, 330, 0.06, 0.26); tone("square", 392, 523, 0.07, 0.26, 0.06); }
            else if (evt === "check") { tone("square", 784, 523, 0.12, 0.32); }
            else if (evt === "promo") { tone("square", 440, 880, 0.16, 0.32); }
            else if (evt === "start") { tone("square", 392, 523, 0.09, 0.28); tone("square", 523, 784, 0.12, 0.28, 0.09); }
            else if (evt === "end") { tone("square", 523, 262, 0.22, 0.28); }
            else if (evt === "lowTime") { tone("square", 988, 988, 0.05, 0.22); }
            else if (evt === "ready") { tone("square", 659, 659, 0.035, 0.15); }
        } else if (pack === "synth") {
            if (evt === "move") { tone("triangle", 280, 420, 0.08, 0.48); }
            else if (evt === "capture") { tone("sawtooth", 380, 120, 0.12, 0.35); }
            else if (evt === "castle") { tone("triangle", 260, 390, 0.08, 0.4); tone("triangle", 390, 520, 0.1, 0.4, 0.07); }
            else if (evt === "check") { tone("sawtooth", 640, 480, 0.15, 0.32); }
            else if (evt === "promo") { tone("triangle", 440, 880, 0.18, 0.45); }
            else if (evt === "start") { tone("triangle", 220, 440, 0.16, 0.4); }
            else if (evt === "end") { tone("triangle", 440, 220, 0.22, 0.4); }
            else if (evt === "lowTime") { tone("sine", 820, 620, 0.08, 0.32); }
            else if (evt === "ready") { tone("sine", 540, 720, 0.06, 0.2); }
        }
    }
};

Object.assign(exports, {
    PIECE_PRESETS,
    BOARD_PRESETS,
    MOUSE_PRESETS,
    REALISTIC_MOUSE_PRESETS,
    getEffectiveMouseSettings,
    SOUND_PACKS,
    PieceMods,
    BoardMods,
    MouseMods,
    SoundMods
});
