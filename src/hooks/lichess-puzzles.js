const { RT } = require("../core/runtime.js");
const { _pageWin, assignPageFn } = require("../core/config.js");
const { _wrappedFns } = require("./ws-capture.js");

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
