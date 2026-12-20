const { RT } = require("../core/runtime.js");
const { _pageWin } = require("../core/config.js");
const _lichessSolStore = RT.lichessSolStore;

// --- WEBSOCKET CAPTURE FOR LIVE CHESSGROUND GAMES ---
const _wsState = {
    liveWs: null,
    liveUrl: "",
    ack: 0,
    lastMovesByPly: {},
    lastFensByPly: {},
    liveClock: null,
    lastClientMove: null,
    ended: false
};

const _hookedWs = new WeakSet();
const _hookedCcWs = new WeakSet();
const _wrappedFns = new WeakSet();
let _wsWrapped = false;
let _sendHooked = false;
const _cgDocMoves = [];
const _cgDocUps = [];
const _cgDocTouchMoves = [];
const _cgDocTouchEnds = [];

function hookWsInstance(ws) {
    if (!ws || _hookedWs.has(ws)) return;
    _hookedWs.add(ws);
    const handleOne = (msg) => {
        if (!msg || typeof msg !== "object") return;
        if (msg.t === "move" && msg.d) {
            if (typeof msg.d.ply === "number" && msg.d.uci) {
                _wsState.lastMovesByPly[msg.d.ply] = msg.d.uci;
                if (msg.d.fen) {
                    if (!_wsState.lastFensByPly) _wsState.lastFensByPly = {};
                    _wsState.lastFensByPly[msg.d.ply] = msg.d.fen;
                }
            }
            if (ws === _wsState.liveWs && msg.d.clock &&
                Number.isFinite(msg.d.clock.white) && Number.isFinite(msg.d.clock.black) &&
                Number.isSafeInteger(msg.d.ply) && msg.d.ply >= 0) {
                _wsState.liveClock = {
                    wMs: Math.max(0, Math.round(msg.d.clock.white * 1000)),
                    bMs: Math.max(0, Math.round(msg.d.clock.black * 1000)),
                    ply: msg.d.ply,
                    at: performance.now()
                };
            }
            if (msg.d.status && msg.d.status.id && msg.d.status.id >= 30) {
                _wsState.ended = true;
            }
        } else if (msg.t === "endData") {
            _wsState.ended = true;
        }
        const pzRoot = msg.d || msg;
        if (pzRoot && typeof pzRoot === "object" && (Array.isArray(pzRoot.puzzles) || pzRoot.puzzle || Array.isArray(pzRoot.race?.puzzles))) {
            if (typeof RT.ingestLichessPuzzlePayload === "function") RT.ingestLichessPuzzlePayload(pzRoot);
            else {
                _lichessSolStore.pendingPayloads.push(pzRoot);
                if (_lichessSolStore.pendingPayloads.length > 120) _lichessSolStore.pendingPayloads.shift();
            }
        }
    };
    ws.addEventListener("message", (ev) => {
        if (typeof ev.data !== "string" || !ev.data.startsWith("{")) return;
        let msg;
        try { msg = JSON.parse(ev.data); } catch (_) { return; }
        if (msg.t === "b" && Array.isArray(msg.d)) {
            for (const sub of msg.d) handleOne(sub);
        } else {
            handleOne(msg);
        }
    });
}

const _NativePresenceWS = (typeof WebSocket !== "undefined") ? WebSocket : _pageWin.WebSocket;

function installWsHooks() {
    try {
        const OrigWS = _pageWin.WebSocket;
        if (OrigWS && !_wsWrapped) {
            _wsWrapped = true;
            const WrappedWS = function (url, protocols) {
                const ws = protocols !== undefined ? new OrigWS(url, protocols) : new OrigWS(url);
                const uStr = String(url || "");
                if (!uStr.includes("chess-api.com") && !uStr.includes("stockfish.online") && !uStr.includes("workers.dev")) {
                    const isLichess = location.hostname.includes("lichess.org");
                    if (isLichess && (uStr.includes("/play/") || uStr.includes("/game/"))) {
                        _wsState.liveWs = ws;
                        _wsState.liveUrl = uStr;
                        _wsState.ack = 0;
                        _wsState.lastMovesByPly = {};
                        _wsState.lastFensByPly = {};
                        _wsState.liveClock = null;
                        _wsState.lastClientMove = null;
                        _wsState.ended = false;
                        hookWsInstance(ws);
                    } else if (isLichess && (uStr.includes("/racer") || uStr.includes("/storm") || uStr.includes("/training") || uStr.includes("/streak"))) {
                        hookWsInstance(ws);
                    } else if (!isLichess) {
                        if (typeof RT.hookCcWsInstance === "function") RT.hookCcWsInstance(ws);
                    }
                }
                return ws;
            };
            WrappedWS.prototype = OrigWS.prototype;
            Object.setPrototypeOf(WrappedWS, OrigWS);
            _pageWin.WebSocket = WrappedWS;
        }
        const proto = _pageWin.WebSocket?.prototype || (typeof WebSocket !== "undefined" ? WebSocket.prototype : null);
        if (proto && !_sendHooked) {
            _sendHooked = true;
            const origSend = proto.send;
            proto.send = function (data) {
                const url = String(this.url || "");
                if (!url.includes("chess-api.com") && !url.includes("stockfish.online") && !url.includes("workers.dev")) {
                    const isLichess = location.hostname.includes("lichess.org");
                    if (isLichess && (url.includes("/play/") || url.includes("/game/"))) {
                        if (_wsState.liveWs !== this && this.readyState === 1) {
                            _wsState.liveWs = this;
                            _wsState.liveUrl = url;
                            _wsState.ack = 0;
                            _wsState.lastMovesByPly = {};
                            _wsState.lastFensByPly = {};
                            _wsState.liveClock = null;
                            _wsState.ended = false;
                        }
                        hookWsInstance(this);
                        if (typeof data === "string" && data.startsWith("{")) {
                            try {
                                const j = JSON.parse(data);
                                if (j.t === "move" && j.d) {
                                    if (typeof j.d.a === "number") _wsState.ack = Math.max(_wsState.ack, j.d.a);
                                    if (typeof j.d.u === "string") _wsState.lastClientMove = { uci: j.d.u, at: performance.now(), ws: this };
                                }
                            } catch (_) {}
                        }
                    } else if (!isLichess) {
                        if (typeof RT.hookCcWsInstance === "function") RT.hookCcWsInstance(this);
                    }
                }
                return origSend.apply(this, arguments);
            };
        }
    } catch (_) {}
}

Object.assign(exports, {
    _wsState,
    _hookedWs,
    _hookedCcWs,
    _wrappedFns,
    _cgDocMoves,
    _cgDocUps,
    _cgDocTouchMoves,
    _cgDocTouchEnds,
    hookWsInstance,
    _NativePresenceWS,
    installWsHooks
});
