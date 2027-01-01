const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadWorldChessSandbox({ htmlOpts = {} } = {}) {
  const CHUNKS = ["01-core.js", "02-hooks.js", "03-i18n.js", "04-chess.js"];
  const distDir = path.resolve(__dirname, "..", "dist");
  const pieces = htmlOpts.pieces || [
    { cls: "cg-piece br", sq: 0 }, { cls: "cg-piece bn", sq: 1 }, { cls: "cg-piece bb", sq: 2 }, { cls: "cg-piece bq", sq: 3 },
    { cls: "cg-piece bk", sq: 4 }, { cls: "cg-piece bb", sq: 5 }, { cls: "cg-piece bn", sq: 6 }, { cls: "cg-piece br", sq: 7 },
    { cls: "cg-piece bp", sq: 16 }, { cls: "cg-piece bp", sq: 17 }, { cls: "cg-piece bp", sq: 18 }, { cls: "cg-piece bp", sq: 51 },
    { cls: "cg-piece bp", sq: 52 }, { cls: "cg-piece bp", sq: 21 }, { cls: "cg-piece bp", sq: 22 }, { cls: "cg-piece bp", sq: 23 },
    { cls: "cg-piece wp", sq: 96 }, { cls: "cg-piece wp", sq: 97 }, { cls: "cg-piece wp", sq: 98 }, { cls: "cg-piece wp", sq: 99 },
    { cls: "cg-piece wp", sq: 100 }, { cls: "cg-piece wp", sq: 85 }, { cls: "cg-piece wp", sq: 70 }, { cls: "cg-piece wp", sq: 87 },
    { cls: "cg-piece wr", sq: 112 }, { cls: "cg-piece wn", sq: 113 }, { cls: "cg-piece wb", sq: 114 }, { cls: "cg-piece wq", sq: 115 },
    { cls: "cg-piece wk", sq: 116 }, { cls: "cg-piece wb", sq: 117 }, { cls: "cg-piece wn", sq: 118 }, { cls: "cg-piece wr", sq: 119 }
  ];
  const moves = htmlOpts.moves || [
    { id: "move_0_table__r_5_", san: "f3", d: "M10.46 7.38" },
    { id: "move_1_table__r_5_", san: "d5", d: "M10.3 8.26" },
    { id: "move_2_table__r_5_", san: "h3", d: "M10.46 7.38" },
    { id: "move_3_table__r_5_", san: "e5", d: "M10.3 8.26" },
    { id: "move_4_table__r_5_", san: "g4", d: "M10.46 7.38" }
  ];
  const flipped = htmlOpts.flipped !== undefined ? htmlOpts.flipped : true;
  const gameOver = Boolean(htmlOpts.gameOver);
  const nextDisabled = htmlOpts.nextDisabled !== undefined ? htmlOpts.nextDisabled : true;

  const pieceEls = pieces.map((p) => ({
    className: p.cls,
    style: { display: "", visibility: "" },
    getAttribute: (k) => (k === "data-square" ? String(p.sq) : (k === "data-cg-type" ? "piece" : null))
  }));
  const rowFirst = { textContent: flipped ? "h" : "a" };
  const innerLayer = {
    style: { transform: flipped ? "rotate(180deg)" : "" },
    getAttribute: (k) => (k === "style" ? (flipped ? "transform: rotate(180deg);" : "") : null)
  };
  const boardEl = {
    className: "cg-board",
    isConnected: true,
    children: [innerLayer],
    classList: { contains: (c) => c === "cg-board" },
    getAttribute: (k) => (k === "data-cg-type" ? "board" : null),
    closest: (sel) => (sel.includes("GameLayoutDesktopRightBoard") ? null : {}),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 640 }),
    querySelector: (sel) => (sel.includes(".cg-titles .row") ? rowFirst : null),
    querySelectorAll: (sel) => (sel.includes("data-square") ? pieceEls : [])
  };
  const miniBoardEl = {
    className: "club-green",
    closest: (sel) => (sel.includes("GameLayoutDesktopRightBoard") ? {} : null)
  };
  const moveBtns = moves.map((m) => ({
    id: m.id,
    textContent: m.san,
    querySelector: (sel) => {
      if (sel.includes("GameNotationMoveNotation")) return { textContent: m.san };
      if (sel.includes("svg path")) return m.d ? { getAttribute: () => m.d } : null;
      return null;
    }
  }));
  const nextBtn = {
    disabled: nextDisabled,
    hasAttribute: (k) => k === "disabled" && nextDisabled,
    classList: { contains: () => false },
    getAttribute: () => null
  };
  const paywallEl = gameOver ? {
    textContent: "Sign up to view your full game analytics",
    getAttribute: (k) => (k === "data-component" ? "GameAnalysisPaywall" : null),
    querySelector: () => ({}),
    getBoundingClientRect: () => ({ width: 300, height: 200 })
  } : null;
  const oppTimer = { textContent: htmlOpts.oppClock || "09:50" };
  const myTimer = { textContent: htmlOpts.myClock || "09:44" };
  const hdrEl = { textContent: htmlOpts.tcHeader || "Blitz 10 min" };

  const doc = {
    readyState: "complete",
    hidden: false,
    body: { classList: { contains: () => false }, dataset: {} },
    querySelectorAll: (sel) => {
      if (sel.includes("GameLayoutCenter")) return [boardEl, miniBoardEl];
      if (sel.includes("GameNotationTable")) return moveBtns;
      if (sel.includes("GameAnalysisPaywall")) return paywallEl ? [paywallEl] : [];
      return [];
    },
    querySelector: (sel) => {
      if (sel.includes("GameLayoutCenter")) return boardEl;
      if (sel.includes("GameLayoutOpponent") && sel.includes("GamePlayerTimer")) return oppTimer;
      if (sel.includes("GameLayoutPlayer") && sel.includes("GamePlayerTimer")) return myTimer;
      if (sel.includes("GameInfoHeading")) return hdrEl;
      if (sel.includes('button[data-ix="next"]')) return nextBtn;
      return null;
    }
  };
  const ctx = {
    console,
    Math,
    Date,
    RegExp,
    Array,
    Object,
    Map,
    Set,
    JSON,
    Number,
    String,
    Boolean,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    setTimeout,
    clearTimeout,
    performance: { now: () => 1000 },
    location: { hostname: "worldchess.com", pathname: "/game/abc", href: "https://worldchess.com/game/abc" },
    navigator: { userAgent: "Mozilla/5.0" },
    document: doc,
    window: null,
    localStorage: { getItem: () => null, setItem: () => {} },
    getComputedStyle: () => ({ display: "block", visibility: "visible", opacity: "1" })
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const ch of CHUNKS) {
    const code = fs.readFileSync(path.join(distDir, ch), "utf8");
    vm.runInContext(code, ctx, { filename: ch });
  }
  return ctx.__BEST_CHESS_MODULES__;
}

test("worldchess-adapter parses 0x88 Black-perspective snapshot, excludes mini-board, replays moves, and reads clocks", () => {
  const reg = loadWorldChessSandbox({ htmlOpts: { flipped: true, gameOver: true } });
  const cfg = reg.require("core/config.js");
  const wc = reg.require("chess/worldchess-adapter.js");
  const { readRawClocks } = reg.require("analysis/clocks.js");
  const { getRawBoardFEN } = reg.require("chess/board-fen.js");

  assert.equal(cfg.isWcSite(), true);
  assert.equal(cfg.isCgSite(), false);
  assert.equal(cfg.isSupportedScriptPage(), true);
  assert.equal(cfg.getMainBoardEl().className, "cg-board");
  assert.equal(cfg.isBoardFlipped(cfg.getMainBoardEl()), true);

  const g = cfg.getActiveGame();
  assert.equal(g._isWcProxy, true);
  assert.equal(g.getPlayingAs(), 2);
  assert.equal(g.getTurn(), "b");
  assert.equal(g.isGameOver(), true);
  assert.equal(g.isPlaying(), false);
  assert.equal(getRawBoardFEN(), "rnbqkbnr/ppp2ppp/8/3pp3/6P1/5P1P/PPPPP3/RNBQKBNR b KQkq g3 0 3");

  const clk = readRawClocks(g, getRawBoardFEN());
  assert.equal(clk.wMs, 590000);
  assert.equal(clk.bMs, 584000);
  assert.equal(clk.metaIncMs, 0);
  assert.equal(wc.readWorldChessMoves().moves.length, 5);
});

test("worldchess-adapter handles White-perspective live games and icon-stripped piece notation", () => {
  const reg = loadWorldChessSandbox({
    htmlOpts: {
      flipped: false,
      gameOver: false,
      oppClock: "03:05",
      myClock: "02:58",
      tcHeader: "Blitz 3+2",
      pieces: [
        { cls: "cg-piece bk", sq: 4 }, { cls: "cg-piece br", sq: 0 }, { cls: "cg-piece br", sq: 7 },
        { cls: "cg-piece wk", sq: 116 }, { cls: "cg-piece wr", sq: 112 }, { cls: "cg-piece wr", sq: 119 },
        { cls: "cg-piece wn", sq: 85 }
      ],
      moves: [
        { id: "move_0_table__r_1_", san: "f3", d: "M20 10" }
      ]
    }
  });
  const cfg = reg.require("core/config.js");
  const wc = reg.require("chess/worldchess-adapter.js");
  const { readRawClocks } = reg.require("analysis/clocks.js");

  const g = cfg.getActiveGame();
  assert.equal(g.getPlayingAs(), 1);
  assert.equal(g.isPlaying(), true);
  assert.equal(g.isGameOver(), false);
  const clk = readRawClocks(g, g.getFEN());
  assert.equal(clk.wMs, 178000);
  assert.equal(clk.bMs, 185000);
  assert.equal(clk.metaIncMs, 2000);

  const { ChessMini } = reg.require("chess/chess-mini.js");
  const cm = new ChessMini();
  assert.equal(wc.tryPlayWorldChessMove(cm, { san: "f3", isPawnIcon: false }), true);
  assert.equal(cm.fen().split(" ")[0], "rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R");
});