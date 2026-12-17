const test = require("node:test");
const assert = require("node:assert/strict");
const { ChessMini } = require("../src/chess/chess-mini");
const { sanitizeFEN, fenToBoard64, detectMoveBetweenFens, isAttackedBy } = require("../src/chess/board-fen");

const toUci = (m) => m.from + m.to + (m.promotion || "");

test("ChessMini loads starting position and generates 20 legal opening moves", () => {
  const cm = new ChessMini();
  assert.equal(cm.turn, "w");
  const moves = cm.genLegalMoves().map(toUci);
  assert.equal(moves.length, 20);
  assert.ok(moves.includes("e2e4"));
  assert.ok(moves.includes("g1f3"));
});

test("ChessMini handles castling, en passant, promotion, SAN, and checkmate", () => {
  // Fool's mate
  const cm = new ChessMini();
  assert.ok(cm.moveUCI("f2f3"));
  assert.ok(cm.moveUCI("e7e5"));
  assert.ok(cm.moveUCI("g2g4"));
  assert.equal(cm.uciToSAN("d8h4"), "Qh4#");
  assert.ok(cm.moveUCI("d8h4"));
  assert.equal(cm.genLegalMoves().length, 0);
  const wKingIdx = cm.b.indexOf("K");
  assert.equal(isAttackedBy(cm.b, wKingIdx, false), true);

  // Castling availability & execution
  const castlePos = new ChessMini("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
  const castleMoves = castlePos.genLegalMoves().map(toUci);
  assert.ok(castleMoves.includes("e1g1"));
  assert.ok(castleMoves.includes("e1c1"));
  assert.equal(castlePos.uciToSAN("e1g1"), "O-O");
  assert.ok(castlePos.moveUCI("e1g1"));
  assert.equal(castlePos.fen().split(" ")[0], "r3k2r/8/8/8/8/8/8/R4RK1");

  // En passant
  const epPos = new ChessMini("rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3");
  const epMoves = epPos.genLegalMoves().map(toUci);
  assert.ok(epMoves.includes("e5d6"));
  assert.ok(epPos.moveUCI("e5d6"));
  assert.equal(epPos.b[3 * 8 + 3], ".");

  // Pawn promotion
  const promoPos = new ChessMini("7k/P7/8/8/8/8/8/7K w - - 0 1");
  const promoMoves = promoPos.genLegalMoves().map(toUci).filter((u) => u.startsWith("a7a8"));
  assert.equal(promoMoves.length, 4);
  assert.ok(promoPos.moveUCI("a7a8q"));
  assert.equal(promoPos.b[0], "Q");
});

test("sanitizeFEN, fenToBoard64, detectMoveBetweenFens, and isAttackedBy work accurately", () => {
  const start = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const afterE4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";
  assert.equal(sanitizeFEN("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR"), start);
  const b64 = fenToBoard64(afterE4);
  assert.equal(b64.length, 64);
  assert.equal(b64[4 * 8 + 4], "P");
  assert.equal(isAttackedBy(b64, 3 * 8 + 3, true), true);

  const mv = detectMoveBetweenFens(start, afterE4);
  assert.ok(mv);
  assert.equal(mv.uci, "e2e4");
});
