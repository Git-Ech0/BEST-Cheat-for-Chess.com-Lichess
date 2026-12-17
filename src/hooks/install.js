const { installWsHooks } = require("./ws-capture");
const { installSyntheticTrustHook } = require("./synthetic-trust");
const { installLichessPuzzleHooks } = require("./lichess-puzzles");

installWsHooks();
installSyntheticTrustHook();
installLichessPuzzleHooks();
