const { getEngineById } = require("../engines/registry.js");
const { state, settings } = require("../core/state.js");
const { rgbToHex, hslToRgb } = require("../core/colors.js");
const { isMobileDevice, isPuzzlePage, isLichessTrainingPage, getLichessTrainingRating, isPzStopRatingReached, isMultiplayerPuzzlePage, isMultiplayerMode, isAutoMoveOn, isSimMouseOn, isHumanModeActive, isSilentOn, getActiveGame, isFairyVariantContext, getVariantDisplayInfo } = require("../core/config.js");
const { saveSetting } = require("../core/storage.js");
const { getRawBoardFEN, sanitizeFEN } = require("../chess/board-fen.js");
const { readRawClocks, fmtClockMs } = require("../analysis/clocks.js");
const { isUiTargetHidden, isOverlayHidden } = require("../features/cosmetics-streamer.js");
const { OpeningRepertoire } = require("../chess/openings-repertoire.js");
const { getTargetGradeDepth, GRADE_META, CUSTOM_GRADE_DEFS, isCustomGradeOn, getCustomGradeCount, gradeBadgeInnerHtml } = require("../visuals/grade-promo-visuals.js");
const { resetGradeTally, getTallyAccText } = require("../visuals/pv-multibest.js");
const { getLatestEvalForYou, getAutoSkillFatigueInfo, computeAutoSkillElo, resolveAutoSkillTcSelection, getSkillReductionProfile, getHumanTimeScale } = require("../analysis/human-gradient.js");
const { explainMove, wasCaptureBetween } = require("../analysis/move-explainer.js");
const { getActiveTimelineAndIdx } = require("../engines/grader.js");
const { getActiveModelTitle, formatMoveResult, formatLiveResult, computeClockPacing, getScrambleConfig } = require("../analysis/dispatch.js");
const { getChessComTempPuzzleSolution } = require("../puzzles/solution-reader.js");
const { updateAutoQueueProgressUI } = require("../automation/auto-queue.js");
const { applyMenuAnimations, applyMenuPosition, syncLocalSettingsInputs, updateLocalSettingsUI, PANEL_LAYOUT_DEFAULTS, getPanelMinWidth, getSiteDefaults } = require("./theme.js");
const { t, escapeHtml } = require("../i18n/index.js");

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
            const { computeSmartScrambleBudget } = require("../analysis/dispatch.js");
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
                const pUi = require("../analysis/clocks.js").readBughousePartnerState(state.playingAs === 2 ? "b" : "w");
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
