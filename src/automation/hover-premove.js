const { RT } = require("../core/runtime.js");
const { state, settings } = require("../core/state.js");
const { _pageWin, isWcSite, isCgSite, isMobileDevice, isPuzzlePage, isAutoMoveOn, isSimMouseOn, getMainBoardEl, isCcPartnerBoardEl, getActiveGame, isBoardFlipped } = require("../core/config.js");
const { _wsState, _cgDocMoves, _cgDocUps } = require("../hooks/ws-capture.js");
const { stripFenPocket, getRawBoardFEN, sanitizeFEN, fenToBoard64 } = require("../chess/board-fen.js");
const { ChessMini } = require("../chess/chess-mini.js");
const { readRawClocks } = require("../analysis/clocks.js");
const { Visuals, isLiveGameActive } = require("../visuals/visual-manager.js");
const { SimCursor } = require("../visuals/sim-cursor.js");
const { isBlunderGuardActive, PromoVisual } = require("../visuals/grade-promo-visuals.js");
const { getScrambleConfig, getFlagOppConfig, isFlagOppActive, isUserTurn } = require("../analysis/dispatch.js");
const { getEffectiveMouseSettings } = require("../features/studio-mods.js");
const playCgDomClickMove = (...args) => require("./move-executor.js").playCgDomClickMove(...args);
const checkBlunderGuard = (...args) => require("./move-executor.js").checkBlunderGuard(...args);
const findSafeUnguardedMove = (...args) => require("./move-executor.js").findSafeUnguardedMove(...args);
const triggerBlunderGuardPause = (...args) => require("./move-executor.js").triggerBlunderGuardPause(...args);

function nextExecToken() {
    state._moveExecSeq = (state._moveExecSeq || 0) + 1;
    return { seq: state._moveExecSeq, sess: state._gameSessionSeq || 0, path: location.pathname };
}

function isExecActive(tok, opts = {}) {
    if (!tok) return true;
    if ((state._moveExecSeq || 0) !== tok.seq) return false;
    if ((state._gameSessionSeq || 0) !== tok.sess) return false;
    if (tok.path && location.pathname !== tok.path) return false;
    if (opts.checkTurn !== false) {
        const g = getActiveGame();
        if (!g || !isUserTurn(g)) return false;
    }
    if (opts.checkSim && !isSimMouseOn()) return false;
    return true;
}

// Single source of truth for mouse drag/move durations (shared by dispatch lead-time, move-executor, hover & premove).
function computeDragTiming(startPt, fromPt, toPt, boardWidth = 440, opts = {}) {
    const sqW = Math.max(24, (Number.isFinite(boardWidth) && boardWidth > 0 ? boardWidth : 440) / 8);
    const preDist = (startPt && fromPt && Number.isFinite(fromPt.x) && Number.isFinite(startPt.x))
        ? Math.hypot(fromPt.x - startPt.x, fromPt.y - startPt.y) : 100;
    const dragDist = (fromPt && toPt && Number.isFinite(toPt.x) && Number.isFinite(fromPt.x))
        ? Math.hypot(toPt.x - fromPt.x, toPt.y - fromPt.y) : 120;
    const totalDistPx = preDist + dragDist;
    const distRatio = Math.min(1, totalDistPx / Math.max(220, sqW * 11));
    const fitts = (d, base, slope) => base + slope * Math.log2(1 + (Number.isFinite(d) ? d : 120) / sqW);
    const isFs = Boolean(opts.fullSend);
    const isScr = Boolean(opts.isScramble);
    const det = Boolean(opts.deterministic);
    const jit = (spread) => det ? 1.0 : Math.max(0.84, Math.min(1.22, SimCursor._logNorm(1.0, spread)));
    const dwellMult = Math.min(2.0, Math.max(0.3, parseFloat(settings.mmDwellMult) || 1.0));

    let preMs, dragMs, dwellMs, relMs;
    if (isFs) {
        preMs = Math.min(22, Math.max(8, preDist / 16.0));
        dragMs = Math.min(26, Math.max(10, dragDist / 15.0));
        dwellMs = 1;
        relMs = 1;
    } else if (isScr) {
        const sj = det ? 1.0 : Math.max(0.84, Math.min(1.18, SimCursor._logNorm(1.0, 0.10)));
        preMs = Math.min(42, Math.max(10, preDist / 7.0)) * sj;
        dragMs = Math.min(48, Math.max(12, dragDist / 6.5)) * sj;
        dwellMs = det ? 4 : Math.round((2 + Math.random() * 3) * dwellMult);
        relMs = det ? 3 : Math.round(2 + Math.random() * 2);
    } else if (opts.kind === "hover") {
        const hj = det ? 1.0 : SimCursor._clamp(SimCursor._logNorm(1.0, 0.16), 0.78, 1.34);
        preMs = fitts(preDist, 50, 38) * hj;
        dragMs = fitts(dragDist, 54, 40) * hj;
        dwellMs = det ? 26 : Math.round(SimCursor._clamp(SimCursor._logNorm(26, 0.32), 14, 58));
        relMs = det ? 16 : 16;
    } else if (opts.kind === "premove") {
        const ultra = Boolean(opts.ultraFast);
        const fast = Boolean(opts.fast);
        const pj = det ? 1.0 : SimCursor._clamp(SimCursor._logNorm(1.0, 0.15), 0.76, 1.34);
        preMs = ultra ? SimCursor._clamp(preDist / 4.2, 18, 48)
            : (fast ? Math.max(22, preDist / 2.8, fitts(preDist, 16, 20)) : Math.max(40, preDist / 2.0, fitts(preDist, 40, 28)) * pj);
        dragMs = ultra ? SimCursor._clamp(dragDist / 4.0, 20, 52)
            : (fast ? Math.max(26, dragDist / 2.6, fitts(dragDist, 20, 22)) : Math.max(48, dragDist / 1.9, fitts(dragDist, 44, 32)) * pj);
        dwellMs = ultra ? (det ? 5 : Math.round(3 + Math.random() * 4)) : (fast ? (det ? 10 : Math.round(7 + Math.random() * 7)) : (det ? 18 : Math.round(SimCursor._clamp(SimCursor._logNorm(18, 0.32), 10, 42))));
        relMs = ultra ? (det ? 4 : Math.round(3 + Math.random() * 4)) : (fast ? (det ? 8 : Math.round(5 + Math.random() * 6)) : (det ? 14 : Math.round(SimCursor._clamp(SimCursor._logNorm(14, 0.32), 8, 34))));
    } else if (opts.kind === "variant") {
        preMs = Math.max(90, preDist / 1.45, fitts(preDist, 75, 46));
        dragMs = Math.max(105, dragDist / 1.35, fitts(dragDist, 85, 50));
        dwellMs = 28;
        relMs = 26;
    } else {
        preMs = Math.max(110, preDist / 1.25, fitts(preDist, 92, 60)) * jit(0.12);
        dragMs = Math.max(125, dragDist / 1.15, fitts(dragDist, 102, 66)) * jit(0.12);
        dwellMs = det ? 34 : Math.round(Math.min(68, Math.max(20, SimCursor._logNorm(34, 0.30))) * dwellMult);
        relMs = det ? 26 : Math.round(Math.min(54, Math.max(14, SimCursor._logNorm(26, 0.30))));
    }
    let speedDiv = 1.0;
    let settleEstMs = 0;
    if (opts.applySpeed && !isFs && !opts.ultraFast) {
        try {
            const effM = getEffectiveMouseSettings();
            const bio = SimCursor.getBiomechanicalContext();
            speedDiv = Math.min(2.5, Math.max(0.4, parseFloat(effM.mmSpeedMult) || 1.0)) * (bio?.speedFactor || 1.0);
        } catch (_) {}
        if (!isScr && !opts.noSettle && !det) settleEstMs = 12;
    }
    const wallPreMs = Math.max(isFs ? 8 : 18, preMs / speedDiv);
    const wallDragMs = Math.max(isFs ? 8 : 18, dragMs / speedDiv);
    return {
        preMs: opts.applySpeed ? wallPreMs : preMs,
        dragMs: opts.applySpeed ? wallDragMs : dragMs,
        dwellMs,
        relMs,
        totalMs: Math.round(wallPreMs + dwellMs + wallDragMs + relMs + settleEstMs),
        preDist,
        dragDist,
        totalDistPx,
        sqW,
        distRatio
    };
}

// --- BIOMECHANICAL TRAJECTORY DISPATCHER ---
function dispatchCurvedMouseSteps(startPt, endPt, totalMs, onMovePt, onDone, onAbort = null, opts = {}) {
    SimCursor.cancelCoast();
    SimCursor.cancelIdle();
    if (!isSimMouseOn() || !Number.isFinite(endPt?.x) || !Number.isFinite(endPt?.y)) {
        SimCursor.active = false;
        if (onAbort) onAbort();
        else if (Number.isFinite(endPt?.x) && Number.isFinite(endPt?.y) && onDone) onDone();
        return;
    }
    const myGen = (SimCursor._moveGen = (SimCursor._moveGen || 0) + 1);
    const isStillCurrent = () => myGen === SimCursor._moveGen && isSimMouseOn() && (typeof opts.isCurrent !== "function" || opts.isCurrent());
    const liveStart = SimCursor.getLivePt();
    const sx = Number.isFinite(startPt?.x) ? startPt.x : liveStart.x;
    const sy = Number.isFinite(startPt?.y) ? startPt.y : liveStart.y;
    const dx = endPt.x - sx, dy = endPt.y - sy;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) {
        state._simMouse = { x: endPt.x, y: endPt.y, at: performance.now() };
        SimCursor.move(endPt.x, endPt.y, false);
        try { onMovePt(endPt.x, endPt.y); } catch (_) {}
        if (onDone) try { onDone(); } catch (_) {}
        return;
    }

    const isMarkStroke = opts.kind === "mark";
    const effM = getEffectiveMouseSettings();
    const perf = SimCursor.getPerfProfile();
    const bio = SimCursor.getBiomechanicalContext();
    const spdM = Math.min(2.5, Math.max(0.4, parseFloat(effM.mmSpeedMult) || 1.0)) * bio.speedFactor;
    const arcM = Math.min(2.0, Math.max(0.0, parseFloat(effM.mmArcMult) ?? 1.05)) * bio.arcFactor;
    const overProb = Math.min(1.0, Math.max(0.0, (parseFloat(effM.mmOvershootRate) ?? 48) / 100)) * bio.overshootFactor;
    const tremM = Math.min(2.0, Math.max(0.0, parseFloat(effM.mmTremorMult) ?? 1.0)) * bio.tremorFactor * perf.tremorGain;
    const zigPct = isMarkStroke ? 0 : Math.min(100, Math.max(0, parseFloat(effM.mmZigZag) || 0)) / 100;
    const zigAmp = zigPct > 0 ? Math.min(18, dist * 0.085) * zigPct * (0.7 + Math.random() * 0.6) : 0;
    const zigCycles = 2.5 + Math.random() * 2.5;

    const len = dist || 1;
    const ux = dx / len, uy = dy / len;
    const nx = -uy, ny = ux;
    const minDur = opts.ultraFast ? 8 : 18;
    const dur = (Number.isFinite(totalMs) && totalMs > 0) ? Math.max(minDur, (opts.ultraFast || opts.preScaled) ? totalMs : (totalMs / spdM)) : 70;
    const hand = SimCursor._handSide || 1;

    // Dual-pivot anatomical arc model:
    //   short strokes (<= 100px) dominated by wrist arc; long strokes (>= 220px) blend elbow/forearm sweep.
    const elbowBlend = Math.min(1, Math.max(0, (dist - 90) / 180));
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const wristX = vw * (0.5 + 0.22 * hand);
    const wristY = vh * 1.18;
    const elbowX = vw * (0.5 + 0.34 * hand);
    const elbowY = vh * 1.56;
    const pivotX = wristX * (1 - elbowBlend) + elbowX * elbowBlend;
    const pivotY = wristY * (1 - elbowBlend) + elbowY * elbowBlend;
    const rx = sx - pivotX, ry = sy - pivotY;
    const crossPivot = rx * dy - ry * dx;
    const bioSign = crossPivot >= 0 ? -1 : 1;
    const sign = Math.random() < 0.80 ? bioSign : -bioSign;

    // Blend residual velocity for smooth continuous handoff between chained segments (disabled on arrow marks to avoid loop-backs).
    const carryX = isMarkStroke ? 0 : Math.max(-1.2, Math.min(1.2, (SimCursor._vx || 0) * 14));
    const carryY = isMarkStroke ? 0 : Math.max(-1.2, Math.min(1.2, (SimCursor._vy || 0) * 14));
    const arcScale = isMarkStroke
        ? (0.01 + Math.random() * 0.015)
        : (0.035 + Math.random() * 0.09) * (1 + elbowBlend * 0.18);
    const arc1 = sign * Math.min(isMarkStroke ? 5 : 36, dist * arcScale) * arcM;
    const arc2 = sign * Math.min(isMarkStroke ? 3 : 20, dist * (isMarkStroke ? 0.01 : (0.015 + Math.random() * 0.055))) * arcM;
    const t1 = 0.24 + Math.random() * 0.10;
    const t2 = 0.64 + Math.random() * 0.12;

    // Smooth overlapping corrective submovements (gentle human overshoot & soft landing)
    const allowSub1 = perf.maxSubmovements >= 1 && dist >= 80 && Math.random() < overProb && opts.kind !== "mark";
    const allowSub2 = allowSub1 && perf.maxSubmovements >= 2 && dist >= 180 && Math.random() < Math.min(0.32, overProb * 0.45);
    const overMag1 = allowSub1 ? SimCursor._clamp(SimCursor._gauss() * 2.6 + 3.6, -4, 9) : 0;
    const overSide1 = allowSub1 ? SimCursor._clamp(SimCursor._gauss() * 2.2, -5.5, 5.5) : 0;
    const aim1X = endPt.x + ux * overMag1 + nx * overSide1;
    const aim1Y = endPt.y + uy * overMag1 + ny * overSide1;
    const adx1 = aim1X - sx, ady1 = aim1Y - sy;

    const overMag2 = allowSub2 ? SimCursor._clamp(SimCursor._gauss() * 1.1 - 0.9, -3.2, 2.2) : 0;
    const overSide2 = allowSub2 ? SimCursor._clamp(SimCursor._gauss() * 1.0, -2.5, 2.5) : 0;
    const aim2X = endPt.x + ux * overMag2 + nx * overSide2;
    const aim2Y = endPt.y + uy * overMag2 + ny * overSide2;

    const p1x = sx + adx1 * t1 + nx * arc1 + carryX * 10;
    const p1y = sy + ady1 * t1 + ny * arc1 + carryY * 10;
    const p2x = sx + adx1 * t2 + nx * arc2;
    const p2y = sy + ady1 * t2 + ny * arc2;

    const tSub1 = allowSub2 ? (0.52 + Math.random() * 0.08) : (0.58 + Math.random() * 0.12);
    const tSub2 = 0.76 + Math.random() * 0.08;
    const alpha1 = dist >= 150 ? (0.78 + Math.random() * 0.16) : (0.86 + Math.random() * 0.16);
    const alpha2 = 0.85 + Math.random() * 0.14;
    const minJerk = (w) => w * w * w * (10 + w * (-15 + 6 * w));

    const tremorScale = Math.min(0.65, Math.max(0.18, dist / 280)) * tremM * (isMarkStroke ? 0.20 : 1.0);
    const respFreqHz = 1.1 + Math.random() * 0.9;
    const respPhase = Math.random() * Math.PI * 2;
    const settlePauseMs = (!opts.noSettle && allowSub1 && dist >= 120 && dur >= 140) ? Math.round(8 + Math.random() * 14) : 0;

    let tStart = null, prevTs = null, rafId = 0, rafBackupTimer = 0, settleTimer = 0, lastEmitAt = 0;
    let velX = 0, velY = 0, finished = false;
    SimCursor.active = true;
    SimCursor._activeSince = performance.now();

    const cleanupTimers = () => {
        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
        if (rafBackupTimer) { clearTimeout(rafBackupTimer); rafBackupTimer = 0; }
        if (settleTimer) { clearTimeout(settleTimer); settleTimer = 0; }
    };

    const frame = (ts) => {
        if (finished) return;
        rafId = 0;
        if (rafBackupTimer) { clearTimeout(rafBackupTimer); rafBackupTimer = 0; }
        if (!isStillCurrent()) {
            finished = true;
            cleanupTimers();
            if (myGen === SimCursor._moveGen) SimCursor.active = false;
            if (onAbort) try { onAbort(); } catch (_) {}
            return;
        }
        if (document.hidden) {
            finished = true;
            cleanupTimers();
            const fx = Math.round(endPt.x * 2) / 2;
            const fy = Math.round(endPt.y * 2) / 2;
            state._simMouse = { x: fx, y: fy, at: performance.now() };
            if (myGen === SimCursor._moveGen) SimCursor.active = false;
            if (onDone) try { onDone(); } catch (_) {}
            return;
        }
        const now = Number.isFinite(ts) ? ts : performance.now();
        if (tStart === null) { tStart = now; prevTs = now; }
        const dt = Math.max(1, Math.min(50, now - prevTs));
        prevTs = now;
        const rawT = Math.max(0, Math.min(1, (now - tStart) / dur));
        // Natural minimum-jerk sweep with gentle early peak & smooth braking tail
        const warp = Math.pow(rawT, alpha1);
        const s1 = minJerk(Math.max(0, Math.min(1, warp)));
        const omt = 1 - s1;
        const bx = omt * omt * omt * sx + 3 * omt * omt * s1 * p1x + 3 * omt * s1 * s1 * p2x + s1 * s1 * s1 * aim1X;
        const by = omt * omt * omt * sy + 3 * omt * omt * s1 * p1y + 3 * omt * s1 * s1 * p2y + s1 * s1 * s1 * aim1Y;

        let corrX = 0, corrY = 0;
        if (allowSub1 && rawT > tSub1) {
            const u2 = Math.max(0, Math.min(1, (rawT - tSub1) / (1 - tSub1)));
            const s2 = minJerk(Math.pow(u2, alpha2));
            const target1X = allowSub2 ? aim2X : endPt.x;
            const target1Y = allowSub2 ? aim2Y : endPt.y;
            corrX += (target1X - aim1X) * s2;
            corrY += (target1Y - aim1Y) * s2;
        }
        if (allowSub2 && rawT > tSub2) {
            const u3 = Math.max(0, Math.min(1, (rawT - tSub2) / (1 - tSub2)));
            const s3 = minJerk(u3);
            corrX += (endPt.x - aim2X) * s3;
            corrY += (endPt.y - aim2Y) * s3;
        }

        // Subtle low-pass sensor/hand imperfection without high-frequency buzzing wobble
        const ou = SimCursor._stepOU(dt, 0.24 * tremorScale, 72);
        const slowOu = perf.dualTremor ? SimCursor._stepSlowOU(dt, 0.16 * tremorScale, 280) : { x: 0, y: 0 };
        const smoothK = 1 - Math.exp(-dt / 42);
        velX += (ou.x - velX) * smoothK;
        velY += (ou.y - velY) * smoothK;

        const tSec = (now - tStart) * 0.001;
        const respOsc = perf.dualTremor ? Math.sin(tSec * Math.PI * 2 * respFreqHz + respPhase) * 0.18 * tremorScale : 0;
        const env = rawT < 0.98 ? Math.sin(Math.PI * rawT) : 0;
        const zigWave = zigAmp > 0 ? Math.sin(rawT * Math.PI * zigCycles) * zigAmp * env : 0;

        let x = bx + corrX + (velX + slowOu.x * 0.4 + nx * respOsc) * env + nx * zigWave;
        let y = by + corrY + (velY + slowOu.y * 0.4 + ny * respOsc * 0.75) * env + ny * zigWave;

        if (!Number.isFinite(x) || !Number.isFinite(y)) {
            x = endPt.x;
            y = endPt.y;
        }

        // Always render the visual cursor smoothly at full native refresh rate (60/120/144Hz);
        // gate only the synthetic DOM event dispatch cadence.
        const visDt = Math.max(1, dt);
        SimCursor._vx = (x - (state._simMouse?.x ?? x)) / visDt;
        SimCursor._vy = (y - (state._simMouse?.y ?? y)) / visDt;
        state._simMouse = { x, y, at: now };
        SimCursor.move(x, y, true);

        const pollGap = perf.pollMinMs + Math.random() * perf.pollSpanMs;
        if (rawT >= 1 || !lastEmitAt || (now - lastEmitAt) >= pollGap) {
            const qx = Math.round(x * 10) / 10;
            const qy = Math.round(y * 10) / 10;
            lastEmitAt = now;
            try { onMovePt(qx, qy); } catch (_) {}
        }

        if (rawT < 1) {
            rafBackupTimer = setTimeout(() => {
                if (!finished && myGen === SimCursor._moveGen) frame(performance.now());
            }, Math.max(55, Math.min(200, Math.round(dur + 45))));
            rafId = requestAnimationFrame(frame);
        } else {
            const finishAtTarget = () => {
                if (finished) return;
                finished = true;
                cleanupTimers();
                if (!isStillCurrent()) {
                    if (myGen === SimCursor._moveGen) SimCursor.active = false;
                    if (onAbort) try { onAbort(); } catch (_) {}
                    return;
                }
                const fx = Math.round(endPt.x * 2) / 2;
                const fy = Math.round(endPt.y * 2) / 2;
                state._simMouse = { x: fx, y: fy, at: performance.now() };
                SimCursor.move(fx, fy, false);
                if (myGen === SimCursor._moveGen) SimCursor.active = false;
                if (onDone) try { onDone(); } catch (_) {}
            };
            if (settlePauseMs > 0) settleTimer = setTimeout(finishAtTarget, settlePauseMs);
            else finishAtTarget();
        }
    };
    rafBackupTimer = setTimeout(() => {
        if (!finished && myGen === SimCursor._moveGen) frame(performance.now());
    }, Math.max(70, Math.min(220, Math.round(dur + 55))));
    rafId = requestAnimationFrame(frame);
    return myGen;
}

function getActiveBoardEl() {
    if (isCgSite()) {
        return document.querySelector(".puzzle__board cg-board, .puz-board cg-board, .storm__board cg-board, .racer__board cg-board, .round__app__board cg-board, cg-board");
    }
    return (state.board?.isConnected && !isCcPartnerBoardEl(state.board)) ? state.board : getMainBoardEl();
}

// Returns a strictly off-board unplayable point (clamped inside viewport) so an aborted drag can NEVER trigger a legal move.
function getOffBoardCancelPt(boardEl, refPt = null) {
    const b = boardEl || getActiveBoardEl();
    const rect = b?.getBoundingClientRect?.();
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    if (!rect || !rect.width || !rect.height) {
        return { x: Math.max(4, Math.min(vw - 4, 12)), y: Math.max(4, Math.min(vh - 4, 12)) };
    }
    const ry = Number.isFinite(refPt?.y) ? Math.max(rect.top, Math.min(rect.bottom, refPt.y)) : (rect.top + rect.height * 0.5);
    const rx = Number.isFinite(refPt?.x) ? Math.max(rect.left, Math.min(rect.right, refPt.x)) : (rect.left + rect.width * 0.5);
    if (rect.left >= 28) return { x: Math.max(6, rect.left - 24), y: ry };
    if (vw - rect.right >= 28) return { x: Math.min(vw - 6, rect.right + 24), y: ry };
    if (rect.top >= 28) return { x: rx, y: Math.max(6, rect.top - 24) };
    if (vh - rect.bottom >= 28) return { x: rx, y: Math.min(vh - 6, rect.bottom + 24) };
    return { x: Math.max(2, rect.left - 12), y: Math.max(2, rect.top - 12) };
}

function getBoardGridEl(boardEl) {
    if (!boardEl) return null;
    if (boardEl.classList?.contains?.("TheBoard-layers")) {
        const sqLayer = boardEl.querySelector?.(".TheBoard-squares");
        if (sqLayer) {
            const sr = sqLayer.getBoundingClientRect?.();
            if (sr && sr.width >= 64 && sr.height >= 64) return sqLayer;
        }
    }
    return boardEl;
}

function getSqClientPt(boardEl, sq, mode = "center") {
    if (!boardEl || !sq || sq.length < 2) return null;
    const gridEl = getBoardGridEl(boardEl);
    const rect = gridEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const flipped = isBoardFlipped(boardEl);
    const sqW = rect.width / 8, sqH = rect.height / 8;
    const f = sq.charCodeAt(0) - 97, r = parseInt(sq[1], 10) - 1;
    const col = flipped ? (7 - f) : f;
    const row = flipped ? r : (7 - r);
    let ox = 0, oy = 0;
    if (mode === "jitter") {
        ox = ((Math.random() + Math.random()) * 0.5 - 0.5) * sqW * 0.40;
        oy = ((Math.random() + Math.random()) * 0.5 - 0.5) * sqH * 0.40;
    } else if (mode === "hover") {
        const ang = Math.random() * Math.PI * 2;
        const rad = 0.08 + Math.random() * 0.14;
        ox = Math.cos(ang) * sqW * rad;
        oy = Math.sin(ang) * sqH * rad;
    }
    return { x: rect.left + (col + 0.5) * sqW + ox, y: rect.top + (row + 0.5) * sqH + oy };
}

function watchCgPromoChoice(uci) {
    if (!uci || uci.length <= 4) return;
    const pMap = { q: "queen", r: "rook", b: "bishop", n: "knight" };
    const role = pMap[uci[4].toLowerCase()] || "queen";
    const startSess = state._gameSessionSeq || 0;
    const startPath = location.pathname;
    let tries = 0;
    const pollPromo = () => {
        if ((state._gameSessionSeq || 0) !== startSess || location.pathname !== startPath) return;
        const choice = document.querySelector(`#promotion-choice piece.${role}, .promotion-choice piece.${role}`);
        if (choice) {
            if (isSimMouseOn() && !isMobileDevice() && !document.hidden) {
                SimCursor.clickElement(choice, { tag: "promo", fast: true, rawMouseClick: true });
                return;
            }
            const cr = choice.getBoundingClientRect();
            const cx = cr.left + cr.width / 2, cy = cr.top + cr.height / 2;
            const mk = (tp, b) => SimCursor.createMouseEvent(tp, { bubbles: true, cancelable: true, composed: true, view: _pageWin, clientX: cx, clientY: cy, button: 0, buttons: b });
            RT.syntheticActive = true;
            try {
                const md = mk("mousedown", 1), mu = mk("mouseup", 0), ck = mk("click", 0);
                if (md) choice.dispatchEvent(md);
                if (mu) choice.dispatchEvent(mu);
                if (ck) choice.dispatchEvent(ck);
            } finally { RT.syntheticActive = false; }
            return;
        }
        if (++tries < 30) setTimeout(pollPromo, 40);
    };
    setTimeout(pollPromo, 15);
}

function dismissStaleCcPromo() {
    const containers = PromoVisual.findContainers();
    for (const cont of containers) {
        const closeBtn = cont.querySelector(".close-button, [class*='close']");
        if (closeBtn) {
            try { closeBtn.click(); } catch (_) {}
        }
    }
    PromoVisual.clear();
}

function watchCcPromoChoice(uci) {
    if (isCgSite()) return;
    const promoChar = (uci && uci.length > 4) ? uci[4].toLowerCase() : (PromoVisual.getRecommendedPromoChar() || "q");
    const startSess = state._gameSessionSeq || 0;
    const startPath = location.pathname;
    let tries = 0;
    let clickedOnce = false;
    const clickTarget = (target) => {
        const tr = target.getBoundingClientRect();
        if (!tr.width || !tr.height) return false;
        const cx = tr.left + tr.width / 2, cy = tr.top + tr.height / 2;
        const init0 = { bubbles: true, cancelable: true, composed: true, view: _pageWin, clientX: cx, clientY: cy, button: 0, buttons: 0 };
        const init1 = { ...init0, buttons: 1 };
        try {
            const pd = SimCursor.createPointerEvent("pointerdown", { ...init1, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0.5 });
            if (pd) target.dispatchEvent(pd);
            const md = SimCursor.createMouseEvent("mousedown", init1);
            if (md) target.dispatchEvent(md);
            const pu = SimCursor.createPointerEvent("pointerup", { ...init0, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
            if (pu) target.dispatchEvent(pu);
            const mu = SimCursor.createMouseEvent("mouseup", init0);
            if (mu) target.dispatchEvent(mu);
            const ck = SimCursor.createMouseEvent("click", init0);
            if (ck) target.dispatchEvent(ck);
        } catch (_) {}
        return true;
    };
    const pollPromo = () => {
        if ((state._gameSessionSeq || 0) !== startSess || location.pathname !== startPath) return;
        const containers = PromoVisual.findContainers();
        if (containers.length) {
            for (const cont of containers) {
                const target = PromoVisual.matchPieceEl(cont, promoChar);
                if (target) {
                    if (isSimMouseOn() && !isMobileDevice() && !document.hidden && !clickedOnce) {
                        clickedOnce = true;
                        SimCursor.clickElement(target, {
                            tag: "promo",
                            fast: true,
                            rawMouseClick: true,
                            onDone: () => {
                                if ((state._gameSessionSeq || 0) !== startSess || location.pathname !== startPath) return;
                                PromoVisual.clear();
                                setTimeout(() => {
                                    if ((state._gameSessionSeq || 0) !== startSess || location.pathname !== startPath) return;
                                    const stillOpen = PromoVisual.findContainers();
                                    if (stillOpen.length) {
                                        const t2 = PromoVisual.matchPieceEl(stillOpen[0], promoChar);
                                        if (t2) clickTarget(t2);
                                        setTimeout(() => {
                                            if ((state._gameSessionSeq || 0) === startSess && PromoVisual.findContainers().length) dismissStaleCcPromo();
                                        }, 120);
                                    }
                                }, 55);
                            }
                        });
                        return;
                    }
                    if (clickTarget(target)) {
                        PromoVisual.clear();
                        if (!clickedOnce) {
                            clickedOnce = true;
                            setTimeout(() => {
                                if ((state._gameSessionSeq || 0) !== startSess || location.pathname !== startPath) return;
                                const stillOpen = PromoVisual.findContainers();
                                if (stillOpen.length) {
                                    const t2 = PromoVisual.matchPieceEl(stillOpen[0], promoChar);
                                    if (t2) clickTarget(t2);
                                    setTimeout(() => {
                                        if ((state._gameSessionSeq || 0) === startSess && PromoVisual.findContainers().length) dismissStaleCcPromo();
                                    }, 120);
                                }
                            }, 55);
                        }
                        return;
                    }
                }
            }
        }
        if (++tries < 40) setTimeout(pollPromo, 20);
    };
    pollPromo();
}

function findCcHitTarget(boardEl, pt, sq = "", preferPiece = false) {
    if (!boardEl) return document;
    if (preferPiece && sq && sq.length >= 2) {
        const sqNum = (sq.charCodeAt(0) - 96) + "" + sq[1];
        const pieceEl = boardEl.shadowRoot?.querySelector(`.piece.square-${sqNum}`) || boardEl.querySelector(`.piece.square-${sqNum}`);
        if (pieceEl) return pieceEl;
    }
    const isOwnOverlay = (el) => Boolean(el && (el === state._shadowMount || el === state._simCursorMount || el.closest?.(".sf-overlay, .cg-bot-native")));
    const deepHit = (root) => {
        try {
            const el = root?.elementFromPoint?.(pt.x, pt.y);
            if (el && !isOwnOverlay(el) && (el === boardEl || boardEl.contains(el) || boardEl.shadowRoot?.contains(el))) {
                if (el.shadowRoot && el !== boardEl) return deepHit(el.shadowRoot) || el;
                return el;
            }
        } catch (_) {}
        return null;
    };
    let t = deepHit(boardEl.shadowRoot) || deepHit(document);
    if (!t && sq && sq.length >= 2) {
        const sqNum = (sq.charCodeAt(0) - 96) + "" + sq[1];
        t = boardEl.shadowRoot?.querySelector(`.piece.square-${sqNum}`) || boardEl.querySelector(`.piece.square-${sqNum}`);
    }
    return t || boardEl.shadowRoot?.querySelector(".board") || boardEl.querySelector(".board") || boardEl;
}

let _ccRightDragTarget = null;

function dispatchRightClickEvent(boardEl, phase, pt, mods = {}, sqHint = "") {
    if (!boardEl || !pt) return;
    const isDown = phase === "down";
    const isMove = phase === "move";
    const isCancel = phase === "cancel";
    const isEnd = phase === "up" || isCancel;
    // Never emit stray right-drag moves when no right-drag is actually held down.
    if (isMove && !RT.syntheticRightDrag) return;
    const btns = (isDown || isMove) ? 2 : 0;
    const extra = { button: isMove ? 0 : 2, shiftKey: Boolean(mods?.shiftKey), altKey: Boolean(mods?.altKey), ctrlKey: Boolean(mods?.ctrlKey) };
    const pageDoc = _pageWin.document || document;
    RT.syntheticActive = true;
    if (isDown) RT.syntheticRightDrag = true;
    try {
        if (isCgSite()) {
            const target = isDown ? boardEl : pageDoc;
            const evName = isDown ? "mousedown" : (isMove ? "mousemove" : "mouseup");
            const ev = SimCursor.createMouseEvent(evName, SimCursor.makeMouseInit(pt.x, pt.y, btns, true, extra));
            if (ev) target.dispatchEvent(ev);
        } else {
            let target;
            if (isWcSite()) {
                // Keep all right-drag phases on boardEl (matching left-drag and Chess.com) so boardEl always sees move/up/cancel; bubbling reaches document.
                target = (boardEl && boardEl.isConnected !== false) ? boardEl : pageDoc;
            } else if (isDown) {
                target = findCcHitTarget(boardEl, pt, sqHint);
                _ccRightDragTarget = target || boardEl;
            } else {
                target = (_ccRightDragTarget && _ccRightDragTarget.isConnected !== false) ? _ccRightDragTarget : boardEl;
            }
            const init = SimCursor.makeMouseInit(pt.x, pt.y, btns, true, extra);
            const pName = isDown ? "pointerdown" : (isMove ? "pointermove" : (isCancel ? "pointercancel" : "pointerup"));
            const pe = SimCursor.createPointerEvent(pName, { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: btns ? 0.5 : 0 });
            if (pe) target.dispatchEvent(pe);
            const mName = isDown ? "mousedown" : (isMove ? "mousemove" : "mouseup");
            const me = SimCursor.createMouseEvent(mName, init);
            if (me) target.dispatchEvent(me);
            // Guarantee abort/detached release reaches document listeners without double-firing normal bubbling mouseups.
            if (isEnd && pageDoc && pageDoc !== target && (isCancel || target.isConnected === false)) {
                const peD = SimCursor.createPointerEvent(pName, { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
                if (peD) pageDoc.dispatchEvent(peD);
                const meD = SimCursor.createMouseEvent(mName, init);
                if (meD) pageDoc.dispatchEvent(meD);
            }
        }
    } catch (_) {} finally {
        RT.syntheticActive = false;
        if (isEnd) {
            _ccRightDragTarget = null;
            RT.syntheticRightDrag = false;
        }
    }
}

const _ccDragTargets = new Map();

function dispatchBoardHoverPress(boardEl, pt, fromSq = "", ptrOnly = false, dragKey = "primary") {
    if (isCgSite()) {
        const ev = SimCursor.createMouseEvent("mousedown", { bubbles: false, cancelable: true, composed: false, view: _pageWin, clientX: pt.x, clientY: pt.y, button: 0, buttons: 1 });
        if (!ev) return;
        RT.syntheticActive = true;
        try { boardEl.dispatchEvent(ev); } finally { RT.syntheticActive = false; }
        return;
    }
    const target = isWcSite() ? boardEl : findCcHitTarget(boardEl, pt, fromSq, true);
    if (target) _ccDragTargets.set(dragKey, target);
    else _ccDragTargets.delete(dragKey);
    RT.syntheticActive = true;
    try {
        const init = { ...SimCursor.makeMouseInit(pt.x, pt.y, 1, true), button: 0, buttons: 1 };
        const pe = SimCursor.createPointerEvent("pointerdown", { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0.5 });
        if (pe) target.dispatchEvent(pe);
        if (!ptrOnly || !pe) {
            const me = SimCursor.createMouseEvent("mousedown", init);
            if (me) target.dispatchEvent(me);
        }
    } catch (_) {} finally { RT.syntheticActive = false; }
}

function dispatchBoardHoverMove(boardEl, pt, btns = 1, ptrOnly = false, dragKey = "primary") {
    if (isCgSite()) {
        const ev = SimCursor.createMouseEvent("mousemove", { bubbles: false, cancelable: true, composed: false, view: _pageWin, clientX: pt.x, clientY: pt.y, button: 0, buttons: btns });
        if (!ev) return;
        if (btns === 1 && Array.isArray(_cgDocMoves) && _cgDocMoves.length) {
            const pageDoc = _pageWin.document || document;
            RT.syntheticActive = true;
            try { for (const fn of _cgDocMoves.slice()) { try { fn.call(pageDoc, ev); } catch (_) {} } } finally { RT.syntheticActive = false; }
        } else {
            RT.syntheticActive = true;
            try { (btns === 1 ? (_pageWin.document || document) : boardEl).dispatchEvent(ev); } finally { RT.syntheticActive = false; }
        }
        return;
    }
    RT.syntheticActive = true;
    try {
        const saved = _ccDragTargets.get(dragKey);
        const tgt = isWcSite()
            ? boardEl
            : ((btns === 1 && saved && saved.isConnected !== false) ? saved : findCcHitTarget(boardEl, pt, ""));
        const init = { ...SimCursor.makeMouseInit(pt.x, pt.y, btns, true), button: 0, buttons: btns };
        const pe = SimCursor.createPointerEvent("pointermove", { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: btns ? 0.5 : 0 });
        if (pe) tgt.dispatchEvent(pe);
        if (!ptrOnly || !pe) {
            const me = SimCursor.createMouseEvent("mousemove", init);
            if (me) tgt.dispatchEvent(me);
        }
        // World Chess cg-board can track active drags on document/window when pointer exits piece layers.
        if (isWcSite() && btns === 1) {
            const pageDoc = _pageWin.document || document;
            if (pageDoc && pageDoc !== tgt) {
                const peD = SimCursor.createPointerEvent("pointermove", { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0.5 });
                if (peD) pageDoc.dispatchEvent(peD);
                if (!ptrOnly || !peD) {
                    const meD = SimCursor.createMouseEvent("mousemove", init);
                    if (meD) pageDoc.dispatchEvent(meD);
                }
            }
        }
    } catch (_) {} finally { RT.syntheticActive = false; }
}

function dispatchBoardHoverRelease(boardEl, pt, uci = null, emitClick = false, sqHint = "", ptrOnly = false, dragKey = "primary") {
    if (isCgSite()) {
        const ev = SimCursor.createMouseEvent("mouseup", { bubbles: false, cancelable: true, composed: false, view: _pageWin, clientX: pt.x, clientY: pt.y, button: 0, buttons: 0 });
        if (ev) {
            if (Array.isArray(_cgDocUps) && _cgDocUps.length) {
                const pageDoc = _pageWin.document || document;
                RT.syntheticActive = true;
                try { for (const fn of _cgDocUps.slice()) { try { fn.call(pageDoc, ev); } catch (_) {} } } finally { RT.syntheticActive = false; }
            } else {
                RT.syntheticActive = true;
                try { (_pageWin.document || document).dispatchEvent(ev); } finally { RT.syntheticActive = false; }
            }
        }
        if (uci) watchCgPromoChoice(uci);
        return;
    }
    const saved = _ccDragTargets.get(dragKey);
    const capturedTgt = (saved && saved.isConnected !== false) ? saved : null;
    _ccDragTargets.delete(dragKey);
    RT.syntheticActive = true;
    try {
        const tgt = isWcSite() ? boardEl : (capturedTgt || findCcHitTarget(boardEl, pt, sqHint));
        const init = { ...SimCursor.makeMouseInit(pt.x, pt.y, 0, true), button: 0, buttons: 0 };
        const pe = SimCursor.createPointerEvent("pointerup", { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
        if (pe) tgt.dispatchEvent(pe);
        if (!ptrOnly || !pe) {
            const me = SimCursor.createMouseEvent("mouseup", init);
            if (me) tgt.dispatchEvent(me);
            if (emitClick) {
                const ck = SimCursor.createMouseEvent("click", init);
                if (ck) tgt.dispatchEvent(ck);
            }
        }
        if (isWcSite()) {
            const pageDoc = _pageWin.document || document;
            if (pageDoc && pageDoc !== tgt) {
                const peD = SimCursor.createPointerEvent("pointerup", { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
                if (peD) pageDoc.dispatchEvent(peD);
                if (!ptrOnly || !peD) {
                    const meD = SimCursor.createMouseEvent("mouseup", init);
                    if (meD) pageDoc.dispatchEvent(meD);
                }
            }
        }
    } catch (_) {} finally { RT.syntheticActive = false; }
    if (uci && uci.length > 4) {
        if (isWcSite()) require("../chess/worldchess-adapter.js").watchWcPromoChoice(uci);
        else watchCcPromoChoice(uci);
    }
}

function getBoardSelectedSq(boardEl) {
    if (!boardEl) return state._maybeSelectedSq || null;
    if (isCgSite()) {
        const selEl = boardEl.querySelector("square.selected");
        if (!selEl || selEl.style?.display === "none" || getComputedStyle(selEl).display === "none") {
            state._maybeSelectedSq = null;
            return null;
        }
        const rect = boardEl.getBoundingClientRect();
        const sr = selEl.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 && sr.width > 0) {
            const flipped = isBoardFlipped(boardEl);
            const col = Math.min(7, Math.max(0, Math.round((sr.left - rect.left) / (rect.width / 8))));
            const row = Math.min(7, Math.max(0, Math.round((sr.top - rect.top) / (rect.height / 8))));
            const f = flipped ? (7 - col) : col;
            const rankNum = flipped ? (row + 1) : (8 - row);
            return String.fromCharCode(97 + f) + rankNum;
        }
        return state._maybeSelectedSq || null;
    }
    return state._maybeSelectedSq || null;
}

function canPieceReachSqPm(b64, fromSq, toSq) {
    if (!b64 || !fromSq || !toSq || fromSq === toSq) return false;
    const ff = fromSq.charCodeAt(0) - 97, fr = 8 - parseInt(fromSq[1], 10);
    const tf = toSq.charCodeAt(0) - 97, tr = 8 - parseInt(toSq[1], 10);
    const idx = fr * 8 + ff;
    if (idx < 0 || idx > 63 || tf < 0 || tf > 7 || tr < 0 || tr > 7) return false;
    const ch = b64[idx];
    if (!ch || ch === ".") return true;
    const p = ch.toLowerCase();
    const df = Math.abs(tf - ff), dr = Math.abs(tr - fr);
    if (p === "n") return (df === 1 && dr === 2) || (df === 2 && dr === 1);
    if (p === "k") return (df <= 1 && dr <= 1) || (dr === 0 && df === 2);
    if (p === "p") return df <= 1 && dr >= 1 && dr <= 2;
    if (p === "b") return df === dr;
    if (p === "r") return df === 0 || dr === 0;
    if (p === "q") return df === dr || df === 0 || dr === 0;
    return true;
}

function deselectBoardSelection(boardEl, knownSq = null, knownPt = null) {
    if (!boardEl) { state._maybeSelectedSq = null; return false; }
    const selSq = knownSq || getBoardSelectedSq(boardEl);
    if (isCgSite()) {
        const selEl = boardEl.querySelector("square.selected");
        if (!selEl || selEl.style?.display === "none" || getComputedStyle(selEl).display === "none") {
            state._maybeSelectedSq = null;
            return true;
        }
        const pt = knownPt || (selSq ? getSqClientPt(boardEl, selSq, "center") : null);
        if (pt) {
            dispatchBoardHoverPress(boardEl, pt, selSq || "");
            dispatchBoardHoverRelease(boardEl, pt, null);
        }
        const stillEl = boardEl.querySelector("square.selected");
        if (stillEl && stillEl.style?.display !== "none" && getComputedStyle(stillEl).display !== "none") {
            const raw = getRawBoardFEN();
            const b64 = raw ? fenToBoard64(sanitizeFEN(raw)) : null;
            for (let idx = 0; idx < 64; idx++) {
                if (b64 && b64[idx] !== ".") continue;
                const candSq = String.fromCharCode(97 + (idx % 8)) + (8 - Math.floor(idx / 8));
                if (!selSq || !canPieceReachSqPm(b64, selSq, candSq)) {
                    const safePt = getSqClientPt(boardEl, candSq, "center");
                    if (safePt) {
                        dispatchBoardHoverPress(boardEl, safePt, "");
                        dispatchBoardHoverRelease(boardEl, safePt, null);
                    }
                    break;
                }
            }
        }
        const finEl = boardEl.querySelector("square.selected");
        const cleared = !finEl || finEl.style?.display === "none" || getComputedStyle(finEl).display === "none";
        if (cleared) state._maybeSelectedSq = null;
        return cleared;
    }
    if (selSq) {
        const roots = [boardEl, boardEl.shadowRoot].filter(Boolean);
        const sqCode = `${selSq.charCodeAt(0) - 96}${selSq[1]}`;
        const isRedHl = (el) => {
            const bg = (el.style?.backgroundColor || getComputedStyle(el).backgroundColor || "").replace(/\s+/g, "").toLowerCase();
            const m = bg.match(/^rgba?\((\d+),(\d+),(\d+)/);
            return Boolean(m && parseInt(m[1], 10) >= 180 && parseInt(m[2], 10) <= 120 && parseInt(m[3], 10) <= 110);
        };
        let nonRedCount = 0, sqCount = 0;
        for (const root of roots) {
            for (const el of root.querySelectorAll('.highlight[data-test-element="highlight"], .highlight')) {
                if (isRedHl(el)) continue;
                nonRedCount++;
                if (el.classList.contains(`square-${sqCode}`)) sqCount++;
            }
        }
        const actuallySelected = sqCount >= 2 || (sqCount >= 1 && nonRedCount > 2) || (sqCount >= 1 && selSq !== state.oppLastTo && selSq !== state.lastOurTo);
        if (actuallySelected) {
            const pt = knownPt || getSqClientPt(boardEl, selSq, "center");
            if (pt) {
                dispatchBoardHoverPress(boardEl, pt, selSq);
                dispatchBoardHoverRelease(boardEl, pt, null, true, selSq);
            }
        }
    }
    state._maybeSelectedSq = null;
    return true;
}

function clearHoverTimers(hs) {
    if (!hs) return;
    if (hs.breathRaf) { cancelAnimationFrame(hs.breathRaf); hs.breathRaf = 0; }
    if (hs.abandonTimer) { clearTimeout(hs.abandonTimer); hs.abandonTimer = 0; }
    if (hs.dwellTimer) { clearTimeout(hs.dwellTimer); hs.dwellTimer = 0; }
    if (hs.dropTimer) { clearTimeout(hs.dropTimer); hs.dropTimer = 0; }
}

function isFromSqStillOurs(sq) {
    try {
        const raw = getRawBoardFEN();
        const b64 = raw ? fenToBoard64(sanitizeFEN(raw)) : null;
        if (!b64 || !sq || sq.length < 2) return false;
        const idx = (8 - parseInt(sq[1], 10)) * 8 + (sq.charCodeAt(0) - 97);
        if (idx < 0 || idx > 63) return false;
        const ch = b64[idx];
        const myIsW = (state.playingAs !== 2);
        return ch !== "." && (myIsW ? ch === ch.toUpperCase() : ch === ch.toLowerCase());
    } catch (_) { return false; }
}

function cancelHoverMove(opts = {}) {
    const hs = state._hoverState;
    if (!hs) return;
    const smooth = Boolean(opts.smooth && hs.pressed && isSimMouseOn() && !document.hidden);
    const boardEl = hs.boardEl || getActiveBoardEl();
    const fromSq = hs.move.slice(0, 2);

    if (smooth && boardEl) {
        if (hs.phase === "cancelling") return;
        clearHoverTimers(hs);
        hs.phase = "cancelling";
        hs.cancelStartedAt = performance.now();
        const lastPt = SimCursor.getLivePt(boardEl);
        const returnPt = isFromSqStillOurs(fromSq)
            ? {
                x: hs.fromPt.x + SimCursor._clamp(SimCursor._gauss() * 1.6, -4, 4),
                y: hs.fromPt.y + SimCursor._clamp(SimCursor._gauss() * 1.6, -4, 4)
            }
            : getOffBoardCancelPt(boardEl, lastPt);
        const dist = Math.hypot(returnPt.x - lastPt.x, returnPt.y - lastPt.y);
        const backMs = SimCursor._clamp(75 + dist * 0.48, 85, 220);
        hs.moveGen = dispatchCurvedMouseSteps(lastPt, returnPt, backMs,
            (x, y) => { if (state._hoverState === hs && !hs.aborted) dispatchBoardHoverMove(boardEl, { x, y }, 1); },
            () => {
                if (state._hoverState !== hs) return;
                hs.aborted = true;
                clearHoverTimers(hs);
                state._hoverState = null;
                state._hoverDropScheduled = false;
                state._hoverDropScheduledAt = 0;
                if (hs.pressed) {
                    hs.pressed = false;
                    dispatchBoardHoverMove(boardEl, returnPt, 1);
                    dispatchBoardHoverRelease(boardEl, returnPt, null, false, isFromSqStillOurs(fromSq) ? fromSq : "");
                    deselectBoardSelection(boardEl, fromSq, hs.fromPt);
                }
                SimCursor.setDragging(false);
                if (hs.moveGen && SimCursor._moveGen === hs.moveGen) SimCursor.active = false;
                if (opts.onDone) try { opts.onDone(); } catch (_) {}
                else SimCursor.coastFrom(returnPt, returnPt.x - lastPt.x, returnPt.y - lastPt.y, 0.7);
            },
            () => {
                if (state._hoverState === hs) cancelHoverMove({ smooth: false, onDone: opts.onDone });
            },
            { kind: "return", noSettle: true, isCurrent: () => state._hoverState === hs && !hs.aborted }
        );
        return;
    }

    hs.aborted = true;
    clearHoverTimers(hs);
    state._hoverState = null;
    state._hoverDropScheduled = false;
    state._hoverDropScheduledAt = 0;
    if (hs._lockedTurnFen && state.lastSanitizedBoardFEN === hs._lockedTurnFen && !state.isThinking) {
        state.lastSanitizedBoardFEN = "";
        if (state.currentBestMove === hs.move) state.currentBestMove = null;
    }
    if (hs.moveGen && SimCursor._moveGen === hs.moveGen) {
        SimCursor._moveGen = (SimCursor._moveGen || 0) + 1;
        SimCursor.active = false;
    }
    if (boardEl && hs.pressed) {
        hs.pressed = false;
        // Release strictly off-board (unplayable spot) so an aborted hover NEVER triggers an unintended move or snaps onto another square.
        const cancelPt = getOffBoardCancelPt(boardEl, hs.holdPt || hs.fromPt);
        dispatchBoardHoverMove(boardEl, cancelPt, 1);
        dispatchBoardHoverRelease(boardEl, cancelPt, null);
        deselectBoardSelection(boardEl, fromSq, hs.fromPt);
    }
    SimCursor.setDragging(false);
    if (opts.onDone) try { opts.onDone(); } catch (_) {}
}

function scheduleHoverDrop(hs, delayMs = null) {
    if (!hs || hs.aborted || state._hoverState !== hs || state._hoverDropScheduled) return;
    state._hoverDropScheduled = true;
    state._hoverDropScheduledAt = performance.now();
    const wait = (delayMs !== null)
        ? Math.max(0, Math.round(delayMs))
        : (isSimMouseOn() ? Math.round(SimCursor._clamp(SimCursor._logNorm(185, 0.22), 110, 290)) : 0);
    if (hs.dropTimer) clearTimeout(hs.dropTimer);
    hs.dropTimer = setTimeout(() => {
        hs.dropTimer = 0;
        state._hoverDropScheduled = false;
        state._hoverDropScheduledAt = 0;
        const liveG = getActiveGame();
        if (state._hoverState !== hs || hs.aborted || !liveG || !isUserTurn(liveG) || !isSimMouseOn()) {
            if (state._hoverState === hs) cancelHoverMove({ smooth: false });
            return;
        }
        if (!isPuzzlePage() && isBlunderGuardActive(liveG)) {
            const rawDrop = getRawBoardFEN();
            const preDropFen = rawDrop ? sanitizeFEN(rawDrop) : "";
            if (preDropFen) {
                const bg = checkBlunderGuard(hs.move, preDropFen);
                if (bg.triggered) {
                    const safeAlt = findSafeUnguardedMove(preDropFen, hs.move);
                    if (safeAlt?.move) {
                        cancelHoverMove({ smooth: true, onDone: () => require("./move-executor.js").playMove(safeAlt.move, false) });
                    } else {
                        triggerBlunderGuardPause(hs.move, bg.reason);
                    }
                    return;
                }
            }
        }
        completeHoverDrop();
    }, wait);
}

// Redirects a hover currently moving away (putting_back) smoothly back to holdPt when the opponent plays our expected move!
function acceptHoverMove(hs, cleanFen) {
    if (!hs || hs.aborted || state._hoverState !== hs) return;
    hs._lockedTurnFen = cleanFen;
    hs.readyToDrop = true;
    if (hs.abandonTimer) { clearTimeout(hs.abandonTimer); hs.abandonTimer = 0; }
    state.lastSanitizedBoardFEN = cleanFen;
    state.lastSentFEN = cleanFen;
    state.currentBestMove = hs.move;

    if (hs.phase === "holding" || hs.phase === "verifying") {
        hs.phase = "holding";
        scheduleHoverDrop(hs);
        return;
    }
    if (hs.phase === "moving") {
        // Let the smooth in-flight drag arrive at holdPt; completion callback checks hs.readyToDrop and drops immediately!
        return;
    }
    if (hs.phase === "putting_back") {
        const boardEl = hs.boardEl || getActiveBoardEl();
        if (!boardEl) { completeHoverDrop(); return; }
        hs.phase = "moving";
        const curPt = SimCursor.getLivePt(boardEl);
        const dist = Math.hypot(hs.holdPt.x - curPt.x, hs.holdPt.y - curPt.y);
        const revMs = SimCursor._clamp(60 + dist * 0.44, 65, 195);
        const hsIsCurrent = () => state._hoverState === hs && !hs.aborted;
        hs.moveGen = dispatchCurvedMouseSteps(curPt, hs.holdPt, revMs,
            (x, y) => { if (hsIsCurrent()) dispatchBoardHoverMove(boardEl, { x, y }, 1); },
            () => {
                if (!hsIsCurrent()) return;
                hs.phase = "holding";
                scheduleHoverDrop(hs, Math.round(SimCursor._clamp(SimCursor._logNorm(115, 0.22), 60, 185)));
            },
            () => { if (state._hoverState === hs) cancelHoverMove({ smooth: false }); },
            { kind: "drag", noSettle: true, isCurrent: hsIsCurrent }
        );
    }
}

function completeHoverDrop(moveOverride = null, opts = {}) {
    const hs = state._hoverState;
    if (!hs) return;
    const uci = moveOverride || hs.move;
    const fromSq = uci.slice(0, 2);
    const toSq = uci.slice(2, 4);
    const game = getActiveGame();
    const boardEl = hs.boardEl || getActiveBoardEl();
    const preRaw = getRawBoardFEN();
    const preFen = preRaw ? sanitizeFEN(preRaw) : "";
    if (!isPuzzlePage() && isBlunderGuardActive(game) && preFen && game && isUserTurn(game)) {
        const bg = checkBlunderGuard(uci, preFen);
        if (bg.triggered) {
            const safeAlt = !opts.isManual ? findSafeUnguardedMove(preFen, uci) : null;
            if (safeAlt?.move) {
                hs.aborted = true;
                clearHoverTimers(hs);
                state._hoverState = null;
                state._hoverDropScheduled = false;
                state._hoverDropScheduledAt = 0;
                if (hs.pressed) {
                    const cancelPt = getOffBoardCancelPt(boardEl, hs.holdPt || hs.fromPt);
                    dispatchBoardHoverMove(boardEl, cancelPt, 1);
                    dispatchBoardHoverRelease(boardEl, cancelPt, null);
                    deselectBoardSelection(boardEl, uci.slice(0, 2), hs.fromPt);
                }
                SimCursor.setDragging(false);
                SimCursor.active = false;
                require("./move-executor.js").playMove(safeAlt.move, false);
            } else {
                triggerBlunderGuardPause(uci, bg.reason);
            }
            return;
        }
    }
    hs.aborted = true;
    clearHoverTimers(hs);
    state._hoverState = null;
    state._hoverDropScheduled = false;
    state._hoverDropScheduledAt = 0;

    if (!game || !isUserTurn(game) || !boardEl) {
        SimCursor.setDragging(false);
        SimCursor.active = false;
        state.lastSanitizedBoardFEN = "";
        return;
    }
    if (preFen) {
        state.lastSanitizedBoardFEN = preFen;
        state.lastSentFEN = preFen;
    }
    // Always clamp drop inside the destination square so breathing drift can never drop onto an adjacent square.
    const destCenter = getSqClientPt(boardEl, toSq, "center") || hs.holdPt;
    const rect = boardEl.getBoundingClientRect();
    const sqW = rect.width > 0 ? rect.width / 8 : 64;
    const curPt = SimCursor.getLivePt(boardEl);
    const dropPt = (Math.hypot(curPt.x - destCenter.x, curPt.y - destCenter.y) <= sqW * 0.28)
        ? { x: curPt.x, y: curPt.y }
        : {
            x: destCenter.x + SimCursor._clamp(curPt.x - destCenter.x, -sqW * 0.22, sqW * 0.22),
            y: destCenter.y + SimCursor._clamp(curPt.y - destCenter.y, -sqW * 0.22, sqW * 0.22)
        };

    Visuals.onMovePlayed();
    SimCursor.abortMarkings();
    SimCursor.clearThinkMarkings(boardEl, { skipDomClear: true });
    state.currentBestMove = null;
    state.pendingManualMove = false;
    const myFlightId = performance.now();
    state._playMoveInFlight = myFlightId;

    // Synchronize exact drag coordinate immediately before release!
    if (hs.pressed) {
        dispatchBoardHoverMove(boardEl, dropPt, 1);
        dispatchBoardHoverRelease(boardEl, dropPt, uci, false, toSq);
    }
    SimCursor.setDragging(false);
    SimCursor.active = false;
    SimCursor.coastFrom(dropPt, dropPt.x - hs.fromPt.x, dropPt.y - hs.fromPt.y);

    // Zero-snapback Chess.com commit: if pre-turn drag handle was invalidated by opponent's move, commit immediately on the same frame with animate:false.
    if (!isCgSite() && !isWcSite() && typeof game.getLegalMoves === "function") {
        const afterDropRaw = getRawBoardFEN();
        const afterDropBoard = afterDropRaw ? stripFenPocket(sanitizeFEN(afterDropRaw)) : "";
        const preBoard = preFen ? stripFenPocket(preFen) : "";
        if (!preBoard || afterDropBoard === preBoard) {
            const promo = uci.length > 4 ? uci[4].toLowerCase() : "";
            const legals = game.getLegalMoves();
            const m = legals.find(x => x.from === fromSq && x.to === toSq && (!promo || !x.promotion || String(x.promotion).toLowerCase() === promo))
                || legals.find(x => x.from === fromSq && x.to === toSq);
            if (m) {
                const payload = { ...m, animate: false, userGenerated: true };
                const resolvedPromo = promo || (m.promotion ? String(m.promotion).toLowerCase() : "");
                if (resolvedPromo) payload.promotion = resolvedPromo;
                try {
                    game.move(payload);
                    if (payload.promotion) watchCcPromoChoice(fromSq + toSq + payload.promotion);
                } catch (_) {}
            }
        }
        setTimeout(() => {
            if (state._playMoveInFlight === myFlightId) state._playMoveInFlight = 0;
            if (PromoVisual.findContainers().length > 0) dismissStaleCcPromo();
            const chkRaw = getRawBoardFEN();
            const chkFen = chkRaw ? sanitizeFEN(chkRaw) : "";
            if (preFen && !isStartPosFen(preFen) && !hasActivePremove(boardEl) && stripFenPocket(chkFen) === stripFenPocket(preFen) && isUserTurn(getActiveGame())) {
                state.lastSanitizedBoardFEN = "";
            }
        }, 120);
        return;
    }

    // Lichess fast verification: if Chessground dropped the drag during turn swap, send WS immediately (55ms, not 240ms!).
    setTimeout(() => {
        const liveG = getActiveGame();
        const nowRaw = getRawBoardFEN();
        const nowFen = nowRaw ? sanitizeFEN(nowRaw) : "";
        const wsSent = Boolean(
            _wsState.lastClientMove &&
            _wsState.lastClientMove.ws === _wsState.liveWs &&
            (performance.now() - _wsState.lastClientMove.at) < 1200 &&
            _wsState.lastClientMove.uci?.slice(0, 4) === uci.slice(0, 4)
        );
        if (!liveG || !isUserTurn(liveG) || hasActivePremove(boardEl) || wsSent || !preFen || stripFenPocket(nowFen) !== stripFenPocket(preFen)) {
            if (state._playMoveInFlight === myFlightId) state._playMoveInFlight = 0;
            return;
        }
        if (document.querySelector("#promotion-choice, .promotion-choice")) {
            watchCgPromoChoice(uci);
        } else if (getBoardSelectedSq(boardEl) === fromSq) {
            dispatchBoardHoverPress(boardEl, dropPt, toSq);
            dispatchBoardHoverRelease(boardEl, dropPt, uci);
        } else if (_wsState.liveWs && _wsState.liveWs.readyState === 1) {
            _wsState.ack = (_wsState.ack || 0) + 1;
            try { _wsState.liveWs.send(JSON.stringify({ t: "move", d: { u: uci, a: _wsState.ack } })); } catch (_) { playCgDomClickMove(uci, false); }
        } else {
            playCgDomClickMove(uci, false);
        }
        setTimeout(() => {
            if (state._playMoveInFlight === myFlightId) state._playMoveInFlight = 0;
            const checkRaw = getRawBoardFEN();
            const checkFen = checkRaw ? sanitizeFEN(checkRaw) : "";
            if (preFen && !isStartPosFen(preFen) && !hasActivePremove(boardEl) && stripFenPocket(checkFen) === stripFenPocket(preFen) && isUserTurn(getActiveGame())) {
                state.lastSanitizedBoardFEN = "";
            }
        }, 160);
    }, uci.length > 4 ? 140 : 55);
}

function isStartPosFen(fen) {
    return Boolean(fen && String(fen).startsWith("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR"));
}

function isPremoveBlockingTurn() {
    return performance.now() < (state._premoveGraceUntil || 0) && hasActivePremove(getActiveBoardEl());
}

function hasActivePremove(boardEl, uci = "") {
    if (!boardEl) return false;
    if (isCgSite()) {
        const pmEls = boardEl.querySelectorAll("square.current-premove, square.premove-dest, square.premove");
        for (const pmEl of pmEls) {
            if (pmEl && pmEl.style?.display !== "none" && getComputedStyle(pmEl).display !== "none") return true;
        }
        return false;
    }
    if (isWcSite()) {
        const pmEls = boardEl.querySelectorAll?.('.cg-highlight--premove, [data-cg-type="premove"], .cg-premove') || [];
        for (const pmEl of pmEls) {
            if (pmEl && pmEl.style?.display !== "none" && getComputedStyle(pmEl).display !== "none") return true;
        }
        return false;
    }
    const g = getActiveGame();
    if (typeof g?.getPremoves === "function" && g.getPremoves().length > 0) return true;
    if (Array.isArray(g?.premoves) && g.premoves.length > 0) return true;
    if (typeof g?.premoves?.getAll === "function" && g.premoves.getAll().length > 0) return true;
    if (typeof g?.premoves?.queue?.length === "number" && g.premoves.queue.length > 0) return true;
    if (typeof g?.premoves?.premoves?.length === "number" && g.premoves.premoves.length > 0) return true;
    if (typeof g?.premoves?.list?.length === "number" && g.premoves.list.length > 0) return true;
    if (typeof g?.premoves?.moves?.length === "number" && g.premoves.moves.length > 0) return true;

    const roots = [boardEl, boardEl.shadowRoot].filter(Boolean);
    const sqCode = (sq) => (sq && sq.length >= 2) ? `${sq.charCodeAt(0) - 96}${sq[1]}` : "";
    const fCode = sqCode(uci.slice(0, 2));
    const tCode = sqCode(uci.slice(2, 4));
    const isRedPm = (el) => {
        const rawBg = el.style?.backgroundColor || "";
        const compBg = (!rawBg || rawBg.includes("var(")) ? (getComputedStyle(el).backgroundColor || "") : rawBg;
        const bg = compBg.replace(/\s+/g, "").toLowerCase();
        if (bg === "#f42a32" || bg === "rgb(244,42,50)" || bg.startsWith("rgba(244,42,50,")) return true;
        // Strict Chess.com premove red (#f42a32); excludes right-click highlight red (#eb6150 / rgb(235,97,80)).
        const m = bg.match(/^rgba?\((\d+),(\d+),(\d+)/);
        return Boolean(m && parseInt(m[1], 10) >= 235 && parseInt(m[2], 10) <= 52 && parseInt(m[3], 10) <= 58);
    };
    for (const root of roots) {
        if (root.querySelector('[class*="premove"], [data-test-element*="premove"]')) return true;
        const highlights = Array.from(root.querySelectorAll('.highlight[data-test-element="highlight"], .highlight'));
        const redHighlights = highlights.filter(isRedPm);
        if (redHighlights.length >= 2) return true;
        if (fCode && tCode && redHighlights.some(el => el.classList.contains(`square-${fCode}`) || el.classList.contains(`square-${tCode}`))) return true;
    }
    return false;
}

function startHoverMove(uci, oppFen, opts = {}) {
    if (isMobileDevice() || !settings.autoHover || state._hoverState || state._premoveState || state._premovePlaced || SimCursor.active || SimCursor.dragging || SimCursor._attempt || SimCursor._activeMark || !isLiveGameActive() || !isSimMouseOn() || isUserTurn(getActiveGame()) || document.hidden) return;
    if (settings.scrambleMode) {
        const hvClks = readRawClocks(getActiveGame());
        const hvSide = (oppFen?.split(" ")[1] === "w") ? "b" : "w";
        const hvMyMs = hvClks ? (hvSide === "w" ? hvClks.wMs : hvClks.bMs) : Infinity;
        if (hvMyMs <= getScrambleConfig().threshMs) return;
    }
    const boardEl = getActiveBoardEl();
    if (!boardEl || hasActivePremove(boardEl)) return;
    const rect = boardEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const fromSq = uci.slice(0, 2), toSq = uci.slice(2, 4);
    if (!isFromSqStillOurs(fromSq)) return;
    const curStart = SimCursor.getLivePt(boardEl);
    const fromPt = SimCursor.sqToClientPt(fromSq, 0.42, curStart, false, 0.24) || getSqClientPt(boardEl, fromSq, "jitter");
    const holdPt = SimCursor.sqToClientPt(toSq, 0.40, fromPt, false, 0.22) || getSqClientPt(boardEl, toSq, "hover");
    if (!fromPt || !holdPt) return;

    const hs = {
        move: uci,
        oppFen,
        fromPt,
        holdPt,
        boardEl,
        phase: "moving",
        pressed: false,
        aborted: false,
        readyToDrop: false,
        startedAt: performance.now(),
        breathRaf: 0,
        abandonTimer: 0,
        dwellTimer: 0,
        dropTimer: 0,
        isUnconditional: opts.isUnconditional !== undefined ? Boolean(opts.isUnconditional) : true,
        expectedNextFens: opts.expectedNextFens || null
    };
    state._hoverState = hs;
    SimCursor.cancelCoast();
    SimCursor.cancelIdle();

    const sqW = rect.width / 8;
    const fitts = (d, b, s) => b + s * Math.log2(1 + (Number.isFinite(d) ? d : 120) / Math.max(24, sqW));
    const hvTiming = computeDragTiming(curStart, fromPt, holdPt, rect.width, { kind: "hover" });
    const preMs = hvTiming.preMs, dragMs = hvTiming.dragMs, dwellMs = hvTiming.dwellMs;
    const fromSlip = {
        x: fromPt.x + (0.4 + Math.random() * 1.2) * (SimCursor._handSide || 1),
        y: fromPt.y + (0.6 + Math.random() * 1.4)
    };

    const startHoldBreath = () => {
        let prevTs = performance.now();
        let lastEmit = 0;
        let anchorX = hs.holdPt.x, anchorY = hs.holdPt.y;
        let nextShiftAt = prevTs + 1200 + Math.random() * 1600;
        const maxDrift = Math.max(4, sqW * 0.14);
        const breathFrame = (ts) => {
            if (state._hoverState !== hs || hs.aborted || (hs.phase !== "holding" && hs.phase !== "verifying") || document.hidden || !isSimMouseOn()) {
                hs.breathRaf = 0;
                return;
            }
            const now = Number.isFinite(ts) ? ts : performance.now();
            const dt = now - prevTs;
            prevTs = now;
            if (now >= nextShiftAt) {
                nextShiftAt = now + 1300 + Math.random() * 1800;
                anchorX = hs.holdPt.x + SimCursor._clamp(SimCursor._gauss() * 2.2, -maxDrift, maxDrift);
                anchorY = hs.holdPt.y + SimCursor._clamp(SimCursor._gauss() * 2.2, -maxDrift, maxDrift);
            }
            const ou = SimCursor._stepOU(dt, 0.50, 68);
            const x = hs.holdPt.x + SimCursor._clamp((anchorX - hs.holdPt.x) + ou.x, -maxDrift, maxDrift);
            const y = hs.holdPt.y + SimCursor._clamp((anchorY - hs.holdPt.y) + ou.y, -maxDrift, maxDrift);
            state._simMouse = { x, y, at: now };
            SimCursor.move(x, y, false);
            if ((now - lastEmit) >= 44) {
                lastEmit = now;
                dispatchBoardHoverMove(boardEl, { x, y }, 1);
            }
            hs.breathRaf = requestAnimationFrame(breathFrame);
        };
        hs.breathRaf = requestAnimationFrame(breathFrame);
        hs.abandonTimer = setTimeout(() => {
            if (state._hoverState !== hs || hs.phase !== "holding" || hs.aborted || hs.readyToDrop || isUserTurn(getActiveGame()) || !isSimMouseOn()) return;
            if (hs.breathRaf) { cancelAnimationFrame(hs.breathRaf); hs.breathRaf = 0; }
            hs.phase = "putting_back";
            const lastPt = SimCursor.getLivePt(boardEl);
            const putBackPt = {
                x: hs.fromPt.x + SimCursor._clamp(SimCursor._gauss() * 1.8, -4, 4),
                y: hs.fromPt.y + SimCursor._clamp(SimCursor._gauss() * 1.8, -4, 4)
            };
            const backMs = fitts(Math.hypot(putBackPt.x - lastPt.x, putBackPt.y - lastPt.y), 52, 38) * SimCursor._clamp(SimCursor._logNorm(1.0, 0.14), 0.8, 1.28);
            dispatchCurvedMouseSteps(lastPt, putBackPt, backMs,
                (x, y) => dispatchBoardHoverMove(boardEl, { x, y }, 1),
                () => {
                    if (state._hoverState !== hs || hs.aborted) return;
                    if (hs.readyToDrop && isUserTurn(getActiveGame())) {
                        acceptHoverMove(hs, sanitizeFEN(getRawBoardFEN()));
                        return;
                    }
                    hs.aborted = true;
                    clearHoverTimers(hs);
                    state._hoverState = null;
                    if (hs.pressed) {
                        hs.pressed = false;
                        dispatchBoardHoverMove(boardEl, putBackPt, 1);
                        dispatchBoardHoverRelease(boardEl, putBackPt, null, false, fromSq);
                        deselectBoardSelection(boardEl, fromSq, putBackPt);
                    }
                    SimCursor.setDragging(false);
                    SimCursor.active = false;
                    SimCursor.coastFrom(putBackPt, putBackPt.x - lastPt.x, putBackPt.y - lastPt.y, 0.7);
                },
                () => { if (state._hoverState === hs) cancelHoverMove({ smooth: false }); },
                { kind: "return" }
            );
        }, Math.round(3800 + Math.random() * 4200));
    };

    SimCursor.setDragging(false);
    const hsIsCurrent = () => state._hoverState === hs && !hs.aborted && isLiveGameActive() && isSimMouseOn();
    hs.moveGen = dispatchCurvedMouseSteps(curStart, fromPt, preMs,
        (x, y) => { if (hsIsCurrent()) dispatchBoardHoverMove(boardEl, { x, y }, 0); },
        () => {
            if (!hsIsCurrent() || hasActivePremove(boardEl)) {
                if (state._hoverState === hs) cancelHoverMove({ smooth: false });
                return;
            }
            if (isUserTurn(getActiveGame()) && !hs.readyToDrop) {
                const curRaw = getRawBoardFEN();
                const curClean = curRaw ? sanitizeFEN(curRaw) : "";
                let okNow = false;
                try { okNow = Boolean(curClean && new ChessMini(curClean).moveUCI(hs.move)); } catch (_) {}
                const boardKey = curClean ? curClean.split(" ")[0] : "";
                const expNow = Boolean(hs.isUnconditional || (hs.expectedNextFens && boardKey && hs.expectedNextFens.has(boardKey)));
                if (!okNow) {
                    if (state._hoverState === hs) { clearHoverTimers(hs); state._hoverState = null; }
                    SimCursor.setDragging(false);
                    SimCursor.active = false;
                    return;
                }
                if (expNow) hs.readyToDrop = true;
            }
            const prevSel = getBoardSelectedSq(boardEl);
            if (prevSel) {
                const b64Cur = fenToBoard64(oppFen);
                if (prevSel !== fromSq) deselectBoardSelection(boardEl, prevSel);
                const remSel = getBoardSelectedSq(boardEl);
                if (remSel && remSel !== fromSq && canPieceReachSqPm(b64Cur, remSel, fromSq)) {
                    if (state._hoverState === hs) cancelHoverMove({ smooth: false });
                    return;
                }
            }
            SimCursor.setDragging(true);
            state._maybeSelectedSq = fromSq;
            dispatchBoardHoverPress(boardEl, fromPt, fromSq);
            hs.pressed = true;
            hs.dwellTimer = setTimeout(() => {
                if (state._hoverState !== hs || hs.aborted || !isLiveGameActive() || !isSimMouseOn()) {
                    if (state._hoverState === hs) cancelHoverMove({ smooth: false });
                    return;
                }
                dispatchBoardHoverMove(boardEl, fromSlip, 1);
                hs.moveGen = dispatchCurvedMouseSteps(fromSlip, holdPt, dragMs,
                    (x, y) => { if (hsIsCurrent()) dispatchBoardHoverMove(boardEl, { x, y }, 1); },
                    () => {
                        if (!hsIsCurrent()) {
                            if (state._hoverState === hs) cancelHoverMove({ smooth: false });
                            return;
                        }
                        if (isUserTurn(getActiveGame())) {
                            const curRaw = getRawBoardFEN();
                            const curClean = curRaw ? sanitizeFEN(curRaw) : "";
                            const boardKey = curClean ? curClean.split(" ")[0] : "";
                            const matchesExp = Boolean(hs.readyToDrop || hs.isUnconditional || (hs.expectedNextFens && boardKey && hs.expectedNextFens.has(boardKey)));
                            let ok = false;
                            try { ok = Boolean(curClean && new ChessMini(curClean).moveUCI(hs.move)); } catch (_) {}
                            if (!ok) {
                                cancelHoverMove({ smooth: true });
                                return;
                            }
                            if (matchesExp) {
                                hs.phase = "holding";
                                startHoldBreath();
                                scheduleHoverDrop(hs, Math.round(SimCursor._clamp(SimCursor._logNorm(120, 0.22), 65, 195)));
                                return;
                            }
                            // Unexpected opponent move where hovered move is still legal: hold steadily & verify via engine!
                            hs.phase = "verifying";
                            startHoldBreath();
                            return;
                        }
                        hs.phase = "holding";
                        startHoldBreath();
                    },
                    () => { if (state._hoverState === hs) cancelHoverMove({ smooth: false }); },
                    { kind: "drag", isCurrent: hsIsCurrent }
                );
            }, dwellMs);
        },
        () => { if (state._hoverState === hs) cancelHoverMove({ smooth: false }); },
        { kind: "hover", isCurrent: hsIsCurrent }
    );
}

function clearPendingPremove() {
    const pend = state._premovePending;
    state._premovePending = null;
    const pm = pend?.pm;
    if (!pm) return;
    pm.aborted = true;
    if (pm.stepTimer) { clearTimeout(pm.stepTimer); pm.stepTimer = 0; }
    if (pm.verifyTimer) { clearTimeout(pm.verifyTimer); pm.verifyTimer = 0; }
    if (pm.pressed && pm.boardEl) {
        pm.pressed = false;
        const cancelPt = getOffBoardCancelPt(pm.boardEl, pm.fromPt);
        dispatchBoardHoverMove(pm.boardEl, cancelPt, 1);
        dispatchBoardHoverRelease(pm.boardEl, cancelPt, null);
        deselectBoardSelection(pm.boardEl, pm.fromSq || null, pm.fromPt);
    }
}

// --- ROCK-SOLID PREMOVE ENGINE (ZERO TELEPORT + ANTI-TOGGLE LICHESS VERIFICATION) ---
function tryPremoveMove(uci, oppFen) {
    if (state._premoveState || state._hoverState || state._premovePlaced || state._premovePending || state._pmAttemptedOppFen === oppFen || !isLiveGameActive() || !isAutoMoveOn() || isUserTurn(getActiveGame()) || document.hidden) return;
    const boardEl = getActiveBoardEl();
    if (!boardEl || hasActivePremove(boardEl, uci)) return;
    const rect = boardEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const fromSq = uci.slice(0, 2), toSq = uci.slice(2, 4);
    const fromPt = getSqClientPt(boardEl, fromSq, "jitter");
    const toPt = getSqClientPt(boardEl, toSq, "jitter");
    if (!fromPt || !toPt) return;
    const oppSidePm0 = (oppFen?.split(" ")[1]) || "w";
    const mySidePm0 = oppSidePm0 === "w" ? "b" : "w";
    const liveB64Pm = fenToBoard64(oppFen);
    const pmFromIdx = (8 - parseInt(fromSq[1], 10)) * 8 + (fromSq.charCodeAt(0) - 97);
    const pmPieceCh = (liveB64Pm && pmFromIdx >= 0 && pmFromIdx < 64) ? liveB64Pm[pmFromIdx] : ".";
    if (isSimMouseOn() && (pmPieceCh === "." || (mySidePm0 === "w" ? pmPieceCh !== pmPieceCh.toUpperCase() : pmPieceCh !== pmPieceCh.toLowerCase()))) return;
    state._pmAttemptedOppFen = oppFen;
    const clocksPm0 = readRawClocks(getActiveGame());
    const myMsPm0 = clocksPm0 ? (mySidePm0 === "w" ? clocksPm0.wMs : clocksPm0.bMs) : 60000;
    const scrCfgPm0 = getScrambleConfig();
    const isFlagPm0 = Boolean(isFlagOppActive(clocksPm0, mySidePm0));
    const isScrPm0 = Boolean((settings.scrambleMode && clocksPm0 && myMsPm0 <= scrCfgPm0.threshMs) || isFlagPm0);
    // Keep Full Send mouse-driven with fast curved SimCursor trajectories whenever Sim Mouse is ON.
    const instantScrPm = Boolean(isScrPm0 && !isSimMouseOn() && (isFlagPm0 || settings.scramblePremoveMode === "fullsend" || myMsPm0 <= 6000 || scrCfgPm0.maxMs <= 120));

    const verifyPremovePlaced = (pmObj, retryOnMiss = true, promoWaits = 0, pollRound = 0) => {
        const isStillCurrent = () => Boolean(!pmObj.aborted && state._premovePending?.pm === pmObj);
        const clearOwnPending = () => {
            if (state._premovePending?.pm === pmObj) state._premovePending = null;
        };
        const waitMs = instantScrPm
            ? (isCgSite() ? (pollRound === 0 ? 45 : 70) : (pollRound === 0 ? 28 : 45))
            : (isCgSite() ? (pollRound === 0 ? 95 : 130) : (pollRound === 0 ? 55 : 90));
        pmObj.verifyTimer = setTimeout(() => {
            pmObj.verifyTimer = 0;
            if (!isStillCurrent() || !isLiveGameActive() || !settings.autoPremove || !isAutoMoveOn()) {
                clearOwnPending();
                return;
            }
            const curRaw = getRawBoardFEN();
            const curFen = curRaw ? sanitizeFEN(curRaw) : "";
            if (isUserTurn(getActiveGame()) || curFen !== oppFen) {
                clearOwnPending();
                if (!isCgSite() && PromoVisual.findContainers().length > 0) dismissStaleCcPromo();
                return;
            }
            if (PromoVisual.findContainers().length > 0 && promoWaits < 5) {
                if (uci.length > 4 && !isCgSite()) watchCcPromoChoice(uci);
                verifyPremovePlaced(pmObj, retryOnMiss, promoWaits + 1, pollRound);
                return;
            }
            if (hasActivePremove(boardEl, uci)) {
                clearOwnPending();
                state._premovePlaced = { move: uci, oppFen };
                return;
            }
            // Give Lichess Chessground a second rAF/DOM check BEFORE ever retrying (prevents toggling off a valid premove!)
            if (isCgSite() && pollRound === 0) {
                verifyPremovePlaced(pmObj, retryOnMiss, promoWaits, 1);
                return;
            }
            if (retryOnMiss && !state._pmRetriedThisTurn && !hasActivePremove(boardEl)) {
                state._pmRetriedThisTurn = true;
                if (isCgSite()) {
                    // Atomic drag retry on Lichess: clears any stale selection first, then does mousedown -> 3 moves -> mouseup.
                    const prevSel = getBoardSelectedSq(boardEl);
                    if (prevSel) deselectBoardSelection(boardEl, prevSel);
                    dispatchBoardHoverPress(boardEl, fromPt, fromSq);
                    pmObj.pressed = true;
                    pmObj.stepTimer = setTimeout(() => {
                        pmObj.stepTimer = 0;
                        const rNow = getRawBoardFEN();
                        if (!isStillCurrent() || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isAutoMoveOn() || !rNow || sanitizeFEN(rNow) !== oppFen) {
                            if (pmObj.pressed) {
                                pmObj.pressed = false;
                                const cancelPt = getOffBoardCancelPt(boardEl, fromPt);
                                dispatchBoardHoverMove(boardEl, cancelPt, 1);
                                dispatchBoardHoverRelease(boardEl, cancelPt, null);
                            }
                            clearOwnPending();
                            return;
                        }
                        const m1 = { x: fromPt.x + (toPt.x - fromPt.x) * 0.35, y: fromPt.y + (toPt.y - fromPt.y) * 0.35 };
                        const m2 = { x: fromPt.x + (toPt.x - fromPt.x) * 0.72, y: fromPt.y + (toPt.y - fromPt.y) * 0.72 };
                        dispatchBoardHoverMove(boardEl, m1, 1);
                        dispatchBoardHoverMove(boardEl, m2, 1);
                        dispatchBoardHoverMove(boardEl, toPt, 1);
                        pmObj.pressed = false;
                        dispatchBoardHoverRelease(boardEl, toPt, uci);
                        pmObj.verifyTimer = setTimeout(() => {
                            pmObj.verifyTimer = 0;
                            if (!isStillCurrent()) return;
                            clearOwnPending();
                            if (!isLiveGameActive() || isUserTurn(getActiveGame()) || !isAutoMoveOn()) return;
                            const r2 = getRawBoardFEN();
                            if (r2 && sanitizeFEN(r2) === oppFen && hasActivePremove(boardEl, uci)) {
                                state._premovePlaced = { move: uci, oppFen };
                            } else if (isScrPm0 && state._pmAttemptedOppFen === oppFen && !hasActivePremove(boardEl)) {
                                state._pmAttemptedOppFen = "";
                                state._pmRetryAfter = performance.now() + 180;
                            }
                        }, 110);
                    }, 22);
                } else {
                    dispatchBoardHoverPress(boardEl, fromPt, fromSq, true);
                    pmObj.pressed = true;
                    pmObj.stepTimer = setTimeout(() => {
                        pmObj.stepTimer = 0;
                        const rNow = getRawBoardFEN();
                        if (!isStillCurrent() || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isAutoMoveOn() || !rNow || sanitizeFEN(rNow) !== oppFen) {
                            if (pmObj.pressed) {
                                pmObj.pressed = false;
                                const cancelPt = getOffBoardCancelPt(boardEl, fromPt);
                                dispatchBoardHoverMove(boardEl, cancelPt, 1, true);
                                dispatchBoardHoverRelease(boardEl, cancelPt, null, false, "", true);
                            }
                            clearOwnPending();
                            return;
                        }
                        dispatchBoardHoverMove(boardEl, { x: (fromPt.x + toPt.x) / 2, y: (fromPt.y + toPt.y) / 2 }, 1, true);
                        dispatchBoardHoverMove(boardEl, toPt, 1, true);
                        pmObj.pressed = false;
                        dispatchBoardHoverRelease(boardEl, toPt, uci, false, toSq, true);
                        pmObj.verifyTimer = setTimeout(() => {
                            pmObj.verifyTimer = 0;
                            if (!isStillCurrent()) return;
                            clearOwnPending();
                            if (!isLiveGameActive() || isUserTurn(getActiveGame()) || !isAutoMoveOn()) return;
                            const r2 = getRawBoardFEN();
                            if (r2 && sanitizeFEN(r2) === oppFen && hasActivePremove(boardEl, uci)) {
                                state._premovePlaced = { move: uci, oppFen };
                            } else if (isScrPm0 && state._pmAttemptedOppFen === oppFen && !hasActivePremove(boardEl)) {
                                state._pmAttemptedOppFen = "";
                                state._pmRetryAfter = performance.now() + 180;
                            }
                        }, 65);
                    }, 16);
                }
                return;
            }
            clearOwnPending();
            if (isScrPm0 && state._pmAttemptedOppFen === oppFen && !hasActivePremove(boardEl)) {
                state._pmAttemptedOppFen = "";
                state._pmRetryAfter = performance.now() + 180;
            }
        }, waitMs);
    };

    const fireInstantClickClick = (pmObj) => {
        const stepGapCg = instantScrPm ? 12 : 22;
        const stepGapCc = instantScrPm ? 8 : 14;
        if (isCgSite()) {
            const prevSel = getBoardSelectedSq(boardEl);
            if (prevSel && prevSel !== fromSq) deselectBoardSelection(boardEl, prevSel);
            if (getBoardSelectedSq(boardEl) !== fromSq) {
                state._maybeSelectedSq = fromSq;
                dispatchBoardHoverPress(boardEl, fromPt, fromSq);
                dispatchBoardHoverRelease(boardEl, fromPt, null);
            }
            pmObj.stepTimer = setTimeout(() => {
                pmObj.stepTimer = 0;
                if (state._premoveState !== pmObj || pmObj.aborted || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isAutoMoveOn()) {
                    deselectBoardSelection(boardEl, fromSq, fromPt);
                    if (state._premoveState === pmObj) state._premoveState = null;
                    if (state._pmAttemptedOppFen === oppFen) state._pmAttemptedOppFen = "";
                    return;
                }
                // If selection didn't take on Lichess yet, re-select once cleanly before clicking destination!
                if (getBoardSelectedSq(boardEl) !== fromSq) {
                    dispatchBoardHoverPress(boardEl, fromPt, fromSq);
                    dispatchBoardHoverRelease(boardEl, fromPt, null);
                    pmObj.stepTimer = setTimeout(() => {
                        pmObj.stepTimer = 0;
                        if (state._premoveState !== pmObj || pmObj.aborted || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isAutoMoveOn()) {
                            deselectBoardSelection(boardEl, fromSq, fromPt);
                            if (state._premoveState === pmObj) state._premoveState = null;
                            if (state._pmAttemptedOppFen === oppFen) state._pmAttemptedOppFen = "";
                            return;
                        }
                        state._maybeSelectedSq = null;
                        pmObj.released = true;
                        dispatchBoardHoverPress(boardEl, toPt, "");
                        dispatchBoardHoverRelease(boardEl, toPt, uci);
                        state._premovePending = { move: uci, oppFen, at: performance.now(), pm: pmObj };
                        if (state._premoveState === pmObj) state._premoveState = null;
                        verifyPremovePlaced(pmObj, true);
                    }, stepGapCg);
                    return;
                }
                state._maybeSelectedSq = null;
                pmObj.released = true;
                dispatchBoardHoverPress(boardEl, toPt, "");
                dispatchBoardHoverRelease(boardEl, toPt, uci);
                state._premovePending = { move: uci, oppFen, at: performance.now(), pm: pmObj };
                if (state._premoveState === pmObj) state._premoveState = null;
                verifyPremovePlaced(pmObj, true);
            }, stepGapCg);
        } else {
            state._maybeSelectedSq = fromSq;
            dispatchBoardHoverPress(boardEl, fromPt, fromSq, true);
            dispatchBoardHoverRelease(boardEl, fromPt, null, false, fromSq, true);
            pmObj.stepTimer = setTimeout(() => {
                pmObj.stepTimer = 0;
                if (state._premoveState !== pmObj || pmObj.aborted || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isAutoMoveOn()) {
                    deselectBoardSelection(boardEl, fromSq, fromPt);
                    if (state._premoveState === pmObj) state._premoveState = null;
                    if (state._pmAttemptedOppFen === oppFen) state._pmAttemptedOppFen = "";
                    return;
                }
                state._maybeSelectedSq = null;
                pmObj.released = true;
                dispatchBoardHoverPress(boardEl, toPt, toSq, true);
                dispatchBoardHoverRelease(boardEl, toPt, uci, false, toSq, true);
                state._premovePending = { move: uci, oppFen, at: performance.now(), pm: pmObj };
                if (state._premoveState === pmObj) state._premoveState = null;
                verifyPremovePlaced(pmObj, true);
            }, stepGapCc);
        }
    };

    if (!isSimMouseOn() || instantScrPm) {
        if (instantScrPm) { SimCursor.abortMarkings(); SimCursor.cancelCoast(); SimCursor.cancelIdle(); }
        const pmDirect = { move: uci, oppFen, boardEl, fromPt, toPt, fromSq, pressed: false, released: false, aborted: false, startedAt: performance.now(), stepTimer: 0, verifyTimer: 0 };
        state._premoveState = pmDirect;
        fireInstantClickClick(pmDirect);
        return;
    }

    const pm = { move: uci, oppFen, boardEl, fromPt, toPt, fromSq, pressed: false, released: false, aborted: false, startedAt: performance.now(), stepTimer: 0, verifyTimer: 0 };
    state._premoveState = pm;
    const hadPressedMark = SimCursor.abortMarkings();
    SimCursor.cancelCoast();
    SimCursor.cancelIdle();
    const mySidePm = mySidePm0;

    const curStart = SimCursor.getLivePt(boardEl);
    const clocksPm = readRawClocks(getActiveGame());
    const myMsPm = clocksPm ? (mySidePm === "w" ? clocksPm.wMs : clocksPm.bMs) : 60000;
    const flagPmActive = Boolean(isFlagOppActive(clocksPm, mySidePm));
    const fastPm = Boolean(flagPmActive || (clocksPm && myMsPm <= Math.max(15000, getScrambleConfig().threshMs)));
    const ultraFastPm = Boolean(flagPmActive || (fastPm && (getScrambleConfig().minMs <= 450 || settings.scramblePremoveMode === "fullsend")));
    const isFullSendPm = Boolean(settings.scramblePremoveMode === "fullsend");
    const pmTiming = computeDragTiming(curStart, fromPt, toPt, rect.width, { kind: "premove", fullSend: isFullSendPm, ultraFast: ultraFastPm, fast: fastPm });
    const preMs = pmTiming.preMs, dragMs = pmTiming.dragMs, pmDwellMs = pmTiming.dwellMs, pmRelMs = pmTiming.relMs;
    const pmSlip = { x: fromPt.x + (0.4 + Math.random() * 1.2) * (SimCursor._handSide || 1), y: fromPt.y + (0.5 + Math.random() * 1.4) };

    const abortPm = () => {
        if (pm.aborted) return;
        pm.aborted = true;
        if (pm.stepTimer) { clearTimeout(pm.stepTimer); pm.stepTimer = 0; }
        if (pm.verifyTimer) { clearTimeout(pm.verifyTimer); pm.verifyTimer = 0; }
        const ownsCursor = (state._premoveState === pm);
        if (pm.moveGen && SimCursor._moveGen === pm.moveGen) {
            SimCursor._moveGen = (SimCursor._moveGen || 0) + 1;
            SimCursor.active = false;
        }
        if (pm.pressed) {
            pm.pressed = false;
            // Release off-board safely so an aborted premove drag never leaves a wrong premove or stale selection.
            const cancelPt = getOffBoardCancelPt(boardEl, fromPt);
            dispatchBoardHoverMove(boardEl, cancelPt, 1);
            dispatchBoardHoverRelease(boardEl, cancelPt, null);
            deselectBoardSelection(boardEl, fromSq, fromPt);
        }
        if (ownsCursor) {
            state._premoveState = null;
            if (!state._playMoveInFlight && !state._hoverState) {
                SimCursor.setDragging(false);
                if (!SimCursor._moveGen || pm.moveGen === SimCursor._moveGen) SimCursor.active = false;
            }
        }
        if (!pm.released && state._pmAttemptedOppFen === oppFen) {
            state._pmAttemptedOppFen = "";
        }
    };

    const startCurvedPm = () => {
        if (state._premoveState !== pm || pm.aborted || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isSimMouseOn()) {
            abortPm();
            return;
        }
        const pmIsCurrent = () => state._premoveState === pm && !pm.aborted && isLiveGameActive() && !isUserTurn(getActiveGame()) && isSimMouseOn();
        // Always use a curved smooth trajectory when Sim Mouse is ON — even during fast scramble premoves (NO teleporting!).
        SimCursor.setDragging(false);
        pm.moveGen = dispatchCurvedMouseSteps(SimCursor.getLivePt(boardEl), fromPt, preMs,
            (x, y) => { if (pmIsCurrent()) dispatchBoardHoverMove(boardEl, { x, y }, 0); },
            () => {
                if (!pmIsCurrent()) {
                    abortPm();
                    return;
                }
                const prevSelPm = getBoardSelectedSq(boardEl);
                if (prevSelPm) deselectBoardSelection(boardEl, prevSelPm);
                const remSelPm = getBoardSelectedSq(boardEl);
                if (remSelPm && remSelPm !== fromSq && canPieceReachSqPm(liveB64Pm, remSelPm, fromSq)) {
                    abortPm();
                    return;
                }
                SimCursor.setDragging(true);
                state._maybeSelectedSq = fromSq;
                dispatchBoardHoverPress(boardEl, fromPt, fromSq);
                pm.pressed = true;
                pm.stepTimer = setTimeout(() => {
                    if (!pmIsCurrent()) {
                        abortPm();
                        return;
                    }
                    dispatchBoardHoverMove(boardEl, pmSlip, 1);
                    pm.moveGen = dispatchCurvedMouseSteps(pmSlip, toPt, dragMs,
                        (x, y) => { if (pmIsCurrent()) dispatchBoardHoverMove(boardEl, { x, y }, 1); },
                        () => {
                            if (!pmIsCurrent()) {
                                abortPm();
                                return;
                            }
                            pm.stepTimer = setTimeout(() => {
                                if (!pmIsCurrent()) {
                                    abortPm();
                                    return;
                                }
                                const pmRelPt = { x: toPt.x + SimCursor._gauss() * 0.65, y: toPt.y + 0.4 + Math.random() * 0.7 };
                                pm.pressed = false;
                                pm.released = true;
                                state._maybeSelectedSq = null;
                                dispatchBoardHoverMove(boardEl, pmRelPt, 1);
                                dispatchBoardHoverRelease(boardEl, pmRelPt, uci, false, toSq);
                                state._premovePending = { move: uci, oppFen, at: performance.now(), pm };
                                SimCursor.setDragging(false);
                                SimCursor.active = false;
                                SimCursor.coastFrom(pmRelPt, pmRelPt.x - fromPt.x, pmRelPt.y - fromPt.y, fastPm ? 1.25 : 0.9);
                                if (state._premoveState === pm) state._premoveState = null;
                                verifyPremovePlaced(pm, true);
                            }, pmRelMs);
                        },
                        abortPm,
                        { kind: "drag", noSettle: fastPm || isFullSendPm, ultraFast: isFullSendPm, isCurrent: pmIsCurrent }
                    );
                }, pmDwellMs);
            },
            abortPm,
            { kind: "move", noSettle: fastPm || isFullSendPm, ultraFast: isFullSendPm, isCurrent: pmIsCurrent }
        );
    };
    // Give Chessground/Chess.com one short beat to settle an aborted right-drag before starting the premove drag.
    if (hadPressedMark) pm.stepTimer = setTimeout(startCurvedPm, 35);
    else startCurvedPm();
}

Object.assign(exports, {
    nextExecToken,
    isExecActive,
    computeDragTiming,
    dispatchCurvedMouseSteps,
    getActiveBoardEl,
    getBoardGridEl,
    getOffBoardCancelPt,
    getSqClientPt,
    watchCgPromoChoice,
    dismissStaleCcPromo,
    watchCcPromoChoice,
    findCcHitTarget,
    dispatchRightClickEvent,
    dispatchBoardHoverPress,
    dispatchBoardHoverMove,
    dispatchBoardHoverRelease,
    getBoardSelectedSq,
    canPieceReachSqPm,
    deselectBoardSelection,
    cancelHoverMove,
    acceptHoverMove,
    completeHoverDrop,
    isStartPosFen,
    isPremoveBlockingTurn,
    hasActivePremove,
    clearPendingPremove,
    startHoverMove,
    tryPremoveMove
});