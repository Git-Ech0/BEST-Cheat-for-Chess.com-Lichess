const { state, settings } = require("../core/state.js");
const { _pageWin, sfDbg } = require("../core/config.js");
const getActiveModelTitle = (...args) => require("../analysis/dispatch.js").getActiveModelTitle(...args);
const formatMoveResult = (...args) => require("../analysis/dispatch.js").formatMoveResult(...args);
const formatLiveResult = (...args) => require("../analysis/dispatch.js").formatLiveResult(...args);
const updateUI = (...args) => require("../ui/update-ui.js").updateUI(...args);

// --- CACHE HELPERS ---
function openCache(cb) {
    const dbReq = indexedDB.open("sfEngineCache", 4);
    dbReq.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains("engines")) db.createObjectStore("engines");
    };
    dbReq.onsuccess = (e) => cb(null, e.target.result);
    dbReq.onerror = () => cb(new Error("IndexedDB open failed"), null);
}



function readCache(db, key, cb) {
    try {
        const req = db.transaction("engines", "readonly").objectStore("engines").get(key);
        req.onsuccess = (e) => cb(null, e.target.result || null);
        req.onerror = () => cb(null, null);
    } catch (e) { cb(null, null); }
}

function writeCache(db, key, data) {
    try {
        const tx = db.transaction("engines", "readwrite");
        tx.objectStore("engines").put(data, key);
    } catch (e) {}
}

function deleteCache(db, key, cb) {
    try {
        const tx = db.transaction("engines", "readwrite");
        const req = tx.objectStore("engines").delete(key);
        tx.oncomplete = () => cb && cb();
        req.onerror = () => cb && cb();
    } catch (e) { cb && cb(); }
}

// --- DOWNLOAD HELPERS ---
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
            onload: (r) => { if (!settledCb) { settledCb = true; opts.onload?.(r); } },
            onerror: (e) => { if (!settledCb) { settledCb = true; opts.onerror?.(e); } },
            ontimeout: () => { if (!settledCb) { settledCb = true; opts.ontimeout?.(); } }
        };
        try {
            const res = gmFn(wrappedOpts);
            if (res && typeof res.abort === "function") rawHandle = res;
            else if (res && typeof res.then === "function") {
                Promise.resolve(res).catch((err) => {
                    if (!aborted && !settledCb) {
                        settledCb = true;
                        opts.onerror?.(err || new Error("GM request failed"));
                    }
                });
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

    const doFetch = window.fetch || _pageWin.fetch;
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
    if (url.startsWith("https://unpkg.com/")) {
        const rest = url.slice("https://unpkg.com/".length);
        const jsdUrl = "https://cdn.jsdelivr.net/npm/" + rest;
        if (url.includes("stockfish@19.") || url.includes("stockfish@18.")) {
            add(url);
            add(jsdUrl);
        } else {
            add(jsdUrl);
            add(url);
        }
    } else if (url.startsWith("https://cdn.jsdelivr.net/npm/")) {
        const rest = url.slice("https://cdn.jsdelivr.net/npm/".length);
        add(url);
        add("https://unpkg.com/" + rest);
    } else if (url.includes("huggingface.co/") && !url.includes("download=")) {
        add(url);
        add(url + (url.includes("?") ? "&" : "?") + "download=true");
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

function xhrText(url, cb, errCb, progCb, aliasNames = []) {
    const localUrls = getLocalServerUrls(url, aliasNames);
    const mirrors = getCdnMirrorUrls(url);
    const attempts = mirrors.length > 1 ? [...mirrors, ...mirrors] : [mirrors[0], mirrors[0]];
    let idx = 0;
    let aborted = false;
    let activeReq = null;
    let stallTid = null;
    let retryTid = null;

    const clearTimers = () => {
        if (stallTid) { clearInterval(stallTid); stallTid = null; }
        if (retryTid) { clearTimeout(retryTid); retryTid = null; }
    };

    const runAttempt = () => {
        if (aborted) return;
        const targetUrl = attempts[idx];
        let settled = false;
        let lastLoaded = 0;
        let lastActivity = performance.now();

        const failAttempt = (err) => {
            if (settled || aborted) return;
            settled = true;
            clearTimers();
            idx++;
            if (idx < attempts.length) {
                const waitMs = Math.min(1800, 450 * idx);
                if (progCb) progCb(5, `Retrying mirror (${idx + 1}/${attempts.length})...`, 0, 0);
                retryTid = setTimeout(runAttempt, waitMs);
            } else {
                errCb(err || new Error("Network error: " + url));
            }
        };

        stallTid = setInterval(() => {
            if (!settled && !aborted && (performance.now() - lastActivity) > 20000) {
                try { activeReq?.abort(); } catch (_) {}
                failAttempt(new Error("Download stalled: " + targetUrl));
            }
        }, 2000);

        activeReq = gmRequest({
            method: "GET",
            url: targetUrl,
            timeout: 35000,
            onprogress: (p) => {
                if (aborted || settled) return;
                if (p.loaded > lastLoaded) {
                    lastLoaded = p.loaded;
                    lastActivity = performance.now();
                }
                if (p.lengthComputable && progCb) {
                    const pct = Math.min(100, Math.max(0, Math.round((p.loaded / p.total) * 100)));
                    const loadedKB = (p.loaded / 1024).toFixed(1);
                    const totalKB = (p.total / 1024).toFixed(1);
                    progCb(pct, `${loadedKB}/${totalKB} KB (${pct}%)`, p.loaded, p.total);
                } else if (progCb && p.loaded) {
                    const loadedKB = (p.loaded / 1024).toFixed(1);
                    progCb(50, `${loadedKB} KB downloaded...`, p.loaded, 0);
                }
            },
            onload: (r) => {
                if (settled || aborted) return;
                const txt = typeof r.responseText === "string" ? r.responseText : "";
                const looksHtml = /^\s*(?:<!doctype\s+html|<html|<head|<body)/i.test(txt);
                if (r.status < 200 || r.status >= 400 || !txt.length || looksHtml) {
                    failAttempt(new Error(`HTTP ${r.status || 0} (${targetUrl.split("/").slice(-2).join("/")})`));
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
    const doFetch = window.fetch || _pageWin.fetch;
    if (typeof doFetch !== "function") { errCb(new Error("fetch unavailable")); return { abort: () => {} }; }
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    let aborted = false;
    let gotHttpResponse = false;
    let lastActivity = performance.now();
    const timer = setTimeout(() => { try { ctrl?.abort(); } catch (_) {} }, 240000);
    const stallTid = setInterval(() => {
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

function xhrBinaryChunked(url, cb, errCb, progCb) {
    const CHUNK = 8 * 1024 * 1024;
    let aborted = false;
    let activeReq = null;
    let knownTotal = 0;

    const fetchChunkOnce = (start, end, baseOffset) => new Promise((resolve, reject) => {
        if (aborted) { reject(new Error("Aborted")); return; }
        let settled = false;
        let lastLoaded = 0;
        let lastActivity = performance.now();
        const stallTid = setInterval(() => {
            if (!settled && !aborted && (performance.now() - lastActivity) > 25000) {
                settled = true;
                clearInterval(stallTid);
                try { activeReq?.abort(); } catch (_) {}
                reject(new Error("Chunk stalled: " + url));
            }
        }, 2000);
        const finishErr = (err) => {
            if (settled) return;
            settled = true;
            clearInterval(stallTid);
            reject(err);
        };
        activeReq = gmRequest({
            method: "GET",
            url,
            headers: { "Range": `bytes=${start}-${end}` },
            responseType: "arraybuffer",
            timeout: 120000,
            onprogress: (p) => {
                if (aborted || settled) return;
                if (p.loaded > lastLoaded) {
                    lastLoaded = p.loaded;
                    lastActivity = performance.now();
                }
                if (!progCb) return;
                const tot = knownTotal || (p.lengthComputable && start === 0 ? p.total : 0);
                const cur = baseOffset + (p.loaded || 0);
                if (tot > 0) {
                    const pct = Math.min(99, Math.max(0, Math.round((cur / tot) * 100)));
                    progCb(pct, `${(cur / 1048576).toFixed(2)}/${(tot / 1048576).toFixed(2)} MB (${pct}%)`, cur, tot);
                } else if (cur > 0) {
                    progCb(25, `${(cur / 1048576).toFixed(2)} MB downloaded...`, cur, 0);
                }
            },
            onload: (r) => {
                if (settled || aborted) return;
                if ((r.status === 206 || r.status === 200) && r.response instanceof ArrayBuffer && r.response.byteLength > 0) {
                    let total = 0;
                    const m = String(r.responseHeaders || "").match(/content-range:\s*bytes\s+\d+-\d+\/(\d+)/i);
                    if (m) total = parseInt(m[1], 10) || 0;
                    settled = true;
                    clearInterval(stallTid);
                    resolve({ status: r.status, buf: new Uint8Array(r.response), total });
                } else {
                    finishErr(new Error(`HTTP ${r.status || 0}`));
                }
            },
            onerror: () => finishErr(new Error("Download failed: " + url)),
            ontimeout: () => finishErr(new Error("Download timed out: " + url))
        });
    });

    const fetchChunkRetry = async (start, end, baseOffset) => {
        let lastErr = null;
        for (let attempt = 0; attempt < 3; attempt++) {
            if (aborted) throw new Error("Aborted");
            try {
                return await fetchChunkOnce(start, end, baseOffset);
            } catch (err) {
                lastErr = err;
                if (attempt < 2 && !aborted) {
                    await new Promise(r => setTimeout(r, 600 * (attempt + 1)));
                }
            }
        }
        throw lastErr || new Error("Download failed: " + url);
    };

    (async () => {
        try {
            const first = await fetchChunkRetry(0, CHUNK - 1, 0);
            if (aborted) return;
            if (first.status === 200 || !first.total || first.buf.byteLength >= first.total) {
                if (!isValidBinaryPayload(first.buf, url)) throw new Error("Invalid binary payload: " + url);
                if (progCb) progCb(100, "100%", first.buf.byteLength, first.buf.byteLength);
                cb(first.buf);
                return;
            }
            knownTotal = first.total;
            const total = first.total;
            const out = new Uint8Array(total);
            out.set(first.buf, 0);
            let offset = first.buf.byteLength;
            const report = () => {
                if (!progCb) return;
                const pct = Math.min(99, Math.round((offset / total) * 100));
                progCb(pct, `${(offset / 1048576).toFixed(2)}/${(total / 1048576).toFixed(2)} MB (${pct}%)`, offset, total);
            };
            report();
            while (offset < total) {
                if (aborted) return;
                const end = Math.min(total - 1, offset + CHUNK - 1);
                const part = await fetchChunkRetry(offset, end, offset);
                if (!part.buf.byteLength) throw new Error("Empty chunk: " + url);
                const take = Math.min(part.buf.byteLength, total - offset);
                out.set(part.buf.subarray(0, take), offset);
                offset += take;
                report();
            }
            if (!isValidBinaryPayload(out, url)) throw new Error("Invalid binary payload: " + url);
            if (progCb) progCb(100, `${(total / 1048576).toFixed(2)}/${(total / 1048576).toFixed(2)} MB (100%)`, total, total);
            cb(out);
        } catch (err) {
            if (!aborted) errCb(err || new Error("Download failed: " + url));
        }
    })();

    return {
        abort: () => {
            aborted = true;
            try { activeReq?.abort(); } catch (_) {}
        }
    };
}

function xhrBinary(url, cb, errCb, progCb, aliasNames = []) {
    const localUrls = getLocalServerUrls(url, aliasNames);
    const mirrors = getCdnMirrorUrls(url);
    const isLargeAsset = url.includes("huggingface.co") || url.includes("-single.wasm");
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
            errCb(lastErr || new Error("Download failed: " + url));
            return;
        }
        sfDbg("DL_CHUNK_TRY", { url: mirrors[mIdx], mIdx });
        activeHandle = xhrBinaryChunked(
            mirrors[mIdx],
            (bytes) => { sfDbg("DL_CHUNK_OK", { url: mirrors[mIdx], bytes: bytes?.byteLength }); if (!aborted) cb(bytes); },
            (err) => {
                sfDbg("DL_CHUNK_ERR", { url: mirrors[mIdx], err: err?.message });
                if (/HTTP (?:403|404|413)\b/.test(err?.message || "")) permanentErrUrls.add(mirrors[mIdx]);
                runChunkedMirrors(mIdx + 1, err || lastErr);
            },
            progCb
        );
    };

    const runLargeFetchMirrors = (mIdx, round, lastErr) => {
        if (aborted) return;
        const canGmChunk = typeof GM_xmlhttpRequest !== "undefined" || (typeof GM !== "undefined" && typeof GM.xmlHttpRequest === "function");
        const isFetchBlocked = (u) => {
            if (!canGmChunk) return false;
            try { return _cspFetchBlockedHosts.has(new URL(u).origin); } catch (_) { return false; }
        };
        while (mIdx < mirrors.length && (permanentErrUrls.has(mirrors[mIdx]) || isFetchBlocked(mirrors[mIdx]))) mIdx++;
        if (mIdx >= mirrors.length) {
            const anyRetryableHttp = !canGmChunk && round === 0 && mirrors.some(m => !permanentErrUrls.has(m));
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
            (bytes) => { sfDbg("DL_FETCH_OK", { url: mirrors[mIdx], bytes: bytes?.byteLength }); if (!aborted) cb(bytes); },
            (err) => {
                sfDbg("DL_FETCH_ERR", { url: mirrors[mIdx], err: err?.message });
                if (/HTTP (?:403|404|413)\b/.test(err?.message || "")) permanentErrUrls.add(mirrors[mIdx]);
                runLargeFetchMirrors(mIdx + 1, round, err || lastErr);
            },
            progCb
        );
    };

    const startRemoteBinary = () => {
        if (aborted) return;
        if (isLargeAsset) {
            runLargeFetchMirrors(0, 0, null);
        } else {
            runDirect();
        }
    };
    if (localUrls.length) {
        (async () => {
            for (const lu of localUrls) {
                if (aborted) return;
                if (progCb) progCb(10, `Checking Shared Folder...`, 0, 0);
                const bytes = await probeLocalServerOnce(lu, true, 45000);
                if (aborted) return;
                if (bytes) {
                    if (progCb) progCb(100, `${(bytes.byteLength / 1048576).toFixed(2)} MB (Shared Folder)`, bytes.byteLength, bytes.byteLength);
                    cb(bytes);
                    return;
                }
            }
            startRemoteBinary();
        })();
        return {
            abort: () => {
                aborted = true;
                clearTimers();
                try { activeHandle?.abort(); } catch (_) {}
            }
        };
    }
    if (isLargeAsset) {
        runLargeFetchMirrors(0, 0, null);
        return {
            abort: () => {
                aborted = true;
                clearTimers();
                try { activeHandle?.abort(); } catch (_) {}
            }
        };
    }

    const directAttempts = mirrors.length > 1 ? [...mirrors, ...mirrors] : [mirrors[0], mirrors[0]];
    let idx = 0;

    const runFallbackFetch = (mIdx, lastErr) => {
        if (aborted) return;
        while (mIdx < mirrors.length && permanentErrUrls.has(mirrors[mIdx])) mIdx++;
        if (mIdx >= mirrors.length) {
            errCb(lastErr || new Error("Download failed: " + url));
            return;
        }
        activeHandle = xhrBinaryViaFetch(
            mirrors[mIdx],
            (bytes) => { if (!aborted) cb(bytes); },
            (err) => runFallbackFetch(mIdx + 1, err || lastErr),
            progCb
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

        const failAttempt = (err, isPermanent = false) => {
            if (settled || aborted) return;
            settled = true;
            clearTimers();
            if (isPermanent) permanentErrUrls.add(targetUrl);
            idx++;
            while (idx < directAttempts.length && permanentErrUrls.has(directAttempts[idx])) idx++;
            if (idx < directAttempts.length) {
                const waitMs = isPermanent ? 50 : Math.min(1800, 450 * idx);
                if (progCb && !isPermanent) progCb(5, `Retrying mirror (${idx + 1}/${directAttempts.length})...`, 0, 0);
                retryTid = setTimeout(runDirect, waitMs);
            } else {
                runFallbackFetch(0, err);
            }
        };

        stallTid = setInterval(() => {
            if (!settled && !aborted && (performance.now() - lastActivity) > 25000) {
                try { activeHandle?.abort(); } catch (_) {}
                failAttempt(new Error("Download stalled: " + targetUrl));
            }
        }, 2000);

        activeHandle = gmRequest({
            method: "GET",
            url: targetUrl,
            responseType: "arraybuffer",
            timeout: 240000,
            onprogress: (p) => {
                if (aborted || settled) return;
                if (p.loaded > lastLoaded) {
                    lastLoaded = p.loaded;
                    lastActivity = performance.now();
                }
                if (p.lengthComputable && progCb) {
                    const pct = Math.min(100, Math.max(0, Math.round((p.loaded / p.total) * 100)));
                    const loadedMB = (p.loaded / 1048576).toFixed(2);
                    const totalMB = (p.total / 1048576).toFixed(2);
                    progCb(pct, `${loadedMB}/${totalMB} MB (${pct}%)`, p.loaded, p.total);
                } else if (progCb && p.loaded) {
                    const loadedMB = (p.loaded / 1048576).toFixed(2);
                    progCb(50, `${loadedMB} MB downloaded...`, p.loaded, 0);
                }
            },
            onload: (r) => {
                if (settled || aborted) return;
                const perm = (r.status === 403 || r.status === 404 || r.status === 413);
                if (r.status < 200 || r.status >= 400 || !(r.response instanceof ArrayBuffer) || r.response.byteLength === 0) {
                    failAttempt(new Error(`HTTP ${r.status || 0} (${targetUrl.split("/").slice(-2).join("/")})`), perm);
                    return;
                }
                const bytes = new Uint8Array(r.response);
                if (!isValidBinaryPayload(bytes, targetUrl)) {
                    failAttempt(new Error("Invalid binary payload: " + targetUrl));
                    return;
                }
                settled = true;
                clearTimers();
                cb(bytes);
            },
            onerror: () => failAttempt(new Error("Network error: " + targetUrl)),
            ontimeout: () => failAttempt(new Error("Download timed out: " + targetUrl)),
        });
    };

    runDirect();
    return {
        abort: () => {
            aborted = true;
            clearTimers();
            try { activeHandle?.abort(); } catch (_) {}
        }
    };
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
    if (pct > 5 && pct < 99 && (now - _lastProgUiAt) < 120) return;
    _lastProgUiAt = now;
    if (state.shadow) {
        const fill = state.shadow.getElementById("localProgressFill");
        if (fill) fill.style.width = Math.min(100, Math.max(0, pct)) + "%";
        const phaseEl = state.shadow.getElementById("progressPhaseLabel");
        if (phaseEl) phaseEl.textContent = phaseText;
        const detailEl = state.shadow.getElementById("progressDetailLabel");
        if (detailEl) detailEl.textContent = detailText || (pct + "%");
        const badge = state.shadow.getElementById("activeModelBadge");
        if (badge) {
            badge.className = "status-badge downloading";
            badge.textContent = `⚡ DOWNLOADING ${pct}%`;
        }
    }
    state.lastMoveResult = formatMoveResult(getActiveModelTitle(), `${pct}%`, phaseText);
    state.lastLiveResult = formatLiveResult("...", { text: detailText || "Downloading...", color: "#d29922" }, "", "Preparing local engine...");
    updateUI();
}

function inspectModelStorage(model, cb) {
    openCache((err, db) => {
        if (!db) { cb({ isCached: false, jsStatus: "DB unavailable", wasmStatus: "DB unavailable", totalMB: 0 }); return; }
        if (model.format === "onnx") {
            const rtKey = "maia3_js_bundle_v020_ort1220_r5";
            const onnxKey = model.cacheKey + "_onnx";
            readCache(db, rtKey, (_, rtData) => {
                readCache(db, onnxKey, (_, onnxData) => {
                    const hasRt = !!rtData;
                    const onnxBytes = (onnxData && onnxData.byteLength) ? onnxData.byteLength : (onnxData && onnxData.length ? onnxData.length : 0);
                    const hasOnnx = onnxBytes > 100000;
                    const onnxMB = onnxBytes > 0 ? (onnxBytes / 1048576).toFixed(2) : 0;
                    cb({
                        isCached: hasRt && hasOnnx,
                        jsStatus: hasRt ? "💾 Saved ONNX + Maia-3 Runtime" : "○ Not Downloaded",
                        wasmStatus: hasOnnx ? `💾 Saved in IndexedDB (${onnxMB} MB)` : "○ Not Downloaded",
                        totalMB: onnxMB
                    });
                });
            });
        } else if (model.format === "asmjs") {
            readCache(db, model.cacheKey, (_, jsData) => {
                const isCached = !!jsData;
                const sizeMB = jsData ? (jsData.length / 1048576).toFixed(2) : 0;
                cb({
                    isCached,
                    jsStatus: isCached ? `💾 Saved in IndexedDB (${sizeMB} MB)` : "○ Not Downloaded",
                    wasmStatus: "— (Pure JS / No WASM)",
                    totalMB: sizeMB
                });
            });
        } else {
            const jsKey = model.cacheKey + "_js";
            const wasmKey = model.cacheKey + "_wasm";
            const isBundled = (model.id === "sf19_lite" && !!getBundledSfJs());
            readCache(db, jsKey, (_, jsData) => {
                readCache(db, wasmKey, (_, wasmData) => {
                    const hasJs = isBundled || !!jsData;
                    const hasWasm = Boolean(wasmData && (wasmData.byteLength || wasmData.length || 0) > 10000);
                    const jsText = isBundled ? "📦 Bundled (@resource)" : (jsData ? `💾 Saved in IndexedDB (${(jsData.length/1024).toFixed(1)} KB)` : "○ Not Downloaded");
                    const wasmBytes = (wasmData && wasmData.byteLength) ? wasmData.byteLength : (wasmData && wasmData.length ? wasmData.length : 0);
                    const wasmMB = wasmBytes > 0 ? (wasmBytes / 1048576).toFixed(2) : 0;
                    const wasmText = wasmData ? `💾 Saved in IndexedDB (${wasmMB} MB)` : "○ Not Downloaded";
                    cb({
                        isCached: hasJs && hasWasm,
                        jsStatus: jsText,
                        wasmStatus: wasmText,
                        totalMB: wasmMB
                    });
                });
            });
        }
    });
}

function gmFetchTextPromise(url) {
    return new Promise((resolve, reject) => {
        registerLocalDlHandle(xhrText(url, resolve, reject, null));
    });
}

Object.assign(exports, {
    openCache,
    readCache,
    writeCache,
    deleteCache,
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
