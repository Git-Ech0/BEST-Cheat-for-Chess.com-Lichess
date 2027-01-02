const { RT } = require("../core/runtime.js");
const { getEngineById } = require("../engines/registry.js");
const { state, DEFAULT_SETTINGS, settings } = require("../core/state.js");
const { hexToRgb, rgbToHsl } = require("../core/colors.js");
const { CONFIG, isWcSite, isPuzzlePage, isMultiplayerMode, isSupportedScriptPage, unwrapBoardEl, getActiveGame } = require("../core/config.js");
const { readGmOrLs, getSiteKey, SITE_ONLY_KEYS, gmSave, saveSetting, saveModelSetting, MODEL_ONLY_KEYS } = require("../core/storage.js");
const { getCgDomMoves, isCgGameOver } = require("../chess/chessground-adapter.js");
const { applyStreamerMode, applyCosmetics } = require("../features/cosmetics-streamer.js");
const { PieceMods, BoardMods, MouseMods } = require("../features/studio-mods.js");
const { MusicPlayer } = require("../features/music-player.js");
const { GameHistory } = require("../features/game-history.js");
const { MoveAudio } = require("../features/move-audio.js");
const { OpeningBook } = require("../chess/openings-book.js");
const { PlayerOpeningBook } = require("../chess/player-openings.js");
const { Visuals, isLiveGameActive } = require("../visuals/visual-manager.js");
const { SimCursor } = require("../visuals/sim-cursor.js");
const { PromoVisual } = require("../visuals/grade-promo-visuals.js");
const { DefenseVisual } = require("../visuals/tactical-overlays.js");
const { PV, resetGradeTally, MultiBest } = require("../visuals/pv-multibest.js");
const { GhostBoard } = require("../visuals/ghost-board.js");
const { EvalBar } = require("../visuals/eval-bar.js");
const { sendEngineInitCommands } = require("../engines/engine-core.js");
const { destroyGraderEngine, initGraderEngine } = require("../engines/grader.js");
const { formatMoveResult, formatLiveResult } = require("../analysis/dispatch.js");
const { cancelHoverMove } = require("./hover-premove.js");
const { cancelOppTurnPrecompute } = require("./precompute.js");
const applyTheme = (...args) => require("../ui/theme.js").applyTheme(...args);
const applyMenuPosition = (...args) => require("../ui/theme.js").applyMenuPosition(...args);
const triggerStartupAnimation = (...args) => require("../ui/theme.js").triggerStartupAnimation(...args);
const getSiteDefaults = (...args) => require("../ui/theme.js").getSiteDefaults(...args);
const applyTallyPositionAndSize = (...args) => require("../ui/theme.js").applyTallyPositionAndSize(...args);
// lazy ref for PANEL_LAYOUT_DEFAULTS from ../ui/theme.js
const syncAllUI = (...args) => require("../ui/update-ui.js").syncAllUI(...args);
const updateUI = (...args) => require("../ui/update-ui.js").updateUI(...args);
const { tt, applyLanguage } = require("../i18n/index.js");
const createUI = (...args) => require("../ui/create-ui.js").createUI(...args);

function isAutoQueueBtnReady(el) {
    if (!el || !el.isConnected) return false;
    if (el.disabled || el.getAttribute("aria-disabled") === "true" || el.dataset?.disabled === "true" || el.dataset?.loading === "true") return false;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
}

function shouldDeclineRematch(chanceVal, randFn = Math.random) {
    const raw = (chanceVal !== undefined && chanceVal !== null) ? Number(chanceVal) : Number(settings.autoRematchDeclineChance);
    const pct = Number.isFinite(raw) ? Math.min(100, Math.max(0, raw)) : 0;
    if (pct <= 0) return false;
    if (pct >= 100) return true;
    return (randFn() * 100) < pct;
}

function decideRematchDecline(scopeKey) {
    if (state._rematchDecisionKey !== scopeKey) {
        state._rematchDecisionKey = scopeKey;
        state._rematchShouldDecline = shouldDeclineRematch();
    }
    return Boolean(state._rematchShouldDecline);
}

function aqLogNorm(medianMs, sigma = 0.28, randFn = Math.random) {
    const u1 = Math.max(1e-6, randFn());
    const u2 = randFn();
    const z = Math.max(-1.8, Math.min(2.1, Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)));
    return medianMs * Math.exp(z * sigma);
}

function fmtQueueDelayShort(ms) {
    const sec = Math.max(0, ms / 1000);
    if (sec >= 60) {
        const m = Math.floor(sec / 60);
        const s = Math.round(sec % 60);
        return s > 0 ? `${m}m ${s}s` : `${m}m`;
    }
    return `${sec.toFixed(1)}s`;
}

function parseTcTotalSec(tcStr) {
    if (!tcStr || typeof tcStr !== "string") return null;
    const m = tcStr.match(/(\d+(?:\.\d+)?)\s*\+\s*(\d+(?:\.\d+)?)/);
    if (!m) {
        const single = tcStr.match(/(\d+)\s*(?:min|m)\b/i);
        return single ? parseInt(single[1], 10) * 60 : null;
    }
    const base = parseFloat(m[1]);
    const inc = parseFloat(m[2]);
    if (!Number.isFinite(base) || !Number.isFinite(inc)) return null;
    // Lichess/Chess.com headers can be minutes+sec (3+2) or seconds+sec (180+2).
    const baseSec = base >= 15 && base % 1 === 0 && base >= 60 ? base : base * 60;
    return baseSec + inc * 40;
}

function gatherRecentQueueContext(overrides = {}) {
    const rec = overrides.record !== undefined ? overrides.record : (state.activeGameRecord || null);
    const cached = Array.isArray(overrides.history)
        ? overrides.history
        : (typeof GameHistory !== "undefined" && Array.isArray(GameHistory._cachedList) ? GameHistory._cachedList : []);
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const dayMs = startOfDay.getTime();
    const recent = cached
        .filter((g) => g && g.userOutcome && g.userOutcome !== "unfinished" && ((g.endedAt || g.startedAt || 0) >= dayMs))
        .slice()
        .sort((a, b) => (a.endedAt || a.startedAt || 0) - (b.endedAt || b.startedAt || 0));

    let outcome = overrides.outcome || rec?.userOutcome || null;
    if (!outcome || outcome === "unfinished") {
        const lastHist = recent[recent.length - 1];
        if (lastHist && ((Date.now() - (lastHist.endedAt || lastHist.startedAt || 0)) < 120000)) {
            outcome = lastHist.userOutcome;
        }
    }
    if (!outcome || outcome === "unfinished") outcome = "unknown";

    // Build chronological outcome stream ensuring current game outcome is counted once.
    const outcomes = recent.map((g) => g.userOutcome);
    if (outcome !== "unknown" && (!recent.length || (rec && recent[recent.length - 1].id !== rec.id))) {
        outcomes.push(outcome);
    }

    let winStreak = 0, lossStreak = 0, drawStreak = 0;
    if (Number.isFinite(overrides.winStreak)) {
        winStreak = Math.max(0, overrides.winStreak);
    } else {
        for (let i = outcomes.length - 1; i >= 0 && outcomes[i] === "win"; i--) winStreak++;
    }
    if (Number.isFinite(overrides.lossStreak)) {
        lossStreak = Math.max(0, overrides.lossStreak);
    } else {
        for (let i = outcomes.length - 1; i >= 0 && outcomes[i] === "loss"; i--) lossStreak++;
    }
    if (Number.isFinite(overrides.drawStreak)) {
        drawStreak = Math.max(0, overrides.drawStreak);
    } else {
        for (let i = outcomes.length - 1; i >= 0 && outcomes[i] === "draw"; i--) drawStreak++;
    }

    const moves = Array.isArray(rec?.moves) ? rec.moves : [];
    const plies = Number.isFinite(overrides.plies)
        ? overrides.plies
        : (moves.length || state.ccTimeline?.length || 0);
    const durationSec = Number.isFinite(overrides.durationSec)
        ? overrides.durationSec
        : (rec?.startedAt && rec?.endedAt ? Math.max(0, (rec.endedAt - rec.startedAt) / 1000) : 0);
    const termination = String(overrides.termination ?? rec?.termination ?? "").toLowerCase();
    const ratingDelta = (overrides.ratingDelta !== undefined)
        ? overrides.ratingDelta
        : (typeof rec?.ratingDelta === "number" ? rec.ratingDelta : null);
    const tcTotalSec = Number.isFinite(overrides.tcTotalSec)
        ? overrides.tcTotalSec
        : parseTcTotalSec(rec?.timeControl || "");
    const lastClockMs = Number.isFinite(overrides.lastClockMs)
        ? overrides.lastClockMs
        : (() => {
            const clk = state._lastValidClocks;
            if (!clk) return null;
            return state.playingAs === 2 ? clk.bMs : clk.wMs;
        })();
    const thrownGame = overrides.thrownGame !== undefined
        ? Boolean(overrides.thrownGame)
        : Boolean(
            outcome === "loss" && (
                (state.sustainedWinPeakCp || 0) >= 180 ||
                (plies >= 12 && (plies - (state.lastAdvantageLossShockPly ?? -99)) <= 18)
            )
        );
    const gamesToday = Number.isFinite(overrides.gamesToday)
        ? overrides.gamesToday
        : Math.max(outcomes.length, state.autoQueuePlayedCount || 0);
    const isPzBattle = overrides.isPuzzle !== undefined ? Boolean(overrides.isPuzzle) : isPuzzlePage();

    return {
        outcome,
        winStreak,
        lossStreak,
        drawStreak,
        plies,
        durationSec,
        termination,
        ratingDelta,
        tcTotalSec,
        lastClockMs,
        thrownGame,
        gamesToday,
        isPzBattle
    };
}

function computeHumanQueueDelay(ctxInput = {}, randFn = Math.random) {
    const ctx = gatherRecentQueueContext(ctxInput);
    const tcSec = ctx.tcTotalSec;
    const tcScale = ctx.isPzBattle
        ? 0.58
        : (tcSec === null ? 1.0 : (tcSec <= 110 ? 0.62 : (tcSec <= 380 ? 1.0 : 1.45)));
    const isShortGame = ctx.plies > 0 && ctx.plies <= 10;
    const isLongGrind = ctx.plies >= 74 || ctx.durationSec >= 300;
    const wasScramble = ctx.lastClockMs !== null && ctx.lastClockMs <= 14000;
    const wasFlagged = /time|flag/.test(ctx.termination);
    const bigUpset = ctx.outcome === "win" && ctx.ratingDelta !== null && ctx.ratingDelta >= 12;
    const bigDrop = ctx.outcome === "loss" && ctx.ratingDelta !== null && ctx.ratingDelta <= -12;
    const gamesSinceBreak = Math.max(0, ctx.gamesToday - (state._aqLastBreakGameIdx || 0));
    const fatigueScore = Math.min(1, Math.max(0, (ctx.gamesToday - 5) * 0.055));
    const fatigueMult = 1 + fatigueScore * 0.42;

    let medianMs = 5200;
    let tag = "NEXT";
    let tiltScore = 0;

    if (ctx.isPzBattle) {
        if (ctx.lossStreak >= 3) { medianMs = 19000; tag = "TILT-BREAK"; tiltScore = 0.8; }
        else if (ctx.lossStreak === 2) { medianMs = 9500; tag = "TILT-RESET"; tiltScore = 0.5; }
        else if (ctx.outcome === "loss") { medianMs = 5200; tag = "LOSS-COOL"; tiltScore = 0.25; }
        else if (ctx.winStreak >= 2) { medianMs = 2600; tag = "HOT-STREAK"; }
        else { medianMs = 3400; tag = "NEXT"; }
    } else if (isShortGame || /abort/.test(ctx.termination)) {
        medianMs = 2400;
        tag = "INSTANT-RE";
    } else if (ctx.lossStreak >= 4) {
        medianMs = 165000 + Math.min(90000, (ctx.lossStreak - 4) * 32000);
        tag = "DEEP-RESET";
        tiltScore = 1.0;
    } else if (ctx.lossStreak === 3) {
        medianMs = ctx.thrownGame ? 115000 : 88000;
        tag = "TILT-BREAK";
        tiltScore = 0.82;
    } else if (ctx.lossStreak === 2) {
        // Real players occasionally mash New Game once in frustration before cooling down.
        if (randFn() < 0.14 && !ctx.thrownGame) {
            medianMs = 2300;
            tag = "TILT-RAGE";
            tiltScore = 0.65;
        } else {
            medianMs = ctx.thrownGame ? 46000 : 34000;
            tag = "TILT-RESET";
            tiltScore = 0.58;
        }
    } else if (ctx.outcome === "loss") {
        tiltScore = ctx.thrownGame ? 0.45 : (wasFlagged || bigDrop ? 0.34 : 0.22);
        if (ctx.thrownGame) {
            medianMs = 29000;
            tag = "THROW-STING";
        } else if (isLongGrind || wasFlagged || wasScramble || bigDrop) {
            medianMs = 19500;
            tag = "TOUGH-LOSS";
        } else {
            medianMs = 12500;
            tag = "LOSS-COOL";
        }
    } else if (ctx.outcome === "draw") {
        medianMs = (isLongGrind || wasScramble) ? 16500 : (ctx.drawStreak >= 2 ? 12000 : 7800);
        tag = isLongGrind ? "EXHALE" : "DRAW-PAUSE";
    } else if (ctx.winStreak >= 3) {
        medianMs = (isLongGrind || bigUpset) ? 6800 : 3100;
        tag = "HOT-STREAK";
    } else if (ctx.winStreak === 2) {
        medianMs = (isLongGrind || bigUpset) ? 8400 : 3900;
        tag = "MOMENTUM";
    } else if (ctx.outcome === "win") {
        if (isLongGrind || wasScramble || bigUpset) {
            medianMs = 13500;
            tag = "EXHALE";
        } else {
            medianMs = 5600;
            tag = "WIN-NEXT";
        }
    }

    let rawMs = aqLogNorm(medianMs, tag === "TILT-RAGE" ? 0.22 : 0.34, randFn) * tcScale * fatigueMult;

    // Occasional post-game review glance (skip on instant aborts, rage requeue, or puzzle battles)
    const isLongBreakTag = tag === "DEEP-RESET" || tag === "TILT-BREAK" || tag === "TILT-RESET" || tag === "STRETCH-BRK";
    if (!ctx.isPzBattle && !isShortGame && !isLongBreakTag && tag !== "TILT-RAGE" && ctx.plies >= 28 && randFn() < 0.18) {
        rawMs += aqLogNorm(14500, 0.32, randFn) * Math.min(1.3, tcScale);
        tag = "REVIEW-GLANCE";
    }

    // Natural session stretch / hydration break every ~7-11 games (jittered threshold)
    if (!state._aqNextBreakAt) {
        state._aqNextBreakAt = 7 + Math.floor(randFn() * 5);
    }
    if (!ctx.isPzBattle && !isLongBreakTag && gamesSinceBreak >= state._aqNextBreakAt && ctx.outcome !== "unknown") {
        rawMs = Math.max(rawMs, aqLogNorm(76000, 0.30, randFn) * Math.min(1.25, Math.max(0.75, tcScale)));
        tag = "STRETCH-BRK";
        if (ctxInput.commitBreak !== false) {
            state._aqLastBreakGameIdx = ctx.gamesToday;
            state._aqNextBreakAt = 7 + Math.floor(randFn() * 5);
        }
    }

    const minMs = ctx.isPzBattle ? 1500 : 1200;
    const maxMs = ctx.isPzBattle ? 45000 : 300000;
    const delayMs = Math.round(Math.min(maxMs, Math.max(minMs, rawMs)));
    return { delayMs, tag, tiltScore, fatigueScore, formatted: fmtQueueDelayShort(delayMs) };
}

function getAutoQueueDelayMs(gameKey = "") {
    if (settings.autoQueueHumanDelay) {
        if (gameKey && state._lastAqHumanKey === gameKey && state._lastAqHumanPlan?.delayMs) {
            return state._lastAqHumanPlan.delayMs;
        }
        const plan = computeHumanQueueDelay({ commitBreak: true });
        state._lastAqHumanKey = gameKey || "";
        state._lastAqHumanPlan = plan;
        updateAutoQueueProgressUI();
        return plan.delayMs;
    }
    const rawMin = parseFloat(settings.autoQueueMinDelay);
    const rawMax = parseFloat(settings.autoQueueMaxDelay);
    const def = Math.max(0.5, parseFloat(settings.autoQueueDelay) || 2);
    const minS = Math.min(180, Math.max(0.5, Number.isNaN(rawMin) ? def : rawMin));
    const maxS = Math.min(180, Math.max(minS, Number.isNaN(rawMax) ? minS : rawMax));
    return Math.round((minS + Math.random() * (maxS - minS)) * 1000);
}

function setAutoQueuePlayedCount(cnt) {
    state.autoQueuePlayedCount = Math.max(0, parseInt(cnt, 10) || 0);
    gmSave("bot_autoQueuePlayedCount", state.autoQueuePlayedCount);
    updateAutoQueueProgressUI();
}

function updateAutoQueueProgressUI() {
    const sh = state.shadow;
    if (!sh) return;
    const maxG = Math.max(0, parseInt(settings.autoQueueMaxGames, 10) || 0);
    const cnt = state.autoQueuePlayedCount || 0;
    const txt = `${cnt} / ${maxG > 0 ? maxG : "∞"}`;
    const el1 = sh.getElementById("lblQueueProgress");
    const el2 = sh.getElementById("lblPzQueueProgress");
    if (el1) el1.textContent = txt;
    if (el2) el2.textContent = txt;
    const hOn = Boolean(settings.autoQueueHumanDelay);
    const plan = state._lastAqHumanPlan;
    const hTxt = plan?.formatted ? `Next: ${plan.formatted} [${plan.tag}]` : tt("aqHumanReady", "Adaptive delay active");
    for (const id of ["lblQueueHumanStatus", "lblPzQueueHumanStatus"]) {
        const el = sh.getElementById(id);
        if (!el) continue;
        el.style.display = hOn ? "block" : "none";
        if (hOn && el.textContent !== hTxt) el.textContent = hTxt;
    }
}

function stopAutoQueueLimitReached() {
    saveSetting("autoQueue", false);
    setAutoQueuePlayedCount(0);
    gmSave("bot_pendingRematchPath", "");
    state._pendingRematchGameKey = null;
    SimCursor.abortUiClick();
    if (state.queueTimeout) { clearTimeout(state.queueTimeout); state.queueTimeout = null; }
    if (state._rematchReqTimeout) { clearTimeout(state._rematchReqTimeout); state._rematchReqTimeout = null; }
    if (state._rematchAccTimeout) { clearTimeout(state._rematchAccTimeout); state._rematchAccTimeout = null; }
    if (state.newGameObserver) { state.newGameObserver.disconnect(); state.newGameObserver = null; }
    if (state.ui?.chkQueue) state.ui.chkQueue.checked = false;
    if (state.ui?.chkPzQueue) state.ui.chkPzQueue.checked = false;
    updateAutoQueueProgressUI();
    updateUI();
}

const AQ_RM_WORD_RE = /\b(rematch|revancha|revanche|реванш|rövanş|rövans|rivincita|rewanż|再戦|재대결|再来一局|إعادة)\b/i;
const AQ_RM_ACCEPT_RE = /(accept.*rematch|rematch.*offer|aceptar.*revancha|accepter.*revanche|revancha.*ofrecida|revanche.*angeboten|принять.*реванш|rövanş.*kabul|接受再战)/i;
const AQ_RM_DECLINE_RE = /decline|reject|rechazar|refuser|ablehnen|recusar|отклон|reddet/i;
const AQ_RM_EXCL_RE = /decline|cancel|cancelar|annuler|abbrechen|отмена|отменить|отклон|iptal|recusar|rechazar|refuser|ablehnen|reddet|review/i;
const AQ_NEW_GAME_RE = /(\bnew\b|play again|\bnext\s+(?:arena\s+game|tournament\s+game|arena|opponent|game)\b|\bnuev[oa]s?\b|\bnouve(?:au|lle)s?\b|\bneu(?:e|es|en|er)?\b|\bnov[oa]s?\b|\bnuov[oaie]\b|\bnieuwe?\b|\bnow[ayei]\b|новая|новый|новую|нове|нова|\byeni\b|\bny(?:tt|a|e)?\b|\bnov[áýé]\b|\bnou[ăa]?\b|\búj\b|\buusi\b|\bbaru\b|\bmới\b|新对局|新一局|新游戏|^新\s*\d|新しい|新規|새\s*게임|새\s*대국|جديد|جديدة|नया|नई)/i;
const AQ_EXCL_BTN_RE = /(rematch|revancha|revanche|реванш|rövanş|rövans|rivincita|rewanż|再戦|재대결|再来一局|إعادة|review|revisión|révision|überprüfung|revisão|обзор|inceleme|analy|share|compartir|partager|teilen|partilhar|поделиться|paylaş|close|cerrar|fermer|schließen|fechar|cancel|cancelar|annuler|abbrechen|отмена|iptal|resign|abort|draw|\bnews\b|\bbot\b|\bcoach\b|\blesson|\bpuzzle|\barchive|\bsetting)/i;

function checkAutoQueue() {
    if (!settings.autoQueue || !isMultiplayerMode()) return;
    const maxGames = Math.max(0, parseInt(settings.autoQueueMaxGames, 10) || 0);
    const isPz = isPuzzlePage();
    const isLiveHost = location.hostname.includes("lichess.org");
    const isWcHost = !isLiveHost && isWcSite();

    if (isLiveHost && !isPz) {
        const pendingRmPath = String(readGmOrLs("bot_pendingRematchPath", "") || "");
        if (pendingRmPath && location.pathname !== pendingRmPath) {
            if (location.pathname === "/") {
                gmSave("bot_pendingRematchPath", "");
            } else if (isLiveGameActive()) {
                gmSave("bot_pendingRematchPath", "");
                setAutoQueuePlayedCount((state.autoQueuePlayedCount || 0) + 1);
                if (maxGames > 0 && state.autoQueuePlayedCount >= maxGames) {
                    stopAutoQueueLimitReached();
                    return;
                }
            }
        }
    }

    if (state._pendingRematchGameKey) {
        const curGameKeyNow = isLiveHost
            ? location.pathname
            : `${location.pathname}|${state._gameSessionSeq || 0}`;
        const curEnded = isLiveHost
            ? (isPz ? Boolean(document.querySelector(".puzzle__feedback.win, .puzzle__feedback.loss, .puzzle__feedback.after, .storm--end, .storm--post, .racer--post, .racer__post, .racer__results")) : isCgGameOver(getCgDomMoves().hasResult))
            : (isWcHost
                ? Boolean(require("../chess/worldchess-adapter.js").isWorldChessGameOver())
                : Boolean(document.querySelector('.game-result-component, .game-over-modal-content, .daily-game-footer-game-over, [class*="game-over-modal"], [class*="game-over-dialog"], [class*="game-result-"]') || getActiveGame()?.isGameOver?.()));
        if (!curEnded && curGameKeyNow !== state._pendingRematchGameKey && isLiveGameActive()) {
            state._pendingRematchGameKey = null;
            gmSave("bot_pendingRematchPath", "");
            setAutoQueuePlayedCount((state.autoQueuePlayedCount || 0) + 1);
            if (maxGames > 0 && state.autoQueuePlayedCount >= maxGames) {
                stopAutoQueueLimitReached();
                return;
            }
        }
    }

    if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) {
        stopAutoQueueLimitReached();
        return;
    }

    const recordQueuedMatch = () => {
        setAutoQueuePlayedCount((state.autoQueuePlayedCount || 0) + 1);
        if (maxGames > 0 && state.autoQueuePlayedCount >= maxGames) {
            stopAutoQueueLimitReached();
        }
    };

    if (isLiveHost) {
        if (isPz) {
            if (state.queueTimeout) return;
            const stormApp = document.querySelector(".storm-app, .storm");
            const stormEnded = Boolean(stormApp && !stormApp.classList.contains("storm--play"));
            const pzEnded = Boolean(stormEnded || document.querySelector(".puzzle__feedback.win, .puzzle__feedback.loss, .puzzle__feedback.after, .storm--end, .storm--post, .racer--post, .racer__post, .racer__results"));
            if (!pzEnded) return;
            const findCgPzBtn = () => Array.from(document.querySelectorAll(".puzzle__feedback a, .puzzle__feedback button, .puzzle__controls button, .storm--end a, .storm--end button, .storm--post a, .storm--post button, .storm a.button, .storm button, .racer--post a, .racer--post button, .racer__post a, .racer__post button, .racer__results a, .racer__results button, .racer a.button, .racer button"))
                .find(el => isAutoQueueBtnReady(el) && (/continue|next|play again|new racer|new race|new run|rematch|retry|again|weiter|suivant|siguiente|próximo|далее|дальше|ещё|еще|再来|下一|devam|sonraki|التالي/i.test(el.textContent) || (stormEnded && (el.classList.contains("puz-side__control__reload") || el.matches('a[href^="/storm"]'))) || el.matches('.racer__post a.button, .racer--post a.button, a[href^="/racer"]')) && !/skip|hint|solution/i.test(el.textContent));
            const sig = `${location.pathname}|${state.lastSeenFEN}`;
            if (state._lastAutoQueuedSig === sig || !findCgPzBtn()) return;
            const qDelayMs = getAutoQueueDelayMs(sig);
            state.queueTimeout = setTimeout(() => {
                state.queueTimeout = null;
                if (!settings.autoQueue || !isMultiplayerMode()) return;
                if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
                const liveBtn = findCgPzBtn();
                if (liveBtn) {
                    state._lastAutoQueuedSig = sig;
                    liveBtn.click();
                    recordQueuedMatch();
                }
            }, qDelayMs);
            return;
        }

        const pathKey = location.pathname;
        const rmDelayMs = Math.min(60, Math.max(0.3, parseFloat(settings.autoRematchDelay) || 1.5)) * 1000;
        const effQDelayMs = (() => {
            const d = getAutoQueueDelayMs(pathKey);
            return settings.autoRematch ? Math.max(d, rmDelayMs + 800) : d;
        })();
        if (settings.autoRematch && state._lastAutoQueuedPath !== pathKey) {
            const rmMode = settings.autoRematchMode || "accept";
            const findCgRematchBtn = () => Array.from(document.querySelectorAll(".rcontrols .follow-up button.rematch, .rcontrols button.rematch")).find(el => isAutoQueueBtnReady(el) && !el.classList.contains("disabled"));
            const findCgDeclineBtn = () => Array.from(document.querySelectorAll(".rcontrols .rematch-decline, .rcontrols .follow-up .rematch-decline")).find(isAutoQueueBtnReady);
            const hasCgOffer = () => Boolean(document.querySelector(".rcontrols .rematch-decline, .rcontrols button.rematch.glowing, .rcontrols .follow-up .rematch.glowing, .rcontrols .rematch-offer"));

            if ((rmMode === "accept" || rmMode === "both") && hasCgOffer() && !state._rematchAccTimeout && state._rematchAcceptedKey !== pathKey) {
                const declineNow = decideRematchDecline(pathKey);
                const targetBtn = declineNow ? findCgDeclineBtn() : findCgRematchBtn();
                if (targetBtn || declineNow) {
                    state._rematchAccTimeout = setTimeout(() => {
                        state._rematchAccTimeout = null;
                        if (location.pathname !== pathKey || !settings.autoQueue || !settings.autoRematch || !isMultiplayerMode()) return;
                        if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
                        if (state._rematchAcceptedKey === pathKey) return;
                        if (declineNow) {
                            const liveDec = findCgDeclineBtn();
                            if (liveDec) {
                                state._rematchAcceptedKey = pathKey;
                                SimCursor.clickElement(liveDec, {
                                    tag: "rematch_decline",
                                    canClick: () => location.pathname === pathKey && settings.autoQueue && settings.autoRematch && isMultiplayerMode(),
                                    onDone: () => {
                                        state._pendingRematchGameKey = null;
                                        gmSave("bot_pendingRematchPath", "");
                                    },
                                    onCancel: () => {
                                        if (state._rematchAcceptedKey === pathKey) state._rematchAcceptedKey = null;
                                    }
                                });
                            }
                            return;
                        }
                        const liveRm = findCgRematchBtn();
                        if (liveRm) {
                            state._rematchAcceptedKey = pathKey;
                            if (state.queueTimeout) { clearTimeout(state.queueTimeout); state.queueTimeout = null; }
                            SimCursor.clickElement(liveRm, {
                                tag: "rematch_accept",
                                canClick: () => location.pathname === pathKey && settings.autoQueue && settings.autoRematch && isMultiplayerMode() && !(maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames),
                                onDone: () => {
                                    state._pendingRematchGameKey = null;
                                    gmSave("bot_pendingRematchPath", "");
                                    recordQueuedMatch();
                                },
                                onCancel: () => {
                                    if (state._rematchAcceptedKey === pathKey) state._rematchAcceptedKey = null;
                                }
                            });
                        }
                    }, rmDelayMs);
                }
            }
            if ((rmMode === "request" || rmMode === "both") && !hasCgOffer() && !state._rematchReqTimeout && state._rematchRequestedKey !== pathKey) {
                const rmBtn = findCgRematchBtn();
                if (rmBtn) {
                    state._rematchReqTimeout = setTimeout(() => {
                        state._rematchReqTimeout = null;
                        if (location.pathname !== pathKey || !settings.autoQueue || !settings.autoRematch || !isMultiplayerMode() || state._rematchAcceptedKey === pathKey) return;
                        if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
                        const liveRm = findCgRematchBtn();
                        if (!liveRm) return;
                        if (hasCgOffer()) {
                            if (rmMode === "both") {
                                state._rematchAcceptedKey = pathKey;
                                if (state._rematchAccTimeout) { clearTimeout(state._rematchAccTimeout); state._rematchAccTimeout = null; }
                                state._pendingRematchGameKey = null;
                                gmSave("bot_pendingRematchPath", "");
                                if (decideRematchDecline(pathKey)) {
                                    const liveDec = findCgDeclineBtn();
                                    if (liveDec) {
                                        SimCursor.clickElement(liveDec, {
                                            tag: "rematch_decline",
                                            canClick: () => location.pathname === pathKey && settings.autoQueue && settings.autoRematch && isMultiplayerMode(),
                                            onCancel: () => {
                                                if (state._rematchAcceptedKey === pathKey) state._rematchAcceptedKey = null;
                                            }
                                        });
                                    }
                                } else {
                                    if (state.queueTimeout) { clearTimeout(state.queueTimeout); state.queueTimeout = null; }
                                    SimCursor.clickElement(liveRm, {
                                        tag: "rematch_accept",
                                        canClick: () => location.pathname === pathKey && settings.autoQueue && settings.autoRematch && isMultiplayerMode() && !(maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames),
                                        onDone: () => recordQueuedMatch(),
                                        onCancel: () => {
                                            if (state._rematchAcceptedKey === pathKey) state._rematchAcceptedKey = null;
                                        }
                                    });
                                }
                            }
                            return;
                        }
                        if (state._rematchRequestedKey !== pathKey) {
                            state._rematchRequestedKey = pathKey;
                            SimCursor.clickElement(liveRm, {
                                tag: "rematch_request",
                                canClick: () => location.pathname === pathKey && settings.autoQueue && settings.autoRematch && isMultiplayerMode() && state._rematchAcceptedKey !== pathKey,
                                onDone: () => {
                                    state._pendingRematchGameKey = pathKey;
                                    gmSave("bot_pendingRematchPath", pathKey);
                                },
                                onCancel: () => {
                                    if (state._rematchRequestedKey === pathKey) state._rematchRequestedKey = null;
                                }
                            });
                        }
                    }, rmDelayMs);
                }
            }
        }

        if (state.queueTimeout) return;
        const findCgLiveBtn = () => {
            const direct = Array.from(document.querySelectorAll(
                '.rcontrols .follow-up button.new-opponent, .rcontrols .follow-up a.new-opponent, .rcontrols .follow-up a[href^="/?hook_like"], .rcontrols .follow-up a[href^="/tournament/"], .rcontrols .follow-up a[href^="/swiss/"], .rcontrols a.fbt[href^="/tournament/"], .rcontrols a.fbt[href^="/swiss/"]'
            )).find(isAutoQueueBtnReady);
            if (direct) return direct;
            return Array.from(document.querySelectorAll(".rcontrols a, .rcontrols button"))
                .find(el => isAutoQueueBtnReady(el) && /back to tournament|return to tournament|new opponent|new game|play again/i.test(el.textContent || "")) || null;
        };
        const waitCgQMs = (settings.autoRematch && state._rematchRequestedKey === pathKey) ? Math.max(effQDelayMs, rmDelayMs + 5000) : effQDelayMs;
        if (state._lastAutoQueuedPath === pathKey || !findCgLiveBtn()) return;
        state.queueTimeout = setTimeout(() => {
            state.queueTimeout = null;
            if (location.pathname !== pathKey || !settings.autoQueue || !isMultiplayerMode() || state._rematchAccTimeout) return;
            if (!isCgGameOver(getCgDomMoves().hasResult) || isLiveGameActive()) return;
            if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
            const liveBtn = findCgLiveBtn();
            if (liveBtn) {
                state._lastAutoQueuedPath = pathKey;
                SimCursor.clickElement(liveBtn, {
                    tag: "auto_queue",
                    canClick: () => location.pathname === pathKey && settings.autoQueue && isMultiplayerMode() && !state._rematchAccTimeout && isCgGameOver(getCgDomMoves().hasResult) && !isLiveGameActive() && !(maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames),
                    onDone: () => {
                        state._pendingRematchGameKey = null;
                        gmSave("bot_pendingRematchPath", "");
                        recordQueuedMatch();
                    },
                    onCancel: () => {
                        if (state._lastAutoQueuedPath === pathKey) state._lastAutoQueuedPath = null;
                    }
                });
            }
        }, waitCgQMs);
        return;
    }

    if (isWcHost) {
        const wcAdapter = require("../chess/worldchess-adapter.js");
        const isWcGameEnded = () => Boolean(wcAdapter.isWorldChessGameOver() || (!wcAdapter.hasLiveWorldChessControls() && wcAdapter.hasWorldChessPostGameControls()));
        if (!isWcGameEnded()) return;

        const gameKey = `${location.pathname}|${state._gameSessionSeq || 0}|${state.lastSeenFEN || ""}`;
        const wcScopeKey = `${location.pathname}|${state._gameSessionSeq || 0}`;
        const rmDelayMsWc = Math.min(60, Math.max(0.3, parseFloat(settings.autoRematchDelay) || 1.5)) * 1000;
        const effWcQDelayMs = (() => {
            const d = getAutoQueueDelayMs(gameKey);
            return settings.autoRematch ? Math.max(d, rmDelayMsWc + 800) : d;
        })();

        const getWcControlBtns = () => {
            const nodes = Array.from(document.querySelectorAll('[data-component="GameControlActions"] button, [data-component="GameControl"] button, [data-component="GameLayoutMobileControlButtons"] button, button#rematch, button#newGame'));
            const seen = new Set();
            const out = [];
            for (const b of nodes) {
                if (b && !seen.has(b) && isAutoQueueBtnReady(b)) {
                    seen.add(b);
                    out.push(b);
                }
            }
            return out;
        };
        const btnMeta = (b) => `${b.innerText || b.textContent || ""} ${b.getAttribute?.("aria-label") || ""} ${b.id || ""}`;
        const findWcDeclineFrom = (list) => list.find(b => AQ_RM_DECLINE_RE.test(btnMeta(b))) || null;
        const findWcAcceptFrom = (list) => {
            const hasDec = list.some(b => AQ_RM_DECLINE_RE.test(btnMeta(b)));
            return list.find(b => {
                const m = btnMeta(b);
                if (AQ_RM_EXCL_RE.test(m)) return false;
                return AQ_RM_ACCEPT_RE.test(m) || (hasDec && (String(b.id || "").toLowerCase() === "rematch" || AQ_RM_WORD_RE.test(m)));
            }) || null;
        };
        const findWcRequestFrom = (list) => list.find(b => {
            const m = btnMeta(b);
            if (AQ_RM_EXCL_RE.test(m)) return false;
            return String(b.id || "").toLowerCase() === "rematch" || AQ_RM_WORD_RE.test(m);
        }) || null;
        const findWcNewGameBtn = () => {
            const list = getWcControlBtns();
            const byId = list.find(b => {
                const id = String(b.id || "").toLowerCase();
                return (id === "newgame" || id === "newopponent") && !AQ_EXCL_BTN_RE.test(btnMeta(b));
            });
            if (byId) return byId;
            return list.find(b => {
                const m = btnMeta(b);
                return !AQ_EXCL_BTN_RE.test(m) && AQ_NEW_GAME_RE.test(m);
            }) || null;
        };

        if (settings.autoRematch && state._autoQueuedGameKey !== gameKey) {
            const rmMode = settings.autoRematchMode || "accept";
            const btns = getWcControlBtns();
            const accNow = findWcAcceptFrom(btns);
            const reqNow = findWcRequestFrom(btns);

            if ((rmMode === "accept" || rmMode === "both") && accNow && !state._rematchAccTimeout && state._rematchAcceptedKey !== gameKey) {
                const declineNow = decideRematchDecline(gameKey);
                state._rematchAccTimeout = setTimeout(() => {
                    state._rematchAccTimeout = null;
                    if (!settings.autoQueue || !settings.autoRematch || !isMultiplayerMode()) return;
                    if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
                    if (state._rematchAcceptedKey === gameKey) return;
                    const listNow = getWcControlBtns();
                    if (declineNow) {
                        const decBtn = findWcDeclineFrom(listNow);
                        if (decBtn) {
                            state._rematchAcceptedKey = gameKey;
                            SimCursor.clickElement(decBtn, {
                                tag: "rematch_decline",
                                canClick: () => settings.autoQueue && settings.autoRematch && isMultiplayerMode(),
                                onDone: () => { state._pendingRematchGameKey = null; },
                                onCancel: () => {
                                    if (state._rematchAcceptedKey === gameKey) state._rematchAcceptedKey = null;
                                }
                            });
                        }
                        return;
                    }
                    const b2 = findWcAcceptFrom(listNow);
                    if (b2) {
                        state._rematchAcceptedKey = gameKey;
                        if (state.queueTimeout) { clearTimeout(state.queueTimeout); state.queueTimeout = null; }
                        SimCursor.clickElement(b2, {
                            tag: "rematch_accept",
                            canClick: () => settings.autoQueue && settings.autoRematch && isMultiplayerMode() && !(maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames),
                            onDone: () => {
                                state._pendingRematchGameKey = null;
                                recordQueuedMatch();
                            },
                            onCancel: () => {
                                if (state._rematchAcceptedKey === gameKey) state._rematchAcceptedKey = null;
                            }
                        });
                    }
                }, rmDelayMsWc);
            }
            if ((rmMode === "request" || rmMode === "both") && !accNow && reqNow && !state._rematchReqTimeout && state._rematchRequestedKey !== gameKey) {
                state._rematchReqTimeout = setTimeout(() => {
                    state._rematchReqTimeout = null;
                    if (!settings.autoQueue || !settings.autoRematch || !isMultiplayerMode() || state._rematchAcceptedKey === gameKey) return;
                    if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
                    const listNow = getWcControlBtns();
                    const offerNow = findWcAcceptFrom(listNow);
                    if (offerNow) {
                        if (rmMode === "both") {
                            state._rematchAcceptedKey = gameKey;
                            if (state._rematchAccTimeout) { clearTimeout(state._rematchAccTimeout); state._rematchAccTimeout = null; }
                            state._pendingRematchGameKey = null;
                            if (decideRematchDecline(gameKey)) {
                                const decBtn = findWcDeclineFrom(listNow);
                                if (decBtn) {
                                    SimCursor.clickElement(decBtn, {
                                        tag: "rematch_decline",
                                        canClick: () => settings.autoQueue && settings.autoRematch && isMultiplayerMode(),
                                        onCancel: () => {
                                            if (state._rematchAcceptedKey === gameKey) state._rematchAcceptedKey = null;
                                        }
                                    });
                                }
                            } else {
                                if (state.queueTimeout) { clearTimeout(state.queueTimeout); state.queueTimeout = null; }
                                SimCursor.clickElement(offerNow, {
                                    tag: "rematch_accept",
                                    canClick: () => settings.autoQueue && settings.autoRematch && isMultiplayerMode() && !(maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames),
                                    onDone: () => recordQueuedMatch(),
                                    onCancel: () => {
                                        if (state._rematchAcceptedKey === gameKey) state._rematchAcceptedKey = null;
                                    }
                                });
                            }
                        }
                        return;
                    }
                    const b2 = findWcRequestFrom(listNow);
                    if (b2 && state._rematchRequestedKey !== gameKey) {
                        state._rematchRequestedKey = gameKey;
                        SimCursor.clickElement(b2, {
                            tag: "rematch_request",
                            canClick: () => settings.autoQueue && settings.autoRematch && isMultiplayerMode() && state._rematchAcceptedKey !== gameKey,
                            onDone: () => { state._pendingRematchGameKey = wcScopeKey; },
                            onCancel: () => {
                                if (state._rematchRequestedKey === gameKey) state._rematchRequestedKey = null;
                            }
                        });
                    }
                }, rmDelayMsWc);
            }
        }

        if (state.queueTimeout) return;
        const waitWcQMs = (settings.autoRematch && state._rematchRequestedKey === gameKey) ? Math.max(effWcQDelayMs, rmDelayMsWc + 5000) : effWcQDelayMs;
        if (state._autoQueuedGameKey === gameKey || !findWcNewGameBtn()) return;
        state.queueTimeout = setTimeout(() => {
            state.queueTimeout = null;
            if (!settings.autoQueue || !isMultiplayerMode() || state._rematchAccTimeout) return;
            if (!isWcGameEnded()) return;
            if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
            const liveBtn = findWcNewGameBtn();
            if (liveBtn) {
                state._autoQueuedGameKey = gameKey;
                SimCursor.clickElement(liveBtn, {
                    tag: "auto_queue",
                    canClick: () => settings.autoQueue && isMultiplayerMode() && !state._rematchAccTimeout && isWcGameEnded() && !(maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames),
                    onDone: () => {
                        state._pendingRematchGameKey = null;
                        recordQueuedMatch();
                    },
                    onCancel: () => {
                        if (state._autoQueuedGameKey === gameKey) state._autoQueuedGameKey = null;
                    }
                });
            }
        }, waitWcQMs);
        return;
    }

    if (isPz) {
        if (state.queueTimeout) return;
        const findCcPzBtn = () => Array.from(document.querySelectorAll('[class*="battle-over"] button, button'))
            .find(b => {
                if (!isAutoQueueBtnReady(b)) return false;
                const txt = (b.innerText || b.textContent || "").toLowerCase().trim();
                if (/rematch|revancha|revanche|реванш|rövanş|review|analy|share|^play$/i.test(txt)) return false;
                if (b.classList.contains("battle-over-buttons-button") || /battle-over-buttons/i.test(b.className || "")) return true;
                return /new battle|play again|try again|next puzzle|nueva batalla|nouveau combat|neues duell|nova batalha|новая битва|yeni savaş/i.test(txt);
            });
        const sig = `${location.pathname}|${state.lastSeenFEN}`;
        if (state._lastAutoQueuedSig === sig || !findCcPzBtn()) return;
        const qDelayMs = getAutoQueueDelayMs(sig);
        state.queueTimeout = setTimeout(() => {
            state.queueTimeout = null;
            if (!settings.autoQueue || !isMultiplayerMode()) return;
            if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
            const liveBtn = findCcPzBtn();
            if (liveBtn) {
                state._lastAutoQueuedSig = sig;
                liveBtn.click();
                recordQueuedMatch();
            }
        }, qDelayMs);
        return;
    }

    const isCcGameEndedOrAborted = () => {
        if (document.querySelector('.game-result-component, .game-over-modal-content, .daily-game-footer-game-over, [class*="game-over-modal"], [class*="game-over-dialog"], [class*="game-result-"], [class*="game-over-buttons"], .game-over-arena-button-button, [class*="game-over-arena-button"], [class*="game-aborted"], [class*="aborted-message"], .game-over-message-component, .game-over-header-component, [data-cy="game-over-new-game-button"], [data-cy="new-game-button"]')) {
            return true;
        }
        if (getActiveGame()?.isGameOver?.()) return true;
        const statusEl = document.querySelector(".game-over-message-component, .live-game-buttons-component, .game-controls-controller-component, .move-list-wrapper-component, .chat-scroll-area-component");
        return Boolean(statusEl && /\bgame\s+aborted\b/i.test(statusEl.textContent || ""));
    };
    if (!isCcGameEndedOrAborted()) return;

    const gameKey = `${location.pathname}|${state._gameSessionSeq || 0}|${state.lastSeenFEN || ""}`;
    const ccScopeKey = `${location.pathname}|${state._gameSessionSeq || 0}`;
    const rmDelayMsCc = Math.min(60, Math.max(0.3, parseFloat(settings.autoRematchDelay) || 1.5)) * 1000;
    const effCcQDelayMs = (() => {
        const d = getAutoQueueDelayMs(gameKey);
        return settings.autoRematch ? Math.max(d, rmDelayMsCc + 800) : d;
    })();

    if (settings.autoRematch && state._autoQueuedGameKey !== gameKey) {
        const rmMode = settings.autoRematchMode || "accept";
        const getCcModalBtns = () => {
            const containers = Array.from(document.querySelectorAll(
                '[class*="game-over-modal"], [class*="game-over-dialog"], .game-over-modal-shell-container, .game-over-modal-shell-content, .game-over-modal-shell-buttons, .game-over-secondary-actions-row-component, .game-over-modal-content, .game-result-component, [class*="game-over-buttons"], .live-game-buttons-component, [class*="live-game-buttons"]'
            ));
            const seen = new Set();
            const out = [];
            for (const c of containers) for (const b of c.querySelectorAll("button")) if (!seen.has(b) && isAutoQueueBtnReady(b)) { seen.add(b); out.push(b); }
            return out;
        };
        const rematchRe = AQ_RM_WORD_RE;
        const acceptRe = AQ_RM_ACCEPT_RE;
        const declineRe = AQ_RM_DECLINE_RE;
        const exclRmRe = AQ_RM_EXCL_RE;
        const findCcAcceptFrom = (list) => {
            const hasDec = list.some(b => declineRe.test(`${b.innerText || ""} ${b.dataset?.cy || ""}`));
            return list.find(b => {
                const m = `${b.innerText || ""} ${b.getAttribute("aria-label") || ""} ${b.dataset?.cy || ""}`;
                if (exclRmRe.test(m)) return false;
                return acceptRe.test(m) || (hasDec && rematchRe.test(m));
            }) || null;
        };
        const findCcDeclineFrom = (list) => list.find(b => {
            const m = `${b.innerText || ""} ${b.getAttribute("aria-label") || ""} ${b.dataset?.cy || ""}`;
            return declineRe.test(m);
        }) || null;
        const findCcRequestFrom = (list) => list.find(b => {
            const m = `${b.innerText || ""} ${b.getAttribute("aria-label") || ""} ${b.dataset?.cy || ""}`;
            if (exclRmRe.test(m)) return false;
            return rematchRe.test(m) || /rematch/i.test(b.dataset?.cy || "");
        }) || null;

        const btns = getCcModalBtns();
        const accNow = findCcAcceptFrom(btns);
        const reqNow = findCcRequestFrom(btns);

        if ((rmMode === "accept" || rmMode === "both") && accNow && !state._rematchAccTimeout && state._rematchAcceptedKey !== gameKey) {
            const declineNow = decideRematchDecline(gameKey);
            state._rematchAccTimeout = setTimeout(() => {
                state._rematchAccTimeout = null;
                if (!settings.autoQueue || !settings.autoRematch || !isMultiplayerMode()) return;
                if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
                if (state._rematchAcceptedKey === gameKey) return;
                const listNow = getCcModalBtns();
                if (declineNow) {
                    const decBtn = findCcDeclineFrom(listNow);
                    if (decBtn) {
                        state._rematchAcceptedKey = gameKey;
                        SimCursor.clickElement(decBtn, {
                            tag: "rematch_decline",
                            canClick: () => settings.autoQueue && settings.autoRematch && isMultiplayerMode(),
                            onDone: () => { state._pendingRematchGameKey = null; },
                            onCancel: () => {
                                if (state._rematchAcceptedKey === gameKey) state._rematchAcceptedKey = null;
                            }
                        });
                    }
                    return;
                }
                const b2 = findCcAcceptFrom(listNow);
                if (b2) {
                    state._rematchAcceptedKey = gameKey;
                    if (state.queueTimeout) { clearTimeout(state.queueTimeout); state.queueTimeout = null; }
                    SimCursor.clickElement(b2, {
                        tag: "rematch_accept",
                        canClick: () => settings.autoQueue && settings.autoRematch && isMultiplayerMode() && !(maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames),
                        onDone: () => {
                            state._pendingRematchGameKey = null;
                            recordQueuedMatch();
                        },
                        onCancel: () => {
                            if (state._rematchAcceptedKey === gameKey) state._rematchAcceptedKey = null;
                        }
                    });
                }
            }, rmDelayMsCc);
        }
        if ((rmMode === "request" || rmMode === "both") && !accNow && reqNow && !state._rematchReqTimeout && state._rematchRequestedKey !== gameKey) {
            state._rematchReqTimeout = setTimeout(() => {
                state._rematchReqTimeout = null;
                if (!settings.autoQueue || !settings.autoRematch || !isMultiplayerMode() || state._rematchAcceptedKey === gameKey) return;
                if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
                const listNow = getCcModalBtns();
                const offerNow = findCcAcceptFrom(listNow);
                if (offerNow) {
                    if (rmMode === "both") {
                        state._rematchAcceptedKey = gameKey;
                        if (state._rematchAccTimeout) { clearTimeout(state._rematchAccTimeout); state._rematchAccTimeout = null; }
                        state._pendingRematchGameKey = null;
                        if (decideRematchDecline(gameKey)) {
                            const decBtn = findCcDeclineFrom(listNow);
                            if (decBtn) {
                                SimCursor.clickElement(decBtn, {
                                    tag: "rematch_decline",
                                    canClick: () => settings.autoQueue && settings.autoRematch && isMultiplayerMode(),
                                    onCancel: () => {
                                        if (state._rematchAcceptedKey === gameKey) state._rematchAcceptedKey = null;
                                    }
                                });
                            }
                        } else {
                            if (state.queueTimeout) { clearTimeout(state.queueTimeout); state.queueTimeout = null; }
                            SimCursor.clickElement(offerNow, {
                                tag: "rematch_accept",
                                canClick: () => settings.autoQueue && settings.autoRematch && isMultiplayerMode() && !(maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames),
                                onDone: () => recordQueuedMatch(),
                                onCancel: () => {
                                    if (state._rematchAcceptedKey === gameKey) state._rematchAcceptedKey = null;
                                }
                            });
                        }
                    }
                    return;
                }
                const b2 = findCcRequestFrom(listNow);
                if (b2 && state._rematchRequestedKey !== gameKey) {
                    state._rematchRequestedKey = gameKey;
                    SimCursor.clickElement(b2, {
                        tag: "rematch_request",
                        canClick: () => settings.autoQueue && settings.autoRematch && isMultiplayerMode() && state._rematchAcceptedKey !== gameKey,
                        onDone: () => { state._pendingRematchGameKey = ccScopeKey; },
                        onCancel: () => {
                            if (state._rematchRequestedKey === gameKey) state._rematchRequestedKey = null;
                        }
                    });
                }
            }, rmDelayMsCc);
        }
    }

    if (state.queueTimeout) return;
    const newGameWordRe = AQ_NEW_GAME_RE;
    const excludeBtnRe = AQ_EXCL_BTN_RE;

    const findCcLiveBtn = () => {
        const arenaBtn = Array.from(document.querySelectorAll('.game-over-arena-button-button, button[class*="game-over-arena-button"]')).find(b => {
            if (!isAutoQueueBtnReady(b)) return false;
            const txt = (b.innerText || b.textContent || "").replace(/\s+/g, " ").trim();
            const meta = `${txt} ${b.getAttribute("aria-label") || ""} ${b.dataset?.cy || ""}`;
            return !excludeBtnRe.test(meta);
        });
        if (arenaBtn) return arenaBtn;

        const containers = Array.from(document.querySelectorAll(
            '[class*="game-over-modal"], [class*="game-over-dialog"], .game-over-modal-shell-container, .game-over-modal-shell-content, .game-over-modal-shell-buttons, .game-over-secondary-actions-row-component, .game-over-modal-content, .game-result-component, [class*="game-over-buttons"], [class*="game-over-arena"], [class*="game-aborted"], .live-game-buttons-component, [class*="live-game-buttons"], .game-controls-controller-component, .daily-game-footer-game-over'
        ));
        const seen = new Set();
        const scopedBtns = [];
        for (const c of containers) {
            for (const b of c.querySelectorAll("button")) {
                if (!seen.has(b)) { seen.add(b); scopedBtns.push(b); }
            }
        }
        const safePool = scopedBtns.length
            ? scopedBtns
            : Array.from(document.querySelectorAll("button")).filter(b => !b.closest('#sb, nav, .nav-menu-area, [role="tablist"], [class*="sidebar-tabs"]'));

        const readyPool = safePool.filter(b => {
            if (!isAutoQueueBtnReady(b)) return false;
            if (b.closest('[data-cy="game-over-review-button"]')) return false;
            const txt = (b.innerText || b.textContent || "").replace(/\s+/g, " ").trim();
            const meta = `${txt} ${b.getAttribute("aria-label") || ""} ${b.dataset?.cy || ""}`;
            return !excludeBtnRe.test(meta);
        });

        const byWord = readyPool.find(b => {
            const txt = (b.innerText || b.textContent || "").replace(/\s+/g, " ").trim();
            const meta = `${txt} ${b.getAttribute("aria-label") || ""} ${b.dataset?.cy || ""}`;
            return newGameWordRe.test(meta) || /new-game|new_game|new-opponent/i.test(b.dataset?.cy || "");
        });
        if (byWord) return byWord;

        return readyPool.find(b => {
            if (!b.closest('[class*="game-over-buttons"], .game-over-buttons-component, [class*="game-over-modal"], .live-game-buttons-component, .game-controls-controller-component')) return false;
            const txt = (b.innerText || b.textContent || "").replace(/\s+/g, " ").trim();
            return /\b\d+\s*(?:min|sec|hr|day|m|s|h|dk|мин|сек|分|秒)\b|\b\d+\s*\+\s*\d+\b/i.test(txt);
        }) || null;
    };

    const waitCcQMs = (settings.autoRematch && state._rematchRequestedKey === gameKey) ? Math.max(effCcQDelayMs, rmDelayMsCc + 5000) : effCcQDelayMs;
    if (state._autoQueuedGameKey === gameKey || !findCcLiveBtn()) return;
    state.queueTimeout = setTimeout(() => {
        state.queueTimeout = null;
        if (!settings.autoQueue || !isMultiplayerMode() || state._rematchAccTimeout) return;
        if (!isCcGameEndedOrAborted()) return;
        if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
        const liveBtn = findCcLiveBtn();
        if (liveBtn) {
            state._autoQueuedGameKey = gameKey;
            SimCursor.clickElement(liveBtn, {
                tag: "auto_queue",
                canClick: () => settings.autoQueue && isMultiplayerMode() && !state._rematchAccTimeout && isCcGameEndedOrAborted() && !(maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames),
                onDone: () => {
                    state._pendingRematchGameKey = null;
                    recordQueuedMatch();
                },
                onCancel: () => {
                    if (state._autoQueuedGameKey === gameKey) state._autoQueuedGameKey = null;
                }
            });
        }
    }, waitCcQMs);
}

function toggleAutoQueue() {
    if (state.newGameObserver) { state.newGameObserver.disconnect(); state.newGameObserver = null; }
    if (state._aqObsTimer) { clearTimeout(state._aqObsTimer); state._aqObsTimer = null; }
    if (state.queueTimeout) { clearTimeout(state.queueTimeout); state.queueTimeout = null; }
    if (state._rematchReqTimeout) { clearTimeout(state._rematchReqTimeout); state._rematchReqTimeout = null; }
    if (state._rematchAccTimeout) { clearTimeout(state._rematchAccTimeout); state._rematchAccTimeout = null; }
    SimCursor.abortUiClick();
    if (!settings.autoQueue) {
        setAutoQueuePlayedCount(0);
        gmSave("bot_pendingRematchPath", "");
        state._pendingRematchGameKey = null;
    }
    updateAutoQueueProgressUI();
    if (settings.autoQueue && document.body) {
        state.newGameObserver = new MutationObserver(() => {
            if (state._aqObsTimer) return;
            state._aqObsTimer = setTimeout(() => {
                state._aqObsTimer = null;
                checkAutoQueue();
            }, 260);
        });
        state.newGameObserver.observe(document.body, { childList: true, subtree: true });
        checkAutoQueue();
    }
}


function resetSettings() {
    // 1. Stop any in-flight search, timers, and clear visuals/markings
    if (state._autoMoveTimerId) { clearTimeout(state._autoMoveTimerId); state._autoMoveTimerId = null; }
    if (state._searchCapTimer) { clearTimeout(state._searchCapTimer); state._searchCapTimer = null; state._searchCapDeadline = 0; }
    if (state.currentCloudRequest) { try { state.currentCloudRequest.abort(); } catch (_) {} state.currentCloudRequest = null; }
    if (state.isLocalSearching && state.localEngine) { try { state.localEngine.postMessage("stop"); } catch (_) {} }
    state.isThinking = false;
    state.isLocalSearching = false;
    state.pendingManualMove = false;
    state.currentBestMove = null;
    state.currentPV = [];
    state.lastSentFEN = "";
    state.lastSanitizedBoardFEN = "";
    state.autoQueuePlayedCount = 0;
    state._lastAqHumanKey = "";
    state._lastAqHumanPlan = null;
    state._aqLastBreakGameIdx = 0;
    state._aqNextBreakAt = 0;
    gmSave("bot_autoQueuePlayedCount", 0);
    gmSave("bot_pendingRematchPath", "");
    cancelOppTurnPrecompute();
    cancelHoverMove();
    Visuals.removeByType('bestmove');
    Visuals.removeByType('analysis');
    PV.clear();
    GhostBoard.clear();
    PromoVisual.clear();
    const board = (state.board?.isConnected && !require("../core/config.js").isCcPartnerBoardEl(state.board)) ? state.board : require("../core/config.js").getMainBoardEl();
    const boardMarkings = (unwrapBoardEl(board)?.game || board?.game)?.markings;
    if (boardMarkings) {
        try {
            if (typeof boardMarkings.removeAll === 'function') boardMarkings.removeAll();
            else if (typeof boardMarkings.clear === 'function') boardMarkings.clear();
        } catch (_) {}
    }

    // 2. Reset EvalBar, MultiBest & Move Grading
    EvalBar.reset();
    MultiBest.clear();
    DefenseVisual.clear();
    SimCursor.hide();
    destroyGraderEngine();
    state.lastUserGrade = null;
    state.lastOppGrade = null;
    state._chosenDelayMs = 0;
    state.gradeSnapshots = {};
    state.gradesByMoveKey = {};
    state.gradeTally = resetGradeTally();
    state.gradeBreakdownOpen = false;
    state.lastCandidates = [];
    state.activeCloudApi = "chessapi";
    state.cloudCooldowns = { chessapi: 0, chessvox: 0, sfonline: 0, tablebase: 0 };
    state.lastCloudSource = "";

    // 3. Forcefully override all settings to DEFAULT_SETTINGS
    const site = getSiteKey();
    const siteDefs = getSiteDefaults();
    Object.keys(DEFAULT_SETTINGS).forEach(k => {
        const rawDef = SITE_ONLY_KEYS.has(k) && siteDefs[k] !== undefined ? siteDefs[k] : DEFAULT_SETTINGS[k];
        const defVal = (rawDef && typeof rawDef === "object" && !Array.isArray(rawDef)) ? { ...rawDef } : rawDef;
        settings[k] = defVal;
        if (MODEL_ONLY_KEYS.has(k)) {
            saveModelSetting(k, defVal, DEFAULT_SETTINGS.localModelId);
        } else {
            const storageKey = SITE_ONLY_KEYS.has(k) ? `bot_${site}_${k}` : `bot_${k}`;
            gmSave(storageKey, defVal);
        }
    });
    if (state.localEngine && state.engineStatus === "ready" && getEngineById(settings.localModelId).format !== "onnx") {
        sendEngineInitCommands(settings.localModelId);
    }
    gmSave(`bot_${site}_menuPosition`, siteDefs.menuPosition);
    gmSave(`bot_${site}_pX`, "auto");
    gmSave(`bot_${site}_pY`, "0");
    ["single", "double", "tabs", "puzzle"].forEach(fmt => {
        const def = siteDefs.panel[fmt] || require("../ui/theme.js").PANEL_LAYOUT_DEFAULTS[fmt];
        gmSave(`bot_${site}_panelW_${fmt}`, def.w);
        gmSave(`bot_${site}_panelH_${fmt}`, def.h);
    });
    ["top-left", "top-right", "bottom-left", "bottom-right"].forEach(pos => {
        gmSave(`bot_${site}_panelOffsetX_${pos}`, "");
        gmSave(`bot_${site}_panelOffsetY_${pos}`, "");
    });
    const tDef = siteDefs.tally;
    gmSave(`bot_${site}_tallyW`, tDef.w);
    gmSave(`bot_${site}_tallyH`, tDef.h);
    gmSave(`bot_${site}_tallyX`, tDef.x);
    gmSave(`bot_${site}_tallyY`, tDef.y);
    gmSave(`bot_${site}_isMini`, false);
    gmSave("bot_isMini", false);
    state.activeMainTab = "engine";

    const hsl = rgbToHsl(...Object.values(hexToRgb(settings.highlightColor)));
    state.h = hsl.h; state.s = hsl.s; state.l = hsl.l;

    state.calculatedDelay = "0.0";
    state.uiVisible = true;
    state._startupAnimDone = true;
    state.hudEvalTxt = "0.0";
    state.hudStatus = { text: "Ready", color: "#8b949e" };
    state.hudMove = "--";
    state.lastMoveResult = formatMoveResult("Stockfish 19 Lite", "Ready", "--");
    state.lastLiveResult = formatLiveResult("0.0", { text: "Ready", color: "#8b949e" }, "", "None");

    PlayerOpeningBook.moves = null;
    PlayerOpeningBook.movesByOp = null;
    PlayerOpeningBook.loadedKey = "";
    PlayerOpeningBook.statusState = null;

    // 4. Forcefully destroy and rebuild the UI
    if (typeof MusicPlayer !== "undefined") MusicPlayer.stop(true);
    if (typeof MoveAudio !== "undefined") { MoveAudio.stop(); MoveAudio.resetKeys(); }

    if (typeof GameHistory !== "undefined") GameHistory.stopReplay();
    if (typeof PieceMods !== "undefined") PieceMods.apply();
    if (typeof BoardMods !== "undefined") BoardMods.apply();
    if (typeof MouseMods !== "undefined") MouseMods.applyStyle();
    if (typeof state._applyHiddenPanelItems === "function") state._applyHiddenPanelItems();
    if (typeof state._destroyPanelControlsRo === "function") state._destroyPanelControlsRo();
    if (typeof state._destroyPanelResizer === "function") state._destroyPanelResizer();
    if (state._simCursorMount) { state._simCursorMount.remove(); state._simCursorMount = null; state._simCursorShadow = null; }

    if (state._shadowMount) { state._shadowMount.remove(); state._shadowMount = null; }
    RT.sfUiMount = null;
    RT.sfUiRoot = null;
    state.shadow = null;
    state.ui = {};

    createUI();
    syncAllUI();
    applyMenuPosition();
    applyTallyPositionAndSize();
    applyTheme();
    applyLanguage();
    applyStreamerMode();
    applyCosmetics();
    if (typeof MouseMods !== "undefined") MouseMods.applyStyle();
    if (typeof PieceMods !== "undefined") PieceMods.apply();
    if (typeof BoardMods !== "undefined") BoardMods.apply();
    state._lastModsSyncAt = performance.now();

    triggerStartupAnimation();

    const discordToastKey = "bot_discordToastSeen_v1";
    const discordToastSeen = readGmOrLs(discordToastKey, false);
    if (!discordToastSeen && state.ui.discordToast && state.uiVisible) {
        gmSave(discordToastKey, true);
        state.ui.discordToast.style.display = "flex";
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                if (state.ui?.discordToast && state.uiVisible) state.ui.discordToast.classList.add("visible");
            });
        });
    }
    if (!isPuzzlePage() && isSupportedScriptPage() && settings.moveGrading) { initGraderEngine(); OpeningBook.ensureLoaded(); }
    toggleAutoQueue();
    updateUI();
}

Object.assign(exports, {
    isAutoQueueBtnReady,
    shouldDeclineRematch,
    computeHumanQueueDelay,
    getAutoQueueDelayMs,
    setAutoQueuePlayedCount,
    updateAutoQueueProgressUI,
    stopAutoQueueLimitReached,
    checkAutoQueue,
    toggleAutoQueue,
    resetSettings
});
