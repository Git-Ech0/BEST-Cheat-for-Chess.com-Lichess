const { RT } = require("../core/runtime");
const { CONFIG } = require("../core/config");
const { state, settings } = require("../core/state");
const { loadSettings } = require("../core/storage");
const { applyStreamerMode } = require("../features/cosmetics-streamer");
const { installChessComPuzzleHooks } = require("../puzzles/solution-reader");
const { toggleAutoQueue } = require("../automation/auto-queue");
const { GameHistory } = require("../features/game-history");
const { scheduleEnforceBounds } = require("../ui/update-ui");
const { mainLoop } = require("./tick-loop");
const { installInputCapture } = require("./input-capture");
const { initLivePresence } = require("./live-presence");

let _booted = false;

function boot() {
    if (_booted) return;
    _booted = true;

    require("../hooks/install");
    installChessComPuzzleHooks();
    installInputCapture();
    initLivePresence();

    window.addEventListener("resize", scheduleEnforceBounds);
    window.visualViewport?.addEventListener("resize", scheduleEnforceBounds);
    scheduleEnforceBounds();

    window.addEventListener("pagehide", () => {
        if (settings.saveGameHistory && state.activeGameRecord && state.activeGameRecord.moves?.length > 0) {
            GameHistory.saveRecord(state.activeGameRecord);
        }
    });

    loadSettings();
    applyStreamerMode();
    if (document.body) toggleAutoQueue();
    else document.addEventListener("DOMContentLoaded", () => toggleAutoQueue(), { once: true });

    setInterval(mainLoop, CONFIG.LOOP_MS);
    try {
        const tickBlob = new Blob(
            ["let tid=null; self.onmessage=(e)=>{ if(e.data){ if(!tid) tid=setInterval(()=>postMessage(1),50); } else { if(tid){clearInterval(tid);tid=null;} } };"],
            { type: "application/javascript" }
        );
        const tickUrl = URL.createObjectURL(tickBlob);
        const tickWorker = new Worker(tickUrl);
        try { URL.revokeObjectURL(tickUrl); } catch (_) {}
        tickWorker.onmessage = () => {
            if (document.hidden) {
                if (RT.flushBgRafsFn) RT.flushBgRafsFn();
                mainLoop();
            }
        };
        const syncTickWorker = () => {
            try { tickWorker.postMessage(Boolean(document.hidden)); } catch (_) {}
        };
        document.addEventListener("visibilitychange", syncTickWorker);
        syncTickWorker();
    } catch (_) {}
}

Object.assign(exports, { boot });
