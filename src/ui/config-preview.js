const { LOCAL_ENGINES, getEngineById } = require("../engines/registry.js");
const { DEFAULT_SETTINGS, settings } = require("../core/state.js");
const { hexToRgb } = require("../core/colors.js");
const { getScriptVersion } = require("../core/config.js");
const {
    MODEL_ONLY_KEYS,
    SITE_KEYS,
    SITE_LAYOUT_FORMATS,
    SITE_LAYOUT_POSITIONS,
    readSavedModelSetting,
    readSiteLayout
} = require("../core/storage.js");
const { PIECE_PRESETS, BOARD_PRESETS, MOUSE_PRESETS, SOUND_PACKS } = require("../features/studio-mods.js");
const { PIECE_SVGS } = require("../features/game-history.js");
const { GRADE_META, CUSTOM_GRADE_DEFS, gradeBadgeInnerHtml } = require("../visuals/grade-promo-visuals.js");
const { OPENING_CATALOG } = require("../chess/openings-repertoire.js");
const { escapeHtml } = require("../i18n/index.js");

const safeCssColor = (val, fb = "#58a6ff") => {
    if (typeof val !== "string") return fb;
    const s = val.trim();
    if (!s || s.length > 64) return fb;
    if (/url\s*\(|[;<>{}]/i.test(s)) return fb;
    if (/^(?:#[0-9a-f]{3,8}|(?:rgba?|hsla?)\(\s*[\d.,%\s]+\)|transparent)$/i.test(s)) return s;
    return fb;
};

const humanizeKey = (k) => String(k || "")
    .replace(/^pm(?=[A-Z])/, "Piece ")
    .replace(/^bm(?=[A-Z])/, "Board ")
    .replace(/^mm(?=[A-Z])/, "Mouse ")
    .replace(/^smEvt(?=[A-Z])/, "Sound Event: ")
    .replace(/^sm(?=[A-Z])/, "Sound ")
    .replace(/^pz(?=[A-Z])/, "Puzzle ")
    .replace(/^adv(?=[A-Z])/, "Adv UI ")
    .replace(/^local(?=[A-Z])/, "Local ")
    .replace(/^panelW_/, "Panel Width (")
    .replace(/^panelH_/, "Panel Height (")
    .replace(/^panelOffsetX_/, "Offset X (")
    .replace(/^panelOffsetY_/, "Offset Y (")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/^./, (c) => c.toUpperCase())
    .replace(/\(([^)]+)$/, "($1)");

const fmtValHtml = (v) => {
    if (typeof v === "boolean") return v ? "On" : "Off";
    if (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v)) {
        const c = safeCssColor(v);
        return `<span class="cpv-swatch" style="background:${c};"></span>${escapeHtml(c)}`;
    }
    if (typeof v === "string" && /^rgba?\(/i.test(v) && safeCssColor(v, "") === v.trim()) {
        return `<span class="cpv-swatch" style="background:${escapeHtml(v.trim())};"></span>${escapeHtml(v.trim())}`;
    }
    if (v === "" || v === null || v === undefined) return "<em>(auto/empty)</em>";
    return escapeHtml(String(v));
};

const TAB_KEYS = {
    main: new Set([
        "engineMode", "depth", "autoFallback", "humanMode", "humanPreset", "humanTimingMode", "humanTimeScale", "skillReduction",
        "openingBook", "forceOpening", "customOpeningChains", "customBookEnabled", "scrambleMode", "scrambleThresholdSec", "scrambleMinDelay", "scrambleMaxDelay",
        "scramblePremoveMode", "flagOppMode", "flagOppThresholdSec", "flagOppMinDelay", "flagOppMaxDelay", "moveKeybind", "uiKeybind", "panelLayout", "compactMode", "streamerMousePreset",
        "moveAudio", "moveAudioMode", "moveAudioStyle", "moveAudioRate", "moveAudioVolume",
        "autoQueue", "autoQueueHumanDelay", "autoQueueDelay", "autoQueueMinDelay", "autoQueueMaxDelay", "autoQueueMaxGames",
        "autoRematch", "autoRematchMode", "autoRematchDelay", "autoRematchDeclineChance", "maxThinkingTime", "searchMoves", "autoRun",
        "streamerMode", "streamerStyle", "streamerHideOverlays", "uiHidden", "hideUiConfirmed", "saveGameHistory",
        "moveGrading", "showMoveExplainer", "gradeDepth", "gradeOrder", "gradeDisplay", "gradeEngine",
        "autoMove", "autoMoveKeybind", "blunderGuard", "autoPremove", "premoveScrambleOnly", "autoHover", "autoAbortLowGames", "autoAbortMinGames",
        "autoDrawEnabled", "playInsufficientDraw", "showEvalBar", "simulateMouse", "simThinkMarkings", "simCuriosity",
        "engineFocus", "maiaFocus", "focusAttack", "focusSafety", "focusSimplify", "focusTolerance",
        "autoSkill", "autoSkillFatigue", "autoSkillEndurance", "autoSkillGoalElo", "autoSkillTcMin", "autoSkillTcSec", "autoSkillTcIncMin", "autoSkillTcIncSec", "autoSkillMin", "autoSkillAvg", "autoSkillMax", "minDelay", "maxDelay", "language",
        "hiddenPanelItems"
    ]),
    visuals: new Set([
        "visualType", "outlineWidth", "arrowOpacity", "arrowWidth", "visualDuration", "visualFadeOut",
        "highlightPersist", "highlightColor", "showPVArrows", "pvDepth", "pvShowNumbers", "pvCustomGradient",
        "pvStartColor", "pvEndColor", "showMultiBest", "multiBestCount", "multiBestBadgeMode",
        "showGhostBoard", "ghostBoardPlies", "ghostBoardOpacity", "showPremoveSuggestion", "pieceDefenseDisplay",
        "showDefenseBoxes", "showThreatArrows", "showPinOverlays", "pinScope", "pieceDefenseSide",
        "showEvalBar", "panelLayout", "compactMode", "panicHideOverlays", "uiPreset", "menuAnimationLevel",
        "menuPosition", "menuOpacity", "themeBg", "themeText", "themeBorder", "themePrimary",
        "fakeTitle", "fakeMembership", "streamerFakeName", "streamerFakeCountry", "streamerFakeAvatar"
    ]),
    studio: new Set(
        Object.keys(DEFAULT_SETTINGS).filter((k) => /^(pm|bm|mm|sm)[A-Z]/.test(k))
    ),
    local: new Set([
        "engineMode", "localModelId", "localPerfPreset", "localServerUrl", "localServerDirect",
        ...MODEL_ONLY_KEYS
    ]),
    adv: new Set([
        "uiPreset", "menuAnimationLevel", "menuOpacity",
        "themeBg", "themeText", "themeBorder", "themePrimary",
        ...Object.keys(DEFAULT_SETTINGS).filter((k) => /^adv[A-Z]/.test(k))
    ]),
    openings: new Set([
        "openingBook", "forceOpening", "customOpeningChains", "customBookEnabled", "playerBookEnabled", "playerBookSite", "playerBookUser",
        "openingToggles", "openingPlayerStats", "customGrades", "blunderGuardGrades", "streamerHideTargets", "hiddenPanelItems"
    ]),
    layout: new Set([
        "menuPosition", "panelLayout", "compactMode", "moveAudio", "moveAudioMode", "moveAudioStyle",
        "moveAudioRate", "moveAudioVolume", "musicTab", "musicGenre", "radioCategory", "ytCategory",
        "musicVolume", "musicLoop", "musicShuffle",
        "pzDepth", "pzAutoMove", "pzSimulateMouse", "pzMoveKeybind", "pzSpeed", "pzBarelyBeat", "pzStopRatingEnabled", "pzStopRating"
    ])
};

const HIDEABLE_LIST = [
    ["verBadge", "Version Badge"], ["hdrStudio", "Studio Button"], ["hdrHistory", "History Button"],
    ["hdrMusic", "Music Button"], ["hdrLang", "Language Button"], ["hdrDiscord", "Discord Button"],
    ["bestMoveCard", "Best Move Card"], ["liveEvalCard", "Live Eval Card"], ["sessionBar", "Session Bar"],
    ["gradeBanner", "Grade Banner"], ["delayLabel", "Delay Label"], ["autoFallback", "Auto-Switch"],
    ["openingBook", "Opening Book"], ["openingsBtn", "Openings Button"],
    ["scrambleMode", "Scramble Mode"], ["engineFocus", "Engine Focus"], ["autoSkill", "Auto-Skill"],
    ["evalBar", "Eval Bar"], ["moveAudio", "Move Audio"], ["uiKeybind", "UI Keybind"],
    ["streamerMode", "Advanced Visuals"], ["analyzeBtn", "Analyze Button"], ["localBtn", "Local Engines Btn"]
];

const STREAMER_TARGET_LIST = [
    ["panel", "Main Panel"], ["tally", "Report Panel"], ["evalBar", "Eval Bar"],
    ["arrows", "Best/PV Arrows"], ["grades", "Move Grades"], ["tactical", "Tactical Overlays"],
    ["ghost", "Ghost Board"], ["studioBoard", "Studio Board/Pieces"], ["studioMouse", "Studio Cursor"],
    ["modals", "Open Modals"]
];

function buildSnapshots(parsed) {
    const curModels = {};
    const nextModels = {};
    for (const eng of LOCAL_ENGINES) {
        curModels[eng.id] = {};
        nextModels[eng.id] = {};
        for (const mk of MODEL_ONLY_KEYS) {
            const cv = readSavedModelSetting(eng.id, mk);
            curModels[eng.id][mk] = cv;
            const ov = parsed.modelSettings?.[eng.id]?.[mk];
            nextModels[eng.id][mk] = ov !== undefined ? ov : cv;
        }
    }

    const curLayout = {};
    const nextLayout = {};
    for (const s of SITE_KEYS) {
        curLayout[s] = readSiteLayout(s);
        nextLayout[s] = { ...curLayout[s], ...(parsed.siteLayout?.[s] || {}) };
    }

    const curSettings = { ...settings };
    const nextSettings = { ...settings };
    for (const k of Object.keys(parsed.settings || {})) {
        nextSettings[k] = parsed.settings[k];
    }

    return {
        current: { settings: curSettings, models: curModels, layout: curLayout },
        next: { settings: nextSettings, models: nextModels, layout: nextLayout }
    };
}

function computeThemeCssVars(s) {
    const bgRaw = safeCssColor(s.themeBg, "rgba(15, 19, 24, 0.94)");
    const isDark = !(bgRaw.includes("245, 247, 250") || bgRaw.includes("246, 248, 250") || bgRaw.includes("255, 255, 255"));
    const acc = safeCssColor(s.advAccentColor, "#58a6ff");
    const rgb = hexToRgb(/^#[0-9a-f]{6}$/i.test(acc) ? acc : "#58a6ff");
    const isAdv = s.uiPreset === "advanced";
    const densMap = {
        ultra:    ["18px", "2px", "4px 6px"],
        compact:  ["22px", "4px", "7px 9px"],
        normal:   ["26px", "6px", "10px 12px"],
        spacious: ["30px", "8px", "12px 14px"]
    };
    const dens = isAdv ? (densMap[s.advDensity] || densMap.normal) : ["26px", "6px", "10px 12px"];
    const rad = isAdv ? Math.min(22, Math.max(6, parseInt(s.advRadius, 10) || 14)) : 14;
    const blur = isAdv ? Math.min(32, Math.max(0, Number.isNaN(parseInt(s.advBlur, 10)) ? 22 : parseInt(s.advBlur, 10))) : 14;
    const glow = isAdv ? Math.min(100, Math.max(0, Number.isNaN(parseInt(s.advGlow, 10)) ? 55 : parseInt(s.advGlow, 10))) / 100 : 0;
    const fs = isAdv ? Math.min(115, Math.max(90, parseInt(s.advFontScale, 10) || 100)) / 100 : 1;
    const cardBg = isDark ? "rgba(255,255,255,0.045)" : "rgba(0,0,0,0.035)";
    const cardB = isDark ? "rgba(255,255,255,0.09)" : "rgba(0,0,0,0.09)";
    const surfAlpha = s.advCardStyle === "elevated" ? (isDark ? 0.88 : 0.92) : (s.advCardStyle === "outlined" ? (isDark ? 0.72 : 0.78) : (isDark ? 0.78 : 0.84));
    const surfBg = isDark ? `rgba(15,19,24,${surfAlpha})` : `rgba(255,255,255,${surfAlpha})`;

    return {
        isDark,
        attrs: `data-ui="${isAdv ? "advanced" : "basic"}" data-card="${escapeHtml(s.advCardStyle || "glass")}" data-hdr="${escapeHtml(s.advHeaderStyle || "gradient")}" data-pill="${escapeHtml(s.advScorePillStyle || "tinted")}" data-grad="${s.advGradientBg === false ? "off" : "on"}" data-compact="${s.compactMode ? "true" : "false"}" data-layout="${escapeHtml(s.panelLayout || "double")}"`,
        style: [
            `--bot-bg:${isDark ? bgRaw : "rgba(255,255,255,0.96)"}`,
            `--bot-t:${isDark ? safeCssColor(s.themeText, "#f0f6fc") : "#111827"}`,
            `--bot-t-sec:${isDark ? "#8b949e" : "#374151"}`,
            `--bot-b:${isDark ? safeCssColor(s.themeBorder, "rgba(255,255,255,0.12)") : "rgba(0,0,0,0.15)"}`,
            `--bot-p:${isDark ? safeCssColor(s.themePrimary, "#2ea043") : "#1a7f37"}`,
            `--bot-primary:${isDark ? safeCssColor(s.themePrimary, "#2ea043") : "#1a7f37"}`,
            `--bot-card-bg:${cardBg}`,
            `--bot-card-b:${cardB}`,
            `--bot-input-bg:${isDark ? "rgba(0,0,0,0.35)" : "#f3f4f6"}`,
            `--bot-track-bg:${isDark ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.14)"}`,
            `--bot-row-h:${dens[0]}`,
            `--bot-gap:${dens[1]}`,
            `--bot-pad:${dens[2]}`,
            `--adv-accent:${acc}`,
            `--adv-accent-rgb:${rgb.r},${rgb.g},${rgb.b}`,
            `--adv-radius:${rad}px`,
            `--adv-radius-sm:${Math.max(4, Math.round(rad * 0.55))}px`,
            `--adv-blur:${blur}px`,
            `--adv-sat:${blur > 0 ? "190%" : "100%"}`,
            `--adv-surface-bg:${surfBg}`,
            `--adv-glow:${glow.toFixed(2)}`,
            `--adv-font-scale:${fs.toFixed(2)}`,
            `--cpv-op:${Math.min(1, Math.max(0.2, Number(s.menuOpacity ?? 0.96))).toFixed(2)}`
        ].join(";")
    };
}

function boardTextureCss(tex, strength) {
    const a = Math.min(1, Math.max(0, (Number(strength) || 0) / 100));
    if (tex === "wood") return `repeating-linear-gradient(11deg, rgba(60,30,10,${(a * 0.22).toFixed(3)}) 0 2px, transparent 2px 7px)`;
    if (tex === "marble") return `radial-gradient(circle at 20% 30%, rgba(255,255,255,${(a * 0.24).toFixed(3)}), transparent 48%), linear-gradient(125deg, rgba(0,0,0,${(a * 0.16).toFixed(3)}) 0 3%, transparent 3% 40%)`;
    if (tex === "metal") return `repeating-linear-gradient(90deg, rgba(255,255,255,${(a * 0.12).toFixed(3)}) 0 1px, transparent 1px 3px)`;
    if (tex === "canvas") return `repeating-linear-gradient(0deg, rgba(0,0,0,${(a * 0.14).toFixed(3)}) 0 1px, transparent 1px 4px), repeating-linear-gradient(90deg, rgba(255,255,255,${(a * 0.08).toFixed(3)}) 0 1px, transparent 1px 4px)`;
    if (tex === "grid") return `linear-gradient(rgba(255,255,255,${(a * 0.18).toFixed(3)}) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,${(a * 0.18).toFixed(3)}) 1px, transparent 1px)`;
    return "none";
}

function stylePieceSvg(pieceKey, s) {
    const raw = PIECE_SVGS[pieceKey] || "";
    if (!raw) return "";
    if (!s.pmEnabled) return raw;
    const isW = pieceKey === pieceKey.toUpperCase();
    const sty = s.pmStyle || "classic";
    const fill = safeCssColor(isW ? s.pmWhiteFill : s.pmBlackFill, isW ? "#ffffff" : "#23272e");
    const stroke = safeCssColor(isW ? s.pmWhiteStroke : s.pmBlackStroke, isW ? "#181b20" : "#0b0d10");
    const mainFill = sty === "outline" ? "none" : fill;
    const mainStroke = sty === "silhouette" ? fill : stroke;
    const scale = Math.min(1.15, Math.max(0.65, (Number(s.pmScale) || 100) / 100));
    const op = Math.min(1, Math.max(0.2, (Number(isW ? s.pmWhiteOpacity : s.pmBlackOpacity) || 100) / 100));
    const shBlur = Math.max(0, Number(s.pmShadowBlur) || 0);
    const shCol = safeCssColor(s.pmShadowColor, "#000000");
    const glow = Math.max(0, Number(isW ? s.pmWhiteGlow : s.pmBlackGlow) || 0);
    const filt = [
        `hue-rotate(${Number(s.pmHue) || 0}deg)`,
        `saturate(${Number(s.pmSaturate ?? 100)}%)`,
        `brightness(${Number(s.pmBrightness ?? 100)}%)`,
        `contrast(${Number(s.pmContrast ?? 100)}%)`,
        shBlur > 0 ? `drop-shadow(0 2px ${shBlur}px ${shCol})` : "",
        glow > 0 ? `drop-shadow(0 0 ${glow}px ${isW ? fill : stroke})` : ""
    ].filter(Boolean).join(" ");
    let out = raw;
    if (isW) {
        out = out.replace(/fill="#ffffff"/gi, `fill="${mainFill}"`).replace(/stroke="#181b20"/gi, `stroke="${mainStroke}"`);
    } else {
        out = out.replace(/fill="#23272e"|fill="#000000"|fill="#181b20"/gi, `fill="${mainFill}"`).replace(/stroke="#eceff4"|stroke="#ffffff"|stroke="#0b0d10"/gi, `stroke="${mainStroke}"`);
    }
    return `<span style="display:inline-flex;width:100%;height:100%;align-items:center;justify-content:center;transform:scale(${scale.toFixed(2)});opacity:${op.toFixed(2)};filter:${filt};">${out}</span>`;
}

const SAMPLE_BOARD_PIECES = {
    "a8": "r", "d8": "q", "e8": "k", "f8": "b", "h8": "r",
    "a7": "p", "b7": "p", "c7": "p", "e7": "b", "f7": "p", "g7": "p", "h7": "p",
    "c6": "n", "f6": "n",
    "d5": "p",
    "e4": "P", "c4": "B",
    "c3": "N", "f3": "N",
    "a2": "P", "b2": "P", "c2": "P", "d2": "P", "f2": "P", "g2": "P", "h2": "P",
    "a1": "R", "d1": "Q", "e1": "K", "f1": "R"
};

function renderMiniBoard(s, { showOverlays = true, compact = false } = {}) {
    const light = s.bmEnabled ? safeCssColor(s.bmLightColor, "#eeeed2") : "#eeeed2";
    const dark = s.bmEnabled ? safeCssColor(s.bmDarkColor, "#769656") : "#769656";
    const texCss = s.bmEnabled ? boardTextureCss(s.bmTexture, s.bmTexStrength) : "none";
    const bw = s.bmEnabled ? Math.min(12, Math.max(0, Number(s.bmBorderWidth) || 0)) : 1;
    const bc = s.bmEnabled ? safeCssColor(s.bmBorderColor, "#1f2937") : "rgba(255,255,255,0.16)";
    const rad = s.bmEnabled ? Math.min(20, Math.max(0, Number(s.bmRadius) || 0)) : 6;
    const lmCol = s.bmEnabled ? safeCssColor(s.bmLastMoveColor, "#f6f669") : "#f6f669";
    const lmOp = s.bmEnabled ? Math.min(1, Math.max(0, (Number(s.bmLastMoveOpacity) ?? 50) / 100)) : 0.4;
    const chkCol = s.bmEnabled ? safeCssColor(s.bmCheckColor, "#e63946") : "#e63946";
    const coordCol = s.bmEnabled ? safeCssColor(s.bmCoordsColor, "#a0aec0") : "#cbd5e1";
    const showCoords = !compact && (!s.bmEnabled || s.bmCoordsMode !== "hide");
    const bevel = s.bmEnabled ? Math.max(0, Number(s.bmTileBevel) || 0) : 0;
    const bFilter = s.bmEnabled
        ? `brightness(${Number(s.bmBrightness ?? 100)}%) contrast(${Number(s.bmContrast ?? 100)}%) saturate(${Number(s.bmSaturate ?? 100)}%)`
        : "none";
    const hl = safeCssColor(s.highlightColor, "#58a6ff");
    const arrowW = Math.min(14, Math.max(2.5, (Number(s.arrowWidth) || 15) * 0.28));
    const arrowOp = Math.min(1, Math.max(0.2, Number(s.arrowOpacity) || 0.85));
    const outW = Math.min(6, Math.max(1, Number(s.outlineWidth) || 2));

    const sqs = [];
    for (let r = 8; r >= 1; r--) {
        for (let f = 0; f < 8; f++) {
            const fileChar = String.fromCharCode(97 + f);
            const key = `${fileChar}${r}`;
            const isLight = (r + f) % 2 === 1;
            const bg = isLight ? light : dark;
            const isLast = key === "e2" || key === "e4";
            const isChk = key === "e8" && s.bmEnabled && s.bmCheckColor;
            const piece = SAMPLE_BOARD_PIECES[key];
            const isDef = showOverlays && s.showDefenseBoxes && (key === "c4" || key === "f3");
            const isThreatBox = showOverlays && s.showDefenseBoxes && key === "d5";
            const bevelCss = bevel > 0 ? `box-shadow:inset 0 1px 0 rgba(255,255,255,${(bevel / 350).toFixed(3)}), inset 0 -1px 0 rgba(0,0,0,${(bevel / 280).toFixed(3)});` : "";
            sqs.push(`
                <div class="cpv-sq" style="background:${bg};background-image:${texCss};${bevelCss}">
                    ${isLast ? `<div style="position:absolute;inset:0;background:${lmCol};opacity:${lmOp.toFixed(2)};pointer-events:none;"></div>` : ""}
                    ${isChk ? `<div style="position:absolute;inset:0;background:radial-gradient(circle, ${chkCol}99 0%, transparent 72%);pointer-events:none;"></div>` : ""}
                    ${isDef ? `<div style="position:absolute;inset:2px;border:2px solid #3fb950;border-radius:3px;background:rgba(63,185,80,0.16);pointer-events:none;"></div>` : ""}
                    ${isThreatBox ? `<div style="position:absolute;inset:2px;border:2px solid #f85149;border-radius:3px;background:rgba(248,81,73,0.18);pointer-events:none;"></div>` : ""}
                    ${showOverlays && s.visualType === "outline" && (key === "f3" || key === "g5") ? `<div style="position:absolute;inset:1px;border:${outW}px solid ${hl};border-radius:3px;opacity:${arrowOp.toFixed(2)};pointer-events:none;z-index:4;"></div>` : ""}
                    ${showCoords && f === 0 ? `<span class="cpv-coord-r" style="color:${coordCol};">${r}</span>` : ""}
                    ${showCoords && r === 1 ? `<span class="cpv-coord-f" style="color:${coordCol};">${fileChar}</span>` : ""}
                    ${piece ? `<div class="cpv-piece">${stylePieceSvg(piece, s)}</div>` : ""}
                </div>
            `);
        }
    }

    const svgArrows = [];
    if (showOverlays) {
        const pt = (sq) => {
            const x = (sq.charCodeAt(0) - 97 + 0.5) * 12.5;
            const y = (8 - parseInt(sq[1], 10) + 0.5) * 12.5;
            return [x, y];
        };
        const addArrow = (from, to, col, w, op, badge = null) => {
            const [x1, y1] = pt(from);
            const [x2, y2] = pt(to);
            const dx = x2 - x1, dy = y2 - y1;
            const len = Math.hypot(dx, dy) || 1;
            const ux = dx / len, uy = dy / len;
            const ex = x2 - ux * 3.8, ey = y2 - uy * 3.8;
            const hx = x2, hy = y2;
            const px = -uy * (w * 1.15), py = ux * (w * 1.15);
            const bx = ex - ux * 0.4, by = ey - uy * 0.4;
            svgArrows.push(`<line x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}" stroke="${col}" stroke-width="${w}" stroke-linecap="round" opacity="${op}"/>`);
            svgArrows.push(`<polygon points="${hx},${hy} ${ex + px},${ey + py} ${ex - px},${ey - py}" fill="${col}" opacity="${op}"/>`);
            if (badge) {
                svgArrows.push(`<circle cx="${x2 - 2}" cy="${y2 - 2}" r="4.5" fill="${badge.bg}" stroke="#fff" stroke-width="0.9"/>`);
                svgArrows.push(`<text x="${x2 - 2}" y="${y2 - 0.5}" text-anchor="middle" fill="#fff" font-size="4.4" font-weight="900">${escapeHtml(badge.txt)}</text>`);
            }
        };
        if (s.visualType === "arrow" || s.visualType === "nativeArrow") {
            const col = s.visualType === "nativeArrow" ? "#3fb950" : hl;
            const mbMode = s.multiBestBadgeMode || "both";
            const badge1 = s.showMultiBest ? { bg: "#81b64c", txt: mbMode === "rank" ? "1" : "★" } : null;
            addArrow("f3", "g5", col, arrowW * 0.6, arrowOp, badge1);
        }
        if (s.showMultiBest) {
            const cnt = Math.min(5, Math.max(1, parseInt(s.multiBestCount, 10) || 3));
            const mbMode = s.multiBestBadgeMode || "both";
            if (cnt >= 2) addArrow("c4", "f7", "#38bdf8", arrowW * 0.46, 0.78, { bg: "#0ea5e9", txt: mbMode === "rank" ? "2" : "!" });
            if (cnt >= 3) addArrow("d2", "d4", "#f59e0b", arrowW * 0.4, 0.72, { bg: "#d97706", txt: mbMode === "rank" ? "3" : "✓" });
            if (cnt >= 4) addArrow("e1", "g1", "#a855f7", arrowW * 0.35, 0.66, { bg: "#7c3aed", txt: "4" });
            if (cnt >= 5) addArrow("c3", "d5", "#ec4899", arrowW * 0.32, 0.6, { bg: "#db2777", txt: "5" });
        }
        if (s.showPVArrows) {
            const pStart = safeCssColor(s.pvStartColor, "#ffff00");
            const pEnd = safeCssColor(s.pvEndColor, "#ff0000");
            addArrow("g5", "f7", pStart, arrowW * 0.38, 0.72);
            addArrow("e8", "f7", pEnd, arrowW * 0.34, 0.66);
        }
        if (s.showThreatArrows) {
            addArrow("d5", "e4", "#f85149", arrowW * 0.38, 0.85);
        }
        if (s.showPinOverlays) {
            svgArrows.push(`<line x1="56.25" y1="6.25" x2="31.25" y2="56.25" stroke="#c084fc" stroke-width="1.8" stroke-dasharray="3 2" opacity="0.9"/>`);
            svgArrows.push(`<circle cx="31.25" cy="56.25" r="4.2" fill="#9333ea" stroke="#e9d5ff" stroke-width="0.9"/>`);
            svgArrows.push(`<text x="31.25" y="57.7" text-anchor="middle" fill="#fff" font-size="4.4" font-weight="900">P</text>`);
        }
    }

    const evalBar = (showOverlays && s.showEvalBar && !compact)
        ? `<div class="cpv-eval-bar"><div class="cpv-eval-fill"></div><span>+1.4</span></div>`
        : "";
    const ghostTag = (showOverlays && s.showGhostBoard && !compact)
        ? `<span class="cpv-ghost-chip">Ghost ${((Number(s.ghostBoardPlies) || 4) / 2).toFixed(1)}m · ${Math.round((Number(s.ghostBoardOpacity) || 0.65) * 100)}%</span>`
        : "";

    return `
        <div class="cpv-board-shell">
            ${evalBar}
            <div class="cpv-board-wrap" style="border:${bw}px solid ${bc};border-radius:${rad}px;filter:${bFilter};">
                <div class="cpv-board">${sqs.join("")}</div>
                ${svgArrows.length ? `<svg class="cpv-board-svg" viewBox="0 0 100 100" preserveAspectRatio="none">${svgArrows.join("")}</svg>` : ""}
                ${ghostTag}
            </div>
        </div>
    `;
}

function renderCursorPreview(s) {
    const col = safeCssColor(s.mmColor, "#ffffff");
    const strk = safeCssColor(s.mmStroke, "#0d1117");
    const sz = Math.min(40, Math.max(10, Number(s.mmSize) || 20));
    const op = Math.min(1, Math.max(0, (Number(s.mmOpacity ?? 100)) / 100));
    const rCol = safeCssColor(s.mmRingColor, "#58a6ff");
    const rSz = Math.min(36, Math.max(10, Number(s.mmRingSize) || 18));
    const tCol = safeCssColor(s.mmTrailColor, "#58a6ff");
    const tW = Math.min(12, Math.max(2, Number(s.mmTrailWidth) || 4));
    const shape = s.mmShape || "arrow";

    let glyph = "";
    if (shape === "crosshair") glyph = `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24"><circle cx="12" cy="12" r="7" fill="none" stroke="${strk}" stroke-width="3"/><circle cx="12" cy="12" r="7" fill="none" stroke="${col}" stroke-width="1.6"/><line x1="12" y1="2" x2="12" y2="22" stroke="${col}" stroke-width="1.6"/><line x1="2" y1="12" x2="22" y2="12" stroke="${col}" stroke-width="1.6"/></svg>`;
    else if (shape === "dot") glyph = `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24"><circle cx="12" cy="12" r="7" fill="${col}" stroke="${strk}" stroke-width="2.2"/></svg>`;
    else if (shape === "ring") glyph = `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="${strk}" stroke-width="4"/><circle cx="12" cy="12" r="8" fill="none" stroke="${col}" stroke-width="2"/></svg>`;
    else if (shape === "hand") glyph = `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24"><path d="M9 11V5a1.5 1.5 0 0 1 3 0v5m0-3a1.5 1.5 0 0 1 3 0v3m0-2a1.5 1.5 0 0 1 3 0v5c0 4-2.5 7-6.5 7S5 17.5 5 14v-3a1.5 1.5 0 0 1 3 0v1" fill="${col}" stroke="${strk}" stroke-width="1.8"/></svg>`;
    else if (shape === "hidden") glyph = `<span style="font-size:10px;font-family:monospace;color:var(--bot-t-sec);padding:2px 6px;border:1px dashed var(--bot-b);border-radius:4px;">hidden</span>`;
    else glyph = `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24"><path d="M4 2l15 10-6.8 1.2L15.6 20l-2.8 1.3-3.4-6.9L4 18.8z" fill="${col}" stroke="${strk}" stroke-width="1.6" stroke-linejoin="round"/></svg>`;

    const arc = Number(s.mmArcMult ?? 1.05);
    const zig = Number(s.mmZigZag ?? 0);
    const handDir = s.mmHandedness === "left" ? -1 : (s.mmHandedness === "neutral" ? 0 : 1);
    const cpY = 48 - handDir * arc * 26;
    const midPath = zig > 0
        ? `M 16 58 Q 62 ${cpY - zig * 0.25}, 115 ${46 + zig * 0.22} T 218 28`
        : `M 16 58 Q 112 ${cpY}, 218 28`;

    const trailEl = s.mmTrailEnabled
        ? (s.mmTrailStyle === "ribbon"
            ? `<path d="${midPath}" fill="none" stroke="${tCol}" stroke-width="${Math.max(1.5, tW * 0.7)}" stroke-linecap="round" opacity="0.65"/>`
            : `<path d="${midPath}" fill="none" stroke="${tCol}" stroke-width="${Math.max(1.5, tW * 0.55)}" stroke-dasharray="${s.mmTrailStyle === "sparks" ? "2 6" : "1 7"}" stroke-linecap="round" opacity="0.78"/>`)
        : "";

    return `
        <div class="cpv-cursor-stage">
            <svg viewBox="0 0 240 80" class="cpv-cursor-svg">
                <path d="${midPath}" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="1.4" stroke-dasharray="4 3"/>
                ${trailEl}
                <circle cx="16" cy="58" r="4" fill="#3fb950" opacity="0.8"/>
                ${s.mmClickRipple ? `<circle cx="218" cy="28" r="14" fill="none" stroke="${rCol}" stroke-width="1.5" opacity="0.55"/>` : ""}
                ${s.mmRingEnabled ? `<circle cx="218" cy="28" r="${(rSz * 0.55).toFixed(1)}" fill="none" stroke="${rCol}" stroke-width="2"/>` : ""}
            </svg>
            <div class="cpv-cursor-glyph" style="opacity:${op.toFixed(2)};">${glyph}</div>
            <div class="cpv-cursor-meta">${escapeHtml(shape)} · ${sz}px · ${Math.round(op * 100)}% · ${Number(s.mmSpeedMult ?? 1).toFixed(2)}x · ${escapeHtml(s.mmHandedness || "right")}</div>
        </div>
    `;
}

function renderSiteWireframe(siteKey, curL, nextL, activeMode) {
    const L = activeMode === "current" ? curL : nextL;
    const label = siteKey === "cg" ? "Lichess" : "Chess.com";
    const vw = 1280, vh = 720;
    const boxFromLayout = (lay, kind) => {
        if (kind === "panel") {
            if (lay.isMini) return { x: lay.pX !== "auto" ? Number(lay.pX) : vw - 332, y: Number(lay.pY) || 12, w: 320, h: 42, lbl: "Mini HUD" };
            const w = parseInt(lay.panelW_double, 10) || 560;
            const h = lay.panelH_double === "auto" ? 480 : (parseInt(lay.panelH_double, 10) || 480);
            const pos = lay.menuPosition || "top-right";
            let x = vw - w - 12, y = 12;
            if (pos === "custom") {
                x = lay.pX === "auto" ? vw - w - 12 : Number(lay.pX) || 12;
                y = Number(lay.pY) || 12;
            } else {
                const ox = Number(lay[`panelOffsetX_${pos}`]);
                const oy = Number(lay[`panelOffsetY_${pos}`]);
                const ex = Number.isFinite(ox) ? ox : 12;
                const ey = Number.isFinite(oy) ? oy : 12;
                x = pos.includes("right") ? vw - w - ex : ex;
                y = pos.includes("bottom") ? vh - h - ey : ey;
            }
            return { x: Math.max(0, Math.min(vw - 80, x)), y: Math.max(0, Math.min(vh - 60, y)), w: Math.min(vw - 16, w), h: Math.min(vh - 16, h), lbl: `Panel (${pos})` };
        }
        const tw = parseInt(lay.tallyW, 10) || 276;
        const th = lay.tallyH === "auto" ? 310 : (parseInt(lay.tallyH, 10) || 310);
        const tx = lay.tallyX === "auto" ? vw - 340 - tw : Number(lay.tallyX) || 12;
        const ty = Number(lay.tallyY) || 64;
        return { x: Math.max(0, Math.min(vw - 60, tx)), y: Math.max(0, Math.min(vh - 50, ty)), w: Math.min(vw - 16, tw), h: Math.min(vh - 16, th), lbl: "Report" };
    };
    const toPct = (b) => `left:${(b.x / vw * 100).toFixed(1)}%;top:${(b.y / vh * 100).toFixed(1)}%;width:${(b.w / vw * 100).toFixed(1)}%;height:${(b.h / vh * 100).toFixed(1)}%;`;
    const curP = boxFromLayout(curL, "panel");
    const nextP = boxFromLayout(nextL, "panel");
    const curT = boxFromLayout(curL, "tally");
    const nextT = boxFromLayout(nextL, "tally");
    const pChanged = JSON.stringify(curP) !== JSON.stringify(nextP);
    const tChanged = JSON.stringify(curT) !== JSON.stringify(nextT);
    const pShow = activeMode === "current" ? curP : nextP;
    const tShow = activeMode === "current" ? curT : nextT;

    return `
        <div class="cpv-wf-card">
            <div class="cpv-wf-head">
                <strong>${label}</strong>
                <span>${escapeHtml(L.menuPosition)} · ${L.isMini ? "Mini HUD" : `${escapeHtml(L.panelW_double)} × ${escapeHtml(L.panelH_double)}`}</span>
            </div>
            <div class="cpv-wf-screen">
                <div class="cpv-wf-board"></div>
                ${pChanged && activeMode === "new" ? `<div class="cpv-wf-ghost" style="${toPct(curP)}"></div>` : ""}
                <div class="cpv-wf-panel ${pChanged ? "cpv-wf-chg" : ""}" style="${toPct(pShow)}"><span>${escapeHtml(pShow.lbl)}</span></div>
                ${tChanged && activeMode === "new" ? `<div class="cpv-wf-ghost" style="${toPct(curT)}"></div>` : ""}
                <div class="cpv-wf-tally ${tChanged ? "cpv-wf-chg" : ""}" style="${toPct(tShow)}"><span>Report</span></div>
            </div>
        </div>
    `;
}

function openConfigPreview({ overlayEl, modalEl, pendingCfg, onApply, onCancel }) {
    if (!overlayEl || !modalEl || !pendingCfg) return;
    const { fileName, parsed, diffs } = pendingCfg;
    const snaps = buildSnapshots(parsed);

    const changedGeneral = new Map();
    const changedModels = new Map();
    const changedLayout = new Map();
    for (const d of diffs) {
        if (d.scope === "general") changedGeneral.set(d.key, d);
        else if (d.scope === "model") changedModels.set(`${d.modelId}:${d.key}`, d);
        else if (d.scope === "layout") changedLayout.set(`${d.site}:${d.key}`, d);
    }

    const tabCount = (tab) => {
        if (tab === "overview" || tab === "all") return diffs.length;
        if (tab === "local") {
            let n = 0;
            for (const k of changedGeneral.keys()) if (TAB_KEYS.local.has(k)) n++;
            return n + changedModels.size;
        }
        if (tab === "layout") {
            let n = 0;
            for (const k of changedGeneral.keys()) if (TAB_KEYS.layout.has(k)) n++;
            return n + changedLayout.size;
        }
        const set = TAB_KEYS[tab];
        if (!set) return 0;
        let n = 0;
        for (const k of changedGeneral.keys()) if (set.has(k)) n++;
        return n;
    };

    const uiState = {
        tab: diffs.length ? "overview" : "main",
        mode: "new",
        highlight: true,
        changedOnly: true,
        filter: ""
    };

    const TABS = [
        ["overview", "Overview"],
        ["main", "Main Panel"],
        ["visuals", "Visuals"],
        ["studio", "Studio"],
        ["local", "Local & Models"],
        ["adv", "Advanced UI"],
        ["openings", "Openings & Grades"],
        ["layout", "Layout & Audio"],
        ["all", "All Changes"]
    ];

    const isChg = (key) => changedGeneral.has(key);
    const chgCls = (key) => (uiState.highlight && isChg(key)) ? " cpv-chg" : "";
    const chgPill = (key) => {
        const d = changedGeneral.get(key);
        if (!d) return "";
        if (d.recordDiff) return `<span class="cpv-delta">${d.recordDiff.length} modified</span>`;
        return `<span class="cpv-delta">${fmtValHtml(d.before)} <b>→</b> ${fmtValHtml(d.after)}</span>`;
    };
    const kvRow = (label, key, valueHtml, extraCls = "") => `
        <div class="cpv-row${chgCls(key)}${extraCls ? " " + extraCls : ""}">
            <div class="cpv-row-top">
                <span class="cpv-row-lbl">${escapeHtml(label)}</span>
                <span class="cpv-row-val">${valueHtml}</span>
            </div>
            ${isChg(key) && uiState.highlight ? chgPill(key) : ""}
        </div>
    `;
    const swRow = (label, key, s) => kvRow(label, key, `<span class="cpv-sw ${s[key] ? "on" : ""}"><span></span></span>`);
    const selRow = (label, key, s) => kvRow(label, key, `<span class="cpv-sel-val">${escapeHtml(String(s[key] ?? ""))}</span>`);
    const numRow = (label, key, s, unit = "") => kvRow(label, key, `<span class="cpv-num-val">${escapeHtml(String(s[key] ?? 0))}${escapeHtml(unit)}</span>`);
    const colRow = (label, key, s) => kvRow(label, key, `<span class="cpv-col-val"><span class="cpv-swatch" style="background:${safeCssColor(s[key])};"></span>${escapeHtml(String(s[key] || ""))}</span>`);
    const rngRow = (label, key, s, min, max, unit = "") => {
        const v = Number(s[key] ?? min);
        const pct = Math.min(100, Math.max(0, ((v - min) / Math.max(0.0001, max - min)) * 100));
        return kvRow(label, key, `<span class="cpv-rng"><span class="cpv-rng-track"><span class="cpv-rng-fill" style="width:${pct.toFixed(1)}%;"></span></span><span>${escapeHtml(String(v))}${escapeHtml(unit)}</span></span>`);
    };

    const renderOverview = (cur, nxt, active) => {
        const themeCur = computeThemeCssVars(cur.settings);
        const themeNxt = computeThemeCssVars(nxt.settings);
        const cats = TABS.filter(([id]) => id !== "overview" && id !== "all").map(([id, lbl]) => {
            const c = tabCount(id);
            return `
                <button type="button" class="cpv-ov-card ${c > 0 ? "has-chg" : ""}" data-cpv-jump="${id}">
                    <span class="cpv-ov-title">${escapeHtml(lbl)}</span>
                    <span class="cpv-ov-count">${c > 0 ? `${c} change${c === 1 ? "" : "s"}` : "No changes"}</span>
                </button>
            `;
        }).join("");
        const swPair = (label, key) => `
            <div class="cpv-theme-cmp-row">
                <span>${escapeHtml(label)}</span>
                <span class="cpv-theme-cmp-vals">
                    <span><i class="cpv-swatch" style="background:${safeCssColor(cur.settings[key])};"></i>${escapeHtml(String(cur.settings[key] || ""))}</span>
                    <b>→</b>
                    <span><i class="cpv-swatch" style="background:${safeCssColor(nxt.settings[key])};"></i>${escapeHtml(String(nxt.settings[key] || ""))}</span>
                </span>
            </div>
        `;
        return `
            <div class="cpv-ov-grid">
                <div class="cpv-ov-left">
                    <div class="cpv-section-h">Changes by UI Surface</div>
                    <div class="cpv-ov-cards">${cats}</div>
                    <div class="cpv-section-h" style="margin-top:8px;">Visual Signature (Current → New)</div>
                    <div class="cpv-card">
                        ${swPair("Theme Background", "themeBg")}
                        ${swPair("Primary Color", "themePrimary")}
                        ${swPair("Adv Accent", "advAccentColor")}
                        ${swPair("Highlight Color", "highlightColor")}
                        ${swPair("Piece White / Black", "pmWhiteFill")}
                        ${swPair("Board Light / Dark", "bmLightColor")}
                    </div>
                </div>
                <div class="cpv-ov-right">
                    <div class="cpv-section-h">Live Preview Snapshot (${uiState.mode === "new" ? "NEW" : "CURRENT"})</div>
                    <div class="cpv-ov-board-box">${renderMiniBoard(active.settings, { showOverlays: true })}</div>
                    <div class="cpv-card cpv-mini-theme-pair">
                        <div class="cpv-mini-theme" ${themeCur.attrs} style="${themeCur.style}">
                            <div class="cpv-mt-hdr"><span>Current</span><span class="cpv-score-pill">+0.8</span></div>
                            <div class="cpv-mt-body">${escapeHtml(cur.settings.panelLayout)} · ${escapeHtml(cur.settings.uiPreset)} · ${escapeHtml(cur.settings.advCardStyle)}</div>
                        </div>
                        <div class="cpv-mini-theme" ${themeNxt.attrs} style="${themeNxt.style}">
                            <div class="cpv-mt-hdr"><span>New Config</span><span class="cpv-score-pill">+0.8</span></div>
                            <div class="cpv-mt-body">${escapeHtml(nxt.settings.panelLayout)} · ${escapeHtml(nxt.settings.uiPreset)} · ${escapeHtml(nxt.settings.advCardStyle)}</div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    };

    const renderMainPanel = (active) => {
        const s = active.settings;
        const th = computeThemeCssVars(s);
        const hm = s.hiddenPanelItems || {};
        const hidCls = (id) => hm[id] ? " cpv-item-hidden" : "";
        const hidTag = (id) => hm[id] ? `<span class="cpv-hid-badge">HIDDEN</span>` : "";
        const opOnCount = OPENING_CATALOG.reduce((acc, op) => {
            const tg = s.openingToggles?.[op.id];
            return { w: acc.w + (!tg || tg.w !== false ? 1 : 0), b: acc.b + (!tg || tg.b !== false ? 1 : 0) };
        }, { w: 0, b: 0 });
        return `
            <div class="cpv-stage-wrap">
                <div class="cpv-mock-panel" ${th.attrs} style="${th.style};opacity:var(--cpv-op);">
                    <div class="cpv-mp-hdr">
                        <div style="display:flex;align-items:center;gap:6px;">
                            <span class="cpv-live-dot"></span>
                            <span class="cpv-icon-box">▼</span>
                            <span class="cpv-ver-pill${hidCls("verBadge")}">${escapeHtml(parsed.meta?.version || getScriptVersion())}${hidTag("verBadge")}</span>
                        </div>
                        <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end;">
                            <span class="cpv-hdr-btn">Visuals</span>
                            <span class="cpv-hdr-btn${hidCls("hdrStudio")}">Studio${hidTag("hdrStudio")}</span>
                            <span class="cpv-hdr-btn${hidCls("hdrHistory")}">Hist${hidTag("hdrHistory")}</span>
                            <span class="cpv-hdr-btn${hidCls("hdrMusic")}">Mus${hidTag("hdrMusic")}</span>
                            <span class="cpv-hdr-btn${hidCls("hdrLang")}">${escapeHtml((s.language || "en").toUpperCase())}${hidTag("hdrLang")}</span>
                            <span class="cpv-hdr-btn${hidCls("hdrDiscord")}">DC${hidTag("hdrDiscord")}</span>
                        </div>
                    </div>
                    <div class="cpv-mp-body">
                        <div class="cpv-mp-heroes">
                            <div class="cpv-hero${hidCls("bestMoveCard")}"><span>BEST MOVE ${hidTag("bestMoveCard")}</span><strong>Ng5</strong></div>
                            <div class="cpv-hero${hidCls("liveEvalCard")}"><span>LIVE EVAL ${hidTag("liveEvalCard")}</span><strong class="cpv-score-pill">+1.4</strong></div>
                        </div>
                        <div class="cpv-mp-cols">
                            <div class="cpv-mp-col">
                                <div class="cpv-section-h">Engine Mode</div>
                                ${selRow("Engine Mode", "engineMode", s)}
                                ${swRow("Auto-Switch", "autoFallback", s)}
                                ${swRow("Auto-Analyze", "autoRun", s)}
                                ${selRow("Engine Focus", "engineFocus", s)}
                                ${selRow("Maia-3 Human Focus", "maiaFocus", s)}
                                ${rngRow("Focus Attack", "focusAttack", s, 0, 100)}
                                ${rngRow("Focus Safety", "focusSafety", s, 0, 100)}
                                ${rngRow("Focus Simplify", "focusSimplify", s, 0, 100)}
                                ${rngRow("Max Risk (cp)", "focusTolerance", s, 10, 100)}
                                ${swRow("Auto-Skill", "autoSkill", s)}
                                ${swRow("Fatigue", "autoSkillFatigue", s)}
                                ${rngRow("Endurance", "autoSkillEndurance", s, 0, 100, "%")}
                                ${kvRow("Auto-Skill Clock", "autoSkillTcMin", `<span>${s.autoSkillTcMin ?? 1}m ${s.autoSkillTcSec ?? 0}s + ${s.autoSkillTcIncMin ?? 0}m ${s.autoSkillTcIncSec ?? 0}s</span>`)}
                                ${kvRow("Auto-Skill Elo", "autoSkillAvg", `<span>${s.autoSkillMin} – <b>${s.autoSkillAvg}</b> – ${s.autoSkillMax}</span>`)}
                                ${swRow("Opening Book", "openingBook", s)}
                                ${swRow("Force Selected Opening", "forceOpening", s)}
                                ${kvRow("Openings", "openingToggles", `<span>${opOnCount.w}W / ${opOnCount.b}B</span>`)}
                                ${swRow("Insuff. Draw Aim", "playInsufficientDraw", s)}
                                ${swRow("Move Grading", "moveGrading", s)}
                                ${swRow("Move Explainer", "showMoveExplainer", s)}
                                ${numRow("Grading Depth", "gradeDepth", s)}
                                ${selRow("Grading Order", "gradeOrder", s)}
                                ${selRow("Grade Display", "gradeDisplay", s)}
                                ${selRow("Grading Engine", "gradeEngine", s)}
                                ${swRow("Blunder Guard", "blunderGuard", s)}
                                ${swRow("Evaluation Bar", "showEvalBar", s)}
                                ${swRow("Move Audio (TTS)", "moveAudio", s)}
                                ${selRow("Speak Mode", "moveAudioMode", s)}
                                ${selRow("Audio Style", "moveAudioStyle", s)}
                                ${rngRow("Audio Speed", "moveAudioRate", s, 0.7, 1.6, "x")}
                                ${rngRow("Audio Volume", "moveAudioVolume", s, 0.1, 1.0)}
                            </div>
                            <div class="cpv-mp-col">
                                <div class="cpv-section-h">Features</div>
                                ${swRow("Auto-Move", "autoMove", s)}
                                ${kvRow("Auto-Move Key", "autoMoveKeybind", `<span class="cpv-kbd">${escapeHtml(s.autoMoveKeybind || "None")}</span>`)}
                                ${kvRow("Manual Move Key", "moveKeybind", `<span class="cpv-kbd">${escapeHtml(s.moveKeybind || "None")}</span>`)}
                                ${swRow("Simulate Mouse", "simulateMouse", s)}
                                ${swRow("Thinking Markings", "simThinkMarkings", s)}
                                ${swRow("Profile Curiosity", "simCuriosity", s)}
                                ${swRow("Premove", "autoPremove", s)}
                                ${swRow("Premove Scramble Only", "premoveScrambleOnly", s)}
                                ${swRow("Piece Hovering", "autoHover", s)}
                                ${swRow("Human Timing", "humanMode", s)}
                                ${selRow("Human Profile", "humanPreset", s)}
                                ${rngRow("Time Scale", "humanTimeScale", s, 0.25, 2.5, "x")}
                                ${rngRow("Skill Reduction", "skillReduction", s, 0, 100, "%")}
                                ${kvRow("Delay Window", "minDelay", `<span>${s.minDelay}s – ${s.maxDelay}s</span>`)}
                                ${swRow("Scramble Mode", "scrambleMode", s)}
                                ${numRow("Scramble Below (s)", "scrambleThresholdSec", s, "s")}
                                ${kvRow("Scramble Speed", "scrambleMinDelay", `<span>${s.scrambleMinDelay}s – ${s.scrambleMaxDelay}s</span>`)}
                                ${selRow("Scramble Premove", "scramblePremoveMode", s)}
                                ${swRow("Flag Opponent", "flagOppMode", s)}
                                ${numRow("Flag Below (s)", "flagOppThresholdSec", s, "s")}
                                ${kvRow("Flag Spam Speed", "flagOppMinDelay", `<span>${s.flagOppMinDelay}s – ${s.flagOppMaxDelay}s</span>`)}
                                ${swRow("Auto-Queue", "autoQueue", s)}
                                ${swRow("Human Delay", "autoQueueHumanDelay", s)}
                                ${kvRow("Queue Delay", "autoQueueMinDelay", `<span>${s.autoQueueMinDelay}s – ${s.autoQueueMaxDelay}s</span>`)}
                                ${numRow("Stop After (games)", "autoQueueMaxGames", s)}
                                ${swRow("Auto-Rematch", "autoRematch", s)}
                                ${selRow("Rematch Mode", "autoRematchMode", s)}
                                ${numRow("Rematch Delay", "autoRematchDelay", s, "s")}
                                ${rngRow("Decline Chance", "autoRematchDeclineChance", s, 0, 100, "%")}
                                ${swRow("Auto-Abort Low Games", "autoAbortLowGames", s)}
                                ${numRow("Min Games Threshold", "autoAbortMinGames", s)}
                                ${swRow("Auto-Draw (Unwinnable)", "autoDrawEnabled", s)}
                                ${swRow("Advanced Visuals", "streamerMode", s)}
                                ${selRow("Privacy Style", "streamerStyle", s)}
                                ${selRow("Realistic Mouse", "streamerMousePreset", s)}
                                ${swRow("Hide Overlays", "streamerHideOverlays", s)}
                                ${kvRow("Toggle UI Key", "uiKeybind", `<span class="cpv-kbd">${escapeHtml(s.uiKeybind || "Alt+H")}</span>`)}
                            </div>
                        </div>
                        <div class="cpv-mp-actions">
                            <div class="cpv-mp-btn primary${hidCls("analyzeBtn")}">Analyze Position ${hidTag("analyzeBtn")}</div>
                            <div class="cpv-mp-btn${hidCls("localBtn")}">Local Engines ${hidTag("localBtn")}</div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    };

    const renderVisuals = (active) => {
        const s = active.settings;
        return `
            <div class="cpv-two-col">
                <div class="cpv-col">
                    <div class="cpv-section-h">Live Board &amp; Overlay Preview</div>
                    ${renderMiniBoard(s, { showOverlays: true })}
                    <div class="cpv-card">
                        <div class="cpv-section-h">Highlight Color</div>
                        ${colRow("Highlight Color", "highlightColor", s)}
                        ${colRow("PV Start Color", "pvStartColor", s)}
                        ${colRow("PV End Color", "pvEndColor", s)}
                        ${swRow("PV Custom Gradient", "pvCustomGradient", s)}
                        ${numRow("PV Depth", "pvDepth", s)}
                    </div>
                </div>
                <div class="cpv-col">
                    <div class="cpv-card">
                        <div class="cpv-section-h">Board Highlights</div>
                        ${selRow("Style Mode", "visualType", s)}
                        ${rngRow("Outline Width", "outlineWidth", s, 1, 6, "px")}
                        ${swRow("Show Best Line (PV)", "showPVArrows", s)}
                        ${swRow("Show Multi-Best", "showMultiBest", s)}
                        ${rngRow("Multi-Best Count", "multiBestCount", s, 1, 5)}
                        ${selRow("Arrow Labels", "multiBestBadgeMode", s)}
                        ${swRow("Hover Ghost Board", "showGhostBoard", s)}
                        ${rngRow("Ghost Lookahead", "ghostBoardPlies", s, 2, 6, " plies")}
                        ${rngRow("Ghost Opacity", "ghostBoardOpacity", s, 0.25, 0.9)}
                        ${swRow("Suggested Premove Arrow", "showPremoveSuggestion", s)}
                        ${rngRow("Arrow Width", "arrowWidth", s, 8, 45)}
                        ${rngRow("Arrow Opacity", "arrowOpacity", s, 0.2, 1)}
                        ${rngRow("Fade Duration", "visualDuration", s, 0, 5, "s")}
                        ${swRow("Smooth Fade Out", "visualFadeOut", s)}
                        ${swRow("Persist Until Move", "highlightPersist", s)}
                    </div>
                    <div class="cpv-card">
                        <div class="cpv-section-h">Tactical Overlays &amp; Appearance</div>
                        ${selRow("Highlight Side", "pieceDefenseSide", s)}
                        ${swRow("Defense Boxes", "showDefenseBoxes", s)}
                        ${swRow("Threat Arrows", "showThreatArrows", s)}
                        ${swRow("Pin Rays & Badges", "showPinOverlays", s)}
                        ${selRow("Pin Scope", "pinScope", s)}
                        ${selRow("Panel Format", "panelLayout", s)}
                        ${swRow("Compact Height", "compactMode", s)}
                        ${swRow("Panic Hides Overlays", "panicHideOverlays", s)}
                        ${selRow("Menu Animations", "menuAnimationLevel", s)}
                        ${rngRow("Glass Opacity", "menuOpacity", s, 0.2, 1)}
                        ${selRow("Fake Title", "fakeTitle", s)}
                        ${selRow("Fake Badge", "fakeMembership", s)}
                        ${kvRow("Display Name", "streamerFakeName", `<span>${escapeHtml(s.streamerFakeName || "(real)")}</span>`)}
                        ${selRow("Country Flag", "streamerFakeCountry", s)}
                        ${kvRow("Fake Avatar", "streamerFakeAvatar", `<span>${s.streamerFakeAvatar ? "Custom" : "(real)"}</span>`)}
                    </div>
                </div>
            </div>
        `;
    };

    const renderStudio = (active) => {
        const s = active.settings;
        const pLbl = PIECE_PRESETS[s.pmPreset]?.label || s.pmPreset;
        const bLbl = BOARD_PRESETS[s.bmPreset]?.label || s.bmPreset;
        const mLbl = MOUSE_PRESETS[s.mmPreset]?.label || s.mmPreset;
        const sLbl = SOUND_PACKS.find((p) => p.id === s.smPack)?.label || s.smPack;
        return `
            <div class="cpv-two-col">
                <div class="cpv-col">
                    <div class="cpv-section-h">Live Board &amp; Pieces (${escapeHtml(bLbl)} / ${escapeHtml(pLbl)})</div>
                    ${renderMiniBoard(s, { showOverlays: false })}
                    <div class="cpv-card">
                        <div class="cpv-section-h">Pieces</div>
                        ${swRow("Enable Custom Pieces", "pmEnabled", s)}
                        ${kvRow("Preset", "pmPreset", `<span>${escapeHtml(pLbl)}</span>`)}
                        ${selRow("Render Style", "pmStyle", s)}
                        ${colRow("White Fill", "pmWhiteFill", s)}
                        ${colRow("White Stroke", "pmWhiteStroke", s)}
                        ${colRow("Black Fill", "pmBlackFill", s)}
                        ${colRow("Black Stroke", "pmBlackStroke", s)}
                        ${rngRow("Scale", "pmScale", s, 65, 115, "%")}
                        ${rngRow("White Opacity", "pmWhiteOpacity", s, 20, 100, "%")}
                        ${rngRow("Black Opacity", "pmBlackOpacity", s, 20, 100, "%")}
                        ${rngRow("Shadow Blur", "pmShadowBlur", s, 0, 20, "px")}
                        ${colRow("Shadow Color", "pmShadowColor", s)}
                        ${rngRow("White Glow", "pmWhiteGlow", s, 0, 16)}
                        ${rngRow("Black Glow", "pmBlackGlow", s, 0, 16)}
                        ${rngRow("Hue", "pmHue", s, 0, 360, "°")}
                        ${rngRow("Sat / Bright / Contrast", "pmSaturate", s, 0, 200, "%")}
                        ${numRow("Slide Speed (-1 = Site)", "pmAnimMs", s, "ms")}
                    </div>
                </div>
                <div class="cpv-col">
                    <div class="cpv-section-h">Live Cursor &amp; Physics (${escapeHtml(mLbl)})</div>
                    ${renderCursorPreview(s)}
                    <div class="cpv-card">
                        <div class="cpv-section-h">Board</div>
                        ${swRow("Enable Custom Board", "bmEnabled", s)}
                        ${kvRow("Preset", "bmPreset", `<span>${escapeHtml(bLbl)}</span>`)}
                        ${colRow("Light Squares", "bmLightColor", s)}
                        ${colRow("Dark Squares", "bmDarkColor", s)}
                        ${selRow("Texture", "bmTexture", s)}
                        ${rngRow("Texture Strength", "bmTexStrength", s, 0, 100, "%")}
                        ${colRow("Last-Move Color", "bmLastMoveColor", s)}
                        ${rngRow("Last-Move Opacity", "bmLastMoveOpacity", s, 0, 100, "%")}
                        ${colRow("Check Color", "bmCheckColor", s)}
                        ${rngRow("Border Width", "bmBorderWidth", s, 0, 12, "px")}
                        ${colRow("Border Color", "bmBorderColor", s)}
                        ${rngRow("Corner Radius", "bmRadius", s, 0, 20, "px")}
                        ${rngRow("Tile Bevel", "bmTileBevel", s, 0, 100, "%")}
                        ${selRow("Coords Mode", "bmCoordsMode", s)}
                        ${colRow("Coords Color", "bmCoordsColor", s)}
                    </div>
                    <div class="cpv-card">
                        <div class="cpv-section-h">Mouse &amp; Sounds (${escapeHtml(sLbl)})</div>
                        ${kvRow("Mouse Preset", "mmPreset", `<span>${escapeHtml(mLbl)}</span>`)}
                        ${selRow("Shape", "mmShape", s)}
                        ${rngRow("Size", "mmSize", s, 10, 40, "px")}
                        ${rngRow("Opacity", "mmOpacity", s, 0, 100, "%")}
                        ${swRow("Drag Ring", "mmRingEnabled", s)}
                        ${swRow("Cursor Trail", "mmTrailEnabled", s)}
                        ${swRow("Click Ripple", "mmClickRipple", s)}
                        ${rngRow("Speed Mult", "mmSpeedMult", s, 0.4, 2.5, "x")}
                        ${rngRow("Arc Mult", "mmArcMult", s, 0, 2)}
                        ${rngRow("Overshoot %", "mmOvershootRate", s, 0, 100, "%")}
                        ${rngRow("Zig-Zag %", "mmZigZag", s, 0, 100, "%")}
                        ${kvRow("Sound Pack", "smPack", `<span>${escapeHtml(sLbl)}</span>`)}
                        ${rngRow("Volume", "smVolume", s, 0, 100, "%")}
                        ${rngRow("Pitch", "smPitch", s, 0.6, 1.6, "x")}
                        <div class="cpv-chip-grid">
                            ${["Move", "Capture", "Check", "Castle", "Promo", "Start", "End", "LowTime", "BestReady"].map((ev) => {
                                const k = `smEvt${ev}`;
                                return `<span class="cpv-chip ${s[k] ? "on" : ""}${chgCls(k)}">${ev}: ${s[k] ? "On" : "Off"}</span>`;
                            }).join("")}
                        </div>
                    </div>
                </div>
            </div>
        `;
    };

    const renderLocal = (active) => {
        const s = active.settings;
        const modelsHtml = LOCAL_ENGINES.map((eng) => {
            const vals = active.models[eng.id] || {};
            const isAct = s.localModelId === eng.id;
            const rows = Array.from(MODEL_ONLY_KEYS).filter((mk) => {
                if (eng.format === "onnx") return mk.startsWith("localMaia");
                return !mk.startsWith("localMaia") && (
                    (mk === "localHashMB" && eng.hasHash) ||
                    (mk === "localMoveOverhead" && eng.hasMoveOverhead) ||
                    (mk === "localSkillLevel" && eng.hasSkillLevel) ||
                    ((mk === "localLimitStrength" || mk === "localElo") && eng.hasNNUE) ||
                    (mk === "localShowWDL" && eng.hasWDL) ||
                    (mk === "localMinThinkTime" && eng.hasMinThink) ||
                    (mk === "localSlowMover" && eng.hasSlowMover) ||
                    (mk === "localContempt" && eng.hasContempt)
                );
            }).map((mk) => {
                const d = changedModels.get(`${eng.id}:${mk}`);
                const ch = Boolean(d && uiState.highlight);
                return `
                    <div class="cpv-row${ch ? " cpv-chg" : ""}">
                        <div class="cpv-row-top">
                            <span class="cpv-row-lbl">${escapeHtml(humanizeKey(mk))}</span>
                            <span class="cpv-row-val">${fmtValHtml(vals[mk])}</span>
                        </div>
                        ${ch ? `<span class="cpv-delta">${fmtValHtml(d.before)} <b>→</b> ${fmtValHtml(d.after)}</span>` : ""}
                    </div>
                `;
            }).join("");
            const hasAnyChg = Array.from(changedModels.keys()).some((k) => k.startsWith(`${eng.id}:`));
            return `
                <div class="cpv-card cpv-model-card${isAct ? " is-active" : ""}${hasAnyChg && uiState.highlight ? " cpv-card-chg" : ""}">
                    <div class="cpv-section-h" style="margin-bottom:4px;">
                        <span>${escapeHtml(eng.label)}</span>
                        ${isAct ? `<span class="cpv-badge-active">ACTIVE</span>` : ""}
                    </div>
                    ${rows}
                </div>
            `;
        }).join("");
        return `
            <div class="cpv-card" style="margin-bottom:10px;">
                <div class="cpv-section-h">Global Engine Configuration</div>
                ${selRow("Engine Mode", "engineMode", s)}
                ${kvRow("Active Model", "localModelId", `<span>${escapeHtml(getEngineById(s.localModelId).label)}</span>`)}
                ${selRow("Performance Preset", "localPerfPreset", s)}
                ${kvRow("Shared Folder URL", "localServerUrl", `<span style="font-family:monospace;">${escapeHtml(s.localServerUrl || "(none)")}</span>`)}
                ${swRow("Stream Direct", "localServerDirect", s)}
            </div>
            <div class="cpv-model-grid">${modelsHtml}</div>
        `;
    };

    const renderAdv = (cur, nxt) => {
        const curTh = computeThemeCssVars(cur.settings);
        const nxtTh = computeThemeCssVars(nxt.settings);
        const s = uiState.mode === "current" ? cur.settings : nxt.settings;
        const previewCard = (lbl, th, cfg) => `
            <div class="cpv-adv-showcase" ${th.attrs} style="${th.style}">
                <div class="cpv-adv-sh-hdr"><span>${lbl}</span><span class="cpv-score-pill">+2.1</span></div>
                <div class="cpv-adv-sh-hero"><div><small>BEST MOVE</small><strong>Bxf7+</strong></div><div><small>STYLE</small><strong>${escapeHtml(cfg.advCardStyle)}</strong></div></div>
                <div class="cpv-adv-sh-btn">Primary Action Button</div>
                <div style="font-size:10px;opacity:0.75;font-family:monospace;">${escapeHtml(cfg.uiPreset)} · r:${cfg.advRadius}px · blur:${cfg.advBlur}px · glow:${cfg.advGlow}% · ${escapeHtml(cfg.advDensity)}</div>
            </div>
        `;
        return `
            <div class="cpv-two-col">
                <div class="cpv-col">
                    ${previewCard("Current Theme", curTh, cur.settings)}
                    ${previewCard("New Config Theme", nxtTh, nxt.settings)}
                </div>
                <div class="cpv-col">
                    <div class="cpv-card">
                        <div class="cpv-section-h">Theme &amp; Advanced UI Controls</div>
                        ${selRow("UI Style", "uiPreset", s)}
                        ${selRow("Menu Animations", "menuAnimationLevel", s)}
                        ${colRow("Theme Background", "themeBg", s)}
                        ${colRow("Theme Text", "themeText", s)}
                        ${colRow("Theme Border", "themeBorder", s)}
                        ${colRow("Theme Primary", "themePrimary", s)}
                        ${rngRow("Glass Opacity", "menuOpacity", s, 0.2, 1)}
                        ${colRow("Accent Color", "advAccentColor", s)}
                        ${selRow("Card Style", "advCardStyle", s)}
                        ${swRow("Mesh Gradient BG", "advGradientBg", s)}
                        ${rngRow("Corner Radius", "advRadius", s, 6, 22, "px")}
                        ${rngRow("Backdrop Blur", "advBlur", s, 0, 32, "px")}
                        ${rngRow("Accent Glow", "advGlow", s, 0, 100, "%")}
                        ${selRow("Row Density", "advDensity", s)}
                        ${rngRow("Text Scale", "advFontScale", s, 90, 115, "%")}
                        ${selRow("Header Style", "advHeaderStyle", s)}
                        ${selRow("Score Pill Style", "advScorePillStyle", s)}
                        ${swRow("Micro-Animations", "advAnimations", s)}
                    </div>
                </div>
            </div>
        `;
    };

    const renderOpenings = (cur, nxt, active) => {
        const s = active.settings;
        const ps = s.openingPlayerStats;
        const opRows = OPENING_CATALOG.map((op) => {
            const ct = cur.settings.openingToggles?.[op.id];
            const nt = nxt.settings.openingToggles?.[op.id];
            const at = s.openingToggles?.[op.id];
            const cw = ct ? ct.w !== false : true, cb = ct ? ct.b !== false : true;
            const nw = nt ? nt.w !== false : true, nb = nt ? nt.b !== false : true;
            const aw = at ? at.w !== false : true, ab = at ? at.b !== false : true;
            const ch = cw !== nw || cb !== nb;
            return { op, aw, ab, ch };
        }).sort((a, b) => Number(b.ch) - Number(a.ch));
        const shownOps = uiState.changedOnly && opRows.some((x) => x.ch) ? opRows.filter((x) => x.ch) : opRows.slice(0, 40);

        const gradesHtml = CUSTOM_GRADE_DEFS.map((def) => {
            const m = GRADE_META[def.code];
            const cOn = Boolean(cur.settings.customGrades?.[def.code]);
            const nOn = Boolean(nxt.settings.customGrades?.[def.code]);
            const aOn = Boolean(s.customGrades?.[def.code]);
            const ch = cOn !== nOn;
            return `<div class="cpv-grade-chip ${aOn ? "on" : ""}${ch && uiState.highlight ? " cpv-chg" : ""}"><span class="cpv-g-dot" style="background:${m.color};">${gradeBadgeInnerHtml(m, 11)}</span><span>${escapeHtml(m.label)}</span><b>${aOn ? "On" : "Off"}</b></div>`;
        }).join("");

        const stTargetsHtml = STREAMER_TARGET_LIST.map(([id, lbl]) => {
            const cOn = cur.settings.streamerHideTargets?.[id] !== false;
            const nOn = nxt.settings.streamerHideTargets?.[id] !== false;
            const aOn = s.streamerHideTargets?.[id] !== false;
            const ch = cOn !== nOn;
            return `<span class="cpv-chip ${aOn ? "on" : ""}${ch && uiState.highlight ? " cpv-chg" : ""}">${escapeHtml(lbl)}: ${aOn ? "Hide" : "Keep"}</span>`;
        }).join("");

        const hiddenHtml = HIDEABLE_LIST.map(([id, lbl]) => {
            const cOn = Boolean(cur.settings.hiddenPanelItems?.[id]);
            const nOn = Boolean(nxt.settings.hiddenPanelItems?.[id]);
            const aOn = Boolean(s.hiddenPanelItems?.[id]);
            const ch = cOn !== nOn;
            return `<span class="cpv-chip ${aOn ? "warn" : ""}${ch && uiState.highlight ? " cpv-chg" : ""}">${escapeHtml(lbl)}: ${aOn ? "Hidden" : "Shown"}</span>`;
        }).join("");

        return `
            <div class="cpv-two-col">
                <div class="cpv-col">
                    <div class="cpv-card">
                        <div class="cpv-section-h">Opening Book &amp; Player Stats</div>
                        ${swRow("Opening Book", "openingBook", s)}
                        ${swRow("Force Selected Opening", "forceOpening", s)}
                        ${kvRow("Custom Chains", "customOpeningChains", `<span>${Array.isArray(s.customOpeningChains) ? s.customOpeningChains.length : 0} saved</span>`)}
                        ${swRow("Custom Book Enabled", "customBookEnabled", s)}
                        ${swRow("Player Book Enabled", "playerBookEnabled", s)}
                        ${selRow("Player Book Site", "playerBookSite", s)}
                        ${kvRow("Player Username", "playerBookUser", `<span>${escapeHtml(s.playerBookUser || "(none)")}</span>`)}
                        ${kvRow("Player Book Stats", "openingPlayerStats", `<span>${ps ? `${escapeHtml(ps.user)} (${escapeHtml(ps.site)}, ${ps.scannedGames}g · ${ps.totalW}W/${ps.totalB}B)` : "None"}</span>`)}
                    </div>
                    <div class="cpv-card">
                        <div class="cpv-section-h">Openings Repertoire (${opRows.filter((x) => x.ch).length} changed)</div>
                        <div class="cpv-op-grid">
                            ${shownOps.map(({ op, aw, ab, ch }) => `
                                <div class="cpv-op-row${ch && uiState.highlight ? " cpv-chg" : ""}">
                                    <span class="cpv-op-name">${escapeHtml(op.name)} <small>${escapeHtml(op.eco)}</small></span>
                                    <span class="cpv-op-togs"><i class="${aw ? "on" : ""}">W</i><i class="${ab ? "on" : ""}">B</i></span>
                                </div>
                            `).join("")}
                        </div>
                    </div>
                </div>
                <div class="cpv-col">
                    <div class="cpv-card">
                        <div class="cpv-section-h">Custom Move Grade Variants</div>
                        <div class="cpv-grade-grid">${gradesHtml}</div>
                    </div>
                    <div class="cpv-card">
                        <div class="cpv-section-h">Advanced Visuals Hide Targets</div>
                        <div class="cpv-chip-grid">${stTargetsHtml}</div>
                    </div>
                    <div class="cpv-card">
                        <div class="cpv-section-h">Hidden Panel Items</div>
                        <div class="cpv-chip-grid">${hiddenHtml}</div>
                    </div>
                </div>
            </div>
        `;
    };

    const renderLayout = (cur, nxt, active) => {
        const s = active.settings;
        const layTable = (site) => {
            const cL = cur.layout[site], nL = nxt.layout[site], aL = active.layout[site];
            const keys = ["menuPosition", "isMini", "pX", "pY", "tallyW", "tallyH", "tallyX", "tallyY",
                ...SITE_LAYOUT_FORMATS.flatMap((f) => [`panelW_${f}`, `panelH_${f}`]),
                ...SITE_LAYOUT_POSITIONS.flatMap((p) => [`panelOffsetX_${p}`, `panelOffsetY_${p}`])];
            return keys.map((lk) => {
                const d = changedLayout.get(`${site}:${lk}`);
                const ch = Boolean(d && uiState.highlight);
                return `<div class="cpv-row${ch ? " cpv-chg" : ""}"><div class="cpv-row-top"><span class="cpv-row-lbl">${escapeHtml(humanizeKey(lk))}</span><span class="cpv-row-val">${fmtValHtml(aL[lk])}</span></div>${ch ? `<span class="cpv-delta">${fmtValHtml(cL[lk])} <b>→</b> ${fmtValHtml(nL[lk])}</span>` : ""}</div>`;
            }).join("");
        };
        return `
            <div class="cpv-wf-grid">
                ${renderSiteWireframe("cc", cur.layout.cc, nxt.layout.cc, uiState.mode)}
                ${renderSiteWireframe("cg", cur.layout.cg, nxt.layout.cg, uiState.mode)}
            </div>
            <div class="cpv-two-col" style="margin-top:10px;">
                <div class="cpv-col">
                    <div class="cpv-card">
                        <div class="cpv-section-h">Chess.com Saved Layout</div>
                        ${layTable("cc")}
                    </div>
                    <div class="cpv-card">
                        <div class="cpv-section-h">Move Audio &amp; Music</div>
                        ${swRow("Move Audio (TTS)", "moveAudio", s)}
                        ${selRow("Speak Mode", "moveAudioMode", s)}
                        ${selRow("Speak Style", "moveAudioStyle", s)}
                        ${rngRow("Rate", "moveAudioRate", s, 0.7, 1.6, "x")}
                        ${rngRow("Voice Volume", "moveAudioVolume", s, 0.1, 1.0)}
                        ${selRow("Music Tab", "musicTab", s)}
                        ${selRow("Music Genre", "musicGenre", s)}
                        ${selRow("Radio Category", "radioCategory", s)}
                        ${selRow("YouTube Category", "ytCategory", s)}
                        ${rngRow("Music Volume", "musicVolume", s, 0, 1)}
                        ${swRow("Loop", "musicLoop", s)}
                        ${swRow("Shuffle", "musicShuffle", s)}
                    </div>
                </div>
                <div class="cpv-col">
                    <div class="cpv-card">
                        <div class="cpv-section-h">Lichess Saved Layout</div>
                        ${layTable("cg")}
                    </div>
                    <div class="cpv-card">
                        <div class="cpv-section-h">Puzzle Settings</div>
                        ${numRow("Puzzle Depth", "pzDepth", s)}
                        ${swRow("Auto-Solve", "pzAutoMove", s)}
                        ${swRow("Simulate Mouse", "pzSimulateMouse", s)}
                        ${kvRow("Manual Move Key", "pzMoveKeybind", `<span class="cpv-kbd">${escapeHtml(s.pzMoveKeybind || "None")}</span>`)}
                        ${selRow("Puzzle Speed", "pzSpeed", s)}
                        ${swRow("Barely Beat", "pzBarelyBeat", s)}
                        ${swRow("Stop at Rating", "pzStopRatingEnabled", s)}
                        ${numRow("Target Rating", "pzStopRating", s)}
                    </div>
                </div>
            </div>
        `;
    };

    const renderAllDiffs = () => {
        const q = uiState.filter.trim().toLowerCase();
        const rows = diffs.filter((d) => {
            if (!q) return true;
            return `${d.key} ${humanizeKey(d.key)} ${d.modelLabel || ""} ${d.siteLabel || ""} ${(d.recordDiff || []).join(" ")}`.toLowerCase().includes(q);
        });
        if (!rows.length) {
            return `<div class="cpv-empty">${diffs.length ? "No changed settings match your filter." : "This config matches your current setup completely."}</div>`;
        }
        const general = rows.filter((d) => d.scope === "general");
        const models = rows.filter((d) => d.scope === "model");
        const layouts = rows.filter((d) => d.scope === "layout");
        const draw = (d) => `
            <div class="cfg-diff-row">
                <div class="cfg-diff-head">
                    <span class="cfg-diff-name">${escapeHtml(humanizeKey(d.key))}${d.modelLabel ? ` <small>· ${escapeHtml(d.modelLabel)}</small>` : ""}${d.siteLabel ? ` <small>· ${escapeHtml(d.siteLabel)}</small>` : ""}</span>
                    <span class="cfg-diff-key">${escapeHtml(d.key)}</span>
                </div>
                ${d.recordDiff
                    ? `<div class="cpv-rec-list">${d.recordDiff.map((x) => `<div>${escapeHtml(x)}</div>`).join("")}</div>`
                    : `<div class="cfg-diff-vals"><span class="cfg-val-old">${fmtValHtml(d.before)}</span><span>→</span><span class="cfg-val-new">${fmtValHtml(d.after)}</span></div>`
                }
            </div>
        `;
        return `
            <div class="cpv-all-wrap">
                ${general.length ? `<div class="cfg-group-title">General (${general.length})</div>${general.map(draw).join("")}` : ""}
                ${models.length ? `<div class="cfg-group-title">Local Models (${models.length})</div>${models.map(draw).join("")}` : ""}
                ${layouts.length ? `<div class="cfg-group-title">Site Layouts (${layouts.length})</div>${layouts.map(draw).join("")}` : ""}
            </div>
        `;
    };

    const renderStudioFrame = () => {
        const active = uiState.mode === "current" ? snaps.current : snaps.next;
        const verTxt = parsed.meta?.version ? `v${parsed.meta.version.replace(/^v/i, "")}` : "partial";
        const bodyHtml = uiState.tab === "overview" ? renderOverview(snaps.current, snaps.next, active)
            : uiState.tab === "main" ? renderMainPanel(active)
            : uiState.tab === "visuals" ? renderVisuals(active)
            : uiState.tab === "studio" ? renderStudio(active)
            : uiState.tab === "local" ? renderLocal(active)
            : uiState.tab === "adv" ? renderAdv(snaps.current, snaps.next)
            : uiState.tab === "openings" ? renderOpenings(snaps.current, snaps.next, active)
            : uiState.tab === "layout" ? renderLayout(snaps.current, snaps.next, active)
            : renderAllDiffs();

        const tabsHtml = TABS.map(([id, lbl]) => {
            const cnt = tabCount(id);
            return `<button type="button" class="cpv-tab${uiState.tab === id ? " active" : ""}${cnt > 0 ? " has-chg" : ""}" data-cpv-tab="${id}"><span>${escapeHtml(lbl)}</span>${cnt > 0 ? `<i>${cnt}</i>` : ""}</button>`;
        }).join("");

        modalEl.innerHTML = `
            <div class="modal-header cpv-header">
                <div class="cpv-hdr-left">
                    <h3>Config Preview Studio</h3>
                    <span class="cpv-meta-pill">${escapeHtml(fileName)} · ${escapeHtml(verTxt)} · ${diffs.length} change${diffs.length === 1 ? "" : "s"}${parsed.meta?.ignoredCount ? ` · ${parsed.meta.ignoredCount} ignored` : ""}</span>
                </div>
                <button type="button" id="configPreviewClose" class="modal-close-btn">×</button>
            </div>
            <div class="cpv-toolbar">
                <div class="cpv-ab-toggle">
                    <button type="button" class="cpv-ab-btn${uiState.mode === "current" ? " active" : ""}" data-cpv-mode="current">Current</button>
                    <button type="button" class="cpv-ab-btn${uiState.mode === "new" ? " active is-new" : ""}" data-cpv-mode="new">New Config</button>
                </div>
                <label class="cpv-tb-chk"><input type="checkbox" id="cpvChkHl" ${uiState.highlight ? "checked" : ""}> Highlight Changed</label>
                ${uiState.tab === "openings" ? `<label class="cpv-tb-chk"><input type="checkbox" id="cpvChkChgOnly" ${uiState.changedOnly ? "checked" : ""}> Changed Openings Only</label>` : ""}
                ${uiState.tab === "all" ? `<input type="text" id="cpvInpFilter" placeholder="Filter settings..." value="${escapeHtml(uiState.filter)}" class="cpv-filter-inp">` : ""}
            </div>
            <div class="cpv-tabbar">${tabsHtml}</div>
            <div class="modal-body cpv-body">${bodyHtml}</div>
            <div class="cpv-footer">
                <span class="cpv-foot-note">Previewing <b>${uiState.mode === "new" ? "incoming config" : "your current config"}</b> — live settings are untouched until Apply.</span>
                <div style="display:flex;gap:8px;">
                    <button type="button" id="btnCfgPreviewCancel" class="btn-action-secondary" style="width:auto;min-width:86px;height:30px;padding:0 12px;">Cancel</button>
                    <button type="button" id="btnCfgPreviewApply" class="btn-action-primary" style="width:auto;min-width:142px;height:30px;padding:0 14px;" ${diffs.length === 0 ? "disabled" : ""}>${diffs.length === 0 ? "No Changes" : `Apply ${diffs.length} Change${diffs.length === 1 ? "" : "s"}`}</button>
                </div>
            </div>
        `;

        modalEl.querySelector("#configPreviewClose")?.addEventListener("click", onCancel);
        modalEl.querySelector("#btnCfgPreviewCancel")?.addEventListener("click", onCancel);
        modalEl.querySelector("#btnCfgPreviewApply")?.addEventListener("click", onApply);
        modalEl.querySelector("#cpvChkHl")?.addEventListener("change", (e) => { uiState.highlight = e.target.checked; renderStudioFrame(); });
        modalEl.querySelector("#cpvChkChgOnly")?.addEventListener("change", (e) => { uiState.changedOnly = e.target.checked; renderStudioFrame(); });
        modalEl.querySelector("#cpvInpFilter")?.addEventListener("input", (e) => {
            uiState.filter = e.target.value;
            const pos = e.target.selectionStart || 0;
            renderStudioFrame();
            const inp = modalEl.querySelector("#cpvInpFilter");
            if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (_) {} }
        });
        modalEl.querySelectorAll("[data-cpv-tab]").forEach((btn) => {
            btn.addEventListener("click", () => { uiState.tab = btn.dataset.cpvTab; renderStudioFrame(); });
        });
        modalEl.querySelectorAll("[data-cpv-jump]").forEach((btn) => {
            btn.addEventListener("click", () => { uiState.tab = btn.dataset.cpvJump; renderStudioFrame(); });
        });
        modalEl.querySelectorAll("[data-cpv-mode]").forEach((btn) => {
            btn.addEventListener("click", () => { uiState.mode = btn.dataset.cpvMode; renderStudioFrame(); });
        });
    };

    renderStudioFrame();
}

Object.assign(exports, { openConfigPreview });