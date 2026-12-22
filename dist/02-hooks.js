// ============================================================================
// BEST Cheat for Chess.com & Lichess v17.8.10 — 02-hooks.js
// Synchronous Document-Start WebSocket, RAF/Trust & Lichess Puzzle Hooks
// Generated from src/ by scripts/build.mjs (unminified, readable source).
// ============================================================================
(function () {
    "use strict";

    const __BC = (typeof globalThis !== "undefined" ? globalThis : window).__BEST_CHESS_MODULES__;
    if (!__BC) throw new Error("[BestChess] Module registry not initialized (load 01-core.js first).");

    // --- module: hooks/ws-capture.js ---
    __BC.define("hooks/ws-capture.js", function (module, exports, require) {
        const { RT } = require("core/runtime.js");
        const { _pageWin } = require("core/config.js");
        const _lichessSolStore = RT.lichessSolStore;

        // --- WEBSOCKET CAPTURE FOR LIVE CHESSGROUND GAMES ---
        const _wsState = {
            liveWs: null,
            liveUrl: "",
            ack: 0,
            lastMovesByPly: {},
            lastFensByPly: {},
            liveClock: null,
            lastClientMove: null,
            ended: false
        };

        const _hookedWs = new WeakSet();
        const _hookedCcWs = new WeakSet();
        const _wrappedFns = new WeakSet();
        let _wsWrapped = false;
        let _sendHooked = false;
        const _cgDocMoves = [];
        const _cgDocUps = [];
        const _cgDocTouchMoves = [];
        const _cgDocTouchEnds = [];

        function hookWsInstance(ws) {
            if (!ws || _hookedWs.has(ws)) return;
            _hookedWs.add(ws);
            const handleOne = (msg) => {
                if (!msg || typeof msg !== "object") return;
                if (msg.t === "move" && msg.d) {
                    if (typeof msg.d.ply === "number" && msg.d.uci) {
                        _wsState.lastMovesByPly[msg.d.ply] = msg.d.uci;
                        if (msg.d.fen) {
                            if (!_wsState.lastFensByPly) _wsState.lastFensByPly = {};
                            _wsState.lastFensByPly[msg.d.ply] = msg.d.fen;
                        }
                    }
                    if (ws === _wsState.liveWs && msg.d.clock &&
                        Number.isFinite(msg.d.clock.white) && Number.isFinite(msg.d.clock.black) &&
                        Number.isSafeInteger(msg.d.ply) && msg.d.ply >= 0) {
                        _wsState.liveClock = {
                            wMs: Math.max(0, Math.round(msg.d.clock.white * 1000)),
                            bMs: Math.max(0, Math.round(msg.d.clock.black * 1000)),
                            ply: msg.d.ply,
                            at: performance.now()
                        };
                    }
                    if (msg.d.status && msg.d.status.id && msg.d.status.id >= 30) {
                        _wsState.ended = true;
                    }
                } else if (msg.t === "endData") {
                    _wsState.ended = true;
                }
                const pzRoot = msg.d || msg;
                if (pzRoot && typeof pzRoot === "object" && (Array.isArray(pzRoot.puzzles) || pzRoot.puzzle || Array.isArray(pzRoot.race?.puzzles))) {
                    if (typeof RT.ingestLichessPuzzlePayload === "function") RT.ingestLichessPuzzlePayload(pzRoot);
                    else {
                        _lichessSolStore.pendingPayloads.push(pzRoot);
                        if (_lichessSolStore.pendingPayloads.length > 120) _lichessSolStore.pendingPayloads.shift();
                    }
                }
            };
            ws.addEventListener("message", (ev) => {
                if (typeof ev.data !== "string" || !ev.data.startsWith("{")) return;
                let msg;
                try { msg = JSON.parse(ev.data); } catch (_) { return; }
                if (msg.t === "b" && Array.isArray(msg.d)) {
                    for (const sub of msg.d) handleOne(sub);
                } else {
                    handleOne(msg);
                }
            });
        }

        const _NativePresenceWS = (typeof WebSocket !== "undefined") ? WebSocket : _pageWin.WebSocket;

        function installWsHooks() {
            try {
                const OrigWS = _pageWin.WebSocket;
                if (OrigWS && !_wsWrapped) {
                    _wsWrapped = true;
                    const WrappedWS = function (url, protocols) {
                        const ws = protocols !== undefined ? new OrigWS(url, protocols) : new OrigWS(url);
                        const uStr = String(url || "");
                        if (!uStr.includes("chess-api.com") && !uStr.includes("stockfish.online") && !uStr.includes("workers.dev")) {
                            const isLichess = location.hostname.includes("lichess.org");
                            if (isLichess && (uStr.includes("/play/") || uStr.includes("/game/"))) {
                                _wsState.liveWs = ws;
                                _wsState.liveUrl = uStr;
                                _wsState.ack = 0;
                                _wsState.lastMovesByPly = {};
                                _wsState.lastFensByPly = {};
                                _wsState.liveClock = null;
                                _wsState.lastClientMove = null;
                                _wsState.ended = false;
                                hookWsInstance(ws);
                            } else if (isLichess && (uStr.includes("/racer") || uStr.includes("/storm") || uStr.includes("/training") || uStr.includes("/streak"))) {
                                hookWsInstance(ws);
                            } else if (!isLichess) {
                                if (typeof RT.hookCcWsInstance === "function") RT.hookCcWsInstance(ws);
                            }
                        }
                        return ws;
                    };
                    WrappedWS.prototype = OrigWS.prototype;
                    Object.setPrototypeOf(WrappedWS, OrigWS);
                    _pageWin.WebSocket = WrappedWS;
                }
                const proto = _pageWin.WebSocket?.prototype || (typeof WebSocket !== "undefined" ? WebSocket.prototype : null);
                if (proto && !_sendHooked) {
                    _sendHooked = true;
                    const origSend = proto.send;
                    proto.send = function (data) {
                        const url = String(this.url || "");
                        if (!url.includes("chess-api.com") && !url.includes("stockfish.online") && !url.includes("workers.dev")) {
                            const isLichess = location.hostname.includes("lichess.org");
                            if (isLichess && (url.includes("/play/") || url.includes("/game/"))) {
                                if (_wsState.liveWs !== this && this.readyState === 1) {
                                    _wsState.liveWs = this;
                                    _wsState.liveUrl = url;
                                    _wsState.ack = 0;
                                    _wsState.lastMovesByPly = {};
                                    _wsState.lastFensByPly = {};
                                    _wsState.liveClock = null;
                                    _wsState.ended = false;
                                }
                                hookWsInstance(this);
                                if (typeof data === "string" && data.startsWith("{")) {
                                    try {
                                        const j = JSON.parse(data);
                                        if (j.t === "move" && j.d) {
                                            if (typeof j.d.a === "number") _wsState.ack = Math.max(_wsState.ack, j.d.a);
                                            if (typeof j.d.u === "string") _wsState.lastClientMove = { uci: j.d.u, at: performance.now(), ws: this };
                                        }
                                    } catch (_) {}
                                }
                            } else if (!isLichess) {
                                if (typeof RT.hookCcWsInstance === "function") RT.hookCcWsInstance(this);
                            }
                        }
                        return origSend.apply(this, arguments);
                    };
                }
            } catch (_) {}
        }

        Object.assign(exports, {
            _wsState,
            _hookedWs,
            _hookedCcWs,
            _wrappedFns,
            _cgDocMoves,
            _cgDocUps,
            _cgDocTouchMoves,
            _cgDocTouchEnds,
            hookWsInstance,
            _NativePresenceWS,
            installWsHooks
        });
    });

    // --- module: hooks/synthetic-trust.js ---
    __BC.define("hooks/synthetic-trust.js", function (module, exports, require) {
        const { RT } = require("core/runtime.js");
        const { _pageWin } = require("core/config.js");
        const { _cgDocMoves, _cgDocUps, _cgDocTouchMoves, _cgDocTouchEnds } = require("hooks/ws-capture.js");

        let _rafShimmed = false;
        let _trustHooked = false;

        function installSyntheticTrustHook() {
            try {
                const isLichessHost = location.hostname.includes("lichess.org");
                const origRAF = _pageWin.requestAnimationFrame?.bind(_pageWin) || null;
                const origCAF = _pageWin.cancelAnimationFrame?.bind(_pageWin) || null;
                if (origRAF && !_rafShimmed) {
                    _rafShimmed = true;
                    const bgTimers = new Map();
                    const fgRafs = new Map();
                    let seqId = 1000000;
                    const scheduleBgRaf = (id, cb) => {
                        const tid = setTimeout(() => {
                            const entry = bgTimers.get(id);
                            if (!entry) return;
                            bgTimers.delete(id);
                            try { entry.cb(performance.now()); } catch (_) {}
                        }, 16);
                        bgTimers.set(id, { cb, tid });
                    };
                    RT.flushBgRafsFn = () => {
                        if (!bgTimers.size) return;
                        const batch = Array.from(bgTimers.entries());
                        bgTimers.clear();
                        const ts = performance.now();
                        for (const [, entry] of batch) {
                            clearTimeout(entry.tid);
                            try { entry.cb(ts); } catch (_) {}
                        }
                    };
                    _pageWin.requestAnimationFrame = function (cb) {
                        if (typeof cb !== "function") return origRAF(cb);
                        if (document.hidden) {
                            const id = ++seqId;
                            scheduleBgRaf(id, cb);
                            return id;
                        }
                        let id = 0;
                        let done = false;
                        id = origRAF((ts) => {
                            done = true;
                            fgRafs.delete(id);
                            cb(ts);
                        });
                        if (!done) fgRafs.set(id, cb);
                        return id;
                    };
                    if (origCAF) {
                        _pageWin.cancelAnimationFrame = function (id) {
                            if (bgTimers.has(id)) {
                                clearTimeout(bgTimers.get(id).tid);
                                bgTimers.delete(id);
                                return;
                            }
                            fgRafs.delete(id);
                            return origCAF(id);
                        };
                    }
                    document.addEventListener("visibilitychange", () => {
                        if (document.hidden && fgRafs.size) {
                            const entries = Array.from(fgRafs.entries());
                            fgRafs.clear();
                            for (const [fid, cb] of entries) {
                                if (origCAF) try { origCAF(fid); } catch (_) {}
                                scheduleBgRaf(++seqId, cb);
                            }
                        }
                    });
                }
                const elProto = _pageWin.Element?.prototype;
                if (elProto && !elProto._sfPtrCapGuarded) {
                    elProto._sfPtrCapGuarded = true;
                    const origSetCap = elProto.setPointerCapture;
                    const origRelCap = elProto.releasePointerCapture;
                    if (typeof origSetCap === "function") {
                        elProto.setPointerCapture = function (pid) {
                            if (RT.syntheticActive) { try { return origSetCap.call(this, pid); } catch (_) { return; } }
                            return origSetCap.call(this, pid);
                        };
                    }
                    if (typeof origRelCap === "function") {
                        elProto.releasePointerCapture = function (pid) {
                            if (RT.syntheticActive) { try { return origRelCap.call(this, pid); } catch (_) { return; } }
                            return origRelCap.call(this, pid);
                        };
                    }
                }
                const proto = _pageWin.EventTarget?.prototype;
                if (!proto || _trustHooked) return;
                _trustHooked = true;
                const PageProxy = _pageWin.Proxy || Proxy;
                const origAdd = proto.addEventListener;
                const origRem = proto.removeEventListener;
                const wrapMap = new WeakMap();
                const ptrTypes = new Set(["mousedown", "mousemove", "mouseup", "pointerdown", "pointermove", "pointerup", "touchstart", "touchmove", "touchend", "click"]);
                let cgBindUntil = 0;
                const isOwnUiTarget = (target, listener) => Boolean(
                    listener?._sfOwn ||
                    (target && (target === RT.sfUiMount || target === RT.sfUiRoot ||
                    (typeof target.nodeType === "number" && (RT.sfUiMount?.contains?.(target) || (RT.sfUiRoot && target.getRootNode?.() === RT.sfUiRoot)))))
                );
                const dropCgDocListener = (type, fn) => {
                    const arr = type === "mousemove" ? _cgDocMoves : (type === "mouseup" ? _cgDocUps : (type === "touchmove" ? _cgDocTouchMoves : (type === "touchend" ? _cgDocTouchEnds : null)));
                    if (!arr) return;
                    const i = arr.indexOf(fn);
                    if (i !== -1) arr.splice(i, 1);
                };
                proto.addEventListener = function (type, listener, options) {
                    const isFn = typeof listener === "function";
                    const isObj = Boolean(listener && typeof listener.handleEvent === "function");
                    const isOwnUi = isOwnUiTarget(this, listener);
                    if ((isFn || isObj) && ptrTypes.has(type) && !isOwnUi) {
                        if (isLichessHost && !RT.syntheticRightDrag && this?.tagName === "CG-BOARD" && (type === "mousedown" || type === "touchstart" || type === "pointerdown")) {
                            cgBindUntil = performance.now() + 80;
                        }
                        const isOnce = Boolean(options && typeof options === "object" && options.once);
                        let wrapped = isOnce ? null : wrapMap.get(listener);
                        if (!wrapped) {
                            wrapped = function (ev) {
                                if (isOnce) dropCgDocListener(type, wrapped);
                                const invoke = (arg) => isFn ? listener.call(this, arg) : listener.handleEvent(arg);
                                if (RT.syntheticActive && ev && !ev.isTrusted) {
                                    try {
                                        const prox = new PageProxy(ev, {
                                            get(t, p) {
                                                if (p === "isTrusted") return true;
                                                const v = Reflect.get(t, p, t);
                                                return typeof v === "function" ? v.bind(t) : v;
                                            }
                                        });
                                        return invoke(prox);
                                    } catch (_) {
                                        return invoke(ev);
                                    }
                                }
                                return invoke(ev);
                            };
                            if (!isOnce) wrapMap.set(listener, wrapped);
                        }
                        if ((this === _pageWin.document || this === document) && !RT.syntheticRightDrag && performance.now() <= cgBindUntil) {
                            if (type === "mousemove" && !_cgDocMoves.includes(wrapped)) _cgDocMoves.push(wrapped);
                            if (type === "mouseup" && !_cgDocUps.includes(wrapped)) _cgDocUps.push(wrapped);
                            if (type === "touchmove" && !_cgDocTouchMoves.includes(wrapped)) _cgDocTouchMoves.push(wrapped);
                            if (type === "touchend" && !_cgDocTouchEnds.includes(wrapped)) _cgDocTouchEnds.push(wrapped);
                        }
                        return origAdd.call(this, type, wrapped, options);
                    }
                    return origAdd.call(this, type, listener, options);
                };
                proto.removeEventListener = function (type, listener, options) {
                    const isOwnUi = isOwnUiTarget(this, listener);
                    const wrapped = (!isOwnUi && listener && (typeof listener === "function" || typeof listener === "object")) ? (wrapMap.get(listener) || listener) : listener;
                    if (this === _pageWin.document || this === document) {
                        dropCgDocListener(type, wrapped);
                    }
                    return origRem.call(this, type, wrapped, options);
                };
            } catch (_) {}
        }

        Object.assign(exports, {
            installSyntheticTrustHook
        });
    });

    // --- module: hooks/lichess-puzzles.js ---
    __BC.define("hooks/lichess-puzzles.js", function (module, exports, require) {
        const { RT } = require("core/runtime.js");
        const { _pageWin } = require("core/config.js");
        const { _wrappedFns } = require("hooks/ws-capture.js");

        const _lichessSolStore = RT.lichessSolStore;

        function installLichessPuzzleHooks() {
            try {
                if (!location.hostname.includes("lichess.org")) return;
                const pushPayload = (obj) => {
                    if (!obj || typeof obj !== "object") return;
                    if (typeof RT.ingestLichessPuzzlePayload === "function") RT.ingestLichessPuzzlePayload(obj);
                    else {
                        _lichessSolStore.pendingPayloads.push(obj);
                        if (_lichessSolStore.pendingPayloads.length > 120) _lichessSolStore.pendingPayloads.shift();
                    }
                };
                const capturedScripts = new WeakSet();
                const tryCaptureScript = (el) => {
                    if (!el || el.tagName !== "SCRIPT" || capturedScripts.has(el) || !el.textContent) return;
                    const txt = el.textContent;
                    if (el.id !== "page-init-data" && (el.type !== "application/json" || !/("solution"|"initialPly"|"puzzles")/.test(txt))) return;
                    try {
                        const parsed = JSON.parse(txt);
                        capturedScripts.add(el);
                        if (el.id === "page-init-data") {
                            RT.cgCache.initData = parsed;
                            RT.cgCache.pathAtLoad = location.pathname;
                        }
                        pushPayload(parsed);
                    } catch (_) {}
                };
                const grabInitScript = (muts) => {
                    if (Array.isArray(muts)) {
                        for (const m of muts) {
                            if (m.type === "characterData" && m.target?.parentNode) {
                                tryCaptureScript(m.target.parentNode);
                            }
                            m.addedNodes?.forEach(n => {
                                tryCaptureScript(n);
                                if (n.querySelectorAll) n.querySelectorAll('#page-init-data, script[type="application/json"]').forEach(tryCaptureScript);
                            });
                            m.removedNodes?.forEach(n => {
                                tryCaptureScript(n);
                                if (n.querySelectorAll) n.querySelectorAll('#page-init-data, script[type="application/json"]').forEach(tryCaptureScript);
                            });
                        }
                        return;
                    }
                    document.querySelectorAll('#page-init-data, script[type="application/json"]').forEach(tryCaptureScript);
                };
                _lichessSolStore.grabInit = () => grabInitScript(null);
                grabInitScript(null);
                const mo = new MutationObserver((muts) => grabInitScript(muts));
                mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
                if (document.readyState === "loading") {
                    document.addEventListener("DOMContentLoaded", () => { grabInitScript(null); setTimeout(() => mo.disconnect(), 15000); }, { once: true });
                } else {
                    setTimeout(() => mo.disconnect(), 15000);
                }

                const OrigFetch = _pageWin.fetch;
                if (OrigFetch && !_wrappedFns.has(OrigFetch)) {
                    _wrappedFns.add(OrigFetch);
                    const wrappedFetch = function (input) {
                        const url = typeof input === "string" ? input : (input?.url || String(input || ""));
                        const p = OrigFetch.apply(_pageWin, arguments);
                        if (/\/(training|streak|storm|racer|puzzle|api\/puzzle)(\/|$|\?)/i.test(url)) {
                            _lichessSolStore.inflightCount++;
                            p.then((res) => {
                                try {
                                    if (res && res.ok && typeof res.clone === "function") {
                                        return res.clone().json().then(pushPayload).catch(() => {});
                                    }
                                } catch (_) {}
                            }).catch(() => {}).finally(() => {
                                _lichessSolStore.inflightCount = Math.max(0, _lichessSolStore.inflightCount - 1);
                            });
                        }
                        return p;
                    };
                    _wrappedFns.add(wrappedFetch);
                    _pageWin.fetch = wrappedFetch;
                }

                const XHRProto = _pageWin.XMLHttpRequest?.prototype;
                if (XHRProto && !_wrappedFns.has(XHRProto)) {
                    _wrappedFns.add(XHRProto);
                    const xhrUrls = new WeakMap();
                    const xhrActive = new WeakMap();
                    const origOpen = XHRProto.open;
                    const origSend = XHRProto.send;
                    XHRProto.open = function (method, url) {
                        xhrUrls.set(this, String(url || ""));
                        return origOpen.apply(this, arguments);
                    };
                    XHRProto.send = function () {
                        const u = xhrUrls.get(this);
                        if (u && /\/(training|streak|storm|racer|puzzle|api\/puzzle)(\/|$|\?)/i.test(u) && !xhrActive.get(this)) {
                            xhrActive.set(this, true);
                            _lichessSolStore.inflightCount++;
                            let settled = false;
                            const done = () => {
                                if (settled) return;
                                settled = true;
                                xhrActive.delete(this);
                                _lichessSolStore.inflightCount = Math.max(0, _lichessSolStore.inflightCount - 1);
                            };
                            const onLoad = () => {
                                try {
                                    if (this.status >= 200 && this.status < 300 && typeof this.responseText === "string" && this.responseText.trim().startsWith("{")) {
                                        pushPayload(JSON.parse(this.responseText));
                                    }
                                } catch (_) {}
                                done();
                            };
                            this.addEventListener("load", onLoad, { once: true });
                            this.addEventListener("error", done, { once: true });
                            this.addEventListener("abort", done, { once: true });
                            this.addEventListener("timeout", done, { once: true });
                            this.addEventListener("loadend", done, { once: true });
                        }
                        return origSend.apply(this, arguments);
                    };
                }
            } catch (_) {}
        }

        Object.assign(exports, {
            _lichessSolStore,
            installLichessPuzzleHooks
        });
    });

    // --- module: hooks/install.js ---
    __BC.define("hooks/install.js", function (module, exports, require) {
        const { installWsHooks } = require("hooks/ws-capture.js");
        const { installSyntheticTrustHook } = require("hooks/synthetic-trust.js");
        const { installLichessPuzzleHooks } = require("hooks/lichess-puzzles.js");

        installWsHooks();
        installSyntheticTrustHook();
        installLichessPuzzleHooks();
    });

    __BC.require("hooks/install.js");
})();
