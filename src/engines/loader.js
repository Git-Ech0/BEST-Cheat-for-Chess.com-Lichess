const { RT } = require("../core/runtime.js");
const { getEngineById } = require("./registry.js");
const { state, settings } = require("../core/state.js");
const { sfDbg, isIosDevice, isMobileDevice, isPuzzlePage, isSupportedScriptPage, getActiveDepth, getActiveGame, isFogOfWarContext, isFairyVariantContext, isBughouseContext, isWasmSupported, isWasmSimdSupported, isWasmThreadsSupported } = require("../core/config.js");
const { saveSetting, loadModelSettings } = require("../core/storage.js");
const { setEngineStatus, revokeEngineBlobUrls, buildWasmPatchedEngine, buildFairyEngine, buildStockfishWebEngine, buildStockfishWebSingleEngine, buildAsmJsEngine, finalizeEngine, getEffectiveLocalModelId, onEngineWorkerError } = require("./engine-core.js");
const { openCache, readCache, writeCache, deleteCache, deletePartialChunks, recordCacheMeta, invalidateStorageCache, isValidBinaryPayload, cancelActiveLocalDownloads, registerLocalDlHandle, xhrText, xhrBinary, getBundledSfJs, updateProgressUI, inspectModelStorage } = require("./cache-download.js");
const { buildMaia3RuntimeBundle, spawnMaia3Worker } = require("./maia3.js");
const { spawnHivemindWorker } = require("./hivemind.js");
const { OBSCURO_RUNTIME_KEY, buildObscuroRuntimeBundle, spawnObscuroWorker } = require("./obscuro-fow.js");
const { destroyGraderEngine, isLichessLobby, precacheGraderAssets } = require("./grader.js");
const { isMaiaLocalActive } = require("../visuals/grade-promo-visuals.js");
const analyzeLocal = (...args) => require("../analysis/local-analyze.js").analyzeLocal(...args);
const handleLocalMessage = (...args) => require("../analysis/local-analyze.js").handleLocalMessage(...args);
const getActiveModelTitle = (...args) => require("../analysis/dispatch.js").getActiveModelTitle(...args);
const formatMoveResult = (...args) => require("../analysis/dispatch.js").formatMoveResult(...args);
const formatLiveResult = (...args) => require("../analysis/dispatch.js").formatLiveResult(...args);
const updateLocalSettingsUI = (...args) => require("../ui/theme.js").updateLocalSettingsUI(...args);
const updateUI = (...args) => require("../ui/update-ui.js").updateUI(...args);
const { t } = require("../i18n/index.js");

// --- LOCAL ENGINE LOADER ---
function resolveContextModelId(rawId = null) {
    if (isFairyVariantContext(getActiveGame())) {
        if (isFogOfWarContext(getActiveGame())) return "obscuro_fow";
        const isBugCtx = isBughouseContext(getActiveGame());
        const prefVarId = rawId || settings.varModelId || "fairy_st";
        const vm = getEngineById(prefVarId);
        if (!vm.isFairy || vm.fogOnly || (vm.bughouseOnly && !isBugCtx) || (vm.requiresIsolation && !(isWasmThreadsSupported() && isWasmSimdSupported()))) {
            return (isWasmThreadsSupported() && isWasmSimdSupported()) ? "fairy_mt" : "fairy_st";
        }
        return vm.id;
    }
    const baseId = rawId || getEffectiveLocalModelId();
    const m = getEngineById(baseId);
    if (m.isFairy) return state._wasmBlockedByCsp ? "sf19_asm" : "sf19_lite";
    return baseId;
}

function loadLocalEngine(forceLoad = false) {
    const requestedModelId = resolveContextModelId();
    if (!forceLoad && state.localEngine && !state._lobbyStandby && state.engineStatus === "ready" && state._loadedModelId === requestedModelId) {
        sfDbg("LOCAL_LOAD_REUSE_READY", { modelId: requestedModelId });
        return;
    }
    if (state.engineLoadingInProgress && !forceLoad) return;
    // Prevent iOS Safari/WebKit Jetsam OOM auto-refresh loops from spawning local WASM/ONNX workers automatically on page load.
    if (!forceLoad && isIosDevice()) {
        state.engineLoadingInProgress = false;
        if (!state._iosLocalPaused) {
            state._iosLocalPaused = true;
            const iosModel = getEngineById(requestedModelId);
            setEngineStatus("not_installed", "");
            if (settings.engineMode === "local") {
                state.lastMoveResult = formatMoveResult(getActiveModelTitle(), "iOS Safe", "Cloud / Tap");
                state.lastLiveResult = formatLiveResult("0.0", { text: "Paused on iOS", color: "#d29922" }, "", "Tap Install / Launch in Local Engines or use Cloud mode.");
            }
            updateUI();
            inspectModelStorage(iosModel, (storage) => {
                if (state._iosLocalPaused && storage?.isCached && settings.engineMode === "local" && state.engineStatus === "not_installed") {
                    state.lastMoveResult = formatMoveResult(getActiveModelTitle(), "Cached", "Tap Launch");
                    state.lastLiveResult = formatLiveResult("0.0", { text: "Saved (Tap to Launch)", color: "#58a6ff" }, "", "Cached locally on iOS — open Local Engines to launch.");
                    updateLocalSettingsUI();
                    updateUI();
                }
            });
        }
        return;
    }
    if (forceLoad) {
        state._iosLocalPaused = false;
        state._cacheSaveWarning = "";
        state._rtCacheSaveWarning = "";
        cancelActiveLocalDownloads();
    }
    const dlGen = (state._localDlGen = (state._localDlGen || 0) + 1);
    const isStale = () => dlGen !== state._localDlGen;
    sfDbg("LOCAL_LOAD_START", { modelId: requestedModelId, forceLoad, isPuzzle: isPuzzlePage(), mode: settings.engineMode });
    const failLoad = (msg) => {
        if (isStale()) return;
        state.engineLoadingInProgress = false;
        state._loadedModelId = "";
        setEngineStatus("error", msg);
        if (settings.engineMode === "local") {
            state.lastMoveResult = formatMoveResult(getActiveModelTitle(), "Error", "--");
            state.lastLiveResult = formatLiveResult("!", { text: "Engine Install Failed", color: "#f85149" }, "", msg || "Click Install / Re-download to retry");
        }
        updateUI();
    };
    if (state.localEngine) {
        try { state.localEngine.terminate(); } catch (_) {}
        state.localEngine = null;
    }
    state._loadedModelId = "";
    revokeEngineBlobUrls();
    state.engineLoadingInProgress = true;
    state._lobbyStandby = false;
    state._loadingPhase = "Checking local storage...";
    state._loadingDetail = "";
    state._loadingPct = 0;
    state._awaitingInitStage = "";
    state._awaitingInitModelId = null;
    state.isThinking = false;
    state.isLocalSearching = false;
    state._pendingFenceToken = 0;
    state._pendingFenceAt = 0;
    state._fenceReadyPending = 0;
    state._pendingLocalDispatch = null;
    if (RT.engineInitTimer) { clearTimeout(RT.engineInitTimer); RT.engineInitTimer = null; }
    let modelId = requestedModelId;
    let m = getEngineById(modelId);
    if (state._wasmBlockedByCsp && (m.format === "onnx" || m.format === "sfweb" || m.format === "sfweb_st")) {
        failLoad("This site's Content Security Policy blocks WebAssembly in Workers.");
        return;
    }
    if (m.format === "sfweb" && (!isWasmThreadsSupported() || !isWasmSimdSupported())) {
        failLoad("Stockfish 20 Dev (Isolated) requires a cross-origin isolated page (Lichess) with WebAssembly Threads + SIMD.");
        return;
    }
    if (m.format === "sfweb_st" && !isWasmSimdSupported()) {
        failLoad("Stockfish 20 Dev ST requires WebAssembly SIMD support in this browser.");
        return;
    }
    if (state._wasmBlockedByCsp && m.isFairy && !m.asmFallbackUrl && m.format !== "obscuro") {
        failLoad("This site's Content Security Policy blocks WebAssembly in Workers. Standard Stockfish asm.js cannot play Fairy variants.");
        return;
    }
    if (m.isFairy && m.format !== "obscuro") {
        if (m.requiresIsolation && !isWasmThreadsSupported()) {
            modelId = "fairy_st";
            m = getEngineById(modelId);
        }
        if (!isWasmSupported() && !m.asmFallbackUrl) {
            failLoad("WebAssembly is unavailable in this browser (required for Fairy-Stockfish).");
            return;
        }
        if (m.requiresSimd && !isWasmSimdSupported()) {
            modelId = "fairy_st";
            m = getEngineById(modelId);
        }
    }
    if (!forceLoad && isLichessLobby()) {
        inspectModelStorage(m, (storage) => {
            if (isStale()) return;
            const finishCacheOnly = () => {
                if (isStale()) return;
                if (!isLichessLobby() && isSupportedScriptPage()) {
                    loadLocalEngine(true);
                    return;
                }
                state.engineLoadingInProgress = false;
                state._lobbyStandby = true;
                setEngineStatus("ready", "");
                state.lastMoveResult = formatMoveResult(getActiveModelTitle(), "Cached", "Standby");
                state.lastLiveResult = formatLiveResult("0.0", { text: "Cached (Ready for game)", color: "#3fb950" }, "", "Pre-loaded on Lichess Home");
                updateLocalSettingsUI();
                updateUI();
                if (settings.moveGrading || settings.autoSkill || (settings.showMultiBest && isMaiaLocalActive())) {
                    precacheGraderAssets();
                }
            };
            if (storage.isCached) {
                finishCacheOnly();
                return;
            }
            setEngineStatus("loading", `Caching ${m.id} for live games...`);
            updateProgressUI(5, `Pre-caching ${getActiveModelTitle()}`, "Connecting...");
            openCache((_, db) => {
                if (isStale()) return;
                if (m.format === "onnx") {
                    const onnxLbl = m.isHivemind ? "Hivemind" : "Maia-3";
                    const onnxAliases = [
                        ...(Array.isArray(m.fileAliasesOnnx) ? m.fileAliasesOnnx : []),
                        `${m.cacheKey}.onnx`,
                        ...(m.isHivemind ? [] : ["maia3.onnx"])
                    ];
                    buildMaia3RuntimeBundle(db, isStale, {
                        progCb: (pct, phase, detail) => {
                            if (!isStale()) updateProgressUI(Math.min(35, pct), phase, detail);
                        }
                    }).then((bundle) => {
                        if (isStale()) return;
                        if (!db) { finishCacheOnly(); return; }
                        const onnxKey = m.cacheKey + "_onnx";
                        readCache(db, onnxKey, (__, cachedOnnx) => {
                            if (isStale()) return;
                            const cBytes = cachedOnnx ? (cachedOnnx instanceof Uint8Array ? cachedOnnx : new Uint8Array(cachedOnnx)) : null;
                            if (cBytes && isValidBinaryPayload(cBytes, m.onnxUrl || ".onnx")) {
                                finishCacheOnly();
                                return;
                            }
                            if (cachedOnnx) deleteCache(db, onnxKey);
                            const onnxUrl = m.onnxUrl || `https://huggingface.co/cemoss17/maia3-onnx/resolve/main/maia3_${m.maiaVariant || "5m"}.onnx`;
                            updateProgressUI(36, `Caching ${getActiveModelTitle()}`, "Downloading neural weights...");
                            registerLocalDlHandle(xhrBinary(
                                onnxUrl,
                                (bytes) => {
                                    writeCache(db, onnxKey, bytes, (res) => {
                                        if (!res?.ok) {
                                            failLoad(res?.quota ? `Storage quota full — could not save ${onnxLbl}.` : (`${onnxLbl} cache save failed: ${res?.errorName || res?.error || "IDB error"}`));
                                            return;
                                        }
                                        state._cacheSaveWarning = "";
                                        finishCacheOnly();
                                    });
                                },
                                (e) => failLoad(e?.message || `${onnxLbl} download failed`),
                                (pct, txt) => {
                                    if (!isStale()) updateProgressUI(36 + Math.round(pct * 0.62), `Caching ${getActiveModelTitle()}`, txt);
                                },
                                onnxAliases,
                                { db, cacheKey: m.cacheKey + "_onnx_dl", approxBytes: m.approxBytes || 0 }
                            ));
                        });
                    }).catch((e) => {
                        if (!isStale()) failLoad(`${onnxLbl} cache failed: ` + (e?.message || e));
                    });
                    return;
                }
                if (m.format === "sfweb" || m.format === "sfweb_st") {
                    if (!db) { finishCacheOnly(); return; }
                    const isSt = m.format === "sfweb_st";
                    const sfTag = isSt ? "SF20 Dev ST" : "sf_dev";
                    const jsKey = m.cacheKey + "_js";
                    const wasmKey = m.cacheKey + "_wasm";
                    const nnueKey = m.nnueCacheKey || (m.cacheKey + "_nnue");
                    const nnueNameKey = m.cacheKey + "_nnue_name";
                    const cacheNnue = (nnueUrl, nnueFile, nnueApprox) => {
                        readCache(db, nnueKey, (__, cn) => {
                            if (isStale()) return;
                            const cnBytes = cn ? (cn instanceof Uint8Array ? cn : new Uint8Array(cn)) : null;
                            if (cnBytes && isValidBinaryPayload(cnBytes, nnueUrl || ".nnue")) { finishCacheOnly(); return; }
                            if (cn) deleteCache(db, nnueKey);
                            updateProgressUI(22, "Caching Stockfish 20 Dev NNUE", "Connecting...");
                            registerLocalDlHandle(xhrBinary(
                                nnueUrl,
                                (bytes) => {
                                    writeCache(db, nnueKey, bytes, (res) => {
                                        if (!res?.ok) { failLoad(res?.quota ? "Storage quota full — could not save SF20 Dev NNUE." : "SF20 Dev NNUE save failed."); return; }
                                        if (isSt && nnueFile) writeCache(db, nnueNameKey, nnueFile);
                                        finishCacheOnly();
                                    });
                                },
                                (e) => failLoad(e?.message || "NNUE download failed"),
                                (pct, txt) => { if (!isStale()) updateProgressUI(22 + Math.round(pct * 0.76), "Caching Stockfish 20 Dev NNUE", txt); },
                                [nnueFile, ...(m.fileAliasesNnue || [])].filter(Boolean),
                                { db, cacheKey: m.cacheKey + "_nnue_dl", approxBytes: nnueApprox || m.nnueApproxBytes || m.approxBytes || 0 }
                            ));
                        });
                    };
                    const resolveAndCacheNnue = () => {
                        const fallbackFile = m.nnueDefaultName || "nn-bddd9d57eb87.nnue";
                        if (!isSt || !m.manifestUrl) {
                            cacheNnue(m.nnueUrl, fallbackFile, m.nnueApproxBytes);
                            return;
                        }
                        registerLocalDlHandle(xhrText(
                            m.manifestUrl,
                            (txt) => {
                                if (isStale()) return;
                                try {
                                    const man = JSON.parse(txt);
                                    const mFile = /^nn-[0-9a-f]+\.nnue$/i.test(man?.nnueFile || "") ? man.nnueFile : fallbackFile;
                                    const mUrl = (typeof man?.nnueUrl === "string" && /^https:\/\/tests\.stockfishchess\.org\/api\/nn\/nn-[0-9a-f]+\.nnue$/i.test(man.nnueUrl))
                                        ? man.nnueUrl
                                        : `https://tests.stockfishchess.org/api/nn/${mFile}`;
                                    cacheNnue(mUrl, mFile, Number(man?.nnueBytes) || m.nnueApproxBytes);
                                } catch (_) {
                                    cacheNnue(m.nnueUrl, fallbackFile, m.nnueApproxBytes);
                                }
                            },
                            () => { if (!isStale()) cacheNnue(m.nnueUrl, fallbackFile, m.nnueApproxBytes); },
                            null,
                            ["sf20-dev-manifest.json"]
                        ));
                    };
                    const cacheSfWasm = () => {
                        readCache(db, wasmKey, (__, cw) => {
                            if (isStale()) return;
                            const cwBytes = cw ? (cw instanceof Uint8Array ? cw : new Uint8Array(cw)) : null;
                            if (cwBytes && isValidBinaryPayload(cwBytes, m.wasmUrl || ".wasm")) { resolveAndCacheNnue(); return; }
                            if (cw) deleteCache(db, wasmKey);
                            updateProgressUI(10, `Caching ${sfTag} WASM`, "Connecting...");
                            registerLocalDlHandle(xhrBinary(
                                m.wasmUrl,
                                (bytes) => { writeCache(db, wasmKey, bytes, () => { if (!isStale()) resolveAndCacheNnue(); }); },
                                (e) => failLoad(e?.message || "WASM download failed"),
                                (pct, txt) => { if (!isStale()) updateProgressUI(10 + Math.round(pct * 0.12), `Caching ${sfTag} WASM`, txt); },
                                m.fileAliasesWasm || [isSt ? "sf20-dev-single.wasm" : "sf_dev.wasm"]
                            ));
                        });
                    };
                    readCache(db, jsKey, (__, cj) => {
                        if (isStale()) return;
                        if (cj) { cacheSfWasm(); return; }
                        updateProgressUI(5, `Caching ${sfTag} JS`, "Connecting...");
                        registerLocalDlHandle(xhrText(m.jsUrl, (js) => { writeCache(db, jsKey, js); cacheSfWasm(); }, (e) => failLoad(e?.message || "JS download failed"), null, m.fileAliasesJs || [isSt ? "sf20-dev-single.js" : "sf_dev.js"]));
                    });
                    return;
                }
                if (m.format === "asmjs") {
                    if (!db) { finishCacheOnly(); return; }
                    readCache(db, m.cacheKey, (__, cachedAsm) => {
                        if (isStale()) return;
                        if (cachedAsm) { finishCacheOnly(); return; }
                        updateProgressUI(10, "Caching Engine JavaScript", "Connecting...");
                        registerLocalDlHandle(xhrText(
                            m.jsUrl,
                            (js) => { writeCache(db, m.cacheKey, js); finishCacheOnly(); },
                            (e) => failLoad(e.message),
                            (pct, txt) => { if (!isStale()) updateProgressUI(10 + Math.round(pct * 0.88), "Caching Engine JavaScript", txt); },
                            [m.cacheKey + ".js"],
                            { approxBytes: m.approxBytes || 0 }
                        ));
                    });
                    return;
                }
                const jsKey = m.cacheKey + "_js";
                const wasmKey = m.cacheKey + "_wasm";
                const cacheWasm = () => {
                    if (isStale()) return;
                    if (db) {
                        readCache(db, wasmKey, (__, cw) => {
                            if (isStale()) return;
                            const cwBytes = cw ? (cw instanceof Uint8Array ? cw : new Uint8Array(cw)) : null;
                            if (cwBytes && isValidBinaryPayload(cwBytes, m.wasmUrl)) {
                                recordCacheMeta(db, wasmKey, cwBytes);
                                finishCacheOnly();
                                return;
                            }
                            if (cw) deleteCache(db, wasmKey);
                            updateProgressUI(15, "Caching WASM Neural Weights", "Connecting...");
                            registerLocalDlHandle(xhrBinary(
                                m.wasmUrl,
                                (bytes) => { writeCache(db, wasmKey, bytes); finishCacheOnly(); },
                                (e) => failLoad(e.message),
                                (pct, txt) => { if (!isStale()) updateProgressUI(15 + Math.round(pct * 0.83), "Caching WASM Neural Weights", txt); },
                                [m.cacheKey + ".wasm"],
                                { db, cacheKey: m.cacheKey + "_wasm_dl", approxBytes: m.approxBytes || 0 }
                            ));
                        });
                    } else { finishCacheOnly(); }
                };
                if (m.id === "sf19_lite" && getBundledSfJs()) { cacheWasm(); }
                else if (db) {
                    readCache(db, jsKey, (__, cj) => {
                        if (isStale()) return;
                        if (cj) { cacheWasm(); return; }
                        updateProgressUI(8, "Caching JS Runner", "Connecting...");
                        registerLocalDlHandle(xhrText(m.jsUrl, (js) => { writeCache(db, jsKey, js); cacheWasm(); }, (e) => failLoad(e.message), (pct, txt) => { if (!isStale()) updateProgressUI(Math.round(pct * 0.15), "Caching JS Runner", txt); }, [m.cacheKey + ".js"]));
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
        if (m.format === "obscuro") {
            const targetModel = m;
            buildObscuroRuntimeBundle(db, isStale, {
                progCb: (pct, phase, detail) => {
                    if (!isStale()) updateProgressUI(Math.min(82, pct), phase, detail);
                }
            }).then((bundle) => {
                if (isStale()) return;
                if (resolveContextModelId() !== targetModel.id) {
                    state.engineLoadingInProgress = false;
                    setEngineStatus("not_installed", "");
                    return;
                }
                updateProgressUI(88, "Loading Obscuro Fog Engine", "Spawning Web Worker...");
                sfDbg("LOCAL_WORKER_SPAWN", { modelId: targetModel.id, format: "obscuro" });
                const w = spawnObscuroWorker(bundle, targetModel, db);
                state.localEngine = w;
                state._loadedModelId = targetModel.id;
                state._fowReqId = null;
                state._fowSentKey = "";
                w.onerror = onEngineWorkerError;
                w.onmessage = handleLocalMessage;
                loadModelSettings(targetModel.id);
                if (RT.engineInitTimer) clearTimeout(RT.engineInitTimer);
                RT.engineInitTimer = setTimeout(() => {
                    RT.engineInitTimer = null;
                    if (isStale() || state.engineStatus !== "loading") return;
                    if (state.localEngine === w) {
                        try { w.terminate(); } catch (_) {}
                        state.localEngine = null;
                    }
                    state._loadedModelId = "";
                    state.engineLoadingInProgress = false;
                    revokeEngineBlobUrls();
                    setEngineStatus("error", "Obscuro Fog Engine init timed out (60s). Click Re-download.");
                    updateUI();
                    updateLocalSettingsUI();
                }, 60000);
                w.postMessage({ type: "fow_init" });
                updateUI();
                updateLocalSettingsUI();
            }).catch((e) => {
                if (!isStale()) failLoad("Obscuro FoW load failed: " + (e?.message || e));
            });
            return;
        }
        if (m.format === "onnx") {
            const targetModel = m;
            if (isMobileDevice() && !state._replayGradingActive && (targetModel.id === "maia3_79m" || targetModel.id === "maia3_23m")) {
                destroyGraderEngine();
            }
            buildMaia3RuntimeBundle(db, isStale, {
                deferSave: true,
                progCb: (pct, phase, detail) => {
                    if (!isStale()) updateProgressUI(Math.min(35, pct), phase, detail);
                }
            }).then((bundle) => {
                if (isStale()) return;
                const curCtxId = resolveContextModelId();
                if (curCtxId !== targetModel.id && curCtxId !== modelId) {
                    state.engineLoadingInProgress = false;
                    setEngineStatus("not_installed", "");
                    return;
                }
                const onnxLabel = targetModel.isHivemind ? "Hivemind" : "Maia-3";
                updateProgressUI(35, `Loading ${onnxLabel} Model`, "Spawning ONNX Worker...");
                state._maiaRuntimeReady = true;
                sfDbg("LOCAL_WORKER_SPAWN", { modelId: targetModel.id, format: "onnx", hivemind: Boolean(targetModel.isHivemind) });
                const w = targetModel.isHivemind
                    ? spawnHivemindWorker(bundle, targetModel, db)
                    : spawnMaia3Worker(bundle, targetModel, db);
                if (targetModel.isHivemind) {
                    state._loadedVariantKey = "";
                    state._availableUciVariants = null;
                    state._hmReqId = null;
                    state._bugEngineIsCrazyhouseFallback = false;
                }
                state.localEngine = w;
                state._loadedModelId = targetModel.id;
                w.onerror = onEngineWorkerError;
                w.onmessage = handleLocalMessage;
                state._maiaInitStage = "spawning";
                state._lastDlProgressAt = performance.now();
                const armMaiaWatchdog = () => {
                    if (RT.engineInitTimer) clearTimeout(RT.engineInitTimer);
                    const stage = state._maiaInitStage || "spawning";
                    const limitMs = (stage === "saving" || stage === "compiling") ? 180000 : 60000;
                    const checkMs = Math.max(5000, Math.min(15000, limitMs));
                    RT.engineInitTimer = setTimeout(() => {
                        RT.engineInitTimer = null;
                        if (isStale() || state.engineStatus !== "loading") return;
                        const curStage = state._maiaInitStage || "spawning";
                        const curLimitMs = (curStage === "saving" || curStage === "compiling") ? 180000 : 60000;
                        const idleMs = performance.now() - (state._lastDlProgressAt || 0);
                        if (idleMs < curLimitMs) {
                            armMaiaWatchdog();
                            return;
                        }
                        const lastDetail = state._loadingDetail || curStage;
                        cancelActiveLocalDownloads();
                        state._maiaInitStage = "";
                        if (state.localEngine === w) {
                            try { w.terminate(); } catch (_) {}
                            state.localEngine = null;
                        }
                        state._loadedModelId = "";
                        state.engineLoadingInProgress = false;
                        revokeEngineBlobUrls();
                        const hint = targetModel.id === "maia3_79m" ? " Try Maia-3 5M/23M or click Re-download." : " Click Re-download.";
                        setEngineStatus("error", `${onnxLabel} stalled at "${curStage}" (${lastDetail}, ${Math.round(idleMs / 1000)}s no progress).${hint}`);
                        updateUI();
                        updateLocalSettingsUI();
                    }, checkMs);
                };
                armMaiaWatchdog();
                const rawOrt = w._ortWasmBytes;
                // Always clone before transferring so an in-flight IDB structured clone of bundle.ortWasm can never detach.
                const wasmCopy = rawOrt?.byteLength ? rawOrt.slice().buffer : null;
                w._ortWasmBytes = null;
                const initPayload = targetModel.isHivemind
                    ? { type: "hm_init", onnxUrl: targetModel.onnxUrl }
                    : { type: "init", variant: targetModel.maiaVariant || "5m", isIos: isIosDevice() };
                if (wasmCopy) {
                    initPayload.ortWasm = wasmCopy;
                    try {
                        w.postMessage(initPayload, [wasmCopy]);
                    } catch (_) {
                        w.postMessage(initPayload);
                    }
                } else {
                    w.postMessage(initPayload);
                }
                updateUI();
                updateLocalSettingsUI();
            }).catch((e) => {
                if (isStale()) return;
                failLoad((targetModel.isHivemind ? "Hivemind" : "Maia-3") + " load failed: " + (e?.message || e));
            });
            return;
        }
        if (m.format === "sfweb" || m.format === "sfweb_st") {
            const isSt = m.format === "sfweb_st";
            const sfTag = isSt ? "SF20 Dev ST" : "sf_dev";
            const jsKey = m.cacheKey + "_js";
            const wasmKey = m.cacheKey + "_wasm";
            const nnueKey = m.nnueCacheKey || (m.cacheKey + "_nnue");
            const nnueNameKey = m.cacheKey + "_nnue_name";
            const skipIdbForServer = Boolean(settings.localServerUrl && settings.localServerDirect);
            const launchSfWeb = (jsCode, wasmBytes, nnueBytes, nnueName = "") => {
                if (isStale()) return;
                if (resolveContextModelId() !== modelId) {
                    state.engineLoadingInProgress = false;
                    setEngineStatus("not_installed", "");
                    return;
                }
                try {
                    updateProgressUI(95, isSt ? "Initializing Stockfish 20 Dev ST" : "Initializing Stockfish 20 Dev", isSt ? "Spawning Web Worker..." : "Spawning module Worker...");
                    state.localEngine = isSt
                        ? buildStockfishWebSingleEngine(jsCode, wasmBytes, nnueBytes, nnueName || m.nnueDefaultName || "nn-bddd9d57eb87.nnue")
                        : buildStockfishWebEngine(jsCode, wasmBytes, nnueBytes);
                    state.localEngine.onerror = onEngineWorkerError;
                    state.localEngine.onmessage = handleLocalMessage;
                    loadModelSettings(modelId);
                    finalizeEngine(modelId);
                } catch (e) {
                    failLoad(e.message || "Stockfish 20 Dev build failed");
                }
            };
            const fetchNnue = (jsCode, wasmBytes) => {
                const defaultName = m.nnueDefaultName || "nn-bddd9d57eb87.nnue";
                const dlNnue = (nnueUrl, nnueFile, nnueApprox) => {
                    updateProgressUI(22, "Downloading Stockfish 20 Dev NNUE", "Connecting...");
                    registerLocalDlHandle(xhrBinary(
                        nnueUrl,
                        (bytes) => {
                            if (!skipIdbForServer && db) {
                                writeCache(db, nnueKey, bytes, (res) => {
                                    if (!res?.ok) {
                                        state._cacheSaveWarning = res?.quota
                                            ? "Storage quota full — running SF20 Dev in RAM only (not saved across refresh)."
                                            : `NNUE cache save failed (${res?.errorName || res?.error || "IDB error"}) — running in RAM only.`;
                                    } else {
                                        state._cacheSaveWarning = "";
                                        if (isSt && nnueFile) writeCache(db, nnueNameKey, nnueFile);
                                    }
                                    if (!isStale()) launchSfWeb(jsCode, wasmBytes, bytes, nnueFile);
                                });
                                return;
                            }
                            if (!isStale()) launchSfWeb(jsCode, wasmBytes, bytes, nnueFile);
                        },
                        (e) => failLoad("SF20 Dev NNUE failed: " + (e?.message || e)),
                        (pct, txt) => { if (!isStale()) updateProgressUI(22 + Math.round(pct * 0.72), "Downloading Stockfish 20 Dev NNUE", txt); },
                        [nnueFile, ...(m.fileAliasesNnue || [])].filter(Boolean),
                        { db, cacheKey: m.cacheKey + "_nnue_dl", skipIdbWrite: skipIdbForServer, approxBytes: nnueApprox || m.nnueApproxBytes || m.approxBytes || 0 }
                    ));
                };
                const resolveManifestAndFetch = (cachedName, cachedBytes) => {
                    const useCached = (name) => {
                        recordCacheMeta(db, nnueKey, cachedBytes);
                        updateProgressUI(90, "Found NNUE in Local Storage", "Loading cached network...");
                        launchSfWeb(jsCode, wasmBytes, cachedBytes, name || defaultName);
                    };
                    if (!isSt || !m.manifestUrl) {
                        if (cachedBytes) useCached(cachedName || defaultName);
                        else dlNnue(m.nnueUrl, defaultName, m.nnueApproxBytes);
                        return;
                    }
                    registerLocalDlHandle(xhrText(
                        m.manifestUrl,
                        (txt) => {
                            if (isStale()) return;
                            try {
                                const man = JSON.parse(txt);
                                const mFile = /^nn-[0-9a-f]+\.nnue$/i.test(man?.nnueFile || "") ? man.nnueFile : defaultName;
                                const mUrl = (typeof man?.nnueUrl === "string" && /^https:\/\/tests\.stockfishchess\.org\/api\/nn\/nn-[0-9a-f]+\.nnue$/i.test(man.nnueUrl))
                                    ? man.nnueUrl
                                    : `https://tests.stockfishchess.org/api/nn/${mFile}`;
                                if (cachedBytes && (!cachedName || cachedName === mFile)) {
                                    useCached(mFile);
                                } else {
                                    if (cachedBytes && db) deleteCache(db, nnueKey);
                                    dlNnue(mUrl, mFile, Number(man?.nnueBytes) || m.nnueApproxBytes);
                                }
                            } catch (_) {
                                if (cachedBytes) useCached(cachedName || defaultName);
                                else dlNnue(m.nnueUrl, defaultName, m.nnueApproxBytes);
                            }
                        },
                        () => {
                            if (isStale()) return;
                            if (cachedBytes) useCached(cachedName || defaultName);
                            else dlNnue(m.nnueUrl, defaultName, m.nnueApproxBytes);
                        },
                        null,
                        ["sf20-dev-manifest.json"]
                    ));
                };
                if (db) {
                    readCache(db, nnueKey, (_, cn) => {
                        if (isStale()) return;
                        const cnBytes = cn ? (cn instanceof Uint8Array ? cn : new Uint8Array(cn)) : null;
                        if (cnBytes && isValidBinaryPayload(cnBytes, m.nnueUrl || ".nnue")) {
                            if (isSt) {
                                readCache(db, nnueNameKey, (__, cName) => {
                                    if (!isStale()) resolveManifestAndFetch(typeof cName === "string" ? cName : "", cnBytes);
                                });
                            } else {
                                recordCacheMeta(db, nnueKey, cnBytes);
                                updateProgressUI(90, "Found NNUE in Local Storage", "Loading cached network...");
                                launchSfWeb(jsCode, wasmBytes, cnBytes, defaultName);
                            }
                        } else {
                            if (cn) deleteCache(db, nnueKey);
                            resolveManifestAndFetch("", null);
                        }
                    });
                } else {
                    resolveManifestAndFetch("", null);
                }
            };
            const fetchWasm = (jsCode) => {
                const dlWasm = () => {
                    updateProgressUI(10, `Downloading ${sfTag} WASM`, "Connecting...");
                    registerLocalDlHandle(xhrBinary(
                        m.wasmUrl,
                        (bytes) => {
                            if (!skipIdbForServer && db) {
                                writeCache(db, wasmKey, bytes, () => { if (!isStale()) fetchNnue(jsCode, bytes); });
                                return;
                            }
                            if (!isStale()) fetchNnue(jsCode, bytes);
                        },
                        (e) => failLoad(`${sfTag} WASM failed: ` + (e?.message || e)),
                        (pct, txt) => { if (!isStale()) updateProgressUI(10 + Math.round(pct * 0.12), `Downloading ${sfTag} WASM`, txt); },
                        m.fileAliasesWasm || [isSt ? "sf20-dev-single.wasm" : "sf_dev.wasm"]
                    ));
                };
                if (db) {
                    readCache(db, wasmKey, (_, cw) => {
                        if (isStale()) return;
                        const cwBytes = cw ? (cw instanceof Uint8Array ? cw : new Uint8Array(cw)) : null;
                        if (cwBytes && isValidBinaryPayload(cwBytes, m.wasmUrl || ".wasm")) {
                            recordCacheMeta(db, wasmKey, cwBytes);
                            fetchNnue(jsCode, cwBytes);
                        } else {
                            if (cw) deleteCache(db, wasmKey);
                            dlWasm();
                        }
                    });
                } else dlWasm();
            };
            const dlJs = () => {
                updateProgressUI(5, `Downloading ${sfTag} JS`, "Connecting...");
                registerLocalDlHandle(xhrText(m.jsUrl, (js) => { if (db) writeCache(db, jsKey, js); if (!isStale()) fetchWasm(js); }, (e) => failLoad(`${sfTag} JS failed: ` + (e?.message || e)), null, m.fileAliasesJs || [isSt ? "sf20-dev-single.js" : "sf_dev.js"]));
            };
            if (db) {
                readCache(db, jsKey, (_, cj) => {
                    if (isStale()) return;
                    if (cj) { recordCacheMeta(db, jsKey, cj); fetchWasm(cj); }
                    else dlJs();
                });
            } else dlJs();
            return;
        }
        const useFairyAsmFallback = Boolean(m.isFairy && m.asmFallbackUrl && (state._wasmBlockedByCsp || !isWasmSupported()));
        if (m.format === "asmjs" || useFairyAsmFallback) {
            const asmKey = useFairyAsmFallback ? (m.cacheKey + "_asm_js") : m.cacheKey;
            const asmUrl = useFairyAsmFallback ? m.asmFallbackUrl : m.jsUrl;
            const launch = (jsCode) => {
                if (isStale()) return;
                if (resolveContextModelId() !== modelId) {
                    state.engineLoadingInProgress = false;
                    setEngineStatus("not_installed", "");
                    return;
                }
                try {
                    updateProgressUI(95, "Initializing Worker", "Spawning thread...");
                    state.localEngine = buildAsmJsEngine(jsCode);
                    state.localEngine.onerror = onEngineWorkerError;
                    state.localEngine.onmessage = handleLocalMessage;
                    loadModelSettings(modelId);
                    finalizeEngine(modelId);
                } catch (e) {
                    failLoad(e.message || "Build failed");
                }
            };
            if (db) {
                readCache(db, asmKey, (_, cached) => {
                    if (isStale()) return;
                    if (cached) {
                        recordCacheMeta(db, asmKey, cached);
                        updateProgressUI(80, "Found in Local Storage", "Loading cached JS...");
                        launch(cached);
                    } else {
                        updateProgressUI(10, "Connecting to CDN", asmUrl);
                        registerLocalDlHandle(xhrText(asmUrl,
                            (js) => {
                                if (db) writeCache(db, asmKey, js);
                                if (isStale()) return;
                                updateProgressUI(85, "Saved to Local Cache", "Launching engine...");
                                launch(js);
                            },
                            (e) => failLoad("Download failed: " + e.message),
                            (pct, text) => { if (!isStale()) updateProgressUI(pct, "Downloading Engine JavaScript", text); },
                            [asmKey + ".js"],
                            { approxBytes: m.approxBytes || 0 }
                        ));
                    }
                });
            } else {
                registerLocalDlHandle(xhrText(asmUrl, launch,
                    (e) => failLoad(e.message),
                    (pct, text) => { if (!isStale()) updateProgressUI(pct, "Downloading Engine JavaScript", text); },
                    [asmKey + ".js"],
                    { approxBytes: m.approxBytes || 0 }
                ));
            }
        } else {
            const jsKey     = m.cacheKey + "_js";
            const wasmKey   = m.cacheKey + "_wasm";
            const workerKey = m.workerUrl ? (m.cacheKey + "_worker_js") : "";
            const jsAliases = m.fileAliasesJs || [m.cacheKey + ".js"];
            const wasmAliases = m.fileAliasesWasm || [m.cacheKey + ".wasm"];
            const workerAliases = m.fileAliasesWorker || [m.cacheKey + ".worker.js"];
            const hasLocalSrv = Boolean(settings.localServerUrl && /^https?:\/\//i.test(settings.localServerUrl));

            const launch = (jsCode, wasmBytes, workerJsCode = null) => {
                if (isStale()) return;
                if (resolveContextModelId() !== modelId) {
                    state.engineLoadingInProgress = false;
                    setEngineStatus("not_installed", "");
                    return;
                }
                try {
                    updateProgressUI(95, "Compiling WebAssembly", "Instantiating Worker...");
                    const looksLikeFactory = Boolean(
                        m.apiStyle === "emscripten_factory" ||
                        (m.isFairy && /self\.Stockfish\s*=|function\s+Stockfish\s*\(|var\s+Stockfish\s*=/.test(String(jsCode || "")))
                    );
                    state.localEngine = looksLikeFactory
                        ? buildFairyEngine(jsCode, wasmBytes, workerJsCode)
                        : buildWasmPatchedEngine(jsCode, wasmBytes);
                    state.localEngine.onerror = onEngineWorkerError;
                    state.localEngine.onmessage = handleLocalMessage;
                    loadModelSettings(modelId);
                    finalizeEngine(modelId);
                } catch (e) {
                    failLoad(e.message || "Build failed");
                }
            };

            const getJs = (cb) => {
                if (isStale()) return;
                if (m.id === "sf19_lite") {
                    const bundled = getBundledSfJs();
                    if (bundled && !/^\s*(?:<!doctype\s+html|<html|<head|<body)/i.test(bundled)) { cb(bundled); return; }
                }
                const fetchRemoteJs = () => {
                    if (!m.jsUrl && !hasLocalSrv) {
                        failLoad("Fairy-Stockfish ST needs a local single-threaded .js + .wasm build (use Load File or Shared Folder URL; this page blocks threaded WASM).");
                        return;
                    }
                    updateProgressUI(10, "Downloading JS Runner", "Starting transfer...");
                    registerLocalDlHandle(xhrText(m.jsUrl || jsAliases[0],
                        (js) => { if (db) writeCache(db, jsKey, js); if (!isStale()) cb(js); },
                        (e)  => failLoad(m.jsUrl ? ("JS download failed: " + e.message) : "Missing Fairy-Stockfish ST .js in Shared Folder or IndexedDB."),
                        (pct, text) => { if (!isStale()) updateProgressUI(Math.round(pct * 0.15), "Downloading JS Runner", text); },
                        jsAliases
                    ));
                };
                if (db) {
                    readCache(db, jsKey, (_, cachedJs) => {
                        if (isStale()) return;
                        if (cachedJs) {
                            recordCacheMeta(db, jsKey, cachedJs);
                            cb(cachedJs);
                        } else {
                            fetchRemoteJs();
                        }
                    });
                } else {
                    fetchRemoteJs();
                }
            };

            const getWorkerJs = (jsCode, wasmBytes, cb) => {
                if (isStale()) return;
                if (!workerKey) { cb(jsCode, wasmBytes, null); return; }
                const fetchRemoteWorker = () => {
                    updateProgressUI(92, "Downloading Worker Script", "stockfish.worker.js");
                    registerLocalDlHandle(xhrText(m.workerUrl,
                        (wjs) => { if (db) writeCache(db, workerKey, wjs); if (!isStale()) cb(jsCode, wasmBytes, wjs); },
                        (e) => failLoad("Worker JS download failed: " + e.message),
                        null,
                        workerAliases
                    ));
                };
                if (db) {
                    readCache(db, workerKey, (_, cachedWjs) => {
                        if (isStale()) return;
                        if (cachedWjs) {
                            recordCacheMeta(db, workerKey, cachedWjs);
                            cb(jsCode, wasmBytes, cachedWjs);
                        } else {
                            fetchRemoteWorker();
                        }
                    });
                } else {
                    fetchRemoteWorker();
                }
            };

            const skipIdbForServer = Boolean(settings.localServerUrl && settings.localServerDirect);
            const getWasm = (jsCode, cb) => {
                if (isStale()) return;
                const fetchRemoteWasm = () => {
                    if (!m.wasmUrl && !hasLocalSrv) {
                        failLoad("Fairy-Stockfish ST needs a local single-threaded .wasm file (use Load File or Shared Folder URL).");
                        return;
                    }
                    updateProgressUI(15, "Downloading WASM Neural Weights", "Connecting...");
                    registerLocalDlHandle(xhrBinary(m.wasmUrl || wasmAliases[0],
                        (bytes) => {
                            if (!skipIdbForServer && db) writeCache(db, wasmKey, bytes);
                            if (isStale()) return;
                            updateProgressUI(90, skipIdbForServer ? "Loaded from Shared Folder" : "Saved WASM to IndexedDB", "Done");
                            cb(jsCode, bytes);
                        },
                        (e) => failLoad(m.wasmUrl ? ("WASM failed: " + e.message) : "Missing Fairy-Stockfish ST .wasm in Shared Folder or IndexedDB."),
                        (pct, txt) => {
                            if (isStale()) return;
                            const overallPct = 15 + Math.round(pct * 0.75);
                            updateProgressUI(overallPct, "Downloading WASM Neural Weights", txt);
                        },
                        wasmAliases,
                        { db, cacheKey: m.cacheKey + "_wasm_dl", skipIdbWrite: skipIdbForServer, approxBytes: m.approxBytes || 0 }
                    ));
                };
                if (db) {
                    readCache(db, wasmKey, (_, cachedWasm) => {
                        if (isStale()) return;
                        const cwBytes = cachedWasm ? (cachedWasm instanceof Uint8Array ? cachedWasm : new Uint8Array(cachedWasm)) : null;
                        if (cwBytes && isValidBinaryPayload(cwBytes, m.wasmUrl || ".wasm")) {
                            recordCacheMeta(db, wasmKey, cwBytes);
                            updateProgressUI(85, "Found in Local Storage", "Loading cached WASM...");
                            cb(jsCode, cwBytes);
                        } else {
                            if (cachedWasm) deleteCache(db, wasmKey);
                            fetchRemoteWasm();
                        }
                    });
                } else {
                    fetchRemoteWasm();
                }
            };

            getJs((jsCode) => {
                if (isStale()) return;
                if (!jsCode) {
                    failLoad("Runner script missing or empty.");
                    return;
                }
                getWasm(jsCode, (jc, wb) => getWorkerJs(jc, wb, launch));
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
    state._loadedModelId = "";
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
    state._maiaInitStage = "";
    state._hmReqId = null;
    state._hmTimeoutCount = 0;
    state._fowReqId = null;
    state._fowSentKey = "";
    state._lastFogSentKey = "";
    state._lastFogBestKey = "";
    state._pendingFogObs = null;
}

function cancelLocalDownload() {
    resetLocalLoaderRuntime();
    setEngineStatus("not_installed", "");
    if (settings.engineMode === "local") {
        state.lastMoveResult = formatMoveResult(getActiveModelTitle(), "Cancelled", "--");
        state.lastLiveResult = formatLiveResult("0.0", { text: "Install Cancelled", color: "#8b949e" }, "", "Click Install / Launch to retry");
    }
    updateLocalSettingsUI();
    updateUI();
}

function reinstallEngine() {
    resetLocalLoaderRuntime();
    invalidateStorageCache();
    state._cacheSaveWarning = "";
    state._rtCacheSaveWarning = "";
    const uiSelId = state.shadow?.getElementById?.("localModelSel")?.value || resolveContextModelId();
    const m = getEngineById(uiSelId);
    const force = !isLichessLobby();
    setEngineStatus("loading", "Clearing cache...");
    openCache((dbErr, db) => {
        if (!db) { loadLocalEngine(force); return; }
        deletePartialChunks(db, m.cacheKey + "_wasm_dl", () =>
            deletePartialChunks(db, m.cacheKey + "_nnue_dl", () =>
                deletePartialChunks(db, m.cacheKey + "_onnx_dl", () =>
                    deletePartialChunks(db, "ort_wasm_1220", () =>
                        deleteCache(db, "ort_mjs_1220", () =>
                            deleteCache(db, m.cacheKey + "_js", () =>
                                deleteCache(db, m.cacheKey + "_worker_js", () =>
                                    deleteCache(db, m.cacheKey + "_wasm", () =>
                                        deleteCache(db, m.nnueCacheKey || (m.cacheKey + "_nnue"), () =>
                                            deleteCache(db, m.cacheKey + "_nnue_name", () =>
                                                deleteCache(db, m.cacheKey + "_onnx", () => {
                                                const finishReinstall = () => deleteCache(db, m.cacheKey, () => loadLocalEngine(force));
                                                if (m.format === "onnx") deleteCache(db, "ort_wasm_1220_bin", () => deleteCache(db, "maia3_js_bundle_v020_ort1220_r5", finishReinstall));
                                                else if (m.format === "obscuro") deleteCache(db, OBSCURO_RUNTIME_KEY, finishReinstall);
                                                else finishReinstall();
                                                })
                                            )
                                        )
                                    )
                                )
                            )
                        )
                    )
                )
            )
        );
    });
}

function uninstallEngine() {
    resetLocalLoaderRuntime();
    invalidateStorageCache();
    state._cacheSaveWarning = "";
    state._rtCacheSaveWarning = "";
    const uiSelId = state.shadow?.getElementById?.("localModelSel")?.value || resolveContextModelId();
    const m = getEngineById(uiSelId);
    openCache((dbErr, db) => {
        if (!db) { setEngineStatus("not_installed", ""); updateUI(); return; }
        const finishUninstall = () => {
            setEngineStatus("not_installed", "");
            updateLocalSettingsUI();
            updateUI();
        };
        const clearModelKeys = () => {
            deleteCache(db, m.cacheKey + "_js", () =>
                deleteCache(db, m.cacheKey + "_worker_js", () =>
                    deleteCache(db, m.cacheKey + "_wasm", () =>
                        deleteCache(db, m.nnueCacheKey || (m.cacheKey + "_nnue"), () =>
                            deleteCache(db, m.cacheKey + "_nnue_name", () =>
                                deleteCache(db, m.cacheKey + "_onnx", () =>
                                deleteCache(db, m.cacheKey, () => {
                                    if (m.format === "onnx") {
                                        deleteCache(db, "ort_wasm_1220_bin", () => deleteCache(db, "ort_mjs_1220", () => deleteCache(db, "maia3_js_bundle_v020_ort1220_r5", finishUninstall)));
                                    } else if (m.format === "obscuro") {
                                        deleteCache(db, OBSCURO_RUNTIME_KEY, finishUninstall);
                                    } else finishUninstall();
                                })
                            )
                            )
                        )
                    )
                )
            );
        };
        deletePartialChunks(db, m.cacheKey + "_wasm_dl", () =>
            deletePartialChunks(db, m.cacheKey + "_nnue_dl", () =>
                deletePartialChunks(db, m.cacheKey + "_onnx_dl", () => {
                    if (m.format === "onnx") deletePartialChunks(db, "ort_wasm_1220", clearModelKeys);
                    else clearModelKeys();
                })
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
        const effM = getEngineById(getEffectiveLocalModelId());
        if (fen && effM.format !== "onnx" && ((state.localEngine && state.engineStatus === "ready") || (settings.engineMode === "local" && state.engineStatus !== "error"))) {
            analyzeLocal(fen, getActiveDepth());
        } else {
            state.pendingManualMove = false;
            state.lastMoveResult = formatMoveResult("Puzzle Engine", "API Error", "--");
            state.lastLiveResult = formatLiveResult("!", { text: "Puzzle API Failed", color: "#f85149" }, "", "Click Analyze or wait for next puzzle");
            updateUI();
        }
        return;
    }
    const allowCloudRetryInLocal = Boolean(
        !isFairyVariantContext(getActiveGame()) &&
        settings.engineMode === "local" &&
        (!state.localEngine || state.engineStatus !== "ready") &&
        (isIosDevice() || state.engineStatus === "error")
    );
    if (settings.engineMode === 'local' && !allowCloudRetryInLocal) return;
    const allowSwitch = Boolean(settings.autoFallback) &&
        settings.autoFallback !== "false" &&
        (!state.ui?.chkAutoFallback || state.ui.chkAutoFallback.checked);
    if (!allowSwitch && !allowCloudRetryInLocal) {
        state.pendingManualMove = false;
        state.lastMoveResult = formatMoveResult(getActiveModelTitle(), "API Error", "--");
        state.lastLiveResult = formatLiveResult("!", { text: t("allCloudFailed"), color: "#f85149" }, "", t("clickAnalyzeRetry"));
        const errFen = state.lastSanitizedBoardFEN;
        state._cloudRetryAt = performance.now() + 3000;
        setTimeout(() => {
            if (!state.isThinking && !state.currentBestMove && errFen && state.lastSanitizedBoardFEN === errFen) {
                state._cloudRetryAt = 0;
                state.lastSanitizedBoardFEN = "";
            }
        }, 3000);
        updateUI();
        return;
    }
    // On iOS Safari/WebKit (or when Local errored), avoid deadlocking
    // into a paused/broken Local engine — retry Cloud cleanly after a short cooldown instead.
    if (isIosDevice() || allowCloudRetryInLocal) {
        const retryFen = state.lastSanitizedBoardFEN;
        state.pendingManualMove = false;
        state._cloudRetryAt = performance.now() + 2000;
        const subMsg = isIosDevice()
            ? (settings.engineMode === "local" ? "Local paused on iOS — retrying Cloud" : "Staying in Cloud mode (iOS safe)")
            : "Local engine offline — retrying Cloud";
        state.lastMoveResult = formatMoveResult(getActiveModelTitle(), "Retrying", "--");
        state.lastLiveResult = formatLiveResult("!", { text: "Cloud busy — retrying...", color: "#d29922" }, "", subMsg);
        updateUI();
        setTimeout(() => {
            const stillFallback = settings.engineMode !== "local" || !state.localEngine || state.engineStatus !== "ready";
            if (stillFallback && !state.isThinking && !state.currentBestMove && retryFen && state.lastSanitizedBoardFEN === retryFen) {
                state.cloudCooldowns = { chessapi: 0, chessvox: 0, sfonline: 0, tablebase: 0 };
                state._cloudRetryAt = 0;
                state.lastSanitizedBoardFEN = "";
            }
        }, 2000);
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
    cancelLocalDownload,
    reinstallEngine,
    uninstallEngine,
    triggerFallback
});
