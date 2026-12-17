const { RT } = require("../core/runtime.js");
const { _pageWin } = require("../core/config.js");
const { _cgDocMoves, _cgDocUps, _cgDocTouchMoves, _cgDocTouchEnds } = require("./ws-capture.js");

let _rafShimmed = false;
let _trustHooked = false;

function installSyntheticTrustHook() {
    try {
        const isLichessHost = location.hostname.includes("lichess.org");
        const origRAF = isLichessHost ? _pageWin.requestAnimationFrame?.bind(_pageWin) : null;
        const origCAF = isLichessHost ? _pageWin.cancelAnimationFrame?.bind(_pageWin) : null;
        if (isLichessHost && origRAF && !_rafShimmed) {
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
                const id = origRAF((ts) => {
                    fgRafs.delete(id);
                    cb(ts);
                });
                fgRafs.set(id, cb);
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
        proto.addEventListener = function (type, listener, options) {
            const isFn = typeof listener === "function";
            const isObj = Boolean(listener && typeof listener.handleEvent === "function");
            const isOwnUi = Boolean(
                listener?._sfOwn ||
                (this && (this === RT.sfUiMount || this === RT.sfUiRoot ||
                (typeof this.nodeType === "number" && (RT.sfUiMount?.contains?.(this) || (RT.sfUiRoot && this.getRootNode?.() === RT.sfUiRoot)))))
            );
            if ((isFn || isObj) && ptrTypes.has(type) && !isOwnUi) {
                if (isLichessHost && this?.tagName === "CG-BOARD" && (type === "mousedown" || type === "touchstart" || type === "pointerdown")) {
                    cgBindUntil = performance.now() + 80;
                }
                let wrapped = wrapMap.get(listener);
                if (!wrapped) {
                    wrapped = function (ev) {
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
                    wrapMap.set(listener, wrapped);
                }
                if ((this === _pageWin.document || this === document) && performance.now() <= cgBindUntil) {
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
            const wrapped = (listener && (typeof listener === "function" || typeof listener === "object")) ? (wrapMap.get(listener) || listener) : listener;
            if (this === _pageWin.document || this === document) {
                if (type === "mousemove") {
                    const i = _cgDocMoves.indexOf(wrapped);
                    if (i !== -1) _cgDocMoves.splice(i, 1);
                }
                if (type === "mouseup") {
                    const i = _cgDocUps.indexOf(wrapped);
                    if (i !== -1) _cgDocUps.splice(i, 1);
                }
                if (type === "touchmove") {
                    const i = _cgDocTouchMoves.indexOf(wrapped);
                    if (i !== -1) _cgDocTouchMoves.splice(i, 1);
                }
                if (type === "touchend") {
                    const i = _cgDocTouchEnds.indexOf(wrapped);
                    if (i !== -1) _cgDocTouchEnds.splice(i, 1);
                }
            }
            return origRem.call(this, type, wrapped, options);
        };
    } catch (_) {}
}

Object.assign(exports, {
    installSyntheticTrustHook
});
