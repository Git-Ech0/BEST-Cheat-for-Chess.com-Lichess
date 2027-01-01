const { LOCAL_ENGINES, getEngineById } = require("../engines/registry.js");
const { state, settings } = require("../core/state.js");
const { hexToRgb, rgbToHex, hslToRgb } = require("../core/colors.js");
const { isIosDevice, isPuzzlePage, isSupportedScriptPage, isHumanModeActive, getActiveGame, isFogOfWarContext, isFairyVariantContext, isBughouseContext, isWasmThreadsSupported, isWasmSimdSupported } = require("../core/config.js");
const { lsGet, readGmOrLs, getSiteKey, SITE_UI_DEFAULTS, saveSetting } = require("../core/storage.js");
const { Visuals } = require("../visuals/visual-manager.js");
const { getEffectiveLocalModelId } = require("../engines/engine-core.js");
const { peekModelStorage, inspectModelStorage } = require("../engines/cache-download.js");
const updateUI = (...args) => require("./update-ui.js").updateUI(...args);
const { t } = require("../i18n/index.js");
const {
    DEFAULT_WIDTH_BY_PROFILE,
    getViewportRect,
    getEffectiveLimits,
    getProfileLimitOpts,
    parseStoredDimension,
    getActivePanelProfile,
    resolveStoredPanelDimensions,
    resolveAnchoredRect,
    applyRectToPanel,
    clampPanelRectToViewport
} = require("./panel-resize.js");

function syncColor() {
    const rgb = hslToRgb(state.h, state.s, state.l);
    const hex = rgbToHex(rgb.r, rgb.g, rgb.b);
    settings.highlightColor = hex;
    saveSetting("highlightColor", hex);
    if (state.ui.inpR) {
        state.ui.inpR.value = rgb.r; state.ui.inpG.value = rgb.g; state.ui.inpB.value = rgb.b;
        state.ui.inpHex.value = hex;
        state.ui.colorPreview.style.background = hex;
        state.ui.sliderH.value = state.h; state.ui.sliderS.value = state.s; state.ui.sliderL.value = state.l;
    }
    Visuals.removeByType('bestmove');
    if (state.currentBestMove) Visuals.add(state.currentBestMove, 'bestmove');
}

function applyTheme() {
    if (!state.shadow) return;
    // Dark unless explicitly set to a light background
    const isDark = !(settings.themeBg && (
        settings.themeBg.includes("245, 247, 250") ||
        settings.themeBg.includes("246, 248, 250") ||
        settings.themeBg.includes("255, 255, 255") ||
        settings.themeBg === "rgba(255, 255, 255, 0.96)"
    ));

    const themeVars = isDark ? {
        "--bot-bg": settings.themeBg || "rgba(15, 19, 24, 0.94)",
        "--bot-t": settings.themeText || "#f0f6fc",
        "--bot-t-sec": "#8b949e",
        "--bot-t-sub": "#6e7681",
        "--bot-b": settings.themeBorder || "rgba(255, 255, 255, 0.12)",
        "--bot-p": settings.themePrimary || "#2ea043",
        "--bot-primary": settings.themePrimary || "#2ea043",
        "--bot-accent-blue": "#58a6ff",
        "--bot-card-bg": "rgba(255, 255, 255, 0.04)",
        "--bot-card-b": "rgba(255, 255, 255, 0.08)",
        "--bot-input-bg": "rgba(0, 0, 0, 0.35)",
        "--bot-select-bg": "#1b2028",
        "--bot-select-t": "#f0f6fc",
        "--bot-btn-bg": "rgba(255, 255, 255, 0.06)",
        "--bot-btn-b": "rgba(255, 255, 255, 0.12)",
        "--bot-track-bg": "rgba(255, 255, 255, 0.14)",
        "--bot-pill-bg": "rgba(255, 255, 255, 0.14)",
        "--bot-seg-bg": "rgba(0, 0, 0, 0.3)",
        "--bot-seg-active": "rgba(255, 255, 255, 0.12)",
        "--bot-seg-active-t": "#ffffff",
        "--bot-header-bg": "linear-gradient(180deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.01) 100%)",
        "--bot-info-bg": "rgba(0, 0, 0, 0.3)",
        "--bot-scrollbar-thumb": "rgba(255, 255, 255, 0.22)",
        "--bot-scrollbar-track": "rgba(0, 0, 0, 0.18)",
        "--bot-overlay-bg": "rgba(0, 0, 0, 0.32)",
    } : {
        "--bot-bg": "rgba(255, 255, 255, 0.96)",
        "--bot-t": "#111827",
        "--bot-t-sec": "#374151",
        "--bot-t-sub": "#6b7280",
        "--bot-b": "rgba(0, 0, 0, 0.15)",
        "--bot-p": "#1a7f37",
        "--bot-primary": "#1a7f37",
        "--bot-accent-blue": "#0969da",
        "--bot-card-bg": "rgba(0, 0, 0, 0.03)",
        "--bot-card-b": "rgba(0, 0, 0, 0.08)",
        "--bot-input-bg": "#f3f4f6",
        "--bot-select-bg": "#ffffff",
        "--bot-select-t": "#111827",
        "--bot-btn-bg": "rgba(0, 0, 0, 0.05)",
        "--bot-btn-b": "rgba(0, 0, 0, 0.15)",
        "--bot-track-bg": "rgba(0, 0, 0, 0.14)",
        "--bot-pill-bg": "rgba(0, 0, 0, 0.14)",
        "--bot-seg-bg": "rgba(0, 0, 0, 0.06)",
        "--bot-seg-active": "#ffffff",
        "--bot-seg-active-t": "#111827",
        "--bot-header-bg": "rgba(0, 0, 0, 0.02)",
        "--bot-info-bg": "rgba(0, 0, 0, 0.04)",
        "--bot-scrollbar-thumb": "rgba(0, 0, 0, 0.22)",
        "--bot-scrollbar-track": "rgba(0, 0, 0, 0.05)",
        "--bot-overlay-bg": "rgba(0, 0, 0, 0.18)",
    };

    const host = state.shadow.host;
    if (host) {
        Object.keys(themeVars).forEach(k => host.style.setProperty(k, themeVars[k]));
    }

    const modals = [state.ui.panel, state.ui.modal, state.ui.localModal, state.ui.tallyPanel, state.ui.gradeVariantsModal, state.ui.blunderGuardModal, state.ui.checkmateTypeModal, state.ui.langModal, state.ui.advUiModal, state.ui.musicModal, state.ui.historyModal, state.ui.replayModal, state.ui.studioModal, state.ui.hideItemsModal, state.ui.hideUiConfirmModal, state.ui.configSectionsModal, state.ui.openingsModal, state.ui.configPreviewModal];


    modals.forEach(m => {
        if (!m) return;
        Object.keys(themeVars).forEach(k => m.style.setProperty(k, themeVars[k]));
        m.style.backgroundColor = themeVars["--bot-bg"];
        m.style.color = themeVars["--bot-t"];
        m.style.borderColor = themeVars["--bot-b"];
        m.style.opacity = settings.menuOpacity;
        m.style.setProperty("--sf-menu-op", String(settings.menuOpacity));
    });
    if (state.ui.discordToast) {
        const dt = state.ui.discordToast;
        Object.keys(themeVars).forEach(k => dt.style.setProperty(k, themeVars[k]));
        dt.style.backgroundColor = themeVars["--bot-bg"];
        dt.style.color = themeVars["--bot-t"];
        dt.style.borderColor = themeVars["--bot-b"];
        dt.style.setProperty("--bot-toast-op", settings.menuOpacity);
    }

    applyAdvancedUI();
    updateUI();
    updateLocalSettingsUI();
}

function applyAdvancedUI() {
    if (!state.shadow) return;
    const isAdv = (settings.uiPreset === "advanced");
    const mode = isAdv ? "advanced" : "basic";
    const host = state.shadow.host;
    const targets = [
        state.ui.panel, state.ui.modal, state.ui.localModal,
        state.ui.tallyPanel, state.ui.gradeVariantsModal, state.ui.blunderGuardModal, state.ui.checkmateTypeModal, state.ui.langModal, state.ui.advUiModal, state.ui.musicModal,
        state.ui.historyModal, state.ui.replayModal, state.ui.studioModal, state.ui.hideItemsModal, state.ui.hideUiConfirmModal, state.ui.configSectionsModal, state.ui.openingsModal,
        state.ui.configPreviewModal, state.ui.discordToast

    ];

    targets.forEach(el => {
        if (!el) return;
        el.setAttribute("data-ui", mode);
        el.setAttribute("data-card", settings.advCardStyle || "glass");
        el.setAttribute("data-hdr", settings.advHeaderStyle || "gradient");
        el.setAttribute("data-pill", settings.advScorePillStyle || "tinted");
        el.setAttribute("data-anim", settings.advAnimations === false ? "off" : "on");
        el.setAttribute("data-grad", settings.advGradientBg === false ? "off" : "on");
        el.setAttribute("data-density", isAdv ? (settings.advDensity || "normal") : "normal");
    });

    const densityMap = {
        ultra:    { rowH: "18px", gap: "2px", pad: "4px 6px" },
        compact:  { rowH: "20px", gap: "3px", pad: "6px 8px" },
        normal:   { rowH: "24px", gap: "5px", pad: "8px 10px" },
        spacious: { rowH: "30px", gap: "8px", pad: "12px 14px" }
    };
    const dens = isAdv ? (densityMap[settings.advDensity] || densityMap.normal) : { rowH: "24px", gap: "5px", pad: "8px 10px" };
    const acc = settings.advAccentColor || "#58a6ff";
    const rgb = hexToRgb(acc);
    const rawRad = parseInt(settings.advRadius, 10);
    const rad = isAdv ? Math.min(22, Math.max(6, Number.isNaN(rawRad) ? 14 : rawRad)) : 14;
    const rawBlur = parseInt(settings.advBlur, 10);
    const blur = isAdv ? Math.min(32, Math.max(0, Number.isNaN(rawBlur) ? 22 : rawBlur)) : 20;
    const rawGlow = parseInt(settings.advGlow, 10);
    const glow = isAdv ? Math.min(100, Math.max(0, Number.isNaN(rawGlow) ? 55 : rawGlow)) / 100 : 0;
    const rawScale = parseInt(settings.advFontScale, 10);
    const fontScale = isAdv ? Math.min(115, Math.max(90, Number.isNaN(rawScale) ? 100 : rawScale)) / 100 : 1;
    const isDark = !(settings.themeBg && (
        settings.themeBg.includes("245, 247, 250") ||
        settings.themeBg.includes("246, 248, 250") ||
        settings.themeBg.includes("255, 255, 255") ||
        settings.themeBg === "rgba(255, 255, 255, 0.96)"
    ));
    const cardStyle = settings.advCardStyle || "glass";
    const surfAlpha = cardStyle === "elevated" ? (isDark ? 0.86 : 0.90) : (cardStyle === "outlined" ? (isDark ? 0.68 : 0.74) : (isDark ? 0.74 : 0.80));
    const advSurfaceBg = isDark ? `rgba(15, 19, 24, ${surfAlpha})` : `rgba(255, 255, 255, ${surfAlpha})`;

    const vars = {
        "--bot-row-h": dens.rowH,
        "--bot-gap": dens.gap,
        "--bot-pad": dens.pad,
        "--adv-accent": acc,
        "--adv-accent-rgb": `${rgb.r}, ${rgb.g}, ${rgb.b}`,
        "--adv-radius": `${rad}px`,
        "--adv-radius-sm": `${Math.max(4, Math.round(rad * 0.55))}px`,
        "--adv-blur": `${blur}px`,
        "--adv-sat": blur > 0 ? "190%" : "100%",
        "--adv-surface-bg": advSurfaceBg,
        "--adv-glow": glow.toFixed(2),
        "--adv-font-scale": fontScale.toFixed(2)
    };
    if (host) Object.entries(vars).forEach(([k, v]) => host.style.setProperty(k, v));
    targets.forEach(el => {
        if (!el) return;
        Object.entries(vars).forEach(([k, v]) => el.style.setProperty(k, v));
    });
    applyMenuAnimations();
}

function applyMenuAnimations() {
    if (!state.shadow) return;
    const raw = settings.menuAnimationLevel;
    const lvl = (raw === "medium" || raw === "high") ? raw : "low";
    const host = state.shadow.host;
    if (host) host.setAttribute("data-menu-anim", lvl);
    const targets = [
        state.ui.panel, state.ui.modal, state.ui.modalOv,
        state.ui.localModal, state.ui.localModalOv,
        state.ui.tallyPanel,
        state.ui.gradeVariantsModal, state.ui.gradeVariantsModalOv,
        state.ui.blunderGuardModal, state.ui.blunderGuardModalOv,
        state.ui.checkmateTypeModal, state.ui.checkmateTypeModalOv,
        state.ui.langModal, state.ui.langModalOv,
        state.ui.advUiModal, state.ui.advUiModalOv,
        state.ui.musicModal, state.ui.musicModalOv,
        state.ui.historyModal, state.ui.historyModalOv,
        state.ui.replayModal, state.ui.replayModalOv,
        state.ui.studioModal, state.ui.studioModalOv,
        state.ui.hideItemsModal, state.ui.hideItemsModalOv,
        state.ui.hideUiConfirmModal, state.ui.hideUiConfirmModalOv,
        state.ui.configSectionsModal, state.ui.configSectionsModalOv,
        state.ui.openingsModal, state.ui.openingsModalOv,
        state.ui.configPreviewModal, state.ui.configPreviewModalOv,
        state.ui.discordToast

    ];
    targets.forEach(el => {
        if (el) el.setAttribute("data-menu-anim", lvl);
    });
}

function triggerStartupAnimation() {
    const p = state.ui?.panel;
    if (!p || state._startupAnimDone) return;
    if (!isSupportedScriptPage() || !state.uiVisible || p.classList.contains("ui-hidden")) return;
    state._startupAnimDone = true;
    const lvl = settings.menuAnimationLevel || "low";
    if (lvl !== "medium" && lvl !== "high") return;
    if (p._startupTimer) clearTimeout(p._startupTimer);
    p.style.transform = "";
    p.classList.remove("sf-startup-anim");
    void p.offsetWidth;
    p.classList.add("sf-startup-anim");
    p._startupTimer = setTimeout(() => {
        p._startupTimer = null;
        p.classList.remove("sf-startup-anim");
        if (!p.classList.contains("minified")) p.style.transform = "none";
    }, lvl === "high" ? 720 : 380);
}

function triggerTransientAnim(el, cls, ms = 320, keepTransformNone = false) {
    if (!el) return;
    const lvl = settings.menuAnimationLevel || "low";
    if (lvl !== "medium" && lvl !== "high") return;
    if (el._animTimers && el._animTimers[cls]) clearTimeout(el._animTimers[cls]);
    if (!el._animTimers) el._animTimers = {};
    if (keepTransformNone) el.style.transform = "";
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    el._animTimers[cls] = setTimeout(() => {
        delete el._animTimers[cls];
        el.classList.remove(cls);
        if (keepTransformNone && !el.classList.contains("minified") && !el.classList.contains("sf-startup-anim")) {
            el.style.transform = "none";
        }
    }, ms);
}

function openModalOv(ov, afterOpen = null) {
    if (!ov) return;
    if (settings.uiDesign === "new" && typeof state._getModalWsTab === "function" && typeof state._setWorkspaceTab === "function") {
        const wsTab = state._getModalWsTab(ov);
        if (wsTab) {
            state._setWorkspaceTab(wsTab);
            if (afterOpen) afterOpen();
            return;
        }
    }
    if (ov._closeTimer) { clearTimeout(ov._closeTimer); ov._closeTimer = null; }
    ov.classList.remove("sf-closing");
    if (ov.style.display !== "flex") ov.style.display = "flex";
    if (afterOpen) afterOpen();
}

function closeModalOv(ov, afterClose = null) {
    if (!ov || ov.style.display === "none") return;
    const lvl = settings.menuAnimationLevel || "low";
    if (lvl !== "medium" && lvl !== "high") {
        ov.classList.remove("sf-closing");
        ov.style.display = "none";
        if (afterClose) afterClose();
        return;
    }
    if (ov.classList.contains("sf-closing")) return;
    ov.classList.add("sf-closing");
    const dur = lvl === "high" ? 210 : 150;
    ov._closeTimer = setTimeout(() => {
        ov._closeTimer = null;
        ov.classList.remove("sf-closing");
        ov.style.display = "none";
        if (afterClose) afterClose();
    }, dur);
}

function hideModalOvImmediate(ov) {
    if (!ov) return;
    if (ov._closeTimer) { clearTimeout(ov._closeTimer); ov._closeTimer = null; }
    ov.classList.remove("sf-closing");
    ov.style.display = "none";
}

function applyMenuPosition() {
    const p = state.ui.panel;
    if (!p) return;
    const site = getSiteKey();
    const vp = getViewportRect();
    const vw = vp.width;
    const vh = vp.height;
    const margin = vw <= 640 ? "8px" : "12px";
    if (!p.classList.contains("sf-startup-anim") && !p.classList.contains("sf-panel-expand") && !p.classList.contains("sf-hud-pop") && !p.classList.contains("sf-preview-pop")) {
        p.style.transform = "none";
    }
    if (!p.classList.contains("minified")) {
        const profile = getActivePanelProfile(p, settings.panelLayout || "double", isPuzzlePage);
        const limitOpts = getProfileLimitOpts(vp, profile);
        const menuPos = settings.menuPosition || "top-right";
        const dims = resolveStoredPanelDimensions(profile, site, vp, undefined, limitOpts);
        const autoHeight = !dims.usedStoredH;
        const effectiveH = autoHeight
            ? (p.offsetHeight > 0 ? p.offsetHeight : dims.height)
            : dims.height;
        const rect = resolveAnchoredRect(dims.width, effectiveH, menuPos, site, vp, undefined, limitOpts);
        applyRectToPanel(p, rect, menuPos, vp, false, { autoHeight, limitOpts });
        return;
    }
    p.style.width = ""; p.style.height = "";
    p.style.minWidth = ""; p.style.maxWidth = "";
    p.style.minHeight = ""; p.style.maxHeight = "";
    p.style.top = ""; p.style.bottom = ""; p.style.left = ""; p.style.right = "";
    const edgePx = vw <= 640 ? 8 : 12;
    if (settings.menuPosition === "custom") {
        const savedX = readGmOrLs(`bot_${site}_pX`, "auto");
        const savedY = readGmOrLs(`bot_${site}_pY`, "0");
        const numX = Number(savedX), numY = Number(savedY);
        if (savedX === "auto" || !Number.isFinite(numX)) { p.style.right = margin; p.style.left = "auto"; }
        else p.style.left = numX + "px";
        p.style.top = (Number.isFinite(numY) ? numY : edgePx) + "px";
        const rect = p.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
            if (rect.left < edgePx) { p.style.right = "auto"; p.style.left = edgePx + "px"; }
            if (rect.top < edgePx) { p.style.bottom = "auto"; p.style.top = edgePx + "px"; }
            if (rect.right > vw - edgePx) { p.style.right = "auto"; p.style.left = Math.max(edgePx, Math.round(vw - rect.width - edgePx)) + "px"; }
            if (rect.bottom > vh - edgePx) { p.style.bottom = "auto"; p.style.top = Math.max(edgePx, Math.round(vh - rect.height - edgePx)) + "px"; }
        }
    } else if (settings.menuPosition === "top-left") { p.style.top = margin; p.style.left = margin; }
    else if (settings.menuPosition === "top-right") { p.style.top = margin; p.style.right = margin; }
    else if (settings.menuPosition === "bottom-left") { p.style.bottom = margin; p.style.left = margin; }
    else if (settings.menuPosition === "bottom-right") { p.style.bottom = margin; p.style.right = margin; }
}

function syncLocalSettingsInputs() {
    if (!state.shadow) return;
    const g = (id) => state.shadow.getElementById(id);
    const setVal = (id, val) => { const el = g(id); if (el) el.value = val; };
    const setChk = (id, val) => { const el = g(id); if (el) el.checked = !!val; };

    setVal("localHashMB",          settings.localHashMB);
    setVal("localMoveOverhead",    settings.localMoveOverhead);
    setVal("localSlowMover",       settings.localSlowMover ?? 100);
    setVal("localContempt",        settings.localContempt ?? 24);
    setVal("localSkillLevel",      settings.localSkillLevel);
    setVal("localSkillLevelRange", settings.localSkillLevel);
    setChk("localLimitStrength",   settings.localLimitStrength);
    setVal("localElo",             settings.localElo);
    setChk("localShowWDL",         settings.localShowWDL);
    setVal("localMinThinkingTime", settings.localMinThinkTime);
    setVal("localMaiaElo",         settings.localMaiaElo);
    setVal("localMaiaEloRange",    settings.localMaiaElo);
    setVal("localMaiaTemp",        settings.localMaiaTemp);
    const mtLbl = g("localMaiaTempLbl");
    if (mtLbl) mtLbl.textContent = Number(settings.localMaiaTemp || 0).toFixed(1);
    setVal("localMaiaTopP",        settings.localMaiaTopP);
    const mtpLbl = g("localMaiaTopPLbl");
    if (mtpLbl) mtpLbl.textContent = Number(settings.localMaiaTopP ?? 0.95).toFixed(2);
    setChk("localHmTacticalGuard", settings.localHmTacticalGuard !== false);
    setVal("localHmSitThresh",     settings.localHmSitThresh ?? 0.50);
    const hmSitLbl = g("localHmSitThreshLbl");
    if (hmSitLbl) hmSitLbl.textContent = `${Math.round((settings.localHmSitThresh ?? 0.50) * 100)}%`;
    setVal("localHmTemp",          settings.localHmTemp ?? 0.0);
    const hmTempLbl = g("localHmTempLbl");
    if (hmTempLbl) hmTempLbl.textContent = Number(settings.localHmTemp || 0).toFixed(2);
    setVal("localFowDifficulty",      settings.localFowDifficulty ?? 100);
    setVal("localFowDifficultyRange", settings.localFowDifficulty ?? 100);
    setVal("localFowTimeMs",          settings.localFowTimeMs ?? 0);
    setVal("localFowWorlds",          settings.localFowWorlds ?? 48);
    setVal("localFowMaxRounds",       settings.localFowMaxRounds ?? 100);
    setVal("localFowSfDepth",         settings.localFowSfDepth ?? 4);

    const eloRow = g("localEloRow");
    if (eloRow) eloRow.style.display = settings.localLimitStrength ? "flex" : "none";
}

function updateLocalSettingsUI(opts = {}) {
    if (!state.shadow) return;
    const isFairyVar = !isPuzzlePage() && isFairyVariantContext(getActiveGame());
    const isFogVar = isFairyVar && isFogOfWarContext(getActiveGame());
    const isBugVar = isFairyVar && !isFogVar && isBughouseContext(getActiveGame());
    const allowThreads = isWasmThreadsSupported() && isWasmSimdSupported();
    const allowedModels = isFogVar
        ? LOCAL_ENGINES.filter(e => e.fogOnly)
        : (isFairyVar
            ? LOCAL_ENGINES.filter(e => e.isFairy && !e.fogOnly && (!e.bughouseOnly || isBugVar) && (!e.requiresIsolation || allowThreads))
            : LOCAL_ENGINES.filter(e => !e.isFairy && (!e.requiresIsolation || allowThreads)));
    const selEl = state.shadow.getElementById("localModelSel");
    const filterKey = isFogVar ? "fog" : (isFairyVar ? (isBugVar ? (allowThreads ? "bug_iso" : "bug_st") : (allowThreads ? "fairy_iso" : "fairy_st")) : (allowThreads ? "standard_iso" : "standard"));
    const rawEffId = isFogVar
        ? "obscuro_fow"
        : (isFairyVar
            ? (state._loadedModelId || settings.varModelId || (allowThreads ? "fairy_mt" : "fairy_st"))
            : getEffectiveLocalModelId());
    const uiModelId = allowedModels.some(e => e.id === rawEffId)
        ? rawEffId
        : (allowedModels.some(e => e.id === "sf19_lite") ? "sf19_lite" : (allowedModels.some(e => e.id === "fairy_mt") ? "fairy_mt" : (allowedModels[0]?.id || rawEffId)));
    if (selEl) {
        if (selEl.dataset?.modelFilter !== filterKey) {
            selEl.innerHTML = allowedModels.map(e => `<option value="${e.id}">${e.label}</option>`).join("");
            if (selEl.dataset) selEl.dataset.modelFilter = filterKey;
        }
        if (selEl.value !== uiModelId) selEl.value = uiModelId;
    }
    const effModelId = uiModelId;
    const isCspFallback = !isFairyVar && effModelId !== (settings.localModelId || "sf19_lite");
    const m = getEngineById(effModelId);

    const badgeEl       = state.shadow.getElementById("activeModelBadge");
    const assetJs       = state.shadow.getElementById("assetStatusJs");
    const assetWasm     = state.shadow.getElementById("assetStatusWasm");
    const rowWasm       = state.shadow.getElementById("rowAssetWasm");
    const fillBar       = state.shadow.getElementById("localProgressFill");
    const phaseEl       = state.shadow.getElementById("progressPhaseLabel");
    const detailEl      = state.shadow.getElementById("progressDetailLabel");
    const btnInstall    = state.shadow.getElementById("btnLocalInstall");
    const btnReinstall  = state.shadow.getElementById("btnLocalReinstall");
    const btnUninstall  = state.shadow.getElementById("btnLocalUninstall");

    const isReady     = state.engineStatus === "ready";
    const isLoading   = state.engineStatus === "loading" || state.engineLoadingInProgress;
    const uiGen       = (state._localUiGen = (state._localUiGen || 0) + 1);

    if (btnInstall) {
        btnInstall.disabled = Boolean(isReady && !state._lobbyStandby && !isLoading);
        btnInstall.textContent = isLoading ? "Cancel" : (t("installLaunch") || "Install / Launch");
    }
    if (btnReinstall) btnReinstall.disabled  = isLoading;
    if (btnUninstall) btnUninstall.disabled  = isLoading;

    if (rowWasm) rowWasm.style.display = m.format === "asmjs" ? "none" : "flex";

    const applyStorageUI = (storage) => {
        const nowReady = state.engineStatus === "ready";
        const nowError = state.engineStatus === "error";
        const nowLoading = state.engineStatus === "loading" || state.engineLoadingInProgress;
        if (storage) {
            if (assetJs) assetJs.textContent = storage.jsStatus;
            if (assetWasm) assetWasm.textContent = storage.wasmStatus;
        }
        const isCached = Boolean(storage?.isCached);

        if (btnInstall) {
            btnInstall.disabled = Boolean(nowReady && !state._lobbyStandby && !nowLoading);
            btnInstall.textContent = nowLoading
                ? "Cancel"
                : ((isCached && !nowReady && !nowError)
                    ? (isIosDevice() ? "Launch Cached (iOS)" : "Launch Cached")
                    : (t("installLaunch") || "Install / Launch"));
        }

        const saveWarn = state._cacheSaveWarning || state._rtCacheSaveWarning || "";
        if (badgeEl) {
            if (nowLoading) {
                badgeEl.className = "status-badge downloading";
                badgeEl.textContent = (typeof state._loadingPct === "number" && state._loadingPct > 0) ? `⚡ ${state._loadingPct}%` : "DOWNLOADING";
            } else if (nowError) {
                badgeEl.className = "status-badge error";
                badgeEl.textContent = "ERROR";
            } else if (nowReady && saveWarn) {
                badgeEl.className = "status-badge downloading";
                badgeEl.textContent = "RAM ONLY";
            } else if (nowReady && state._lobbyStandby) {
                badgeEl.className = "status-badge cached";
                badgeEl.textContent = "CACHED";
            } else if (nowReady) {
                badgeEl.className = "status-badge active";
                badgeEl.textContent = "ACTIVE";
            } else if (isCached) {
                badgeEl.className = "status-badge cached";
                badgeEl.textContent = "SAVED";
            } else {
                badgeEl.className = "status-badge uninstalled";
                badgeEl.textContent = "NOT INSTALLED";
            }
        }

        if (nowLoading) {
            if (fillBar) {
                fillBar.style.background = "";
                if (typeof state._loadingPct === "number" && state._loadingPct > 0) {
                    fillBar.style.width = Math.min(100, Math.max(0, state._loadingPct)) + "%";
                }
            }
            if (phaseEl && state._loadingPhase) phaseEl.textContent = state._loadingPhase;
            if (detailEl && state._loadingDetail) detailEl.textContent = state._loadingDetail;
        } else {
            if (nowError) {
                if (phaseEl) phaseEl.textContent = state.engineErrorDetail || "Initialization failed";
                if (detailEl) detailEl.textContent = "Failed";
                if (fillBar) { fillBar.style.width = "100%"; fillBar.style.background = "#f85149"; }
            } else if (nowReady && saveWarn) {
                if (phaseEl) phaseEl.textContent = saveWarn;
                if (detailEl) detailEl.textContent = "Not Saved (RAM)";
                if (fillBar) { fillBar.style.width = "100%"; fillBar.style.background = "#d29922"; }
            } else if (nowReady) {
                if (phaseEl) phaseEl.textContent = state._lobbyStandby ? "Cached (Ready for Game)" : (isCspFallback ? "Engine Ready (Pure-JS SF19 · Site CSP)" : "Engine Ready");
                if (detailEl) detailEl.textContent = state._lobbyStandby ? "Standby on Lichess Home" : "Active in Worker";
                if (fillBar) { fillBar.style.width = "100%"; fillBar.style.background = "linear-gradient(90deg, #238636, #2ea043, #3fb950)"; }
            } else if (isCached) {
                if (phaseEl) phaseEl.textContent = isIosDevice() ? "Saved on iOS (Tap to Launch)" : "Cached (Offline Ready)";
                if (detailEl) detailEl.textContent = storage.totalMB > 0 ? `${storage.totalMB} MB` : "Ready";
                if (fillBar) { fillBar.style.width = "100%"; fillBar.style.background = "linear-gradient(90deg, #1f6feb, #388bfd)"; }
            } else if (settings.localServerUrl && /^https?:\/\//i.test(settings.localServerUrl)) {
                if (phaseEl) phaseEl.textContent = "Shared Folder Ready";
                if (detailEl) detailEl.textContent = settings.localServerDirect ? "Zero IDB Copy" : "Server + IDB";
                if (fillBar) { fillBar.style.width = "100%"; fillBar.style.background = "linear-gradient(90deg, #1f6feb, #388bfd)"; }
            } else {
                if (phaseEl) phaseEl.textContent = "Not Installed";
                if (detailEl) detailEl.textContent = "0%";
                if (fillBar) { fillBar.style.width = "0%"; fillBar.style.background = ""; }
            }
        }
    };

    const modalOpen = Boolean(opts?.forceInspect || state.ui?.localModalOv?.style?.display === "flex" || (settings.uiDesign === "new" && state.activeWsTab === "models"));
    const cachedStorage = opts?.forceInspect ? null : peekModelStorage(m);
    if (cachedStorage) {
        applyStorageUI(cachedStorage);
    } else if (modalOpen) {
        inspectModelStorage(m, (storage) => {
            const curSel = state.shadow?.getElementById?.("localModelSel")?.value;
            if (!state.shadow || uiGen !== state._localUiGen || (curSel && curSel !== effModelId)) return;
            applyStorageUI(storage);
        }, { force: Boolean(opts?.forceInspect) });
    } else {
        applyStorageUI(null);
    }

    const show = (id, visible) => {
        const el = state.shadow.getElementById(id);
        if (el) el.style.display = visible ? "" : "none";
    };
    const isFow = Boolean(m.isObscuro || m.format === "obscuro");
    const isMaia = m.format === "onnx" && !m.isHivemind;
    const isHm = Boolean(m.isHivemind);
    show("rowLocalPerfPreset",   !isFow);
    show("lblPerfPresetDesc",    !isFow);
    show("rowSharedFolderSection", !isFow);
    show("rowHash",              m.hasHash);
    show("rowMoveOverhead",      m.hasMoveOverhead);
    show("rowSlowMover",         m.hasSlowMover);
    show("rowContempt",          m.hasContempt);
    show("rowSkillLevel",        m.hasSkillLevel);
    show("rowLimitStrength",     m.hasNNUE);
    show("rowMinThink",          m.hasMinThink);
    show("rowMaiaElo",           isMaia);
    show("rowMaiaTemp",          isMaia);
    show("rowMaiaTopP",          isMaia);
    show("rowHmTacticalGuard",   isHm);
    show("rowHmSitThresh",       isHm);
    show("rowHmTemp",            isHm);
    show("rowHmNote",            isHm);
    show("rowFowDifficulty",     isFow);
    show("rowFowTimeMs",         isFow);
    show("rowFowWorlds",         isFow);
    show("rowFowMaxRounds",      isFow);
    show("rowFowSfDepth",        isFow);
    show("rowFowNote",           isFow);
    const lblParams = state.shadow.getElementById("lblLocalParamsTitle");
    if (lblParams) lblParams.textContent = isFow ? "Obscuro Fog of War Settings" : (isHm ? "Hivemind 2-Board ONNX Settings" : (isMaia ? t("maiaParams") : t("uciParams")));

    const isPzNow = isPuzzlePage();
    const strengthManagedBy = (isFow || isHm)
        ? ""
        : ((!isPzNow && settings.autoSkill)
            ? "autoskill"
            : ((isHumanModeActive() && !isMaia) ? "human" : ""));
    const strengthBanner = state.shadow.getElementById("localStrengthBanner");
    if (strengthBanner) {
        if (strengthManagedBy === "autoskill") {
            strengthBanner.style.display = "block";
            strengthBanner.textContent = `⚡ ${t("localManagedAutoSkill")} (${state._activeAutoSkillElo || settings.autoSkillAvg} Elo)`;
        } else if (strengthManagedBy === "human") {
            strengthBanner.style.display = "block";
            strengthBanner.textContent = `🧠 ${t("localManagedHuman")} (${settings.humanPreset || "master"})`;
        } else {
            strengthBanner.style.display = "none";
        }
    }
    const disStrength = Boolean(strengthManagedBy);
    ["localSkillLevel", "localSkillLevelRange", "localLimitStrength", "localElo", "localMaiaElo", "localMaiaEloRange"].forEach(id => {
        const el = state.shadow.getElementById(id);
        if (el) el.disabled = disStrength;
    });
    ["rowSkillLevel", "rowLimitStrength", "rowMaiaElo"].forEach(id => {
        const el = state.shadow.getElementById(id);
        if (el) el.style.opacity = disStrength ? "0.45" : "1";
    });

    const perfSel = state.shadow.getElementById("selLocalPerfPreset");
    if (perfSel) perfSel.value = settings.localPerfPreset || "standard";
    const perfDesc = state.shadow.getElementById("lblPerfPresetDesc");
    if (perfDesc) {
        const pKey = settings.localPerfPreset || "standard";
        const dMap = { low: "perfDescLow", standard: "perfDescStandard", high: "perfDescHigh", custom: "perfDescCustom" };
        perfDesc.textContent = t(dMap[pKey] || "perfDescStandard");
    }

}


const PANEL_LAYOUT_DEFAULTS = {
    single: { w: "390px", h: "auto", minW: 390 },
    double: { w: "560px", h: "auto", minW: 500 },
    tabs:   { w: "390px", h: "auto", minW: 390 },
    puzzle: { w: `${DEFAULT_WIDTH_BY_PROFILE.puzzle}px`, h: "auto", minW: 390 },
    new:    { w: `${DEFAULT_WIDTH_BY_PROFILE.new}px`, h: "620px", minW: 620 }
};

function getPanelMinWidth(fmt) {
    const vp = getViewportRect();
    const key = PANEL_LAYOUT_DEFAULTS[fmt] ? fmt : "double";
    const limits = getEffectiveLimits(vp, getProfileLimitOpts(vp, key));
    const defMin = getSiteDefaults().panel[key]?.minW || PANEL_LAYOUT_DEFAULTS[key]?.minW || limits.minWidth;
    return Math.floor(Math.min(Math.max(defMin, limits.minWidth), limits.maxWidth));
}


function getSiteDefaults() {
    return SITE_UI_DEFAULTS[getSiteKey()] || SITE_UI_DEFAULTS.cc;
}

function getLayoutStoredSize(fmt) {
    const site = getSiteKey();
    const key = PANEL_LAYOUT_DEFAULTS[fmt] ? fmt : "double";
    const def = getSiteDefaults().panel[key] || PANEL_LAYOUT_DEFAULTS[key];
    const rawW = readGmOrLs(`bot_${site}_panelW_${key}`, def.w);
    const w = (rawW === "") ? def.w : rawW;
    const rawH = readGmOrLs(`bot_${site}_panelH_${key}`, def.h);
    const h = (rawH === "") ? def.h : rawH;
    const parsedW = parseStoredDimension(w);
    const parsedH = parseStoredDimension(h);
    return {
        w: parsedW !== null ? `${parsedW}px` : def.w,
        h: parsedH !== null ? `${parsedH}px` : def.h,
        minW: def.minW
    };
}

function getReportStoredGeometry() {
    const site = getSiteKey();
    const def = getSiteDefaults().tally;
    const read = (k, d) => {
        const v = readGmOrLs(`bot_${site}_${k}`, d);
        return (v === undefined || v === null || v === "") ? d : v;
    };
    return {
        w: read("tallyW", def.w),
        h: read("tallyH", def.h),
        x: read("tallyX", def.x),
        y: read("tallyY", def.y),
        minW: def.minW,
        minH: def.minH,
        right: def.right
    };
}

function applyTallyPositionAndSize() {
    const tp = state.ui?.tallyPanel;
    if (!tp) return;
    const g = getReportStoredGeometry();
    const vp = getViewportRect();
    const margin = vp.width <= 640 ? 8 : 12;
    const maxW = Math.max(180, Math.floor(vp.width - margin * 2));
    const maxH = Math.max(120, Math.floor(vp.height - margin * 2));
    tp.style.minWidth = Math.min(g.minW, maxW) + "px";
    tp.style.minHeight = Math.min(g.minH, maxH) + "px";
    tp.style.maxWidth = maxW + "px";
    tp.style.maxHeight = maxH + "px";
    tp.style.width = g.w;
    tp.style.height = g.h;
    tp.style.bottom = "";
    if (g.x === "auto") {
        tp.style.left = "auto";
        tp.style.right = Math.min(g.right, Math.max(margin, maxW)) + "px";
    } else {
        tp.style.right = "auto";
        tp.style.left = Math.max(margin, Number(g.x) || margin) + "px";
    }
    tp.style.top = Math.max(margin, Number(g.y) || margin) + "px";
    if (tp.style.display === "flex") {
        const tr = tp.getBoundingClientRect();
        if (tr.width > maxW) tp.style.width = maxW + "px";
        if (tr.height > maxH) tp.style.height = maxH + "px";
        const r2 = tp.getBoundingClientRect();
        if (r2.right > vp.width - margin) {
            tp.style.right = "auto";
            tp.style.left = Math.max(margin, Math.round(vp.width - r2.width - margin)) + "px";
        }
        if (r2.left < margin) {
            tp.style.right = "auto";
            tp.style.left = margin + "px";
        }
        if (r2.bottom > vp.height - margin) tp.style.top = Math.max(margin, Math.round(vp.height - r2.height - margin)) + "px";
        if (r2.top < margin) tp.style.top = margin + "px";
    }
}

Object.assign(exports, {
    syncColor,
    applyTheme,
    applyAdvancedUI,
    applyMenuAnimations,
    triggerStartupAnimation,
    triggerTransientAnim,
    openModalOv,
    closeModalOv,
    hideModalOvImmediate,
    applyMenuPosition,
    syncLocalSettingsInputs,
    updateLocalSettingsUI,
    PANEL_LAYOUT_DEFAULTS,
    getPanelMinWidth,
    getSiteDefaults,
    getLayoutStoredSize,
    getReportStoredGeometry,
    applyTallyPositionAndSize
});
