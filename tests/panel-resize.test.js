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

test("computePanelResizeRect anchors opposite edges across all 4 sides, rejects corners, and clamps without shifting opposite edges", () => {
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

  const south = pr.computePanelResizeRect(start, { x: 600, y: 570 }, { x: 600, y: 650 }, "s", vp);
  assert.equal(south.top, 150);
  assert.equal(south.height, 500);

  // Corner handles are intentionally disabled.
  assert.equal(pr.computePanelResizeRect(start, { x: 400, y: 150 }, { x: 350, y: 90 }, "nw", vp), null);
  assert.equal(pr.computePanelResizeRect(start, { x: 840, y: 570 }, { x: 900, y: 650 }, "se", vp), null);

  // Min clamping preserves right/bottom anchor on west/north handles
  const shrinkW = pr.computePanelResizeRect(start, { x: 400, y: 300 }, { x: 820, y: 300 }, "w", vp);
  assert.equal(shrinkW.width, 320);
  assert.equal(shrinkW.right, 840);

  const shrinkN = pr.computePanelResizeRect(start, { x: 600, y: 150 }, { x: 600, y: 560 }, "n", vp);
  assert.equal(shrinkN.height, 300);
  assert.equal(shrinkN.bottom, 570);

  // Max clamping keeps opposite edge strictly fixed within viewport bounds
  const growE = pr.computePanelResizeRect(start, { x: 840, y: 300 }, { x: 2000, y: 300 }, "e", vp);
  assert.equal(growE.left, 400);
  assert.equal(growE.right, 1272);
  assert.equal(growE.width, 872);

  const growS = pr.computePanelResizeRect(start, { x: 600, y: 570 }, { x: 600, y: 2000 }, "s", vp);
  assert.equal(growS.top, 150);
  assert.equal(growS.bottom, 792);
  assert.equal(growS.height, 642);

  // Max limits expand cleanly to the full viewport (minus margin) on large displays.
  const largeVp = { left: 0, top: 0, width: 2560, height: 1440 };
  const limits = pr.getEffectiveLimits(largeVp);
  assert.equal(limits.maxWidth, 2544);
  assert.equal(limits.maxHeight, 1424);

  // Desktop double-column min width stays above narrowLayoutWidth (480) so it never collapses.
  const doubleLimits = pr.getProfileLimitOpts(largeVp, "double");
  assert.equal(doubleLimits.minWidth, 500);
  assert.ok(doubleLimits.minWidth > pr.PANEL_RESIZE_CONFIG.narrowLayoutWidth);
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

test("initPanelResizer wires 4 side handles, pointer drag/commit/cancel, keyboard, narrow attr, and cleanup", () => {
  const sb = createResizeSandbox({ vw: 1280, vh: 800 });
  const { state, settings } = sb.reg.require("core/state.js");
  const pr = sb.reg.require("ui/panel-resize.js");

  settings.menuPosition = "top-right";
  const panel = sb.makeEl("DIV");
  panel.dataset.mode = "puzzle";
  const resizer = pr.initPanelResizer(panel);

  assert.equal(resizer.handles.length, 4);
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
  assert.equal(panel.getAttribute("data-narrow"), "true");

  sb.emitWin("pointerup", { pointerId: 7, clientX: 684, clientY: 200 });
  assert.equal(state._panelResizeActive, false);
  assert.equal(panel.classList.contains("sf-resizing"), false);
  assert.equal(panel.getAttribute("data-narrow"), null);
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

test("auto height is preserved on horizontal drag, zero-move tap does not persist, and lostpointercapture keeps drag alive", () => {
  const sb = createResizeSandbox({ vw: 1280, vh: 800 });
  const { state, settings } = sb.reg.require("core/state.js");
  const pr = sb.reg.require("ui/panel-resize.js");

  settings.menuPosition = "top-right";
  const panel = sb.makeEl("DIV");
  panel.dataset.mode = "puzzle";
  const resizer = pr.initPanelResizer(panel);

  assert.equal(panel.style.height, "auto");
  assert.equal(panel.dataset.heightMode, "auto");
  assert.equal(panel.style.minHeight, "0px");

  const wHandle = resizer.handles.find((h) => h.dataset.resize === "w");
  panel._rect = { left: 834, top: 8, width: 438, height: 340, right: 1272, bottom: 348 };

  // Zero-movement tap/click must not freeze auto height or write storage
  wHandle.emit("pointerdown", { isPrimary: true, pointerType: "touch", button: 0, pointerId: 1, clientX: 834, clientY: 180, preventDefault() {}, stopPropagation() {} });
  sb.emitWin("pointerup", { pointerId: 1, clientX: 834, clientY: 180 });
  assert.equal(sb.gmStore.has("bot_cc_panelW_puzzle"), false);
  assert.equal(sb.gmStore.has("bot_cc_panelH_puzzle"), false);
  assert.equal(panel.style.height, "auto");

  // Horizontal drag + transient lostpointercapture must stay active and preserve auto height
  wHandle.emit("pointerdown", { isPrimary: true, pointerType: "mouse", button: 0, pointerId: 2, clientX: 834, clientY: 180, preventDefault() {}, stopPropagation() {} });
  sb.emitWin("pointermove", { pointerId: 2, pointerType: "mouse", buttons: 1, clientX: 700, clientY: 180 });
  wHandle.emit("lostpointercapture", { pointerId: 2 });
  assert.equal(state._panelResizeActive, true);
  sb.emitWin("pointerup", { pointerId: 2, clientX: 700, clientY: 180 });
  assert.equal(sb.gmStore.get("bot_cc_panelW_puzzle"), "572px");
  assert.equal(sb.gmStore.has("bot_cc_panelH_puzzle"), false);
  assert.equal(panel.style.height, "auto");

  // pointercancel reverts to startRect without persisting
  panel._rect = { left: 700, top: 8, width: 572, height: 340, right: 1272, bottom: 348 };
  wHandle.emit("pointerdown", { isPrimary: true, pointerType: "mouse", button: 0, pointerId: 3, clientX: 700, clientY: 180, preventDefault() {}, stopPropagation() {} });
  sb.emitWin("pointermove", { pointerId: 3, pointerType: "mouse", buttons: 1, clientX: 500, clientY: 180 });
  sb.emitWin("pointercancel", { pointerId: 3 });
  assert.equal(panel.style.width, "572px");
  assert.equal(sb.gmStore.get("bot_cc_panelW_puzzle"), "572px");

  // mouse pointermove with buttons === 0 commits stuck drag cleanly
  wHandle.emit("pointerdown", { isPrimary: true, pointerType: "mouse", button: 0, pointerId: 4, clientX: 700, clientY: 180, preventDefault() {}, stopPropagation() {} });
  sb.emitWin("pointermove", { pointerId: 4, pointerType: "mouse", buttons: 1, clientX: 640, clientY: 180 });
  sb.emitWin("pointermove", { pointerId: 4, pointerType: "mouse", buttons: 0, clientX: 640, clientY: 180 });
  assert.equal(state._panelResizeActive, false);
  assert.equal(sb.gmStore.get("bot_cc_panelW_puzzle"), "632px");

  resizer.destroy();
});

test("clampToViewport skips during scale animations, restores desired width, and caps mobile portrait auto maxHeight", () => {
  let vp = { width: 1280, height: 800 };
  const sb = createResizeSandbox({ vw: vp.width, vh: vp.height });
  const { settings } = sb.reg.require("core/state.js");
  const pr = sb.reg.require("ui/panel-resize.js");

  settings.menuPosition = "top-right";
  sb.gmStore.set("bot_cc_panelW_double", "560px");
  const panel = sb.makeEl("DIV");
  panel.dataset.mode = "game";
  const resizer = pr.initPanelResizer(panel, {
    getViewport: () => ({ left: 0, top: 0, width: vp.width, height: vp.height }),
    getPanelLayout: () => "double"
  });

  // Skip during transient animation so scaled getBoundingClientRect never sticks
  panel.classList.add("sf-startup-anim");
  assert.equal(resizer.clampToViewport(), null);
  panel.classList.remove("sf-startup-anim");

  // Shrink viewport to mobile portrait -> clamps width & caps auto maxHeight at 62%
  vp = { width: 390, height: 844 };
  panel._rect = { left: 712, top: 8, width: 560, height: 500, right: 1272, bottom: 508 };
  resizer.clampToViewport();
  assert.equal(panel.style.width, "374px");
  assert.equal(panel.style.height, "auto");
  assert.equal(panel.style.maxHeight, "523px");
  assert.equal(panel.getAttribute("data-narrow"), "true");

  // Widen viewport back -> restores saved 560px width
  vp = { width: 1280, height: 800 };
  resizer.clampToViewport();
  assert.equal(panel.style.width, "560px");
  assert.equal(panel.getAttribute("data-narrow"), null);

  // Pinch-zoomed visualViewport falls back to layout viewport dimensions
  const zoomedVp = pr.getViewportRect(null, {
    innerWidth: 1000,
    innerHeight: 700,
    document: { documentElement: { clientWidth: 985, clientHeight: 700 } },
    visualViewport: { width: 492, height: 350, scale: 2, offsetLeft: 100, offsetTop: 50 }
  });
  assert.equal(zoomedVp.width, 985);
  assert.equal(zoomedVp.height, 700);
  assert.equal(zoomedVp.left, 0);
  assert.equal(zoomedVp.top, 0);

  resizer.destroy();
});

test("collapsed mode keeps a fixed compact HUD, blocks resizing, and restores the expanded profile size", () => {
  const sb = createResizeSandbox({ vw: 1280, vh: 800 });
  const { state, settings } = sb.reg.require("core/state.js");
  const pr = sb.reg.require("ui/panel-resize.js");

  settings.menuPosition = "top-right";
  const panel = sb.makeEl("DIV");
  panel.dataset.mode = "puzzle";
  const resizer = pr.initPanelResizer(panel);

  // Simulate a user-selected expanded size that differs from the default.
  panel._rect = { left: 200, top: 60, width: 720, height: 640, right: 920, bottom: 700 };
  const captured = resizer.captureExpandedDimensions();
  assert.equal(captured.width, 720);
  assert.equal(captured.height, 640);
  assert.equal(typeof state._capturePanelDimensionsForCollapse, "function");

  // While collapsed, neither pointer nor keyboard input can resize the panel.
  panel.classList.add("minified");
  const eastHandle = resizer.handles.find((h) => h.dataset.resize === "e");
  eastHandle.emit("pointerdown", {
    isPrimary: true, pointerType: "mouse", button: 0, pointerId: 44,
    clientX: 920, clientY: 300,
    preventDefault() {}, stopPropagation() {}
  });
  assert.equal(Boolean(state._panelResizeActive), false);
  let keyboardPrevented = false;
  eastHandle.emit("keydown", {
    key: "ArrowRight", shiftKey: false,
    preventDefault() { keyboardPrevented = true; },
    stopPropagation() {}
  });
  assert.equal(keyboardPrevented, false);
  assert.equal(Boolean(state._panelResizeActive), false);

  // Expanding restores the captured dimensions, not the collapsed HUD size.
  panel.classList.remove("minified");
  const restored = resizer.restoreDimensions();
  assert.equal(restored.width, 720);
  assert.equal(restored.height, 640);
  assert.equal(panel.style.width, "720px");
  assert.equal(panel.style.height, "640px");

  // A collapse request also settles an active pointer resize before taking
  // its next snapshot, leaving no live pointer operation behind.
  eastHandle.emit("pointerdown", {
    isPrimary: true, pointerType: "mouse", button: 0, pointerId: 45,
    clientX: 920, clientY: 300,
    preventDefault() {}, stopPropagation() {}
  });
  assert.equal(Boolean(state._panelResizeActive), true);
  const capturedDuringResize = resizer.captureExpandedDimensions();
  assert.equal(capturedDuringResize.width, 720);
  assert.equal(capturedDuringResize.height, 640);
  assert.equal(Boolean(state._panelResizeActive), false);

  resizer.destroy();
  assert.equal(state._capturePanelDimensionsForCollapse, null);
});

test("styles.css removes native panel resize, puzzle locks, and enforces fixed minified HUD geometry", () => {
  const css = fs.readFileSync(path.join(REPO_ROOT, "src/ui/styles.css"), "utf8");
  const panelBlock = css.match(/#enginePanel\s*\{[\s\S]*?\n\}/)?.[0] || "";
  assert.match(panelBlock, /resize:\s*none;/);

  const miniBlock = css.match(/#enginePanel\.minified\s*\{[\s\S]*?\n\}/)?.[0] || "";
  assert.ok(miniBlock.length > 0);
  assert.match(miniBlock, /container-type:\s*normal\s*!important;/);
  assert.doesNotMatch(miniBlock, /^\s*width:\s*auto\b/m);
  assert.match(miniBlock, /width:\s*min\(320px,\s*calc\(100vw\s*-\s*16px\)\)\s*!important/);
  assert.match(miniBlock, /min-width:\s*min\(260px,\s*calc\(100vw\s*-\s*16px\)\)\s*!important/);
  assert.match(miniBlock, /height:\s*42px\s*!important/);
  assert.match(miniBlock, /min-height:\s*42px\s*!important/);
  assert.match(miniBlock, /max-height:\s*42px\s*!important/);

  const miniHudBlock = css.match(/#enginePanel\.minified #miniHud\s*\{[\s\S]*?\n\}/)?.[0] || "";
  assert.match(miniHudBlock, /width:\s*100%/);
  assert.match(miniHudBlock, /min-width:\s*0/);

  const disabledHandlesBlock = css.match(/#enginePanel\.minified \.sf-panel-resize-layer,[\s\S]*?\.sf-panel-resize-handle\s*\{[\s\S]*?\n\}/)?.[0] || "";
  assert.match(disabledHandlesBlock, /display:\s*none\s*!important/);
  assert.match(disabledHandlesBlock, /pointer-events:\s*none\s*!important/);

  const contentBlock = css.match(/(?:^|\n)(#panelContent\s*\{[\s\S]*?\n\})/)?.[1] || "";
  assert.match(contentBlock, /margin-right:\s*6px;/);

  const pzBlock = css.match(/#enginePanel\[data-mode="puzzle"\]\[data-layout\]:not\(\.minified\)\s*\{[\s\S]*?\n\}/)?.[0] || "";
  assert.ok(pzBlock.length > 0);
  assert.doesNotMatch(pzBlock, /width:\s*326px\s*!important/);
  assert.doesNotMatch(pzBlock, /height:\s*auto\s*!important/);
});

test("bottom-right docked panels stay pinned in live left/top coords during s/n drags and viewport clamp/restore", () => {
  let vp = { width: 1280, height: 800 };
  const sb = createResizeSandbox({ vw: vp.width, vh: vp.height });
  const { settings } = sb.reg.require("core/state.js");
  const pr = sb.reg.require("ui/panel-resize.js");

  settings.menuPosition = "bottom-right";
  sb.gmStore.set("bot_cc_panelOffsetX_bottom-right", 8);
  sb.gmStore.set("bot_cc_panelOffsetY_bottom-right", 8);
  sb.gmStore.set("bot_cc_panelW_double", "560px");

  const panel = sb.makeEl("DIV");
  panel.dataset.mode = "game";
  const resizer = pr.initPanelResizer(panel, {
    getViewport: () => ({ left: 0, top: 0, width: vp.width, height: vp.height }),
    getPanelLayout: () => "double"
  });

  // Dragging bottom edge down from mid-screen pins left/top immediately and keeps bottom:auto on release.
  panel._rect = { left: 600, top: 180, width: 560, height: 500, right: 1160, bottom: 680 };
  const sHandle = resizer.handles.find((h) => h.dataset.resize === "s");
  sHandle.emit("pointerdown", { isPrimary: true, pointerType: "mouse", button: 0, pointerId: 10, clientX: 800, clientY: 680, preventDefault() {}, stopPropagation() {} });
  assert.equal(panel.style.left, "600px");
  assert.equal(panel.style.top, "180px");
  assert.equal(panel.style.right, "auto");
  assert.equal(panel.style.bottom, "auto");
  sb.emitWin("pointermove", { pointerId: 10, pointerType: "mouse", buttons: 1, clientX: 800, clientY: 900 });
  sb.emitWin("pointerup", { pointerId: 10, clientX: 800, clientY: 900 });
  assert.equal(panel.style.top, "180px");
  assert.equal(panel.style.bottom, "auto");
  assert.equal(panel.style.height, "612px");

  // Dragging top edge down keeps bottom pinned numerically while CSS bottom stays auto.
  panel._rect = { left: 600, top: 180, width: 560, height: 612, right: 1160, bottom: 792 };
  const nHandle = resizer.handles.find((h) => h.dataset.resize === "n");
  nHandle.emit("pointerdown", { isPrimary: true, pointerType: "mouse", button: 0, pointerId: 11, clientX: 800, clientY: 180, preventDefault() {}, stopPropagation() {} });
  sb.emitWin("pointermove", { pointerId: 11, pointerType: "mouse", buttons: 1, clientX: 800, clientY: 280 });
  sb.emitWin("pointerup", { pointerId: 11, clientX: 800, clientY: 280 });
  assert.equal(panel.style.top, "280px");
  assert.equal(panel.style.bottom, "auto");
  assert.equal(panel.style.height, "512px");

  // Advance past the 400ms post-resize clamp cooldown before simulating viewport shrink/widen.
  sb.ctx.performance.now = () => 2000;
  // Viewport shrink + widen restores saved width at live left/top instead of jumping to bottom:8px.
  vp = { width: 420, height: 800 };
  panel._rect = { left: 600, top: 200, width: 560, height: 420, right: 1160, bottom: 620 };
  resizer.clampToViewport();
  assert.equal(panel.style.top, "200px");
  assert.equal(panel.style.bottom, "auto");

  vp = { width: 1280, height: 800 };
  panel._rect = { left: 8, top: 200, width: 404, height: 420, right: 412, bottom: 620 };
  resizer.clampToViewport();
  assert.equal(panel.style.width, "560px");
  assert.equal(panel.style.top, "200px");
  assert.equal(panel.style.bottom, "auto");

  resizer.destroy();
});

test("synthetic SimCursor events, non-primary releases, and unrelated buttons=0 re-entries never snap or end resizing", () => {
  const sb = createResizeSandbox({ vw: 1280, vh: 800 });
  const { RT } = sb.reg.require("core/runtime.js");
  const { state, settings } = sb.reg.require("core/state.js");
  const pr = sb.reg.require("ui/panel-resize.js");

  settings.menuPosition = "top-right";
  const panel = sb.makeEl("DIV");
  panel.dataset.mode = "game";
  const resizer = pr.initPanelResizer(panel, { getPanelLayout: () => "double" });

  // All window listeners registered by panel-resize must be tagged _sfOwn so synthetic-trust never proxies them.
  for (const ev of ["pointerdown", "keydown"]) {
    assert.ok(ev, "handle events checked via behavior");
  }
  const wHandle = resizer.handles.find((h) => h.dataset.resize === "w");
  const sHandle = resizer.handles.find((h) => h.dataset.resize === "s");
  panel._rect = { left: 712, top: 8, width: 560, height: 500, right: 1272, bottom: 508 };

  wHandle.emit("pointerdown", { isPrimary: true, pointerType: "mouse", button: 0, pointerId: 1, clientX: 712, clientY: 220, preventDefault() {}, stopPropagation() {} });
  assert.equal(state._panelResizeActive, true);
  for (const evName of ["pointermove", "pointerup", "pointercancel", "mousemove", "mouseup", "blur", "pagehide"]) {
    const fns = sb.winListeners.get(evName) || [];
    assert.ok(fns.length > 0 && fns.every((fn) => fn._sfOwn === true), `${evName} listeners must be tagged _sfOwn`);
  }

  // Grow west to 920px wide.
  sb.emitWin("pointermove", { isTrusted: true, pointerId: 1, pointerType: "mouse", buttons: 1, clientX: 352, clientY: 220 });
  assert.equal(panel.style.width, "920px");

  // Bombard with synthetic SimCursor events at a random smaller chessboard coordinate.
  sb.emitWin("pointermove", { _sfSim: true, pointerId: 1, pointerType: "mouse", buttons: 0, clientX: 640, clientY: 300 });
  sb.emitWin("mousemove", { _sfSim: true, buttons: 0, clientX: 640, clientY: 300 });
  sb.emitWin("pointermove", { isTrusted: false, pointerId: 1, pointerType: "mouse", buttons: 0, clientX: 640, clientY: 300 });
  sb.emitWin("pointerup", { _sfSim: true, pointerId: 1, button: 0, clientX: 640, clientY: 300 });
  sb.emitWin("mouseup", { _sfSim: true, button: 2, clientX: 640, clientY: 300 });
  sb.emitWin("pointercancel", { _sfSim: true, pointerId: 1 });
  RT.syntheticActive = true;
  sb.emitWin("pointerup", { isTrusted: true, pointerId: 1, button: 0, clientX: 640, clientY: 300 });
  RT.syntheticActive = false;
  // Real right-click release while dragging must also be ignored.
  sb.emitWin("pointerup", { isTrusted: true, pointerId: 1, button: 2, clientX: 640, clientY: 300 });
  sb.emitWin("mouseup", { isTrusted: true, button: 2, clientX: 640, clientY: 300 });

  assert.equal(state._panelResizeActive, true, "synthetic/non-left events must never terminate active resize");
  assert.equal(panel.style.width, "920px", "panel width must not snap to synthetic coordinates");

  // Real pointermove with buttons === 0 at a different re-entry coordinate commits the last dragged width (920px).
  sb.emitWin("pointermove", { isTrusted: true, pointerId: 1, pointerType: "mouse", buttons: 0, clientX: 680, clientY: 220 });
  assert.equal(state._panelResizeActive, false);
  assert.equal(panel.style.width, "920px");
  assert.equal(sb.gmStore.get("bot_cc_panelW_double"), "920px");

  // Verify south resize is equally immune to synthetic board mouseup/mousemove.
  panel._rect = { left: 352, top: 8, width: 920, height: 500, right: 1272, bottom: 508 };
  sHandle.emit("pointerdown", { isPrimary: true, pointerType: "mouse", button: 0, pointerId: 1, clientX: 600, clientY: 508, preventDefault() {}, stopPropagation() {} });
  sb.emitWin("pointermove", { isTrusted: true, pointerId: 1, pointerType: "mouse", buttons: 1, clientX: 600, clientY: 750 });
  assert.equal(panel.style.height, "742px");
  sb.emitWin("mousemove", { _sfSim: true, buttons: 0, clientX: 400, clientY: 320 });
  sb.emitWin("pointerup", { _sfSim: true, pointerId: 1, button: 0, clientX: 400, clientY: 320 });
  assert.equal(state._panelResizeActive, true);
  assert.equal(panel.style.height, "742px");
  sb.emitWin("pointerup", { isTrusted: true, pointerId: 1, button: 0, clientX: 600, clientY: 750 });
  assert.equal(panel.style.height, "742px");
  assert.equal(sb.gmStore.get("bot_cc_panelH_double"), "742px");

  resizer.destroy();
});