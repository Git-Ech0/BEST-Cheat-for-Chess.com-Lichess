const { getEngineById } = require("../engines/registry.js");
const { state, settings } = require("../core/state.js");
const { hexToRgb, rgbToHsl } = require("../core/colors.js");
const { getScriptVersion, getActiveDepth, isSimMouseOn, isSilentOn, isEvalBarOn, isPvArrowsOn, isPuzzlePage, isSupportedScriptPage, getActiveGame, isFairyVariantContext } = require("../core/config.js");
const { readGmOrLs, getSiteKey, gmSave, saveSetting, CONFIG_SECTIONS, getAllConfigSectionIds, filterConfigBySections, getAvailableSectionsForConfig, exportConfigPayload, parseImportedConfig, diffImportedConfig, applyImportedConfig } = require("../core/storage.js");
const { isOverlayHidden, applyStreamerMode, applyCosmetics } = require("../features/cosmetics-streamer.js");
const { PieceMods, BoardMods, MouseMods } = require("../features/studio-mods.js");
const { MoveAudio } = require("../features/move-audio.js");
const { OpeningBook } = require("../chess/openings-book.js");
const { Visuals } = require("../visuals/visual-manager.js");
const { SimCursor } = require("../visuals/sim-cursor.js");
const { GRADE_META, BLUNDER_GUARD_PRESETS, CUSTOM_GRADE_DEFS, getCustomGradeCount, getActiveGradeCodes, isBlunderGuardActive, isGradeGuarded, getGuardedActiveGradeCodes, hasGuardedGrades, getGradeDesc, gradeBadgeInnerHtml, isMaiaLocalActive, GradeVisual, PromoVisual } = require("../visuals/grade-promo-visuals.js");
const { syncTacticalDisplaySetting, DefenseVisual } = require("../visuals/tactical-overlays.js");
const { PV, resetGradeTally, getMultiBestCount, buildCandidatesFromMultiPV, MultiBest } = require("../visuals/pv-multibest.js");
const { GhostBoard } = require("../visuals/ghost-board.js");
const { EvalBar } = require("../visuals/eval-bar.js");
const { sendEngineInitCommands } = require("../engines/engine-core.js");
const { loadLocalEngine } = require("../engines/loader.js");
const { destroyGraderEngine, initGraderEngine, pumpGraderQueue, enqueueGraderFen, computeAndShowGrade, getActiveTimelineAndIdx, refreshGradesForTimeline } = require("../engines/grader.js");
const { analyze, isUserTurn } = require("../analysis/dispatch.js");
const { toggleAutoQueue } = require("../automation/auto-queue.js");
const { syncColor, applyTheme, openModalOv, closeModalOv, applyMenuPosition, applyTallyPositionAndSize } = require("./theme.js");
const { scheduleEnforceBounds, syncAllUI, updateUI } = require("./update-ui.js");
const { t, escapeHtml, applyLanguage } = require("../i18n/index.js");
const { bindUnifiedDrag, bindSettingControl: bind } = require("./bind-helpers");
const { checkPerfPresetDeviation } = require("./bind-local-modal");
const { openConfigPreview } = require("./config-preview.js");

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
            const mvExec = require("../automation/move-executor.js");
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
    const cmMod = require("../chess/checkmate-types.js");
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
