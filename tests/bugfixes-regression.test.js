const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const REPO_ROOT = path.resolve(__dirname, "..");

function createTestSandbox(opts = {}) {
  const byId = new Map();
  const gmStore = new Map();
  const lsStore = new Map();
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
        const shadowRoot = makeEl("SHADOW-ROOT");
        shadowRoot.getElementById = (id) => {
          if (!byId.has(id)) {
            const node = makeEl("DIV");
            node.setAttribute("id", id);
            byId.set(id, node);
          }
          return byId.get(id);
        };
        shadowRoot.querySelector = () => null;
        shadowRoot.querySelectorAll = () => [];
        return shadowRoot;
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
    readyState: opts.readyState || "complete",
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

  class MockWebSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 1;
      this.sentFrames = [];
    }
    addEventListener() {}
    send(data) { this.sentFrames.push(data); }
    close() {}
  }

  class MockEventTarget {}
  MockEventTarget.prototype.addEventListener = function () {};
  MockEventTarget.prototype.removeEventListener = function () {};

  class MockElement extends MockEventTarget {}
  MockElement.prototype.setPointerCapture = function () {};
  MockElement.prototype.releasePointerCapture = function () {};

  const createdWorkers = [];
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

  let fetchCalls = 0;
  let fetchHandler = async () => ({ ok: false, status: 404 });
  const gmRequests = [];
  let timerSeq = 0;
  const activeTimers = new Map();

  const sandbox = {
    console,
    Math, Date, JSON, Number, String, Boolean, Array, Object, Set, Map, WeakSet, WeakMap,
    Promise, RegExp, Error, TypeError, URL, Uint8Array, ArrayBuffer, DataView, TextEncoder, TextDecoder,
    Blob, Proxy, Reflect, parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    document,
    location: {
      hostname: "lichess.org",
      pathname: opts.pathname || "/abc12345",
      href: `https://lichess.org${opts.pathname || "/abc12345"}`,
      origin: "https://lichess.org"
    },
    navigator: { userAgent: "Mozilla/5.0", hardwareConcurrency: 8, deviceMemory: 8 },
    performance: { now: () => 5000 },
    innerWidth: 1920,
    innerHeight: 1080,
    visualViewport: { width: 1920, height: 1080, addEventListener() {} },
    WebSocket: MockWebSocket,
    EventTarget: MockEventTarget,
    Element: MockElement,
    XMLHttpRequest: class { open() {} send() {} addEventListener() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    Worker: MockWorker,
    fetch: (...args) => { fetchCalls++; return fetchHandler(...args); },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    getComputedStyle: () => ({ position: "static", display: "block" }),
    matchMedia: () => ({ matches: false }),
    localStorage: {
      getItem: (k) => (lsStore.has(k) ? lsStore.get(k) : null),
      setItem: (k, v) => lsStore.set(k, String(v)),
      removeItem: (k) => lsStore.delete(k)
    },
    indexedDB: {
      open: () => ({ onupgradeneeded: null, onsuccess: null, onerror: null })
    },
    setTimeout: (fn, ms) => { const id = ++timerSeq; activeTimers.set(id, { fn, ms }); return id; },
    clearTimeout: (id) => { activeTimers.delete(id); },
    setInterval: () => ++timerSeq,
    clearInterval: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    GM_info: { script: { version: "17.6.0" } },
    GM_getValue: (k, d) => (gmStore.has(k) ? gmStore.get(k) : d),
    GM_setValue: (k, v) => { gmStore.set(k, v); },
    GM_getResourceText: () => "",
    GM_xmlhttpRequest: (reqOpts) => {
      const handle = { aborted: false, opts: reqOpts, abort() { handle.aborted = true; } };
      gmRequests.push(handle);
      return handle;
    }
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.unsafeWindow = sandbox;
  sandbox.document.defaultView = sandbox;
  URL.createObjectURL = () => `blob:https://lichess.org/${Math.random().toString(36).slice(2)}`;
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
    document,
    byId,
    makeEl,
    createdWorkers,
    gmRequests,
    activeTimers,
    setFetchHandler: (fn) => { fetchHandler = fn; },
    getFetchCalls: () => fetchCalls
  };
}

test("getCgInitData tracks pathAtLoad accurately and recovers across SPA navigation", () => {
  const sb = createTestSandbox({ readyState: "loading", pathname: "/gameAAAA" });
  const { RT } = sb.reg.require("core/runtime.js");
  const { getCgInitData } = sb.reg.require("chess/chessground-adapter.js");

  // While document is still loading and #page-init-data is absent, do not freeze null
  assert.equal(getCgInitData(), null);
  assert.equal(RT.cgCache.initData, undefined);

  // When #page-init-data appears, parse and pin pathAtLoad
  const scriptEl = sb.makeEl("SCRIPT");
  scriptEl.id = "page-init-data";
  scriptEl.textContent = JSON.stringify({ data: { player: { color: "black" }, clock: { initial: 180, increment: 2 } } });
  const firstRead = getCgInitData();
  assert.equal(firstRead?.data?.player?.color, "black");
  assert.equal(RT.cgCache.pathAtLoad, "/gameAAAA");

  // SPA navigation to a new path invalidates stale cached initData
  sb.ctx.location.pathname = "/gameBBBB";
  scriptEl.textContent = JSON.stringify({ data: { player: { color: "white" }, clock: { initial: 300, increment: 3 } } });
  const secondRead = getCgInitData();
  assert.equal(secondRead?.data?.player?.color, "white");
  assert.equal(RT.cgCache.pathAtLoad, "/gameBBBB");
});

test("ws-capture records outgoing Lichess WS moves to prevent duplicate sends", () => {
  const sb = createTestSandbox({ pathname: "/game1234" });
  const { installWsHooks, _wsState } = sb.reg.require("hooks/ws-capture.js");
  installWsHooks();

  const ws = new sb.ctx.WebSocket("wss://socket.lichess.org/play/game1234/v6");
  assert.equal(_wsState.liveWs, ws);
  assert.ok(_wsState.liveUrl.includes("/play/game1234"));

  ws.send(JSON.stringify({ t: "move", d: { u: "e2e4", a: 5, b: 0 } }));
  assert.equal(_wsState.ack, 5);
  assert.equal(_wsState.lastClientMove?.uci, "e2e4");
  assert.equal(_wsState.lastClientMove?.ws, ws);
});

test("Two-step UCI init waits for uciok -> setoption+isready -> readyok before marking engine ready", () => {
  const sb = createTestSandbox({ pathname: "/game9999" });
  const { state } = sb.reg.require("core/state.js");
  const { finalizeEngine } = sb.reg.require("engines/engine-core.js");
  const { handleLocalMessage } = sb.reg.require("analysis/local-analyze.js");

  const worker = new sb.ctx.Worker("blob:sf19");
  const oldWorker = new sb.ctx.Worker("blob:old");
  state.localEngine = worker;
  finalizeEngine("sf19_lite");

  assert.equal(state.engineStatus, "loading");
  assert.deepEqual(worker.posted, ["uci"]);

  // Stale worker messages must be ignored
  handleLocalMessage({ currentTarget: oldWorker, data: "readyok" });
  assert.equal(state.engineStatus, "loading");

  // uciok sends setoption commands + isready, keeping status loading until readyok
  handleLocalMessage({ currentTarget: worker, data: "uciok" });
  assert.equal(state.engineStatus, "loading");
  assert.ok(worker.posted.includes("isready"));
  assert.ok(worker.posted.some((c) => c.startsWith("setoption name MultiPV")));

  // readyok transitions engine to ready
  handleLocalMessage({ currentTarget: worker, data: "readyok" });
  assert.equal(state.engineStatus, "ready");
});

test("download handles cancel cleanly and uninstallEngine clears CSP/crash locks", () => {
  const sb = createTestSandbox({ pathname: "/game5555" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { registerLocalDlHandle, cancelActiveLocalDownloads } = sb.reg.require("engines/cache-download.js");
  const { uninstallEngine } = sb.reg.require("engines/loader.js");

  let aborted = false;
  registerLocalDlHandle({ abort() { aborted = true; } });
  cancelActiveLocalDownloads();
  assert.equal(aborted, true);

  state._wasmBlockedByCsp = true;
  state._cspSwitchAttempted = true;
  state._workerCrashTimes = [100, 200, 300];
  state._lobbyStandby = true;
  settings.localModelId = "sf19_lite";
  uninstallEngine();

  assert.equal(state._wasmBlockedByCsp, false);
  assert.equal(state._cspSwitchAttempted, false);
  assert.deepEqual(Array.from(state._workerCrashTimes), []);
  assert.equal(state._lobbyStandby, false);
});

test("xhrBinaryViaFetch caches CSP-blocked origins to skip repeated failing fetches", async () => {
  const sb = createTestSandbox();
  const { xhrBinaryViaFetch } = sb.reg.require("engines/cache-download.js");
  sb.setFetchHandler(() => Promise.reject(new TypeError("Failed to fetch (CSP)")));

  const err1 = await new Promise((resolve) => {
    xhrBinaryViaFetch("https://huggingface.co/test/model.onnx", () => resolve(null), resolve);
  });
  assert.ok(err1 instanceof Error);
  assert.equal(sb.getFetchCalls(), 1);

  const err2 = await new Promise((resolve) => {
    xhrBinaryViaFetch("https://huggingface.co/test/model2.onnx", () => resolve(null), resolve);
  });
  assert.match(err2.message, /CSP blocked origin/);
  // Second attempt short-circuits before calling blocked window.fetch
  assert.equal(sb.getFetchCalls(), 1);
});

test("parseClockStrMs handles sub-10s two-decimal clocks as well as mm:ss.d", () => {
  const sb = createTestSandbox();
  const { parseClockStrMs } = sb.reg.require("analysis/clocks.js");
  assert.equal(parseClockStrMs("9.42"), 9420);
  assert.equal(parseClockStrMs("0:45.5"), 45500);
  assert.equal(parseClockStrMs("1:05:00"), 3900000);
});
