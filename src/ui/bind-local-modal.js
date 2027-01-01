const { getEngineById } = require("../engines/registry.js");
const { state, settings } = require("../core/state.js");
const { saveSetting, saveModelSetting, loadModelSettings } = require("../core/storage.js");
const { ChessMini } = require("../chess/chess-mini.js");
const { SimCursor } = require("../visuals/sim-cursor.js");
const { GradeVisual } = require("../visuals/grade-promo-visuals.js");
const { DefenseVisual } = require("../visuals/tactical-overlays.js");
const { PV, MultiBest } = require("../visuals/pv-multibest.js");
const { setEngineStatus } = require("../engines/engine-core.js");
const { openCache, readCache, writeCache, invalidateStorageCache, cancelActiveLocalDownloads } = require("../engines/cache-download.js");
const { destroyGraderEngine, isLichessLobby } = require("../engines/grader.js");
const { loadLocalEngine, cancelLocalDownload, reinstallEngine, uninstallEngine } = require("../engines/loader.js");
const { cancelHoverMove } = require("../automation/hover-premove.js");
const { cancelOppTurnPrecompute } = require("../automation/precompute.js");
const { openModalOv, closeModalOv, syncLocalSettingsInputs, updateLocalSettingsUI } = require("./theme.js");
const { syncAllUI, updateUI } = require("./update-ui.js");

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
