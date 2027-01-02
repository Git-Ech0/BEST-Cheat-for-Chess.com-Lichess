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
      hostname: opts.hostname || "lichess.org",
      pathname: opts.pathname || "/abc12345",
      href: `https://${opts.hostname || "lichess.org"}${opts.pathname || "/abc12345"}`,
      origin: `https://${opts.hostname || "lichess.org"}`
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
    indexedDB: opts.indexedDB || {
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
    GM_xmlhttpRequest: opts.gmXmlhttpRequest || ((reqOpts) => {
      const handle = { aborted: false, opts: reqOpts, abort() { handle.aborted = true; } };
      gmRequests.push(handle);
      return handle;
    })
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

test("getCdnMirrorUrls avoids broken 403 jsDelivr SF19 and prefers fast mirrors", () => {
  const sb = createTestSandbox();
  const { getCdnMirrorUrls } = sb.reg.require("engines/cache-download.js");
  const sf19Mirrors = getCdnMirrorUrls("https://unpkg.com/stockfish@19.0.1/bin/stockfish-19-single.wasm");
  assert.equal(sf19Mirrors[0], "https://github.com/nmrugg/stockfish.js/releases/download/v19.0.1/stockfish-19-single.wasm");
  assert.ok(!sf19Mirrors.some((u) => u.includes("cdn.jsdelivr.net/npm/stockfish@19.")));

  const maia5Mirrors = getCdnMirrorUrls("https://huggingface.co/cemoss17/maia3-onnx/resolve/main/maia3_5m.onnx");
  assert.equal(maia5Mirrors[0], "https://cdn.jsdelivr.net/npm/maia3-js@0.2.0/models/maia3_5m.onnx");
});

test("xhrBinary uses GM_xmlhttpRequest without touching CSP-blocked fetch and deduplicates parallel callers", async () => {
  const payload = new Uint8Array(200 * 1024);
  payload.set([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00], 0);
  for (let i = 8; i < payload.length; i++) payload[i] = i & 0xff;

  let gmCallCount = 0;
  const sb = createTestSandbox({
    gmXmlhttpRequest: (reqOpts) => {
      gmCallCount++;
      const rangeHdr = reqOpts.headers?.Range || reqOpts.headers?.range || "";
      const m = rangeHdr.match(/^bytes=(\d+)-(\d+)$/);
      setTimeout(() => {
        if (m) {
          const s = parseInt(m[1], 10);
          const e = Math.min(payload.length - 1, parseInt(m[2], 10));
          const slice = payload.slice(s, e + 1);
          reqOpts.onload?.({
            status: 206,
            response: slice.buffer,
            responseHeaders: `content-range: bytes ${s}-${e}/${payload.length}`
          });
        } else {
          reqOpts.onload?.({
            status: 200,
            response: payload.slice().buffer,
            responseHeaders: `content-length: ${payload.length}`
          });
        }
      }, 0);
      return { abort() {} };
    }
  });
  sb.setFetchHandler(() => Promise.reject(new TypeError("Blocked by CSP")));

  const { xhrBinary } = sb.reg.require("engines/cache-download.js");
  const testUrl = "https://github.com/nmrugg/stockfish.js/releases/download/v19.0.1/stockfish-19-single.wasm";

  const [b1, b2] = await Promise.all([
    new Promise((res, rej) => xhrBinary(testUrl, res, rej, null, [], { approxBytes: 5000000 })),
    new Promise((res, rej) => xhrBinary(testUrl, res, rej, null, [], { approxBytes: 5000000 }))
  ]);

  assert.equal(sb.getFetchCalls(), 0, "Should not invoke page fetch when GM_xmlhttpRequest exists");
  assert.equal(gmCallCount, 2, "Probe + 1 remainder chunk shared by both callers (2 requests, not 4)");
  assert.equal(b1.byteLength, payload.length);
  assert.deepEqual(Array.from(b1.slice(0, 16)), Array.from(payload.slice(0, 16)));
  assert.equal(b2.byteLength, payload.length);
});

test("Lichess homepage caches Maia-3 instead of skipping, and live games avoid thinking/grader race while downloading", () => {
  const idbData = new Map();
  const mockIdb = {
    open: () => {
      const db = {
        objectStoreNames: { contains: () => true },
        createObjectStore: () => ({}),
        transaction: () => ({
          objectStore: () => ({
            get: (k) => {
              const req = { result: idbData.get(k) ?? null, onsuccess: null, onerror: null };
              queueMicrotask(() => req.onsuccess?.({ target: { result: req.result } }));
              return req;
            },
            put: (v, k) => { idbData.set(k, v); return {}; },
            delete: (k) => { idbData.delete(k); return {}; }
          }),
          oncomplete: null,
          onerror: null
        })
      };
      const req = { onupgradeneeded: null, onsuccess: null, onerror: null };
      queueMicrotask(() => req.onsuccess?.({ target: { result: db } }));
      return req;
    }
  };

  // Part 1: Lichess homepage ("/") with uncached maia3_5m should actually enter downloading state
  const sbHome = createTestSandbox({ pathname: "/", indexedDB: mockIdb });
  const homeState = sbHome.reg.require("core/state.js").state;
  const homeSettings = sbHome.reg.require("core/state.js").settings;
  const { loadLocalEngine } = sbHome.reg.require("engines/loader.js");

  homeSettings.engineMode = "local";
  homeSettings.localModelId = "maia3_5m";
  loadLocalEngine(false);

  return new Promise((resolve) => setTimeout(resolve, 10)).then(() => {
    assert.equal(homeState._lobbyStandby, false);
    assert.equal(homeState.engineStatus, "loading");
    assert.ok(sbHome.gmRequests.length > 0, "Maia-3 should begin downloading on Lichess homepage when uncached");

    // Part 2: Live game while primary engine is downloading defers grader and keeps isThinking = false
    const sbGame = createTestSandbox({ pathname: "/game7777" });
    const gState = sbGame.reg.require("core/state.js").state;
    const gSettings = sbGame.reg.require("core/state.js").settings;
    const { analyzeLocal } = sbGame.reg.require("analysis/local-analyze.js");
    const { initGraderEngine } = sbGame.reg.require("engines/grader.js");
    const { createUI } = sbGame.reg.require("ui/create-ui.js");

    gSettings.engineMode = "local";
    gSettings.moveGrading = true;
    gState.engineStatus = "loading";
    gState.engineLoadingInProgress = true;
    gState.isThinking = true;

    analyzeLocal("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1", 18);
    assert.equal(gState.isThinking, false);
    assert.equal(gState.pendingFen, "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1");

    initGraderEngine();
    assert.equal(gState.graderLoading, false, "Grader should defer while primary engine is downloading");

    // Part 3: Cancel cleanly resets status, progress, and hero state
    createUI();
    const { cancelLocalDownload } = sbGame.reg.require("engines/loader.js");
    cancelLocalDownload();
    assert.equal(gState.engineStatus, "not_installed");
    assert.equal(gState.engineLoadingInProgress, false);
    assert.match(gState.lastLiveResult, /Install Cancelled/);
  });
});

test("Maia request IDs keep foreground results independent of background requests and late errors", async () => {
  const sb = createTestSandbox({ pathname: "/game7777" });
  const { state, settings } = sb.reg.require("core/state.js");
  settings.engineMode = "local";
  settings.localModelId = "maia3_5m";
  settings.humanMode = false;
  const { analyzeLocal, handleLocalMessage } = sb.reg.require("analysis/local-analyze.js");
  const { probeMaiaPrecompute } = sb.reg.require("automation/precompute.js");
  const sent = [];
  state.localEngine = { postMessage: message => sent.push(message) };
  state.engineStatus = "ready";
  state._precomputeGen = 1;
  const fen = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
  state.lastSentFEN = fen;
  state.isThinking = true;
  analyzeLocal(fen, 1);
  const primary = sent.at(-1).reqId;
  const background = probeMaiaPrecompute(fen, 1);
  const secondary = sent.at(-1).reqId;
  assert.notEqual(primary, secondary);
  assert.equal(state._maiaReqId, primary);
  handleLocalMessage({ data: { type: "error", reqId: secondary } });
  assert.equal(await background, null);
  assert.equal(state.isThinking, true);
  // A stale error must not clear an unrelated active request.
  handleLocalMessage({ data: { type: "error", reqId: secondary } });
  assert.equal(state.isThinking, true);
  handleLocalMessage({ data: { type: "result", reqId: primary, result: {} } });
  assert.equal(state.isThinking, false);
  assert.equal(state._maiaReqId, null);
});

test("Maia accepts complete matching UCI history even after the rolling FEN cache drops the start", () => {
  const sb = createTestSandbox({ pathname: "/game7777" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { ChessMini } = sb.reg.require("chess/chess-mini.js");
  const { analyzeLocal } = sb.reg.require("analysis/local-analyze.js");
  settings.engineMode = "local";
  settings.localModelId = "maia3_5m";
  settings.humanMode = false;
  const sent = [];
  state.localEngine = { postMessage: message => sent.push(message) };
  state.engineStatus = "ready";
  const moves = ["e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "a7a6", "b5a4", "g8f6", "e1g1", "f8e7", "f1e1", "b7b5"];
  const board = new ChessMini();
  const positions = [board.fen()];
  for (const move of moves) {
    assert.ok(board.moveUCI(move));
    positions.push(board.fen());
  }
  state.uciHistory = moves;
  state.uciHistoryValid = true;
  state.fenHistory = positions.slice(-10);
  analyzeLocal(board.fen(), 1);
  assert.deepEqual(Array.from(sent.at(-1).priorMoves), moves);
  // A different position must never be given the previous game's moves.
  state.uciHistory = [...moves.slice(0, -1), "d7d6"];
  analyzeLocal(board.fen(), 1);
  assert.equal(sent.at(-1).priorMoves, null);
  state.uciHistory = moves.slice(1);
  analyzeLocal(board.fen(), 1);
  assert.equal(sent.at(-1).priorMoves, null);
});

test("Draw action requires a known current-position evaluation and ignores historical positions", () => {
  const sb = createTestSandbox({ pathname: "/game7777" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { getLatestEvalForYou } = sb.reg.require("analysis/human-gradient.js");
  const src = fs.readFileSync(path.join(REPO_ROOT, "src/automation/game-transitions.js"), "utf8");
  const drawSrc = src.slice(src.indexOf("function checkAutoDraw"), src.indexOf("Object.assign(exports"));
  const fen = "4k3/8/8/8/8/8/4Q3/4K3 w - - 0 40";
  const staleFen = "4k3/8/8/8/8/8/4Q3/4K3 b - - 0 39";
  let clicks = 0;
  let now = 2000;
  const document = { querySelector: () => ({ disabled: false, click: () => clicks++ }), querySelectorAll: () => [] };
  settings.autoDrawEnabled = true;
  state.playingAs = 1;
  state.lastOurPostMoveFen = staleFen;
  state.gradeSnapshots = { [staleFen]: { evalWhite: 0 } };
  state.lastExpectedWhiteCp = 0;
  const check = new Function("settings", "state", "document", "performance", "isPuzzlePage", "isMultiplayerMode", "isLiveGameActive", "isCgSite", "getLatestEvalForYou", drawSrc + "\nreturn checkAutoDraw;")(
    settings, state, document, { now: () => now += 2000 }, () => false, () => true, () => true, () => true, getLatestEvalForYou);
  assert.equal(getLatestEvalForYou(fen, { requireCurrent: true }), null);
  check(fen);
  assert.equal(clicks, 0);
  state.gradeSnapshots[fen] = { evalWhite: 0 };
  state.isBrowsingHistory = true;
  check(fen);
  assert.equal(clicks, 0);
  state.isBrowsingHistory = false;
  check(fen);
  assert.equal(clicks, 1);
});

test("Auto-Skill permits a collapsed Elo range in both normalization and controls", () => {
  const sb = createTestSandbox({ pathname: "/game7777" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { getAutoSkillRange, computeAutoSkillElo } = sb.reg.require("analysis/human-gradient.js");
  settings.engineMode = "local";
  settings.localModelId = "maia3_5m";
  settings.autoSkillMin = 2550;
  settings.autoSkillAvg = settings.autoSkillMax = 2600;
  const { createUI } = sb.reg.require("ui/create-ui.js");
  createUI();
  assert.equal(Number(state.ui.inpAutoSkillMin.max), 2600);
  state.ui.inpAutoSkillMin.onchange({ target: { value: "2600" } });
  assert.equal(settings.autoSkillMin, 2600);
  assert.equal(settings.autoSkillAvg, 2600);
  assert.equal(settings.autoSkillMax, 2600);
  for (const ev of [-7, -1.5, 0, 3, 7, NaN]) assert.equal(computeAutoSkillElo(ev), 2600);
  state.ui.inpAutoSkillMin.onchange({ target: { value: "600" } });
  state.ui.inpAutoSkillMax.onchange({ target: { value: "600" } });
  assert.equal(computeAutoSkillElo(3), 600);
  state.ui.inpAutoSkillMax.onchange({ target: { value: "2600" } });
  state.ui.inpAutoSkillAvg.onchange({ target: { value: "1600" } });
  const range = getAutoSkillRange();
  assert.equal(range.minE, 600);
  assert.equal(range.maxE, 2600);
  assert.equal(computeAutoSkillElo(0), 1600);
});

test("Maia zero temperature and top-p sampling do not silently discard a model-ranked retreat", () => {
  const sb = createTestSandbox({ pathname: "/game7777" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { handleLocalMessage } = sb.reg.require("analysis/local-analyze.js");
  const dispatch = sb.reg.require("analysis/dispatch.js");
  const observed = [];
  dispatch.processBestMove = move => observed.push(move);
  settings.engineMode = "local";
  settings.localModelId = "maia3_5m";
  settings.moveGrading = false;
  settings.humanMode = false;
  settings.localMaiaTopP = 0.5;
  state.lastSentFEN = "rnbqkbnr/pppp1ppp/8/4p3/8/5N2/PPPPPPPP/RNBQKB1R w KQkq - 0 2";
  state._maiaSentFen = state.lastSentFEN;
  state.lastOurFrom = "g1";
  state.lastOurTo = "f3";
  state.recentOurUcis = ["g1f3"];
  const result = { winProbability: 0.5, bestMove: "f3g1", candidates: [
    { uci: "f3g1", probability: 0.6 }, { uci: "e2e4", probability: 0.4 }
  ] };
  for (const temperature of [0, 0.7]) {
    settings.localMaiaTemp = temperature;
    state._maiaReqId = 1;
    handleLocalMessage({ data: { type: "result", reqId: 1, result } });
  }
  assert.deepEqual(observed, ["f3g1", "f3g1"]);
});

test("Clock snapshots preserve true zero and never carry across different positions", () => {
  const sb = createTestSandbox({ pathname: "/game7777" });
  sb.document.querySelector = selector => selector.includes("main.round") ? sb.makeEl("div") : null;
  const { state } = sb.reg.require("core/state.js");
  const { _wsState } = sb.reg.require("hooks/ws-capture.js");
  const { parseClockStrMs, getClockTimesMs, readRawClocks } = sb.reg.require("analysis/clocks.js");
  assert.equal(parseClockStrMs("0:00"), 0);
  assert.equal(parseClockStrMs("0.04"), 40);
  const fen = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
  const nextFen = "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2";
  state._lastValidClocks = { wMs: 2000, bMs: 200, at: 4000, side: "b", fen, incMs: 0 };
  assert.equal(getClockTimesMs(null, fen).bMs, 0);
  assert.equal(getClockTimesMs(null, nextFen), null);
  _wsState.liveClock = { wMs: 2000, bMs: 200, at: 4000, ply: 1 };
  assert.equal(readRawClocks(null, fen).bMs, 0);
  assert.equal(readRawClocks(null, fen).wMs, 2000);
  assert.equal(readRawClocks(null, nextFen), null);
});

test("Maia gm_fetch replies even when IndexedDB aborts write and tracks phase updates", () => {
  const onnxBytes = new Uint8Array(120000);
  onnxBytes.set([0x08, 0x07, 0x12, 0x04], 0);
  const mockTx = {
    oncomplete: null,
    onerror: null,
    onabort: null,
    objectStore: () => ({ put: () => ({}) })
  };
  const sb = createTestSandbox({
    pathname: "/game7777",
    gmXmlhttpRequest: (reqOpts) => {
      queueMicrotask(() => reqOpts.onload?.({
        status: 200,
        response: onnxBytes.slice().buffer,
        responseHeaders: `content-length: ${onnxBytes.byteLength}`
      }));
      return { abort() {} };
    }
  });
  const { state, settings } = sb.reg.require("core/state.js");
  const { handleLocalMessage } = sb.reg.require("analysis/local-analyze.js");
  settings.localModelId = "maia3_79m";
  state.engineStatus = "loading";
  const worker = new sb.ctx.Worker("blob:maia3");
  worker._maiaModel = { id: "maia3_79m", cacheKey: "maia3_79m", approxBytes: 120000 };
  worker._maiaDb = {
    transaction: () => mockTx
  };
  state.localEngine = worker;

  handleLocalMessage({ currentTarget: worker, data: { type: "phase", stage: "booting", pct: 35, phase: "Booting Maia-3 Runtime", detail: "Loading ONNX..." } });
  assert.equal(state._maiaInitStage, "booting");
  assert.equal(state._loadingPhase, "Booting Maia-3 Runtime");

  handleLocalMessage({ currentTarget: worker, data: { type: "gm_fetch", id: 9, url: "https://huggingface.co/cemoss17/maia3-onnx/resolve/main/maia3_79m.onnx" } });
  return new Promise((resolve) => setTimeout(resolve, 10)).then(() => {
    assert.equal(state._maiaInitStage, "saving");
    mockTx.onabort?.();
    const resMsg = worker.posted.find((m) => m.type === "gm_fetch_res" && m.id === 9);
    assert.ok(resMsg && resMsg.ok === true, "Worker must receive gm_fetch_res even if IDB tx aborts");
    assert.equal(state._maiaInitStage, "compiling");
  });
});

test("Chess.com live twofold/almost-threefold repetition stays live instead of flipping isBrowsingHistory", () => {
  const sb = createTestSandbox({ pathname: "/game/live/123456" });
  sb.ctx.location.hostname = "www.chess.com";
  sb.ctx.location.href = "https://www.chess.com/game/live/123456";
  const { state, settings } = sb.reg.require("core/state.js");
  const { mainLoop } = sb.reg.require("main/tick-loop.js");
  const { isUserTurn } = sb.reg.require("analysis/dispatch.js");

  const boardEl = sb.makeEl("WC-CHESS-BOARD");
  let currentFen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  let liveViewing = true;
  const mockGame = {
    getFEN: () => currentFen,
    getTurn: () => (currentFen.split(" ")[1] === "b" ? 2 : 1),
    getPlayingAs: () => 1,
    isPlaying: () => true,
    isViewingLive: () => liveViewing,
    isGameOver: () => false,
    getLegalMoves: () => []
  };
  boardEl.game = mockGame;
  sb.document.querySelector = (sel) => (sel.includes("chess-board") ? boardEl : null);

  settings.autoRun = false;
  settings.autoMove = false;
  settings.moveGrading = false;
  settings.openingBook = false;
  state.lastPagePath = "/game/live/123456";

  const fens = [
    "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    "rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 1",
    "r1bqkbnr/pppppppp/2n5/8/8/5N2/PPPPPPPP/RNBQKB1R w KQkq - 2 2",
    "r1bqkbnr/pppppppp/2n5/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 3 2",
    // First repetition of startpos (ply 4)
    "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 4 3",
    // Advance toward threefold (ply 5-8)
    "rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 5 3",
    "r1bqkbnr/pppppppp/2n5/8/8/5N2/PPPPPPPP/RNBQKB1R w KQkq - 6 4",
    "r1bqkbnr/pppppppp/2n5/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 7 4",
    // Almost threefold repetition (2nd repeat of startpos, ply 8)
    "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 8 5"
  ];

  for (let i = 0; i < fens.length; i++) {
    currentFen = fens[i];
    mainLoop();
    assert.equal(state.isBrowsingHistory, false, `must stay live at ply ${i}`);
    assert.equal(state.ccTimeline.length, i + 1, `ccTimeline must append without truncating at ply ${i}`);
    assert.equal(state.ccActiveIdx, i, `ccActiveIdx must track live ply ${i}`);
  }
  assert.equal(isUserTurn(mockGame), true, "auto-move turn check must stay enabled at almost-threefold");
  assert.equal(state.posVisitCounts["rnbqkbnrpppppppp................................PPPPPPPPRNBQKBNR|w"], 3);

  // Genuine backward history navigation must still set isBrowsingHistory = true
  liveViewing = false;
  currentFen = fens[7];
  mainLoop();
  assert.equal(state.isBrowsingHistory, true, "genuine backward navigation must still flag browsing history");
});

test("SimCursor single-color calculation plans stay plain right-click and scale with perf tier", () => {
  const sb = createTestSandbox({ pathname: "/game7777" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { SimCursor } = sb.reg.require("visuals/sim-cursor.js");

  settings.localPerfPreset = "low";
  assert.equal(SimCursor.getPerfProfile().maxMarkings, 0);
  settings.localPerfPreset = "standard";
  assert.equal(SimCursor.getPerfProfile().maxMarkings, 6);
  settings.localPerfPreset = "high";
  assert.equal(SimCursor.getPerfProfile().maxMarkings, 12);

  const fen = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
  state.lastSentFEN = fen;
  state.currentPV = ["e7e5", "g1f3", "b8c6", "f1b5"];
  state.plannedPV = ["e7e5", "g1f3", "b8c6", "f1b5"];
  const cands = [{ move: "e7e5" }, { move: "c7c5" }, { move: "e7e6" }];

  const seenSigs = new Set();
  for (let i = 0; i < 6; i++) {
    const plan = SimCursor._buildMarkingPlan("e7e5", cands, 4000);
    assert.ok(plan.length >= 2, "our-turn calculation plan should draw multi-step lines");
    assert.ok(plan.some((s) => s.fromSq === "e7" && s.toSq === "e5"), "our-turn plan must anchor to bestMove e7e5");
    seenSigs.add(plan.map((s) => `${s.fromSq}>${s.toSq}`).join(","));
    for (const step of plan) {
      assert.equal(step.mods.shiftKey, false, "must stay single-color (no Shift red)");
      assert.equal(step.mods.altKey, false, "must stay single-color (no Alt blue)");
    }
  }
  assert.ok(seenSigs.size >= 4, "repeated calculation passes should explore varied non-repeating lines");

  const oppPlan = SimCursor._buildOppMarkingPlan(fen);
  assert.ok(oppPlan.length >= 2, "opp-turn plan should draw multi-step calculation/doodle");
  for (const step of oppPlan) {
    assert.equal(step.mods.shiftKey, false);
    assert.equal(step.mods.altKey, false);
  }
});

test("Humanized Mode detects mate-in-1 directly via ChessMini and snaps quickly even without engine mate tag", () => {
  const sb = createTestSandbox({ pathname: "/game1234" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { isCheckmateMove, computeHumanTiming } = sb.reg.require("analysis/human-gradient.js");

  // Fool's mate position: Black plays Qh4#
  const mateFen = "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3";
  assert.equal(isCheckmateMove("rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2", "d8h4"), true);
  assert.equal(isCheckmateMove(mateFen, "a2a3"), false);

  settings.humanMode = true;
  state.analysisStartTime = 1000;
  const fenPre = "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2";
  // Simulate a Maia-3 / mis-signed cloud object that omits type:"mate"
  const fakeObj = { type: "cp", rawVal: 900, cpMover: 900 };
  const feat = { isCapture: false, isRecapture: false, givesCheck: true, isFreeCapture: false, capVal: 0, isEndgamePawnPush: false, piece: "q" };
  const ctx = { wasOurThreatSetup: false, oppCreatedThreat: false, moveSaliency: 0.7, expectationScore: 0.5, suddenReversal: false, forcedCheckTension: false };
  const tr = { fen: fenPre, ply: 3, legalCount: 25, paceMs: 5200, hasClock: true, matPhase: 0, openingFactor: 0.8, isScramble: false };
  const ms = computeHumanTiming("d8h4", fakeObj, feat, {}, { sharpness: 0.5, entropy: 0.5, gap12: 200, extRatio: 1.0, cliffType: "FORCED_ONLY" }, {}, {}, ctx, tr, 300000, 0, 0);
  assert.ok(ms <= 520, `obvious mate-in-1 must snap fast, got ${ms}ms`);
  assert.match(state.lastTelemetryTag, /^SNAP-M1\*?$/);
});

test("Auto-Queue Human Delay adapts to momentum, tough/thrown losses, tilt breaks, time control, and overrides static delay", () => {
  const sb = createTestSandbox({ pathname: "/game9001" });
  const { state, settings } = sb.reg.require("core/state.js");
  const aq = sb.reg.require("automation/auto-queue.js");
  const fixedRand = () => 0.5;

  // Static delay respected when Human Delay is off.
  settings.autoQueueHumanDelay = false;
  settings.autoQueueMinDelay = 3;
  settings.autoQueueMaxDelay = 3;
  assert.equal(aq.getAutoQueueDelayMs("g1"), 3000);

  // Hot win streak queues briskly.
  const hot = aq.computeHumanQueueDelay({ outcome: "win", winStreak: 3, lossStreak: 0, plies: 32, tcTotalSec: 180, gamesToday: 3, isPuzzle: false }, fixedRand);
  assert.equal(hot.tag, "HOT-STREAK");
  assert.ok(hot.delayMs >= 1500 && hot.delayMs <= 6000, `expected brisk hot-streak delay, got ${hot.delayMs}ms`);

  // Tough/thrown loss pauses noticeably longer than a normal win.
  const normalWin = aq.computeHumanQueueDelay({ outcome: "win", winStreak: 1, lossStreak: 0, plies: 34, tcTotalSec: 180, gamesToday: 2, isPuzzle: false }, fixedRand);
  const thrownLoss = aq.computeHumanQueueDelay({ outcome: "loss", winStreak: 0, lossStreak: 1, thrownGame: true, plies: 48, tcTotalSec: 180, gamesToday: 2, isPuzzle: false }, fixedRand);
  assert.equal(thrownLoss.tag, "THROW-STING");
  assert.ok(thrownLoss.delayMs > normalWin.delayMs * 3, `thrown loss (${thrownLoss.delayMs}ms) must far exceed normal win (${normalWin.delayMs}ms)`);

  // Escalating tilt breaks across consecutive losses.
  const tilt2 = aq.computeHumanQueueDelay({ outcome: "loss", lossStreak: 2, winStreak: 0, plies: 40, tcTotalSec: 180, gamesToday: 4, isPuzzle: false }, fixedRand);
  const tilt3 = aq.computeHumanQueueDelay({ outcome: "loss", lossStreak: 3, winStreak: 0, plies: 40, tcTotalSec: 180, gamesToday: 5, isPuzzle: false }, fixedRand);
  const tilt4 = aq.computeHumanQueueDelay({ outcome: "loss", lossStreak: 4, winStreak: 0, plies: 40, tcTotalSec: 180, gamesToday: 6, isPuzzle: false }, fixedRand);
  assert.equal(tilt2.tag, "TILT-RESET");
  assert.equal(tilt3.tag, "TILT-BREAK");
  assert.equal(tilt4.tag, "DEEP-RESET");
  assert.ok(tilt2.delayMs < tilt3.delayMs && tilt3.delayMs < tilt4.delayMs, "tilt breaks must escalate");

  // Time-control scaling: bullet < blitz < rapid.
  const bulletWin = aq.computeHumanQueueDelay({ outcome: "win", winStreak: 1, plies: 30, tcTotalSec: 60, gamesToday: 2, isPuzzle: false }, fixedRand);
  const rapidWin = aq.computeHumanQueueDelay({ outcome: "win", winStreak: 1, plies: 30, tcTotalSec: 600, gamesToday: 2, isPuzzle: false }, fixedRand);
  assert.ok(bulletWin.delayMs < normalWin.delayMs && normalWin.delayMs < rapidWin.delayMs);

  // Stretch break kicks in after long session streaks.
  state._aqLastBreakGameIdx = 0;
  state._aqNextBreakAt = 8;
  const stretch = aq.computeHumanQueueDelay({ outcome: "win", winStreak: 1, plies: 36, tcTotalSec: 180, gamesToday: 9, isPuzzle: false, commitBreak: true }, fixedRand);
  assert.equal(stretch.tag, "STRETCH-BRK");
  assert.ok(stretch.delayMs >= 40000);

  // Human Delay overrides static min/max and memoizes per game key.
  settings.autoQueueHumanDelay = true;
  settings.autoQueueMinDelay = 1;
  settings.autoQueueMaxDelay = 1;
  const d1 = aq.getAutoQueueDelayMs("game-memo-1");
  const d2 = aq.getAutoQueueDelayMs("game-memo-1");
  assert.equal(d1, d2, "same finished game key must reuse memoized human delay");
  assert.ok(d1 >= 1200 && d1 <= 300000);
});

test("getCdnMirrorUrls provides multi-edge jsDelivr + unpkg mirrors for ort-wasm-simd-threaded.mjs", () => {
  const sb = createTestSandbox();
  const { getCdnMirrorUrls } = sb.reg.require("engines/cache-download.js");
  const mirrors = getCdnMirrorUrls("https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/ort-wasm-simd-threaded.mjs");
  assert.ok(mirrors.some((u) => u.includes("cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0")));
  assert.ok(mirrors.some((u) => u.includes("fastly.jsdelivr.net/npm/onnxruntime-web@1.22.0")));
  assert.ok(mirrors.some((u) => u.includes("gcore.jsdelivr.net/npm/onnxruntime-web@1.22.0")));
  assert.ok(mirrors.some((u) => u.includes("unpkg.com/onnxruntime-web@1.22.0")));
});

test("Human Timing waits randomly on White move 1 only and removes standalone Clock Pacing toggle from panel HTML", () => {
  const sb = createTestSandbox({ pathname: "/game7777" });
  const { state, settings, DEFAULT_SETTINGS } = sb.reg.require("core/state.js");
  const { computeHumanTiming, computeWhiteFirstMoveDelayMs } = sb.reg.require("analysis/human-gradient.js");
  const { buildPanelHtml } = sb.reg.require("ui/templates/panel-html.js");

  assert.equal("autoTimeMgmt" in DEFAULT_SETTINGS, false, "autoTimeMgmt must be removed from DEFAULT_SETTINGS");

  const seq = (arr) => { let i = 0; return () => arr[i++ % arr.length]; };
  const dMin = computeWhiteFirstMoveDelayMs({ wMs: 180000, incMs: 0 }, false, seq([0.01, 0.5]));
  const dMax = computeWhiteFirstMoveDelayMs({ wMs: 180000, incMs: 0 }, false, seq([0.01, 0.0]));
  assert.ok(dMin >= 740 && dMax <= 1950 && dMax > dMin, `expected brisk varied blitz start wait, got ${dMin}..${dMax}`);

  settings.humanMode = true;
  state.analysisStartTime = 1000;
  const feat = { isCapture: false, isRecapture: false, givesCheck: false, isFreeCapture: false, capVal: 0, isEndgamePawnPush: false, piece: "p" };
  const ctx = { wasOurThreatSetup: false, oppCreatedThreat: false, moveSaliency: 0.4, expectationScore: 0.5, suddenReversal: false, forcedCheckTension: false };
  const land = { sharpness: 0.2, entropy: 0.5, gap12: 10, extRatio: 1.0, cliffType: "NORMAL" };

  const wStartMs = computeHumanTiming("e2e4", { type: "cp", rawVal: 30, cpMover: 30 }, feat, {}, land, {}, {}, ctx, { fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", ply: 0, side: "w", legalCount: 20, paceMs: 3200, hasClock: true, matPhase: 0, openingFactor: 1, isScramble: false }, 180000, 0, 0);
  assert.match(state.lastTelemetryTag, /^START-WAIT\*?$/);
  assert.ok(wStartMs >= 740 && wStartMs <= 1950, `White move 1 should wait briskly, got ${wStartMs}ms`);

  computeHumanTiming("e7e5", { type: "cp", rawVal: -30, cpMover: -30 }, feat, {}, land, {}, {}, ctx, { fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1", ply: 1, side: "b", legalCount: 20, paceMs: 3200, hasClock: true, matPhase: 0, openingFactor: 1, isScramble: false }, 180000, 0, 0);
  assert.doesNotMatch(state.lastTelemetryTag, /^START-WAIT\*?$/, "Black move 1 must not trigger White START-WAIT");

  settings.humanMode = false;
  const html = buildPanelHtml({
    STOCKFISH_ICON: "<svg></svg>",
    initLayout: "double",
    savedW: "560px",
    savedH: "auto",
    initSize: { w: "560px", h: "auto", minW: 500 },
    reportGeom: { x: "auto", y: 64, w: "276px", h: "auto", minW: 240, minH: 180, right: 340 },
    isMini: false
  });
  assert.ok(!html.includes("chkAutoTime") && !html.includes("rowAutoTime"), "Clock Pacing toggle must be removed");
  assert.ok(html.includes('id="rowDelayWindow" style="display:flex;"'), "Delay Window shows when Human Timing is off");
  assert.ok(html.includes('id="sectSharedAudio"') && html.includes('id="sectSharedVisuals"'), "shared Audio & Visuals sections stay outside game-only wrapper");
  assert.ok(html.indexOf('id="sectSharedAudio"') < html.indexOf('class="panel-col col-features"'));
  assert.ok(html.indexOf('id="sectSharedVisuals"') > html.indexOf('id="sectGameFeatures"'));
});

test("SimCursor keeps generating calculation plans under tight bullet time windows", () => {
  const sb = createTestSandbox({ pathname: "/game7777" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { SimCursor } = sb.reg.require("visuals/sim-cursor.js");
  settings.localPerfPreset = "standard";
  state.lastSentFEN = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
  state.currentPV = ["e7e5", "g1f3", "b8c6"];
  const tightPlan = SimCursor._buildMarkingPlan("e7e5", [{ move: "e7e5" }], 400);
  assert.ok(tightPlan.length >= 2, `tight bullet plan must still draw calculation steps, got ${tightPlan.length}`);
  assert.ok(tightPlan.some((s) => s.fromSq === "e7" && s.toSq === "e5"));
});

test("Auto-Skill Fatigue gradually lowers effective Min/Avg/Max over games, recovers after breaks, and preserves saved values", () => {
  const sb = createTestSandbox({ pathname: "/game7777" });
  const { settings } = sb.reg.require("core/state.js");
  const { getAutoSkillFatigueInfo, getAutoSkillRange, computeAutoSkillElo } = sb.reg.require("analysis/human-gradient.js");

  settings.engineMode = "local";
  settings.localModelId = "maia3_5m";
  settings.autoSkill = true;
  settings.autoSkillMin = 1000;
  settings.autoSkillAvg = 1600;
  settings.autoSkillMax = 2400;

  // Off by default -> zero drop
  settings.autoSkillFatigue = false;
  assert.equal(getAutoSkillFatigueInfo().dropElo, 0);
  assert.equal(computeAutoSkillElo(0), 1600);

  // On -> 2-game warmup has zero drop, then monotonically decreases
  settings.autoSkillFatigue = true;
  const f2 = getAutoSkillFatigueInfo({ gamesPlayed: 2, lossStreak: 0 });
  const f5 = getAutoSkillFatigueInfo({ gamesPlayed: 5, lossStreak: 0 });
  const f12 = getAutoSkillFatigueInfo({ gamesPlayed: 12, lossStreak: 0 });
  const f12Tilt = getAutoSkillFatigueInfo({ gamesPlayed: 12, lossStreak: 4 });
  assert.equal(f2.dropElo, 0);
  assert.ok(f5.dropElo > 0 && f12.dropElo > f5.dropElo, `expected monotonic fatigue drop: ${f2.dropElo} < ${f5.dropElo} < ${f12.dropElo}`);
  assert.ok(f12Tilt.dropElo > f12.dropElo, "loss streak should mildly increase fatigue drop");

  // Floor clamp + non-destructive saved settings
  settings.autoSkillMin = 650;
  settings.autoSkillAvg = 700;
  settings.autoSkillMax = 800;
  const lowRange = getAutoSkillRange({ includeFatigue: true, gamesPlayed: 25, lossStreak: 0 });
  assert.equal(lowRange.minE, 600, "fatigued Elo must clamp to engine floor");
  assert.equal(settings.autoSkillMin, 650, "saved baseline autoSkillMin must remain untouched");
  assert.equal(settings.autoSkillAvg, 700, "saved baseline autoSkillAvg must remain untouched");

  // History-based break recovery: 30-min gap resets session count
  settings.autoSkillMin = 1000;
  settings.autoSkillAvg = 1600;
  settings.autoSkillMax = 2400;
  const t0 = Date.now();
  const dayStart = new Date(t0);
  dayStart.setHours(0, 0, 0, 0);
  const clampToday = (ts) => Math.max(dayStart.getTime() + 1000, ts);
  const tMid = new Date(2026, 5, 15, 15, 0, 0).getTime();
  const history = [
    { userOutcome: "win", startedAt: tMid - 90 * 60000, endedAt: tMid - 80 * 60000 },
    { userOutcome: "loss", startedAt: tMid - 79 * 60000, endedAt: tMid - 70 * 60000 },
    { userOutcome: "loss", startedAt: tMid - 69 * 60000, endedAt: tMid - 60 * 60000 },
    // 35-minute rest break before latest game
    { userOutcome: "win", startedAt: tMid - 25 * 60000, endedAt: tMid - 15 * 60000 },
    { userOutcome: "win", startedAt: tMid - 14 * 60000, endedAt: tMid - 4 * 60000 }
  ];
  const afterBreak = getAutoSkillFatigueInfo({ history, nowMs: tMid });
  assert.equal(afterBreak.gamesPlayed, 2, "35-min break should reset session game counter");
  assert.equal(afterBreak.dropElo, 0);

  // Continuous 6-game session ending 5 minutes ago triggers real Elo drop in computeAutoSkillElo
  const continuous = Array.from({ length: 6 }, (_, i) => ({
    userOutcome: "win",
    startedAt: clampToday(t0 - (40 - i * 6) * 60000),
    endedAt: clampToday(t0 - (35 - i * 6) * 60000)
  }));
  const { GameHistory } = sb.reg.require("features/game-history.js");
  GameHistory._cachedList = continuous;
  const effAvg = computeAutoSkillElo(0);
  assert.ok(effAvg < 1600, `expected fatigued computeAutoSkillElo(0) < 1600, got ${effAvg}`);

  // Disabling Fatigue immediately resets smoothed Maia-3 Elo and active/live Elo back to pre-fatigue baseline.
  const { state } = sb.reg.require("core/state.js");
  const { createUI } = sb.reg.require("ui/create-ui.js");
  const { analyzeLocal } = sb.reg.require("analysis/local-analyze.js");
  createUI();
  state._activeAutoSkillEval = 0;
  state._activeAutoSkillElo = effAvg;
  state._smoothedMaiaAutoElo = effAvg;
  state._lastMaiaFatigueState = true;
  state.ui.chkAutoSkillFatigue.onchange({ target: { checked: false } });
  assert.equal(state._smoothedMaiaAutoElo, null, "turning Fatigue off must clear smoothed Maia-3 Elo");
  assert.equal(state._activeAutoSkillElo, 1600, "turning Fatigue off must immediately restore pre-fatigue baseline Elo");
  assert.equal(state.ui.lblAutoSkillLive.textContent, "1600 (0.0)", "live Auto-Skill readout must immediately drop fatigue suffix and restore Elo");

  // Even a direct programmatic toggle clears Maia-3 smoothing on the next inference.
  state._smoothedMaiaAutoElo = effAvg;
  state._lastMaiaFatigueState = true;
  settings.autoSkillFatigue = false;
  const posted = [];
  state.localEngine = { postMessage: (msg) => posted.push(msg) };
  state.engineStatus = "ready";
  state.lastSeenFEN = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
  analyzeLocal(state.lastSeenFEN, 1);
  assert.equal(posted.at(-1).selfElo, 1600, "Maia-3 must immediately snap back to pre-fatigue Elo after Fatigue is turned off");

  // Endurance scales fatigue rate/warmup around 50% baseline and shows only when Fatigue is enabled.
  assert.equal(state.ui.rowAutoSkillEndurance.style.display, "none", "Endurance row must hide when Fatigue is off");
  state.ui.chkAutoSkillFatigue.onchange({ target: { checked: true } });
  assert.equal(state.ui.rowAutoSkillEndurance.style.display, "flex", "Endurance row must show when Fatigue is on");
  const eLow = getAutoSkillFatigueInfo({ enabled: true, gamesPlayed: 5, lossStreak: 0, endurance: 0 });
  const eMid = getAutoSkillFatigueInfo({ enabled: true, gamesPlayed: 5, lossStreak: 0, endurance: 50 });
  const eHigh = getAutoSkillFatigueInfo({ enabled: true, gamesPlayed: 5, lossStreak: 0, endurance: 100 });
  assert.equal(eMid.warmupGames, 2);
  assert.ok(eLow.warmupGames < eMid.warmupGames && eMid.warmupGames < eHigh.warmupGames);
  assert.ok(eLow.dropElo > eMid.dropElo && eMid.dropElo > eHigh.dropElo, `expected monotonic endurance protection: ${eLow.dropElo} > ${eMid.dropElo} > ${eHigh.dropElo}`);
  assert.equal(eHigh.dropElo, 0, "100% endurance should still be fresh at 5 games");

  // Inline Endurance readout replaces the separate yellow fatigue status row with self-explanatory labels.
  const { buildPanelHtml } = sb.reg.require("ui/templates/panel-html.js");
  const panelHtml = buildPanelHtml({
    STOCKFISH_ICON: "<svg></svg>",
    initLayout: "double",
    savedW: "560px",
    savedH: "auto",
    initSize: { w: "560px", h: "auto", minW: 500 },
    reportGeom: { x: "auto", y: 64, w: "276px", h: "auto", minW: 240, minH: 180, right: 340 },
    isMini: false
  });
  assert.equal(panelHtml.includes('id="lblAutoSkillFatigue"'), false, "extra yellow lblAutoSkillFatigue row must be removed");
  assert.ok(panelHtml.includes('data-i18n="endScaleLow"') && panelHtml.includes('data-i18n="endScaleMid"') && panelHtml.includes('data-i18n="endScaleHigh"'), "Endurance scale labels must render without hover tooltips");
  assert.match(state.ui.lblAutoSkillEndurance.textContent, /^50% · (-\d+ Elo|\d+\/2 games)$/);
});

test("Collapsible subpanels hide option cards without turning features off and mobile streamer unhide hotspot sits outside #enginePanel", () => {
  const sb = createTestSandbox({ pathname: "/game7777" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { buildPanelHtml } = sb.reg.require("ui/templates/panel-html.js");
  const { syncMobileUnhideSpot } = sb.reg.require("main/input-capture.js");

  settings.autoSkill = true;
  settings.moveGrading = true;
  settings.autoQueue = true;
  settings.streamerMode = true;
  settings.collapsedSubpanels = { autoSkill: true, grading: true };

  const html = buildPanelHtml({
    STOCKFISH_ICON: "<svg></svg>",
    initLayout: "double",
    savedW: "560px",
    savedH: "auto",
    initSize: { w: "560px", h: "auto", minW: 500 },
    reportGeom: { x: "auto", y: 64, w: "276px", h: "auto", minW: 240, minH: 180, right: 340 },
    isMini: false
  });
  assert.ok(html.includes('data-fold="autoSkill"') && html.includes('data-fold="grading"'), "fold chevrons must render");
  assert.match(html, /id="rowAutoSkillOpts"[^>]*display:none;/, "folded Auto-Skill subpanel must start collapsed");
  assert.match(html, /id="rowGradeOpts"[^>]*display:none;/, "folded Move Grading subpanel must start collapsed");
  assert.equal(settings.autoSkill, true, "collapsing must not turn off Auto-Skill");
  assert.equal(settings.moveGrading, true, "collapsing must not turn off Move Grading");

  const spotIdx = html.indexOf('id="mobileUnhideSpot"');
  const tallyIdx = html.indexOf('id="tallyPanel"');
  assert.ok(spotIdx > 0 && spotIdx < tallyIdx, "mobileUnhideSpot must sit outside #enginePanel as a sibling before #tallyPanel");

  // Simulate narrow/mobile viewport hide -> hotspot arms and flashes; restore -> disarms.
  sb.ctx.innerWidth = 390;
  const spotEl = sb.makeEl("BUTTON");
  spotEl.id = "mobileUnhideSpot";
  state.ui = { mobileUnhideSpot: spotEl };
  state.uiVisible = false;
  syncMobileUnhideSpot({ flashIfHidden: true });
  assert.equal(spotEl.classList.contains("is-armed"), true);
  assert.equal(spotEl.classList.contains("is-flash"), true);

  state.uiVisible = true;
  syncMobileUnhideSpot();
  assert.equal(spotEl.classList.contains("is-armed"), false);
});

test("Firefox XrayWrapper sandbox uses exportFunction/cloneInto for WebSocket, RAF, EventTarget, fetch, and XHR hooks", () => {
  const sb = createTestSandbox({ pathname: "/" });
  const exported = [];
  const clonedObjs = [];
  function PageWS(url) { this.url = url; this.readyState = 1; this.listeners = []; }
  PageWS.OPEN = 1;
  PageWS.prototype.addEventListener = function (t, fn) { this.listeners.push([t, fn]); };
  PageWS.prototype.send = function (d) { this.sent = d; };
  function PageEventTarget() {}
  PageEventTarget.prototype.addEventListener = function (t, fn, opts) { return [t, fn, opts]; };
  PageEventTarget.prototype.removeEventListener = function (t, fn, opts) { return [t, fn, opts]; };
  const pageWin = {
    WebSocket: PageWS,
    Proxy: Proxy,
    document: sb.document,
    fetch: () => Promise.resolve({ ok: true, clone: () => ({ json: () => Promise.resolve({}) }) }),
    XMLHttpRequest: function () {},
    requestAnimationFrame: (cb) => { cb(16); return 1; },
    cancelAnimationFrame: () => {},
    EventTarget: PageEventTarget,
    Element: { prototype: { setPointerCapture: () => {}, releasePointerCapture: () => {} } }
  };
  pageWin.XMLHttpRequest.prototype = { open: function (m, u) { return [m, u]; }, send: function () { return "ok"; }, addEventListener: () => {} };

  if (!sb.ctx.MutationObserver) {
    sb.ctx.MutationObserver = class { observe() {} disconnect() {} };
  }
  if (!sb.document.documentElement) sb.document.documentElement = sb.makeEl("HTML");
  sb.ctx.unsafeWindow = pageWin;
  sb.ctx.exportFunction = (fn, target, opts) => {
    const wrapped = function () { return fn.apply(this, arguments); };
    wrapped._exported = true;
    exported.push({ target, defineAs: opts?.defineAs || null });
    if (opts?.defineAs && target) target[opts.defineAs] = wrapped;
    return wrapped;
  };
  sb.ctx.cloneInto = (obj) => {
    const copy = { ...obj };
    clonedObjs.push(copy);
    return copy;
  };
  if (sb.reg.cache) {
    delete sb.reg.cache["core/config.js"];
    delete sb.reg.cache["hooks/ws-capture.js"];
    delete sb.reg.cache["hooks/synthetic-trust.js"];
    delete sb.reg.cache["hooks/lichess-puzzles.js"];
  }

  const { isXraySandbox } = sb.reg.require("core/config.js");
  assert.equal(isXraySandbox(), true);
  sb.reg.require("hooks/ws-capture.js").installWsHooks();
  sb.reg.require("hooks/synthetic-trust.js").installSyntheticTrustHook();
  sb.reg.require("hooks/lichess-puzzles.js").installLichessPuzzleHooks();

  assert.ok(clonedObjs.length >= 1, "WebSocket Proxy handler must be cloned into page realm");
  assert.equal(exported.some((e) => e.defineAs === "construct"), true, "WebSocket construct trap must be exported");
  assert.equal(exported.some((e) => e.defineAs === "send" && e.target === PageWS.prototype), true);
  assert.equal(exported.some((e) => e.defineAs === "addEventListener" && e.target === PageEventTarget.prototype), true);
  assert.equal(exported.some((e) => e.defineAs === "requestAnimationFrame" && e.target === pageWin), true);
  assert.equal(exported.some((e) => e.defineAs === "fetch" && e.target === pageWin), true);

  const sock = new pageWin.WebSocket("wss://socket0.lichess.org/lobby/socket/v5");
  assert.equal(sock instanceof PageWS, true, "wrapped WebSocket must preserve instanceof");
  assert.equal(pageWin.WebSocket.OPEN, 1, "wrapped WebSocket must preserve static constants");
  sock.send("ping");
  assert.equal(sock.sent, "ping");
});

test("Safari/WebKit omits blob Worker #fragment, detects iPadOS desktop UA, and retries synthetic MouseEvent without view", () => {
  const sb = createTestSandbox({ pathname: "/game1234" });
  const prevNav = sb.ctx.navigator;
  sb.ctx.navigator = { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15", maxTouchPoints: 5 };
  const { isSafariOrWebKit, isMobileDevice } = sb.reg.require("core/config.js");
  assert.equal(isSafariOrWebKit(), true);
  assert.equal(isMobileDevice(), true, "iPadOS desktop UA with maxTouchPoints > 1 must be detected as mobile");

  const spawnedUrls = [];
  sb.ctx.Blob = class Blob { constructor(parts, opts) { this.parts = parts; this.opts = opts; } };
  sb.ctx.URL = { createObjectURL: () => "blob:https://lichess.org/fake-worker", revokeObjectURL: () => {} };
  sb.ctx.Worker = class Worker { constructor(url) { spawnedUrls.push(url); } terminate() {} postMessage() {} };
  const { buildWasmPatchedEngine } = sb.reg.require("engines/engine-core.js");
  buildWasmPatchedEngine("/* sf */", new Uint8Array([0x00, 0x61, 0x73, 0x6d, 1, 0, 0, 0]));
  assert.equal(spawnedUrls[0].includes("#"), false, "Safari blob Worker URL must not append #fragment");

  const { SimCursor } = sb.reg.require("visuals/sim-cursor.js");
  let seenInits = [];
  sb.ctx.MouseEvent = class MockME {
    constructor(type, init) {
      seenInits.push(init);
      if ("view" in init) throw new TypeError("view must be an instance of Window");
      this.type = type;
    }
  };
  sb.ctx.unsafeWindow = { MouseEvent: sb.ctx.MouseEvent };
  const ev = SimCursor.createMouseEvent("mousedown", { bubbles: true, view: {}, clientX: 10, clientY: 20, movementX: 1, movementY: 2 });
  assert.ok(ev && ev._sfSim === true, "createMouseEvent must recover when Safari rejects cross-realm view");
  assert.equal("view" in seenInits[1], false);
  sb.ctx.navigator = prevNav;
});

test("Humanized timing stays bounded on long time controls and snaps trivial Maia-3 / castling / minor-piece moves", () => {
  const sb = createTestSandbox({ pathname: "/game8888" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { computeClockPacing } = sb.reg.require("analysis/dispatch.js");
  const { computeHumanTiming, computeNarrativeAffect } = sb.reg.require("analysis/human-gradient.js");

  const scr = { threshMs: 13000, minMs: 200, maxMs: 700 };
  const pBlitz = computeClockPacing(180000, 180000, 0.25, scr, true).paceMs;
  const pRapid = computeClockPacing(600000, 600000, 0.25, scr, true).paceMs;
  const pClassical = computeClockPacing(1800000, 1800000, 0.25, scr, true).paceMs;
  const pHuge = computeClockPacing(7200000, 7200000, 0.25, scr, true).paceMs;
  assert.ok(pBlitz < pRapid && pRapid <= pClassical, `pacing should scale smoothly: ${pBlitz} < ${pRapid} <= ${pClassical}`);
  assert.ok(pRapid <= 4600 && pClassical <= 4600 && pHuge <= 4600, `long time controls must stay capped <=4.6s, got ${pRapid}/${pClassical}/${pHuge}`);

  settings.humanMode = true;
  settings.minDelay = 120;
  settings.maxDelay = 180;
  state.analysisStartTime = 1000;
  state.timingRegime = "EVAL";
  state.regimeMovesLeft = 3;

  const baseCtx = { wasOurThreatSetup: false, oppCreatedThreat: false, moveSaliency: 0.45, expectationScore: 0.55, suddenReversal: false, forcedCheckTension: false };
  const baseLand = { sharpness: 0.25, entropy: 0.4, gap12: 20, extRatio: 1.0, cliffType: "NORMAL" };
  const baseTr = { fen: "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4", ply: 22, side: "w", legalCount: 28, paceMs: pClassical, hasClock: true, matPhase: 0.25, openingFactor: 0, isScramble: false };

  // Worst-case positive Box-Muller tail (u1=0.2, u2=0.0)
  const origRand = sb.ctx.Math.random;
  let rIdx = 0;
  sb.ctx.Math.random = () => (rIdx++ % 2 === 0 ? 0.2 : 0.0);
  try {
    const maiaMs = computeHumanTiming("e1g1", { type: "cp", rawVal: 30, cpMover: 30 }, { piece: "p", isCapture: false, isRecapture: false, givesCheck: false, isFreeCapture: false, capVal: 0, isEndgamePawnPush: false }, {}, baseLand, {}, {}, baseCtx, { ...baseTr, maiaTopProb: 0.78 }, 1800000, 0, 0);
    assert.match(state.lastTelemetryTag, /^MAIA-SNAP\*?$/);
    assert.ok(maiaMs <= 1600, `confident Maia-3 move must stay brisk even in 30+0, got ${maiaMs}ms`);

    const freeMinorMs = computeHumanTiming("f3e5", { type: "cp", rawVal: 320, cpMover: 320 }, { piece: "n", isCapture: true, isRecapture: false, givesCheck: false, isFreeCapture: true, capVal: 3, isEndgamePawnPush: false }, {}, baseLand, {}, {}, baseCtx, baseTr, 1800000, 0, 0);
    assert.match(state.lastTelemetryTag, /^SNAP-WIN\*?$/);
    assert.ok(freeMinorMs <= 1000, `undefended minor piece capture must snap fast, got ${freeMinorMs}ms`);

    const decidedMs = computeHumanTiming("d2d4", { type: "cp", rawVal: 720, cpMover: 720 }, { piece: "p", isCapture: false, isRecapture: false, givesCheck: false, isFreeCapture: false, capVal: 0, isEndgamePawnPush: false }, {}, baseLand, {}, {}, baseCtx, { ...baseTr, isTank: true }, 1800000, 0, 0);
    assert.ok(decidedMs <= 2200, `decided +7.20 position must not tank in 30+0, got ${decidedMs}ms`);

    const shockObj = { type: "cp", rawVal: -250, cpMover: -250 };
    state.lastExpectedWhiteCp = 300;
    state.winningStreakPlies = 5;
    state.sustainedWinPeakCp = 320;
    const affect = computeNarrativeAffect(shockObj, "w", { ...baseTr }, 1800000, 1800000, baseTr.fen);
    assert.equal(affect.winToLossShock, true, "shared computeNarrativeAffect must detect win-to-loss shock");
    const longMs = computeHumanTiming("d2d4", shockObj, { piece: "p", isCapture: false, isRecapture: false, givesCheck: false, isFreeCapture: false, capVal: 0, isEndgamePawnPush: false }, {}, baseLand, affect, {}, baseCtx, { ...baseTr, isTank: true }, 1800000, 0, 0);
    assert.ok(longMs <= 14000, `long human think must stay capped <=14s even with worst-case jitter and manual 180s delay set, got ${longMs}ms`);
  } finally {
    sb.ctx.Math.random = origRand;
  }
});

test("Skill Reduction slider scales move modification from pure (0%) through baseline (50%) to extreme sub-600 degradation (100%)", () => {
  const sb = createTestSandbox({ pathname: "/game9090" });
  const { settings, DEFAULT_SETTINGS, HUMAN_PRESETS } = sb.reg.require("core/state.js");
  const { getSkillReductionProfile, applySkillReductionToPreset, pickMaiaCandidate, pickAutoSkillMove } = sb.reg.require("analysis/human-gradient.js");
  const { buildPanelHtml } = sb.reg.require("ui/templates/panel-html.js");

  assert.equal(DEFAULT_SETTINGS.skillReduction, 50);
  const sr0 = getSkillReductionProfile(0);
  const sr50 = getSkillReductionProfile(50);
  const sr100 = getSkillReductionProfile(100);
  assert.equal(sr0.skipMoveMod, true);
  assert.equal(sr0.modScale, 0);
  assert.equal(sr50.modScale, 1);
  assert.equal(sr50.eloDrop, 0);
  assert.equal(sr50.maiaBadBias, 0);
  assert.ok(sr100.modScale > 3 && sr100.eloDrop >= 400 && sr100.depthDrop >= 4 && sr100.maiaBadBias === 1);

  assert.strictEqual(applySkillReductionToPreset(HUMAN_PRESETS.master, sr50), HUMAN_PRESETS.master);
  const pLow = applySkillReductionToPreset(HUMAN_PRESETS.master, getSkillReductionProfile(20));
  const pHigh = applySkillReductionToPreset(HUMAN_PRESETS.master, sr100);
  assert.ok(pLow.baseBudget < HUMAN_PRESETS.master.baseBudget);
  assert.ok(pHigh.baseBudget > HUMAN_PRESETS.master.baseBudget * 3);

  const maiaCands = [
    { uci: "e2e4", probability: 0.60 },
    { uci: "d2d4", probability: 0.25 },
    { uci: "a2a3", probability: 0.15 }
  ];
  assert.equal(pickMaiaCandidate(maiaCands, 1.2, 1.0, 0).uci, "e2e4");
  assert.equal(pickMaiaCandidate(maiaCands, 0.0, 0.5, 50).uci, "e2e4");
  const origRand = sb.ctx.Math.random;
  sb.ctx.Math.random = () => 0.99;
  try {
    assert.equal(pickMaiaCandidate(maiaCands, 0.0, 0.5, 100).uci, "a2a3");
  } finally {
    sb.ctx.Math.random = origRand;
  }

  settings.skillReduction = 0;
  const mpv = {
    1: { move: "e2e4", cpMover: 50, type: "cp", rawVal: 50 },
    2: { move: "a2a3", cpMover: -90, type: "cp", rawVal: -90 }
  };
  assert.equal(pickAutoSkillMove("e2e4", mpv, "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", 900).move, "e2e4");

  settings.skillReduction = 50;
  const html = buildPanelHtml({
    STOCKFISH_ICON: "<svg></svg>",
    initLayout: "double",
    savedW: "560px",
    savedH: "auto",
    initSize: { w: "560px", h: "auto", minW: 500 },
    reportGeom: { x: "auto", y: 64, w: "276px", h: "auto", minW: 240, minH: 180, right: 340 },
    isMini: false
  });
  assert.ok(html.includes('id="inpSkillReduction"') && html.includes('id="lblSkillReduction"'));
});

test("Move Grade Variants modal renders all custom grade cards without missing escapeHtml ReferenceError", () => {
  const sb = createTestSandbox({ pathname: "/game9191" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { CUSTOM_GRADE_DEFS } = sb.reg.require("visuals/grade-promo-visuals.js");
  const { createUI } = sb.reg.require("ui/create-ui.js");

  settings.moveGrading = true;
  settings.customGrades = { genius: true };
  createUI();
  assert.equal(typeof state._renderGradeVariantsModal, "function");
  state._renderGradeVariantsModal();
  const list = state.shadow.getElementById("gradeVariantsList");
  assert.ok(list && list.innerHTML.length > 0, "gradeVariantsList must render cards");
  for (const def of CUSTOM_GRADE_DEFS) {
    assert.ok(list.innerHTML.includes(`data-gv="${def.code}"`), `missing grade variant card: ${def.code}`);
  }
  assert.ok(list.innerHTML.includes('class="gv-card active" data-gv="genius"'));
});

test("Opening timing scales realistically across Bullet, Blitz, Rapid, and Classical instead of instant sub-400ms snaps", () => {
  const sb = createTestSandbox({ pathname: "/game9292" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { computeOpeningMoveDelayMs, computeHumanTiming } = sb.reg.require("analysis/human-gradient.js");

  // Box-Muller returns z=0 (exact median) when u2 = 0.25 (cos(pi/2) = 0); u1/u2=0.5 tests the fast tail (z≈-1.18).
  const medianRand = () => {
    let i = 0;
    return () => {
      // Consumed calls: optional pause/quick roll on ply>=2, then u1, then u2.
      const seq = [0.5, 0.5, 0.25];
      return seq[i++ % seq.length];
    };
  };
  const ply1Median = () => { let i = 0; return () => (i++ % 2 === 0 ? 0.5 : 0.25); };
  const bullet = computeOpeningMoveDelayMs(1, { wMs: 60000, bMs: 60000, incMs: 0 }, { randFn: ply1Median() });
  const blitz = computeOpeningMoveDelayMs(1, { wMs: 180000, bMs: 180000, incMs: 0 }, { randFn: ply1Median() });
  const rapid = computeOpeningMoveDelayMs(1, { wMs: 600000, bMs: 600000, incMs: 0 }, { randFn: ply1Median() });
  const classical = computeOpeningMoveDelayMs(1, { wMs: 1800000, bMs: 1800000, incMs: 0 }, { randFn: ply1Median() });
  assert.ok(bullet >= 600 && blitz >= 780 && rapid >= 950 && classical >= 1100, `opening medians out of range: ${bullet}/${blitz}/${rapid}/${classical}`);
  assert.ok(bullet < blitz && blitz < rapid && rapid < classical, `expected monotonic TC scaling: ${bullet} < ${blitz} < ${rapid} < ${classical}`);
  assert.ok(rapid / bullet < 1.65, `Bullet-vs-Rapid opening gap should stay compact, got ${rapid}/${bullet}`);

  const blitzFastTail = computeOpeningMoveDelayMs(1, { wMs: 180000, bMs: 180000, incMs: 0 }, { randFn: () => 0.5 });
  assert.ok(blitzFastTail >= 550, `even fast-tail blitz Black move 1 must avoid robotic snaps, got ${blitzFastTail}ms`);

  const blitzBook2 = computeOpeningMoveDelayMs(2, { wMs: 180000, bMs: 180000, incMs: 0 }, { isBook: true, randFn: medianRand() });
  const blitzBook8 = computeOpeningMoveDelayMs(8, { wMs: 180000, bMs: 180000, incMs: 0 }, { isBook: true, randFn: medianRand() });
  assert.ok(blitzBook2 >= 600 && blitzBook8 >= 900 && blitzBook8 > blitzBook2, `expected brisk rising blitz book delays: ${blitzBook2} < ${blitzBook8}`);

  settings.humanMode = true;
  state.analysisStartTime = 1000;
  const feat = { isCapture: false, isRecapture: false, givesCheck: false, isFreeCapture: false, capVal: 0, isEndgamePawnPush: false, piece: "p" };
  const ctx = { wasOurThreatSetup: false, oppCreatedThreat: false, moveSaliency: 0.4, expectationScore: 0.5, suddenReversal: false, forcedCheckTension: false };
  const land = { sharpness: 0.2, entropy: 0.5, gap12: 10, extRatio: 1.0, cliffType: "NORMAL" };
  const b1Ms = computeHumanTiming("e7e5", { type: "cp", rawVal: -30, cpMover: -30 }, feat, {}, land, {}, {}, ctx, { fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1", ply: 1, side: "b", legalCount: 20, paceMs: 2300, hasClock: true, matPhase: 0, openingFactor: 1, isScramble: false }, 180000, 0, 0);
  assert.match(state.lastTelemetryTag, /^OPEN-WAIT\*?$/);
  assert.ok(b1Ms >= 460 && b1Ms <= 1700, `Black move 1 in 3+0 must be brisk & human, got ${b1Ms}ms`);
});

test("Hide Main UI requires a one-time shortcut update (non-Alt+H) while Alt+H remains a fallback", () => {
  const sb = createTestSandbox({ pathname: "/game9393" });
  const { state, settings, DEFAULT_SETTINGS } = sb.reg.require("core/state.js");
  const { createUI } = sb.reg.require("ui/create-ui.js");

  assert.equal(DEFAULT_SETTINGS.hideUiConfirmed, false);
  settings.hideUiConfirmed = false;
  settings.uiKeybind = "Alt+H";
  state.uiVisible = true;
  createUI();

  // First attempt to hide must bounce into confirmation modal with Confirm disabled.
  const evt = { target: { checked: true } };
  state.ui.chkHideMainUi.onchange(evt);
  assert.equal(evt.target.checked, false);
  assert.equal(state.uiVisible, true, "UI must stay visible before confirmation");
  assert.equal(state.ui.hideUiConfirmModalOv.style.display, "flex");
  assert.equal(state.ui.btnHideConfirmOk.disabled, true);

  // Reject None and Alt+H so users are forced to set a real backup shortcut.
  assert.equal(state._applyHideConfirmCapturedKey("None"), false);
  assert.equal(state.ui.btnHideConfirmOk.disabled, true);
  assert.equal(state._applyHideConfirmCapturedKey("Alt+H"), false);
  assert.equal(state.ui.btnHideConfirmOk.disabled, true);

  // Valid custom shortcut enables confirmation, persists hideUiConfirmed + uiKeybind, and hides UI.
  assert.equal(state._applyHideConfirmCapturedKey("Ctrl+Shift+X"), true);
  assert.equal(state.ui.btnHideConfirmOk.disabled, false);
  state.ui.btnHideConfirmOk.onclick();
  assert.equal(settings.hideUiConfirmed, true);
  assert.equal(settings.uiKeybind, "Ctrl+Shift+X");
  assert.equal(state.uiVisible, false);
  assert.equal(state.ui.btnUiKeybind.innerText, "Ctrl+Shift+X");

  // After confirmation, subsequent hides proceed directly without reopening the modal.
  state.uiVisible = true;
  state.ui.hideUiConfirmModalOv.style.display = "none";
  state.ui.chkHideMainUi.onchange({ target: { checked: true } });
  assert.equal(state.uiVisible, false);
  assert.equal(state.ui.hideUiConfirmModalOv.style.display, "none");

  // Alt+H remains an always-on fallback in input-capture.js even when uiKeybind is customized.
  const icSrc = fs.readFileSync(path.join(REPO_ROOT, "src/main/input-capture.js"), "utf8");
  assert.match(icSrc, /if\s*\(!kind\s*&&\s*e\.altKey\s*&&\s*!e\.ctrlKey\s*&&\s*!e\.metaKey\s*&&\s*!e\.shiftKey/);
});

test("Human Timing Time Scale linearly scales clock pacing and opening delays around 1.0x default", () => {
  const sb = createTestSandbox({ pathname: "/game9494" });
  const { settings, DEFAULT_SETTINGS } = sb.reg.require("core/state.js");
  const { computeClockPacing } = sb.reg.require("analysis/dispatch.js");
  const { getHumanTimeScale, computeOpeningMoveDelayMs, computeWhiteFirstMoveDelayMs } = sb.reg.require("analysis/human-gradient.js");
  const { buildPanelHtml } = sb.reg.require("ui/templates/panel-html.js");

  assert.equal(DEFAULT_SETTINGS.humanTimeScale, 1.0);
  assert.equal(getHumanTimeScale(0.05), 0.25);
  assert.equal(getHumanTimeScale(9), 2.5);
  assert.equal(getHumanTimeScale(NaN), 1.0);

  const scr = { threshMs: 13000, minMs: 200, maxMs: 700 };
  const pFast = computeClockPacing(180000, 180000, 0.25, scr, true, 0.5).paceMs;
  const pBase = computeClockPacing(180000, 180000, 0.25, scr, true, 1.0).paceMs;
  const pSlow = computeClockPacing(180000, 180000, 0.25, scr, true, 2.0).paceMs;
  assert.ok(pFast < pBase && pBase < pSlow, `expected monotonic pace scaling: ${pFast} < ${pBase} < ${pSlow}`);
  assert.ok(Math.abs(pSlow / pBase - 2.0) < 0.05 && Math.abs(pFast / pBase - 0.5) < 0.05);

  const ply1Median = () => { let i = 0; return () => (i++ % 2 === 0 ? 0.5 : 0.25); };
  const oFast = computeOpeningMoveDelayMs(1, { wMs: 180000, bMs: 180000, incMs: 0 }, { randFn: ply1Median(), timeScale: 0.5 });
  const oBase = computeOpeningMoveDelayMs(1, { wMs: 180000, bMs: 180000, incMs: 0 }, { randFn: ply1Median(), timeScale: 1.0 });
  const oSlow = computeOpeningMoveDelayMs(1, { wMs: 180000, bMs: 180000, incMs: 0 }, { randFn: ply1Median(), timeScale: 2.0 });
  assert.ok(oFast < oBase && oBase < oSlow, `expected monotonic opening scaling: ${oFast} < ${oBase} < ${oSlow}`);

  const wFast = computeWhiteFirstMoveDelayMs({ wMs: 180000, incMs: 0 }, false, ply1Median(), 0.5);
  const wSlow = computeWhiteFirstMoveDelayMs({ wMs: 180000, incMs: 0 }, false, ply1Median(), 2.0);
  assert.ok(wFast < wSlow);

  settings.humanMode = true;
  const html = buildPanelHtml({
    STOCKFISH_ICON: "<svg></svg>",
    initLayout: "double",
    savedW: "560px",
    savedH: "auto",
    initSize: { w: "560px", h: "auto", minW: 500 },
    reportGeom: { x: "auto", y: 64, w: "276px", h: "auto", minW: 240, minH: 180, right: 340 },
    isMini: false
  });
  assert.ok(html.includes('id="rowHumanTimeScale"') && html.includes('id="inpHumanTimeScale"') && html.includes('id="lblHumanTimeScale"'));
  assert.ok(html.includes('data-i18n="htsScaleLow"') && html.includes('data-i18n="htsScaleMid"') && html.includes('data-i18n="htsScaleHigh"'));
});

test("Main panel modularly nests dependent settings inside their parent toggles", () => {
  const sb = createTestSandbox({ pathname: "/game9595" });
  const { settings } = sb.reg.require("core/state.js");
  const { buildPanelHtml } = sb.reg.require("ui/templates/panel-html.js");

  const render = () => buildPanelHtml({
    STOCKFISH_ICON: "<svg></svg>",
    initLayout: "double",
    savedW: "560px",
    savedH: "auto",
    initSize: { w: "560px", h: "auto", minW: 500 },
    reportGeom: { x: "auto", y: 64, w: "276px", h: "auto", minW: 240, minH: 180, right: 340 },
    isMini: false
  });

  settings.engineMode = "local";
  settings.openingBook = false;
  settings.autoMove = false;
  const offHtml = render();
  assert.match(offHtml, /id="rowAutoFallback"[^>]*display:none;/, "Auto-Switch must hide in Local mode");
  assert.match(offHtml, /id="rowOpeningBookOpts"[^>]*display:none;/, "Openings button must hide when Opening Book is off");
  assert.match(offHtml, /id="rowAutoMoveOpts"[^>]*display:none;/, "Auto-Move subpanel must hide when Auto-Move is off");
  assert.ok(offHtml.includes('data-fold="autoMove"'), "Auto-Move subpanel should have a fold chevron");

  // Verify exact structural nesting order inside parent groups.
  assert.ok(offHtml.indexOf('id="rowAutoMoveOpts"') < offHtml.indexOf('id="rowSimulateMouse"'));
  assert.ok(offHtml.indexOf('id="rowSimMouseOpts"') < offHtml.indexOf('id="rowHover"'));
  assert.ok(offHtml.indexOf('id="rowHover"') < offHtml.indexOf('id="rowPremove"'));
  assert.ok(offHtml.indexOf('id="rowPremove"') < offHtml.indexOf('id="rowDelayWindow"'));
  assert.ok(offHtml.indexOf('id="rowHumanSubWrap"') < offHtml.indexOf('id="clockDisplay"'));
  assert.ok(offHtml.indexOf('id="clockDisplay"') < offHtml.indexOf('id="rowScrambleMode"'));
  assert.ok(offHtml.includes('data-i18n="sectMoveExec"') && offHtml.includes('data-i18n="sectHumanTiming"') && offHtml.includes('data-i18n="sectMatchAuto"'));

  settings.engineMode = "cloud";
  settings.openingBook = true;
  settings.autoMove = true;
  const onHtml = render();
  assert.match(onHtml, /id="rowAutoFallback"[^>]*display:flex;/);
  assert.match(onHtml, /id="rowOpeningBookOpts"[^>]*display:flex;/);
  assert.match(onHtml, /id="rowAutoMoveOpts"[^>]*display:flex;/);
});

test("Compact Height overhauls full panel spacing, Very Compact density exists, Rematch decline chance works, and Custom Opening Book parses PGN/TXT/JSON", () => {
  const sb = createTestSandbox({ pathname: "/game9696" });
  const { settings, DEFAULT_SETTINGS } = sb.reg.require("core/state.js");
  const { shouldDeclineRematch } = sb.reg.require("automation/auto-queue.js");
  const { OpeningBook } = sb.reg.require("chess/openings-book.js");
  const { buildPanelHtml } = sb.reg.require("ui/templates/panel-html.js");

  // 1) Compact Height + Very Compact density
  const css = fs.readFileSync(path.join(REPO_ROOT, "src/ui/styles.css"), "utf8");
  assert.ok(css.includes('[data-density="ultra"]'), "Very Compact density CSS must exist");
  assert.ok(css.includes('[data-compact="true"]:not(.minified) .switch-pill'), "Compact Height must compact switches/rows/sub-panels");

  // 2) Auto-Rematch decline chance
  assert.equal(DEFAULT_SETTINGS.autoRematchDeclineChance, 0);
  assert.equal(shouldDeclineRematch(0, () => 0.0), false);
  assert.equal(shouldDeclineRematch(100, () => 0.99), true);
  assert.equal(shouldDeclineRematch(40, () => 0.2), true);
  assert.equal(shouldDeclineRematch(40, () => 0.6), false);

  // 3) Custom Opening Book parser (PGN, TXT lines, JSON array, JSON moves map, invalid)
  const pgnRes = OpeningBook.parseCustomBook('[Event "Test"]\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 1-0\n\n[Event "Test2"]\n1. d4 d5 2. c4 e6 *', "my-repertoire.pgn");
  assert.equal(pgnRes.ok, true);
  assert.equal(pgnRes.meta.name, "my-repertoire.pgn");
  assert.ok(pgnRes.meta.posCount >= 8);
  const startKey = OpeningBook.epdKey("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
  assert.ok(pgnRes.moves[startKey].some((m) => m[0] === "e2e4"));
  assert.ok(pgnRes.moves[startKey].some((m) => m[0] === "d2d4"));

  const nestedTokens = OpeningBook.stripMoveTokens("1. e4 e5 (1... c5 (2. Nf3 d6)) ; sideline\n2. Nf3 Nc6 1-0");
  assert.deepEqual(Array.from(nestedTokens), ["e4", "e5", "Nf3", "Nc6"]);

  const jsonRes = OpeningBook.parseCustomBook(JSON.stringify(["1. c4 e5 2. Nc3 Nf6"]), "english.json");
  assert.equal(jsonRes.ok, true);
  assert.equal(jsonRes.moves[startKey][0][0], "c2c4");

  assert.equal(OpeningBook.parseCustomBook("not valid moves zzz", "bad.txt").ok, false);

  settings.customBookEnabled = true;
  OpeningBook.customMoves = jsonRes.moves;
  assert.equal(OpeningBook.pickCustomMove("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1").uci, "c2c4");

  const html = buildPanelHtml({
    STOCKFISH_ICON: "<svg></svg>",
    initLayout: "double",
    savedW: "560px",
    savedH: "auto",
    initSize: { w: "560px", h: "auto", minW: 500 },
    reportGeom: { x: "auto", y: 64, w: "276px", h: "auto", minW: 240, minH: 180, right: 340 },
    isMini: false
  });
  assert.ok(html.includes('value="ultra"'), "Very Compact option must render in Advanced UI");
  assert.ok(html.includes('id="inpRematchDecline"') && html.includes('id="lblRematchDecline"'));
  assert.ok(html.includes('id="btnCustomBookUpload"') && html.includes('id="inpCustomBookFile"') && html.includes('id="lblCustomBookStatus"'));
});

test("Rapid timing avoids sub-780ms snaps, mobile skips phantom drag lead, clocks reject seconds-scaled game.clocks, and iOS skips auto WASM workers", () => {
  const sb = createTestSandbox({ pathname: "/game9797" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { computeHumanTiming } = sb.reg.require("analysis/human-gradient.js");
  const { readRawClocks } = sb.reg.require("analysis/clocks.js");

  // 1) Rapid 10+0 middlegame routine/FLOW moves keep realistic >=780ms floor instead of 0.2-0.4s snaps.
  settings.humanMode = true;
  state.analysisStartTime = 1000;
  state.timingRegime = "FLOW";
  state.regimeMovesLeft = 4;
  state.flowStreak = 3;
  const origRand = sb.ctx.Math.random;
  sb.ctx.Math.random = () => 0.5;
  try {
    const trRapid = {
      fen: "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 4 10",
      ply: 20, side: "b", legalCount: 28, paceMs: 4000, hasClock: true, matPhase: 0.25, openingFactor: 0, isScramble: false
    };
    const ctx = { wasOurThreatSetup: false, oppCreatedThreat: false, moveSaliency: 0.45, expectationScore: 0.55, suddenReversal: false, forcedCheckTension: false };
    const land = { sharpness: 0.25, entropy: 0.5, gap12: 15, extRatio: 1.0, cliffType: "NORMAL" };
    const recapMs = computeHumanTiming("d7d6", { type: "cp", rawVal: 0, cpMover: 0 }, { piece: "p", isCapture: true, isRecapture: true, givesCheck: false, isFreeCapture: false, capVal: 1, isEndgamePawnPush: false }, {}, land, {}, {}, ctx, trRapid, 600000, 0, 0);
    assert.ok(recapMs >= 780, `Rapid Black recapture must stay >=780ms, got ${recapMs}ms`);
  } finally {
    sb.ctx.Math.random = origRand;
  }

  // 2) Seconds-formatted game.clocks (600) must not override DOM clock reading (10:00 = 600000ms).
  const wEl = sb.makeEl("DIV"); wEl.textContent = "10:00";
  const bEl = sb.makeEl("DIV"); bEl.textContent = "9:55";
  const origQS = sb.document.querySelector.bind(sb.document);
  sb.document.querySelector = (sel) => {
    if (String(sel).includes("clock-white")) return wEl;
    if (String(sel).includes("clock-black")) return bEl;
    return origQS(sel);
  };
  try {
    const clks = readRawClocks({ clocks: { 1: 600, 2: 595 } });
    assert.equal(clks.wMs, 600000);
    assert.equal(clks.bMs, 595000);
  } finally {
    sb.document.querySelector = origQS;
  }

  // 3) iOS detection skips phantom simLead subtraction and blocks automatic background WASM engine/grader spawns.
  const prevNav = sb.ctx.navigator;
  sb.ctx.navigator = { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1", maxTouchPoints: 5 };
  try {
    const cfg = sb.reg.require("core/config.js");
    assert.equal(cfg.isIosDevice(), true);
    settings.autoMove = true;
    settings.simulateMouse = true;
    assert.equal(cfg.isSimMouseOn(), true);
    assert.equal(cfg.shouldLeadSimMouse(), false, "mobile/iOS must not subtract skipped mouse-drag lead time");

    settings.engineMode = "cloud";
    settings.moveGrading = true;
    state.graderEngine = null;
    state.graderLoading = false;
    sb.reg.require("engines/grader.js").initGraderEngine();
    assert.equal(state.graderLoading, false, "iOS must skip automatic background grader worker even in Cloud mode");

    settings.engineMode = "local";
    state.engineLoadingInProgress = false;
    sb.reg.require("engines/loader.js").loadLocalEngine(false);
    assert.equal(state.engineLoadingInProgress, false, "iOS must not auto-spawn local WASM/ONNX worker on page load");
    assert.equal(sb.reg.require("engines/engine-core.js").recoverLocalEngineCrash("Out of memory"), false, "iOS must not respawn crashed workers in a loop");
  } finally {
    sb.ctx.navigator = prevNav;
  }
});

test("Human Mode avoids 0.00s pending reset, loadSettings skips legacy scrambleMode override, and tactical sequences think longer", () => {
  const sb = createTestSandbox({ pathname: "/game9898" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { computeHumanTiming } = sb.reg.require("analysis/human-gradient.js");
  const { loadSettings } = sb.reg.require("core/storage.js");

  // 1) Legacy humanMode without saved scrambleMode must NOT silently turn Scramble Mode on.
  sb.ctx.localStorage.setItem("bot_humanMode", JSON.stringify(true));
  sb.ctx.localStorage.removeItem("bot_scrambleMode");
  settings.scrambleMode = false;
  loadSettings();
  assert.equal(settings.humanMode, true);
  assert.equal(settings.scrambleMode, false, "loadSettings must not auto-enable scrambleMode when unset");

  // 2) Pending Human Mode analysis must not flash 0.00s or arm immediate moveTargetTime.
  const dispatchSrc = fs.readFileSync(path.join(REPO_ROOT, "src/analysis/dispatch.js"), "utf8");
  assert.match(dispatchSrc, /state\.moveTargetTime = Infinity;\s*state\.calculatedDelay = "\.\.\.";/);

  // 3) Tactical sequences (TACTIC-START / TACTIC-SEQ) get extended think times while staying capped <=14s.
  settings.humanMode = true;
  state.analysisStartTime = 1000;
  state.timingRegime = "EVAL";
  state.regimeMovesLeft = 3;
  state.lastTankPly = -20;
  state.tacticalChainLeft = 0;

  const origRand = sb.ctx.Math.random;
  // Median Box-Muller draw (u2 = 0.25 => z = 0).
  let ri = 0;
  sb.ctx.Math.random = () => (ri++ % 2 === 0 ? 0.5 : 0.25);
  try {
    const trTac = {
      fen: "r1bq1rk1/ppp2ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 10",
      ply: 20, side: "w", legalCount: 28, paceMs: 4000, hasClock: true, matPhase: 0.25, openingFactor: 0, isScramble: false
    };
    const ctx = { wasOurThreatSetup: false, oppCreatedThreat: false, moveSaliency: 0.45, expectationScore: 0.45, suddenReversal: false, forcedCheckTension: false };
    const land = { sharpness: 0.62, entropy: 0.9, gap12: 110, extRatio: 1.5, cliffType: "NORMAL" };
    const tacFeat = { piece: "b", isCapture: true, isRecapture: false, isSacrifice: true, givesCheck: true, isFreeCapture: false, capVal: 1, isEndgamePawnPush: false };

    const startMs = computeHumanTiming("c4f7", { type: "cp", rawVal: 220, cpMover: 220 }, tacFeat, {}, land, {}, {}, ctx, trTac, 600000, 0, 0);
    assert.match(state.lastTelemetryTag, /^TACTIC-START\*?$/);
    assert.ok(startMs >= 5500 && startMs <= 14000, `TACTIC-START in 10+0 Rapid should be 5.5-14s, got ${startMs}ms`);
    assert.equal(state.tacticalSeqLen, 7, "sacrifice tactical sequence should span 7 plies");
    assert.equal(state.tacticalChainLeft, 6, "sacrifice tactical chain should have 6 follow-up plies remaining");

    const seqMs = computeHumanTiming("f3g5", { type: "cp", rawVal: 210, cpMover: 210 }, { ...tacFeat, isSacrifice: false }, {}, land, {}, {}, ctx, { ...trTac, ply: 22 }, 590000, 0, 0);
    assert.match(state.lastTelemetryTag, /^TACTIC-SEQ\*?$/);
    assert.ok(seqMs >= 3800 && seqMs <= 14000, `TACTIC-SEQ in 10+0 Rapid should be 3.8-14s, got ${seqMs}ms`);
    assert.ok(seqMs <= Math.max(startMs * 1.15, 7000), `off-script TACTIC-SEQ should stay anchored near start (${startMs}ms), got ${seqMs}ms`);

    const plannedSeqMs = computeHumanTiming("g5f7", { type: "cp", rawVal: 240, cpMover: 240 }, { ...tacFeat, isSacrifice: false, isCapture: true }, {}, land, {}, {}, ctx, { ...trTac, ply: 24, onPlannedLine: true }, 585000, 0, 0);
    assert.match(state.lastTelemetryTag, /^TACTIC-SEQ\*?$/);
    assert.ok(plannedSeqMs < seqMs, `planned forcing follow-up (${plannedSeqMs}ms) should taper faster than off-script step (${seqMs}ms)`);
  } finally {
    sb.ctx.Math.random = origRand;
  }
});

test("SimCursor thinking arrows yield to premoves and scale down cleanly at low clock time", () => {
  const sb = createTestSandbox({ pathname: "/game9999" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { SimCursor } = sb.reg.require("visuals/sim-cursor.js");

  settings.localPerfPreset = "high";
  settings.simThinkMarkings = true;
  settings.autoMove = true;
  settings.simulateMouse = true;
  state.playingAs = 2;
  state.lastSentFEN = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
  state.currentPV = ["e7e5", "g1f3", "b8c6", "f1b5", "a7a6"];

  // 1) Premove busy guard catches placed/pending/state/grace flags so arrows never cancel premoves.
  state._premovePlaced = { move: "e7e5", oppFen: state.lastSentFEN };
  assert.equal(SimCursor._isPremoveBusy(), true);
  state._premovePlaced = null;
  state._premovePending = { move: "e7e5", oppFen: state.lastSentFEN, at: 10 };
  assert.equal(SimCursor._isPremoveBusy(), true);
  state._premovePending = null;
  assert.equal(SimCursor._isPremoveBusy(), false);

  // 2) Low clock time scales max markings down and suppresses opp-turn markings <=12s and all markings <=6s.
  const origQS = sb.document.querySelector.bind(sb.document);
  const wEl = sb.makeEl("DIV");
  const bEl = sb.makeEl("DIV");
  sb.document.querySelector = (sel) => {
    if (String(sel).includes("clock-white")) return wEl;
    if (String(sel).includes("clock-black")) return bEl;
    return origQS(sel);
  };
  try {
    wEl.textContent = "0:05"; bEl.textContent = "0:05";
    assert.equal(SimCursor._buildMarkingPlan("e7e5", [{ move: "e7e5" }], 3000).length, 0, "<=6s must draw 0 arrows");
    assert.equal(SimCursor._buildOppMarkingPlan(state.lastSentFEN).length, 0, "<=6s must draw 0 opp arrows");

    wEl.textContent = "0:10"; bEl.textContent = "0:10";
    assert.ok(SimCursor._buildMarkingPlan("e7e5", [{ move: "e7e5" }], 3000).length <= 1, "6-12s must cap at 1 mark");
    assert.equal(SimCursor._buildOppMarkingPlan(state.lastSentFEN).length, 0, "6-12s must skip opp-turn marks");

    wEl.textContent = "0:20"; bEl.textContent = "0:20";
    assert.ok(SimCursor._buildMarkingPlan("e7e5", [{ move: "e7e5" }], 4000).length <= 2, "12-25s must cap at 2 marks");

    wEl.textContent = "0:45"; bEl.textContent = "0:45";
    assert.ok(SimCursor._buildMarkingPlan("e7e5", [{ move: "e7e5" }], 4000).length <= 4, "25-60s High perf must cap at 4 marks");
    assert.ok(SimCursor._getLiveClockProfile().freqMult > 1.0, "lower clocks must space arrows further apart");
  } finally {
    sb.document.querySelector = origQS;
  }
});

test("Force Opening follows closest selected line past human ply caps and prioritizes enabled Custom Opening Chains", () => {
  const sb = createTestSandbox({ pathname: "/game9101" });
  const { settings } = sb.reg.require("core/state.js");
  const { OpeningRepertoire, OPENING_CATALOG } = sb.reg.require("chess/openings-repertoire.js");

  // Disable all catalog openings except London System as White.
  const onlyLondon = {};
  for (const op of OPENING_CATALOG) onlyLondon[op.id] = { w: op.id === "london_system", b: false };
  settings.openingBook = true;
  settings.forceOpening = true;
  settings.humanMode = true;
  settings.humanPreset = "beginner";
  settings.openingToggles = onlyLondon;
  settings.customOpeningChains = [];

  // Off-book reply 1...b6 after 1. d4: Force Opening must still continue London with 2. Bf4 or 2. Nf3.
  const after1d4b6 = "rn1qkbnr/pbpppppp/1p6/8/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 2";
  // Standard position after 1. d4 b6 (bishop still on c8)
  const offBookFen = "rnbqkbnr/p1pppppp/1p6/8/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 2";
  const hit = OpeningRepertoire.pickMove(offBookFen);
  assert.ok(hit && (hit.uci === "c1f4" || hit.uci === "g1f3"), `Expected forced London continuation, got ${hit?.uci}`);
  assert.equal(hit.tag, "FORCE-OPEN");

  // Custom chain takes exact priority over catalog openings.
  settings.customOpeningChains = [{ id: "my_c4", name: "My English", line: "1. c4 e5 2. Nc3", w: true, b: false }];
  OpeningRepertoire.ensureCustomChainsIndex();
  const startHit = OpeningRepertoire.pickMove("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
  assert.equal(startHit.uci, "c2c4");
  assert.equal(startHit.tag, "CHAIN");
  // Even after off-book 1...h6, Force Opening keeps playing the custom chain (2. Nc3).
  const offChainHit = OpeningRepertoire.pickMove("rnbqkbnr/ppppppp1/7p/8/2P5/8/PP1PPPPP/RNBQKBNR w KQkq - 0 2");
  assert.equal(offChainHit.uci, "b1c3");
  assert.equal(offChainHit.tag, "CHAIN*");
  // Sanity: suppress unused warning
  assert.ok(after1d4b6.length > 0);
});

test("Hyper-Brilliancy and Focus modes enforce win%-loss bounds, reject unverified blunders & partial evalMaps, preserve mates, and differentiate styles", () => {
  const sb = createTestSandbox({ pathname: "/game9202" });
  const { settings } = sb.reg.require("core/state.js");
  const { pickFocusMove, pickMaiaFocusMove, scoreFocusCandidate } = sb.reg.require("visuals/pv-multibest.js");
  const { analyzeBoardGeometry } = sb.reg.require("analysis/human-gradient.js");
  const { fenToBoard64 } = sb.reg.require("chess/board-fen.js");

  // Position where White can play a quiet move or sacrifice bishop on f7 with check (Bxf7+)
  const fen = "r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4";
  settings.humanMode = false;
  settings.engineFocus = "hyper_brilliant";

  // Sound sacrifice within win% cap (+3.20 -> +2.75 = ~3.1% winLoss) beats quiet move.
  const mpvSound = {
    1: { move: "d2d3", type: "cp", rawVal: 320, whiteVal: 320, cpMover: 320, depth: 16 },
    2: { move: "c4f7", type: "cp", rawVal: 275, whiteVal: 275, cpMover: 275, depth: 16 },
    3: { move: "d1e2", type: "cp", rawVal: 90, whiteVal: 90, cpMover: 90, depth: 16 }
  };
  assert.equal(pickFocusMove("d2d3", mpvSound, fen).move, "c4f7", "Hyper-Brilliancy should pick sound sacrificial check");

  // Inaccurate/losing sacrifices (+3.20 -> +1.80 or +10.00 -> +1.85 or -0.50) must be REJECTED.
  assert.equal(pickFocusMove("d2d3", {
    1: { move: "d2d3", type: "cp", rawVal: 320, whiteVal: 320, cpMover: 320, depth: 16 },
    2: { move: "c4f7", type: "cp", rawVal: 180, whiteVal: 180, cpMover: 180, depth: 16 }
  }, fen).move, "d2d3", "must reject sacrifice with >4% win loss");
  assert.equal(pickFocusMove("d2d3", {
    1: { move: "d2d3", type: "cp", rawVal: 1000, whiteVal: 1000, cpMover: 1000, depth: 16 },
    2: { move: "c4f7", type: "cp", rawVal: 185, whiteVal: 185, cpMover: 185, depth: 16 }
  }, fen).move, "d2d3", "must never throw +10 winning advantage down to +1.85");
  assert.equal(pickFocusMove("d2d3", {
    1: { move: "d2d3", type: "cp", rawVal: 300, whiteVal: 300, cpMover: 300, depth: 16 },
    2: { move: "c4f7", type: "cp", rawVal: -50, whiteVal: -50, cpMover: -50, depth: 16 }
  }, fen).move, "d2d3", "must reject sacrifice that loses advantage");

  // Must never drop forced mate-in-3 for a non-mate, and must ignore stale shallow lines.
  assert.equal(pickFocusMove("d2d3", {
    1: { move: "d2d3", type: "mate", rawVal: 3, whiteVal: 3, cpMover: 29700, depth: 16 },
    2: { move: "c4f7", type: "cp", rawVal: 600, whiteVal: 600, cpMover: 600, depth: 16 }
  }, fen).move, "d2d3", "must never throw away a forced mate");
  assert.equal(pickFocusMove("d2d3", {
    1: { move: "d2d3", type: "cp", rawVal: 120, whiteVal: 120, cpMover: 120, depth: 16 },
    2: { move: "c4f7", type: "cp", rawVal: 110, whiteVal: 110, cpMover: 110, depth: 10 }
  }, fen).move, "d2d3", "must reject stale shallow MultiPV line");

  // Brilliant Hunter requires an actual sound sacrifice within <=2.0% winLoss.
  settings.engineFocus = "brilliant";
  assert.equal(pickFocusMove("d2d3", {
    1: { move: "d2d3", type: "cp", rawVal: 50, whiteVal: 50, cpMover: 50, depth: 16 },
    2: { move: "c4f7", type: "cp", rawVal: 32, whiteVal: 32, cpMover: 32, depth: 16 }
  }, fen).move, "c4f7", "Brilliant Hunter picks real sound sac within 2% winLoss");
  assert.equal(pickFocusMove("d2d3", {
    1: { move: "d2d3", type: "cp", rawVal: 50, whiteVal: 50, cpMover: 50, depth: 16 },
    2: { move: "c4f7", type: "cp", rawVal: -5, whiteVal: -5, cpMover: -5, depth: 16 }
  }, fen).move, "d2d3", "Brilliant Hunter rejects sac exceeding 2% winLoss");

  // Maia-3 Human Focus: verified map keeps sound sac, rejects inaccurate sac, blocks unverified partial-map candidates,
  // and blocks ALL unverified hanging pieces when evalMap is null.
  const maiaCands = [
    { uci: "d2d3", probability: 0.45 },
    { uci: "c4f7", probability: 0.12 },
    { uci: "d1h5", probability: 0.08 }
  ];
  const goodMap = new Map([
    ["d2d3", { type: "cp", rawVal: 310, cpMover: 310 }],
    ["c4f7", { type: "cp", rawVal: 270, cpMover: 270 }]
  ]);
  const badMap = new Map([
    ["d2d3", { type: "cp", rawVal: 310, cpMover: 310 }],
    ["c4f7", { type: "cp", rawVal: 120, cpMover: 120 }]
  ]);
  const partialMap = new Map([
    ["d2d3", { type: "cp", rawVal: 100, cpMover: 100 }]
  ]);
  assert.equal(pickMaiaFocusMove(maiaCands, fen, "hyper_brilliant", goodMap).uci, "c4f7");
  assert.equal(pickMaiaFocusMove(maiaCands, fen, "hyper_brilliant", badMap).uci, "d2d3");
  assert.equal(pickMaiaFocusMove(maiaCands, fen, "hyper_brilliant", partialMap).uci, "d2d3", "unverified move absent from partial evalMap must be skipped");
  assert.equal(pickMaiaFocusMove(maiaCands, fen, "hyper_brilliant", null).uci, "d2d3", "without evalMap, unverified hanging Bxf7+ must be blocked");
  assert.equal(pickMaiaFocusMove(maiaCands, fen, "tal", null).uci, "d2d3", "without evalMap, Tal must not blindly hang pieces");

  // Safety favors castling over quiet retreat; Conversion favors queen trade when ahead, avoids when behind.
  const b64 = fenToBoard64(fen);
  const geom = analyzeBoardGeometry(b64, "w");
  assert.ok(
    scoreFocusCandidate("e1g1", b64, "w", 7, "safety", geom, null, 0).fScore >
    scoreFocusCandidate("c4b3", b64, "w", 7, "safety", geom, null, 0).fScore,
    "Safety should prefer castling over quiet bishop retreat"
  );
  const qtFen = "r3k2r/ppp2ppp/2n5/3q4/3Q4/2N5/PPP2PPP/R3K2R w KQkq - 0 12";
  const qtB64 = fenToBoard64(qtFen);
  const qtGeom = analyzeBoardGeometry(qtB64, "w");
  assert.ok(
    scoreFocusCandidate("d4d5", qtB64, "w", 23, "conversion", qtGeom, null, 250).fScore >
    scoreFocusCandidate("d4d5", qtB64, "w", 23, "conversion", qtGeom, null, -250).fScore,
    "Conversion must favor queen trades when ahead and avoid them when behind"
  );
});

test("SimCursor & MouseMods morph into realistic OS open/grabbing hands and custom grip states over own pieces", () => {
  const sb = createTestSandbox({ pathname: "/game9707" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { MouseMods } = sb.reg.require("features/studio-mods.js");
  const { SimCursor } = sb.reg.require("visuals/sim-cursor.js");

  // Realistic OS cursors produce distinct normal / grab / grabbing SVGs with clean sculpted contours (no fused zero-width vertical spikes).
  for (const shape of ["arrow", "win_dark", "mac", "linux_adwaita", "chromeos"]) {
    const idleSvg = MouseMods.getShapeSvg(shape, "#000000", "#ffffff", "normal");
    const grabSvg = MouseMods.getShapeSvg(shape, "#000000", "#ffffff", "grab");
    const draggingSvg = MouseMods.getShapeSvg(shape, "#000000", "#ffffff", "grabbing");
    assert.notEqual(idleSvg, grabSvg, `${shape} grab must differ from normal`);
    assert.notEqual(grabSvg, draggingSvg, `${shape} grabbing must differ from grab`);
    assert.ok(!/V\d+\.\d+V\d+\.\d+/.test(grabSvg), `${shape} grab SVG must not contain fused zero-width V..V finger spikes`);
    assert.ok(!/V\d+\.\d+V\d+\.\d+/.test(draggingSvg), `${shape} grabbing SVG must not contain fused zero-width V..V finger spikes`);
    if (shape === "mac") {
      assert.ok(grabSvg.includes('fill="#ffffff"') && draggingSvg.includes('fill="#ffffff"'), "macOS hands must stay white gloved");
    }
  }

  // Custom shapes morph distinctly across normal / grab / grabbing.
  for (const shape of ["hand", "crosshair", "dot", "ring"]) {
    const idleSvg = MouseMods.getShapeSvg(shape, "#38bdf8", "#082f49", "normal");
    const grabSvg = MouseMods.getShapeSvg(shape, "#38bdf8", "#082f49", "grab");
    const draggingSvg = MouseMods.getShapeSvg(shape, "#38bdf8", "#082f49", "grabbing");
    assert.notEqual(idleSvg, grabSvg, `${shape} grab must differ from normal`);
    assert.notEqual(grabSvg, draggingSvg, `${shape} grabbing must differ from grab`);
  }

  // Piece hover detection honors board orientation and only grabs user's own pieces.
  const boardEl = sb.makeEl("CG-BOARD");
  let flipped = false;
  boardEl.getBoundingClientRect = () => ({ left: 0, top: 0, right: 800, bottom: 800, width: 800, height: 800 });
  Object.defineProperty(boardEl, "className", { get: () => (flipped ? "orientation-black" : "orientation-white") });
  boardEl.closest = () => (flipped ? { classList: { contains: (c) => c === "orientation-black" } } : null);
  const origQS = sb.document.querySelector.bind(sb.document);
  sb.document.querySelector = (sel) => (String(sel).includes("cg-board") ? boardEl : origQS(sel));
  try {
    settings.autoMove = true;
    settings.simulateMouse = true;
    state.playingAs = 1; // White
    state.lastSeenFEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    SimCursor._hoverRectAt = 0;

    // White pawn on e2 (unflipped: col 4, row 6 -> x=450, y=650)
    assert.equal(SimCursor.isPointOverPiece(450, 650), true, "White piece should trigger grab hover");
    // Empty center square e4 (col 4, row 4 -> x=450, y=450)
    assert.equal(SimCursor.isPointOverPiece(450, 450), false, "Empty square must stay pointer");
    // Black pawn on e7 (col 4, row 1 -> x=450, y=150)
    assert.equal(SimCursor.isPointOverPiece(450, 150), false, "Opponent piece must stay pointer");

    // Flipped as Black: Black pawn on e7 is now at row 6 (y=650)
    state.playingAs = 2;
    flipped = true;
    SimCursor._hoverRectAt = 0;
    assert.equal(SimCursor.isPointOverPiece(450, 650), true, "Flipped Black piece should trigger grab hover");
    assert.equal(SimCursor.isPointOverPiece(450, 150), false, "Flipped White piece must stay pointer");
  } finally {
    sb.document.querySelector = origQS;
  }
});

test("findCcHitTarget prefers exact .piece element when lifting a piece and Chess.com curved drag dispatches real press/move/release", () => {
  const sb = createTestSandbox({ pathname: "/game/live/9808" });
  sb.ctx.location.hostname = "www.chess.com";
  sb.ctx.location.href = "https://www.chess.com/game/live/9808";
  sb.ctx.MouseEvent = class MockME { constructor(type, init = {}) { this.type = type; Object.assign(this, init); } };
  sb.ctx.PointerEvent = class MockPE { constructor(type, init = {}) { this.type = type; Object.assign(this, init); } };
  sb.ctx.unsafeWindow = { MouseEvent: sb.ctx.MouseEvent, PointerEvent: sb.ctx.PointerEvent, document: sb.document };
  const { findCcHitTarget, dispatchBoardHoverPress, dispatchBoardHoverMove, dispatchBoardHoverRelease } = sb.reg.require("automation/hover-premove.js");
  const { state } = sb.reg.require("core/state.js");

  const boardEl = sb.makeEl("WC-CHESS-BOARD");
  const pieceEl = sb.makeEl("DIV");
  const fired = [];
  pieceEl.dispatchEvent = (ev) => { fired.push(`piece:${ev.type}:${ev.buttons ?? 0}`); return true; };
  boardEl.dispatchEvent = (ev) => { fired.push(`board:${ev.type}:${ev.buttons ?? 0}`); return true; };
  boardEl.querySelector = (sel) => (String(sel).includes(".piece.square-52") ? pieceEl : null);
  boardEl.shadowRoot = {
    elementFromPoint: () => boardEl,
    contains: (el) => el === boardEl || el === pieceEl,
    querySelector: (sel) => (String(sel).includes(".piece.square-52") ? pieceEl : null)
  };
  state.board = boardEl;
  // Without preferPiece, elementFromPoint hits boardEl; with preferPiece=true, it grabs the exact e2 piece element (.square-52).
  assert.equal(findCcHitTarget(boardEl, { x: 450, y: 650 }, "e2", false), boardEl);
  assert.equal(findCcHitTarget(boardEl, { x: 450, y: 650 }, "e2", true), pieceEl);

  dispatchBoardHoverPress(boardEl, { x: 450, y: 650 }, "e2");
  dispatchBoardHoverMove(boardEl, { x: 450, y: 500 }, 1);
  dispatchBoardHoverRelease(boardEl, { x: 450, y: 450 }, null, false, "e4");
  assert.ok(fired.some((s) => s.startsWith("piece:mousedown:1") || s.startsWith("piece:pointerdown:1")), `expected press on piece element, got ${fired.join(", ")}`);
  assert.ok(fired.some((s) => s.startsWith("piece:mousemove:1") || s.startsWith("piece:pointermove:1")), `expected drag move events captured on piece element, got ${fired.join(", ")}`);
  assert.ok(fired.some((s) => s.startsWith("piece:mouseup:0") || s.startsWith("piece:pointerup:0")), `expected release events captured on piece element, got ${fired.join(", ")}`);
});

test("Ad remover injects hiding styles, removes sidebar & game-over ads, preserves non-ad actions, and applies on both Chess.com and Lichess", () => {
  // Lichess also applies ad removal cleanly.
  const sbLi = createTestSandbox({ pathname: "/game1234" });
  const liCos = sbLi.reg.require("features/cosmetics-streamer.js");
  assert.equal(liCos.injectAdBlockStyles(), true);
  assert.ok(sbLi.document.head.children.some((c) => c.id === "sf-adblock-styles"));
  const liRemoved = [];
  const liAd = sbLi.makeEl("DIV");
  liAd.id = "google_ads_iframe_li";
  liAd.remove = () => { liRemoved.push("google_ads_iframe_li"); };
  const origLiQSA = sbLi.document.querySelectorAll.bind(sbLi.document);
  sbLi.document.querySelectorAll = (sel) => (String(sel).includes("#board-layout-ad") ? [liAd] : origLiQSA(sel));
  try {
    assert.equal(liCos.removeAdsFromDom(), 1);
    assert.deepEqual(liRemoved, ["google_ads_iframe_li"]);
  } finally {
    sbLi.document.querySelectorAll = origLiQSA;
  }

  // Chess.com injects #sf-adblock-styles and strips ad nodes cleanly.
  const sbCc = createTestSandbox({ pathname: "/game/live/1234" });
  sbCc.ctx.location.hostname = "www.chess.com";
  sbCc.ctx.location.href = "https://www.chess.com/game/live/1234";
  const ccCos = sbCc.reg.require("features/cosmetics-streamer.js");

  const removed = [];
  const makeAdNode = (id, hasRealAction = false) => {
    const n = sbCc.makeEl("DIV");
    n.id = id;
    n.remove = () => { removed.push(id); };
    n.querySelector = (sel) => (hasRealAction && String(sel).includes("button") ? sbCc.makeEl("BUTTON") : null);
    return n;
  };
  const adSidebar = makeAdNode("board-layout-ad");
  const adIframe = makeAdNode("google_ads_iframe_play_skyscraper");
  const adGameOver = makeAdNode("game-over-ad-component");
  const emptySidecar = makeAdNode("empty-sidecar", false);
  const actionSidecar = makeAdNode("action-sidecar", true);

  const origQSA = sbCc.document.querySelectorAll.bind(sbCc.document);
  sbCc.document.querySelectorAll = (sel) => {
    if (String(sel) === ".game-over-ad-sidecar-component") return [emptySidecar, actionSidecar];
    if (String(sel).includes("#board-layout-ad")) return [adSidebar, adIframe, adGameOver];
    return origQSA(sel);
  };
  try {
    assert.equal(ccCos.injectAdBlockStyles(), true);
    assert.ok(sbCc.document.head.children.some((c) => c.id === "sf-adblock-styles"));
    assert.ok(ccCos.AD_BLOCK_SELECTORS.some((s) => s.includes("doubleclick.net") && s.startsWith("script")));
    assert.ok(ccCos.AD_BLOCK_SELECTORS.some((s) => s.includes("no_ads")));
    assert.ok(ccCos.AD_BLOCK_SELECTORS.some((s) => s.includes("leaderboard-ad")));
    const count = ccCos.removeAdsFromDom();
    assert.equal(count, 4);
    assert.deepEqual(removed, ["board-layout-ad", "google_ads_iframe_play_skyscraper", "game-over-ad-component", "empty-sidecar"]);
  } finally {
    sbCc.document.querySelectorAll = origQSA;
  }
});

test("Chess.com Focus/Theatre Mode keeps EvalBar sized to viewport without feedback loop and covers compact theatre streamer selectors", () => {
  const evalSrc = fs.readFileSync(path.join(REPO_ROOT, "src/visuals/eval-bar.js"), "utf8");
  assert.match(evalSrc, /body\.theatre-mode \.board-layout-chessboard\.sf-cc-eval-host/);
  assert.match(evalSrc, /--sf-cc-board-sz/);
  assert.match(evalSrc, /:not\(script\):not\(style\):not\(template\)/);
  assert.doesNotMatch(evalSrc, /\.board-layout-chessboard\.sf-cc-eval-host\s*\{[^}]*overflow:\s*hidden\s*!important/);

  const cosSrc = fs.readFileSync(path.join(REPO_ROOT, "src/features/cosmetics-streamer.js"), "utf8");
  assert.match(cosSrc, /user-tagline-compact-theatre/);
  assert.match(cosSrc, /user-tagline-compact-username/);
  assert.match(cosSrc, /player-theatre/);
});

test("Scramble Mode triggers without Human Timing, respects 0ms delay, forces MultiPV=1 in Full Send, and keeps LOOP_MS <= 25", () => {
  const sb = createTestSandbox({ pathname: "/game9505" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { CONFIG } = sb.reg.require("core/config.js");
  const { analyzeLocal } = sb.reg.require("analysis/local-analyze.js");
  const { prepareCloudHumanContext } = sb.reg.require("analysis/cloud-apis.js");
  const { computeHumanTiming } = sb.reg.require("analysis/human-gradient.js");

  assert.ok(CONFIG.LOOP_MS <= 25, `LOOP_MS should stay snappy (<=25ms), got ${CONFIG.LOOP_MS}`);

  const wEl = sb.makeEl("DIV"); wEl.textContent = "0:05";
  const bEl = sb.makeEl("DIV"); bEl.textContent = "0:05";
  const origQS = sb.document.querySelector.bind(sb.document);
  sb.document.querySelector = (sel) => {
    if (String(sel).includes("clock-white")) return wEl;
    if (String(sel).includes("clock-black")) return bEl;
    return origQS(sel);
  };
  try {
    const fen = "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3";
    settings.humanMode = false;
    settings.scrambleMode = true;
    settings.scrambleThresholdSec = 15;
    settings.scrambleMinDelay = 0;
    settings.scrambleMaxDelay = 0;
    settings.scramblePremoveMode = "fullsend";
    settings.autoSkill = true;
    const posted = [];
    state.localEngine = { postMessage: (m) => posted.push(m) };
    state.engineStatus = "ready";
    state.isLocalSearching = false;
    analyzeLocal(fen, 18);
    assert.equal(state.searchTrace.isScramble, true, "Scramble Mode must activate even when Human Timing is OFF");
    assert.equal(state.searchTrace.expectedMultiPV, 1, "Full Send scramble must force MultiPV=1");
    assert.notEqual(state.searchTrace.phase, "autoskill_eval", "Scramble must skip slow depth-9 autoskill_eval probe");
    assert.ok(posted.some((c) => /^go depth [1-4]$/.test(c)), `Full Send scramble should cap depth low, got ${posted.join(" | ")}`);

    const cloudCtx = prepareCloudHumanContext(fen, 18, 18);
    assert.equal(state.searchTrace.isScramble, true, "Cloud Scramble Mode must activate even when Human Timing is OFF");
    assert.equal(cloudCtx.wantMultiPV, 1, "Full Send cloud scramble must use MultiPV=1");

    state.analysisStartTime = 1000;
    const feat = { isCapture: false, isRecapture: false, givesCheck: false, isFreeCapture: false, capVal: 0, isEndgamePawnPush: false, piece: "p" };
    const ctx = { wasOurThreatSetup: false, oppCreatedThreat: false, moveSaliency: 0.4, expectationScore: 0.5, suddenReversal: false, forcedCheckTension: false };
    const land = { sharpness: 0.2, entropy: 0.5, gap12: 10, extRatio: 1.0, cliffType: "NORMAL" };
    const tr = { fen, ply: 6, legalCount: 25, paceMs: 300, hasClock: true, matPhase: 0, openingFactor: 0.5, isScramble: true };
    assert.equal(computeHumanTiming("f1b5", { type: "cp", rawVal: 30, cpMover: 30 }, feat, {}, land, {}, {}, ctx, tr, 5000, 0, 1), 0);
    settings.scramblePremoveMode = "smart";
    assert.equal(computeHumanTiming("f1b5", { type: "cp", rawVal: 30, cpMover: 30 }, feat, {}, land, {}, {}, ctx, tr, 5000, 0, 1), 0);

    // Smart scramble scales depth & calculation budget with configured max delay and clock.
    const { computeSmartScrambleBudget } = sb.reg.require("analysis/dispatch.js");
    const smartMid = computeSmartScrambleBudget({ minMs: 200, maxMs: 700 }, 10000, false, false);
    const smartLong = computeSmartScrambleBudget({ minMs: 0, maxMs: 1600 }, 12000, false, false);
    const smartLow = computeSmartScrambleBudget({ minMs: 200, maxMs: 700 }, 1500, false, false);
    const fsB = computeSmartScrambleBudget({ minMs: 200, maxMs: 700 }, 10000, true, false);
    assert.ok(smartMid.maxDepth >= 10 && smartMid.searchMs >= 500, `Smart 0.7s @10s should calculate deeply: ${JSON.stringify(smartMid)}`);
    assert.ok(smartLong.maxDepth >= 12 && smartLong.searchMs > smartMid.searchMs, `Smart 1.6s @12s should scale deeper: ${JSON.stringify(smartLong)}`);
    assert.ok(smartLow.maxDepth <= 4 && smartLow.searchMs <= 200, `Smart @1.5s must tighten against flagging: ${JSON.stringify(smartLow)}`);
    assert.equal(fsB.maxDepth, 3);
    assert.equal(fsB.targetMaxMs, 0);

    // affect.flagMode must stay strictly OFF when flagOppMode is disabled.
    const { computeNarrativeAffect } = sb.reg.require("analysis/human-gradient.js");
    settings.flagOppMode = false;
    const affOff = computeNarrativeAffect({ cpMover: 50 }, "w", { ply: 30 }, 60000, 5000, fen);
    assert.equal(affOff.flagMode, false, "affect.flagMode must stay false when flagOppMode is OFF");
    settings.flagOppMode = true;
    const affOn = computeNarrativeAffect({ cpMover: 50 }, "w", { ply: 30 }, 60000, 5000, fen);
    assert.equal(affOn.flagMode, true, "affect.flagMode may activate when flagOppMode is ON");
  } finally {
    sb.document.querySelector = origQS;
  }
});

test("Brilliant and tactical combination timing scales by depth/PV length and varies naturally without flattening", () => {
  const sb = createTestSandbox({ pathname: "/game9606" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { computeHumanTiming } = sb.reg.require("analysis/human-gradient.js");

  settings.humanMode = true;
  state.analysisStartTime = 1000;
  state.timingRegime = "EVAL";
  state.regimeMovesLeft = 3;

  const baseCtx = { wasOurThreatSetup: false, oppCreatedThreat: false, moveSaliency: 0.40, expectationScore: 0.42, suddenReversal: false, forcedCheckTension: false };
  const baseTr = {
    fen: "r1bq1rk1/ppp2ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 10",
    ply: 20, side: "w", legalCount: 28, paceMs: 4000, hasClock: true, matPhase: 0.25, openingFactor: 0, isScramble: false
  };
  const origRand = sb.ctx.Math.random;
  // Constant 0.25 makes Box-Muller cos(2*pi*0.25) === 0 (exact z=0) regardless of prior Math.random() calls.
  sb.ctx.Math.random = () => 0.25;
  try {
    // Shallow obvious 2-ply forcing sacrifice found at depth 4
    state.lastTankPly = -20; state.tacticalChainLeft = 0;
    const shallowMs = computeHumanTiming(
      "c4f7",
      { type: "cp", rawVal: 200, cpMover: 200, pv: "c4f7 g8f7" },
      { piece: "b", isCapture: true, isRecapture: false, isSacrifice: true, givesCheck: true, isFreeCapture: false, capVal: 1, isEndgamePawnPush: false },
      { shallowRank: 1, rankJump: 0, cpGainFromShallow: 0, isHiddenEngineTactic: false },
      { sharpness: 0.48, entropy: 0.6, gap12: 70, extRatio: 1.05, cliffType: "NORMAL", lastD: 8 },
      {}, {}, baseCtx, { ...baseTr, flipCount: 0 }, 600000, 0, 0
    );

    // Deep quiet 8-ply hidden brilliant sacrifice discovered late
    state.lastTankPly = -20; state.tacticalChainLeft = 0;
    const deepMs = computeHumanTiming(
      "d1d5",
      { type: "cp", rawVal: 320, cpMover: 320, pv: "d1d5 e6d5 e4d5 c6e7 d5d6 e7f5 f3e5 d8d6" },
      { piece: "q", isCapture: false, isRecapture: false, isSacrifice: true, givesCheck: false, isFreeCapture: false, capVal: 0, isEndgamePawnPush: false },
      { shallowRank: 5, rankJump: 4, cpGainFromShallow: 185, isHiddenEngineTactic: true },
      { sharpness: 0.72, entropy: 1.1, gap12: 140, extRatio: 1.55, cliffType: "FORCED_ONLY", lastD: 16 },
      {}, {}, baseCtx, { ...baseTr, flipCount: 2, lastFlipDepth: 11 }, 600000, 0, 0
    );

    assert.ok(deepMs > shallowMs * 1.6, `deep quiet brilliant (${deepMs}ms) must take noticeably longer than shallow sac (${shallowMs}ms)`);
    assert.ok(deepMs <= 14000, `deep brilliant must stay capped <=14s, got ${deepMs}ms`);
    assert.ok(state.tacticalSeqLen >= 8, `deep 8-ply combination should extend tacticalSeqLen >= 8, got ${state.tacticalSeqLen}`);
  } finally {
    sb.ctx.Math.random = origRand;
  }

  // Repeated brilliants with real RNG should spread naturally instead of clustering at one constant time.
  const samples = [];
  for (let i = 0; i < 8; i++) {
    state.lastTankPly = -20; state.tacticalChainLeft = 0;
    samples.push(computeHumanTiming(
      "d1d5",
      { type: "cp", rawVal: 260, cpMover: 260, pv: "d1d5 e6d5 e4d5 c6e7" },
      { piece: "q", isCapture: false, isRecapture: false, isSacrifice: true, givesCheck: false, isFreeCapture: false, capVal: 0, isEndgamePawnPush: false },
      { shallowRank: 3, rankJump: 2, cpGainFromShallow: 95, isHiddenEngineTactic: true },
      { sharpness: 0.62, entropy: 0.9, gap12: 110, extRatio: 1.38, cliffType: "FORCED_ONLY", lastD: 12 },
      {}, {}, baseCtx, { ...baseTr, flipCount: 1, lastFlipDepth: 9 }, 600000, 0, 0
    ));
  }
  assert.ok(Math.max(...samples) - Math.min(...samples) > 1000, `repeated brilliants should vary naturally, got ${samples.join(", ")}`);
});

test("iOS Safari avoids auto-switching from Cloud to paused Local mode, and Auto-Skill Goal preset calibrates continuously by explicit Time Control", () => {
  const sb = createTestSandbox({ pathname: "/play/computer" });
  sb.ctx.location.hostname = "www.chess.com";
  sb.ctx.location.href = "https://www.chess.com/play/computer";
  const prevNav = sb.ctx.navigator;
  sb.ctx.navigator = { userAgent: "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1", maxTouchPoints: 5 };
  try {
    const { state, settings, DEFAULT_SETTINGS } = sb.reg.require("core/state.js");
    const { triggerFallback } = sb.reg.require("engines/loader.js");
    const { computeGoalRatingAutoSkillPreset, getAutoSkillTimeControlSpec } = sb.reg.require("analysis/human-gradient.js");
    const { buildPanelHtml } = sb.reg.require("ui/templates/panel-html.js");

    // 1) Cloud failure on iPad Safari must stay in Cloud mode instead of deadlocking into paused Local mode.
    settings.engineMode = "cloud";
    settings.autoFallback = true;
    state.lastSanitizedBoardFEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    triggerFallback();
    assert.equal(settings.engineMode, "cloud", "iOS Safari must not auto-switch Cloud -> paused Local");

    // 2) Auto-Skill defaults to 1m + 0s and calibrates continuously by explicit Min/Sec & Increment Min/Sec.
    assert.equal(DEFAULT_SETTINGS.autoSkillTcMin, 1);
    assert.equal(DEFAULT_SETTINGS.autoSkillTcSec, 0);
    assert.equal(DEFAULT_SETTINGS.autoSkillTcIncMin, 0);
    assert.equal(DEFAULT_SETTINGS.autoSkillTcIncSec, 0);
    assert.equal(getAutoSkillTimeControlSpec().label, "1m + 0s");
    assert.equal(getAutoSkillTimeControlSpec({ tcMin: 0, tcSec: 45, incMin: 0, incSec: 2 }).label, "45s + 2s");
    assert.equal(getAutoSkillTimeControlSpec({ tcMin: 1, tcSec: 30, incMin: 1, incSec: 5 }).label, "1m 30s + 1m 5s");

    const maiaOpts = { siteKey: "chesscom", isMaia: true, bounds: { floor: 600, ceil: 2600 }, history: [] };
    const pBullet = computeGoalRatingAutoSkillPreset(1500, { ...maiaOpts, tcMin: 1, tcSec: 0, incMin: 0, incSec: 0 });
    const pBlitz = computeGoalRatingAutoSkillPreset(1500, { ...maiaOpts, tcMin: 3, tcSec: 0, incMin: 0, incSec: 0 });
    const pRapid = computeGoalRatingAutoSkillPreset(1500, { ...maiaOpts, tcMin: 10, tcSec: 0, incMin: 0, incSec: 0 });
    const pIncMin = computeGoalRatingAutoSkillPreset(1500, { ...maiaOpts, tcMin: 1, tcSec: 0, incMin: 1, incSec: 0 });
    const pSfBullet = computeGoalRatingAutoSkillPreset(1500, { siteKey: "chesscom", isMaia: false, bounds: { floor: 600, ceil: 3190 }, history: [], tcMin: 1, tcSec: 0, incMin: 0, incSec: 0 });
    assert.ok(pBullet.avgE > pBlitz.avgE, `Maia 1m+0s (${pBullet.avgE}) should calibrate higher than 3m+0s (${pBlitz.avgE}) for same 1500 goal`);
    assert.ok(pBlitz.avgE > pRapid.avgE, `Maia 3m+0s (${pBlitz.avgE}) should calibrate higher than 10m+0s (${pRapid.avgE}) for same 1500 goal`);
    assert.ok(pIncMin.effSec > pRapid.effSec, `1m+1m (${pIncMin.effSec}s) should weigh longer than 10m+0s (${pRapid.effSec}s)`);
    assert.ok(pSfBullet.avgE < pBullet.avgE, `Stockfish 1m+0s (${pSfBullet.avgE}) should stay lower than Maia 1m+0s (${pBullet.avgE}) due to zero-flag Bullet offset`);
    assert.ok(pRapid.summary.includes("10m + 0s"), `summary should name exact clock, got ${pRapid.summary}`);

    // 3) Panel HTML renders cascading Auto-Skill mode + time control presets, hides shortcuts on mobile,
    //    un-stacks Move Audio cleanly (no divider/duplicate header), and keeps Skill Reduction description.
    const { AUTO_SKILL_TC_PRESETS, resolveAutoSkillTcSelection } = sb.reg.require("analysis/human-gradient.js");
    assert.ok(AUTO_SKILL_TC_PRESETS.bullet.some((p) => p.label === "10 sec") && AUTO_SKILL_TC_PRESETS.bullet.some((p) => p.label === "2 | 2"));
    assert.ok(AUTO_SKILL_TC_PRESETS.blitz.some((p) => p.label === "3 | 2") && AUTO_SKILL_TC_PRESETS.blitz.some((p) => p.label === "9 min"));
    assert.ok(AUTO_SKILL_TC_PRESETS.rapid.some((p) => p.label === "10 min") && AUTO_SKILL_TC_PRESETS.rapid.some((p) => p.label === "180 min"));
    assert.equal(resolveAutoSkillTcSelection({ tcMin: 3, tcSec: 0, incMin: 0, incSec: 2 }).mode, "blitz");
    assert.equal(resolveAutoSkillTcSelection({ tcMin: 15, tcSec: 0, incMin: 0, incSec: 10 }).mode, "rapid");

    settings.autoSkill = true;
    const html = buildPanelHtml({
      STOCKFISH_ICON: "<svg></svg>",
      initLayout: "double",
      savedW: "560px",
      savedH: "auto",
      initSize: { w: "560px", h: "auto", minW: 500 },
      reportGeom: { x: "auto", y: 64, w: "276px", h: "auto", minW: 240, minH: 180, right: 340 },
      isMini: false
    });
    assert.ok(html.includes('data-mobile="true"'), "Mobile panel must set data-mobile=true");
    assert.ok(html.includes('id="rowAutoMoveKeybind"') && /desktop-only-ctrl/.test(html), "Desktop-only shortcuts must be tagged for mobile hiding");
    assert.ok(!html.includes('data-card="mainAudio"') && !html.includes('data-cardfold-hdr="mainAudio"'), "Move Audio must not double-stack collapsible headers");
    assert.ok(!html.includes('class="pair-row'), "Panel controls must not be crammed into narrow pair-row splits");
    assert.ok(html.includes('id="rowHumanOpts" class="sub-panel-card"'), "Human Timing options must nest inside a collapsible sub-panel-card");
    assert.ok(!html.includes('id="inpAutoSkillTcMin"'), "Legacy 4-input Auto-Skill clock grid must be replaced");
    assert.ok(html.includes('id="selAutoSkillMode"') && html.includes('id="selAutoSkillTcPreset"'), "Cascading Auto-Skill mode + preset selects must render");
    assert.ok(html.includes("Min (Winning)") && html.includes("Max (Losing)"), "Auto-Skill Min/Max fields must be explicitly labeled");
    assert.ok(html.includes('id="lblSkillReductionDesc"'), "Skill Reduction inline description must render");
    assert.ok(html.includes('data-i18n="sideYouShort"') && html.includes('data-i18n="sideOppShort"') && html.includes('data-i18n="sideBothShort"'), "Highlight Side buttons must use concise short labels to prevent clipping");
    const cssText = fs.readFileSync(path.join(REPO_ROOT, "src/ui/styles.css"), "utf8");
    assert.match(cssText, /#enginePanel\[data-mobile="true"\] \.desktop-only-ctrl/, "Mobile CSS must hide desktop-only shortcut controls");
    assert.match(cssText, /\.seg-btn\s*\{[^}]*height:\s*auto;/, ".seg-btn must reset global button height");
    assert.match(cssText, /\.seg-btn\s*\{[^}]*min-width:\s*0;/, ".seg-btn must allow shrinking cleanly");
    assert.match(cssText, /\.vis-card \.row\s*\{[^}]*flex-wrap:\s*wrap;/, ".vis-card .row must wrap instead of crushing labels");

    // Verify Auto-Skill dual slider hides duplicate label when min === max and enforces separation when distinct
    const { createUI } = sb.reg.require("ui/create-ui.js");
    createUI();
    settings.autoSkillMin = 3190;
    settings.autoSkillAvg = 3190;
    settings.autoSkillMax = 3190;
    state._renderAutoSkillSlider(true);
    assert.equal(state.ui.lblAutoSkillDotMax.style.display, "none", "Equal min/max must hide duplicate slider label to avoid overlap");
    settings.autoSkillMin = 2900;
    settings.autoSkillAvg = 2950;
    settings.autoSkillMax = 3000;
    state._renderAutoSkillSlider(true);
    assert.notEqual(state.ui.lblAutoSkillDotMax.style.display, "none");
    const minPct = parseFloat(state.ui.lblAutoSkillDotMin.style.left);
    const maxPct = parseFloat(state.ui.lblAutoSkillDotMax.style.left);
    assert.ok(maxPct - minPct >= 27.9, `Distinct Auto-Skill slider labels must stay separated (${minPct}% vs ${maxPct}%)`);
  } finally {
    sb.ctx.navigator = prevNav;
  }
});

test("Premove safety guards prevent orphaned verify timers, early-exit FEN poisoning, and aborting in-flight premoves", () => {
  const sb = createTestSandbox({ pathname: "/game9911" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { tryPremoveMove, clearPendingPremove } = sb.reg.require("automation/hover-premove.js");
  const { cancelOppTurnPrecompute, scheduleOppTurnPrecompute } = sb.reg.require("automation/precompute.js");

  // 1) cancelOppTurnPrecompute & clearPendingPremove abort pmObj embedded in _premovePending and clear its timers.
  const fakePm = { aborted: false, pressed: false, stepTimer: 0, verifyTimer: 0, move: "e7e5", oppFen: "fenA" };
  state._premovePending = { move: "e7e5", oppFen: "fenA", at: 1000, pm: fakePm };
  cancelOppTurnPrecompute();
  assert.equal(fakePm.aborted, true, "cancelOppTurnPrecompute must abort pending premove verification");
  assert.equal(state._premovePending, null);

  const fakePm2 = { aborted: false, pressed: false, stepTimer: 0, verifyTimer: 0, move: "d7d5", oppFen: "fenB" };
  state._premovePending = { move: "d7d5", oppFen: "fenB", at: 1000, pm: fakePm2 };
  clearPendingPremove();
  assert.equal(fakePm2.aborted, true);
  assert.equal(state._premovePending, null);

  // 2) scheduleOppTurnPrecompute must NOT cancel an already active/pending/placed premove during a live opponent turn.
  const liveOppFen = "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2";
  const origHost = sb.ctx.location.hostname;
  const origPath = sb.ctx.location.pathname;
  const origQS1 = sb.document.querySelector.bind(sb.document);
  const liveBoard = sb.makeEl("WC-CHESS-BOARD");
  liveBoard.game = { getPlayingAs: () => 2, isPlaying: () => true, isGameOver: () => false, getTurn: () => 1 };
  sb.ctx.location.hostname = "www.chess.com";
  sb.ctx.location.pathname = "/game/live/9911";
  state.board = liveBoard;
  state._liveGameActiveCache = null;
  sb.document.querySelector = (sel) => (String(sel).includes("chess-board") ? liveBoard : origQS1(sel));
  try {
    const activePm = { aborted: false, pressed: false, stepTimer: 0, verifyTimer: 0, move: "c7c5", oppFen: liveOppFen };
    settings.autoMove = true;
    settings.autoPremove = true;
    settings.localPerfPreset = "standard";
    state.playingAs = 2;
    state.lastSeenFEN = liveOppFen;
    state._premoveState = activePm;
    scheduleOppTurnPrecompute(liveOppFen);
    assert.equal(activePm.aborted, false, "scheduleOppTurnPrecompute must preserve an in-flight premove");
    assert.equal(state._premoveState, activePm);
    state._premoveState = null;
  } finally {
    sb.ctx.location.hostname = origHost;
    sb.ctx.location.pathname = origPath;
    sb.document.querySelector = origQS1;
    state.board = null;
    state._liveGameActiveCache = null;
  }

  // 3) tryPremoveMove early-exit (zero-sized board) must not poison _pmAttemptedOppFen.
  state._pmAttemptedOppFen = "";
  const oppFen = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1";
  const emptyBoard = sb.makeEl("CG-BOARD");
  emptyBoard.getBoundingClientRect = () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 });
  const origQS = sb.document.querySelector.bind(sb.document);
  sb.document.querySelector = (sel) => (String(sel).includes("cg-board") ? emptyBoard : origQS(sel));
  try {
    tryPremoveMove("e7e5", oppFen);
    assert.equal(state._pmAttemptedOppFen, "", "early exit on unready board must not lock _pmAttemptedOppFen");
  } finally {
    sb.document.querySelector = origQS;
  }
});

test("Tactical sequences & mid-sequence sacrifices scale relative to clock, extend chains, and avoid duplicate back-to-back times", () => {
  const sb = createTestSandbox({ pathname: "/game9922" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { computeHumanTiming } = sb.reg.require("analysis/human-gradient.js");

  settings.humanMode = true;
  state.analysisStartTime = 1000;
  state.timingRegime = "EVAL";
  state.regimeMovesLeft = 3;
  state.lastTankPly = -20;
  state.tacticalChainLeft = 0;

  const origRand = sb.ctx.Math.random;
  let ri = 0;
  sb.ctx.Math.random = () => (ri++ % 2 === 0 ? 0.5 : 0.25);
  try {
    const trBullet = {
      fen: "r1bq1rk1/ppp2ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 10",
      ply: 20, side: "w", legalCount: 28, paceMs: 1400, hasClock: true, matPhase: 0.25, openingFactor: 0, isScramble: false
    };
    const ctx = { wasOurThreatSetup: false, oppCreatedThreat: false, moveSaliency: 0.45, expectationScore: 0.45, suddenReversal: false, forcedCheckTension: false };
    const land = { sharpness: 0.65, entropy: 0.95, gap12: 115, extRatio: 1.5, cliffType: "NORMAL" };
    const sacFeat = { piece: "b", isCapture: true, isRecapture: false, isSacrifice: true, givesCheck: true, isFreeCapture: false, capVal: 1, isEndgamePawnPush: false };

    // 1) Bullet tactical start with 20s left gets clock-relative headroom (>1.7s, safely <= 2.6s).
    const bStart = computeHumanTiming("c4f7", { type: "cp", rawVal: 240, cpMover: 240, pv: "c4f7 g8f7 f3g5 f7g8 d1h5 h7h6 g5f7 d8e8" }, sacFeat, {}, land, {}, {}, ctx, trBullet, 20000, 0, 0);
    assert.match(state.lastTelemetryTag, /^TACTIC-START\*?$/);
    assert.ok(bStart > 1750 && bStart <= 2600, `Bullet 20s TACTIC-START should break 1.7s flat cap safely, got ${bStart}ms`);
    assert.ok(state.tacticalSeqLen >= 8, `8-ply Bullet combo should extend sequence length >= 8, got ${state.tacticalSeqLen}`);

    // 2) Back-to-back TACTIC-SEQ moves avoid identical repeat timestamps even when pushed near the cap.
    const bSeq1 = computeHumanTiming("f3g5", { type: "cp", rawVal: 230, cpMover: 230, pv: "f3g5 f7g8 d1h5" }, { ...sacFeat, isSacrifice: false }, {}, land, {}, {}, ctx, { ...trBullet, ply: 22 }, 19500, 0, 0);
    assert.match(state.lastTelemetryTag, /^TACTIC-SEQ\*?$/);
    assert.ok(Math.abs(bSeq1 - bStart) > 90, `TACTIC-SEQ (${bSeq1}ms) must not repeat TACTIC-START (${bStart}ms)`);

    // 3) Mid-sequence sacrifice re-extends chain and re-anchors think time upward relative to clock.
    const bMidSac = computeHumanTiming("g5f7", { type: "cp", rawVal: 260, cpMover: 260, pv: "g5f7 g8f7 d1h5 g7g6" }, sacFeat, {}, land, {}, {}, ctx, { ...trBullet, ply: 24 }, 45000, 0, 0);
    assert.match(state.lastTelemetryTag, /^TACTIC-SEQ\*?$/);
    assert.ok(state.tacticalChainLeft >= 3, `mid-sequence Bullet sacrifice must extend remaining chain >= 3, got ${state.tacticalChainLeft}`);
    assert.ok(bMidSac > bSeq1, `mid-sequence sacrifice with 45s left (${bMidSac}ms) must think longer than prior non-sac step (${bSeq1}ms)`);

    // 4) Long Rapid combination extends up to 13 plies.
    state.lastTankPly = -20;
    state.tacticalChainLeft = 0;
    const trRapidLong = { ...trBullet, paceMs: 4200 };
    computeHumanTiming("c4f7", { type: "cp", rawVal: 260, cpMover: 260, pv: "c4f7 g8f7 f3g5 f7g8 d1h5 h7h6 g5f7 d8e8 d1d5 c8e6 d5e6" }, sacFeat, {}, land, {}, {}, ctx, trRapidLong, 600000, 0, 0);
    assert.ok(state.tacticalSeqLen >= 11 && state.tacticalSeqLen <= 13, `long Rapid combo should scale to 11-13 plies, got ${state.tacticalSeqLen}`);
  } finally {
    sb.ctx.Math.random = origRand;
  }
});

test("Move Explainer detects real chess motifs concisely (no paragraphs), integrates with grader, and renders cleanly", () => {
  const sb = createTestSandbox({ pathname: "/game9933" });
  const { settings, DEFAULT_SETTINGS } = sb.reg.require("core/state.js");
  const { explainMove } = sb.reg.require("analysis/move-explainer.js");
  const { buildMoveExplanation } = sb.reg.require("engines/grader.js");
  const { buildPanelHtml } = sb.reg.require("ui/templates/panel-html.js");

  assert.equal(DEFAULT_SETTINGS.showMoveExplainer, false);

  // 1) Castling kingside
  const castleExp = explainMove({
    mode: "best",
    prevFen: "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4",
    uci: "e1g1",
    pvArr: ["e1g1", "d7d6", "c2c3"]
  });
  assert.ok(castleExp && castleExp.san === "O-O");
  assert.ok(castleExp.headline.includes("Castles kingside"), `expected castling headline, got ${castleExp.headline}`);
  assert.ok(castleExp.bullets.length >= 1 && castleExp.bullets.length <= 4, "must stay concise (1-4 bullets)");
  assert.ok(castleExp.bullets.every(b => b.text.length <= 80), "bullets must be short, never paragraphs");

  // 2) Skewer detection (Ra1-e1 skewering Black King e5 -> Queen e8) and Pin detection (Black Queen e5 -> King e8)
  const skewerExp = explainMove({
    mode: "best",
    prevFen: "4q3/8/8/4k3/8/8/8/R5K1 w - - 0 1",
    uci: "a1e1"
  });
  assert.ok(skewerExp.headline.includes("Skewers"), `expected skewer motif, got ${skewerExp.headline}`);
  const pinExp = explainMove({
    mode: "best",
    prevFen: "4k3/8/8/4q3/8/8/8/R5K1 w - - 0 1",
    uci: "a1e1"
  });
  assert.ok(pinExp.headline.includes("Pins"), `expected pin motif, got ${pinExp.headline}`);

  // 3) Discovered check (Nf6-d5 reveals Rf1 check) and Double check (Nf6-d7+ checks directly too)
  const discExp = explainMove({
    mode: "best",
    prevFen: "5k2/8/5N2/8/8/8/8/5RK1 w - - 0 1",
    uci: "f6d5"
  });
  assert.ok(discExp.headline.includes("Discovered check"), `expected discovered check, got ${discExp.headline}`);
  const dblExp = explainMove({
    mode: "best",
    prevFen: "5k2/8/5N2/8/8/8/8/5RK1 w - - 0 1",
    uci: "f6d7"
  });
  assert.ok(dblExp.headline.includes("Double check"), `expected double check, got ${dblExp.headline}`);

  // 4) Immediate threat detection (Scholar's mate Qh5 names exact mating move Qxf7#)
  const qh5Exp = explainMove({
    mode: "best",
    prevFen: "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3",
    uci: "d1h5"
  });
  assert.ok(qh5Exp.bullets.some(b => b.kind === "threat" && b.text.includes("Qxf7#")), `expected Qxf7# mate threat, got ${JSON.stringify(qh5Exp.bullets)}`);

  // 4b) Opening pawn move e4 gives concrete center + opening-lines insight (never generic fallback)
  const e4Exp = explainMove({
    mode: "best",
    prevFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    uci: "e2e4"
  });
  assert.ok(e4Exp.headline.includes("Claims center") && e4Exp.headline.includes("Opens lines"), `expected rich e4 explanation, got ${e4Exp.headline}`);

  // 4c) Non-capture prior move must NOT trigger false "Recaptures"
  const bxf6Exp = explainMove({
    mode: "last",
    prevFen: "r1bqkb1r/pppp1ppp/2n2n2/4p1B1/4P3/5N2/PPPP1PPP/RN1QKB1R w KQkq - 4 4",
    uci: "g5f6",
    oppLastTo: "f6",
    oppLastWasCapture: false
  });
  assert.ok(!bxf6Exp.headline.includes("Recaptures"), `Bxf6 after ...Nf6 must not say Recaptures, got ${bxf6Exp.headline}`);

  // 4d) Hanging knight move must NOT be called a fork
  const hangForkExp = explainMove({
    mode: "best",
    prevFen: "r1bqk2r/pppp1ppp/2n5/4p3/4P3/2N5/PPPP1PPP/R1BQKBNR w KQkq - 0 4",
    uci: "c3d5"
  });
  assert.ok(!hangForkExp.bullets.some(b => b.kind === "tactic" && b.text.includes("Forks")), `non-forking knight move must not say Forks: ${JSON.stringify(hangForkExp.bullets)}`);
  const realBadForkExp = explainMove({
    mode: "last",
    prevFen: "r1bqkbnr/pp1p1ppp/2p5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 4",
    uci: "f3e5"
  });
  assert.ok(!realBadForkExp.bullets.some(b => b.kind === "tactic" && b.text.includes("Forks Pawn")), `must not claim queen/knight pawn-only fork: ${JSON.stringify(realBadForkExp.bullets)}`);

  // 4e) Bad move shows opponent refutation from after.pv and critical best move flags Only good move
  const badExp = explainMove({
    mode: "last",
    prevFen: "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3",
    currFen: "r1bqkbnr/pppp1ppp/2n5/4N3/4P3/8/PPPP1PPP/RNBQKB1R b KQkq - 0 3",
    uci: "f3e5",
    before: { side: "w", bestMove: "f1b5", evalWhite: "0.3", mate: null, pv: ["f1b5", "a7a6"] },
    after: { side: "b", evalWhite: "-2.8", mate: null, pv: ["c6e5", "d2d4"] },
    meta: { code: "blunder", label: "Blunder", color: "#fa412d" },
    winLoss: 25
  });
  assert.ok(badExp.bullets.some(b => b.label === "Punish" && b.text.includes("Nxe5")), `expected punish bullet with Nxe5, got ${JSON.stringify(badExp.bullets)}`);
  assert.ok(badExp.bullets.some(b => b.label === "Better" && b.text.includes("Bb5")), `expected Better bullet with Bb5, got ${JSON.stringify(badExp.bullets)}`);

  const critExp = explainMove({
    mode: "best",
    prevFen: "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4",
    uci: "e1g1",
    cpGap: 210
  });
  assert.ok(critExp.isCritical && critExp.bullets.some(b => b.label === "Critical"), `expected Critical bullet, got ${JSON.stringify(critExp.bullets)}`);

  // 4f) Excellent move with tactical tension must NOT be labeled "Hangs"
  const excExp = explainMove({
    mode: "last",
    prevFen: "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4",
    uci: "c4f7",
    meta: { code: "excellent", label: "Excellent", color: "#96bc4b" },
    winLoss: 0.8
  });
  assert.ok(!excExp.bullets.some(b => b.kind === "bad" && b.text.includes("Hangs")), `excellent move must not be labeled Hangs: ${JSON.stringify(excExp.bullets)}`);

  // 5) Grader back-compat fields populated via shared explainMove engine
  const grExp = buildMoveExplanation(
    "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
    "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2",
    "g1f3",
    { side: "w", bestMove: "g1f3", evalWhite: "0.3", mate: null, pv: ["g1f3", "b8c6"] },
    { side: "b", evalWhite: "0.3", mate: null, pv: ["b8c6", "f1b5"] },
    { code: "best", label: "Best", color: "#81b64c" },
    0
  );
  assert.ok(grExp && grExp.san === "Nf3" && grExp.why && grExp.evalShift === "+0.3 → +0.3");
  assert.ok(Array.isArray(grExp.bullets) && grExp.bullets.length >= 1);

  // 6) Panel HTML renders Move Explainer toggle and compact bar
  settings.showMoveExplainer = true;
  const html = buildPanelHtml({
    STOCKFISH_ICON: "<svg></svg>",
    initLayout: "double",
    savedW: "560px",
    savedH: "auto",
    initSize: { w: "560px", h: "auto", minW: 500 },
    reportGeom: { x: "auto", y: 64, w: "276px", h: "auto", minW: 240, minH: 180, right: 340 },
    isMini: false
  });
  assert.ok(html.includes('id="chkMoveExplainer"') && html.includes('id="explainerBar"'));
  assert.ok(html.includes('id="explainerTabBest"') && html.includes('id="explainerTabLast"'));
});

test("Fairy-Stockfish variants normalize accurately, support Crazyhouse drops/pockets, and send UCI_Variant/UCI_Chess960 cleanly", () => {
  const sb = createTestSandbox({ pathname: "/game7777" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { normalizeVariantKey } = sb.reg.require("core/config.js");
  const { fenToBoard64, detectMoveBetweenFens } = sb.reg.require("chess/board-fen.js");
  const { isValidStandardFen, isValidVariantFen } = sb.reg.require("analysis/clocks.js");
  const { sendEngineInitCommands, getEffectiveLocalModelId } = sb.reg.require("engines/engine-core.js");
  const { getEngineById } = sb.reg.require("engines/registry.js");
  const { analyzeLocal, handleLocalMessage } = sb.reg.require("analysis/local-analyze.js");

  assert.equal(normalizeVariantKey("threeCheck").uciVariant, "3check");
  assert.equal(normalizeVariantKey("three-check").uciVariant, "3check");
  assert.equal(normalizeVariantKey("kingOfTheHill").uciVariant, "kingofthehill");
  assert.equal(normalizeVariantKey("koth").uciVariant, "kingofthehill");
  assert.equal(normalizeVariantKey("racingKings").uciVariant, "racingkings");
  assert.equal(normalizeVariantKey("crazyhouse").uciVariant, "crazyhouse");
  assert.equal(normalizeVariantKey("antichess").uciVariant, "antichess");
  assert.equal(normalizeVariantKey("giveaway").uciVariant, "giveaway");
  assert.equal(normalizeVariantKey("atomic").uciVariant, "atomic");
  assert.equal(normalizeVariantKey("horde").uciVariant, "horde");
  assert.equal(normalizeVariantKey("5check").uciVariant, "5check");
  assert.equal(normalizeVariantKey("seirawan").uciVariant, "seirawan");
  assert.equal(normalizeVariantKey("chess960").isChess960, true);
  assert.equal(normalizeVariantKey("chess960").requiresFairy, false);
  assert.equal(normalizeVariantKey("fischer-random").isChess960, true);

  // Crazyhouse pocket & promoted-piece marker handling
  const zhPrev = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR[P] w KQkq - 0 1";
  const zhCurr = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPPPPPP/RNBQKBNR[] b KQkq - 0 1";
  const zhB64 = fenToBoard64("rnbqkbnr/pppppppp/8/8/4Q~3/8/PPPPPPPP/RNBQKBNR[Np] w KQkq - 0 1");
  assert.equal(zhB64.length, 64);
  assert.equal(detectMoveBetweenFens(zhPrev, zhCurr).uci, "P@e4");

  // Horde (no white king, pawns on rank 1) & Atomic (adjacent kings)
  const hordeFen = "rnbqkbnr/pppppppp/8/1PP2PP1/PPPPPPPP/PPPPPPPP/PPPPPPPP/PPPPPPPP w kq - 0 1";
  const atomicFen = "8/8/8/3kK3/8/8/8/8 w - - 0 1";
  assert.equal(isValidStandardFen(hordeFen), false);
  assert.equal(isValidVariantFen(hordeFen, normalizeVariantKey("horde")), true);
  assert.equal(isValidStandardFen(atomicFen), false);
  assert.equal(isValidVariantFen(atomicFen, normalizeVariantKey("atomic")), true);

  // Registry and CSP fallback preservation for Fairy engines
  assert.equal(getEngineById("fairy_st").isFairy, true);
  assert.equal(getEngineById("fairy_mt").requiresIsolation, true);
  state._wasmBlockedByCsp = true;
  settings.localModelId = "fairy_st";
  assert.equal(getEffectiveLocalModelId(), "fairy_st");
  state._wasmBlockedByCsp = false;

  // Dynamic UCI_Variant + UCI_Chess960 init and option advertisement filtering
  const scriptEl = sb.makeEl("SCRIPT");
  scriptEl.id = "page-init-data";
  scriptEl.textContent = JSON.stringify({ data: { game: { variant: { key: "threeCheck" } } } });
  const origGetById = sb.document.getElementById;
  const origQS = sb.document.querySelector;
  const roundEl = sb.makeEl("MAIN");
  sb.document.getElementById = (id) => (id === "page-init-data" ? scriptEl : origGetById(id));
  sb.document.querySelector = (sel) => (String(sel).includes("main.round") ? roundEl : origQS(sel));
  const { RT } = sb.reg.require("core/runtime.js");
  RT.cgCache.initData = undefined;
  RT.cgCache.pathAtLoad = "";
  try {
    const sent = [];
    state.localEngine = { postMessage: (m) => sent.push(m) };
    state.engineStatus = "ready";
    state._awaitingInitStage = "uci";
    state._availableEngineOptions = new Set();
    handleLocalMessage({ currentTarget: state.localEngine, data: "option name Hash type spin default 16 min 1 max 33554432" });
    handleLocalMessage({ currentTarget: state.localEngine, data: "option name UCI_Variant type combo default chess var chess var 3check" });
    handleLocalMessage({ currentTarget: state.localEngine, data: "option name UCI_Chess960 type check default false" });
    sendEngineInitCommands("fairy_st");
    assert.ok(sent.includes("setoption name UCI_Variant value 3check"));
    assert.ok(sent.includes("setoption name UCI_Chess960 value false"));
    assert.ok(sent.includes("setoption name Hash value 16"));
    assert.ok(!sent.some((c) => c.startsWith("setoption name Contempt")));

    // Standard Stockfish refuses Fairy variant gracefully
    settings.localModelId = "sf19_lite";
    state.lastMoveResult = "";
    analyzeLocal(hordeFen, 12);
    assert.match(state.lastLiveResult, /Needs Fairy-Stockfish/);
  } finally {
    sb.document.getElementById = origGetById;
    sb.document.querySelector = origQS;
  }
});

test("Chess.com /variants/* (.TheBoard-layers) adapter parses Crazyhouse, 3-Check, Chess960, clocks, drops, and rejects Fog of War", () => {
  function makeMockNode({ cls = "", attrs = {}, style = {}, text = "", rect = { left: 100, top: 100, width: 552, height: 552 }, children = [] } = {}) {
    const classSet = new Set(String(cls).split(/\s+/).filter(Boolean));
    const attrMap = { ...attrs };
    const dispatched = [];
    const node = {
      className: cls,
      textContent: text,
      style: { ...style },
      children,
      dispatched,
      classList: {
        contains: (c) => classSet.has(c),
        add: (c) => classSet.add(c),
        remove: (c) => classSet.delete(c)
      },
      hasAttribute: (k) => Object.prototype.hasOwnProperty.call(attrMap, k),
      getAttribute: (k) => (Object.prototype.hasOwnProperty.call(attrMap, k) ? String(attrMap[k]) : (k === "style" ? (node.style.transform ? `transform: ${node.style.transform};` : "") : null)),
      getBoundingClientRect: () => rect,
      dispatchEvent: (ev) => { dispatched.push(ev); return true; },
      contains: (other) => other === node || children.includes(other) || children.some((c) => c.contains?.(other)),
      _qMap: {},
      _qAllMap: {},
      querySelector(sel) { return this._qMap[sel] ?? null; },
      querySelectorAll(sel) { return this._qAllMap[sel] ?? []; }
    };
    return node;
  }

  function makePlayerBox(pid, bg, brightness, clockText) {
    const idEl = makeMockNode({ cls: "player-identity-player playerbox-player", attrs: { "data-player": String(pid) } });
    const clockEl = makeMockNode({ cls: "clock-face", style: { backgroundColor: bg, filter: `brightness(${brightness}%)` }, text: clockText });
    const box = makeMockNode({ cls: `playerbox-component ${pid === "0" ? "playerbox-bottom" : "playerbox-top"}` });
    box._qMap = {
      ".player-identity-player[data-player]": idEl,
      ".clock-face": clockEl
    };
    return { box, clockEl };
  }

  function makePiece(piece, color, x, y, extraAttrs = {}) {
    const scale = Object.prototype.hasOwnProperty.call(extraAttrs, "data-bank") ? " scale(0.55536)" : "";
    return makeMockNode({
      cls: "piece BasePiece-component",
      attrs: { "data-piece": piece, "data-color": String(color), ...extraAttrs },
      style: { transform: `translate(${x}px, ${y}px)${scale}` },
      rect: { left: 100 + x, top: 100 + y, width: 69, height: 69 }
    });
  }

  function makeSqGrid(hlEntries = []) {
    const cols = [];
    for (let c = 0; c < 8; c++) {
      const sqs = [];
      for (let r = 0; r < 8; r++) {
        const hit = hlEntries.find((h) => h.col === c && h.row === r);
        sqs.push(makeMockNode({ cls: "square", attrs: hit ? { "data-highlight": String(hit.hl) } : {} }));
      }
      const colDiv = makeMockNode({ children: sqs });
      colDiv._qAllMap = { ".square": sqs };
      cols.push(colDiv);
    }
    return cols;
  }

  // 1) Crazyhouse live snapshot (White to move, pockets [BPqn], Black castling kq)
  {
    const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/variants/crazyhouse/game/123" });
    const { state } = sb.reg.require("core/state.js");
    const { detectActiveVariant, isSupportedScriptPage, getActiveGame } = sb.reg.require("core/config.js");
    const { resetCcVarCache, readCcVarBoardState } = sb.reg.require("chess/cc-variants-adapter.js");
    const { playCcVarDomClickMove } = sb.reg.require("automation/move-executor.js");
    const { readRawClocks } = sb.reg.require("analysis/clocks.js");
    resetCcVarCache();

    const pieces = [
      makePiece("R", 5, 0, 483), makePiece("N", 5, 69, 483), makePiece("B", 5, 138, 483),
      makePiece("Q", 6, -68.064, 45.192, { count: "1", "data-illegal": "", "data-bank": "" }),
      makePiece("K", 5, 345, 483), makePiece("B", 5, 345, 345),
      makePiece("N", 6, -68.064, -5.936, { count: "1", "data-illegal": "", "data-bank": "" }),
      makePiece("R", 5, 483, 483), makePiece("P", 5, 69, 345), makePiece("P", 5, 69, 414),
      makePiece("P", 5, -68.064, 437.808, { count: "1", "data-bank": "" }),
      makePiece("P", 5, 276, 414), makePiece("P", 5, 414, 345), makePiece("P", 5, 483, 414),
      makePiece("P", 6, 0, 69, { "data-illegal": "" }), makePiece("P", 6, 69, 69, { "data-illegal": "" }),
      makePiece("P", 6, 138, 69, { "data-illegal": "" }), makePiece("P", 6, 138, 138, { "data-illegal": "" }),
      makePiece("P", 5, 138, 345), makePiece("P", 6, 345, 69, { "data-illegal": "" }),
      makePiece("P", 6, 414, 69, { "data-illegal": "" }), makePiece("P", 6, 483, 69, { "data-illegal": "" }),
      makePiece("R", 6, 0, 0, { "data-illegal": "" }), makePiece("N", 6, 207, 483, { "data-illegal": "" }),
      makePiece("B", 6, 138, 0, { "data-illegal": "" }), makePiece("Q", 5, 276, 207),
      makePiece("K", 6, 276, 0, { "data-illegal": "" }), makePiece("N", 6, 345, 138, { "data-illegal": "" }),
      makePiece("R", 6, 483, 0, { "data-illegal": "" }), makePiece("P", 6, 276, 138, { "data-illegal": "" }),
      makePiece("Q", 6, 414, 483, { "data-illegal": "" }),
      makePiece("B", 5, -68.064, 488.936, { count: "1", "data-bank": "" })
    ];
    const bankW_B = pieces[pieces.length - 1];
    const bot = makePlayerBox("0", "rgb(202, 202, 202)", 100, "1:28");
    const top = makePlayerBox("2", "rgb(91, 88, 87)", 70, "2:14");
    const boardEl = makeMockNode({ cls: "TheBoard-layers", attrs: { "data-board-layers": "" } });
    const cols = makeSqGrid([{ col: 5, row: 6, hl: 6 }, { col: 5, row: 7, hl: 5 }, { col: 6, row: 7, hl: 6 }]);
    const sqLayer = makeMockNode({ cls: "TheBoard-squares" });
    boardEl._qMap = {
      ".playerbox-bottom": bot.box,
      ".playerbox-top": top.box,
      ".playerbox-bottom .clock-face": bot.clockEl,
      ".playerbox-top .clock-face": top.clockEl,
      ".TheBoard-bankSquares, .TheBoard-pieces .piece[data-bank]": bankW_B,
      ".TheBoard-squares": sqLayer,
      '.TheBoard-pieces .piece[data-bank][data-piece="B"][data-color="5"]': bankW_B
    };
    boardEl._qAllMap = {
      ".TheBoard-pieces .piece[data-piece][data-color]": pieces,
      ".playerbox-component": [bot.box, top.box],
      ".TheBoard-squares > div": cols
    };
    class MockMouseEvent { constructor(type, init = {}) { this.type = type; Object.assign(this, init); } }
    sb.ctx.MouseEvent = MockMouseEvent;
    sb.ctx.PointerEvent = MockMouseEvent;
    const origQS = sb.document.querySelector;
    sb.document.querySelector = (sel) => (String(sel).includes("TheBoard-layers") ? boardEl : origQS(sel));
    sb.document.elementFromPoint = () => sqLayer;
    try {
      assert.equal(isSupportedScriptPage(), true);
      assert.equal(detectActiveVariant().key, "crazyhouse");
      const snap = readCcVarBoardState();
      assert.ok(snap);
      assert.equal(snap.playingAs, 1);
      assert.equal(snap.turn, "w");
      assert.equal(snap.pocket, "BPqn");
      assert.equal(snap.fen, "r1b1k2r/ppp2ppp/2p1pn2/4Q3/8/1PP2BP1/1P2P2P/RNBn1KqR[BPqn] w kq - 0 1");

      const game = getActiveGame();
      assert.equal(game._isCcVarProxy, true);
      const clks = readRawClocks(game, snap.fen);
      assert.equal(clks.wMs, 88000);
      assert.equal(clks.bMs, 134000);

      state.playingAs = 1;
      const dropOk = playCcVarDomClickMove("B@d2", boardEl);
      assert.equal(dropOk, true);
      assert.ok(bankW_B.dispatched.length >= 2);
    } finally {
      sb.document.querySelector = origQS;
    }
  }

  // 2) 3-Check live snapshot (Black to move, data-lives order, 7-field FEN clock ply)
  {
    const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/variants/3-check/game/456" });
    const { detectActiveVariant } = sb.reg.require("core/config.js");
    const { resetCcVarCache, readCcVarBoardState } = sb.reg.require("chess/cc-variants-adapter.js");
    const { getClockTimesMs } = sb.reg.require("analysis/clocks.js");
    resetCcVarCache();

    const pieces = [
      makePiece("R", 5, 0, 483), makePiece("N", 5, 69, 483), makePiece("Q", 5, 207, 483),
      makePiece("B", 5, 138, 276), makePiece("N", 5, 414, 483), makePiece("R", 5, 483, 483),
      makePiece("P", 5, 0, 414), makePiece("P", 5, 69, 345), makePiece("P", 5, 138, 414),
      makePiece("P", 5, 345, 414), makePiece("P", 5, 414, 414), makePiece("P", 5, 483, 414),
      makePiece("P", 6, 0, 69), makePiece("P", 6, 138, 69), makePiece("P", 6, 207, 69),
      makePiece("P", 6, 345, 69), makePiece("P", 6, 483, 69), makePiece("R", 6, 0, 0),
      makePiece("N", 6, 69, 0), makePiece("Q", 6, 207, 0), makePiece("B", 5, 138, 483),
      makePiece("K", 5, 276, 483, { "data-lives": "2" }), makePiece("P", 5, 207, 414),
      makePiece("P", 5, 276, 276), makePiece("P", 6, 69, 69), makePiece("P", 6, 276, 207),
      makePiece("P", 6, 414, 69), makePiece("B", 6, 138, 0),
      makePiece("K", 6, 276, 69, { "data-lives": "1" }), makePiece("B", 6, 345, 0),
      makePiece("N", 6, 414, 0), makePiece("R", 6, 483, 0)
    ];
    const bot = makePlayerBox("0", "rgb(202, 202, 202)", 70, "2:49");
    const top = makePlayerBox("2", "rgb(91, 88, 87)", 100, "2:36");
    const boardEl = makeMockNode({ cls: "TheBoard-layers", attrs: { "data-board-layers": "" } });
    const cols = makeSqGrid([{ col: 1, row: 5, hl: 5 }, { col: 1, row: 6, hl: 5 }]);
    boardEl._qMap = {
      ".playerbox-bottom": bot.box,
      ".playerbox-top": top.box,
      ".playerbox-bottom .clock-face": bot.clockEl,
      ".playerbox-top .clock-face": top.clockEl,
      ".TheBoard-pieces .piece[data-lives]": pieces[21]
    };
    boardEl._qAllMap = {
      ".TheBoard-pieces .piece[data-piece][data-color]": pieces,
      ".playerbox-component": [bot.box, top.box],
      ".TheBoard-squares > div": cols
    };
    const origQS = sb.document.querySelector;
    sb.document.querySelector = (sel) => (String(sel).includes("TheBoard-layers") ? boardEl : origQS(sel));
    try {
      assert.equal(detectActiveVariant().key, "3check");
      const snap = readCcVarBoardState();
      assert.ok(snap);
      assert.equal(snap.turn, "b");
      assert.equal(snap.wLives, 2);
      assert.equal(snap.bLives, 1);
      // Fairy-Stockfish order: remaining_checks[WHITE]=bLives, remaining_checks[BLACK]=wLives
      assert.ok(snap.fen.endsWith(" b KQ - 1+2 0 1"), `unexpected 3check fen: ${snap.fen}`);

      const clks = getClockTimesMs({ _isCcVarProxy: true, getBoardEl: () => boardEl, getPlayingAs: () => 1 }, "8/8/8/8/8/8/8/8 b KQ - 1+2 0 9");
      assert.equal(clks.wMs, 169000);
      assert.equal(clks.bMs, 156000);
      assert.equal(sb.reg.require("core/state.js").state._prevClockPly, 17);
    } finally {
      sb.document.querySelector = origQS;
    }
  }

  // 3) Chess960 live snapshot (castled white king c1/d1, White to move) + Fog of War guard
  {
    const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/variants/chess960/game/789" });
    const { detectActiveVariant } = sb.reg.require("core/config.js");
    const { resetCcVarCache, readCcVarBoardState } = sb.reg.require("chess/cc-variants-adapter.js");
    resetCcVarCache();

    const pieces = [
      makePiece("R", 5, 207, 483), makePiece("N", 5, 138, 345), makePiece("N", 5, 207, 345),
      makePiece("K", 5, 138, 483), makePiece("B", 5, 276, 483), makePiece("B", 5, 345, 483),
      makePiece("R", 5, 414, 483), makePiece("Q", 5, 483, 483),
      makePiece("P", 5, 0, 414), makePiece("P", 5, 69, 414), makePiece("P", 5, 138, 414),
      makePiece("P", 5, 207, 414), makePiece("P", 5, 276, 276), makePiece("P", 5, 345, 414),
      makePiece("P", 5, 414, 345), makePiece("P", 5, 483, 414),
      makePiece("P", 6, 0, 69), makePiece("P", 6, 69, 69), makePiece("P", 6, 138, 69),
      makePiece("P", 6, 207, 69), makePiece("P", 6, 276, 69), makePiece("P", 6, 345, 138),
      makePiece("P", 6, 414, 69), makePiece("P", 6, 483, 207),
      makePiece("R", 6, 0, 0), makePiece("N", 6, 138, 138), makePiece("N", 6, 207, 138),
      makePiece("K", 6, 207, 0), makePiece("B", 6, 414, 138), makePiece("B", 6, 345, 0),
      makePiece("R", 6, 414, 0), makePiece("Q", 6, 483, 0)
    ];
    const bot = makePlayerBox("0", "rgb(202, 202, 202)", 100, "2:44");
    const top = makePlayerBox("2", "rgb(91, 88, 87)", 70, "2:42");
    const boardEl = makeMockNode({ cls: "TheBoard-layers", attrs: { "data-board-layers": "" } });
    const cols = makeSqGrid([{ col: 7, row: 1, hl: 6 }, { col: 7, row: 3, hl: 6 }]);
    boardEl._qMap = {
      ".playerbox-bottom": bot.box,
      ".playerbox-top": top.box,
      ".playerbox-bottom .clock-face": bot.clockEl,
      ".playerbox-top .clock-face": top.clockEl
    };
    boardEl._qAllMap = {
      ".TheBoard-pieces .piece[data-piece][data-color]": pieces,
      ".playerbox-component": [bot.box, top.box],
      ".TheBoard-squares > div": cols
    };
    const origQS = sb.document.querySelector;
    sb.document.querySelector = (sel) => (String(sel).includes("TheBoard-layers") ? boardEl : origQS(sel));
    try {
      const v = detectActiveVariant();
      assert.equal(v.isChess960, true);
      assert.equal(v.requiresFairy, false);
      const snap = readCcVarBoardState();
      assert.ok(snap);
      assert.equal(snap.turn, "w");
      assert.equal(snap.fen, "r2k1brq/ppppp1p1/2nn1pb1/7p/4P3/2NN2P1/PPPP1P1P/2KRBBRQ w - h6 0 1");

      // Fullmove counter advances cleanly on b -> w transitions (prevents currPly < prevPly history bug)
      bot.clockEl.style.filter = "brightness(70%)";
      top.clockEl.style.filter = "brightness(100%)";
      pieces[12].style.transform = "translate(276px, 207px)";
      const snapB = readCcVarBoardState();
      assert.ok(snapB && snapB.turn === "b" && snapB.fen.endsWith(" 0 1"), `expected b fullmove 1: ${snapB?.fen}`);
      bot.clockEl.style.filter = "brightness(100%)";
      top.clockEl.style.filter = "brightness(70%)";
      pieces[23].style.transform = "translate(483px, 276px)";
      const snapW2 = readCcVarBoardState();
      assert.ok(snapW2 && snapW2.turn === "w" && snapW2.fen.endsWith(" 0 2"), `expected w fullmove 2: ${snapW2?.fen}`);

      // Fog of War guard: partial DOM board must never produce a FEN
      boardEl._qMap[".TheBoard-fogPreview"] = makeMockNode({ cls: "TheBoard-fogPreview" });
      assert.equal(readCcVarBoardState(), null);
    } finally {
      sb.document.querySelector = origQS;
    }
  }
});

test("Chess.com tournament auto-queue detects and clicks .game-over-arena-button-button ('Next Arena Game') only when ready", () => {
  const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/game/live/999001" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { checkAutoQueue } = sb.reg.require("automation/auto-queue.js");

  let clicks = 0;
  const arenaBtn = sb.makeEl("BUTTON");
  arenaBtn.className = "cc-button-component_08ae8e4 cc-button-primary_08ae8e4 cc-button-xx-large_08ae8e4 cc-button-full_08ae8e4 game-over-arena-button-button";
  arenaBtn.textContent = "Next Arena Game";
  arenaBtn.innerText = "Next Arena Game";
  arenaBtn.dataset = { disabled: "false", loading: "false" };
  arenaBtn.click = () => { clicks++; };

  const origQS = sb.document.querySelector;
  const origQSA = sb.document.querySelectorAll;
  sb.document.querySelector = (sel) => (String(sel).includes("game-over-arena-button") ? arenaBtn : origQS(sel));
  sb.document.querySelectorAll = (sel) => (String(sel).includes("game-over-arena-button") ? [arenaBtn] : origQSA(sel));

  try {
    settings.autoQueue = true;
    settings.autoRematch = false;
    settings.autoQueueMinDelay = 0.5;
    settings.autoQueueMaxDelay = 0.5;
    settings.autoQueueMaxGames = 0;
    state.autoQueuePlayedCount = 0;
    state.queueTimeout = null;
    state._autoQueuedGameKey = null;

    // 1) Disabled / loading state must not queue
    arenaBtn.dataset.disabled = "true";
    checkAutoQueue();
    assert.equal(sb.activeTimers.size, 0);
    arenaBtn.dataset.disabled = "false";
    arenaBtn.dataset.loading = "true";
    checkAutoQueue();
    assert.equal(sb.activeTimers.size, 0);

    // 2) Ready arena button schedules and executes click once
    arenaBtn.dataset.loading = "false";
    checkAutoQueue();
    assert.ok(state.queueTimeout && sb.activeTimers.size >= 1);
    const entry = sb.activeTimers.get(state.queueTimeout);
    sb.activeTimers.delete(state.queueTimeout);
    entry.fn();
    assert.equal(clicks, 1);
    assert.equal(state.autoQueuePlayedCount, 1);
  } finally {
    sb.document.querySelector = origQS;
    sb.document.querySelectorAll = origQSA;
  }
});

test("Standard Search Depth UI is shown when Auto-Skill is off and hidden when Auto-Skill is on", () => {
  const sb = createTestSandbox();
  const { settings } = sb.reg.require("core/state.js");
  const { buildPanelHtml } = sb.reg.require("ui/templates/panel-html.js");
  settings.autoSkill = false;
  const htmlOff = buildPanelHtml({
    STOCKFISH_ICON: "<svg></svg>",
    initLayout: "double",
    savedW: "560px",
    savedH: "auto",
    initSize: { w: "560px", h: "auto", minW: 500 },
    reportGeom: { x: "auto", y: 64, w: "276px", h: "auto", minW: 240, minH: 180, right: 340 },
    isMini: false
  });
  assert.ok(htmlOff.includes('id="rowEngineDepth"') && htmlOff.includes('id="inpEngineDepth"') && /id="rowEngineDepth"[^>]*display:flex/.test(htmlOff));
  settings.autoSkill = true;
  const htmlOn = buildPanelHtml({
    STOCKFISH_ICON: "<svg></svg>",
    initLayout: "double",
    savedW: "560px",
    savedH: "auto",
    initSize: { w: "560px", h: "auto", minW: 500 },
    reportGeom: { x: "auto", y: 64, w: "276px", h: "auto", minW: 240, minH: 180, right: 340 },
    isMini: false
  });
  assert.ok(/id="rowEngineDepth"[^>]*display:none/.test(htmlOn));
  assert.equal(typeof settings.depth, "number");
});

test("iOS Safari Maia-3 persistence: writeCache reports quota errors, retries stale IDB handles, and surfaces RAM ONLY warning", () => {
  const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/play/online" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { writeCache, isStaleIdbError, isQuotaIdbError, toExactArrayBuffer } = sb.reg.require("engines/cache-download.js");
  const { updateLocalSettingsUI } = sb.reg.require("ui/theme.js");

  assert.equal(isStaleIdbError({ name: "InvalidStateError", message: "IDBDatabase closing" }), true);
  assert.equal(isStaleIdbError({ name: "UnknownError", message: "Connection to Indexed Database server lost" }), true);
  assert.equal(isQuotaIdbError({ name: "QuotaExceededError", message: "Quota exceeded" }), true);

  const sub = new Uint8Array([1, 2, 3, 4, 5]).subarray(1, 4);
  const exact = toExactArrayBuffer(sub);
  assert.equal(exact instanceof ArrayBuffer, true);
  assert.equal(exact.byteLength, 3);
  assert.deepEqual(Array.from(new Uint8Array(exact)), [2, 3, 4]);

  // Quota abort must report ok:false + quota:true instead of silently succeeding
  let quotaRes = null;
  const quotaDb = {
    transaction() {
      const tx = {
        error: { name: "QuotaExceededError", message: "Quota exceeded" },
        oncomplete: null,
        onerror: null,
        onabort: null,
        objectStore() {
          return {
            put() {
              const req = { error: tx.error, onerror: null };
              sb.ctx.setTimeout(() => { if (tx.onabort) tx.onabort(); }, 0);
              return req;
            }
          };
        }
      };
      return tx;
    }
  };
  writeCache(quotaDb, "maia3_5m_onnx", new Uint8Array(8), (r) => { quotaRes = r; });
  const qTimer = Array.from(sb.activeTimers.values())[0];
  assert.ok(qTimer);
  qTimer.fn();
  assert.equal(quotaRes?.ok, false);
  assert.equal(quotaRes?.quota, true);

  // updateLocalSettingsUI surfaces RAM ONLY warning when cache persistence failed while ready
  const badge = sb.makeEl("SPAN");
  const phase = sb.makeEl("SPAN");
  const detail = sb.makeEl("SPAN");
  const fill = sb.makeEl("DIV");
  const els = { activeModelBadge: badge, progressPhaseLabel: phase, progressDetailLabel: detail, localProgressFill: fill };
  state.shadow = { getElementById: (id) => els[id] || null };
  settings.localModelId = "maia3_5m";
  state.engineStatus = "ready";
  state._cacheSaveWarning = "Storage quota full — running in RAM only (not saved across refresh).";
  updateLocalSettingsUI();
  assert.equal(badge.textContent, "RAM ONLY");
  assert.equal(detail.textContent, "Not Saved (RAM)");
  assert.equal(phase.textContent, state._cacheSaveWarning);

  // Separate runtime warning still triggers RAM ONLY even if ONNX warning is empty
  state._cacheSaveWarning = "";
  state._rtCacheSaveWarning = "Storage quota full — Maia-3 runtime not saved across refresh.";
  updateLocalSettingsUI();
  assert.equal(badge.textContent, "RAM ONLY");
  assert.equal(phase.textContent, state._rtCacheSaveWarning);

  // Verify lobby pre-cache path saves runtime bundle immediately while loadLocalEngine defers until transpile
  const maia3Src = fs.readFileSync(path.join(REPO_ROOT, "src/engines/maia3.js"), "utf8");
  const loaderSrc = fs.readFileSync(path.join(REPO_ROOT, "src/engines/loader.js"), "utf8");
  assert.match(maia3Src, /if \(db && opts\.deferSave\)/);
  assert.match(loaderSrc, /deferSave:\s*true/);

  // Verify inspectEntryMeta never deletes metadata when hasCacheKey errors
  const cacheSrc = fs.readFileSync(path.join(REPO_ROOT, "src/engines/cache-download.js"), "utf8");
  assert.match(cacheSrc, /else if \(errored\)/);
  assert.match(cacheSrc, /_opfsWriteBinary/);
  assert.match(cacheSrc, /_writeChunkedIdb/);
  assert.match(maia3Src, /ORT_WASM_BIN_KEY/);
  assert.match(maia3Src, /hasOrtWasmSep/);
});

test("iOS Safari async GM.getValue hydration and chunked IDB fallback persist settings and large engines cleanly", async () => {
  const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/play/online" });
  const { settings } = sb.reg.require("core/state.js");
  const { loadSettings, hydrateSettingsFromGmAsync, saveSetting } = sb.reg.require("core/storage.js");
  const { writeCache, readCache, deleteCache } = sb.reg.require("engines/cache-download.js");
  const { GameHistory } = sb.reg.require("features/game-history.js");

  // 1) Async-only GM.getValue restores settings even when sync GM_getValue and localStorage are absent/empty,
  //    without loadSettings() overwriting persisted GM values before hydration finishes.
  const asyncStore = new Map([
    ["bot_depth", 13],
    ["bot_highlightColor", "#ff5500"],
    ["bot_autoQueuePlayedCount", 4]
  ]);
  delete sb.ctx.GM_getValue;
  delete sb.ctx.GM_setValue;
  sb.ctx.GM = {
    getValue: async (k) => asyncStore.get(k),
    setValue: async (k, v) => { asyncStore.set(k, v); }
  };
  loadSettings();
  assert.equal(asyncStore.get("bot_autoQueuePlayedCount"), 4, "loadSettings must not wipe persisted GM.getValue before async hydration");

  let hydrated = false;
  const hydrateP = hydrateSettingsFromGmAsync(() => { hydrated = true; }, { force: true });
  saveSetting("highlightColor", "#00aa88");
  const changed = await hydrateP;
  assert.equal(changed, true);
  assert.equal(hydrated, true);
  assert.equal(settings.depth, 13);
  assert.equal(settings.highlightColor, "#00aa88", "In-flight async hydration must not clobber concurrent user writes");

  // GameHistory exposes resetDb() for iOS BFCache pageshow recovery
  assert.equal(typeof GameHistory.resetDb, "function");

  // 2) Chunked IDB round-trip (>4MB payload) works when OPFS is unavailable
  const kv = new Map();
  const fakeDb = {
    transaction(_store, _mode) {
      const tx = {
        error: null, oncomplete: null, onerror: null, onabort: null,
        objectStore() {
          return {
            put(v, k) {
              kv.set(k, v);
              const req = { error: null, onerror: null };
              queueMicrotask(() => { if (tx.oncomplete) tx.oncomplete(); });
              return req;
            },
            get(k) {
              const req = { result: kv.get(k), error: null, onsuccess: null, onerror: null };
              queueMicrotask(() => { if (req.onsuccess) req.onsuccess({ target: req }); });
              return req;
            },
            delete(k) {
              kv.delete(k);
              const req = { error: null, onerror: null };
              queueMicrotask(() => { if (tx.oncomplete) tx.oncomplete(); });
              return req;
            }
          };
        }
      };
      return tx;
    }
  };
  const big = new Uint8Array(5 * 1024 * 1024 + 17);
  for (let i = 0; i < big.length; i += 4096) big[i] = (i >> 12) & 0xff;
  big[big.length - 1] = 0xab;
  const wr = await new Promise((res) => writeCache(fakeDb, "maia3_5m_onnx", big, res));
  assert.equal(wr.ok, true);
  assert.equal(wr.backend, "idb_chunked");
  assert.equal(kv.get("maia3_5m_onnx").__sfChunked, true);
  const rd = await new Promise((res) => readCache(fakeDb, "maia3_5m_onnx", (_, v) => res(v)));
  assert.equal(rd instanceof ArrayBuffer, true);
  assert.equal(rd.byteLength, big.byteLength);
  assert.equal(new Uint8Array(rd)[big.length - 1], 0xab);
  await new Promise((res) => deleteCache(fakeDb, "maia3_5m_onnx", res));
  assert.equal(kv.has("maia3_5m_onnx"), false);
  assert.equal(kv.has("idb_c_maia3_5m_onnx_0"), false);
});

test("Fairy variant pages restrict models to Fairy-Stockfish (ST only when non-isolated), hide non-applicable settings, and regular games hide Fairy models", () => {
  const renderHtml = (sb) => sb.reg.require("ui/templates/panel-html.js").buildPanelHtml({
    STOCKFISH_ICON: "<svg></svg>",
    initLayout: "double",
    savedW: "560px",
    savedH: "auto",
    initSize: { w: "560px", h: "auto", minW: 500 },
    reportGeom: { x: "auto", y: 64, w: "276px", h: "auto", minW: 240, minH: 180, right: 340 },
    isMini: false
  });
  const extractModelOpts = (html) => {
    const m = html.match(/<select id="localModelSel"[^>]*>([\s\S]*?)<\/select>/);
    return m ? Array.from(m[1].matchAll(/value="([^"]+)"/g)).map((x) => x[1]) : [];
  };

  // 1) Regular Chess.com game page excludes Fairy-Stockfish models
  {
    const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/game/live/12345" });
    const html = renderHtml(sb);
    const opts = extractModelOpts(html);
    assert.ok(html.includes('data-mode="game"'));
    assert.ok(opts.includes("sf19_lite") && opts.includes("maia3_5m"));
    assert.ok(!opts.includes("fairy_st") && !opts.includes("fairy_mt"));
  }

  // 2) Chess.com /variants/crazyhouse (non-isolated) exposes ONLY fairy_st and sets data-mode="variant"
  {
    const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/variants/crazyhouse/game/123" });
    const html = renderHtml(sb);
    const opts = extractModelOpts(html);
    assert.ok(html.includes('data-mode="variant"'));
    assert.deepEqual(opts, ["fairy_st"]);
    assert.ok(html.includes('id="wrapGameEngineExtras"') && html.includes('class="game-only-ctrl standard-only-ctrl" id="wrapGameEngineExtras"'));
    assert.ok(html.includes('class="vis-card standard-only-ctrl" id="sectTacticalOverlays"'));
    assert.ok(html.includes('class="mod-divider standard-only-ctrl"'));
  }

  // 3) Isolated variant page exposes both fairy_st and fairy_mt (no standard models)
  {
    const sb = createTestSandbox({ hostname: "lichess.org", pathname: "/abc12345" });
    sb.ctx.crossOriginIsolated = true;
    sb.ctx.SharedArrayBuffer = function SharedArrayBuffer() {};
    sb.ctx.Atomics = {};
    sb.ctx.WebAssembly = { validate: () => true };
    const scriptEl = sb.makeEl("SCRIPT");
    scriptEl.id = "page-init-data";
    scriptEl.textContent = JSON.stringify({ data: { game: { variant: { key: "crazyhouse" } } } });
    const roundEl = sb.makeEl("MAIN");
    const origGetById = sb.document.getElementById;
    const origQS = sb.document.querySelector;
    sb.document.getElementById = (id) => (id === "page-init-data" ? scriptEl : origGetById(id));
    sb.document.querySelector = (sel) => (String(sel).includes("main.round") ? roundEl : origQS(sel));
    try {
      const html = renderHtml(sb);
      const opts = extractModelOpts(html);
      assert.ok(html.includes('data-mode="variant"'));
      assert.deepEqual(opts, ["fairy_st", "fairy_mt"]);
    } finally {
      sb.document.getElementById = origGetById;
      sb.document.querySelector = origQS;
    }
  }

  // 4) Running fairy_st worker works even when settings.localModelId is sf19_lite,
  //    getActiveModelTitle reports Fairy-Stockfish ST, and iOS never falls back to Cloud on variants
  {
    const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/variants/crazyhouse/game/123" });
    const prevNav = sb.ctx.navigator;
    sb.ctx.navigator = { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1", maxTouchPoints: 5 };
    const { state, settings } = sb.reg.require("core/state.js");
    const { analyzeLocal } = sb.reg.require("analysis/local-analyze.js");
    const { getActiveModelTitle } = sb.reg.require("analysis/dispatch.js");
    const cloud = sb.reg.require("analysis/cloud-apis.js");
    let cloudCalls = 0;
    const origCloud = cloud.analyzeCloud;
    cloud.analyzeCloud = () => { cloudCalls++; };
    try {
      settings.engineMode = "cloud";
      settings.localModelId = "sf19_lite";
      assert.equal(getActiveModelTitle(), "Fairy-Stockfish ST");

      // Unloaded variant on iOS must NOT hit standard Cloud APIs
      state.localEngine = null;
      state.engineStatus = "not_installed";
      state.engineLoadingInProgress = false;
      analyzeLocal("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR[] w KQkq - 0 1", 12);
      assert.equal(cloudCalls, 0);
      assert.match(state.lastLiveResult, /Needs Fairy-Stockfish/);

      // Loaded fairy_st worker must be accepted even if settings.localModelId is sf19_lite
      // and must fence UCI_Variant/ucinewgame with isready before dispatching position+go.
      const sent = [];
      state.localEngine = { postMessage: (m) => sent.push(m) };
      state._loadedModelId = "fairy_st";
      state._loadedVariantKey = "";
      state.engineStatus = "ready";
      const zhFen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR[] w KQkq - 0 1";
      state.lastSentFEN = zhFen;
      state.lastSeenFEN = zhFen;
      const { handleLocalMessage } = sb.reg.require("analysis/local-analyze.js");
      analyzeLocal(zhFen, 10);
      assert.ok(sent.includes("setoption name UCI_Variant value crazyhouse"), "must set UCI_Variant before isready");
      assert.ok(sent.includes("ucinewgame"), "must reset engine on variant change");
      assert.ok(sent.includes("isready"), "must fence variant change with isready");
      assert.ok(!sent.some((c) => String(c).startsWith("go ")), "must wait for readyok before sending go");
      handleLocalMessage({ data: "readyok", currentTarget: state.localEngine });
      assert.ok(sent.some((c) => String(c).startsWith("go ")), "ready fairy_st worker must receive go command after readyok");
    } finally {
      cloud.analyzeCloud = origCloud;
      sb.ctx.navigator = prevNav;
    }
  }

  // 5) Chess.com /variants and ALL /variants/* routes (hub, trailing slash, generic game slug, chess960, unknown variant, locale prefix)
  //    MUST be detected as variant mode and expose ONLY Fairy-Stockfish.
  for (const vPath of [
    "/variants",
    "/variants/",
    "/variants/game/123456",
    "/variants/chess960",
    "/variants/4-player-chess"
  ]) {
    const sb = createTestSandbox({ hostname: "www.chess.com", pathname: vPath });
    const cfg = sb.reg.require("core/config.js");
    assert.equal(cfg.isCcVariantsPage(), true, `${vPath} must match isCcVariantsPage()`);
    assert.equal(cfg.isFairyVariantContext(), true, `${vPath} must match isFairyVariantContext()`);
    const html = renderHtml(sb);
    const opts = extractModelOpts(html);
    assert.ok(html.includes('data-mode="variant"'), `${vPath} must render data-mode="variant"`);
    assert.deepEqual(opts, ["fairy_st"], `${vPath} must restrict models to fairy_st when non-isolated`);

    const { state, settings } = sb.reg.require("core/state.js");
    settings.localModelId = "sf19_lite";
    const sel = sb.makeEl("SELECT");
    sel.dataset = {};
    const els = { localModelSel: sel };
    state.shadow = { getElementById: (id) => els[id] || null };
    sb.reg.require("ui/theme.js").updateLocalSettingsUI();
    assert.equal(sel.value, "fairy_st", `${vPath} updateLocalSettingsUI must select fairy_st`);
    assert.ok(sel.innerHTML.includes('value="fairy_st"') && !sel.innerHTML.includes('value="sf19_lite"'));
  }

  // 5b) Fog of War routes (/variants/fog-of-war, /es/variants/fog-of-war) MUST isolate exclusively to obscuro_fow
  //     and show ONLY Obscuro FoW settings.
  for (const fogPath of ["/variants/fog-of-war", "/es/variants/fog-of-war"]) {
    const sb = createTestSandbox({ hostname: "www.chess.com", pathname: fogPath });
    const cfg = sb.reg.require("core/config.js");
    assert.equal(cfg.isCcVariantsPage(), true, `${fogPath} must match isCcVariantsPage()`);
    assert.equal(cfg.isFairyVariantContext(), true, `${fogPath} must match isFairyVariantContext()`);
    assert.equal(cfg.isFogOfWarContext(), true, `${fogPath} must match isFogOfWarContext()`);
    assert.equal(cfg.detectActiveVariant().supported, true, `${fogPath} must be supported via obscuro_fow`);
    assert.equal(cfg.getVariantDisplayInfo().state, "ok");
    const html = renderHtml(sb);
    const opts = extractModelOpts(html);
    assert.ok(html.includes('data-mode="variant"'), `${fogPath} must render data-mode="variant"`);
    assert.deepEqual(opts, ["obscuro_fow"], `${fogPath} must restrict models exclusively to obscuro_fow`);

    const { state, settings } = sb.reg.require("core/state.js");
    settings.localModelId = "sf19_lite";
    settings.varModelId = "fairy_st";
    const sel = sb.makeEl("SELECT");
    sel.dataset = {};
    const ids = [
      "localModelSel", "rowLocalPerfPreset", "lblPerfPresetDesc", "rowSharedFolderSection",
      "rowHash", "rowMoveOverhead", "rowSlowMover", "rowContempt", "rowSkillLevel", "rowLimitStrength", "rowMinThink",
      "rowMaiaElo", "rowMaiaTemp", "rowMaiaTopP", "rowHmTacticalGuard", "rowHmSitThresh", "rowHmTemp", "rowHmNote",
      "rowFowDifficulty", "rowFowTimeMs", "rowFowWorlds", "rowFowMaxRounds", "rowFowSfDepth", "rowFowNote",
      "lblLocalParamsTitle", "localStrengthBanner"
    ];
    const els = {};
    for (const id of ids) els[id] = id === "localModelSel" ? sel : sb.makeEl("DIV");
    state.shadow = { getElementById: (id) => els[id] || null };
    sb.reg.require("ui/theme.js").updateLocalSettingsUI();
    assert.equal(sel.value, "obscuro_fow", `${fogPath} updateLocalSettingsUI must select obscuro_fow`);
    assert.ok(sel.innerHTML.includes('value="obscuro_fow"') && !sel.innerHTML.includes('value="fairy_st"') && !sel.innerHTML.includes('value="sf19_lite"'));
    assert.equal(els.rowFowDifficulty.style.display, "");
    assert.equal(els.rowFowTimeMs.style.display, "");
    assert.equal(els.rowFowWorlds.style.display, "");
    assert.equal(els.rowFowMaxRounds.style.display, "");
    assert.equal(els.rowFowSfDepth.style.display, "");
    assert.equal(els.rowFowNote.style.display, "");
    assert.equal(els.rowHash.style.display, "none");
    assert.equal(els.rowSkillLevel.style.display, "none");
    assert.equal(els.rowMaiaElo.style.display, "none");
    assert.equal(els.rowHmNote.style.display, "none");
    assert.equal(els.rowLocalPerfPreset.style.display, "none");
    assert.equal(els.rowSharedFolderSection.style.display, "none");
    assert.equal(els.lblLocalParamsTitle.textContent, "Obscuro Fog of War Settings");
  }

  // 6) Variant settings are completely isolated from standard game settings, and engineStatus==="error" never clears lastSanitizedBoardFEN
  {
    const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/variants/crazyhouse/game/123" });
    const cfg = sb.reg.require("core/config.js");
    const { state, settings } = sb.reg.require("core/state.js");
    const { analyzeLocal } = sb.reg.require("analysis/local-analyze.js");

    settings.autoRun = false;
    settings.autoMove = true;
    settings.humanMode = true;
    settings.simulateMouse = true;
    settings.showEvalBar = false;
    settings.showPVArrows = true;
    settings.minDelay = 9;
    settings.maxDelay = 12;
    settings.moveKeybind = "M";

    settings.varAutoRun = true;
    settings.varAutoMove = false;
    settings.varShowEvalBar = true;
    settings.varShowPVArrows = false;
    settings.varMinDelay = 0.5;
    settings.varMaxDelay = 1.5;
    settings.varMoveKeybind = "V";

    assert.equal(cfg.isAutoRunOn(), true);
    assert.equal(cfg.isAutoMoveOn(), false);
    assert.equal(cfg.isHumanModeActive(), false);
    assert.equal(cfg.isSimMouseOn(), false);
    assert.equal(cfg.isEvalBarOn(), true);
    assert.equal(cfg.isPvArrowsOn(), false);
    assert.equal(cfg.getMoveKeybind(), "V");
    const varWin = cfg.getActiveDelayWindow();
    assert.equal(varWin.minSec, 0.5);
    assert.equal(varWin.maxSec, 1.5);

    // Error state must NOT clear lastSanitizedBoardFEN (prevents 40Hz retry/lag loop)
    const testFen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR[] w KQkq - 0 1";
    state.localEngine = null;
    state.engineStatus = "error";
    state.lastSanitizedBoardFEN = testFen;
    analyzeLocal(testFen, 14);
    assert.equal(state.lastSanitizedBoardFEN, testFen);

    // #sectVariantControls is rendered in HTML
    const html = renderHtml(sb);
    assert.ok(html.includes('id="sectVariantControls"') && html.includes('id="chkVarRun"') && html.includes('id="inpVarMin"'));
  }

  // 7) fairy_st points to verified single-threaded cdnjs Multi-Variant SF10 WASM + pure-JS fallback,
  //    and antichess maps to giveaway when engine reports giveaway without antichess.
  {
    const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/variants/antichess/game/123" });
    const reg = sb.reg.require("engines/registry.js");
    const { state } = sb.reg.require("core/state.js");
    const { sendEngineInitCommands } = sb.reg.require("engines/engine-core.js");
    const fst = reg.getEngineById("fairy_st");
    assert.equal(fst.apiStyle, "worker");
    assert.equal(fst.requiresIsolation, false);
    assert.match(fst.jsUrl, /^https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/stockfish\.js\/10\.0\.2\/stockfish\.wasm\.js$/);
    assert.match(fst.wasmUrl, /^https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/stockfish\.js\/10\.0\.2\/stockfish\.wasm$/);
    assert.match(fst.asmFallbackUrl, /^https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/stockfish\.js\/10\.0\.2\/stockfish\.js$/);

    const cmds = [];
    state.localEngine = { postMessage: (c) => cmds.push(c) };
    state._availableEngineOptions = new Set(["uci_variant", "uci_chess960", "hash", "slow mover"]);
    state._availableUciVariants = new Set(["chess", "giveaway", "atomic", "crazyhouse", "horde", "kingofthehill", "racingkings", "3check"]);
    sendEngineInitCommands("fairy_st");
    assert.ok(cmds.includes("setoption name UCI_Variant value giveaway"));
  }

  // 8) Chess.com homepage (/ and /home) is supported, redundant btnVarOpenModels is gone,
  //    Slow Mover & Contempt exist in Local Engines, Visuals/AdvUI cards are collapsible,
  //    and variant depth / human timing / scramble controls exist cleanly.
  {
    const sbHome = createTestSandbox({ hostname: "www.chess.com", pathname: "/" });
    assert.equal(sbHome.reg.require("core/config.js").isSupportedScriptPage(), true);
    const sbHome2 = createTestSandbox({ hostname: "www.chess.com", pathname: "/home" });
    assert.equal(sbHome2.reg.require("core/config.js").isSupportedScriptPage(), true);

    const html = renderHtml(sbHome);
    assert.ok(!html.includes('id="btnVarOpenModels"'));
    assert.ok(html.includes('id="rowSlowMover"') && html.includes('id="localSlowMover"'));
    assert.ok(html.includes('id="rowContempt"') && html.includes('id="localContempt"'));
    assert.ok(html.includes('id="inpVarDepth"') && html.includes('id="chkVarHumanMode"') && html.includes('id="chkVarScrambleMode"'));
    assert.ok(html.includes('data-cardfold="visHighlights"') && html.includes('data-cardfold="advSurface"'));
  }

  // 9) Concise #varActiveBadge, unsupported-variant blocking, and universal variant human timing
  {
    // Supported variant badge shows exact name
    const sbAtom = createTestSandbox({ hostname: "www.chess.com", pathname: "/variants/atomic/game/123" });
    const cfgAtom = sbAtom.reg.require("core/config.js");
    assert.equal(cfgAtom.getVariantDisplayInfo().text, "Atomic");
    assert.equal(cfgAtom.getVariantDisplayInfo().state, "ok");
    const htmlAtom = renderHtml(sbAtom);
    assert.ok(htmlAtom.includes('id="varActiveBadge"') && htmlAtom.includes('>Atomic</span>'));

    // Lobby hub badge shows Lobby
    const sbLobby = createTestSandbox({ hostname: "www.chess.com", pathname: "/variants" });
    const dispLobby = sbLobby.reg.require("core/config.js").getVariantDisplayInfo();
    assert.equal(dispLobby.text, "Lobby");
    assert.equal(dispLobby.state, "idle");

    // Unsupported variants return supported:false and MUST NOT run analyze() or analyzeLocal()
    for (const uPath of ["/variants/4-player-chess", "/variants/duck-chess/game/99", "/variants/spell-chess", "/variants/crazyhouse-960", "/variants/team-crazyhouse", "/variants/atomic-960"]) {
      const sbU = createTestSandbox({ hostname: "www.chess.com", pathname: uPath });
      const cfgU = sbU.reg.require("core/config.js");
      const vU = cfgU.detectActiveVariant();
      assert.equal(vU.supported, false, `${uPath} must be marked unsupported`);
      assert.equal(cfgU.getVariantDisplayInfo().state, "bad");
      const { state } = sbU.reg.require("core/state.js");
      const sent = [];
      state.localEngine = { postMessage: (m) => sent.push(m) };
      state._loadedModelId = "fairy_st";
      state.engineStatus = "ready";
      const fenU = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
      state.lastSanitizedBoardFEN = fenU;
      sbU.reg.require("analysis/local-analyze.js").analyzeLocal(fenU, 12);
      assert.equal(sent.length, 0, `${uPath} must not send engine commands`);
      assert.equal(state.lastSanitizedBoardFEN, fenU, `${uPath} must not clear lastSanitizedBoardFEN`);
      sbU.reg.require("analysis/dispatch.js").analyze(12, fenU, false);
      assert.equal(sent.length, 0, `${uPath} analyze() must abort without running`);
      assert.equal(state.isThinking, false);
    }

    // Engine missing a variant in _availableUciVariants must block cleanly
    {
      const sbSr = createTestSandbox({ hostname: "www.chess.com", pathname: "/variants/seirawan/game/55" });
      const { state } = sbSr.reg.require("core/state.js");
      const cfgSr = sbSr.reg.require("core/config.js");
      state._loadedModelId = "fairy_st";
      state.engineStatus = "ready";
      state._availableUciVariants = new Set(["chess", "giveaway", "atomic", "crazyhouse", "horde", "kingofthehill", "racingkings", "3check"]);
      assert.equal(cfgSr.getVariantDisplayInfo().state, "bad");
      const sent = [];
      state.localEngine = { postMessage: (m) => sent.push(m) };
      sbSr.reg.require("analysis/local-analyze.js").analyzeLocal("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", 10);
      assert.equal(sent.length, 0);
    }

    // computeVariantHumanTiming handles Crazyhouse drops, Antichess captures, Horde material, KOTH hill-win,
    // Racing Kings finish, 3-check urgency, white start wait, and low-clock scramble anti-flag cap
    {
      const hg = sbAtom.reg.require("analysis/human-gradient.js");
      const { settings } = sbAtom.reg.require("core/state.js");
      settings.varHumanMode = true;
      settings.varScrambleMode = true;
      settings.varScrambleThresholdSec = 10;
      settings.varScrambleMinDelay = 0.2;
      settings.varScrambleMaxDelay = 0.7;
      settings.varHumanTimeScale = 1.0;

      const zhPhase = hg.computeVariantMaterialPhase("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR[QRN] w KQkq - 0 1", "crazyhouse");
      assert.ok(zhPhase < 0.15);
      const hordePhase = hg.computeVariantMaterialPhase("rnbqkbnr/pppppppp/8/1PP2PP1/PPPPPPPP/PPPPPPPP/PPPPPPPP/PPPPPPPP w kq - 0 1", "horde");
      assert.ok(hordePhase < 0.25, `Horde start phase should be low, got ${hordePhase}`);

      const clks = { wMs: 180000, bMs: 180000, incMs: 0 };
      const zhDrop = hg.computeVariantHumanTiming("N@f3", { type: "cp", rawVal: 30 }, { fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR[N] w KQkq - 0 5", side: "w", ply: 8 }, clks, { key: "crazyhouse" }, { randFn: () => 0.5 });
      assert.ok(zhDrop.targetTotalMs > 100 && zhDrop.tag.startsWith("DROP"));

      const kothWin = hg.computeVariantHumanTiming("e4e5", { type: "cp", rawVal: 999 }, { fen: "4k3/8/8/8/4K3/8/8/8 w - - 0 20", side: "w", ply: 38 }, clks, { key: "kingofthehill" }, { randFn: () => 0.5 });
      assert.equal(kothWin.tag.replace("*", ""), "HILL-WIN");

      const rkWin = hg.computeVariantHumanTiming("e7e8", { type: "cp", rawVal: 999 }, { fen: "8/4K3/8/8/8/8/8/4k3 w - - 0 14", side: "w", ply: 26 }, clks, { key: "racingkings" }, { randFn: () => 0.5 });
      assert.equal(rkWin.tag.replace("*", ""), "RACE-WIN");

      const acCap = hg.computeVariantHumanTiming("e4d5", { type: "cp", rawVal: 10 }, { fen: "4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 10", side: "w", ply: 18 }, clks, { key: "antichess" }, { randFn: () => 0.5 });
      assert.equal(acCap.tag.replace("*", ""), "FORCE-CAP");

      const chk3 = hg.computeVariantHumanTiming("e4e5", { type: "cp", rawVal: 40 }, { fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 1+3 0 6", side: "w", ply: 10 }, clks, { key: "3check" }, { randFn: () => 0.5 });
      assert.ok(chk3.targetTotalMs > 150);

      // Atomic exploding capture removing black king triggers instant goal snap (no false normal check)
      const atomWin = hg.computeVariantHumanTiming("d5e7", { type: "cp", rawVal: 999 }, { fen: "4k3/4p3/8/3N4/8/8/8/4K3 w - - 0 12", side: "w", ply: 22 }, clks, { key: "atomic" }, { randFn: () => 0.5 });
      assert.equal(atomWin.tag.replace("*", ""), "SNAP-M1");

      // Crazyhouse drop giving check detects DROP-CHK tag (N@d6 attacks e8)
      const zhChk = hg.computeVariantHumanTiming("N@d6", { type: "cp", rawVal: 120 }, { fen: "4k3/8/8/8/8/8/8/4K3[N] w - - 0 12", side: "w", ply: 22 }, clks, { key: "crazyhouse" }, { randFn: () => 0.5 });
      assert.equal(zhChk.tag.replace("*", ""), "DROP-CHK");

      // 3-check final check win triggers CHK-WIN
      const chk3Win = hg.computeVariantHumanTiming("d1e2", { type: "cp", rawVal: 999 }, { fen: "4k3/8/8/8/8/8/8/3RK3 w - - 1+3 0 12", side: "w", ply: 22 }, clks, { key: "3check" }, { randFn: () => 0.5 });
      assert.equal(chk3Win.tag.replace("*", ""), "CHK-WIN");

      // Low-clock anti-flag cap: with 350ms left, scramble must stay strictly below clock minus overhead
      const scrLow = hg.computeVariantHumanTiming("e4e5", { type: "cp", rawVal: 0 }, { fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 10", side: "w", ply: 18, isScramble: true }, { wMs: 350, bMs: 5000, incMs: 0 }, { key: "atomic" }, { randFn: () => 0.9 });
      assert.ok(scrLow.targetTotalMs <= 210, `Low-clock scramble ${scrLow.targetTotalMs}ms must not flag 350ms clock`);

      // Standard humanMode / scramblePremoveMode must NOT leak into variant goDeepCmd
      const { state: stLeak, settings: setLeak } = sbAtom.reg.require("core/state.js");
      setLeak.humanMode = true;
      setLeak.scramblePremoveMode = "fullsend";
      setLeak.varHumanMode = false;
      setLeak.autoSkill = true;
      setLeak.varScrambleMode = false;
      setLeak.varDepth = 11;
      const sentV = [];
      stLeak.localEngine = { postMessage: (c) => sentV.push(c) };
      stLeak._loadedModelId = "fairy_st";
      stLeak._loadedVariantKey = "atomic";
      stLeak.engineStatus = "ready";
      stLeak._availableUciVariants = new Set(["chess", "giveaway", "atomic", "crazyhouse", "horde", "kingofthehill", "racingkings", "3check"]);
      sbAtom.reg.require("analysis/local-analyze.js").analyzeLocal("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", 11);
      assert.ok(sentV.includes("go depth 11"), `Expected isolated go depth 11 (no Auto-Skill leak), got: ${sentV.join(", ")}`);
      assert.equal(stLeak.searchTrace?.phase, "deep", "Variant search must never enter autoskill_eval");

      // PV.update uses isolated varShowPVArrows (ignores standard showPVArrows=false)
      setLeak.showPVArrows = false;
      setLeak.varShowPVArrows = true;
      const pvMod = sbAtom.reg.require("visuals/pv-multibest.js");
      let pvCleared = false;
      const origClear = pvMod.PV.clear;
      const origDraw = pvMod.PV.draw;
      pvMod.PV.clear = () => { pvCleared = true; };
      pvMod.PV.draw = () => {};
      try {
        pvMod.PV.update(["e2e4", "e7e5"]);
        assert.equal(pvCleared, false, "PV.update must honor varShowPVArrows=true even when showPVArrows=false");
      } finally {
        if (pvMod.PV.interval) { clearInterval(pvMod.PV.interval); pvMod.PV.interval = null; }
        pvMod.PV.clear = origClear;
        pvMod.PV.draw = origDraw;
      }

      // playCgDomClickMove safely rejects Crazyhouse drop moves instead of clicking NaN coordinates
      const mvExec = sbAtom.reg.require("automation/move-executor.js");
      assert.equal(mvExec.playCgDomClickMove("N@f3", false), false);

      // grader.js pumpGraderQueue must NOT throw ReferenceError: detectActiveVariant is not defined,
      // and must allow replay grading of standard games while blocking variant replays.
      const graderMod = sbAtom.reg.require("engines/grader.js");
      stLeak._replayGradingActive = false;
      assert.doesNotThrow(() => graderMod.pumpGraderQueue());
      const ghMod = sbAtom.reg.require("features/game-history.js");
      assert.equal(ghMod.GameHistory.safeSan("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR[N] w KQkq - 0 1", "N@f3"), "N@f3");
      assert.equal(ghMod.GameHistory.safeSan("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 3+3 0 1", "e2e4"), "e2e4");
      const metaV = ghMod.GameHistory.extractGameMeta(null);
      assert.equal(metaV.variant, "atomic");
      assert.equal(metaV.isVariant, true);

      // Variant Controls drops duplicate PV Arrows & boilerplate note, adds Simulate Mouse, and restores Advanced Visuals
      assert.ok(!htmlAtom.includes('id="chkVarPV"'), "Duplicate PV Arrows toggle must be removed from Variant Controls");
      assert.ok(!htmlAtom.includes("zero COOP/COEP; pure-JS fallback"), "Wasted boilerplate text must be removed from Variant Controls");
      assert.ok(htmlAtom.includes('id="chkVarSimulateMouse"'), "Variant Controls must include Simulate Mouse");
      assert.ok(htmlAtom.includes('data-cardfold="varControls"') && htmlAtom.includes('data-fold="streamer"'));
      assert.ok(htmlAtom.includes('id="rowPV"'), "Visuals modal #rowPV stays available & wired to varShowPVArrows on variants");
      assert.ok(/class="[^"]*standard-only-ctrl[^"]*"[^>]*id="rowMultiBest"|id="rowMultiBest"[^>]*class="[^"]*standard-only-ctrl/.test(htmlAtom));
      const stylesCss = fs.readFileSync(path.join(REPO_ROOT, "src/ui/styles.css"), "utf8");
      assert.ok(!stylesCss.includes('#enginePanel[data-mode="variant"][data-layout] #sectSharedAudio'), "Move Audio must remain visible in variant mode");
      assert.ok(!stylesCss.includes('#enginePanel[data-mode="variant"][data-layout] #sectSharedVisuals'), "Advanced Visuals must remain visible in variant mode");
      assert.ok(stylesCss.includes('.vis-card[data-collapsed="true"] > .vis-card-title'));

      // ccVarGameProxy returning fallback "chess" must NOT mask /variants Lobby detection
      const sbProxyLobby = createTestSandbox({ hostname: "www.chess.com", pathname: "/variants" });
      const cfgPL = sbProxyLobby.reg.require("core/config.js");
      assert.equal(cfgPL.detectActiveVariant({ _isCcVarProxy: true, getVariant: () => "chess" }).isLobby, true);

      // EvalBar supports Chess.com Variants .TheBoard-layers selector
      const evalBarSrc = fs.readFileSync(path.join(REPO_ROOT, "src/visuals/eval-bar.js"), "utf8");
      assert.ok(evalBarSrc.includes("sf-ccvar-eval-host") && evalBarSrc.includes("getCcVarBoardEl()"));

      // Replay grading serializes prev/curr lookups with _replayGradeLoopBusy and guards legacy variant records
      const ghSrc = fs.readFileSync(path.join(REPO_ROOT, "src/features/game-history.js"), "utf8");
      assert.ok(ghSrc.includes("_replayGradeLoopBusy") && ghSrc.includes("_replayGradGen"));
      const graderSrc = fs.readFileSync(path.join(REPO_ROOT, "src/engines/grader.js"), "utf8");
      assert.ok(graderSrc.includes("detectActiveVariant") && graderSrc.includes("rg.startFen.includes(\"[\")"));

      // Original Advanced Visuals single switch row restored, double-column CSS matches single column,
      // variant preboard/clock brightness detection & .player-identity-username selectors, Fairy MultiPV & SF Auto-Skill calibration.
      const advVisHits = htmlAtom.match(/data-i18n="streamerMode"/g) || [];
      assert.equal(advVisHits.length, 1, `Expected 1 Advanced Visuals label, got ${advVisHits.length}`);
      assert.ok(htmlAtom.includes('id="chkStreamerRow"') && !htmlAtom.includes('data-card="mainVisuals"'));
      assert.ok(stylesCss.includes('#enginePanel[data-mode="variant"][data-layout] #heroGrid'));
      assert.ok(/#enginePanel\[data-layout="double"\]\s*#panelGrid\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s*minmax\(0,\s*1fr\)/.test(stylesCss), "double layout must use 2-column grid");
      assert.ok(/#enginePanel\[data-mode="variant"\]\[data-layout\]\s*#heroGrid,\s*\r?\n#enginePanel\[data-mode="variant"\]\[data-layout\]\s*#panelGrid\s*\{[^}]*flex-direction:\s*column\s*!important/.test(stylesCss), "variant mode must keep single-column stack");
      const simSrc = fs.readFileSync(path.join(REPO_ROOT, "src/visuals/sim-cursor.js"), "utf8");
      assert.ok(simSrc.includes("getBoardGridEl") && simSrc.includes("isFairyVariantContext()"));
      const mvExecSrc = fs.readFileSync(path.join(REPO_ROOT, "src/automation/move-executor.js"), "utf8");
      assert.ok(mvExecSrc.includes("forceInstant") && mvExecSrc.includes("getBoardGridEl(boardEl)"));
      const tickSrc = fs.readFileSync(path.join(REPO_ROOT, "src/main/tick-loop.js"), "utf8");
      assert.ok(tickSrc.includes("!state._playMoveInFlight && (nowMs - cp.at) >= retryWait"));
      assert.ok(tickSrc.includes("varPreboardOrOver"));
      const prMod = sbAtom.reg.require("ui/panel-resize.js");
      assert.equal(prMod.getActivePanelProfile({ dataset: { mode: "variant", design: "old" } }, "double", () => false), "single");

      // cc-variants-adapter detects inactive/preboard clocks (both brightness(70%)) so bot never moves before game starts
      const ccVarMod = sbAtom.reg.require("chess/cc-variants-adapter.js");
      const mkBox = (pid, br) => ({
        querySelector: (s) => {
          if (s.includes("data-player")) return { getAttribute: () => pid };
          if (s.includes("clock-face")) return { style: { filter: `brightness(${br}%)`, backgroundColor: pid === "0" ? "rgb(202, 202, 202)" : "rgb(91, 88, 87)" } };
          return null;
        }
      });
      const inactiveBoard = { querySelectorAll: (s) => s.includes("playerbox-component") ? [mkBox("0", 70), mkBox("2", 70)] : [] };
      assert.equal(ccVarMod.getCcVarClockState(inactiveBoard).state, "inactive");
      assert.equal(ccVarMod.detectCcVarTurn(inactiveBoard), null);
      const activeBoard = { querySelectorAll: (s) => s.includes("playerbox-component") ? [mkBox("0", 100), mkBox("2", 70)] : [] };
      assert.equal(ccVarMod.getCcVarClockState(activeBoard).state, "active");
      assert.equal(ccVarMod.detectCcVarTurn(activeBoard), "w");

      // Real Chess.com Variants username selector present in game-history.js and cosmetics-streamer.js
      assert.ok(ghSrc.includes(".player-identity-username"));
      const cosSrc = fs.readFileSync(path.join(REPO_ROOT, "src/features/cosmetics-streamer.js"), "utf8");
      assert.ok(cosSrc.includes(".player-identity-username"));

      // SF Auto-Skill calibration has no 340-pt cliff below 2600, disables LimitStrength at >=2850,
      // and never stays permalocked at depth 1 when Auto-Skill is ON (e.g. stale Maia depth=1 leak).
      const laMod = sbAtom.reg.require("analysis/local-analyze.js");
      assert.equal(laMod.computeSfCalElo(2600), 2600);
      assert.ok(laMod.computeSfCalElo(2590) >= 2580, "Must not suffer a 340-pt cliff below 2600");
      assert.equal(laMod.computeSfCalElo(2200) > 2100, true);
      const hiCmds = [];
      laMod.applyAutoSkillUciCmds(hiCmds, { hasNNUE: true, hasSkillLevel: true }, 2900, { level: 50, eloDrop: 0 }, 18, false);
      assert.ok(hiCmds.includes("setoption name UCI_LimitStrength value false"));

      const sbDepthLock = createTestSandbox({ hostname: "www.chess.com", pathname: "/play/online" });
      const stDL = sbDepthLock.reg.require("core/state.js").state;
      const setDL = sbDepthLock.reg.require("core/state.js").settings;
      const sentDL = [];
      setDL.autoSkill = true;
      setDL.humanMode = false;
      setDL.autoSkillMin = 2800;
      setDL.autoSkillAvg = 2900;
      setDL.autoSkillMax = 3000;
      setDL.depth = 1;
      setDL.skillReduction = 50;
      stDL.engineStatus = "ready";
      stDL._loadedModelId = "sf19_lite";
      stDL.localEngine = { postMessage: (c) => sentDL.push(c) };
      stDL.gradeSnapshots["rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"] = { evalWhite: "0.00", side: "w", depth: 15 };
      sbDepthLock.reg.require("analysis/local-analyze.js").analyzeLocal("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", 1);
      assert.ok(!sentDL.includes("go depth 1"), `Auto-Skill must never lock Stockfish at depth 1, got: ${sentDL.join(", ")}`);
      assert.ok(sentDL.includes("go depth 18"), `Expected recovered depth 18 for Auto-Skill, got: ${sentDL.join(", ")}`);
      assert.equal(sbDepthLock.reg.require("analysis/human-gradient.js").applySkillReductionToPreset({ maxHumanDepth: 5 }, { level: 100, depthDrop: 5, modScale: 3.2, extraLossCp: 260 }).maxHumanDepth, 4);

      // Fairy-Stockfish MultiPV enabled for varHumanMode & preset depth variation
      setLeak.varHumanMode = true;
      setLeak.varHumanPreset = "beginner";
      setLeak.varDepth = 16;
      const sentVH = [];
      stLeak.localEngine = { postMessage: (c) => sentVH.push(c) };
      stLeak._lastMultiPV = 1;
      stLeak.isLocalSearching = false;
      stLeak._pendingFenceToken = 0;
      laMod.analyzeLocal("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", 16);
      assert.ok(sentVH.some((c) => c === "setoption name MultiPV value 5"), `Expected MultiPV 5 for beginner varHumanMode, got: ${sentVH.join(", ")}`);
      assert.ok(sentVH.some((c) => c === "go depth 5"), `Expected depth cap 5 for beginner varHumanMode, got: ${sentVH.join(", ")}`);

      // SimCursor.clickElement routes queue/rematch/abort/draw/promo clicks with safety guards
      const aqSrc = fs.readFileSync(path.join(REPO_ROOT, "src/automation/auto-queue.js"), "utf8");
      assert.ok(aqSrc.includes('SimCursor.clickElement(') && aqSrc.includes('tag: "auto_queue"') && aqSrc.includes('tag: "rematch_accept"') && aqSrc.includes('tag: "rematch_decline"') && aqSrc.includes('tag: "rematch_request"'));
      const gtSrc = fs.readFileSync(path.join(REPO_ROOT, "src/automation/game-transitions.js"), "utf8");
      assert.ok(gtSrc.includes('tag: "abort"') && gtSrc.includes('tag: "draw"'));
      const hpSrc = fs.readFileSync(path.join(REPO_ROOT, "src/automation/hover-premove.js"), "utf8");
      assert.ok(hpSrc.includes('tag: "promo"') && hpSrc.includes("rawMouseClick: true"));

      const simCurMod = sbAtom.reg.require("visuals/sim-cursor.js").SimCursor;
      const prevAutoMove = setLeak.autoMove;
      const prevSim = setLeak.simulateMouse;
      setLeak.autoMove = true;
      setLeak.simulateMouse = false;
      try {
        let clicked = 0, cancelled = 0, done = 0;
        const fakeBtn = { isConnected: true, disabled: false, getAttribute: () => null, dataset: {}, click: () => { clicked++; } };
        assert.equal(simCurMod.clickElement(fakeBtn, { canClick: () => false, onCancel: () => { cancelled++; } }), false);
        assert.equal(clicked, 0);
        assert.equal(cancelled, 1);
        assert.equal(simCurMod.clickElement(fakeBtn, { canClick: () => true, onDone: () => { done++; } }), true);
        assert.equal(clicked, 1);
        assert.equal(done, 1);
      } finally {
        setLeak.autoMove = prevAutoMove;
        setLeak.simulateMouse = prevSim;
      }

      // Variant mode updateUI() must sync Advanced Visuals and Move Audio fold/visibility states
      const updUiSrc = fs.readFileSync(path.join(REPO_ROOT, "src/ui/update-ui.js"), "utf8");
      const varUiStart = updUiSrc.indexOf("} else if (isFairyVar) {");
      const varUiEnd = updUiSrc.slice(varUiStart).search(/\} else \{\r?\n\s*const mpPz/);
      const varUiBlock = updUiSrc.slice(varUiStart, varUiStart + varUiEnd);
      assert.ok(varUiBlock.includes('syncFoldBtn("streamer"') && varUiBlock.includes("rowStreamerOpts"), "updateUI variant branch must sync Advanced Visuals fold");
      assert.ok(varUiBlock.includes('syncFoldBtn("moveAudio"') && varUiBlock.includes("rowMoveAudioOpts"), "updateUI variant branch must sync Move Audio fold");

      // MoveAudio enabled on variants & speaks drops, variant FENs, and phonetic squares cleanly
      const dispSrc = fs.readFileSync(path.join(REPO_ROOT, "src/analysis/dispatch.js"), "utf8");
      assert.ok(dispSrc.includes("if (isFinal && bestMove && settings.moveAudio"), "dispatch.js must allow MoveAudio on variants");
      assert.ok(gtSrc.includes('if (trackMove && !isPuzzlePage() && mvInfo?.uci && typeof MoveAudio !== "undefined" && settings.moveAudio)'), "game-transitions.js must allow MoveAudio on variants");
      const maMod = sbAtom.reg.require("features/move-audio.js").MoveAudio;
      assert.equal(maMod.formatUciForSpeech("N@f3", "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR[N] w KQkq - 0 1"), "Drop knight on F 3");
      assert.equal(maMod.formatSanForSpeech("exd5"), "E pawn takes D 5");
      assert.equal(maMod.formatSanForSpeech("b4"), "B 4");
      assert.equal(maMod.formatSanForSpeech("a4"), "A 4");
      assert.equal(maMod.formatUciForSpeech("e2e4", "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 3+3 0 1"), "E 4");

      // Playing strength calibration: no -120 SF cliff at 1400, EMA smoothing for SF Auto-Skill,
      // ±0.4 deadband at avgE, sane default autoSkillMin >= SF19 floor, and low critMissRate defaults.
      const { DEFAULT_SETTINGS: defS, HUMAN_PRESETS: hPresets } = sbDepthLock.reg.require("core/state.js");
      assert.ok(defS.autoSkillMin >= 1320, `default autoSkillMin (${defS.autoSkillMin}) must match SF19 1320 floor`);
      assert.ok(hPresets.club.critMissRate <= 0.08 && hPresets.intermediate.critMissRate <= 0.12 && hPresets.master.critMissRate <= 0.02);
      assert.equal(laMod.computeSfCalElo(1500), 1500);
      assert.equal(laMod.computeSfCalElo(1320), 1320);
      const midCmds = [];
      laMod.applyAutoSkillUciCmds(midCmds, { hasNNUE: true, hasSkillLevel: true }, 1400, { level: 50, eloDrop: 0 }, 18, false);
      assert.ok(midCmds.includes("setoption name UCI_LimitStrength value true") && midCmds.includes("setoption name UCI_Elo value 1400"), `1400 Elo must use UCI_LimitStrength instead of Skill Level cliff, got: ${midCmds.join(", ")}`);
      const hgMod = sbDepthLock.reg.require("analysis/human-gradient.js");
      setDL.autoSkillMin = 1320; setDL.autoSkillAvg = 1600; setDL.autoSkillMax = 2200;
      assert.equal(hgMod.computeAutoSkillElo(0.35), 1600, "small eval noise inside ±0.4 deadband must stay at avgE");
      stDL._smoothedSfAutoElo = 1600;
      stDL._smoothedSfGameSeq = stDL._gameSessionSeq || 0;
      stDL._lastSfFatigueState = Boolean(setDL.autoSkillFatigue);
      stDL._activeSearchGen = 42;
      const previewElo = hgMod.smoothAutoSkillElo(2200, "sf", { preview: true });
      assert.equal(previewElo, 1600, "preview must not advance smoothed Elo");
      const smoothedJump = hgMod.smoothAutoSkillElo(2200, "sf");
      assert.ok(smoothedJump <= 1680 && smoothedJump > 1600, `SF Auto-Skill EMA must clamp single-move jump, got ${smoothedJump}`);
      assert.equal(hgMod.smoothAutoSkillElo(2200, "sf"), smoothedJump, "same search gen must not double-step EMA");
      const cloudSrc = fs.readFileSync(path.join(REPO_ROOT, "src/analysis/cloud-apis.js"), "utf8");
      assert.ok(cloudSrc.includes("smoothAutoSkillElo(") && cloudSrc.includes("actualDepth = Math.max(4, actualDepth - srCloud.depthDrop)"));
    }
  }
});

test("Force Opening avoids off-line losing blunders, Player Book exact moves win, Blunder Guard pauses on blunders, Auto-Move Keybind & Puzzle Mouse Sim work cleanly", () => {
  // 1) Force Opening safety: Alien Gambit enabled by default must NOT force hanging Nxf7 on off-book 5...e6 or 1...c6/Kxf7
  {
    const sb = createTestSandbox({ pathname: "/game7171" });
    const { settings } = sb.reg.require("core/state.js");
    const { OpeningRepertoire, OPENING_CATALOG } = sb.reg.require("chess/openings-repertoire.js");
    const { PlayerOpeningBook } = sb.reg.require("chess/player-openings.js");
    const { OpeningBook } = sb.reg.require("chess/openings-book.js");

    const onlyAlien = {};
    for (const op of OPENING_CATALOG) onlyAlien[op.id] = { w: op.id === "alien_gambit", b: op.id === "alien_gambit" };
    settings.openingBook = true;
    settings.forceOpening = true;
    settings.openingToggles = onlyAlien;
    settings.customOpeningChains = [];

    // White played 5. Ng5, Black deviated with 5...e6 (instead of 5...h6). Nxf7 is now a pure hanging knight blunder.
    const deviatedAlienFen = "rnbqkb1r/pp3ppp/2p1pn2/6N1/3P4/8/PPP2PPP/R1BQKB1R w KQkq - 0 6";
    const pick = OpeningRepertoire.pickMove(deviatedAlienFen);
    assert.notEqual(pick?.uci, "g5f7", "Force Opening must never force hanging Nxf7 onto defended f7");

    // Player Opening Book exact-position move takes priority over catalog openings at the same EPD
    const startFen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    const startKey = OpeningBook.epdKey(startFen);
    for (const op of OPENING_CATALOG) onlyAlien[op.id] = { w: true, b: true };
    settings.forceOpening = false;
    settings.playerBookEnabled = true;
    settings.openingPlayerStats = { user: "TestUser", site: "chesscom", totalW: 5, totalB: 5, scannedGames: 10, byId: {} };
    PlayerOpeningBook.movesByOp = {};
    PlayerOpeningBook.moves = { [startKey]: [["b1c3", "Nc3", 10]] };
    const pPick = OpeningRepertoire.pickMove(startFen);
    assert.equal(pPick?.uci, "b1c3", "Player Opening Book exact-position move must override generic catalog openings");
  }

  // 2) Blunder Guard & Auto-Move Keybind
  {
    const sb = createTestSandbox({ pathname: "/game7272" });
    const { state, settings } = sb.reg.require("core/state.js");
    const { checkBlunderGuard, triggerBlunderGuardPause } = sb.reg.require("automation/move-executor.js");
    const { isScriptShortcutKey } = sb.reg.require("main/input-capture.js");

    settings.moveGrading = true;
    settings.blunderGuard = true;
    settings.autoMove = true;
    const fen = "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3";
    state.lastSentFEN = fen;
    state.localMultiPV = {
      1: { move: "f1b5", type: "cp", whiteVal: 40, rawVal: 40 },
      2: { move: "f3e5", type: "cp", whiteVal: -260, rawVal: -260 }
    };

    assert.equal(checkBlunderGuard("f1b5", fen).triggered, false, "#1 best move must pass Blunder Guard");
    const bgRes = checkBlunderGuard("f3e5", fen);
    assert.equal(bgRes.triggered, true, "Blunder Guard must catch >=15% win chance drop");

    // Material-hanging SEE fallback (e.g. Qh5xf7 or Nxe5 when MultiPV is absent)
    state.localMultiPV = {};
    const hangQueenFen = "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2";
    state.lastSentFEN = hangQueenFen;
    assert.equal(checkBlunderGuard("d1f3", hangQueenFen).triggered, false);
    const qHangFen = "rnbqkbnr/pppp1ppp/8/4p3/4P3/5Q2/PPPP1PPP/RNBQKBNR w KQkq - 0 3";
    state.lastSentFEN = qHangFen;
    assert.equal(checkBlunderGuard("f3f7", qHangFen).triggered, true, "Blunder Guard SEE check must catch hanging Queen on f7");

    // triggerBlunderGuardPause blocks the guarded move while keeping Auto-Move active
    triggerBlunderGuardPause("f3f7", "Hangs material");
    assert.equal(settings.autoMove, true);

    // Auto-Move Keybind matches on standard game, ignored on puzzle & variant pages
    settings.autoMoveKeybind = "Shift+A";
    const keyEv = { key: "A", code: "KeyA", shiftKey: true, ctrlKey: false, altKey: false, metaKey: false };
    assert.equal(isScriptShortcutKey(keyEv), "autoMove");
  }

  // 3) Puzzle Mouse Simulation
  {
    const sb = createTestSandbox({ hostname: "lichess.org", pathname: "/training" });
    const { state, settings } = sb.reg.require("core/state.js");
    const cfg = sb.reg.require("core/config.js");
    const { SimCursor } = sb.reg.require("visuals/sim-cursor.js");

    assert.equal(cfg.isPuzzlePage(), true);
    settings.pzAutoMove = true;
    settings.pzSimulateMouse = false;
    assert.equal(cfg.isSimMouseOn(), false);

    settings.pzSimulateMouse = true;
    assert.equal(cfg.isSimMouseOn(), true);
    SimCursor.ensureLayer();
    SimCursor.move(320, 440, false);
    assert.equal(state.ui.simCursor.style.display, "block", "SimCursor must render on puzzle page when pzSimulateMouse is enabled");

    settings.pzAutoMove = false;
    assert.equal(cfg.isSimMouseOn(), false);
  }

  // 4) Flag Opponent Mode, Suggested Premove Arrow, Fake Profile Picture & Saved Config Presets
  {
    const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/game/live/7373" });
    const { state, settings } = sb.reg.require("core/state.js");
    const { isFlagOppActive } = sb.reg.require("analysis/dispatch.js");
    const { analyzeLocal } = sb.reg.require("analysis/local-analyze.js");
    const { computeHumanTiming } = sb.reg.require("analysis/human-gradient.js");
    const { Visuals } = sb.reg.require("visuals/visual-manager.js");
    const { sanitizeFakeAvatarUrl, applyCosmetics } = sb.reg.require("features/cosmetics-streamer.js");
    const { createUI } = sb.reg.require("ui/create-ui.js");

    // Flag Opponent Mode
    settings.flagOppMode = true;
    settings.flagOppThresholdSec = 3;
    settings.flagOppMinDelay = 0.0;
    settings.flagOppMaxDelay = 0.1;
    assert.equal(isFlagOppActive({ wMs: 12000, bMs: 2500 }, "w"), true, "must trigger when opp <= 3s and we lead by >1s");
    assert.equal(isFlagOppActive({ wMs: 2800, bMs: 2500 }, "w"), false, "must not trigger when our clock is almost as low");

    const wEl = sb.makeEl("DIV"); wEl.textContent = "0:15";
    const bEl = sb.makeEl("DIV"); bEl.textContent = "0:02.4";
    const boardEl = sb.makeEl("WC-CHESS-BOARD");
    boardEl.querySelector = () => null;
    boardEl.querySelectorAll = () => [];
    const origQS = sb.document.querySelector.bind(sb.document);
    const origQSA = sb.document.querySelectorAll.bind(sb.document);
    sb.document.querySelector = (sel) => {
      if (String(sel).includes("clock-white")) return wEl;
      if (String(sel).includes("clock-black")) return bEl;
      if (String(sel).includes("chess-board")) return boardEl;
      return origQS(sel);
    };
    try {
      const fen = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2";
      state.localEngine = { postMessage: () => {} };
      state.engineStatus = "ready";
      analyzeLocal(fen, 18);
      assert.equal(state.searchTrace.isFlagOpp, true);
      assert.equal(state.searchTrace.expectedMultiPV, 1);

      settings.humanMode = true;
      state.analysisStartTime = 1000;
      const feat = { isCapture: false, isRecapture: false, givesCheck: false, isFreeCapture: false, capVal: 0, isEndgamePawnPush: false, piece: "p" };
      const ctx = { wasOurThreatSetup: false, oppCreatedThreat: false, moveSaliency: 0.4, expectationScore: 0.5, suddenReversal: false, forcedCheckTension: false };
      const land = { sharpness: 0.2, entropy: 0.5, gap12: 10, extRatio: 1.0, cliffType: "NORMAL" };
      const flMs = computeHumanTiming("d2d4", { type: "cp", rawVal: 30, cpMover: 30 }, feat, {}, land, {}, {}, ctx, { fen, ply: 2, side: "w", legalCount: 25, paceMs: 2500, hasClock: true, matPhase: 0, openingFactor: 0.5, isScramble: false, isFlagOpp: true, oppMs: 2400 }, 15000, 0, 0);
      assert.ok(flMs <= 100, `Flag Opponent delay must stay <= 100ms, got ${flMs}ms`);
      assert.match(state.lastTelemetryTag, /^FLAG-OPP\*?$/);

      // Suggested Premove Arrow
      settings.showPremoveSuggestion = true;
      state.board = boardEl;
      Visuals.showPremoveHint("g1f3");
      assert.ok(boardEl.children.some((c) => c.getAttribute("class") === "board-pm-hint"), "Suggested Premove Arrow must render .board-pm-hint");
    } finally {
      sb.document.querySelector = origQS;
      sb.document.querySelectorAll = origQSA;
    }

    // Fake Profile Picture sanitization & DOM replacement + restore
    assert.equal(sanitizeFakeAvatarUrl("https://example.com/a.gif"), "https://example.com/a.gif");
    assert.equal(sanitizeFakeAvatarUrl("javascript:alert(1)"), "");
    assert.equal(sanitizeFakeAvatarUrl("http://insecure.example/a.png"), "");

    const avImg = sb.makeEl("IMG");
    avImg.setAttribute("src", "https://www.chess.com/bundles/web/images/noavatar_l.gif");
    avImg.setAttribute("srcset", "https://www.chess.com/bundles/web/images/noavatar_l.gif 1x");
    const origQSA2 = sb.document.querySelectorAll.bind(sb.document);
    sb.document.querySelectorAll = (sel) => {
      const s = String(sel);
      if (s.includes("noavatar") || s.includes("cc-avatar-img") || (s.includes("data-sf-orig-src") && avImg.dataset.sfOrigSrc !== undefined)) return [avImg];
      return origQSA2(sel);
    };
    try {
      settings.streamerFakeAvatar = "https://cdn.example.com/custom.png";
      state._lastCosmeticKey = "";
      applyCosmetics();
      assert.equal(avImg.getAttribute("src"), "https://cdn.example.com/custom.png");
      assert.equal(avImg.dataset.sfUnblur, "1");

      settings.streamerFakeAvatar = "";
      state._lastCosmeticKey = "";
      applyCosmetics();
      assert.equal(avImg.getAttribute("src"), "https://www.chess.com/bundles/web/images/noavatar_l.gif");
    } finally {
      sb.document.querySelectorAll = origQSA2;
    }

    // UI & Saved Config Presets round-trip
    createUI();
    assert.ok(state.shadow.getElementById("chkFlagOppMode"));
    assert.ok(state.shadow.getElementById("chkPremoveSuggestion"));
    assert.ok(state.shadow.getElementById("inpStreamerAvatar"));
    const inpPName = state.shadow.getElementById("inpConfigPresetName");
    const btnPSave = state.shadow.getElementById("btnConfigPresetSave");
    const selPreset = state.shadow.getElementById("selConfigPreset");
    const btnPLoad = state.shadow.getElementById("btnConfigPresetLoad");
    const btnPDel = state.shadow.getElementById("btnConfigPresetDel");
    assert.ok(inpPName && btnPSave && selPreset && btnPLoad && btnPDel);

    settings.depth = 12;
    inpPName.value = "Bullet 1000";
    btnPSave.onclick();
    settings.depth = 22;
    selPreset.value = "Bullet 1000";
    btnPLoad.onclick();
    assert.equal(settings.depth, 12, "Loading saved preset must restore saved depth");
    btnPDel.onclick();
    assert.equal(btnPLoad.disabled, true, "Deleting last preset must disable Load button");

    // Cross-system compatibility: Suggested Premove Arrow hides on variant/puzzle pages, and cloud/executor honor isFlagOpp
    const { updateUI } = sb.reg.require("ui/update-ui.js");
    sb.ctx.location.pathname = "/variants/crazyhouse/game/123";
    updateUI();
    assert.equal(state.ui.rowPremoveSuggestion.style.display, "none", "Suggested Premove Arrow row must hide on variant pages in old UI");
    sb.ctx.location.pathname = "/game/live/7373";
    const cloudMod = sb.reg.require("analysis/cloud-apis.js");
    settings.flagOppMode = true;
    sb.document.querySelector = (sel) => {
      if (String(sel).includes("clock-white")) return wEl;
      if (String(sel).includes("clock-black")) return bEl;
      return origQS(sel);
    };
    try {
      const cCtx = cloudMod.prepareCloudHumanContext("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", 18, 18);
      assert.equal(cCtx.wantMultiPV, 1);
      assert.equal(state.searchTrace.isFlagOpp, true);
    } finally {
      sb.document.querySelector = origQS;
    }
  }
});

test("Blunder Guard catches weakened-engine/Maia-3/hover-drop blunders, activates grader, and resists 25ms tick-loop overwrite", () => {
  // 1) Weakened-engine bypass & gradeSnapshots / left-piece SEE detection
  {
    const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/game/live/7474" });
    const { state, settings } = sb.reg.require("core/state.js");
    const { checkBlunderGuard, triggerBlunderGuardPause, playMove } = sb.reg.require("automation/move-executor.js");
    const { initGraderEngine, enqueueGraderFen, simulateUciFen, recordGradeSnapshot } = sb.reg.require("engines/grader.js");
    const { mainLoop } = sb.reg.require("main/tick-loop.js");

    settings.blunderGuard = true;
    settings.moveGrading = false;
    settings.autoSkill = true;
    settings.humanMode = false;
    settings.engineMode = "local";
    settings.localModelId = "sf19_lite";
    settings.autoMove = true;
    settings.autoRun = true;

    const fen = "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3";
    state.lastSeenFEN = fen;
    assert.equal(checkBlunderGuard("f3e5", fen).triggered, false, "Blunder Guard must stay inactive when Move Grading is OFF");

    settings.moveGrading = true;
    enqueueGraderFen(fen, true);
    assert.ok(state.graderQueue.includes(fen), "enqueueGraderFen must enqueue when Move Grading + Blunder Guard are ON");
    initGraderEngine();
    assert.equal(state.graderLoading, true, "initGraderEngine must start when Move Grading + Blunder Guard are ON");

    // Weakened engine returns blundering move f3e5 as pv1.move === move:
    // checkBlunderGuard must NOT short-circuit on pv1.move === move when weakened!
    state.lastSentFEN = fen;
    state.localMultiPV = {
      1: { move: "f3e5", type: "cp", whiteVal: 10, rawVal: 10 }
    };
    recordGradeSnapshot(fen, { bestMove: "f1b5", evalWhite: "0.40", mate: null, gap12Win: 4.0, depth: 15 });
    const afterBad = simulateUciFen(fen, "f3e5").fen;
    recordGradeSnapshot(afterBad, { bestMove: "d8e7", evalWhite: "-2.80", mate: null, depth: 15 });
    const bgWeak = checkBlunderGuard("f3e5", fen);
    assert.equal(bgWeak.triggered, true, "Blunder Guard must catch weakened-engine blunder via gradeSnapshots even when pv1.move === move");

    // Maia-3 blind spot: localMultiPV is empty, and moving a piece leaves another major piece hanging
    settings.localModelId = "maia3_5m";
    state._loadedModelId = "maia3_5m";
    state.localMultiPV = {};
    state.gradeSnapshots = {};
    // White knight on c3 blocks Black rook on a3 from taking White rook on d3? Use a clean discovered hang:
    // White Queen on d4 is defended by Bishop on e3; moving Be3-d2 leaves Qd4 hanging to Rd8.
    const leaveHangFen = "3rk3/8/8/8/3Q4/4B3/8/4K3 w - - 0 1";
    state.lastSentFEN = leaveHangFen;
    const bgLeft = checkBlunderGuard("e3d2", leaveHangFen);
    assert.equal(bgLeft.triggered, true, `Blunder Guard must catch leaving another piece hanging, got ${JSON.stringify(bgLeft)}`);

    // Hover-drop bypass + 25ms tick-loop overwrite guard
    const boardEl = sb.makeEl("WC-CHESS-BOARD");
    boardEl.getBoundingClientRect = () => ({ left: 0, top: 0, right: 800, bottom: 800, width: 800, height: 800 });
    let currentFen = "rnbqkbnr/pppp1ppp/8/4p3/4P3/5Q2/PPPP1PPP/RNBQKBNR w KQkq - 0 3";
    const mockGame = {
      getFEN: () => currentFen,
      getTurn: () => 1,
      getPlayingAs: () => 1,
      isPlaying: () => true,
      isViewingLive: () => true,
      isGameOver: () => false,
      getLegalMoves: () => [{ from: "f3", to: "f7" }, { from: "f1", to: "c4" }]
    };
    boardEl.game = mockGame;
    state.board = boardEl;
    sb.document.querySelector = (sel) => (String(sel).includes("chess-board") ? boardEl : null);

    settings.localModelId = "sf19_lite";
    state._loadedModelId = "sf19_lite";
    state.lastSeenFEN = currentFen;
    state.lastSentFEN = currentFen;
    state.lastSanitizedBoardFEN = currentFen;
    state.currentBestMove = "f3f7";
    state.moveTargetTime = 0;
    state.ccTimeline = [{ fen: currentFen, prevFen: null, mvInfo: null }];
    state.ccActiveIdx = 0;
    let moveCommitted = 0;
    mockGame.move = () => { moveCommitted++; return true; };

    // Active hover on f3f7 must NOT bypass Blunder Guard inside playMove
    state._hoverState = {
      move: "f3f7",
      oppFen: currentFen,
      boardEl,
      fromPt: { x: 550, y: 550 },
      holdPt: { x: 550, y: 150 },
      pressed: true,
      aborted: false
    };
    mainLoop();
    assert.equal(moveCommitted, 0, "Hovering a blundering move must not bypass Blunder Guard");
    assert.equal(settings.autoMove, true, "Blunder Guard must keep Auto-Move active while filtering");
    assert.equal(state._hoverState, null, "Blunder Guard must cancel active hover");
    assert.match(state.lastLiveResult, /Blunder Guard: Move Filtered \(Auto-Move Active\)/);
    assert.equal(state.lastSanitizedBoardFEN, currentFen, "tick-loop must NOT clear lastSanitizedBoardFEN after Blunder Guard pauses");

    // Subsequent 25ms tick-loop runs must NOT re-trigger analyze() and overwrite the Blunder Guard alert
    state.isThinking = false;
    mainLoop();
    assert.match(state.lastLiveResult, /Blunder Guard: Move Filtered \(Auto-Move Active\)/);

    // Direct triggerBlunderGuardPause keeps _blunderGuardPausedFen pinned until board changes
    triggerBlunderGuardPause("f3f7", "Hangs material");
    assert.equal(state._blunderGuardPausedFen, currentFen);
  }
});

test("Auto-Skill levels smoothly across ±7 pawns, eliminates sub-1320 SF Skill Level cliff, and updates before weakened searches", () => {
  const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/game/live/7575" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { computeAutoSkillElo, pickAutoSkillMove, computeHumanGradientDecision } = sb.reg.require("analysis/human-gradient.js");
  const { applyAutoSkillUciCmds, analyzeLocal } = sb.reg.require("analysis/local-analyze.js");

  settings.autoSkill = true;
  settings.autoSkillMin = 800;
  settings.autoSkillAvg = 1500;
  settings.autoSkillMax = 2200;
  settings.skillReduction = 50;

  // 1) ±7 pawn curve: +7 reaches minE, -7 reaches maxE, +3 drops meaningfully below avgE
  assert.equal(computeAutoSkillElo(7.4), 800);
  assert.equal(computeAutoSkillElo(-7.4), 2200);
  assert.ok(computeAutoSkillElo(3.0) < 1200, `Expected +3.0 eval to drop well below 1200, got ${computeAutoSkillElo(3.0)}`);

  // 2) Sub-1320 NNUE calibration avoids jumping UP to Skill Level 12 (~2200 Elo)
  const lowCmds = [];
  const calLow = applyAutoSkillUciCmds(lowCmds, { hasNNUE: true, hasSkillLevel: true }, 900, { level: 50, eloDrop: 0 }, 18, false);
  assert.ok(lowCmds.includes("setoption name UCI_LimitStrength value true"), `Sub-1320 NNUE must keep UCI_LimitStrength true, got ${lowCmds.join(", ")}`);
  assert.ok(lowCmds.includes("setoption name UCI_Elo value 1320"), `Sub-1320 NNUE must floor UCI_Elo at 1320, got ${lowCmds.join(", ")}`);
  assert.ok(!lowCmds.some((c) => /^setoption name Skill Level value 1[0-9]$/.test(c)), "Must not jump to Skill Level 10-12 below 1320");
  assert.ok(calLow.cappedDepth <= 10);

  // 3) Non-human Local SF advances smoothAutoSkillElo BEFORE sending UCI_Elo when gradeSnapshots already covers FEN
  settings.engineMode = "local";
  settings.localModelId = "sf19_lite";
  settings.humanMode = false;
  settings.autoSkillMin = 1320;
  settings.autoSkillAvg = 1600;
  settings.autoSkillMax = 2200;
  const fen = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
  state.playingAs = 2; // Black to move, winning by +3.5 pawns -> evalWhite = -3.5
  state.gradeSnapshots[fen] = { fen, side: "b", bestMove: "e7e5", evalWhite: "-3.50", mate: null, winMover: 80, depth: 15 };
  state._smoothedSfAutoElo = 1600;
  state._smoothedSfGameSeq = state._gameSessionSeq || 0;
  state._lastSfFatigueState = Boolean(settings.autoSkillFatigue);
  state._activeSearchGen = 101;
  const sentCmds = [];
  state.localEngine = { postMessage: (c) => sentCmds.push(c) };
  state.engineStatus = "ready";
  state._loadedModelId = "sf19_lite";
  analyzeLocal(fen, 18);
  assert.ok(state._activeAutoSkillElo < 1600, `Expected pre-search smoothed Elo to step down from 1600, got ${state._activeAutoSkillElo}`);
  assert.ok(sentCmds.includes(`setoption name UCI_Elo value ${state._activeAutoSkillElo}`), `UCI_Elo must use stepped Elo ${state._activeAutoSkillElo}, got ${sentCmds.join(", ")}`);

  // 4) pickAutoSkillMove & computeHumanGradientDecision expand leveling budget when winning ahead by +4.0
  const mpvWin = {
    1: { move: "e7e5", type: "cp", whiteVal: -420, cpMover: 420, depth: 14 },
    2: { move: "d7d6", type: "cp", whiteVal: -310, cpMover: 310, depth: 14 },
    3: { move: "a7a6", type: "cp", whiteVal: -210, cpMover: 210, depth: 14 }
  };
  const origRand = sb.ctx.Math.random;
  sb.ctx.Math.random = () => 0.96;
  try {
    const softPick = pickAutoSkillMove("e7e5", mpvWin, fen, 900, 4.2);
    assert.notEqual(softPick.move, "e7e5", "When winning by +4.2 at 900 target Elo, Auto-Skill should allow softer MultiPV moves beyond tight 1.1p cap");

    settings.humanMode = true;
    state.analysisStartTime = 1000;
    const hDec = computeHumanGradientDecision("e7e5", mpvWin, fen, { wMs: 180000, bMs: 180000, incMs: 0 }, { pickMove: true });
    assert.ok(["e7e5", "d7d6", "a7a6"].includes(hDec.move));
  } finally {
    sb.ctx.Math.random = origRand;
  }
});

test("Blunder Guard lives under Move Grading, configures across active grade types, stops guarded grades, and prunes Multi-Best arrows to keep exact count", () => {
  const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/game/live/7676" });
  const { state, settings, DEFAULT_SETTINGS } = sb.reg.require("core/state.js");
  const { getActiveGradeCodes, isBlunderGuardActive } = sb.reg.require("visuals/grade-promo-visuals.js");
  const { PV, buildCandidatesFromMultiPV, MultiBest } = sb.reg.require("visuals/pv-multibest.js");
  const { Visuals } = sb.reg.require("visuals/visual-manager.js");
  const { recordGradeSnapshot, simulateUciFen } = sb.reg.require("engines/grader.js");
  const { checkBlunderGuard, playMove } = sb.reg.require("automation/move-executor.js");
  const { analyzeLocal } = sb.reg.require("analysis/local-analyze.js");
  const { createUI } = sb.reg.require("ui/create-ui.js");

  assert.equal(DEFAULT_SETTINGS.blunderGuardGrades.blunder, true);
  settings.moveGrading = false;
  settings.blunderGuard = true;
  assert.equal(isBlunderGuardActive(), false);
  createUI();
  assert.equal(state.ui.rowBlunderGuard.style.display, "none", "Blunder Guard row must hide when Move Grading is OFF");
  assert.equal(state.ui.rowBlunderGuardConfig.style.display, "none");

  settings.moveGrading = true;
  settings.customGrades = { botez: true, genius: true };
  sb.reg.require("ui/update-ui.js").updateUI();
  assert.equal(state.ui.rowBlunderGuard.style.display, "flex");
  assert.equal(state.ui.rowBlunderGuardConfig.style.display, "flex");

  const activeCodes = getActiveGradeCodes();
  assert.ok(activeCodes.includes("blunder") && activeCodes.includes("mistake") && activeCodes.includes("botez") && activeCodes.includes("genius"));
  assert.ok(!activeCodes.includes("megaBlunder"), "Unchecked custom grade must not appear in Blunder Guard selector");

  state._renderBlunderGuardModal();
  const bgList = state.shadow.getElementById("blunderGuardList");
  assert.ok(bgList.innerHTML.includes('data-bg="botez"') && bgList.innerHTML.includes('data-bg="genius"'));
  assert.ok(!bgList.innerHTML.includes('data-bg="megaBlunder"'));

  state.shadow.getElementById("btnBgMistakes").onclick();
  assert.equal(settings.blunderGuardGrades.mistake, true);
  assert.equal(settings.blunderGuardGrades.blunder, true);
  assert.equal(settings.blunderGuardGrades.inaccuracy, undefined);

  const fen = "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3";
  const { ChessMini } = sb.reg.require("chess/chess-mini.js");
  const realLegals = new ChessMini(fen).genLegalMoves();
  recordGradeSnapshot(fen, { bestMove: "f1b5", evalWhite: "0.40", mate: null, gap12Win: 3.0, depth: 15 });
  const afterMistake = simulateUciFen(fen, "d2d3").fen;
  recordGradeSnapshot(afterMistake, { bestMove: "g8f6", evalWhite: "-1.10", mate: null, depth: 15 });
  const bgMistake = checkBlunderGuard("d2d3", fen);
  assert.equal(bgMistake.triggered, true);
  assert.equal(bgMistake.grade.code, "mistake");

  const boardEl = sb.makeEl("WC-CHESS-BOARD");
  let movedManual = 0;
  boardEl.game = {
    getFEN: () => fen,
    getTurn: () => 1,
    getPlayingAs: () => 1,
    isPlaying: () => true,
    isViewingLive: () => true,
    isGameOver: () => false,
    getLegalMoves: () => realLegals,
    move: () => { movedManual++; return true; }
  };
  state.board = boardEl;
  state.lastSeenFEN = fen;
  state.lastSentFEN = fen;
  sb.document.querySelector = (sel) => (String(sel).includes("chess-board") ? boardEl : null);
  playMove("d2d3", true);
  assert.equal(movedManual, 0, "Blunder Guard must stop guarded move even on manual move execution");

  settings.showMultiBest = true;
  settings.multiBestCount = 3;
  settings.blunderGuardGrades = { blunder: true, mistake: true, best: true };
  const mpvPool = {
    1: { move: "f1b5", type: "cp", whiteVal: 40, cpMover: 40, depth: 15 },
    2: { move: "f1c4", type: "cp", whiteVal: 25, cpMover: 25, depth: 15 },
    3: { move: "d2d3", type: "cp", whiteVal: -110, cpMover: -110, depth: 15 },
    4: { move: "b1c3", type: "cp", whiteVal: 18, cpMover: 18, depth: 15 },
    5: { move: "d2d4", type: "cp", whiteVal: 5, cpMover: 5, depth: 15 }
  };
  state.localMultiPV = mpvPool;
  const cands = buildCandidatesFromMultiPV(mpvPool, fen, "f1b5");
  assert.equal(cands.length, 5, "Candidate pool must retain deeper backup moves for pruning");
  MultiBest.update(cands, fen);
  const vis = MultiBest.getVisibleCandidates();
  assert.deepEqual(Array.from(vis.map(v => v.c.move)), ["f1c4", "b1c3", "d2d4"], "Multi-Best must prune guarded moves and backfill exact 3 unguarded moves");

  Visuals.add("f1b5", "bestmove");
  assert.equal(state.visuals.length, 0, "Visuals.add must not draw an arrow for a guarded move");

  settings.showPVArrows = true;
  PV.update(["f1b5", "g8f6"]);
  assert.equal(PV._lastSig, "", "PV.draw must suppress PV arrows starting with a guarded move");

  settings.engineMode = "local";
  settings.localModelId = "sf19_lite";
  settings.humanMode = false;
  settings.autoSkill = false;
  state.localEngine = { postMessage: () => {} };
  state.engineStatus = "ready";
  state._loadedModelId = "sf19_lite";
  analyzeLocal(fen, 18);
  assert.ok(state.searchTrace.expectedMultiPV >= 6, `Expected >=6 MultiPV lines for Blunder Guard pruning, got ${state.searchTrace.expectedMultiPV}`);
});

test("Chess.com bughouse (/play/online/doubles-bughouse) activates variant mode, reads wc-hand-pieces pocket, scopes clocks, executes drops, and maps MV-SF10 cleanly", () => {
  const mkHandPiece = (code, countText = null) => {
    const attrs = { "data-hand-piece": code };
    const cntEl = countText !== null ? { textContent: String(countText) } : null;
    return {
      tagName: "DIV",
      style: {},
      classList: { contains: () => false },
      hasAttribute: (k) => Object.prototype.hasOwnProperty.call(attrs, k),
      getAttribute: (k) => attrs[k] ?? null,
      closest: () => null,
      querySelector: (s) => (s === ".hand-piece-count" ? cntEl : null),
      getBoundingClientRect: () => ({ left: 40, top: 200, width: 40, height: 40 }),
      dispatchEvent() { return true; }
    };
  };

  // 1) URL detection + locale prefix + override of board.game.getVariant() returning "chess"/"standard"
  for (const bPath of ["/play/online/doubles-bughouse", "/es/play/online/doubles-bughouse", "/play/online/doubles-bughouse/"]) {
    const sb = createTestSandbox({ hostname: "www.chess.com", pathname: bPath });
    const cfg = sb.reg.require("core/config.js");
    assert.equal(cfg.isSupportedScriptPage(), true, `${bPath} must be supported`);
    assert.equal(cfg.isCcBughousePage(), true, `${bPath} must match isCcBughousePage()`);
    assert.equal(cfg.isCcVariantsPage(), true, `${bPath} must match isCcVariantsPage()`);
    assert.equal(cfg.isFairyVariantContext(), true, `${bPath} must match isFairyVariantContext()`);
    assert.equal(cfg.detectActiveVariant({ getVariant: () => "chess" }).key, "bughouse");
    assert.equal(cfg.getVariantDisplayInfo().text, "Bughouse");
    assert.equal(cfg.getVariantDisplayInfo().state, "ok");

    const html = sb.reg.require("ui/templates/panel-html.js").buildPanelHtml({
      STOCKFISH_ICON: "<svg></svg>",
      initLayout: "double",
      savedW: "560px",
      savedH: "auto",
      initSize: { w: "560px", h: "auto", minW: 500 },
      reportGeom: { x: "auto", y: 64, w: "276px", h: "auto", minW: 240, minH: 180, right: 340 },
      isMini: false
    });
    assert.ok(html.includes('data-mode="variant"'), `${bPath} must render data-mode="variant"`);
    assert.ok(html.includes('id="varActiveBadge"') && html.includes(">Bughouse</span>"));
    const mSel = html.match(/<select id="localModelSel"[^>]*>([\s\S]*?)<\/select>/);
    const modelOpts = mSel ? Array.from(mSel[1].matchAll(/value="([^"]+)"/g)).map((x) => x[1]) : [];
    assert.deepEqual(modelOpts, ["fairy_st", "hivemind_bughouse"]);
  }

  // 2) Full bughouse DOM (main board + partner sibling board): pocket reading, clock isolation, drop execution, variant fallback
  {
    const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/game/live/555123" });
    sb.ctx.MouseEvent = class MockME { constructor(type, init = {}) { this.type = type; Object.assign(this, init); } };
    sb.ctx.PointerEvent = class MockPE { constructor(type, init = {}) { this.type = type; Object.assign(this, init); } };

    const partnerDispatched = [];
    const mainWr = mkHandPiece("wr", 2);
    const mainDispatched = [];
    mainWr.dispatchEvent = (ev) => { mainDispatched.push(ev.type); return true; };
    const mainHandItems = [
      mkHandPiece("wp", 3),
      mkHandPiece("wn"),
      mainWr,
      mkHandPiece("bp", 2),
      mkHandPiece("bn"),
      mkHandPiece("br")
    ];
    const mainHandEl = {
      tagName: "WC-HAND-PIECES",
      getAttribute: (k) => (k === "board-id" ? "board-single" : null),
      closest: () => null,
      querySelector: (s) => (s === '[data-hand-piece="wr"]' ? mainWr : null),
      querySelectorAll: (s) => (s === "[data-hand-piece]" ? mainHandItems : [])
    };
    const partnerHandItem = {
      ...mkHandPiece("wq", 5),
      closest: (s) => (String(s).includes("bughouse-chessboard") ? {} : null),
      dispatchEvent: (ev) => { partnerDispatched.push(ev.type); return true; }
    };
    const partnerHandEl = {
      tagName: "DIV",
      closest: (s) => (String(s).includes("bughouse-chessboard") ? {} : null),
      querySelector: () => partnerHandItem,
      querySelectorAll: () => [partnerHandItem]
    };

    const mainClkW = { textContent: "1:28", closest: () => null };
    const mainClkB = { textContent: "0:16.4", closest: () => null };
    const partnerClkW = { textContent: "1:01", closest: (s) => (String(s).includes("bughouse-chessboard") ? {} : null) };
    const partnerClkB = { textContent: "0:43", closest: (s) => (String(s).includes("bughouse-chessboard") ? {} : null) };

    const mainLayout = {
      id: "board-layout-main",
      classList: { contains: (c) => c === "board-layout-main" },
      querySelector: (s) => {
        if (String(s).includes("clock-white")) return mainClkW;
        if (String(s).includes("clock-black")) return mainClkB;
        if (String(s).includes("wc-hand-pieces")) return mainHandEl;
        return null;
      },
      querySelectorAll: (s) => (String(s).includes("wc-hand-pieces") ? [mainHandEl] : [])
    };
    const boardEl = sb.makeEl("WC-CHESS-BOARD");
    boardEl.id = "board-single";
    boardEl.getBoundingClientRect = () => ({ left: 200, top: 100, right: 760, bottom: 660, width: 560, height: 560 });
    const boardDispatched = [];
    boardEl.dispatchEvent = (ev) => { boardDispatched.push(ev.type); return true; };
    let baseFen = "4kbnr/R1p1pppp/2Bb4/8/3P4/2p1P3/1PQ2PPP/1NB1KBNR w Kk - 0 12";
    boardEl.game = {
      getVariant: () => "standard",
      getFEN: () => baseFen,
      getTurn: () => 1,
      getPlayingAs: () => 1,
      isPlaying: () => true,
      isViewingLive: () => true,
      isGameOver: () => false,
      getLegalMoves: () => []
    };

    const origQS = sb.document.querySelector;
    const origQSA = sb.document.querySelectorAll;
    sb.document.querySelector = (sel) => {
      const s = String(sel);
      if (s === "#board-layout-main") return mainLayout;
      if (s.includes("wc-hand-pieces")) return mainHandEl;
      if (s.includes("chess-board")) return boardEl;
      if (s.includes("clock-white")) return partnerClkW;
      if (s.includes("clock-black")) return partnerClkB;
      return origQS(sel);
    };
    sb.document.querySelectorAll = (sel) => {
      const s = String(sel);
      if (s.includes("wc-hand-pieces")) return [partnerHandEl, mainHandEl];
      return origQSA(sel);
    };
    sb.document.elementFromPoint = () => boardEl;

    const { state } = sb.reg.require("core/state.js");
    const cfg = sb.reg.require("core/config.js");
    const ccVar = sb.reg.require("chess/cc-variants-adapter.js");
    const { getRawBoardFEN } = sb.reg.require("chess/board-fen.js");
    const { readRawClocks } = sb.reg.require("analysis/clocks.js");
    const { playMove } = sb.reg.require("automation/move-executor.js");
    const hg = sb.reg.require("analysis/human-gradient.js");

    state.board = boardEl;
    state.playingAs = 1;

    // DOM detection triggers variant mode even on /game/live/*
    assert.equal(cfg.isCcBughousePage(), true);
    assert.equal(cfg.isCcVariantsPage(), true);
    assert.equal(cfg.detectActiveVariant(boardEl.game).key, "bughouse");

    // Pocket excludes partner board and preserves FEN piece order Q,R,B,N,P,q,r,b,n,p
    assert.equal(ccVar.readCcBughousePocket(boardEl), "RRNPPPrnpp");
    assert.equal(getRawBoardFEN(), "4kbnr/R1p1pppp/2Bb4/8/3P4/2p1P3/1PQ2PPP/1NB1KBNR[RRNPPPrnpp] w Kk - 0 12");

    // Does not double-append pocket if FEN already includes brackets
    baseFen = "4kbnr/R1p1pppp/2Bb4/8/3P4/2p1P3/1PQ2PPP/1NB1KBNR[Q] w Kk - 0 12";
    assert.equal(getRawBoardFEN(), baseFen);
    baseFen = "4kbnr/R1p1pppp/2Bb4/8/3P4/2p1P3/1PQ2PPP/1NB1KBNR w Kk - 0 12";

    // Clocks read main board (1:28 / 0:16.4), NEVER partner board (1:01 / 0:43)
    const clks = readRawClocks(boardEl.game, getRawBoardFEN());
    assert.equal(clks.wMs, 88000);
    assert.equal(clks.bMs, 16400);

    // resolveUciVariantName uses crazyhouse on MV-SF10 and native bughouse on Fairy-Stockfish
    const mvSf10Vars = new Set(["chess", "giveaway", "atomic", "crazyhouse", "horde", "kingofthehill", "racingkings", "3check"]);
    assert.deepEqual({ ...cfg.resolveUciVariantName(cfg.normalizeVariantKey("bughouse"), mvSf10Vars) }, { uciVariant: "crazyhouse", supported: true });
    const fairyVars = new Set(["chess", "crazyhouse", "bughouse"]);
    assert.deepEqual({ ...cfg.resolveUciVariantName(cfg.normalizeVariantKey("bughouse"), fairyVars) }, { uciVariant: "bughouse", supported: true });

    // Drop execution clicks main board <wc-hand-pieces> [data-hand-piece="wr"], never partner board
    playMove("R@e5");
    assert.ok(mainDispatched.includes("pointerdown") && mainDispatched.includes("click"));
    assert.equal(partnerDispatched.length, 0);

    // Material phase & human timing recognize bughouse pockets
    const bPhase = hg.computeVariantMaterialPhase("4kbnr/R1p1pppp/2Bb4/8/3P4/2p1P3/1PQ2PPP/1NB1KBNR[RRNPPPrnpp] w Kk - 0 12", "bughouse");
    assert.ok(bPhase < 0.2);
    const bTiming = hg.computeVariantHumanTiming("R@e5", { type: "cp", rawVal: 120 }, { fen: "4kbnr/R1p1pppp/2Bb4/8/3P4/2p1P3/1PQ2PPP/1NB1KBNR[RRNPPPrnpp] w Kk - 0 12", side: "w", ply: 22 }, clks, { key: "bughouse" }, { randFn: () => 0.5 });
    assert.ok(bTiming.targetTotalMs > 100 && bTiming.tag.startsWith("DROP"));
  }
});

test("Blunder Guard filters guarded moves to safe alternatives without turning off Auto-Move even when Multi-Best is off", () => {
  const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/game/live/889900" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { analyzeLocal, handleLocalMessage } = sb.reg.require("analysis/local-analyze.js");
  const { prepareCloudHumanContext } = sb.reg.require("analysis/cloud-apis.js");
  const { playMove, findSafeUnguardedMove } = sb.reg.require("automation/move-executor.js");

  const fen = "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3";
  settings.moveGrading = true;
  settings.blunderGuard = true;
  settings.blunderGuardGrades = { blunder: true, mistake: true };
  settings.showMultiBest = false;
  settings.autoMove = true;
  settings.simulateMouse = false;
  settings.humanMode = false;
  settings.autoSkill = false;
  settings.engineMode = "local";
  settings.localModelId = "sf19_lite";
  state._loadedModelId = "sf19_lite";
  state.engineStatus = "ready";
  state.localEngine = { postMessage: () => {} };

  // 1) Requests backup MultiPV lines even when showMultiBest is OFF
  analyzeLocal(fen, 16);
  assert.ok(state.searchTrace.expectedMultiPV >= 6, `Local Blunder Guard must fetch backup MultiPV without showMultiBest, got ${state.searchTrace.expectedMultiPV}`);
  const cloudCtx = prepareCloudHumanContext(fen, 16, 16);
  assert.ok(cloudCtx.wantMultiPV >= 6, `Cloud Blunder Guard must fetch backup MultiPV without showMultiBest, got ${cloudCtx.wantMultiPV}`);

  // 2) Filters guarded bestmove in handleLocalMessage before processBestMove & keeps Auto-Move ON
  const boardEl = sb.makeEl("WC-CHESS-BOARD");
  boardEl.getElementsByClassName = () => [];
  const played = [];
  boardEl.game = {
    getFEN: () => fen,
    getTurn: () => 1,
    getPlayingAs: () => 1,
    isPlaying: () => true,
    isViewingLive: () => true,
    isGameOver: () => false,
    getLegalMoves: () => [{ from: "f3", to: "e5" }, { from: "f1", to: "b5" }],
    move: (m) => { played.push(`${m.from}${m.to}`); return true; }
  };
  state.board = boardEl;
  sb.document.querySelector = (sel) => (String(sel).includes("chess-board") ? boardEl : null);
  state.lastSeenFEN = fen;
  state.lastSentFEN = fen;
  state.lastSanitizedBoardFEN = fen;
  state.isLocalSearching = true;
  state.searchTrace = { fen, gen: state._pzSearchGen, phase: "deep", isStandardVariant: true };
  state.localMultiPV = {
    1: { move: "f1b5", type: "cp", whiteVal: 40, cpMover: 40, pv: "f1b5 a7a6", depth: 16 },
    2: { move: "f3e5", type: "cp", whiteVal: -260, cpMover: -260, pv: "f3e5 d8e7", depth: 16 }
  };

  // Simulate engine returning guarded move f3e5 directly (autoMove immediately plays f1b5 and clears currentBestMove)
  handleLocalMessage({ currentTarget: state.localEngine, data: "bestmove f3e5" });
  assert.equal(state.hudMove, "f1b5", "Blunder Guard must promote safe alternative f1b5");
  assert.equal(state.currentBestMove, null, "Auto-Move clears currentBestMove once safe alternative plays");
  assert.equal(settings.autoMove, true, "Blunder Guard must keep Auto-Move enabled");
  assert.deepEqual(Array.from(played), ["f1b5"]);

  // 3) Direct playMove(guardedMove, false) filters cleanly to safe alternative and keeps Auto-Move ON
  played.length = 0;
  state.currentBestMove = "f3e5";
  state.lastSentFEN = fen;
  assert.equal(findSafeUnguardedMove(fen, "f3e5")?.move, "f1b5");
  playMove("f3e5", false);
  assert.equal(settings.autoMove, true);
  assert.deepEqual(Array.from(played), ["f1b5"]);

  // 4) recordGradeSnapshot swaps guarded currentBestMove to safe alternative instead of leaving arrows blank
  const { recordGradeSnapshot } = sb.reg.require("engines/grader.js");
  state.currentBestMove = "f3e5";
  state.hudMove = "f3e5";
  state.lastSentFEN = fen;
  state.lastSeenFEN = fen;
  state.localMultiPV = {
    1: { move: "f1b5", type: "cp", whiteVal: 40, cpMover: 40, pv: "f1b5 a7a6", depth: 16 },
    2: { move: "f3e5", type: "cp", whiteVal: -260, cpMover: -260, pv: "f3e5 d8e7", depth: 16 }
  };
  recordGradeSnapshot(fen, { bestMove: "f1b5", evalWhite: "0.40", mate: null, gap12Win: 25.0, depth: 15 });
  assert.equal(state.currentBestMove, "f1b5");
  assert.equal(state.hudMove, "f1b5");

  // 5) refreshBlunderGuardVisuals promotes safe alternative when Blunder Guard settings change
  const { createUI } = sb.reg.require("ui/create-ui.js");
  createUI();
  state.currentBestMove = "f3e5";
  state.hudMove = "f3e5";
  state._refreshBlunderGuardVisuals();
  assert.equal(state.currentBestMove, "f1b5");
  assert.equal(state.hudMove, "f1b5");
});

test("Bughouse partner-aware stall/fast timing parses Chess.com partner DOM, flags/sits/avoids feeding safely, and speeds up when rescuing partner", () => {
  const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/play/online/doubles-bughouse" });
  const { settings, state } = sb.reg.require("core/state.js");
  const { readBughousePartnerState } = sb.reg.require("analysis/clocks.js");
  const hg = sb.reg.require("analysis/human-gradient.js");

  const mkClk = (cls, txt) => ({
    className: cls,
    classList: { contains: (c) => cls.split(/\s+/).includes(c) },
    textContent: txt,
    closest: (s) => (cls.includes("clock-bottom") && s.includes("bottom") ? {} : (cls.includes("clock-top") && s.includes("top") ? {} : null)),
    querySelector: (s) => (s.includes("clock-time-monospace") ? { textContent: txt } : null)
  });
  const mkPiece = (cls) => ({ className: cls });
  const mkHand = (code, cnt = null) => ({
    getAttribute: (k) => (k === "data-hand-piece" ? code : null),
    querySelector: (s) => (s === ".hand-piece-count" && cnt !== null ? { textContent: String(cnt) } : null)
  });

  const pBoard = {
    querySelectorAll: (s) => {
      if (s === ".piece") {
        return [
          mkPiece("piece br square-68"), mkPiece("piece bq square-48"), mkPiece("piece br square-18"),
          mkPiece("piece bk square-77"), mkPiece("piece bb square-57"), mkPiece("piece bb square-47"),
          mkPiece("piece bp square-87"), mkPiece("piece bp square-67"), mkPiece("piece bp square-37"),
          mkPiece("piece bp square-27"), mkPiece("piece bp square-17"), mkPiece("piece bp square-45"),
          mkPiece("piece bn square-36"), mkPiece("piece bn square-85"), mkPiece("piece bn square-72"),
          mkPiece("piece wp square-75"), mkPiece("piece wb square-25"), mkPiece("piece wk square-84"),
          mkPiece("piece wp square-44"), mkPiece("piece wp square-83"), mkPiece("piece wn square-63"),
          mkPiece("piece wn square-33"), mkPiece("piece wp square-82"), mkPiece("piece wp square-62"),
          mkPiece("piece wp square-32"), mkPiece("piece wp square-22"), mkPiece("piece wp square-12"),
          mkPiece("piece wr square-51"), mkPiece("piece wq square-41"), mkPiece("piece wr square-11")
        ];
      }
      if (s === ".hand-piece[data-hand-piece]") {
        return [mkHand("wn"), mkHand("wb", 3), mkHand("wr"), mkHand("bp"), mkHand("br"), mkHand("bq")];
      }
      return [];
    }
  };
  const partnerRoot = {
    querySelector: (s) => (s === "#board-single-sibling" ? pBoard : null),
    querySelectorAll: (s) => (s.includes("bughouse-player-clock")
      ? [
          mkClk("clock-component clock-top clock-white clock-player-turn bughouse-player-clock", "2:13"),
          mkClk("clock-component clock-bottom clock-black bughouse-player-clock", "2:40")
        ]
      : [])
  };
  const origQS = sb.document.querySelector.bind(sb.document);
  sb.document.querySelector = (s) => (String(s).includes("bughouse-chessboard-component") ? partnerRoot : origQS(s));
  try {
    const pState = readBughousePartnerState("w");
    assert.ok(pState);
    assert.equal(pState.partnerColor, "b");
    assert.equal(pState.partnerMs, 160000);
    assert.equal(pState.partnerOppMs, 133000);
    assert.equal(pState.partnerTurn, "opp");
    assert.equal(pState.partnerMatDiff, 4.5);
    assert.equal(pState.partnerHandCnt, 3);
    assert.equal(pState.partnerOppHandQ, 0);
    assert.equal(pState.partnerOppNearKing, 1);
  } finally {
    sb.document.querySelector = origQS;
  }

  settings.varHumanMode = true;
  settings.varScrambleMode = true;
  settings.varScrambleThresholdSec = 10;
  settings.varHumanTimeScale = 1.0;
  state.analysisStartTime = 1000;
  const baseFen = "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 10";
  const baseClks = { wMs: 90000, bMs: 90000, incMs: 0 };

  // 1) BUG-FLAG stalls when partner is way ahead on time and their opponent is flagging
  const flagRes = hg.computeVariantHumanTiming(
    "f1c4", { type: "cp", rawVal: -50, cpMover: -50 }, { fen: baseFen, side: "w", ply: 18 }, baseClks, { key: "bughouse" },
    { randFn: () => 0.5, partner: { partnerMs: 42000, partnerOppMs: 6000, partnerDanger: false, partnerNetMat: 0, partnerOppHandQ: 0 } }
  );
  assert.equal(flagRes.tag.replace("*", ""), "BUG-FLAG");
  assert.ok(flagRes.targetTotalMs >= 2200 && flagRes.targetTotalMs <= 6000, `Expected bounded BUG-FLAG stall, got ${flagRes.targetTotalMs}ms`);

  // 2) BUG-FLAG never stalls a mate-in-1 or a low/scramble clock
  const m1Res = hg.computeVariantHumanTiming(
    "f1c4", { type: "mate", rawVal: 1 }, { fen: baseFen, side: "w", ply: 18 }, baseClks, { key: "bughouse" },
    { randFn: () => 0.5, partner: { partnerMs: 42000, partnerOppMs: 4000, partnerDanger: false, partnerNetMat: 0, partnerOppHandQ: 0 } }
  );
  assert.equal(m1Res.tag.replace("*", ""), "SNAP-M1");

  const lowRes = hg.computeVariantHumanTiming(
    "f1c4", { type: "cp", rawVal: -600, cpMover: -600 }, { fen: baseFen, side: "w", ply: 18 }, { wMs: 8000, bMs: 90000, incMs: 0 }, { key: "bughouse" },
    { randFn: () => 0.5, partner: { partnerMs: 42000, partnerOppMs: 4000, partnerDanger: false, partnerNetMat: 0, partnerOppHandQ: 0 } }
  );
  assert.ok(lowRes.tag.startsWith("SCRAM-"), `Low clock must not stall, got ${lowRes.tag}`);

  // 3) BUG-SIT holds only when crushed on board 1 AND partner holds a real clock lead (never when partner is behind)
  const sitRes = hg.computeVariantHumanTiming(
    "f1c4", { type: "cp", rawVal: -650, cpMover: -650 }, { fen: baseFen, side: "w", ply: 18 }, baseClks, { key: "bughouse" },
    { randFn: () => 0.5, partner: { partnerMs: 80000, partnerOppMs: 75000, partnerDanger: false, partnerNetMat: 0, partnerOppHandQ: 0, partnerTrust: 1.0 } }
  );
  assert.equal(sitRes.tag.replace("*", ""), "BUG-SIT");
  assert.ok(sitRes.targetTotalMs >= 2000 && sitRes.targetTotalMs <= 6000);
  const noSitBehind = hg.computeVariantHumanTiming(
    "f1c4", { type: "cp", rawVal: -650, cpMover: -650 }, { fen: baseFen, side: "w", ply: 18 }, baseClks, { key: "bughouse" },
    { randFn: () => 0.5, partner: { partnerMs: 60000, partnerOppMs: 65000, partnerDanger: false, partnerNetMat: 0, partnerOppHandQ: 0, partnerTrust: 1.0 } }
  );
  assert.notEqual(noSitBehind.tag.replace("*", ""), "BUG-SIT", "Must not sit when partner is behind on clock");

  // 4) BUG-FEED speeds up capturing a heavy piece when partner is in danger
  const capFen = "4k3/8/8/3q4/8/8/8/3RK3 w - - 0 15";
  const feedRes = hg.computeVariantHumanTiming(
    "d1d5", { type: "cp", rawVal: 300, cpMover: 300 }, { fen: capFen, side: "w", ply: 28 }, baseClks, { key: "bughouse" },
    { randFn: () => 0.5, partner: { partnerMs: 60000, partnerOppMs: 60000, partnerDanger: true, partnerNetMat: -5, partnerOppHandQ: 0 } }
  );
  assert.equal(feedRes.tag.replace("*", ""), "BUG-FEED");

  // 5) BUG-NOFEED slows down offering a heavy piece when partner is in danger
  const hangFen = "4k3/3p4/8/8/8/8/8/3QK3 w - - 0 15";
  const noFeedEqClk = hg.computeVariantHumanTiming(
    "d1e2", { type: "cp", rawVal: 0, cpMover: 0 }, { fen: "4k3/4p3/8/8/8/8/8/3QK3 w - - 0 15", side: "w", ply: 28 }, baseClks, { key: "bughouse" },
    { randFn: () => 0.5, partner: { partnerMs: 60000, partnerOppMs: 60000, partnerDanger: true, partnerNetMat: -5, partnerOppHandQ: 1 } }
  );
  assert.notEqual(noFeedEqClk.tag.replace("*", ""), "BUG-WAIT", "Must not stall with BUG-WAIT when partner has no clock lead");
  const noFeedRes = hg.computeVariantHumanTiming(
    "d1e2", { type: "cp", rawVal: 0, cpMover: 0 }, { fen: "4k3/4p3/8/8/8/8/8/3QK3 w - - 0 15", side: "w", ply: 28 }, baseClks, { key: "bughouse" },
    { randFn: () => 0.5, partner: { partnerMs: 65000, partnerOppMs: 60000, partnerDanger: true, partnerNetMat: -5, partnerOppHandQ: 1 } }
  );
  // e2 is unattacked with partner clock lead -> BUG-WAIT; d1d6 is attacked by e7 pawn -> BUG-NOFEED
  assert.equal(noFeedRes.tag.replace("*", ""), "BUG-WAIT");
  const noFeedHang = hg.computeVariantHumanTiming(
    "d1d6", { type: "cp", rawVal: 0, cpMover: 0 }, { fen: "4k3/4p3/8/8/8/8/8/3QK3 w - - 0 15", side: "w", ply: 28 }, baseClks, { key: "bughouse" },
    { randFn: () => 0.5, partner: { partnerMs: 60000, partnerOppMs: 60000, partnerDanger: true, partnerNetMat: -5, partnerOppHandQ: 1 } }
  );
  assert.equal(noFeedHang.tag.replace("*", ""), "BUG-NOFEED");
  assert.ok(noFeedHang.targetTotalMs > feedRes.targetTotalMs * 2, `BUG-NOFEED (${noFeedHang.targetTotalMs}ms) must be much slower than BUG-FEED (${feedRes.targetTotalMs}ms)`);
  assert.ok(hangFen.length > 0);

  // 6) BUG-SPEED rushes when partner is critically low on time
  const speedRes = hg.computeVariantHumanTiming(
    "f1c4", { type: "cp", rawVal: 0, cpMover: 0 }, { fen: baseFen, side: "w", ply: 18 }, baseClks, { key: "bughouse" },
    { randFn: () => 0.5, partner: { partnerMs: 9000, partnerOppMs: 40000, partnerDanger: false, partnerNetMat: 0, partnerOppHandQ: 0 } }
  );
  assert.equal(speedRes.tag.replace("*", ""), "BUG-SPEED");
  assert.ok(speedRes.targetTotalMs < noFeedRes.targetTotalMs);

  // 7) Board-2 drop-mate scanner + 11-step teammate tooltip advice ("Don't take a pawn" .. "Take a queen")
  const { findBoard2DropMateThreat, computeBughouseFeedAdvice } = sb.reg.require("analysis/clocks.js");
  const { fenToBoard64 } = sb.reg.require("chess/board-fen.js");
  const { BughouseTooltip } = sb.reg.require("visuals/eval-bar.js");

  // White king on h1 trapped behind g2/h2 pawns and Black rook on a1? Put white king h1, black rook g3/h3? Simpler:
  // Black king on h8 trapped behind f7/g7/h7? Even simpler:
  // White king on h1, white pawns on g2, h2 -> actually Black pawn on g2 checks h1, blocked? Use Queen-covered g2?
  // Exact verified pawn drop-mate: White Kh1, Ph2, Bg1 vs Black kh3 -> p@g2# (defended by kh3, Bg1 cannot capture).
  const truePMate = findBoard2DropMateThreat(fenToBoard64("8/8/8/8/8/7k/7P/6BK w - - 0 1"), "b", 0);
  assert.equal(truePMate?.piece, "p");
  assert.equal(truePMate?.sq, "g2");
  // Back-rank mate: with empty hand R@e8# hits first; when defender holds a piece, distant back-rank R/Q checks are blockable.
  const trueRMate = findBoard2DropMateThreat(fenToBoard64("6k1/5ppp/8/8/8/8/8/4K3 w - - 0 1"), "w", 0);
  assert.equal(trueRMate?.piece, "r");
  const blockedBackRank = findBoard2DropMateThreat(fenToBoard64("6k1/5ppp/8/8/8/8/8/4K3 w - - 0 1"), "w", 1);
  assert.equal(blockedBackRank, null);
  // Contact Queen-only drop-mate: Black kg8, f7/h7, White Nf5 -> Q@g7# even when defender holds a hand piece.
  const trueQMate = findBoard2DropMateThreat(fenToBoard64("6k1/5p1p/8/5N2/8/8/8/4K3 w - - 0 1"), "w", 1);
  assert.equal(trueQMate?.piece, "q");
  assert.equal(trueQMate?.sq, "g7");

  const avoidPawnTip = computeBughouseFeedAdvice({ partnerMs: 60000, partnerOppMs: 60000, partnerNetMat: 0, enemyDropMate: truePMate });
  assert.ok(avoidPawnTip.avoidList.some((x) => x.piece === "p" && x.urgent && x.tag === "mate!"));
  assert.ok(avoidPawnTip.headline.includes("Pawn"));

  // Independent TAKE and DON'T GIVE lists appear together when both apply at once.
  const bothTip = computeBughouseFeedAdvice({
    partnerMs: 60000, partnerOppMs: 60000, partnerNetMat: -4, partnerDanger: true,
    partnerDropMate: trueQMate, enemyDropMate: truePMate, partnerTurn: "partner"
  });
  assert.ok(bothTip.takeList.some((x) => x.piece === "q" && x.urgent && x.tag === "mate!"));
  assert.ok(bothTip.takeList.some((x) => x.piece === "r"));
  assert.ok(bothTip.avoidList.some((x) => x.piece === "p" && x.urgent && x.tag === "mate!"));
  assert.ok(bothTip.avoidList.some((x) => x.piece === "q"));

  const flagTip = computeBughouseFeedAdvice({ partnerMs: 42000, partnerOppMs: 6000, partnerNetMat: 0 });
  assert.equal(flagTip.avoidList.length, 5, "Flagging opponent puts all 5 pieces in DON'T GIVE");
  assert.equal(flagTip.takeList.length, 0);

  const downTip = computeBughouseFeedAdvice({ partnerMs: 60000, partnerOppMs: 60000, partnerNetMat: -6 });
  assert.ok(downTip.takeList.some((x) => x.piece === "q" && x.urgent));
  assert.ok(downTip.takeList.some((x) => x.piece === "r"));
  assert.ok(downTip.takeList.some((x) => x.piece === "n"));

  const normalTip = computeBughouseFeedAdvice({ partnerMs: 60000, partnerOppMs: 60000, partnerNetMat: 0 });
  assert.equal(normalTip.takeList.length, 0);
  assert.equal(normalTip.avoidList.length, 0);
  assert.equal(normalTip.headline, "Play normal");

  const { computeBughouseChatAdvice } = sb.reg.require("analysis/clocks.js");
  // Board-1 enemy drop-mate (p@g2#) -> tells teammate no-bp + nt
  const chatAvoid = computeBughouseChatAdvice("w", null, {
    myFen: "8/8/8/8/8/7k/7P/6BK w - - 0 1",
    myClocks: { wMs: 60000, bMs: 60000 },
    myCp: 0
  });
  assert.ok(chatAvoid.avoidList.some((x) => x.emote === "no-bp" && x.urgent));
  assert.ok(chatAvoid.avoidList.some((x) => x.emote === "nt"));
  assert.ok(!chatAvoid.takeList.some((x) => x.emote === "tp"), "Must not recommend tp alongside nt");

  // Board-1 contact Queen drop-mate -> tells teammate bq + no conflict with st when flagging opponent
  const chatAskQ = computeBughouseChatAdvice("w", null, {
    myFen: "6k1/5p1p/8/5N2/8/8/8/4K3 w - - 0 1",
    myClocks: { wMs: 60000, bMs: 60000 },
    myCp: 200
  });
  assert.ok(chatAskQ.takeList.some((x) => x.emote === "bq" && x.urgent));

  // Flagging opponent on Board 1 -> tells teammate st + nt + all no-b* (and never ns/mo/tp)
  const chatFlag = computeBughouseChatAdvice("w", null, {
    myFen: "4k3/8/8/8/8/8/8/4K3 w - - 0 1",
    myClocks: { wMs: 42000, bMs: 6000 },
    myCp: 0
  });
  assert.ok(chatFlag.avoidList.some((x) => x.emote === "st" && x.urgent));
  assert.ok(chatFlag.avoidList.some((x) => x.emote === "nt" && x.urgent));
  assert.ok(!chatFlag.takeList.some((x) => x.emote === "ns" || x.emote === "mo" || x.emote === "tp"));

  // Critically low clock on Board 1 -> tells teammate mo + tp
  const chatLow = computeBughouseChatAdvice("w", null, {
    myFen: "4k3/8/8/8/8/8/8/4K3 w - - 0 1",
    myClocks: { wMs: 8000, bMs: 45000 },
    myCp: 0
  });
  assert.ok(chatLow.takeList.some((x) => x.emote === "mo" && x.urgent));
  assert.ok(chatLow.takeList.some((x) => x.emote === "tp"));

  // DOM insertion directly beneath .bughouse-chessboard-component
  let inserted = null;
  const fakeParent = { appendChild: (n) => { inserted = n; } };
  const fakePartner = {
    parentElement: fakeParent,
    insertAdjacentElement: (pos, node) => { inserted = { pos, node }; },
    querySelector: () => null,
    querySelectorAll: () => []
  };
  const origQS2 = sb.document.querySelector.bind(sb.document);
  sb.document.querySelector = (s) => (String(s).includes("bughouse-chessboard-component") ? fakePartner : origQS2(s));
  try {
    BughouseTooltip.update("w");
    assert.ok(inserted && inserted.pos === "afterend" && inserted.node.id === "sf-bughouse-tip");
    BughouseTooltip.destroy();
    assert.equal(BughouseTooltip.el, null);
  } finally {
    sb.document.querySelector = origQS2;
  }

  // 8) Teammate-aware MultiPV move picking (pickBughouseMove) + board-2 eval tooltip integration + fairy_mt Threads
  const mpvFeed = {
    1: { move: "e1e2", type: "cp", rawVal: 100, whiteVal: 100, cpMover: 100, depth: 10, pv: "e1e2" },
    2: { move: "d1d5", type: "cp", rawVal: 60, whiteVal: 60, cpMover: 60, depth: 10, pv: "d1d5" }
  };
  const pickFeed = hg.pickBughouseMove("e1e2", mpvFeed, "4k3/8/8/3q4/8/8/8/3RK3 w - - 0 15", {
    partnerMs: 60000, partnerOppMs: 60000, partnerDanger: true, partnerNetMat: -5, partnerOppHandQ: 0
  });
  assert.equal(pickFeed.move, "d1d5", "Must pick Q-capture feeding partner when partner is in danger");
  assert.equal(pickFeed.swapped, true);

  const pickNoFeed = hg.pickBughouseMove("d1d6", {
    1: { move: "d1d6", type: "cp", rawVal: 40, whiteVal: 40, cpMover: 40, depth: 10, pv: "d1d6" },
    2: { move: "d1e2", type: "cp", rawVal: 10, whiteVal: 10, cpMover: 10, depth: 10, pv: "d1e2" }
  }, "4k3/4p3/8/8/8/8/8/3QK3 w - - 0 15", {
    partnerMs: 60000, partnerOppMs: 60000, partnerDanger: true, partnerNetMat: -3, partnerOppHandQ: 1,
    enemyDropMate: { piece: "q", sq: "g2" }
  });
  assert.equal(pickNoFeed.move, "d1e2", "Must dodge hanging Queen when enemy has Q drop-mate threat");
  assert.equal(pickNoFeed.swapped, true);

  // Guardrail: refuse huge 450cp sacrifice (+200 -> -250) even for partner drop-mate
  const refuseHugeSac = hg.pickBughouseMove("e1e2", {
    1: { move: "e1e2", type: "cp", rawVal: 200, whiteVal: 200, cpMover: 200, depth: 10, pv: "e1e2" },
    2: { move: "d1d5", type: "cp", rawVal: -250, whiteVal: -250, cpMover: -250, depth: 10, pv: "d1d5" }
  }, "4k3/8/8/3q4/8/8/8/3RK3 w - - 0 15", {
    partnerMs: 60000, partnerOppMs: 60000, partnerDanger: false, partnerNetMat: 0,
    partnerDropMate: { piece: "q", sq: "g7" }, partnerTurn: "partner", partnerTrust: 1.0
  });
  assert.equal(refuseHugeSac.move, "e1e2", "Must refuse throwing away 450cp for a partner drop-mate");

  // Accept bounded mate-feed (+100 -> -20) when trusted and partner is on move, reject when untrusted (0.2)
  const pickMateFeed = hg.pickBughouseMove("e1e2", {
    1: { move: "e1e2", type: "cp", rawVal: 100, whiteVal: 100, cpMover: 100, depth: 10, pv: "e1e2" },
    2: { move: "d1d5", type: "cp", rawVal: -20, whiteVal: -20, cpMover: -20, depth: 10, pv: "d1d5" }
  }, "4k3/8/8/3q4/8/8/8/3RK3 w - - 0 15", {
    partnerMs: 60000, partnerOppMs: 60000, partnerDanger: false, partnerNetMat: 0,
    partnerDropMate: { piece: "q", sq: "g7" }, partnerTurn: "partner", partnerTrust: 1.0
  });
  assert.equal(pickMateFeed.move, "d1d5", "Must accept bounded mate-feed when partner is trusted and to move");

  const refuseBadPartner = hg.pickBughouseMove("e1e2", {
    1: { move: "e1e2", type: "cp", rawVal: 100, whiteVal: 100, cpMover: 100, depth: 10, pv: "e1e2" },
    2: { move: "d1d5", type: "cp", rawVal: -20, whiteVal: -20, cpMover: -20, depth: 10, pv: "d1d5" }
  }, "4k3/8/8/3q4/8/8/8/3RK3 w - - 0 15", {
    partnerMs: 60000, partnerOppMs: 60000, partnerDanger: false, partnerNetMat: 0,
    partnerDropMate: { piece: "q", sq: "g7" }, partnerTurn: "partner", partnerTrust: 0.2
  });
  assert.equal(refuseBadPartner.move, "e1e2", "Must ignore partner mate-feed when partnerTrust is degraded");

  // Self-preservation: never feed while Board 1 is losing (-200cp)
  const refuseWhileLosing = hg.pickBughouseMove("e1e2", {
    1: { move: "e1e2", type: "cp", rawVal: -200, whiteVal: -200, cpMover: -200, depth: 10, pv: "e1e2" },
    2: { move: "d1d5", type: "cp", rawVal: -220, whiteVal: -220, cpMover: -220, depth: 10, pv: "d1d5" }
  }, "4k3/8/8/3q4/8/8/8/3RK3 w - - 0 15", {
    partnerMs: 60000, partnerOppMs: 60000, partnerDanger: true, partnerNetMat: -5, partnerTrust: 1.0
  });
  assert.equal(refuseWhileLosing.move, "e1e2", "Must keep best engine move when Board 1 is losing");

  const evTip = computeBughouseFeedAdvice({
    partnerMs: 60000, partnerOppMs: 60000, partnerNetMat: 0, b2Eval: { matePartner: 3, cpPartner: null }
  });
  assert.equal(evTip.avoidList.length, 5);
  assert.equal(evTip.b2EvalTxt, "M3");
  assert.ok(evTip.headline.includes("M3"));

  // Dynamic Contempt & MultiPV>=5 on bughouse
  const laMod = sb.reg.require("analysis/local-analyze.js");
  const engCore = sb.reg.require("engines/engine-core.js");
  const sentThreads = [];
  state.localEngine = { postMessage: (c) => sentThreads.push(c) };
  state._availableEngineOptions = new Set(["threads", "hash", "contempt", "uci_variant", "uci_chess960"]);
  engCore.sendEngineInitCommands("fairy_mt");
  assert.ok(sentThreads.some((c) => /^setoption name Threads value [1-4]$/.test(c)), `Expected Threads init for fairy_mt, got ${sentThreads.join(", ")}`);

  const sentBug = [];
  state.localEngine = { postMessage: (c) => sentBug.push(c) };
  state.engineStatus = "ready";
  state._loadedModelId = "fairy_st";
  state._loadedVariantKey = "bughouse";
  state.isLocalSearching = false;
  state._pendingFenceToken = 0;
  state._lastMultiPV = 1;
  settings.varHumanMode = false;
  laMod.analyzeLocal("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR[] w KQkq - 0 1", 12);
  assert.ok(sentBug.includes("setoption name MultiPV value 3"), `Bughouse must request lean MultiPV 3 on desktop for deeper search, got ${sentBug.join(", ")}`);

  // 10) Hivemind Twin-S Clock (bughouse-only 2-board ONNX): exact 78-plane encoder, 4672 move2planes policy map, legal drops & masked softmax
  const hm = sb.reg.require("engines/hivemind.js");
  const regMod = sb.reg.require("engines/registry.js");
  const hmModel = regMod.getEngineById("hivemind_bughouse");
  assert.equal(hmModel.id, "hivemind_bughouse");
  assert.equal(hmModel.bughouseOnly, true);
  assert.equal(hmModel.isHivemind, true);
  assert.equal(hmModel.isFairy, true);
  assert.equal(hmModel.format, "onnx");

  // Exact policy indices from move2planes.py (drops order: p, n, r, b, q)
  assert.equal(hm.uciToHivemindIdx("pass", "w"), 0);
  assert.equal(hm.uciToHivemindIdx("P@a1", "w"), -1, "Pawn drop on rank 1 must be illegal");
  assert.equal(hm.uciToHivemindIdx("P@a8", "w"), -1, "Pawn drop on rank 8 must be illegal");
  assert.equal(hm.uciToHivemindIdx("P@a2", "w"), 64 + 8);
  assert.equal(hm.uciToHivemindIdx("N@a1", "w"), 128);
  assert.equal(hm.uciToHivemindIdx("R@a1", "w"), 192, "Rook drop must be plane 3 (pnrbq order)");
  assert.equal(hm.uciToHivemindIdx("B@a1", "w"), 256, "Bishop drop must be plane 4 (pnrbq order)");
  assert.equal(hm.uciToHivemindIdx("Q@a1", "w"), 320);
  // e2e4 for White: N=0, steps=2 -> plane 6+1=7, from=e2 (12)
  assert.equal(hm.uciToHivemindIdx("e2e4", "w"), 7 * 64 + 12);
  // e7e5 for Black flips vertically -> oriented e2e4
  assert.equal(hm.uciToHivemindIdx("e7e5", "b"), 7 * 64 + 12);
  // Knight underpromo vs queen promo
  assert.equal(hm.uciToHivemindIdx("e7e8n", "w"), 71 * 64 + (6 * 8 + 4));
  assert.equal(hm.uciToHivemindIdx("e7e8q", "w"), 6 * 64 + (6 * 8 + 4));

  // Exact 78-plane encoding (pocket /16.0, clock lead/speed planes 37/38 identical on both boards)
  const planesW = hm.encodeHivemindPlanes({
    fenA: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR[Q] w KQkq - 0 1",
    fenB: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR[r] b KQkq - 0 1",
    teamSide: "w",
    myMs: 60000, myOppMs: 45000, partnerMs: 60000, partnerOppMs: 45000,
    teamMoveMs: 1500, oppMoveMs: 1500
  });
  assert.equal(planesW.length, 78 * 64);
  assert.ok(Math.abs(planesW[16 * 64] - (1 / 16)) < 1e-6, "Board A White Q pocket must be 1/16 on channel 16");
  assert.equal(planesW[26 * 64], 1.0, "Board A constant plane 26 must be 1.0");
  assert.equal(planesW[31 * 64], 1.0, "Board A time-advantage plane 31 must be 1.0 when ahead");
  assert.equal(planesW[(39 + 31) * 64], 1.0, "Board B time-advantage plane must match Board A");
  assert.ok(planesW[37 * 64] > 0 && Math.abs(planesW[37 * 64] - planesW[(39 + 37) * 64]) < 1e-6, "Clock lead plane 37 must match on both boards");
  assert.equal(planesW[38 * 64], 0, "Equal move speeds must produce speedPlane 0");

  // Legal drop generation + side-to-move/castling/ep preservation + masked softmax decoding
  const hmLegals = hm.generateBughouseLegalMoves("4k3/8/8/8/8/8/8/4K3[P] w - - 0 1");
  assert.ok(hmLegals.includes("P@e4") && !hmLegals.includes("P@e1") && !hmLegals.includes("P@e8"));
  const hmBlackLegals = hm.generateBughouseLegalMoves("rnbqk2r/pppp1ppp/5n2/2b1p3/4P3/5N2/PPPP1PPP/RNBQKB1R[Qp] b KQkq - 2 4");
  assert.ok(hmBlackLegals.includes("e8g8"), "Black castling must be preserved in generateBughouseLegalMoves");
  assert.ok(hmBlackLegals.includes("P@d4") && !hmBlackLegals.includes("Q@d4"), "Black to move must only generate Black pocket drops");
  assert.ok(!hmBlackLegals.includes("f3e5") && !hmBlackLegals.includes("e1g1"), "Black to move must never generate White moves");
  const hmEpLegals = hm.generateBughouseLegalMoves("4k3/8/8/8/3pP3/8/8/4K3[] b - e3 0 1");
  assert.ok(hmEpLegals.includes("d4e3"), "Black en passant must be preserved in generateBughouseLegalMoves");
  const planesB = hm.encodeHivemindPlanes({
    fenA: "4k3/8/8/8/3pP3/8/8/4K3[] b - e3 0 1",
    fenB: "4k3/8/8/8/8/8/8/4K3[] b - - 0 1",
    teamSide: "b"
  });
  assert.equal(planesB[25 * 64], 1.0, "Board A channel 25 must be 1.0 when Black (teamSide) is to move");
  assert.equal(planesB[(39 + 25) * 64], 0.0, "Board B channel 25 must be 0.0 when Black (oppSide) is to move and partner is White");
  assert.equal(planesB[24 * 64 + ((5 * 8) + 4)], 1.0, "Board A ep square e3 must flip to e6 on channel 24 for Black");
  const fakePi = new Float32Array(4672).fill(-10);
  fakePi[hm.uciToHivemindIdx("P@e4", "w")] = 5.0;
  fakePi[hm.uciToHivemindIdx("pass", "w")] = 1.0;
  fakePi[1] = 50.0; // Poison unused slot in plane 0 to ensure only slot 0 counts as "pass"
  const hmDec = hm.decodeHivemindResult({ piA: fakePi, value: 0.4, wdl: [2, 0, -1], movesLeft: 25 }, hmLegals, "w");
  assert.equal(hmDec.bestMove, "P@e4");
  assert.ok(hmDec.passProb > 0 && hmDec.passProb < 0.05, `Unused plane-0 slot must not inflate passProb, got ${hmDec.passProb}`);
  assert.equal(hmDec.movesLeft, 25);

  // getActiveModelTitle respects settings.varModelId ("hivemind_bughouse") on bughouse even before _loadedModelId is set
  const dispMod = sb.reg.require("analysis/dispatch.js");
  const prevLoadedId = state._loadedModelId;
  const prevVarModelId = settings.varModelId;
  const prevMode = settings.engineMode;
  try {
    state._loadedModelId = "";
    settings.engineMode = "local";
    settings.varModelId = "hivemind_bughouse";
    assert.ok(dispMod.getActiveModelTitle().includes("Hivemind"), `Expected Hivemind title, got ${dispMod.getActiveModelTitle()}`);
  } finally {
    state._loadedModelId = prevLoadedId;
    settings.varModelId = prevVarModelId;
    settings.engineMode = prevMode;
  }

  // Hivemind 1-ply tactical guard: mate-in-1 override, promotion slider blockability, enemy drop-mate dodge, partner mate-feed boost
  const m1Guarded = hm.applyHivemindTacticalGuard(
    { bestMove: "a1a2", passProb: 0.01, candidates: [{ uci: "a1a2", probability: 0.8 }, { uci: "g2g7", probability: 0.1 }] },
    "6k1/5p1p/8/5N2/8/8/6Q1/Q3K3 w - - 0 1",
    null,
    { enabled: true }
  );
  assert.equal(m1Guarded.bestMove, "g2g7", "Tactical guard must immediately pick contact mate-in-1");
  assert.equal(m1Guarded.guardNote, "Mate in 1!");

  const promoBlockable = hm.applyHivemindTacticalGuard(
    { bestMove: "e1d1", passProb: 0.01, candidates: [{ uci: "e1d1", probability: 0.7 }, { uci: "a7a8q", probability: 0.2 }] },
    "6k1/P4ppp/8/8/8/8/8/4K3[p] w - - 0 1",
    null,
    { enabled: true }
  );
  assert.notEqual(promoBlockable.guardNote, "Mate in 1!", "Distant promoted queen check must not claim mate-in-1 when opponent holds a pocket piece");

  const epSafeGuard = hm.applyHivemindTacticalGuard(
    { bestMove: "e5d6", passProb: 0.01, candidates: [{ uci: "e5d6", probability: 0.6 }, { uci: "e1e2", probability: 0.3 }] },
    "4k3/8/8/3pP3/8/8/8/4K3[] w - d6 0 1",
    null,
    { enabled: true }
  );
  assert.ok(epSafeGuard && epSafeGuard.bestMove, "En passant candidate must evaluate cleanly in tactical guard");

  const mateFeedGuard = hm.applyHivemindTacticalGuard(
    { bestMove: "e1e2", passProb: 0.01, candidates: [{ uci: "e1e2", probability: 0.55 }, { uci: "d1d5", probability: 0.30 }] },
    "4k3/8/8/3q4/8/8/8/3RK3 w - - 0 15",
    { partnerMs: 60000, partnerOppMs: 60000, partnerTurn: "partner", partnerTrust: 1.0, partnerDropMate: { piece: "q", sq: "g7" } },
    { enabled: true }
  );
  assert.equal(mateFeedGuard.bestMove, "d1d5", "Tactical guard must boost trusted partner mate-feed capture");

  const avoidEMateGuard = hm.applyHivemindTacticalGuard(
    { bestMove: "d1d6", passProb: 0.01, candidates: [{ uci: "d1d6", probability: 0.65 }, { uci: "d1e2", probability: 0.25 }] },
    "4k3/4p3/8/8/8/8/8/3QK3 w - - 0 15",
    { partnerMs: 60000, partnerOppMs: 60000, partnerDanger: true, partnerTrust: 1.0, enemyDropMate: { piece: "q", sq: "g2" } },
    { enabled: true }
  );
  assert.equal(avoidEMateGuard.bestMove, "d1e2", "Tactical guard must dodge hanging enemy drop-mate piece");

  // Bughouse timeAction advice checks
  const taFlag = computeBughouseChatAdvice("w", { partnerMs: 50000, partnerOppMs: 7000, partnerNetMat: 0 }, {
    myFen: "4k3/8/8/8/8/8/8/4K3 w - - 0 1", myClocks: { wMs: 60000, bMs: 60000 }, myCp: 0
  });
  assert.equal(taFlag.timeAction?.label, "SIT / HOLD");
  const taLow = computeBughouseChatAdvice("w", { partnerMs: 8000, partnerOppMs: 40000, partnerNetMat: 0 }, {
    myFen: "4k3/8/8/8/8/8/8/4K3 w - - 0 1", myClocks: { wMs: 60000, bMs: 60000 }, myCp: 0
  });
  assert.equal(taLow.timeAction?.label, "SPEED UP");

  // panel-html respects settings.varModelId ("hivemind_bughouse") on bughouse pages
  const origLocPath = sb.ctx.location.pathname;
  const origVarId = settings.varModelId;
  try {
    sb.ctx.location.pathname = "/play/online/doubles-bughouse";
    settings.varModelId = "hivemind_bughouse";
    const bugHtml = sb.reg.require("ui/templates/panel-html.js").buildPanelHtml({
      STOCKFISH_ICON: "<svg></svg>", initLayout: "double", savedW: "560px", savedH: "auto",
      initSize: { w: "560px", h: "auto", minW: 500 },
      reportGeom: { x: "auto", y: 64, w: "276px", h: "auto", minW: 240, minH: 180, right: 340 }, isMini: false
    });
    assert.ok(/<option value="hivemind_bughouse" selected>/.test(bugHtml), "panel-html must preselect settings.varModelId on bughouse");
  } finally {
    sb.ctx.location.pathname = origLocPath;
    settings.varModelId = origVarId;
  }

  // sendEngineInitCommands must mark _bugEngineIsCrazyhouseFallback when fairy_st boots as crazyhouse on bughouse
  {
    const origPathInit = sb.ctx.location.pathname;
    const prevAvailVars = state._availableUciVariants;
    const prevFallbackFlag = state._bugEngineIsCrazyhouseFallback;
    try {
      sb.ctx.location.pathname = "/play/online/doubles-bughouse";
      state._availableUciVariants = new Set(["chess", "crazyhouse"]);
      state._bugEngineIsCrazyhouseFallback = false;
      engCore.sendEngineInitCommands("fairy_st");
      assert.equal(state._bugEngineIsCrazyhouseFallback, true, "fairy_st falling back to crazyhouse on bughouse must set _bugEngineIsCrazyhouseFallback");
    } finally {
      sb.ctx.location.pathname = origPathInit;
      state._availableUciVariants = prevAvailVars;
      state._bugEngineIsCrazyhouseFallback = prevFallbackFlag;
    }
  }

  // findCcBughouseHandPieceEl must skip zero-count hand piece nodes
  {
    const ccVar = sb.reg.require("chess/cc-variants-adapter.js");
    const zeroNode = {
      tagName: "DIV",
      style: {},
      classList: { contains: () => false },
      hasAttribute: () => false,
      getAttribute: (k) => (k === "data-hand-piece" ? "wq" : null),
      closest: () => null,
      querySelector: (s) => (s === ".hand-piece-count" ? { textContent: "0" } : null)
    };
    const fakeHandRoot = {
      tagName: "WC-HAND-PIECES",
      closest: () => null,
      querySelector: (s) => (s === '[data-hand-piece="wq"]' ? zeroNode : null),
      querySelectorAll: () => [zeroNode]
    };
    const origQS3 = sb.document.querySelector.bind(sb.document);
    const origQSA3 = sb.document.querySelectorAll.bind(sb.document);
    sb.document.querySelector = (s) => (String(s).includes("wc-hand-pieces") ? fakeHandRoot : origQS3(s));
    sb.document.querySelectorAll = (s) => (String(s).includes("wc-hand-pieces") ? [fakeHandRoot] : origQSA3(s));
    try {
      assert.equal(ccVar.findCcBughouseHandPieceEl("Q", false), null, "Must never return a hand piece with count 0");
    } finally {
      sb.document.querySelector = origQS3;
      sb.document.querySelectorAll = origQSA3;
    }
  }

  // Bughouse-only filter check
  assert.equal(regMod.LOCAL_ENGINES.filter(e => e.isFairy && !e.bughouseOnly).some(e => e.id === "hivemind_bughouse"), false);
  assert.equal(regMod.LOCAL_ENGINES.filter(e => e.isFairy).some(e => e.id === "hivemind_bughouse"), true);

  // 9) Unified Smart Auto-Move on Bughouse: auto-scramble, eval-relative timing/budgets, check-drop threats, and unified UI
  const cfgMod = sb.reg.require("core/config.js");
  settings.varAutoMove = true;
  settings.varHumanMode = false;
  settings.varScrambleMode = false;
  assert.equal(cfgMod.isBughouseSmartTimingOn(), true, "varAutoMove alone must enable unified Smart Bughouse timing");
  assert.equal(dispMod.getScrambleConfig().threshMs, 10000, "Unified Bughouse auto-move must auto-enable scramble anti-flagging");
  const autoScr = hg.computeVariantHumanTiming(
    "f1c4", { type: "cp", rawVal: 0, cpMover: 0 }, { fen: baseFen, side: "w", ply: 18 }, { wMs: 6000, bMs: 60000, incMs: 0 }, { key: "bughouse" },
    { randFn: () => 0.5, partner: { partnerMs: 60000, partnerOppMs: 60000, partnerDanger: false, partnerNetMat: 0, partnerOppHandQ: 0 } }
  );
  assert.ok(autoScr.tag.startsWith("SCRAM-"), `Unified Bughouse must auto-scramble at 6s left without varScrambleMode, got ${autoScr.tag}`);

  // Eval-relative tempo: winning presses fast (BUG-PRESS), losing holds slow (BUG-HOLD), mate-feed overrides BUG-SIT!
  const pressRes = hg.computeVariantHumanTiming(
    "f1c4", { type: "cp", rawVal: 420, cpMover: 420 }, { fen: baseFen, side: "w", ply: 18 }, baseClks, { key: "bughouse" },
    { randFn: () => 0.5, partner: { partnerMs: 60000, partnerOppMs: 60000, partnerDanger: false, partnerNetMat: 0, partnerOppHandQ: 0 } }
  );
  const holdRes = hg.computeVariantHumanTiming(
    "f1c4", { type: "cp", rawVal: -320, cpMover: -320 }, { fen: baseFen, side: "w", ply: 18 }, baseClks, { key: "bughouse" },
    { randFn: () => 0.5, partner: { partnerMs: 60000, partnerOppMs: 60000, partnerDanger: false, partnerNetMat: 0, partnerOppHandQ: 0 } }
  );
  assert.equal(pressRes.tag.replace("*", ""), "BUG-PRESS");
  assert.equal(holdRes.tag.replace("*", ""), "BUG-HOLD");
  assert.ok(pressRes.targetTotalMs < holdRes.targetTotalMs, `Winning press (${pressRes.targetTotalMs}ms) must move faster than losing hold (${holdRes.targetTotalMs}ms)`);

  const mateFeedRes = hg.computeVariantHumanTiming(
    "d1d5", { type: "cp", rawVal: -600, cpMover: -600 }, { fen: capFen, side: "w", ply: 28 }, baseClks, { key: "bughouse" },
    { randFn: () => 0.5, partner: { partnerMs: 80000, partnerOppMs: 60000, partnerDanger: false, partnerNetMat: 0, partnerDropMate: { piece: "q", sq: "g7" }, partnerTurn: "partner" } }
  );
  assert.equal(mateFeedRes.tag.replace("*", ""), "BUG-MATE", "Feeding partner's drop-mate must override BUG-SIT and play fast");

  // Enemy check-drop threat biases pickBughouseMove away from hanging that piece even without mate
  const pickChkDodge = hg.pickBughouseMove("d1d6", {
    1: { move: "d1d6", type: "cp", rawVal: 30, whiteVal: 30, cpMover: 30, depth: 10, pv: "d1d6" },
    2: { move: "d1e2", type: "cp", rawVal: -10, whiteVal: -10, cpMover: -10, depth: 10, pv: "d1e2" }
  }, "4k3/4p3/8/8/8/8/8/3QK3 w - - 0 15", {
    partnerMs: 60000, partnerOppMs: 60000, partnerDanger: false, partnerNetMat: 0,
    enemyThreats: { p: null, n: null, b: null, r: null, q: { mateSq: null, checkSq: "e2" } }
  });
  assert.equal(pickChkDodge.move, "d1e2", "Must avoid feeding a piece that gives enemy a board-2 check-drop");

  // Winning +10 board 1 still dodges hanging enemy drop-mate piece
  const pickWinMateDodge = hg.pickBughouseMove("d1d6", {
    1: { move: "d1d6", type: "cp", rawVal: 1100, whiteVal: 1100, cpMover: 1100, depth: 10, pv: "d1d6" },
    2: { move: "d1e2", type: "cp", rawVal: 950, whiteVal: 950, cpMover: 950, depth: 10, pv: "d1e2" }
  }, "4k3/4p3/8/8/8/8/8/3QK3 w - - 0 15", {
    partnerMs: 60000, partnerOppMs: 60000, partnerDanger: true, partnerNetMat: 0,
    enemyDropMate: { piece: "q", sq: "g2" }, partnerTurn: "opp"
  });
  assert.equal(pickWinMateDodge.move, "d1e2", "Even at +11 on board 1, must avoid hanging the enemy's drop-mate piece");

  // Unified Bughouse UI exposes Scramble + Pace Profile / Time Scale / 4-clock readout while hiding redundant Human Timing & Delay Window rows
  const { createUI } = sb.reg.require("ui/create-ui.js");
  createUI();
  sb.reg.require("ui/update-ui.js").updateUI();
  assert.equal(state.ui.lblVarMoveTitle.textContent, "Smart Auto-Move");
  assert.equal(state.ui.rowVarHumanMode.style.display, "none");
  assert.equal(state.ui.rowVarScrambleMode.style.display, "flex");
  assert.equal(state.ui.rowVarDelayWindow.style.display, "none");
  assert.equal(state.ui.rowVarHumanOpts.style.display, "flex");

  // Turning Smart Auto-Move OFF disables unified bughouse timing cleanly while keeping Pace / Time Scale / 4-clock readout visible
  settings.varAutoMove = false;
  settings.varHumanMode = true;
  assert.equal(cfgMod.isBughouseSmartTimingOn(), false, "Leftover varHumanMode must not leave Smart Bughouse timing stuck ON");
  sb.reg.require("ui/update-ui.js").updateUI();
  assert.equal(state.ui.rowVarHumanOpts.style.display, "flex");
});

test("Auto-Move & Timing overhaul: shared drag timing, strict premove red, exec tokens, scoped drag targets, injectable randFn, and consistent timeScale cap", () => {
  const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/game/live/995511" });
  const { state, settings } = sb.reg.require("core/state.js");
  const hp = sb.reg.require("automation/hover-premove.js");
  const disp = sb.reg.require("analysis/dispatch.js");
  const hg = sb.reg.require("analysis/human-gradient.js");

  // 1) Shared computeDragTiming matches dispatch.estimateCursorTrajectoryMs and handles drop moves cleanly
  const boardEl = sb.makeEl("WC-CHESS-BOARD");
  boardEl.getBoundingClientRect = () => ({ left: 0, top: 0, right: 512, bottom: 512, width: 512, height: 512 });
  state.board = boardEl;
  state._simMouse = { x: 256, y: 256, at: 5000 };
  const est = disp.estimateCursorTrajectoryMs("e2e4", false);
  const direct = hp.computeDragTiming({ x: 256, y: 256 }, hp.getSqClientPt(boardEl, "e2", "center"), hp.getSqClientPt(boardEl, "e4", "center"), 512, { isScramble: false, deterministic: true, kind: "move" });
  assert.equal(est.totalMs, direct.totalMs);
  assert.ok(Number.isFinite(disp.estimateCursorTrajectoryMs("N@e4", false).totalMs));

  // 2) nextExecToken / isExecActive invalidates stale callbacks when a new move or game starts
  const t1 = hp.nextExecToken();
  assert.equal(hp.isExecActive(t1, { checkTurn: false }), true);
  const t2 = hp.nextExecToken();
  assert.equal(hp.isExecActive(t1, { checkTurn: false }), false);
  assert.equal(hp.isExecActive(t2, { checkTurn: false }), true);
  state._gameSessionSeq = (state._gameSessionSeq || 0) + 1;
  assert.equal(hp.isExecActive(t2, { checkTurn: false }), false);

  // 3) hasActivePremove ignores Chess.com right-click red (#eb6150) while detecting real premove red (#f42a32)
  const makeHl = (bg) => ({ style: { backgroundColor: bg }, classList: { contains: () => false } });
  const fakeBoard = {
    querySelector: () => null,
    querySelectorAll: (sel) => (String(sel).includes(".highlight") ? [makeHl("rgb(235, 97, 80)"), makeHl("rgb(235, 97, 80)")] : []),
    shadowRoot: null
  };
  assert.equal(hp.hasActivePremove(fakeBoard), false, "Right-click orange-red highlights must not look like a premove");
  fakeBoard.querySelectorAll = (sel) => (String(sel).includes(".highlight") ? [makeHl("rgb(244, 42, 50)"), makeHl("rgb(244, 42, 50)")] : []);
  assert.equal(hp.hasActivePremove(fakeBoard), true, "Real Chess.com #f42a32 premove highlights must be detected");

  // 4) clampAntiFlagMs scales cleanly below 0.5x without flattening 0.25x == 0.5x
  const c025 = hg.clampAntiFlagMs(5000, 100, 4000, 180000, 100, 0.25, 0.25);
  const c050 = hg.clampAntiFlagMs(5000, 100, 4000, 180000, 100, 0.25, 0.50);
  assert.ok(c025.capMs < c050.capMs, `0.25x cap (${c025.capMs}) must be smaller than 0.50x cap (${c050.capMs})`);

  // 5) computeHumanTiming accepts deterministic opts.randFn cleanly
  settings.humanMode = true;
  state.analysisStartTime = 1000;
  const feat = { isCapture: false, isRecapture: false, givesCheck: false, isFreeCapture: false, capVal: 0, isEndgamePawnPush: false, piece: "p" };
  const ctx = { wasOurThreatSetup: false, oppCreatedThreat: false, moveSaliency: 0.4, expectationScore: 0.5, suddenReversal: false, forcedCheckTension: false };
  const land = { sharpness: 0.25, entropy: 0.5, gap12: 20, extRatio: 1.0, cliffType: "NORMAL" };
  const tr = { fen: "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 10", ply: 18, side: "w", legalCount: 25, paceMs: 2300, hasClock: true, matPhase: 0.2, openingFactor: 0, isScramble: false };
  const d1 = hg.computeHumanTiming("f1b5", { type: "cp", rawVal: 30, cpMover: 30 }, feat, {}, land, {}, {}, ctx, tr, 180000, 0, 0, { randFn: () => 0.25 });
  const d2 = hg.computeHumanTiming("f1b5", { type: "cp", rawVal: 30, cpMover: 30 }, feat, {}, land, {}, {}, ctx, tr, 180000, 0, 0, { randFn: () => 0.25 });
  assert.ok(Number.isFinite(d1) && d1 > 0);
  assert.equal(Number.isFinite(d2), true);
  // 6) Verify cancelled fenced dispatch does not mutate state._lastVarContempt
  state._lastVarContempt = 24;
  state._pendingFenceToken = 99;
  state._fenceReadyPending = 1;
  state._pendingLocalDispatch = { cmds: ["setoption name Contempt value 55"], armMs: 0, fen: "stale-fen", gen: -1, contempt: 55 };
  sb.reg.require("analysis/local-analyze.js").handleLocalMessage({ data: "readyok" });
  assert.equal(state._lastVarContempt, 24, "Cancelled fence must not commit pending Contempt");
});

test("Local mode post-refresh / error fallback reaches Cloud APIs without deadlocking, keeps engineMode=local, and clears on ready", () => {
  const fen = "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3";

  // 1) iOS Local paused (not_installed) dispatches real Cloud request instead of silently aborting on settings.engineMode === "local"
  {
    const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/game/live/771122" });
    sb.ctx.navigator = { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1", maxTouchPoints: 5 };
    const { state, settings } = sb.reg.require("core/state.js");
    const { analyzeLocal } = sb.reg.require("analysis/local-analyze.js");
    const { canCloudFallbackInLocal, handleCloudResponse } = sb.reg.require("analysis/cloud-apis.js");
    const { setEngineStatus } = sb.reg.require("engines/engine-core.js");
    settings.engineMode = "local";
    settings.autoFallback = false;
    state.localEngine = null;
    state.engineStatus = "not_installed";
    state.engineLoadingInProgress = false;
    state.lastSentFEN = fen;
    state.lastSeenFEN = fen;
    analyzeLocal(fen, 14);
    assert.equal(settings.engineMode, "local", "Fallback must not overwrite saved engineMode");
    assert.equal(state._localCloudFallbackActive, true);
    assert.equal(canCloudFallbackInLocal(), true);
    assert.ok(sb.gmRequests.length > 0, "Cloud request must actually be dispatched when Local is paused on iOS");

    handleCloudResponse({ status: 200, responseText: JSON.stringify({ move: "f1b5", eval: 0.3, depth: 12, continuationArr: ["f1b5"] }) }, fen, 12, false, 1);
    assert.equal(state.currentBestMove, "f1b5", "Cloud response must not be discarded while Local is paused on iOS");

    // Once local worker becomes ready, fallback disengages and rejects stale Cloud replies
    state.localEngine = { postMessage() {}, terminate() {} };
    setEngineStatus("ready", "");
    assert.equal(state._localCloudFallbackActive, false);
    assert.equal(canCloudFallbackInLocal(), false);
  }

  // 2) Non-iOS Local error falls back to Cloud even with hidden autoFallback=false, and triggers safely in loader.triggerFallback
  {
    const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/game/live/771133" });
    const { state, settings } = sb.reg.require("core/state.js");
    const { analyzeLocal } = sb.reg.require("analysis/local-analyze.js");
    const { canCloudFallbackInLocal } = sb.reg.require("analysis/cloud-apis.js");
    const { triggerFallback } = sb.reg.require("engines/loader.js");
    settings.engineMode = "local";
    settings.autoFallback = false;
    state.localEngine = null;
    state.engineStatus = "error";
    state.engineLoadingInProgress = false;
    state.lastSentFEN = fen;
    state.lastSeenFEN = fen;
    state.lastSanitizedBoardFEN = fen;
    analyzeLocal(fen, 14);
    assert.equal(canCloudFallbackInLocal(), true);
    assert.ok(sb.gmRequests.length > 0, "Cloud request must be dispatched on Desktop when Local is in error state");

    triggerFallback();
    assert.equal(settings.engineMode, "local");
    assert.ok((state._cloudRetryAt || 0) > 0, "triggerFallback must schedule Cloud retry cooldown when Local errored");
  }

  // 3) Fairy variants never allow standard Cloud fallback
  {
    const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/variants/crazyhouse/game/123" });
    const { state, settings } = sb.reg.require("core/state.js");
    const { canCloudFallbackInLocal } = sb.reg.require("analysis/cloud-apis.js");
    settings.engineMode = "local";
    state.localEngine = null;
    state.engineStatus = "error";
    state._localCloudFallbackActive = true;
    assert.equal(canCloudFallbackInLocal(), false, "Fairy variants must never hit standard Cloud APIs");
  }
});

test("inspectModelStorage rebuilds legacy Maia-3 runtime metadata missing hasOrtWasmSep and detects missing ort_wasm_1220_bin", async () => {
  const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/game/live/771144" });
  const { getEngineById } = sb.reg.require("engines/registry.js");
  const { inspectModelStorage, ORT_WASM_BIN_KEY, invalidateStorageCache } = sb.reg.require("engines/cache-download.js");
  const kv = new Map([
    ["maia3_js_bundle_v020_ort1220_r5", { entryUrl: "a", ortEntryUrl: "b", cjsModules: { a: "1" }, cjsOrtMjs: "x".repeat(1200), hasOrtWasmSep: true, ortWasmBytes: 200000 }],
    ["meta_v1_maia3_js_bundle_v020_ort1220_r5", { exists: true, bytes: 200000, hasBundle: true }],
    ["maia3_5m_onnx", new Uint8Array(150000).buffer],
    ["meta_v1_maia3_5m_onnx", { exists: true, bytes: 150000 }]
  ]);
  const fakeDb = {
    transaction() {
      const tx = {
        error: null, oncomplete: null, onerror: null, onabort: null,
        objectStore() {
          return {
            get(k) {
              const req = { result: kv.get(k), error: null, onsuccess: null, onerror: null };
              queueMicrotask(() => req.onsuccess?.({ target: req }));
              return req;
            },
            getKey(k) {
              const req = { result: kv.has(k) ? k : undefined, error: null, onsuccess: null, onerror: null };
              queueMicrotask(() => req.onsuccess?.({ target: req }));
              return req;
            },
            put(v, k) {
              kv.set(k, v);
              const req = { error: null, onerror: null };
              queueMicrotask(() => tx.oncomplete?.());
              return req;
            }
          };
        }
      };
      return tx;
    }
  };
  sb.ctx.indexedDB = {
    open() {
      const req = { result: fakeDb, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
      queueMicrotask(() => req.onsuccess?.({ target: req }));
      return req;
    }
  };
  const m = getEngineById("maia3_5m");
  invalidateStorageCache();
  const missingRes = await new Promise((resolve) => inspectModelStorage(m, resolve, { force: true }));
  assert.equal(missingRes.isCached, false, "Must report uncached when ort_wasm_1220_bin is missing");
  assert.equal(kv.get("meta_v1_maia3_js_bundle_v020_ort1220_r5")?.hasOrtWasmSep, true, "Legacy metadata must be backfilled with hasOrtWasmSep");

  kv.set(ORT_WASM_BIN_KEY, new Uint8Array(200000).buffer);
  kv.set("meta_v1_" + ORT_WASM_BIN_KEY, { exists: true, bytes: 200000 });
  invalidateStorageCache();
  const okRes = await new Promise((resolve) => inspectModelStorage(m, resolve, { force: true }));
  assert.equal(okRes.isCached, true, "Must report cached once ort_wasm_1220_bin is present");
});

test("Blunder Guard catches Mate-in-1 hangs, prevents gap12Win from masking Queen hangs, prefers verified snap.bestMove, honors Cloud fallback, and waits cleanly for grader", () => {
  const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/game/live/889900" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { allowsMateIn1, recordGradeSnapshot, predictMoveGrade, simulateUciFen } = sb.reg.require("engines/grader.js");
  const { checkBlunderGuard, findSafeUnguardedMove } = sb.reg.require("automation/move-executor.js");
  const { shouldWaitForBlunderGuardGrader } = sb.reg.require("analysis/dispatch.js");

  settings.moveGrading = true;
  settings.blunderGuard = true;
  settings.blunderGuardGrades = { blunder: true, botez: true, superBlunder: true, megaBlunder: true };
  settings.customGrades = {};

  // 1) Immediate Mate-in-1 hang caught even with empty MultiPV & gradeSnapshots (e.g. Maia-3 / iOS)
  const foolPreFen = "rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2";
  state.lastSentFEN = foolPreFen;
  state.localMultiPV = {};
  state.gradeSnapshots = {};
  assert.equal(allowsMateIn1(simulateUciFen(foolPreFen, "g2g4").fen), true);
  assert.equal(allowsMateIn1(simulateUciFen(foolPreFen, "e2e4").fen), false);
  const mateGuard = checkBlunderGuard("g2g4", foolPreFen);
  assert.equal(mateGuard.triggered, true, "Blunder Guard must block moves that hang Mate-in-1");
  assert.equal(checkBlunderGuard("e2e4", foolPreFen).triggered, false);

  // 2) gap12Win=12% (mistake) must NOT mask a rank #3+ hanging Queen blunder when only blunders are guarded
  const qHangFen = "rnbqkbnr/pppp1ppp/8/4p3/4P3/5Q2/PPPP1PPP/RNBQKBNR w KQkq - 0 3";
  state.lastSentFEN = qHangFen;
  state.localMultiPV = {};
  state.gradeSnapshots = {};
  recordGradeSnapshot(qHangFen, { bestMove: "f1c4", evalWhite: "0.35", mate: null, gap12Win: 12.0, depth: 15 });
  const qBg = checkBlunderGuard("f3f7", qHangFen);
  assert.equal(qBg.triggered, true, "Concrete Queen hang must not be masked by gap12Win mistake estimate");
  assert.equal(qBg.grade.code, "blunder");

  // 3) findSafeUnguardedMove prefers verified snap.bestMove over unverified/pending weakened candidates
  const safeFen = "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3";
  state.lastSentFEN = safeFen;
  state.lastCandidates = [
    { move: "f3e5", evalWhite: null, mate: null, cpMover: 0, rank: 0, side: "w", evalPending: true },
    { move: "h2h3", evalWhite: null, mate: null, cpMover: 0, rank: 1, side: "w", evalPending: true }
  ];
  state.localMultiPV = {};
  state.gradeSnapshots = {};
  recordGradeSnapshot(safeFen, { bestMove: "f1b5", evalWhite: "0.40", mate: null, gap12Win: 4.0, depth: 15 });
  const chosenSafe = findSafeUnguardedMove(safeFen, "f3e5");
  assert.equal(chosenSafe?.move, "f1b5", "findSafeUnguardedMove must prefer grader-verified snap.bestMove over pending candidates");

  // 4) Cloud fallback evals are NOT falsely treated as weakened when Maia-3 is selected in Local mode
  settings.engineMode = "local";
  settings.localModelId = "maia3_5m";
  state._loadedModelId = "maia3_5m";
  state._localCloudFallbackActive = true;
  state.gradeSnapshots = {};
  state.localMultiPV = {
    1: { move: "f1b5", type: "cp", whiteVal: 40, cpMover: 40, depth: 16 },
    2: { move: "f3e5", type: "cp", whiteVal: -260, cpMover: -260, depth: 16 }
  };
  const cfPred = predictMoveGrade("f3e5", safeFen);
  assert.equal(cfPred?.verified, true, "Cloud fallback full-strength MultiPV must be trusted even when Maia-3 is selected");
  assert.equal(cfPred?.meta?.code, "blunder");
  state._localCloudFallbackActive = false;

  // 5) shouldWaitForBlunderGuardGrader waits past 650ms (up to 2200ms) when grader is ready, and clears key when done
  state.graderReady = true;
  state.graderEngine = { postMessage: () => {} };
  state.searchTrace = { isScramble: false, isFlagOpp: false };
  state.gradeSnapshots = {};
  assert.equal(shouldWaitForBlunderGuardGrader(safeFen, "f3e5", 1000, null), true);
  assert.equal(shouldWaitForBlunderGuardGrader(safeFen, "f3e5", 2000, null), true, "Must keep waiting at 1000ms elapsed when clock allows");
  assert.equal(shouldWaitForBlunderGuardGrader(safeFen, "f3e5", 3300, null), false, "Must time out cleanly after 2200ms");
  assert.equal(state._bgWaitKey, "", "Timeout must clear _bgWaitKey");
});

test("Maia-3 drops non-contiguous priorFens and unverified maiaFocus blocks Mate-in-1 / low-prob blunders", () => {
  const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/game/live/991100" });
  const { getContiguousPriorFens } = sb.reg.require("analysis/local-analyze.js");
  const { pickMaiaFocusMove } = sb.reg.require("visuals/pv-multibest.js");

  const f0 = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const f1 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";
  const f2 = "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2";
  const f3 = "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2";
  const fJump = "rnbqkbnr/ppp2ppp/3p4/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3";

  // Clean contiguous history is preserved oldest-first (excluding trailing duplicate of current position)
  assert.deepEqual(Array.from(getContiguousPriorFens(f3, [f0, f1, f2, f3], 7)), [f0, f1, f2]);
  // Gap before f2 drops f0/f1 so Maia-3 never sees disjoint history planes
  assert.deepEqual(Array.from(getContiguousPriorFens(f3, [f0, f2, f3], 7)), [f2]);
  // Out-of-order / skipped move immediately before current position returns []
  assert.deepEqual(Array.from(getContiguousPriorFens(fJump, [f0, f1, f2], 7)), []);

  // Without evalMap or WDL (topK: 0), maiaFocus must NOT pick a 12% blunder or a move that hangs Mate-in-1
  const foolPreFen = "rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2";
  const matePick = pickMaiaFocusMove(
    [
      { uci: "e2e4", probability: 0.72 },
      { uci: "g2g4", probability: 0.25 }
    ],
    foolPreFen,
    "aggressive",
    null
  );
  assert.equal(matePick?.uci, "e2e4", "Unverified maiaFocus must never choose a move that hangs Mate-in-1");

  const probFen = "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3";
  const lowProbPick = pickMaiaFocusMove(
    [
      { uci: "f1b5", probability: 0.70 },
      { uci: "f3g5", probability: 0.12 }
    ],
    probFen,
    "aggressive",
    null
  );
  assert.equal(lowProbPick?.uci, "f1b5", "Unverified maiaFocus must not override a 70% top move with a 12% heuristic pick");
});

test("Checkmate Type classifier avoids false positives, auto-disables only highest specificity, steers safely, and wires modal cleanly", () => {
  const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/game/live/992200" });
  const { state, settings } = sb.reg.require("core/state.js");
  const cm = sb.reg.require("chess/checkmate-types.js");
  const { createUI } = sb.reg.require("ui/create-ui.js");

  // 1) Scholar's Mate must NOT false-match Reset Checkmate (opponent still has 15 pieces!)
  const scholar = cm.classifyCheckmate("r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4", "h5f7");
  assert.equal(scholar.isMate, true);
  assert.ok(scholar.matched.includes("open_scholars"));
  assert.ok(!scholar.matched.includes("spec_reset_white_like"), "Scholar's Mate must never false-match Reset Checkmate");
  assert.ok(!scholar.matched.includes("spec_reset_double"));

  // 2) Smothered Mate detection & single highest-specificity auto-disable
  const smothered = cm.classifyCheckmate("6rk/5Npp/8/8/8/8/8/4K3 w - - 0 20", "f7h6");
  assert.equal(smothered.isMate, false);
  const smothered2 = cm.classifyCheckmate("r5rk/5Npp/8/8/8/8/8/4K3 w - - 0 20", "f7h6");
  assert.equal(smothered2.isMate, false);
  // Exact smothered mate: Black king g8 blocked by f8/h8/f7/g7/h7? Classic Qg8+ Rxg8 Nf7#:
  const smothFen = "6rk/6pp/8/6N1/8/8/8/4K3 w - - 0 20";
  const smothHit = cm.classifyCheckmate(smothFen, "g5f7");
  assert.equal(smothHit.isMate, true);
  assert.ok(smothHit.matched.includes("pat_smothered"));
  assert.ok(smothHit.matched.includes("piece_knight"));

  // Auto-disable MUST disable ONLY pat_smothered (S76), NOT piece_knight (S15) or deliv_quiet (S16)
  settings.checkmateTypeEnabled = true;
  settings.checkmateAutoDisable = true;
  settings.checkmateTypes = { piece_knight: true, deliv_quiet: true, pat_smothered: true };
  state.playingAs = 1;
  const disRes = cm.handleAchievedCheckmate(smothFen, "g5f7");
  assert.equal(disRes.disabledId, "pat_smothered");
  assert.equal(settings.checkmateTypes.pat_smothered, false);
  assert.equal(settings.checkmateTypes.piece_knight, true, "lower-specificity toggle must remain enabled");
  assert.equal(settings.checkmateTypes.deliv_quiet, true, "lower-specificity toggle must remain enabled");

  // 3) Reset Checkmate recognition requires bare enemy King + restored home rank + Qd1#/Qd8#
  const resetHit = cm.classifyCheckmate("8/8/3Q4/8/8/8/2k5/RNB1KBNR w - - 0 40", "d6d1");
  assert.equal(resetHit.isMate, true);
  assert.ok(resetHit.matched.includes("spec_reset_white_like"));
  assert.ok(resetHit.matched.includes("spec_reset_double"));

  // 4) Arabian Mate verified exact geometry (Kh8, Rg8, Nf6)
  const arabian = cm.classifyCheckmate("7k/8/5N2/8/8/8/8/6RK w - - 0 20", "g1g8");
  assert.equal(arabian.isMate, true);
  assert.ok(arabian.matched.includes("pat_arabian"));

  // 5) stepResetCheckmate Phase 1 cleanup prefers safe capture without hanging/stalemate
  const cleanupStep = cm.stepResetCheckmate("8/8/5p2/8/3k4/8/8/RNBQKBNR w - - 0 30", "w", { type: "cp", cpMover: 2000 }, [
    { fromIdx: 59, toIdx: 41, from: "d1", to: "f3", piece: "q", promotion: "" }
  ]);
  assert.equal(cleanupStep, null, "non-capture legals in Phase 1 should defer to engine");

  // 6) Modal UI creation, search filtering, and preset buttons
  createUI();
  assert.ok(state.ui.checkmateTypeModal && state.ui.checkmateTypeModalOv);
  state._renderCheckmateTypeModal();
  const listEl = state.shadow.getElementById("checkmateTypeList");
  assert.ok(listEl.innerHTML.includes('data-cm="spec_reset_white_like"'));
  assert.ok(listEl.innerHTML.includes('data-cm="pat_smothered"'));
  assert.equal(state.ui.checkmateTypeModal.getAttribute("data-ui"), "basic");
});

test("Stockfish 20 Dev (sf_dev) registers as isolated-only optional engine while keeping sf19_lite default", () => {
  const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/game/live/993300" });
  const { DEFAULT_SETTINGS, state, settings } = sb.reg.require("core/state.js");
  const { LOCAL_ENGINES, getEngineById } = sb.reg.require("engines/registry.js");
  const { getEffectiveLocalModelId } = sb.reg.require("engines/engine-core.js");
  const { isValidBinaryPayload } = sb.reg.require("engines/cache-download.js");
  const { buildPanelHtml } = sb.reg.require("ui/templates/panel-html.js");

  assert.equal(DEFAULT_SETTINGS.localModelId, "sf19_lite", "Default must remain sf19_lite (no lite SF20 dev exists)");
  const sf20 = getEngineById("sf20_dev");
  assert.equal(sf20.id, "sf20_dev");
  assert.equal(sf20.format, "sfweb");
  assert.equal(sf20.requiresIsolation, true);
  assert.ok(LOCAL_ENGINES.some(e => e.id === "sf20_dev"));
  assert.ok(sf20.jsUrl.includes("@lichess-org/stockfish-web@0.6.1/sf_dev.js"));
  assert.ok(sf20.wasmUrl.includes("@lichess-org/stockfish-web@0.6.1/sf_dev.wasm"));
  assert.ok(sf20.nnueUrl.includes("nn-bddd9d57eb87.nnue"));

  // Non-isolated Chess.com hides sf20_dev and falls back to sf19_lite if selected
  settings.localModelId = "sf20_dev";
  assert.equal(getEffectiveLocalModelId(), "sf19_lite");
  const nonIsoHtml = buildPanelHtml({
    STOCKFISH_ICON: "<svg></svg>", initLayout: "double", savedW: "560px", savedH: "auto",
    initSize: { w: "560px", h: "auto", minW: 500 },
    reportGeom: { x: "auto", y: 64, w: "276px", h: "auto", minW: 240, minH: 180, right: 340 }, isMini: false
  });
  assert.ok(!nonIsoHtml.includes('value="sf20_dev"'), "sf20_dev must be hidden on non-isolated pages");

  // Isolated page exposes sf20_dev
  sb.ctx.crossOriginIsolated = true;
  sb.ctx.SharedArrayBuffer = function SharedArrayBuffer() {};
  sb.ctx.Atomics = {};
  sb.ctx.WebAssembly = { validate: () => true };
  assert.equal(getEffectiveLocalModelId(), "sf20_dev");
  const isoHtml = buildPanelHtml({
    STOCKFISH_ICON: "<svg></svg>", initLayout: "double", savedW: "560px", savedH: "auto",
    initSize: { w: "560px", h: "auto", minW: 500 },
    reportGeom: { x: "auto", y: 64, w: "276px", h: "auto", minW: 240, minH: 180, right: 340 }, isMini: false
  });
  assert.ok(isoHtml.includes('value="sf20_dev"'), "sf20_dev must be visible on isolated pages");
  assert.ok(isoHtml.includes('id="inpLocalImportFile" accept=".onnx,.wasm,.js,.nnue"'), "File importer must accept .nnue files");
  assert.equal(isValidBinaryPayload(new Uint8Array(100), sf20.nnueUrl), false);
  assert.equal(isValidBinaryPayload(new Uint8Array(1100000), sf20.nnueUrl), true);
  state._wasmBlockedByCsp = true;
  assert.equal(getEffectiveLocalModelId(), "sf19_asm");
});

test("buildStockfishWebEngine emits valid module worker JS, forces module pthreads, and preserves JS blob URL across readyok", () => {
  const sb = createTestSandbox({ hostname: "lichess.org", pathname: "/abc12345" });
  const { state } = sb.reg.require("core/state.js");
  const { buildStockfishWebEngine, revokeEngineBlobUrls } = sb.reg.require("engines/engine-core.js");
  const origUrl = sb.ctx.URL;
  const origBlob = sb.ctx.Blob;
  const origWorker = sb.ctx.Worker;
  const created = [];
  const revoked = [];
  let spawnedOpts = null;
  sb.ctx.Blob = class MockBlob {
    constructor(parts, opts) {
      this.type = opts?.type || "";
      this.text = parts.map((p) => (typeof p === "string" ? p : `[bin:${p.byteLength || p.length || 0}]`)).join("");
    }
  };
  sb.ctx.URL = {
    createObjectURL: (blob) => {
      const url = `blob:mock-${created.length}`;
      created.push({ url, blob });
      return url;
    },
    revokeObjectURL: (url) => { revoked.push(url); }
  };
  sb.ctx.Worker = class MockWorker {
    constructor(url, opts) { this.url = url; this.opts = opts; spawnedOpts = opts; }
    postMessage() {}
    terminate() {}
  };
  try {
    const worker = buildStockfishWebEngine(
      "export default async function createSfWeb() { return {}; }",
      new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]),
      new Uint8Array(16)
    );
    assert.equal(created.length, 3);
    assert.equal(spawnedOpts?.type, "module");
    const [wasmEntry, selfJsEntry, wrapperEntry] = created;
    const src = wrapperEntry.blob.text;
    assert.ok(!src.includes("/.m?js(?:?|$)/i"), "must not emit unescaped invalid regex");
    assert.ok(src.includes("/\\.m?js(?:\\?|$)/i"), "must double-escape regex inside template literal");
    const parseable = src.replace(/^\s*import\s+createSfWeb\s+from\s+"[^"]+";/m, "const createSfWeb = async () => ({});");
    assert.doesNotThrow(() => new Function(parseable));

    const shimCalls = [];
    const mockSelf = {
      Worker: class InnerWorker {
        constructor(url, opts) { shimCalls.push({ url, opts }); }
      },
      addEventListener() {},
      postMessage() {}
    };
    assert.doesNotThrow(() => new Function("self", parseable)(mockSelf));
    new mockSelf.Worker("sf_dev.js?v=1");
    new mockSelf.Worker(`${selfJsEntry.url}#pthread`, { name: "sf-p" });
    new mockSelf.Worker("blob:other-worker", { name: "other" });
    assert.deepEqual(shimCalls, [
      { url: selfJsEntry.url, opts: { type: "module" } },
      { url: `${selfJsEntry.url}#pthread`, opts: { name: "sf-p", type: "module" } },
      { url: "blob:other-worker", opts: { name: "other" } }
    ]);

    assert.deepEqual(Array.from(state._engineBlobUrls), [wasmEntry.url, wrapperEntry.url]);
    assert.deepEqual(Array.from(state._persistentEngineBlobUrls), [selfJsEntry.url]);
    revokeEngineBlobUrls(true);
    assert.ok(revoked.includes(wasmEntry.url));
    assert.ok(revoked.includes(wrapperEntry.url));
    assert.ok(!revoked.includes(selfJsEntry.url), "self JS blob URL must survive readyok");
    revokeEngineBlobUrls();
    assert.ok(revoked.includes(selfJsEntry.url), "full teardown must revoke persistent blob URL");
    worker.terminate();
  } finally {
    sb.ctx.URL = origUrl;
    sb.ctx.Blob = origBlob;
    sb.ctx.Worker = origWorker;
  }
});

test("Stockfish 20 Dev ST (sf20_dev_single) shows on non-isolated Chess.com and emits valid classic Worker JS", () => {
  const sb = createTestSandbox({ hostname: "www.chess.com", pathname: "/play/online" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { getEngineById } = sb.reg.require("engines/registry.js");
  const { buildStockfishWebSingleEngine, getEffectiveLocalModelId } = sb.reg.require("engines/engine-core.js");
  const { buildPanelHtml } = sb.reg.require("ui/templates/panel-html.js");

  const realWasm = sb.ctx.WebAssembly;
  sb.ctx.WebAssembly = globalThis.WebAssembly;
  try {
    assert.equal(sb.reg.require("core/config.js").isWasmSimdSupported(), true, "isWasmSimdSupported() must validate a well-formed SIMD module");
  } finally {
    sb.ctx.WebAssembly = realWasm;
  }

  const st = getEngineById("sf20_dev_single");
  assert.equal(st.id, "sf20_dev_single");
  assert.equal(st.format, "sfweb_st");
  assert.equal(st.requiresIsolation, false);
  assert.equal(st.requiresSimd, true);

  settings.localModelId = "sf20_dev_single";
  assert.equal(getEffectiveLocalModelId(), "sf20_dev_single");
  const html = buildPanelHtml({
    STOCKFISH_ICON: "<svg></svg>", initLayout: "double", savedW: "560px", savedH: "auto",
    initSize: { w: "560px", h: "auto", minW: 500 },
    reportGeom: { x: "auto", y: 64, w: "276px", h: "auto", minW: 240, minH: 180, right: 340 }, isMini: false
  });
  assert.ok(html.includes('value="sf20_dev_single"'), "sf20_dev_single must be visible on non-isolated Chess.com");
  state._wasmBlockedByCsp = true;
  assert.equal(getEffectiveLocalModelId(), "sf19_asm");
  state._wasmBlockedByCsp = false;

  const origUrl = sb.ctx.URL;
  const origBlob = sb.ctx.Blob;
  const origWorker = sb.ctx.Worker;
  const created = [];
  let spawnedOpts = null;
  sb.ctx.Blob = class MockBlob {
    constructor(parts, opts) {
      this.type = opts?.type || "";
      this.text = parts.map((p) => (typeof p === "string" ? p : `[bin:${p.byteLength || p.length || 0}]`)).join("");
    }
  };
  sb.ctx.URL = {
    createObjectURL: (blob) => {
      const url = `blob:mock-${created.length}`;
      created.push({ url, blob });
      return url;
    },
    revokeObjectURL: () => {}
  };
  sb.ctx.Worker = class MockWorker {
    constructor(url, opts) { this.url = url; this.opts = opts; spawnedOpts = opts; }
    postMessage() {}
    terminate() {}
  };
  try {
    const w = buildStockfishWebSingleEngine(
      "function createSf20Dev() { return Promise.resolve({}); }",
      new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]),
      new Uint8Array(16),
      "nn-bddd9d57eb87.nnue"
    );
    assert.equal(created.length, 3);
    assert.equal(spawnedOpts, undefined, "classic worker must omit type:module");
    const [wasmEntry, , wrapperEntry] = created;
    assert.equal(wasmEntry.blob.type, "application/wasm");
    const src = wrapperEntry.blob.text;
    assert.doesNotThrow(() => new Function(src));
    assert.ok(src.includes("importScripts("));
    assert.ok(src.includes("locateFile:"));
    assert.ok(src.includes("instantiateWasm:"));
    assert.ok(src.includes("WebAssembly.instantiate("));
    assert.ok(src.includes("mod.FS.writeFile("));
    assert.ok(src.includes("mod.callMain([])"));
    assert.ok(src.includes("_bcStopFlag = true"));
    w.terminate();
  } finally {
    sb.ctx.URL = origUrl;
    sb.ctx.Blob = origBlob;
    sb.ctx.Worker = origWorker;
  }
});

test("WorldChess positions move-grade overlays and handles GameControlActions rematch/newGame auto-queue", () => {
  const sb = createTestSandbox({ hostname: "worldchess.com", pathname: "/game/123456" });
  const { state, settings } = sb.reg.require("core/state.js");
  const { positionSquareEl } = sb.reg.require("core/config.js");
  const wc = sb.reg.require("chess/worldchess-adapter.js");
  const { checkAutoQueue } = sb.reg.require("automation/auto-queue.js");

  // 1) positionSquareEl must apply left/top percentages on WorldChess (normal & flipped)
  const sqEl = sb.makeEl("DIV");
  const fakeBoard = sb.makeEl("DIV");
  let flipped = false;
  Object.defineProperty(fakeBoard, "children", { get: () => (flipped ? [{ style: { transform: "rotate(180deg)" }, getAttribute: () => "transform: rotate(180deg)" }] : []) });
  positionSquareEl(sqEl, "e4", fakeBoard);
  assert.equal(sqEl.style.left, "50%");
  assert.equal(sqEl.style.top, "50%");
  positionSquareEl(sqEl, "a8", fakeBoard);
  assert.equal(sqEl.style.left, "0%");
  assert.equal(sqEl.style.top, "0%");
  flipped = true;
  positionSquareEl(sqEl, "a8", fakeBoard);
  assert.equal(sqEl.style.left, "87.5%");
  assert.equal(sqEl.style.top, "87.5%");

  // 2) Post-game #rematch and #newGame inside GameControlActions must NOT look like live controls
  let rematchClicks = 0;
  let newGameClicks = 0;
  const rematchBtn = sb.makeEl("BUTTON");
  rematchBtn.id = "rematch";
  rematchBtn.textContent = "Rematch";
  rematchBtn.innerText = "Rematch";
  rematchBtn.click = () => { rematchClicks++; };

  const newGameBtn = sb.makeEl("BUTTON");
  newGameBtn.id = "newGame";
  newGameBtn.textContent = "New Opponent";
  newGameBtn.innerText = "New Opponent";
  newGameBtn.click = () => { newGameClicks++; };

  const offerDrawBtn = sb.makeEl("BUTTON");
  offerDrawBtn.id = "offerDraw";
  offerDrawBtn.textContent = "Draw";

  const summaryEl = sb.makeEl("DIV");
  summaryEl.textContent = "Result: 1—0";
  let showSummary = false;
  let liveGame = false;
  const origQSA = sb.document.querySelectorAll;
  sb.document.querySelectorAll = (sel) => {
    const s = String(sel);
    if (showSummary && s.includes("GameResultSummary")) return [summaryEl];
    if (liveGame && s.includes("#offerDraw")) return [offerDrawBtn];
    if (s.includes("GameControlActions")) return [rematchBtn, newGameBtn];
    return origQSA(sel);
  };

  try {
    liveGame = true;
    assert.equal(wc.hasLiveWorldChessControls(), true);
    assert.equal(wc.isWorldChessGameOver(), false);

    // Em-dash result summary marks game over even if end banner is closed or live controls exist
    showSummary = true;
    assert.equal(wc.isWorldChessGameOver(), true);
    showSummary = false;

    liveGame = false;
    assert.equal(wc.hasLiveWorldChessControls(), false);
    assert.equal(wc.hasWorldChessPostGameControls(), true);
    assert.equal(wc.isWorldChessGameOver(), true);

    // 3) Auto-Queue clicks New Opponent (#newGame) and Auto-Rematch clicks Rematch (#rematch)
    settings.autoQueue = true;
    settings.autoRematch = true;
    settings.autoRematchMode = "request";
    settings.autoRematchDelay = 0.5;
    settings.autoQueueMinDelay = 0.5;
    settings.autoQueueMaxDelay = 0.5;
    settings.autoQueueMaxGames = 0;
    settings.autoMove = false;
    settings.simulateMouse = false;
    state.autoQueuePlayedCount = 0;
    state.queueTimeout = null;
    state._rematchReqTimeout = null;
    state._rematchAccTimeout = null;
    state._rematchRequestedKey = null;
    state._rematchAcceptedKey = null;
    state._autoQueuedGameKey = null;

    checkAutoQueue();
    assert.ok(state._rematchReqTimeout, "Auto-Rematch request timer should be scheduled");
    assert.ok(state.queueTimeout, "Auto-Queue timer should be scheduled");

    const rmTimer = sb.activeTimers.get(state._rematchReqTimeout);
    sb.activeTimers.delete(state._rematchReqTimeout);
    rmTimer.fn();
    assert.equal(rematchClicks, 1);

    const qTimer = sb.activeTimers.get(state.queueTimeout);
    sb.activeTimers.delete(state.queueTimeout);
    qTimer.fn();
    assert.equal(newGameClicks, 1);
    assert.equal(state.autoQueuePlayedCount, 1);
  } finally {
    sb.document.querySelectorAll = origQSA;
  }
});
