const { RT } = require("../core/runtime.js");
const { state, settings } = require("../core/state.js");
const { isMobileOrLowRam, isPuzzlePage, isLichessTrainingNoEnginePage, isSupportedScriptPage, isSimMouseOn } = require("../core/config.js");
const { lsGet, getSiteKey, gmSave } = require("../core/storage.js");
const { applyStreamerMode, applyCosmetics } = require("../features/cosmetics-streamer.js");
const { PieceMods, BoardMods } = require("../features/studio-mods.js");
const { OpeningBook } = require("../chess/openings-book.js");
const { isLiveGameActive } = require("../visuals/visual-manager.js");
const { SimCursor } = require("../visuals/sim-cursor.js");
const { setEngineStatus } = require("../engines/engine-core.js");
const { initGraderEngine } = require("../engines/grader.js");
const { loadLocalEngine } = require("../engines/loader.js");
const { applyTheme, triggerStartupAnimation, applyMenuPosition, updateLocalSettingsUI, PANEL_LAYOUT_DEFAULTS, getLayoutStoredSize, getReportStoredGeometry, applyTallyPositionAndSize } = require("./theme.js");
const { applyLanguage } = require("../i18n/index.js");
const { STOCKFISH_ICON } = require("../engines/registry");
const { buildPanelHtml } = require("./templates/panel-html");
const { collectUiRefs } = require("./ui-elements");
const { bindStudioModal } = require("./bind-studio");
const { bindAdvancedUi } = require("./bind-advanced-ui");
const { bindLocalModal } = require("./bind-local-modal");
const { bindMainControls } = require("./bind-controls");
const { bindVisualsModal } = require("./bind-visuals-modal");
const { initWorkspaceLayout } = require("./workspace-layout.js");
const { initPanelResizer } = require("./panel-resize.js");

function createUI() {

    if (state.ui.panel) return;

    let shadowMount = state._shadowMount;
    if (!shadowMount || !shadowMount.isConnected) {
        shadowMount = document.createElement("div");
        shadowMount.style.cssText = "position:absolute; top:0; left:0; width:0; height:0; border:none; padding:0; margin:0; z-index:2147483647; pointer-events:none;";
        state._shadowMount = shadowMount;
        state.shadow = shadowMount.attachShadow({ mode: "closed" });
        (document.fullscreenElement || document.webkitFullscreenElement || document.body || document.documentElement).appendChild(shadowMount);
        const _stopUiLeak = (ev) => {
            if (ev.isTrusted && !ev._sfSim && isLiveGameActive() && isSimMouseOn()) {
                ev.stopPropagation();
            }
        };
        _stopUiLeak._sfOwn = true;
        ["mousemove", "pointermove", "mouseover", "mouseout", "mouseenter", "mouseleave", "mousedown", "pointerdown", "mouseup", "pointerup", "click", "dblclick", "auxclick", "contextmenu", "touchstart", "touchmove", "touchend", "touchcancel"].forEach((evT) => {
            shadowMount.addEventListener(evT, _stopUiLeak, false);
        });
    }
    RT.sfUiMount = shadowMount;
    RT.sfUiRoot = state.shadow;

    const shadow = state.shadow;
    const initLayout = (settings.panelLayout === "single" || settings.panelLayout === "double" || settings.panelLayout === "tabs") ? settings.panelLayout : "double";
    const initProfile = isPuzzlePage() ? "puzzle" : initLayout;
    const initSize = getLayoutStoredSize(initProfile);
    const savedW = initSize.w;
    const savedH = initSize.h;
    const siteKey = getSiteKey();
    const reportGeom = getReportStoredGeometry();
    let isMini; try { isMini = GM_getValue(`bot_${siteKey}_isMini`); } catch(_) {} if (isMini === undefined || isMini === null) isMini = lsGet(`bot_${siteKey}_isMini`, false);


    const html = buildPanelHtml({
        STOCKFISH_ICON,
        initLayout,
        savedW,
        savedH,
        initSize,
        reportGeom,
        isMini
    });

    shadow.innerHTML = html;
    const panel = shadow.getElementById("enginePanel");
    if (!isMini) {
        panel.style.width = savedW || initSize.w;
        panel.style.height = savedH || "auto";
    }

    state.ui = collectUiRefs(shadow, panel);

    SimCursor.ensureLayer();
    applyMenuPosition();
    applyTallyPositionAndSize();
    applyTheme();
    applyLanguage();
    applyStreamerMode();
    applyCosmetics();
    const nowSyncMods = performance.now();
    if (!state._lastModsSyncAt || (nowSyncMods - state._lastModsSyncAt) >= 450) {
        state._lastModsSyncAt = nowSyncMods;
        if (typeof PieceMods !== "undefined") PieceMods.sync();
        if (typeof BoardMods !== "undefined") BoardMods.sync();
    }

    const discordToastKey = "bot_discordToastSeen_v1";
    let discordToastSeen;
    try { discordToastSeen = GM_getValue(discordToastKey); } catch(_) {}
    if (discordToastSeen === undefined || discordToastSeen === null) discordToastSeen = lsGet(discordToastKey, false);
    if (!discordToastSeen && state.ui.discordToast && state.uiVisible) {
        gmSave(discordToastKey, true);
        state.ui.discordToast.style.display = "flex";
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                if (state.ui?.discordToast && state.uiVisible) state.ui.discordToast.classList.add("visible");
            });
        });
    }
    const bootEngines = () => {
        if (!isPuzzlePage() && isSupportedScriptPage()) {
            const deferGrader = Boolean(settings.engineMode === "local" && !state.localEngine && !isLichessTrainingNoEnginePage());
            if (settings.moveGrading && !deferGrader) initGraderEngine();
            if (settings.engineMode !== "local" && settings.openingBook) {
                setTimeout(() => OpeningBook.ensureLoaded(), isMobileOrLowRam() ? 2200 : 800);
            }
            if (state.localEngine) {
                setEngineStatus("ready", "");
            } else if (settings.engineMode === "local" && !state.engineLoadingInProgress && !isLichessTrainingNoEnginePage()) {
                loadLocalEngine();
            }
        } else if (state.localEngine && state.engineStatus === "ready") {
            setEngineStatus("ready", "");
        }
    };
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => setTimeout(bootEngines, 200), { once: true });
    } else {
        setTimeout(bootEngines, 120);
    }

    bindMainControls(shadow);
    bindStudioModal(shadow);
    bindAdvancedUi(shadow);
    bindLocalModal(shadow);
    bindVisualsModal(shadow);
    initWorkspaceLayout(shadow);
    initPanelResizer(panel);
    if (typeof state._syncMobileUnhideSpot === "function") {
        state._syncMobileUnhideSpot({ flashIfHidden: !state.uiVisible });
    }
    triggerStartupAnimation();
}

Object.assign(exports, { createUI });
