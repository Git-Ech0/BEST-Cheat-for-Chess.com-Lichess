const { state, settings } = require("../core/state.js");
const { _pageWin, isCgSite, getNormalizedPath, isLichessTrainingNoEnginePage, isMultiplayerPuzzlePage } = require("../core/config.js");
const { _lichessSolStore } = require("../hooks/lichess-puzzles.js");
const { parseClockStrMs } = require("../analysis/clocks.js");
const { ingestLichessPuzzlePayload } = require("./solution-reader.js");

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
