const { state, DEFAULT_SETTINGS, settings } = require("../core/state.js");
const { isMobileDevice, isPuzzlePage } = require("../core/config.js");
const { saveSetting } = require("../core/storage.js");
const { GameHistory } = require("../features/game-history.js");
const { PieceMods, BoardMods, MouseMods } = require("../features/studio-mods.js");
const { PlayerOpeningBook } = require("../chess/player-openings.js");
const { OpeningRepertoire } = require("../chess/openings-repertoire.js");
const { GhostBoard } = require("../visuals/ghost-board.js");
const { applyTheme, applyAdvancedUI, applyMenuAnimations, triggerTransientAnim, openModalOv, closeModalOv, applyMenuPosition } = require("./theme.js");
const { t, escapeHtml } = require("../i18n/index.js");

function bindAdvancedUi(shadow) {
    const HIDEABLE_PANEL_ITEMS = [
        { id: "verBadge",     k: "hpVerBadge",     sel: "#scriptVerBadge" },
        { id: "hdrStudio",    k: "studio",         sel: "#btnStudio" },
        { id: "hdrHistory",   k: "history",        sel: "#btnHistory" },
        { id: "hdrMusic",     k: "music",          sel: "#btnMusic" },
        { id: "hdrLang",      k: "language",       sel: "#btnLang" },
        { id: "hdrDiscord",   fixed: "Discord",    sel: "#btnDiscord" },
        { id: "bestMoveCard", k: "hpBestMoveCard", sel: "#heroGrid > .hero-card:nth-child(1)" },
        { id: "liveEvalCard", k: "hpLiveEvalCard", sel: "#heroGrid > .hero-card:nth-child(2)" },
        { id: "sessionBar",   k: "hpSessionBar",   sel: "#sessionMiniBar" },
        { id: "gradeBanner",  k: "hpGradeBanner",  sel: "#gradeBanner" },
        { id: "delayLabel",   k: "hpDelayLabel",   sel: "#delayDisplay" },
        { id: "autoFallback", k: "autoSwitch",     sel: "#rowAutoFallback" },
        { id: "openingBook",  k: "openingBook",    sel: "#rowOpeningBook, #rowOpeningBookOpts" },
        { id: "openingsBtn",  k: "openingsLbl",    sel: "#rowOpeningsBtn" },

        { id: "scrambleMode",  k: "scrambleMode",     sel: "#rowScrambleMode, #rowScrambleOpts" },
        { id: "flagOppMode",   k: "cmFlagOpp",        sel: "#rowFlagOppMode, #rowFlagOppOpts" },
        { id: "engineFocus",   k: "engineFocus",      sel: "#rowFocus, #lblFocusNote, #rowFocusCustom" },
        { id: "autoSkill",     k: "autoSkill",        sel: "#rowAutoSkill, #rowAutoSkillOpts" },
        { id: "checkmateType", k: "checkmateType",    sel: "#rowCheckmateType, #rowCheckmateTypeOpts" },
        { id: "playInsufDraw", k: "playInsufDrawLbl", sel: "#rowPlayInsufDraw" },
        { id: "moveExplainer", k: "moveExplainer",    sel: "#rowMoveExplainer, #explainerBar" },
        { id: "moveGrading",   k: "moveGrading",      sel: "#rowGrade, #rowGradeOpts" },
        { id: "skillReduction",k: "skillReduction",   sel: "#rowSkillReduction" },
        { id: "autoAbort",     k: "autoAbortLbl",     sel: "#rowAutoAbort, #rowAutoAbortGames" },
        { id: "autoDraw",      k: "autoDrawLbl",      sel: "#rowAutoDraw" },
        { id: "evalBar",       k: "evalBar",          sel: "#chkEvalBarRow" },
        { id: "moveAudio",     k: "moveAudioLbl",     sel: "#rowMoveAudio, #rowMoveAudioOpts" },
        { id: "uiKeybind",    k: "toggleUiKey",    sel: "#rowUiKeybind", desktopOnly: true },
        { id: "streamerMode", k: "streamerMode",   sel: "#chkStreamerRow, #rowStreamerOpts" },
        { id: "analyzeBtn",   k: "analyzePos",     sel: "#btnAnalyze" },
        { id: "localBtn",     k: "localEngines",   sel: "#localBtn" }
    ];
    const STREAMER_HIDE_TARGETS = [
        { id: "panel",       k: "htPanel" },
        { id: "tally",       k: "htTally" },
        { id: "evalBar",     k: "htEvalBar" },
        { id: "arrows",      k: "htArrows" },
        { id: "grades",      k: "htGrades" },
        { id: "tactical",    k: "htTactical" },
        { id: "ghost",       k: "htGhost" },
        { id: "studioBoard", k: "htStudioBoard" },
        { id: "studioMouse", k: "htStudioMouse" },
        { id: "modals",      k: "htModals" }
    ];
    const renderStreamerHideTargets = () => {
        const list = shadow.getElementById("streamerHideTargetsList");
        if (!list) return;
        const cur = settings.streamerHideTargets || {};
        list.innerHTML = STREAMER_HIDE_TARGETS.map((item) => `
            <label class="switch-row" style="padding:3px 8px; border-radius:6px; background:var(--bot-card-bg); border:1px solid var(--bot-card-b);">
                <span style="font-size:11px;">${escapeHtml(t(item.k))}</span>
                <input type="checkbox" data-huitarget="${item.id}" ${cur[item.id] !== false ? "checked" : ""}>
                <span class="switch-pill"></span>
            </label>
        `).join("");
        list.querySelectorAll("[data-huitarget]").forEach((inp) => {
            inp.onchange = (e) => {
                const next = { ...(DEFAULT_SETTINGS.streamerHideTargets || {}), ...(settings.streamerHideTargets || {}), [e.target.dataset.huitarget]: e.target.checked };
                saveSetting("streamerHideTargets", next);
                if (!state.uiVisible) {
                    PieceMods.apply();
                    BoardMods.apply();
                    MouseMods.applyStyle();
                    if (typeof state._applyUiVisibility === "function") state._applyUiVisibility();
                }
            };
        });
    };
    const switchHideModalTab = (tab) => {
        const isGen = tab !== "items";
        if (state.ui.hiTabGeneral) state.ui.hiTabGeneral.classList.toggle("active", isGen);
        if (state.ui.hiTabItems) state.ui.hiTabItems.classList.toggle("active", !isGen);
        if (state.ui.hiPaneGeneral) state.ui.hiPaneGeneral.style.display = isGen ? "flex" : "none";
        if (state.ui.hiPaneItems) state.ui.hiPaneItems.style.display = isGen ? "none" : "flex";
        if (isGen) renderStreamerHideTargets();
        else renderHideItemsList();
    };
    const openHideUiModal = (tab = "general") => {
        openModalOv(state.ui.hideItemsModalOv, () => {
            switchHideModalTab(tab);
        });
    };
    state._openHideUiModal = openHideUiModal;
    state._renderStreamerHideTargets = renderStreamerHideTargets;
    const applyHiddenPanelItems = () => {
        const hm = settings.hiddenPanelItems || {};
        let rules = "";
        let hiddenCnt = 0;
        for (const item of HIDEABLE_PANEL_ITEMS) {
            if (hm[item.id]) {
                hiddenCnt++;
                rules += `${item.sel.split(",").map(s => `#enginePanel ${s.trim()}`).join(", ")} { display: none !important; }\n`;
            }
        }
        if (hm.bestMoveCard && hm.liveEvalCard) rules += "#enginePanel #heroGrid { display: none !important; }\n";
        if (hm.analyzeBtn && hm.localBtn) rules += "#enginePanel .btn-stack { display: none !important; }\n";
        let styleEl = shadow.getElementById("sf-hidden-panel-css");
        if (!styleEl) {
            styleEl = document.createElement("style");
            styleEl.id = "sf-hidden-panel-css";
            shadow.appendChild(styleEl);
        }
        styleEl.textContent = rules;
        state._hiddenItemsSeq = (state._hiddenItemsSeq || 0) + 1;
        state._minWidthCache = null;
        const btnHide = shadow.getElementById("btnHidePanelItems");
        if (btnHide) btnHide.textContent = `${t("customizeShort")} (${hiddenCnt} ${t("hiddenShort")})`;
    };
    const renderHideItemsList = () => {
        const list = shadow.getElementById("hideItemsList");
        if (!list) return;
        const hm = settings.hiddenPanelItems || {};
        const onMobile = isMobileDevice();
        list.innerHTML = HIDEABLE_PANEL_ITEMS.filter(item => !(onMobile && item.desktopOnly)).map(item => `
            <label class="switch-row" style="padding:3px 8px; border-radius:6px; background:var(--bot-card-bg); border:1px solid var(--bot-card-b);">
                <span style="font-size:11px;">${escapeHtml(item.fixed || t(item.k))}</span>
                <input type="checkbox" data-hideitem="${item.id}" ${hm[item.id] ? "checked" : ""}>
                <span class="switch-pill"></span>
            </label>
        `).join("");
        list.querySelectorAll("[data-hideitem]").forEach(inp => {
            inp.onchange = (e) => {
                const next = { ...(settings.hiddenPanelItems || {}), [e.target.dataset.hideitem]: e.target.checked };
                saveSetting("hiddenPanelItems", next);
                applyHiddenPanelItems();
            };
        });
    };
    state._applyHiddenPanelItems = applyHiddenPanelItems;
    state._renderHideItemsList = renderHideItemsList;
    if (shadow.getElementById("btnHidePanelItems")) {
        shadow.getElementById("btnHidePanelItems").onclick = () => openHideUiModal("items");
    }
    if (state.ui.hiTabGeneral) state.ui.hiTabGeneral.onclick = () => switchHideModalTab("general");
    if (state.ui.hiTabItems) state.ui.hiTabItems.onclick = () => switchHideModalTab("items");
    if (shadow.getElementById("btnHiHideAll")) shadow.getElementById("btnHiHideAll").onclick = () => {
        saveSetting("streamerHideTargets", { panel: true, tally: true, evalBar: true, arrows: true, grades: true, tactical: true, ghost: true, studioBoard: true, studioMouse: true, modals: true });
        renderStreamerHideTargets();
        if (!state.uiVisible && typeof state._applyUiVisibility === "function") state._applyUiVisibility();
    };
    if (shadow.getElementById("btnHiPanelOnly")) shadow.getElementById("btnHiPanelOnly").onclick = () => {
        saveSetting("streamerHideTargets", { panel: true, tally: false, evalBar: false, arrows: false, grades: false, tactical: false, ghost: false, studioBoard: false, studioMouse: false, modals: false });
        renderStreamerHideTargets();
        if (!state.uiVisible && typeof state._applyUiVisibility === "function") state._applyUiVisibility();
    };
    if (shadow.getElementById("btnHiToggleNow")) shadow.getElementById("btnHiToggleNow").onclick = () => {
        if (state.uiVisible && !settings.hideUiConfirmed && !isMobileDevice() && typeof state._requestHideMainUi === "function") {
            state._requestHideMainUi();
            return;
        }
        state.uiVisible = !state.uiVisible;
        saveSetting("uiHidden", !state.uiVisible);
        if (typeof state._applyUiVisibility === "function") state._applyUiVisibility();
    };
    if (shadow.getElementById("hideItemsModalClose")) shadow.getElementById("hideItemsModalClose").onclick = () => closeModalOv(state.ui.hideItemsModalOv);
    if (state.ui.hideItemsModalOv) state.ui.hideItemsModalOv.onclick = (e) => { if (e.target === state.ui.hideItemsModalOv) closeModalOv(state.ui.hideItemsModalOv); };
    if (shadow.getElementById("btnHideShowAll")) shadow.getElementById("btnHideShowAll").onclick = () => {
        saveSetting("hiddenPanelItems", {});
        applyHiddenPanelItems();
        renderHideItemsList();
    };
    if (shadow.getElementById("btnHideMinimal")) shadow.getElementById("btnHideMinimal").onclick = () => {
        const minMap = { verBadge: true, hdrStudio: true, hdrHistory: true, hdrMusic: true, hdrLang: true, hdrDiscord: true, sessionBar: true, delayLabel: true, autoFallback: true, openingBook: true, engineFocus: true, autoSkill: true, uiKeybind: true, streamerMode: true };
        saveSetting("hiddenPanelItems", minMap);
        applyHiddenPanelItems();
        renderHideItemsList();
    };
    applyHiddenPanelItems();
    if (!isPuzzlePage()) GameHistory.loadTodayOnly(() => GameHistory.refreshSessionUI());
    GhostBoard.ensureListener();
    OpeningRepertoire.bindUI();
    if (!isPuzzlePage() && settings.playerBookEnabled) PlayerOpeningBook.ensureLoaded();

    shadow.querySelectorAll("#segScramblePm .seg-btn").forEach(btn => {
        btn.onclick = () => {
            const m = btn.dataset.scrpm === "fullsend" ? "fullsend" : "smart";
            saveSetting("scramblePremoveMode", m);
            shadow.querySelectorAll("#segScramblePm .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.scrpm === m));
            if (typeof state._syncScrambleModeDesc === "function") state._syncScrambleModeDesc();
        };
    });
    if (state.ui.chkGhostBoard) {
        state.ui.chkGhostBoard.onchange = (e) => {
            saveSetting("showGhostBoard", e.target.checked);
            if (state.ui.rowGhostPlies) state.ui.rowGhostPlies.style.display = e.target.checked ? "flex" : "none";
            if (state.ui.rowGhostOpacity) state.ui.rowGhostOpacity.style.display = e.target.checked ? "flex" : "none";
            if (!e.target.checked) GhostBoard.clear();
        };
    }
    if (state.ui.inpGhostPlies) {
        state.ui.inpGhostPlies.oninput = (e) => {
            const v = Math.min(6, Math.max(2, parseInt(e.target.value, 10) || 4));
            saveSetting("ghostBoardPlies", v);
            if (state.ui.lblGhostPlies) state.ui.lblGhostPlies.textContent = (v / 2).toFixed(1) + " " + t("mvShort");
        };
    }
    if (state.ui.inpGhostOpacity) {
        state.ui.inpGhostOpacity.oninput = (e) => {
            const v = Math.min(0.9, Math.max(0.25, parseFloat(e.target.value) || 0.65));
            saveSetting("ghostBoardOpacity", v);
            if (state.ui.lblGhostOpacity) state.ui.lblGhostOpacity.textContent = Math.round(v * 100) + "%";
        };
    }


    const applyPanelLayout = (fmt) => {
        const layout = (fmt === "single" || fmt === "double" || fmt === "tabs") ? fmt : "double";
        saveSetting("panelLayout", layout);
        state.ui.panel.dataset.layout = layout;
        if (state.ui.segPanelLayout) {
            state.ui.segPanelLayout.querySelectorAll(".seg-btn").forEach(b => b.classList.toggle("active", b.dataset.layout === layout));
        }
        if (!state.ui.panel.classList.contains("minified")) {
            if (typeof state._restorePanelDimensions === "function") state._restorePanelDimensions();
            else applyMenuPosition();
        } else {
            applyMenuPosition();
        }
    };
    if (state.ui.segPanelLayout) {
        state.ui.segPanelLayout.querySelectorAll(".seg-btn").forEach(btn => {
            btn.onclick = () => applyPanelLayout(btn.dataset.layout);
        });
    }
    const applyUiPreset = (preset) => {
        const val = preset === "advanced" ? "advanced" : "basic";
        saveSetting("uiPreset", val);
        if (state.ui.segUiPreset) {
            state.ui.segUiPreset.querySelectorAll(".seg-btn").forEach(b => b.classList.toggle("active", b.dataset.uipreset === val));
        }
        if (state.ui.btnAdvUi) state.ui.btnAdvUi.classList.toggle("active", val === "advanced");
        applyAdvancedUI();
    };
    if (state.ui.segUiPreset) {
        state.ui.segUiPreset.querySelectorAll(".seg-btn").forEach(btn => {
            btn.onclick = () => applyUiPreset(btn.dataset.uipreset);
        });
    }
    const applyMenuAnimLevel = (lvl) => {
        const val = (lvl === "medium" || lvl === "high") ? lvl : "low";
        saveSetting("menuAnimationLevel", val);
        if (state.ui.segMenuAnim) {
            state.ui.segMenuAnim.querySelectorAll(".seg-btn").forEach(b => b.classList.toggle("active", b.dataset.animlvl === val));
        }
        applyMenuAnimations();
        if (val === "medium" || val === "high") {
            triggerTransientAnim(state.ui.panel, "sf-preview-pop", 340, true);
            triggerTransientAnim(state.ui.modal, "sf-preview-pop", 340);
        }
    };
    if (state.ui.segMenuAnim) {
        state.ui.segMenuAnim.querySelectorAll(".seg-btn").forEach(btn => {
            btn.onclick = () => applyMenuAnimLevel(btn.dataset.animlvl);
        });
    }
    if (state.ui.btnAdvUi) {
        state.ui.btnAdvUi.onclick = () => {
            if (settings.uiPreset !== "advanced") applyUiPreset("advanced");
            openModalOv(state.ui.advUiModalOv);
        };
    }
    if (state.ui.advUiModalClose) state.ui.advUiModalClose.onclick = () => closeModalOv(state.ui.advUiModalOv);
    if (state.ui.advUiModalOv) state.ui.advUiModalOv.onclick = (e) => { if (e.target === state.ui.advUiModalOv) closeModalOv(state.ui.advUiModalOv); };

    const syncAdvControls = () => {
        const g = (id) => shadow.getElementById(id);
        if (g("advAccentColor")) g("advAccentColor").value = settings.advAccentColor || "#58a6ff";
        if (g("advAccentHex")) g("advAccentHex").value = settings.advAccentColor || "#58a6ff";
        if (g("advCardStyle")) g("advCardStyle").value = settings.advCardStyle || "glass";
        if (g("advGradientBg")) g("advGradientBg").checked = settings.advGradientBg !== false;
        if (g("advRadius")) g("advRadius").value = settings.advRadius ?? 14;
        if (g("lblAdvRadius")) g("lblAdvRadius").textContent = (settings.advRadius ?? 14) + "px";
        if (g("advBlur")) g("advBlur").value = settings.advBlur ?? 22;
        if (g("lblAdvBlur")) g("lblAdvBlur").textContent = (settings.advBlur ?? 22) + "px";
        if (g("advGlow")) g("advGlow").value = settings.advGlow ?? 55;
        if (g("lblAdvGlow")) g("lblAdvGlow").textContent = (settings.advGlow ?? 55) + "%";
        if (g("advDensity")) g("advDensity").value = settings.advDensity || "normal";
        if (g("advFontScale")) g("advFontScale").value = settings.advFontScale ?? 100;
        if (g("lblAdvFontScale")) g("lblAdvFontScale").textContent = (settings.advFontScale ?? 100) + "%";
        if (g("advHeaderStyle")) g("advHeaderStyle").value = settings.advHeaderStyle || "gradient";
        if (g("advScorePillStyle")) g("advScorePillStyle").value = settings.advScorePillStyle || "tinted";
        if (g("advAnimations")) g("advAnimations").checked = settings.advAnimations !== false;
    };
    state._syncAdvControls = syncAdvControls;
    const bindAdv = (id, key, type, suffix = "", lblId = null) => {
        const el = shadow.getElementById(id);
        if (!el) return;
        el.addEventListener(type === "chk" || type === "sel" ? "change" : "input", (e) => {
            const v = type === "chk" ? e.target.checked : type === "num" ? parseInt(e.target.value, 10) : e.target.value;
            saveSetting(key, v);
            if (lblId) { const l = shadow.getElementById(lblId); if (l) l.textContent = v + suffix; }
            applyAdvancedUI();
        });
    };
    const advCol = shadow.getElementById("advAccentColor");
    const advHex = shadow.getElementById("advAccentHex");
    if (advCol) advCol.oninput = (e) => {
        saveSetting("advAccentColor", e.target.value);
        if (advHex) advHex.value = e.target.value;
        applyAdvancedUI();
    };
    if (advHex) advHex.oninput = (e) => {
        if (/^#?[0-9A-F]{6}$/i.test(e.target.value)) {
            const hx = e.target.value.startsWith("#") ? e.target.value : "#" + e.target.value;
            saveSetting("advAccentColor", hx);
            if (advCol) advCol.value = hx;
            applyAdvancedUI();
        }
    };
    bindAdv("advCardStyle", "advCardStyle", "sel");
    bindAdv("advGradientBg", "advGradientBg", "chk");
    bindAdv("advRadius", "advRadius", "num", "px", "lblAdvRadius");
    bindAdv("advBlur", "advBlur", "num", "px", "lblAdvBlur");
    bindAdv("advGlow", "advGlow", "num", "%", "lblAdvGlow");
    bindAdv("advDensity", "advDensity", "sel");
    bindAdv("advFontScale", "advFontScale", "num", "%", "lblAdvFontScale");
    bindAdv("advHeaderStyle", "advHeaderStyle", "sel");
    bindAdv("advScorePillStyle", "advScorePillStyle", "sel");
    bindAdv("advAnimations", "advAnimations", "chk");
    shadow.querySelectorAll(".skin-btn").forEach(btn => {
        btn.onclick = () => {
            const skins = {
                cyber:   { acc: "#38bdf8", glow: 65, card: "glass", dark: true },
                emerald: { acc: "#3fb950", glow: 55, card: "glass", dark: true },
                violet:  { acc: "#a78bfa", glow: 70, card: "neon",  dark: true },
                ember:   { acc: "#fb923c", glow: 60, card: "elevated", dark: true },
                frost:   { acc: "#2563eb", glow: 35, card: "glass", dark: false }
            };
            const sk = skins[btn.dataset.skin];
            if (!sk) return;
            saveSetting("advAccentColor", sk.acc);
            saveSetting("advGlow", sk.glow);
            saveSetting("advCardStyle", sk.card);
            if (sk.dark) {
                saveSetting("themeBg", "rgba(15, 19, 24, 0.94)");
                saveSetting("themeText", "#f0f6fc");
                saveSetting("themeBorder", "rgba(255, 255, 255, 0.12)");
            } else {
                saveSetting("themeBg", "rgba(255, 255, 255, 0.96)");
                saveSetting("themeText", "#111827");
                saveSetting("themeBorder", "rgba(0, 0, 0, 0.15)");
            }
            syncAdvControls();
            applyTheme();
        };
    });
    const btnAdvReset = shadow.getElementById("btnAdvReset");
    if (btnAdvReset) {
        btnAdvReset.onclick = () => {
            ["advAccentColor","advCardStyle","advGradientBg","advRadius","advBlur","advGlow","advDensity","advFontScale","advHeaderStyle","advAnimations","advScorePillStyle"]
                .forEach(k => saveSetting(k, DEFAULT_SETTINGS[k]));
            syncAdvControls();
            applyAdvancedUI();
        };
    }
    syncAdvControls();
    const setMainTab = (tab) => {
        state.activeMainTab = tab;
        state.ui.panel.dataset.tab = tab;
        if (state.ui.tabEngine) state.ui.tabEngine.classList.toggle("active", tab === "engine");
        if (state.ui.tabFeatures) state.ui.tabFeatures.classList.toggle("active", tab === "features");
        const tgt = state.ui.panel?.querySelector(tab === "features" ? ".col-features" : ".col-engine");
        triggerTransientAnim(tgt, "sf-tab-enter", 280);
    };
    if (state.ui.tabEngine) state.ui.tabEngine.onclick = () => setMainTab("engine");
    if (state.ui.tabFeatures) state.ui.tabFeatures.onclick = () => setMainTab("features");

}

Object.assign(exports, { bindAdvancedUi });
