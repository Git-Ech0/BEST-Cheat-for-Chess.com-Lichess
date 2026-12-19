const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../src/engines/cache-download.js"), "utf8");
const WASM_URL = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/ort-wasm-simd-threaded.wasm";
const bytes = new Uint8Array(2048);
bytes.set([0, 97, 115, 109, 1, 0, 0, 0]);
const reply = (response, status = 200) => ({ status, response, responseHeaders: "" });

function loadDownload({ gm, gmPromise, fetchImpl, localServerUrl = "" } = {}) {
    const exports = {};
    const context = vm.createContext({
        exports,
        require: id => {
            if (id === "../core/state.js") return { state: {}, settings: { localServerUrl } };
            if (id === "../core/config.js") return { _pageWin: {}, sfDbg() {} };
            throw new Error("Unexpected dependency " + id);
        },
        window: { fetch: fetchImpl }, URL, AbortController, performance, TextDecoder,
        setTimeout: (fn, ms, ...args) => setTimeout(fn, Math.min(ms, 5), ...args),
        clearTimeout, setInterval, clearInterval,
        ...(gm ? { GM_xmlhttpRequest: gm } : {}),
        ...(gmPromise ? { GM: { xmlHttpRequest: gmPromise } } : {})
    });
    vm.runInContext(source, context);
    return exports;
}

const callbackGM = response => opts => {
    queueMicrotask(() => opts.onload(response));
    return { abort() {} };
};

function download(api, opts = {}) {
    return new Promise((resolve, reject) => {
        api.xhrBinary(WASM_URL, resolve, reject, null, [], { approxBytes: 2048, noDedupe: true, ...opts });
    });
}

test("HTTP 200 accepts cross-realm ArrayBuffer", async () => {
    const api = loadDownload({ gm: callbackGM(reply(bytes.buffer.slice(0))) });
    assert.deepEqual(Array.from(await download(api)), Array.from(bytes));
});

test("HTTP 200 accepts a typed-array view using its precise byte offset", async () => {
    const backing = new Uint8Array(bytes.length + 20);
    backing.set(bytes, 10);
    const api = loadDownload({ gm: callbackGM(reply(backing.subarray(10, 10 + bytes.length))) });
    assert.deepEqual(Array.from(await download(api)), Array.from(bytes));
});

test("HTTP 200 accepts Blob and byte-array responses", async () => {
    for (const body of [new Blob([bytes], { type: "application/wasm" }), Array.from(bytes)]) {
        const api = loadDownload({ gm: callbackGM(reply(body)) });
        assert.deepEqual(Array.from(await download(api)), Array.from(bytes));
    }
});

test("promise-only request managers deliver a binary response once", async () => {
    let calls = 0;
    const api = loadDownload({
        gmPromise: opts => {
            const response = reply(bytes.buffer);
            queueMicrotask(() => opts.onload(response));
            return Promise.resolve(response);
        }
    });
    await new Promise((resolve, reject) => api.gmRequest({
        method: "GET", url: WASM_URL, responseType: "arraybuffer",
        onload: r => { calls++; assert.equal(r.response.byteLength, bytes.length); resolve(); },
        onerror: reject
    }));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(calls, 1);
    const promiseOnly = loadDownload({ gmPromise: () => Promise.resolve(reply(bytes.buffer)) });
    assert.deepEqual(Array.from(await download(promiseOnly)), Array.from(bytes));
});

test("unusable successful GM responses fall back to ordinary fetch", async () => {
    let fetched = 0;
    const api = loadDownload({
        gm: callbackGM(reply("unsupported payload")),
        fetchImpl: async () => {
            fetched++;
            return { status: 200, arrayBuffer: async () => bytes.buffer };
        }
    });
    assert.deepEqual(Array.from(await download(api)), Array.from(bytes));
    assert.equal(fetched, 1);
});

test("invalid WASM header is rejected rather than mistaken for success", async () => {
    const invalid = new Uint8Array(bytes.length);
    const api = loadDownload({ gm: callbackGM(reply(invalid.buffer)) });
    await assert.rejects(() => download(api), /Invalid binary|fetch unavailable/);
    assert.equal(api.isValidBinaryPayload(invalid, WASM_URL), false);
});

test("shared-folder probes also accept cross-realm binary buffers", async () => {
    const api = loadDownload({ gm: callbackGM(reply(bytes.buffer)), localServerUrl: "http://127.0.0.1:8765" });
    assert.deepEqual(Array.from(await download(api)), Array.from(bytes));
});
