// ============================================================================
// BEST Cheat for Chess.com & Lichess v19.5.5 — 02-hooks.js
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
        const { _pageWin, assignPageFn, wrapPageCtor } = require("core/config.js");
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
                    if (msg.d.status && (msg.d.status.id === 25 || msg.d.status.id >= 30 || msg.d.status.name === "aborted" || msg.d.status.name === "noStart")) {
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
            try {
                ws.addEventListener("message", (ev) => {
                    try {
                        if (!ev || typeof ev.data !== "string" || !ev.data.startsWith("{")) return;
                        const msg = JSON.parse(ev.data);
                        if (msg.t === "b" && Array.isArray(msg.d)) {
                            for (const sub of msg.d) handleOne(sub);
                        } else {
                            handleOne(msg);
                        }
                    } catch (_) {}
                });
            } catch (_) {}
        }

        const _NativePresenceWS = (typeof WebSocket !== "undefined") ? WebSocket : _pageWin.WebSocket;

        function installWsHooks() {
            try {
                const OrigWS = _pageWin.WebSocket;
                if (OrigWS && !_wsWrapped) {
                    _wsWrapped = true;
                    const WrappedWS = wrapPageCtor(OrigWS, (ws, url) => {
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
                    });
                    if (WrappedWS) {
                        try { _pageWin.WebSocket = WrappedWS; } catch (_) {}
                    }
                }
                const proto = OrigWS?.prototype || _pageWin.WebSocket?.prototype || (typeof WebSocket !== "undefined" ? WebSocket.prototype : null);
                if (proto && !_sendHooked) {
                    _sendHooked = true;
                    const origSend = proto.send;
                    if (typeof origSend === "function") {
                        assignPageFn(proto, "send", function (...args) {
                            const data = args[0];
                            try {
                                const url = String(this?.url || "");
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
                                            const j = JSON.parse(data);
                                            if (j.t === "move" && j.d) {
                                                if (typeof j.d.a === "number") _wsState.ack = Math.max(_wsState.ack, j.d.a);
                                                if (typeof j.d.u === "string") _wsState.lastClientMove = { uci: j.d.u, at: performance.now(), ws: this };
                                            }
                                        }
                                    } else if (!isLichess) {
                                        if (typeof RT.hookCcWsInstance === "function") RT.hookCcWsInstance(this);
                                    }
                                }
                            } catch (_) {}
                            return origSend.call(this, ...args);
                        });
                    }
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
        const { _pageWin, isXraySandbox, exportPageFn, assignPageFn } = require("core/config.js");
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
                    const xray = isXraySandbox();
                    assignPageFn(_pageWin, "requestAnimationFrame", function (cb) {
                        try {
                            if (typeof cb !== "function") return origRAF(cb);
                            if (document.hidden) {
                                const id = ++seqId;
                                scheduleBgRaf(id, cb);
                                return id;
                            }
                            let id = 0;
                            let done = false;
                            const onFrame = (ts) => {
                                done = true;
                                fgRafs.delete(id);
                                cb(ts);
                            };
                            const wrappedOnFrame = xray ? exportPageFn(onFrame, _pageWin) : onFrame;
                            if (xray && !wrappedOnFrame) return origRAF(cb);
                            id = origRAF(wrappedOnFrame);
                            if (!done) fgRafs.set(id, cb);
                            return id;
                        } catch (_) {
                            return origRAF(cb);
                        }
                    });
                    if (origCAF) {
                        assignPageFn(_pageWin, "cancelAnimationFrame", function (id) {
                            try {
                                if (bgTimers.has(id)) {
                                    clearTimeout(bgTimers.get(id).tid);
                                    bgTimers.delete(id);
                                    return;
                                }
                                fgRafs.delete(id);
                            } catch (_) {}
                            return origCAF(id);
                        });
                    }
                    document.addEventListener("visibilitychange", () => {
                        if (document.hidden && fgRafs.size) {
                            const entries = Array.from(fgRafs.entries());
                            fgRafs.clear();
                            for (const [fid, cb] of entries) {
                                if (origCAF) try { origCAF(fid); } catch (_) {}
                                scheduleBgRaf(fid, cb);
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
                        assignPageFn(elProto, "setPointerCapture", function (pid) {
                            if (RT.syntheticActive) { try { return origSetCap.call(this, pid); } catch (_) { return; } }
                            return origSetCap.call(this, pid);
                        });
                    }
                    if (typeof origRelCap === "function") {
                        assignPageFn(elProto, "releasePointerCapture", function (pid) {
                            if (RT.syntheticActive) { try { return origRelCap.call(this, pid); } catch (_) { return; } }
                            return origRelCap.call(this, pid);
                        });
                    }
                }
                const proto = _pageWin.EventTarget?.prototype;
                if (!proto || _trustHooked) return;
                _trustHooked = true;
                const PageProxy = _pageWin.Proxy || Proxy;
                const origAdd = proto.addEventListener;
                const origRem = proto.removeEventListener;
                const wrapMap = new WeakMap();
                const ptrTypes = new Set(["mousedown", "mousemove", "mouseup", "pointerdown", "pointermove", "pointerup", "pointercancel", "touchstart", "touchmove", "touchend", "click"]);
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
                const xray = isXraySandbox();
                const makeEventProxy = (ev) => {
                    try {
                        const getter = function (t, p) {
                            if (p === "isTrusted") return true;
                            const v = Reflect.get(t, p, t);
                            if (typeof v === "function") {
                                try { return v.bind(t); } catch (_) { return v; }
                            }
                            return v;
                        };
                        if (xray) {
                            if (typeof cloneInto === "function" && typeof exportFunction === "function") {
                                const handler = cloneInto({}, _pageWin);
                                exportFunction(getter, handler, { defineAs: "get" });
                                return new PageProxy(ev, handler);
                            }
                            return ev;
                        }
                        return new PageProxy(ev, { get: getter });
                    } catch (_) {
                        return ev;
                    }
                };
                assignPageFn(proto, "addEventListener", function (...args) {
                    const type = args[0];
                    const listener = args[1];
                    const options = args[2];
                    try {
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
                                const rawWrapped = function (ev) {
                                    if (isOnce) dropCgDocListener(type, wrapped);
                                    const invoke = (arg) => isFn ? listener.call(this, arg) : listener.handleEvent(arg);
                                    if (RT.syntheticActive && ev && !ev.isTrusted) {
                                        try {
                                            return invoke(makeEventProxy(ev));
                                        } catch (_) {
                                            return invoke(ev);
                                        }
                                    }
                                    return invoke(ev);
                                };
                                if (xray) {
                                    const expWrap = exportPageFn(rawWrapped, _pageWin);
                                    if (!expWrap) return origAdd.call(this, ...args);
                                    wrapped = expWrap;
                                } else {
                                    wrapped = rawWrapped;
                                }
                                if (!isOnce) wrapMap.set(listener, wrapped);
                            }
                            if ((this === _pageWin.document || this === document) && !RT.syntheticRightDrag && performance.now() <= cgBindUntil) {
                                if (type === "mousemove" && !_cgDocMoves.includes(wrapped)) _cgDocMoves.push(wrapped);
                                if (type === "mouseup" && !_cgDocUps.includes(wrapped)) _cgDocUps.push(wrapped);
                                if (type === "touchmove" && !_cgDocTouchMoves.includes(wrapped)) _cgDocTouchMoves.push(wrapped);
                                if (type === "touchend" && !_cgDocTouchEnds.includes(wrapped)) _cgDocTouchEnds.push(wrapped);
                            }
                            try {
                                const nextArgs = args.slice();
                                nextArgs[1] = wrapped;
                                return origAdd.call(this, ...nextArgs);
                            } catch (_) {
                                return origAdd.call(this, ...args);
                            }
                        }
                    } catch (_) {}
                    return origAdd.call(this, ...args);
                });
                assignPageFn(proto, "removeEventListener", function (...args) {
                    const type = args[0];
                    const listener = args[1];
                    try {
                        const isOwnUi = isOwnUiTarget(this, listener);
                        const wrapped = (!isOwnUi && listener && (typeof listener === "function" || typeof listener === "object")) ? (wrapMap.get(listener) || listener) : listener;
                        if (this === _pageWin.document || this === document) {
                            dropCgDocListener(type, wrapped);
                        }
                        const nextArgs = args.slice();
                        nextArgs[1] = wrapped;
                        return origRem.call(this, ...nextArgs);
                    } catch (_) {
                        return origRem.call(this, ...args);
                    }
                });
            } catch (_) {}
        }

        Object.assign(exports, {
            installSyntheticTrustHook
        });
    });

    // --- module: hooks/lichess-puzzles.js ---
    __BC.define("hooks/lichess-puzzles.js", function (module, exports, require) {
        const { RT } = require("core/runtime.js");
        const { _pageWin, assignPageFn } = require("core/config.js");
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
                const isPzPath = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(training|streak|storm|racer)(\/|$)/i.test(location.pathname || "/");
                const mo = new MutationObserver((muts) => {
                    grabInitScript(muts);
                    if (!isPzPath && RT.cgCache.initData && RT.cgCache.pathAtLoad === location.pathname) {
                        try { mo.disconnect(); } catch (_) {}
                    }
                });
                mo.observe(document.documentElement, { childList: true, subtree: true, characterData: isPzPath });
                const stopMoTimer = () => { try { mo.disconnect(); } catch (_) {} };
                if (document.readyState === "loading") {
                    document.addEventListener("DOMContentLoaded", () => { grabInitScript(null); setTimeout(stopMoTimer, isPzPath ? 15000 : 4000); }, { once: true });
                } else {
                    setTimeout(stopMoTimer, isPzPath ? 15000 : 4000);
                }

                const OrigFetch = _pageWin.fetch;
                if (OrigFetch && !_wrappedFns.has(OrigFetch)) {
                    _wrappedFns.add(OrigFetch);
                    const wrappedFetch = function (...args) {
                        const input = args[0];
                        const p = OrigFetch.call(this || _pageWin, ...args);
                        try {
                            const url = typeof input === "string" ? input : (input?.url || String(input || ""));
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
                        } catch (_) {}
                        return p;
                    };
                    _wrappedFns.add(wrappedFetch);
                    assignPageFn(_pageWin, "fetch", wrappedFetch);
                }

                const XHRProto = _pageWin.XMLHttpRequest?.prototype;
                if (XHRProto && !_wrappedFns.has(XHRProto)) {
                    _wrappedFns.add(XHRProto);
                    const xhrUrls = new WeakMap();
                    const xhrActive = new WeakMap();
                    const origOpen = XHRProto.open;
                    const origSend = XHRProto.send;
                    if (typeof origOpen === "function") {
                        assignPageFn(XHRProto, "open", function (...args) {
                            try { xhrUrls.set(this, String(args[1] || "")); } catch (_) {}
                            return origOpen.call(this, ...args);
                        });
                    }
                    if (typeof origSend === "function") {
                        assignPageFn(XHRProto, "send", function (...args) {
                            try {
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
                            } catch (_) {}
                            return origSend.call(this, ...args);
                        });
                    }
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
