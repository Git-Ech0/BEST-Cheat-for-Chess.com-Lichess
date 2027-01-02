const { state, settings } = require("../core/state.js");
const { isMobileDevice, isPuzzlePage, isSupportedScriptPage, getActiveDepth, isAutoMoveOn, isSimMouseOn, isSilentOn, getMoveKeybind, getActiveGame, isFairyVariantContext } = require("../core/config.js");
const { saveSetting } = require("../core/storage.js");
const { getRawBoardFEN, sanitizeFEN } = require("../chess/board-fen.js");
const { isUiTargetHidden, isOverlayHidden } = require("../features/cosmetics-streamer.js");
const { GameHistory } = require("../features/game-history.js");
const { PieceMods, BoardMods, MouseMods } = require("../features/studio-mods.js");
const { isActiveGameInProgress, isLiveGameActive } = require("../visuals/visual-manager.js");
const { SimCursor } = require("../visuals/sim-cursor.js");
const { GhostBoard } = require("../visuals/ghost-board.js");
const { analyze, isUserTurn } = require("../analysis/dispatch.js");
const { playMove } = require("../automation/move-executor.js");
const { triggerStartupAnimation, closeModalOv, hideModalOvImmediate, applyMenuPosition } = require("../ui/theme.js");
const { updateUI } = require("../ui/update-ui.js");

// --- GLOBAL KEYBIND & PANEL INPUT CAPTURE ---
const NON_TEXT_INPUT_TYPES = new Set(["checkbox", "radio", "range", "button", "color", "submit", "reset", "file"]);

function isTextEditableEl(el) {
    if (!el || !el.tagName) return false;
    const tag = el.tagName.toUpperCase();
    if (tag === "TEXTAREA" || tag === "SELECT") return true;
    if (tag === "INPUT") return !NON_TEXT_INPUT_TYPES.has(String(el.type || "text").toLowerCase());
    return Boolean(el.isContentEditable);
}

function isTypingInScriptPanel() {
    return isTextEditableEl(state.shadow?.activeElement);
}

function matchesKeybindSpec(e, spec) {
    if (!spec || spec === "None") return false;
    const parts = String(spec).split("+").map((p) => p.trim()).filter(Boolean);
    if (!parts.length) return false;
    let wantCtrl = false, wantAlt = false, wantShift = false, wantMeta = false;
    const keyTokens = [];
    for (const p of parts) {
        const low = p.toLowerCase();
        if (low === "ctrl" || low === "control") wantCtrl = true;
        else if (low === "alt" || low === "option") wantAlt = true;
        else if (low === "shift") wantShift = true;
        else if (low === "meta" || low === "cmd" || low === "command") wantMeta = true;
        else keyTokens.push(low);
    }
    const main = keyTokens[keyTokens.length - 1] || "";
    if (!main) return false;
    if (Boolean(e.ctrlKey) !== wantCtrl) return false;
    if (Boolean(e.altKey) !== wantAlt) return false;
    if (Boolean(e.shiftKey) !== wantShift) return false;
    if (Boolean(e.metaKey) !== wantMeta) return false;
    const eKey = (e.key === " " ? "space" : String(e.key || "")).toLowerCase();
    if (eKey === main) return true;
    const eCode = String(e.code || "").toLowerCase();
    if (main.length === 1 && /^[a-z]$/.test(main) && eCode === `key${main}`) return true;
    if (main.length === 1 && /^[0-9]$/.test(main) && eCode === `digit${main}`) return true;
    if (main === "space" && eCode === "space") return true;
    if (eCode && eCode === main) return true;
    return false;
}

function isScriptShortcutKey(e) {
    const uiKey = (!settings.uiKeybind || String(settings.uiKeybind).trim() === "") ? "Alt+H" : settings.uiKeybind;
    if (uiKey !== "None" && matchesKeybindSpec(e, uiKey)) return "ui";
    const amk = settings.autoMoveKeybind;
    if (!isPuzzlePage() && !isFairyVariantContext(getActiveGame()) && amk && amk !== "None" && matchesKeybindSpec(e, amk)) return "autoMove";
    const mk = getMoveKeybind();
    if (!isAutoMoveOn() && mk && mk !== "None" && matchesKeybindSpec(e, mk)) return "move";
    return false;
}

let _unhideFlashTimer = 0;
function isMobileUnhideEligible() {
    try {
        if (isMobileDevice()) return true;
        if (window.matchMedia?.("(pointer: coarse)")?.matches) return true;
        if (Number(window.innerWidth) > 0 && window.innerWidth <= 900) return true;
    } catch (_) {}
    return false;
}

function flashMobileUnhideSpot(mode = "armed") {
    const el = state.ui?.mobileUnhideSpot;
    if (!el || !isMobileUnhideEligible()) return;
    if (_unhideFlashTimer) { clearTimeout(_unhideFlashTimer); _unhideFlashTimer = 0; }
    el.classList.remove("is-flash", "is-preview");
    if (mode === "preview") {
        el.classList.add("is-preview");
    } else {
        el.classList.add("is-armed");
    }
    void el.offsetWidth;
    el.classList.add("is-flash");
    _unhideFlashTimer = setTimeout(() => {
        _unhideFlashTimer = 0;
        el.classList.remove("is-flash");
        if (mode === "preview" && state.uiVisible) el.classList.remove("is-preview");
    }, 3550);
}
state._flashMobileUnhideSpot = flashMobileUnhideSpot;

function syncMobileUnhideSpot({ flashIfHidden = false } = {}) {
    const el = state.ui?.mobileUnhideSpot;
    if (!el) return;
    const needSpot = Boolean(!state.uiVisible && isUiTargetHidden("panel") && isMobileUnhideEligible());
    if (needSpot) {
        const wasArmed = el.classList.contains("is-armed");
        el.classList.remove("is-preview");
        el.classList.add("is-armed");
        if (flashIfHidden || !wasArmed) flashMobileUnhideSpot("armed");
    } else {
        el.classList.remove("is-armed");
        if (!el.classList.contains("is-preview")) {
            el.classList.remove("is-flash");
            if (_unhideFlashTimer) { clearTimeout(_unhideFlashTimer); _unhideFlashTimer = 0; }
        }
    }
}
state._syncMobileUnhideSpot = syncMobileUnhideSpot;

function applyUiVisibility() {
    const prevPanelHidden = Boolean(state.ui?.panel?.classList?.contains("ui-hidden"));
    const nextPanelHidden = isUiTargetHidden("panel");
    if (state.ui?.panel) {
        state.ui.panel.classList.toggle("ui-hidden", nextPanelHidden);
    }
    syncMobileUnhideSpot({ flashIfHidden: !prevPanelHidden && nextPanelHidden });
    if (isUiTargetHidden("modals")) {
        hideModalOvImmediate(state.ui?.modalOv);
        hideModalOvImmediate(state.ui?.localModalOv);
        hideModalOvImmediate(state.ui?.advUiModalOv);
        hideModalOvImmediate(state.ui?.gradeVariantsModalOv);
        hideModalOvImmediate(state.ui?.blunderGuardModalOv);
        hideModalOvImmediate(state.ui?.checkmateTypeModalOv);
        hideModalOvImmediate(state.ui?.langModalOv);
        hideModalOvImmediate(state.ui?.musicModalOv);
        hideModalOvImmediate(state.ui?.historyModalOv);
        hideModalOvImmediate(state.ui?.studioModalOv);
        hideModalOvImmediate(state.ui?.hideItemsModalOv);
        hideModalOvImmediate(state.ui?.hideUiConfirmModalOv);
        hideModalOvImmediate(state.ui?.configSectionsModalOv);
        hideModalOvImmediate(state.ui?.configPreviewModalOv);
        hideModalOvImmediate(state.ui?.openingsModalOv);
        if (state.ui?.replayModalOv && state.ui.replayModalOv.style.display === "flex" && typeof GameHistory !== "undefined") GameHistory.closeReplay(true);
        if (state.ui?.discordToast) {
            state.ui.discordToast.classList.remove("visible");
            state.ui.discordToast.style.display = "none";
        }
    }
    if (isUiTargetHidden("tally") && state.ui?.tallyPanel) {
        state.ui.tallyPanel.style.display = "none";
    }
    if (state.uiVisible) {
        applyMenuPosition();
        updateUI();
        triggerStartupAnimation();
    }
    if (state.ui?.chkHideMainUi) state.ui.chkHideMainUi.checked = !state.uiVisible;
    PieceMods.apply();
    BoardMods.apply();
    MouseMods.applyStyle();
    if (typeof state._refreshOverlayVis === "function") state._refreshOverlayVis();
}
state._applyUiVisibility = applyUiVisibility;

let _inputCaptureInstalled = false;
function installInputCapture() {
    if (_inputCaptureInstalled) return;
    _inputCaptureInstalled = true;
    window.addEventListener("keydown", (e) => {
        if (state._capturingKeybind) return;
        if (state.ui?.replayModalOv?.style.display === "flex" && !state.ui.replayModalOv.classList.contains("sf-closing") && typeof GameHistory !== "undefined") {
            const shAct = state.shadow?.activeElement;
            const inTextInp = (shAct && ((shAct.tagName === "INPUT" && shAct.type !== "range") || shAct.tagName === "TEXTAREA" || shAct.tagName === "SELECT"));
            if (!inTextInp && GameHistory.handleReplayKey(e)) return;
        }
        if (isTypingInScriptPanel(e)) {
            if (e.key === "Escape") {
                if (state.ui.replayModalOv?.style.display === "flex") { GameHistory.closeReplay(); e.stopImmediatePropagation(); return; }
                if (state.ui.historyModalOv?.style.display === "flex") { closeModalOv(state.ui.historyModalOv); e.stopImmediatePropagation(); return; }
                if (state.ui.openingsModalOv?.style.display === "flex") { closeModalOv(state.ui.openingsModalOv); e.stopImmediatePropagation(); return; }
                if (state.ui.configSectionsModalOv?.style.display === "flex") { closeModalOv(state.ui.configSectionsModalOv); e.stopImmediatePropagation(); return; }
                if (state.ui.configPreviewModalOv?.style.display === "flex") { closeModalOv(state.ui.configPreviewModalOv); e.stopImmediatePropagation(); return; }
                if (state.ui.hideUiConfirmModalOv?.style.display === "flex") { closeModalOv(state.ui.hideUiConfirmModalOv); e.stopImmediatePropagation(); return; }
                if (state.ui.hideItemsModalOv?.style.display === "flex") { closeModalOv(state.ui.hideItemsModalOv); e.stopImmediatePropagation(); return; }

                if (state.ui.studioModalOv?.style.display === "flex") { closeModalOv(state.ui.studioModalOv); e.stopImmediatePropagation(); return; }
                if (state.ui.advUiModalOv?.style.display === "flex") { closeModalOv(state.ui.advUiModalOv); e.stopImmediatePropagation(); return; }
                if (state.ui.checkmateTypeModalOv?.style.display === "flex") { closeModalOv(state.ui.checkmateTypeModalOv); e.stopImmediatePropagation(); return; }
                if (state.ui.blunderGuardModalOv?.style.display === "flex") { closeModalOv(state.ui.blunderGuardModalOv); e.stopImmediatePropagation(); return; }
                if (state.ui.gradeVariantsModalOv?.style.display === "flex") { closeModalOv(state.ui.gradeVariantsModalOv); e.stopImmediatePropagation(); return; }
                if (state.ui.langModalOv?.style.display === "flex") { closeModalOv(state.ui.langModalOv); e.stopImmediatePropagation(); return; }
                if (state.ui.musicModalOv?.style.display === "flex") { closeModalOv(state.ui.musicModalOv); e.stopImmediatePropagation(); return; }

                if (state.ui.modalOv?.style.display === "flex") { closeModalOv(state.ui.modalOv); e.stopImmediatePropagation(); return; }
                if (state.ui.localModalOv?.style.display === "flex") { closeModalOv(state.ui.localModalOv); e.stopImmediatePropagation(); return; }
            }
            // Forcefully stop site shortcuts (e.g. f, space, arrow keys, numbers) while typing inside our shadow panel
            e.stopPropagation();
            if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
            return;
        }
        if (e.key === "Escape") {
            if (state.ui.replayModalOv?.style.display === "flex") { GameHistory.closeReplay(); return; }
            if (state.ui.historyModalOv?.style.display === "flex") { closeModalOv(state.ui.historyModalOv); return; }
            if (state.ui.openingsModalOv?.style.display === "flex") { closeModalOv(state.ui.openingsModalOv); return; }
            if (state.ui.configSectionsModalOv?.style.display === "flex") { closeModalOv(state.ui.configSectionsModalOv); return; }
            if (state.ui.configPreviewModalOv?.style.display === "flex") { closeModalOv(state.ui.configPreviewModalOv); return; }
            if (state.ui.hideUiConfirmModalOv?.style.display === "flex") { closeModalOv(state.ui.hideUiConfirmModalOv); return; }
            if (state.ui.hideItemsModalOv?.style.display === "flex") { closeModalOv(state.ui.hideItemsModalOv); return; }
            if (state.ui.studioModalOv?.style.display === "flex") { closeModalOv(state.ui.studioModalOv); return; }
            if (state.ui.advUiModalOv?.style.display === "flex") { closeModalOv(state.ui.advUiModalOv); return; }
            if (state.ui.checkmateTypeModalOv?.style.display === "flex") { closeModalOv(state.ui.checkmateTypeModalOv); return; }
            if (state.ui.blunderGuardModalOv?.style.display === "flex") { closeModalOv(state.ui.blunderGuardModalOv); return; }
            if (state.ui.gradeVariantsModalOv?.style.display === "flex") { closeModalOv(state.ui.gradeVariantsModalOv); return; }
            if (state.ui.langModalOv?.style.display === "flex") { closeModalOv(state.ui.langModalOv); return; }
            if (state.ui.musicModalOv?.style.display === "flex") { closeModalOv(state.ui.musicModalOv); return; }
            if (state.ui.modalOv?.style.display === "flex") { closeModalOv(state.ui.modalOv); return; }
            if (state.ui.localModalOv?.style.display === "flex") { closeModalOv(state.ui.localModalOv); return; }
            if (state.gradeBreakdownOpen) { state.gradeBreakdownOpen = false; updateUI(); return; }
        }
        let kind = isScriptShortcutKey(e);
        if (!kind && e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.key === "h" || e.key === "H" || e.code === "KeyH")) kind = "ui";
        if (isTextEditableEl(e.target) && !(kind === "ui" && (e.altKey || e.ctrlKey || e.metaKey))) return;

        if (kind === "ui") {
            if (e.repeat || !isSupportedScriptPage()) return;
            e.preventDefault();
            e.stopPropagation();
            if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
            state.uiVisible = !state.uiVisible;
            saveSetting("uiHidden", !state.uiVisible);
            applyUiVisibility();
            return;
        }
        if (kind === "autoMove") {
            if (e.repeat || !isSupportedScriptPage()) return;
            e.preventDefault();
            e.stopPropagation();
            if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
            if (typeof state._setAutoMoveEnabled === "function") {
                state._setAutoMoveEnabled(!settings.autoMove);
            } else {
                saveSetting("autoMove", !settings.autoMove);
                if (state.ui?.chkMove) state.ui.chkMove.checked = Boolean(settings.autoMove);
                updateUI();
            }
            return;
        }
        if (kind === "move") {
            if (e.repeat) return;
            e.preventDefault();
            e.stopPropagation();
            if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
            const game = getActiveGame();
            if (!game || !isUserTurn(game)) return;
            const currentRaw = getRawBoardFEN();
            const cleanNow = currentRaw ? sanitizeFEN(currentRaw) : "";
            const curBoard = cleanNow ? cleanNow.split(" ")[0] : "";
            const sentBoard = state.lastSentFEN ? state.lastSentFEN.split(" ")[0] : "";
            const fenMatches = Boolean(curBoard && sentBoard && curBoard === sentBoard);

            if (state.currentBestMove && fenMatches && !state.isThinking) {
                state.pendingManualMove = false;
                playMove(state.currentBestMove, true);
            } else if (state.isThinking && fenMatches) {
                state.pendingManualMove = true;
                updateUI();
            } else if (cleanNow) {
                state.isThinking = false;
                state.pendingManualMove = true;
                analyze(getActiveDepth(), null, true);
                updateUI();
            }
        }
    }, true);

    ["keypress", "keyup"].forEach(evType => {
        window.addEventListener(evType, (e) => {
            if (state._capturingKeybind) {
                e.preventDefault();
                e.stopPropagation();
                if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
                return;
            }
            if (isTypingInScriptPanel(e)) {
                e.stopPropagation();
                if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
                return;
            }
            if (isTextEditableEl(e.target)) return;
            if (isScriptShortcutKey(e)) {
                e.preventDefault();
                e.stopPropagation();
                if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
            }
        }, true);
    });

    const _isSiteInteractiveTarget = (ev) => {
        const path = typeof ev.composedPath === "function" ? ev.composedPath() : (ev.target ? [ev.target] : []);
        for (const n of path) {
            if (!n || n.nodeType !== 1) continue;
            const tag = n.tagName;
            if (tag === "CG-BOARD" || tag === "CHESS-BOARD" || tag === "WC-CHESS-BOARD") return false;
        }
        const sel = 'button, a, input, textarea, select, option, label, summary, details, [role="button"], [role="link"], [role="menuitem"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"], [role="slider"], [role="option"], [role="textbox"], [role="dialog"], [contenteditable="true"], .rcontrols, .mchat, .round__side, .round__app__table, #top, nav, .site-buttons, .rm6, rm6, kwdb, .clocks, .rclock, .user-link, .dropdown, .dialogue, #modal-wrap, .board-layout-controls, .board-layout-sidebar, #board-layout-sidebar, #sb, .chat-room-component, .move-list-component, wc-simple-move-list, .live-game-buttons-component, .game-controls-controller-component, .nav-menu-area, .modal-container-component, .board-modal-component, .board-modal-container-container, [class*="game-over-modal"], [class*="cc-modal-component"], [class*="cc-button-component"], [class*="cc-close-button-component"]';
        for (const n of path) {
            if (!n || n.nodeType !== 1) continue;
            if (typeof n.matches === "function" && n.matches(sel)) return true;
        }
        return false;
    };

    const _blockRealMouseDuringGame = (ev) => {
        if (!ev.isTrusted || ev._sfSim) return;
        if (state._shadowMount && ev.target === state._shadowMount) return;
        if (!isSimMouseOn() || !isLiveGameActive()) return;
        if (state._wsSidebarResizing) {
            if (ev.type === "pointermove" && typeof state._activeWsResizeMove === "function") {
                state._activeWsResizeMove(ev);
            } else if ((ev.type === "pointerup" || ev.type === "pointercancel") && typeof state._activeWsResizeEnd === "function") {
                state._activeWsResizeEnd(ev);
            }
            if (ev.cancelable) ev.preventDefault();
            ev.stopImmediatePropagation();
            return;
        }
        if (state._panelResizeActive) {
            if ((ev.type === "pointermove" || ev.type === "mousemove") && typeof state._activePanelResizeMove === "function") {
                state._activePanelResizeMove(ev);
            } else if ((ev.type === "pointerup" || ev.type === "mouseup") && typeof state._activePanelResizeEnd === "function") {
                state._activePanelResizeEnd(ev);
            } else if (ev.type === "pointercancel" && typeof state._activePanelResizeCancel === "function") {
                state._activePanelResizeCancel(ev);
            }
            if (ev.cancelable) ev.preventDefault();
            ev.stopImmediatePropagation();
            return;
        }
        if (state._uiDragging) {
            if (ev.type === "mousemove" || ev.type === "touchmove") {
                if (typeof state._activeDragMove === "function") state._activeDragMove(ev);
            } else if (ev.type === "mouseup" || ev.type === "touchend" || ev.type === "touchcancel") {
                if (typeof state._activeDragEnd === "function") state._activeDragEnd(ev);
            }
            if (ev.cancelable) ev.preventDefault();
            ev.stopImmediatePropagation();
            return;
        }
        if (state._shadowMount && typeof ev.composedPath === "function" && ev.composedPath().includes(state._shadowMount)) return;


        const tp = ev.type;
        const isDown = (tp === "pointerdown" || tp === "mousedown" || tp === "touchstart");
        const isUp = (tp === "pointerup" || tp === "mouseup" || tp === "touchend" || tp === "touchcancel");
        const isClick = (tp === "click" || tp === "dblclick" || tp === "auxclick" || tp === "contextmenu");

        const lockSiteDuringMove = Boolean(SimCursor.active || SimCursor.dragging || SimCursor._activeMark || SimCursor._attempt || state._premoveState || state._playMoveInFlight);
        if (isDown) {
            if (!lockSiteDuringMove && _isSiteInteractiveTarget(ev)) {
                state._siteMouseDown = true;
                return;
            }
            state._siteMouseDown = false;
            if (ev.cancelable) ev.preventDefault();
            ev.stopImmediatePropagation();
            return;
        }
        if (isUp) {
            if (!lockSiteDuringMove && (state._siteMouseDown || _isSiteInteractiveTarget(ev))) {
                setTimeout(() => { state._siteMouseDown = false; }, 0);
                return;
            }
            if (ev.cancelable) ev.preventDefault();
            ev.stopImmediatePropagation();
            return;
        }
        if (isClick) {
            if (!lockSiteDuringMove && (state._siteMouseDown || _isSiteInteractiveTarget(ev))) return;
            if (ev.cancelable) ev.preventDefault();
            ev.stopImmediatePropagation();
            return;
        }
        if (state._siteMouseDown) return;
        if (tp === "mousemove" && settings.showGhostBoard && !isSilentOn() && !isOverlayHidden("ghost") && !isPuzzlePage() && typeof GhostBoard !== "undefined") {
            GhostBoard.checkHover(ev.clientX, ev.clientY);
        }
        ev.stopImmediatePropagation();
    };
    _blockRealMouseDuringGame._sfOwn = true;
    ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "dblclick", "auxclick", "contextmenu", "pointermove", "mousemove", "touchstart", "touchmove", "touchend", "touchcancel"].forEach((evT) => {
        window.addEventListener(evT, _blockRealMouseDuringGame, { capture: true, passive: false });
    });
    ["mouseover", "mouseout", "mouseenter", "mouseleave"].forEach((evT) => {
        window.addEventListener(evT, _blockRealMouseDuringGame, { capture: true, passive: true });
    });
    window.addEventListener("blur", () => { state._siteMouseDown = false; }, true);

    const _onWinRealMouseMove = (ev) => {
        if (ev.isTrusted && !ev._sfSim) {
            state._lastMouse = { x: ev.clientX, y: ev.clientY, at: performance.now() };
            if ((isLiveGameActive() || isActiveGameInProgress()) && isSimMouseOn()) {
                if (!state._simMouse && !state._uiDragging && !SimCursor.active) {
                    state._simMouse = { x: ev.clientX, y: ev.clientY, at: performance.now() };
                }
                return;
            }
            const onScriptUi = Boolean(state._shadowMount && (ev.target === state._shadowMount || (typeof ev.composedPath === "function" && ev.composedPath().includes(state._shadowMount))));
            if (!onScriptUi && !state._uiDragging && !SimCursor.active) {
                state._simMouse = { x: ev.clientX, y: ev.clientY, at: performance.now() };
                if (isSimMouseOn()) SimCursor.move(ev.clientX, ev.clientY, false);
            }
        }
    };
    _onWinRealMouseMove._sfOwn = true;
    window.addEventListener("mousemove", _onWinRealMouseMove, true);



}

Object.assign(exports, {
    isTextEditableEl,
    isTypingInScriptPanel,
    matchesKeybindSpec,
    isScriptShortcutKey,
    isMobileUnhideEligible,
    flashMobileUnhideSpot,
    syncMobileUnhideSpot,
    applyUiVisibility,
    installInputCapture
});
