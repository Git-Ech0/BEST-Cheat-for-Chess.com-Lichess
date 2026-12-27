const { getEngineById } = require("../engines/registry.js");
const { state, settings } = require("../core/state.js");
const { isSilentOn, isEvalBarOn, isPvArrowsOn } = require("../core/config.js");
const { saveSetting } = require("../core/storage.js");
const { isOverlayHidden } = require("../features/cosmetics-streamer.js");
const { OpeningBook } = require("../chess/openings-book.js");
const { isMaiaLocalActive, GradeVisual } = require("../visuals/grade-promo-visuals.js");
const { PV, MultiBest } = require("../visuals/pv-multibest.js");
const { EvalBar } = require("../visuals/eval-bar.js");
const { sendEngineInitCommands } = require("../engines/engine-core.js");
const { destroyGraderEngine, initGraderEngine, enqueueGraderFen } = require("../engines/grader.js");
const { triggerAutoMove } = require("../analysis/dispatch.js");
const { cancelOppTurnPrecompute } = require("../automation/precompute.js");
const { toggleAutoQueue } = require("../automation/auto-queue.js");
const { updateLocalSettingsUI } = require("./theme.js");
const { updateUI } = require("./update-ui.js");
const { checkPerfPresetDeviation } = require("./bind-local-modal");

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
