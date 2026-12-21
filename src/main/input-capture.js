const { state, settings } = require("../core/state.js");
const { isPuzzlePage, isSupportedScriptPage, getActiveDepth, isAutoMoveOn, isSimMouseOn, isSilentOn, getMoveKeybind, getActiveGame } = require("../core/config.js");
const { saveSetting } = require("../core/storage.js");
const { getRawBoardFEN, sanitizeFEN } = require("../chess/board-fen.js");
const { isStreamerHideOverlays } = require("../features/cosmetics-streamer.js");
const { GameHistory } = require("../features/game-history.js");
const { isActiveGameInProgress, isLiveGameActive } = require("../visuals/visual-manager.js");
const { SimCursor } = require("../visuals/sim-cursor.js");
const { GhostBoard } = require("../visuals/ghost-board.js");
const { analyze, isUserTurn } = require("../analysis/dispatch.js");
const { playMove } = require("../automation/move-executor.js");
const { triggerStartupAnimation, closeModalOv, hideModalOvImmediate, applyMenuPosition } = require("../ui/theme.js");
const { updateUI } = require("../ui/update-ui.js");

// --- GLOBAL KEYBIND & PANEL INPUT CAPTURE ---
function isTypingInScriptPanel(e) {
    const path = typeof e.composedPath === "function" ? e.composedPath() : [];
    for (const n of path) {
        if (n && state._shadowMount && n === state._shadowMount) return true;
    }
    const shadowEl = state.shadow?.activeElement;
    if (shadowEl && (shadowEl.tagName === "INPUT" || shadowEl.tagName === "TEXTAREA" || shadowEl.tagName === "SELECT")) return true;
    if (e.target && state._shadowMount && e.target === state._shadowMount) return true;
    return false;
}

function isScriptShortcutKey(e) {
    const keyName = e.key === " " ? "Space" : e.key;
    const low = String(keyName || "").toLowerCase();
    if (!low) return false;
    if (settings.uiKeybind && settings.uiKeybind !== "None" && low === settings.uiKeybind.toLowerCase()) return "ui";
    const mk = getMoveKeybind();
    if (!isAutoMoveOn() && mk && mk !== "None" && low === mk.toLowerCase()) return "move";
    return false;
}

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
                if (state.ui.hideItemsModalOv?.style.display === "flex") { closeModalOv(state.ui.hideItemsModalOv); e.stopImmediatePropagation(); return; }

                if (state.ui.studioModalOv?.style.display === "flex") { closeModalOv(state.ui.studioModalOv); e.stopImmediatePropagation(); return; }
                if (state.ui.advUiModalOv?.style.display === "flex") { closeModalOv(state.ui.advUiModalOv); e.stopImmediatePropagation(); return; }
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
            if (state.ui.hideItemsModalOv?.style.display === "flex") { closeModalOv(state.ui.hideItemsModalOv); return; }
            if (state.ui.studioModalOv?.style.display === "flex") { closeModalOv(state.ui.studioModalOv); return; }
            if (state.ui.advUiModalOv?.style.display === "flex") { closeModalOv(state.ui.advUiModalOv); return; }
            if (state.ui.gradeVariantsModalOv?.style.display === "flex") { closeModalOv(state.ui.gradeVariantsModalOv); return; }
            if (state.ui.langModalOv?.style.display === "flex") { closeModalOv(state.ui.langModalOv); return; }
            if (state.ui.musicModalOv?.style.display === "flex") { closeModalOv(state.ui.musicModalOv); return; }
            if (state.ui.modalOv?.style.display === "flex") { closeModalOv(state.ui.modalOv); return; }
            if (state.ui.localModalOv?.style.display === "flex") { closeModalOv(state.ui.localModalOv); return; }
            if (state.gradeBreakdownOpen) { state.gradeBreakdownOpen = false; updateUI(); return; }
        }
        if (e.target?.tagName === "INPUT" || e.target?.tagName === "TEXTAREA" || e.target?.isContentEditable) return;

        let kind = isScriptShortcutKey(e);
        if (!kind && (!settings.uiKeybind || settings.uiKeybind === "None" || !state.uiVisible) && e.altKey && (e.key === "h" || e.key === "H" || e.code === "KeyH")) kind = "ui";
        if (kind === "ui") {
            if (!isSupportedScriptPage()) return;
            e.preventDefault();
            e.stopPropagation();
            if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
            state.uiVisible = !state.uiVisible;
            saveSetting("uiHidden", !state.uiVisible);
            if (state.ui?.panel) state.ui.panel.classList.toggle("ui-hidden", !state.uiVisible);
            if (!state.uiVisible) {
                hideModalOvImmediate(state.ui?.modalOv);
                hideModalOvImmediate(state.ui?.localModalOv);
                hideModalOvImmediate(state.ui?.advUiModalOv);
                hideModalOvImmediate(state.ui?.gradeVariantsModalOv);
                hideModalOvImmediate(state.ui?.langModalOv);
                hideModalOvImmediate(state.ui?.musicModalOv);
                hideModalOvImmediate(state.ui?.historyModalOv);
                hideModalOvImmediate(state.ui?.studioModalOv);
                hideModalOvImmediate(state.ui?.hideItemsModalOv);
                hideModalOvImmediate(state.ui?.openingsModalOv);
                if (state.ui?.replayModalOv && state.ui.replayModalOv.style.display === "flex" && typeof GameHistory !== "undefined") GameHistory.closeReplay(true);

                if (state.ui?.tallyPanel) state.ui.tallyPanel.style.display = "none";

                if (state.ui?.discordToast) {
                    state.ui.discordToast.classList.remove("visible");
                    state.ui.discordToast.style.display = "none";
                }
            } else {
                applyMenuPosition();
                updateUI();
                triggerStartupAnimation();
            }
            if (typeof state._refreshOverlayVis === "function") state._refreshOverlayVis();
            return;
        }
        if (kind === "move") {
            e.preventDefault();
            e.stopPropagation();
            if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
            const game = getActiveGame();
            if (!game || !isUserTurn(game)) return;
            const currentRaw = getRawBoardFEN();
            const cleanNow = currentRaw ? sanitizeFEN(currentRaw) : "";
            const fenMatches = Boolean(cleanNow && state.lastSanitizedBoardFEN && cleanNow === state.lastSanitizedBoardFEN);

            if (state.currentBestMove && fenMatches && !state.isThinking) {
                state.pendingManualMove = false;
                playMove(state.currentBestMove, true);
            } else if (state.isThinking && fenMatches) {
                state.pendingManualMove = true;
                updateUI();
            } else if (cleanNow) {
                state.isThinking = false;
                analyze(getActiveDepth());
                state.pendingManualMove = true;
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
            if (e.target?.tagName === "INPUT" || e.target?.tagName === "TEXTAREA" || e.target?.isContentEditable) return;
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
        if (state._panelResizeActive) {
            if (ev.type === "pointermove" && typeof state._activePanelResizeMove === "function") {
                state._activePanelResizeMove(ev);
            } else if (ev.type === "pointerup" && typeof state._activePanelResizeEnd === "function") {
                state._activePanelResizeEnd(ev);
            } else if (ev.type === "pointercancel" && typeof state._activePanelResizeCancel === "function") {
                state._activePanelResizeCancel(ev);
            }
            if (ev.cancelable && ev.type !== "touchmove") ev.preventDefault();
            ev.stopImmediatePropagation();
            return;
        }
        if (state._uiDragging) {
            if (ev.type === "mousemove" || ev.type === "touchmove") {
                if (typeof state._activeDragMove === "function") state._activeDragMove(ev);
            } else if (ev.type === "mouseup" || ev.type === "touchend" || ev.type === "touchcancel") {
                if (typeof state._activeDragEnd === "function") state._activeDragEnd(ev);
            }
            if (ev.cancelable && ev.type !== "touchmove") ev.preventDefault();
            ev.stopImmediatePropagation();
            return;
        }
        if (state._shadowMount && typeof ev.composedPath === "function" && ev.composedPath().includes(state._shadowMount)) return;


        const tp = ev.type;
        const isDown = (tp === "pointerdown" || tp === "mousedown" || tp === "touchstart");
        const isUp = (tp === "pointerup" || tp === "mouseup" || tp === "touchend" || tp === "touchcancel");
        const isClick = (tp === "click" || tp === "dblclick" || tp === "auxclick" || tp === "contextmenu");

        const lockSiteDuringMove = Boolean(SimCursor.active || SimCursor.dragging || state._playMoveInFlight);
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
        if (tp === "mousemove" && settings.showGhostBoard && !isSilentOn() && !isStreamerHideOverlays() && !isPuzzlePage() && typeof GhostBoard !== "undefined") {
            GhostBoard.checkHover(ev.clientX, ev.clientY);
        }
        ev.stopImmediatePropagation();
    };
    _blockRealMouseDuringGame._sfOwn = true;
    ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "dblclick", "auxclick", "contextmenu", "pointermove", "mousemove", "mouseover", "mouseout", "mouseenter", "mouseleave", "touchstart", "touchmove", "touchend", "touchcancel"].forEach((evT) => {
        window.addEventListener(evT, _blockRealMouseDuringGame, { capture: true, passive: false });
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
    isTypingInScriptPanel,
    isScriptShortcutKey,
    installInputCapture
});
