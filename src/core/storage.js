const { LOCAL_ENGINES, getEngineById } = require("../engines/registry.js");
const { state, DEFAULT_SETTINGS, settings } = require("./state.js");
const VALID_MODEL_IDS = new Set(LOCAL_ENGINES.map((e) => e.id));
const VALID_LANGUAGES = new Set(["en", "es", "fr", "de", "pt", "ru", "zh", "hi", "ar", "tr", "vi"]);
const VALID_LAYOUTS = new Set(["single", "double", "tabs"]);
const VALID_MOVE_AUDIO_MODES = new Set(["best", "played", "both"]);
const VALID_MOVE_AUDIO_STYLES = new Set(["standard", "semantic"]);
const VALID_STREAMER_STYLES = new Set(["off", "blur", "hide"]);
const VALID_STREAMER_MOUSE_PRESETS = new Set(["custom", "win11", "win_dark", "macos", "macos_light", "linux_adwaita", "chromeos", "stealth_sys"]);
const RECORD_SETTING_KEYS = new Set(["openingToggles", "customGrades", "hiddenPanelItems", "streamerHideTargets"]);
const isPlainRecord = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const clampNum = (raw, fallback, min, max) => {
    const n = Number(raw);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
};
function normalizeSettingValue(key, val) {
    if (key === "localModelId") return VALID_MODEL_IDS.has(val) ? val : DEFAULT_SETTINGS.localModelId;
    if (key === "language") return VALID_LANGUAGES.has(val) ? val : DEFAULT_SETTINGS.language;
    if (key === "panelLayout") return VALID_LAYOUTS.has(val) ? val : DEFAULT_SETTINGS.panelLayout;
    if (key === "highlightColor") return (typeof val === "string" && /^#[0-9a-f]{6}$/i.test(val)) ? val : DEFAULT_SETTINGS.highlightColor;
    if (key === "moveAudioMode") return VALID_MOVE_AUDIO_MODES.has(val) ? val : DEFAULT_SETTINGS.moveAudioMode;
    if (key === "moveAudioStyle") return VALID_MOVE_AUDIO_STYLES.has(val) ? val : DEFAULT_SETTINGS.moveAudioStyle;
    if (key === "moveAudioRate") return clampNum(val, DEFAULT_SETTINGS.moveAudioRate, 0.7, 1.6);
    if (key === "moveAudioVolume") return clampNum(val, DEFAULT_SETTINGS.moveAudioVolume, 0.1, 1.0);
    if (key === "streamerStyle") return VALID_STREAMER_STYLES.has(val) ? val : DEFAULT_SETTINGS.streamerStyle;
    if (key === "streamerMousePreset") return VALID_STREAMER_MOUSE_PRESETS.has(val) ? val : DEFAULT_SETTINGS.streamerMousePreset;
    if (RECORD_SETTING_KEYS.has(key)) return isPlainRecord(val) ? { ...val } : { ...DEFAULT_SETTINGS[key] };
    return val;
}
const { hexToRgb, rgbToHsl } = require("./colors.js");
const { isCgSite } = require("./config.js");

// --- SAVE/LOAD HELPERS ---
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
    if (h.includes("chess.com")) return "cc";
    return isCgSite() ? "cg" : "cc";
}

const SITE_UI_DEFAULTS = {
    cc: {
        menuPosition: "top-right",
        panel: {
            single: { w: "390px", h: "auto", minW: 390 },
            double: { w: "560px", h: "auto", minW: 460 },
            tabs:   { w: "390px", h: "auto", minW: 390 },
            puzzle: { w: "438px", h: "auto", minW: 390 }
        },
        tally: { w: "276px", h: "auto", minW: 240, minH: 180, x: "auto", y: 64, right: 340 }
    },
    cg: {
        menuPosition: "top-right",
        panel: {
            single: { w: "390px", h: "auto", minW: 390 },
            double: { w: "560px", h: "auto", minW: 460 },
            tabs:   { w: "390px", h: "auto", minW: 390 },
            puzzle: { w: "438px", h: "auto", minW: 390 }
        },
        tally: { w: "276px", h: "auto", minW: 240, minH: 180, x: "auto", y: 64, right: 340 }
    }
};

const SITE_ONLY_KEYS = new Set(["menuPosition"]);

function gmSave(storageKey, val) {
    let gmOk = false;
    try { if (typeof GM_setValue === "function") { GM_setValue(storageKey, val); gmOk = true; } } catch(_) {}
    if (!gmOk) lsSet(storageKey, val);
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
    localMaiaTopP: ["maiaTopP", 0.95, 0.1, 1.0]
};
function saveModelSetting(key, val, modelId) {
    const rawMid = modelId || settings.localModelId || DEFAULT_SETTINGS.localModelId;
    const mid = VALID_MODEL_IDS.has(rawMid) ? rawMid : DEFAULT_SETTINGS.localModelId;
    let safeVal = val;
    if (key === "localLimitStrength" || key === "localShowWDL") {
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
        let v;
        try { v = GM_getValue(`m_${validId}_${k}`); } catch(_) {}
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
}

// Keys managed exclusively by loadModelSettings — do not load via bot_ prefix
const MODEL_ONLY_KEYS = new Set([
    "localHashMB","localMoveOverhead","localSkillLevel","localLimitStrength",
    "localElo","localShowWDL","localMinThinkTime","localSlowMover","localContempt",
    "localMaiaElo","localMaiaTemp","localMaiaTopP"
]);

function loadSettings() {
    const site = getSiteKey();
    Object.keys(DEFAULT_SETTINGS).forEach((k) => {
        // Skip model-specific keys — loadModelSettings() handles them
        if (MODEL_ONLY_KEYS.has(k)) return;
        const storageKey = SITE_ONLY_KEYS.has(k) ? `bot_${site}_${k}` : `bot_${k}`;
        let saved;
        // Try GM storage first
        try { saved = GM_getValue(storageKey); } catch(_) {}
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
    for (const k of ["localModelId", "language", "panelLayout", "highlightColor", "moveAudioMode", "moveAudioStyle", "moveAudioRate", "moveAudioVolume", "streamerStyle", "streamerMousePreset", "openingToggles", "customGrades", "hiddenPanelItems", "streamerHideTargets"]) {
        const prev = settings[k];
        const safe = normalizeSettingValue(k, prev);
        settings[k] = safe;
        if (safe !== prev && (!isPlainRecord(prev) || !isPlainRecord(safe))) {
            gmSave(SITE_ONLY_KEYS.has(k) ? `bot_${site}_${k}` : `bot_${k}`, safe);
        }
    }
    // Merge legacy silentMode / pzSilentMode into unified Streamer Mode
    let legSilent, legPzSilent, hasStreamerSaved;
    try { legSilent = GM_getValue("bot_silentMode"); } catch (_) {}
    if (legSilent === undefined || legSilent === null) legSilent = lsGet("bot_silentMode", false);
    try { legPzSilent = GM_getValue("bot_pzSilentMode"); } catch (_) {}
    if (legPzSilent === undefined || legPzSilent === null) legPzSilent = lsGet("bot_pzSilentMode", false);
    try { hasStreamerSaved = GM_getValue("bot_streamerMode"); } catch (_) {}
    if ((hasStreamerSaved === undefined || hasStreamerSaved === null) && localStorage.getItem("bot_streamerMode") === null && (legSilent === true || legPzSilent === true)) {
        settings.streamerMode = true;
        settings.streamerHideOverlays = true;
        gmSave("bot_streamerMode", true);
        gmSave("bot_streamerHideOverlays", true);
    }
    if (!settings.uiKeybind || String(settings.uiKeybind).trim() === "") {
        settings.uiKeybind = "Alt+H";
    }
    settings.streamerHideTargets = {
        ...DEFAULT_SETTINGS.streamerHideTargets,
        ...(isPlainRecord(settings.streamerHideTargets) ? settings.streamerHideTargets : {})
    };
    let gmBox, gmArr;
    try { gmBox = GM_getValue("bot_showDefenseBoxes"); } catch(_) {}
    try { gmArr = GM_getValue("bot_showThreatArrows"); } catch(_) {}
    const lsBox = lsGet("bot_showDefenseBoxes", undefined);
    const lsArr = lsGet("bot_showThreatArrows", undefined);
    if ((gmBox === undefined || gmBox === null) && lsBox === undefined && (settings.pieceDefenseDisplay === "boxes" || settings.pieceDefenseDisplay === "both")) {
        settings.showDefenseBoxes = true;
    }
    if ((gmArr === undefined || gmArr === null) && lsArr === undefined && (settings.pieceDefenseDisplay === "arrows" || settings.pieceDefenseDisplay === "both")) {
        settings.showThreatArrows = true;
    }
    let gmScramble;
    try { gmScramble = GM_getValue("bot_scrambleMode"); } catch (_) {}
    const hasSavedScramble = gmScramble !== undefined && gmScramble !== null;
    let lsScramble = null;
    try { lsScramble = localStorage.getItem("bot_scrambleMode"); } catch (_) {}
    if (!hasSavedScramble && lsScramble === null && settings.humanMode) {
        settings.scrambleMode = true;
    }
    let gmMinQ;
    try { gmMinQ = GM_getValue("bot_autoQueueMinDelay"); } catch (_) {}
    const hasMinQ = gmMinQ !== undefined && gmMinQ !== null;
    let lsMinQ = null;
    try { lsMinQ = localStorage.getItem("bot_autoQueueMinDelay"); } catch (_) {}
    if (!hasMinQ && lsMinQ === null && settings.autoQueueDelay && settings.autoQueueDelay !== 2) {
        settings.autoQueueMinDelay = Math.max(0.5, Number(settings.autoQueueDelay) || 2);
        settings.autoQueueMaxDelay = Math.max(settings.autoQueueMinDelay, Number(settings.autoQueueDelay) || 2);
    }
    loadModelSettings(settings.localModelId || "sf19_lite");
    let savedQCount;
    try { savedQCount = GM_getValue("bot_autoQueuePlayedCount"); } catch(_) {}
    if (savedQCount === undefined || savedQCount === null) savedQCount = lsGet("bot_autoQueuePlayedCount", 0);
    state.autoQueuePlayedCount = settings.autoQueue ? Math.max(0, parseInt(savedQCount, 10) || 0) : 0;
    if (!settings.autoQueue) gmSave("bot_autoQueuePlayedCount", 0);
    state.uiVisible = !settings.uiHidden;
    // Init HSL from loaded highlightColor so color picker is correct on first load
    try {
        const { r, g, b } = hexToRgb(settings.highlightColor || "#00eeff");
        const _hsl = rgbToHsl(r, g, b);
        state.h = _hsl.h; state.s = _hsl.s; state.l = _hsl.l;
    } catch(_) { state.h = 185; state.s = 100; state.l = 50; }
}

Object.assign(exports, {
    lsGet,
    lsSet,
    getSiteKey,
    SITE_UI_DEFAULTS,
    SITE_ONLY_KEYS,
    gmSave,
    saveSetting,
    saveModelSetting,
    loadModelSettings,
    MODEL_ONLY_KEYS,
    loadSettings
});
