const { state, settings } = require("../core/state");
const { LANG_LIST } = require("./lang-list");
const readRawClocks = (...args) => require("../analysis/clocks").readRawClocks(...args);
const { getActiveGame } = require("../core/config");
const { saveSetting } = require("../core/storage");
const getActiveModelTitle = (...args) => require("../analysis/dispatch").getActiveModelTitle(...args);
const formatMoveResult = (...args) => require("../analysis/dispatch").formatMoveResult(...args);
const formatLiveResult = (...args) => require("../analysis/dispatch").formatLiveResult(...args);
const closeModalOv = (...args) => require("../ui/theme").closeModalOv(...args);
const updateLocalSettingsUI = (...args) => require("../ui/theme").updateLocalSettingsUI(...args);
const getPanelMinWidth = (...args) => require("../ui/theme").getPanelMinWidth(...args);
const updateUI = (...args) => require("../ui/update-ui").updateUI(...args);

const I18N = {
    en: require("./en.json"),
    es: require("./es.json"),
    fr: require("./fr.json"),
    de: require("./de.json"),
    pt: require("./pt.json"),
    ru: require("./ru.json"),
    zh: require("./zh.json"),
    hi: require("./hi.json"),
    ar: require("./ar.json"),
    tr: require("./tr.json"),
    vi: require("./vi.json")
};

function resolveLang() {
    return Object.prototype.hasOwnProperty.call(I18N, settings.language) ? settings.language : "en";
}

function t(key) {
    const lang = resolveLang();
    return I18N[lang][key] ?? I18N.en[key] ?? key;
}

function tt(key) {
    const lang = resolveLang();
    return I18N[lang]?.tt?.[key] ?? I18N.en.tt[key] ?? "";
}

function applyLanguage() {
    if (!state.shadow) return;
    const sh = state.shadow;
    sh.querySelectorAll("[data-i18n]").forEach(el => {
        const k = el.getAttribute("data-i18n");
        if (k) el.textContent = t(k);
    });
    sh.querySelectorAll("[data-i18n-title]").forEach(el => {
        const k = el.getAttribute("data-i18n-title");
        if (k) el.setAttribute("title", tt(k));
    });
    sh.querySelectorAll("[data-i18n-ph]").forEach(el => {
        const k = el.getAttribute("data-i18n-ph");
        if (k) el.setAttribute("placeholder", t(k));
    });
    const btnMK = sh.getElementById("btnMoveKeybind");
    if (btnMK && btnMK.textContent !== t("pressKey")) {
        btnMK.textContent = (!settings.moveKeybind || settings.moveKeybind === "None") ? t("none") : settings.moveKeybind;
    }
    const btnPMK = sh.getElementById("btnPzMoveKeybind");
    if (btnPMK && btnPMK.textContent !== t("pressKey")) {
        btnPMK.textContent = (!settings.pzMoveKeybind || settings.pzMoveKeybind === "None") ? t("none") : settings.pzMoveKeybind;
    }
    const btnUK = sh.getElementById("btnUiKeybind");
    if (btnUK && btnUK.textContent !== t("pressKey")) {
        btnUK.textContent = (!settings.uiKeybind || settings.uiKeybind === "None") ? t("none") : settings.uiKeybind;
    }
    const btnAMK = sh.getElementById("btnAutoMoveKeybind");
    if (btnAMK && btnAMK.textContent !== t("pressKey")) {
        btnAMK.textContent = (!settings.autoMoveKeybind || settings.autoMoveKeybind === "None") ? t("none") : settings.autoMoveKeybind;
    }
    const btnVMK = sh.getElementById("btnVarMoveKeybind");
    if (btnVMK && btnVMK.textContent !== t("pressKey")) {
        btnVMK.textContent = (!settings.varMoveKeybind || settings.varMoveKeybind === "None") ? t("none") : settings.varMoveKeybind;
    }
    if (state.ui?.langModalOv?.style.display === "flex") renderLangList();
    if (state.ui?.gradeVariantsModalOv?.style.display === "flex" && typeof state._renderGradeVariantsModal === "function") state._renderGradeVariantsModal();
    if (typeof state._updateGradeVariantsBtn === "function") state._updateGradeVariantsBtn();
    if (state.ui?.blunderGuardModalOv?.style.display === "flex" && typeof state._renderBlunderGuardModal === "function") state._renderBlunderGuardModal();
    if (typeof state._updateBlunderGuardBtn === "function") state._updateBlunderGuardBtn();
    if (state.ui?.checkmateTypeModalOv?.style.display === "flex" && typeof state._renderCheckmateTypeModal === "function") state._renderCheckmateTypeModal();
    if (typeof state._updateCheckmateTypeBtn === "function") state._updateCheckmateTypeBtn();
    require("../features/music-player").MusicPlayer.renderUI();
    require("../features/game-history").GameHistory.refreshSessionUI();
    const opRep = require("../chess/openings-repertoire").OpeningRepertoire;
    opRep.syncUi();
    if (state.ui?.openingsModalOv?.style.display === "flex" && opRep.activeTab === "chains") {
        opRep.renderChainsView();
    }
    const selF = sh.getElementById("selFocus");
    if (selF) selF.dataset.focusMode = "";

    if (typeof state._applyHiddenPanelItems === "function") state._applyHiddenPanelItems();
    if (state.ui?.hideItemsModalOv?.style.display === "flex") {
        if (typeof state._renderStreamerHideTargets === "function") state._renderStreamerHideTargets();
        if (typeof state._renderHideItemsList === "function") state._renderHideItemsList();
    }
    if (state.ui?.lblGhostPlies) state.ui.lblGhostPlies.textContent = ((settings.ghostBoardPlies ?? 4) / 2).toFixed(1) + " " + t("mvShort");
    if (state.ui?.clockDisplay && !readRawClocks(getActiveGame())) state.ui.clockDisplay.textContent = t("clockDetecting");
    const stEl = sh.getElementById("studioModal");
    if (stEl) {
        const q = (s) => stEl.querySelector(s);
        const setTxt = (el, k) => { if (el) el.textContent = t(k); };
        setTxt(q(".modal-header h3"), "studioTitle");
        [["pieces","stPieces"],["board","stBoard"],["mouse","stMouse"],["sounds","stSounds"]].forEach(([tab, k]) => setTxt(q(`#studioTabs [data-stab="${tab}"]`), k));
        [["#pmEnabled","stEnPieces"],["#bmEnabled","stEnBoard"],["#mmTrailEnabled","stCurTrail"],["#mmClickRipple","stRipple"],["#smEvtMove","stEvtMove"],["#smEvtCapture","stEvtCap"],["#smEvtCheck","stEvtChk"],["#smEvtCastle","stEvtCstl"],["#smEvtPromo","stEvtPromo"],["#smEvtStart","stEvtStart"],["#smEvtEnd","stEvtEnd"],["#smEvtLowTime","stEvtLowClk"],["#smEvtBestReady","stEvtRdy"]].forEach(([sel, k]) => setTxt(q(sel)?.closest("label")?.querySelector("span"), k));
        setTxt(q("#mmRingEnabled")?.closest("label")?.querySelector("span"), "stDragRing");
        [["#stPanePieces .vis-card:nth-child(2) .vis-card-title span","stColOp"],["#stPanePieces .vis-card:nth-child(3) .vis-card-title span","stLightFilt"],["#stPaneBoard .vis-card:nth-child(2) .vis-card-title span","stHlFrame"],["#stPaneSounds .vis-card:nth-child(2) .vis-card-title span","stEvtTest"]].forEach(([sel, k]) => setTxt(q(sel), k));
        [["#pmPreset","stPreset"],["#bmPreset","stPreset"],["#pmStyle","stRenderSty"],["#pmWhiteFill","stWFillStrk"],["#pmBlackFill","stBFillStrk"],["#pmScale","stPieceScale"],["#pmWhiteOpacity","stWOp"],["#pmBlackOpacity","stBOp"],["#pmShadowBlur","stDropSh"],["#pmWhiteGlow","stGlowWB"],["#pmHue","stHueRot"],["#pmSaturate","stSatBriCon"],["#pmAnimMs","stSlideSpd"],["#bmLightColor","stLDCols"],["#bmTexture","stSurfTex"],["#bmTexStrength","stTexStr"],["#bmLastMoveColor","stLmColOp"],["#bmCheckColor","stCheckCol"],["#bmBorderWidth","stFrameBdr"],["#bmRadius","stRadBev"],["#bmCoordsMode","stCoordsCol"],["#bmBrightness","stBriConSat"],["#mmPreset","stMousePre"],["#mmShape","stCurShape"],["#mmSize","stSzOp"],["#mmColor","stFillOut"],["#mmTrailStyle","stTrailSty"],["#mmTrailWidth","stTrailWF"],["#mmSpeedMult","stSpdMult"],["#mmArcMult","stArcStr"],["#mmHandedness","stHanded"],["#mmOvershootRate","stOverTrem"],["#mmDwellMult","stDwellAtt"],["#mmIdleFreq","stIdlePre"],["#smPack","stSndPack"],["#smVolume","stVol"],["#smPitch","stPitch"],["#smWarmth","stWarmRev"]].forEach(([sel, k]) => setTxt(q(sel)?.closest(".row")?.querySelector("label"), k));
        [["#pmStyle","classic","stOptClassic"],["#pmStyle","glass","stOptGlass"],["#pmStyle","outline","stOptOutline"],["#pmStyle","silhouette","stOptSilh"],["#bmTexture","flat","stOptFlat"],["#bmTexture","wood","stOptWood"],["#bmTexture","marble","stOptMarble"],["#bmTexture","metal","stOptMetal"],["#bmTexture","canvas","stOptCanvas"],["#bmTexture","grid","stOptGrid"],["#bmCoordsMode","site","stOptSite"],["#bmCoordsMode","show","stOptShow"],["#bmCoordsMode","hide","stOptHide"],["#mmShape","arrow","stOptArrow"],["#mmShape","win_dark","stOptWinDark"],["#mmShape","mac","stOptMac"],["#mmShape","linux_adwaita","stOptLinux"],["#mmShape","chromeos","stOptChrome"],["#mmShape","crosshair","stOptCross"],["#mmShape","dot","stOptDot"],["#mmShape","ring","stOptRing"],["#mmShape","hand","stOptHand"],["#mmShape","hidden","stOptInvis"],["#mmTrailStyle","dots","stOptDots"],["#mmTrailStyle","ribbon","stOptRibbon"],["#mmTrailStyle","sparks","stOptSparks"],["#mmHandedness","right","stOptRight"],["#mmHandedness","left","stOptLeft"],["#mmHandedness","neutral","stOptNeutral"],["#mmIdleFreq","off","optOff"],["#mmIdleFreq","low","animLow"],["#mmIdleFreq","normal","stOptNorm"],["#mmIdleFreq","high","animHigh"]].forEach(([sel, val, k]) => setTxt(q(`${sel} option[value="${val}"]`), k));
    }

    if (state.ui?.historyModalOv?.style.display === "flex") require("../features/game-history").GameHistory.renderHistoryList();
    if (state.ui?.replayModalOv?.style.display === "flex") require("../features/game-history").GameHistory.renderReplay();
    state._minWidthCache = null;
    if (typeof state._updateResizeHandleLabels === "function") state._updateResizeHandleLabels();
    if (state.ui?.panel && !state.ui.panel.classList.contains("minified") && !state._panelResizeActive) {
        const activeProf = state.ui.panel.dataset?.mode === "puzzle" ? "puzzle" : (settings.panelLayout || "double");
        state.ui.panel.style.minWidth = getPanelMinWidth(activeProf) + "px";
    }
    updateLocalSettingsUI();

    if (!state.currentBestMove && !state.isThinking && !state.lastSentFEN) {
        state.hudStatus = { text: t("readyLbl"), color: "#8b949e" };
        state.lastMoveResult = formatMoveResult(getActiveModelTitle(), t("readyLbl"), "--");
        state.lastLiveResult = formatLiveResult("0.0", { text: t("readyLbl"), color: "#8b949e" }, "", t("none"));
    }
    if (state.ui?.moveResult) state.ui.moveResult.dataset.lastHtml = "";
    if (state.ui?.liveOutput) state.ui.liveOutput.dataset.lastHtml = "";
    if (state.ui?.gradeBanner) state.ui.gradeBanner.dataset.lastHtml = "";
    if (state.ui?.gradeBreakdown) state.ui.gradeBreakdown.dataset.lastHtml = "";
    updateUI();
}

function renderLangList() {
    const list = state.shadow?.getElementById("langList");
    if (!list) return;
    const cur = resolveLang();
    list.innerHTML = LANG_LIST.map(l => `
        <button type="button" class="lang-item ${l.code === cur ? "active" : ""}" data-lang="${l.code}">
            <span class="lang-flag">${l.flag}</span>
            <span class="lang-name">${l.name}</span>
            <span class="lang-check">${l.code === cur ? "✓" : ""}</span>
        </button>
    `).join("");
    list.querySelectorAll(".lang-item").forEach(btn => {
        btn.onclick = () => {
            saveSetting("language", btn.dataset.lang);
            applyLanguage();
            closeModalOv(state.ui.langModalOv);
        };
    });
}

function escapeHtml(s) {
    return String(s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

Object.assign(exports, {
    LANG_LIST,
    I18N,
    t,
    tt,
    applyLanguage,
    renderLangList,
    escapeHtml
});
