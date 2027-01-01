const { LOCAL_ENGINES, getEngineById } = require("../engines/registry.js");
const { state, DEFAULT_SETTINGS, settings } = require("./state.js");
const VALID_MODEL_IDS = new Set(LOCAL_ENGINES.map((e) => e.id));
const VALID_LANGUAGES = new Set(["en", "es", "fr", "de", "pt", "ru", "zh", "hi", "ar", "tr", "vi"]);
const VALID_LAYOUTS = new Set(["single", "double", "tabs"]);
const VALID_UI_DESIGNS = new Set(["old", "new"]);
const VALID_MOVE_AUDIO_MODES = new Set(["best", "played", "both"]);
const VALID_MOVE_AUDIO_STYLES = new Set(["standard", "semantic"]);
const VALID_STREAMER_STYLES = new Set(["off", "blur", "hide"]);
const VALID_STREAMER_MOUSE_PRESETS = new Set(["custom", "win11", "win_dark", "macos", "macos_light", "linux_adwaita", "chromeos", "stealth_sys"]);
const RECORD_SETTING_KEYS = new Set(["openingToggles", "customGrades", "blunderGuardGrades", "checkmateTypes", "hiddenPanelItems", "collapsedSubpanels", "streamerHideTargets"]);
const isPlainRecord = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const clampNum = (raw, fallback, min, max) => {
    const n = Number(raw);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
};
function normalizeSettingValue(key, val) {
    if (key === "localModelId") return VALID_MODEL_IDS.has(val) ? val : DEFAULT_SETTINGS.localModelId;
    if (key === "varModelId") return (VALID_MODEL_IDS.has(val) && getEngineById(val).isFairy) ? val : DEFAULT_SETTINGS.varModelId;
    if (key === "language") return VALID_LANGUAGES.has(val) ? val : DEFAULT_SETTINGS.language;
    if (key === "panelLayout") return VALID_LAYOUTS.has(val) ? val : DEFAULT_SETTINGS.panelLayout;
    if (key === "uiDesign") return VALID_UI_DESIGNS.has(val) ? val : DEFAULT_SETTINGS.uiDesign;
    if (key === "highlightColor") return (typeof val === "string" && /^#[0-9a-f]{6}$/i.test(val)) ? val : DEFAULT_SETTINGS.highlightColor;
    if (key === "moveAudioMode") return VALID_MOVE_AUDIO_MODES.has(val) ? val : DEFAULT_SETTINGS.moveAudioMode;
    if (key === "moveAudioStyle") return VALID_MOVE_AUDIO_STYLES.has(val) ? val : DEFAULT_SETTINGS.moveAudioStyle;
    if (key === "moveAudioRate") return clampNum(val, DEFAULT_SETTINGS.moveAudioRate, 0.7, 1.6);
    if (key === "moveAudioVolume") return clampNum(val, DEFAULT_SETTINGS.moveAudioVolume, 0.1, 1.0);
    if (key === "streamerStyle") return VALID_STREAMER_STYLES.has(val) ? val : DEFAULT_SETTINGS.streamerStyle;
    if (key === "streamerMousePreset") return VALID_STREAMER_MOUSE_PRESETS.has(val) ? val : DEFAULT_SETTINGS.streamerMousePreset;
    if (key === "streamerFakeName") return typeof val === "string" ? val.trim().slice(0, 32) : "";
    if (key === "streamerFakeAvatar") {
        if (typeof val !== "string") return "";
        const s = val.trim();
        if (!s) return "";
        if (/^https:\/\/[^\s"'<>]{4,512}$/i.test(s)) return s;
        if (/^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]{16,350000}$/i.test(s)) return s;
        return "";
    }
    if (key === "streamerFakeCountry") {
        if (typeof val !== "string") return "off";
        const c = val.trim();
        if (!c || c.toLowerCase() === "off") return "off";
        const up = c.toUpperCase();
        return /^[A-Z]{2,3}$/.test(up) ? up : "off";
    }
    if (key === "customOpeningChains") return sanitizeCustomOpeningChains(val);
    if (RECORD_SETTING_KEYS.has(key)) return isPlainRecord(val) ? { ...val } : { ...DEFAULT_SETTINGS[key] };
    return val;
}
const { hexToRgb, rgbToHsl } = require("./colors.js");
const { isCgSite, isIosDevice, isFairyVariantContext, getScriptVersion } = require("./config.js");

// --- SAVE/LOAD HELPERS ---
// In-memory mirror hydrated from async GM.getValue (needed on iOS Safari Userscripts app where sync GM_getValue is absent).
const _gmAsyncCache = new Map();
const _gmDirtyKeys = new Set();
let _gmHydrateInFlight = false;
let _gmHydrated = false;
function hasAsyncOnlyGm() {
    return typeof GM_getValue !== "function" && typeof GM !== "undefined" && typeof GM.getValue === "function";
}
function gmGetSync(storageKey) {
    try {
        if (typeof GM_getValue === "function") {
            const v = GM_getValue(storageKey);
            if (v !== undefined && v !== null) return v;
        }
    } catch (_) {}
    if (_gmAsyncCache.has(storageKey)) {
        const cv = _gmAsyncCache.get(storageKey);
        if (cv !== undefined && cv !== null) return cv;
    }
    return undefined;
}
// --- LOCAL STORAGE HELPERS ---
function lsGet(key, def) {
    try { const r = localStorage.getItem(key); if (r !== null) return JSON.parse(r); } catch(_) {}
    return def;
}
function lsSet(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch(_) {}
}

function getSiteKey() {
    const h = (location.hostname || "").toLowerCase();
    if (h.includes("lichess")) return "cg";
    if (h.includes("worldchess")) return "wc";
    if (h.includes("chess.com")) return "cc";
    return isCgSite() ? "cg" : "cc";
}

const SITE_UI_DEFAULTS = {
    cc: {
        menuPosition: "top-right",
        panel: {
            single: { w: "390px", h: "auto", minW: 390 },
            double: { w: "560px", h: "auto", minW: 500 },
            tabs:   { w: "390px", h: "auto", minW: 390 },
            puzzle: { w: "438px", h: "auto", minW: 390 },
            new:    { w: "860px", h: "620px", minW: 620 }
        },
        tally: { w: "276px", h: "auto", minW: 240, minH: 180, x: "auto", y: 64, right: 340 }
    },
    cg: {
        menuPosition: "top-right",
        panel: {
            single: { w: "390px", h: "auto", minW: 390 },
            double: { w: "560px", h: "auto", minW: 500 },
            tabs:   { w: "390px", h: "auto", minW: 390 },
            puzzle: { w: "438px", h: "auto", minW: 390 },
            new:    { w: "860px", h: "620px", minW: 620 }
        },
        tally: { w: "276px", h: "auto", minW: 240, minH: 180, x: "auto", y: 64, right: 340 }
    },
    wc: {
        menuPosition: "top-right",
        panel: {
            single: { w: "390px", h: "auto", minW: 390 },
            double: { w: "560px", h: "auto", minW: 500 },
            tabs:   { w: "390px", h: "auto", minW: 390 },
            puzzle: { w: "438px", h: "auto", minW: 390 },
            new:    { w: "860px", h: "620px", minW: 620 }
        },
        tally: { w: "276px", h: "auto", minW: 240, minH: 180, x: "auto", y: 64, right: 340 }
    }
};

const SITE_ONLY_KEYS = new Set(["menuPosition"]);

function gmSave(storageKey, val) {
    _gmDirtyKeys.add(storageKey);
    let gmOk = false;
    try { if (typeof GM_setValue === "function") { GM_setValue(storageKey, val); gmOk = true; } } catch(_) {}
    const shouldMirrorAsync = !gmOk || isIosDevice();
    if (shouldMirrorAsync) {
        _gmAsyncCache.set(storageKey, val);
        try { if (typeof GM !== "undefined" && typeof GM.setValue === "function") { Promise.resolve(GM.setValue(storageKey, val)).catch(() => {}); } } catch(_) {}
        lsSet(storageKey, val);
    }
}

function saveSetting(key, val) {
    const safeVal = normalizeSettingValue(key, val);
    settings[key] = safeVal;
    if (MODEL_ONLY_KEYS.has(key)) return;
    const storageKey = SITE_ONLY_KEYS.has(key) ? `bot_${getSiteKey()}_${key}` : `bot_${key}`;
    gmSave(storageKey, safeVal);
}

const MODEL_SETTING_LIMITS = {
    localHashMB: ["hashMB", 64, 1, 2048],
    localMoveOverhead: ["moveOverhead", 100, 0, 5000],
    localSkillLevel: ["skillLevel", 20, 0, 20],
    localElo: ["elo", 3190, 1320, 3190],
    localMinThinkTime: ["minThinkTime", 20, 0, 5000],
    localSlowMover: ["slowMover", 100, 10, 1000],
    localContempt: ["contempt", 24, -100, 100],
    localMaiaElo: ["maiaElo", 1500, 600, 2600],
    localMaiaTemp: ["maiaTemp", 0.0, 0.0, 1.5],
    localMaiaTopP: ["maiaTopP", 0.95, 0.1, 1.0],
    localHmTemp: ["hmTemp", 0.0, 0.0, 1.0],
    localHmSitThresh: ["hmSitThresh", 0.50, 0.15, 0.90],
    localFowDifficulty: ["fowDifficulty", 100, 0, 100],
    localFowTimeMs: ["fowTimeMs", 0, 0, 30000],
    localFowWorlds: ["fowWorlds", 48, 4, 64],
    localFowMaxRounds: ["fowMaxRounds", 100, 5, 100],
    localFowSfDepth: ["fowSfDepth", 4, 1, 8]
};
function saveModelSetting(key, val, modelId) {
    const rawMid = modelId || settings.localModelId || DEFAULT_SETTINGS.localModelId;
    const mid = VALID_MODEL_IDS.has(rawMid) ? rawMid : DEFAULT_SETTINGS.localModelId;
    let safeVal = val;
    if (key === "localLimitStrength" || key === "localShowWDL" || key === "localHmTacticalGuard") {
        safeVal = Boolean(val);
    } else if (Object.prototype.hasOwnProperty.call(MODEL_SETTING_LIMITS, key)) {
        const [defKey, fallback, min, max] = MODEL_SETTING_LIMITS[key];
        const d = getEngineById(mid).defaults || {};
        safeVal = clampNum(val, d[defKey] ?? fallback, min, max);
    }
    settings[key] = safeVal;
    gmSave(`m_${mid}_${key}`, safeVal);
}

function loadModelSettings(modelId) {
    const validId = VALID_MODEL_IDS.has(modelId) ? modelId : DEFAULT_SETTINGS.localModelId;
    const m = getEngineById(validId);
    const d = m.defaults;
    const g = (k, def) => {
        const v = gmGetSync(`m_${validId}_${k}`);
        if (v !== undefined && v !== null) return v;
        const lsVal = lsGet(`m_${validId}_${k}`, def);
        return (lsVal !== undefined && lsVal !== null) ? lsVal : def;
    };
    settings.localHashMB = clampNum(g("localHashMB", d.hashMB ?? 64), d.hashMB ?? 64, 1, 2048);
    settings.localMoveOverhead = clampNum(g("localMoveOverhead", d.moveOverhead ?? 100), d.moveOverhead ?? 100, 0, 5000);
    settings.localSkillLevel = clampNum(g("localSkillLevel", d.skillLevel ?? 20), d.skillLevel ?? 20, 0, 20);
    settings.localLimitStrength = Boolean(g("localLimitStrength", d.limitStrength ?? false));
    settings.localElo = clampNum(g("localElo", d.elo ?? 3190), d.elo ?? 3190, 1320, 3190);
    settings.localShowWDL = Boolean(g("localShowWDL", d.showWDL ?? false));
    settings.localMinThinkTime = clampNum(g("localMinThinkTime", d.minThinkTime ?? 20), d.minThinkTime ?? 20, 0, 5000);
    settings.localSlowMover = clampNum(g("localSlowMover", d.slowMover ?? 100), d.slowMover ?? 100, 10, 1000);
    settings.localContempt = clampNum(g("localContempt", d.contempt ?? 24), d.contempt ?? 24, -100, 100);
    settings.localMaiaElo = clampNum(g("localMaiaElo", d.maiaElo ?? 1500), d.maiaElo ?? 1500, 600, 2600);
    settings.localMaiaTemp = clampNum(g("localMaiaTemp", d.maiaTemp ?? 0.0), d.maiaTemp ?? 0.0, 0.0, 1.5);
    settings.localMaiaTopP = clampNum(g("localMaiaTopP", d.maiaTopP ?? 0.95), d.maiaTopP ?? 0.95, 0.1, 1.0);
    settings.localHmTemp = clampNum(g("localHmTemp", d.hmTemp ?? 0.0), d.hmTemp ?? 0.0, 0.0, 1.0);
    settings.localHmSitThresh = clampNum(g("localHmSitThresh", d.hmSitThresh ?? 0.50), d.hmSitThresh ?? 0.50, 0.15, 0.90);
    settings.localHmTacticalGuard = Boolean(g("localHmTacticalGuard", d.hmTacticalGuard ?? true));
    settings.localFowDifficulty = clampNum(g("localFowDifficulty", d.fowDifficulty ?? 100), d.fowDifficulty ?? 100, 0, 100);
    settings.localFowTimeMs = clampNum(g("localFowTimeMs", d.fowTimeMs ?? 0), d.fowTimeMs ?? 0, 0, 30000);
    settings.localFowWorlds = clampNum(g("localFowWorlds", d.fowWorlds ?? 48), d.fowWorlds ?? 48, 4, 64);
    settings.localFowMaxRounds = clampNum(g("localFowMaxRounds", d.fowMaxRounds ?? 100), d.fowMaxRounds ?? 100, 5, 100);
    settings.localFowSfDepth = clampNum(g("localFowSfDepth", d.fowSfDepth ?? 4), d.fowSfDepth ?? 4, 1, 8);
}

// Keys managed exclusively by loadModelSettings — do not load via bot_ prefix
const MODEL_ONLY_KEYS = new Set([
    "localHashMB","localMoveOverhead","localSkillLevel","localLimitStrength",
    "localElo","localShowWDL","localMinThinkTime","localSlowMover","localContempt",
    "localMaiaElo","localMaiaTemp","localMaiaTopP",
    "localHmTemp","localHmSitThresh","localHmTacticalGuard",
    "localFowDifficulty","localFowTimeMs","localFowWorlds","localFowMaxRounds","localFowSfDepth"
]);

function loadSettings() {
    const site = getSiteKey();
    // Avoid overwriting persisted GM.getValue entries with defaults before async hydration finishes on iOS Safari.
    const skipAutoSaves = hasAsyncOnlyGm() && !_gmHydrated;
    Object.keys(DEFAULT_SETTINGS).forEach((k) => {
        // Skip model-specific keys — loadModelSettings() handles them
        if (MODEL_ONLY_KEYS.has(k)) return;
        const storageKey = SITE_ONLY_KEYS.has(k) ? `bot_${site}_${k}` : `bot_${k}`;
        let saved = gmGetSync(storageKey);
        // null is treated as missing (some GM implementations return null)
        if (saved === undefined || saved === null) {
            saved = undefined;
            // Fall back to localStorage
            try { const raw = localStorage.getItem(storageKey); if (raw !== null) saved = JSON.parse(raw); } catch(_) {}
        }
        if (saved !== undefined && saved !== null) {
            settings[k] = saved;
        } else if (SITE_ONLY_KEYS.has(k) && SITE_UI_DEFAULTS[site]?.[k] !== undefined) {
            settings[k] = SITE_UI_DEFAULTS[site][k];
        }
    });
    if (settings.engineMode === "sfonline") settings.engineMode = "cloud";
    for (const k of ["localModelId", "varModelId", "language", "panelLayout", "uiDesign", "highlightColor", "moveAudioMode", "moveAudioStyle", "moveAudioRate", "moveAudioVolume", "streamerStyle", "streamerMousePreset", "streamerFakeName", "streamerFakeCountry", "streamerFakeAvatar", "openingToggles", "customOpeningChains", "customGrades", "blunderGuardGrades", "checkmateTypes", "hiddenPanelItems", "collapsedSubpanels", "streamerHideTargets"]) {
        const prev = settings[k];
        const safe = normalizeSettingValue(k, prev);
        settings[k] = safe;
        const changed = safe !== prev && (
            Array.isArray(prev) && Array.isArray(safe)
                ? JSON.stringify(prev) !== JSON.stringify(safe)
                : (!isPlainRecord(prev) || !isPlainRecord(safe))
        );
        if (changed && !skipAutoSaves) {
            gmSave(SITE_ONLY_KEYS.has(k) ? `bot_${site}_${k}` : `bot_${k}`, safe);
        }
    }
    // Merge legacy silentMode / pzSilentMode into unified Streamer Mode
    let legSilent = gmGetSync("bot_silentMode");
    if (legSilent === undefined || legSilent === null) legSilent = lsGet("bot_silentMode", false);
    let legPzSilent = gmGetSync("bot_pzSilentMode");
    if (legPzSilent === undefined || legPzSilent === null) legPzSilent = lsGet("bot_pzSilentMode", false);
    const hasStreamerSaved = gmGetSync("bot_streamerMode");
    let lsStreamer = null;
    try { lsStreamer = localStorage.getItem("bot_streamerMode"); } catch (_) {}
    if ((hasStreamerSaved === undefined || hasStreamerSaved === null) && lsStreamer === null && (legSilent === true || legPzSilent === true)) {
        settings.streamerMode = true;
        settings.streamerHideOverlays = true;
        if (!skipAutoSaves) {
            gmSave("bot_streamerMode", true);
            gmSave("bot_streamerHideOverlays", true);
        }
    }
    if (!settings.uiKeybind || String(settings.uiKeybind).trim() === "") {
        settings.uiKeybind = "Alt+H";
    }
    settings.streamerHideTargets = {
        ...DEFAULT_SETTINGS.streamerHideTargets,
        ...(isPlainRecord(settings.streamerHideTargets) ? settings.streamerHideTargets : {})
    };
    const gmBox = gmGetSync("bot_showDefenseBoxes");
    const gmArr = gmGetSync("bot_showThreatArrows");
    const lsBox = lsGet("bot_showDefenseBoxes", undefined);
    const lsArr = lsGet("bot_showThreatArrows", undefined);
    if ((gmBox === undefined || gmBox === null) && lsBox === undefined && (settings.pieceDefenseDisplay === "boxes" || settings.pieceDefenseDisplay === "both")) {
        settings.showDefenseBoxes = true;
    }
    if ((gmArr === undefined || gmArr === null) && lsArr === undefined && (settings.pieceDefenseDisplay === "arrows" || settings.pieceDefenseDisplay === "both")) {
        settings.showThreatArrows = true;
    }
    const gmMinQ = gmGetSync("bot_autoQueueMinDelay");
    const hasMinQ = gmMinQ !== undefined && gmMinQ !== null;
    let lsMinQ = null;
    try { lsMinQ = localStorage.getItem("bot_autoQueueMinDelay"); } catch (_) {}
    if (!hasMinQ && lsMinQ === null && settings.autoQueueDelay && settings.autoQueueDelay !== 2) {
        settings.autoQueueMinDelay = Math.max(0.5, Number(settings.autoQueueDelay) || 2);
        settings.autoQueueMaxDelay = Math.max(settings.autoQueueMinDelay, Number(settings.autoQueueDelay) || 2);
    }
    const parsedDepth = parseInt(settings.depth, 10);
    if (!Number.isFinite(parsedDepth) || parsedDepth < 1 || parsedDepth > 30 || (settings.autoSkill && parsedDepth === 1)) {
        settings.depth = DEFAULT_SETTINGS.depth;
        if (!skipAutoSaves) gmSave("bot_depth", settings.depth);
    } else {
        settings.depth = parsedDepth;
    }
    loadModelSettings(isFairyVariantContext() ? (settings.varModelId || "fairy_st") : (settings.localModelId || "sf19_lite"));
    let savedQCount = gmGetSync("bot_autoQueuePlayedCount");
    if (savedQCount === undefined || savedQCount === null) savedQCount = lsGet("bot_autoQueuePlayedCount", 0);
    state.autoQueuePlayedCount = settings.autoQueue ? Math.max(0, parseInt(savedQCount, 10) || 0) : 0;
    if (!settings.autoQueue && !skipAutoSaves) gmSave("bot_autoQueuePlayedCount", 0);
    state.uiVisible = !settings.uiHidden;
    // Init HSL from loaded highlightColor so color picker is correct on first load
    try {
        const { r, g, b } = hexToRgb(settings.highlightColor || "#00eeff");
        const _hsl = rgbToHsl(r, g, b);
        state.h = _hsl.h; state.s = _hsl.s; state.l = _hsl.l;
    } catch(_) { state.h = 185; state.s = 100; state.l = 50; }
}

const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const SITE_KEYS = ["cc", "cg"];
const SITE_LAYOUT_FORMATS = ["single", "double", "tabs", "puzzle", "new"];
const SITE_LAYOUT_POSITIONS = ["top-left", "top-right", "bottom-left", "bottom-right"];
const VALID_MENU_POSITIONS = new Set(["custom", ...SITE_LAYOUT_POSITIONS]);
const COLOR_HEX_KEYS = new Set([
    "highlightColor", "advAccentColor", "pvStartColor", "pvEndColor",
    "pmWhiteFill", "pmWhiteStroke", "pmBlackFill", "pmBlackStroke", "pmShadowColor",
    "bmLightColor", "bmDarkColor", "bmLastMoveColor", "bmCheckColor", "bmBorderColor", "bmCoordsColor",
    "mmColor", "mmStroke", "mmRingColor", "mmTrailColor",
    "themeText", "themePrimary"
]);
const COLOR_CSS_KEYS = new Set(["themeBg", "themeBorder"]);
const NUMERIC_SETTING_LIMITS = {
    depth: [1, 30],
    maxThinkingTime: [0, 600],
    gradeDepth: [10, 20],
    pzDepth: [1, 30],
    pvDepth: [1, 15],
    arrowWidth: [8, 45],
    arrowOpacity: [0.2, 1],
    outlineWidth: [1, 6],
    visualDuration: [0, 5],
    menuOpacity: [0.2, 1],
    moveAudioRate: [0.7, 1.6],
    moveAudioVolume: [0.1, 1],
    multiBestCount: [1, 5],
    ghostBoardPlies: [2, 6],
    ghostBoardOpacity: [0.25, 0.9],
    autoAbortMinGames: [1, 5000],
    scrambleThresholdSec: [1, 60],
    scrambleMinDelay: [0, 3],
    scrambleMaxDelay: [0, 3],
    flagOppThresholdSec: [1, 10],
    flagOppMinDelay: [0, 3],
    flagOppMaxDelay: [0, 3],
    autoQueueDelay: [0.5, 180],
    autoQueueMinDelay: [0.5, 180],
    autoQueueMaxDelay: [0.5, 180],
    autoQueueMaxGames: [0, 999],
    autoRematchDelay: [0.3, 60],
    autoRematchDeclineChance: [0, 100],
    minDelay: [0, 180],
    maxDelay: [0, 180],
    varDepth: [1, 22],
    varMinDelay: [0, 180],
    varMaxDelay: [0, 180],
    varHumanTimeScale: [0.25, 2.5],
    varScrambleThresholdSec: [1, 60],
    varScrambleMinDelay: [0, 3],
    varScrambleMaxDelay: [0, 3],
    focusAttack: [0, 100],
    focusSafety: [0, 100],
    focusSimplify: [0, 100],
    focusTolerance: [10, 100],
    autoSkillTcMin: [0, 180],
    autoSkillTcSec: [0, 59],
    autoSkillTcIncMin: [0, 60],
    autoSkillTcIncSec: [0, 59],
    autoSkillMin: [600, 3190],
    autoSkillAvg: [600, 3190],
    autoSkillMax: [600, 3190],
    autoSkillEndurance: [0, 100],
    humanTimeScale: [0.25, 2.5],
    skillReduction: [0, 100],
    pzStopRating: [400, 5000],
    advRadius: [6, 22],
    advBlur: [0, 32],
    advGlow: [0, 100],
    advFontScale: [90, 115],
    pmScale: [65, 115],
    pmWhiteOpacity: [20, 100],
    pmBlackOpacity: [20, 100],
    pmShadowBlur: [0, 20],
    pmWhiteGlow: [0, 16],
    pmBlackGlow: [0, 16],
    pmHue: [0, 360],
    pmSaturate: [0, 200],
    pmBrightness: [50, 150],
    pmContrast: [50, 150],
    pmAnimMs: [-1, 300],
    bmTexStrength: [0, 100],
    bmLastMoveOpacity: [0, 100],
    bmBorderWidth: [0, 12],
    bmRadius: [0, 20],
    bmTileBevel: [0, 100],
    bmBrightness: [60, 140],
    bmContrast: [60, 140],
    bmSaturate: [0, 180],
    mmSize: [10, 40],
    mmOpacity: [0, 100],
    mmRingSize: [10, 36],
    mmTrailWidth: [2, 12],
    mmTrailFadeMs: [80, 650],
    mmSpeedMult: [0.4, 2.5],
    mmArcMult: [0, 2],
    mmOvershootRate: [0, 100],
    mmTremorMult: [0, 2],
    mmDwellMult: [0.3, 2],
    mmPreAimRate: [0, 100],
    mmAttemptMult: [0, 2],
    mmZigZag: [0, 100],
    smVolume: [0, 100],
    smPitch: [0.6, 1.6],
    smWarmth: [400, 8000],
    smReverb: [0, 100],
    musicVolume: [0, 1]
};

function isSafeCssColor(val) {
    if (typeof val !== "string") return false;
    const s = val.trim();
    if (!s || s.length > 64) return false;
    if (/[;<>{}()]/.test(s) && !/^(?:rgba?|hsla?)\(\s*[\d.,%\s]+\)$/i.test(s)) return false;
    if (/url\s*\(/i.test(s)) return false;
    return /^(?:#[0-9a-f]{3,8}|(?:rgba?|hsla?)\(\s*[\d.,%\s]+\)|transparent)$/i.test(s);
}

function sanitizeOpeningToggles(raw) {
    if (!isPlainRecord(raw)) return null;
    const out = {};
    for (const rk of Object.keys(raw)) {
        if (UNSAFE_KEYS.has(rk)) continue;
        const entry = raw[rk];
        if (isPlainRecord(entry)) {
            out[rk] = {
                w: entry.w !== false,
                b: entry.b !== false
            };
        } else if (typeof entry === "boolean") {
            out[rk] = { w: entry, b: entry };
        }
    }
    return out;
}

function sanitizeRecordObject(key, raw) {
    if (key === "openingToggles") return sanitizeOpeningToggles(raw);
    if (!isPlainRecord(raw)) return null;
    const out = key === "streamerHideTargets" ? { ...DEFAULT_SETTINGS.streamerHideTargets } : {};
    for (const rk of Object.keys(raw)) {
        if (UNSAFE_KEYS.has(rk)) continue;
        if (typeof raw[rk] === "boolean") out[rk] = raw[rk];
    }
    return out;
}

function sanitizeCustomOpeningChains(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    const seen = new Set();
    for (const item of raw) {
        if (!isPlainRecord(item)) continue;
        const line = typeof item.line === "string" ? item.line.trim().slice(0, 600) : "";
        if (!line) continue;
        let id = typeof item.id === "string" ? item.id.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48) : "";
        if (!id || UNSAFE_KEYS.has(id) || seen.has(id)) {
            id = `chain_${out.length + 1}_${Math.abs(line.length * 31 + out.length)}`;
        }
        seen.add(id);
        const name = (typeof item.name === "string" && item.name.trim()) ? item.name.trim().slice(0, 60) : `Custom Chain ${out.length + 1}`;
        out.push({
            id,
            name,
            line,
            w: item.w !== false,
            b: item.b !== false
        });
        if (out.length >= 100) break;
    }
    return out;
}

function sanitizeOpeningPlayerStats(raw) {
    if (raw === null) return null;
    if (!isPlainRecord(raw) || !isPlainRecord(raw.byId)) return undefined;
    const byId = {};
    for (const id of Object.keys(raw.byId)) {
        if (UNSAFE_KEYS.has(id)) continue;
        const st = raw.byId[id];
        if (!isPlainRecord(st)) continue;
        byId[id] = {
            wCount: Math.max(0, parseInt(st.wCount, 10) || 0),
            bCount: Math.max(0, parseInt(st.bCount, 10) || 0),
            wPct: clampNum(st.wPct, 0, 0, 100),
            bPct: clampNum(st.bPct, 0, 0, 100)
        };
    }
    const site = (raw.site === "lichess" || raw.site === "local" || raw.site === "chesscom") ? raw.site : "chesscom";
    return {
        user: String(raw.user || "").slice(0, 80),
        site,
        totalW: Math.max(0, parseInt(raw.totalW, 10) || 0),
        totalB: Math.max(0, parseInt(raw.totalB, 10) || 0),
        scannedGames: Math.max(0, parseInt(raw.scannedGames, 10) || 0),
        byId
    };
}

function cloneSettingVal(key, val) {
    if (key === "openingToggles" && isPlainRecord(val)) {
        const out = {};
        for (const rk of Object.keys(val)) {
            if (UNSAFE_KEYS.has(rk)) continue;
            const e = val[rk];
            out[rk] = isPlainRecord(e) ? { w: e.w !== false, b: e.b !== false } : { w: Boolean(e), b: Boolean(e) };
        }
        return out;
    }
    if (key === "customOpeningChains") {
        return sanitizeCustomOpeningChains(val);
    }
    if (key === "openingPlayerStats" && isPlainRecord(val)) {
        return sanitizeOpeningPlayerStats(val) ?? null;
    }
    if (RECORD_SETTING_KEYS.has(key)) {
        return isPlainRecord(val) ? { ...val } : { ...DEFAULT_SETTINGS[key] };
    }
    return val;
}

function readGmOrLs(key, fallback = undefined) {
    let v = gmGetSync(key);
    if (v === undefined || v === null) v = lsGet(key, fallback);
    return (v === undefined || v === null) ? fallback : v;
}

function sanitizeDimValue(raw, fallback) {
    if (raw === "auto" || raw === "" || raw === null || raw === undefined) return fallback;
    if (typeof raw === "number" && Number.isFinite(raw) && raw > 0 && raw <= 10000) return `${Math.round(raw)}px`;
    if (typeof raw === "string") {
        const s = raw.trim();
        if (s.toLowerCase() === "auto") return "auto";
        const m = s.match(/^(\d+(?:\.\d+)?)\s*(?:px)?$/i);
        if (m) {
            const n = Number(m[1]);
            if (Number.isFinite(n) && n > 0 && n <= 10000) return `${Math.round(n)}px`;
        }
    }
    return fallback;
}

function sanitizeOffsetValue(raw, fallback) {
    if (raw === "auto" && fallback === "auto") return "auto";
    if (raw === "" || raw === null || raw === undefined) return fallback;
    if (typeof raw === "string" && raw.trim().toLowerCase() === "auto") return "auto";
    const n = Number(raw);
    if (Number.isFinite(n) && n >= 0 && n <= 10000) return Math.round(n);
    return fallback;
}

function readSiteLayout(site) {
    const s = site === "cg" ? "cg" : "cc";
    const def = SITE_UI_DEFAULTS[s] || SITE_UI_DEFAULTS.cc;
    const rawMenuPos = readGmOrLs(`bot_${s}_menuPosition`, def.menuPosition);
    const out = {
        menuPosition: VALID_MENU_POSITIONS.has(rawMenuPos) ? rawMenuPos : def.menuPosition,
        isMini: Boolean(readGmOrLs(`bot_${s}_isMini`, false)),
        pX: sanitizeOffsetValue(readGmOrLs(`bot_${s}_pX`, "auto"), "auto"),
        pY: sanitizeOffsetValue(readGmOrLs(`bot_${s}_pY`, 0), 0),
        tallyW: sanitizeDimValue(readGmOrLs(`bot_${s}_tallyW`, def.tally.w), def.tally.w),
        tallyH: sanitizeDimValue(readGmOrLs(`bot_${s}_tallyH`, def.tally.h), def.tally.h),
        tallyX: sanitizeOffsetValue(readGmOrLs(`bot_${s}_tallyX`, def.tally.x), def.tally.x),
        tallyY: sanitizeOffsetValue(readGmOrLs(`bot_${s}_tallyY`, def.tally.y), def.tally.y)
    };
    for (const fmt of SITE_LAYOUT_FORMATS) {
        const pd = def.panel[fmt] || { w: "390px", h: "auto" };
        out[`panelW_${fmt}`] = sanitizeDimValue(readGmOrLs(`bot_${s}_panelW_${fmt}`, pd.w), pd.w);
        out[`panelH_${fmt}`] = sanitizeDimValue(readGmOrLs(`bot_${s}_panelH_${fmt}`, pd.h), pd.h);
    }
    for (const pos of SITE_LAYOUT_POSITIONS) {
        out[`panelOffsetX_${pos}`] = sanitizeOffsetValue(readGmOrLs(`bot_${s}_panelOffsetX_${pos}`, ""), "");
        out[`panelOffsetY_${pos}`] = sanitizeOffsetValue(readGmOrLs(`bot_${s}_panelOffsetY_${pos}`, ""), "");
    }
    return out;
}

function sanitizeSiteLayoutEntry(site, raw) {
    if (!isPlainRecord(raw)) return null;
    const s = site === "cg" ? "cg" : "cc";
    const def = SITE_UI_DEFAULTS[s] || SITE_UI_DEFAULTS.cc;
    const out = {};
    if (typeof raw.menuPosition === "string" && VALID_MENU_POSITIONS.has(raw.menuPosition)) {
        out.menuPosition = raw.menuPosition;
    }
    if (typeof raw.isMini === "boolean") out.isMini = raw.isMini;
    if ("pX" in raw) out.pX = sanitizeOffsetValue(raw.pX, "auto");
    if ("pY" in raw) out.pY = sanitizeOffsetValue(raw.pY, 0);
    if ("tallyW" in raw) out.tallyW = sanitizeDimValue(raw.tallyW, def.tally.w);
    if ("tallyH" in raw) out.tallyH = sanitizeDimValue(raw.tallyH, def.tally.h);
    if ("tallyX" in raw) out.tallyX = sanitizeOffsetValue(raw.tallyX, def.tally.x);
    if ("tallyY" in raw) out.tallyY = sanitizeOffsetValue(raw.tallyY, def.tally.y);
    for (const fmt of SITE_LAYOUT_FORMATS) {
        const pd = def.panel[fmt] || { w: "390px", h: "auto" };
        if (`panelW_${fmt}` in raw) out[`panelW_${fmt}`] = sanitizeDimValue(raw[`panelW_${fmt}`], pd.w);
        if (`panelH_${fmt}` in raw) out[`panelH_${fmt}`] = sanitizeDimValue(raw[`panelH_${fmt}`], pd.h);
    }
    for (const pos of SITE_LAYOUT_POSITIONS) {
        if (`panelOffsetX_${pos}` in raw) out[`panelOffsetX_${pos}`] = sanitizeOffsetValue(raw[`panelOffsetX_${pos}`], "");
        if (`panelOffsetY_${pos}` in raw) out[`panelOffsetY_${pos}`] = sanitizeOffsetValue(raw[`panelOffsetY_${pos}`], "");
    }
    return Object.keys(out).length ? out : null;
}

function readSavedModelSetting(modelId, key) {
    const validId = VALID_MODEL_IDS.has(modelId) ? modelId : DEFAULT_SETTINGS.localModelId;
    const m = getEngineById(validId);
    const d = m.defaults || {};
    let v = gmGetSync(`m_${validId}_${key}`);
    if (v === undefined || v === null) v = lsGet(`m_${validId}_${key}`, undefined);
    if (key === "localLimitStrength" || key === "localShowWDL" || key === "localHmTacticalGuard") {
        if (v !== undefined && v !== null) return Boolean(v);
        if (key === "localHmTacticalGuard") return Boolean(d.hmTacticalGuard ?? true);
        return key === "localLimitStrength" ? Boolean(d.limitStrength ?? false) : Boolean(d.showWDL ?? false);
    }
    if (Object.prototype.hasOwnProperty.call(MODEL_SETTING_LIMITS, key)) {
        const [defKey, fallback, min, max] = MODEL_SETTING_LIMITS[key];
        const defVal = d[defKey] ?? fallback;
        return clampNum(v !== undefined && v !== null ? v : defVal, defVal, min, max);
    }
    return v;
}

const CONFIG_SECTIONS = [
    {
        id: "engine",
        label: "Engine & Analysis",
        children: [
            { id: "engine_mode", label: "Mode, Depth & Focus", keys: ["engineMode", "depth", "autoFallback", "autoRun", "maxThinkingTime", "searchMoves", "engineFocus", "maiaFocus", "focusAttack", "focusSafety", "focusSimplify", "focusTolerance", "playInsufficientDraw", "checkmateTypeEnabled", "checkmateAutoDisable", "checkmateTypes"] },
            { id: "engine_autoskill", label: "Auto-Skill, Fatigue & Skill Reduction", keys: ["autoSkill", "autoSkillFatigue", "autoSkillEndurance", "autoSkillGoalElo", "autoSkillTcMin", "autoSkillTcSec", "autoSkillTcIncMin", "autoSkillTcIncSec", "autoSkillMin", "autoSkillAvg", "autoSkillMax", "skillReduction"] },
            { id: "engine_grading", label: "Move Grading, Explainer & Variants", keys: ["moveGrading", "showMoveExplainer", "gradeDepth", "gradeOrder", "gradeDisplay", "gradeEngine", "customGrades", "blunderGuard", "blunderGuardGrades"] }
        ]
    },
    {
        id: "automation",
        label: "Automation & Timing",
        children: [
            { id: "auto_move", label: "Auto-Move, Mouse & Premove", keys: ["autoMove", "autoMoveKeybind", "moveKeybind", "simulateMouse", "simThinkMarkings", "simCuriosity", "autoPremove", "premoveScrambleOnly", "autoHover", "minDelay", "maxDelay"] },
            { id: "auto_human", label: "Human Timing & Scramble", keys: ["humanMode", "humanPreset", "humanTimingMode", "humanTimeScale", "scrambleMode", "scrambleThresholdSec", "scrambleMinDelay", "scrambleMaxDelay", "scramblePremoveMode", "flagOppMode", "flagOppThresholdSec", "flagOppMinDelay", "flagOppMaxDelay"] },
            { id: "auto_queue", label: "Auto-Queue, Rematch & Match", keys: ["autoQueue", "autoQueueHumanDelay", "autoQueueDelay", "autoQueueMinDelay", "autoQueueMaxDelay", "autoQueueMaxGames", "autoRematch", "autoRematchMode", "autoRematchDelay", "autoRematchDeclineChance", "autoAbortLowGames", "autoAbortMinGames", "autoDrawEnabled"] },
            { id: "auto_puzzles", label: "Puzzles", keys: ["pzDepth", "pzAutoMove", "pzSimulateMouse", "pzMoveKeybind", "pzSpeed", "pzBarelyBeat", "pzStopRatingEnabled", "pzStopRating"] },
            { id: "auto_variants", label: "Variants (Isolated)", keys: ["varAutoRun", "varAutoMove", "varSimulateMouse", "varAutoHover", "varDepth", "varMinDelay", "varMaxDelay", "varMoveKeybind", "varHumanMode", "varHumanPreset", "varHumanTimeScale", "varScrambleMode", "varScrambleThresholdSec", "varScrambleMinDelay", "varScrambleMaxDelay", "varShowEvalBar", "varShowPVArrows", "varModelId"] }
        ]
    },
    {
        id: "visuals",
        label: "Visuals & Appearance",
        children: [
            { id: "vis_board", label: "Highlights, Arrows & Eval Bar", keys: ["visualType", "outlineWidth", "arrowOpacity", "arrowWidth", "visualDuration", "visualFadeOut", "highlightPersist", "highlightColor", "showPVArrows", "pvDepth", "pvShowNumbers", "pvCustomGradient", "pvStartColor", "pvEndColor", "showMultiBest", "multiBestCount", "multiBestBadgeMode", "showGhostBoard", "ghostBoardPlies", "ghostBoardOpacity", "showPremoveSuggestion", "showEvalBar"] },
            { id: "vis_tactical", label: "Tactical Overlays & Pins", keys: ["pieceDefenseDisplay", "showDefenseBoxes", "showThreatArrows", "showPinOverlays", "pinScope", "pieceDefenseSide"] },
            { id: "vis_theme", label: "Theme, Layout & Panel UI", keys: ["panelLayout", "uiDesign", "compactMode", "panicHideOverlays", "menuOpacity", "menuPosition", "themeBg", "themeText", "themeBorder", "themePrimary", "menuAnimationLevel", "language", "uiKeybind", "uiHidden", "hideUiConfirmed", "hiddenPanelItems", "collapsedSubpanels"] },
            { id: "vis_adv", label: "Advanced UI Style", prefix: /^adv[A-Z]/, keys: ["uiPreset"] },
            { id: "vis_streamer", label: "Streamer & Cosmetics", keys: ["streamerMode", "streamerStyle", "streamerHideOverlays", "streamerMousePreset", "streamerHideTargets", "streamerFakeName", "streamerFakeCountry", "streamerFakeAvatar", "fakeTitle", "fakeMembership"] }
        ]
    },
    {
        id: "studio",
        label: "Customization Studio",
        children: [
            { id: "studio_pieces", label: "Pieces", prefix: /^pm[A-Z]/ },
            { id: "studio_board", label: "Board", prefix: /^bm[A-Z]/ },
            { id: "studio_mouse", label: "Mouse & Physics", prefix: /^mm[A-Z]/ },
            { id: "studio_sounds", label: "Sound Packs", prefix: /^sm[A-Z]/ }
        ]
    },
    {
        id: "openings",
        label: "Openings & Books",
        children: [
            { id: "op_repertoire", label: "Repertoire & Custom Book", keys: ["openingBook", "forceOpening", "customOpeningChains", "openingToggles", "customBookEnabled"] },
            { id: "op_player", label: "Player Opening Book", keys: ["playerBookEnabled", "playerBookSite", "playerBookUser", "openingPlayerStats"] }
        ]
    },
    {
        id: "audio",
        label: "Audio, Music & History",
        children: [
            { id: "aud_tts", label: "Move Audio (TTS)", keys: ["moveAudio", "moveAudioMode", "moveAudioStyle", "moveAudioRate", "moveAudioVolume"] },
            { id: "aud_music", label: "Background Music", keys: ["musicTab", "musicGenre", "radioCategory", "ytCategory", "musicVolume", "musicLoop", "musicShuffle"] },
            { id: "aud_history", label: "Game History", keys: ["saveGameHistory"] }
        ]
    },
    {
        id: "models",
        label: "Local Engines & Models",
        children: [
            { id: "mod_global", label: "Active Model & Server", keys: ["localModelId", "localPerfPreset", "localServerUrl", "localServerDirect"] },
            { id: "mod_stockfish", label: "Stockfish Models", modelKind: "uci" },
            { id: "mod_maia", label: "ONNX Models (Maia-3 & Hivemind)", modelKind: "onnx" }
        ]
    },
    {
        id: "layout",
        label: "Site Layouts & Positions",
        children: [
            { id: "lay_cc", label: "Chess.com Layout", siteKey: "cc" },
            { id: "lay_cg", label: "Lichess Layout", siteKey: "cg" }
        ]
    }
];

function getAllConfigSectionIds() {
    const out = [];
    for (const sec of CONFIG_SECTIONS) {
        for (const ch of sec.children) out.push(ch.id);
    }
    return out;
}

function expandSelectedSections(selectedIds) {
    if (!selectedIds) return null;
    const raw = selectedIds instanceof Set ? selectedIds : new Set(Array.isArray(selectedIds) ? selectedIds : []);
    const expanded = new Set();
    for (const sec of CONFIG_SECTIONS) {
        const wholeOn = raw.has(sec.id);
        for (const ch of sec.children) {
            if (wholeOn || raw.has(ch.id)) expanded.add(ch.id);
        }
    }
    return expanded;
}

function filterConfigBySections(configObj, selectedIds = null) {
    if (!configObj || typeof configObj !== "object") return configObj;
    const expanded = expandSelectedSections(selectedIds);
    if (!expanded) return configObj;

    const allowedKeys = new Set();
    const allowedSites = new Set();
    let wantUci = false;
    let wantOnnx = false;

    for (const sec of CONFIG_SECTIONS) {
        for (const ch of sec.children) {
            if (!expanded.has(ch.id)) continue;
            if (Array.isArray(ch.keys)) {
                for (const k of ch.keys) allowedKeys.add(k);
            }
            if (ch.prefix) {
                for (const dk of Object.keys(DEFAULT_SETTINGS)) {
                    if (!MODEL_ONLY_KEYS.has(dk) && ch.prefix.test(dk)) allowedKeys.add(dk);
                }
            }
            if (ch.modelKind === "uci") wantUci = true;
            if (ch.modelKind === "onnx") wantOnnx = true;
            if (ch.siteKey) allowedSites.add(ch.siteKey);
        }
    }

    const outSettings = {};
    for (const [k, v] of Object.entries(configObj.settings || {})) {
        if (allowedKeys.has(k)) outSettings[k] = v;
    }

    const outModels = {};
    if (wantUci || wantOnnx) {
        for (const [mid, entry] of Object.entries(configObj.modelSettings || {})) {
            const isOnnx = getEngineById(mid).format === "onnx";
            if ((isOnnx && wantOnnx) || (!isOnnx && wantUci)) {
                outModels[mid] = entry;
            }
        }
    }

    const outLayout = {};
    for (const [s, entry] of Object.entries(configObj.siteLayout || {})) {
        if (allowedSites.has(s)) outLayout[s] = entry;
    }

    const res = { ...configObj, settings: outSettings, modelSettings: outModels, siteLayout: outLayout };
    if (configObj.meta && typeof configObj.meta === "object") {
        const validCount = Object.keys(outSettings).length +
            Object.values(outModels).reduce((acc, o) => acc + Object.keys(o || {}).length, 0) +
            Object.values(outLayout).reduce((acc, o) => acc + Object.keys(o || {}).length, 0);
        res.meta = { ...configObj.meta, validCount };
    }
    return res;
}

function getAvailableSectionsForConfig(configObj) {
    const out = new Set();
    if (!configObj || typeof configObj !== "object") return out;
    const sKeys = Object.keys(configObj.settings || {});
    const mIds = Object.keys(configObj.modelSettings || {});
    const lKeys = Object.keys(configObj.siteLayout || {});

    for (const sec of CONFIG_SECTIONS) {
        for (const ch of sec.children) {
            let hit = false;
            if (Array.isArray(ch.keys) && ch.keys.some((k) => sKeys.includes(k))) hit = true;
            if (!hit && ch.prefix && sKeys.some((k) => ch.prefix.test(k))) hit = true;
            if (!hit && ch.modelKind === "uci" && mIds.some((mid) => getEngineById(mid).format !== "onnx")) hit = true;
            if (!hit && ch.modelKind === "onnx" && mIds.some((mid) => getEngineById(mid).format === "onnx")) hit = true;
            if (!hit && ch.siteKey && lKeys.includes(ch.siteKey)) hit = true;
            if (hit) out.add(ch.id);
        }
    }
    return out;
}

function exportConfigPayload(options = {}) {
    const outSettings = {};
    for (const k of Object.keys(DEFAULT_SETTINGS)) {
        if (MODEL_ONLY_KEYS.has(k)) continue;
        outSettings[k] = cloneSettingVal(k, settings[k]);
    }
    const modelSettings = {};
    for (const eng of LOCAL_ENGINES) {
        const entry = {};
        for (const mk of MODEL_ONLY_KEYS) {
            entry[mk] = readSavedModelSetting(eng.id, mk);
        }
        modelSettings[eng.id] = entry;
    }
    const siteLayout = {};
    for (const s of SITE_KEYS) {
        siteLayout[s] = readSiteLayout(s);
    }
    const full = {
        app: "best-cheat-for-chess-lichess",
        format: 2,
        version: getScriptVersion(),
        exportedAt: new Date().toISOString(),
        settings: outSettings,
        modelSettings,
        siteLayout
    };
    if (options && options.sections) {
        const expanded = expandSelectedSections(options.sections);
        const filtered = filterConfigBySections(full, expanded);
        filtered.sections = Array.from(expanded);
        return filtered;
    }
    return full;
}

function parseImportedConfig(rawText) {
    let data;
    try {
        data = JSON.parse(String(rawText || ""));
    } catch (_) {
        return { ok: false, error: "Invalid JSON file." };
    }
    if (!isPlainRecord(data)) {
        return { ok: false, error: "Config file must be a JSON object." };
    }
    const rawSettings = isPlainRecord(data.settings) ? data.settings : data;
    const cleanSettings = {};
    let ignoredCount = 0;

    for (const key of Object.keys(rawSettings)) {
        if (UNSAFE_KEYS.has(key)) continue;
        if (!Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, key) || MODEL_ONLY_KEYS.has(key)) {
            if (!isPlainRecord(data.settings) && ["app", "format", "version", "exportedAt", "modelSettings", "siteLayout"].includes(key)) continue;
            ignoredCount++;
            continue;
        }
        let val = rawSettings[key];
        const defVal = DEFAULT_SETTINGS[key];
        if (key === "visualType" && val === "boxes") val = "arrow";
        if (key === "engineMode" && val === "sfonline") val = "cloud";

        if (key === "customOpeningChains") {
            if (!Array.isArray(val)) { ignoredCount++; continue; }
            cleanSettings[key] = sanitizeCustomOpeningChains(val);
        } else if (key === "openingPlayerStats") {
            const ps = sanitizeOpeningPlayerStats(val);
            if (ps === undefined) { ignoredCount++; continue; }
            cleanSettings[key] = ps;
        } else if (RECORD_SETTING_KEYS.has(key)) {
            const rec = sanitizeRecordObject(key, val);
            if (!rec) { ignoredCount++; continue; }
            cleanSettings[key] = rec;
        } else if (typeof defVal === "boolean") {
            if (typeof val !== "boolean") { ignoredCount++; continue; }
            cleanSettings[key] = val;
        } else if (typeof defVal === "number") {
            const num = Number(val);
            if (!Number.isFinite(num)) { ignoredCount++; continue; }
            const lim = NUMERIC_SETTING_LIMITS[key];
            cleanSettings[key] = lim ? Math.max(lim[0], Math.min(lim[1], num)) : num;
        } else if (typeof defVal === "string") {
            if (typeof val !== "string") { ignoredCount++; continue; }
            if (COLOR_HEX_KEYS.has(key)) {
                cleanSettings[key] = /^#[0-9a-f]{6}$/i.test(val.trim()) ? val.trim() : defVal;
            } else if (COLOR_CSS_KEYS.has(key)) {
                cleanSettings[key] = isSafeCssColor(val) ? val.trim() : defVal;
            } else if (key === "menuPosition") {
                cleanSettings[key] = VALID_MENU_POSITIONS.has(val) ? val : defVal;
            } else {
                cleanSettings[key] = normalizeSettingValue(key, val);
            }
        }
    }

    const cleanModelSettings = {};
    if (isPlainRecord(data.modelSettings)) {
        for (const mid of Object.keys(data.modelSettings)) {
            if (UNSAFE_KEYS.has(mid) || !VALID_MODEL_IDS.has(mid)) { ignoredCount++; continue; }
            const rawModel = data.modelSettings[mid];
            if (!isPlainRecord(rawModel)) { ignoredCount++; continue; }
            const mDef = getEngineById(mid).defaults || {};
            const entry = {};
            for (const mk of Object.keys(rawModel)) {
                if (UNSAFE_KEYS.has(mk) || !MODEL_ONLY_KEYS.has(mk)) { ignoredCount++; continue; }
                const rv = rawModel[mk];
                if (mk === "localLimitStrength" || mk === "localShowWDL" || mk === "localHmTacticalGuard") {
                    if (typeof rv !== "boolean") { ignoredCount++; continue; }
                    entry[mk] = rv;
                } else if (Object.prototype.hasOwnProperty.call(MODEL_SETTING_LIMITS, mk)) {
                    const num = Number(rv);
                    if (!Number.isFinite(num)) { ignoredCount++; continue; }
                    const [defKey, fallback, min, max] = MODEL_SETTING_LIMITS[mk];
                    entry[mk] = clampNum(num, mDef[defKey] ?? fallback, min, max);
                }
            }
            if (Object.keys(entry).length) cleanModelSettings[mid] = entry;
        }
    }

    const cleanSiteLayout = {};
    if (isPlainRecord(data.siteLayout)) {
        for (const s of Object.keys(data.siteLayout)) {
            if (UNSAFE_KEYS.has(s) || !SITE_KEYS.includes(s)) { ignoredCount++; continue; }
            const entry = sanitizeSiteLayoutEntry(s, data.siteLayout[s]);
            if (entry) cleanSiteLayout[s] = entry;
        }
    }

    const totalKeys = Object.keys(cleanSettings).length +
        Object.values(cleanModelSettings).reduce((acc, obj) => acc + Object.keys(obj).length, 0) +
        Object.values(cleanSiteLayout).reduce((acc, obj) => acc + Object.keys(obj).length, 0);
    if (totalKeys === 0) {
        return { ok: false, error: "No valid settings found in this config file." };
    }

    return {
        ok: true,
        meta: {
            format: Number(data.format) || 1,
            version: typeof data.version === "string" ? data.version : "",
            exportedAt: typeof data.exportedAt === "string" ? data.exportedAt : "",
            validCount: totalKeys,
            ignoredCount
        },
        settings: cleanSettings,
        modelSettings: cleanModelSettings,
        siteLayout: cleanSiteLayout
    };
}

function diffOpeningToggles(beforeObj, afterObj) {
    const b = isPlainRecord(beforeObj) ? beforeObj : {};
    const a = isPlainRecord(afterObj) ? afterObj : {};
    const allIds = Array.from(new Set([...Object.keys(b), ...Object.keys(a)])).sort();
    const changed = [];
    for (const id of allIds) {
        const bw = b[id] ? (b[id].w !== false) : true;
        const bb = b[id] ? (b[id].b !== false) : true;
        const aw = a[id] ? (a[id].w !== false) : true;
        const ab = a[id] ? (a[id].b !== false) : true;
        if (bw !== aw || bb !== ab) {
            const parts = [];
            if (bw !== aw) parts.push(`W:${bw ? "On" : "Off"}→${aw ? "On" : "Off"}`);
            if (bb !== ab) parts.push(`B:${bb ? "On" : "Off"}→${ab ? "On" : "Off"}`);
            changed.push(`${id} (${parts.join(", ")})`);
        }
    }
    return changed;
}

function summarizePlayerStats(ps) {
    if (!ps || !isPlainRecord(ps)) return "None";
    return `${ps.user || "Unknown"} (${ps.site || "chesscom"}, ${ps.scannedGames || 0}g)`;
}

function diffRecordValues(beforeObj, afterObj) {
    const b = isPlainRecord(beforeObj) ? beforeObj : {};
    const a = isPlainRecord(afterObj) ? afterObj : {};
    const allKeys = Array.from(new Set([...Object.keys(b), ...Object.keys(a)])).sort();
    const changed = [];
    for (const k of allKeys) {
        const bv = Boolean(b[k]);
        const av = Boolean(a[k]);
        if (bv !== av) changed.push(`${k}: ${bv ? "On" : "Off"} → ${av ? "On" : "Off"}`);
    }
    return changed;
}

function diffImportedConfig(parsed) {
    const diffs = [];
    if (!parsed || !parsed.ok) return diffs;
    for (const key of Object.keys(parsed.settings || {})) {
        const before = settings[key];
        const after = parsed.settings[key];
        if (key === "openingToggles") {
            const rd = diffOpeningToggles(before, after);
            if (rd.length) diffs.push({ scope: "general", key, before, after, recordDiff: rd });
        } else if (key === "customOpeningChains") {
            const bArr = sanitizeCustomOpeningChains(before);
            const aArr = sanitizeCustomOpeningChains(after);
            if (JSON.stringify(bArr) !== JSON.stringify(aArr)) {
                diffs.push({
                    scope: "general",
                    key,
                    before: `${bArr.length} chain${bArr.length === 1 ? "" : "s"}`,
                    after: `${aArr.length} chain${aArr.length === 1 ? "" : "s"}`
                });
            }
        } else if (key === "openingPlayerStats") {
            const bs = JSON.stringify(before || null);
            const as = JSON.stringify(after || null);
            if (bs !== as) {
                diffs.push({
                    scope: "general",
                    key,
                    before: summarizePlayerStats(before),
                    after: summarizePlayerStats(after)
                });
            }
        } else if (RECORD_SETTING_KEYS.has(key)) {
            const rd = diffRecordValues(before, after);
            if (rd.length) diffs.push({ scope: "general", key, before, after, recordDiff: rd });
        } else if (before !== after) {
            diffs.push({ scope: "general", key, before, after });
        }
    }
    const activeMid = parsed.settings?.localModelId || settings.localModelId || DEFAULT_SETTINGS.localModelId;
    for (const mid of Object.keys(parsed.modelSettings || {})) {
        const eng = getEngineById(mid);
        const entry = parsed.modelSettings[mid];
        for (const mk of Object.keys(entry)) {
            const before = (mid === activeMid && settings[mk] !== undefined) ? settings[mk] : readSavedModelSetting(mid, mk);
            const after = entry[mk];
            if (before !== after) {
                diffs.push({ scope: "model", modelId: mid, modelLabel: eng.label || mid, key: mk, before, after });
            }
        }
    }
    for (const s of Object.keys(parsed.siteLayout || {})) {
        const curLayout = readSiteLayout(s);
        const nextLayout = parsed.siteLayout[s];
        const siteLabel = s === "cg" ? "Lichess" : "Chess.com";
        for (const lk of Object.keys(nextLayout)) {
            if (curLayout[lk] !== nextLayout[lk]) {
                diffs.push({ scope: "layout", site: s, siteLabel, key: lk, before: curLayout[lk], after: nextLayout[lk] });
            }
        }
    }
    return diffs;
}

function applyImportedConfig(parsed) {
    if (!parsed || !parsed.ok) return { appliedSettings: 0, appliedModels: 0, appliedLayouts: 0 };
    let appliedSettings = 0;
    let appliedModels = 0;
    let appliedLayouts = 0;
    for (const [key, val] of Object.entries(parsed.settings || {})) {
        if (key === "openingPlayerStats") {
            const cloned = cloneSettingVal(key, val);
            settings[key] = cloned;
            gmSave(`bot_${key}`, cloned);
        } else {
            saveSetting(key, cloneSettingVal(key, val));
        }
        appliedSettings++;
    }
    for (const [mid, entry] of Object.entries(parsed.modelSettings || {})) {
        for (const [mk, mv] of Object.entries(entry)) {
            saveModelSetting(mk, mv, mid);
            appliedModels++;
        }
    }
    const curSite = getSiteKey();
    for (const [s, entry] of Object.entries(parsed.siteLayout || {})) {
        for (const [lk, lv] of Object.entries(entry)) {
            gmSave(`bot_${s}_${lk}`, lv);
            if (s === curSite && lk === "menuPosition") settings.menuPosition = lv;
            appliedLayouts++;
        }
    }
    loadModelSettings(isFairyVariantContext() ? (settings.varModelId || "fairy_st") : (settings.localModelId || DEFAULT_SETTINGS.localModelId));
    state.uiVisible = !settings.uiHidden;
    try {
        const { r, g, b } = hexToRgb(settings.highlightColor || DEFAULT_SETTINGS.highlightColor);
        const hsl = rgbToHsl(r, g, b);
        state.h = hsl.h; state.s = hsl.s; state.l = hsl.l;
    } catch (_) {}
    return { appliedSettings, appliedModels, appliedLayouts };
}

let _gmHydrateStarted = false;
async function hydrateSettingsFromGmAsync(onDone = null, opts = {}) {
    if (_gmHydrateStarted && !opts?.force) return false;
    if (typeof GM === "undefined" || typeof GM.getValue !== "function") return false;
    _gmHydrateStarted = true;
    const site = getSiteKey();
    const keys = [];
    const seen = new Set();
    const addKey = (k) => { if (k && !seen.has(k)) { seen.add(k); keys.push(k); } };
    for (const k of Object.keys(DEFAULT_SETTINGS)) {
        if (MODEL_ONLY_KEYS.has(k)) continue;
        addKey(SITE_ONLY_KEYS.has(k) ? `bot_${site}_${k}` : `bot_${k}`);
    }
    for (const eng of LOCAL_ENGINES) {
        for (const mk of MODEL_ONLY_KEYS) addKey(`m_${eng.id}_${mk}`);
    }
    for (const s of SITE_KEYS) {
        addKey(`bot_${s}_menuPosition`);
        addKey(`bot_${s}_isMini`);
        addKey(`bot_${s}_pX`);
        addKey(`bot_${s}_pY`);
        addKey(`bot_${s}_wsSidebarW`);
        addKey(`bot_${s}_tallyW`);
        addKey(`bot_${s}_tallyH`);
        addKey(`bot_${s}_tallyX`);
        addKey(`bot_${s}_tallyY`);
        for (const fmt of SITE_LAYOUT_FORMATS) {
            addKey(`bot_${s}_panelW_${fmt}`);
            addKey(`bot_${s}_panelH_${fmt}`);
        }
        for (const pos of SITE_LAYOUT_POSITIONS) {
            addKey(`bot_${s}_panelOffsetX_${pos}`);
            addKey(`bot_${s}_panelOffsetY_${pos}`);
        }
    }
    addKey("bot_autoQueuePlayedCount");
    addKey("bot_pendingRematchPath");
    addKey("bot_configPresets_v1");
    addKey("bot_discordToastSeen_v1");
    addKey("bot_silentMode");
    addKey("bot_pzSilentMode");

    _gmHydrateInFlight = true;
    _gmDirtyKeys.clear();
    let changed = false;
    try {
        const batchSize = 24;
        for (let i = 0; i < keys.length; i += batchSize) {
            const slice = keys.slice(i, i + batchSize);
            await Promise.all(slice.map(async (k) => {
                try {
                    const val = await GM.getValue(k);
                    if (val !== undefined && val !== null && !_gmDirtyKeys.has(k)) {
                        const prev = _gmAsyncCache.get(k);
                        const isDiff = (typeof val === "object" && typeof prev === "object" && prev !== null)
                            ? (JSON.stringify(prev) !== JSON.stringify(val))
                            : (prev !== val);
                        if (isDiff) {
                            _gmAsyncCache.set(k, val);
                            lsSet(k, val);
                            changed = true;
                        }
                    }
                } catch (_) {}
            }));
        }
        _gmHydrated = true;
    } finally {
        _gmHydrateInFlight = false;
    }
    if (changed) {
        loadSettings();
        if (typeof onDone === "function") {
            try { onDone(true); } catch (_) {}
        }
    }
    return changed;
}

Object.assign(exports, {
    lsGet,
    lsSet,
    readGmOrLs,
    getSiteKey,
    SITE_UI_DEFAULTS,
    SITE_ONLY_KEYS,
    SITE_KEYS,
    SITE_LAYOUT_FORMATS,
    SITE_LAYOUT_POSITIONS,
    gmSave,
    hydrateSettingsFromGmAsync,
    saveSetting,
    saveModelSetting,
    loadModelSettings,
    MODEL_ONLY_KEYS,
    loadSettings,
    CONFIG_SECTIONS,
    getAllConfigSectionIds,
    expandSelectedSections,
    filterConfigBySections,
    getAvailableSectionsForConfig,
    readSavedModelSetting,
    readSiteLayout,
    exportConfigPayload,
    parseImportedConfig,
    diffImportedConfig,
    applyImportedConfig
});
