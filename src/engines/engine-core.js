const { RT } = require("../core/runtime.js");
const { getEngineById } = require("./registry.js");
const { state, settings } = require("../core/state.js");
const { sfDbg, isSafariOrWebKit, isIosDevice, isMobileDevice, isHumanModeActive, getActiveDepth } = require("../core/config.js");
const { getRawBoardFEN, sanitizeFEN } = require("../chess/board-fen.js");
const openCache = (...args) => require("./cache-download.js").openCache(...args);
const deleteCache = (...args) => require("./cache-download.js").deleteCache(...args);
const loadLocalEngine = (...args) => require("./loader.js").loadLocalEngine(...args);
const getActiveModelTitle = (...args) => require("../analysis/dispatch.js").getActiveModelTitle(...args);
const formatMoveResult = (...args) => require("../analysis/dispatch.js").formatMoveResult(...args);
const formatLiveResult = (...args) => require("../analysis/dispatch.js").formatLiveResult(...args);
const handleError = (...args) => require("../analysis/dispatch.js").handleError(...args);
const updateLocalSettingsUI = (...args) => require("../ui/theme.js").updateLocalSettingsUI(...args);
const updateUI = (...args) => require("../ui/update-ui.js").updateUI(...args);

// --- ENGINE CORE ---
function setEngineStatus(status, detail = "") {
    state.engineStatus = status;
    state.engineErrorDetail = (status === "error") ? (detail || "Engine error") : "";
    if (status === "loading") {
        state._lastDlProgressAt = performance.now();
        state._loadingPhase = detail || "Preparing engine...";
        state._loadingDetail = "";
        state._loadingPct = 0;
    } else {
        state._loadingPhase = "";
        state._loadingDetail = "";
        state._loadingPct = status === "ready" ? 100 : 0;
    }
    if ((status === "error" || status === "not_installed") && !state.localEngine) {
        state._loadedModelId = "";
    }
    if (status === "error") {
        console.error("[Engine Status Error]", state.engineErrorDetail);
        if (RT.engineInitTimer) { clearTimeout(RT.engineInitTimer); RT.engineInitTimer = null; }
        state._awaitingInitStage = "";
        state._awaitingInitModelId = null;
        state.isThinking = false;
        state.isLocalSearching = false;
        if (state._searchCapTimer) { clearTimeout(state._searchCapTimer); state._searchCapTimer = null; state._searchCapDeadline = 0; }
        if (typeof state.lastLiveResult === "string" && /Loading cached WASM|Preparing local engine|Compiling WebAssembly|Initializing engine|Checking Local Cache/i.test(state.lastLiveResult)) {
            state.lastLiveResult = formatLiveResult("!", { text: "Engine Error", color: "#f85149" }, "", String(state.engineErrorDetail).slice(0, 140));
        }
    }
    updateLocalSettingsUI();
}

function sendEngineInitCommands(eng) {
    if (!state.localEngine) return;
    const m = getEngineById(eng || settings.localModelId);
    if (m.format === "onnx") return;
    const cmds = ["ucinewgame"];
    if (m.hasHash)         cmds.push(`setoption name Hash value ${settings.localHashMB}`);
    if (m.hasMoveOverhead) cmds.push(`setoption name Move Overhead value ${settings.localMoveOverhead}`);
    if (m.hasSlowMover)    cmds.push(`setoption name Slow Mover value ${settings.localSlowMover}`);
    if (m.hasMinThink)     cmds.push(`setoption name Minimum Thinking Time value ${settings.localMinThinkTime}`);
    const wantWDL = Boolean(m.hasWDL && (isHumanModeActive() || settings.localShowWDL));
    if (m.hasWDL) {
        cmds.push(`setoption name UCI_ShowWDL value ${wantWDL}`);
        state._lastShowWDL = wantWDL;
    }
    if (m.hasSkillLevel)   cmds.push(`setoption name Skill Level value ${settings.localSkillLevel}`);
    if (m.hasNNUE) {
        cmds.push(`setoption name UCI_LimitStrength value ${settings.localLimitStrength}`);
        cmds.push(`setoption name UCI_Elo value ${settings.localElo}`);
    }
    if (m.hasContempt) cmds.push(`setoption name Contempt value ${settings.localContempt}`);
    state._lastMultiPV = 1;
    cmds.push("setoption name MultiPV value 1");
    cmds.forEach(c => state.localEngine.postMessage(c));
}

function revokeEngineBlobUrls() {
    if (Array.isArray(state._engineBlobUrls)) {
        state._engineBlobUrls.forEach(u => { try { URL.revokeObjectURL(u); } catch (_) {} });
    }
    state._engineBlobUrls = [];
}

function buildWasmPatchedEngine(jsCode, wasmBytes) {
    revokeEngineBlobUrls();
    if (!wasmBytes || !(wasmBytes.byteLength || wasmBytes.length)) {
        throw new Error("Missing WASM binary payload");
    }
    const wasmView = ArrayBuffer.isView(wasmBytes)
        ? new Uint8Array(wasmBytes.buffer, wasmBytes.byteOffset, wasmBytes.byteLength)
        : new Uint8Array(wasmBytes);
    const wasmCopyBuf = wasmView.slice().buffer;
    const wasmBlob = new Blob([wasmView], { type: "application/wasm" });
    const wasmBlobUrl = URL.createObjectURL(wasmBlob);

    const patchCode = `
var _wasmBlobUrl = "${wasmBlobUrl}";
var _wasmArrayBuf = null;
var _wasmBufResolve = null;
var _wasmBufPromise = new Promise(function(res) { _wasmBufResolve = res; });
self.addEventListener("message", function _sfWasmInitCatch(ev) {
    var d = ev && ev.data;
    if (d && d.__sfWasmBin__ === true && d.buffer) {
        _wasmArrayBuf = d.buffer;
        if (_wasmBufResolve) { _wasmBufResolve(_wasmArrayBuf); _wasmBufResolve = null; }
        self.removeEventListener("message", _sfWasmInitCatch, true);
        if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
    }
}, true);
function _wasmRespFromBuf(buf) {
    var view = new Uint8Array(buf);
    return new Response(view, { status: 200, headers: { "Content-Type": "application/wasm", "Content-Length": String(view.byteLength) } });
}
var _origFetch = typeof self.fetch === "function" ? self.fetch : null;
function _xhrBlobResp(blobUrl) {
    return new Promise(function(resolve, reject) {
        try {
            var x = new XMLHttpRequest();
            x.open("GET", blobUrl, true);
            x.responseType = "arraybuffer";
            x.onload = function() {
                if ((x.status === 200 || x.status === 0) && x.response) {
                    resolve(_wasmRespFromBuf(x.response));
                } else {
                    reject(new Error("Blob WASM HTTP " + x.status));
                }
            };
            x.onerror = function() { reject(new Error("Blob WASM XHR failed")); };
            x.send();
        } catch (err) { reject(err); }
    });
}
function _getWasmResponse(fallbackBlobUrl, opts) {
    if (_wasmArrayBuf && _wasmArrayBuf.byteLength > 0) {
        return Promise.resolve(_wasmRespFromBuf(_wasmArrayBuf));
    }
    return new Promise(function(resolve, reject) {
        var settled = false;
        var tid = setTimeout(function() {
            if (settled) return;
            settled = true;
            _fetchWasmWithFallback(fallbackBlobUrl || _wasmBlobUrl, opts).then(resolve, reject);
        }, 4000);
        _wasmBufPromise.then(function(buf) {
            if (settled) return;
            settled = true;
            clearTimeout(tid);
            resolve(_wasmRespFromBuf(buf));
        });
    });
}
var _origXhrOpen = (typeof XMLHttpRequest === "function" && XMLHttpRequest.prototype) ? XMLHttpRequest.prototype.open : null;
if (_origXhrOpen) {
    XMLHttpRequest.prototype.open = function(method, url) {
        try {
            var uStrX = (typeof url === "string") ? url : String(url || "");
            var baseX = uStrX.split(/[?#]/)[0];
            if (baseX.slice(-5) === ".wasm" || (uStrX && uStrX.indexOf("://") === -1 && uStrX.indexOf("blob:") !== 0 && uStrX.indexOf("data:") !== 0)) {
                var nextArgs = Array.prototype.slice.call(arguments);
                nextArgs[1] = _wasmBlobUrl;
                return _origXhrOpen.apply(this, nextArgs);
            }
        } catch (_) {}
        return _origXhrOpen.apply(this, arguments);
    };
}
function _fetchWasmWithFallback(targetUrl, opts) {
    if (_wasmArrayBuf && _wasmArrayBuf.byteLength > 0 && (targetUrl === _wasmBlobUrl || String(targetUrl || "").indexOf(".wasm") !== -1)) {
        return Promise.resolve(_wasmRespFromBuf(_wasmArrayBuf));
    }
    if (!_origFetch) return _xhrBlobResp(targetUrl);
    return _origFetch(targetUrl, opts).then(function(r) {
        var ct = (r && r.headers && r.headers.get) ? String(r.headers.get("content-type") || "").toLowerCase() : "";
        if (!r || !r.ok || ct.indexOf("wasm") === -1) return _xhrBlobResp(targetUrl);
        return r;
    }).catch(function() {
        return _xhrBlobResp(targetUrl);
    });
}
self.fetch = function(url, opts) {
var uStr = (typeof url === "string") ? url : (url && typeof url.url === "string" ? url.url : (url && typeof url.href === "string" ? url.href : String(url || "")));
var basePath = uStr.split(/[?#]/)[0];
var isWasmBlobTarget = (basePath.slice(-5) === ".wasm" || uStr === _wasmBlobUrl || (uStr && uStr.indexOf("://") === -1 && uStr.indexOf("blob:") !== 0 && uStr.indexOf("data:") !== 0));
if (isWasmBlobTarget) {
    return _getWasmResponse(_wasmBlobUrl, opts);
}
if (uStr.indexOf("blob:") === 0) {
    return _getWasmResponse(uStr, opts);
}
if (_origFetch) {
    return _origFetch.apply(self, arguments);
}
return Promise.reject(new Error("fetch unavailable in worker"));
};
if (typeof WebAssembly === "object" && typeof WebAssembly.instantiateStreaming === "function") {
    var _origInstStream = WebAssembly.instantiateStreaming.bind(WebAssembly);
    WebAssembly.instantiateStreaming = function(srcPromise, imports) {
        if (_wasmArrayBuf && _wasmArrayBuf.byteLength > 0) {
            return WebAssembly.instantiate(_wasmArrayBuf.slice(0), imports);
        }
        return Promise.resolve(srcPromise).then(function(r) {
            if (_wasmArrayBuf && _wasmArrayBuf.byteLength > 0) {
                return WebAssembly.instantiate(_wasmArrayBuf.slice(0), imports);
            }
            if (r && typeof r.arrayBuffer === "function") {
                return r.arrayBuffer().then(function(b) { return WebAssembly.instantiate(b, imports); });
            }
            return _origInstStream(srcPromise, imports);
        }).catch(function() {
            return _wasmBufPromise.then(function(b) { return WebAssembly.instantiate(b.slice(0), imports); });
        });
    };
}
function _fmtWorkerErr(e) {
if (!e) return "Unknown worker error";
var inner = e.error || e.reason || null;
if (inner) {
    if (typeof inner === "string") return inner;
    if (inner.stack) return inner.stack;
    if (inner.message) return (inner.name ? inner.name + ": " : "") + inner.message;
    try { return JSON.stringify(inner); } catch(_) { return String(inner); }
}
if (e.message && e.message !== "Uncaught [object Object]") return e.message;
try { return JSON.stringify(e); } catch(_) { return String(e); }
}
self.addEventListener("error", function(err) {
var loc = (err && err.filename) ? (" (" + err.filename + ":" + err.lineno + ":" + (err.colno||0) + ")") : "";
self.postMessage("worker_err:" + _fmtWorkerErr(err) + loc);
});
self.addEventListener("unhandledrejection", function(ev) {
self.postMessage("worker_err:Unhandled Rejection: " + _fmtWorkerErr(ev));
});
`;
    const workerBlob = new Blob([patchCode + "\n" + jsCode], { type: "application/javascript" });
    const workerBlobUrl = URL.createObjectURL(workerBlob);
    state._engineBlobUrls = [wasmBlobUrl, workerBlobUrl];
    sfDbg("LOCAL_WORKER_SPAWN", { format: "wasm", wasmBytes: wasmView.byteLength || 0 });
    // WebKit/Safari 404s blob: URLs carrying a #fragment identifier.
    const workerSrc = isSafariOrWebKit() ? workerBlobUrl : (workerBlobUrl + "#" + encodeURIComponent(wasmBlobUrl));
    const worker = new Worker(workerSrc);
    try {
        worker.postMessage({ __sfWasmBin__: true, buffer: wasmCopyBuf }, [wasmCopyBuf]);
    } catch (_) {
        try { worker.postMessage({ __sfWasmBin__: true, buffer: wasmCopyBuf }); } catch (__) {}
    }
    return worker;
}

function isWasmCspError(msg) {
    const s = String(msg || "");
    return /Content Security Policy|wasm-unsafe-eval|unsafe-eval/i.test(s) && /WebAssembly|wasm|CompileError|instantiate/i.test(s);
}

function buildAsmJsEngine(jsCode) {
    revokeEngineBlobUrls();
    const errHook = `
function _fmtWorkerErr(e) {
if (!e) return "Unknown worker error";
var inner = e.error || e.reason || null;
if (inner) {
    if (typeof inner === "string") return inner;
    if (inner.stack) return inner.stack;
    if (inner.message) return (inner.name ? inner.name + ": " : "") + inner.message;
    try { return JSON.stringify(inner); } catch(_) { return String(inner); }
}
if (e.message && e.message !== "Uncaught [object Object]") return e.message;
try { return JSON.stringify(e); } catch(_) { return String(e); }
}
self.addEventListener("error", function(err) {
var loc = (err && err.filename) ? (" (" + err.filename + ":" + err.lineno + ":" + (err.colno||0) + ")") : "";
self.postMessage("worker_err:" + _fmtWorkerErr(err) + loc);
});
self.addEventListener("unhandledrejection", function(ev) {
self.postMessage("worker_err:Unhandled Rejection: " + _fmtWorkerErr(ev));
});
`;
    const blob = new Blob([errHook + "\n" + jsCode], { type: "application/javascript" });
    const blobUrl = URL.createObjectURL(blob);
    state._engineBlobUrls = [blobUrl];
    sfDbg("LOCAL_WORKER_SPAWN", { format: "asmjs", jsBytes: jsCode ? jsCode.length : 0 });
    return new Worker(blobUrl);
}

function finalizeEngine(modelId) {
    if (RT.engineInitTimer) { clearTimeout(RT.engineInitTimer); RT.engineInitTimer = null; }
    state.engineLoadingInProgress = false;
    state._loadedModelId = modelId;
    state._awaitingInitModelId = modelId;
    state._awaitingInitStage = "uci";
    setEngineStatus("loading", "Initializing engine...");
    RT.engineInitTimer = setTimeout(() => {
        RT.engineInitTimer = null;
        if (state.engineStatus === "loading") {
            if (state.localEngine) {
                try { state.localEngine.terminate(); } catch (_) {}
                state.localEngine = null;
            }
            state._loadedModelId = "";
            revokeEngineBlobUrls();
            setEngineStatus("error", "Engine initialization timed out (30s). Please click Re-download.");
            updateUI();
        }
    }, 30000);
    if (!state.localEngine) return;
    state.localEngine.postMessage("uci");
    updateUI();
}

function getEffectiveLocalModelId() {
    const selId = settings.localModelId || "sf19_lite";
    if (state._wasmBlockedByCsp) {
        const m = getEngineById(selId);
        if (m.format === "wasm") return "sf19_asm";
    }
    return selId;
}

function recoverLocalEngineCrash(errDetail) {
    if (RT.engineInitTimer) { clearTimeout(RT.engineInitTimer); RT.engineInitTimer = null; }
    if (state._searchCapTimer) { clearTimeout(state._searchCapTimer); state._searchCapTimer = null; state._searchCapDeadline = 0; }
    if (state._maiaTimeoutId) { clearTimeout(state._maiaTimeoutId); state._maiaTimeoutId = null; }
    state._maiaReqId = null;
    state._maiaPrecomputeReq = null;
    state._maiaInFlight = 0;
    state.searchTrace = null;
    state.isLocalSearching = false;
    state.isThinking = false;
    state._pendingFenceToken = 0;
    state._pendingFenceAt = 0;
    state._fenceReadyPending = 0;
    state._pendingLocalDispatch = null;
    state._awaitingInitStage = "";
    state._awaitingInitModelId = null;
    if (state.localEngine) {
        try { state.localEngine.terminate(); } catch (_) {}
        state.localEngine = null;
    }
    state._loadedModelId = "";
    state.engineLoadingInProgress = false;
    // Never respawn crashed workers automatically on iOS (amplifies WebKit Jetsam reload loops).
    if (isIosDevice()) {
        state.lastSanitizedBoardFEN = "";
        return false;
    }
    const mobileWasmFail = Boolean((isMobileDevice() || isSafariOrWebKit()) && /WebAssembly|wasm|CompileError|Out of memory|cannot allocate|fetch unavailable|Load failed/i.test(String(errDetail || "")));
    if (isWasmCspError(errDetail) || mobileWasmFail) {
        state._wasmBlockedByCsp = true;
        const curM = getEngineById(settings.localModelId || "sf19_lite");
        if (!state._cspSwitchAttempted && curM.format === "wasm" && settings.engineMode === "local") {
            state._cspSwitchAttempted = true;
            const retryFenCsp = state.pendingFen || state.lastSentFEN || sanitizeFEN(getRawBoardFEN());
            if (retryFenCsp) {
                state.pendingFen = retryFenCsp;
                state.pendingDepth = Math.min(22, getActiveDepth());
            }
            state.lastSanitizedBoardFEN = "";
            setEngineStatus("loading", "Site CSP blocked WASM — running Pure-JS SF19...");
            state.lastMoveResult = formatMoveResult("Stockfish 19 asm.js", "Switching...", "--");
            state.lastLiveResult = formatLiveResult("!", { text: "CSP blocked WASM -> Pure-JS", color: "#d29922" }, "", "Loading Stockfish 19 Pure-JS...");
            updateUI();
            updateLocalSettingsUI();
            setTimeout(() => {
                if (settings.engineMode === "local" && !state.localEngine && !state.engineLoadingInProgress) {
                    loadLocalEngine();
                }
            }, 60);
            return true;
        }
        state.lastSanitizedBoardFEN = "";
        return false;
    }
    if (/CompileError|magic word|expected magic|section \d+/i.test(String(errDetail || ""))) {
        const badM = getEngineById(getEffectiveLocalModelId());
        openCache((_, db) => {
            if (!db) return;
            if (badM.format === "asmjs") deleteCache(db, badM.cacheKey);
            else {
                deleteCache(db, badM.cacheKey + "_wasm");
                deleteCache(db, badM.cacheKey + "_js");
            }
        });
    }
    const now = performance.now();
    if (!Array.isArray(state._workerCrashTimes)) state._workerCrashTimes = [];
    state._workerCrashTimes = state._workerCrashTimes.filter(t => (now - t) < 15000);
    state._workerCrashTimes.push(now);

    const retryFen = state.pendingFen || state.lastSentFEN || sanitizeFEN(getRawBoardFEN());
    if (state._workerCrashTimes.length <= 3 && settings.engineMode === "local") {
        if (retryFen) {
            state.pendingFen = retryFen;
            state.pendingDepth = getActiveDepth();
        }
        state.lastSanitizedBoardFEN = "";
        setEngineStatus("loading", "Restarting crashed engine...");
        state.lastMoveResult = formatMoveResult(getActiveModelTitle(), "Restarting...", "--");
        state.lastLiveResult = formatLiveResult("!", { text: "Restarting engine...", color: "#d29922" }, "", errDetail || "Recovering");
        updateUI();
        updateLocalSettingsUI();
        setTimeout(() => {
            if (settings.engineMode === "local" && !state.localEngine && !state.engineLoadingInProgress) {
                loadLocalEngine();
            }
        }, 180);
        return true;
    }
    state.lastSanitizedBoardFEN = "";
    return false;
}

function onEngineWorkerError(e) {
    const badLine = (e?.target?._debugLines && e?.lineno) ? ("\n>> " + (e.target._debugLines[e.lineno - 1] || "").slice(Math.max(0, (e.colno || 1) - 80), (e.colno || 1) + 80)) : "";
    const rawDetail = (e && e.message) ? `${e.message} (${e.filename||"worker"}:${e.lineno||0}:${e.colno||0})` : (e ? String(e) : "Worker script error");
    console.error("[Engine Worker Error]", rawDetail + badLine, e);
    if (recoverLocalEngineCrash(rawDetail)) return;
    const detail = isWasmCspError(rawDetail)
        ? "This site's Content Security Policy blocks WebAssembly/ONNX in Workers. Use Stockfish 19 asm.js (Zero WASM) or Cloud mode."
        : rawDetail;
    handleError("Engine Worker Error", detail);
    setEngineStatus("error", detail);
    updateUI();
    updateLocalSettingsUI();
}

Object.assign(exports, {
    setEngineStatus,
    sendEngineInitCommands,
    revokeEngineBlobUrls,
    buildWasmPatchedEngine,
    isWasmCspError,
    buildAsmJsEngine,
    finalizeEngine,
    getEffectiveLocalModelId,
    recoverLocalEngineCrash,
    onEngineWorkerError
});
