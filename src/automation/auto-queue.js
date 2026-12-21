const { RT } = require("../core/runtime.js");
const { getEngineById } = require("../engines/registry.js");
const { state, DEFAULT_SETTINGS, settings } = require("../core/state.js");
const { hexToRgb, rgbToHsl } = require("../core/colors.js");
const { CONFIG, isPuzzlePage, isMultiplayerMode, isSupportedScriptPage, unwrapBoardEl, getActiveGame } = require("../core/config.js");
const { lsGet, getSiteKey, SITE_ONLY_KEYS, gmSave, saveSetting, saveModelSetting, MODEL_ONLY_KEYS } = require("../core/storage.js");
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

function getAutoQueueDelayMs() {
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
}

function stopAutoQueueLimitReached() {
    saveSetting("autoQueue", false);
    setAutoQueuePlayedCount(0);
    gmSave("bot_pendingRematchPath", "");
    state._pendingRematchGameKey = null;
    if (state.queueTimeout) { clearTimeout(state.queueTimeout); state.queueTimeout = null; }
    if (state._rematchReqTimeout) { clearTimeout(state._rematchReqTimeout); state._rematchReqTimeout = null; }
    if (state._rematchAccTimeout) { clearTimeout(state._rematchAccTimeout); state._rematchAccTimeout = null; }
    if (state.newGameObserver) { state.newGameObserver.disconnect(); state.newGameObserver = null; }
    if (state.ui?.chkQueue) state.ui.chkQueue.checked = false;
    if (state.ui?.chkPzQueue) state.ui.chkPzQueue.checked = false;
    updateAutoQueueProgressUI();
    updateUI();
}

function checkAutoQueue() {
    if (!settings.autoQueue || !isMultiplayerMode()) return;
    const maxGames = Math.max(0, parseInt(settings.autoQueueMaxGames, 10) || 0);
    const isPz = isPuzzlePage();
    const isLiveHost = location.hostname.includes("lichess.org");

    if (isLiveHost && !isPz) {
        let pendingRmPath = "";
        try { pendingRmPath = GM_getValue("bot_pendingRematchPath") || ""; } catch(_) {}
        if (!pendingRmPath) pendingRmPath = lsGet("bot_pendingRematchPath", "");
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
            : Boolean(document.querySelector('.game-result-component, .game-over-modal-content, .daily-game-footer-game-over, [class*="game-over-modal"], [class*="game-over-dialog"], [class*="game-result-"]') || getActiveGame()?.isGameOver?.());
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

    const qDelayMs = getAutoQueueDelayMs();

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
        const effQDelayMs = settings.autoRematch ? Math.max(qDelayMs, rmDelayMs + 800) : qDelayMs;
        if (settings.autoRematch && state._lastAutoQueuedPath !== pathKey) {
            const rmMode = settings.autoRematchMode || "accept";
            const findCgRematchBtn = () => Array.from(document.querySelectorAll(".rcontrols .follow-up button.rematch, .rcontrols button.rematch")).find(el => isAutoQueueBtnReady(el) && !el.classList.contains("disabled"));
            const hasCgOffer = () => Boolean(document.querySelector(".rcontrols .rematch-decline, .rcontrols button.rematch.glowing, .rcontrols .follow-up .rematch.glowing, .rcontrols .rematch-offer"));

            if ((rmMode === "accept" || rmMode === "both") && hasCgOffer() && !state._rematchAccTimeout && state._rematchAcceptedKey !== pathKey) {
                const rmBtn = findCgRematchBtn();
                if (rmBtn) {
                    state._rematchAccTimeout = setTimeout(() => {
                        state._rematchAccTimeout = null;
                        if (location.pathname !== pathKey || !settings.autoQueue || !settings.autoRematch || !isMultiplayerMode()) return;
                        if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
                        const liveRm = findCgRematchBtn();
                        if (liveRm && state._rematchAcceptedKey !== pathKey) {
                            state._rematchAcceptedKey = pathKey;
                            if (state.queueTimeout) { clearTimeout(state.queueTimeout); state.queueTimeout = null; }
                            state._pendingRematchGameKey = null;
                            gmSave("bot_pendingRematchPath", "");
                            liveRm.click();
                            recordQueuedMatch();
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
                                if (state.queueTimeout) { clearTimeout(state.queueTimeout); state.queueTimeout = null; }
                                state._pendingRematchGameKey = null;
                                gmSave("bot_pendingRematchPath", "");
                                liveRm.click();
                                recordQueuedMatch();
                            }
                            return;
                        }
                        if (state._rematchRequestedKey !== pathKey) {
                            state._rematchRequestedKey = pathKey;
                            state._pendingRematchGameKey = pathKey;
                            gmSave("bot_pendingRematchPath", pathKey);
                            liveRm.click();
                        }
                    }, rmDelayMs);
                }
            }
        }

        if (state.queueTimeout) return;
        const findCgLiveBtn = () => {
            const direct = Array.from(document.querySelectorAll(
                '.rcontrols .follow-up button.new-opponent, .rcontrols .follow-up a.new-opponent, .rcontrols .follow-up a[href^="/tournament/"], .rcontrols .follow-up a[href^="/swiss/"], .rcontrols a.fbt[href^="/tournament/"], .rcontrols a.fbt[href^="/swiss/"]'
            )).find(isAutoQueueBtnReady);
            if (direct) return direct;
            return Array.from(document.querySelectorAll(".rcontrols a, .rcontrols button"))
                .find(el => isAutoQueueBtnReady(el) && /back to tournament|return to tournament|new opponent/i.test(el.textContent || "")) || null;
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
                state._pendingRematchGameKey = null;
                gmSave("bot_pendingRematchPath", "");
                liveBtn.click();
                recordQueuedMatch();
            }
        }, waitCgQMs);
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

    const gameOver = Boolean(
        document.querySelector('.game-result-component, .game-over-modal-content, .daily-game-footer-game-over, [class*="game-over-modal"], [class*="game-over-dialog"], [class*="game-result-"], [class*="game-over-buttons"]') ||
        getActiveGame()?.isGameOver?.()
    );
    if (!gameOver) return;

    const gameKey = `${location.pathname}|${state._gameSessionSeq || 0}|${state.lastSeenFEN || ""}`;
    const ccScopeKey = `${location.pathname}|${state._gameSessionSeq || 0}`;
    const rmDelayMsCc = Math.min(60, Math.max(0.3, parseFloat(settings.autoRematchDelay) || 1.5)) * 1000;
    const effCcQDelayMs = settings.autoRematch ? Math.max(qDelayMs, rmDelayMsCc + 800) : qDelayMs;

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
        const rematchRe = /\b(rematch|revancha|revanche|реванш|rövanş|rövans|rivincita|rewanż|再戦|재대결|再来一局|إعادة)\b/i;
        const acceptRe = /(accept.*rematch|rematch.*offer|aceptar.*revancha|accepter.*revanche|revancha.*ofrecida|revanche.*angeboten|принять.*реванш|rövanş.*kabul|接受再战)/i;
        const exclRmRe = /decline|cancel|cancelar|annuler|abbrechen|отмена|отменить|отклон|iptal|recusar|rechazar|refuser|ablehnen|reddet|review/i;
        const findCcAcceptFrom = (list) => {
            const hasDec = list.some(b => /decline|reject|rechazar|refuser|ablehnen|recusar|отклон|reddet/i.test(`${b.innerText || ""} ${b.dataset?.cy || ""}`));
            return list.find(b => {
                const m = `${b.innerText || ""} ${b.getAttribute("aria-label") || ""} ${b.dataset?.cy || ""}`;
                if (exclRmRe.test(m)) return false;
                return acceptRe.test(m) || (hasDec && rematchRe.test(m));
            }) || null;
        };
        const findCcRequestFrom = (list) => list.find(b => {
            const m = `${b.innerText || ""} ${b.getAttribute("aria-label") || ""} ${b.dataset?.cy || ""}`;
            if (exclRmRe.test(m)) return false;
            return rematchRe.test(m) || /rematch/i.test(b.dataset?.cy || "");
        }) || null;

        const btns = getCcModalBtns();
        const accNow = findCcAcceptFrom(btns);
        const reqNow = findCcRequestFrom(btns);

        if ((rmMode === "accept" || rmMode === "both") && accNow && !state._rematchAccTimeout && state._rematchAcceptedKey !== gameKey) {
            state._rematchAccTimeout = setTimeout(() => {
                state._rematchAccTimeout = null;
                if (!settings.autoQueue || !settings.autoRematch || !isMultiplayerMode()) return;
                if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
                const b2 = findCcAcceptFrom(getCcModalBtns());
                if (b2 && state._rematchAcceptedKey !== gameKey) {
                    state._rematchAcceptedKey = gameKey;
                    if (state.queueTimeout) { clearTimeout(state.queueTimeout); state.queueTimeout = null; }
                    state._pendingRematchGameKey = null;
                    b2.click();
                    recordQueuedMatch();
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
                        if (state.queueTimeout) { clearTimeout(state.queueTimeout); state.queueTimeout = null; }
                        state._pendingRematchGameKey = null;
                        offerNow.click();
                        recordQueuedMatch();
                    }
                    return;
                }
                const b2 = findCcRequestFrom(listNow);
                if (b2 && state._rematchRequestedKey !== gameKey) {
                    state._rematchRequestedKey = gameKey;
                    state._pendingRematchGameKey = ccScopeKey;
                    b2.click();
                }
            }, rmDelayMsCc);
        }
    }

    if (state.queueTimeout) return;
    const newGameWordRe = /(\bnew\b|play again|\bnuev[oa]s?\b|\bnouve(?:au|lle)s?\b|\bneu(?:e|es|en|er)?\b|\bnov[oa]s?\b|\bnuov[oaie]\b|\bnieuwe?\b|\bnow[ayei]\b|новая|новый|новую|нове|нова|\byeni\b|\bny(?:tt|a|e)?\b|\bnov[áýé]\b|\bnou[ăa]?\b|\búj\b|\buusi\b|\bbaru\b|\bmới\b|新对局|新一局|新游戏|^新\s*\d|新しい|新規|새\s*게임|새\s*대국|جديد|جديدة|नया|नई)/i;
    const excludeBtnRe = /(rematch|revancha|revanche|реванш|rövanş|rövans|rivincita|rewanż|再戦|재대결|再来一局|إعادة|review|revisión|révision|überprüfung|revisão|обзор|inceleme|analy|share|compartir|partager|teilen|partilhar|поделиться|paylaş|close|cerrar|fermer|schließen|fechar|cancel|cancelar|annuler|abbrechen|отмена|iptal|resign|abort|draw|\bnews\b|\bbot\b|\bcoach\b|\blesson|\bpuzzle|\barchive|\bsetting)/i;

    const findCcLiveBtn = () => {
        const containers = Array.from(document.querySelectorAll(
            '[class*="game-over-modal"], [class*="game-over-dialog"], .game-over-modal-shell-container, .game-over-modal-shell-content, .game-over-modal-shell-buttons, .game-over-secondary-actions-row-component, .game-over-modal-content, .game-result-component, [class*="game-over-buttons"], .live-game-buttons-component, [class*="live-game-buttons"], .daily-game-footer-game-over'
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
            if (!b.closest('[class*="game-over-buttons"], .game-over-buttons-component, [class*="game-over-modal"]')) return false;
            const txt = (b.innerText || b.textContent || "").replace(/\s+/g, " ").trim();
            return /\b\d+\s*(?:min|sec|hr|day|m|s|h|dk|мин|сек|分|秒)\b|\b\d+\s*\+\s*\d+\b/i.test(txt);
        }) || null;
    };

    const waitCcQMs = (settings.autoRematch && state._rematchRequestedKey === gameKey) ? Math.max(effCcQDelayMs, rmDelayMsCc + 5000) : effCcQDelayMs;
    if (state._autoQueuedGameKey === gameKey || !findCcLiveBtn()) return;
    state.queueTimeout = setTimeout(() => {
        state.queueTimeout = null;
        if (!settings.autoQueue || !isMultiplayerMode() || state._rematchAccTimeout) return;
        const stillOver = Boolean(
            document.querySelector('.game-result-component, .game-over-modal-content, .daily-game-footer-game-over, [class*="game-over-modal"], [class*="game-over-dialog"], [class*="game-result-"], [class*="game-over-buttons"]') ||
            getActiveGame()?.isGameOver?.()
        );
        if (!stillOver) return;
        if (maxGames > 0 && (state.autoQueuePlayedCount || 0) >= maxGames) { stopAutoQueueLimitReached(); return; }
        const liveBtn = findCcLiveBtn();
        if (liveBtn) {
            state._autoQueuedGameKey = gameKey;
            state._pendingRematchGameKey = null;
            liveBtn.click();
            recordQueuedMatch();
        }
    }, waitCcQMs);
}

function toggleAutoQueue() {
    if (state.newGameObserver) { state.newGameObserver.disconnect(); state.newGameObserver = null; }
    if (state._aqObsTimer) { clearTimeout(state._aqObsTimer); state._aqObsTimer = null; }
    if (state.queueTimeout) { clearTimeout(state.queueTimeout); state.queueTimeout = null; }
    if (state._rematchReqTimeout) { clearTimeout(state._rematchReqTimeout); state._rematchReqTimeout = null; }
    if (state._rematchAccTimeout) { clearTimeout(state._rematchAccTimeout); state._rematchAccTimeout = null; }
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
    gmSave("bot_autoQueuePlayedCount", 0);
    gmSave("bot_pendingRematchPath", "");
    cancelOppTurnPrecompute();
    cancelHoverMove();
    Visuals.removeByType('bestmove');
    Visuals.removeByType('analysis');
    PV.clear();
    GhostBoard.clear();
    PromoVisual.clear();
    const board = state.board || document.querySelector(CONFIG.BOARD_SEL);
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
    let discordToastSeen;
    try { discordToastSeen = GM_getValue(discordToastKey); } catch(_) {}
    if (discordToastSeen === undefined || discordToastSeen === null) discordToastSeen = lsGet(discordToastKey, false);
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
    getAutoQueueDelayMs,
    setAutoQueuePlayedCount,
    updateAutoQueueProgressUI,
    stopAutoQueueLimitReached,
    checkAutoQueue,
    toggleAutoQueue,
    resetSettings
});
