// ============================================================================
// BEST Cheat for Chess.com & Lichess v19.5.5 — 10-puzzles-automation.js
// Puzzle Solvers, Hover/Premove, Opp-Turn Precompute, Move Execution & Auto-Queue
// Generated from src/ by scripts/build.mjs (unminified, readable source).
// ============================================================================
(function () {
    "use strict";

    const __BC = (typeof globalThis !== "undefined" ? globalThis : window).__BEST_CHESS_MODULES__;
    if (!__BC) throw new Error("[BestChess] Module registry not initialized (load 01-core.js first).");

    // --- module: puzzles/solution-reader.js ---
    __BC.define("puzzles/solution-reader.js", function (module, exports, require) {
        const { RT } = require("core/runtime.js");
        const { _pageWin, assignPageFn, sfDbg, isCgSite, isPuzzlePage } = require("core/config.js");
        const { _hookedCcWs, _wrappedFns } = require("hooks/ws-capture.js");
        const { _lichessSolStore } = require("hooks/lichess-puzzles.js");
        const { isAttackedBy } = require("chess/board-fen.js");
        const { ChessMini } = require("chess/chess-mini.js");

        // --- PUZZLE SOLUTION READER ---
        const CC_MAX_PUZZLE_PAYLOAD_BYTES = 2 * 1024 * 1024;
        const CC_MAX_PUZZLE_GZIP_B64_LEN = 512 * 1024;
        const CC_PUZZLE_URL_RE = /puzzle|battle|rush|tactic/i;
        const CC_PUZZLE_GQL_RE = /gql|graphql/i;
        const CC_OWN_ENGINE_URL_RE = /chess-api\.com|stockfish\.online|chessvox\.com/i;
        const CC_PUZZLE_JSON_HINT_RE = /"(?:initialFen|fen|tcnMoveList|secureMoves|rushChallenges|puzzleIndex|tcn|pgn|solution)"\s*:/;
        const _tempSolCache = { rawLen: -1, parsed: null, ratedLen: -1, stepsById: {}, badKeys: new Set(), byBoard: {}, inflightCount: 0, dirty: false, lastAt: 0, lastFen: "", lastObj: null };

        function decodeRushPuzzleSteps(pz) {
            if (!pz || typeof pz !== "object") return [];
            const fenHdr = typeof pz.pgn === "string" ? pz.pgn.match(/\[FEN\s+"([^"]+)"\]/i) : null;
            const initFen = pz.initialFen || pz.fen || (fenHdr ? fenHdr[1] : (pz.pgn ? "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1" : null));
            if (!initFen) return [];
            const pairArr = (Array.isArray(pz.secureMoves) && pz.secureMoves.length && pz.secureMoves[0] && typeof pz.secureMoves[0] === "object" && "move" in pz.secureMoves[0])
                ? pz.secureMoves
                : ((Array.isArray(pz.moves) && pz.moves.length && pz.moves[0] && typeof pz.moves[0] === "object" && "move" in pz.moves[0]) ? pz.moves : null);
            const rawMovesStr = pairArr
                ? pairArr.map(m => `${m?.move || ""}:${m?.counter || ""}`).join("|")
                : (Array.isArray(pz.solution) ? pz.solution.join(" ")
                : (Array.isArray(pz.moves) ? pz.moves.map(m => typeof m === "string" ? m : (m?.uci || m?.san || ((m?.from || "") + (m?.to || "") + (m?.promotion || "")))).join(" ")
                : (typeof pz.moves === "string" ? pz.moves : (typeof pz.line === "string" ? pz.line : (Array.isArray(pz.line) ? pz.line.join(" ") : "")))));
            const cKey = `${pz.id || ""}|${initFen}|${pz.firstMove || ""}|${(pz.pgn || "").length}|${pz.tcnMoveList || ""}|${rawMovesStr}`;
            if (_tempSolCache.stepsById[cKey]) return _tempSolCache.stepsById[cKey];
            if (_tempSolCache.badKeys.has(cKey)) return [];

            const TCN = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?";
            const TCN_PROMO = "{~}(^)[_]@#$";
            const applyTcn2 = (cmObj, tcn2) => {
                if (!tcn2 || typeof tcn2 !== "string" || tcn2.length < 2) return null;
                const a = TCN.indexOf(tcn2[0]);
                if (a < 0) return null;
                const from = String.fromCharCode(97 + (a % 8)) + (Math.floor(a / 8) + 1);
                const ch2 = tcn2[1];
                const b = TCN.indexOf(ch2);
                let uci = "";
                if (b >= 0) {
                    uci = from + String.fromCharCode(97 + (b % 8)) + (Math.floor(b / 8) + 1);
                } else {
                    const pIdx = TCN_PROMO.indexOf(ch2);
                    if (pIdx < 0) return null;
                    const promo = ["q","q","q","n","n","n","r","r","r","b","b","b"][pIdx];
                    const df = [-1, 0, 1][pIdx % 3];
                    const toF = (a % 8) + df;
                    const toR = cmObj.turn === "w" ? 8 : 1;
                    if (toF < 0 || toF > 7) return null;
                    uci = from + String.fromCharCode(97 + toF) + toR + promo;
                }
                const beforeFen = cmObj.fen();
                const beforeBoard = beforeFen.split(" ")[0];
                const beforeTurn = cmObj.turn;
                if (!cmObj.moveUCI(uci)) return null;
                return { beforeBoard, beforeTurn, san: uci, uci };
            };

            const steps = [];
            if (pairArr) {
                const cmB = new ChessMini(initFen);
                let setupOk = true;
                if (typeof pz.firstMove === "string" && pz.firstMove.length >= 2) {
                    setupOk = Boolean(applyTcn2(cmB, pz.firstMove));
                }
                if (setupOk) {
                    for (const pair of pairArr) {
                        if (!pair || typeof pair.move !== "string" || pair.move.length < 2) break;
                        const stMove = applyTcn2(cmB, pair.move);
                        if (!stMove) break;
                        steps.push(stMove);
                        if (typeof pair.counter === "string" && pair.counter.length >= 2) {
                            const stCnt = applyTcn2(cmB, pair.counter);
                            if (!stCnt) break;
                            steps.push(stCnt);
                        }
                    }
                }
            }

            const cm = new ChessMini(initFen);
            if (!steps.length && pz.pgn) {
                const stripped = String(pz.pgn)
                    .replace(/\[[^\]]*\]/g, " ")
                    .replace(/\{[\s\S]*?\}/g, " ")
                    .replace(/\([^)]*\)/g, " ")
                    .replace(/\d+\.+/g, " ");
                const toks = stripped.trim().split(/\s+/).filter(tok =>
                    tok && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(tok)
                );
                for (const san of toks) {
                    const beforeFen = cm.fen();
                    const beforeBoard = beforeFen.split(" ")[0];
                    const beforeTurn = cm.turn;
                    const legals = cm.genLegalMoves();
                    if (!cm.moveSAN(san)) break;
                    const afterBoard = cm.fen().split(" ")[0];
                    let uci = "";
                    for (const lm of legals) {
                        const probe = new ChessMini(beforeFen);
                        probe.commitMove(lm);
                        if (probe.fen().split(" ")[0] === afterBoard) {
                            uci = lm.from + lm.to + (lm.promotion || "");
                            break;
                        }
                    }
                    steps.push({ beforeBoard, beforeTurn, san, uci });
                }
            }
            if (!steps.length && (pz.tcnMoveList || typeof pz.tcn === "string")) {
                const tcn = String(pz.tcnMoveList || pz.tcn || "");
                const cm2 = new ChessMini(initFen);
                for (let i = 0; i + 1 < tcn.length; i += 2) {
                    const st = applyTcn2(cm2, tcn.slice(i, i + 2));
                    if (!st) break;
                    steps.push(st);
                }
            }
            if (!steps.length && !pairArr && rawMovesStr.trim()) {
                const toks = rawMovesStr.trim().split(/\s+/).filter(Boolean);
                const cm3 = new ChessMini(initFen);
                for (const tok of toks) {
                    const beforeFen = cm3.fen();
                    const beforeBoard = beforeFen.split(" ")[0];
                    const beforeTurn = cm3.turn;
                    if (/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(tok)) {
                        const u = tok.toLowerCase();
                        if (!cm3.moveUCI(u)) break;
                        steps.push({ beforeBoard, beforeTurn, san: u, uci: u });
                    } else {
                        const legals = cm3.genLegalMoves();
                        if (!cm3.moveSAN(tok)) break;
                        const afterBoard = cm3.fen().split(" ")[0];
                        let uci = "";
                        for (const lm of legals) {
                            const probe = new ChessMini(beforeFen);
                            probe.commitMove(lm);
                            if (probe.fen().split(" ")[0] === afterBoard) {
                                uci = lm.from + lm.to + (lm.promotion || "");
                                break;
                            }
                        }
                        if (uci) steps.push({ beforeBoard, beforeTurn, san: tok, uci });
                    }
                }
            }
            if (steps.length) {
                _tempSolCache.stepsById[cKey] = steps;
                _tempSolCache.dirty = true;
                const sKeys = Object.keys(_tempSolCache.stepsById);
                if (sKeys.length > 500) {
                    for (let k = 0; k < 100; k++) delete _tempSolCache.stepsById[sKeys[k]];
                }
                for (let i = 0; i < steps.length; i++) {
                    const st = steps[i];
                    if (!st.uci) continue;
                    const rem = steps.slice(i);
                    const lastSan = rem[rem.length - 1]?.san || "";
                    let mate = null;
                    if (lastSan.endsWith("#") || st.san.endsWith("#")) {
                        const mMoves = Math.max(1, Math.ceil(rem.length / 2));
                        mate = (st.beforeTurn === "b") ? -mMoves : mMoves;
                    }
                    _tempSolCache.byBoard[`${st.beforeBoard}|${st.beforeTurn}`] = {
                        san: st.san,
                        uci: st.uci,
                        line: rem.map(x => x.uci).filter(Boolean),
                        mate,
                        evalWhite: mate !== null ? null : (st.beforeTurn === "b" ? -5.0 : 5.0)
                    };
                }
                const bKeys = Object.keys(_tempSolCache.byBoard);
                if (bKeys.length > 2500) {
                    for (let k = 0; k < 400; k++) delete _tempSolCache.byBoard[bKeys[k]];
                }
            } else {
                if (_tempSolCache.badKeys.size > 400) _tempSolCache.badKeys.clear();
                _tempSolCache.badKeys.add(cKey);
            }
            return steps;
        }

        function ingestChessComPuzzlePayload(payload, depth = 0, ctx = null) {
            if (!payload || typeof payload !== "object" || depth > 6) return 0;
            const stateCtx = ctx || { nodes: 0, maxNodes: 4000, objectsProcessed: 0, seen: new WeakSet() };
            if (stateCtx.nodes++ >= stateCtx.maxNodes || stateCtx.seen.has(payload)) return stateCtx.objectsProcessed;
            stateCtx.seen.add(payload);
            if (Array.isArray(payload)) {
                for (const item of payload) {
                    if (stateCtx.nodes >= stateCtx.maxNodes) break;
                    ingestChessComPuzzlePayload(item, depth + 1, stateCtx);
                }
                return stateCtx.objectsProcessed;
            }
            if (payload.initialFen || payload.fen || (payload.pgn && (payload.tcnMoveList || payload.id || payload.solution || payload.moves)) || payload.tcnMoveList) {
                stateCtx.objectsProcessed++;
                decodeRushPuzzleSteps(payload);
            }
            for (const v of Object.values(payload)) {
                if (stateCtx.nodes >= stateCtx.maxNodes) break;
                if (v && typeof v === "object") ingestChessComPuzzlePayload(v, depth + 1, stateCtx);
            }
            return stateCtx.objectsProcessed;
        }

        function parseChessComPuzzleText(txt, url = "") {
            if (typeof txt !== "string" || !txt || txt.length > CC_MAX_PUZZLE_PAYLOAD_BYTES) return 0;
            const head = txt.slice(0, 64).trimStart();
            if (!head.startsWith("{") && !head.startsWith("[")) return 0;
            if (!CC_PUZZLE_JSON_HINT_RE.test(txt)) return 0;
            const t0 = performance.now();
            try {
                const parsed = JSON.parse(txt);
                const objectsProcessed = ingestChessComPuzzlePayload(parsed);
                sfDbg("CC_PZ_PARSE", { url, bytes: txt.length, parseMs: Math.round((performance.now() - t0) * 10) / 10, objectsProcessed });
                return objectsProcessed;
            } catch (_) {
                return 0;
            }
        }

        function tryDecodeCcGzipPayload(str) {
            if (typeof str !== "string" || typeof DecompressionStream !== "function") return;
            const matches = str.match(/H4sI[A-Za-z0-9+/=]{16,}/g);
            if (!matches) return;
            for (const b64 of matches) {
                if (b64.length > CC_MAX_PUZZLE_GZIP_B64_LEN) continue;
                try {
                    const bin = atob(b64);
                    const bytes = new Uint8Array(bin.length);
                    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                    const ds = new DecompressionStream("gzip");
                    new Response(new Blob([bytes]).stream().pipeThrough(ds)).text().then((txt) => {
                        parseChessComPuzzleText(txt, "ws:gzip");
                    }).catch(() => {});
                } catch (_) {}
            }
        }

        function hookCcWsInstance(ws) {
            if (!ws || _hookedCcWs.has(ws)) return;
            _hookedCcWs.add(ws);
            try {
                ws.addEventListener("message", (ev) => {
                    try {
                        if (!ev || typeof ev.data !== "string" || !ev.data || ev.data.length > CC_MAX_PUZZLE_PAYLOAD_BYTES) return;
                        if (ev.data.includes("H4sI")) tryDecodeCcGzipPayload(ev.data);
                        if (!CC_PUZZLE_JSON_HINT_RE.test(ev.data)) return;
                        if (ev.data.includes("{")) {
                            const idx = ev.data.indexOf("{");
                            const aIdx = ev.data.indexOf("[");
                            const startIdx = (aIdx >= 0 && aIdx < idx) ? aIdx : idx;
                            if (startIdx >= 0) ingestChessComPuzzlePayload(JSON.parse(ev.data.slice(startIdx)));
                        }
                    } catch (_) {}
                });
            } catch (_) {}
        }

        function installChessComPuzzleHooks() {
            try {
                if (location.hostname.includes("lichess.org")) return;
                const OrigFetch = _pageWin.fetch;
                if (OrigFetch && !_wrappedFns.has(OrigFetch)) {
                    _wrappedFns.add(OrigFetch);
                    const wrappedFetch = function (...args) {
                        const input = args[0];
                        const p = OrigFetch.call(this || _pageWin, ...args);
                        try {
                            const url = typeof input === "string" ? input : (input?.url || "");
                            if (!url || CC_OWN_ENGINE_URL_RE.test(url)) return p;
                            const isPzUrl = CC_PUZZLE_URL_RE.test(url);
                            const isGqlUrl = !isPzUrl && isPuzzlePage() && CC_PUZZLE_GQL_RE.test(url);
                            if (isPzUrl || isGqlUrl) {
                                if (isPzUrl) _tempSolCache.inflightCount++;
                                const release = () => {
                                    if (isPzUrl) _tempSolCache.inflightCount = Math.max(0, _tempSolCache.inflightCount - 1);
                                };
                                p.then((res) => {
                                    try {
                                        if (!res || !res.ok || typeof res.clone !== "function") { release(); return; }
                                        const ct = res.headers?.get?.("content-type") || "";
                                        if (ct && !/json|text\/plain/i.test(ct)) { release(); return; }
                                        const cl = parseInt(res.headers?.get?.("content-length") || "0", 10) || 0;
                                        if (cl > CC_MAX_PUZZLE_PAYLOAD_BYTES) { release(); return; }
                                        return res.clone().text().then((txt) => {
                                            parseChessComPuzzleText(txt, url);
                                        }).catch(() => {}).finally(release);
                                    } catch (_) {
                                        release();
                                    }
                                }).catch(release);
                            }
                        } catch (_) {}
                        return p;
                    };
                    _wrappedFns.add(wrappedFetch);
                    assignPageFn(_pageWin, "fetch", wrappedFetch);
                }
                const XHRProto = _pageWin.XMLHttpRequest?.prototype;
                if (XHRProto && !_wrappedFns.has(XHRProto)) {
                    _wrappedFns.add(XHRProto);
                    const ccXhrUrls = new WeakMap();
                    const ccXhrActive = new WeakMap();
                    const origOpen = XHRProto.open;
                    const origSend = XHRProto.send;
                    if (typeof origOpen === "function") {
                        assignPageFn(XHRProto, "open", function (...args) {
                            try { ccXhrUrls.set(this, String(args[1] || "")); } catch (_) {}
                            return origOpen.call(this, ...args);
                        });
                    }
                    if (typeof origSend === "function") {
                        assignPageFn(XHRProto, "send", function (...args) {
                            try {
                                const u = ccXhrUrls.get(this);
                                if (u && !CC_OWN_ENGINE_URL_RE.test(u) && !ccXhrActive.get(this)) {
                                    const isPzUrl = CC_PUZZLE_URL_RE.test(u);
                                    const isGqlUrl = !isPzUrl && isPuzzlePage() && CC_PUZZLE_GQL_RE.test(u);
                                    if (isPzUrl || isGqlUrl) {
                                        ccXhrActive.set(this, true);
                                        if (isPzUrl) _tempSolCache.inflightCount++;
                                        let settled = false;
                                        const done = () => {
                                            if (settled) return;
                                            settled = true;
                                            ccXhrActive.delete(this);
                                            if (isPzUrl) _tempSolCache.inflightCount = Math.max(0, _tempSolCache.inflightCount - 1);
                                        };
                                        this.addEventListener("load", () => {
                                            try {
                                                if (this.status >= 200 && this.status < 300 && (this.responseType === "" || this.responseType === "text" || this.responseType === undefined)) {
                                                    const ct = typeof this.getResponseHeader === "function" ? (this.getResponseHeader("content-type") || "") : "";
                                                    if (!ct || /json|text\/plain/i.test(ct)) {
                                                        const txt = typeof this.responseText === "string" ? this.responseText : "";
                                                        parseChessComPuzzleText(txt, u);
                                                    }
                                                }
                                            } catch (_) {}
                                            done();
                                        }, { once: true });
                                        this.addEventListener("error", done, { once: true });
                                        this.addEventListener("abort", done, { once: true });
                                        this.addEventListener("timeout", done, { once: true });
                                        this.addEventListener("loadend", done, { once: true });
                                    }
                                }
                            } catch (_) {}
                            return origSend.call(this, ...args);
                        });
                    }
                }
            } catch (_) {}
        }

        function getChessComPuzzleSolutionObj(fen) {
            if (!fen || isCgSite()) return null;
            const now = performance.now();
            if (!_tempSolCache.dirty && fen === _tempSolCache.lastFen && (now - _tempSolCache.lastAt) < 200) {
                return _tempSolCache.lastObj;
            }
            _tempSolCache.dirty = false;
            _tempSolCache.lastAt = now;
            _tempSolCache.lastFen = fen;
            let outObj = null;
            const bPart = fen.split(" ")[0];
            const sPart = fen.split(" ")[1] || "w";
            try {
                const ratedRaw = localStorage.getItem("currentRatedPuzzle");
                if (ratedRaw && ratedRaw.length !== _tempSolCache.ratedLen) {
                    _tempSolCache.ratedLen = ratedRaw.length;
                    try { ingestChessComPuzzlePayload(JSON.parse(ratedRaw)); } catch (_) {}
                }
                const storeHit = _tempSolCache.byBoard[`${bPart}|${sPart}`] || null;
                if (storeHit && storeHit.uci) {
                    try {
                        if (new ChessMini(fen).moveUCI(storeHit.uci)) outObj = storeHit;
                    } catch (_) {}
                }
                const raw = !outObj ? localStorage.getItem("json_settings") : null;
                if (raw) {
                    if (!_tempSolCache.parsed || _tempSolCache.rawLen !== raw.length) {
                        _tempSolCache.parsed = JSON.parse(raw);
                        _tempSolCache.rawLen = raw.length;
                    }
                    const data = _tempSolCache.parsed;
                    const matchPuzzle = (pz) => {
                        if (!pz || (!pz.initialFen && !pz.fen && !pz.pgn)) return null;
                        const steps = decodeRushPuzzleSteps(pz);
                        for (let i = 0; i < steps.length; i++) {
                            if (steps[i].beforeBoard === bPart && steps[i].beforeTurn === sPart && steps[i].uci) {
                                const rem = steps.slice(i);
                                const lastSan = rem[rem.length - 1]?.san || "";
                                let mate = null;
                                if (lastSan.endsWith("#") || rem[0].san.endsWith("#")) {
                                    const mMoves = Math.max(1, Math.ceil(rem.length / 2));
                                    mate = (sPart === "b") ? -mMoves : mMoves;
                                }
                                const evalWhite = mate !== null ? null : (sPart === "b" ? -5.0 : 5.0);
                                return {
                                    san: rem[0].san,
                                    uci: rem[0].uci,
                                    line: rem.map(x => x.uci).filter(Boolean),
                                    mate,
                                    evalWhite
                                };
                            }
                        }
                        return null;
                    };
                    const challenges = data?.rushChallenges;
                    if (Array.isArray(challenges) && challenges.length) {
                        const latest = challenges[challenges.length - 1];
                        const puzzles = Array.isArray(latest?.puzzles) ? latest.puzzles : [];
                        if (typeof latest?.puzzleIndex === "number" && puzzles[latest.puzzleIndex]) {
                            outObj = matchPuzzle(puzzles[latest.puzzleIndex]);
                        }
                        if (!outObj) {
                            for (let c = challenges.length - 1; c >= 0 && !outObj; c--) {
                                const pzList = Array.isArray(challenges[c]?.puzzles) ? challenges[c].puzzles : [];
                                for (let i = pzList.length - 1; i >= 0; i--) {
                                    outObj = matchPuzzle(pzList[i]);
                                    if (outObj) break;
                                }
                            }
                        }
                    }
                    if (!outObj && data && typeof data === "object") {
                        for (const val of Object.values(data)) {
                            if (!val) continue;
                            if (Array.isArray(val)) {
                                for (let i = val.length - 1; i >= 0 && !outObj; i--) {
                                    if (val[i]?.initialFen || val[i]?.fen) outObj = matchPuzzle(val[i]);
                                    else if (Array.isArray(val[i]?.puzzles)) {
                                        for (let j = val[i].puzzles.length - 1; j >= 0; j--) {
                                            outObj = matchPuzzle(val[i].puzzles[j]);
                                            if (outObj) break;
                                        }
                                    }
                                }
                            } else if (typeof val === "object" && (val.initialFen || val.fen)) {
                                outObj = matchPuzzle(val);
                            }
                            if (outObj) break;
                        }
                    }
                }
            } catch (_) {}
            _tempSolCache.lastObj = outObj;
            return outObj;
        }

        function decodeLichessPuzzleItem(item) {
            if (!item) return;
            const pz = item.puzzle || item;
            const gm = item.game || {};
            const rawLine = Array.isArray(pz?.solution) ? pz.solution
                : (Array.isArray(pz?.line) ? pz.line
                : (typeof pz?.line === "string" ? pz.line.trim().split(/\s+/) : null));
            const sol = (rawLine && rawLine.length) ? rawLine.filter(Boolean) : null;
            if (!sol || !sol.length) return;
            const pId = pz.id || item.id || "";
            if (pId && _lichessSolStore.stepsById[pId]) return;

            const pgnFenM = (!pz.fen && !gm.fen && typeof gm.pgn === "string") ? gm.pgn.match(/\[FEN\s+"([^"]+)"\]/i) : null;
            let cm = new ChessMini(pz.fen || gm.fen || (pgnFenM ? pgnFenM[1] : null) || "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
            if (!pz.fen && gm.pgn) {
                const stripped = String(gm.pgn)
                    .replace(/\[[^\]]*\]/g, " ")
                    .replace(/\{[\s\S]*?\}/g, " ")
                    .replace(/\([^)]*\)/g, " ")
                    .replace(/\$\d+/g, " ")
                    .replace(/\d+\.+/g, " ");
                const toks = stripped.trim().split(/\s+/).filter(tok =>
                    tok && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(tok)
                );
                const initPly = typeof pz.initialPly === "number" ? pz.initialPly : (toks.length - 1);
                const postSetupCount = Math.min(toks.length, Math.max(0, initPly + 1));
                let okAll = true;
                for (let i = 0; i < postSetupCount; i++) {
                    if (!cm.moveSAN(toks[i])) { okAll = false; break; }
                }
                const firstUci = sol[0];
                const firstLegal = okAll && cm.genLegalMoves().some(m => (m.from + m.to + (m.promotion || "")) === firstUci);
                if (!firstLegal && postSetupCount > 0) {
                    const cmAlt = new ChessMini(gm.fen || "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
                    let okAlt = true;
                    for (let i = 0; i < postSetupCount - 1; i++) {
                        if (!cmAlt.moveSAN(toks[i])) { okAlt = false; break; }
                    }
                    if (okAlt && cmAlt.genLegalMoves().some(m => (m.from + m.to + (m.promotion || "")) === firstUci)) {
                        cm = cmAlt;
                    } else if (!okAll) {
                        return;
                    }
                }
            } else if (!pz.fen && Array.isArray(item.steps) && item.steps.length) {
                const plyStep = (typeof pz.initialPly === "number") ? item.steps.find(s => s && s.ply === pz.initialPly) : null;
                const targetStep = plyStep || item.steps[item.steps.length - 1];
                if (targetStep?.fen) cm = new ChessMini(targetStep.fen);
            }

            const steps = [];
            for (const uci of sol) {
                if (!uci || uci.length < 4) break;
                const beforeBoard = cm.fen().split(" ")[0];
                const beforeTurn = cm.turn;
                if (!cm.moveUCI(uci)) break;
                steps.push({ beforeBoard, beforeTurn, san: uci, uci });
            }
            if (!steps.length) return;
            if (pId) _lichessSolStore.stepsById[pId] = steps;

            const totalSteps = steps.length;
            for (let i = 0; i < totalSteps; i++) {
                const st = steps[i];
                const key = `${st.beforeBoard}|${st.beforeTurn}`;
                const rem = steps.slice(i);
                let mate = null;
                try {
                    const probe = new ChessMini(`${steps[totalSteps - 1].beforeBoard} ${steps[totalSteps - 1].beforeTurn} - - 0 1`);
                    if (probe.moveUCI(steps[totalSteps - 1].uci)) {
                        const oppLegals = probe.genLegalMoves();
                        const kChar = probe.turn === "w" ? "K" : "k";
                        const kIdx = probe.b.indexOf(kChar);
                        if (oppLegals.length === 0 && kIdx >= 0 && isAttackedBy(probe.b, kIdx, probe.turn !== "w")) {
                            const mMoves = Math.max(1, Math.ceil(rem.length / 2));
                            mate = (st.beforeTurn === "b") ? -mMoves : mMoves;
                        }
                    }
                } catch (_) {}
                _lichessSolStore.byBoard[key] = {
                    san: st.uci,
                    uci: st.uci,
                    line: rem.map(x => x.uci),
                    mate,
                    evalWhite: mate !== null ? null : (st.beforeTurn === "b" ? -5.0 : 5.0)
                };
            }
            const keys = Object.keys(_lichessSolStore.byBoard);
            if (keys.length > 2500) {
                for (let k = 0; k < 400; k++) delete _lichessSolStore.byBoard[keys[k]];
            }
        }

        function ingestLichessPuzzlePayload(payload, depth = 0) {
            if (!payload || typeof payload !== "object" || depth > 5) return;
            if (Array.isArray(payload)) {
                for (const item of payload) ingestLichessPuzzlePayload(item, depth + 1);
                return;
            }
            if (payload.puzzle && (Array.isArray(payload.puzzle.solution) || payload.puzzle.line)) {
                decodeLichessPuzzleItem(payload);
            } else if ((Array.isArray(payload.solution) || payload.line) && (payload.fen || payload.id)) {
                decodeLichessPuzzleItem(payload);
            }
            for (const v of Object.values(payload)) {
                if (v && typeof v === "object") ingestLichessPuzzlePayload(v, depth + 1);
            }
        }

        RT.ingestLichessPuzzlePayload = ingestLichessPuzzlePayload;
        RT.hookCcWsInstance = hookCcWsInstance;

        while (_lichessSolStore.pendingPayloads.length) {
            try { ingestLichessPuzzlePayload(_lichessSolStore.pendingPayloads.shift()); } catch (_) {}
        }

        function getLichessPuzzleSolutionObj(fen) {
            if (!fen || !isCgSite()) return null;
            const parts = fen.split(" ");
            const key = `${parts[0]}|${parts[1] || "w"}`;
            const hit = _lichessSolStore.byBoard[key] || null;
            if (!hit || !hit.uci) return null;
            try {
                const cm = new ChessMini(fen);
                if (!cm.moveUCI(hit.uci)) {
                    let epOk = false;
                    if (parts[3] === "-" && hit.uci.length === 4 && hit.uci[0] !== hit.uci[2]) {
                        const epProbe = parts.slice();
                        epProbe[3] = hit.uci.slice(2, 4);
                        try { epOk = new ChessMini(epProbe.join(" ")).moveUCI(hit.uci); } catch (_) {}
                    }
                    if (!epOk) return null;
                }
            } catch (_) {
                return null;
            }
            return hit;
        }

        function getPuzzleSolutionObj(fen) {
            if (!fen) return null;
            return isCgSite() ? getLichessPuzzleSolutionObj(fen) : getChessComPuzzleSolutionObj(fen);
        }

        function getChessComTempPuzzleSolution(fen) {
            const hit = getPuzzleSolutionObj(fen);
            if (!hit) return "--";
            return hit.uci && hit.san !== hit.uci ? `${hit.san} (${hit.uci})` : (hit.san || hit.uci || "--");
        }

        Object.assign(exports, {
            _tempSolCache,
            decodeRushPuzzleSteps,
            ingestChessComPuzzlePayload,
            tryDecodeCcGzipPayload,
            hookCcWsInstance,
            installChessComPuzzleHooks,
            getChessComPuzzleSolutionObj,
            decodeLichessPuzzleItem,
            ingestLichessPuzzlePayload,
            getLichessPuzzleSolutionObj,
            getPuzzleSolutionObj,
            getChessComTempPuzzleSolution
        });
    });

    // --- module: puzzles/puzzle-pace.js ---
    __BC.define("puzzles/puzzle-pace.js", function (module, exports, require) {
        const { state, settings } = require("core/state.js");
        const { _pageWin, isCgSite, getNormalizedPath, isLichessTrainingNoEnginePage, isMultiplayerPuzzlePage } = require("core/config.js");
        const { _lichessSolStore } = require("hooks/lichess-puzzles.js");
        const { parseClockStrMs } = require("analysis/clocks.js");
        const { ingestLichessPuzzlePayload } = require("puzzles/solution-reader.js");

        // --- PUZZLE PACE & BARELY BEAT ENGINE ---
        function readPuzzleBattleMetrics() {
            const path = (location.pathname || "").toLowerCase();
            const isBattle = path.includes("/battle") || path.includes("/racer");
            let remSec = null;
            const timerSel = isCgSite()
                ? ".puz-clock__time, .racer__clock, .storm__clock, .puz-clock, [class*='clock']"
                : ".battle-timer-component .timer-label-component, [class*='battle'] [class*='timer'], [class*='battle'] [class*='clock'], [class*='timer'], [class*='clock-time']";
            const tEls = document.querySelectorAll(timerSel);
            for (const el of tEls) {
                if (!el || el.offsetParent === null) continue;
                const ms = parseClockStrMs(el.textContent);
                if (ms !== null && ms <= 600000) {
                    remSec = ms / 1000;
                    break;
                }
            }
            if (remSec !== null && remSec > (state.pzBattleTotalSec || 180)) {
                state.pzBattleTotalSec = Math.ceil(remSec / 30) * 30;
            }

            let myScore = null, oppScore = null;
            if (isBattle) {
                if (isCgSite()) {
                    const tracks = Array.from(document.querySelectorAll(".racer__race__track, .racer__player, .puz-track__player"));
                    const nums = tracks.map(p => {
                        const m = (p.querySelector(".racer__race__score, .score, [class*='score']")?.textContent || "").trim().match(/^\d+$/);
                        return { p, v: m ? parseInt(m[0], 10) : null };
                    }).filter(x => x.v !== null);
                    const myIdx = nums.findIndex(x => x.p.classList.contains("racer__race__track--me") || x.p.classList.contains("is-me") || x.p.classList.contains("me"));
                    if (myIdx !== -1 && nums.length >= 2) {
                        myScore = nums[myIdx].v;
                        oppScore = Math.max(...nums.filter((_, i) => i !== myIdx).map(x => x.v));
                    }
                } else {
                    const ccCards = Array.from(document.querySelectorAll(".battle-player-details-playing-component"));
                    if (ccCards.length >= 2) {
                        const me = (
                            _pageWin.context?.user?.username ||
                            (typeof window !== "undefined" ? window.context?.user?.username : null) ||
                            _pageWin.chesscom?.user?.username ||
                            document.querySelector("[data-user-username], .nav-user-popover-username, nav a[href*='/member/']")?.textContent ||
                            ""
                        ).trim().toLowerCase();
                        const parsed = ccCards.map(el => {
                            const u = (el.querySelector(".battle-player-username")?.textContent || "").trim().toLowerCase();
                            const sTxt = (el.querySelector(".battle-player-details-playing-score")?.textContent || "").trim();
                            const v = /^\d+$/.test(sTxt) ? parseInt(sTxt, 10) : null;
                            return { u, v };
                        }).filter(x => x.v !== null);
                        if (parsed.length >= 2) {
                            let myIdx = me ? parsed.findIndex(x => x.u === me) : 0;
                            if (myIdx === -1) myIdx = 0;
                            myScore = parsed[myIdx].v;
                            oppScore = Math.max(...parsed.filter((_, i) => i !== myIdx).map(x => x.v));
                        }
                    }
                    if (myScore === null) {
                        const scoreCands = Array.from(document.querySelectorAll("[class*='battle'] [class*='score'], [class*='player-score'], [class*='scoreboard'] span, [class*='battle-header'] span, [class*='versus'] span"))
                            .filter(el => el.offsetParent !== null && el.children.length === 0 && /^\d{1,2}$/.test(el.textContent.trim()))
                            .map(el => ({ el, val: parseInt(el.textContent.trim(), 10), r: el.getBoundingClientRect() }));
                        if (scoreCands.length >= 2) {
                            const dedup = [];
                            for (const sc of scoreCands) {
                                if (!dedup.some(d => Math.hypot(d.r.left - sc.r.left, d.r.top - sc.r.top) < 12)) dedup.push(sc);
                            }
                            if (dedup.length >= 2) {
                                const pair = dedup.slice(0, 2);
                                const solved = state.pzSolvedCount || 0;
                                const d0 = Math.abs(pair[0].val - solved), d1 = Math.abs(pair[1].val - solved);
                                if (d0 <= d1) { myScore = pair[0].val; oppScore = pair[1].val; }
                                else { myScore = pair[1].val; oppScore = pair[0].val; }
                            }
                        }
                    }
                }
            }
            return { isBattle, remSec, myScore, oppScore };
        }

        function computePuzzleMoveDelayMs(bestMove, mateNum) {
            const moveIdx = state.pzMoveIdx || 0;
            const speed = settings.pzSpeed || "medium";
            const staticPresets = {
                instant: { firstMin: 0,    firstMax: 0,    nextMin: 0,    nextMax: 0    },
                fast:    { firstMin: 550,  firstMax: 1150, nextMin: 320,  nextMax: 720  },
                medium:  { firstMin: 1800, firstMax: 3400, nextMin: 950,  nextMax: 1950 },
                slow:    { firstMin: 4200, firstMax: 7800, nextMin: 2200, nextMax: 4400 }
            };
            const p = staticPresets[speed] || staticPresets.medium;
            const jitter = () => 0.80 + Math.random() * 0.42;
            const useBarelyBeat = Boolean(settings.pzBarelyBeat && isMultiplayerPuzzlePage());

            if (!useBarelyBeat) {
                if (speed === "instant") {
                    state.pzPaceTag = `Instant · M${moveIdx + 1}`;
                    return 0;
                }
                const lo = moveIdx === 0 ? p.firstMin : p.nextMin;
                const hi = moveIdx === 0 ? p.firstMax : p.nextMax;
                let base = lo + Math.random() * (hi - lo);
                if (mateNum === 1) base *= 0.82;
                const finalMs = Math.round(Math.max(180, base * (0.90 + Math.random() * 0.22)));
                state.pzPaceTag = `${speed[0].toUpperCase() + speed.slice(1)} · M${moveIdx + 1}`;
                return finalMs;
            }

            const m = readPuzzleBattleMetrics();
            const totalSec = state.pzBattleTotalSec || 180;
            const remSec = m.remSec !== null ? Math.max(2, m.remSec) : totalSec;
            const elapsedSec = Math.max(4, totalSec - remSec);
            const myS = m.myScore !== null ? m.myScore : (state.pzSolvedCount || 0);
            const oppS = m.oppScore !== null ? m.oppScore : myS;

            const lead = myS - oppS;
            const oppSecPerPuzzle = oppS >= 1
                ? Math.min(14, Math.max(2.2, elapsedSec / oppS))
                : Math.min(12, Math.max(6.5, (elapsedSec + 8) * 0.75));
            const oppRate = 1 / oppSecPerPuzzle;
            const predOppFinal = oppS + oppRate * remSec;

            let puzzleBudgetMs;
            if (remSec <= 14 && lead < 2) {
                puzzleBudgetMs = Math.min(1200, (remSec / Math.max(1, 2.5 - lead)) * 650);
            } else if (lead < 0) {
                const catchUpDiv = Math.max(1.6, 2.4 + Math.abs(lead) * 0.65);
                puzzleBudgetMs = Math.min(2600, (oppSecPerPuzzle * 1000) / catchUpDiv);
            } else if (lead === 0) {
                puzzleBudgetMs = Math.min(3400, oppSecPerPuzzle * 1000 * 0.55);
            } else if (lead <= 2) {
                const mult = lead === 1 ? 0.95 : 1.20;
                puzzleBudgetMs = oppSecPerPuzzle * 1000 * mult;
            } else {
                const excess = lead - 1.5;
                const slowMult = 1.40 + Math.min(1.80, excess * 0.35);
                puzzleBudgetMs = oppSecPerPuzzle * 1000 * slowMult;
            }

            const safeMaxPuzzleMs = Math.max(800, Math.min(24000, remSec * 420));
            const minFloor = lead <= 0 ? (speed === "instant" ? 0 : 220) : (lead <= 2 ? 750 : 2200);
            const moveRatio = moveIdx === 0 ? 0.68 : (0.28 + Math.random() * 0.12);
            let targetMs = Math.min(safeMaxPuzzleMs, Math.max(minFloor, puzzleBudgetMs)) * moveRatio * jitter();

            if (remSec <= 12 && lead < 2) {
                targetMs = Math.min(targetMs, moveIdx === 0 ? 680 : 380);
            }
            if (mateNum === 1 && lead <= 1) targetMs *= 0.78;

            const finalMs = Math.round(Math.max(lead <= 0 && speed === "instant" ? 0 : 140, targetMs));
            state.pzPaceTag = `${myS}v${oppS} (Est ${predOppFinal.toFixed(0)}) · M${moveIdx + 1}`;
            return finalMs;
        }

        function fetchLichessTrainingSolutionFallback() {
            if (!isLichessTrainingNoEnginePage()) return;
            const p = getNormalizedPath();
            let apiUrl = null, key = null;
            if (p === "/training/daily") {
                key = "daily";
                apiUrl = "https://lichess.org/api/puzzle/daily";
            } else {
                const mUrl = p.match(/^\/training\/([a-zA-Z0-9]{5,12})$/);
                let pzId = (mUrl && !/^(daily|themes|dashboard|coordinate|mix)$/i.test(mUrl[1])) ? mUrl[1] : null;
                if (!pzId) {
                    const links = document.querySelectorAll('a[href*="/training/"]');
                    for (const a of links) {
                        const href = a.getAttribute("href") || "";
                        const m = href.match(/^\/training\/([a-zA-Z0-9]{5,12})(?:[?#]|$)/);
                        if (m && !/^(daily|themes|dashboard|coordinate|mix)$/i.test(m[1])) {
                            pzId = m[1];
                            break;
                        }
                    }
                }
                if (pzId) {
                    key = pzId;
                    apiUrl = `https://lichess.org/api/puzzle/${pzId}`;
                }
            }
            if (!apiUrl || !key || _lichessSolStore.fetchedIds.has(key)) return;
            _lichessSolStore.fetchedIds.add(key);
            _lichessSolStore.inflightCount++;
            const done = () => { _lichessSolStore.inflightCount = Math.max(0, _lichessSolStore.inflightCount - 1); };
            try {
                const doFetch = _pageWin.fetch || window.fetch;
                if (typeof doFetch === "function") {
                    doFetch(apiUrl, { credentials: "same-origin" })
                        .then(r => {
                            if (!r || !r.ok) { _lichessSolStore.fetchedIds.delete(key); return null; }
                            return r.json();
                        })
                        .then(j => { if (j) ingestLichessPuzzlePayload(j); })
                        .catch(() => { _lichessSolStore.fetchedIds.delete(key); })
                        .finally(done);
                    return;
                }
            } catch (_) {}
            done();
        }

        Object.assign(exports, {
            readPuzzleBattleMetrics,
            computePuzzleMoveDelayMs,
            fetchLichessTrainingSolutionFallback
        });
    });

    // --- module: automation/hover-premove.js ---
    __BC.define("automation/hover-premove.js", function (module, exports, require) {
        const { RT } = require("core/runtime.js");
        const { state, settings } = require("core/state.js");
        const { _pageWin, isWcSite, isCgSite, isMobileDevice, isPuzzlePage, isAutoMoveOn, isSimMouseOn, getMainBoardEl, isCcPartnerBoardEl, getActiveGame, isBoardFlipped } = require("core/config.js");
        const { _wsState, _cgDocMoves, _cgDocUps } = require("hooks/ws-capture.js");
        const { stripFenPocket, getRawBoardFEN, sanitizeFEN, fenToBoard64 } = require("chess/board-fen.js");
        const { ChessMini } = require("chess/chess-mini.js");
        const { readRawClocks } = require("analysis/clocks.js");
        const { Visuals, isLiveGameActive } = require("visuals/visual-manager.js");
        const { SimCursor } = require("visuals/sim-cursor.js");
        const { isBlunderGuardActive, PromoVisual } = require("visuals/grade-promo-visuals.js");
        const { getScrambleConfig, getFlagOppConfig, isFlagOppActive, isUserTurn } = require("analysis/dispatch.js");
        const { getEffectiveMouseSettings } = require("features/studio-mods.js");
        const playCgDomClickMove = (...args) => require("automation/move-executor.js").playCgDomClickMove(...args);
        const checkBlunderGuard = (...args) => require("automation/move-executor.js").checkBlunderGuard(...args);
        const findSafeUnguardedMove = (...args) => require("automation/move-executor.js").findSafeUnguardedMove(...args);
        const triggerBlunderGuardPause = (...args) => require("automation/move-executor.js").triggerBlunderGuardPause(...args);

        function nextExecToken() {
            state._moveExecSeq = (state._moveExecSeq || 0) + 1;
            return { seq: state._moveExecSeq, sess: state._gameSessionSeq || 0, path: location.pathname };
        }

        function isExecActive(tok, opts = {}) {
            if (!tok) return true;
            if ((state._moveExecSeq || 0) !== tok.seq) return false;
            if ((state._gameSessionSeq || 0) !== tok.sess) return false;
            if (tok.path && location.pathname !== tok.path) return false;
            if (opts.checkTurn !== false) {
                const g = getActiveGame();
                if (!g || !isUserTurn(g)) return false;
            }
            if (opts.checkSim && !isSimMouseOn()) return false;
            return true;
        }

        // Single source of truth for mouse drag/move durations (shared by dispatch lead-time, move-executor, hover & premove).
        function computeDragTiming(startPt, fromPt, toPt, boardWidth = 440, opts = {}) {
            const sqW = Math.max(24, (Number.isFinite(boardWidth) && boardWidth > 0 ? boardWidth : 440) / 8);
            const preDist = (startPt && fromPt && Number.isFinite(fromPt.x) && Number.isFinite(startPt.x))
                ? Math.hypot(fromPt.x - startPt.x, fromPt.y - startPt.y) : 100;
            const dragDist = (fromPt && toPt && Number.isFinite(toPt.x) && Number.isFinite(fromPt.x))
                ? Math.hypot(toPt.x - fromPt.x, toPt.y - fromPt.y) : 120;
            const totalDistPx = preDist + dragDist;
            const distRatio = Math.min(1, totalDistPx / Math.max(220, sqW * 11));
            const fitts = (d, base, slope) => base + slope * Math.log2(1 + (Number.isFinite(d) ? d : 120) / sqW);
            const isFs = Boolean(opts.fullSend);
            const isScr = Boolean(opts.isScramble);
            const det = Boolean(opts.deterministic);
            const jit = (spread) => det ? 1.0 : Math.max(0.84, Math.min(1.22, SimCursor._logNorm(1.0, spread)));
            const dwellMult = Math.min(2.0, Math.max(0.3, parseFloat(settings.mmDwellMult) || 1.0));

            let preMs, dragMs, dwellMs, relMs;
            if (isFs) {
                preMs = Math.min(22, Math.max(8, preDist / 16.0));
                dragMs = Math.min(26, Math.max(10, dragDist / 15.0));
                dwellMs = 1;
                relMs = 1;
            } else if (isScr) {
                const sj = det ? 1.0 : Math.max(0.84, Math.min(1.18, SimCursor._logNorm(1.0, 0.10)));
                preMs = Math.min(42, Math.max(10, preDist / 7.0)) * sj;
                dragMs = Math.min(48, Math.max(12, dragDist / 6.5)) * sj;
                dwellMs = det ? 4 : Math.round((2 + Math.random() * 3) * dwellMult);
                relMs = det ? 3 : Math.round(2 + Math.random() * 2);
            } else if (opts.kind === "hover") {
                const hj = det ? 1.0 : SimCursor._clamp(SimCursor._logNorm(1.0, 0.16), 0.78, 1.34);
                preMs = fitts(preDist, 50, 38) * hj;
                dragMs = fitts(dragDist, 54, 40) * hj;
                dwellMs = det ? 26 : Math.round(SimCursor._clamp(SimCursor._logNorm(26, 0.32), 14, 58));
                relMs = det ? 16 : 16;
            } else if (opts.kind === "premove") {
                const ultra = Boolean(opts.ultraFast);
                const fast = Boolean(opts.fast);
                const pj = det ? 1.0 : SimCursor._clamp(SimCursor._logNorm(1.0, 0.15), 0.76, 1.34);
                preMs = ultra ? SimCursor._clamp(preDist / 4.2, 18, 48)
                    : (fast ? Math.max(22, preDist / 2.8, fitts(preDist, 16, 20)) : Math.max(40, preDist / 2.0, fitts(preDist, 40, 28)) * pj);
                dragMs = ultra ? SimCursor._clamp(dragDist / 4.0, 20, 52)
                    : (fast ? Math.max(26, dragDist / 2.6, fitts(dragDist, 20, 22)) : Math.max(48, dragDist / 1.9, fitts(dragDist, 44, 32)) * pj);
                dwellMs = ultra ? (det ? 5 : Math.round(3 + Math.random() * 4)) : (fast ? (det ? 10 : Math.round(7 + Math.random() * 7)) : (det ? 18 : Math.round(SimCursor._clamp(SimCursor._logNorm(18, 0.32), 10, 42))));
                relMs = ultra ? (det ? 4 : Math.round(3 + Math.random() * 4)) : (fast ? (det ? 8 : Math.round(5 + Math.random() * 6)) : (det ? 14 : Math.round(SimCursor._clamp(SimCursor._logNorm(14, 0.32), 8, 34))));
            } else if (opts.kind === "variant") {
                preMs = Math.max(90, preDist / 1.45, fitts(preDist, 75, 46));
                dragMs = Math.max(105, dragDist / 1.35, fitts(dragDist, 85, 50));
                dwellMs = 28;
                relMs = 26;
            } else {
                preMs = Math.max(110, preDist / 1.25, fitts(preDist, 92, 60)) * jit(0.12);
                dragMs = Math.max(125, dragDist / 1.15, fitts(dragDist, 102, 66)) * jit(0.12);
                dwellMs = det ? 34 : Math.round(Math.min(68, Math.max(20, SimCursor._logNorm(34, 0.30))) * dwellMult);
                relMs = det ? 26 : Math.round(Math.min(54, Math.max(14, SimCursor._logNorm(26, 0.30))));
            }
            let speedDiv = 1.0;
            let settleEstMs = 0;
            if (opts.applySpeed && !isFs && !opts.ultraFast) {
                try {
                    const effM = getEffectiveMouseSettings();
                    const bio = SimCursor.getBiomechanicalContext();
                    speedDiv = Math.min(2.5, Math.max(0.4, parseFloat(effM.mmSpeedMult) || 1.0)) * (bio?.speedFactor || 1.0);
                } catch (_) {}
                if (!isScr && !opts.noSettle && !det) settleEstMs = 12;
            }
            const wallPreMs = Math.max(isFs ? 8 : 18, preMs / speedDiv);
            const wallDragMs = Math.max(isFs ? 8 : 18, dragMs / speedDiv);
            return {
                preMs: opts.applySpeed ? wallPreMs : preMs,
                dragMs: opts.applySpeed ? wallDragMs : dragMs,
                dwellMs,
                relMs,
                totalMs: Math.round(wallPreMs + dwellMs + wallDragMs + relMs + settleEstMs),
                preDist,
                dragDist,
                totalDistPx,
                sqW,
                distRatio
            };
        }

        // --- BIOMECHANICAL TRAJECTORY DISPATCHER ---
        function dispatchCurvedMouseSteps(startPt, endPt, totalMs, onMovePt, onDone, onAbort = null, opts = {}) {
            SimCursor.cancelCoast();
            SimCursor.cancelIdle();
            if (!isSimMouseOn() || !Number.isFinite(endPt?.x) || !Number.isFinite(endPt?.y)) {
                SimCursor.active = false;
                if (onAbort) onAbort();
                else if (Number.isFinite(endPt?.x) && Number.isFinite(endPt?.y) && onDone) onDone();
                return;
            }
            const myGen = (SimCursor._moveGen = (SimCursor._moveGen || 0) + 1);
            const isStillCurrent = () => myGen === SimCursor._moveGen && isSimMouseOn() && (typeof opts.isCurrent !== "function" || opts.isCurrent());
            const liveStart = SimCursor.getLivePt();
            const sx = Number.isFinite(startPt?.x) ? startPt.x : liveStart.x;
            const sy = Number.isFinite(startPt?.y) ? startPt.y : liveStart.y;
            const dx = endPt.x - sx, dy = endPt.y - sy;
            const dist = Math.hypot(dx, dy);
            if (dist < 2) {
                state._simMouse = { x: endPt.x, y: endPt.y, at: performance.now() };
                SimCursor.move(endPt.x, endPt.y, false);
                try { onMovePt(endPt.x, endPt.y); } catch (_) {}
                if (onDone) try { onDone(); } catch (_) {}
                return;
            }

            const isMarkStroke = opts.kind === "mark";
            const effM = getEffectiveMouseSettings();
            const perf = SimCursor.getPerfProfile();
            const bio = SimCursor.getBiomechanicalContext();
            const spdM = Math.min(2.5, Math.max(0.4, parseFloat(effM.mmSpeedMult) || 1.0)) * bio.speedFactor;
            const arcM = Math.min(2.0, Math.max(0.0, parseFloat(effM.mmArcMult) ?? 1.05)) * bio.arcFactor;
            const overProb = Math.min(1.0, Math.max(0.0, (parseFloat(effM.mmOvershootRate) ?? 48) / 100)) * bio.overshootFactor;
            const tremM = Math.min(2.0, Math.max(0.0, parseFloat(effM.mmTremorMult) ?? 1.0)) * bio.tremorFactor * perf.tremorGain;
            const zigPct = isMarkStroke ? 0 : Math.min(100, Math.max(0, parseFloat(effM.mmZigZag) || 0)) / 100;
            const zigAmp = zigPct > 0 ? Math.min(18, dist * 0.085) * zigPct * (0.7 + Math.random() * 0.6) : 0;
            const zigCycles = 2.5 + Math.random() * 2.5;

            const len = dist || 1;
            const ux = dx / len, uy = dy / len;
            const nx = -uy, ny = ux;
            const minDur = opts.ultraFast ? 8 : 18;
            const dur = (Number.isFinite(totalMs) && totalMs > 0) ? Math.max(minDur, (opts.ultraFast || opts.preScaled) ? totalMs : (totalMs / spdM)) : 70;
            const hand = SimCursor._handSide || 1;

            // Dual-pivot anatomical arc model:
            //   short strokes (<= 100px) dominated by wrist arc; long strokes (>= 220px) blend elbow/forearm sweep.
            const elbowBlend = Math.min(1, Math.max(0, (dist - 90) / 180));
            const vw = window.innerWidth || 1280;
            const vh = window.innerHeight || 720;
            const wristX = vw * (0.5 + 0.22 * hand);
            const wristY = vh * 1.18;
            const elbowX = vw * (0.5 + 0.34 * hand);
            const elbowY = vh * 1.56;
            const pivotX = wristX * (1 - elbowBlend) + elbowX * elbowBlend;
            const pivotY = wristY * (1 - elbowBlend) + elbowY * elbowBlend;
            const rx = sx - pivotX, ry = sy - pivotY;
            const crossPivot = rx * dy - ry * dx;
            const bioSign = crossPivot >= 0 ? -1 : 1;
            const sign = Math.random() < 0.80 ? bioSign : -bioSign;

            // Blend residual velocity for smooth continuous handoff between chained segments (disabled on arrow marks to avoid loop-backs).
            const carryX = isMarkStroke ? 0 : Math.max(-1.2, Math.min(1.2, (SimCursor._vx || 0) * 14));
            const carryY = isMarkStroke ? 0 : Math.max(-1.2, Math.min(1.2, (SimCursor._vy || 0) * 14));
            const arcScale = isMarkStroke
                ? (0.01 + Math.random() * 0.015)
                : (0.035 + Math.random() * 0.09) * (1 + elbowBlend * 0.18);
            const arc1 = sign * Math.min(isMarkStroke ? 5 : 36, dist * arcScale) * arcM;
            const arc2 = sign * Math.min(isMarkStroke ? 3 : 20, dist * (isMarkStroke ? 0.01 : (0.015 + Math.random() * 0.055))) * arcM;
            const t1 = 0.24 + Math.random() * 0.10;
            const t2 = 0.64 + Math.random() * 0.12;

            // Smooth overlapping corrective submovements (gentle human overshoot & soft landing)
            const allowSub1 = perf.maxSubmovements >= 1 && dist >= 80 && Math.random() < overProb && opts.kind !== "mark";
            const allowSub2 = allowSub1 && perf.maxSubmovements >= 2 && dist >= 180 && Math.random() < Math.min(0.32, overProb * 0.45);
            const overMag1 = allowSub1 ? SimCursor._clamp(SimCursor._gauss() * 2.6 + 3.6, -4, 9) : 0;
            const overSide1 = allowSub1 ? SimCursor._clamp(SimCursor._gauss() * 2.2, -5.5, 5.5) : 0;
            const aim1X = endPt.x + ux * overMag1 + nx * overSide1;
            const aim1Y = endPt.y + uy * overMag1 + ny * overSide1;
            const adx1 = aim1X - sx, ady1 = aim1Y - sy;

            const overMag2 = allowSub2 ? SimCursor._clamp(SimCursor._gauss() * 1.1 - 0.9, -3.2, 2.2) : 0;
            const overSide2 = allowSub2 ? SimCursor._clamp(SimCursor._gauss() * 1.0, -2.5, 2.5) : 0;
            const aim2X = endPt.x + ux * overMag2 + nx * overSide2;
            const aim2Y = endPt.y + uy * overMag2 + ny * overSide2;

            const p1x = sx + adx1 * t1 + nx * arc1 + carryX * 10;
            const p1y = sy + ady1 * t1 + ny * arc1 + carryY * 10;
            const p2x = sx + adx1 * t2 + nx * arc2;
            const p2y = sy + ady1 * t2 + ny * arc2;

            const tSub1 = allowSub2 ? (0.52 + Math.random() * 0.08) : (0.58 + Math.random() * 0.12);
            const tSub2 = 0.76 + Math.random() * 0.08;
            const alpha1 = dist >= 150 ? (0.78 + Math.random() * 0.16) : (0.86 + Math.random() * 0.16);
            const alpha2 = 0.85 + Math.random() * 0.14;
            const minJerk = (w) => w * w * w * (10 + w * (-15 + 6 * w));

            const tremorScale = Math.min(0.65, Math.max(0.18, dist / 280)) * tremM * (isMarkStroke ? 0.20 : 1.0);
            const respFreqHz = 1.1 + Math.random() * 0.9;
            const respPhase = Math.random() * Math.PI * 2;
            const settlePauseMs = (!opts.noSettle && allowSub1 && dist >= 120 && dur >= 140) ? Math.round(8 + Math.random() * 14) : 0;

            let tStart = null, prevTs = null, rafId = 0, rafBackupTimer = 0, settleTimer = 0, lastEmitAt = 0;
            let velX = 0, velY = 0, finished = false;
            SimCursor.active = true;
            SimCursor._activeSince = performance.now();

            const cleanupTimers = () => {
                if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
                if (rafBackupTimer) { clearTimeout(rafBackupTimer); rafBackupTimer = 0; }
                if (settleTimer) { clearTimeout(settleTimer); settleTimer = 0; }
            };

            const frame = (ts) => {
                if (finished) return;
                rafId = 0;
                if (rafBackupTimer) { clearTimeout(rafBackupTimer); rafBackupTimer = 0; }
                if (!isStillCurrent()) {
                    finished = true;
                    cleanupTimers();
                    if (myGen === SimCursor._moveGen) SimCursor.active = false;
                    if (onAbort) try { onAbort(); } catch (_) {}
                    return;
                }
                if (document.hidden) {
                    finished = true;
                    cleanupTimers();
                    const fx = Math.round(endPt.x * 2) / 2;
                    const fy = Math.round(endPt.y * 2) / 2;
                    state._simMouse = { x: fx, y: fy, at: performance.now() };
                    if (myGen === SimCursor._moveGen) SimCursor.active = false;
                    if (onDone) try { onDone(); } catch (_) {}
                    return;
                }
                const now = Number.isFinite(ts) ? ts : performance.now();
                if (tStart === null) { tStart = now; prevTs = now; }
                const dt = Math.max(1, Math.min(50, now - prevTs));
                prevTs = now;
                const rawT = Math.max(0, Math.min(1, (now - tStart) / dur));
                // Natural minimum-jerk sweep with gentle early peak & smooth braking tail
                const warp = Math.pow(rawT, alpha1);
                const s1 = minJerk(Math.max(0, Math.min(1, warp)));
                const omt = 1 - s1;
                const bx = omt * omt * omt * sx + 3 * omt * omt * s1 * p1x + 3 * omt * s1 * s1 * p2x + s1 * s1 * s1 * aim1X;
                const by = omt * omt * omt * sy + 3 * omt * omt * s1 * p1y + 3 * omt * s1 * s1 * p2y + s1 * s1 * s1 * aim1Y;

                let corrX = 0, corrY = 0;
                if (allowSub1 && rawT > tSub1) {
                    const u2 = Math.max(0, Math.min(1, (rawT - tSub1) / (1 - tSub1)));
                    const s2 = minJerk(Math.pow(u2, alpha2));
                    const target1X = allowSub2 ? aim2X : endPt.x;
                    const target1Y = allowSub2 ? aim2Y : endPt.y;
                    corrX += (target1X - aim1X) * s2;
                    corrY += (target1Y - aim1Y) * s2;
                }
                if (allowSub2 && rawT > tSub2) {
                    const u3 = Math.max(0, Math.min(1, (rawT - tSub2) / (1 - tSub2)));
                    const s3 = minJerk(u3);
                    corrX += (endPt.x - aim2X) * s3;
                    corrY += (endPt.y - aim2Y) * s3;
                }

                // Subtle low-pass sensor/hand imperfection without high-frequency buzzing wobble
                const ou = SimCursor._stepOU(dt, 0.24 * tremorScale, 72);
                const slowOu = perf.dualTremor ? SimCursor._stepSlowOU(dt, 0.16 * tremorScale, 280) : { x: 0, y: 0 };
                const smoothK = 1 - Math.exp(-dt / 42);
                velX += (ou.x - velX) * smoothK;
                velY += (ou.y - velY) * smoothK;

                const tSec = (now - tStart) * 0.001;
                const respOsc = perf.dualTremor ? Math.sin(tSec * Math.PI * 2 * respFreqHz + respPhase) * 0.18 * tremorScale : 0;
                const env = rawT < 0.98 ? Math.sin(Math.PI * rawT) : 0;
                const zigWave = zigAmp > 0 ? Math.sin(rawT * Math.PI * zigCycles) * zigAmp * env : 0;

                let x = bx + corrX + (velX + slowOu.x * 0.4 + nx * respOsc) * env + nx * zigWave;
                let y = by + corrY + (velY + slowOu.y * 0.4 + ny * respOsc * 0.75) * env + ny * zigWave;

                if (!Number.isFinite(x) || !Number.isFinite(y)) {
                    x = endPt.x;
                    y = endPt.y;
                }

                // Always render the visual cursor smoothly at full native refresh rate (60/120/144Hz);
                // gate only the synthetic DOM event dispatch cadence.
                const visDt = Math.max(1, dt);
                SimCursor._vx = (x - (state._simMouse?.x ?? x)) / visDt;
                SimCursor._vy = (y - (state._simMouse?.y ?? y)) / visDt;
                state._simMouse = { x, y, at: now };
                SimCursor.move(x, y, true);

                const pollGap = perf.pollMinMs + Math.random() * perf.pollSpanMs;
                if (rawT >= 1 || !lastEmitAt || (now - lastEmitAt) >= pollGap) {
                    const qx = Math.round(x * 10) / 10;
                    const qy = Math.round(y * 10) / 10;
                    lastEmitAt = now;
                    try { onMovePt(qx, qy); } catch (_) {}
                }

                if (rawT < 1) {
                    rafBackupTimer = setTimeout(() => {
                        if (!finished && myGen === SimCursor._moveGen) frame(performance.now());
                    }, Math.max(55, Math.min(200, Math.round(dur + 45))));
                    rafId = requestAnimationFrame(frame);
                } else {
                    const finishAtTarget = () => {
                        if (finished) return;
                        finished = true;
                        cleanupTimers();
                        if (!isStillCurrent()) {
                            if (myGen === SimCursor._moveGen) SimCursor.active = false;
                            if (onAbort) try { onAbort(); } catch (_) {}
                            return;
                        }
                        const fx = Math.round(endPt.x * 2) / 2;
                        const fy = Math.round(endPt.y * 2) / 2;
                        state._simMouse = { x: fx, y: fy, at: performance.now() };
                        SimCursor.move(fx, fy, false);
                        if (myGen === SimCursor._moveGen) SimCursor.active = false;
                        if (onDone) try { onDone(); } catch (_) {}
                    };
                    if (settlePauseMs > 0) settleTimer = setTimeout(finishAtTarget, settlePauseMs);
                    else finishAtTarget();
                }
            };
            rafBackupTimer = setTimeout(() => {
                if (!finished && myGen === SimCursor._moveGen) frame(performance.now());
            }, Math.max(70, Math.min(220, Math.round(dur + 55))));
            rafId = requestAnimationFrame(frame);
            return myGen;
        }

        function getActiveBoardEl() {
            if (isCgSite()) {
                return document.querySelector(".puzzle__board cg-board, .puz-board cg-board, .storm__board cg-board, .racer__board cg-board, .round__app__board cg-board, cg-board");
            }
            return (state.board?.isConnected && !isCcPartnerBoardEl(state.board)) ? state.board : getMainBoardEl();
        }

        // Returns a strictly off-board unplayable point (clamped inside viewport) so an aborted drag can NEVER trigger a legal move.
        function getOffBoardCancelPt(boardEl, refPt = null) {
            const b = boardEl || getActiveBoardEl();
            const rect = b?.getBoundingClientRect?.();
            const vw = window.innerWidth || 1280;
            const vh = window.innerHeight || 720;
            if (!rect || !rect.width || !rect.height) {
                return { x: Math.max(4, Math.min(vw - 4, 12)), y: Math.max(4, Math.min(vh - 4, 12)) };
            }
            const ry = Number.isFinite(refPt?.y) ? Math.max(rect.top, Math.min(rect.bottom, refPt.y)) : (rect.top + rect.height * 0.5);
            const rx = Number.isFinite(refPt?.x) ? Math.max(rect.left, Math.min(rect.right, refPt.x)) : (rect.left + rect.width * 0.5);
            if (rect.left >= 28) return { x: Math.max(6, rect.left - 24), y: ry };
            if (vw - rect.right >= 28) return { x: Math.min(vw - 6, rect.right + 24), y: ry };
            if (rect.top >= 28) return { x: rx, y: Math.max(6, rect.top - 24) };
            if (vh - rect.bottom >= 28) return { x: rx, y: Math.min(vh - 6, rect.bottom + 24) };
            return { x: Math.max(2, rect.left - 12), y: Math.max(2, rect.top - 12) };
        }

        function getBoardGridEl(boardEl) {
            if (!boardEl) return null;
            if (boardEl.classList?.contains?.("TheBoard-layers")) {
                const sqLayer = boardEl.querySelector?.(".TheBoard-squares");
                if (sqLayer) {
                    const sr = sqLayer.getBoundingClientRect?.();
                    if (sr && sr.width >= 64 && sr.height >= 64) return sqLayer;
                }
            }
            return boardEl;
        }

        function getSqClientPt(boardEl, sq, mode = "center") {
            if (!boardEl || !sq || sq.length < 2) return null;
            const gridEl = getBoardGridEl(boardEl);
            const rect = gridEl.getBoundingClientRect();
            if (!rect.width || !rect.height) return null;
            const flipped = isBoardFlipped(boardEl);
            const sqW = rect.width / 8, sqH = rect.height / 8;
            const f = sq.charCodeAt(0) - 97, r = parseInt(sq[1], 10) - 1;
            const col = flipped ? (7 - f) : f;
            const row = flipped ? r : (7 - r);
            let ox = 0, oy = 0;
            if (mode === "jitter") {
                ox = ((Math.random() + Math.random()) * 0.5 - 0.5) * sqW * 0.40;
                oy = ((Math.random() + Math.random()) * 0.5 - 0.5) * sqH * 0.40;
            } else if (mode === "hover") {
                const ang = Math.random() * Math.PI * 2;
                const rad = 0.08 + Math.random() * 0.14;
                ox = Math.cos(ang) * sqW * rad;
                oy = Math.sin(ang) * sqH * rad;
            }
            return { x: rect.left + (col + 0.5) * sqW + ox, y: rect.top + (row + 0.5) * sqH + oy };
        }

        function watchCgPromoChoice(uci) {
            if (!uci || uci.length <= 4) return;
            const pMap = { q: "queen", r: "rook", b: "bishop", n: "knight" };
            const role = pMap[uci[4].toLowerCase()] || "queen";
            const startSess = state._gameSessionSeq || 0;
            const startPath = location.pathname;
            let tries = 0;
            const pollPromo = () => {
                if ((state._gameSessionSeq || 0) !== startSess || location.pathname !== startPath) return;
                const choice = document.querySelector(`#promotion-choice piece.${role}, .promotion-choice piece.${role}`);
                if (choice) {
                    if (isSimMouseOn() && !isMobileDevice() && !document.hidden) {
                        SimCursor.clickElement(choice, { tag: "promo", fast: true, rawMouseClick: true });
                        return;
                    }
                    const cr = choice.getBoundingClientRect();
                    const cx = cr.left + cr.width / 2, cy = cr.top + cr.height / 2;
                    const mk = (tp, b) => SimCursor.createMouseEvent(tp, { bubbles: true, cancelable: true, composed: true, view: _pageWin, clientX: cx, clientY: cy, button: 0, buttons: b });
                    RT.syntheticActive = true;
                    try {
                        const md = mk("mousedown", 1), mu = mk("mouseup", 0), ck = mk("click", 0);
                        if (md) choice.dispatchEvent(md);
                        if (mu) choice.dispatchEvent(mu);
                        if (ck) choice.dispatchEvent(ck);
                    } finally { RT.syntheticActive = false; }
                    return;
                }
                if (++tries < 30) setTimeout(pollPromo, 40);
            };
            setTimeout(pollPromo, 15);
        }

        function dismissStaleCcPromo() {
            const containers = PromoVisual.findContainers();
            for (const cont of containers) {
                const closeBtn = cont.querySelector(".close-button, [class*='close']");
                if (closeBtn) {
                    try { closeBtn.click(); } catch (_) {}
                }
            }
            PromoVisual.clear();
        }

        function watchCcPromoChoice(uci) {
            if (isCgSite()) return;
            const promoChar = (uci && uci.length > 4) ? uci[4].toLowerCase() : (PromoVisual.getRecommendedPromoChar() || "q");
            const startSess = state._gameSessionSeq || 0;
            const startPath = location.pathname;
            let tries = 0;
            let clickedOnce = false;
            const clickTarget = (target) => {
                const tr = target.getBoundingClientRect();
                if (!tr.width || !tr.height) return false;
                const cx = tr.left + tr.width / 2, cy = tr.top + tr.height / 2;
                const init0 = { bubbles: true, cancelable: true, composed: true, view: _pageWin, clientX: cx, clientY: cy, button: 0, buttons: 0 };
                const init1 = { ...init0, buttons: 1 };
                try {
                    const pd = SimCursor.createPointerEvent("pointerdown", { ...init1, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0.5 });
                    if (pd) target.dispatchEvent(pd);
                    const md = SimCursor.createMouseEvent("mousedown", init1);
                    if (md) target.dispatchEvent(md);
                    const pu = SimCursor.createPointerEvent("pointerup", { ...init0, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
                    if (pu) target.dispatchEvent(pu);
                    const mu = SimCursor.createMouseEvent("mouseup", init0);
                    if (mu) target.dispatchEvent(mu);
                    const ck = SimCursor.createMouseEvent("click", init0);
                    if (ck) target.dispatchEvent(ck);
                } catch (_) {}
                return true;
            };
            const pollPromo = () => {
                if ((state._gameSessionSeq || 0) !== startSess || location.pathname !== startPath) return;
                const containers = PromoVisual.findContainers();
                if (containers.length) {
                    for (const cont of containers) {
                        const target = PromoVisual.matchPieceEl(cont, promoChar);
                        if (target) {
                            if (isSimMouseOn() && !isMobileDevice() && !document.hidden && !clickedOnce) {
                                clickedOnce = true;
                                SimCursor.clickElement(target, {
                                    tag: "promo",
                                    fast: true,
                                    rawMouseClick: true,
                                    onDone: () => {
                                        if ((state._gameSessionSeq || 0) !== startSess || location.pathname !== startPath) return;
                                        PromoVisual.clear();
                                        setTimeout(() => {
                                            if ((state._gameSessionSeq || 0) !== startSess || location.pathname !== startPath) return;
                                            const stillOpen = PromoVisual.findContainers();
                                            if (stillOpen.length) {
                                                const t2 = PromoVisual.matchPieceEl(stillOpen[0], promoChar);
                                                if (t2) clickTarget(t2);
                                                setTimeout(() => {
                                                    if ((state._gameSessionSeq || 0) === startSess && PromoVisual.findContainers().length) dismissStaleCcPromo();
                                                }, 120);
                                            }
                                        }, 55);
                                    }
                                });
                                return;
                            }
                            if (clickTarget(target)) {
                                PromoVisual.clear();
                                if (!clickedOnce) {
                                    clickedOnce = true;
                                    setTimeout(() => {
                                        if ((state._gameSessionSeq || 0) !== startSess || location.pathname !== startPath) return;
                                        const stillOpen = PromoVisual.findContainers();
                                        if (stillOpen.length) {
                                            const t2 = PromoVisual.matchPieceEl(stillOpen[0], promoChar);
                                            if (t2) clickTarget(t2);
                                            setTimeout(() => {
                                                if ((state._gameSessionSeq || 0) === startSess && PromoVisual.findContainers().length) dismissStaleCcPromo();
                                            }, 120);
                                        }
                                    }, 55);
                                }
                                return;
                            }
                        }
                    }
                }
                if (++tries < 40) setTimeout(pollPromo, 20);
            };
            pollPromo();
        }

        function findCcHitTarget(boardEl, pt, sq = "", preferPiece = false) {
            if (!boardEl) return document;
            if (preferPiece && sq && sq.length >= 2) {
                const sqNum = (sq.charCodeAt(0) - 96) + "" + sq[1];
                const pieceEl = boardEl.shadowRoot?.querySelector(`.piece.square-${sqNum}`) || boardEl.querySelector(`.piece.square-${sqNum}`);
                if (pieceEl) return pieceEl;
            }
            const isOwnOverlay = (el) => Boolean(el && (el === state._shadowMount || el === state._simCursorMount || el.closest?.(".sf-overlay, .cg-bot-native")));
            const deepHit = (root) => {
                try {
                    const el = root?.elementFromPoint?.(pt.x, pt.y);
                    if (el && !isOwnOverlay(el) && (el === boardEl || boardEl.contains(el) || boardEl.shadowRoot?.contains(el))) {
                        if (el.shadowRoot && el !== boardEl) return deepHit(el.shadowRoot) || el;
                        return el;
                    }
                } catch (_) {}
                return null;
            };
            let t = deepHit(boardEl.shadowRoot) || deepHit(document);
            if (!t && sq && sq.length >= 2) {
                const sqNum = (sq.charCodeAt(0) - 96) + "" + sq[1];
                t = boardEl.shadowRoot?.querySelector(`.piece.square-${sqNum}`) || boardEl.querySelector(`.piece.square-${sqNum}`);
            }
            return t || boardEl.shadowRoot?.querySelector(".board") || boardEl.querySelector(".board") || boardEl;
        }

        let _ccRightDragTarget = null;

        function dispatchRightClickEvent(boardEl, phase, pt, mods = {}, sqHint = "") {
            if (!boardEl || !pt) return;
            const isDown = phase === "down";
            const isMove = phase === "move";
            const isCancel = phase === "cancel";
            const isEnd = phase === "up" || isCancel;
            // Never emit stray right-drag moves when no right-drag is actually held down.
            if (isMove && !RT.syntheticRightDrag) return;
            const btns = (isDown || isMove) ? 2 : 0;
            const extra = { button: isMove ? 0 : 2, shiftKey: Boolean(mods?.shiftKey), altKey: Boolean(mods?.altKey), ctrlKey: Boolean(mods?.ctrlKey) };
            const pageDoc = _pageWin.document || document;
            RT.syntheticActive = true;
            if (isDown) RT.syntheticRightDrag = true;
            try {
                if (isCgSite()) {
                    const target = isDown ? boardEl : pageDoc;
                    const evName = isDown ? "mousedown" : (isMove ? "mousemove" : "mouseup");
                    const ev = SimCursor.createMouseEvent(evName, SimCursor.makeMouseInit(pt.x, pt.y, btns, true, extra));
                    if (ev) target.dispatchEvent(ev);
                } else {
                    let target;
                    if (isWcSite()) {
                        // Keep all right-drag phases on boardEl (matching left-drag and Chess.com) so boardEl always sees move/up/cancel; bubbling reaches document.
                        target = (boardEl && boardEl.isConnected !== false) ? boardEl : pageDoc;
                    } else if (isDown) {
                        target = findCcHitTarget(boardEl, pt, sqHint);
                        _ccRightDragTarget = target || boardEl;
                    } else {
                        target = (_ccRightDragTarget && _ccRightDragTarget.isConnected !== false) ? _ccRightDragTarget : boardEl;
                    }
                    const init = SimCursor.makeMouseInit(pt.x, pt.y, btns, true, extra);
                    const pName = isDown ? "pointerdown" : (isMove ? "pointermove" : (isCancel ? "pointercancel" : "pointerup"));
                    const pe = SimCursor.createPointerEvent(pName, { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: btns ? 0.5 : 0 });
                    if (pe) target.dispatchEvent(pe);
                    const mName = isDown ? "mousedown" : (isMove ? "mousemove" : "mouseup");
                    const me = SimCursor.createMouseEvent(mName, init);
                    if (me) target.dispatchEvent(me);
                    // Guarantee abort/detached release reaches document listeners without double-firing normal bubbling mouseups.
                    if (isEnd && pageDoc && pageDoc !== target && (isCancel || target.isConnected === false)) {
                        const peD = SimCursor.createPointerEvent(pName, { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
                        if (peD) pageDoc.dispatchEvent(peD);
                        const meD = SimCursor.createMouseEvent(mName, init);
                        if (meD) pageDoc.dispatchEvent(meD);
                    }
                }
            } catch (_) {} finally {
                RT.syntheticActive = false;
                if (isEnd) {
                    _ccRightDragTarget = null;
                    RT.syntheticRightDrag = false;
                }
            }
        }

        const _ccDragTargets = new Map();

        function dispatchBoardHoverPress(boardEl, pt, fromSq = "", ptrOnly = false, dragKey = "primary") {
            if (isCgSite()) {
                const ev = SimCursor.createMouseEvent("mousedown", { bubbles: false, cancelable: true, composed: false, view: _pageWin, clientX: pt.x, clientY: pt.y, button: 0, buttons: 1 });
                if (!ev) return;
                RT.syntheticActive = true;
                try { boardEl.dispatchEvent(ev); } finally { RT.syntheticActive = false; }
                return;
            }
            const target = isWcSite() ? boardEl : findCcHitTarget(boardEl, pt, fromSq, true);
            if (target) _ccDragTargets.set(dragKey, target);
            else _ccDragTargets.delete(dragKey);
            RT.syntheticActive = true;
            try {
                const init = { ...SimCursor.makeMouseInit(pt.x, pt.y, 1, true), button: 0, buttons: 1 };
                const pe = SimCursor.createPointerEvent("pointerdown", { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0.5 });
                if (pe) target.dispatchEvent(pe);
                if (!ptrOnly || !pe) {
                    const me = SimCursor.createMouseEvent("mousedown", init);
                    if (me) target.dispatchEvent(me);
                }
            } catch (_) {} finally { RT.syntheticActive = false; }
        }

        function dispatchBoardHoverMove(boardEl, pt, btns = 1, ptrOnly = false, dragKey = "primary") {
            if (isCgSite()) {
                const ev = SimCursor.createMouseEvent("mousemove", { bubbles: false, cancelable: true, composed: false, view: _pageWin, clientX: pt.x, clientY: pt.y, button: 0, buttons: btns });
                if (!ev) return;
                if (btns === 1 && Array.isArray(_cgDocMoves) && _cgDocMoves.length) {
                    const pageDoc = _pageWin.document || document;
                    RT.syntheticActive = true;
                    try { for (const fn of _cgDocMoves.slice()) { try { fn.call(pageDoc, ev); } catch (_) {} } } finally { RT.syntheticActive = false; }
                } else {
                    RT.syntheticActive = true;
                    try { (btns === 1 ? (_pageWin.document || document) : boardEl).dispatchEvent(ev); } finally { RT.syntheticActive = false; }
                }
                return;
            }
            RT.syntheticActive = true;
            try {
                const saved = _ccDragTargets.get(dragKey);
                const tgt = isWcSite()
                    ? boardEl
                    : ((btns === 1 && saved && saved.isConnected !== false) ? saved : findCcHitTarget(boardEl, pt, ""));
                const init = { ...SimCursor.makeMouseInit(pt.x, pt.y, btns, true), button: 0, buttons: btns };
                const pe = SimCursor.createPointerEvent("pointermove", { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: btns ? 0.5 : 0 });
                if (pe) tgt.dispatchEvent(pe);
                if (!ptrOnly || !pe) {
                    const me = SimCursor.createMouseEvent("mousemove", init);
                    if (me) tgt.dispatchEvent(me);
                }
                // World Chess cg-board can track active drags on document/window when pointer exits piece layers.
                if (isWcSite() && btns === 1) {
                    const pageDoc = _pageWin.document || document;
                    if (pageDoc && pageDoc !== tgt) {
                        const peD = SimCursor.createPointerEvent("pointermove", { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0.5 });
                        if (peD) pageDoc.dispatchEvent(peD);
                        if (!ptrOnly || !peD) {
                            const meD = SimCursor.createMouseEvent("mousemove", init);
                            if (meD) pageDoc.dispatchEvent(meD);
                        }
                    }
                }
            } catch (_) {} finally { RT.syntheticActive = false; }
        }

        function dispatchBoardHoverRelease(boardEl, pt, uci = null, emitClick = false, sqHint = "", ptrOnly = false, dragKey = "primary") {
            if (isCgSite()) {
                const ev = SimCursor.createMouseEvent("mouseup", { bubbles: false, cancelable: true, composed: false, view: _pageWin, clientX: pt.x, clientY: pt.y, button: 0, buttons: 0 });
                if (ev) {
                    if (Array.isArray(_cgDocUps) && _cgDocUps.length) {
                        const pageDoc = _pageWin.document || document;
                        RT.syntheticActive = true;
                        try { for (const fn of _cgDocUps.slice()) { try { fn.call(pageDoc, ev); } catch (_) {} } } finally { RT.syntheticActive = false; }
                    } else {
                        RT.syntheticActive = true;
                        try { (_pageWin.document || document).dispatchEvent(ev); } finally { RT.syntheticActive = false; }
                    }
                }
                if (uci) watchCgPromoChoice(uci);
                return;
            }
            const saved = _ccDragTargets.get(dragKey);
            const capturedTgt = (saved && saved.isConnected !== false) ? saved : null;
            _ccDragTargets.delete(dragKey);
            RT.syntheticActive = true;
            try {
                const tgt = isWcSite() ? boardEl : (capturedTgt || findCcHitTarget(boardEl, pt, sqHint));
                const init = { ...SimCursor.makeMouseInit(pt.x, pt.y, 0, true), button: 0, buttons: 0 };
                const pe = SimCursor.createPointerEvent("pointerup", { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
                if (pe) tgt.dispatchEvent(pe);
                if (!ptrOnly || !pe) {
                    const me = SimCursor.createMouseEvent("mouseup", init);
                    if (me) tgt.dispatchEvent(me);
                    if (emitClick) {
                        const ck = SimCursor.createMouseEvent("click", init);
                        if (ck) tgt.dispatchEvent(ck);
                    }
                }
                if (isWcSite()) {
                    const pageDoc = _pageWin.document || document;
                    if (pageDoc && pageDoc !== tgt) {
                        const peD = SimCursor.createPointerEvent("pointerup", { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
                        if (peD) pageDoc.dispatchEvent(peD);
                        if (!ptrOnly || !peD) {
                            const meD = SimCursor.createMouseEvent("mouseup", init);
                            if (meD) pageDoc.dispatchEvent(meD);
                        }
                    }
                }
            } catch (_) {} finally { RT.syntheticActive = false; }
            if (uci && uci.length > 4) {
                if (isWcSite()) require("chess/worldchess-adapter.js").watchWcPromoChoice(uci);
                else watchCcPromoChoice(uci);
            }
        }

        function getBoardSelectedSq(boardEl) {
            if (!boardEl) return state._maybeSelectedSq || null;
            if (isCgSite()) {
                const selEl = boardEl.querySelector("square.selected");
                if (!selEl || selEl.style?.display === "none" || getComputedStyle(selEl).display === "none") {
                    state._maybeSelectedSq = null;
                    return null;
                }
                const rect = boardEl.getBoundingClientRect();
                const sr = selEl.getBoundingClientRect();
                if (rect.width > 0 && rect.height > 0 && sr.width > 0) {
                    const flipped = isBoardFlipped(boardEl);
                    const col = Math.min(7, Math.max(0, Math.round((sr.left - rect.left) / (rect.width / 8))));
                    const row = Math.min(7, Math.max(0, Math.round((sr.top - rect.top) / (rect.height / 8))));
                    const f = flipped ? (7 - col) : col;
                    const rankNum = flipped ? (row + 1) : (8 - row);
                    return String.fromCharCode(97 + f) + rankNum;
                }
                return state._maybeSelectedSq || null;
            }
            return state._maybeSelectedSq || null;
        }

        function canPieceReachSqPm(b64, fromSq, toSq) {
            if (!b64 || !fromSq || !toSq || fromSq === toSq) return false;
            const ff = fromSq.charCodeAt(0) - 97, fr = 8 - parseInt(fromSq[1], 10);
            const tf = toSq.charCodeAt(0) - 97, tr = 8 - parseInt(toSq[1], 10);
            const idx = fr * 8 + ff;
            if (idx < 0 || idx > 63 || tf < 0 || tf > 7 || tr < 0 || tr > 7) return false;
            const ch = b64[idx];
            if (!ch || ch === ".") return true;
            const p = ch.toLowerCase();
            const df = Math.abs(tf - ff), dr = Math.abs(tr - fr);
            if (p === "n") return (df === 1 && dr === 2) || (df === 2 && dr === 1);
            if (p === "k") return (df <= 1 && dr <= 1) || (dr === 0 && df === 2);
            if (p === "p") return df <= 1 && dr >= 1 && dr <= 2;
            if (p === "b") return df === dr;
            if (p === "r") return df === 0 || dr === 0;
            if (p === "q") return df === dr || df === 0 || dr === 0;
            return true;
        }

        function deselectBoardSelection(boardEl, knownSq = null, knownPt = null) {
            if (!boardEl) { state._maybeSelectedSq = null; return false; }
            const selSq = knownSq || getBoardSelectedSq(boardEl);
            if (isCgSite()) {
                const selEl = boardEl.querySelector("square.selected");
                if (!selEl || selEl.style?.display === "none" || getComputedStyle(selEl).display === "none") {
                    state._maybeSelectedSq = null;
                    return true;
                }
                const pt = knownPt || (selSq ? getSqClientPt(boardEl, selSq, "center") : null);
                if (pt) {
                    dispatchBoardHoverPress(boardEl, pt, selSq || "");
                    dispatchBoardHoverRelease(boardEl, pt, null);
                }
                const stillEl = boardEl.querySelector("square.selected");
                if (stillEl && stillEl.style?.display !== "none" && getComputedStyle(stillEl).display !== "none") {
                    const raw = getRawBoardFEN();
                    const b64 = raw ? fenToBoard64(sanitizeFEN(raw)) : null;
                    for (let idx = 0; idx < 64; idx++) {
                        if (b64 && b64[idx] !== ".") continue;
                        const candSq = String.fromCharCode(97 + (idx % 8)) + (8 - Math.floor(idx / 8));
                        if (!selSq || !canPieceReachSqPm(b64, selSq, candSq)) {
                            const safePt = getSqClientPt(boardEl, candSq, "center");
                            if (safePt) {
                                dispatchBoardHoverPress(boardEl, safePt, "");
                                dispatchBoardHoverRelease(boardEl, safePt, null);
                            }
                            break;
                        }
                    }
                }
                const finEl = boardEl.querySelector("square.selected");
                const cleared = !finEl || finEl.style?.display === "none" || getComputedStyle(finEl).display === "none";
                if (cleared) state._maybeSelectedSq = null;
                return cleared;
            }
            if (selSq) {
                const roots = [boardEl, boardEl.shadowRoot].filter(Boolean);
                const sqCode = `${selSq.charCodeAt(0) - 96}${selSq[1]}`;
                const isRedHl = (el) => {
                    const bg = (el.style?.backgroundColor || getComputedStyle(el).backgroundColor || "").replace(/\s+/g, "").toLowerCase();
                    const m = bg.match(/^rgba?\((\d+),(\d+),(\d+)/);
                    return Boolean(m && parseInt(m[1], 10) >= 180 && parseInt(m[2], 10) <= 120 && parseInt(m[3], 10) <= 110);
                };
                let nonRedCount = 0, sqCount = 0;
                for (const root of roots) {
                    for (const el of root.querySelectorAll('.highlight[data-test-element="highlight"], .highlight')) {
                        if (isRedHl(el)) continue;
                        nonRedCount++;
                        if (el.classList.contains(`square-${sqCode}`)) sqCount++;
                    }
                }
                const actuallySelected = sqCount >= 2 || (sqCount >= 1 && nonRedCount > 2) || (sqCount >= 1 && selSq !== state.oppLastTo && selSq !== state.lastOurTo);
                if (actuallySelected) {
                    const pt = knownPt || getSqClientPt(boardEl, selSq, "center");
                    if (pt) {
                        dispatchBoardHoverPress(boardEl, pt, selSq);
                        dispatchBoardHoverRelease(boardEl, pt, null, true, selSq);
                    }
                }
            }
            state._maybeSelectedSq = null;
            return true;
        }

        function clearHoverTimers(hs) {
            if (!hs) return;
            if (hs.breathRaf) { cancelAnimationFrame(hs.breathRaf); hs.breathRaf = 0; }
            if (hs.abandonTimer) { clearTimeout(hs.abandonTimer); hs.abandonTimer = 0; }
            if (hs.dwellTimer) { clearTimeout(hs.dwellTimer); hs.dwellTimer = 0; }
            if (hs.dropTimer) { clearTimeout(hs.dropTimer); hs.dropTimer = 0; }
        }

        function isFromSqStillOurs(sq) {
            try {
                const raw = getRawBoardFEN();
                const b64 = raw ? fenToBoard64(sanitizeFEN(raw)) : null;
                if (!b64 || !sq || sq.length < 2) return false;
                const idx = (8 - parseInt(sq[1], 10)) * 8 + (sq.charCodeAt(0) - 97);
                if (idx < 0 || idx > 63) return false;
                const ch = b64[idx];
                const myIsW = (state.playingAs !== 2);
                return ch !== "." && (myIsW ? ch === ch.toUpperCase() : ch === ch.toLowerCase());
            } catch (_) { return false; }
        }

        function cancelHoverMove(opts = {}) {
            const hs = state._hoverState;
            if (!hs) return;
            const smooth = Boolean(opts.smooth && hs.pressed && isSimMouseOn() && !document.hidden);
            const boardEl = hs.boardEl || getActiveBoardEl();
            const fromSq = hs.move.slice(0, 2);

            if (smooth && boardEl) {
                if (hs.phase === "cancelling") return;
                clearHoverTimers(hs);
                hs.phase = "cancelling";
                hs.cancelStartedAt = performance.now();
                const lastPt = SimCursor.getLivePt(boardEl);
                const returnPt = isFromSqStillOurs(fromSq)
                    ? {
                        x: hs.fromPt.x + SimCursor._clamp(SimCursor._gauss() * 1.6, -4, 4),
                        y: hs.fromPt.y + SimCursor._clamp(SimCursor._gauss() * 1.6, -4, 4)
                    }
                    : getOffBoardCancelPt(boardEl, lastPt);
                const dist = Math.hypot(returnPt.x - lastPt.x, returnPt.y - lastPt.y);
                const backMs = SimCursor._clamp(75 + dist * 0.48, 85, 220);
                hs.moveGen = dispatchCurvedMouseSteps(lastPt, returnPt, backMs,
                    (x, y) => { if (state._hoverState === hs && !hs.aborted) dispatchBoardHoverMove(boardEl, { x, y }, 1); },
                    () => {
                        if (state._hoverState !== hs) return;
                        hs.aborted = true;
                        clearHoverTimers(hs);
                        state._hoverState = null;
                        state._hoverDropScheduled = false;
                        state._hoverDropScheduledAt = 0;
                        if (hs.pressed) {
                            hs.pressed = false;
                            dispatchBoardHoverMove(boardEl, returnPt, 1);
                            dispatchBoardHoverRelease(boardEl, returnPt, null, false, isFromSqStillOurs(fromSq) ? fromSq : "");
                            deselectBoardSelection(boardEl, fromSq, hs.fromPt);
                        }
                        SimCursor.setDragging(false);
                        if (hs.moveGen && SimCursor._moveGen === hs.moveGen) SimCursor.active = false;
                        if (opts.onDone) try { opts.onDone(); } catch (_) {}
                        else SimCursor.coastFrom(returnPt, returnPt.x - lastPt.x, returnPt.y - lastPt.y, 0.7);
                    },
                    () => {
                        if (state._hoverState === hs) cancelHoverMove({ smooth: false, onDone: opts.onDone });
                    },
                    { kind: "return", noSettle: true, isCurrent: () => state._hoverState === hs && !hs.aborted }
                );
                return;
            }

            hs.aborted = true;
            clearHoverTimers(hs);
            state._hoverState = null;
            state._hoverDropScheduled = false;
            state._hoverDropScheduledAt = 0;
            if (hs._lockedTurnFen && state.lastSanitizedBoardFEN === hs._lockedTurnFen && !state.isThinking) {
                state.lastSanitizedBoardFEN = "";
                if (state.currentBestMove === hs.move) state.currentBestMove = null;
            }
            if (hs.moveGen && SimCursor._moveGen === hs.moveGen) {
                SimCursor._moveGen = (SimCursor._moveGen || 0) + 1;
                SimCursor.active = false;
            }
            if (boardEl && hs.pressed) {
                hs.pressed = false;
                // Release strictly off-board (unplayable spot) so an aborted hover NEVER triggers an unintended move or snaps onto another square.
                const cancelPt = getOffBoardCancelPt(boardEl, hs.holdPt || hs.fromPt);
                dispatchBoardHoverMove(boardEl, cancelPt, 1);
                dispatchBoardHoverRelease(boardEl, cancelPt, null);
                deselectBoardSelection(boardEl, fromSq, hs.fromPt);
            }
            SimCursor.setDragging(false);
            if (opts.onDone) try { opts.onDone(); } catch (_) {}
        }

        function scheduleHoverDrop(hs, delayMs = null) {
            if (!hs || hs.aborted || state._hoverState !== hs || state._hoverDropScheduled) return;
            state._hoverDropScheduled = true;
            state._hoverDropScheduledAt = performance.now();
            const wait = (delayMs !== null)
                ? Math.max(0, Math.round(delayMs))
                : (isSimMouseOn() ? Math.round(SimCursor._clamp(SimCursor._logNorm(185, 0.22), 110, 290)) : 0);
            if (hs.dropTimer) clearTimeout(hs.dropTimer);
            hs.dropTimer = setTimeout(() => {
                hs.dropTimer = 0;
                state._hoverDropScheduled = false;
                state._hoverDropScheduledAt = 0;
                const liveG = getActiveGame();
                if (state._hoverState !== hs || hs.aborted || !liveG || !isUserTurn(liveG) || !isSimMouseOn()) {
                    if (state._hoverState === hs) cancelHoverMove({ smooth: false });
                    return;
                }
                if (!isPuzzlePage() && isBlunderGuardActive(liveG)) {
                    const rawDrop = getRawBoardFEN();
                    const preDropFen = rawDrop ? sanitizeFEN(rawDrop) : "";
                    if (preDropFen) {
                        const bg = checkBlunderGuard(hs.move, preDropFen);
                        if (bg.triggered) {
                            const safeAlt = findSafeUnguardedMove(preDropFen, hs.move);
                            if (safeAlt?.move) {
                                cancelHoverMove({ smooth: true, onDone: () => require("automation/move-executor.js").playMove(safeAlt.move, false) });
                            } else {
                                triggerBlunderGuardPause(hs.move, bg.reason);
                            }
                            return;
                        }
                    }
                }
                completeHoverDrop();
            }, wait);
        }

        // Redirects a hover currently moving away (putting_back) smoothly back to holdPt when the opponent plays our expected move!
        function acceptHoverMove(hs, cleanFen) {
            if (!hs || hs.aborted || state._hoverState !== hs) return;
            hs._lockedTurnFen = cleanFen;
            hs.readyToDrop = true;
            if (hs.abandonTimer) { clearTimeout(hs.abandonTimer); hs.abandonTimer = 0; }
            state.lastSanitizedBoardFEN = cleanFen;
            state.lastSentFEN = cleanFen;
            state.currentBestMove = hs.move;

            if (hs.phase === "holding" || hs.phase === "verifying") {
                hs.phase = "holding";
                scheduleHoverDrop(hs);
                return;
            }
            if (hs.phase === "moving") {
                // Let the smooth in-flight drag arrive at holdPt; completion callback checks hs.readyToDrop and drops immediately!
                return;
            }
            if (hs.phase === "putting_back") {
                const boardEl = hs.boardEl || getActiveBoardEl();
                if (!boardEl) { completeHoverDrop(); return; }
                hs.phase = "moving";
                const curPt = SimCursor.getLivePt(boardEl);
                const dist = Math.hypot(hs.holdPt.x - curPt.x, hs.holdPt.y - curPt.y);
                const revMs = SimCursor._clamp(60 + dist * 0.44, 65, 195);
                const hsIsCurrent = () => state._hoverState === hs && !hs.aborted;
                hs.moveGen = dispatchCurvedMouseSteps(curPt, hs.holdPt, revMs,
                    (x, y) => { if (hsIsCurrent()) dispatchBoardHoverMove(boardEl, { x, y }, 1); },
                    () => {
                        if (!hsIsCurrent()) return;
                        hs.phase = "holding";
                        scheduleHoverDrop(hs, Math.round(SimCursor._clamp(SimCursor._logNorm(115, 0.22), 60, 185)));
                    },
                    () => { if (state._hoverState === hs) cancelHoverMove({ smooth: false }); },
                    { kind: "drag", noSettle: true, isCurrent: hsIsCurrent }
                );
            }
        }

        function completeHoverDrop(moveOverride = null, opts = {}) {
            const hs = state._hoverState;
            if (!hs) return;
            const uci = moveOverride || hs.move;
            const fromSq = uci.slice(0, 2);
            const toSq = uci.slice(2, 4);
            const game = getActiveGame();
            const boardEl = hs.boardEl || getActiveBoardEl();
            const preRaw = getRawBoardFEN();
            const preFen = preRaw ? sanitizeFEN(preRaw) : "";
            if (!isPuzzlePage() && isBlunderGuardActive(game) && preFen && game && isUserTurn(game)) {
                const bg = checkBlunderGuard(uci, preFen);
                if (bg.triggered) {
                    const safeAlt = !opts.isManual ? findSafeUnguardedMove(preFen, uci) : null;
                    if (safeAlt?.move) {
                        hs.aborted = true;
                        clearHoverTimers(hs);
                        state._hoverState = null;
                        state._hoverDropScheduled = false;
                        state._hoverDropScheduledAt = 0;
                        if (hs.pressed) {
                            const cancelPt = getOffBoardCancelPt(boardEl, hs.holdPt || hs.fromPt);
                            dispatchBoardHoverMove(boardEl, cancelPt, 1);
                            dispatchBoardHoverRelease(boardEl, cancelPt, null);
                            deselectBoardSelection(boardEl, uci.slice(0, 2), hs.fromPt);
                        }
                        SimCursor.setDragging(false);
                        SimCursor.active = false;
                        require("automation/move-executor.js").playMove(safeAlt.move, false);
                    } else {
                        triggerBlunderGuardPause(uci, bg.reason);
                    }
                    return;
                }
            }
            hs.aborted = true;
            clearHoverTimers(hs);
            state._hoverState = null;
            state._hoverDropScheduled = false;
            state._hoverDropScheduledAt = 0;

            if (!game || !isUserTurn(game) || !boardEl) {
                SimCursor.setDragging(false);
                SimCursor.active = false;
                state.lastSanitizedBoardFEN = "";
                return;
            }
            if (preFen) {
                state.lastSanitizedBoardFEN = preFen;
                state.lastSentFEN = preFen;
            }
            // Always clamp drop inside the destination square so breathing drift can never drop onto an adjacent square.
            const destCenter = getSqClientPt(boardEl, toSq, "center") || hs.holdPt;
            const rect = boardEl.getBoundingClientRect();
            const sqW = rect.width > 0 ? rect.width / 8 : 64;
            const curPt = SimCursor.getLivePt(boardEl);
            const dropPt = (Math.hypot(curPt.x - destCenter.x, curPt.y - destCenter.y) <= sqW * 0.28)
                ? { x: curPt.x, y: curPt.y }
                : {
                    x: destCenter.x + SimCursor._clamp(curPt.x - destCenter.x, -sqW * 0.22, sqW * 0.22),
                    y: destCenter.y + SimCursor._clamp(curPt.y - destCenter.y, -sqW * 0.22, sqW * 0.22)
                };

            Visuals.onMovePlayed();
            SimCursor.abortMarkings();
            SimCursor.clearThinkMarkings(boardEl, { skipDomClear: true });
            state.currentBestMove = null;
            state.pendingManualMove = false;
            const myFlightId = performance.now();
            state._playMoveInFlight = myFlightId;

            // Synchronize exact drag coordinate immediately before release!
            if (hs.pressed) {
                dispatchBoardHoverMove(boardEl, dropPt, 1);
                dispatchBoardHoverRelease(boardEl, dropPt, uci, false, toSq);
            }
            SimCursor.setDragging(false);
            SimCursor.active = false;
            SimCursor.coastFrom(dropPt, dropPt.x - hs.fromPt.x, dropPt.y - hs.fromPt.y);

            // Zero-snapback Chess.com commit: if pre-turn drag handle was invalidated by opponent's move, commit immediately on the same frame with animate:false.
            if (!isCgSite() && !isWcSite() && typeof game.getLegalMoves === "function") {
                const afterDropRaw = getRawBoardFEN();
                const afterDropBoard = afterDropRaw ? stripFenPocket(sanitizeFEN(afterDropRaw)) : "";
                const preBoard = preFen ? stripFenPocket(preFen) : "";
                if (!preBoard || afterDropBoard === preBoard) {
                    const promo = uci.length > 4 ? uci[4].toLowerCase() : "";
                    const legals = game.getLegalMoves();
                    const m = legals.find(x => x.from === fromSq && x.to === toSq && (!promo || !x.promotion || String(x.promotion).toLowerCase() === promo))
                        || legals.find(x => x.from === fromSq && x.to === toSq);
                    if (m) {
                        const payload = { ...m, animate: false, userGenerated: true };
                        const resolvedPromo = promo || (m.promotion ? String(m.promotion).toLowerCase() : "");
                        if (resolvedPromo) payload.promotion = resolvedPromo;
                        try {
                            game.move(payload);
                            if (payload.promotion) watchCcPromoChoice(fromSq + toSq + payload.promotion);
                        } catch (_) {}
                    }
                }
                setTimeout(() => {
                    if (state._playMoveInFlight === myFlightId) state._playMoveInFlight = 0;
                    if (PromoVisual.findContainers().length > 0) dismissStaleCcPromo();
                    const chkRaw = getRawBoardFEN();
                    const chkFen = chkRaw ? sanitizeFEN(chkRaw) : "";
                    if (preFen && !isStartPosFen(preFen) && !hasActivePremove(boardEl) && stripFenPocket(chkFen) === stripFenPocket(preFen) && isUserTurn(getActiveGame())) {
                        state.lastSanitizedBoardFEN = "";
                    }
                }, 120);
                return;
            }

            // Lichess fast verification: if Chessground dropped the drag during turn swap, send WS immediately (55ms, not 240ms!).
            setTimeout(() => {
                const liveG = getActiveGame();
                const nowRaw = getRawBoardFEN();
                const nowFen = nowRaw ? sanitizeFEN(nowRaw) : "";
                const wsSent = Boolean(
                    _wsState.lastClientMove &&
                    _wsState.lastClientMove.ws === _wsState.liveWs &&
                    (performance.now() - _wsState.lastClientMove.at) < 1200 &&
                    _wsState.lastClientMove.uci?.slice(0, 4) === uci.slice(0, 4)
                );
                if (!liveG || !isUserTurn(liveG) || hasActivePremove(boardEl) || wsSent || !preFen || stripFenPocket(nowFen) !== stripFenPocket(preFen)) {
                    if (state._playMoveInFlight === myFlightId) state._playMoveInFlight = 0;
                    return;
                }
                if (document.querySelector("#promotion-choice, .promotion-choice")) {
                    watchCgPromoChoice(uci);
                } else if (getBoardSelectedSq(boardEl) === fromSq) {
                    dispatchBoardHoverPress(boardEl, dropPt, toSq);
                    dispatchBoardHoverRelease(boardEl, dropPt, uci);
                } else if (_wsState.liveWs && _wsState.liveWs.readyState === 1) {
                    _wsState.ack = (_wsState.ack || 0) + 1;
                    try { _wsState.liveWs.send(JSON.stringify({ t: "move", d: { u: uci, a: _wsState.ack } })); } catch (_) { playCgDomClickMove(uci, false); }
                } else {
                    playCgDomClickMove(uci, false);
                }
                setTimeout(() => {
                    if (state._playMoveInFlight === myFlightId) state._playMoveInFlight = 0;
                    const checkRaw = getRawBoardFEN();
                    const checkFen = checkRaw ? sanitizeFEN(checkRaw) : "";
                    if (preFen && !isStartPosFen(preFen) && !hasActivePremove(boardEl) && stripFenPocket(checkFen) === stripFenPocket(preFen) && isUserTurn(getActiveGame())) {
                        state.lastSanitizedBoardFEN = "";
                    }
                }, 160);
            }, uci.length > 4 ? 140 : 55);
        }

        function isStartPosFen(fen) {
            return Boolean(fen && String(fen).startsWith("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR"));
        }

        function isPremoveBlockingTurn() {
            return performance.now() < (state._premoveGraceUntil || 0) && hasActivePremove(getActiveBoardEl());
        }

        function hasActivePremove(boardEl, uci = "") {
            if (!boardEl) return false;
            if (isCgSite()) {
                const pmEls = boardEl.querySelectorAll("square.current-premove, square.premove-dest, square.premove");
                for (const pmEl of pmEls) {
                    if (pmEl && pmEl.style?.display !== "none" && getComputedStyle(pmEl).display !== "none") return true;
                }
                return false;
            }
            if (isWcSite()) {
                const pmEls = boardEl.querySelectorAll?.('.cg-highlight--premove, [data-cg-type="premove"], .cg-premove') || [];
                for (const pmEl of pmEls) {
                    if (pmEl && pmEl.style?.display !== "none" && getComputedStyle(pmEl).display !== "none") return true;
                }
                return false;
            }
            const g = getActiveGame();
            if (typeof g?.getPremoves === "function" && g.getPremoves().length > 0) return true;
            if (Array.isArray(g?.premoves) && g.premoves.length > 0) return true;
            if (typeof g?.premoves?.getAll === "function" && g.premoves.getAll().length > 0) return true;
            if (typeof g?.premoves?.queue?.length === "number" && g.premoves.queue.length > 0) return true;
            if (typeof g?.premoves?.premoves?.length === "number" && g.premoves.premoves.length > 0) return true;
            if (typeof g?.premoves?.list?.length === "number" && g.premoves.list.length > 0) return true;
            if (typeof g?.premoves?.moves?.length === "number" && g.premoves.moves.length > 0) return true;

            const roots = [boardEl, boardEl.shadowRoot].filter(Boolean);
            const sqCode = (sq) => (sq && sq.length >= 2) ? `${sq.charCodeAt(0) - 96}${sq[1]}` : "";
            const fCode = sqCode(uci.slice(0, 2));
            const tCode = sqCode(uci.slice(2, 4));
            const isRedPm = (el) => {
                const rawBg = el.style?.backgroundColor || "";
                const compBg = (!rawBg || rawBg.includes("var(")) ? (getComputedStyle(el).backgroundColor || "") : rawBg;
                const bg = compBg.replace(/\s+/g, "").toLowerCase();
                if (bg === "#f42a32" || bg === "rgb(244,42,50)" || bg.startsWith("rgba(244,42,50,")) return true;
                // Strict Chess.com premove red (#f42a32); excludes right-click highlight red (#eb6150 / rgb(235,97,80)).
                const m = bg.match(/^rgba?\((\d+),(\d+),(\d+)/);
                return Boolean(m && parseInt(m[1], 10) >= 235 && parseInt(m[2], 10) <= 52 && parseInt(m[3], 10) <= 58);
            };
            for (const root of roots) {
                if (root.querySelector('[class*="premove"], [data-test-element*="premove"]')) return true;
                const highlights = Array.from(root.querySelectorAll('.highlight[data-test-element="highlight"], .highlight'));
                const redHighlights = highlights.filter(isRedPm);
                if (redHighlights.length >= 2) return true;
                if (fCode && tCode && redHighlights.some(el => el.classList.contains(`square-${fCode}`) || el.classList.contains(`square-${tCode}`))) return true;
            }
            return false;
        }

        function startHoverMove(uci, oppFen, opts = {}) {
            if (isMobileDevice() || !settings.autoHover || state._hoverState || state._premoveState || state._premovePlaced || SimCursor.active || SimCursor.dragging || SimCursor._attempt || SimCursor._activeMark || !isLiveGameActive() || !isSimMouseOn() || isUserTurn(getActiveGame()) || document.hidden) return;
            if (settings.scrambleMode) {
                const hvClks = readRawClocks(getActiveGame());
                const hvSide = (oppFen?.split(" ")[1] === "w") ? "b" : "w";
                const hvMyMs = hvClks ? (hvSide === "w" ? hvClks.wMs : hvClks.bMs) : Infinity;
                if (hvMyMs <= getScrambleConfig().threshMs) return;
            }
            const boardEl = getActiveBoardEl();
            if (!boardEl || hasActivePremove(boardEl)) return;
            const rect = boardEl.getBoundingClientRect();
            if (!rect.width || !rect.height) return;

            const fromSq = uci.slice(0, 2), toSq = uci.slice(2, 4);
            if (!isFromSqStillOurs(fromSq)) return;
            const curStart = SimCursor.getLivePt(boardEl);
            const fromPt = SimCursor.sqToClientPt(fromSq, 0.42, curStart, false, 0.24) || getSqClientPt(boardEl, fromSq, "jitter");
            const holdPt = SimCursor.sqToClientPt(toSq, 0.40, fromPt, false, 0.22) || getSqClientPt(boardEl, toSq, "hover");
            if (!fromPt || !holdPt) return;

            const hs = {
                move: uci,
                oppFen,
                fromPt,
                holdPt,
                boardEl,
                phase: "moving",
                pressed: false,
                aborted: false,
                readyToDrop: false,
                startedAt: performance.now(),
                breathRaf: 0,
                abandonTimer: 0,
                dwellTimer: 0,
                dropTimer: 0,
                isUnconditional: opts.isUnconditional !== undefined ? Boolean(opts.isUnconditional) : true,
                expectedNextFens: opts.expectedNextFens || null
            };
            state._hoverState = hs;
            SimCursor.cancelCoast();
            SimCursor.cancelIdle();

            const sqW = rect.width / 8;
            const fitts = (d, b, s) => b + s * Math.log2(1 + (Number.isFinite(d) ? d : 120) / Math.max(24, sqW));
            const hvTiming = computeDragTiming(curStart, fromPt, holdPt, rect.width, { kind: "hover" });
            const preMs = hvTiming.preMs, dragMs = hvTiming.dragMs, dwellMs = hvTiming.dwellMs;
            const fromSlip = {
                x: fromPt.x + (0.4 + Math.random() * 1.2) * (SimCursor._handSide || 1),
                y: fromPt.y + (0.6 + Math.random() * 1.4)
            };

            const startHoldBreath = () => {
                let prevTs = performance.now();
                let lastEmit = 0;
                let anchorX = hs.holdPt.x, anchorY = hs.holdPt.y;
                let nextShiftAt = prevTs + 1200 + Math.random() * 1600;
                const maxDrift = Math.max(4, sqW * 0.14);
                const breathFrame = (ts) => {
                    if (state._hoverState !== hs || hs.aborted || (hs.phase !== "holding" && hs.phase !== "verifying") || document.hidden || !isSimMouseOn()) {
                        hs.breathRaf = 0;
                        return;
                    }
                    const now = Number.isFinite(ts) ? ts : performance.now();
                    const dt = now - prevTs;
                    prevTs = now;
                    if (now >= nextShiftAt) {
                        nextShiftAt = now + 1300 + Math.random() * 1800;
                        anchorX = hs.holdPt.x + SimCursor._clamp(SimCursor._gauss() * 2.2, -maxDrift, maxDrift);
                        anchorY = hs.holdPt.y + SimCursor._clamp(SimCursor._gauss() * 2.2, -maxDrift, maxDrift);
                    }
                    const ou = SimCursor._stepOU(dt, 0.50, 68);
                    const x = hs.holdPt.x + SimCursor._clamp((anchorX - hs.holdPt.x) + ou.x, -maxDrift, maxDrift);
                    const y = hs.holdPt.y + SimCursor._clamp((anchorY - hs.holdPt.y) + ou.y, -maxDrift, maxDrift);
                    state._simMouse = { x, y, at: now };
                    SimCursor.move(x, y, false);
                    if ((now - lastEmit) >= 44) {
                        lastEmit = now;
                        dispatchBoardHoverMove(boardEl, { x, y }, 1);
                    }
                    hs.breathRaf = requestAnimationFrame(breathFrame);
                };
                hs.breathRaf = requestAnimationFrame(breathFrame);
                hs.abandonTimer = setTimeout(() => {
                    if (state._hoverState !== hs || hs.phase !== "holding" || hs.aborted || hs.readyToDrop || isUserTurn(getActiveGame()) || !isSimMouseOn()) return;
                    if (hs.breathRaf) { cancelAnimationFrame(hs.breathRaf); hs.breathRaf = 0; }
                    hs.phase = "putting_back";
                    const lastPt = SimCursor.getLivePt(boardEl);
                    const putBackPt = {
                        x: hs.fromPt.x + SimCursor._clamp(SimCursor._gauss() * 1.8, -4, 4),
                        y: hs.fromPt.y + SimCursor._clamp(SimCursor._gauss() * 1.8, -4, 4)
                    };
                    const backMs = fitts(Math.hypot(putBackPt.x - lastPt.x, putBackPt.y - lastPt.y), 52, 38) * SimCursor._clamp(SimCursor._logNorm(1.0, 0.14), 0.8, 1.28);
                    dispatchCurvedMouseSteps(lastPt, putBackPt, backMs,
                        (x, y) => dispatchBoardHoverMove(boardEl, { x, y }, 1),
                        () => {
                            if (state._hoverState !== hs || hs.aborted) return;
                            if (hs.readyToDrop && isUserTurn(getActiveGame())) {
                                acceptHoverMove(hs, sanitizeFEN(getRawBoardFEN()));
                                return;
                            }
                            hs.aborted = true;
                            clearHoverTimers(hs);
                            state._hoverState = null;
                            if (hs.pressed) {
                                hs.pressed = false;
                                dispatchBoardHoverMove(boardEl, putBackPt, 1);
                                dispatchBoardHoverRelease(boardEl, putBackPt, null, false, fromSq);
                                deselectBoardSelection(boardEl, fromSq, putBackPt);
                            }
                            SimCursor.setDragging(false);
                            SimCursor.active = false;
                            SimCursor.coastFrom(putBackPt, putBackPt.x - lastPt.x, putBackPt.y - lastPt.y, 0.7);
                        },
                        () => { if (state._hoverState === hs) cancelHoverMove({ smooth: false }); },
                        { kind: "return" }
                    );
                }, Math.round(3800 + Math.random() * 4200));
            };

            SimCursor.setDragging(false);
            const hsIsCurrent = () => state._hoverState === hs && !hs.aborted && isLiveGameActive() && isSimMouseOn();
            hs.moveGen = dispatchCurvedMouseSteps(curStart, fromPt, preMs,
                (x, y) => { if (hsIsCurrent()) dispatchBoardHoverMove(boardEl, { x, y }, 0); },
                () => {
                    if (!hsIsCurrent() || hasActivePremove(boardEl)) {
                        if (state._hoverState === hs) cancelHoverMove({ smooth: false });
                        return;
                    }
                    if (isUserTurn(getActiveGame()) && !hs.readyToDrop) {
                        const curRaw = getRawBoardFEN();
                        const curClean = curRaw ? sanitizeFEN(curRaw) : "";
                        let okNow = false;
                        try { okNow = Boolean(curClean && new ChessMini(curClean).moveUCI(hs.move)); } catch (_) {}
                        const boardKey = curClean ? curClean.split(" ")[0] : "";
                        const expNow = Boolean(hs.isUnconditional || (hs.expectedNextFens && boardKey && hs.expectedNextFens.has(boardKey)));
                        if (!okNow) {
                            if (state._hoverState === hs) { clearHoverTimers(hs); state._hoverState = null; }
                            SimCursor.setDragging(false);
                            SimCursor.active = false;
                            return;
                        }
                        if (expNow) hs.readyToDrop = true;
                    }
                    const prevSel = getBoardSelectedSq(boardEl);
                    if (prevSel) {
                        const b64Cur = fenToBoard64(oppFen);
                        if (prevSel !== fromSq) deselectBoardSelection(boardEl, prevSel);
                        const remSel = getBoardSelectedSq(boardEl);
                        if (remSel && remSel !== fromSq && canPieceReachSqPm(b64Cur, remSel, fromSq)) {
                            if (state._hoverState === hs) cancelHoverMove({ smooth: false });
                            return;
                        }
                    }
                    SimCursor.setDragging(true);
                    state._maybeSelectedSq = fromSq;
                    dispatchBoardHoverPress(boardEl, fromPt, fromSq);
                    hs.pressed = true;
                    hs.dwellTimer = setTimeout(() => {
                        if (state._hoverState !== hs || hs.aborted || !isLiveGameActive() || !isSimMouseOn()) {
                            if (state._hoverState === hs) cancelHoverMove({ smooth: false });
                            return;
                        }
                        dispatchBoardHoverMove(boardEl, fromSlip, 1);
                        hs.moveGen = dispatchCurvedMouseSteps(fromSlip, holdPt, dragMs,
                            (x, y) => { if (hsIsCurrent()) dispatchBoardHoverMove(boardEl, { x, y }, 1); },
                            () => {
                                if (!hsIsCurrent()) {
                                    if (state._hoverState === hs) cancelHoverMove({ smooth: false });
                                    return;
                                }
                                if (isUserTurn(getActiveGame())) {
                                    const curRaw = getRawBoardFEN();
                                    const curClean = curRaw ? sanitizeFEN(curRaw) : "";
                                    const boardKey = curClean ? curClean.split(" ")[0] : "";
                                    const matchesExp = Boolean(hs.readyToDrop || hs.isUnconditional || (hs.expectedNextFens && boardKey && hs.expectedNextFens.has(boardKey)));
                                    let ok = false;
                                    try { ok = Boolean(curClean && new ChessMini(curClean).moveUCI(hs.move)); } catch (_) {}
                                    if (!ok) {
                                        cancelHoverMove({ smooth: true });
                                        return;
                                    }
                                    if (matchesExp) {
                                        hs.phase = "holding";
                                        startHoldBreath();
                                        scheduleHoverDrop(hs, Math.round(SimCursor._clamp(SimCursor._logNorm(120, 0.22), 65, 195)));
                                        return;
                                    }
                                    // Unexpected opponent move where hovered move is still legal: hold steadily & verify via engine!
                                    hs.phase = "verifying";
                                    startHoldBreath();
                                    return;
                                }
                                hs.phase = "holding";
                                startHoldBreath();
                            },
                            () => { if (state._hoverState === hs) cancelHoverMove({ smooth: false }); },
                            { kind: "drag", isCurrent: hsIsCurrent }
                        );
                    }, dwellMs);
                },
                () => { if (state._hoverState === hs) cancelHoverMove({ smooth: false }); },
                { kind: "hover", isCurrent: hsIsCurrent }
            );
        }

        function clearPendingPremove() {
            const pend = state._premovePending;
            state._premovePending = null;
            const pm = pend?.pm;
            if (!pm) return;
            pm.aborted = true;
            if (pm.stepTimer) { clearTimeout(pm.stepTimer); pm.stepTimer = 0; }
            if (pm.verifyTimer) { clearTimeout(pm.verifyTimer); pm.verifyTimer = 0; }
            if (pm.pressed && pm.boardEl) {
                pm.pressed = false;
                const cancelPt = getOffBoardCancelPt(pm.boardEl, pm.fromPt);
                dispatchBoardHoverMove(pm.boardEl, cancelPt, 1);
                dispatchBoardHoverRelease(pm.boardEl, cancelPt, null);
                deselectBoardSelection(pm.boardEl, pm.fromSq || null, pm.fromPt);
            }
        }

        // --- ROCK-SOLID PREMOVE ENGINE (ZERO TELEPORT + ANTI-TOGGLE LICHESS VERIFICATION) ---
        function tryPremoveMove(uci, oppFen) {
            if (state._premoveState || state._hoverState || state._premovePlaced || state._premovePending || state._pmAttemptedOppFen === oppFen || !isLiveGameActive() || !isAutoMoveOn() || isUserTurn(getActiveGame()) || document.hidden) return;
            const boardEl = getActiveBoardEl();
            if (!boardEl || hasActivePremove(boardEl, uci)) return;
            const rect = boardEl.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            const fromSq = uci.slice(0, 2), toSq = uci.slice(2, 4);
            const fromPt = getSqClientPt(boardEl, fromSq, "jitter");
            const toPt = getSqClientPt(boardEl, toSq, "jitter");
            if (!fromPt || !toPt) return;
            const oppSidePm0 = (oppFen?.split(" ")[1]) || "w";
            const mySidePm0 = oppSidePm0 === "w" ? "b" : "w";
            const liveB64Pm = fenToBoard64(oppFen);
            const pmFromIdx = (8 - parseInt(fromSq[1], 10)) * 8 + (fromSq.charCodeAt(0) - 97);
            const pmPieceCh = (liveB64Pm && pmFromIdx >= 0 && pmFromIdx < 64) ? liveB64Pm[pmFromIdx] : ".";
            if (isSimMouseOn() && (pmPieceCh === "." || (mySidePm0 === "w" ? pmPieceCh !== pmPieceCh.toUpperCase() : pmPieceCh !== pmPieceCh.toLowerCase()))) return;
            state._pmAttemptedOppFen = oppFen;
            const clocksPm0 = readRawClocks(getActiveGame());
            const myMsPm0 = clocksPm0 ? (mySidePm0 === "w" ? clocksPm0.wMs : clocksPm0.bMs) : 60000;
            const scrCfgPm0 = getScrambleConfig();
            const isFlagPm0 = Boolean(isFlagOppActive(clocksPm0, mySidePm0));
            const isScrPm0 = Boolean((settings.scrambleMode && clocksPm0 && myMsPm0 <= scrCfgPm0.threshMs) || isFlagPm0);
            // Keep Full Send mouse-driven with fast curved SimCursor trajectories whenever Sim Mouse is ON.
            const instantScrPm = Boolean(isScrPm0 && !isSimMouseOn() && (isFlagPm0 || settings.scramblePremoveMode === "fullsend" || myMsPm0 <= 4000 || scrCfgPm0.maxMs <= 120));

            const verifyPremovePlaced = (pmObj, retryOnMiss = true, promoWaits = 0, pollRound = 0) => {
                const isStillCurrent = () => Boolean(!pmObj.aborted && state._premovePending?.pm === pmObj);
                const clearOwnPending = () => {
                    if (state._premovePending?.pm === pmObj) state._premovePending = null;
                };
                const waitMs = instantScrPm
                    ? (isCgSite() ? (pollRound === 0 ? 45 : 70) : (pollRound === 0 ? 28 : 45))
                    : (isCgSite() ? (pollRound === 0 ? 95 : 130) : (pollRound === 0 ? 55 : 90));
                pmObj.verifyTimer = setTimeout(() => {
                    pmObj.verifyTimer = 0;
                    if (!isStillCurrent() || !isLiveGameActive() || !settings.autoPremove || !isAutoMoveOn()) {
                        clearOwnPending();
                        return;
                    }
                    const curRaw = getRawBoardFEN();
                    const curFen = curRaw ? sanitizeFEN(curRaw) : "";
                    if (isUserTurn(getActiveGame()) || curFen !== oppFen) {
                        clearOwnPending();
                        if (!isCgSite() && PromoVisual.findContainers().length > 0) dismissStaleCcPromo();
                        return;
                    }
                    if (PromoVisual.findContainers().length > 0 && promoWaits < 5) {
                        if (uci.length > 4 && !isCgSite()) watchCcPromoChoice(uci);
                        verifyPremovePlaced(pmObj, retryOnMiss, promoWaits + 1, pollRound);
                        return;
                    }
                    if (hasActivePremove(boardEl, uci)) {
                        clearOwnPending();
                        state._premovePlaced = { move: uci, oppFen };
                        return;
                    }
                    // Give Lichess Chessground a second rAF/DOM check BEFORE ever retrying (prevents toggling off a valid premove!)
                    if (isCgSite() && pollRound === 0) {
                        verifyPremovePlaced(pmObj, retryOnMiss, promoWaits, 1);
                        return;
                    }
                    if (retryOnMiss && !state._pmRetriedThisTurn && !hasActivePremove(boardEl)) {
                        state._pmRetriedThisTurn = true;
                        if (isCgSite()) {
                            // Atomic drag retry on Lichess: clears any stale selection first, then does mousedown -> 3 moves -> mouseup.
                            const prevSel = getBoardSelectedSq(boardEl);
                            if (prevSel) deselectBoardSelection(boardEl, prevSel);
                            dispatchBoardHoverPress(boardEl, fromPt, fromSq);
                            pmObj.pressed = true;
                            pmObj.stepTimer = setTimeout(() => {
                                pmObj.stepTimer = 0;
                                const rNow = getRawBoardFEN();
                                if (!isStillCurrent() || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isAutoMoveOn() || !rNow || sanitizeFEN(rNow) !== oppFen) {
                                    if (pmObj.pressed) {
                                        pmObj.pressed = false;
                                        const cancelPt = getOffBoardCancelPt(boardEl, fromPt);
                                        dispatchBoardHoverMove(boardEl, cancelPt, 1);
                                        dispatchBoardHoverRelease(boardEl, cancelPt, null);
                                    }
                                    clearOwnPending();
                                    return;
                                }
                                const m1 = { x: fromPt.x + (toPt.x - fromPt.x) * 0.35, y: fromPt.y + (toPt.y - fromPt.y) * 0.35 };
                                const m2 = { x: fromPt.x + (toPt.x - fromPt.x) * 0.72, y: fromPt.y + (toPt.y - fromPt.y) * 0.72 };
                                dispatchBoardHoverMove(boardEl, m1, 1);
                                dispatchBoardHoverMove(boardEl, m2, 1);
                                dispatchBoardHoverMove(boardEl, toPt, 1);
                                pmObj.pressed = false;
                                dispatchBoardHoverRelease(boardEl, toPt, uci);
                                pmObj.verifyTimer = setTimeout(() => {
                                    pmObj.verifyTimer = 0;
                                    if (!isStillCurrent()) return;
                                    clearOwnPending();
                                    if (!isLiveGameActive() || isUserTurn(getActiveGame()) || !isAutoMoveOn()) return;
                                    const r2 = getRawBoardFEN();
                                    if (r2 && sanitizeFEN(r2) === oppFen && hasActivePremove(boardEl, uci)) {
                                        state._premovePlaced = { move: uci, oppFen };
                                    } else if (isScrPm0 && state._pmAttemptedOppFen === oppFen && !hasActivePremove(boardEl)) {
                                        state._pmAttemptedOppFen = "";
                                        state._pmRetryAfter = performance.now() + 180;
                                    }
                                }, 110);
                            }, 22);
                        } else {
                            dispatchBoardHoverPress(boardEl, fromPt, fromSq, true);
                            pmObj.pressed = true;
                            pmObj.stepTimer = setTimeout(() => {
                                pmObj.stepTimer = 0;
                                const rNow = getRawBoardFEN();
                                if (!isStillCurrent() || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isAutoMoveOn() || !rNow || sanitizeFEN(rNow) !== oppFen) {
                                    if (pmObj.pressed) {
                                        pmObj.pressed = false;
                                        const cancelPt = getOffBoardCancelPt(boardEl, fromPt);
                                        dispatchBoardHoverMove(boardEl, cancelPt, 1, true);
                                        dispatchBoardHoverRelease(boardEl, cancelPt, null, false, "", true);
                                    }
                                    clearOwnPending();
                                    return;
                                }
                                dispatchBoardHoverMove(boardEl, { x: (fromPt.x + toPt.x) / 2, y: (fromPt.y + toPt.y) / 2 }, 1, true);
                                dispatchBoardHoverMove(boardEl, toPt, 1, true);
                                pmObj.pressed = false;
                                dispatchBoardHoverRelease(boardEl, toPt, uci, false, toSq, true);
                                pmObj.verifyTimer = setTimeout(() => {
                                    pmObj.verifyTimer = 0;
                                    if (!isStillCurrent()) return;
                                    clearOwnPending();
                                    if (!isLiveGameActive() || isUserTurn(getActiveGame()) || !isAutoMoveOn()) return;
                                    const r2 = getRawBoardFEN();
                                    if (r2 && sanitizeFEN(r2) === oppFen && hasActivePremove(boardEl, uci)) {
                                        state._premovePlaced = { move: uci, oppFen };
                                    } else if (isScrPm0 && state._pmAttemptedOppFen === oppFen && !hasActivePremove(boardEl)) {
                                        state._pmAttemptedOppFen = "";
                                        state._pmRetryAfter = performance.now() + 180;
                                    }
                                }, 65);
                            }, 16);
                        }
                        return;
                    }
                    clearOwnPending();
                    if (isScrPm0 && state._pmAttemptedOppFen === oppFen && !hasActivePremove(boardEl)) {
                        state._pmAttemptedOppFen = "";
                        state._pmRetryAfter = performance.now() + 180;
                    }
                }, waitMs);
            };

            const fireInstantClickClick = (pmObj) => {
                const stepGapCg = instantScrPm ? 12 : 22;
                const stepGapCc = instantScrPm ? 8 : 14;
                if (isCgSite()) {
                    const prevSel = getBoardSelectedSq(boardEl);
                    if (prevSel && prevSel !== fromSq) deselectBoardSelection(boardEl, prevSel);
                    if (getBoardSelectedSq(boardEl) !== fromSq) {
                        state._maybeSelectedSq = fromSq;
                        dispatchBoardHoverPress(boardEl, fromPt, fromSq);
                        dispatchBoardHoverRelease(boardEl, fromPt, null);
                    }
                    pmObj.stepTimer = setTimeout(() => {
                        pmObj.stepTimer = 0;
                        if (state._premoveState !== pmObj || pmObj.aborted || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isAutoMoveOn()) {
                            deselectBoardSelection(boardEl, fromSq, fromPt);
                            if (state._premoveState === pmObj) state._premoveState = null;
                            if (state._pmAttemptedOppFen === oppFen) state._pmAttemptedOppFen = "";
                            return;
                        }
                        // If selection didn't take on Lichess yet, re-select once cleanly before clicking destination!
                        if (getBoardSelectedSq(boardEl) !== fromSq) {
                            dispatchBoardHoverPress(boardEl, fromPt, fromSq);
                            dispatchBoardHoverRelease(boardEl, fromPt, null);
                            pmObj.stepTimer = setTimeout(() => {
                                pmObj.stepTimer = 0;
                                if (state._premoveState !== pmObj || pmObj.aborted || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isAutoMoveOn()) {
                                    deselectBoardSelection(boardEl, fromSq, fromPt);
                                    if (state._premoveState === pmObj) state._premoveState = null;
                                    if (state._pmAttemptedOppFen === oppFen) state._pmAttemptedOppFen = "";
                                    return;
                                }
                                state._maybeSelectedSq = null;
                                pmObj.released = true;
                                dispatchBoardHoverPress(boardEl, toPt, "");
                                dispatchBoardHoverRelease(boardEl, toPt, uci);
                                state._premovePending = { move: uci, oppFen, at: performance.now(), pm: pmObj };
                                if (state._premoveState === pmObj) state._premoveState = null;
                                verifyPremovePlaced(pmObj, true);
                            }, stepGapCg);
                            return;
                        }
                        state._maybeSelectedSq = null;
                        pmObj.released = true;
                        dispatchBoardHoverPress(boardEl, toPt, "");
                        dispatchBoardHoverRelease(boardEl, toPt, uci);
                        state._premovePending = { move: uci, oppFen, at: performance.now(), pm: pmObj };
                        if (state._premoveState === pmObj) state._premoveState = null;
                        verifyPremovePlaced(pmObj, true);
                    }, stepGapCg);
                } else {
                    state._maybeSelectedSq = fromSq;
                    dispatchBoardHoverPress(boardEl, fromPt, fromSq, true);
                    dispatchBoardHoverRelease(boardEl, fromPt, null, false, fromSq, true);
                    pmObj.stepTimer = setTimeout(() => {
                        pmObj.stepTimer = 0;
                        if (state._premoveState !== pmObj || pmObj.aborted || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isAutoMoveOn()) {
                            deselectBoardSelection(boardEl, fromSq, fromPt);
                            if (state._premoveState === pmObj) state._premoveState = null;
                            if (state._pmAttemptedOppFen === oppFen) state._pmAttemptedOppFen = "";
                            return;
                        }
                        state._maybeSelectedSq = null;
                        pmObj.released = true;
                        dispatchBoardHoverPress(boardEl, toPt, toSq, true);
                        dispatchBoardHoverRelease(boardEl, toPt, uci, false, toSq, true);
                        state._premovePending = { move: uci, oppFen, at: performance.now(), pm: pmObj };
                        if (state._premoveState === pmObj) state._premoveState = null;
                        verifyPremovePlaced(pmObj, true);
                    }, stepGapCc);
                }
            };

            if (!isSimMouseOn() || instantScrPm) {
                if (instantScrPm) { SimCursor.abortMarkings(); SimCursor.cancelCoast(); SimCursor.cancelIdle(); }
                const pmDirect = { move: uci, oppFen, boardEl, fromPt, toPt, fromSq, pressed: false, released: false, aborted: false, startedAt: performance.now(), stepTimer: 0, verifyTimer: 0 };
                state._premoveState = pmDirect;
                fireInstantClickClick(pmDirect);
                return;
            }

            const pm = { move: uci, oppFen, boardEl, fromPt, toPt, fromSq, pressed: false, released: false, aborted: false, startedAt: performance.now(), stepTimer: 0, verifyTimer: 0 };
            state._premoveState = pm;
            const hadPressedMark = SimCursor.abortMarkings();
            SimCursor.cancelCoast();
            SimCursor.cancelIdle();
            const mySidePm = mySidePm0;

            const curStart = SimCursor.getLivePt(boardEl);
            const clocksPm = readRawClocks(getActiveGame());
            const myMsPm = clocksPm ? (mySidePm === "w" ? clocksPm.wMs : clocksPm.bMs) : 60000;
            const flagPmActive = Boolean(isFlagOppActive(clocksPm, mySidePm));
            const fastPm = Boolean(flagPmActive || (clocksPm && myMsPm <= Math.max(15000, getScrambleConfig().threshMs)));
            const isFullSendPm = Boolean(settings.scramblePremoveMode === "fullsend");
            const ultraFastPm = Boolean(flagPmActive || (fastPm && (isFullSendPm || myMsPm <= 5000 || getScrambleConfig().maxMs <= 180)));
            const pmTiming = computeDragTiming(curStart, fromPt, toPt, rect.width, { kind: "premove", fullSend: isFullSendPm, ultraFast: ultraFastPm, fast: fastPm });
            const preMs = pmTiming.preMs, dragMs = pmTiming.dragMs, pmDwellMs = pmTiming.dwellMs, pmRelMs = pmTiming.relMs;
            const pmSlip = { x: fromPt.x + (0.4 + Math.random() * 1.2) * (SimCursor._handSide || 1), y: fromPt.y + (0.5 + Math.random() * 1.4) };

            const abortPm = () => {
                if (pm.aborted) return;
                pm.aborted = true;
                if (pm.stepTimer) { clearTimeout(pm.stepTimer); pm.stepTimer = 0; }
                if (pm.verifyTimer) { clearTimeout(pm.verifyTimer); pm.verifyTimer = 0; }
                const ownsCursor = (state._premoveState === pm);
                if (pm.moveGen && SimCursor._moveGen === pm.moveGen) {
                    SimCursor._moveGen = (SimCursor._moveGen || 0) + 1;
                    SimCursor.active = false;
                }
                if (pm.pressed) {
                    pm.pressed = false;
                    // Release off-board safely so an aborted premove drag never leaves a wrong premove or stale selection.
                    const cancelPt = getOffBoardCancelPt(boardEl, fromPt);
                    dispatchBoardHoverMove(boardEl, cancelPt, 1);
                    dispatchBoardHoverRelease(boardEl, cancelPt, null);
                    deselectBoardSelection(boardEl, fromSq, fromPt);
                }
                if (ownsCursor) {
                    state._premoveState = null;
                    if (!state._playMoveInFlight && !state._hoverState) {
                        SimCursor.setDragging(false);
                        if (!SimCursor._moveGen || pm.moveGen === SimCursor._moveGen) SimCursor.active = false;
                    }
                }
                if (!pm.released && state._pmAttemptedOppFen === oppFen) {
                    state._pmAttemptedOppFen = "";
                }
            };

            const startCurvedPm = () => {
                if (state._premoveState !== pm || pm.aborted || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isSimMouseOn()) {
                    abortPm();
                    return;
                }
                const pmIsCurrent = () => state._premoveState === pm && !pm.aborted && isLiveGameActive() && !isUserTurn(getActiveGame()) && isSimMouseOn();
                // Always use a curved smooth trajectory when Sim Mouse is ON — even during fast scramble premoves (NO teleporting!).
                SimCursor.setDragging(false);
                pm.moveGen = dispatchCurvedMouseSteps(SimCursor.getLivePt(boardEl), fromPt, preMs,
                    (x, y) => { if (pmIsCurrent()) dispatchBoardHoverMove(boardEl, { x, y }, 0); },
                    () => {
                        if (!pmIsCurrent()) {
                            abortPm();
                            return;
                        }
                        const prevSelPm = getBoardSelectedSq(boardEl);
                        if (prevSelPm) deselectBoardSelection(boardEl, prevSelPm);
                        const remSelPm = getBoardSelectedSq(boardEl);
                        if (remSelPm && remSelPm !== fromSq && canPieceReachSqPm(liveB64Pm, remSelPm, fromSq)) {
                            abortPm();
                            return;
                        }
                        SimCursor.setDragging(true);
                        state._maybeSelectedSq = fromSq;
                        dispatchBoardHoverPress(boardEl, fromPt, fromSq);
                        pm.pressed = true;
                        pm.stepTimer = setTimeout(() => {
                            if (!pmIsCurrent()) {
                                abortPm();
                                return;
                            }
                            dispatchBoardHoverMove(boardEl, pmSlip, 1);
                            pm.moveGen = dispatchCurvedMouseSteps(pmSlip, toPt, dragMs,
                                (x, y) => { if (pmIsCurrent()) dispatchBoardHoverMove(boardEl, { x, y }, 1); },
                                () => {
                                    if (!pmIsCurrent()) {
                                        abortPm();
                                        return;
                                    }
                                    pm.stepTimer = setTimeout(() => {
                                        if (!pmIsCurrent()) {
                                            abortPm();
                                            return;
                                        }
                                        const pmRelPt = { x: toPt.x + SimCursor._gauss() * 0.65, y: toPt.y + 0.4 + Math.random() * 0.7 };
                                        pm.pressed = false;
                                        pm.released = true;
                                        state._maybeSelectedSq = null;
                                        dispatchBoardHoverMove(boardEl, pmRelPt, 1);
                                        dispatchBoardHoverRelease(boardEl, pmRelPt, uci, false, toSq);
                                        state._premovePending = { move: uci, oppFen, at: performance.now(), pm };
                                        SimCursor.setDragging(false);
                                        SimCursor.active = false;
                                        SimCursor.coastFrom(pmRelPt, pmRelPt.x - fromPt.x, pmRelPt.y - fromPt.y, fastPm ? 1.25 : 0.9);
                                        if (state._premoveState === pm) state._premoveState = null;
                                        verifyPremovePlaced(pm, true);
                                    }, pmRelMs);
                                },
                                abortPm,
                                { kind: "drag", noSettle: fastPm || isFullSendPm, ultraFast: isFullSendPm, isCurrent: pmIsCurrent }
                            );
                        }, pmDwellMs);
                    },
                    abortPm,
                    { kind: "move", noSettle: fastPm || isFullSendPm, ultraFast: isFullSendPm, isCurrent: pmIsCurrent }
                );
            };
            // Give Chessground/Chess.com one short beat to settle an aborted right-drag before starting the premove drag.
            if (hadPressedMark) pm.stepTimer = setTimeout(startCurvedPm, 35);
            else startCurvedPm();
        }

        Object.assign(exports, {
            nextExecToken,
            isExecActive,
            computeDragTiming,
            dispatchCurvedMouseSteps,
            getActiveBoardEl,
            getBoardGridEl,
            getOffBoardCancelPt,
            getSqClientPt,
            watchCgPromoChoice,
            dismissStaleCcPromo,
            watchCcPromoChoice,
            findCcHitTarget,
            dispatchRightClickEvent,
            dispatchBoardHoverPress,
            dispatchBoardHoverMove,
            dispatchBoardHoverRelease,
            getBoardSelectedSq,
            canPieceReachSqPm,
            deselectBoardSelection,
            cancelHoverMove,
            acceptHoverMove,
            completeHoverDrop,
            isStartPosFen,
            isPremoveBlockingTurn,
            hasActivePremove,
            clearPendingPremove,
            startHoverMove,
            tryPremoveMove
        });
    });

    // --- module: automation/precompute.js ---
    __BC.define("automation/precompute.js", function (module, exports, require) {
        const { getEngineById } = require("engines/registry.js");
        const { state, settings } = require("core/state.js");
        const { isPuzzlePage, isAutoMoveOn, isSimMouseOn, getActiveDepth, getActiveGame, detectActiveVariant } = require("core/config.js");
        const { isAttackedBy, fenToBoard64 } = require("chess/board-fen.js");
        const { ChessMini } = require("chess/chess-mini.js");
        const { getClockTimesMs, isValidStandardFen } = require("analysis/clocks.js");
        const { Visuals, isLiveGameActive } = require("visuals/visual-manager.js");
        const { isSilentOn } = require("core/config.js");
        const { isOverlayHidden } = require("features/cosmetics-streamer.js");
        const { SimCursor } = require("visuals/sim-cursor.js");
        const { gmRequest } = require("engines/cache-download.js");
        const { isBlunderGuardActive, isGradeGuarded } = require("visuals/grade-promo-visuals.js");
        const { seeCapture, predictMoveGrade } = require("engines/grader.js");
        const { analyzeMoveFeatures, getLatestEvalForYou, computeAutoSkillElo } = require("analysis/human-gradient.js");
        const { getScrambleConfig, isFlagOppActive, computeSmartScrambleBudget, isUserTurn } = require("analysis/dispatch.js");
        const { getActiveBoardEl, getOffBoardCancelPt, dispatchBoardHoverMove, dispatchBoardHoverRelease, deselectBoardSelection, isStartPosFen, hasActivePremove, clearPendingPremove, startHoverMove, tryPremoveMove } = require("automation/hover-premove.js");

        function cancelOppTurnPrecompute() {
            state._precomputeGen = (state._precomputeGen || 0) + 1;
            state._cgPremoveRetried = false;
            if (state._precomputeLocalJob) {
                const j = state._precomputeLocalJob;
                state._precomputeLocalJob = null;
                try { if (state.localEngine) state.localEngine.postMessage("stop"); } catch (_) {}
                if (j.resolve) j.resolve(null);
            }
            if (state._precomputeGraderJob) {
                const gj = state._precomputeGraderJob;
                state._precomputeGraderJob = null;
                if (gj.resolve) gj.resolve(null);
            }
            if (state._maiaPrecomputeReq) {
                const mr = state._maiaPrecomputeReq;
                state._maiaPrecomputeReq = null;
                if (mr.resolve) mr.resolve(null);
            }
            if (state._precomputeCloudReq) {
                try { state._precomputeCloudReq.abort(); } catch (_) {}
                state._precomputeCloudReq = null;
            }
            if (state._premovePending) {
                clearPendingPremove();
            }
            if (state._premoveState) {
                const pm = state._premoveState;
                pm.aborted = true;
                if (pm.stepTimer) { clearTimeout(pm.stepTimer); pm.stepTimer = 0; }
                if (pm.verifyTimer) { clearTimeout(pm.verifyTimer); pm.verifyTimer = 0; }
                state._premoveState = null;
                if (!state._playMoveInFlight && !state._hoverState) {
                    SimCursor._moveGen = (SimCursor._moveGen || 0) + 1;
                }
                if (pm.pressed && pm.boardEl) {
                    pm.pressed = false;
                    const cancelPt = getOffBoardCancelPt(pm.boardEl, pm.fromPt);
                    dispatchBoardHoverMove(pm.boardEl, cancelPt, 1);
                    dispatchBoardHoverRelease(pm.boardEl, cancelPt, null);
                    deselectBoardSelection(pm.boardEl, pm.fromSq || null, pm.fromPt);
                }
                if (!pm.released && pm.oppFen && state._pmAttemptedOppFen === pm.oppFen) {
                    state._pmAttemptedOppFen = "";
                }
                if (!state._playMoveInFlight && !state._hoverState) {
                    SimCursor.setDragging(false);
                    SimCursor.active = false;
                }
            }
        }

        function probeLocalSfPrecompute(fenStr, depth, gen, timeoutMs = 1800) {
            return new Promise((resolve) => {
                if (gen !== state._precomputeGen || !state.localEngine || state.engineStatus !== "ready" || state.isLocalSearching || state.isThinking || state._pendingFenceToken) {
                    resolve(null);
                    return;
                }
                let settled = false;
                const finish = (v) => {
                    if (settled) return;
                    settled = true;
                    clearTimeout(tid);
                    resolve(v);
                };
                const job = { resolve: finish, cp1: null, cp2: null };
                const tid = setTimeout(() => {
                    if (state._precomputeLocalJob === job) {
                        state._precomputeLocalJob = null;
                        state.isLocalSearching = false;
                        try { state.localEngine?.postMessage("stop"); } catch (_) {}
                    }
                    finish(null);
                }, timeoutMs);
                state._precomputeLocalJob = job;
                state.isLocalSearching = true;
                if (state._lastMultiPV !== 1) {
                    state.localEngine.postMessage("setoption name MultiPV value 1");
                    state._lastMultiPV = 1;
                }
                state.localEngine.postMessage(`position fen ${fenStr}`);
                state.localEngine.postMessage(`go depth ${depth}`);
            });
        }

        function probeGraderPrecompute(fenStr, depth, gen, timeoutMs = 1800) {
            return new Promise((resolve) => {
                if (gen !== state._precomputeGen || !state.graderEngine || !state.graderReady || state.graderSearching) {
                    resolve(null);
                    return;
                }
                let settled = false;
                const finish = (v) => {
                    if (settled) return;
                    settled = true;
                    clearTimeout(tid);
                    resolve(v);
                };
                const job = { resolve: finish, cp1: null, cp2: null };
                const tid = setTimeout(() => {
                    if (state._precomputeGraderJob === job) {
                        state._precomputeGraderJob = null;
                        state.graderSearching = false;
                        try { state.graderEngine?.postMessage("stop"); } catch (_) {}
                    }
                    finish(null);
                }, timeoutMs);
                state._precomputeGraderJob = job;
                state.graderSearching = true;
                state.graderEngine.postMessage(`position fen ${fenStr}`);
                state.graderEngine.postMessage(`go depth ${depth}`);
            });
        }

        function probeMaiaPrecompute(fenStr, gen, timeoutMs = 1800) {
            return new Promise((resolve) => {
                // Allow one concurrent probe in normal mode (reqId-isolated), but never pile up >=2 un-abortable predicts on the worker.
                if (gen !== state._precomputeGen || !state.localEngine || state.engineStatus !== "ready" || (state._maiaInFlight || 0) >= 2) {
                    resolve(null);
                    return;
                }
                let settled = false;
                let reqId = 0;
                const finish = (v) => {
                    if (settled) return;
                    settled = true;
                    clearTimeout(tid);
                    resolve(v);
                };
                const tid = setTimeout(() => {
                    if (state._maiaPrecomputeReq?.reqId === reqId) state._maiaPrecomputeReq = null;
                    finish(null);
                }, timeoutMs);
                // Allocate a unique ID without replacing the active foreground request.
                reqId = (state._maiaRequestSeq = (state._maiaRequestSeq || 0) + 1);
                if (state._maiaPrecomputeReq?.resolve) state._maiaPrecomputeReq.resolve(null);
                state._maiaPrecomputeReq = { reqId, resolve: finish };
                let elo = Math.min(2600, Math.max(600, Number(settings.localMaiaElo) || 1500));
                if (settings.autoSkill) {
                    elo = Math.min(2600, Math.max(600, computeAutoSkillElo(getLatestEvalForYou(fenStr))));
                }
                const { getContiguousPriorFens } = require("analysis/local-analyze.js");
                const priorFens = getContiguousPriorFens(fenStr, state.fenHistory, 6);
                state._maiaInFlight = (state._maiaInFlight || 0) + 1;
                try {
                    state.localEngine.postMessage({ type: "predict", reqId, fen: fenStr, priorFens, selfElo: elo, oppoElo: elo });
                } catch (_) {
                    state._maiaInFlight = Math.max(0, (state._maiaInFlight || 0) - 1);
                    if (state._maiaPrecomputeReq?.reqId === reqId) state._maiaPrecomputeReq = null;
                    finish(null);
                }
            });
        }

        function probeCloudPrecompute(fenStr, depth, gen, fastScr = false, timeoutMs = 0) {
            return new Promise((resolve) => {
                if (gen !== state._precomputeGen || performance.now() < (state.cloudCooldowns?.chessapi || 0)) { resolve(null); return; }
                let done = false;
                const finish = (v) => { if (!done) { done = true; state._precomputeCloudReq = null; resolve(v); } };
                const markCooldown = (ms) => {
                    if (!state.cloudCooldowns) state.cloudCooldowns = {};
                    state.cloudCooldowns.chessapi = Math.max(state.cloudCooldowns.chessapi || 0, performance.now() + ms);
                };
                try {
                    const req = gmRequest({
                        method: "POST",
                        url: "https://chess-api.com/v1",
                        headers: { "Content-Type": "application/json" },
                        data: JSON.stringify({ fen: fenStr, depth: fastScr ? Math.min(7, Math.max(3, depth)) : Math.min(12, Math.max(6, depth)), maxThinkingTime: fastScr ? 12 : 35, taskId: Math.random().toString(36).slice(2) }),
                        timeout: timeoutMs > 0 ? timeoutMs : (fastScr ? 280 : 1100),
                        onload: (res) => {
                            if (res.status === 429) { markCooldown(45000); finish(null); return; }
                            if (gen !== state._precomputeGen || res.status !== 200) { finish(null); return; }
                            try {
                                const txt = res.responseText || "";
                                if (txt.includes("HIGH_USAGE")) { markCooldown(45000); finish(null); return; }
                                const j = JSON.parse(txt);
                                const it = Array.isArray(j) ? j[0] : j;
                                const mv = it?.move || it?.bestmove || it?.lan || null;
                                const cp = (typeof it?.centipawns === "number") ? it.centipawns : (it?.eval !== undefined ? Math.round(parseFloat(it.eval) * 100) : null);
                                const cont = Array.isArray(it?.continuationArr) ? it.continuationArr : [];
                                const pv = cont.length ? (cont[0] === mv ? cont : [mv, ...cont]) : (mv ? [mv] : []);
                                finish(mv ? { move: mv, cp1: cp, cp2: null, pv } : null);
                            } catch (_) { finish(null); }
                        },
                        onerror: () => { if (fastScr) markCooldown(15000); finish(null); },
                        ontimeout: () => { if (fastScr) markCooldown(15000); finish(null); }
                    });
                    state._precomputeCloudReq = req;
                } catch (_) { finish(null); }
            });
        }

        async function runOppTurnPrecompute(oppFen, gen) {
            if (!detectActiveVariant(getActiveGame()).isStandard) return;
            if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame())) return;
            const autoMvOn = isAutoMoveOn();
            const suggestPm = Boolean(settings.showPremoveSuggestion && !isSilentOn() && !isOverlayHidden("arrows"));
            if (!autoMvOn && !suggestPm) return;
            let cmOpp;
            try { cmOpp = new ChessMini(oppFen); } catch (_) { return; }
            const oppLegals = cmOpp.genLegalMoves();
            if (!oppLegals.length) return;

            const perf = settings.localPerfPreset || "standard";
            if (perf === "low") return;

            const curOppParts = oppFen.split(" ");
            const curOppPly = ((parseInt(curOppParts[5], 10) || 1) - 1) * 2 + (curOppParts[1] === "b" ? 1 : 0);
            if (curOppPly === 0) return;
            const pliesSinceHover = curOppPly - (state._lastHoverPly ?? -10);

            const isOnnx = settings.engineMode === "local" && getEngineById(settings.localModelId || "sf19_lite").format === "onnx";
            const hasLocalSf = (settings.engineMode === "local" && !isOnnx && state.engineStatus === "ready" && state.localEngine) || (state.graderReady && state.graderEngine);
            const pmClocks = getClockTimesMs(getActiveGame(), oppFen);
            const pmMyTurn = curOppParts[1] === "w" ? "b" : "w";
            const pmMyMs = pmClocks ? (pmMyTurn === "w" ? pmClocks.wMs : pmClocks.bMs) : 60000;
            const scrPm = getScrambleConfig();
            const isFlagOppPm = Boolean(isFlagOppActive(pmClocks, pmMyTurn));
            const isScrPm = Boolean((settings.scrambleMode && pmClocks && pmMyMs <= scrPm.threshMs) || isFlagOppPm);
            const hasNonStdGoal = Boolean(
                settings.autoSkill ||
                settings.playInsufficientDraw ||
                settings.checkmateTypeEnabled ||
                (settings.engineFocus && settings.engineFocus !== "balanced")
            );
            const canPremoveRun = Boolean(!document.hidden && settings.autoPremove && autoMvOn && (isScrPm || (!settings.premoveScrambleOnly && !hasNonStdGoal && !isOnnx)));
            const canComputePm = Boolean(canPremoveRun || suggestPm);
            const canHoverRun = Boolean(autoMvOn && !isScrPm && !document.hidden && settings.autoHover && isSimMouseOn() && !state._premovePlaced && pliesSinceHover >= (oppLegals.length <= 2 ? 2 : 4));
            if (!canComputePm && !canHoverRun) return;
            const isMoveLegalOnFen = (fenStr, uci) => {
                if (!fenStr || !uci || uci.length < 4) return false;
                try { return Boolean(new ChessMini(fenStr).moveUCI(uci)); } catch (_) { return false; }
            };
            const emitHintOnly = (move, targetFen = null) => {
                if (!suggestPm || !settings.showPremoveSuggestion) return;
                if (isBlunderGuardActive() && targetFen) {
                    const pred = predictMoveGrade(move, targetFen);
                    if (pred?.meta && isGradeGuarded(pred.meta.code)) return;
                }
                Visuals.showPremoveHint(move);
            };
            const emitSuggestedPremove = (move, targetFen = null) => {
                if (isBlunderGuardActive() && targetFen) {
                    const pred = predictMoveGrade(move, targetFen);
                    if (pred?.meta && isGradeGuarded(pred.meta.code)) return;
                }
                if (canPremoveRun) tryPremoveMove(move, oppFen);
                if (suggestPm && settings.showPremoveSuggestion) Visuals.showPremoveHint(move);
            };
            const pmMatCount = (curOppParts[0] || "").replace(/[^qrbnpQRBNP]/g, "").length;
            const isEndgamePm = pmMatCount <= 10;

            const oppB64 = fenToBoard64(oppFen);
            const oppSide = cmOpp.turn;
            const mySide = oppSide === "w" ? "b" : "w";
            const hasOurPieceAt = (sq) => {
                if (!oppB64 || !sq || sq.length < 2) return false;
                const idx = (8 - parseInt(sq[1], 10)) * 8 + (sq.charCodeAt(0) - 97);
                if (idx < 0 || idx > 63) return false;
                const ch = oppB64[idx];
                return ch !== "." && (mySide === "w" ? ch === ch.toUpperCase() : ch === ch.toLowerCase());
            };

            const plannedOpp = (Array.isArray(state.plannedPV) && state.plannedPV[0]) ? state.plannedPV[0].slice(0, 4) : null;
            const plannedReply = (Array.isArray(state.plannedPV) && state.plannedPV[1]) ? state.plannedPV[1] : null;
            const oppReplies = oppLegals.map(m => {
                const u = m.from + m.to + (m.promotion || "");
                const p = new ChessMini(oppFen);
                p.commitMove(m);
                const nf = p.fen();
                const isRecapToLast = Boolean(state.lastOurTo && u.slice(2, 4) === state.lastOurTo);
                let prio = 0;
                if (plannedOpp && u.slice(0, 4) === plannedOpp) prio += 100;
                if (isRecapToLast) prio += 90;
                const feat = oppB64 ? analyzeMoveFeatures(u, oppB64, oppSide, state.lastOurTo) : null;
                if (feat?.givesCheck) prio += 50;
                if (feat?.isCapture) prio += 25 + (feat.capVal || 0);
                return { uci: u, nextFen: nf, prio, isRecapToLast, isPlanned: Boolean(plannedOpp && u.slice(0, 4) === plannedOpp) };
            }).sort((a, b) => b.prio - a.prio);

            const waitFlagClear = async (chkFn, maxMs = 90) => {
                const t0 = performance.now();
                while (chkFn() && (performance.now() - t0) < maxMs) {
                    if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame())) return false;
                    await new Promise(r => setTimeout(r, 10));
                }
                return !chkFn();
            };

            const isValidPremoveGeometry = (b64, uci) => {
                if (!b64 || !uci || uci.length < 4) return false;
                if (uci.length > 4 && uci[4].toLowerCase() !== "q") return false;
                const ff = uci.charCodeAt(0) - 97, fr = 8 - parseInt(uci[1], 10);
                const tf = uci.charCodeAt(2) - 97, tr = 8 - parseInt(uci[3], 10);
                if (ff < 0 || ff > 7 || fr < 0 || fr > 7 || tf < 0 || tf > 7 || tr < 0 || tr > 7) return false;
                if (ff === tf && fr === tr) return false;
                const ch = b64[fr * 8 + ff];
                if (!ch || ch === ".") return false;
                const mine = (mySide === "w") ? (ch === ch.toUpperCase()) : (ch === ch.toLowerCase());
                if (!mine) return false;
                const p = ch.toLowerCase();
                const df = Math.abs(tf - ff), dr = Math.abs(tr - fr);
                if (p === "p") {
                    const fwd = (mySide === "w") ? (fr - tr) : (tr - fr);
                    const startR = (mySide === "w") ? 6 : 1;
                    return (df === 0 && (fwd === 1 || (fr === startR && fwd === 2))) || (df === 1 && fwd === 1);
                }
                if (p === "n") return (df === 1 && dr === 2) || (df === 2 && dr === 1);
                if (p === "b") return df === dr;
                if (p === "r") return df === 0 || dr === 0;
                if (p === "q") return df === dr || df === 0 || dr === 0;
                if (p === "k") return (df <= 1 && dr <= 1) || (dr === 0 && df === 2 && ff === 4);
                return false;
            };

            const pickInstantHeuristicPremove = (targetFen, oppMoveToSq) => {
                try {
                    const cm = new ChessMini(targetFen);
                    const legals = cm.genLegalMoves();
                    if (!legals.length) return null;
                    const tb64 = cm.b;
                    const pVals = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
                    let bestU = null, bestSc = -1e9;
                    for (const m of legals) {
                        const u = m.from + m.to + (m.promotion || "");
                        if (!isValidPremoveGeometry(oppB64, u)) continue;
                        const capCh = tb64[m.toIdx];
                        const capV = capCh !== "." ? (pVals[capCh.toLowerCase()] || 0) : 0;
                        const pcV = pVals[m.piece] || 0;
                        let sc = 0;
                        if (oppMoveToSq && m.to === oppMoveToSq) sc += 80 + capV * 10;
                        else if (capV > 0) sc += 40 + (capV - pcV * 0.4) * 8;
                        if (m.piece === "p") sc += (mySide === "w" ? (7 - m.fromR) : m.fromR) * 3;
                        else if (m.piece === "k" && Math.abs((m.toIdx % 8) - m.fromF) === 2) sc += 30;
                        else if (m.piece === "k") sc -= 18;
                        const simB = cm.applySim(m);
                        const oppKIdx = simB.indexOf(mySide === "w" ? "k" : "K");
                        if (oppKIdx >= 0 && isAttackedBy(simB, oppKIdx, mySide === "w")) sc += 22;
                        if (pcV >= 3 && seeCapture(simB, m.toIdx, mySide !== "w") > capV) sc -= (pcV * 12);
                        if (sc > bestSc) { bestSc = sc; bestU = u; }
                    }
                    return bestU;
                } catch (_) { return null; }
            };

            const isFullSendModePm = Boolean(isScrPm && settings.scramblePremoveMode === "fullsend");
            const smartPmBudget = computeSmartScrambleBudget(scrPm, pmMyMs, isFullSendModePm, isFlagOppPm);
            const probeTimeoutMs = isFullSendModePm ? 120 : (isScrPm ? Math.max(280, Math.min(900, smartPmBudget.searchMs || 450)) : 2400);
            const probeBestMove = async (fenStr, depth = 7) => {
                if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame())) return null;
                if (isOnnx && state.localEngine && state.engineStatus === "ready") {
                    const maiaSlowForScr = isScrPm && ((Number(state._maiaAvgLatencyMs) || 0) > 180 || (state._maiaInFlight || 0) > 0);
                    if (!maiaSlowForScr) {
                        return await probeMaiaPrecompute(fenStr, gen, probeTimeoutMs);
                    }
                }
                if (settings.engineMode === "local" && !isOnnx && state.localEngine && state.engineStatus === "ready") {
                    if ((state.isLocalSearching || state._pendingFenceToken) && isScrPm) {
                        await waitFlagClear(() => state.isLocalSearching || state._pendingFenceToken, isFullSendModePm ? 20 : 40);
                    }
                    if (!state.isLocalSearching && !state.isThinking && !state._pendingFenceToken) {
                        return await probeLocalSfPrecompute(fenStr, depth, gen, probeTimeoutMs);
                    }
                }
                if (state.graderReady && state.graderEngine) {
                    if (state.graderSearching && isScrPm) {
                        state.graderAborted = true;
                        state.graderStopSent = true;
                        try { state.graderEngine.postMessage("stop"); } catch (_) {}
                        await waitFlagClear(() => state.graderSearching, isFullSendModePm ? 20 : 35);
                    }
                    if (!state.graderSearching) {
                        return await probeGraderPrecompute(fenStr, depth, gen, probeTimeoutMs);
                    }
                }
                if (settings.engineMode === "cloud") {
                    if (isScrPm && (pmMyMs <= 6000 || performance.now() < (state.cloudCooldowns?.chessapi || 0))) return null;
                    return await probeCloudPrecompute(fenStr, isScrPm ? Math.min(5, depth) : Math.min(10, depth + 2), gen, isScrPm, isFullSendModePm ? 200 : (isScrPm ? 280 : 1100));
                }
                return null;
            };

            const isDrawRepetition = (move, fenAfterOpp, oppToSq, cpEst) => {
                if (cpEst !== null && cpEst < -90) return false;
                const bNext = fenToBoard64(fenAfterOpp);
                const sNext = fenAfterOpp.split(" ")[1] || "w";
                return Boolean(bNext && analyzeMoveFeatures(move, bNext, sNext, oppToSq).repCount >= 2);
            };

            const pValMapPm = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
            const isPremoveTacticallySafe = (candMove, targetFen, checkReplies = oppReplies, topOppRef = null, allowConditionalCapture = false) => {
                if (!candMove || candMove.length < 4 || !hasOurPieceAt(candMove.slice(0, 2))) return false;
                if (candMove.length > 4 && candMove[4].toLowerCase() !== "q") return false;
                let legalOnTarget = false;
                try { legalOnTarget = Boolean(new ChessMini(targetFen).moveUCI(candMove)); } catch (_) {}
                if (!legalOnTarget) return false;

                const fromF = candMove.charCodeAt(0) - 97, fromR = 8 - parseInt(candMove[1], 10);
                const toF = candMove.charCodeAt(2) - 97, toR = 8 - parseInt(candMove[3], 10);
                const fromIdx = fromR * 8 + fromF, toIdx = toR * 8 + toF;
                if (fromIdx < 0 || fromIdx > 63 || toIdx < 0 || toIdx > 63) return false;

                if (!isValidPremoveGeometry(oppB64, candMove)) return false;

                const oppIsW = (oppSide === "w");
                const movedRaw = oppB64 ? oppB64[fromIdx] : ".";
                const movedVal = pValMapPm[movedRaw.toLowerCase()] || 0;
                const forcingSet = new Set();
                if (topOppRef) forcingSet.add(topOppRef);
                for (const fr of oppReplies) {
                    if (forcingSet.size >= 5) break;
                    if (fr.isRecapToLast || fr.prio >= 25) forcingSet.add(fr);
                }

                for (const r of checkReplies) {
                    let cmAfter;
                    try {
                        cmAfter = new ChessMini(r.nextFen);
                        if (!cmAfter.moveUCI(candMove)) continue;
                    } catch (_) { continue; }

                    const bBefore = fenToBoard64(r.nextFen);
                    const bAfter = fenToBoard64(cmAfter.fen());
                    if (!bBefore || !bAfter) return false;

                    const movedCh = bBefore[fromIdx].toLowerCase();
                    const capCh = bBefore[toIdx];
                    const isEP = (movedCh === "p" && fromF !== toF && capCh === ".");
                    const capVal = isEP ? 1 : (pValMapPm[capCh.toLowerCase()] || 0);
                    const destLoss = seeCapture(bAfter, toIdx, oppIsW) - capVal;

                    if (movedVal >= 3) {
                        if (capVal > 0 && destLoss >= 1) return false;
                        if (destLoss >= 2) return false;
                    } else if (capVal > 0 && destLoss >= 1) {
                        return false;
                    }

                    if (forcingSet.has(r)) {
                        const relaxUnrelatedHang = isScrPm && pmMyMs <= 8000;
                        const minHangVal = relaxUnrelatedHang ? 9 : 3;
                        const minSeeLoss = relaxUnrelatedHang ? 5 : 2;
                        for (let idx = 0; idx < 64; idx++) {
                            if (idx === toIdx) continue;
                            const ch = bAfter[idx];
                            if (ch === "." || ch.toLowerCase() === "k") continue;
                            const mine = (mySide === "w") ? (ch === ch.toUpperCase()) : (ch === ch.toLowerCase());
                            if (!mine) continue;
                            const pv = pValMapPm[ch.toLowerCase()] || 0;
                            if (pv < minHangVal) continue;
                            const seeAfter = seeCapture(bAfter, idx, oppIsW);
                            if (seeAfter >= minSeeLoss) {
                                const seeBeforeReply = (bBefore[idx] === ch) ? seeCapture(bBefore, idx, oppIsW) : 0;
                                if (seeAfter > seeBeforeReply) return false;
                            }
                        }
                    }
                }
                return true;
            };

            if (canComputePm && !state._premovePlaced && !state._premovePending && (canPremoveRun ? state._pmAttemptedOppFen !== oppFen : true) && !hasActivePremove(getActiveBoardEl())) {
                const isFullSend = Boolean(isScrPm && settings.scramblePremoveMode === "fullsend");
                const targetVerifyDepth = hasLocalSf ? Math.min(14, Math.max(10, getActiveDepth())) : 10;
                const smartScrPmDepth = Math.min(10, Math.max(5, smartPmBudget.maxDepth - 1));
                const probeDepth = isScrPm ? (isFullSend ? 2 : smartScrPmDepth) : targetVerifyDepth;
                const recapReplies = oppReplies.filter(r => r.isRecapToLast);

                // 0) Instant 0ms Recapture Fast Path — FULL SEND or critical low clock (Smart mode prefers real depth-verified recaptures when time allows).
                if ((isFullSend || (isScrPm && pmMyMs <= 5500)) && recapReplies.length >= 1 && state.lastOurTo && curOppPly >= 1) {
                    const r0 = recapReplies[0];
                    let instantRecap = null;
                    if (plannedOpp && r0.uci.slice(0, 4) === plannedOpp && plannedReply && plannedReply.slice(2, 4) === state.lastOurTo) {
                        if (isMoveLegalOnFen(r0.nextFen, plannedReply)) instantRecap = plannedReply;
                    }
                    if (!instantRecap) {
                        try {
                            const cmR = new ChessMini(r0.nextFen);
                            const pValsR = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
                            const recaps = cmR.genLegalMoves()
                                .filter(m => m.to === state.lastOurTo && isValidPremoveGeometry(oppB64, m.from + m.to + (m.promotion || "")))
                                .map(m => {
                                    const u = m.from + m.to + (m.promotion || "");
                                    const pcV = pValsR[m.piece] || 0;
                                    const simB = cmR.applySim(m);
                                    const loss = seeCapture(simB, m.toIdx, mySide !== "w");
                                    return { u, pcV, loss };
                                })
                                .sort((a, b) => (a.loss - b.loss) || (a.pcV - b.pcV));
                            if (recaps.length && (isFullSend || recaps[0].loss <= 1)) {
                                instantRecap = recaps[0].u;
                            }
                        } catch (_) {}
                    }
                    if (instantRecap && isValidPremoveGeometry(oppB64, instantRecap) && !isDrawRepetition(instantRecap, r0.nextFen, r0.uci.slice(2, 4), 0)) {
                        if (isFullSend || isPremoveTacticallySafe(instantRecap, r0.nextFen, recapReplies, r0, true)) {
                            emitSuggestedPremove(instantRecap, r0.nextFen);
                            return;
                        }
                    }
                }

                // 1) Forced single reply -> guaranteed engine outcome (safe in both normal and scramble play).
                if (oppReplies.length === 1) {
                    const onlyRes = await probeBestMove(oppReplies[0].nextFen, isScrPm ? probeDepth : targetVerifyDepth);
                    if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || (!canPremoveRun && !suggestPm)) return;
                    const onlyMove = onlyRes?.move || (isFullSend ? pickInstantHeuristicPremove(oppReplies[0].nextFen, oppReplies[0].uci.slice(2, 4)) : null);
                    if (onlyMove && hasOurPieceAt(onlyMove.slice(0, 2)) && !isDrawRepetition(onlyMove, oppReplies[0].nextFen, oppReplies[0].uci.slice(2, 4), onlyRes?.cp1 ?? 0)) {
                        if (isMoveLegalOnFen(oppReplies[0].nextFen, onlyMove)) {
                            emitSuggestedPremove(onlyMove, oppReplies[0].nextFen);
                            return;
                        }
                    }
                }

                // 2) Instant 0ms Planned-PV Fast Path — FULL SEND or low clock (Smart mode verifies with engine depth first).
                if ((isFullSend || (isScrPm && pmMyMs <= 5500)) && plannedOpp && plannedReply && curOppPly >= 1) {
                    const pOppEntry = oppReplies.find(r => r.isPlanned);
                    if (pOppEntry) {
                        if (isMoveLegalOnFen(pOppEntry.nextFen, plannedReply) && hasOurPieceAt(plannedReply.slice(0, 2)) && !isDrawRepetition(plannedReply, pOppEntry.nextFen, pOppEntry.uci.slice(2, 4), 0)) {
                            const plausibleSet = [pOppEntry, ...oppReplies.filter(r => r !== pOppEntry && (r.isRecapToLast || r.prio >= 45)).slice(0, 2)];
                            if (isFullSend || isPremoveTacticallySafe(plannedReply, pOppEntry.nextFen, plausibleSet, pOppEntry, true)) {
                                emitSuggestedPremove(plannedReply, pOppEntry.nextFen);
                                return;
                            }
                        }
                    }
                }

                // 3) Full Send Ultra-Fast Path: single depth-2 probe OR immediate heuristic fallback (zero double-search stalls!)
                if (isFullSend && curOppPly >= 1) {
                    const topOppFs = oppReplies.find(r => r.isPlanned) || recapReplies[0] || oppReplies[0];
                    let fsMove = null;
                    if (pmMyMs > 4000) {
                        const oppPredFs = await probeBestMove(oppFen, 2);
                        if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || (!canPremoveRun && !suggestPm)) return;
                        if (oppPredFs?.move) {
                            const predEntry = oppReplies.find(r => r.uci.slice(0, 4) === oppPredFs.move.slice(0, 4));
                            if (predEntry && Array.isArray(oppPredFs.pv) && oppPredFs.pv.length >= 2 && oppPredFs.pv[0]?.slice(0, 4) === predEntry.uci.slice(0, 4)) {
                                fsMove = oppPredFs.pv[1];
                                state.plannedPV = oppPredFs.pv.slice();
                            }
                        }
                    }
                    if (!fsMove) {
                        fsMove = pickInstantHeuristicPremove(topOppFs.nextFen, topOppFs.uci.slice(2, 4));
                    }
                    if (!fsMove) {
                        const quickResFs = await probeBestMove(topOppFs.nextFen, 2);
                        if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || (!canPremoveRun && !suggestPm)) return;
                        fsMove = quickResFs?.move || null;
                    }
                    if (fsMove && isValidPremoveGeometry(oppB64, fsMove) && !isDrawRepetition(fsMove, topOppFs.nextFen, topOppFs.uci.slice(2, 4), 0)) {
                        emitSuggestedPremove(fsMove, topOppFs.nextFen);
                        return;
                    }
                    state._pmRetryAfter = performance.now() + 140;
                    return;
                }

                // 4) Self-cancelling Recapture Premove onto our last moved square.
                // Outside scramble: ONLY allow if our piece is still on lastOurTo, strictly illegal on ALL non-recapture replies, AND the exact same engine best move on ALL recapture replies.
                const maxRecapVerify = isScrPm ? 1 : (hasLocalSf ? 6 : 2);
                if (recapReplies.length >= 1 && recapReplies.length <= maxRecapVerify && state.lastOurTo && hasOurPieceAt(state.lastOurTo)) {
                    const r0 = recapReplies[0];
                    const recapCand = await probeBestMove(r0.nextFen, probeDepth);
                    if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || (!canPremoveRun && !suggestPm)) return;
                    const mvR = recapCand?.move;
                    if (mvR && mvR.slice(2, 4) === state.lastOurTo &&
                        isPremoveTacticallySafe(mvR, r0.nextFen, recapReplies, r0, true) &&
                        !isDrawRepetition(mvR, r0.nextFen, r0.uci.slice(2, 4), recapCand.cp1)) {
                        let allRecapsGuaranteed = true;
                        if (!isScrPm) {
                            // Must self-cancel if opponent does NOT capture our piece on lastOurTo.
                            for (const nr of oppReplies) {
                                if (!nr.isRecapToLast && isMoveLegalOnFen(nr.nextFen, mvR)) {
                                    allRecapsGuaranteed = false;
                                    break;
                                }
                            }
                            // Must produce the exact same engine best move for EVERY possible recapture piece.
                            if (allRecapsGuaranteed) {
                                for (let i = 1; i < recapReplies.length; i++) {
                                    const rr = recapReplies[i];
                                    if (!isMoveLegalOnFen(rr.nextFen, mvR)) continue;
                                    const rrRes = await probeBestMove(rr.nextFen, probeDepth);
                                    if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || (!canPremoveRun && !suggestPm)) return;
                                    if (!rrRes?.move || rrRes.move !== mvR || isDrawRepetition(mvR, rr.nextFen, rr.uci.slice(2, 4), rrRes.cp1)) {
                                        allRecapsGuaranteed = false;
                                        break;
                                    }
                                }
                            }
                        }
                        if (allRecapsGuaranteed) {
                            emitSuggestedPremove(mvR, r0.nextFen);
                            return;
                        }
                    }
                }

                // 5) Small forced / endgame subset: outside scramble, verify ALL legal opponent replies.
                // Every reply must either make candMove strictly illegal (self-cancelling) OR return the exact same engine best move.
                const smallCap = hasLocalSf ? (isScrPm ? 10 : 8) : 3;
                if (oppReplies.length <= smallCap) {
                    const seed = oppReplies[0];
                    const firstRes = await probeBestMove(seed.nextFen, probeDepth);
                    if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || (!canPremoveRun && !suggestPm)) return;
                    const candMove = firstRes?.move;
                    const checkSubset = isScrPm ? oppReplies.slice(0, 3) : oppReplies;
                    if (candMove && isPremoveTacticallySafe(candMove, seed.nextFen, checkSubset, seed, true) && !isDrawRepetition(candMove, seed.nextFen, seed.uci.slice(2, 4), firstRes.cp1)) {
                        let allGood = true;
                        if (!isScrPm) {
                            for (let i = 1; i < oppReplies.length; i++) {
                                const r = oppReplies[i];
                                if (!isMoveLegalOnFen(r.nextFen, candMove)) continue;
                                const res = await probeBestMove(r.nextFen, probeDepth);
                                if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || (!canPremoveRun && !suggestPm)) return;
                                if (!res?.move || res.move !== candMove || isDrawRepetition(candMove, r.nextFen, r.uci.slice(2, 4), res.cp1)) {
                                    allGood = false;
                                    break;
                                }
                            }
                        }
                        if (allGood) {
                            emitSuggestedPremove(candMove, seed.nextFen);
                            return;
                        }
                    }
                }

                // 6) Scramble-only speed premove (or visual-only suggestion arrow outside scramble — NEVER auto-premoves unverified lines!).
                if ((isScrPm || suggestPm) && curOppPly >= (isScrPm ? 1 : 3)) {
                    let topOpp = oppReplies.find(r => r.isPlanned) || null;
                    let directReplyMove = null;
                    let directCp = 0;

                    if (!topOpp && oppReplies.length > 1) {
                        const oppPred = await probeBestMove(oppFen, isScrPm ? probeDepth : 6);
                        if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || (!canPremoveRun && !suggestPm)) return;
                        if (oppPred?.move) {
                            topOpp = oppReplies.find(r => r.uci === oppPred.move) || oppReplies.find(r => r.uci.slice(0, 4) === oppPred.move.slice(0, 4)) || null;
                            if (topOpp && Array.isArray(oppPred.pv) && oppPred.pv.length >= 2 && oppPred.pv[0]?.slice(0, 4) === topOpp.uci.slice(0, 4)) {
                                directReplyMove = oppPred.pv[1];
                                directCp = oppPred.cp1 ?? 0;
                                state.plannedPV = oppPred.pv.slice();
                            }
                        }
                    }
                    if (!topOpp) topOpp = recapReplies[0] || oppReplies[0];

                    let candMove = directReplyMove;
                    let candCp = directCp;
                    if (!candMove && topOpp.isPlanned && plannedReply) {
                        if (isMoveLegalOnFen(topOpp.nextFen, plannedReply)) candMove = plannedReply;
                    }
                    if (!candMove) {
                        const candRes = await probeBestMove(topOpp.nextFen, isScrPm ? probeDepth : 5);
                        if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || (!canPremoveRun && !suggestPm)) return;
                        candMove = candRes?.move || null;
                        candCp = candRes?.cp1 ?? 0;
                    }
                    if (!candMove && isScrPm && (isFullSend || pmMyMs <= 3500)) {
                        candMove = pickInstantHeuristicPremove(topOpp.nextFen, topOpp.uci.slice(2, 4));
                    }
                    if (candMove && isValidPremoveGeometry(oppB64, candMove) && !isDrawRepetition(candMove, topOpp.nextFen, topOpp.uci.slice(2, 4), candCp)) {
                        const isSelfCancelRecap = Boolean(state.lastOurTo && candMove.slice(2, 4) === state.lastOurTo);
                        if (isSelfCancelRecap && isPremoveTacticallySafe(candMove, topOpp.nextFen, recapReplies.length ? recapReplies : [topOpp], topOpp, true)) {
                            if (isScrPm) emitSuggestedPremove(candMove, topOpp.nextFen);
                            else emitHintOnly(candMove, topOpp.nextFen);
                            return;
                        }
                        const plausibleReplies = [topOpp, ...oppReplies.filter(r => r !== topOpp && (r.isRecapToLast || r.prio >= 45)).slice(0, isScrPm ? 2 : 3)];
                        if (isPremoveTacticallySafe(candMove, topOpp.nextFen, plausibleReplies, topOpp, true)) {
                            if (isScrPm) emitSuggestedPremove(candMove, topOpp.nextFen);
                            else emitHintOnly(candMove, topOpp.nextFen);
                            return;
                        }
                    } else if (isScrPm && !candMove) {
                        state._pmRetryAfter = performance.now() + 140;
                    }
                }
            }

            if (!canHoverRun || state._premovePlaced) return;
            const hoverStartAt = performance.now();

            // Selective expected-line hover from our already-calculated PV
            if (plannedOpp && plannedReply && hasOurPieceAt(plannedReply.slice(0, 2))) {
                const pEntry = oppReplies.find(r => r.isPlanned);
                if (pEntry) {
                    const pHoverProb = pEntry.isRecapToLast ? 0.36 : 0.16;
                    if (Math.random() <= pHoverProb) {
                        let pLegal = false;
                        try { pLegal = Boolean(new ChessMini(pEntry.nextFen).moveUCI(plannedReply)); } catch (_) {}
                        if (pLegal && !isDrawRepetition(plannedReply, pEntry.nextFen, pEntry.uci.slice(2, 4), 0)) {
                            const expectedBoards = new Set([pEntry.nextFen.split(" ")[0]]);
                            const hoverDelay = pEntry.isRecapToLast
                                ? Math.round(Math.min(420, Math.max(170, SimCursor._logNorm(245, 0.25))))
                                : Math.round(Math.min(560, Math.max(210, SimCursor._logNorm(320, 0.28))));
                            setTimeout(() => {
                                if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isSimMouseOn() || !settings.autoHover) return;
                                state._lastHoverPly = curOppPly;
                                startHoverMove(plannedReply, oppFen, { isUnconditional: false, expectedNextFens: expectedBoards });
                            }, hoverDelay);
                            return;
                        }
                    }
                }
            }

            // Predict opponent's #1 likely reply (recapture or quick depth-6 probe) & occasionally hover our best response
            let topOppEntry = oppReplies.find(r => r.isRecapToLast) || null;
            if (!topOppEntry && oppReplies.length > 1) {
                const oppProbe = await probeBestMove(oppFen, 6);
                if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isSimMouseOn() || !settings.autoHover) return;
                if (oppProbe?.move) {
                    topOppEntry = oppReplies.find(r => r.uci === oppProbe.move) || oppReplies.find(r => r.uci.slice(0, 4) === oppProbe.move.slice(0, 4)) || null;
                }
            }
            if (!topOppEntry) topOppEntry = oppReplies[0];

            const ourReplyRes = await probeBestMove(topOppEntry.nextFen, 7);
            if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isSimMouseOn() || !settings.autoHover) return;
            const candHover = ourReplyRes?.move;
            if (!candHover || !hasOurPieceAt(candHover.slice(0, 2))) return;
            if (isDrawRepetition(candHover, topOppEntry.nextFen, topOppEntry.uci.slice(2, 4), ourReplyRes.cp1)) return;

            let currentlyLegal = false;
            try { currentlyLegal = Boolean(new ChessMini(oppFen).moveUCI(candHover)); } catch (_) {}
            const hoverProb = (oppLegals.length <= 2 || topOppEntry.isRecapToLast || !currentlyLegal) ? 0.34 : (perf === "standard" ? 0.12 : 0.18);
            if (Math.random() > hoverProb) return;

            const expectedBoards = new Set([topOppEntry.nextFen.split(" ")[0]]);
            const secondaryReplies = oppReplies.filter(r => r !== topOppEntry && (r.isRecapToLast || r.prio >= 50)).slice(0, perf === "standard" ? 1 : 2);
            for (const sec of secondaryReplies) {
                try {
                    if (!new ChessMini(sec.nextFen).moveUCI(candHover)) continue;
                } catch (_) { continue; }
                const secRes = await probeBestMove(sec.nextFen, 6);
                if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isSimMouseOn() || !settings.autoHover) return;
                if (secRes?.move === candHover) expectedBoards.add(sec.nextFen.split(" ")[0]);
            }

            const elapsedHover = performance.now() - hoverStartAt;
            const targetReactMs = Math.round(Math.min(540, Math.max(185, SimCursor._logNorm(290, 0.28))));
            const remHoverWait = Math.max(0, targetReactMs - elapsedHover);
            if (remHoverWait > 25) {
                setTimeout(() => {
                    if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isSimMouseOn() || !settings.autoHover) return;
                    state._lastHoverPly = curOppPly;
                    startHoverMove(candHover, oppFen, { isUnconditional: oppLegals.length === 1, expectedNextFens: expectedBoards });
                }, remHoverWait);
            } else {
                if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isSimMouseOn() || !settings.autoHover) return;
                state._lastHoverPly = curOppPly;
                startHoverMove(candHover, oppFen, { isUnconditional: oppLegals.length === 1, expectedNextFens: expectedBoards });
            }
        }

        function scheduleOppTurnPrecompute(oppFen) {
            if (!detectActiveVariant(getActiveGame()).isStandard) { cancelOppTurnPrecompute(); return; }
            if ((settings.localPerfPreset || "standard") === "low") { cancelOppTurnPrecompute(); return; }
            const wantSuggestOnly = Boolean(settings.showPremoveSuggestion && !isSilentOn() && !isOverlayHidden("arrows"));
            const wantAutoWork = Boolean(isAutoMoveOn() && (settings.autoPremove || (settings.autoHover && isSimMouseOn())));
            if (!oppFen || isStartPosFen(oppFen) || isPuzzlePage() || !isLiveGameActive() || (!wantAutoWork && !wantSuggestOnly) || isUserTurn(getActiveGame())) {
                cancelOppTurnPrecompute();
                return;
            }
            if (settings.searchMoves?.trim()) return;
            // Never abort an already in-flight, pending, or placed premove when re-checking the same position.
            if (state._premovePlaced || state._premovePending || state._premoveState || state._pmAttemptedOppFen === oppFen || hasActivePremove(getActiveBoardEl())) return;
            cancelOppTurnPrecompute();
            state._precomputeScheduledFen = oppFen;
            const gen = state._precomputeGen;
            const clksNow = getClockTimesMs(getActiveGame(), oppFen);
            const oppSideNow = (oppFen.split(" ")[1] || "w");
            const myMsNow = clksNow ? (oppSideNow === "w" ? clksNow.bMs : clksNow.wMs) : 60000;
            const mySideNow = oppSideNow === "w" ? "b" : "w";
            const fastStart = Boolean((settings.scrambleMode && clksNow && myMsNow <= getScrambleConfig().threshMs) || isFlagOppActive(clocksOrNull(clksNow), mySideNow));
            if (fastStart) {
                runOppTurnPrecompute(oppFen, gen);
            } else {
                setTimeout(() => {
                    if (gen !== state._precomputeGen || !isLiveGameActive() || isUserTurn(getActiveGame()) || (!isAutoMoveOn() && !settings.showPremoveSuggestion)) return;
                    runOppTurnPrecompute(oppFen, gen);
                }, 30);
            }
            function clocksOrNull(c) { return c || null; }
        }

        Object.assign(exports, {
            cancelOppTurnPrecompute,
            probeLocalSfPrecompute,
            probeGraderPrecompute,
            probeMaiaPrecompute,
            probeCloudPrecompute,
            runOppTurnPrecompute,
            scheduleOppTurnPrecompute
        });
    });

    // --- module: automation/move-executor.js ---
    __BC.define("automation/move-executor.js", function (module, exports, require) {
        const { RT } = require("core/runtime.js");
        const { state, settings } = require("core/state.js");
        const { _pageWin, sfDbg, isWcSite, isCgSite, isMobileDevice, isPuzzlePage, isAutoRunOn, isSimMouseOn, isSilentOn, getMainBoardEl, isCcPartnerBoardEl, getActiveGame, isBoardFlipped } = require("core/config.js");
        const { saveSetting } = require("core/storage.js");
        const { _wsState, _cgDocMoves, _cgDocUps, _cgDocTouchEnds } = require("hooks/ws-capture.js");
        const { stripFenPocket, getRawBoardFEN, sanitizeFEN } = require("chess/board-fen.js");
        const findCcBughouseHandPieceEl = (...args) => require("chess/cc-variants-adapter.js").findCcBughouseHandPieceEl(...args);
        const { readRawClocks } = require("analysis/clocks.js");
        const { SoundMods } = require("features/studio-mods.js");
        const { Visuals } = require("visuals/visual-manager.js");
        const { SimCursor } = require("visuals/sim-cursor.js");
        const { isBlunderGuardActive, isGradeGuarded, PromoVisual } = require("visuals/grade-promo-visuals.js");
        const { PV, MultiBest } = require("visuals/pv-multibest.js");
        const { predictMoveGrade } = require("engines/grader.js");
        const { getScrambleConfig, getFlagOppConfig, isUserTurn } = require("analysis/dispatch.js");
        const formatLiveResult = (...args) => require("analysis/dispatch.js").formatLiveResult(...args);
        const updateUI = (...args) => require("ui/update-ui.js").updateUI(...args);
        const { nextExecToken, isExecActive, computeDragTiming, dispatchCurvedMouseSteps, watchCgPromoChoice, watchCcPromoChoice, dismissStaleCcPromo, deselectBoardSelection, cancelHoverMove, completeHoverDrop, isStartPosFen, isPremoveBlockingTurn, hasActivePremove, clearPendingPremove, getActiveBoardEl, getBoardGridEl, dispatchBoardHoverPress, dispatchBoardHoverMove, dispatchBoardHoverRelease, getSqClientPt } = require("automation/hover-premove.js");
        const cancelOppTurnPrecompute = (...args) => require("automation/precompute.js").cancelOppTurnPrecompute(...args);

        function playBlunderGuardAlertSound() {
            try { SoundMods.play("lowTime"); } catch (_) {}
            try {
                const AudioCtx = _pageWin.AudioContext || _pageWin.webkitAudioContext || (typeof AudioContext === "function" ? AudioContext : null);
                if (!AudioCtx) return;
                const ctx = new AudioCtx();
                const now = ctx.currentTime;
                const playTone = (freq, startOff, dur) => {
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();
                    osc.type = "triangle";
                    osc.frequency.setValueAtTime(freq, now + startOff);
                    gain.gain.setValueAtTime(0.001, now + startOff);
                    gain.gain.exponentialRampToValueAtTime(0.14, now + startOff + 0.015);
                    gain.gain.exponentialRampToValueAtTime(0.001, now + startOff + dur);
                    osc.connect(gain);
                    gain.connect(ctx.destination);
                    osc.start(now + startOff);
                    osc.stop(now + startOff + dur + 0.02);
                };
                playTone(660, 0, 0.11);
                playTone(440, 0.13, 0.18);
                setTimeout(() => { try { ctx.close(); } catch (_) {} }, 500);
            } catch (_) {}
        }

        function checkBlunderGuard(move, fen, opts = null) {
            if (!isBlunderGuardActive() || !move || move.length < 4 || !fen) {
                return { triggered: false, reason: "", grade: null };
            }
            const pred = predictMoveGrade(move, fen, opts || undefined);
            if (!pred?.meta || !isGradeGuarded(pred.meta.code)) {
                return { triggered: false, reason: "", grade: pred?.meta || null };
            }
            const extra = pred.winLoss >= 1
                ? `-${pred.winLoss.toFixed(0)}% win`
                : (pred.hangLoss >= 3 ? `Hangs -${pred.hangLoss}` : "");
            const reason = extra ? `${pred.meta.label} (${extra})` : pred.meta.label;
            return { triggered: true, reason, grade: pred.meta };
        }

        function findSafeUnguardedMove(fen, blockedMove = "", poolOverride = null) {
            if (!fen || !isBlunderGuardActive()) return null;
            const blocked = String(blockedMove || "").toLowerCase();
            const boardTurnKey = String(fen).split(" ").slice(0, 2).join(" ");
            const samePos = Boolean(state.lastSentFEN && state.lastSentFEN.split(" ").slice(0, 2).join(" ") === boardTurnKey);
            const mpv = samePos ? (state.localMultiPV || {}) : {};
            const mpvEntries = Object.keys(mpv)
                .map((k) => parseInt(k, 10))
                .filter((n) => Number.isFinite(n) && n > 0)
                .sort((a, b) => a - b)
                .map((k) => mpv[k])
                .filter((p) => p && p.move);
            const pvMap = new Map();
            for (const p of mpvEntries) {
                if (!pvMap.has(p.move.toLowerCase())) pvMap.set(p.move.toLowerCase(), p);
            }
            const side = (fen.split(" ")[1] || "w");
            const pool = [];
            const seen = new Set();
            const pushCand = (c) => {
                const mv = c?.move;
                if (!mv || typeof mv !== "string" || mv.length < 4) return;
                const key = mv.toLowerCase();
                if (seen.has(key)) return;
                seen.add(key);
                pool.push(c);
            };
            if (Array.isArray(poolOverride)) poolOverride.forEach(pushCand);
            if (samePos && Array.isArray(state.lastCandidates)) state.lastCandidates.forEach(pushCand);
            for (const p of mpvEntries) {
                pushCand({
                    move: p.move,
                    evalWhite: p.type === "mate" ? null : (typeof p.whiteVal === "number" ? (p.whiteVal / 100) : null),
                    mate: p.type === "mate" ? p.whiteVal : (p.mate ?? null),
                    cpMover: p.cpMover,
                    side,
                    evalPending: Boolean(p.evalPending)
                });
            }
            const snaps = state.gradeSnapshots || {};
            const snap = snaps[fen] || Object.values(snaps).find((s) => s && s.fen && s.fen.split(" ").slice(0, 2).join(" ") === boardTurnKey) || null;
            const ordered = [];
            const orderedSeen = new Set();
            const pushOrdered = (c) => {
                const mv = c?.move;
                if (!mv || typeof mv !== "string" || mv.length < 4) return;
                const key = mv.toLowerCase();
                if (orderedSeen.has(key)) return;
                orderedSeen.add(key);
                ordered.push(c);
            };
            // Always prioritize the full-strength grader's bestMove over weakened/pending candidates.
            if (snap?.bestMove) {
                const snapCand = {
                    move: snap.bestMove,
                    evalWhite: snap.evalWhite != null ? parseFloat(snap.evalWhite) : null,
                    mate: snap.mate ?? null,
                    side,
                    evalPending: false
                };
                pushCand(snapCand);
                pushOrdered(snapCand);
            }
            for (const c of pool) pushOrdered(c);
            if (!ordered.length) return null;
            const { ChessMini } = require("chess/chess-mini.js");
            const { predictMoveGrade } = require("engines/grader.js");
            let unverifiedFallback = null;
            for (const cand of ordered) {
                if (blocked && cand.move.toLowerCase() === blocked) continue;
                try {
                    if (!String(cand.move).includes("@") && !new ChessMini(fen).moveUCI(cand.move)) continue;
                } catch (_) {}
                const pred = predictMoveGrade(cand.move, fen, { cand, allCands: pool });
                if (pred?.meta && isGradeGuarded(pred.meta.code)) continue;
                const pick = {
                    move: cand.move,
                    cand,
                    allCands: pool,
                    pvObj: pvMap.get(cand.move.toLowerCase()) || null
                };
                if (pred?.verified || (snap?.bestMove && cand.move.toLowerCase() === snap.bestMove.toLowerCase()) || !cand.evalPending) {
                    return pick;
                }
                if (!unverifiedFallback) unverifiedFallback = pick;
            }
            return unverifiedFallback;
        }

        function triggerBlunderGuardPause(move, reason) {
            if (state._autoMoveTimerId) {
                clearTimeout(state._autoMoveTimerId);
                state._autoMoveTimerId = null;
            }
            const curRaw = getRawBoardFEN();
            const curClean = curRaw ? sanitizeFEN(curRaw) : "";
            const pauseFen = curClean || state.lastSentFEN || "";
            state._blunderGuardPausedFen = pauseFen;
            if (pauseFen) state.lastSanitizedBoardFEN = pauseFen;
            state.currentBestMove = null;
            state._playMoveInFlight = 0;
            state.pendingManualMove = false;
            state._siteMouseDown = false;
            Visuals.removeByType("bestmove");
            Visuals.removeByType("analysis");
            PV.clear();
            if (settings.showMultiBest) MultiBest.draw();
            PromoVisual.draw();
            cancelOppTurnPrecompute();
            cancelHoverMove();
            SimCursor.abortMarkings();
            SimCursor.abortAttempt();
            if (!isSimMouseOn()) SimCursor.hide();
            // Keep Auto-Move active so Blunder Guard filters guarded moves without disabling automation.
            const autoOn = Boolean(settings.autoMove);
            const title = autoOn ? "Blunder Guard: Move Filtered (Auto-Move Active)" : "Blunder Guard: Move Blocked";
            state.lastLiveResult = formatLiveResult("!!", { text: title, color: "#f85149" }, "", `Blocked ${move} (${reason || "guarded grade"})`);
            playBlunderGuardAlertSound();
            updateUI();
        }

        function playCcVarDomClickMove(uci, boardElOverride = null, preFen = "", forceInstant = false, forceDrag = false) {
            const boardEl = boardElOverride || getActiveBoardEl();
            if (!boardEl || !uci || uci.length < 4) return false;
            const isWc = isWcSite();
            SimCursor.abortMarkings();
            SimCursor.abortAttempt();
            SimCursor.cancelCoast();
            SimCursor.cancelIdle();
            const isDrop = /^[pnbrq]@[a-h][1-8]$/i.test(uci);
            const toSq = uci.slice(2, 4).toLowerCase();
            const toPt = getSqClientPt(boardEl, toSq, "center");
            if (!toPt) return false;
            const isOwnOverlay = (el) => Boolean(el && (el === state._shadowMount || el === state._simCursorMount || el.closest?.(".board-highlight, .board-pv-arrow, .board-multibest-el, .sf-overlay, .cg-bot-native")));
            const hitSqTarget = (pt) => {
                try {
                    const el = document.elementFromPoint?.(pt.x, pt.y);
                    if (el && !isOwnOverlay(el) && (el === boardEl || boardEl.contains?.(el))) return el;
                } catch (_) {}
                return getBoardGridEl(boardEl) || boardEl;
            };
            const clickAt = (target, pt, holdMs = 0, afterUp = null) => {
                if (!target || !pt) { if (afterUp) afterUp(); return; }
                const init0 = { ...SimCursor.makeMouseInit(pt.x, pt.y, 0, true), button: 0, buttons: 0 };
                const init1 = { ...init0, buttons: 1 };
                const fireDown = () => {
                    RT.syntheticActive = true;
                    try {
                        const pd = SimCursor.createPointerEvent("pointerdown", { ...init1, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0.5 });
                        if (pd) target.dispatchEvent(pd);
                        const md = SimCursor.createMouseEvent("mousedown", init1);
                        if (md) target.dispatchEvent(md);
                    } catch (_) {} finally {
                        RT.syntheticActive = false;
                    }
                };
                const fireUp = () => {
                    RT.syntheticActive = true;
                    try {
                        const pu = SimCursor.createPointerEvent("pointerup", { ...init0, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
                        if (pu) target.dispatchEvent(pu);
                        const mu = SimCursor.createMouseEvent("mouseup", init0);
                        if (mu) target.dispatchEvent(mu);
                        const ck = SimCursor.createMouseEvent("click", init0);
                        if (ck) target.dispatchEvent(ck);
                    } catch (_) {} finally {
                        RT.syntheticActive = false;
                    }
                    if (afterUp) afterUp();
                };
                fireDown();
                if (holdMs > 0 && !document.hidden) setTimeout(fireUp, holdMs);
                else fireUp();
            };
            let srcTarget = null;
            let srcPt = null;
            if (isDrop) {
                const dropPiece = uci[0].toUpperCase();
                const fenTurn = (preFen || state.lastSentFEN || state.lastSeenFEN || "").split(" ")[1];
                const isBlk = (fenTurn === "b" || fenTurn === "w")
                    ? (fenTurn === "b")
                    : ((state.playingAs === 1 || state.playingAs === 2) ? (state.playingAs === 2) : isBoardFlipped(boardEl));
                const myCol = isBlk ? "6" : "5";
                srcTarget = boardEl.querySelector?.(`.TheBoard-pieces .piece[data-bank][data-piece="${dropPiece}"][data-color="${myCol}"]`)
                    || findCcBughouseHandPieceEl(dropPiece, isBlk, boardEl)
                    || null;
                if (!srcTarget) return false;
                const r = srcTarget.getBoundingClientRect?.();
                srcPt = (r && r.width > 0 && r.height > 0) ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : toPt;
            } else {
                const fromSq = uci.slice(0, 2).toLowerCase();
                srcPt = getSqClientPt(boardEl, fromSq, "center");
                if (!srcPt) return false;
                srcTarget = hitSqTarget(srcPt);
            }
            const execTok = nextExecToken();
            if (forceDrag && !isDrop) {
                const dragFlight = performance.now();
                state._playMoveInFlight = dragFlight;
                const clearDragFlight = () => { if (state._playMoveInFlight === dragFlight) state._playMoveInFlight = 0; };
                const emitDrag = (type, pType, pt, btns) => {
                    const init = { ...SimCursor.makeMouseInit(pt.x, pt.y, btns, true), button: 0, buttons: btns };
                    RT.syntheticActive = true;
                    try {
                        const pe = SimCursor.createPointerEvent(pType, { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: btns ? 0.5 : 0 });
                        if (pe) srcTarget.dispatchEvent(pe);
                        const me = SimCursor.createMouseEvent(type, init);
                        if (me) srcTarget.dispatchEvent(me);
                    } catch (_) {} finally {
                        RT.syntheticActive = false;
                    }
                };
                emitDrag("mousedown", "pointerdown", srcPt, 1);
                const step = (frac) => ({ x: srcPt.x + (toPt.x - srcPt.x) * frac, y: srcPt.y + (toPt.y - srcPt.y) * frac });
                const finishDrag = () => {
                    if (!boardEl.isConnected || !isExecActive(execTok)) { emitDrag("mouseup", "pointerup", srcPt, 0); clearDragFlight(); return; }
                    emitDrag("mousemove", "pointermove", step(0.45), 1);
                    emitDrag("mousemove", "pointermove", step(0.85), 1);
                    emitDrag("mousemove", "pointermove", toPt, 1);
                    emitDrag("mouseup", "pointerup", toPt, 0);
                    clearDragFlight();
                    if (uci.length > 4) {
                        if (isWc) require("chess/worldchess-adapter.js").watchWcPromoChoice(uci);
                        else watchCcPromoChoice(uci);
                    }
                };
                if (document.hidden) finishDrag();
                else setTimeout(finishDrag, 24);
                return true;
            }
            const useCurvedVar = Boolean(!forceInstant && isSimMouseOn() && !isMobileDevice() && !document.hidden);
            if (useCurvedVar) {
                const isScrVar = Boolean(state.searchTrace?.isScramble);
                const gridRect = getBoardGridEl(boardEl)?.getBoundingClientRect?.();
                const curStart = SimCursor.getLivePt(boardEl);
                const vt = computeDragTiming(curStart, srcPt, toPt, gridRect?.width || 440, { kind: "variant", isScramble: isScrVar });
                const myFlight = performance.now();
                state._playMoveInFlight = myFlight;
                state._ccMovePending = null;
                const clearFlight = () => {
                    if (state._playMoveInFlight === myFlight) state._playMoveInFlight = 0;
                    SimCursor.setDragging(false);
                    SimCursor.active = false;
                };
                const varIsCurrent = () => boardEl.isConnected && isExecActive(execTok, { checkSim: true });
                const emitVarHover = (x, y) => { if (varIsCurrent()) SimCursor.move(x, y, true); };
                const runVarGap = (fn, ms) => (document.hidden ? fn() : setTimeout(fn, ms));
                SimCursor.setDragging(false);
                dispatchCurvedMouseSteps(curStart, srcPt, vt.preMs,
                    emitVarHover,
                    () => {
                        if (!varIsCurrent()) { clearFlight(); return; }
                        const liveSrc = isDrop ? srcTarget : hitSqTarget(srcPt);
                        clickAt(liveSrc, srcPt, vt.dwellMs, () => {
                            if (!varIsCurrent()) { clearFlight(); return; }
                            runVarGap(() => {
                                if (!varIsCurrent()) { clearFlight(); return; }
                                dispatchCurvedMouseSteps(srcPt, toPt, vt.dragMs,
                                    emitVarHover,
                                    () => {
                                        if (!boardEl.isConnected || !isExecActive(execTok)) { clearFlight(); return; }
                                        runVarGap(() => {
                                            if (!boardEl.isConnected || !isExecActive(execTok)) { clearFlight(); return; }
                                            clickAt(hitSqTarget(toPt), toPt, vt.relMs, () => {
                                                if (!isDrop && uci.length > 4) {
                                                    if (isWc) require("chess/worldchess-adapter.js").watchWcPromoChoice(uci);
                                                    else watchCcPromoChoice(uci);
                                                }
                                                if (preFen) state._ccMovePending = { uci, preFen, at: performance.now(), isVar: true, isWc };
                                                SimCursor.coastFrom(toPt, toPt.x - srcPt.x, toPt.y - srcPt.y);
                                                clearFlight();
                                            });
                                        }, isScrVar ? 8 : 24);
                                    },
                                    clearFlight,
                                    { kind: "move", noSettle: isScrVar, isCurrent: varIsCurrent }
                                );
                            }, isScrVar ? 8 : 36);
                        });
                    },
                    clearFlight,
                    { kind: "move", noSettle: isScrVar, isCurrent: varIsCurrent }
                );
                return true;
            }
            const fastFlight = performance.now();
            state._playMoveInFlight = fastFlight;
            const clearFastFlight = () => { if (state._playMoveInFlight === fastFlight) state._playMoveInFlight = 0; };
            const finishFastClick = () => {
                if (isCgSite() || !boardEl.isConnected || !isExecActive(execTok)) { clearFastFlight(); return; }
                clickAt(hitSqTarget(toPt), toPt, 0, () => {
                    clearFastFlight();
                    if (!isDrop && uci.length > 4) {
                        if (isWc) require("chess/worldchess-adapter.js").watchWcPromoChoice(uci);
                        else watchCcPromoChoice(uci);
                    }
                    if (!forceInstant && preFen) state._ccMovePending = { uci, preFen, at: performance.now(), isVar: true, isWc };
                });
            };
            clickAt(srcTarget, srcPt, 0, () => {
                if (document.hidden) finishFastClick();
                else setTimeout(finishFastClick, 32);
            });
            return true;
        }

        function playCcDomClickMove(uci, preFen = "") {
            const boardEl = getActiveBoardEl();
            if (!boardEl || !uci || uci.length < 4) return false;
            if (boardEl.classList?.contains?.("TheBoard-layers") || /^[pnbrq]@[a-h][1-8]$/i.test(uci)) {
                return playCcVarDomClickMove(uci, boardEl, preFen);
            }
            const fromSq = uci.slice(0, 2), toSq = uci.slice(2, 4);
            const fromPt = getSqClientPt(boardEl, fromSq, "center");
            const toPt = getSqClientPt(boardEl, toSq, "center");
            if (!fromPt || !toPt) return false;
            const execTok = nextExecToken();
            const myFlight = performance.now();
            state._playMoveInFlight = myFlight;
            const completeCcClick = () => {
                if (state._playMoveInFlight === myFlight) state._playMoveInFlight = 0;
                if (isCgSite() || !boardEl.isConnected || !isExecActive(execTok)) return;
                dispatchBoardHoverPress(boardEl, toPt, toSq, false);
                dispatchBoardHoverRelease(boardEl, toPt, uci, true, toSq, false);
                if (uci.length > 4) watchCcPromoChoice(uci);
            };
            dispatchBoardHoverPress(boardEl, fromPt, fromSq, false);
            dispatchBoardHoverRelease(boardEl, fromPt, null, true, fromSq, false);
            if (document.hidden) completeCcClick();
            else setTimeout(completeCcClick, 20);
            return true;
        }

        function playCgDomClickMove(move, curved = false, onFinished = null) {
            if (!move || move.length < 4 || String(move).includes("@")) return false;
            const boardEl = document.querySelector(".puzzle__board cg-board, .puz-board cg-board, .storm__board cg-board, .racer__board cg-board, .round__app__board cg-board, cg-board");
            if (!boardEl) {
                sfDbg("CG_CLICK_NO_BOARD", { move, curved });
                return false;
            }
            const rect = boardEl.getBoundingClientRect();
            if (!rect.width || !rect.height) return false;
            const flipped = isBoardFlipped(boardEl);
            const sqW = rect.width / 8, sqH = rect.height / 8;
            const sqCenter = (sq, jitter = false) => {
                const f = sq.charCodeAt(0) - 97, r = parseInt(sq[1], 10) - 1;
                const col = flipped ? (7 - f) : f;
                const row = flipped ? r : (7 - r);
                const jx = jitter ? ((Math.random() + Math.random()) * 0.5 - 0.5) * sqW * 0.44 : 0;
                const jy = jitter ? ((Math.random() + Math.random()) * 0.5 - 0.5) * sqH * 0.44 : 0;
                return { x: rect.left + (col + 0.5) * sqW + jx, y: rect.top + (row + 0.5) * sqH + jy };
            };
            const curStart = isSimMouseOn() ? SimCursor.getLivePt(boardEl) : { x: rect.left + rect.width * (0.42 + Math.random() * 0.16), y: rect.top + rect.height * (0.42 + Math.random() * 0.16) };
            const isScr = Boolean(state.searchTrace?.isScramble || state.searchTrace?.isFlagOpp);
            const a = curved ? (SimCursor.sqToClientPt(move.slice(0, 2), 0.52, curStart, isScr) || sqCenter(move.slice(0, 2), true)) : sqCenter(move.slice(0, 2), false);
            const b = curved ? (SimCursor.sqToClientPt(move.slice(2, 4), 0.52, a, isScr) || sqCenter(move.slice(2, 4), true)) : sqCenter(move.slice(2, 4), false);
            const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            const beforeSnap = getRawBoardFEN();
            const startGen = state._pzSearchGen;
            const execTok = nextExecToken();
            const pageDoc = _pageWin.document || document;

            const fireTrusted = (target, evObj) => {
                if (!target || !evObj) return;
                RT.syntheticActive = true;
                try { target.dispatchEvent(evObj); } finally { RT.syntheticActive = false; }
            };

            const mkMouse = (type, x, y, btns, bubble = true) =>
                SimCursor.createMouseEvent(type, SimCursor.makeMouseInit(x, y, btns, bubble));

            const mkPtr = (type, x, y, btns, bubble = true) =>
                SimCursor.createPointerEvent(type, { ...SimCursor.makeMouseInit(x, y, btns, bubble), pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: btns ? 0.5 : 0 });

            const firePtrAndMouse = (target, mType, pType, x, y, btns, bubble = true) => {
                const pe = mkPtr(pType, x, y, btns, bubble);
                if (pe) fireTrusted(target, pe);
                fireTrusted(target, mkMouse(mType, x, y, btns, bubble));
            };

            const isSelVisible = () => {
                const selEl = boardEl.querySelector("square.selected");
                return Boolean(selEl && selEl.style.display !== "none" && getComputedStyle(selEl).display !== "none");
            };

            const dispatchCgDoc = (list, evObj) => {
                if (!evObj) return false;
                if (Array.isArray(list) && list.length) {
                    RT.syntheticActive = true;
                    try {
                        for (const fn of list.slice()) {
                            try { fn.call(pageDoc, evObj); } catch (_) {}
                        }
                    } finally {
                        RT.syntheticActive = false;
                    }
                    return true;
                }
                return false;
            };

            const fireCgUp = (x, y) => {
                const upEv = mkMouse("mouseup", x, y, 0, false);
                if (!dispatchCgDoc(_cgDocUps, upEv)) fireTrusted(pageDoc, upEv);
            };

            const fireCgMove = (x, y, btns = 1) => {
                const mvEv = mkMouse("mousemove", x, y, btns, false);
                if (!dispatchCgDoc(_cgDocMoves, mvEv)) fireTrusted(pageDoc, mvEv);
            };

            const watchPromo = () => { watchCgPromoChoice(move); };

            if (curved) {
                const isFs = Boolean((state.searchTrace?.isFlagOpp && getFlagOppConfig().maxMs <= 200) || (state.searchTrace?.isScramble && settings.scramblePremoveMode === "fullsend"));
                const cgT = computeDragTiming(curStart, a, b, rect.width, { isScramble: isScr, fullSend: isFs });
                const { preMs, dragMs, dwellMs, relMs } = cgT;
                const pressSlip = (pt) => ({
                    x: pt.x + (0.4 + Math.random() * 1.4) * SimCursor._handSide,
                    y: pt.y + (0.6 + Math.random() * 1.6)
                });
                let cgDoneSent = false;
                let cgWatchdog = 0;
                const finishCgOnce = () => {
                    if (cgDoneSent) return;
                    cgDoneSent = true;
                    if (cgWatchdog) { clearTimeout(cgWatchdog); cgWatchdog = 0; }
                    if (onFinished) onFinished();
                };
                sfDbg("CG_CLICK_CURVED_START", { move, preMs: Math.round(preMs), dragMs: Math.round(dragMs), cgMovesHooks: _cgDocMoves.length, cgUpsHooks: _cgDocUps.length });
                cgWatchdog = setTimeout(() => {
                    if (!cgDoneSent) {
                        sfDbg("CG_CLICK_WATCHDOG_FIRED", { move });
                        SimCursor.setDragging(false);
                        SimCursor.active = false;
                        finishCgOnce();
                    }
                }, Math.round(preMs + dragMs + 900));

                const runCgStep = (fn, ms) => (document.hidden ? fn() : setTimeout(fn, ms));
                SimCursor.setDragging(false);
                const cgIsCurrent = () => !cgDoneSent && isExecActive(execTok, { checkSim: true });
                dispatchCurvedMouseSteps(curStart, a, preMs,
                    (x, y) => { if (cgIsCurrent()) fireTrusted(boardEl, mkMouse("mousemove", x, y, 0, true)); },
                    () => {
                        if (!cgIsCurrent()) { finishCgOnce(); return; }
                        if (isSelVisible()) deselectBoardSelection(boardEl);
                        SimCursor.setDragging(true);
                        fireTrusted(boardEl, mkMouse("mousedown", a.x, a.y, 1, true));
                        const aSlip = pressSlip(a);
                        runCgStep(() => {
                            if (!cgIsCurrent()) {
                                fireCgUp(a.x, a.y);
                                SimCursor.setDragging(false);
                                SimCursor.active = false;
                                finishCgOnce();
                                return;
                            }
                            fireCgMove(aSlip.x, aSlip.y, 1);
                            dispatchCurvedMouseSteps(aSlip, b, dragMs,
                                (x, y) => { if (!cgDoneSent) fireCgMove(x, y, 1); },
                                () => {
                                    runCgStep(() => {
                                        if (!isExecActive(execTok, { checkTurn: false })) {
                                            fireCgUp(a.x, a.y);
                                            SimCursor.setDragging(false);
                                            SimCursor.active = false;
                                            finishCgOnce();
                                            return;
                                        }
                                        const bSlip = isScr ? b : { x: b.x + SimCursor._gauss() * 0.7, y: b.y + 0.4 + Math.random() * 0.8 };
                                        fireCgUp(bSlip.x, bSlip.y);
                                        SimCursor.setDragging(false);
                                        SimCursor.active = false;
                                        SimCursor.coastFrom(bSlip, bSlip.x - a.x, bSlip.y - a.y);
                                        watchPromo();
                                        finishCgOnce();
                                    }, relMs);
                                },
                                () => {
                                    fireCgUp(a.x, a.y);
                                    SimCursor.setDragging(false);
                                    SimCursor.active = false;
                                    finishCgOnce();
                                },
                                { kind: "drag", noSettle: isScr, ultraFast: isFs, isCurrent: () => !cgDoneSent && isExecActive(execTok, { checkTurn: false }) }
                            );
                        }, dwellMs);
                    },
                    () => {
                        SimCursor.setDragging(false);
                        SimCursor.active = false;
                        finishCgOnce();
                    },
                    { kind: "move", noSettle: isScr, ultraFast: isFs, isCurrent: cgIsCurrent }
                );
                return true;
            }

            const fireCgTouchTap = (x, y) => {
                if (!isMobileDevice() || typeof _pageWin.Touch !== "function" && typeof Touch !== "function") return;
                try {
                    const TouchCtor = _pageWin.Touch || Touch;
                    const TouchEvtCtor = _pageWin.TouchEvent || TouchEvent;
                    const tObj = new TouchCtor({
                        identifier: Date.now() % 10000,
                        target: boardEl,
                        clientX: x,
                        clientY: y,
                        pageX: x + window.scrollX,
                        pageY: y + window.scrollY,
                        screenX: x,
                        screenY: y
                    });
                    const ts = new TouchEvtCtor("touchstart", { bubbles: true, cancelable: true, composed: true, touches: [tObj], targetTouches: [tObj], changedTouches: [tObj] });
                    const te = new TouchEvtCtor("touchend", { bubbles: true, cancelable: true, composed: true, touches: [], targetTouches: [], changedTouches: [tObj] });
                    ts._sfSim = true; te._sfSim = true;
                    fireTrusted(boardEl, ts);
                    if (Array.isArray(_cgDocTouchEnds) && _cgDocTouchEnds.length) {
                        RT.syntheticActive = true;
                        try { for (const fn of _cgDocTouchEnds.slice()) { try { fn.call(pageDoc, te); } catch (_) {} } } finally { RT.syntheticActive = false; }
                    } else {
                        fireTrusted(pageDoc, te);
                    }
                } catch (_) {}
            };

            const runInstantClickMove = () => {
                if (isSelVisible()) {
                    firePtrAndMouse(boardEl, "mousedown", "pointerdown", a.x, a.y, 1, true);
                    fireCgUp(a.x, a.y);
                    fireTrusted(pageDoc, mkPtr("pointerup", a.x, a.y, 0, true));
                    if (!isSelVisible()) {
                        firePtrAndMouse(boardEl, "mousedown", "pointerdown", a.x, a.y, 1, true);
                        fireCgUp(a.x, a.y);
                        fireTrusted(pageDoc, mkPtr("pointerup", a.x, a.y, 0, true));
                    }
                } else {
                    firePtrAndMouse(boardEl, "mousedown", "pointerdown", a.x, a.y, 1, true);
                    fireCgUp(a.x, a.y);
                    fireTrusted(pageDoc, mkPtr("pointerup", a.x, a.y, 0, true));
                    if (isMobileDevice() && !isSelVisible()) fireCgTouchTap(a.x, a.y);
                }
                firePtrAndMouse(boardEl, "mousedown", "pointerdown", b.x, b.y, 1, true);
                fireCgUp(b.x, b.y);
                fireTrusted(pageDoc, mkPtr("pointerup", b.x, b.y, 0, true));
                if (isMobileDevice() && isSelVisible()) fireCgTouchTap(b.x, b.y);
            };

            const runTimerDragFallback = () => {
                if (!isExecActive(execTok)) return;
                if (document.querySelector("#promotion-choice, .promotion-choice")) return;
                if (state._pzSearchGen !== startGen || stripFenPocket(sanitizeFEN(getRawBoardFEN() || "")) !== stripFenPocket(sanitizeFEN(beforeSnap || ""))) return;
                firePtrAndMouse(boardEl, "mousedown", "pointerdown", a.x, a.y, 1, true);
                const finishDrag = () => {
                    fireCgUp(b.x, b.y);
                    fireTrusted(pageDoc, mkPtr("pointerup", b.x, b.y, 0, true));
                };
                const moveDrag = () => {
                    if (!isExecActive(execTok)) { fireCgUp(a.x, a.y); return; }
                    fireCgMove(mid.x, mid.y);
                    fireTrusted(pageDoc, mkPtr("pointermove", mid.x, mid.y, 1, true));
                    fireCgMove(b.x, b.y);
                    fireTrusted(pageDoc, mkPtr("pointermove", b.x, b.y, 1, true));
                    if (document.hidden) finishDrag();
                    else setTimeout(finishDrag, 12);
                };
                if (document.hidden) moveDrag();
                else setTimeout(moveDrag, 12);
            };

            runInstantClickMove();
            setTimeout(runTimerDragFallback, document.hidden ? 1150 : 120);
            watchPromo();
            return true;
        }

        function playMove(move, isManual = false, _bgDepth = 0) {
            SimCursor.abortMarkings();
            SimCursor.abortAttempt();
            SimCursor._preAimGen = (SimCursor._preAimGen || 0) + 1;
            SimCursor._preAimedFen = "";
            if (state._autoMoveTimerId) {
                clearTimeout(state._autoMoveTimerId);
                state._autoMoveTimerId = null;
            }
            const game = getActiveGame();
            if (!game || !isUserTurn(game)) {
                sfDbg("PLAY_ABORT_NOT_TURN", { move, isManual, hasGame: Boolean(game), userTurn: game ? isUserTurn(game) : false });
                return;
            }
            // Ensure any lingering premove drag or verification timer is cleanly stopped before taking over the board/cursor.
            if (state._premoveState || state._premovePending) {
                cancelOppTurnPrecompute();
                clearPendingPremove();
            }
            const from = move.substring(0, 2), to = move.substring(2, 4);
            const currentRaw = getRawBoardFEN();
            const preFen = currentRaw ? sanitizeFEN(currentRaw) : "";
            if (preFen && state.lastSentFEN && stripFenPocket(preFen) !== stripFenPocket(state.lastSentFEN)) {
                if (state._hoverState) cancelHoverMove({ smooth: false });
                state.currentBestMove = null;
                state.lastSanitizedBoardFEN = "";
                if (game._isCcFogProxy) {
                    state._lastFogSentKey = "";
                    state._lastFogBestKey = "";
                    state._lastFogMoveRetry = null;
                }
                return;
            }
            const isPz = isPuzzlePage();
            if (!isPz && isBlunderGuardActive(game) && preFen) {
                const bg = checkBlunderGuard(move, preFen);
                if (bg.triggered) {
                    if (!isManual && _bgDepth < 1) {
                        const safeAlt = findSafeUnguardedMove(preFen, move);
                        if (safeAlt?.move && safeAlt.move.toLowerCase() !== move.toLowerCase()) {
                            state._blunderGuardPausedFen = "";
                            state.currentBestMove = safeAlt.move;
                            state.hudMove = safeAlt.move;
                            if (safeAlt.pvObj?.pv) state.currentPV = safeAlt.pvObj.pv.split(" ");
                            else if (Array.isArray(safeAlt.pvObj?.continuationArr) && safeAlt.pvObj.continuationArr.length) state.currentPV = safeAlt.pvObj.continuationArr.slice();
                            else state.currentPV = [safeAlt.move];
                            if (!isSilentOn()) {
                                Visuals.add(safeAlt.move, "bestmove");
                                PV.update(state.currentPV);
                                PromoVisual.draw();
                            }
                            playMove(safeAlt.move, false, _bgDepth + 1);
                            return;
                        }
                    }
                    triggerBlunderGuardPause(move, bg.reason);
                    return;
                }
            }
            if (state._hoverState) {
                if (state._hoverState.move.slice(0, 4) === move.slice(0, 4)) {
                    completeHoverDrop(move, { isManual });
                    return;
                }
                // Smoothly cancel the hovered piece and play the real move right after release so it never teleports or snaps awkwardly.
                cancelHoverMove({ smooth: true, onDone: () => playMove(move, isManual) });
                return;
            }
            SimCursor.clearThinkMarkings(getActiveBoardEl(), { skipDomClear: isCgSite() });
            if (!isPz) {
                if (!isManual && isPremoveBlockingTurn()) return;
                if (isStartPosFen(preFen)) {
                    const spPending = Boolean(state._attemptedStartPosMove && state._startPosPlayAt && (performance.now() - state._startPosPlayAt) < 2200);
                    if (spPending && !isManual) return;
                    state._attemptedStartPosMove = true;
                    state._startPosPlayAt = performance.now();
                }
                state._lastPlayMoveAt = performance.now();
            }

            if (isCgSite()) {
                const isDropMove = /^[pnbrq]@[a-h][1-8]$/i.test(move);
                const legals = isDropMove ? [] : (typeof game.getLegalMoves === "function" ? game.getLegalMoves() : []);
                const hasPromoChoice = !isDropMove && legals.some(m => m.from === from && m.to === to && m.promotion);
                const promotion = hasPromoChoice ? (move.length > 4 ? move.substring(4, 5).toLowerCase() : "q") : "";
                const uci = isDropMove ? (move[0].toUpperCase() + move.slice(1).toLowerCase()) : (from + to + promotion);
                const match = isDropMove ? null : legals.find(m => m.from === from && m.to === to && (!promotion || String(m.promotion || "").toLowerCase() === promotion));
                if (legals.length && !match) {
                    state.currentBestMove = null;
                    state.lastSanitizedBoardFEN = "";
                    return;
                }
                if (isPz) {
                    const pzPreFen = state.lastSentFEN;
                    const nowPzCg = performance.now();
                    state._pzLastPlayAt = nowPzCg;
                    state._pzAttemptedMove = { fen: pzPreFen, move: uci, at: nowPzCg };
                    Visuals.onMovePlayed();
                    state.currentBestMove = null;
                    state.pendingManualMove = false;
                    const useCurvedCgPz = Boolean(isSimMouseOn() && !isMobileDevice() && !document.hidden);
                    if (useCurvedCgPz) {
                        const pzCgFlightId = nowPzCg;
                        state._playMoveInFlight = pzCgFlightId;
                        state._pzMoveLockUntil = nowPzCg + 1200;
                        const started = playCgDomClickMove(uci, true, () => {
                            if (state._playMoveInFlight === pzCgFlightId) state._playMoveInFlight = 0;
                            state._pzMoveLockUntil = performance.now() + 260;
                            setTimeout(() => {
                                if (!isPuzzlePage() || !isAutoRunOn()) return;
                                if (document.querySelector("#promotion-choice, .promotion-choice")) return;
                                const nowRaw = getRawBoardFEN();
                                if (nowRaw && sanitizeFEN(nowRaw) === pzPreFen && isUserTurn(getActiveGame())) {
                                    state.lastSanitizedBoardFEN = "";
                                }
                            }, 350);
                        });
                        if (started) return;
                        if (state._playMoveInFlight === pzCgFlightId) state._playMoveInFlight = 0;
                    }
                    state._pzMoveLockUntil = nowPzCg + 480;
                    playCgDomClickMove(uci);
                    setTimeout(() => {
                        if (!isPuzzlePage() || !isAutoRunOn()) return;
                        if (document.querySelector("#promotion-choice, .promotion-choice")) return;
                        const nowRaw = getRawBoardFEN();
                        if (nowRaw && sanitizeFEN(nowRaw) === pzPreFen && isUserTurn(getActiveGame())) {
                            state.lastSanitizedBoardFEN = "";
                        }
                    }, 550);
                    return;
                }
                const sendViaWs = (attempt = 0) => {
                    if (!isUserTurn(getActiveGame()) || isPremoveBlockingTurn()) {
                        sfDbg("WS_SEND_ABORT", { uci, attempt, userTurn: isUserTurn(getActiveGame()), pm: isPremoveBlockingTurn() });
                        return;
                    }
                    const liveRaw = getRawBoardFEN();
                    if (liveRaw && state.lastSentFEN && stripFenPocket(sanitizeFEN(liveRaw)) !== stripFenPocket(state.lastSentFEN)) {
                        sfDbg("WS_SEND_BOARD_CHANGED", { uci });
                        return;
                    }
                    if (_wsState.liveWs && _wsState.liveWs.readyState === 1) {
                        _wsState.ack = (_wsState.ack || 0) + 1;
                        sfDbg("WS_SEND_MOVE", { uci, ack: _wsState.ack, wsUrl: _wsState.liveWs.url });
                        try {
                            _wsState.liveWs.send(JSON.stringify({ t: "move", d: { u: uci, a: _wsState.ack } }));
                            // Retry via unthrottled mainLoop/tickWorker so background-tab setTimeout throttling never drops fallback.
                            state._wsMovePending = { uci, preFen, at: performance.now() };
                        } catch (_) {
                            if (!isPremoveBlockingTurn()) playCgDomClickMove(uci, false);
                        }
                    } else if (!document.hidden && attempt < 6) {
                        setTimeout(() => sendViaWs(attempt + 1), 80);
                    } else if (!isPremoveBlockingTurn()) {
                        sfDbg("WS_UNAVAILABLE_FALLBACK_CLICK", { uci, hidden: Boolean(document.hidden), hasWs: Boolean(_wsState.liveWs), readyState: _wsState.liveWs?.readyState });
                        playCgDomClickMove(uci, false);
                    }
                };
                Visuals.onMovePlayed();
                state.currentBestMove = null;
                state.pendingManualMove = false;
                const myClocksCg = isSimMouseOn() ? readRawClocks(game) : null;
                const myRemCg = myClocksCg ? ((state.playingAs === 2 || preFen.split(" ")[1] === "b") ? myClocksCg.bMs : myClocksCg.wMs) : 60000;
                const scrCfgCg = state.searchTrace?.isScramble ? getScrambleConfig() : null;
                const flagCfgCg = state.searchTrace?.isFlagOpp ? getFlagOppConfig() : null;
                const isFullSendCg = Boolean(scrCfgCg && settings.scramblePremoveMode === "fullsend");
                const instantScrCg = Boolean(
                    (!isFullSendCg && scrCfgCg && (myRemCg <= 8000 || scrCfgCg.maxMs <= 200 || (scrCfgCg.minMs <= 0 && (parseFloat(state.calculatedDelay) || 0) <= 0.12))) ||
                    (flagCfgCg && flagCfgCg.maxMs <= 200)
                );
                // Underpromotions must bypass Lichess DOM auto-queen by sending exact 5-char UCI over WS.
                const isUnderpromoCg = Boolean(promotion && promotion !== "q");
                const minRemMouseCg = isFullSendCg ? 400 : 2000;
                if (!isDropMove && !isUnderpromoCg && isSimMouseOn() && !isMobileDevice() && !document.hidden && myRemCg >= minRemMouseCg && !instantScrCg) {
                    const myCgFlightId = performance.now();
                    state._playMoveInFlight = myCgFlightId;
                    const started = playCgDomClickMove(uci, true, () => {
                        const afterCgCurved = () => {
                            if (state._playMoveInFlight === myCgFlightId) state._playMoveInFlight = 0;
                            if (document.querySelector("#promotion-choice, .promotion-choice")) {
                                watchCgPromoChoice(uci);
                                return;
                            }
                            if (isPremoveBlockingTurn()) return;
                            const nowRaw = getRawBoardFEN();
                            const wsAlreadySent = Boolean(
                                _wsState.lastClientMove &&
                                _wsState.lastClientMove.ws === _wsState.liveWs &&
                                (performance.now() - _wsState.lastClientMove.at) < 2000 &&
                                _wsState.lastClientMove.uci?.slice(0, 4) === uci.slice(0, 4)
                            );
                            if (!state.isBrowsingHistory && nowRaw && preFen && stripFenPocket(sanitizeFEN(nowRaw)) === stripFenPocket(preFen) && isUserTurn(getActiveGame())) {
                                if (!wsAlreadySent) sendViaWs();
                                if (!document.hidden) {
                                    setTimeout(() => {
                                        const r2 = getRawBoardFEN();
                                        if (r2 && preFen && !isPremoveBlockingTurn() && stripFenPocket(sanitizeFEN(r2)) === stripFenPocket(preFen) && isUserTurn(getActiveGame())) {
                                            state.lastSanitizedBoardFEN = "";
                                        }
                                    }, scrCfgCg ? 80 : 260);
                                }
                            }
                        };
                        if (document.hidden) afterCgCurved();
                        else setTimeout(afterCgCurved, scrCfgCg ? 15 : 180);
                    });
                    if (started) return;
                    state._playMoveInFlight = 0;
                }

                sendViaWs();
                return;
            }
            if (game._isWcProxy) {
                Visuals.onMovePlayed();
                state.currentBestMove = null;
                state.pendingManualMove = false;
                const targetBoard = game.getBoardEl?.() || state.board || getMainBoardEl();
                if (!targetBoard) { state.lastSanitizedBoardFEN = ""; return; }
                const fromSq = from.toLowerCase();
                const toSq = to.toLowerCase();
                const promo = move.length > 4 ? move.slice(4, 5).toLowerCase() : "";
                const uciWc = fromSq + toSq + promo;
                const rect = targetBoard.getBoundingClientRect?.();
                if (rect && rect.width > 0 && rect.height > 0 && isSimMouseOn() && !isMobileDevice() && !document.hidden) {
                    const curStart = SimCursor.getLivePt(targetBoard);
                    const isScrWc = Boolean(state.searchTrace?.isScramble || state.searchTrace?.isFlagOpp);
                    const a = SimCursor.sqToClientPt(fromSq, 0.50, curStart, isScrWc) || getSqClientPt(targetBoard, fromSq, "center");
                    const b = SimCursor.sqToClientPt(toSq, 0.50, a, isScrWc) || getSqClientPt(targetBoard, toSq, "center");
                    if (a && b) {
                        const { preMs, dragMs, dwellMs, relMs } = computeDragTiming(curStart, a, b, rect.width, { isScramble: isScrWc });
                        const execTok = nextExecToken();
                        const wcFlight = performance.now();
                        let wcPressed = false;
                        let wcDone = false;
                        const finishWc = (endPt) => {
                            if (wcDone) return;
                            wcDone = true;
                            if (wcWatchdog) { clearTimeout(wcWatchdog); wcWatchdog = 0; }
                            if (state._playMoveInFlight === wcFlight) state._playMoveInFlight = 0;
                            const dropPt = endPt || b;
                            if (wcPressed) {
                                wcPressed = false;
                                dispatchBoardHoverMove(targetBoard, dropPt, 1);
                                dispatchBoardHoverRelease(targetBoard, dropPt, promo ? uciWc : null, false, toSq);
                            }
                            SimCursor.setDragging(false);
                            SimCursor.active = false;
                            SimCursor.coastFrom(dropPt, dropPt.x - a.x, dropPt.y - a.y);
                            if (preFen) state._ccMovePending = { uci: uciWc, preFen, at: performance.now(), isWc: true, tryClickFallback: true };
                        };
                        state._playMoveInFlight = wcFlight;
                        let wcWatchdog = setTimeout(() => { if (!wcDone) finishWc(b); }, Math.max(1200, Math.round(preMs + dwellMs + dragMs + relMs + 450)));
                        SimCursor.setDragging(false);
                        const wcIsCurrent = () => !wcDone && targetBoard.isConnected && isExecActive(execTok, { checkSim: true });
                        dispatchCurvedMouseSteps(curStart, a, preMs,
                            (x, y) => { if (wcIsCurrent()) dispatchBoardHoverMove(targetBoard, { x, y }, 0); },
                            () => {
                                if (!wcIsCurrent()) { finishWc(b); return; }
                                SimCursor.setDragging(true);
                                dispatchBoardHoverPress(targetBoard, a, fromSq);
                                wcPressed = true;
                                const aSlip = { x: a.x + (0.4 + Math.random() * 1.2) * SimCursor._handSide, y: a.y + (0.5 + Math.random() * 1.4) };
                                setTimeout(() => {
                                    if (!wcIsCurrent()) { finishWc(b); return; }
                                    dispatchBoardHoverMove(targetBoard, aSlip, 1);
                                    dispatchCurvedMouseSteps(aSlip, b, dragMs,
                                        (x, y) => { if (!wcDone) dispatchBoardHoverMove(targetBoard, { x, y }, 1); },
                                        () => {
                                            setTimeout(() => {
                                                const bSlip = isScrWc ? b : { x: b.x + SimCursor._gauss() * 0.65, y: b.y + 0.4 + Math.random() * 0.7 };
                                                finishWc(bSlip);
                                            }, relMs);
                                        },
                                        () => finishWc(b),
                                        { kind: "drag", noSettle: isScrWc, isCurrent: () => !wcDone }
                                    );
                                }, dwellMs);
                            },
                            () => finishWc(b),
                            { kind: "move", noSettle: isScrWc, isCurrent: wcIsCurrent }
                        );
                        return;
                    }
                }
                const okWc = playCcVarDomClickMove(uciWc, targetBoard, preFen, true, true);
                if (okWc && preFen) state._ccMovePending = { uci: uciWc, preFen, at: performance.now(), isWc: true, tryClickFallback: true };
                else if (!okWc) state.lastSanitizedBoardFEN = "";
                return;
            }
            if (game._isCcVarProxy || /^[pnbrq]@[a-h][1-8]$/i.test(move)) {
                Visuals.onMovePlayed();
                state.currentBestMove = null;
                state.pendingManualMove = false;
                const rawTarget = game.getBoardEl?.() || state.board;
                const targetBoard = (rawTarget && !isCcPartnerBoardEl(rawTarget)) ? rawTarget : getMainBoardEl();
                const ok = playCcVarDomClickMove(move, targetBoard, preFen, false);
                if (!ok) {
                    state.lastSanitizedBoardFEN = "";
                    if (game._isCcFogProxy) {
                        state._lastFogBestKey = "";
                        state._lastFogSentKey = "";
                    }
                }
                return;
            }
            if (typeof game.getLegalMoves === "function") {
                const wantPromo = move.length > 4 ? move.substring(4, 5).toLowerCase() : "";
                const legals = game.getLegalMoves();
                const m = legals.find(x => x.from === from && x.to === to && (!wantPromo || !x.promotion || String(x.promotion).toLowerCase() === wantPromo))
                    || legals.find(x => x.from === from && x.to === to);
                if (m) {
                    if (isPz) {
                        state._pzLastPlayAt = performance.now();
                        state._pzMoveLockUntil = state._pzLastPlayAt + 340;
                        state._pzAttemptedMove = { fen: state.lastSentFEN, move: from + to + wantPromo, at: state._pzLastPlayAt };
                    }
                    Visuals.onMovePlayed();
                    state.currentBestMove = null;
                    state.pendingManualMove = false;
                    const myClocksCc = (!isPz && isSimMouseOn()) ? readRawClocks(game) : null;
                    const myRemCc = myClocksCc ? ((state.playingAs === 2 || preFen.split(" ")[1] === "b") ? myClocksCc.bMs : myClocksCc.wMs) : 60000;
                    const scrCfgCc = state.searchTrace?.isScramble ? getScrambleConfig() : null;
                    const flagCfgCc = state.searchTrace?.isFlagOpp ? getFlagOppConfig() : null;
                    const isFullSendCc = Boolean(scrCfgCc && settings.scramblePremoveMode === "fullsend");
                    const lowClockSkipDrag = isMobileDevice() || myRemCc < (isFullSendCc ? 400 : 2000) || Boolean((!isFullSendCc && scrCfgCc && (myRemCc <= 10000 || scrCfgCc.maxMs <= 200 || (scrCfgCc.minMs <= 0 && (parseFloat(state.calculatedDelay) || 0) <= 0.12))) || (flagCfgCc && flagCfgCc.maxMs <= 200));
                    const useCurvedCc = Boolean(isSimMouseOn() && !document.hidden && !lowClockSkipDrag && state.board);
                    const payload = { ...m, animate: Boolean(useCurvedCc && !state.searchTrace?.isScramble), userGenerated: true };
                    const resolvedPromo = wantPromo || (m.promotion ? String(m.promotion).toLowerCase() : "");
                    if (resolvedPromo) payload.promotion = resolvedPromo;
                    if (useCurvedCc) {
                        const rect = state.board.getBoundingClientRect();
                        if (rect.width > 0 && rect.height > 0) {
                            const flipped = isBoardFlipped(state.board);
                            const sqW = rect.width / 8, sqH = rect.height / 8;
                            const curStart = SimCursor.getLivePt(state.board);
                            const isScr = Boolean(state.searchTrace?.isScramble || state.searchTrace?.isFlagOpp);
                            const sqPt = (sq, fromRef) => {
                                const p = SimCursor.sqToClientPt(sq, 0.52, fromRef, isScr);
                                if (p) return p;
                                const f = sq.charCodeAt(0) - 97, r = parseInt(sq[1], 10) - 1;
                                const col = flipped ? (7 - f) : f;
                                const row = flipped ? r : (7 - r);
                                return { x: rect.left + (col + 0.5) * sqW, y: rect.top + (row + 0.5) * sqH };
                            };
                            const a = sqPt(from, curStart), b = sqPt(to, a);
                            const ccT = computeDragTiming(curStart, a, b, rect.width, { isScramble: isScr, fullSend: isFullSendCc });
                            const { preMs, dragMs, dwellMs, relMs } = ccT;
                            const promoUciCc = from + to + (payload.promotion || "");
                            const execTok = nextExecToken();
                            let ccPressed = false;
                            let ccMoveDone = false;
                            let ccWatchdog = 0;
                            const myCcFlightId = performance.now();
                            const finishCcMove = (endPt, commitFallback = true) => {
                                if (ccMoveDone) return;
                                ccMoveDone = true;
                                if (ccWatchdog) { clearTimeout(ccWatchdog); ccWatchdog = 0; }
                                if (state._playMoveInFlight === myCcFlightId) state._playMoveInFlight = 0;
                                const dropPt = endPt || b;
                                if (ccPressed) {
                                    ccPressed = false;
                                    dispatchBoardHoverMove(state.board, dropPt, 1);
                                    dispatchBoardHoverRelease(state.board, dropPt, payload.promotion ? promoUciCc : null, false, to);
                                }
                                SimCursor.setDragging(false);
                                SimCursor.active = false;
                                if (dropPt) SimCursor.coastFrom(dropPt, dropPt.x - a.x, dropPt.y - a.y);
                                if (!commitFallback) return;
                                // Give Chess.com's drag handler a short beat to commit before falling back to game.move() (avoids double-submits).
                                const commitCcFallback = () => {
                                    if (!isExecActive(execTok)) return;
                                    const liveG = getActiveGame();
                                    const liveRaw = getRawBoardFEN();
                                    const preBoard = preFen ? stripFenPocket(preFen) : "";
                                    const liveBoard = liveRaw ? stripFenPocket(sanitizeFEN(liveRaw)) : "";
                                    if (liveG && isUserTurn(liveG) && !hasActivePremove(state.board) && (!liveBoard || !preBoard || liveBoard === preBoard)) {
                                        if (PromoVisual.findContainers().length > 0) dismissStaleCcPromo();
                                        let okFb = false;
                                        try {
                                            const rFb = liveG.move(payload);
                                            okFb = rFb !== false && rFb !== null;
                                        } catch (_) { okFb = false; }
                                        if (payload.promotion) watchCcPromoChoice(promoUciCc);
                                        if (!isStartPosFen(preFen)) {
                                            state._ccMovePending = { uci: promoUciCc, preFen, at: performance.now(), confirmed: okFb };
                                        }
                                    }
                                };
                                if (document.hidden) commitCcFallback();
                                else setTimeout(commitCcFallback, isScr ? 25 : 70);
                            };

                            const lockFen = state.lastSentFEN;
                            if (lockFen) state.lastSanitizedBoardFEN = lockFen;
                            state._playMoveInFlight = myCcFlightId;
                            if (isPz) {
                                state._pzMoveLockUntil = Math.max(state._pzMoveLockUntil || 0, myCcFlightId + Math.round(preMs + dwellMs + dragMs + relMs + 280));
                            }
                            ccWatchdog = setTimeout(() => {
                                if (!ccMoveDone) finishCcMove(b);
                            }, Math.max(1200, Math.round(preMs + dwellMs + dragMs + relMs + 400)));
                            const runCcStep = (fn, ms) => (document.hidden ? fn() : setTimeout(fn, ms));
                            SimCursor.setDragging(false);
                            const ccIsCurrent = () => !ccMoveDone && isSimMouseOn() && !document.hidden;
                            dispatchCurvedMouseSteps(curStart, a, preMs,
                                (x, y) => { if (ccIsCurrent()) dispatchBoardHoverMove(state.board, { x, y }, 0); },
                                () => {
                                    if (!ccIsCurrent()) { finishCcMove(b); return; }
                                    SimCursor.setDragging(true);
                                    dispatchBoardHoverPress(state.board, a, from);
                                    ccPressed = true;
                                    const aSlip = { x: a.x + (0.4 + Math.random() * 1.4) * SimCursor._handSide, y: a.y + (0.6 + Math.random() * 1.6) };
                                    runCcStep(() => {
                                        if (!ccIsCurrent()) { finishCcMove(b); return; }
                                        dispatchBoardHoverMove(state.board, aSlip, 1);
                                        dispatchCurvedMouseSteps(aSlip, b, dragMs,
                                            (x, y) => { if (!ccMoveDone) dispatchBoardHoverMove(state.board, { x, y }, 1); },
                                            () => {
                                                runCcStep(() => {
                                                    const bSlip = isScr ? b : { x: b.x + SimCursor._gauss() * 0.7, y: b.y + 0.4 + Math.random() * 0.8 };
                                                    finishCcMove(bSlip);
                                                }, relMs);
                                            },
                                            () => finishCcMove(b),
                                            { kind: "drag", noSettle: isScr, ultraFast: isFullSendCc, isCurrent: () => !ccMoveDone && !document.hidden }
                                        );
                                    }, dwellMs);
                                },
                                () => finishCcMove(b),
                                { kind: "move", noSettle: isScr, ultraFast: isFullSendCc, isCurrent: ccIsCurrent }
                            );
                            return;
                        }
                    }
                    const promoUci = from + to + (payload.promotion || "");
                    let movedOk = false;
                    try {
                        const res = game.move(payload);
                        movedOk = res !== false && res !== null;
                        if (payload.promotion) watchCcPromoChoice(promoUci);
                    } catch (_) {
                        movedOk = false;
                    }
                    if (!movedOk) {
                        try {
                            const minimal = { from, to, animate: false };
                            if (payload.promotion) minimal.promotion = payload.promotion;
                            const res2 = game.move(minimal);
                            movedOk = res2 !== false && res2 !== null;
                            if (payload.promotion) watchCcPromoChoice(promoUci);
                        } catch (_) {
                            movedOk = false;
                        }
                    }
                    if (!movedOk) {
                        if (!playCcDomClickMove(promoUci)) state.lastSanitizedBoardFEN = "";
                    }
                    if (preFen) {
                        // Retry via unthrottled mainLoop/tickWorker; confirmed moves get a wider lag window to prevent double-clicks.
                        state._ccMovePending = { uci: promoUci, preFen, at: performance.now(), confirmed: movedOk };
                    }
                    return;
                } else {
                    // Never fall back to DOM-clicking an empty square or opponent's piece when game.getLegalMoves() rejects a move.
                    let fromIsOpponent = false;
                    if (preFen && !/^[pnbrq]@[a-h][1-8]$/i.test(move) && /^[a-h][1-8]$/i.test(from)) {
                        const { fenToBoard64 } = require("chess/board-fen.js");
                        const b64Chk = fenToBoard64(preFen);
                        const fIdx = (8 - parseInt(from[1], 10)) * 8 + (from.toLowerCase().charCodeAt(0) - 97);
                        const ch = (b64Chk && fIdx >= 0 && fIdx < 64) ? b64Chk[fIdx] : ".";
                        const myIsW = (state.playingAs === 2) ? false : ((state.playingAs === 1) ? true : ((preFen.split(" ")[1] || "w") !== "b"));
                        if (ch === "." || (myIsW ? ch !== ch.toUpperCase() : ch !== ch.toLowerCase())) {
                            fromIsOpponent = true;
                        }
                    }
                    if (!fromIsOpponent && playCcDomClickMove(from + to + wantPromo, preFen)) return;
                    state.currentBestMove = null;
                    state.lastSanitizedBoardFEN = "";
                }
            } else if (move && move.length >= 4) {
                Visuals.onMovePlayed();
                state.currentBestMove = null;
                state.pendingManualMove = false;
                playCcDomClickMove(move, preFen);
            }
        }

        Object.assign(exports, {
            checkBlunderGuard,
            findSafeUnguardedMove,
            triggerBlunderGuardPause,
            playCgDomClickMove,
            playCcVarDomClickMove,
            playCcDomClickMove,
            playMove
        });
    });

    // --- module: automation/auto-queue.js ---
    __BC.define("automation/auto-queue.js", function (module, exports, require) {
        const { RT } = require("core/runtime.js");
        const { getEngineById } = require("engines/registry.js");
        const { state, DEFAULT_SETTINGS, settings } = require("core/state.js");
        const { hexToRgb, rgbToHsl } = require("core/colors.js");
        const { CONFIG, isWcSite, isPuzzlePage, isMultiplayerMode, isSupportedScriptPage, unwrapBoardEl, getActiveGame } = require("core/config.js");
        const { readGmOrLs, getSiteKey, SITE_ONLY_KEYS, gmSave, saveSetting, saveModelSetting, MODEL_ONLY_KEYS } = require("core/storage.js");
        const { getCgDomMoves, isCgGameOver } = require("chess/chessground-adapter.js");
        const { applyStreamerMode, applyCosmetics } = require("features/cosmetics-streamer.js");
        const { PieceMods, BoardMods, MouseMods } = require("features/studio-mods.js");
        const { MusicPlayer } = require("features/music-player.js");
        const { GameHistory } = require("features/game-history.js");
        const { MoveAudio } = require("features/move-audio.js");
        const { OpeningBook } = require("chess/openings-book.js");
        const { PlayerOpeningBook } = require("chess/player-openings.js");
        const { Visuals, isLiveGameActive } = require("visuals/visual-manager.js");
        const { SimCursor } = require("visuals/sim-cursor.js");
        const { PromoVisual } = require("visuals/grade-promo-visuals.js");
        const { DefenseVisual } = require("visuals/tactical-overlays.js");
        const { PV, resetGradeTally, MultiBest } = require("visuals/pv-multibest.js");
        const { GhostBoard } = require("visuals/ghost-board.js");
        const { EvalBar } = require("visuals/eval-bar.js");
        const { sendEngineInitCommands } = require("engines/engine-core.js");
        const { destroyGraderEngine, initGraderEngine } = require("engines/grader.js");
        const { formatMoveResult, formatLiveResult } = require("analysis/dispatch.js");
        const { cancelHoverMove } = require("automation/hover-premove.js");
        const { cancelOppTurnPrecompute } = require("automation/precompute.js");
        const applyTheme = (...args) => require("ui/theme.js").applyTheme(...args);
        const applyMenuPosition = (...args) => require("ui/theme.js").applyMenuPosition(...args);
        const triggerStartupAnimation = (...args) => require("ui/theme.js").triggerStartupAnimation(...args);
        const getSiteDefaults = (...args) => require("ui/theme.js").getSiteDefaults(...args);
        const applyTallyPositionAndSize = (...args) => require("ui/theme.js").applyTallyPositionAndSize(...args);
        // lazy ref for PANEL_LAYOUT_DEFAULTS from ../ui/theme.js
        const syncAllUI = (...args) => require("ui/update-ui.js").syncAllUI(...args);
        const updateUI = (...args) => require("ui/update-ui.js").updateUI(...args);
        const { tt, applyLanguage } = require("i18n/index.js");
        const createUI = (...args) => require("ui/create-ui.js").createUI(...args);

        function isAutoQueueBtnReady(el) {
            if (!el || !el.isConnected) return false;
            if (el.disabled || el.getAttribute("aria-disabled") === "true" || el.dataset?.disabled === "true" || el.dataset?.loading === "true") return false;
            const cs = getComputedStyle(el);
            if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) return false;
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
        }

        function shouldDeclineRematch(chanceVal, randFn = Math.random) {
            const raw = (chanceVal !== undefined && chanceVal !== null) ? Number(chanceVal) : Number(settings.autoRematchDeclineChance);
            const pct = Number.isFinite(raw) ? Math.min(100, Math.max(0, raw)) : 0;
            if (pct <= 0) return false;
            if (pct >= 100) return true;
            return (randFn() * 100) < pct;
        }

        function decideRematchDecline(scopeKey) {
            if (state._rematchDecisionKey !== scopeKey) {
                state._rematchDecisionKey = scopeKey;
                state._rematchShouldDecline = shouldDeclineRematch();
            }
            return Boolean(state._rematchShouldDecline);
        }

        function aqLogNorm(medianMs, sigma = 0.28, randFn = Math.random) {
            const u1 = Math.max(1e-6, randFn());
            const u2 = randFn();
            const z = Math.max(-1.8, Math.min(2.1, Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)));
            return medianMs * Math.exp(z * sigma);
        }

        function fmtQueueDelayShort(ms) {
            const sec = Math.max(0, ms / 1000);
            if (sec >= 60) {
                const m = Math.floor(sec / 60);
                const s = Math.round(sec % 60);
                return s > 0 ? `${m}m ${s}s` : `${m}m`;
            }
            return `${sec.toFixed(1)}s`;
        }

        function parseTcTotalSec(tcStr) {
            if (!tcStr || typeof tcStr !== "string") return null;
            const m = tcStr.match(/(\d+(?:\.\d+)?)\s*\+\s*(\d+(?:\.\d+)?)/);
            if (!m) {
                const single = tcStr.match(/(\d+)\s*(?:min|m)\b/i);
                return single ? parseInt(single[1], 10) * 60 : null;
            }
            const base = parseFloat(m[1]);
            const inc = parseFloat(m[2]);
            if (!Number.isFinite(base) || !Number.isFinite(inc)) return null;
            // Lichess/Chess.com headers can be minutes+sec (3+2) or seconds+sec (180+2).
            const baseSec = base >= 15 && base % 1 === 0 && base >= 60 ? base : base * 60;
            return baseSec + inc * 40;
        }

        function gatherRecentQueueContext(overrides = {}) {
            const rec = overrides.record !== undefined ? overrides.record : (state.activeGameRecord || null);
            const cached = Array.isArray(overrides.history)
                ? overrides.history
                : (typeof GameHistory !== "undefined" && Array.isArray(GameHistory._cachedList) ? GameHistory._cachedList : []);
            const startOfDay = new Date();
            startOfDay.setHours(0, 0, 0, 0);
            const dayMs = startOfDay.getTime();
            const recent = cached
                .filter((g) => g && g.userOutcome && g.userOutcome !== "unfinished" && ((g.endedAt || g.startedAt || 0) >= dayMs))
                .slice()
                .sort((a, b) => (a.endedAt || a.startedAt || 0) - (b.endedAt || b.startedAt || 0));

            let outcome = overrides.outcome || rec?.userOutcome || null;
            if (!outcome || outcome === "unfinished") {
                const lastHist = recent[recent.length - 1];
                if (lastHist && ((Date.now() - (lastHist.endedAt || lastHist.startedAt || 0)) < 120000)) {
                    outcome = lastHist.userOutcome;
                }
            }
            if (!outcome || outcome === "unfinished") outcome = "unknown";

            // Build chronological outcome stream ensuring current game outcome is counted once.
            const outcomes = recent.map((g) => g.userOutcome);
            if (outcome !== "unknown" && (!recent.length || (rec && recent[recent.length - 1].id !== rec.id))) {
                outcomes.push(outcome);
            }

            let winStreak = 0, lossStreak = 0, drawStreak = 0;
            if (Number.isFinite(overrides.winStreak)) {
                winStreak = Math.max(0, overrides.winStreak);
            } else {
                for (let i = outcomes.length - 1; i >= 0 && outcomes[i] === "win"; i--) winStreak++;
            }
            if (Number.isFinite(overrides.lossStreak)) {
                lossStreak = Math.max(0, overrides.lossStreak);
            } else {
                for (let i = outcomes.length - 1; i >= 0 && outcomes[i] === "loss"; i--) lossStreak++;
            }
            if (Number.isFinite(overrides.drawStreak)) {
                drawStreak = Math.max(0, overrides.drawStreak);
            } else {
                for (let i = outcomes.length - 1; i >= 0 && outcomes[i] === "draw"; i--) drawStreak++;
            }

            const moves = Array.isArray(rec?.moves) ? rec.moves : [];
            const plies = Number.isFinite(overrides.plies)
                ? overrides.plies
                : (moves.length || state.ccTimeline?.length || 0);
            const durationSec = Number.isFinite(overrides.durationSec)
                ? overrides.durationSec
                : (rec?.startedAt && rec?.endedAt ? Math.max(0, (rec.endedAt - rec.startedAt) / 1000) : 0);
            const termination = String(overrides.termination ?? rec?.termination ?? "").toLowerCase();
            const ratingDelta = (overrides.ratingDelta !== undefined)
                ? overrides.ratingDelta
                : (typeof rec?.ratingDelta === "number" ? rec.ratingDelta : null);
            const tcTotalSec = Number.isFinite(overrides.tcTotalSec)
                ? overrides.tcTotalSec
                : parseTcTotalSec(rec?.timeControl || "");
            const lastClockMs = Number.isFinite(overrides.lastClockMs)
                ? overrides.lastClockMs
                : (() => {
                    const clk = state._lastValidClocks;
                    if (!clk) return null;
                    return state.playingAs === 2 ? clk.bMs : clk.wMs;
                })();
            const thrownGame = overrides.thrownGame !== undefined
                ? Boolean(overrides.thrownGame)
                : Boolean(
                    outcome === "loss" && (
                        (state.sustainedWinPeakCp || 0) >= 180 ||
                        (plies >= 12 && (plies - (state.lastAdvantageLossShockPly ?? -99)) <= 18)
                    )
                );
            const gamesToday = Number.isFinite(overrides.gamesToday)
                ? overrides.gamesToday
                : Math.max(outcomes.length, state.autoQueuePlayedCount || 0);
            const isPzBattle = overrides.isPuzzle !== undefined ? Boolean(overrides.isPuzzle) : isPuzzlePage();

            return {
                outcome,
                winStreak,
                lossStreak,
                drawStreak,
                plies,
                durationSec,
                termination,
                ratingDelta,
                tcTotalSec,
                lastClockMs,
                thrownGame,
                gamesToday,
                isPzBattle
            };
        }

        function computeHumanQueueDelay(ctxInput = {}, randFn = Math.random) {
            const ctx = gatherRecentQueueContext(ctxInput);
            const tcSec = ctx.tcTotalSec;
            const tcScale = ctx.isPzBattle
                ? 0.58
                : (tcSec === null ? 1.0 : (tcSec <= 110 ? 0.62 : (tcSec <= 380 ? 1.0 : 1.45)));
            const isShortGame = ctx.plies > 0 && ctx.plies <= 10;
            const isLongGrind = ctx.plies >= 74 || ctx.durationSec >= 300;
            const wasScramble = ctx.lastClockMs !== null && ctx.lastClockMs <= 14000;
            const wasFlagged = /time|flag/.test(ctx.termination);
            const bigUpset = ctx.outcome === "win" && ctx.ratingDelta !== null && ctx.ratingDelta >= 12;
            const bigDrop = ctx.outcome === "loss" && ctx.ratingDelta !== null && ctx.ratingDelta <= -12;
            const gamesSinceBreak = Math.max(0, ctx.gamesToday - (state._aqLastBreakGameIdx || 0));
            const fatigueScore = Math.min(1, Math.max(0, (ctx.gamesToday - 5) * 0.055));
            const fatigueMult = 1 + fatigueScore * 0.42;

            let medianMs = 5200;
            let tag = "NEXT";
            let tiltScore = 0;

            if (ctx.isPzBattle) {
                if (ctx.lossStreak >= 3) { medianMs = 19000; tag = "TILT-BREAK"; tiltScore = 0.8; }
                else if (ctx.lossStreak === 2) { medianMs = 9500; tag = "TILT-RESET"; tiltScore = 0.5; }
                else if (ctx.outcome === "loss") { medianMs = 5200; tag = "LOSS-COOL"; tiltScore = 0.25; }
                else if (ctx.winStreak >= 2) { medianMs = 2600; tag = "HOT-STREAK"; }
                else { medianMs = 3400; tag = "NEXT"; }
            } else if (isShortGame || /abort/.test(ctx.termination)) {
                medianMs = 2400;
                tag = "INSTANT-RE";
            } else if (ctx.lossStreak >= 4) {
                medianMs = 165000 + Math.min(90000, (ctx.lossStreak - 4) * 32000);
                tag = "DEEP-RESET";
                tiltScore = 1.0;
            } else if (ctx.lossStreak === 3) {
                medianMs = ctx.thrownGame ? 115000 : 88000;
                tag = "TILT-BREAK";
                tiltScore = 0.82;
            } else if (ctx.lossStreak === 2) {
                // Real players occasionally mash New Game once in frustration before cooling down.
                if (randFn() < 0.14 && !ctx.thrownGame) {
                    medianMs = 2300;
                    tag = "TILT-RAGE";
                    tiltScore = 0.65;
                } else {
                    medianMs = ctx.thrownGame ? 46000 : 34000;
                    tag = "TILT-RESET";
                    tiltScore = 0.58;
                }
            } else if (ctx.outcome === "loss") {
                tiltScore = ctx.thrownGame ? 0.45 : (wasFlagged || bigDrop ? 0.34 : 0.22);
                if (ctx.thrownGame) {
                    medianMs = 29000;
                    tag = "THROW-STING";
                } else if (isLongGrind || wasFlagged || wasScramble || bigDrop) {
                    medianMs = 19500;
                    tag = "TOUGH-LOSS";
                } else {
                    medianMs = 12500;
                    tag = "LOSS-COOL";
                }
            } else if (ctx.outcome === "draw") {
                medianMs = (isLongGrind || wasScramble) ? 16500 : (ctx.drawStreak >= 2 ? 12000 : 7800);
                tag = isLongGrind ? "EXHALE" : "DRAW-PAUSE";
            } else if (ctx.winStreak >= 3) {
                medianMs = (isLongGrind || bigUpset) ? 6800 : 3100;
                tag = "HOT-STREAK";
            } else if (ctx.winStreak === 2) {
                medianMs = (isLongGrind || bigUpset) ? 8400 : 3900;
                tag = "MOMENTUM";
            } else if (ctx.outcome === "win") {
                if (isLongGrind || wasScramble || bigUpset) {
                    medianMs = 13500;
                    tag = "EXHALE";
                } else {
                    medianMs = 5600;
                    tag = "WIN-NEXT";
                }
            }

            let rawMs = aqLogNorm(medianMs, tag === "TILT-RAGE" ? 0.22 : 0.34, randFn) * tcScale * fatigueMult;

            // Occasional post-game review glance (skip on instant aborts, rage requeue, or puzzle battles)
            const isLongBreakTag = tag === "DEEP-RESET" || tag === "TILT-BREAK" || tag === "TILT-RESET" || tag === "STRETCH-BRK";
            if (!ctx.isPzBattle && !isShortGame && !isLongBreakTag && tag !== "TILT-RAGE" && ctx.plies >= 28 && randFn() < 0.18) {
                rawMs += aqLogNorm(14500, 0.32, randFn) * Math.min(1.3, tcScale);
                tag = "REVIEW-GLANCE";
            }

            // Natural session stretch / hydration break every ~7-11 games (jittered threshold)
            if (!state._aqNextBreakAt) {
                state._aqNextBreakAt = 7 + Math.floor(randFn() * 5);
            }
            if (!ctx.isPzBattle && !isLongBreakTag && gamesSinceBreak >= state._aqNextBreakAt && ctx.outcome !== "unknown") {
                rawMs = Math.max(rawMs, aqLogNorm(76000, 0.30, randFn) * Math.min(1.25, Math.max(0.75, tcScale)));
                tag = "STRETCH-BRK";
                if (ctxInput.commitBreak !== false) {
                    state._aqLastBreakGameIdx = ctx.gamesToday;
                    state._aqNextBreakAt = 7 + Math.floor(randFn() * 5);
                }
            }

            const minMs = ctx.isPzBattle ? 1500 : 1200;
            const maxMs = ctx.isPzBattle ? 45000 : 300000;
            const delayMs = Math.round(Math.min(maxMs, Math.max(minMs, rawMs)));
            return { delayMs, tag, tiltScore, fatigueScore, formatted: fmtQueueDelayShort(delayMs) };
        }

        function getAutoQueueDelayMs(gameKey = "") {
            if (settings.autoQueueHumanDelay) {
                if (gameKey && state._lastAqHumanKey === gameKey && state._lastAqHumanPlan?.delayMs) {
                    return state._lastAqHumanPlan.delayMs;
                }
                const plan = computeHumanQueueDelay({ commitBreak: true });
                state._lastAqHumanKey = gameKey || "";
                state._lastAqHumanPlan = plan;
                updateAutoQueueProgressUI();
                return plan.delayMs;
            }
            const rawMin = parseFloat(settings.autoQueueMinDelay);
            const rawMax = parseFloat(settings.autoQueueMaxDelay);
            const def = Math.max(0.5, parseFloat(settings.autoQueueDelay) || 2);
            const minS = Math.min(180, Math.max(0.5, Number.isNaN(rawMin) ? def : rawMin));
            const maxS = Math.min(180, Math.max(minS, Number.isNaN(rawMax) ? minS : rawMax));
            return Math.round((minS + Math.random() * (maxS - minS)) * 1000);
        }

        function setAutoQueuePlayedCount(cnt) {
            state.autoQueuePlayedCount = Math.max(0, parseInt(cnt, 10) || 0);
            gmSave("bot_autoQueuePlayedCount", state.autoQueuePlayedCount);
            updateAutoQueueProgressUI();
        }

        function updateAutoQueueProgressUI() {
            const sh = state.shadow;
            if (!sh) return;
            const maxG = Math.max(0, parseInt(settings.autoQueueMaxGames, 10) || 0);
            const cnt = state.autoQueuePlayedCount || 0;
            const txt = `${cnt} / ${maxG > 0 ? maxG : "∞"}`;
            const el1 = sh.getElementById("lblQueueProgress");
            const el2 = sh.getElementById("lblPzQueueProgress");
            if (el1) el1.textContent = txt;
            if (el2) el2.textContent = txt;
            const hOn = Boolean(settings.autoQueueHumanDelay);
            const plan = state._lastAqHumanPlan;
            const hTxt = plan?.formatted ? `Next: ${plan.formatted} [${plan.tag}]` : tt("aqHumanReady", "Adaptive delay active");
            for (const id of ["lblQueueHumanStatus", "lblPzQueueHumanStatus"]) {
                const el = sh.getElementById(id);
                if (!el) continue;
                el.style.display = hOn ? "block" : "none";
                if (hOn && el.textContent !== hTxt) el.textContent = hTxt;
            }
        }

        function stopAutoQueueLimitReached() {
            saveSetting("autoQueue", false);
            setAutoQueuePlayedCount(0);
            gmSave("bot_pendingRematchPath", "");
            state._pendingRematchGameKey = null;
            SimCursor.abortUiClick();
            if (state.queueTimeout) { clearTimeout(state.queueTimeout); state.queueTimeout = null; }
            if (state._rematchReqTimeout) { clearTimeout(state._rematchReqTimeout); state._rematchReqTimeout = null; }
            if (state._rematchAccTimeout) { clearTimeout(state._rematchAccTimeout); state._rematchAccTimeout = null; }
            if (state.newGameObserver) { state.newGameObserver.disconnect(); state.newGameObserver = null; }
            if (state.ui?.chkQueue) state.ui.chkQueue.checked = false;
            if (state.ui?.chkPzQueue) state.ui.chkPzQueue.checked = false;
            updateAutoQueueProgressUI();
            updateUI();
        }

        const AQ_RM_WORD_RE = /\b(rematch|revancha|revanche|реванш|rövanş|rövans|rivincita|rewanż|再戦|재대결|再来一局|إعادة)\b/i;
        const AQ_RM_ACCEPT_RE = /(accept.*rematch|rematch.*offer|aceptar.*revancha|accepter.*revanche|revancha.*ofrecida|revanche.*angeboten|принять.*реванш|rövanş.*kabul|接受再战)/i;
        const AQ_RM_DECLINE_RE = /decline|reject|rechazar|refuser|ablehnen|recusar|отклон|reddet/i;
        const AQ_RM_EXCL_RE = /decline|cancel|cancelar|annuler|abbrechen|отмена|отменить|отклон|iptal|recusar|rechazar|refuser|ablehnen|reddet|review/i;
        const AQ_NEW_GAME_RE = /(\bnew\b|play again|\bnext\s+(?:arena\s+game|tournament\s+game|arena|opponent|game)\b|\bnuev[oa]s?\b|\bnouve(?:au|lle)s?\b|\bneu(?:e|es|en|er)?\b|\bnov[oa]s?\b|\bnuov[oaie]\b|\bnieuwe?\b|\bnow[ayei]\b|новая|новый|новую|нове|нова|\byeni\b|\bny(?:tt|a|e)?\b|\bnov[áýé]\b|\bnou[ăa]?\b|\búj\b|\buusi\b|\bbaru\b|\bmới\b|新对局|新一局|新游戏|^新\s*\d|新しい|新規|새\s*게임|새\s*대국|جديد|جديدة|नया|नई)/i;
        const AQ_EXCL_BTN_RE = /(rematch|revancha|revanche|реванш|rövanş|rövans|rivincita|rewanż|再戦|재대결|再来一局|إعادة|review|revisión|révision|überprüfung|revisão|обзор|inceleme|analy|share|compartir|partager|teilen|partilhar|поделиться|paylaş|close|cerrar|fermer|schließen|fechar|cancel|cancelar|annuler|abbrechen|отмена|iptal|resign|abort|draw|\bnews\b|\bbot\b|\bcoach\b|\blesson|\bpuzzle|\barchive|\bsetting)/i;

        function checkAutoQueue() {
            if (!settings.autoQueue || !isMultiplayerMode()) return;
            const maxGames = Math.max(0, parseInt(settings.autoQueueMaxGames, 10) || 0);
            const isPz = isPuzzlePage();
            const isLiveHost = location.hostname.includes("lichess.org");
            const isWcHost = !isLiveHost && isWcSite();

            if (isLiveHost && !isPz) {
                const pendingRmPath = String(readGmOrLs("bot_pendingRematchPath", "") || "");
                if (pendingRmPath && location.pathname !== pendingRmPath) {
                    if (location.pathname === "/") {
                        gmSave("bot_pendingRematchPath", "");
                    } else if (isLiveGameActive()) {
                        gmSave("bot_pendingRematchPath", "");
                        setAutoQueuePlayedCount((state.autoQueuePlayedCount || 0) + 1);
                        if (maxGames > 0 && state.autoQueuePlayedCount >= maxGames) {
                            stopAutoQueueLimitReached();
                            return;
                        }
                    }
                }
            }

            if (state._pendingRematchGameKey) {
                const curGameKeyNow = isLiveHost
                    ? location.pathname
                    : `${location.pathname}|${state._gameSessionSeq || 0}`;
                const curEnded = isLiveHost
                    ? (isPz ? Boolean(document.querySelector(".puzzle__feedback.win, .puzzle__feedback.loss, .puzzle__feedback.after, .storm--end, .storm--post, .racer--post, .racer__post, .racer__results")) : isCgGameOver(getCgDomMoves().hasResult))
                    : (isWcHost
                        ? Boolean(require("chess/worldchess-adapter.js").isWorldChessGameOver())
                        : Boolean(document.querySelector('.game-result-component, .game-over-modal-content, .daily-game-footer-game-over, [class*="game-over-modal"], [class*="game-over-dialog"], [class*="game-result-"]') || getActiveGame()?.isGameOver?.()));
                if (!curEnded && curGameKeyNow !== state._pendingRematchGameKey && isLiveGameActive()) {
                    state._pendingRematchGameKey = null;
                    gmSave("bot_pendingRematchPath", "");
                    setAutoQueuePlayedCount((state.autoQueuePlayedCount || 0) + 1);
                    if (maxGames > 0 && state.autoQueuePlayedCount >= maxGames) {
                        stopAutoQueueLimitReached();
                        return;
                    }
                }
            }

            if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) {
                stopAutoQueueLimitReached();
                return;
            }

            const recordQueuedMatch = () => {
                setAutoQueuePlayedCount((state.autoQueuePlayedCount || 0) + 1);
                if (maxGames > 0 && state.autoQueuePlayedCount >= maxGames) {
                    stopAutoQueueLimitReached();
                }
            };

            if (isLiveHost) {
                if (isPz) {
                    if (state.queueTimeout) return;
                    const stormApp = document.querySelector(".storm-app, .storm");
                    const stormEnded = Boolean(stormApp && !stormApp.classList.contains("storm--play"));
                    const pzEnded = Boolean(stormEnded || document.querySelector(".puzzle__feedback.win, .puzzle__feedback.loss, .puzzle__feedback.after, .storm--end, .storm--post, .racer--post, .racer__post, .racer__results"));
                    if (!pzEnded) return;
                    const findCgPzBtn = () => Array.from(document.querySelectorAll(".puzzle__feedback a, .puzzle__feedback button, .puzzle__controls button, .storm--end a, .storm--end button, .storm--post a, .storm--post button, .storm a.button, .storm button, .racer--post a, .racer--post button, .racer__post a, .racer__post button, .racer__results a, .racer__results button, .racer a.button, .racer button"))
                        .find(el => isAutoQueueBtnReady(el) && (/continue|next|play again|new racer|new race|new run|rematch|retry|again|weiter|suivant|siguiente|próximo|далее|дальше|ещё|еще|再来|下一|devam|sonraki|التالي/i.test(el.textContent) || (stormEnded && (el.classList.contains("puz-side__control__reload") || el.matches('a[href^="/storm"]'))) || el.matches('.racer__post a.button, .racer--post a.button, a[href^="/racer"]')) && !/skip|hint|solution/i.test(el.textContent));
                    const sig = `${location.pathname}|${state.lastSeenFEN}`;
                    if (state._lastAutoQueuedSig === sig || !findCgPzBtn()) return;
                    const qDelayMs = getAutoQueueDelayMs(sig);
                    state.queueTimeout = setTimeout(() => {
                        state.queueTimeout = null;
                        if (!settings.autoQueue || !isMultiplayerMode()) return;
                        if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
                        const liveBtn = findCgPzBtn();
                        if (liveBtn) {
                            state._lastAutoQueuedSig = sig;
                            liveBtn.click();
                            recordQueuedMatch();
                        }
                    }, qDelayMs);
                    return;
                }

                const pathKey = location.pathname;
                const rmDelayMs = Math.min(60, Math.max(0.3, parseFloat(settings.autoRematchDelay) || 1.5)) * 1000;
                const effQDelayMs = (() => {
                    const d = getAutoQueueDelayMs(pathKey);
                    return settings.autoRematch ? Math.max(d, rmDelayMs + 800) : d;
                })();
                if (settings.autoRematch && state._lastAutoQueuedPath !== pathKey) {
                    const rmMode = settings.autoRematchMode || "accept";
                    const findCgRematchBtn = () => Array.from(document.querySelectorAll(".rcontrols .follow-up button.rematch, .rcontrols button.rematch")).find(el => isAutoQueueBtnReady(el) && !el.classList.contains("disabled"));
                    const findCgDeclineBtn = () => Array.from(document.querySelectorAll(".rcontrols .rematch-decline, .rcontrols .follow-up .rematch-decline")).find(isAutoQueueBtnReady);
                    const hasCgOffer = () => Boolean(document.querySelector(".rcontrols .rematch-decline, .rcontrols button.rematch.glowing, .rcontrols .follow-up .rematch.glowing, .rcontrols .rematch-offer"));

                    if ((rmMode === "accept" || rmMode === "both") && hasCgOffer() && !state._rematchAccTimeout && state._rematchAcceptedKey !== pathKey) {
                        const declineNow = decideRematchDecline(pathKey);
                        const targetBtn = declineNow ? findCgDeclineBtn() : findCgRematchBtn();
                        if (targetBtn || declineNow) {
                            state._rematchAccTimeout = setTimeout(() => {
                                state._rematchAccTimeout = null;
                                if (location.pathname !== pathKey || !settings.autoQueue || !settings.autoRematch || !isMultiplayerMode()) return;
                                if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
                                if (state._rematchAcceptedKey === pathKey) return;
                                if (declineNow) {
                                    const liveDec = findCgDeclineBtn();
                                    if (liveDec) {
                                        state._rematchAcceptedKey = pathKey;
                                        SimCursor.clickElement(liveDec, {
                                            tag: "rematch_decline",
                                            canClick: () => location.pathname === pathKey && settings.autoQueue && settings.autoRematch && isMultiplayerMode(),
                                            onDone: () => {
                                                state._pendingRematchGameKey = null;
                                                gmSave("bot_pendingRematchPath", "");
                                            },
                                            onCancel: () => {
                                                if (state._rematchAcceptedKey === pathKey) state._rematchAcceptedKey = null;
                                            }
                                        });
                                    }
                                    return;
                                }
                                const liveRm = findCgRematchBtn();
                                if (liveRm) {
                                    state._rematchAcceptedKey = pathKey;
                                    if (state.queueTimeout) { clearTimeout(state.queueTimeout); state.queueTimeout = null; }
                                    SimCursor.clickElement(liveRm, {
                                        tag: "rematch_accept",
                                        canClick: () => location.pathname === pathKey && settings.autoQueue && settings.autoRematch && isMultiplayerMode() && !(maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames),
                                        onDone: () => {
                                            state._pendingRematchGameKey = null;
                                            gmSave("bot_pendingRematchPath", "");
                                            recordQueuedMatch();
                                        },
                                        onCancel: () => {
                                            if (state._rematchAcceptedKey === pathKey) state._rematchAcceptedKey = null;
                                        }
                                    });
                                }
                            }, rmDelayMs);
                        }
                    }
                    if ((rmMode === "request" || rmMode === "both") && !hasCgOffer() && !state._rematchReqTimeout && state._rematchRequestedKey !== pathKey) {
                        const rmBtn = findCgRematchBtn();
                        if (rmBtn) {
                            state._rematchReqTimeout = setTimeout(() => {
                                state._rematchReqTimeout = null;
                                if (location.pathname !== pathKey || !settings.autoQueue || !settings.autoRematch || !isMultiplayerMode() || state._rematchAcceptedKey === pathKey) return;
                                if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
                                const liveRm = findCgRematchBtn();
                                if (!liveRm) return;
                                if (hasCgOffer()) {
                                    if (rmMode === "both") {
                                        state._rematchAcceptedKey = pathKey;
                                        if (state._rematchAccTimeout) { clearTimeout(state._rematchAccTimeout); state._rematchAccTimeout = null; }
                                        state._pendingRematchGameKey = null;
                                        gmSave("bot_pendingRematchPath", "");
                                        if (decideRematchDecline(pathKey)) {
                                            const liveDec = findCgDeclineBtn();
                                            if (liveDec) {
                                                SimCursor.clickElement(liveDec, {
                                                    tag: "rematch_decline",
                                                    canClick: () => location.pathname === pathKey && settings.autoQueue && settings.autoRematch && isMultiplayerMode(),
                                                    onCancel: () => {
                                                        if (state._rematchAcceptedKey === pathKey) state._rematchAcceptedKey = null;
                                                    }
                                                });
                                            }
                                        } else {
                                            if (state.queueTimeout) { clearTimeout(state.queueTimeout); state.queueTimeout = null; }
                                            SimCursor.clickElement(liveRm, {
                                                tag: "rematch_accept",
                                                canClick: () => location.pathname === pathKey && settings.autoQueue && settings.autoRematch && isMultiplayerMode() && !(maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames),
                                                onDone: () => recordQueuedMatch(),
                                                onCancel: () => {
                                                    if (state._rematchAcceptedKey === pathKey) state._rematchAcceptedKey = null;
                                                }
                                            });
                                        }
                                    }
                                    return;
                                }
                                if (state._rematchRequestedKey !== pathKey) {
                                    state._rematchRequestedKey = pathKey;
                                    SimCursor.clickElement(liveRm, {
                                        tag: "rematch_request",
                                        canClick: () => location.pathname === pathKey && settings.autoQueue && settings.autoRematch && isMultiplayerMode() && state._rematchAcceptedKey !== pathKey,
                                        onDone: () => {
                                            state._pendingRematchGameKey = pathKey;
                                            gmSave("bot_pendingRematchPath", pathKey);
                                        },
                                        onCancel: () => {
                                            if (state._rematchRequestedKey === pathKey) state._rematchRequestedKey = null;
                                        }
                                    });
                                }
                            }, rmDelayMs);
                        }
                    }
                }

                if (state.queueTimeout) return;
                const findCgLiveBtn = () => {
                    const direct = Array.from(document.querySelectorAll(
                        '.rcontrols .follow-up button.new-opponent, .rcontrols .follow-up a.new-opponent, .rcontrols .follow-up a[href^="/?hook_like"], .rcontrols .follow-up a[href^="/tournament/"], .rcontrols .follow-up a[href^="/swiss/"], .rcontrols a.fbt[href^="/tournament/"], .rcontrols a.fbt[href^="/swiss/"]'
                    )).find(isAutoQueueBtnReady);
                    if (direct) return direct;
                    return Array.from(document.querySelectorAll(".rcontrols a, .rcontrols button"))
                        .find(el => isAutoQueueBtnReady(el) && /back to tournament|return to tournament|new opponent|new game|play again/i.test(el.textContent || "")) || null;
                };
                const waitCgQMs = (settings.autoRematch && state._rematchRequestedKey === pathKey) ? Math.max(effQDelayMs, rmDelayMs + 5000) : effQDelayMs;
                if (state._lastAutoQueuedPath === pathKey || !findCgLiveBtn()) return;
                state.queueTimeout = setTimeout(() => {
                    state.queueTimeout = null;
                    if (location.pathname !== pathKey || !settings.autoQueue || !isMultiplayerMode() || state._rematchAccTimeout) return;
                    if (!isCgGameOver(getCgDomMoves().hasResult) || isLiveGameActive()) return;
                    if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
                    const liveBtn = findCgLiveBtn();
                    if (liveBtn) {
                        state._lastAutoQueuedPath = pathKey;
                        SimCursor.clickElement(liveBtn, {
                            tag: "auto_queue",
                            canClick: () => location.pathname === pathKey && settings.autoQueue && isMultiplayerMode() && !state._rematchAccTimeout && isCgGameOver(getCgDomMoves().hasResult) && !isLiveGameActive() && !(maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames),
                            onDone: () => {
                                state._pendingRematchGameKey = null;
                                gmSave("bot_pendingRematchPath", "");
                                recordQueuedMatch();
                            },
                            onCancel: () => {
                                if (state._lastAutoQueuedPath === pathKey) state._lastAutoQueuedPath = null;
                            }
                        });
                    }
                }, waitCgQMs);
                return;
            }

            if (isWcHost) {
                const wcAdapter = require("chess/worldchess-adapter.js");
                const isWcGameEnded = () => Boolean(wcAdapter.isWorldChessGameOver() || (!wcAdapter.hasLiveWorldChessControls() && wcAdapter.hasWorldChessPostGameControls()));
                if (!isWcGameEnded()) return;

                const gameKey = `${location.pathname}|${state._gameSessionSeq || 0}|${state.lastSeenFEN || ""}`;
                const wcScopeKey = `${location.pathname}|${state._gameSessionSeq || 0}`;
                const rmDelayMsWc = Math.min(60, Math.max(0.3, parseFloat(settings.autoRematchDelay) || 1.5)) * 1000;
                const effWcQDelayMs = (() => {
                    const d = getAutoQueueDelayMs(gameKey);
                    return settings.autoRematch ? Math.max(d, rmDelayMsWc + 800) : d;
                })();

                const getWcControlBtns = () => {
                    const nodes = Array.from(document.querySelectorAll('[data-component="GameControlActions"] button, [data-component="GameControl"] button, [data-component="GameLayoutMobileControlButtons"] button, button#rematch, button#newGame'));
                    const seen = new Set();
                    const out = [];
                    for (const b of nodes) {
                        if (b && !seen.has(b) && isAutoQueueBtnReady(b)) {
                            seen.add(b);
                            out.push(b);
                        }
                    }
                    return out;
                };
                const btnMeta = (b) => `${b.innerText || b.textContent || ""} ${b.getAttribute?.("aria-label") || ""} ${b.id || ""}`;
                const findWcDeclineFrom = (list) => list.find(b => AQ_RM_DECLINE_RE.test(btnMeta(b))) || null;
                const findWcAcceptFrom = (list) => {
                    const hasDec = list.some(b => AQ_RM_DECLINE_RE.test(btnMeta(b)));
                    return list.find(b => {
                        const m = btnMeta(b);
                        if (AQ_RM_EXCL_RE.test(m)) return false;
                        return AQ_RM_ACCEPT_RE.test(m) || (hasDec && (String(b.id || "").toLowerCase() === "rematch" || AQ_RM_WORD_RE.test(m)));
                    }) || null;
                };
                const findWcRequestFrom = (list) => list.find(b => {
                    const m = btnMeta(b);
                    if (AQ_RM_EXCL_RE.test(m)) return false;
                    return String(b.id || "").toLowerCase() === "rematch" || AQ_RM_WORD_RE.test(m);
                }) || null;
                const findWcNewGameBtn = () => {
                    const list = getWcControlBtns();
                    const byId = list.find(b => {
                        const id = String(b.id || "").toLowerCase();
                        return (id === "newgame" || id === "newopponent") && !AQ_EXCL_BTN_RE.test(btnMeta(b));
                    });
                    if (byId) return byId;
                    return list.find(b => {
                        const m = btnMeta(b);
                        return !AQ_EXCL_BTN_RE.test(m) && AQ_NEW_GAME_RE.test(m);
                    }) || null;
                };

                if (settings.autoRematch && state._autoQueuedGameKey !== gameKey) {
                    const rmMode = settings.autoRematchMode || "accept";
                    const btns = getWcControlBtns();
                    const accNow = findWcAcceptFrom(btns);
                    const reqNow = findWcRequestFrom(btns);

                    if ((rmMode === "accept" || rmMode === "both") && accNow && !state._rematchAccTimeout && state._rematchAcceptedKey !== gameKey) {
                        const declineNow = decideRematchDecline(gameKey);
                        state._rematchAccTimeout = setTimeout(() => {
                            state._rematchAccTimeout = null;
                            if (!settings.autoQueue || !settings.autoRematch || !isMultiplayerMode()) return;
                            if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
                            if (state._rematchAcceptedKey === gameKey) return;
                            const listNow = getWcControlBtns();
                            if (declineNow) {
                                const decBtn = findWcDeclineFrom(listNow);
                                if (decBtn) {
                                    state._rematchAcceptedKey = gameKey;
                                    SimCursor.clickElement(decBtn, {
                                        tag: "rematch_decline",
                                        canClick: () => settings.autoQueue && settings.autoRematch && isMultiplayerMode(),
                                        onDone: () => { state._pendingRematchGameKey = null; },
                                        onCancel: () => {
                                            if (state._rematchAcceptedKey === gameKey) state._rematchAcceptedKey = null;
                                        }
                                    });
                                }
                                return;
                            }
                            const b2 = findWcAcceptFrom(listNow);
                            if (b2) {
                                state._rematchAcceptedKey = gameKey;
                                if (state.queueTimeout) { clearTimeout(state.queueTimeout); state.queueTimeout = null; }
                                SimCursor.clickElement(b2, {
                                    tag: "rematch_accept",
                                    canClick: () => settings.autoQueue && settings.autoRematch && isMultiplayerMode() && !(maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames),
                                    onDone: () => {
                                        state._pendingRematchGameKey = null;
                                        recordQueuedMatch();
                                    },
                                    onCancel: () => {
                                        if (state._rematchAcceptedKey === gameKey) state._rematchAcceptedKey = null;
                                    }
                                });
                            }
                        }, rmDelayMsWc);
                    }
                    if ((rmMode === "request" || rmMode === "both") && !accNow && reqNow && !state._rematchReqTimeout && state._rematchRequestedKey !== gameKey) {
                        state._rematchReqTimeout = setTimeout(() => {
                            state._rematchReqTimeout = null;
                            if (!settings.autoQueue || !settings.autoRematch || !isMultiplayerMode() || state._rematchAcceptedKey === gameKey) return;
                            if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
                            const listNow = getWcControlBtns();
                            const offerNow = findWcAcceptFrom(listNow);
                            if (offerNow) {
                                if (rmMode === "both") {
                                    state._rematchAcceptedKey = gameKey;
                                    if (state._rematchAccTimeout) { clearTimeout(state._rematchAccTimeout); state._rematchAccTimeout = null; }
                                    state._pendingRematchGameKey = null;
                                    if (decideRematchDecline(gameKey)) {
                                        const decBtn = findWcDeclineFrom(listNow);
                                        if (decBtn) {
                                            SimCursor.clickElement(decBtn, {
                                                tag: "rematch_decline",
                                                canClick: () => settings.autoQueue && settings.autoRematch && isMultiplayerMode(),
                                                onCancel: () => {
                                                    if (state._rematchAcceptedKey === gameKey) state._rematchAcceptedKey = null;
                                                }
                                            });
                                        }
                                    } else {
                                        if (state.queueTimeout) { clearTimeout(state.queueTimeout); state.queueTimeout = null; }
                                        SimCursor.clickElement(offerNow, {
                                            tag: "rematch_accept",
                                            canClick: () => settings.autoQueue && settings.autoRematch && isMultiplayerMode() && !(maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames),
                                            onDone: () => recordQueuedMatch(),
                                            onCancel: () => {
                                                if (state._rematchAcceptedKey === gameKey) state._rematchAcceptedKey = null;
                                            }
                                        });
                                    }
                                }
                                return;
                            }
                            const b2 = findWcRequestFrom(listNow);
                            if (b2 && state._rematchRequestedKey !== gameKey) {
                                state._rematchRequestedKey = gameKey;
                                SimCursor.clickElement(b2, {
                                    tag: "rematch_request",
                                    canClick: () => settings.autoQueue && settings.autoRematch && isMultiplayerMode() && state._rematchAcceptedKey !== gameKey,
                                    onDone: () => { state._pendingRematchGameKey = wcScopeKey; },
                                    onCancel: () => {
                                        if (state._rematchRequestedKey === gameKey) state._rematchRequestedKey = null;
                                    }
                                });
                            }
                        }, rmDelayMsWc);
                    }
                }

                if (state.queueTimeout) return;
                const waitWcQMs = (settings.autoRematch && state._rematchRequestedKey === gameKey) ? Math.max(effWcQDelayMs, rmDelayMsWc + 5000) : effWcQDelayMs;
                if (state._autoQueuedGameKey === gameKey || !findWcNewGameBtn()) return;
                state.queueTimeout = setTimeout(() => {
                    state.queueTimeout = null;
                    if (!settings.autoQueue || !isMultiplayerMode() || state._rematchAccTimeout) return;
                    if (!isWcGameEnded()) return;
                    if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
                    const liveBtn = findWcNewGameBtn();
                    if (liveBtn) {
                        state._autoQueuedGameKey = gameKey;
                        SimCursor.clickElement(liveBtn, {
                            tag: "auto_queue",
                            canClick: () => settings.autoQueue && isMultiplayerMode() && !state._rematchAccTimeout && isWcGameEnded() && !(maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames),
                            onDone: () => {
                                state._pendingRematchGameKey = null;
                                recordQueuedMatch();
                            },
                            onCancel: () => {
                                if (state._autoQueuedGameKey === gameKey) state._autoQueuedGameKey = null;
                            }
                        });
                    }
                }, waitWcQMs);
                return;
            }

            if (isPz) {
                if (state.queueTimeout) return;
                const findCcPzBtn = () => Array.from(document.querySelectorAll('[class*="battle-over"] button, button'))
                    .find(b => {
                        if (!isAutoQueueBtnReady(b)) return false;
                        const txt = (b.innerText || b.textContent || "").toLowerCase().trim();
                        if (/rematch|revancha|revanche|реванш|rövanş|review|analy|share|^play$/i.test(txt)) return false;
                        if (b.classList.contains("battle-over-buttons-button") || /battle-over-buttons/i.test(b.className || "")) return true;
                        return /new battle|play again|try again|next puzzle|nueva batalla|nouveau combat|neues duell|nova batalha|новая битва|yeni savaş/i.test(txt);
                    });
                const sig = `${location.pathname}|${state.lastSeenFEN}`;
                if (state._lastAutoQueuedSig === sig || !findCcPzBtn()) return;
                const qDelayMs = getAutoQueueDelayMs(sig);
                state.queueTimeout = setTimeout(() => {
                    state.queueTimeout = null;
                    if (!settings.autoQueue || !isMultiplayerMode()) return;
                    if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
                    const liveBtn = findCcPzBtn();
                    if (liveBtn) {
                        state._lastAutoQueuedSig = sig;
                        liveBtn.click();
                        recordQueuedMatch();
                    }
                }, qDelayMs);
                return;
            }

            const isCcGameEndedOrAborted = () => {
                if (document.querySelector('.game-result-component, .game-over-modal-content, .daily-game-footer-game-over, [class*="game-over-modal"], [class*="game-over-dialog"], [class*="game-result-"], [class*="game-over-buttons"], .game-over-arena-button-button, [class*="game-over-arena-button"], [class*="game-aborted"], [class*="aborted-message"], .game-over-message-component, .game-over-header-component, [data-cy="game-over-new-game-button"], [data-cy="new-game-button"]')) {
                    return true;
                }
                if (getActiveGame()?.isGameOver?.()) return true;
                const statusEl = document.querySelector(".game-over-message-component, .live-game-buttons-component, .game-controls-controller-component, .move-list-wrapper-component, .chat-scroll-area-component");
                return Boolean(statusEl && /\bgame\s+aborted\b/i.test(statusEl.textContent || ""));
            };
            if (!isCcGameEndedOrAborted()) return;

            const gameKey = `${location.pathname}|${state._gameSessionSeq || 0}|${state.lastSeenFEN || ""}`;
            const ccScopeKey = `${location.pathname}|${state._gameSessionSeq || 0}`;
            const rmDelayMsCc = Math.min(60, Math.max(0.3, parseFloat(settings.autoRematchDelay) || 1.5)) * 1000;
            const effCcQDelayMs = (() => {
                const d = getAutoQueueDelayMs(gameKey);
                return settings.autoRematch ? Math.max(d, rmDelayMsCc + 800) : d;
            })();

            if (settings.autoRematch && state._autoQueuedGameKey !== gameKey) {
                const rmMode = settings.autoRematchMode || "accept";
                const getCcModalBtns = () => {
                    const containers = Array.from(document.querySelectorAll(
                        '[class*="game-over-modal"], [class*="game-over-dialog"], .game-over-modal-shell-container, .game-over-modal-shell-content, .game-over-modal-shell-buttons, .game-over-secondary-actions-row-component, .game-over-modal-content, .game-result-component, [class*="game-over-buttons"], .live-game-buttons-component, [class*="live-game-buttons"]'
                    ));
                    const seen = new Set();
                    const out = [];
                    for (const c of containers) for (const b of c.querySelectorAll("button")) if (!seen.has(b) && isAutoQueueBtnReady(b)) { seen.add(b); out.push(b); }
                    return out;
                };
                const rematchRe = AQ_RM_WORD_RE;
                const acceptRe = AQ_RM_ACCEPT_RE;
                const declineRe = AQ_RM_DECLINE_RE;
                const exclRmRe = AQ_RM_EXCL_RE;
                const findCcAcceptFrom = (list) => {
                    const hasDec = list.some(b => declineRe.test(`${b.innerText || ""} ${b.dataset?.cy || ""}`));
                    return list.find(b => {
                        const m = `${b.innerText || ""} ${b.getAttribute("aria-label") || ""} ${b.dataset?.cy || ""}`;
                        if (exclRmRe.test(m)) return false;
                        return acceptRe.test(m) || (hasDec && rematchRe.test(m));
                    }) || null;
                };
                const findCcDeclineFrom = (list) => list.find(b => {
                    const m = `${b.innerText || ""} ${b.getAttribute("aria-label") || ""} ${b.dataset?.cy || ""}`;
                    return declineRe.test(m);
                }) || null;
                const findCcRequestFrom = (list) => list.find(b => {
                    const m = `${b.innerText || ""} ${b.getAttribute("aria-label") || ""} ${b.dataset?.cy || ""}`;
                    if (exclRmRe.test(m)) return false;
                    return rematchRe.test(m) || /rematch/i.test(b.dataset?.cy || "");
                }) || null;

                const btns = getCcModalBtns();
                const accNow = findCcAcceptFrom(btns);
                const reqNow = findCcRequestFrom(btns);

                if ((rmMode === "accept" || rmMode === "both") && accNow && !state._rematchAccTimeout && state._rematchAcceptedKey !== gameKey) {
                    const declineNow = decideRematchDecline(gameKey);
                    state._rematchAccTimeout = setTimeout(() => {
                        state._rematchAccTimeout = null;
                        if (!settings.autoQueue || !settings.autoRematch || !isMultiplayerMode()) return;
                        if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
                        if (state._rematchAcceptedKey === gameKey) return;
                        const listNow = getCcModalBtns();
                        if (declineNow) {
                            const decBtn = findCcDeclineFrom(listNow);
                            if (decBtn) {
                                state._rematchAcceptedKey = gameKey;
                                SimCursor.clickElement(decBtn, {
                                    tag: "rematch_decline",
                                    canClick: () => settings.autoQueue && settings.autoRematch && isMultiplayerMode(),
                                    onDone: () => { state._pendingRematchGameKey = null; },
                                    onCancel: () => {
                                        if (state._rematchAcceptedKey === gameKey) state._rematchAcceptedKey = null;
                                    }
                                });
                            }
                            return;
                        }
                        const b2 = findCcAcceptFrom(listNow);
                        if (b2) {
                            state._rematchAcceptedKey = gameKey;
                            if (state.queueTimeout) { clearTimeout(state.queueTimeout); state.queueTimeout = null; }
                            SimCursor.clickElement(b2, {
                                tag: "rematch_accept",
                                canClick: () => settings.autoQueue && settings.autoRematch && isMultiplayerMode() && !(maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames),
                                onDone: () => {
                                    state._pendingRematchGameKey = null;
                                    recordQueuedMatch();
                                },
                                onCancel: () => {
                                    if (state._rematchAcceptedKey === gameKey) state._rematchAcceptedKey = null;
                                }
                            });
                        }
                    }, rmDelayMsCc);
                }
                if ((rmMode === "request" || rmMode === "both") && !accNow && reqNow && !state._rematchReqTimeout && state._rematchRequestedKey !== gameKey) {
                    state._rematchReqTimeout = setTimeout(() => {
                        state._rematchReqTimeout = null;
                        if (!settings.autoQueue || !settings.autoRematch || !isMultiplayerMode() || state._rematchAcceptedKey === gameKey) return;
                        if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
                        const listNow = getCcModalBtns();
                        const offerNow = findCcAcceptFrom(listNow);
                        if (offerNow) {
                            if (rmMode === "both") {
                                state._rematchAcceptedKey = gameKey;
                                if (state._rematchAccTimeout) { clearTimeout(state._rematchAccTimeout); state._rematchAccTimeout = null; }
                                state._pendingRematchGameKey = null;
                                if (decideRematchDecline(gameKey)) {
                                    const decBtn = findCcDeclineFrom(listNow);
                                    if (decBtn) {
                                        SimCursor.clickElement(decBtn, {
                                            tag: "rematch_decline",
                                            canClick: () => settings.autoQueue && settings.autoRematch && isMultiplayerMode(),
                                            onCancel: () => {
                                                if (state._rematchAcceptedKey === gameKey) state._rematchAcceptedKey = null;
                                            }
                                        });
                                    }
                                } else {
                                    if (state.queueTimeout) { clearTimeout(state.queueTimeout); state.queueTimeout = null; }
                                    SimCursor.clickElement(offerNow, {
                                        tag: "rematch_accept",
                                        canClick: () => settings.autoQueue && settings.autoRematch && isMultiplayerMode() && !(maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames),
                                        onDone: () => recordQueuedMatch(),
                                        onCancel: () => {
                                            if (state._rematchAcceptedKey === gameKey) state._rematchAcceptedKey = null;
                                        }
                                    });
                                }
                            }
                            return;
                        }
                        const b2 = findCcRequestFrom(listNow);
                        if (b2 && state._rematchRequestedKey !== gameKey) {
                            state._rematchRequestedKey = gameKey;
                            SimCursor.clickElement(b2, {
                                tag: "rematch_request",
                                canClick: () => settings.autoQueue && settings.autoRematch && isMultiplayerMode() && state._rematchAcceptedKey !== gameKey,
                                onDone: () => { state._pendingRematchGameKey = ccScopeKey; },
                                onCancel: () => {
                                    if (state._rematchRequestedKey === gameKey) state._rematchRequestedKey = null;
                                }
                            });
                        }
                    }, rmDelayMsCc);
                }
            }

            if (state.queueTimeout) return;
            const newGameWordRe = AQ_NEW_GAME_RE;
            const excludeBtnRe = AQ_EXCL_BTN_RE;

            const findCcLiveBtn = () => {
                const arenaBtn = Array.from(document.querySelectorAll('.game-over-arena-button-button, button[class*="game-over-arena-button"]')).find(b => {
                    if (!isAutoQueueBtnReady(b)) return false;
                    const txt = (b.innerText || b.textContent || "").replace(/\s+/g, " ").trim();
                    const meta = `${txt} ${b.getAttribute("aria-label") || ""} ${b.dataset?.cy || ""}`;
                    return !excludeBtnRe.test(meta);
                });
                if (arenaBtn) return arenaBtn;

                const containers = Array.from(document.querySelectorAll(
                    '[class*="game-over-modal"], [class*="game-over-dialog"], .game-over-modal-shell-container, .game-over-modal-shell-content, .game-over-modal-shell-buttons, .game-over-secondary-actions-row-component, .game-over-modal-content, .game-result-component, [class*="game-over-buttons"], [class*="game-over-arena"], [class*="game-aborted"], .live-game-buttons-component, [class*="live-game-buttons"], .game-controls-controller-component, .daily-game-footer-game-over'
                ));
                const seen = new Set();
                const scopedBtns = [];
                for (const c of containers) {
                    for (const b of c.querySelectorAll("button")) {
                        if (!seen.has(b)) { seen.add(b); scopedBtns.push(b); }
                    }
                }
                const safePool = scopedBtns.length
                    ? scopedBtns
                    : Array.from(document.querySelectorAll("button")).filter(b => !b.closest('#sb, nav, .nav-menu-area, [role="tablist"], [class*="sidebar-tabs"]'));

                const readyPool = safePool.filter(b => {
                    if (!isAutoQueueBtnReady(b)) return false;
                    if (b.closest('[data-cy="game-over-review-button"]')) return false;
                    const txt = (b.innerText || b.textContent || "").replace(/\s+/g, " ").trim();
                    const meta = `${txt} ${b.getAttribute("aria-label") || ""} ${b.dataset?.cy || ""}`;
                    return !excludeBtnRe.test(meta);
                });

                const byWord = readyPool.find(b => {
                    const txt = (b.innerText || b.textContent || "").replace(/\s+/g, " ").trim();
                    const meta = `${txt} ${b.getAttribute("aria-label") || ""} ${b.dataset?.cy || ""}`;
                    return newGameWordRe.test(meta) || /new-game|new_game|new-opponent/i.test(b.dataset?.cy || "");
                });
                if (byWord) return byWord;

                return readyPool.find(b => {
                    if (!b.closest('[class*="game-over-buttons"], .game-over-buttons-component, [class*="game-over-modal"], .live-game-buttons-component, .game-controls-controller-component')) return false;
                    const txt = (b.innerText || b.textContent || "").replace(/\s+/g, " ").trim();
                    return /\b\d+\s*(?:min|sec|hr|day|m|s|h|dk|мин|сек|分|秒)\b|\b\d+\s*\+\s*\d+\b/i.test(txt);
                }) || null;
            };

            const waitCcQMs = (settings.autoRematch && state._rematchRequestedKey === gameKey) ? Math.max(effCcQDelayMs, rmDelayMsCc + 5000) : effCcQDelayMs;
            if (state._autoQueuedGameKey === gameKey || !findCcLiveBtn()) return;
            state.queueTimeout = setTimeout(() => {
                state.queueTimeout = null;
                if (!settings.autoQueue || !isMultiplayerMode() || state._rematchAccTimeout) return;
                if (!isCcGameEndedOrAborted()) return;
                if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
                const liveBtn = findCcLiveBtn();
                if (liveBtn) {
                    state._autoQueuedGameKey = gameKey;
                    SimCursor.clickElement(liveBtn, {
                        tag: "auto_queue",
                        canClick: () => settings.autoQueue && isMultiplayerMode() && !state._rematchAccTimeout && isCcGameEndedOrAborted() && !(maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames),
                        onDone: () => {
                            state._pendingRematchGameKey = null;
                            recordQueuedMatch();
                        },
                        onCancel: () => {
                            if (state._autoQueuedGameKey === gameKey) state._autoQueuedGameKey = null;
                        }
                    });
                }
            }, waitCcQMs);
        }

        function toggleAutoQueue() {
            if (state.newGameObserver) { state.newGameObserver.disconnect(); state.newGameObserver = null; }
            if (state._aqObsTimer) { clearTimeout(state._aqObsTimer); state._aqObsTimer = null; }
            if (state.queueTimeout) { clearTimeout(state.queueTimeout); state.queueTimeout = null; }
            if (state._rematchReqTimeout) { clearTimeout(state._rematchReqTimeout); state._rematchReqTimeout = null; }
            if (state._rematchAccTimeout) { clearTimeout(state._rematchAccTimeout); state._rematchAccTimeout = null; }
            SimCursor.abortUiClick();
            if (!settings.autoQueue) {
                setAutoQueuePlayedCount(0);
                gmSave("bot_pendingRematchPath", "");
                state._pendingRematchGameKey = null;
            }
            updateAutoQueueProgressUI();
            if (settings.autoQueue && document.body) {
                state.newGameObserver = new MutationObserver(() => {
                    if (state._aqObsTimer) return;
                    state._aqObsTimer = setTimeout(() => {
                        state._aqObsTimer = null;
                        checkAutoQueue();
                    }, 260);
                });
                state.newGameObserver.observe(document.body, { childList: true, subtree: true });
                checkAutoQueue();
            }
        }


        function resetSettings() {
            // 1. Stop any in-flight search, timers, and clear visuals/markings
            if (state._autoMoveTimerId) { clearTimeout(state._autoMoveTimerId); state._autoMoveTimerId = null; }
            if (state._searchCapTimer) { clearTimeout(state._searchCapTimer); state._searchCapTimer = null; state._searchCapDeadline = 0; }
            if (state.currentCloudRequest) { try { state.currentCloudRequest.abort(); } catch (_) {} state.currentCloudRequest = null; }
            if (state.isLocalSearching && state.localEngine) { try { state.localEngine.postMessage("stop"); } catch (_) {} }
            state.isThinking = false;
            state.isLocalSearching = false;
            state.pendingManualMove = false;
            state.currentBestMove = null;
            state.currentPV = [];
            state.lastSentFEN = "";
            state.lastSanitizedBoardFEN = "";
            state.autoQueuePlayedCount = 0;
            state._lastAqHumanKey = "";
            state._lastAqHumanPlan = null;
            state._aqLastBreakGameIdx = 0;
            state._aqNextBreakAt = 0;
            gmSave("bot_autoQueuePlayedCount", 0);
            gmSave("bot_pendingRematchPath", "");
            cancelOppTurnPrecompute();
            cancelHoverMove();
            Visuals.removeByType('bestmove');
            Visuals.removeByType('analysis');
            PV.clear();
            GhostBoard.clear();
            PromoVisual.clear();
            const board = (state.board?.isConnected && !require("core/config.js").isCcPartnerBoardEl(state.board)) ? state.board : require("core/config.js").getMainBoardEl();
            const boardMarkings = (unwrapBoardEl(board)?.game || board?.game)?.markings;
            if (boardMarkings) {
                try {
                    if (typeof boardMarkings.removeAll === 'function') boardMarkings.removeAll();
                    else if (typeof boardMarkings.clear === 'function') boardMarkings.clear();
                } catch (_) {}
            }

            // 2. Reset EvalBar, MultiBest & Move Grading
            EvalBar.reset();
            MultiBest.clear();
            DefenseVisual.clear();
            SimCursor.hide();
            destroyGraderEngine();
            state.lastUserGrade = null;
            state.lastOppGrade = null;
            state._chosenDelayMs = 0;
            state.gradeSnapshots = {};
            state.gradesByMoveKey = {};
            state.gradeTally = resetGradeTally();
            state.gradeBreakdownOpen = false;
            state.lastCandidates = [];
            state.activeCloudApi = "chessapi";
            state.cloudCooldowns = { chessapi: 0, chessvox: 0, sfonline: 0, tablebase: 0 };
            state.lastCloudSource = "";

            // 3. Forcefully override all settings to DEFAULT_SETTINGS
            const site = getSiteKey();
            const siteDefs = getSiteDefaults();
            Object.keys(DEFAULT_SETTINGS).forEach(k => {
                const rawDef = SITE_ONLY_KEYS.has(k) && siteDefs[k] !== undefined ? siteDefs[k] : DEFAULT_SETTINGS[k];
                const defVal = (rawDef && typeof rawDef === "object" && !Array.isArray(rawDef)) ? { ...rawDef } : rawDef;
                settings[k] = defVal;
                if (MODEL_ONLY_KEYS.has(k)) {
                    saveModelSetting(k, defVal, DEFAULT_SETTINGS.localModelId);
                } else {
                    const storageKey = SITE_ONLY_KEYS.has(k) ? `bot_${site}_${k}` : `bot_${k}`;
                    gmSave(storageKey, defVal);
                }
            });
            if (state.localEngine && state.engineStatus === "ready" && getEngineById(settings.localModelId).format !== "onnx") {
                sendEngineInitCommands(settings.localModelId);
            }
            gmSave(`bot_${site}_menuPosition`, siteDefs.menuPosition);
            gmSave(`bot_${site}_pX`, "auto");
            gmSave(`bot_${site}_pY`, "0");
            ["single", "double", "tabs", "puzzle"].forEach(fmt => {
                const def = siteDefs.panel[fmt] || require("ui/theme.js").PANEL_LAYOUT_DEFAULTS[fmt];
                gmSave(`bot_${site}_panelW_${fmt}`, def.w);
                gmSave(`bot_${site}_panelH_${fmt}`, def.h);
            });
            ["top-left", "top-right", "bottom-left", "bottom-right"].forEach(pos => {
                gmSave(`bot_${site}_panelOffsetX_${pos}`, "");
                gmSave(`bot_${site}_panelOffsetY_${pos}`, "");
            });
            const tDef = siteDefs.tally;
            gmSave(`bot_${site}_tallyW`, tDef.w);
            gmSave(`bot_${site}_tallyH`, tDef.h);
            gmSave(`bot_${site}_tallyX`, tDef.x);
            gmSave(`bot_${site}_tallyY`, tDef.y);
            gmSave(`bot_${site}_isMini`, false);
            gmSave("bot_isMini", false);
            state.activeMainTab = "engine";

            const hsl = rgbToHsl(...Object.values(hexToRgb(settings.highlightColor)));
            state.h = hsl.h; state.s = hsl.s; state.l = hsl.l;

            state.calculatedDelay = "0.0";
            state.uiVisible = true;
            state._startupAnimDone = true;
            state.hudEvalTxt = "0.0";
            state.hudStatus = { text: "Ready", color: "#8b949e" };
            state.hudMove = "--";
            state.lastMoveResult = formatMoveResult("Stockfish 19 Lite", "Ready", "--");
            state.lastLiveResult = formatLiveResult("0.0", { text: "Ready", color: "#8b949e" }, "", "None");

            PlayerOpeningBook.moves = null;
            PlayerOpeningBook.movesByOp = null;
            PlayerOpeningBook.loadedKey = "";
            PlayerOpeningBook.statusState = null;

            // 4. Forcefully destroy and rebuild the UI
            if (typeof MusicPlayer !== "undefined") MusicPlayer.stop(true);
            if (typeof MoveAudio !== "undefined") { MoveAudio.stop(); MoveAudio.resetKeys(); }

            if (typeof GameHistory !== "undefined") GameHistory.stopReplay();
            if (typeof PieceMods !== "undefined") PieceMods.apply();
            if (typeof BoardMods !== "undefined") BoardMods.apply();
            if (typeof MouseMods !== "undefined") MouseMods.applyStyle();
            if (typeof state._applyHiddenPanelItems === "function") state._applyHiddenPanelItems();
            if (typeof state._destroyPanelControlsRo === "function") state._destroyPanelControlsRo();
            if (typeof state._destroyPanelResizer === "function") state._destroyPanelResizer();
            if (state._simCursorMount) { state._simCursorMount.remove(); state._simCursorMount = null; state._simCursorShadow = null; }

            if (state._shadowMount) { state._shadowMount.remove(); state._shadowMount = null; }
            RT.sfUiMount = null;
            RT.sfUiRoot = null;
            state.shadow = null;
            state.ui = {};

            createUI();
            syncAllUI();
            applyMenuPosition();
            applyTallyPositionAndSize();
            applyTheme();
            applyLanguage();
            applyStreamerMode();
            applyCosmetics();
            if (typeof MouseMods !== "undefined") MouseMods.applyStyle();
            if (typeof PieceMods !== "undefined") PieceMods.apply();
            if (typeof BoardMods !== "undefined") BoardMods.apply();
            state._lastModsSyncAt = performance.now();

            triggerStartupAnimation();

            const discordToastKey = "bot_discordToastSeen_v1";
            const discordToastSeen = readGmOrLs(discordToastKey, false);
            if (!discordToastSeen && state.ui.discordToast && state.uiVisible) {
                gmSave(discordToastKey, true);
                state.ui.discordToast.style.display = "flex";
                requestAnimationFrame(() => {
                    requestAnimationFrame(() => {
                        if (state.ui?.discordToast && state.uiVisible) state.ui.discordToast.classList.add("visible");
                    });
                });
            }
            if (!isPuzzlePage() && isSupportedScriptPage() && settings.moveGrading) { initGraderEngine(); OpeningBook.ensureLoaded(); }
            toggleAutoQueue();
            updateUI();
        }

        Object.assign(exports, {
            isAutoQueueBtnReady,
            shouldDeclineRematch,
            computeHumanQueueDelay,
            getAutoQueueDelayMs,
            setAutoQueuePlayedCount,
            updateAutoQueueProgressUI,
            stopAutoQueueLimitReached,
            checkAutoQueue,
            toggleAutoQueue,
            resetSettings
        });
    });

    // --- module: automation/game-transitions.js ---
    __BC.define("automation/game-transitions.js", function (module, exports, require) {
        const { state, settings } = require("core/state.js");
        const { isWcSite, isCgSite, isPuzzlePage, isMultiplayerMode, isAutoMoveOn, detectActiveVariant, isFairyVariantContext, isBughouseContext, isBughouseSmartTimingOn } = require("core/config.js");
        const { _wsState } = require("hooks/ws-capture.js");
        const { fenToBoard64 } = require("chess/board-fen.js");
        const { ChessMini } = require("chess/chess-mini.js");
        const { readRawClocks, getClockTimesMs, isValidVariantFen } = require("analysis/clocks.js");
        const { SoundMods } = require("features/studio-mods.js");
        const { GameHistory } = require("features/game-history.js");
        const { MoveAudio } = require("features/move-audio.js");
        const { Visuals, isLiveGameActive } = require("visuals/visual-manager.js");
        const { SimCursor } = require("visuals/sim-cursor.js");
        const { PromoVisual } = require("visuals/grade-promo-visuals.js");
        const { PV, MultiBest } = require("visuals/pv-multibest.js");
        const { GhostBoard } = require("visuals/ghost-board.js");
        const { gmRequest } = require("engines/cache-download.js");
        const { enqueueGraderFen, syncGradingToViewedState } = require("engines/grader.js");
        const { getAttackedSquares, getLatestEvalForYou } = require("analysis/human-gradient.js");
        const { isUserTurn } = require("analysis/dispatch.js");
        const { getActiveBoardEl, cancelHoverMove, acceptHoverMove, hasActivePremove } = require("automation/hover-premove.js");
        const { cancelOppTurnPrecompute, scheduleOppTurnPrecompute } = require("automation/precompute.js");

        function finishFenTransition(prevFen, clean, mvInfo, trackMove, game, nowMs, timelineEntry) {
            if (trackMove) {
                const prevParts = prevFen.split(" ");
                const currParts = clean.split(" ");
                const myChar = (state.playingAs === 2) ? "b" : "w";
                if (prevParts[1] === myChar && mvInfo.to) {
                    state.lastOurFrom = mvInfo.from || (mvInfo.uci ? mvInfo.uci.slice(0, 2) : null);
                    state.lastOurTo = mvInfo.to;
                    if (mvInfo.uci) {
                        if (!Array.isArray(state.recentOurUcis)) state.recentOurUcis = [];
                        state.recentOurUcis.push(mvInfo.uci);
                        if (state.recentOurUcis.length > 6) state.recentOurUcis.shift();
                    }
                    state.lastOurPostMoveFen = clean;
                    if (settings.autoSkill && !settings.moveGrading) enqueueGraderFen(clean, true);
                    const bAfterUs = fenToBoard64(clean);
                    const sqToIdx = (8 - parseInt(mvInfo.to[1], 10)) * 8 + (mvInfo.to.charCodeAt(0) - 97);
                    state.ourLastThreatenedSet = bAfterUs ? getAttackedSquares(bAfterUs, sqToIdx) : new Set();
                } else if (mvInfo.uci) {
                    state.oppLastTo = mvInfo.to;
                    state.oppLastUCI = mvInfo.uci;
                    state.oppLastWasCapture = !!mvInfo.wasCapture;
                    state.oppPrevBoard64 = fenToBoard64(prevFen);
                    if (settings.autoSkill && !settings.moveGrading) enqueueGraderFen(clean, true);
                }
                const moveThinkMs = (typeof state.turnStartedAt === "number") ? Math.max(0, Math.round(nowMs - state.turnStartedAt)) : null;
                if (prevParts[1] !== currParts[1] && currParts[1] === myChar && typeof state.turnStartedAt === "number") {
                    const oppElapsed = Math.max(0, nowMs - state.turnStartedAt);
                    state.oppLastThinkMs = oppElapsed;
                    if (!Array.isArray(state.oppThinkHistory)) state.oppThinkHistory = [];
                    state.oppThinkHistory.push(oppElapsed);
                    if (state.oppThinkHistory.length > 12) state.oppThinkHistory.shift();
                }
                if (!Array.isArray(state.fenHistory)) state.fenHistory = [];
                if (isValidVariantFen(clean, detectActiveVariant(game)) && state.fenHistory[state.fenHistory.length - 1] !== clean) {
                    state.fenHistory.push(clean);
                    if (state.fenHistory.length > 10) state.fenHistory.shift();
                }
                state.turnStartedAt = nowMs;
                state._lastRecordedThinkMs = moveThinkMs;
                if (!state.posVisitCounts) state.posVisitCounts = {};
                const pKey = (fenToBoard64(clean)?.join("") || clean.split(" ")[0]) + "|" + (currParts[1] || "w");
                state.posVisitCounts[pKey] = (state.posVisitCounts[pKey] || 0) + 1;
                if (Array.isArray(state.plannedPV) && state.plannedPV.length) {
                    if (mvInfo?.uci) {
                        if (prevParts[1] !== myChar) {
                            if (state.plannedPV[0]?.slice(0, 4) !== mvInfo.uci.slice(0, 4)) state.plannedPV = [];
                        } else {
                            const isFreshAnalyzed = Boolean(
                                state._lastPlayedAnalyzedFen === prevFen &&
                                state._lastPlayedAnalyzedMove?.slice(0, 4) === mvInfo.uci.slice(0, 4)
                            );
                            if (!isFreshAnalyzed) {
                                if (state.plannedPV.length >= 2 && state.plannedPV[1]?.slice(0, 4) === mvInfo.uci.slice(0, 4)) {
                                    state.plannedPV = state.plannedPV.slice(2);
                                } else {
                                    state.plannedPV = [];
                                }
                            }
                        }
                    } else if (!isFairyVariantContext(game) && prevParts[1] === currParts[1] && prevParts[1] !== myChar) {
                        let matched2Ply = false;
                        if (state.plannedPV.length >= 2) {
                            try {
                                const cmJump = new ChessMini(prevFen);
                                if (cmJump.moveUCI(state.plannedPV[0]) && cmJump.moveUCI(state.plannedPV[1]) && cmJump.fen().split(" ")[0] === clean.split(" ")[0]) {
                                    state.oppLastUCI = state.plannedPV[0];
                                    state.oppLastTo = state.plannedPV[0].slice(2, 4);
                                    state.lastOurTo = state.plannedPV[1].slice(2, 4);
                                    state.plannedPV = state.plannedPV.slice(2);
                                    matched2Ply = true;
                                }
                            } catch (_) {}
                        }
                        if (!matched2Ply) state.plannedPV = [];
                    }
                }
            }
            if (state._autoMoveTimerId) {
                clearTimeout(state._autoMoveTimerId);
                state._autoMoveTimerId = null;
            }
            state._blunderGuardPausedFen = "";
            state._manualAnalyzeFen = "";
            state._pendingManualAnalyze = false;
            state._playMoveInFlight = 0;
            state._wsMovePending = null;
            state._ccMovePending = null;
            state._turnIdleSince = 0;
            state._hoverDropScheduled = false;
            state._hoverDropScheduledAt = 0;
            state._attemptedStartPosMove = false;
            SimCursor._moveGen = (SimCursor._moveGen || 0) + 1;
            SimCursor._preAimGen = (SimCursor._preAimGen || 0) + 1;
            SimCursor._preAimedFen = "";
            SimCursor._attemptFen = "";
            SimCursor.active = false;
            SimCursor.setDragging(false);
            state.isThinking = false;
            state._pzSearchGen = (state._pzSearchGen || 0) + 1;
            if (state._maiaTimeoutId) {
                clearTimeout(state._maiaTimeoutId);
                state._maiaTimeoutId = null;
            }
            state._maiaReqId = null;
            state._hmReqId = null;
            state._hmSentFen = null;
            state._hmTimeoutCount = 0;
            if (state._pendingFenceToken) {
                state._pendingFenceToken = 0;
                state._pendingFenceAt = 0;
                state._pendingLocalDispatch = null;
            }
            if (state.isLocalSearching && state.localEngine) {
                try { state.localEngine.postMessage("stop"); } catch (_) {}
                if (state._searchCapTimer) { clearTimeout(state._searchCapTimer); state._searchCapTimer = null; state._searchCapDeadline = 0; }
                if (state.searchTrace) state.searchTrace.gen = -1;
            }
            state.currentBestMove = null;
            state.currentPV = [];
            state.lastCandidates = [];
            state.graderCandQueue = [];
            state.pendingManualMove = false;
            if (state.currentCloudRequest) {
                try { state.currentCloudRequest.abort(); } catch (_) {}
                state.currentCloudRequest = null;
            }
            if (isFairyVariantContext(game) ? (isBughouseContext(game) ? isBughouseSmartTimingOn(game) : settings.varHumanMode) : settings.humanMode) getClockTimesMs(game, clean);
            if (state.isBrowsingHistory) {
                Visuals.removeByType('bestmove');
                Visuals.removeByType('analysis');
                state.lastSanitizedBoardFEN = "";
            } else {
                Visuals.onMovePlayed();
            }
            PV.clear();
            GhostBoard.clear();
            MultiBest.clear();
            const _hadPm = Boolean((state._premovePlaced || (state._premovePending && hasActivePremove(getActiveBoardEl(), state._premovePending.move))) && !state.isBrowsingHistory && clean.split(" ")[1] === ((state.playingAs === 2) ? "b" : "w"));
            SimCursor.abortMarkings();
            SimCursor.clearThinkMarkings(getActiveBoardEl(), { skipDomClear: true });
            state._markedThinkFen = "";
            SimCursor._nextMarkAt = 0;
            SimCursor._nextOppMarkAt = nowMs + 550 + Math.random() * 650;
            const _pmGraceMs = state.searchTrace?.isScramble
                ? (isCgSite() ? 55 : 40)
                : (isCgSite() ? 90 : 65);
            state._premoveGraceUntil = (_hadPm && hasActivePremove(getActiveBoardEl())) ? (nowMs + _pmGraceMs) : 0;
            if (state._hoverState) {
                const hs = state._hoverState;
                const activeVarTr = detectActiveVariant(game);
                const myTurnNow = !state.isBrowsingHistory && clean.split(" ")[1] === ((state.playingAs === 2) ? "b" : "w");
                if (!myTurnNow || !activeVarTr.isStandard) {
                    cancelHoverMove({ smooth: false });
                } else {
                    let hoverLegal = false;
                    try { hoverLegal = Boolean(new ChessMini(clean).moveUCI(hs.move)); } catch (_) {}
                    const boardKey = clean.split(" ")[0];
                    const matchesExpected = Boolean(hs.isUnconditional || (hs.expectedNextFens && hs.expectedNextFens.has(boardKey)));
                    if (!hoverLegal) {
                        cancelHoverMove({ smooth: true });
                    } else if (matchesExpected) {
                        // Keep hover alive even if still moving or just started putting back, and commit smoothly onto destination!
                        acceptHoverMove(hs, clean);
                    } else {
                        // Unexpected opponent reply where hovered move is still legal: hold steady and verify with engine before deciding!
                        hs.phase = "verifying";
                        hs.readyToDrop = false;
                        if (hs.abandonTimer) { clearTimeout(hs.abandonTimer); hs.abandonTimer = 0; }
                    }
                }
            }
            SimCursor.abortAttempt();
            cancelOppTurnPrecompute();
            state._premovePlaced = null;
            state._premovePending = null;
            state._maybeSelectedSq = null;
            state._pmAttemptedOppFen = "";
            state._pmRetryAfter = 0;
            state._pmRetriedThisTurn = false;
            state.lastRecommendedPromo = null;
            PromoVisual.clear();
            state._precomputeScheduledFen = "";
            state.lastSeenFEN = clean;
            if (trackMove && !isPuzzlePage() && mvInfo?.uci && typeof MoveAudio !== "undefined" && settings.moveAudio) {
                MoveAudio.speakPlayed(prevFen, mvInfo.uci);
            }
            if (trackMove && !isPuzzlePage() && mvInfo?.uci && typeof GameHistory !== "undefined") {
                const moverWasUs = (prevFen.split(" ")[1] || "w") === ((state.playingAs === 2) ? "b" : "w");
                GameHistory.recordMove(prevFen, clean, mvInfo, readRawClocks(game), state._lastRecordedThinkMs, moverWasUs ? (state.lastTelemetryTag || "") : "");
                if (moverWasUs) state.lastTelemetryTag = "";
            }
            if (trackMove && !isPuzzlePage() && typeof SoundMods !== "undefined") {
                const san = mvInfo?.uci ? GameHistory.safeSan(prevFen, mvInfo.uci) : "";
                if (san.includes("#") || san.includes("+")) SoundMods.play("check");
                else if (mvInfo?.uci && mvInfo.uci.length > 4) SoundMods.play("promo");
                else if (san === "O-O" || san === "O-O-O") SoundMods.play("castle");
                else if (mvInfo?.wasCapture) SoundMods.play("capture");
                else SoundMods.play("move");
            }
            syncGradingToViewedState(clean, timelineEntry);
            if (trackMove && !isPuzzlePage() && !isFairyVariantContext(game) && mvInfo?.uci && (prevFen.split(" ")[1] || "w") === ((state.playingAs === 2) ? "b" : "w")) {
                try {
                    require("chess/checkmate-types.js").handleAchievedCheckmate(prevFen, mvInfo.uci, { game });
                } catch (_) {}
            }
            if (trackMove && !isPuzzlePage() && !isFairyVariantContext(game) && isLiveGameActive() && !isUserTurn(game) && isAutoMoveOn()) {
                scheduleOppTurnPrecompute(clean);
            }
        }

        function getCcDomMoveInfo() {
            if (isWcSite()) {
                const { moves, isBrowsing } = require("chess/worldchess-adapter.js").readWorldChessMoves();
                return { count: moves.length, domBrowsing: isBrowsing };
            }
            let count = 0;
            let domBrowsing = null;
            const roots = [document];
            document.querySelectorAll("wc-simple-move-list, chess-move-list, .move-list").forEach(el => {
                if (el?.shadowRoot) roots.push(el.shadowRoot);
            });
            // Word-boundary regex and move-list-scoped button query prevent unrelated buttons (e.g. chat "Send" or "Add Friend") from falsely tripping isBrowsingHistory.
            const fwdRe = /\b(next|forward|last|end|siguiente|adelante|suivant|dernier|weiter|vor|próximo|вперед|вперёд|конец|下一|最后|sonraki|ileri|التالي)\b/i;
            const isMoveNavBtn = (b) => Boolean(
                b?.dataset?.cy === "move-list-forward" ||
                b?.dataset?.cy === "move-list-last" ||
                b?.closest?.("wc-simple-move-list, chess-move-list, .move-list, .move-list-buttons-component, .move-list-buttons, .live-game-buttons-component, .game-controls-controller-component")
            );
            for (const root of roots) {
                const nodes = root.querySelectorAll(".move-list [data-ply], .node, [data-node], .vertical-move-list .node, .move-text-component, [data-whole-move-number]");
                if (nodes.length > count) count = nodes.length;
                const btns = root.querySelectorAll('[data-cy="move-list-forward"], [data-cy="move-list-last"], .move-list-buttons-component button, .move-list-buttons button, .live-game-buttons-component button[aria-label], .game-controls-controller-component button[aria-label], button[aria-label]');
                for (const b of btns) {
                    if (root === document && !isMoveNavBtn(b)) continue;
                    const meta = `${b.dataset?.cy || ""} ${b.getAttribute("aria-label") || ""} ${b.title || ""}`;
                    if (fwdRe.test(meta) && !/auto|flip|review|analy|send|friend|puzzle|lesson|game|offer|abort|resign|draw|rematch|new|chat|share|close/i.test(meta)) {
                        const isDis = Boolean(b.disabled || b.classList.contains("disabled") || b.getAttribute("aria-disabled") === "true");
                        if (!isDis) domBrowsing = true;
                        else if (domBrowsing === null) domBrowsing = false;
                    }
                }
                const nodeItems = Array.from(root.querySelectorAll(".node, [data-node]"))
                    .filter(n => !n.classList.contains("result") && /[a-h1-8O]/.test(n.textContent || ""));
                if (nodeItems.length > 0 && domBrowsing === null) {
                    const sel = nodeItems.findLast ? nodeItems.findLast(n => n.classList.contains("selected") || n.classList.contains("active")) : null;
                    if (sel) {
                        const lastN = nodeItems[nodeItems.length - 1];
                        domBrowsing = (sel !== lastN);
                    }
                }
            }
            return { count, domBrowsing };
        }

        function checkAutoAbortLowGames(game, cleanFen) {
            const isOpeningFen = (fen) => {
                const parts = (typeof fen === "string" ? fen : "").trim().split(/\s+/);
                const hasChecks = Boolean(parts[4] && parts[4].includes("+"));
                return (parts.length === 6 || (parts.length === 7 && hasChecks)) && /^[wb]$/.test(parts[1]) && (hasChecks ? parts[6] : parts[5]) === "1";
            };
            if (settings.autoAbortLowGames !== true || isPuzzlePage() || !isMultiplayerMode() || !isLiveGameActive() || state.isBrowsingHistory || !isOpeningFen(cleanFen)) return;
            const gKey = `${location.pathname}|${state._gameSessionSeq || 0}`;
            if (state._abortCheckedGameKey === gKey) return;
            const minGames = Math.max(1, parseInt(settings.autoAbortMinGames, 10) || 150);
            const minAgeMs = 14 * 86400000;
            let abortIssued = false;
            const canAbortNow = () => (
                settings.autoAbortLowGames === true && !isPuzzlePage() && isMultiplayerMode() &&
                isLiveGameActive() && !state.isBrowsingHistory && state._abortCheckedGameKey === gKey &&
                `${location.pathname}|${state._gameSessionSeq || 0}` === gKey &&
                isOpeningFen(state.lastSeenFEN) && state.lastSeenFEN === cleanFen
            );
            const isBtnReady = (b) => Boolean(
                b && !b.disabled &&
                b.getAttribute?.("data-disabled") !== "true" &&
                b.getAttribute?.("aria-disabled") !== "true" &&
                b.getAttribute?.("data-loading") !== "true"
            );
            const isAbortText = (b) => /\babort\b/i.test(`${b?.textContent || ""} ${b?.getAttribute?.("aria-label") || ""}`);
            const findCcConfirmAbortBtn = (excludeBtn = null) => {
                const nodes = document.querySelectorAll('button[data-variant="danger"], [class*="cc-button-danger"], [role="dialog"] button, [class*="modal"] button');
                return Array.from(nodes).find((b) => {
                    if (b === excludeBtn || !isBtnReady(b)) return false;
                    const txt = (b.textContent || "").trim();
                    return /^abort$/i.test(txt) || (b.getAttribute?.("data-variant") === "danger" && isAbortText(b));
                }) || null;
            };
            const clickAbortEl = (target, onClicked = null) => {
                if (typeof SimCursor !== "undefined" && typeof SimCursor?.clickElement === "function") {
                    SimCursor.clickElement(target, { tag: "abort", fast: true, canClick: canAbortNow, onDone: onClicked });
                    return;
                }
                if (!canAbortNow()) return;
                try { target.click(); } catch (_) {}
                if (typeof onClicked === "function") onClicked();
            };
            const doAbort = () => {
                if (abortIssued || !canAbortNow()) return;
                abortIssued = true;
                if (isCgSite()) {
                    const btn = document.querySelector(".rcontrols button.abort");
                    if (btn && !btn.disabled) clickAbortEl(btn);
                    else if (_wsState.liveWs && _wsState.liveWs.readyState === 1) {
                        try { _wsState.liveWs.send(JSON.stringify({ t: "abort" })); } catch (_) {}
                    }
                } else {
                    const confirmAlreadyOpen = findCcConfirmAbortBtn();
                    if (confirmAlreadyOpen) { clickAbortEl(confirmAlreadyOpen); return; }
                    const btn = document.querySelector('[data-cy="abort-button"], button[aria-label*="Abort" i], .abort-button-component') ||
                        Array.from(document.querySelectorAll(".live-game-buttons-component button, .game-controls-controller-component button, .board-layout-sidebar button")).find(isAbortText);
                    if (isBtnReady(btn)) {
                        clickAbortEl(btn, () => {
                            // Chess.com shows a confirmation modal with a danger "Abort" button after the initial click.
                            let tries = 0;
                            const clickConfirm = () => {
                                if (!canAbortNow()) return;
                                const confirmBtn = findCcConfirmAbortBtn(btn);
                                if (confirmBtn) { clickAbortEl(confirmBtn); return; }
                                if (++tries < 12) setTimeout(clickConfirm, 150);
                            };
                            setTimeout(clickConfirm, 150);
                        });
                    } else if (typeof game?.abort === "function") {
                        try { game.abort(); } catch (_) {}
                    }
                }
            };
            if (isCgSite()) {
                const oppCol = state.playingAs === 2 ? "white" : "black";
                const el = document.querySelector(`.game__meta__players .player.${oppCol} .user-link, .round__app .ruser-top .user-link`);
                const rawHref = el?.getAttribute("href") || "";
                const hm = rawHref.match(/\/@\/([^/?#]+)/);
                const opp = (hm ? hm[1] : (el?.childNodes?.[0]?.textContent || "")).trim();
                if (!opp || /^anonymous$/i.test(opp)) return;
                state._abortCheckedGameKey = gKey;
                gmRequest({
                    method: "GET",
                    url: `https://lichess.org/api/user/${encodeURIComponent(opp)}`,
                    headers: { "Accept": "application/json" },
                    timeout: 4500,
                    onload: (r) => {
                        if (r.status !== 200 || state._abortCheckedGameKey !== gKey) return;
                        try {
                            const d = JSON.parse(r.responseText);
                            const total = d?.count?.all;
                            const createdAt = d?.createdAt;
                            const validTotal = Number.isSafeInteger(total) && total >= 0;
                            const validAge = Number.isFinite(createdAt) && createdAt > 0 && createdAt <= Date.now();
                            if ((validTotal && total <= minGames) || (validAge && Date.now() - createdAt < minAgeMs)) doAbort();
                        } catch (_) {}
                    }
                });
            } else {
                const el = document.querySelector('#board-layout-player-top [data-user-block-part="username"], .player-top .cc-user-username-component, .player-top .user-username-component');
                const opp = (el?.textContent || "").trim().toLowerCase();
                if (!opp || /^guest/i.test(opp)) return;
                state._abortCheckedGameKey = gKey;
                let totalGames = null, joinedMs = null;
                const evalCheck = () => {
                    if (state._abortCheckedGameKey !== gKey) return;
                    if ((totalGames !== null && totalGames <= minGames) || (joinedMs !== null && (Date.now() - joinedMs) < minAgeMs)) doAbort();
                };
                gmRequest({
                    method: "GET", url: `https://api.chess.com/pub/player/${encodeURIComponent(opp)}/stats`,
                    headers: { "Accept": "application/json" }, timeout: 4500,
                    onload: (r) => {
                        if (r.status !== 200) return;
                        try {
                            const s = JSON.parse(r.responseText);
                            let sum = 0, records = 0;
                            for (const k of ["chess_bullet", "chess_blitz", "chess_rapid", "chess_daily"]) {
                                const rec = s?.[k]?.record;
                                if (rec == null) continue;
                                const counts = [rec.win, rec.loss, rec.draw];
                                if (!counts.every(n => Number.isSafeInteger(n) && n >= 0)) return;
                                sum += counts.reduce((a, b) => a + b, 0);
                                records++;
                            }
                            if (!records || !Number.isSafeInteger(sum)) return;
                            totalGames = sum;
                            evalCheck();
                        } catch (_) {}
                    }
                });
                gmRequest({
                    method: "GET", url: `https://api.chess.com/pub/player/${encodeURIComponent(opp)}`,
                    headers: { "Accept": "application/json" }, timeout: 4500,
                    onload: (r) => {
                        if (r.status !== 200) return;
                        try {
                            const p = JSON.parse(r.responseText);
                            if (Number.isFinite(p?.joined) && p.joined > 0 && p.joined * 1000 <= Date.now()) { joinedMs = p.joined * 1000; evalCheck(); }
                        } catch (_) {}
                    }
                });
            }
        }

        function checkAutoDraw(cleanFen) {
            if (settings.autoDrawEnabled !== true || state.isBrowsingHistory || isPuzzlePage() || !isMultiplayerMode() || !isLiveGameActive()) return;
            const now = performance.now();
            if (state._autoDrawCheckAt && (now - state._autoDrawCheckAt) < 1200) return;
            state._autoDrawCheckAt = now;
            const parts = (cleanFen || "").split(" ");
            const ply = ((parseInt(parts[4]?.includes("+") ? parts[6] : parts[5], 10) || 1) - 1) * 2 + (parts[1] === "b" ? 1 : 0);
            // Never use an unknown or earlier position's evaluation for a draw action.
            const ev = getLatestEvalForYou(cleanFen, { requireCurrent: true });
            if (!Number.isFinite(ev)) return;
            const nonK = (parts[0] || "").replace(/[^qrbnpQRBNP]/g, "").length;
            const shouldAccept = ev <= -2.5 || (ply >= 56 && Math.abs(ev) <= 0.15);
            const shouldOffer = (!state._drawOfferedGameSeq || state._drawOfferedGameSeq !== state._gameSessionSeq) &&
                ((ply >= 36 && ev <= -6.0) || (ply >= 68 && nonK <= 6 && Math.abs(ev) <= 0.15));
            const simDraw = (typeof SimCursor !== "undefined" && typeof SimCursor?.clickElement === "function") ? SimCursor : null;
            if (state._playMoveInFlight || simDraw?._uiClickState?.tag === "draw") return;
            const drawSeq = state._gameSessionSeq;
            const canDrawNow = () => settings.autoDrawEnabled === true && !state.isBrowsingHistory && !isPuzzlePage() && isMultiplayerMode() && isLiveGameActive() && state._gameSessionSeq === drawSeq;
            const clickDrawEl = (target, onCancel = null) => {
                if (simDraw) {
                    simDraw.clickElement(target, { tag: "draw", canClick: canDrawNow, onCancel });
                    return;
                }
                if (!canDrawNow()) {
                    if (typeof onCancel === "function") onCancel();
                    return;
                }
                try { target.click(); } catch (_) {}
            };
            if (isCgSite()) {
                const acc = document.querySelector(".rcontrols .draw-yes, .rcontrols button.draw.glowing");
                if (acc && !acc.disabled && shouldAccept) {
                    clickDrawEl(acc);
                    return;
                }
                if (shouldOffer) {
                    const offer = document.querySelector(".rcontrols button.draw:not(.active):not(.disabled)");
                    if (offer && !offer.disabled) {
                        state._drawOfferedGameSeq = drawSeq;
                        clickDrawEl(offer, () => { if (state._drawOfferedGameSeq === drawSeq) state._drawOfferedGameSeq = null; });
                    }
                }
            } else {
                const acc = document.querySelector('[data-cy="draw-accept-button"], button[aria-label*="Accept Draw" i]') ||
                    Array.from(document.querySelectorAll(".draw-offer-component button, .live-game-buttons-component button")).find(b => /accept/i.test(b.textContent || "") && !/decline/i.test(b.textContent || ""));
                if (acc && !acc.disabled && shouldAccept) {
                    clickDrawEl(acc);
                    return;
                }
                if (shouldOffer) {
                    const offer = isWcSite()
                        ? document.querySelector("#offerDraw")
                        : (document.querySelector('[data-cy="draw-button"], button[aria-label*="Offer Draw" i]') ||
                            Array.from(document.querySelectorAll(".live-game-buttons-component button")).find(b => /\bdraw\b/i.test(`${b.textContent || ""} ${b.getAttribute("aria-label") || ""}`) && !/decline|accept/i.test(b.textContent || "")));
                    if (offer && !offer.disabled) {
                        state._drawOfferedGameSeq = drawSeq;
                        clickDrawEl(offer, () => { if (state._drawOfferedGameSeq === drawSeq) state._drawOfferedGameSeq = null; });
                    }
                }
            }
        }

        Object.assign(exports, {
            finishFenTransition,
            getCcDomMoveInfo,
            checkAutoAbortLowGames,
            checkAutoDraw
        });
    });

})();
