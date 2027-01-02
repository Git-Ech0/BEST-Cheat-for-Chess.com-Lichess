const { RT } = require("../core/runtime.js");
const { _pageWin, isXraySandbox, exportPageFn, assignPageFn } = require("../core/config.js");
const { _cgDocMoves, _cgDocUps, _cgDocTouchMoves, _cgDocTouchEnds } = require("./ws-capture.js");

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
