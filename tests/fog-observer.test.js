const test = require("node:test");
const assert = require("node:assert/strict");

const { isCcFogBoard, readCcFogGameId, readCcFogMoveList, readCcFogObservation } = require("../src/chess/cc-fog-observer.js");

function mkEl({ attrs = {}, style = {}, classes = [], textContent = "", qMap = {}, qaMap = {}, rect = null } = {}) {
    const classSet = new Set(classes);
    return {
        style,
        textContent,
        classList: { contains: (c) => classSet.has(c) },
        hasAttribute: (k) => Object.prototype.hasOwnProperty.call(attrs, k),
        getAttribute: (k) => (k === "style" && attrs.style === undefined ? (style.transform || "") : (attrs[k] ?? null)),
        getBoundingClientRect: () => rect || { width: 0, height: 0 },
        querySelector: (sel) => qMap[sel] ?? null,
        querySelectorAll: (sel) => qaMap[sel] ?? []
    };
}

function makeBoardMock({ flipped, fogCoords, pieces, topClock, botClock, topActive, botActive, title = "Fog of War", chatText = "Game #154004594 started.", movesRows = [] }) {
    const fogSet = new Set(fogCoords.map(([c, r]) => `${c};${r}`));
    const colEls = [];
    for (let c = 0; c < 8; c++) {
        const sqEls = [];
        for (let r = 0; r < 8; r++) {
            const key = `${c};${r}`;
            const attrs = fogSet.has(key) ? { "data-fogged": key } : {};
            sqEls.push(mkEl({ classes: ["square"], attrs }));
        }
        colEls.push(mkEl({ qaMap: { ".square": sqEls } }));
    }
    const pieceEls = pieces.map(([piece, color, x, y]) => mkEl({
        classes: ["piece", "BasePiece-component"],
        attrs: { "data-piece": piece, "data-color": String(color), style: `transform: translate(${x}px, ${y}px);` }
    }));
    const topPlayer = mkEl({ attrs: { "data-player": flipped ? "0" : "2" } });
    const botPlayer = mkEl({ attrs: { "data-player": flipped ? "2" : "0" } });
    const topClkFace = mkEl({
        classes: ["clock-face"],
        style: { backgroundColor: flipped ? "rgb(202, 202, 202)" : "rgb(91, 88, 87)", filter: `brightness(${topActive ? 100 : 70}%)` },
        textContent: topClock
    });
    const botClkFace = mkEl({
        classes: ["clock-face"],
        style: { backgroundColor: flipped ? "rgb(91, 88, 87)" : "rgb(202, 202, 202)", filter: `brightness(${botActive ? 100 : 70}%)` },
        textContent: botClock
    });
    const topBox = mkEl({ classes: ["playerbox-component", "playerbox-top"], qMap: { ".player-identity-player[data-player]": topPlayer, ".clock-face": topClkFace } });
    const botBox = mkEl({ classes: ["playerbox-component", "playerbox-bottom"], qMap: { ".player-identity-player[data-player]": botPlayer, ".clock-face": botClkFace } });
    const fogAnimEl = mkEl({});
    const anyFogSq = fogCoords.length ? mkEl({}) : null;
    const boardEl = mkEl({
        classes: ["TheBoard-layers"],
        rect: { width: 1136, height: 1136 },
        qMap: {
            ".playerbox-top": topBox,
            ".playerbox-bottom": botBox,
            ".playerbox-top .clock-face": topClkFace,
            ".playerbox-bottom .clock-face": botClkFace,
            ".TheBoard-squares[data-fog-animation]": fogAnimEl,
            ".TheBoard-squares .square[data-fogged]": anyFogSq
        },
        qaMap: {
            ".playerbox-component": [topBox, botBox],
            ".TheBoard-squares > div": colEls,
            ".TheBoard-pieces .piece[data-piece][data-color]": pieceEls
        }
    });
    const moveRowEls = movesRows.map(({ nr, cells }) => {
        const nrEl = mkEl({ textContent: nr });
        const ptrs = cells.map(({ text, hl = false, title: t = "" }) => mkEl({
            classes: hl ? ["moves-pointer", "moves-hl-move"] : ["moves-pointer"],
            attrs: { title: t },
            textContent: text
        }));
        return mkEl({
            qMap: { ".moves-full-move-nr": nrEl },
            qaMap: { ".moves-table-cell.moves-move .moves-pointer": ptrs }
        });
    });
    const movesListEl = mkEl({ qaMap: { ".moves-table-row": moveRowEls } });
    const rootDoc = mkEl({
        qMap: {
            ".board-panel-header-title": mkEl({ textContent: title }),
            "#loadedGameChat": mkEl({ textContent: chatText }),
            ".moves-moves-list": movesListEl
        }
    });
    return { boardEl, rootDoc };
}

test("Fog of War observer parses real Black-perspective Chess.com DOM snapshot accurately", () => {
    // Exact coordinates from live Chess.com Fog of War game #154004594 (sqSize = 142px, flipped Black)
    const fogCoords = [
        [0,0],[0,1],[0,2],[0,3],
        [1,0],[1,1],[1,2],[1,3],
        [2,0],[2,1],[2,2],[2,3],
        [3,0],[3,1],[3,2],[3,3],
        [4,0],[4,1],[4,2],
        [5,0],[5,1],[5,3], // [5,3] is c4 (blocked forward square of c5 pawn!)
        [6,0],[6,1],[6,2],
        [7,0] // [7,0] is a1
    ];
    const pieces = [
        // Own Black pieces (data-color="6")
        ["P", 6, 994, 852], ["P", 6, 852, 852], ["R", 6, 994, 994], ["N", 6, 852, 994],
        ["P", 6, 710, 568], ["P", 6, 568, 852], ["P", 6, 426, 710], ["P", 6, 284, 852],
        ["P", 6, 142, 852], ["P", 6, 0, 852],   ["B", 6, 710, 994], ["Q", 6, 994, 568],
        ["K", 6, 426, 994], ["B", 6, 284, 994], ["N", 6, 142, 994], ["R", 6, 0, 994],
        // Visible enemy White pieces (data-color="5")
        ["P", 5, 994, 142], ["N", 5, 710, 284], ["P", 5, 568, 426]
    ];
    const { boardEl, rootDoc } = makeBoardMock({
        flipped: true,
        fogCoords,
        pieces,
        topClock: "2:58",
        botClock: "2:45",
        topActive: false,
        botActive: true,
        movesRows: [
            { nr: "1.", cells: [{ text: "?" }, { text: "c5", title: "c5 • 01:06:59" }] },
            { nr: "2.", cells: [{ text: "?" }, { text: "Qa5", title: "Qa5 • 01:07:12" }] },
            { nr: "3.", cells: [{ text: "?" }, { text: "e6", title: "e6 • 01:07:17" }] },
            { nr: "4.", cells: [{ text: "?", hl: true }] }
        ]
    });

    assert.equal(isCcFogBoard(boardEl), true);
    assert.equal(readCcFogGameId(rootDoc), "154004594");
    const mv = readCcFogMoveList(rootDoc);
    assert.equal(mv.activePly, 7);
    assert.equal(mv.hiddenOpponentPlies, 4);
    assert.deepEqual(mv.myMoves.map((m) => m.san), ["c5", "Qa5", "e6"]);

    const obs = readCcFogObservation(boardEl, { root: rootDoc });
    assert.ok(obs);
    assert.equal(obs.gameId, "154004594");
    assert.equal(obs.flipped, true);
    assert.equal(obs.playingAs, 2);
    assert.equal(obs.myColor, "b");
    assert.equal(obs.turn, "b");
    assert.equal(obs.activeTurn, "b");
    assert.equal(obs.gameOver, false);
    assert.deepEqual(obs.clocks, { wMs: 178000, bMs: 165000 });
    assert.equal(obs.ownPieces.length, 16);
    assert.equal(obs.enemyPieces.length, 3);
    assert.deepEqual(
        obs.enemyPieces.map((p) => `${p.piece}@${p.square}`),
        ["P@a2", "N@c3", "P@d4"]
    );
    assert.ok(obs.ownPieces.some((p) => p.piece === "K" && p.square === "e8"));
    assert.ok(obs.ownPieces.some((p) => p.piece === "Q" && p.square === "a5"));
    assert.ok(obs.ownPieces.some((p) => p.piece === "P" && p.square === "c5"));
    assert.ok(obs.ownPieces.some((p) => p.piece === "P" && p.square === "e6"));
    assert.equal(obs.fogged.length, 26);
    assert.ok(obs.fogged.includes("c4"));
    assert.ok(obs.fogged.includes("a1"));
    assert.ok(!obs.fogged.includes("a2"));
    assert.ok(!obs.fogged.includes("c3"));
    assert.ok(!obs.fogged.includes("d4"));
    assert.equal(obs.partialFen.endsWith(" b"), true);
    assert.equal(obs.obsKey, readCcFogObservation(boardEl, { root: rootDoc }).obsKey);
});

test("Fog of War observer handles unflipped White perspective and rejects non-fog boards", () => {
    const { boardEl, rootDoc } = makeBoardMock({
        flipped: false,
        fogCoords: [[4, 0], [4, 1]], // e8, e7
        pieces: [
            ["K", 5, 4 * 142, 7 * 142], // e1
            ["P", 5, 4 * 142, 4 * 142], // e4
            ["P", 6, 4 * 142, 3 * 142]  // e5
        ],
        topClock: "3:00",
        botClock: "2:55",
        topActive: false,
        botActive: true,
        chatText: "Game #999 started."
    });
    const obs = readCcFogObservation(boardEl, { root: rootDoc });
    assert.ok(obs);
    assert.equal(obs.flipped, false);
    assert.equal(obs.playingAs, 1);
    assert.equal(obs.turn, "w");
    assert.deepEqual(obs.clocks, { wMs: 175000, bMs: 180000 });
    assert.ok(obs.ownPieces.some((p) => p.piece === "K" && p.square === "e1"));
    assert.ok(obs.ownPieces.some((p) => p.piece === "P" && p.square === "e4"));
    assert.deepEqual(obs.enemyPieces.map((p) => `${p.piece}@${p.square}`), ["P@e5"]);
    assert.deepEqual(obs.fogged, ["e7", "e8"]);

    const plainBoard = mkEl({ classes: ["TheBoard-layers"] });
    assert.equal(isCcFogBoard(plainBoard), false);
    assert.equal(readCcFogObservation(plainBoard, { root: rootDoc }), null);

    // Unfogged White move 1 (before Chess.com applies data-fogged) must synthesize the exact initial fog mask (ranks 5-8 fogged, 0 enemies visible).
    const startPieces = [];
    const back = ["R", "N", "B", "Q", "K", "B", "N", "R"];
    for (let f = 0; f < 8; f++) {
        startPieces.push([back[f], 6, f * 142, 0 * 142]);
        startPieces.push(["P", 6, f * 142, 1 * 142]);
        startPieces.push(["P", 5, f * 142, 6 * 142]);
        startPieces.push([back[f], 5, f * 142, 7 * 142]);
    }
    const unfoggedStart = makeBoardMock({
        flipped: false,
        fogCoords: [],
        pieces: startPieces,
        topClock: "3:00",
        botClock: "3:00",
        topActive: false,
        botActive: true,
        chatText: "Game #123 started."
    });
    const startObs = readCcFogObservation(unfoggedStart.boardEl, { root: unfoggedStart.rootDoc });
    assert.ok(startObs);
    assert.equal(startObs.ownPieces.length, 16);
    assert.equal(startObs.enemyPieces.length, 0);
    assert.equal(startObs.fogged.length, 32);
    assert.ok(startObs.fogged.includes("a5") && startObs.fogged.includes("h8"));
    assert.ok(!startObs.fogged.includes("a4") && !startObs.fogged.includes("h4"));

    // Unfogged mid-game board (after move 1) must still return null so ExactBelief isn't poisoned.
    const unfoggedMid = makeBoardMock({
        flipped: false,
        fogCoords: [],
        pieces: startPieces,
        topClock: "2:58",
        botClock: "2:58",
        topActive: false,
        botActive: true,
        chatText: "Game #124 started.",
        movesRows: [{ nr: "1.", cells: [{ text: "e4" }, { text: "?" }] }]
    });
    assert.equal(readCcFogObservation(unfoggedMid.boardEl, { root: unfoggedMid.rootDoc }), null);
});

test("spawnObscuroWorker emits syntactically valid worker JS without template-literal regex bugs", () => {
    const prevWorker = globalThis.Worker;
    const prevBlob = globalThis.Blob;
    const prevCreate = URL.createObjectURL;
    const prevRevoke = URL.revokeObjectURL;
    let capturedSource = "";
    globalThis.Blob = class MockBlob {
        constructor(parts) {
            this.textContent = parts.map((p) => String(p)).join("");
        }
    };
    URL.createObjectURL = (blob) => {
        capturedSource = blob.textContent || "";
        return "blob:mock-obscuro-worker";
    };
    URL.revokeObjectURL = () => {};
    globalThis.Worker = class MockWorker {
        constructor() {}
        terminate() {}
    };
    try {
        const { spawnObscuroWorker } = require("../src/engines/obscuro-fow.js");
        const w = spawnObscuroWorker({
            agentUrl: "https://cdn.jsdelivr.net/gh/opowell/obscuro-chess@main/src/ObscuroAgent.js",
            fogChessUrl: "https://cdn.jsdelivr.net/gh/opowell/obscuro-chess@main/src/FogChess.js",
            exactBeliefUrl: "https://cdn.jsdelivr.net/gh/opowell/obscuro-chess@main/src/exactBelief.js",
            stockfishUrl: "__obscuro_sf_bridge__",
            cjsModules: {
                "https://cdn.jsdelivr.net/gh/opowell/obscuro-chess@main/src/ObscuroAgent.js": "/* stub */"
            }
        }, { id: "obscuro_fow" }, null);
        assert.ok(capturedSource.length > 500);
        // Must compile cleanly with zero SyntaxErrors.
        assert.doesNotThrow(() => new Function(capturedSource));
        assert.ok(capturedSource.includes('"/vendor/obscuro/"'));
        assert.ok(capturedSource.includes('"/src/stockfish.js"'));
        w.terminate();
    } finally {
        globalThis.Worker = prevWorker;
        globalThis.Blob = prevBlob;
        URL.createObjectURL = prevCreate;
        URL.revokeObjectURL = prevRevoke;
    }
});

test("toObscuroObservation adds empty own-pawn diagonals to match exactBelief visibility", () => {
    const { toObscuroObservation } = require("../src/engines/obscuro-fow.js");
    // Simulate Chess.com after 1. d4 d5: c5, d5, e5 are all fogged on Chess.com; g5, h6 are visible.
    const fogged = [];
    for (let r = 5; r <= 8; r++) {
        for (const f of ["a", "b", "c", "d", "e", "f", "g", "h"]) {
            const sq = f + r;
            if (sq !== "g5" && sq !== "h6") fogged.push(sq);
        }
    }
    const obs = toObscuroObservation({
        myColor: "w",
        activePly: 2,
        fogged,
        ownPieces: [
            { square: "d4", piece: "P", color: "w" },
            { square: "f4", piece: "B", color: "w" },
            { square: "e1", piece: "K", color: "w" }
        ],
        enemyPieces: []
    });
    assert.ok(obs.visibleSquares.includes("c5"), "must add empty left diagonal of d4 pawn");
    assert.ok(obs.visibleSquares.includes("e5"), "must add empty right diagonal of d4 pawn");
    assert.ok(!obs.visibleSquares.includes("d5"), "must NOT reveal blocked forward square d5");
    assert.ok(obs.visibleSquares.includes("g5") && obs.visibleSquares.includes("h6"));

    // Black pawn on d5 must add empty diagonals c4, e4 while keeping blocked d4 fogged.
    const bFogged = [];
    for (let r = 1; r <= 4; r++) {
        for (const f of ["a", "b", "c", "d", "e", "f", "g", "h"]) bFogged.push(f + r);
    }
    const bObs = toObscuroObservation({
        myColor: "b",
        activePly: 3,
        fogged: bFogged,
        ownPieces: [
            { square: "d5", piece: "P", color: "b" },
            { square: "e8", piece: "K", color: "b" }
        ],
        enemyPieces: []
    });
    assert.ok(bObs.visibleSquares.includes("c4"));
    assert.ok(bObs.visibleSquares.includes("e4"));
    assert.ok(!bObs.visibleSquares.includes("d4"));

    // Simulate live M12: stale ghost square e6 behind blocking d5:bp must be stripped while real rays stay intact.
    const m12Own = [
        ["a1", "R"], ["a2", "P"], ["b2", "P"], ["c1", "B"], ["c2", "P"], ["c3", "N"], ["c4", "Q"],
        ["e1", "R"], ["e4", "P"], ["f2", "P"], ["f3", "N"], ["g1", "K"], ["g2", "P"], ["h4", "P"]
    ].map(([square, piece]) => ({ square, piece, color: "w" }));
    const m12Enemy = [
        ["c7", "P"], ["d5", "P"], ["g5", "P"]
    ].map(([square, piece]) => ({ square, piece, color: "b" }));
    const m12Vis = new Set([
        "a1","b1","c1","d1","e1","f1","g1","h1",
        "a2","b2","c2","d2","e2","f2","g2","h2",
        "a3","b3","c3","d3","e3","f3","g3","h3",
        "a4","b4","c4","d4","e4","f4","g4","h4",
        "a6","b5","c5","c6","c7","d5","e5","e6","g5","h5"
    ]);
    const m12Fogged = [];
    for (let r = 1; r <= 8; r++) {
        for (const f of ["a","b","c","d","e","f","g","h"]) {
            const sq = f + r;
            if (!m12Vis.has(sq)) m12Fogged.push(sq);
        }
    }
    const m12Obs = toObscuroObservation({
        myColor: "w",
        activePly: 22,
        fogged: m12Fogged,
        ownPieces: m12Own,
        enemyPieces: m12Enemy
    });
    assert.ok(!m12Obs.visibleSquares.includes("e6"), "must strip unreachable stale ghost square e6 behind d5:bp");
    assert.ok(m12Obs.visibleSquares.includes("d5"), "must keep blocking enemy square d5");
    assert.ok(m12Obs.visibleSquares.includes("c7"), "must keep queen-ray enemy square c7");
    assert.ok(m12Obs.visibleSquares.includes("f5"), "must add empty diagonal f5 of e4 pawn");
    assert.ok(m12Obs.visibleSquares.includes("a6") && m12Obs.visibleSquares.includes("b5"));

    // Simulate live M10 mid-capture frame: ghost d4:bp overlapping d4:wb must be rejected cleanly
    // instead of overwriting board["d4"] with wb while injecting phantom "e3" visibility into exactBelief.
    const overlapObs = toObscuroObservation({
        myColor: "b",
        activePly: 19,
        fogged: ["e1", "d1", "c1"],
        ownPieces: [
            { square: "d4", piece: "P", color: "b" },
            { square: "e8", piece: "K", color: "b" }
        ],
        enemyPieces: [
            { square: "d4", piece: "B", color: "w" }
        ]
    });
    assert.equal(overlapObs, null, "toObscuroObservation must reject overlapping own+enemy capture frame");

    // Simulate live M18: e1:wk remained rendered strictly behind blocking e2:wb on Black's e8:bq file.
    // Must strip unreachable ghost enemy e1:wk from both visibleSquares and board while keeping e2:wb.
    const m18Own = [
        ["a7", "P"], ["a8", "R"], ["b6", "P"], ["c6", "P"], ["d5", "N"],
        ["d7", "N"], ["e8", "Q"], ["f7", "P"], ["g7", "B"], ["g8", "K"]
    ].map(([square, piece]) => ({ square, piece, color: "b" }));
    const m18Enemy = [
        ["d4", "P"], ["e1", "K"], ["e2", "B"]
    ].map(([square, piece]) => ({ square, piece, color: "w" }));
    const m18Vis = new Set([
        "a7","a8","b6","b8","c6","c7","c8","d7","d8","e6","e7","e8","f6","f7","f8","g6","g7","g8","h6","h7","h8",
        "b5","c5","d5","e5","b4","c3","d4","e1","e2","e3","e4","f4"
    ]);
    const m18Fogged = [];
    for (let r = 1; r <= 8; r++) {
        for (const f of ["a","b","c","d","e","f","g","h"]) {
            const sq = f + r;
            if (!m18Vis.has(sq)) m18Fogged.push(sq);
        }
    }
    const m18Obs = toObscuroObservation({
        myColor: "b",
        activePly: 35,
        fogged: m18Fogged,
        ownPieces: m18Own,
        enemyPieces: m18Enemy
    });
    assert.ok(!m18Obs.visibleSquares.includes("e1"), "must strip unreachable e1 behind e2:wb");
    assert.equal(m18Obs.board.e1, undefined, "must remove unreachable enemy e1:wk from obs.board");
    assert.ok(m18Obs.visibleSquares.includes("e2"), "must keep blocking square e2");
    assert.equal(m18Obs.board.e2?.type, "bishop", "must keep blocking enemy e2:wb");
    assert.ok(m18Obs.units.every((u) => u.position !== "e1"), "must omit stripped e1:wk from obs.units");

    // Pawn push squares occupied by an enemy piece must also be stripped to match exactBelief.js.
    const blkPawnObs = toObscuroObservation({
        myColor: "w",
        activePly: 4,
        fogged: ["a8", "b8", "c8", "d8", "e8", "f8", "g8", "h8"],
        ownPieces: [{ square: "e2", piece: "P", color: "w" }, { square: "e1", piece: "K", color: "w" }],
        enemyPieces: [{ square: "e3", piece: "P", color: "b" }]
    });
    assert.ok(!blkPawnObs.visibleSquares.includes("e3"), "blocked pawn push square e3 must not be visible");
    assert.equal(blkPawnObs.board.e3, undefined, "blocked pawn push enemy e3 must be stripped from obs.board");
});

test("readCcFogObservation rejects transient duplicate-square mid-capture frames", () => {
    const { boardEl, rootDoc } = makeBoardMock({
        flipped: true,
        fogCoords: [[0, 0]],
        pieces: [
            ["K", 6, 426, 994], // e8
            ["P", 6, 426, 426], // d4 (ghost captured Black pawn)
            ["B", 5, 426, 426]  // d4 (capturing White bishop at identical x,y)
        ],
        topClock: "2:50",
        botClock: "2:40",
        topActive: false,
        botActive: true,
        chatText: "Game #154004595 started."
    });
    assert.equal(readCcFogObservation(boardEl, { root: rootDoc }), null);
});