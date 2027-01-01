const { RT } = require("../core/runtime.js");
const { getEngineById } = require("./registry.js");
const { state, settings } = require("../core/state.js");
const { sfDbg, isSafariOrWebKit, isIosDevice, isMobileDevice, isHumanModeActive, getActiveDepth, detectActiveVariant, resolveUciVariantName, getActiveGame } = require("../core/config.js");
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
    if (status === "ready" || status === "loading" || status === "not_installed") {
        state._localCloudFallbackActive = false;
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
    const m = getEngineById(eng || state._loadedModelId || settings.localModelId);
    if (m.format === "onnx" || m.format === "obscuro") return;
    const activeVar = detectActiveVariant(getActiveGame());
    const opts = state._availableEngineOptions;
    const hasOpt = (name) => !opts || opts.size === 0 || opts.has(name.toLowerCase());
    const cmds = [];
    if (m.isFairy) {
        const resVar = resolveUciVariantName(activeVar, state._availableUciVariants);
        const effUciVar = (resVar.uciVariant === "bughouse" && m.id === "fairy_st" && (!state._availableUciVariants || !state._availableUciVariants.has("bughouse")))
            ? "crazyhouse"
            : resVar.uciVariant;
        state._bugEngineIsCrazyhouseFallback = Boolean(activeVar.key === "bughouse" && effUciVar === "crazyhouse");
        if (resVar.supported) {
            cmds.push(`setoption name UCI_Variant value ${effUciVar}`);
        }
        if (hasOpt("UCI_Chess960")) cmds.push(`setoption name UCI_Chess960 value ${activeVar.isChess960 ? "true" : "false"}`);
    } else if (activeVar.isChess960 && hasOpt("UCI_Chess960")) {
        state._bugEngineIsCrazyhouseFallback = false;
        cmds.push("setoption name UCI_Chess960 value true");
    } else if (activeVar.isStandard && opts && opts.has("uci_chess960")) {
        state._bugEngineIsCrazyhouseFallback = false;
        cmds.push("setoption name UCI_Chess960 value false");
    } else {
        state._bugEngineIsCrazyhouseFallback = false;
    }
    state._loadedVariantKey = activeVar.key;
    cmds.push("ucinewgame");
    if (m.requiresIsolation && hasOpt("Threads")) {
        const hw = (typeof navigator !== "undefined" && Number.isFinite(navigator.hardwareConcurrency)) ? navigator.hardwareConcurrency : 2;
        const maxT = isMobileDevice() ? 2 : 4;
        const minT = m.format === "sfweb" ? 2 : 1;
        const safeThreads = Math.max(minT, Math.min(maxT, hw > 2 ? hw - 1 : hw));
        cmds.push(`setoption name Threads value ${safeThreads}`);
    }
    if (m.hasHash && hasOpt("Hash")) {
        const rawHash = Math.max(1, parseInt(settings.localHashMB, 10) || m.defaults?.hashMB || 16);
        const safeHash = m.maxHashMB ? Math.min(m.maxHashMB, rawHash) : rawHash;
        cmds.push(`setoption name Hash value ${safeHash}`);
    }
    if (m.hasMoveOverhead && hasOpt("Move Overhead")) cmds.push(`setoption name Move Overhead value ${settings.localMoveOverhead}`);
    if (m.hasSlowMover && hasOpt("Slow Mover")) cmds.push(`setoption name Slow Mover value ${settings.localSlowMover}`);
    if (m.hasMinThink && hasOpt("Minimum Thinking Time")) cmds.push(`setoption name Minimum Thinking Time value ${settings.localMinThinkTime}`);
    const wantWDL = Boolean(m.hasWDL && hasOpt("UCI_ShowWDL") && (isHumanModeActive() || settings.localShowWDL));
    if (m.hasWDL && hasOpt("UCI_ShowWDL")) {
        cmds.push(`setoption name UCI_ShowWDL value ${wantWDL}`);
        state._lastShowWDL = wantWDL;
    }
    if (m.hasSkillLevel && hasOpt("Skill Level")) cmds.push(`setoption name Skill Level value ${settings.localSkillLevel}`);
    if (m.hasNNUE && hasOpt("UCI_LimitStrength")) {
        cmds.push(`setoption name UCI_LimitStrength value ${settings.localLimitStrength}`);
        if (hasOpt("UCI_Elo")) cmds.push(`setoption name UCI_Elo value ${settings.localElo}`);
    }
    if (m.hasContempt && hasOpt("Contempt")) {
        cmds.push(`setoption name Contempt value ${settings.localContempt}`);
        state._lastVarContempt = settings.localContempt;
    }
    state._lastMultiPV = 1;
    cmds.push("setoption name MultiPV value 1");
    cmds.forEach(c => state.localEngine.postMessage(c));
}

function revokeEngineBlobUrls(keepPersistent = false) {
    if (Array.isArray(state._engineBlobUrls)) {
        state._engineBlobUrls.forEach(u => { try { URL.revokeObjectURL(u); } catch (_) {} });
    }
    state._engineBlobUrls = [];
    if (!keepPersistent) {
        if (Array.isArray(state._persistentEngineBlobUrls)) {
            state._persistentEngineBlobUrls.forEach(u => { try { URL.revokeObjectURL(u); } catch (_) {} });
        }
        state._persistentEngineBlobUrls = [];
    }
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

function buildFairyEngine(jsCode, wasmBytes, workerJsCode = null) {
    revokeEngineBlobUrls();
    if (!wasmBytes || !(wasmBytes.byteLength || wasmBytes.length)) {
        throw new Error("Missing Fairy-Stockfish WASM binary payload");
    }
    const wasmView = ArrayBuffer.isView(wasmBytes)
        ? new Uint8Array(wasmBytes.buffer, wasmBytes.byteOffset, wasmBytes.byteLength)
        : new Uint8Array(wasmBytes);
    const wasmCopyBuf = wasmView.slice().buffer;
    const wasmBlobUrl = URL.createObjectURL(new Blob([wasmView], { type: "application/wasm" }));
    const createdUrls = [wasmBlobUrl];
    let pthreadWorkerBlobUrl = "";
    if (typeof workerJsCode === "string" && workerJsCode.length > 0) {
        pthreadWorkerBlobUrl = URL.createObjectURL(new Blob([workerJsCode], { type: "application/javascript" }));
        createdUrls.push(pthreadWorkerBlobUrl);
    }
    const rawSelfJsBlobUrl = URL.createObjectURL(new Blob([jsCode], { type: "application/javascript" }));
    createdUrls.push(rawSelfJsBlobUrl);

    const fairyShim = `
var _wasmBlobUrl = ${JSON.stringify(wasmBlobUrl)};
var _pthreadWorkerBlobUrl = ${JSON.stringify(pthreadWorkerBlobUrl)};
var _rawSelfJsBlobUrl = ${JSON.stringify(rawSelfJsBlobUrl)};
var _wasmArrayBuf = null;
var _fairyInst = null;
var _fairyQueue = [];
var _fairyInitStarted = false;
var _origWorkerCtor = typeof self.Worker === "function" ? self.Worker : null;
if (_origWorkerCtor && _pthreadWorkerBlobUrl) {
    self.Worker = function(url, opts) {
        var u = String(url || "");
        if (u.indexOf("stockfish.worker") !== -1 || u.slice(-10) === ".worker.js") {
            return new _origWorkerCtor(_pthreadWorkerBlobUrl, opts);
        }
        return new _origWorkerCtor(url, opts);
    };
    self.Worker.prototype = _origWorkerCtor.prototype;
}
function _fmtFairyErr(e) {
    if (!e) return "Unknown Fairy worker error";
    var inner = e.error || e.reason || null;
    if (inner) return inner.stack || inner.message || String(inner);
    return e.message || String(e);
}
self.addEventListener("error", function(err) {
    self.postMessage("worker_err:" + _fmtFairyErr(err));
});
self.addEventListener("unhandledrejection", function(ev) {
    self.postMessage("worker_err:Unhandled Rejection: " + _fmtFairyErr(ev));
});
function _bootFairyFactory() {
    if (_fairyInitStarted) return;
    _fairyInitStarted = true;
    var factoryFn = (typeof Stockfish === "function") ? Stockfish : (typeof self.Stockfish === "function" ? self.Stockfish : null);
    if (!factoryFn) return;
    var modOpts = {
        wasmBinary: _wasmArrayBuf ? new Uint8Array(_wasmArrayBuf) : undefined,
        locateFile: function(file) {
            var f = String(file || "");
            if (f.indexOf(".wasm") !== -1) return _wasmBlobUrl;
            if (f.indexOf("stockfish.worker") !== -1 && _pthreadWorkerBlobUrl) return _pthreadWorkerBlobUrl;
            if (f.indexOf("stockfish.js") !== -1) return _rawSelfJsBlobUrl;
            return f;
        },
        mainScriptUrlOrBlob: _pthreadWorkerBlobUrl ? _rawSelfJsBlobUrl : undefined
    };
    Promise.resolve(factoryFn(modOpts)).then(function(inst) {
        _fairyInst = inst;
        if (inst && typeof inst.addMessageListener === "function") {
            inst.addMessageListener(function(line) { self.postMessage(line); });
        }
        while (_fairyQueue.length > 0) {
            var cmd = _fairyQueue.shift();
            if (inst && typeof inst.postMessage === "function") inst.postMessage(cmd);
        }
    }).catch(function(err) {
        self.postMessage("worker_err:" + _fmtFairyErr(err));
    });
}
var _origOnMsg = null;
self.addEventListener("message", function _fairyBridge(ev) {
    var d = ev && ev.data;
    if (d && d.__sfWasmBin__ === true && d.buffer) {
        _wasmArrayBuf = d.buffer;
        if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
        _bootFairyFactory();
        return;
    }
    if (typeof Stockfish === "function" || typeof self.Stockfish === "function") {
        if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
        if (_fairyInst && typeof _fairyInst.postMessage === "function") _fairyInst.postMessage(d);
        else _fairyQueue.push(d);
        if (_wasmArrayBuf) _bootFairyFactory();
    }
}, true);
`;
    const workerBlob = new Blob([fairyShim + "\n" + jsCode + "\nif (_wasmArrayBuf && typeof Stockfish === 'function') _bootFairyFactory();\n"], { type: "application/javascript" });
    const workerBlobUrl = URL.createObjectURL(workerBlob);
    createdUrls.push(workerBlobUrl);
    state._engineBlobUrls = createdUrls;
    sfDbg("LOCAL_WORKER_SPAWN", { format: "fairy_wasm", wasmBytes: wasmView.byteLength || 0, threaded: Boolean(pthreadWorkerBlobUrl) });
    const workerSrc = isSafariOrWebKit() ? workerBlobUrl : (workerBlobUrl + "#" + encodeURIComponent(wasmBlobUrl));
    const worker = new Worker(workerSrc);
    try {
        worker.postMessage({ __sfWasmBin__: true, buffer: wasmCopyBuf }, [wasmCopyBuf]);
    } catch (_) {
        try { worker.postMessage({ __sfWasmBin__: true, buffer: wasmCopyBuf }); } catch (__) {}
    }
    return worker;
}

function buildStockfishWebEngine(jsCode, wasmBytes, nnueBytes) {
    revokeEngineBlobUrls();
    if (!wasmBytes || !(wasmBytes.byteLength || wasmBytes.length)) {
        throw new Error("Missing Stockfish Web WASM binary payload");
    }
    if (!nnueBytes || !(nnueBytes.byteLength || nnueBytes.length)) {
        throw new Error("Missing Stockfish Web NNUE payload");
    }
    const wasmView = ArrayBuffer.isView(wasmBytes)
        ? new Uint8Array(wasmBytes.buffer, wasmBytes.byteOffset, wasmBytes.byteLength)
        : new Uint8Array(wasmBytes);
    const nnueView = ArrayBuffer.isView(nnueBytes)
        ? new Uint8Array(nnueBytes.buffer, nnueBytes.byteOffset, nnueBytes.byteLength)
        : new Uint8Array(nnueBytes);
    const wasmCopyBuf = wasmView.slice().buffer;
    // Reuse full owned ArrayBuffer for the 131 MB NNUE to avoid doubling peak main-thread RAM.
    const nnueCopyBuf = (nnueView.byteOffset === 0 && nnueView.byteLength === nnueView.buffer.byteLength)
        ? nnueView.buffer
        : nnueView.slice().buffer;
    const wasmBlobUrl = URL.createObjectURL(new Blob([wasmView], { type: "application/wasm" }));
    const rawSelfJsBlobUrl = URL.createObjectURL(new Blob([jsCode], { type: "application/javascript" }));
    const wrapperCode = `
import createSfWeb from ${JSON.stringify(rawSelfJsBlobUrl)};
let _sf = null;
let _queue = [];
let _wasmBuf = null;
let _nnueBuf = null;
let _booting = false;
let _booted = false;
const _selfJsUrl = ${JSON.stringify(rawSelfJsBlobUrl)};
const _origWorkerCtor = typeof self.Worker === "function" ? self.Worker : null;
if (_origWorkerCtor) {
    self.Worker = function(url, opts) {
        const u = (typeof url === "string") ? url : (url && typeof url.href === "string" ? url.href : String(url || ""));
        const isSelfBlob = u.startsWith(_selfJsUrl);
        if (isSelfBlob || u.includes("sf_dev") || /\\.m?js(?:\\?|$)/i.test(u)) {
            const nextOpts = (opts && typeof opts === "object") ? Object.assign({}, opts, { type: "module" }) : { type: "module" };
            return new _origWorkerCtor(isSelfBlob ? url : _selfJsUrl, nextOpts);
        }
        return new _origWorkerCtor(url, opts);
    };
    self.Worker.prototype = _origWorkerCtor.prototype;
}
function _fmtErr(e) {
    if (!e) return "Unknown Stockfish Web error";
    const inner = e.error || e.reason || null;
    if (inner) return inner.stack || inner.message || String(inner);
    return e.stack || e.message || String(e);
}
function _sendErr(e) { self.postMessage("worker_err:" + _fmtErr(e)); }
self.addEventListener("error", (e) => _sendErr(e));
self.addEventListener("unhandledrejection", (e) => _sendErr(e));
async function _boot() {
    if (_booting || _booted) return;
    _booting = true;
    try {
        const opts = {
            wasmBinary: _wasmBuf ? new Uint8Array(_wasmBuf) : undefined,
            locateFile: (file) => {
                const f = String(file || "");
                if (f.includes(".wasm")) return ${JSON.stringify(wasmBlobUrl)};
                if (f.includes("sf_dev") && f.endsWith(".js")) return ${JSON.stringify(rawSelfJsBlobUrl)};
                return f;
            },
            mainScriptUrlOrBlob: ${JSON.stringify(rawSelfJsBlobUrl)},
            listen: (line) => self.postMessage(String(line)),
            onError: (msg) => _sendErr(msg)
        };
        const mod = await createSfWeb(opts);
        if (!mod) throw new Error("Stockfish Web module failed to initialize");
        if (!mod.listen) mod.listen = opts.listen;
        if (!mod.onError) mod.onError = opts.onError;
        if (_nnueBuf) {
            if (typeof mod.setNnueBuffer !== "function") {
                throw new Error("Stockfish Web module missing setNnueBuffer()");
            }
            mod.setNnueBuffer(new Uint8Array(_nnueBuf), 0);
            _nnueBuf = null;
        }
        _wasmBuf = null;
        _sf = mod;
        _booted = true;
        while (_queue.length > 0) {
            const cmd = _queue.shift();
            if (typeof _sf.uci === "function") _sf.uci(cmd);
        }
    } catch (err) {
        _sendErr(err);
    }
}
self.addEventListener("message", (ev) => {
    const d = ev && ev.data;
    if (d && d.__sfWebInit__ === true) {
        _wasmBuf = d.wasm || null;
        _nnueBuf = d.nnue || null;
        _boot();
        return;
    }
    if (typeof d === "string") {
        if (_sf && _booted && typeof _sf.uci === "function") _sf.uci(d);
        else _queue.push(d);
    }
});
`;
    const workerBlobUrl = URL.createObjectURL(new Blob([wrapperCode], { type: "application/javascript" }));
    state._engineBlobUrls = [wasmBlobUrl, workerBlobUrl];
    state._persistentEngineBlobUrls = [rawSelfJsBlobUrl];
    sfDbg("LOCAL_WORKER_SPAWN", { format: "sfweb", wasmBytes: wasmView.byteLength || 0, nnueBytes: nnueView.byteLength || 0 });
    const worker = new Worker(workerBlobUrl, { type: "module" });
    try {
        worker.postMessage({ __sfWebInit__: true, wasm: wasmCopyBuf, nnue: nnueCopyBuf }, [wasmCopyBuf, nnueCopyBuf]);
    } catch (_) {
        if (wasmCopyBuf.byteLength > 0 && nnueCopyBuf.byteLength > 0) {
            try { worker.postMessage({ __sfWebInit__: true, wasm: wasmCopyBuf, nnue: nnueCopyBuf }); } catch (__) {}
        }
    }
    return worker;
}

function buildStockfishWebSingleEngine(jsCode, wasmBytes, nnueBytes, nnueName = "nn-bddd9d57eb87.nnue") {
    revokeEngineBlobUrls();
    if (!wasmBytes || !(wasmBytes.byteLength || wasmBytes.length)) {
        throw new Error("Missing Stockfish 20 Dev ST WASM binary payload");
    }
    if (!nnueBytes || !(nnueBytes.byteLength || nnueBytes.length)) {
        throw new Error("Missing Stockfish 20 Dev ST NNUE payload");
    }
    const wasmView = ArrayBuffer.isView(wasmBytes)
        ? new Uint8Array(wasmBytes.buffer, wasmBytes.byteOffset, wasmBytes.byteLength)
        : new Uint8Array(wasmBytes);
    const nnueView = ArrayBuffer.isView(nnueBytes)
        ? new Uint8Array(nnueBytes.buffer, nnueBytes.byteOffset, nnueBytes.byteLength)
        : new Uint8Array(nnueBytes);
    const wasmCopyBuf = wasmView.slice().buffer;
    const nnueCopyBuf = (nnueView.byteOffset === 0 && nnueView.byteLength === nnueView.buffer.byteLength)
        ? nnueView.buffer
        : nnueView.slice().buffer;
    const safeNnueName = String(nnueName || "nn-bddd9d57eb87.nnue").replace(/[^a-zA-Z0-9._-]/g, "") || "nn-bddd9d57eb87.nnue";
    const wasmBlobUrl = URL.createObjectURL(new Blob([wasmView], { type: "application/wasm" }));
    const rawSelfJsBlobUrl = URL.createObjectURL(new Blob([jsCode], { type: "application/javascript" }));
    const wrapperCode = `
var _sf = null;
var _queue = [];
var _wasmBuf = null;
var _nnueBuf = null;
var _wasmBlobUrl = ${JSON.stringify(wasmBlobUrl)};
var _nnueName = ${JSON.stringify(safeNnueName)};
var _booting = false;
var _booted = false;
function _fmtErr(e) {
    if (!e) return "Unknown Stockfish 20 Dev ST error";
    var inner = e.error || e.reason || null;
    if (inner) return inner.stack || inner.message || String(inner);
    return e.stack || e.message || String(e);
}
function _sendErr(e) { self.postMessage("worker_err:" + _fmtErr(e)); }
self.addEventListener("error", function(e) { _sendErr(e); });
self.addEventListener("unhandledrejection", function(e) { _sendErr(e); });
importScripts(${JSON.stringify(rawSelfJsBlobUrl)});
function _boot() {
    if (_booting || _booted) return;
    _booting = true;
    var factoryFn = (typeof createSf20Dev === "function") ? createSf20Dev : (typeof self.createSf20Dev === "function" ? self.createSf20Dev : null);
    if (!factoryFn) {
        _sendErr(new Error("sf20-dev-single.js missing createSf20Dev() factory"));
        return;
    }
    // Emscripten 6.0.2+ omits wasmBinary from default INCOMING_MODULE_JS_API; use instantiateWasm + locateFile.
    var wasmBuf = _wasmBuf;
    Promise.resolve(factoryFn({
        noInitialRun: true,
        wasmBinary: wasmBuf ? new Uint8Array(wasmBuf) : undefined,
        locateFile: function(file) {
            var f = String(file || "");
            if (f.indexOf(".wasm") !== -1) return _wasmBlobUrl;
            return f;
        },
        instantiateWasm: function(imports, successCallback) {
            if (!wasmBuf) {
                _sendErr(new Error("Missing Stockfish 20 Dev ST WASM buffer"));
                return {};
            }
            WebAssembly.instantiate(wasmBuf, imports).then(function(result) {
                wasmBuf = null;
                _wasmBuf = null;
                successCallback(result.instance, result.module);
            }).catch(function(err) {
                _sendErr(err);
            });
            return {};
        },
        print: function(line) { self.postMessage(String(line)); },
        printErr: function(line) {
            var s = String(line || "");
            if (s) self.postMessage("worker_err:" + s);
        }
    })).then(function(mod) {
        if (!mod || !mod.FS || typeof mod.callMain !== "function") {
            throw new Error("Stockfish 20 Dev ST module failed to initialize");
        }
        if (_nnueBuf) {
            var fname = String(_nnueName || "nn.nnue").replace(/[^a-zA-Z0-9._-]/g, "") || "nn.nnue";
            mod.FS.writeFile("/" + fname, new Uint8Array(_nnueBuf));
            _nnueBuf = null;
        }
        _wasmBuf = null;
        mod._bcQueue = _queue;
        _queue = [];
        _sf = mod;
        _booted = true;
        mod.callMain([]);
    }).catch(function(err) {
        _sendErr(err);
    });
}
self.addEventListener("message", function(ev) {
    var d = ev && ev.data;
    if (d && d.__sfWebStInit__ === true) {
        _wasmBuf = d.wasm || null;
        _nnueBuf = d.nnue || null;
        if (d.nnueName) _nnueName = String(d.nnueName);
        _boot();
        return;
    }
    if (typeof d === "string") {
        if (_sf && _booted) {
            if (!_sf._bcQueue) _sf._bcQueue = [];
            _sf._bcQueue.push(d);
            var trimmed = d.trim();
            if (trimmed === "stop" || trimmed === "quit") _sf._bcStopFlag = true;
            if (typeof _sf._bcWaiter === "function") _sf._bcWaiter();
        } else {
            _queue.push(d);
        }
    }
});
`;
    const workerBlobUrl = URL.createObjectURL(new Blob([wrapperCode], { type: "application/javascript" }));
    state._engineBlobUrls = [wasmBlobUrl, rawSelfJsBlobUrl, workerBlobUrl];
    state._persistentEngineBlobUrls = [];
    sfDbg("LOCAL_WORKER_SPAWN", { format: "sfweb_st", wasmBytes: wasmView.byteLength || 0, nnueBytes: nnueView.byteLength || 0, nnueName: safeNnueName });
    const worker = new Worker(workerBlobUrl);
    try {
        worker.postMessage({ __sfWebStInit__: true, wasm: wasmCopyBuf, nnue: nnueCopyBuf, nnueName: safeNnueName }, [wasmCopyBuf, nnueCopyBuf]);
    } catch (_) {
        if (wasmCopyBuf.byteLength > 0 && nnueCopyBuf.byteLength > 0) {
            try { worker.postMessage({ __sfWebStInit__: true, wasm: wasmCopyBuf, nnue: nnueCopyBuf, nnueName: safeNnueName }); } catch (__) {}
        }
    }
    return worker;
}

function finalizeEngine(modelId) {
    if (RT.engineInitTimer) { clearTimeout(RT.engineInitTimer); RT.engineInitTimer = null; }
    state.engineLoadingInProgress = false;
    state._loadedModelId = modelId;
    state._awaitingInitModelId = modelId;
    state._awaitingInitStage = "uci";
    state._loadedVariantKey = "";
    state._availableEngineOptions = new Set();
    state._availableUciVariants = new Set();
    const initFmt = getEngineById(modelId).format;
    const initTimeoutMs = (initFmt === "sfweb" || initFmt === "sfweb_st") ? 60000 : 30000;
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
            setEngineStatus("error", `Engine initialization timed out (${Math.round(initTimeoutMs / 1000)}s). Please click Re-download.`);
            updateUI();
        }
    }, initTimeoutMs);
    if (!state.localEngine) return;
    state.localEngine.postMessage("uci");
    updateUI();
}

function getEffectiveLocalModelId() {
    const selId = settings.localModelId || "sf19_lite";
    const m = getEngineById(selId);
    if (state._wasmBlockedByCsp && (m.format === "wasm" || m.format === "sfweb" || m.format === "sfweb_st") && !m.isFairy) return "sf19_asm";
    if (m.requiresIsolation && !m.isFairy) {
        const { isWasmThreadsSupported, isWasmSimdSupported } = require("../core/config.js");
        if (!isWasmThreadsSupported() || !isWasmSimdSupported()) return "sf19_lite";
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
    state._hmReqId = null;
    state._hmSentFen = null;
    state._hmTimeoutCount = 0;
    state._fowReqId = null;
    state._fowSentKey = "";
    state._lastFogSentKey = "";
    state._lastFogBestKey = "";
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
        if (!state._cspSwitchAttempted && (curM.format === "wasm" || curM.format === "sfweb" || curM.format === "sfweb_st") && !curM.isFairy && settings.engineMode === "local") {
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
                if (badM.format === "sfweb" || badM.format === "sfweb_st") deleteCache(db, badM.nnueCacheKey || (badM.cacheKey + "_nnue"));
                if (badM.workerUrl) deleteCache(db, badM.cacheKey + "_worker_js");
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
    buildFairyEngine,
    buildStockfishWebEngine,
    buildStockfishWebSingleEngine,
    isWasmCspError,
    buildAsmJsEngine,
    finalizeEngine,
    getEffectiveLocalModelId,
    recoverLocalEngineCrash,
    onEngineWorkerError
});
