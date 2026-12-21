const { state, settings } = require("../core/state.js");
const { hexToRgb, rgbToHsl } = require("../core/colors.js");
const { getActiveDepth, isSimMouseOn, isSilentOn, getActiveGame } = require("../core/config.js");
const { getSiteKey, gmSave, saveSetting } = require("../core/storage.js");
const { isOverlayHidden } = require("../features/cosmetics-streamer.js");
const { PieceMods, BoardMods, MouseMods } = require("../features/studio-mods.js");
const { Visuals } = require("../visuals/visual-manager.js");
const { SimCursor } = require("../visuals/sim-cursor.js");
const { GRADE_META, CUSTOM_GRADE_DEFS, getCustomGradeCount, gradeBadgeInnerHtml, isMaiaLocalActive, GradeVisual, PromoVisual } = require("../visuals/grade-promo-visuals.js");
const { syncTacticalDisplaySetting, DefenseVisual } = require("../visuals/tactical-overlays.js");
const { PV, resetGradeTally, buildCandidatesFromMultiPV, MultiBest } = require("../visuals/pv-multibest.js");
const { GhostBoard } = require("../visuals/ghost-board.js");
const { EvalBar } = require("../visuals/eval-bar.js");
const { destroyGraderEngine, initGraderEngine, pumpGraderQueue, enqueueGraderFen, computeAndShowGrade, getActiveTimelineAndIdx, refreshGradesForTimeline } = require("../engines/grader.js");
const { analyze, isUserTurn } = require("../analysis/dispatch.js");
const { syncColor, applyTheme, openModalOv, closeModalOv, applyMenuPosition, applyTallyPositionAndSize } = require("./theme.js");
const { scheduleEnforceBounds, updateUI } = require("./update-ui.js");
const { t, escapeHtml } = require("../i18n/index.js");
const { bindUnifiedDrag, bindSettingControl: bind } = require("./bind-helpers");
const { checkPerfPresetDeviation } = require("./bind-local-modal");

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

    bind(state.ui.inpDepth, "depth", "num");
    bind(state.ui.chkAutoTime, "autoTimeMgmt", "chk");
    bind(state.ui.chkAutoFallback, "autoFallback", "chk");
    bind(state.ui.chkRun, "autoRun", "chk");
    const refreshOverlayVis = () => {
        const silent = isSilentOn();
        if (silent || isOverlayHidden("arrows")) {
            Visuals.removeByType('bestmove');
            Visuals.removeByType('analysis');
            PV.clear();
            MultiBest.clear();
            PromoVisual.clear();
        } else {
            if (state.currentBestMove) Visuals.add(state.currentBestMove, 'bestmove');
            if (settings.showPVArrows) PV.update(state.currentPV);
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
        else if (settings.showEvalBar) EvalBar.create();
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
    state._updateGradeVariantsBtn = updateGradeVariantsBtn;
    state._renderGradeVariantsModal = renderGradeVariantsModal;
    const regradeCurrentTimeline = () => {
        state._gradeSnapRev = (state._gradeSnapRev || 0) + 1;
        MultiBest._resolvedCache = null;
        if (!settings.moveGrading) {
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
        if (settings.showMultiBest && MultiBest.cands.length) MultiBest.draw();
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

    bind(state.ui.chkPV, "showPVArrows", "chk");
    bind(state.ui.chkMultiBest, "showMultiBest", "chk");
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
                if (!state.isThinking && !isMaiaLocalActive() && !(settings.engineMode !== "local" && state.activeCloudApi !== "chessapi") && isUserTurn(getActiveGame()) && (state.lastCandidates?.length || 0) < v) {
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
            if (settings.showPVArrows) { PV.clear(); PV.update(state.currentPV); }
            if (settings.showMultiBest) { MultiBest.draw(); }
        };
    }
    if (state.ui.inpArrowOp) {
        state.ui.inpArrowOp.oninput = (e) => {
            const v = Math.min(1, Math.max(0.2, parseFloat(e.target.value) || 0.85));
            saveSetting("arrowOpacity", v);
            if (state.ui.lblArrowOp) state.ui.lblArrowOp.textContent = Math.round(v * 100) + "%";
            if (settings.visualType === "arrow" && state.currentBestMove) { Visuals.removeByType("bestmove"); Visuals.add(state.currentBestMove, "bestmove"); }
            if (settings.showPVArrows) { PV.clear(); PV.update(state.currentPV); }
            if (settings.showMultiBest) { MultiBest.draw(); }
        };
    }
    if (state.ui.gradeBanner) {
        state.ui.gradeBanner.onclick = () => {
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
        new ResizeObserver(() => {
            const tp = state.ui?.tallyPanel;
            if (!tp || tp.style.display !== "flex") return;
            const sKey = getSiteKey();
            if (tp.style.width) gmSave(`bot_${sKey}_tallyW`, tp.style.width);
            if (tp.style.height) gmSave(`bot_${sKey}_tallyH`, tp.style.height);
            scheduleEnforceBounds();
        }).observe(state.ui.tallyPanel);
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
}

Object.assign(exports, { bindVisualsModal });
