// ============================================================================
// BEST Cheat for Chess.com & Lichess v19.5.5 — 11-ui.js
// Shadow DOM Stylesheet, Templates, Theme Manager, Modal Binders & UI Sync
// Generated from src/ by scripts/build.mjs (unminified, readable source).
// ============================================================================
(function () {
    "use strict";

    const __BC = (typeof globalThis !== "undefined" ? globalThis : window).__BEST_CHESS_MODULES__;
    if (!__BC) throw new Error("[BestChess] Module registry not initialized (load 01-core.js first).");

    // --- module: ui/styles.css ---
    __BC.define("ui/styles.css", function (module) {
        module.exports = `:host { all: initial; }
* {
    box-sizing: border-box;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    text-rendering: optimizeLegibility;
}

/* Sleek Custom Scrollbars */
@supports not selector(::-webkit-scrollbar) {
    * {
        scrollbar-width: thin;
        scrollbar-color: rgba(255, 255, 255, 0.22) rgba(0, 0, 0, 0.2);
    }
}
::-webkit-scrollbar {
    width: 6px;
    height: 6px;
}
::-webkit-scrollbar-track {
    background: rgba(0, 0, 0, 0.18);
    border-radius: 4px;
}
::-webkit-scrollbar-thumb {
    background: rgba(255, 255, 255, 0.18);
    border-radius: 4px;
    border: 1px solid rgba(255, 255, 255, 0.05);
}
::-webkit-scrollbar-thumb:hover {
    background: rgba(255, 255, 255, 0.32);
}
::-webkit-scrollbar-thumb:active {
    background: var(--bot-primary, #388bfd);
}
::-webkit-scrollbar-corner {
    background: transparent;
}

#enginePanel, #modal, #localModal, #gradeVariantsModal, #blunderGuardModal, #checkmateTypeModal, #musicModal, #historyModal, #replayModal, #studioModal, #hideItemsModal, #hideUiConfirmModal, #configSectionsModal, #openingsModal, #configPreviewModal, #discordToast {


    --bot-bg: {{THEME_BG}};
    --bot-b: {{THEME_BORDER}};
    --bot-p: {{THEME_PRIMARY}};
    --bot-t: {{THEME_TEXT}};
    --bot-primary: {{THEME_PRIMARY}};
}

#enginePanel {
    position: fixed;
    width: {{SAVED_W}};
    height: {{SAVED_H}};
    min-width: min({{MIN_W}}px, calc(100vw - 16px));
    max-width: calc(100vw - 16px);
    min-height: min(300px, calc(100vh - 16px));
    min-height: min(300px, calc(100dvh - 16px));
    max-height: calc(100vh - 16px);
    max-height: calc(100dvh - 16px);
    background: var(--bot-bg);
    border: 1px solid var(--bot-b);
    color: var(--bot-t);
    z-index: 9999;
    font-size: 13px;
    line-height: 1.4;
    box-shadow: 0 20px 48px -8px rgba(0,0,0,0.75), 0 0 0 1px rgba(255,255,255,0.06) inset;
    display: flex;
    flex-direction: column;
    resize: none;
    overflow: hidden;
    opacity: {{MENU_OPACITY}};
    border-radius: 14px;
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);
    contain: layout style;
    pointer-events: auto;
}
#enginePanel.sf-resizing,
#enginePanel.sf-resizing * {
    user-select: none !important;
    transition: none !important;
    animation: none !important;
}
#enginePanel.sf-resizing #panelContent {
    pointer-events: none;
}
.sf-panel-resize-layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 25;
}
#enginePanel.minified .sf-panel-resize-layer,
#enginePanel.minified .sf-panel-resize-handle {
    display: none !important;
    pointer-events: none !important;
}
.sf-panel-resize-handle {
    position: absolute;
    padding: 0;
    margin: 0;
    min-height: 0 !important;
    min-width: 0 !important;
    height: auto;
    border: none;
    border-radius: 0;
    background: transparent !important;
    box-shadow: none;
    box-sizing: border-box;
    pointer-events: auto;
    touch-action: none;
    transition: none !important;
    transform: none !important;
    opacity: 0;
    z-index: 26;
}
.sf-panel-resize-handle:hover,
.sf-panel-resize-handle:focus-visible {
    opacity: 1;
    background: rgba(var(--adv-accent-rgb, 88, 166, 255), 0.35) !important;
    outline: 2px solid var(--adv-accent, #58a6ff);
    outline-offset: -2px;
}
.sf-panel-resize-handle[data-resize="n"]  { top: 0; left: 10px; right: 10px; height: 7px; cursor: ns-resize; }
.sf-panel-resize-handle[data-resize="s"]  { bottom: 0; left: 10px; right: 10px; height: 7px; cursor: ns-resize; }
.sf-panel-resize-handle[data-resize="e"]  { right: 0; top: 10px; bottom: 10px; width: 8px; cursor: ew-resize; }
.sf-panel-resize-handle[data-resize="w"]  { left: 0; top: 10px; bottom: 10px; width: 8px; cursor: ew-resize; }


#enginePanel.ui-hidden {
    display: none !important;
}
#enginePanel[data-compact="true"]:not(.minified),
#enginePanel[data-ui="advanced"][data-compact="true"]:not(.minified) {
    --bot-row-h: 20px;
    --bot-gap: 3px;
    --bot-pad: 5px 7px;
    min-height: 0;
    font-size: 11.5px;
    line-height: 1.25;
}
#enginePanel[data-compact="true"]:not(.minified) #panelHeader { min-height: 28px; padding: 4px 8px; }
#enginePanel[data-compact="true"]:not(.minified) #panelHeader .icon-hdr-btn { height: 20px; min-width: 22px; font-size: 10px; padding: 0 6px !important; }
#enginePanel[data-compact="true"]:not(.minified) #panelContent { padding: 5px 7px; }
#enginePanel[data-compact="true"]:not(.minified) #panelInner { gap: 4px; }
#enginePanel[data-compact="true"]:not(.minified) #heroGrid,
#enginePanel[data-compact="true"]:not(.minified) #panelGrid,
#enginePanel[data-compact="true"]:not(.minified) .btn-stack { gap: 4px; }
#enginePanel[data-compact="true"]:not(.minified) .hero-card { height: 38px; min-height: 38px; max-height: 38px; padding: 2px 8px; }
#enginePanel[data-compact="true"]:not(.minified) .hero-card div[style*="font-size:20px"] { font-size: 15px !important; height: 18px !important; min-height: 18px !important; line-height: 18px !important; }
#enginePanel[data-compact="true"]:not(.minified) #sessionMiniBar { height: 20px !important; min-height: 20px !important; font-size: 10px !important; padding: 0 7px !important; }
#enginePanel[data-compact="true"]:not(.minified) #gradeBanner { height: 26px !important; min-height: 26px !important; max-height: 26px !important; padding: 0 8px !important; font-size: 10.5px !important; }
#enginePanel[data-compact="true"]:not(.minified) .exp-head { min-height: 22px; padding: 2px 7px; font-size: 10px; }
#enginePanel[data-compact="true"]:not(.minified) .exp-body { padding: 3px 7px 5px 7px; gap: 2px; }
#enginePanel[data-compact="true"]:not(.minified) .exp-bullet { font-size: 10px; }
#enginePanel[data-compact="true"]:not(.minified) .sect { padding-top: 4px; }
#enginePanel[data-compact="true"]:not(.minified) .mod-divider { padding-top: 4px; margin-top: 1px; gap: 3px; }
#enginePanel[data-compact="true"]:not(.minified) .sect-title { font-size: 9.5px; margin-bottom: 0; }
#enginePanel[data-compact="true"]:not(.minified) .sub-panel-card,
#enginePanel[data-compact="true"]:not(.minified) #rowAutoSkillOpts,
#enginePanel[data-compact="true"]:not(.minified) #rowSkillReduction,
#enginePanel[data-compact="true"]:not(.minified) #rowFocusCustom,
#enginePanel[data-compact="true"]:not(.minified) #rowMoveAudioOpts,
#enginePanel[data-compact="true"]:not(.minified) #rowStreamerOpts { padding: 4px 6px !important; gap: 3px !important; }
#enginePanel[data-compact="true"]:not(.minified) .human-sub-wrap { gap: 3px !important; }
#enginePanel[data-compact="true"]:not(.minified) .sub-card-nested { padding: 2px 0 1px 6px; gap: 2px; }
#enginePanel[data-compact="true"]:not(.minified) .row,
#enginePanel[data-compact="true"]:not(.minified) .switch-row { min-height: 20px !important; font-size: 11px; gap: 5px; }
#enginePanel[data-compact="true"]:not(.minified) .row label { font-size: 11px; }
#enginePanel[data-compact="true"]:not(.minified) .seg-control { padding: 1px; }
#enginePanel[data-compact="true"]:not(.minified) .seg-btn { padding: 2px 0; font-size: 10.5px; min-height: 0; }
#enginePanel[data-compact="true"]:not(.minified) .switch-pill { width: 26px; height: 14px; }
#enginePanel[data-compact="true"]:not(.minified) .switch-pill::after { width: 10px; height: 10px; }
#enginePanel[data-compact="true"]:not(.minified) .switch-row input:checked + .switch-pill::after { transform: translateX(12px); }
#enginePanel[data-compact="true"]:not(.minified) input,
#enginePanel[data-compact="true"]:not(.minified) select { height: 20px; font-size: 10.5px; padding: 1px 5px; }
#enginePanel[data-compact="true"]:not(.minified) input[type=range] { height: 12px; }
#enginePanel[data-compact="true"]:not(.minified) button { height: 22px; font-size: 10.5px; }
#enginePanel[data-compact="true"]:not(.minified) .btn-stack > button { height: 25px; font-size: 11px; }
#enginePanel[data-compact="true"]:not(.minified) #delayDisplay,
#enginePanel[data-compact="true"]:not(.minified) #clockDisplay,
#enginePanel[data-compact="true"]:not(.minified) #pzPaceDisplay { height: 13px; line-height: 13px; font-size: 9.5px; }
#enginePanel[data-ui="advanced"][data-density="ultra"]:not(.minified) {
    --bot-row-h: 18px;
    --bot-gap: 2px;
    --bot-pad: 4px 6px;
    min-height: 0;
}
#enginePanel[data-ui="advanced"][data-density="ultra"]:not(.minified) #panelHeader { min-height: 26px; padding: 3px 7px; }
#enginePanel[data-ui="advanced"][data-density="ultra"]:not(.minified) #panelInner { gap: 3px; }
#enginePanel[data-ui="advanced"][data-density="ultra"]:not(.minified) .hero-card { height: 34px; min-height: 34px; max-height: 34px; padding: 2px 7px; }
#enginePanel[data-ui="advanced"][data-density="ultra"]:not(.minified) .hero-card div[style*="font-size:20px"] { font-size: 14px !important; height: 16px !important; min-height: 16px !important; line-height: 16px !important; }
#enginePanel[data-ui="advanced"][data-density="ultra"]:not(.minified) .sect { padding-top: 3px; }
#enginePanel[data-ui="advanced"][data-density="ultra"]:not(.minified) .mod-divider { padding-top: 3px; margin-top: 1px; gap: 2px; }
#enginePanel[data-ui="advanced"][data-density="ultra"]:not(.minified) .sect-title { font-size: 9px; margin-bottom: 0; }
#enginePanel[data-ui="advanced"][data-density="ultra"]:not(.minified) .sub-panel-card,
#enginePanel[data-ui="advanced"][data-density="ultra"]:not(.minified) #rowAutoSkillOpts,
#enginePanel[data-ui="advanced"][data-density="ultra"]:not(.minified) #rowSkillReduction,
#enginePanel[data-ui="advanced"][data-density="ultra"]:not(.minified) #rowFocusCustom,
#enginePanel[data-ui="advanced"][data-density="ultra"]:not(.minified) #rowMoveAudioOpts,
#enginePanel[data-ui="advanced"][data-density="ultra"]:not(.minified) #rowStreamerOpts { padding: 3px 5px !important; gap: 2px !important; }
#enginePanel[data-ui="advanced"][data-density="ultra"]:not(.minified) .human-sub-wrap { gap: 2px !important; }
#enginePanel[data-ui="advanced"][data-density="ultra"]:not(.minified) .sub-card-nested { padding: 2px 0 1px 5px; gap: 2px; }
#enginePanel[data-ui="advanced"][data-density="ultra"]:not(.minified) .row,
#enginePanel[data-ui="advanced"][data-density="ultra"]:not(.minified) .switch-row { min-height: 18px !important; }
#enginePanel[data-ui="advanced"][data-density="ultra"]:not(.minified) .seg-btn { padding: 1px 0; }
#enginePanel[data-ui="advanced"][data-density="ultra"]:not(.minified) input,
#enginePanel[data-ui="advanced"][data-density="ultra"]:not(.minified) select { height: 18px; padding: 0 4px; }
#enginePanel[data-ui="advanced"][data-density="ultra"]:not(.minified) input[type=range] { height: 11px; }
#enginePanel[data-ui="advanced"][data-density="ultra"]:not(.minified) .btn-stack > button { height: 24px; }
#enginePanel.minified {
    /* A compact panel has its own fixed, viewport-safe geometry. Explicit
       dimensions prevent fixed-position intrinsic sizing from collapsing it. */
    container-type: normal !important;
    width: min(320px, calc(100vw - 16px)) !important;
    min-width: min(260px, calc(100vw - 16px)) !important;
    max-width: calc(100vw - 16px) !important;
    height: 42px !important;
    min-height: 42px !important;
    max-height: 42px !important;
    resize: none !important;
    overflow: hidden !important;
    background: var(--bot-bg) !important;
    border: 1px solid var(--bot-b) !important;
    color: var(--bot-t) !important;
    border-radius: 999px !important;
    padding: 0 8px 0 6px !important;
    flex-direction: row !important;
    align-items: center !important;
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255, 255, 255, 0.06) inset !important;
    backdrop-filter: blur(20px) saturate(180%);
    -webkit-backdrop-filter: blur(20px) saturate(180%);
    cursor: grab;
    touch-action: none;
}
#enginePanel.minified:active { cursor: grabbing; }
#enginePanel.minified #panelHeader,
#enginePanel.minified #panelContent {
    display: none !important;
}
#miniHud {
    display: none;
    align-items: center;
    gap: 7px;
    height: 100%;
    white-space: nowrap;
    user-select: none;
    font-size: 11.5px;
}
#enginePanel.minified #miniHud {
    display: flex !important;
    width: 100%;
    min-width: 0;
    min-height: 0;
    flex: 1 1 auto;
    overflow: hidden;
    gap: 6px;
}
#enginePanel.minified #miniHud > :not(#hudAdv) {
    flex: 0 0 auto;
}
#enginePanel.minified #hudAdv {
    flex: 1 1 auto;
    min-width: 0;
    max-width: none;
}
#hudIcon {
    width: 20px;
    height: 20px;
    color: var(--bot-primary);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    filter: drop-shadow(0 0 4px rgba(46, 160, 67, 0.45));
}
#hudIcon svg { width: 16px; height: 16px; display: block; }
.hud-sep {
    width: 1px;
    height: 14px;
    background: var(--bot-b);
    flex-shrink: 0;
}
.hud-adv {
    font-weight: 600;
    max-width: 115px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.hud-move {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-weight: 800;
    font-size: 12.5px;
    color: var(--bot-primary);
    letter-spacing: 0.02em;
}
.hud-time {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-variant-numeric: tabular-nums;
    font-size: 11px;
    color: var(--bot-accent-blue, #58a6ff);
    min-width: 32px;
    text-align: right;
}
.hud-grade {
    display: none;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    color: #fff;
    font-size: 9.5px;
    font-weight: 900;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
}
#hudChevron {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.08);
    color: var(--bot-t);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 9px;
    cursor: pointer;
    flex-shrink: 0;
}
#hudChevron:hover {
    background: rgba(255, 255, 255, 0.18);
}

#panelHeader {
    background: linear-gradient(180deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.01) 100%);
    border-bottom: 1px solid var(--bot-b);
    color: var(--bot-t);
    padding: 7px 10px 6px 10px;
    font-weight: 600;
    font-size: 12.5px;
    letter-spacing: 0.03em;
    display: flex;
    flex-wrap: nowrap;
    justify-content: space-between;
    align-items: center;
    gap: 6px;
    cursor: move;
    min-height: 38px;
    height: auto;
    flex-shrink: 0;
    overflow: hidden;
    user-select: none;
    touch-action: none;
}
#panelHeader .header-left {
    display: flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
    min-width: 0;
}
.ver-badge {
    font-size: 10px;
    font-weight: 700;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    color: var(--bot-t-sec);
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid var(--bot-b);
    border-radius: 5px;
    padding: 1px 5px;
    line-height: 1.3;
    flex-shrink: 0;
    white-space: nowrap;
    user-select: text;
}
#panelHeader .header-right {
    display: flex;
    flex-wrap: nowrap;
    justify-content: flex-end;
    align-items: center;
    gap: 3px;
    flex: 0 1 auto;
    min-width: 0;
}
#enginePanel[data-narrow="true"] #panelHeader {
    padding: 7px 9px 6px 9px;
    gap: 4px;
}
#enginePanel[data-narrow="true"] .ver-badge {
    font-size: 9.5px;
    padding: 1px 4px;
}
#enginePanel[data-narrow="true"] #panelHeader .icon-hdr-btn {
    padding: 0 5px !important;
    font-size: 10px;
    height: 22px;
    min-width: 22px;
}
.engine-live-dot {
    width: 8px; height: 8px; border-radius: 50%;
    background: var(--bot-p);
    box-shadow: 0 0 8px var(--bot-p);
}
#minBtn {
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 22px; height: 22px;
    background: rgba(255,255,255,0.08);
    border-radius: 6px;
    font-size: 12px;
    font-weight: 700;
    color: var(--bot-t);
    letter-spacing: 0;
    line-height: 1;
    user-select: none;
    transition: background 0.15s, color 0.15s;
    border: none;
    outline: none;
    padding: 0;
}
#minBtn:hover { background: rgba(255,255,255,0.18); }

#panelContent {
    padding: 8px 8px 8px 10px;
    margin-right: 6px;
    display: block;
    overflow-y: auto;
    overflow-x: hidden;
    overflow-anchor: none !important;
    scrollbar-gutter: stable;
    flex: 1 1 auto;
    min-height: 0;
    -webkit-overflow-scrolling: touch;
    overscroll-behavior: contain;
}
#panelContent * {
    overflow-anchor: none !important;
}
#panelInner {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
}
#enginePanel[data-mobile="true"] .desktop-only-ctrl,
#enginePanel[data-mobile="true"] #rowSimulateMouse .sub-fold-btn,
#modal[data-mobile="true"] .desktop-only-ctrl,
#hideItemsModal[data-mobile="true"] .desktop-only-ctrl {
    display: none !important;
}
#delayDisplay, #pzPaceDisplay {
    height: 16px;
    line-height: 16px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    flex-shrink: 0;
}
.explainer-bar {
    display: flex;
    flex-direction: column;
    border-radius: 8px;
    background: var(--bot-card-bg, rgba(255,255,255,0.04));
    border: 1px solid var(--bot-card-b, rgba(255,255,255,0.09));
    overflow: hidden;
    flex-shrink: 0;
    min-width: 0;
}
.explainer-bar[data-tone="tactic"] { border-color: rgba(56,189,248,0.38); }
.explainer-bar[data-tone="good"] { border-color: rgba(63,185,80,0.38); }
.explainer-bar[data-tone="warn"] { border-color: rgba(234,179,8,0.42); }
.explainer-bar[data-tone="bad"] { border-color: rgba(248,81,73,0.45); }
.exp-head {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 28px;
    padding: 4px 8px;
    cursor: pointer;
    user-select: none;
    min-width: 0;
}
.exp-head:hover { background: rgba(255,255,255,0.04); }
.exp-icon {
    width: 17px;
    height: 17px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    font-weight: 800;
    flex-shrink: 0;
    background: rgba(88,166,255,0.18);
    color: #58a6ff;
}
.explainer-bar[data-tone="tactic"] .exp-icon { background: rgba(56,189,248,0.2); color: #38bdf8; }
.explainer-bar[data-tone="good"] .exp-icon { background: rgba(63,185,80,0.2); color: #3fb950; }
.explainer-bar[data-tone="warn"] .exp-icon { background: rgba(234,179,8,0.22); color: #eab308; }
.explainer-bar[data-tone="bad"] .exp-icon { background: rgba(248,81,73,0.22); color: #f85149; }
.exp-headline {
    flex: 1 1 auto;
    min-width: 0;
    font-size: 11px;
    font-weight: 600;
    color: var(--bot-t);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.explainer-bar[data-open="true"] .exp-headline {
    white-space: normal;
    line-height: 1.25;
}
.exp-eval {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 10px;
    font-weight: 700;
    color: var(--bot-t-sec);
    background: rgba(255,255,255,0.06);
    border: 1px solid var(--bot-b);
    border-radius: 4px;
    padding: 1px 4px;
    white-space: nowrap;
    flex-shrink: 0;
}
.exp-mode-pills {
    display: inline-flex;
    gap: 2px;
    padding: 1px;
    border-radius: 5px;
    background: rgba(0,0,0,0.22);
    border: 1px solid var(--bot-b);
    flex-shrink: 0;
}
.exp-pill {
    height: 18px;
    min-height: 0;
    padding: 0 6px;
    font-size: 9.5px;
    font-weight: 700;
    border-radius: 4px;
    background: transparent;
    color: var(--bot-t-sec);
    border: none;
    line-height: 1;
}
.exp-pill.active {
    background: rgba(88,166,255,0.24);
    color: #fff;
}
.exp-caret {
    font-size: 10px;
    color: var(--bot-t-sec);
    flex-shrink: 0;
    transition: transform 0.15s ease;
}
.explainer-bar[data-open="true"] .exp-caret { transform: rotate(180deg); }
.exp-body {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding: 5px 8px 6px 8px;
    border-top: 1px solid var(--bot-b);
    background: rgba(0,0,0,0.12);
}
.exp-bullet {
    display: grid;
    grid-template-columns: 58px minmax(0, 1fr);
    align-items: baseline;
    gap: 6px;
    font-size: 10.5px;
    line-height: 1.32;
}
.exp-b-lbl {
    font-size: 9px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--bot-t-sec);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.exp-b-txt {
    color: var(--bot-t);
    min-width: 0;
    overflow-wrap: anywhere;
}
.exp-bullet[data-kind="tactic"] .exp-b-lbl { color: #38bdf8; }
.exp-bullet[data-kind="threat"] .exp-b-lbl { color: #a78bfa; }
.exp-bullet[data-kind="bad"] .exp-b-lbl { color: #f85149; }
.exp-bullet[data-kind="good"] .exp-b-lbl { color: #3fb950; }
.exp-bullet[data-kind="pos"] .exp-b-lbl { color: #c084fc; }
.exp-bullet[data-kind="line"] .exp-b-txt {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    color: #58a6ff;
    font-size: 10px;
}

.hero-card {
    background: linear-gradient(180deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.01) 100%);
    border: 1px solid rgba(255,255,255,0.08);
    border-radius: 10px;
    padding: 4px 10px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    height: 50px;
    min-height: 50px;
    max-height: 50px;
    overflow: hidden;
    flex-shrink: 0;
    min-width: 0;
    box-sizing: border-box;
}
#moveResult, #statusBox {
    width: 100%;
    min-width: 0;
    overflow: hidden;
}
.score-pill {
    display: inline-flex; align-items: center; justify-content: center;
    padding: 1px 7px; border-radius: 6px;
    background: rgba(46, 160, 67, 0.15); border: 1px solid rgba(46, 160, 67, 0.3);
    color: var(--bot-primary); font-size: 12.5px; font-weight: 800;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-variant-numeric: tabular-nums;
    flex-shrink: 0;
}

.seg-control {
    display: flex;
    align-items: stretch;
    background: var(--bot-seg-bg, rgba(0,0,0,0.3));
    border: 1px solid var(--bot-b);
    border-radius: 8px;
    padding: 2px;
    gap: 2px;
    min-width: 0;
    max-width: 100%;
    overflow: hidden;
}
.seg-btn {
    flex: 1 1 0;
    min-width: 0;
    height: auto;
    min-height: 24px;
    background: transparent;
    border: 1px solid transparent;
    color: var(--bot-t-sec, #8b949e);
    font-size: 11px;
    font-weight: 600;
    line-height: 1.2;
    padding: 4px 7px;
    border-radius: 6px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    transition: all 0.15s ease;
}
.seg-btn:hover:not(.active) {
    color: var(--bot-t);
    background: rgba(255,255,255,0.05);
    filter: none;
}
.seg-btn.active {
    background: var(--bot-seg-active, rgba(255,255,255,0.12));
    color: var(--bot-seg-active-t, #fff);
    border-color: rgba(255,255,255,0.08);
    box-shadow: 0 1px 3px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.08);
}

.sect {
    border-top: 1px solid var(--bot-b);
    padding-top: 6px;
    display: flex;
    flex-direction: column;
    gap: var(--bot-gap, 5px);
}
.sect-title {
    color: var(--bot-t-sec);
    font-size: 10.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    margin-bottom: 1px;
}
.sect-title-row {
    display: flex;
    flex-direction: row;
    flex-wrap: nowrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
}
.var-active-badge {
    font-size: 9.5px;
    font-weight: 700;
    letter-spacing: 0.03em;
    padding: 1px 6px;
    border-radius: 999px;
    white-space: nowrap;
    flex-shrink: 0;
    max-width: 148px;
    overflow: hidden;
    text-overflow: ellipsis;
    text-transform: none;
    border: 1px solid rgba(88, 166, 255, 0.35);
    background: rgba(88, 166, 255, 0.14);
    color: #58a6ff;
}
.var-active-badge[data-state="ok"] {
    border-color: rgba(63, 185, 80, 0.4);
    background: rgba(63, 185, 80, 0.14);
    color: #3fb950;
}
.var-active-badge[data-state="warn"] {
    border-color: rgba(210, 153, 34, 0.45);
    background: rgba(210, 153, 34, 0.14);
    color: #d29922;
}
.var-active-badge[data-state="bad"] {
    border-color: rgba(248, 81, 73, 0.45);
    background: rgba(248, 81, 73, 0.16);
    color: #f85149;
}
.var-active-badge[data-state="idle"] {
    border-color: rgba(139, 148, 158, 0.35);
    background: rgba(139, 148, 158, 0.12);
    color: var(--bot-t-sec);
}

.row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 6px;
    min-height: var(--bot-row-h, 24px);
    min-width: 0;
}
.row label {
    font-size: 11.5px;
    color: var(--bot-t);
    opacity: 0.92;
    min-width: 0;
}

input, select, textarea {
    background: var(--bot-input-bg);
    color: var(--bot-t);
    border: 1px solid var(--bot-b);
    padding: 3px 8px;
    border-radius: 6px;
    font-size: 12px;
    height: 26px;
    transition: border-color 0.15s;
}
textarea {
    height: auto;
    min-height: 36px;
    padding: 4px 7px;
    font-size: 11px;
    line-height: 1.35;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    resize: vertical;
}
select { background-color: var(--bot-select-bg); color: var(--bot-select-t); cursor: pointer; }
select option { background-color: var(--bot-select-bg); color: var(--bot-select-t); }
input:focus, select:focus, textarea:focus { outline: none; border-color: var(--bot-p); }
input[type="number"] { width: 56px; text-align: center; }

.toggle-list {
    display: flex;
    flex-direction: column;
    gap: var(--bot-gap, 5px);
}
.switch-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 6px;
    min-height: var(--bot-row-h, 24px);
    cursor: pointer;
    user-select: none;
    font-size: 11.5px;
    position: relative;
}
.switch-row-foldable {
    gap: 5px;
    cursor: default;
}
.switch-row-lbl {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    flex: 1 1 auto;
    min-width: 0;
    min-height: inherit;
    cursor: pointer;
    user-select: none;
    position: relative;
}
.switch-row input[type="checkbox"],
.gv-card input[type="checkbox"] {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    clip-path: inset(50%);
    border: 0;
    opacity: 0;
    pointer-events: none;
}
.switch-pill {
    width: 30px; height: 16px; border-radius: 8px;
    background: var(--bot-track-bg);
    position: relative; transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
    flex-shrink: 0;
}
.switch-pill::after {
    content: ""; position: absolute; top: 2px; left: 2px;
    width: 12px; height: 12px; border-radius: 50%;
    background: #ffffff;
    transition: transform 0.2s cubic-bezier(0.4, 0, 0.2, 1);
    box-shadow: 0 1px 3px rgba(0,0,0,0.4);
}
.switch-row input:checked + .switch-pill {
    background: var(--bot-p);
}
.switch-row input:checked + .switch-pill::after {
    transform: translateX(14px);
}
.switch-lbl-wrap {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
}
.sub-fold-btn {
    width: 17px;
    height: 17px;
    min-width: 17px;
    min-height: 0;
    padding: 0;
    border: 1px solid transparent;
    border-radius: 4px;
    background: transparent;
    color: var(--bot-t-sec);
    font-size: 10px;
    line-height: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    flex-shrink: 0;
    transition: transform 0.15s ease, color 0.15s ease, background 0.15s ease;
}
.sub-fold-btn:hover {
    color: var(--bot-t);
    background: rgba(255, 255, 255, 0.08);
    filter: none;
}
.sub-fold-btn[aria-expanded="false"] {
    transform: rotate(-90deg);
}
.vis-card-title.is-collapsible,
.sect-title.is-collapsible {
    cursor: pointer;
    user-select: none;
}
.vis-card[data-collapsed="true"] > :not(.vis-card-title),
.sect[data-collapsed="true"] > :not(.sect-title) {
    display: none !important;
}
.vis-card[data-collapsed="true"] > .vis-card-title {
    border-bottom: none;
    padding-bottom: 0;
}
.sect[data-collapsed="true"] > .sect-title {
    margin-bottom: 0;
}
.sub-panel-card {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 5px 7px;
    border-radius: 7px;
    background: var(--bot-card-bg);
    border: 1px solid var(--bot-card-b);
}
.sub-card-nested {
    display: flex;
    flex-direction: column;
    gap: 3px;
    margin-left: 4px;
    padding: 3px 0 2px 8px;
    border-left: 2px solid rgba(var(--adv-accent-rgb, 88, 166, 255), 0.3);
}
.sub-card-nested.pair-row {
    flex-direction: row;
    flex-wrap: wrap;
}
.mod-divider {
    border-top: 1px solid var(--bot-b);
    padding-top: 6px;
    margin-top: 1px;
    display: flex;
    flex-direction: column;
    gap: var(--bot-gap, 5px);
}
#mobileUnhideSpot {
    position: fixed;
    top: max(10px, env(safe-area-inset-top));
    right: max(10px, env(safe-area-inset-right));
    width: 64px;
    height: 64px;
    min-width: 0;
    min-height: 0;
    padding: 4px;
    border-radius: 14px;
    border: 2px dashed rgba(88, 166, 255, 0.95);
    background: rgba(15, 19, 24, 0.72);
    box-shadow: 0 0 0 4px rgba(88, 166, 255, 0.28), 0 0 22px rgba(88, 166, 255, 0.65);
    color: #ffffff;
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.03em;
    line-height: 1.15;
    text-align: center;
    text-transform: uppercase;
    z-index: 2147483646;
    display: none;
    align-items: center;
    justify-content: center;
    cursor: default;
    opacity: 0;
    pointer-events: none;
    touch-action: manipulation;
    user-select: none;
    white-space: normal;
}
#mobileUnhideSpot.is-armed {
    display: flex;
    pointer-events: auto;
}
#mobileUnhideSpot.is-preview {
    display: flex;
    pointer-events: none;
}
#mobileUnhideSpot.is-flash {
    animation: sfUnhideBeacon 3.4s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
@keyframes sfUnhideBeacon {
    0%   { opacity: 0; transform: scale(0.86); }
    10%  { opacity: 1; transform: scale(1.06); }
    24%  { opacity: 0.92; transform: scale(1); box-shadow: 0 0 0 8px rgba(88, 166, 255, 0.32), 0 0 30px rgba(88, 166, 255, 0.78); }
    42%  { opacity: 1; transform: scale(1.05); }
    58%  { opacity: 0.90; transform: scale(1); }
    74%  { opacity: 0.98; transform: scale(1.04); }
    88%  { opacity: 0.50; transform: scale(1); }
    100% { opacity: 0; transform: scale(1); }
}

input[type=range] {
    -webkit-appearance: none;
    width: 100%;
    background: transparent;
    height: 16px;
}
input[type=range]::-webkit-slider-runnable-track {
    width: 100%; height: 4px; cursor: pointer;
    background: rgba(255,255,255,0.12); border-radius: 2px;
}
input[type=range]::-webkit-slider-thumb {
    height: 14px; width: 14px; border-radius: 50%;
    background: var(--bot-p); cursor: pointer;
    -webkit-appearance: none; margin-top: -5px;
    border: 1px solid rgba(0,0,0,0.4);
    box-shadow: 0 1px 4px rgba(0,0,0,0.4);
}
input[type=range]::-moz-range-track {
    width: 100%; height: 4px; cursor: pointer;
    background: rgba(255,255,255,0.12); border-radius: 2px; border: none;
}
input[type=range]::-moz-range-thumb {
    height: 14px; width: 14px; border-radius: 50%;
    background: var(--bot-p); cursor: pointer;
    border: 1px solid rgba(0,0,0,0.4);
    box-shadow: 0 1px 4px rgba(0,0,0,0.4);
}

button {
    background: var(--bot-p);
    border: none;
    padding: 0 12px;
    height: 30px;
    color: #ffffff;
    font-weight: 600;
    font-size: 12px;
    cursor: pointer;
    border-radius: 6px;
    transition: filter 0.15s, transform 0.1s;
    white-space: nowrap;
}
button:hover { filter: brightness(1.12); }
button:active { transform: scale(0.98); }
button:disabled { opacity: 0.45; cursor: not-allowed; filter: none; }

.btn-action-primary {
    width: 100%; height: 34px; font-size: 12.5px;
    background: linear-gradient(135deg, #2ea043 0%, #238636 100%) !important;
    color: #fff !important;
    border: 1px solid rgba(255,255,255,0.15) !important;
    box-shadow: 0 4px 14px rgba(46, 160, 67, 0.35);
}
.btn-action-secondary {
    width: 100%; height: 30px; font-size: 12px;
    background: var(--bot-btn-bg) !important;
    color: var(--bot-t) !important;
    border: 1px solid var(--bot-btn-b) !important;
}
.btn-action-secondary:hover { background: var(--bot-card-b) !important; }

.btn-stack { display: flex; flex-direction: column; gap: 6px; margin-top: 2px; }
.btn-stack > button { width: 100%; height: 34px; box-sizing: border-box; }
.icon-hdr-btn {
    padding: 0 8px; height: 24px; min-width: 26px; font-size: 11px; font-weight: 700;
    background: rgba(255,255,255,0.08); color: var(--bot-t);
    border: 1px solid rgba(255,255,255,0.12); border-radius: 5px;
    display: inline-flex; align-items: center; justify-content: center; gap: 4px;
}
.icon-hdr-btn svg { width: 14px; height: 14px; display: block; }
#enginePanel[data-layout="double"]:not([data-narrow="true"]) .col-features > #sectGameFeatures,
#enginePanel[data-layout="tabs"] .col-features > #sectGameFeatures { border-top: none !important; padding-top: 0 !important; }
#modal.modal-two-col { width: min(720px, 95vw); }
#modal.modal-two-col .modal-body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 14px;
    align-items: stretch;
}
@media (max-width: 580px) {
    #modal.modal-two-col .modal-body { grid-template-columns: minmax(0, 1fr); }
}
.modal-col { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.vis-card {
    background: var(--bot-card-bg);
    border: 1px solid var(--bot-card-b);
    border-radius: 10px;
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
    overflow: hidden;
    box-shadow: inset 0 1px 0 rgba(255,255,255,0.035);
}
.vis-card .row {
    flex-wrap: wrap;
    gap: 5px 8px;
}
.vis-card .row > label {
    min-width: 0;
    flex: 1 1 auto;
    white-space: nowrap;
}
.vis-card .row > input,
.vis-card .row > select,
.vis-card .row > .seg-control,
.vis-card .row > .slider-group {
    min-width: 0;
    max-width: 100%;
}
.vis-card .row > .seg-control {
    flex: 0 1 auto;
}
.vis-card-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    color: var(--bot-t-sec);
    font-size: 10.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    padding-bottom: 5px;
    border-bottom: 1px solid var(--bot-b);
}
.vis-lbl-dot {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
}
.vis-swatch {
    width: 15px;
    height: 15px;
    border-radius: 4px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
}
.vis-swatch svg { width: 11px; height: 11px; display: block; }
.seg-compact .seg-btn { font-size: 10.5px; min-height: 22px; padding: 3px 8px; flex: 1 0 auto; }
#advUiModal { width: min(440px, calc(100vw - 16px)); }
#musicModal { width: min(456px, calc(100vw - 16px)); }
#studioModal { width: min(540px, calc(100vw - 16px)); max-height: 90vh; max-height: 90dvh; }
#hideItemsModal { width: min(460px, calc(100vw - 16px)); max-height: 86vh; max-height: 86dvh; }
#hideUiConfirmModal { width: min(420px, calc(100vw - 16px)); }
#hideUiConfirmModalOv { z-index: 10007; background: rgba(0, 0, 0, 0.56) !important; backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px); }
#configSectionsModal { width: min(460px, calc(100vw - 16px)); max-height: 88dvh; }
#configSectionsModalOv { z-index: 10008; background: rgba(0, 0, 0, 0.58) !important; backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px); }
.cfg-sec-group {
    background: var(--bot-card-bg);
    border: 1px solid var(--bot-card-b);
    border-radius: 8px;
    padding: 5px 8px;
    display: flex;
    flex-direction: column;
    gap: 3px;
}
.cfg-sec-hdr {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 24px;
}
.cfg-sec-hdr label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex: 1;
    gap: 8px;
    font-size: 11.5px;
    font-weight: 700;
    cursor: pointer;
    user-select: none;
}
.cfg-sec-children {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-left: 20px;
    padding-left: 8px;
    border-left: 2px solid rgba(var(--adv-accent-rgb, 88, 166, 255), 0.3);
}
.cfg-sec-child {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 11px;
    color: var(--bot-t-sec);
    min-height: 22px;
    cursor: pointer;
    user-select: none;
}
.cfg-sec-child input, .cfg-sec-hdr input { width: 14px; height: 14px; margin: 0; accent-color: var(--bot-p); flex-shrink: 0; }
#configPreviewModal { width: min(1160px, calc(100vw - 24px)); height: min(860px, calc(100dvh - 24px)); max-height: calc(100dvh - 24px); }
#configPreviewModalOv { z-index: 10006; background: rgba(0,0,0,0.62) !important; backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px); }
.cpv-header { gap: 10px; padding: 10px 14px; }
.cpv-hdr-left { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; min-width: 0; }
.cpv-meta-pill { font-size: 10.5px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--bot-t-sec); padding: 2px 8px; border-radius: 999px; background: var(--bot-card-bg); border: 1px solid var(--bot-card-b); }
.cpv-toolbar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 8px 14px; border-bottom: 1px solid var(--bot-b); background: rgba(255,255,255,0.02); flex-shrink: 0; }
.cpv-ab-toggle { display: inline-flex; border: 1px solid var(--bot-b); border-radius: 7px; padding: 2px; background: var(--bot-input-bg); }
.cpv-ab-btn { height: 24px; padding: 0 10px; font-size: 11px; border-radius: 5px; background: transparent; color: var(--bot-t-sec); }
.cpv-ab-btn.active { background: rgba(255,255,255,0.14); color: var(--bot-t); }
.cpv-ab-btn.active.is-new { background: rgba(46,160,67,0.28); color: #3fb950; border: 1px solid rgba(63,185,80,0.45); }
.cpv-tb-chk { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; color: var(--bot-t); cursor: pointer; user-select: none; }
.cpv-tb-chk input { width: 13px; height: 13px; margin: 0; }
.cpv-filter-inp { flex: 1; min-width: 180px; max-width: 300px; height: 26px; font-size: 11px; }
.cpv-tabbar { display: flex; gap: 4px; padding: 7px 14px; overflow-x: auto; border-bottom: 1px solid var(--bot-b); flex-shrink: 0; }
.cpv-tab { height: 28px; padding: 0 10px; font-size: 11px; display: inline-flex; align-items: center; gap: 6px; border-radius: 7px; background: var(--bot-card-bg); color: var(--bot-t-sec); border: 1px solid var(--bot-card-b); }
.cpv-tab.has-chg { color: var(--bot-t); border-color: rgba(245,158,11,0.4); }
.cpv-tab.active { background: rgba(88,166,255,0.2); color: #fff; border-color: #58a6ff; }
.cpv-tab i { font-style: normal; font-size: 9.5px; font-weight: 800; padding: 1px 5px; border-radius: 999px; background: rgba(245,158,11,0.22); color: #fbbf24; }
.cpv-body { flex: 1 1 auto !important; overflow-y: auto; padding: 12px 14px; gap: 10px; }
.cpv-footer { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding: 10px 14px; border-top: 1px solid var(--bot-b); background: rgba(255,255,255,0.02); flex-shrink: 0; }
.cpv-foot-note { font-size: 11px; color: var(--bot-t-sec); }
.cpv-section-h { font-size: 10.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: var(--bot-t-sec); display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 4px; }
.cpv-two-col { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; align-items: start; }
.cpv-col { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.cpv-card { background: var(--bot-card-bg); border: 1px solid var(--bot-card-b); border-radius: 10px; padding: 9px 11px; display: flex; flex-direction: column; gap: 4px; }
.cpv-card-chg { border-color: rgba(245,158,11,0.65) !important; box-shadow: 0 0 0 1px rgba(245,158,11,0.22), 0 0 14px rgba(245,158,11,0.12); }
.cpv-row { display: flex; flex-direction: column; gap: 2px; padding: 3px 6px; border-radius: 6px; border: 1px solid transparent; font-size: 11px; }
.cpv-row-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.cpv-row-lbl { color: var(--bot-t); opacity: 0.9; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cpv-row-val { display: inline-flex; align-items: center; gap: 5px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10.5px; flex-shrink: 0; }
.cpv-chg { border-color: rgba(245,158,11,0.72) !important; background: rgba(245,158,11,0.12) !important; box-shadow: inset 3px 0 0 #f59e0b; }
.cpv-delta { font-size: 9.5px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #fcd34d; word-break: break-word; }
.cpv-delta b { color: var(--bot-t-sec); margin: 0 2px; }
.cpv-sw { display: inline-flex; width: 26px; height: 14px; border-radius: 99px; background: var(--bot-track-bg); padding: 2px; align-items: center; }
.cpv-sw > span { width: 10px; height: 10px; border-radius: 50%; background: #fff; transition: transform 0.15s; }
.cpv-sw.on { background: var(--bot-p); }
.cpv-sw.on > span { transform: translateX(12px); }
.cpv-sel-val, .cpv-num-val, .cpv-kbd { padding: 1px 6px; border-radius: 4px; background: var(--bot-input-bg); border: 1px solid var(--bot-b); font-size: 10.5px; }
.cpv-rng { display: inline-flex; align-items: center; gap: 6px; }
.cpv-rng-track { width: 58px; height: 4px; border-radius: 2px; background: var(--bot-track-bg); overflow: hidden; display: inline-block; }
.cpv-rng-fill { display: block; height: 100%; background: var(--bot-p); }
.cpv-swatch { display: inline-block; width: 11px; height: 11px; border-radius: 3px; border: 1px solid rgba(255,255,255,0.4); vertical-align: middle; margin-right: 3px; }
.cpv-ov-grid { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr); gap: 12px; align-items: start; }
.cpv-ov-cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
.cpv-ov-card { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 9px 11px; height: auto; border-radius: 9px; background: var(--bot-card-bg); border: 1px solid var(--bot-card-b); color: var(--bot-t); text-align: left; }
.cpv-ov-card.has-chg { border-color: rgba(245,158,11,0.65); background: rgba(245,158,11,0.1); }
.cpv-ov-title { font-size: 12px; font-weight: 700; }
.cpv-ov-count { font-size: 10.5px; color: var(--bot-t-sec); }
.cpv-ov-card.has-chg .cpv-ov-count { color: #fbbf24; font-weight: 700; }
.cpv-theme-cmp-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 11px; padding: 2px 0; }
.cpv-theme-cmp-vals { display: inline-flex; align-items: center; gap: 6px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10px; }
.cpv-mini-theme-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 8px; }
.cpv-mini-theme { padding: 8px; border-radius: var(--adv-radius, 10px); background: var(--bot-bg); border: 1px solid var(--bot-b); color: var(--bot-t); }
.cpv-mt-hdr { display: flex; justify-content: space-between; align-items: center; font-size: 11px; font-weight: 700; margin-bottom: 4px; }
.cpv-mt-body { font-size: 10px; opacity: 0.8; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.cpv-score-pill { display: inline-flex; padding: 1px 6px; border-radius: 5px; font-size: 10.5px; font-weight: 800; background: rgba(46,160,67,0.18); border: 1px solid rgba(46,160,67,0.4); color: var(--bot-primary); }
.cpv-stage-wrap { display: flex; justify-content: center; }
.cpv-mock-panel { width: min(740px, 100%); background: var(--bot-bg); color: var(--bot-t); border: 1px solid var(--bot-b); border-radius: var(--adv-radius, 14px); overflow: hidden; box-shadow: 0 18px 44px rgba(0,0,0,0.55); }
.cpv-mp-hdr { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 8px 12px; border-bottom: 1px solid var(--bot-b); background: rgba(255,255,255,0.03); }
.cpv-live-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--bot-p); box-shadow: 0 0 8px var(--bot-p); display: inline-block; }
.cpv-icon-box, .cpv-hdr-btn { font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 5px; background: rgba(255,255,255,0.08); border: 1px solid var(--bot-b); }
.cpv-ver-pill { font-size: 10px; font-family: monospace; padding: 1px 5px; border-radius: 4px; background: rgba(255,255,255,0.06); border: 1px solid var(--bot-b); }
.cpv-mp-body { padding: 10px 12px; display: flex; flex-direction: column; gap: 8px; }
.cpv-mp-heroes { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.cpv-hero { padding: 7px 10px; border-radius: var(--adv-radius-sm, 8px); background: var(--bot-card-bg); border: 1px solid var(--bot-card-b); display: flex; justify-content: space-between; align-items: center; }
.cpv-hero > span { font-size: 9.5px; color: var(--bot-t-sec); font-weight: 700; }
.cpv-mp-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; align-items: start; }
.cpv-mp-col { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.cpv-mp-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.cpv-mp-btn { text-align: center; padding: 7px; border-radius: 7px; font-size: 11px; font-weight: 700; background: var(--bot-card-bg); border: 1px solid var(--bot-card-b); }
.cpv-mp-btn.primary { background: var(--bot-p); color: #fff; }
.cpv-item-hidden { opacity: 0.48; border-style: dashed !important; }
.cpv-hid-badge { font-size: 8.5px; padding: 0 3px; border-radius: 3px; background: rgba(248,81,73,0.28); color: #fca5a5; margin-left: 3px; font-weight: 800; }
.cpv-board-shell { display: flex; gap: 6px; align-items: stretch; }
.cpv-eval-bar { width: 20px; border-radius: 4px; background: #262421; border: 1px solid var(--bot-b); position: relative; overflow: hidden; display: flex; align-items: flex-end; justify-content: center; flex-shrink: 0; }
.cpv-eval-fill { position: absolute; left: 0; right: 0; bottom: 0; height: 64%; background: #f8fafc; }
.cpv-eval-bar span { position: relative; z-index: 2; font-size: 7.5px; font-weight: 800; color: #111827; padding-bottom: 2px; font-family: monospace; }
.cpv-board-wrap { position: relative; flex: 1; aspect-ratio: 1 / 1; overflow: hidden; }
.cpv-board { display: grid; grid-template-columns: repeat(8, 1fr); grid-template-rows: repeat(8, 1fr); width: 100%; height: 100%; }
.cpv-sq { position: relative; display: flex; align-items: center; justify-content: center; }
.cpv-piece { width: 86%; height: 86%; z-index: 2; display: flex; align-items: center; justify-content: center; }
.cpv-piece svg { width: 100%; height: 100%; display: block; }
.cpv-coord-r { position: absolute; top: 1px; left: 2px; font-size: 7.5px; font-weight: 700; line-height: 1; z-index: 3; }
.cpv-coord-f { position: absolute; bottom: 1px; right: 2px; font-size: 7.5px; font-weight: 700; line-height: 1; z-index: 3; }
.cpv-board-svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 5; }
.cpv-ghost-chip { position: absolute; top: 6px; right: 6px; z-index: 6; font-size: 9.5px; font-weight: 700; padding: 2px 6px; border-radius: 99px; background: rgba(15,19,24,0.82); color: #93c5fd; border: 1px solid rgba(147,197,253,0.4); }
.cpv-cursor-stage { position: relative; background: #0f141b; border: 1px solid var(--bot-b); border-radius: 10px; padding: 8px; }
.cpv-cursor-svg { width: 100%; height: 80px; display: block; }
.cpv-cursor-glyph { position: absolute; right: 16px; top: 16px; pointer-events: none; }
.cpv-cursor-meta { font-size: 10px; color: var(--bot-t-sec); font-family: monospace; text-align: center; margin-top: 2px; }
.cpv-chip-grid { display: flex; flex-wrap: wrap; gap: 5px; }
.cpv-chip { font-size: 10px; padding: 3px 7px; border-radius: 6px; border: 1px solid var(--bot-b); background: var(--bot-input-bg); color: var(--bot-t-sec); }
.cpv-chip.on { color: #3fb950; border-color: rgba(63,185,80,0.45); background: rgba(46,160,67,0.14); }
.cpv-chip.warn { color: #fca5a5; border-color: rgba(248,81,73,0.45); background: rgba(248,81,73,0.14); }
.cpv-model-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 9px; }
.cpv-model-card.is-active { border-color: rgba(63,185,80,0.65); }
.cpv-badge-active { font-size: 9px; padding: 1px 5px; border-radius: 4px; background: rgba(46,160,67,0.22); color: #3fb950; font-weight: 800; }
.cpv-adv-showcase { padding: 12px; border-radius: var(--adv-radius, 14px); background: var(--bot-bg); color: var(--bot-t); border: 1px solid var(--bot-b); display: flex; flex-direction: column; gap: 8px; }
.cpv-adv-sh-hdr { display: flex; justify-content: space-between; align-items: center; font-size: 12px; font-weight: 700; }
.cpv-adv-sh-hero { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.cpv-adv-sh-hero > div { padding: 8px; border-radius: var(--adv-radius-sm, 8px); background: var(--bot-card-bg); border: 1px solid var(--bot-card-b); display: flex; flex-direction: column; gap: 2px; }
.cpv-adv-sh-hero small { font-size: 9px; color: var(--bot-t-sec); }
.cpv-adv-sh-btn { text-align: center; padding: 7px; border-radius: var(--adv-radius-sm, 7px); background: var(--bot-primary); color: #fff; font-size: 11px; font-weight: 700; }
.cpv-op-grid { display: flex; flex-direction: column; gap: 4px; max-height: 290px; overflow-y: auto; }
.cpv-op-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 4px 7px; border-radius: 6px; border: 1px solid var(--bot-card-b); font-size: 11px; }
.cpv-op-name small { color: var(--bot-t-sec); font-family: monospace; font-size: 9.5px; margin-left: 4px; }
.cpv-op-togs { display: inline-flex; gap: 4px; }
.cpv-op-togs i { font-style: normal; font-size: 9.5px; font-weight: 800; padding: 1px 6px; border-radius: 4px; background: var(--bot-input-bg); color: var(--bot-t-sec); opacity: 0.45; }
.cpv-op-togs i.on { opacity: 1; background: rgba(46,160,67,0.22); color: #3fb950; border: 1px solid rgba(63,185,80,0.45); }
.cpv-grade-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 5px; }
.cpv-grade-chip { display: flex; align-items: center; gap: 6px; padding: 5px 7px; border-radius: 7px; border: 1px solid var(--bot-card-b); background: var(--bot-input-bg); font-size: 10.5px; opacity: 0.6; }
.cpv-grade-chip.on { opacity: 1; border-color: rgba(63,185,80,0.4); }
.cpv-grade-chip b { margin-left: auto; font-size: 9.5px; }
.cpv-g-dot { width: 18px; height: 18px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; color: #fff; font-size: 9px; flex-shrink: 0; }
.cpv-wf-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.cpv-wf-card { background: var(--bot-card-bg); border: 1px solid var(--bot-card-b); border-radius: 10px; padding: 9px; display: flex; flex-direction: column; gap: 6px; }
.cpv-wf-head { display: flex; justify-content: space-between; align-items: center; font-size: 11px; }
.cpv-wf-head span { font-size: 10px; color: var(--bot-t-sec); font-family: monospace; }
.cpv-wf-screen { position: relative; aspect-ratio: 16 / 9; background: #0e1319; border: 1px solid var(--bot-b); border-radius: 7px; overflow: hidden; }
.cpv-wf-board { position: absolute; left: 20%; top: 10%; width: 42%; height: 78%; background: linear-gradient(135deg, rgba(118,150,86,0.38), rgba(238,238,210,0.22)); border: 1px solid rgba(255,255,255,0.16); border-radius: 3px; }
.cpv-wf-ghost { position: absolute; border: 1.5px dashed rgba(248,81,73,0.75); background: rgba(248,81,73,0.12); border-radius: 4px; }
.cpv-wf-panel, .cpv-wf-tally { position: absolute; border: 1.5px solid #58a6ff; background: rgba(88,166,255,0.24); border-radius: 4px; display: flex; align-items: center; justify-content: center; font-size: 8.5px; font-weight: 800; color: #dbeafe; text-align: center; padding: 1px; }
.cpv-wf-tally { border-color: #a855f7; background: rgba(168,85,247,0.22); }
.cpv-wf-chg { border-color: #f59e0b !important; background: rgba(245,158,11,0.28) !important; color: #fef3c7 !important; }
.cpv-all-wrap { display: flex; flex-direction: column; gap: 6px; }
.cfg-group-title { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: var(--bot-t-sec); padding: 4px 2px 2px; border-bottom: 1px solid var(--bot-b); }
.cfg-diff-row { display: flex; flex-direction: column; gap: 3px; padding: 7px 9px; border-radius: 7px; background: var(--bot-card-bg); border: 1px solid var(--bot-card-b); font-size: 11px; }
.cfg-diff-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.cfg-diff-name { font-weight: 700; color: var(--bot-t); }
.cfg-diff-key { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10px; color: var(--bot-t-sec); }
.cfg-diff-vals { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10.5px; }
.cfg-val-old { color: #f85149; text-decoration: line-through; opacity: 0.9; word-break: break-word; }
.cfg-val-new { color: #3fb950; font-weight: 700; word-break: break-word; }
.cpv-rec-list { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10px; color: var(--bot-t-sec); display: flex; flex-direction: column; gap: 2px; }
.cpv-empty { padding: 28px 12px; text-align: center; color: var(--bot-t-sec); font-size: 12px; }
@media (max-width: 820px) {
    .cpv-two-col, .cpv-ov-grid, .cpv-wf-grid, .cpv-mp-cols, .cpv-mini-theme-pair { grid-template-columns: minmax(0, 1fr); }
    .cpv-ov-cards { grid-template-columns: minmax(0, 1fr); }
}
#historyModal { width: min(640px, calc(100vw - 16px)); max-height: 90vh; max-height: 90dvh; }
#replayModal { width: min(920px, calc(100vw - 16px)); max-height: 92vh; max-height: 92dvh; }
#replayModalOv { z-index: 10005; }
.human-sub-wrap { display: flex; flex-direction: column; gap: var(--bot-gap, 5px); }
.studio-adv-details { border-top: 1px solid var(--bot-b); padding-top: 6px; }
.studio-adv-details.vis-card { border-top: 1px solid var(--bot-card-b); padding-top: 8px; }
.studio-adv-details > summary { cursor: pointer; font-size: 11px; font-weight: 700; color: var(--bot-t-sec); user-select: none; padding: 3px 0; list-style: none; display: flex; align-items: center; justify-content: space-between; }
.studio-adv-details > summary::-webkit-details-marker { display: none; }
.studio-adv-details > summary::after { content: "▾"; font-size: 11px; transition: transform 0.15s ease; }
.studio-adv-details[open] > summary::after { transform: rotate(180deg); }
.studio-adv-body { display: flex; flex-direction: column; gap: 7px; padding-top: 6px; }
.hide-items-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.autoskill-nums-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
.op-player-controls { display: flex; gap: 5px; align-items: center; flex-wrap: wrap; }
.local-asset-row { display: flex; justify-content: space-between; align-items: center; gap: 6px 8px; flex-wrap: wrap; padding: 7px 10px; background: var(--bot-input-bg); border: 1px solid var(--bot-b); border-radius: 6px; }
.local-asset-val { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--bot-t-sec); font-size: 11px; overflow-wrap: anywhere; }
.local-btn-row { display: flex; gap: 8px; flex-wrap: wrap; }
.music-status-vol-row { display: flex; align-items: center; justify-content: space-between; gap: 6px 8px; margin-top: 2px; flex-wrap: wrap; }
.music-vol-wrap { display: flex; align-items: center; gap: 5px; width: 135px; flex-shrink: 0; }
.gh-list { display: flex; flex-direction: column; gap: 7px; max-height: 58vh; max-height: 58dvh; overflow-y: auto; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; padding-right: 2px; contain: layout style; }
.gh-card {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 9px 11px; border-radius: 9px; cursor: pointer;
    background: var(--bot-card-bg); border: 1px solid var(--bot-card-b);
    content-visibility: auto;
    contain-intrinsic-size: 62px;
    transition: border-color 0.15s, background 0.15s;
}

.gh-card:hover { border-color: var(--bot-primary); background: rgba(255,255,255,0.06); }
.gh-card-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.gh-card-top { display: flex; align-items: center; gap: 6px; min-width: 0; }
.gh-outcome { font-size: 9.5px; font-weight: 800; padding: 1px 6px; border-radius: 999px; letter-spacing: 0.04em; flex-shrink: 0; }
.gh-color-dot { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; display: inline-block; }
.gh-title-tag { font-size: 9.5px; font-weight: 800; padding: 0 4px; border-radius: 4px; background: rgba(210,153,34,0.22); color: #e3b341; flex-shrink: 0; }
.gh-players { font-size: 12px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gh-card-meta { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; font-size: 10.5px; color: var(--bot-t-sec); }
.gh-card-sub { font-size: 10.5px; color: var(--bot-t-sub); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gh-card-actions { display: flex; align-items: center; gap: 5px; flex-shrink: 0; }
.gh-open-btn { height: 28px; padding: 0 10px; font-size: 11px; border-radius: 6px; background: var(--bot-primary); color: #fff; }
.gh-del-btn { width: 26px; height: 28px; padding: 0; font-size: 15px; border-radius: 6px; background: var(--bot-btn-bg); color: #f85149; border: 1px solid rgba(248,81,73,0.3); }
.rp-layout { display: grid; grid-template-columns: minmax(280px, 430px) minmax(240px, 1fr); gap: 14px; align-items: start; }
@media (max-width: 720px) { .rp-layout { grid-template-columns: minmax(0, 1fr); } }
.rp-left { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
.rp-right { display: flex; flex-direction: column; gap: 8px; min-width: 0; height: 100%; }
.rp-player-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 5px 8px; border-radius: 7px; background: var(--bot-card-bg); border: 1px solid var(--bot-card-b); }
.rp-acc-pill { font-size: 10px; font-weight: 700; font-family: monospace; padding: 1px 5px; border-radius: 5px; background: rgba(46,160,67,0.18); color: #3fb950; }
.rp-clock { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; font-weight: 700; padding: 2px 7px; border-radius: 5px; background: var(--bot-input-bg); border: 1px solid var(--bot-b); transition: border-color 0.15s, color 0.15s, box-shadow 0.15s; }
.rp-clock.active-turn { border-color: var(--bot-primary); color: var(--bot-primary); box-shadow: 0 0 8px rgba(46, 160, 67, 0.28); }
.rp-live-prog-wrap { width: 100%; height: 3px; border-radius: 2px; background: var(--bot-track-bg); overflow: hidden; }
.rp-live-prog-fill { height: 100%; width: 0%; background: var(--bot-primary); }
.rp-board-row { display: flex; align-items: stretch; gap: 7px; }
.rp-eval-wrap { width: 20px; position: relative; border-radius: 4px; overflow: hidden; background: #262421; border: 1px solid rgba(255,255,255,0.12); flex-shrink: 0; }
.rp-eval-wrap .sf-eval-bar { position: absolute; inset: 0; width: 100%; height: 100%; }
.rp-eval-wrap .sf-eval-bar.sf-eval-flipped { transform: scaleY(-1); }
.rp-eval-wrap .sf-eval-bar.sf-eval-flipped .sf-eval-score { transform: scaleY(-1); }
.rp-eval-wrap .sf-eval-fill { position: relative; width: 100%; height: 100%; overflow: hidden; }
.rp-eval-wrap .sf-eval-color { position: absolute; inset: 0; transition: transform 0.25s ease; }
.rp-eval-wrap .sf-eval-black { background: #262421; }
.rp-eval-wrap .sf-eval-white { background: #ffffff; }
.rp-eval-wrap .sf-eval-score { position: absolute; left: 0; right: 0; text-align: center; font-size: 8.5px; font-weight: 800; font-family: monospace; z-index: 3; pointer-events: none; }
.rp-eval-wrap .sf-eval-dark { color: #262421; }
.rp-eval-wrap .sf-eval-light { color: #ffffff; }
.rp-board { position: relative; flex: 1; aspect-ratio: 1 / 1; display: grid; grid-template-columns: repeat(8, 1fr); grid-template-rows: repeat(8, 1fr); border-radius: 6px; overflow: hidden; border: 1px solid var(--bot-b); user-select: none; }
.rp-sq { position: relative; width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; }
.rp-sq.light { background: #eeeed2; color: #769656; }
.rp-sq.dark { background: #769656; color: #eeeed2; }
.rp-sq.last.light { background: #f6f669; }
.rp-sq.last.dark { background: #baca2b; }
.rp-sq svg { width: 88%; height: 88%; z-index: 2; pointer-events: none; }
.rp-coord-r { position: absolute; top: 1px; left: 2px; font-size: 8.5px; font-weight: 700; line-height: 1; pointer-events: none; z-index: 1; opacity: 0.85; }
.rp-coord-f { position: absolute; bottom: 1px; right: 2px; font-size: 8.5px; font-weight: 700; line-height: 1; pointer-events: none; z-index: 1; opacity: 0.85; }
.rp-sq-tint { position: absolute; inset: 0; opacity: 0.25; pointer-events: none; z-index: 1; }
.rp-sq-badge { position: absolute; top: 2px; right: 2px; width: 38%; height: 38%; min-width: 14px; min-height: 14px; border-radius: 50%; color: #fff; font-size: 9px; font-weight: 900; display: flex; align-items: center; justify-content: center; border: 1.5px solid #fff; box-shadow: 0 1px 4px rgba(0,0,0,0.55); z-index: 4; pointer-events: none; }
.rp-arrow-svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 3; filter: drop-shadow(0 0.5px 1px rgba(0,0,0,0.65)); }
.rp-timeline-box { background: var(--bot-card-bg); border: 1px solid var(--bot-card-b); border-radius: 8px; padding: 6px 8px; display: flex; flex-direction: column; gap: 4px; }
.rp-eval-curve { width: 100%; height: 54px; display: block; border-radius: 5px; cursor: pointer; }
.rp-ctrl-bar { display: flex; align-items: center; justify-content: space-between; gap: 5px; flex-wrap: wrap; }
.rp-callout { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 6px 9px; border-radius: 8px; background: var(--bot-card-bg); border: 1px solid var(--bot-card-b); min-height: 32px; }
.rp-grade-pill { display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border-radius: 999px; color: #fff; font-size: 11px; font-weight: 700; }
.rp-mv-list { display: flex; flex-direction: column; gap: 2px; max-height: 360px; overflow-y: auto; padding-right: 2px; }
.rp-mv-row { display: grid; grid-template-columns: 32px minmax(0, 1fr) minmax(0, 1fr); gap: 4px; align-items: center; }
.rp-mv-num { font-size: 11px; font-family: monospace; color: var(--bot-t-sec); text-align: right; padding-right: 4px; }
.rp-mv-cell { display: flex; align-items: center; justify-content: space-between; gap: 4px; height: 26px; padding: 0 7px; border-radius: 5px; background: var(--bot-card-bg); color: var(--bot-t); border: 1px solid transparent; font-size: 11.5px; text-align: left; }
.rp-mv-cell.empty { background: transparent; pointer-events: none; }
.rp-mv-cell:hover { border-color: var(--bot-b); }
.rp-mv-cell.active { background: rgba(88,166,255,0.18); border-color: #58a6ff; }
.rp-mv-badge { display: inline-flex; align-items: center; justify-content: center; width: 15px; height: 15px; border-radius: 50%; color: #fff; font-size: 8.5px; font-weight: 900; margin-right: 4px; vertical-align: middle; }
.rp-mv-time { font-size: 10px; font-family: monospace; color: var(--bot-t-sec); }
.rp-stat-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.rp-stat-card { padding: 8px 10px; border-radius: 8px; background: var(--bot-card-bg); border: 1px solid var(--bot-card-b); }
.rp-anal-box { padding: 8px 10px; border-radius: 8px; background: var(--bot-card-bg); border: 1px solid var(--bot-card-b); }
.icon-hdr-btn.music-active {
    color: var(--bot-primary) !important;
    border-color: var(--bot-primary) !important;
    box-shadow: 0 0 8px rgba(46, 160, 67, 0.35);
}
#musicGenres { display: flex; flex-wrap: wrap; gap: 5px; }
.music-now-card {
    background: var(--bot-card-bg);
    border: 1px solid var(--bot-card-b);
    border-radius: 10px;
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 6px;
}
.music-ctrl-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
}
.music-ctrl-btn {
    width: 34px; height: 30px; padding: 0;
    display: inline-flex; align-items: center; justify-content: center;
    background: var(--bot-btn-bg); color: var(--bot-t);
    border: 1px solid var(--bot-btn-b); border-radius: 7px;
}
.music-ctrl-btn svg, .music-play-btn svg { width: 14px; height: 14px; display: block; }
.modal-close-btn svg { width: 13px; height: 13px; display: block; }
.music-ctrl-btn.active {
    border-color: var(--bot-primary);
    color: var(--bot-primary);
    background: rgba(46, 160, 67, 0.14);
}
.music-play-btn {
    width: 44px; height: 34px; padding: 0;
    display: inline-flex; align-items: center; justify-content: center;
    border-radius: 999px;
    background: var(--bot-primary); color: #fff;
}
#musicQueueList {
    display: flex; flex-direction: column; gap: 4px;
    max-height: 175px; overflow-y: auto;
    padding-right: 2px; contain: layout style;
}
.music-q-item {
    width: 100%; height: auto; padding: 6px 8px;
    background: var(--bot-card-bg); color: var(--bot-t);
    border: 1px solid transparent; border-radius: 7px;
    content-visibility: auto; contain-intrinsic-size: 36px;
    display: flex; align-items: center; gap: 8px; text-align: left;
}

.music-q-item:hover { border-color: var(--bot-b); }
.music-q-item.active {
    border-color: var(--bot-primary);
    background: rgba(46, 160, 67, 0.12);
}
.music-q-idx { width: 18px; font-size: 11px; color: var(--bot-t-sec); font-family: monospace; text-align: center; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; }
.music-q-idx svg { width: 10px; height: 10px; display: block; }
.music-q-item.active .music-q-idx { color: var(--bot-primary); font-weight: 800; }
.music-q-meta { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.music-q-title { font-size: 11.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.music-q-sub { font-size: 10px; color: var(--bot-t-sec); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.music-q-dur { font-size: 10.5px; color: var(--bot-t-sec); font-family: monospace; flex-shrink: 0; }


.help-chip {
    height: 23px; padding: 0 9px; font-size: 11px; font-weight: 600; border-radius: 999px;
    background: var(--bot-btn-bg); color: var(--bot-t-sec); border: 1px solid var(--bot-b);
}
.help-chip.active {
    background: rgba(var(--adv-accent-rgb, 88, 166, 255), 0.18);
    color: var(--bot-t);
    border-color: var(--adv-accent, #58a6ff);
}
.gear-btn {
    width: 28px; height: 28px; min-width: 28px; padding: 0;
    display: inline-flex; align-items: center; justify-content: center;
    background: var(--bot-btn-bg); color: var(--bot-t);
    border: 1px solid var(--bot-btn-b); border-radius: 7px;
}
.gear-btn svg { width: 14px; height: 14px; display: block; }
.gear-btn.active {
    border-color: var(--adv-accent, #58a6ff);
    color: var(--adv-accent, #58a6ff);
    background: rgba(var(--adv-accent-rgb, 88, 166, 255), 0.16);
}
.skin-row { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
.skin-btn {
    height: 30px; padding: 0 6px; font-size: 10.5px; font-weight: 700;
    border-radius: 7px; border: 1px solid var(--bot-b); color: #fff;
}

.dual-slider-wrap {
    position: relative;
    flex: 1;
    min-width: 0;
    padding: 6px 8px 15px 8px;
    user-select: none;
    touch-action: none;
}
.dual-track {
    position: relative;
    width: 100%;
    height: 4px;
    border-radius: 2px;
    background: var(--bot-track-bg);
    cursor: pointer;
}
.dual-fill {
    position: absolute;
    top: 0;
    height: 100%;
    border-radius: 2px;
    background: var(--bot-primary);
}
.dual-avg-tick {
    position: absolute;
    top: -3px;
    width: 2px;
    height: 10px;
    border-radius: 1px;
    background: #f0f6fc;
    opacity: 0.8;
    transform: translateX(-50%);
    pointer-events: none;
}
.dual-dot {
    position: absolute;
    top: 50%;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--bot-primary);
    border: 1.5px solid #ffffff;
    box-shadow: 0 1px 3px rgba(0,0,0,0.55);
    transform: translate(-50%, -50%);
    cursor: grab;
    z-index: 2;
}
.dual-dot:active { cursor: grabbing; transform: translate(-50%, -50%) scale(1.14); }
.dual-dot-lbl {
    position: absolute;
    top: 13px;
    font-size: 9.5px;
    line-height: 1;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    color: var(--bot-t-sec);
    transform: translateX(-50%);
    white-space: nowrap;
    pointer-events: none;
}

/* === ADVANCED UI THEME OVERHAUL === */
[data-ui="advanced"] {
    --bot-primary: var(--adv-accent, #58a6ff) !important;
    background-color: var(--adv-surface-bg, var(--bot-bg)) !important;
    border-radius: var(--adv-radius, 14px) !important;
    backdrop-filter: blur(var(--adv-blur, 22px)) saturate(var(--adv-sat, 190%)) !important;
    -webkit-backdrop-filter: blur(var(--adv-blur, 22px)) saturate(var(--adv-sat, 190%)) !important;
    border-color: rgba(var(--adv-accent-rgb, 88, 166, 255), calc(0.16 + 0.24 * var(--adv-glow, 0.55))) !important;
    box-shadow:
        0 24px 56px -12px rgba(0, 0, 0, 0.78),
        0 0 calc(28px * var(--adv-glow, 0.55)) rgba(var(--adv-accent-rgb, 88, 166, 255), calc(0.18 * var(--adv-glow, 0.55))),
        0 0 0 1px rgba(255, 255, 255, 0.08) inset !important;
    font-size: calc(13px * var(--adv-font-scale, 1));
}
[data-ui="advanced"]#enginePanel.minified {
    background: var(--adv-surface-bg, var(--bot-bg)) !important;
}
[data-ui="advanced"] .row label,
[data-ui="advanced"] .switch-row,
[data-ui="advanced"] input,
[data-ui="advanced"] select,
[data-ui="advanced"] button {
    font-size: calc(12px * var(--adv-font-scale, 1));
}
[data-ui="advanced"] .seg-btn {
    font-size: calc(11.5px * var(--adv-font-scale, 1));
}
[data-ui="advanced"] .sect-title {
    font-size: calc(10.5px * var(--adv-font-scale, 1));
}
[data-ui="advanced"][data-grad="on"] {
    background-image:
        radial-gradient(120% 80% at 10% 0%, rgba(var(--adv-accent-rgb, 88, 166, 255), 0.14) 0%, transparent 55%),
        radial-gradient(100% 70% at 100% 100%, rgba(var(--adv-accent-rgb, 88, 166, 255), 0.07) 0%, transparent 50%) !important;
}
[data-ui="advanced"] #panelContent {
    padding: var(--bot-pad, 11px 13px);
}
[data-ui="advanced"] #panelInner {
    gap: calc(var(--bot-gap, 7px) + 2px);
}
[data-ui="advanced"] #panelHeader,
[data-ui="advanced"] .modal-header,
[data-ui="advanced"] #tallyHeader {
    border-bottom-color: rgba(var(--adv-accent-rgb, 88, 166, 255), 0.2);
}
[data-ui="advanced"][data-hdr="gradient"] #panelHeader,
[data-ui="advanced"][data-hdr="gradient"] .modal-header {
    background: linear-gradient(90deg, rgba(var(--adv-accent-rgb, 88, 166, 255), 0.16) 0%, rgba(255,255,255,0.03) 65%, transparent 100%) !important;
}
[data-ui="advanced"][data-hdr="minimal"] #panelHeader,
[data-ui="advanced"][data-hdr="minimal"] .modal-header {
    background: transparent !important;
}
[data-ui="advanced"][data-hdr="accentBar"] #panelHeader,
[data-ui="advanced"][data-hdr="accentBar"] .modal-header {
    box-shadow: inset 0 2px 0 var(--adv-accent, #58a6ff);
    background: rgba(255,255,255,0.03) !important;
}
[data-ui="advanced"] .hero-card {
    border-radius: var(--adv-radius-sm, 9px);
    border-color: rgba(var(--adv-accent-rgb, 88, 166, 255), 0.22);
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.22), inset 0 1px 0 rgba(255,255,255,0.07);
}
[data-ui="advanced"][data-card="glass"] .hero-card,
[data-ui="advanced"][data-card="glass"] .vis-card {
    background: linear-gradient(150deg, rgba(255,255,255,0.075) 0%, rgba(255,255,255,0.02) 100%);
}
[data-ui="advanced"][data-card="elevated"] .hero-card,
[data-ui="advanced"][data-card="elevated"] .vis-card {
    background: rgba(255,255,255,0.06);
    box-shadow: 0 8px 22px rgba(0,0,0,0.34), inset 0 1px 0 rgba(255,255,255,0.09);
}
[data-ui="advanced"][data-card="outlined"] .hero-card,
[data-ui="advanced"][data-card="outlined"] .vis-card {
    background: transparent;
    border: 1px solid rgba(var(--adv-accent-rgb, 88, 166, 255), 0.35);
    box-shadow: none;
}
[data-ui="advanced"][data-card="neon"] .hero-card,
[data-ui="advanced"][data-card="neon"] .vis-card {
    background: rgba(var(--adv-accent-rgb, 88, 166, 255), 0.06);
    border: 1px solid rgba(var(--adv-accent-rgb, 88, 166, 255), 0.55);
    box-shadow: 0 0 calc(16px * var(--adv-glow, 0.55)) rgba(var(--adv-accent-rgb, 88, 166, 255), 0.22), inset 0 0 10px rgba(var(--adv-accent-rgb, 88, 166, 255), 0.08);
}
[data-ui="advanced"] .engine-live-dot {
    background: var(--adv-accent, #58a6ff);
    box-shadow: 0 0 10px var(--adv-accent, #58a6ff);
}
[data-ui="advanced"] .sect-title {
    color: var(--adv-accent, #58a6ff);
    opacity: 0.9;
}
[data-ui="advanced"] input,
[data-ui="advanced"] select,
[data-ui="advanced"] .seg-control,
[data-ui="advanced"] .btn-action-secondary,
[data-ui="advanced"] .icon-hdr-btn {
    border-radius: var(--adv-radius-sm, 7px);
}
[data-ui="advanced"] input:focus,
[data-ui="advanced"] select:focus {
    border-color: var(--adv-accent, #58a6ff);
    box-shadow: 0 0 0 2px rgba(var(--adv-accent-rgb, 88, 166, 255), 0.24);
}
[data-ui="advanced"] .seg-btn.active {
    background: linear-gradient(135deg, rgba(var(--adv-accent-rgb, 88, 166, 255), 0.32), rgba(var(--adv-accent-rgb, 88, 166, 255), 0.16));
    color: #fff;
    box-shadow: 0 2px 8px rgba(0,0,0,0.3), inset 0 0 0 1px rgba(var(--adv-accent-rgb, 88, 166, 255), 0.45);
}
[data-ui="advanced"] .switch-row input:checked + .switch-pill {
    background: var(--adv-accent, #58a6ff);
    box-shadow: 0 0 calc(10px * var(--adv-glow, 0.55)) rgba(var(--adv-accent-rgb, 88, 166, 255), 0.55);
}
[data-ui="advanced"] input[type=range]::-webkit-slider-thumb {
    background: var(--adv-accent, #58a6ff);
    box-shadow: 0 0 calc(8px * var(--adv-glow, 0.55)) rgba(var(--adv-accent-rgb, 88, 166, 255), 0.65);
}
[data-ui="advanced"] .btn-action-primary {
    background: linear-gradient(135deg, var(--adv-accent, #58a6ff) 0%, rgba(var(--adv-accent-rgb, 88, 166, 255), 0.72) 100%) !important;
    border-radius: var(--adv-radius-sm, 8px);
    box-shadow: 0 6px 18px rgba(var(--adv-accent-rgb, 88, 166, 255), calc(0.45 * var(--adv-glow, 0.55)));
}
[data-ui="advanced"][data-pill="tinted"] .score-pill {
    background: rgba(var(--adv-accent-rgb, 88, 166, 255), 0.18);
    border-color: rgba(var(--adv-accent-rgb, 88, 166, 255), 0.45);
    color: var(--adv-accent, #58a6ff);
}
[data-ui="advanced"][data-pill="solid"] .score-pill {
    background: var(--adv-accent, #58a6ff);
    border-color: transparent;
    color: #0b0f14;
}
[data-ui="advanced"][data-pill="outline"] .score-pill {
    background: transparent;
    border-color: var(--adv-accent, #58a6ff);
    color: var(--adv-accent, #58a6ff);
}
[data-ui="advanced"][data-anim="on"] button,
[data-ui="advanced"][data-anim="on"] .hero-card,
[data-ui="advanced"][data-anim="on"] .switch-pill {
    transition: all 0.2s cubic-bezier(0.22, 1, 0.36, 1) !important;
}
[data-ui="advanced"][data-anim="on"] .icon-hdr-btn:hover,
[data-ui="advanced"][data-anim="on"] .btn-action-secondary:hover {
    border-color: rgba(var(--adv-accent-rgb, 88, 166, 255), 0.45) !important;
}
[data-ui="advanced"][data-anim="off"][data-menu-anim="low"] * {
    transition: none !important;
}

/* === MENU ANIMATION LEVELS (LOW / MEDIUM / HIGH) === */
@keyframes sfStartupMed {
    0% { opacity: 0; transform: translate3d(0, -10px, 0) scale(0.97); }
    100% { opacity: var(--sf-menu-op, 0.96); transform: translate3d(0, 0, 0) scale(1); }
}
@keyframes sfStartupHigh {
    0% { opacity: 0; transform: translate3d(0, -18px, 0) scale(0.91); }
    62% { opacity: var(--sf-menu-op, 0.96); transform: translate3d(0, 3px, 0) scale(1.018); }
    100% { opacity: var(--sf-menu-op, 0.96); transform: translate3d(0, 0, 0) scale(1); }
}
@keyframes sfStartupMini {
    0% { opacity: 0; transform: translate3d(0, -10px, 0) scale(0.84); }
    65% { opacity: var(--sf-menu-op, 0.96); transform: translate3d(0, 2px, 0) scale(1.05); }
    100% { opacity: var(--sf-menu-op, 0.96); transform: translate3d(0, 0, 0) scale(1); }
}
@keyframes sfCascadeIn {
    0% { opacity: 0; transform: translate3d(0, 8px, 0); }
    100% { opacity: 1; transform: translate3d(0, 0, 0); }
}
@keyframes sfSheenSweep {
    0% { transform: translateX(-135%) skewX(-18deg); opacity: 0; }
    20% { opacity: 0.9; }
    80% { opacity: 0.7; }
    100% { transform: translateX(155%) skewX(-18deg); opacity: 0; }
}
@keyframes sfPanelExpandMed {
    0% { opacity: 0.35; transform: scale(0.95) translate3d(0, -6px, 0); }
    100% { opacity: var(--sf-menu-op, 0.96); transform: scale(1) translate3d(0, 0, 0); }
}
@keyframes sfPanelExpandHigh {
    0% { opacity: 0.2; transform: scale(0.90) translate3d(0, -10px, 0); }
    65% { opacity: var(--sf-menu-op, 0.96); transform: scale(1.018) translate3d(0, 2px, 0); }
    100% { opacity: var(--sf-menu-op, 0.96); transform: scale(1) translate3d(0, 0, 0); }
}
@keyframes sfHudPopMed {
    0% { opacity: 0.45; transform: scale(0.92); }
    100% { opacity: var(--sf-menu-op, 0.96); transform: scale(1); }
}
@keyframes sfHudPopHigh {
    0% { opacity: 0.35; transform: scale(0.84); }
    65% { opacity: var(--sf-menu-op, 0.96); transform: scale(1.06); }
    100% { opacity: var(--sf-menu-op, 0.96); transform: scale(1); }
}
@keyframes sfOvIn {
    0% { opacity: 0; }
    100% { opacity: 1; }
}
@keyframes sfOvOut {
    0% { opacity: 1; }
    100% { opacity: 0; }
}
@keyframes sfModalInMed {
    0% { opacity: 0; transform: translate3d(0, 10px, 0) scale(0.96); }
    100% { opacity: var(--sf-menu-op, 0.96); transform: translate3d(0, 0, 0) scale(1); }
}
@keyframes sfModalOutMed {
    0% { opacity: var(--sf-menu-op, 0.96); transform: translate3d(0, 0, 0) scale(1); }
    100% { opacity: 0; transform: translate3d(0, 8px, 0) scale(0.96); }
}
@keyframes sfModalInHigh {
    0% { opacity: 0; transform: translate3d(0, 18px, 0) scale(0.90); }
    62% { opacity: var(--sf-menu-op, 0.96); transform: translate3d(0, -2px, 0) scale(1.018); }
    100% { opacity: var(--sf-menu-op, 0.96); transform: translate3d(0, 0, 0) scale(1); }
}
@keyframes sfModalOutHigh {
    0% { opacity: var(--sf-menu-op, 0.96); transform: translate3d(0, 0, 0) scale(1); }
    100% { opacity: 0; transform: translate3d(0, 14px, 0) scale(0.92); }
}
@keyframes sfTabInMed {
    0% { opacity: 0; transform: translate3d(0, 5px, 0); }
    100% { opacity: 1; transform: translate3d(0, 0, 0); }
}
@keyframes sfTabInHigh {
    0% { opacity: 0; transform: translate3d(0, 10px, 0) scale(0.985); }
    100% { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
}
@keyframes sfAccIn {
    0% { opacity: 0; transform: translate3d(0, -6px, 0); }
    100% { opacity: 1; transform: translate3d(0, 0, 0); }
}
@keyframes sfLivePulse {
    0% { box-shadow: 0 0 6px var(--bot-primary), 0 0 0 0 rgba(46, 160, 67, 0.55); }
    70% { box-shadow: 0 0 10px var(--bot-primary), 0 0 0 6px rgba(46, 160, 67, 0); }
    100% { box-shadow: 0 0 6px var(--bot-primary), 0 0 0 0 rgba(46, 160, 67, 0); }
}
@keyframes sfAdvLivePulse {
    0% { box-shadow: 0 0 8px var(--adv-accent, #58a6ff), 0 0 0 0 rgba(var(--adv-accent-rgb, 88, 166, 255), 0.6); }
    70% { box-shadow: 0 0 12px var(--adv-accent, #58a6ff), 0 0 0 7px rgba(var(--adv-accent-rgb, 88, 166, 255), 0); }
    100% { box-shadow: 0 0 8px var(--adv-accent, #58a6ff), 0 0 0 0 rgba(var(--adv-accent-rgb, 88, 166, 255), 0); }
}
@keyframes sfMoveFlashMed {
    0% { border-color: var(--bot-primary); box-shadow: 0 0 0 1px var(--bot-primary); }
    100% { }
}
@keyframes sfMoveFlashHigh {
    0% { border-color: var(--bot-primary); box-shadow: 0 0 16px rgba(46, 160, 67, 0.35), inset 0 0 10px rgba(46, 160, 67, 0.14); transform: scale(1.015); }
    60% { transform: scale(1); }
    100% { }
}
@keyframes sfAdvMoveFlashHigh {
    0% { border-color: var(--adv-accent, #58a6ff); box-shadow: 0 0 18px rgba(var(--adv-accent-rgb, 88, 166, 255), 0.42), inset 0 0 12px rgba(var(--adv-accent-rgb, 88, 166, 255), 0.16); transform: scale(1.015); }
    60% { transform: scale(1); }
    100% { }
}

/* --- MEDIUM ANIMATION PRESET --- */
#enginePanel[data-menu-anim="medium"].sf-startup-anim:not(.minified) {
    animation: sfStartupMed 0.34s cubic-bezier(0.22, 1, 0.36, 1) both;
}
#enginePanel[data-menu-anim="medium"].minified.sf-startup-anim {
    animation: sfStartupMini 0.32s cubic-bezier(0.22, 1, 0.36, 1) both;
}
#enginePanel[data-menu-anim="medium"].sf-panel-expand {
    animation: sfPanelExpandMed 0.22s cubic-bezier(0.22, 1, 0.36, 1) both;
}
#enginePanel[data-menu-anim="medium"].sf-hud-pop {
    animation: sfHudPopMed 0.2s cubic-bezier(0.22, 1, 0.36, 1) both;
}
#enginePanel[data-menu-anim="medium"].sf-preview-pop,
#modal[data-menu-anim="medium"].sf-preview-pop {
    animation: sfHudPopMed 0.22s cubic-bezier(0.22, 1, 0.36, 1) both;
}
[data-menu-anim="medium"].modal-overlay {
    animation: sfOvIn 0.16s ease-out both;
}
[data-menu-anim="medium"].modal-overlay.sf-closing {
    animation: sfOvOut 0.15s ease-in forwards;
    pointer-events: none;
}
[data-menu-anim="medium"].modal-overlay .modal-window {
    animation: sfModalInMed 0.2s cubic-bezier(0.22, 1, 0.36, 1) both;
}
[data-menu-anim="medium"].modal-overlay.sf-closing .modal-window {
    animation: sfModalOutMed 0.15s ease-in forwards;
}
#tallyPanel[data-menu-anim="medium"] {
    animation: sfModalInMed 0.22s cubic-bezier(0.22, 1, 0.36, 1) both;
}
[data-menu-anim="medium"] .sf-tab-enter {
    animation: sfTabInMed 0.18s ease-out both;
}
[data-menu-anim="medium"] .hero-card.sf-move-flash {
    animation: sfMoveFlashMed 0.45s ease-out;
}
[data-menu-anim="medium"] button,
[data-menu-anim="medium"] .hero-card,
[data-menu-anim="medium"] .gh-card,
[data-menu-anim="medium"] input,
[data-menu-anim="medium"] select {
    transition: background 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease, transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), color 0.16s ease, filter 0.16s ease !important;
}
[data-menu-anim="medium"] .switch-pill,
[data-menu-anim="medium"] .switch-pill::after {
    transition: transform 0.22s cubic-bezier(0.34, 1.4, 0.64, 1), background 0.18s ease, box-shadow 0.18s ease !important;
}
[data-menu-anim="medium"] .icon-hdr-btn:hover,
[data-menu-anim="medium"] .btn-action-primary:hover,
[data-menu-anim="medium"] .gh-card:hover,
[data-menu-anim="medium"] .lang-item:hover {
    transform: translateY(-1px);
}

/* --- HIGH ANIMATION PRESET --- */
#enginePanel[data-menu-anim="high"].sf-startup-anim:not(.minified) {
    animation: sfStartupHigh 0.46s cubic-bezier(0.16, 1, 0.3, 1) both;
}
#enginePanel[data-menu-anim="high"].sf-startup-anim:not(.minified)::after {
    content: "";
    position: absolute;
    inset: 0;
    z-index: 8;
    pointer-events: none;
    background: linear-gradient(115deg, transparent 22%, rgba(255, 255, 255, 0.14) 50%, transparent 78%);
    animation: sfSheenSweep 0.68s cubic-bezier(0.22, 1, 0.36, 1) 0.08s both;
}
#enginePanel[data-menu-anim="high"][data-ui="advanced"].sf-startup-anim:not(.minified)::after {
    background: linear-gradient(115deg, transparent 22%, rgba(var(--adv-accent-rgb, 88, 166, 255), 0.22) 50%, transparent 78%);
}
#enginePanel[data-menu-anim="high"].sf-startup-anim:not(.minified) #heroGrid > .hero-card:nth-child(1) {
    animation: sfCascadeIn 0.32s cubic-bezier(0.22, 1, 0.36, 1) 0.04s both;
}
#enginePanel[data-menu-anim="high"].sf-startup-anim:not(.minified) #heroGrid > .hero-card:nth-child(2) {
    animation: sfCascadeIn 0.32s cubic-bezier(0.22, 1, 0.36, 1) 0.08s both;
}
#enginePanel[data-menu-anim="high"].sf-startup-anim:not(.minified) #gradeBanner,
#enginePanel[data-menu-anim="high"].sf-startup-anim:not(.minified) #pzTempSolDisplay {
    animation: sfCascadeIn 0.32s cubic-bezier(0.22, 1, 0.36, 1) 0.11s both;
}
#enginePanel[data-menu-anim="high"].sf-startup-anim:not(.minified) #panelTabs {
    animation: sfCascadeIn 0.32s cubic-bezier(0.22, 1, 0.36, 1) 0.12s both;
}
#enginePanel[data-menu-anim="high"].sf-startup-anim:not(.minified) .col-engine {
    animation: sfCascadeIn 0.34s cubic-bezier(0.22, 1, 0.36, 1) 0.14s both;
}
#enginePanel[data-menu-anim="high"].sf-startup-anim:not(.minified) .col-features {
    animation: sfCascadeIn 0.34s cubic-bezier(0.22, 1, 0.36, 1) 0.18s both;
}
#enginePanel[data-menu-anim="high"].sf-startup-anim:not(.minified) .btn-stack {
    animation: sfCascadeIn 0.34s cubic-bezier(0.22, 1, 0.36, 1) 0.22s both;
}
#enginePanel[data-menu-anim="high"].minified.sf-startup-anim {
    animation: sfStartupMini 0.42s cubic-bezier(0.22, 1.25, 0.36, 1) both;
}
#enginePanel[data-menu-anim="high"].sf-panel-expand {
    animation: sfPanelExpandHigh 0.32s cubic-bezier(0.22, 1.24, 0.36, 1) both;
}
#enginePanel[data-menu-anim="high"].sf-panel-expand #panelInner > * {
    animation: sfCascadeIn 0.28s cubic-bezier(0.22, 1, 0.36, 1) 0.04s both;
}
#enginePanel[data-menu-anim="high"].sf-hud-pop {
    animation: sfHudPopHigh 0.28s cubic-bezier(0.34, 1.45, 0.64, 1) both;
}
#enginePanel[data-menu-anim="high"].sf-preview-pop,
#modal[data-menu-anim="high"].sf-preview-pop {
    animation: sfHudPopHigh 0.3s cubic-bezier(0.22, 1.25, 0.36, 1) both;
}
[data-menu-anim="high"].modal-overlay {
    animation: sfOvIn 0.22s ease-out both;
}
[data-menu-anim="high"].modal-overlay.sf-closing {
    animation: sfOvOut 0.21s ease-in forwards;
    pointer-events: none;
}
[data-menu-anim="high"].modal-overlay .modal-window {
    animation: sfModalInHigh 0.3s cubic-bezier(0.22, 1.22, 0.36, 1) both;
}
[data-menu-anim="high"].modal-overlay.sf-closing .modal-window {
    animation: sfModalOutHigh 0.21s cubic-bezier(0.4, 0, 1, 1) forwards;
}
[data-menu-anim="high"].modal-overlay .modal-window .sect {
    animation: sfCascadeIn 0.3s cubic-bezier(0.22, 1, 0.36, 1) 0.05s both;
}
#tallyPanel[data-menu-anim="high"] {
    animation: sfModalInHigh 0.3s cubic-bezier(0.22, 1.22, 0.36, 1) both;
}
[data-menu-anim="high"] .sf-tab-enter {
    animation: sfTabInHigh 0.26s cubic-bezier(0.22, 1, 0.36, 1) both;
}
[data-menu-anim="high"] .engine-live-dot {
    animation: sfLivePulse 2.4s ease-in-out infinite;
}
[data-menu-anim="high"][data-ui="advanced"] .engine-live-dot {
    animation: sfAdvLivePulse 2.4s ease-in-out infinite;
}
[data-menu-anim="high"] .hero-card.sf-move-flash {
    animation: sfMoveFlashHigh 0.52s cubic-bezier(0.22, 1, 0.36, 1);
}
[data-menu-anim="high"][data-ui="advanced"] .hero-card.sf-move-flash {
    animation: sfAdvMoveFlashHigh 0.52s cubic-bezier(0.22, 1, 0.36, 1);
}
[data-menu-anim="high"] button,
[data-menu-anim="high"] .hero-card,
[data-menu-anim="high"] .gh-card,
[data-menu-anim="high"] .score-pill,
[data-menu-anim="high"] input,
[data-menu-anim="high"] select {
    transition: background 0.22s ease, border-color 0.22s ease, box-shadow 0.24s cubic-bezier(0.22, 1, 0.36, 1), transform 0.24s cubic-bezier(0.22, 1.35, 0.36, 1), color 0.18s ease, filter 0.18s ease !important;
}
[data-menu-anim="high"] .icon-hdr-btn svg {
    transition: transform 0.24s cubic-bezier(0.22, 1.4, 0.36, 1);
}
[data-menu-anim="high"] .switch-pill {
    transition: background 0.22s ease, box-shadow 0.22s ease, transform 0.2s ease !important;
}
[data-menu-anim="high"] .switch-pill::after {
    transition: transform 0.26s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.2s ease !important;
}
[data-menu-anim="high"] .switch-row:hover .switch-pill {
    transform: scale(1.05);
}
[data-menu-anim="high"] input[type=range]::-webkit-slider-thumb {
    transition: transform 0.2s cubic-bezier(0.22, 1.4, 0.36, 1), box-shadow 0.2s ease;
}
[data-menu-anim="high"] input[type=range]:hover::-webkit-slider-thumb {
    transform: scale(1.18);
}
[data-menu-anim="high"] .icon-hdr-btn:hover {
    transform: translateY(-1.5px);
}
[data-menu-anim="high"] .icon-hdr-btn:hover svg {
    transform: scale(1.14);
}
[data-menu-anim="high"] .btn-action-primary:hover {
    transform: translateY(-1.5px);
    box-shadow: 0 8px 22px rgba(46, 160, 67, 0.45);
}
[data-menu-anim="high"][data-ui="advanced"] .btn-action-primary:hover {
    box-shadow: 0 8px 24px rgba(var(--adv-accent-rgb, 88, 166, 255), calc(0.55 * var(--adv-glow, 0.55) + 0.15));
}
[data-menu-anim="high"] .btn-action-secondary:hover,
[data-menu-anim="high"] .help-chip:hover {
    transform: translateY(-1px);
}
[data-menu-anim="high"] .hero-card:hover {
    transform: translateY(-1px);
}
[data-menu-anim="high"] .gh-card:hover,
[data-menu-anim="high"] .lang-item:hover {
    transform: translateY(-1.5px);
}
[data-menu-anim="high"] .music-q-item:hover {
    transform: translateX(3px);
}
[data-menu-anim="high"] button:active {
    transform: scale(0.96) !important;
}
#gradeVariantsModal, #blunderGuardModal { width: min(560px, 95vw); }
#checkmateTypeModal { width: min(620px, 95vw); max-height: 90vh; max-height: 90dvh; }
#checkmateTypeList { -webkit-overflow-scrolling: touch; overscroll-behavior: contain; padding-right: 2px; }
.gv-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 7px; }
@media (max-width: 520px) { .gv-grid { grid-template-columns: minmax(0, 1fr); } }
.gv-card {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding: 7px 9px; border-radius: 8px; cursor: pointer;
    background: var(--bot-card-bg); border: 1px solid var(--bot-card-b);
    content-visibility: auto; contain-intrinsic-size: 46px;
    user-select: none; transition: border-color 0.15s, background 0.15s;
}

.gv-card:hover { border-color: var(--bot-b); }
.gv-card.active { border-color: var(--bot-primary); background: rgba(46, 160, 67, 0.1); }
.gv-card { position: relative; }
.gv-card input:checked + .switch-pill { background: var(--bot-p); }
.gv-card input:checked + .switch-pill::after { transform: translateX(14px); }
[data-ui="advanced"] .gv-card input:checked + .switch-pill {
    background: var(--adv-accent, #58a6ff);
    box-shadow: 0 0 calc(10px * var(--adv-glow, 0.55)) rgba(var(--adv-accent-rgb, 88, 166, 255), 0.55);
}
@media (pointer: coarse), (max-width: 640px) {
    .gv-card input:checked + .switch-pill::after { transform: translateX(16px); }
}
.gv-badge {
    width: 24px; height: 24px; border-radius: 50%; flex-shrink: 0;
    display: inline-flex; align-items: center; justify-content: center;
    color: #fff; font-weight: 900; font-size: 9.5px; border: 1.5px solid #fff;
    box-shadow: 0 2px 6px rgba(0,0,0,0.45);
}
.gv-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.gv-name { font-size: 11.5px; font-weight: 700; color: var(--bot-t); }
.gv-desc { font-size: 10px; color: var(--bot-t-sec); line-height: 1.3; }
#openingsModal { width: min(560px, 95vw); max-height: 90vh; max-height: 90dvh; }
.op-player-bar {
    display: flex; flex-direction: column; gap: 6px;
    padding: 8px 10px; border-radius: 9px;
    background: var(--bot-card-bg); border: 1px solid var(--bot-card-b);
}
.op-toolbar {
    display: flex; align-items: center; justify-content: space-between;
    gap: 6px; flex-wrap: wrap;
}
.op-list {
    display: flex; flex-direction: column; gap: 5px;
    max-height: 52vh; max-height: 52dvh; overflow-y: auto; padding-right: 2px;
    contain: layout style;
}
.op-row {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding: 6px 9px; border-radius: 8px;
    background: var(--bot-card-bg); border: 1px solid var(--bot-card-b);
    content-visibility: auto;
    contain-intrinsic-size: 40px;
    transition: opacity 0.15s ease, border-color 0.15s ease;
}

.op-row.on { border-color: rgba(255, 255, 255, 0.14); opacity: 1; }
.op-row.off { opacity: 0.46; }
.op-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.op-name { font-size: 12px; font-weight: 700; color: var(--bot-t); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.op-meta { font-size: 10px; color: var(--bot-t-sec); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.op-right { display: flex; align-items: center; gap: 5px; flex-shrink: 0; }
.op-pct-wrap { display: inline-flex; align-items: center; gap: 4px; margin-right: 2px; }
.op-pct {
    font-size: 10px; font-weight: 800; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    padding: 2px 5px; border-radius: 5px; line-height: 1.1; white-space: nowrap;
}
.op-pct-w { background: rgba(253, 224, 71, 0.16); color: #fde047; border: 1px solid rgba(253, 224, 71, 0.4); }
.op-pct-b { background: rgba(88, 166, 255, 0.16); color: #58a6ff; border: 1px solid rgba(88, 166, 255, 0.4); }
.op-ctog {
    width: 28px; height: 24px; padding: 0; border-radius: 6px;
    font-size: 11px; font-weight: 800;
    border: 1px solid var(--bot-b); background: var(--bot-input-bg); color: var(--bot-t-sec);
    opacity: 0.36; transition: all 0.15s ease;
    display: inline-flex; align-items: center; justify-content: center;
}
.op-ctog:hover { opacity: 0.85; }
.op-wtog.on {
    opacity: 1;
    background: rgba(255, 255, 255, 0.94); color: #0d1117;
    border-color: #fde047;
    box-shadow: 0 0 7px rgba(253, 224, 71, 0.55);
}
.op-btog.on {
    opacity: 1;
    background: #161b22; color: #58a6ff;
    border-color: #58a6ff;
    box-shadow: 0 0 7px rgba(88, 166, 255, 0.55);
}
.op-force-bar {
    padding: 7px 10px; border-radius: 9px;
    background: rgba(88, 166, 255, 0.08);
    border: 1px solid rgba(88, 166, 255, 0.28);
}
.op-builder-hint {
    font-size: 11px; font-weight: 600; color: #58a6ff;
    padding: 4px 8px; border-radius: 6px;
    background: rgba(88, 166, 255, 0.1);
}
.op-builder-wrap {
    display: flex; gap: 10px; align-items: flex-start; flex-wrap: wrap;
}
.op-mini-board {
    display: grid; grid-template-columns: repeat(8, 1fr); grid-template-rows: repeat(8, 1fr);
    width: min(240px, 100%); aspect-ratio: 1 / 1; flex-shrink: 0;
    border-radius: 7px; overflow: hidden; border: 1px solid var(--bot-b);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
}
.op-sq {
    position: relative; padding: 0; margin: 0; border: none; border-radius: 0;
    display: flex; align-items: center; justify-content: center;
    cursor: pointer; background: transparent; line-height: 1;
}
.op-sq.light { background: #eeeed2; }
.op-sq.dark { background: #769656; }
.op-sq.last::before { content: ""; position: absolute; inset: 0; background: rgba(246, 246, 105, 0.48); pointer-events: none; }
.op-sq.sel::before { content: ""; position: absolute; inset: 0; background: rgba(88, 166, 255, 0.55); pointer-events: none; }
.op-sq svg { position: relative; z-index: 1; width: 88%; height: 88%; pointer-events: none; }
.op-pc-txt { position: relative; z-index: 1; font-size: 14px; font-weight: 800; color: #111; }
.op-legal-dot {
    position: absolute; z-index: 2; width: 32%; height: 32%; border-radius: 50%;
    background: rgba(16, 24, 32, 0.34); pointer-events: none;
}
.op-cap-ring {
    position: absolute; z-index: 2; inset: 7%; border-radius: 50%;
    border: 3px solid rgba(16, 24, 32, 0.4); pointer-events: none;
}
.op-coord-r { position: absolute; top: 1px; left: 2px; font-size: 7.5px; font-weight: 800; color: rgba(0,0,0,0.45); pointer-events: none; z-index: 1; }
.op-coord-f { position: absolute; bottom: 0; right: 2px; font-size: 7.5px; font-weight: 800; color: rgba(0,0,0,0.45); pointer-events: none; z-index: 1; }
.op-builder-side {
    flex: 1 1 180px; min-width: 0; display: flex; flex-direction: column; gap: 6px;
}
.op-moves-bar {
    display: flex; flex-wrap: wrap; align-items: center; gap: 3px;
    min-height: 54px; max-height: 92px; overflow-y: auto;
    padding: 5px 6px; border-radius: 7px;
    background: var(--bot-input-bg); border: 1px solid var(--bot-b);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10.5px;
}
.op-mv-num { color: var(--bot-t-sec); font-weight: 700; margin-left: 2px; }
.op-mv-chip {
    padding: 1px 5px; border-radius: 4px; font-size: 10.5px; font-weight: 700;
    border: 1px solid var(--bot-b); background: var(--bot-card-bg); color: var(--bot-t);
    cursor: pointer; height: auto; width: auto;
}
.op-mv-chip:hover { border-color: #58a6ff; color: #58a6ff; }
.op-mv-empty, .op-chain-empty { font-size: 10.5px; color: var(--bot-t-sec); padding: 6px; }
.op-paste-details summary { font-size: 10px; color: var(--bot-t-sec); cursor: pointer; user-select: none; }
.op-chain-edit, .op-chain-del { width: 24px !important; height: 24px !important; padding: 0 !important; font-size: 11px !important; }
.op-chain-del { color: #f85149 !important; border-color: rgba(248, 81, 73, 0.35) !important; }

#langModal { width: min(320px, 92vw); }

#langList { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 6px; }
.lang-item {
    display: flex; align-items: center; gap: 8px; height: 34px; padding: 0 10px;
    background: var(--bot-card-bg); color: var(--bot-t); border: 1px solid var(--bot-b);
    border-radius: 7px; font-size: 12px; font-weight: 600; justify-content: flex-start;
}
.lang-item.active { border-color: var(--bot-primary); background: rgba(46, 160, 67, 0.14); }
.lang-flag { width: 20px; height: 14px; display: inline-flex; flex-shrink: 0; border-radius: 2px; overflow: hidden; box-shadow: 0 0 0 1px rgba(255,255,255,0.18); }
.lang-flag svg { width: 100%; height: 100%; display: block; }
.lang-name { flex: 1; text-align: left; overflow: hidden; text-overflow: ellipsis; }
.lang-check { font-size: 11px; color: var(--bot-primary); font-weight: 800; }
#heroGrid { display: flex; flex-direction: column; gap: 6px; }
#panelGrid { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.panel-col { display: flex; flex-direction: column; min-width: 0; }
#panelTabs { display: none; }
#enginePanel[data-layout="double"] #heroGrid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 6px;
}
#enginePanel[data-layout="double"] #panelGrid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 12px;
    align-items: start;
    min-width: 0;
}
#enginePanel[data-layout="double"] .panel-col {
    width: 100%;
    min-width: 0;
}
#enginePanel[data-layout="double"] .btn-stack {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 8px;
}
#enginePanel[data-layout="double"][data-narrow="true"] #heroGrid,
#enginePanel[data-layout="double"][data-narrow="true"] #panelGrid,
#enginePanel[data-layout="double"][data-narrow="true"] .btn-stack {
    display: flex;
    flex-direction: column;
    gap: 6px;
}
#enginePanel[data-layout="tabs"] #panelTabs {
    display: flex;
}
#enginePanel[data-layout="tabs"][data-tab="engine"] .col-features {
    display: none !important;
}
#enginePanel[data-layout="tabs"][data-tab="features"] .col-engine {
    display: none !important;
}
#enginePanel[data-layout="tabs"] .col-features > #sectGameFeatures {
    border-top: none;
    padding-top: 0;
}
#enginePanel[data-mode="puzzle"][data-layout]:not(.minified) {
    min-width: min(320px, calc(100vw - 16px));
}
#enginePanel[data-narrow="true"] .row {
    flex-wrap: wrap;
    gap: 4px 8px;
}
#enginePanel[data-narrow="true"] .row > label,
#enginePanel[data-narrow="true"] .switch-row > span:first-child,
#enginePanel[data-narrow="true"] .switch-row-lbl > span:first-child {
    min-width: 0;
    overflow-wrap: break-word;
}
#enginePanel[data-narrow="true"] .row > select,
#enginePanel[data-narrow="true"] .row > button,
#enginePanel[data-narrow="true"] .row > .seg-control {
    max-width: 100%;
}
#enginePanel[data-mode="puzzle"][data-layout] .game-only-ctrl,
#enginePanel[data-mode="puzzle"][data-layout] #heroGrid,
#enginePanel[data-mode="puzzle"][data-layout] #panelTabs,
#enginePanel[data-mode="puzzle"][data-layout] .btn-stack {
    display: none !important;
}
#enginePanel[data-mode="puzzle"][data-layout] #panelGrid {
    display: flex !important;
    flex-direction: column !important;
    gap: 8px !important;
}
#enginePanel[data-mode="puzzle"][data-layout] .col-engine,
#enginePanel[data-mode="puzzle"][data-layout] .col-features {
    display: flex !important;
}
#enginePanel[data-mode="puzzle"][data-layout] .col-features {
    order: -1;
}
#enginePanel[data-mode="puzzle"][data-layout] .col-features > #sectPuzzleControls {
    border-top: none !important;
    padding-top: 0 !important;
}
#enginePanel:not([data-mode="puzzle"]) .puzzle-only-ctrl {
    display: none !important;
}
#enginePanel[data-mode="puzzle"][data-layout] #sectPuzzleControls {
    display: flex !important;
}
#enginePanel:not([data-mode="variant"]) .variant-only-ctrl {
    display: none !important;
}
#enginePanel[data-mode="variant"][data-layout] .game-only-ctrl,
#enginePanel[data-mode="variant"][data-layout] .standard-only-ctrl,
#enginePanel[data-mode="variant"][data-layout] .puzzle-only-ctrl,
#enginePanel[data-mode="variant"][data-layout] #panelTabs,
#enginePanel[data-mode="variant"] ~ #tallyPanel,
#enginePanel[data-mode="variant"][data-design="new"] #wsTopBar #gradeBanner,
#enginePanel[data-mode="variant"][data-design="new"] #wsTopBar #explainerBar,
#enginePanel[data-mode="variant"][data-design="new"] .ws-nav-btn[data-wstab="openings"],
#enginePanel[data-mode="variant"][data-design="new"] .ws-nav-btn[data-wstab="play"],
#enginePanel[data-mode="variant"][data-design="new"] .ws-nav-btn[data-wstab="grading"] {
    display: none !important;
}
#enginePanel[data-mode="variant"][data-layout] #sectVariantControls {
    display: flex !important;
    border-top: none !important;
    padding-top: 0 !important;
}
#enginePanel[data-mode="variant"][data-layout]:not(.minified) {
    min-width: min(320px, calc(100vw - 16px));
}
#enginePanel[data-mode="variant"][data-layout] #heroGrid,
#enginePanel[data-mode="variant"][data-layout] #panelGrid {
    display: flex !important;
    flex-direction: column !important;
    gap: 8px !important;
}
#enginePanel[data-mode="variant"][data-layout] .col-engine,
#enginePanel[data-mode="variant"][data-layout] .col-features {
    display: flex !important;
}
#enginePanel[data-mode="variant"][data-layout] .col-features {
    order: -1;
}

/* === UNIFIED SIDEBAR WORKSPACE ("NEW" UI DESIGN) === */
.ws-active-title { display: none; }
#enginePanel[data-design="new"] .ws-active-title {
    display: inline-block;
    font-size: 12px;
    font-weight: 700;
    color: var(--bot-t);
    margin-left: 4px;
    white-space: nowrap;
}
#enginePanel[data-design="new"] .old-only-hdr { display: none !important; }
#enginePanel[data-design="new"] #panelContent { display: none !important; }
#enginePanel[data-design="new"] #rowPanelLayout { display: none !important; }
#enginePanel[data-design="new"] ~ #tallyPanel { display: none !important; }
#enginePanel[data-design="new"]:not(.minified) #unifiedWorkspace {
    display: flex !important;
    flex: 1 1 auto;
    min-height: 0;
    min-width: 0;
    overflow: hidden;
}
#enginePanel.minified #unifiedWorkspace { display: none !important; }
#wsSidebar {
    width: 152px;
    min-width: 110px;
    max-width: 280px;
    flex-shrink: 0;
    background: rgba(0, 0, 0, 0.16);
    padding: 10px 8px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    overflow-y: auto;
    overscroll-behavior: contain;
}
#wsSidebarResizer {
    width: 5px;
    flex-shrink: 0;
    cursor: col-resize;
    position: relative;
    background: transparent;
    border-left: 1px solid var(--bot-b);
    touch-action: none;
    transition: background 0.15s ease, border-color 0.15s ease;
}
#wsSidebarResizer:hover,
#wsSidebarResizer:focus-visible,
#wsSidebarResizer.dragging {
    background: rgba(var(--adv-accent-rgb, 88, 166, 255), 0.25);
    border-left-color: var(--adv-accent, #58a6ff);
    outline: none;
}
.ws-nav-group {
    display: flex;
    flex-direction: column;
    gap: 2px;
}
.ws-nav-lbl {
    font-size: 9.5px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--bot-t-sub);
    padding: 2px 8px 3px 8px;
    user-select: none;
}
.ws-nav-btn {
    width: 100%;
    height: 30px;
    padding: 0 10px;
    display: flex;
    align-items: center;
    justify-content: flex-start;
    border-radius: 7px;
    background: transparent;
    border: 1px solid transparent;
    color: var(--bot-t-sec);
    font-size: 12px;
    font-weight: 600;
    text-align: left;
    transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}
.ws-nav-btn:hover {
    background: rgba(255, 255, 255, 0.06);
    color: var(--bot-t);
    filter: none;
}
.ws-nav-btn.active {
    background: rgba(var(--adv-accent-rgb, 88, 166, 255), 0.16);
    color: #ffffff;
    border-color: rgba(var(--adv-accent-rgb, 88, 166, 255), 0.42);
}
#enginePanel:not([data-ui="advanced"]) .ws-nav-btn.active {
    background: rgba(46, 160, 67, 0.18);
    color: var(--bot-t);
    border-color: rgba(46, 160, 67, 0.48);
}
#wsStage {
    flex: 1 1 auto;
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
}
#wsTopBar {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px 14px 8px 14px;
    border-bottom: 1px solid var(--bot-b);
    background: rgba(255, 255, 255, 0.015);
    flex-shrink: 0;
}
#wsTopBar #heroGrid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 8px;
}
#wsTopBar .hero-card {
    height: 50px;
    min-height: 50px;
    max-height: 50px;
}
#wsPages {
    flex: 1 1 auto;
    min-height: 0;
    min-width: 0;
    overflow-y: auto;
    overflow-x: hidden;
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
    padding: 12px 14px 16px 14px;
}
.ws-page {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
}
.ws-page > .sect {
    border-top: none !important;
    padding-top: 0 !important;
}
.ws-page > .btn-stack {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 8px;
    margin-top: 6px;
}
.ws-page > .modal-body,
.ws-card > .modal-body {
    padding: 0 !important;
    overflow: visible !important;
    flex: none !important;
}
.ws-page[data-wspage="visuals"] > .modal-body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 12px;
    align-items: stretch;
}
.ws-page[data-wspage="models"] .sect,
.ws-page[data-wspage="style"] .sect {
    border-top: none;
    padding-top: 0;
}
.ws-page[data-wspage="history"] .gh-list {
    max-height: none;
}
.ws-page[data-wspage="openings"] .op-list {
    max-height: none;
}
.ws-page[data-wspage="audio"] #musicQueueList {
    max-height: 240px;
}
.ws-page[data-wspage="grading"] #gradeBreakdown {
    padding: 2px 0 !important;
    overflow: visible !important;
}
.ws-card > .sect {
    border-top: none !important;
    padding-top: 0 !important;
}
.ws-card > .sub-panel-card {
    border: none !important;
    background: transparent !important;
    padding: 2px 0 0 0 !important;
}
#enginePanel[data-mode="puzzle"][data-design="new"] #wsTopBar #heroGrid,
#enginePanel[data-mode="puzzle"][data-design="new"] #wsTopBar #sessionMiniBar,
#enginePanel[data-mode="puzzle"][data-design="new"] #wsTopBar #gradeBanner,
#enginePanel[data-mode="puzzle"][data-design="new"] #wsTopBar #explainerBar,
#enginePanel[data-mode="puzzle"][data-design="new"] .ws-nav-btn[data-wstab="openings"],
#enginePanel[data-mode="puzzle"][data-design="new"] .ws-nav-btn[data-wstab="grading"] {
    display: none !important;
}
@media (max-width: 720px) {
    .ws-page[data-wspage="visuals"] > .modal-body {
        grid-template-columns: minmax(0, 1fr);
    }
}
@media (max-width: 640px) {
    #enginePanel[data-design="new"]:not(.minified) #unifiedWorkspace {
        flex-direction: column !important;
    }
    #wsSidebarResizer { display: none !important; }
    #wsSidebar {
        width: 100% !important;
        max-width: none;
        flex-direction: row;
        flex-wrap: nowrap;
        overflow-x: auto;
        overflow-y: hidden;
        border-right: none;
        border-bottom: 1px solid var(--bot-b);
        padding: 6px 8px;
        gap: 6px;
    }
    .ws-nav-group {
        flex-direction: row;
        gap: 4px;
        flex-shrink: 0;
    }
    .ws-nav-lbl { display: none; }
    .ws-nav-btn {
        width: auto;
        height: 28px;
        padding: 0 10px;
        white-space: nowrap;
    }
    #wsTopBar { padding: 8px 10px; }
    #wsTopBar #heroGrid { grid-template-columns: minmax(0, 1fr); }
    #wsPages { padding: 10px; }
    .ws-page > .btn-stack { grid-template-columns: minmax(0, 1fr); }
}

#tallyPanel {
    position: fixed;
    top: {{REPORT_TOP}}px;
    right: {{REPORT_RIGHT}};
    left: {{REPORT_LEFT}};
    width: {{REPORT_W}};
    height: {{REPORT_H}};
    min-width: {{REPORT_MIN_W}}px;
    min-height: {{REPORT_MIN_H}}px;
    max-width: calc(100vw - 24px);
    max-height: calc(100vh - 24px);
    max-height: calc(100dvh - 24px);
    background: var(--bot-bg);
    color: var(--bot-t);
    border: 1px solid var(--bot-b);
    border-radius: 12px;
    box-shadow: 0 20px 48px rgba(0,0,0,0.65);
    z-index: 10001;
    display: none;
    flex-direction: column;
    resize: both;
    overflow: hidden;
    contain: layout style;
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);
    opacity: {{MENU_OPACITY}};
    pointer-events: auto;
}

#tallyHeader {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 8px 12px;
    border-bottom: 1px solid var(--bot-b);
    background: rgba(255,255,255,0.03);
    cursor: move;
    user-select: none;
    touch-action: none;
    font-size: 12px;
    font-weight: 700;
}
#discordToast {
    position: fixed;
    right: 16px;
    bottom: 16px;
    width: min(304px, calc(100vw - 24px));
    background: var(--bot-bg);
    color: var(--bot-t);
    border: 1px solid var(--bot-b);
    border-radius: 14px;
    box-shadow: 0 20px 48px -8px rgba(0,0,0,0.75), 0 0 0 1px rgba(255,255,255,0.06) inset;
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);
    z-index: 10002;

    padding: 12px 14px;
    display: none;
    flex-direction: column;
    gap: 9px;
    opacity: 0;
    transform: translateX(calc(100% + 32px));
    transition: transform 0.36s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.28s ease;
    pointer-events: auto;
}
#discordToast.visible {
    opacity: var(--bot-toast-op, {{MENU_OPACITY}});
    transform: translateX(0);
}
#discordToast .toast-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}
#discordToast .toast-brand {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12.5px;
    font-weight: 700;
    color: var(--bot-t);
    min-width: 0;
}
#discordToast .toast-icon {
    width: 24px;
    height: 24px;
    border-radius: 7px;
    background: rgba(88, 101, 242, 0.18);
    border: 1px solid rgba(88, 101, 242, 0.38);
    color: #7289da;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
}
#discordToast .toast-icon svg { width: 14px; height: 14px; display: block; }
#discordToast .toast-desc {
    font-size: 11.5px;
    color: var(--bot-t-sec);
    line-height: 1.4;
}
#discordToast .toast-link {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    height: 30px;
    padding: 0 12px;
    border-radius: 7px;
    background: #5865f2;
    color: #ffffff;
    text-decoration: none;
    font-size: 12px;
    font-weight: 600;
    border: 1px solid rgba(255,255,255,0.14);
    transition: filter 0.15s, transform 0.1s;
}
#discordToast .toast-link:hover { filter: brightness(1.1); }
#discordToast .toast-link:active { transform: scale(0.98); }
#discordToast .toast-url {
    font-size: 10.5px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    color: var(--bot-t-sec);
    text-align: center;
    user-select: all;
}


.modal-overlay {
    position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; height: 100dvh;
    background: rgba(0, 0, 0, 0.28) !important;
    z-index: 10000;
    display: none;
    justify-content: center;
    align-items: center;
    pointer-events: auto;
}
.modal-window {
    background: var(--bot-bg);
    color: var(--bot-t);
    border: 1px solid var(--bot-b);
    border-radius: 14px;
    width: min(380px, 94vw);
    height: auto;
    max-height: 92vh;
    max-height: 92dvh;
    display: flex;
    flex-direction: column;
    box-shadow: 0 24px 60px rgba(0,0,0,0.7);
    overflow: hidden;
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);

    transform: translateZ(0);
    contain: layout;
    opacity: {{MENU_OPACITY}};
    transition: opacity 0.15s ease;
}
#localModal {
    width: min(460px, 94vw);
}
.modal-header {
    display: flex; justify-content: space-between; align-items: center;
    padding: 10px 16px;
    border-bottom: 1px solid var(--bot-b);
    background: rgba(255,255,255,0.02);
    flex-shrink: 0;
}
.modal-header h3 { margin: 0; font-size: 13.5px; font-weight: 700; color: var(--bot-t); }
.modal-close-btn {
    display: flex; align-items: center; justify-content: center;
    background: transparent; color: var(--bot-t-sec); font-size: 18px; line-height: 1;
    height: 24px; width: 24px; padding: 0; border-radius: 5px;
}
.modal-close-btn:hover { background: var(--bot-btn-bg); color: var(--bot-t); }

.modal-body {
    padding: 14px 16px;
    overflow-y: auto;
    flex: 0 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
    contain: style;
    -webkit-overflow-scrolling: touch;
    overscroll-behavior: contain;
    color: var(--bot-t);
}
#sectHighlightColor .row > label {
    min-width: 74px;
}

.status-badge {
    padding: 3px 9px;
    border-radius: 20px;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.5px;
    text-transform: uppercase;
    display: inline-flex;
    align-items: center;
    gap: 4px;
}
.status-badge.active {
    background: rgba(46, 160, 67, 0.18);
    color: #3fb950;
    border: 1px solid rgba(63, 185, 80, 0.4);
}
.status-badge.cached {
    background: rgba(56, 139, 253, 0.18);
    color: #58a6ff;
    border: 1px solid rgba(88, 166, 255, 0.4);
}
.status-badge.downloading {
    background: rgba(210, 153, 34, 0.18);
    color: #d29922;
    border: 1px solid rgba(210, 153, 34, 0.4);
}
.status-badge.uninstalled {
    background: rgba(139, 148, 158, 0.12);
    color: var(--bot-t-sec);
    border: 1px solid rgba(139, 148, 158, 0.25);
}
.status-badge.error {
    background: rgba(248, 81, 73, 0.18);
    color: #f85149;
    border: 1px solid rgba(248, 81, 73, 0.4);
}
.progress-track {
    width: 100%; height: 8px; border-radius: 4px;
    background: var(--bot-track-bg); overflow: hidden;
    position: relative; margin-top: 4px;
    border: 1px solid rgba(255,255,255,0.05);
}
.progress-fill {
    height: 100%; width: 0%;
    background: linear-gradient(90deg, #1f6feb 0%, #2ea043 50%, #3fb950 100%);
    border-radius: 4px;
    transition: width 0.15s cubic-bezier(0.4, 0, 0.2, 1);
}
.slider-group { display: flex; align-items: center; gap: 8px; flex: 1; }
.slider-group span { font-size: 11px; color: var(--bot-t-sec); min-width: 14px; }
.modal-overlay {
    padding: max(8px, env(safe-area-inset-top)) max(8px, env(safe-area-inset-right)) max(8px, env(safe-area-inset-bottom)) max(8px, env(safe-area-inset-left));
}
.op-list, .rp-mv-list, #musicQueueList, #gradeBreakdown {
    -webkit-overflow-scrolling: touch;
    overscroll-behavior: contain;
}
@media (max-width: 720px) {
    .rp-mv-list { max-height: 220px; }
    .rp-eval-wrap { width: 16px; }
    .rp-ctrl-bar { justify-content: center; }
}
@media (max-width: 640px) {
    #enginePanel:not(.minified) {
        max-width: calc(100vw - 16px - env(safe-area-inset-left) - env(safe-area-inset-right)) !important;
        max-height: calc(100dvh - 16px - env(safe-area-inset-top) - env(safe-area-inset-bottom)) !important;
        border-radius: 16px;
    }
    #enginePanel[data-layout="double"] #heroGrid,
    #enginePanel[data-layout="double"] #panelGrid,
    #enginePanel[data-layout="double"] .btn-stack {
        display: flex !important;
        flex-direction: column !important;
        gap: 8px !important;
    }
    #enginePanel.minified {
        max-width: calc(100vw - 16px) !important;
        height: 42px !important;
        min-height: 42px !important;
        max-height: 42px !important;
    }
    #miniHud {
        overflow: hidden;
        min-width: 0;
        max-width: 100%;
        gap: 5px;
    }
    #hudChevron { width: 24px; height: 24px; }
    #panelHeader {
        padding: 8px 10px 6px 10px;
        gap: 4px;
    }
    #panelContent {
        padding: 10px 16px 14px 16px;
        margin-right: 0;
        scrollbar-gutter: auto;
    }
    .row { flex-wrap: wrap; gap: 4px 8px; }
    .row > label, .switch-row > span:first-child { min-width: 0; overflow-wrap: break-word; }
    .row > select, .row > button, .row > .seg-control, .local-srv-inp { max-width: 100%; }
    .modal-overlay {
        height: 100vh;
        height: 100dvh;
    }
    .modal-window, #modal.modal-two-col, #localModal, #advUiModal, #studioModal, #openingsModal, #hideItemsModal, #hideUiConfirmModal, #configSectionsModal, #gradeVariantsModal, #blunderGuardModal, #checkmateTypeModal, #historyModal, #musicModal, #configPreviewModal {
        width: min(460px, calc(100vw - 16px)) !important;
        max-height: 90dvh !important;
    }
    #replayModal {
        width: calc(100vw - 16px) !important;
        max-height: 92dvh !important;
    }
    .modal-body { padding: 12px; }
    #tallyPanel {
        width: min(300px, calc(100vw - 16px)) !important;
        min-width: 220px !important;
        max-width: calc(100vw - 16px) !important;
        max-height: calc(100dvh - 16px) !important;
    }
    #discordToast {
        right: max(8px, env(safe-area-inset-right));
        bottom: max(8px, env(safe-area-inset-bottom));
        width: min(304px, calc(100vw - 16px));
    }
}
@media (max-width: 480px) {
    .hide-items-grid { grid-template-columns: minmax(0, 1fr); }
    .skin-row { grid-template-columns: repeat(auto-fit, minmax(60px, 1fr)); }
    #panelHeader .icon-hdr-btn { min-width: 28px; height: 28px; padding: 0 5px !important; font-size: 10px; }
    #segPzSpeed, #rowPanelLayout .seg-control, #segMenuAnim, #segRematchMode { width: 100% !important; }
    #studioModal .row > select, #modal .row > select, .local-srv-inp { width: 100% !important; }
    .music-vol-wrap { width: 100%; }
}
@media (max-width: 420px) {
    .ver-badge { display: none; }
    .hud-adv { max-width: 82px; }
}
@media (max-width: 340px) {
    #langList { grid-template-columns: minmax(0, 1fr); }
}
@media (pointer: coarse), (max-width: 640px) {
    #enginePanel, #tallyPanel { resize: none !important; }
    #panelHeader { padding: 10px 14px 7px 14px; }
    #panelContent { padding: 10px 16px 14px 16px; margin-right: 0; scrollbar-gutter: auto; }
    button, .seg-btn, .switch-row, .switch-row-lbl, .gv-card, .sub-fold-btn {
        touch-action: manipulation;
        -webkit-tap-highlight-color: transparent;
    }
    .sf-panel-resize-handle[data-resize="n"] { height: 12px; left: 14px; right: 14px; }
    .sf-panel-resize-handle[data-resize="s"] { height: 12px; left: 14px; right: 14px; }
    .sf-panel-resize-handle[data-resize="e"],
    .sf-panel-resize-handle[data-resize="w"] { width: 12px; top: 14px; bottom: 14px; }
    .row, .switch-row { min-height: 36px !important; }
    .sub-fold-btn { width: 24px; height: 24px; min-width: 24px; font-size: 12px; }
    .btn-action-primary, .btn-action-secondary, .lang-item, .music-ctrl-btn, .music-play-btn { min-height: 34px; }
    .icon-hdr-btn { min-width: 30px; height: 28px; }
    #minBtn { width: 28px; height: 28px; }
    .modal-close-btn { width: 30px; height: 30px; }
    .seg-btn { min-height: 28px; }
    .switch-pill { width: 36px; height: 20px; border-radius: 10px; }
    .switch-pill::after { width: 16px; height: 16px; }
    .switch-row input:checked + .switch-pill::after { transform: translateX(16px); }
    input[type=range] { height: 24px; }
    input[type=range]::-webkit-slider-thumb { width: 20px; height: 20px; margin-top: -8px; }
    input[type=range]::-moz-range-thumb { width: 20px; height: 20px; }
    .dual-dot { width: 18px; height: 18px; }
}
@media (pointer: coarse) {
    input[type="text"], input[type="number"], input[type="url"], input[type="search"], select, textarea { font-size: 16px !important; min-height: 32px; }
    input[type="number"] { min-width: 58px; }
}
`;
    });

    // --- module: ui/templates/panel-html.js ---
    __BC.define("ui/templates/panel-html.js", function (module, exports, require) {
        const { LOCAL_ENGINES } = require("engines/registry.js");
        const { state, settings } = require("core/state.js");
        const { getScriptVersion, isMobileDevice, isPuzzlePage, isMultiplayerPuzzlePage, isLichessTrainingPage, isFogOfWarContext, isFairyVariantContext, isBughouseContext, getVariantDisplayInfo, isWasmThreadsSupported, isWasmSimdSupported } = require("core/config.js");
        const { resolveAutoSkillTcSelection } = require("analysis/human-gradient.js");
        const { STREAMER_COUNTRIES } = require("features/cosmetics-streamer.js");
        const { MUSIC_ICONS } = require("features/music-player.js");
        const { t, tt, escapeHtml } = require("i18n/index.js");
        const rawStyles = require("ui/styles.css");

        function renderStyles({ settings, savedW, savedH, initSize, reportGeom }) {
            const tokens = {
                "{{THEME_BG}}": settings.themeBg,
                "{{THEME_BORDER}}": settings.themeBorder,
                "{{THEME_PRIMARY}}": settings.themePrimary,
                "{{THEME_TEXT}}": settings.themeText,
                "{{SAVED_W}}": savedW,
                "{{SAVED_H}}": savedH,
                "{{MIN_W}}": initSize.minW,
                "{{MENU_OPACITY}}": settings.menuOpacity,
                "{{REPORT_TOP}}": reportGeom.y === "auto" ? 64 : reportGeom.y,
                "{{REPORT_RIGHT}}": reportGeom.x === "auto" ? reportGeom.right + "px" : "auto",
                "{{REPORT_LEFT}}": reportGeom.x === "auto" ? "auto" : reportGeom.x + "px",
                "{{REPORT_W}}": reportGeom.w,
                "{{REPORT_H}}": reportGeom.h,
                "{{REPORT_MIN_W}}": reportGeom.minW,
                "{{REPORT_MIN_H}}": reportGeom.minH
            };
            let css = rawStyles;
            for (const [tok, val] of Object.entries(tokens)) {
                css = css.split(tok).join(String(val).replace(/<\/style/gi, ""));
            }
            return css;
        }

        function buildPanelHtml({ STOCKFISH_ICON, initLayout, savedW, savedH, initSize, reportGeom, isMini }) {
            const style = renderStyles({ settings, savedW, savedH, initSize, reportGeom });
            const folded = (k) => Boolean(settings.collapsedSubpanels?.[k]);
            const foldBtn = (k, show) => `<button type="button" class="sub-fold-btn" data-fold="${k}" data-i18n-title="toggleSubpanel" aria-expanded="${folded(k) ? "false" : "true"}" title="${escapeHtml(tt("toggleSubpanel") || "Collapse / expand options")}" style="display:${show ? "inline-flex" : "none"};">▾</button>`;
            const cardFoldBtn = (k) => `<button type="button" class="sub-fold-btn card-fold-btn" data-cardfold="${k}" aria-expanded="${folded(k) ? "false" : "true"}" title="Collapse / expand section">▾</button>`;
            const isMobileInit = isMobileDevice();
            const isPzInit = isPuzzlePage();
            const isFairyInit = !isPzInit && isFairyVariantContext();
            const initMode = isPzInit ? "puzzle" : (isFairyInit ? "variant" : "game");
            const tcSelInit = resolveAutoSkillTcSelection();
            const tcPresetOptsInit = tcSelInit.presets.map((p) => `<option value="${escapeHtml(p.id)}"${tcSelInit.presetId === p.id ? " selected" : ""}>${escapeHtml(p.label)}</option>`).join("");
            const initVarDisp = isFairyInit ? getVariantDisplayInfo() : { text: "Standard", state: "ok" };
            const allowThreadsInit = isWasmThreadsSupported() && isWasmSimdSupported();
            const isFogInit = isFairyInit && isFogOfWarContext();
            const isBugInit = isFairyInit && !isFogInit && isBughouseContext();
            const initModels = isFogInit
                ? LOCAL_ENGINES.filter(e => e.fogOnly)
                : (isFairyInit
                    ? LOCAL_ENGINES.filter(e => e.isFairy && !e.fogOnly && (!e.bughouseOnly || isBugInit) && (!e.requiresIsolation || allowThreadsInit))
                    : LOCAL_ENGINES.filter(e => !e.isFairy && (!e.requiresIsolation || allowThreadsInit)));
            const initPrefModel = isFogInit ? "obscuro_fow" : (isFairyInit ? (settings.varModelId || (allowThreadsInit ? "fairy_mt" : "fairy_st")) : (settings.localModelId || "sf19_lite"));
            const initSelModel = initModels.some(e => e.id === initPrefModel)
                ? initPrefModel
                : (initModels.some(e => e.id === "sf19_lite") ? "sf19_lite" : (initModels[0]?.id || initPrefModel));
            return `
        <style>${style}</style>
        <div id="enginePanel" data-design="${settings.uiDesign === "new" ? "new" : "old"}" data-layout="${initLayout}" data-compact="${settings.compactMode ? "true" : "false"}" data-tab="${state.activeMainTab || "engine"}" data-mode="${initMode}" data-mobile="${isMobileInit ? "true" : "false"}" class="${isMini ? "minified" : ""}${(!state.uiVisible && settings.streamerHideTargets?.panel !== false) ? " ui-hidden" : ""}">
            <div id="miniHud" data-i18n-title="miniHud" title="Drag to move · Click to expand">
                <span id="hudIcon">${STOCKFISH_ICON}</span>
                <span id="hudScore" class="score-pill">0.0</span>
                <span id="hudAdv" class="hud-adv" data-i18n="readyLbl">Ready</span>
                <span class="hud-sep"></span>
                <span id="hudMove" class="hud-move">--</span>
                <span class="hud-sep"></span>
                <span id="hudTime" class="hud-time">0.0s</span>
                <span id="hudGrade" class="hud-grade"></span>
                <span id="hudChevron" data-i18n-title="expandPanel" title="Expand Panel">▲</span>
            </div>
            <div id="panelHeader">
                <div class="header-left">
                    <span class="engine-live-dot"></span>
                    <span id="minBtn" data-i18n-title="minBtn" title="Collapse to Mini HUD">▼</span>
                    <span id="scriptVerBadge" class="ver-badge" title="Script Version: ${escapeHtml(getScriptVersion())}">${escapeHtml(getScriptVersion())}</span>
                    <span id="wsActiveTitle" class="ws-active-title">Engine</span>
                </div>
                <div class="header-right">
                    <button id="btnVisuals" class="icon-hdr-btn old-only-hdr" data-i18n="visuals" data-i18n-title="visuals" style="padding:0 10px; font-weight:600;">Visuals</button>
                    <button id="btnStudio" class="icon-hdr-btn old-only-hdr" data-i18n="studio" data-i18n-title="studio" style="padding:0 9px; font-weight:600;" title="Custom Pieces, Board, Mouse &amp; Sounds">Studio</button>
                    <button id="btnHistory" class="icon-hdr-btn" data-i18n-title="history" title="Game History" aria-label="History"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg></button>
                    <button id="btnMusic" class="icon-hdr-btn" data-i18n-title="music" title="Background Music" aria-label="Music"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg></button>
                    <button id="btnLang" class="icon-hdr-btn" data-i18n-title="language" title="Language" aria-label="Language"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg></button>
                    <button id="btnDiscord" class="icon-hdr-btn" data-i18n-title="discord" title="Join our Discord community server." aria-label="Discord"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg></button>
                </div>
            </div>
            <div id="unifiedWorkspace" style="display:none;" data-wstab="engine">
                <aside id="wsSidebar" aria-label="Workspace navigation">
                    <div class="ws-nav-group">
                        <div class="ws-nav-lbl">Core</div>
                        <button type="button" class="ws-nav-btn active" data-wstab="engine">Engine</button>
                        <button type="button" class="ws-nav-btn" data-wstab="play">Play</button>
                        <button type="button" class="ws-nav-btn" data-wstab="grading">Grading</button>
                        <button type="button" class="ws-nav-btn" data-wstab="models">Models</button>
                        <button type="button" class="ws-nav-btn" data-wstab="openings">Openings</button>
                    </div>
                    <div class="ws-nav-group">
                        <div class="ws-nav-lbl">Customize</div>
                        <button type="button" class="ws-nav-btn" data-wstab="visuals">Visuals</button>
                        <button type="button" class="ws-nav-btn" data-wstab="studio">Studio</button>
                        <button type="button" class="ws-nav-btn" data-wstab="style">Style</button>
                    </div>
                </aside>
                <div id="wsSidebarResizer" role="separator" aria-orientation="vertical" aria-label="Resize sidebar" tabindex="0" title="Drag to resize sidebar (double-click to reset)"></div>
                <div id="wsStage">
                    <div id="wsTopBar"></div>
                    <div id="wsPages">
                        <section class="ws-page active" data-wspage="engine"></section>
                        <section class="ws-page" data-wspage="play" style="display:none;"></section>
                        <section class="ws-page" data-wspage="grading" style="display:none;"></section>
                        <section class="ws-page" data-wspage="models" style="display:none;"></section>
                        <section class="ws-page" data-wspage="openings" style="display:none;"></section>
                        <section class="ws-page" data-wspage="visuals" style="display:none;"></section>
                        <section class="ws-page" data-wspage="studio" style="display:none;"></section>
                        <section class="ws-page" data-wspage="style" style="display:none;"></section>
                    </div>
                </div>
            </div>
            <div id="panelContent">
                <div id="panelInner">
                <div id="heroGrid">
                    <!-- Move Recommendation Card -->
                    <div class="hero-card">
                        <div id="moveResult">${state.lastMoveResult}</div>
                    </div>

                    <!-- Live Position & Eval Status Card -->
                    <div class="hero-card">
                        <div id="statusBox">${state.lastLiveResult}</div>
                    </div>
                </div>
                <div id="sessionMiniBar" class="game-only-ctrl" style="display:flex; align-items:center; justify-content:space-between; gap:6px; height:24px; min-height:24px; padding:0 9px; border-radius:6px; background:var(--bot-card-bg); border:1px solid var(--bot-card-b); font-size:11px; font-family:ui-monospace,SFMono-Regular,Menlo,monospace; white-space:nowrap; overflow:hidden; flex-shrink:0;"><span data-i18n="sessionLbl" style="color:var(--bot-t-sec); font-weight:600;">Session:</span> <span><b>0W</b> - <b>0L</b> <span style="color:#8b949e; font-weight:700;">(+0)</span></span></div>
                <div id="gradeBanner" class="standard-only-ctrl" data-i18n-title="gradeBanner" title="Click to open Report panel" style="display:none; align-items:center; justify-content:space-between; gap:6px; height:34px; min-height:34px; max-height:34px; padding:0 10px; border-radius:8px; background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); font-size:11.5px; cursor:pointer; user-select:none; overflow:hidden; white-space:nowrap; flex-shrink:0; box-sizing:border-box;"></div>
                <div id="explainerBar" class="game-only-ctrl standard-only-ctrl explainer-bar" data-open="false" style="display:none;">
                    <div id="explainerHead" class="exp-head" role="button" tabindex="0" aria-expanded="false">
                        <span id="explainerIcon" class="exp-icon">i</span>
                        <span id="explainerHeadline" class="exp-headline" data-i18n="expWait">Play or analyze a position to see why.</span>
                        <span id="explainerEval" class="exp-eval" style="display:none;"></span>
                        <div class="exp-mode-pills">
                            <button type="button" id="explainerTabBest" class="exp-pill active" data-i18n="expBestTab">Best</button>
                            <button type="button" id="explainerTabLast" class="exp-pill" data-i18n="expLastTab">Last</button>
                        </div>
                        <span id="explainerCaret" class="exp-caret">▾</span>
                    </div>
                    <div id="explainerBody" class="exp-body" style="display:none;"></div>
                </div>
                <div id="pzTempSolDisplay" class="hero-card" style="display:none; flex-direction:row; align-items:center; justify-content:space-between; gap:8px; height:48px; min-height:48px; max-height:48px; padding:0 12px; border-color:rgba(63,185,80,0.35); background:linear-gradient(135deg, rgba(46,160,67,0.14) 0%, rgba(255,255,255,0.03) 100%);">
                    <span id="pzSolLbl" style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.06em; color:#3fb950;">Solution</span>
                    <span id="pzSolVal" style="font-size:19px; font-weight:800; color:var(--bot-primary); font-family:ui-monospace,SFMono-Regular,Menlo,monospace; letter-spacing:0.03em; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">--</span>
                </div>

                <div id="panelTabs" class="seg-control">
                    <button type="button" id="tabEngine" class="seg-btn ${state.activeMainTab !== "features" ? "active" : ""}" data-i18n="tabEngine">Engine</button>
                    <button type="button" id="tabFeatures" class="seg-btn ${state.activeMainTab === "features" ? "active" : ""}" data-i18n="tabFeatures">Features</button>
                </div>

                <div id="panelGrid">
                <div class="panel-col col-engine">
                <!-- Engine & Analysis Section -->
                <div class="sect" style="border-top:none; padding-top:0;">
                    <div class="sect-title game-only-ctrl standard-only-ctrl" data-i18n="engineMode">Engine Mode</div>
                    <div class="seg-control game-only-ctrl standard-only-ctrl" data-i18n-title="mode">
                        <button id="segCloud" class="seg-btn ${settings.engineMode!=='local'?'active':''}" data-i18n="cloud">Cloud</button>
                        <button id="segLocal" class="seg-btn ${settings.engineMode==='local'?'active':''}" data-i18n="local">Local</button>
                    </div>
                    <label class="switch-row game-only-ctrl standard-only-ctrl" id="rowAutoFallback" style="display:${settings.engineMode !== "local" ? "flex" : "none"};" data-i18n-title="autoSwitch">
                        <span data-i18n="autoSwitch">Auto-Switch</span>
                        <input type="checkbox" id="chkAutoFallback" ${settings.autoFallback ? "checked" : ""}>
                        <span class="switch-pill"></span>
                    </label>
                    <label class="switch-row game-only-ctrl" data-i18n-title="autoRun">
                        <span data-i18n="autoAnalyze">Auto-Analyze</span>
                        <input type="checkbox" id="chkRun" ${settings.autoRun ? "checked" : ""}>
                        <span class="switch-pill"></span>
                    </label>

                    <div class="game-only-ctrl standard-only-ctrl" id="wrapGameEngineExtras" style="display:flex; flex-direction:column; gap:var(--bot-gap, 5px);">
                    <div class="row" id="rowFocus" data-i18n-title="focus">
                        <label class="switch-lbl-wrap">${foldBtn("focus", settings.engineFocus === "custom")}<span id="lblFocusTitle" data-i18n="engineFocus">Engine Focus</span></label>
                        <select id="selFocus" style="width:146px; font-size:11.5px;">
                            <option value="balanced" data-i18n="focusBalanced" ${settings.engineFocus==="balanced"?"selected":""}>Balanced (#1 Best)</option>
                            <option value="aggressive" data-i18n="focusAggressive" ${settings.engineFocus==="aggressive"?"selected":""}>Aggressive (Tactics)</option>
                            <option value="tal" data-i18n="focusTal" ${settings.engineFocus==="tal"?"selected":""}>Mikhail Tal (Attack/Sac)</option>
                            <option value="brilliant" data-i18n="focusBrilliant" ${settings.engineFocus==="brilliant"?"selected":""}>Brilliant Hunter (!!)</option>
                            <option value="hyper_brilliant" data-i18n="focusHyperBrilliant" ${settings.engineFocus==="hyper_brilliant"?"selected":""}>Hyper-Brilliancy (Max Chaos)</option>
                            <option value="gambit" data-i18n="focusGambit" ${settings.engineFocus==="gambit"?"selected":""}>Gambits &amp; Sacrifices</option>
                            <option value="traps" data-i18n="focusTraps" ${settings.engineFocus==="traps"?"selected":""}>Traps &amp; Scholar's Mate</option>
                            <option value="initiative" data-i18n="focusInitiative" ${settings.engineFocus==="initiative"?"selected":""}>Initiative / Pressure</option>
                            <option value="safety" data-i18n="focusSafety" ${settings.engineFocus==="safety"?"selected":""}>King Safety (Solid)</option>
                            <option value="conversion" data-i18n="focusConversion" ${settings.engineFocus==="conversion"?"selected":""}>Conversion (Endgame)</option>
                            <option value="custom" data-i18n="focusCustom" ${settings.engineFocus==="custom"?"selected":""}>Custom...</option>
                        </select>
                    </div>
                    <div id="lblFocusNote" style="display:none; font-size:10.5px; color:#d29922; text-align:right;"></div>
                    <div id="rowFocusCustom" style="display:${(settings.engineFocus==="custom" && !folded("focus"))?"flex":"none"}; flex-direction:column; gap:5px; padding:7px 9px; border-radius:8px; background:var(--bot-card-bg); border:1px solid var(--bot-card-b);">
                        <div class="row"><label style="font-size:11px;" data-i18n="atkTactics">Attack / Tactics</label><div class="slider-group"><input type="range" id="inpFocusAtk" min="0" max="100" step="5" value="${settings.focusAttack}"><span id="lblFocusAtk" style="width:28px; text-align:right; font-family:monospace;">${settings.focusAttack}</span></div></div>
                        <div class="row"><label style="font-size:11px;" data-i18n="kingSafety">King Safety</label><div class="slider-group"><input type="range" id="inpFocusSaf" min="0" max="100" step="5" value="${settings.focusSafety}"><span id="lblFocusSaf" style="width:28px; text-align:right; font-family:monospace;">${settings.focusSafety}</span></div></div>
                        <div class="row"><label style="font-size:11px;" data-i18n="simplify">Simplify / Trades</label><div class="slider-group"><input type="range" id="inpFocusSim" min="0" max="100" step="5" value="${settings.focusSimplify}"><span id="lblFocusSim" style="width:28px; text-align:right; font-family:monospace;">${settings.focusSimplify}</span></div></div>
                        <div class="row"><label style="font-size:11px;" data-i18n="maxRisk">Max Risk (cp)</label><div class="slider-group"><input type="range" id="inpFocusTol" min="10" max="100" step="5" value="${settings.focusTolerance}"><span id="lblFocusTol" style="width:28px; text-align:right; font-family:monospace;">${settings.focusTolerance}</span></div></div>
                    </div>
                    <div class="switch-row switch-row-foldable" id="rowAutoSkill" data-i18n-title="autoSkill">
                        ${foldBtn("autoSkill", settings.autoSkill)}
                        <label class="switch-row-lbl" for="chkAutoSkill">
                            <span style="display:inline-flex; align-items:center; gap:5px; min-width:0; white-space:nowrap; overflow:hidden;">
                                <span data-i18n="autoSkill">Auto-Skill</span>
                                <span id="lblAutoSkillLive" style="display:${settings.autoSkill ? "inline" : "none"}; font-size:10px; line-height:1; font-family:monospace; color:#58a6ff; font-weight:700; white-space:nowrap;">${settings.autoSkillAvg}</span>
                            </span>
                            <input type="checkbox" id="chkAutoSkill" ${settings.autoSkill ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                    </div>
                    <div id="rowAutoSkillOpts" style="display:${(settings.autoSkill && !folded("autoSkill")) ? "flex" : "none"}; flex-direction:column; gap:5px; padding:6px 8px; border-radius:7px; background:var(--bot-card-bg); border:1px solid var(--bot-card-b);">
                        <div id="lblAutoSkillMode" style="font-size:10px; color:#58a6ff; font-weight:600; line-height:1.25;"></div>
                        <div class="row" style="gap:5px;">
                            <span style="font-size:11px; color:var(--bot-t-sec); white-space:nowrap;" data-i18n="cmGoalElo">Goal Elo</span>
                            <div style="display:flex; align-items:center; gap:4px;">
                                <input type="number" id="inpAutoSkillGoal" min="600" max="3000" step="25" value="${settings.autoSkillGoalElo ?? 1500}" style="width:56px; height:22px; padding:1px 3px; font-size:11px;">
                                <button type="button" id="btnAutoSkillPreset" class="btn-action-secondary" style="height:22px; padding:0 8px; font-size:10px; white-space:nowrap;" data-i18n="cmAutoSet">Auto-Set</button>
                            </div>
                        </div>
                        <div class="row" id="rowAutoSkillTc" style="gap:5px;">
                            <select id="selAutoSkillMode" aria-label="Game Mode" style="flex:0 0 76px; width:76px; height:23px; padding:1px 4px; font-size:11px;">
                                <option value="bullet" ${tcSelInit.mode === "bullet" ? "selected" : ""}>Bullet</option>
                                <option value="blitz" ${tcSelInit.mode === "blitz" ? "selected" : ""}>Blitz</option>
                                <option value="rapid" ${tcSelInit.mode === "rapid" ? "selected" : ""}>Rapid</option>
                            </select>
                            <select id="selAutoSkillTcPreset" aria-label="Time Control Preset" style="flex:1 1 auto; min-width:0; height:23px; padding:1px 5px; font-size:11px;">
                                ${tcPresetOptsInit}
                            </select>
                        </div>
                        <div id="lblAutoSkillGoalNote" style="display:none; font-size:9.5px; color:var(--bot-t-sec); font-family:monospace; text-align:right; line-height:1.25;"></div>
                        <div style="display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:4px;">
                            <label style="display:flex; flex-direction:column; gap:1px; font-size:9.5px; color:var(--bot-t-sec); min-width:0;">
                                <span data-i18n="cmMinWinning" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">Min (Winning)</span>
                                <input type="number" id="inpAutoSkillMin" min="600" max="3190" step="10" value="${settings.autoSkillMin}" style="width:100%; height:22px; padding:1px 3px; font-size:11px; box-sizing:border-box;">
                            </label>
                            <label style="display:flex; flex-direction:column; gap:1px; font-size:9.5px; color:var(--bot-t-sec); min-width:0;">
                                <span data-i18n="autoSkillAvg" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">Avg (Equal)</span>
                                <input type="number" id="inpAutoSkillAvg" min="600" max="3190" step="10" value="${settings.autoSkillAvg}" style="width:100%; height:22px; padding:1px 3px; font-size:11px; box-sizing:border-box;">
                            </label>
                            <label style="display:flex; flex-direction:column; gap:1px; font-size:9.5px; color:var(--bot-t-sec); min-width:0;">
                                <span data-i18n="cmMaxLosing" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">Max (Losing)</span>
                                <input type="number" id="inpAutoSkillMax" min="600" max="3190" step="10" value="${settings.autoSkillMax}" style="width:100%; height:22px; padding:1px 3px; font-size:11px; box-sizing:border-box;">
                            </label>
                        </div>
                        <div style="display:flex; align-items:center; gap:7px;">
                            <span style="font-size:10.5px; color:var(--bot-t-sec); flex-shrink:0;" data-i18n="autoSkillRange">Range</span>
                            <div class="dual-slider-wrap" id="autoSkillSlider">
                                <div class="dual-track" id="autoSkillTrack">
                                    <div class="dual-fill" id="autoSkillFill"></div>
                                    <div class="dual-avg-tick" id="autoSkillAvgTick" title="Average"></div>
                                    <div class="dual-dot" id="autoSkillDotMin" title="Min Elo"></div>
                                    <div class="dual-dot" id="autoSkillDotMax" title="Max Elo"></div>
                                </div>
                                <span class="dual-dot-lbl" id="lblAutoSkillDotMin">${settings.autoSkillMin}</span>
                                <span class="dual-dot-lbl" id="lblAutoSkillDotMax">${settings.autoSkillMax}</span>
                            </div>
                        </div>
                        <label class="switch-row" id="rowAutoSkillFatigue" data-i18n-title="autoSkillFatigue">
                            <span style="color:var(--bot-t-sec); font-size:11px;" data-i18n="autoSkillFatigue">Fatigue</span>
                            <input type="checkbox" id="chkAutoSkillFatigue" ${settings.autoSkillFatigue ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <div id="rowAutoSkillEndurance" style="display:${settings.autoSkillFatigue ? "flex" : "none"}; flex-direction:column; gap:2px; padding:2px 0 0 4px;" data-i18n-title="autoSkillEndurance">
                            <div class="row">
                                <label style="color:var(--bot-t-sec); font-size:10.5px;" data-i18n="autoSkillEndurance">Endurance</label>
                                <span id="lblAutoSkillEndurance" style="font-size:10px; color:#58a6ff; font-family:monospace; font-weight:600; white-space:nowrap;">${Math.round(Number(settings.autoSkillEndurance ?? 50))}%</span>
                            </div>
                            <input type="range" id="inpAutoSkillEndurance" min="0" max="100" step="5" value="${settings.autoSkillEndurance ?? 50}">
                            <div style="display:flex; justify-content:space-between; gap:4px; font-size:9.5px; color:var(--bot-t-sub); font-family:monospace;">
                                <span data-i18n="endScaleLow">0% Fast drop</span>
                                <span data-i18n="endScaleMid">50% Normal</span>
                                <span data-i18n="endScaleHigh">100% Slow drop</span>
                            </div>
                        </div>
                    </div>
                    <div class="row" id="rowEngineDepth" style="display:${settings.autoSkill ? "none" : "flex"};" data-i18n-title="depth">
                        <label data-i18n="searchDepth">Search Depth</label>
                        <div class="slider-group">
                            <input type="range" id="inpEngineDepth" min="1" max="25" step="1" value="${Math.min(25, Math.max(1, parseInt(settings.depth, 10) || 18))}">
                            <span id="lblEngineDepth" style="width:24px; text-align:right; font-family:monospace;">${Math.min(25, Math.max(1, parseInt(settings.depth, 10) || 18))}</span>
                        </div>
                    </div>
                    <label class="switch-row" id="rowOpeningBook" data-i18n-title="openingBook">
                        <span data-i18n="openingBook">Opening Book (Varied)</span>
                        <input type="checkbox" id="chkOpeningBook" ${settings.openingBook ? "checked" : ""}>
                        <span class="switch-pill"></span>
                    </label>
                    <div id="rowOpeningBookOpts" class="sub-card-nested" style="display:${settings.openingBook ? "flex" : "none"};">
                        <div class="row" id="rowOpeningsBtn" data-i18n-title="openingsBtn">
                            <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="openingsLbl">Openings</label>
                            <button type="button" id="btnOpenings" class="btn-action-secondary" style="width:136px; height:24px; font-size:11px; padding:0 8px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">All On (86)</button>
                        </div>
                        <label class="switch-row" id="rowForceOpening" data-i18n-title="forceOpening">
                            <span style="color:var(--bot-t-sec); font-size:11px;" data-i18n="forceOpeningLbl">Force Selected Opening</span>
                            <input type="checkbox" id="chkForceOpening" ${settings.forceOpening ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                    </div>
                    <label class="switch-row" id="rowPlayInsufDraw" data-i18n-title="playInsufficientDraw">
                        <span data-i18n="playInsufDrawLbl">Insuff. Material Draw Aim</span>
                        <input type="checkbox" id="chkPlayInsufDraw" ${settings.playInsufficientDraw ? "checked" : ""}>
                        <span class="switch-pill"></span>
                    </label>
                    <div class="switch-row switch-row-foldable" id="rowCheckmateType" data-i18n-title="checkmateType">
                        ${foldBtn("checkmateType", settings.checkmateTypeEnabled)}
                        <label class="switch-row-lbl" for="chkCheckmateType">
                            <span data-i18n="checkmateType">Checkmate Type</span>
                            <input type="checkbox" id="chkCheckmateType" ${settings.checkmateTypeEnabled ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                    </div>
                    <div id="rowCheckmateTypeOpts" class="sub-card-nested" style="display:${(settings.checkmateTypeEnabled && !folded("checkmateType")) ? "flex" : "none"};" data-i18n-title="checkmateTypeConfig">
                        <div class="row">
                            <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="checkmateType">Checkmate Type</label>
                            <button type="button" id="btnCheckmateTypes" class="btn-action-secondary" style="width:136px; height:24px; font-size:11px; padding:0 8px;">Off</button>
                        </div>
                    </div>
                    </div>

                    <div class="switch-row switch-row-foldable game-only-ctrl standard-only-ctrl" id="rowGrade" data-i18n-title="grade">
                        ${foldBtn("grading", settings.moveGrading)}
                        <label class="switch-row-lbl" for="chkGrade">
                            <span data-i18n="moveGrading">Move Grading</span>
                            <input type="checkbox" id="chkGrade" ${settings.moveGrading ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                    </div>
                    <div id="rowGradeOpts" class="sub-panel-card game-only-ctrl standard-only-ctrl" style="display:${(settings.moveGrading && !folded("grading")) ? "flex" : "none"};">
                        <div class="row" id="rowGradeDepth" style="display:${settings.moveGrading ? "flex" : "none"};" data-i18n-title="gradeDepth">
                            <label style="color:var(--bot-t-sec); font-size:11px;"><span data-i18n="gradingDepth">Grading Depth</span> <span style="font-size:10px;">(10–20)</span></label>
                            <input type="number" id="inpGradeDepth" min="10" max="20" value="${settings.gradeDepth || 15}">
                        </div>
                        <div class="row" id="rowGradeOrder" style="display:${settings.moveGrading ? "flex" : "none"};" data-i18n-title="gradeOrder">
                            <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="gradeOrder">Grading Order</label>
                            <select id="selGradeOrder" style="width:136px; font-size:11px;">
                                <option value="silent" data-i18n="orderSilent" ${settings.gradeOrder==="silent"?"selected":""}>Silent (Idle)</option>
                                <option value="afterEval" data-i18n="orderAfterEval" ${settings.gradeOrder==="afterEval"?"selected":""}>After Position</option>
                                <option value="priority" data-i18n="orderPriority" ${settings.gradeOrder==="priority"?"selected":""}>Priority (Instant)</option>
                            </select>
                        </div>
                        <div class="row" id="rowGradeDisplay" style="display:${settings.moveGrading ? "flex" : "none"};" data-i18n-title="gradeDisplay">
                            <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="gradeDisplay">Grade Display</label>
                            <select id="selGradeDisplay" style="width:136px; font-size:11px;">
                                <option value="both" data-i18n="dispBoth" ${settings.gradeDisplay==="both"?"selected":""}>Both (You &amp; Opp)</option>
                                <option value="you" data-i18n="dispYou" ${settings.gradeDisplay==="you"?"selected":""}>You Only</option>
                                <option value="opp" data-i18n="dispOpp" ${settings.gradeDisplay==="opp"?"selected":""}>Opponent Only</option>
                            </select>
                        </div>
                        <div class="row" id="rowGradeEngine" style="display:${settings.moveGrading ? "flex" : "none"};" data-i18n-title="gradeEngine">
                            <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="gradeEngineLbl">Grading Engine</label>
                            <select id="selGradeEngine" style="width:136px; font-size:11px;">
                                <option value="sf19_lite" ${settings.gradeEngine!=="sf19_full"?"selected":""}>SF19 Lite (1.8 MB)</option>
                                <option value="sf19_full" ${settings.gradeEngine==="sf19_full"?"selected":""}>SF19 Full (94.6 MB)</option>
                            </select>
                        </div>
                        <div class="row" id="rowGradeVariants" style="display:${settings.moveGrading ? "flex" : "none"};" data-i18n-title="gradeVariants">
                            <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="gradeVariantsLbl">Grade Variants</label>
                            <button type="button" id="btnGradeVariants" class="btn-action-secondary" style="width:136px; height:24px; font-size:11px; padding:0 8px;">Standard</button>
                        </div>
                        <label class="switch-row" id="rowBlunderGuard" style="display:${settings.moveGrading ? "flex" : "none"};" data-i18n-title="blunderGuard">
                            <span style="color:var(--bot-t-sec); font-size:11px;" data-i18n="blunderGuard">Blunder Guard</span>
                            <input type="checkbox" id="chkBlunderGuard" ${settings.blunderGuard ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <div class="row" id="rowBlunderGuardConfig" style="display:${(settings.moveGrading && settings.blunderGuard) ? "flex" : "none"};" data-i18n-title="blunderGuardSelect">
                            <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="guardedMovesLbl">Guarded Moves</label>
                            <button type="button" id="btnBlunderGuardConfig" class="btn-action-secondary" style="width:136px; height:24px; font-size:11px; padding:0 8px;">Blunders</button>
                        </div>
                    </div>
                    <label class="switch-row game-only-ctrl" id="chkEvalBarRow" data-i18n-title="evalBar">
                        <span data-i18n="evalBar">Evaluation Bar</span>
                        <input type="checkbox" id="chkEvalBar" ${settings.showEvalBar ? "checked" : ""}>
                        <span class="switch-pill"></span>
                    </label>
                    <label class="switch-row game-only-ctrl standard-only-ctrl" id="rowMoveExplainer" data-i18n-title="moveExplainer">
                        <span data-i18n="moveExplainer">Move Explainer</span>
                        <input type="checkbox" id="chkMoveExplainer" ${settings.showMoveExplainer ? "checked" : ""}>
                        <span class="switch-pill"></span>
                    </label>
                    <div id="sectSharedAudio" style="display:flex; flex-direction:column; gap:var(--bot-gap, 4px);">
                        <div class="switch-row switch-row-foldable" id="rowMoveAudio" data-i18n-title="moveAudio">
                            ${foldBtn("moveAudio", settings.moveAudio)}
                            <label class="switch-row-lbl" for="chkMoveAudio">
                                <span data-i18n="moveAudioLbl">Move Audio (TTS)</span>
                                <input type="checkbox" id="chkMoveAudio" ${settings.moveAudio ? "checked" : ""}>
                                <span class="switch-pill"></span>
                            </label>
                        </div>
                        <div id="rowMoveAudioOpts" class="sub-panel-card" style="display:${(settings.moveAudio && !folded("moveAudio")) ? "flex" : "none"};">
                            <div class="row">
                                <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="moveAudioModeLbl">Speak</label>
                                <select id="selMoveAudioMode" style="width:132px; font-size:11px;">
                                    <option value="best" data-i18n="maModeBest" ${(settings.moveAudioMode||"best")==="best"?"selected":""}>Best Move</option>
                                    <option value="played" data-i18n="maModePlayed" ${settings.moveAudioMode==="played"?"selected":""}>Played Moves</option>
                                    <option value="both" data-i18n="maModeBoth" ${settings.moveAudioMode==="both"?"selected":""}>Both</option>
                                </select>
                            </div>
                            <div class="row">
                                <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="moveAudioStyleLbl">Style</label>
                                <select id="selMoveAudioStyle" style="width:132px; font-size:11px;">
                                    <option value="standard" data-i18n="maStyleStd" ${(settings.moveAudioStyle||"standard")==="standard"?"selected":""}>Notation</option>
                                    <option value="semantic" data-i18n="maStyleSem" ${settings.moveAudioStyle==="semantic"?"selected":""}>Beginner (Relative)</option>
                                </select>
                            </div>
                            <div class="row">
                                <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="moveAudioRateLbl">Speed</label>
                                <div class="slider-group">
                                    <input type="range" id="inpMoveAudioRate" min="0.7" max="1.6" step="0.1" value="${settings.moveAudioRate ?? 1.0}">
                                    <span id="lblMoveAudioRate" style="width:32px; text-align:right; font-family:monospace;">${Number(settings.moveAudioRate ?? 1.0).toFixed(1)}x</span>
                                </div>
                            </div>
                            <div class="row">
                                <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="stVol">Volume</label>
                                <div class="slider-group">
                                    <input type="range" id="inpMoveAudioVol" min="0.1" max="1.0" step="0.05" value="${settings.moveAudioVolume ?? 0.9}">
                                    <span id="lblMoveAudioVol" style="width:34px; text-align:right; font-family:monospace;">${Math.round((settings.moveAudioVolume ?? 0.9) * 100)}%</span>
                                </div>
                            </div>
                            <button type="button" id="btnMoveAudioTest" class="btn-action-secondary" style="height:24px; font-size:11px;" data-i18n="moveAudioTest">Test Voice</button>
                        </div>
                    </div>
                </div>

                </div>
                <div class="panel-col col-features">
                <!-- Puzzle Panel Controls (shown exclusively on Puzzle pages) -->
                <div class="sect puzzle-only-ctrl" id="sectPuzzleControls" data-card="mainPuzzle" data-collapsed="${folded("mainPuzzle") ? "true" : "false"}">
                    <div class="sect-title is-collapsible" data-cardfold-hdr="mainPuzzle"><span style="display:inline-flex; align-items:center; gap:5px;">${cardFoldBtn("mainPuzzle")}<span data-i18n="puzzleControls">Puzzle Controls</span></span></div>
                    <div class="toggle-list">
                        <label class="switch-row" data-i18n-title="autoMove">
                            <span data-i18n="autoSolve">Auto-Solve</span>
                            <input type="checkbox" id="chkPzMove" ${settings.pzAutoMove ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <label class="switch-row" id="rowPzSimulateMouse" style="display:${settings.pzAutoMove ? "flex" : "none"}; padding-left:10px;" title="Simulate curved human mouse movement when playing puzzle moves.">
                            <span style="color:var(--bot-t-sec); font-size:11.5px;" data-i18n="simulateMouse">Simulate Mouse</span>
                            <input type="checkbox" id="chkPzSimulateMouse" ${settings.pzSimulateMouse ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <div class="row" data-i18n-title="pzSpeed">
                            <label data-i18n="puzzleSpeed">Speed</label>
                            <div class="seg-control seg-compact" id="segPzSpeed" style="flex:0 1 214px;">
                                <button type="button" class="seg-btn ${settings.pzSpeed==="instant"?"active":""}" data-pzspd="instant" data-i18n="spdInstant">Instant</button>
                                <button type="button" class="seg-btn ${settings.pzSpeed==="fast"?"active":""}" data-pzspd="fast" data-i18n="spdFast">Fast</button>
                                <button type="button" class="seg-btn ${settings.pzSpeed==="medium"?"active":""}" data-pzspd="medium" data-i18n="spdMedium">Medium</button>
                                <button type="button" class="seg-btn ${settings.pzSpeed==="slow"?"active":""}" data-pzspd="slow" data-i18n="spdSlow">Slow</button>
                            </div>
                        </div>
                        <label class="switch-row" id="rowPzBarelyBeat" style="display:${isMultiplayerPuzzlePage() ? "flex" : "none"};" data-i18n-title="barelyBeat">
                            <span data-i18n="barelyBeat">Barely Beat</span>
                            <input type="checkbox" id="chkPzBarelyBeat" ${settings.pzBarelyBeat ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <label class="switch-row" id="rowPzStopRating" style="display:${isLichessTrainingPage() ? "flex" : "none"};" data-i18n-title="pzStopRating">
                            <span data-i18n="pzStopRating">Stop at Rating</span>
                            <input type="checkbox" id="chkPzStopRating" ${settings.pzStopRatingEnabled ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <div class="row" id="rowPzStopRatingVal" style="display:${(isLichessTrainingPage() && settings.pzStopRatingEnabled) ? "flex" : "none"};" data-i18n-title="pzStopRatingVal">
                            <label style="color:var(--bot-t-sec); font-size:11.5px;" data-i18n="targetRatingShort">Target Rating</label>
                            <input type="number" id="inpPzStopRating" min="400" max="5000" step="10" value="${settings.pzStopRating ?? 3999}" style="width:64px;">
                        </div>
                        <div class="switch-row switch-row-foldable" id="rowPzQueue" style="display:${isMultiplayerPuzzlePage() ? "flex" : "none"};" data-i18n-title="autoQueue">
                            ${foldBtn("queue", settings.autoQueue)}
                            <label class="switch-row-lbl" for="chkPzQueue">
                                <span data-i18n="autoQueue">Auto-Queue</span>
                                <input type="checkbox" id="chkPzQueue" ${settings.autoQueue ? "checked" : ""}>
                                <span class="switch-pill"></span>
                            </label>
                        </div>
                        <div id="rowPzQueueDelay" style="display:${(isMultiplayerPuzzlePage() && settings.autoQueue && !folded("queue")) ? "flex" : "none"}; flex-direction:column; gap:5px; padding:6px 8px; border-radius:7px; background:var(--bot-card-bg); border:1px solid var(--bot-card-b);">
                            <label class="switch-row" data-i18n-title="queueHumanDelay">
                                <span style="color:var(--bot-t-sec); font-size:11.5px;" data-i18n="queueHumanDelay">Human Delay</span>
                                <input type="checkbox" id="chkPzQueueHumanDelay" ${settings.autoQueueHumanDelay ? "checked" : ""}>
                                <span class="switch-pill"></span>
                            </label>
                            <div id="lblPzQueueHumanStatus" style="display:${settings.autoQueueHumanDelay ? "block" : "none"}; font-size:10px; color:#58a6ff; font-family:monospace; text-align:right;"></div>
                            <div class="row" id="rowPzQueueDelayRange" data-i18n-title="autoQueueDelay">
                                <label style="color:var(--bot-t-sec); font-size:11.5px;" data-i18n="queueDelay">Queue Delay (s)</label>
                                <div style="display:flex; align-items:center; gap:5px;">
                                    <input type="number" id="inpPzQueueMin" style="width:48px;" min="0.5" max="180" step="0.5" value="${settings.autoQueueMinDelay ?? settings.autoQueueDelay ?? 2}">
                                    <span style="color:var(--bot-t-sec); font-size:10.5px;">–</span>
                                    <input type="number" id="inpPzQueueMax" style="width:48px;" min="0.5" max="180" step="0.5" value="${settings.autoQueueMaxDelay ?? settings.autoQueueDelay ?? 5}">
                                </div>
                            </div>
                            <div class="row" data-i18n-title="queueMaxGames">
                                <label style="color:var(--bot-t-sec); font-size:11.5px;" data-i18n="queueMaxGames">Stop After (games)</label>
                                <div style="display:flex; align-items:center; gap:6px;">
                                    <span id="lblPzQueueProgress" style="font-size:10.5px; color:#58a6ff; font-family:monospace;">0 / ${(settings.autoQueueMaxGames > 0) ? settings.autoQueueMaxGames : "∞"}</span>
                                    <input type="number" id="inpPzQueueMaxGames" style="width:52px;" min="0" max="999" step="1" value="${settings.autoQueueMaxGames ?? 0}">
                                </div>
                            </div>
                        </div>
                        <div class="row desktop-only-ctrl" id="rowPzMoveKeybind" style="display:${settings.pzAutoMove ? 'none' : 'flex'};" data-i18n-title="moveKey">
                            <label data-i18n="manualMoveKey">Manual Move Key</label>
                            <button id="btnPzMoveKeybind" style="width:90px; height:26px; background:rgba(255,255,255,0.08); color:var(--bot-t); border:1px solid rgba(255,255,255,0.12); font-size:11px;">${settings.pzMoveKeybind || "None"}</button>
                        </div>
                    </div>
                    <div id="pzPaceDisplay" style="font-size:11px; color:#58a6ff; font-family:monospace; text-align:right;">${t("pzPaceReady")}</div>
                </div>
                <!-- Variant Panel Controls (shown exclusively on Fairy/Variant pages — completely isolated from standard settings) -->
                <div class="sect variant-only-ctrl" id="sectVariantControls" data-card="varControls" data-collapsed="${folded("varControls") ? "true" : "false"}">
                    <div class="sect-title sect-title-row is-collapsible" data-cardfold-hdr="varControls"><span style="display:inline-flex; align-items:center; gap:5px; min-width:0;">${cardFoldBtn("varControls")}<span data-i18n="cmVarControls">Variant Controls</span></span><span id="varActiveBadge" class="var-active-badge" data-state="${escapeHtml(initVarDisp.state)}">${escapeHtml(initVarDisp.text)}</span></div>
                    <div class="toggle-list">
                        <label class="switch-row">
                            <span>Auto-Run</span>
                            <input type="checkbox" id="chkVarRun" ${settings.varAutoRun !== false ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <div class="row" id="rowVarDepth">
                            <label data-i18n="searchDepth">${t("searchDepth")}</label>
                            <div class="slider-group">
                                <input type="range" id="inpVarDepth" min="1" max="22" step="1" value="${settings.varDepth ?? 16}">
                                <span id="lblVarDepth" style="width:26px; text-align:right; font-family:monospace;">${settings.varDepth ?? 16}</span>
                            </div>
                        </div>
                        <label class="switch-row">
                            <span id="lblVarMoveTitle">${t("autoMove")}</span>
                            <input type="checkbox" id="chkVarMove" ${settings.varAutoMove ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <label class="switch-row" id="rowVarSimulateMouse" style="display:${settings.varAutoMove ? "flex" : "none"}; padding-left:10px;">
                            <span data-i18n="simulateMouse" style="color:var(--bot-t-sec); font-size:11.5px;">${t("simulateMouse")}</span>
                            <input type="checkbox" id="chkVarSimulateMouse" ${settings.varSimulateMouse ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <div class="row desktop-only-ctrl" id="rowVarMoveKeybind" style="display:${settings.varAutoMove ? "none" : "flex"};">
                            <label data-i18n="manualMoveKey">${t("manualMoveKey")}</label>
                            <button type="button" id="btnVarMoveKeybind" style="width:90px; height:26px; background:rgba(255,255,255,0.08); color:var(--bot-t); border:1px solid rgba(255,255,255,0.12); font-size:11px;">${escapeHtml(settings.varMoveKeybind || "None")}</button>
                        </div>
                        <div class="switch-row switch-row-foldable" id="rowVarHumanMode">
                            ${foldBtn("varHuman", settings.varHumanMode)}
                            <label class="switch-row-lbl" for="chkVarHumanMode">
                                <span data-i18n="varHumanTiming">${t("varHumanTiming")}</span>
                                <input type="checkbox" id="chkVarHumanMode" ${settings.varHumanMode ? "checked" : ""}>
                                <span class="switch-pill"></span>
                            </label>
                        </div>
                        <div id="rowVarHumanOpts" class="sub-panel-card" style="display:${(settings.varHumanMode && !folded("varHuman")) ? "flex" : "none"};">
                            <div id="varBugHint" data-i18n="varBugHint" style="display:none; font-size:10.5px; color:#8b949e; line-height:1.3;">${t("varBugHint")}</div>
                            <div class="row">
                                <label data-i18n="varPaceProfile" style="color:var(--bot-t-sec); font-size:11.5px;">${t("varPaceProfile")}</label>
                                <select id="selVarHumanPreset" style="width:128px; font-size:11.5px;">
                                    ${["beginner","novice","casual","intermediate","club","expert","master","tal","hikaru","gm","stealth"].map(k => `<option value="${k}" ${(settings.varHumanPreset||"master")===k?"selected":""}>${k.charAt(0).toUpperCase()+k.slice(1)}</option>`).join("")}
                                </select>
                            </div>
                            <div class="row">
                                <label data-i18n="humanTimeScale" style="color:var(--bot-t-sec); font-size:11.5px;">${t("humanTimeScale")}</label>
                                <span id="lblVarHumanTimeScale" style="font-size:10.5px; color:#58a6ff; font-family:monospace;">${Number(settings.varHumanTimeScale ?? 1).toFixed(2)}x</span>
                            </div>
                            <input type="range" id="inpVarHumanTimeScale" min="0.25" max="2.5" step="0.05" value="${settings.varHumanTimeScale ?? 1}">
                            <div id="varClockDisplay" style="font-size:10.5px; color:#58a6ff; font-family:monospace; text-align:right;">${t("clockDetecting")}</div>
                        </div>
                        <div class="switch-row switch-row-foldable" id="rowVarScrambleMode">
                            ${foldBtn("varScramble", settings.varScrambleMode)}
                            <label class="switch-row-lbl" for="chkVarScrambleMode">
                                <span data-i18n="scrambleMode">${t("scrambleMode")}</span>
                                <input type="checkbox" id="chkVarScrambleMode" ${settings.varScrambleMode ? "checked" : ""}>
                                <span class="switch-pill"></span>
                            </label>
                        </div>
                        <div id="rowVarScrambleOpts" class="sub-panel-card" style="display:${(settings.varScrambleMode && !folded("varScramble")) ? "flex" : "none"};">
                            <div class="row">
                                <label data-i18n="scrambleBelow" style="color:var(--bot-t-sec); font-size:11.5px;">${t("scrambleBelow")}</label>
                                <input type="number" id="inpVarScrambleSec" style="width:52px;" min="1" max="60" step="1" value="${settings.varScrambleThresholdSec ?? 13}">
                            </div>
                            <div class="row">
                                <label data-i18n="scrambleSpeed" style="color:var(--bot-t-sec); font-size:11.5px;">${t("scrambleSpeed")}</label>
                                <div style="display:flex; align-items:center; gap:5px;">
                                    <input type="number" id="inpVarScrambleMin" style="width:48px;" min="0" max="3" step="0.1" value="${settings.varScrambleMinDelay ?? 0.2}">
                                    <span style="color:var(--bot-t-sec); font-size:10.5px;">–</span>
                                    <input type="number" id="inpVarScrambleMax" style="width:48px;" min="0" max="3" step="0.1" value="${settings.varScrambleMaxDelay ?? 0.7}">
                                </div>
                            </div>
                        </div>
                        <div class="row" id="rowVarDelayWindow" style="display:${settings.varHumanMode ? "none" : "flex"};">
                            <label data-i18n="delayWindow">${t("delayWindow")}</label>
                            <div style="display:flex; align-items:center; gap:5px;">
                                <input type="number" id="inpVarMin" style="width:52px;" min="0" max="180" step="0.1" value="${settings.varMinDelay ?? 0}">
                                <span style="color:var(--bot-t-sec); font-size:10.5px;">–</span>
                                <input type="number" id="inpVarMax" style="width:52px;" min="0" max="180" step="0.1" value="${settings.varMaxDelay ?? 0}">
                            </div>
                        </div>
                        <label class="switch-row">
                            <span data-i18n="evalBar">${t("evalBar")}</span>
                            <input type="checkbox" id="chkVarEvalBar" ${settings.varShowEvalBar !== false ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                    </div>
                    <div id="varDelayDisplay" style="font-size:11px; color:#58a6ff; font-family:monospace; text-align:right;">${t("delayInstant")}</div>
                </div>
                <!-- Automation & Timing -->
                <div class="sect game-only-ctrl" id="sectGameFeatures" data-card="mainFeatures" data-collapsed="${folded("mainFeatures") ? "true" : "false"}">
                    <div class="sect-title is-collapsible" data-cardfold-hdr="mainFeatures"><span style="display:inline-flex; align-items:center; gap:5px;">${cardFoldBtn("mainFeatures")}<span data-i18n="sectMoveExec">Move Execution</span></span></div>
                    <div class="toggle-list">
                        <div class="switch-row switch-row-foldable" data-i18n-title="autoMove">
                            ${foldBtn("autoMove", settings.autoMove)}
                            <label class="switch-row-lbl" for="chkMove">
                                <span data-i18n="autoMove">Auto-Move</span>
                                <input type="checkbox" id="chkMove" ${settings.autoMove ? "checked" : ""}>
                                <span class="switch-pill"></span>
                            </label>
                        </div>
                        <div class="row desktop-only-ctrl" id="rowAutoMoveKeybind" data-i18n-title="autoMoveKeybind" title="Keyboard shortcut to toggle Auto-Move on or off.">
                            <label data-i18n="cmAutoMoveKey">Auto-Move Key</label>
                            <button type="button" id="btnAutoMoveKeybind" style="width:90px; height:24px; background:rgba(255,255,255,0.08); color:var(--bot-t); border:1px solid rgba(255,255,255,0.12); font-size:11px;">${escapeHtml(settings.autoMoveKeybind || "None")}</button>
                        </div>
                        <div class="row desktop-only-ctrl" id="rowMoveKeybind" style="display:${settings.autoMove ? 'none' : 'flex'};" data-i18n-title="moveKey">
                            <label data-i18n="manualMoveKey">Manual Move Key</label>
                            <button id="btnMoveKeybind" style="width:90px; height:24px; background:rgba(255,255,255,0.08); color:var(--bot-t); border:1px solid rgba(255,255,255,0.12); font-size:11px;">${settings.moveKeybind || "None"}</button>
                        </div>
                        <div id="rowAutoMoveOpts" class="sub-panel-card" style="display:${(settings.autoMove && !folded("autoMove")) ? "flex" : "none"};">
                            <div class="switch-row switch-row-foldable" id="rowSimulateMouse" style="display:${settings.autoMove ? "flex" : "none"};" data-i18n-title="simulateMouse">
                                ${foldBtn("simMouse", settings.autoMove && settings.simulateMouse)}
                                <label class="switch-row-lbl" for="chkSimulateMouse">
                                    <span style="color:var(--bot-t-sec); font-size:11px;" data-i18n="simulateMouse">Simulate Mouse</span>
                                    <input type="checkbox" id="chkSimulateMouse" ${settings.simulateMouse ? "checked" : ""}>
                                    <span class="switch-pill"></span>
                                </label>
                            </div>
                            <div id="rowSimMouseOpts" class="sub-card-nested desktop-only-ctrl" style="display:${(settings.autoMove && settings.simulateMouse && !folded("simMouse")) ? "flex" : "none"};">
                                <label class="switch-row desktop-only-ctrl" id="rowHover" data-i18n-title="autoHover">
                                    <span style="color:var(--bot-t-sec); font-size:11px;" data-i18n="autoHover">Piece Hovering</span>
                                    <input type="checkbox" id="chkHover" ${settings.autoHover ? "checked" : ""}>
                                    <span class="switch-pill"></span>
                                </label>
                                <label class="switch-row desktop-only-ctrl" id="rowSimMarkings" data-i18n-title="simThinkMarkings">
                                    <span style="color:var(--bot-t-sec); font-size:11px;" data-i18n="simThinkMarkingsLbl">Thinking Arrows/Highlights</span>
                                    <input type="checkbox" id="chkSimMarkings" ${settings.simThinkMarkings ? "checked" : ""}>
                                    <span class="switch-pill"></span>
                                </label>
                                <label class="switch-row desktop-only-ctrl" id="rowSimCuriosity" data-i18n-title="simCuriosity">
                                    <span style="color:var(--bot-t-sec); font-size:11px;" data-i18n="simCuriosityLbl">Profile Hover Curiosity</span>
                                    <input type="checkbox" id="chkSimCuriosity" ${settings.simCuriosity ? "checked" : ""}>
                                    <span class="switch-pill"></span>
                                </label>
                            </div>
                            <label class="switch-row" id="rowPremove" data-i18n-title="autoPremove">
                                <span style="color:var(--bot-t-sec); font-size:11px;" data-i18n="autoPremove">Premove</span>
                                <input type="checkbox" id="chkPremove" ${settings.autoPremove ? "checked" : ""}>
                                <span class="switch-pill"></span>
                            </label>
                            <label class="switch-row" id="rowPremoveScrOnly" style="display:${settings.autoPremove ? "flex" : "none"}; padding-left:10px; opacity:${settings.scrambleMode ? "1" : "0.45"};" data-i18n-title="premoveScrambleOnly">
                                <span style="color:var(--bot-t-sec); font-size:10.5px;" data-i18n="pmScrOnlyLbl">Premove Scramble Only</span>
                                <input type="checkbox" id="chkPremoveScrambleOnly" ${settings.premoveScrambleOnly ? "checked" : ""}>
                                <span class="switch-pill"></span>
                            </label>
                            <div class="row" id="rowDelayWindow" style="display:${!settings.humanMode ? "flex" : "none"};" data-i18n-title="delayWindow">
                                <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="delayWindow">Delay Window (s)</label>
                                <div style="display:flex; align-items:center; gap:5px;">
                                    <input type="number" id="inpMin" style="width:48px;" min="0" max="180" value="${settings.minDelay}" step="0.1">
                                    <span style="color:var(--bot-t-sec); font-size:10.5px;">–</span>
                                    <input type="number" id="inpMax" style="width:48px;" min="0" max="180" value="${settings.maxDelay}" step="0.1">
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="mod-divider standard-only-ctrl">
                        <div class="sect-title" data-i18n="sectHumanTiming">Humanization &amp; Timing</div>
                        <div id="rowHumanSubWrap" class="human-sub-wrap game-only-ctrl" style="display:flex;">
                            <div class="switch-row switch-row-foldable" data-i18n-title="humanMode">
                                ${foldBtn("human", settings.humanMode)}
                                <label class="switch-row-lbl" for="chkHumanMode">
                                    <span data-i18n="humanMode">Human Timing</span>
                                    <input type="checkbox" id="chkHumanMode" ${settings.humanMode ? "checked" : ""}>
                                    <span class="switch-pill"></span>
                                </label>
                            </div>
                            <div id="rowHumanOpts" class="sub-panel-card" style="display:${(settings.humanMode && !folded("human")) ? "flex" : "none"};">
                                <div class="row" id="rowHumanPreset" style="display:${(settings.humanMode && !folded("human")) ? "flex" : "none"};" data-i18n-title="humanPreset">
                                    <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="humanProfile">Human Profile</label>
                                    <select id="selHumanPreset" style="width:134px; font-size:11px;">
                                        <option value="beginner" ${settings.humanPreset==="beginner"?"selected":""}>Beginner (~600)</option>
                                        <option value="novice" ${settings.humanPreset==="novice"?"selected":""}>Novice (~950)</option>
                                        <option value="casual" ${settings.humanPreset==="casual"?"selected":""}>Casual (~1250)</option>
                                        <option value="intermediate" ${settings.humanPreset==="intermediate"?"selected":""}>Intermediate (~1500)</option>
                                        <option value="club" ${settings.humanPreset==="club"?"selected":""}>Club (~1750)</option>
                                        <option value="expert" ${settings.humanPreset==="expert"?"selected":""}>Expert (~2050)</option>
                                        <option value="master" ${settings.humanPreset==="master"?"selected":""}>Master (~2350)</option>
                                        <option value="tal" ${settings.humanPreset==="tal"?"selected":""}>Tal (Sac Attack)</option>
                                        <option value="hikaru" ${settings.humanPreset==="hikaru"?"selected":""}>Hikaru (Blitz GM)</option>
                                        <option value="gm" ${settings.humanPreset==="gm"?"selected":""}>GM (~2650)</option>
                                        <option value="stealth" ${settings.humanPreset==="stealth"?"selected":""}>Stealth (Max Win)</option>
                                    </select>
                                </div>
                                <div id="lblHumanNote" style="display:none; font-size:10px; color:#58a6ff; text-align:right;"></div>
                                <div id="rowHumanTimeScale" style="display:${(settings.humanMode && !folded("human")) ? "flex" : "none"}; flex-direction:column; gap:2px;" data-i18n-title="humanTimeScale">
                                    <div class="row">
                                        <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="humanTimeScale">Time Scale</label>
                                        <span id="lblHumanTimeScale" style="font-size:10px; color:#58a6ff; font-family:monospace; font-weight:600; white-space:nowrap;">${Number(settings.humanTimeScale ?? 1).toFixed(2)}x</span>
                                    </div>
                                    <input type="range" id="inpHumanTimeScale" min="0.25" max="2.5" step="0.05" value="${settings.humanTimeScale ?? 1}">
                                    <div style="display:flex; justify-content:space-between; gap:4px; font-size:9.5px; color:var(--bot-t-sub); font-family:monospace;">
                                        <span data-i18n="htsScaleLow">0.25x Faster</span>
                                        <span data-i18n="htsScaleMid">1.0x Default</span>
                                        <span data-i18n="htsScaleHigh">2.5x Slower</span>
                                    </div>
                                </div>
                            </div>
                            <div id="clockDisplay" class="game-only-ctrl" style="display:none; font-size:10.5px; color:#58a6ff; font-family:monospace; font-variant-numeric:tabular-nums; text-align:right; height:16px; line-height:16px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${t("clockDetecting")}</div>
                        </div>
                        <div class="switch-row switch-row-foldable" id="rowScrambleMode" data-i18n-title="scrambleMode">
                            ${foldBtn("scramble", settings.scrambleMode)}
                            <label class="switch-row-lbl" for="chkScrambleMode">
                                <span data-i18n="scrambleMode">Scramble Mode</span>
                                <input type="checkbox" id="chkScrambleMode" ${settings.scrambleMode ? "checked" : ""}>
                                <span class="switch-pill"></span>
                            </label>
                        </div>
                        <div id="rowScrambleOpts" class="sub-panel-card" style="display:${(settings.scrambleMode && !folded("scramble")) ? "flex" : "none"};">
                            <div class="row" data-i18n-title="scrambleThresh">
                                <label style="color:var(--bot-t-sec); font-size:11px;"><span data-i18n="scrambleBelow">Scramble Below (s)</span> <span style="font-size:10px;">(1–60)</span></label>
                                <input type="number" id="inpScrambleSec" style="width:48px;" min="1" max="60" step="1" value="${settings.scrambleThresholdSec ?? 13}">
                            </div>
                            <div class="row" data-i18n-title="scrambleSpeed">
                                <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="scrambleSpeed">Scramble Speed (s)</label>
                                <div style="display:flex; align-items:center; gap:5px;">
                                    <input type="number" id="inpScrambleMin" style="width:48px;" min="0" max="3" step="0.1" value="${settings.scrambleMinDelay ?? 0.2}">
                                    <span style="color:var(--bot-t-sec); font-size:10.5px;">–</span>
                                    <input type="number" id="inpScrambleMax" style="width:48px;" min="0" max="3" step="0.1" value="${settings.scrambleMaxDelay ?? 0.7}">
                                </div>
                            </div>
                            <div class="row" data-i18n-title="scramblePremove" title="Smart balances speed and real calculation depth using your Scramble Speed delay window before moving or premoving; Full Send plays ultra-fast shallow moves (depth 2–3, 0ms delay) to avoid flagging.">
                                <label data-i18n="scramblePremoveLbl" style="color:var(--bot-t-sec); font-size:11px;">Scramble Style</label>
                                <div class="seg-control seg-compact" id="segScramblePm">
                                    <button type="button" class="seg-btn ${(settings.scramblePremoveMode||"smart")!=="fullsend"?"active":""}" data-scrpm="smart" data-i18n="scrPmSmart">Smart</button>
                                    <button type="button" class="seg-btn ${settings.scramblePremoveMode==="fullsend"?"active":""}" data-scrpm="fullsend" data-i18n="scrPmFullSend">Full Send</button>
                                </div>
                            </div>
                            <div id="lblScrambleModeDesc" style="font-size:9.5px; color:var(--bot-t-sec); line-height:1.25;"></div>
                        </div>
                        <div class="switch-row switch-row-foldable" id="rowFlagOppMode" data-i18n-title="flagOppMode" title="Automatically switches to ultra-fast low-delay moves when your opponent's clock drops below the threshold while you have more time.">
                            ${foldBtn("flagOpp", settings.flagOppMode)}
                            <label class="switch-row-lbl" for="chkFlagOppMode">
                                <span data-i18n="cmFlagOpp">Flag Opponent</span>
                                <input type="checkbox" id="chkFlagOppMode" ${settings.flagOppMode ? "checked" : ""}>
                                <span class="switch-pill"></span>
                            </label>
                        </div>
                        <div id="rowFlagOppOpts" class="sub-panel-card" style="display:${(settings.flagOppMode && !folded("flagOpp")) ? "flex" : "none"};">
                            <div class="row" data-i18n-title="flagOppSec" title="Activates Flag Opponent speed when opponent's remaining clock drops to or below this many seconds (1–10s).">
                                <label style="color:var(--bot-t-sec); font-size:11px;"><span data-i18n="cmFlagBelow">Flag Below (s)</span> <span style="font-size:10px;">(1–10)</span></label>
                                <input type="number" id="inpFlagOppSec" style="width:48px;" min="1" max="10" step="1" value="${settings.flagOppThresholdSec ?? 3}">
                            </div>
                            <div class="row" data-i18n-title="flagOppSpeed" title="Delay range in seconds (0.0–3.0s) used when flagging a low-clock opponent.">
                                <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="cmSpamSpeed">Spam Speed (s)</label>
                                <div style="display:flex; align-items:center; gap:5px;">
                                    <input type="number" id="inpFlagOppMin" style="width:48px;" min="0" max="3" step="0.1" value="${settings.flagOppMinDelay ?? 0.0}">
                                    <span style="color:var(--bot-t-sec); font-size:10.5px;">–</span>
                                    <input type="number" id="inpFlagOppMax" style="width:48px;" min="0" max="3" step="0.1" value="${settings.flagOppMaxDelay ?? 0.1}">
                                </div>
                            </div>
                        </div>
                        <div id="rowSkillReduction" class="game-only-ctrl" style="display:flex; flex-direction:column; gap:3px; padding:5px 8px; border-radius:7px; background:var(--bot-card-bg); border:1px solid var(--bot-card-b);" data-i18n-title="skillReduction">
                            <div class="row">
                                <label style="color:var(--bot-t-sec); font-size:11.5px;" data-i18n="skillReduction">Skill Reduction</label>
                                <span id="lblSkillReduction" style="font-size:10.5px; color:#58a6ff; font-family:monospace; font-weight:600;">Default (${settings.skillReduction ?? 50}%)</span>
                            </div>
                            <div id="lblSkillReductionDesc" style="font-size:9.5px; color:var(--bot-t-sec); line-height:1.25;">Balanced default mistake rate</div>
                            <input type="range" id="inpSkillReduction" min="0" max="100" step="5" value="${settings.skillReduction ?? 50}">
                            <div style="display:flex; justify-content:space-between; font-size:9.5px; color:var(--bot-t-sub); font-family:monospace;">
                                <span data-i18n="srScaleLow">0% Pure</span>
                                <span data-i18n="srScaleMid">50% Default</span>
                                <span data-i18n="srScaleHigh">100% Weakest</span>
                            </div>
                        </div>
                        <div id="delayDisplay" style="font-size:11px; color:#58a6ff; font-family:monospace; text-align:right;">${t("nextDelayNA")}</div>
                    </div>

                    <div class="mod-divider">
                        <div class="sect-title" data-i18n="sectMatchAuto">Match Automation</div>
                        <div class="switch-row switch-row-foldable" data-i18n-title="autoQueue">
                            ${foldBtn("queue", settings.autoQueue)}
                            <label class="switch-row-lbl" for="chkQueue">
                                <span data-i18n="autoQueue">Auto-Queue</span>
                                <input type="checkbox" id="chkQueue" ${settings.autoQueue ? "checked" : ""}>
                                <span class="switch-pill"></span>
                            </label>
                        </div>
                        <div id="rowQueueDelay" class="sub-panel-card" style="display:${(settings.autoQueue && !folded("queue")) ? "flex" : "none"};">
                            <label class="switch-row" data-i18n-title="queueHumanDelay">
                                <span style="color:var(--bot-t-sec); font-size:11.5px;" data-i18n="queueHumanDelay">Human Delay</span>
                                <input type="checkbox" id="chkQueueHumanDelay" ${settings.autoQueueHumanDelay ? "checked" : ""}>
                                <span class="switch-pill"></span>
                            </label>
                            <div id="lblQueueHumanStatus" style="display:${settings.autoQueueHumanDelay ? "block" : "none"}; font-size:10px; color:#58a6ff; font-family:monospace; text-align:right;"></div>
                            <div class="row" id="rowQueueDelayRange" data-i18n-title="autoQueueDelay">
                                <label style="color:var(--bot-t-sec); font-size:11.5px;" data-i18n="queueDelay">Queue Delay (s)</label>
                                <div style="display:flex; align-items:center; gap:5px;">
                                    <input type="number" id="inpQueueMin" style="width:48px;" min="0.5" max="180" step="0.5" value="${settings.autoQueueMinDelay ?? settings.autoQueueDelay ?? 2}">
                                    <span style="color:var(--bot-t-sec); font-size:10.5px;">–</span>
                                    <input type="number" id="inpQueueMax" style="width:48px;" min="0.5" max="180" step="0.5" value="${settings.autoQueueMaxDelay ?? settings.autoQueueDelay ?? 5}">
                                </div>
                            </div>
                            <div class="row" data-i18n-title="queueMaxGames">
                                <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="queueMaxGames">Stop After (games)</label>
                                <div style="display:flex; align-items:center; gap:6px;">
                                    <span id="lblQueueProgress" style="font-size:10.5px; color:#58a6ff; font-family:monospace;">0 / ${(settings.autoQueueMaxGames > 0) ? settings.autoQueueMaxGames : "∞"}</span>
                                    <input type="number" id="inpQueueMaxGames" style="width:52px;" min="0" max="999" step="1" value="${settings.autoQueueMaxGames ?? 0}">
                                </div>
                            </div>
                            <label class="switch-row" data-i18n-title="autoRematch">
                                <span style="color:var(--bot-t-sec); font-size:11px;" data-i18n="autoRematch">Auto-Rematch</span>
                                <input type="checkbox" id="chkAutoRematch" ${settings.autoRematch ? "checked" : ""}>
                                <span class="switch-pill"></span>
                            </label>
                            <div id="rowRematchOpts" style="display:${settings.autoRematch ? "flex" : "none"}; flex-direction:column; gap:4px; padding-top:3px; border-top:1px solid var(--bot-b);">
                                <div class="row" data-i18n-title="rematchMode">
                                    <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="rematchMode">Rematch</label>
                                    <div class="seg-control seg-compact" id="segRematchMode">
                                        <button type="button" class="seg-btn ${(settings.autoRematchMode||"accept")==="accept"?"active":""}" data-rmmode="accept" data-i18n="rmAccept">Accept</button>
                                        <button type="button" class="seg-btn ${settings.autoRematchMode==="request"?"active":""}" data-rmmode="request" data-i18n="rmRequest">Request</button>
                                        <button type="button" class="seg-btn ${settings.autoRematchMode==="both"?"active":""}" data-rmmode="both" data-i18n="rmBoth">Both</button>
                                    </div>
                                </div>
                                <div class="row" data-i18n-title="rematchDelay">
                                    <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="rematchDelay">Rematch Delay (s)</label>
                                    <input type="number" id="inpRematchDelay" style="width:52px;" min="0.3" max="60" step="0.5" value="${settings.autoRematchDelay ?? 1.5}">
                                </div>
                                <div id="rowRematchDecline" style="display:${(settings.autoRematchMode || "accept") !== "request" ? "flex" : "none"}; flex-direction:column; gap:2px;" data-i18n-title="rematchDeclineChance">
                                    <div class="row">
                                        <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="rematchDeclineLbl">Decline Chance</label>
                                        <span id="lblRematchDecline" style="font-size:10px; color:#58a6ff; font-family:monospace; font-weight:600;">${Math.round(Number(settings.autoRematchDeclineChance ?? 0))}%</span>
                                    </div>
                                    <input type="range" id="inpRematchDecline" min="0" max="100" step="5" value="${settings.autoRematchDeclineChance ?? 0}">
                                </div>
                            </div>
                        </div>
                        <label class="switch-row standard-only-ctrl" id="rowAutoAbort" data-i18n-title="autoAbortLowGames">
                            <span data-i18n="autoAbortLbl">Auto-Abort Low-Game Accts</span>
                            <input type="checkbox" id="chkAutoAbort" ${settings.autoAbortLowGames ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <div class="sub-card-nested standard-only-ctrl" id="rowAutoAbortGames" style="display:${settings.autoAbortLowGames ? "flex" : "none"};">
                            <div class="row">
                                <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="minGamesLbl">Min Games Threshold</label>
                                <input type="number" id="inpAutoAbortMinGames" style="width:56px;" min="1" max="5000" step="10" value="${settings.autoAbortMinGames ?? 150}">
                            </div>
                        </div>
                        <label class="switch-row standard-only-ctrl" id="rowAutoDraw" data-i18n-title="autoDrawEnabled">
                            <span data-i18n="autoDrawLbl">Auto-Draw (Unwinnable)</span>
                            <input type="checkbox" id="chkAutoDraw" ${settings.autoDrawEnabled ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                    </div>
                </div>

                <div class="sect" id="sectSharedVisuals">
                    <div class="switch-row switch-row-foldable" id="chkStreamerRow" data-i18n-title="streamer">
                        ${foldBtn("streamer", settings.streamerMode)}
                        <label class="switch-row-lbl" for="chkStreamer">
                            <span data-i18n="streamerMode">Advanced Visuals</span>
                            <input type="checkbox" id="chkStreamer" ${settings.streamerMode ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                    </div>
                    <div id="rowStreamerOpts" class="sub-panel-card" style="display:${(settings.streamerMode && !folded("streamer")) ? "flex" : "none"};">
                        <div class="row game-only-ctrl" id="rowStreamerStyle" data-i18n-title="streamerStyle">
                            <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="streamerStyle">Privacy Style</label>
                            <select id="selStreamerStyle" style="width:128px; font-size:11px;">
                                <option value="off" data-i18n="optOff" ${settings.streamerStyle==="off"?"selected":""}>Off</option>
                                <option value="blur" data-i18n="streamerBlur" ${(!settings.streamerStyle||settings.streamerStyle==="blur")?"selected":""}>Blur</option>
                                <option value="hide" data-i18n="streamerHide" ${settings.streamerStyle==="hide"?"selected":""}>Hide</option>
                            </select>
                        </div>
                        <div class="row game-only-ctrl desktop-only-ctrl" id="rowStreamerMouse" data-i18n-title="streamerMouse">
                            <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="streamerMouseLbl">Realistic Mouse</label>
                            <select id="selStreamerMouse" style="width:128px; font-size:11px;">
                                <option value="custom" data-i18n="stMouseCustom" ${(settings.streamerMousePreset||"custom")==="custom"?"selected":""}>Custom</option>
                                <option value="win11" ${settings.streamerMousePreset==="win11"?"selected":""}>Windows 11</option>
                                <option value="win_dark" ${settings.streamerMousePreset==="win_dark"?"selected":""}>Windows Dark</option>
                                <option value="macos" ${settings.streamerMousePreset==="macos"?"selected":""}>macOS Pointer</option>
                                <option value="macos_light" ${settings.streamerMousePreset==="macos_light"?"selected":""}>macOS Light</option>
                                <option value="linux_adwaita" ${settings.streamerMousePreset==="linux_adwaita"?"selected":""}>Linux (Adwaita)</option>
                                <option value="chromeos" ${settings.streamerMousePreset==="chromeos"?"selected":""}>ChromeOS</option>
                                <option value="stealth_sys" ${settings.streamerMousePreset==="stealth_sys"?"selected":""}>System Invisible</option>
                            </select>
                        </div>
                        <label class="switch-row" data-i18n-title="streamerOverlays">
                            <span style="color:var(--bot-t-sec); font-size:11px;" data-i18n="streamerOverlays">Hide Overlays</span>
                            <input type="checkbox" id="chkStreamerOverlays" ${settings.streamerHideOverlays ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <label class="switch-row" data-i18n-title="hideMainUi">
                            <span style="color:var(--bot-t-sec); font-size:11px;" data-i18n="hideMainUiLbl">Hide Main UI</span>
                            <input type="checkbox" id="chkHideMainUi" ${state.uiVisible ? "" : "checked"}>
                            <span class="switch-pill"></span>
                        </label>
                        <div class="row desktop-only-ctrl" id="rowUiKeybind" data-i18n-title="uiKey">
                            <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="toggleUiKey">Toggle UI Key</label>
                            <button type="button" id="btnUiKeybind" style="width:104px; height:24px; background:rgba(255,255,255,0.08); color:var(--bot-t); border:1px solid rgba(255,255,255,0.12); font-size:11px;">${settings.uiKeybind || "Alt+H"}</button>
                        </div>
                        <button type="button" id="btnStreamerHideUI" class="btn-action-secondary" style="height:24px; font-size:11px;" data-i18n="streamerHideUiCfg" data-i18n-title="streamerHideUiCfg">Configure Hide UI...</button>
                    </div>
                </div>

                </div>
                </div>

                <!-- Action Buttons -->
                <div class="btn-stack" style="margin-top:2px;">
                    <button id="btnAnalyze" class="btn-action-primary" data-i18n="analyzePos" data-i18n-title="analyze">Analyze Position</button>
                    <button id="localBtn" class="btn-action-secondary" data-i18n="localEngines" data-i18n-title="localBtn">Local Engines</button>
                </div>
                </div>
            </div>
        </div>

        <!-- Invisible Mobile Streamer-Mode Unhide Hotspot (double-tap top-right corner) -->
        <button type="button" id="mobileUnhideSpot" tabindex="-1" data-i18n="mobileUnhideHint" data-i18n-title="mobileUnhideSpot" aria-label="Double-tap to show UI">2× Tap Unhide</button>

        <!-- Separate Report Panel -->
        <div id="tallyPanel">
            <div id="tallyHeader">
                <span data-i18n="tallyTitle">Report</span>
                <button id="tallyCloseBtn" class="modal-close-btn" data-i18n-title="close" title="Close">×</button>
            </div>
            <div id="gradeBreakdown" style="display:flex; flex-direction:column; gap:6px; padding:10px 12px; font-size:11.5px; flex:1; min-height:0; overflow-y:auto;"></div>
        </div>

        <!-- One-Time Discord Slide-Out Notification -->
        <div id="discordToast" role="status" aria-live="polite">
            <div class="toast-top">
                <div class="toast-brand">
                    <span class="toast-icon"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg></span>
                    <span data-i18n="discordTitle">Join our Discord</span>
                </div>
                <button id="discordToastClose" class="modal-close-btn" data-i18n-title="close" title="Close">×</button>
            </div>
            <div class="toast-desc" data-i18n="discordDesc">Get updates, support, and connect with the community.</div>
            <a class="toast-link" href="https://discord.gg/Er5uRRpjmq" target="_blank" rel="noopener noreferrer">
                <span data-i18n="discordJoin">Join Discord Server</span>
            </a>
            <div class="toast-url">https://discord.gg/Er5uRRpjmq</div>
        </div>




        <!-- Move Grade Variants Modal -->
        <div id="gradeVariantsModalOv" class="modal-overlay">
            <div id="gradeVariantsModal" class="modal-window">
                <div class="modal-header">
                    <h3 data-i18n="gradeVariantsTitle">Custom Move Grade Variants</h3>
                    <button id="gradeVariantsModalClose" class="modal-close-btn">×</button>
                </div>
                <div class="modal-body">
                    <div style="font-size:11.5px; color:var(--bot-t-sec);" data-i18n="gvSubDesc">Toggle community &amp; meme move classifications to layer on top of Standard grading.</div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <button type="button" id="btnGvStandard" class="btn-action-secondary" style="flex:1; height:28px; font-size:11px;" data-i18n="gvStdPreset">Standard (Default)</button>
                        <button type="button" id="btnGvCommunity" class="btn-action-secondary" style="flex:1; height:28px; font-size:11px;" data-i18n="gvCommPreset">Community Pack</button>
                        <button type="button" id="btnGvAll" class="btn-action-secondary" style="flex:1; height:28px; font-size:11px;" data-i18n="gvAllPreset">Enable All</button>
                    </div>
                    <div id="gradeVariantsList" class="gv-grid"></div>
                </div>
            </div>
        </div>

        <!-- Blunder Guard Move Types Modal -->
        <div id="blunderGuardModalOv" class="modal-overlay">
            <div id="blunderGuardModal" class="modal-window">
                <div class="modal-header">
                    <h3 data-i18n="blunderGuardTitle">Blunder Guard — Guarded Move Grades</h3>
                    <button id="blunderGuardModalClose" class="modal-close-btn">×</button>
                </div>
                <div class="modal-body">
                    <div style="font-size:11.5px; color:var(--bot-t-sec);" data-i18n="bgSubDesc">Select which predicted move grades Blunder Guard blocks from being played and prunes from board arrows.</div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <button type="button" id="btnBgBlunders" class="btn-action-secondary" style="flex:1; height:28px; font-size:11px;" data-i18n="bgPresetBlunders">Blunders Only</button>
                        <button type="button" id="btnBgMistakes" class="btn-action-secondary" style="flex:1; height:28px; font-size:11px;" data-i18n="bgPresetMistakes">Mistakes+</button>
                        <button type="button" id="btnBgInaccuracies" class="btn-action-secondary" style="flex:1; height:28px; font-size:11px;" data-i18n="bgPresetInaccuracies">Inaccuracies+</button>
                        <button type="button" id="btnBgClear" class="btn-action-secondary" style="flex:0.8; height:28px; font-size:11px;" data-i18n="bgPresetClear">Clear All</button>
                    </div>
                    <div id="blunderGuardList" class="gv-grid"></div>
                </div>
            </div>
        </div>

        <!-- Checkmate Type Targets Modal -->
        <div id="checkmateTypeModalOv" class="modal-overlay">
            <div id="checkmateTypeModal" class="modal-window">
                <div class="modal-header">
                    <h3 data-i18n="checkmateTypeTitle">Checkmate Type Targets</h3>
                    <button id="checkmateTypeModalClose" class="modal-close-btn">×</button>
                </div>
                <div class="modal-body" style="gap:8px;">
                    <div style="font-size:11.5px; color:var(--bot-t-sec); line-height:1.35;" data-i18n="cmSubDesc">Pick which checkmates to steer toward when decisively winning. Auto-disable turns off only the single most specific matched type when achieved.</div>
                    <label class="switch-row" style="padding:4px 10px; border-radius:8px; background:var(--bot-card-bg); border:1px solid var(--bot-card-b);">
                        <span style="font-size:11px; font-weight:600;" data-i18n="cmAutoDisable">Auto-disable on checkmate (highest specificity only)</span>
                        <input type="checkbox" id="chkCmAutoDisable" ${settings.checkmateAutoDisable !== false ? "checked" : ""}>
                        <span class="switch-pill"></span>
                    </label>
                    <input type="text" id="inpCmSearch" data-i18n-ph="cmSearchPh" placeholder="Search checkmates (e.g. reset, smothered, bishop)..." style="width:100%; height:30px; font-size:11.5px; box-sizing:border-box;">
                    <div id="cmCats" style="display:flex; gap:4px; flex-wrap:wrap;">
                        <button type="button" class="help-chip active" data-cmcat="all" data-i18n="cmCatAll">All</button>
                        <button type="button" class="help-chip" data-cmcat="piece" data-i18n="cmCatPiece">Pieces</button>
                        <button type="button" class="help-chip" data-cmcat="delivery" data-i18n="cmCatDelivery">Delivery</button>
                        <button type="button" class="help-chip" data-cmcat="pattern" data-i18n="cmCatPattern">Patterns</button>
                        <button type="button" class="help-chip" data-cmcat="opening" data-i18n="cmCatOpening">Openings</button>
                        <button type="button" class="help-chip" data-cmcat="endgame" data-i18n="cmCatEndgame">Endgames</button>
                        <button type="button" class="help-chip" data-cmcat="special" data-i18n="cmCatSpecial">Special</button>
                    </div>
                    <div style="display:flex; gap:5px; flex-wrap:wrap;">
                        <button type="button" id="btnCmClassic" class="btn-action-secondary" style="flex:1; height:26px; font-size:10.5px;" data-i18n="cmPresetClassic">Classic</button>
                        <button type="button" id="btnCmEndgame" class="btn-action-secondary" style="flex:1; height:26px; font-size:10.5px;" data-i18n="cmPresetEndgame">Endgame</button>
                        <button type="button" id="btnCmRare" class="btn-action-secondary" style="flex:1; height:26px; font-size:10.5px;" data-i18n="cmPresetRare">Rare / Reset</button>
                        <button type="button" id="btnCmAll" class="btn-action-secondary" style="flex:0.85; height:26px; font-size:10.5px;" data-i18n="cmPresetAll">Enable All</button>
                        <button type="button" id="btnCmClear" class="btn-action-secondary" style="flex:0.8; height:26px; font-size:10.5px;" data-i18n="cmPresetClear">Clear All</button>
                    </div>
                    <div id="checkmateTypeList" style="display:flex; flex-direction:column; gap:8px; max-height:48vh; overflow-y:auto;"></div>
                </div>
            </div>
        </div>

        <!-- Language Selector Modal -->
        <div id="langModalOv" class="modal-overlay">
            <div id="langModal" class="modal-window">
                <div class="modal-header">
                    <h3 data-i18n="langTitle">Select Language</h3>
                    <button id="langModalClose" class="modal-close-btn">×</button>
                </div>
                <div class="modal-body">
                    <div id="langList"></div>
                </div>
            </div>
        </div>

        <!-- Background Music Player Modal -->
        <div id="musicModalOv" class="modal-overlay">
            <div id="musicModal" class="modal-window">
                <div class="modal-header">
                    <h3 data-i18n="musicTitle">Background Music</h3>
                    <button id="musicModalClose" class="modal-close-btn" aria-label="Close">${MUSIC_ICONS.close}</button>
                </div>
                <div class="modal-body">
                    <div class="seg-control">
                        <button type="button" id="musicTabYoutube" class="seg-btn ${settings.musicTab!=="tracks"&&settings.musicTab!=="radio"?"active":""}">YouTube</button>
                        <button type="button" id="musicTabTracks" class="seg-btn ${settings.musicTab==="tracks"?"active":""}" data-i18n="musicTracksTab">Tracks (Open)</button>
                        <button type="button" id="musicTabRadio" class="seg-btn ${settings.musicTab==="radio"?"active":""}" data-i18n="musicRadioTab">Live Radio</button>
                    </div>
                    <div style="display:flex; gap:6px; align-items:center;">
                        <input type="text" id="musicSearchInp" placeholder="Search mood or artist (e.g. piano, synth)..." style="flex:1; height:28px;">
                        <button type="button" id="musicSearchBtn" class="btn-action-secondary" style="width:auto; height:28px; padding:0 10px; font-size:11px;" data-i18n="musicSearchBtn">Search</button>
                    </div>
                    <div id="musicGenres"></div>
                    <div class="music-now-card">
                        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                            <div style="min-width:0; flex:1;">
                                <div id="musicTrackTitle" style="font-size:12.5px; font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">No track selected</div>
                                <div id="musicTrackArtist" style="font-size:11px; color:var(--bot-t-sec); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">Ambient / Focus</div>
                            </div>
                            <span id="musicTrackSrc" class="status-badge cached" style="display:none; flex-shrink:0;">Audius</span>
                        </div>
                        <div style="display:flex; align-items:center; gap:8px;">
                            <span id="musicCurTime" style="font-size:10.5px; color:var(--bot-t-sec); font-family:monospace; min-width:34px;">0:00</span>
                            <input type="range" id="musicSeek" min="0" max="100" step="0.5" value="0" style="flex:1;">
                            <span id="musicDurTime" style="font-size:10.5px; color:var(--bot-t-sec); font-family:monospace; min-width:34px; text-align:right;">0:00</span>
                        </div>
                        <div class="music-ctrl-row">
                            <button type="button" id="musicShuffleBtn" class="music-ctrl-btn" data-i18n-title="musicShuffleTt" title="Shuffle" aria-label="Shuffle">${MUSIC_ICONS.shuffle}</button>
                            <button type="button" id="musicPrevBtn" class="music-ctrl-btn" data-i18n-title="musicPrevTt" title="Previous" aria-label="Previous">${MUSIC_ICONS.prev}</button>
                            <button type="button" id="musicPlayBtn" class="music-play-btn" data-i18n-title="musicPlayTt" title="Play / Pause" aria-label="Play / Pause">${MUSIC_ICONS.play}</button>
                            <button type="button" id="musicNextBtn" class="music-ctrl-btn" data-i18n-title="musicNextTt" title="Next" aria-label="Next">${MUSIC_ICONS.next}</button>
                            <button type="button" id="musicLoopBtn" class="music-ctrl-btn" data-i18n-title="musicLoopTt" title="Loop Track" aria-label="Loop">${MUSIC_ICONS.loop}</button>
                            <button type="button" id="musicRefreshBtn" class="music-ctrl-btn" data-i18n-title="musicRefreshTt" title="Load More / Refresh" aria-label="Refresh">${MUSIC_ICONS.refresh}</button>
                        </div>
                        <div class="music-status-vol-row">
                            <span id="musicStatusTxt" data-i18n="musicPromptTracks" style="font-size:10.5px; color:#58a6ff; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; min-width:0; flex:1 1 120px;">Pick a genre or press Play.</span>
                            <div class="music-vol-wrap">
                                <button type="button" id="musicMuteBtn" class="music-ctrl-btn" style="width:24px; height:22px; border:none; background:transparent;" data-i18n-title="musicMuteTt" title="Mute" aria-label="Mute">${MUSIC_ICONS.volHigh}</button>
                                <input type="range" id="musicVolRange" min="0" max="100" step="1" value="${Math.round((settings.musicVolume ?? 0.45) * 100)}" style="flex:1;">
                                <span id="musicVolLbl" style="font-size:10.5px; font-family:monospace; color:var(--bot-t-sec); min-width:30px; text-align:right;">${Math.round((settings.musicVolume ?? 0.45) * 100)}%</span>
                            </div>
                        </div>
                    </div>
                    <div class="sect" style="padding-top:6px;">
                        <div class="sect-title" style="display:flex; justify-content:space-between;">
                            <span id="musicQueueTitle">Playlist (Audius · Openverse · Archive)</span>
                        </div>
                        <div id="musicQueueList"></div>
                    </div>
                </div>
            </div>
        </div>


        <!-- Dedicated Game History Modal -->
        <div id="historyModalOv" class="modal-overlay">
            <div id="historyModal" class="modal-window">
                <div class="modal-header">
                    <h3 data-i18n="historyTitle">Game History</h3>
                    <button id="historyModalClose" class="modal-close-btn">×</button>
                </div>
                <div class="modal-body">
                    <label class="switch-row" style="padding:3px 10px; border-radius:8px; background:var(--bot-card-bg); border:1px solid var(--bot-card-b);" data-i18n-title="saveHistory">
                        <span data-i18n="saveHistory" style="font-weight:600;">Save Game History</span>
                        <input type="checkbox" id="chkSaveHistory" ${settings.saveGameHistory ? "checked" : ""}>
                        <span class="switch-pill"></span>
                    </label>
                    <div id="ghSessionBoard"></div>
                    <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                        <input type="text" id="ghSearchInp" data-i18n-ph="ghSearchPh" placeholder="Search player, opening, site, result..." style="flex:1; min-width:150px; height:30px;">
                        <select id="ghOutcomeFilter" style="width:104px; height:30px;">
                            <option value="all" data-i18n="ghAllResults">All Results</option>
                            <option value="win" data-i18n="ghWins">Wins</option>
                            <option value="loss" data-i18n="ghLosses">Losses</option>
                            <option value="draw" data-i18n="ghDraws">Draws</option>
                            <option value="unfinished" data-i18n="ghUnfinished">Unfinished</option>
                        </select>
                        <select id="ghSiteFilter" style="width:104px; height:30px;">
                            <option value="all" data-i18n="ghAllSites">All Sites</option>
                            <option value="chesscom">Chess.com</option>
                            <option value="lichess">Lichess</option>
                        </select>
                    </div>
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                        <span id="ghSummary" style="font-size:11px; color:var(--bot-t-sec); font-family:monospace;">0</span>
                        <div style="display:flex; gap:6px;">
                            <button type="button" id="ghExportAllBtn" class="btn-action-secondary" style="width:auto; height:26px; padding:0 10px; font-size:11px;" data-i18n="ghExportJson">Export JSON</button>
                            <button type="button" id="ghClearAllBtn" class="btn-action-secondary" style="width:auto; height:26px; padding:0 10px; font-size:11px; color:#f85149 !important; border-color:rgba(248,81,73,0.3) !important;" data-i18n="ghClearAll">Clear All</button>
                        </div>
                    </div>
                    <div id="ghList" class="gh-list"></div>
                </div>
            </div>
        </div>

        <!-- Movie-Like Game Replay & Review Modal -->
        <div id="replayModalOv" class="modal-overlay">
            <div id="replayModal" class="modal-window">
                <div class="modal-header">
                    <div style="min-width:0;">
                        <h3 id="rpHeaderTitle" style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" data-i18n="rpTitle">Game Replay</h3>
                        <div id="rpHeaderSub" style="font-size:10.5px; color:var(--bot-t-sec);"></div>
                    </div>
                    <button id="replayModalClose" class="modal-close-btn">×</button>
                </div>
                <div class="modal-body">
                    <div class="rp-layout">
                        <div class="rp-left">
                            <div id="rpPlayerTop" class="rp-player-bar"></div>
                            <div class="rp-board-row">
                                <div class="rp-eval-wrap">
                                    <div id="rpEvalBarInner" class="sf-eval-bar">
                                        <span id="rpEvalScore" class="sf-eval-score sf-eval-dark" style="bottom:6px;">0.0</span>
                                        <div class="sf-eval-fill">
                                            <div class="sf-eval-color sf-eval-black"></div>
                                            <div id="rpEvalWhite" class="sf-eval-color sf-eval-white" style="transform:translate3d(0px,50%,0px);"></div>
                                        </div>
                                    </div>
                                </div>
                                <div id="rpBoard" class="rp-board"></div>
                            </div>
                            <div id="rpPlayerBot" class="rp-player-bar"></div>
                            <div class="rp-timeline-box">
                                <svg id="rpEvalCurve" class="rp-eval-curve" viewBox="0 0 400 54" preserveAspectRatio="none" data-i18n-title="rpCurveTt"></svg>
                                <div style="display:flex; align-items:center; gap:8px;">
                                    <input type="range" id="rpScrubber" min="0" max="0" value="0" style="flex:1;">
                                    <span id="rpPlyLbl" style="font-size:11px; font-family:monospace; color:var(--bot-t-sec); min-width:48px; text-align:right;">0 / 0</span>
                                </div>
                                <div class="rp-ctrl-bar">
                                    <div style="display:flex; align-items:center; gap:4px;">
                                        <button type="button" id="rpFirstBtn" class="music-ctrl-btn" data-i18n-title="rpFirstTt" title="Start (Home)">|&lt;</button>
                                        <button type="button" id="rpPrevBtn" class="music-ctrl-btn" data-i18n-title="rpPrevTt" title="Previous (Left)">&lt;</button>
                                        <button type="button" id="rpPlayBtn" class="music-play-btn" data-i18n-title="rpPlayTt" title="Play / Pause Movie (Space)">${MUSIC_ICONS.play}</button>
                                        <button type="button" id="rpNextBtn" class="music-ctrl-btn" data-i18n-title="rpNextTt" title="Next (Right)">&gt;</button>
                                        <button type="button" id="rpLastBtn" class="music-ctrl-btn" data-i18n-title="rpLastTt" title="End (End)">&gt;|</button>
                                    </div>
                                    <div style="display:flex; align-items:center; gap:5px;">
                                        <select id="rpSpeedSel" style="height:28px; font-size:11px;" data-i18n-title="rpSpeedTt">
                                            <option value="real" data-i18n="rpSpdReal1" selected>1x (Real Time)</option>
                                            <option value="real-0.5" data-i18n="rpSpdReal05">0.5x (Real Time)</option>
                                            <option value="real-2" data-i18n="rpSpdReal2">2x (Real Time)</option>
                                            <option value="real-4" data-i18n="rpSpdReal4">4x (Real Time)</option>
                                            <option value="real-8" data-i18n="rpSpdReal8">8x (Real Time)</option>
                                            <option value="fixed-1" data-i18n="rpSpdFixed">Fixed (0.9s/move)</option>
                                        </select>
                                        <button type="button" id="rpFlipBtn" class="music-ctrl-btn" style="width:auto; padding:0 8px; font-size:11px;" data-i18n-title="rpFlipTt" title="Flip Board (F)" data-i18n="rpFlip">Flip</button>
                                        <button type="button" id="rpBestBtn" class="music-ctrl-btn active" style="width:auto; padding:0 8px; font-size:11px;" data-i18n-title="rpBestTt" title="Toggle Best-Move Arrow" data-i18n="rpBest">Best</button>
                                    </div>
                                </div>
                            </div>
                            <div id="rpMoveCallout" class="rp-callout"></div>
                        </div>
                        <div class="rp-right">
                            <div class="seg-control">
                                <button type="button" id="rpTabMoves" class="seg-btn active" data-i18n="rpTabMoves">Moves &amp; Timings</button>
                                <button type="button" id="rpTabAnalytics" class="seg-btn" data-i18n="rpTabAnalytics">Review Analytics</button>
                            </div>
                            <div id="rpPaneMoves" style="display:flex; flex-direction:column; gap:8px; flex:1; min-height:0;">
                                <div id="rpMoveList" class="rp-mv-list"></div>
                            </div>
                            <div id="rpPaneAnalytics" style="display:none; flex-direction:column; gap:8px; flex:1; min-height:0; overflow-y:auto;">
                                <div id="rpAnalyticsBody" style="display:flex; flex-direction:column; gap:8px;"></div>
                            </div>
                            <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:auto;">
                                <button type="button" id="rpGradeBtn" class="btn-action-primary" style="flex:1; min-width:130px; height:30px; font-size:11.5px;" data-i18n="rpGradeMissing">★ Grade Missing</button>
                                <button type="button" id="rpCopyPgnBtn" class="btn-action-secondary" style="width:auto; padding:0 10px; height:30px; font-size:11px;" data-i18n="rpCopyPgn">Copy PGN</button>
                                <button type="button" id="rpExportJsonBtn" class="btn-action-secondary" style="width:auto; padding:0 10px; height:30px; font-size:11px;">JSON</button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <!-- 4-Tab Customization Studio Modal -->
        <div id="studioModalOv" class="modal-overlay">
            <div id="studioModal" class="modal-window">
                <div class="modal-header">
                    <h3>Customization Studio</h3>
                    <button id="studioModalClose" class="modal-close-btn">×</button>
                </div>
                <div class="modal-body" style="gap:10px;">
                    <div class="seg-control" id="studioTabs">
                        <button type="button" class="seg-btn active" data-stab="pieces">Pieces</button>
                        <button type="button" class="seg-btn" data-stab="board">Board</button>
                        <button type="button" class="seg-btn" data-stab="mouse">Mouse</button>
                        <button type="button" class="seg-btn" data-stab="sounds">Sounds</button>
                    </div>

                    <div id="stPanePieces" class="st-pane" style="display:flex; flex-direction:column; gap:8px;">
                        <div class="vis-card">
                            <label class="switch-row"><span style="font-weight:700;">Enable Custom Pieces</span><input type="checkbox" id="pmEnabled"><span class="switch-pill"></span></label>
                            <div class="row"><label>Preset</label><select id="pmPreset" style="width:190px;"></select></div>
                            <div class="row"><label>Render Style</label>
                                <select id="pmStyle" style="width:190px;">
                                    <option value="classic">Classic Staunton</option>
                                    <option value="glass">Frosted Glass Gradient</option>
                                    <option value="outline">Clean Outline</option>
                                    <option value="silhouette">Solid Silhouette</option>
                                </select>
                            </div>
                        </div>
                        <div class="vis-card">
                            <div class="vis-card-title"><span>Colors &amp; Opacity</span></div>
                            <div class="row"><label>White Fill / Stroke</label><div style="display:flex; gap:6px;"><input type="color" id="pmWhiteFill" style="width:44px; padding:1px;"><input type="color" id="pmWhiteStroke" style="width:44px; padding:1px;"></div></div>
                            <div class="row"><label>Black Fill / Stroke</label><div style="display:flex; gap:6px;"><input type="color" id="pmBlackFill" style="width:44px; padding:1px;"><input type="color" id="pmBlackStroke" style="width:44px; padding:1px;"></div></div>
                            <div class="row"><label>Piece Scale (%)</label><div class="slider-group"><input type="range" id="pmScale" min="65" max="115" step="1"><span id="lblPmScale" style="width:36px; text-align:right; font-family:monospace;">100%</span></div></div>
                            <div class="row"><label>White Opacity</label><div class="slider-group"><input type="range" id="pmWhiteOpacity" min="20" max="100" step="2"><span id="lblPmWOp" style="width:36px; text-align:right; font-family:monospace;">100%</span></div></div>
                            <div class="row"><label>Black Opacity</label><div class="slider-group"><input type="range" id="pmBlackOpacity" min="20" max="100" step="2"><span id="lblPmBOp" style="width:36px; text-align:right; font-family:monospace;">100%</span></div></div>
                        </div>
                        <div class="vis-card">
                            <div class="vis-card-title"><span>Lighting, Filters &amp; Motion</span></div>
                            <div class="row"><label>Drop Shadow / Color</label><div class="slider-group"><input type="range" id="pmShadowBlur" min="0" max="20" step="1"><span id="lblPmSh" style="width:28px; font-family:monospace;">4px</span><input type="color" id="pmShadowColor" style="width:38px; padding:1px;"></div></div>
                            <div class="row"><label>White / Black Glow</label><div style="display:flex; gap:8px; flex:1;"><input type="range" id="pmWhiteGlow" min="0" max="16" step="1"><input type="range" id="pmBlackGlow" min="0" max="16" step="1"></div></div>
                            <div class="row"><label>Hue Rotate</label><div class="slider-group"><input type="range" id="pmHue" min="0" max="360" step="5"><span id="lblPmHue" style="width:34px; text-align:right; font-family:monospace;">0°</span></div></div>
                            <div class="row"><label>Sat / Bright / Contrast</label><div style="display:flex; gap:6px; flex:1;"><input type="range" id="pmSaturate" min="0" max="200" step="5"><input type="range" id="pmBrightness" min="50" max="150" step="5"><input type="range" id="pmContrast" min="50" max="150" step="5"></div></div>
                            <div class="row"><label>Slide Speed (-1 = Site)</label><input type="number" id="pmAnimMs" min="-1" max="300" step="10" style="width:68px;"></div>
                        </div>
                    </div>

                    <div id="stPaneBoard" class="st-pane" style="display:none; flex-direction:column; gap:8px;">
                        <div class="vis-card">
                            <label class="switch-row"><span style="font-weight:700;">Enable Custom Board</span><input type="checkbox" id="bmEnabled"><span class="switch-pill"></span></label>
                            <div class="row"><label>Preset</label><select id="bmPreset" style="width:190px;"></select></div>
                            <div class="row"><label>Light / Dark Squares</label><div style="display:flex; gap:6px;"><input type="color" id="bmLightColor" style="width:44px; padding:1px;"><input type="color" id="bmDarkColor" style="width:44px; padding:1px;"></div></div>
                            <div class="row"><label>Surface Texture</label>
                                <select id="bmTexture" style="width:190px;">
                                    <option value="flat">Smooth Flat</option>
                                    <option value="wood">Wood Grain</option>
                                    <option value="marble">Marble Veins</option>
                                    <option value="metal">Brushed Metal</option>
                                    <option value="canvas">Woven Canvas</option>
                                    <option value="grid">Micro Matrix Grid</option>
                                </select>
                            </div>
                            <div class="row"><label>Texture Strength</label><div class="slider-group"><input type="range" id="bmTexStrength" min="0" max="100" step="5"><span id="lblBmTex" style="width:36px; text-align:right; font-family:monospace;">35%</span></div></div>
                        </div>
                        <div class="vis-card">
                            <div class="vis-card-title"><span>Highlights, Frame &amp; Coords</span></div>
                            <div class="row"><label>Last-Move Color / Opacity</label><div class="slider-group"><input type="color" id="bmLastMoveColor" style="width:38px; padding:1px;"><input type="range" id="bmLastMoveOpacity" min="0" max="100" step="5"><span id="lblBmLm" style="width:34px; font-family:monospace;">50%</span></div></div>
                            <div class="row"><label>Check Pulse Color</label><input type="color" id="bmCheckColor" style="width:44px; padding:1px;"></div>
                            <div class="row"><label>Frame Border (px / Color)</label><div class="slider-group"><input type="range" id="bmBorderWidth" min="0" max="12" step="1"><span id="lblBmBw" style="width:28px; font-family:monospace;">0px</span><input type="color" id="bmBorderColor" style="width:38px; padding:1px;"></div></div>
                            <div class="row"><label>Corner Radius / Tile Bevel</label><div style="display:flex; gap:8px; flex:1;"><input type="range" id="bmRadius" min="0" max="20" step="1"><input type="range" id="bmTileBevel" min="0" max="100" step="5"></div></div>
                            <div class="row"><label>Coordinates / Color</label><div style="display:flex; gap:6px;"><select id="bmCoordsMode" style="width:110px;"><option value="site">Site Default</option><option value="show">Force Show</option><option value="hide">Hide</option></select><input type="color" id="bmCoordsColor" style="width:38px; padding:1px;"></div></div>
                            <div class="row"><label>Bright / Contrast / Sat</label><div style="display:flex; gap:6px; flex:1;"><input type="range" id="bmBrightness" min="60" max="140" step="5"><input type="range" id="bmContrast" min="60" max="140" step="5"><input type="range" id="bmSaturate" min="0" max="180" step="5"></div></div>
                        </div>
                    </div>

                    <div id="stPaneMouse" class="st-pane" style="display:none; flex-direction:column; gap:8px;">
                        <div class="vis-card">
                            <div class="row"><label style="font-weight:700;">Mouse Preset</label><select id="mmPreset" style="width:190px;"></select></div>
                            <div class="row"><label>Cursor Shape</label>
                                <select id="mmShape" style="width:190px;">
                                    <option value="arrow">Classic Arrow</option>
                                    <option value="win_dark">Windows Dark</option>
                                    <option value="mac">macOS Pointer</option>
                                    <option value="linux_adwaita">Linux (Adwaita)</option>
                                    <option value="chromeos">ChromeOS</option>
                                    <option value="crosshair">Precision Crosshair</option>
                                    <option value="dot">Minimal Dot</option>
                                    <option value="ring">Target Ring</option>
                                    <option value="hand">Grab Hand</option>
                                    <option value="hidden">Invisible (Physics Only)</option>
                                </select>
                            </div>
                            <div class="row"><label>Size / Opacity</label><div style="display:flex; gap:8px; flex:1;"><input type="range" id="mmSize" min="10" max="40" step="1"><input type="range" id="mmOpacity" min="0" max="100" step="5"></div></div>
                            <div class="row"><label>Fill / Outline Color</label><div style="display:flex; gap:6px;"><input type="color" id="mmColor" style="width:44px; padding:1px;"><input type="color" id="mmStroke" style="width:44px; padding:1px;"></div></div>
                            <details class="studio-adv-details">
                                <summary data-i18n="stMouseAdvFx">Effects (Ring, Trail &amp; Ripple)</summary>
                                <div class="studio-adv-body">
                                    <div class="switch-row" style="cursor:default;"><label class="switch-row-lbl" for="mmRingEnabled"><span>Drag Ring / Color / Size</span><div style="display:flex; align-items:center; gap:6px;"><input type="checkbox" id="mmRingEnabled"><span class="switch-pill"></span></div></label><div style="display:flex; align-items:center; gap:6px; flex-shrink:0;"><input type="color" id="mmRingColor" style="width:36px; padding:1px;"><input type="number" id="mmRingSize" min="10" max="36" style="width:48px;"></div></div>
                                    <label class="switch-row"><span>Cursor Trail</span><input type="checkbox" id="mmTrailEnabled"><span class="switch-pill"></span></label>
                                    <div class="row"><label>Trail Style / Color</label><div style="display:flex; gap:6px;"><select id="mmTrailStyle" style="width:110px;"><option value="dots">Dots</option><option value="ribbon">Glow Ribbon</option><option value="sparks">Sparks</option></select><input type="color" id="mmTrailColor" style="width:38px; padding:1px;"></div></div>
                                    <div class="row"><label>Trail Width / Fade (ms)</label><div style="display:flex; gap:8px; flex:1;"><input type="range" id="mmTrailWidth" min="2" max="12" step="0.5"><input type="range" id="mmTrailFadeMs" min="80" max="650" step="20"></div></div>
                                    <label class="switch-row"><span>Click Ripple Effect</span><input type="checkbox" id="mmClickRipple"><span class="switch-pill"></span></label>
                                </div>
                            </details>
                        </div>
                        <details class="studio-adv-details vis-card" style="padding:8px 12px;">
                            <summary data-i18n="stCurPhys">Cursor Physics &amp; Humanization</summary>
                            <div class="studio-adv-body">
                                <div class="row"><label>Speed Multiplier</label><div class="slider-group"><input type="range" id="mmSpeedMult" min="0.4" max="2.5" step="0.05"><span id="lblMmSpd" style="width:38px; font-family:monospace;">1.00x</span></div></div>
                                <div class="row"><label>Curve Arc Strength</label><div class="slider-group"><input type="range" id="mmArcMult" min="0" max="2" step="0.05"><span id="lblMmArc" style="width:38px; font-family:monospace;">100%</span></div></div>
                                <div class="row"><label>Handedness Wrist Arc</label><select id="mmHandedness" style="width:140px;"><option value="right">Right-Handed</option><option value="left">Left-Handed</option><option value="neutral">Neutral</option></select></div>
                                <div class="row"><label>Overshoot / Micro-Tremor</label><div style="display:flex; gap:8px; flex:1;"><input type="range" id="mmOvershootRate" min="0" max="100" step="2"><input type="range" id="mmTremorMult" min="0" max="2" step="0.05"></div></div>
                                <div class="row"><label>Zig-Zag Wave %</label><div class="slider-group"><input type="range" id="mmZigZag" min="0" max="100" step="5"><span id="lblMmZig" style="width:36px; font-family:monospace;">0%</span></div></div>
                                <div class="row"><label>Press Dwell / Attempt Mult</label><div style="display:flex; gap:8px; flex:1;"><input type="range" id="mmDwellMult" min="0.3" max="2.0" step="0.05"><input type="range" id="mmAttemptMult" min="0" max="2" step="0.1"></div></div>
                                <div class="row"><label>Idle Drift / Pre-Aim %</label><div style="display:flex; gap:6px;"><select id="mmIdleFreq" style="width:92px;"><option value="off">Off</option><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></select><input type="number" id="mmPreAimRate" min="0" max="100" step="5" style="width:54px;"></div></div>
                            </div>
                        </details>
                    </div>

                    <div id="stPaneSounds" class="st-pane" style="display:none; flex-direction:column; gap:8px;">
                        <div class="vis-card">
                            <div class="row"><label style="font-weight:700;">Sound Pack</label><select id="smPack" style="width:190px;"></select></div>
                            <div class="row"><label>Volume</label><div class="slider-group"><input type="range" id="smVolume" min="0" max="100" step="2"><span id="lblSmVol" style="width:36px; font-family:monospace;">65%</span></div></div>
                            <div class="row"><label>Pitch Shift</label><div class="slider-group"><input type="range" id="smPitch" min="0.6" max="1.6" step="0.05"><span id="lblSmPitch" style="width:38px; font-family:monospace;">1.00x</span></div></div>
                            <div class="row"><label>Tone Warmth / Reverb</label><div style="display:flex; gap:8px; flex:1;"><input type="range" id="smWarmth" min="400" max="8000" step="100"><input type="range" id="smReverb" min="0" max="100" step="5"></div></div>
                        </div>
                        <div class="vis-card">
                            <div class="vis-card-title"><span>Events &amp; Sound Tester</span></div>
                            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                                <div style="display:flex; align-items:center; gap:5px;"><button type="button" class="icon-hdr-btn" data-sndtest="move" style="height:20px; padding:0 6px;">▶</button><label class="switch-row" style="flex:1;"><span>Move</span><input type="checkbox" id="smEvtMove"><span class="switch-pill"></span></label></div>
                                <div style="display:flex; align-items:center; gap:5px;"><button type="button" class="icon-hdr-btn" data-sndtest="capture" style="height:20px; padding:0 6px;">▶</button><label class="switch-row" style="flex:1;"><span>Capture</span><input type="checkbox" id="smEvtCapture"><span class="switch-pill"></span></label></div>
                                <div style="display:flex; align-items:center; gap:5px;"><button type="button" class="icon-hdr-btn" data-sndtest="check" style="height:20px; padding:0 6px;">▶</button><label class="switch-row" style="flex:1;"><span>Check</span><input type="checkbox" id="smEvtCheck"><span class="switch-pill"></span></label></div>
                                <div style="display:flex; align-items:center; gap:5px;"><button type="button" class="icon-hdr-btn" data-sndtest="castle" style="height:20px; padding:0 6px;">▶</button><label class="switch-row" style="flex:1;"><span>Castle</span><input type="checkbox" id="smEvtCastle"><span class="switch-pill"></span></label></div>
                                <div style="display:flex; align-items:center; gap:5px;"><button type="button" class="icon-hdr-btn" data-sndtest="promo" style="height:20px; padding:0 6px;">▶</button><label class="switch-row" style="flex:1;"><span>Promotion</span><input type="checkbox" id="smEvtPromo"><span class="switch-pill"></span></label></div>
                                <div style="display:flex; align-items:center; gap:5px;"><button type="button" class="icon-hdr-btn" data-sndtest="start" style="height:20px; padding:0 6px;">▶</button><label class="switch-row" style="flex:1;"><span>Game Start</span><input type="checkbox" id="smEvtStart"><span class="switch-pill"></span></label></div>
                                <div style="display:flex; align-items:center; gap:5px;"><button type="button" class="icon-hdr-btn" data-sndtest="end" style="height:20px; padding:0 6px;">▶</button><label class="switch-row" style="flex:1;"><span>Game End</span><input type="checkbox" id="smEvtEnd"><span class="switch-pill"></span></label></div>
                                <div style="display:flex; align-items:center; gap:5px;"><button type="button" class="icon-hdr-btn" data-sndtest="lowTime" style="height:20px; padding:0 6px;">▶</button><label class="switch-row" style="flex:1;"><span>Low Clock</span><input type="checkbox" id="smEvtLowTime"><span class="switch-pill"></span></label></div>
                                <div style="display:flex; align-items:center; gap:5px;"><button type="button" class="icon-hdr-btn" data-sndtest="ready" style="height:20px; padding:0 6px;">▶</button><label class="switch-row" style="flex:1;"><span>Engine Ready</span><input type="checkbox" id="smEvtBestReady"><span class="switch-pill"></span></label></div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <!-- Hide UI & Panel Elements Modal -->
        <div id="hideItemsModalOv" class="modal-overlay" style="z-index:10004;">
            <div id="hideItemsModal" class="modal-window" data-mobile="${isMobileInit ? "true" : "false"}">
                <div class="modal-header">
                    <h3 data-i18n="hideItemsTitle">Hide UI &amp; Elements</h3>
                    <button id="hideItemsModalClose" class="modal-close-btn">×</button>
                </div>
                <div class="modal-body" style="gap:8px;">
                    <div class="seg-control">
                        <button type="button" id="hiTabGeneral" class="seg-btn active" data-i18n="hiTabGeneral">Hide UI (Adv Visuals)</button>
                        <button type="button" id="hiTabItems" class="seg-btn" data-i18n="hiTabItems">Panel Items</button>
                    </div>
                    <div id="hiPaneGeneral" style="display:flex; flex-direction:column; gap:8px;">
                        <div style="display:flex; gap:6px; flex-wrap:wrap;">
                            <button type="button" id="btnHiHideAll" data-i18n="hiHideAll" class="btn-action-secondary" style="flex:1; height:26px; font-size:11px;">Hide All</button>
                            <button type="button" id="btnHiPanelOnly" data-i18n="hiPanelOnly" class="btn-action-secondary" style="flex:1; height:26px; font-size:11px;">Panel Only</button>
                            <button type="button" id="btnHiToggleNow" data-i18n="hiToggleNow" class="btn-action-primary" style="flex:1; height:26px; font-size:11px;">Toggle Now</button>
                        </div>
                        <div id="streamerHideTargetsList" class="hide-items-grid"></div>
                    </div>
                    <div id="hiPaneItems" style="display:none; flex-direction:column; gap:8px;">
                        <div data-i18n="hideItemsDesc" style="font-size:11px; color:var(--bot-t-sec);">Hide optional sections or header icons. Visuals and Collapse remain visible so you can always restore them.</div>
                        <div style="display:flex; gap:6px;">
                            <button type="button" id="btnHideShowAll" data-i18n="hideShowAll" class="btn-action-secondary" style="flex:1; height:26px; font-size:11px;">Show All</button>
                            <button type="button" id="btnHideMinimal" data-i18n="hideMinimal" class="btn-action-secondary" style="flex:1; height:26px; font-size:11px;">Minimal Panel</button>
                        </div>
                        <div id="hideItemsList" class="hide-items-grid"></div>
                    </div>
                </div>
            </div>
        </div>

        <!-- One-Time Hide Main UI Confirmation Modal -->
        <div id="hideUiConfirmModalOv" class="modal-overlay" style="z-index:10007;">
            <div id="hideUiConfirmModal" class="modal-window">
                <div class="modal-header">
                    <h3 data-i18n="hideConfirmTitle">Before You Hide the UI</h3>
                    <button type="button" id="hideUiConfirmClose" class="modal-close-btn" data-i18n-title="close" title="Close">×</button>
                </div>
                <div class="modal-body" style="gap:9px;">
                    <div data-i18n="hideConfirmDesc" style="font-size:11.5px; color:var(--bot-t); line-height:1.45;">Set a backup shortcut to show or hide the UI before continuing. Alt+H can fail on some systems, so a custom shortcut is required — Alt+H will still work too.</div>
                    <div class="vis-card" style="padding:8px 10px;">
                        <div class="row">
                            <label data-i18n="hideConfirmKeyLbl" style="font-size:11.5px; font-weight:600;">New Shortcut</label>
                            <button type="button" id="btnHideConfirmKey" style="min-width:118px; height:28px; background:rgba(255,255,255,0.08); color:var(--bot-t); border:1px solid rgba(255,255,255,0.16); font-size:11.5px;" data-i18n="hideConfirmSetBtn">Click to set...</button>
                        </div>
                        <div id="lblHideConfirmStatus" data-i18n="hideConfirmHint" style="font-size:10.5px; color:var(--bot-t-sec); line-height:1.35;">Click the button above and press a key or combo other than Alt+H.</div>
                    </div>
                    <div style="display:flex; gap:8px;">
                        <button type="button" id="btnHideConfirmCancel" class="btn-action-secondary" style="flex:1; height:32px;" data-i18n="hideConfirmCancel">Cancel</button>
                        <button type="button" id="btnHideConfirmOk" class="btn-action-primary" style="flex:1.4; height:32px;" data-i18n="hideConfirmOk" disabled>Confirm &amp; Hide UI</button>
                    </div>
                </div>
            </div>
        </div>

        <!-- Openings Repertoire & Player Book Popup Modal -->
        <div id="openingsModalOv" class="modal-overlay">
            <div id="openingsModal" class="modal-window">
                <div class="modal-header">
                    <h3 data-i18n="openingsTitle">Openings &amp; Player Book</h3>
                    <button id="openingsModalClose" class="modal-close-btn">×</button>
                </div>
                <div class="modal-body" style="gap:9px;">
                    <div class="op-force-bar">
                        <label class="switch-row" style="padding:0; border:none; background:transparent;" data-i18n-title="forceOpening">
                            <span style="display:flex; flex-direction:column; gap:1px;">
                                <span style="font-size:11.5px; font-weight:700;" data-i18n="forceOpeningLbl">Force Selected Opening</span>
                                <span style="font-size:10px; color:var(--bot-t-sec);" data-i18n="forceOpeningHint">Picks the closest selected line to your opponent's moves until it runs out.</span>
                            </span>
                            <input type="checkbox" id="chkOpeningsForce" ${settings.forceOpening ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                    </div>
                    <div class="seg-control seg-compact" id="opTabs" style="width:100%;">
                        <button type="button" class="seg-btn active" id="opTabCatalog" data-i18n="opTabCatalog">Catalog &amp; Books</button>
                        <button type="button" class="seg-btn" id="opTabChains" data-i18n="opTabChains">My Chains</button>
                    </div>
                    <div id="opPaneCatalog" style="display:flex; flex-direction:column; gap:9px;">
                    <div class="op-player-bar" data-i18n-title="playerBook">
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                            <span class="sect-title" style="margin:0;" data-i18n="playerBook">Player Opening Book</span>
                            <span id="lblOpeningsPlayerStatus" style="font-size:10px; color:var(--bot-t-sec); font-family:monospace; max-width:65%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${t("openingsNoPlayer")}</span>
                        </div>
                        <div class="op-player-controls">
                            <select id="selOpeningsPlayerSite" style="width:94px; font-size:11px;">
                                <option value="chesscom" ${(settings.playerBookSite||"chesscom")==="chesscom"?"selected":""}>Chess.com</option>
                                <option value="lichess" ${settings.playerBookSite==="lichess"?"selected":""}>Lichess</option>
                                <option value="local" data-i18n="pbLocalHist" ${settings.playerBookSite==="local"?"selected":""}>Local Hist</option>
                            </select>
                            <input type="text" id="inpOpeningsPlayerUser" data-i18n-ph="pbUserPh" placeholder="Username..." value="${escapeHtml(settings.playerBookUser || "")}" style="flex:1 1 110px; min-width:0; font-size:11px; height:26px;">
                            <button type="button" id="btnOpeningsPlayerMine" data-i18n="pbMine" data-i18n-title="pbMine" class="btn-action-secondary" style="width:auto; height:26px; padding:0 8px; font-size:10.5px;">Mine</button>
                            <button type="button" id="btnOpeningsPlayerScan" data-i18n="pbScan" class="btn-action-primary" style="width:auto; height:26px; padding:0 10px; font-size:10.5px;">Scan</button>
                            <button type="button" id="btnOpeningsPlayerClear" data-i18n="openingsClearPlayer" class="btn-action-secondary" style="display:none; width:auto; height:26px; padding:0 8px; font-size:10.5px; color:#f85149 !important; border-color:rgba(248,81,73,0.35) !important;">Clear</button>
                        </div>
                    </div>
                    <div class="op-player-bar" data-i18n-title="customBook">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                            <span class="sect-title" style="margin:0;" data-i18n="customBookTitle">Custom Opening Book</span>
                            <span id="lblCustomBookStatus" style="font-size:10px; color:var(--bot-t-sec); font-family:monospace; max-width:60%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${t("customBookNone")}</span>
                        </div>
                        <div class="op-player-controls">
                            <button type="button" id="btnCustomBookUpload" data-i18n="customBookUpload" class="btn-action-primary" style="width:auto; height:26px; padding:0 10px; font-size:10.5px;">Upload (.pgn / .txt / .json)</button>
                            <input type="file" id="inpCustomBookFile" accept=".pgn,.txt,.json,text/plain,application/json" style="position:fixed; left:-9999px; top:-9999px; width:1px; height:1px; opacity:0; pointer-events:none;">
                            <button type="button" id="btnCustomBookClear" data-i18n="openingsClearPlayer" class="btn-action-secondary" style="display:none; width:auto; height:26px; padding:0 8px; font-size:10.5px; color:#f85149 !important; border-color:rgba(248,81,73,0.35) !important;">Clear</button>
                        </div>
                    </div>
                    <div class="op-toolbar">
                        <div id="openingsCats" style="display:flex; gap:4px; flex-wrap:wrap;">
                            <button type="button" class="help-chip active" data-opcat="all" data-i18n="openingsCatAll">All</button>
                            <button type="button" class="help-chip" data-opcat="e4" data-i18n="openingsCatE4">1. e4</button>
                            <button type="button" class="help-chip" data-opcat="d4" data-i18n="openingsCatD4">1. d4</button>
                            <button type="button" class="help-chip" data-opcat="flank" data-i18n="openingsCatFlank">Flank</button>
                            <button type="button" class="help-chip" data-opcat="gambit" data-i18n="openingsCatGambit">Gambits</button>
                        </div>
                        <div style="display:flex; gap:4px; align-items:center;">
                            <button type="button" id="btnOpeningsToggleW" data-i18n="openingsToggleW" class="btn-action-secondary" style="width:auto; height:23px; padding:0 7px; font-size:10px;">All W</button>
                            <button type="button" id="btnOpeningsToggleB" data-i18n="openingsToggleB" class="btn-action-secondary" style="width:auto; height:23px; padding:0 7px; font-size:10px;">All B</button>
                            <button type="button" id="btnOpeningsAllOn" data-i18n="openingsAllOn" class="btn-action-secondary" style="width:auto; height:23px; padding:0 7px; font-size:10px;">All On</button>
                            <button type="button" id="btnOpeningsAllOff" data-i18n="openingsAllOff" class="btn-action-secondary" style="width:auto; height:23px; padding:0 7px; font-size:10px;">All Off</button>
                        </div>
                    </div>
                    <div id="openingsCatalogList" class="op-list"></div>
                    </div>
                    <div id="opPaneChains" style="display:none; flex-direction:column; gap:8px;">
                        <div class="op-player-bar" style="gap:7px;">
                            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                                <span class="sect-title" style="margin:0;" data-i18n="opChainBuilderTitle">Opening Chain Builder</span>
                                <button type="button" id="btnOpChainNew" class="btn-action-secondary" style="width:auto; height:22px; padding:0 8px; font-size:10px;" data-i18n="opChainNew">+ New</button>
                            </div>
                            <div style="display:flex; gap:6px; flex-wrap:wrap;">
                                <input type="text" id="inpOpChainName" data-i18n-ph="opChainNamePh" placeholder="Name your opening (e.g. My London)" style="flex:1 1 150px; min-width:0; height:26px; font-size:11px;">
                                <select id="selOpChainSide" style="width:128px; height:26px; font-size:11px;">
                                    <option value="w" data-i18n="opChainSideW">Play as White</option>
                                    <option value="b" data-i18n="opChainSideB">Play as Black</option>
                                    <option value="both" data-i18n="opChainSideBoth">Both Sides</option>
                                </select>
                            </div>
                            <div id="opBuilderHint" class="op-builder-hint"></div>
                            <div class="op-builder-wrap">
                                <div id="opBuilderBoard" class="op-mini-board"></div>
                                <div class="op-builder-side">
                                    <div style="display:flex; gap:4px; flex-wrap:wrap;">
                                        <button type="button" class="help-chip" data-opstart="e4">1. e4</button>
                                        <button type="button" class="help-chip" data-opstart="d4">1. d4</button>
                                        <button type="button" class="help-chip" data-opstart="c4">1. c4</button>
                                        <button type="button" class="help-chip" data-opstart="Nf3">1. Nf3</button>
                                    </div>
                                    <div id="opBuilderMoves" class="op-moves-bar"></div>
                                    <div style="display:flex; gap:4px;">
                                        <button type="button" id="btnOpBuilderUndo" class="btn-action-secondary" style="flex:1; height:25px; font-size:10.5px;" data-i18n="opBuilderUndo">Undo</button>
                                        <button type="button" id="btnOpBuilderFlip" class="btn-action-secondary" style="flex:1; height:25px; font-size:10.5px;" data-i18n="rpFlip">Flip</button>
                                        <button type="button" id="btnOpBuilderClear" class="btn-action-secondary" style="flex:1; height:25px; font-size:10.5px;" data-i18n="openingsClearPlayer">Clear</button>
                                    </div>
                                    <details class="op-paste-details">
                                        <summary data-i18n="opBuilderPaste">Or paste moves (optional)</summary>
                                        <div style="display:flex; gap:4px; margin-top:4px;">
                                            <input type="text" id="inpOpChainText" placeholder="1. e4 e5 2. Nf3 Nc6" style="flex:1; min-width:0; height:24px; font-size:10.5px;">
                                            <button type="button" id="btnOpChainLoadText" class="btn-action-secondary" style="width:auto; height:24px; padding:0 8px; font-size:10px;" data-i18n="opBuilderLoad">Load</button>
                                        </div>
                                    </details>
                                    <button type="button" id="btnOpChainSave" class="btn-action-primary" style="width:100%; height:28px; font-size:11px;" data-i18n="opChainSave">Save Opening Chain</button>
                                    <div id="opBuilderStatus" style="font-size:10px; min-height:13px; color:var(--bot-t-sec);"></div>
                                </div>
                            </div>
                        </div>
                        <div class="sect-title" style="margin:2px 0 0 2px;" data-i18n="opSavedChains">Saved Chains</div>
                        <div id="opChainList" class="op-list" style="max-height:24vh;"></div>
                    </div>
                </div>
            </div>
        </div>

        <!-- Two-Column Visuals Modal -->
        <div id="modalOv" class="modal-overlay">

            <div id="modal" class="modal-window modal-two-col" data-mobile="${isMobileInit ? "true" : "false"}">
                <div class="modal-header">
                    <h3 data-i18n="visuals">Visuals</h3>
                    <button id="modalClose" class="modal-close-btn">×</button>
                </div>
                <div class="modal-body">
                    <div class="modal-col">
                    <div class="vis-card" data-card="visHighlights" data-collapsed="${folded("visHighlights") ? "true" : "false"}">
                        <div class="vis-card-title is-collapsible" data-cardfold-hdr="visHighlights"><span style="display:inline-flex; align-items:center; gap:5px;">${cardFoldBtn("visHighlights")}<span data-i18n="boardHighlights">Board Highlights</span></span></div>
                        <div class="row" data-i18n-title="visType">
                            <label data-i18n="styleMode">Style Mode</label>
                            <select id="visType" style="width:152px;">
                                <option value="arrow" data-i18n="visArrow">Vector Arrow</option>
                                <option value="outline" data-i18n="visOutline">Outline</option>
                                <option value="nativeArrow" data-i18n="visNative">Native Board Arrow</option>
                                <option value="none" data-i18n="optOff">Off</option>
                            </select>
                        </div>
                        <div class="row" id="rowOutlineWidth" style="display:${settings.visualType==="outline"?"flex":"none"};" data-i18n-title="outlineWidth">
                            <label data-i18n="outlineWidthLbl">Outline Width</label>
                            <div class="slider-group">
                                <input type="range" id="inpOutlineW" min="1" max="6" step="0.5" value="${settings.outlineWidth || 2}">
                                <span id="lblOutlineW" style="width:32px; text-align:right; font-family:monospace;">${settings.outlineWidth || 2}px</span>
                            </div>
                        </div>
                        <label class="switch-row" id="rowPV" data-i18n-title="pv">
                            <span data-i18n="showBestLine">Show Best Line Arrows</span>
                            <input type="checkbox" id="chkPV" ${(isFairyInit ? settings.varShowPVArrows : settings.showPVArrows) ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <label class="switch-row standard-only-ctrl" id="rowMultiBest" data-i18n-title="multiBest">
                            <span data-i18n="showMultiBest">Show Multi-Best Arrows</span>
                            <input type="checkbox" id="chkMultiBest" ${settings.showMultiBest ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <div class="row standard-only-ctrl" id="rowMultiBestCount" style="display:${settings.showMultiBest ? "flex" : "none"};" data-i18n-title="multiBestCount">
                            <label data-i18n="multiBestCount">Arrow Count</label>
                            <div class="slider-group">
                                <input type="range" id="inpMultiBestCount" min="1" max="5" step="1" value="${settings.multiBestCount ?? 3}">
                                <span id="lblMultiBestCount" style="width:20px; text-align:right; font-family:monospace;">${settings.multiBestCount ?? 3}</span>
                            </div>
                        </div>
                        <div class="row standard-only-ctrl" id="rowMultiBestMode" style="display:${settings.showMultiBest ? "flex" : "none"};" data-i18n-title="multiBestBadge">
                            <label data-i18n="multiBestLabels">Arrow Labels</label>
                            <select id="selMultiBestMode" style="width:152px;">
                                <option value="both" data-i18n="mbModeBoth" ${(settings.multiBestBadgeMode||"both")==="both"?"selected":""}>Grade + #</option>
                                <option value="grade" data-i18n="mbModeGrade" ${settings.multiBestBadgeMode==="grade"?"selected":""}>Grade Only</option>
                                <option value="rank" data-i18n="mbModeRank" ${settings.multiBestBadgeMode==="rank"?"selected":""}># Only</option>
                            </select>
                        </div>
                        <label class="switch-row standard-only-ctrl desktop-only-ctrl" id="rowGhostBoard" data-i18n-title="hoverGhostBoard" title="Hover over an engine arrow to show semi-transparent ghost pieces 1–3 moves ahead.">
                            <span data-i18n="hoverGhostBoard">Hover Ghost Board</span>
                            <input type="checkbox" id="chkGhostBoard" ${settings.showGhostBoard ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <div class="row standard-only-ctrl desktop-only-ctrl" id="rowGhostPlies" style="display:${settings.showGhostBoard ? "flex" : "none"};">
                            <label data-i18n="ghostLookahead">Ghost Lookahead</label>
                            <div class="slider-group">
                                <input type="range" id="inpGhostPlies" min="2" max="6" step="1" value="${settings.ghostBoardPlies ?? 4}">
                                <span id="lblGhostPlies" style="width:46px; text-align:right; font-family:monospace;">${((settings.ghostBoardPlies ?? 4) / 2).toFixed(1)} ${t("mvShort")}</span>
                            </div>
                        </div>
                        <div class="row standard-only-ctrl desktop-only-ctrl" id="rowGhostOpacity" style="display:${settings.showGhostBoard ? "flex" : "none"};">
                            <label data-i18n="ghostOpacity">Ghost Opacity</label>
                            <div class="slider-group">
                                <input type="range" id="inpGhostOpacity" min="0.25" max="0.9" step="0.05" value="${settings.ghostBoardOpacity ?? 0.65}">
                                <span id="lblGhostOpacity" style="width:36px; text-align:right; font-family:monospace;">${Math.round((settings.ghostBoardOpacity ?? 0.65) * 100)}%</span>
                            </div>
                        </div>
                        <label class="switch-row standard-only-ctrl" id="rowPremoveSuggestion" data-i18n-title="premoveSuggestion" title="Shows a dashed purple arrow predicting your best premove during the opponent's turn.">
                            <span data-i18n="cmSuggestedPm">Suggested Premove Arrow</span>
                            <input type="checkbox" id="chkPremoveSuggestion" ${settings.showPremoveSuggestion ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <div class="row" id="rowArrowWidth" data-i18n-title="arrowW">
                            <label data-i18n="arrowWidth">Arrow Width</label>
                            <div class="slider-group">
                                <input type="range" id="inpArrowW" min="8" max="45" step="1" value="${settings.arrowWidth || 15}">
                                <span id="lblArrowW" style="width:32px; text-align:right; font-family:monospace;">${settings.arrowWidth || 15}</span>
                            </div>
                        </div>
                        <div class="row" id="rowArrowOpacity" data-i18n-title="arrowOp">
                            <label data-i18n="arrowOpacity">Arrow Opacity</label>
                            <div class="slider-group">
                                <input type="range" id="inpArrowOp" min="0.2" max="1" step="0.05" value="${settings.arrowOpacity || 0.85}">
                                <span id="lblArrowOp" style="width:36px; text-align:right; font-family:monospace;">${Math.round((settings.arrowOpacity || 0.85) * 100)}%</span>
                            </div>
                        </div>
                        <div class="row" id="rowDuration" data-i18n-title="dur">
                            <label data-i18n="fadeDuration">Fade Duration</label>
                            <div class="slider-group">
                                <input type="range" id="visDuration" min="0" max="5" step="0.1" value="${Math.min(5, Math.max(0, parseFloat(settings.visualDuration) || 0))}">
                                <span id="visDurationText" style="width:52px; text-align:right; font-family:monospace;">0.6s</span>
                            </div>
                        </div>
                        <label class="switch-row" id="rowFadeOut" data-i18n-title="fade">
                            <span data-i18n="smoothFade">Smooth Fade Out</span>
                            <input type="checkbox" id="chkFadeOut" ${settings.visualFadeOut ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <label class="switch-row" data-i18n-title="persist">
                            <span data-i18n="persistMove">Persist Until Move Played</span>
                            <input type="checkbox" id="chkPersist" ${settings.highlightPersist ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                    </div>

                    <div class="vis-card" id="sectHighlightColor" data-card="visColor" data-collapsed="${folded("visColor") ? "true" : "false"}" data-i18n-title="color">
                        <div class="vis-card-title is-collapsible" data-cardfold-hdr="visColor"><span style="display:inline-flex; align-items:center; gap:5px;">${cardFoldBtn("visColor")}<span data-i18n="highlightColor">Highlight Color</span></span></div>
                        <div class="row">
                            <div id="colorPreview" style="width:32px; height:32px; border-radius:6px; border:1px solid #555; background:${settings.highlightColor}; flex-shrink:0;"></div>
                            <div style="display:flex; gap:6px; flex:1; justify-content:flex-end;">
                                <input type="number" id="inpR" min="0" max="255" placeholder="R" style="width:48px;">
                                <input type="number" id="inpG" min="0" max="255" placeholder="G" style="width:48px;">
                                <input type="number" id="inpB" min="0" max="255" placeholder="B" style="width:48px;">
                            </div>
                        </div>
                        <div class="row"><label data-i18n="hue">Hue</label><div class="slider-group"><input type="range" id="sliderH" min="0" max="360" value="${state.h}"></div></div>
                        <div class="row"><label data-i18n="saturation">Saturation</label><div class="slider-group"><input type="range" id="sliderS" min="0" max="100" value="${state.s}"></div></div>
                        <div class="row"><label data-i18n="brightness">Brightness</label><div class="slider-group"><input type="range" id="sliderL" min="0" max="100" value="${state.l}"></div></div>
                        <div class="row"><label data-i18n="hexCode">Hex Code</label><input type="text" id="inpHex" style="font-family:monospace; text-align:center; width:90px;"></div>
                    </div>

                    <div class="vis-card" id="sectConfigIO" data-card="visConfig" data-collapsed="${folded("visConfig") ? "true" : "false"}">
                        <div class="vis-card-title is-collapsible" data-cardfold-hdr="visConfig"><span style="display:inline-flex; align-items:center; gap:5px;">${cardFoldBtn("visConfig")}<span data-i18n="cmConfigPresets">Config Backup &amp; Presets</span></span></div>
                        <div style="display:flex; gap:5px; align-items:center;">
                            <select id="selConfigPreset" style="flex:1; min-width:0; height:26px; font-size:11px;"><option value="">Saved Presets (0)</option></select>
                            <button type="button" id="btnConfigPresetLoad" class="btn-action-primary" style="width:auto; height:26px; padding:0 8px; font-size:10.5px;" disabled>Load</button>
                            <button type="button" id="btnConfigPresetDel" class="btn-action-secondary" style="width:auto; height:26px; padding:0 7px; font-size:11px; color:#f85149 !important;" title="Delete selected preset" disabled>×</button>
                        </div>
                        <div style="display:flex; gap:5px; align-items:center;">
                            <input type="text" id="inpConfigPresetName" maxlength="32" placeholder="Preset name (e.g. Bullet 1000)..." style="flex:1; min-width:0; height:26px; font-size:11px;">
                            <button type="button" id="btnConfigPresetSave" class="btn-action-secondary" style="width:auto; height:26px; padding:0 9px; font-size:10.5px;">Save Preset</button>
                        </div>
                        <div style="font-size:10px; color:var(--bot-t-sec); line-height:1.3;">Export or import all settings, or choose exact sections &amp; sub-sections.</div>
                        <div style="display:flex; gap:6px;">
                            <button type="button" id="btnConfigExport" class="btn-action-secondary" style="flex:1; height:28px; font-size:11px;">Download All</button>
                            <button type="button" id="btnConfigExportParts" class="btn-action-secondary" style="flex:1; height:28px; font-size:11px;">Download Parts...</button>
                        </div>
                        <div style="display:flex; gap:6px;">
                            <button type="button" id="btnConfigImport" class="btn-action-secondary" style="flex:1; height:28px; font-size:11px;">Upload Config</button>
                            <input type="file" id="inpConfigImport" accept=".json,application/json" style="position:fixed; left:-9999px; top:-9999px; width:1px; height:1px; opacity:0; pointer-events:none;">
                        </div>
                        <div id="configPendingBar" style="display:none; flex-direction:column; gap:6px; padding-top:6px; border-top:1px solid var(--bot-b);">
                            <div id="lblConfigPending" style="font-size:10.5px; color:#58a6ff; font-family:monospace; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;"></div>
                            <div style="display:flex; gap:5px;">
                                <button type="button" id="btnConfigImportParts" class="btn-action-secondary" style="flex:1; height:26px; font-size:10.5px;">Select Parts</button>
                                <button type="button" id="btnConfigPreview" class="btn-action-secondary" style="flex:1; height:26px; font-size:10.5px;">Preview</button>
                                <button type="button" id="btnConfigApply" class="btn-action-primary" style="flex:1; height:26px; font-size:10.5px;">Apply</button>
                            </div>
                        </div>
                        <div id="lblConfigStatus" style="display:none; font-size:10.5px; line-height:1.3;"></div>
                    </div>

                    <div class="row" style="margin-top:auto;">
                        <label data-i18n="hidePanelItemsLbl">Hide Panel Items</label>
                        <button type="button" id="btnHidePanelItems" class="btn-action-secondary" style="width:150px; height:28px; font-size:11px;">Customize (0 hidden)</button>
                    </div>
                    </div>

                    <div class="modal-col">
                    <div class="vis-card standard-only-ctrl" id="sectTacticalOverlays" data-card="visTactical" data-collapsed="${folded("visTactical") ? "true" : "false"}">
                        <div class="vis-card-title is-collapsible" data-cardfold-hdr="visTactical"><span style="display:inline-flex; align-items:center; gap:5px;">${cardFoldBtn("visTactical")}<span data-i18n="tacticalOverlays">Tactical Overlays</span></span></div>
                        <div class="row" data-i18n-title="defSide">
                            <label data-i18n="defenseSide">Highlight Side</label>
                            <div class="seg-control seg-compact" id="segDefSide">
                                <button type="button" class="seg-btn ${(settings.pieceDefenseSide||"you")==="you"?"active":""}" data-defside="you" data-i18n="sideYouShort">You</button>
                                <button type="button" class="seg-btn ${settings.pieceDefenseSide==="opp"?"active":""}" data-defside="opp" data-i18n="sideOppShort">Opp</button>
                                <button type="button" class="seg-btn ${settings.pieceDefenseSide==="both"?"active":""}" data-defside="both" data-i18n="sideBothShort">Both</button>
                            </div>
                        </div>
                        <label class="switch-row" data-i18n-title="defBoxes">
                            <span class="vis-lbl-dot">
                                <span class="vis-swatch" style="background:rgba(63,185,80,0.2); border:1.5px solid #3fb950;"></span>
                                <span data-i18n="defBoxesLbl">Defense Boxes</span>
                            </span>
                            <input type="checkbox" id="chkDefBoxes" ${settings.showDefenseBoxes ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <label class="switch-row" data-i18n-title="threatArrows">
                            <span class="vis-lbl-dot">
                                <span class="vis-swatch" style="background:rgba(248,81,73,0.18); border:1.5px solid rgba(248,81,73,0.75); color:#f85149;"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="19" x2="19" y2="5"/><polyline points="10 5 19 5 19 14"/></svg></span>
                                <span data-i18n="threatArrowsLbl">Threat Arrows</span>
                            </span>
                            <input type="checkbox" id="chkThreatArrows" ${settings.showThreatArrows ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <label class="switch-row" data-i18n-title="pinOverlays">
                            <span class="vis-lbl-dot">
                                <span class="vis-swatch" style="background:rgba(168,85,247,0.24); border:1.5px solid #c084fc; color:#e9d5ff;"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z"/></svg></span>
                                <span data-i18n="pinOverlaysLbl">Pin Rays &amp; Badges</span>
                            </span>
                            <input type="checkbox" id="chkPinOverlays" ${settings.showPinOverlays ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <div class="row" id="rowPinScope" style="display:${settings.showPinOverlays ? "flex" : "none"};" data-i18n-title="pinScope">
                            <label style="color:var(--bot-t-sec); font-size:11.5px;" data-i18n="pinScopeLbl">Pin Scope</label>
                            <div class="seg-control seg-compact" id="segPinScope">
                                <button type="button" class="seg-btn ${(settings.pinScope||"all")==="all"?"active":""}" data-pinscope="all" data-i18n="pinAll">All Pins</button>
                                <button type="button" class="seg-btn ${settings.pinScope==="king"?"active":""}" data-pinscope="king" data-i18n="pinKingOnly">King Only</button>
                            </div>
                        </div>
                    </div>

                    <div class="vis-card" data-card="visPanel" data-collapsed="${folded("visPanel") ? "true" : "false"}">
                        <div class="vis-card-title is-collapsible" data-cardfold-hdr="visPanel"><span style="display:inline-flex; align-items:center; gap:5px;">${cardFoldBtn("visPanel")}<span data-i18n="mainPanel">Main Panel</span></span></div>
                        <div class="row" id="rowPanelLayout" data-i18n-title="panelLayout">
                            <label data-i18n="panelFormat">Panel Format</label>
                            <div class="seg-control seg-compact" id="segPanelLayout" style="flex:0 1 206px;">
                                <button type="button" class="seg-btn ${initLayout==="single"?"active":""}" data-layout="single" data-i18n="fmtSingle">Single col</button>
                                <button type="button" class="seg-btn ${initLayout==="double"?"active":""}" data-layout="double" data-i18n="fmtDouble">Double col</button>
                                <button type="button" class="seg-btn ${initLayout==="tabs"?"active":""}" data-layout="tabs" data-i18n="fmtTabs">Two tab</button>
                            </div>
                        </div>
                        <label class="switch-row" data-i18n-title="compactMode">
                            <span data-i18n="compactModeLbl">Compact Height</span>
                            <input type="checkbox" id="chkCompactMode" ${settings.compactMode ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <label class="switch-row desktop-only-ctrl" id="rowPanicOverlays" data-i18n-title="panicHideOverlays">
                            <span data-i18n="panicOverlaysLbl">Panic Key Hides Overlays</span>
                            <input type="checkbox" id="chkPanicOverlays" ${settings.panicHideOverlays !== false ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <div class="row" data-i18n-title="uiStyle">
                            <label data-i18n="uiStyle">UI Style</label>
                            <div style="display:flex; align-items:center; gap:6px; width:186px;">
                                <div class="seg-control" id="segUiPreset" style="flex:1;">
                                    <button type="button" class="seg-btn ${settings.uiPreset!=="advanced"?"active":""}" data-uipreset="basic" data-i18n="uiBasic" style="font-size:10.5px;">Basic</button>
                                    <button type="button" class="seg-btn ${settings.uiPreset==="advanced"?"active":""}" data-uipreset="advanced" data-i18n="uiAdvanced" style="font-size:10.5px;">Advanced</button>
                                </div>
                                <button type="button" id="btnAdvUi" class="gear-btn ${settings.uiPreset==="advanced"?"active":""}" data-i18n-title="advGear" title="Advanced UI Settings" aria-label="Advanced UI Settings"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1 1.42 1H21a2 2 0 1 1 0 4h-.09c-.65 0-1.16.4-1.51 1z"/></svg></button>
                            </div>
                        </div>
                        <div class="row" data-i18n-title="menuAnim">
                            <label data-i18n="menuAnim">Menu Animations</label>
                            <div class="seg-control" id="segMenuAnim" style="width:186px;">
                                <button type="button" class="seg-btn ${settings.menuAnimationLevel!=="medium"&&settings.menuAnimationLevel!=="high"?"active":""}" data-animlvl="low" data-i18n="animLow" style="font-size:10.5px;">Low</button>
                                <button type="button" class="seg-btn ${settings.menuAnimationLevel==="medium"?"active":""}" data-animlvl="medium" data-i18n="animMedium" style="font-size:10.5px;">Medium</button>
                                <button type="button" class="seg-btn ${settings.menuAnimationLevel==="high"?"active":""}" data-animlvl="high" data-i18n="animHigh" style="font-size:10.5px;">High</button>
                            </div>
                        </div>
                        <div class="row" data-i18n-title="anchor">
                            <label data-i18n="screenAnchor">Screen Anchor</label>
                            <select id="selMenuPos" style="width:150px;">
                                <option value="custom" data-i18n="anchCustom">Custom (Draggable)</option>
                                <option value="top-left" data-i18n="anchTL">Top Left</option>
                                <option value="top-right" data-i18n="anchTR">Top Right</option>
                                <option value="bottom-left" data-i18n="anchBL">Bottom Left</option>
                                <option value="bottom-right" data-i18n="anchBR">Bottom Right</option>
                            </select>
                        </div>
                        <div class="row" data-i18n-title="opacity">
                            <label data-i18n="glassOpacity">Glass Opacity</label>
                            <div class="slider-group">
                                <input type="range" id="inpMenuOp" min="0.2" max="1" step="0.02" value="${settings.menuOpacity}">
                                <span id="lblMenuOp" style="width:40px; text-align:right;">${Math.round(settings.menuOpacity*100)}%</span>
                            </div>
                        </div>
                        <div class="row" data-i18n-title="theme">
                            <label data-i18n="themePresets">Theme Presets</label>
                            <div style="display:flex; gap:8px;">
                                <button id="btnThemeDark" class="btn-action-secondary" data-i18n="dark" style="width:auto; padding:0 12px; height:28px;">Dark</button>
                                <button id="btnThemeLight" class="btn-action-secondary" data-i18n="light" style="width:auto; padding:0 12px; height:28px;">Light</button>
                            </div>
                        </div>
                        <div class="row" id="rowFakeTitle" data-i18n-title="fakeTitle">
                            <label data-i18n="fakeTitle">Fake Title (Visual Only)</label>
                            <select id="selFakeTitle" style="width:150px;">
                                <option value="off" data-i18n="optOff" ${settings.fakeTitle==="off"?"selected":""}>Off</option>
                                <option value="GM" ${settings.fakeTitle==="GM"?"selected":""}>GM</option>
                                <option value="IM" ${settings.fakeTitle==="IM"?"selected":""}>IM</option>
                                <option value="FM" ${settings.fakeTitle==="FM"?"selected":""}>FM</option>
                                <option value="NM" ${settings.fakeTitle==="NM"?"selected":""}>NM</option>
                                <option value="CM" ${settings.fakeTitle==="CM"?"selected":""}>CM</option>
                                <option value="WGM" ${settings.fakeTitle==="WGM"?"selected":""}>WGM</option>
                                <option value="WIM" ${settings.fakeTitle==="WIM"?"selected":""}>WIM</option>
                            </select>
                        </div>
                        <div class="row" id="rowFakeBadge" data-i18n-title="fakeBadge">
                            <label data-i18n="fakeBadge">Fake Badge (Visual Only)</label>
                            <select id="selFakeBadge" style="width:150px;">
                                <option value="off" data-i18n="optOff" ${settings.fakeMembership==="off"?"selected":""}>Off</option>
                                <option value="diamond" data-i18n="badgeDiamond" ${settings.fakeMembership==="diamond"?"selected":""}>Diamond</option>
                                <option value="platinum" data-i18n="badgePlatinum" ${settings.fakeMembership==="platinum"?"selected":""}>Platinum</option>
                                <option value="gold" data-i18n="badgeGold" ${settings.fakeMembership==="gold"?"selected":""}>Gold</option>
                                <option value="patron" data-i18n="badgePatron" ${settings.fakeMembership==="patron"?"selected":""}>Lichess Patron</option>
                            </select>
                        </div>
                        <div class="row" id="rowStreamerName" data-i18n-title="fakeName">
                            <label data-i18n="fakeName">Fake Name (Visual Only)</label>
                            <input type="text" id="inpStreamerName" maxlength="32" data-i18n-ph="fakeNamePh" placeholder="Keep real name..." value="${escapeHtml(settings.streamerFakeName || "")}" style="min-width:0; width:136px; max-width:50%; flex:0 1 136px; font-size:11px; height:26px;">
                        </div>
                        <div class="row" id="rowStreamerCountry" data-i18n-title="fakeFlag">
                            <label data-i18n="fakeFlag">Fake Flag (Visual Only)</label>
                            <select id="selStreamerCountry" style="min-width:0; width:136px; max-width:50%; flex:0 1 136px; font-size:11.5px;">
                                ${STREAMER_COUNTRIES.map(c => `<option value="${escapeHtml(c.code)}" ${(settings.streamerFakeCountry||"off")===c.code?"selected":""}>${escapeHtml(c.label)}</option>`).join("")}
                            </select>
                        </div>
                        <div class="row" id="rowStreamerAvatar" data-i18n-title="fakeAvatar" title="Replaces your displayed Chess.com avatar locally (HTTPS image URL or uploaded image/GIF; visual only).">
                            <label data-i18n="cmFakeAvatar">Fake Avatar (Visual Only)</label>
                            <div style="display:flex; align-items:center; gap:4px; min-width:0; max-width:56%; flex:0 1 178px;">
                                <input type="text" id="inpStreamerAvatar" maxlength="360000" placeholder="https://... or upload" value="${escapeHtml(settings.streamerFakeAvatar || "")}" style="min-width:0; flex:1 1 auto; font-size:11px; height:26px;">
                                <button type="button" id="btnStreamerAvatarUpload" class="btn-action-secondary" style="width:auto; height:26px; padding:0 7px; font-size:10.5px; flex-shrink:0;" title="Upload image or GIF">Up</button>
                                <button type="button" id="btnStreamerAvatarClear" class="btn-action-secondary" style="display:${settings.streamerFakeAvatar ? "inline-flex" : "none"}; width:24px; height:26px; padding:0; font-size:12px; flex-shrink:0; color:#f85149 !important;" title="Clear fake avatar">×</button>
                                <input type="file" id="inpStreamerAvatarFile" accept="image/png,image/jpeg,image/gif,image/webp" style="position:fixed; left:-9999px; top:-9999px; width:1px; height:1px; opacity:0; pointer-events:none;">
                            </div>
                        </div>
                        <div class="row" id="rowUiDesign">
                            <label data-i18n="cmUiDesign">UI Design</label>
                            <div class="seg-control seg-compact" id="segUiDesign" style="width:136px; flex:0 0 auto;">
                                <button type="button" class="seg-btn ${settings.uiDesign!=="new"?"active":""}" data-uidesign="old" style="font-size:10.5px;">Old</button>
                                <button type="button" class="seg-btn ${settings.uiDesign==="new"?"active":""}" data-uidesign="new" style="font-size:10.5px;">New</button>
                            </div>
                        </div>
                    </div>

                    <button id="btnReset" class="btn-action-secondary" data-i18n-title="reset" data-i18n="resetSettings" style="margin-top:auto; color:#f85149 !important; border-color:rgba(248,81,73,0.3) !important;">Reset Settings</button>
                    </div>
                </div>
            </div>
        </div>

        <!-- Config Preview Studio Modal -->
        <div id="configPreviewModalOv" class="modal-overlay" style="z-index:10006;">
            <div id="configPreviewModal" class="modal-window"></div>
        </div>

        <!-- Selective Config Sections Modal (Export & Import) -->
        <div id="configSectionsModalOv" class="modal-overlay" style="z-index:10008;">
            <div id="configSectionsModal" class="modal-window"></div>
        </div>

        <!-- Advanced UI Customization Modal -->
        <div id="advUiModalOv" class="modal-overlay">
            <div id="advUiModal" class="modal-window">
                <div class="modal-header">
                    <h3 data-i18n="advUiTitle">Advanced UI Customization</h3>
                    <button id="advUiModalClose" class="modal-close-btn">×</button>
                </div>
                <div class="modal-body">
                    <div class="sect" style="border:none; padding:0;" data-card="advSkins" data-collapsed="${folded("advSkins") ? "true" : "false"}">
                        <div class="sect-title is-collapsible" data-cardfold-hdr="advSkins"><span style="display:inline-flex; align-items:center; gap:5px;">${cardFoldBtn("advSkins")}<span data-i18n="advSkins">Quick Style Skins</span></span></div>
                        <div class="skin-row">
                            <button type="button" class="skin-btn" data-skin="cyber" style="background:linear-gradient(135deg,#0d1b2a,#1b4965);">Cyber</button>
                            <button type="button" class="skin-btn" data-skin="emerald" style="background:linear-gradient(135deg,#0f2419,#1b6b3a);">Emerald</button>
                            <button type="button" class="skin-btn" data-skin="violet" style="background:linear-gradient(135deg,#1d1433,#6246ea);">Violet</button>
                            <button type="button" class="skin-btn" data-skin="ember" style="background:linear-gradient(135deg,#2b1410,#c2410c);">Ember</button>
                            <button type="button" class="skin-btn" data-skin="frost" style="background:linear-gradient(135deg,#e2e8f0,#3b82f6); color:#0f172a;">Frost</button>
                        </div>
                    </div>

                    <div class="sect" data-card="advSurface" data-collapsed="${folded("advSurface") ? "true" : "false"}">
                        <div class="sect-title is-collapsible" data-cardfold-hdr="advSurface"><span style="display:inline-flex; align-items:center; gap:5px;">${cardFoldBtn("advSurface")}<span data-i18n="advSurface">Surface &amp; Cards</span></span></div>
                        <div class="row">
                            <label data-i18n="advAccent">Accent Color</label>
                            <div style="display:flex; align-items:center; gap:6px;">
                                <input type="color" id="advAccentColor" value="${settings.advAccentColor || "#58a6ff"}" style="width:36px; padding:1px; cursor:pointer;">
                                <input type="text" id="advAccentHex" value="${settings.advAccentColor || "#58a6ff"}" style="width:78px; font-family:monospace; text-align:center;">
                            </div>
                        </div>
                        <div class="row">
                            <label data-i18n="advCardStyle">Card Style</label>
                            <select id="advCardStyle" style="width:146px;">
                                <option value="glass" data-i18n="advCardGlass">Frosted Glass</option>
                                <option value="elevated" data-i18n="advCardElev">Elevated Depth</option>
                                <option value="outlined" data-i18n="advCardLine">Crisp Hairline</option>
                                <option value="neon" data-i18n="advCardNeon">Neon Edge</option>
                            </select>
                        </div>
                        <label class="switch-row">
                            <span data-i18n="advGradient">Ambient Mesh Gradient</span>
                            <input type="checkbox" id="advGradientBg" ${settings.advGradientBg !== false ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <div class="row">
                            <label data-i18n="advRadius">Corner Radius</label>
                            <div class="slider-group">
                                <input type="range" id="advRadius" min="6" max="22" step="1" value="${settings.advRadius ?? 14}">
                                <span id="lblAdvRadius" style="width:34px; text-align:right; font-family:monospace;">${settings.advRadius ?? 14}px</span>
                            </div>
                        </div>
                        <div class="row">
                            <label data-i18n="advBlur">Backdrop Blur</label>
                            <div class="slider-group">
                                <input type="range" id="advBlur" min="0" max="32" step="1" value="${settings.advBlur ?? 22}">
                                <span id="lblAdvBlur" style="width:34px; text-align:right; font-family:monospace;">${settings.advBlur ?? 22}px</span>
                            </div>
                        </div>
                        <div class="row">
                            <label data-i18n="advGlow">Accent Glow</label>
                            <div class="slider-group">
                                <input type="range" id="advGlow" min="0" max="100" step="5" value="${settings.advGlow ?? 55}">
                                <span id="lblAdvGlow" style="width:34px; text-align:right; font-family:monospace;">${settings.advGlow ?? 55}%</span>
                            </div>
                        </div>
                    </div>

                    <div class="sect" data-card="advLayout" data-collapsed="${folded("advLayout") ? "true" : "false"}">
                        <div class="sect-title is-collapsible" data-cardfold-hdr="advLayout"><span style="display:inline-flex; align-items:center; gap:5px;">${cardFoldBtn("advLayout")}<span data-i18n="advTypography">Layout &amp; Typography</span></span></div>
                        <div class="row">
                            <label data-i18n="advDensity">Row Density</label>
                            <select id="advDensity" style="width:146px;">
                                <option value="ultra" data-i18n="advDensUltra">Very Compact</option>
                                <option value="compact" data-i18n="advDensCompact">Compact</option>
                                <option value="normal" data-i18n="advDensNormal">Normal</option>
                                <option value="spacious" data-i18n="advDensSpacious">Spacious</option>
                            </select>
                        </div>
                        <div class="row">
                            <label data-i18n="advFontScale">Text Scale</label>
                            <div class="slider-group">
                                <input type="range" id="advFontScale" min="90" max="115" step="5" value="${settings.advFontScale ?? 100}">
                                <span id="lblAdvFontScale" style="width:38px; text-align:right; font-family:monospace;">${settings.advFontScale ?? 100}%</span>
                            </div>
                        </div>
                        <div class="row">
                            <label data-i18n="advHeaderStyle">Header Style</label>
                            <select id="advHeaderStyle" style="width:146px;">
                                <option value="gradient" data-i18n="advHdrGrad">Gradient</option>
                                <option value="minimal" data-i18n="advHdrMin">Minimal</option>
                                <option value="accentBar" data-i18n="advHdrBar">Accent Strip</option>
                            </select>
                        </div>
                        <div class="row">
                            <label data-i18n="advScorePill">Score Pill Style</label>
                            <select id="advScorePillStyle" style="width:146px;">
                                <option value="tinted" data-i18n="advPillTint">Tinted Glow</option>
                                <option value="solid" data-i18n="advPillSolid">Solid Accent</option>
                                <option value="outline" data-i18n="advPillOut">Outlined</option>
                            </select>
                        </div>
                        <label class="switch-row">
                            <span data-i18n="advAnimations">Smooth Micro-Animations</span>
                            <input type="checkbox" id="advAnimations" ${settings.advAnimations !== false ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                    </div>

                    <div class="sect">
                        <button type="button" id="btnAdvReset" class="btn-action-secondary" data-i18n="advReset">Reset Advanced Style</button>
                    </div>
                </div>
            </div>
        </div>

        <!-- Local Engines Modal -->
        <div id="localModalOv" class="modal-overlay">
            <div id="localModal" class="modal-window">
                <div class="modal-header">
                    <h3 data-i18n="localEngines">Local Engines</h3>
                    <button id="localModalClose" class="modal-close-btn">×</button>
                </div>
                <div class="modal-body">
                    <div class="sect" style="border:none; padding:0;" data-i18n-title="modelSel">
                        <div class="sect-title" style="display:flex; justify-content:space-between; align-items:center;">
                            <span data-i18n="activeModel">Active Engine Model</span>
                            <span id="activeModelBadge" class="status-badge uninstalled">Ready</span>
                        </div>
                        <select id="localModelSel" style="width:100%; height:34px; font-size:12px; font-weight:600; padding:4px 8px; border-radius:6px;">
                            ${initModels.map(e => `<option value="${e.id}"${initSelModel===e.id?" selected":""}>${e.label}</option>`).join("")}
                        </select>
                        <div class="row" id="rowLocalPerfPreset" data-i18n-title="perfPreset" style="margin-top:6px;">
                            <label data-i18n="perfPreset">Performance Preset</label>
                            <select id="selLocalPerfPreset" style="width:185px; font-size:12px; font-weight:600;">
                                <option value="low" data-i18n="perfLow" ${(settings.localPerfPreset||"standard")==="low"?"selected":""}>Low (Max Depth 15)</option>
                                <option value="standard" data-i18n="perfStandard" ${(settings.localPerfPreset||"standard")==="standard"?"selected":""}>Standard (Default)</option>
                                <option value="high" data-i18n="perfHigh" ${(settings.localPerfPreset||"standard")==="high"?"selected":""}>High (Unrestricted)</option>
                                <option value="custom" data-i18n="perfCustom" ${(settings.localPerfPreset||"standard")==="custom"?"selected":""}>Custom</option>
                            </select>
                        </div>
                        <div id="lblPerfPresetDesc" style="font-size:11px; color:var(--bot-t-sec); text-align:right; line-height:1.3;"></div>
                    </div>

                    <div class="sect" style="background:var(--bot-card-bg); border:1px solid var(--bot-card-b); border-radius:8px; padding:12px; gap:8px;">
                        <div class="sect-title" style="display:flex; justify-content:space-between; align-items:center;">
                            <span data-i18n="storageInv">Local Storage Inventory</span>
                            <span data-i18n="idbCacheLbl" style="font-size:11px; color:var(--bot-t-sec);">IndexedDB Cache</span>
                        </div>

                        <div id="localAssetInventory" style="display:flex; flex-direction:column; gap:6px; font-size:11.5px;">
                            <div class="local-asset-row">
                                <span style="color:var(--bot-t); font-weight:500;" data-i18n="runnerScript">Runner Script (JS)</span>
                                <span id="assetStatusJs" class="local-asset-val">Checking...</span>
                            </div>
                            <div id="rowAssetWasm" class="local-asset-row">
                                <span style="color:var(--bot-t); font-weight:500;" data-i18n="neuralWeights">Neural Weights (WASM / NNUE)</span>
                                <span id="assetStatusWasm" class="local-asset-val">Checking...</span>
                            </div>
                        </div>

                        <div id="progressContainer">
                            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                                <span id="progressPhaseLabel" style="font-size:11.5px; font-weight:600; color:var(--bot-accent-blue);">Ready</span>
                                <span id="progressDetailLabel" style="font-size:11px; font-family:monospace; color:var(--bot-t-sec);">0%</span>
                            </div>
                            <div class="progress-track">
                                <div class="progress-fill" id="localProgressFill"></div>
                            </div>
                        </div>

                        <div class="local-btn-row">
                            <button id="btnLocalInstall" class="btn-action-primary" data-i18n="installLaunch" style="flex:1.4 1 120px; height:32px; font-weight:600;">Install / Launch</button>
                            <button id="btnLocalReinstall" class="btn-action-secondary" data-i18n="redownload" style="flex:1 1 92px; height:32px;">Re-download</button>
                            <button id="btnLocalUninstall" class="btn-action-secondary" data-i18n="clearCache" style="flex:1 1 92px; height:32px; color:#f85149 !important; border-color:rgba(248,81,73,0.3) !important;">Clear Cache</button>
                        </div>
                        <div id="rowSharedFolderSection" style="border-top:1px solid var(--bot-b); margin-top:4px; padding-top:8px; display:flex; flex-direction:column; gap:6px;">
                            <div class="sect-title" data-i18n="sharedFolderTitle">Shared Folder (Firefox Containers)</div>
                            <div class="row" data-i18n-title="localServerUrl">
                                <label style="font-size:11.5px;" data-i18n="localServerLbl">Local Folder URL</label>
                                <input type="text" id="inpLocalServerUrl" class="local-srv-inp" placeholder="http://127.0.0.1:8765" value="${escapeHtml(settings.localServerUrl || "")}" style="width:180px; font-family:monospace; font-size:11px;">
                            </div>
                            <label class="switch-row" data-i18n-title="localServerDirect">
                                <span style="font-size:11.5px;" data-i18n="localServerDirectLbl">Stream Direct (Zero Container Disk Copy)</span>
                                <input type="checkbox" id="chkLocalServerDirect" ${settings.localServerDirect !== false ? "checked" : ""}>
                                <span class="switch-pill"></span>
                            </label>
                            <div style="display:flex; gap:6px;">
                                <button type="button" id="btnLocalExportFile" class="btn-action-secondary" style="flex:1; height:26px; font-size:11px;" data-i18n="localExportBtn">Save Model File</button>
                                <button type="button" id="btnLocalImportFile" class="btn-action-secondary" style="flex:1; height:26px; font-size:11px;" data-i18n="localImportBtn">Load File</button>
                                <input type="file" id="inpLocalImportFile" accept=".onnx,.wasm,.js,.nnue" style="position:fixed; left:-9999px; top:-9999px; width:1px; height:1px; opacity:0; pointer-events:none;">
                            </div>
                            <div id="lblSharedServerHint" style="font-size:10px; color:var(--bot-t-sec); line-height:1.3;" data-i18n="sharedFolderHint">Firefox isolates IndexedDB per container &amp; blocks file://. Put your .onnx/.wasm in one folder, run "python -m http.server 8765" there, and enter http://127.0.0.1:8765 above.</div>
                        </div>
                    </div>

                    <div class="sect">
                        <div class="sect-title" id="lblLocalParamsTitle" data-i18n="uciParams">UCI Parameters &amp; Strength</div>
                        <div id="localStrengthBanner" style="display:none; font-size:11px; color:#58a6ff; background:rgba(88,166,255,0.1); border:1px solid rgba(88,166,255,0.28); border-radius:6px; padding:5px 8px;"></div>
                        <div class="row" id="rowHash" data-i18n-title="hash">
                            <label data-i18n="hashMem">Hash Memory (MB)</label>
                            <input type="number" id="localHashMB" min="1" max="2048" value="${settings.localHashMB}">
                        </div>
                        <div class="row" id="rowMoveOverhead" data-i18n-title="overhead">
                            <label data-i18n="moveOverhead">Move Overhead (ms)</label>
                            <input type="number" id="localMoveOverhead" min="0" max="5000" value="${settings.localMoveOverhead}">
                        </div>
                        <div class="row" id="rowSlowMover" title="Scales time allocation (10–1000, default 100)">
                            <label>Slow Mover</label>
                            <input type="number" id="localSlowMover" min="10" max="1000" value="${settings.localSlowMover ?? 100}">
                        </div>
                        <div class="row" id="rowContempt" title="Draw avoidance bias (-100 to 100, default 24)">
                            <label>Contempt</label>
                            <input type="number" id="localContempt" min="-100" max="100" value="${settings.localContempt ?? 24}">
                        </div>
                        <div id="rowSkillLevel" style="display:flex; flex-direction:column; gap:4px;" data-i18n-title="skill">
                            <div class="row">
                                <label data-i18n="skillLevel">Skill Level (0–20)</label>
                                <input type="number" id="localSkillLevel" min="0" max="20" value="${settings.localSkillLevel}">
                            </div>
                            <input type="range" id="localSkillLevelRange" min="0" max="20" step="1" value="${settings.localSkillLevel}">
                        </div>
                        <div id="rowLimitStrength" style="display:flex; flex-direction:column; gap:6px;" data-i18n-title="limitStr">
                            <label class="switch-row">
                                <span data-i18n="eloCap">Elo Cap Limiter</span>
                                <input type="checkbox" id="localLimitStrength" ${settings.localLimitStrength ? "checked" : ""}>
                                <span class="switch-pill"></span>
                            </label>
                            <div class="row" id="localEloRow" style="${settings.localLimitStrength ? "display:flex;" : "display:none;"}">
                                <label data-i18n="targetElo">Target Elo</label>
                                <input type="number" id="localElo" min="1320" max="3190" value="${settings.localElo}">
                            </div>
                        </div>
                        <div class="row" id="rowMinThink" data-i18n-title="minThink">
                            <label data-i18n="minMoveTime">Min Move Time (ms)</label>
                            <input type="number" id="localMinThinkingTime" min="0" max="5000" value="${settings.localMinThinkTime}">
                        </div>
                        <div id="rowMaiaElo" style="display:none; flex-direction:column; gap:4px;" data-i18n-title="maiaElo">
                            <div class="row">
                                <label data-i18n="targetRating">Target Rating (600–2600)</label>
                                <input type="number" id="localMaiaElo" min="600" max="2600" step="50" value="${settings.localMaiaElo}">
                            </div>
                            <input type="range" id="localMaiaEloRange" min="600" max="2600" step="50" value="${settings.localMaiaElo}">
                        </div>
                        <div class="row" id="rowMaiaTemp" style="display:none;" data-i18n-title="maiaTemp">
                            <label data-i18n="moveVariety">Move Variety (Temp)</label>
                            <div class="slider-group">
                                <input type="range" id="localMaiaTemp" min="0" max="1.5" step="0.1" value="${settings.localMaiaTemp}">
                                <span id="localMaiaTempLbl" style="width:32px; text-align:right; font-family:monospace;">${Number(settings.localMaiaTemp || 0).toFixed(1)}</span>
                            </div>
                        </div>
                        <div class="row" id="rowMaiaTopP" style="display:none;" data-i18n-title="maiaTopP">
                            <label data-i18n="nucleusSamp">Nucleus Sampling (Top-p)</label>
                            <div class="slider-group">
                                <input type="range" id="localMaiaTopP" min="0.1" max="1.0" step="0.05" value="${settings.localMaiaTopP}">
                                <span id="localMaiaTopPLbl" style="width:32px; text-align:right; font-family:monospace;">${Number(settings.localMaiaTopP ?? 0.95).toFixed(2)}</span>
                            </div>
                        </div>
                        <label class="switch-row" id="rowHmTacticalGuard" style="display:none;" title="1-ply safety net over raw Hivemind policy: takes immediate mate-in-1, avoids hanging heavy pieces / enemy drop-mate feeds, and feeds trusted partner mates.">
                            <span>Tactical &amp; Teammate Guard</span>
                            <input type="checkbox" id="localHmTacticalGuard" ${settings.localHmTacticalGuard !== false ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <div class="row" id="rowHmSitThresh" style="display:none;" title="Probability ratio threshold for recommending/executing HM-SIT when your team leads on clock. Lower = wait more, Higher = play faster.">
                            <label>Sit / Wait Sensitivity</label>
                            <div class="slider-group">
                                <input type="range" id="localHmSitThresh" min="0.15" max="0.90" step="0.05" value="${settings.localHmSitThresh ?? 0.50}">
                                <span id="localHmSitThreshLbl" style="width:36px; text-align:right; font-family:monospace;">${Math.round((settings.localHmSitThresh ?? 0.50) * 100)}%</span>
                            </div>
                        </div>
                        <div class="row" id="rowHmTemp" style="display:none;" title="Sampling temperature for Hivemind moves (0.0 = greedy best policy move).">
                            <label>Move Variety (Temp)</label>
                            <div class="slider-group">
                                <input type="range" id="localHmTemp" min="0" max="1.0" step="0.05" value="${settings.localHmTemp ?? 0.0}">
                                <span id="localHmTempLbl" style="width:36px; text-align:right; font-family:monospace;">${Number(settings.localHmTemp || 0).toFixed(2)}</span>
                            </div>
                        </div>
                        <div id="rowHmNote" style="display:none; font-size:10.5px; color:#d29922; line-height:1.3; padding:4px 6px; border-radius:6px; background:rgba(210,153,34,0.1); border:1px solid rgba(210,153,34,0.28);">
                            Raw 1-node ONNX policy (no tree search) — weaker tactically than Fairy-Stockfish. Best used for clock/wait advice or with Tactical Guard enabled.
                        </div>
                        <div id="rowFowDifficulty" style="display:none; flex-direction:column; gap:4px;" title="Obscuro strength/difficulty (0–100). Active when Time Budget is 0 ms.">
                            <div class="row">
                                <label>Difficulty (0–100)</label>
                                <input type="number" id="localFowDifficulty" min="0" max="100" value="${settings.localFowDifficulty ?? 100}">
                            </div>
                            <input type="range" id="localFowDifficultyRange" min="0" max="100" step="1" value="${settings.localFowDifficulty ?? 100}">
                        </div>
                        <div class="row" id="rowFowTimeMs" style="display:none;" title="Per-move Obscuro CFR/SF time budget in ms (0 = Smart Adaptive 0.5s–4.2s scaled by belief size |P|).">
                            <label>Time Budget (ms, 0=Auto)</label>
                            <input type="number" id="localFowTimeMs" min="0" max="30000" step="500" value="${settings.localFowTimeMs ?? 0}">
                        </div>
                        <div class="row" id="rowFowWorlds" style="display:none;" title="Belief-state particle/world count (4–64). Higher is stronger but slower on single-threaded WASM.">
                            <label>Belief Worlds (4–64)</label>
                            <input type="number" id="localFowWorlds" min="4" max="64" value="${settings.localFowWorlds ?? 48}">
                        </div>
                        <div class="row" id="rowFowMaxRounds" style="display:none;" title="Max Obscuro equilibrium refinement rounds (5–100).">
                            <label>Max Rounds (5–100)</label>
                            <input type="number" id="localFowMaxRounds" min="5" max="100" value="${settings.localFowMaxRounds ?? 100}">
                        </div>
                        <div class="row" id="rowFowSfDepth" style="display:none;" title="Stockfish MultiPV leaf evaluation depth (1–8). Used when Time Budget is 0 ms.">
                            <label>Stockfish Leaf Depth (1–8)</label>
                            <input type="number" id="localFowSfDepth" min="1" max="8" value="${settings.localFowSfDepth ?? 4}">
                        </div>
                        <div id="rowFowNote" style="display:none; font-size:10.5px; color:#58a6ff; line-height:1.3; padding:4px 6px; border-radius:6px; background:rgba(88,166,255,0.1); border:1px solid rgba(88,166,255,0.28);">
                            Fetches opowell/obscuro-chess + obscuro-ai directly in browser IndexedDB (zero local install) and uses cached single-threaded Stockfish as a sibling worker.
                        </div>
                        <label class="switch-row" id="rowWDLHidden" style="display:none;">
                            <span>WDL Output (Win/Draw/Loss)</span>
                            <input type="checkbox" id="localShowWDL" ${settings.localShowWDL ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                    </div>
                </div>
            </div>
        </div>
        `;
        }

        Object.assign(exports, { renderStyles, buildPanelHtml });
    });

    // --- module: ui/theme.js ---
    __BC.define("ui/theme.js", function (module, exports, require) {
        const { LOCAL_ENGINES, getEngineById } = require("engines/registry.js");
        const { state, settings } = require("core/state.js");
        const { hexToRgb, rgbToHex, hslToRgb } = require("core/colors.js");
        const { isIosDevice, isPuzzlePage, isSupportedScriptPage, isHumanModeActive, getActiveGame, isFogOfWarContext, isFairyVariantContext, isBughouseContext, isWasmThreadsSupported, isWasmSimdSupported } = require("core/config.js");
        const { lsGet, readGmOrLs, getSiteKey, SITE_UI_DEFAULTS, saveSetting } = require("core/storage.js");
        const { Visuals } = require("visuals/visual-manager.js");
        const { getEffectiveLocalModelId } = require("engines/engine-core.js");
        const { peekModelStorage, inspectModelStorage } = require("engines/cache-download.js");
        const updateUI = (...args) => require("ui/update-ui.js").updateUI(...args);
        const { t } = require("i18n/index.js");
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
        } = require("ui/panel-resize.js");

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
    });

    // --- module: ui/ui-elements.js ---
    __BC.define("ui/ui-elements.js", function (module, exports, require) {
        const { state } = require("core/state.js");

        function collectUiRefs(shadow, panel) {
            return {
                panel: panel,
                header: shadow.getElementById("panelHeader"),
                minBtn: shadow.getElementById("minBtn"),
                miniHud: shadow.getElementById("miniHud"),
                hudChevron: shadow.getElementById("hudChevron"),
                hudScore: shadow.getElementById("hudScore"),
                hudAdv: shadow.getElementById("hudAdv"),
                hudMove: shadow.getElementById("hudMove"),
                hudTime: shadow.getElementById("hudTime"),
                hudGrade: shadow.getElementById("hudGrade"),
                moveResult: shadow.getElementById("moveResult"),
                liveOutput: shadow.getElementById("statusBox"),
                gradeBanner: shadow.getElementById("gradeBanner"),
                explainerBar: shadow.getElementById("explainerBar"),
                explainerHead: shadow.getElementById("explainerHead"),
                explainerIcon: shadow.getElementById("explainerIcon"),
                explainerHeadline: shadow.getElementById("explainerHeadline"),
                explainerEval: shadow.getElementById("explainerEval"),
                explainerTabBest: shadow.getElementById("explainerTabBest"),
                explainerTabLast: shadow.getElementById("explainerTabLast"),
                explainerCaret: shadow.getElementById("explainerCaret"),
                explainerBody: shadow.getElementById("explainerBody"),
                mobileUnhideSpot: shadow.getElementById("mobileUnhideSpot"),
                tallyPanel: shadow.getElementById("tallyPanel"),
                tallyHeader: shadow.getElementById("tallyHeader"),
                tallyCloseBtn: shadow.getElementById("tallyCloseBtn"),
                gradeBreakdown: shadow.getElementById("gradeBreakdown"),
                tabEngine: shadow.getElementById("tabEngine"),
                tabFeatures: shadow.getElementById("tabFeatures"),
                rowPanelLayout: shadow.getElementById("rowPanelLayout"),
                segPanelLayout: shadow.getElementById("segPanelLayout"),
                segUiPreset: shadow.getElementById("segUiPreset"),
                segMenuAnim: shadow.getElementById("segMenuAnim"),
                btnAdvUi: shadow.getElementById("btnAdvUi"),
                advUiModalOv: shadow.getElementById("advUiModalOv"),
                advUiModal: shadow.getElementById("advUiModal"),
                advUiModalClose: shadow.getElementById("advUiModalClose"),
                delayDisplay: shadow.getElementById("delayDisplay"),
                btnAnalyze: shadow.getElementById("btnAnalyze"),
                segCloud: shadow.getElementById("segCloud"),
                segLocal: shadow.getElementById("segLocal"),
                rowHumanSubWrap: shadow.getElementById("rowHumanSubWrap"),
                chkAutoFallback: shadow.getElementById("chkAutoFallback"),
                rowAutoFallback: shadow.getElementById("rowAutoFallback"),
                clockDisplay: shadow.getElementById("clockDisplay"),
                rowOpeningBook: shadow.getElementById("rowOpeningBook"),
                chkOpeningBook: shadow.getElementById("chkOpeningBook"),
                rowOpeningBookOpts: shadow.getElementById("rowOpeningBookOpts"),
                rowOpeningsBtn: shadow.getElementById("rowOpeningsBtn"),
                btnOpenings: shadow.getElementById("btnOpenings"),
                rowForceOpening: shadow.getElementById("rowForceOpening"),
                chkForceOpening: shadow.getElementById("chkForceOpening"),

                chkGhostBoard: shadow.getElementById("chkGhostBoard"),
                rowGhostPlies: shadow.getElementById("rowGhostPlies"),
                inpGhostPlies: shadow.getElementById("inpGhostPlies"),
                lblGhostPlies: shadow.getElementById("lblGhostPlies"),
                rowGhostOpacity: shadow.getElementById("rowGhostOpacity"),
                inpGhostOpacity: shadow.getElementById("inpGhostOpacity"),
                lblGhostOpacity: shadow.getElementById("lblGhostOpacity"),
                rowFocus: shadow.getElementById("rowFocus"),
                selFocus: shadow.getElementById("selFocus"),
                lblFocusNote: shadow.getElementById("lblFocusNote"),
                rowFocusCustom: shadow.getElementById("rowFocusCustom"),
                inpFocusAtk: shadow.getElementById("inpFocusAtk"),
                lblFocusAtk: shadow.getElementById("lblFocusAtk"),
                inpFocusSaf: shadow.getElementById("inpFocusSaf"),
                lblFocusSaf: shadow.getElementById("lblFocusSaf"),
                inpFocusSim: shadow.getElementById("inpFocusSim"),
                lblFocusSim: shadow.getElementById("lblFocusSim"),
                inpFocusTol: shadow.getElementById("inpFocusTol"),
                lblFocusTol: shadow.getElementById("lblFocusTol"),
                chkAutoSkill: shadow.getElementById("chkAutoSkill"),
                rowAutoSkillOpts: shadow.getElementById("rowAutoSkillOpts"),
                rowEngineDepth: shadow.getElementById("rowEngineDepth"),
                inpEngineDepth: shadow.getElementById("inpEngineDepth"),
                lblEngineDepth: shadow.getElementById("lblEngineDepth"),
                chkAutoSkillFatigue: shadow.getElementById("chkAutoSkillFatigue"),
                rowAutoSkillEndurance: shadow.getElementById("rowAutoSkillEndurance"),
                inpAutoSkillEndurance: shadow.getElementById("inpAutoSkillEndurance"),
                lblAutoSkillEndurance: shadow.getElementById("lblAutoSkillEndurance"),
                lblAutoSkillMode: shadow.getElementById("lblAutoSkillMode"),
                lblAutoSkillLive: shadow.getElementById("lblAutoSkillLive"),
                inpAutoSkillGoal: shadow.getElementById("inpAutoSkillGoal"),
                selAutoSkillMode: shadow.getElementById("selAutoSkillMode"),
                selAutoSkillTcPreset: shadow.getElementById("selAutoSkillTcPreset"),
                btnAutoSkillPreset: shadow.getElementById("btnAutoSkillPreset"),
                lblAutoSkillGoalNote: shadow.getElementById("lblAutoSkillGoalNote"),
                inpAutoSkillAvg: shadow.getElementById("inpAutoSkillAvg"),
                inpAutoSkillMin: shadow.getElementById("inpAutoSkillMin"),
                inpAutoSkillMax: shadow.getElementById("inpAutoSkillMax"),
                autoSkillSlider: shadow.getElementById("autoSkillSlider"),
                autoSkillTrack: shadow.getElementById("autoSkillTrack"),
                autoSkillFill: shadow.getElementById("autoSkillFill"),
                autoSkillAvgTick: shadow.getElementById("autoSkillAvgTick"),
                autoSkillDotMin: shadow.getElementById("autoSkillDotMin"),
                autoSkillDotMax: shadow.getElementById("autoSkillDotMax"),
                lblAutoSkillDotMin: shadow.getElementById("lblAutoSkillDotMin"),
                lblAutoSkillDotMax: shadow.getElementById("lblAutoSkillDotMax"),
                chkRun: shadow.getElementById("chkRun"),
                chkStreamer: shadow.getElementById("chkStreamer"),
                rowStreamerOpts: shadow.getElementById("rowStreamerOpts"),
                rowStreamerStyle: shadow.getElementById("rowStreamerStyle"),
                selStreamerStyle: shadow.getElementById("selStreamerStyle"),
                selStreamerMouse: shadow.getElementById("selStreamerMouse"),
                chkStreamerOverlays: shadow.getElementById("chkStreamerOverlays"),
                chkHideMainUi: shadow.getElementById("chkHideMainUi"),
                btnStreamerHideUI: shadow.getElementById("btnStreamerHideUI"),
                rowMoveAudio: shadow.getElementById("rowMoveAudio"),
                chkMoveAudio: shadow.getElementById("chkMoveAudio"),
                rowMoveAudioOpts: shadow.getElementById("rowMoveAudioOpts"),
                selMoveAudioMode: shadow.getElementById("selMoveAudioMode"),
                selMoveAudioStyle: shadow.getElementById("selMoveAudioStyle"),
                inpMoveAudioRate: shadow.getElementById("inpMoveAudioRate"),
                lblMoveAudioRate: shadow.getElementById("lblMoveAudioRate"),
                inpMoveAudioVol: shadow.getElementById("inpMoveAudioVol"),
                lblMoveAudioVol: shadow.getElementById("lblMoveAudioVol"),
                btnMoveAudioTest: shadow.getElementById("btnMoveAudioTest"),
                hiTabGeneral: shadow.getElementById("hiTabGeneral"),
                hiTabItems: shadow.getElementById("hiTabItems"),
                hiPaneGeneral: shadow.getElementById("hiPaneGeneral"),
                hiPaneItems: shadow.getElementById("hiPaneItems"),
                streamerHideTargetsList: shadow.getElementById("streamerHideTargetsList"),
                chkGrade: shadow.getElementById("chkGrade"),
                rowGradeOpts: shadow.getElementById("rowGradeOpts"),
                rowGradeDepth: shadow.getElementById("rowGradeDepth"),
                inpGradeDepth: shadow.getElementById("inpGradeDepth"),
                rowGradeOrder: shadow.getElementById("rowGradeOrder"),
                selGradeOrder: shadow.getElementById("selGradeOrder"),
                rowGradeDisplay: shadow.getElementById("rowGradeDisplay"),
                selGradeDisplay: shadow.getElementById("selGradeDisplay"),
                rowGradeEngine: shadow.getElementById("rowGradeEngine"),
                selGradeEngine: shadow.getElementById("selGradeEngine"),
                rowGradeVariants: shadow.getElementById("rowGradeVariants"),
                btnGradeVariants: shadow.getElementById("btnGradeVariants"),
                gradeVariantsModalOv: shadow.getElementById("gradeVariantsModalOv"),
                gradeVariantsModal: shadow.getElementById("gradeVariantsModal"),
                gradeVariantsModalClose: shadow.getElementById("gradeVariantsModalClose"),
                rowBlunderGuard: shadow.getElementById("rowBlunderGuard"),
                chkBlunderGuard: shadow.getElementById("chkBlunderGuard"),
                rowBlunderGuardConfig: shadow.getElementById("rowBlunderGuardConfig"),
                btnBlunderGuardConfig: shadow.getElementById("btnBlunderGuardConfig"),
                blunderGuardModalOv: shadow.getElementById("blunderGuardModalOv"),
                blunderGuardModal: shadow.getElementById("blunderGuardModal"),
                blunderGuardModalClose: shadow.getElementById("blunderGuardModalClose"),
                rowCheckmateType: shadow.getElementById("rowCheckmateType"),
                chkCheckmateType: shadow.getElementById("chkCheckmateType"),
                rowCheckmateTypeOpts: shadow.getElementById("rowCheckmateTypeOpts"),
                btnCheckmateTypes: shadow.getElementById("btnCheckmateTypes"),
                checkmateTypeModalOv: shadow.getElementById("checkmateTypeModalOv"),
                checkmateTypeModal: shadow.getElementById("checkmateTypeModal"),
                checkmateTypeModalClose: shadow.getElementById("checkmateTypeModalClose"),
                chkCmAutoDisable: shadow.getElementById("chkCmAutoDisable"),
                inpCmSearch: shadow.getElementById("inpCmSearch"),
                chkMove: shadow.getElementById("chkMove"),
                rowAutoMoveOpts: shadow.getElementById("rowAutoMoveOpts"),
                rowSimulateMouse: shadow.getElementById("rowSimulateMouse"),
                chkSimulateMouse: shadow.getElementById("chkSimulateMouse"),
                rowSimMouseOpts: shadow.getElementById("rowSimMouseOpts"),
                rowSimMarkings: shadow.getElementById("rowSimMarkings"),
                chkSimMarkings: shadow.getElementById("chkSimMarkings"),
                rowSimCuriosity: shadow.getElementById("rowSimCuriosity"),
                chkSimCuriosity: shadow.getElementById("chkSimCuriosity"),
                chkPremove: shadow.getElementById("chkPremove"),
                rowPremoveScrOnly: shadow.getElementById("rowPremoveScrOnly"),
                chkPremoveScrambleOnly: shadow.getElementById("chkPremoveScrambleOnly"),
                chkPlayInsufDraw: shadow.getElementById("chkPlayInsufDraw"),
                chkAutoAbort: shadow.getElementById("chkAutoAbort"),
                rowAutoAbortGames: shadow.getElementById("rowAutoAbortGames"),
                inpAutoAbortMinGames: shadow.getElementById("inpAutoAbortMinGames"),
                chkAutoDraw: shadow.getElementById("chkAutoDraw"),
                rowOutlineWidth: shadow.getElementById("rowOutlineWidth"),
                inpOutlineW: shadow.getElementById("inpOutlineW"),
                lblOutlineW: shadow.getElementById("lblOutlineW"),
                chkCompactMode: shadow.getElementById("chkCompactMode"),
                chkPanicOverlays: shadow.getElementById("chkPanicOverlays"),
                rowHover: shadow.getElementById("rowHover"),
                chkHover: shadow.getElementById("chkHover"),
                chkHumanMode: shadow.getElementById("chkHumanMode"),
                rowHumanOpts: shadow.getElementById("rowHumanOpts"),
                rowHumanPreset: shadow.getElementById("rowHumanPreset"),
                selHumanPreset: shadow.getElementById("selHumanPreset"),
                lblHumanNote: shadow.getElementById("lblHumanNote"),
                rowHumanTimeScale: shadow.getElementById("rowHumanTimeScale"),
                inpHumanTimeScale: shadow.getElementById("inpHumanTimeScale"),
                lblHumanTimeScale: shadow.getElementById("lblHumanTimeScale"),
                rowSkillReduction: shadow.getElementById("rowSkillReduction"),
                inpSkillReduction: shadow.getElementById("inpSkillReduction"),
                lblSkillReduction: shadow.getElementById("lblSkillReduction"),
                lblSkillReductionDesc: shadow.getElementById("lblSkillReductionDesc"),
                chkScrambleMode: shadow.getElementById("chkScrambleMode"),
                rowScrambleOpts: shadow.getElementById("rowScrambleOpts"),
                inpScrambleSec: shadow.getElementById("inpScrambleSec"),
                inpScrambleMin: shadow.getElementById("inpScrambleMin"),
                inpScrambleMax: shadow.getElementById("inpScrambleMax"),
                chkFlagOppMode: shadow.getElementById("chkFlagOppMode"),
                rowFlagOppOpts: shadow.getElementById("rowFlagOppOpts"),
                inpFlagOppSec: shadow.getElementById("inpFlagOppSec"),
                inpFlagOppMin: shadow.getElementById("inpFlagOppMin"),
                inpFlagOppMax: shadow.getElementById("inpFlagOppMax"),
                rowPremoveSuggestion: shadow.getElementById("rowPremoveSuggestion"),
                chkPremoveSuggestion: shadow.getElementById("chkPremoveSuggestion"),
                chkEvalBar: shadow.getElementById("chkEvalBar"),
                chkMoveExplainer: shadow.getElementById("chkMoveExplainer"),
                chkSaveHistory: shadow.getElementById("chkSaveHistory"),
                chkPV: shadow.getElementById("chkPV"),
                rowMultiBest: shadow.getElementById("rowMultiBest"),
                chkMultiBest: shadow.getElementById("chkMultiBest"),
                rowMultiBestCount: shadow.getElementById("rowMultiBestCount"),
                inpMultiBestCount: shadow.getElementById("inpMultiBestCount"),
                lblMultiBestCount: shadow.getElementById("lblMultiBestCount"),
                rowMultiBestMode: shadow.getElementById("rowMultiBestMode"),
                selMultiBestMode: shadow.getElementById("selMultiBestMode"),

                chkDefBoxes: shadow.getElementById("chkDefBoxes"),
                chkThreatArrows: shadow.getElementById("chkThreatArrows"),
                chkPinOverlays: shadow.getElementById("chkPinOverlays"),
                segDefSide: shadow.getElementById("segDefSide"),
                rowPinScope: shadow.getElementById("rowPinScope"),
                segPinScope: shadow.getElementById("segPinScope"),
                simCursor: state.ui?.simCursor || null,
                inpArrowW: shadow.getElementById("inpArrowW"),
                lblArrowW: shadow.getElementById("lblArrowW"),
                inpArrowOp: shadow.getElementById("inpArrowOp"),
                lblArrowOp: shadow.getElementById("lblArrowOp"),
                chkQueue: shadow.getElementById("chkQueue"),
                rowQueueDelay: shadow.getElementById("rowQueueDelay"),
                chkQueueHumanDelay: shadow.getElementById("chkQueueHumanDelay"),
                rowQueueDelayRange: shadow.getElementById("rowQueueDelayRange"),
                lblQueueHumanStatus: shadow.getElementById("lblQueueHumanStatus"),
                inpQueueMin: shadow.getElementById("inpQueueMin"),
                inpQueueMax: shadow.getElementById("inpQueueMax"),
                inpQueueMaxGames: shadow.getElementById("inpQueueMaxGames"),
                chkAutoRematch: shadow.getElementById("chkAutoRematch"),
                rowRematchOpts: shadow.getElementById("rowRematchOpts"),
                inpRematchDelay: shadow.getElementById("inpRematchDelay"),
                rowRematchDecline: shadow.getElementById("rowRematchDecline"),
                inpRematchDecline: shadow.getElementById("inpRematchDecline"),
                lblRematchDecline: shadow.getElementById("lblRematchDecline"),
                rowMoveKeybind: shadow.getElementById("rowMoveKeybind"),
                btnMoveKeybind: shadow.getElementById("btnMoveKeybind"),
                btnAutoMoveKeybind: shadow.getElementById("btnAutoMoveKeybind"),
                btnUiKeybind: shadow.getElementById("btnUiKeybind"),
                rowDelayWindow: shadow.getElementById("rowDelayWindow"),
                inpMin: shadow.getElementById("inpMin"),
                inpMax: shadow.getElementById("inpMax"),
                btnReset: shadow.getElementById("btnReset"),
                wrapGameEngineExtras: shadow.getElementById("wrapGameEngineExtras"),
                sectPuzzleControls: shadow.getElementById("sectPuzzleControls"),
                sectVariantControls: shadow.getElementById("sectVariantControls"),
                varActiveBadge: shadow.getElementById("varActiveBadge"),
                chkVarRun: shadow.getElementById("chkVarRun"),
                rowVarDepth: shadow.getElementById("rowVarDepth"),
                inpVarDepth: shadow.getElementById("inpVarDepth"),
                lblVarDepth: shadow.getElementById("lblVarDepth"),
                chkVarMove: shadow.getElementById("chkVarMove"),
                lblVarMoveTitle: shadow.getElementById("lblVarMoveTitle"),
                rowVarSimulateMouse: shadow.getElementById("rowVarSimulateMouse"),
                chkVarSimulateMouse: shadow.getElementById("chkVarSimulateMouse"),
                rowVarMoveKeybind: shadow.getElementById("rowVarMoveKeybind"),
                btnVarMoveKeybind: shadow.getElementById("btnVarMoveKeybind"),
                rowVarHumanMode: shadow.getElementById("rowVarHumanMode"),
                chkVarHumanMode: shadow.getElementById("chkVarHumanMode"),
                rowVarHumanOpts: shadow.getElementById("rowVarHumanOpts"),
                varBugHint: shadow.getElementById("varBugHint"),
                selVarHumanPreset: shadow.getElementById("selVarHumanPreset"),
                inpVarHumanTimeScale: shadow.getElementById("inpVarHumanTimeScale"),
                lblVarHumanTimeScale: shadow.getElementById("lblVarHumanTimeScale"),
                varClockDisplay: shadow.getElementById("varClockDisplay"),
                rowVarScrambleMode: shadow.getElementById("rowVarScrambleMode"),
                chkVarScrambleMode: shadow.getElementById("chkVarScrambleMode"),
                rowVarScrambleOpts: shadow.getElementById("rowVarScrambleOpts"),
                inpVarScrambleSec: shadow.getElementById("inpVarScrambleSec"),
                inpVarScrambleMin: shadow.getElementById("inpVarScrambleMin"),
                inpVarScrambleMax: shadow.getElementById("inpVarScrambleMax"),
                rowVarDelayWindow: shadow.getElementById("rowVarDelayWindow"),
                inpVarMin: shadow.getElementById("inpVarMin"),
                inpVarMax: shadow.getElementById("inpVarMax"),
                chkVarEvalBar: shadow.getElementById("chkVarEvalBar"),
                chkVarPV: shadow.getElementById("chkVarPV"),
                varDelayDisplay: shadow.getElementById("varDelayDisplay"),
                sectGameFeatures: shadow.getElementById("sectGameFeatures"),
                chkPzMove: shadow.getElementById("chkPzMove"),
                rowPzSimulateMouse: shadow.getElementById("rowPzSimulateMouse"),
                chkPzSimulateMouse: shadow.getElementById("chkPzSimulateMouse"),
                segPzSpeed: shadow.getElementById("segPzSpeed"),
                rowPzBarelyBeat: shadow.getElementById("rowPzBarelyBeat"),
                chkPzBarelyBeat: shadow.getElementById("chkPzBarelyBeat"),
                rowPzStopRating: shadow.getElementById("rowPzStopRating"),
                chkPzStopRating: shadow.getElementById("chkPzStopRating"),
                rowPzStopRatingVal: shadow.getElementById("rowPzStopRatingVal"),
                inpPzStopRating: shadow.getElementById("inpPzStopRating"),
                rowPzQueue: shadow.getElementById("rowPzQueue"),
                chkPzQueue: shadow.getElementById("chkPzQueue"),
                rowPzQueueDelay: shadow.getElementById("rowPzQueueDelay"),
                chkPzQueueHumanDelay: shadow.getElementById("chkPzQueueHumanDelay"),
                rowPzQueueDelayRange: shadow.getElementById("rowPzQueueDelayRange"),
                lblPzQueueHumanStatus: shadow.getElementById("lblPzQueueHumanStatus"),
                inpPzQueueMin: shadow.getElementById("inpPzQueueMin"),
                inpPzQueueMax: shadow.getElementById("inpPzQueueMax"),
                inpPzQueueMaxGames: shadow.getElementById("inpPzQueueMaxGames"),
                rowPzMoveKeybind: shadow.getElementById("rowPzMoveKeybind"),
                btnPzMoveKeybind: shadow.getElementById("btnPzMoveKeybind"),
                pzPaceDisplay: shadow.getElementById("pzPaceDisplay"),
                pzTempSolDisplay: shadow.getElementById("pzTempSolDisplay"),
                pzSolLbl: shadow.getElementById("pzSolLbl"),
                pzSolVal: shadow.getElementById("pzSolVal"),
                btnVisuals: shadow.getElementById("btnVisuals"),
                btnLang: shadow.getElementById("btnLang"),
                btnDiscord: shadow.getElementById("btnDiscord"),
                discordToast: shadow.getElementById("discordToast"),
                discordToastClose: shadow.getElementById("discordToastClose"),
                localBtn: shadow.getElementById("localBtn"),
                modalOv: shadow.getElementById("modalOv"),
                modal: shadow.getElementById("modal"),
                modalClose: shadow.getElementById("modalClose"),
                configPreviewModalOv: shadow.getElementById("configPreviewModalOv"),
                configPreviewModal: shadow.getElementById("configPreviewModal"),
                configPreviewClose: shadow.getElementById("configPreviewClose"),
                configSectionsModalOv: shadow.getElementById("configSectionsModalOv"),
                configSectionsModal: shadow.getElementById("configSectionsModal"),
                langModalOv: shadow.getElementById("langModalOv"),
                langModal: shadow.getElementById("langModal"),
                langModalClose: shadow.getElementById("langModalClose"),
                btnHistory: shadow.getElementById("btnHistory"),
                historyModalOv: shadow.getElementById("historyModalOv"),
                historyModal: shadow.getElementById("historyModal"),
                historyModalClose: shadow.getElementById("historyModalClose"),
                replayModalOv: shadow.getElementById("replayModalOv"),
                replayModal: shadow.getElementById("replayModal"),
                replayModalClose: shadow.getElementById("replayModalClose"),
                btnMusic: shadow.getElementById("btnMusic"),
                musicModalOv: shadow.getElementById("musicModalOv"),
                musicModal: shadow.getElementById("musicModal"),
                musicModalClose: shadow.getElementById("musicModalClose"),
                studioModalOv: shadow.getElementById("studioModalOv"),
                studioModal: shadow.getElementById("studioModal"),
                hideItemsModalOv: shadow.getElementById("hideItemsModalOv"),
                hideItemsModal: shadow.getElementById("hideItemsModal"),
                hideUiConfirmModalOv: shadow.getElementById("hideUiConfirmModalOv"),
                hideUiConfirmModal: shadow.getElementById("hideUiConfirmModal"),
                hideUiConfirmClose: shadow.getElementById("hideUiConfirmClose"),
                btnHideConfirmKey: shadow.getElementById("btnHideConfirmKey"),
                lblHideConfirmStatus: shadow.getElementById("lblHideConfirmStatus"),
                btnHideConfirmCancel: shadow.getElementById("btnHideConfirmCancel"),
                btnHideConfirmOk: shadow.getElementById("btnHideConfirmOk"),
                openingsModalOv: shadow.getElementById("openingsModalOv"),
                openingsModal: shadow.getElementById("openingsModal"),
                openingsModalClose: shadow.getElementById("openingsModalClose"),


                localModalOv: shadow.getElementById("localModalOv"),
                localModal: shadow.getElementById("localModal"),
                localModalClose: shadow.getElementById("localModalClose"),
                visType: shadow.getElementById("visType"),
                sliderH: shadow.getElementById("sliderH"),
                sliderS: shadow.getElementById("sliderS"),
                sliderL: shadow.getElementById("sliderL"),
                colorPreview: shadow.getElementById("colorPreview"),
                inpR: shadow.getElementById("inpR"),
                inpG: shadow.getElementById("inpG"),
                inpB: shadow.getElementById("inpB"),
                inpHex: shadow.getElementById("inpHex"),
                btnThemeDark: shadow.getElementById("btnThemeDark"),
                btnThemeLight: shadow.getElementById("btnThemeLight"),
                rowFakeTitle: shadow.getElementById("rowFakeTitle"),
                selFakeTitle: shadow.getElementById("selFakeTitle"),
                rowFakeBadge: shadow.getElementById("rowFakeBadge"),
                selFakeBadge: shadow.getElementById("selFakeBadge"),
                rowFakeName: shadow.getElementById("rowStreamerName"),
                inpStreamerName: shadow.getElementById("inpStreamerName"),
                rowFakeCountry: shadow.getElementById("rowStreamerCountry"),
                selStreamerCountry: shadow.getElementById("selStreamerCountry"),
                rowFakeAvatar: shadow.getElementById("rowStreamerAvatar"),
                inpStreamerAvatar: shadow.getElementById("inpStreamerAvatar"),
                btnStreamerAvatarUpload: shadow.getElementById("btnStreamerAvatarUpload"),
                btnStreamerAvatarClear: shadow.getElementById("btnStreamerAvatarClear"),
                inpStreamerAvatarFile: shadow.getElementById("inpStreamerAvatarFile"),
                inpMenuOp: shadow.getElementById("inpMenuOp"),
                lblMenuOp: shadow.getElementById("lblMenuOp"),
                selMenuPos: shadow.getElementById("selMenuPos")
            };
        }

        Object.assign(exports, { collectUiRefs });
    });

    // --- module: ui/panel-resize.js ---
    __BC.define("ui/panel-resize.js", function (module, exports, require) {
        const { RT } = require("core/runtime.js");
        const { state: defaultState, settings: defaultSettings } = require("core/state.js");
        const { isPuzzlePage: defaultIsPuzzlePage } = require("core/config.js");
        const { readGmOrLs, getSiteKey: defaultGetSiteKey, gmSave: defaultGmSave } = require("core/storage.js");

        function isSyntheticResizeEvent(ev) {
            return Boolean(!ev || ev._sfSim || ev.isTrusted === false || RT.syntheticActive);
        }

        const PANEL_RESIZE_CONFIG = Object.freeze({
            minWidth: 320,
            maxWidth: Infinity,
            minHeight: 300,
            maxHeight: Infinity,
            defaultWidth: 438,
            maxDefaultHeight: 780,
            defaultHeightViewportRatio: 0.78,
            viewportMargin: 8,
            keyboardStep: 12,
            keyboardShiftStep: 40,
            narrowLayoutWidth: 480
        });

        const PANEL_RESIZE_DIRECTIONS = Object.freeze(["n", "e", "s", "w"]);

        const PANEL_RESIZE_FALLBACK_LABELS = Object.freeze({
            group: "Resize panel",
            n: "Resize panel from top edge",
            e: "Resize panel from right edge",
            s: "Resize panel from bottom edge",
            w: "Resize panel from left edge"
        });

        const DEFAULT_WIDTH_BY_PROFILE = Object.freeze({
            single: 390,
            double: 560,
            tabs: 390,
            puzzle: PANEL_RESIZE_CONFIG.defaultWidth,
            new: 860
        });

        const DOCKED_POSITIONS = new Set(["top-left", "top-right", "bottom-left", "bottom-right"]);
        const MAX_ACCEPTED_STORED_PX = 10000;
        const TRANSIENT_ANIM_CLASSES = Object.freeze(["sf-startup-anim", "sf-panel-expand", "sf-hud-pop", "sf-preview-pop"]);

        function hasTransientAnim(panel) {
            if (!panel?.classList) return false;
            return TRANSIENT_ANIM_CLASSES.some((c) => panel.classList.contains(c));
        }

        function clearTransientAnim(panel) {
            if (!panel) return;
            if (panel.classList) {
                for (const c of TRANSIENT_ANIM_CLASSES) panel.classList.remove(c);
            }
            if (panel.style) panel.style.transform = "none";
        }

        function clamp(value, min, max) {
            if (!Number.isFinite(value)) return min;
            if (min > max) return min;
            return Math.max(min, Math.min(max, value));
        }

        function getViewportRect(vpOverride = null, winObj = null) {
            if (vpOverride && typeof vpOverride === "object") {
                const w = Number(vpOverride.width);
                const h = Number(vpOverride.height);
                const l = Number(vpOverride.left ?? 0);
                const t = Number(vpOverride.top ?? 0);
                if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0 && Number.isFinite(l) && Number.isFinite(t)) {
                    return { left: l, top: t, width: w, height: h };
                }
            }
            const wObj = winObj || (typeof window !== "undefined" ? window : null);
            const vv = wObj?.visualViewport || null;
            const docEl = wObj?.document?.documentElement || (typeof document !== "undefined" ? document.documentElement : null);
            const vvScale = Number(vv?.scale);
            const isPinchZoomed = Number.isFinite(vvScale) && Math.abs(vvScale - 1) > 0.05;
            const layoutW = Number(docEl?.clientWidth || wObj?.innerWidth || 0);
            const layoutH = Number(docEl?.clientHeight || wObj?.innerHeight || 0);
            // position: fixed anchors against the layout viewport (excluding scrollbars differently than visualViewport).
            const rawW = (isPinchZoomed || layoutW > 0) ? layoutW : Number(vv?.width || layoutW);
            const rawH = (isPinchZoomed || layoutH > 0) ? layoutH : Number(vv?.height || layoutH);
            return {
                left: 0,
                top: 0,
                width: (Number.isFinite(rawW) && rawW > 0) ? rawW : 1024,
                height: (Number.isFinite(rawH) && rawH > 0) ? rawH : 768
            };
        }

        function getEffectiveLimits(viewport = null, opts = {}) {
            const vp = getViewportRect(viewport);
            const cfg = PANEL_RESIZE_CONFIG;
            const rawMinW = (Number.isFinite(opts.minWidth) && opts.minWidth > 0) ? opts.minWidth : cfg.minWidth;
            const rawMaxW = (Number.isFinite(opts.maxWidth) && opts.maxWidth > 0) ? opts.maxWidth : cfg.maxWidth;
            const rawMinH = (Number.isFinite(opts.minHeight) && opts.minHeight > 0) ? opts.minHeight : cfg.minHeight;
            const rawMaxH = (Number.isFinite(opts.maxHeight) && opts.maxHeight > 0) ? opts.maxHeight : cfg.maxHeight;

            const margin = Math.min(
                cfg.viewportMargin,
                Math.max(0, vp.width / 2),
                Math.max(0, vp.height / 2)
            );
            const availableWidth = Math.max(1, Math.floor(vp.width - margin * 2));
            const availableHeight = Math.max(1, Math.floor(vp.height - margin * 2));
            const maxWidth = Math.min(rawMaxW, availableWidth);
            const maxHeight = Math.min(rawMaxH, availableHeight);
            const minWidth = Math.min(rawMinW, maxWidth);
            const minHeight = Math.min(rawMinH, maxHeight);

            return {
                viewport: vp,
                margin,
                availableWidth,
                availableHeight,
                maxWidth,
                maxHeight,
                minWidth,
                minHeight
            };
        }

        function normalizeStartRect(rect) {
            if (!rect || typeof rect !== "object") return null;
            const left = Number(rect.left);
            const top = Number(rect.top);
            let width = rect.width !== undefined ? Number(rect.width) : (Number(rect.right) - left);
            let height = rect.height !== undefined ? Number(rect.height) : (Number(rect.bottom) - top);
            if (!Number.isFinite(left) || !Number.isFinite(top) || !Number.isFinite(width) || !Number.isFinite(height)) {
                return null;
            }
            if (width <= 0 || height <= 0) return null;
            const right = rect.right !== undefined && Number.isFinite(Number(rect.right)) ? Number(rect.right) : (left + width);
            const bottom = rect.bottom !== undefined && Number.isFinite(Number(rect.bottom)) ? Number(rect.bottom) : (top + height);
            width = right - left;
            height = bottom - top;
            if (width <= 0 || height <= 0) return null;
            return { left, top, width, height, right, bottom };
        }

        function computePanelResizeRect(start, pointerStart, pointerNow, direction, viewport, limitOpts = {}) {
            if (!PANEL_RESIZE_DIRECTIONS.includes(direction)) return null;
            const s = normalizeStartRect(start);
            if (!s) return null;
            if (!pointerStart || !pointerNow) return null;
            const psx = Number(pointerStart.x);
            const psy = Number(pointerStart.y);
            const pnx = Number(pointerNow.x);
            const pny = Number(pointerNow.y);
            if (!Number.isFinite(psx) || !Number.isFinite(psy) || !Number.isFinite(pnx) || !Number.isFinite(pny)) {
                return null;
            }
            const { viewport: vp, margin, maxWidth, maxHeight, minWidth, minHeight } = getEffectiveLimits(viewport, limitOpts);

            const dx = pnx - psx;
            const dy = pny - psy;

            // Strictly single-axis side resizing: opposite edge and orthogonal axis never move.
            let left = Math.round(s.left);
            let top = Math.round(s.top);
            let width = Math.round(s.width);
            let height = Math.round(s.height);

            if (direction === "e") {
                const rightMin = s.left + minWidth;
                const rightMax = Math.max(rightMin, Math.min(s.left + maxWidth, vp.left + vp.width - margin));
                const nextRight = Math.round(clamp(s.right + dx, rightMin, rightMax));
                width = nextRight - left;
            } else if (direction === "w") {
                const leftMax = s.right - minWidth;
                const leftMin = Math.min(leftMax, Math.max(vp.left + margin, s.right - maxWidth));
                left = Math.round(clamp(s.left + dx, leftMin, leftMax));
                width = Math.round(s.right) - left;
            } else if (direction === "s") {
                const botMin = s.top + minHeight;
                const botMax = Math.max(botMin, Math.min(s.top + maxHeight, vp.top + vp.height - margin));
                const nextBot = Math.round(clamp(s.bottom + dy, botMin, botMax));
                height = nextBot - top;
            } else if (direction === "n") {
                const topMax = s.bottom - minHeight;
                const topMin = Math.min(topMax, Math.max(vp.top + margin, s.bottom - maxHeight));
                top = Math.round(clamp(s.top + dy, topMin, topMax));
                height = Math.round(s.bottom) - top;
            }

            return {
                left,
                top,
                width,
                height,
                right: left + width,
                bottom: top + height
            };
        }

        function computeKeyboardResizeRect(start, direction, key, shiftKey, viewport, limitOpts = {}) {
            if (!PANEL_RESIZE_DIRECTIONS.includes(direction)) return null;
            const west = direction.includes("w");
            const east = direction.includes("e");
            const north = direction.includes("n");
            const south = direction.includes("s");
            const step = shiftKey ? PANEL_RESIZE_CONFIG.keyboardShiftStep : PANEL_RESIZE_CONFIG.keyboardStep;

            let dx = 0;
            let dy = 0;
            if (key === "ArrowLeft" && (west || east)) dx = -step;
            else if (key === "ArrowRight" && (west || east)) dx = step;
            else if (key === "ArrowUp" && (north || south)) dy = -step;
            else if (key === "ArrowDown" && (north || south)) dy = step;
            else return null;

            return computePanelResizeRect(start, { x: 0, y: 0 }, { x: dx, y: dy }, direction, viewport, limitOpts);
        }

        function getProfileLimitOpts(viewport = null, profile = null) {
            const effVp = getViewportRect(viewport);
            const isDesktop = effVp.width > 640;
            return {
                // Keep desktop double-column min width above narrowLayoutWidth (480) so it never collapses into one column.
                minWidth: !isDesktop ? PANEL_RESIZE_CONFIG.minWidth : (profile === "new" ? 620 : (profile === "double" ? 500 : 390)),
                minHeight: (isDesktop && effVp.height >= 540) ? (profile === "new" ? 420 : 360) : PANEL_RESIZE_CONFIG.minHeight
            };
        }

        function clampPanelRectToViewport(rect, viewport = null, anchor = "top-left", limitOpts = {}) {
            const { viewport: vp, margin, maxWidth, maxHeight, minWidth, minHeight } = getEffectiveLimits(viewport, limitOpts);
            const rawW = Number(rect?.width);
            const rawH = Number(rect?.height);
            const width = clamp(Number.isFinite(rawW) && rawW > 0 ? rawW : PANEL_RESIZE_CONFIG.defaultWidth, minWidth, maxWidth);
            const height = clamp(Number.isFinite(rawH) && rawH > 0 ? rawH : getDefaultPanelDimensions("puzzle", vp).height, minHeight, maxHeight);

            const rawLeft = Number(rect?.left);
            const rawTop = Number(rect?.top);
            const rawRight = Number(rect?.right);
            const rawBottom = Number(rect?.bottom);

            let left;
            if (typeof anchor === "string" && anchor.includes("right") && Number.isFinite(rawRight)) {
                left = rawRight - width;
            } else if (Number.isFinite(rawLeft)) {
                left = rawLeft;
            } else if (Number.isFinite(rawRight)) {
                left = rawRight - width;
            } else {
                left = vp.left + margin;
            }

            let top;
            if (typeof anchor === "string" && anchor.includes("bottom") && Number.isFinite(rawBottom)) {
                top = rawBottom - height;
            } else if (Number.isFinite(rawTop)) {
                top = rawTop;
            } else if (Number.isFinite(rawBottom)) {
                top = rawBottom - height;
            } else {
                top = vp.top + margin;
            }

            left = clamp(left, vp.left + margin, vp.left + vp.width - margin - width);
            top = clamp(top, vp.top + margin, vp.top + vp.height - margin - height);

            return {
                left,
                top,
                width,
                height,
                right: left + width,
                bottom: top + height
            };
        }

        function parseStoredDimension(raw) {
            if (raw === null || raw === undefined || raw === "" || typeof raw === "boolean") return null;
            if (typeof raw === "number") {
                if (!Number.isFinite(raw) || raw <= 0 || raw > MAX_ACCEPTED_STORED_PX) return null;
                return Math.round(raw);
            }
            if (typeof raw === "string") {
                const s = raw.trim();
                if (!s || s.toLowerCase() === "auto") return null;
                const m = s.match(/^(\d+(?:\.\d+)?)\s*(?:px)?$/i);
                if (!m) return null;
                const n = Number(m[1]);
                if (!Number.isFinite(n) || n <= 0 || n > MAX_ACCEPTED_STORED_PX) return null;
                return Math.round(n);
            }
            return null;
        }

        function parseStoredOffset(raw) {
            if (raw === null || raw === undefined || raw === "" || typeof raw === "boolean") return null;
            if (typeof raw === "number") {
                if (!Number.isFinite(raw) || raw < 0 || raw > MAX_ACCEPTED_STORED_PX) return null;
                return Math.round(raw);
            }
            if (typeof raw === "string") {
                const s = raw.trim();
                if (!s || s.toLowerCase() === "auto") return null;
                const m = s.match(/^(\d+(?:\.\d+)?)\s*(?:px)?$/i);
                if (!m) return null;
                const n = Number(m[1]);
                if (!Number.isFinite(n) || n < 0 || n > MAX_ACCEPTED_STORED_PX) return null;
                return Math.round(n);
            }
            return null;
        }

        function getDefaultPanelDimensions(profile = "puzzle", viewport = null) {
            const vp = getViewportRect(viewport);
            const { minWidth, maxWidth, minHeight, maxHeight } = getEffectiveLimits(vp);
            const rawW = DEFAULT_WIDTH_BY_PROFILE[profile] ?? PANEL_RESIZE_CONFIG.defaultWidth;
            const rawH = Math.min(
                PANEL_RESIZE_CONFIG.maxDefaultHeight,
                Math.round(vp.height * PANEL_RESIZE_CONFIG.defaultHeightViewportRatio)
            );
            return {
                width: clamp(rawW, minWidth, maxWidth),
                height: clamp(rawH, minHeight, maxHeight)
            };
        }

        function defaultReadStorage(key) {
            const v = readGmOrLs(key, null);
            return (v === undefined || v === null || v === "") ? null : v;
        }

        function translateLabel(key, fallback, tFn) {
            if (typeof tFn === "function") {
                try {
                    const val = tFn(key);
                    if (val && val !== key) return val;
                } catch (_) {}
            }
            try {
                const i18n = require("i18n/index.js");
                if (typeof i18n?.t === "function") {
                    const val = i18n.t(key);
                    if (val && val !== key) return val;
                }
            } catch (_) {}
            return fallback;
        }

        function getActivePanelProfile(panel, layoutVal, puzzleCheckFn) {
            if (panel?.dataset?.design === "new") return "new";
            if (panel?.dataset?.mode === "puzzle") return "puzzle";
            if (panel?.dataset?.mode === "variant") return "single";
            if (panel?.dataset?.mode !== "game" && typeof puzzleCheckFn === "function" && puzzleCheckFn()) {
                return "puzzle";
            }
            if (layoutVal === "single" || layoutVal === "double" || layoutVal === "tabs") return layoutVal;
            return "double";
        }

        function resolveStoredPanelDimensions(profile, siteKey, viewport, readStorage = defaultReadStorage, limitOpts = {}) {
            const defaults = getDefaultPanelDimensions(profile, viewport);
            const { minWidth, maxWidth, minHeight, maxHeight } = getEffectiveLimits(viewport, limitOpts);
            const storedW = parseStoredDimension(readStorage(`bot_${siteKey}_panelW_${profile}`));
            const storedH = parseStoredDimension(readStorage(`bot_${siteKey}_panelH_${profile}`));
            return {
                width: clamp(storedW !== null ? storedW : defaults.width, minWidth, maxWidth),
                height: clamp(storedH !== null ? storedH : defaults.height, minHeight, maxHeight),
                usedStoredW: storedW !== null,
                usedStoredH: storedH !== null
            };
        }

        function resolveAnchoredRect(width, height, menuPosition, siteKey, viewport, readStorage = defaultReadStorage, limitOpts = {}) {
            const { viewport: vp, margin, maxWidth, maxHeight, minWidth, minHeight } = getEffectiveLimits(viewport, limitOpts);
            const w = clamp(width, minWidth, maxWidth);
            const h = clamp(height, minHeight, maxHeight);
            let left;
            let top;

            if (menuPosition === "custom") {
                const px = parseStoredOffset(readStorage(`bot_${siteKey}_pX`));
                const py = parseStoredOffset(readStorage(`bot_${siteKey}_pY`));
                left = px !== null ? px : (vp.left + vp.width - margin - w);
                top = py !== null ? py : (vp.top + margin);
            } else if (DOCKED_POSITIONS.has(menuPosition)) {
                const offX = parseStoredOffset(readStorage(`bot_${siteKey}_panelOffsetX_${menuPosition}`));
                const offY = parseStoredOffset(readStorage(`bot_${siteKey}_panelOffsetY_${menuPosition}`));
                const defOff = Math.round(margin);
                const effX = offX !== null ? offX : defOff;
                const effY = offY !== null ? offY : defOff;
                left = menuPosition.includes("right") ? ((vp.left + vp.width) - effX - w) : (vp.left + effX);
                top = menuPosition.includes("bottom") ? ((vp.top + vp.height) - effY - h) : (vp.top + effY);
            } else {
                left = (vp.left + vp.width) - margin - w;
                top = vp.top + margin;
            }

            return clampPanelRectToViewport({ left, top, width: w, height: h }, vp, DOCKED_POSITIONS.has(menuPosition) ? menuPosition : "top-left", limitOpts);
        }

        function applyRectToPanel(panel, rect, menuPosition, viewport, useLiveCoords = false, opts = {}) {
            if (!panel || !rect) return;
            const { viewport: vp, minWidth, maxWidth, minHeight, maxHeight } = getEffectiveLimits(viewport, opts?.limitOpts || {});
            const autoHeight = Boolean(opts?.autoHeight);
            const isMobilePortrait = vp.width <= 640 && vp.height > vp.width;
            const effMaxW = Math.max(1, Math.floor(maxWidth));
            const effMinW = Math.min(Math.round(minWidth), effMaxW);
            const effMaxH = Math.max(1, Math.floor(
                (autoHeight && isMobilePortrait)
                    ? Math.min(maxHeight, Math.max(Math.min(minHeight, maxHeight), vp.height * 0.62))
                    : maxHeight
            ));
            const effMinH = Math.min(Math.round(minHeight), effMaxH);
            const w = Math.round(clamp(rect.width, effMinW, effMaxW));
            const h = Math.round(clamp(rect.height, autoHeight ? 0 : effMinH, effMaxH));

            panel.style.width = `${w}px`;
            panel.style.height = autoHeight ? "auto" : `${h}px`;
            panel.style.minWidth = `${effMinW}px`;
            panel.style.maxWidth = `${effMaxW}px`;
            panel.style.minHeight = autoHeight ? "0px" : `${effMinH}px`;
            panel.style.maxHeight = `${effMaxH}px`;
            if (panel.dataset && !opts?.keepHeightMode) {
                panel.dataset.heightMode = autoHeight ? "auto" : "fixed";
            }

            if (useLiveCoords || menuPosition === "custom" || !DOCKED_POSITIONS.has(menuPosition)) {
                panel.style.left = `${Math.round(rect.left)}px`;
                panel.style.top = `${Math.round(rect.top)}px`;
                panel.style.right = "auto";
                panel.style.bottom = "auto";
            } else {
                if (menuPosition.includes("right")) {
                    panel.style.right = `${Math.max(0, Math.round((vp.left + vp.width) - rect.right))}px`;
                    panel.style.left = "auto";
                } else {
                    panel.style.left = `${Math.max(0, Math.round(rect.left - vp.left))}px`;
                    panel.style.right = "auto";
                }
                if (menuPosition.includes("bottom")) {
                    panel.style.bottom = `${Math.max(0, Math.round((vp.top + vp.height) - rect.bottom))}px`;
                    panel.style.top = "auto";
                } else {
                    panel.style.top = `${Math.max(0, Math.round(rect.top - vp.top))}px`;
                    panel.style.bottom = "auto";
                }
            }
            // Never toggle data-narrow mid-drag so rows/layout cannot reflow under the user's cursor.
            if (!opts?.skipNarrowSync) syncPanelNarrowAttr(panel, w);
        }

        function readBorderBoxSize(entry, el) {
            const bb = entry?.borderBoxSize;
            const box = Array.isArray(bb) ? bb[0] : bb;
            const bw = Number(box?.inlineSize);
            const bh = Number(box?.blockSize);
            const w = (Number.isFinite(bw) && bw > 0) ? bw : (el?.offsetWidth || Number(entry?.contentRect?.width) || 0);
            const h = (Number.isFinite(bh) && bh > 0) ? bh : (el?.offsetHeight || Number(entry?.contentRect?.height) || 0);
            return { w, h };
        }

        function syncPanelNarrowAttr(panel, widthOverride = null) {
            if (!panel) return;
            const w = Number.isFinite(widthOverride) ? widthOverride : parseStoredDimension(panel.style?.width);
            if (w !== null) {
                const isNarrow = panel.getAttribute?.("data-narrow") === "true";
                // 4px hysteresis deadband prevents layout ping-pong right at the 480px threshold.
                if (w <= PANEL_RESIZE_CONFIG.narrowLayoutWidth) panel.setAttribute("data-narrow", "true");
                else if (!isNarrow || w >= PANEL_RESIZE_CONFIG.narrowLayoutWidth + 4) panel.removeAttribute("data-narrow");
            }
        }

        function persistPanelRect(rect, profile, menuPosition, siteKey, viewport, writeStorage = defaultGmSave, opts = {}) {
            if (!rect) return;
            const vp = getViewportRect(viewport);
            const w = Math.round(rect.width);
            const h = Math.round(rect.height);
            if (opts.saveW !== false) writeStorage(`bot_${siteKey}_panelW_${profile}`, `${w}px`);
            if (opts.saveH !== false) writeStorage(`bot_${siteKey}_panelH_${profile}`, `${h}px`);

            if (menuPosition === "custom") {
                writeStorage(`bot_${siteKey}_pX`, Math.round(rect.left));
                writeStorage(`bot_${siteKey}_pY`, Math.round(rect.top));
            } else if (DOCKED_POSITIONS.has(menuPosition)) {
                const offX = menuPosition.includes("right")
                    ? Math.max(0, Math.round((vp.left + vp.width) - rect.right))
                    : Math.max(0, Math.round(rect.left - vp.left));
                const offY = menuPosition.includes("bottom")
                    ? Math.max(0, Math.round((vp.top + vp.height) - rect.bottom))
                    : Math.max(0, Math.round(rect.top - vp.top));
                writeStorage(`bot_${siteKey}_panelOffsetX_${menuPosition}`, offX);
                writeStorage(`bot_${siteKey}_panelOffsetY_${menuPosition}`, offY);
            }
        }

        function rectsDiffer(a, b) {
            if (!a || !b) return true;
            return Math.round(a.left) !== Math.round(b.left) ||
                Math.round(a.top) !== Math.round(b.top) ||
                Math.round(a.width) !== Math.round(b.width) ||
                Math.round(a.height) !== Math.round(b.height);
        }

        function updateResizeHandleLabels(panel, tFn = null) {
            if (!panel) return;
            const layer = panel.querySelector?.(".sf-panel-resize-layer");
            if (!layer) return;
            const groupLbl = translateLabel("resizePanelGroup", PANEL_RESIZE_FALLBACK_LABELS.group, tFn);
            layer.setAttribute("aria-label", groupLbl);
            const handles = layer.querySelectorAll?.(".sf-panel-resize-handle") || [];
            for (const handle of handles) {
                const dir = handle.dataset?.resize;
                if (!dir || !PANEL_RESIZE_FALLBACK_LABELS[dir]) continue;
                const lbl = translateLabel(`resizeHandle_${dir}`, PANEL_RESIZE_FALLBACK_LABELS[dir], tFn);
                handle.setAttribute("aria-label", lbl);
                handle.title = lbl;
            }
        }

        function initPanelResizer(panel, options = {}) {
            if (!panel) return null;
            const st = options.state || defaultState;
            const cfgSettings = options.settings || defaultSettings;
            const win = options.window || (typeof window !== "undefined" ? window : null);
            const doc = options.document || (typeof document !== "undefined" ? document : null);
            const readStorage = options.readStorage || defaultReadStorage;
            const writeStorage = options.writeStorage || defaultGmSave;
            const getSiteKeyFn = options.getSiteKey || defaultGetSiteKey;
            const isPuzzlePageFn = options.isPuzzlePage || defaultIsPuzzlePage;
            const getMenuPositionFn = options.getMenuPosition || (() => cfgSettings.menuPosition || "top-right");
            const getLayoutFn = options.getPanelLayout || (() => cfgSettings.panelLayout || "double");
            const getViewportFn = options.getViewport || (() => getViewportRect(null, win));
            const tFn = options.t || null;
            const rafFn = options.requestAnimationFrame || ((cb) => (typeof requestAnimationFrame === "function" ? requestAnimationFrame(cb) : setTimeout(() => cb(Date.now()), 16)));
            const cafFn = options.cancelAnimationFrame || ((id) => (typeof cancelAnimationFrame === "function" ? cancelAnimationFrame(id) : clearTimeout(id)));

            if (typeof st._destroyPanelResizer === "function") {
                st._destroyPanelResizer();
            }

            const oldLayer = panel.querySelector?.(".sf-panel-resize-layer");
            if (oldLayer && typeof oldLayer.remove === "function") oldLayer.remove();

            const layer = doc.createElement("div");
            layer.className = "sf-panel-resize-layer";
            layer.setAttribute("role", "group");
            layer.setAttribute("aria-label", translateLabel("resizePanelGroup", PANEL_RESIZE_FALLBACK_LABELS.group, tFn));

            const handleEntries = [];
            let activeResize = null;
            let rafId = 0;
            let destroyed = false;
            let narrowObserver = null;

            const getProfile = () => getActivePanelProfile(panel, getLayoutFn(), isPuzzlePageFn);

            const resolveLimitOpts = (vp = null, profile = null) => getProfileLimitOpts(vp || getViewportFn(), profile || getProfile());

            // Keep a session-local copy of each expanded layout's last visible size
            // and last committed drag size so async ResizeObserver echoes or slow GM
            // storage reads never flick the panel back to an old size.
            const expandedDimensionsByProfile = new Map();
            const committedDimensionsByProfile = new Map();
            let lastResizeCommitAt = 0;
            let lastPointerMoveAt = 0;
            let wasClampedByViewport = false;

            const captureExpandedDimensions = () => {
                if (destroyed || panel.classList?.contains("minified")) return null;

                // Settle a resize before taking the snapshot so no queued pointer frame
                // can race with the transition into the compact state.
                if (activeResize) finishResize(false);
                clearTransientAnim(panel);

                const vp = getViewportFn();
                const rawRect = normalizeStartRect(panel.getBoundingClientRect());
                if (!rawRect) return null;

                const menuPosition = getMenuPositionFn();
                const profile = getProfile();
                const rect = clampPanelRectToViewport(
                    rawRect,
                    vp,
                    DOCKED_POSITIONS.has(menuPosition) ? menuPosition : "top-left",
                    resolveLimitOpts(vp, profile)
                );
                const snapshot = Object.freeze({
                    width: Math.round(rect.width),
                    height: Math.round(rect.height)
                });
                expandedDimensionsByProfile.set(profile, snapshot);
                return snapshot;
            };

            const scheduleFrame = () => {
                if (rafId || !activeResize) return;
                rafId = rafFn(() => {
                    rafId = 0;
                    if (!activeResize || destroyed) return;
                    const vp = getViewportFn();
                    const limitOpts = activeResize.limitOpts || resolveLimitOpts(vp, activeResize.profile);
                    const next = computePanelResizeRect(
                        activeResize.startRect,
                        activeResize.startPoint,
                        activeResize.latestPoint,
                        activeResize.direction,
                        vp,
                        limitOpts
                    );
                    if (next) {
                        activeResize.lastRect = next;
                        const keepAutoH = !activeResize.changedH && activeResize.wasAutoHeight;
                        applyRectToPanel(panel, next, activeResize.menuPosition, vp, true, { autoHeight: keepAutoH, keepHeightMode: true, skipNarrowSync: true, limitOpts });
                    }
                });
            };

            const detachTransientListeners = () => {
                if (win) {
                    win.removeEventListener("pointermove", onPointerMove, true);
                    win.removeEventListener("pointerup", onPointerUp, true);
                    win.removeEventListener("pointercancel", onPointerCancel, true);
                    win.removeEventListener("mousemove", onMouseMoveFallback, true);
                    win.removeEventListener("mouseup", onMouseUpFallback, true);
                    win.removeEventListener("blur", onWindowBlur, true);
                    win.removeEventListener("pagehide", onPageHide, true);
                }
                if (activeResize?.handle) {
                    activeResize.handle.removeEventListener("lostpointercapture", onLostCapture);
                }
                st._activePanelResizeMove = null;
                st._activePanelResizeEnd = null;
                st._activePanelResizeCancel = null;
            };

            const finishResize = (commit, finalPoint = null) => {
                if (!activeResize) return;
                const ctx = activeResize;
                if (rafId) {
                    cafFn(rafId);
                    rafId = 0;
                }
                if (finalPoint && Number.isFinite(finalPoint.x) && Number.isFinite(finalPoint.y)) {
                    ctx.latestPoint = { x: finalPoint.x, y: finalPoint.y };
                }
                const vp = getViewportFn();
                const shouldCommit = Boolean(commit && ctx.hasMoved);
                let finalRect = shouldCommit ? (ctx.lastRect || ctx.startRect) : ctx.startRect;
                const limitOpts = ctx.limitOpts || resolveLimitOpts(vp, ctx.profile);
                if (shouldCommit) {
                    const computed = computePanelResizeRect(ctx.startRect, ctx.startPoint, ctx.latestPoint, ctx.direction, vp, limitOpts);
                    if (computed) finalRect = computed;
                } else {
                    finalRect = clampPanelRectToViewport(finalRect, vp, "top-left", limitOpts);
                }

                detachTransientListeners();
                if (ctx.captured && typeof ctx.handle.releasePointerCapture === "function") {
                    try { ctx.handle.releasePointerCapture(ctx.pointerId); } catch (_) {}
                }
                activeResize = null;
                lastPointerMoveAt = 0;
                st._panelResizeActive = false;
                lastResizeCommitAt = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
                st._lastPanelResizeEndAt = lastResizeCommitAt;
                panel.classList?.remove("sf-resizing");

                const keepAutoH = ctx.wasAutoHeight && !(shouldCommit && ctx.changedH);
                if (ctx.hasMoved || !commit) {
                    // Stay in live left/top px coordinates on release so right/bottom re-anchoring can never shift a pixel.
                    applyRectToPanel(panel, finalRect, ctx.menuPosition, vp, true, { autoHeight: keepAutoH, limitOpts });
                    if (shouldCommit) wasClampedByViewport = false;
                    st._lastPanelObsW = Math.round(finalRect.width);
                    st._lastPanelObsH = Math.round(finalRect.height);
                }
                if (shouldCommit && rectsDiffer(ctx.startRect, finalRect)) {
                    committedDimensionsByProfile.set(ctx.profile, {
                        width: Math.round(finalRect.width),
                        height: Math.round(finalRect.height),
                        usedStoredW: true,
                        usedStoredH: !keepAutoH
                    });
                    persistPanelRect(finalRect, ctx.profile, ctx.menuPosition, getSiteKeyFn(), vp, writeStorage, {
                        saveW: true,
                        saveH: !keepAutoH
                    });
                }
            };

            const onPointerMove = (event) => {
                if (!activeResize || destroyed || isSyntheticResizeEvent(event)) return;
                if (event.pointerId !== undefined && event.pointerId !== activeResize.pointerId) return;
                const x = Number(event.clientX);
                const y = Number(event.clientY);
                if (!Number.isFinite(x) || !Number.isFinite(y)) return;
                if (event.pointerType === "mouse" && event.buttons === 0) {
                    finishResize(true);
                    return;
                }
                lastPointerMoveAt = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
                if (Math.abs(x - activeResize.startPoint.x) >= 1 || Math.abs(y - activeResize.startPoint.y) >= 1) {
                    activeResize.hasMoved = true;
                }
                activeResize.latestPoint = { x, y };
                scheduleFrame();
            };
            onPointerMove._sfOwn = true;

            const onMouseMoveFallback = (event) => {
                if (!activeResize || destroyed || isSyntheticResizeEvent(event)) return;
                const nowTs = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
                if (lastPointerMoveAt && (nowTs - lastPointerMoveAt) < 28) return;
                const x = Number(event.clientX);
                const y = Number(event.clientY);
                if (!Number.isFinite(x) || !Number.isFinite(y)) return;
                if (event.buttons === 0) {
                    finishResize(true);
                    return;
                }
                if (Math.abs(x - activeResize.startPoint.x) >= 1 || Math.abs(y - activeResize.startPoint.y) >= 1) {
                    activeResize.hasMoved = true;
                }
                activeResize.latestPoint = { x, y };
                scheduleFrame();
            };
            onMouseMoveFallback._sfOwn = true;

            const onPointerUp = (event) => {
                if (!activeResize || destroyed || isSyntheticResizeEvent(event)) return;
                if (event.button !== undefined && event.button !== 0) return;
                if (event.pointerId !== undefined && event.pointerId !== activeResize.pointerId) return;
                const pt = (Number.isFinite(Number(event.clientX)) && Number.isFinite(Number(event.clientY)))
                    ? { x: Number(event.clientX), y: Number(event.clientY) }
                    : activeResize.latestPoint;
                finishResize(true, pt);
            };
            onPointerUp._sfOwn = true;

            const onMouseUpFallback = (event) => {
                if (!activeResize || destroyed || isSyntheticResizeEvent(event)) return;
                if (event.button !== undefined && event.button !== 0) return;
                const pt = (Number.isFinite(Number(event.clientX)) && Number.isFinite(Number(event.clientY)))
                    ? { x: Number(event.clientX), y: Number(event.clientY) }
                    : activeResize.latestPoint;
                finishResize(true, pt);
            };
            onMouseUpFallback._sfOwn = true;

            const onPointerCancel = (event) => {
                if (!activeResize || destroyed || isSyntheticResizeEvent(event)) return;
                if (event?.pointerId !== undefined && event.pointerId !== activeResize.pointerId) return;
                finishResize(false);
            };
            onPointerCancel._sfOwn = true;

            const onLostCapture = (event) => {
                if (!activeResize || destroyed || isSyntheticResizeEvent(event)) return;
                if (event?.pointerId !== undefined && event.pointerId !== activeResize.pointerId) return;
                // Keep the active drag alive via window-level capture listeners so transient
                // capture loss around pointerup or shadow boundaries never snaps the panel back.
                activeResize.captured = false;
            };
            onLostCapture._sfOwn = true;

            const onWindowBlur = () => {
                // Commit progress on focus loss (e.g., ads/iframes stealing focus) instead of snapping back.
                if (activeResize) finishResize(true);
            };
            onWindowBlur._sfOwn = true;

            const onPageHide = () => {
                if (activeResize) finishResize(false);
            };
            onPageHide._sfOwn = true;

            const onPointerDown = (event, direction, handle) => {
                if (destroyed || isSyntheticResizeEvent(event)) return;
                if (event.isPrimary === false) return;
                if (event.pointerType === "mouse" && event.button !== 0) return;
                if (activeResize || st._panelResizeActive) return;
                if (panel.classList?.contains("minified")) return;
                try {
                    const { SimCursor } = require("visuals/sim-cursor.js");
                    SimCursor.cancelIdle?.();
                    SimCursor.cancelCoast?.();
                    if (SimCursor._activeMark) SimCursor.abortMarkings?.();
                } catch (_) {}

                if (typeof event.preventDefault === "function") event.preventDefault();
                if (typeof event.stopPropagation === "function") event.stopPropagation();

                clearTransientAnim(panel);
                const rawRect = panel.getBoundingClientRect();
                const startRect = normalizeStartRect(rawRect);
                if (!startRect) return;

                const sx = Number(event.clientX);
                const sy = Number(event.clientY);
                if (!Number.isFinite(sx) || !Number.isFinite(sy)) return;

                const pointerId = event.pointerId !== undefined ? event.pointerId : 1;
                let captured = false;
                if (typeof handle.setPointerCapture === "function") {
                    try {
                        handle.setPointerCapture(pointerId);
                        captured = true;
                    } catch (_) {
                        captured = false;
                    }
                }

                const initProfile = getProfile();
                const initVp = getViewportFn();
                const initLimitOpts = resolveLimitOpts(initVp, initProfile);
                const initDims = resolveStoredPanelDimensions(initProfile, getSiteKeyFn(), initVp, readStorage, initLimitOpts);
                const wasAutoHeight = !initDims.usedStoredH && panel.dataset?.heightMode !== "fixed";
                // Pin live left/top coordinates immediately so docked right/bottom CSS can never shift on drag start.
                panel.style.left = `${Math.round(startRect.left)}px`;
                panel.style.top = `${Math.round(startRect.top)}px`;
                panel.style.right = "auto";
                panel.style.bottom = "auto";
                wasClampedByViewport = false;
                st._panelResizeActive = true;
                panel.classList?.add("sf-resizing");
                activeResize = {
                    pointerId,
                    handle,
                    direction,
                    captured,
                    hasMoved: false,
                    changedH: direction.includes("n") || direction.includes("s"),
                    wasAutoHeight,
                    profile: initProfile,
                    limitOpts: initLimitOpts,
                    menuPosition: getMenuPositionFn(),
                    startRect,
                    lastRect: startRect,
                    startPoint: { x: sx, y: sy },
                    latestPoint: { x: sx, y: sy }
                };

                lastPointerMoveAt = 0;
                handle.addEventListener("lostpointercapture", onLostCapture);
                if (win) {
                    win.addEventListener("pointermove", onPointerMove, true);
                    win.addEventListener("pointerup", onPointerUp, true);
                    win.addEventListener("pointercancel", onPointerCancel, true);
                    win.addEventListener("mousemove", onMouseMoveFallback, true);
                    win.addEventListener("mouseup", onMouseUpFallback, true);
                    win.addEventListener("blur", onWindowBlur, true);
                    win.addEventListener("pagehide", onPageHide, true);
                }
                st._activePanelResizeMove = (ev) => (ev?.type === "mousemove" ? onMouseMoveFallback(ev) : onPointerMove(ev));
                st._activePanelResizeEnd = (ev) => (ev?.type === "mouseup" ? onMouseUpFallback(ev) : onPointerUp(ev));
                st._activePanelResizeCancel = onPointerCancel;
            };

            const onKeyDown = (event, direction) => {
                if (destroyed || panel.classList?.contains("minified")) return;
                const vp = getViewportFn();
                const curRect = normalizeStartRect(panel.getBoundingClientRect());
                if (!curRect) return;
                const profile = getProfile();
                const limitOpts = resolveLimitOpts(vp, profile);
                const nextRect = computeKeyboardResizeRect(curRect, direction, event.key, Boolean(event.shiftKey), vp, limitOpts);
                if (!nextRect) return;

                if (typeof event.preventDefault === "function") event.preventDefault();
                if (typeof event.stopPropagation === "function") event.stopPropagation();

                const menuPos = getMenuPositionFn();
                const dims = committedDimensionsByProfile.get(profile) || resolveStoredPanelDimensions(profile, getSiteKeyFn(), vp, readStorage, limitOpts);
                const changedH = direction.includes("n") || direction.includes("s");
                const keepAutoH = !changedH && !dims.usedStoredH && panel.dataset?.heightMode !== "fixed";
                lastResizeCommitAt = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
                st._lastPanelResizeEndAt = lastResizeCommitAt;
                committedDimensionsByProfile.set(profile, {
                    width: Math.round(nextRect.width),
                    height: Math.round(nextRect.height),
                    usedStoredW: true,
                    usedStoredH: !keepAutoH
                });
                wasClampedByViewport = false;
                applyRectToPanel(panel, nextRect, menuPos, vp, true, { autoHeight: keepAutoH, limitOpts });
                st._lastPanelObsW = Math.round(nextRect.width);
                st._lastPanelObsH = Math.round(nextRect.height);
                persistPanelRect(nextRect, profile, menuPos, getSiteKeyFn(), vp, writeStorage, {
                    saveW: true,
                    saveH: !keepAutoH
                });
            };

            for (const direction of PANEL_RESIZE_DIRECTIONS) {
                // Use div separators (not <button>) so button:active transforms/transitions never shrink handles mid-drag.
                const handle = doc.createElement("div");
                handle.setAttribute("role", "separator");
                handle.tabIndex = 0;
                handle.className = "sf-panel-resize-handle";
                handle.dataset.resize = direction;
                const lbl = translateLabel(`resizeHandle_${direction}`, PANEL_RESIZE_FALLBACK_LABELS[direction], tFn);
                handle.setAttribute("aria-label", lbl);
                handle.title = lbl;
                const pdHandler = (ev) => onPointerDown(ev, direction, handle);
                const kdHandler = (ev) => onKeyDown(ev, direction);
                pdHandler._sfOwn = true;
                kdHandler._sfOwn = true;
                handle.addEventListener("pointerdown", pdHandler);
                handle.addEventListener("keydown", kdHandler);
                handleEntries.push({ handle, pdHandler, kdHandler });
                layer.appendChild(handle);
            }

            panel.appendChild(layer);

            const restoreDimensions = () => {
                if (destroyed || panel.classList?.contains("minified")) return null;
                const vp = getViewportFn();
                const profile = getProfile();
                const limitOpts = resolveLimitOpts(vp, profile);
                const menuPos = getMenuPositionFn();
                const siteKey = getSiteKeyFn();
                const expandedSnapshot = expandedDimensionsByProfile.get(profile);
                const dims = expandedSnapshot || committedDimensionsByProfile.get(profile) || resolveStoredPanelDimensions(profile, siteKey, vp, readStorage, limitOpts);
                const autoHeight = expandedSnapshot ? false : !dims.usedStoredH;
                const raw = hasTransientAnim(panel) ? null : normalizeStartRect(panel.getBoundingClientRect());
                const effectiveH = autoHeight
                    ? (panel.offsetHeight > 0 ? panel.offsetHeight : (raw?.height || dims.height))
                    : dims.height;
                const rect = resolveAnchoredRect(dims.width, effectiveH, menuPos, siteKey, vp, readStorage, limitOpts);
                applyRectToPanel(panel, rect, menuPos, vp, false, { autoHeight, limitOpts });
                wasClampedByViewport = false;
                st._lastPanelObsW = Math.round(rect.width);
                st._lastPanelObsH = Math.round(rect.height);
                if (expandedSnapshot) expandedDimensionsByProfile.delete(profile);
                return rect;
            };

            const clampToViewport = () => {
                if (destroyed || st._panelResizeActive || st._uiDragging || panel.classList?.contains("minified") || hasTransientAnim(panel)) return null;
                const nowTs = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
                if (lastResizeCommitAt && (nowTs - lastResizeCommitAt) < 400) return null;
                const vp = getViewportFn();
                const raw = normalizeStartRect(panel.getBoundingClientRect());
                const profile = getProfile();
                const limitOpts = resolveLimitOpts(vp, profile);
                const limits = getEffectiveLimits(vp, limitOpts);
                const margin = limits.margin;
                const overflows = !raw || (
                    raw.left < vp.left + margin - 2 ||
                    raw.top < vp.top + margin - 2 ||
                    raw.right > vp.left + vp.width - margin + 2 ||
                    raw.bottom > vp.top + vp.height - margin + 2
                );
                // Never move or resize a panel that already fits inside the viewport, unless restoring after a real shrink.
                if (!overflows && !wasClampedByViewport) return raw;
                const menuPos = getMenuPositionFn();
                const siteKey = getSiteKeyFn();
                const dims = committedDimensionsByProfile.get(profile) || resolveStoredPanelDimensions(profile, siteKey, vp, readStorage, limitOpts);
                const autoHeight = !dims.usedStoredH && panel.dataset?.heightMode !== "fixed";
                const targetRect = (raw && !wasClampedByViewport)
                    ? raw
                    : {
                        left: raw ? raw.left : vp.left + margin,
                        top: raw ? raw.top : vp.top + margin,
                        width: dims.width,
                        height: dims.usedStoredH ? dims.height : (panel.offsetHeight > 0 ? panel.offsetHeight : (raw?.height || dims.height))
                    };
                const clamped = clampPanelRectToViewport(targetRect, vp, "top-left", limitOpts);
                wasClampedByViewport = Math.round(dims.width) > Math.round(clamped.width) || (vp.width <= 640 && vp.height > vp.width && autoHeight);
                // Always stay in live left/top coordinates so viewport checks never teleport the panel to a docked edge.
                applyRectToPanel(panel, clamped, menuPos, vp, true, { autoHeight, limitOpts });
                st._lastPanelObsW = Math.round(clamped.width);
                st._lastPanelObsH = Math.round(clamped.height);
                return clamped;
            };

            if (typeof ResizeObserver === "function") {
                narrowObserver = new ResizeObserver((entries) => {
                    if (destroyed || activeResize || st._panelResizeActive || panel.classList?.contains("minified")) return;
                    const { w } = readBorderBoxSize(entries?.[0], panel);
                    if (Number.isFinite(w) && w > 0) syncPanelNarrowAttr(panel, w);
                });
                try { narrowObserver.observe(panel); } catch (_) {}
            }

            const updateLabels = () => updateResizeHandleLabels(panel, tFn);

            const destroy = () => {
                if (destroyed) return;
                destroyed = true;
                if (activeResize) finishResize(false);
                if (rafId) {
                    cafFn(rafId);
                    rafId = 0;
                }
                detachTransientListeners();
                st._panelResizeActive = false;
                panel.classList?.remove("sf-resizing");
                if (narrowObserver) {
                    try { narrowObserver.disconnect(); } catch (_) {}
                    narrowObserver = null;
                }
                for (const entry of handleEntries) {
                    entry.handle.removeEventListener("pointerdown", entry.pdHandler);
                    entry.handle.removeEventListener("keydown", entry.kdHandler);
                    entry.handle.removeEventListener("lostpointercapture", onLostCapture);
                }
                handleEntries.length = 0;
                if (typeof layer.remove === "function") layer.remove();
                if (st._destroyPanelResizer === destroy) st._destroyPanelResizer = null;
                if (st._capturePanelDimensionsForCollapse === captureExpandedDimensions) st._capturePanelDimensionsForCollapse = null;
                if (st._restorePanelDimensions === restoreDimensions) st._restorePanelDimensions = null;
                if (st._clampPanelToViewport === clampToViewport) st._clampPanelToViewport = null;
                if (st._updateResizeHandleLabels === updateLabels) st._updateResizeHandleLabels = null;
            };

            st._destroyPanelResizer = destroy;
            st._capturePanelDimensionsForCollapse = captureExpandedDimensions;
            st._restorePanelDimensions = restoreDimensions;
            st._clampPanelToViewport = clampToViewport;
            st._updateResizeHandleLabels = updateLabels;

            if (!panel.classList?.contains("minified")) {
                restoreDimensions();
            }

            return {
                layer,
                handles: handleEntries.map((e) => e.handle),
                destroy,
                captureExpandedDimensions,
                restoreDimensions,
                clampToViewport,
                updateLabels,
                getActiveProfile: getProfile
            };
        }

        Object.assign(exports, {
            PANEL_RESIZE_CONFIG,
            PANEL_RESIZE_DIRECTIONS,
            PANEL_RESIZE_FALLBACK_LABELS,
            DEFAULT_WIDTH_BY_PROFILE,
            DOCKED_POSITIONS,
            TRANSIENT_ANIM_CLASSES,
            hasTransientAnim,
            clearTransientAnim,
            clamp,
            getViewportRect,
            getEffectiveLimits,
            getProfileLimitOpts,
            normalizeStartRect,
            computePanelResizeRect,
            computeKeyboardResizeRect,
            clampPanelRectToViewport,
            parseStoredDimension,
            parseStoredOffset,
            getDefaultPanelDimensions,
            getActivePanelProfile,
            resolveStoredPanelDimensions,
            resolveAnchoredRect,
            applyRectToPanel,
            syncPanelNarrowAttr,
            persistPanelRect,
            updateResizeHandleLabels,
            initPanelResizer
        });
    });

    // --- module: ui/bind-helpers.js ---
    __BC.define("ui/bind-helpers.js", function (module, exports, require) {
        const { getEngineById } = require("engines/registry.js");
        const { state, settings } = require("core/state.js");
        const { isSilentOn, isEvalBarOn, isPvArrowsOn } = require("core/config.js");
        const { saveSetting } = require("core/storage.js");
        const { isOverlayHidden } = require("features/cosmetics-streamer.js");
        const { OpeningBook } = require("chess/openings-book.js");
        const { isMaiaLocalActive, GradeVisual } = require("visuals/grade-promo-visuals.js");
        const { PV, MultiBest } = require("visuals/pv-multibest.js");
        const { EvalBar } = require("visuals/eval-bar.js");
        const { sendEngineInitCommands } = require("engines/engine-core.js");
        const { destroyGraderEngine, initGraderEngine, enqueueGraderFen } = require("engines/grader.js");
        const { triggerAutoMove } = require("analysis/dispatch.js");
        const { cancelOppTurnPrecompute } = require("automation/precompute.js");
        const { toggleAutoQueue } = require("automation/auto-queue.js");
        const { updateLocalSettingsUI } = require("ui/theme.js");
        const { updateUI } = require("ui/update-ui.js");
        const { checkPerfPresetDeviation } = require("ui/bind-local-modal.js");

        const getEvtXY = (ev) => {
            if (ev?.touches?.length) return { x: ev.touches[0].clientX, y: ev.touches[0].clientY };
            if (ev?.changedTouches?.length) return { x: ev.changedTouches[0].clientX, y: ev.changedTouches[0].clientY };
            return { x: ev?.clientX || 0, y: ev?.clientY || 0 };
        };
        const bindUnifiedDrag = (el, onStart, onDrag, onEnd) => {
            if (!el) return;
            const startHandler = (e) => {
                if (!e.isTrusted || e._sfSim) return;
                if (e.type === "mousedown" && e.button !== 0) return;
                if (e.type === "touchstart" && e.touches?.length > 1) return;
                const pt = getEvtXY(e);
                if (onStart(e, pt) === false) return;
                if (e.cancelable) e.preventDefault();
                state._uiDragging = true;
                const isTouch = e.type === "touchstart";
                const mvEv = isTouch ? "touchmove" : "mousemove";
                const upEv = isTouch ? "touchend" : "mouseup";
                const cnEv = isTouch ? "touchcancel" : null;
                const moveFn = (mv) => {
                    if (!mv.isTrusted || mv._sfSim) return;
                    if (!isTouch && mv.buttons === 0) { endFn(mv); return; }
                    if (isTouch && mv.cancelable) mv.preventDefault();
                    onDrag(mv, getEvtXY(mv));
                };
                const endFn = (up) => {
                    if (up && (!up.isTrusted || up._sfSim) && up.type !== "blur") return;
                    window.removeEventListener(mvEv, moveFn, true);
                    window.removeEventListener(upEv, endFn, true);
                    window.removeEventListener("blur", endFn, true);
                    if (cnEv) window.removeEventListener(cnEv, endFn, true);
                    state._uiDragging = false;
                    state._activeDragMove = null;
                    state._activeDragEnd = null;
                    if (onEnd) onEnd(up, getEvtXY(up));
                };
                startHandler._sfOwn = true;
                moveFn._sfOwn = true;
                endFn._sfOwn = true;
                state._activeDragMove = moveFn;
                state._activeDragEnd = endFn;
                window.addEventListener(mvEv, moveFn, { passive: false, capture: true });
                window.addEventListener(upEv, endFn, true);
                window.addEventListener("blur", endFn, true);
                if (cnEv) window.addEventListener(cnEv, endFn, true);
            };
            startHandler._sfOwn = true;
            el.addEventListener("mousedown", startHandler);
            el.addEventListener("touchstart", startHandler, { passive: false });
        };

        function bindSettingControl(el, key, type = "val") {
            if (!el) return;
            el.addEventListener(type === "chk" ? "change" : "input", (e) => {
                let val = type === "chk" ? e.target.checked : type === "num" ? parseFloat(e.target.value) : e.target.value;
                if (type === "num") {
                    if (Number.isNaN(val)) return;
                    if (key === "depth") {
                        val = Math.min(25, Math.max(1, Math.round(val)));
                    } else if (key === "minDelay" || key === "maxDelay") {
                        val = Math.min(180, Math.max(0, val));
                        if (String(e.target.value) !== "" && parseFloat(e.target.value) !== val) e.target.value = val;
                    } else if (key === "autoQueueDelay") {
                        val = Math.min(60, Math.max(1, Math.round(val)));
                        if (String(e.target.value) !== "" && parseInt(e.target.value, 10) !== val) e.target.value = val;
                    }
                }
                saveSetting(key, val);
                if (key === "autoMove" && val === true) triggerAutoMove();
                if (key === "autoQueue") toggleAutoQueue();
                if (key === "scrambleMode" && !val) cancelOppTurnPrecompute();
                if (key === "showEvalBar" || key === "varShowEvalBar") {
                    if (isEvalBarOn()) EvalBar.create();
                    else EvalBar.destroy();
                }
                if (key === "showPVArrows" || key === "varShowPVArrows") {
                    if (isPvArrowsOn() && !isSilentOn() && !isOverlayHidden("arrows")) PV.update(state.currentPV);
                    else PV.clear();
                }
                if (key === "showMultiBest") {
                    if (state.ui.rowMultiBestCount) state.ui.rowMultiBestCount.style.display = val ? "flex" : "none";
                    if (state.ui.rowMultiBestMode) state.ui.rowMultiBestMode.style.display = val ? "flex" : "none";
                    if (val && !isSilentOn() && !isOverlayHidden("arrows")) {
                        if (isMaiaLocalActive()) initGraderEngine();
                        if (state.lastCandidates?.length) MultiBest.update(state.lastCandidates, state.lastSentFEN);
                    } else {
                        MultiBest.clear();
                        if (!settings.moveGrading) destroyGraderEngine();
                    }
                }
                if (key === "humanMode") {
                    if (!val && !settings.autoSkill && state._humanForcedFullStrength && settings.engineMode === "local" && state.localEngine && state.engineStatus === "ready" && getEngineById(settings.localModelId).format !== "onnx") {
                        state._humanForcedFullStrength = false;
                        sendEngineInitCommands(settings.localModelId);
                    }
                    if (typeof state._renderAutoSkillSlider === "function") state._renderAutoSkillSlider(true);
                    updateLocalSettingsUI();
                }
                if (key === "moveGrading") {
                    if (val) {
                        initGraderEngine();
                        OpeningBook.ensureLoaded();
                        if (state.lastSeenFEN) enqueueGraderFen(state.lastSeenFEN, true);
                        if (settings.showMultiBest && state.lastCandidates?.length && state.lastSentFEN === state.lastSeenFEN) {
                            MultiBest.queueCandidates(state.lastCandidates, state.lastSentFEN);
                        }
                    } else {
                        state._blunderGuardPausedFen = "";
                        GradeVisual.clear();
                        state.lastGrade = null;
                        state.lastUserGrade = null;
                        state.lastOppGrade = null;
                        state.pendingGrades = [];
                        state.graderQueue = [];
                        state.graderCandQueue = [];
                        if (!settings.autoSkill && !(settings.showMultiBest && isMaiaLocalActive())) destroyGraderEngine();
                    }
                    MultiBest._resolvedCache = null;
                    if (settings.blunderGuard && typeof state._refreshBlunderGuardVisuals === "function") {
                        state._refreshBlunderGuardVisuals();
                    } else if (settings.showMultiBest && state.lastCandidates?.length && state.lastSentFEN === state.lastSeenFEN) {
                        MultiBest.draw();
                    }
                }

                if (["depth", "autoTimeMgmt", "moveGrading", "showMultiBest", "showPVArrows", "autoPremove"].includes(key)) {
                    checkPerfPresetDeviation(key);
                }
                updateUI();
            });
        };

        Object.assign(exports, { getEvtXY, bindUnifiedDrag, bindSettingControl });
    });

    // --- module: ui/bind-local-modal.js ---
    __BC.define("ui/bind-local-modal.js", function (module, exports, require) {
        const { getEngineById } = require("engines/registry.js");
        const { state, settings } = require("core/state.js");
        const { saveSetting, saveModelSetting, loadModelSettings } = require("core/storage.js");
        const { ChessMini } = require("chess/chess-mini.js");
        const { SimCursor } = require("visuals/sim-cursor.js");
        const { GradeVisual } = require("visuals/grade-promo-visuals.js");
        const { DefenseVisual } = require("visuals/tactical-overlays.js");
        const { PV, MultiBest } = require("visuals/pv-multibest.js");
        const { setEngineStatus } = require("engines/engine-core.js");
        const { openCache, readCache, writeCache, invalidateStorageCache, cancelActiveLocalDownloads } = require("engines/cache-download.js");
        const { destroyGraderEngine, isLichessLobby } = require("engines/grader.js");
        const { loadLocalEngine, cancelLocalDownload, reinstallEngine, uninstallEngine } = require("engines/loader.js");
        const { cancelHoverMove } = require("automation/hover-premove.js");
        const { cancelOppTurnPrecompute } = require("automation/precompute.js");
        const { openModalOv, closeModalOv, syncLocalSettingsInputs, updateLocalSettingsUI } = require("ui/theme.js");
        const { syncAllUI, updateUI } = require("ui/update-ui.js");

        function checkPerfPresetDeviation(changedKey) {
            const cur = settings.localPerfPreset || "standard";
            if (cur === "custom") return;
            const m = getEngineById(settings.localModelId || "sf19_lite");
            const defHash = m.defaults?.hashMB ?? 64;
            let deviated = false;
            if (cur === "low") {
                deviated = Boolean(
                    (m.hasHash && settings.localHashMB !== 16) ||
                    settings.moveGrading ||
                    (changedKey === "gradeDepth" && settings.gradeDepth !== 12) ||
                    settings.showMultiBest ||
                    settings.showPVArrows ||
                    settings.pieceDefenseDisplay !== "off" ||
                    settings.autoPremove ||
                    settings.simThinkMarkings ||
                    settings.simCuriosity
                );
            } else if (cur === "standard") {
                deviated = Boolean(
                    (m.hasHash && settings.localHashMB !== defHash) ||
                    settings.moveGrading ||
                    settings.gradeDepth !== 15 ||
                    settings.gradeOrder !== "silent" ||
                    settings.showMultiBest ||
                    settings.showPVArrows ||
                    settings.pieceDefenseDisplay !== "off"
                );
            } else if (cur === "high") {
                if (changedKey === "localHashMB" && m.hasHash && settings.localHashMB !== Math.max(64, defHash)) deviated = true;
                if (changedKey === "gradeDepth" && settings.gradeDepth < 15) deviated = true;
            }
            if (deviated) {
                saveSetting("localPerfPreset", "custom");
                updateLocalSettingsUI();
                updateUI();
            }
        };

        function bindLocalModal(shadow) {
            state.ui.localBtn.onclick = () => {
                const activeSelId = shadow.getElementById("localModelSel")?.value || state._loadedModelId || settings.localModelId;
                loadModelSettings(activeSelId);
                syncLocalSettingsInputs();
                openModalOv(state.ui.localModalOv);
                updateLocalSettingsUI();
            };
            state.ui.localModalClose.onclick = () => closeModalOv(state.ui.localModalOv);
            if (state.ui.modalOv) {
                state.ui.modalOv.onclick = (e) => { if (e.target === state.ui.modalOv) closeModalOv(state.ui.modalOv); };
            }
            if (state.ui.localModalOv) {
                state.ui.localModalOv.onclick = (e) => { if (e.target === state.ui.localModalOv) closeModalOv(state.ui.localModalOv); };
            }

            shadow.getElementById("btnLocalInstall").onclick = () => {
                if (state.engineStatus === "loading" || state.engineLoadingInProgress) {
                    cancelLocalDownload();
                    return;
                }
                const force = !isLichessLobby() || Boolean(state._lobbyStandby);
                loadLocalEngine(force);
                updateLocalSettingsUI();
            };
            shadow.getElementById("btnLocalReinstall").onclick = () => reinstallEngine();
            shadow.getElementById("btnLocalUninstall").onclick = () => { if (confirm("Uninstall local engine and clear cache?")) uninstallEngine(); };
            const inpSrvUrl = shadow.getElementById("inpLocalServerUrl");
            const chkSrvDir = shadow.getElementById("chkLocalServerDirect");
            if (inpSrvUrl) {
                inpSrvUrl.oninput = (e) => {
                    saveSetting("localServerUrl", String(e.target.value || "").trim().replace(/\/+$/, ""));
                    updateLocalSettingsUI();
                };
                inpSrvUrl.onchange = (e) => {
                    saveSetting("localServerUrl", String(e.target.value || "").trim().replace(/\/+$/, ""));
                    e.target.value = settings.localServerUrl;
                    updateLocalSettingsUI();
                };
            }
            if (chkSrvDir) {
                chkSrvDir.onchange = (e) => {
                    saveSetting("localServerDirect", e.target.checked);
                    updateLocalSettingsUI();
                };
            }
            const btnExpFile = shadow.getElementById("btnLocalExportFile");
            const btnImpFile = shadow.getElementById("btnLocalImportFile");
            const inpImpFile = shadow.getElementById("inpLocalImportFile");
            if (btnExpFile) {
                btnExpFile.onclick = () => {
                    const activeSelId = shadow.getElementById("localModelSel")?.value || settings.localModelId || "sf19_lite";
                    const m = getEngineById(activeSelId);
                    const isOnnx = m.format === "onnx";
                    const isSfWeb = m.format === "sfweb" || m.format === "sfweb_st";
                    const key = isOnnx ? (m.cacheKey + "_onnx") : (isSfWeb ? (m.nnueCacheKey || (m.cacheKey + "_nnue")) : (m.format === "wasm" ? (m.cacheKey + "_wasm") : m.cacheKey));
                    const fname = isOnnx ? `${m.cacheKey}.onnx` : (isSfWeb ? (m.fileAliasesNnue?.[0] || `${m.cacheKey}.nnue`) : (m.format === "wasm" ? `${m.cacheKey}.wasm` : `${m.cacheKey}.js`));
                    openCache((_, db) => {
                        if (!db) return;
                        readCache(db, key, (__, data) => {
                            if (!data) { alert("Model not yet downloaded in this container. Click Install / Launch first."); return; }
                            const blob = new Blob([data], { type: "application/octet-stream" });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement("a");
                            a.href = url; a.download = fname; a.style.display = "none";
                            (document.body || document.documentElement)?.appendChild(a);
                            a.click();
                            a.remove();
                            setTimeout(() => URL.revokeObjectURL(url), 2500);
                        });
                    });
                };
            }
            if (btnImpFile && inpImpFile) {
                btnImpFile.onclick = () => inpImpFile.click();
                inpImpFile.onchange = async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    const activeSelId = shadow.getElementById("localModelSel")?.value || settings.localModelId || "sf19_lite";
                    const m = getEngineById(activeSelId);
                    const buf = await file.arrayBuffer();
                    const bytes = new Uint8Array(buf);
                    const fname = String(file.name || "").toLowerCase();
                    const isWorkerJs = /\.worker\.js$/.test(fname);
                    const isJsFile = /\.m?js$/.test(fname);
                    const isNnueFile = /\.nnue$/.test(fname);
                    const key = isWorkerJs
                        ? (m.cacheKey + "_worker_js")
                        : (m.format === "onnx"
                            ? (m.cacheKey + "_onnx")
                            : ((m.format === "sfweb" || m.format === "sfweb_st")
                                ? (isNnueFile ? (m.nnueCacheKey || (m.cacheKey + "_nnue")) : (isJsFile ? (m.cacheKey + "_js") : (m.cacheKey + "_wasm")))
                                : (m.format === "wasm"
                                    ? (isJsFile ? (m.cacheKey + "_js") : (m.cacheKey + "_wasm"))
                                    : m.cacheKey)));
                    openCache((_, db) => {
                        if (!db) return;
                        invalidateStorageCache();
                        const payload = (m.format === "asmjs" || isJsFile || isWorkerJs) ? new TextDecoder().decode(bytes) : buf;
                        writeCache(db, key, payload, (res) => {
                            if (res?.ok) {
                                if (m.format === "sfweb_st" && isNnueFile && /^nn-[0-9a-f]+\.nnue$/i.test(file.name || "")) {
                                    writeCache(db, m.cacheKey + "_nnue_name", file.name);
                                }
                                state._cacheSaveWarning = "";
                                updateLocalSettingsUI({ forceInspect: true });
                                loadLocalEngine(true);
                            } else {
                                setEngineStatus("error", res?.quota
                                    ? "Storage quota full — use Shared Folder instead."
                                    : (`Storage write failed (${res?.errorName || res?.error || "IDB error"}). Use Shared Folder instead.`));
                                updateLocalSettingsUI();
                            }
                        });
                    });
                };
            }

            const sendOpt = (name, val) => {
                if (!state.localEngine) return;
                const activeSelId = state._loadedModelId || shadow.getElementById("localModelSel")?.value || settings.localModelId || "sf19_lite";
                const m = getEngineById(activeSelId);
                if (m.format === "onnx" || m.format === "obscuro") return;
                try { state.localEngine.postMessage(`setoption name ${name} value ${val}`); } catch (_) {}
            };
            const getActiveModalModelId = () => shadow.getElementById("localModelSel")?.value || state._loadedModelId || settings.localModelId || "sf19_lite";
            const ms = (key, val) => saveModelSetting(key, val, getActiveModalModelId());

            const applyLocalPerfPreset = (preset) => {
                const m = getEngineById(settings.localModelId || "sf19_lite");
                const defHash = m.defaults?.hashMB ?? 64;
                saveSetting("localPerfPreset", preset);
                if (preset === "low") {
                    if (m.format !== "onnx") saveSetting("depth", Math.min(15, m.maxDepth));
                    if (m.hasHash) { ms("localHashMB", 16); sendOpt("Hash", 16); }
                    saveSetting("moveGrading", false);
                    saveSetting("gradeDepth", 12);
                    saveSetting("showMultiBest", false);
                    saveSetting("showPVArrows", false);
                    saveSetting("showDefenseBoxes", false);
                    saveSetting("showThreatArrows", false);
                    saveSetting("showPinOverlays", false);
                    saveSetting("pieceDefenseDisplay", "off");
                    saveSetting("autoPremove", false);
                    saveSetting("simThinkMarkings", false);
                    saveSetting("simCuriosity", false);
                    SimCursor.abortMarkings();
                    SimCursor.clearThinkMarkings();
                    cancelOppTurnPrecompute();
                    cancelHoverMove();
                    PV.clear();
                    MultiBest.clear();
                    DefenseVisual.clear();
                    GradeVisual.clear();
                    state.lastGrade = null; state.lastUserGrade = null; state.lastOppGrade = null;
                    state.pendingGrades = []; state.graderQueue = []; state.graderCandQueue = [];
                    if (!settings.autoSkill) destroyGraderEngine();
                } else if (preset === "standard") {
                    if (m.format !== "onnx") saveSetting("depth", Math.min(18, m.maxDepth));
                    if (m.hasHash) { ms("localHashMB", defHash); sendOpt("Hash", defHash); }
                    saveSetting("moveGrading", false);
                    saveSetting("gradeDepth", 15);
                    saveSetting("gradeOrder", "silent");
                    saveSetting("showMultiBest", false);
                    saveSetting("showPVArrows", false);
                    saveSetting("showDefenseBoxes", false);
                    saveSetting("showThreatArrows", false);
                    saveSetting("showPinOverlays", false);
                    saveSetting("pieceDefenseDisplay", "off");
                    if (state._hoverState && state._hoverState.oppFen) {
                        try {
                            if (new ChessMini(state._hoverState.oppFen).genLegalMoves().length !== 1) cancelHoverMove();
                        } catch (_) {}
                    }
                    PV.clear();
                    MultiBest.clear();
                    DefenseVisual.clear();
                    GradeVisual.clear();
                    state.lastGrade = null; state.lastUserGrade = null; state.lastOppGrade = null;
                    state.pendingGrades = []; state.graderQueue = []; state.graderCandQueue = [];
                    if (!settings.autoSkill) destroyGraderEngine();
                } else if (preset === "high") {
                    if (m.format !== "onnx") saveSetting("depth", m.maxDepth);
                    const highHash = Math.max(64, defHash);
                    if (m.hasHash && settings.localHashMB < highHash) {
                        ms("localHashMB", highHash);
                        sendOpt("Hash", highHash);
                    }
                    if ((parseInt(settings.gradeDepth, 10) || 15) < 15) saveSetting("gradeDepth", 15);
                }
                syncAllUI();
                updateLocalSettingsUI();
                updateUI();
            };

            const perfPresetSel = shadow.getElementById("selLocalPerfPreset");
            if (perfPresetSel) {
                perfPresetSel.onchange = (e) => applyLocalPerfPreset(e.target.value);
            }

            const localModelSel = shadow.getElementById("localModelSel");
            localModelSel.onchange = (e) => {
                const newId = e.target.value;
                state._localDlGen = (state._localDlGen || 0) + 1;
                cancelActiveLocalDownloads();
                if (state.localEngine) {
                    try { state.localEngine.terminate(); } catch(_) {}
                    state.localEngine = null;
                }
                state._loadedModelId = "";
                state._loadedVariantKey = "";
                state._availableUciVariants = null;
                state._hmReqId = null;
                state._hmSentFen = null;
                state._hmTimeoutCount = 0;
                state._hmLastMeta = null;
                state._hmTeamMoveMs = 0;
                state._hmOppMoveMs = 0;
                state._fowReqId = null;
                state._fowSentKey = "";
                state._lastFogSentKey = "";
                state._lastFogBestKey = "";
                state._fowLastMeta = null;
                state.engineLoadingInProgress = false;
                state._wasmBlockedByCsp = false;
                state._cspSwitchAttempted = false;
                state._workerCrashTimes = [];
                state._lobbyStandby = false;
                state._cacheSaveWarning = "";
                state._rtCacheSaveWarning = "";
                const m = getEngineById(newId);
                if (m.isFairy && !m.fogOnly) saveSetting("varModelId", newId);
                else if (!m.isFairy) saveSetting("localModelId", newId);
                loadModelSettings(newId);
                if (m.format !== "onnx" && m.format !== "obscuro") {
                    const preset = settings.localPerfPreset || "standard";
                    const autoD = preset === "low" ? Math.min(15, m.maxDepth) : (preset === "high" ? m.maxDepth : Math.min(18, m.maxDepth));
                    saveSetting("depth", autoD);
                    if (state.pendingDepth === 1) state.pendingDepth = null;
                }
                if (settings.localPerfPreset === "low" && m.hasHash) saveModelSetting("localHashMB", 16, newId);
                syncLocalSettingsInputs();
                if (typeof state._renderAutoSkillSlider === "function") state._renderAutoSkillSlider(true);
                setEngineStatus("not_installed", "");
                updateLocalSettingsUI();
                updateUI();
                loadLocalEngine(!isLichessLobby());
            };

            syncLocalSettingsInputs();
            updateLocalSettingsUI();

            shadow.getElementById("localHashMB").onchange = (e) => {
                const v = Math.min(2048, Math.max(1, parseInt(e.target.value) || 64));
                e.target.value = v;
                ms("localHashMB", v); sendOpt("Hash", v);
                checkPerfPresetDeviation("localHashMB");
            };
            shadow.getElementById("localMoveOverhead").oninput = (e) => {
                const raw = parseInt(e.target.value, 10);
                const v = Number.isNaN(raw) ? 100 : Math.max(0, raw);
                ms("localMoveOverhead", v); sendOpt("Move Overhead", v);
            };
            const slowMoverEl = shadow.getElementById("localSlowMover");
            if (slowMoverEl) {
                slowMoverEl.oninput = (e) => {
                    const raw = parseInt(e.target.value, 10);
                    const v = Math.min(1000, Math.max(10, Number.isNaN(raw) ? 100 : raw));
                    ms("localSlowMover", v); sendOpt("Slow Mover", v);
                };
            }
            const contemptEl = shadow.getElementById("localContempt");
            if (contemptEl) {
                contemptEl.oninput = (e) => {
                    const raw = parseInt(e.target.value, 10);
                    const v = Math.min(100, Math.max(-100, Number.isNaN(raw) ? 24 : raw));
                    ms("localContempt", v); sendOpt("Contempt", v);
                };
            }
            const skillNum   = shadow.getElementById("localSkillLevel");
            const skillRange = shadow.getElementById("localSkillLevelRange");
            const applySkill = (v) => { ms("localSkillLevel", v); sendOpt("Skill Level", v); };
            skillNum.oninput   = (e) => { const v = Math.min(20, Math.max(0, parseInt(e.target.value)||0)); skillRange.value = v; applySkill(v); };
            skillRange.oninput = (e) => { skillNum.value = e.target.value; applySkill(parseInt(e.target.value)); };

            const limitChk = shadow.getElementById("localLimitStrength");
            const eloRow   = shadow.getElementById("localEloRow");
            const eloInp   = shadow.getElementById("localElo");
            limitChk.onchange = (e) => {
                ms("localLimitStrength", e.target.checked);
                eloRow.style.display = e.target.checked ? "flex" : "none";
                sendOpt("UCI_LimitStrength", e.target.checked);
            };
            eloInp.oninput = (e) => {
                const v = Math.min(3190, Math.max(1320, parseInt(e.target.value)||1320));
                ms("localElo", v); sendOpt("UCI_Elo", v);
            };
            shadow.getElementById("localShowWDL").onchange = (e) => {
                ms("localShowWDL", e.target.checked); sendOpt("UCI_ShowWDL", e.target.checked);
            };
            shadow.getElementById("localMinThinkingTime").oninput = (e) => {
                const raw = parseInt(e.target.value, 10);
                const v = Number.isNaN(raw) ? 20 : Math.max(0, raw);
                ms("localMinThinkTime", v); sendOpt("Minimum Thinking Time", v);
            };
            const maiaEloNum   = shadow.getElementById("localMaiaElo");
            const maiaEloRange = shadow.getElementById("localMaiaEloRange");
            if (maiaEloNum && maiaEloRange) {
                maiaEloNum.oninput = (e) => {
                    const v = Math.min(2600, Math.max(600, parseInt(e.target.value, 10) || 1500));
                    maiaEloRange.value = v;
                    ms("localMaiaElo", v);
                };
                maiaEloRange.oninput = (e) => {
                    const v = parseInt(e.target.value, 10) || 1500;
                    maiaEloNum.value = v;
                    ms("localMaiaElo", v);
                };
            }
            const maiaTempEl  = shadow.getElementById("localMaiaTemp");
            const maiaTempLbl = shadow.getElementById("localMaiaTempLbl");
            if (maiaTempEl) {
                maiaTempEl.oninput = (e) => {
                    const v = Math.min(1.5, Math.max(0, parseFloat(e.target.value) || 0));
                    if (maiaTempLbl) maiaTempLbl.textContent = v.toFixed(1);
                    ms("localMaiaTemp", v);
                };
            }
            const maiaTopPEl  = shadow.getElementById("localMaiaTopP");
            const maiaTopPLbl = shadow.getElementById("localMaiaTopPLbl");
            if (maiaTopPEl) {
                maiaTopPEl.oninput = (e) => {
                    const v = Math.min(1.0, Math.max(0.1, parseFloat(e.target.value) || 0.95));
                    if (maiaTopPLbl) maiaTopPLbl.textContent = v.toFixed(2);
                    ms("localMaiaTopP", v);
                };
            }
            const hmGuardEl = shadow.getElementById("localHmTacticalGuard");
            if (hmGuardEl) {
                hmGuardEl.onchange = (e) => {
                    ms("localHmTacticalGuard", Boolean(e.target.checked));
                };
            }
            const hmSitEl  = shadow.getElementById("localHmSitThresh");
            const hmSitLbl = shadow.getElementById("localHmSitThreshLbl");
            if (hmSitEl) {
                hmSitEl.oninput = (e) => {
                    const v = Math.min(0.90, Math.max(0.15, parseFloat(e.target.value) || 0.50));
                    if (hmSitLbl) hmSitLbl.textContent = `${Math.round(v * 100)}%`;
                    ms("localHmSitThresh", v);
                };
            }
            const hmTempEl  = shadow.getElementById("localHmTemp");
            const hmTempLbl = shadow.getElementById("localHmTempLbl");
            if (hmTempEl) {
                hmTempEl.oninput = (e) => {
                    const v = Math.min(1.0, Math.max(0.0, parseFloat(e.target.value) || 0));
                    if (hmTempLbl) hmTempLbl.textContent = v.toFixed(2);
                    ms("localHmTemp", v);
                };
            }
            const fowDiffNum = shadow.getElementById("localFowDifficulty");
            const fowDiffRange = shadow.getElementById("localFowDifficultyRange");
            if (fowDiffNum && fowDiffRange) {
                fowDiffNum.oninput = (e) => {
                    const v = Math.min(100, Math.max(0, parseInt(e.target.value, 10) || 0));
                    fowDiffRange.value = v;
                    ms("localFowDifficulty", v);
                };
                fowDiffRange.oninput = (e) => {
                    const v = Math.min(100, Math.max(0, parseInt(e.target.value, 10) || 0));
                    fowDiffNum.value = v;
                    ms("localFowDifficulty", v);
                };
            }
            const fowTimeEl = shadow.getElementById("localFowTimeMs");
            if (fowTimeEl) {
                fowTimeEl.onchange = (e) => {
                    const v = Math.min(30000, Math.max(0, parseInt(e.target.value, 10) || 0));
                    e.target.value = v;
                    ms("localFowTimeMs", v);
                };
            }
            const fowWorldsEl = shadow.getElementById("localFowWorlds");
            if (fowWorldsEl) {
                fowWorldsEl.onchange = (e) => {
                    const v = Math.min(64, Math.max(4, parseInt(e.target.value, 10) || 48));
                    e.target.value = v;
                    ms("localFowWorlds", v);
                };
            }
            const fowRoundsEl = shadow.getElementById("localFowMaxRounds");
            if (fowRoundsEl) {
                fowRoundsEl.onchange = (e) => {
                    const v = Math.min(100, Math.max(5, parseInt(e.target.value, 10) || 100));
                    e.target.value = v;
                    ms("localFowMaxRounds", v);
                };
            }
            const fowSfDepthEl = shadow.getElementById("localFowSfDepth");
            if (fowSfDepthEl) {
                fowSfDepthEl.onchange = (e) => {
                    const v = Math.min(8, Math.max(1, parseInt(e.target.value, 10) || 4));
                    e.target.value = v;
                    ms("localFowSfDepth", v);
                };
            }

        }

        Object.assign(exports, { bindLocalModal, checkPerfPresetDeviation });
    });

    // --- module: ui/bind-studio.js ---
    __BC.define("ui/bind-studio.js", function (module, exports, require) {
        const { state, settings } = require("core/state.js");
        const { saveSetting } = require("core/storage.js");
        const { PIECE_PRESETS, BOARD_PRESETS, MOUSE_PRESETS, SOUND_PACKS, PieceMods, BoardMods, MouseMods, SoundMods } = require("features/studio-mods.js");
        const { openModalOv, closeModalOv } = require("ui/theme.js");

        function bindStudioModal(shadow) {
            const studioOv = shadow.getElementById("studioModalOv");
            const btnStudio = shadow.getElementById("btnStudio");
            const gSt = (id) => shadow.getElementById(id);
            const syncStudioInputs = () => {
                const setV = (id, v) => { const e = gSt(id); if (e) e.value = v; };
                const setC = (id, v) => { const e = gSt(id); if (e) e.checked = Boolean(v); };
                setC("pmEnabled", settings.pmEnabled); setV("pmPreset", settings.pmPreset); setV("pmStyle", settings.pmStyle);
                setV("pmWhiteFill", settings.pmWhiteFill); setV("pmWhiteStroke", settings.pmWhiteStroke);
                setV("pmBlackFill", settings.pmBlackFill); setV("pmBlackStroke", settings.pmBlackStroke);
                setV("pmScale", settings.pmScale); if (gSt("lblPmScale")) gSt("lblPmScale").textContent = settings.pmScale + "%";
                setV("pmWhiteOpacity", settings.pmWhiteOpacity); if (gSt("lblPmWOp")) gSt("lblPmWOp").textContent = settings.pmWhiteOpacity + "%";
                setV("pmBlackOpacity", settings.pmBlackOpacity); if (gSt("lblPmBOp")) gSt("lblPmBOp").textContent = settings.pmBlackOpacity + "%";
                setV("pmShadowBlur", settings.pmShadowBlur); if (gSt("lblPmSh")) gSt("lblPmSh").textContent = settings.pmShadowBlur + "px";
                setV("pmShadowColor", settings.pmShadowColor); setV("pmWhiteGlow", settings.pmWhiteGlow); setV("pmBlackGlow", settings.pmBlackGlow);
                setV("pmHue", settings.pmHue); if (gSt("lblPmHue")) gSt("lblPmHue").textContent = settings.pmHue + "°";
                setV("pmSaturate", settings.pmSaturate); setV("pmBrightness", settings.pmBrightness); setV("pmContrast", settings.pmContrast); setV("pmAnimMs", settings.pmAnimMs);
                setC("bmEnabled", settings.bmEnabled); setV("bmPreset", settings.bmPreset);
                setV("bmLightColor", settings.bmLightColor); setV("bmDarkColor", settings.bmDarkColor);
                setV("bmTexture", settings.bmTexture); setV("bmTexStrength", settings.bmTexStrength); if (gSt("lblBmTex")) gSt("lblBmTex").textContent = settings.bmTexStrength + "%";
                setV("bmLastMoveColor", settings.bmLastMoveColor); setV("bmLastMoveOpacity", settings.bmLastMoveOpacity); if (gSt("lblBmLm")) gSt("lblBmLm").textContent = settings.bmLastMoveOpacity + "%";
                setV("bmCheckColor", settings.bmCheckColor); setV("bmBorderWidth", settings.bmBorderWidth); if (gSt("lblBmBw")) gSt("lblBmBw").textContent = settings.bmBorderWidth + "px";
                setV("bmBorderColor", settings.bmBorderColor); setV("bmRadius", settings.bmRadius); setV("bmTileBevel", settings.bmTileBevel);
                setV("bmCoordsMode", settings.bmCoordsMode); setV("bmCoordsColor", settings.bmCoordsColor);
                setV("bmBrightness", settings.bmBrightness); setV("bmContrast", settings.bmContrast); setV("bmSaturate", settings.bmSaturate);
                setV("mmPreset", settings.mmPreset); setV("mmShape", settings.mmShape);
                setV("mmSize", settings.mmSize); setV("mmOpacity", settings.mmOpacity);
                setV("mmColor", settings.mmColor); setV("mmStroke", settings.mmStroke);
                setC("mmRingEnabled", settings.mmRingEnabled); setV("mmRingColor", settings.mmRingColor); setV("mmRingSize", settings.mmRingSize);
                setC("mmTrailEnabled", settings.mmTrailEnabled); setV("mmTrailStyle", settings.mmTrailStyle); setV("mmTrailColor", settings.mmTrailColor);
                setV("mmTrailWidth", settings.mmTrailWidth); setV("mmTrailFadeMs", settings.mmTrailFadeMs); setC("mmClickRipple", settings.mmClickRipple);
                setV("mmSpeedMult", settings.mmSpeedMult); if (gSt("lblMmSpd")) gSt("lblMmSpd").textContent = Number(settings.mmSpeedMult).toFixed(2) + "x";
                setV("mmArcMult", settings.mmArcMult); if (gSt("lblMmArc")) gSt("lblMmArc").textContent = Math.round(settings.mmArcMult * 100) + "%";
                setV("mmHandedness", settings.mmHandedness); setV("mmOvershootRate", settings.mmOvershootRate);
                setV("mmTremorMult", settings.mmTremorMult); setV("mmZigZag", settings.mmZigZag ?? 0);
                if (gSt("lblMmZig")) gSt("lblMmZig").textContent = (settings.mmZigZag ?? 0) + "%";
                setV("mmDwellMult", settings.mmDwellMult);
                setV("mmAttemptMult", settings.mmAttemptMult); setV("mmIdleFreq", settings.mmIdleFreq); setV("mmPreAimRate", settings.mmPreAimRate);
                setV("smPack", settings.smPack); setV("smVolume", settings.smVolume); if (gSt("lblSmVol")) gSt("lblSmVol").textContent = settings.smVolume + "%";
                setV("smPitch", settings.smPitch); if (gSt("lblSmPitch")) gSt("lblSmPitch").textContent = Number(settings.smPitch).toFixed(2) + "x";
                setV("smWarmth", settings.smWarmth); setV("smReverb", settings.smReverb);
                ["Move","Capture","Check","Castle","Promo","Start","End","LowTime","BestReady"].forEach(ev => setC(`smEvt${ev}`, settings[`smEvt${ev}`]));
            };
            state._syncStudioInputs = syncStudioInputs;
            if (gSt("pmPreset")) gSt("pmPreset").innerHTML = Object.entries(PIECE_PRESETS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join("");
            if (gSt("bmPreset")) gSt("bmPreset").innerHTML = Object.entries(BOARD_PRESETS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join("");
            if (gSt("mmPreset")) gSt("mmPreset").innerHTML = Object.entries(MOUSE_PRESETS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join("");
            if (gSt("smPack")) gSt("smPack").innerHTML = SOUND_PACKS.map(p => `<option value="${p.id}">${p.label}</option>`).join("");
            if (btnStudio && studioOv) btnStudio.onclick = () => openModalOv(studioOv, syncStudioInputs);
            if (gSt("studioModalClose")) gSt("studioModalClose").onclick = () => closeModalOv(studioOv);
            if (studioOv) studioOv.onclick = (e) => { if (e.target === studioOv) closeModalOv(studioOv); };
            shadow.querySelectorAll("#studioTabs .seg-btn").forEach(btn => {
                btn.onclick = () => {
                    const tab = btn.dataset.stab;
                    shadow.querySelectorAll("#studioTabs .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.stab === tab));
                    shadow.querySelectorAll(".st-pane").forEach(p => { p.style.display = p.id === `stPane${tab[0].toUpperCase() + tab.slice(1)}` ? "flex" : "none"; });
                };
            });
            if (gSt("pmPreset")) gSt("pmPreset").onchange = (e) => {
                const p = PIECE_PRESETS[e.target.value];
                saveSetting("pmPreset", e.target.value);
                if (p) {
                    saveSetting("pmEnabled", p.enabled);
                    if (p.enabled) {
                        saveSetting("pmStyle", p.style); saveSetting("pmWhiteFill", p.wF); saveSetting("pmWhiteStroke", p.wS);
                        saveSetting("pmBlackFill", p.bF); saveSetting("pmBlackStroke", p.bS); saveSetting("pmScale", p.scale);
                        saveSetting("pmWhiteOpacity", p.wOp); saveSetting("pmBlackOpacity", p.bOp); saveSetting("pmShadowBlur", p.shB);
                        saveSetting("pmShadowColor", p.shC); saveSetting("pmWhiteGlow", p.wG); saveSetting("pmBlackGlow", p.bG);
                        saveSetting("pmHue", p.hue); saveSetting("pmSaturate", p.sat); saveSetting("pmBrightness", p.bri); saveSetting("pmContrast", p.con);
                    }
                }
                syncStudioInputs(); PieceMods.apply();
            };
            if (gSt("bmPreset")) gSt("bmPreset").onchange = (e) => {
                const b = BOARD_PRESETS[e.target.value];
                saveSetting("bmPreset", e.target.value);
                if (b) {
                    saveSetting("bmEnabled", b.enabled);
                    if (b.enabled) {
                        saveSetting("bmLightColor", b.light); saveSetting("bmDarkColor", b.dark); saveSetting("bmTexture", b.tex);
                        saveSetting("bmTexStrength", b.texS); saveSetting("bmLastMoveColor", b.lm); saveSetting("bmLastMoveOpacity", b.lmOp);
                        saveSetting("bmCheckColor", b.chk); saveSetting("bmBorderWidth", b.bw); saveSetting("bmBorderColor", b.bc);
                        saveSetting("bmRadius", b.rad); saveSetting("bmTileBevel", b.bev); saveSetting("bmCoordsColor", b.coordCol);
                    }
                }
                syncStudioInputs(); BoardMods.apply();
            };
            if (gSt("mmPreset")) gSt("mmPreset").onchange = (e) => {
                const m = MOUSE_PRESETS[e.target.value];
                saveSetting("mmPreset", e.target.value);
                if (m) {
                    saveSetting("mmShape", m.shape); saveSetting("mmSize", m.size); saveSetting("mmColor", m.col); saveSetting("mmStroke", m.strk);
                    saveSetting("mmOpacity", m.op); saveSetting("mmRingEnabled", m.rOn); saveSetting("mmRingColor", m.rCol); saveSetting("mmRingSize", m.rSz);
                    saveSetting("mmTrailEnabled", m.tOn); saveSetting("mmTrailStyle", m.tSty); saveSetting("mmTrailColor", m.tCol);
                    saveSetting("mmTrailWidth", m.tW); saveSetting("mmTrailFadeMs", m.tFade); saveSetting("mmClickRipple", m.rip);
                    saveSetting("mmSpeedMult", m.spd); saveSetting("mmArcMult", m.arc); saveSetting("mmHandedness", m.hand);
                    saveSetting("mmOvershootRate", m.over); saveSetting("mmTremorMult", m.trem); saveSetting("mmDwellMult", m.dwell);
                    saveSetting("mmIdleFreq", m.idle); saveSetting("mmPreAimRate", m.pre); saveSetting("mmAttemptMult", m.att);
                }
                syncStudioInputs(); MouseMods.applyStyle();
            };
            const bindSt = (id, key, type, onApply) => {
                const el = gSt(id);
                if (!el) return;
                el.addEventListener(type === "chk" || type === "sel" ? "change" : "input", (e) => {
                    const v = type === "chk" ? e.target.checked : (type === "num" ? parseFloat(e.target.value) : e.target.value);
                    if (type === "num" && Number.isNaN(v)) return;
                    saveSetting(key, v);
                    syncStudioInputs();
                    if (onApply) onApply(v);
                });
            };
            [
                ["pmEnabled","pmEnabled","chk",()=>PieceMods.apply()], ["pmStyle","pmStyle","sel",()=>PieceMods.apply()],
                ["pmWhiteFill","pmWhiteFill","val",()=>PieceMods.apply()], ["pmWhiteStroke","pmWhiteStroke","val",()=>PieceMods.apply()],
                ["pmBlackFill","pmBlackFill","val",()=>PieceMods.apply()], ["pmBlackStroke","pmBlackStroke","val",()=>PieceMods.apply()],
                ["pmScale","pmScale","num",()=>PieceMods.apply()], ["pmWhiteOpacity","pmWhiteOpacity","num",()=>PieceMods.apply()],
                ["pmBlackOpacity","pmBlackOpacity","num",()=>PieceMods.apply()], ["pmShadowBlur","pmShadowBlur","num",()=>PieceMods.apply()],
                ["pmShadowColor","pmShadowColor","val",()=>PieceMods.apply()], ["pmWhiteGlow","pmWhiteGlow","num",()=>PieceMods.apply()],
                ["pmBlackGlow","pmBlackGlow","num",()=>PieceMods.apply()], ["pmHue","pmHue","num",()=>PieceMods.apply()],
                ["pmSaturate","pmSaturate","num",()=>PieceMods.apply()], ["pmBrightness","pmBrightness","num",()=>PieceMods.apply()],
                ["pmContrast","pmContrast","num",()=>PieceMods.apply()], ["pmAnimMs","pmAnimMs","num",()=>PieceMods.apply()],
                ["bmEnabled","bmEnabled","chk",()=>BoardMods.apply()], ["bmLightColor","bmLightColor","val",()=>BoardMods.apply()],
                ["bmDarkColor","bmDarkColor","val",()=>BoardMods.apply()], ["bmTexture","bmTexture","sel",()=>BoardMods.apply()],
                ["bmTexStrength","bmTexStrength","num",()=>BoardMods.apply()], ["bmLastMoveColor","bmLastMoveColor","val",()=>BoardMods.apply()],
                ["bmLastMoveOpacity","bmLastMoveOpacity","num",()=>BoardMods.apply()], ["bmCheckColor","bmCheckColor","val",()=>BoardMods.apply()],
                ["bmBorderWidth","bmBorderWidth","num",()=>BoardMods.apply()], ["bmBorderColor","bmBorderColor","val",()=>BoardMods.apply()],
                ["bmRadius","bmRadius","num",()=>BoardMods.apply()], ["bmTileBevel","bmTileBevel","num",()=>BoardMods.apply()],
                ["bmCoordsMode","bmCoordsMode","sel",()=>BoardMods.apply()], ["bmCoordsColor","bmCoordsColor","val",()=>BoardMods.apply()],
                ["bmBrightness","bmBrightness","num",()=>BoardMods.apply()], ["bmContrast","bmContrast","num",()=>BoardMods.apply()],
                ["bmSaturate","bmSaturate","num",()=>BoardMods.apply()],
                ["mmShape","mmShape","sel",()=>MouseMods.applyStyle()], ["mmSize","mmSize","num",()=>MouseMods.applyStyle()],
                ["mmOpacity","mmOpacity","num",()=>MouseMods.applyStyle()], ["mmColor","mmColor","val",()=>MouseMods.applyStyle()],
                ["mmStroke","mmStroke","val",()=>MouseMods.applyStyle()], ["mmRingEnabled","mmRingEnabled","chk",()=>MouseMods.applyStyle()],
                ["mmRingColor","mmRingColor","val",()=>MouseMods.applyStyle()], ["mmRingSize","mmRingSize","num",()=>MouseMods.applyStyle()],
                ["mmTrailEnabled","mmTrailEnabled","chk"], ["mmTrailStyle","mmTrailStyle","sel"],
                ["mmTrailColor","mmTrailColor","val"], ["mmTrailWidth","mmTrailWidth","num"], ["mmTrailFadeMs","mmTrailFadeMs","num"],
                ["mmClickRipple","mmClickRipple","chk"], ["mmSpeedMult","mmSpeedMult","num"], ["mmArcMult","mmArcMult","num"],
                ["mmHandedness","mmHandedness","sel",()=>MouseMods.applyStyle()], ["mmOvershootRate","mmOvershootRate","num"],
                ["mmTremorMult","mmTremorMult","num"], ["mmZigZag","mmZigZag","num"], ["mmDwellMult","mmDwellMult","num"], ["mmAttemptMult","mmAttemptMult","num"],
                ["mmIdleFreq","mmIdleFreq","sel"], ["mmPreAimRate","mmPreAimRate","num"],
                ["smPack","smPack","sel",()=>SoundMods.play("move")], ["smVolume","smVolume","num"], ["smPitch","smPitch","num"],
                ["smWarmth","smWarmth","num"], ["smReverb","smReverb","num"],
                ["smEvtMove","smEvtMove","chk"], ["smEvtCapture","smEvtCapture","chk"], ["smEvtCheck","smEvtCheck","chk"],
                ["smEvtCastle","smEvtCastle","chk"], ["smEvtPromo","smEvtPromo","chk"], ["smEvtStart","smEvtStart","chk"],
                ["smEvtEnd","smEvtEnd","chk"], ["smEvtLowTime","smEvtLowTime","chk"], ["smEvtBestReady","smEvtBestReady","chk"]
            ].forEach(args => bindSt(...args));
            shadow.querySelectorAll("[data-sndtest]").forEach(btn => {
                btn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); SoundMods.play(btn.dataset.sndtest, settings.smPack === "off" ? "wood" : settings.smPack); };
            });
            PieceMods.apply(); BoardMods.apply(); MouseMods.applyStyle();
        }

        Object.assign(exports, { bindStudioModal });
    });

    // --- module: ui/bind-advanced-ui.js ---
    __BC.define("ui/bind-advanced-ui.js", function (module, exports, require) {
        const { state, DEFAULT_SETTINGS, settings } = require("core/state.js");
        const { isMobileDevice, isPuzzlePage } = require("core/config.js");
        const { saveSetting } = require("core/storage.js");
        const { GameHistory } = require("features/game-history.js");
        const { PieceMods, BoardMods, MouseMods } = require("features/studio-mods.js");
        const { PlayerOpeningBook } = require("chess/player-openings.js");
        const { OpeningRepertoire } = require("chess/openings-repertoire.js");
        const { GhostBoard } = require("visuals/ghost-board.js");
        const { applyTheme, applyAdvancedUI, applyMenuAnimations, triggerTransientAnim, openModalOv, closeModalOv, applyMenuPosition } = require("ui/theme.js");
        const { t, escapeHtml } = require("i18n/index.js");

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
    });

    // --- module: ui/config-preview.js ---
    __BC.define("ui/config-preview.js", function (module, exports, require) {
        const { LOCAL_ENGINES, getEngineById } = require("engines/registry.js");
        const { DEFAULT_SETTINGS, settings } = require("core/state.js");
        const { hexToRgb } = require("core/colors.js");
        const { getScriptVersion } = require("core/config.js");
        const {
            MODEL_ONLY_KEYS,
            SITE_KEYS,
            SITE_LAYOUT_FORMATS,
            SITE_LAYOUT_POSITIONS,
            readSavedModelSetting,
            readSiteLayout
        } = require("core/storage.js");
        const { PIECE_PRESETS, BOARD_PRESETS, MOUSE_PRESETS, SOUND_PACKS } = require("features/studio-mods.js");
        const { PIECE_SVGS } = require("features/game-history.js");
        const { GRADE_META, CUSTOM_GRADE_DEFS, gradeBadgeInnerHtml } = require("visuals/grade-promo-visuals.js");
        const { OPENING_CATALOG } = require("chess/openings-repertoire.js");
        const { escapeHtml } = require("i18n/index.js");

        const safeCssColor = (val, fb = "#58a6ff") => {
            if (typeof val !== "string") return fb;
            const s = val.trim();
            if (!s || s.length > 64) return fb;
            if (/url\s*\(|[;<>{}]/i.test(s)) return fb;
            if (/^(?:#[0-9a-f]{3,8}|(?:rgba?|hsla?)\(\s*[\d.,%\s]+\)|transparent)$/i.test(s)) return s;
            return fb;
        };

        const humanizeKey = (k) => String(k || "")
            .replace(/^pm(?=[A-Z])/, "Piece ")
            .replace(/^bm(?=[A-Z])/, "Board ")
            .replace(/^mm(?=[A-Z])/, "Mouse ")
            .replace(/^smEvt(?=[A-Z])/, "Sound Event: ")
            .replace(/^sm(?=[A-Z])/, "Sound ")
            .replace(/^pz(?=[A-Z])/, "Puzzle ")
            .replace(/^adv(?=[A-Z])/, "Adv UI ")
            .replace(/^local(?=[A-Z])/, "Local ")
            .replace(/^panelW_/, "Panel Width (")
            .replace(/^panelH_/, "Panel Height (")
            .replace(/^panelOffsetX_/, "Offset X (")
            .replace(/^panelOffsetY_/, "Offset Y (")
            .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
            .replace(/^./, (c) => c.toUpperCase())
            .replace(/\(([^)]+)$/, "($1)");

        const fmtValHtml = (v) => {
            if (typeof v === "boolean") return v ? "On" : "Off";
            if (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v)) {
                const c = safeCssColor(v);
                return `<span class="cpv-swatch" style="background:${c};"></span>${escapeHtml(c)}`;
            }
            if (typeof v === "string" && /^rgba?\(/i.test(v) && safeCssColor(v, "") === v.trim()) {
                return `<span class="cpv-swatch" style="background:${escapeHtml(v.trim())};"></span>${escapeHtml(v.trim())}`;
            }
            if (v === "" || v === null || v === undefined) return "<em>(auto/empty)</em>";
            return escapeHtml(String(v));
        };

        const TAB_KEYS = {
            main: new Set([
                "engineMode", "depth", "autoFallback", "humanMode", "humanPreset", "humanTimingMode", "humanTimeScale", "skillReduction",
                "openingBook", "forceOpening", "customOpeningChains", "customBookEnabled", "scrambleMode", "scrambleThresholdSec", "scrambleMinDelay", "scrambleMaxDelay",
                "scramblePremoveMode", "flagOppMode", "flagOppThresholdSec", "flagOppMinDelay", "flagOppMaxDelay", "moveKeybind", "uiKeybind", "panelLayout", "compactMode", "streamerMousePreset",
                "moveAudio", "moveAudioMode", "moveAudioStyle", "moveAudioRate", "moveAudioVolume",
                "autoQueue", "autoQueueHumanDelay", "autoQueueDelay", "autoQueueMinDelay", "autoQueueMaxDelay", "autoQueueMaxGames",
                "autoRematch", "autoRematchMode", "autoRematchDelay", "autoRematchDeclineChance", "maxThinkingTime", "searchMoves", "autoRun",
                "streamerMode", "streamerStyle", "streamerHideOverlays", "uiHidden", "hideUiConfirmed", "saveGameHistory",
                "moveGrading", "showMoveExplainer", "gradeDepth", "gradeOrder", "gradeDisplay", "gradeEngine",
                "autoMove", "autoMoveKeybind", "blunderGuard", "autoPremove", "premoveScrambleOnly", "autoHover", "autoAbortLowGames", "autoAbortMinGames",
                "autoDrawEnabled", "playInsufficientDraw", "showEvalBar", "simulateMouse", "simThinkMarkings", "simCuriosity",
                "engineFocus", "maiaFocus", "focusAttack", "focusSafety", "focusSimplify", "focusTolerance",
                "autoSkill", "autoSkillFatigue", "autoSkillEndurance", "autoSkillGoalElo", "autoSkillTcMin", "autoSkillTcSec", "autoSkillTcIncMin", "autoSkillTcIncSec", "autoSkillMin", "autoSkillAvg", "autoSkillMax", "minDelay", "maxDelay", "language",
                "hiddenPanelItems"
            ]),
            visuals: new Set([
                "visualType", "outlineWidth", "arrowOpacity", "arrowWidth", "visualDuration", "visualFadeOut",
                "highlightPersist", "highlightColor", "showPVArrows", "pvDepth", "pvShowNumbers", "pvCustomGradient",
                "pvStartColor", "pvEndColor", "showMultiBest", "multiBestCount", "multiBestBadgeMode",
                "showGhostBoard", "ghostBoardPlies", "ghostBoardOpacity", "showPremoveSuggestion", "pieceDefenseDisplay",
                "showDefenseBoxes", "showThreatArrows", "showPinOverlays", "pinScope", "pieceDefenseSide",
                "showEvalBar", "panelLayout", "compactMode", "panicHideOverlays", "uiPreset", "menuAnimationLevel",
                "menuPosition", "menuOpacity", "themeBg", "themeText", "themeBorder", "themePrimary",
                "fakeTitle", "fakeMembership", "streamerFakeName", "streamerFakeCountry", "streamerFakeAvatar"
            ]),
            studio: new Set(
                Object.keys(DEFAULT_SETTINGS).filter((k) => /^(pm|bm|mm|sm)[A-Z]/.test(k))
            ),
            local: new Set([
                "engineMode", "localModelId", "localPerfPreset", "localServerUrl", "localServerDirect",
                ...MODEL_ONLY_KEYS
            ]),
            adv: new Set([
                "uiPreset", "menuAnimationLevel", "menuOpacity",
                "themeBg", "themeText", "themeBorder", "themePrimary",
                ...Object.keys(DEFAULT_SETTINGS).filter((k) => /^adv[A-Z]/.test(k))
            ]),
            openings: new Set([
                "openingBook", "forceOpening", "customOpeningChains", "customBookEnabled", "playerBookEnabled", "playerBookSite", "playerBookUser",
                "openingToggles", "openingPlayerStats", "customGrades", "blunderGuardGrades", "streamerHideTargets", "hiddenPanelItems"
            ]),
            layout: new Set([
                "menuPosition", "panelLayout", "compactMode", "moveAudio", "moveAudioMode", "moveAudioStyle",
                "moveAudioRate", "moveAudioVolume", "musicTab", "musicGenre", "radioCategory", "ytCategory",
                "musicVolume", "musicLoop", "musicShuffle",
                "pzDepth", "pzAutoMove", "pzSimulateMouse", "pzMoveKeybind", "pzSpeed", "pzBarelyBeat", "pzStopRatingEnabled", "pzStopRating"
            ])
        };

        const HIDEABLE_LIST = [
            ["verBadge", "Version Badge"], ["hdrStudio", "Studio Button"], ["hdrHistory", "History Button"],
            ["hdrMusic", "Music Button"], ["hdrLang", "Language Button"], ["hdrDiscord", "Discord Button"],
            ["bestMoveCard", "Best Move Card"], ["liveEvalCard", "Live Eval Card"], ["sessionBar", "Session Bar"],
            ["gradeBanner", "Grade Banner"], ["delayLabel", "Delay Label"], ["autoFallback", "Auto-Switch"],
            ["openingBook", "Opening Book"], ["openingsBtn", "Openings Button"],
            ["scrambleMode", "Scramble Mode"], ["engineFocus", "Engine Focus"], ["autoSkill", "Auto-Skill"],
            ["evalBar", "Eval Bar"], ["moveAudio", "Move Audio"], ["uiKeybind", "UI Keybind"],
            ["streamerMode", "Advanced Visuals"], ["analyzeBtn", "Analyze Button"], ["localBtn", "Local Engines Btn"]
        ];

        const STREAMER_TARGET_LIST = [
            ["panel", "Main Panel"], ["tally", "Report Panel"], ["evalBar", "Eval Bar"],
            ["arrows", "Best/PV Arrows"], ["grades", "Move Grades"], ["tactical", "Tactical Overlays"],
            ["ghost", "Ghost Board"], ["studioBoard", "Studio Board/Pieces"], ["studioMouse", "Studio Cursor"],
            ["modals", "Open Modals"]
        ];

        function buildSnapshots(parsed) {
            const curModels = {};
            const nextModels = {};
            for (const eng of LOCAL_ENGINES) {
                curModels[eng.id] = {};
                nextModels[eng.id] = {};
                for (const mk of MODEL_ONLY_KEYS) {
                    const cv = readSavedModelSetting(eng.id, mk);
                    curModels[eng.id][mk] = cv;
                    const ov = parsed.modelSettings?.[eng.id]?.[mk];
                    nextModels[eng.id][mk] = ov !== undefined ? ov : cv;
                }
            }

            const curLayout = {};
            const nextLayout = {};
            for (const s of SITE_KEYS) {
                curLayout[s] = readSiteLayout(s);
                nextLayout[s] = { ...curLayout[s], ...(parsed.siteLayout?.[s] || {}) };
            }

            const curSettings = { ...settings };
            const nextSettings = { ...settings };
            for (const k of Object.keys(parsed.settings || {})) {
                nextSettings[k] = parsed.settings[k];
            }

            return {
                current: { settings: curSettings, models: curModels, layout: curLayout },
                next: { settings: nextSettings, models: nextModels, layout: nextLayout }
            };
        }

        function computeThemeCssVars(s) {
            const bgRaw = safeCssColor(s.themeBg, "rgba(15, 19, 24, 0.94)");
            const isDark = !(bgRaw.includes("245, 247, 250") || bgRaw.includes("246, 248, 250") || bgRaw.includes("255, 255, 255"));
            const acc = safeCssColor(s.advAccentColor, "#58a6ff");
            const rgb = hexToRgb(/^#[0-9a-f]{6}$/i.test(acc) ? acc : "#58a6ff");
            const isAdv = s.uiPreset === "advanced";
            const densMap = {
                ultra:    ["18px", "2px", "4px 6px"],
                compact:  ["22px", "4px", "7px 9px"],
                normal:   ["26px", "6px", "10px 12px"],
                spacious: ["30px", "8px", "12px 14px"]
            };
            const dens = isAdv ? (densMap[s.advDensity] || densMap.normal) : ["26px", "6px", "10px 12px"];
            const rad = isAdv ? Math.min(22, Math.max(6, parseInt(s.advRadius, 10) || 14)) : 14;
            const blur = isAdv ? Math.min(32, Math.max(0, Number.isNaN(parseInt(s.advBlur, 10)) ? 22 : parseInt(s.advBlur, 10))) : 14;
            const glow = isAdv ? Math.min(100, Math.max(0, Number.isNaN(parseInt(s.advGlow, 10)) ? 55 : parseInt(s.advGlow, 10))) / 100 : 0;
            const fs = isAdv ? Math.min(115, Math.max(90, parseInt(s.advFontScale, 10) || 100)) / 100 : 1;
            const cardBg = isDark ? "rgba(255,255,255,0.045)" : "rgba(0,0,0,0.035)";
            const cardB = isDark ? "rgba(255,255,255,0.09)" : "rgba(0,0,0,0.09)";
            const surfAlpha = s.advCardStyle === "elevated" ? (isDark ? 0.88 : 0.92) : (s.advCardStyle === "outlined" ? (isDark ? 0.72 : 0.78) : (isDark ? 0.78 : 0.84));
            const surfBg = isDark ? `rgba(15,19,24,${surfAlpha})` : `rgba(255,255,255,${surfAlpha})`;

            return {
                isDark,
                attrs: `data-ui="${isAdv ? "advanced" : "basic"}" data-card="${escapeHtml(s.advCardStyle || "glass")}" data-hdr="${escapeHtml(s.advHeaderStyle || "gradient")}" data-pill="${escapeHtml(s.advScorePillStyle || "tinted")}" data-grad="${s.advGradientBg === false ? "off" : "on"}" data-compact="${s.compactMode ? "true" : "false"}" data-layout="${escapeHtml(s.panelLayout || "double")}"`,
                style: [
                    `--bot-bg:${isDark ? bgRaw : "rgba(255,255,255,0.96)"}`,
                    `--bot-t:${isDark ? safeCssColor(s.themeText, "#f0f6fc") : "#111827"}`,
                    `--bot-t-sec:${isDark ? "#8b949e" : "#374151"}`,
                    `--bot-b:${isDark ? safeCssColor(s.themeBorder, "rgba(255,255,255,0.12)") : "rgba(0,0,0,0.15)"}`,
                    `--bot-p:${isDark ? safeCssColor(s.themePrimary, "#2ea043") : "#1a7f37"}`,
                    `--bot-primary:${isDark ? safeCssColor(s.themePrimary, "#2ea043") : "#1a7f37"}`,
                    `--bot-card-bg:${cardBg}`,
                    `--bot-card-b:${cardB}`,
                    `--bot-input-bg:${isDark ? "rgba(0,0,0,0.35)" : "#f3f4f6"}`,
                    `--bot-track-bg:${isDark ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.14)"}`,
                    `--bot-row-h:${dens[0]}`,
                    `--bot-gap:${dens[1]}`,
                    `--bot-pad:${dens[2]}`,
                    `--adv-accent:${acc}`,
                    `--adv-accent-rgb:${rgb.r},${rgb.g},${rgb.b}`,
                    `--adv-radius:${rad}px`,
                    `--adv-radius-sm:${Math.max(4, Math.round(rad * 0.55))}px`,
                    `--adv-blur:${blur}px`,
                    `--adv-sat:${blur > 0 ? "190%" : "100%"}`,
                    `--adv-surface-bg:${surfBg}`,
                    `--adv-glow:${glow.toFixed(2)}`,
                    `--adv-font-scale:${fs.toFixed(2)}`,
                    `--cpv-op:${Math.min(1, Math.max(0.2, Number(s.menuOpacity ?? 0.96))).toFixed(2)}`
                ].join(";")
            };
        }

        function boardTextureCss(tex, strength) {
            const a = Math.min(1, Math.max(0, (Number(strength) || 0) / 100));
            if (tex === "wood") return `repeating-linear-gradient(11deg, rgba(60,30,10,${(a * 0.22).toFixed(3)}) 0 2px, transparent 2px 7px)`;
            if (tex === "marble") return `radial-gradient(circle at 20% 30%, rgba(255,255,255,${(a * 0.24).toFixed(3)}), transparent 48%), linear-gradient(125deg, rgba(0,0,0,${(a * 0.16).toFixed(3)}) 0 3%, transparent 3% 40%)`;
            if (tex === "metal") return `repeating-linear-gradient(90deg, rgba(255,255,255,${(a * 0.12).toFixed(3)}) 0 1px, transparent 1px 3px)`;
            if (tex === "canvas") return `repeating-linear-gradient(0deg, rgba(0,0,0,${(a * 0.14).toFixed(3)}) 0 1px, transparent 1px 4px), repeating-linear-gradient(90deg, rgba(255,255,255,${(a * 0.08).toFixed(3)}) 0 1px, transparent 1px 4px)`;
            if (tex === "grid") return `linear-gradient(rgba(255,255,255,${(a * 0.18).toFixed(3)}) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,${(a * 0.18).toFixed(3)}) 1px, transparent 1px)`;
            return "none";
        }

        function stylePieceSvg(pieceKey, s) {
            const raw = PIECE_SVGS[pieceKey] || "";
            if (!raw) return "";
            if (!s.pmEnabled) return raw;
            const isW = pieceKey === pieceKey.toUpperCase();
            const sty = s.pmStyle || "classic";
            const fill = safeCssColor(isW ? s.pmWhiteFill : s.pmBlackFill, isW ? "#ffffff" : "#23272e");
            const stroke = safeCssColor(isW ? s.pmWhiteStroke : s.pmBlackStroke, isW ? "#181b20" : "#0b0d10");
            const mainFill = sty === "outline" ? "none" : fill;
            const mainStroke = sty === "silhouette" ? fill : stroke;
            const scale = Math.min(1.15, Math.max(0.65, (Number(s.pmScale) || 100) / 100));
            const op = Math.min(1, Math.max(0.2, (Number(isW ? s.pmWhiteOpacity : s.pmBlackOpacity) || 100) / 100));
            const shBlur = Math.max(0, Number(s.pmShadowBlur) || 0);
            const shCol = safeCssColor(s.pmShadowColor, "#000000");
            const glow = Math.max(0, Number(isW ? s.pmWhiteGlow : s.pmBlackGlow) || 0);
            const filt = [
                `hue-rotate(${Number(s.pmHue) || 0}deg)`,
                `saturate(${Number(s.pmSaturate ?? 100)}%)`,
                `brightness(${Number(s.pmBrightness ?? 100)}%)`,
                `contrast(${Number(s.pmContrast ?? 100)}%)`,
                shBlur > 0 ? `drop-shadow(0 2px ${shBlur}px ${shCol})` : "",
                glow > 0 ? `drop-shadow(0 0 ${glow}px ${isW ? fill : stroke})` : ""
            ].filter(Boolean).join(" ");
            let out = raw;
            if (isW) {
                out = out.replace(/fill="#ffffff"/gi, `fill="${mainFill}"`).replace(/stroke="#181b20"/gi, `stroke="${mainStroke}"`);
            } else {
                out = out.replace(/fill="#23272e"|fill="#000000"|fill="#181b20"/gi, `fill="${mainFill}"`).replace(/stroke="#eceff4"|stroke="#ffffff"|stroke="#0b0d10"/gi, `stroke="${mainStroke}"`);
            }
            return `<span style="display:inline-flex;width:100%;height:100%;align-items:center;justify-content:center;transform:scale(${scale.toFixed(2)});opacity:${op.toFixed(2)};filter:${filt};">${out}</span>`;
        }

        const SAMPLE_BOARD_PIECES = {
            "a8": "r", "d8": "q", "e8": "k", "f8": "b", "h8": "r",
            "a7": "p", "b7": "p", "c7": "p", "e7": "b", "f7": "p", "g7": "p", "h7": "p",
            "c6": "n", "f6": "n",
            "d5": "p",
            "e4": "P", "c4": "B",
            "c3": "N", "f3": "N",
            "a2": "P", "b2": "P", "c2": "P", "d2": "P", "f2": "P", "g2": "P", "h2": "P",
            "a1": "R", "d1": "Q", "e1": "K", "f1": "R"
        };

        function renderMiniBoard(s, { showOverlays = true, compact = false } = {}) {
            const light = s.bmEnabled ? safeCssColor(s.bmLightColor, "#eeeed2") : "#eeeed2";
            const dark = s.bmEnabled ? safeCssColor(s.bmDarkColor, "#769656") : "#769656";
            const texCss = s.bmEnabled ? boardTextureCss(s.bmTexture, s.bmTexStrength) : "none";
            const bw = s.bmEnabled ? Math.min(12, Math.max(0, Number(s.bmBorderWidth) || 0)) : 1;
            const bc = s.bmEnabled ? safeCssColor(s.bmBorderColor, "#1f2937") : "rgba(255,255,255,0.16)";
            const rad = s.bmEnabled ? Math.min(20, Math.max(0, Number(s.bmRadius) || 0)) : 6;
            const lmCol = s.bmEnabled ? safeCssColor(s.bmLastMoveColor, "#f6f669") : "#f6f669";
            const lmOp = s.bmEnabled ? Math.min(1, Math.max(0, (Number(s.bmLastMoveOpacity) ?? 50) / 100)) : 0.4;
            const chkCol = s.bmEnabled ? safeCssColor(s.bmCheckColor, "#e63946") : "#e63946";
            const coordCol = s.bmEnabled ? safeCssColor(s.bmCoordsColor, "#a0aec0") : "#cbd5e1";
            const showCoords = !compact && (!s.bmEnabled || s.bmCoordsMode !== "hide");
            const bevel = s.bmEnabled ? Math.max(0, Number(s.bmTileBevel) || 0) : 0;
            const bFilter = s.bmEnabled
                ? `brightness(${Number(s.bmBrightness ?? 100)}%) contrast(${Number(s.bmContrast ?? 100)}%) saturate(${Number(s.bmSaturate ?? 100)}%)`
                : "none";
            const hl = safeCssColor(s.highlightColor, "#58a6ff");
            const arrowW = Math.min(14, Math.max(2.5, (Number(s.arrowWidth) || 15) * 0.28));
            const arrowOp = Math.min(1, Math.max(0.2, Number(s.arrowOpacity) || 0.85));
            const outW = Math.min(6, Math.max(1, Number(s.outlineWidth) || 2));

            const sqs = [];
            for (let r = 8; r >= 1; r--) {
                for (let f = 0; f < 8; f++) {
                    const fileChar = String.fromCharCode(97 + f);
                    const key = `${fileChar}${r}`;
                    const isLight = (r + f) % 2 === 1;
                    const bg = isLight ? light : dark;
                    const isLast = key === "e2" || key === "e4";
                    const isChk = key === "e8" && s.bmEnabled && s.bmCheckColor;
                    const piece = SAMPLE_BOARD_PIECES[key];
                    const isDef = showOverlays && s.showDefenseBoxes && (key === "c4" || key === "f3");
                    const isThreatBox = showOverlays && s.showDefenseBoxes && key === "d5";
                    const bevelCss = bevel > 0 ? `box-shadow:inset 0 1px 0 rgba(255,255,255,${(bevel / 350).toFixed(3)}), inset 0 -1px 0 rgba(0,0,0,${(bevel / 280).toFixed(3)});` : "";
                    sqs.push(`
                        <div class="cpv-sq" style="background:${bg};background-image:${texCss};${bevelCss}">
                            ${isLast ? `<div style="position:absolute;inset:0;background:${lmCol};opacity:${lmOp.toFixed(2)};pointer-events:none;"></div>` : ""}
                            ${isChk ? `<div style="position:absolute;inset:0;background:radial-gradient(circle, ${chkCol}99 0%, transparent 72%);pointer-events:none;"></div>` : ""}
                            ${isDef ? `<div style="position:absolute;inset:2px;border:2px solid #3fb950;border-radius:3px;background:rgba(63,185,80,0.16);pointer-events:none;"></div>` : ""}
                            ${isThreatBox ? `<div style="position:absolute;inset:2px;border:2px solid #f85149;border-radius:3px;background:rgba(248,81,73,0.18);pointer-events:none;"></div>` : ""}
                            ${showOverlays && s.visualType === "outline" && (key === "f3" || key === "g5") ? `<div style="position:absolute;inset:1px;border:${outW}px solid ${hl};border-radius:3px;opacity:${arrowOp.toFixed(2)};pointer-events:none;z-index:4;"></div>` : ""}
                            ${showCoords && f === 0 ? `<span class="cpv-coord-r" style="color:${coordCol};">${r}</span>` : ""}
                            ${showCoords && r === 1 ? `<span class="cpv-coord-f" style="color:${coordCol};">${fileChar}</span>` : ""}
                            ${piece ? `<div class="cpv-piece">${stylePieceSvg(piece, s)}</div>` : ""}
                        </div>
                    `);
                }
            }

            const svgArrows = [];
            if (showOverlays) {
                const pt = (sq) => {
                    const x = (sq.charCodeAt(0) - 97 + 0.5) * 12.5;
                    const y = (8 - parseInt(sq[1], 10) + 0.5) * 12.5;
                    return [x, y];
                };
                const addArrow = (from, to, col, w, op, badge = null) => {
                    const [x1, y1] = pt(from);
                    const [x2, y2] = pt(to);
                    const dx = x2 - x1, dy = y2 - y1;
                    const len = Math.hypot(dx, dy) || 1;
                    const ux = dx / len, uy = dy / len;
                    const ex = x2 - ux * 3.8, ey = y2 - uy * 3.8;
                    const hx = x2, hy = y2;
                    const px = -uy * (w * 1.15), py = ux * (w * 1.15);
                    const bx = ex - ux * 0.4, by = ey - uy * 0.4;
                    svgArrows.push(`<line x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}" stroke="${col}" stroke-width="${w}" stroke-linecap="round" opacity="${op}"/>`);
                    svgArrows.push(`<polygon points="${hx},${hy} ${ex + px},${ey + py} ${ex - px},${ey - py}" fill="${col}" opacity="${op}"/>`);
                    if (badge) {
                        svgArrows.push(`<circle cx="${x2 - 2}" cy="${y2 - 2}" r="4.5" fill="${badge.bg}" stroke="#fff" stroke-width="0.9"/>`);
                        svgArrows.push(`<text x="${x2 - 2}" y="${y2 - 0.5}" text-anchor="middle" fill="#fff" font-size="4.4" font-weight="900">${escapeHtml(badge.txt)}</text>`);
                    }
                };
                if (s.visualType === "arrow" || s.visualType === "nativeArrow") {
                    const col = s.visualType === "nativeArrow" ? "#3fb950" : hl;
                    const mbMode = s.multiBestBadgeMode || "both";
                    const badge1 = s.showMultiBest ? { bg: "#81b64c", txt: mbMode === "rank" ? "1" : "★" } : null;
                    addArrow("f3", "g5", col, arrowW * 0.6, arrowOp, badge1);
                }
                if (s.showMultiBest) {
                    const cnt = Math.min(5, Math.max(1, parseInt(s.multiBestCount, 10) || 3));
                    const mbMode = s.multiBestBadgeMode || "both";
                    if (cnt >= 2) addArrow("c4", "f7", "#38bdf8", arrowW * 0.46, 0.78, { bg: "#0ea5e9", txt: mbMode === "rank" ? "2" : "!" });
                    if (cnt >= 3) addArrow("d2", "d4", "#f59e0b", arrowW * 0.4, 0.72, { bg: "#d97706", txt: mbMode === "rank" ? "3" : "✓" });
                    if (cnt >= 4) addArrow("e1", "g1", "#a855f7", arrowW * 0.35, 0.66, { bg: "#7c3aed", txt: "4" });
                    if (cnt >= 5) addArrow("c3", "d5", "#ec4899", arrowW * 0.32, 0.6, { bg: "#db2777", txt: "5" });
                }
                if (s.showPVArrows) {
                    const pStart = safeCssColor(s.pvStartColor, "#ffff00");
                    const pEnd = safeCssColor(s.pvEndColor, "#ff0000");
                    addArrow("g5", "f7", pStart, arrowW * 0.38, 0.72);
                    addArrow("e8", "f7", pEnd, arrowW * 0.34, 0.66);
                }
                if (s.showThreatArrows) {
                    addArrow("d5", "e4", "#f85149", arrowW * 0.38, 0.85);
                }
                if (s.showPinOverlays) {
                    svgArrows.push(`<line x1="56.25" y1="6.25" x2="31.25" y2="56.25" stroke="#c084fc" stroke-width="1.8" stroke-dasharray="3 2" opacity="0.9"/>`);
                    svgArrows.push(`<circle cx="31.25" cy="56.25" r="4.2" fill="#9333ea" stroke="#e9d5ff" stroke-width="0.9"/>`);
                    svgArrows.push(`<text x="31.25" y="57.7" text-anchor="middle" fill="#fff" font-size="4.4" font-weight="900">P</text>`);
                }
            }

            const evalBar = (showOverlays && s.showEvalBar && !compact)
                ? `<div class="cpv-eval-bar"><div class="cpv-eval-fill"></div><span>+1.4</span></div>`
                : "";
            const ghostTag = (showOverlays && s.showGhostBoard && !compact)
                ? `<span class="cpv-ghost-chip">Ghost ${((Number(s.ghostBoardPlies) || 4) / 2).toFixed(1)}m · ${Math.round((Number(s.ghostBoardOpacity) || 0.65) * 100)}%</span>`
                : "";

            return `
                <div class="cpv-board-shell">
                    ${evalBar}
                    <div class="cpv-board-wrap" style="border:${bw}px solid ${bc};border-radius:${rad}px;filter:${bFilter};">
                        <div class="cpv-board">${sqs.join("")}</div>
                        ${svgArrows.length ? `<svg class="cpv-board-svg" viewBox="0 0 100 100" preserveAspectRatio="none">${svgArrows.join("")}</svg>` : ""}
                        ${ghostTag}
                    </div>
                </div>
            `;
        }

        function renderCursorPreview(s) {
            const col = safeCssColor(s.mmColor, "#ffffff");
            const strk = safeCssColor(s.mmStroke, "#0d1117");
            const sz = Math.min(40, Math.max(10, Number(s.mmSize) || 20));
            const op = Math.min(1, Math.max(0, (Number(s.mmOpacity ?? 100)) / 100));
            const rCol = safeCssColor(s.mmRingColor, "#58a6ff");
            const rSz = Math.min(36, Math.max(10, Number(s.mmRingSize) || 18));
            const tCol = safeCssColor(s.mmTrailColor, "#58a6ff");
            const tW = Math.min(12, Math.max(2, Number(s.mmTrailWidth) || 4));
            const shape = s.mmShape || "arrow";

            let glyph = "";
            if (shape === "crosshair") glyph = `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24"><circle cx="12" cy="12" r="7" fill="none" stroke="${strk}" stroke-width="3"/><circle cx="12" cy="12" r="7" fill="none" stroke="${col}" stroke-width="1.6"/><line x1="12" y1="2" x2="12" y2="22" stroke="${col}" stroke-width="1.6"/><line x1="2" y1="12" x2="22" y2="12" stroke="${col}" stroke-width="1.6"/></svg>`;
            else if (shape === "dot") glyph = `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24"><circle cx="12" cy="12" r="7" fill="${col}" stroke="${strk}" stroke-width="2.2"/></svg>`;
            else if (shape === "ring") glyph = `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="${strk}" stroke-width="4"/><circle cx="12" cy="12" r="8" fill="none" stroke="${col}" stroke-width="2"/></svg>`;
            else if (shape === "hand") glyph = `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24"><path d="M9 11V5a1.5 1.5 0 0 1 3 0v5m0-3a1.5 1.5 0 0 1 3 0v3m0-2a1.5 1.5 0 0 1 3 0v5c0 4-2.5 7-6.5 7S5 17.5 5 14v-3a1.5 1.5 0 0 1 3 0v1" fill="${col}" stroke="${strk}" stroke-width="1.8"/></svg>`;
            else if (shape === "hidden") glyph = `<span style="font-size:10px;font-family:monospace;color:var(--bot-t-sec);padding:2px 6px;border:1px dashed var(--bot-b);border-radius:4px;">hidden</span>`;
            else glyph = `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24"><path d="M4 2l15 10-6.8 1.2L15.6 20l-2.8 1.3-3.4-6.9L4 18.8z" fill="${col}" stroke="${strk}" stroke-width="1.6" stroke-linejoin="round"/></svg>`;

            const arc = Number(s.mmArcMult ?? 1.05);
            const zig = Number(s.mmZigZag ?? 0);
            const handDir = s.mmHandedness === "left" ? -1 : (s.mmHandedness === "neutral" ? 0 : 1);
            const cpY = 48 - handDir * arc * 26;
            const midPath = zig > 0
                ? `M 16 58 Q 62 ${cpY - zig * 0.25}, 115 ${46 + zig * 0.22} T 218 28`
                : `M 16 58 Q 112 ${cpY}, 218 28`;

            const trailEl = s.mmTrailEnabled
                ? (s.mmTrailStyle === "ribbon"
                    ? `<path d="${midPath}" fill="none" stroke="${tCol}" stroke-width="${Math.max(1.5, tW * 0.7)}" stroke-linecap="round" opacity="0.65"/>`
                    : `<path d="${midPath}" fill="none" stroke="${tCol}" stroke-width="${Math.max(1.5, tW * 0.55)}" stroke-dasharray="${s.mmTrailStyle === "sparks" ? "2 6" : "1 7"}" stroke-linecap="round" opacity="0.78"/>`)
                : "";

            return `
                <div class="cpv-cursor-stage">
                    <svg viewBox="0 0 240 80" class="cpv-cursor-svg">
                        <path d="${midPath}" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="1.4" stroke-dasharray="4 3"/>
                        ${trailEl}
                        <circle cx="16" cy="58" r="4" fill="#3fb950" opacity="0.8"/>
                        ${s.mmClickRipple ? `<circle cx="218" cy="28" r="14" fill="none" stroke="${rCol}" stroke-width="1.5" opacity="0.55"/>` : ""}
                        ${s.mmRingEnabled ? `<circle cx="218" cy="28" r="${(rSz * 0.55).toFixed(1)}" fill="none" stroke="${rCol}" stroke-width="2"/>` : ""}
                    </svg>
                    <div class="cpv-cursor-glyph" style="opacity:${op.toFixed(2)};">${glyph}</div>
                    <div class="cpv-cursor-meta">${escapeHtml(shape)} · ${sz}px · ${Math.round(op * 100)}% · ${Number(s.mmSpeedMult ?? 1).toFixed(2)}x · ${escapeHtml(s.mmHandedness || "right")}</div>
                </div>
            `;
        }

        function renderSiteWireframe(siteKey, curL, nextL, activeMode) {
            const L = activeMode === "current" ? curL : nextL;
            const label = siteKey === "cg" ? "Lichess" : "Chess.com";
            const vw = 1280, vh = 720;
            const boxFromLayout = (lay, kind) => {
                if (kind === "panel") {
                    if (lay.isMini) return { x: lay.pX !== "auto" ? Number(lay.pX) : vw - 332, y: Number(lay.pY) || 12, w: 320, h: 42, lbl: "Mini HUD" };
                    const w = parseInt(lay.panelW_double, 10) || 560;
                    const h = lay.panelH_double === "auto" ? 480 : (parseInt(lay.panelH_double, 10) || 480);
                    const pos = lay.menuPosition || "top-right";
                    let x = vw - w - 12, y = 12;
                    if (pos === "custom") {
                        x = lay.pX === "auto" ? vw - w - 12 : Number(lay.pX) || 12;
                        y = Number(lay.pY) || 12;
                    } else {
                        const ox = Number(lay[`panelOffsetX_${pos}`]);
                        const oy = Number(lay[`panelOffsetY_${pos}`]);
                        const ex = Number.isFinite(ox) ? ox : 12;
                        const ey = Number.isFinite(oy) ? oy : 12;
                        x = pos.includes("right") ? vw - w - ex : ex;
                        y = pos.includes("bottom") ? vh - h - ey : ey;
                    }
                    return { x: Math.max(0, Math.min(vw - 80, x)), y: Math.max(0, Math.min(vh - 60, y)), w: Math.min(vw - 16, w), h: Math.min(vh - 16, h), lbl: `Panel (${pos})` };
                }
                const tw = parseInt(lay.tallyW, 10) || 276;
                const th = lay.tallyH === "auto" ? 310 : (parseInt(lay.tallyH, 10) || 310);
                const tx = lay.tallyX === "auto" ? vw - 340 - tw : Number(lay.tallyX) || 12;
                const ty = Number(lay.tallyY) || 64;
                return { x: Math.max(0, Math.min(vw - 60, tx)), y: Math.max(0, Math.min(vh - 50, ty)), w: Math.min(vw - 16, tw), h: Math.min(vh - 16, th), lbl: "Report" };
            };
            const toPct = (b) => `left:${(b.x / vw * 100).toFixed(1)}%;top:${(b.y / vh * 100).toFixed(1)}%;width:${(b.w / vw * 100).toFixed(1)}%;height:${(b.h / vh * 100).toFixed(1)}%;`;
            const curP = boxFromLayout(curL, "panel");
            const nextP = boxFromLayout(nextL, "panel");
            const curT = boxFromLayout(curL, "tally");
            const nextT = boxFromLayout(nextL, "tally");
            const pChanged = JSON.stringify(curP) !== JSON.stringify(nextP);
            const tChanged = JSON.stringify(curT) !== JSON.stringify(nextT);
            const pShow = activeMode === "current" ? curP : nextP;
            const tShow = activeMode === "current" ? curT : nextT;

            return `
                <div class="cpv-wf-card">
                    <div class="cpv-wf-head">
                        <strong>${label}</strong>
                        <span>${escapeHtml(L.menuPosition)} · ${L.isMini ? "Mini HUD" : `${escapeHtml(L.panelW_double)} × ${escapeHtml(L.panelH_double)}`}</span>
                    </div>
                    <div class="cpv-wf-screen">
                        <div class="cpv-wf-board"></div>
                        ${pChanged && activeMode === "new" ? `<div class="cpv-wf-ghost" style="${toPct(curP)}"></div>` : ""}
                        <div class="cpv-wf-panel ${pChanged ? "cpv-wf-chg" : ""}" style="${toPct(pShow)}"><span>${escapeHtml(pShow.lbl)}</span></div>
                        ${tChanged && activeMode === "new" ? `<div class="cpv-wf-ghost" style="${toPct(curT)}"></div>` : ""}
                        <div class="cpv-wf-tally ${tChanged ? "cpv-wf-chg" : ""}" style="${toPct(tShow)}"><span>Report</span></div>
                    </div>
                </div>
            `;
        }

        function openConfigPreview({ overlayEl, modalEl, pendingCfg, onApply, onCancel }) {
            if (!overlayEl || !modalEl || !pendingCfg) return;
            const { fileName, parsed, diffs } = pendingCfg;
            const snaps = buildSnapshots(parsed);

            const changedGeneral = new Map();
            const changedModels = new Map();
            const changedLayout = new Map();
            for (const d of diffs) {
                if (d.scope === "general") changedGeneral.set(d.key, d);
                else if (d.scope === "model") changedModels.set(`${d.modelId}:${d.key}`, d);
                else if (d.scope === "layout") changedLayout.set(`${d.site}:${d.key}`, d);
            }

            const tabCount = (tab) => {
                if (tab === "overview" || tab === "all") return diffs.length;
                if (tab === "local") {
                    let n = 0;
                    for (const k of changedGeneral.keys()) if (TAB_KEYS.local.has(k)) n++;
                    return n + changedModels.size;
                }
                if (tab === "layout") {
                    let n = 0;
                    for (const k of changedGeneral.keys()) if (TAB_KEYS.layout.has(k)) n++;
                    return n + changedLayout.size;
                }
                const set = TAB_KEYS[tab];
                if (!set) return 0;
                let n = 0;
                for (const k of changedGeneral.keys()) if (set.has(k)) n++;
                return n;
            };

            const uiState = {
                tab: diffs.length ? "overview" : "main",
                mode: "new",
                highlight: true,
                changedOnly: true,
                filter: ""
            };

            const TABS = [
                ["overview", "Overview"],
                ["main", "Main Panel"],
                ["visuals", "Visuals"],
                ["studio", "Studio"],
                ["local", "Local & Models"],
                ["adv", "Advanced UI"],
                ["openings", "Openings & Grades"],
                ["layout", "Layout & Audio"],
                ["all", "All Changes"]
            ];

            const isChg = (key) => changedGeneral.has(key);
            const chgCls = (key) => (uiState.highlight && isChg(key)) ? " cpv-chg" : "";
            const chgPill = (key) => {
                const d = changedGeneral.get(key);
                if (!d) return "";
                if (d.recordDiff) return `<span class="cpv-delta">${d.recordDiff.length} modified</span>`;
                return `<span class="cpv-delta">${fmtValHtml(d.before)} <b>→</b> ${fmtValHtml(d.after)}</span>`;
            };
            const kvRow = (label, key, valueHtml, extraCls = "") => `
                <div class="cpv-row${chgCls(key)}${extraCls ? " " + extraCls : ""}">
                    <div class="cpv-row-top">
                        <span class="cpv-row-lbl">${escapeHtml(label)}</span>
                        <span class="cpv-row-val">${valueHtml}</span>
                    </div>
                    ${isChg(key) && uiState.highlight ? chgPill(key) : ""}
                </div>
            `;
            const swRow = (label, key, s) => kvRow(label, key, `<span class="cpv-sw ${s[key] ? "on" : ""}"><span></span></span>`);
            const selRow = (label, key, s) => kvRow(label, key, `<span class="cpv-sel-val">${escapeHtml(String(s[key] ?? ""))}</span>`);
            const numRow = (label, key, s, unit = "") => kvRow(label, key, `<span class="cpv-num-val">${escapeHtml(String(s[key] ?? 0))}${escapeHtml(unit)}</span>`);
            const colRow = (label, key, s) => kvRow(label, key, `<span class="cpv-col-val"><span class="cpv-swatch" style="background:${safeCssColor(s[key])};"></span>${escapeHtml(String(s[key] || ""))}</span>`);
            const rngRow = (label, key, s, min, max, unit = "") => {
                const v = Number(s[key] ?? min);
                const pct = Math.min(100, Math.max(0, ((v - min) / Math.max(0.0001, max - min)) * 100));
                return kvRow(label, key, `<span class="cpv-rng"><span class="cpv-rng-track"><span class="cpv-rng-fill" style="width:${pct.toFixed(1)}%;"></span></span><span>${escapeHtml(String(v))}${escapeHtml(unit)}</span></span>`);
            };

            const renderOverview = (cur, nxt, active) => {
                const themeCur = computeThemeCssVars(cur.settings);
                const themeNxt = computeThemeCssVars(nxt.settings);
                const cats = TABS.filter(([id]) => id !== "overview" && id !== "all").map(([id, lbl]) => {
                    const c = tabCount(id);
                    return `
                        <button type="button" class="cpv-ov-card ${c > 0 ? "has-chg" : ""}" data-cpv-jump="${id}">
                            <span class="cpv-ov-title">${escapeHtml(lbl)}</span>
                            <span class="cpv-ov-count">${c > 0 ? `${c} change${c === 1 ? "" : "s"}` : "No changes"}</span>
                        </button>
                    `;
                }).join("");
                const swPair = (label, key) => `
                    <div class="cpv-theme-cmp-row">
                        <span>${escapeHtml(label)}</span>
                        <span class="cpv-theme-cmp-vals">
                            <span><i class="cpv-swatch" style="background:${safeCssColor(cur.settings[key])};"></i>${escapeHtml(String(cur.settings[key] || ""))}</span>
                            <b>→</b>
                            <span><i class="cpv-swatch" style="background:${safeCssColor(nxt.settings[key])};"></i>${escapeHtml(String(nxt.settings[key] || ""))}</span>
                        </span>
                    </div>
                `;
                return `
                    <div class="cpv-ov-grid">
                        <div class="cpv-ov-left">
                            <div class="cpv-section-h">Changes by UI Surface</div>
                            <div class="cpv-ov-cards">${cats}</div>
                            <div class="cpv-section-h" style="margin-top:8px;">Visual Signature (Current → New)</div>
                            <div class="cpv-card">
                                ${swPair("Theme Background", "themeBg")}
                                ${swPair("Primary Color", "themePrimary")}
                                ${swPair("Adv Accent", "advAccentColor")}
                                ${swPair("Highlight Color", "highlightColor")}
                                ${swPair("Piece White / Black", "pmWhiteFill")}
                                ${swPair("Board Light / Dark", "bmLightColor")}
                            </div>
                        </div>
                        <div class="cpv-ov-right">
                            <div class="cpv-section-h">Live Preview Snapshot (${uiState.mode === "new" ? "NEW" : "CURRENT"})</div>
                            <div class="cpv-ov-board-box">${renderMiniBoard(active.settings, { showOverlays: true })}</div>
                            <div class="cpv-card cpv-mini-theme-pair">
                                <div class="cpv-mini-theme" ${themeCur.attrs} style="${themeCur.style}">
                                    <div class="cpv-mt-hdr"><span>Current</span><span class="cpv-score-pill">+0.8</span></div>
                                    <div class="cpv-mt-body">${escapeHtml(cur.settings.panelLayout)} · ${escapeHtml(cur.settings.uiPreset)} · ${escapeHtml(cur.settings.advCardStyle)}</div>
                                </div>
                                <div class="cpv-mini-theme" ${themeNxt.attrs} style="${themeNxt.style}">
                                    <div class="cpv-mt-hdr"><span>New Config</span><span class="cpv-score-pill">+0.8</span></div>
                                    <div class="cpv-mt-body">${escapeHtml(nxt.settings.panelLayout)} · ${escapeHtml(nxt.settings.uiPreset)} · ${escapeHtml(nxt.settings.advCardStyle)}</div>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            };

            const renderMainPanel = (active) => {
                const s = active.settings;
                const th = computeThemeCssVars(s);
                const hm = s.hiddenPanelItems || {};
                const hidCls = (id) => hm[id] ? " cpv-item-hidden" : "";
                const hidTag = (id) => hm[id] ? `<span class="cpv-hid-badge">HIDDEN</span>` : "";
                const opOnCount = OPENING_CATALOG.reduce((acc, op) => {
                    const tg = s.openingToggles?.[op.id];
                    return { w: acc.w + (!tg || tg.w !== false ? 1 : 0), b: acc.b + (!tg || tg.b !== false ? 1 : 0) };
                }, { w: 0, b: 0 });
                return `
                    <div class="cpv-stage-wrap">
                        <div class="cpv-mock-panel" ${th.attrs} style="${th.style};opacity:var(--cpv-op);">
                            <div class="cpv-mp-hdr">
                                <div style="display:flex;align-items:center;gap:6px;">
                                    <span class="cpv-live-dot"></span>
                                    <span class="cpv-icon-box">▼</span>
                                    <span class="cpv-ver-pill${hidCls("verBadge")}">${escapeHtml(parsed.meta?.version || getScriptVersion())}${hidTag("verBadge")}</span>
                                </div>
                                <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end;">
                                    <span class="cpv-hdr-btn">Visuals</span>
                                    <span class="cpv-hdr-btn${hidCls("hdrStudio")}">Studio${hidTag("hdrStudio")}</span>
                                    <span class="cpv-hdr-btn${hidCls("hdrHistory")}">Hist${hidTag("hdrHistory")}</span>
                                    <span class="cpv-hdr-btn${hidCls("hdrMusic")}">Mus${hidTag("hdrMusic")}</span>
                                    <span class="cpv-hdr-btn${hidCls("hdrLang")}">${escapeHtml((s.language || "en").toUpperCase())}${hidTag("hdrLang")}</span>
                                    <span class="cpv-hdr-btn${hidCls("hdrDiscord")}">DC${hidTag("hdrDiscord")}</span>
                                </div>
                            </div>
                            <div class="cpv-mp-body">
                                <div class="cpv-mp-heroes">
                                    <div class="cpv-hero${hidCls("bestMoveCard")}"><span>BEST MOVE ${hidTag("bestMoveCard")}</span><strong>Ng5</strong></div>
                                    <div class="cpv-hero${hidCls("liveEvalCard")}"><span>LIVE EVAL ${hidTag("liveEvalCard")}</span><strong class="cpv-score-pill">+1.4</strong></div>
                                </div>
                                <div class="cpv-mp-cols">
                                    <div class="cpv-mp-col">
                                        <div class="cpv-section-h">Engine Mode</div>
                                        ${selRow("Engine Mode", "engineMode", s)}
                                        ${swRow("Auto-Switch", "autoFallback", s)}
                                        ${swRow("Auto-Analyze", "autoRun", s)}
                                        ${selRow("Engine Focus", "engineFocus", s)}
                                        ${selRow("Maia-3 Human Focus", "maiaFocus", s)}
                                        ${rngRow("Focus Attack", "focusAttack", s, 0, 100)}
                                        ${rngRow("Focus Safety", "focusSafety", s, 0, 100)}
                                        ${rngRow("Focus Simplify", "focusSimplify", s, 0, 100)}
                                        ${rngRow("Max Risk (cp)", "focusTolerance", s, 10, 100)}
                                        ${swRow("Auto-Skill", "autoSkill", s)}
                                        ${swRow("Fatigue", "autoSkillFatigue", s)}
                                        ${rngRow("Endurance", "autoSkillEndurance", s, 0, 100, "%")}
                                        ${kvRow("Auto-Skill Clock", "autoSkillTcMin", `<span>${s.autoSkillTcMin ?? 1}m ${s.autoSkillTcSec ?? 0}s + ${s.autoSkillTcIncMin ?? 0}m ${s.autoSkillTcIncSec ?? 0}s</span>`)}
                                        ${kvRow("Auto-Skill Elo", "autoSkillAvg", `<span>${s.autoSkillMin} – <b>${s.autoSkillAvg}</b> – ${s.autoSkillMax}</span>`)}
                                        ${swRow("Opening Book", "openingBook", s)}
                                        ${swRow("Force Selected Opening", "forceOpening", s)}
                                        ${kvRow("Openings", "openingToggles", `<span>${opOnCount.w}W / ${opOnCount.b}B</span>`)}
                                        ${swRow("Insuff. Draw Aim", "playInsufficientDraw", s)}
                                        ${swRow("Move Grading", "moveGrading", s)}
                                        ${swRow("Move Explainer", "showMoveExplainer", s)}
                                        ${numRow("Grading Depth", "gradeDepth", s)}
                                        ${selRow("Grading Order", "gradeOrder", s)}
                                        ${selRow("Grade Display", "gradeDisplay", s)}
                                        ${selRow("Grading Engine", "gradeEngine", s)}
                                        ${swRow("Blunder Guard", "blunderGuard", s)}
                                        ${swRow("Evaluation Bar", "showEvalBar", s)}
                                        ${swRow("Move Audio (TTS)", "moveAudio", s)}
                                        ${selRow("Speak Mode", "moveAudioMode", s)}
                                        ${selRow("Audio Style", "moveAudioStyle", s)}
                                        ${rngRow("Audio Speed", "moveAudioRate", s, 0.7, 1.6, "x")}
                                        ${rngRow("Audio Volume", "moveAudioVolume", s, 0.1, 1.0)}
                                    </div>
                                    <div class="cpv-mp-col">
                                        <div class="cpv-section-h">Features</div>
                                        ${swRow("Auto-Move", "autoMove", s)}
                                        ${kvRow("Auto-Move Key", "autoMoveKeybind", `<span class="cpv-kbd">${escapeHtml(s.autoMoveKeybind || "None")}</span>`)}
                                        ${kvRow("Manual Move Key", "moveKeybind", `<span class="cpv-kbd">${escapeHtml(s.moveKeybind || "None")}</span>`)}
                                        ${swRow("Simulate Mouse", "simulateMouse", s)}
                                        ${swRow("Thinking Markings", "simThinkMarkings", s)}
                                        ${swRow("Profile Curiosity", "simCuriosity", s)}
                                        ${swRow("Premove", "autoPremove", s)}
                                        ${swRow("Premove Scramble Only", "premoveScrambleOnly", s)}
                                        ${swRow("Piece Hovering", "autoHover", s)}
                                        ${swRow("Human Timing", "humanMode", s)}
                                        ${selRow("Human Profile", "humanPreset", s)}
                                        ${rngRow("Time Scale", "humanTimeScale", s, 0.25, 2.5, "x")}
                                        ${rngRow("Skill Reduction", "skillReduction", s, 0, 100, "%")}
                                        ${kvRow("Delay Window", "minDelay", `<span>${s.minDelay}s – ${s.maxDelay}s</span>`)}
                                        ${swRow("Scramble Mode", "scrambleMode", s)}
                                        ${numRow("Scramble Below (s)", "scrambleThresholdSec", s, "s")}
                                        ${kvRow("Scramble Speed", "scrambleMinDelay", `<span>${s.scrambleMinDelay}s – ${s.scrambleMaxDelay}s</span>`)}
                                        ${selRow("Scramble Style", "scramblePremoveMode", s)}
                                        ${swRow("Flag Opponent", "flagOppMode", s)}
                                        ${numRow("Flag Below (s)", "flagOppThresholdSec", s, "s")}
                                        ${kvRow("Flag Spam Speed", "flagOppMinDelay", `<span>${s.flagOppMinDelay}s – ${s.flagOppMaxDelay}s</span>`)}
                                        ${swRow("Auto-Queue", "autoQueue", s)}
                                        ${swRow("Human Delay", "autoQueueHumanDelay", s)}
                                        ${kvRow("Queue Delay", "autoQueueMinDelay", `<span>${s.autoQueueMinDelay}s – ${s.autoQueueMaxDelay}s</span>`)}
                                        ${numRow("Stop After (games)", "autoQueueMaxGames", s)}
                                        ${swRow("Auto-Rematch", "autoRematch", s)}
                                        ${selRow("Rematch Mode", "autoRematchMode", s)}
                                        ${numRow("Rematch Delay", "autoRematchDelay", s, "s")}
                                        ${rngRow("Decline Chance", "autoRematchDeclineChance", s, 0, 100, "%")}
                                        ${swRow("Auto-Abort Low Games", "autoAbortLowGames", s)}
                                        ${numRow("Min Games Threshold", "autoAbortMinGames", s)}
                                        ${swRow("Auto-Draw (Unwinnable)", "autoDrawEnabled", s)}
                                        ${swRow("Advanced Visuals", "streamerMode", s)}
                                        ${selRow("Privacy Style", "streamerStyle", s)}
                                        ${selRow("Realistic Mouse", "streamerMousePreset", s)}
                                        ${swRow("Hide Overlays", "streamerHideOverlays", s)}
                                        ${kvRow("Toggle UI Key", "uiKeybind", `<span class="cpv-kbd">${escapeHtml(s.uiKeybind || "Alt+H")}</span>`)}
                                    </div>
                                </div>
                                <div class="cpv-mp-actions">
                                    <div class="cpv-mp-btn primary${hidCls("analyzeBtn")}">Analyze Position ${hidTag("analyzeBtn")}</div>
                                    <div class="cpv-mp-btn${hidCls("localBtn")}">Local Engines ${hidTag("localBtn")}</div>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            };

            const renderVisuals = (active) => {
                const s = active.settings;
                return `
                    <div class="cpv-two-col">
                        <div class="cpv-col">
                            <div class="cpv-section-h">Live Board &amp; Overlay Preview</div>
                            ${renderMiniBoard(s, { showOverlays: true })}
                            <div class="cpv-card">
                                <div class="cpv-section-h">Highlight Color</div>
                                ${colRow("Highlight Color", "highlightColor", s)}
                                ${colRow("PV Start Color", "pvStartColor", s)}
                                ${colRow("PV End Color", "pvEndColor", s)}
                                ${swRow("PV Custom Gradient", "pvCustomGradient", s)}
                                ${numRow("PV Depth", "pvDepth", s)}
                            </div>
                        </div>
                        <div class="cpv-col">
                            <div class="cpv-card">
                                <div class="cpv-section-h">Board Highlights</div>
                                ${selRow("Style Mode", "visualType", s)}
                                ${rngRow("Outline Width", "outlineWidth", s, 1, 6, "px")}
                                ${swRow("Show Best Line (PV)", "showPVArrows", s)}
                                ${swRow("Show Multi-Best", "showMultiBest", s)}
                                ${rngRow("Multi-Best Count", "multiBestCount", s, 1, 5)}
                                ${selRow("Arrow Labels", "multiBestBadgeMode", s)}
                                ${swRow("Hover Ghost Board", "showGhostBoard", s)}
                                ${rngRow("Ghost Lookahead", "ghostBoardPlies", s, 2, 6, " plies")}
                                ${rngRow("Ghost Opacity", "ghostBoardOpacity", s, 0.25, 0.9)}
                                ${swRow("Suggested Premove Arrow", "showPremoveSuggestion", s)}
                                ${rngRow("Arrow Width", "arrowWidth", s, 8, 45)}
                                ${rngRow("Arrow Opacity", "arrowOpacity", s, 0.2, 1)}
                                ${rngRow("Fade Duration", "visualDuration", s, 0, 5, "s")}
                                ${swRow("Smooth Fade Out", "visualFadeOut", s)}
                                ${swRow("Persist Until Move", "highlightPersist", s)}
                            </div>
                            <div class="cpv-card">
                                <div class="cpv-section-h">Tactical Overlays &amp; Appearance</div>
                                ${selRow("Highlight Side", "pieceDefenseSide", s)}
                                ${swRow("Defense Boxes", "showDefenseBoxes", s)}
                                ${swRow("Threat Arrows", "showThreatArrows", s)}
                                ${swRow("Pin Rays & Badges", "showPinOverlays", s)}
                                ${selRow("Pin Scope", "pinScope", s)}
                                ${selRow("Panel Format", "panelLayout", s)}
                                ${swRow("Compact Height", "compactMode", s)}
                                ${swRow("Panic Hides Overlays", "panicHideOverlays", s)}
                                ${selRow("Menu Animations", "menuAnimationLevel", s)}
                                ${rngRow("Glass Opacity", "menuOpacity", s, 0.2, 1)}
                                ${selRow("Fake Title", "fakeTitle", s)}
                                ${selRow("Fake Badge", "fakeMembership", s)}
                                ${kvRow("Display Name", "streamerFakeName", `<span>${escapeHtml(s.streamerFakeName || "(real)")}</span>`)}
                                ${selRow("Country Flag", "streamerFakeCountry", s)}
                                ${kvRow("Fake Avatar", "streamerFakeAvatar", `<span>${s.streamerFakeAvatar ? "Custom" : "(real)"}</span>`)}
                            </div>
                        </div>
                    </div>
                `;
            };

            const renderStudio = (active) => {
                const s = active.settings;
                const pLbl = PIECE_PRESETS[s.pmPreset]?.label || s.pmPreset;
                const bLbl = BOARD_PRESETS[s.bmPreset]?.label || s.bmPreset;
                const mLbl = MOUSE_PRESETS[s.mmPreset]?.label || s.mmPreset;
                const sLbl = SOUND_PACKS.find((p) => p.id === s.smPack)?.label || s.smPack;
                return `
                    <div class="cpv-two-col">
                        <div class="cpv-col">
                            <div class="cpv-section-h">Live Board &amp; Pieces (${escapeHtml(bLbl)} / ${escapeHtml(pLbl)})</div>
                            ${renderMiniBoard(s, { showOverlays: false })}
                            <div class="cpv-card">
                                <div class="cpv-section-h">Pieces</div>
                                ${swRow("Enable Custom Pieces", "pmEnabled", s)}
                                ${kvRow("Preset", "pmPreset", `<span>${escapeHtml(pLbl)}</span>`)}
                                ${selRow("Render Style", "pmStyle", s)}
                                ${colRow("White Fill", "pmWhiteFill", s)}
                                ${colRow("White Stroke", "pmWhiteStroke", s)}
                                ${colRow("Black Fill", "pmBlackFill", s)}
                                ${colRow("Black Stroke", "pmBlackStroke", s)}
                                ${rngRow("Scale", "pmScale", s, 65, 115, "%")}
                                ${rngRow("White Opacity", "pmWhiteOpacity", s, 20, 100, "%")}
                                ${rngRow("Black Opacity", "pmBlackOpacity", s, 20, 100, "%")}
                                ${rngRow("Shadow Blur", "pmShadowBlur", s, 0, 20, "px")}
                                ${colRow("Shadow Color", "pmShadowColor", s)}
                                ${rngRow("White Glow", "pmWhiteGlow", s, 0, 16)}
                                ${rngRow("Black Glow", "pmBlackGlow", s, 0, 16)}
                                ${rngRow("Hue", "pmHue", s, 0, 360, "°")}
                                ${rngRow("Sat / Bright / Contrast", "pmSaturate", s, 0, 200, "%")}
                                ${numRow("Slide Speed (-1 = Site)", "pmAnimMs", s, "ms")}
                            </div>
                        </div>
                        <div class="cpv-col">
                            <div class="cpv-section-h">Live Cursor &amp; Physics (${escapeHtml(mLbl)})</div>
                            ${renderCursorPreview(s)}
                            <div class="cpv-card">
                                <div class="cpv-section-h">Board</div>
                                ${swRow("Enable Custom Board", "bmEnabled", s)}
                                ${kvRow("Preset", "bmPreset", `<span>${escapeHtml(bLbl)}</span>`)}
                                ${colRow("Light Squares", "bmLightColor", s)}
                                ${colRow("Dark Squares", "bmDarkColor", s)}
                                ${selRow("Texture", "bmTexture", s)}
                                ${rngRow("Texture Strength", "bmTexStrength", s, 0, 100, "%")}
                                ${colRow("Last-Move Color", "bmLastMoveColor", s)}
                                ${rngRow("Last-Move Opacity", "bmLastMoveOpacity", s, 0, 100, "%")}
                                ${colRow("Check Color", "bmCheckColor", s)}
                                ${rngRow("Border Width", "bmBorderWidth", s, 0, 12, "px")}
                                ${colRow("Border Color", "bmBorderColor", s)}
                                ${rngRow("Corner Radius", "bmRadius", s, 0, 20, "px")}
                                ${rngRow("Tile Bevel", "bmTileBevel", s, 0, 100, "%")}
                                ${selRow("Coords Mode", "bmCoordsMode", s)}
                                ${colRow("Coords Color", "bmCoordsColor", s)}
                            </div>
                            <div class="cpv-card">
                                <div class="cpv-section-h">Mouse &amp; Sounds (${escapeHtml(sLbl)})</div>
                                ${kvRow("Mouse Preset", "mmPreset", `<span>${escapeHtml(mLbl)}</span>`)}
                                ${selRow("Shape", "mmShape", s)}
                                ${rngRow("Size", "mmSize", s, 10, 40, "px")}
                                ${rngRow("Opacity", "mmOpacity", s, 0, 100, "%")}
                                ${swRow("Drag Ring", "mmRingEnabled", s)}
                                ${swRow("Cursor Trail", "mmTrailEnabled", s)}
                                ${swRow("Click Ripple", "mmClickRipple", s)}
                                ${rngRow("Speed Mult", "mmSpeedMult", s, 0.4, 2.5, "x")}
                                ${rngRow("Arc Mult", "mmArcMult", s, 0, 2)}
                                ${rngRow("Overshoot %", "mmOvershootRate", s, 0, 100, "%")}
                                ${rngRow("Zig-Zag %", "mmZigZag", s, 0, 100, "%")}
                                ${kvRow("Sound Pack", "smPack", `<span>${escapeHtml(sLbl)}</span>`)}
                                ${rngRow("Volume", "smVolume", s, 0, 100, "%")}
                                ${rngRow("Pitch", "smPitch", s, 0.6, 1.6, "x")}
                                <div class="cpv-chip-grid">
                                    ${["Move", "Capture", "Check", "Castle", "Promo", "Start", "End", "LowTime", "BestReady"].map((ev) => {
                                        const k = `smEvt${ev}`;
                                        return `<span class="cpv-chip ${s[k] ? "on" : ""}${chgCls(k)}">${ev}: ${s[k] ? "On" : "Off"}</span>`;
                                    }).join("")}
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            };

            const renderLocal = (active) => {
                const s = active.settings;
                const modelsHtml = LOCAL_ENGINES.map((eng) => {
                    const vals = active.models[eng.id] || {};
                    const isAct = s.localModelId === eng.id;
                    const rows = Array.from(MODEL_ONLY_KEYS).filter((mk) => {
                        if (eng.format === "onnx") return mk.startsWith("localMaia");
                        return !mk.startsWith("localMaia") && (
                            (mk === "localHashMB" && eng.hasHash) ||
                            (mk === "localMoveOverhead" && eng.hasMoveOverhead) ||
                            (mk === "localSkillLevel" && eng.hasSkillLevel) ||
                            ((mk === "localLimitStrength" || mk === "localElo") && eng.hasNNUE) ||
                            (mk === "localShowWDL" && eng.hasWDL) ||
                            (mk === "localMinThinkTime" && eng.hasMinThink) ||
                            (mk === "localSlowMover" && eng.hasSlowMover) ||
                            (mk === "localContempt" && eng.hasContempt)
                        );
                    }).map((mk) => {
                        const d = changedModels.get(`${eng.id}:${mk}`);
                        const ch = Boolean(d && uiState.highlight);
                        return `
                            <div class="cpv-row${ch ? " cpv-chg" : ""}">
                                <div class="cpv-row-top">
                                    <span class="cpv-row-lbl">${escapeHtml(humanizeKey(mk))}</span>
                                    <span class="cpv-row-val">${fmtValHtml(vals[mk])}</span>
                                </div>
                                ${ch ? `<span class="cpv-delta">${fmtValHtml(d.before)} <b>→</b> ${fmtValHtml(d.after)}</span>` : ""}
                            </div>
                        `;
                    }).join("");
                    const hasAnyChg = Array.from(changedModels.keys()).some((k) => k.startsWith(`${eng.id}:`));
                    return `
                        <div class="cpv-card cpv-model-card${isAct ? " is-active" : ""}${hasAnyChg && uiState.highlight ? " cpv-card-chg" : ""}">
                            <div class="cpv-section-h" style="margin-bottom:4px;">
                                <span>${escapeHtml(eng.label)}</span>
                                ${isAct ? `<span class="cpv-badge-active">ACTIVE</span>` : ""}
                            </div>
                            ${rows}
                        </div>
                    `;
                }).join("");
                return `
                    <div class="cpv-card" style="margin-bottom:10px;">
                        <div class="cpv-section-h">Global Engine Configuration</div>
                        ${selRow("Engine Mode", "engineMode", s)}
                        ${kvRow("Active Model", "localModelId", `<span>${escapeHtml(getEngineById(s.localModelId).label)}</span>`)}
                        ${selRow("Performance Preset", "localPerfPreset", s)}
                        ${kvRow("Shared Folder URL", "localServerUrl", `<span style="font-family:monospace;">${escapeHtml(s.localServerUrl || "(none)")}</span>`)}
                        ${swRow("Stream Direct", "localServerDirect", s)}
                    </div>
                    <div class="cpv-model-grid">${modelsHtml}</div>
                `;
            };

            const renderAdv = (cur, nxt) => {
                const curTh = computeThemeCssVars(cur.settings);
                const nxtTh = computeThemeCssVars(nxt.settings);
                const s = uiState.mode === "current" ? cur.settings : nxt.settings;
                const previewCard = (lbl, th, cfg) => `
                    <div class="cpv-adv-showcase" ${th.attrs} style="${th.style}">
                        <div class="cpv-adv-sh-hdr"><span>${lbl}</span><span class="cpv-score-pill">+2.1</span></div>
                        <div class="cpv-adv-sh-hero"><div><small>BEST MOVE</small><strong>Bxf7+</strong></div><div><small>STYLE</small><strong>${escapeHtml(cfg.advCardStyle)}</strong></div></div>
                        <div class="cpv-adv-sh-btn">Primary Action Button</div>
                        <div style="font-size:10px;opacity:0.75;font-family:monospace;">${escapeHtml(cfg.uiPreset)} · r:${cfg.advRadius}px · blur:${cfg.advBlur}px · glow:${cfg.advGlow}% · ${escapeHtml(cfg.advDensity)}</div>
                    </div>
                `;
                return `
                    <div class="cpv-two-col">
                        <div class="cpv-col">
                            ${previewCard("Current Theme", curTh, cur.settings)}
                            ${previewCard("New Config Theme", nxtTh, nxt.settings)}
                        </div>
                        <div class="cpv-col">
                            <div class="cpv-card">
                                <div class="cpv-section-h">Theme &amp; Advanced UI Controls</div>
                                ${selRow("UI Style", "uiPreset", s)}
                                ${selRow("Menu Animations", "menuAnimationLevel", s)}
                                ${colRow("Theme Background", "themeBg", s)}
                                ${colRow("Theme Text", "themeText", s)}
                                ${colRow("Theme Border", "themeBorder", s)}
                                ${colRow("Theme Primary", "themePrimary", s)}
                                ${rngRow("Glass Opacity", "menuOpacity", s, 0.2, 1)}
                                ${colRow("Accent Color", "advAccentColor", s)}
                                ${selRow("Card Style", "advCardStyle", s)}
                                ${swRow("Mesh Gradient BG", "advGradientBg", s)}
                                ${rngRow("Corner Radius", "advRadius", s, 6, 22, "px")}
                                ${rngRow("Backdrop Blur", "advBlur", s, 0, 32, "px")}
                                ${rngRow("Accent Glow", "advGlow", s, 0, 100, "%")}
                                ${selRow("Row Density", "advDensity", s)}
                                ${rngRow("Text Scale", "advFontScale", s, 90, 115, "%")}
                                ${selRow("Header Style", "advHeaderStyle", s)}
                                ${selRow("Score Pill Style", "advScorePillStyle", s)}
                                ${swRow("Micro-Animations", "advAnimations", s)}
                            </div>
                        </div>
                    </div>
                `;
            };

            const renderOpenings = (cur, nxt, active) => {
                const s = active.settings;
                const ps = s.openingPlayerStats;
                const opRows = OPENING_CATALOG.map((op) => {
                    const ct = cur.settings.openingToggles?.[op.id];
                    const nt = nxt.settings.openingToggles?.[op.id];
                    const at = s.openingToggles?.[op.id];
                    const cw = ct ? ct.w !== false : true, cb = ct ? ct.b !== false : true;
                    const nw = nt ? nt.w !== false : true, nb = nt ? nt.b !== false : true;
                    const aw = at ? at.w !== false : true, ab = at ? at.b !== false : true;
                    const ch = cw !== nw || cb !== nb;
                    return { op, aw, ab, ch };
                }).sort((a, b) => Number(b.ch) - Number(a.ch));
                const shownOps = uiState.changedOnly && opRows.some((x) => x.ch) ? opRows.filter((x) => x.ch) : opRows.slice(0, 40);

                const gradesHtml = CUSTOM_GRADE_DEFS.map((def) => {
                    const m = GRADE_META[def.code];
                    const cOn = Boolean(cur.settings.customGrades?.[def.code]);
                    const nOn = Boolean(nxt.settings.customGrades?.[def.code]);
                    const aOn = Boolean(s.customGrades?.[def.code]);
                    const ch = cOn !== nOn;
                    return `<div class="cpv-grade-chip ${aOn ? "on" : ""}${ch && uiState.highlight ? " cpv-chg" : ""}"><span class="cpv-g-dot" style="background:${m.color};">${gradeBadgeInnerHtml(m, 11)}</span><span>${escapeHtml(m.label)}</span><b>${aOn ? "On" : "Off"}</b></div>`;
                }).join("");

                const stTargetsHtml = STREAMER_TARGET_LIST.map(([id, lbl]) => {
                    const cOn = cur.settings.streamerHideTargets?.[id] !== false;
                    const nOn = nxt.settings.streamerHideTargets?.[id] !== false;
                    const aOn = s.streamerHideTargets?.[id] !== false;
                    const ch = cOn !== nOn;
                    return `<span class="cpv-chip ${aOn ? "on" : ""}${ch && uiState.highlight ? " cpv-chg" : ""}">${escapeHtml(lbl)}: ${aOn ? "Hide" : "Keep"}</span>`;
                }).join("");

                const hiddenHtml = HIDEABLE_LIST.map(([id, lbl]) => {
                    const cOn = Boolean(cur.settings.hiddenPanelItems?.[id]);
                    const nOn = Boolean(nxt.settings.hiddenPanelItems?.[id]);
                    const aOn = Boolean(s.hiddenPanelItems?.[id]);
                    const ch = cOn !== nOn;
                    return `<span class="cpv-chip ${aOn ? "warn" : ""}${ch && uiState.highlight ? " cpv-chg" : ""}">${escapeHtml(lbl)}: ${aOn ? "Hidden" : "Shown"}</span>`;
                }).join("");

                return `
                    <div class="cpv-two-col">
                        <div class="cpv-col">
                            <div class="cpv-card">
                                <div class="cpv-section-h">Opening Book &amp; Player Stats</div>
                                ${swRow("Opening Book", "openingBook", s)}
                                ${swRow("Force Selected Opening", "forceOpening", s)}
                                ${kvRow("Custom Chains", "customOpeningChains", `<span>${Array.isArray(s.customOpeningChains) ? s.customOpeningChains.length : 0} saved</span>`)}
                                ${swRow("Custom Book Enabled", "customBookEnabled", s)}
                                ${swRow("Player Book Enabled", "playerBookEnabled", s)}
                                ${selRow("Player Book Site", "playerBookSite", s)}
                                ${kvRow("Player Username", "playerBookUser", `<span>${escapeHtml(s.playerBookUser || "(none)")}</span>`)}
                                ${kvRow("Player Book Stats", "openingPlayerStats", `<span>${ps ? `${escapeHtml(ps.user)} (${escapeHtml(ps.site)}, ${ps.scannedGames}g · ${ps.totalW}W/${ps.totalB}B)` : "None"}</span>`)}
                            </div>
                            <div class="cpv-card">
                                <div class="cpv-section-h">Openings Repertoire (${opRows.filter((x) => x.ch).length} changed)</div>
                                <div class="cpv-op-grid">
                                    ${shownOps.map(({ op, aw, ab, ch }) => `
                                        <div class="cpv-op-row${ch && uiState.highlight ? " cpv-chg" : ""}">
                                            <span class="cpv-op-name">${escapeHtml(op.name)} <small>${escapeHtml(op.eco)}</small></span>
                                            <span class="cpv-op-togs"><i class="${aw ? "on" : ""}">W</i><i class="${ab ? "on" : ""}">B</i></span>
                                        </div>
                                    `).join("")}
                                </div>
                            </div>
                        </div>
                        <div class="cpv-col">
                            <div class="cpv-card">
                                <div class="cpv-section-h">Custom Move Grade Variants</div>
                                <div class="cpv-grade-grid">${gradesHtml}</div>
                            </div>
                            <div class="cpv-card">
                                <div class="cpv-section-h">Advanced Visuals Hide Targets</div>
                                <div class="cpv-chip-grid">${stTargetsHtml}</div>
                            </div>
                            <div class="cpv-card">
                                <div class="cpv-section-h">Hidden Panel Items</div>
                                <div class="cpv-chip-grid">${hiddenHtml}</div>
                            </div>
                        </div>
                    </div>
                `;
            };

            const renderLayout = (cur, nxt, active) => {
                const s = active.settings;
                const layTable = (site) => {
                    const cL = cur.layout[site], nL = nxt.layout[site], aL = active.layout[site];
                    const keys = ["menuPosition", "isMini", "pX", "pY", "tallyW", "tallyH", "tallyX", "tallyY",
                        ...SITE_LAYOUT_FORMATS.flatMap((f) => [`panelW_${f}`, `panelH_${f}`]),
                        ...SITE_LAYOUT_POSITIONS.flatMap((p) => [`panelOffsetX_${p}`, `panelOffsetY_${p}`])];
                    return keys.map((lk) => {
                        const d = changedLayout.get(`${site}:${lk}`);
                        const ch = Boolean(d && uiState.highlight);
                        return `<div class="cpv-row${ch ? " cpv-chg" : ""}"><div class="cpv-row-top"><span class="cpv-row-lbl">${escapeHtml(humanizeKey(lk))}</span><span class="cpv-row-val">${fmtValHtml(aL[lk])}</span></div>${ch ? `<span class="cpv-delta">${fmtValHtml(cL[lk])} <b>→</b> ${fmtValHtml(nL[lk])}</span>` : ""}</div>`;
                    }).join("");
                };
                return `
                    <div class="cpv-wf-grid">
                        ${renderSiteWireframe("cc", cur.layout.cc, nxt.layout.cc, uiState.mode)}
                        ${renderSiteWireframe("cg", cur.layout.cg, nxt.layout.cg, uiState.mode)}
                    </div>
                    <div class="cpv-two-col" style="margin-top:10px;">
                        <div class="cpv-col">
                            <div class="cpv-card">
                                <div class="cpv-section-h">Chess.com Saved Layout</div>
                                ${layTable("cc")}
                            </div>
                            <div class="cpv-card">
                                <div class="cpv-section-h">Move Audio &amp; Music</div>
                                ${swRow("Move Audio (TTS)", "moveAudio", s)}
                                ${selRow("Speak Mode", "moveAudioMode", s)}
                                ${selRow("Speak Style", "moveAudioStyle", s)}
                                ${rngRow("Rate", "moveAudioRate", s, 0.7, 1.6, "x")}
                                ${rngRow("Voice Volume", "moveAudioVolume", s, 0.1, 1.0)}
                                ${selRow("Music Tab", "musicTab", s)}
                                ${selRow("Music Genre", "musicGenre", s)}
                                ${selRow("Radio Category", "radioCategory", s)}
                                ${selRow("YouTube Category", "ytCategory", s)}
                                ${rngRow("Music Volume", "musicVolume", s, 0, 1)}
                                ${swRow("Loop", "musicLoop", s)}
                                ${swRow("Shuffle", "musicShuffle", s)}
                            </div>
                        </div>
                        <div class="cpv-col">
                            <div class="cpv-card">
                                <div class="cpv-section-h">Lichess Saved Layout</div>
                                ${layTable("cg")}
                            </div>
                            <div class="cpv-card">
                                <div class="cpv-section-h">Puzzle Settings</div>
                                ${numRow("Puzzle Depth", "pzDepth", s)}
                                ${swRow("Auto-Solve", "pzAutoMove", s)}
                                ${swRow("Simulate Mouse", "pzSimulateMouse", s)}
                                ${kvRow("Manual Move Key", "pzMoveKeybind", `<span class="cpv-kbd">${escapeHtml(s.pzMoveKeybind || "None")}</span>`)}
                                ${selRow("Puzzle Speed", "pzSpeed", s)}
                                ${swRow("Barely Beat", "pzBarelyBeat", s)}
                                ${swRow("Stop at Rating", "pzStopRatingEnabled", s)}
                                ${numRow("Target Rating", "pzStopRating", s)}
                            </div>
                        </div>
                    </div>
                `;
            };

            const renderAllDiffs = () => {
                const q = uiState.filter.trim().toLowerCase();
                const rows = diffs.filter((d) => {
                    if (!q) return true;
                    return `${d.key} ${humanizeKey(d.key)} ${d.modelLabel || ""} ${d.siteLabel || ""} ${(d.recordDiff || []).join(" ")}`.toLowerCase().includes(q);
                });
                if (!rows.length) {
                    return `<div class="cpv-empty">${diffs.length ? "No changed settings match your filter." : "This config matches your current setup completely."}</div>`;
                }
                const general = rows.filter((d) => d.scope === "general");
                const models = rows.filter((d) => d.scope === "model");
                const layouts = rows.filter((d) => d.scope === "layout");
                const draw = (d) => `
                    <div class="cfg-diff-row">
                        <div class="cfg-diff-head">
                            <span class="cfg-diff-name">${escapeHtml(humanizeKey(d.key))}${d.modelLabel ? ` <small>· ${escapeHtml(d.modelLabel)}</small>` : ""}${d.siteLabel ? ` <small>· ${escapeHtml(d.siteLabel)}</small>` : ""}</span>
                            <span class="cfg-diff-key">${escapeHtml(d.key)}</span>
                        </div>
                        ${d.recordDiff
                            ? `<div class="cpv-rec-list">${d.recordDiff.map((x) => `<div>${escapeHtml(x)}</div>`).join("")}</div>`
                            : `<div class="cfg-diff-vals"><span class="cfg-val-old">${fmtValHtml(d.before)}</span><span>→</span><span class="cfg-val-new">${fmtValHtml(d.after)}</span></div>`
                        }
                    </div>
                `;
                return `
                    <div class="cpv-all-wrap">
                        ${general.length ? `<div class="cfg-group-title">General (${general.length})</div>${general.map(draw).join("")}` : ""}
                        ${models.length ? `<div class="cfg-group-title">Local Models (${models.length})</div>${models.map(draw).join("")}` : ""}
                        ${layouts.length ? `<div class="cfg-group-title">Site Layouts (${layouts.length})</div>${layouts.map(draw).join("")}` : ""}
                    </div>
                `;
            };

            const renderStudioFrame = () => {
                const active = uiState.mode === "current" ? snaps.current : snaps.next;
                const verTxt = parsed.meta?.version ? `v${parsed.meta.version.replace(/^v/i, "")}` : "partial";
                const bodyHtml = uiState.tab === "overview" ? renderOverview(snaps.current, snaps.next, active)
                    : uiState.tab === "main" ? renderMainPanel(active)
                    : uiState.tab === "visuals" ? renderVisuals(active)
                    : uiState.tab === "studio" ? renderStudio(active)
                    : uiState.tab === "local" ? renderLocal(active)
                    : uiState.tab === "adv" ? renderAdv(snaps.current, snaps.next)
                    : uiState.tab === "openings" ? renderOpenings(snaps.current, snaps.next, active)
                    : uiState.tab === "layout" ? renderLayout(snaps.current, snaps.next, active)
                    : renderAllDiffs();

                const tabsHtml = TABS.map(([id, lbl]) => {
                    const cnt = tabCount(id);
                    return `<button type="button" class="cpv-tab${uiState.tab === id ? " active" : ""}${cnt > 0 ? " has-chg" : ""}" data-cpv-tab="${id}"><span>${escapeHtml(lbl)}</span>${cnt > 0 ? `<i>${cnt}</i>` : ""}</button>`;
                }).join("");

                modalEl.innerHTML = `
                    <div class="modal-header cpv-header">
                        <div class="cpv-hdr-left">
                            <h3>Config Preview Studio</h3>
                            <span class="cpv-meta-pill">${escapeHtml(fileName)} · ${escapeHtml(verTxt)} · ${diffs.length} change${diffs.length === 1 ? "" : "s"}${parsed.meta?.ignoredCount ? ` · ${parsed.meta.ignoredCount} ignored` : ""}</span>
                        </div>
                        <button type="button" id="configPreviewClose" class="modal-close-btn">×</button>
                    </div>
                    <div class="cpv-toolbar">
                        <div class="cpv-ab-toggle">
                            <button type="button" class="cpv-ab-btn${uiState.mode === "current" ? " active" : ""}" data-cpv-mode="current">Current</button>
                            <button type="button" class="cpv-ab-btn${uiState.mode === "new" ? " active is-new" : ""}" data-cpv-mode="new">New Config</button>
                        </div>
                        <label class="cpv-tb-chk"><input type="checkbox" id="cpvChkHl" ${uiState.highlight ? "checked" : ""}> Highlight Changed</label>
                        ${uiState.tab === "openings" ? `<label class="cpv-tb-chk"><input type="checkbox" id="cpvChkChgOnly" ${uiState.changedOnly ? "checked" : ""}> Changed Openings Only</label>` : ""}
                        ${uiState.tab === "all" ? `<input type="text" id="cpvInpFilter" placeholder="Filter settings..." value="${escapeHtml(uiState.filter)}" class="cpv-filter-inp">` : ""}
                    </div>
                    <div class="cpv-tabbar">${tabsHtml}</div>
                    <div class="modal-body cpv-body">${bodyHtml}</div>
                    <div class="cpv-footer">
                        <span class="cpv-foot-note">Previewing <b>${uiState.mode === "new" ? "incoming config" : "your current config"}</b> — live settings are untouched until Apply.</span>
                        <div style="display:flex;gap:8px;">
                            <button type="button" id="btnCfgPreviewCancel" class="btn-action-secondary" style="width:auto;min-width:86px;height:30px;padding:0 12px;">Cancel</button>
                            <button type="button" id="btnCfgPreviewApply" class="btn-action-primary" style="width:auto;min-width:142px;height:30px;padding:0 14px;" ${diffs.length === 0 ? "disabled" : ""}>${diffs.length === 0 ? "No Changes" : `Apply ${diffs.length} Change${diffs.length === 1 ? "" : "s"}`}</button>
                        </div>
                    </div>
                `;

                modalEl.querySelector("#configPreviewClose")?.addEventListener("click", onCancel);
                modalEl.querySelector("#btnCfgPreviewCancel")?.addEventListener("click", onCancel);
                modalEl.querySelector("#btnCfgPreviewApply")?.addEventListener("click", onApply);
                modalEl.querySelector("#cpvChkHl")?.addEventListener("change", (e) => { uiState.highlight = e.target.checked; renderStudioFrame(); });
                modalEl.querySelector("#cpvChkChgOnly")?.addEventListener("change", (e) => { uiState.changedOnly = e.target.checked; renderStudioFrame(); });
                modalEl.querySelector("#cpvInpFilter")?.addEventListener("input", (e) => {
                    uiState.filter = e.target.value;
                    const pos = e.target.selectionStart || 0;
                    renderStudioFrame();
                    const inp = modalEl.querySelector("#cpvInpFilter");
                    if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (_) {} }
                });
                modalEl.querySelectorAll("[data-cpv-tab]").forEach((btn) => {
                    btn.addEventListener("click", () => { uiState.tab = btn.dataset.cpvTab; renderStudioFrame(); });
                });
                modalEl.querySelectorAll("[data-cpv-jump]").forEach((btn) => {
                    btn.addEventListener("click", () => { uiState.tab = btn.dataset.cpvJump; renderStudioFrame(); });
                });
                modalEl.querySelectorAll("[data-cpv-mode]").forEach((btn) => {
                    btn.addEventListener("click", () => { uiState.mode = btn.dataset.cpvMode; renderStudioFrame(); });
                });
            };

            renderStudioFrame();
        }

        Object.assign(exports, { openConfigPreview });
    });

    // --- module: ui/bind-visuals-modal.js ---
    __BC.define("ui/bind-visuals-modal.js", function (module, exports, require) {
        const { getEngineById } = require("engines/registry.js");
        const { state, settings } = require("core/state.js");
        const { hexToRgb, rgbToHsl } = require("core/colors.js");
        const { getScriptVersion, getActiveDepth, isSimMouseOn, isSilentOn, isEvalBarOn, isPvArrowsOn, isPuzzlePage, isSupportedScriptPage, getActiveGame, isFairyVariantContext } = require("core/config.js");
        const { readGmOrLs, getSiteKey, gmSave, saveSetting, CONFIG_SECTIONS, getAllConfigSectionIds, filterConfigBySections, getAvailableSectionsForConfig, exportConfigPayload, parseImportedConfig, diffImportedConfig, applyImportedConfig } = require("core/storage.js");
        const { isOverlayHidden, applyStreamerMode, applyCosmetics } = require("features/cosmetics-streamer.js");
        const { PieceMods, BoardMods, MouseMods } = require("features/studio-mods.js");
        const { MoveAudio } = require("features/move-audio.js");
        const { OpeningBook } = require("chess/openings-book.js");
        const { Visuals } = require("visuals/visual-manager.js");
        const { SimCursor } = require("visuals/sim-cursor.js");
        const { GRADE_META, BLUNDER_GUARD_PRESETS, CUSTOM_GRADE_DEFS, getCustomGradeCount, getActiveGradeCodes, isBlunderGuardActive, isGradeGuarded, getGuardedActiveGradeCodes, hasGuardedGrades, getGradeDesc, gradeBadgeInnerHtml, isMaiaLocalActive, GradeVisual, PromoVisual } = require("visuals/grade-promo-visuals.js");
        const { syncTacticalDisplaySetting, DefenseVisual } = require("visuals/tactical-overlays.js");
        const { PV, resetGradeTally, getMultiBestCount, buildCandidatesFromMultiPV, MultiBest } = require("visuals/pv-multibest.js");
        const { GhostBoard } = require("visuals/ghost-board.js");
        const { EvalBar } = require("visuals/eval-bar.js");
        const { sendEngineInitCommands } = require("engines/engine-core.js");
        const { loadLocalEngine } = require("engines/loader.js");
        const { destroyGraderEngine, initGraderEngine, pumpGraderQueue, enqueueGraderFen, computeAndShowGrade, getActiveTimelineAndIdx, refreshGradesForTimeline } = require("engines/grader.js");
        const { analyze, isUserTurn } = require("analysis/dispatch.js");
        const { toggleAutoQueue } = require("automation/auto-queue.js");
        const { syncColor, applyTheme, openModalOv, closeModalOv, applyMenuPosition, applyTallyPositionAndSize } = require("ui/theme.js");
        const { scheduleEnforceBounds, syncAllUI, updateUI } = require("ui/update-ui.js");
        const { t, escapeHtml, applyLanguage } = require("i18n/index.js");
        const { bindUnifiedDrag, bindSettingControl: bind } = require("ui/bind-helpers.js");
        const { checkPerfPresetDeviation } = require("ui/bind-local-modal.js");
        const { openConfigPreview } = require("ui/config-preview.js");

        function bindVisualsModal(shadow) {
            const durSlider = shadow.getElementById("visDuration");
            const durText = shadow.getElementById("visDurationText");
            const rowFade = shadow.getElementById("rowFadeOut");
            const chkFade = shadow.getElementById("chkFadeOut");

            const initDur = Math.min(5, Math.max(0, parseFloat(settings.visualDuration) || 0));
            durSlider.value = initDur;
            chkFade.checked = settings.visualFadeOut;
            const updateDurUI = () => {
                const secs = Math.min(5, Math.max(0, Math.round((parseFloat(durSlider.value) || 0) * 10) / 10));
                saveSetting("visualDuration", secs);
                if (secs <= 0) {
                    durText.innerText = "0.0s";
                    if (rowFade) rowFade.style.display = "none";
                } else {
                    durText.innerText = secs.toFixed(1) + "s";
                    if (rowFade) rowFade.style.display = "flex";
                }
            };
            durSlider.oninput = updateDurUI;
            chkFade.onchange = (e) => saveSetting("visualFadeOut", e.target.checked);
            const chkPersist = shadow.getElementById("chkPersist");
            if (chkPersist) { chkPersist.checked = settings.highlightPersist; chkPersist.onchange = (e) => saveSetting("highlightPersist", e.target.checked); }
            updateDurUI();

            if (settings.visualType === "boxes") saveSetting("visualType", "arrow");
            state.ui.visType.onchange = (e) => {
                saveSetting("visualType", e.target.value);
                const hideCol = (settings.visualType === "nativeArrow" || settings.visualType === "none");
                const rowDur = shadow.getElementById("rowDuration");
                const sectColor = shadow.getElementById("sectHighlightColor");
                if (rowDur) rowDur.style.display = settings.visualType === "none" ? "none" : "flex";
                if (sectColor) sectColor.style.display = hideCol ? "none" : "flex";
                if (state.ui.rowOutlineWidth) state.ui.rowOutlineWidth.style.display = settings.visualType === "outline" ? "flex" : "none";
                updateDurUI();
                Visuals.removeByType('bestmove');
                if (state.currentBestMove && settings.visualType !== "none") Visuals.add(state.currentBestMove, 'bestmove');
            };
            state.ui.visType.value = settings.visualType;
            if (state.ui.inpOutlineW) {
                state.ui.inpOutlineW.oninput = (e) => {
                    const v = Math.min(6, Math.max(1, parseFloat(e.target.value) || 2));
                    saveSetting("outlineWidth", v);
                    if (state.ui.lblOutlineW) state.ui.lblOutlineW.textContent = v + "px";
                    if (settings.visualType === "outline" && state.currentBestMove) {
                        Visuals.removeByType('bestmove');
                        Visuals.add(state.currentBestMove, 'bestmove');
                    }
                };
            }
            if (state.ui.chkCompactMode) {
                state.ui.chkCompactMode.onchange = (e) => {
                    saveSetting("compactMode", e.target.checked);
                    if (state.ui.panel) state.ui.panel.dataset.compact = e.target.checked ? "true" : "false";
                    applyMenuPosition();
                };
            }
            if (state.ui.chkPanicOverlays) {
                state.ui.chkPanicOverlays.onchange = (e) => {
                    saveSetting("panicHideOverlays", e.target.checked);
                    refreshOverlayVis();
                };
            }

            state.ui.btnThemeDark.onclick = () => {
                settings.themeBg = "rgba(15, 19, 24, 0.94)";
                settings.themeText = "#f0f6fc";
                settings.themeBorder = "rgba(255, 255, 255, 0.12)";
                settings.themePrimary = "#2ea043";
                settings.menuOpacity = 0.94;
                saveSetting("themeBg", settings.themeBg);
                saveSetting("themeText", settings.themeText);
                saveSetting("themeBorder", settings.themeBorder);
                saveSetting("themePrimary", settings.themePrimary);
                saveSetting("menuOpacity", settings.menuOpacity);
                if (state.ui.inpMenuOp) state.ui.inpMenuOp.value = settings.menuOpacity;
                if (state.ui.lblMenuOp) state.ui.lblMenuOp.innerText = Math.round(settings.menuOpacity * 100) + "%";
                applyTheme();
            };
            state.ui.btnThemeLight.onclick = () => {
                settings.themeBg = "rgba(255, 255, 255, 0.96)";
                settings.themeText = "#111827";
                settings.themeBorder = "rgba(0, 0, 0, 0.15)";
                settings.themePrimary = "#1a7f37";
                settings.menuOpacity = 0.96;
                saveSetting("themeBg", settings.themeBg);
                saveSetting("themeText", settings.themeText);
                saveSetting("themeBorder", settings.themeBorder);
                saveSetting("themePrimary", settings.themePrimary);
                saveSetting("menuOpacity", settings.menuOpacity);
                if (state.ui.inpMenuOp) state.ui.inpMenuOp.value = settings.menuOpacity;
                if (state.ui.lblMenuOp) state.ui.lblMenuOp.innerText = Math.round(settings.menuOpacity * 100) + "%";
                applyTheme();
            };

            state.ui.inpMenuOp.oninput = (e) => {
                const op = parseFloat(e.target.value);
                saveSetting("menuOpacity", op);
                state.ui.lblMenuOp.innerText = Math.round(op * 100) + "%";
                applyTheme();
            };

            bind(state.ui.chkAutoFallback, "autoFallback", "chk");
            bind(state.ui.chkRun, "autoRun", "chk");
            const refreshOverlayVis = () => {
                const silent = isSilentOn();
                if (silent || isOverlayHidden("arrows")) {
                    Visuals.removeByType('bestmove');
                    Visuals.removeByType('analysis');
                    Visuals.clearPremoveHint();
                    PV.clear();
                    MultiBest.clear();
                    PromoVisual.clear();
                } else {
                    if (state.currentBestMove) Visuals.add(state.currentBestMove, 'bestmove');
                    if (!settings.showPremoveSuggestion) Visuals.clearPremoveHint();
                    if (isPvArrowsOn()) PV.update(state.currentPV);
                    if (settings.showMultiBest && state.lastCandidates?.length) MultiBest.update(state.lastCandidates, state.lastSentFEN);
                    PromoVisual.draw();
                }
                if (silent || isOverlayHidden("studioMouse")) SimCursor.hide();
                else if (isSimMouseOn() && (state._simMouse || state._lastMouse)) {
                    const pt = state._simMouse || state._lastMouse;
                    SimCursor.move(pt.x, pt.y, false);
                }
                PieceMods.apply();
                BoardMods.apply();
                MouseMods.applyStyle();
                if (silent || isOverlayHidden("ghost")) GhostBoard.clear();
                if (silent || isOverlayHidden("tactical")) DefenseVisual.clear();
                else DefenseVisual.update(state.lastSeenFEN);
                if (silent || isOverlayHidden("grades")) GradeVisual.clear();
                else if (settings.moveGrading) GradeVisual.sync();
                if (silent || isOverlayHidden("evalBar")) EvalBar.destroy();
                else if (isEvalBarOn()) EvalBar.create();
            };
            state._refreshOverlayVis = refreshOverlayVis;

            bind(state.ui.chkGrade, "moveGrading", "chk");
            if (state.ui.inpGradeDepth) {
                state.ui.inpGradeDepth.addEventListener("change", (e) => {
                    const v = Math.min(20, Math.max(10, parseInt(e.target.value, 10) || 15));
                    e.target.value = v;
                    saveSetting("gradeDepth", v);
                    checkPerfPresetDeviation("gradeDepth");
                    state.gradeSnapshots = {};
                    if (settings.moveGrading && state.lastSeenFEN) enqueueGraderFen(state.lastSeenFEN);
                });
            }
            if (state.ui.selGradeOrder) {
                state.ui.selGradeOrder.onchange = (e) => {
                    saveSetting("gradeOrder", e.target.value);
                    checkPerfPresetDeviation("gradeOrder");
                    if (e.target.value === "priority" && settings.moveGrading) pumpGraderQueue();
                };
            }
            if (state.ui.selGradeDisplay) {
                state.ui.selGradeDisplay.onchange = (e) => {
                    saveSetting("gradeDisplay", e.target.value);
                    GradeVisual.sync();
                    updateUI();
                };
            }
            const updateGradeVariantsBtn = () => {
                if (!state.ui.btnGradeVariants) return;
                const cnt = getCustomGradeCount();
                state.ui.btnGradeVariants.textContent = cnt === 0
                    ? t("gvStandard")
                    : `${t("gvCustom")} (${cnt}/${CUSTOM_GRADE_DEFS.length})`;
            };
            const renderGradeVariantsModal = () => {
                const list = shadow.getElementById("gradeVariantsList");
                if (!list) return;
                const cg = settings.customGrades || {};
                list.innerHTML = CUSTOM_GRADE_DEFS.map(def => {
                    const m = GRADE_META[def.code];
                    const on = Boolean(cg[def.code]);
                    const trLbl = t("grade_" + m.code);
                    const lbl = (trLbl && trLbl !== "grade_" + m.code) ? trLbl : m.label;
                    const trDesc = t("gvDesc_" + def.code);
                    const desc = (trDesc && trDesc !== "gvDesc_" + def.code) ? trDesc : def.desc;
                    return `
                        <label class="gv-card ${on ? "active" : ""}" data-gv="${def.code}">
                            <span class="gv-badge" style="background:${m.color};">${gradeBadgeInnerHtml(m, 12)}</span>
                            <span class="gv-info">
                                <span class="gv-name">${escapeHtml(lbl)} <span style="opacity:0.6; font-family:monospace; font-size:10px;">${escapeHtml(m.symbol)}</span></span>
                                <span class="gv-desc">${escapeHtml(desc)}</span>
                            </span>
                            <input type="checkbox" data-gvchk="${def.code}" ${on ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                    `;
                }).join("");
                list.querySelectorAll("[data-gvchk]").forEach(inp => {
                    inp.onchange = (e) => {
                        const code = e.target.dataset.gvchk;
                        const next = { ...(settings.customGrades || {}), [code]: e.target.checked };
                        saveSetting("customGrades", next);
                        e.target.closest(".gv-card")?.classList.toggle("active", e.target.checked);
                        updateGradeVariantsBtn();
                        regradeCurrentTimeline();
                    };
                });
            };
            const updateBlunderGuardBtn = () => {
                if (!state.ui.btnBlunderGuardConfig) return;
                const guarded = getGuardedActiveGradeCodes();
                if (guarded.length === 0) {
                    state.ui.btnBlunderGuardConfig.textContent = t("bgNone") || "None (0)";
                    return;
                }
                if (guarded.length === 1) {
                    const m = GRADE_META[guarded[0]];
                    const trLbl = t("grade_" + m.code);
                    state.ui.btnBlunderGuardConfig.textContent = (trLbl && trLbl !== "grade_" + m.code) ? trLbl : m.label;
                    return;
                }
                const blSet = new Set(BLUNDER_GUARD_PRESETS.blunders);
                const activeBl = getActiveGradeCodes().filter(c => blSet.has(c));
                if (activeBl.length === guarded.length && activeBl.every(c => guarded.includes(c))) {
                    state.ui.btnBlunderGuardConfig.textContent = `${t("bgPresetBlunders") || "Blunders"} (${guarded.length})`;
                    return;
                }
                state.ui.btnBlunderGuardConfig.textContent = `${guarded.length} ${t("bgGuardedCount") || "guarded"}`;
            };
            const refreshBlunderGuardVisuals = () => {
                state._blunderGuardPausedFen = "";
                MultiBest._resolvedCache = null;
                if (state.localMultiPV && Object.keys(state.localMultiPV).length && state.lastSentFEN) {
                    state.lastCandidates = buildCandidatesFromMultiPV(state.localMultiPV, state.lastSentFEN, state.currentBestMove);
                }
                const gameNow = getActiveGame();
                const guardNow = isBlunderGuardActive(gameNow) && hasGuardedGrades();
                let bestStillGuardedNoAlt = false;
                if (guardNow && state.currentBestMove && state.lastSentFEN) {
                    const mvExec = require("automation/move-executor.js");
                    const bgNow = mvExec.checkBlunderGuard(state.currentBestMove, state.lastSentFEN, { cand: state.lastCandidates?.[0], allCands: state.lastCandidates });
                    if (bgNow.triggered) {
                        const safeAlt = mvExec.findSafeUnguardedMove(state.lastSentFEN, state.currentBestMove, state.lastCandidates);
                        if (safeAlt?.move) {
                            state.currentBestMove = safeAlt.move;
                            state.hudMove = safeAlt.move;
                            state.currentPV = safeAlt.pvObj?.pv ? safeAlt.pvObj.pv.split(" ") : (Array.isArray(safeAlt.pvObj?.continuationArr) && safeAlt.pvObj.continuationArr.length ? safeAlt.pvObj.continuationArr.slice() : [safeAlt.move]);
                            if (state.localMultiPV && Object.keys(state.localMultiPV).length) {
                                state.lastCandidates = buildCandidatesFromMultiPV(state.localMultiPV, state.lastSentFEN, safeAlt.move);
                            }
                        } else {
                            bestStillGuardedNoAlt = true;
                        }
                    }
                }
                if (settings.showMultiBest && !isSilentOn() && !isOverlayHidden("arrows") && state.lastCandidates?.length && state.lastSentFEN) {
                    MultiBest.update(state.lastCandidates, state.lastSentFEN);
                }
                const legalCnt = typeof gameNow?.getLegalMoves === "function" ? gameNow.getLegalMoves().length : 20;
                const targetLines = Math.min(legalCnt, Math.max(getMultiBestCount() + 6, 9));
                const alreadyDeepPool = Boolean(state.searchTrace?.fen === state.lastSentFEN && (state.searchTrace?.expectedMultiPV || 0) >= targetLines);
                const needMoreLines = bestStillGuardedNoAlt || (settings.showMultiBest && MultiBest.getVisibleCandidates().length < Math.min(getMultiBestCount(), legalCnt));
                if (guardNow && !alreadyDeepPool && !state.isThinking && !isMaiaLocalActive() && !(settings.engineMode !== "local" && state.activeCloudApi !== "chessapi") && isUserTurn(gameNow) && needMoreLines) {
                    analyze(getActiveDepth(), null, true);
                }
                if (state.currentBestMove && !isSilentOn() && !isOverlayHidden("arrows")) {
                    Visuals.removeByType("bestmove");
                    Visuals.add(state.currentBestMove, "bestmove");
                }
                if (isPvArrowsOn() && !isSilentOn() && !isOverlayHidden("arrows")) {
                    PV.clear();
                    PV.update(state.currentPV);
                }
                PromoVisual.draw();
                updateUI();
            };
            const renderBlunderGuardModal = () => {
                const list = shadow.getElementById("blunderGuardList");
                if (!list) return;
                const activeCodes = getActiveGradeCodes();
                list.innerHTML = activeCodes.map(code => {
                    const m = GRADE_META[code];
                    if (!m) return "";
                    const on = isGradeGuarded(code);
                    const trLbl = t("grade_" + m.code);
                    const lbl = (trLbl && trLbl !== "grade_" + m.code) ? trLbl : m.label;
                    const trDesc = t("gvDesc_" + code);
                    const desc = (trDesc && trDesc !== "gvDesc_" + code) ? trDesc : getGradeDesc(code);
                    return `
                        <label class="gv-card ${on ? "active" : ""}" data-bg="${code}">
                            <span class="gv-badge" style="background:${m.color};">${gradeBadgeInnerHtml(m, 12)}</span>
                            <span class="gv-info">
                                <span class="gv-name">${escapeHtml(lbl)} <span style="opacity:0.6; font-family:monospace; font-size:10px;">${escapeHtml(m.symbol)}</span></span>
                                <span class="gv-desc">${escapeHtml(desc)}</span>
                            </span>
                            <input type="checkbox" data-bgchk="${code}" ${on ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                    `;
                }).join("");
                list.querySelectorAll("[data-bgchk]").forEach(inp => {
                    inp.onchange = (e) => {
                        const code = e.target.dataset.bgchk;
                        const next = { ...(settings.blunderGuardGrades || {}), [code]: e.target.checked };
                        saveSetting("blunderGuardGrades", next);
                        e.target.closest(".gv-card")?.classList.toggle("active", e.target.checked);
                        updateBlunderGuardBtn();
                        refreshBlunderGuardVisuals();
                    };
                });
            };
            state._updateGradeVariantsBtn = updateGradeVariantsBtn;
            state._renderGradeVariantsModal = renderGradeVariantsModal;
            state._updateBlunderGuardBtn = updateBlunderGuardBtn;
            state._renderBlunderGuardModal = renderBlunderGuardModal;
            state._refreshBlunderGuardVisuals = refreshBlunderGuardVisuals;
            const regradeCurrentTimeline = () => {
                state._gradeSnapRev = (state._gradeSnapRev || 0) + 1;
                MultiBest._resolvedCache = null;
                if (!settings.moveGrading) {
                    updateBlunderGuardBtn();
                    if (settings.showMultiBest && MultiBest.cands.length) MultiBest.draw();
                    updateUI();
                    return;
                }
                const { timeline, idx } = getActiveTimelineAndIdx();
                state.gradesByMoveKey = {};
                if (timeline && timeline.length > 1) {
                    for (let i = 1; i < timeline.length; i++) {
                        const e = timeline[i];
                        if (e?.prevFen && e?.mvInfo?.uci && state.gradeSnapshots[e.prevFen] && state.gradeSnapshots[e.fen]) {
                            computeAndShowGrade(e.prevFen, e.fen, e.mvInfo);
                        }
                    }
                    refreshGradesForTimeline(timeline, idx);
                    GradeVisual.sync();
                }
                updateBlunderGuardBtn();
                if (state.ui.blunderGuardModalOv?.style?.display === "flex") renderBlunderGuardModal();
                if (settings.blunderGuard) refreshBlunderGuardVisuals();
                else if (settings.showMultiBest && MultiBest.cands.length) MultiBest.draw();
                updateUI();
            };
            if (state.ui.selGradeEngine) {
                state.ui.selGradeEngine.onchange = (e) => {
                    const val = e.target.value === "sf19_full" ? "sf19_full" : "sf19_lite";
                    saveSetting("gradeEngine", val);
                    state.gradeSnapshots = {};
                    state.gradesByMoveKey = {};
                    state.lastGrade = null;
                    state.lastUserGrade = null;
                    state.lastOppGrade = null;
                    state.gradeTally = resetGradeTally();
                    destroyGraderEngine();
                    if (settings.moveGrading) {
                        initGraderEngine();
                        if (state.lastSeenFEN) enqueueGraderFen(state.lastSeenFEN, true);
                    }
                    updateUI();
                };
            }
            if (state.ui.btnGradeVariants) {
                state.ui.btnGradeVariants.onclick = () => {
                    openModalOv(state.ui.gradeVariantsModalOv, () => renderGradeVariantsModal());
                };
            }
            if (state.ui.gradeVariantsModalClose) state.ui.gradeVariantsModalClose.onclick = () => closeModalOv(state.ui.gradeVariantsModalOv);
            if (state.ui.gradeVariantsModalOv) state.ui.gradeVariantsModalOv.onclick = (e) => { if (e.target === state.ui.gradeVariantsModalOv) closeModalOv(state.ui.gradeVariantsModalOv); };
            const setCustomGradePreset = (codes) => {
                const next = {};
                for (const c of codes) next[c] = true;
                saveSetting("customGrades", next);
                renderGradeVariantsModal();
                updateGradeVariantsBtn();
                regradeCurrentTimeline();
            };
            if (shadow.getElementById("btnGvStandard")) shadow.getElementById("btnGvStandard").onclick = () => setCustomGradePreset([]);
            if (shadow.getElementById("btnGvCommunity")) shadow.getElementById("btnGvCommunity").onclick = () => setCustomGradePreset(["genius", "checkmate", "onlyMove", "novelty", "theoryPlus", "interesting", "lucky", "botez", "mouseSlip", "superBlunder"]);
            if (shadow.getElementById("btnGvAll")) shadow.getElementById("btnGvAll").onclick = () => setCustomGradePreset(CUSTOM_GRADE_DEFS.map(d => d.code));
            updateGradeVariantsBtn();

            if (state.ui.btnBlunderGuardConfig) {
                state.ui.btnBlunderGuardConfig.onclick = () => {
                    openModalOv(state.ui.blunderGuardModalOv, () => renderBlunderGuardModal());
                };
            }
            if (state.ui.blunderGuardModalClose) state.ui.blunderGuardModalClose.onclick = () => closeModalOv(state.ui.blunderGuardModalOv);
            if (state.ui.blunderGuardModalOv) state.ui.blunderGuardModalOv.onclick = (e) => { if (e.target === state.ui.blunderGuardModalOv) closeModalOv(state.ui.blunderGuardModalOv); };
            const setBlunderGuardPreset = (codes) => {
                const next = {};
                for (const c of codes) next[c] = true;
                saveSetting("blunderGuardGrades", next);
                renderBlunderGuardModal();
                updateBlunderGuardBtn();
                refreshBlunderGuardVisuals();
            };
            if (shadow.getElementById("btnBgBlunders")) shadow.getElementById("btnBgBlunders").onclick = () => setBlunderGuardPreset(BLUNDER_GUARD_PRESETS.blunders);
            if (shadow.getElementById("btnBgMistakes")) shadow.getElementById("btnBgMistakes").onclick = () => setBlunderGuardPreset(BLUNDER_GUARD_PRESETS.mistakes);
            if (shadow.getElementById("btnBgInaccuracies")) shadow.getElementById("btnBgInaccuracies").onclick = () => setBlunderGuardPreset(BLUNDER_GUARD_PRESETS.inaccuracies);
            if (shadow.getElementById("btnBgClear")) shadow.getElementById("btnBgClear").onclick = () => setBlunderGuardPreset([]);
            updateBlunderGuardBtn();

            // --- Checkmate Type Modal (searchable, grouped, ordered general -> specific) ---
            const cmMod = require("chess/checkmate-types.js");
            let cmFilterCat = "all";
            let cmSearchQuery = "";
            const updateCheckmateTypeBtn = () => {
                if (!state.ui.btnCheckmateTypes) return;
                const cnt = cmMod.countEnabledCheckmates();
                state.ui.btnCheckmateTypes.textContent = cnt === 0
                    ? (t("cmOff") || "Off")
                    : `${cnt} ${t("cmActive") || "active"}`;
            };
            const renderCheckmateTypeModal = () => {
                const list = shadow.getElementById("checkmateTypeList");
                if (!list) return;
                const map = settings.checkmateTypes || {};
                const q = cmSearchQuery.trim().toLowerCase();
                const sections = [];
                for (const grp of cmMod.CM_GROUPS) {
                    if (cmFilterCat !== "all" && grp.id !== cmFilterCat) continue;
                    const grpCatKey = `cmCat${grp.id.charAt(0).toUpperCase()}${grp.id.slice(1)}`;
                    const grpTitle = (t(grpCatKey) !== grpCatKey) ? t(grpCatKey) : grp.label;
                    const items = cmMod.CHECKMATE_CATALOG
                        .filter(e => e.group === grp.id)
                        .filter(e => !q || e.name.toLowerCase().includes(q) || e.desc.toLowerCase().includes(q) || grp.label.toLowerCase().includes(q) || e.id.toLowerCase().includes(q))
                        .sort((a, b) => a.specificity - b.specificity);
                    if (!items.length) continue;
                    sections.push(`
                        <div style="display:flex; flex-direction:column; gap:4px;">
                            <div class="sect-title" style="margin:2px 0 0 2px;">${escapeHtml(grpTitle)} (${items.length})</div>
                            <div class="gv-grid">
                                ${items.map(item => {
                                    const on = Boolean(map[item.id]);
                                    return `
                                        <label class="gv-card ${on ? "active" : ""}" data-cm="${item.id}">
                                            <span class="gv-badge" style="background:rgba(88,166,255,0.2); border:1px solid rgba(88,166,255,0.45); color:#58a6ff; font-size:9.5px; font-family:monospace;">S${item.specificity}</span>
                                            <span class="gv-info">
                                                <span class="gv-name">${escapeHtml(item.name)}</span>
                                                <span class="gv-desc">${escapeHtml(item.desc)}</span>
                                            </span>
                                            <input type="checkbox" data-cmchk="${item.id}" ${on ? "checked" : ""}>
                                            <span class="switch-pill"></span>
                                        </label>
                                    `;
                                }).join("")}
                            </div>
                        </div>
                    `);
                }
                list.innerHTML = sections.length
                    ? sections.join("")
                    : `<div style="font-size:11.5px; color:var(--bot-t-sec); text-align:center; padding:16px 8px;">${escapeHtml(t("cmNoMatch") || "No checkmate types match your search.")}</div>`;
                list.querySelectorAll("[data-cmchk]").forEach(inp => {
                    inp.onchange = (e) => {
                        const id = e.target.dataset.cmchk;
                        const next = { ...(settings.checkmateTypes || {}), [id]: e.target.checked };
                        saveSetting("checkmateTypes", next);
                        e.target.closest(".gv-card")?.classList.toggle("active", e.target.checked);
                        updateCheckmateTypeBtn();
                    };
                });
            };
            state._updateCheckmateTypeBtn = updateCheckmateTypeBtn;
            state._renderCheckmateTypeModal = renderCheckmateTypeModal;
            if (state.ui.chkCheckmateType) {
                state.ui.chkCheckmateType.onchange = (e) => {
                    saveSetting("checkmateTypeEnabled", e.target.checked);
                    if (state.ui.rowCheckmateTypeOpts) state.ui.rowCheckmateTypeOpts.style.display = (e.target.checked && !settings.collapsedSubpanels?.checkmateType) ? "flex" : "none";
                    if (!e.target.checked) state._resetMateSeqIdx = 0;
                    updateCheckmateTypeBtn();
                    updateUI();
                };
            }
            if (state.ui.chkCmAutoDisable) {
                state.ui.chkCmAutoDisable.onchange = (e) => {
                    saveSetting("checkmateAutoDisable", e.target.checked);
                };
            }
            if (state.ui.inpCmSearch) {
                state.ui.inpCmSearch.oninput = (e) => {
                    cmSearchQuery = String(e.target.value || "");
                    renderCheckmateTypeModal();
                };
            }
            shadow.querySelectorAll("#cmCats [data-cmcat]").forEach(btn => {
                btn.onclick = () => {
                    cmFilterCat = btn.dataset.cmcat || "all";
                    shadow.querySelectorAll("#cmCats [data-cmcat]").forEach(b => b.classList.toggle("active", b.dataset.cmcat === cmFilterCat));
                    renderCheckmateTypeModal();
                };
            });
            const setCmPreset = (ids) => {
                const next = {};
                for (const id of ids) next[id] = true;
                saveSetting("checkmateTypes", next);
                renderCheckmateTypeModal();
                updateCheckmateTypeBtn();
            };
            if (shadow.getElementById("btnCmClassic")) shadow.getElementById("btnCmClassic").onclick = () => setCmPreset(cmMod.CHECKMATE_PRESETS.classic);
            if (shadow.getElementById("btnCmEndgame")) shadow.getElementById("btnCmEndgame").onclick = () => setCmPreset(cmMod.CHECKMATE_PRESETS.endgame);
            if (shadow.getElementById("btnCmRare")) shadow.getElementById("btnCmRare").onclick = () => setCmPreset(cmMod.CHECKMATE_PRESETS.rare);
            if (shadow.getElementById("btnCmAll")) shadow.getElementById("btnCmAll").onclick = () => setCmPreset(cmMod.CHECKMATE_CATALOG.map(e => e.id));
            if (shadow.getElementById("btnCmClear")) shadow.getElementById("btnCmClear").onclick = () => setCmPreset([]);
            if (state.ui.btnCheckmateTypes) {
                state.ui.btnCheckmateTypes.onclick = () => {
                    openModalOv(state.ui.checkmateTypeModalOv, () => renderCheckmateTypeModal());
                };
            }
            if (state.ui.checkmateTypeModalClose) state.ui.checkmateTypeModalClose.onclick = () => closeModalOv(state.ui.checkmateTypeModalOv);
            if (state.ui.checkmateTypeModalOv) state.ui.checkmateTypeModalOv.onclick = (e) => { if (e.target === state.ui.checkmateTypeModalOv) closeModalOv(state.ui.checkmateTypeModalOv); };
            updateCheckmateTypeBtn();

            if (state.ui.chkPV) {
                state.ui.chkPV.addEventListener("change", (e) => {
                    const on = Boolean(e.target.checked);
                    saveSetting(isFairyVariantContext(getActiveGame()) ? "varShowPVArrows" : "showPVArrows", on);
                    if (isPvArrowsOn() && !isSilentOn() && !isOverlayHidden("arrows")) PV.update(state.currentPV);
                    else PV.clear();
                    updateUI();
                });
            }
            bind(state.ui.chkMultiBest, "showMultiBest", "chk");
            if (state.ui.chkPremoveSuggestion) {
                bind(state.ui.chkPremoveSuggestion, "showPremoveSuggestion", "chk");
                state.ui.chkPremoveSuggestion.addEventListener("change", (e) => {
                    if (!e.target.checked) Visuals.clearPremoveHint();
                });
            }
            if (state.ui.inpMultiBestCount) {
                state.ui.inpMultiBestCount.oninput = (e) => {
                    const v = Math.min(5, Math.max(1, parseInt(e.target.value, 10) || 3));
                    saveSetting("multiBestCount", v);
                    if (state.ui.lblMultiBestCount) state.ui.lblMultiBestCount.textContent = v;
                    if (settings.showMultiBest && !isSilentOn()) {
                        if (state.localMultiPV && Object.keys(state.localMultiPV).length && state.lastSentFEN) {
                            state.lastCandidates = buildCandidatesFromMultiPV(state.localMultiPV, state.lastSentFEN, state.currentBestMove);
                            MultiBest.update(state.lastCandidates, state.lastSentFEN);
                        } else if (state.lastCandidates?.length) {
                            MultiBest.update(state.lastCandidates, state.lastSentFEN);
                        }
                        const visibleCnt = MultiBest.getVisibleCandidates().length;
                        if (!state.isThinking && !isMaiaLocalActive() && !(settings.engineMode !== "local" && state.activeCloudApi !== "chessapi") && isUserTurn(getActiveGame()) && visibleCnt < v) {
                            analyze(getActiveDepth(), null, true);
                        }
                    }
                };
            }
            if (state.ui.selMultiBestMode) {
                state.ui.selMultiBestMode.onchange = (e) => {
                    saveSetting("multiBestBadgeMode", e.target.value);
                    if (settings.showMultiBest && !isSilentOn()) {
                        MultiBest._resolvedCache = null;
                        if (e.target.value !== "rank" && state.lastCandidates?.length && state.lastSentFEN) {
                            MultiBest.queueCandidates(state.lastCandidates, state.lastSentFEN);
                        }
                        MultiBest.draw();
                    }
                };
            }

            const onTacticalToggle = () => {
                syncTacticalDisplaySetting();
                if (state.ui.rowPinScope) state.ui.rowPinScope.style.display = settings.showPinOverlays ? "flex" : "none";
                checkPerfPresetDeviation("pieceDefenseDisplay");
                DefenseVisual.update(state.lastSeenFEN);
                updateUI();
            };
            if (state.ui.chkDefBoxes) {
                state.ui.chkDefBoxes.onchange = (e) => {
                    saveSetting("showDefenseBoxes", e.target.checked);
                    onTacticalToggle();
                };
            }
            if (state.ui.chkThreatArrows) {
                state.ui.chkThreatArrows.onchange = (e) => {
                    saveSetting("showThreatArrows", e.target.checked);
                    onTacticalToggle();
                };
            }
            if (state.ui.chkPinOverlays) {
                state.ui.chkPinOverlays.onchange = (e) => {
                    saveSetting("showPinOverlays", e.target.checked);
                    onTacticalToggle();
                };
            }
            if (state.ui.segDefSide) {
                state.ui.segDefSide.querySelectorAll(".seg-btn").forEach(btn => {
                    btn.onclick = () => {
                        const v = btn.dataset.defside || "you";
                        saveSetting("pieceDefenseSide", v);
                        state.ui.segDefSide.querySelectorAll(".seg-btn").forEach(b => b.classList.toggle("active", b.dataset.defside === v));
                        DefenseVisual.update(state.lastSeenFEN);
                    };
                });
            }
            if (state.ui.segPinScope) {
                state.ui.segPinScope.querySelectorAll(".seg-btn").forEach(btn => {
                    btn.onclick = () => {
                        const v = btn.dataset.pinscope || "all";
                        saveSetting("pinScope", v);
                        state.ui.segPinScope.querySelectorAll(".seg-btn").forEach(b => b.classList.toggle("active", b.dataset.pinscope === v));
                        DefenseVisual.update(state.lastSeenFEN);
                    };
                });
            }

            if (state.ui.inpArrowW) {
                state.ui.inpArrowW.oninput = (e) => {
                    const v = Math.min(45, Math.max(8, parseInt(e.target.value, 10) || 15));
                    saveSetting("arrowWidth", v);
                    if (state.ui.lblArrowW) state.ui.lblArrowW.textContent = v;
                    if (settings.visualType === "arrow" && state.currentBestMove) { Visuals.removeByType("bestmove"); Visuals.add(state.currentBestMove, "bestmove"); }
                    if (isPvArrowsOn()) { PV.clear(); PV.update(state.currentPV); }
                    if (settings.showMultiBest) { MultiBest.draw(); }
                };
            }
            if (state.ui.inpArrowOp) {
                state.ui.inpArrowOp.oninput = (e) => {
                    const v = Math.min(1, Math.max(0.2, parseFloat(e.target.value) || 0.85));
                    saveSetting("arrowOpacity", v);
                    if (state.ui.lblArrowOp) state.ui.lblArrowOp.textContent = Math.round(v * 100) + "%";
                    if (settings.visualType === "arrow" && state.currentBestMove) { Visuals.removeByType("bestmove"); Visuals.add(state.currentBestMove, "bestmove"); }
                    if (isPvArrowsOn()) { PV.clear(); PV.update(state.currentPV); }
                    if (settings.showMultiBest) { MultiBest.draw(); }
                };
            }
            if (state.ui.gradeBanner) {
                state.ui.gradeBanner.onclick = () => {
                    if (settings.uiDesign === "new" && typeof state._setWorkspaceTab === "function") {
                        state._setWorkspaceTab("grading");
                        return;
                    }
                    state.gradeBreakdownOpen = !state.gradeBreakdownOpen;
                    updateUI();
                    if (state.gradeBreakdownOpen) applyTallyPositionAndSize();
                };
            }
            if (state.ui.tallyCloseBtn) {
                state.ui.tallyCloseBtn.onclick = (e) => {
                    e.stopPropagation();
                    state.gradeBreakdownOpen = false;
                    updateUI();
                };
            }
            if (state.ui.tallyHeader && state.ui.tallyPanel) {
                let tallyOffset = null;
                bindUnifiedDrag(state.ui.tallyHeader,
                    (e, pt) => {
                        if (e.target === state.ui.tallyCloseBtn) return false;
                        tallyOffset = { x: pt.x - state.ui.tallyPanel.offsetLeft, y: pt.y - state.ui.tallyPanel.offsetTop };
                    },
                    (mv, pt) => {
                        const vw = window.visualViewport?.width || window.innerWidth;
                        const vh = window.visualViewport?.height || window.innerHeight;
                        const x = Math.max(0, Math.min(pt.x - tallyOffset.x, vw - state.ui.tallyPanel.offsetWidth));
                        const y = Math.max(0, Math.min(pt.y - tallyOffset.y, vh - state.ui.tallyPanel.offsetHeight));
                        state.ui.tallyPanel.style.left = x + "px";
                        state.ui.tallyPanel.style.top = y + "px";
                        state.ui.tallyPanel.style.right = "auto";
                        const sKey = getSiteKey();
                        gmSave(`bot_${sKey}_tallyX`, x);
                        gmSave(`bot_${sKey}_tallyY`, y);
                    }
                );
                if (typeof ResizeObserver === "function") {
                    new ResizeObserver(() => {
                        const tp = state.ui?.tallyPanel;
                        if (!tp || tp.style.display !== "flex") return;
                        const sKey = getSiteKey();
                        if (tp.style.width) gmSave(`bot_${sKey}_tallyW`, tp.style.width);
                        if (tp.style.height) gmSave(`bot_${sKey}_tallyH`, tp.style.height);
                        scheduleEnforceBounds();
                    }).observe(state.ui.tallyPanel);
                }
            }

            [state.ui.sliderH, state.ui.sliderS, state.ui.sliderL].forEach(el => {
                el.oninput = () => {
                    state.h = parseFloat(state.ui.sliderH.value);
                    state.s = parseFloat(state.ui.sliderS.value);
                    state.l = parseFloat(state.ui.sliderL.value);
                    syncColor();
                };
            });

            const applyRgb = () => {
                const r = Math.min(255, Math.max(0, parseInt(state.ui.inpR.value) || 0));
                const g = Math.min(255, Math.max(0, parseInt(state.ui.inpG.value) || 0));
                const b = Math.min(255, Math.max(0, parseInt(state.ui.inpB.value) || 0));
                const hsl = rgbToHsl(r, g, b);
                state.h = hsl.h; state.s = hsl.s; state.l = hsl.l;
                syncColor();
            };
            if (state.ui.inpR) state.ui.inpR.oninput = applyRgb;
            if (state.ui.inpG) state.ui.inpG.oninput = applyRgb;
            if (state.ui.inpB) state.ui.inpB.oninput = applyRgb;

            state.ui.inpHex.oninput = (e) => {
                if (/^#?[0-9A-F]{6}$/i.test(e.target.value)) {
                    const hex = e.target.value.startsWith("#") ? e.target.value : "#" + e.target.value;
                    const rgb = hexToRgb(hex);
                    const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
                    state.h = hsl.h; state.s = hsl.s; state.l = hsl.l;
                    syncColor();
                }
            };

            // --- Config Backup & Presets: Full & Selective Export / Import / Diff Preview ---
            const PRESETS_KEY = "bot_configPresets_v1";
            const selCfgPreset = shadow.getElementById("selConfigPreset");
            const inpCfgPresetName = shadow.getElementById("inpConfigPresetName");
            const btnCfgPresetSave = shadow.getElementById("btnConfigPresetSave");
            const btnCfgPresetLoad = shadow.getElementById("btnConfigPresetLoad");
            const btnCfgPresetDel = shadow.getElementById("btnConfigPresetDel");
            const btnCfgExport = shadow.getElementById("btnConfigExport");
            const btnCfgExportParts = shadow.getElementById("btnConfigExportParts");
            const btnCfgImport = shadow.getElementById("btnConfigImport");
            const btnCfgImportParts = shadow.getElementById("btnConfigImportParts");
            const inpCfgImport = shadow.getElementById("inpConfigImport");
            const cfgPendingBar = shadow.getElementById("configPendingBar");
            const lblCfgPending = shadow.getElementById("lblConfigPending");
            const btnCfgPreview = shadow.getElementById("btnConfigPreview");
            const btnCfgApply = shadow.getElementById("btnConfigApply");
            const lblCfgStatus = shadow.getElementById("lblConfigStatus");
            const cfgPreviewOv = state.ui.configPreviewModalOv;
            const cfgPreviewModal = state.ui.configPreviewModal;
            const cfgSecOv = shadow.getElementById("configSectionsModalOv");
            const cfgSecModal = shadow.getElementById("configSectionsModal");

            let pendingCfg = null;

            const setCfgStatus = (msg, col = "#3fb950") => {
                if (!lblCfgStatus) return;
                if (!msg) {
                    lblCfgStatus.style.display = "none";
                    lblCfgStatus.textContent = "";
                    return;
                }
                lblCfgStatus.style.display = "block";
                lblCfgStatus.style.color = col;
                lblCfgStatus.textContent = msg;
            };

            const syncPendingBar = () => {
                if (!pendingCfg) {
                    if (cfgPendingBar) cfgPendingBar.style.display = "none";
                    return;
                }
                const filtered = filterConfigBySections(pendingCfg.rawParsed, pendingCfg.selectedSections);
                pendingCfg.parsed = filtered;
                pendingCfg.diffs = diffImportedConfig(filtered);
                const partTag = pendingCfg.selectedSections && pendingCfg.selectedSections.size < pendingCfg.availableSections.size
                    ? ` · ${pendingCfg.selectedSections.size}/${pendingCfg.availableSections.size} parts`
                    : "";
                if (lblCfgPending) {
                    lblCfgPending.textContent = `${pendingCfg.fileName} · ${pendingCfg.diffs.length} change${pendingCfg.diffs.length === 1 ? "" : "s"}${partTag}`;
                }
                if (cfgPendingBar) cfgPendingBar.style.display = "flex";
                if (btnCfgApply) {
                    btnCfgApply.disabled = pendingCfg.diffs.length === 0;
                    btnCfgApply.textContent = pendingCfg.diffs.length === 0 ? "No Changes" : "Apply";
                }
            };

            const downloadConfigJson = (payload, suffix = "") => {
                const json = JSON.stringify(payload, null, 2);
                const ver = getScriptVersion().replace(/[^a-zA-Z0-9._-]/g, "");
                const date = new Date().toISOString().slice(0, 10);
                const fileName = `best-cheat-config-${ver}${suffix}-${date}.json`;
                const blob = new Blob([json], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = fileName;
                a.style.display = "none";
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 1500);
                return fileName;
            };

            const openConfigSectionsPicker = ({ mode, availableIds, initialSelected, onConfirm }) => {
                if (!cfgSecOv || !cfgSecModal) return;
                const avail = availableIds instanceof Set ? availableIds : new Set(getAllConfigSectionIds());
                const sel = new Set(Array.from(initialSelected || avail).filter((id) => avail.has(id)));
                let detailed = false;
                const expanded = new Set();

                const render = () => {
                    const groups = CONFIG_SECTIONS.map((sec) => {
                        const kids = sec.children.filter((ch) => avail.has(ch.id));
                        if (!kids.length) return "";
                        const onCount = kids.filter((ch) => sel.has(ch.id)).length;
                        const allOn = onCount === kids.length;
                        const isOpen = detailed || expanded.has(sec.id);
                        return `
                            <div class="cfg-sec-group">
                                <div class="cfg-sec-hdr">
                                    <button type="button" class="sub-fold-btn" data-csfold="${sec.id}" aria-expanded="${isOpen ? "true" : "false"}">▾</button>
                                    <label>
                                        <span style="display:flex;align-items:center;gap:6px;"><input type="checkbox" data-csgrp="${sec.id}" ${allOn ? "checked" : ""}><span>${escapeHtml(sec.label)}</span></span>
                                        <span style="font-size:10px;color:var(--bot-t-sec);font-family:monospace;">${onCount}/${kids.length}</span>
                                    </label>
                                </div>
                                <div class="cfg-sec-children" style="display:${isOpen ? "flex" : "none"};">
                                    ${kids.map((ch) => `
                                        <label class="cfg-sec-child">
                                            <span>${escapeHtml(ch.label)}</span>
                                            <input type="checkbox" data-csch="${ch.id}" ${sel.has(ch.id) ? "checked" : ""}>
                                        </label>
                                    `).join("")}
                                </div>
                            </div>
                        `;
                    }).join("");

                    const title = mode === "export" ? "Download Config Parts" : "Select Config Parts to Import";
                    const actionLbl = mode === "export" ? `Download (${sel.size})` : `Use Selected (${sel.size})`;
                    cfgSecModal.innerHTML = `
                        <div class="modal-header">
                            <h3>${title}</h3>
                            <button type="button" id="cfgSecClose" class="modal-close-btn">×</button>
                        </div>
                        <div class="modal-body" style="gap:7px;">
                            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                                <div class="seg-control seg-compact" style="width:152px;">
                                    <button type="button" class="seg-btn ${!detailed ? "active" : ""}" id="cfgSecBasic">Sections</button>
                                    <button type="button" class="seg-btn ${detailed ? "active" : ""}" id="cfgSecDetailed">Detailed</button>
                                </div>
                                <div style="display:flex;gap:5px;">
                                    <button type="button" id="cfgSecAll" class="btn-action-secondary" style="width:auto;height:24px;padding:0 8px;font-size:10.5px;">All</button>
                                    <button type="button" id="cfgSecNone" class="btn-action-secondary" style="width:auto;height:24px;padding:0 8px;font-size:10.5px;">None</button>
                                </div>
                            </div>
                            <div style="display:flex;flex-direction:column;gap:5px;max-height:54vh;overflow-y:auto;">${groups}</div>
                            <div style="display:flex;gap:8px;margin-top:2px;">
                                <button type="button" id="cfgSecCancel" class="btn-action-secondary" style="flex:1;height:30px;">Cancel</button>
                                <button type="button" id="cfgSecConfirm" class="btn-action-primary" style="flex:1.4;height:30px;" ${sel.size === 0 ? "disabled" : ""}>${actionLbl}</button>
                            </div>
                        </div>
                    `;
                    cfgSecModal.querySelector("#cfgSecClose").onclick = () => closeModalOv(cfgSecOv);
                    cfgSecModal.querySelector("#cfgSecCancel").onclick = () => closeModalOv(cfgSecOv);
                    cfgSecModal.querySelector("#cfgSecBasic").onclick = () => { detailed = false; expanded.clear(); render(); };
                    cfgSecModal.querySelector("#cfgSecDetailed").onclick = () => { detailed = true; render(); };
                    cfgSecModal.querySelector("#cfgSecAll").onclick = () => { avail.forEach((id) => sel.add(id)); render(); };
                    cfgSecModal.querySelector("#cfgSecNone").onclick = () => { sel.clear(); render(); };
                    cfgSecModal.querySelectorAll("[data-csfold]").forEach((btn) => {
                        btn.onclick = (e) => {
                            e.stopPropagation();
                            const sid = btn.dataset.csfold;
                            if (detailed) { detailed = false; CONFIG_SECTIONS.forEach((s) => { if (s.id !== sid) expanded.add(s.id); }); }
                            else if (expanded.has(sid)) expanded.delete(sid);
                            else expanded.add(sid);
                            render();
                        };
                    });
                    cfgSecModal.querySelectorAll("[data-csgrp]").forEach((inp) => {
                        inp.onchange = (e) => {
                            const sec = CONFIG_SECTIONS.find((s) => s.id === inp.dataset.csgrp);
                            if (!sec) return;
                            for (const ch of sec.children) {
                                if (!avail.has(ch.id)) continue;
                                if (e.target.checked) sel.add(ch.id);
                                else sel.delete(ch.id);
                            }
                            render();
                        };
                    });
                    cfgSecModal.querySelectorAll("[data-csch]").forEach((inp) => {
                        inp.onchange = (e) => {
                            if (e.target.checked) sel.add(inp.dataset.csch);
                            else sel.delete(inp.dataset.csch);
                            render();
                        };
                    });
                    cfgSecModal.querySelector("#cfgSecConfirm").onclick = () => {
                        if (sel.size === 0) return;
                        closeModalOv(cfgSecOv);
                        onConfirm(new Set(sel));
                    };
                };

                openModalOv(cfgSecOv, render);
            };
            if (cfgSecOv) cfgSecOv.onclick = (e) => { if (e.target === cfgSecOv) closeModalOv(cfgSecOv); };

            const applyParsedConfigObj = (parsedObj) => {
                if (!parsedObj || !parsedObj.ok) return 0;
                const changeCount = diffImportedConfig(parsedObj).length;
                const prevMode = settings.engineMode;
                const prevModelId = settings.localModelId;
                const prevGrading = settings.moveGrading;
                const prevMoveAudio = settings.moveAudio;
                const prevSaveHist = settings.saveGameHistory;

                applyImportedConfig(parsedObj);

                if (typeof state._applyHiddenPanelItems === "function") state._applyHiddenPanelItems();
                if (typeof state._syncAdvControls === "function") state._syncAdvControls();
                if (typeof state._syncStudioInputs === "function") state._syncStudioInputs();
                if (typeof state._updateGradeVariantsBtn === "function") state._updateGradeVariantsBtn();
                if (typeof state._updateBlunderGuardBtn === "function") state._updateBlunderGuardBtn();
                if (typeof state._updateCheckmateTypeBtn === "function") state._updateCheckmateTypeBtn();
                syncAllUI();
                applyTheme();
                applyMenuPosition();
                applyTallyPositionAndSize();
                applyLanguage();
                applyStreamerMode();
                applyCosmetics();
                PieceMods.apply();
                BoardMods.apply();
                MouseMods.applyStyle();
                if (typeof state._applyUiVisibility === "function") state._applyUiVisibility();
                refreshOverlayVis();

                if (!settings.moveAudio && prevMoveAudio) MoveAudio.stop();
                if (!settings.saveGameHistory && prevSaveHist) state.activeGameRecord = null;
                if (settings.openingBook) OpeningBook.ensureLoaded();
                if (settings.engineMode === "local" && (prevMode !== "local" || prevModelId !== settings.localModelId)) {
                    if (!state.localEngine && !state.engineLoadingInProgress) loadLocalEngine();
                    else if (state.localEngine && state.engineStatus === "ready" && getEngineById(settings.localModelId).format !== "onnx") {
                        sendEngineInitCommands(settings.localModelId);
                    }
                } else if (settings.engineMode === "local" && state.localEngine && state.engineStatus === "ready" && getEngineById(settings.localModelId).format !== "onnx") {
                    sendEngineInitCommands(settings.localModelId);
                }
                if (!isPuzzlePage() && isSupportedScriptPage()) {
                    if (settings.moveGrading && !prevGrading) initGraderEngine();
                    else if (!settings.moveGrading && prevGrading && !settings.autoSkill) destroyGraderEngine();
                }
                toggleAutoQueue();
                updateUI();
                return changeCount;
            };

            const readSavedPresets = () => {
                const raw = readGmOrLs(PRESETS_KEY, []);
                return Array.isArray(raw) ? raw.filter(p => p && typeof p.name === "string" && p.payload) : [];
            };
            const writeSavedPresets = (list) => {
                gmSave(PRESETS_KEY, list);
            };
            const syncPresetDropdown = (selectName = "") => {
                if (!selCfgPreset) return;
                const list = readSavedPresets();
                const prev = selectName || selCfgPreset.value;
                selCfgPreset.innerHTML = list.length
                    ? list.map(p => `<option value="${escapeHtml(p.name)}">${escapeHtml(p.name)}</option>`).join("")
                    : `<option value="">Saved Presets (0)</option>`;
                if (list.some(p => p.name === prev)) selCfgPreset.value = prev;
                const hasSel = Boolean(list.length && selCfgPreset.value);
                if (btnCfgPresetLoad) btnCfgPresetLoad.disabled = !hasSel;
                if (btnCfgPresetDel) btnCfgPresetDel.disabled = !hasSel;
            };
            state._syncConfigPresets = () => syncPresetDropdown();
            syncPresetDropdown();
            if (selCfgPreset) {
                selCfgPreset.onchange = () => {
                    const hasSel = Boolean(readSavedPresets().length && selCfgPreset.value);
                    if (btnCfgPresetLoad) btnCfgPresetLoad.disabled = !hasSel;
                    if (btnCfgPresetDel) btnCfgPresetDel.disabled = !hasSel;
                };
            }
            if (btnCfgPresetSave) {
                btnCfgPresetSave.onclick = () => {
                    const list = readSavedPresets();
                    const rawName = String(inpCfgPresetName?.value || "").trim().slice(0, 32);
                    const name = rawName || `Preset ${list.length + 1}`;
                    const entry = { name, payload: exportConfigPayload(), savedAt: Date.now() };
                    const idx = list.findIndex(p => p.name.toLowerCase() === name.toLowerCase());
                    if (idx !== -1) list[idx] = entry;
                    else list.unshift(entry);
                    writeSavedPresets(list.slice(0, 30));
                    if (inpCfgPresetName) inpCfgPresetName.value = "";
                    syncPresetDropdown(name);
                    setCfgStatus(`Saved preset "${name}".`, "#3fb950");
                };
            }
            if (btnCfgPresetLoad) {
                btnCfgPresetLoad.onclick = () => {
                    const name = selCfgPreset?.value;
                    if (!name) return;
                    const entry = readSavedPresets().find(p => p.name === name);
                    if (!entry?.payload) return;
                    const parsed = parseImportedConfig(JSON.stringify(entry.payload));
                    if (!parsed.ok) {
                        setCfgStatus(`Preset "${name}" is invalid.`, "#f85149");
                        return;
                    }
                    const cnt = applyParsedConfigObj(parsed);
                    setCfgStatus(`Loaded preset "${name}" (${cnt} change${cnt === 1 ? "" : "s"}).`, "#3fb950");
                };
            }
            if (btnCfgPresetDel) {
                btnCfgPresetDel.onclick = () => {
                    const name = selCfgPreset?.value;
                    if (!name) return;
                    const next = readSavedPresets().filter(p => p.name !== name);
                    writeSavedPresets(next);
                    syncPresetDropdown();
                    setCfgStatus(`Deleted preset "${name}".`, "#8b949e");
                };
            }

            const applyPendingCfg = () => {
                if (!pendingCfg) return;
                const changeCount = applyParsedConfigObj(pendingCfg.parsed);
                pendingCfg = null;
                if (cfgPendingBar) cfgPendingBar.style.display = "none";
                closeModalOv(cfgPreviewOv);
                setCfgStatus(`Applied ${changeCount} setting change${changeCount === 1 ? "" : "s"}.`, "#3fb950");
            };

            if (btnCfgExport) {
                btnCfgExport.onclick = () => {
                    try {
                        const fileName = downloadConfigJson(exportConfigPayload());
                        setCfgStatus(`Downloaded ${fileName}`, "#3fb950");
                    } catch (err) {
                        setCfgStatus(`Export failed: ${err?.message || err}`, "#f85149");
                    }
                };
            }
            if (btnCfgExportParts) {
                btnCfgExportParts.onclick = () => {
                    const allIds = new Set(getAllConfigSectionIds());
                    openConfigSectionsPicker({
                        mode: "export",
                        availableIds: allIds,
                        initialSelected: allIds,
                        onConfirm: (selectedSet) => {
                            try {
                                const fileName = downloadConfigJson(exportConfigPayload({ sections: selectedSet }), "-partial");
                                setCfgStatus(`Downloaded ${selectedSet.size} part${selectedSet.size === 1 ? "" : "s"}: ${fileName}`, "#3fb950");
                            } catch (err) {
                                setCfgStatus(`Export failed: ${err?.message || err}`, "#f85149");
                            }
                        }
                    });
                };
            }
            if (btnCfgImportParts) {
                btnCfgImportParts.onclick = () => {
                    if (!pendingCfg) return;
                    openConfigSectionsPicker({
                        mode: "import",
                        availableIds: pendingCfg.availableSections,
                        initialSelected: pendingCfg.selectedSections,
                        onConfirm: (selectedSet) => {
                            pendingCfg.selectedSections = selectedSet;
                            syncPendingBar();
                            setCfgStatus(`Selected ${selectedSet.size}/${pendingCfg.availableSections.size} part(s). Click Preview or Apply.`, "#58a6ff");
                        }
                    });
                };
            }
            if (btnCfgImport && inpCfgImport) {
                btnCfgImport.onclick = () => inpCfgImport.click();
                inpCfgImport.onchange = async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    try {
                        const text = typeof file.text === "function"
                            ? await file.text()
                            : await new Promise((resolve, reject) => {
                                const fr = new FileReader();
                                fr.onload = () => resolve(String(fr.result || ""));
                                fr.onerror = () => reject(fr.error || new Error("Read failed"));
                                fr.readAsText(file);
                            });
                        const parsed = parseImportedConfig(text);
                        if (!parsed.ok) {
                            pendingCfg = null;
                            if (cfgPendingBar) cfgPendingBar.style.display = "none";
                            setCfgStatus(parsed.error || "Invalid config file.", "#f85149");
                            return;
                        }
                        const availableSections = getAvailableSectionsForConfig(parsed);
                        pendingCfg = {
                            fileName: file.name || "config.json",
                            rawParsed: parsed,
                            parsed,
                            availableSections,
                            selectedSections: new Set(availableSections),
                            diffs: []
                        };
                        syncPendingBar();
                        setCfgStatus(pendingCfg.diffs.length ? "Loaded. Use Select Parts, Preview, or Apply." : "Config matches your current settings.", "#58a6ff");
                    } catch (err) {
                        pendingCfg = null;
                        if (cfgPendingBar) cfgPendingBar.style.display = "none";
                        setCfgStatus(`Could not read file: ${err?.message || err}`, "#f85149");
                    }
                };
            }
            if (btnCfgPreview) {
                btnCfgPreview.onclick = () => {
                    if (!pendingCfg) return;
                    openModalOv(cfgPreviewOv, () => {
                        openConfigPreview({
                            overlayEl: cfgPreviewOv,
                            modalEl: cfgPreviewModal,
                            pendingCfg,
                            onApply: applyPendingCfg,
                            onCancel: () => closeModalOv(cfgPreviewOv)
                        });
                    });
                };
            }
            if (btnCfgApply) btnCfgApply.onclick = applyPendingCfg;
            if (cfgPreviewOv) cfgPreviewOv.onclick = (e) => { if (e.target === cfgPreviewOv) closeModalOv(cfgPreviewOv); };
        }

        Object.assign(exports, { bindVisualsModal });
    });

    // --- module: ui/bind-controls.js ---
    __BC.define("ui/bind-controls.js", function (module, exports, require) {
        const { getEngineById } = require("engines/registry.js");
        const { state, settings } = require("core/state.js");
        const { sfDbg, isCgSite, isMobileDevice, isPuzzlePage, isLichessTrainingPage, isPzStopRatingReached, isSupportedScriptPage, getActiveDepth, isAutoRunOn, isAutoMoveOn, isSimMouseOn, isSilentOn, getActiveGame, isFairyVariantContext } = require("core/config.js");
        const { getSiteKey, gmSave, saveSetting } = require("core/storage.js");
        const { getRawBoardFEN, sanitizeFEN } = require("chess/board-fen.js");
        const { _cgCache, syncCgState } = require("chess/chessground-adapter.js");
        const { isOverlayHidden, applyStreamerMode, applyCosmetics } = require("features/cosmetics-streamer.js");
        const { MouseMods } = require("features/studio-mods.js");
        const { MusicPlayer } = require("features/music-player.js");
        const { GameHistory } = require("features/game-history.js");
        const { MoveAudio } = require("features/move-audio.js");
        const { OpeningBook } = require("chess/openings-book.js");
        const { Visuals, isActiveGameInProgress } = require("visuals/visual-manager.js");
        const { SimCursor } = require("visuals/sim-cursor.js");
        const { isMaiaLocalActive, PromoVisual } = require("visuals/grade-promo-visuals.js");
        const { DefenseVisual } = require("visuals/tactical-overlays.js");
        const { PV, MultiBest } = require("visuals/pv-multibest.js");
        const { EvalBar } = require("visuals/eval-bar.js");
        const { sendEngineInitCommands } = require("engines/engine-core.js");
        const { destroyGraderEngine, initGraderEngine, enqueueGraderFen } = require("engines/grader.js");
        const { loadLocalEngine, cancelLocalDownload } = require("engines/loader.js");
        const { getAutoSkillBounds, getAutoSkillRange, getLatestEvalForYou, computeAutoSkillElo, computeGoalRatingAutoSkillPreset, AUTO_SKILL_TC_PRESETS, getAutoSkillTcPresetById, resolveAutoSkillTcSelection, getSkillReductionProfile, getHumanTimeScale } = require("analysis/human-gradient.js");
        const { analyze, updateCalculatedDelay, isUserTurn, triggerAutoMove, getActiveModelTitle, formatMoveResult, formatLiveResult } = require("analysis/dispatch.js");
        const { cancelHoverMove, tryPremoveMove } = require("automation/hover-premove.js");
        const { cancelOppTurnPrecompute } = require("automation/precompute.js");
        const { updateAutoQueueProgressUI, stopAutoQueueLimitReached, checkAutoQueue, toggleAutoQueue, resetSettings } = require("automation/auto-queue.js");
        const { getCcDomMoveInfo } = require("automation/game-transitions.js");
        const { syncColor, triggerTransientAnim, openModalOv, closeModalOv, applyMenuPosition, updateLocalSettingsUI } = require("ui/theme.js");
        const { scheduleEnforceBounds, updateUI } = require("ui/update-ui.js");
        const { t, renderLangList } = require("i18n/index.js");
        const { bindUnifiedDrag, bindSettingControl: bind } = require("ui/bind-helpers.js");
        const { checkPerfPresetDeviation } = require("ui/bind-local-modal.js");

        function bindMainControls(shadow) {
            // MODE SWITCHER
            const setMode = (m) => {
                if (m !== "local") m = "cloud";
                saveSetting("engineMode", m);
                state.ui.segCloud.classList.toggle("active", m === "cloud");
                state.ui.segLocal.classList.toggle("active", m === "local");
                state.isThinking = false;
                state.lastSanitizedBoardFEN = "";
                if (m === "local") {
                    if (state.currentCloudRequest) {
                        try { state.currentCloudRequest.abort(); } catch(_) {}
                        state.currentCloudRequest = null;
                    }
                    if (!state.localEngine && !state.engineLoadingInProgress) loadLocalEngine();
                } else {
                    if (state.engineLoadingInProgress || state.engineStatus === "loading") {
                        cancelLocalDownload();
                        state.pendingFen = null;
                        state.pendingDepth = null;
                        state.lastSanitizedBoardFEN = "";
                    }
                    if (state.isLocalSearching && state.localEngine) {
                        try { state.localEngine.postMessage("stop"); } catch(_) {}
                        state.isLocalSearching = false;
                    }
                    if (state.currentCloudRequest) {
                        try { state.currentCloudRequest.abort(); } catch(_) {}
                        state.currentCloudRequest = null;
                    }
                    if (settings.openingBook) OpeningBook.ensureLoaded();
                    if (!isPuzzlePage() && isSupportedScriptPage() && settings.moveGrading && !state.graderEngine && !state.graderLoading) initGraderEngine();
                }
                if (typeof state._renderAutoSkillSlider === "function") state._renderAutoSkillSlider(true);
                updateUI();
            };
            state.ui.segCloud.onclick = () => setMode("cloud");
            state.ui.segLocal.onclick = () => setMode("local");

            state.ui.selMenuPos.value = settings.menuPosition;
            state.ui.btnAnalyze.onclick = () => {
                sfDbg("BTN_ANALYZE_CLICK", {
                    isThinking: state.isThinking,
                    best: state.currentBestMove,
                    playInFlight: state._playMoveInFlight,
                    userTurn: isUserTurn(getActiveGame()),
                    autoMove: isAutoMoveOn(),
                    autoRun: isAutoRunOn(),
                    fen: state.lastSeenFEN
                });
                state._blunderGuardPausedFen = "";
                if (state._autoMoveTimerId) { clearTimeout(state._autoMoveTimerId); state._autoMoveTimerId = null; }
                if (isCgSite()) {
                    syncCgState();
                    state.isBrowsingHistory = (_cgCache.viewedPly < _cgCache.latestPly);
                } else if (!isPuzzlePage() && typeof getCcDomMoveInfo === "function") {
                    const ccB = getCcDomMoveInfo().domBrowsing;
                    if (ccB === false) state.isBrowsingHistory = false;
                }
                state.isThinking = false;
                state._pzMoveLockUntil = 0;
                state._pzAttemptedMove = null;
                state._attemptedStartPosMove = false;
                state._playMoveInFlight = 0;
                state._premoveGraceUntil = 0;
                state._turnIdleSince = 0;
                state._hoverDropScheduled = false;
                state._hoverDropScheduledAt = 0;
                SimCursor._moveGen = (SimCursor._moveGen || 0) + 1;
                SimCursor.abortMarkings();
                SimCursor.abortAttempt();
                cancelHoverMove();
                SimCursor.active = false;
                SimCursor.setDragging(false);
                state.currentBestMove = null;
                state.lastSanitizedBoardFEN = "";
                state._varUnsupportedClearedKey = "";
                const forcedFen = sanitizeFEN(getRawBoardFEN()) || "";
                state._manualAnalyzeFen = forcedFen;
                state._pendingManualAnalyze = Boolean(forcedFen);
                if (!forcedFen) {
                    state.lastMoveResult = formatMoveResult(getActiveModelTitle(), "No FEN", "--");
                    state.lastLiveResult = formatLiveResult("!", { text: "No Board FEN", color: "#f85149" }, "", "Could not read board position.");
                    updateUI();
                    return;
                }
                if ((settings.engineMode === "local" || isFairyVariantContext(getActiveGame())) && !state.localEngine && !state.engineLoadingInProgress) {
                    loadLocalEngine(true);
                }
                analyze(getActiveDepth(), forcedFen, true);
            };

            state.ui.btnReset.onclick = resetSettings;
            state.ui.btnVisuals.onclick = () => openModalOv(state.ui.modalOv, () => syncColor());
            state.ui.modalClose.onclick = () => closeModalOv(state.ui.modalOv);
            if (state.ui.btnLang) {
                state.ui.btnLang.onclick = () => openModalOv(state.ui.langModalOv, () => renderLangList());
            }
            if (state.ui.btnDiscord) {
                state.ui.btnDiscord.onclick = () => {
                    window.open("https://discord.gg/Er5uRRpjmq", "_blank", "noopener,noreferrer");
                };
            }
            if (state.ui.discordToastClose) {
                state.ui.discordToastClose.onclick = () => {
                    const toast = state.ui?.discordToast;
                    if (!toast) return;
                    toast.classList.remove("visible");
                    clearTimeout(toast._hideTimer);
                    toast._hideTimer = setTimeout(() => {
                        if (!toast.classList.contains("visible")) toast.style.display = "none";
                    }, 380);
                };
            }
            if (state.ui.langModalClose) state.ui.langModalClose.onclick = () => closeModalOv(state.ui.langModalOv);
            if (state.ui.langModalOv) state.ui.langModalOv.onclick = (e) => { if (e.target === state.ui.langModalOv) closeModalOv(state.ui.langModalOv); };
            MusicPlayer.bindUI();
            GameHistory.bindUI();


            const toggleMin = () => {
                const panel = state.ui.panel;
                const isCollapsing = !panel.classList.contains("minified");

                // Capture expanded dimensions before the compact CSS becomes active.
                // This also settles any in-progress resize before the mode transition.
                if (isCollapsing && typeof state._capturePanelDimensionsForCollapse === "function") {
                    state._capturePanelDimensionsForCollapse();
                }

                const isMiniNow = panel.classList.toggle("minified");
                const sKey = getSiteKey();
                gmSave(`bot_${sKey}_isMini`, isMiniNow);
                panel.classList.remove("sf-startup-anim", "sf-panel-expand", "sf-hud-pop", "sf-preview-pop");
                if (!isMiniNow) {
                    if (typeof state._restorePanelDimensions === "function") state._restorePanelDimensions();
                    else applyMenuPosition();
                    triggerTransientAnim(panel, "sf-panel-expand", 360, true);
                } else {
                    applyMenuPosition();
                    triggerTransientAnim(panel, "sf-hud-pop", 320, true);
                }
            };
            state.ui.minBtn.onclick = (e) => { e.stopPropagation(); toggleMin(); };

            const getDragBounds = () => {
                const vv = window.visualViewport;
                const vvScale = Number(vv?.scale);
                const isPinch = Number.isFinite(vvScale) && Math.abs(vvScale - 1) > 0.05;
                const docEl = document.documentElement;
                const vw = isPinch ? (docEl?.clientWidth || window.innerWidth) : (vv?.width || docEl?.clientWidth || window.innerWidth);
                const vh = isPinch ? (docEl?.clientHeight || window.innerHeight) : (vv?.height || docEl?.clientHeight || window.innerHeight);
                const margin = Math.min(8, Math.max(0, Math.min(vw, vh) / 2));
                return { vw, vh, margin };
            };

            if (state.ui.miniHud) {
                let hudStartPt = null, hudOffset = null, hudMoved = false, hudLastPos = null;
                bindUnifiedDrag(state.ui.miniHud,
                    (e, pt) => {
                        if (state._panelResizeActive) return false;
                        state.ui.panel.classList.remove("sf-startup-anim", "sf-panel-expand", "sf-hud-pop", "sf-preview-pop");
                        state.ui.panel.style.transform = "none";
                        const r = state.ui.panel.getBoundingClientRect();
                        hudStartPt = pt;
                        hudOffset = { x: pt.x - r.left, y: pt.y - r.top };
                        hudMoved = false;
                        hudLastPos = null;
                    },
                    (mv, pt) => {
                        if (!hudMoved && Math.hypot(pt.x - hudStartPt.x, pt.y - hudStartPt.y) > 4) {
                            hudMoved = true;
                            if (settings.menuPosition !== "custom") { saveSetting("menuPosition", "custom"); state.ui.selMenuPos.value = "custom"; }
                        }
                        if (!hudMoved) return;
                        const { vw, vh, margin } = getDragBounds();
                        const r = state.ui.panel.getBoundingClientRect();
                        const x = Math.round(Math.max(margin, Math.min(pt.x - hudOffset.x, vw - (r.width || state.ui.panel.offsetWidth) - margin)));
                        const y = Math.round(Math.max(margin, Math.min(pt.y - hudOffset.y, vh - (r.height || state.ui.panel.offsetHeight) - margin)));
                        state.ui.panel.style.left = x + "px"; state.ui.panel.style.top = y + "px";
                        state.ui.panel.style.right = "auto"; state.ui.panel.style.bottom = "auto";
                        hudLastPos = { x, y };
                    },
                    () => {
                        if (!hudMoved) { toggleMin(); return; }
                        if (hudLastPos) {
                            const sKey = getSiteKey();
                            gmSave(`bot_${sKey}_pX`, hudLastPos.x);
                            gmSave(`bot_${sKey}_pY`, hudLastPos.y);
                        }
                    }
                );
            }

            state.ui.selMenuPos.onchange = (e) => { saveSetting("menuPosition", e.target.value); applyMenuPosition(); };

            let hdrStartPt = null, hdrOffset = null, hdrMoved = false, hdrLastPos = null;
            bindUnifiedDrag(state.ui.header,
                (e, pt) => {
                    if (state._panelResizeActive) return false;
                    if (e.target?.closest?.("button, #minBtn, .sf-panel-resize-handle")) return false;
                    if (state.ui.panel.classList.contains("minified")) return false;
                    state.ui.panel.classList.remove("sf-startup-anim", "sf-panel-expand", "sf-hud-pop", "sf-preview-pop");
                    state.ui.panel.style.transform = "none";
                    const r = state.ui.panel.getBoundingClientRect();
                    hdrStartPt = pt;
                    hdrOffset = { x: pt.x - r.left, y: pt.y - r.top };
                    hdrMoved = false;
                    hdrLastPos = null;
                },
                (mv, pt) => {
                    if (!hdrMoved && Math.hypot(pt.x - hdrStartPt.x, pt.y - hdrStartPt.y) > 4) {
                        hdrMoved = true;
                        if (settings.menuPosition !== "custom") { saveSetting("menuPosition", "custom"); state.ui.selMenuPos.value = "custom"; }
                    }
                    if (!hdrMoved) return;
                    const { vw, vh, margin } = getDragBounds();
                    const r = state.ui.panel.getBoundingClientRect();
                    const x = Math.round(Math.max(margin, Math.min(pt.x - hdrOffset.x, vw - (r.width || state.ui.panel.offsetWidth) - margin)));
                    const y = Math.round(Math.max(margin, Math.min(pt.y - hdrOffset.y, vh - (r.height || state.ui.panel.offsetHeight) - margin)));
                    state.ui.panel.style.left = x + "px"; state.ui.panel.style.top = y + "px";
                    state.ui.panel.style.right = "auto"; state.ui.panel.style.bottom = "auto";
                    hdrLastPos = { x, y };
                },
                () => {
                    if (hdrMoved && hdrLastPos) {
                        const sKey = getSiteKey();
                        gmSave(`bot_${sKey}_pX`, hdrLastPos.x);
                        gmSave(`bot_${sKey}_pY`, hdrLastPos.y);
                    }
                }
            );

            if (typeof state._destroyPanelControlsRo === "function") state._destroyPanelControlsRo();
            if (typeof ResizeObserver === "function") {
                const panelControlsRo = new ResizeObserver((entries) => {
                    if (state._panelResizeActive || state._uiDragging) return;
                    if (state._lastPanelResizeEndAt && (performance.now() - state._lastPanelResizeEndAt) < 600) return;
                    const p = state.ui?.panel;
                    if (!p || p.classList.contains("minified") || ["sf-startup-anim", "sf-panel-expand", "sf-hud-pop", "sf-preview-pop"].some((c) => p.classList.contains(c))) return;
                    const entry = entries?.[0];
                    const bb = entry?.borderBoxSize;
                    const box = Array.isArray(bb) ? bb[0] : bb;
                    const rawW = Number(box?.inlineSize);
                    const rawH = Number(box?.blockSize);
                    const curW = Math.round((Number.isFinite(rawW) && rawW > 0) ? rawW : (p.offsetWidth || entry?.contentRect?.width || 0));
                    const curH = Math.round((Number.isFinite(rawH) && rawH > 0) ? rawH : (p.offsetHeight || entry?.contentRect?.height || 0));
                    if (
                        typeof state._lastPanelObsW === "number" &&
                        typeof state._lastPanelObsH === "number" &&
                        Math.abs(state._lastPanelObsW - curW) <= 2 &&
                        Math.abs(state._lastPanelObsH - curH) <= 2
                    ) return;
                    state._lastPanelObsW = curW;
                    state._lastPanelObsH = curH;
                    // Only trigger bounds correction if an edge genuinely protrudes outside the viewport.
                    const r = p.getBoundingClientRect();
                    const docEl = document.documentElement;
                    const vw = docEl?.clientWidth || window.innerWidth;
                    const vh = docEl?.clientHeight || window.innerHeight;
                    if (r.left < 4 || r.top < 4 || r.right > vw - 4 || r.bottom > vh - 4) {
                        scheduleEnforceBounds();
                    }
                });
                panelControlsRo.observe(state.ui.panel);
                state._destroyPanelControlsRo = () => {
                    try { panelControlsRo.disconnect(); } catch (_) {}
                    state._destroyPanelControlsRo = null;
                };
            }

            if (state.ui.selFakeTitle) {
                state.ui.selFakeTitle.onchange = (e) => {
                    saveSetting("fakeTitle", e.target.value);
                    applyCosmetics();
                };
            }
            if (state.ui.selFakeBadge) {
                state.ui.selFakeBadge.onchange = (e) => {
                    saveSetting("fakeMembership", e.target.value);
                    applyCosmetics();
                };
            }
            if (state.ui.mobileUnhideSpot) {
                let lastSpotTapAt = 0;
                const onSpotTap = (e) => {
                    if (state.uiVisible) return;
                    e.preventDefault();
                    e.stopPropagation();
                    const now = Date.now();
                    if (lastSpotTapAt && (now - lastSpotTapAt) <= 550) {
                        lastSpotTapAt = 0;
                        state.uiVisible = true;
                        saveSetting("uiHidden", false);
                        if (typeof state._applyUiVisibility === "function") state._applyUiVisibility();
                    } else {
                        lastSpotTapAt = now;
                    }
                };
                onSpotTap._sfOwn = true;
                state.ui.mobileUnhideSpot.addEventListener("click", onSpotTap, false);
            }
            if (state.ui.chkStreamer) {
                state.ui.chkStreamer.onchange = (e) => {
                    saveSetting("streamerMode", e.target.checked);
                    if (state.ui.rowStreamerOpts) state.ui.rowStreamerOpts.style.display = (e.target.checked && !settings.collapsedSubpanels?.streamer) ? "flex" : "none";
                    applyStreamerMode();
                    applyCosmetics();
                    MouseMods.applyStyle();
                    if (typeof state._refreshOverlayVis === "function") state._refreshOverlayVis();
                    if (e.target.checked && typeof state._flashMobileUnhideSpot === "function") {
                        state._flashMobileUnhideSpot(state.uiVisible ? "preview" : "armed");
                    }
                    updateUI();
                };
            }
            if (state.ui.selStreamerStyle) {
                state.ui.selStreamerStyle.onchange = (e) => {
                    saveSetting("streamerStyle", e.target.value);
                    applyStreamerMode();
                };
            }
            if (state.ui.selStreamerMouse) {
                state.ui.selStreamerMouse.onchange = (e) => {
                    saveSetting("streamerMousePreset", e.target.value || "custom");
                    MouseMods.applyStyle();
                    if (state._simMouse && isSimMouseOn()) SimCursor.move(state._simMouse.x, state._simMouse.y, false);
                };
            }
            if (state.ui.inpStreamerName) {
                const syncFakeName = (e) => {
                    saveSetting("streamerFakeName", String(e.target.value || "").trim().slice(0, 32));
                    state._lastStreamerKey = "";
                    state._lastCosmeticKey = "";
                    applyStreamerMode();
                    applyCosmetics();
                };
                state.ui.inpStreamerName.oninput = syncFakeName;
                state.ui.inpStreamerName.onchange = syncFakeName;
            }
            if (state.ui.selStreamerCountry) {
                state.ui.selStreamerCountry.onchange = (e) => {
                    saveSetting("streamerFakeCountry", e.target.value || "off");
                    state._lastStreamerKey = "";
                    state._lastCosmeticKey = "";
                    applyStreamerMode();
                    applyCosmetics();
                };
            }
            const applyFakeAvatarVal = (raw, syncInput = false) => {
                saveSetting("streamerFakeAvatar", String(raw || "").trim());
                if (syncInput && state.ui.inpStreamerAvatar) state.ui.inpStreamerAvatar.value = settings.streamerFakeAvatar || "";
                if (state.ui.btnStreamerAvatarClear) state.ui.btnStreamerAvatarClear.style.display = settings.streamerFakeAvatar ? "inline-flex" : "none";
                state._lastStreamerKey = "";
                state._lastCosmeticKey = "";
                applyStreamerMode();
                applyCosmetics();
            };
            if (state.ui.inpStreamerAvatar) {
                state.ui.inpStreamerAvatar.oninput = (e) => applyFakeAvatarVal(e.target.value, false);
                state.ui.inpStreamerAvatar.onchange = (e) => applyFakeAvatarVal(e.target.value, true);
            }
            if (state.ui.btnStreamerAvatarClear) {
                state.ui.btnStreamerAvatarClear.onclick = () => applyFakeAvatarVal("", true);
            }
            if (state.ui.btnStreamerAvatarUpload && state.ui.inpStreamerAvatarFile) {
                state.ui.btnStreamerAvatarUpload.onclick = () => state.ui.inpStreamerAvatarFile.click();
                state.ui.inpStreamerAvatarFile.onchange = (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                        const dataUrl = String(reader.result || "");
                        if (!dataUrl) return;
                        if (dataUrl.length <= 350000) {
                            applyFakeAvatarVal(dataUrl, true);
                            return;
                        }
                        if (file.type === "image/gif") {
                            alert("GIF exceeds ~250 KB limit. Use an HTTPS URL or a smaller GIF.");
                            return;
                        }
                        try {
                            const img = new Image();
                            img.onload = () => {
                                const c = document.createElement("canvas");
                                c.width = 96; c.height = 96;
                                const ctx = c.getContext("2d");
                                if (ctx) {
                                    ctx.drawImage(img, 0, 0, 96, 96);
                                    applyFakeAvatarVal(c.toDataURL("image/webp", 0.85), true);
                                }
                            };
                            img.src = dataUrl;
                        } catch (_) {}
                    };
                    reader.readAsDataURL(file);
                };
            }
            if (state.ui.chkStreamerOverlays) {
                state.ui.chkStreamerOverlays.onchange = (e) => {
                    saveSetting("streamerHideOverlays", e.target.checked);
                    if (typeof state._refreshOverlayVis === "function") state._refreshOverlayVis();
                    updateUI();
                };
            }
            if (state.ui.chkHideMainUi) {
                state.ui.chkHideMainUi.onchange = (e) => {
                    if (e.target.checked && !settings.hideUiConfirmed && !isMobileDevice()) {
                        e.target.checked = false;
                        if (typeof state._requestHideMainUi === "function") state._requestHideMainUi();
                        return;
                    }
                    state.uiVisible = !e.target.checked;
                    saveSetting("uiHidden", !state.uiVisible);
                    if (typeof state._applyUiVisibility === "function") state._applyUiVisibility();
                };
            }
            if (state.ui.btnStreamerHideUI) {
                state.ui.btnStreamerHideUI.onclick = () => {
                    if (typeof state._openHideUiModal === "function") state._openHideUiModal("general");
                    else if (state.ui?.hideItemsModalOv) openModalOv(state.ui.hideItemsModalOv);
                };
            }
            if (state.ui.chkMoveAudio) {
                state.ui.chkMoveAudio.onchange = (e) => {
                    const on = Boolean(e.target.checked);
                    saveSetting("moveAudio", on);
                    if (state.ui.rowMoveAudioOpts) state.ui.rowMoveAudioOpts.style.display = (on && !settings.collapsedSubpanels?.moveAudio) ? "flex" : "none";
                    if (on) {
                        MoveAudio.prime();
                        MoveAudio.resetKeys();
                    } else {
                        MoveAudio.stop();
                    }
                };
            }
            if (state.ui.selMoveAudioMode) {
                state.ui.selMoveAudioMode.onchange = (e) => {
                    const v = ["best", "played", "both"].includes(e.target.value) ? e.target.value : "best";
                    saveSetting("moveAudioMode", v);
                    MoveAudio.resetKeys();
                };
            }
            if (state.ui.selMoveAudioStyle) {
                state.ui.selMoveAudioStyle.onchange = (e) => {
                    const v = e.target.value === "semantic" ? "semantic" : "standard";
                    saveSetting("moveAudioStyle", v);
                    MoveAudio.resetKeys();
                };
            }
            if (state.ui.inpMoveAudioRate) {
                state.ui.inpMoveAudioRate.oninput = (e) => {
                    const v = Math.min(1.6, Math.max(0.7, parseFloat(e.target.value) || 1.0));
                    saveSetting("moveAudioRate", v);
                    if (state.ui.lblMoveAudioRate) state.ui.lblMoveAudioRate.textContent = v.toFixed(1) + "x";
                };
            }
            if (state.ui.inpMoveAudioVol) {
                state.ui.inpMoveAudioVol.oninput = (e) => {
                    const v = Math.min(1.0, Math.max(0.1, parseFloat(e.target.value) || 0.9));
                    saveSetting("moveAudioVolume", v);
                    if (state.ui.lblMoveAudioVol) state.ui.lblMoveAudioVol.textContent = Math.round(v * 100) + "%";
                };
            }
            if (state.ui.btnMoveAudioTest) {
                state.ui.btnMoveAudioTest.onclick = () => MoveAudio.test();
            }

            bind(state.ui.chkOpeningBook, "openingBook", "chk");
            if (state.ui.chkOpeningBook) {
                state.ui.chkOpeningBook.addEventListener("change", (e) => {
                    if (state.ui.rowOpeningBookOpts) state.ui.rowOpeningBookOpts.style.display = e.target.checked ? "flex" : "none";
                    if (e.target.checked) OpeningBook.ensureLoaded();
                });
            }
            bind(state.ui.chkForceOpening, "forceOpening", "chk");
            if (state.ui.chkForceOpening) {
                state.ui.chkForceOpening.addEventListener("change", (e) => {
                    const modalChk = state.shadow?.getElementById("chkOpeningsForce");
                    if (modalChk) modalChk.checked = e.target.checked;
                });
            }
            shadow.querySelectorAll(".sub-fold-btn[data-fold]").forEach((btn) => {
                btn.addEventListener("click", (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const key = btn.dataset.fold;
                    if (!key) return;
                    const cur = Boolean(settings.collapsedSubpanels?.[key]);
                    const next = { ...(settings.collapsedSubpanels || {}), [key]: !cur };
                    saveSetting("collapsedSubpanels", next);
                    updateUI();
                });
            });
            const toggleCardFold = (key) => {
                if (!key) return;
                const nextCollapsed = !Boolean(settings.collapsedSubpanels?.[key]);
                saveSetting("collapsedSubpanels", { ...(settings.collapsedSubpanels || {}), [key]: nextCollapsed });
                shadow.querySelectorAll(`[data-card="${key}"]`).forEach((card) => {
                    card.dataset.collapsed = nextCollapsed ? "true" : "false";
                });
                shadow.querySelectorAll(`.card-fold-btn[data-cardfold="${key}"]`).forEach((btn) => {
                    btn.setAttribute("aria-expanded", nextCollapsed ? "false" : "true");
                });
            };
            shadow.querySelectorAll("[data-cardfold-hdr]").forEach((hdr) => {
                hdr.addEventListener("click", (e) => {
                    if (e.target?.closest?.("input, select, label.switch-row-lbl, .switch-pill")) return;
                    e.preventDefault();
                    e.stopPropagation();
                    toggleCardFold(hdr.dataset.cardfoldHdr);
                });
            });

            bind(state.ui.chkMove, "autoMove", "chk");
            bind(state.ui.chkBlunderGuard, "blunderGuard", "chk");
            if (state.ui.chkBlunderGuard) {
                state.ui.chkBlunderGuard.addEventListener("change", (e) => {
                    state._blunderGuardPausedFen = "";
                    if (e.target.checked) {
                        if (settings.moveGrading) {
                            initGraderEngine();
                            if (state.lastSeenFEN) enqueueGraderFen(state.lastSeenFEN, true);
                        }
                    } else if (!settings.moveGrading && !settings.autoSkill && !(settings.showMultiBest && isMaiaLocalActive())) {
                        destroyGraderEngine();
                    }
                    if (typeof state._refreshBlunderGuardVisuals === "function") state._refreshBlunderGuardVisuals();
                });
            }
            bind(state.ui.chkSimulateMouse, "simulateMouse", "chk");
            bind(state.ui.chkSimMarkings, "simThinkMarkings", "chk");
            if (state.ui.chkSimMarkings) {
                state.ui.chkSimMarkings.addEventListener("change", (e) => {
                    if (!e.target.checked) {
                        SimCursor.abortMarkings();
                        SimCursor.clearThinkMarkings();
                    }
                    checkPerfPresetDeviation("simThinkMarkings");
                });
            }
            bind(state.ui.chkSimCuriosity, "simCuriosity", "chk");
            if (state.ui.chkSimCuriosity) {
                state.ui.chkSimCuriosity.addEventListener("change", () => {
                    checkPerfPresetDeviation("simCuriosity");
                });
            }
            bind(state.ui.chkPremove, "autoPremove", "chk");
            bind(state.ui.chkPremoveScrambleOnly, "premoveScrambleOnly", "chk");
            bind(state.ui.chkPlayInsufDraw, "playInsufficientDraw", "chk");
            bind(state.ui.chkAutoAbort, "autoAbortLowGames", "chk");
            if (state.ui.chkAutoAbort) {
                state.ui.chkAutoAbort.addEventListener("change", (e) => {
                    if (state.ui.rowAutoAbortGames) state.ui.rowAutoAbortGames.style.display = e.target.checked ? "flex" : "none";
                });
            }
            if (state.ui.inpAutoAbortMinGames) {
                state.ui.inpAutoAbortMinGames.addEventListener("change", (e) => {
                    const v = Math.min(5000, Math.max(1, parseInt(e.target.value, 10) || 150));
                    e.target.value = v;
                    saveSetting("autoAbortMinGames", v);
                });
            }
            bind(state.ui.chkAutoDraw, "autoDrawEnabled", "chk");
            if (state.ui.chkPremove) {
                state.ui.chkPremove.addEventListener("change", (e) => {
                    if (state.ui.rowPremoveScrOnly) state.ui.rowPremoveScrOnly.style.display = e.target.checked ? "flex" : "none";
                });
            }
            bind(state.ui.chkHover, "autoHover", "chk");
            if (state.ui.chkHover) {
                state.ui.chkHover.addEventListener("change", (e) => {
                    if (!e.target.checked) cancelHoverMove();
                });
            }
            const applyAutoMoveState = (on, triggerNow = false) => {
                const enabled = Boolean(on);
                if (enabled) {
                    state._blunderGuardPausedFen = "";
                    if (!state.currentBestMove && !state.isThinking) state.lastSanitizedBoardFEN = "";
                }
                saveSetting("autoMove", enabled);
                if (state.ui.chkMove) state.ui.chkMove.checked = enabled;
                if (state.ui.rowAutoMoveOpts) state.ui.rowAutoMoveOpts.style.display = (enabled && !settings.collapsedSubpanels?.autoMove) ? "flex" : "none";
                if (state.ui.rowSimulateMouse) state.ui.rowSimulateMouse.style.display = enabled ? "flex" : "none";
                if (state.ui.rowSimMouseOpts) state.ui.rowSimMouseOpts.style.display = (enabled && settings.simulateMouse && !settings.collapsedSubpanels?.simMouse) ? "flex" : "none";
                if (state.ui.rowMoveKeybind) state.ui.rowMoveKeybind.style.display = enabled ? "none" : "flex";
                if (!enabled) {
                    if (state._autoMoveTimerId) { clearTimeout(state._autoMoveTimerId); state._autoMoveTimerId = null; }
                    state._siteMouseDown = false;
                    cancelOppTurnPrecompute();
                    SimCursor.abortMarkings();
                    cancelHoverMove();
                    SimCursor.hide();
                } else {
                    if (isSimMouseOn()) {
                        if (!isSilentOn() && !isOverlayHidden("arrows")) {
                            const pt = SimCursor.getLivePt();
                            SimCursor.move(pt.x, pt.y, false);
                        }
                        if (isActiveGameInProgress() && !document.hidden && !state._uiDragging) {
                            SimCursor.ensureIdle();
                        }
                    }
                    if (triggerNow) triggerAutoMove();
                }
                updateUI();
            };
            state._setAutoMoveEnabled = (on) => applyAutoMoveState(on, true);
            if (state.ui.chkMove) {
                state.ui.chkMove.addEventListener("change", (e) => applyAutoMoveState(e.target.checked, false));
            }
            if (state.ui.chkSimulateMouse) {
                state.ui.chkSimulateMouse.addEventListener("change", (e) => {
                    if (state.ui.rowSimMouseOpts) state.ui.rowSimMouseOpts.style.display = (settings.autoMove && e.target.checked && !settings.collapsedSubpanels?.simMouse) ? "flex" : "none";
                    if (!e.target.checked) {
                        state._siteMouseDown = false;
                        SimCursor.abortMarkings();
                        SimCursor.abortAttempt();
                        cancelHoverMove();
                        SimCursor.hide();
                    } else if (isSimMouseOn()) {
                        if (!isSilentOn() && !isOverlayHidden("arrows")) {
                            const pt = SimCursor.getLivePt();
                            SimCursor.move(pt.x, pt.y, false);
                        }
                        if (isActiveGameInProgress() && !document.hidden && !state._uiDragging) {
                            SimCursor.ensureIdle();
                        }
                    }
                });
            }
            if (state.ui.chkPremove) {
                state.ui.chkPremove.addEventListener("change", (e) => {
                    if (e.target.checked && state._hoverState && !isUserTurn(getActiveGame())) {
                        const m = state._hoverState.move;
                        const f = state._hoverState.oppFen;
                        cancelHoverMove();
                        tryPremoveMove(m, f);
                    }
                });
            }
            bind(state.ui.chkHumanMode, "humanMode", "chk");
            bind(state.ui.selHumanPreset, "humanPreset", "val");
            if (state.ui.inpHumanTimeScale) {
                const applyTimeScale = (raw) => {
                    saveSetting("humanTimeScale", getHumanTimeScale(raw));
                    updateUI();
                };
                state.ui.inpHumanTimeScale.addEventListener("input", (e) => applyTimeScale(e.target.value));
                state.ui.inpHumanTimeScale.addEventListener("change", (e) => applyTimeScale(e.target.value));
            }
            if (state.ui.inpSkillReduction) {
                const describeSr = (lvl) => {
                    if (lvl <= 0) return t("srDescOff");
                    if (lvl < 50) return t("srDescLow");
                    if (lvl === 50) return t("srDescDefault");
                    if (lvl < 80) return t("srDescHigh");
                    if (lvl < 100) return t("srDescVeryHigh");
                    return t("srDescMax");
                };
                const applySr = (raw) => {
                    const v = Math.min(100, Math.max(0, Math.round(Number(raw))));
                    saveSetting("skillReduction", Number.isFinite(v) ? v : 50);
                    const sr = getSkillReductionProfile(settings.skillReduction);
                    if (state.ui.lblSkillReduction) {
                        const trLbl = t(sr.tierKey);
                        state.ui.lblSkillReduction.textContent = `${(trLbl && trLbl !== sr.tierKey) ? trLbl : sr.label} (${sr.level}%)`;
                    }
                    if (state.ui.lblSkillReductionDesc) {
                        state.ui.lblSkillReductionDesc.textContent = describeSr(sr.level);
                    }
                };
                state.ui.inpSkillReduction.addEventListener("input", (e) => applySr(e.target.value));
                state.ui.inpSkillReduction.addEventListener("change", (e) => applySr(e.target.value));
            }
            bind(state.ui.chkScrambleMode, "scrambleMode", "chk");
            if (state.ui.inpScrambleSec) {
                state.ui.inpScrambleSec.addEventListener("change", (e) => {
                    const v = Math.min(60, Math.max(1, Math.round(parseFloat(e.target.value) || 13)));
                    e.target.value = v;
                    saveSetting("scrambleThresholdSec", v);
                });
            }
            if (state.ui.inpScrambleMin) {
                state.ui.inpScrambleMin.addEventListener("change", (e) => {
                    const raw = parseFloat(e.target.value);
                    const v = Number.isNaN(raw) ? 0.2 : Math.min(3.0, Math.max(0, Math.round(raw * 10) / 10));
                    e.target.value = v;
                    saveSetting("scrambleMinDelay", v);
                    const curMax = parseFloat(settings.scrambleMaxDelay);
                    if (v > (Number.isNaN(curMax) ? 0.7 : curMax)) {
                        saveSetting("scrambleMaxDelay", v);
                        if (state.ui.inpScrambleMax) state.ui.inpScrambleMax.value = v;
                    }
                    if (typeof state._syncScrambleModeDesc === "function") state._syncScrambleModeDesc();
                });
            }
            if (state.ui.inpScrambleMax) {
                state.ui.inpScrambleMax.addEventListener("change", (e) => {
                    const rawMin = parseFloat(settings.scrambleMinDelay);
                    const minV = Number.isNaN(rawMin) ? 0.2 : Math.min(3.0, Math.max(0, rawMin));
                    const raw = parseFloat(e.target.value);
                    const v = Number.isNaN(raw) ? Math.max(minV, 0.7) : Math.min(3.0, Math.max(minV, Math.round(raw * 10) / 10));
                    e.target.value = v;
                    saveSetting("scrambleMaxDelay", v);
                    if (typeof state._syncScrambleModeDesc === "function") state._syncScrambleModeDesc();
                });
            }
            bind(state.ui.chkFlagOppMode, "flagOppMode", "chk");
            if (state.ui.inpFlagOppSec) {
                state.ui.inpFlagOppSec.addEventListener("change", (e) => {
                    const v = Math.min(10, Math.max(1, Math.round(parseFloat(e.target.value) || 3)));
                    e.target.value = v;
                    saveSetting("flagOppThresholdSec", v);
                });
            }
            if (state.ui.inpFlagOppMin) {
                state.ui.inpFlagOppMin.addEventListener("change", (e) => {
                    const raw = parseFloat(e.target.value);
                    const v = Number.isNaN(raw) ? 0.0 : Math.min(3.0, Math.max(0, Math.round(raw * 10) / 10));
                    e.target.value = v;
                    saveSetting("flagOppMinDelay", v);
                    const curMax = parseFloat(settings.flagOppMaxDelay);
                    if (v > (Number.isNaN(curMax) ? 0.1 : curMax)) {
                        saveSetting("flagOppMaxDelay", v);
                        if (state.ui.inpFlagOppMax) state.ui.inpFlagOppMax.value = v;
                    }
                });
            }
            if (state.ui.inpFlagOppMax) {
                state.ui.inpFlagOppMax.addEventListener("change", (e) => {
                    const rawMin = parseFloat(settings.flagOppMinDelay);
                    const minV = Number.isNaN(rawMin) ? 0.0 : Math.min(3.0, Math.max(0, rawMin));
                    const raw = parseFloat(e.target.value);
                    const v = Number.isNaN(raw) ? Math.max(minV, 0.1) : Math.min(3.0, Math.max(minV, Math.round(raw * 10) / 10));
                    e.target.value = v;
                    saveSetting("flagOppMaxDelay", v);
                });
            }
            bind(state.ui.chkEvalBar, "showEvalBar", "chk");
            bind(state.ui.chkMoveExplainer, "showMoveExplainer", "chk");
            if (state.ui.chkMoveExplainer) {
                state.ui.chkMoveExplainer.addEventListener("change", () => {
                    state._lastExpSig = "";
                    updateUI();
                });
            }
            if (state.ui.explainerHead) {
                const toggleExpOpen = () => {
                    state.explainerOpen = !state.explainerOpen;
                    state._lastExpSig = "";
                    updateUI();
                };
                state.ui.explainerHead.onclick = (e) => {
                    if (e.target?.closest?.(".exp-mode-pills")) return;
                    toggleExpOpen();
                };
                state.ui.explainerHead.onkeydown = (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        toggleExpOpen();
                    }
                };
            }
            if (state.ui.explainerTabBest) {
                state.ui.explainerTabBest.onclick = (e) => {
                    e.stopPropagation();
                    state.explainerMode = "best";
                    state._lastExpSig = "";
                    updateUI();
                };
            }
            if (state.ui.explainerTabLast) {
                state.ui.explainerTabLast.onclick = (e) => {
                    e.stopPropagation();
                    state.explainerMode = "last";
                    state._lastExpSig = "";
                    updateUI();
                };
            }
            if (state.ui.chkSaveHistory) {
                state.ui.chkSaveHistory.onchange = (e) => {
                    const on = Boolean(e.target.checked);
                    saveSetting("saveGameHistory", on);
                    if (!on) {
                        clearTimeout(GameHistory._saveTimer);
                        state.activeGameRecord = null;
                    } else if (!isPuzzlePage() && isSupportedScriptPage() && state.lastSeenFEN) {
                        const g = getActiveGame();
                        if (isCgSite()) GameHistory.startGame(state.lastSeenFEN, g, _cgCache.startFen, _cgCache.timeline);
                        else GameHistory.startGame(state.lastSeenFEN, g, state.ccTimeline?.[0]?.fen || state.lastSeenFEN, state.ccTimeline);
                        if (state.ui?.historyModalOv?.style.display === "flex") {
                            GameHistory.loadAll(() => GameHistory.renderHistoryList());
                        }
                    }
                };
            }
            if (state.ui.selFocus) {
                state.ui.selFocus.onchange = (e) => {
                    const val = e.target.value || "balanced";
                    const isMaiaNow = (settings.engineMode === "local" && getEngineById(settings.localModelId || "sf19_lite").format === "onnx");
                    if (isMaiaNow) {
                        saveSetting("maiaFocus", val);
                        if (["hyper_brilliant", "brilliant", "tal", "gambit", "traps"].includes(val)) initGraderEngine();
                    } else {
                        saveSetting("engineFocus", val);
                    }
                    updateUI();
                };
            }
            const bindFocusRange = (el, lbl, key, minV, maxV) => {
                if (!el) return;
                el.oninput = (e) => {
                    const v = Math.min(maxV, Math.max(minV, parseInt(e.target.value, 10) || 0));
                    if (lbl) lbl.textContent = v;
                    saveSetting(key, v);
                };
            };
            bindFocusRange(state.ui.inpFocusAtk, state.ui.lblFocusAtk, "focusAttack", 0, 100);
            bindFocusRange(state.ui.inpFocusSaf, state.ui.lblFocusSaf, "focusSafety", 0, 100);
            bindFocusRange(state.ui.inpFocusSim, state.ui.lblFocusSim, "focusSimplify", 0, 100);
            bindFocusRange(state.ui.inpFocusTol, state.ui.lblFocusTol, "focusTolerance", 10, 100);

            const renderAutoSkillSlider = (syncNums = true) => {
                const { floor, ceil, minE: mn, maxE: mx, avgE: av } = getAutoSkillRange();
                settings.autoSkillMin = mn; settings.autoSkillMax = mx; settings.autoSkillAvg = av;

                if (syncNums) {
                    if (state.ui.inpAutoSkillMin) { state.ui.inpAutoSkillMin.min = floor; state.ui.inpAutoSkillMin.max = ceil; state.ui.inpAutoSkillMin.value = mn; }
                    if (state.ui.inpAutoSkillMax) { state.ui.inpAutoSkillMax.min = floor; state.ui.inpAutoSkillMax.max = ceil; state.ui.inpAutoSkillMax.value = mx; }
                    if (state.ui.inpAutoSkillAvg) { state.ui.inpAutoSkillAvg.min = floor; state.ui.inpAutoSkillAvg.max = ceil; state.ui.inpAutoSkillAvg.value = av; }
                }
                const span = Math.max(1, ceil - floor);
                const toPct = (v) => ((v - floor) / span) * 100;
                const pMin = toPct(mn), pMax = toPct(mx), pAvg = toPct(av);
                if (state.ui.autoSkillFill) {
                    state.ui.autoSkillFill.style.left = pMin + "%";
                    state.ui.autoSkillFill.style.width = Math.max(0, pMax - pMin) + "%";
                }
                if (state.ui.autoSkillAvgTick) state.ui.autoSkillAvgTick.style.left = pAvg + "%";
                if (state.ui.autoSkillDotMin) state.ui.autoSkillDotMin.style.left = pMin + "%";
                if (state.ui.autoSkillDotMax) state.ui.autoSkillDotMax.style.left = pMax + "%";

                const singleVal = mn === mx;
                let lblMinPos = Math.max(10, Math.min(90, pMin));
                let lblMaxPos = Math.max(10, Math.min(90, pMax));
                if (!singleVal && (lblMaxPos - lblMinPos < 28)) {
                    const mid = (lblMinPos + lblMaxPos) / 2;
                    lblMinPos = Math.max(10, mid - 14);
                    lblMaxPos = Math.min(90, mid + 14);
                    if (lblMaxPos - lblMinPos < 28) {
                        if (lblMinPos <= 10) lblMaxPos = Math.min(90, 10 + 28);
                        else lblMinPos = Math.max(10, 90 - 28);
                    }
                }
                if (state.ui.lblAutoSkillDotMin) {
                    state.ui.lblAutoSkillDotMin.textContent = mn;
                    state.ui.lblAutoSkillDotMin.style.left = lblMinPos + "%";
                }
                if (state.ui.lblAutoSkillDotMax) {
                    state.ui.lblAutoSkillDotMax.style.display = singleVal ? "none" : "";
                    state.ui.lblAutoSkillDotMax.textContent = mx;
                    state.ui.lblAutoSkillDotMax.style.left = lblMaxPos + "%";
                }
            };
            state._renderAutoSkillSlider = renderAutoSkillSlider;

            const saveAutoSkillVals = () => {
                saveSetting("autoSkillMin", settings.autoSkillMin);
                saveSetting("autoSkillMax", settings.autoSkillMax);
                saveSetting("autoSkillAvg", settings.autoSkillAvg);
                state._smoothedSfAutoElo = null;
                state._smoothedMaiaAutoElo = null;
                state._activeAutoSkillElo = null;
                updateUI();
            };

            if (state.ui.inpEngineDepth) {
                state.ui.inpEngineDepth.addEventListener("input", (e) => {
                    const v = Math.min(25, Math.max(1, parseInt(e.target.value, 10) || 18));
                    saveSetting("depth", v);
                    if (state.ui.lblEngineDepth) state.ui.lblEngineDepth.textContent = String(v);
                });
            }
            if (state.ui.chkAutoSkill) {
                state.ui.chkAutoSkill.onchange = (e) => {
                    saveSetting("autoSkill", e.target.checked);
                    if (state.ui.rowAutoSkillOpts) state.ui.rowAutoSkillOpts.style.display = (e.target.checked && !settings.collapsedSubpanels?.autoSkill) ? "flex" : "none";
                    if (state.ui.rowEngineDepth) state.ui.rowEngineDepth.style.display = e.target.checked ? "none" : "flex";
                    if (state.ui.lblAutoSkillLive) state.ui.lblAutoSkillLive.style.display = e.target.checked ? "inline" : "none";
                    if (e.target.checked) {
                        initGraderEngine();
                        if (state.lastSeenFEN) enqueueGraderFen(state.lastSeenFEN, true);
                    } else {
                        if (settings.engineMode === "local" && state.localEngine && state.engineStatus === "ready" && getEngineById(settings.localModelId).format !== "onnx") {
                            state._humanForcedFullStrength = false;
                            sendEngineInitCommands(settings.localModelId);
                        }
                        if (!settings.moveGrading && !(settings.showMultiBest && isMaiaLocalActive())) destroyGraderEngine();
                    }
                    renderAutoSkillSlider(true);
                    updateLocalSettingsUI();
                    updateUI();
                };
            }
            if (state.ui.chkAutoSkillFatigue) {
                state.ui.chkAutoSkillFatigue.onchange = (e) => {
                    const on = Boolean(e.target.checked);
                    saveSetting("autoSkillFatigue", on);
                    if (state.ui.rowAutoSkillEndurance) state.ui.rowAutoSkillEndurance.style.display = on ? "flex" : "none";
                    state._smoothedMaiaAutoElo = null;
                    state._smoothedSfAutoElo = null;
                    state._lastMaiaFatigueState = on;
                    state._lastSfFatigueState = on;
                    const evNow = (typeof state._activeAutoSkillEval === "number")
                        ? state._activeAutoSkillEval
                        : getLatestEvalForYou(state.lastSeenFEN);
                    state._activeAutoSkillElo = settings.autoSkill ? computeAutoSkillElo(evNow) : null;
                    if (typeof state._renderAutoSkillSlider === "function") state._renderAutoSkillSlider(true);
                    if (on && typeof GameHistory !== "undefined" && typeof GameHistory.loadTodayOnly === "function") {
                        GameHistory.loadTodayOnly(() => {
                            const evReload = (typeof state._activeAutoSkillEval === "number")
                                ? state._activeAutoSkillEval
                                : getLatestEvalForYou(state.lastSeenFEN);
                            state._smoothedMaiaAutoElo = null;
                            state._activeAutoSkillElo = settings.autoSkill ? computeAutoSkillElo(evReload) : null;
                            updateUI();
                        });
                    }
                    updateUI();
                };
            }
            if (state.ui.inpAutoSkillEndurance) {
                const applyEndurance = (raw) => {
                    const v = Math.min(100, Math.max(0, Math.round(Number(raw))));
                    saveSetting("autoSkillEndurance", Number.isFinite(v) ? v : 50);
                    state._smoothedMaiaAutoElo = null;
                    state._smoothedSfAutoElo = null;
                    const evNow = (typeof state._activeAutoSkillEval === "number")
                        ? state._activeAutoSkillEval
                        : getLatestEvalForYou(state.lastSeenFEN);
                    state._activeAutoSkillElo = settings.autoSkill ? computeAutoSkillElo(evNow) : null;
                    updateUI();
                };
                state.ui.inpAutoSkillEndurance.addEventListener("input", (e) => applyEndurance(e.target.value));
                state.ui.inpAutoSkillEndurance.addEventListener("change", (e) => applyEndurance(e.target.value));
            }
            const saveTcPresetObj = (p) => {
                if (!p) return null;
                saveSetting("autoSkillTcMin", p.tcMin);
                saveSetting("autoSkillTcSec", p.tcSec);
                saveSetting("autoSkillTcIncMin", p.incMin);
                saveSetting("autoSkillTcIncSec", p.incSec);
                return { tcMin: p.tcMin, tcSec: p.tcSec, incMin: p.incMin, incSec: p.incSec };
            };
            const renderTcPresetsForMode = (mode, selectedId = null) => {
                const selMode = state.ui.selAutoSkillMode;
                const selTc = state.ui.selAutoSkillTcPreset;
                const validMode = AUTO_SKILL_TC_PRESETS[mode] ? mode : "bullet";
                if (selMode && selMode.value !== validMode) selMode.value = validMode;
                if (!selTc) return;
                const resolved = resolveAutoSkillTcSelection();
                const list = (selectedId === "__custom__" && resolved.mode === validMode)
                    ? resolved.presets
                    : AUTO_SKILL_TC_PRESETS[validMode];
                const sig = `${validMode}:${list.map((p) => p.id).join(",")}`;
                if (selTc.dataset?.tcSig !== sig) {
                    selTc.innerHTML = list.map((p) => `<option value="${p.id}">${p.label}</option>`).join("");
                    if (selTc.dataset) selTc.dataset.tcSig = sig;
                }
                const targetId = (selectedId && list.some((p) => p.id === selectedId))
                    ? selectedId
                    : (list.find((p) => p.id === resolved.presetId)?.id || list[0]?.id || "");
                if (targetId && selTc.value !== targetId) selTc.value = targetId;
            };
            const applyGoalPresetNow = () => {
                const goalRaw = parseInt(state.ui.inpAutoSkillGoal?.value, 10);
                const goal = Math.min(3000, Math.max(600, Number.isNaN(goalRaw) ? (settings.autoSkillGoalElo || 1500) : goalRaw));
                saveSetting("autoSkillGoalElo", goal);
                if (state.ui.inpAutoSkillGoal) state.ui.inpAutoSkillGoal.value = goal;
                const tcSel = resolveAutoSkillTcSelection();
                renderTcPresetsForMode(tcSel.mode, tcSel.presetId);
                const tc = saveTcPresetObj(tcSel.preset);
                const res = computeGoalRatingAutoSkillPreset(goal, tc);
                settings.autoSkillMin = res.minE;
                settings.autoSkillAvg = res.avgE;
                settings.autoSkillMax = res.maxE;
                state._smoothedMaiaAutoElo = null;
                state._smoothedSfAutoElo = null;
                if (state.ui.lblAutoSkillGoalNote) {
                    state.ui.lblAutoSkillGoalNote.style.display = "block";
                    state.ui.lblAutoSkillGoalNote.textContent = res.summary;
                }
                renderAutoSkillSlider(true);
                saveAutoSkillVals();
            };
            if (state.ui.inpAutoSkillGoal) {
                state.ui.inpAutoSkillGoal.onchange = (e) => {
                    const g = Math.min(3000, Math.max(600, Math.round(parseInt(e.target.value, 10) || 1500)));
                    e.target.value = g;
                    saveSetting("autoSkillGoalElo", g);
                };
            }
            if (state.ui.selAutoSkillMode) {
                state.ui.selAutoSkillMode.onchange = (e) => {
                    const mode = AUTO_SKILL_TC_PRESETS[e.target.value] ? e.target.value : "bullet";
                    const defByMode = { bullet: "1_0_0", blitz: "3_0_0", rapid: "10_0_0" };
                    const preset = getAutoSkillTcPresetById(defByMode[mode]) || AUTO_SKILL_TC_PRESETS[mode][0];
                    saveTcPresetObj(preset);
                    renderTcPresetsForMode(mode, preset.id);
                    if (settings.autoSkill) applyGoalPresetNow();
                };
            }
            if (state.ui.selAutoSkillTcPreset) {
                state.ui.selAutoSkillTcPreset.onchange = (e) => {
                    const preset = getAutoSkillTcPresetById(e.target.value);
                    if (!preset) return;
                    saveTcPresetObj(preset);
                    renderTcPresetsForMode(preset.mode, preset.id);
                    if (settings.autoSkill) applyGoalPresetNow();
                };
            }
            if (state.ui.btnAutoSkillPreset) {
                state.ui.btnAutoSkillPreset.onclick = applyGoalPresetNow;
            }
            if (state.ui.inpAutoSkillAvg) {
                state.ui.inpAutoSkillAvg.onchange = (e) => {
                    const raw = parseInt(e.target.value, 10);
                    if (!Number.isNaN(raw)) settings.autoSkillAvg = Math.min(settings.autoSkillMax, Math.max(settings.autoSkillMin, raw));
                    renderAutoSkillSlider(true);
                    saveAutoSkillVals();
                };
            }
            if (state.ui.inpAutoSkillMin) {
                state.ui.inpAutoSkillMin.onchange = (e) => {
                    const { floor } = getAutoSkillBounds();
                    const raw = parseInt(e.target.value, 10);
                    if (!Number.isNaN(raw)) {
                        settings.autoSkillMin = Math.min(settings.autoSkillMax, Math.max(floor, raw));
                        if (settings.autoSkillAvg < settings.autoSkillMin) settings.autoSkillAvg = settings.autoSkillMin;
                    }
                    renderAutoSkillSlider(true);
                    saveAutoSkillVals();
                };
            }
            if (state.ui.inpAutoSkillMax) {
                state.ui.inpAutoSkillMax.onchange = (e) => {
                    const { ceil } = getAutoSkillBounds();
                    const raw = parseInt(e.target.value, 10);
                    if (!Number.isNaN(raw)) {
                        settings.autoSkillMax = Math.min(ceil, Math.max(settings.autoSkillMin, raw));
                        if (settings.autoSkillAvg > settings.autoSkillMax) settings.autoSkillAvg = settings.autoSkillMax;
                    }
                    renderAutoSkillSlider(true);
                    saveAutoSkillVals();
                };
            }
            if (state.ui.autoSkillTrack) {
                const clientXToElo = (clientX) => {
                    const { floor, ceil } = getAutoSkillBounds();
                    const rect = state.ui.autoSkillTrack.getBoundingClientRect();
                    const frac = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
                    return Math.round((floor + frac * (ceil - floor)) / 10) * 10;
                };
                let dualWhich = "min";
                const applyDualVal = (clientX) => {
                    const { floor, ceil } = getAutoSkillBounds();
                    const elo = clientXToElo(clientX);
                    if (dualWhich === "both") {
                        if (elo === settings.autoSkillMin) return;
                        dualWhich = elo < settings.autoSkillMin ? "min" : "max";
                    }
                    if (dualWhich === "min") {
                        settings.autoSkillMin = Math.min(settings.autoSkillMax, Math.max(floor, elo));
                        if (settings.autoSkillAvg < settings.autoSkillMin) settings.autoSkillAvg = settings.autoSkillMin;
                    } else {
                        settings.autoSkillMax = Math.min(ceil, Math.max(settings.autoSkillMin, elo));
                        if (settings.autoSkillAvg > settings.autoSkillMax) settings.autoSkillAvg = settings.autoSkillMax;
                    }
                    renderAutoSkillSlider(true);
                    saveAutoSkillVals();
                };
                if (state.ui.autoSkillDotMin) {
                    bindUnifiedDrag(state.ui.autoSkillDotMin,
                        (e, pt) => { e.stopPropagation(); dualWhich = settings.autoSkillMin === settings.autoSkillMax ? "both" : "min"; applyDualVal(pt.x); },
                        (mv, pt) => applyDualVal(pt.x)
                    );
                }
                if (state.ui.autoSkillDotMax) {
                    bindUnifiedDrag(state.ui.autoSkillDotMax,
                        (e, pt) => { e.stopPropagation(); dualWhich = settings.autoSkillMin === settings.autoSkillMax ? "both" : "max"; applyDualVal(pt.x); },
                        (mv, pt) => applyDualVal(pt.x)
                    );
                }
                bindUnifiedDrag(state.ui.autoSkillTrack,
                    (e, pt) => {
                        e.stopPropagation();
                        const elo = clientXToElo(pt.x);
                        dualWhich = settings.autoSkillMin === settings.autoSkillMax ? "both" :
                            (Math.abs(elo - settings.autoSkillMin) <= Math.abs(elo - settings.autoSkillMax) ? "min" : "max");
                        applyDualVal(pt.x);
                    },
                    (mv, pt) => applyDualVal(pt.x)
                );
            }
            renderAutoSkillSlider(true);

            bind(state.ui.chkQueue, "autoQueue", "chk");
            const syncQueueInputs = () => {
                if (state.ui.inpQueueMin) state.ui.inpQueueMin.value = settings.autoQueueMinDelay ?? 2;
                if (state.ui.inpQueueMax) state.ui.inpQueueMax.value = settings.autoQueueMaxDelay ?? 5;
                if (state.ui.inpQueueMaxGames) state.ui.inpQueueMaxGames.value = settings.autoQueueMaxGames ?? 0;
                if (state.ui.inpPzQueueMin) state.ui.inpPzQueueMin.value = settings.autoQueueMinDelay ?? 2;
                if (state.ui.inpPzQueueMax) state.ui.inpPzQueueMax.value = settings.autoQueueMaxDelay ?? 5;
                if (state.ui.inpPzQueueMaxGames) state.ui.inpPzQueueMaxGames.value = settings.autoQueueMaxGames ?? 0;
                updateAutoQueueProgressUI();
            };
            const bindQueueMin = (el) => {
                if (!el) return;
                el.addEventListener("change", (e) => {
                    const raw = parseFloat(e.target.value);
                    const v = Number.isNaN(raw) ? 2 : Math.min(180, Math.max(0.5, Math.round(raw * 10) / 10));
                    saveSetting("autoQueueMinDelay", v);
                    if ((parseFloat(settings.autoQueueMaxDelay) || 0) < v) saveSetting("autoQueueMaxDelay", v);
                    syncQueueInputs();
                });
            };
            const bindQueueMax = (el) => {
                if (!el) return;
                el.addEventListener("change", (e) => {
                    const minV = Math.max(0.5, parseFloat(settings.autoQueueMinDelay) || 2);
                    const raw = parseFloat(e.target.value);
                    const v = Number.isNaN(raw) ? Math.max(minV, 5) : Math.min(180, Math.max(minV, Math.round(raw * 10) / 10));
                    saveSetting("autoQueueMaxDelay", v);
                    syncQueueInputs();
                });
            };
            const bindQueueMaxGames = (el) => {
                if (!el) return;
                el.addEventListener("change", (e) => {
                    const v = Math.min(999, Math.max(0, Math.round(parseFloat(e.target.value) || 0)));
                    saveSetting("autoQueueMaxGames", v);
                    syncQueueInputs();
                    if (v > 0 && (state.autoQueuePlayedCount || 0) >= v && settings.autoQueue) stopAutoQueueLimitReached();
                });
            };
            const bindQueueHumanDelay = (el) => {
                if (!el) return;
                el.addEventListener("change", (e) => {
                    const on = Boolean(e.target.checked);
                    saveSetting("autoQueueHumanDelay", on);
                    state._lastAqHumanKey = "";
                    state._lastAqHumanPlan = null;
                    if (state.queueTimeout) { clearTimeout(state.queueTimeout); state.queueTimeout = null; }
                    if (state.ui.chkQueueHumanDelay) state.ui.chkQueueHumanDelay.checked = on;
                    if (state.ui.chkPzQueueHumanDelay) state.ui.chkPzQueueHumanDelay.checked = on;
                    updateAutoQueueProgressUI();
                    updateUI();
                    if (settings.autoQueue) checkAutoQueue();
                });
            };
            bindQueueHumanDelay(state.ui.chkQueueHumanDelay);
            bindQueueHumanDelay(state.ui.chkPzQueueHumanDelay);
            bindQueueMin(state.ui.inpQueueMin);
            bindQueueMax(state.ui.inpQueueMax);
            bindQueueMaxGames(state.ui.inpQueueMaxGames);
            bindQueueMin(state.ui.inpPzQueueMin);
            bindQueueMax(state.ui.inpPzQueueMax);
            bindQueueMaxGames(state.ui.inpPzQueueMaxGames);
            if (state.ui.chkAutoRematch) {
                state.ui.chkAutoRematch.onchange = (e) => {
                    saveSetting("autoRematch", e.target.checked);
                    if (state.ui.rowRematchOpts) state.ui.rowRematchOpts.style.display = e.target.checked ? "flex" : "none";
                    if (settings.autoQueue) checkAutoQueue();
                };
            }
            shadow.querySelectorAll("#segRematchMode .seg-btn").forEach(btn => {
                btn.onclick = () => {
                    const m = ["accept", "request", "both"].includes(btn.dataset.rmmode) ? btn.dataset.rmmode : "accept";
                    saveSetting("autoRematchMode", m);
                    shadow.querySelectorAll("#segRematchMode .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.rmmode === m));
                    if (state.ui.rowRematchDecline) state.ui.rowRematchDecline.style.display = m !== "request" ? "flex" : "none";
                };
            });
            if (state.ui.inpRematchDelay) {
                state.ui.inpRematchDelay.addEventListener("change", (e) => {
                    const raw = parseFloat(e.target.value);
                    const v = Number.isNaN(raw) ? 1.5 : Math.min(60, Math.max(0.3, Math.round(raw * 10) / 10));
                    e.target.value = v;
                    saveSetting("autoRematchDelay", v);
                });
            }
            if (state.ui.inpRematchDecline) {
                const applyDecline = (raw) => {
                    const v = Math.min(100, Math.max(0, Math.round(Number(raw))));
                    const safe = Number.isFinite(v) ? v : 0;
                    saveSetting("autoRematchDeclineChance", safe);
                    if (state.ui.lblRematchDecline) state.ui.lblRematchDecline.textContent = `${safe}%`;
                };
                state.ui.inpRematchDecline.addEventListener("input", (e) => applyDecline(e.target.value));
                state.ui.inpRematchDecline.addEventListener("change", (e) => applyDecline(e.target.value));
            }
            const syncDelayInputs = () => {
                if (state.ui.inpMin) state.ui.inpMin.value = settings.minDelay;
                if (state.ui.inpMax) state.ui.inpMax.value = settings.maxDelay;
                updateCalculatedDelay();
            };
            const bindDelayMin = (el) => {
                if (!el) return;
                el.addEventListener("input", () => {
                    const raw = parseFloat(el.value);
                    if (!Number.isNaN(raw)) {
                        saveSetting("minDelay", Math.min(180, Math.max(0, raw)));
                        updateCalculatedDelay();
                    }
                });
                el.addEventListener("change", () => {
                    const minV = Math.min(180, Math.max(0, parseFloat(el.value) || 0));
                    saveSetting("minDelay", minV);
                    if (minV > (parseFloat(settings.maxDelay) || 0)) saveSetting("maxDelay", minV);
                    syncDelayInputs();
                });
            };
            const bindDelayMax = (el) => {
                if (!el) return;
                el.addEventListener("input", () => {
                    const raw = parseFloat(el.value);
                    if (!Number.isNaN(raw)) {
                        saveSetting("maxDelay", Math.min(180, Math.max(0, raw)));
                        updateCalculatedDelay();
                    }
                });
                el.addEventListener("change", () => {
                    const maxV = Math.min(180, Math.max(0, parseFloat(el.value) || 0));
                    saveSetting("maxDelay", Math.max(parseFloat(settings.minDelay) || 0, maxV));
                    syncDelayInputs();
                });
            };
            bindDelayMin(state.ui.inpMin);
            bindDelayMax(state.ui.inpMax);
            updateCalculatedDelay();

            state.ui.chkMove.addEventListener("change", (e) => {
                state.ui.rowMoveKeybind.style.display = e.target.checked ? "none" : "flex";
            });

            const formatCapturedKey = (ev) => {
                if (ev.key === "Escape") return "None";
                const mods = [];
                if (ev.ctrlKey) mods.push("Ctrl");
                if (ev.altKey) mods.push("Alt");
                if (ev.shiftKey && (ev.key.length > 1 || mods.length > 0 || (ev.code && /^Key[A-Z]$/.test(ev.code)))) mods.push("Shift");
                if (ev.metaKey) mods.push("Meta");
                let base = "";
                if (ev.key === " ") base = "Space";
                else if (ev.code && /^Key([A-Z])$/.test(ev.code)) base = ev.code.slice(3);
                else if (ev.code && /^Digit([0-9])$/.test(ev.code)) base = ev.code.slice(5);
                else base = ev.key.length === 1 ? ev.key.toUpperCase() : ev.key;
                return mods.length ? `${mods.join("+")}+${base}` : (ev.key === " " ? "Space" : (base.length === 1 ? ev.key : base));
            };
            const syncKeybindLabels = (key) => {
                const lbl = (!settings[key] || settings[key] === "None") ? t("none") : settings[key];
                if (key === "moveKeybind" && state.ui.btnMoveKeybind) state.ui.btnMoveKeybind.innerText = lbl;
                if (key === "autoMoveKeybind" && state.ui.btnAutoMoveKeybind) state.ui.btnAutoMoveKeybind.innerText = lbl;
                if (key === "pzMoveKeybind" && state.ui.btnPzMoveKeybind) state.ui.btnPzMoveKeybind.innerText = lbl;
                if (key === "varMoveKeybind" && state.ui.btnVarMoveKeybind) state.ui.btnVarMoveKeybind.innerText = lbl;
                if (key === "uiKeybind") {
                    if (state.ui.btnUiKeybind) state.ui.btnUiKeybind.innerText = lbl;
                }
            };
            const bindKeyButton = (btn, key) => {
                if (!btn) return;
                btn.onclick = (e) => {
                    e.stopPropagation();
                    if (typeof state._cancelKeybindCapture === "function") state._cancelKeybindCapture();
                    state._capturingKeybind = true;
                    btn.innerText = t("pressKey");
                    const cleanup = () => {
                        window.removeEventListener("keydown", keyHandler, true);
                        state._capturingKeybind = false;
                        if (state._cancelKeybindCapture === cleanup) state._cancelKeybindCapture = null;
                    };
                    const restoreLabel = () => syncKeybindLabels(key);
                    state._cancelKeybindCapture = () => { cleanup(); restoreLabel(); };
                    const keyHandler = (ev) => {
                        ev.preventDefault();
                        ev.stopPropagation();
                        if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
                        if (["Alt", "Control", "Shift", "Meta", "AltGraph"].includes(ev.key)) return;
                        cleanup();
                        settings[key] = formatCapturedKey(ev);
                        saveSetting(key, settings[key]);
                        syncKeybindLabels(key);
                        try { btn.blur(); } catch (_) {}
                    };
                    window.addEventListener("keydown", keyHandler, true);
                };
            };
            state._bindKeyButton = bindKeyButton;
            bindKeyButton(state.ui.btnMoveKeybind, "moveKeybind");
            bindKeyButton(state.ui.btnAutoMoveKeybind, "autoMoveKeybind");
            bindKeyButton(state.ui.btnPzMoveKeybind, "pzMoveKeybind");
            bindKeyButton(state.ui.btnVarMoveKeybind, "varMoveKeybind");
            bindKeyButton(state.ui.btnUiKeybind, "uiKeybind");
            bind(state.ui.chkVarRun, "varAutoRun", "chk");
            if (state.ui.inpVarDepth) {
                state.ui.inpVarDepth.addEventListener("input", (e) => {
                    const v = Math.min(22, Math.max(1, parseInt(e.target.value, 10) || 16));
                    saveSetting("varDepth", v);
                    if (state.ui.lblVarDepth) state.ui.lblVarDepth.textContent = String(v);
                });
            }
            if (state.ui.chkVarMove) {
                bind(state.ui.chkVarMove, "varAutoMove", "chk");
                state.ui.chkVarMove.addEventListener("change", (e) => {
                    if (state.ui.rowVarMoveKeybind) state.ui.rowVarMoveKeybind.style.display = e.target.checked ? "none" : "flex";
                    if (state.ui.rowVarSimulateMouse) state.ui.rowVarSimulateMouse.style.display = e.target.checked ? "flex" : "none";
                    if (!e.target.checked) {
                        if (state._autoMoveTimerId) { clearTimeout(state._autoMoveTimerId); state._autoMoveTimerId = null; }
                        state._moveExecSeq = (state._moveExecSeq || 0) + 1;
                        SimCursor.hide();
                    } else {
                        triggerAutoMove();
                    }
                    updateUI();
                });
            }
            if (state.ui.chkVarSimulateMouse) {
                bind(state.ui.chkVarSimulateMouse, "varSimulateMouse", "chk");
                state.ui.chkVarSimulateMouse.addEventListener("change", (e) => {
                    if (!e.target.checked) SimCursor.hide();
                    updateUI();
                });
            }
            bind(state.ui.chkVarHumanMode, "varHumanMode", "chk");
            if (state.ui.chkVarHumanMode) {
                state.ui.chkVarHumanMode.addEventListener("change", () => updateUI());
            }
            bind(state.ui.selVarHumanPreset, "varHumanPreset", "val");
            if (state.ui.inpVarHumanTimeScale) {
                const applyVarTs = (raw) => {
                    const v = getHumanTimeScale(raw);
                    saveSetting("varHumanTimeScale", v);
                    if (state.ui.lblVarHumanTimeScale) state.ui.lblVarHumanTimeScale.textContent = `${v.toFixed(2)}x`;
                };
                state.ui.inpVarHumanTimeScale.addEventListener("input", (e) => applyVarTs(e.target.value));
                state.ui.inpVarHumanTimeScale.addEventListener("change", (e) => applyVarTs(e.target.value));
            }
            bind(state.ui.chkVarScrambleMode, "varScrambleMode", "chk");
            if (state.ui.chkVarScrambleMode) {
                state.ui.chkVarScrambleMode.addEventListener("change", () => updateUI());
            }
            if (state.ui.inpVarScrambleSec) {
                state.ui.inpVarScrambleSec.addEventListener("change", (e) => {
                    const v = Math.min(60, Math.max(1, Math.round(parseFloat(e.target.value) || 13)));
                    e.target.value = v;
                    saveSetting("varScrambleThresholdSec", v);
                });
            }
            if (state.ui.inpVarScrambleMin) {
                state.ui.inpVarScrambleMin.addEventListener("change", (e) => {
                    const raw = parseFloat(e.target.value);
                    const v = Number.isNaN(raw) ? 0.2 : Math.min(3.0, Math.max(0, Math.round(raw * 10) / 10));
                    e.target.value = v;
                    saveSetting("varScrambleMinDelay", v);
                    if (v > (parseFloat(settings.varScrambleMaxDelay) || 0.7)) {
                        saveSetting("varScrambleMaxDelay", v);
                        if (state.ui.inpVarScrambleMax) state.ui.inpVarScrambleMax.value = v;
                    }
                });
            }
            if (state.ui.inpVarScrambleMax) {
                state.ui.inpVarScrambleMax.addEventListener("change", (e) => {
                    const minV = Math.min(3.0, Math.max(0, parseFloat(settings.varScrambleMinDelay) || 0));
                    const raw = parseFloat(e.target.value);
                    const v = Number.isNaN(raw) ? Math.max(minV, 0.7) : Math.min(3.0, Math.max(minV, Math.round(raw * 10) / 10));
                    e.target.value = v;
                    saveSetting("varScrambleMaxDelay", v);
                });
            }
            bind(state.ui.chkVarEvalBar, "varShowEvalBar", "chk");
            const syncVarDelayInputs = () => {
                if (state.ui.inpVarMin) state.ui.inpVarMin.value = settings.varMinDelay ?? 0;
                if (state.ui.inpVarMax) state.ui.inpVarMax.value = settings.varMaxDelay ?? 0;
                updateCalculatedDelay();
            };
            if (state.ui.inpVarMin) {
                state.ui.inpVarMin.addEventListener("input", () => {
                    const raw = parseFloat(state.ui.inpVarMin.value);
                    if (!Number.isNaN(raw)) {
                        saveSetting("varMinDelay", Math.min(180, Math.max(0, raw)));
                        updateCalculatedDelay();
                    }
                });
                state.ui.inpVarMin.addEventListener("change", () => {
                    const minV = Math.min(180, Math.max(0, parseFloat(state.ui.inpVarMin.value) || 0));
                    saveSetting("varMinDelay", minV);
                    if (minV > (parseFloat(settings.varMaxDelay) || 0)) saveSetting("varMaxDelay", minV);
                    syncVarDelayInputs();
                });
            }
            if (state.ui.inpVarMax) {
                state.ui.inpVarMax.addEventListener("input", () => {
                    const raw = parseFloat(state.ui.inpVarMax.value);
                    if (!Number.isNaN(raw)) {
                        saveSetting("varMaxDelay", Math.min(180, Math.max(0, raw)));
                        updateCalculatedDelay();
                    }
                });
                state.ui.inpVarMax.addEventListener("change", () => {
                    const maxV = Math.min(180, Math.max(0, parseFloat(state.ui.inpVarMax.value) || 0));
                    saveSetting("varMaxDelay", Math.max(parseFloat(settings.varMinDelay) || 0, maxV));
                    syncVarDelayInputs();
                });
            }

            let pendingHideKey = "";
            const setHideConfirmStatus = (msg, col = "var(--bot-t-sec)") => {
                const el = state.ui.lblHideConfirmStatus;
                if (!el) return;
                el.textContent = msg;
                el.style.color = col;
            };
            const closeHideConfirm = () => {
                if (typeof state._cancelKeybindCapture === "function") state._cancelKeybindCapture();
                pendingHideKey = "";
                if (state.ui.chkHideMainUi) state.ui.chkHideMainUi.checked = !state.uiVisible;
                closeModalOv(state.ui.hideUiConfirmModalOv);
            };
            const openHideConfirm = () => {
                if (typeof state._cancelKeybindCapture === "function") state._cancelKeybindCapture();
                pendingHideKey = "";
                if (state.ui.btnHideConfirmKey) state.ui.btnHideConfirmKey.innerText = t("hideConfirmSetBtn");
                if (state.ui.btnHideConfirmOk) state.ui.btnHideConfirmOk.disabled = true;
                setHideConfirmStatus(t("hideConfirmHint"), "var(--bot-t-sec)");
                openModalOv(state.ui.hideUiConfirmModalOv);
            };
            const requestHideMainUi = () => {
                if (settings.hideUiConfirmed) {
                    state.uiVisible = false;
                    saveSetting("uiHidden", true);
                    if (typeof state._applyUiVisibility === "function") state._applyUiVisibility();
                    return;
                }
                openHideConfirm();
            };
            state._requestHideMainUi = requestHideMainUi;
            state._applyHideConfirmCapturedKey = (captured) => {
                const val = String(captured || "").trim();
                if (!val || val.toLowerCase() === "none") {
                    pendingHideKey = "";
                    if (state.ui.btnHideConfirmKey) state.ui.btnHideConfirmKey.innerText = t("hideConfirmSetBtn");
                    if (state.ui.btnHideConfirmOk) state.ui.btnHideConfirmOk.disabled = true;
                    setHideConfirmStatus(t("hideConfirmNeedKey"), "#d29922");
                    return false;
                }
                if (val.toLowerCase() === "alt+h") {
                    pendingHideKey = "";
                    if (state.ui.btnHideConfirmKey) state.ui.btnHideConfirmKey.innerText = t("hideConfirmSetBtn");
                    if (state.ui.btnHideConfirmOk) state.ui.btnHideConfirmOk.disabled = true;
                    setHideConfirmStatus(t("hideConfirmSameAltH"), "#d29922");
                    return false;
                }
                pendingHideKey = val;
                if (state.ui.btnHideConfirmKey) state.ui.btnHideConfirmKey.innerText = pendingHideKey;
                if (state.ui.btnHideConfirmOk) state.ui.btnHideConfirmOk.disabled = false;
                setHideConfirmStatus(t("hideConfirmReady"), "#3fb950");
                return true;
            };
            if (state.ui.btnHideConfirmKey) {
                state.ui.btnHideConfirmKey.onclick = (e) => {
                    e.stopPropagation();
                    if (typeof state._cancelKeybindCapture === "function") state._cancelKeybindCapture();
                    state._capturingKeybind = true;
                    state.ui.btnHideConfirmKey.innerText = t("pressKey");
                    const cleanup = () => {
                        window.removeEventListener("keydown", keyHandler, true);
                        state._capturingKeybind = false;
                        if (state._cancelKeybindCapture === cleanup) state._cancelKeybindCapture = null;
                    };
                    const restoreLabel = () => {
                        if (state.ui.btnHideConfirmKey) state.ui.btnHideConfirmKey.innerText = pendingHideKey || t("hideConfirmSetBtn");
                    };
                    state._cancelKeybindCapture = () => { cleanup(); restoreLabel(); };
                    const keyHandler = (ev) => {
                        ev.preventDefault();
                        ev.stopPropagation();
                        if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
                        if (["Alt", "Control", "Shift", "Meta", "AltGraph"].includes(ev.key)) return;
                        cleanup();
                        state._applyHideConfirmCapturedKey(formatCapturedKey(ev));
                        try { state.ui.btnHideConfirmKey.blur(); } catch (_) {}
                    };
                    window.addEventListener("keydown", keyHandler, true);
                };
            }
            if (state.ui.btnHideConfirmOk) {
                state.ui.btnHideConfirmOk.onclick = () => {
                    if (!pendingHideKey || pendingHideKey.toLowerCase() === "none" || pendingHideKey.toLowerCase() === "alt+h") {
                        setHideConfirmStatus(t("hideConfirmNeedKey"), "#d29922");
                        return;
                    }
                    if (typeof state._cancelKeybindCapture === "function") state._cancelKeybindCapture();
                    saveSetting("uiKeybind", pendingHideKey);
                    saveSetting("hideUiConfirmed", true);
                    syncKeybindLabels("uiKeybind");
                    pendingHideKey = "";
                    closeModalOv(state.ui.hideUiConfirmModalOv);
                    state.uiVisible = false;
                    saveSetting("uiHidden", true);
                    if (typeof state._applyUiVisibility === "function") state._applyUiVisibility();
                };
            }
            if (state.ui.btnHideConfirmCancel) state.ui.btnHideConfirmCancel.onclick = closeHideConfirm;
            if (state.ui.hideUiConfirmClose) state.ui.hideUiConfirmClose.onclick = closeHideConfirm;
            if (state.ui.hideUiConfirmModalOv) state.ui.hideUiConfirmModalOv.onclick = (e) => {
                if (e.target === state.ui.hideUiConfirmModalOv) closeHideConfirm();
            };

            if (state.ui.chkPzMove) state.ui.chkPzMove.onchange = (e) => {
                saveSetting("pzAutoMove", e.target.checked);
                if (state.ui.rowPzSimulateMouse) state.ui.rowPzSimulateMouse.style.display = e.target.checked ? "flex" : "none";
                if (state.ui.rowPzMoveKeybind) state.ui.rowPzMoveKeybind.style.display = e.target.checked ? "none" : "flex";
                if (!e.target.checked) SimCursor.hide();
                if (e.target.checked) triggerAutoMove();
                updateUI();
            };
            if (state.ui.chkPzSimulateMouse) {
                bind(state.ui.chkPzSimulateMouse, "pzSimulateMouse", "chk");
                state.ui.chkPzSimulateMouse.addEventListener("change", (e) => {
                    if (!e.target.checked) SimCursor.hide();
                    updateUI();
                });
            }
            if (state.ui.segPzSpeed) {
                state.ui.segPzSpeed.querySelectorAll(".seg-btn").forEach(btn => {
                    btn.onclick = () => {
                        const spd = btn.dataset.pzspd || "medium";
                        saveSetting("pzSpeed", spd);
                        state.ui.segPzSpeed.querySelectorAll(".seg-btn").forEach(b => b.classList.toggle("active", b.dataset.pzspd === spd));
                        updateUI();
                    };
                });
            }
            if (state.ui.chkPzBarelyBeat) state.ui.chkPzBarelyBeat.onchange = (e) => { saveSetting("pzBarelyBeat", e.target.checked); updateUI(); };
            if (state.ui.chkPzStopRating) state.ui.chkPzStopRating.onchange = (e) => {
                saveSetting("pzStopRatingEnabled", e.target.checked);
                if (state.ui.rowPzStopRatingVal) state.ui.rowPzStopRatingVal.style.display = (isLichessTrainingPage() && e.target.checked) ? "flex" : "none";
                if (isPzStopRatingReached()) {
                    if (state._autoMoveTimerId) { clearTimeout(state._autoMoveTimerId); state._autoMoveTimerId = null; }
                    state.currentBestMove = null;
                    state.pendingManualMove = false;
                    Visuals.removeByType('bestmove');
                    PV.clear();
                } else if (isLichessTrainingPage()) {
                    state.lastSanitizedBoardFEN = "";
                }
                updateUI();
            };
            if (state.ui.inpPzStopRating) {
                state.ui.inpPzStopRating.addEventListener("input", (e) => {
                    const v = parseInt(e.target.value, 10);
                    if (!Number.isNaN(v) && v >= 400 && v <= 5000) {
                        saveSetting("pzStopRating", v);
                        if (!isPzStopRatingReached() && isLichessTrainingPage()) state.lastSanitizedBoardFEN = "";
                        updateUI();
                    }
                });
                state.ui.inpPzStopRating.addEventListener("change", (e) => {
                    const v = Math.min(5000, Math.max(400, parseInt(e.target.value, 10) || 3999));
                    e.target.value = v;
                    saveSetting("pzStopRating", v);
                    if (isPzStopRatingReached()) {
                        if (state._autoMoveTimerId) { clearTimeout(state._autoMoveTimerId); state._autoMoveTimerId = null; }
                        state.currentBestMove = null;
                        state.pendingManualMove = false;
                        Visuals.removeByType('bestmove');
                        PV.clear();
                    } else if (isLichessTrainingPage()) {
                        state.lastSanitizedBoardFEN = "";
                    }
                    updateUI();
                });
            }
            if (state.ui.chkPzQueue) state.ui.chkPzQueue.onchange = (e) => {
                saveSetting("autoQueue", e.target.checked);
                if (state.ui.chkQueue) state.ui.chkQueue.checked = e.target.checked;
                if (state.ui.rowPzQueueDelay) state.ui.rowPzQueueDelay.style.display = (e.target.checked && !settings.collapsedSubpanels?.queue) ? "flex" : "none";
                toggleAutoQueue();
                updateUI();
            };
        }

        Object.assign(exports, { bindMainControls });
    });

    // --- module: ui/workspace-layout.js ---
    __BC.define("ui/workspace-layout.js", function (module, exports, require) {
        const { state, settings } = require("core/state.js");
        const { getSiteKey, readGmOrLs, gmSave, saveSetting } = require("core/storage.js");
        const { OpeningRepertoire } = require("chess/openings-repertoire.js");
        const { triggerTransientAnim, hideModalOvImmediate, applyMenuPosition, updateLocalSettingsUI } = require("ui/theme.js");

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
                const saved = readGmOrLs(`bot_${sKey}_wsSidebarW`, WS_DEFAULT_SIDEBAR_W);
                applySidebarWidth(saved === "" ? WS_DEFAULT_SIDEBAR_W : saved, false);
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
                    try { require("ui/update-ui.js").updateUI(); } catch (_) {}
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
    });

    // --- module: ui/create-ui.js ---
    __BC.define("ui/create-ui.js", function (module, exports, require) {
        const { RT } = require("core/runtime.js");
        const { state, settings } = require("core/state.js");
        const { isMobileOrLowRam, isPuzzlePage, isLichessTrainingNoEnginePage, isSupportedScriptPage, isSimMouseOn } = require("core/config.js");
        const { readGmOrLs, getSiteKey, gmSave } = require("core/storage.js");
        const { applyStreamerMode, applyCosmetics } = require("features/cosmetics-streamer.js");
        const { PieceMods, BoardMods } = require("features/studio-mods.js");
        const { OpeningBook } = require("chess/openings-book.js");
        const { isLiveGameActive } = require("visuals/visual-manager.js");
        const { SimCursor } = require("visuals/sim-cursor.js");
        const { setEngineStatus } = require("engines/engine-core.js");
        const { initGraderEngine } = require("engines/grader.js");
        const { loadLocalEngine } = require("engines/loader.js");
        const { applyTheme, triggerStartupAnimation, applyMenuPosition, getLayoutStoredSize, getReportStoredGeometry, applyTallyPositionAndSize } = require("ui/theme.js");
        const { applyLanguage } = require("i18n/index.js");
        const { STOCKFISH_ICON } = require("engines/registry.js");
        const { buildPanelHtml } = require("ui/templates/panel-html.js");
        const { collectUiRefs } = require("ui/ui-elements.js");
        const { bindStudioModal } = require("ui/bind-studio.js");
        const { bindAdvancedUi } = require("ui/bind-advanced-ui.js");
        const { bindLocalModal } = require("ui/bind-local-modal.js");
        const { bindMainControls } = require("ui/bind-controls.js");
        const { bindVisualsModal } = require("ui/bind-visuals-modal.js");
        const { initWorkspaceLayout } = require("ui/workspace-layout.js");
        const { initPanelResizer } = require("ui/panel-resize.js");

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
            const isMini = readGmOrLs(`bot_${siteKey}_isMini`, false);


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
            const discordToastSeen = readGmOrLs(discordToastKey, false);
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
    });

    // --- module: ui/update-ui.js ---
    __BC.define("ui/update-ui.js", function (module, exports, require) {
        const { getEngineById } = require("engines/registry.js");
        const { state, settings } = require("core/state.js");
        const { rgbToHex, hslToRgb } = require("core/colors.js");
        const { isMobileDevice, isPuzzlePage, isLichessTrainingPage, getLichessTrainingRating, isPzStopRatingReached, isMultiplayerPuzzlePage, isMultiplayerMode, isAutoMoveOn, isSimMouseOn, isHumanModeActive, isSilentOn, getActiveGame, isFairyVariantContext, getVariantDisplayInfo } = require("core/config.js");
        const { saveSetting } = require("core/storage.js");
        const { getRawBoardFEN, sanitizeFEN } = require("chess/board-fen.js");
        const { readRawClocks, fmtClockMs } = require("analysis/clocks.js");
        const { isUiTargetHidden, isOverlayHidden } = require("features/cosmetics-streamer.js");
        const { OpeningRepertoire } = require("chess/openings-repertoire.js");
        const { getTargetGradeDepth, GRADE_META, CUSTOM_GRADE_DEFS, isCustomGradeOn, getCustomGradeCount, gradeBadgeInnerHtml } = require("visuals/grade-promo-visuals.js");
        const { resetGradeTally, getTallyAccText } = require("visuals/pv-multibest.js");
        const { getLatestEvalForYou, getAutoSkillFatigueInfo, computeAutoSkillElo, resolveAutoSkillTcSelection, getSkillReductionProfile, getHumanTimeScale } = require("analysis/human-gradient.js");
        const { explainMove, wasCaptureBetween } = require("analysis/move-explainer.js");
        const { getActiveTimelineAndIdx } = require("engines/grader.js");
        const { getActiveModelTitle, formatMoveResult, formatLiveResult, computeClockPacing, getScrambleConfig } = require("analysis/dispatch.js");
        const { getChessComTempPuzzleSolution } = require("puzzles/solution-reader.js");
        const { updateAutoQueueProgressUI } = require("automation/auto-queue.js");
        const { applyMenuAnimations, applyMenuPosition, syncLocalSettingsInputs, updateLocalSettingsUI, PANEL_LAYOUT_DEFAULTS, getPanelMinWidth, getSiteDefaults } = require("ui/theme.js");
        const { t, escapeHtml } = require("i18n/index.js");

        function enforceBounds() {
            const vv = window.visualViewport;
            const vvScale = Number(vv?.scale);
            const isPinchZoomed = Number.isFinite(vvScale) && Math.abs(vvScale - 1) > 0.05;
            const docEl = typeof document !== "undefined" ? document.documentElement : null;
            const layoutW = Number(docEl?.clientWidth || window.innerWidth || 0);
            const layoutH = Number(docEl?.clientHeight || window.innerHeight || 0);
            const vw = (isPinchZoomed || layoutW > 0) ? layoutW : (vv?.width || layoutW);
            const vh = (isPinchZoomed || layoutH > 0) ? layoutH : (vv?.height || layoutH);
            const margin = Math.min(8, Math.max(0, Math.min(vw, vh) / 2));
            const panel = state.ui?.panel;
            const isPanelAnim = Boolean(panel && ["sf-startup-anim", "sf-panel-expand", "sf-hud-pop", "sf-preview-pop"].some((c) => panel.classList.contains(c)));
            if (panel && !panel.classList.contains("ui-hidden") && !state._panelResizeActive && !state._uiDragging && !isPanelAnim) {
                if (panel.classList.contains("minified")) {
                    const rect = panel.getBoundingClientRect();
                    if (rect.width > 0 && rect.height > 0) {
                        if (rect.right > vw - margin + 1) { panel.style.right = "auto"; panel.style.left = Math.max(margin, Math.round(vw - rect.width - margin)) + "px"; }
                        if (rect.bottom > vh - margin + 1) { panel.style.bottom = "auto"; panel.style.top = Math.max(margin, Math.round(vh - rect.height - margin)) + "px"; }
                        if (rect.left < margin) { panel.style.right = "auto"; panel.style.left = margin + "px"; }
                        if (rect.top < margin) { panel.style.bottom = "auto"; panel.style.top = margin + "px"; }
                    }
                } else if (typeof state._clampPanelToViewport === "function") {
                    state._clampPanelToViewport();
                } else {
                    const rect = panel.getBoundingClientRect();
                    const maxW = Math.max(1, Math.floor(vw - margin * 2));
                    const maxH = Math.max(1, Math.floor(vh - margin * 2));
                    if (rect.width > maxW) panel.style.width = maxW + "px";
                    if (rect.height > maxH && panel.style.height && panel.style.height !== "auto") panel.style.height = maxH + "px";
                    const r2 = panel.getBoundingClientRect();
                    if (r2.right > vw - margin + 1) {
                        panel.style.right = "auto";
                        panel.style.left = Math.max(margin, Math.round(vw - r2.width - margin)) + "px";
                    }
                    if (r2.bottom > vh - margin + 1) {
                        panel.style.bottom = "auto";
                        panel.style.top = Math.max(margin, Math.round(vh - r2.height - margin)) + "px";
                    }
                    if (r2.left < margin) { panel.style.right = "auto"; panel.style.left = margin + "px"; }
                    if (r2.top < margin) { panel.style.bottom = "auto"; panel.style.top = margin + "px"; }
                }
            }
            const tp = state.ui?.tallyPanel;
            if (tp && tp.style.display === "flex" && !state._uiDragging) {
                const maxW = Math.max(180, Math.floor(vw - margin * 2));
                const maxH = Math.max(120, Math.floor(vh - margin * 2));
                const td = getSiteDefaults().tally;
                tp.style.minWidth = Math.min(td.minW, maxW) + "px";
                tp.style.minHeight = Math.min(td.minH, maxH) + "px";
                tp.style.maxWidth = maxW + "px";
                tp.style.maxHeight = maxH + "px";
                const tr = tp.getBoundingClientRect();
                if (tr.width > maxW) tp.style.width = maxW + "px";
                if (tr.height > maxH) tp.style.height = maxH + "px";
                const r2 = tp.getBoundingClientRect();
                if (r2.right > vw - margin + 1) { tp.style.right = "auto"; tp.style.left = Math.max(margin, Math.round(vw - r2.width - margin)) + "px"; }
                if (r2.bottom > vh - margin + 1) { tp.style.bottom = "auto"; tp.style.top = Math.max(margin, Math.round(vh - r2.height - margin)) + "px"; }
                if (r2.left < margin) { tp.style.right = "auto"; tp.style.left = margin + "px"; }
                if (r2.top < margin) { tp.style.bottom = "auto"; tp.style.top = margin + "px"; }
            }
        }
        let _boundsRaf = 0;
        function scheduleEnforceBounds() {
            if (_boundsRaf) return;
            _boundsRaf = requestAnimationFrame(() => {
                _boundsRaf = 0;
                enforceBounds();
            });
        }

        function syncAllUI() {
            if (!state.shadow) return;
            const g = (id) => state.shadow.getElementById(id);
            const setVal = (id, val) => { const el = g(id); if (el) el.value = val; };
            const setChk = (id, val) => { const el = g(id); if (el) el.checked = !!val; };

            // Main panel inputs
            setChk("chkAutoFallback", settings.autoFallback);
            setChk("chkRun",       settings.autoRun);
            setChk("chkStreamer",  settings.streamerMode);
            setVal("selStreamerStyle", settings.streamerStyle || "blur");
            setVal("selStreamerMouse", settings.streamerMousePreset || "custom");
            setVal("inpStreamerName", settings.streamerFakeName || "");
            setVal("selStreamerCountry", settings.streamerFakeCountry || "off");
            setVal("inpStreamerAvatar", settings.streamerFakeAvatar || "");
            if (g("btnStreamerAvatarClear")) g("btnStreamerAvatarClear").style.display = settings.streamerFakeAvatar ? "inline-flex" : "none";
            setChk("chkStreamerOverlays", settings.streamerHideOverlays);
            setChk("chkHideMainUi", !state.uiVisible);
            const isFolded = (k) => Boolean(settings.collapsedSubpanels?.[k]);
            state.shadow.querySelectorAll("[data-card]").forEach((card) => {
                const k = card.dataset?.card;
                if (k) card.dataset.collapsed = isFolded(k) ? "true" : "false";
            });
            state.shadow.querySelectorAll(".card-fold-btn[data-cardfold]").forEach((btn) => {
                const k = btn.dataset?.cardfold;
                if (k) btn.setAttribute("aria-expanded", isFolded(k) ? "false" : "true");
            });
            if (g("rowStreamerOpts")) g("rowStreamerOpts").style.display = (settings.streamerMode && !isFolded("streamer")) ? "flex" : "none";
            if (g("rowHumanOpts")) g("rowHumanOpts").style.display = (settings.humanMode && !isFolded("human")) ? "flex" : "none";
            if (g("rowHumanPreset")) g("rowHumanPreset").style.display = (settings.humanMode && !isFolded("human")) ? "flex" : "none";
            if (g("rowHumanTimeScale")) g("rowHumanTimeScale").style.display = (settings.humanMode && !isFolded("human")) ? "flex" : "none";
            if (g("rowScrambleOpts")) g("rowScrambleOpts").style.display = (settings.scrambleMode && !isFolded("scramble")) ? "flex" : "none";
            if (g("rowFlagOppOpts")) g("rowFlagOppOpts").style.display = (settings.flagOppMode && !isFolded("flagOpp")) ? "flex" : "none";
            if (g("rowFocusCustom")) g("rowFocusCustom").style.display = (settings.engineFocus === "custom" && !isFolded("focus")) ? "flex" : "none";
            if (g("rowVarHumanOpts")) g("rowVarHumanOpts").style.display = (settings.varHumanMode && !isFolded("varHuman")) ? "flex" : "none";
            if (g("rowVarScrambleOpts")) g("rowVarScrambleOpts").style.display = (settings.varScrambleMode && !isFolded("varScramble")) ? "flex" : "none";
            if (g("rowHumanSubWrap")) g("rowHumanSubWrap").style.display = "flex";
            setChk("chkMoveAudio", settings.moveAudio);
            if (g("rowMoveAudioOpts")) g("rowMoveAudioOpts").style.display = (settings.moveAudio && !isFolded("moveAudio")) ? "flex" : "none";
            setVal("selMoveAudioMode", settings.moveAudioMode || "best");
            setVal("selMoveAudioStyle", settings.moveAudioStyle || "standard");
            setVal("inpMoveAudioRate", settings.moveAudioRate ?? 1.0);
            if (g("lblMoveAudioRate")) g("lblMoveAudioRate").textContent = Number(settings.moveAudioRate ?? 1.0).toFixed(1) + "x";
            setVal("inpMoveAudioVol", settings.moveAudioVolume ?? 0.9);
            if (g("lblMoveAudioVol")) g("lblMoveAudioVol").textContent = Math.round((settings.moveAudioVolume ?? 0.9) * 100) + "%";
            setChk("chkGrade",     settings.moveGrading);
            if (g("rowGradeOpts")) g("rowGradeOpts").style.display = (settings.moveGrading && !isFolded("grading")) ? "flex" : "none";
            setVal("inpGradeDepth", settings.gradeDepth || 15);
            if (g("rowGradeDepth")) g("rowGradeDepth").style.display = settings.moveGrading ? "flex" : "none";
            setVal("selGradeOrder",   settings.gradeOrder || "silent");
            if (g("rowGradeOrder")) g("rowGradeOrder").style.display = settings.moveGrading ? "flex" : "none";
            setVal("selGradeDisplay", settings.gradeDisplay || "both");
            if (g("rowGradeDisplay")) g("rowGradeDisplay").style.display = settings.moveGrading ? "flex" : "none";
            setVal("selGradeEngine", settings.gradeEngine || "sf19_lite");
            if (g("rowGradeEngine")) g("rowGradeEngine").style.display = settings.moveGrading ? "flex" : "none";
            if (g("rowGradeVariants")) g("rowGradeVariants").style.display = settings.moveGrading ? "flex" : "none";
            if (g("rowBlunderGuard")) g("rowBlunderGuard").style.display = settings.moveGrading ? "flex" : "none";
            if (g("rowBlunderGuardConfig")) g("rowBlunderGuardConfig").style.display = (settings.moveGrading && settings.blunderGuard) ? "flex" : "none";
            if (g("btnGradeVariants")) {
                const cnt = getCustomGradeCount();
                g("btnGradeVariants").textContent = cnt === 0 ? t("gvStandard") : `${t("gvCustom")} (${cnt}/${CUSTOM_GRADE_DEFS.length})`;
            }
            if (typeof state._updateBlunderGuardBtn === "function") state._updateBlunderGuardBtn();
            setChk("chkOpeningBook", settings.openingBook);
            setChk("chkForceOpening", settings.forceOpening);
            if (g("rowAutoFallback")) g("rowAutoFallback").style.display = settings.engineMode !== "local" ? "flex" : "none";
            if (g("rowOpeningBookOpts")) g("rowOpeningBookOpts").style.display = settings.openingBook ? "flex" : "none";
            if (typeof OpeningRepertoire !== "undefined") OpeningRepertoire.syncUi();

            state.shadow.querySelectorAll("#segScramblePm .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.scrpm === (settings.scramblePremoveMode || "smart")));
            state._syncScrambleModeDesc = () => {
                const el = g("lblScrambleModeDesc");
                if (!el) return;
                const isFs = settings.scramblePremoveMode === "fullsend";
                if (isFs) {
                    el.textContent = t("scrDescFullSend");
                    return;
                }
                const rawMin = parseFloat(settings.scrambleMinDelay);
                const rawMax = parseFloat(settings.scrambleMaxDelay);
                const minS = Number.isNaN(rawMin) ? 0.2 : Math.min(3, Math.max(0, rawMin));
                const maxS = Number.isNaN(rawMax) ? Math.max(minS, 0.7) : Math.min(3, Math.max(minS, rawMax));
                if (maxS <= 0) {
                    el.textContent = t("scrDescZero");
                } else {
                    const { computeSmartScrambleBudget } = require("analysis/dispatch.js");
                    const b = computeSmartScrambleBudget({ minMs: minS * 1000, maxMs: maxS * 1000 }, 15000, false, false);
                    el.textContent = t("scrDescSmart")
                        .replace("{d}", String(b.maxDepth))
                        .replace("{ms}", String(Math.round(b.searchMs)))
                        .replace("{min}", minS.toFixed(1))
                        .replace("{max}", maxS.toFixed(1));
                }
            };
            state._syncScrambleModeDesc();
            setChk("chkGhostBoard", settings.showGhostBoard);
            if (g("rowGhostPlies")) g("rowGhostPlies").style.display = settings.showGhostBoard ? "flex" : "none";
            if (g("rowGhostOpacity")) g("rowGhostOpacity").style.display = settings.showGhostBoard ? "flex" : "none";
            setVal("inpGhostPlies", settings.ghostBoardPlies ?? 4);
            if (g("lblGhostPlies")) g("lblGhostPlies").textContent = ((settings.ghostBoardPlies ?? 4) / 2).toFixed(1) + " " + t("mvShort");
            setVal("inpGhostOpacity", settings.ghostBoardOpacity ?? 0.65);
            if (g("lblGhostOpacity")) g("lblGhostOpacity").textContent = Math.round((settings.ghostBoardOpacity ?? 0.65) * 100) + "%";
            setChk("chkMove",          settings.autoMove);
            setChk("chkBlunderGuard",  settings.blunderGuard);
            if (g("rowAutoMoveOpts")) g("rowAutoMoveOpts").style.display = (settings.autoMove && !isFolded("autoMove")) ? "flex" : "none";
            setChk("chkSimulateMouse", settings.simulateMouse);
            if (g("rowSimulateMouse")) g("rowSimulateMouse").style.display = settings.autoMove ? "flex" : "none";
            if (g("rowSimMouseOpts")) g("rowSimMouseOpts").style.display = (settings.autoMove && settings.simulateMouse && !isFolded("simMouse")) ? "flex" : "none";
            setChk("chkSimMarkings",   settings.simThinkMarkings);
            setChk("chkSimCuriosity",  settings.simCuriosity);
            setChk("chkPremove",       settings.autoPremove);
            if (g("rowPremoveScrOnly")) g("rowPremoveScrOnly").style.display = settings.autoPremove ? "flex" : "none";
            setChk("chkPremoveScrambleOnly", settings.premoveScrambleOnly);
            setChk("chkPlayInsufDraw", settings.playInsufficientDraw);
            setChk("chkCheckmateType", settings.checkmateTypeEnabled);
            setChk("chkCmAutoDisable", settings.checkmateAutoDisable !== false);
            if (g("rowCheckmateTypeOpts")) g("rowCheckmateTypeOpts").style.display = (settings.checkmateTypeEnabled && !isFolded("checkmateType")) ? "flex" : "none";
            if (typeof state._updateCheckmateTypeBtn === "function") state._updateCheckmateTypeBtn();
            setChk("chkAutoAbort",     settings.autoAbortLowGames);
            if (g("rowAutoAbortGames")) g("rowAutoAbortGames").style.display = settings.autoAbortLowGames ? "flex" : "none";
            setVal("inpAutoAbortMinGames", settings.autoAbortMinGames ?? 150);
            setChk("chkAutoDraw",      settings.autoDrawEnabled);
            setChk("chkCompactMode",   settings.compactMode);
            if (g("enginePanel")) g("enginePanel").dataset.compact = settings.compactMode ? "true" : "false";
            setChk("chkPanicOverlays", settings.panicHideOverlays !== false);
            setVal("inpOutlineW",      settings.outlineWidth || 2);
            if (g("lblOutlineW")) g("lblOutlineW").textContent = (settings.outlineWidth || 2) + "px";
            if (g("rowOutlineWidth")) g("rowOutlineWidth").style.display = settings.visualType === "outline" ? "flex" : "none";
            setChk("chkHover",         settings.autoHover);
            setChk("chkHumanMode", settings.humanMode);
            setVal("selHumanPreset", settings.humanPreset || "master");
            setVal("inpHumanTimeScale", settings.humanTimeScale ?? 1);
            setVal("inpSkillReduction", settings.skillReduction ?? 50);
            if (g("lblSkillReduction") || g("lblSkillReductionDesc")) {
                const sr = getSkillReductionProfile(settings.skillReduction);
                const trLbl = t(sr.tierKey);
                if (g("lblSkillReduction")) g("lblSkillReduction").textContent = `${(trLbl && trLbl !== sr.tierKey) ? trLbl : sr.label} (${sr.level}%)`;
                if (g("lblSkillReductionDesc")) {
                    const dKey = sr.level <= 0 ? "srDescOff" : (sr.level < 50 ? "srDescLow" : (sr.level === 50 ? "srDescDefault" : (sr.level < 80 ? "srDescHigh" : (sr.level < 100 ? "srDescVeryHigh" : "srDescMax"))));
                    g("lblSkillReductionDesc").textContent = t(dKey);
                }
            }
            setChk("chkScrambleMode", settings.scrambleMode);
            setVal("inpScrambleSec", settings.scrambleThresholdSec ?? 13);
            setVal("inpScrambleMin", settings.scrambleMinDelay ?? 0.2);
            setVal("inpScrambleMax", settings.scrambleMaxDelay ?? 0.7);
            setChk("chkFlagOppMode", settings.flagOppMode);
            setVal("inpFlagOppSec", settings.flagOppThresholdSec ?? 3);
            setVal("inpFlagOppMin", settings.flagOppMinDelay ?? 0.0);
            setVal("inpFlagOppMax", settings.flagOppMaxDelay ?? 0.1);
            setChk("chkPremoveSuggestion", settings.showPremoveSuggestion);
            setChk("chkEvalBar",   settings.showEvalBar);
            setChk("chkMoveExplainer", settings.showMoveExplainer);
            setChk("chkSaveHistory", settings.saveGameHistory);
            const isMaiaSync = (settings.engineMode === "local" && getEngineById(settings.localModelId || "sf19_lite").format === "onnx");
            setVal("selFocus",     isMaiaSync ? (settings.maiaFocus || "balanced") : (settings.engineFocus || "balanced"));
            setVal("inpFocusAtk",  settings.focusAttack ?? 50);
            if (g("lblFocusAtk")) g("lblFocusAtk").textContent = settings.focusAttack ?? 50;
            setVal("inpFocusSaf",  settings.focusSafety ?? 50);
            if (g("lblFocusSaf")) g("lblFocusSaf").textContent = settings.focusSafety ?? 50;
            setVal("inpFocusSim",  settings.focusSimplify ?? 50);
            if (g("lblFocusSim")) g("lblFocusSim").textContent = settings.focusSimplify ?? 50;
            setVal("inpFocusTol",  settings.focusTolerance ?? 35);
            if (g("lblFocusTol")) g("lblFocusTol").textContent = settings.focusTolerance ?? 35;
            const mobileVal = isMobileDevice() ? "true" : "false";
            if (g("enginePanel")) g("enginePanel").dataset.mobile = mobileVal;
            if (g("modal")) g("modal").dataset.mobile = mobileVal;
            if (g("hideItemsModal")) g("hideItemsModal").dataset.mobile = mobileVal;
            setChk("chkAutoSkill", settings.autoSkill);
            setVal("inpAutoSkillGoal", settings.autoSkillGoalElo ?? 1500);
            {
                const tcSel = resolveAutoSkillTcSelection();
                const modeEl = g("selAutoSkillMode");
                const tcEl = g("selAutoSkillTcPreset");
                if (modeEl && modeEl.value !== tcSel.mode) modeEl.value = tcSel.mode;
                if (tcEl) {
                    const sig = `${tcSel.mode}:${tcSel.presets.map((p) => p.id).join(",")}`;
                    if (tcEl.dataset?.tcSig !== sig) {
                        tcEl.innerHTML = tcSel.presets.map((p) => `<option value="${p.id}">${p.label}</option>`).join("");
                        if (tcEl.dataset) tcEl.dataset.tcSig = sig;
                    }
                    if (tcEl.value !== tcSel.presetId) tcEl.value = tcSel.presetId;
                }
            }
            setChk("chkAutoSkillFatigue", settings.autoSkillFatigue);
            setVal("inpAutoSkillEndurance", settings.autoSkillEndurance ?? 50);
            if (g("lblAutoSkillEndurance")) g("lblAutoSkillEndurance").textContent = `${Math.round(Number(settings.autoSkillEndurance ?? 50))}%`;
            if (g("rowAutoSkillEndurance")) g("rowAutoSkillEndurance").style.display = (settings.autoSkill && settings.autoSkillFatigue) ? "flex" : "none";
            if (g("rowAutoSkillOpts")) g("rowAutoSkillOpts").style.display = (settings.autoSkill && !isFolded("autoSkill")) ? "flex" : "none";
            const curD = Math.min(25, Math.max(1, parseInt(settings.depth, 10) || 18));
            if (g("rowEngineDepth")) g("rowEngineDepth").style.display = settings.autoSkill ? "none" : "flex";
            setVal("inpEngineDepth", curD);
            if (g("lblEngineDepth")) g("lblEngineDepth").textContent = String(curD);
            if (typeof state._renderAutoSkillSlider === "function") state._renderAutoSkillSlider(true);
            setChk("chkPV",        (!isPuzzlePage() && isFairyVariantContext(getActiveGame())) ? settings.varShowPVArrows : settings.showPVArrows);
            setChk("chkMultiBest", settings.showMultiBest);
            setVal("inpMultiBestCount", settings.multiBestCount ?? 3);
            if (g("lblMultiBestCount")) g("lblMultiBestCount").textContent = settings.multiBestCount ?? 3;
            if (g("rowMultiBestCount")) g("rowMultiBestCount").style.display = settings.showMultiBest ? "flex" : "none";
            setVal("selMultiBestMode", settings.multiBestBadgeMode || "both");
            if (g("rowMultiBestMode")) g("rowMultiBestMode").style.display = settings.showMultiBest ? "flex" : "none";
            setChk("chkDefBoxes", settings.showDefenseBoxes);
            setChk("chkThreatArrows", settings.showThreatArrows);
            setChk("chkPinOverlays", settings.showPinOverlays);
            if (g("rowPinScope")) g("rowPinScope").style.display = settings.showPinOverlays ? "flex" : "none";
            if (g("segDefSide")) g("segDefSide").querySelectorAll(".seg-btn").forEach(b => b.classList.toggle("active", b.dataset.defside === (settings.pieceDefenseSide || "you")));
            if (g("segPinScope")) g("segPinScope").querySelectorAll(".seg-btn").forEach(b => b.classList.toggle("active", b.dataset.pinscope === (settings.pinScope || "all")));

            setVal("inpArrowW",    settings.arrowWidth || 15);
            if (g("lblArrowW")) g("lblArrowW").textContent = settings.arrowWidth || 15;
            setVal("inpArrowOp",   settings.arrowOpacity || 0.85);
            if (g("lblArrowOp")) g("lblArrowOp").textContent = Math.round((settings.arrowOpacity || 0.85) * 100) + "%";
            setChk("chkQueue",     settings.autoQueue);
            setChk("chkQueueHumanDelay", settings.autoQueueHumanDelay);
            setVal("inpQueueMin", settings.autoQueueMinDelay ?? settings.autoQueueDelay ?? 2);
            setVal("inpQueueMax", settings.autoQueueMaxDelay ?? settings.autoQueueDelay ?? 5);
            setVal("inpQueueMaxGames", settings.autoQueueMaxGames ?? 0);
            setChk("chkAutoRematch", settings.autoRematch);
            if (g("rowRematchOpts")) g("rowRematchOpts").style.display = settings.autoRematch ? "flex" : "none";
            state.shadow.querySelectorAll("#segRematchMode .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.rmmode === (settings.autoRematchMode || "accept")));
            setVal("inpRematchDelay", settings.autoRematchDelay ?? 1.5);
            setVal("inpRematchDecline", settings.autoRematchDeclineChance ?? 0);
            if (g("lblRematchDecline")) g("lblRematchDecline").textContent = `${Math.round(Number(settings.autoRematchDeclineChance ?? 0))}%`;
            if (g("rowRematchDecline")) g("rowRematchDecline").style.display = (settings.autoRematchMode || "accept") !== "request" ? "flex" : "none";
            if (g("rowQueueDelay")) g("rowQueueDelay").style.display = (settings.autoQueue && !isFolded("queue")) ? "flex" : "none";
            setVal("inpLocalServerUrl", settings.localServerUrl || "");
            setChk("chkLocalServerDirect", settings.localServerDirect !== false);
            updateAutoQueueProgressUI();
            if (g("rowDelayWindow")) g("rowDelayWindow").style.display = !settings.humanMode ? "flex" : "none";
            setVal("inpMin",       settings.minDelay);
            setVal("inpMax",       settings.maxDelay);
            setChk("chkVarRun",    settings.varAutoRun !== false);
            setVal("inpVarDepth",  settings.varDepth ?? 16);
            if (g("lblVarDepth")) g("lblVarDepth").textContent = String(settings.varDepth ?? 16);
            setChk("chkVarMove",   settings.varAutoMove);
            setChk("chkVarSimulateMouse", settings.varSimulateMouse);
            if (g("rowVarSimulateMouse")) g("rowVarSimulateMouse").style.display = settings.varAutoMove ? "flex" : "none";
            setChk("chkVarHumanMode", settings.varHumanMode);
            setVal("selVarHumanPreset", settings.varHumanPreset || "master");
            setVal("inpVarHumanTimeScale", settings.varHumanTimeScale ?? 1);
            if (g("lblVarHumanTimeScale")) g("lblVarHumanTimeScale").textContent = `${Number(settings.varHumanTimeScale ?? 1).toFixed(2)}x`;
            setChk("chkVarScrambleMode", settings.varScrambleMode);
            setVal("inpVarScrambleSec", settings.varScrambleThresholdSec ?? 13);
            setVal("inpVarScrambleMin", settings.varScrambleMinDelay ?? 0.2);
            setVal("inpVarScrambleMax", settings.varScrambleMaxDelay ?? 0.7);
            setChk("chkVarEvalBar", settings.varShowEvalBar !== false);
            setVal("inpVarMin",    settings.varMinDelay ?? 0);
            setVal("inpVarMax",    settings.varMaxDelay ?? 0);
            if (g("rowVarDelayWindow")) g("rowVarDelayWindow").style.display = settings.varHumanMode ? "none" : "flex";
            if (g("rowVarMoveKeybind")) g("rowVarMoveKeybind").style.display = settings.varAutoMove ? "none" : "flex";
            if (g("btnVarMoveKeybind")) g("btnVarMoveKeybind").textContent = (!settings.varMoveKeybind || settings.varMoveKeybind === "None") ? t("none") : settings.varMoveKeybind;
            setChk("chkPzMove",    settings.pzAutoMove);
            setChk("chkPzSimulateMouse", settings.pzSimulateMouse);
            if (g("rowPzSimulateMouse")) g("rowPzSimulateMouse").style.display = settings.pzAutoMove ? "flex" : "none";
            setChk("chkPzBarelyBeat", settings.pzBarelyBeat);
            setChk("chkPzStopRating", settings.pzStopRatingEnabled);
            setVal("inpPzStopRating", settings.pzStopRating ?? 3999);
            if (g("rowPzStopRating")) g("rowPzStopRating").style.display = isLichessTrainingPage() ? "flex" : "none";
            if (g("rowPzStopRatingVal")) g("rowPzStopRatingVal").style.display = (isLichessTrainingPage() && settings.pzStopRatingEnabled) ? "flex" : "none";
            setChk("chkPzQueue",   settings.autoQueue);
            setChk("chkPzQueueHumanDelay", settings.autoQueueHumanDelay);
            setVal("inpPzQueueMin", settings.autoQueueMinDelay ?? settings.autoQueueDelay ?? 2);
            setVal("inpPzQueueMax", settings.autoQueueMaxDelay ?? settings.autoQueueDelay ?? 5);
            setVal("inpPzQueueMaxGames", settings.autoQueueMaxGames ?? 0);
            if (g("rowPzQueueDelay")) g("rowPzQueueDelay").style.display = (isMultiplayerPuzzlePage() && settings.autoQueue && !isFolded("queue")) ? "flex" : "none";
            updateAutoQueueProgressUI();
            if (g("rowPzMoveKeybind")) g("rowPzMoveKeybind").style.display = settings.pzAutoMove ? "none" : "flex";
            if (g("btnPzMoveKeybind")) g("btnPzMoveKeybind").textContent = (!settings.pzMoveKeybind || settings.pzMoveKeybind === "None") ? t("none") : settings.pzMoveKeybind;
            if (g("segPzSpeed")) g("segPzSpeed").querySelectorAll(".seg-btn").forEach(b => b.classList.toggle("active", b.dataset.pzspd === (settings.pzSpeed || "medium")));

            // Engine mode segments
            if (settings.engineMode === "sfonline") settings.engineMode = "cloud";
            const modes = { cloud: g("segCloud"), local: g("segLocal") };
            Object.entries(modes).forEach(([m, el]) => { if (el) el.classList.toggle("active", settings.engineMode === m); });

            if (settings.visualType === "boxes") saveSetting("visualType", "arrow");
            const visType = g("visType");
            if (visType) visType.value = settings.visualType;

            // Fade duration slider
            const durSlider = g("visDuration");
            const durText = g("visDurationText");
            if (durSlider) {
                const sv = Math.min(5, Math.max(0, parseFloat(settings.visualDuration) || 0));
                durSlider.value = sv;
                if (durText) durText.innerText = sv.toFixed(1) + "s";
                const rowFadeEl = g("rowFadeOut");
                if (rowFadeEl) rowFadeEl.style.display = sv <= 0 ? "none" : "flex";
            }
            setChk("chkFadeOut",   settings.visualFadeOut);
            setChk("chkPersist",   settings.highlightPersist);

            // Highlight color — inline DOM-only sync (no save, no visual mutation)
            try {
                const _rgb = hslToRgb(state.h, state.s, state.l);
                const _hex = rgbToHex(_rgb.r, _rgb.g, _rgb.b);
                if (g("inpR")) { g("inpR").value = _rgb.r; g("inpG").value = _rgb.g; g("inpB").value = _rgb.b; }
                if (g("inpHex")) g("inpHex").value = _hex;
                if (g("colorPreview")) g("colorPreview").style.background = _hex;
                if (g("sliderH")) { g("sliderH").value = state.h; g("sliderS").value = state.s; g("sliderL").value = state.l; }
            } catch(_) {}

            // Appearance
            const segLayout = g("segPanelLayout");
            if (segLayout) {
                const fmt = PANEL_LAYOUT_DEFAULTS[settings.panelLayout] ? settings.panelLayout : "double";
                segLayout.querySelectorAll(".seg-btn").forEach(b => b.classList.toggle("active", b.dataset.layout === fmt));
            }
            if (typeof state._applyUiDesign === "function") {
                const curDesign = g("enginePanel")?.dataset?.design || "old";
                const wantDesign = settings.uiDesign === "new" ? "new" : "old";
                if (curDesign !== wantDesign) state._applyUiDesign(wantDesign);
                else state.shadow.querySelectorAll("#segUiDesign .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.uidesign === wantDesign));
            }
            const segUi = g("segUiPreset");
            if (segUi) {
                const uip = settings.uiPreset === "advanced" ? "advanced" : "basic";
                segUi.querySelectorAll(".seg-btn").forEach(b => b.classList.toggle("active", b.dataset.uipreset === uip));
                if (g("btnAdvUi")) g("btnAdvUi").classList.toggle("active", uip === "advanced");
            }
            const segAnim = g("segMenuAnim");
            if (segAnim) {
                const alvl = (settings.menuAnimationLevel === "medium" || settings.menuAnimationLevel === "high") ? settings.menuAnimationLevel : "low";
                segAnim.querySelectorAll(".seg-btn").forEach(b => b.classList.toggle("active", b.dataset.animlvl === alvl));
            }
            applyMenuAnimations();
            setVal("selFakeTitle", settings.fakeTitle || "off");
            setVal("selFakeBadge", settings.fakeMembership || "off");
            const selMenuPos = g("selMenuPos");
            if (selMenuPos) selMenuPos.value = settings.menuPosition;

            const inpMenuOp = g("inpMenuOp");
            const lblMenuOp = g("lblMenuOp");
            if (inpMenuOp) { inpMenuOp.value = settings.menuOpacity; if (lblMenuOp) lblMenuOp.innerText = Math.round(settings.menuOpacity * 100) + "%"; }

            // Keybind button labels
            const btnMK = g("btnMoveKeybind");
            if (btnMK) btnMK.textContent = (!settings.moveKeybind || settings.moveKeybind === "None") ? t("none") : settings.moveKeybind;
            const btnAMK = g("btnAutoMoveKeybind");
            if (btnAMK) btnAMK.textContent = (!settings.autoMoveKeybind || settings.autoMoveKeybind === "None") ? t("none") : settings.autoMoveKeybind;
            const btnUK = g("btnUiKeybind");
            if (btnUK) btnUK.textContent = (!settings.uiKeybind || settings.uiKeybind === "None") ? t("none") : settings.uiKeybind;

            // Show/hide move keybind row
            const rowMK = g("rowMoveKeybind");
            if (rowMK) rowMK.style.display = settings.autoMove ? "none" : "flex";

            // Fade/color section visibility when nativeArrow selected
            const hideCol = (settings.visualType === "nativeArrow" || settings.visualType === "none");
            const sectColor = g("sectHighlightColor");
            if (sectColor) sectColor.style.display = hideCol ? "none" : "flex";

            // Local model settings
            setVal("selLocalPerfPreset", settings.localPerfPreset || "standard");
            syncLocalSettingsInputs();
            updateLocalSettingsUI();
        }

        function updateUI() {
            if (!state.ui?.panel) return;
            const mobileAttr = isMobileDevice() ? "true" : "false";
            if (state.ui.panel.dataset.mobile !== mobileAttr) state.ui.panel.dataset.mobile = mobileAttr;
            if (state.ui.modal && state.ui.modal.dataset.mobile !== mobileAttr) state.ui.modal.dataset.mobile = mobileAttr;
            if (state.ui.hideItemsModal && state.ui.hideItemsModal.dataset.mobile !== mobileAttr) state.ui.hideItemsModal.dataset.mobile = mobileAttr;
            const isPz = isPuzzlePage();
            const isFairyVar = !isPz && isFairyVariantContext(getActiveGame());
            const nextModeAttr = isPz ? "puzzle" : (isFairyVar ? "variant" : "game");
            if (state.ui.panel.dataset.mode !== nextModeAttr) {
                state.ui.panel.dataset.mode = nextModeAttr;
                updateLocalSettingsUI();
                if (!state.ui.panel.classList.contains("minified") && !state._panelResizeActive) {
                    if (typeof state._restorePanelDimensions === "function") state._restorePanelDimensions();
                    else applyMenuPosition();
                }
            }
            if (!state.ui.panel.classList.contains("minified") && !state._panelResizeActive && !state.ui.panel.classList.contains("sf-startup-anim") && !state.ui.panel.classList.contains("sf-panel-expand")) {
                const wantMin = getPanelMinWidth(isPz ? "puzzle" : (isFairyVar ? "single" : (settings.panelLayout || "double"))) + "px";
                if (state.ui.panel.style.minWidth !== wantMin) state.ui.panel.style.minWidth = wantMin;
            }
            const setDisp = (el, v) => { if (el && el.style.display !== v) el.style.display = v; };
            const setOp = (el, v) => { if (el && el.style.opacity !== v) el.style.opacity = v; };
            const setDis = (el, v) => { if (el && el.disabled !== Boolean(v)) el.disabled = Boolean(v); };
            const isFolded = (k) => Boolean(settings.collapsedSubpanels?.[k]);
            const syncFoldBtn = (k, show) => {
                if (!state.shadow) return;
                const exp = !isFolded(k);
                state.shadow.querySelectorAll(`.sub-fold-btn[data-fold="${k}"]`).forEach((btn) => {
                    setDisp(btn, show ? "inline-flex" : "none");
                    const expStr = exp ? "true" : "false";
                    if (btn.getAttribute("aria-expanded") !== expStr) btn.setAttribute("aria-expanded", expStr);
                });
            };
            state.shadow?.querySelectorAll("[data-card]").forEach((card) => {
                const k = card.dataset?.card;
                const want = isFolded(k) ? "true" : "false";
                if (k && card.dataset.collapsed !== want) card.dataset.collapsed = want;
            });
            state.shadow?.querySelectorAll(".card-fold-btn[data-cardfold]").forEach((btn) => {
                const k = btn.dataset?.cardfold;
                const want = isFolded(k) ? "false" : "true";
                if (k && btn.getAttribute("aria-expanded") !== want) btn.setAttribute("aria-expanded", want);
            });
            setDisp(state.ui.rowPanelLayout, isPz ? "none" : "flex");
            setDisp(state.ui.rowMultiBest, (isPz || isFairyVar) ? "none" : "flex");
            setDisp(state.ui.rowMultiBestCount, (!isPz && !isFairyVar && settings.showMultiBest) ? "flex" : "none");
            setDisp(state.ui.rowMultiBestMode, (!isPz && !isFairyVar && settings.showMultiBest) ? "flex" : "none");
            setDisp(state.ui.rowPremoveSuggestion, (isPz || isFairyVar) ? "none" : "flex");
            setDisp(state.ui.rowFakeTitle, isPz ? "none" : "flex");
            setDisp(state.ui.rowFakeBadge, isPz ? "none" : "flex");
            setDisp(state.ui.rowFakeName, isPz ? "none" : "flex");
            setDisp(state.ui.rowFakeCountry, isPz ? "none" : "flex");
            setDisp(state.ui.rowFakeAvatar, isPz ? "none" : "flex");
            const isMaiaLocal = (settings.engineMode === "local" && getEngineById(settings.localModelId || "sf19_lite").format === "onnx");
            if (!isPz && !isFairyVar) {
                const humanActive = isHumanModeActive();
                setDisp(state.ui.rowAutoFallback, settings.engineMode !== "local" ? "flex" : "none");
                syncFoldBtn("autoMove", Boolean(settings.autoMove));
                setDisp(state.ui.rowAutoMoveOpts, (settings.autoMove && !isFolded("autoMove")) ? "flex" : "none");
                setDisp(state.ui.rowSimulateMouse, settings.autoMove ? "flex" : "none");
                syncFoldBtn("simMouse", Boolean(settings.autoMove && settings.simulateMouse));
                setDisp(state.ui.rowSimMouseOpts, (settings.autoMove && settings.simulateMouse && !isFolded("simMouse")) ? "flex" : "none");
                setDisp(state.ui.rowPremoveScrOnly, settings.autoPremove ? "flex" : "none");
                setOp(state.ui.rowPremoveScrOnly, settings.scrambleMode ? "1" : "0.45");
                setDisp(state.ui.rowAutoAbortGames, settings.autoAbortLowGames ? "flex" : "none");
                setOp(state.ui.rowHover, isSimMouseOn() ? "1" : "0.45");
                setDisp(state.ui.rowHumanSubWrap, "flex");
                setDisp(state.ui.rowOpeningBook, "flex");
                setDisp(state.ui.rowOpeningBookOpts, settings.openingBook ? "flex" : "none");
                syncFoldBtn("human", Boolean(settings.humanMode));
                {
                    const hControlled = Boolean(humanActive && settings.autoSkill);
                    const showHumanSub = Boolean(settings.humanMode && !isFolded("human"));
                    setDisp(state.ui.rowHumanOpts, showHumanSub ? "flex" : "none");
                    setDisp(state.ui.rowHumanPreset, showHumanSub ? "flex" : "none");
                    setOp(state.ui.rowHumanPreset, hControlled ? "0.45" : "1");
                    setDis(state.ui.selHumanPreset, hControlled);
                    if (state.ui.lblHumanNote) {
                        setDisp(state.ui.lblHumanNote, (showHumanSub && hControlled) ? "block" : "none");
                        if (showHumanSub && hControlled) {
                            const hnTxt = t("humanManagedAutoSkill");
                            if (state.ui.lblHumanNote.textContent !== hnTxt) state.ui.lblHumanNote.textContent = hnTxt;
                        }
                    }
                    if (state.ui.rowHumanTimeScale) setDisp(state.ui.rowHumanTimeScale, showHumanSub ? "flex" : "none");
                    if (state.ui.lblHumanTimeScale && showHumanSub) {
                        const ts = getHumanTimeScale();
                        const nowUiClk = performance.now();
                        let rawClk = state._uiRawClkCache?.clk ?? null;
                        if (!state._uiRawClkCache || (nowUiClk - state._uiRawClkCache.at) >= 250) {
                            rawClk = readRawClocks(getActiveGame());
                            state._uiRawClkCache = { at: nowUiClk, clk: rawClk };
                        }
                        let tsTxt = `${ts.toFixed(2)}x · ${t("htAuto")}`;
                        if (rawClk) {
                            const myMs = state.playingAs === 2 ? rawClk.bMs : rawClk.wMs;
                            const incMs = rawClk.metaIncMs !== null ? rawClk.metaIncMs : (state._detectedIncMs || 0);
                            if (Number.isFinite(myMs) && myMs > 0) {
                                const pace = computeClockPacing(myMs + incMs * 16, myMs, 0.25, getScrambleConfig(), true, ts);
                                tsTxt = `${ts.toFixed(2)}x · ~${(pace.paceMs / 1000).toFixed(1)}s/mv`;
                            }
                        }
                        if (state.ui.lblHumanTimeScale.textContent !== tsTxt) state.ui.lblHumanTimeScale.textContent = tsTxt;
                    }
                }
                if (state.ui.lblSkillReduction || state.ui.lblSkillReductionDesc) {
                    const sr = getSkillReductionProfile(settings.skillReduction);
                    const trLbl = t(sr.tierKey);
                    const srTxt = `${(trLbl && trLbl !== sr.tierKey) ? trLbl : sr.label} (${sr.level}%)`;
                    if (state.ui.lblSkillReduction && state.ui.lblSkillReduction.textContent !== srTxt) state.ui.lblSkillReduction.textContent = srTxt;
                    if (state.ui.lblSkillReductionDesc) {
                        const dKey = sr.level <= 0 ? "srDescOff" : (sr.level < 50 ? "srDescLow" : (sr.level === 50 ? "srDescDefault" : (sr.level < 80 ? "srDescHigh" : (sr.level < 100 ? "srDescVeryHigh" : "srDescMax"))));
                        const dTxt = t(dKey);
                        if (state.ui.lblSkillReductionDesc.textContent !== dTxt) state.ui.lblSkillReductionDesc.textContent = dTxt;
                    }
                }
                syncFoldBtn("scramble", Boolean(settings.scrambleMode));
                setDisp(state.ui.rowScrambleOpts, (settings.scrambleMode && !isFolded("scramble")) ? "flex" : "none");
                syncFoldBtn("flagOpp", Boolean(settings.flagOppMode));
                setDisp(state.ui.rowFlagOppOpts, (settings.flagOppMode && !isFolded("flagOpp")) ? "flex" : "none");
                setDisp(state.ui.rowDelayWindow, (isFairyVar || !settings.humanMode) ? "flex" : "none");
                if (state.ui.rowFocus) {
                    const titleEl = state.shadow?.getElementById("lblFocusTitle");
                    const wantTitle = isMaiaLocal ? t("humanFocus") : t("engineFocus");
                    if (titleEl && titleEl.textContent !== wantTitle) titleEl.textContent = wantTitle;

                    const selF = state.ui.selFocus;
                    const wantMode = isMaiaLocal ? "maia" : "engine";
                    if (selF && selF.dataset.focusMode !== wantMode) {
                        selF.dataset.focusMode = wantMode;
                        const opts = [
                            ["balanced", t("focusBalanced")],
                            ["aggressive", t("focusAggressive")],
                            ["tal", t("focusTal")],
                            ["brilliant", t("focusBrilliant")],
                            ["hyper_brilliant", t("focusHyperBrilliant")],
                            ["gambit", t("focusGambit")],
                            ["traps", t("focusTraps")],
                            ["initiative", t("focusInitiative")],
                            ["safety", t("focusSafety")],
                            ["conversion", t("focusConversion")],
                            ["custom", t("focusCustom")]
                        ];
                        selF.innerHTML = opts.map(([v, lbl]) => `<option value="${v}">${escapeHtml(lbl)}</option>`).join("");
                    }
                    const activeFocusVal = isMaiaLocal ? (settings.maiaFocus || "balanced") : (settings.engineFocus || "balanced");
                    if (selF && selF.value !== activeFocusVal) selF.value = activeFocusVal;

                    let reason = "";
                    if (!isMaiaLocal) {
                        if (humanActive) reason = t("focusOffHuman");
                        else if (settings.autoSkill) reason = t("focusOffAutoSkill");
                    }
                    const focusDisabled = Boolean(reason);
                    setDisp(state.ui.rowFocus, "flex");
                    setOp(state.ui.rowFocus, focusDisabled ? "0.45" : "1");
                    setDis(selF, focusDisabled);
                    if (state.ui.lblFocusNote) {
                        setDisp(state.ui.lblFocusNote, focusDisabled ? "block" : "none");
                        if (focusDisabled && state.ui.lblFocusNote.textContent !== reason) state.ui.lblFocusNote.textContent = reason;
                    }
                    const showFocusCustom = Boolean(!focusDisabled && activeFocusVal === "custom");
                    syncFoldBtn("focus", showFocusCustom);
                    setDisp(state.ui.rowFocusCustom, (showFocusCustom && !isFolded("focus")) ? "flex" : "none");
                }
                syncFoldBtn("autoSkill", Boolean(settings.autoSkill));
                setDisp(state.ui.rowAutoSkillOpts, (settings.autoSkill && !isFolded("autoSkill")) ? "flex" : "none");
                setDisp(state.ui.rowEngineDepth, settings.autoSkill ? "none" : "flex");
                const curDepthUi = Math.min(25, Math.max(1, parseInt(settings.depth, 10) || 18));
                if (state.ui.inpEngineDepth && state.ui.inpEngineDepth.value !== String(curDepthUi)) state.ui.inpEngineDepth.value = String(curDepthUi);
                if (state.ui.lblEngineDepth && state.ui.lblEngineDepth.textContent !== String(curDepthUi)) state.ui.lblEngineDepth.textContent = String(curDepthUi);
                if (state.ui.lblAutoSkillMode && settings.autoSkill) {
                    const drvKey = isMaiaLocal
                        ? "autoSkillDriveMaia"
                        : (isHumanModeActive()
                            ? "autoSkillDriveHuman"
                            : (settings.engineMode === "local" ? "autoSkillDriveSf" : "autoSkillDriveCloud"));
                    const drvTxt = t(drvKey);
                    if (state.ui.lblAutoSkillMode.textContent !== drvTxt) state.ui.lblAutoSkillMode.textContent = drvTxt;
                }
                const fatInfo = (settings.autoSkill && settings.autoSkillFatigue) ? getAutoSkillFatigueInfo() : null;
                if (state.ui.rowAutoSkillEndurance) {
                    setDisp(state.ui.rowAutoSkillEndurance, (settings.autoSkill && settings.autoSkillFatigue) ? "flex" : "none");
                }
                if (state.ui.lblAutoSkillEndurance && settings.autoSkill && settings.autoSkillFatigue && fatInfo) {
                    const pct = Math.round(Number(settings.autoSkillEndurance ?? 50));
                    const endTxt = fatInfo.dropElo > 0
                        ? `${pct}% · -${fatInfo.dropElo} Elo`
                        : `${pct}% · ${fatInfo.gamesPlayed}/${fatInfo.warmupGames ?? 2} ${t("ghGames")}`;
                    if (state.ui.lblAutoSkillEndurance.textContent !== endTxt) state.ui.lblAutoSkillEndurance.textContent = endTxt;
                }
                if (state.ui.lblAutoSkillLive) {
                    setDisp(state.ui.lblAutoSkillLive, settings.autoSkill ? "inline" : "none");
                    if (settings.autoSkill) {
                        const ev = (typeof state._activeAutoSkillEval === "number") ? state._activeAutoSkillEval : getLatestEvalForYou(state.lastSeenFEN);
                        const elo = (typeof state._activeAutoSkillElo === "number" && Number.isFinite(state._activeAutoSkillElo))
                            ? state._activeAutoSkillElo
                            : computeAutoSkillElo(ev);
                        const dropSuffix = (fatInfo && fatInfo.dropElo > 0) ? ` -${fatInfo.dropElo}` : "";
                        const nextTxt = `${elo}${dropSuffix} (${ev > 0 ? "+" : ""}${ev.toFixed(1)})`;
                        if (state.ui.lblAutoSkillLive.textContent !== nextTxt) state.ui.lblAutoSkillLive.textContent = nextTxt;
                    }
                }
                syncFoldBtn("checkmateType", Boolean(settings.checkmateTypeEnabled));
                setDisp(state.ui.rowCheckmateTypeOpts, (settings.checkmateTypeEnabled && !isFolded("checkmateType")) ? "flex" : "none");
                syncFoldBtn("grading", Boolean(settings.moveGrading));
                setDisp(state.ui.rowGradeOpts, (settings.moveGrading && !isFolded("grading")) ? "flex" : "none");
                setDisp(state.ui.rowGradeDepth, settings.moveGrading ? "flex" : "none");
                setDisp(state.ui.rowGradeOrder, settings.moveGrading ? "flex" : "none");
                setDisp(state.ui.rowGradeDisplay, settings.moveGrading ? "flex" : "none");
                setDisp(state.ui.rowGradeEngine, settings.moveGrading ? "flex" : "none");
                setDisp(state.ui.rowGradeVariants, settings.moveGrading ? "flex" : "none");
                setDisp(state.ui.rowBlunderGuard, settings.moveGrading ? "flex" : "none");
                setDisp(state.ui.rowBlunderGuardConfig, (settings.moveGrading && settings.blunderGuard) ? "flex" : "none");
                syncFoldBtn("streamer", Boolean(settings.streamerMode));
                setDisp(state.ui.rowStreamerOpts, (settings.streamerMode && !isFolded("streamer")) ? "flex" : "none");
                setDisp(state.ui.rowStreamerStyle, "flex");
                syncFoldBtn("moveAudio", Boolean(settings.moveAudio));
                setDisp(state.ui.rowMoveAudioOpts, (settings.moveAudio && !isFolded("moveAudio")) ? "flex" : "none");
                const mpMode = isMultiplayerMode();
                const hQueue = Boolean(settings.autoQueueHumanDelay);
                const qRow = state.ui.chkQueue?.closest?.(".switch-row");
                setDisp(qRow, mpMode ? "flex" : "none");
                syncFoldBtn("queue", Boolean(mpMode && settings.autoQueue));
                setDisp(state.ui.rowQueueDelay, (mpMode && settings.autoQueue && !isFolded("queue")) ? "flex" : "none");
                setOp(state.ui.rowQueueDelayRange, hQueue ? "0.45" : "1");
                setDis(state.ui.inpQueueMin, hQueue);
                setDis(state.ui.inpQueueMax, hQueue);
                setDisp(state.ui.lblQueueHumanStatus, (mpMode && settings.autoQueue && hQueue) ? "block" : "none");
            } else if (isFairyVar) {
                const vDisp = getVariantDisplayInfo(getActiveGame());
                const isFogVarUi = Boolean(vDisp.variant?.isFogOfWar);
                const isBugVarUi = vDisp.variant?.key === "bughouse";
                const isHivemindUi = isBugVarUi && (state._loadedModelId === "hivemind_bughouse" || settings.varModelId === "hivemind_bughouse");
                const bugSmartOn = isBugVarUi && Boolean(settings.varAutoMove);
                setDisp(state.ui.rowVarDepth, (isHivemindUi || isFogVarUi) ? "none" : "flex");
                if (state.ui.varActiveBadge) {
                    if (state.ui.varActiveBadge.textContent !== vDisp.text) state.ui.varActiveBadge.textContent = vDisp.text;
                    if (state.ui.varActiveBadge.dataset.state !== vDisp.state) state.ui.varActiveBadge.dataset.state = vDisp.state;
                }
                if (state.ui.lblVarMoveTitle) {
                    const wantMoveLbl = t(isBugVarUi ? "bugSmartAutoMove" : "autoMove");
                    if (state.ui.lblVarMoveTitle.textContent !== wantMoveLbl) state.ui.lblVarMoveTitle.textContent = wantMoveLbl;
                }
                setDisp(state.ui.rowVarMoveKeybind, settings.varAutoMove ? "none" : "flex");
                setDisp(state.ui.rowVarSimulateMouse, settings.varAutoMove ? "flex" : "none");
                if (state.ui.chkPV) state.ui.chkPV.checked = Boolean(settings.varShowPVArrows);
                setDisp(state.ui.rowVarHumanMode, (isBugVarUi || isFogVarUi) ? "none" : "flex");
                setDisp(state.ui.rowVarScrambleMode, isFogVarUi ? "none" : "flex");
                setDisp(state.ui.varBugHint, isBugVarUi ? "block" : "none");
                if (state.ui.varBugHint && isBugVarUi) {
                    const wantHint = isHivemindUi
                        ? "Hivemind (1-ply ONNX · weaker than SF search). Open Local Engines to tune Guard / Sit % / Temp."
                        : `${t("varBugHint")} · Default (Recommended) — open Local Engines to switch/tune.`;
                    if (state.ui.varBugHint.textContent !== wantHint) state.ui.varBugHint.textContent = wantHint;
                }
                syncFoldBtn("varHuman", Boolean(!isBugVarUi && !isFogVarUi && settings.varHumanMode));
                // Always expose Pace Profile, Time Scale, and 4-clock readout on bughouse (even when Auto-Move is OFF).
                const showVarHumanOpts = isFogVarUi ? false : (isBugVarUi ? true : Boolean(settings.varHumanMode && !isFolded("varHuman")));
                setDisp(state.ui.rowVarHumanOpts, showVarHumanOpts ? "flex" : "none");
                syncFoldBtn("varScramble", Boolean(!isFogVarUi && settings.varScrambleMode));
                setDisp(state.ui.rowVarScrambleOpts, (!isFogVarUi && settings.varScrambleMode && !isFolded("varScramble")) ? "flex" : "none");
                setDisp(state.ui.rowVarDelayWindow, (isBugVarUi || (!isFogVarUi && settings.varHumanMode)) ? "none" : "flex");
                if (state.ui.varClockDisplay && showVarHumanOpts) {
                    const rawV = readRawClocks(getActiveGame());
                    const incSecV = rawV ? Math.round((rawV.metaIncMs !== null ? rawV.metaIncMs : (state._detectedIncMs || 0)) / 1000) : 0;
                    let vClkTxt = rawV
                        ? `W ${fmtClockMs(rawV.wMs)} · B ${fmtClockMs(rawV.bMs)} · +${incSecV}s`
                        : t("clockNotFound");
                    if (isBugVarUi && rawV) {
                        const pUi = require("analysis/clocks.js").readBughousePartnerState(state.playingAs === 2 ? "b" : "w");
                        if (pUi && Number.isFinite(pUi.partnerMs) && Number.isFinite(pUi.partnerOppMs)) {
                            vClkTxt = `B1 ${fmtClockMs(rawV.wMs)}/${fmtClockMs(rawV.bMs)} · B2 ${fmtClockMs(pUi.partnerMs)}/${fmtClockMs(pUi.partnerOppMs)}`;
                        }
                    }
                    if (state.ui.varClockDisplay.textContent !== vClkTxt) state.ui.varClockDisplay.textContent = vClkTxt;
                }
                if (state.ui.varDelayDisplay) {
                    const tagV = state.lastTelemetryTag ? ` [${state.lastTelemetryTag}]` : "";
                    const minV = Math.max(0, parseFloat(settings.varMinDelay) || 0);
                    const maxV = Math.max(minV, parseFloat(settings.varMaxDelay) || 0);
                    const recBugTxt = (state.calculatedDelay && state.calculatedDelay !== "..." && state.lastTelemetryTag)
                        ? `${t("bugArrowsOnly")} · ${state.calculatedDelay}s${tagV}`
                        : `${t("bugArrowsOnly")}${tagV}`;
                    const vTxt = (isBugVarUi ? bugSmartOn : settings.varHumanMode)
                        ? `${isBugVarUi ? t("bugSmartPace") : t("humanPaceLbl")} ${state.calculatedDelay === "..." ? "..." : `${state.calculatedDelay || "0.0"}s`}${tagV}`
                        : (isBugVarUi ? recBugTxt : (((minV === 0 && maxV === 0) ? t("delayInstant") : `${t("nextDelayLbl")} ${state.calculatedDelay || "0.0"}s`) + tagV));
                    if (state.ui.varDelayDisplay.textContent !== vTxt) state.ui.varDelayDisplay.textContent = vTxt;
                }
                syncFoldBtn("streamer", Boolean(settings.streamerMode));
                setDisp(state.ui.rowStreamerOpts, (settings.streamerMode && !isFolded("streamer")) ? "flex" : "none");
                setDisp(state.ui.rowStreamerStyle, "flex");
                syncFoldBtn("moveAudio", Boolean(settings.moveAudio));
                setDisp(state.ui.rowMoveAudioOpts, (settings.moveAudio && !isFolded("moveAudio")) ? "flex" : "none");
            } else {
                const mpPz = isMultiplayerPuzzlePage();
                const hQueuePz = Boolean(settings.autoQueueHumanDelay);
                const isTr = isLichessTrainingPage();
                const stopHit = isPzStopRatingReached();
                setDisp(state.ui.rowPzBarelyBeat, mpPz ? "flex" : "none");
                setDisp(state.ui.rowPzStopRating, isTr ? "flex" : "none");
                setDisp(state.ui.rowPzStopRatingVal, (isTr && settings.pzStopRatingEnabled) ? "flex" : "none");
                setDisp(state.ui.rowPzQueue, mpPz ? "flex" : "none");
                syncFoldBtn("queue", Boolean(mpPz && settings.autoQueue));
                setDisp(state.ui.rowPzQueueDelay, (mpPz && settings.autoQueue && !isFolded("queue")) ? "flex" : "none");
                setOp(state.ui.rowPzQueueDelayRange, hQueuePz ? "0.45" : "1");
                setDis(state.ui.inpPzQueueMin, hQueuePz);
                setDis(state.ui.inpPzQueueMax, hQueuePz);
                setDisp(state.ui.lblPzQueueHumanStatus, (mpPz && settings.autoQueue && hQueuePz) ? "block" : "none");
                setDisp(state.ui.rowPzSimulateMouse, settings.pzAutoMove ? "flex" : "none");
                setDisp(state.ui.rowPzMoveKeybind, settings.pzAutoMove ? "none" : "flex");
                syncFoldBtn("streamer", Boolean(settings.streamerMode));
                setDisp(state.ui.rowStreamerOpts, (settings.streamerMode && !isFolded("streamer")) ? "flex" : "none");
                setDisp(state.ui.rowStreamerStyle, "none");
                syncFoldBtn("moveAudio", Boolean(settings.moveAudio));
                setDisp(state.ui.rowMoveAudioOpts, (settings.moveAudio && !isFolded("moveAudio")) ? "flex" : "none");
                if (state.ui.pzPaceDisplay) {
                    const curR = stopHit ? getLichessTrainingRating() : null;
                    const tag = state.pzPaceTag ? ` [${state.pzPaceTag}]` : "";
                    const pTxt = stopHit ? `${t("stoppedRatingLbl")} ${curR} >= ${settings.pzStopRating}` : `${t("pzDelayLbl")} ${state.calculatedDelay || "0.0"}s${tag}`;
                    if (state.ui.pzPaceDisplay.textContent !== pTxt) state.ui.pzPaceDisplay.textContent = pTxt;
                }
            }
            const isMinifiedPanel = state.ui.panel.classList.contains("minified");
            if (!isMinifiedPanel && state.ui.pzTempSolDisplay) {
                const showTempSol = Boolean(isPz && !isSilentOn() && !isOverlayHidden("arrows"));
                setDisp(state.ui.pzTempSolDisplay, showTempSol ? "flex" : "none");
                if (showTempSol) {
                    const fenNow = state.lastSeenFEN || sanitizeFEN(getRawBoardFEN());
                    let sol = getChessComTempPuzzleSolution(fenNow);
                    let lbl = t("solutionLbl");
                    let lblCol = "#3fb950";
                    if (isPzStopRatingReached()) {
                        const curR = getLichessTrainingRating();
                        lbl = t("targetHitLbl");
                        lblCol = "#3fb950";
                        sol = `${curR} / ${settings.pzStopRating}`;
                    } else if (sol === "--" && fenNow && state.lastSentFEN === fenNow && state.currentBestMove) {
                        sol = state.currentBestMove;
                        lbl = t("engineLbl");
                        lblCol = "#58a6ff";
                    } else if (sol === "--" && state.isThinking) {
                        sol = "...";
                        lbl = t("thinkingLbl");
                        lblCol = "#58a6ff";
                    }
                    if (state.ui.pzSolLbl) {
                        if (state.ui.pzSolLbl.textContent !== lbl) state.ui.pzSolLbl.textContent = lbl;
                        if (state.ui.pzSolLbl.style.color !== lblCol) state.ui.pzSolLbl.style.color = lblCol;
                    }
                    if (state.ui.pzSolVal && state.ui.pzSolVal.textContent !== sol) state.ui.pzSolVal.textContent = sol;
                }
            }
            if (!isMinifiedPanel && state.ui.clockDisplay) {
                const showClk = Boolean(!isPz && settings.humanMode);
                setDisp(state.ui.clockDisplay, showClk ? "block" : "none");
                const nowClk = performance.now();
                if (showClk && (!state._lastClockUiTick || nowClk - state._lastClockUiTick >= 300)) {
                    state._lastClockUiTick = nowClk;
                    const g = getActiveGame();
                    const raw = readRawClocks(g);
                    let txt;
                    if (raw) {
                        const incSec = Math.round((raw.metaIncMs !== null ? raw.metaIncMs : (state._detectedIncMs || 0)) / 1000);
                        const dTxt = state.lastConcludedDepth ? ` · D${state.lastConcludedDepth}` : "";
                        txt = `W ${fmtClockMs(raw.wMs)} · B ${fmtClockMs(raw.bMs)} · +${incSec}s${dTxt}`;
                    } else {
                        txt = t("clockNotFound");
                    }
                    if (state.ui.clockDisplay.textContent !== txt) state.ui.clockDisplay.textContent = txt;
                }
            }
            const silentNow = isSilentOn();
            if (!isMinifiedPanel) {
                const isErrOrDl = (state.lastLiveResult || "").includes("#f85149") || (state.lastLiveResult || "").includes("#d29922");
                const displayMoveHtml = (silentNow && !isErrOrDl)
                    ? formatMoveResult(getActiveModelTitle(), state.isThinking ? t("thinkingDots") : (state.currentBestMove ? t("armed") : t("standby")), t("silentMode"))
                    : state.lastMoveResult;
                const displayLiveHtml = (silentNow && !isErrOrDl)
                    ? formatLiveResult("•", {
                        text: state.isThinking ? t("silentBg") : (state.currentBestMove ? (isAutoMoveOn() ? t("autoMoveArmed") : t("moveReadyKey")) : t("waitingTurn")),
                        color: state.currentBestMove && !state.isThinking ? "#3fb950" : "#8b949e"
                    }, "", t("silentHidden"))
                    : state.lastLiveResult;

                if (state.ui.moveResult && state.ui.moveResult.dataset.lastHtml !== displayMoveHtml) {
                    state.ui.moveResult.dataset.lastHtml = displayMoveHtml;
                    state.ui.moveResult.innerHTML = displayMoveHtml;
                }
                if (state.ui.liveOutput && state.ui.liveOutput.dataset.lastHtml !== displayLiveHtml) {
                    state.ui.liveOutput.dataset.lastHtml = displayLiveHtml;
                    state.ui.liveOutput.innerHTML = displayLiveHtml;
                }
                if (state.ui.gradeBanner) {
                    if (!isPz && !isFairyVar && settings.moveGrading && !silentNow && !isOverlayHidden("grades")) {
                        const bannerSig = `${settings.language}|${settings.gradeDisplay}|${settings.gradeEngine}|${state.gradeBreakdownOpen ? 1 : 0}|${state.graderLoading ? state.graderDownloadTxt : 0}|${state.lastUserGrade?.uci || ""}:${state.lastUserGrade?.meta?.code || ""}|${state.lastOppGrade?.uci || ""}:${state.lastOppGrade?.meta?.code || ""}|${state.lastGrade?.uci || ""}:${state.lastGrade?.meta?.code || ""}|${state.gradeTally?.w?.moves || 0}:${state.gradeTally?.b?.moves || 0}`;
                        if (state._lastBannerSig !== bannerSig) {
                            state._lastBannerSig = bannerSig;
                            let gHtml;
                            const accBadge = (state.gradeTally && (state.gradeTally.w.moves || state.gradeTally.b.moves))
                                ? `<span style="font-size:10px; color:var(--bot-t-sec); font-family:monospace; margin-left:4px;">W:${getTallyAccText("w")} B:${getTallyAccText("b")} ${state.gradeBreakdownOpen ? "▲" : "▾"}</span>`
                                : "";
                            const gDisp = settings.gradeDisplay || "both";
                            const showU = (gDisp === "both" || gDisp === "you") ? state.lastUserGrade : null;
                            const showO = (gDisp === "both" || gDisp === "opp") ? state.lastOppGrade : null;
                            const singleG = showU || showO || (gDisp === "both" ? state.lastGrade : null);
                            if (showU && showO) {
                                const u = showU, o = showO;
                                const whoTxt = (g) => g.who === "You" ? t("youShort") : t("oppShort");
                                const chip = (g) => `<span style="display:inline-flex; align-items:center; gap:4px; min-width:0;"><span style="display:inline-flex; align-items:center; justify-content:center; width:17px; height:17px; border-radius:50%; background:${g.meta.color}; color:#fff; font-weight:900; font-size:9px; flex-shrink:0;">${gradeBadgeInnerHtml(g.meta, 10)}</span><span style="color:var(--bot-t-sec); font-weight:600; font-size:11px;">${whoTxt(g)}:<span style="color:var(--bot-t); font-family:monospace; margin-left:2px;">${g.uci}</span></span></span>`;
                                gHtml = `<span style="display:inline-flex; align-items:center; gap:7px; min-width:0; overflow:hidden;">${chip(u)}<span style="color:var(--bot-t-sub);">·</span>${chip(o)}</span><span style="flex-shrink:0;">${accBadge}</span>`;
                            } else if (singleG) {
                                const g = singleG;
                                const whoTxt = g.who === "You" ? t("youShort") : t("oppShort");
                                const trGLbl = t(`grade_${g.meta.code}`);
                                const gLbl = (trGLbl && trGLbl !== `grade_${g.meta.code}`) ? trGLbl : g.meta.label;
                                const lossTxt = parseFloat(g.winLoss) > 0.2 ? `-${g.winLoss}%` : `D${g.depth || getTargetGradeDepth()}`;
                                gHtml = `<span style="display:inline-flex; align-items:center; gap:6px; min-width:0;"><span style="display:inline-flex; align-items:center; justify-content:center; width:20px; height:20px; border-radius:50%; background:${g.meta.color}; color:#fff; font-weight:900; font-size:10px; flex-shrink:0;">${gradeBadgeInnerHtml(g.meta, 12)}</span><span style="color:var(--bot-t-sec); font-weight:600;">${whoTxt}: <span style="color:var(--bot-t); font-family:monospace;">${g.uci}</span></span></span><span style="display:inline-flex; align-items:center; gap:5px; font-weight:700; color:${g.meta.color}; flex-shrink:0;"><span>${gLbl}</span><span style="font-size:10.5px; opacity:0.8; font-family:monospace;">${lossTxt}</span>${accBadge}</span>`;
                            } else {
                                const gEngTag = settings.gradeEngine === "sf19_full" ? "SF19 Full" : "SF19";
                                const stTxt = state.graderLoading ? (state.graderDownloadTxt || t("loadingGrader")) : `${gEngTag} D${getTargetGradeDepth()} ${t("readyLbl")}`;
                                gHtml = `<span style="color:var(--bot-t-sec); font-weight:600;">${t("moveGrading")}</span><span style="color:#58a6ff; font-family:monospace; font-size:11px;">${stTxt}${accBadge}</span>`;
                            }
                            if (state.ui.gradeBanner.dataset.lastHtml !== gHtml) {
                                state.ui.gradeBanner.dataset.lastHtml = gHtml;
                                state.ui.gradeBanner.innerHTML = gHtml;
                            }
                        }
                        setDisp(state.ui.gradeBanner, "flex");
                    } else {
                        setDisp(state.ui.gradeBanner, "none");
                    }
                }
                if (state.ui.explainerBar) {
                    const showExp = Boolean(!isPz && !isFairyVar && settings.showMoveExplainer && !silentNow && !isOverlayHidden("grades"));
                    if (showExp) {
                        setDisp(state.ui.explainerBar, "flex");
                        const isOpen = Boolean(state.explainerOpen);
                        const wantMode = state.explainerMode === "last" ? "last" : "best";
                        const curFenNow = state.lastSeenFEN || "";
                        const bestFen = state.lastSentFEN || "";
                        const bestMove = state.currentBestMove || "";
                        const bestFresh = Boolean(bestMove && bestFen && (!curFenNow || bestFen === curFenNow));
                        const bestPvKey = bestFresh && Array.isArray(state.currentPV) ? state.currentPV.slice(0, 4).join(",") : "";
                        const { timeline, idx } = getActiveTimelineAndIdx();
                        const tlTip = (timeline && idx >= 1 && timeline[idx]?.prevFen && timeline[idx]?.mvInfo?.uci) ? timeline[idx] : null;
                        const tlPrev = (tlTip && idx >= 2 && timeline[idx - 1]?.mvInfo?.uci) ? timeline[idx - 1] : null;
                        const tlGrade = tlTip ? state.gradesByMoveKey?.[`${tlTip.prevFen}|${tlTip.fen}|${tlTip.mvInfo.uci}`] : null;
                        const lastG = tlGrade || state.lastGrade || state.lastUserGrade || state.lastOppGrade || null;
                        const c0 = Array.isArray(state.lastCandidates) ? state.lastCandidates[0] : null;
                        const c1 = Array.isArray(state.lastCandidates) ? state.lastCandidates[1] : null;
                        const cpGap = (bestFresh && c0 && c1 && !c0.evalPending && !c1.evalPending && c0.move?.slice(0, 4) === bestMove.slice(0, 4) && typeof c0.cpMover === "number" && typeof c1.cpMover === "number")
                            ? Math.max(0, c0.cpMover - c1.cpMover)
                            : 0;
                        const evalBucket = (state.hudEvalTxt && /^[+-]?\d/.test(state.hudEvalTxt))
                            ? (Math.round(parseFloat(state.hudEvalTxt) * 10) / 10).toFixed(1)
                            : String(state.hudEvalTxt || "");
                        const expSig = `${settings.language}|${wantMode}|${isOpen ? 1 : 0}|${curFenNow}|${bestFresh ? bestMove : ""}|${bestPvKey}|${evalBucket}|${Math.round(cpGap / 25)}|${state.isThinking ? 1 : 0}|${tlTip ? tlTip.mvInfo.uci : ""}|${lastG?.uci || ""}:${lastG?.meta?.code || ""}:${lastG?.exp?.why || ""}`;
                        if (state._lastExpSig !== expSig) {
                            state._lastExpSig = expSig;
                            let expObj = null;
                            let activeTab = wantMode;
                            const buildBestExp = () => {
                                if (!bestFresh) return null;
                                const storedSnap = state.gradeSnapshots?.[bestFen];
                                const evalNum = (state.hudEvalTxt && /^[+-]?\d/.test(state.hudEvalTxt)) ? parseFloat(state.hudEvalTxt) : null;
                                const mateM = String(state.hudEvalTxt || "").match(/^(-?)M(\d+)$/);
                                const snapB = storedSnap || {
                                    side: bestFen.split(" ")[1] || "w",
                                    bestMove,
                                    evalWhite: mateM ? null : (evalNum !== null && !Number.isNaN(evalNum) ? String(evalNum) : null),
                                    mate: mateM ? (mateM[1] === "-" ? -parseInt(mateM[2], 10) : parseInt(mateM[2], 10)) : null
                                };
                                return explainMove({
                                    mode: "best",
                                    prevFen: bestFen,
                                    uci: bestMove,
                                    pvArr: Array.isArray(state.currentPV) ? state.currentPV : [bestMove],
                                    before: snapB,
                                    oppLastTo: state.oppLastTo || null,
                                    oppLastWasCapture: Boolean(state.oppLastWasCapture),
                                    cpGap
                                });
                            };
                            const buildLastExp = () => {
                                if (lastG?.exp && (!tlTip || (lastG.uci === tlTip.mvInfo.uci && (!lastG.exp.uci || lastG.exp.uci === tlTip.mvInfo.uci)))) {
                                    return lastG.exp;
                                }
                                if (tlTip) {
                                    const prevWasCap = Boolean(tlPrev?.prevFen && tlPrev?.mvInfo?.uci && wasCaptureBetween(tlPrev.prevFen, tlPrev.mvInfo.uci));
                                    return explainMove({
                                        mode: "last",
                                        prevFen: tlTip.prevFen,
                                        currFen: tlTip.fen,
                                        uci: tlTip.mvInfo.uci,
                                        before: state.gradeSnapshots?.[tlTip.prevFen] || null,
                                        after: state.gradeSnapshots?.[tlTip.fen] || null,
                                        oppLastTo: tlPrev?.mvInfo?.to || null,
                                        oppLastWasCapture: prevWasCap
                                    });
                                }
                                return lastG?.exp || null;
                            };
                            if (wantMode === "best") {
                                expObj = buildBestExp();
                                if (!expObj && !state.isThinking) {
                                    const fallbackLast = buildLastExp();
                                    if (fallbackLast) { expObj = fallbackLast; activeTab = "last"; }
                                }
                            } else {
                                expObj = buildLastExp();
                                if (!expObj) {
                                    const fallbackBest = buildBestExp();
                                    if (fallbackBest) { expObj = fallbackBest; activeTab = "best"; }
                                }
                            }
                            state.ui.explainerBar.dataset.open = isOpen ? "true" : "false";
                            state.ui.explainerBar.dataset.tone = expObj?.headlineTone || "neutral";
                            if (state.ui.explainerHead) state.ui.explainerHead.setAttribute("aria-expanded", isOpen ? "true" : "false");
                            if (state.ui.explainerTabBest) state.ui.explainerTabBest.classList.toggle("active", activeTab === "best");
                            if (state.ui.explainerTabLast) state.ui.explainerTabLast.classList.toggle("active", activeTab === "last");
                            if (state.ui.explainerIcon) {
                                const iconMap = { tactic: "⚡", good: "✓", warn: "!", bad: "✕", neutral: "i" };
                                state.ui.explainerIcon.textContent = expObj ? (iconMap[expObj.headlineTone] || "i") : "i";
                            }
                            if (state.ui.explainerHeadline) {
                                state.ui.explainerHeadline.textContent = expObj
                                    ? `${expObj.san} · ${expObj.headline}`
                                    : (wantMode === "best" && state.isThinking ? t("expAnalyzing") : t("expWait"));
                            }
                            if (state.ui.explainerEval) {
                                const evTxt = expObj?.evalBadge || "";
                                state.ui.explainerEval.textContent = evTxt;
                                state.ui.explainerEval.style.display = evTxt ? "inline-flex" : "none";
                            }
                            if (state.ui.explainerBody) {
                                if (isOpen && expObj && Array.isArray(expObj.bullets) && expObj.bullets.length) {
                                    state.ui.explainerBody.style.display = "flex";
                                    state.ui.explainerBody.innerHTML = expObj.bullets.map(b =>
                                        `<div class="exp-bullet" data-kind="${escapeHtml(b.kind || "pos")}"><span class="exp-b-lbl">${escapeHtml(b.label)}</span><span class="exp-b-txt">${escapeHtml(b.text)}</span></div>`
                                    ).join("");
                                } else {
                                    state.ui.explainerBody.style.display = "none";
                                    state.ui.explainerBody.innerHTML = "";
                                }
                            }
                        }
                    } else {
                        setDisp(state.ui.explainerBar, "none");
                    }
                }
            }
            if (state.ui.tallyPanel && state.ui.gradeBreakdown) {
                const inWsReport = Boolean(settings.uiDesign === "new" && state.activeWsTab === "grading");
                if (!isPz && !isFairyVar && (state.gradeBreakdownOpen || inWsReport) && (settings.moveGrading || inWsReport) && !isUiTargetHidden("tally") && !silentNow && !isOverlayHidden("grades")) {
                    const tallyData = state.gradeTally || resetGradeTally();
                    const tallySig = `${settings.language}|${settings.gradeDisplay}|${tallyData.w.moves}:${tallyData.b.moves}|${state.lastUserGrade?.uci || ""}:${state.lastUserGrade?.meta?.code || ""}|${state.lastOppGrade?.uci || ""}:${state.lastOppGrade?.meta?.code || ""}|${getCustomGradeCount()}`;
                    if (state._lastTallySig !== tallySig) {
                        state._lastTallySig = tallySig;
                        const baseOrder = ["genius", "brilliant", "checkmate", "onlyMove", "great", "novelty", "theoryPlus", "book", "best", "lucky", "excellent", "interesting", "good", "dubious", "inaccuracy", "mistake", "miss", "missPlus", "mouseSlip", "stalemateThrow", "botez", "blunder", "superBlunder", "megaBlunder", "resign"];
                        const stdSet = new Set(["brilliant", "great", "best", "excellent", "good", "book", "inaccuracy", "mistake", "miss", "blunder"]);
                        const activeGradeKeys = baseOrder.filter(k => stdSet.has(k) || isCustomGradeOn(k) || (tallyData.w?.[k] || 0) > 0 || (tallyData.b?.[k] || 0) > 0);
                        const rows = activeGradeKeys.map(k => {
                            const m = GRADE_META[k];
                            const trLbl = t("grade_" + m.code);
                            const lbl = (trLbl && trLbl !== "grade_" + m.code) ? trLbl : m.label;
                            return `<div style="display:flex; align-items:center; justify-content:space-between; padding:2px 0;">
                                <span style="font-family:monospace; font-weight:700; min-width:24px; text-align:center;">${tallyData.w[k] || 0}</span>
                                <span style="display:inline-flex; align-items:center; gap:6px; color:${m.color}; font-weight:600;"><span style="display:inline-flex; width:17px; height:17px; border-radius:50%; background:${m.color}; color:#fff; font-size:8.5px; font-weight:900; align-items:center; justify-content:center;">${gradeBadgeInnerHtml(m, 10)}</span>${lbl}</span>
                                <span style="font-family:monospace; font-weight:700; min-width:24px; text-align:center;">${tallyData.b[k] || 0}</span>
                            </div>`;
                        }).join("");
                        const gDispNow = settings.gradeDisplay || "both";
                        const expCards = [];
                        if ((gDispNow === "both" || gDispNow === "you") && state.lastUserGrade?.exp) expCards.push(state.lastUserGrade);
                        if ((gDispNow === "both" || gDispNow === "opp") && state.lastOppGrade?.exp && state.lastOppGrade !== state.lastUserGrade) expCards.push(state.lastOppGrade);
                        const expCardsHtml = expCards.length ? `<div style="border-top:1px solid var(--bot-b); margin-top:4px; padding-top:6px; display:flex; flex-direction:column; gap:5px;">
                            <div style="font-size:10px; font-weight:700; text-transform:uppercase; color:var(--bot-t-sec); letter-spacing:0.05em;">${t("expTitle")}</div>
                            ${expCards.map(g => `
                                <div style="padding:5px 7px; border-radius:6px; background:var(--bot-card-bg); border:1px solid var(--bot-card-b); display:flex; flex-direction:column; gap:2px;">
                                    <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                                        <span style="font-weight:700; color:${g.meta.color}; font-size:11px;">${g.who === "You" ? t("youShort") : t("oppShort")}: <span style="font-family:monospace; color:var(--bot-t);">${escapeHtml(g.exp.san)}</span> · ${escapeHtml((t("grade_" + g.meta.code) !== "grade_" + g.meta.code) ? t("grade_" + g.meta.code) : g.meta.label)}</span>
                                        <span style="font-size:10px; font-family:monospace; color:var(--bot-t-sec);">${escapeHtml(g.exp.evalShift)}</span>
                                    </div>
                                    <div style="font-size:10.5px; color:var(--bot-t); line-height:1.35;">${escapeHtml(g.exp.why)}</div>
                                    ${g.exp.line ? `<div style="font-size:10px; font-family:monospace; color:#58a6ff; line-height:1.3;">${escapeHtml(g.exp.line)}</div>` : ""}
                                </div>
                            `).join("")}
                        </div>` : "";
                        const bdHtml = `<div style="display:flex; justify-content:space-between; align-items:center; font-weight:700; border-bottom:1px solid var(--bot-b); padding-bottom:5px; margin-bottom:2px;"><span>${t("white")} (${getTallyAccText("w")})</span><span>${t("black")} (${getTallyAccText("b")})</span></div>${rows}${expCardsHtml}`;
                        state.ui.gradeBreakdown.innerHTML = bdHtml;
                    }
                    if (settings.uiDesign !== "new") {
                        if (state.ui.tallyPanel.style.display !== "flex") state.ui.tallyPanel.style.display = "flex";
                    } else if (state.ui.tallyPanel.style.display !== "none") {
                        state.ui.tallyPanel.style.display = "none";
                    }
                } else {
                    if (state.ui.tallyPanel.style.display !== "none") state.ui.tallyPanel.style.display = "none";
                }
            }

            if (state.ui.delayDisplay) {
                const min = Math.max(0, parseFloat(settings.minDelay) || 0);
                const max = Math.max(min, parseFloat(settings.maxDelay) || 0);
                const humanTimingActive = Boolean(settings.humanMode);
                const tagTxt = state.lastTelemetryTag ? ` [${state.lastTelemetryTag}]` : "";
                const calcVal = state.calculatedDelay || "0.0";
                const humanDisp = calcVal === "..." ? "..." : `${calcVal}s`;
                const txt = humanTimingActive
                    ? `${t("humanPaceLbl")} ${humanDisp}${tagTxt}`
                    : (((min === 0 && max === 0) ? t("delayInstant") : `${t("nextDelayLbl")} ${calcVal}s`) + tagTxt);
                if (state.ui.delayDisplay.textContent !== txt) state.ui.delayDisplay.textContent = txt;
            }
            if (state.ui.miniHud && state.ui.panel.classList.contains("minified")) {
                const hudScoreTxt = silentNow ? "•" : (state.hudEvalTxt || "0.0");
                const hudAdvObj = silentNow
                    ? { text: state.isThinking ? t("thinkingDots") : (state.currentBestMove ? (isAutoMoveOn() ? t("armed") : t("readyLbl")) : t("silentLbl")), color: state.currentBestMove && !state.isThinking ? "#3fb950" : "#8b949e" }
                    : (state.isThinking ? { text: t("thinkingDots"), color: "#58a6ff" } : (state.hudStatus || { text: t("readyLbl"), color: "#8b949e" }));
                const hudMoveTxt = silentNow ? t("silentLbl") : (state.isThinking && !state.currentBestMove ? "..." : (state.hudMove || "--"));

                const nowMs = performance.now();
                let hudTimeTxt;
                if (state.isThinking) {
                    hudTimeTxt = `${((nowMs - state.analysisStartTime) / 1000).toFixed(1)}s`;
                } else if (isAutoMoveOn() && state.currentBestMove && state.moveTargetTime > nowMs) {
                    hudTimeTxt = `${Math.max(0, (state.moveTargetTime - nowMs) / 1000).toFixed(1)}s`;
                } else {
                    hudTimeTxt = state.calculatedDelay === "..." ? "..." : `${state.calculatedDelay || "0.0"}s`;
                }

                if (state.ui.hudScore && state.ui.hudScore.textContent !== hudScoreTxt) state.ui.hudScore.textContent = hudScoreTxt;
                if (state.ui.hudAdv) {
                    if (state.ui.hudAdv.textContent !== hudAdvObj.text) state.ui.hudAdv.textContent = hudAdvObj.text;
                    if (state.ui.hudAdv.style.color !== hudAdvObj.color) state.ui.hudAdv.style.color = hudAdvObj.color;
                }
                if (state.ui.hudMove && state.ui.hudMove.textContent !== hudMoveTxt) state.ui.hudMove.textContent = hudMoveTxt;
                if (state.ui.hudTime && state.ui.hudTime.textContent !== hudTimeTxt) state.ui.hudTime.textContent = hudTimeTxt;
                if (state.ui.hudGrade) {
                    const hudDisp = settings.gradeDisplay || "both";
                    const hudG = hudDisp === "you" ? state.lastUserGrade : (hudDisp === "opp" ? state.lastOppGrade : state.lastGrade);
                    if (!isPz && settings.moveGrading && !silentNow && !isOverlayHidden("grades") && hudG) {
                        const gm = hudG.meta;
                        const gInner = gradeBadgeInnerHtml(gm, 11);
                        state.ui.hudGrade.style.display = "inline-flex";
                        if (state.ui.hudGrade.dataset.code !== gm.code) {
                            state.ui.hudGrade.dataset.code = gm.code;
                            state.ui.hudGrade.innerHTML = gInner;
                        }
                        state.ui.hudGrade.style.background = gm.color;
                        state.ui.hudGrade.title = `${hudG.who}: ${hudG.uci} · ${gm.label}`;
                    } else {
                        state.ui.hudGrade.style.display = "none";
                    }
                }
            }
        }

        Object.assign(exports, {
            enforceBounds,
            scheduleEnforceBounds,
            syncAllUI,
            updateUI
        });
    });

})();
