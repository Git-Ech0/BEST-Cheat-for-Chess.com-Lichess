// ============================================================================
// BEST Cheat for Chess.com & Lichess v19.5.5 — 08-engines.js
// WASM/ASM Engine Core, IndexedDB Downloader, Maia-3 ONNX Runtime & SF19 Grader
// Generated from src/ by scripts/build.mjs (unminified, readable source).
// ============================================================================
(function () {
    "use strict";

    const __BC = (typeof globalThis !== "undefined" ? globalThis : window).__BEST_CHESS_MODULES__;
    if (!__BC) throw new Error("[BestChess] Module registry not initialized (load 01-core.js first).");

    // --- module: engines/engine-core.js ---
    __BC.define("engines/engine-core.js", function (module, exports, require) {
        const { RT } = require("core/runtime.js");
        const { getEngineById } = require("engines/registry.js");
        const { state, settings } = require("core/state.js");
        const { sfDbg, isSafariOrWebKit, isIosDevice, isMobileDevice, isHumanModeActive, getActiveDepth, detectActiveVariant, resolveUciVariantName, getActiveGame } = require("core/config.js");
        const { getRawBoardFEN, sanitizeFEN } = require("chess/board-fen.js");
        const openCache = (...args) => require("engines/cache-download.js").openCache(...args);
        const deleteCache = (...args) => require("engines/cache-download.js").deleteCache(...args);
        const loadLocalEngine = (...args) => require("engines/loader.js").loadLocalEngine(...args);
        const getActiveModelTitle = (...args) => require("analysis/dispatch.js").getActiveModelTitle(...args);
        const formatMoveResult = (...args) => require("analysis/dispatch.js").formatMoveResult(...args);
        const formatLiveResult = (...args) => require("analysis/dispatch.js").formatLiveResult(...args);
        const handleError = (...args) => require("analysis/dispatch.js").handleError(...args);
        const updateLocalSettingsUI = (...args) => require("ui/theme.js").updateLocalSettingsUI(...args);
        const updateUI = (...args) => require("ui/update-ui.js").updateUI(...args);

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
                const { isWasmThreadsSupported, isWasmSimdSupported } = require("core/config.js");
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
    });

    // --- module: engines/cache-download.js ---
    __BC.define("engines/cache-download.js", function (module, exports, require) {
        const { state, settings } = require("core/state.js");
        const { _pageWin, sfDbg, isIosDevice } = require("core/config.js");
        const getActiveModelTitle = (...args) => require("analysis/dispatch.js").getActiveModelTitle(...args);
        const formatMoveResult = (...args) => require("analysis/dispatch.js").formatMoveResult(...args);
        const formatLiveResult = (...args) => require("analysis/dispatch.js").formatLiveResult(...args);
        const updateUI = (...args) => require("ui/update-ui.js").updateUI(...args);

        // --- CACHE HELPERS ---
        const CACHE_META_PREFIX = "meta_v1_";
        const MAIA3_RUNTIME_KEY = "maia3_js_bundle_v020_ort1220_r5";
        const OBSCURO_RUNTIME_KEY = "obscuro_fow_bundle_v2";
        let _cachedDb = null;
        let _openInFlight = false;
        let _openWaiters = [];
        const _storageInfoCache = new Map();

        function invalidateStorageCache() {
            _storageInfoCache.clear();
        }

        function resetCachedDb() {
            if (_cachedDb) {
                try { _cachedDb.close(); } catch (_) {}
                _cachedDb = null;
            }
        }

        function isStaleIdbError(err) {
            const name = String(err?.name || "");
            const msg = String(err?.message || err || "");
            return /InvalidStateError|UnknownError|TransactionInactiveError/i.test(name) ||
                /connection|closed|server lost|database is closing/i.test(msg);
        }

        function isQuotaIdbError(err) {
            const name = String(err?.name || "");
            const msg = String(err?.message || err || "");
            return /QuotaExceededError/i.test(name) || /quota|no space|storage limit|disk full/i.test(msg);
        }

        function toExactArrayBuffer(data) {
            if (!data) return null;
            if (data instanceof ArrayBuffer) return data;
            if (Object.prototype.toString.call(data) === "[object ArrayBuffer]") {
                try { return new Uint8Array(data).slice().buffer; } catch (_) {}
            }
            if (ArrayBuffer.isView(data)) {
                return (data.byteOffset === 0 && data.byteLength === data.buffer.byteLength)
                    ? data.buffer
                    : data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
            }
            return null;
        }

        function requestPersistentStorageOnce() {
            if (state._persistStorageRequested) return;
            state._persistStorageRequested = true;
            try {
                if (typeof navigator !== "undefined" && navigator.storage && typeof navigator.storage.persist === "function") {
                    Promise.resolve(navigator.storage.persist()).catch(() => {});
                }
            } catch (_) {}
        }

        function computePayloadByteLength(data) {
            if (!data) return 0;
            if (typeof data === "string") return data.length;
            if (typeof data.byteLength === "number") return data.byteLength;
            if (typeof data.size === "number") return data.size;
            if (typeof data.length === "number") return data.length;
            if (data.ortWasm) return computePayloadByteLength(data.ortWasm);
            return 0;
        }

        function isMetaTrackedKey(key) {
            return typeof key === "string" && key.length > 0 && !key.startsWith(CACHE_META_PREFIX) && !key.startsWith("dl_p_");
        }

        const ORT_WASM_BIN_KEY = "ort_wasm_1220_bin";
        const OPFS_DIR_NAME = "sfEngineCache";

        function _safeOpfsName(key) {
            return String(key || "").replace(/[^a-zA-Z0-9._-]/g, "_");
        }
        async function _getOpfsDir() {
            try {
                if (typeof navigator === "undefined" || !navigator.storage || typeof navigator.storage.getDirectory !== "function") return null;
                const root = await navigator.storage.getDirectory();
                if (!root || typeof root.getDirectoryHandle !== "function") return null;
                return await root.getDirectoryHandle(OPFS_DIR_NAME, { create: true });
            } catch (_) {
                return null;
            }
        }
        async function _opfsWriteBinary(key, ab) {
            const dir = await _getOpfsDir();
            if (!dir) return { ok: false, error: "OPFS unavailable", errorName: "NotSupportedError", quota: false };
            try {
                const fh = await dir.getFileHandle(_safeOpfsName(key), { create: true });
                if (typeof fh.createWritable !== "function") return { ok: false, error: "OPFS writable unavailable", errorName: "NotSupportedError", quota: false };
                const wr = await fh.createWritable();
                await wr.write(ab);
                await wr.close();
                return { ok: true, error: "", errorName: "", quota: false };
            } catch (err) {
                return { ok: false, error: err?.message || String(err || "OPFS write failed"), errorName: err?.name || "Error", quota: isQuotaIdbError(err) };
            }
        }
        async function _opfsReadBinary(key) {
            const dir = await _getOpfsDir();
            if (!dir) return null;
            try {
                const fh = await dir.getFileHandle(_safeOpfsName(key), { create: false });
                const file = await fh.getFile();
                if (!file || !file.size) return null;
                return await file.arrayBuffer();
            } catch (_) {
                return null;
            }
        }
        async function _opfsHasFile(key) {
            const dir = await _getOpfsDir();
            if (!dir) return 0;
            try {
                const fh = await dir.getFileHandle(_safeOpfsName(key), { create: false });
                const file = await fh.getFile();
                return file?.size || 0;
            } catch (_) {
                return 0;
            }
        }
        async function _opfsDeleteFile(key) {
            const dir = await _getOpfsDir();
            if (!dir) return;
            try { await dir.removeEntry(_safeOpfsName(key)); } catch (_) {}
        }

        function _idbPutSingle(db, key, val, _retried = false) {
            return new Promise((resolve) => {
                let settled = false;
                const done = (r) => { if (!settled) { settled = true; resolve(r); } };
                const fail = (err) => {
                    if (!_retried && isStaleIdbError(err)) {
                        openCache((_, freshDb) => {
                            if (freshDb) _idbPutSingle(freshDb, key, val, true).then(done);
                            else done({ ok: false, error: err?.message || String(err || "IDB reopen failed"), errorName: err?.name || "UnknownError", quota: false, db });
                        }, { forceReopen: true });
                        return;
                    }
                    done({ ok: false, error: err?.message || String(err || "IDB write error"), errorName: err?.name || "Error", quota: isQuotaIdbError(err), db });
                };
                try {
                    const tx = db.transaction("engines", "readwrite");
                    let lastErr = null;
                    tx.oncomplete = () => done({ ok: true, error: "", errorName: "", quota: false, db });
                    tx.onerror = () => { lastErr = tx.error || lastErr; fail(lastErr); };
                    tx.onabort = () => { lastErr = tx.error || lastErr; fail(lastErr); };
                    const req = tx.objectStore("engines").put(val, key);
                    if (req) req.onerror = () => { lastErr = req.error || lastErr; };
                } catch (e) {
                    fail(e);
                }
            });
        }
        function _idbCleanupOrphanChunks(db, key, prevCount, keepCount = 0) {
            if (!db || !prevCount || prevCount <= keepCount) return Promise.resolve();
            return new Promise((resolve) => {
                let done = false;
                const fin = () => { if (!done) { done = true; resolve(); } };
                try {
                    const tx = db.transaction("engines", "readwrite");
                    const store = tx.objectStore("engines");
                    for (let i = keepCount; i < prevCount; i++) store.delete(`idb_c_${key}_${i}`);
                    tx.oncomplete = fin;
                    tx.onerror = fin;
                    tx.onabort = fin;
                } catch (_) { fin(); }
            });
        }
        function _idbGetSingle(db, key, _retried = false) {
            return new Promise((resolve) => {
                const retry = (err) => {
                    if (!_retried && isStaleIdbError(err)) {
                        openCache((_, freshDb) => {
                            if (freshDb) _idbGetSingle(freshDb, key, true).then(resolve);
                            else resolve(null);
                        }, { forceReopen: true });
                        return;
                    }
                    resolve(null);
                };
                try {
                    const req = db.transaction("engines", "readonly").objectStore("engines").get(key);
                    req.onsuccess = (e) => resolve(e.target.result ?? null);
                    req.onerror = () => retry(req.error);
                } catch (e) { retry(e); }
            });
        }
        function _idbDeleteChunks(db, key, count) {
            if (!db || !count) return Promise.resolve();
            return new Promise((resolve) => {
                let done = false;
                const fin = () => { if (!done) { done = true; resolve(); } };
                try {
                    const tx = db.transaction("engines", "readwrite");
                    const store = tx.objectStore("engines");
                    for (let i = 0; i < count; i++) store.delete(`idb_c_${key}_${i}`);
                    tx.oncomplete = fin;
                    tx.onerror = fin;
                    tx.onabort = fin;
                } catch (_) { fin(); }
            });
        }
        async function _writeChunkedIdb(db, key, ab) {
            let curDb = db;
            const prevRec = await _idbGetSingle(curDb, key);
            const prevCount = (prevRec && typeof prevRec === "object" && prevRec.__sfChunked && prevRec.count > 0) ? prevRec.count : 0;
            const view = new Uint8Array(ab);
            const chunkSize = isIosDevice() ? (2 * 1024 * 1024) : (4 * 1024 * 1024);
            const count = Math.ceil(view.byteLength / chunkSize);
            for (let i = 0; i < count; i++) {
                const start = i * chunkSize;
                const end = Math.min(view.byteLength, start + chunkSize);
                const sliceBuf = view.slice(start, end).buffer;
                const res = await _idbPutSingle(curDb, `idb_c_${key}_${i}`, sliceBuf);
                if (res.db) curDb = res.db;
                if (!res.ok) {
                    await _idbDeleteChunks(curDb, key, i);
                    return res;
                }
            }
            const ptr = { __sfChunked: true, count, totalBytes: view.byteLength };
            const metaOk = await _idbPutSingle(curDb, key, ptr);
            if (metaOk.db) curDb = metaOk.db;
            if (!metaOk.ok) {
                await _idbDeleteChunks(curDb, key, count);
                return metaOk;
            }
            if (prevCount > count) {
                await _idbCleanupOrphanChunks(curDb, key, prevCount, count);
            }
            if (isMetaTrackedKey(key)) {
                await _idbPutSingle(curDb, CACHE_META_PREFIX + key, { exists: true, bytes: view.byteLength, chunked: true });
            }
            return { ok: true, error: "", errorName: "", quota: false };
        }

        function buildCacheMeta(key, data) {
            if (key === MAIA3_RUNTIME_KEY) {
                const wasmBytes = data?.hasOrtWasmSep ? (Number(data.ortWasmBytes) || 0) : computePayloadByteLength(data?.ortWasm);
                const hasRaw = Boolean(data?.modules && data?.ortMjs && data.ortMjs.length > 1000);
                const hasCjs = Boolean(data?.cjsModules && data?.cjsOrtMjs && data.cjsOrtMjs.length > 1000);
                const hasBundle = Boolean(data && data.entryUrl && data.ortEntryUrl && (hasRaw || hasCjs) && wasmBytes > 100000);
                return { exists: true, bytes: wasmBytes, hasBundle, hasOrtWasmSep: Boolean(data?.hasOrtWasmSep) };
            }
            if (data && typeof data === "object" && (data.__sfStore === "opfs" || data.__sfChunked)) {
                return { exists: true, bytes: Number(data.totalBytes ?? data.bytes) || 0 };
            }
            return { exists: true, bytes: computePayloadByteLength(data) };
        }

        function recordCacheMeta(db, key, data) {
            if (!db || !isMetaTrackedKey(key) || data == null) return;
            try {
                const tx = db.transaction("engines", "readwrite");
                tx.objectStore("engines").put(buildCacheMeta(key, data), CACHE_META_PREFIX + key);
            } catch (_) {}
        }

        function openCache(cb, opts = {}) {
            if (opts?.forceReopen) {
                resetCachedDb();
            } else if (_cachedDb) {
                cb(null, _cachedDb);
                return;
            }
            _openWaiters.push(cb);
            if (_openInFlight) return;
            _openInFlight = true;
            requestPersistentStorageOnce();
            const flush = (err, db) => {
                _openInFlight = false;
                const waiters = _openWaiters;
                _openWaiters = [];
                for (const fn of waiters) {
                    try { fn(err, db); } catch (_) {}
                }
            };
            try {
                if (typeof indexedDB === "undefined" || !indexedDB?.open) {
                    flush(new Error("IndexedDB unavailable"), null);
                    return;
                }
                const dbReq = indexedDB.open("sfEngineCache", 4);
                dbReq.onupgradeneeded = (e) => {
                    const db = e.target.result;
                    if (!db.objectStoreNames.contains("engines")) db.createObjectStore("engines");
                };
                dbReq.onsuccess = (e) => {
                    const db = e.target.result;
                    _cachedDb = db;
                    try {
                        db.onclose = () => { if (_cachedDb === db) _cachedDb = null; };
                        db.onversionchange = () => {
                            try { db.close(); } catch (_) {}
                            if (_cachedDb === db) _cachedDb = null;
                        };
                    } catch (_) {}
                    cleanupStalePartialChunks(db);
                    flush(null, db);
                };
                dbReq.onerror = () => flush(new Error("IndexedDB open failed"), null);
                dbReq.onblocked = () => flush(new Error("IndexedDB open blocked"), null);
            } catch (err) {
                flush(err || new Error("IndexedDB open failed"), null);
            }
        }

        function readCache(db, key, cb, _retried = false) {
            const t0 = state._sfDebug ? performance.now() : 0;
            const isBinaryEngineKey = typeof key === "string" && (key.endsWith("_onnx") || key.endsWith("_wasm") || key.endsWith("_nnue") || key === ORT_WASM_BIN_KEY);
            const finishRead = (res) => {
                if (state._sfDebug) {
                    sfDbg("IDB_READ", {
                        key,
                        bytes: computePayloadByteLength(res),
                        ms: Math.round((performance.now() - t0) * 10) / 10
                    });
                }
                cb(null, res);
            };
            const unwrapPointer = (res) => {
                if (res && typeof res === "object" && res.__sfStore === "opfs") {
                    _opfsReadBinary(key).then((ab) => finishRead(ab || null)).catch(() => finishRead(null));
                    return true;
                }
                if (res && typeof res === "object" && res.__sfChunked && res.count > 0 && res.totalBytes > 0) {
                    (async () => {
                        try {
                            const out = new Uint8Array(res.totalBytes);
                            let off = 0;
                            for (let i = 0; i < res.count; i++) {
                                const part = await _idbGetSingle(db, `idb_c_${key}_${i}`);
                                const pBuf = toExactArrayBuffer(part);
                                if (!pBuf) { finishRead(null); return; }
                                const pView = new Uint8Array(pBuf);
                                if (off + pView.byteLength > out.byteLength) { finishRead(null); return; }
                                out.set(pView, off);
                                off += pView.byteLength;
                            }
                            finishRead(off === res.totalBytes ? out.buffer : null);
                        } catch (_) {
                            finishRead(null);
                        }
                    })();
                    return true;
                }
                return false;
            };
            try {
                const req = db.transaction("engines", "readonly").objectStore("engines").get(key);
                req.onsuccess = (e) => {
                    const res = e.target.result || null;
                    if (unwrapPointer(res)) return;
                    if (!res && isBinaryEngineKey) {
                        _opfsReadBinary(key).then((ab) => finishRead(ab || null)).catch(() => finishRead(null));
                        return;
                    }
                    finishRead(res);
                };
                req.onerror = () => {
                    if (!_retried && isStaleIdbError(req.error)) {
                        openCache((_, freshDb) => {
                            if (freshDb) readCache(freshDb, key, cb, true);
                            else cb(null, null);
                        }, { forceReopen: true });
                        return;
                    }
                    if (isBinaryEngineKey) {
                        _opfsReadBinary(key).then((ab) => finishRead(ab || null)).catch(() => finishRead(null));
                        return;
                    }
                    cb(null, null);
                };
            } catch (e) {
                if (!_retried && isStaleIdbError(e)) {
                    openCache((_, freshDb) => {
                        if (freshDb) readCache(freshDb, key, cb, true);
                        else cb(null, null);
                    }, { forceReopen: true });
                    return;
                }
                if (isBinaryEngineKey) {
                    _opfsReadBinary(key).then((ab) => finishRead(ab || null)).catch(() => finishRead(null));
                    return;
                }
                cb(null, null);
            }
        }

        function hasCacheKey(db, key, cb, _retried = false) {
            try {
                const store = db.transaction("engines", "readonly").objectStore("engines");
                if (typeof store.getKey === "function") {
                    const req = store.getKey(key);
                    req.onsuccess = (e) => cb(e.target.result !== undefined, false);
                    req.onerror = () => {
                        if (!_retried && isStaleIdbError(req.error)) {
                            openCache((_, freshDb) => {
                                if (freshDb) hasCacheKey(freshDb, key, cb, true);
                                else cb(false, true);
                            }, { forceReopen: true });
                            return;
                        }
                        cb(false, true);
                    };
                    return;
                }
            } catch (e) {
                if (!_retried && isStaleIdbError(e)) {
                    openCache((_, freshDb) => {
                        if (freshDb) hasCacheKey(freshDb, key, cb, true);
                        else cb(false, true);
                    }, { forceReopen: true });
                    return;
                }
                cb(false, true);
                return;
            }
            readCache(db, key, (_, data) => cb(Boolean(data), false));
        }

        function writeCache(db, key, data, cb = null, _retried = false) {
            invalidateStorageCache();
            let settled = false;
            const finish = (res) => {
                if (settled) return;
                settled = true;
                if (typeof cb === "function") cb(res);
            };
            const isCrossRealmAb = data != null && typeof data === "object" && Object.prototype.toString.call(data) === "[object ArrayBuffer]";
            const storedVal = (ArrayBuffer.isView(data) || data instanceof ArrayBuffer || isCrossRealmAb) ? (toExactArrayBuffer(data) || data) : data;
            const isBinaryBuf = storedVal instanceof ArrayBuffer || (storedVal != null && typeof storedVal === "object" && Object.prototype.toString.call(storedVal) === "[object ArrayBuffer]");
            const byteLen = isBinaryBuf ? (storedVal.byteLength || 0) : 0;
            const isLargeBin = isBinaryBuf && byteLen > (isIosDevice() ? (2 * 1024 * 1024) : (4 * 1024 * 1024));
            const persistLargeBinary = async (fallbackErr = null) => {
                // Tier 1: Origin Private File System (zero structured-clone RAM doubling on iOS Safari 15.2+).
                if (typeof navigator !== "undefined" && navigator.storage && typeof navigator.storage.getDirectory === "function") {
                    const opfsRes = await _opfsWriteBinary(key, storedVal);
                    if (opfsRes.ok) {
                        if (db) {
                            const prevRec = await _idbGetSingle(db, key);
                            const prevCount = (prevRec && typeof prevRec === "object" && prevRec.__sfChunked && prevRec.count > 0) ? prevRec.count : 0;
                            const ptr = { __sfStore: "opfs", bytes: byteLen };
                            const pRes = await _idbPutSingle(db, key, ptr);
                            if (!pRes.ok) {
                                finish(pRes);
                                return;
                            }
                            const useDb = pRes.db || db;
                            if (prevCount > 0) await _idbCleanupOrphanChunks(useDb, key, prevCount, 0);
                            if (isMetaTrackedKey(key)) {
                                await _idbPutSingle(useDb, CACHE_META_PREFIX + key, { exists: true, bytes: byteLen, opfs: true });
                            }
                        }
                        finish({ ok: true, error: "", errorName: "", quota: false, backend: "opfs" });
                        return;
                    }
                }
                // Tier 2: Chunked IndexedDB (2MB slices on iOS / 4MB desktop) to bypass WebKit single-value IPC limits.
                if (db) {
                    const chRes = await _writeChunkedIdb(db, key, storedVal);
                    if (chRes.ok) {
                        finish({ ok: true, error: "", errorName: "", quota: false, backend: "idb_chunked" });
                        return;
                    }
                    finish(chRes);
                    return;
                }
                const err = fallbackErr || new Error("Persistent storage unavailable");
                finish({ ok: false, error: err?.message || String(err), errorName: err?.name || "Error", quota: isQuotaIdbError(err) });
            };
            if (isLargeBin) {
                persistLargeBinary();
                return;
            }
            const handleFailure = (err) => {
                if (!_retried && isStaleIdbError(err)) {
                    openCache((_, freshDb) => {
                        if (freshDb) writeCache(freshDb, key, data, cb, true);
                        else finish({ ok: false, error: err?.message || String(err || "IndexedDB reopen failed"), errorName: err?.name || "UnknownError", quota: false });
                    }, { forceReopen: true });
                    return;
                }
                const quota = isQuotaIdbError(err);
                if (!quota && isBinaryBuf && byteLen > 512 * 1024) {
                    persistLargeBinary(err);
                    return;
                }
                try { console.warn("[BestChess] IndexedDB write failed for", key, err?.name || err || ""); } catch (_) {}
                finish({ ok: false, error: err?.message || String(err || "IndexedDB write failed"), errorName: err?.name || "Error", quota });
            };
            const writeDirect = (prevCount) => {
                try {
                    const tx = db.transaction("engines", "readwrite");
                    let lastErr = null;
                    tx.oncomplete = () => {
                        if (prevCount > 0) _idbCleanupOrphanChunks(db, key, prevCount, 0).finally(() => finish({ ok: true, error: "", errorName: "", quota: false }));
                        else finish({ ok: true, error: "", errorName: "", quota: false });
                    };
                    tx.onerror = () => { lastErr = tx.error || lastErr; handleFailure(lastErr || new Error("IndexedDB write error")); };
                    tx.onabort = () => { lastErr = tx.error || lastErr; handleFailure(lastErr || new Error("IndexedDB write aborted")); };
                    const store = tx.objectStore("engines");
                    const req = store.put(storedVal, key);
                    if (req) req.onerror = () => { lastErr = req.error || lastErr; };
                    if (isMetaTrackedKey(key)) {
                        store.put(buildCacheMeta(key, storedVal), CACHE_META_PREFIX + key);
                    }
                } catch (e) {
                    handleFailure(e);
                }
            };
            if (isBinaryBuf) {
                try {
                    const gReq = db.transaction("engines", "readonly").objectStore("engines").get(key);
                    gReq.onsuccess = (ev) => {
                        const prev = ev.target.result;
                        const pc = (prev && typeof prev === "object" && prev.__sfChunked && prev.count > 0) ? prev.count : 0;
                        writeDirect(pc);
                    };
                    gReq.onerror = () => writeDirect(0);
                    return;
                } catch (_) {}
            }
            writeDirect(0);
        }

        function deleteCache(db, key, cb, _retried = false) {
            invalidateStorageCache();
            try { _opfsDeleteFile(key); } catch (_) {}
            const doDelete = (cur) => {
                try {
                    const chunkCount = (cur && typeof cur === "object" && cur.__sfChunked && cur.count > 0) ? cur.count : 0;
                    const tx = db.transaction("engines", "readwrite");
                    const store = tx.objectStore("engines");
                    const req = store.delete(key);
                    for (let i = 0; i < chunkCount; i++) {
                        try { store.delete(`idb_c_${key}_${i}`); } catch (_) {}
                    }
                    if (isMetaTrackedKey(key)) {
                        try { store.delete(CACHE_META_PREFIX + key); } catch (_) {}
                    }
                    tx.oncomplete = () => cb && cb();
                    tx.onerror = () => cb && cb();
                    tx.onabort = () => cb && cb();
                    if (req) req.onerror = () => cb && cb();
                } catch (e) {
                    if (!_retried && isStaleIdbError(e)) {
                        openCache((_, freshDb) => {
                            if (freshDb) deleteCache(freshDb, key, cb, true);
                            else cb && cb();
                        }, { forceReopen: true });
                        return;
                    }
                    cb && cb();
                }
            };
            const retryDelete = (err) => {
                if (!_retried && isStaleIdbError(err)) {
                    openCache((_, freshDb) => {
                        if (freshDb) deleteCache(freshDb, key, cb, true);
                        else cb && cb();
                    }, { forceReopen: true });
                    return true;
                }
                return false;
            };
            try {
                const gReq = db.transaction("engines", "readonly").objectStore("engines").get(key);
                gReq.onsuccess = (ev) => doDelete(ev.target.result);
                gReq.onerror = () => { if (!retryDelete(gReq.error)) doDelete(null); };
            } catch (e) {
                if (!retryDelete(e)) doDelete(null);
            }
        }

        function inspectEntryMeta(db, key, cb) {
            const checkOpfsFallback = () => {
                if (typeof key === "string" && (key.endsWith("_onnx") || key.endsWith("_wasm") || key.endsWith("_nnue") || key === ORT_WASM_BIN_KEY)) {
                    _opfsHasFile(key).then((sz) => {
                        cb(sz > 0 ? { exists: true, bytes: sz, hasBundle: false } : { exists: false, bytes: 0, hasBundle: false });
                    }).catch(() => cb({ exists: false, bytes: 0, hasBundle: false }));
                    return;
                }
                cb({ exists: false, bytes: 0, hasBundle: false });
            };
            readCache(db, CACHE_META_PREFIX + key, (_, meta) => {
                if (meta && typeof meta === "object" && meta.exists === true && typeof meta.bytes === "number") {
                    hasCacheKey(db, key, (exists, errored) => {
                        if (exists) {
                            cb({ exists: true, bytes: meta.bytes, hasBundle: meta.hasBundle, hasOrtWasmSep: meta.hasOrtWasmSep });
                        } else if (errored) {
                            // Never purge metadata when IDB errored (e.g. iOS Safari suspended connection).
                            cb({ exists: false, bytes: 0, hasBundle: false });
                        } else {
                            try {
                                const tx = db.transaction("engines", "readwrite");
                                tx.objectStore("engines").delete(CACHE_META_PREFIX + key);
                            } catch (_) {}
                            checkOpfsFallback();
                        }
                    });
                    return;
                }
                readCache(db, key, (__, data) => {
                    if (!data) {
                        checkOpfsFallback();
                        return;
                    }
                    const built = buildCacheMeta(key, data);
                    recordCacheMeta(db, key, data);
                    cb(built);
                });
            });
        }

        function cleanupStalePartialChunks(db) {
            if (!db || state._partialsCleanedThisSession || typeof IDBKeyRange === "undefined") return;
            state._partialsCleanedThisSession = true;
            try {
                const tx = db.transaction("engines", "readwrite");
                const store = tx.objectStore("engines");
                if (typeof store.openCursor !== "function") return;
                const activeKeys = new Set();
                const cutoff = Date.now() - 12 * 60 * 60 * 1000;
                const metaReq = store.openCursor(IDBKeyRange.bound("dl_p_meta_", "dl_p_meta_\uffff"));
                metaReq.onsuccess = (ev) => {
                    const cur = ev.target.result;
                    if (cur) {
                        const key = String(cur.key || "");
                        const resumeKey = key.slice("dl_p_meta_".length);
                        const savedAt = cur.value?.savedAt || 0;
                        if (!savedAt || savedAt < cutoff) {
                            try { cur.delete(); } catch (_) {}
                        } else {
                            activeKeys.add(resumeKey);
                        }
                        cur.continue();
                        return;
                    }
                    const chunkReq = store.openCursor(IDBKeyRange.bound("dl_p_", "dl_p_\uffff"));
                    chunkReq.onsuccess = (ev2) => {
                        const c2 = ev2.target.result;
                        if (!c2) return;
                        const k2 = String(c2.key || "");
                        if (!k2.startsWith("dl_p_meta_")) {
                            let keep = false;
                            for (const ak of activeKeys) {
                                if (k2.startsWith(`dl_p_${ak}_`)) { keep = true; break; }
                            }
                            if (!keep) {
                                try { c2.delete(); } catch (_) {}
                            }
                        }
                        c2.continue();
                    };
                };
            } catch (_) {}
        }

        function deletePartialChunks(db, cacheKey, cb) {
            if (!db || !cacheKey) { cb && cb(); return; }
            const prefix = `dl_p_${cacheKey}_`;
            const metaKey = `dl_p_meta_${cacheKey}`;
            let done = false;
            const finish = () => { if (!done) { done = true; cb && cb(); } };
            try {
                const tx = db.transaction("engines", "readwrite");
                const store = tx.objectStore("engines");
                store.delete(metaKey);
                if (typeof IDBKeyRange !== "undefined" && typeof store.openCursor === "function") {
                    const req = store.openCursor(IDBKeyRange.bound(prefix, prefix + "\uffff"));
                    req.onsuccess = (ev) => {
                        const cur = ev.target.result;
                        if (cur) {
                            try { cur.delete(); } catch (_) {}
                            cur.continue();
                        }
                    };
                }
                tx.oncomplete = finish;
                tx.onerror = finish;
                tx.onabort = finish;
            } catch (_) { finish(); }
        }

        function formatTransferRate(bytesPerSec) {
            if (!bytesPerSec || !Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return "";
            if (bytesPerSec >= 1048576) return ` · ${(bytesPerSec / 1048576).toFixed(2)} MB/s`;
            return ` · ${Math.max(1, Math.round(bytesPerSec / 1024))} KB/s`;
        }

        // --- DOWNLOAD HELPERS ---
        // Userscript managers can return data from a different JavaScript realm,
        // typed-array views, or a Blob instead of this realm's ArrayBuffer.
        async function normalizeBinaryResponse(value) {
            if (value == null) return null;
            try {
                if (value instanceof ArrayBuffer) return value;
                const byteLength = Object.getOwnPropertyDescriptor(ArrayBuffer.prototype, "byteLength").get;
                try {
                    byteLength.call(value);
                    return new Uint8Array(value).slice().buffer;
                } catch (_) {}
                if (ArrayBuffer.isView(value)) {
                    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength).slice().buffer;
                }
                if (Object.prototype.toString.call(value) === "[object Blob]") {
                    if (typeof value.arrayBuffer === "function") {
                        return normalizeBinaryResponse(await value.arrayBuffer());
                    }
                    if (typeof FileReader === "function") {
                        const frBuf = await new Promise((resolve, reject) => {
                            const fr = new FileReader();
                            fr.onload = () => resolve(fr.result);
                            fr.onerror = () => reject(fr.error || new Error("Blob read failed"));
                            fr.readAsArrayBuffer(value);
                        });
                        return normalizeBinaryResponse(frBuf);
                    }
                }
                if (Array.isArray(value)) {
                    for (let i = 0; i < value.length; i++) {
                        const n = value[i];
                        if (!Number.isInteger(n) || n < 0 || n > 255) return null;
                    }
                    return Uint8Array.from(value).buffer;
                }
            } catch (_) {}
            return null;
        }

        function gmRequest(opts) {
            const gmFn = (typeof GM_xmlhttpRequest === "function")
                ? GM_xmlhttpRequest
                : ((typeof GM !== "undefined" && typeof GM.xmlHttpRequest === "function") ? GM.xmlHttpRequest.bind(GM) : null);
            if (gmFn) {
                let aborted = false;
                let settledCb = false;
                let rawHandle = null;
                const wrappedOpts = {
                    ...opts,
                    onload: (r) => {
                        if (settledCb || aborted) return;
                        settledCb = true;
                        if (opts.responseType !== "arraybuffer" || !r || r.status < 200 || r.status >= 400) {
                            opts.onload?.(r);
                            return;
                        }
                        // Do not access responseText for binary XHRs (some clients throw).
                        let raw;
                        try { raw = r.response; } catch (_) {}
                        normalizeBinaryResponse(raw).then(buf => {
                            if (aborted) return;
                            opts.onload?.({
                                status: r.status,
                                statusText: r.statusText,
                                responseHeaders: r.responseHeaders,
                                finalUrl: r.finalUrl,
                                response: buf,
                                binaryBodyType: raw == null ? "missing" : typeof raw === "string" ? "string" : Object.prototype.toString.call(raw)
                            });
                        });
                    },
                    onerror: (e) => { if (!settledCb && !aborted) { settledCb = true; opts.onerror?.(e); } },
                    ontimeout: () => { if (!settledCb && !aborted) { settledCb = true; opts.ontimeout?.(); } }
                };
                try {
                    const res = gmFn(wrappedOpts);
                    if (res && typeof res.abort === "function") rawHandle = res;
                    // Promise-only implementations may never invoke the callbacks.
                    if (res && typeof res.then === "function") {
                        Promise.resolve(res).then(r => { if (r != null) wrappedOpts.onload(r); }, wrappedOpts.onerror);
                    }
                } catch (err) {
                    setTimeout(() => {
                        if (!aborted && !settledCb) {
                            settledCb = true;
                            opts.onerror?.(err);
                        }
                    }, 0);
                }
                return {
                    abort: () => {
                        aborted = true;
                        try { rawHandle?.abort?.(); } catch (_) {}
                    }
                };
            }

            const ctrl = typeof AbortController === "function" ? new AbortController() : null;
            let aborted = false;
            let timedOut = false;
            let timer = null;
            if (opts.timeout && opts.timeout > 0) {
                timer = setTimeout(() => {
                    timedOut = true;
                    try { ctrl?.abort(); } catch (_) {}
                    if (!aborted && typeof opts.ontimeout === "function") opts.ontimeout();
                }, opts.timeout);
            }

            const doFetch = (typeof window !== "undefined" ? window.fetch : null) || _pageWin.fetch;
            if (typeof doFetch !== "function") {
                clearTimeout(timer);
                setTimeout(() => { if (!aborted && typeof opts.onerror === "function") opts.onerror(new Error("No HTTP client available")); }, 0);
                return { abort: () => { aborted = true; } };
            }

            const fOpts = {
                method: opts.method || "GET",
                headers: opts.headers || undefined,
                body: opts.data !== undefined ? opts.data : undefined,
                signal: ctrl ? ctrl.signal : undefined
            };

            doFetch(opts.url, fOpts).then(async (resp) => {
                if (aborted || timedOut) return;
                let hdrText = "";
                try {
                    const pairs = [];
                    resp.headers?.forEach((v, k) => pairs.push(`${k}: ${v}`));
                    hdrText = pairs.join("\r\n");
                } catch (_) {}

                if (opts.responseType === "stream") {
                    clearTimeout(timer);
                    const streamObj = { readyState: 2, status: resp.status, responseHeaders: hdrText, response: resp.body || null };
                    if (typeof opts.onloadstart === "function") opts.onloadstart(streamObj);
                    if (typeof opts.onreadystatechange === "function") opts.onreadystatechange(streamObj);
                    if (!resp.body && typeof opts.onreadystatechange === "function") {
                        opts.onreadystatechange({ ...streamObj, readyState: 4 });
                    }
                    return;
                }

                if (opts.responseType === "arraybuffer") {
                    let buf;
                    if (typeof opts.onprogress === "function" && resp.body && typeof resp.body.getReader === "function") {
                        const total = parseInt(resp.headers?.get("content-length") || "0", 10) || 0;
                        const reader = resp.body.getReader();
                        const chunks = [];
                        let loaded = 0;
                        while (true) {
                            const { done, value } = await reader.read();
                            if (done) break;
                            if (aborted || timedOut) { try { reader.cancel(); } catch (_) {} return; }
                            if (value) {
                                chunks.push(value);
                                loaded += value.byteLength;
                                opts.onprogress({ lengthComputable: total > 0, loaded, total });
                            }
                        }
                        const joined = new Uint8Array(loaded);
                        let off = 0;
                        for (const c of chunks) { joined.set(c, off); off += c.byteLength; }
                        buf = joined.buffer;
                    } else {
                        buf = await resp.arrayBuffer();
                    }
                    clearTimeout(timer);
                    if (aborted || timedOut) return;
                    if (typeof opts.onload === "function") {
                        opts.onload({ status: resp.status, responseHeaders: hdrText, response: buf, responseText: "" });
                    }
                    return;
                }

                let txt;
                if (typeof opts.onprogress === "function" && resp.body && typeof resp.body.getReader === "function") {
                    const total = parseInt(resp.headers?.get("content-length") || "0", 10) || 0;
                    const reader = resp.body.getReader();
                    const dec = new TextDecoder();
                    let loaded = 0;
                    txt = "";
                    while (true) {
                        const { done, value } = await reader.read();
                        if (done) break;
                        if (aborted || timedOut) { try { reader.cancel(); } catch (_) {} return; }
                        if (value) {
                            loaded += value.byteLength;
                            txt += dec.decode(value, { stream: true });
                            opts.onprogress({ lengthComputable: total > 0, loaded, total });
                        }
                    }
                    txt += dec.decode();
                } else {
                    txt = await resp.text();
                }
                clearTimeout(timer);
                if (aborted || timedOut) return;
                if (typeof opts.onload === "function") {
                    opts.onload({ status: resp.status, responseHeaders: hdrText, responseText: txt, response: txt });
                }
            }).catch((err) => {
                clearTimeout(timer);
                if (aborted || timedOut) return;
                if (typeof opts.onerror === "function") opts.onerror(err);
            });

            return {
                abort: () => {
                    aborted = true;
                    clearTimeout(timer);
                    try { ctrl?.abort(); } catch (_) {}
                }
            };
        }

        function getLocalServerUrls(origUrl, aliasNames = []) {
            const rawBase = String(settings.localServerUrl || "").trim().replace(/\/+$/, "");
            if (!rawBase || !/^https?:\/\//i.test(rawBase)) return [];
            const base = rawBase;
            const out = [];
            const add = (name) => {
                if (!name) return;
                const u = `${base}/${encodeURIComponent(name).replace(/%2F/gi, "/")}`;
                if (!out.includes(u)) out.push(u);
            };
            const file = String(origUrl || "").split("?")[0].split("/").pop();
            add(file);
            for (const a of aliasNames) add(a);
            return out;
        }

        function probeLocalServerOnce(url, isBinary, timeoutMs = 1800) {
            return new Promise((resolve) => {
                let done = false;
                const finish = (val) => { if (!done) { done = true; resolve(val); } };
                try {
                    gmRequest({
                        method: "GET",
                        url,
                        responseType: isBinary ? "arraybuffer" : undefined,
                        timeout: timeoutMs,
                        onload: (r) => {
                            if (r.status < 200 || r.status >= 400) { finish(null); return; }
                            if (isBinary) {
                                if (!(r.response instanceof ArrayBuffer) || !r.response.byteLength) { finish(null); return; }
                                const bytes = new Uint8Array(r.response);
                                if (!isValidBinaryPayload(bytes, url)) { finish(null); return; }
                                finish(bytes);
                            } else {
                                const txt = typeof r.responseText === "string" ? r.responseText : "";
                                if (!txt.length || /^\s*(?:<!doctype\s+html|<html|<head|<body)/i.test(txt)) { finish(null); return; }
                                finish(txt);
                            }
                        },
                        onerror: () => finish(null),
                        ontimeout: () => finish(null)
                    });
                } catch (_) { finish(null); }
            });
        }

        function getCdnMirrorUrls(url) {
            const out = [];
            const add = (u) => { if (u && !out.includes(u)) out.push(u); };
            const sf19GhBase = "https://github.com/nmrugg/stockfish.js/releases/download/v19.0.1/";
            if (url.startsWith(sf19GhBase)) {
                const fname = url.slice(sf19GhBase.length);
                add(url);
                add(`https://unpkg.com/stockfish@19.0.1/bin/${fname}`);
                if (!fname.includes("-single.")) add(`https://esm.sh/stockfish@19.0.1/bin/${fname}`);
            } else if (url.startsWith("https://unpkg.com/")) {
                const rest = url.slice("https://unpkg.com/".length);
                const jsdUrl = "https://cdn.jsdelivr.net/npm/" + rest;
                if (rest.startsWith("stockfish@19.0.1/bin/")) {
                    const fname = rest.slice("stockfish@19.0.1/bin/".length);
                    add(sf19GhBase + fname);
                    add(url);
                    if (!fname.includes("-single.")) add(`https://esm.sh/${rest}`);
                } else if (url.includes("stockfish@18.") || url.includes("stockfish@17.") || url.includes("stockfish@19.")) {
                    add(url);
                    if (url.includes("stockfish@18.0.8/") || url.includes("stockfish@17.1.0/") || (url.includes("stockfish@19.") && !url.includes("-single."))) {
                        add("https://esm.sh/" + rest);
                    }
                } else {
                    add(jsdUrl);
                    add("https://fastly.jsdelivr.net/npm/" + rest);
                    add(url);
                }
            } else if (url.startsWith("https://cdn.jsdelivr.net/npm/")) {
                const rest = url.slice("https://cdn.jsdelivr.net/npm/".length);
                add(url);
                if (rest === "maia3-js@0.2.0/models/maia3_5m.onnx") {
                    add("https://huggingface.co/cemoss17/maia3-onnx/resolve/main/maia3_5m.onnx");
                    add("https://fastly.jsdelivr.net/npm/" + rest);
                } else if (!url.includes("stockfish@18.") && !url.includes("stockfish@17.") && !url.includes("stockfish@19.")) {
                    add("https://fastly.jsdelivr.net/npm/" + rest);
                    add("https://gcore.jsdelivr.net/npm/" + rest);
                    add("https://unpkg.com/" + rest);
                }
            } else if (url.includes("huggingface.co/")) {
                if (url.includes("maia3_5m.onnx")) {
                    add("https://cdn.jsdelivr.net/npm/maia3-js@0.2.0/models/maia3_5m.onnx");
                    add(url);
                } else {
                    add(url);
                    if (!url.includes("download=")) add(url + (url.includes("?") ? "&" : "?") + "download=true");
                }
            } else {
                add(url);
            }
            return out;
        }

        function isValidBinaryPayload(bytes, url) {
            if (!bytes || !bytes.byteLength) return false;
            if (url.includes(".wasm")) {
                if (bytes.byteLength < 1024) return false;
                return bytes[0] === 0x00 && bytes[1] === 0x61 && bytes[2] === 0x73 && bytes[3] === 0x6d;
            }
            if (url.includes(".onnx")) {
                if (bytes.byteLength < 100000) return false;
                if (bytes[0] === 0x1f && bytes[1] === 0x8b) return false;
            }
            if (url.includes(".nnue")) {
                if (bytes.byteLength < 1000000) return false;
                if (bytes[0] === 0x1f && bytes[1] === 0x8b) return false;
            }
            const sampleLen = Math.min(256, bytes.byteLength);
            let head = "";
            for (let i = 0; i < sampleLen; i++) head += String.fromCharCode(bytes[i]);
            const trimmed = head.trimStart().toLowerCase();
            if (
                trimmed.startsWith("<html") ||
                trimmed.startsWith("<!doctype") ||
                trimmed.startsWith("<?xml") ||
                trimmed.startsWith("{") ||
                trimmed.startsWith("[") ||
                trimmed.startsWith("version https://git-lfs")
            ) {
                return false;
            }
            return true;
        }

        function cancelActiveLocalDownloads() {
            state._localDlGen = (state._localDlGen || 0) + 1;
            if (state._localDlAborts) {
                for (const h of state._localDlAborts) {
                    try { h.abort(); } catch (_) {}
                }
                state._localDlAborts.clear();
            }
        }

        function registerLocalDlHandle(h) {
            if (!h) return h;
            if (!state._localDlAborts) state._localDlAborts = new Set();
            state._localDlAborts.add(h);
            return h;
        }

        function xhrTextViaFetch(url, cb, errCb) {
            let urlOrigin = "";
            try { urlOrigin = new URL(url).origin; } catch (_) {}
            if (urlOrigin && _cspFetchBlockedHosts.has(urlOrigin)) {
                errCb(new Error("CSP blocked origin: " + urlOrigin));
                return { abort: () => {} };
            }
            const doFetch = (typeof window !== "undefined" ? window.fetch : null) || _pageWin.fetch;
            if (typeof doFetch !== "function") { errCb(new Error("fetch unavailable")); return { abort: () => {} }; }
            const ctrl = typeof AbortController === "function" ? new AbortController() : null;
            let aborted = false;
            let gotHttpResponse = false;
            const timer = setTimeout(() => { try { ctrl?.abort(); } catch (_) {} }, 15000);
            doFetch(url, { method: "GET", signal: ctrl ? ctrl.signal : undefined }).then(async (resp) => {
                gotHttpResponse = true;
                clearTimeout(timer);
                if (aborted) return;
                if (!resp || resp.status >= 400) throw new Error(`HTTP ${resp?.status || 0}`);
                const txt = await resp.text();
                if (!txt.length || /^\s*(?:<!doctype\s+html|<html|<head|<body)/i.test(txt)) throw new Error("Invalid text response");
                if (!aborted) cb(txt);
            }).catch((err) => {
                clearTimeout(timer);
                if (!gotHttpResponse && !aborted && urlOrigin && typeof GM_xmlhttpRequest !== "undefined") {
                    _cspFetchBlockedHosts.add(urlOrigin);
                }
                if (!aborted) errCb(err || new Error("Fetch failed: " + url));
            });
            return { abort: () => { aborted = true; clearTimeout(timer); try { ctrl?.abort(); } catch (_) {} } };
        }

        function xhrText(url, cb, errCb, progCb, aliasNames = [], opts = {}) {
            const localUrls = getLocalServerUrls(url, aliasNames);
            const mirrors = getCdnMirrorUrls(url);
            const attempts = mirrors.length > 1 ? [...mirrors, mirrors[0]] : [mirrors[0], mirrors[0]];
            const permanentErrUrls = new Set();
            const approxBytes = opts.approxBytes || 0;
            const stallLimitMs = (approxBytes > 0 && approxBytes < 500000) ? 12000 : 35000;
            let idx = 0;
            let aborted = false;
            let activeReq = null;
            let stallTid = null;
            let retryTid = null;

            const clearTimers = () => {
                if (stallTid) { clearInterval(stallTid); stallTid = null; }
                if (retryTid) { clearTimeout(retryTid); retryTid = null; }
            };

            const runTextFetchFallback = (mIdx, lastErr) => {
                if (aborted) return;
                while (mIdx < mirrors.length && permanentErrUrls.has(mirrors[mIdx])) mIdx++;
                if (mIdx >= mirrors.length) {
                    errCb(lastErr || new Error("All mirrors failed: " + url));
                    return;
                }
                if (progCb) progCb(5, `Fallback fetch (${mIdx + 1}/${mirrors.length})...`, 0, approxBytes);
                activeReq = xhrTextViaFetch(
                    mirrors[mIdx],
                    (txt) => { if (!aborted) cb(txt); },
                    (err) => runTextFetchFallback(mIdx + 1, err || lastErr)
                );
            };

            const runAttempt = () => {
                if (aborted) return;
                while (idx < attempts.length && permanentErrUrls.has(attempts[idx])) idx++;
                if (idx >= attempts.length) { runTextFetchFallback(0, new Error("All mirrors failed: " + url)); return; }
                const targetUrl = attempts[idx];
                let settled = false;
                let lastLoaded = 0;
                let lastActivity = performance.now();
                const startedAt = lastActivity;
                let permErr = false;

                const failAttempt = (err, isPermanent = false) => {
                    if (settled || aborted) return;
                    settled = true;
                    clearTimers();
                    if (isPermanent) permanentErrUrls.add(targetUrl);
                    idx++;
                    while (idx < attempts.length && permanentErrUrls.has(attempts[idx])) idx++;
                    if (idx < attempts.length) {
                        const waitMs = isPermanent ? 50 : Math.min(1200, 300 * idx);
                        if (progCb) progCb(5, `Switching mirror (${idx + 1}/${attempts.length})...`, 0, approxBytes);
                        retryTid = setTimeout(runAttempt, waitMs);
                    } else {
                        runTextFetchFallback(0, err || new Error("Network error: " + url));
                    }
                };

                stallTid = setInterval(() => {
                    if (typeof document !== "undefined" && document.hidden) { lastActivity = performance.now(); return; }
                    if (!settled && !aborted && (performance.now() - lastActivity) > stallLimitMs) {
                        try { activeReq?.abort(); } catch (_) {}
                        failAttempt(new Error("Download stalled: " + targetUrl));
                    }
                }, 1500);

                activeReq = gmRequest({
                    method: "GET",
                    url: targetUrl,
                    timeout: 0,
                    onprogress: (p) => {
                        if (aborted || settled) return;
                        const now = performance.now();
                        if (p.loaded > lastLoaded) {
                            lastLoaded = p.loaded;
                            lastActivity = now;
                        }
                        const rate = formatTransferRate((p.loaded || 0) / Math.max(0.25, (now - startedAt) / 1000));
                        const knownTot = p.lengthComputable && p.total > 0 ? p.total : approxBytes;
                        if (knownTot > 0 && progCb) {
                            const rawPct = Math.round((p.loaded / knownTot) * 100);
                            const pct = p.lengthComputable ? Math.min(100, Math.max(0, rawPct)) : Math.min(96, Math.max(5, rawPct));
                            const loadedFmt = knownTot >= 1048576 ? `${(p.loaded / 1048576).toFixed(2)}/${(knownTot / 1048576).toFixed(2)} MB` : `${(p.loaded / 1024).toFixed(1)}/${(knownTot / 1024).toFixed(1)} KB`;
                            progCb(pct, `${loadedFmt} (${pct}%)${rate}`, p.loaded, knownTot);
                        } else if (progCb && p.loaded) {
                            const loadedKB = (p.loaded / 1024).toFixed(1);
                            progCb(40, `${loadedKB} KB downloaded${rate}`, p.loaded, 0);
                        }
                    },
                    onload: (r) => {
                        if (settled || aborted) return;
                        const txt = typeof r.responseText === "string" ? r.responseText : "";
                        const looksHtml = /^\s*(?:<!doctype\s+html|<html|<head|<body)/i.test(txt);
                        permErr = (r.status === 403 || r.status === 404 || r.status === 413);
                        if (r.status < 200 || r.status >= 400 || !txt.length || looksHtml) {
                            failAttempt(new Error(`HTTP ${r.status || 0} (${targetUrl.split("/").slice(-2).join("/")})`), permErr);
                            return;
                        }
                        settled = true;
                        clearTimers();
                        cb(txt);
                    },
                    onerror: () => failAttempt(new Error("Network error: " + targetUrl)),
                    ontimeout: () => failAttempt(new Error("Timeout: " + targetUrl)),
                });
            };

            if (localUrls.length) {
                (async () => {
                    for (const lu of localUrls) {
                        if (aborted) return;
                        const txt = await probeLocalServerOnce(lu, false, 1600);
                        if (aborted) return;
                        if (txt) {
                            if (progCb) progCb(100, "Loaded from Shared Folder", txt.length, txt.length);
                            cb(txt);
                            return;
                        }
                    }
                    if (!aborted) runAttempt();
                })();
            } else {
                runAttempt();
            }
            return {
                abort: () => {
                    aborted = true;
                    clearTimers();
                    try { activeReq?.abort(); } catch (_) {}
                }
            };
        }

        const _cspFetchBlockedHosts = new Set();

        function xhrBinaryViaFetch(url, cb, errCb, progCb) {
            let urlOrigin = "";
            try { urlOrigin = new URL(url).origin; } catch (_) {}
            if (urlOrigin && _cspFetchBlockedHosts.has(urlOrigin)) {
                errCb(new Error("CSP blocked origin: " + urlOrigin));
                return { abort: () => {} };
            }
            const doFetch = (typeof window !== "undefined" ? window.fetch : null) || _pageWin.fetch;
            if (typeof doFetch !== "function") { errCb(new Error("fetch unavailable")); return { abort: () => {} }; }
            const ctrl = typeof AbortController === "function" ? new AbortController() : null;
            let aborted = false;
            let gotHttpResponse = false;
            let lastActivity = performance.now();
            const timer = setTimeout(() => { try { ctrl?.abort(); } catch (_) {} }, 240000);
            const stallTid = setInterval(() => {
                if (typeof document !== "undefined" && document.hidden) { lastActivity = performance.now(); return; }
                if (!aborted && (performance.now() - lastActivity) > 25000) {
                    try { ctrl?.abort(); } catch (_) {}
                }
            }, 2000);
            const cleanup = () => { clearTimeout(timer); clearInterval(stallTid); };

            doFetch(url, { method: "GET", signal: ctrl ? ctrl.signal : undefined }).then(async (resp) => {
                gotHttpResponse = true;
                if (aborted) return;
                if (!resp || resp.status >= 400) throw new Error(`HTTP ${resp?.status || 0}`);
                lastActivity = performance.now();
                if (resp.body && typeof resp.body.getReader === "function") {
                    const total = parseInt(resp.headers?.get("content-length") || "0", 10) || 0;
                    const reader = resp.body.getReader();
                    const chunks = [];
                    let loaded = 0;
                    while (true) {
                        const { done, value } = await reader.read();
                        if (done || aborted) break;
                        if (value) {
                            chunks.push(value);
                            loaded += value.byteLength;
                            lastActivity = performance.now();
                            if (progCb) {
                                const pct = total > 0 ? Math.min(100, Math.max(0, Math.round((loaded / total) * 100))) : 50;
                                const txt = total > 0
                                    ? `${(loaded / 1048576).toFixed(2)}/${(total / 1048576).toFixed(2)} MB (${pct}%)`
                                    : `${(loaded / 1048576).toFixed(2)} MB downloaded...`;
                                progCb(pct, txt, loaded, total);
                            }
                        }
                    }
                    cleanup();
                    if (aborted) return;
                    const joined = new Uint8Array(loaded);
                    let off = 0;
                    for (const c of chunks) { joined.set(c, off); off += c.byteLength; }
                    if (!isValidBinaryPayload(joined, url)) throw new Error("Invalid binary payload: " + url);
                    cb(joined);
                    return;
                }
                const ab = await resp.arrayBuffer();
                cleanup();
                if (aborted) return;
                const bytes = new Uint8Array(ab || 0);
                if (!isValidBinaryPayload(bytes, url)) throw new Error("Invalid binary response: " + url);
                cb(bytes);
            }).catch((err) => {
                cleanup();
                if (!gotHttpResponse && !aborted && urlOrigin && typeof GM_xmlhttpRequest !== "undefined") {
                    _cspFetchBlockedHosts.add(urlOrigin);
                }
                if (!aborted) errCb(err || new Error("Fetch failed: " + url));
            });
            return {
                abort: () => {
                    aborted = true;
                    cleanup();
                    try { ctrl?.abort(); } catch (_) {}
                }
            };
        }

        function xhrBinaryChunked(url, cb, errCb, progCb, opts = {}) {
            const PROBE_END = 65535;
            const approxBytes = opts.approxBytes || 0;
            let aborted = false;
            const activeReqs = new Set();
            const backoffTids = new Set();
            const abortAllInflight = () => {
                aborted = true;
                for (const tid of backoffTids) clearTimeout(tid);
                backoffTids.clear();
                for (const h of activeReqs) {
                    try { h?.abort(); } catch (_) {}
                }
                activeReqs.clear();
            };

            const fetchRangeOnce = (start, end, onChunkProg, isProbe = false) => new Promise((resolve, reject) => {
                if (aborted) { reject(new Error("Aborted")); return; }
                let settled = false;
                let lastLoaded = 0;
                let lastActivity = performance.now();
                const startedAt = lastActivity;
                const stallLimitMs = isProbe ? 15000 : 40000;
                let reqHandle = null;
                const stallTid = setInterval(() => {
                    if (typeof document !== "undefined" && document.hidden) { lastActivity = performance.now(); return; }
                    if (!settled && !aborted && (performance.now() - lastActivity) > stallLimitMs) {
                        settled = true;
                        clearInterval(stallTid);
                        if (reqHandle) activeReqs.delete(reqHandle);
                        try { reqHandle?.abort(); } catch (_) {}
                        reject(new Error((isProbe ? "Probe stalled: " : "Chunk stalled: ") + url));
                    }
                }, 2000);
                const finishErr = (err) => {
                    if (settled) return;
                    settled = true;
                    clearInterval(stallTid);
                    if (reqHandle) activeReqs.delete(reqHandle);
                    reject(err);
                };
                reqHandle = gmRequest({
                    method: "GET",
                    url,
                    headers: { "Range": `bytes=${start}-${end}` },
                    responseType: "arraybuffer",
                    timeout: 0,
                    onprogress: (p) => {
                        if (aborted || settled) return;
                        const now = performance.now();
                        if (p.loaded > lastLoaded) {
                            lastLoaded = p.loaded;
                            lastActivity = now;
                        }
                        if (onChunkProg) onChunkProg(p.loaded || 0, p.lengthComputable ? p.total : 0, now - startedAt);
                        else if (isProbe && progCb && p.loaded > PROBE_END + 2048) {
                            const tot = (p.lengthComputable && p.total > 0) ? p.total : approxBytes;
                            const rate = formatTransferRate((p.loaded || 0) / Math.max(0.25, (now - startedAt) / 1000));
                            if (tot > 0) {
                                const pct = Math.min(97, Math.max(2, Math.round((p.loaded / tot) * 100)));
                                progCb(pct, `${(p.loaded / 1048576).toFixed(2)}/${(tot / 1048576).toFixed(2)} MB (${pct}%)${rate}`, p.loaded, tot);
                            } else {
                                progCb(40, `${(p.loaded / 1048576).toFixed(2)} MB downloaded${rate}`, p.loaded, 0);
                            }
                        }
                    },
                    onload: (r) => {
                        if (settled || aborted) return;
                        if ((r.status === 206 || r.status === 200) && r.response instanceof ArrayBuffer && r.response.byteLength > 0) {
                            const hdrs = String(r.responseHeaders || "");
                            let total = 0;
                            const m = hdrs.match(/content-range:\s*bytes\s+\d+-\d+\/(\d+)/i);
                            if (m) total = parseInt(m[1], 10) || 0;
                            if (r.status === 200 && !/content-encoding:\s*(?:gzip|br|deflate)/i.test(hdrs)) {
                                const clM = hdrs.match(/content-length:\s*(\d+)/i);
                                const clVal = clM ? (parseInt(clM[1], 10) || 0) : 0;
                                if (clVal > 0 && r.response.byteLength < clVal) {
                                    finishErr(new Error(`Truncated response (${r.response.byteLength}/${clVal})`));
                                    return;
                                }
                            }
                            settled = true;
                            clearInterval(stallTid);
                            if (reqHandle) activeReqs.delete(reqHandle);
                            resolve({ status: r.status, buf: new Uint8Array(r.response), total });
                        } else {
                            const e = new Error(r.status === 200 || r.status === 206
                                ? `HTTP ${r.status}: empty or unsupported binary response (${r.binaryBodyType || "unknown"})`
                                : `HTTP ${r.status || 0}`);
                            e.status = r.status || 0;
                            finishErr(e);
                        }
                    },
                    onerror: () => finishErr(new Error("Download failed: " + url)),
                    ontimeout: () => finishErr(new Error("Download timed out: " + url))
                });
                if (reqHandle) activeReqs.add(reqHandle);
            });

            const fetchRangeRetry = async (start, end, onChunkProg, isProbe = false) => {
                let lastErr = null;
                for (let attempt = 0; attempt < 4; attempt++) {
                    if (aborted) throw new Error("Aborted");
                    try {
                        return await fetchRangeOnce(start, end, onChunkProg, isProbe);
                    } catch (err) {
                        lastErr = err;
                        if (err?.noRetry || err?.status === 403 || err?.status === 404 || err?.status === 413 || err?.status === 416) throw err;
                        if (attempt < 3 && !aborted) {
                            if (isProbe && progCb) progCb(0, `Retrying download probe (${attempt + 2}/4)...`, 0, approxBytes);
                            await new Promise(r => {
                                const tid = setTimeout(() => { backoffTids.delete(tid); r(); }, 500 * (attempt + 1));
                                backoffTids.add(tid);
                            });
                        }
                    }
                }
                throw lastErr || new Error("Download failed: " + url);
            };

            (async () => {
                try {
                    if (progCb) progCb(0, "Connecting to download server...", 0, approxBytes);
                    const first = await fetchRangeRetry(0, PROBE_END, null, true);
                    if (aborted) return;
                    if (first.status === 206 && !first.total) {
                        const e = new Error("Missing Content-Range total for chunked download: " + url);
                        e.noRetry = true;
                        throw e;
                    }
                    if (first.status === 200 || !first.total || first.buf.byteLength >= first.total) {
                        if (!isValidBinaryPayload(first.buf, url)) throw new Error("Invalid binary payload: " + url);
                        if (progCb) progCb(100, `${(first.buf.byteLength / 1048576).toFixed(2)} MB (100%)`, first.buf.byteLength, first.buf.byteLength);
                        cb(first.buf);
                        return;
                    }
                    const total = first.total;
                    const out = new Uint8Array(total);
                    out.set(first.buf, 0);

                    const chunkSize = total <= 30 * 1024 * 1024 ? (2 * 1024 * 1024) : (4 * 1024 * 1024);
                    const tasks = [];
                    for (let offset = first.buf.byteLength; offset < total; offset += chunkSize) {
                        const end = Math.min(total - 1, offset + chunkSize - 1);
                        tasks.push({ start: offset, end, expectedLen: end - offset + 1 });
                    }

                    const db = opts.db || null;
                    // Skip duplicating large models into hundreds of IDB partial chunks to prevent
                    // 2x disk/WAL bloat and quota aborts (much stricter cap on iOS Safari WebKit).
                    const maxResumeBytes = isIosDevice() ? (10 * 1024 * 1024) : (120 * 1024 * 1024);
                    const resumeKey = (!opts.skipIdbWrite && opts.cacheKey && total >= 8 * 1024 * 1024 && total <= maxResumeBytes) ? opts.cacheKey : "";
                    let canResume = false;
                    if (db && resumeKey) {
                        const meta = await new Promise(res => readCache(db, `dl_p_meta_${resumeKey}`, (_, v) => res(v)));
                        if (meta && meta.total === total && meta.chunkSize === chunkSize) {
                            canResume = true;
                        } else {
                            await new Promise(res => deletePartialChunks(db, resumeKey, res));
                            writeCache(db, `dl_p_meta_${resumeKey}`, { total, chunkSize, savedAt: Date.now() });
                        }
                    } else if (db && opts.cacheKey) {
                        deletePartialChunks(db, opts.cacheKey);
                    }

                    let completedBytes = first.buf.byteLength;
                    const pendingTasks = [];
                    if (canResume) {
                        for (let ti = 0; ti < tasks.length; ti++) {
                            if (aborted) return;
                            const t = tasks[ti];
                            const cachedPart = await new Promise(res => readCache(db, `dl_p_${resumeKey}_${t.start}_${t.end}`, (_, v) => res(v)));
                            const cArr = cachedPart ? (cachedPart instanceof Uint8Array ? cachedPart : new Uint8Array(cachedPart)) : null;
                            if (cArr && cArr.byteLength === t.expectedLen) {
                                out.set(cArr, t.start);
                                completedBytes += cArr.byteLength;
                            } else {
                                pendingTasks.push(t);
                            }
                            if (progCb && (ti === 0 || (ti & 3) === 3 || ti === tasks.length - 1)) {
                                const rPct = Math.min(99, Math.max(1, Math.round((completedBytes / total) * 100)));
                                progCb(rPct, `Restoring cached chunks (${ti + 1}/${tasks.length})...`, completedBytes, total);
                            }
                        }
                    } else {
                        pendingTasks.push(...tasks);
                    }

                    const inFlightLoaded = new Map();
                    const startTime = performance.now();
                    const baseStartBytes = completedBytes;
                    const report = () => {
                        if (!progCb) return;
                        let activeBytes = 0;
                        for (const v of inFlightLoaded.values()) activeBytes += v;
                        const cur = Math.min(total, completedBytes + activeBytes);
                        const elapSec = Math.max(0.25, (performance.now() - startTime) / 1000);
                        const rate = formatTransferRate(Math.max(0, cur - baseStartBytes) / elapSec);
                        const pct = Math.min(99, Math.max(1, Math.round((cur / total) * 100)));
                        progCb(pct, `${(cur / 1048576).toFixed(2)}/${(total / 1048576).toFixed(2)} MB (${pct}%)${rate}`, cur, total);
                    };
                    report();

                    let nextIdx = 0;
                    const workers = Math.min(3, pendingTasks.length);
                    const runWorker = async () => {
                        while (!aborted) {
                            const myIdx = nextIdx++;
                            if (myIdx >= pendingTasks.length) return;
                            const task = pendingTasks[myIdx];
                            inFlightLoaded.set(myIdx, 0);
                            try {
                                const part = await fetchRangeRetry(task.start, task.end, (loaded) => {
                                    inFlightLoaded.set(myIdx, Math.min(task.expectedLen, loaded));
                                    report();
                                }, false);
                                inFlightLoaded.delete(myIdx);
                                if (aborted) return;
                                if (part.buf.byteLength < task.expectedLen) {
                                    throw new Error(`Truncated chunk (${part.buf.byteLength}/${task.expectedLen}): ${url}`);
                                }
                                const slice = part.buf.subarray(0, task.expectedLen);
                                out.set(slice, task.start);
                                completedBytes += task.expectedLen;
                                if (db && resumeKey) {
                                    writeCache(db, `dl_p_${resumeKey}_${task.start}_${task.end}`, slice.slice().buffer);
                                }
                                report();
                            } catch (err) {
                                inFlightLoaded.delete(myIdx);
                                throw err;
                            }
                        }
                    };

                    if (workers > 0) {
                        await Promise.all(Array.from({ length: workers }, runWorker));
                    }
                    if (aborted) return;
                    if (!isValidBinaryPayload(out, url)) throw new Error("Invalid binary payload: " + url);
                    if (db && resumeKey) {
                        await new Promise(res => deletePartialChunks(db, resumeKey, res));
                    }
                    if (aborted) return;
                    if (progCb) progCb(100, `${(total / 1048576).toFixed(2)}/${(total / 1048576).toFixed(2)} MB (100%)`, total, total);
                    cb(out);
                } catch (err) {
                    if (!aborted) {
                        abortAllInflight();
                        errCb(err || new Error("Download failed: " + url));
                    }
                }
            })();

            return { abort: abortAllInflight };
        }

        const _inflightBinary = new Map();

        function xhrBinary(url, cb, errCb, progCb, aliasNames = [], opts = {}) {
            const localUrls = getLocalServerUrls(url, aliasNames);
            if (!opts.noDedupe && !localUrls.length && _inflightBinary.has(url)) {
                const shared = _inflightBinary.get(url);
                const sub = { cb, errCb, progCb, aborted: false };
                shared.subs.add(sub);
                if (shared.lastProg) {
                    try { progCb?.(shared.lastProg.pct, shared.lastProg.text, shared.lastProg.loaded, shared.lastProg.total); } catch (_) {}
                }
                return {
                    abort: () => {
                        if (sub.aborted) return;
                        sub.aborted = true;
                        shared.subs.delete(sub);
                        if (shared.subs.size === 0) {
                            _inflightBinary.delete(url);
                            try { shared.handle?.abort(); } catch (_) {}
                        }
                    }
                };
            }

            const useDedupe = !opts.noDedupe && !localUrls.length;
            let sharedEntry = null;
            let initialSub = null;
            if (useDedupe) {
                initialSub = { cb, errCb, progCb, aborted: false };
                sharedEntry = {
                    subs: new Set([initialSub]),
                    lastProg: null,
                    handle: null
                };
                _inflightBinary.set(url, sharedEntry);
            }

            const emitDone = (bytes) => {
                if (!sharedEntry) { cb(bytes); return; }
                if (_inflightBinary.get(url) === sharedEntry) _inflightBinary.delete(url);
                const list = Array.from(sharedEntry.subs);
                sharedEntry.subs.clear();
                for (const s of list) {
                    if (!s.aborted) {
                        try { s.cb(bytes); } catch (_) {}
                    }
                }
            };
            const emitErr = (err) => {
                if (!sharedEntry) { errCb(err); return; }
                if (_inflightBinary.get(url) === sharedEntry) _inflightBinary.delete(url);
                const list = Array.from(sharedEntry.subs);
                sharedEntry.subs.clear();
                for (const s of list) {
                    if (!s.aborted) {
                        try { s.errCb(err); } catch (_) {}
                    }
                }
            };
            const emitProg = (pct, text, loaded, total) => {
                if (!sharedEntry) { progCb?.(pct, text, loaded, total); return; }
                sharedEntry.lastProg = { pct, text, loaded, total };
                for (const s of sharedEntry.subs) {
                    if (!s.aborted && s.progCb) {
                        try { s.progCb(pct, text, loaded, total); } catch (_) {}
                    }
                }
            };

            const mirrors = getCdnMirrorUrls(url);
            const approxBytes = opts.approxBytes || 0;
            const isLargeAsset = approxBytes >= 3500000 || url.includes("huggingface.co") || url.includes("-single.wasm") || url.includes("maia3") || url.includes(".nnue");
            const canGm = typeof GM_xmlhttpRequest === "function" || (typeof GM !== "undefined" && typeof GM.xmlHttpRequest === "function");
            const permanentErrUrls = new Set();
            let aborted = false;
            let activeHandle = null;
            let stallTid = null;
            let retryTid = null;

            const clearTimers = () => {
                if (stallTid) { clearInterval(stallTid); stallTid = null; }
                if (retryTid) { clearTimeout(retryTid); retryTid = null; }
            };

            const runChunkedMirrors = (mIdx, lastErr) => {
                if (aborted) return;
                while (mIdx < mirrors.length && permanentErrUrls.has(mirrors[mIdx])) mIdx++;
                if (mIdx >= mirrors.length) {
                    sfDbg("DL_BIN_ALL_FAILED", { url, err: lastErr?.message || String(lastErr || "") });
                    if (canGm) {
                        emitProg(1, "Falling back to direct download...", 0, approxBytes);
                        runDirect();
                        return;
                    }
                    emitErr(lastErr || new Error("Download failed: " + url));
                    return;
                }
                if (mIdx > 0) emitProg(0, `Switching mirror (${mIdx + 1}/${mirrors.length})...`, 0, approxBytes);
                sfDbg("DL_CHUNK_TRY", { url: mirrors[mIdx], mIdx });
                activeHandle = xhrBinaryChunked(
                    mirrors[mIdx],
                    (bytes) => { sfDbg("DL_CHUNK_OK", { url: mirrors[mIdx], bytes: bytes?.byteLength }); if (!aborted) emitDone(bytes); },
                    (err) => {
                        sfDbg("DL_CHUNK_ERR", { url: mirrors[mIdx], err: err?.message });
                        if (/HTTP (?:403|404|413)\b/.test(err?.message || "")) permanentErrUrls.add(mirrors[mIdx]);
                        runChunkedMirrors(mIdx + 1, err || lastErr);
                    },
                    emitProg,
                    { db: opts.db, cacheKey: opts.cacheKey, skipIdbWrite: opts.skipIdbWrite, approxBytes }
                );
            };

            const runLargeFetchMirrors = (mIdx, round, lastErr) => {
                if (aborted) return;
                const isFetchBlocked = (u) => {
                    if (!canGm) return false;
                    try { return _cspFetchBlockedHosts.has(new URL(u).origin); } catch (_) { return false; }
                };
                while (mIdx < mirrors.length && (permanentErrUrls.has(mirrors[mIdx]) || isFetchBlocked(mirrors[mIdx]))) mIdx++;
                if (mIdx >= mirrors.length) {
                    const anyRetryableHttp = !canGm && round === 0 && mirrors.some(m => !permanentErrUrls.has(m));
                    if (anyRetryableHttp) {
                        retryTid = setTimeout(() => runLargeFetchMirrors(0, 1, lastErr), 650);
                    } else {
                        runChunkedMirrors(0, lastErr);
                    }
                    return;
                }
                sfDbg("DL_FETCH_TRY", { url: mirrors[mIdx], mIdx, round });
                activeHandle = xhrBinaryViaFetch(
                    mirrors[mIdx],
                    (bytes) => { sfDbg("DL_FETCH_OK", { url: mirrors[mIdx], bytes: bytes?.byteLength }); if (!aborted) emitDone(bytes); },
                    (err) => {
                        sfDbg("DL_FETCH_ERR", { url: mirrors[mIdx], err: err?.message });
                        if (/HTTP (?:403|404|413)\b/.test(err?.message || "")) permanentErrUrls.add(mirrors[mIdx]);
                        runLargeFetchMirrors(mIdx + 1, round, err || lastErr);
                    },
                    emitProg
                );
            };

            const directAttempts = mirrors.length > 1 ? [...mirrors, ...mirrors] : [mirrors[0], mirrors[0]];
            let idx = 0;

            const runFallbackFetch = (mIdx, lastErr) => {
                if (aborted) return;
                // A userscript-manager binary response can be unusable even when
                // the HTTP status is successful. Try the ordinary, policy-bound
                // browser fetch path when it is available.
                while (mIdx < mirrors.length && permanentErrUrls.has(mirrors[mIdx])) mIdx++;
                if (mIdx >= mirrors.length) {
                    emitErr(lastErr || new Error("Download failed: " + url));
                    return;
                }
                activeHandle = xhrBinaryViaFetch(
                    mirrors[mIdx],
                    (bytes) => { if (!aborted) emitDone(bytes); },
                    (err) => runFallbackFetch(mIdx + 1, err || lastErr),
                    emitProg
                );
            };

            const runDirect = () => {
                if (aborted) return;
                while (idx < directAttempts.length && permanentErrUrls.has(directAttempts[idx])) idx++;
                if (idx >= directAttempts.length) {
                    runFallbackFetch(0, new Error("Download failed: " + url));
                    return;
                }
                const targetUrl = directAttempts[idx];
                let settled = false;
                let lastLoaded = 0;
                let lastActivity = performance.now();
                const startedAt = lastActivity;

                const failAttempt = (err, isPermanent = false) => {
                    if (settled || aborted) return;
                    settled = true;
                    clearTimers();
                    if (isPermanent) permanentErrUrls.add(targetUrl);
                    idx++;
                    while (idx < directAttempts.length && permanentErrUrls.has(directAttempts[idx])) idx++;
                    if (idx < directAttempts.length) {
                        const waitMs = isPermanent ? 50 : Math.min(1800, 450 * idx);
                        if (!isPermanent) emitProg(5, `Retrying mirror (${idx + 1}/${directAttempts.length})...`, 0, approxBytes);
                        retryTid = setTimeout(runDirect, waitMs);
                    } else {
                        runFallbackFetch(0, err);
                    }
                };

                stallTid = setInterval(() => {
                    if (typeof document !== "undefined" && document.hidden) { lastActivity = performance.now(); return; }
                    if (!settled && !aborted && (performance.now() - lastActivity) > 40000) {
                        try { activeHandle?.abort(); } catch (_) {}
                        failAttempt(new Error("Download stalled: " + targetUrl));
                    }
                }, 2000);

                activeHandle = gmRequest({
                    method: "GET",
                    url: targetUrl,
                    responseType: "arraybuffer",
                    timeout: 0,
                    onprogress: (p) => {
                        if (aborted || settled) return;
                        const now = performance.now();
                        if (p.loaded > lastLoaded) {
                            lastLoaded = p.loaded;
                            lastActivity = now;
                        }
                        const rate = formatTransferRate((p.loaded || 0) / Math.max(0.25, (now - startedAt) / 1000));
                        const knownTot = p.lengthComputable && p.total > 0 ? p.total : approxBytes;
                        if (knownTot > 0) {
                            const rawPct = Math.round((p.loaded / knownTot) * 100);
                            const pct = p.lengthComputable ? Math.min(100, Math.max(0, rawPct)) : Math.min(96, Math.max(2, rawPct));
                            const loadedMB = (p.loaded / 1048576).toFixed(2);
                            const totalMB = (knownTot / 1048576).toFixed(2);
                            emitProg(pct, `${loadedMB}/${totalMB} MB (${pct}%)${rate}`, p.loaded, knownTot);
                        } else if (p.loaded) {
                            const loadedMB = (p.loaded / 1048576).toFixed(2);
                            emitProg(45, `${loadedMB} MB downloaded${rate}`, p.loaded, 0);
                        }
                    },
                    onload: (r) => {
                        if (settled || aborted) return;
                        const perm = (r.status === 403 || r.status === 404 || r.status === 413);
                        if (r.status < 200 || r.status >= 400) {
                            failAttempt(new Error(`HTTP ${r.status || 0} (${targetUrl.split("/").slice(-2).join("/")})`), perm);
                            return;
                        }
                        if (!(r.response instanceof ArrayBuffer) || r.response.byteLength === 0) {
                            failAttempt(new Error(`HTTP ${r.status}: empty or unsupported binary response (${r.binaryBodyType || "unknown"}) for ${targetUrl.split("/").slice(-2).join("/")}`));
                            return;
                        }
                        const hdrs = String(r.responseHeaders || "");
                        if (!/content-encoding:\s*(?:gzip|br|deflate)/i.test(hdrs)) {
                            const clM = hdrs.match(/content-length:\s*(\d+)/i);
                            const clVal = clM ? (parseInt(clM[1], 10) || 0) : 0;
                            if (clVal > 0 && r.response.byteLength < clVal) {
                                failAttempt(new Error(`Truncated payload (${r.response.byteLength}/${clVal})`));
                                return;
                            }
                        }
                        const bytes = new Uint8Array(r.response);
                        if (!isValidBinaryPayload(bytes, targetUrl)) {
                            failAttempt(new Error("Invalid binary payload: " + targetUrl));
                            return;
                        }
                        settled = true;
                        clearTimers();
                        emitDone(bytes);
                    },
                    onerror: () => failAttempt(new Error("Network error: " + targetUrl)),
                    ontimeout: () => failAttempt(new Error("Download timed out: " + targetUrl)),
                });
            };

            const startRemoteBinary = () => {
                if (aborted) return;
                if (isLargeAsset) {
                    if (canGm) runChunkedMirrors(0, null);
                    else runLargeFetchMirrors(0, 0, null);
                } else {
                    runDirect();
                }
            };

            const abortUnderlying = () => {
                aborted = true;
                clearTimers();
                try { activeHandle?.abort(); } catch (_) {}
            };

            if (localUrls.length) {
                (async () => {
                    for (const lu of localUrls) {
                        if (aborted) return;
                        emitProg(10, `Checking Shared Folder...`, 0, approxBytes);
                        const bytes = await probeLocalServerOnce(lu, true, 45000);
                        if (aborted) return;
                        if (bytes) {
                            emitProg(100, `${(bytes.byteLength / 1048576).toFixed(2)} MB (Shared Folder)`, bytes.byteLength, bytes.byteLength);
                            emitDone(bytes);
                            return;
                        }
                    }
                    startRemoteBinary();
                })();
                return { abort: abortUnderlying };
            }

            startRemoteBinary();

            if (sharedEntry && initialSub) {
                sharedEntry.handle = { abort: abortUnderlying };
                return {
                    abort: () => {
                        if (initialSub.aborted) return;
                        initialSub.aborted = true;
                        sharedEntry.subs.delete(initialSub);
                        if (sharedEntry.subs.size === 0) {
                            if (_inflightBinary.get(url) === sharedEntry) _inflightBinary.delete(url);
                            abortUnderlying();
                        }
                    }
                };
            }

            return { abort: abortUnderlying };
        }

        let _bundledSfJsCache;
        function getBundledSfJs() {
            if (_bundledSfJsCache !== undefined) return _bundledSfJsCache;
            let bundled = null;
            try { if (typeof GM_getResourceText === "function") bundled = GM_getResourceText("stockfish.js") || null; } catch (_) {}
            _bundledSfJsCache = bundled;
            return _bundledSfJsCache;
        }

        let _lastProgUiAt = 0;
        function updateProgressUI(pct, phaseText, detailText) {
            const now = performance.now();
            state._lastDlProgressAt = now;
            const clampedPct = Math.min(100, Math.max(0, Math.round(pct || 0)));
            state._loadingPhase = phaseText || "";
            state._loadingDetail = detailText || `${clampedPct}%`;
            state._loadingPct = clampedPct;
            if (clampedPct > 5 && clampedPct < 99 && (now - _lastProgUiAt) < 120) return;
            _lastProgUiAt = now;
            if (state.shadow) {
                const fill = state.shadow.getElementById("localProgressFill");
                if (fill) {
                    fill.style.background = "";
                    fill.style.width = clampedPct + "%";
                }
                const phaseEl = state.shadow.getElementById("progressPhaseLabel");
                if (phaseEl) phaseEl.textContent = state._loadingPhase;
                const detailEl = state.shadow.getElementById("progressDetailLabel");
                if (detailEl) detailEl.textContent = state._loadingDetail;
                const badge = state.shadow.getElementById("activeModelBadge");
                if (badge) {
                    badge.className = "status-badge downloading";
                    badge.textContent = `⚡ DOWNLOADING ${clampedPct}%`;
                }
            }
            state.lastMoveResult = formatMoveResult(getActiveModelTitle(), `${clampedPct}%`, phaseText);
            state.lastLiveResult = formatLiveResult("...", { text: detailText || "Downloading...", color: "#d29922" }, "", "Preparing local engine...");
            updateUI();
        }

        function getStorageCacheId(model) {
            return `${model.id}|${model.id === "sf19_lite" && getBundledSfJs() ? 1 : 0}`;
        }

        function peekModelStorage(model) {
            if (!model) return null;
            return _storageInfoCache.get(getStorageCacheId(model)) || null;
        }

        function inspectModelStorage(model, cb, opts = {}) {
            const cacheId = getStorageCacheId(model);
            if (!opts.force && _storageInfoCache.has(cacheId)) {
                cb(_storageInfoCache.get(cacheId));
                return;
            }
            const finish = (info) => {
                if (info && info.jsStatus !== "DB unavailable") _storageInfoCache.set(cacheId, info);
                cb(info);
            };
            openCache((err, db) => {
                if (!db) { finish({ isCached: false, jsStatus: "DB unavailable", wasmStatus: "DB unavailable", totalMB: 0 }); return; }
                if (model.format === "onnx") {
                    const onnxKey = model.cacheKey + "_onnx";
                    inspectEntryMeta(db, MAIA3_RUNTIME_KEY, (rtMeta) => {
                        const verifyOrtAndFinish = (hasRt) => {
                            inspectEntryMeta(db, onnxKey, (onnxMeta) => {
                                const onnxBytes = onnxMeta.bytes || 0;
                                const hasOnnx = Boolean(onnxMeta.exists && onnxBytes > 100000);
                                const onnxMB = onnxBytes > 0 ? (onnxBytes / 1048576).toFixed(2) : 0;
                                finish({
                                    isCached: hasRt && hasOnnx,
                                    jsStatus: hasRt ? (model.isHivemind ? "💾 Saved ONNX + Hivemind Runtime" : "💾 Saved ONNX + Maia-3 Runtime") : "○ Not Downloaded",
                                    wasmStatus: hasOnnx ? `💾 Saved in IndexedDB (${onnxMB} MB)` : "○ Not Downloaded",
                                    totalMB: onnxMB
                                });
                            });
                        };
                        const baseRtOk = Boolean(rtMeta.exists && rtMeta.hasBundle !== false);
                        const verifyWithOrtFlag = (hasSep, bundleOk = baseRtOk) => {
                            if (!bundleOk) {
                                verifyOrtAndFinish(false);
                                return;
                            }
                            if (hasSep === true) {
                                inspectEntryMeta(db, ORT_WASM_BIN_KEY, (wasmMeta) => {
                                    verifyOrtAndFinish(Boolean(wasmMeta.exists && (wasmMeta.bytes || 0) > 100000));
                                });
                            } else {
                                verifyOrtAndFinish(true);
                            }
                        };
                        if (baseRtOk && rtMeta.hasOrtWasmSep === undefined) {
                            readCache(db, MAIA3_RUNTIME_KEY, (__, rawRt) => {
                                if (!rawRt) { verifyOrtAndFinish(false); return; }
                                const rebuilt = buildCacheMeta(MAIA3_RUNTIME_KEY, rawRt);
                                recordCacheMeta(db, MAIA3_RUNTIME_KEY, rawRt);
                                verifyWithOrtFlag(rebuilt.hasOrtWasmSep, rebuilt.hasBundle !== false);
                            });
                        } else {
                            verifyWithOrtFlag(rtMeta.hasOrtWasmSep, baseRtOk);
                        }
                    });
                } else if (model.format === "obscuro") {
                    inspectEntryMeta(db, OBSCURO_RUNTIME_KEY, (rtMeta) => {
                        inspectEntryMeta(db, "sf19_lite_wasm", (sfMeta) => {
                            const hasRt = Boolean(rtMeta.exists && rtMeta.bytes > 100);
                            const hasSf = Boolean(sfMeta.exists && (sfMeta.bytes || 0) > 10000);
                            const rtMB = rtMeta.bytes > 0 ? (rtMeta.bytes / 1048576).toFixed(2) : 0;
                            const sfMB = sfMeta.bytes > 0 ? (sfMeta.bytes / 1048576).toFixed(2) : 0;
                            finish({
                                isCached: hasRt,
                                jsStatus: hasRt ? `💾 Saved Obscuro Bundle (${rtMB} MB)` : "○ Not Downloaded",
                                wasmStatus: hasSf ? `💾 Stockfish Ready (${sfMB} MB)` : "○ Auto-fetch on launch",
                                totalMB: hasRt ? rtMB : 0
                            });
                        });
                    });
                } else if (model.format === "sfweb" || model.format === "sfweb_st") {
                    const jsKey = model.cacheKey + "_js";
                    const wasmKey = model.cacheKey + "_wasm";
                    const nnueKey = model.nnueCacheKey || (model.cacheKey + "_nnue");
                    const sfLabel = model.format === "sfweb_st" ? "SF20 Dev ST" : "sf_dev";
                    inspectEntryMeta(db, jsKey, (jsMeta) => {
                        inspectEntryMeta(db, wasmKey, (wasmMeta) => {
                            inspectEntryMeta(db, nnueKey, (nnueMeta) => {
                                const hasJs = Boolean(jsMeta.exists && jsMeta.bytes > 0);
                                const hasWasm = Boolean(wasmMeta.exists && (wasmMeta.bytes || 0) > 10000);
                                const hasNnue = Boolean(nnueMeta.exists && (nnueMeta.bytes || 0) > 1000000);
                                const wasmMB = wasmMeta.bytes > 0 ? (wasmMeta.bytes / 1048576).toFixed(2) : 0;
                                const nnueMB = nnueMeta.bytes > 0 ? (nnueMeta.bytes / 1048576).toFixed(1) : 0;
                                finish({
                                    isCached: hasJs && hasWasm && hasNnue,
                                    jsStatus: hasJs && hasWasm ? `💾 Saved ${sfLabel} JS + WASM (${wasmMB} MB)` : "○ Not Downloaded",
                                    wasmStatus: hasNnue ? `💾 Saved NNUE (${nnueMB} MB)` : "○ Not Downloaded",
                                    totalMB: hasNnue ? nnueMB : wasmMB
                                });
                            });
                        });
                    });
                } else if (model.format === "asmjs") {
                    inspectEntryMeta(db, model.cacheKey, (jsMeta) => {
                        const isCached = Boolean(jsMeta.exists && jsMeta.bytes > 0);
                        const sizeMB = isCached ? (jsMeta.bytes / 1048576).toFixed(2) : 0;
                        finish({
                            isCached,
                            jsStatus: isCached ? `💾 Saved in IndexedDB (${sizeMB} MB)` : "○ Not Downloaded",
                            wasmStatus: "— (Pure JS / No WASM)",
                            totalMB: sizeMB
                        });
                    });
                } else {
                    const jsKey = model.cacheKey + "_js";
                    const wasmKey = model.cacheKey + "_wasm";
                    const workerKey = model.workerUrl ? (model.cacheKey + "_worker_js") : "";
                    const isBundled = (model.id === "sf19_lite" && !!getBundledSfJs());
                    const finishWasm = (jsMeta) => {
                        inspectEntryMeta(db, wasmKey, (wasmMeta) => {
                            const finishAll = (workerMeta) => {
                                const hasJs = isBundled || Boolean(jsMeta.exists && jsMeta.bytes > 0);
                                const hasWorker = !workerKey || Boolean(workerMeta?.exists && workerMeta.bytes > 0);
                                const wasmBytes = wasmMeta.bytes || 0;
                                const hasWasm = Boolean(wasmMeta.exists && wasmBytes > 10000);
                                const jsBase = isBundled ? "📦 Bundled (@resource)" : (jsMeta.exists ? `💾 Saved in IndexedDB (${(jsMeta.bytes / 1024).toFixed(1)} KB)` : "○ Not Downloaded");
                                const jsText = workerKey ? `${jsBase}${hasWorker ? " + Worker" : " (Worker missing)"}` : jsBase;
                                const wasmMB = wasmBytes > 0 ? (wasmBytes / 1048576).toFixed(2) : 0;
                                const wasmText = wasmMeta.exists ? `💾 Saved in IndexedDB (${wasmMB} MB)` : "○ Not Downloaded";
                                finish({
                                    isCached: hasJs && hasWasm && hasWorker,
                                    jsStatus: jsText,
                                    wasmStatus: wasmText,
                                    totalMB: wasmMB
                                });
                            };
                            if (workerKey) inspectEntryMeta(db, workerKey, finishAll);
                            else finishAll(null);
                        });
                    };
                    if (isBundled) finishWasm({ exists: true, bytes: 0 });
                    else inspectEntryMeta(db, jsKey, finishWasm);
                }
            });
        }

        function gmFetchTextPromise(url, opts = {}) {
            return new Promise((resolve, reject) => {
                registerLocalDlHandle(xhrText(url, resolve, reject, opts.progCb || null, [], opts));
            });
        }

        Object.assign(exports, {
            ORT_WASM_BIN_KEY,
            openCache,
            readCache,
            writeCache,
            deleteCache,
            deletePartialChunks,
            recordCacheMeta,
            invalidateStorageCache,
            resetCachedDb,
            isStaleIdbError,
            isQuotaIdbError,
            toExactArrayBuffer,
            peekModelStorage,
            formatTransferRate,
            gmRequest,
            getLocalServerUrls,
            probeLocalServerOnce,
            getCdnMirrorUrls,
            isValidBinaryPayload,
            cancelActiveLocalDownloads,
            registerLocalDlHandle,
            xhrText,
            xhrBinaryViaFetch,
            xhrBinaryChunked,
            xhrBinary,
            getBundledSfJs,
            updateProgressUI,
            inspectModelStorage,
            gmFetchTextPromise
        });
    });

    // --- module: engines/maia3.js ---
    __BC.define("engines/maia3.js", function (module, exports, require) {
        const { state } = require("core/state.js");
        const { revokeEngineBlobUrls } = require("engines/engine-core.js");
        const { ORT_WASM_BIN_KEY, readCache, writeCache, deleteCache, toExactArrayBuffer, registerLocalDlHandle, xhrBinary, updateProgressUI, gmFetchTextPromise } = require("engines/cache-download.js");

        function _saveSlimOrtBundle(db, slimBundle, rawWasmBuf, cacheKey = "maia3_js_bundle_v020_ort1220_r5") {
            // Store the ~10.8MB ORT WASM binary separately (OPFS / chunked IDB) so iOS Safari never has to clone a giant ArrayBuffer nested inside a JS object.
            const metaBundle = { ...slimBundle, hasOrtWasmSep: true, ortWasmBytes: rawWasmBuf.byteLength || 0 };
            delete metaBundle.ortWasm;
            delete metaBundle.ortMjs;
            delete metaBundle.modules;
            delete metaBundle._needsInitialSave;
            writeCache(db, ORT_WASM_BIN_KEY, rawWasmBuf, (wasmRes) => {
                if (!wasmRes?.ok) {
                    state._rtCacheSaveWarning = wasmRes?.quota
                        ? "Storage quota full — Maia-3 runtime not saved across refresh."
                        : `Runtime cache save failed (${wasmRes?.errorName || "IDB error"}) — running in RAM only.`;
                    return;
                }
                writeCache(db, cacheKey, metaBundle, (res) => {
                    if (res?.ok) {
                        state._rtCacheSaveWarning = "";
                        try { deleteCache(db, "ort_mjs_1220"); } catch (_) {}
                    } else {
                        state._rtCacheSaveWarning = res?.quota
                            ? "Storage quota full — Maia-3 runtime not saved across refresh."
                            : `Runtime cache save failed (${res?.errorName || "IDB error"}) — running in RAM only.`;
                    }
                });
            });
        }

        async function buildMaia3RuntimeBundle(db, isCancelled = () => false, opts = {}) {
            const cacheKey = "maia3_js_bundle_v020_ort1220_r5";
            const progScale = opts.progCb || ((pct, phase, detail) => updateProgressUI(pct, phase, detail));
            if (db) {
                const cached = await new Promise(res => readCache(db, cacheKey, (_, v) => res(v)));
                if (cached && cached.entryUrl && cached.ortEntryUrl) {
                    const hasRaw = Boolean(cached?.modules && cached?.ortMjs && cached.ortMjs.length > 1000);
                    const hasCjs = Boolean(cached?.cjsModules && cached?.cjsOrtMjs && cached.cjsOrtMjs.length > 1000);
                    if (hasRaw || hasCjs) {
                        let wasmVal = cached.ortWasm || null;
                        if (!wasmVal && cached.hasOrtWasmSep) {
                            wasmVal = await new Promise(res => readCache(db, ORT_WASM_BIN_KEY, (_, v) => res(v)));
                        }
                        const wasmLen = wasmVal ? (wasmVal.byteLength || wasmVal.length || 0) : 0;
                        if (wasmLen > 100000) {
                            return { ...cached, ortWasm: wasmVal };
                        }
                    }
                }
            }
            const PKG_ROOT = "https://cdn.jsdelivr.net/npm/maia3-js@0.2.0/";
            let entrySubpath = "./dist/web/index.web.js";
            try {
                progScale(6, "Reading Maia-3 Manifest", "package.json");
                const pkg = JSON.parse(await gmFetchTextPromise(PKG_ROOT + "package.json"));
                const webExp = pkg?.exports?.["./web"];
                if (typeof webExp === "string") entrySubpath = webExp;
                else if (webExp && typeof webExp === "object") entrySubpath = webExp.import || webExp.default || entrySubpath;
            } catch (_) {}
            const ENTRY_URL = new URL(entrySubpath, PKG_ROOT).href;
            const CHESS_ESM_URL = "https://cdn.jsdelivr.net/npm/chess.js/+esm";
            const ORT_VER = "1.22.0";
            const ORT_ESM_URL = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VER}/dist/ort.wasm.min.mjs`;
            const ORT_MJS_URL = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VER}/dist/ort-wasm-simd-threaded.mjs`;
            const ORT_WASM_URL = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VER}/dist/ort-wasm-simd-threaded.wasm`;

            const modules = {};
            const inflightMods = new Map();
            const importRe = /(?:(?:^|[\s;{}(),])(?:import|export)\b(?:[\s*{][^"';]*?\bfrom)?\s*|\bimport\s*\(\s*)["']([^"']+)["']/gm;
            const isResolvableSpec = (spec) => Boolean(
                spec && (
                    spec === "chess.js" || spec.startsWith("chess.js/") ||
                    spec === "onnxruntime-web" || spec.startsWith("onnxruntime-web/") ||
                    spec.startsWith(".") || spec.startsWith("/") ||
                    spec.startsWith("http://") || spec.startsWith("https://")
                )
            );
            const normalizeUrl = (spec, base) => {
                if (spec === "onnxruntime-web" || spec.startsWith("onnxruntime-web/")) return ORT_ESM_URL;
                if (spec === "chess.js" || spec.startsWith("chess.js/")) return CHESS_ESM_URL;
                const abs = new URL(spec, base).href;
                if (abs.includes("/onnxruntime-web")) return ORT_ESM_URL;
                return abs;
            };

            const fetchModule = (url) => {
                if (modules[url]) return Promise.resolve();
                if (inflightMods.has(url)) return inflightMods.get(url);
                const p = (async () => {
                    if (isCancelled()) throw new Error("Cancelled");
                    const shortName = url.split("/").filter(Boolean).slice(-2).join("/");
                    progScale(Math.min(20, 8 + Object.keys(modules).length * 2), "Downloading Maia-3 Runtime", shortName);
                    const code = await gmFetchTextPromise(url);
                    if (isCancelled()) throw new Error("Cancelled");
                    const deps = [];
                    importRe.lastIndex = 0;
                    let match;
                    while ((match = importRe.exec(code)) !== null) {
                        const spec = match[1];
                        if (isResolvableSpec(spec)) {
                            const depUrl = normalizeUrl(spec, url);
                            if (!deps.includes(depUrl)) deps.push(depUrl);
                        }
                    }
                    modules[url] = code;
                    if (deps.length) {
                        await Promise.all(deps.map(fetchModule));
                    }
                })();
                inflightMods.set(url, p);
                return p;
            };

            progScale(8, "Downloading Maia-3 Runtime & ONNX", "Fetching modules...");
            const ortWasmPromise = new Promise((resolve, reject) => {
                registerLocalDlHandle(xhrBinary(
                    ORT_WASM_URL,
                    resolve,
                    reject,
                    (pct, txt) => {
                        if (!isCancelled()) progScale(10 + Math.round(pct * 0.24), "Downloading ONNX Runtime WASM", txt);
                    },
                    [],
                    { approxBytes: 10860000, db, cacheKey: "ort_wasm_1220" }
                ));
            });
            const ortMjsPromise = (async () => {
                if (db) {
                    const cachedMjs = await new Promise(res => readCache(db, "ort_mjs_1220", (_, v) => res(v)));
                    if (typeof cachedMjs === "string" && cachedMjs.length > 1000) return cachedMjs;
                }
                const mjsTxt = await gmFetchTextPromise(ORT_MJS_URL, {
                    approxBytes: 70000,
                    progCb: (_pct, detail) => {
                        if (!isCancelled()) progScale(Math.max(state._loadingPct || 12, 12), "Downloading ONNX Runtime JS", detail || "ort-wasm-simd-threaded.mjs");
                    }
                });
                if (db && typeof mjsTxt === "string" && mjsTxt.length > 1000) writeCache(db, "ort_mjs_1220", mjsTxt);
                return mjsTxt;
            })();

            const [, , ortMjs, ortWasm] = await Promise.all([
                fetchModule(ENTRY_URL),
                fetchModule(ORT_ESM_URL),
                ortMjsPromise,
                ortWasmPromise
            ]);
            if (isCancelled()) throw new Error("Cancelled");

            const wasmLen = ortWasm ? (ortWasm.byteLength || ortWasm.length || 0) : 0;
            if (wasmLen < 100000) throw new Error(`Invalid ONNX Runtime WASM size (${wasmLen} bytes)`);
            const wasmBuf = toExactArrayBuffer(ortWasm) || ortWasm;
            const bundle = { entryUrl: ENTRY_URL, ortEntryUrl: ORT_ESM_URL, chessEsmUrl: CHESS_ESM_URL, ortMjsUrl: ORT_MJS_URL, modules, ortMjs, ortWasm: wasmBuf };
            // Defer persisting only when the caller explicitly passes deferSave (before spawnMaia3Worker transpiles it once).
            if (db && opts.deferSave) {
                bundle._needsInitialSave = true;
            } else if (db) {
                _saveSlimOrtBundle(db, bundle, wasmBuf.slice(0), cacheKey);
            }
            return bundle;
        }

        function _makeOrtTranspiler(bundle) {
            const isResolvableSpec = (spec) => Boolean(
                spec && (
                    spec === "chess.js" || spec.startsWith("chess.js/") ||
                    spec === "onnxruntime-web" || spec.startsWith("onnxruntime-web/") ||
                    spec.startsWith(".") || spec.startsWith("/") ||
                    spec.startsWith("http://") || spec.startsWith("https://")
                )
            );
            const normalizeUrl = (spec, base) => {
                if (spec === "onnxruntime-web" || spec.startsWith("onnxruntime-web/")) return bundle.ortEntryUrl;
                if (spec === "chess.js" || spec.startsWith("chess.js/")) return bundle.chessEsmUrl;
                const abs = new URL(spec, base).href;
                if (abs.includes("/onnxruntime-web")) return bundle.ortEntryUrl;
                return abs;
            };

            return (rawCode, modUrl, dynImportFnName) => {
                const n = rawCode.length;
                let out = "";
                let i = 0;
                let braceDepth = 0, parenDepth = 0, bracketDepth = 0;
                let lastSigChar = "", lastWord = "", canRegexAfterParen = false, wasIncDec = false, wasPropAccess = false;
                const tplBraceStack = [];
                const parenCondStack = [];
                const regexPrevWords = new Set(["return", "throw", "case", "in", "of", "typeof", "void", "delete", "else", "do", "await", "yield", "new", "instanceof"]);
                const condWords = new Set(["if", "while", "for", "with"]);
                const deferredExports = [];
                let seq = 0;

                const skipWs = (pos) => {
                    while (pos < n) {
                        if (/\s/.test(rawCode[pos])) { pos++; continue; }
                        if (rawCode[pos] === "/" && rawCode[pos + 1] === "/") {
                            const nl = rawCode.indexOf("\n", pos + 2);
                            pos = (nl === -1) ? n : nl + 1;
                            continue;
                        }
                        if (rawCode[pos] === "/" && rawCode[pos + 1] === "*") {
                            const ce = rawCode.indexOf("*/", pos + 2);
                            pos = (ce === -1) ? n : ce + 2;
                            continue;
                        }
                        break;
                    }
                    return pos;
                };
                const readStr = (pos) => {
                    const q = rawCode[pos];
                    let j = pos + 1;
                    while (j < n) {
                        if (rawCode[j] === "\\") { j += 2; continue; }
                        if (rawCode[j] === q) { j++; break; }
                        j++;
                    }
                    return { end: j, val: rawCode.slice(pos + 1, j - 1) };
                };
                const scanTemplateChunk = (startPos) => {
                    let j = startPos;
                    while (j < n) {
                        if (rawCode[j] === "\\") { j += 2; continue; }
                        if (rawCode[j] === "`") {
                            out += rawCode.slice(startPos, j + 1);
                            lastSigChar = "`"; lastWord = ""; canRegexAfterParen = false; wasIncDec = false; wasPropAccess = false;
                            return j + 1;
                        }
                        if (rawCode[j] === "$" && rawCode[j + 1] === "{") {
                            out += rawCode.slice(startPos, j + 2);
                            tplBraceStack.push(braceDepth);
                            braceDepth++;
                            lastSigChar = "{"; lastWord = ""; canRegexAfterParen = false; wasIncDec = false; wasPropAccess = false;
                            return j + 2;
                        }
                        j++;
                    }
                    out += rawCode.slice(startPos);
                    return n;
                };
                const resolveSpec = (spec) => isResolvableSpec(spec) ? normalizeUrl(spec, modUrl) : spec;
                const addExportProp = (expName, localName) => {
                    deferredExports.push(`Object.defineProperty(__exp,${JSON.stringify(expName)},{enumerable:true,configurable:true,get:function(){return ${localName};}});`);
                };
                const parseSpecList = (inner) => inner.split(",").map(s => s.trim()).filter(Boolean).map(item => {
                    const mAs = item.match(/^([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)$/);
                    return mAs ? { local: mAs[1], exported: mAs[2] } : { local: item, exported: item };
                });
                const extractDeclNames = (declText) => {
                    const names = [];
                    let p = 0, len = declText.length, bd = 0, pd = 0, kd = 0, inInit = false;
                    const skipW = () => { while (p < len && /\s/.test(declText[p])) p++; };
                    while (p < len) {
                        skipW();
                        if (p >= len) break;
                        const ch = declText[p];
                        if (ch === "'" || ch === '"' || ch === "`") {
                            p++; while (p < len) { if (declText[p] === "\\") p += 2; else if (declText[p] === ch) { p++; break; } else p++; }
                            continue;
                        }
                        if (ch === "(") { pd++; p++; continue; }
                        if (ch === ")") { pd = Math.max(0, pd - 1); p++; continue; }
                        if (ch === "[") { kd++; p++; continue; }
                        if (ch === "]") { kd = Math.max(0, kd - 1); p++; continue; }
                        if (ch === "{") { bd++; p++; continue; }
                        if (ch === "}") { bd = Math.max(0, bd - 1); p++; continue; }
                        if (ch === "=" && pd === 0 && bd === 0 && kd === 0) { inInit = true; p++; continue; }
                        if (ch === "," && pd === 0 && bd === 0 && kd === 0) { inInit = false; p++; continue; }
                        if (ch === ";" && pd === 0 && bd === 0 && kd === 0) break;
                        if (!inInit && /[A-Za-z_$]/.test(ch)) {
                            const s = p;
                            while (p < len && /[A-Za-z0-9_$]/.test(declText[p])) p++;
                            const id = declText.slice(s, p);
                            skipW();
                            if (bd > 0 && declText[p] === ":") { p++; continue; }
                            if (bd > 0 && declText[p] === "=") {
                                names.push(id);
                                let subD = 0; p++;
                                while (p < len) {
                                    const c2 = declText[p];
                                    if (c2 === "'" || c2 === '"' || c2 === "`") {
                                        p++; while (p < len) { if (declText[p] === "\\") p += 2; else if (declText[p] === c2) { p++; break; } else p++; }
                                        continue;
                                    }
                                    if (c2 === "(" || c2 === "[" || c2 === "{") subD++;
                                    else if (c2 === ")" || c2 === "]" || c2 === "}") { if (subD === 0) break; subD--; }
                                    else if (c2 === "," && subD === 0) break;
                                    p++;
                                }
                                continue;
                            }
                            names.push(id);
                            continue;
                        }
                        p++;
                    }
                    return names;
                };

                while (i < n) {
                    const ch = rawCode[i];
                    if (ch === "'" || ch === '"') {
                        const q = ch;
                        let j = i + 1;
                        while (j < n) {
                            if (rawCode[j] === "\\") { j += 2; continue; }
                            if (rawCode[j] === q) { j++; break; }
                            j++;
                        }
                        out += rawCode.slice(i, j);
                        lastSigChar = q; lastWord = ""; canRegexAfterParen = false; wasIncDec = false; wasPropAccess = false; i = j;
                        continue;
                    }
                    if (ch === "`") {
                        out += "`";
                        i = scanTemplateChunk(i + 1);
                        continue;
                    }
                    if (ch === "/" && rawCode[i + 1] === "/") {
                        const nl = rawCode.indexOf("\n", i + 2);
                        const end = nl === -1 ? n : nl;
                        out += rawCode.slice(i, end);
                        i = end;
                        continue;
                    }
                    if (ch === "/" && rawCode[i + 1] === "*") {
                        const ce = rawCode.indexOf("*/", i + 2);
                        const end = ce === -1 ? n : ce + 2;
                        out += rawCode.slice(i, end);
                        i = end;
                        continue;
                    }
                    const isRegexStart = (ch === "/" && (
                        !lastSigChar ||
                        canRegexAfterParen ||
                        (!wasIncDec && "(=,:![!&|?;{}~+-*%<>^".includes(lastSigChar)) ||
                        regexPrevWords.has(lastWord)
                    ));
                    if (isRegexStart) {
                        let j = i + 1, inClass = false;
                        while (j < n) {
                            if (rawCode[j] === "\\") { j += 2; continue; }
                            if (rawCode[j] === "[") inClass = true;
                            else if (rawCode[j] === "]") inClass = false;
                            else if (rawCode[j] === "/" && !inClass) { j++; break; }
                            j++;
                        }
                        while (j < n && /[a-z]/i.test(rawCode[j])) j++;
                        out += rawCode.slice(i, j);
                        lastSigChar = "/"; lastWord = ""; canRegexAfterParen = false; wasIncDec = false; wasPropAccess = false; i = j;
                        continue;
                    }
                    if (ch === "{") { braceDepth++; out += ch; lastSigChar = ch; lastWord = ""; canRegexAfterParen = false; wasIncDec = false; wasPropAccess = false; i++; continue; }
                    if (ch === "}") {
                        braceDepth = Math.max(0, braceDepth - 1);
                        out += ch;
                        if (tplBraceStack.length && braceDepth === tplBraceStack[tplBraceStack.length - 1]) {
                            tplBraceStack.pop();
                            i = scanTemplateChunk(i + 1);
                            continue;
                        }
                        lastSigChar = ch; lastWord = ""; canRegexAfterParen = false; wasIncDec = false; wasPropAccess = false; i++; continue;
                    }
                    if (ch === "(") { parenCondStack.push(condWords.has(lastWord)); parenDepth++; out += ch; lastSigChar = ch; lastWord = ""; canRegexAfterParen = false; wasIncDec = false; wasPropAccess = false; i++; continue; }
                    if (ch === ")") { canRegexAfterParen = Boolean(parenCondStack.pop()); parenDepth = Math.max(0, parenDepth - 1); out += ch; lastSigChar = ch; lastWord = ""; wasIncDec = false; wasPropAccess = false; i++; continue; }
                    if (ch === "[") { bracketDepth++; out += ch; lastSigChar = ch; lastWord = ""; canRegexAfterParen = false; wasIncDec = false; wasPropAccess = false; i++; continue; }
                    if (ch === "]") { bracketDepth = Math.max(0, bracketDepth - 1); out += ch; lastSigChar = ch; lastWord = ""; canRegexAfterParen = false; wasIncDec = false; wasPropAccess = false; i++; continue; }
                    if ((ch === "+" && rawCode[i + 1] === "+") || (ch === "-" && rawCode[i + 1] === "-")) {
                        out += rawCode.slice(i, i + 2);
                        lastSigChar = ch; lastWord = ""; canRegexAfterParen = false; wasIncDec = true; wasPropAccess = false; i += 2;
                        continue;
                    }

                    if (/[A-Za-z_$]/.test(ch)) {
                        let j = i + 1;
                        while (j < n && /[A-Za-z0-9_$]/.test(rawCode[j])) j++;
                        const word = rawCode.slice(i, j);
                        if (word === "import" && !wasPropAccess && lastSigChar !== ".") {
                            const k = skipWs(j);
                            if (rawCode[k] === "(") {
                                out += dynImportFnName + "(";
                                parenDepth++;
                                lastSigChar = "("; lastWord = ""; wasPropAccess = false; i = k + 1;
                                continue;
                            }
                            if (rawCode[k] === "." && rawCode.slice(k + 1, k + 5) === "meta" && !/[A-Za-z0-9_$]/.test(rawCode[k + 5] || "")) {
                                const k2 = skipWs(k + 5);
                                if (rawCode[k2] === "." && rawCode.slice(k2 + 1, k2 + 4) === "url" && !/[A-Za-z0-9_$]/.test(rawCode[k2 + 4] || "")) {
                                    out += JSON.stringify(modUrl);
                                    lastSigChar = '"'; lastWord = ""; wasPropAccess = false; i = k2 + 4;
                                    continue;
                                }
                                out += `({url:${JSON.stringify(modUrl)}})`;
                                lastSigChar = ")"; lastWord = ""; wasPropAccess = false; i = k + 5;
                                continue;
                            }
                            if (braceDepth === 0 && parenDepth === 0 && bracketDepth === 0) {
                                if (rawCode[k] === "'" || rawCode[k] === '"') {
                                    const str = readStr(k);
                                    let end = skipWs(str.end);
                                    if (rawCode[end] === ";") end++;
                                    out += `await __req(${JSON.stringify(resolveSpec(str.val))});`;
                                    lastSigChar = ";"; lastWord = ""; wasPropAccess = false; i = end;
                                    continue;
                                }
                                let p = k, bd = 0;
                                while (p < n) {
                                    const c = rawCode[p];
                                    if (c === "{") { bd++; p++; continue; }
                                    if (c === "}") { bd = Math.max(0, bd - 1); p++; continue; }
                                    if (bd === 0 && /[A-Za-z_$]/.test(c)) {
                                        let q = p + 1;
                                        while (q < n && /[A-Za-z0-9_$]/.test(rawCode[q])) q++;
                                        if (rawCode.slice(p, q) === "from") {
                                            const qs = skipWs(q);
                                            if (rawCode[qs] === "'" || rawCode[qs] === '"') {
                                                const clause = rawCode.slice(k, p).trim();
                                                const str = readStr(qs);
                                                const target = JSON.stringify(resolveSpec(str.val));
                                                let end = skipWs(str.end);
                                                if (rawCode[end] === ";") end++;
                                                const nsM = clause.match(/^\*\s*as\s+([A-Za-z_$][\w$]*)$/);
                                                const braceOnly = clause.startsWith("{") && clause.endsWith("}");
                                                if (nsM) {
                                                    out += `var ${nsM[1]}=await __req(${target});`;
                                                } else if (braceOnly) {
                                                    const inner = clause.slice(1, -1).replace(/\b([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)/g, "$1:$2");
                                                    out += `var {${inner}}=await __req(${target});`;
                                                } else {
                                                    const commaIdx = clause.indexOf(",");
                                                    if (commaIdx === -1) {
                                                        out += `var ${clause}=await __reqDef(${target});`;
                                                    } else {
                                                        const defName = clause.slice(0, commaIdx).trim();
                                                        const rest = clause.slice(commaIdx + 1).trim();
                                                        const tmp = `__imp${++seq}`;
                                                        const restNs = rest.match(/^\*\s*as\s+([A-Za-z_$][\w$]*)$/);
                                                        const restInner = rest.startsWith("{") ? rest.slice(1, -1).replace(/\b([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)/g, "$1:$2") : "";
                                                        out += `var ${tmp}=await __req(${target}),${defName}=(${tmp}&&"default"in ${tmp}?${tmp}.default:${tmp}),${restNs ? `${restNs[1]}=${tmp}` : `{${restInner}}=${tmp}`};`;
                                                    }
                                                }
                                                lastSigChar = ";"; lastWord = ""; wasPropAccess = false; i = end;
                                                p = -1;
                                                break;
                                            }
                                        }
                                        p = q;
                                        continue;
                                    }
                                    p++;
                                }
                                if (p === -1) continue;
                            }
                        } else if (word === "export" && !wasPropAccess && lastSigChar !== "." && braceDepth === 0 && parenDepth === 0 && bracketDepth === 0) {
                            const k = skipWs(j);
                            const restHead = rawCode.slice(k, k + 24);
                            if (/^default(?![A-Za-z0-9_$])/.test(restHead)) {
                                const k2 = skipWs(k + 7);
                                out += "__exp.default=";
                                lastSigChar = "="; lastWord = ""; wasPropAccess = false; i = k2;
                                continue;
                            }
                            if (rawCode[k] === "*") {
                                let p = skipWs(k + 1), nsName = null;
                                if (rawCode.slice(p, p + 2) === "as" && !/[A-Za-z0-9_$]/.test(rawCode[p + 2] || "")) {
                                    p = skipWs(p + 2);
                                    const s = p;
                                    while (p < n && /[A-Za-z0-9_$]/.test(rawCode[p])) p++;
                                    nsName = rawCode.slice(s, p);
                                    p = skipWs(p);
                                }
                                if (rawCode.slice(p, p + 4) === "from") {
                                    const qs = skipWs(p + 4);
                                    if (rawCode[qs] === "'" || rawCode[qs] === '"') {
                                        const str = readStr(qs);
                                        const target = JSON.stringify(resolveSpec(str.val));
                                        let end = skipWs(str.end);
                                        if (rawCode[end] === ";") end++;
                                        out += nsName ? `__exp[${JSON.stringify(nsName)}]=await __req(${target});` : `Object.assign(__exp,await __req(${target}));`;
                                        lastSigChar = ";"; lastWord = ""; wasPropAccess = false; i = end;
                                        continue;
                                    }
                                }
                            }
                            if (rawCode[k] === "{") {
                                const closeB = rawCode.indexOf("}", k + 1);
                                if (closeB !== -1) {
                                    const specs = parseSpecList(rawCode.slice(k + 1, closeB));
                                    const afterB = skipWs(closeB + 1);
                                    if (rawCode.slice(afterB, afterB + 4) === "from" && !/[A-Za-z0-9_$]/.test(rawCode[afterB + 4] || "")) {
                                        const qs = skipWs(afterB + 4);
                                        if (rawCode[qs] === "'" || rawCode[qs] === '"') {
                                            const str = readStr(qs);
                                            const target = JSON.stringify(resolveSpec(str.val));
                                            let end = skipWs(str.end);
                                            if (rawCode[end] === ";") end++;
                                            const tmp = `__re${++seq}`;
                                            const assigns = specs.map(sp => `__exp[${JSON.stringify(sp.exported)}]=${tmp}[${JSON.stringify(sp.local)}];`).join("");
                                            out += `var ${tmp}=await __req(${target});${assigns}`;
                                            lastSigChar = ";"; lastWord = ""; wasPropAccess = false; i = end;
                                            continue;
                                        }
                                    }
                                    for (const sp of specs) addExportProp(sp.exported, sp.local);
                                    let end = afterB;
                                    if (rawCode[end] === ";") end++;
                                    lastSigChar = ";"; lastWord = ""; wasPropAccess = false; i = end;
                                    continue;
                                }
                            }
                            const kwM = rawCode.slice(k, k + 128).match(/^(?:(async)\s+)?(function|class)(?:\s*\*)?\s+([A-Za-z_$][\w$]*)/);
                            if (kwM) {
                                addExportProp(kwM[3], kwM[3]);
                                lastSigChar = ";"; lastWord = ""; wasPropAccess = false; i = k;
                                continue;
                            }
                            const declM = rawCode.slice(k, k + 12).match(/^(const|let|var)(?![A-Za-z0-9_$])/);
                            if (declM) {
                                const declStart = skipWs(k + declM[1].length);
                                let p = declStart, bd = 0, pd = 0, kd = 0;
                                while (p < n) {
                                    const c = rawCode[p];
                                    if (c === "'" || c === '"' || c === "`") {
                                        p++; while (p < n) { if (rawCode[p] === "\\") p += 2; else if (rawCode[p] === c) { p++; break; } else p++; }
                                        continue;
                                    }
                                    if (c === "{") bd++;
                                    else if (c === "}") bd = Math.max(0, bd - 1);
                                    else if (c === "(") pd++;
                                    else if (c === ")") pd = Math.max(0, pd - 1);
                                    else if (c === "[") kd++;
                                    else if (c === "]") kd = Math.max(0, kd - 1);
                                    else if (c === ";" && bd === 0 && pd === 0 && kd === 0) break;
                                    p++;
                                }
                                extractDeclNames(rawCode.slice(declStart, p)).forEach(nm => addExportProp(nm, nm));
                                lastSigChar = ";"; lastWord = ""; wasPropAccess = false; i = k;
                                continue;
                            }
                        }
                        out += word;
                        lastSigChar = word[word.length - 1]; lastWord = wasPropAccess ? "" : word; wasPropAccess = false; i = j;
                        continue;
                    }
                    if (!/\s/.test(ch)) { wasPropAccess = (ch === "."); lastSigChar = ch; lastWord = ""; canRegexAfterParen = false; wasIncDec = false; }
                    out += ch;
                    i++;
                }
                if (deferredExports.length) out += "\n" + deferredExports.join("\n");
                return out;
            };
        }

        function ensureOrtCjsBundle(bundle, db) {
            if (!bundle) return bundle;
            const rawWasm = ArrayBuffer.isView(bundle.ortWasm)
                ? new Uint8Array(bundle.ortWasm.buffer, bundle.ortWasm.byteOffset, bundle.ortWasm.byteLength)
                : new Uint8Array(bundle.ortWasm || 0);
            const transpileEsmToCjs = _makeOrtTranspiler(bundle);
            let didTranspile = false;
            if (!bundle.cjsOrtMjs && bundle.ortMjs) {
                const ortMjsFixed = bundle.ortMjs.replace(/\bimport\.meta\.url\b/g, JSON.stringify(bundle.ortMjsUrl || ""));
                bundle.cjsOrtMjs = transpileEsmToCjs(ortMjsFixed, bundle.ortMjsUrl || "", "__noopDynImport");
                didTranspile = true;
            }
            if (!bundle.cjsModules && bundle.modules) {
                bundle.cjsModules = {};
                for (const modUrl of Object.keys(bundle.modules)) {
                    const rawCode = bundle.modules[modUrl];
                    if (!rawCode) continue;
                    const dynFn = (modUrl === bundle.ortEntryUrl) ? "__ortDynImport" : "__dyn";
                    bundle.cjsModules[modUrl] = transpileEsmToCjs(rawCode, modUrl, dynFn);
                }
                didTranspile = true;
            }
            if ((didTranspile || bundle._needsInitialSave) && db) {
                _saveSlimOrtBundle(db, bundle, rawWasm.slice().buffer, "maia3_js_bundle_v020_ort1220_r5");
            }
            return bundle;
        }

        function spawnMaia3Worker(bundle, model, db) {
            revokeEngineBlobUrls();
            const blobUrls = [];
            const transpileEsmToCjs = _makeOrtTranspiler(bundle);
            const rawWasm = ArrayBuffer.isView(bundle.ortWasm)
                ? new Uint8Array(bundle.ortWasm.buffer, bundle.ortWasm.byteOffset, bundle.ortWasm.byteLength)
                : new Uint8Array(bundle.ortWasm || 0);
            const parts = [];
            parts.push(
        `function _fmtMaiaErr(e) {
            if (!e) return "Unknown worker error";
            var inner = e.error || e.reason || null;
            if (inner) {
                if (typeof inner === "string") return inner;
                if (inner.message) return (inner.name ? inner.name + ": " : "") + inner.message;
                try { return String(inner); } catch (_) { return "Worker error"; }
            }
            return e.message || String(e);
        }
        self.addEventListener("error", function(err) {
            self.postMessage({ type: "error", message: _fmtMaiaErr(err) });
        });
        self.addEventListener("unhandledrejection", function(ev) {
            self.postMessage({ type: "error", message: "Unhandled Rejection: " + _fmtMaiaErr(ev) });
        });
        try {
        const _noopCache = {
            match: async () => undefined,
            matchAll: async () => [],
            put: async () => {},
            add: async () => {},
            addAll: async () => {},
            delete: async () => false,
            keys: async () => []
        };
        const _noopCaches = {
            open: async () => _noopCache,
            match: async () => undefined,
            has: async () => false,
            delete: async () => false,
            keys: async () => []
        };
        Object.defineProperty(self, "caches", { value: _noopCaches, configurable: true });
        } catch (_) {}

        const _origFetch = typeof self.fetch === "function" ? self.fetch.bind(self) : null;
        const _gmPending = new Map();
        let _gmSeq = 0;
        let _ortWasmBytes = null;

        self.fetch = function(input, init) {
        const url = (typeof input === "string") ? input : (input && input.url ? input.url : String(input));
        if ((url === "__ort_wasm_bin__" || (url.includes("ort-wasm") && url.endsWith(".wasm"))) && _ortWasmBytes && _ortWasmBytes.byteLength > 0) {
            return Promise.resolve(new Response(_ortWasmBytes, {
                status: 200,
                headers: {
                    "Content-Type": "application/wasm",
                    "Content-Length": String(_ortWasmBytes.byteLength)
                }
            }));
        }
        if (url.startsWith("blob:") || url.startsWith("data:")) {
            const _xhrFallback = () => new Promise((resolve, reject) => {
                try {
                    const x = new XMLHttpRequest();
                    x.open("GET", url, true);
                    x.responseType = "arraybuffer";
                    x.onload = () => {
                        if ((x.status === 200 || x.status === 0) && x.response) {
                            resolve(new Response(x.response, { status: 200, headers: { "Content-Type": url.includes(".wasm") ? "application/wasm" : "application/octet-stream" } }));
                        } else reject(new Error("Blob fetch HTTP " + x.status));
                    };
                    x.onerror = () => reject(new Error("Blob XHR failed"));
                    x.send();
                } catch (err) { reject(err); }
            });
            if (!_origFetch) return _xhrFallback();
            return _origFetch(input, init).then((r) => {
                if (!r || !r.ok) return _xhrFallback();
                if (url.includes(".wasm")) {
                    const ct = String(r.headers?.get?.("content-type") || "").toLowerCase();
                    if (!ct.includes("wasm")) return _xhrFallback();
                }
                return r;
            }).catch(_xhrFallback);
        }
        return new Promise((resolve, reject) => {
            const id = ++_gmSeq;
            _gmPending.set(id, { resolve, reject, url });
            self.postMessage({ type: "gm_fetch", id, url });
        });
        };

        const __noopDynImport = () => Promise.reject(new Error("Dynamic import unsupported"));
        const __mods = Object.create(null);
        const __modPromises = Object.create(null);
        const __modFactories = Object.create(null);
        async function __req(id, stack) {
        if (__mods[id]) {
            if (__modPromises[id] && (!stack || !stack.has(id))) await __modPromises[id];
            return __mods[id];
        }
        const fn = __modFactories[id];
        if (!fn) throw new Error("Missing bundled module: " + id);
        const exp = { __esModule: true };
        __mods[id] = exp;
        const nextStack = new Set(stack);
        nextStack.add(id);
        const reqScoped = (dep) => __req(dep, nextStack);
        const reqDefScoped = async (dep) => {
            const m = await __req(dep, nextStack);
            return (m && "default" in m) ? m.default : m;
        };
        const dynScoped = (u) => __modDynImport(u, id);
        const p = (async () => { await fn(reqScoped, reqDefScoped, exp, dynScoped); })();
        __modPromises[id] = p;
        await p;
        return exp;
        }
        const __ortDynImport = async (u) => {
        const s = String(u || "");
        if (!s || s === "__ort_wasm_mjs__" || s.includes("ort-wasm")) return await __req("__ort_wasm_mjs__");
        throw new Error("Unexpected dynamic import in ORT worker: " + s);
        };
        const __modDynImport = async (u, baseUrl) => {
        const s = String(u || "");
        if (s === "onnxruntime-web" || s.startsWith("onnxruntime-web/")) return await __req(${JSON.stringify(bundle.ortEntryUrl)});
        if (s === "chess.js" || s.startsWith("chess.js/")) return await __req(${JSON.stringify(bundle.chessEsmUrl)});
        if (s === "__ort_wasm_mjs__" || s.includes("ort-wasm")) return await __req("__ort_wasm_mjs__");
        try {
            const abs = new URL(s, baseUrl).href;
            if (__modFactories[abs]) return await __req(abs);
        } catch (_) {}
        throw new Error("Dynamic import unsupported: " + s);
        };
        `
            );

            let didTranspile = false;
            if (!bundle.cjsOrtMjs) {
                const ortMjsFixed = bundle.ortMjs.replace(/\bimport\.meta\.url\b/g, JSON.stringify(bundle.ortMjsUrl || ""));
                bundle.cjsOrtMjs = transpileEsmToCjs(ortMjsFixed, bundle.ortMjsUrl || "", "__noopDynImport");
                didTranspile = true;
            }
            parts.push(`__modFactories["__ort_wasm_mjs__"] = async function(__req, __reqDef, __exp, __dyn) {\n"use strict";\n`, bundle.cjsOrtMjs, "\n};\n");

            if (!bundle.cjsModules) {
                bundle.cjsModules = {};
                for (const modUrl of Object.keys(bundle.modules)) {
                    const rawCode = bundle.modules[modUrl];
                    if (!rawCode) continue;
                    const dynFn = (modUrl === bundle.ortEntryUrl) ? "__ortDynImport" : "__dyn";
                    bundle.cjsModules[modUrl] = transpileEsmToCjs(rawCode, modUrl, dynFn);
                }
                didTranspile = true;
            }
            for (const modUrl of Object.keys(bundle.cjsModules)) {
                const cjsCode = bundle.cjsModules[modUrl];
                if (!cjsCode) continue;
                parts.push(`__modFactories[${JSON.stringify(modUrl)}] = async function(__req, __reqDef, __exp, __dyn) {\n"use strict";\n`, cjsCode, "\n};\n");
            }
            if ((didTranspile || bundle._needsInitialSave) && db) {
                _saveSlimOrtBundle(db, bundle, rawWasm.slice().buffer, "maia3_js_bundle_v020_ort1220_r5");
            }

            parts.push(
        `let ort = null, Maia3 = null, _maia = null, ChessCtor = null, __initPromise = null;
        const _lockedWasmPaths = { mjs: "__ort_wasm_mjs__", wasm: "__ort_wasm_bin__" };
        const __bootPromise = (async () => {
        ort = await __req(${JSON.stringify(bundle.ortEntryUrl)});
        const entryMod = await __req(${JSON.stringify(bundle.entryUrl)});
        Maia3 = entryMod.Maia3;
        try {
            const chessMod = await __req(${JSON.stringify(bundle.chessEsmUrl)});
            ChessCtor = chessMod?.Chess || chessMod?.default?.Chess || (typeof chessMod?.default === "function" ? chessMod.default : null);
        } catch (_) {}
        try {
            ort.env.wasm.numThreads = 1;
            ort.env.wasm.proxy = false;
            ort.env.wasm.wasmPaths = _lockedWasmPaths;
            Object.defineProperty(ort.env.wasm, "wasmPaths", { get: () => _lockedWasmPaths, set: () => {}, configurable: true });
            Object.defineProperty(ort.env.wasm, "numThreads", { get: () => 1, set: () => {}, configurable: true });
        } catch (_) {}
        })();
        __bootPromise.catch(() => {});

        self.onmessage = async (ev) => {
        const d = ev.data;
        if (!d || typeof d !== "object") return;
        if (d.type === "gm_fetch_res") {
            const p = _gmPending.get(d.id);
            if (!p) return;
            _gmPending.delete(d.id);
            if (!d.ok) {
                if (d.status && d.status >= 400) {
                    p.resolve(new Response(null, { status: d.status, statusText: d.statusText || "Error" }));
                } else {
                    p.reject(new Error(d.error || "Fetch failed"));
                }
                return;
            }
            if (!d.buffer || !d.buffer.byteLength || (p.url.includes(".onnx") && d.buffer.byteLength < 100000)) {
                p.reject(new Error("Empty or truncated buffer for " + p.url));
                return;
            }
            if (p.url.includes(".onnx")) {
                self.postMessage({ type: "phase", stage: "compiling", pct: 99, phase: "Compiling Maia-3 Model", detail: "Building ONNX session..." });
            }
            p.resolve(new Response(d.buffer, {
                status: d.status || 200,
                headers: {
                    "Content-Type": d.contentType || (p.url.endsWith(".wasm") ? "application/wasm" : "application/octet-stream"),
                    "Content-Length": String(d.buffer.byteLength)
                }
            }));
            return;
        }
        if (d.type === "init") {
            __initPromise = (async () => {
                self.postMessage({ type: "phase", stage: "booting", pct: 35, phase: "Booting Maia-3 Runtime", detail: "Loading ONNX Runtime modules..." });
                if (d.ortWasm) _ortWasmBytes = new Uint8Array(d.ortWasm);
                await __bootPromise;
                if (_ortWasmBytes && _ortWasmBytes.byteLength > 0 && ort && ort.env && ort.env.wasm) {
                    try { ort.env.wasm.wasmBinary = _ortWasmBytes; } catch (_) {}
                }
                const variant = d.variant || "5m";
                self.postMessage({ type: "phase", stage: "loading", pct: 35, phase: "Loading Maia-3 Model", detail: "Requesting model weights..." });
                const inst = new Maia3({
                    variant,
                    intraOpNumThreads: 1,
                    graphOptimizationLevel: (variant === "79m" || (d.isIos && variant !== "5m")) ? "basic" : "all",
                    onProgress: (loaded, total) => {
                        self.postMessage({ type: "progress", loaded, total });
                    }
                });
                await inst.load();
                _maia = inst;
            })();
            try {
                await __initPromise;
                self.postMessage({ type: "ready" });
            } catch (err) {
                const em = err?.message || String(err);
                const hint = (typeof WebAssembly === "undefined" || /simd|CompileError|WebAssembly/i.test(em))
                    ? " (WebAssembly SIMD is required for Maia-3 — unavailable in older WebKit or iOS Lockdown Mode. Use Stockfish 19 asm.js or Cloud mode.)"
                    : "";
                self.postMessage({ type: "error", message: em + hint });
            }
            return;
        }
        if (d.type === "predict") {
            try {
                await __bootPromise;
                if (__initPromise) await __initPromise;
                if (!_maia) throw new Error("Maia-3 not initialized");
                const cleanFenForChessJs = (rawFen) => {
                    if (!ChessCtor) return rawFen;
                    try { new ChessCtor(rawFen); return rawFen; } catch (_) {}
                    const parts = String(rawFen || "").trim().split(/\s+/);
                    if (parts.length < 2) return rawFen;
                    const rows = parts[0].split("/");
                    const expandRow = (r) => {
                        let out = "";
                        for (const ch of (r || "")) {
                            if (ch >= "1" && ch <= "8") out += ".".repeat(parseInt(ch, 10));
                            else out += ch;
                        }
                        return out.padEnd(8, ".").slice(0, 8);
                    };
                    if (rows.length === 8) {
                        const r0 = expandRow(rows[0]), r7 = expandRow(rows[7]);
                        let cast = "";
                        if (r7[4] === "K") { if (r7[7] === "R") cast += "K"; if (r7[0] === "R") cast += "Q"; }
                        if (r0[4] === "k") { if (r0[7] === "r") cast += "k"; if (r0[0] === "r") cast += "q"; }
                        const cand1 = parts[0] + " " + parts[1] + " " + (parts[2] || "-") + " - " + (parts[4] || 0) + " " + (parts[5] || 1);
                        try { new ChessCtor(cand1); return cand1; } catch (_) {}
                        const cand2 = parts[0] + " " + parts[1] + " " + (cast || "-") + " - " + (parts[4] || 0) + " " + (parts[5] || 1);
                        try { new ChessCtor(cand2); return cand2; } catch (_) {}
                    }
                    return rawFen;
                };
                // Keep only the contiguous trailing suffix so an invalid entry never splices a gap into Maia-3 history planes.
                const validFensOnly = (arr) => {
                    if (!Array.isArray(arr) || !arr.length) return [];
                    if (!ChessCtor) return arr.filter(Boolean);
                    const out = [];
                    for (let i = arr.length - 1; i >= 0; i--) {
                        const pf = arr[i];
                        if (!pf) break;
                        const fixed = cleanFenForChessJs(pf);
                        try { new ChessCtor(fixed); out.push(fixed); } catch (_) { break; }
                    }
                    return out.reverse();
                };
                const baseOpts = {
                    fen: cleanFenForChessJs(d.fen),
                    selfElo: d.selfElo || 1500,
                    oppoElo: d.oppoElo || 1500,
                    topK: 0
                };
                const opts = { ...baseOpts };
                if (Array.isArray(d.priorMoves) && d.priorMoves.length > 0) {
                    const allValidMoves = d.priorMoves.every(u => typeof u === "string" && /^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(u));
                    if (allValidMoves) opts.priorMoves = d.priorMoves;
                }
                if (!opts.priorMoves || opts.priorMoves.length === 0) {
                    delete opts.priorMoves;
                    const validPriors = validFensOnly(d.priorFens);
                    if (validPriors.length > 0) opts.priorFens = validPriors;
                }
                let res;
                const runPredict = async (o) => {
                    try {
                        return await _maia.predict(o);
                    } catch (e1) {
                        if (/call load\(\) before predict/i.test(e1?.message || String(e1 || ""))) {
                            await _maia.load();
                            return await _maia.predict(o);
                        }
                        throw e1;
                    }
                };
                try {
                    res = await runPredict(opts);
                } catch (predErr) {
                    if (opts.priorMoves && Array.isArray(d.priorFens) && d.priorFens.length > 0) {
                        try {
                            const validPriors = validFensOnly(d.priorFens);
                            res = validPriors.length ? await runPredict({ ...baseOpts, priorFens: validPriors }) : await runPredict(baseOpts);
                        } catch (_) {
                            res = await runPredict(baseOpts);
                        }
                    } else if (opts.priorFens) {
                        res = await runPredict(baseOpts);
                    } else {
                        throw predErr;
                    }
                }
                let cands = Array.isArray(res?.candidates) ? res.candidates : [];
                if (!cands.length && res?.moves && typeof res.moves.entries === "function") {
                    cands = Array.from(res.moves.entries())
                        .sort((a, b) => b[1] - a[1])
                        .slice(0, 24)
                        .map(([uci, probability]) => ({ uci, probability }));
                }
                self.postMessage({
                    type: "result",
                    reqId: d.reqId,
                    result: {
                        bestMove: res?.bestMove,
                        winProbability: res?.winProbability,
                        wdl: res?.wdl,
                        candidates: cands
                    }
                });
            } catch (err) {
                self.postMessage({ type: "error", reqId: d.reqId, message: err?.message || String(err) });
            }
        }
        };
        `
            );

            const workerBlobUrl = URL.createObjectURL(new Blob(parts, { type: "application/javascript" }));
            blobUrls.push(workerBlobUrl);
            state._engineBlobUrls = blobUrls;
            const w = new Worker(workerBlobUrl);
            w._maiaModel = model;
            w._maiaDb = db;
            w._ortWasmBytes = rawWasm;
            return w;
        }

        Object.assign(exports, {
            buildMaia3RuntimeBundle,
            _makeOrtTranspiler,
            ensureOrtCjsBundle,
            spawnMaia3Worker
        });
    });

    // --- module: engines/hivemind.js ---
    __BC.define("engines/hivemind.js", function (module, exports, require) {
        const { state } = require("core/state.js");
        const { ChessMini } = require("chess/chess-mini.js");
        const { isAttackedBy, fenToBoard64, stripFenPocket } = require("chess/board-fen.js");
        const { revokeEngineBlobUrls } = require("engines/engine-core.js");
        const { ensureOrtCjsBundle } = require("engines/maia3.js");

        const HIVEMIND_MODEL_URL = "https://huggingface.co/aminwoo/bughouse-twin-s-clock/resolve/main/twin-s-clock.onnx";
        const HIVEMIND_CHANNELS_PER_BOARD = 39;
        const HIVEMIND_TOTAL_CHANNELS = 78;
        const HIVEMIND_MAX_NUM_DROPS = 16.0;
        const HIVEMIND_MAX_NO_PROGRESS = 50.0;
        const HIVEMIND_POLICY_SIZE = 4672;

        // Exact order from aminwoo/hivemind src/hivemind/domain/move2planes.py
        const HM_DROPS = "pnrbq";
        const HM_QUEEN_DIRS = [
            [0, 1],   // N
            [1, 1],   // NE
            [1, 0],   // E
            [1, -1],  // SE
            [0, -1],  // S
            [-1, -1], // SW
            [-1, 0],  // W
            [-1, 1]   // NW
        ];
        const HM_KNIGHT_DIRS = [
            [1, 2],   // N
            [2, 1],   // NE
            [2, -1],  // E
            [1, -2],  // SE
            [-1, -2], // S
            [-2, -1], // SW
            [-2, 1],  // W
            [-1, 2]   // NW
        ];
        const HM_UNDERPROMO_DIRS = [
            [-1, 1],  // NW
            [0, 1],   // N
            [1, 1]    // NE
        ];
        const HM_PIECE_TYPES = ["p", "n", "b", "r", "q", "k"];
        const HM_POCKET_TYPES = ["p", "n", "b", "r", "q"];

        function sqNameToIdxA1(sq) {
            if (!sq || sq.length < 2) return -1;
            const f = sq.charCodeAt(0) - 97;
            const r = parseInt(sq[1], 10) - 1;
            if (f < 0 || f > 7 || r < 0 || r > 7) return -1;
            return r * 8 + f;
        }

        function orientSq(sqA1, flip) {
            return flip ? (sqA1 ^ 56) : sqA1;
        }

        function parseFenPocketMap(fen) {
            const counts = {
                w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
                b: { p: 0, n: 0, b: 0, r: 0, q: 0 }
            };
            const s = String(fen || "");
            const open = s.indexOf("[");
            if (open < 0) return counts;
            const close = s.indexOf("]", open);
            if (close < 0) return counts;
            const pocket = s.slice(open + 1, close);
            for (const ch of pocket) {
                const low = ch.toLowerCase();
                if (!(low in counts.w)) continue;
                if (ch === ch.toUpperCase()) counts.w[low]++;
                else counts.b[low]++;
            }
            return counts;
        }

        function parseFenMeta(fen) {
            // Preserve full FEN metadata (turn, castling, ep, halfmove, fullmove); stripFenPocket only returns the board-placement field.
            const rawParts = String(fen || "").trim().split(/\s+/);
            const boardPart = stripFenPocket(rawParts[0] || "").replace(/~/g, "");
            const turn = rawParts[1] === "b" ? "b" : "w";
            const castling = rawParts[2] || "-";
            const epRaw = rawParts[3] && rawParts[3] !== "-" ? rawParts[3].toLowerCase() : "-";
            const halfmove = Math.max(0, parseInt(rawParts[4], 10) || 0);
            const fullmove = Math.max(1, parseInt(rawParts[5], 10) || 1);
            const clean = `${boardPart} ${turn} ${castling} ${epRaw} ${halfmove} ${fullmove}`;
            const epSq = epRaw !== "-" ? sqNameToIdxA1(epRaw) : -1;
            const b64 = fenToBoard64(clean);
            return {
                clean,
                boardPart,
                turn,
                castling,
                epSq,
                halfmove,
                fullmove,
                b64,
                pockets: parseFenPocketMap(fen)
            };
        }

        function computeClockLeadPlane(leadMs, aheadMoveTimeMs) {
            if (!Number.isFinite(leadMs) || leadMs === 0) return 0;
            const denom = Math.max(100, Number(aheadMoveTimeMs) || 1500);
            const moves = Math.abs(leadMs) / denom;
            const size = Math.min(1.0, Math.log2(1.0 + moves) / 10.0);
            return leadMs > 0 ? size : -size;
        }

        function computeClockSpeedPlane(teamMoveTimeMs, oppMoveTimeMs) {
            const tm = Math.max(100, Number(teamMoveTimeMs) || 1500);
            const om = Math.max(100, Number(oppMoveTimeMs) || 1500);
            const raw = Math.log2(tm / om) / 5.0;
            return Math.max(-1.0, Math.min(1.0, raw));
        }

        function fillConstPlane(out, ch, val) {
            if (val === 0) return;
            const off = ch * 64;
            for (let i = 0; i < 64; i++) out[off + i] = val;
        }

        function encodeSingleBoardPlanes(out, baseCh, meta, firstColor, flip, shared) {
            const secondColor = firstColor === "w" ? "b" : "w";
            let ch = baseCh;

            // 0-11: Piece positions (first color P..K, second color P..K)
            const b64 = meta.b64;
            for (const color of [firstColor, secondColor]) {
                for (let pi = 0; pi < 6; pi++) {
                    const target = color === "w" ? HM_PIECE_TYPES[pi].toUpperCase() : HM_PIECE_TYPES[pi];
                    if (b64) {
                        const off = ch * 64;
                        for (let row = 0; row < 8; row++) {
                            const rankA1 = 7 - row;
                            for (let file = 0; file < 8; file++) {
                                if (b64[row * 8 + file] === target) {
                                    out[off + orientSq(rankA1 * 8 + file, flip)] = 1.0;
                                }
                            }
                        }
                    }
                    ch++;
                }
            }

            // 12-21: Pocket piece counts (P, N, B, R, Q / 16.0)
            for (const color of [firstColor, secondColor]) {
                const pk = meta.pockets[color];
                for (const pt of HM_POCKET_TYPES) {
                    fillConstPlane(out, ch, Math.min(1.0, (pk[pt] || 0) / HIVEMIND_MAX_NUM_DROPS));
                    ch++;
                }
            }

            // 22-23: Promoted pieces (first, second) — optional bitsets
            if (Array.isArray(shared.promoted?.[firstColor])) {
                const off = ch * 64;
                for (const sq of shared.promoted[firstColor]) out[off + orientSq(sq, flip)] = 1.0;
            }
            ch++;
            if (Array.isArray(shared.promoted?.[secondColor])) {
                const off = ch * 64;
                for (const sq of shared.promoted[secondColor]) out[off + orientSq(sq, flip)] = 1.0;
            }
            ch++;

            // 24: En passant square
            if (meta.epSq >= 0) {
                out[ch * 64 + orientSq(meta.epSq, flip)] = 1.0;
            }
            ch++;

            // 25: Side to move == firstColor
            fillConstPlane(out, ch, meta.turn === firstColor ? 1.0 : 0.0);
            ch++;

            // 26: Constant 1.0 plane
            fillConstPlane(out, ch, 1.0);
            ch++;

            // 27-30: Castling rights (first OO, first OOO, second OO, second OOO)
            const cast = meta.castling || "";
            const fOO = firstColor === "w" ? "K" : "k";
            const fOOO = firstColor === "w" ? "Q" : "q";
            const sOO = secondColor === "w" ? "K" : "k";
            const sOOO = secondColor === "w" ? "Q" : "q";
            fillConstPlane(out, ch++, cast.includes(fOO) ? 1.0 : 0.0);
            fillConstPlane(out, ch++, cast.includes(fOOO) ? 1.0 : 0.0);
            fillConstPlane(out, ch++, cast.includes(sOO) ? 1.0 : 0.0);
            fillConstPlane(out, ch++, cast.includes(sOOO) ? 1.0 : 0.0);

            // 31: Has time advantage (can sit)
            fillConstPlane(out, ch++, shared.hasTimeAdvantage ? 1.0 : 0.0);

            // 32-33: Last move from / to
            const lm = shared.lastMove;
            if (lm && typeof lm === "string" && lm.length >= 4) {
                const isDrop = lm.includes("@");
                if (!isDrop) {
                    const fIdx = sqNameToIdxA1(lm.slice(0, 2).toLowerCase());
                    if (fIdx >= 0) out[ch * 64 + orientSq(fIdx, flip)] = 1.0;
                }
                ch++;
                const tIdx = sqNameToIdxA1(lm.slice(2, 4).toLowerCase());
                if (tIdx >= 0) out[ch * 64 + orientSq(tIdx, flip)] = 1.0;
                ch++;
            } else {
                ch += 2;
            }

            // 34: Halfmove clock
            fillConstPlane(out, ch++, Math.min(meta.halfmove, HIVEMIND_MAX_NO_PROGRESS) / HIVEMIND_MAX_NO_PROGRESS);

            // 35-36: Repetition >= 2 and >= 3
            const rep = shared.repetitions || 0;
            fillConstPlane(out, ch++, rep >= 2 ? 1.0 : 0.0);
            fillConstPlane(out, ch++, rep >= 3 ? 1.0 : 0.0);

            // 37-38: Clock lead & speed planes
            fillConstPlane(out, ch++, shared.leadPlane);
            fillConstPlane(out, ch++, shared.speedPlane);
        }

        /**
         * Encodes both bughouse boards + 4-clock state into exact Float32Array[78 * 64]
         * matching aminwoo/hivemind engine/src/environment/planes.cc bit-for-bit.
         */
        function encodeHivemindPlanes(opts = {}) {
            const out = new Float32Array(HIVEMIND_TOTAL_CHANNELS * 64);
            const teamSide = (opts.teamSide === "b" || opts.teamSide === 2) ? "b" : "w";
            const oppSide = teamSide === "w" ? "b" : "w";
            const defaultStart = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR[] w KQkq - 0 1";
            const metaA = parseFenMeta(opts.fenA || defaultStart);
            const metaB = parseFenMeta(opts.fenB || defaultStart);

            const has4 = Number.isFinite(opts.myMs) && Number.isFinite(opts.myOppMs) &&
                Number.isFinite(opts.partnerMs) && Number.isFinite(opts.partnerOppMs);
            let leadMs = 0;
            if (has4) {
                leadMs = Math.min(opts.myMs, opts.partnerMs) - Math.min(opts.myOppMs, opts.partnerOppMs);
            } else if (Number.isFinite(opts.myMs) && Number.isFinite(opts.myOppMs)) {
                leadMs = opts.myMs - opts.myOppMs;
            }
            const teamMoveMs = Number.isFinite(opts.teamMoveMs) && opts.teamMoveMs > 0 ? opts.teamMoveMs : 1500;
            const oppMoveMs = Number.isFinite(opts.oppMoveMs) && opts.oppMoveMs > 0 ? opts.oppMoveMs : 1500;
            const aheadMoveMs = leadMs > 0 ? teamMoveMs : oppMoveMs;
            const sharedBase = {
                hasTimeAdvantage: leadMs > 0,
                leadPlane: computeClockLeadPlane(leadMs, aheadMoveMs),
                speedPlane: computeClockSpeedPlane(teamMoveMs, oppMoveMs)
            };

            // Board 0 (channels 0..38): teamSide moves up (flip when teamSide === "b")
            encodeSingleBoardPlanes(out, 0, metaA, teamSide, teamSide === "b", {
                ...sharedBase,
                lastMove: opts.lastMoveA || null,
                repetitions: opts.repetitionsA || 0,
                promoted: null
            });
            // Board 1 (channels 39..77): opposite color moves up (flip when teamSide === "w")
            encodeSingleBoardPlanes(out, HIVEMIND_CHANNELS_PER_BOARD, metaB, oppSide, teamSide === "w", {
                ...sharedBase,
                lastMove: opts.lastMoveB || null,
                repetitions: opts.repetitionsB || 0,
                promoted: null
            });
            return out;
        }

        /**
         * Maps a UCI move (or drop like "P@e4", or "pass") to exact Hivemind 4672 policy index
         * matching src/hivemind/domain/move2planes.py bit-for-bit.
         */
        function uciToHivemindIdx(uci, teamSide = "w") {
            const raw = String(uci || "").trim();
            if (!raw) return -1;
            if (raw === "pass") return 0;
            const flip = (teamSide === "b" || teamSide === 2);

            if (raw.includes("@")) {
                const dropCh = raw[0].toLowerCase();
                const dIdx = HM_DROPS.indexOf(dropCh);
                if (dIdx < 0) return -1;
                const sq = sqNameToIdxA1(raw.slice(2, 4).toLowerCase());
                if (sq < 0) return -1;
                const oSq = orientSq(sq, flip);
                const r0 = oSq >> 3;
                if (dropCh === "p" && (r0 === 0 || r0 === 7)) return -1;
                return (1 + dIdx) * 64 + oSq;
            }

            if (raw.length < 4) return -1;
            const fromA1 = sqNameToIdxA1(raw.slice(0, 2).toLowerCase());
            const toA1 = sqNameToIdxA1(raw.slice(2, 4).toLowerCase());
            if (fromA1 < 0 || toA1 < 0) return -1;
            const oFrom = orientSq(fromA1, flip);
            const oTo = orientSq(toA1, flip);
            const fc = oFrom & 7, fr = oFrom >> 3;
            const tc = oTo & 7, tr = oTo >> 3;
            const df = tc - fc, dr = tr - fr;
            const promo = raw.length >= 5 ? raw[4].toLowerCase() : "";

            // Knight underpromotion (planes 70..72: NW, N, NE on rank 7 -> 8)
            if (promo === "n") {
                if (fr !== 6) return -1;
                for (let di = 0; di < HM_UNDERPROMO_DIRS.length; di++) {
                    if (HM_UNDERPROMO_DIRS[di][0] === df && HM_UNDERPROMO_DIRS[di][1] === dr) {
                        return (70 + di) * 64 + oFrom;
                    }
                }
                return -1;
            }
            // Hivemind 4672 policy encodes only queen promo (sliding planes) and knight underpromo.
            if (promo && promo !== "q") return -1;

            // Knight moves (planes 62..69)
            for (let ki = 0; ki < HM_KNIGHT_DIRS.length; ki++) {
                if (HM_KNIGHT_DIRS[ki][0] === df && HM_KNIGHT_DIRS[ki][1] === dr) {
                    return (62 + ki) * 64 + oFrom;
                }
            }

            // Queen/sliding moves (planes 6..61)
            const steps = Math.max(Math.abs(df), Math.abs(dr));
            if (steps >= 1 && steps <= 7 && (df === 0 || dr === 0 || Math.abs(df) === Math.abs(dr))) {
                const uf = df === 0 ? 0 : (df > 0 ? 1 : -1);
                const ur = dr === 0 ? 0 : (dr > 0 ? 1 : -1);
                for (let di = 0; di < HM_QUEEN_DIRS.length; di++) {
                    if (HM_QUEEN_DIRS[di][0] === uf && HM_QUEEN_DIRS[di][1] === ur) {
                        const plane = 6 + di * 7 + (steps - 1);
                        return plane * 64 + oFrom;
                    }
                }
            }
            return -1;
        }

        /**
         * Generates all legal standard + bughouse pocket drop UCI moves for the side to move.
         */
        function generateBughouseLegalMoves(fen) {
            const meta = parseFenMeta(fen);
            if (!meta.b64) return [];
            const out = [];
            const seen = new Set();
            try {
                const cm = new ChessMini(meta.clean);
                const legals = cm.genLegalMoves();
                for (const mv of legals) {
                    const uci = `${mv.from}${mv.to}${mv.promotion || ""}`;
                    if (!seen.has(uci)) {
                        seen.add(uci);
                        out.push(uci);
                    }
                }
            } catch (_) {
                return out;
            }

            const myColor = meta.turn;
            const isWhite = myColor === "w";
            const pk = meta.pockets[myColor];
            const hasAnyDrop = pk.p > 0 || pk.n > 0 || pk.b > 0 || pk.r > 0 || pk.q > 0;
            if (!hasAnyDrop) return out;

            const myKingIdx = meta.b64.indexOf(isWhite ? "K" : "k");
            const inCheckNow = myKingIdx >= 0 && isAttackedBy(meta.b64, myKingIdx, !isWhite);
            const dropPieces = [];
            for (const pt of ["p", "n", "b", "r", "q"]) {
                if (pk[pt] > 0) dropPieces.push(pt);
            }

            for (let row = 0; row < 8; row++) {
                for (let file = 0; file < 8; file++) {
                    const idx = row * 8 + file;
                    if (meta.b64[idx] !== ".") continue;
                    const sq = String.fromCharCode(97 + file) + (8 - row);
                    if (inCheckNow && myKingIdx >= 0) {
                        const sim = meta.b64.slice();
                        sim[idx] = isWhite ? "N" : "n";
                        if (isAttackedBy(sim, myKingIdx, !isWhite)) continue;
                    }
                    for (const pt of dropPieces) {
                        if (pt === "p" && (row === 0 || row === 7)) continue;
                        const uci = `${pt.toUpperCase()}@${sq}`;
                        if (!seen.has(uci)) {
                            seen.add(uci);
                            out.push(uci);
                        }
                    }
                }
            }
            return out;
        }

        /**
         * Decodes raw Hivemind outputs into legal move probabilities (masked softmax) + value/WDL/passProb.
         */
        function decodeHivemindResult(rawResult, legalMoves, teamSide = "w") {
            const piA = rawResult?.piA || null;
            if (!piA || piA.length < HIVEMIND_POLICY_SIZE || !Array.isArray(legalMoves) || !legalMoves.length) {
                return null;
            }
            let maxLogit = -Infinity;
            const scored = [];
            for (const uci of legalMoves) {
                const idx = uciToHivemindIdx(uci, teamSide);
                if (idx < 0 || idx >= HIVEMIND_POLICY_SIZE) continue;
                const v = Number(piA[idx]);
                if (!Number.isFinite(v)) continue;
                if (v > maxLogit) maxLogit = v;
                scored.push({ uci, idx, logit: v });
            }
            if (!scored.length) return null;

            // Only slot 0 represents "pass" (sit/wait); slots 1..63 of plane 0 are unused logits.
            const rawPassLogit = Number(piA[0]);
            const passLogit = Number.isFinite(rawPassLogit) ? rawPassLogit : -Infinity;
            const normMax = Number.isFinite(passLogit) && passLogit > maxLogit ? passLogit : maxLogit;

            let sumExp = 0;
            for (const s of scored) {
                s.exp = Math.exp(Math.max(-60, s.logit - normMax));
                sumExp += s.exp;
            }
            const passExp = Number.isFinite(passLogit) ? Math.exp(Math.max(-60, passLogit - normMax)) : 0;
            const totalDenom = Math.max(1e-12, sumExp + passExp);

            const candidates = scored
                .map((s) => ({ uci: s.uci, probability: s.exp / totalDenom, logit: s.logit }))
                .sort((a, b) => b.probability - a.probability);
            const passProb = passExp / totalDenom;

            let value = 0;
            if (Number.isFinite(rawResult?.value)) {
                value = Math.max(-1, Math.min(1, Number(rawResult.value)));
            }
            let wdl = null;
            if (rawResult?.wdl && rawResult.wdl.length >= 3) {
                const w0 = Number(rawResult.wdl[0]), d0 = Number(rawResult.wdl[1]), l0 = Number(rawResult.wdl[2]);
                if (Number.isFinite(w0) && Number.isFinite(d0) && Number.isFinite(l0)) {
                    const mx = Math.max(w0, d0, l0);
                    const ew = Math.exp(w0 - mx), ed = Math.exp(d0 - mx), el = Math.exp(l0 - mx);
                    const sm = ew + ed + el || 1;
                    wdl = { win: ew / sm, draw: ed / sm, loss: el / sm };
                }
            }
            const movesLeft = Number.isFinite(rawResult?.movesLeft) ? Math.max(0, Number(rawResult.movesLeft)) : null;

            return {
                bestMove: candidates[0].uci,
                passProb,
                value,
                wdl,
                movesLeft,
                candidates: candidates.slice(0, 12)
            };
        }

        /**
         * Lightweight 1-ply tactical & teammate safety guard over raw Hivemind 1-node policy output:
         * catches immediate mates-in-1, avoids hanging heavy pieces / enemy drop-mate feeds,
         * and boosts partner mate-feeds when trusted. Also applies optional temperature sampling.
         */
        function applyHivemindTacticalGuard(decoded, fen, partner = null, opts = {}) {
            if (!decoded || !Array.isArray(decoded.candidates) || !decoded.candidates.length) return decoded;
            const enabled = opts.enabled !== false;
            const temp = Math.max(0, Math.min(1.0, Number(opts.temp) || 0));
            const rand = typeof opts.randFn === "function" ? opts.randFn : Math.random;
            const cands = decoded.candidates.slice(0, 12);
            if (!enabled) {
                if (temp <= 0.02 || cands.length < 2) return decoded;
                const weights = cands.slice(0, 5).map((c) => Math.pow(Math.max(1e-6, c.probability || 0), 1 / Math.max(0.15, temp)));
                const wSum = weights.reduce((a, b) => a + b, 0) || 1;
                let r = rand() * wSum;
                for (let i = 0; i < weights.length; i++) {
                    r -= weights[i];
                    if (r <= 0) return { ...decoded, bestMove: cands[i].uci, guardNote: "" };
                }
                return decoded;
            }

            const meta = parseFenMeta(fen);
            const b64 = meta.b64;
            if (!b64) return decoded;
            const side = meta.turn;
            const isW = side === "w";
            const oppColor = isW ? "b" : "w";
            const oppPk = meta.pockets[oppColor];
            const oppHandCnt = (oppPk.p || 0) + (oppPk.n || 0) + (oppPk.b || 0) + (oppPk.r || 0) + (oppPk.q || 0);
            const vals = { p: 1, n: 3.5, b: 3, r: 5, q: 9, k: 0 };
            const pTrustRaw = partner && Number.isFinite(partner.partnerTrust) ? partner.partnerTrust : 1.0;
            const trust = Math.max(0, Math.min(1, pTrustRaw));
            const pMate = partner?.partnerDropMate || null;
            const eMate = partner?.enemyDropMate || null;
            const pTh = partner?.partnerThreats || null;
            const eTh = partner?.enemyThreats || null;
            const pLow = Boolean(partner && Number.isFinite(partner.partnerMs) && partner.partnerMs <= 15000 && (partner.partnerOppMs === null || partner.partnerMs < partner.partnerOppMs - 2000));
            const pNeedFeed = Boolean(partner && (partner.partnerDanger || pLow || (Number.isFinite(partner.partnerNetMat) && partner.partnerNetMat <= -3)));
            const pAvoidGive = Boolean(partner && (eMate || partner.partnerDanger || partner.partnerOppHandQ > 0));

            const inspectCand = (uci) => {
                const isDrop = uci.includes("@");
                const toSq = uci.slice(2, 4);
                if (!/^[a-h][1-8]$/.test(toSq)) return null;
                const tf = toSq.charCodeAt(0) - 97;
                const tRow = 8 - parseInt(toSq[1], 10);
                const toIdx = (tRow << 3) + tf;
                const nb = b64.slice();
                let movedLow = "", capLow = "", isCapture = false;
                if (isDrop) {
                    movedLow = uci[0].toLowerCase();
                    if (!(movedLow in vals)) return null;
                    nb[toIdx] = isW ? movedLow.toUpperCase() : movedLow;
                } else {
                    const ff = uci.charCodeAt(0) - 97;
                    const fRow = 8 - parseInt(uci[1], 10);
                    const fromIdx = (fRow << 3) + ff;
                    if (fromIdx < 0 || fromIdx >= 64) return null;
                    const rawP = b64[fromIdx];
                    if (rawP === ".") return null;
                    movedLow = rawP.toLowerCase();
                    const capCh = b64[toIdx];
                    if (capCh !== ".") { isCapture = true; capLow = capCh.toLowerCase(); }
                    else if (movedLow === "p" && ff !== tf) {
                        isCapture = true;
                        capLow = "p";
                        nb[(fRow << 3) + tf] = "."; // Clear en passant captured pawn
                    }
                    nb[toIdx] = uci.length > 4 ? (isW ? uci[4].toUpperCase() : uci[4].toLowerCase()) : rawP;
                    nb[fromIdx] = ".";
                }
                const effPiece = (!isDrop && uci.length > 4) ? uci[4].toLowerCase() : movedLow;
                const ek = nb.indexOf(isW ? "k" : "K");
                const givesCheck = ek >= 0 && isAttackedBy(nb, ek, isW);
                let isMate1 = false;
                if (givesCheck && ek >= 0) {
                    const kR = ek >> 3, kF = ek & 7;
                    const isBlockableSlider = (effPiece === "b" || effPiece === "r" || effPiece === "q") &&
                        Math.max(Math.abs(tRow - kR), Math.abs(tf - kF)) >= 2;
                    if (!(isBlockableSlider && oppHandCnt > 0)) {
                        try {
                            const cm = new ChessMini();
                            cm.b = nb;
                            cm.turn = oppColor;
                            cm.castling = "-";
                            cm.ep = -1;
                            if (cm.genLegalMoves().length === 0) isMate1 = true;
                        } catch (_) {}
                    }
                }
                const attackedByOpp = isAttackedBy(nb, toIdx, !isW);
                const defendedByUs = isAttackedBy(nb, toIdx, isW);
                const movedVal = vals[movedLow] || 0;
                const capVal = capLow ? (vals[capLow] || 0) : 0;
                const riskyHang = attackedByOpp && (!defendedByUs || capVal + 0.5 < movedVal || movedVal >= 9);
                const feedsPartnerMate = Boolean(isCapture && pMate && capLow === pMate.piece && partner?.partnerTurn === "partner" && trust >= 0.45);
                const allowsEnemyMate = Boolean(eMate && attackedByOpp && movedLow === eMate.piece && (riskyHang || movedVal >= 3));
                return { uci, movedLow, capLow, isCapture, movedVal, capVal, givesCheck, isMate1, attackedByOpp, defendedByUs, riskyHang, feedsPartnerMate, allowsEnemyMate };
            };

            const evaluated = [];
            for (let i = 0; i < cands.length; i++) {
                const c = cands[i];
                const info = inspectCand(c.uci);
                if (!info) continue;
                if (info.isMate1) {
                    return {
                        ...decoded,
                        bestMove: c.uci,
                        guardNote: "Mate in 1!",
                        candidates: [c, ...cands.filter((x) => x !== c)]
                    };
                }
                let score = Math.log(Math.max(1e-6, c.probability || 0));
                let reason = "";
                if (info.allowsEnemyMate) {
                    score -= 4.5;
                }
                if (info.riskyHang && info.movedVal >= 5 && !info.feedsPartnerMate) {
                    score -= 2.6;
                } else if (info.riskyHang && info.movedVal >= 3 && !info.feedsPartnerMate) {
                    score -= 1.3;
                }
                if (pAvoidGive && info.riskyHang && info.movedVal >= 3 && !info.feedsPartnerMate) {
                    score -= 0.9 * trust;
                }
                if (info.feedsPartnerMate) {
                    score += 3.0 * trust;
                    reason = `Fed ${info.capLow.toUpperCase()} for mate!`;
                }
                if (pNeedFeed && info.capVal >= 3) {
                    score += (info.capVal >= 9 ? 1.8 : 0.9) * trust;
                    if (!reason) reason = `Fed ${info.capLow.toUpperCase()} to partner`;
                }
                if (pTh && info.capLow && pTh[info.capLow]?.checkSq && !pMate) {
                    score += 0.6 * trust;
                    if (!reason) reason = `Fed ${info.capLow.toUpperCase()} check`;
                }
                if (eTh && info.riskyHang && info.movedLow && eTh[info.movedLow]?.checkSq && !eMate) {
                    score -= 0.8 * trust;
                }
                if (info.givesCheck && !info.riskyHang) {
                    score += 0.35;
                }
                evaluated.push({ c, info, score, reason, isTop: i === 0 });
            }
            if (!evaluated.length) return decoded;
            const topEv = evaluated.find((x) => x.isTop) || evaluated[0];
            evaluated.sort((a, b) => b.score - a.score);
            let pick = evaluated[0];
            // Don't swap off the top policy move for a tiny low-prob alternative unless top blunders or pick feeds a mate.
            if (pick !== topEv && pick.c.probability < 0.008 && !topEv.info.allowsEnemyMate && !(topEv.info.riskyHang && topEv.info.movedVal >= 5) && !pick.info.feedsPartnerMate) {
                pick = topEv;
            }
            if (temp > 0.02 && evaluated.length >= 2 && !pick.info.feedsPartnerMate && !topEv.info.allowsEnemyMate) {
                const topSet = evaluated.slice(0, 4);
                const mx = Math.max(...topSet.map((x) => x.score));
                const weights = topSet.map((x) => Math.exp((x.score - mx) / Math.max(0.18, temp)));
                const wSum = weights.reduce((a, b) => a + b, 0) || 1;
                let r = rand() * wSum;
                for (let i = 0; i < topSet.length; i++) {
                    r -= weights[i];
                    if (r <= 0) { pick = topSet[i]; break; }
                }
            }
            let guardNote = "";
            if (pick !== topEv) {
                guardNote = pick.reason || (topEv.info.allowsEnemyMate ? `Dodged ${eMate.piece}-mate` : (topEv.info.riskyHang ? `Saved ${topEv.info.movedLow.toUpperCase()}` : "Tactical guard"));
            }
            return {
                ...decoded,
                bestMove: pick.c.uci,
                guardNote,
                candidates: [pick.c, ...cands.filter((x) => x !== pick.c)]
            };
        }

        /**
         * Spawns a lightweight ONNX Runtime Blob Worker for Hivemind twin-s-clock.onnx,
         * reusing the existing cached onnxruntime-web@1.22.0 runtime bundle from maia3.js.
         */
        function spawnHivemindWorker(bundle, model, db) {
            revokeEngineBlobUrls();
            const blobUrls = [];
            const ortBundle = ensureOrtCjsBundle(bundle, db);
            const rawWasm = ArrayBuffer.isView(ortBundle.ortWasm)
                ? new Uint8Array(ortBundle.ortWasm.buffer, ortBundle.ortWasm.byteOffset, ortBundle.ortWasm.byteLength)
                : new Uint8Array(ortBundle.ortWasm || 0);
            const ortEntryUrl = ortBundle.ortEntryUrl;
            const ortEntryCjs = ortBundle.cjsModules?.[ortEntryUrl] || "";

            const workerCode = `
        function _fmtHmErr(e) {
            if (!e) return "Unknown Hivemind worker error";
            var inner = e.error || e.reason || null;
            if (inner) {
                if (typeof inner === "string") return inner;
                if (inner.message) return (inner.name ? inner.name + ": " : "") + inner.message;
                try { return String(inner); } catch (_) { return "Worker error"; }
            }
            return e.message || String(e);
        }
        self.addEventListener("error", function(err) {
            self.postMessage({ type: "error", message: _fmtHmErr(err) });
        });
        self.addEventListener("unhandledrejection", function(ev) {
            self.postMessage({ type: "error", message: "Unhandled Rejection: " + _fmtHmErr(ev) });
        });
        try {
            var _noopCache = {
                match: async () => undefined,
                matchAll: async () => [],
                put: async () => {},
                add: async () => {},
                addAll: async () => {},
                delete: async () => false,
                keys: async () => []
            };
            Object.defineProperty(self, "caches", {
                value: {
                    open: async () => _noopCache,
                    match: async () => undefined,
                    has: async () => false,
                    delete: async () => false,
                    keys: async () => []
                },
                configurable: true
            });
        } catch (_) {}

        function _f32ToF16(val) {
            var f32 = new Float32Array(1);
            var u32 = new Uint32Array(f32.buffer);
            f32[0] = val;
            var x = u32[0];
            var bits = (x >> 16) & 0x8000;
            var m = (x >> 12) & 0x07ff;
            var e = (x >> 23) & 0xff;
            if (e < 103) return bits;
            if (e > 142) {
                bits |= 0x7c00;
                bits |= ((e == 255) ? 0 : 1) && (x & 0x007fffff);
                return bits;
            }
            if (e < 113) {
                m |= 0x0800;
                bits |= (m >> (114 - e)) + ((m >> (113 - e)) & 1);
                return bits;
            }
            bits |= ((e - 112) << 10) | (m >> 1);
            bits += m & 1;
            return bits;
        }
        function _f16ToF32(h) {
            var s = (h & 0x8000) >> 15;
            var e = (h & 0x7c00) >> 10;
            var f = h & 0x03ff;
            if (e === 0) return (s ? -1 : 1) * Math.pow(2, -14) * (f / 1024);
            if (e === 31) return f ? NaN : ((s ? -1 : 1) * Infinity);
            return (s ? -1 : 1) * Math.pow(2, e - 15) * (1 + f / 1024);
        }
        function _toF32Array(tensor) {
            if (!tensor || !tensor.data) return null;
            if (tensor.type === "float16" && tensor.data instanceof Uint16Array) {
                var u16 = tensor.data;
                var out = new Float32Array(u16.length);
                for (var i = 0; i < u16.length; i++) out[i] = _f16ToF32(u16[i]);
                return out;
            }
            return tensor.data instanceof Float32Array ? tensor.data : Float32Array.from(tensor.data);
        }

        const _gmPending = new Map();
        let _gmSeq = 0;
        let _ortWasmBytes = null;
        const _origFetch = typeof self.fetch === "function" ? self.fetch.bind(self) : null;
        self.fetch = function(input, init) {
            const url = (typeof input === "string") ? input : (input && input.url ? input.url : String(input));
            if ((url === "__ort_wasm_bin__" || (url.includes("ort-wasm") && url.endsWith(".wasm"))) && _ortWasmBytes && _ortWasmBytes.byteLength > 0) {
                return Promise.resolve(new Response(_ortWasmBytes, {
                    status: 200,
                    headers: { "Content-Type": "application/wasm", "Content-Length": String(_ortWasmBytes.byteLength) }
                }));
            }
            if (url.startsWith("blob:") || url.startsWith("data:")) {
                if (_origFetch) return _origFetch(input, init);
            }
            return new Promise((resolve, reject) => {
                const id = ++_gmSeq;
                _gmPending.set(id, { resolve, reject, url });
                self.postMessage({ type: "gm_fetch", id, url });
            });
        };

        const __noopDynImport = () => Promise.reject(new Error("Dynamic import unsupported"));
        const __mods = Object.create(null);
        const __modPromises = Object.create(null);
        const __modFactories = Object.create(null);
        async function __req(id, stack) {
            if (__mods[id]) {
                if (__modPromises[id] && (!stack || !stack.has(id))) await __modPromises[id];
                return __mods[id];
            }
            const fn = __modFactories[id];
            if (!fn) throw new Error("Missing ORT module: " + id);
            const exp = { __esModule: true };
            __mods[id] = exp;
            const nextStack = new Set(stack);
            nextStack.add(id);
            const reqScoped = (dep) => __req(dep, nextStack);
            const reqDefScoped = async (dep) => { const m = await __req(dep, nextStack); return (m && "default" in m) ? m.default : m; };
            const p = (async () => { await fn(reqScoped, reqDefScoped, exp, __ortDynImport); })();
            __modPromises[id] = p;
            await p;
            return exp;
        }
        const __ortDynImport = async (u) => {
            const s = String(u || "");
            if (!s || s === "__ort_wasm_mjs__" || s.includes("ort-wasm")) return await __req("__ort_wasm_mjs__");
            throw new Error("Unexpected dynamic import in Hivemind ORT worker: " + s);
        };
        __modFactories["__ort_wasm_mjs__"] = async function(__req, __reqDef, __exp, __dyn) {
        "use strict";
        ${ortBundle.cjsOrtMjs}
        };
        __modFactories[${JSON.stringify(ortEntryUrl)}] = async function(__req, __reqDef, __exp, __dyn) {
        "use strict";
        ${ortEntryCjs}
        };

        let ort = null, _session = null, _inputName = "data", _inputType = "float32";
        const _lockedWasmPaths = { mjs: "__ort_wasm_mjs__", wasm: "__ort_wasm_bin__" };
        self.onmessage = async (ev) => {
            const d = ev.data;
            if (!d || typeof d !== "object") return;
            if (d.type === "gm_fetch_res") {
                const p = _gmPending.get(d.id);
                if (!p) return;
                _gmPending.delete(d.id);
                if (!d.ok) {
                    p.reject(new Error(d.error || ("HTTP " + (d.status || 0))));
                    return;
                }
                p.resolve(new Response(d.buffer, { status: d.status || 200, headers: { "Content-Type": "application/octet-stream" } }));
                return;
            }
            if (d.type === "hm_init") {
                try {
                    if (d.ortWasm) _ortWasmBytes = new Uint8Array(d.ortWasm);
                    self.postMessage({ type: "phase", stage: "booting", pct: 35, phase: "Booting Hivemind Runtime", detail: "Loading ONNX Runtime..." });
                    ort = await __req(${JSON.stringify(ortEntryUrl)});
                    try {
                        ort.env.wasm.numThreads = 1;
                        ort.env.wasm.proxy = false;
                        ort.env.wasm.wasmPaths = _lockedWasmPaths;
                        if (_ortWasmBytes && _ortWasmBytes.byteLength > 0) ort.env.wasm.wasmBinary = _ortWasmBytes;
                    } catch (_) {}
                    self.postMessage({ type: "phase", stage: "downloading", pct: 45, phase: "Loading Hivemind Model", detail: "Fetching twin-s-clock.onnx..." });
                    const resp = await self.fetch(d.onnxUrl);
                    if (!resp.ok) throw new Error("Failed to download twin-s-clock.onnx (HTTP " + resp.status + ")");
                    const onnxBytes = new Uint8Array(await resp.arrayBuffer());
                    if (onnxBytes.byteLength < 100000) throw new Error("Invalid twin-s-clock.onnx size: " + onnxBytes.byteLength);
                    self.postMessage({ type: "phase", stage: "compiling", pct: 95, phase: "Compiling Hivemind ONNX", detail: "Building inference session..." });
                    _session = await ort.InferenceSession.create(onnxBytes, {
                        executionProviders: ["wasm"],
                        graphOptimizationLevel: "all",
                        intraOpNumThreads: 1
                    });
                    _inputName = (_session.inputNames && _session.inputNames[0]) || "data";
                    try {
                        const md = _session.inputMetadata;
                        const meta = Array.isArray(md)
                            ? (md.find((m) => m && m.name === _inputName) || md[0])
                            : (md && md[_inputName]);
                        if (meta && meta.type) _inputType = String(meta.type);
                    } catch (_) {}
                    self.postMessage({ type: "ready" });
                } catch (err) {
                    self.postMessage({ type: "error", message: _fmtHmErr(err) });
                }
                return;
            }
            if (d.type === "hm_predict") {
                try {
                    if (!_session || !ort) throw new Error("Hivemind not initialized");
                    const planesF32 = d.planes instanceof Float32Array ? d.planes : new Float32Array(d.planes);
                    const runWithType = async (dtype) => {
                        let inputTensor;
                        if (dtype === "float16") {
                            const f16 = new Uint16Array(planesF32.length);
                            for (let i = 0; i < planesF32.length; i++) f16[i] = _f32ToF16(planesF32[i]);
                            inputTensor = new ort.Tensor("float16", f16, [1, 78, 8, 8]);
                        } else {
                            inputTensor = new ort.Tensor("float32", planesF32, [1, 78, 8, 8]);
                        }
                        const feeds = {};
                        feeds[_inputName] = inputTensor;
                        return await _session.run(feeds);
                    };
                    let out;
                    try {
                        out = await runWithType(_inputType);
                    } catch (runErr) {
                        const em = String(runErr?.message || runErr || "");
                        if (/float16|tensor\(float\)|input data type/i.test(em)) {
                            const altType = _inputType === "float16" ? "float32" : "float16";
                            out = await runWithType(altType);
                            _inputType = altType;
                        } else {
                            throw runErr;
                        }
                    }
                    const piAT = out.pi_a || (out[_session.outputNames?.[1]]);
                    const piBT = out.pi_b || (out[_session.outputNames?.[2]]);
                    const valT = out.value || (out[_session.outputNames?.[0]]);
                    const wdlT = out.wdl_out || null;
                    const mlT = out.moves_left || null;
                    const piA = _toF32Array(piAT);
                    const piB = _toF32Array(piBT);
                    const valArr = _toF32Array(valT);
                    const wdlArr = _toF32Array(wdlT);
                    const mlArr = _toF32Array(mlT);
                    const result = {
                        piA: piA ? Array.from(piA) : null,
                        piB: piB ? Array.from(piB) : null,
                        value: valArr ? valArr[0] : 0,
                        wdl: wdlArr ? Array.from(wdlArr) : null,
                        movesLeft: mlArr ? mlArr[0] : null
                    };
                    self.postMessage({ type: "hm_result", reqId: d.reqId, result });
                } catch (err) {
                    self.postMessage({ type: "error", reqId: d.reqId, message: _fmtHmErr(err) });
                }
            }
        };
        `;
            const workerBlobUrl = URL.createObjectURL(new Blob([workerCode], { type: "application/javascript" }));
            blobUrls.push(workerBlobUrl);
            state._engineBlobUrls = blobUrls;
            const w = new Worker(workerBlobUrl);
            w._maiaModel = model;
            w._maiaDb = db;
            w._ortWasmBytes = rawWasm;
            return w;
        }

        Object.assign(exports, {
            HIVEMIND_MODEL_URL,
            HIVEMIND_CHANNELS_PER_BOARD,
            HIVEMIND_TOTAL_CHANNELS,
            HIVEMIND_POLICY_SIZE,
            encodeHivemindPlanes,
            uciToHivemindIdx,
            generateBughouseLegalMoves,
            decodeHivemindResult,
            applyHivemindTacticalGuard,
            spawnHivemindWorker
        });
    });

    // --- module: engines/obscuro-fow.js ---
    __BC.define("engines/obscuro-fow.js", function (module, exports, require) {
        const { state, settings } = require("core/state.js");
        const { getEngineById } = require("engines/registry.js");
        const { revokeEngineBlobUrls, buildWasmPatchedEngine, buildAsmJsEngine } = require("engines/engine-core.js");
        const { readCache, writeCache, xhrText, xhrBinary, getBundledSfJs, updateProgressUI, gmFetchTextPromise, isValidBinaryPayload } = require("engines/cache-download.js");
        const { _makeOrtTranspiler } = require("engines/maia3.js");
        const { fenToBoard64, isAttackedBy } = require("chess/board-fen.js");

        const OBSCURO_RUNTIME_KEY = "obscuro_fow_bundle_v3";
        const OBSCURO_CHESS_CDN = "https://cdn.jsdelivr.net/gh/opowell/obscuro-chess@main/";
        const OBSCURO_CHESS_RAW = "https://raw.githubusercontent.com/opowell/obscuro-chess/main/";
        const OBSCURO_AI_CDN = "https://cdn.jsdelivr.net/gh/opowell/obscuro-ai@main/";
        const OBSCURO_AI_RAW = "https://raw.githubusercontent.com/opowell/obscuro-ai/main/";
        const OBSCURO_STOCKFISH_VIRTUAL = "__obscuro_sf_bridge__";

        const PIECE_TYPE_MAP = {
            P: "pawn",
            N: "knight",
            B: "bishop",
            R: "rook",
            Q: "queen",
            K: "king"
        };

        function _toRawFallback(url) {
            if (url.startsWith(OBSCURO_CHESS_CDN)) return OBSCURO_CHESS_RAW + url.slice(OBSCURO_CHESS_CDN.length);
            if (url.startsWith(OBSCURO_AI_CDN)) return OBSCURO_AI_RAW + url.slice(OBSCURO_AI_CDN.length);
            return "";
        }

        async function _fetchModuleText(url) {
            try {
                return await gmFetchTextPromise(url);
            } catch (firstErr) {
                const fb = _toRawFallback(url);
                if (!fb) throw firstErr;
                return await gmFetchTextPromise(fb);
            }
        }

        function _normalizeObscuroUrl(spec, baseUrl) {
            if (!spec) return null;
            if (spec === OBSCURO_STOCKFISH_VIRTUAL) return OBSCURO_STOCKFISH_VIRTUAL;
            const abs = new URL(spec, baseUrl).href;
            // Redirect local stockfish.js import to our sibling-worker UCI bridge (no nested Workers).
            if (/\/obscuro-chess@main\/src\/stockfish\.js(?:[?#].*)?$/.test(abs) || /\/src\/stockfish\.js(?:[?#].*)?$/.test(abs)) {
                return OBSCURO_STOCKFISH_VIRTUAL;
            }
            // Redirect git submodule vendor/obscuro/* to opowell/obscuro-ai on CDN.
            const subMatch = abs.match(/\/vendor\/obscuro\/([^?#]+)/);
            if (subMatch && subMatch[1]) {
                return OBSCURO_AI_CDN + subMatch[1];
            }
            return abs;
        }

        function makeStockfishBridgeSource() {
            return `
        export const DEFAULT_DIFFICULTY = 25;
        export const LEGACY_DIFFICULTY = { easy: 10, medium: 35, hard: 65, expert: 90 };
        export const SF_DIFFICULTY_RAMP = {
          movetimeMs: { min: 50, max: 1000, curve: 'linear' },
          skill: { min: 0, max: 20, curve: 'linear' },
        };
        export const RECYCLE_AFTER = 400;
        export const CACHE_MAX = 50000;
        export const STOP_POLL_MS = 100;
        export const FRESH_HASH = false;
        export const SF_CACHE_DIR = '';

        const ENGINE_TAG = 'fow-bridge-v2';
        const _cache = new Map();
        const _inflight = new Map();
        let _autoRecycle = true;
        let _freshHash = false;
        let _bStats = { calls: 0, cacheHits: 0, inflightHits: 0, totalMs: 0, inFlight: 0, maxInFlight: 0 };

        export function resetBridgeStats() {
          _bStats = { calls: 0, cacheHits: 0, inflightHits: 0, totalMs: 0, inFlight: 0, maxInFlight: 0 };
        }
        export function getBridgeStats() {
          return {
            calls: _bStats.calls,
            cacheHits: _bStats.cacheHits,
            inflightHits: _bStats.inflightHits,
            avgMs: _bStats.calls > 0 ? Math.round((_bStats.totalMs / _bStats.calls) * 10) / 10 : 0,
            maxInFlight: _bStats.maxInFlight
          };
        }

        export function setAutoRecycle(on) { _autoRecycle = !!on; }
        export function setFreshHash(on) { _freshHash = on == null ? null : !!on; }
        export function setCacheDir() {}
        export function quit() {}
        export function recycleEngine() { return Promise.resolve(); }
        export async function available() { return typeof self.__fowUciRequest === 'function'; }

        export function difficultyToNumber(difficulty) {
          const n = typeof difficulty === 'number' ? difficulty : (LEGACY_DIFFICULTY[difficulty] ?? DEFAULT_DIFFICULTY);
          return n < 0 ? 0 : n > 100 ? 100 : n;
        }

        export function sfOptsForDifficulty(difficulty) {
          const t = difficultyToNumber(difficulty) / 100;
          return {
            movetime: Math.round(50 + (1000 - 50) * t),
            skill: Math.round(20 * t),
          };
        }

        function _cacheGet(rawKey) {
          const key = ENGINE_TAG + '|' + rawKey;
          if (!_cache.has(key)) return undefined;
          const v = _cache.get(key);
          _cache.delete(key);
          _cache.set(key, v);
          return v;
        }

        function _cacheSet(rawKey, value) {
          const key = ENGINE_TAG + '|' + rawKey;
          if (_cache.size >= CACHE_MAX && !_cache.has(key)) _cache.delete(_cache.keys().next().value);
          _cache.delete(key);
          _cache.set(key, value);
        }

        function _runBatch(cmds, timeoutMs, opts) {
          if (typeof self.__fowUciRequest !== 'function') return Promise.resolve(null);
          _bStats.inFlight++;
          if (_bStats.inFlight > _bStats.maxInFlight) _bStats.maxInFlight = _bStats.inFlight;
          const t0 = Date.now();
          return self.__fowUciRequest(cmds, timeoutMs, opts).then(
            (res) => { _bStats.inFlight--; _bStats.calls++; _bStats.totalMs += (Date.now() - t0); return res; },
            (err) => { _bStats.inFlight--; _bStats.calls++; _bStats.totalMs += (Date.now() - t0); throw err; }
          );
        }

        export async function bestMove(fen, { movetime = 300, skill = null } = {}) {
          if (!(await available())) return null;
          const cmds = [];
          if (_freshHash) cmds.push('ucinewgame');
          const safeMt = Math.max(1, Math.min(30000, Math.round(Number(movetime) || 300)));
          cmds.push('setoption name MultiPV value 1');
          if (skill != null && Number.isFinite(Number(skill))) cmds.push('setoption name Skill Level value ' + Math.max(0, Math.min(20, Math.round(Number(skill)))));
          cmds.push('position fen ' + fen, 'go movetime ' + safeMt);
          const lines = await _runBatch(cmds, movetime + 5000);
          if (!Array.isArray(lines)) return null;
          for (let i = lines.length - 1; i >= 0; i--) {
            const ln = lines[i];
            if (typeof ln === 'string' && ln.startsWith('bestmove')) {
              const mv = ln.split(/\\s+/)[1] || null;
              return mv && mv !== '(none)' ? mv : null;
            }
          }
          return null;
        }

        export async function evaluate(fen, { movetime = 100 } = {}) {
          if (!(await available())) return null;
          const cmds = [];
          if (_freshHash) cmds.push('ucinewgame');
          cmds.push('setoption name MultiPV value 1', 'position fen ' + fen, 'go movetime ' + movetime);
          const lines = await _runBatch(cmds, movetime + 5000);
          if (!Array.isArray(lines)) return null;
          let last = null;
          for (const ln of lines) {
            if (typeof ln !== 'string') continue;
            const m = ln.match(/score (cp|mate) (-?\\d+)/);
            if (m) last = m[1] === 'cp' ? Number(m[2]) : (Number(m[2]) > 0 ? 100000 - Number(m[2]) : -100000 - Number(m[2]));
          }
          return last;
        }

        export async function multiPV(fen, { multipv = 10, depth = 2, isCancelled, onStopped } = {}) {
          if (!(await available())) return null;
          const safeMpv = Math.max(1, Math.min(64, Math.round(Number(multipv) || 1)));
          const safeD = Math.max(1, Math.min(20, Math.round(Number(depth) || 2)));
          const key = fen + '|' + safeD;
          const cached = _cacheGet(key);
          if (cached && cached.mpv >= safeMpv) {
            _bStats.cacheHits++;
            return cached.res.length > safeMpv ? cached.res.slice(0, safeMpv) : cached.res;
          }
          const inf = _inflight.get(key);
          if (inf && inf.mpv >= safeMpv) {
            _bStats.inflightHits++;
            const r = await inf.p;
            if (!Array.isArray(r)) return r;
            return r.length > safeMpv ? r.slice(0, safeMpv) : r;
          }
          const cmds = [];
          if (_freshHash) cmds.push('ucinewgame');
          cmds.push(
            'setoption name UCI_ShowWDL value true',
            'setoption name MultiPV value ' + safeMpv,
            'position fen ' + fen,
            'go depth ' + safeD
          );
          let stopped = false;
          const work = (async () => {
            const lines = await _runBatch(cmds, safeD * 1500 + 8000, {
              isCancelled,
              onStopped: () => { stopped = true; if (onStopped) onStopped(); }
            });
            if (!Array.isArray(lines)) return null;
            let curDepth = 0;
            let cur = new Map();
            let prev = new Map();
            for (const ln of lines) {
              if (typeof ln !== 'string') continue;
              const dm = ln.match(/^info depth (\\d+)/);
              const mpv = ln.match(/ multipv (\\d+) /);
              const sc = ln.match(/ score (cp|mate) (-?\\d+)/);
              const pv = ln.match(/ pv (\\S+)/);
              const wdl = ln.match(/ wdl (\\d+) (\\d+) (\\d+)/);
              if (/ (?:upperbound|lowerbound)\\b/.test(ln)) continue;
              if (mpv && sc && pv) {
                const d = dm ? Number(dm[1]) : curDepth;
                if (d > curDepth) {
                  if (cur.size) prev = cur;
                  cur = new Map();
                  curDepth = d;
                }
                const cp = sc[1] === 'cp'
                  ? Number(sc[2])
                  : (Number(sc[2]) > 0 ? 100000 - Number(sc[2]) : -100000 - Number(sc[2]));
                cur.set(pv[1], { cp, wdl: wdl ? [Number(wdl[1]), Number(wdl[2]), Number(wdl[3])] : null });
              }
            }
            const out = new Map(cur);
            if (out.size < safeMpv) {
              for (const [m, info] of prev) {
                if (!out.has(m)) out.set(m, info);
              }
            }
            const res = [...out].map(([move, info]) => ({ move, cp: info.cp, wdl: info.wdl }));
            if (!stopped && res.length > 0 && (!cached || safeMpv >= cached.mpv)) {
              _cacheSet(key, { mpv: safeMpv, res });
            }
            return res;
          })();
          const entry = { mpv: safeMpv, p: work };
          if (!_inflight.has(key) || safeMpv > _inflight.get(key).mpv) _inflight.set(key, entry);
          try {
            return await work;
          } finally {
            if (_inflight.get(key) === entry) _inflight.delete(key);
          }
        }

        export async function stockfishBestAction(state, legalActions, opts = {}) {
          return null;
        }
        `;
        }

        async function buildObscuroRuntimeBundle(db, isCancelled = () => false, opts = {}) {
            const progScale = opts.progCb || ((pct, phase, detail) => updateProgressUI(pct, phase, detail));
            if (db) {
                const cached = await new Promise((res) => readCache(db, OBSCURO_RUNTIME_KEY, (_, v) => res(v)));
                if (cached && cached.agentUrl && cached.fogChessUrl && cached.exactBeliefUrl && cached.cjsModules && Object.keys(cached.cjsModules).length >= 5) {
                    // Always refresh the virtual Stockfish bridge from current code so bridge fixes
                    // take effect immediately without requiring a full IndexedDB wipe.
                    const dummyBundle = { ortEntryUrl: "__unused_ort__", chessEsmUrl: "__unused_chess__" };
                    const baseTranspile = _makeOrtTranspiler(dummyBundle);
                    cached.cjsModules[OBSCURO_STOCKFISH_VIRTUAL] = baseTranspile(makeStockfishBridgeSource(), OBSCURO_STOCKFISH_VIRTUAL, "__dyn");
                    return cached;
                }
            }

            const AGENT_URL = OBSCURO_CHESS_CDN + "src/ObscuroAgent.js";
            const FOG_URL = OBSCURO_CHESS_CDN + "src/FogChess.js";
            const EXACT_BELIEF_URL = OBSCURO_CHESS_CDN + "src/exactBelief.js";
            const modules = Object.create(null);
            const inflight = new Map();
            const importRe = /(?:(?:^|[\s;{}(),])(?:import|export)\b(?:[\s*{][^"';]*?\bfrom)?\s*|\bimport\s*\(\s*)["']([^"']+)["']/gm;

            const stripComments = (src) => {
                const len = src.length;
                let out = "";
                let i = 0;
                while (i < len) {
                    const c = src[i];
                    const n = src[i + 1];
                    if (c === "/" && n === "/") {
                        while (i < len && src[i] !== "\n") i++;
                        continue;
                    }
                    if (c === "/" && n === "*") {
                        i += 2;
                        while (i < len && !(src[i] === "*" && src[i + 1] === "/")) i++;
                        i += 2;
                        out += " ";
                        continue;
                    }
                    if (c === "'" || c === '"' || c === "`") {
                        const q = c;
                        out += q;
                        i++;
                        while (i < len) {
                            const ch = src[i];
                            out += ch;
                            i++;
                            if (ch === "\\" && i < len) {
                                out += src[i];
                                i++;
                                continue;
                            }
                            if (ch === q) break;
                        }
                        continue;
                    }
                    out += c;
                    i++;
                }
                return out;
            };

            const rewriteCodeImports = (src, baseUrl) => {
                const rewriteSeg = (seg) => seg.replace(
                    /((?:import|export)\b[^;"']*?\bfrom\s*|\bimport\s*\(\s*|^\s*import\s+)(["'])([^"']+)\2/gm,
                    (full, prefix, q, spec) => {
                        if (!spec || (!spec.startsWith(".") && !spec.startsWith("/") && !spec.startsWith("http"))) return full;
                        try {
                            const norm = _normalizeObscuroUrl(spec, baseUrl);
                            return norm ? `${prefix}${q}${norm}${q}` : full;
                        } catch (_) {
                            return full;
                        }
                    }
                );
                const len = src.length;
                let out = "";
                let codeStart = 0;
                let i = 0;
                while (i < len) {
                    const c = src[i];
                    const n = src[i + 1];
                    if ((c === "/" && n === "/") || (c === "/" && n === "*") || c === "'" || c === '"' || c === "`") {
                        if (i > codeStart) out += rewriteSeg(src.slice(codeStart, i));
                        if (c === "/" && n === "/") {
                            const s = i;
                            while (i < len && src[i] !== "\n") i++;
                            out += src.slice(s, i);
                        } else if (c === "/" && n === "*") {
                            const s = i;
                            i += 2;
                            while (i < len && !(src[i] === "*" && src[i + 1] === "/")) i++;
                            i += 2;
                            out += src.slice(s, i);
                        } else {
                            const q = c;
                            const s = i;
                            i++;
                            while (i < len) {
                                if (src[i] === "\\") { i += 2; continue; }
                                if (src[i] === q) { i++; break; }
                                i++;
                            }
                            out += src.slice(s, i);
                        }
                        codeStart = i;
                        continue;
                    }
                    i++;
                }
                if (codeStart < len) out += rewriteSeg(src.slice(codeStart));
                return out;
            };

            modules[OBSCURO_STOCKFISH_VIRTUAL] = makeStockfishBridgeSource();

            const crawl = (url, fromUrl = "entry") => {
                if (!url || modules[url]) return Promise.resolve();
                if (inflight.has(url)) return inflight.get(url);
                const p = (async () => {
                    if (isCancelled()) throw new Error("Cancelled");
                    const shortName = url.split("/").filter(Boolean).slice(-2).join("/");
                    progScale(Math.min(72, 10 + Object.keys(modules).length * 3), "Downloading Obscuro Fog Engine", shortName);
                    let code;
                    try {
                        code = await _fetchModuleText(url);
                    } catch (err) {
                        throw new Error(`${err?.message || err} [url=${url} from=${fromUrl}]`);
                    }
                    if (isCancelled()) throw new Error("Cancelled");
                    const scanCode = stripComments(code);
                    const deps = [];
                    importRe.lastIndex = 0;
                    let m;
                    while ((m = importRe.exec(scanCode)) !== null) {
                        const spec = m[1];
                        if (!spec || (!spec.startsWith(".") && !spec.startsWith("/") && !spec.startsWith("http"))) continue;
                        let depUrl = null;
                        try { depUrl = _normalizeObscuroUrl(spec, url); } catch (_) { continue; }
                        if (depUrl && depUrl !== OBSCURO_STOCKFISH_VIRTUAL && !/\.d\.ts(?:[?#].*)?$/i.test(depUrl) && !deps.includes(depUrl)) {
                            deps.push(depUrl);
                        }
                    }
                    modules[url] = code;
                    if (deps.length) await Promise.all(deps.map((d) => crawl(d, url)));
                })();
                inflight.set(url, p);
                return p;
            };

            progScale(8, "Downloading Obscuro Fog Engine", "Connecting to GitHub/jsDelivr...");
            await Promise.all([crawl(AGENT_URL), crawl(FOG_URL), crawl(EXACT_BELIEF_URL)]);
            if (isCancelled()) throw new Error("Cancelled");

            // Reuse maia3.js transpiler with custom spec normalization (rewrites vendor/obscuro/* & stockfish.js).
            const dummyBundle = { ortEntryUrl: "__unused_ort__", chessEsmUrl: "__unused_chess__" };
            const baseTranspile = _makeOrtTranspiler(dummyBundle);
            const cjsModules = {};
            for (const url of Object.keys(modules)) {
                const rewritten = rewriteCodeImports(modules[url], url);
                const transpiled = baseTranspile(rewritten, url, "__dyn");
                cjsModules[url] = transpiled.replace(
                    /(__req(?:Def)?|__dyn)\(("[^"]+")\)/g,
                    (full, fn, jsonSpec) => {
                        try {
                            const spec = JSON.parse(jsonSpec);
                            const norm = _normalizeObscuroUrl(spec, url);
                            return norm ? `${fn}(${JSON.stringify(norm)})` : full;
                        } catch (_) {
                            return full;
                        }
                    }
                );
            }

            const bundle = {
                agentUrl: AGENT_URL,
                fogChessUrl: FOG_URL,
                exactBeliefUrl: EXACT_BELIEF_URL,
                stockfishUrl: OBSCURO_STOCKFISH_VIRTUAL,
                cjsModules
            };
            if (db) {
                writeCache(db, OBSCURO_RUNTIME_KEY, bundle);
            }
            return bundle;
        }

        function createFowSfBridge(db, isCancelled = () => false) {
            let sfWorker = null;
            let sfBlobUrls = [];
            let sfReady = null;
            let sfQueue = Promise.resolve();
            let activeLines = null;
            let activeResolve = null;
            let activeWaitFor = "bestmove";
            let activeTimer = null;
            let needsSync = false;
            let dead = false;
            let crashRestarts = 0;
            let lastCmds = [];
            let lastMultiPV = null;
            let sentWdl = false;
            const MAX_CRASH_RESTARTS = 2;
            const stats = { status: "idle", modelId: "", okCalls: 0, nullCalls: 0, skippedIllegal: 0, skipReasons: {}, sampleSkipFen: "", timeouts: 0, lastError: "" };

            const checkLegalSfFen = (fen) => {
                if (!fen || typeof fen !== "string") return "empty";
                const parts = fen.trim().split(/\s+/);
                if (parts.length < 2 || (parts[1] !== "w" && parts[1] !== "b")) return "side";
                const b64 = fenToBoard64(fen);
                if (!b64 || b64.length !== 64) return "b64";
                let wk = -1, bk = -1, wkCount = 0, bkCount = 0;
                let wTotal = 0, bTotal = 0;
                let wP = 0, wN = 0, wB = 0, wR = 0, wQ = 0;
                let bP = 0, bN = 0, bB = 0, bR = 0, bQ = 0;
                for (let i = 0; i < 64; i++) {
                    const ch = b64[i];
                    if (!ch || ch === ".") continue;
                    if (ch >= "A" && ch <= "Z") wTotal++;
                    else bTotal++;
                    if (ch === "K") { wk = i; wkCount++; }
                    else if (ch === "k") { bk = i; bkCount++; }
                    else if (ch === "P") { if (i < 8 || i >= 56) return "wp_rank"; wP++; }
                    else if (ch === "p") { if (i < 8 || i >= 56) return "bp_rank"; bP++; }
                    else if (ch === "N") wN++;
                    else if (ch === "B") wB++;
                    else if (ch === "R") wR++;
                    else if (ch === "Q") wQ++;
                    else if (ch === "n") bN++;
                    else if (ch === "b") bB++;
                    else if (ch === "r") bR++;
                    else if (ch === "q") bQ++;
                }
                if (wkCount !== 1 || bkCount !== 1) return "kings";
                // Stockfish 19 calls exit(1) on impossible piece/pawn counts (e.g. 9 pawns / 17 pieces from broken FoW samples).
                if (wTotal > 16 || bTotal > 16 || wP > 8 || bP > 8) return "counts";
                const wPromo = Math.max(0, wQ - 1) + Math.max(0, wR - 2) + Math.max(0, wB - 2) + Math.max(0, wN - 2);
                const bPromo = Math.max(0, bQ - 1) + Math.max(0, bR - 2) + Math.max(0, bB - 2) + Math.max(0, bN - 2);
                if (wP + wPromo > 8 || bP + bPromo > 8) return "promo";
                // Stockfish aborts if the side NOT to move is already in check (common in FoW sampled boards).
                const moverIsWhite = parts[1] === "w";
                const oppKingIdx = moverIsWhite ? bk : wk;
                if (isAttackedBy(b64, oppKingIdx, moverIsWhite)) return "opp_check";
                return "";
            };

            const revokeSfBlobUrls = () => {
                for (const u of sfBlobUrls) {
                    try { URL.revokeObjectURL(u); } catch (_) {}
                }
                sfBlobUrls = [];
            };

            // Build sibling SF workers without clobbering/revoking the Obscuro worker's blob URLs.
            const buildIsolatedSfWorker = (fn) => {
                const saved = Array.isArray(state._engineBlobUrls) ? state._engineBlobUrls.slice() : [];
                state._engineBlobUrls = [];
                let w = null;
                try {
                    w = fn();
                    revokeSfBlobUrls();
                    sfBlobUrls = Array.isArray(state._engineBlobUrls) ? state._engineBlobUrls.slice() : [];
                } finally {
                    state._engineBlobUrls = saved;
                }
                return w;
            };

            const cleanupActive = (res) => {
                if (activeTimer) { clearTimeout(activeTimer); activeTimer = null; }
                const fn = activeResolve;
                activeResolve = null;
                activeLines = null;
                if (fn) fn(res);
            };

            const syncFence = () => new Promise((resolve) => {
                if (!sfWorker || dead) { needsSync = false; resolve(false); return; }
                activeLines = [];
                activeWaitFor = "readyok";
                activeResolve = () => { needsSync = false; resolve(true); };
                activeTimer = setTimeout(() => { cleanupActive(null); resolve(false); }, 4000);
                try {
                    sfWorker.postMessage("stop");
                    sfWorker.postMessage("isready");
                } catch (_) {
                    cleanupActive(null);
                    resolve(false);
                }
            });

            const spawn = () => {
                if (sfReady) return sfReady;
                stats.status = "loading";
                const m = getEngineById("sf19_lite");
                sfReady = new Promise((resolve) => {
                    const failSpawn = (errTxt) => {
                        const msg = String(errTxt || "sf19_lite init failed");
                        stats.status = "error";
                        stats.lastError = msg;
                        try { console.error("[Obscuro SF19]", msg); } catch (_) {}
                        if (sfWorker) {
                            try { sfWorker.terminate(); } catch (_) {}
                            sfWorker = null;
                        }
                        revokeSfBlobUrls();
                        sfReady = null;
                        resolve(false);
                    };
                    if (dead || isCancelled()) { failSpawn("cancelled"); return; }
                    if (crashRestarts > MAX_CRASH_RESTARTS) {
                        stats.status = "error";
                        resolve(false);
                        return;
                    }

                    const initWorker = (w) => {
                        sfWorker = w;
                        let settled = false;
                        let sentReady = false;
                        let initTimer = null;
                        lastMultiPV = null;
                        sentWdl = false;
                        const handlePostInitCrash = (msg, extra = null) => {
                            if (sfWorker !== w) return;
                            crashRestarts++;
                            const cmdStr = Array.isArray(lastCmds) ? lastCmds.join(" ; ") : "";
                            const extraStr = extra ? (extra.stack || extra.message || (() => { try { return JSON.stringify(extra); } catch (_) { return String(extra); } })()) : "";
                            stats.status = "error";
                            stats.lastError = `${msg}${cmdStr ? " | " + cmdStr : ""}`;
                            try { console.error("[Obscuro SF19 crash] " + JSON.stringify({ msg, extra: extraStr, crashRestarts, lastCmds })); } catch (_) {}
                            try { w.terminate(); } catch (_) {}
                            sfWorker = null;
                            revokeSfBlobUrls();
                            needsSync = false;
                            cleanupActive(null);
                            sfReady = crashRestarts > MAX_CRASH_RESTARTS ? Promise.resolve(false) : null;
                        };
                        const done = (ok, errTxt = "") => {
                            if (settled) return;
                            settled = true;
                            if (initTimer) { clearTimeout(initTimer); initTimer = null; }
                            if (ok) {
                                stats.status = "ok";
                                stats.modelId = m.id;
                                stats.lastError = "";
                                resolve(true);
                            } else {
                                failSpawn(errTxt || "sf19_lite init failed");
                            }
                        };
                        w.onerror = (e) => {
                            const msg = e?.error?.message || e?.message || "SF19 worker error";
                            if (!settled) done(false, msg);
                            else handlePostInitCrash(msg, e?.error || null);
                        };
                        w.onmessage = (ev) => {
                            const ln = typeof ev.data === "string" ? ev.data.trim() : "";
                            if (!ln) return;
                            if (ln.startsWith("worker_err:")) {
                                const errMsg = ln.slice(11);
                                if (!settled) done(false, errMsg);
                                else handlePostInitCrash(errMsg);
                                return;
                            }
                            if (!settled && !sentReady && (ln === "uciok" || ln.startsWith("uciok"))) {
                                sentReady = true;
                                try {
                                    w.postMessage("setoption name Hash value 64");
                                    w.postMessage("setoption name UCI_ShowWDL value true");
                                    sentWdl = true;
                                    w.postMessage("isready");
                                } catch (err) { done(false, err?.message || "isready failed"); }
                                return;
                            }
                            if (!settled && (ln === "readyok" || ln.startsWith("readyok"))) {
                                done(true);
                                return;
                            }
                            if (activeLines) {
                                activeLines.push(ln);
                                if (ln.startsWith(activeWaitFor)) {
                                    cleanupActive(activeLines);
                                }
                            }
                        };
                        try {
                            w.postMessage("uci");
                        } catch (err) {
                            done(false, err?.message || "postMessage failed");
                            return;
                        }
                        initTimer = setTimeout(() => done(false, sentReady ? "readyok timeout" : "uciok timeout"), 25000);
                    };

                    const jsKey = m.cacheKey + "_js";
                    const wasmKey = m.cacheKey + "_wasm";
                    const handleWasm = (js, wasm) => {
                        try {
                            initWorker(buildIsolatedSfWorker(() => buildWasmPatchedEngine(js, wasm)));
                        } catch (err) {
                            failSpawn(err?.message || "sf19_lite worker build failed");
                        }
                    };
                    const fetchWasm = (js) => xhrBinary(
                        m.wasmUrl,
                        (b) => { if (db) writeCache(db, wasmKey, b); handleWasm(js, b); },
                        (err) => failSpawn(`sf19_lite wasm download: ${err?.message || err}`),
                        null,
                        [m.cacheKey + ".wasm"],
                        { db, cacheKey: m.cacheKey + "_wasm_dl", approxBytes: m.approxBytes || 0 }
                    );
                    const loadWasm = (js) => {
                        if (!db) { fetchWasm(js); return; }
                        readCache(db, wasmKey, (_, cw) => {
                            const bytes = cw ? (cw instanceof Uint8Array ? cw : new Uint8Array(cw)) : null;
                            if (bytes && isValidBinaryPayload(bytes, m.wasmUrl)) {
                                handleWasm(js, bytes);
                            } else {
                                if (cw) try { require("engines/cache-download.js").deleteCache(db, wasmKey); } catch (_) {}
                                fetchWasm(js);
                            }
                        });
                    };
                    const fetchJs = () => xhrText(
                        m.jsUrl,
                        (js) => { if (db) writeCache(db, jsKey, js); loadWasm(js); },
                        (err) => failSpawn(`sf19_lite js download: ${err?.message || err}`),
                        null,
                        [m.cacheKey + ".js"]
                    );
                    const bundledJs = getBundledSfJs();
                    if (bundledJs) {
                        loadWasm(bundledJs);
                    } else if (db) {
                        readCache(db, jsKey, (_, cj) => {
                            if (cj) loadWasm(cj);
                            else fetchJs();
                        });
                    } else {
                        fetchJs();
                    }
                });
                return sfReady;
            };

            return {
                warmup: () => spawn(),
                getStats: () => ({ ...stats, skipReasons: { ...stats.skipReasons } }),
                run(cmds, timeoutMs = 8000) {
                    const p = sfQueue.then(async () => {
                        if (dead) return null;
                        const ok = await spawn();
                        if (!ok || !sfWorker || dead) { stats.nullCalls++; return null; }
                        // Drain any stale bestmove/info lines after a prior timeout or stop so evaluations never shift off by 1 query.
                        if (needsSync) await syncFence();
                        if (!sfWorker || dead) { stats.nullCalls++; return null; }
                        // Skip illegal FoW sampled FENs instead of letting Stockfish 19 abort.
                        const posCmd = Array.isArray(cmds) ? cmds.find((c) => typeof c === "string" && c.startsWith("position fen ")) : null;
                        if (posCmd) {
                            const fenStr = posCmd.slice(13);
                            const skipReason = checkLegalSfFen(fenStr);
                            if (skipReason) {
                                stats.skippedIllegal++;
                                stats.skipReasons[skipReason] = (stats.skipReasons[skipReason] || 0) + 1;
                                if (!stats.sampleSkipFen) stats.sampleSkipFen = fenStr;
                                return null;
                            }
                        }
                        const outCmds = [];
                        for (const c of (cmds || [])) {
                            if (c === "setoption name UCI_ShowWDL value true") {
                                if (sentWdl) continue;
                                sentWdl = true;
                            } else if (typeof c === "string" && c.startsWith("setoption name MultiPV value ")) {
                                const val = c.slice(29).trim();
                                if (lastMultiPV === val) continue;
                                lastMultiPV = val;
                            }
                            outCmds.push(c);
                        }
                        lastCmds = outCmds.slice();
                        const res = await new Promise((resolve) => {
                            activeLines = [];
                            activeResolve = resolve;
                            activeWaitFor = "bestmove";
                            activeTimer = setTimeout(() => {
                                stats.timeouts++;
                                needsSync = true;
                                try { sfWorker?.postMessage("stop"); } catch (_) {}
                                cleanupActive(null);
                            }, Math.max(1500, timeoutMs));
                            try {
                                for (const c of outCmds) sfWorker.postMessage(c);
                            } catch (_) {
                                needsSync = true;
                                cleanupActive(null);
                            }
                        });
                        if (Array.isArray(res)) stats.okCalls++;
                        else stats.nullCalls++;
                        return res;
                    });
                    sfQueue = p.catch(() => {});
                    return p;
                },
                stop() {
                    needsSync = true;
                    try { sfWorker?.postMessage("stop"); } catch (_) {}
                },
                terminate() {
                    dead = true;
                    cleanupActive(null);
                    if (sfWorker) {
                        try { sfWorker.terminate(); } catch (_) {}
                        sfWorker = null;
                    }
                    revokeSfBlobUrls();
                    sfReady = null;
                }
            };
        }

        function actionToUci(action) {
            if (!action || !action.from || !action.to) return "";
            const rawPromo = action.payload?.promote || action.promote || action.promotion || "";
            const promo = rawPromo ? String(rawPromo)[0].toLowerCase() : "";
            return `${action.from}${action.to}${promo}`;
        }

        function toObscuroObservation(domObs, opts = {}) {
            if (!domObs || !domObs.ownPieces) return null;
            const myColorFull = domObs.myColor === "b" ? "black" : "white";
            const board = {};
            const idCounters = {};
            const addPiece = (rec) => {
                const ownerId = rec.color === "b" ? "black" : "white";
                const type = PIECE_TYPE_MAP[rec.piece];
                if (!type) return;
                const prefix = ownerId === "white" ? "w" : "b";
                const k = `${prefix}${rec.piece}`;
                const n = (idCounters[k] = (idCounters[k] || 0) + 1);
                board[rec.square] = {
                    id: `${prefix}${rec.piece}${n === 1 ? "" : n}`,
                    ownerId,
                    type,
                    position: rec.square,
                    alive: true
                };
            };
            const occupied = new Set();
            for (const p of domObs.ownPieces) {
                if (!p || !p.square) continue;
                if (occupied.has(p.square)) return null;
                occupied.add(p.square);
                addPiece(p);
            }
            for (const p of domObs.enemyPieces || []) {
                if (!p || !p.square) continue;
                // Reject overlapping own+enemy capture frames (e.g. live M10 where ghost d4:bp overlapped d4:wb
                // and injected phantom "e3" visibility into exactBelief, killing P 34090->0).
                if (occupied.has(p.square)) return null;
                occupied.add(p.square);
                addPiece(p);
            }

            const fogSet = new Set(domObs.fogged || []);
            const visibleSet = new Set();
            for (let rank = 1; rank <= 8; rank++) {
                for (let f = 0; f < 8; f++) {
                    const sq = String.fromCharCode(97 + f) + rank;
                    if (!fogSet.has(sq)) visibleSet.add(sq);
                }
            }
            // Chess.com keeps empty pawn diagonal-attack squares fogged, while exactBelief.js's
            // obsContext() always marks them visible (pawn diagonals unconditionally). Since Chess.com
            // always reveals an enemy piece on a pawn capture diagonal, any fogged diagonal is
            // mathematically guaranteed empty — adding it keeps exactBelief 100% synced with zero loss.
            const pawnDr = domObs.myColor === "b" ? -1 : 1;
            const pawnStartRank = domObs.myColor === "b" ? 7 : 2;
            const reachVis = new Set();
            const addSq = (f, r) => {
                if (f >= 0 && f < 8 && r >= 1 && r <= 8) reachVis.add(String.fromCharCode(97 + f) + r);
            };
            const N_DIRS = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
            const K_DIRS = [[0,1],[0,-1],[1,0],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]];
            const R_DIRS = [[0,1],[0,-1],[1,0],[-1,0]];
            const B_DIRS = [[1,1],[1,-1],[-1,1],[-1,-1]];
            const Q_DIRS = R_DIRS.concat(B_DIRS);
            // Derive visibility strictly from the final deduplicated `board` object so visibleSquares
            // can never disagree with obs.board.
            for (const sqKey of Object.keys(board)) {
                const pc = board[sqKey];
                if (!pc || pc.ownerId !== myColorFull || sqKey.length < 2) continue;
                const pf = sqKey.charCodeAt(0) - 97;
                const pr = sqKey.charCodeAt(1) - 48;
                addSq(pf, pr);
                if (pc.type === "pawn") {
                    const nr = pr + pawnDr;
                    if (nr >= 1 && nr <= 8) {
                        if (pf > 0) {
                            const dL = String.fromCharCode(97 + pf - 1) + nr;
                            visibleSet.add(dL);
                            reachVis.add(dL);
                        }
                        if (pf < 7) {
                            const dR = String.fromCharCode(97 + pf + 1) + nr;
                            visibleSet.add(dR);
                            reachVis.add(dR);
                        }
                        const s1 = String.fromCharCode(97 + pf) + nr;
                        // Match exactBelief.js visibilityMatches() bit-for-bit: pawn push squares are
                        // visible ONLY when empty (s2 only when both s1 and s2 are empty).
                        if (!board[s1]) {
                            reachVis.add(s1);
                            if (pr === pawnStartRank) {
                                const r2 = pr + 2 * pawnDr;
                                if (r2 >= 1 && r2 <= 8) {
                                    const s2 = String.fromCharCode(97 + pf) + r2;
                                    if (!board[s2]) reachVis.add(s2);
                                }
                            }
                        }
                    }
                } else if (pc.type === "knight") {
                    for (const [df, dr] of N_DIRS) addSq(pf + df, pr + dr);
                } else if (pc.type === "king") {
                    for (const [df, dr] of K_DIRS) addSq(pf + df, pr + dr);
                } else {
                    const dirs = pc.type === "rook" ? R_DIRS : (pc.type === "bishop" ? B_DIRS : Q_DIRS);
                    for (const [df, dr] of dirs) {
                        let nf = pf + df, nr = pr + dr;
                        while (nf >= 0 && nf < 8 && nr >= 1 && nr <= 8) {
                            const sq = String.fromCharCode(97 + nf) + nr;
                            reachVis.add(sq);
                            if (board[sq]) break;
                            nf += df;
                            nr += dr;
                        }
                    }
                }
            }
            // Strip transient Chess.com ghost squares AND unreachable ghost enemy pieces
            // (e.g. live M18 where e1:wk remained rendered behind blocking e2:wb on the e8:bq file,
            // killing ExactBelief 1770->0). Derive strictly from reachVis to match exactBelief.js.
            for (const sq of Array.from(visibleSet)) {
                if (!reachVis.has(sq)) visibleSet.delete(sq);
            }
            for (const sq of Object.keys(board)) {
                if (board[sq] && board[sq].ownerId !== myColorFull && !reachVis.has(sq)) {
                    delete board[sq];
                }
            }
            const visibleSquares = Array.from(visibleSet).sort();

            const activePly = domObs.activePly || 0;
            const turnNumber = opts.turnNumber ?? (activePly <= 1 ? 1 : (Math.floor(activePly / 2) + 1));
            const timeMs = Number(opts.fowTimeMs) || 0;
            const diff = Math.min(100, Math.max(0, Number(opts.fowDifficulty ?? 100)));
            const worlds = Math.min(64, Math.max(4, parseInt(opts.fowWorlds, 10) || 48));
            const maxRounds = Math.min(100, Math.max(5, parseInt(opts.fowMaxRounds, 10) || 100));

            return {
                gameName: "Chess",
                turnNumber,
                activePlayers: [myColorFull],
                currentPhase: "action",
                players: opts.players || [{ id: "white" }, { id: "black" }],
                board,
                units: Object.values(board).filter(Boolean),
                lastActions: null,
                visibleSquares,
                viewerId: myColorFull,
                gameSpecific: {
                    enPassantTarget: opts.enPassantTarget || null,
                    castlingRights: opts.castlingRights || {
                        white: { kingSide: true, queenSide: true },
                        black: { kingSide: true, queenSide: true }
                    },
                    halfMoveClock: opts.halfMoveClock || 0,
                    inCheck: false,
                    fogOfWar: true,
                    // Keep Obscuro in full power mode (aiTimeMs: null, difficulty: diff);
                    // timeBudgetMs: 0 tells fow_step to apply adaptive belief-size timing (0.5s-4.2s).
                    aiTimeMs: null,
                    difficulty: diff,
                    obscuro: {
                        worlds,
                        particles: worlds,
                        maxRounds,
                        timeBudgetMs: timeMs > 0 ? timeMs : 0
                    }
                }
            };
        }

        function spawnObscuroWorker(bundle, model, db) {
            revokeEngineBlobUrls();
            const blobUrls = [];
            const parts = [];
            parts.push(`
        function _fmtFowErr(e) {
            if (!e) return "Unknown Obscuro worker error";
            var inner = e.error || e.reason || null;
            if (inner) return inner.message || String(inner);
            return e.message || String(e);
        }
        self.addEventListener("error", function(err) { self.postMessage({ type: "error", message: _fmtFowErr(err) }); });
        self.addEventListener("unhandledrejection", function(ev) { self.postMessage({ type: "error", message: "Unhandled Rejection: " + _fmtFowErr(ev) }); });

        const _uciPending = new Map();
        let _uciSeq = 0;
        self.__fowUciRequest = function(cmds, timeoutMs, opts) {
            return new Promise((resolve) => {
                const id = ++_uciSeq;
                let poll = null;
                const finish = (lines) => {
                    if (poll) { clearInterval(poll); poll = null; }
                    _uciPending.delete(id);
                    resolve(lines);
                };
                _uciPending.set(id, finish);
                self.postMessage({ type: "fow_uci", id, cmds, timeoutMs });
                if (opts && typeof opts.isCancelled === "function") {
                    poll = setInterval(() => {
                        if (opts.isCancelled()) {
                            if (poll) { clearInterval(poll); poll = null; }
                            if (typeof opts.onStopped === "function") opts.onStopped();
                            self.postMessage({ type: "fow_uci_stop", id });
                        }
                    }, 100);
                }
            });
        };

        const __mods = Object.create(null);
        const __modPromises = Object.create(null);
        const __modFactories = Object.create(null);
        function __normFowId(id, baseUrl) {
            if (!id || id === ${JSON.stringify(OBSCURO_STOCKFISH_VIRTUAL)}) return id;
            var s = String(id);
            if (baseUrl && (s.charAt(0) === "." || s.charAt(0) === "/")) {
                try { s = new URL(s, baseUrl).href; } catch (_) {}
            }
            var clean = s.split("?")[0].split("#")[0];
            if (clean.endsWith("/src/stockfish.js")) return ${JSON.stringify(OBSCURO_STOCKFISH_VIRTUAL)};
            var marker = "/vendor/obscuro/";
            var vi = clean.indexOf(marker);
            if (vi !== -1 && vi + marker.length < clean.length) return ${JSON.stringify(OBSCURO_AI_CDN)} + clean.slice(vi + marker.length);
            return s;
        }
        async function __req(id, stack, baseUrl) {
            id = __normFowId(id, baseUrl);
            if (__mods[id]) {
                if (__modPromises[id] && (!stack || !stack.has(id))) await __modPromises[id];
                return __mods[id];
            }
            const fn = __modFactories[id];
            if (!fn) throw new Error("Missing bundled Obscuro module: " + id + (baseUrl ? " (from " + baseUrl + ")" : ""));
            const exp = { __esModule: true };
            __mods[id] = exp;
            const nextStack = new Set(stack);
            nextStack.add(id);
            const reqScoped = (dep) => __req(dep, nextStack, id);
            const reqDefScoped = async (dep) => { const m = await __req(dep, nextStack, id); return (m && "default" in m) ? m.default : m; };
            const dynScoped = (dep) => __req(dep, nextStack, id);
            const p = (async () => { await fn(reqScoped, reqDefScoped, exp, dynScoped); })();
            __modPromises[id] = p;
            await p;
            return exp;
        }
        `);
            for (const url of Object.keys(bundle.cjsModules || {})) {
                parts.push(`__modFactories[${JSON.stringify(url)}] = async function(__req, __reqDef, __exp, __dyn) {\n"use strict";\n`, bundle.cjsModules[url], "\n};\n");
            }
            parts.push(`
        let FogChess = null, ChessObscuroAgent = null, getExactBelief = null, _agent = null;
        let _getLeafEvalStats = null, _resetLeafEvalStats = null;
        let _getBridgeStats = null, _resetBridgeStats = null;
        let _inChooseTurn = null;
        let _fogModKeys = [], _fogKeys = [], _ebModKeys = [];
        let _playersByGame = new Map();
        let _lastActionByGame = new Map();
        let _lastObsByGame = new Map();
        let _castlingByGame = new Map();
        let _preTurnSnapByGame = new Map();
        let _lastEbOverheadByGame = new Map();

        function _cloneCr(cr) {
            if (!cr || !cr.white || !cr.black) return null;
            return {
                white: { kingSide: Boolean(cr.white.kingSide), queenSide: Boolean(cr.white.queenSide) },
                black: { kingSide: Boolean(cr.black.kingSide), queenSide: Boolean(cr.black.queenSide) }
            };
        }

        function _ownSig(o, me) {
            const b = (o && o.board) || {};
            return Object.keys(b)
                .filter((sq) => b[sq] && b[sq].ownerId === me)
                .sort()
                .map((sq) => sq + (b[sq].type === "knight" ? "n" : b[sq].type[0]))
                .join(",");
        }

        function _obsContentKey(o) {
            const b = (o && o.board) || {};
            const pcs = Object.keys(b)
                .sort()
                .map((sq) => sq + ":" + b[sq].ownerId[0] + (b[sq].type === "knight" ? "n" : b[sq].type[0]))
                .join(",");
            const vis = Array.isArray(o && o.visibleSquares) ? o.visibleSquares.slice().sort().join(",") : "";
            return pcs + "|" + vis;
        }

        function _snapshotEb(eb) {
            if (!eb) return null;
            const P = eb.P;
            const stride = (eb._par && eb._par.length) ? eb._par.length : 66;
            let pSnap = null;
            if (P && P.n === 0) {
                pSnap = { empty: true, StoreCtor: P.constructor || null };
            } else if (P && P.n > 0 && P.n <= 200000 && P.buf && P.w && P.h) {
                pSnap = {
                    empty: false,
                    StoreCtor: P.constructor,
                    n: P.n,
                    buf: P.buf.slice(0, P.n * stride),
                    w: P.w.slice(0, P.n),
                    h: P.h.slice(0, P.n)
                };
            } else if (P) {
                return null;
            }
            const scalars = {};
            for (const k of Object.keys(eb)) {
                if (k === "P" || k === "_history" || k === "_fowAutoCommit") continue;
                const v = eb[k];
                const t = typeof v;
                if (t === "boolean" || t === "number" || t === "string" || v === null || v === undefined) {
                    scalars[k] = v;
                }
            }
            const histCopy = Array.isArray(eb._history) ? eb._history.slice() : null;
            return { pSnap, scalars, histCopy };
        }

        function _restoreEb(eb, snap) {
            if (!eb || !snap) return false;
            if (snap.pSnap) {
                if (snap.pSnap.empty) {
                    if (snap.pSnap.StoreCtor) eb.P = new snap.pSnap.StoreCtor(1);
                    else if (eb.P) eb.P.n = 0;
                } else {
                    const restored = new snap.pSnap.StoreCtor(Math.max(1, snap.pSnap.n));
                    restored.buf.set(snap.pSnap.buf);
                    restored.w.set(snap.pSnap.w);
                    restored.h.set(snap.pSnap.h);
                    restored.n = snap.pSnap.n;
                    eb.P = restored;
                }
            }
            for (const k of Object.keys(snap.scalars || {})) {
                try { eb[k] = snap.scalars[k]; } catch (_) {}
            }
            if (Array.isArray(snap.histCopy)) eb._history = snap.histCopy.slice();
            eb._fowAutoCommit = null;
            return true;
        }

        function _getPlayers(gameId) {
            const k = String(gameId || "default");
            if (!_playersByGame.has(k)) {
                _playersByGame.set(k, [{ id: "white" }, { id: "black" }]);
            }
            return _playersByGame.get(k);
        }

        function _updateCastling(gameId, obs) {
            if (!_castlingByGame.has(gameId)) {
                _castlingByGame.set(gameId, {
                    white: { kingSide: true, queenSide: true },
                    black: { kingSide: true, queenSide: true }
                });
            }
            const cr = _castlingByGame.get(gameId);
            const vis = new Set(Array.isArray(obs.visibleSquares) ? obs.visibleSquares : []);
            const b = obs.board || {};
            const chk = (sq, owner, type) => {
                if (!vis.has(sq)) return true;
                const p = b[sq];
                return Boolean(p && p.ownerId === owner && p.type === type);
            };
            if (!chk("e1", "white", "king")) { cr.white.kingSide = false; cr.white.queenSide = false; }
            else {
                if (!chk("h1", "white", "rook")) cr.white.kingSide = false;
                if (!chk("a1", "white", "rook")) cr.white.queenSide = false;
            }
            if (!chk("e8", "black", "king")) { cr.black.kingSide = false; cr.black.queenSide = false; }
            else {
                if (!chk("h8", "black", "rook")) cr.black.kingSide = false;
                if (!chk("a8", "black", "rook")) cr.black.queenSide = false;
            }
            return {
                white: { kingSide: cr.white.kingSide, queenSide: cr.white.queenSide },
                black: { kingSide: cr.black.kingSide, queenSide: cr.black.queenSide }
            };
        }

        function _inferOwnMove(prevObs, currObs, me, prevLegal) {
            if (!prevObs || !currObs || !Array.isArray(prevLegal) || !prevLegal.length) return null;
            const mapOwn = (o) => {
                const m = new Map();
                const b = o.board || {};
                for (const sq of Object.keys(b)) {
                    const p = b[sq];
                    if (p && p.ownerId === me) m.set(sq, p.type);
                }
                return m;
            };
            const pMap = mapOwn(prevObs);
            const cMap = mapOwn(currObs);
            const arrived = [];
            const vacated = [];
            for (const [sq, type] of cMap) {
                if (pMap.get(sq) !== type) arrived.push({ sq, type });
            }
            for (const [sq, type] of pMap) {
                if (cMap.get(sq) !== type) vacated.push({ sq, type });
            }
            if (!arrived.length || !vacated.length) return null;
            // Handle castling explicitly when king and rook both move.
            const kFrom = me === "white" ? "e1" : "e8";
            const kToKS = me === "white" ? "g1" : "g8";
            const kToQS = me === "white" ? "c1" : "c8";
            if (vacated.some((v) => v.sq === kFrom && v.type === "king")) {
                if (arrived.some((a) => a.sq === kToKS && a.type === "king")) {
                    const ks = prevLegal.find((a) => a.from === kFrom && a.to === kToKS);
                    if (ks) return ks;
                }
                if (arrived.some((a) => a.sq === kToQS && a.type === "king")) {
                    const qs = prevLegal.find((a) => a.from === kFrom && a.to === kToQS);
                    if (qs) return qs;
                }
            }
            const candidates = prevLegal.filter((act) => {
                if (!vacated.some((v) => v.sq === act.from)) return false;
                const arr = arrived.find((a) => a.sq === act.to);
                if (!arr) return false;
                const fromType = pMap.get(act.from);
                if (act.payload && act.payload.promote) return String(act.payload.promote).toLowerCase() === arr.type;
                return fromType === arr.type;
            });
            return candidates.length === 1 ? candidates[0] : (candidates[0] || null);
        }

        function _actToUci(a) {
            if (!a || !a.from || !a.to) return "";
            const rawP = (a.payload && a.payload.promote) || a.promote || a.promotion || "";
            const p = rawP ? String(rawP)[0].toLowerCase() : "";
            return a.from + a.to + p;
        }

        self.onmessage = async (ev) => {
            const d = ev.data;
            if (!d || typeof d !== "object") return;
            if (d.type === "fow_uci_res") {
                const fn = _uciPending.get(d.id);
                if (fn) fn(d.lines || null);
                return;
            }
            if (d.type === "fow_init") {
                try {
                    const fogMod = await __req(${JSON.stringify(bundle.fogChessUrl)});
                    const agentMod = await __req(${JSON.stringify(bundle.agentUrl)});
                    const ebMod = await __req(${JSON.stringify(bundle.exactBeliefUrl)});
                    FogChess = fogMod.FogChess || fogMod.default;
                    ChessObscuroAgent = agentMod.ChessObscuroAgent;
                    getExactBelief = ebMod.getExactBelief;
                    _getLeafEvalStats = typeof agentMod.getLeafEvalStats === "function" ? agentMod.getLeafEvalStats : null;
                    _resetLeafEvalStats = typeof agentMod.resetLeafEvalStats === "function" ? agentMod.resetLeafEvalStats : null;
                    try {
                        const sfBridgeMod = await __req(${JSON.stringify(OBSCURO_STOCKFISH_VIRTUAL)});
                        _getBridgeStats = typeof sfBridgeMod.getBridgeStats === "function" ? sfBridgeMod.getBridgeStats : null;
                        _resetBridgeStats = typeof sfBridgeMod.resetBridgeStats === "function" ? sfBridgeMod.resetBridgeStats : null;
                    } catch (_) {}
                    _fogModKeys = Object.keys(fogMod || {});
                    _fogKeys = Object.keys(FogChess || {});
                    _ebModKeys = Object.keys(ebMod || {});
                    try {
                        const EB = ebMod.ExactBelief;
                        const ebProto = EB && EB.prototype;
                        const flipRankSq = (sq) => {
                            if (!sq || sq.length < 2) return sq;
                            const r = parseInt(sq[1], 10);
                            return (r >= 1 && r <= 8) ? (sq[0] + String(9 - r)) : sq;
                        };
                        const makeTest = () => {
                            const t = new EB("white");
                            t.exact = true;
                            t._input({ kind: "start" });
                            return t;
                        };
                        if (EB && ebProto && typeof ebProto.commitOurMove === "function") {
                            const tRaw = makeTest();
                            const parLen = (tRaw._par && tRaw._par.length) ? tRaw._par.length : 128;
                            const par0 = new Int8Array(parLen);
                            if (tRaw.P && tRaw.P.n > 0) tRaw.P.read(0, par0);
                            let seenM = null;
                            const origApply = ebProto._applyOurMove;
                            tRaw._applyOurMove = function(m) {
                                seenM = Object.assign({}, m);
                                return origApply.call(this, m);
                            };
                            let rawErr = "";
                            try {
                                tRaw.commitOurMove({ type: "move", from: "d2", to: "d4", isDoublePush: true });
                            } catch (e) {
                                rawErr = e && e.message ? e.message : String(e);
                            }
                            const rawSize = tRaw.P ? tRaw.P.n : 0;
                            if (rawSize > 0) {
                                console.log("[Obscuro selfTest] " + JSON.stringify({
                                    ok: true,
                                    parLen,
                                    rawSize,
                                    rawExact: tRaw.exact,
                                    mySign: tRaw.mySign,
                                    seenM,
                                    moverAtSeenF: seenM ? par0[seenM.f] : null,
                                    chessDial: agentMod.CHESS_DIAL || null,
                                    analysisDefaults: agentMod.ANALYSIS_DEFAULTS?.strategy || null
                                }));
                            } else {
                                // Check if sqToIdx uses inverted rank indexing (a8=0 vs a1=0) and auto-fix ONLY if verified.
                                let autoFixed = false;
                                const tFlip = makeTest();
                                let flipM = null;
                                tFlip._applyOurMove = function(m) {
                                    flipM = Object.assign({}, m);
                                    return origApply.call(this, m);
                                };
                                let flipErr = "";
                                try {
                                    tFlip.commitOurMove({ type: "move", from: flipRankSq("d2"), to: flipRankSq("d4"), isDoublePush: true });
                                } catch (fe) {
                                    flipErr = fe && fe.message ? fe.message : String(fe);
                                }
                                const flipSize = tFlip.P ? tFlip.P.n : 0;
                                let flipCheckOk = false;
                                if (flipSize === 1 && flipM) {
                                    const parAfter = new Int8Array((tFlip._par && tFlip._par.length) ? tFlip._par.length : parLen);
                                    tFlip.P.read(0, parAfter);
                                    flipCheckOk = (par0[flipM.f] === 1 && parAfter[flipM.f] === 0 && parAfter[flipM.t] === 1);
                                }
                                if (flipCheckOk) {
                                    const origCommit = ebProto.commitOurMove;
                                    ebProto.commitOurMove = function(action) {
                                        if (!action || !action.from) return origCommit.call(this, action);
                                        const patched = Object.assign({}, action, {
                                            from: flipRankSq(action.from),
                                            to: flipRankSq(action.to),
                                            capturedSquare: action.capturedSquare ? flipRankSq(action.capturedSquare) : action.capturedSquare
                                        });
                                        return origCommit.call(this, patched);
                                    };
                                    autoFixed = true;
                                }
                                const modSrc = String(__modFactories[${JSON.stringify(bundle.exactBeliefUrl)}] || "");
                                const grab = (needle, span = 420) => {
                                    const idx = modSrc.indexOf(needle);
                                    return idx >= 0 ? modSrc.slice(Math.max(0, idx - 40), idx + span) : "";
                                };
                                console.warn("[Obscuro selfTest] " + JSON.stringify({
                                    autoFixed,
                                    parLen,
                                    rawErr,
                                    flipErr,
                                    rawSize,
                                    rawExact: tRaw.exact,
                                    flipSize,
                                    flipCheckOk,
                                    mySign: tRaw.mySign,
                                    seenM,
                                    moverAtSeenF: seenM ? par0[seenM.f] : null,
                                    par11_d2: par0[11],
                                    par27_d4: par0[27],
                                    par35_d5: par0[35],
                                    par51_d7: par0[51],
                                    sqToIdxSrc: grab("function sqToIdx", 260),
                                    hashIdxSrc: grab("class HashIndex", 460),
                                    applyMoveSrc: grab("function applyMoveInto", 600),
                                    trimSrc: grab("trim(", 360),
                                    normSrc: grab("normalize(", 300)
                                }));
                            }
                        }
                    } catch (stEx) {
                        console.warn("[Obscuro selfTest throw] " + (stEx && stEx.stack ? stEx.stack : stEx));
                    }
                    // Track moves already committed automatically inside ObscuroAgent.chooseAction()
                    // so fow_step never double-commits (double-committing killed ExactBelief on Turn 2).
                    try {
                        const ebProto2 = ebMod.ExactBelief && ebMod.ExactBelief.prototype;
                        if (ebProto2 && typeof ebProto2.commitOurMove === "function" && !ebProto2.commitOurMove.__fowDedup) {
                            const origCommitOurMove = ebProto2.commitOurMove;
                            const wrappedCommitOurMove = function(action) {
                                const uci = _actToUci(action);
                                if (_inChooseTurn != null) {
                                    let snap = null;
                                    try {
                                        const P = this.P;
                                        const stride = (this._par && this._par.length) ? this._par.length : 66;
                                        if (this.exact && P && P.n > 0 && P.n <= 200000 && P.buf && P.w && P.h) {
                                            snap = {
                                                StoreCtor: P.constructor,
                                                n: P.n,
                                                buf: P.buf.slice(0, P.n * stride),
                                                w: P.w.slice(0, P.n),
                                                h: P.h.slice(0, P.n),
                                                exact: this.exact,
                                                sampled: this.sampled,
                                                histCopy: Array.isArray(this._history) ? this._history.slice() : null
                                            };
                                        }
                                    } catch (_) {}
                                    this._fowAutoCommit = { turn: _inChooseTurn, uci, snap };
                                }
                                return origCommitOurMove.call(this, action);
                            };
                            wrappedCommitOurMove.__fowDedup = true;
                            ebProto2.commitOurMove = wrappedCommitOurMove;
                        }
                        // Log the exact failure cause if ExactBelief._advanceOpponent drops P from >0 to 0
                        // (does NOT alter behavior — strictly diagnostic so we never guess).
                        if (ebProto2 && typeof ebProto2._advanceOpponent === "function" && !ebProto2._advanceOpponent.__fowDiag) {
                            const origAdv = ebProto2._advanceOpponent;
                            const diagAdv = function(ctx, t0) {
                                const preP = this.P;
                                const preN = preP ? (preP.n || 0) : 0;
                                const stride = (this._par && this._par.length) ? this._par.length : 66;
                                const sampleCnt = Math.min(preN, 400);
                                let snapSample = null;
                                if (preP && sampleCnt > 0 && preP.buf) {
                                    snapSample = preP.buf.slice(0, sampleCnt * stride);
                                }
                                const ret = origAdv.call(this, ctx, t0);
                                const postN = this.P ? (this.P.n || 0) : 0;
                                if (preN > 0 && postN === 0 && snapSample && !self.__loggedAdvZero) {
                                    self.__loggedAdvZero = true;
                                    try {
                                        const sqName = (i) => String.fromCharCode(97 + (i & 7)) + String((i >> 3) + 1);
                                        const obsArr = ctx.obsArr;
                                        const vis = ctx.vis;
                                        let minBad = 99, bestBadList = [], bestIdx = -1;
                                        let badSqHist = {};
                                        let myDiffs = 0, visDiffs = 0;
                                        const visCountBy = {};
                                        for (let k = 0; k < sampleCnt; k++) {
                                            const off = k * stride;
                                            const bads = [];
                                            for (let i = 0; i < 64; i++) {
                                                const c = snapSample[off + i];
                                                const o = obsArr[i];
                                                let ok = true;
                                                if (vis[i]) ok = (c === o);
                                                else if (c !== 0 && (c > 0) === (this.mySign > 0)) ok = (c === o);
                                                else ok = (o === 0 || (o > 0) !== (this.mySign > 0));
                                                if (!ok) {
                                                    bads.push(sqName(i) + ":" + c + "->" + o + (vis[i] ? "V" : "H"));
                                                    const bk = sqName(i) + ":" + c + "->" + o;
                                                    badSqHist[bk] = (badSqHist[bk] || 0) + 1;
                                                    if (vis[i]) visDiffs++; else myDiffs++;
                                                }
                                            }
                                            if (bads.length < minBad) {
                                                minBad = bads.length;
                                                bestBadList = bads.slice(0, 10);
                                                bestIdx = k;
                                            }
                                        }
                                        const topBadSqs = Object.entries(badSqHist)
                                            .sort((a, b) => b[1] - a[1])
                                            .slice(0, 10);
                                        // Check whether the closest sampled parents even had a pseudo-legal move landing on
                                        // the single missing square (distinguishes sampling loss vs visibility mismatch).
                                        let movesToBad = 0;
                                        let extraVisSample = null;
                                        let missVisSample = null;
                                        if (minBad === 1 && bestIdx >= 0 && typeof ebMod.genFogMoves === "function") {
                                            const par = snapSample.subarray(bestIdx * stride, (bestIdx + 1) * stride);
                                            const targetStr = bestBadList[0].split(":")[0];
                                            const targetIdx = (targetStr.charCodeAt(1) - 49) * 8 + (targetStr.charCodeAt(0) - 97);
                                            const oppSign = -this.mySign;
                                            const mvs = ebMod.genFogMoves(par, oppSign) || [];
                                            for (const m of mvs) {
                                                if (m.t === targetIdx) {
                                                    movesToBad++;
                                                    if (!extraVisSample) {
                                                        // Compute visibility difference for this candidate move on a scratch board.
                                                        const ch = par.slice();
                                                        const mv = ch[m.f];
                                                        ch[m.t] = m.promo ? m.promo * oppSign : mv;
                                                        ch[m.f] = 0;
                                                        if (m.ep >= 0) ch[m.ep] = 0;
                                                        const ex = [], ms = [];
                                                        const myVis = new Uint8Array(64);
                                                        const mark = (sq) => { if (sq >= 0 && sq < 64) myVis[sq] = 1; };
                                                        const pDr = this.mySign > 0 ? 1 : -1;
                                                        const pStart = this.mySign > 0 ? 1 : 6;
                                                        const ND = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
                                                        const KD = [[0,1],[0,-1],[1,0],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]];
                                                        const RD = [[0,1],[0,-1],[1,0],[-1,0]];
                                                        const BD = [[1,1],[1,-1],[-1,1],[-1,-1]];
                                                        for (let i = 0; i < 64; i++) {
                                                            const pc = ch[i];
                                                            if (!pc || (pc > 0) !== (this.mySign > 0)) continue;
                                                            mark(i);
                                                            const f = i & 7, r = i >> 3, tp = Math.abs(pc);
                                                            if (tp === 1) {
                                                                const r1 = r + pDr;
                                                                if (r1 >= 0 && r1 < 8) {
                                                                    if (f > 0) mark(r1 * 8 + f - 1);
                                                                    if (f < 7) mark(r1 * 8 + f + 1);
                                                                    const one = r1 * 8 + f;
                                                                    if (!ch[one]) {
                                                                        mark(one);
                                                                        if (r === pStart) {
                                                                            const two = (r + 2 * pDr) * 8 + f;
                                                                            if (!ch[two]) mark(two);
                                                                        }
                                                                    }
                                                                }
                                                            } else if (tp === 2 || tp === 6) {
                                                                for (const [df, dr] of (tp === 2 ? ND : KD)) {
                                                                    const nf = f + df, nr = r + dr;
                                                                    if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) mark(nr * 8 + nf);
                                                                }
                                                            } else {
                                                                const dirs = tp === 4 ? RD : (tp === 3 ? BD : RD.concat(BD));
                                                                for (const [df, dr] of dirs) {
                                                                    let nf = f + df, nr = r + dr;
                                                                    while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
                                                                        const sq = nr * 8 + nf;
                                                                        mark(sq);
                                                                        if (ch[sq]) break;
                                                                        nf += df; nr += dr;
                                                                    }
                                                                }
                                                            }
                                                        }
                                                        for (let i = 0; i < 64; i++) {
                                                            if (vis[i] && !myVis[i]) ex.push(sqName(i));
                                                            if (!vis[i] && myVis[i]) ms.push(sqName(i));
                                                        }
                                                        extraVisSample = ex;
                                                        missVisSample = ms;
                                                    }
                                                }
                                            }
                                        }
                                        console.warn("[Obscuro advZero] " + JSON.stringify({
                                            turn: this._lastTurnKey,
                                            aiColor: this.aiColor,
                                            preN,
                                            sampled: this.sampled,
                                            approx: this.approx,
                                            sweeps: this._sweeps,
                                            rebuilds: this.rebuilds,
                                            minBad,
                                            bestIdx,
                                            bestBadList,
                                            movesToBad,
                                            extraVisSample,
                                            missVisSample,
                                            visDiffs,
                                            myDiffs,
                                            topBadSqs,
                                            sampleChecked: sampleCnt,
                                            obsVis: Array.from(vis).reduce((a, b) => a + b, 0)
                                        }));
                                    } catch (dx) {
                                        console.warn("[Obscuro advZero err] " + String(dx));
                                    }
                                }
                                return ret;
                            };
                            diagAdv.__fowDiag = true;
                            ebProto2._advanceOpponent = diagAdv;
                        }
                        // Cap _rebuild() so a lost sampled P never blocks the worker for 20+ seconds
                        // and triggers [Obscuro watchdog] double-sends (observed on live M15: 18.9s-22s).
                        if (ebProto2 && typeof ebProto2._rebuild === "function" && !ebProto2._rebuild.__fowBounded) {
                            const origRebuild = ebProto2._rebuild;
                            const boundedRebuild = function() {
                                if (!Array.isArray(this._history) || !this._history.length) return false;
                                const tStart = Date.now();
                                this.rebuilds++;
                                this.sampled = false;
                                for (let i = 0; i < this._history.length; i++) {
                                    if (Date.now() - tStart > 6000) return false;
                                    this._apply(this._history[i], Date.now());
                                    if (!this.P || this.P.n === 0) return false;
                                }
                                return Boolean(this.P && this.P.n > 0);
                            };
                            boundedRebuild.__fowBounded = true;
                            boundedRebuild.__orig = origRebuild;
                            ebProto2._rebuild = boundedRebuild;
                        }
                    } catch (_) {}
                    _agent = new ChessObscuroAgent();
                    self.postMessage({ type: "ready" });
                } catch (err) {
                    self.postMessage({ type: "error", message: _fmtFowErr(err) });
                }
                return;
            }
            if (d.type === "fow_reset") {
                _playersByGame.clear();
                _lastActionByGame.clear();
                _lastObsByGame.clear();
                _castlingByGame.clear();
                _preTurnSnapByGame.clear();
                _lastEbOverheadByGame.clear();
                self.__loggedAdvZero = false;
                self.__loggedEmptyBelief = false;
                self.__loggedTurn1 = false;
                self.__loggedFirstCommit = false;
                return;
            }
            if (d.type === "fow_step") {
                try {
                    if (!FogChess || !_agent) throw new Error("Obscuro FoW not initialized");
                    const gameId = String(d.gameId || "default");
                    const players = _getPlayers(gameId);
                    const rawGs = (d.observation && d.observation.gameSpecific) || {};
                    const obsBase = Object.assign({}, d.observation, { players });
                    const crBefore = _castlingByGame.has(gameId) ? _cloneCr(_castlingByGame.get(gameId)) : null;
                    let castlingRights = _updateCastling(gameId, obsBase);
                    let obs = Object.assign({}, obsBase, {
                        gameSpecific: Object.assign({}, rawGs, { castlingRights })
                    });
                    const me = obs.activePlayers[0];
                    if (d.sfDepth != null && !(obs.gameSpecific && obs.gameSpecific.aiTimeMs > 0)) {
                        _agent.opts.sfDepth = Math.max(1, Math.min(8, Number(d.sfDepth) || 4));
                    } else {
                        delete _agent.opts.sfDepth;
                    }
                    // Commit our actual prior move (auto or manual) so ExactBelief stays synced every turn.
                    const prevAction = _lastActionByGame.get(gameId);
                    const prevObs = _lastObsByGame.get(gameId);
                    let settledRetry = false;
                    let committed = "";
                    let commitErr = "";
                    let commitHasFn = typeof FogChess.onActionCommitted === "function";
                    let ebBeforeCommit = null;
                    let ebAfterCommit = null;
                    if (prevObs) {
                        try {
                            const ebPre = getExactBelief(prevObs, me);
                            ebBeforeCommit = ebPre ? { size: ebPre.size, exact: ebPre.exact, firstTurnDone: ebPre.firstTurnDone, lastKey: ebPre._lastTurnKey } : null;
                        } catch (_) {}
                        const prevLegal = FogChess.getLegalActions(prevObs, me) || [];
                        let matchAct = null;
                        if (d.committedUci) {
                            matchAct = prevLegal.find((a) => _actToUci(a) === d.committedUci) || null;
                        }
                        if (!matchAct && obs.turnNumber > prevObs.turnNumber) {
                            matchAct = _inferOwnMove(prevObs, obs, me, prevLegal);
                        }
                        if (!matchAct && prevAction && d.autoCommitPrev) {
                            matchAct = prevAction;
                        }
                        let autoCommit = null;
                        try {
                            const ebChk = getExactBelief(prevObs, me);
                            if (ebChk && ebChk._fowAutoCommit && ebChk._fowAutoCommit.turn === prevObs.turnNumber) {
                                autoCommit = ebChk._fowAutoCommit;
                                ebChk._fowAutoCommit = null;
                            }
                        } catch (_) {}
                        const isSameTurnReentry = Boolean(prevObs.turnNumber === obs.turnNumber);
                        if (isSameTurnReentry) {
                            // Never roll back or re-run chooseAction on a duplicate/flicker frame for the same turnNumber
                            // (e.g. Game 1 M16 replacing winning e4f2, or Game 2 M2 replacing played e4d5 with d2d4 and killing M3).
                            // Real manual overrides are detected cleanly on the next turn (obs.turnNumber > prevObs.turnNumber).
                            if (autoCommit) {
                                try {
                                    const ebKeep = getExactBelief(prevObs, me);
                                    if (ebKeep) ebKeep._fowAutoCommit = autoCommit;
                                } catch (_) {}
                            }
                            // If our own pieces have NOT moved yet AND enemy/fog state changed (e.g. live M14
                            // pcs:13->12 where Chess.com emitted the turn before finishing White's move off g5),
                            // roll ExactBelief back to the pre-turn snapshot and re-evaluate cleanly instead of
                            // locking in the stale frame and killing P on the next turn.
                            const unplayedSameTurn = Boolean(autoCommit && autoCommit.uci && _ownSig(prevObs, me) === _ownSig(obs, me));
                            const contentChanged = unplayedSameTurn && (_obsContentKey(prevObs) !== _obsContentKey(obs));
                            const preTurn = _preTurnSnapByGame.get(gameId);
                            if (unplayedSameTurn && contentChanged && preTurn && preTurn.turn === obs.turnNumber && preTurn.retries < 2 && preTurn.ebSnap) {
                                let restoredOk = false;
                                try {
                                    const ebRoll = getExactBelief(obs, me);
                                    restoredOk = _restoreEb(ebRoll, preTurn.ebSnap);
                                } catch (_) {}
                                if (restoredOk) {
                                    preTurn.retries++;
                                    if (preTurn.crBefore) _castlingByGame.set(gameId, _cloneCr(preTurn.crBefore));
                                    else _castlingByGame.delete(gameId);
                                    castlingRights = _updateCastling(gameId, obsBase);
                                    obs = Object.assign({}, obsBase, {
                                        gameSpecific: Object.assign({}, rawGs, { castlingRights })
                                    });
                                    settledRetry = true;
                                    committed = "(retry-settle)";
                                    try {
                                        console.warn("[Obscuro retry-settle] " + JSON.stringify({
                                            turn: obs.turnNumber,
                                            retry: preTurn.retries,
                                            prevVis: Array.isArray(prevObs.visibleSquares) ? prevObs.visibleSquares.length : 0,
                                            prevPcs: Object.keys(prevObs.board || {}).length,
                                            vis: Array.isArray(obs.visibleSquares) ? obs.visibleSquares.length : 0,
                                            pcs: Object.keys(obs.board || {}).length
                                        }));
                                    } catch (_) {}
                                }
                            }
                            if (!settledRetry) {
                                try {
                                    console.warn("[Obscuro ignore] " + JSON.stringify({
                                        reason: unplayedSameTurn ? "same_turn_replay" : "same_turn_reentry",
                                        turn: obs.turnNumber,
                                        prevTurn: prevObs.turnNumber,
                                        autoCommitUci: autoCommit ? autoCommit.uci : "",
                                        vis: Array.isArray(obs.visibleSquares) ? obs.visibleSquares.length : 0,
                                        pcs: Object.keys(obs.board || {}).length
                                    }));
                                } catch (_) {}
                                self.postMessage({
                                    type: "fow_result",
                                    reqId: d.reqId,
                                    result: unplayedSameTurn
                                        ? { bestMove: autoCommit.uci, beliefSize: 0, beliefExact: false, ignoreStale: true, replayAuto: true }
                                        : { bestMove: null, beliefSize: 0, beliefExact: false, ignoreStale: true }
                                });
                                return;
                            }
                        }
                        if (settledRetry) {
                            // Already rolled back to end of prevTurn; skip commit logic for the discarded stale frame.
                        } else
                        if (autoCommit && (!matchAct || _actToUci(matchAct) === autoCommit.uci)) {
                            // Already committed inside chooseAction() — do NOT double-commit!
                            committed = autoCommit.uci + "(auto)";
                            ebAfterCommit = ebBeforeCommit;
                        } else {
                            if (autoCommit && autoCommit.snap && matchAct) {
                                // User manually played a different move than Obscuro's suggestion: restore pre-commit belief before committing actual move.
                                try {
                                    const ebFix = getExactBelief(prevObs, me);
                                    const sn = autoCommit.snap;
                                    const restored = new sn.StoreCtor(Math.max(1, sn.n));
                                    restored.buf.set(sn.buf);
                                    restored.w.set(sn.w);
                                    restored.h.set(sn.h);
                                    restored.n = sn.n;
                                    ebFix.P = restored;
                                    ebFix.exact = sn.exact;
                                    ebFix.sampled = sn.sampled;
                                    if (Array.isArray(sn.histCopy)) ebFix._history = sn.histCopy.slice();
                                } catch (_) {}
                            }
                            if (matchAct) {
                                committed = _actToUci(matchAct);
                                if (!self.__loggedFirstCommit) {
                                    self.__loggedFirstCommit = true;
                                    try { console.log("[Obscuro commit] " + JSON.stringify({ me, prevTurn: prevObs.turnNumber, nextTurn: obs.turnNumber, matchAct, ebBeforeCommit })); } catch (_) {}
                                }
                                if (commitHasFn) {
                                    try {
                                        FogChess.onActionCommitted(prevObs, me, matchAct);
                                    } catch (cmEx) {
                                        commitErr = cmEx && cmEx.stack ? String(cmEx.stack).slice(0, 260) : (cmEx && cmEx.message ? cmEx.message : String(cmEx));
                                        try { console.error("[Obscuro onActionCommitted throw] " + commitErr); } catch (_) {}
                                    }
                                }
                                try {
                                    const ebPost = getExactBelief(prevObs, me);
                                    ebAfterCommit = ebPost ? { size: ebPost.size, exact: ebPost.exact, firstTurnDone: ebPost.firstTurnDone, lastKey: ebPost._lastTurnKey } : null;
                                } catch (_) {}
                            }
                        }
                    }
                    // Never poison ExactBelief.beginTurn() with an unfogged board on turn 1.
                    if (obs.turnNumber === 1 && Array.isArray(obs.visibleSquares) && obs.visibleSquares.length >= 60 && Object.keys(obs.board || {}).length >= 30) {
                        self.postMessage({ type: "fow_result", reqId: d.reqId, result: { bestMove: null, beliefSize: 0, beliefExact: false, waitingForFog: true } });
                        return;
                    }
                    const legal = FogChess.getLegalActions(obs, me);
                    if (!legal || !legal.length) {
                        self.postMessage({ type: "fow_result", reqId: d.reqId, result: { bestMove: null, beliefSize: 0, beliefExact: false, committed } });
                        return;
                    }
                    let ebPreTurn = null;
                    try { ebPreTurn = getExactBelief(obs, me); } catch (_) {}
                    if (!settledRetry) {
                        try {
                            const ebSnap = _snapshotEb(ebPreTurn);
                            if (ebSnap) {
                                _preTurnSnapByGame.set(gameId, { turn: obs.turnNumber, ebSnap, crBefore, retries: 0 });
                            } else {
                                _preTurnSnapByGame.delete(gameId);
                            }
                        } catch (_) {
                            _preTurnSnapByGame.delete(gameId);
                        }
                    }
                    // Smart Adaptive timeBudgetMs when UI Time Budget is 0 (Auto): fast on known/forced turns,
                    // deeper on wide uncertain middlegames, and subtract prior-turn ExactBelief CPU overhead
                    // so M15-M30 (|P|=500k-983k, ~4.4s belief time) never double-stack to 8.7s/move.
                    let usedBudgetMs = obs.gameSpecific?.obscuro?.timeBudgetMs ?? 0;
                    if (obs.gameSpecific && obs.gameSpecific.obscuro && usedBudgetMs === 0) {
                        const preSize = ebPreTurn ? (ebPreTurn.size || 0) : 0;
                        const preExact = Boolean(ebPreTurn && ebPreTurn.exact);
                        let autoMs = 4200;
                        if (legal.length <= 2) autoMs = 500;
                        else if (obs.turnNumber === 1) autoMs = me === "white" ? 1800 : 2400;
                        else if (preExact && preSize >= 1 && preSize <= 2) autoMs = 1800;
                        else if (preExact && preSize <= 25) autoMs = 2400;
                        else if (preExact && preSize <= 200) autoMs = 3200;
                        const prevOver = _lastEbOverheadByGame.get(gameId) || 0;
                        if (autoMs > 1500 && prevOver > 400) {
                            autoMs = Math.max(1500, autoMs - Math.min(2700, prevOver));
                        }
                        usedBudgetMs = autoMs;
                        obs.gameSpecific.obscuro.timeBudgetMs = autoMs;
                    }
                    if (_resetLeafEvalStats) try { _resetLeafEvalStats(); } catch (_) {}
                    if (_resetBridgeStats) try { _resetBridgeStats(); } catch (_) {}
                    const _tChoose0 = Date.now();
                    _inChooseTurn = obs.turnNumber;
                    let chosen = null;
                    try {
                        chosen = await _agent.chooseAction(obs, legal);
                    } finally {
                        _inChooseTurn = null;
                    }
                    const _chooseMs = Date.now() - _tChoose0;
                    if (usedBudgetMs > 0) {
                        _lastEbOverheadByGame.set(gameId, Math.max(0, _chooseMs - usedBudgetMs));
                    }
                    const leafStats = _getLeafEvalStats ? (() => { try { return _getLeafEvalStats(); } catch (_) { return null; } })() : null;
                    const bridgeStats = _getBridgeStats ? (() => { try { return _getBridgeStats(); } catch (_) { return null; } })() : null;
                    _lastObsByGame.set(gameId, obs);
                    _lastActionByGame.set(gameId, chosen || null);
                    const bestMove = _actToUci(chosen);
                    let beliefSize = 0, beliefExact = false, beliefApprox = false, beliefSampled = false, beliefErr = "";
                    try {
                        const eb = getExactBelief(obs, me);
                        beliefSize = eb ? (eb.size || 0) : 0;
                        beliefExact = Boolean(eb && eb.exact);
                        beliefApprox = Boolean(eb && eb.approx);
                        beliefSampled = Boolean(eb && eb.sampled);
                        if (!self.__loggedTurn1 && obs.turnNumber === 1) {
                            self.__loggedTurn1 = true;
                            try {
                                console.log("[Obscuro turn1] " + JSON.stringify({
                                    me,
                                    visCount: Array.isArray(obs.visibleSquares) ? obs.visibleSquares.length : 0,
                                    pieces: Object.keys(obs.board || {}).length,
                                    beliefSize,
                                    beliefExact,
                                    beliefApprox,
                                    beliefSampled
                                }));
                            } catch (_) {}
                        }
                        if (beliefSize === 0 && !self.__loggedEmptyBelief) {
                            self.__loggedEmptyBelief = true;
                            try {
                                const visArr = Array.isArray(obs.visibleSquares) ? obs.visibleSquares.slice().sort() : [];
                                const fcVis = (typeof FogChess.getVisibleSquares === "function")
                                    ? FogChess.getVisibleSquares(obs, me)
                                    : ((typeof FogChess.visibleSquares === "function") ? FogChess.visibleSquares(obs, me) : null);
                                const fcVisArr = Array.isArray(fcVis) ? fcVis.slice().sort() : (fcVis instanceof Set ? Array.from(fcVis).sort() : null);
                                const hist = eb && Array.isArray(eb._history) ? eb._history : null;
                                const lastHist = hist && hist.length ? hist[hist.length - 1] : null;
                                console.warn("[Obscuro belief=0] " + JSON.stringify({
                                    turnNumber: obs.turnNumber,
                                    prevTurnNumber: prevObs ? prevObs.turnNumber : null,
                                    me,
                                    committed,
                                    commitHasFn,
                                    commitErr,
                                    ebBeforeCommit,
                                    ebAfterCommit,
                                    legalCount: legal.length,
                                    visCount: visArr.length,
                                    nonHomeVis: visArr.filter((sq) => me === "white" ? Number(sq[1]) >= 5 : Number(sq[1]) <= 4),
                                    missingHomeVis: (function() {
                                        const set = new Set(visArr);
                                        const miss = [];
                                        const ranks = me === "white" ? [1,2,3,4] : [5,6,7,8];
                                        for (const r of ranks) for (const f of ["a","b","c","d","e","f","g","h"]) {
                                            const s = f + r;
                                            if (!set.has(s)) miss.push(s);
                                        }
                                        return miss;
                                    })(),
                                    fcVisCount: fcVisArr ? fcVisArr.length : null,
                                    extraInDom: fcVisArr ? visArr.filter((s) => !fcVisArr.includes(s)) : null,
                                    missingInDom: fcVisArr ? fcVisArr.filter((s) => !visArr.includes(s)) : null,
                                    pieces: Object.keys(obs.board || {}).length,
                                    boardSqs: Object.keys(obs.board || {}).sort().map((s) => s + ":" + obs.board[s].ownerId[0] + (obs.board[s].type === "knight" ? "n" : obs.board[s].type[0])),
                                    ebState: eb ? {
                                        size: eb.size,
                                        exact: eb.exact,
                                        approx: eb.approx,
                                        sampled: eb.sampled,
                                        firstTurnDone: eb.firstTurnDone,
                                        lastTurnKey: eb._lastTurnKey,
                                        rebuilds: eb.rebuilds,
                                        lastReacqKey: eb._lastReacqKey,
                                        histLen: hist ? hist.length : null,
                                        lastHist: lastHist
                                    } : null,
                                    fogModKeys: _fogModKeys,
                                    fogKeys: _fogKeys,
                                    ebModKeys: _ebModKeys,
                                    castling: obs.gameSpecific && obs.gameSpecific.castlingRights
                                }));
                            } catch (_) {}
                        }
                    } catch (ebEx) {
                        beliefErr = ebEx && ebEx.message ? ebEx.message : String(ebEx);
                        if (!self.__loggedEmptyBelief) {
                            self.__loggedEmptyBelief = true;
                            try { console.warn("[Obscuro belief throw] " + beliefErr); } catch (_) {}
                        }
                    }
                    const analysis = _agent.lastAnalysis || null;
                    const cands = (analysis && Array.isArray(analysis.candidates))
                        ? analysis.candidates.slice(0, 5).map((c) => ({
                            uci: _actToUci(c.move || c),
                            probability: typeof c.prob === "number" ? c.prob : 0,
                            score: typeof c.cp === "number" ? c.cp : (typeof c.score === "number" ? c.score : (typeof c.value === "number" ? Number(c.value.toFixed(3)) : null))
                        })).filter((c) => c.uci)
                        : [];
                    let ebDbg = null;
                    try {
                        const ebNow = getExactBelief(obs, me);
                        ebDbg = ebNow ? {
                            size: ebNow.size,
                            exact: ebNow.exact,
                            approx: ebNow.approx,
                            sampled: ebNow.sampled,
                            firstTurnDone: ebNow.firstTurnDone,
                            lastKey: ebNow._lastTurnKey,
                            rebuilds: ebNow.rebuilds,
                            lastReacqKey: ebNow._lastReacqKey
                        } : null;
                    } catch (_) {}
                    const debug = {
                        turn: obs.turnNumber,
                        prevTurn: prevObs ? prevObs.turnNumber : null,
                        me,
                        cfg: {
                            diff: obs.gameSpecific?.difficulty ?? null,
                            timeMs: obs.gameSpecific?.aiTimeMs ?? null,
                            sfDepth: _agent.opts?.sfDepth ?? null,
                            worlds: obs.gameSpecific?.obscuro?.worlds ?? null,
                            maxRounds: obs.gameSpecific?.obscuro?.maxRounds ?? null,
                            overrides: analysis?.overrides || null
                        },
                        commit: { uci: committed, err: commitErr, pre: ebBeforeCommit, post: ebAfterCommit },
                        obs: {
                            vis: Array.isArray(obs.visibleSquares) ? obs.visibleSquares.length : 0,
                            pcs: Object.keys(obs.board || {}).length,
                            legal: legal.length,
                            cr: obs.gameSpecific?.castlingRights || null,
                            ep: obs.gameSpecific?.enPassantTarget || null
                        },
                        belief: ebDbg,
                        beliefErr,
                        analysisMode: analysis?.mode || null,
                        timeBudgetMs: analysis?.timeBudgetMs ?? null,
                        carried: analysis?.carried ?? null,
                        pmax: analysis?.pmax ?? null,
                        safe: analysis?.safe ?? null,
                        margin: analysis?.margin ?? null,
                        chosenRank: analysis?.chosenRank ?? null,
                        totalCands: analysis?.totalCandidates ?? null,
                        depth: analysis?.depth ?? null,
                        leaf: leafStats,
                        bridge: bridgeStats
                    };
                    self.postMessage({
                        type: "fow_result",
                        reqId: d.reqId,
                        result: {
                            bestMove,
                            committed,
                            beliefSize,
                            beliefExact,
                            beliefApprox,
                            beliefSampled,
                            candidates: cands,
                            value: analysis && typeof analysis.value === "number" ? analysis.value : null,
                            leafStats,
                            debug
                        }
                    });
                } catch (err) {
                    self.postMessage({ type: "error", reqId: d.reqId, message: _fmtFowErr(err) });
                }
            }
        };
        `);

            const workerBlobUrl = URL.createObjectURL(new Blob(parts, { type: "application/javascript" }));
            blobUrls.push(workerBlobUrl);
            state._engineBlobUrls = blobUrls;
            const w = new Worker(workerBlobUrl);
            const sfBridge = createFowSfBridge(db);
            w._obscuroModel = model;
            w._obscuroDb = db;
            w._fowSfBridge = sfBridge;
            const origTerm = w.terminate.bind(w);
            w.terminate = () => {
                try { sfBridge.terminate(); } catch (_) {}
                return origTerm();
            };
            return w;
        }

        Object.assign(exports, {
            OBSCURO_RUNTIME_KEY,
            buildObscuroRuntimeBundle,
            createFowSfBridge,
            actionToUci,
            toObscuroObservation,
            spawnObscuroWorker
        });
    });

    // --- module: engines/grader.js ---
    __BC.define("engines/grader.js", function (module, exports, require) {
        const { getEngineById } = require("engines/registry.js");
        const { state, settings } = require("core/state.js");
        const { isCgSite, getNormalizedPath, isSafariOrWebKit, isIosDevice, isMobileDevice, isPuzzlePage, isHumanModeActive, isSilentOn, getActiveGame, detectActiveVariant, isFairyVariantContext } = require("core/config.js");
        const { isAttackedBy, fenToBoard64 } = require("chess/board-fen.js");
        const { ChessMini } = require("chess/chess-mini.js");
        const { _cgCache } = require("chess/chessground-adapter.js");
        const { isOverlayHidden } = require("features/cosmetics-streamer.js");
        const { readRawClocks } = require("analysis/clocks.js");
        const { GameHistory } = require("features/game-history.js");
        const { OpeningBook } = require("chess/openings-book.js");
        const { getTargetGradeDepth, GRADE_META, isCustomGradeOn, isBlunderGuardActive, isGradeGuarded, isMaiaLocalActive, GradeVisual, PromoVisual } = require("visuals/grade-promo-visuals.js");
        const { resetGradeTally, recordGradeInTally, PV, MultiBest } = require("visuals/pv-multibest.js");
        const { Visuals } = require("visuals/visual-manager.js");
        const { getEffectiveLocalModelId } = require("engines/engine-core.js");
        const { EvalBar, getEvalStatusData } = require("visuals/eval-bar.js");
        const { isWasmCspError } = require("engines/engine-core.js");
        const { openCache, readCache, writeCache, deleteCache, recordCacheMeta, isValidBinaryPayload, xhrText, xhrBinary, getBundledSfJs } = require("engines/cache-download.js");
        const analyzeMoveFeatures = (...args) => require("analysis/human-gradient.js").analyzeMoveFeatures(...args);
        const explainMove = (...args) => require("analysis/move-explainer.js").explainMove(...args);
        const computeAutoSkillElo = (...args) => require("analysis/human-gradient.js").computeAutoSkillElo(...args);
        const smoothAutoSkillElo = (...args) => require("analysis/human-gradient.js").smoothAutoSkillElo(...args);
        const isUserTurn = (...args) => require("analysis/dispatch.js").isUserTurn(...args);
        const updateUI = (...args) => require("ui/update-ui.js").updateUI(...args);

        function evalToWinPct(evalWhite, mate, side) {
            let wWin = 50;
            if (mate !== null && mate !== undefined && mate !== 0) {
                wWin = parseInt(mate, 10) > 0 ? 99.9 : 0.1;
            } else if (evalWhite !== null && evalWhite !== undefined && !Number.isNaN(parseFloat(evalWhite))) {
                const cpW = parseFloat(evalWhite) * 100;
                wWin = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cpW)) - 1);
            }
            return side === "b" ? (100 - wWin) : wWin;
        }

        function computeGap12WinPct(mpv, side) {
            const p1 = mpv?.[1], p2 = mpv?.[2];
            if (!p1 || !p2) return 0;
            const w1 = evalToWinPct(p1.type === "mate" ? null : p1.whiteVal / 100, p1.type === "mate" ? p1.whiteVal : null, side);
            const w2 = evalToWinPct(p2.type === "mate" ? null : p2.whiteVal / 100, p2.type === "mate" ? p2.whiteVal : null, side);
            return Math.max(0, w1 - w2);
        }

        function clearGraderInitTimer() {
            if (state._graderInitTimer) {
                clearTimeout(state._graderInitTimer);
                state._graderInitTimer = null;
            }
        }

        function revokeGraderBlobUrls() {
            if (Array.isArray(state.graderBlobUrls)) {
                state.graderBlobUrls.forEach(u => { try { URL.revokeObjectURL(u); } catch (_) {} });
            }
            state.graderBlobUrls = [];
        }

        function destroyGraderEngine() {
            clearGraderInitTimer();
            state._graderGen = (state._graderGen || 0) + 1;
            if (state.graderEngine) {
                try { state.graderEngine.terminate(); } catch (_) {}
                state.graderEngine = null;
            }
            revokeGraderBlobUrls();
            state.graderReady = false;
            state.graderLoading = false;
            state.graderDownloadTxt = "";
            state.graderSearching = false;
            state.graderStopSent = false;
            state.graderAborted = false;
            state.graderActiveFen = null;
            state.graderQueue = [];
            state.graderCandQueue = [];
            state.graderActiveIsCand = false;
            state.graderMultiPV = {};
            state.graderMode = "grade";
            if (state._maiaFocusJob) {
                const mj = state._maiaFocusJob;
                state._maiaFocusJob = null;
                if (mj.resolve) try { mj.resolve(null); } catch (_) {}
            }
            GradeVisual.clear();
            state.lastGrade = null;
            state.pendingGrades = [];
        }


        function isLichessLobby() {
            return location.hostname.includes("lichess.org") && getNormalizedPath() === "/" && !isCgSite() && !isPuzzlePage();
        }

        function isGraderInScramble() {
            if (state._replayGradingActive || !settings.scrambleMode || isPuzzlePage()) return false;
            if (state.searchTrace?.isScramble) return true;
            try {
                const clk = readRawClocks(getActiveGame());
                if (!clk) return false;
                const myMs = state.playingAs === 2 ? clk.bMs : clk.wMs;
                const threshMs = Math.min(60, Math.max(1, parseInt(settings.scrambleThresholdSec, 10) || 13)) * 1000;
                return Number.isFinite(myMs) && myMs <= threshMs;
            } catch (_) {
                return false;
            }
        }

        function getTargetGraderModelId() {
            return state._wasmBlockedByCsp
                ? "sf19_asm"
                : ((settings.gradeEngine === "sf19_full" && (settings.moveGrading || state._replayGradingActive)) ? "sf19_full" : "sf19_lite");
        }

        function isMaiaFocusVerifyNeeded() {
            return Boolean(isMaiaLocalActive() && ["hyper_brilliant", "brilliant", "tal", "gambit", "traps"].includes(settings.maiaFocus));
        }

        function precacheGraderAssets() {
            // Avoid background WASM downloads on iOS WebKit where extra memory causes Jetsam tab-reload loops.
            if (isIosDevice() || isFairyVariantContext()) return;
            if (state._graderPrecaching || state.graderLoading || state.graderReady) return;
            if (state.engineLoadingInProgress || (settings.engineMode === "local" && state.engineStatus === "loading" && !state._lobbyStandby)) return;
            const needed = settings.moveGrading || settings.autoSkill || (settings.showMultiBest && isMaiaLocalActive()) || isMaiaFocusVerifyNeeded() || state._replayGradingActive;
            if (!needed) return;
            const graderModelId = getTargetGraderModelId();
            const sfGrader = getEngineById(graderModelId);
            state._graderPrecaching = true;
            openCache((_, db) => {
                if (!db) { state._graderPrecaching = false; return; }
                const jsCacheKey = sfGrader.format === "asmjs" ? sfGrader.cacheKey : (sfGrader.cacheKey + "_js");
                const ensureWasm = () => {
                    if (sfGrader.format === "asmjs") { state._graderPrecaching = false; return; }
                    readCache(db, sfGrader.cacheKey + "_wasm", (__, cachedWasm) => {
                        const cwBytes = cachedWasm ? (cachedWasm instanceof Uint8Array ? cachedWasm : new Uint8Array(cachedWasm)) : null;
                        if (cwBytes && isValidBinaryPayload(cwBytes, sfGrader.wasmUrl)) {
                            recordCacheMeta(db, sfGrader.cacheKey + "_wasm", cwBytes);
                            state._graderPrecaching = false;
                            return;
                        }
                        if (cachedWasm) deleteCache(db, sfGrader.cacheKey + "_wasm");
                        xhrBinary(
                            sfGrader.wasmUrl,
                            (bytes) => { writeCache(db, sfGrader.cacheKey + "_wasm", bytes); state._graderPrecaching = false; },
                            () => { state._graderPrecaching = false; },
                            null,
                            [sfGrader.cacheKey + ".wasm"],
                            { db, cacheKey: sfGrader.cacheKey + "_wasm_dl", approxBytes: sfGrader.approxBytes || 0 }
                        );
                    });
                };
                if (graderModelId === "sf19_lite" && getBundledSfJs()) { ensureWasm(); return; }
                readCache(db, jsCacheKey, (__, cachedJs) => {
                    if (cachedJs) { ensureWasm(); return; }
                    xhrText(sfGrader.jsUrl, (js) => { writeCache(db, jsCacheKey, js); ensureWasm(); }, () => { state._graderPrecaching = false; }, null, [sfGrader.cacheKey + ".js"], { approxBytes: sfGrader.approxBytes || 0 });
                });
            });
        }

        function initGraderEngine() {
            if (isLichessLobby() || (isPuzzlePage() && !state._replayGradingActive) || (isFairyVariantContext() && !state._replayGradingActive)) return;
            if (!state._replayGradingActive && settings.engineMode === "local" && (state.engineLoadingInProgress || (state.engineStatus === "loading" && !state._lobbyStandby))) return;
            // Skip automatic background WASM grader on iOS to prevent WebKit Jetsam OOM reload loops (especially on Lichess).
            if (isIosDevice() && !state._replayGradingActive) return;
            if (isMobileDevice() && !state._replayGradingActive && settings.engineMode === "local") {
                const lid = settings.localModelId || "sf19_lite";
                if (lid === "maia3_79m" || lid === "maia3_23m" || lid === "sf19_full" || lid === "sf18_05") return;
            }
            const needed = settings.moveGrading || settings.autoSkill || (settings.showMultiBest && isMaiaLocalActive()) || isMaiaFocusVerifyNeeded() || state._replayGradingActive;
            if (!needed || state.graderEngine || state.graderLoading) return;
            const gGen = (state._graderGen = (state._graderGen || 0) + 1);
            const isStaleGrader = () => gGen !== state._graderGen;
            state.graderLoading = true;
            state.graderReady = false;
            state._lastGraderActivityAt = performance.now();
            const armGraderTimeout = () => {
                clearGraderInitTimer();
                state._graderInitTimer = setTimeout(() => {
                    state._graderInitTimer = null;
                    if (isStaleGrader() || !state.graderLoading) return;
                    const idleMs = performance.now() - (state._lastGraderActivityAt || 0);
                    if (idleMs < 35000) {
                        armGraderTimeout();
                        return;
                    }
                    if (state.graderEngine) {
                        try { state.graderEngine.terminate(); } catch (_) {}
                        state.graderEngine = null;
                    }
                    revokeGraderBlobUrls();
                    state.graderLoading = false;
                    state.graderDownloadTxt = "";
                    state.graderReady = false;
                    state.graderSearching = false;
                    updateUI();
                }, 35000);
            };
            armGraderTimeout();
            const graderModelId = getTargetGraderModelId();
            state._activeGraderModelId = graderModelId;
            const sfGrader = getEngineById(graderModelId);
            state.graderDownloadTxt = graderModelId === "sf19_full" ? "Loading SF19 Full..." : (graderModelId === "sf19_asm" ? "Loading SF19 asm.js..." : "");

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
        self.postMessage("worker_err:" + _fmtWorkerErr(err));
        });
        self.addEventListener("unhandledrejection", function(ev) {
        self.postMessage("worker_err:" + _fmtWorkerErr(ev));
        });
        `;

            const failGraderLoad = () => {
                if (isStaleGrader()) return;
                clearGraderInitTimer();
                state.graderLoading = false;
                state.graderDownloadTxt = "";
                state.graderReady = false;
                state.graderSearching = false;
                updateUI();
            };

            const launch = (jsCode, wasmBytes) => {
                if (isStaleGrader()) return;
                try {
                    revokeGraderBlobUrls();
                    if (sfGrader.format === "asmjs") {
                        const workerBlobUrl = URL.createObjectURL(new Blob([errHook + "\n" + jsCode], { type: "application/javascript" }));
                        state.graderBlobUrls = [workerBlobUrl];
                        const w = new Worker(workerBlobUrl);
                        w.onmessage = handleGraderMessage;
                        w.onerror = () => {
                            clearGraderInitTimer();
                            try { w.terminate(); } catch (_) {}
                            revokeGraderBlobUrls();
                            state.graderLoading = false;
                            state.graderDownloadTxt = "";
                            state.graderReady = false;
                            state.graderSearching = false;
                            if (state.graderEngine === w) state.graderEngine = null;
                        };
                        state.graderEngine = w;
                        w.postMessage("uci");
                        return;
                    }
                    const wasmBlobUrl = URL.createObjectURL(new Blob([wasmBytes], { type: "application/wasm" }));
                    const patchCode = `
        var _wasmBlobUrl = "${wasmBlobUrl}";
        var _origFetch = typeof self.fetch === "function" ? self.fetch : null;
        function _xhrBlobResp(blobUrl) {
            return new Promise(function(resolve, reject) {
                try {
                    var x = new XMLHttpRequest();
                    x.open("GET", blobUrl, true);
                    x.responseType = "arraybuffer";
                    x.onload = function() {
                        if ((x.status === 200 || x.status === 0) && x.response) {
                            resolve(new Response(x.response, { status: 200, headers: { "Content-Type": "application/wasm" } }));
                        } else {
                            reject(new Error("Blob WASM HTTP " + x.status));
                        }
                    };
                    x.onerror = function() { reject(new Error("Blob WASM XHR failed")); };
                    x.send();
                } catch (err) { reject(err); }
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
        var isWasmBlobTarget = (basePath.slice(-5) === ".wasm" || (uStr && uStr.indexOf("://") === -1 && uStr.indexOf("blob:") !== 0 && uStr.indexOf("data:") !== 0));
        if (isWasmBlobTarget) return _fetchWasmWithFallback(_wasmBlobUrl, opts);
        if (uStr.indexOf("blob:") === 0) return _fetchWasmWithFallback(uStr, opts);
        if (_origFetch) return _origFetch.apply(self, arguments);
        return Promise.reject(new Error("fetch unavailable"));
        };
        ${errHook}`;
                    const workerBlobUrl = URL.createObjectURL(new Blob([patchCode + "\n" + jsCode], { type: "application/javascript" }));
                    state.graderBlobUrls = [wasmBlobUrl, workerBlobUrl];
                    const workerSrc = isSafariOrWebKit() ? workerBlobUrl : (workerBlobUrl + "#" + encodeURIComponent(wasmBlobUrl));
                    const w = new Worker(workerSrc);
                    w.onmessage = handleGraderMessage;
                    w.onerror = (err) => {
                        clearGraderInitTimer();
                        const msgTxt = err?.message || "";
                        const hitCsp = isWasmCspError(msgTxt);
                        if (hitCsp) state._wasmBlockedByCsp = true;
                        try { w.terminate(); } catch (_) {}
                        revokeGraderBlobUrls();
                        state.graderLoading = false;
                        state.graderDownloadTxt = "";
                        state.graderReady = false;
                        state.graderSearching = false;
                        if (state.graderEngine === w) state.graderEngine = null;
                        if (hitCsp && graderModelId !== "sf19_asm") initGraderEngine();
                    };
                    state.graderEngine = w;
                    w.postMessage("uci");
                } catch (_) {
                    clearGraderInitTimer();
                    state.graderLoading = false;
                    state.graderDownloadTxt = "";
                    state.graderReady = false;
                }
            };

            openCache((_, db) => {
                if (isStaleGrader()) return;
                const getJs = (cb) => {
                    if (isStaleGrader()) return;
                    if (graderModelId === "sf19_lite") {
                        const bundled = getBundledSfJs();
                        if (bundled) { cb(bundled); return; }
                    }
                    const jsCacheKey = sfGrader.format === "asmjs" ? sfGrader.cacheKey : (sfGrader.cacheKey + "_js");
                    if (db) {
                        readCache(db, jsCacheKey, (__, cachedJs) => {
                            if (isStaleGrader()) return;
                            if (cachedJs) { cb(cachedJs); return; }
                            xhrText(sfGrader.jsUrl, (js) => { state._lastGraderActivityAt = performance.now(); if (!isStaleGrader()) { writeCache(db, jsCacheKey, js); cb(js); } }, failGraderLoad, null, [sfGrader.cacheKey + ".js"], { approxBytes: sfGrader.approxBytes || 0 });
                        });
                    } else {
                        xhrText(sfGrader.jsUrl, (js) => { state._lastGraderActivityAt = performance.now(); if (!isStaleGrader()) cb(js); }, failGraderLoad, null, [sfGrader.cacheKey + ".js"], { approxBytes: sfGrader.approxBytes || 0 });
                    }
                };
                const getWasm = (jsCode) => {
                    if (isStaleGrader()) return;
                    if (sfGrader.format === "asmjs") {
                        launch(jsCode, null);
                        return;
                    }
                    if (db) {
                        readCache(db, sfGrader.cacheKey + "_wasm", (__, cachedWasm) => {
                            if (isStaleGrader()) return;
                            const cwBytes = cachedWasm ? (cachedWasm instanceof Uint8Array ? cachedWasm : new Uint8Array(cachedWasm)) : null;
                            if (cwBytes && isValidBinaryPayload(cwBytes, sfGrader.wasmUrl)) {
                                recordCacheMeta(db, sfGrader.cacheKey + "_wasm", cwBytes);
                                launch(jsCode, cwBytes);
                                return;
                            }
                            if (cachedWasm) deleteCache(db, sfGrader.cacheKey + "_wasm");
                            xhrBinary(
                                sfGrader.wasmUrl,
                                (bytes) => { if (isStaleGrader()) return; state._lastGraderActivityAt = performance.now(); state.graderDownloadTxt = ""; writeCache(db, sfGrader.cacheKey + "_wasm", bytes); launch(jsCode, bytes); },
                                failGraderLoad,
                                (pct) => { state._lastGraderActivityAt = performance.now(); if (!isStaleGrader()) { state.graderDownloadTxt = `${graderModelId === "sf19_full" ? "SF19 Full" : "SF19"} ${pct}%`; updateUI(); } },
                                [sfGrader.cacheKey + ".wasm"],
                                { db, cacheKey: sfGrader.cacheKey + "_wasm_dl", approxBytes: sfGrader.approxBytes || 0 }
                            );
                        });
                    } else {
                        xhrBinary(
                            sfGrader.wasmUrl,
                            (bytes) => { if (isStaleGrader()) return; state._lastGraderActivityAt = performance.now(); state.graderDownloadTxt = ""; launch(jsCode, bytes); },
                            failGraderLoad,
                            (pct) => { state._lastGraderActivityAt = performance.now(); if (!isStaleGrader()) { state.graderDownloadTxt = `${graderModelId === "sf19_full" ? "SF19 Full" : "SF19"} ${pct}%`; updateUI(); } },
                            [sfGrader.cacheKey + ".wasm"],
                            { approxBytes: sfGrader.approxBytes || 0 }
                        );
                    }
                };
                getJs((js) => {
                    if (!js) { failGraderLoad(); return; }
                    getWasm(js);
                });
            });
        }

        function handleGraderMessage(e) {
            if (e?.currentTarget && state.graderEngine && state.graderEngine !== e.currentTarget) return;
            const msg = typeof e.data === "string" ? e.data : null;
            if (!msg || !state.graderEngine) return;
            if (msg.startsWith("worker_err:")) {
                clearGraderInitTimer();
                const errTxt = msg.substring(11);
                const hitCsp = isWasmCspError(errTxt);
                if (hitCsp) state._wasmBlockedByCsp = true;
                try { state.graderEngine.terminate(); } catch (_) {}
                revokeGraderBlobUrls();
                state.graderEngine = null;
                state.graderLoading = false;
                state.graderDownloadTxt = "";
                state.graderReady = false;
                state.graderSearching = false;
                if (hitCsp && state._activeGraderModelId !== "sf19_asm") initGraderEngine();
                return;
            }

            if (msg === "uciok") {
                const hashVal = (isMobileDevice() || isSafariOrWebKit()) ? 16 : (state._activeGraderModelId === "sf19_full" ? 128 : 64);
                [
                    `setoption name Hash value ${hashVal}`,
                    "setoption name Move Overhead value 10",
                    "setoption name Skill Level value 20",
                    "setoption name UCI_LimitStrength value false",
                    "setoption name UCI_ShowWDL value false",
                    "setoption name MultiPV value 2",
                    "isready"
                ].forEach(c => state.graderEngine?.postMessage(c));
                return;
            }
            if (msg === "readyok") {
                clearGraderInitTimer();
                state.graderLoading = false;
                state.graderDownloadTxt = "";
                state.graderReady = true;
                revokeGraderBlobUrls();
                const wantMaiaCand = Boolean(settings.showMultiBest && isMaiaLocalActive());
                if ((settings.moveGrading || settings.autoSkill || wantMaiaCand) && state.lastSeenFEN && !state.gradeSnapshots[state.lastSeenFEN] && !state.graderQueue.includes(state.lastSeenFEN)) {
                    state.graderQueue.push(state.lastSeenFEN);
                }
                if (settings.showMultiBest && MultiBest.cands.length && MultiBest.fen === state.lastSeenFEN) {
                    MultiBest.queueCandidates(MultiBest.cands, MultiBest.fen);
                }
                pumpGraderQueue();
                return;
            }
            if (state._replayGraderJob && state.graderSearching) {
                const rJob = state._replayGraderJob;
                if (msg.startsWith("info") && msg.includes("depth") && msg.includes("score") && !msg.includes("upperbound") && !msg.includes("lowerbound")) {
                    const dM = msg.match(/depth (\d+)/);
                    const mpvM = msg.match(/ multipv (\d+)/);
                    const scM = msg.match(/score (cp|mate) (-?\d+)/);
                    const pvM = msg.match(/ pv (.*)/);
                    if (dM && scM) {
                        const dNum = parseInt(dM[1], 10);
                        const pvIdx = mpvM ? parseInt(mpvM[1], 10) : 1;
                        const type = scM[1];
                        const rawVal = parseInt(scM[2], 10);
                        const side = (rJob.fen.split(" ")[1] || "w");
                        const whiteVal = side === "b" ? -rawVal : rawVal;
                        const pv = pvM ? pvM[1].trim() : "";
                        rJob.mpv[pvIdx] = { depth: dNum, type, rawVal, whiteVal, move: pv ? pv.split(" ")[0] : null, pv: pv ? pv.split(" ") : [] };
                    }
                } else if (msg.startsWith("bestmove")) {
                    const bm = msg.split(" ")[1];
                    state.graderSearching = false;
                    state._replayGraderJob = null;
                    if (rJob.resolve) rJob.resolve({ mpv: rJob.mpv, bm: (bm && bm !== "(none)") ? bm : null });
                    pumpGraderQueue();
                }
                return;
            }
            if (state._maiaFocusJob && state.graderSearching) {
                const mJob = state._maiaFocusJob;
                if (msg.startsWith("info") && msg.includes("depth") && msg.includes("score") && !msg.includes("upperbound") && !msg.includes("lowerbound")) {
                    const mpvM = msg.match(/ multipv (\d+)/);
                    const pvIdx = mpvM ? parseInt(mpvM[1], 10) : 1;
                    if (pvIdx === 1) {
                        const scM = msg.match(/score (cp|mate) (-?\d+)/);
                        if (scM) {
                            const type = scM[1];
                            const rawVal = parseInt(scM[2], 10);
                            mJob.type = type;
                            mJob.rawVal = rawVal;
                            mJob.cpMover = type === "mate" ? (rawVal > 0 ? 30000 - rawVal * 100 : -30000 - rawVal * 100) : rawVal;
                        }
                    }
                } else if (msg.startsWith("bestmove")) {
                    const bm = msg.split(" ")[1];
                    state.graderSearching = false;
                    state._maiaFocusJob = null;
                    let res = { type: mJob.type || "cp", rawVal: mJob.rawVal ?? 0, cpMover: mJob.cpMover ?? 0 };
                    // If the candidate move delivered immediate checkmate/stalemate, SF returns bestmove (none) with no score lines.
                    if (bm === "(none)" && !mJob.type && mJob.fenAfter) {
                        const oppSide = (mJob.fenAfter.split(" ")[1] || "w");
                        const b64M = fenToBoard64(mJob.fenAfter);
                        const kIdx = b64M ? b64M.indexOf(oppSide === "w" ? "K" : "k") : -1;
                        const inChk = kIdx >= 0 && isAttackedBy(b64M, kIdx, oppSide !== "w");
                        if (inChk) res = { type: "mate", rawVal: 0, cpMover: -30000 };
                    }
                    if (mJob.resolve) mJob.resolve(res);
                    pumpGraderQueue();
                }
                return;
            }
            if (state._precomputeGraderJob && state.graderSearching) {
                const gJob = state._precomputeGraderJob;
                if (msg.startsWith("info") && msg.includes("depth") && msg.includes("score") && !msg.includes("upperbound") && !msg.includes("lowerbound")) {
                    const mpvM = msg.match(/ multipv (\d+)/);
                    const pvIdx = mpvM ? parseInt(mpvM[1], 10) : 1;
                    const scM = msg.match(/score (cp|mate) (-?\d+)/);
                    const pvM = msg.match(/ pv (.*)/);
                    if (scM) {
                        const cp = scM[1] === "mate" ? (parseInt(scM[2], 10) > 0 ? 30000 : -30000) : parseInt(scM[2], 10);
                        if (pvIdx === 1) gJob.cp1 = cp;
                        else if (pvIdx === 2) gJob.cp2 = cp;
                    }
                    if (pvIdx === 1 && pvM) gJob.pv = pvM[1].trim().split(" ").filter(Boolean);
                } else if (msg.startsWith("bestmove")) {
                    const bm = msg.split(" ")[1];
                    state.graderSearching = false;
                    state._precomputeGraderJob = null;
                    if (gJob.resolve) gJob.resolve({ move: (bm && bm !== "(none)") ? bm : null, cp1: gJob.cp1 ?? null, cp2: gJob.cp2 ?? null, pv: gJob.pv || (bm && bm !== "(none)" ? [bm] : []) });
                    pumpGraderQueue();
                }
                return;
            }
            if (msg.startsWith("info") && msg.includes("depth") && msg.includes("score") && state.graderSearching && state.graderActiveFen) {
                const depthMatch = msg.match(/depth (\d+)/);
                const scoreMatch = msg.match(/score (cp|mate) (-?\d+)/);
                const pvMatch = msg.match(/ pv (.*)/);
                const mpvMatch = msg.match(/ multipv (\d+)/);
                if (!depthMatch || !scoreMatch) return;
                const dNum = parseInt(depthMatch[1], 10);
                const type = scoreMatch[1];
                const rawVal = parseInt(scoreMatch[2], 10);
                const pvIdx = mpvMatch ? parseInt(mpvMatch[1], 10) : 1;
                const pv = pvMatch ? pvMatch[1].trim() : "";
                const isBound = msg.includes("upperbound") || msg.includes("lowerbound");
                const side = (state.graderActiveFen.split(" ")[1] || "w");
                const whiteVal = (side === "b") ? -rawVal : rawVal;

                if (!isBound) {
                    state.graderMultiPV[pvIdx] = {
                        depth: dNum,
                        type,
                        rawVal,
                        whiteVal,
                        pv,
                        move: pv ? pv.split(" ")[0] : null
                    };
                    state.graderLiveDepth = Math.max(state.graderLiveDepth || 0, dNum);

                    if (pvIdx === 1 && settings.moveGrading && !state.graderActiveIsCand && state.graderActiveFen === state.lastSeenFEN && dNum >= 5) {
                        const nowGMs = performance.now();
                        if (!state._lastGraderInfoUiAt || (nowGMs - state._lastGraderInfoUiAt) >= 120) {
                            state._lastGraderInfoUiAt = nowGMs;
                            const gEv = type === "mate" ? null : (whiteVal / 100);
                            const gM = type === "mate" ? whiteVal : null;
                            EvalBar.update(gEv, gM);
                            state.hudEvalTxt = gM !== null ? `${gM < 0 ? "-" : ""}M${Math.abs(gM)}` : `${whiteVal > 0 ? "+" : ""}${(whiteVal / 100).toFixed(2)}`;
                            state.hudStatus = getEvalStatusData(gM !== null ? gM : (whiteVal / 100), gM !== null);
                        }
                    }
                }

                const targetNow = settings.moveGrading ? getTargetGradeDepth() : 10;
                const isNeededActive = state.graderActiveFen === state.lastSeenFEN || state.pendingGrades.some(pg => pg.prevFen === state.graderActiveFen || pg.currFen === state.graderActiveFen);
                const nearDone = (state.graderLiveDepth || 0) >= Math.max(8, targetNow - 2) && isNeededActive && !state.graderActiveIsCand;
                const primaryBusy = state.isThinking || (state.isLocalSearching && isUserTurn(getActiveGame()));
                const scrPause = isGraderInScramble();
                const shouldYield = scrPause || (!nearDone && ((settings.gradeOrder === "afterEval" && primaryBusy) ||
                    (settings.gradeOrder !== "priority" && settings.engineMode === "local" && primaryBusy)));
                if (!state.graderStopSent && state.graderMode === "grade" && shouldYield) {
                    const yieldedFen = state.graderActiveFen;
                    const wasCand = state.graderActiveIsCand;
                    state.graderAborted = true;
                    state.graderStopSent = true;
                    state.graderEngine.postMessage("stop");
                    if (yieldedFen && !state.gradeSnapshots[yieldedFen]) {
                        if (wasCand) {
                            if (MultiBest.fen === state.lastSeenFEN && !state.graderCandQueue.some(j => j.fen === yieldedFen)) {
                                state.graderCandQueue.unshift({ parentFen: state.lastSeenFEN, fen: yieldedFen });
                            }
                        } else if (!state.graderQueue.includes(yieldedFen)) {
                            state.graderQueue.unshift(yieldedFen);
                        }
                    }
                }
                return;
            }
            if (msg.startsWith("bestmove")) {
                const fen = state.graderActiveFen;
                const mpv = state.graderMultiPV || {};
                const p1 = mpv[1];
                const bm = msg.split(" ")[1];
                const wasAborted = state.graderAborted;
                const targetD = settings.moveGrading ? getTargetGradeDepth() : 10;
                state.graderSearching = false;
                state.graderStopSent = false;
                state.graderAborted = false;
                state.graderMode = "grade";
                state.graderActiveIsCand = false;
                state.graderActiveFen = null;
                state.graderMultiPV = {};
                if (fen) {
                    if (wasAborted) {
                        pumpGraderQueue();
                        return;
                    }
                    const side = (fen.split(" ")[1] || "w");
                    if (bm === "(none)") {
                        const b64 = fenToBoard64(fen);
                        const kIdx = b64 ? b64.indexOf(side === "w" ? "K" : "k") : -1;
                        const inCheck = kIdx >= 0 && isAttackedBy(b64, kIdx, side !== "w");
                        const winM = inCheck ? 0.0 : 50.0;
                        const evW = inCheck ? (side === "w" ? "-999.00" : "999.00") : "0.00";
                        const mDir = inCheck ? (side === "w" ? -999 : 999) : null;
                        recordGradeSnapshot(fen, {
                            bestMove: null,
                            winMover: winM,
                            evalWhite: evW,
                            mate: mDir,
                            isCheckmate: inCheck,
                            hasAltMove: false,
                            depth: targetD
                        });
                        if (settings.moveGrading && fen === state.lastSeenFEN) {
                            EvalBar.update(inCheck ? null : 0, mDir);
                            state.hudEvalTxt = inCheck ? (mDir < 0 ? "-M0" : "M0") : "0.0";
                            state.hudStatus = getEvalStatusData(mDir !== null ? mDir : 0, inCheck);
                        }
                    } else if (p1 && (p1.type === "mate" || p1.depth >= Math.max(1, targetD - 3))) {
                        recordGradeSnapshot(fen, {
                            bestMove: (p1.move || bm || null),
                            evalWhite: p1.type === "mate" ? null : (p1.whiteVal / 100).toFixed(2),
                            mate: p1.type === "mate" ? p1.whiteVal : null,
                            pv: p1.pv ? p1.pv.split(" ") : (bm ? [bm] : []),
                            gap12Win: computeGap12WinPct(mpv, side),
                            hasAltMove: Boolean(mpv[2]?.move),
                            depth: p1.depth
                        });
                        if (settings.moveGrading && fen === state.lastSeenFEN) {
                            const gEv = p1.type === "mate" ? null : (p1.whiteVal / 100);
                            const gM = p1.type === "mate" ? p1.whiteVal : null;
                            EvalBar.update(gEv, gM);
                            state.hudEvalTxt = gM !== null ? `${gM < 0 ? "-" : ""}M${Math.abs(gM)}` : `${p1.whiteVal > 0 ? "+" : ""}${(p1.whiteVal / 100).toFixed(2)}`;
                            state.hudStatus = getEvalStatusData(gM !== null ? gM : (p1.whiteVal / 100), gM !== null);
                        }
                        if (settings.autoSkill && (fen === state.lastSeenFEN || fen === state.lastOurPostMoveFen)) {
                            const mySide = (state.playingAs === 2) ? "b" : "w";
                            const evU = p1.type === "mate"
                                ? ((mySide === "b" ? -p1.whiteVal : p1.whiteVal) >= 0 ? 7.0 : -7.0)
                                : ((mySide === "b" ? -p1.whiteVal : p1.whiteVal) / 100);
                            state._activeAutoSkillEval = evU;
                            const engKey = isMaiaLocalActive() ? "maia" : "sf";
                            const hasSmoothed = typeof (engKey === "maia" ? state._smoothedMaiaAutoElo : state._smoothedSfAutoElo) === "number";
                            state._activeAutoSkillElo = hasSmoothed
                                ? smoothAutoSkillElo(computeAutoSkillElo(evU), engKey, { preview: true })
                                : computeAutoSkillElo(evU);
                            updateUI();
                        }
                    }
                }
                pumpGraderQueue();
            }
        }

        function pumpGraderQueue() {
            if (isPuzzlePage() && !state._replayGradingActive) return;
            if (!state._replayGradingActive && (isFairyVariantContext() || detectActiveVariant().requiresFairy)) return;
            const rg = state.replayGame;
            if (state._replayGradingActive && rg && (rg.isVariant || (rg.startFen && (rg.startFen.includes("[") || String(rg.startFen).split(" ")[4]?.includes("+"))))) return;
            const wantMaiaCand = Boolean(settings.showMultiBest && isMaiaLocalActive());
            const wantCandRefine = Boolean(settings.showMultiBest && !isSilentOn() && (settings.moveGrading || wantMaiaCand));
            if (!settings.moveGrading && !settings.autoSkill && !wantMaiaCand && !state._replayGradingActive) return;
            if (!state.graderEngine && !state.graderLoading) { initGraderEngine(); return; }
            if (!state.graderReady || state.graderSearching || state._precomputeGraderJob || state._replayGraderJob || state._maiaFocusJob) return;
            if (isGraderInScramble()) return;
            const bgWaitNow = Boolean(state._bgWaitKey && state._bgWaitKey.startsWith(`${state.lastSeenFEN || ""}|`) && !state.isThinking);
            const primaryBusy = !bgWaitNow && (state.isThinking || (state.isLocalSearching && isUserTurn(getActiveGame())));
            if (settings.gradeOrder === "afterEval" && primaryBusy) return;
            if (settings.gradeOrder !== "priority" && settings.engineMode === "local" && primaryBusy) return;

            const targetDepth = settings.moveGrading ? getTargetGradeDepth() : 10;
            while (state.graderQueue.length > 0) {
                const nextFen = state.graderQueue.shift();
                if (!nextFen || state.gradeSnapshots[nextFen]) continue;
                state.graderSearching = true;
                state.graderMode = "grade";
                state.graderActiveIsCand = false;
                state.graderStopSent = false;
                state.graderAborted = false;
                state.graderActiveFen = nextFen;
                state.graderMultiPV = {};
                state.graderLiveDepth = 0;
                state.graderEngine.postMessage(`position fen ${nextFen}`);
                state.graderEngine.postMessage(`go depth ${targetDepth}`);
                return;
            }

            if (wantCandRefine && Array.isArray(state.graderCandQueue)) {
                while (state.graderCandQueue.length > 0) {
                    const job = state.graderCandQueue.shift();
                    if (!job || !job.fen || job.parentFen !== state.lastSeenFEN || state.gradeSnapshots[job.fen]) continue;
                    state.graderSearching = true;
                    state.graderMode = "grade";
                    state.graderActiveIsCand = true;
                    state.graderStopSent = false;
                    state.graderAborted = false;
                    state.graderActiveFen = job.fen;
                    state.graderMultiPV = {};
                    state.graderLiveDepth = 0;
                    state.graderEngine.postMessage(`position fen ${job.fen}`);
                    state.graderEngine.postMessage(`go depth ${getTargetGradeDepth()}`);
                    return;
                }
            }

            if (state._replayGradingActive && typeof GameHistory !== "undefined") {
                GameHistory.pumpReplayGrade();
            }
        }

        function enqueueGraderFen(fen, toFront = false) {
            const wantMaiaCand = Boolean(settings.showMultiBest && isMaiaLocalActive());
            if ((!settings.moveGrading && !settings.autoSkill && !wantMaiaCand) || !fen || state.gradeSnapshots[fen]) return;
            if (state.graderActiveFen === fen) {
                if (toFront) state.graderActiveIsCand = false;
                return;
            }
            const idx = state.graderQueue.indexOf(fen);
            if (idx !== -1) {
                if (!toFront) return;
                state.graderQueue.splice(idx, 1);
            }
            if (toFront) state.graderQueue.unshift(fen);
            else state.graderQueue.push(fen);
            while (state.graderQueue.length > 20) state.graderQueue.pop();
            pumpGraderQueue();
        }


        const SEE_KNIGHT_DIRS = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
        const SEE_DIAG_DIRS = [[-1,-1],[-1,1],[1,-1],[1,1]];
        const SEE_ORTHO_DIRS = [[-1,0],[1,0],[0,-1],[0,1]];
        const SEE_QUEEN_DIRS = [[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]];

        function findLeastValuableAttacker(b64, sqIdx, isWhite) {
            if (!b64 || sqIdx < 0 || sqIdx > 63) return null;
            const r = Math.floor(sqIdx / 8), f = sqIdx % 8;
            const kChar = isWhite ? "K" : "k";
            const kIdx = b64.indexOf(kChar);
            const wouldExposeKing = (fromIdx) => {
                if (kIdx < 0 || fromIdx === kIdx) return false;
                const sim = b64.slice();
                sim[sqIdx] = sim[fromIdx];
                sim[fromIdx] = ".";
                return isAttackedBy(sim, kIdx, !isWhite);
            };
            const at = (rr, ff) => (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) ? b64[rr * 8 + ff] : ".";

            const pr = isWhite ? r + 1 : r - 1;
            const pCh = isWhite ? "P" : "p";
            if (pr >= 0 && pr < 8) {
                if (f > 0 && b64[pr * 8 + f - 1] === pCh && !wouldExposeKing(pr * 8 + f - 1)) return { idx: pr * 8 + f - 1, piece: "p" };
                if (f < 7 && b64[pr * 8 + f + 1] === pCh && !wouldExposeKing(pr * 8 + f + 1)) return { idx: pr * 8 + f + 1, piece: "p" };
            }
            const nCh = isWhite ? "N" : "n";
            for (const [dr, df] of SEE_KNIGHT_DIRS) {
                const rr = r + dr, ff = f + df;
                if (rr >= 0 && rr < 8 && ff >= 0 && ff < 8 && b64[rr * 8 + ff] === nCh) {
                    const idx = rr * 8 + ff;
                    if (!wouldExposeKing(idx)) return { idx, piece: "n" };
                }
            }
            const bCh = isWhite ? "B" : "b";
            for (const [dr, df] of SEE_DIAG_DIRS) {
                let rr = r + dr, ff = f + df;
                while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
                    const c = at(rr, ff);
                    if (c !== ".") {
                        if (c === bCh && !wouldExposeKing(rr * 8 + ff)) return { idx: rr * 8 + ff, piece: "b" };
                        break;
                    }
                    rr += dr; ff += df;
                }
            }
            const rCh = isWhite ? "R" : "r";
            for (const [dr, df] of SEE_ORTHO_DIRS) {
                let rr = r + dr, ff = f + df;
                while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
                    const c = at(rr, ff);
                    if (c !== ".") {
                        if (c === rCh && !wouldExposeKing(rr * 8 + ff)) return { idx: rr * 8 + ff, piece: "r" };
                        break;
                    }
                    rr += dr; ff += df;
                }
            }
            const qCh = isWhite ? "Q" : "q";
            for (const [dr, df] of SEE_QUEEN_DIRS) {
                let rr = r + dr, ff = f + df;
                while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
                    const c = at(rr, ff);
                    if (c !== ".") {
                        if (c === qCh && !wouldExposeKing(rr * 8 + ff)) return { idx: rr * 8 + ff, piece: "q" };
                        break;
                    }
                    rr += dr; ff += df;
                }
            }
            for (let dr = -1; dr <= 1; dr++) for (let df = -1; df <= 1; df++) {
                const rr = r + dr, ff = f + df;
                if ((dr || df) && rr >= 0 && rr < 8 && ff >= 0 && ff < 8 && b64[rr * 8 + ff] === kChar) {
                    return { idx: rr * 8 + ff, piece: "k" };
                }
            }
            return null;
        }

        function seeCapture(b64, sqIdx, attackerIsWhite) {
            if (!b64 || sqIdx < 0 || sqIdx > 63 || b64[sqIdx] === ".") return 0;
            const pVal = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
            const sim = b64.slice();
            const gains = [];
            let sideW = attackerIsWhite;
            let targetVal = pVal[sim[sqIdx].toLowerCase()] || 0;

            for (let ply = 0; ply < 16; ply++) {
                const atk = findLeastValuableAttacker(sim, sqIdx, sideW);
                if (!atk) break;
                gains.push(targetVal);
                if (atk.piece === "k") {
                    sim[sqIdx] = sideW ? "K" : "k";
                    sim[atk.idx] = ".";
                    if (isAttackedBy(sim, sqIdx, !sideW)) {
                        gains.pop();
                        break;
                    }
                    targetVal = 100;
                    sideW = !sideW;
                    continue;
                }
                targetVal = pVal[atk.piece] || 0;
                sim[sqIdx] = sim[atk.idx];
                sim[atk.idx] = ".";
                sideW = !sideW;
            }
            if (!gains.length) return 0;
            for (let i = gains.length - 2; i >= 0; i--) {
                gains[i] = Math.max(0, gains[i] - gains[i + 1]);
            }
            return gains[0];
        }

        function recordGradeSnapshot(fen, info) {
            if (!fen || !info) return;
            const side = (fen.split(" ")[1] || "w");
            const winMover = (typeof info.winMover === "number")
                ? info.winMover
                : evalToWinPct(info.evalWhite, info.mate, side);
            const prevSnap = state.gradeSnapshots[fen];
            state.gradeSnapshots[fen] = {
                fen,
                side,
                bestMove: info.bestMove || prevSnap?.bestMove || null,
                pv: Array.isArray(info.pv) && info.pv.length ? info.pv.slice(0, 6) : (prevSnap?.pv || []),
                winMover,
                evalWhite: info.evalWhite ?? null,
                mate: info.mate ?? null,
                gap12Win: (typeof info.gap12Win === "number" && info.gap12Win > 0) ? info.gap12Win : (prevSnap?.gap12Win || 0),
                isCheckmate: Boolean(info.isCheckmate || prevSnap?.isCheckmate),
                hasAltMove: (info.hasAltMove !== undefined) ? Boolean(info.hasAltMove) : (prevSnap?.hasAltMove ?? true),
                depth: info.depth || prevSnap?.depth || getTargetGradeDepth(),
                wasOppBlunder: prevSnap?.wasOppBlunder || false
            };
            state._gradeSnapRev = (state._gradeSnapRev || 0) + 1;
            const keys = Object.keys(state.gradeSnapshots);
            if (keys.length > 48) {
                const protectedFens = new Set([state.lastSeenFEN, fen]);
                if (MultiBest.fen) protectedFens.add(MultiBest.fen);
                if (Array.isArray(MultiBest.cands)) {
                    for (const c of MultiBest.cands) {
                        if (c?._sim?.fen) protectedFens.add(c._sim.fen);
                    }
                }
                const victim = keys.find(k => !protectedFens.has(k));
                if (victim) delete state.gradeSnapshots[victim];
            }

            if (Array.isArray(state.pendingGrades) && state.pendingGrades.length) {
                const remaining = [];
                for (const pg of state.pendingGrades) {
                    if (state.gradeSnapshots[pg.prevFen] && state.gradeSnapshots[pg.currFen]) {
                        computeAndShowGrade(pg.prevFen, pg.currFen, pg.mvInfo);
                    } else {
                        remaining.push(pg);
                    }
                }
                state.pendingGrades = remaining;
            }

            if (settings.showMultiBest && MultiBest.cands.length && MultiBest.fen === state.lastSeenFEN) {
                if (fen === MultiBest.fen || MultiBest.cands.some(c => c._sim?.fen === fen)) {
                    MultiBest._resolvedCache = null;
                    MultiBest.draw();
                }
            }
            if (isBlunderGuardActive() && state.currentBestMove && state.lastSentFEN && state.lastSentFEN === state.lastSeenFEN) {
                const pred = predictMoveGrade(state.currentBestMove, state.lastSentFEN);
                if (pred?.meta && isGradeGuarded(pred.meta.code)) {
                    const mvExec = require("automation/move-executor.js");
                    const safeAlt = mvExec.findSafeUnguardedMove(state.lastSentFEN, state.currentBestMove, state.lastCandidates);
                    if (safeAlt?.move) {
                        state._blunderGuardPausedFen = "";
                        state.currentBestMove = safeAlt.move;
                        state.hudMove = safeAlt.move;
                        state.currentPV = safeAlt.pvObj?.pv ? safeAlt.pvObj.pv.split(" ") : (Array.isArray(safeAlt.pvObj?.continuationArr) && safeAlt.pvObj.continuationArr.length ? safeAlt.pvObj.continuationArr.slice() : [safeAlt.move]);
                        if (!isSilentOn()) {
                            Visuals.add(safeAlt.move, "bestmove");
                            PV.update(state.currentPV);
                            PromoVisual.draw();
                        }
                    } else {
                        Visuals.removeByType("bestmove");
                        Visuals.removeByType("analysis");
                        PV.clear();
                        PromoVisual.draw();
                    }
                }
            }
            if (typeof GameHistory !== "undefined") GameHistory.syncSnapshot(fen, state.gradeSnapshots[fen]);
        }

        function predictMoveGrade(move, fen, opts = {}) {
            if (!move || move.length < 4 || !fen) return null;
            const eqMove = (a, b) => Boolean(a && b && a.slice(0, 4) === b.slice(0, 4) && (a.length <= 4 || b.length <= 4 || a[4] === b[4]));
            const isDrop = String(move).includes("@");
            const afterSim = !isDrop ? simulateUciFen(fen, move) : null;
            if (!isDrop && !afterSim) return null;

            const side = fen.split(" ")[1] || "w";
            const boardTurnKey = fen.split(" ").slice(0, 2).join(" ");
            const samePos = Boolean(state.lastSentFEN && state.lastSentFEN.split(" ").slice(0, 2).join(" ") === boardTurnKey);
            const pv1 = samePos ? state.localMultiPV?.[1] : null;
            const effModel = getEngineById(state._loadedModelId || getEffectiveLocalModelId());
            const isVarCtx = isFairyVariantContext(getActiveGame());
            const usingCloudNow = settings.engineMode !== "local" || Boolean(state._localCloudFallbackActive);
            const hasTraceWeak = Boolean(samePos && state.searchTrace && typeof state.searchTrace.wasWeakened === "boolean");
            const autoSkillWeak = hasTraceWeak ? state.searchTrace.wasWeakened : Boolean(settings.autoSkill && !isHumanModeActive());
            const isPrimaryWeakened = Boolean(
                (samePos && state.searchTrace?.wasWeakened) ||
                (!isVarCtx && !usingCloudNow && (
                    effModel.format === "onnx" ||
                    settings.localLimitStrength ||
                    (settings.localSkillLevel ?? 20) < 20 ||
                    autoSkillWeak ||
                    (settings.skillReduction ?? 50) > 50
                ))
            );

            const snaps = state.gradeSnapshots || {};
            const snap = snaps[fen] || Object.values(snaps).find((s) => s && s.fen && s.fen.split(" ").slice(0, 2).join(" ") === boardTurnKey) || null;
            let before = snap ? { ...snap } : null;
            const candsList = Array.isArray(opts.allCands) && opts.allCands.length ? opts.allCands : (samePos && Array.isArray(state.lastCandidates) ? state.lastCandidates : null);
            if (!before && !isPrimaryWeakened && pv1 && pv1.move) {
                const pv1Win = evalToWinPct(pv1.type === "mate" ? null : pv1.whiteVal / 100, pv1.type === "mate" ? pv1.whiteVal : null, side);
                before = {
                    fen,
                    side,
                    bestMove: pv1.move,
                    winMover: pv1Win,
                    mate: pv1.type === "mate" ? pv1.whiteVal : null,
                    gap12Win: computeGap12WinPct(state.localMultiPV, side),
                    hasAltMove: Boolean(state.localMultiPV?.[2]?.move),
                    wasOppBlunder: false
                };
            } else if (!before && !isPrimaryWeakened && candsList) {
                const nonPend = candsList.filter((c) => c && c.move && !c.evalPending);
                if (nonPend.length) {
                    let bestC = nonPend[0], bestW = -1, secondW = -1;
                    for (const item of nonPend) {
                        const w = evalToWinPct(item.evalWhite, item.mate, side);
                        if (w > bestW) { secondW = bestW; bestW = w; bestC = item; }
                        else if (w > secondW) { secondW = w; }
                    }
                    before = {
                        fen,
                        side,
                        bestMove: bestC.move,
                        winMover: bestW >= 0 ? bestW : 50,
                        mate: bestC.mate ?? null,
                        gap12Win: (nonPend.length > 1 && secondW >= 0) ? Math.max(0, bestW - secondW) : 0,
                        hasAltMove: candsList.length > 1,
                        wasOppBlunder: false
                    };
                }
            }

            if (before && !before.wasOppBlunder) {
                const { timeline, idx } = getActiveTimelineAndIdx();
                if (timeline && timeline.length > 1) {
                    const prevE = (timeline[idx]?.fen === fen) ? timeline[idx] : timeline.find((e) => e.fen === fen);
                    const prevPrevSnap = prevE?.prevFen ? snaps[prevE.prevFen] : null;
                    if (prevPrevSnap) {
                        const oppLoss = Math.max(0, prevPrevSnap.winMover - (100 - before.winMover));
                        if (oppLoss >= 10.0) before.wasOppBlunder = true;
                    }
                }
            }

            const afterFen = afterSim?.fen || "";
            const afterKey = afterFen ? afterFen.split(" ").slice(0, 2).join(" ") : "";
            let afterSnap = afterFen
                ? (snaps[afterFen] || Object.values(snaps).find((s) => s && s.fen && s.fen.split(" ").slice(0, 2).join(" ") === afterKey) || null)
                : null;

            if (!afterSnap && afterSim?.isCheckmate) {
                afterSnap = { winMover: 0.0, isCheckmate: true, mate: 0 };
            }

            if (!afterSnap && !isPrimaryWeakened && ((pv1 && pv1.move) || (opts.cand && !opts.cand.evalPending) || candsList)) {
                let chosenEntry = samePos ? (Object.values(state.localMultiPV || {}).find((p) => p && eqMove(p.move, move)) || null) : null;
                if (!chosenEntry && opts.cand && !opts.cand.evalPending) {
                    const c = opts.cand;
                    chosenEntry = {
                        type: c.mate != null ? "mate" : "cp",
                        whiteVal: c.mate != null ? c.mate : Math.round((c.evalWhite || 0) * 100),
                        rawVal: c.mate != null ? (side === "b" ? -c.mate : c.mate) : c.cpMover
                    };
                }
                if (!chosenEntry && candsList) {
                    const cand = candsList.find((c) => c && !c.evalPending && eqMove(c.move, move));
                    if (cand) {
                        chosenEntry = {
                            type: cand.mate != null ? "mate" : "cp",
                            whiteVal: cand.mate != null ? cand.mate : Math.round((cand.evalWhite || 0) * 100),
                            rawVal: cand.mate != null ? (side === "b" ? -cand.mate : cand.mate) : cand.cpMover
                        };
                    }
                }
                if (chosenEntry) {
                    const chosenWin = evalToWinPct(
                        chosenEntry.type === "mate" ? null : chosenEntry.whiteVal / 100,
                        chosenEntry.type === "mate" ? chosenEntry.whiteVal : null,
                        side
                    );
                    const mateWhite = chosenEntry.type === "mate" ? chosenEntry.whiteVal : null;
                    afterSnap = {
                        winMover: 100 - chosenWin,
                        mate: mateWhite,
                        isCheckmate: Boolean(afterSim?.isCheckmate)
                    };
                }
            }

            if (before && afterSnap && afterFen) {
                const res = classifyMoveGrade(fen, afterFen, move, before, afterSnap, false);
                if (res.pendingBook) OpeningBook.ensureLoaded();
                return { meta: res.meta, winLoss: res.winLoss, verified: true, hangLoss: 0, afterFen };
            }

            if (afterSim?.isCheckmate) {
                return {
                    meta: isCustomGradeOn("checkmate") ? GRADE_META.checkmate : GRADE_META.best,
                    winLoss: 0,
                    verified: true,
                    hangLoss: 0,
                    afterFen
                };
            }

            // Immediate Mate-in-1 and concrete SEE material-hang checks must run BEFORE unverified gap12Win
            // estimates so a rank #3/#4 Queen hang or Mate-in-1 blunder is never masked as a "mistake".
            if (!isDrop && afterFen && allowsMateIn1(afterFen)) {
                const mateMeta = (isCustomGradeOn("megaBlunder") && (before?.winMover ?? 50) >= 55)
                    ? GRADE_META.megaBlunder
                    : (isCustomGradeOn("superBlunder") ? GRADE_META.superBlunder : GRADE_META.blunder);
                return {
                    meta: mateMeta,
                    winLoss: 99,
                    verified: true,
                    hangLoss: 100,
                    allowsMate1: true,
                    afterFen
                };
            }

            if (!isDrop) {
                try {
                    const cm = new ChessMini(fen);
                    const bBefore = cm.b.slice();
                    const ff = move.charCodeAt(0) - 97, fr = 8 - parseInt(move[1], 10);
                    const tf = move.charCodeAt(2) - 97, tr = 8 - parseInt(move[3], 10);
                    const fromIdx = fr * 8 + ff, toIdx = tr * 8 + tf;
                    if (fromIdx >= 0 && fromIdx < 64 && toIdx >= 0 && toIdx < 64 && cm.moveUCI(move)) {
                        const pVals = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
                        const movedLow = bBefore[fromIdx].toLowerCase();
                        const capCh = bBefore[toIdx];
                        const isEp = movedLow === "p" && ff !== tf && capCh === ".";
                        const capVal = isEp ? 1 : (capCh !== "." ? (pVals[capCh.toLowerCase()] || 0) : 0);
                        const oppIsW = side !== "w";
                        let destHang = 0;
                        if (movedLow !== "k") {
                            const destSee = seeCapture(cm.b, toIdx, oppIsW);
                            if ((destSee - capVal) >= 3) destHang = destSee - capVal;
                        }
                        let leftHangLoss = 0;
                        let leftQueenHang = 0;
                        for (let idx = 0; idx < 64; idx++) {
                            if (idx === toIdx) continue;
                            const ch = cm.b[idx];
                            if (ch === "." || ch.toLowerCase() === "k") continue;
                            const isMine = (side === "w") ? (ch === ch.toUpperCase()) : (ch === ch.toLowerCase());
                            if (!isMine || (pVals[ch.toLowerCase()] || 0) < 3) continue;
                            const seeAfter = seeCapture(cm.b, idx, oppIsW);
                            if (seeAfter >= 3) {
                                const seeBefore = (bBefore[idx] === ch) ? seeCapture(bBefore, idx, oppIsW) : 0;
                                if (seeAfter > seeBefore && (seeAfter - Math.max(0, seeBefore) - capVal) >= 3) {
                                    const netL = seeAfter - Math.max(0, seeBefore) - capVal;
                                    leftHangLoss = Math.max(leftHangLoss, netL);
                                    if (ch.toLowerCase() === "q" && netL >= 6) leftQueenHang = Math.max(leftQueenHang, netL);
                                }
                            }
                        }
                        const hangLoss = Math.max(destHang, leftHangLoss);
                        if (hangLoss >= 3) {
                            const isBotezHang = isCustomGradeOn("botez") && ((movedLow === "q" && destHang >= 6) || leftQueenHang >= 6);
                            return {
                                meta: isBotezHang ? GRADE_META.botez : GRADE_META.blunder,
                                winLoss: hangLoss >= 5 ? 30 : 22,
                                verified: false,
                                hangLoss,
                                afterFen
                            };
                        }
                    }
                } catch (_) {}
            }

            if (before && before.bestMove && !eqMove(before.bestMove, move) && (before.gap12Win || 0) >= 10.0) {
                const gap = before.gap12Win;
                const estAfter = Math.max(0, before.winMover - gap);
                let meta = GRADE_META.mistake;
                if (before.wasOppBlunder && estAfter >= 38) {
                    meta = (isCustomGradeOn("missPlus") && before.winMover >= 86 && gap >= 18.0) ? GRADE_META.missPlus : GRADE_META.miss;
                } else if (gap >= 55.0 && isCustomGradeOn("megaBlunder")) {
                    meta = GRADE_META.megaBlunder;
                } else if (gap >= 35.0 && isCustomGradeOn("superBlunder")) {
                    meta = GRADE_META.superBlunder;
                } else if (gap > 20.0) {
                    meta = GRADE_META.blunder;
                }
                return { meta, winLoss: gap, verified: false, hangLoss: 0, afterFen };
            }

            if (afterFen) {
                const currParts = String(afterFen).split(" ");
                const currPly = ((parseInt(currParts[5], 10) || 1) - 1) * 2 + (currParts[1] === "b" ? 1 : 0);
                if (currPly <= 24 && OpeningBook.loaded && OpeningBook.isBookPosition(afterFen)) {
                    const isThPlus = isCustomGradeOn("theoryPlus") && currPly >= 12;
                    return {
                        meta: isThPlus ? GRADE_META.theoryPlus : GRADE_META.book,
                        winLoss: 0,
                        verified: false,
                        hangLoss: 0,
                        afterFen
                    };
                }
            }

            return null;
        }

        function allowsMateIn1(afterFen) {
            if (!afterFen) return false;
            try {
                const cmOpp = new ChessMini(afterFen);
                const oppMoves = cmOpp.genLegalMoves();
                if (!oppMoves.length) return false;
                const oppSide = cmOpp.turn;
                const victimK = oppSide === "w" ? "k" : "K";
                const attackerIsW = oppSide === "w";
                for (const m of oppMoves) {
                    const sim = new ChessMini(afterFen);
                    sim.commitMove(m);
                    const kIdx = sim.b.indexOf(victimK);
                    if (kIdx < 0 || !isAttackedBy(sim.b, kIdx, attackerIsW)) continue;
                    if (sim.genLegalMoves().length === 0) return true;
                }
            } catch (_) {}
            return false;
        }

        function simulateUciFen(fen, uci) {
            if (!fen || !uci || uci.length < 4) return null;
            try {
                const cm = new ChessMini(fen);
                if (!cm.moveUCI(uci)) return null;
                const nextFen = cm.fen();
                const nextLegals = cm.genLegalMoves();
                let isCheckmate = false;
                if (nextLegals.length === 0) {
                    const kChar = cm.turn === "w" ? "K" : "k";
                    const kIdx = cm.b.indexOf(kChar);
                    isCheckmate = kIdx >= 0 && isAttackedBy(cm.b, kIdx, cm.turn !== "w");
                }
                return { fen: nextFen, isCheckmate, hasLegalMoves: nextLegals.length > 0 };
            } catch (_) {
                return null;
            }
        }

        function classifyMoveGrade(prevFen, currFen, playedUci, before, after, allowPendingReturn = true) {
            const moverSide = before.side || (prevFen.split(" ")[1] || "w");
            const winBefore = before.winMover;
            const winAfter = 100 - after.winMover;
            const winLoss = Math.max(0, winBefore - winAfter);
            const isBestMove = Boolean(
                before.bestMove &&
                playedUci.slice(0, 4) === before.bestMove.slice(0, 4) &&
                (playedUci.length <= 4 || before.bestMove.length <= 4 || playedUci[4] === before.bestMove[4])
            );

            const b64Prev = fenToBoard64(prevFen);
            const b64Curr = fenToBoard64(currFen);
            const feat = analyzeMoveFeatures(playedUci, b64Prev, moverSide, null);
            const pValMap = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
            const fromIdx = (8 - parseInt(playedUci[1], 10)) * 8 + (playedUci.charCodeAt(0) - 97);
            const toIdx = (8 - parseInt(playedUci[3], 10)) * 8 + (playedUci.charCodeAt(2) - 97);
            const oppIsWhite = (moverSide !== "w");

            const capVal = feat.capVal || 0;
            const fromSeeBefore = (b64Prev && feat.piece !== "p" && feat.piece !== "k") ? seeCapture(b64Prev, fromIdx, oppIsWhite) : 0;
            const destSeeLoss = (feat.piece !== "p" && feat.piece !== "k" && !feat.isQueenTrade)
                ? Math.max(0, seeCapture(b64Curr, toIdx, oppIsWhite) - capVal)
                : 0;
            const isDesperado = (destSeeLoss > 0 && fromSeeBefore >= 2 && destSeeLoss <= fromSeeBefore && winAfter < 55 && !isBestMove);

            let leftPieceSeeLoss = 0;
            if (b64Prev && b64Curr) {
                for (let idx = 0; idx < 64; idx++) {
                    if (idx === toIdx) continue;
                    const ch = b64Curr[idx];
                    if (ch === ".") continue;
                    const isMine = (moverSide === "w") ? (ch === ch.toUpperCase()) : (ch === ch.toLowerCase());
                    if (!isMine) continue;
                    const pLow = ch.toLowerCase();
                    if ((pValMap[pLow] || 0) < 3) continue;
                    const seeAfter = seeCapture(b64Curr, idx, oppIsWhite);
                    if (seeAfter >= 2) {
                        const prevCh = b64Prev[idx];
                        const seeBefore = (prevCh === ch) ? seeCapture(b64Prev, idx, oppIsWhite) : 0;
                        if (seeAfter - seeBefore >= 2 || (seeBefore >= 2 && (isBestMove || (before.gap12Win || 0) >= 6) && seeAfter - capVal >= 2)) {
                            leftPieceSeeLoss = Math.max(leftPieceSeeLoss, seeAfter - capVal);
                        }
                    }
                }
            }

            const directSacOk = (destSeeLoss >= 1 && !isDesperado);
            const indirectSacOk = (leftPieceSeeLoss >= 2);
            const pv2Win = Math.max(0, winBefore - (before.gap12Win || 0));
            const notAlreadyCrushing = (before.gap12Win > 0) ? (pv2Win < 92) : (winBefore < 94);
            const hasAlt = before.hasAltMove !== undefined ? Boolean(before.hasAltMove) : true;
            const isTrueBrilliant = Boolean(
                !after.isCheckmate &&
                hasAlt &&
                !feat.isRecapture &&
                (directSacOk || indirectSacOk) &&
                (isBestMove || winLoss <= 2.0) &&
                notAlreadyCrushing &&
                winAfter >= 45
            );

            const isGreat = Boolean(
                hasAlt &&
                (isBestMove || winLoss <= 0.8) && !after.isCheckmate && (
                    ((before.gap12Win || 0) >= 12 && winBefore < 88 && winAfter >= 42) ||
                    (winBefore <= 60 && winAfter >= 72 && (before.gap12Win || 0) >= 8) ||
                    (winBefore <= 36 && winAfter >= 46 && (before.gap12Win || 0) >= 8)
                )
            );

            const currParts = String(currFen).split(" ");
            const currPly = ((parseInt(currParts[5], 10) || 1) - 1) * 2 + (currParts[1] === "b" ? 1 : 0);
            let pendingBook = false;
            if (currPly <= 24 && !OpeningBook.loaded) {
                if (allowPendingReturn) return { pendingBook: true };
                pendingBook = true;
            }
            const isBookMove = (
                currPly <= 24 &&
                OpeningBook.loaded &&
                !after.isCheckmate &&
                !before.wasOppBlunder &&
                winLoss <= 5.5 &&
                OpeningBook.isBookPosition(currFen)
            );
            const expKey = OpeningBook.epdKey(currFen);
            let pendingExplorer = false;
            if (!isBookMove && currPly <= 24 && !after.isCheckmate && !before.wasOppBlunder && winLoss <= 5.5 && !OpeningBook.explorerBlocked && expKey && OpeningBook.explorerCache[expKey] === undefined) {
                pendingExplorer = true;
            }

            let prevLegalCount = hasAlt ? 2 : 1;
            let currLegalCount = after.isCheckmate ? 0 : 2;
            try { prevLegalCount = new ChessMini(prevFen).genLegalMoves().length; } catch (_) {}
            if (!after.isCheckmate) {
                try { currLegalCount = new ChessMini(currFen).genLegalMoves().length; } catch (_) {}
            }

            const oppBlundered = Boolean(before.wasOppBlunder);
            const sacVal = Math.max(destSeeLoss, leftPieceSeeLoss);
            const isQuietSac = Boolean(!feat.isCapture && !feat.givesCheck && sacVal >= 3);
            const beforeMateForMover = Boolean(before.mate && (moverSide === "w" ? before.mate > 0 : before.mate < 0));
            const afterMateStillForMover = Boolean(after.mate && (moverSide === "w" ? after.mate > 0 : after.mate < 0));
            const missedForcedMate = Boolean(beforeMateForMover && !afterMateStillForMover && !after.isCheckmate);
            const hungMate1 = Boolean(after.mate && (moverSide === "w" ? after.mate === -1 : after.mate === 1) && winBefore >= 35);
            const beforeFacingMate = Boolean(before.mate && (moverSide === "w" ? before.mate < 0 : before.mate > 0));

            const isGenius = Boolean(
                isCustomGradeOn("genius") &&
                isTrueBrilliant &&
                isBestMove &&
                winAfter >= 60 && (
                    (isQuietSac && ((before.gap12Win || 0) >= 8 || afterMateStillForMover || after.isCheckmate)) ||
                    (sacVal >= 5 && ((before.gap12Win || 0) >= 8 || afterMateStillForMover || after.isCheckmate)) ||
                    (sacVal >= 3 && feat.givesCheck && ((before.gap12Win || 0) >= 10 || afterMateStillForMover || after.isCheckmate)) ||
                    ((before.gap12Win || 0) >= 16)
                )
            );
            const isTheoryPlus = Boolean(isCustomGradeOn("theoryPlus") && isBookMove && currPly >= 12);
            const isNovelty = Boolean(
                isCustomGradeOn("novelty") &&
                !isBookMove &&
                currPly >= 6 && currPly <= 22 &&
                OpeningBook.loaded && OpeningBook.isBookPosition(prevFen) &&
                !before.wasOppBlunder &&
                (isBestMove || winLoss <= 1.0)
            );
            const isOnlyMove = Boolean(
                isCustomGradeOn("onlyMove") && (
                    prevLegalCount <= 1 ||
                    !hasAlt ||
                    (isBestMove && (before.gap12Win || 0) >= 18 && winBefore <= 70 && winAfter >= 42 && (winBefore - (before.gap12Win || 0)) <= 36)
                )
            );

            let isMouseSlip = false;
            if (isCustomGradeOn("mouseSlip") && !isBestMove && before.bestMove && before.bestMove.length >= 4 && playedUci.slice(0, 2) === before.bestMove.slice(0, 2) && playedUci.slice(2, 4) !== before.bestMove.slice(2, 4)) {
                const bf = before.bestMove.charCodeAt(2) - 97, br = parseInt(before.bestMove[3], 10);
                const pf = playedUci.charCodeAt(2) - 97, pr = parseInt(playedUci[3], 10);
                const fromFile = playedUci.charCodeAt(0) - 97;
                const castleSlip = (feat.piece === "k" && Math.abs(bf - fromFile) === 2 && Math.abs(pf - bf) <= 1 && pr === br && winLoss >= 8.0);
                const adjSlip = (Math.abs(pf - bf) <= 1 && Math.abs(pr - br) <= 1 && winLoss >= 18.0);
                isMouseSlip = castleSlip || adjSlip;
            }

            let leftQueenHangingLoss = 0;
            if (isCustomGradeOn("botez") && b64Prev && b64Curr) {
                const qCh = moverSide === "w" ? "Q" : "q";
                for (let idx = 0; idx < 64; idx++) {
                    if (b64Curr[idx] !== qCh || idx === toIdx) continue;
                    const sAfter = seeCapture(b64Curr, idx, oppIsWhite) - capVal;
                    const sBefore = (b64Prev[idx] === qCh) ? seeCapture(b64Prev, idx, oppIsWhite) : 0;
                    if (sAfter >= 6 && sAfter > sBefore) leftQueenHangingLoss = Math.max(leftQueenHangingLoss, sAfter);
                }
            }
            const isBotez = Boolean(
                isCustomGradeOn("botez") &&
                winLoss >= 20.0 &&
                ((feat.piece === "q" && destSeeLoss >= 6) || leftQueenHangingLoss >= 6)
            );
            const isStalemateThrow = Boolean(
                isCustomGradeOn("stalemateThrow") &&
                !after.isCheckmate &&
                ((currLegalCount === 0 && (winBefore >= 80 || beforeMateForMover)) ||
                 ((winBefore >= 90 || beforeMateForMover) && winAfter >= 45 && winAfter <= 55 && winLoss >= 35.0))
            );

            let meta;
            if (isGenius) {
                meta = GRADE_META.genius;
            } else if (after.isCheckmate && isCustomGradeOn("checkmate")) {
                meta = GRADE_META.checkmate;
            } else if (isTheoryPlus) {
                meta = GRADE_META.theoryPlus;
            } else if (isBookMove) {
                meta = GRADE_META.book;
            } else if (isNovelty) {
                meta = GRADE_META.novelty;
            } else if (isTrueBrilliant) {
                meta = GRADE_META.brilliant;
            } else if (isOnlyMove) {
                meta = GRADE_META.onlyMove;
            } else if (isGreat) {
                meta = GRADE_META.great;
            } else if (isCustomGradeOn("resign") && !after.isCheckmate && !isBestMove && currPly >= 20 && winAfter <= 3.0 && (winBefore <= 4.5 || beforeFacingMate)) {
                meta = GRADE_META.resign;
            } else if (isBestMove || winLoss <= 0.6) {
                meta = GRADE_META.best;
            } else if (isCustomGradeOn("lucky") && !isBestMove && ((winLoss <= 2.5 && (destSeeLoss >= 1 || leftPieceSeeLoss >= 2)) || (oppBlundered && winLoss > 2.0 && winLoss <= 5.5 && winAfter >= 55))) {
                meta = GRADE_META.lucky;
            } else if (winLoss <= 2.4) {
                meta = GRADE_META.excellent;
            } else if (isCustomGradeOn("interesting") && winLoss > 2.4 && winLoss <= 5.5 && winAfter >= 35 && (feat.isSacrifice || destSeeLoss >= 1 || feat.givesCheck || (winBefore >= 35 && winBefore <= 68 && (feat.isCapture || feat.nearEnemyKing)))) {
                meta = GRADE_META.interesting;
            } else if (isCustomGradeOn("dubious") && winLoss > 3.8 && winLoss <= 6.4 && (destSeeLoss >= 1 || leftPieceSeeLoss >= 1 || feat.isSacrifice || winAfter < 48 || winLoss > 5.0)) {
                meta = GRADE_META.dubious;
            } else if (isCustomGradeOn("missPlus") && ((oppBlundered && winLoss >= 8.0 && winAfter >= 38 && (missedForcedMate || (winBefore >= 86 && winLoss >= 18.0))) || (missedForcedMate && winLoss >= 18.0))) {
                meta = GRADE_META.missPlus;
            } else if (oppBlundered && winLoss >= 8.0 && winAfter >= 38) {
                meta = GRADE_META.miss;
            } else if (isMouseSlip && winLoss < 20.0) {
                meta = GRADE_META.mouseSlip;
            } else if (winLoss <= 5.5 || winAfter >= 92) {
                meta = GRADE_META.good;
            } else if (winLoss <= 10.0 || winAfter >= 84) {
                meta = GRADE_META.inaccuracy;
            } else if (winLoss <= 20.0) {
                meta = GRADE_META.mistake;
            } else if (isStalemateThrow) {
                meta = GRADE_META.stalemateThrow;
            } else if (isBotez) {
                meta = GRADE_META.botez;
            } else if (isMouseSlip) {
                meta = GRADE_META.mouseSlip;
            } else if (isCustomGradeOn("megaBlunder") && (winLoss >= 55.0 || (winBefore >= 82 && winAfter <= 12) || (hungMate1 && winBefore >= 55))) {
                meta = GRADE_META.megaBlunder;
            } else if (isCustomGradeOn("superBlunder") && (winLoss >= 35.0 || (winBefore >= 78 && winAfter <= 25) || hungMate1)) {
                meta = GRADE_META.superBlunder;
            } else {
                meta = GRADE_META.blunder;
            }

            return { meta, winLoss, isBookMove, pendingBook, pendingExplorer, wasBlunder: winLoss >= 10.0 };
        }

        function buildMoveExplanation(prevFen, currFen, playedUci, before, after, meta, winLoss = 0, oppInfo = null) {
            if (!prevFen || !currFen || !playedUci) return null;
            return explainMove({
                mode: "last",
                prevFen,
                currFen,
                uci: playedUci,
                before,
                after,
                meta,
                winLoss,
                oppLastTo: oppInfo?.to || null,
                oppLastWasCapture: Boolean(oppInfo?.wasCapture)
            });
        }

        function computeAndShowGrade(prevFen, currFen, mvInfo) {
            if (!settings.moveGrading) return;
            const before = state.gradeSnapshots[prevFen];
            const after = state.gradeSnapshots[currFen];
            if (!before || !after || !mvInfo?.uci) return;

            const moverSide = before.side;
            const playedUci = mvInfo.uci;
            const { timeline, idx } = getActiveTimelineAndIdx();
            const myTlIdx = (timeline && timeline.length > 1)
                ? timeline.findIndex(e => e.fen === currFen && e.prevFen === prevFen)
                : -1;
            if (!before.wasOppBlunder && myTlIdx >= 2) {
                const prevE = timeline[myTlIdx - 1];
                const prevPrevSnap = prevE?.prevFen ? state.gradeSnapshots?.[prevE.prevFen] : null;
                if (prevPrevSnap) {
                    const oppLoss = Math.max(0, prevPrevSnap.winMover - (100 - before.winMover));
                    if (oppLoss >= 10.0) before.wasOppBlunder = true;
                }
            }

            const res = classifyMoveGrade(prevFen, currFen, playedUci, before, after, true);
            if (res.pendingBook) {
                OpeningBook.ensureLoaded(() => computeAndShowGrade(prevFen, currFen, mvInfo));
                return;
            }
            if (res.pendingExplorer) {
                OpeningBook.probeExplorer(currFen, (hit) => {
                    if (hit) computeAndShowGrade(prevFen, currFen, mvInfo);
                });
            }
            const meta = res.meta;
            const winLoss = res.winLoss;
            if (res.wasBlunder) after.wasOppBlunder = true;


            const myChar = (state.playingAs === 2) ? "b" : "w";
            const isUserMove = (moverSide === myChar);
            const prevMoveEntry = (myTlIdx >= 2 && timeline?.[myTlIdx - 1]) ? timeline[myTlIdx - 1] : null;
            const prevWasCap = Boolean(prevMoveEntry?.prevFen && prevMoveEntry?.mvInfo?.uci && require("analysis/move-explainer.js").wasCaptureBetween(prevMoveEntry.prevFen, prevMoveEntry.mvInfo.uci));
            const oppInfo = prevMoveEntry?.mvInfo?.to ? { to: prevMoveEntry.mvInfo.to, wasCapture: prevWasCap } : null;
            const expObj = buildMoveExplanation(prevFen, currFen, playedUci, before, after, meta, winLoss, oppInfo);
            const gradeObj = {
                who: isUserMove ? "You" : "Opp",
                moverSide,
                rawWinLoss: winLoss,
                uci: playedUci,
                sq: mvInfo.to,
                meta,
                winLoss: winLoss.toFixed(1),
                depth: Math.min(before.depth || getTargetGradeDepth(), after.depth || getTargetGradeDepth()),
                exp: expObj
            };
            if (!state.gradesByMoveKey) state.gradesByMoveKey = {};
            const moveKey = `${prevFen}|${currFen}|${playedUci}`;
            const isNewGrade = !state.gradesByMoveKey[moveKey];
            state.gradesByMoveKey[moveKey] = gradeObj;

            if (after.wasOppBlunder && myTlIdx >= 0 && myTlIdx + 1 < timeline.length) {
                const nextE = timeline[myTlIdx + 1];
                if (nextE?.prevFen && nextE?.mvInfo?.uci) {
                    const nk = `${nextE.prevFen}|${nextE.fen}|${nextE.mvInfo.uci}`;
                    const ng = state.gradesByMoveKey[nk];
                    if (!state._regradingVisited) state._regradingVisited = new Set();
                    if (ng && ng.meta?.code !== "miss" && ng.meta?.code !== "missPlus" && !state._regradingVisited.has(nk)) {
                        state._regradingVisited.add(moveKey);
                        state._regradingVisited.add(nk);
                        try {
                            computeAndShowGrade(nextE.prevFen, nextE.fen, nextE.mvInfo);
                        } finally {
                            state._regradingVisited.delete(nk);
                            state._regradingVisited.delete(moveKey);
                        }
                    }
                }
            }

            if (timeline && timeline.length > 1) {
                refreshGradesForTimeline(timeline, idx);
            } else if (isNewGrade) {
                recordGradeInTally(moverSide, meta, winLoss);
                if (currFen === state.lastSeenFEN) {
                    state.lastGrade = gradeObj;
                    if (isUserMove) state.lastUserGrade = gradeObj;
                    else state.lastOppGrade = gradeObj;
                }
            }
            if (typeof GameHistory !== "undefined") {
                GameHistory.syncGrade(prevFen, currFen, playedUci, gradeObj, before, after);
            }
            if ((!state.isBrowsingHistory || currFen === state.lastSeenFEN) && !isSilentOn() && !isOverlayHidden("grades")) {
                GradeVisual.sync();
            }
            updateUI();
        }

        function getActiveTimelineAndIdx() {
            if (isCgSite()) return { timeline: _cgCache.timeline || [], idx: _cgCache.viewedPly || 0 };
            return { timeline: state.ccTimeline || [], idx: state.ccActiveIdx || 0 };
        }

        function refreshGradesForTimeline(timeline, idx) {
            const tally = resetGradeTally();
            let lastAny = null, lastUser = null, lastOpp = null;
            let latestUserIdx = -1, latestOppIdx = -1;
            let latestUserTo = null, latestOppTo = null;
            let lastUserGradedIdx = -1, lastOppGradedIdx = -1;
            const myChar = (state.playingAs === 2) ? "b" : "w";
            for (let i = 1; i < timeline.length; i++) {
                const e = timeline[i];
                if (i <= idx && e?.prevFen) {
                    const s = (e.prevFen.split(" ")[1] || "w");
                    if (s === myChar) { latestUserIdx = i; latestUserTo = e.mvInfo?.to || null; }
                    else { latestOppIdx = i; latestOppTo = e.mvInfo?.to || null; }
                }
                if (!e?.prevFen || !e?.mvInfo?.uci) continue;
                const k = `${e.prevFen}|${e.fen}|${e.mvInfo.uci}`;
                const g = state.gradesByMoveKey?.[k];
                if (!g) continue;
                const bucket = tally[g.moverSide === "b" ? "b" : "w"];
                if (bucket && g.meta?.code) {
                    if (bucket[g.meta.code] === undefined) bucket[g.meta.code] = 0;
                    bucket[g.meta.code]++;
                    const effLoss = (g.meta.code === "book" || g.meta.code === "theoryPlus") ? 0 : Math.max(0, g.rawWinLoss || 0);
                    const acc = Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * effLoss) - 3.1669));
                    bucket.accSum += acc;
                    bucket.moves++;
                }
                if (i <= idx) {
                    const isU = (g.moverSide === myChar);
                    const cloned = { ...g, ply: i, who: isU ? "You" : "Opp" };
                    if (i === idx) lastAny = cloned;
                    if (isU) { lastUser = cloned; lastUserGradedIdx = i; }
                    else { lastOpp = cloned; lastOppGradedIdx = i; }
                }
            }
            if (latestUserIdx !== -1 && lastUserGradedIdx !== latestUserIdx) lastUser = null;
            if (latestOppIdx !== -1 && lastOppGradedIdx !== latestOppIdx) lastOpp = null;
            if (latestUserIdx > latestOppIdx && lastOpp && latestUserTo && latestUserTo === lastOpp.sq) lastOpp = null;
            if (latestOppIdx > latestUserIdx && lastUser && latestOppTo && latestOppTo === lastUser.sq) lastUser = null;
            state.gradeTally = tally;
            state.lastGrade = (idx >= 1) ? lastAny : null;
            state.lastUserGrade = (idx >= 1) ? lastUser : null;
            state.lastOppGrade = (idx >= 1) ? lastOpp : null;
        }

        function syncGradingToViewedState(currFen, moveEntry) {
            if (!settings.moveGrading) {
                GradeVisual.clear();
                return;
            }

            const needMoveGrade = Boolean(moveEntry?.prevFen && moveEntry?.mvInfo?.uci);
            const cached = needMoveGrade ? state.gradesByMoveKey?.[`${moveEntry.prevFen}|${currFen}|${moveEntry.mvInfo.uci}`] : null;
            const snap = currFen ? state.gradeSnapshots?.[currFen] : null;
            if (snap) {
                const mVal = snap.isCheckmate ? (snap.side === "w" ? -999 : 999) : snap.mate;
                const gEv = (mVal !== null && mVal !== undefined) ? null : (snap.evalWhite !== null ? parseFloat(snap.evalWhite) : 0);
                EvalBar.update(gEv, mVal);
                state.hudEvalTxt = snap.isCheckmate ? `${mVal < 0 ? "-" : ""}M0` : (mVal !== null ? `${mVal < 0 ? "-" : ""}M${Math.abs(mVal)}` : `${gEv > 0 ? "+" : ""}${gEv.toFixed(2)}`);
                state.hudStatus = getEvalStatusData(mVal !== null ? mVal : gEv, mVal !== null);
            } else {
                const isStartPos = currFen && currFen.startsWith("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR");
                if (!moveEntry && isStartPos) {
                    EvalBar.reset();
                    state.hudEvalTxt = "0.0";
                    state.hudStatus = { text: "Ready", color: "#8b949e" };
                } else if (currFen && (!needMoveGrade || cached)) {
                    enqueueGraderFen(currFen, true);
                }
            }

            const { timeline, idx } = getActiveTimelineAndIdx();
            if (timeline && timeline.length) refreshGradesForTimeline(timeline, idx);

            if (!needMoveGrade) {
                GradeVisual.clear();
                state.lastGrade = null;
                return;
            }
            if (cached) {
                state.lastGrade = { ...cached, who: (cached.moverSide === ((state.playingAs === 2) ? "b" : "w")) ? "You" : "Opp" };
                GradeVisual.sync();
            } else {
                onMoveDetectedForGrading(moveEntry.prevFen, currFen, moveEntry.mvInfo);
            }
        }

        function onMoveDetectedForGrading(prevFen, currFen, mvInfo) {
            if (!settings.moveGrading || !mvInfo?.uci) return;
            const currParts = String(currFen).split(" ");
            const currPly = ((parseInt(currParts[5], 10) || 1) - 1) * 2 + (currParts[1] === "b" ? 1 : 0);
            if (currPly <= 24) {
                OpeningBook.ensureLoaded();
                if (!OpeningBook.isBookPosition(currFen)) {
                    OpeningBook.probeExplorer(currFen);
                }
            }
            const moverSide = (prevFen.split(" ")[1] || "w");
            const myChar = (state.playingAs === 2) ? "b" : "w";
            if (moverSide === myChar) {
                state.lastUserGrade = null;
                if (mvInfo.to && state.lastOppGrade?.sq === mvInfo.to) state.lastOppGrade = null;
            } else {
                state.lastOppGrade = null;
                if (mvInfo.to && state.lastUserGrade?.sq === mvInfo.to) state.lastUserGrade = null;
            }
            state.lastGrade = null;
            GradeVisual.sync();
            const k = `${prevFen}|${currFen}|${mvInfo.uci}`;
            if (state.gradesByMoveKey?.[k]) {
                GradeVisual.sync();
                return;
            }
            if (!state.gradeSnapshots[prevFen] && state.lastSentFEN === prevFen && state.localMultiPV?.[1]?.move) {
                const mLocal = settings.engineMode === "local" ? getEngineById(settings.localModelId || "sf19_lite") : null;
                const fullStr = (!mLocal || mLocal.format !== "onnx") &&
                    !settings.autoSkill && !settings.searchMoves.trim() &&
                    (settings.engineMode !== "local" || (settings.localSkillLevel === 20 && !settings.localLimitStrength));
                const pv1 = state.localMultiPV[1];
                const pvD = parseInt(pv1.depth, 10) || 0;
                if (fullStr && (pv1.type === "mate" || pvD >= Math.max(10, getTargetGradeDepth() - 4))) {
                    const snapSide = (prevFen.split(" ")[1] || "w");
                    recordGradeSnapshot(prevFen, {
                        bestMove: pv1.move,
                        pv: pv1.pv ? pv1.pv.split(" ") : (pv1.move ? [pv1.move] : []),
                        evalWhite: pv1.type === "mate" ? null : (pv1.whiteVal / 100).toFixed(2),
                        mate: pv1.type === "mate" ? pv1.whiteVal : null,
                        gap12Win: computeGap12WinPct(state.localMultiPV, snapSide),
                        hasAltMove: state.localMultiPV[2] ? Boolean(state.localMultiPV[2].move) : true,
                        depth: pvD
                    });
                }
            }

            if (state.gradeSnapshots[prevFen] && state.gradeSnapshots[currFen]) {
                computeAndShowGrade(prevFen, currFen, mvInfo);
                return;
            }
            const { timeline, idx } = getActiveTimelineAndIdx();
            let lastYouPg = null, lastOppPg = null;
            if (timeline && timeline.length > 1) {
                for (let i = Math.min(idx, timeline.length - 1); i >= 1; i--) {
                    const e = timeline[i];
                    if (!e?.prevFen || !e?.mvInfo?.uci) continue;
                    const s = (e.prevFen.split(" ")[1] || "w");
                    if (s === myChar && !lastYouPg) lastYouPg = { prevFen: e.prevFen, currFen: e.fen };
                    else if (s !== myChar && !lastOppPg) lastOppPg = { prevFen: e.prevFen, currFen: e.fen };
                    if (lastYouPg && lastOppPg) break;
                }
            }
            if (moverSide === myChar) lastYouPg = { prevFen, currFen };
            else if (!lastOppPg || lastOppPg.currFen !== currFen) lastOppPg = { prevFen, currFen };

            const alreadyPending = state.pendingGrades.some(pg => pg.prevFen === prevFen && pg.currFen === currFen && pg.mvInfo?.uci === mvInfo.uci);
            if (!alreadyPending) {
                state.pendingGrades.push({ prevFen, currFen, mvInfo });
                if (state.pendingGrades.length > 30) state.pendingGrades.shift();
            }

            const prio1Fens = new Set();
            const prio2Fens = new Set();
            const addPrio = (set, pg) => {
                if (!pg) return;
                if (pg.prevFen && !state.gradeSnapshots[pg.prevFen]) set.add(pg.prevFen);
                if (pg.currFen && !state.gradeSnapshots[pg.currFen]) set.add(pg.currFen);
            };
            addPrio(prio1Fens, lastYouPg);
            addPrio(prio2Fens, lastOppPg);

            if (state.graderSearching && state.graderActiveFen && !state.graderAborted) {
                const activeFen = state.graderActiveFen;
                const nearDone = (state.graderLiveDepth || 0) >= Math.max(8, getTargetGradeDepth() - 3);
                const activeInPrio1 = prio1Fens.has(activeFen);
                const activeInPrio2 = prio2Fens.has(activeFen);
                if (activeFen === currFen || activeFen === prevFen) {
                    state.graderActiveIsCand = false;
                }
                const shouldAbortForHigherPrio =
                    state.graderActiveIsCand ||
                    (prio1Fens.size > 0 && !activeInPrio1 && !nearDone) ||
                    (!activeInPrio1 && !activeInPrio2 && !nearDone);
                if (shouldAbortForHigherPrio && !state.graderStopSent) {
                    const wasCand = state.graderActiveIsCand;
                    state.graderAborted = true;
                    state.graderStopSent = true;
                    try { state.graderEngine.postMessage("stop"); } catch (_) {}
                    if (!wasCand && !state.gradeSnapshots[activeFen] && !state.graderQueue.includes(activeFen)) {
                        state.graderQueue.push(activeFen);
                    }
                }
            }

            const ordered = [];
            const seenQ = new Set();
            const pushQ = (f) => {
                if (f && !state.gradeSnapshots[f] && state.graderActiveFen !== f && !seenQ.has(f)) {
                    seenQ.add(f);
                    ordered.push(f);
                }
            };
            if (lastYouPg) { pushQ(lastYouPg.prevFen); pushQ(lastYouPg.currFen); }
            if (lastOppPg) { pushQ(lastOppPg.prevFen); pushQ(lastOppPg.currFen); }
            for (let i = state.pendingGrades.length - 1; i >= 0; i--) {
                pushQ(state.pendingGrades[i].prevFen);
                pushQ(state.pendingGrades[i].currFen);
            }
            for (const oldF of state.graderQueue) pushQ(oldF);
            state.graderQueue = ordered.slice(0, 20);
            pumpGraderQueue();
        }

        Object.assign(exports, {
            evalToWinPct,
            computeGap12WinPct,
            revokeGraderBlobUrls,
            destroyGraderEngine,
            isLichessLobby,
            precacheGraderAssets,
            initGraderEngine,
            handleGraderMessage,
            pumpGraderQueue,
            enqueueGraderFen,
            findLeastValuableAttacker,
            seeCapture,
            recordGradeSnapshot,
            allowsMateIn1,
            simulateUciFen,
            classifyMoveGrade,
            predictMoveGrade,
            buildMoveExplanation,
            computeAndShowGrade,
            getActiveTimelineAndIdx,
            refreshGradesForTimeline,
            syncGradingToViewedState,
            onMoveDetectedForGrading
        });
    });

    // --- module: engines/loader.js ---
    __BC.define("engines/loader.js", function (module, exports, require) {
        const { RT } = require("core/runtime.js");
        const { getEngineById } = require("engines/registry.js");
        const { state, settings } = require("core/state.js");
        const { sfDbg, isIosDevice, isMobileDevice, isPuzzlePage, isSupportedScriptPage, getActiveDepth, getActiveGame, isFogOfWarContext, isFairyVariantContext, isBughouseContext, isWasmSupported, isWasmSimdSupported, isWasmThreadsSupported } = require("core/config.js");
        const { saveSetting, loadModelSettings } = require("core/storage.js");
        const { setEngineStatus, revokeEngineBlobUrls, buildWasmPatchedEngine, buildFairyEngine, buildStockfishWebEngine, buildStockfishWebSingleEngine, buildAsmJsEngine, finalizeEngine, getEffectiveLocalModelId, onEngineWorkerError } = require("engines/engine-core.js");
        const { openCache, readCache, writeCache, deleteCache, deletePartialChunks, recordCacheMeta, invalidateStorageCache, isValidBinaryPayload, cancelActiveLocalDownloads, registerLocalDlHandle, xhrText, xhrBinary, getBundledSfJs, updateProgressUI, inspectModelStorage } = require("engines/cache-download.js");
        const { buildMaia3RuntimeBundle, spawnMaia3Worker } = require("engines/maia3.js");
        const { spawnHivemindWorker } = require("engines/hivemind.js");
        const { OBSCURO_RUNTIME_KEY, buildObscuroRuntimeBundle, spawnObscuroWorker } = require("engines/obscuro-fow.js");
        const { destroyGraderEngine, isLichessLobby, precacheGraderAssets } = require("engines/grader.js");
        const { isMaiaLocalActive } = require("visuals/grade-promo-visuals.js");
        const analyzeLocal = (...args) => require("analysis/local-analyze.js").analyzeLocal(...args);
        const handleLocalMessage = (...args) => require("analysis/local-analyze.js").handleLocalMessage(...args);
        const getActiveModelTitle = (...args) => require("analysis/dispatch.js").getActiveModelTitle(...args);
        const formatMoveResult = (...args) => require("analysis/dispatch.js").formatMoveResult(...args);
        const formatLiveResult = (...args) => require("analysis/dispatch.js").formatLiveResult(...args);
        const updateLocalSettingsUI = (...args) => require("ui/theme.js").updateLocalSettingsUI(...args);
        const updateUI = (...args) => require("ui/update-ui.js").updateUI(...args);
        const { t } = require("i18n/index.js");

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
    });

})();
