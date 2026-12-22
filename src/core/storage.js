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
const { isCgSite, getScriptVersion } = require("./config.js");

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
            double: { w: "560px", h: "auto", minW: 500 },
            tabs:   { w: "390px", h: "auto", minW: 390 },
            puzzle: { w: "438px", h: "auto", minW: 390 }
        },
        tally: { w: "276px", h: "auto", minW: 240, minH: 180, x: "auto", y: 64, right: 340 }
    },
    cg: {
        menuPosition: "top-right",
        panel: {
            single: { w: "390px", h: "auto", minW: 390 },
            double: { w: "560px", h: "auto", minW: 500 },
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

const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const CONFIG_EXCLUDED_KEYS = new Set(["openingPlayerStats"]);
const NUMERIC_SETTING_LIMITS = {
    depth: [1, 30],
    gradeDepth: [10, 20],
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
    autoQueueMinDelay: [0.5, 180],
    autoQueueMaxDelay: [0.5, 180],
    autoQueueMaxGames: [0, 999],
    autoRematchDelay: [0.3, 60],
    minDelay: [0, 180],
    maxDelay: [0, 180],
    focusAttack: [0, 100],
    focusSafety: [0, 100],
    focusSimplify: [0, 100],
    focusTolerance: [10, 100],
    autoSkillMin: [600, 3190],
    autoSkillAvg: [600, 3190],
    autoSkillMax: [600, 3190],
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

function sanitizeRecordObject(key, raw) {
    if (!isPlainRecord(raw)) return null;
    const out = key === "streamerHideTargets" ? { ...DEFAULT_SETTINGS.streamerHideTargets } : {};
    for (const rk of Object.keys(raw)) {
        if (UNSAFE_KEYS.has(rk)) continue;
        if (typeof raw[rk] === "boolean") out[rk] = raw[rk];
    }
    return out;
}

function readSavedModelSetting(modelId, key) {
    const validId = VALID_MODEL_IDS.has(modelId) ? modelId : DEFAULT_SETTINGS.localModelId;
    const m = getEngineById(validId);
    const d = m.defaults || {};
    let v;
    try { v = GM_getValue(`m_${validId}_${key}`); } catch (_) {}
    if (v === undefined || v === null) v = lsGet(`m_${validId}_${key}`, undefined);
    if (key === "localLimitStrength" || key === "localShowWDL") {
        if (v !== undefined && v !== null) return Boolean(v);
        return key === "localLimitStrength" ? Boolean(d.limitStrength ?? false) : Boolean(d.showWDL ?? false);
    }
    if (Object.prototype.hasOwnProperty.call(MODEL_SETTING_LIMITS, key)) {
        const [defKey, fallback, min, max] = MODEL_SETTING_LIMITS[key];
        const defVal = d[defKey] ?? fallback;
        return clampNum(v !== undefined && v !== null ? v : defVal, defVal, min, max);
    }
    return v;
}

function exportConfigPayload() {
    const outSettings = {};
    for (const k of Object.keys(DEFAULT_SETTINGS)) {
        if (MODEL_ONLY_KEYS.has(k) || CONFIG_EXCLUDED_KEYS.has(k)) continue;
        const val = settings[k];
        if (RECORD_SETTING_KEYS.has(k)) {
            outSettings[k] = isPlainRecord(val) ? { ...val } : { ...DEFAULT_SETTINGS[k] };
        } else {
            outSettings[k] = val;
        }
    }
    const modelSettings = {};
    for (const eng of LOCAL_ENGINES) {
        const entry = {};
        for (const mk of MODEL_ONLY_KEYS) {
            entry[mk] = readSavedModelSetting(eng.id, mk);
        }
        modelSettings[eng.id] = entry;
    }
    return {
        app: "best-cheat-for-chess-lichess",
        format: 1,
        version: getScriptVersion(),
        exportedAt: new Date().toISOString(),
        settings: outSettings,
        modelSettings
    };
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
        if (!Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, key) || MODEL_ONLY_KEYS.has(key) || CONFIG_EXCLUDED_KEYS.has(key)) {
            if (!isPlainRecord(data.settings) && ["app", "format", "version", "exportedAt", "modelSettings"].includes(key)) continue;
            ignoredCount++;
            continue;
        }
        let val = rawSettings[key];
        const defVal = DEFAULT_SETTINGS[key];
        if (key === "visualType" && val === "boxes") val = "arrow";
        if (key === "engineMode" && val === "sfonline") val = "cloud";

        if (RECORD_SETTING_KEYS.has(key)) {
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
            cleanSettings[key] = normalizeSettingValue(key, val);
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
                if (mk === "localLimitStrength" || mk === "localShowWDL") {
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

    const totalKeys = Object.keys(cleanSettings).length +
        Object.values(cleanModelSettings).reduce((acc, obj) => acc + Object.keys(obj).length, 0);
    if (totalKeys === 0) {
        return { ok: false, error: "No valid settings found in this config file." };
    }

    return {
        ok: true,
        meta: {
            version: typeof data.version === "string" ? data.version : "",
            exportedAt: typeof data.exportedAt === "string" ? data.exportedAt : "",
            validCount: totalKeys,
            ignoredCount
        },
        settings: cleanSettings,
        modelSettings: cleanModelSettings
    };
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
        if (RECORD_SETTING_KEYS.has(key)) {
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
    return diffs;
}

function applyImportedConfig(parsed) {
    if (!parsed || !parsed.ok) return { appliedSettings: 0, appliedModels: 0 };
    let appliedSettings = 0;
    let appliedModels = 0;
    for (const [key, val] of Object.entries(parsed.settings || {})) {
        saveSetting(key, RECORD_SETTING_KEYS.has(key) ? { ...val } : val);
        appliedSettings++;
    }
    for (const [mid, entry] of Object.entries(parsed.modelSettings || {})) {
        for (const [mk, mv] of Object.entries(entry)) {
            saveModelSetting(mk, mv, mid);
            appliedModels++;
        }
    }
    loadModelSettings(settings.localModelId || DEFAULT_SETTINGS.localModelId);
    state.uiVisible = !settings.uiHidden;
    try {
        const { r, g, b } = hexToRgb(settings.highlightColor || DEFAULT_SETTINGS.highlightColor);
        const hsl = rgbToHsl(r, g, b);
        state.h = hsl.h; state.s = hsl.s; state.l = hsl.l;
    } catch (_) {}
    return { appliedSettings, appliedModels };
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
    loadSettings,
    exportConfigPayload,
    parseImportedConfig,
    diffImportedConfig,
    applyImportedConfig
});
