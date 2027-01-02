const { getEngineById } = require("./registry.js");
const { state, settings } = require("../core/state.js");
const { isCgSite, getNormalizedPath, isSafariOrWebKit, isIosDevice, isMobileDevice, isPuzzlePage, isHumanModeActive, isSilentOn, getActiveGame, detectActiveVariant, isFairyVariantContext } = require("../core/config.js");
const { isAttackedBy, fenToBoard64 } = require("../chess/board-fen.js");
const { ChessMini } = require("../chess/chess-mini.js");
const { _cgCache } = require("../chess/chessground-adapter.js");
const { isOverlayHidden } = require("../features/cosmetics-streamer.js");
const { readRawClocks } = require("../analysis/clocks.js");
const { GameHistory } = require("../features/game-history.js");
const { OpeningBook } = require("../chess/openings-book.js");
const { getTargetGradeDepth, GRADE_META, isCustomGradeOn, isBlunderGuardActive, isGradeGuarded, isMaiaLocalActive, GradeVisual, PromoVisual } = require("../visuals/grade-promo-visuals.js");
const { resetGradeTally, recordGradeInTally, PV, MultiBest } = require("../visuals/pv-multibest.js");
const { Visuals } = require("../visuals/visual-manager.js");
const { getEffectiveLocalModelId } = require("./engine-core.js");
const { EvalBar, getEvalStatusData } = require("../visuals/eval-bar.js");
const { isWasmCspError } = require("./engine-core.js");
const { openCache, readCache, writeCache, deleteCache, recordCacheMeta, isValidBinaryPayload, xhrText, xhrBinary, getBundledSfJs } = require("./cache-download.js");
const analyzeMoveFeatures = (...args) => require("../analysis/human-gradient.js").analyzeMoveFeatures(...args);
const explainMove = (...args) => require("../analysis/move-explainer.js").explainMove(...args);
const computeAutoSkillElo = (...args) => require("../analysis/human-gradient.js").computeAutoSkillElo(...args);
const smoothAutoSkillElo = (...args) => require("../analysis/human-gradient.js").smoothAutoSkillElo(...args);
const isUserTurn = (...args) => require("../analysis/dispatch.js").isUserTurn(...args);
const updateUI = (...args) => require("../ui/update-ui.js").updateUI(...args);

function evalToWinPct(evalWhite, mate, side) {
    let wWin = 50;
    if (mate !== null && mate !== undefined && mate !== 0) {
        wWin = parseInt(mate, 10) > 0 ? 99.9 : 0.1;
    } else if (evalWhite !== null && evalWhite !== undefined && !Number.isNaN(parseFloat(evalWhite))) {
        const cpW = parseFloat(evalWhite) * 100;
        wWin = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cpW)) - 1);
    }
    return side === "b" ? (100 - wWin) : wWin;
}

function computeGap12WinPct(mpv, side) {
    const p1 = mpv?.[1], p2 = mpv?.[2];
    if (!p1 || !p2) return 0;
    const w1 = evalToWinPct(p1.type === "mate" ? null : p1.whiteVal / 100, p1.type === "mate" ? p1.whiteVal : null, side);
    const w2 = evalToWinPct(p2.type === "mate" ? null : p2.whiteVal / 100, p2.type === "mate" ? p2.whiteVal : null, side);
    return Math.max(0, w1 - w2);
}

function clearGraderInitTimer() {
    if (state._graderInitTimer) {
        clearTimeout(state._graderInitTimer);
        state._graderInitTimer = null;
    }
}

function revokeGraderBlobUrls() {
    if (Array.isArray(state.graderBlobUrls)) {
        state.graderBlobUrls.forEach(u => { try { URL.revokeObjectURL(u); } catch (_) {} });
    }
    state.graderBlobUrls = [];
}

function destroyGraderEngine() {
    clearGraderInitTimer();
    state._graderGen = (state._graderGen || 0) + 1;
    if (state.graderEngine) {
        try { state.graderEngine.terminate(); } catch (_) {}
        state.graderEngine = null;
    }
    revokeGraderBlobUrls();
    state.graderReady = false;
    state.graderLoading = false;
    state.graderDownloadTxt = "";
    state.graderSearching = false;
    state.graderStopSent = false;
    state.graderAborted = false;
    state.graderActiveFen = null;
    state.graderQueue = [];
    state.graderCandQueue = [];
    state.graderActiveIsCand = false;
    state.graderMultiPV = {};
    state.graderMode = "grade";
    if (state._maiaFocusJob) {
        const mj = state._maiaFocusJob;
        state._maiaFocusJob = null;
        if (mj.resolve) try { mj.resolve(null); } catch (_) {}
    }
    GradeVisual.clear();
    state.lastGrade = null;
    state.pendingGrades = [];
}


function isLichessLobby() {
    return location.hostname.includes("lichess.org") && getNormalizedPath() === "/" && !isCgSite() && !isPuzzlePage();
}

function isGraderInScramble() {
    if (state._replayGradingActive || !settings.scrambleMode || isPuzzlePage()) return false;
    if (state.searchTrace?.isScramble) return true;
    try {
        const clk = readRawClocks(getActiveGame());
        if (!clk) return false;
        const myMs = state.playingAs === 2 ? clk.bMs : clk.wMs;
        const threshMs = Math.min(60, Math.max(1, parseInt(settings.scrambleThresholdSec, 10) || 13)) * 1000;
        return Number.isFinite(myMs) && myMs <= threshMs;
    } catch (_) {
        return false;
    }
}

function getTargetGraderModelId() {
    return state._wasmBlockedByCsp
        ? "sf19_asm"
        : ((settings.gradeEngine === "sf19_full" && (settings.moveGrading || state._replayGradingActive)) ? "sf19_full" : "sf19_lite");
}

function isMaiaFocusVerifyNeeded() {
    return Boolean(isMaiaLocalActive() && ["hyper_brilliant", "brilliant", "tal", "gambit", "traps"].includes(settings.maiaFocus));
}

function precacheGraderAssets() {
    // Avoid background WASM downloads on iOS WebKit where extra memory causes Jetsam tab-reload loops.
    if (isIosDevice() || isFairyVariantContext()) return;
    if (state._graderPrecaching || state.graderLoading || state.graderReady) return;
    if (state.engineLoadingInProgress || (settings.engineMode === "local" && state.engineStatus === "loading" && !state._lobbyStandby)) return;
    const needed = settings.moveGrading || settings.autoSkill || (settings.showMultiBest && isMaiaLocalActive()) || isMaiaFocusVerifyNeeded() || state._replayGradingActive;
    if (!needed) return;
    const graderModelId = getTargetGraderModelId();
    const sfGrader = getEngineById(graderModelId);
    state._graderPrecaching = true;
    openCache((_, db) => {
        if (!db) { state._graderPrecaching = false; return; }
        const jsCacheKey = sfGrader.format === "asmjs" ? sfGrader.cacheKey : (sfGrader.cacheKey + "_js");
        const ensureWasm = () => {
            if (sfGrader.format === "asmjs") { state._graderPrecaching = false; return; }
            readCache(db, sfGrader.cacheKey + "_wasm", (__, cachedWasm) => {
                const cwBytes = cachedWasm ? (cachedWasm instanceof Uint8Array ? cachedWasm : new Uint8Array(cachedWasm)) : null;
                if (cwBytes && isValidBinaryPayload(cwBytes, sfGrader.wasmUrl)) {
                    recordCacheMeta(db, sfGrader.cacheKey + "_wasm", cwBytes);
                    state._graderPrecaching = false;
                    return;
                }
                if (cachedWasm) deleteCache(db, sfGrader.cacheKey + "_wasm");
                xhrBinary(
                    sfGrader.wasmUrl,
                    (bytes) => { writeCache(db, sfGrader.cacheKey + "_wasm", bytes); state._graderPrecaching = false; },
                    () => { state._graderPrecaching = false; },
                    null,
                    [sfGrader.cacheKey + ".wasm"],
                    { db, cacheKey: sfGrader.cacheKey + "_wasm_dl", approxBytes: sfGrader.approxBytes || 0 }
                );
            });
        };
        if (graderModelId === "sf19_lite" && getBundledSfJs()) { ensureWasm(); return; }
        readCache(db, jsCacheKey, (__, cachedJs) => {
            if (cachedJs) { ensureWasm(); return; }
            xhrText(sfGrader.jsUrl, (js) => { writeCache(db, jsCacheKey, js); ensureWasm(); }, () => { state._graderPrecaching = false; }, null, [sfGrader.cacheKey + ".js"], { approxBytes: sfGrader.approxBytes || 0 });
        });
    });
}

function initGraderEngine() {
    if (isLichessLobby() || (isPuzzlePage() && !state._replayGradingActive) || (isFairyVariantContext() && !state._replayGradingActive)) return;
    if (!state._replayGradingActive && settings.engineMode === "local" && (state.engineLoadingInProgress || (state.engineStatus === "loading" && !state._lobbyStandby))) return;
    // Skip automatic background WASM grader on iOS to prevent WebKit Jetsam OOM reload loops (especially on Lichess).
    if (isIosDevice() && !state._replayGradingActive) return;
    if (isMobileDevice() && !state._replayGradingActive && settings.engineMode === "local") {
        const lid = settings.localModelId || "sf19_lite";
        if (lid === "maia3_79m" || lid === "maia3_23m" || lid === "sf19_full" || lid === "sf18_05") return;
    }
    const needed = settings.moveGrading || settings.autoSkill || (settings.showMultiBest && isMaiaLocalActive()) || isMaiaFocusVerifyNeeded() || state._replayGradingActive;
    if (!needed || state.graderEngine || state.graderLoading) return;
    const gGen = (state._graderGen = (state._graderGen || 0) + 1);
    const isStaleGrader = () => gGen !== state._graderGen;
    state.graderLoading = true;
    state.graderReady = false;
    state._lastGraderActivityAt = performance.now();
    const armGraderTimeout = () => {
        clearGraderInitTimer();
        state._graderInitTimer = setTimeout(() => {
            state._graderInitTimer = null;
            if (isStaleGrader() || !state.graderLoading) return;
            const idleMs = performance.now() - (state._lastGraderActivityAt || 0);
            if (idleMs < 35000) {
                armGraderTimeout();
                return;
            }
            if (state.graderEngine) {
                try { state.graderEngine.terminate(); } catch (_) {}
                state.graderEngine = null;
            }
            revokeGraderBlobUrls();
            state.graderLoading = false;
            state.graderDownloadTxt = "";
            state.graderReady = false;
            state.graderSearching = false;
            updateUI();
        }, 35000);
    };
    armGraderTimeout();
    const graderModelId = getTargetGraderModelId();
    state._activeGraderModelId = graderModelId;
    const sfGrader = getEngineById(graderModelId);
    state.graderDownloadTxt = graderModelId === "sf19_full" ? "Loading SF19 Full..." : (graderModelId === "sf19_asm" ? "Loading SF19 asm.js..." : "");

    const errHook = `
function _fmtWorkerErr(e) {
if (!e) return "Unknown worker error";
var inner = e.error || e.reason || null;
if (inner) {
    if (typeof inner === "string") return inner;
    if (inner.stack) return inner.stack;
    if (inner.message) return (inner.name ? inner.name + ": " : "") + inner.message;
    try { return JSON.stringify(inner); } catch(_) { return String(inner); }
}
if (e.message && e.message !== "Uncaught [object Object]") return e.message;
try { return JSON.stringify(e); } catch(_) { return String(e); }
}
self.addEventListener("error", function(err) {
self.postMessage("worker_err:" + _fmtWorkerErr(err));
});
self.addEventListener("unhandledrejection", function(ev) {
self.postMessage("worker_err:" + _fmtWorkerErr(ev));
});
`;

    const failGraderLoad = () => {
        if (isStaleGrader()) return;
        clearGraderInitTimer();
        state.graderLoading = false;
        state.graderDownloadTxt = "";
        state.graderReady = false;
        state.graderSearching = false;
        updateUI();
    };

    const launch = (jsCode, wasmBytes) => {
        if (isStaleGrader()) return;
        try {
            revokeGraderBlobUrls();
            if (sfGrader.format === "asmjs") {
                const workerBlobUrl = URL.createObjectURL(new Blob([errHook + "\n" + jsCode], { type: "application/javascript" }));
                state.graderBlobUrls = [workerBlobUrl];
                const w = new Worker(workerBlobUrl);
                w.onmessage = handleGraderMessage;
                w.onerror = () => {
                    clearGraderInitTimer();
                    try { w.terminate(); } catch (_) {}
                    revokeGraderBlobUrls();
                    state.graderLoading = false;
                    state.graderDownloadTxt = "";
                    state.graderReady = false;
                    state.graderSearching = false;
                    if (state.graderEngine === w) state.graderEngine = null;
                };
                state.graderEngine = w;
                w.postMessage("uci");
                return;
            }
            const wasmBlobUrl = URL.createObjectURL(new Blob([wasmBytes], { type: "application/wasm" }));
            const patchCode = `
var _wasmBlobUrl = "${wasmBlobUrl}";
var _origFetch = typeof self.fetch === "function" ? self.fetch : null;
function _xhrBlobResp(blobUrl) {
    return new Promise(function(resolve, reject) {
        try {
            var x = new XMLHttpRequest();
            x.open("GET", blobUrl, true);
            x.responseType = "arraybuffer";
            x.onload = function() {
                if ((x.status === 200 || x.status === 0) && x.response) {
                    resolve(new Response(x.response, { status: 200, headers: { "Content-Type": "application/wasm" } }));
                } else {
                    reject(new Error("Blob WASM HTTP " + x.status));
                }
            };
            x.onerror = function() { reject(new Error("Blob WASM XHR failed")); };
            x.send();
        } catch (err) { reject(err); }
    });
}
var _origXhrOpen = (typeof XMLHttpRequest === "function" && XMLHttpRequest.prototype) ? XMLHttpRequest.prototype.open : null;
if (_origXhrOpen) {
    XMLHttpRequest.prototype.open = function(method, url) {
        try {
            var uStrX = (typeof url === "string") ? url : String(url || "");
            var baseX = uStrX.split(/[?#]/)[0];
            if (baseX.slice(-5) === ".wasm" || (uStrX && uStrX.indexOf("://") === -1 && uStrX.indexOf("blob:") !== 0 && uStrX.indexOf("data:") !== 0)) {
                var nextArgs = Array.prototype.slice.call(arguments);
                nextArgs[1] = _wasmBlobUrl;
                return _origXhrOpen.apply(this, nextArgs);
            }
        } catch (_) {}
        return _origXhrOpen.apply(this, arguments);
    };
}
function _fetchWasmWithFallback(targetUrl, opts) {
    if (!_origFetch) return _xhrBlobResp(targetUrl);
    return _origFetch(targetUrl, opts).then(function(r) {
        var ct = (r && r.headers && r.headers.get) ? String(r.headers.get("content-type") || "").toLowerCase() : "";
        if (!r || !r.ok || ct.indexOf("wasm") === -1) return _xhrBlobResp(targetUrl);
        return r;
    }).catch(function() {
        return _xhrBlobResp(targetUrl);
    });
}
self.fetch = function(url, opts) {
var uStr = (typeof url === "string") ? url : (url && typeof url.url === "string" ? url.url : (url && typeof url.href === "string" ? url.href : String(url || "")));
var basePath = uStr.split(/[?#]/)[0];
var isWasmBlobTarget = (basePath.slice(-5) === ".wasm" || (uStr && uStr.indexOf("://") === -1 && uStr.indexOf("blob:") !== 0 && uStr.indexOf("data:") !== 0));
if (isWasmBlobTarget) return _fetchWasmWithFallback(_wasmBlobUrl, opts);
if (uStr.indexOf("blob:") === 0) return _fetchWasmWithFallback(uStr, opts);
if (_origFetch) return _origFetch.apply(self, arguments);
return Promise.reject(new Error("fetch unavailable"));
};
${errHook}`;
            const workerBlobUrl = URL.createObjectURL(new Blob([patchCode + "\n" + jsCode], { type: "application/javascript" }));
            state.graderBlobUrls = [wasmBlobUrl, workerBlobUrl];
            const workerSrc = isSafariOrWebKit() ? workerBlobUrl : (workerBlobUrl + "#" + encodeURIComponent(wasmBlobUrl));
            const w = new Worker(workerSrc);
            w.onmessage = handleGraderMessage;
            w.onerror = (err) => {
                clearGraderInitTimer();
                const msgTxt = err?.message || "";
                const hitCsp = isWasmCspError(msgTxt);
                if (hitCsp) state._wasmBlockedByCsp = true;
                try { w.terminate(); } catch (_) {}
                revokeGraderBlobUrls();
                state.graderLoading = false;
                state.graderDownloadTxt = "";
                state.graderReady = false;
                state.graderSearching = false;
                if (state.graderEngine === w) state.graderEngine = null;
                if (hitCsp && graderModelId !== "sf19_asm") initGraderEngine();
            };
            state.graderEngine = w;
            w.postMessage("uci");
        } catch (_) {
            clearGraderInitTimer();
            state.graderLoading = false;
            state.graderDownloadTxt = "";
            state.graderReady = false;
        }
    };

    openCache((_, db) => {
        if (isStaleGrader()) return;
        const getJs = (cb) => {
            if (isStaleGrader()) return;
            if (graderModelId === "sf19_lite") {
                const bundled = getBundledSfJs();
                if (bundled) { cb(bundled); return; }
            }
            const jsCacheKey = sfGrader.format === "asmjs" ? sfGrader.cacheKey : (sfGrader.cacheKey + "_js");
            if (db) {
                readCache(db, jsCacheKey, (__, cachedJs) => {
                    if (isStaleGrader()) return;
                    if (cachedJs) { cb(cachedJs); return; }
                    xhrText(sfGrader.jsUrl, (js) => { state._lastGraderActivityAt = performance.now(); if (!isStaleGrader()) { writeCache(db, jsCacheKey, js); cb(js); } }, failGraderLoad, null, [sfGrader.cacheKey + ".js"], { approxBytes: sfGrader.approxBytes || 0 });
                });
            } else {
                xhrText(sfGrader.jsUrl, (js) => { state._lastGraderActivityAt = performance.now(); if (!isStaleGrader()) cb(js); }, failGraderLoad, null, [sfGrader.cacheKey + ".js"], { approxBytes: sfGrader.approxBytes || 0 });
            }
        };
        const getWasm = (jsCode) => {
            if (isStaleGrader()) return;
            if (sfGrader.format === "asmjs") {
                launch(jsCode, null);
                return;
            }
            if (db) {
                readCache(db, sfGrader.cacheKey + "_wasm", (__, cachedWasm) => {
                    if (isStaleGrader()) return;
                    const cwBytes = cachedWasm ? (cachedWasm instanceof Uint8Array ? cachedWasm : new Uint8Array(cachedWasm)) : null;
                    if (cwBytes && isValidBinaryPayload(cwBytes, sfGrader.wasmUrl)) {
                        recordCacheMeta(db, sfGrader.cacheKey + "_wasm", cwBytes);
                        launch(jsCode, cwBytes);
                        return;
                    }
                    if (cachedWasm) deleteCache(db, sfGrader.cacheKey + "_wasm");
                    xhrBinary(
                        sfGrader.wasmUrl,
                        (bytes) => { if (isStaleGrader()) return; state._lastGraderActivityAt = performance.now(); state.graderDownloadTxt = ""; writeCache(db, sfGrader.cacheKey + "_wasm", bytes); launch(jsCode, bytes); },
                        failGraderLoad,
                        (pct) => { state._lastGraderActivityAt = performance.now(); if (!isStaleGrader()) { state.graderDownloadTxt = `${graderModelId === "sf19_full" ? "SF19 Full" : "SF19"} ${pct}%`; updateUI(); } },
                        [sfGrader.cacheKey + ".wasm"],
                        { db, cacheKey: sfGrader.cacheKey + "_wasm_dl", approxBytes: sfGrader.approxBytes || 0 }
                    );
                });
            } else {
                xhrBinary(
                    sfGrader.wasmUrl,
                    (bytes) => { if (isStaleGrader()) return; state._lastGraderActivityAt = performance.now(); state.graderDownloadTxt = ""; launch(jsCode, bytes); },
                    failGraderLoad,
                    (pct) => { state._lastGraderActivityAt = performance.now(); if (!isStaleGrader()) { state.graderDownloadTxt = `${graderModelId === "sf19_full" ? "SF19 Full" : "SF19"} ${pct}%`; updateUI(); } },
                    [sfGrader.cacheKey + ".wasm"],
                    { approxBytes: sfGrader.approxBytes || 0 }
                );
            }
        };
        getJs((js) => {
            if (!js) { failGraderLoad(); return; }
            getWasm(js);
        });
    });
}

function handleGraderMessage(e) {
    if (e?.currentTarget && state.graderEngine && state.graderEngine !== e.currentTarget) return;
    const msg = typeof e.data === "string" ? e.data : null;
    if (!msg || !state.graderEngine) return;
    if (msg.startsWith("worker_err:")) {
        clearGraderInitTimer();
        const errTxt = msg.substring(11);
        const hitCsp = isWasmCspError(errTxt);
        if (hitCsp) state._wasmBlockedByCsp = true;
        try { state.graderEngine.terminate(); } catch (_) {}
        revokeGraderBlobUrls();
        state.graderEngine = null;
        state.graderLoading = false;
        state.graderDownloadTxt = "";
        state.graderReady = false;
        state.graderSearching = false;
        if (hitCsp && state._activeGraderModelId !== "sf19_asm") initGraderEngine();
        return;
    }

    if (msg === "uciok") {
        const hashVal = (isMobileDevice() || isSafariOrWebKit()) ? 16 : (state._activeGraderModelId === "sf19_full" ? 128 : 64);
        [
            `setoption name Hash value ${hashVal}`,
            "setoption name Move Overhead value 10",
            "setoption name Skill Level value 20",
            "setoption name UCI_LimitStrength value false",
            "setoption name UCI_ShowWDL value false",
            "setoption name MultiPV value 2",
            "isready"
        ].forEach(c => state.graderEngine?.postMessage(c));
        return;
    }
    if (msg === "readyok") {
        clearGraderInitTimer();
        state.graderLoading = false;
        state.graderDownloadTxt = "";
        state.graderReady = true;
        revokeGraderBlobUrls();
        const wantMaiaCand = Boolean(settings.showMultiBest && isMaiaLocalActive());
        if ((settings.moveGrading || settings.autoSkill || wantMaiaCand) && state.lastSeenFEN && !state.gradeSnapshots[state.lastSeenFEN] && !state.graderQueue.includes(state.lastSeenFEN)) {
            state.graderQueue.push(state.lastSeenFEN);
        }
        if (settings.showMultiBest && MultiBest.cands.length && MultiBest.fen === state.lastSeenFEN) {
            MultiBest.queueCandidates(MultiBest.cands, MultiBest.fen);
        }
        pumpGraderQueue();
        return;
    }
    if (state._replayGraderJob && state.graderSearching) {
        const rJob = state._replayGraderJob;
        if (msg.startsWith("info") && msg.includes("depth") && msg.includes("score") && !msg.includes("upperbound") && !msg.includes("lowerbound")) {
            const dM = msg.match(/depth (\d+)/);
            const mpvM = msg.match(/ multipv (\d+)/);
            const scM = msg.match(/score (cp|mate) (-?\d+)/);
            const pvM = msg.match(/ pv (.*)/);
            if (dM && scM) {
                const dNum = parseInt(dM[1], 10);
                const pvIdx = mpvM ? parseInt(mpvM[1], 10) : 1;
                const type = scM[1];
                const rawVal = parseInt(scM[2], 10);
                const side = (rJob.fen.split(" ")[1] || "w");
                const whiteVal = side === "b" ? -rawVal : rawVal;
                const pv = pvM ? pvM[1].trim() : "";
                rJob.mpv[pvIdx] = { depth: dNum, type, rawVal, whiteVal, move: pv ? pv.split(" ")[0] : null, pv: pv ? pv.split(" ") : [] };
            }
        } else if (msg.startsWith("bestmove")) {
            const bm = msg.split(" ")[1];
            state.graderSearching = false;
            state._replayGraderJob = null;
            if (rJob.resolve) rJob.resolve({ mpv: rJob.mpv, bm: (bm && bm !== "(none)") ? bm : null });
            pumpGraderQueue();
        }
        return;
    }
    if (state._maiaFocusJob && state.graderSearching) {
        const mJob = state._maiaFocusJob;
        if (msg.startsWith("info") && msg.includes("depth") && msg.includes("score") && !msg.includes("upperbound") && !msg.includes("lowerbound")) {
            const mpvM = msg.match(/ multipv (\d+)/);
            const pvIdx = mpvM ? parseInt(mpvM[1], 10) : 1;
            if (pvIdx === 1) {
                const scM = msg.match(/score (cp|mate) (-?\d+)/);
                if (scM) {
                    const type = scM[1];
                    const rawVal = parseInt(scM[2], 10);
                    mJob.type = type;
                    mJob.rawVal = rawVal;
                    mJob.cpMover = type === "mate" ? (rawVal > 0 ? 30000 - rawVal * 100 : -30000 - rawVal * 100) : rawVal;
                }
            }
        } else if (msg.startsWith("bestmove")) {
            const bm = msg.split(" ")[1];
            state.graderSearching = false;
            state._maiaFocusJob = null;
            let res = { type: mJob.type || "cp", rawVal: mJob.rawVal ?? 0, cpMover: mJob.cpMover ?? 0 };
            // If the candidate move delivered immediate checkmate/stalemate, SF returns bestmove (none) with no score lines.
            if (bm === "(none)" && !mJob.type && mJob.fenAfter) {
                const oppSide = (mJob.fenAfter.split(" ")[1] || "w");
                const b64M = fenToBoard64(mJob.fenAfter);
                const kIdx = b64M ? b64M.indexOf(oppSide === "w" ? "K" : "k") : -1;
                const inChk = kIdx >= 0 && isAttackedBy(b64M, kIdx, oppSide !== "w");
                if (inChk) res = { type: "mate", rawVal: 0, cpMover: -30000 };
            }
            if (mJob.resolve) mJob.resolve(res);
            pumpGraderQueue();
        }
        return;
    }
    if (state._precomputeGraderJob && state.graderSearching) {
        const gJob = state._precomputeGraderJob;
        if (msg.startsWith("info") && msg.includes("depth") && msg.includes("score") && !msg.includes("upperbound") && !msg.includes("lowerbound")) {
            const mpvM = msg.match(/ multipv (\d+)/);
            const pvIdx = mpvM ? parseInt(mpvM[1], 10) : 1;
            const scM = msg.match(/score (cp|mate) (-?\d+)/);
            const pvM = msg.match(/ pv (.*)/);
            if (scM) {
                const cp = scM[1] === "mate" ? (parseInt(scM[2], 10) > 0 ? 30000 : -30000) : parseInt(scM[2], 10);
                if (pvIdx === 1) gJob.cp1 = cp;
                else if (pvIdx === 2) gJob.cp2 = cp;
            }
            if (pvIdx === 1 && pvM) gJob.pv = pvM[1].trim().split(" ").filter(Boolean);
        } else if (msg.startsWith("bestmove")) {
            const bm = msg.split(" ")[1];
            state.graderSearching = false;
            state._precomputeGraderJob = null;
            if (gJob.resolve) gJob.resolve({ move: (bm && bm !== "(none)") ? bm : null, cp1: gJob.cp1 ?? null, cp2: gJob.cp2 ?? null, pv: gJob.pv || (bm && bm !== "(none)" ? [bm] : []) });
            pumpGraderQueue();
        }
        return;
    }
    if (msg.startsWith("info") && msg.includes("depth") && msg.includes("score") && state.graderSearching && state.graderActiveFen) {
        const depthMatch = msg.match(/depth (\d+)/);
        const scoreMatch = msg.match(/score (cp|mate) (-?\d+)/);
        const pvMatch = msg.match(/ pv (.*)/);
        const mpvMatch = msg.match(/ multipv (\d+)/);
        if (!depthMatch || !scoreMatch) return;
        const dNum = parseInt(depthMatch[1], 10);
        const type = scoreMatch[1];
        const rawVal = parseInt(scoreMatch[2], 10);
        const pvIdx = mpvMatch ? parseInt(mpvMatch[1], 10) : 1;
        const pv = pvMatch ? pvMatch[1].trim() : "";
        const isBound = msg.includes("upperbound") || msg.includes("lowerbound");
        const side = (state.graderActiveFen.split(" ")[1] || "w");
        const whiteVal = (side === "b") ? -rawVal : rawVal;

        if (!isBound) {
            state.graderMultiPV[pvIdx] = {
                depth: dNum,
                type,
                rawVal,
                whiteVal,
                pv,
                move: pv ? pv.split(" ")[0] : null
            };
            state.graderLiveDepth = Math.max(state.graderLiveDepth || 0, dNum);

            if (pvIdx === 1 && settings.moveGrading && !state.graderActiveIsCand && state.graderActiveFen === state.lastSeenFEN && dNum >= 5) {
                const nowGMs = performance.now();
                if (!state._lastGraderInfoUiAt || (nowGMs - state._lastGraderInfoUiAt) >= 120) {
                    state._lastGraderInfoUiAt = nowGMs;
                    const gEv = type === "mate" ? null : (whiteVal / 100);
                    const gM = type === "mate" ? whiteVal : null;
                    EvalBar.update(gEv, gM);
                    state.hudEvalTxt = gM !== null ? `${gM < 0 ? "-" : ""}M${Math.abs(gM)}` : `${whiteVal > 0 ? "+" : ""}${(whiteVal / 100).toFixed(2)}`;
                    state.hudStatus = getEvalStatusData(gM !== null ? gM : (whiteVal / 100), gM !== null);
                }
            }
        }

        const targetNow = settings.moveGrading ? getTargetGradeDepth() : 10;
        const isNeededActive = state.graderActiveFen === state.lastSeenFEN || state.pendingGrades.some(pg => pg.prevFen === state.graderActiveFen || pg.currFen === state.graderActiveFen);
        const nearDone = (state.graderLiveDepth || 0) >= Math.max(8, targetNow - 2) && isNeededActive && !state.graderActiveIsCand;
        const primaryBusy = state.isThinking || (state.isLocalSearching && isUserTurn(getActiveGame()));
        const scrPause = isGraderInScramble();
        const shouldYield = scrPause || (!nearDone && ((settings.gradeOrder === "afterEval" && primaryBusy) ||
            (settings.gradeOrder !== "priority" && settings.engineMode === "local" && primaryBusy)));
        if (!state.graderStopSent && state.graderMode === "grade" && shouldYield) {
            const yieldedFen = state.graderActiveFen;
            const wasCand = state.graderActiveIsCand;
            state.graderAborted = true;
            state.graderStopSent = true;
            state.graderEngine.postMessage("stop");
            if (yieldedFen && !state.gradeSnapshots[yieldedFen]) {
                if (wasCand) {
                    if (MultiBest.fen === state.lastSeenFEN && !state.graderCandQueue.some(j => j.fen === yieldedFen)) {
                        state.graderCandQueue.unshift({ parentFen: state.lastSeenFEN, fen: yieldedFen });
                    }
                } else if (!state.graderQueue.includes(yieldedFen)) {
                    state.graderQueue.unshift(yieldedFen);
                }
            }
        }
        return;
    }
    if (msg.startsWith("bestmove")) {
        const fen = state.graderActiveFen;
        const mpv = state.graderMultiPV || {};
        const p1 = mpv[1];
        const bm = msg.split(" ")[1];
        const wasAborted = state.graderAborted;
        const targetD = settings.moveGrading ? getTargetGradeDepth() : 10;
        state.graderSearching = false;
        state.graderStopSent = false;
        state.graderAborted = false;
        state.graderMode = "grade";
        state.graderActiveIsCand = false;
        state.graderActiveFen = null;
        state.graderMultiPV = {};
        if (fen) {
            if (wasAborted) {
                pumpGraderQueue();
                return;
            }
            const side = (fen.split(" ")[1] || "w");
            if (bm === "(none)") {
                const b64 = fenToBoard64(fen);
                const kIdx = b64 ? b64.indexOf(side === "w" ? "K" : "k") : -1;
                const inCheck = kIdx >= 0 && isAttackedBy(b64, kIdx, side !== "w");
                const winM = inCheck ? 0.0 : 50.0;
                const evW = inCheck ? (side === "w" ? "-999.00" : "999.00") : "0.00";
                const mDir = inCheck ? (side === "w" ? -999 : 999) : null;
                recordGradeSnapshot(fen, {
                    bestMove: null,
                    winMover: winM,
                    evalWhite: evW,
                    mate: mDir,
                    isCheckmate: inCheck,
                    hasAltMove: false,
                    depth: targetD
                });
                if (settings.moveGrading && fen === state.lastSeenFEN) {
                    EvalBar.update(inCheck ? null : 0, mDir);
                    state.hudEvalTxt = inCheck ? (mDir < 0 ? "-M0" : "M0") : "0.0";
                    state.hudStatus = getEvalStatusData(mDir !== null ? mDir : 0, inCheck);
                }
            } else if (p1 && (p1.type === "mate" || p1.depth >= Math.max(1, targetD - 3))) {
                recordGradeSnapshot(fen, {
                    bestMove: (p1.move || bm || null),
                    evalWhite: p1.type === "mate" ? null : (p1.whiteVal / 100).toFixed(2),
                    mate: p1.type === "mate" ? p1.whiteVal : null,
                    pv: p1.pv ? p1.pv.split(" ") : (bm ? [bm] : []),
                    gap12Win: computeGap12WinPct(mpv, side),
                    hasAltMove: Boolean(mpv[2]?.move),
                    depth: p1.depth
                });
                if (settings.moveGrading && fen === state.lastSeenFEN) {
                    const gEv = p1.type === "mate" ? null : (p1.whiteVal / 100);
                    const gM = p1.type === "mate" ? p1.whiteVal : null;
                    EvalBar.update(gEv, gM);
                    state.hudEvalTxt = gM !== null ? `${gM < 0 ? "-" : ""}M${Math.abs(gM)}` : `${p1.whiteVal > 0 ? "+" : ""}${(p1.whiteVal / 100).toFixed(2)}`;
                    state.hudStatus = getEvalStatusData(gM !== null ? gM : (p1.whiteVal / 100), gM !== null);
                }
                if (settings.autoSkill && (fen === state.lastSeenFEN || fen === state.lastOurPostMoveFen)) {
                    const mySide = (state.playingAs === 2) ? "b" : "w";
                    const evU = p1.type === "mate"
                        ? ((mySide === "b" ? -p1.whiteVal : p1.whiteVal) >= 0 ? 7.0 : -7.0)
                        : ((mySide === "b" ? -p1.whiteVal : p1.whiteVal) / 100);
                    state._activeAutoSkillEval = evU;
                    const engKey = isMaiaLocalActive() ? "maia" : "sf";
                    const hasSmoothed = typeof (engKey === "maia" ? state._smoothedMaiaAutoElo : state._smoothedSfAutoElo) === "number";
                    state._activeAutoSkillElo = hasSmoothed
                        ? smoothAutoSkillElo(computeAutoSkillElo(evU), engKey, { preview: true })
                        : computeAutoSkillElo(evU);
                    updateUI();
                }
            }
        }
        pumpGraderQueue();
    }
}

function pumpGraderQueue() {
    if (isPuzzlePage() && !state._replayGradingActive) return;
    if (!state._replayGradingActive && (isFairyVariantContext() || detectActiveVariant().requiresFairy)) return;
    const rg = state.replayGame;
    if (state._replayGradingActive && rg && (rg.isVariant || (rg.startFen && (rg.startFen.includes("[") || String(rg.startFen).split(" ")[4]?.includes("+"))))) return;
    const wantMaiaCand = Boolean(settings.showMultiBest && isMaiaLocalActive());
    const wantCandRefine = Boolean(settings.showMultiBest && !isSilentOn() && (settings.moveGrading || wantMaiaCand));
    if (!settings.moveGrading && !settings.autoSkill && !wantMaiaCand && !state._replayGradingActive) return;
    if (!state.graderEngine && !state.graderLoading) { initGraderEngine(); return; }
    if (!state.graderReady || state.graderSearching || state._precomputeGraderJob || state._replayGraderJob || state._maiaFocusJob) return;
    if (isGraderInScramble()) return;
    const bgWaitNow = Boolean(state._bgWaitKey && state._bgWaitKey.startsWith(`${state.lastSeenFEN || ""}|`) && !state.isThinking);
    const primaryBusy = !bgWaitNow && (state.isThinking || (state.isLocalSearching && isUserTurn(getActiveGame())));
    if (settings.gradeOrder === "afterEval" && primaryBusy) return;
    if (settings.gradeOrder !== "priority" && settings.engineMode === "local" && primaryBusy) return;

    const targetDepth = settings.moveGrading ? getTargetGradeDepth() : 10;
    while (state.graderQueue.length > 0) {
        const nextFen = state.graderQueue.shift();
        if (!nextFen || state.gradeSnapshots[nextFen]) continue;
        state.graderSearching = true;
        state.graderMode = "grade";
        state.graderActiveIsCand = false;
        state.graderStopSent = false;
        state.graderAborted = false;
        state.graderActiveFen = nextFen;
        state.graderMultiPV = {};
        state.graderLiveDepth = 0;
        state.graderEngine.postMessage(`position fen ${nextFen}`);
        state.graderEngine.postMessage(`go depth ${targetDepth}`);
        return;
    }

    if (wantCandRefine && Array.isArray(state.graderCandQueue)) {
        while (state.graderCandQueue.length > 0) {
            const job = state.graderCandQueue.shift();
            if (!job || !job.fen || job.parentFen !== state.lastSeenFEN || state.gradeSnapshots[job.fen]) continue;
            state.graderSearching = true;
            state.graderMode = "grade";
            state.graderActiveIsCand = true;
            state.graderStopSent = false;
            state.graderAborted = false;
            state.graderActiveFen = job.fen;
            state.graderMultiPV = {};
            state.graderLiveDepth = 0;
            state.graderEngine.postMessage(`position fen ${job.fen}`);
            state.graderEngine.postMessage(`go depth ${getTargetGradeDepth()}`);
            return;
        }
    }

    if (state._replayGradingActive && typeof GameHistory !== "undefined") {
        GameHistory.pumpReplayGrade();
    }
}

function enqueueGraderFen(fen, toFront = false) {
    const wantMaiaCand = Boolean(settings.showMultiBest && isMaiaLocalActive());
    if ((!settings.moveGrading && !settings.autoSkill && !wantMaiaCand) || !fen || state.gradeSnapshots[fen]) return;
    if (state.graderActiveFen === fen) {
        if (toFront) state.graderActiveIsCand = false;
        return;
    }
    const idx = state.graderQueue.indexOf(fen);
    if (idx !== -1) {
        if (!toFront) return;
        state.graderQueue.splice(idx, 1);
    }
    if (toFront) state.graderQueue.unshift(fen);
    else state.graderQueue.push(fen);
    while (state.graderQueue.length > 20) state.graderQueue.pop();
    pumpGraderQueue();
}


const SEE_KNIGHT_DIRS = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
const SEE_DIAG_DIRS = [[-1,-1],[-1,1],[1,-1],[1,1]];
const SEE_ORTHO_DIRS = [[-1,0],[1,0],[0,-1],[0,1]];
const SEE_QUEEN_DIRS = [[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]];

function findLeastValuableAttacker(b64, sqIdx, isWhite) {
    if (!b64 || sqIdx < 0 || sqIdx > 63) return null;
    const r = Math.floor(sqIdx / 8), f = sqIdx % 8;
    const kChar = isWhite ? "K" : "k";
    const kIdx = b64.indexOf(kChar);
    const wouldExposeKing = (fromIdx) => {
        if (kIdx < 0 || fromIdx === kIdx) return false;
        const sim = b64.slice();
        sim[sqIdx] = sim[fromIdx];
        sim[fromIdx] = ".";
        return isAttackedBy(sim, kIdx, !isWhite);
    };
    const at = (rr, ff) => (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) ? b64[rr * 8 + ff] : ".";

    const pr = isWhite ? r + 1 : r - 1;
    const pCh = isWhite ? "P" : "p";
    if (pr >= 0 && pr < 8) {
        if (f > 0 && b64[pr * 8 + f - 1] === pCh && !wouldExposeKing(pr * 8 + f - 1)) return { idx: pr * 8 + f - 1, piece: "p" };
        if (f < 7 && b64[pr * 8 + f + 1] === pCh && !wouldExposeKing(pr * 8 + f + 1)) return { idx: pr * 8 + f + 1, piece: "p" };
    }
    const nCh = isWhite ? "N" : "n";
    for (const [dr, df] of SEE_KNIGHT_DIRS) {
        const rr = r + dr, ff = f + df;
        if (rr >= 0 && rr < 8 && ff >= 0 && ff < 8 && b64[rr * 8 + ff] === nCh) {
            const idx = rr * 8 + ff;
            if (!wouldExposeKing(idx)) return { idx, piece: "n" };
        }
    }
    const bCh = isWhite ? "B" : "b";
    for (const [dr, df] of SEE_DIAG_DIRS) {
        let rr = r + dr, ff = f + df;
        while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
            const c = at(rr, ff);
            if (c !== ".") {
                if (c === bCh && !wouldExposeKing(rr * 8 + ff)) return { idx: rr * 8 + ff, piece: "b" };
                break;
            }
            rr += dr; ff += df;
        }
    }
    const rCh = isWhite ? "R" : "r";
    for (const [dr, df] of SEE_ORTHO_DIRS) {
        let rr = r + dr, ff = f + df;
        while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
            const c = at(rr, ff);
            if (c !== ".") {
                if (c === rCh && !wouldExposeKing(rr * 8 + ff)) return { idx: rr * 8 + ff, piece: "r" };
                break;
            }
            rr += dr; ff += df;
        }
    }
    const qCh = isWhite ? "Q" : "q";
    for (const [dr, df] of SEE_QUEEN_DIRS) {
        let rr = r + dr, ff = f + df;
        while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
            const c = at(rr, ff);
            if (c !== ".") {
                if (c === qCh && !wouldExposeKing(rr * 8 + ff)) return { idx: rr * 8 + ff, piece: "q" };
                break;
            }
            rr += dr; ff += df;
        }
    }
    for (let dr = -1; dr <= 1; dr++) for (let df = -1; df <= 1; df++) {
        const rr = r + dr, ff = f + df;
        if ((dr || df) && rr >= 0 && rr < 8 && ff >= 0 && ff < 8 && b64[rr * 8 + ff] === kChar) {
            return { idx: rr * 8 + ff, piece: "k" };
        }
    }
    return null;
}

function seeCapture(b64, sqIdx, attackerIsWhite) {
    if (!b64 || sqIdx < 0 || sqIdx > 63 || b64[sqIdx] === ".") return 0;
    const pVal = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
    const sim = b64.slice();
    const gains = [];
    let sideW = attackerIsWhite;
    let targetVal = pVal[sim[sqIdx].toLowerCase()] || 0;

    for (let ply = 0; ply < 16; ply++) {
        const atk = findLeastValuableAttacker(sim, sqIdx, sideW);
        if (!atk) break;
        gains.push(targetVal);
        if (atk.piece === "k") {
            sim[sqIdx] = sideW ? "K" : "k";
            sim[atk.idx] = ".";
            if (isAttackedBy(sim, sqIdx, !sideW)) {
                gains.pop();
                break;
            }
            targetVal = 100;
            sideW = !sideW;
            continue;
        }
        targetVal = pVal[atk.piece] || 0;
        sim[sqIdx] = sim[atk.idx];
        sim[atk.idx] = ".";
        sideW = !sideW;
    }
    if (!gains.length) return 0;
    for (let i = gains.length - 2; i >= 0; i--) {
        gains[i] = Math.max(0, gains[i] - gains[i + 1]);
    }
    return gains[0];
}

function recordGradeSnapshot(fen, info) {
    if (!fen || !info) return;
    const side = (fen.split(" ")[1] || "w");
    const winMover = (typeof info.winMover === "number")
        ? info.winMover
        : evalToWinPct(info.evalWhite, info.mate, side);
    const prevSnap = state.gradeSnapshots[fen];
    state.gradeSnapshots[fen] = {
        fen,
        side,
        bestMove: info.bestMove || prevSnap?.bestMove || null,
        pv: Array.isArray(info.pv) && info.pv.length ? info.pv.slice(0, 6) : (prevSnap?.pv || []),
        winMover,
        evalWhite: info.evalWhite ?? null,
        mate: info.mate ?? null,
        gap12Win: (typeof info.gap12Win === "number" && info.gap12Win > 0) ? info.gap12Win : (prevSnap?.gap12Win || 0),
        isCheckmate: Boolean(info.isCheckmate || prevSnap?.isCheckmate),
        hasAltMove: (info.hasAltMove !== undefined) ? Boolean(info.hasAltMove) : (prevSnap?.hasAltMove ?? true),
        depth: info.depth || prevSnap?.depth || getTargetGradeDepth(),
        wasOppBlunder: prevSnap?.wasOppBlunder || false
    };
    state._gradeSnapRev = (state._gradeSnapRev || 0) + 1;
    const keys = Object.keys(state.gradeSnapshots);
    if (keys.length > 48) {
        const protectedFens = new Set([state.lastSeenFEN, fen]);
        if (MultiBest.fen) protectedFens.add(MultiBest.fen);
        if (Array.isArray(MultiBest.cands)) {
            for (const c of MultiBest.cands) {
                if (c?._sim?.fen) protectedFens.add(c._sim.fen);
            }
        }
        const victim = keys.find(k => !protectedFens.has(k));
        if (victim) delete state.gradeSnapshots[victim];
    }

    if (Array.isArray(state.pendingGrades) && state.pendingGrades.length) {
        const remaining = [];
        for (const pg of state.pendingGrades) {
            if (state.gradeSnapshots[pg.prevFen] && state.gradeSnapshots[pg.currFen]) {
                computeAndShowGrade(pg.prevFen, pg.currFen, pg.mvInfo);
            } else {
                remaining.push(pg);
            }
        }
        state.pendingGrades = remaining;
    }

    if (settings.showMultiBest && MultiBest.cands.length && MultiBest.fen === state.lastSeenFEN) {
        if (fen === MultiBest.fen || MultiBest.cands.some(c => c._sim?.fen === fen)) {
            MultiBest._resolvedCache = null;
            MultiBest.draw();
        }
    }
    if (isBlunderGuardActive() && state.currentBestMove && state.lastSentFEN && state.lastSentFEN === state.lastSeenFEN) {
        const pred = predictMoveGrade(state.currentBestMove, state.lastSentFEN);
        if (pred?.meta && isGradeGuarded(pred.meta.code)) {
            const mvExec = require("../automation/move-executor.js");
            const safeAlt = mvExec.findSafeUnguardedMove(state.lastSentFEN, state.currentBestMove, state.lastCandidates);
            if (safeAlt?.move) {
                state._blunderGuardPausedFen = "";
                state.currentBestMove = safeAlt.move;
                state.hudMove = safeAlt.move;
                state.currentPV = safeAlt.pvObj?.pv ? safeAlt.pvObj.pv.split(" ") : (Array.isArray(safeAlt.pvObj?.continuationArr) && safeAlt.pvObj.continuationArr.length ? safeAlt.pvObj.continuationArr.slice() : [safeAlt.move]);
                if (!isSilentOn()) {
                    Visuals.add(safeAlt.move, "bestmove");
                    PV.update(state.currentPV);
                    PromoVisual.draw();
                }
            } else {
                Visuals.removeByType("bestmove");
                Visuals.removeByType("analysis");
                PV.clear();
                PromoVisual.draw();
            }
        }
    }
    if (typeof GameHistory !== "undefined") GameHistory.syncSnapshot(fen, state.gradeSnapshots[fen]);
}

function predictMoveGrade(move, fen, opts = {}) {
    if (!move || move.length < 4 || !fen) return null;
    const eqMove = (a, b) => Boolean(a && b && a.slice(0, 4) === b.slice(0, 4) && (a.length <= 4 || b.length <= 4 || a[4] === b[4]));
    const isDrop = String(move).includes("@");
    const afterSim = !isDrop ? simulateUciFen(fen, move) : null;
    if (!isDrop && !afterSim) return null;

    const side = fen.split(" ")[1] || "w";
    const boardTurnKey = fen.split(" ").slice(0, 2).join(" ");
    const samePos = Boolean(state.lastSentFEN && state.lastSentFEN.split(" ").slice(0, 2).join(" ") === boardTurnKey);
    const pv1 = samePos ? state.localMultiPV?.[1] : null;
    const effModel = getEngineById(state._loadedModelId || getEffectiveLocalModelId());
    const isVarCtx = isFairyVariantContext(getActiveGame());
    const usingCloudNow = settings.engineMode !== "local" || Boolean(state._localCloudFallbackActive);
    const hasTraceWeak = Boolean(samePos && state.searchTrace && typeof state.searchTrace.wasWeakened === "boolean");
    const autoSkillWeak = hasTraceWeak ? state.searchTrace.wasWeakened : Boolean(settings.autoSkill && !isHumanModeActive());
    const isPrimaryWeakened = Boolean(
        (samePos && state.searchTrace?.wasWeakened) ||
        (!isVarCtx && !usingCloudNow && (
            effModel.format === "onnx" ||
            settings.localLimitStrength ||
            (settings.localSkillLevel ?? 20) < 20 ||
            autoSkillWeak ||
            (settings.skillReduction ?? 50) > 50
        ))
    );

    const snaps = state.gradeSnapshots || {};
    const snap = snaps[fen] || Object.values(snaps).find((s) => s && s.fen && s.fen.split(" ").slice(0, 2).join(" ") === boardTurnKey) || null;
    let before = snap ? { ...snap } : null;
    const candsList = Array.isArray(opts.allCands) && opts.allCands.length ? opts.allCands : (samePos && Array.isArray(state.lastCandidates) ? state.lastCandidates : null);
    if (!before && !isPrimaryWeakened && pv1 && pv1.move) {
        const pv1Win = evalToWinPct(pv1.type === "mate" ? null : pv1.whiteVal / 100, pv1.type === "mate" ? pv1.whiteVal : null, side);
        before = {
            fen,
            side,
            bestMove: pv1.move,
            winMover: pv1Win,
            mate: pv1.type === "mate" ? pv1.whiteVal : null,
            gap12Win: computeGap12WinPct(state.localMultiPV, side),
            hasAltMove: Boolean(state.localMultiPV?.[2]?.move),
            wasOppBlunder: false
        };
    } else if (!before && !isPrimaryWeakened && candsList) {
        const nonPend = candsList.filter((c) => c && c.move && !c.evalPending);
        if (nonPend.length) {
            let bestC = nonPend[0], bestW = -1, secondW = -1;
            for (const item of nonPend) {
                const w = evalToWinPct(item.evalWhite, item.mate, side);
                if (w > bestW) { secondW = bestW; bestW = w; bestC = item; }
                else if (w > secondW) { secondW = w; }
            }
            before = {
                fen,
                side,
                bestMove: bestC.move,
                winMover: bestW >= 0 ? bestW : 50,
                mate: bestC.mate ?? null,
                gap12Win: (nonPend.length > 1 && secondW >= 0) ? Math.max(0, bestW - secondW) : 0,
                hasAltMove: candsList.length > 1,
                wasOppBlunder: false
            };
        }
    }

    if (before && !before.wasOppBlunder) {
        const { timeline, idx } = getActiveTimelineAndIdx();
        if (timeline && timeline.length > 1) {
            const prevE = (timeline[idx]?.fen === fen) ? timeline[idx] : timeline.find((e) => e.fen === fen);
            const prevPrevSnap = prevE?.prevFen ? snaps[prevE.prevFen] : null;
            if (prevPrevSnap) {
                const oppLoss = Math.max(0, prevPrevSnap.winMover - (100 - before.winMover));
                if (oppLoss >= 10.0) before.wasOppBlunder = true;
            }
        }
    }

    const afterFen = afterSim?.fen || "";
    const afterKey = afterFen ? afterFen.split(" ").slice(0, 2).join(" ") : "";
    let afterSnap = afterFen
        ? (snaps[afterFen] || Object.values(snaps).find((s) => s && s.fen && s.fen.split(" ").slice(0, 2).join(" ") === afterKey) || null)
        : null;

    if (!afterSnap && afterSim?.isCheckmate) {
        afterSnap = { winMover: 0.0, isCheckmate: true, mate: 0 };
    }

    if (!afterSnap && !isPrimaryWeakened && ((pv1 && pv1.move) || (opts.cand && !opts.cand.evalPending) || candsList)) {
        let chosenEntry = samePos ? (Object.values(state.localMultiPV || {}).find((p) => p && eqMove(p.move, move)) || null) : null;
        if (!chosenEntry && opts.cand && !opts.cand.evalPending) {
            const c = opts.cand;
            chosenEntry = {
                type: c.mate != null ? "mate" : "cp",
                whiteVal: c.mate != null ? c.mate : Math.round((c.evalWhite || 0) * 100),
                rawVal: c.mate != null ? (side === "b" ? -c.mate : c.mate) : c.cpMover
            };
        }
        if (!chosenEntry && candsList) {
            const cand = candsList.find((c) => c && !c.evalPending && eqMove(c.move, move));
            if (cand) {
                chosenEntry = {
                    type: cand.mate != null ? "mate" : "cp",
                    whiteVal: cand.mate != null ? cand.mate : Math.round((cand.evalWhite || 0) * 100),
                    rawVal: cand.mate != null ? (side === "b" ? -cand.mate : cand.mate) : cand.cpMover
                };
            }
        }
        if (chosenEntry) {
            const chosenWin = evalToWinPct(
                chosenEntry.type === "mate" ? null : chosenEntry.whiteVal / 100,
                chosenEntry.type === "mate" ? chosenEntry.whiteVal : null,
                side
            );
            const mateWhite = chosenEntry.type === "mate" ? chosenEntry.whiteVal : null;
            afterSnap = {
                winMover: 100 - chosenWin,
                mate: mateWhite,
                isCheckmate: Boolean(afterSim?.isCheckmate)
            };
        }
    }

    if (before && afterSnap && afterFen) {
        const res = classifyMoveGrade(fen, afterFen, move, before, afterSnap, false);
        if (res.pendingBook) OpeningBook.ensureLoaded();
        return { meta: res.meta, winLoss: res.winLoss, verified: true, hangLoss: 0, afterFen };
    }

    if (afterSim?.isCheckmate) {
        return {
            meta: isCustomGradeOn("checkmate") ? GRADE_META.checkmate : GRADE_META.best,
            winLoss: 0,
            verified: true,
            hangLoss: 0,
            afterFen
        };
    }

    // Immediate Mate-in-1 and concrete SEE material-hang checks must run BEFORE unverified gap12Win
    // estimates so a rank #3/#4 Queen hang or Mate-in-1 blunder is never masked as a "mistake".
    if (!isDrop && afterFen && allowsMateIn1(afterFen)) {
        const mateMeta = (isCustomGradeOn("megaBlunder") && (before?.winMover ?? 50) >= 55)
            ? GRADE_META.megaBlunder
            : (isCustomGradeOn("superBlunder") ? GRADE_META.superBlunder : GRADE_META.blunder);
        return {
            meta: mateMeta,
            winLoss: 99,
            verified: true,
            hangLoss: 100,
            allowsMate1: true,
            afterFen
        };
    }

    if (!isDrop) {
        try {
            const cm = new ChessMini(fen);
            const bBefore = cm.b.slice();
            const ff = move.charCodeAt(0) - 97, fr = 8 - parseInt(move[1], 10);
            const tf = move.charCodeAt(2) - 97, tr = 8 - parseInt(move[3], 10);
            const fromIdx = fr * 8 + ff, toIdx = tr * 8 + tf;
            if (fromIdx >= 0 && fromIdx < 64 && toIdx >= 0 && toIdx < 64 && cm.moveUCI(move)) {
                const pVals = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
                const movedLow = bBefore[fromIdx].toLowerCase();
                const capCh = bBefore[toIdx];
                const isEp = movedLow === "p" && ff !== tf && capCh === ".";
                const capVal = isEp ? 1 : (capCh !== "." ? (pVals[capCh.toLowerCase()] || 0) : 0);
                const oppIsW = side !== "w";
                let destHang = 0;
                if (movedLow !== "k") {
                    const destSee = seeCapture(cm.b, toIdx, oppIsW);
                    if ((destSee - capVal) >= 3) destHang = destSee - capVal;
                }
                let leftHangLoss = 0;
                let leftQueenHang = 0;
                for (let idx = 0; idx < 64; idx++) {
                    if (idx === toIdx) continue;
                    const ch = cm.b[idx];
                    if (ch === "." || ch.toLowerCase() === "k") continue;
                    const isMine = (side === "w") ? (ch === ch.toUpperCase()) : (ch === ch.toLowerCase());
                    if (!isMine || (pVals[ch.toLowerCase()] || 0) < 3) continue;
                    const seeAfter = seeCapture(cm.b, idx, oppIsW);
                    if (seeAfter >= 3) {
                        const seeBefore = (bBefore[idx] === ch) ? seeCapture(bBefore, idx, oppIsW) : 0;
                        if (seeAfter > seeBefore && (seeAfter - Math.max(0, seeBefore) - capVal) >= 3) {
                            const netL = seeAfter - Math.max(0, seeBefore) - capVal;
                            leftHangLoss = Math.max(leftHangLoss, netL);
                            if (ch.toLowerCase() === "q" && netL >= 6) leftQueenHang = Math.max(leftQueenHang, netL);
                        }
                    }
                }
                const hangLoss = Math.max(destHang, leftHangLoss);
                if (hangLoss >= 3) {
                    const isBotezHang = isCustomGradeOn("botez") && ((movedLow === "q" && destHang >= 6) || leftQueenHang >= 6);
                    return {
                        meta: isBotezHang ? GRADE_META.botez : GRADE_META.blunder,
                        winLoss: hangLoss >= 5 ? 30 : 22,
                        verified: false,
                        hangLoss,
                        afterFen
                    };
                }
            }
        } catch (_) {}
    }

    if (before && before.bestMove && !eqMove(before.bestMove, move) && (before.gap12Win || 0) >= 10.0) {
        const gap = before.gap12Win;
        const estAfter = Math.max(0, before.winMover - gap);
        let meta = GRADE_META.mistake;
        if (before.wasOppBlunder && estAfter >= 38) {
            meta = (isCustomGradeOn("missPlus") && before.winMover >= 86 && gap >= 18.0) ? GRADE_META.missPlus : GRADE_META.miss;
        } else if (gap >= 55.0 && isCustomGradeOn("megaBlunder")) {
            meta = GRADE_META.megaBlunder;
        } else if (gap >= 35.0 && isCustomGradeOn("superBlunder")) {
            meta = GRADE_META.superBlunder;
        } else if (gap > 20.0) {
            meta = GRADE_META.blunder;
        }
        return { meta, winLoss: gap, verified: false, hangLoss: 0, afterFen };
    }

    if (afterFen) {
        const currParts = String(afterFen).split(" ");
        const currPly = ((parseInt(currParts[5], 10) || 1) - 1) * 2 + (currParts[1] === "b" ? 1 : 0);
        if (currPly <= 24 && OpeningBook.loaded && OpeningBook.isBookPosition(afterFen)) {
            const isThPlus = isCustomGradeOn("theoryPlus") && currPly >= 12;
            return {
                meta: isThPlus ? GRADE_META.theoryPlus : GRADE_META.book,
                winLoss: 0,
                verified: false,
                hangLoss: 0,
                afterFen
            };
        }
    }

    return null;
}

function allowsMateIn1(afterFen) {
    if (!afterFen) return false;
    try {
        const cmOpp = new ChessMini(afterFen);
        const oppMoves = cmOpp.genLegalMoves();
        if (!oppMoves.length) return false;
        const oppSide = cmOpp.turn;
        const victimK = oppSide === "w" ? "k" : "K";
        const attackerIsW = oppSide === "w";
        for (const m of oppMoves) {
            const sim = new ChessMini(afterFen);
            sim.commitMove(m);
            const kIdx = sim.b.indexOf(victimK);
            if (kIdx < 0 || !isAttackedBy(sim.b, kIdx, attackerIsW)) continue;
            if (sim.genLegalMoves().length === 0) return true;
        }
    } catch (_) {}
    return false;
}

function simulateUciFen(fen, uci) {
    if (!fen || !uci || uci.length < 4) return null;
    try {
        const cm = new ChessMini(fen);
        if (!cm.moveUCI(uci)) return null;
        const nextFen = cm.fen();
        const nextLegals = cm.genLegalMoves();
        let isCheckmate = false;
        if (nextLegals.length === 0) {
            const kChar = cm.turn === "w" ? "K" : "k";
            const kIdx = cm.b.indexOf(kChar);
            isCheckmate = kIdx >= 0 && isAttackedBy(cm.b, kIdx, cm.turn !== "w");
        }
        return { fen: nextFen, isCheckmate, hasLegalMoves: nextLegals.length > 0 };
    } catch (_) {
        return null;
    }
}

function classifyMoveGrade(prevFen, currFen, playedUci, before, after, allowPendingReturn = true) {
    const moverSide = before.side || (prevFen.split(" ")[1] || "w");
    const winBefore = before.winMover;
    const winAfter = 100 - after.winMover;
    const winLoss = Math.max(0, winBefore - winAfter);
    const isBestMove = Boolean(
        before.bestMove &&
        playedUci.slice(0, 4) === before.bestMove.slice(0, 4) &&
        (playedUci.length <= 4 || before.bestMove.length <= 4 || playedUci[4] === before.bestMove[4])
    );

    const b64Prev = fenToBoard64(prevFen);
    const b64Curr = fenToBoard64(currFen);
    const feat = analyzeMoveFeatures(playedUci, b64Prev, moverSide, null);
    const pValMap = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
    const fromIdx = (8 - parseInt(playedUci[1], 10)) * 8 + (playedUci.charCodeAt(0) - 97);
    const toIdx = (8 - parseInt(playedUci[3], 10)) * 8 + (playedUci.charCodeAt(2) - 97);
    const oppIsWhite = (moverSide !== "w");

    const capVal = feat.capVal || 0;
    const fromSeeBefore = (b64Prev && feat.piece !== "p" && feat.piece !== "k") ? seeCapture(b64Prev, fromIdx, oppIsWhite) : 0;
    const destSeeLoss = (feat.piece !== "p" && feat.piece !== "k" && !feat.isQueenTrade)
        ? Math.max(0, seeCapture(b64Curr, toIdx, oppIsWhite) - capVal)
        : 0;
    const isDesperado = (destSeeLoss > 0 && fromSeeBefore >= 2 && destSeeLoss <= fromSeeBefore && winAfter < 55 && !isBestMove);

    let leftPieceSeeLoss = 0;
    if (b64Prev && b64Curr) {
        for (let idx = 0; idx < 64; idx++) {
            if (idx === toIdx) continue;
            const ch = b64Curr[idx];
            if (ch === ".") continue;
            const isMine = (moverSide === "w") ? (ch === ch.toUpperCase()) : (ch === ch.toLowerCase());
            if (!isMine) continue;
            const pLow = ch.toLowerCase();
            if ((pValMap[pLow] || 0) < 3) continue;
            const seeAfter = seeCapture(b64Curr, idx, oppIsWhite);
            if (seeAfter >= 2) {
                const prevCh = b64Prev[idx];
                const seeBefore = (prevCh === ch) ? seeCapture(b64Prev, idx, oppIsWhite) : 0;
                if (seeAfter - seeBefore >= 2 || (seeBefore >= 2 && (isBestMove || (before.gap12Win || 0) >= 6) && seeAfter - capVal >= 2)) {
                    leftPieceSeeLoss = Math.max(leftPieceSeeLoss, seeAfter - capVal);
                }
            }
        }
    }

    const directSacOk = (destSeeLoss >= 1 && !isDesperado);
    const indirectSacOk = (leftPieceSeeLoss >= 2);
    const pv2Win = Math.max(0, winBefore - (before.gap12Win || 0));
    const notAlreadyCrushing = (before.gap12Win > 0) ? (pv2Win < 92) : (winBefore < 94);
    const hasAlt = before.hasAltMove !== undefined ? Boolean(before.hasAltMove) : true;
    const isTrueBrilliant = Boolean(
        !after.isCheckmate &&
        hasAlt &&
        !feat.isRecapture &&
        (directSacOk || indirectSacOk) &&
        (isBestMove || winLoss <= 2.0) &&
        notAlreadyCrushing &&
        winAfter >= 45
    );

    const isGreat = Boolean(
        hasAlt &&
        (isBestMove || winLoss <= 0.8) && !after.isCheckmate && (
            ((before.gap12Win || 0) >= 12 && winBefore < 88 && winAfter >= 42) ||
            (winBefore <= 60 && winAfter >= 72 && (before.gap12Win || 0) >= 8) ||
            (winBefore <= 36 && winAfter >= 46 && (before.gap12Win || 0) >= 8)
        )
    );

    const currParts = String(currFen).split(" ");
    const currPly = ((parseInt(currParts[5], 10) || 1) - 1) * 2 + (currParts[1] === "b" ? 1 : 0);
    let pendingBook = false;
    if (currPly <= 24 && !OpeningBook.loaded) {
        if (allowPendingReturn) return { pendingBook: true };
        pendingBook = true;
    }
    const isBookMove = (
        currPly <= 24 &&
        OpeningBook.loaded &&
        !after.isCheckmate &&
        !before.wasOppBlunder &&
        winLoss <= 5.5 &&
        OpeningBook.isBookPosition(currFen)
    );
    const expKey = OpeningBook.epdKey(currFen);
    let pendingExplorer = false;
    if (!isBookMove && currPly <= 24 && !after.isCheckmate && !before.wasOppBlunder && winLoss <= 5.5 && !OpeningBook.explorerBlocked && expKey && OpeningBook.explorerCache[expKey] === undefined) {
        pendingExplorer = true;
    }

    let prevLegalCount = hasAlt ? 2 : 1;
    let currLegalCount = after.isCheckmate ? 0 : 2;
    try { prevLegalCount = new ChessMini(prevFen).genLegalMoves().length; } catch (_) {}
    if (!after.isCheckmate) {
        try { currLegalCount = new ChessMini(currFen).genLegalMoves().length; } catch (_) {}
    }

    const oppBlundered = Boolean(before.wasOppBlunder);
    const sacVal = Math.max(destSeeLoss, leftPieceSeeLoss);
    const isQuietSac = Boolean(!feat.isCapture && !feat.givesCheck && sacVal >= 3);
    const beforeMateForMover = Boolean(before.mate && (moverSide === "w" ? before.mate > 0 : before.mate < 0));
    const afterMateStillForMover = Boolean(after.mate && (moverSide === "w" ? after.mate > 0 : after.mate < 0));
    const missedForcedMate = Boolean(beforeMateForMover && !afterMateStillForMover && !after.isCheckmate);
    const hungMate1 = Boolean(after.mate && (moverSide === "w" ? after.mate === -1 : after.mate === 1) && winBefore >= 35);
    const beforeFacingMate = Boolean(before.mate && (moverSide === "w" ? before.mate < 0 : before.mate > 0));

    const isGenius = Boolean(
        isCustomGradeOn("genius") &&
        isTrueBrilliant &&
        isBestMove &&
        winAfter >= 60 && (
            (isQuietSac && ((before.gap12Win || 0) >= 8 || afterMateStillForMover || after.isCheckmate)) ||
            (sacVal >= 5 && ((before.gap12Win || 0) >= 8 || afterMateStillForMover || after.isCheckmate)) ||
            (sacVal >= 3 && feat.givesCheck && ((before.gap12Win || 0) >= 10 || afterMateStillForMover || after.isCheckmate)) ||
            ((before.gap12Win || 0) >= 16)
        )
    );
    const isTheoryPlus = Boolean(isCustomGradeOn("theoryPlus") && isBookMove && currPly >= 12);
    const isNovelty = Boolean(
        isCustomGradeOn("novelty") &&
        !isBookMove &&
        currPly >= 6 && currPly <= 22 &&
        OpeningBook.loaded && OpeningBook.isBookPosition(prevFen) &&
        !before.wasOppBlunder &&
        (isBestMove || winLoss <= 1.0)
    );
    const isOnlyMove = Boolean(
        isCustomGradeOn("onlyMove") && (
            prevLegalCount <= 1 ||
            !hasAlt ||
            (isBestMove && (before.gap12Win || 0) >= 18 && winBefore <= 70 && winAfter >= 42 && (winBefore - (before.gap12Win || 0)) <= 36)
        )
    );

    let isMouseSlip = false;
    if (isCustomGradeOn("mouseSlip") && !isBestMove && before.bestMove && before.bestMove.length >= 4 && playedUci.slice(0, 2) === before.bestMove.slice(0, 2) && playedUci.slice(2, 4) !== before.bestMove.slice(2, 4)) {
        const bf = before.bestMove.charCodeAt(2) - 97, br = parseInt(before.bestMove[3], 10);
        const pf = playedUci.charCodeAt(2) - 97, pr = parseInt(playedUci[3], 10);
        const fromFile = playedUci.charCodeAt(0) - 97;
        const castleSlip = (feat.piece === "k" && Math.abs(bf - fromFile) === 2 && Math.abs(pf - bf) <= 1 && pr === br && winLoss >= 8.0);
        const adjSlip = (Math.abs(pf - bf) <= 1 && Math.abs(pr - br) <= 1 && winLoss >= 18.0);
        isMouseSlip = castleSlip || adjSlip;
    }

    let leftQueenHangingLoss = 0;
    if (isCustomGradeOn("botez") && b64Prev && b64Curr) {
        const qCh = moverSide === "w" ? "Q" : "q";
        for (let idx = 0; idx < 64; idx++) {
            if (b64Curr[idx] !== qCh || idx === toIdx) continue;
            const sAfter = seeCapture(b64Curr, idx, oppIsWhite) - capVal;
            const sBefore = (b64Prev[idx] === qCh) ? seeCapture(b64Prev, idx, oppIsWhite) : 0;
            if (sAfter >= 6 && sAfter > sBefore) leftQueenHangingLoss = Math.max(leftQueenHangingLoss, sAfter);
        }
    }
    const isBotez = Boolean(
        isCustomGradeOn("botez") &&
        winLoss >= 20.0 &&
        ((feat.piece === "q" && destSeeLoss >= 6) || leftQueenHangingLoss >= 6)
    );
    const isStalemateThrow = Boolean(
        isCustomGradeOn("stalemateThrow") &&
        !after.isCheckmate &&
        ((currLegalCount === 0 && (winBefore >= 80 || beforeMateForMover)) ||
         ((winBefore >= 90 || beforeMateForMover) && winAfter >= 45 && winAfter <= 55 && winLoss >= 35.0))
    );

    let meta;
    if (isGenius) {
        meta = GRADE_META.genius;
    } else if (after.isCheckmate && isCustomGradeOn("checkmate")) {
        meta = GRADE_META.checkmate;
    } else if (isTheoryPlus) {
        meta = GRADE_META.theoryPlus;
    } else if (isBookMove) {
        meta = GRADE_META.book;
    } else if (isNovelty) {
        meta = GRADE_META.novelty;
    } else if (isTrueBrilliant) {
        meta = GRADE_META.brilliant;
    } else if (isOnlyMove) {
        meta = GRADE_META.onlyMove;
    } else if (isGreat) {
        meta = GRADE_META.great;
    } else if (isCustomGradeOn("resign") && !after.isCheckmate && !isBestMove && currPly >= 20 && winAfter <= 3.0 && (winBefore <= 4.5 || beforeFacingMate)) {
        meta = GRADE_META.resign;
    } else if (isBestMove || winLoss <= 0.6) {
        meta = GRADE_META.best;
    } else if (isCustomGradeOn("lucky") && !isBestMove && ((winLoss <= 2.5 && (destSeeLoss >= 1 || leftPieceSeeLoss >= 2)) || (oppBlundered && winLoss > 2.0 && winLoss <= 5.5 && winAfter >= 55))) {
        meta = GRADE_META.lucky;
    } else if (winLoss <= 2.4) {
        meta = GRADE_META.excellent;
    } else if (isCustomGradeOn("interesting") && winLoss > 2.4 && winLoss <= 5.5 && winAfter >= 35 && (feat.isSacrifice || destSeeLoss >= 1 || feat.givesCheck || (winBefore >= 35 && winBefore <= 68 && (feat.isCapture || feat.nearEnemyKing)))) {
        meta = GRADE_META.interesting;
    } else if (isCustomGradeOn("dubious") && winLoss > 3.8 && winLoss <= 6.4 && (destSeeLoss >= 1 || leftPieceSeeLoss >= 1 || feat.isSacrifice || winAfter < 48 || winLoss > 5.0)) {
        meta = GRADE_META.dubious;
    } else if (isCustomGradeOn("missPlus") && ((oppBlundered && winLoss >= 8.0 && winAfter >= 38 && (missedForcedMate || (winBefore >= 86 && winLoss >= 18.0))) || (missedForcedMate && winLoss >= 18.0))) {
        meta = GRADE_META.missPlus;
    } else if (oppBlundered && winLoss >= 8.0 && winAfter >= 38) {
        meta = GRADE_META.miss;
    } else if (isMouseSlip && winLoss < 20.0) {
        meta = GRADE_META.mouseSlip;
    } else if (winLoss <= 5.5 || winAfter >= 92) {
        meta = GRADE_META.good;
    } else if (winLoss <= 10.0 || winAfter >= 84) {
        meta = GRADE_META.inaccuracy;
    } else if (winLoss <= 20.0) {
        meta = GRADE_META.mistake;
    } else if (isStalemateThrow) {
        meta = GRADE_META.stalemateThrow;
    } else if (isBotez) {
        meta = GRADE_META.botez;
    } else if (isMouseSlip) {
        meta = GRADE_META.mouseSlip;
    } else if (isCustomGradeOn("megaBlunder") && (winLoss >= 55.0 || (winBefore >= 82 && winAfter <= 12) || (hungMate1 && winBefore >= 55))) {
        meta = GRADE_META.megaBlunder;
    } else if (isCustomGradeOn("superBlunder") && (winLoss >= 35.0 || (winBefore >= 78 && winAfter <= 25) || hungMate1)) {
        meta = GRADE_META.superBlunder;
    } else {
        meta = GRADE_META.blunder;
    }

    return { meta, winLoss, isBookMove, pendingBook, pendingExplorer, wasBlunder: winLoss >= 10.0 };
}

function buildMoveExplanation(prevFen, currFen, playedUci, before, after, meta, winLoss = 0, oppInfo = null) {
    if (!prevFen || !currFen || !playedUci) return null;
    return explainMove({
        mode: "last",
        prevFen,
        currFen,
        uci: playedUci,
        before,
        after,
        meta,
        winLoss,
        oppLastTo: oppInfo?.to || null,
        oppLastWasCapture: Boolean(oppInfo?.wasCapture)
    });
}

function computeAndShowGrade(prevFen, currFen, mvInfo) {
    if (!settings.moveGrading) return;
    const before = state.gradeSnapshots[prevFen];
    const after = state.gradeSnapshots[currFen];
    if (!before || !after || !mvInfo?.uci) return;

    const moverSide = before.side;
    const playedUci = mvInfo.uci;
    const { timeline, idx } = getActiveTimelineAndIdx();
    const myTlIdx = (timeline && timeline.length > 1)
        ? timeline.findIndex(e => e.fen === currFen && e.prevFen === prevFen)
        : -1;
    if (!before.wasOppBlunder && myTlIdx >= 2) {
        const prevE = timeline[myTlIdx - 1];
        const prevPrevSnap = prevE?.prevFen ? state.gradeSnapshots?.[prevE.prevFen] : null;
        if (prevPrevSnap) {
            const oppLoss = Math.max(0, prevPrevSnap.winMover - (100 - before.winMover));
            if (oppLoss >= 10.0) before.wasOppBlunder = true;
        }
    }

    const res = classifyMoveGrade(prevFen, currFen, playedUci, before, after, true);
    if (res.pendingBook) {
        OpeningBook.ensureLoaded(() => computeAndShowGrade(prevFen, currFen, mvInfo));
        return;
    }
    if (res.pendingExplorer) {
        OpeningBook.probeExplorer(currFen, (hit) => {
            if (hit) computeAndShowGrade(prevFen, currFen, mvInfo);
        });
    }
    const meta = res.meta;
    const winLoss = res.winLoss;
    if (res.wasBlunder) after.wasOppBlunder = true;


    const myChar = (state.playingAs === 2) ? "b" : "w";
    const isUserMove = (moverSide === myChar);
    const prevMoveEntry = (myTlIdx >= 2 && timeline?.[myTlIdx - 1]) ? timeline[myTlIdx - 1] : null;
    const prevWasCap = Boolean(prevMoveEntry?.prevFen && prevMoveEntry?.mvInfo?.uci && require("../analysis/move-explainer.js").wasCaptureBetween(prevMoveEntry.prevFen, prevMoveEntry.mvInfo.uci));
    const oppInfo = prevMoveEntry?.mvInfo?.to ? { to: prevMoveEntry.mvInfo.to, wasCapture: prevWasCap } : null;
    const expObj = buildMoveExplanation(prevFen, currFen, playedUci, before, after, meta, winLoss, oppInfo);
    const gradeObj = {
        who: isUserMove ? "You" : "Opp",
        moverSide,
        rawWinLoss: winLoss,
        uci: playedUci,
        sq: mvInfo.to,
        meta,
        winLoss: winLoss.toFixed(1),
        depth: Math.min(before.depth || getTargetGradeDepth(), after.depth || getTargetGradeDepth()),
        exp: expObj
    };
    if (!state.gradesByMoveKey) state.gradesByMoveKey = {};
    const moveKey = `${prevFen}|${currFen}|${playedUci}`;
    const isNewGrade = !state.gradesByMoveKey[moveKey];
    state.gradesByMoveKey[moveKey] = gradeObj;

    if (after.wasOppBlunder && myTlIdx >= 0 && myTlIdx + 1 < timeline.length) {
        const nextE = timeline[myTlIdx + 1];
        if (nextE?.prevFen && nextE?.mvInfo?.uci) {
            const nk = `${nextE.prevFen}|${nextE.fen}|${nextE.mvInfo.uci}`;
            const ng = state.gradesByMoveKey[nk];
            if (!state._regradingVisited) state._regradingVisited = new Set();
            if (ng && ng.meta?.code !== "miss" && ng.meta?.code !== "missPlus" && !state._regradingVisited.has(nk)) {
                state._regradingVisited.add(moveKey);
                state._regradingVisited.add(nk);
                try {
                    computeAndShowGrade(nextE.prevFen, nextE.fen, nextE.mvInfo);
                } finally {
                    state._regradingVisited.delete(nk);
                    state._regradingVisited.delete(moveKey);
                }
            }
        }
    }

    if (timeline && timeline.length > 1) {
        refreshGradesForTimeline(timeline, idx);
    } else if (isNewGrade) {
        recordGradeInTally(moverSide, meta, winLoss);
        if (currFen === state.lastSeenFEN) {
            state.lastGrade = gradeObj;
            if (isUserMove) state.lastUserGrade = gradeObj;
            else state.lastOppGrade = gradeObj;
        }
    }
    if (typeof GameHistory !== "undefined") {
        GameHistory.syncGrade(prevFen, currFen, playedUci, gradeObj, before, after);
    }
    if ((!state.isBrowsingHistory || currFen === state.lastSeenFEN) && !isSilentOn() && !isOverlayHidden("grades")) {
        GradeVisual.sync();
    }
    updateUI();
}

function getActiveTimelineAndIdx() {
    if (isCgSite()) return { timeline: _cgCache.timeline || [], idx: _cgCache.viewedPly || 0 };
    return { timeline: state.ccTimeline || [], idx: state.ccActiveIdx || 0 };
}

function refreshGradesForTimeline(timeline, idx) {
    const tally = resetGradeTally();
    let lastAny = null, lastUser = null, lastOpp = null;
    let latestUserIdx = -1, latestOppIdx = -1;
    let latestUserTo = null, latestOppTo = null;
    let lastUserGradedIdx = -1, lastOppGradedIdx = -1;
    const myChar = (state.playingAs === 2) ? "b" : "w";
    for (let i = 1; i < timeline.length; i++) {
        const e = timeline[i];
        if (i <= idx && e?.prevFen) {
            const s = (e.prevFen.split(" ")[1] || "w");
            if (s === myChar) { latestUserIdx = i; latestUserTo = e.mvInfo?.to || null; }
            else { latestOppIdx = i; latestOppTo = e.mvInfo?.to || null; }
        }
        if (!e?.prevFen || !e?.mvInfo?.uci) continue;
        const k = `${e.prevFen}|${e.fen}|${e.mvInfo.uci}`;
        const g = state.gradesByMoveKey?.[k];
        if (!g) continue;
        const bucket = tally[g.moverSide === "b" ? "b" : "w"];
        if (bucket && g.meta?.code) {
            if (bucket[g.meta.code] === undefined) bucket[g.meta.code] = 0;
            bucket[g.meta.code]++;
            const effLoss = (g.meta.code === "book" || g.meta.code === "theoryPlus") ? 0 : Math.max(0, g.rawWinLoss || 0);
            const acc = Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * effLoss) - 3.1669));
            bucket.accSum += acc;
            bucket.moves++;
        }
        if (i <= idx) {
            const isU = (g.moverSide === myChar);
            const cloned = { ...g, ply: i, who: isU ? "You" : "Opp" };
            if (i === idx) lastAny = cloned;
            if (isU) { lastUser = cloned; lastUserGradedIdx = i; }
            else { lastOpp = cloned; lastOppGradedIdx = i; }
        }
    }
    if (latestUserIdx !== -1 && lastUserGradedIdx !== latestUserIdx) lastUser = null;
    if (latestOppIdx !== -1 && lastOppGradedIdx !== latestOppIdx) lastOpp = null;
    if (latestUserIdx > latestOppIdx && lastOpp && latestUserTo && latestUserTo === lastOpp.sq) lastOpp = null;
    if (latestOppIdx > latestUserIdx && lastUser && latestOppTo && latestOppTo === lastUser.sq) lastUser = null;
    state.gradeTally = tally;
    state.lastGrade = (idx >= 1) ? lastAny : null;
    state.lastUserGrade = (idx >= 1) ? lastUser : null;
    state.lastOppGrade = (idx >= 1) ? lastOpp : null;
}

function syncGradingToViewedState(currFen, moveEntry) {
    if (!settings.moveGrading) {
        GradeVisual.clear();
        return;
    }

    const needMoveGrade = Boolean(moveEntry?.prevFen && moveEntry?.mvInfo?.uci);
    const cached = needMoveGrade ? state.gradesByMoveKey?.[`${moveEntry.prevFen}|${currFen}|${moveEntry.mvInfo.uci}`] : null;
    const snap = currFen ? state.gradeSnapshots?.[currFen] : null;
    if (snap) {
        const mVal = snap.isCheckmate ? (snap.side === "w" ? -999 : 999) : snap.mate;
        const gEv = (mVal !== null && mVal !== undefined) ? null : (snap.evalWhite !== null ? parseFloat(snap.evalWhite) : 0);
        EvalBar.update(gEv, mVal);
        state.hudEvalTxt = snap.isCheckmate ? `${mVal < 0 ? "-" : ""}M0` : (mVal !== null ? `${mVal < 0 ? "-" : ""}M${Math.abs(mVal)}` : `${gEv > 0 ? "+" : ""}${gEv.toFixed(2)}`);
        state.hudStatus = getEvalStatusData(mVal !== null ? mVal : gEv, mVal !== null);
    } else {
        const isStartPos = currFen && currFen.startsWith("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR");
        if (!moveEntry && isStartPos) {
            EvalBar.reset();
            state.hudEvalTxt = "0.0";
            state.hudStatus = { text: "Ready", color: "#8b949e" };
        } else if (currFen && (!needMoveGrade || cached)) {
            enqueueGraderFen(currFen, true);
        }
    }

    const { timeline, idx } = getActiveTimelineAndIdx();
    if (timeline && timeline.length) refreshGradesForTimeline(timeline, idx);

    if (!needMoveGrade) {
        GradeVisual.clear();
        state.lastGrade = null;
        return;
    }
    if (cached) {
        state.lastGrade = { ...cached, who: (cached.moverSide === ((state.playingAs === 2) ? "b" : "w")) ? "You" : "Opp" };
        GradeVisual.sync();
    } else {
        onMoveDetectedForGrading(moveEntry.prevFen, currFen, moveEntry.mvInfo);
    }
}

function onMoveDetectedForGrading(prevFen, currFen, mvInfo) {
    if (!settings.moveGrading || !mvInfo?.uci) return;
    const currParts = String(currFen).split(" ");
    const currPly = ((parseInt(currParts[5], 10) || 1) - 1) * 2 + (currParts[1] === "b" ? 1 : 0);
    if (currPly <= 24) {
        OpeningBook.ensureLoaded();
        if (!OpeningBook.isBookPosition(currFen)) {
            OpeningBook.probeExplorer(currFen);
        }
    }
    const moverSide = (prevFen.split(" ")[1] || "w");
    const myChar = (state.playingAs === 2) ? "b" : "w";
    if (moverSide === myChar) {
        state.lastUserGrade = null;
        if (mvInfo.to && state.lastOppGrade?.sq === mvInfo.to) state.lastOppGrade = null;
    } else {
        state.lastOppGrade = null;
        if (mvInfo.to && state.lastUserGrade?.sq === mvInfo.to) state.lastUserGrade = null;
    }
    state.lastGrade = null;
    GradeVisual.sync();
    const k = `${prevFen}|${currFen}|${mvInfo.uci}`;
    if (state.gradesByMoveKey?.[k]) {
        GradeVisual.sync();
        return;
    }
    if (!state.gradeSnapshots[prevFen] && state.lastSentFEN === prevFen && state.localMultiPV?.[1]?.move) {
        const mLocal = settings.engineMode === "local" ? getEngineById(settings.localModelId || "sf19_lite") : null;
        const fullStr = (!mLocal || mLocal.format !== "onnx") &&
            !settings.autoSkill && !settings.searchMoves.trim() &&
            (settings.engineMode !== "local" || (settings.localSkillLevel === 20 && !settings.localLimitStrength));
        const pv1 = state.localMultiPV[1];
        const pvD = parseInt(pv1.depth, 10) || 0;
        if (fullStr && (pv1.type === "mate" || pvD >= Math.max(10, getTargetGradeDepth() - 4))) {
            const snapSide = (prevFen.split(" ")[1] || "w");
            recordGradeSnapshot(prevFen, {
                bestMove: pv1.move,
                pv: pv1.pv ? pv1.pv.split(" ") : (pv1.move ? [pv1.move] : []),
                evalWhite: pv1.type === "mate" ? null : (pv1.whiteVal / 100).toFixed(2),
                mate: pv1.type === "mate" ? pv1.whiteVal : null,
                gap12Win: computeGap12WinPct(state.localMultiPV, snapSide),
                hasAltMove: state.localMultiPV[2] ? Boolean(state.localMultiPV[2].move) : true,
                depth: pvD
            });
        }
    }

    if (state.gradeSnapshots[prevFen] && state.gradeSnapshots[currFen]) {
        computeAndShowGrade(prevFen, currFen, mvInfo);
        return;
    }
    const { timeline, idx } = getActiveTimelineAndIdx();
    let lastYouPg = null, lastOppPg = null;
    if (timeline && timeline.length > 1) {
        for (let i = Math.min(idx, timeline.length - 1); i >= 1; i--) {
            const e = timeline[i];
            if (!e?.prevFen || !e?.mvInfo?.uci) continue;
            const s = (e.prevFen.split(" ")[1] || "w");
            if (s === myChar && !lastYouPg) lastYouPg = { prevFen: e.prevFen, currFen: e.fen };
            else if (s !== myChar && !lastOppPg) lastOppPg = { prevFen: e.prevFen, currFen: e.fen };
            if (lastYouPg && lastOppPg) break;
        }
    }
    if (moverSide === myChar) lastYouPg = { prevFen, currFen };
    else if (!lastOppPg || lastOppPg.currFen !== currFen) lastOppPg = { prevFen, currFen };

    const alreadyPending = state.pendingGrades.some(pg => pg.prevFen === prevFen && pg.currFen === currFen && pg.mvInfo?.uci === mvInfo.uci);
    if (!alreadyPending) {
        state.pendingGrades.push({ prevFen, currFen, mvInfo });
        if (state.pendingGrades.length > 30) state.pendingGrades.shift();
    }

    const prio1Fens = new Set();
    const prio2Fens = new Set();
    const addPrio = (set, pg) => {
        if (!pg) return;
        if (pg.prevFen && !state.gradeSnapshots[pg.prevFen]) set.add(pg.prevFen);
        if (pg.currFen && !state.gradeSnapshots[pg.currFen]) set.add(pg.currFen);
    };
    addPrio(prio1Fens, lastYouPg);
    addPrio(prio2Fens, lastOppPg);

    if (state.graderSearching && state.graderActiveFen && !state.graderAborted) {
        const activeFen = state.graderActiveFen;
        const nearDone = (state.graderLiveDepth || 0) >= Math.max(8, getTargetGradeDepth() - 3);
        const activeInPrio1 = prio1Fens.has(activeFen);
        const activeInPrio2 = prio2Fens.has(activeFen);
        if (activeFen === currFen || activeFen === prevFen) {
            state.graderActiveIsCand = false;
        }
        const shouldAbortForHigherPrio =
            state.graderActiveIsCand ||
            (prio1Fens.size > 0 && !activeInPrio1 && !nearDone) ||
            (!activeInPrio1 && !activeInPrio2 && !nearDone);
        if (shouldAbortForHigherPrio && !state.graderStopSent) {
            const wasCand = state.graderActiveIsCand;
            state.graderAborted = true;
            state.graderStopSent = true;
            try { state.graderEngine.postMessage("stop"); } catch (_) {}
            if (!wasCand && !state.gradeSnapshots[activeFen] && !state.graderQueue.includes(activeFen)) {
                state.graderQueue.push(activeFen);
            }
        }
    }

    const ordered = [];
    const seenQ = new Set();
    const pushQ = (f) => {
        if (f && !state.gradeSnapshots[f] && state.graderActiveFen !== f && !seenQ.has(f)) {
            seenQ.add(f);
            ordered.push(f);
        }
    };
    if (lastYouPg) { pushQ(lastYouPg.prevFen); pushQ(lastYouPg.currFen); }
    if (lastOppPg) { pushQ(lastOppPg.prevFen); pushQ(lastOppPg.currFen); }
    for (let i = state.pendingGrades.length - 1; i >= 0; i--) {
        pushQ(state.pendingGrades[i].prevFen);
        pushQ(state.pendingGrades[i].currFen);
    }
    for (const oldF of state.graderQueue) pushQ(oldF);
    state.graderQueue = ordered.slice(0, 20);
    pumpGraderQueue();
}

Object.assign(exports, {
    evalToWinPct,
    computeGap12WinPct,
    revokeGraderBlobUrls,
    destroyGraderEngine,
    isLichessLobby,
    precacheGraderAssets,
    initGraderEngine,
    handleGraderMessage,
    pumpGraderQueue,
    enqueueGraderFen,
    findLeastValuableAttacker,
    seeCapture,
    recordGradeSnapshot,
    allowsMateIn1,
    simulateUciFen,
    classifyMoveGrade,
    predictMoveGrade,
    buildMoveExplanation,
    computeAndShowGrade,
    getActiveTimelineAndIdx,
    refreshGradesForTimeline,
    syncGradingToViewedState,
    onMoveDetectedForGrading
});
