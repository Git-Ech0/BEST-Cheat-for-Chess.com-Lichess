const { state, settings } = require("../core/state.js");
const { getSiteKey, lsGet, gmSave, saveSetting } = require("../core/storage.js");
const { OpeningRepertoire } = require("../chess/openings-repertoire.js");
const { triggerTransientAnim, hideModalOvImmediate, applyMenuPosition, updateLocalSettingsUI } = require("./theme.js");

const WS_DEFAULT_SIDEBAR_W = 152;
const WS_MIN_SIDEBAR_W = 110;
const WS_MAX_SIDEBAR_W = 280;

const WS_PAGE_META = {
    engine:   "Engine",
    play:     "Play",
    grading:  "Grading",
    models:   "Models",
    openings: "Openings",
    visuals:  "Visuals",
    studio:   "Studio",
    style:    "Style"
};

const MODAL_TO_WS_TAB = {
    localModalOv:     "models",
    openingsModalOv:  "openings",
    modalOv:          "visuals",
    studioModalOv:    "studio",
    advUiModalOv:     "style",
    hideItemsModalOv: "style"
};

function getModalTabKey(ov) {
    if (!ov || !ov.id) return null;
    return MODAL_TO_WS_TAB[ov.id] || null;
}

function initWorkspaceLayout(shadow) {
    const panel = state.ui?.panel;
    const ws = shadow.getElementById("unifiedWorkspace");
    if (!panel || !ws) return null;

    const sidebar = shadow.getElementById("wsSidebar");
    const resizer = shadow.getElementById("wsSidebarResizer");
    const anchors = new Map();
    let isMounted = false;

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
        const entries = Array.from(anchors.entries()).reverse();
        for (const [el, marker] of entries) {
            if (marker.parentNode) {
                marker.parentNode.insertBefore(el, marker);
                marker.remove();
            }
        }
        anchors.clear();
        isMounted = false;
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

    const applySidebarWidth = (px, persist = false) => {
        if (!sidebar) return;
        const w = Math.round(Math.max(WS_MIN_SIDEBAR_W, Math.min(WS_MAX_SIDEBAR_W, Number(px) || WS_DEFAULT_SIDEBAR_W)));
        sidebar.style.width = `${w}px`;
        if (persist) gmSave(`bot_${getSiteKey()}_wsSidebarW`, w);
    };

    const restoreSidebarWidth = () => {
        const sKey = getSiteKey();
        let saved;
        try { saved = GM_getValue(`bot_${sKey}_wsSidebarW`); } catch (_) {}
        if (saved === undefined || saved === null || saved === "") saved = lsGet(`bot_${sKey}_wsSidebarW`, WS_DEFAULT_SIDEBAR_W);
        applySidebarWidth(saved, false);
    };

    const mountIntoWorkspace = () => {
        if (isMounted) return;
        const topBar = ws.querySelector("#wsTopBar");
        if (topBar) {
            saveAndMove(getEl("#heroGrid"), topBar);
            saveAndMove(getEl("#pzTempSolDisplay"), topBar);
            saveAndMove(getEl("#sessionMiniBar"), topBar);
            saveAndMove(getEl("#gradeBanner"), topBar);
            saveAndMove(getEl("#explainerBar"), topBar);
        }

        const pEngine = getPage("engine");
        if (pEngine) {
            saveAndMove(getEl(".col-engine > .sect"), pEngine);
            saveAndMove(getEl("#sectPuzzleControls"), pEngine);
            saveAndMove(getEl("#sectVariantControls"), pEngine);
            saveAndMove(getEl("#panelInner > .btn-stack"), pEngine);
        }

        const pPlay = getPage("play");
        if (pPlay) {
            saveAndMove(getEl("#sectGameFeatures"), pPlay);
        }

        const pGrading = getPage("grading");
        if (pGrading) {
            const gCard = wrapCard(pGrading, "wsGradingCard", "Move Grading");
            saveAndMove(getEl("#rowGrade"), gCard);
            saveAndMove(getEl("#rowGradeOpts"), gCard);
            const rCard = wrapCard(pGrading, "wsReportCard", "Report");
            saveAndMove(getEl("#gradeBreakdown"), rCard);
        }

        const pModels = getPage("models");
        if (pModels) saveAndMove(getEl("#localModal > .modal-body"), pModels);

        const pOpenings = getPage("openings");
        if (pOpenings) saveAndMove(getEl("#openingsModal > .modal-body"), pOpenings);

        const pVisuals = getPage("visuals");
        if (pVisuals) saveAndMove(getEl("#modal > .modal-body"), pVisuals);

        const pStudio = getPage("studio");
        if (pStudio) {
            saveAndMove(getEl("#studioModal > .modal-body"), pStudio);
            saveAndMove(getEl("#sectSharedAudio"), wrapCard(pStudio, "wsStudioTtsCard", "Move Audio (TTS)"));
        }

        const pStyle = getPage("style");
        if (pStyle) {
            saveAndMove(getEl("#sectSharedVisuals"), wrapCard(pStyle, "wsStylePrivacyCard", "Privacy & Hide UI"));
            saveAndMove(getEl("#advUiModal > .modal-body"), wrapCard(pStyle, "wsStyleAdvCard", "Advanced UI Style"));
            saveAndMove(getEl("#hideItemsModal > .modal-body"), wrapCard(pStyle, "wsStyleHideCard", "Hide UI & Panel Elements"));
        }

        isMounted = true;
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
        } else if (tab === "grading") {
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
        if (safeTab === "grading") {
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
        saveSetting("uiDesign", design);
        panel.dataset.design = design;
        syncDesignButtons(design);

        if (design === "new") {
            Object.keys(MODAL_TO_WS_TAB).forEach((id) => hideModalOvImmediate(shadow.getElementById(id)));
            mountIntoWorkspace();
            restoreSidebarWidth();
            ws.style.display = "flex";
            const startTab = opts.openTab || (state.activeWsTab && WS_PAGE_META[state.activeWsTab] ? state.activeWsTab : "engine");
            setWorkspaceTab(startTab, { animate: false });
        } else {
            if (isMounted) restoreAll();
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

    if (resizer && sidebar) {
        let dragStart = null;
        let lastW = WS_DEFAULT_SIDEBAR_W;
        const onMove = (ev) => {
            if (!dragStart || ev._sfSim || ev.isTrusted === false) return;
            const dx = ev.clientX - dragStart.x;
            lastW = Math.round(Math.max(WS_MIN_SIDEBAR_W, Math.min(WS_MAX_SIDEBAR_W, dragStart.w + dx)));
            applySidebarWidth(lastW, false);
        };
        const onUp = (ev) => {
            if (!dragStart || (ev && (ev._sfSim || ev.isTrusted === false))) return;
            dragStart = null;
            state._wsSidebarResizing = false;
            state._activeWsResizeMove = null;
            state._activeWsResizeEnd = null;
            resizer.classList.remove("dragging");
            window.removeEventListener("pointermove", onMove, true);
            window.removeEventListener("pointerup", onUp, true);
            window.removeEventListener("pointercancel", onUp, true);
            applySidebarWidth(lastW, true);
        };
        const onDown = (ev) => {
            if (ev._sfSim || ev.isTrusted === false || (ev.pointerType === "mouse" && ev.button !== 0)) return;
            ev.preventDefault();
            ev.stopPropagation();
            const rectW = sidebar.getBoundingClientRect().width || WS_DEFAULT_SIDEBAR_W;
            dragStart = { x: ev.clientX, w: rectW };
            lastW = Math.round(rectW);
            state._wsSidebarResizing = true;
            state._activeWsResizeMove = onMove;
            state._activeWsResizeEnd = onUp;
            resizer.classList.add("dragging");
            try { resizer.setPointerCapture?.(ev.pointerId); } catch (_) {}
            window.addEventListener("pointermove", onMove, true);
            window.addEventListener("pointerup", onUp, true);
            window.addEventListener("pointercancel", onUp, true);
        };
        onDown._sfOwn = true;
        onMove._sfOwn = true;
        onUp._sfOwn = true;
        resizer.addEventListener("pointerdown", onDown);
        resizer.addEventListener("dblclick", () => applySidebarWidth(WS_DEFAULT_SIDEBAR_W, true));
        resizer.addEventListener("keydown", (ev) => {
            if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
            ev.preventDefault();
            const step = ev.shiftKey ? 24 : 10;
            const cur = sidebar.getBoundingClientRect().width || WS_DEFAULT_SIDEBAR_W;
            applySidebarWidth(cur + (ev.key === "ArrowRight" ? step : -step), true);
        });
    }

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