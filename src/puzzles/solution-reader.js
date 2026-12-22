const { RT } = require("../core/runtime.js");
const { _pageWin, assignPageFn, sfDbg, isCgSite, isPuzzlePage } = require("../core/config.js");
const { _hookedCcWs, _wrappedFns } = require("../hooks/ws-capture.js");
const { _lichessSolStore } = require("../hooks/lichess-puzzles.js");
const { isAttackedBy } = require("../chess/board-fen.js");
const { ChessMini } = require("../chess/chess-mini.js");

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
