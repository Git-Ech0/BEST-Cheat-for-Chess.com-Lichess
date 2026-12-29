const { state, settings } = require("../core/state.js");
const { getEngineById } = require("./registry.js");
const { revokeEngineBlobUrls, buildWasmPatchedEngine, buildAsmJsEngine } = require("./engine-core.js");
const { readCache, writeCache, xhrText, xhrBinary, getBundledSfJs, updateProgressUI, gmFetchTextPromise, isValidBinaryPayload } = require("./cache-download.js");
const { _makeOrtTranspiler } = require("./maia3.js");
const { fenToBoard64, isAttackedBy } = require("../chess/board-fen.js");

const OBSCURO_RUNTIME_KEY = "obscuro_fow_bundle_v3";
const OBSCURO_CHESS_CDN = "https://cdn.jsdelivr.net/gh/opowell/obscuro-chess@main/";
const OBSCURO_CHESS_RAW = "https://raw.githubusercontent.com/opowell/obscuro-chess/main/";
const OBSCURO_AI_CDN = "https://cdn.jsdelivr.net/gh/opowell/obscuro-ai@main/";
const OBSCURO_AI_RAW = "https://raw.githubusercontent.com/opowell/obscuro-ai/main/";
const OBSCURO_STOCKFISH_VIRTUAL = "__obscuro_sf_bridge__";

const PIECE_TYPE_MAP = {
    P: "pawn",
    N: "knight",
    B: "bishop",
    R: "rook",
    Q: "queen",
    K: "king"
};

function _toRawFallback(url) {
    if (url.startsWith(OBSCURO_CHESS_CDN)) return OBSCURO_CHESS_RAW + url.slice(OBSCURO_CHESS_CDN.length);
    if (url.startsWith(OBSCURO_AI_CDN)) return OBSCURO_AI_RAW + url.slice(OBSCURO_AI_CDN.length);
    return "";
}

async function _fetchModuleText(url) {
    try {
        return await gmFetchTextPromise(url);
    } catch (firstErr) {
        const fb = _toRawFallback(url);
        if (!fb) throw firstErr;
        return await gmFetchTextPromise(fb);
    }
}

function _normalizeObscuroUrl(spec, baseUrl) {
    if (!spec) return null;
    if (spec === OBSCURO_STOCKFISH_VIRTUAL) return OBSCURO_STOCKFISH_VIRTUAL;
    const abs = new URL(spec, baseUrl).href;
    // Redirect local stockfish.js import to our sibling-worker UCI bridge (no nested Workers).
    if (/\/obscuro-chess@main\/src\/stockfish\.js(?:[?#].*)?$/.test(abs) || /\/src\/stockfish\.js(?:[?#].*)?$/.test(abs)) {
        return OBSCURO_STOCKFISH_VIRTUAL;
    }
    // Redirect git submodule vendor/obscuro/* to opowell/obscuro-ai on CDN.
    const subMatch = abs.match(/\/vendor\/obscuro\/([^?#]+)/);
    if (subMatch && subMatch[1]) {
        return OBSCURO_AI_CDN + subMatch[1];
    }
    return abs;
}

function makeStockfishBridgeSource() {
    return `
export const DEFAULT_DIFFICULTY = 25;
export const LEGACY_DIFFICULTY = { easy: 10, medium: 35, hard: 65, expert: 90 };
export const SF_DIFFICULTY_RAMP = {
  movetimeMs: { min: 50, max: 1000, curve: 'linear' },
  skill: { min: 0, max: 20, curve: 'linear' },
};
export const RECYCLE_AFTER = 400;
export const CACHE_MAX = 50000;
export const STOP_POLL_MS = 100;
export const FRESH_HASH = false;
export const SF_CACHE_DIR = '';

const ENGINE_TAG = 'fow-bridge-v2';
const _cache = new Map();
const _inflight = new Map();
let _autoRecycle = true;
let _freshHash = false;
let _bStats = { calls: 0, cacheHits: 0, inflightHits: 0, totalMs: 0, inFlight: 0, maxInFlight: 0 };

export function resetBridgeStats() {
  _bStats = { calls: 0, cacheHits: 0, inflightHits: 0, totalMs: 0, inFlight: 0, maxInFlight: 0 };
}
export function getBridgeStats() {
  return {
    calls: _bStats.calls,
    cacheHits: _bStats.cacheHits,
    inflightHits: _bStats.inflightHits,
    avgMs: _bStats.calls > 0 ? Math.round((_bStats.totalMs / _bStats.calls) * 10) / 10 : 0,
    maxInFlight: _bStats.maxInFlight
  };
}

export function setAutoRecycle(on) { _autoRecycle = !!on; }
export function setFreshHash(on) { _freshHash = on == null ? null : !!on; }
export function setCacheDir() {}
export function quit() {}
export function recycleEngine() { return Promise.resolve(); }
export async function available() { return typeof self.__fowUciRequest === 'function'; }

export function difficultyToNumber(difficulty) {
  const n = typeof difficulty === 'number' ? difficulty : (LEGACY_DIFFICULTY[difficulty] ?? DEFAULT_DIFFICULTY);
  return n < 0 ? 0 : n > 100 ? 100 : n;
}

export function sfOptsForDifficulty(difficulty) {
  const t = difficultyToNumber(difficulty) / 100;
  return {
    movetime: Math.round(50 + (1000 - 50) * t),
    skill: Math.round(20 * t),
  };
}

function _cacheGet(rawKey) {
  const key = ENGINE_TAG + '|' + rawKey;
  if (!_cache.has(key)) return undefined;
  const v = _cache.get(key);
  _cache.delete(key);
  _cache.set(key, v);
  return v;
}

function _cacheSet(rawKey, value) {
  const key = ENGINE_TAG + '|' + rawKey;
  if (_cache.size >= CACHE_MAX && !_cache.has(key)) _cache.delete(_cache.keys().next().value);
  _cache.delete(key);
  _cache.set(key, value);
}

function _runBatch(cmds, timeoutMs, opts) {
  if (typeof self.__fowUciRequest !== 'function') return Promise.resolve(null);
  _bStats.inFlight++;
  if (_bStats.inFlight > _bStats.maxInFlight) _bStats.maxInFlight = _bStats.inFlight;
  const t0 = Date.now();
  return self.__fowUciRequest(cmds, timeoutMs, opts).then(
    (res) => { _bStats.inFlight--; _bStats.calls++; _bStats.totalMs += (Date.now() - t0); return res; },
    (err) => { _bStats.inFlight--; _bStats.calls++; _bStats.totalMs += (Date.now() - t0); throw err; }
  );
}

export async function bestMove(fen, { movetime = 300, skill = null } = {}) {
  if (!(await available())) return null;
  const cmds = [];
  if (_freshHash) cmds.push('ucinewgame');
  const safeMt = Math.max(1, Math.min(30000, Math.round(Number(movetime) || 300)));
  cmds.push('setoption name MultiPV value 1');
  if (skill != null && Number.isFinite(Number(skill))) cmds.push('setoption name Skill Level value ' + Math.max(0, Math.min(20, Math.round(Number(skill)))));
  cmds.push('position fen ' + fen, 'go movetime ' + safeMt);
  const lines = await _runBatch(cmds, movetime + 5000);
  if (!Array.isArray(lines)) return null;
  for (let i = lines.length - 1; i >= 0; i--) {
    const ln = lines[i];
    if (typeof ln === 'string' && ln.startsWith('bestmove')) {
      const mv = ln.split(/\\s+/)[1] || null;
      return mv && mv !== '(none)' ? mv : null;
    }
  }
  return null;
}

export async function evaluate(fen, { movetime = 100 } = {}) {
  if (!(await available())) return null;
  const cmds = [];
  if (_freshHash) cmds.push('ucinewgame');
  cmds.push('setoption name MultiPV value 1', 'position fen ' + fen, 'go movetime ' + movetime);
  const lines = await _runBatch(cmds, movetime + 5000);
  if (!Array.isArray(lines)) return null;
  let last = null;
  for (const ln of lines) {
    if (typeof ln !== 'string') continue;
    const m = ln.match(/score (cp|mate) (-?\\d+)/);
    if (m) last = m[1] === 'cp' ? Number(m[2]) : (Number(m[2]) > 0 ? 100000 - Number(m[2]) : -100000 - Number(m[2]));
  }
  return last;
}

export async function multiPV(fen, { multipv = 10, depth = 2, isCancelled, onStopped } = {}) {
  if (!(await available())) return null;
  const safeMpv = Math.max(1, Math.min(64, Math.round(Number(multipv) || 1)));
  const safeD = Math.max(1, Math.min(20, Math.round(Number(depth) || 2)));
  const key = fen + '|' + safeD;
  const cached = _cacheGet(key);
  if (cached && cached.mpv >= safeMpv) {
    _bStats.cacheHits++;
    return cached.res.length > safeMpv ? cached.res.slice(0, safeMpv) : cached.res;
  }
  const inf = _inflight.get(key);
  if (inf && inf.mpv >= safeMpv) {
    _bStats.inflightHits++;
    const r = await inf.p;
    if (!Array.isArray(r)) return r;
    return r.length > safeMpv ? r.slice(0, safeMpv) : r;
  }
  const cmds = [];
  if (_freshHash) cmds.push('ucinewgame');
  cmds.push(
    'setoption name UCI_ShowWDL value true',
    'setoption name MultiPV value ' + safeMpv,
    'position fen ' + fen,
    'go depth ' + safeD
  );
  let stopped = false;
  const work = (async () => {
    const lines = await _runBatch(cmds, safeD * 1500 + 8000, {
      isCancelled,
      onStopped: () => { stopped = true; if (onStopped) onStopped(); }
    });
    if (!Array.isArray(lines)) return null;
    let curDepth = 0;
    let cur = new Map();
    let prev = new Map();
    for (const ln of lines) {
      if (typeof ln !== 'string') continue;
      const dm = ln.match(/^info depth (\\d+)/);
      const mpv = ln.match(/ multipv (\\d+) /);
      const sc = ln.match(/ score (cp|mate) (-?\\d+)/);
      const pv = ln.match(/ pv (\\S+)/);
      const wdl = ln.match(/ wdl (\\d+) (\\d+) (\\d+)/);
      if (/ (?:upperbound|lowerbound)\\b/.test(ln)) continue;
      if (mpv && sc && pv) {
        const d = dm ? Number(dm[1]) : curDepth;
        if (d > curDepth) {
          if (cur.size) prev = cur;
          cur = new Map();
          curDepth = d;
        }
        const cp = sc[1] === 'cp'
          ? Number(sc[2])
          : (Number(sc[2]) > 0 ? 100000 - Number(sc[2]) : -100000 - Number(sc[2]));
        cur.set(pv[1], { cp, wdl: wdl ? [Number(wdl[1]), Number(wdl[2]), Number(wdl[3])] : null });
      }
    }
    const out = new Map(cur);
    if (out.size < safeMpv) {
      for (const [m, info] of prev) {
        if (!out.has(m)) out.set(m, info);
      }
    }
    const res = [...out].map(([move, info]) => ({ move, cp: info.cp, wdl: info.wdl }));
    if (!stopped && res.length > 0 && (!cached || safeMpv >= cached.mpv)) {
      _cacheSet(key, { mpv: safeMpv, res });
    }
    return res;
  })();
  const entry = { mpv: safeMpv, p: work };
  if (!_inflight.has(key) || safeMpv > _inflight.get(key).mpv) _inflight.set(key, entry);
  try {
    return await work;
  } finally {
    if (_inflight.get(key) === entry) _inflight.delete(key);
  }
}

export async function stockfishBestAction(state, legalActions, opts = {}) {
  return null;
}
`;
}

async function buildObscuroRuntimeBundle(db, isCancelled = () => false, opts = {}) {
    const progScale = opts.progCb || ((pct, phase, detail) => updateProgressUI(pct, phase, detail));
    if (db) {
        const cached = await new Promise((res) => readCache(db, OBSCURO_RUNTIME_KEY, (_, v) => res(v)));
        if (cached && cached.agentUrl && cached.fogChessUrl && cached.exactBeliefUrl && cached.cjsModules && Object.keys(cached.cjsModules).length >= 5) {
            // Always refresh the virtual Stockfish bridge from current code so bridge fixes
            // take effect immediately without requiring a full IndexedDB wipe.
            const dummyBundle = { ortEntryUrl: "__unused_ort__", chessEsmUrl: "__unused_chess__" };
            const baseTranspile = _makeOrtTranspiler(dummyBundle);
            cached.cjsModules[OBSCURO_STOCKFISH_VIRTUAL] = baseTranspile(makeStockfishBridgeSource(), OBSCURO_STOCKFISH_VIRTUAL, "__dyn");
            return cached;
        }
    }

    const AGENT_URL = OBSCURO_CHESS_CDN + "src/ObscuroAgent.js";
    const FOG_URL = OBSCURO_CHESS_CDN + "src/FogChess.js";
    const EXACT_BELIEF_URL = OBSCURO_CHESS_CDN + "src/exactBelief.js";
    const modules = Object.create(null);
    const inflight = new Map();
    const importRe = /(?:(?:^|[\s;{}(),])(?:import|export)\b(?:[\s*{][^"';]*?\bfrom)?\s*|\bimport\s*\(\s*)["']([^"']+)["']/gm;

    const stripComments = (src) => {
        const len = src.length;
        let out = "";
        let i = 0;
        while (i < len) {
            const c = src[i];
            const n = src[i + 1];
            if (c === "/" && n === "/") {
                while (i < len && src[i] !== "\n") i++;
                continue;
            }
            if (c === "/" && n === "*") {
                i += 2;
                while (i < len && !(src[i] === "*" && src[i + 1] === "/")) i++;
                i += 2;
                out += " ";
                continue;
            }
            if (c === "'" || c === '"' || c === "`") {
                const q = c;
                out += q;
                i++;
                while (i < len) {
                    const ch = src[i];
                    out += ch;
                    i++;
                    if (ch === "\\" && i < len) {
                        out += src[i];
                        i++;
                        continue;
                    }
                    if (ch === q) break;
                }
                continue;
            }
            out += c;
            i++;
        }
        return out;
    };

    const rewriteCodeImports = (src, baseUrl) => {
        const rewriteSeg = (seg) => seg.replace(
            /((?:import|export)\b[^;"']*?\bfrom\s*|\bimport\s*\(\s*|^\s*import\s+)(["'])([^"']+)\2/gm,
            (full, prefix, q, spec) => {
                if (!spec || (!spec.startsWith(".") && !spec.startsWith("/") && !spec.startsWith("http"))) return full;
                try {
                    const norm = _normalizeObscuroUrl(spec, baseUrl);
                    return norm ? `${prefix}${q}${norm}${q}` : full;
                } catch (_) {
                    return full;
                }
            }
        );
        const len = src.length;
        let out = "";
        let codeStart = 0;
        let i = 0;
        while (i < len) {
            const c = src[i];
            const n = src[i + 1];
            if ((c === "/" && n === "/") || (c === "/" && n === "*") || c === "'" || c === '"' || c === "`") {
                if (i > codeStart) out += rewriteSeg(src.slice(codeStart, i));
                if (c === "/" && n === "/") {
                    const s = i;
                    while (i < len && src[i] !== "\n") i++;
                    out += src.slice(s, i);
                } else if (c === "/" && n === "*") {
                    const s = i;
                    i += 2;
                    while (i < len && !(src[i] === "*" && src[i + 1] === "/")) i++;
                    i += 2;
                    out += src.slice(s, i);
                } else {
                    const q = c;
                    const s = i;
                    i++;
                    while (i < len) {
                        if (src[i] === "\\") { i += 2; continue; }
                        if (src[i] === q) { i++; break; }
                        i++;
                    }
                    out += src.slice(s, i);
                }
                codeStart = i;
                continue;
            }
            i++;
        }
        if (codeStart < len) out += rewriteSeg(src.slice(codeStart));
        return out;
    };

    modules[OBSCURO_STOCKFISH_VIRTUAL] = makeStockfishBridgeSource();

    const crawl = (url, fromUrl = "entry") => {
        if (!url || modules[url]) return Promise.resolve();
        if (inflight.has(url)) return inflight.get(url);
        const p = (async () => {
            if (isCancelled()) throw new Error("Cancelled");
            const shortName = url.split("/").filter(Boolean).slice(-2).join("/");
            progScale(Math.min(72, 10 + Object.keys(modules).length * 3), "Downloading Obscuro Fog Engine", shortName);
            let code;
            try {
                code = await _fetchModuleText(url);
            } catch (err) {
                throw new Error(`${err?.message || err} [url=${url} from=${fromUrl}]`);
            }
            if (isCancelled()) throw new Error("Cancelled");
            const scanCode = stripComments(code);
            const deps = [];
            importRe.lastIndex = 0;
            let m;
            while ((m = importRe.exec(scanCode)) !== null) {
                const spec = m[1];
                if (!spec || (!spec.startsWith(".") && !spec.startsWith("/") && !spec.startsWith("http"))) continue;
                let depUrl = null;
                try { depUrl = _normalizeObscuroUrl(spec, url); } catch (_) { continue; }
                if (depUrl && depUrl !== OBSCURO_STOCKFISH_VIRTUAL && !/\.d\.ts(?:[?#].*)?$/i.test(depUrl) && !deps.includes(depUrl)) {
                    deps.push(depUrl);
                }
            }
            modules[url] = code;
            if (deps.length) await Promise.all(deps.map((d) => crawl(d, url)));
        })();
        inflight.set(url, p);
        return p;
    };

    progScale(8, "Downloading Obscuro Fog Engine", "Connecting to GitHub/jsDelivr...");
    await Promise.all([crawl(AGENT_URL), crawl(FOG_URL), crawl(EXACT_BELIEF_URL)]);
    if (isCancelled()) throw new Error("Cancelled");

    // Reuse maia3.js transpiler with custom spec normalization (rewrites vendor/obscuro/* & stockfish.js).
    const dummyBundle = { ortEntryUrl: "__unused_ort__", chessEsmUrl: "__unused_chess__" };
    const baseTranspile = _makeOrtTranspiler(dummyBundle);
    const cjsModules = {};
    for (const url of Object.keys(modules)) {
        const rewritten = rewriteCodeImports(modules[url], url);
        const transpiled = baseTranspile(rewritten, url, "__dyn");
        cjsModules[url] = transpiled.replace(
            /(__req(?:Def)?|__dyn)\(("[^"]+")\)/g,
            (full, fn, jsonSpec) => {
                try {
                    const spec = JSON.parse(jsonSpec);
                    const norm = _normalizeObscuroUrl(spec, url);
                    return norm ? `${fn}(${JSON.stringify(norm)})` : full;
                } catch (_) {
                    return full;
                }
            }
        );
    }

    const bundle = {
        agentUrl: AGENT_URL,
        fogChessUrl: FOG_URL,
        exactBeliefUrl: EXACT_BELIEF_URL,
        stockfishUrl: OBSCURO_STOCKFISH_VIRTUAL,
        cjsModules
    };
    if (db) {
        writeCache(db, OBSCURO_RUNTIME_KEY, bundle);
    }
    return bundle;
}

function createFowSfBridge(db, isCancelled = () => false) {
    let sfWorker = null;
    let sfBlobUrls = [];
    let sfReady = null;
    let sfQueue = Promise.resolve();
    let activeLines = null;
    let activeResolve = null;
    let activeWaitFor = "bestmove";
    let activeTimer = null;
    let needsSync = false;
    let dead = false;
    let crashRestarts = 0;
    let lastCmds = [];
    let lastMultiPV = null;
    let sentWdl = false;
    const MAX_CRASH_RESTARTS = 2;
    const stats = { status: "idle", modelId: "", okCalls: 0, nullCalls: 0, skippedIllegal: 0, skipReasons: {}, sampleSkipFen: "", timeouts: 0, lastError: "" };

    const checkLegalSfFen = (fen) => {
        if (!fen || typeof fen !== "string") return "empty";
        const parts = fen.trim().split(/\s+/);
        if (parts.length < 2 || (parts[1] !== "w" && parts[1] !== "b")) return "side";
        const b64 = fenToBoard64(fen);
        if (!b64 || b64.length !== 64) return "b64";
        let wk = -1, bk = -1, wkCount = 0, bkCount = 0;
        let wTotal = 0, bTotal = 0;
        let wP = 0, wN = 0, wB = 0, wR = 0, wQ = 0;
        let bP = 0, bN = 0, bB = 0, bR = 0, bQ = 0;
        for (let i = 0; i < 64; i++) {
            const ch = b64[i];
            if (!ch || ch === ".") continue;
            if (ch >= "A" && ch <= "Z") wTotal++;
            else bTotal++;
            if (ch === "K") { wk = i; wkCount++; }
            else if (ch === "k") { bk = i; bkCount++; }
            else if (ch === "P") { if (i < 8 || i >= 56) return "wp_rank"; wP++; }
            else if (ch === "p") { if (i < 8 || i >= 56) return "bp_rank"; bP++; }
            else if (ch === "N") wN++;
            else if (ch === "B") wB++;
            else if (ch === "R") wR++;
            else if (ch === "Q") wQ++;
            else if (ch === "n") bN++;
            else if (ch === "b") bB++;
            else if (ch === "r") bR++;
            else if (ch === "q") bQ++;
        }
        if (wkCount !== 1 || bkCount !== 1) return "kings";
        // Stockfish 19 calls exit(1) on impossible piece/pawn counts (e.g. 9 pawns / 17 pieces from broken FoW samples).
        if (wTotal > 16 || bTotal > 16 || wP > 8 || bP > 8) return "counts";
        const wPromo = Math.max(0, wQ - 1) + Math.max(0, wR - 2) + Math.max(0, wB - 2) + Math.max(0, wN - 2);
        const bPromo = Math.max(0, bQ - 1) + Math.max(0, bR - 2) + Math.max(0, bB - 2) + Math.max(0, bN - 2);
        if (wP + wPromo > 8 || bP + bPromo > 8) return "promo";
        // Stockfish aborts if the side NOT to move is already in check (common in FoW sampled boards).
        const moverIsWhite = parts[1] === "w";
        const oppKingIdx = moverIsWhite ? bk : wk;
        if (isAttackedBy(b64, oppKingIdx, moverIsWhite)) return "opp_check";
        return "";
    };

    const revokeSfBlobUrls = () => {
        for (const u of sfBlobUrls) {
            try { URL.revokeObjectURL(u); } catch (_) {}
        }
        sfBlobUrls = [];
    };

    // Build sibling SF workers without clobbering/revoking the Obscuro worker's blob URLs.
    const buildIsolatedSfWorker = (fn) => {
        const saved = Array.isArray(state._engineBlobUrls) ? state._engineBlobUrls.slice() : [];
        state._engineBlobUrls = [];
        let w = null;
        try {
            w = fn();
            revokeSfBlobUrls();
            sfBlobUrls = Array.isArray(state._engineBlobUrls) ? state._engineBlobUrls.slice() : [];
        } finally {
            state._engineBlobUrls = saved;
        }
        return w;
    };

    const cleanupActive = (res) => {
        if (activeTimer) { clearTimeout(activeTimer); activeTimer = null; }
        const fn = activeResolve;
        activeResolve = null;
        activeLines = null;
        if (fn) fn(res);
    };

    const syncFence = () => new Promise((resolve) => {
        if (!sfWorker || dead) { needsSync = false; resolve(false); return; }
        activeLines = [];
        activeWaitFor = "readyok";
        activeResolve = () => { needsSync = false; resolve(true); };
        activeTimer = setTimeout(() => { cleanupActive(null); resolve(false); }, 4000);
        try {
            sfWorker.postMessage("stop");
            sfWorker.postMessage("isready");
        } catch (_) {
            cleanupActive(null);
            resolve(false);
        }
    });

    const spawn = () => {
        if (sfReady) return sfReady;
        stats.status = "loading";
        const m = getEngineById("sf19_lite");
        sfReady = new Promise((resolve) => {
            const failSpawn = (errTxt) => {
                const msg = String(errTxt || "sf19_lite init failed");
                stats.status = "error";
                stats.lastError = msg;
                try { console.error("[Obscuro SF19]", msg); } catch (_) {}
                if (sfWorker) {
                    try { sfWorker.terminate(); } catch (_) {}
                    sfWorker = null;
                }
                revokeSfBlobUrls();
                sfReady = null;
                resolve(false);
            };
            if (dead || isCancelled()) { failSpawn("cancelled"); return; }
            if (crashRestarts > MAX_CRASH_RESTARTS) {
                stats.status = "error";
                resolve(false);
                return;
            }

            const initWorker = (w) => {
                sfWorker = w;
                let settled = false;
                let sentReady = false;
                let initTimer = null;
                lastMultiPV = null;
                sentWdl = false;
                const handlePostInitCrash = (msg, extra = null) => {
                    if (sfWorker !== w) return;
                    crashRestarts++;
                    const cmdStr = Array.isArray(lastCmds) ? lastCmds.join(" ; ") : "";
                    const extraStr = extra ? (extra.stack || extra.message || (() => { try { return JSON.stringify(extra); } catch (_) { return String(extra); } })()) : "";
                    stats.status = "error";
                    stats.lastError = `${msg}${cmdStr ? " | " + cmdStr : ""}`;
                    try { console.error("[Obscuro SF19 crash] " + JSON.stringify({ msg, extra: extraStr, crashRestarts, lastCmds })); } catch (_) {}
                    try { w.terminate(); } catch (_) {}
                    sfWorker = null;
                    revokeSfBlobUrls();
                    needsSync = false;
                    cleanupActive(null);
                    sfReady = crashRestarts > MAX_CRASH_RESTARTS ? Promise.resolve(false) : null;
                };
                const done = (ok, errTxt = "") => {
                    if (settled) return;
                    settled = true;
                    if (initTimer) { clearTimeout(initTimer); initTimer = null; }
                    if (ok) {
                        stats.status = "ok";
                        stats.modelId = m.id;
                        stats.lastError = "";
                        resolve(true);
                    } else {
                        failSpawn(errTxt || "sf19_lite init failed");
                    }
                };
                w.onerror = (e) => {
                    const msg = e?.error?.message || e?.message || "SF19 worker error";
                    if (!settled) done(false, msg);
                    else handlePostInitCrash(msg, e?.error || null);
                };
                w.onmessage = (ev) => {
                    const ln = typeof ev.data === "string" ? ev.data.trim() : "";
                    if (!ln) return;
                    if (ln.startsWith("worker_err:")) {
                        const errMsg = ln.slice(11);
                        if (!settled) done(false, errMsg);
                        else handlePostInitCrash(errMsg);
                        return;
                    }
                    if (!settled && !sentReady && (ln === "uciok" || ln.startsWith("uciok"))) {
                        sentReady = true;
                        try {
                            w.postMessage("setoption name Hash value 64");
                            w.postMessage("setoption name UCI_ShowWDL value true");
                            sentWdl = true;
                            w.postMessage("isready");
                        } catch (err) { done(false, err?.message || "isready failed"); }
                        return;
                    }
                    if (!settled && (ln === "readyok" || ln.startsWith("readyok"))) {
                        done(true);
                        return;
                    }
                    if (activeLines) {
                        activeLines.push(ln);
                        if (ln.startsWith(activeWaitFor)) {
                            cleanupActive(activeLines);
                        }
                    }
                };
                try {
                    w.postMessage("uci");
                } catch (err) {
                    done(false, err?.message || "postMessage failed");
                    return;
                }
                initTimer = setTimeout(() => done(false, sentReady ? "readyok timeout" : "uciok timeout"), 25000);
            };

            const jsKey = m.cacheKey + "_js";
            const wasmKey = m.cacheKey + "_wasm";
            const handleWasm = (js, wasm) => {
                try {
                    initWorker(buildIsolatedSfWorker(() => buildWasmPatchedEngine(js, wasm)));
                } catch (err) {
                    failSpawn(err?.message || "sf19_lite worker build failed");
                }
            };
            const fetchWasm = (js) => xhrBinary(
                m.wasmUrl,
                (b) => { if (db) writeCache(db, wasmKey, b); handleWasm(js, b); },
                (err) => failSpawn(`sf19_lite wasm download: ${err?.message || err}`),
                null,
                [m.cacheKey + ".wasm"],
                { db, cacheKey: m.cacheKey + "_wasm_dl", approxBytes: m.approxBytes || 0 }
            );
            const loadWasm = (js) => {
                if (!db) { fetchWasm(js); return; }
                readCache(db, wasmKey, (_, cw) => {
                    const bytes = cw ? (cw instanceof Uint8Array ? cw : new Uint8Array(cw)) : null;
                    if (bytes && isValidBinaryPayload(bytes, m.wasmUrl)) {
                        handleWasm(js, bytes);
                    } else {
                        if (cw) try { require("./cache-download.js").deleteCache(db, wasmKey); } catch (_) {}
                        fetchWasm(js);
                    }
                });
            };
            const fetchJs = () => xhrText(
                m.jsUrl,
                (js) => { if (db) writeCache(db, jsKey, js); loadWasm(js); },
                (err) => failSpawn(`sf19_lite js download: ${err?.message || err}`),
                null,
                [m.cacheKey + ".js"]
            );
            const bundledJs = getBundledSfJs();
            if (bundledJs) {
                loadWasm(bundledJs);
            } else if (db) {
                readCache(db, jsKey, (_, cj) => {
                    if (cj) loadWasm(cj);
                    else fetchJs();
                });
            } else {
                fetchJs();
            }
        });
        return sfReady;
    };

    return {
        warmup: () => spawn(),
        getStats: () => ({ ...stats, skipReasons: { ...stats.skipReasons } }),
        run(cmds, timeoutMs = 8000) {
            const p = sfQueue.then(async () => {
                if (dead) return null;
                const ok = await spawn();
                if (!ok || !sfWorker || dead) { stats.nullCalls++; return null; }
                // Drain any stale bestmove/info lines after a prior timeout or stop so evaluations never shift off by 1 query.
                if (needsSync) await syncFence();
                if (!sfWorker || dead) { stats.nullCalls++; return null; }
                // Skip illegal FoW sampled FENs instead of letting Stockfish 19 abort.
                const posCmd = Array.isArray(cmds) ? cmds.find((c) => typeof c === "string" && c.startsWith("position fen ")) : null;
                if (posCmd) {
                    const fenStr = posCmd.slice(13);
                    const skipReason = checkLegalSfFen(fenStr);
                    if (skipReason) {
                        stats.skippedIllegal++;
                        stats.skipReasons[skipReason] = (stats.skipReasons[skipReason] || 0) + 1;
                        if (!stats.sampleSkipFen) stats.sampleSkipFen = fenStr;
                        return null;
                    }
                }
                const outCmds = [];
                for (const c of (cmds || [])) {
                    if (c === "setoption name UCI_ShowWDL value true") {
                        if (sentWdl) continue;
                        sentWdl = true;
                    } else if (typeof c === "string" && c.startsWith("setoption name MultiPV value ")) {
                        const val = c.slice(29).trim();
                        if (lastMultiPV === val) continue;
                        lastMultiPV = val;
                    }
                    outCmds.push(c);
                }
                lastCmds = outCmds.slice();
                const res = await new Promise((resolve) => {
                    activeLines = [];
                    activeResolve = resolve;
                    activeWaitFor = "bestmove";
                    activeTimer = setTimeout(() => {
                        stats.timeouts++;
                        needsSync = true;
                        try { sfWorker?.postMessage("stop"); } catch (_) {}
                        cleanupActive(null);
                    }, Math.max(1500, timeoutMs));
                    try {
                        for (const c of outCmds) sfWorker.postMessage(c);
                    } catch (_) {
                        needsSync = true;
                        cleanupActive(null);
                    }
                });
                if (Array.isArray(res)) stats.okCalls++;
                else stats.nullCalls++;
                return res;
            });
            sfQueue = p.catch(() => {});
            return p;
        },
        stop() {
            needsSync = true;
            try { sfWorker?.postMessage("stop"); } catch (_) {}
        },
        terminate() {
            dead = true;
            cleanupActive(null);
            if (sfWorker) {
                try { sfWorker.terminate(); } catch (_) {}
                sfWorker = null;
            }
            revokeSfBlobUrls();
            sfReady = null;
        }
    };
}

function actionToUci(action) {
    if (!action || !action.from || !action.to) return "";
    const rawPromo = action.payload?.promote || action.promote || action.promotion || "";
    const promo = rawPromo ? String(rawPromo)[0].toLowerCase() : "";
    return `${action.from}${action.to}${promo}`;
}

function toObscuroObservation(domObs, opts = {}) {
    if (!domObs || !domObs.ownPieces) return null;
    const myColorFull = domObs.myColor === "b" ? "black" : "white";
    const board = {};
    const idCounters = {};
    const addPiece = (rec) => {
        const ownerId = rec.color === "b" ? "black" : "white";
        const type = PIECE_TYPE_MAP[rec.piece];
        if (!type) return;
        const prefix = ownerId === "white" ? "w" : "b";
        const k = `${prefix}${rec.piece}`;
        const n = (idCounters[k] = (idCounters[k] || 0) + 1);
        board[rec.square] = {
            id: `${prefix}${rec.piece}${n === 1 ? "" : n}`,
            ownerId,
            type,
            position: rec.square,
            alive: true
        };
    };
    const occupied = new Set();
    for (const p of domObs.ownPieces) {
        if (!p || !p.square) continue;
        if (occupied.has(p.square)) return null;
        occupied.add(p.square);
        addPiece(p);
    }
    for (const p of domObs.enemyPieces || []) {
        if (!p || !p.square) continue;
        // Reject overlapping own+enemy capture frames (e.g. live M10 where ghost d4:bp overlapped d4:wb
        // and injected phantom "e3" visibility into exactBelief, killing P 34090->0).
        if (occupied.has(p.square)) return null;
        occupied.add(p.square);
        addPiece(p);
    }

    const fogSet = new Set(domObs.fogged || []);
    const visibleSet = new Set();
    for (let rank = 1; rank <= 8; rank++) {
        for (let f = 0; f < 8; f++) {
            const sq = String.fromCharCode(97 + f) + rank;
            if (!fogSet.has(sq)) visibleSet.add(sq);
        }
    }
    // Chess.com keeps empty pawn diagonal-attack squares fogged, while exactBelief.js's
    // obsContext() always marks them visible (pawn diagonals unconditionally). Since Chess.com
    // always reveals an enemy piece on a pawn capture diagonal, any fogged diagonal is
    // mathematically guaranteed empty — adding it keeps exactBelief 100% synced with zero loss.
    const pawnDr = domObs.myColor === "b" ? -1 : 1;
    const pawnStartRank = domObs.myColor === "b" ? 7 : 2;
    const reachVis = new Set();
    const addSq = (f, r) => {
        if (f >= 0 && f < 8 && r >= 1 && r <= 8) reachVis.add(String.fromCharCode(97 + f) + r);
    };
    const N_DIRS = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
    const K_DIRS = [[0,1],[0,-1],[1,0],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]];
    const R_DIRS = [[0,1],[0,-1],[1,0],[-1,0]];
    const B_DIRS = [[1,1],[1,-1],[-1,1],[-1,-1]];
    const Q_DIRS = R_DIRS.concat(B_DIRS);
    // Derive visibility strictly from the final deduplicated `board` object so visibleSquares
    // can never disagree with obs.board.
    for (const sqKey of Object.keys(board)) {
        const pc = board[sqKey];
        if (!pc || pc.ownerId !== myColorFull || sqKey.length < 2) continue;
        const pf = sqKey.charCodeAt(0) - 97;
        const pr = sqKey.charCodeAt(1) - 48;
        addSq(pf, pr);
        if (pc.type === "pawn") {
            const nr = pr + pawnDr;
            if (nr >= 1 && nr <= 8) {
                if (pf > 0) {
                    const dL = String.fromCharCode(97 + pf - 1) + nr;
                    visibleSet.add(dL);
                    reachVis.add(dL);
                }
                if (pf < 7) {
                    const dR = String.fromCharCode(97 + pf + 1) + nr;
                    visibleSet.add(dR);
                    reachVis.add(dR);
                }
                const s1 = String.fromCharCode(97 + pf) + nr;
                // Match exactBelief.js visibilityMatches() bit-for-bit: pawn push squares are
                // visible ONLY when empty (s2 only when both s1 and s2 are empty).
                if (!board[s1]) {
                    reachVis.add(s1);
                    if (pr === pawnStartRank) {
                        const r2 = pr + 2 * pawnDr;
                        if (r2 >= 1 && r2 <= 8) {
                            const s2 = String.fromCharCode(97 + pf) + r2;
                            if (!board[s2]) reachVis.add(s2);
                        }
                    }
                }
            }
        } else if (pc.type === "knight") {
            for (const [df, dr] of N_DIRS) addSq(pf + df, pr + dr);
        } else if (pc.type === "king") {
            for (const [df, dr] of K_DIRS) addSq(pf + df, pr + dr);
        } else {
            const dirs = pc.type === "rook" ? R_DIRS : (pc.type === "bishop" ? B_DIRS : Q_DIRS);
            for (const [df, dr] of dirs) {
                let nf = pf + df, nr = pr + dr;
                while (nf >= 0 && nf < 8 && nr >= 1 && nr <= 8) {
                    const sq = String.fromCharCode(97 + nf) + nr;
                    reachVis.add(sq);
                    if (board[sq]) break;
                    nf += df;
                    nr += dr;
                }
            }
        }
    }
    // Strip transient Chess.com ghost squares AND unreachable ghost enemy pieces
    // (e.g. live M18 where e1:wk remained rendered behind blocking e2:wb on the e8:bq file,
    // killing ExactBelief 1770->0). Derive strictly from reachVis to match exactBelief.js.
    for (const sq of Array.from(visibleSet)) {
        if (!reachVis.has(sq)) visibleSet.delete(sq);
    }
    for (const sq of Object.keys(board)) {
        if (board[sq] && board[sq].ownerId !== myColorFull && !reachVis.has(sq)) {
            delete board[sq];
        }
    }
    const visibleSquares = Array.from(visibleSet).sort();

    const activePly = domObs.activePly || 0;
    const turnNumber = opts.turnNumber ?? (activePly <= 1 ? 1 : (Math.floor(activePly / 2) + 1));
    const timeMs = Number(opts.fowTimeMs) || 0;
    const diff = Math.min(100, Math.max(0, Number(opts.fowDifficulty ?? 100)));
    const worlds = Math.min(64, Math.max(4, parseInt(opts.fowWorlds, 10) || 48));
    const maxRounds = Math.min(100, Math.max(5, parseInt(opts.fowMaxRounds, 10) || 100));

    return {
        gameName: "Chess",
        turnNumber,
        activePlayers: [myColorFull],
        currentPhase: "action",
        players: opts.players || [{ id: "white" }, { id: "black" }],
        board,
        units: Object.values(board).filter(Boolean),
        lastActions: null,
        visibleSquares,
        viewerId: myColorFull,
        gameSpecific: {
            enPassantTarget: opts.enPassantTarget || null,
            castlingRights: opts.castlingRights || {
                white: { kingSide: true, queenSide: true },
                black: { kingSide: true, queenSide: true }
            },
            halfMoveClock: opts.halfMoveClock || 0,
            inCheck: false,
            fogOfWar: true,
            // Keep Obscuro in full power mode (aiTimeMs: null, difficulty: diff);
            // timeBudgetMs: 0 tells fow_step to apply adaptive belief-size timing (0.5s-4.2s).
            aiTimeMs: null,
            difficulty: diff,
            obscuro: {
                worlds,
                particles: worlds,
                maxRounds,
                timeBudgetMs: timeMs > 0 ? timeMs : 0
            }
        }
    };
}

function spawnObscuroWorker(bundle, model, db) {
    revokeEngineBlobUrls();
    const blobUrls = [];
    const parts = [];
    parts.push(`
function _fmtFowErr(e) {
    if (!e) return "Unknown Obscuro worker error";
    var inner = e.error || e.reason || null;
    if (inner) return inner.message || String(inner);
    return e.message || String(e);
}
self.addEventListener("error", function(err) { self.postMessage({ type: "error", message: _fmtFowErr(err) }); });
self.addEventListener("unhandledrejection", function(ev) { self.postMessage({ type: "error", message: "Unhandled Rejection: " + _fmtFowErr(ev) }); });

const _uciPending = new Map();
let _uciSeq = 0;
self.__fowUciRequest = function(cmds, timeoutMs, opts) {
    return new Promise((resolve) => {
        const id = ++_uciSeq;
        let poll = null;
        const finish = (lines) => {
            if (poll) { clearInterval(poll); poll = null; }
            _uciPending.delete(id);
            resolve(lines);
        };
        _uciPending.set(id, finish);
        self.postMessage({ type: "fow_uci", id, cmds, timeoutMs });
        if (opts && typeof opts.isCancelled === "function") {
            poll = setInterval(() => {
                if (opts.isCancelled()) {
                    if (poll) { clearInterval(poll); poll = null; }
                    if (typeof opts.onStopped === "function") opts.onStopped();
                    self.postMessage({ type: "fow_uci_stop", id });
                }
            }, 100);
        }
    });
};

const __mods = Object.create(null);
const __modPromises = Object.create(null);
const __modFactories = Object.create(null);
function __normFowId(id, baseUrl) {
    if (!id || id === ${JSON.stringify(OBSCURO_STOCKFISH_VIRTUAL)}) return id;
    var s = String(id);
    if (baseUrl && (s.charAt(0) === "." || s.charAt(0) === "/")) {
        try { s = new URL(s, baseUrl).href; } catch (_) {}
    }
    var clean = s.split("?")[0].split("#")[0];
    if (clean.endsWith("/src/stockfish.js")) return ${JSON.stringify(OBSCURO_STOCKFISH_VIRTUAL)};
    var marker = "/vendor/obscuro/";
    var vi = clean.indexOf(marker);
    if (vi !== -1 && vi + marker.length < clean.length) return ${JSON.stringify(OBSCURO_AI_CDN)} + clean.slice(vi + marker.length);
    return s;
}
async function __req(id, stack, baseUrl) {
    id = __normFowId(id, baseUrl);
    if (__mods[id]) {
        if (__modPromises[id] && (!stack || !stack.has(id))) await __modPromises[id];
        return __mods[id];
    }
    const fn = __modFactories[id];
    if (!fn) throw new Error("Missing bundled Obscuro module: " + id + (baseUrl ? " (from " + baseUrl + ")" : ""));
    const exp = { __esModule: true };
    __mods[id] = exp;
    const nextStack = new Set(stack);
    nextStack.add(id);
    const reqScoped = (dep) => __req(dep, nextStack, id);
    const reqDefScoped = async (dep) => { const m = await __req(dep, nextStack, id); return (m && "default" in m) ? m.default : m; };
    const dynScoped = (dep) => __req(dep, nextStack, id);
    const p = (async () => { await fn(reqScoped, reqDefScoped, exp, dynScoped); })();
    __modPromises[id] = p;
    await p;
    return exp;
}
`);
    for (const url of Object.keys(bundle.cjsModules || {})) {
        parts.push(`__modFactories[${JSON.stringify(url)}] = async function(__req, __reqDef, __exp, __dyn) {\n"use strict";\n`, bundle.cjsModules[url], "\n};\n");
    }
    parts.push(`
let FogChess = null, ChessObscuroAgent = null, getExactBelief = null, _agent = null;
let _getLeafEvalStats = null, _resetLeafEvalStats = null;
let _getBridgeStats = null, _resetBridgeStats = null;
let _inChooseTurn = null;
let _fogModKeys = [], _fogKeys = [], _ebModKeys = [];
let _playersByGame = new Map();
let _lastActionByGame = new Map();
let _lastObsByGame = new Map();
let _castlingByGame = new Map();
let _preTurnSnapByGame = new Map();
let _lastEbOverheadByGame = new Map();

function _cloneCr(cr) {
    if (!cr || !cr.white || !cr.black) return null;
    return {
        white: { kingSide: Boolean(cr.white.kingSide), queenSide: Boolean(cr.white.queenSide) },
        black: { kingSide: Boolean(cr.black.kingSide), queenSide: Boolean(cr.black.queenSide) }
    };
}

function _ownSig(o, me) {
    const b = (o && o.board) || {};
    return Object.keys(b)
        .filter((sq) => b[sq] && b[sq].ownerId === me)
        .sort()
        .map((sq) => sq + (b[sq].type === "knight" ? "n" : b[sq].type[0]))
        .join(",");
}

function _obsContentKey(o) {
    const b = (o && o.board) || {};
    const pcs = Object.keys(b)
        .sort()
        .map((sq) => sq + ":" + b[sq].ownerId[0] + (b[sq].type === "knight" ? "n" : b[sq].type[0]))
        .join(",");
    const vis = Array.isArray(o && o.visibleSquares) ? o.visibleSquares.slice().sort().join(",") : "";
    return pcs + "|" + vis;
}

function _snapshotEb(eb) {
    if (!eb) return null;
    const P = eb.P;
    const stride = (eb._par && eb._par.length) ? eb._par.length : 66;
    let pSnap = null;
    if (P && P.n === 0) {
        pSnap = { empty: true, StoreCtor: P.constructor || null };
    } else if (P && P.n > 0 && P.n <= 200000 && P.buf && P.w && P.h) {
        pSnap = {
            empty: false,
            StoreCtor: P.constructor,
            n: P.n,
            buf: P.buf.slice(0, P.n * stride),
            w: P.w.slice(0, P.n),
            h: P.h.slice(0, P.n)
        };
    } else if (P) {
        return null;
    }
    const scalars = {};
    for (const k of Object.keys(eb)) {
        if (k === "P" || k === "_history" || k === "_fowAutoCommit") continue;
        const v = eb[k];
        const t = typeof v;
        if (t === "boolean" || t === "number" || t === "string" || v === null || v === undefined) {
            scalars[k] = v;
        }
    }
    const histCopy = Array.isArray(eb._history) ? eb._history.slice() : null;
    return { pSnap, scalars, histCopy };
}

function _restoreEb(eb, snap) {
    if (!eb || !snap) return false;
    if (snap.pSnap) {
        if (snap.pSnap.empty) {
            if (snap.pSnap.StoreCtor) eb.P = new snap.pSnap.StoreCtor(1);
            else if (eb.P) eb.P.n = 0;
        } else {
            const restored = new snap.pSnap.StoreCtor(Math.max(1, snap.pSnap.n));
            restored.buf.set(snap.pSnap.buf);
            restored.w.set(snap.pSnap.w);
            restored.h.set(snap.pSnap.h);
            restored.n = snap.pSnap.n;
            eb.P = restored;
        }
    }
    for (const k of Object.keys(snap.scalars || {})) {
        try { eb[k] = snap.scalars[k]; } catch (_) {}
    }
    if (Array.isArray(snap.histCopy)) eb._history = snap.histCopy.slice();
    eb._fowAutoCommit = null;
    return true;
}

function _getPlayers(gameId) {
    const k = String(gameId || "default");
    if (!_playersByGame.has(k)) {
        _playersByGame.set(k, [{ id: "white" }, { id: "black" }]);
    }
    return _playersByGame.get(k);
}

function _updateCastling(gameId, obs) {
    if (!_castlingByGame.has(gameId)) {
        _castlingByGame.set(gameId, {
            white: { kingSide: true, queenSide: true },
            black: { kingSide: true, queenSide: true }
        });
    }
    const cr = _castlingByGame.get(gameId);
    const vis = new Set(Array.isArray(obs.visibleSquares) ? obs.visibleSquares : []);
    const b = obs.board || {};
    const chk = (sq, owner, type) => {
        if (!vis.has(sq)) return true;
        const p = b[sq];
        return Boolean(p && p.ownerId === owner && p.type === type);
    };
    if (!chk("e1", "white", "king")) { cr.white.kingSide = false; cr.white.queenSide = false; }
    else {
        if (!chk("h1", "white", "rook")) cr.white.kingSide = false;
        if (!chk("a1", "white", "rook")) cr.white.queenSide = false;
    }
    if (!chk("e8", "black", "king")) { cr.black.kingSide = false; cr.black.queenSide = false; }
    else {
        if (!chk("h8", "black", "rook")) cr.black.kingSide = false;
        if (!chk("a8", "black", "rook")) cr.black.queenSide = false;
    }
    return {
        white: { kingSide: cr.white.kingSide, queenSide: cr.white.queenSide },
        black: { kingSide: cr.black.kingSide, queenSide: cr.black.queenSide }
    };
}

function _inferOwnMove(prevObs, currObs, me, prevLegal) {
    if (!prevObs || !currObs || !Array.isArray(prevLegal) || !prevLegal.length) return null;
    const mapOwn = (o) => {
        const m = new Map();
        const b = o.board || {};
        for (const sq of Object.keys(b)) {
            const p = b[sq];
            if (p && p.ownerId === me) m.set(sq, p.type);
        }
        return m;
    };
    const pMap = mapOwn(prevObs);
    const cMap = mapOwn(currObs);
    const arrived = [];
    const vacated = [];
    for (const [sq, type] of cMap) {
        if (pMap.get(sq) !== type) arrived.push({ sq, type });
    }
    for (const [sq, type] of pMap) {
        if (cMap.get(sq) !== type) vacated.push({ sq, type });
    }
    if (!arrived.length || !vacated.length) return null;
    // Handle castling explicitly when king and rook both move.
    const kFrom = me === "white" ? "e1" : "e8";
    const kToKS = me === "white" ? "g1" : "g8";
    const kToQS = me === "white" ? "c1" : "c8";
    if (vacated.some((v) => v.sq === kFrom && v.type === "king")) {
        if (arrived.some((a) => a.sq === kToKS && a.type === "king")) {
            const ks = prevLegal.find((a) => a.from === kFrom && a.to === kToKS);
            if (ks) return ks;
        }
        if (arrived.some((a) => a.sq === kToQS && a.type === "king")) {
            const qs = prevLegal.find((a) => a.from === kFrom && a.to === kToQS);
            if (qs) return qs;
        }
    }
    const candidates = prevLegal.filter((act) => {
        if (!vacated.some((v) => v.sq === act.from)) return false;
        const arr = arrived.find((a) => a.sq === act.to);
        if (!arr) return false;
        const fromType = pMap.get(act.from);
        if (act.payload && act.payload.promote) return String(act.payload.promote).toLowerCase() === arr.type;
        return fromType === arr.type;
    });
    return candidates.length === 1 ? candidates[0] : (candidates[0] || null);
}

function _actToUci(a) {
    if (!a || !a.from || !a.to) return "";
    const rawP = (a.payload && a.payload.promote) || a.promote || a.promotion || "";
    const p = rawP ? String(rawP)[0].toLowerCase() : "";
    return a.from + a.to + p;
}

self.onmessage = async (ev) => {
    const d = ev.data;
    if (!d || typeof d !== "object") return;
    if (d.type === "fow_uci_res") {
        const fn = _uciPending.get(d.id);
        if (fn) fn(d.lines || null);
        return;
    }
    if (d.type === "fow_init") {
        try {
            const fogMod = await __req(${JSON.stringify(bundle.fogChessUrl)});
            const agentMod = await __req(${JSON.stringify(bundle.agentUrl)});
            const ebMod = await __req(${JSON.stringify(bundle.exactBeliefUrl)});
            FogChess = fogMod.FogChess || fogMod.default;
            ChessObscuroAgent = agentMod.ChessObscuroAgent;
            getExactBelief = ebMod.getExactBelief;
            _getLeafEvalStats = typeof agentMod.getLeafEvalStats === "function" ? agentMod.getLeafEvalStats : null;
            _resetLeafEvalStats = typeof agentMod.resetLeafEvalStats === "function" ? agentMod.resetLeafEvalStats : null;
            try {
                const sfBridgeMod = await __req(${JSON.stringify(OBSCURO_STOCKFISH_VIRTUAL)});
                _getBridgeStats = typeof sfBridgeMod.getBridgeStats === "function" ? sfBridgeMod.getBridgeStats : null;
                _resetBridgeStats = typeof sfBridgeMod.resetBridgeStats === "function" ? sfBridgeMod.resetBridgeStats : null;
            } catch (_) {}
            _fogModKeys = Object.keys(fogMod || {});
            _fogKeys = Object.keys(FogChess || {});
            _ebModKeys = Object.keys(ebMod || {});
            try {
                const EB = ebMod.ExactBelief;
                const ebProto = EB && EB.prototype;
                const flipRankSq = (sq) => {
                    if (!sq || sq.length < 2) return sq;
                    const r = parseInt(sq[1], 10);
                    return (r >= 1 && r <= 8) ? (sq[0] + String(9 - r)) : sq;
                };
                const makeTest = () => {
                    const t = new EB("white");
                    t.exact = true;
                    t._input({ kind: "start" });
                    return t;
                };
                if (EB && ebProto && typeof ebProto.commitOurMove === "function") {
                    const tRaw = makeTest();
                    const parLen = (tRaw._par && tRaw._par.length) ? tRaw._par.length : 128;
                    const par0 = new Int8Array(parLen);
                    if (tRaw.P && tRaw.P.n > 0) tRaw.P.read(0, par0);
                    let seenM = null;
                    const origApply = ebProto._applyOurMove;
                    tRaw._applyOurMove = function(m) {
                        seenM = Object.assign({}, m);
                        return origApply.call(this, m);
                    };
                    let rawErr = "";
                    try {
                        tRaw.commitOurMove({ type: "move", from: "d2", to: "d4", isDoublePush: true });
                    } catch (e) {
                        rawErr = e && e.message ? e.message : String(e);
                    }
                    const rawSize = tRaw.P ? tRaw.P.n : 0;
                    if (rawSize > 0) {
                        console.log("[Obscuro selfTest] " + JSON.stringify({
                            ok: true,
                            parLen,
                            rawSize,
                            rawExact: tRaw.exact,
                            mySign: tRaw.mySign,
                            seenM,
                            moverAtSeenF: seenM ? par0[seenM.f] : null,
                            chessDial: agentMod.CHESS_DIAL || null,
                            analysisDefaults: agentMod.ANALYSIS_DEFAULTS?.strategy || null
                        }));
                    } else {
                        // Check if sqToIdx uses inverted rank indexing (a8=0 vs a1=0) and auto-fix ONLY if verified.
                        let autoFixed = false;
                        const tFlip = makeTest();
                        let flipM = null;
                        tFlip._applyOurMove = function(m) {
                            flipM = Object.assign({}, m);
                            return origApply.call(this, m);
                        };
                        let flipErr = "";
                        try {
                            tFlip.commitOurMove({ type: "move", from: flipRankSq("d2"), to: flipRankSq("d4"), isDoublePush: true });
                        } catch (fe) {
                            flipErr = fe && fe.message ? fe.message : String(fe);
                        }
                        const flipSize = tFlip.P ? tFlip.P.n : 0;
                        let flipCheckOk = false;
                        if (flipSize === 1 && flipM) {
                            const parAfter = new Int8Array((tFlip._par && tFlip._par.length) ? tFlip._par.length : parLen);
                            tFlip.P.read(0, parAfter);
                            flipCheckOk = (par0[flipM.f] === 1 && parAfter[flipM.f] === 0 && parAfter[flipM.t] === 1);
                        }
                        if (flipCheckOk) {
                            const origCommit = ebProto.commitOurMove;
                            ebProto.commitOurMove = function(action) {
                                if (!action || !action.from) return origCommit.call(this, action);
                                const patched = Object.assign({}, action, {
                                    from: flipRankSq(action.from),
                                    to: flipRankSq(action.to),
                                    capturedSquare: action.capturedSquare ? flipRankSq(action.capturedSquare) : action.capturedSquare
                                });
                                return origCommit.call(this, patched);
                            };
                            autoFixed = true;
                        }
                        const modSrc = String(__modFactories[${JSON.stringify(bundle.exactBeliefUrl)}] || "");
                        const grab = (needle, span = 420) => {
                            const idx = modSrc.indexOf(needle);
                            return idx >= 0 ? modSrc.slice(Math.max(0, idx - 40), idx + span) : "";
                        };
                        console.warn("[Obscuro selfTest] " + JSON.stringify({
                            autoFixed,
                            parLen,
                            rawErr,
                            flipErr,
                            rawSize,
                            rawExact: tRaw.exact,
                            flipSize,
                            flipCheckOk,
                            mySign: tRaw.mySign,
                            seenM,
                            moverAtSeenF: seenM ? par0[seenM.f] : null,
                            par11_d2: par0[11],
                            par27_d4: par0[27],
                            par35_d5: par0[35],
                            par51_d7: par0[51],
                            sqToIdxSrc: grab("function sqToIdx", 260),
                            hashIdxSrc: grab("class HashIndex", 460),
                            applyMoveSrc: grab("function applyMoveInto", 600),
                            trimSrc: grab("trim(", 360),
                            normSrc: grab("normalize(", 300)
                        }));
                    }
                }
            } catch (stEx) {
                console.warn("[Obscuro selfTest throw] " + (stEx && stEx.stack ? stEx.stack : stEx));
            }
            // Track moves already committed automatically inside ObscuroAgent.chooseAction()
            // so fow_step never double-commits (double-committing killed ExactBelief on Turn 2).
            try {
                const ebProto2 = ebMod.ExactBelief && ebMod.ExactBelief.prototype;
                if (ebProto2 && typeof ebProto2.commitOurMove === "function" && !ebProto2.commitOurMove.__fowDedup) {
                    const origCommitOurMove = ebProto2.commitOurMove;
                    const wrappedCommitOurMove = function(action) {
                        const uci = _actToUci(action);
                        if (_inChooseTurn != null) {
                            let snap = null;
                            try {
                                const P = this.P;
                                const stride = (this._par && this._par.length) ? this._par.length : 66;
                                if (this.exact && P && P.n > 0 && P.n <= 200000 && P.buf && P.w && P.h) {
                                    snap = {
                                        StoreCtor: P.constructor,
                                        n: P.n,
                                        buf: P.buf.slice(0, P.n * stride),
                                        w: P.w.slice(0, P.n),
                                        h: P.h.slice(0, P.n),
                                        exact: this.exact,
                                        sampled: this.sampled,
                                        histCopy: Array.isArray(this._history) ? this._history.slice() : null
                                    };
                                }
                            } catch (_) {}
                            this._fowAutoCommit = { turn: _inChooseTurn, uci, snap };
                        }
                        return origCommitOurMove.call(this, action);
                    };
                    wrappedCommitOurMove.__fowDedup = true;
                    ebProto2.commitOurMove = wrappedCommitOurMove;
                }
                // Log the exact failure cause if ExactBelief._advanceOpponent drops P from >0 to 0
                // (does NOT alter behavior — strictly diagnostic so we never guess).
                if (ebProto2 && typeof ebProto2._advanceOpponent === "function" && !ebProto2._advanceOpponent.__fowDiag) {
                    const origAdv = ebProto2._advanceOpponent;
                    const diagAdv = function(ctx, t0) {
                        const preP = this.P;
                        const preN = preP ? (preP.n || 0) : 0;
                        const stride = (this._par && this._par.length) ? this._par.length : 66;
                        const sampleCnt = Math.min(preN, 400);
                        let snapSample = null;
                        if (preP && sampleCnt > 0 && preP.buf) {
                            snapSample = preP.buf.slice(0, sampleCnt * stride);
                        }
                        const ret = origAdv.call(this, ctx, t0);
                        const postN = this.P ? (this.P.n || 0) : 0;
                        if (preN > 0 && postN === 0 && snapSample && !self.__loggedAdvZero) {
                            self.__loggedAdvZero = true;
                            try {
                                const sqName = (i) => String.fromCharCode(97 + (i & 7)) + String((i >> 3) + 1);
                                const obsArr = ctx.obsArr;
                                const vis = ctx.vis;
                                let minBad = 99, bestBadList = [], bestIdx = -1;
                                let badSqHist = {};
                                let myDiffs = 0, visDiffs = 0;
                                const visCountBy = {};
                                for (let k = 0; k < sampleCnt; k++) {
                                    const off = k * stride;
                                    const bads = [];
                                    for (let i = 0; i < 64; i++) {
                                        const c = snapSample[off + i];
                                        const o = obsArr[i];
                                        let ok = true;
                                        if (vis[i]) ok = (c === o);
                                        else if (c !== 0 && (c > 0) === (this.mySign > 0)) ok = (c === o);
                                        else ok = (o === 0 || (o > 0) !== (this.mySign > 0));
                                        if (!ok) {
                                            bads.push(sqName(i) + ":" + c + "->" + o + (vis[i] ? "V" : "H"));
                                            const bk = sqName(i) + ":" + c + "->" + o;
                                            badSqHist[bk] = (badSqHist[bk] || 0) + 1;
                                            if (vis[i]) visDiffs++; else myDiffs++;
                                        }
                                    }
                                    if (bads.length < minBad) {
                                        minBad = bads.length;
                                        bestBadList = bads.slice(0, 10);
                                        bestIdx = k;
                                    }
                                }
                                const topBadSqs = Object.entries(badSqHist)
                                    .sort((a, b) => b[1] - a[1])
                                    .slice(0, 10);
                                // Check whether the closest sampled parents even had a pseudo-legal move landing on
                                // the single missing square (distinguishes sampling loss vs visibility mismatch).
                                let movesToBad = 0;
                                let extraVisSample = null;
                                let missVisSample = null;
                                if (minBad === 1 && bestIdx >= 0 && typeof ebMod.genFogMoves === "function") {
                                    const par = snapSample.subarray(bestIdx * stride, (bestIdx + 1) * stride);
                                    const targetStr = bestBadList[0].split(":")[0];
                                    const targetIdx = (targetStr.charCodeAt(1) - 49) * 8 + (targetStr.charCodeAt(0) - 97);
                                    const oppSign = -this.mySign;
                                    const mvs = ebMod.genFogMoves(par, oppSign) || [];
                                    for (const m of mvs) {
                                        if (m.t === targetIdx) {
                                            movesToBad++;
                                            if (!extraVisSample) {
                                                // Compute visibility difference for this candidate move on a scratch board.
                                                const ch = par.slice();
                                                const mv = ch[m.f];
                                                ch[m.t] = m.promo ? m.promo * oppSign : mv;
                                                ch[m.f] = 0;
                                                if (m.ep >= 0) ch[m.ep] = 0;
                                                const ex = [], ms = [];
                                                const myVis = new Uint8Array(64);
                                                const mark = (sq) => { if (sq >= 0 && sq < 64) myVis[sq] = 1; };
                                                const pDr = this.mySign > 0 ? 1 : -1;
                                                const pStart = this.mySign > 0 ? 1 : 6;
                                                const ND = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
                                                const KD = [[0,1],[0,-1],[1,0],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]];
                                                const RD = [[0,1],[0,-1],[1,0],[-1,0]];
                                                const BD = [[1,1],[1,-1],[-1,1],[-1,-1]];
                                                for (let i = 0; i < 64; i++) {
                                                    const pc = ch[i];
                                                    if (!pc || (pc > 0) !== (this.mySign > 0)) continue;
                                                    mark(i);
                                                    const f = i & 7, r = i >> 3, tp = Math.abs(pc);
                                                    if (tp === 1) {
                                                        const r1 = r + pDr;
                                                        if (r1 >= 0 && r1 < 8) {
                                                            if (f > 0) mark(r1 * 8 + f - 1);
                                                            if (f < 7) mark(r1 * 8 + f + 1);
                                                            const one = r1 * 8 + f;
                                                            if (!ch[one]) {
                                                                mark(one);
                                                                if (r === pStart) {
                                                                    const two = (r + 2 * pDr) * 8 + f;
                                                                    if (!ch[two]) mark(two);
                                                                }
                                                            }
                                                        }
                                                    } else if (tp === 2 || tp === 6) {
                                                        for (const [df, dr] of (tp === 2 ? ND : KD)) {
                                                            const nf = f + df, nr = r + dr;
                                                            if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) mark(nr * 8 + nf);
                                                        }
                                                    } else {
                                                        const dirs = tp === 4 ? RD : (tp === 3 ? BD : RD.concat(BD));
                                                        for (const [df, dr] of dirs) {
                                                            let nf = f + df, nr = r + dr;
                                                            while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
                                                                const sq = nr * 8 + nf;
                                                                mark(sq);
                                                                if (ch[sq]) break;
                                                                nf += df; nr += dr;
                                                            }
                                                        }
                                                    }
                                                }
                                                for (let i = 0; i < 64; i++) {
                                                    if (vis[i] && !myVis[i]) ex.push(sqName(i));
                                                    if (!vis[i] && myVis[i]) ms.push(sqName(i));
                                                }
                                                extraVisSample = ex;
                                                missVisSample = ms;
                                            }
                                        }
                                    }
                                }
                                console.warn("[Obscuro advZero] " + JSON.stringify({
                                    turn: this._lastTurnKey,
                                    aiColor: this.aiColor,
                                    preN,
                                    sampled: this.sampled,
                                    approx: this.approx,
                                    sweeps: this._sweeps,
                                    rebuilds: this.rebuilds,
                                    minBad,
                                    bestIdx,
                                    bestBadList,
                                    movesToBad,
                                    extraVisSample,
                                    missVisSample,
                                    visDiffs,
                                    myDiffs,
                                    topBadSqs,
                                    sampleChecked: sampleCnt,
                                    obsVis: Array.from(vis).reduce((a, b) => a + b, 0)
                                }));
                            } catch (dx) {
                                console.warn("[Obscuro advZero err] " + String(dx));
                            }
                        }
                        return ret;
                    };
                    diagAdv.__fowDiag = true;
                    ebProto2._advanceOpponent = diagAdv;
                }
                // Cap _rebuild() so a lost sampled P never blocks the worker for 20+ seconds
                // and triggers [Obscuro watchdog] double-sends (observed on live M15: 18.9s-22s).
                if (ebProto2 && typeof ebProto2._rebuild === "function" && !ebProto2._rebuild.__fowBounded) {
                    const origRebuild = ebProto2._rebuild;
                    const boundedRebuild = function() {
                        if (!Array.isArray(this._history) || !this._history.length) return false;
                        const tStart = Date.now();
                        this.rebuilds++;
                        this.sampled = false;
                        for (let i = 0; i < this._history.length; i++) {
                            if (Date.now() - tStart > 6000) return false;
                            this._apply(this._history[i], Date.now());
                            if (!this.P || this.P.n === 0) return false;
                        }
                        return Boolean(this.P && this.P.n > 0);
                    };
                    boundedRebuild.__fowBounded = true;
                    boundedRebuild.__orig = origRebuild;
                    ebProto2._rebuild = boundedRebuild;
                }
            } catch (_) {}
            _agent = new ChessObscuroAgent();
            self.postMessage({ type: "ready" });
        } catch (err) {
            self.postMessage({ type: "error", message: _fmtFowErr(err) });
        }
        return;
    }
    if (d.type === "fow_reset") {
        _playersByGame.clear();
        _lastActionByGame.clear();
        _lastObsByGame.clear();
        _castlingByGame.clear();
        _preTurnSnapByGame.clear();
        _lastEbOverheadByGame.clear();
        self.__loggedAdvZero = false;
        self.__loggedEmptyBelief = false;
        self.__loggedTurn1 = false;
        self.__loggedFirstCommit = false;
        return;
    }
    if (d.type === "fow_step") {
        try {
            if (!FogChess || !_agent) throw new Error("Obscuro FoW not initialized");
            const gameId = String(d.gameId || "default");
            const players = _getPlayers(gameId);
            const rawGs = (d.observation && d.observation.gameSpecific) || {};
            const obsBase = Object.assign({}, d.observation, { players });
            const crBefore = _castlingByGame.has(gameId) ? _cloneCr(_castlingByGame.get(gameId)) : null;
            let castlingRights = _updateCastling(gameId, obsBase);
            let obs = Object.assign({}, obsBase, {
                gameSpecific: Object.assign({}, rawGs, { castlingRights })
            });
            const me = obs.activePlayers[0];
            if (d.sfDepth != null && !(obs.gameSpecific && obs.gameSpecific.aiTimeMs > 0)) {
                _agent.opts.sfDepth = Math.max(1, Math.min(8, Number(d.sfDepth) || 4));
            } else {
                delete _agent.opts.sfDepth;
            }
            // Commit our actual prior move (auto or manual) so ExactBelief stays synced every turn.
            const prevAction = _lastActionByGame.get(gameId);
            const prevObs = _lastObsByGame.get(gameId);
            let settledRetry = false;
            let committed = "";
            let commitErr = "";
            let commitHasFn = typeof FogChess.onActionCommitted === "function";
            let ebBeforeCommit = null;
            let ebAfterCommit = null;
            if (prevObs) {
                try {
                    const ebPre = getExactBelief(prevObs, me);
                    ebBeforeCommit = ebPre ? { size: ebPre.size, exact: ebPre.exact, firstTurnDone: ebPre.firstTurnDone, lastKey: ebPre._lastTurnKey } : null;
                } catch (_) {}
                const prevLegal = FogChess.getLegalActions(prevObs, me) || [];
                let matchAct = null;
                if (d.committedUci) {
                    matchAct = prevLegal.find((a) => _actToUci(a) === d.committedUci) || null;
                }
                if (!matchAct && obs.turnNumber > prevObs.turnNumber) {
                    matchAct = _inferOwnMove(prevObs, obs, me, prevLegal);
                }
                if (!matchAct && prevAction && d.autoCommitPrev) {
                    matchAct = prevAction;
                }
                let autoCommit = null;
                try {
                    const ebChk = getExactBelief(prevObs, me);
                    if (ebChk && ebChk._fowAutoCommit && ebChk._fowAutoCommit.turn === prevObs.turnNumber) {
                        autoCommit = ebChk._fowAutoCommit;
                        ebChk._fowAutoCommit = null;
                    }
                } catch (_) {}
                const isSameTurnReentry = Boolean(prevObs.turnNumber === obs.turnNumber);
                if (isSameTurnReentry) {
                    // Never roll back or re-run chooseAction on a duplicate/flicker frame for the same turnNumber
                    // (e.g. Game 1 M16 replacing winning e4f2, or Game 2 M2 replacing played e4d5 with d2d4 and killing M3).
                    // Real manual overrides are detected cleanly on the next turn (obs.turnNumber > prevObs.turnNumber).
                    if (autoCommit) {
                        try {
                            const ebKeep = getExactBelief(prevObs, me);
                            if (ebKeep) ebKeep._fowAutoCommit = autoCommit;
                        } catch (_) {}
                    }
                    // If our own pieces have NOT moved yet AND enemy/fog state changed (e.g. live M14
                    // pcs:13->12 where Chess.com emitted the turn before finishing White's move off g5),
                    // roll ExactBelief back to the pre-turn snapshot and re-evaluate cleanly instead of
                    // locking in the stale frame and killing P on the next turn.
                    const unplayedSameTurn = Boolean(autoCommit && autoCommit.uci && _ownSig(prevObs, me) === _ownSig(obs, me));
                    const contentChanged = unplayedSameTurn && (_obsContentKey(prevObs) !== _obsContentKey(obs));
                    const preTurn = _preTurnSnapByGame.get(gameId);
                    if (unplayedSameTurn && contentChanged && preTurn && preTurn.turn === obs.turnNumber && preTurn.retries < 2 && preTurn.ebSnap) {
                        let restoredOk = false;
                        try {
                            const ebRoll = getExactBelief(obs, me);
                            restoredOk = _restoreEb(ebRoll, preTurn.ebSnap);
                        } catch (_) {}
                        if (restoredOk) {
                            preTurn.retries++;
                            if (preTurn.crBefore) _castlingByGame.set(gameId, _cloneCr(preTurn.crBefore));
                            else _castlingByGame.delete(gameId);
                            castlingRights = _updateCastling(gameId, obsBase);
                            obs = Object.assign({}, obsBase, {
                                gameSpecific: Object.assign({}, rawGs, { castlingRights })
                            });
                            settledRetry = true;
                            committed = "(retry-settle)";
                            try {
                                console.warn("[Obscuro retry-settle] " + JSON.stringify({
                                    turn: obs.turnNumber,
                                    retry: preTurn.retries,
                                    prevVis: Array.isArray(prevObs.visibleSquares) ? prevObs.visibleSquares.length : 0,
                                    prevPcs: Object.keys(prevObs.board || {}).length,
                                    vis: Array.isArray(obs.visibleSquares) ? obs.visibleSquares.length : 0,
                                    pcs: Object.keys(obs.board || {}).length
                                }));
                            } catch (_) {}
                        }
                    }
                    if (!settledRetry) {
                        try {
                            console.warn("[Obscuro ignore] " + JSON.stringify({
                                reason: unplayedSameTurn ? "same_turn_replay" : "same_turn_reentry",
                                turn: obs.turnNumber,
                                prevTurn: prevObs.turnNumber,
                                autoCommitUci: autoCommit ? autoCommit.uci : "",
                                vis: Array.isArray(obs.visibleSquares) ? obs.visibleSquares.length : 0,
                                pcs: Object.keys(obs.board || {}).length
                            }));
                        } catch (_) {}
                        self.postMessage({
                            type: "fow_result",
                            reqId: d.reqId,
                            result: unplayedSameTurn
                                ? { bestMove: autoCommit.uci, beliefSize: 0, beliefExact: false, ignoreStale: true, replayAuto: true }
                                : { bestMove: null, beliefSize: 0, beliefExact: false, ignoreStale: true }
                        });
                        return;
                    }
                }
                if (settledRetry) {
                    // Already rolled back to end of prevTurn; skip commit logic for the discarded stale frame.
                } else
                if (autoCommit && (!matchAct || _actToUci(matchAct) === autoCommit.uci)) {
                    // Already committed inside chooseAction() — do NOT double-commit!
                    committed = autoCommit.uci + "(auto)";
                    ebAfterCommit = ebBeforeCommit;
                } else {
                    if (autoCommit && autoCommit.snap && matchAct) {
                        // User manually played a different move than Obscuro's suggestion: restore pre-commit belief before committing actual move.
                        try {
                            const ebFix = getExactBelief(prevObs, me);
                            const sn = autoCommit.snap;
                            const restored = new sn.StoreCtor(Math.max(1, sn.n));
                            restored.buf.set(sn.buf);
                            restored.w.set(sn.w);
                            restored.h.set(sn.h);
                            restored.n = sn.n;
                            ebFix.P = restored;
                            ebFix.exact = sn.exact;
                            ebFix.sampled = sn.sampled;
                            if (Array.isArray(sn.histCopy)) ebFix._history = sn.histCopy.slice();
                        } catch (_) {}
                    }
                    if (matchAct) {
                        committed = _actToUci(matchAct);
                        if (!self.__loggedFirstCommit) {
                            self.__loggedFirstCommit = true;
                            try { console.log("[Obscuro commit] " + JSON.stringify({ me, prevTurn: prevObs.turnNumber, nextTurn: obs.turnNumber, matchAct, ebBeforeCommit })); } catch (_) {}
                        }
                        if (commitHasFn) {
                            try {
                                FogChess.onActionCommitted(prevObs, me, matchAct);
                            } catch (cmEx) {
                                commitErr = cmEx && cmEx.stack ? String(cmEx.stack).slice(0, 260) : (cmEx && cmEx.message ? cmEx.message : String(cmEx));
                                try { console.error("[Obscuro onActionCommitted throw] " + commitErr); } catch (_) {}
                            }
                        }
                        try {
                            const ebPost = getExactBelief(prevObs, me);
                            ebAfterCommit = ebPost ? { size: ebPost.size, exact: ebPost.exact, firstTurnDone: ebPost.firstTurnDone, lastKey: ebPost._lastTurnKey } : null;
                        } catch (_) {}
                    }
                }
            }
            // Never poison ExactBelief.beginTurn() with an unfogged board on turn 1.
            if (obs.turnNumber === 1 && Array.isArray(obs.visibleSquares) && obs.visibleSquares.length >= 60 && Object.keys(obs.board || {}).length >= 30) {
                self.postMessage({ type: "fow_result", reqId: d.reqId, result: { bestMove: null, beliefSize: 0, beliefExact: false, waitingForFog: true } });
                return;
            }
            const legal = FogChess.getLegalActions(obs, me);
            if (!legal || !legal.length) {
                self.postMessage({ type: "fow_result", reqId: d.reqId, result: { bestMove: null, beliefSize: 0, beliefExact: false, committed } });
                return;
            }
            let ebPreTurn = null;
            try { ebPreTurn = getExactBelief(obs, me); } catch (_) {}
            if (!settledRetry) {
                try {
                    const ebSnap = _snapshotEb(ebPreTurn);
                    if (ebSnap) {
                        _preTurnSnapByGame.set(gameId, { turn: obs.turnNumber, ebSnap, crBefore, retries: 0 });
                    } else {
                        _preTurnSnapByGame.delete(gameId);
                    }
                } catch (_) {
                    _preTurnSnapByGame.delete(gameId);
                }
            }
            // Smart Adaptive timeBudgetMs when UI Time Budget is 0 (Auto): fast on known/forced turns,
            // deeper on wide uncertain middlegames, and subtract prior-turn ExactBelief CPU overhead
            // so M15-M30 (|P|=500k-983k, ~4.4s belief time) never double-stack to 8.7s/move.
            let usedBudgetMs = obs.gameSpecific?.obscuro?.timeBudgetMs ?? 0;
            if (obs.gameSpecific && obs.gameSpecific.obscuro && usedBudgetMs === 0) {
                const preSize = ebPreTurn ? (ebPreTurn.size || 0) : 0;
                const preExact = Boolean(ebPreTurn && ebPreTurn.exact);
                let autoMs = 4200;
                if (legal.length <= 2) autoMs = 500;
                else if (obs.turnNumber === 1) autoMs = me === "white" ? 1800 : 2400;
                else if (preExact && preSize >= 1 && preSize <= 2) autoMs = 1800;
                else if (preExact && preSize <= 25) autoMs = 2400;
                else if (preExact && preSize <= 200) autoMs = 3200;
                const prevOver = _lastEbOverheadByGame.get(gameId) || 0;
                if (autoMs > 1500 && prevOver > 400) {
                    autoMs = Math.max(1500, autoMs - Math.min(2700, prevOver));
                }
                usedBudgetMs = autoMs;
                obs.gameSpecific.obscuro.timeBudgetMs = autoMs;
            }
            if (_resetLeafEvalStats) try { _resetLeafEvalStats(); } catch (_) {}
            if (_resetBridgeStats) try { _resetBridgeStats(); } catch (_) {}
            const _tChoose0 = Date.now();
            _inChooseTurn = obs.turnNumber;
            let chosen = null;
            try {
                chosen = await _agent.chooseAction(obs, legal);
            } finally {
                _inChooseTurn = null;
            }
            const _chooseMs = Date.now() - _tChoose0;
            if (usedBudgetMs > 0) {
                _lastEbOverheadByGame.set(gameId, Math.max(0, _chooseMs - usedBudgetMs));
            }
            const leafStats = _getLeafEvalStats ? (() => { try { return _getLeafEvalStats(); } catch (_) { return null; } })() : null;
            const bridgeStats = _getBridgeStats ? (() => { try { return _getBridgeStats(); } catch (_) { return null; } })() : null;
            _lastObsByGame.set(gameId, obs);
            _lastActionByGame.set(gameId, chosen || null);
            const bestMove = _actToUci(chosen);
            let beliefSize = 0, beliefExact = false, beliefApprox = false, beliefSampled = false, beliefErr = "";
            try {
                const eb = getExactBelief(obs, me);
                beliefSize = eb ? (eb.size || 0) : 0;
                beliefExact = Boolean(eb && eb.exact);
                beliefApprox = Boolean(eb && eb.approx);
                beliefSampled = Boolean(eb && eb.sampled);
                if (!self.__loggedTurn1 && obs.turnNumber === 1) {
                    self.__loggedTurn1 = true;
                    try {
                        console.log("[Obscuro turn1] " + JSON.stringify({
                            me,
                            visCount: Array.isArray(obs.visibleSquares) ? obs.visibleSquares.length : 0,
                            pieces: Object.keys(obs.board || {}).length,
                            beliefSize,
                            beliefExact,
                            beliefApprox,
                            beliefSampled
                        }));
                    } catch (_) {}
                }
                if (beliefSize === 0 && !self.__loggedEmptyBelief) {
                    self.__loggedEmptyBelief = true;
                    try {
                        const visArr = Array.isArray(obs.visibleSquares) ? obs.visibleSquares.slice().sort() : [];
                        const fcVis = (typeof FogChess.getVisibleSquares === "function")
                            ? FogChess.getVisibleSquares(obs, me)
                            : ((typeof FogChess.visibleSquares === "function") ? FogChess.visibleSquares(obs, me) : null);
                        const fcVisArr = Array.isArray(fcVis) ? fcVis.slice().sort() : (fcVis instanceof Set ? Array.from(fcVis).sort() : null);
                        const hist = eb && Array.isArray(eb._history) ? eb._history : null;
                        const lastHist = hist && hist.length ? hist[hist.length - 1] : null;
                        console.warn("[Obscuro belief=0] " + JSON.stringify({
                            turnNumber: obs.turnNumber,
                            prevTurnNumber: prevObs ? prevObs.turnNumber : null,
                            me,
                            committed,
                            commitHasFn,
                            commitErr,
                            ebBeforeCommit,
                            ebAfterCommit,
                            legalCount: legal.length,
                            visCount: visArr.length,
                            nonHomeVis: visArr.filter((sq) => me === "white" ? Number(sq[1]) >= 5 : Number(sq[1]) <= 4),
                            missingHomeVis: (function() {
                                const set = new Set(visArr);
                                const miss = [];
                                const ranks = me === "white" ? [1,2,3,4] : [5,6,7,8];
                                for (const r of ranks) for (const f of ["a","b","c","d","e","f","g","h"]) {
                                    const s = f + r;
                                    if (!set.has(s)) miss.push(s);
                                }
                                return miss;
                            })(),
                            fcVisCount: fcVisArr ? fcVisArr.length : null,
                            extraInDom: fcVisArr ? visArr.filter((s) => !fcVisArr.includes(s)) : null,
                            missingInDom: fcVisArr ? fcVisArr.filter((s) => !visArr.includes(s)) : null,
                            pieces: Object.keys(obs.board || {}).length,
                            boardSqs: Object.keys(obs.board || {}).sort().map((s) => s + ":" + obs.board[s].ownerId[0] + (obs.board[s].type === "knight" ? "n" : obs.board[s].type[0])),
                            ebState: eb ? {
                                size: eb.size,
                                exact: eb.exact,
                                approx: eb.approx,
                                sampled: eb.sampled,
                                firstTurnDone: eb.firstTurnDone,
                                lastTurnKey: eb._lastTurnKey,
                                rebuilds: eb.rebuilds,
                                lastReacqKey: eb._lastReacqKey,
                                histLen: hist ? hist.length : null,
                                lastHist: lastHist
                            } : null,
                            fogModKeys: _fogModKeys,
                            fogKeys: _fogKeys,
                            ebModKeys: _ebModKeys,
                            castling: obs.gameSpecific && obs.gameSpecific.castlingRights
                        }));
                    } catch (_) {}
                }
            } catch (ebEx) {
                beliefErr = ebEx && ebEx.message ? ebEx.message : String(ebEx);
                if (!self.__loggedEmptyBelief) {
                    self.__loggedEmptyBelief = true;
                    try { console.warn("[Obscuro belief throw] " + beliefErr); } catch (_) {}
                }
            }
            const analysis = _agent.lastAnalysis || null;
            const cands = (analysis && Array.isArray(analysis.candidates))
                ? analysis.candidates.slice(0, 5).map((c) => ({
                    uci: _actToUci(c.move || c),
                    probability: typeof c.prob === "number" ? c.prob : 0,
                    score: typeof c.cp === "number" ? c.cp : (typeof c.score === "number" ? c.score : (typeof c.value === "number" ? Number(c.value.toFixed(3)) : null))
                })).filter((c) => c.uci)
                : [];
            let ebDbg = null;
            try {
                const ebNow = getExactBelief(obs, me);
                ebDbg = ebNow ? {
                    size: ebNow.size,
                    exact: ebNow.exact,
                    approx: ebNow.approx,
                    sampled: ebNow.sampled,
                    firstTurnDone: ebNow.firstTurnDone,
                    lastKey: ebNow._lastTurnKey,
                    rebuilds: ebNow.rebuilds,
                    lastReacqKey: ebNow._lastReacqKey
                } : null;
            } catch (_) {}
            const debug = {
                turn: obs.turnNumber,
                prevTurn: prevObs ? prevObs.turnNumber : null,
                me,
                cfg: {
                    diff: obs.gameSpecific?.difficulty ?? null,
                    timeMs: obs.gameSpecific?.aiTimeMs ?? null,
                    sfDepth: _agent.opts?.sfDepth ?? null,
                    worlds: obs.gameSpecific?.obscuro?.worlds ?? null,
                    maxRounds: obs.gameSpecific?.obscuro?.maxRounds ?? null,
                    overrides: analysis?.overrides || null
                },
                commit: { uci: committed, err: commitErr, pre: ebBeforeCommit, post: ebAfterCommit },
                obs: {
                    vis: Array.isArray(obs.visibleSquares) ? obs.visibleSquares.length : 0,
                    pcs: Object.keys(obs.board || {}).length,
                    legal: legal.length,
                    cr: obs.gameSpecific?.castlingRights || null,
                    ep: obs.gameSpecific?.enPassantTarget || null
                },
                belief: ebDbg,
                beliefErr,
                analysisMode: analysis?.mode || null,
                timeBudgetMs: analysis?.timeBudgetMs ?? null,
                carried: analysis?.carried ?? null,
                pmax: analysis?.pmax ?? null,
                safe: analysis?.safe ?? null,
                margin: analysis?.margin ?? null,
                chosenRank: analysis?.chosenRank ?? null,
                totalCands: analysis?.totalCandidates ?? null,
                depth: analysis?.depth ?? null,
                leaf: leafStats,
                bridge: bridgeStats
            };
            self.postMessage({
                type: "fow_result",
                reqId: d.reqId,
                result: {
                    bestMove,
                    committed,
                    beliefSize,
                    beliefExact,
                    beliefApprox,
                    beliefSampled,
                    candidates: cands,
                    value: analysis && typeof analysis.value === "number" ? analysis.value : null,
                    leafStats,
                    debug
                }
            });
        } catch (err) {
            self.postMessage({ type: "error", reqId: d.reqId, message: _fmtFowErr(err) });
        }
    }
};
`);

    const workerBlobUrl = URL.createObjectURL(new Blob(parts, { type: "application/javascript" }));
    blobUrls.push(workerBlobUrl);
    state._engineBlobUrls = blobUrls;
    const w = new Worker(workerBlobUrl);
    const sfBridge = createFowSfBridge(db);
    w._obscuroModel = model;
    w._obscuroDb = db;
    w._fowSfBridge = sfBridge;
    const origTerm = w.terminate.bind(w);
    w.terminate = () => {
        try { sfBridge.terminate(); } catch (_) {}
        return origTerm();
    };
    return w;
}

Object.assign(exports, {
    OBSCURO_RUNTIME_KEY,
    buildObscuroRuntimeBundle,
    createFowSfBridge,
    actionToUci,
    toObscuroObservation,
    spawnObscuroWorker
});