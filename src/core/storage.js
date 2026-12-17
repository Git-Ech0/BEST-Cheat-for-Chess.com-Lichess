const { getEngineById } = require("../engines/registry.js");
const { state, DEFAULT_SETTINGS, settings } = require("./state.js");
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
            single: { w: "326px", h: "auto", minW: 320 },
            double: { w: "560px", h: "auto", minW: 480 },
            tabs:   { w: "328px", h: "auto", minW: 320 }
        },
        tally: { w: "276px", h: "auto", minW: 240, minH: 180, x: "auto", y: 64, right: 340 }
    },
    cg: {
        menuPosition: "top-right",
        panel: {
            single: { w: "326px", h: "auto", minW: 320 },
            double: { w: "560px", h: "auto", minW: 480 },
            tabs:   { w: "328px", h: "auto", minW: 320 }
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
    settings[key] = val;
    if (MODEL_ONLY_KEYS.has(key)) return;
    const storageKey = SITE_ONLY_KEYS.has(key) ? `bot_${getSiteKey()}_${key}` : `bot_${key}`;
    gmSave(storageKey, val);
}

function saveModelSetting(key, val, modelId) {
    const mid = modelId || settings.localModelId || "sf19_lite";
    settings[key] = val;
    gmSave(`m_${mid}_${key}`, val);
}

function loadModelSettings(modelId) {
    const m = getEngineById(modelId);
    const d = m.defaults;
    const g = (k, def) => {
        let v;
        try { v = GM_getValue(`m_${modelId}_${k}`); } catch(_) {}
        if (v !== undefined && v !== null) return v;
        const lsVal = lsGet(`m_${modelId}_${k}`, def);
        return (lsVal !== undefined && lsVal !== null) ? lsVal : def;
    };
    settings.localHashMB = Number(g("localHashMB", d.hashMB ?? 64)) || 64;
    settings.localMoveOverhead = Number(g("localMoveOverhead", d.moveOverhead ?? 100));
    if (Number.isNaN(settings.localMoveOverhead)) settings.localMoveOverhead = 100;
    settings.localSkillLevel = Number(g("localSkillLevel", d.skillLevel ?? 20));
    if (Number.isNaN(settings.localSkillLevel)) settings.localSkillLevel = 20;
    settings.localLimitStrength = Boolean(g("localLimitStrength", d.limitStrength ?? false));
    settings.localElo = Number(g("localElo", d.elo ?? 3190)) || 3190;
    settings.localShowWDL = Boolean(g("localShowWDL", d.showWDL ?? false));
    settings.localMinThinkTime = Number(g("localMinThinkTime", d.minThinkTime ?? 20));
    if (Number.isNaN(settings.localMinThinkTime)) settings.localMinThinkTime = 20;
    settings.localSlowMover = Number(g("localSlowMover", d.slowMover ?? 100)) || 100;
    settings.localContempt = Number(g("localContempt", d.contempt ?? 24));
    if (Number.isNaN(settings.localContempt)) settings.localContempt = 24;
    settings.localMaiaElo = Math.min(2600, Math.max(600, Number(g("localMaiaElo", d.maiaElo ?? 1500)) || 1500));
    const rawTemp = Number(g("localMaiaTemp", d.maiaTemp ?? 0.0));
    settings.localMaiaTemp = Number.isNaN(rawTemp) ? 0.0 : Math.min(1.5, Math.max(0.0, rawTemp));
    const rawTopP = Number(g("localMaiaTopP", d.maiaTopP ?? 0.95));
    settings.localMaiaTopP = Number.isNaN(rawTopP) ? 0.95 : Math.min(1.0, Math.max(0.1, rawTopP));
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
    try {
        const hasSavedScramble = GM_getValue("bot_scrambleMode") !== undefined && GM_getValue("bot_scrambleMode") !== null;
        if (!hasSavedScramble && localStorage.getItem("bot_scrambleMode") === null && settings.humanMode) {
            settings.scrambleMode = true;
        }
    } catch (_) {}
    try {
        const hasMinQ = GM_getValue("bot_autoQueueMinDelay") !== undefined && GM_getValue("bot_autoQueueMinDelay") !== null;
        if (!hasMinQ && localStorage.getItem("bot_autoQueueMinDelay") === null && settings.autoQueueDelay && settings.autoQueueDelay !== 2) {
            settings.autoQueueMinDelay = Math.max(0.5, Number(settings.autoQueueDelay) || 2);
            settings.autoQueueMaxDelay = Math.max(settings.autoQueueMinDelay, Number(settings.autoQueueDelay) || 2);
        }
    } catch (_) {}
    loadModelSettings(settings.localModelId || "sf19_lite");
    let savedQCount;
    try { savedQCount = GM_getValue("bot_autoQueuePlayedCount"); } catch(_) {}
    if (savedQCount === undefined || savedQCount === null) savedQCount = lsGet("bot_autoQueuePlayedCount", 0);
    state.autoQueuePlayedCount = settings.autoQueue ? Math.max(0, parseInt(savedQCount, 10) || 0) : 0;
    if (!settings.autoQueue) gmSave("bot_autoQueuePlayedCount", 0);
    state.uiVisible = !settings.uiHidden;
    // Init HSL from loaded highlightColor so color picker is correct on first load
    try {
        const _hsl = rgbToHsl(...Object.values(hexToRgb(settings.highlightColor || "#00eeff")));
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
