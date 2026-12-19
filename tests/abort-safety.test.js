const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const src = fs.readFileSync(path.join(__dirname, "../src/automation/game-transitions.js"), "utf8");
const checkSrc = src.slice(src.indexOf("function checkAutoAbortLowGames"), src.indexOf("\nfunction checkAutoDraw"));
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
function setup(enabled = true) {
    const settings = { autoAbortLowGames: enabled };
    const state = { _gameSessionSeq: 1, lastSeenFEN: START, playingAs: 1 };
    const location = { pathname: "/game/live/1" };
    const requests = [];
    let aborts = 0;
    const game = { abort() { aborts++; } };
    const document = { querySelector(selector) { return selector.includes("username") ? { textContent: "example" } : null; }, querySelectorAll() { return []; } };
    const check = new Function("settings", "state", "location", "document", "gmRequest", "isPuzzlePage", "isMultiplayerMode", "isLiveGameActive", "isCgSite", "_wsState", checkSrc + "\nreturn checkAutoAbortLowGames;")(settings, state, location, document, o => requests.push(o), () => false, () => true, () => true, () => false, {});
    const run = () => check(game, START);
    const respond = (index, data) => requests[index].onload({status: 200, responseText: JSON.stringify(data)});
    const stats = { chess_rapid: { record: { win: 1, loss: 1, draw: 0 } } };
    return { settings, state, location, requests, run, respond, stats, get aborts() { return aborts; } };
}
test("disabled and non-boolean settings never initiate account checks", () => {
    for (const enabled of [false, "false", 1, null]) {
        const h = setup(enabled);
        h.run();
        assert.equal(h.requests.length, 0);
        assert.equal(h.aborts, 0);
    }
});
test("turning off the setting invalidates an outstanding response", () => {
    const h = setup(); h.run(); h.settings.autoAbortLowGames = false;
    h.respond(0, h.stats);
    assert.equal(h.aborts, 0);
});
test("a stale response cannot abort a different game or an advanced position", () => {
    for (const change of [h => h.location.pathname = "/game/live/2", h => h.state._gameSessionSeq++, h => h.state.lastSeenFEN = START.replace("0 1", "0 2"), h => h.state.isBrowsingHistory = true]) {
        const h = setup(); h.run(); change(h); h.respond(0, h.stats);
        assert.equal(h.aborts, 0);
    }
});
test("missing and malformed account records do not trigger aborts", () => {
    for (const stats of [{}, {chess_rapid:{record:{}}}, {chess_rapid:{record:{win:"1",loss:0,draw:0}}}]) {
        const h = setup(); h.run(); h.respond(0, stats); h.respond(1, {joined:0});
        assert.equal(h.aborts, 0);
    }
});
