const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const REPO_ROOT = path.resolve(__dirname, "..");

function createResizeSandbox({ vw = 1280, vh = 800, pathname = "/puzzles/rated" } = {}) {
  const gmStore = new Map();
  const lsStore = new Map();
  const winListeners = new Map();
  const vvListeners = new Map();

  const addL = (map, ev, fn) => {
    if (!map.has(ev)) map.set(ev, []);
    map.get(ev).push(fn);
  };
  const remL = (map, ev, fn) => {
    const arr = map.get(ev);
    if (!arr) return;
    const idx = arr.indexOf(fn);
    if (idx !== -1) arr.splice(idx, 1);
  };
  const emit = (map, ev, payload) => {
    for (const fn of [...(map.get(ev) || [])]) fn(payload);
  };

  function makeEl(tag = "DIV") {
    const attrs = new Map();
    const classes = new Set();
    const listeners = new Map();
    const style = {};
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      style,
      dataset: {},
      children,
      parentNode: null,
      title: "",
      type: "",
      className: "",
      _rect: { left: 400, top: 100, width: 438, height: 500, right: 838, bottom: 600 },
      classList: {
        add: (...cs) => cs.forEach((c) => classes.add(c)),
        remove: (...cs) => cs.forEach((c) => classes.delete(c)),
        contains: (c) => classes.has(c)
      },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(c) { children.push(c); c.parentNode = el; return c; },
      remove() {
        if (el.parentNode) {
          const i = el.parentNode.children.indexOf(el);
          if (i !== -1) el.parentNode.children.splice(i, 1);
          el.parentNode = null;
        }
      },
      querySelector(sel) {
        if (sel === ".sf-panel-resize-layer") return children.find((c) => c.className === "sf-panel-resize-layer") || null;
        return null;
      },
      querySelectorAll(sel) {
        if (sel === ".sf-panel-resize-handle") return children.filter((c) => c.className === "sf-panel-resize-handle");
        return [];
      },
      addEventListener(ev, fn) { addL(listeners, ev, fn); },
      removeEventListener(ev, fn) { remL(listeners, ev, fn); },
      emit(ev, payload) { emit(listeners, ev, payload); },
      setPointerCapture() {},
      releasePointerCapture() {},
      getBoundingClientRect() { return { ...el._rect }; }
    };
    return el;
  }

  const document = {
    createElement: (t) => makeEl(t),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {}
  };

  const visualViewport = {
    width: vw,
    height: vh,
    offsetLeft: 0,
    offsetTop: 0,
    addEventListener: (ev, fn) => addL(vvListeners, ev, fn),
    removeEventListener: (ev, fn) => remL(vvListeners, ev, fn)
  };

  const sandbox = {
    console,
    Math, Date, JSON, Number, String, Boolean, Array, Object, Set, Map, WeakSet, WeakMap,
    Promise, RegExp, Error, TypeError, URL, Uint8Array, ArrayBuffer, DataView, TextEncoder, TextDecoder,
    Blob, Proxy, Reflect, parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    document,
    location: { hostname: "www.chess.com", pathname, href: `https://www.chess.com${pathname}`, origin: "https://www.chess.com" },
    navigator: { userAgent: "Mozilla/5.0" },
    performance: { now: () => 1000 },
    innerWidth: vw,
    innerHeight: vh,
    visualViewport,
    WebSocket: class { addEventListener() {} send() {} close() {} },
    EventTarget: class { addEventListener() {} removeEventListener() {} },
    Element: class { addEventListener() {} removeEventListener() {} setPointerCapture() {} releasePointerCapture() {} },
    XMLHttpRequest: class { open() {} send() {} addEventListener() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    Worker: class { postMessage() {} terminate() {} addEventListener() {} },
    fetch: async () => ({ ok: false, status: 404 }),
    requestAnimationFrame: (cb) => { cb(Date.now()); return 1; },
    cancelAnimationFrame: () => {},
    getComputedStyle: () => ({ position: "static", display: "block" }),
    matchMedia: () => ({ matches: false }),
    localStorage: {
      getItem: (k) => (lsStore.has(k) ? lsStore.get(k) : null),
      setItem: (k, v) => lsStore.set(k, String(v)),
      removeItem: (k) => lsStore.delete(k)
    },
    indexedDB: { open: () => ({}) },
    setTimeout: () => 1,
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    addEventListener: (ev, fn) => addL(winListeners, ev, fn),
    removeEventListener: (ev, fn) => remL(winListeners, ev, fn),
    GM_info: { script: { version: "17.6.7" } },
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
  const { buildAll } = require("../scripts/build.mjs");
  const { outputs } = buildAll({ write: false, includeDevBundle: false });
  for (const [file, code] of outputs) {
    vm.runInContext(code, ctx, { filename: file });
  }

  return {
    ctx,
    reg: ctx.__BEST_CHESS_MODULES__,
    gmStore,
    lsStore,
    makeEl,
    winListeners,
    emitWin: (ev, payload) => emit(winListeners, ev, payload)
  };
}

test("computePanelResizeRect anchors opposite edges across all 8 directions and clamps min/max", () => {
  const sb = createResizeSandbox();
  const pr = sb.reg.require("ui/panel-resize.js");
  const vp = { left: 0, top: 0, width: 1280, height: 800 };
  const start = { left: 400, top: 150, width: 440, height: 420, right: 840, bottom: 570 };

  const east = pr.computePanelResizeRect(start, { x: 840, y: 300 }, { x: 920, y: 300 }, "e", vp);
  assert.equal(east.left, 400);
  assert.equal(east.width, 520);

  const west = pr.computePanelResizeRect(start, { x: 400, y: 300 }, { x: 340, y: 300 }, "w", vp);
  assert.equal(west.right, 840);
  assert.equal(west.left, 340);
  assert.equal(west.width, 500);

  const north = pr.computePanelResizeRect(start, { x: 600, y: 150 }, { x: 600, y: 100 }, "n", vp);
  assert.equal(north.bottom, 570);
  assert.equal(north.top, 100);
  assert.equal(north.height, 470);

  const nw = pr.computePanelResizeRect(start, { x: 400, y: 150 }, { x: 350, y: 90 }, "nw", vp);
  assert.equal(nw.right, 840);
  assert.equal(nw.bottom, 570);
  assert.equal(nw.width, 490);
  assert.equal(nw.height, 480);

  // Min clamping preserves right/bottom anchor on west/north handles
  const shrinkW = pr.computePanelResizeRect(start, { x: 400, y: 300 }, { x: 820, y: 300 }, "w", vp);
  assert.equal(shrinkW.width, 320);
  assert.equal(shrinkW.right, 840);

  const shrinkN = pr.computePanelResizeRect(start, { x: 600, y: 150 }, { x: 600, y: 560 }, "n", vp);
  assert.equal(shrinkN.height, 300);
  assert.equal(shrinkN.bottom, 570);

  // Max clamping caps at 960x1000 / viewport bounds and shifts left/top to stay within margins
  const growSE = pr.computePanelResizeRect(start, { x: 840, y: 570 }, { x: 2000, y: 2000 }, "se", vp);
  assert.equal(growSE.width, 960);
  assert.equal(growSE.left, 312);
  assert.equal(growSE.height, 784);
  assert.equal(growSE.top, 8);
});

test("computeKeyboardResizeRect handles Arrow keys and Shift step multiplier", () => {
  const sb = createResizeSandbox();
  const pr = sb.reg.require("ui/panel-resize.js");
  const vp = { left: 0, top: 0, width: 1280, height: 800 };
  const start = { left: 400, top: 150, width: 440, height: 420, right: 840, bottom: 570 };

  const stepE = pr.computeKeyboardResizeRect(start, "e", "ArrowRight", false, vp);
  assert.equal(stepE.width, 452);

  const shiftS = pr.computeKeyboardResizeRect(start, "s", "ArrowDown", true, vp);
  assert.equal(shiftS.height, 460);

  assert.equal(pr.computeKeyboardResizeRect(start, "e", "ArrowUp", false, vp), null);
  assert.equal(pr.computeKeyboardResizeRect(start, "s", "ArrowLeft", false, vp), null);
});

test("parseStoredDimension rejects invalid values and resolveStoredPanelDimensions clamps to viewport", () => {
  const sb = createResizeSandbox();
  const pr = sb.reg.require("ui/panel-resize.js");

  assert.equal(pr.parseStoredDimension("450px"), 450);
  assert.equal(pr.parseStoredDimension(520.6), 521);
  assert.equal(pr.parseStoredDimension("auto"), null);
  assert.equal(pr.parseStoredDimension(-10), null);
  assert.equal(pr.parseStoredDimension(99999), null);
  assert.equal(pr.parseStoredDimension(false), null);

  const tinyVp = { left: 0, top: 0, width: 300, height: 280 };
  const dims = pr.resolveStoredPanelDimensions("puzzle", "cc", tinyVp, (k) => k.includes("panelW") ? "800px" : "900px");
  assert.equal(dims.width, 284);
  assert.equal(dims.height, 264);
});

test("initPanelResizer wires 8 handles, pointer drag/commit/cancel, keyboard, narrow attr, and cleanup", () => {
  const sb = createResizeSandbox({ vw: 1280, vh: 800 });
  const { state, settings } = sb.reg.require("core/state.js");
  const pr = sb.reg.require("ui/panel-resize.js");

  settings.menuPosition = "top-right";
  const panel = sb.makeEl("DIV");
  panel.dataset.mode = "puzzle";
  const resizer = pr.initPanelResizer(panel);

  assert.equal(resizer.handles.length, 8);
  assert.equal(panel.getAttribute("data-narrow"), "true"); // default puzzle width 438 <= 480

  const wHandle = resizer.handles.find((h) => h.dataset.resize === "w");
  assert.ok(wHandle);

  panel._rect = { left: 834, top: 8, width: 438, height: 624, right: 1272, bottom: 632 };
  wHandle.emit("pointerdown", { isPrimary: true, pointerType: "mouse", button: 0, pointerId: 7, clientX: 834, clientY: 200, preventDefault() {}, stopPropagation() {} });
  assert.equal(state._panelResizeActive, true);
  assert.equal(panel.classList.contains("sf-resizing"), true);
  assert.equal(typeof state._activePanelResizeCancel, "function");

  sb.emitWin("pointermove", { pointerId: 7, clientX: 684, clientY: 200 });
  assert.equal(panel.style.width, "588px");
  assert.equal(panel.getAttribute("data-narrow"), null);

  sb.emitWin("pointerup", { pointerId: 7, clientX: 684, clientY: 200 });
  assert.equal(state._panelResizeActive, false);
  assert.equal(panel.classList.contains("sf-resizing"), false);
  assert.equal(sb.gmStore.get("bot_cc_panelW_puzzle"), "588px");

  // Cancel resets active state and removes listeners
  wHandle.emit("pointerdown", { isPrimary: true, pointerType: "mouse", button: 0, pointerId: 8, clientX: 684, clientY: 200, preventDefault() {}, stopPropagation() {} });
  assert.equal(state._panelResizeActive, true);
  sb.emitWin("pointercancel", { pointerId: 8 });
  assert.equal(state._panelResizeActive, false);

  resizer.destroy();
  assert.equal(state._destroyPanelResizer, null);
  assert.equal(state._restorePanelDimensions, null);
  assert.equal(panel.querySelector(".sf-panel-resize-layer"), null);
});

test("styles.css removes native panel resize and puzzle width/height locks", () => {
  const css = fs.readFileSync(path.join(REPO_ROOT, "src/ui/styles.css"), "utf8");
  const panelBlock = css.match(/#enginePanel\s*\{[\s\S]*?\n\}/)?.[0] || "";
  assert.match(panelBlock, /resize:\s*none;/);

  const pzBlock = css.match(/#enginePanel\[data-mode="puzzle"\]\[data-layout\]:not\(\.minified\)\s*\{[\s\S]*?\n\}/)?.[0] || "";
  assert.ok(pzBlock.length > 0);
  assert.doesNotMatch(pzBlock, /width:\s*326px\s*!important/);
  assert.doesNotMatch(pzBlock, /height:\s*auto\s*!important/);
});