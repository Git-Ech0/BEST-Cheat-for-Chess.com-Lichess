const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function createMockIndexedDB() {
  const store = new Map();
  let openCalls = 0;
  const openNames = [];
  let getCalls = [];
  let getKeyCalls = [];
  let putCalls = [];
  let deleteCalls = [];

  const makeReq = (fn) => {
    const req = { result: undefined, onsuccess: null, onerror: null };
    queueMicrotask(() => {
      try {
        req.result = fn();
        req.onsuccess?.({ target: req });
      } catch (err) {
        req.onerror?.({ target: { error: err } });
      }
    });
    return req;
  };

  const makeStore = () => ({
    get: (k) => {
      getCalls.push(k);
      return makeReq(() => (store.has(k) ? store.get(k) : null));
    },
    getKey: (k) => {
      getKeyCalls.push(k);
      return makeReq(() => (store.has(k) ? k : undefined));
    },
    put: (v, k) => {
      putCalls.push(k);
      store.set(k, v);
      return makeReq(() => k);
    },
    delete: (k) => {
      deleteCalls.push(k);
      store.delete(k);
      return makeReq(() => undefined);
    }
  });

  const indexedDB = {
    open: (name) => {
      openCalls++;
      openNames.push(name);
      const req = { onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
      const db = {
        objectStoreNames: { contains: () => true },
        createObjectStore: () => ({}),
        close: () => {},
        transaction: () => {
          const tx = { oncomplete: null, onerror: null, objectStore: makeStore };
          queueMicrotask(() => tx.oncomplete?.());
          return tx;
        }
      };
      queueMicrotask(() => req.onsuccess?.({ target: { result: db } }));
      return req;
    }
  };

  return {
    indexedDB,
    store,
    get openCalls() { return openCalls; },
    get openNames() { return openNames; },
    get getCalls() { return getCalls; },
    get getKeyCalls() { return getKeyCalls; },
    get putCalls() { return putCalls; },
    get deleteCalls() { return deleteCalls; },
    resetCounters() {
      getCalls = [];
      getKeyCalls = [];
      putCalls = [];
      deleteCalls = [];
    }
  };
}

function createSandbox({ hostname = "www.chess.com", pathname = "/puzzles/rated", idb, fetchImpl } = {}) {
  const byId = new Map();
  const gmStore = new Map();
  const lsStore = new Map();
  const createdWorkers = [];
  let nowVal = 5000;

  const makeEl = (tag) => {
    const attrs = new Map();
    const classes = new Set();
    const styleStore = {};
    const style = new Proxy(styleStore, {
      set(t, p, v) { t[p] = v; return true; },
      get(t, p) {
        if (p === "setProperty") return (k, v) => { t[k] = v; };
        if (p === "removeProperty") return (k) => { delete t[k]; };
        return t[p] ?? "";
      }
    });
    const el = {
      tagName: String(tag || "DIV").toUpperCase(),
      nodeType: 1,
      style,
      dataset: {},
      children: [],
      childNodes: [],
      isConnected: true,
      value: "",
      checked: false,
      disabled: false,
      textContent: "",
      innerText: "",
      _innerHTML: "",
      classList: {
        add: (...cs) => cs.forEach((c) => classes.add(c)),
        remove: (...cs) => cs.forEach((c) => classes.delete(c)),
        toggle: (c, f) => (f === undefined ? (classes.has(c) ? (classes.delete(c), false) : (classes.add(c), true)) : (f ? (classes.add(c), true) : (classes.delete(c), false))),
        contains: (c) => classes.has(c)
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === "id") byId.set(String(v), el);
      },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      removeAttribute(k) { attrs.delete(k); },
      hasAttribute(k) { return attrs.has(k); },
      appendChild(c) { el.children.push(c); el.childNodes.push(c); c.parentNode = el; return c; },
      insertBefore(c) { return el.appendChild(c); },
      append(...cs) { cs.forEach((c) => el.appendChild(c)); },
      prepend(...cs) { cs.forEach((c) => el.appendChild(c)); },
      get firstChild() { return el.childNodes[0] || null; },
      removeChild(c) { return c; },
      remove() {},
      contains(x) { return x === el; },
      closest() { return null; },
      getRootNode() { return el; },
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent() { return true; },
      focus() {},
      blur() {},
      click() {},
      getBoundingClientRect() { return { left: 100, top: 100, right: 660, bottom: 500, width: 560, height: 400 }; },
      querySelector() { return null; },
      querySelectorAll() { return []; },
      attachShadow() {
        const sr = makeEl("SHADOW-ROOT");
        sr.getElementById = (id) => {
          if (!byId.has(id)) {
            const node = makeEl("DIV");
            node.setAttribute("id", id);
            byId.set(id, node);
          }
          return byId.get(id);
        };
        sr.querySelector = () => null;
        sr.querySelectorAll = () => [];
        return sr;
      }
    };
    Object.defineProperty(el, "innerHTML", {
      get() { return el._innerHTML; },
      set(val) {
        el._innerHTML = String(val);
        const re = /\bid\s*=\s*["']([^"']+)["']/g;
        let m;
        while ((m = re.exec(el._innerHTML)) !== null) {
          if (!byId.has(m[1])) {
            const child = makeEl("DIV");
            child.setAttribute("id", m[1]);
            byId.set(m[1], child);
          }
        }
      }
    });
    Object.defineProperty(el, "id", {
      get() { return attrs.get("id") || ""; },
      set(v) { el.setAttribute("id", v); }
    });
    return el;
  };

  const body = makeEl("BODY");
  const head = makeEl("HEAD");
  const documentElement = makeEl("HTML");
  documentElement.appendChild(head);
  documentElement.appendChild(body);
  const document = {
    body,
    head,
    documentElement,
    readyState: "complete",
    hidden: false,
    visibilityState: "visible",
    fullscreenElement: null,
    createElement: (t) => makeEl(t),
    createElementNS: (_ns, t) => makeEl(t),
    getElementById: (id) => byId.get(id) || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {}
  };

  class MockWorker {
    constructor(url) {
      this.url = url;
      this.posted = [];
      this.terminated = false;
      createdWorkers.push(this);
    }
    postMessage(msg) { this.posted.push(msg); }
    terminate() { this.terminated = true; }
    addEventListener() {}
  }

  class MockEventTarget {}
  MockEventTarget.prototype.addEventListener = function () {};
  MockEventTarget.prototype.removeEventListener = function () {};
  class MockElement extends MockEventTarget {}
  MockElement.prototype.setPointerCapture = function () {};
  MockElement.prototype.releasePointerCapture = function () {};

  const timers = [];
  const sandbox = {
    console,
    Math, Date, JSON, Number, String, Boolean, Array, Object, Set, Map, WeakSet, WeakMap,
    Promise, RegExp, Error, TypeError, URL, Uint8Array, ArrayBuffer, DataView, TextEncoder, TextDecoder,
    Blob, Proxy, Reflect, parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    document,
    location: { hostname, pathname, href: `https://${hostname}${pathname}`, origin: `https://${hostname}` },
    navigator: { userAgent: "Mozilla/5.0", hardwareConcurrency: 8, deviceMemory: 8 },
    performance: { now: () => nowVal },
    innerWidth: 1920,
    innerHeight: 1080,
    visualViewport: { width: 1920, height: 1080, addEventListener() {} },
    WebSocket: class { constructor(u) { this.url = u; this.readyState = 1; } addEventListener() {} send() {} close() {} },
    EventTarget: MockEventTarget,
    Element: MockElement,
    XMLHttpRequest: class { open() {} send() {} addEventListener() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    Worker: MockWorker,
    fetch: fetchImpl || (async () => ({ ok: false, status: 404 })),
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    getComputedStyle: () => ({ position: "static", display: "block" }),
    matchMedia: () => ({ matches: false }),
    localStorage: {
      getItem: (k) => (lsStore.has(k) ? lsStore.get(k) : null),
      setItem: (k, v) => lsStore.set(k, String(v)),
      removeItem: (k) => lsStore.delete(k)
    },
    indexedDB: idb.indexedDB,
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    GM_info: { script: { version: "17.6.6" } },
    GM_getValue: (k, d) => (gmStore.has(k) ? gmStore.get(k) : d),
    GM_setValue: (k, v) => { gmStore.set(k, v); },
    GM_getResourceText: () => "",
    GM_xmlhttpRequest: () => ({ abort() {} })
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.unsafeWindow = sandbox;
  sandbox.document.defaultView = sandbox;
  URL.createObjectURL = () => `blob:https://${hostname}/${Math.random().toString(36).slice(2)}`;
  URL.revokeObjectURL = () => {};

  const ctx = vm.createContext(sandbox);
  const { buildAll } = require("../scripts/build.mjs");
  const { outputs } = buildAll({ write: false, includeDevBundle: false });
  for (const [file, code] of outputs) {
    vm.runInContext(code, ctx, { filename: file });
  }
  return {
    ctx,
    reg: ctx.__BEST_CHESS_MODULES__,
    createdWorkers,
    timers,
    lsStore,
    gmStore,
    advanceNow(ms) { nowVal += ms; }
  };
}

test("openCache reuses connection and inspectModelStorage avoids reading large blobs", async () => {
  const idb = createMockIndexedDB();
  const sb = createSandbox({ idb });
  const cache = sb.reg.require("engines/cache-download.js");
  const { getEngineById } = sb.reg.require("engines/registry.js");
  const sfFull = getEngineById("sf19_full");

  const dbs = await Promise.all([
    new Promise((res) => cache.openCache((_, db) => res(db))),
    new Promise((res) => cache.openCache((_, db) => res(db))),
    new Promise((res) => cache.openCache((_, db) => res(db)))
  ]);
  assert.equal(idb.openCalls, 1);
  assert.equal(dbs[0], dbs[1]);
  assert.equal(dbs[1], dbs[2]);

  const fakeWasm = new Uint8Array(20000);
  fakeWasm.set([0x00, 0x61, 0x73, 0x6d], 0);
  cache.writeCache(dbs[0], sfFull.cacheKey + "_js", "var x = 1;");
  cache.writeCache(dbs[0], sfFull.cacheKey + "_wasm", fakeWasm);
  idb.resetCounters();

  const info1 = await new Promise((res) => cache.inspectModelStorage(sfFull, res));
  assert.equal(info1.isCached, true);
  assert.ok(!idb.getCalls.includes(sfFull.cacheKey + "_wasm"), "Should not deserialize WASM blob during inspect");
  assert.ok(idb.getKeyCalls.includes(sfFull.cacheKey + "_wasm"), "Should verify existence via getKey");

  idb.resetCounters();
  const info2 = await new Promise((res) => cache.inspectModelStorage(sfFull, res));
  assert.equal(info2.isCached, true);
  assert.equal(idb.getCalls.length, 0, "Repeated inspect should hit in-memory cache");
  assert.equal(idb.getKeyCalls.length, 0);

  cache.deleteCache(dbs[0], sfFull.cacheKey + "_wasm");
  assert.equal(cache.peekModelStorage(sfFull), null, "deleteCache should invalidate storage cache");
});

test("Chess.com puzzle page defers local engine startup and skips IDB reads while modal is closed", async () => {
  const idb = createMockIndexedDB();
  const sb = createSandbox({ hostname: "www.chess.com", pathname: "/puzzles/rated", idb });
  const { state, settings } = sb.reg.require("core/state.js");
  const { createUI } = sb.reg.require("ui/create-ui.js");

  settings.engineMode = "local";
  settings.localModelId = "sf19_full";
  settings.playerBookEnabled = true;
  createUI();
  for (const t of sb.timers) {
    if (typeof t.fn === "function" && t.ms <= 250) t.fn();
  }
  await new Promise((res) => setTimeout(res, 15));

  assert.equal(sb.createdWorkers.length, 0, "No engine worker should spawn on puzzle page load");
  assert.equal(state.engineLoadingInProgress, false);
  assert.deepEqual(idb.openNames, [], "Puzzle page load should not open sfEngineCache or sfGameHistoryDB while modal is closed");
  assert.equal(idb.openCalls, 0, "Closed Local Engines modal should not open IndexedDB on puzzle pages");
  assert.equal(idb.getCalls.length, 0, "No IndexedDB reads should happen on puzzle page load");
});

test("loadLocalEngine reuses already-ready worker for the same model", () => {
  const idb = createMockIndexedDB();
  const sb = createSandbox({ hostname: "www.chess.com", pathname: "/game/live/123", idb });
  const { state, settings } = sb.reg.require("core/state.js");
  const { loadLocalEngine } = sb.reg.require("engines/loader.js");

  settings.engineMode = "local";
  settings.localModelId = "sf19_lite";
  const worker = new sb.ctx.Worker("blob:existing");
  state.localEngine = worker;
  state.engineStatus = "ready";
  state._loadedModelId = "sf19_lite";
  state._lobbyStandby = false;

  loadLocalEngine(false);
  assert.equal(worker.terminated, false, "Existing ready worker must not be terminated");
  assert.equal(state.localEngine, worker);
  assert.equal(sb.createdWorkers.length, 1);
});

test("Chess.com fetch hook skips non-puzzle gql, non-JSON, oversized, and unrelated JSON payloads", async () => {
  const idb = createMockIndexedDB();
  let cloneCount = 0;
  let textCount = 0;
  const origParse = JSON.parse;
  let parseCount = 0;
  const mkResp = (body, ct = "application/json", cl = "") => ({
    ok: true,
    headers: { get: (k) => (k.toLowerCase() === "content-type" ? ct : k.toLowerCase() === "content-length" ? cl : null) },
    clone() {
      cloneCount++;
      return {
        text: async () => {
          textCount++;
          return body;
        }
      };
    }
  });

  const sb = createSandbox({
    hostname: "www.chess.com",
    pathname: "/play/online",
    idb,
    fetchImpl: async (url) => {
      if (url.includes("nonpz-gql")) return mkResp('{"data":{"initialFen":"x"}}');
      if (url.includes("html")) return mkResp("<html></html>", "text/html");
      if (url.includes("huge")) return mkResp('{"initialFen":"x"}', "application/json", String(3 * 1024 * 1024));
      if (url.includes("unrelated")) return mkResp('{"data":{"friends":[]}}', "application/json");
      return mkResp('{"puzzle":{"id":"p1"}}', "application/json");
    }
  });
  sb.ctx.JSON.parse = (...args) => { parseCount++; return origParse(...args); };

  const { installChessComPuzzleHooks, getChessComPuzzleSolutionObj } = sb.reg.require("puzzles/solution-reader.js");
  installChessComPuzzleHooks();

  await sb.ctx.fetch("https://www.chess.com/callback/nonpz-gql");
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(cloneCount, 0, "Should not clone /gql on non-puzzle route");

  sb.ctx.location.pathname = "/puzzles/rated";
  await sb.ctx.fetch("https://www.chess.com/callback/puzzle/html");
  await sb.ctx.fetch("https://www.chess.com/callback/puzzle/huge");
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(cloneCount, 0, "Should skip non-JSON and oversized responses");

  await sb.ctx.fetch("https://www.chess.com/callback/gql?unrelated");
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(textCount, 1, "JSON GQL response is inspected once");
  assert.equal(parseCount, 0, "Unrelated JSON without puzzle keys must not invoke JSON.parse");

  let lsReads = 0;
  const origGetItem = sb.ctx.localStorage.getItem;
  sb.ctx.localStorage.getItem = (k) => { lsReads++; return origGetItem(k); };
  const fen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  assert.equal(getChessComPuzzleSolutionObj(fen), null);
  const readsAfterFirst = lsReads;
  assert.equal(getChessComPuzzleSolutionObj(fen), null);
  assert.equal(lsReads, readsAfterFirst, "Miss lookup must be cached within 200ms window");
});