const { state, settings } = require("../core/state.js");
const { _pageWin, sfDbg, isIosDevice } = require("../core/config.js");
const getActiveModelTitle = (...args) => require("../analysis/dispatch.js").getActiveModelTitle(...args);
const formatMoveResult = (...args) => require("../analysis/dispatch.js").formatMoveResult(...args);
const formatLiveResult = (...args) => require("../analysis/dispatch.js").formatLiveResult(...args);
const updateUI = (...args) => require("../ui/update-ui.js").updateUI(...args);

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
