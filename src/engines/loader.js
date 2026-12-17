const { RT } = require("../core/runtime.js");
const { getEngineById } = require("./registry.js");
const { state, settings } = require("../core/state.js");
const { isMobileDevice, isPuzzlePage, getActiveDepth } = require("../core/config.js");
const { saveSetting } = require("../core/storage.js");
const { setEngineStatus, revokeEngineBlobUrls, buildWasmPatchedEngine, buildAsmJsEngine, finalizeEngine, getEffectiveLocalModelId, onEngineWorkerError } = require("./engine-core.js");
const { openCache, readCache, writeCache, deleteCache, isValidBinaryPayload, cancelActiveLocalDownloads, registerLocalDlHandle, xhrText, xhrBinary, getBundledSfJs, updateProgressUI, inspectModelStorage } = require("./cache-download.js");
const { buildMaia3RuntimeBundle, spawnMaia3Worker } = require("./maia3.js");
const { destroyGraderEngine, isLichessLobby } = require("./grader.js");
const analyzeLocal = (...args) => require("../analysis/local-analyze.js").analyzeLocal(...args);
const handleLocalMessage = (...args) => require("../analysis/local-analyze.js").handleLocalMessage(...args);
const getActiveModelTitle = (...args) => require("../analysis/dispatch.js").getActiveModelTitle(...args);
const formatMoveResult = (...args) => require("../analysis/dispatch.js").formatMoveResult(...args);
const formatLiveResult = (...args) => require("../analysis/dispatch.js").formatLiveResult(...args);
const updateLocalSettingsUI = (...args) => require("../ui/theme.js").updateLocalSettingsUI(...args);
const updateUI = (...args) => require("../ui/update-ui.js").updateUI(...args);
const { t } = require("../i18n/index.js");

// --- LOCAL ENGINE LOADER ---
function loadLocalEngine(forceLoad = false) {
    if (state.engineLoadingInProgress && !forceLoad) return;
    if (forceLoad) cancelActiveLocalDownloads();
    const dlGen = (state._localDlGen = (state._localDlGen || 0) + 1);
    const isStale = () => dlGen !== state._localDlGen;
    const failLoad = (msg) => {
        if (isStale()) return;
        state.engineLoadingInProgress = false;
        setEngineStatus("error", msg);
        updateUI();
        updateLocalSettingsUI();
    };
    if (state.localEngine) {
        try { state.localEngine.terminate(); } catch (_) {}
        state.localEngine = null;
    }
    revokeEngineBlobUrls();
    state.engineLoadingInProgress = true;
    state._lobbyStandby = false;
    state._awaitingInitStage = "";
    state._awaitingInitModelId = null;
    state.isThinking = false;
    state.isLocalSearching = false;
    state._pendingFenceToken = 0;
    state._pendingFenceAt = 0;
    state._fenceReadyPending = 0;
    state._pendingLocalDispatch = null;
    if (RT.engineInitTimer) { clearTimeout(RT.engineInitTimer); RT.engineInitTimer = null; }
    const modelId = getEffectiveLocalModelId();
    const m = getEngineById(modelId);
    if (state._wasmBlockedByCsp && m.format === "onnx") {
        failLoad("This site's Content Security Policy blocks WebAssembly/ONNX in Workers. Use Stockfish 19 asm.js (Zero WASM) or Cloud mode.");
        return;
    }
    if (!forceLoad && isLichessLobby() && (m.format === "wasm" || m.format === "onnx")) {
        inspectModelStorage(m, (storage) => {
            if (isStale()) return;
            if (storage.isCached || m.format === "onnx") {
                state.engineLoadingInProgress = false;
                state._lobbyStandby = true;
                setEngineStatus("ready", "");
                updateLocalSettingsUI();
                updateUI();
                return;
            }
            setEngineStatus("loading", "Caching engine for live games...");
            openCache((_, db) => {
                if (isStale()) return;
                const jsKey = m.cacheKey + "_js";
                const wasmKey = m.cacheKey + "_wasm";
                const finishCacheOnly = () => {
                    if (isStale()) return;
                    state.engineLoadingInProgress = false;
                    state._lobbyStandby = true;
                    setEngineStatus("ready", "");
                    updateLocalSettingsUI();
                    updateUI();
                };
                const cacheWasm = () => {
                    if (isStale()) return;
                    if (db) {
                        readCache(db, wasmKey, (__, cw) => {
                            if (isStale()) return;
                            if (cw && isValidBinaryPayload(new Uint8Array(cw), m.wasmUrl)) { finishCacheOnly(); return; }
                            registerLocalDlHandle(xhrBinary(m.wasmUrl, (bytes) => { writeCache(db, wasmKey, bytes); finishCacheOnly(); }, (e) => failLoad(e.message), (pct, txt) => { if (!isStale()) updateProgressUI(15 + Math.round(pct * 0.75), "Downloading WASM Neural Weights", txt); }));
                        });
                    } else { finishCacheOnly(); }
                };
                if (m.id === "sf19_lite" && getBundledSfJs()) { cacheWasm(); }
                else if (db) {
                    readCache(db, jsKey, (__, cj) => {
                        if (isStale()) return;
                        if (cj) { cacheWasm(); return; }
                        registerLocalDlHandle(xhrText(m.jsUrl, (js) => { writeCache(db, jsKey, js); cacheWasm(); }, (e) => failLoad(e.message), (pct, txt) => { if (!isStale()) updateProgressUI(Math.round(pct * 0.15), "Downloading JS Runner", txt); }));
                    });
                } else { finishCacheOnly(); }
            });
        });
        return;
    }
    setEngineStatus("loading", "Inspecting local storage...");
    updateProgressUI(5, "Checking Local Cache", "IndexedDB...");

    openCache((dbErr, db) => {
        if (isStale()) return;
        if (m.format === "onnx") {
            const targetModel = m;
            if (isMobileDevice() && !state._replayGradingActive && (targetModel.id === "maia3_79m" || targetModel.id === "maia3_23m")) {
                destroyGraderEngine();
            }
            buildMaia3RuntimeBundle(db, isStale).then((bundle) => {
                if (isStale() || (getEffectiveLocalModelId() !== targetModel.id && getEffectiveLocalModelId() !== modelId)) {
                    if (isStale() && dlGen === state._localDlGen) state.engineLoadingInProgress = false;
                    return;
                }
                updateProgressUI(88, "Loading Maia-3 Model", "Spawning ONNX Worker...");
                state.engineLoadingInProgress = false;
                const w = spawnMaia3Worker(bundle, targetModel, db);
                state.localEngine = w;
                w.onerror = onEngineWorkerError;
                w.onmessage = handleLocalMessage;
                setEngineStatus("loading", "Loading ONNX model weights...");
                RT.engineInitTimer = setTimeout(() => {
                    RT.engineInitTimer = null;
                    if (!isStale() && state.engineStatus === "loading") {
                        if (state.localEngine === w) {
                            try { w.terminate(); } catch (_) {}
                            state.localEngine = null;
                        }
                        revokeEngineBlobUrls();
                        setEngineStatus("error", "Maia-3 initialization timed out. Click Re-download.");
                        updateUI();
                        updateLocalSettingsUI();
                    }
                }, 180000);
                const rawOrt = w._ortWasmBytes;
                const wasmCopy = rawOrt?.byteLength
                    ? ((rawOrt.byteOffset === 0 && rawOrt.byteLength === rawOrt.buffer.byteLength) ? rawOrt.buffer : rawOrt.buffer.slice(rawOrt.byteOffset, rawOrt.byteOffset + rawOrt.byteLength))
                    : null;
                w._ortWasmBytes = null;
                if (wasmCopy) {
                    w.postMessage({ type: "init", variant: targetModel.maiaVariant || "5m", ortWasm: wasmCopy }, [wasmCopy]);
                } else {
                    w.postMessage({ type: "init", variant: targetModel.maiaVariant || "5m" });
                }
                updateUI();
                updateLocalSettingsUI();
            }).catch((e) => {
                if (isStale()) return;
                failLoad("Maia-3 load failed: " + (e?.message || e));
            });
            return;
        }
        if (m.format === "asmjs") {
            const launch = (jsCode) => {
                if (isStale() || getEffectiveLocalModelId() !== modelId) return;
                try {
                    updateProgressUI(95, "Initializing Worker", "Spawning thread...");
                    state.localEngine = buildAsmJsEngine(jsCode);
                    state.localEngine.onerror = onEngineWorkerError;
                    state.localEngine.onmessage = handleLocalMessage;
                    finalizeEngine(modelId);
                } catch (e) {
                    failLoad(e.message || "Build failed");
                }
            };
            if (db) {
                readCache(db, m.cacheKey, (_, cached) => {
                    if (isStale()) return;
                    if (cached) {
                        updateProgressUI(80, "Found in Local Storage", "Loading cached JS...");
                        launch(cached);
                    } else {
                        updateProgressUI(10, "Connecting to CDN", m.jsUrl);
                        registerLocalDlHandle(xhrText(m.jsUrl,
                            (js) => {
                                if (db) writeCache(db, m.cacheKey, js);
                                if (isStale()) return;
                                updateProgressUI(85, "Saved to Local Cache", "Launching engine...");
                                launch(js);
                            },
                            (e) => failLoad("Download failed: " + e.message),
                            (pct, text) => { if (!isStale()) updateProgressUI(pct, "Downloading Engine JavaScript", text); }
                        ));
                    }
                });
            } else {
                registerLocalDlHandle(xhrText(m.jsUrl, launch,
                    (e) => failLoad(e.message),
                    (pct, text) => { if (!isStale()) updateProgressUI(pct, "Downloading Engine JavaScript", text); }
                ));
            }
        } else {
            const jsKey   = m.cacheKey + "_js";
            const wasmKey = m.cacheKey + "_wasm";

            const launch = (jsCode, wasmBytes) => {
                if (isStale() || getEffectiveLocalModelId() !== modelId) return;
                try {
                    updateProgressUI(95, "Compiling WebAssembly", "Instantiating Worker...");
                    state.localEngine = buildWasmPatchedEngine(jsCode, wasmBytes);
                    state.localEngine.onerror = onEngineWorkerError;
                    state.localEngine.onmessage = handleLocalMessage;
                    finalizeEngine(modelId);
                } catch (e) {
                    failLoad(e.message || "Build failed");
                }
            };

            const getJs = (cb) => {
                if (isStale()) return;
                if (m.id === "sf19_lite") {
                    const bundled = getBundledSfJs();
                    if (bundled) { cb(bundled); return; }
                }
                if (db) {
                    readCache(db, jsKey, (_, cachedJs) => {
                        if (isStale()) return;
                        if (cachedJs) {
                            cb(cachedJs);
                        } else {
                            updateProgressUI(10, "Downloading JS Runner", "Starting transfer...");
                            registerLocalDlHandle(xhrText(m.jsUrl,
                                (js) => { writeCache(db, jsKey, js); if (!isStale()) cb(js); },
                                (e)  => failLoad("JS download failed: " + e.message),
                                (pct, text) => { if (!isStale()) updateProgressUI(Math.round(pct * 0.15), "Downloading JS Runner", text); }
                            ));
                        }
                    });
                } else {
                    registerLocalDlHandle(xhrText(m.jsUrl, cb,
                        (e) => failLoad("JS download failed: " + e.message),
                        (pct, text) => { if (!isStale()) updateProgressUI(Math.round(pct * 0.15), "Downloading JS Runner", text); }
                    ));
                }
            };

            const skipIdbForServer = Boolean(settings.localServerUrl && settings.localServerDirect);
            const getWasm = (jsCode, cb) => {
                if (isStale()) return;
                if (db) {
                    readCache(db, wasmKey, (_, cachedWasm) => {
                        if (isStale()) return;
                        if (cachedWasm && isValidBinaryPayload(new Uint8Array(cachedWasm), m.wasmUrl)) {
                            updateProgressUI(85, "Found in Local Storage", "Loading cached WASM...");
                            cb(jsCode, cachedWasm);
                        } else {
                            if (cachedWasm) deleteCache(db, wasmKey);
                            updateProgressUI(15, "Downloading WASM Neural Weights", "Connecting...");
                            registerLocalDlHandle(xhrBinary(m.wasmUrl,
                                (bytes) => {
                                    if (!skipIdbForServer) writeCache(db, wasmKey, bytes);
                                    if (isStale()) return;
                                    updateProgressUI(90, skipIdbForServer ? "Loaded from Shared Folder" : "Saved WASM to IndexedDB", "Done");
                                    cb(jsCode, bytes);
                                },
                                (e) => failLoad("WASM failed: " + e.message),
                                (pct, text) => {
                                    if (isStale()) return;
                                    const overallPct = 15 + Math.round(pct * 0.75);
                                    updateProgressUI(overallPct, "Downloading WASM Neural Weights", text);
                                },
                                [m.cacheKey + ".wasm"]
                            ));
                        }
                    });
                } else {
                    registerLocalDlHandle(xhrBinary(m.wasmUrl,
                        (bytes) => cb(jsCode, bytes),
                        (e)     => failLoad(e.message),
                        (pct, text) => { if (!isStale()) updateProgressUI(pct, "Downloading WASM Neural Weights", text); },
                        [m.cacheKey + ".wasm"]
                    ));
                }
            };

            getJs((jsCode) => {
                if (!jsCode || isStale()) return;
                getWasm(jsCode, launch);
            });
        }
    });
}

function resetLocalLoaderRuntime() {
    state._localDlGen = (state._localDlGen || 0) + 1;
    cancelActiveLocalDownloads();
    if (RT.engineInitTimer) { clearTimeout(RT.engineInitTimer); RT.engineInitTimer = null; }
    if (state._searchCapTimer) { clearTimeout(state._searchCapTimer); state._searchCapTimer = null; state._searchCapDeadline = 0; }
    if (state.localEngine) {
        try { state.localEngine.terminate(); } catch (e) {}
        state.localEngine = null;
    }
    revokeEngineBlobUrls();
    state.engineLoadingInProgress = false;
    state.isThinking = false;
    state.isLocalSearching = false;
    state._pendingFenceToken = 0;
    state._pendingFenceAt = 0;
    state._fenceReadyPending = 0;
    state._pendingLocalDispatch = null;
    state._awaitingInitStage = "";
    state._awaitingInitModelId = null;
    state._wasmBlockedByCsp = false;
    state._cspSwitchAttempted = false;
    state._workerCrashTimes = [];
    state._lobbyStandby = false;
}

function reinstallEngine() {
    resetLocalLoaderRuntime();
    const m = getEngineById(settings.localModelId);
    setEngineStatus("loading", "Clearing cache...");
    openCache((dbErr, db) => {
        if (!db) { loadLocalEngine(true); return; }
        deleteCache(db, m.cacheKey + "_js", () =>
            deleteCache(db, m.cacheKey + "_wasm", () =>
                deleteCache(db, m.cacheKey + "_onnx", () =>
                    deleteCache(db, "maia3_js_bundle_v020_ort1220_r5", () =>
                        deleteCache(db, m.cacheKey, () => loadLocalEngine(true))
                    )
                )
            )
        );
    });
}

function uninstallEngine() {
    resetLocalLoaderRuntime();
    const m = getEngineById(settings.localModelId);
    openCache((dbErr, db) => {
        if (!db) { setEngineStatus("not_installed", ""); updateUI(); return; }
        deleteCache(db, m.cacheKey + "_js", () =>
            deleteCache(db, m.cacheKey + "_wasm", () =>
                deleteCache(db, m.cacheKey + "_onnx", () =>
                    deleteCache(db, "maia3_js_bundle_v020_ort1220_r5", () =>
                        deleteCache(db, m.cacheKey, () =>
                            deleteCache(db, "sf18_05_wasm", () =>
                                deleteCache(db, "sf18_05_js", () =>
                                    deleteCache(db, "sf18_05", () => {
                                        setEngineStatus("not_installed", "");
                                        updateLocalSettingsUI();
                                        updateUI();
                                    })
                                )
                            )
                        )
                    )
                )
            )
        );
    });
    state.lastMoveResult = "Local engine uninstalled and storage cleared.";
    updateUI();
}

function triggerFallback() {
    state.isThinking = false;
    if (state.currentCloudRequest) {
        try { state.currentCloudRequest.abort(); } catch (_) {}
        state.currentCloudRequest = null;
    }
    if (isPuzzlePage()) {
        const fen = state.lastSentFEN || state.lastSanitizedBoardFEN;
        if (fen && state.localEngine && state.engineStatus === "ready" && getEngineById(settings.localModelId || "sf19_lite").format !== "onnx") {
            analyzeLocal(fen, getActiveDepth());
        } else {
            state.pendingManualMove = false;
            state.lastMoveResult = formatMoveResult("Puzzle Engine", "API Error", "--");
            state.lastLiveResult = formatLiveResult("!", { text: "Puzzle API Failed", color: "#f85149" }, "", "Click Analyze or wait for next puzzle");
            updateUI();
        }
        return;
    }
    if (settings.engineMode === 'local') return;
    const allowSwitch = Boolean(settings.autoFallback) &&
        settings.autoFallback !== "false" &&
        (!state.ui?.chkAutoFallback || state.ui.chkAutoFallback.checked);
    if (!allowSwitch) {
        state.pendingManualMove = false;
        state.lastMoveResult = formatMoveResult(getActiveModelTitle(), "API Error", "--");
        state.lastLiveResult = formatLiveResult("!", { text: t("allCloudFailed"), color: "#f85149" }, "", t("clickAnalyzeRetry"));
        const errFen = state.lastSanitizedBoardFEN;
        setTimeout(() => {
            if (!state.isThinking && !state.currentBestMove && errFen && state.lastSanitizedBoardFEN === errFen) {
                state.lastSanitizedBoardFEN = "";
            }
        }, 3000);
        updateUI();
        return;
    }
    settings.engineMode = 'local';
    saveSetting('engineMode', 'local');
    if (state.ui.segLocal) state.ui.segLocal.click();
    state.lastMoveResult = t("allCloudFallbackMsg");
    loadLocalEngine();
    if (state.lastSanitizedBoardFEN) analyzeLocal(state.lastSanitizedBoardFEN, settings.depth);
    updateUI();
}

Object.assign(exports, {
    loadLocalEngine,
    reinstallEngine,
    uninstallEngine,
    triggerFallback
});
