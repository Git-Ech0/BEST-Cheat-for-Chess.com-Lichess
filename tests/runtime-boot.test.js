const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const REPO_ROOT = path.resolve(__dirname, "..");

function createMockDom() {
  const byId = new Map();
  const makeEl = (tag) => {
    const attrs = new Map();
    const classes = new Set();
    const styleStore = {};
    const style = new Proxy(styleStore, {
      set(t, p, v) {
        t[p] = v;
        return true;
      },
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
        // Index all id="..." attributes inside HTML string so shadow.getElementById works realistically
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
  return { document, makeEl, byId };
}

test("All 12 dist chunks and userscript bootstrap cleanly in exact @require order", async () => {
  const { CHUNKS } = await import("../scripts/build.mjs");
  const { document } = createMockDom();
  const gmStore = new Map();
  const lsStore = new Map();
  const intervals = [];
  const timeouts = [];

  class MockWebSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 1;
    }
    addEventListener() {}
    send() {}
    close() {}
  }

  class MockEventTarget {}
  MockEventTarget.prototype.addEventListener = function () {};
  MockEventTarget.prototype.removeEventListener = function () {};

  class MockElement extends MockEventTarget {}
  MockElement.prototype.setPointerCapture = function () {};
  MockElement.prototype.releasePointerCapture = function () {};

  const sandbox = {
    console,
    Math, Date, JSON, Number, String, Boolean, Array, Object, Set, Map, WeakSet, WeakMap,
    Promise, RegExp, Error, TypeError, Uint8Array, ArrayBuffer, DataView, TextEncoder, TextDecoder,
    Blob, URL, Proxy, Reflect, parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    document,
    location: {
      hostname: "lichess.org",
      pathname: "/abc12345",
      href: "https://lichess.org/abc12345",
      origin: "https://lichess.org"
    },
    navigator: { userAgent: "Mozilla/5.0", hardwareConcurrency: 8, deviceMemory: 8 },
    performance: { now: () => 1000 },
    innerWidth: 1920,
    innerHeight: 1080,
    visualViewport: { width: 1920, height: 1080, addEventListener() {} },
    WebSocket: MockWebSocket,
    EventTarget: MockEventTarget,
    Element: MockElement,
    XMLHttpRequest: class { open() {} send() {} addEventListener() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    Worker: class { postMessage() {} terminate() {} addEventListener() {} },
    fetch: async () => ({ ok: false, status: 404 }),
    requestAnimationFrame: (cb) => { timeouts.push(cb); return timeouts.length; },
    cancelAnimationFrame: () => {},
    getComputedStyle: () => ({ position: "static", display: "block" }),
    matchMedia: () => ({ matches: false }),
    localStorage: {
      getItem: (k) => (lsStore.has(k) ? lsStore.get(k) : null),
      setItem: (k, v) => lsStore.set(k, String(v)),
      removeItem: (k) => lsStore.delete(k)
    },
    indexedDB: {
      open: () => {
        const req = { result: null, onupgradeneeded: null, onsuccess: null, onerror: null };
        return req;
      }
    },
    setTimeout: (fn, ms) => { timeouts.push({ fn, ms }); return timeouts.length; },
    clearTimeout: () => {},
    setInterval: (fn, ms) => { intervals.push({ fn, ms }); return intervals.length; },
    clearInterval: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    GM_info: { script: { version: "17.6.0" } },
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

  const ctx = vm.createContext(sandbox);

  for (const chunk of CHUNKS) {
    const code = fs.readFileSync(path.join(REPO_ROOT, "dist", chunk.file), "utf8");
    vm.runInContext(code, ctx, { filename: chunk.file });
  }

  // Execute the GreasyFork userscript body
  const userJs = fs.readFileSync(path.join(REPO_ROOT, "userscript", "best-cheat.user.js"), "utf8");
  vm.runInContext(userJs, ctx, { filename: "best-cheat.user.js" });

  const reg = ctx.__BEST_CHESS_MODULES__;
  assert.ok(reg, "__BEST_CHESS_MODULES__ should exist");

  // Verify WebSocket was wrapped synchronously at document-start
  const ws = new ctx.WebSocket("wss://socket.lichess.org/play/test123/v6");
  assert.equal(reg.require("hooks/ws-capture.js")._wsState.liveWs, ws);

  // Verify createUI, applyLanguage, updateUI, syncAllUI, mainLoop all run cleanly
  const { createUI } = reg.require("ui/create-ui.js");
  const { updateUI, syncAllUI } = reg.require("ui/update-ui.js");
  const { applyLanguage, t } = reg.require("i18n/index.js");
  const { mainLoop } = reg.require("main/tick-loop.js");
  const { state } = reg.require("core/state.js");

  createUI();
  assert.ok(state.ui.panel, "Panel should be mounted after createUI()");
  assert.ok(state.shadow, "Closed shadow root should be created");

  syncAllUI();
  updateUI();
  applyLanguage("fr");
  assert.equal(t("cloud"), "Cloud");
  applyLanguage("en");
  assert.equal(t("readyLbl"), "Ready");
  mainLoop();
  assert.ok(intervals.length >= 1, "mainLoop interval should be registered");
});

test("Dev hot-reload bundle executes cleanly after 01-core.js and 02-hooks.js", async () => {
  const { buildAll } = await import("../scripts/build.mjs");
  const { outputs, devHotBundle } = buildAll({ write: false });
  const { document } = createMockDom();
  const gmStore = new Map();
  const sandbox = {
    console,
    Math, Date, JSON, Number, String, Boolean, Array, Object, Set, Map, WeakSet, WeakMap,
    Promise, RegExp, Error, TypeError, Uint8Array, ArrayBuffer, DataView, TextEncoder, TextDecoder,
    Blob, URL, Proxy, Reflect, parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    document,
    location: { hostname: "www.chess.com", pathname: "/play/online", href: "https://www.chess.com/play/online", origin: "https://www.chess.com" },
    navigator: { userAgent: "Mozilla/5.0", hardwareConcurrency: 8, deviceMemory: 8 },
    performance: { now: () => 1000 },
    innerWidth: 1920,
    innerHeight: 1080,
    visualViewport: { width: 1920, height: 1080, addEventListener() {} },
    WebSocket: class { constructor(u) { this.url = u; this.readyState = 1; } addEventListener() {} send() {} close() {} },
    EventTarget: class { addEventListener() {} removeEventListener() {} },
    Element: class { addEventListener() {} removeEventListener() {} setPointerCapture() {} releasePointerCapture() {} },
    XMLHttpRequest: class { open() {} send() {} addEventListener() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    Worker: class { postMessage() {} terminate() {} addEventListener() {} },
    fetch: async () => ({ ok: false, status: 404 }),
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    getComputedStyle: () => ({ position: "static", display: "block" }),
    matchMedia: () => ({ matches: false }),
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    indexedDB: { open: () => ({}) },
    setTimeout: () => 1,
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    GM_info: { script: { version: "17.6.0-dev" } },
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

  const ctx = vm.createContext(sandbox);
  vm.runInContext(outputs.get("01-core.js"), ctx, { filename: "01-core.js" });
  vm.runInContext(outputs.get("02-hooks.js"), ctx, { filename: "02-hooks.js" });
  vm.runInContext(devHotBundle, ctx, { filename: "dev-bundle.js" });

  const reg = ctx.__BEST_CHESS_MODULES__;
  assert.ok(reg.has("main/bootstrap.js"));
  reg.require("ui/create-ui.js").createUI();
  assert.ok(reg.require("core/state.js").state.ui.panel);
});
