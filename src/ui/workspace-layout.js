const { state, settings } = require("../core/state.js");
const { saveSetting } = require("../core/storage.js");
const { GameHistory } = require("../features/game-history.js");
const { OpeningRepertoire } = require("../chess/openings-repertoire.js");
const { renderLangList } = require("../i18n/index.js");
const { triggerTransientAnim, hideModalOvImmediate, applyMenuPosition, updateLocalSettingsUI } = require("./theme.js");

const WS_PAGE_META = {
    engine:     "Engine",
    automation: "Automation",
    models:     "Local Engines",
    openings:   "Openings",
    visuals:    "Visuals",
    studio:     "Studio",
    style:      "Style & UI",
    audio:      "Audio & Music",
    history:    "Game History",
    report:     "Report",
    language:   "Language"
};

const MODAL_TO_WS_TAB = {
    localModalOv:     "models",
    openingsModalOv:  "openings",
    modalOv:          "visuals",
    studioModalOv:    "studio",
    advUiModalOv:     "style",
    hideItemsModalOv: "style",
    musicModalOv:     "audio",
    historyModalOv:   "history",
    langModalOv:      "language"
};

function getModalTabKey(ov) {
    if (!ov || !ov.id) return null;
    return MODAL_TO_WS_TAB[ov.id] || null;
}

function initWorkspaceLayout(shadow) {
    const panel = state.ui?.panel;
    const ws = shadow.getElementById("unifiedWorkspace");
    if (!panel || !ws) return null;

    const anchors = new Map();
    const saveAndMove = (el, targetParent) => {
        if (!el || !targetParent) return;
        if (!anchors.has(el)) {
            const marker = document.createComment("sf-ws-anchor");
            if (el.parentNode) el.parentNode.insertBefore(marker, el);
            anchors.set(el, marker);
        }
        targetParent.appendChild(el);
    };

    const restoreAll = () => {
        // Restore in reverse insertion order so nested nodes return cleanly to their exact slots.
        const entries = Array.from(anchors.entries()).reverse();
        for (const [el, marker] of entries) {
            if (marker.parentNode) {
                marker.parentNode.insertBefore(el, marker);
                marker.remove();
            }
        }
        anchors.clear();
    };

    const getEl = (sel) => shadow.querySelector(sel);
    const getPage = (tab) => ws.querySelector(`.ws-page[data-wspage="${tab}"]`);

    const wrapCard = (page, id, title) => {
        let card = page.querySelector(`#${id}`);
        if (!card) {
            card = document.createElement("div");
            card.id = id;
            card.className = "vis-card ws-card";
            if (title) {
                const hdr = document.createElement("div");
                hdr.className = "vis-card-title";
                hdr.innerHTML = `<span>${title}</span>`;
                card.appendChild(hdr);
            }
            page.appendChild(card);
        }
        return card;
    };

    const mountIntoWorkspace = () => {
        const topBar = ws.querySelector("#wsTopBar");
        if (topBar) {
            saveAndMove(getEl("#heroGrid"), topBar);
            saveAndMove(getEl("#pzTempSolDisplay"), topBar);
            saveAndMove(getEl("#sessionMiniBar"), topBar);
            saveAndMove(getEl("#gradeBanner"), topBar);
        }

        const pEngine = getPage("engine");
        if (pEngine) {
            saveAndMove(getEl(".col-engine > .sect"), pEngine);
            saveAndMove(getEl("#panelInner > .btn-stack"), pEngine);
        }

        const pAuto = getPage("automation");
        if (pAuto) {
            saveAndMove(getEl("#sectPuzzleControls"), pAuto);
            saveAndMove(getEl("#sectGameFeatures"), pAuto);
        }

        const pModels = getPage("models");
        if (pModels) saveAndMove(getEl("#localModal > .modal-body"), pModels);

        const pOpenings = getPage("openings");
        if (pOpenings) saveAndMove(getEl("#openingsModal > .modal-body"), pOpenings);

        const pVisuals = getPage("visuals");
        if (pVisuals) saveAndMove(getEl("#modal > .modal-body"), pVisuals);

        const pStudio = getPage("studio");
        if (pStudio) saveAndMove(getEl("#studioModal > .modal-body"), pStudio);

        const pStyle = getPage("style");
        if (pStyle) {
            saveAndMove(getEl("#sectSharedVisuals"), wrapCard(pStyle, "wsStylePrivacyCard", "Privacy & Hide UI"));
            saveAndMove(getEl("#advUiModal > .modal-body"), wrapCard(pStyle, "wsStyleAdvCard", "Advanced UI Style"));
            saveAndMove(getEl("#hideItemsModal > .modal-body"), wrapCard(pStyle, "wsStyleHideCard", "Hide UI & Panel Elements"));
        }

        const pAudio = getPage("audio");
        if (pAudio) {
            saveAndMove(getEl("#sectSharedAudio"), wrapCard(pAudio, "wsAudioTtsCard", "Move Audio (TTS)"));
            saveAndMove(getEl("#musicModal > .modal-body"), wrapCard(pAudio, "wsAudioMusicCard", "Background Music"));
        }

        const pHistory = getPage("history");
        if (pHistory) saveAndMove(getEl("#historyModal > .modal-body"), pHistory);

        const pReport = getPage("report");
        if (pReport) {
            const rCard = wrapCard(pReport, "wsReportCard", "Report");
            saveAndMove(getEl("#gradeBreakdown"), rCard);
        }

        const pLang = getPage("language");
        if (pLang) saveAndMove(getEl("#langModal > .modal-body"), pLang);
    };

    const runTabSideEffects = (tab) => {
        if (tab === "models") {
            updateLocalSettingsUI({ forceInspect: true });
        } else if (tab === "openings") {
            if (typeof OpeningRepertoire?.syncUi === "function") OpeningRepertoire.syncUi();
        } else if (tab === "studio") {
            if (typeof state._syncStudioInputs === "function") state._syncStudioInputs();
        } else if (tab === "style") {
            if (typeof state._syncAdvControls === "function") state._syncAdvControls();
            if (typeof state._renderStreamerHideTargets === "function") state._renderStreamerHideTargets();
            if (typeof state._renderHideItemsList === "function") state._renderHideItemsList();
        } else if (tab === "history") {
            if (typeof GameHistory?.loadAll === "function") GameHistory.loadAll(() => GameHistory.renderHistoryList());
        } else if (tab === "language") {
            renderLangList();
        } else if (tab === "report") {
            state._lastTallySig = "";
        }
    };

    const setWorkspaceTab = (tab, opts = {}) => {
        const safeTab = WS_PAGE_META[tab] ? tab : "engine";
        state.activeWsTab = safeTab;
        ws.dataset.wstab = safeTab;
        ws.querySelectorAll(".ws-nav-btn[data-wstab]").forEach((btn) => {
            btn.classList.toggle("active", btn.dataset.wstab === safeTab);
        });
        ws.querySelectorAll(".ws-page[data-wspage]").forEach((pg) => {
            const active = pg.dataset.wspage === safeTab;
            pg.classList.toggle("active", active);
            pg.style.display = active ? "flex" : "none";
        });
        const titleEl = shadow.getElementById("wsActiveTitle");
        if (titleEl) titleEl.textContent = WS_PAGE_META[safeTab] || "Engine";
        const activePage = getPage(safeTab);
        if (opts.animate !== false && activePage) triggerTransientAnim(activePage, "sf-tab-enter", 240);
        runTabSideEffects(safeTab);
        if (typeof state._updateUiAfterTab === "function") state._updateUiAfterTab();
        else if (safeTab === "report") {
            try { require("./update-ui.js").updateUI(); } catch (_) {}
        }
    };

    const syncDesignButtons = (design) => {
        const isNew = design === "new";
        shadow.querySelectorAll("#segUiDesign .seg-btn").forEach((b) => {
            b.classList.toggle("active", b.dataset.uidesign === (isNew ? "new" : "old"));
        });
    };

    const applyUiDesign = (rawDesign, opts = {}) => {
        const design = rawDesign === "new" ? "new" : "old";
        const prev = panel.dataset.design || "old";
        saveSetting("uiDesign", design);
        panel.dataset.design = design;
        syncDesignButtons(design);

        if (design === "new") {
            if (prev !== "new") {
                Object.keys(MODAL_TO_WS_TAB).forEach((id) => hideModalOvImmediate(shadow.getElementById(id)));
                mountIntoWorkspace();
            }
            ws.style.display = "flex";
            const startTab = opts.openTab || (state.activeWsTab && WS_PAGE_META[state.activeWsTab] ? state.activeWsTab : "engine");
            setWorkspaceTab(startTab, { animate: false });
        } else {
            if (prev === "new") {
                restoreAll();
            }
            ws.style.display = "none";
            if (opts.openTab === "visuals") {
                const mv = shadow.getElementById("modalOv");
                if (mv) mv.style.display = "flex";
            }
        }

        if (!panel.classList.contains("minified") && !state._panelResizeActive) {
            if (typeof state._restorePanelDimensions === "function") state._restorePanelDimensions();
            else applyMenuPosition();
        } else {
            applyMenuPosition();
        }
    };

    ws.querySelectorAll(".ws-nav-btn[data-wstab]").forEach((btn) => {
        btn.onclick = () => setWorkspaceTab(btn.dataset.wstab);
    });

    const segDesign = shadow.getElementById("segUiDesign");
    if (segDesign) {
        segDesign.querySelectorAll(".seg-btn").forEach((btn) => {
            btn.onclick = () => {
                const next = btn.dataset.uidesign === "new" ? "new" : "old";
                const fromModal = shadow.getElementById("modalOv")?.style?.display === "flex";
                applyUiDesign(next, { openTab: fromModal && next === "new" ? "visuals" : undefined });
            };
        });
    }

    const btnQuickOld = shadow.getElementById("btnQuickOldUi");
    if (btnQuickOld) {
        btnQuickOld.onclick = (e) => {
            e.stopPropagation();
            applyUiDesign("old");
        };
    }

    state._applyUiDesign = applyUiDesign;
    state._setWorkspaceTab = setWorkspaceTab;
    state._getModalWsTab = getModalTabKey;

    if (settings.uiDesign === "new") {
        applyUiDesign("new", { openTab: state.activeWsTab || "engine" });
    } else {
        panel.dataset.design = "old";
        syncDesignButtons("old");
    }

    return { applyUiDesign, setWorkspaceTab, getModalTabKey };
}

Object.assign(exports, {
    WS_PAGE_META,
    MODAL_TO_WS_TAB,
    getModalTabKey,
    initWorkspaceLayout
});