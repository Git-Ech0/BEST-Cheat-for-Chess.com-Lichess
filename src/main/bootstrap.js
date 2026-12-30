const { RT } = require("../core/runtime");
const { CONFIG, isSupportedScriptPage, isPuzzlePage, isLichessTrainingNoEnginePage, isFairyVariantContext, getActiveGame } = require("../core/config");
const { state, settings } = require("../core/state");
const { loadSettings, hydrateSettingsFromGmAsync, readGmOrLs, getSiteKey } = require("../core/storage");
const { loadLocalEngine } = require("../engines/loader");
const { applyStreamerMode, applyCosmetics, initAdRemover } = require("../features/cosmetics-streamer");
const { installChessComPuzzleHooks } = require("../puzzles/solution-reader");
const { toggleAutoQueue } = require("../automation/auto-queue");
const { GameHistory } = require("../features/game-history");
const { resetCachedDb } = require("../engines/cache-download");
const { scheduleEnforceBounds } = require("../ui/update-ui");
const { mainLoop } = require("./tick-loop");
const { installInputCapture } = require("./input-capture");
const { initLivePresence } = require("./live-presence");

let _booted = false;

function boot() {
    if (_booted) return;
    _booted = true;

    require("../hooks/install");
    installChessComPuzzleHooks();
    installInputCapture();
    initLivePresence();

    window.addEventListener("resize", scheduleEnforceBounds);
    window.addEventListener("orientationchange", scheduleEnforceBounds);
    window.visualViewport?.addEventListener("resize", scheduleEnforceBounds);
    scheduleEnforceBounds();

    window.addEventListener("pagehide", () => {
        if (settings.saveGameHistory && state.activeGameRecord && state.activeGameRecord.moves?.length > 0) {
            GameHistory.saveRecord(state.activeGameRecord);
        }
    });
    window.addEventListener("pageshow", (ev) => {
        state._siteMouseDown = false;
        state._uiDragging = false;
        state._panelResizeActive = false;
        if (ev?.persisted) {
            // iOS Safari BFCache restores leave suspended IndexedDB handles dead without firing onclose.
            resetCachedDb();
            GameHistory.resetDb();
            state._playMoveInFlight = 0;
            state._hoverDropScheduled = false;
            state._hoverDropScheduledAt = 0;
        }
        scheduleEnforceBounds();
    });

    loadSettings();
    const _preHydrateMode = settings.engineMode;
    const _preHydrateLocalId = settings.localModelId;
    const _preHydrateVarId = settings.varModelId;
    hydrateSettingsFromGmAsync(() => {
        try {
            const isFairyHydrate = !isPuzzlePage() && isFairyVariantContext(getActiveGame());
            const targetModelChanged = isFairyHydrate
                ? (settings.varModelId !== _preHydrateVarId)
                : (settings.localModelId !== _preHydrateLocalId);
            const engineCfgChanged = settings.engineMode !== _preHydrateMode || targetModelChanged;
            if (engineCfgChanged) {
                if (!state.isThinking && !state.currentBestMove) state.lastSanitizedBoardFEN = "";
                const targetModelId = isFairyHydrate ? settings.varModelId : settings.localModelId;
                const wrongLoadedModel = Boolean(state.localEngine && state._loadedModelId && state._loadedModelId !== targetModelId);
                if (settings.engineMode === "local" && isSupportedScriptPage() && !isPuzzlePage() && !isLichessTrainingNoEnginePage()) {
                    if (targetModelChanged) state._iosLocalPaused = false;
                    if ((!state.localEngine && !state.engineLoadingInProgress) || wrongLoadedModel) {
                        loadLocalEngine(false);
                    }
                }
            }
            applyStreamerMode();
            applyCosmetics();
            if (state.shadow && state.ui?.panel) {
                const { applyTheme, applyMenuPosition, applyTallyPositionAndSize } = require("../ui/theme");
                const { applyLanguage } = require("../i18n/index");
                const { syncAllUI, updateUI } = require("../ui/update-ui");
                const { PieceMods, BoardMods } = require("../features/studio-mods");
                const isMiniNow = Boolean(readGmOrLs(`bot_${getSiteKey()}_isMini`, false));
                state.ui.panel.classList.toggle("minified", isMiniNow);
                if (typeof state._applyUiDesign === "function" && state.ui.panel.dataset?.design !== settings.uiDesign) {
                    state._applyUiDesign(settings.uiDesign || "old");
                }
                applyTheme();
                applyLanguage();
                applyMenuPosition();
                applyTallyPositionAndSize();
                PieceMods.sync();
                BoardMods.sync();
                if (typeof state._syncConfigPresets === "function") state._syncConfigPresets();
                toggleAutoQueue();
                syncAllUI();
                updateUI();
            } else {
                toggleAutoQueue();
            }
        } catch (_) {}
    });
    initAdRemover();
    applyStreamerMode();
    if (document.body) toggleAutoQueue();
    else document.addEventListener("DOMContentLoaded", () => toggleAutoQueue(), { once: true });

    setInterval(mainLoop, CONFIG.LOOP_MS);
    try {
        const tickBlob = new Blob(
            ["let tid=null; self.onmessage=(e)=>{ if(e.data){ if(!tid) tid=setInterval(()=>postMessage(1),50); } else { if(tid){clearInterval(tid);tid=null;} } };"],
            { type: "application/javascript" }
        );
        const tickUrl = URL.createObjectURL(tickBlob);
        const tickWorker = new Worker(tickUrl);
        // Delay revocation so Safari/WebKit does not abort loading the Worker blob URL.
        setTimeout(() => { try { URL.revokeObjectURL(tickUrl); } catch (_) {} }, 5000);
        tickWorker.onmessage = () => {
            if (document.hidden) {
                if (RT.flushBgRafsFn) RT.flushBgRafsFn();
                mainLoop();
            }
        };
        const syncTickWorker = () => {
            const nowVis = performance.now();
            if (state._playMoveInFlight && (nowVis - state._playMoveInFlight) > (document.hidden ? 1500 : 600)) {
                state._playMoveInFlight = 0;
            }
            if (state._premovePending && (nowVis - (state._premovePending.at || 0)) > 1200) {
                state._premovePending = null;
            }
            if (state._hoverDropScheduled && state._hoverDropScheduledAt && (nowVis - state._hoverDropScheduledAt) > 800) {
                state._hoverDropScheduled = false;
                state._hoverDropScheduledAt = 0;
            }
            if (document.hidden) {
                state._siteMouseDown = false;
            } else {
                state._uiDragging = false;
                scheduleEnforceBounds();
            }
            try { tickWorker.postMessage(Boolean(document.hidden)); } catch (_) {}
            try { mainLoop(); } catch (_) {}
        };
        document.addEventListener("visibilitychange", syncTickWorker);
        syncTickWorker();
    } catch (err) {
        try { console.warn("[BestChess] Background tick worker unavailable; tab throttling may slow automation:", err?.message || err); } catch (_) {}
    }
}

Object.assign(exports, { boot });
