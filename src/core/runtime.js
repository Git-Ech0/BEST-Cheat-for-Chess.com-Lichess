// Shared mutable runtime state inside the isolated userscript sandbox.
const root = typeof globalThis !== "undefined" ? globalThis : window;

const RT = (root.__BEST_CHESS_RT__ = root.__BEST_CHESS_RT__ || {
    syntheticActive: false,
    flushBgRafsFn: null,
    sfUiMount: null,
    sfUiRoot: null,
    engineInitTimer: null,
    ingestLichessPuzzlePayload: null,
    hookCcWsInstance: null,
    lichessSolStore: {
        pendingPayloads: [],
        stepsById: {},
        byBoard: {},
        fetchedIds: new Set(),
        inflightCount: 0,
        grabInit: null
    },
    cgCache: {
        initData: undefined,
        pathAtLoad: typeof location !== "undefined" ? location.pathname : "",
        lastHref: "",
        lastInitScanAt: 0,
        lastDomMovesSig: "",
        timeline: [],
        startFen: "",
        viewedPly: 0,
        latestPly: 0,
        playedMoves: 0,
        lastPlyCount: 0,
        playingColor: null,
        gameOver: false,
        lastSyncAt: 0
    }
});

Object.assign(exports, { RT });
