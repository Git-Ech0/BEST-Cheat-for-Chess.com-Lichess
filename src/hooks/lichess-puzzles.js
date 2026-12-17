const { RT } = require("../core/runtime.js");
const { _pageWin } = require("../core/config.js");
const { _wrappedFns } = require("./ws-capture.js");

const _lichessSolStore = RT.lichessSolStore;

function installLichessPuzzleHooks() {
    try {
        if (!location.hostname.includes("lichess.org")) return;
        const pushPayload = (obj) => {
            if (!obj || typeof obj !== "object") return;
            if (typeof RT.ingestLichessPuzzlePayload === "function") RT.ingestLichessPuzzlePayload(obj);
            else _lichessSolStore.pendingPayloads.push(obj);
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
            }
            document.querySelectorAll('#page-init-data, script[type="application/json"]').forEach(tryCaptureScript);
        };
        _lichessSolStore.grabInit = () => grabInitScript(null);
        grabInitScript(null);
        const mo = new MutationObserver((muts) => grabInitScript(muts));
        mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
        document.addEventListener("DOMContentLoaded", () => { grabInitScript(null); setTimeout(() => mo.disconnect(), 15000); }, { once: true });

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
            const xhrBound = new WeakSet();
            const origOpen = XHRProto.open;
            const origSend = XHRProto.send;
            XHRProto.open = function (method, url) {
                xhrUrls.set(this, String(url || ""));
                return origOpen.apply(this, arguments);
            };
            XHRProto.send = function () {
                const u = xhrUrls.get(this);
                if (u && /\/(training|streak|storm|racer|puzzle|api\/puzzle)(\/|$|\?)/i.test(u) && !xhrBound.has(this)) {
                    xhrBound.add(this);
                    _lichessSolStore.inflightCount++;
                    const done = () => { _lichessSolStore.inflightCount = Math.max(0, _lichessSolStore.inflightCount - 1); };
                    this.addEventListener("load", () => {
                        try {
                            if (this.status >= 200 && this.status < 300 && typeof this.responseText === "string" && this.responseText.trim().startsWith("{")) {
                                pushPayload(JSON.parse(this.responseText));
                            }
                        } catch (_) {}
                        done();
                    });
                    this.addEventListener("error", done);
                    this.addEventListener("abort", done);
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
