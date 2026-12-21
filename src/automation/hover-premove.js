const { RT } = require("../core/runtime.js");
const { state, settings } = require("../core/state.js");
const { _pageWin, isCgSite, isPuzzlePage, isAutoMoveOn, isSimMouseOn, getActiveGame, isBoardFlipped } = require("../core/config.js");
const { _wsState, _cgDocMoves, _cgDocUps } = require("../hooks/ws-capture.js");
const { getRawBoardFEN, sanitizeFEN, fenToBoard64 } = require("../chess/board-fen.js");
const { ChessMini } = require("../chess/chess-mini.js");
const { readRawClocks } = require("../analysis/clocks.js");
const { Visuals, isLiveGameActive } = require("../visuals/visual-manager.js");
const { SimCursor } = require("../visuals/sim-cursor.js");
const { PromoVisual } = require("../visuals/grade-promo-visuals.js");
const { getScrambleConfig, isUserTurn } = require("../analysis/dispatch.js");
const { getEffectiveMouseSettings } = require("../features/studio-mods.js");
const playCgDomClickMove = (...args) => require("./move-executor.js").playCgDomClickMove(...args);

function dispatchCurvedMouseSteps(startPt, endPt, totalMs, onMovePt, onDone, onAbort = null) {
    SimCursor.cancelCoast();
    SimCursor.cancelIdle();
    if (!isSimMouseOn() || !Number.isFinite(endPt?.x) || !Number.isFinite(endPt?.y)) {
        SimCursor.active = false;
        if (onAbort) onAbort();
        else if (Number.isFinite(endPt?.x) && Number.isFinite(endPt?.y) && onDone) onDone();
        return;
    }
    const myGen = (SimCursor._moveGen = (SimCursor._moveGen || 0) + 1);
    const sx = Number.isFinite(startPt?.x) ? startPt.x : endPt.x;
    const sy = Number.isFinite(startPt?.y) ? startPt.y : endPt.y;
    const dx = endPt.x - sx, dy = endPt.y - sy;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) {
        state._simMouse = { x: endPt.x, y: endPt.y, at: performance.now() };
        SimCursor.move(endPt.x, endPt.y, false);
        onMovePt(endPt.x, endPt.y);
        if (onDone) onDone();
        return;
    }
    const effM = getEffectiveMouseSettings();
    const spdM = Math.min(2.5, Math.max(0.4, parseFloat(effM.mmSpeedMult) || 1.0));
    const arcM = Math.min(2.0, Math.max(0.0, parseFloat(effM.mmArcMult) ?? 1.05));
    const overProb = Math.min(1.0, Math.max(0.0, (parseFloat(effM.mmOvershootRate) ?? 48) / 100));
    const tremM = Math.min(2.0, Math.max(0.0, parseFloat(effM.mmTremorMult) ?? 1.0));
    const zigPct = Math.min(100, Math.max(0, parseFloat(effM.mmZigZag) || 0)) / 100;
    const zigAmp = zigPct > 0 ? Math.min(18, dist * 0.085) * zigPct * (0.7 + Math.random() * 0.6) : 0;
    const zigCycles = 2.5 + Math.random() * 2.5;
    const len = dist || 1;
    const ux = dx / len, uy = dy / len;
    const nx = -uy, ny = ux;
    const dur = (Number.isFinite(totalMs) && totalMs > 0) ? Math.max(16, totalMs / spdM) : 70;

    // Biomechanical wrist-pivot arc bias (consistent handedness + natural variation)
    const wristX = (window.innerWidth || 1280) * (0.5 + 0.24 * SimCursor._handSide);
    const wristY = (window.innerHeight || 720) * 1.24;
    const rx = sx - wristX, ry = sy - wristY;
    const crossWrist = rx * dy - ry * dx;
    const bioSign = crossWrist >= 0 ? -1 : 1;
    const sign = Math.random() < 0.78 ? bioSign : -bioSign;
    const arc1 = sign * Math.min(42, dist * (0.05 + Math.random() * 0.14)) * arcM;
    const arc2 = (Math.random() < 0.68 ? sign : -sign) * Math.min(26, dist * (0.02 + Math.random() * 0.09)) * arcM;
    const t1 = 0.16 + Math.random() * 0.14;
    const t2 = 0.60 + Math.random() * 0.18;

    // Meyer overlapping submovement: primary ballistic impulse + smooth corrective submovement
    const hasSubmovement = dist >= 68 && Math.random() < overProb;
    const overMag = hasSubmovement ? (SimCursor._gauss() * 4.5 + 4.5) : 0;
    const overSide = hasSubmovement ? (SimCursor._gauss() * 3.8) : 0;
    const aimX = endPt.x + ux * overMag + nx * overSide;
    const aimY = endPt.y + uy * overMag + ny * overSide;
    const adx = aimX - sx, ady = aimY - sy;
    const p1x = sx + adx * t1 + nx * arc1;
    const p1y = sy + ady * t1 + ny * arc1;
    const p2x = sx + adx * t2 + nx * arc2;
    const p2y = sy + ady * t2 + ny * arc2;

    const tSub = 0.54 + Math.random() * 0.18;
    // Biomechanical asymmetric velocity skew + secondary corrective micro-impulse
    const alpha1 = dist >= 160 ? (0.58 + Math.random() * 0.18) : (0.76 + Math.random() * 0.18);
    const alpha2 = 0.72 + Math.random() * 0.18;
    const minJerk = (w) => w * w * w * (10 + w * (-15 + 6 * w));
    const tremorScale = Math.min(1.2, Math.max(0.42, dist / 155)) * tremM;
    const tremorFreqHz = 7.8 + Math.random() * 4.4;
    const tremorPhase = Math.random() * Math.PI * 2;
    const driftFreq = 1.6 + Math.random() * 1.4;
    const driftPhase = Math.random() * Math.PI * 2;
    // Subtle natural micro-hesitation midpoint & jittered polling cadence
    const wobbleAmp = Math.min(3.4, dist * 0.018) * (0.55 + Math.random() * 0.75) * Math.max(0.25, arcM);
    const settlePauseMs = dist >= 90 && dur >= 90 ? Math.round(14 + Math.random() * 28) : 0;
    let tStart = null, prevTs = null, rafBackupTimer = 0, lastEmitAt = 0;
    let velX = 0, velY = 0;
    SimCursor.active = true;
    SimCursor._activeSince = performance.now();

    const frame = (ts) => {
        if (rafBackupTimer) { clearTimeout(rafBackupTimer); rafBackupTimer = 0; }
        if (myGen !== SimCursor._moveGen || !isSimMouseOn() || isPuzzlePage()) {
            SimCursor.active = false;
            SimCursor.setDragging(false);
            if (onAbort) try { onAbort(); } catch (_) {}
            return;
        }
        const now = Number.isFinite(ts) ? ts : performance.now();
        if (tStart === null) { tStart = now; prevTs = now; }
        const dt = Math.max(1, Math.min(50, now - prevTs));
        prevTs = now;
        const rawT = Math.max(0, Math.min(1, (now - tStart) / dur));
        // Slight organic timing warp prevents mathematically uniform speed curves
        const warp = Math.pow(rawT, alpha1) + Math.sin(rawT * Math.PI * 2) * 0.018 * (1 - rawT);
        const s1 = minJerk(Math.max(0, Math.min(1, warp)));
        const omt = 1 - s1;
        const bx = omt * omt * omt * sx + 3 * omt * omt * s1 * p1x + 3 * omt * s1 * s1 * p2x + s1 * s1 * s1 * aimX;
        const by = omt * omt * omt * sy + 3 * omt * omt * s1 * p1y + 3 * omt * s1 * s1 * p2y + s1 * s1 * s1 * aimY;

        let corrX = 0, corrY = 0;
        if (hasSubmovement && rawT > tSub) {
            const u2 = Math.max(0, Math.min(1, (rawT - tSub) / (1 - tSub)));
            // Ease-out-expo landing mimics real visual-feedback fingertip braking
            const s2 = 0.65 * minJerk(Math.pow(u2, alpha2)) + 0.35 * (1 - Math.pow(2, -7.5 * u2));
            corrX = (endPt.x - aimX) * Math.min(1, s2);
            corrY = (endPt.y - aimY) * Math.min(1, s2);
        }

        // Low-pass filtered Ornstein-Uhlenbeck velocity drift for smooth organic hand motion
        const ou = SimCursor._stepOU(dt, 0.72 * tremorScale, 52);
        const smoothK = 1 - Math.exp(-dt / 26);
        velX += (ou.x - velX) * smoothK;
        velY += (ou.y - velY) * smoothK;
        const physOsc = Math.sin((now - tStart) * 0.001 * Math.PI * 2 * tremorFreqHz + tremorPhase) * 0.42 * tremorScale;
        const slowWob = Math.sin(rawT * Math.PI * driftFreq + driftPhase) * wobbleAmp * Math.sin(Math.PI * rawT);
        const env = rawT < 0.97 ? (0.12 + 0.88 * Math.sin(Math.PI * s1)) * Math.max(0, 1 - Math.max(0, (rawT - 0.80) / 0.20)) : 0;
        const zigWave = zigAmp > 0 ? Math.sin(rawT * Math.PI * zigCycles) * zigAmp * Math.sin(Math.PI * rawT) : 0;
        let x = bx + corrX + (velX + nx * physOsc) * env + nx * (zigWave + slowWob);
        let y = by + corrY + (velY + ny * physOsc * 0.65) * env + ny * (zigWave + slowWob * 0.65);

        if (!Number.isFinite(x) || !Number.isFinite(y)) {
            x = endPt.x;
            y = endPt.y;
        }
        // Real HID mice report integer/half-pixel steps with minor polling jitter
        const qx = Math.round(x * 2) / 2;
        const qy = Math.round(y * 2) / 2;
        const pollGap = 6 + Math.random() * 7;
        if (rawT >= 1 || !lastEmitAt || (now - lastEmitAt) >= pollGap) {
            lastEmitAt = now;
            state._simMouse = { x: qx, y: qy, at: now };
            SimCursor.move(qx, qy, true);
            try { onMovePt(qx, qy); } catch (_) {}
        }

        if (rawT < 1) {
            rafBackupTimer = setTimeout(() => {
                if (myGen === SimCursor._moveGen) frame(performance.now());
            }, Math.max(60, Math.min(220, Math.round(dur + 45))));
            requestAnimationFrame(frame);
        } else {
            const finishAtTarget = () => {
                if (myGen !== SimCursor._moveGen) return;
                const fx = Math.round(endPt.x * 2) / 2;
                const fy = Math.round(endPt.y * 2) / 2;
                state._simMouse = { x: fx, y: fy, at: performance.now() };
                SimCursor.move(fx, fy, false);
                SimCursor.active = false;
                if (onDone) try { onDone(); } catch (_) {}
            };
            if (settlePauseMs > 0) setTimeout(finishAtTarget, settlePauseMs);
            else finishAtTarget();
        }
    };
    rafBackupTimer = setTimeout(() => {
        if (myGen === SimCursor._moveGen) frame(performance.now());
    }, Math.max(80, Math.min(240, Math.round(dur + 60))));
    requestAnimationFrame(frame);
}

function getActiveBoardEl() {
    if (isCgSite()) {
        return document.querySelector(".puzzle__board cg-board, .puz-board cg-board, .storm__board cg-board, .racer__board cg-board, .round__app__board cg-board, cg-board");
    }
    return state.board || document.querySelector("chess-board#board-primary, wc-chess-board#board-primary, chess-board, wc-chess-board");
}

function getSqClientPt(boardEl, sq, mode = "center") {
    if (!boardEl || !sq || sq.length < 2) return null;
    const rect = boardEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const flipped = isBoardFlipped(boardEl);
    const sqW = rect.width / 8, sqH = rect.height / 8;
    const f = sq.charCodeAt(0) - 97, r = parseInt(sq[1], 10) - 1;
    const col = flipped ? (7 - f) : f;
    const row = flipped ? r : (7 - r);
    let ox = 0, oy = 0;
    if (mode === "jitter") {
        ox = ((Math.random() + Math.random()) * 0.5 - 0.5) * sqW * 0.44;
        oy = ((Math.random() + Math.random()) * 0.5 - 0.5) * sqH * 0.44;
    } else if (mode === "hover") {
        const ang = Math.random() * Math.PI * 2;
        const rad = 0.14 + Math.random() * 0.18;
        ox = Math.cos(ang) * sqW * rad;
        oy = Math.sin(ang) * sqH * rad;
    }
    return { x: rect.left + (col + 0.5) * sqW + ox, y: rect.top + (row + 0.5) * sqH + oy };
}

function watchCgPromoChoice(uci) {
    if (!uci || uci.length <= 4) return;
    const pMap = { q: "queen", r: "rook", b: "bishop", n: "knight" };
    const role = pMap[uci[4].toLowerCase()] || "queen";
    const ME = _pageWin.MouseEvent || MouseEvent;
    let tries = 0;
    const pollPromo = () => {
        const choice = document.querySelector(`#promotion-choice piece.${role}, .promotion-choice piece.${role}`);
        if (choice) {
            const cr = choice.getBoundingClientRect();
            const cx = cr.left + cr.width / 2, cy = cr.top + cr.height / 2;
            const mk = (tp, b) => {
                const ev = new ME(tp, { bubbles: true, cancelable: true, composed: true, view: _pageWin, clientX: cx, clientY: cy, button: 0, buttons: b });
                ev._sfSim = true;
                return ev;
            };
            RT.syntheticActive = true;
            try {
                choice.dispatchEvent(mk("mousedown", 1));
                choice.dispatchEvent(mk("mouseup", 0));
                choice.dispatchEvent(mk("click", 0));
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
    const ME = _pageWin.MouseEvent || MouseEvent;
    const PE = _pageWin.PointerEvent || PointerEvent;
    let tries = 0;
    let clickedOnce = false;
    const clickTarget = (target) => {
        const tr = target.getBoundingClientRect();
        if (!tr.width || !tr.height) return false;
        const cx = tr.left + tr.width / 2, cy = tr.top + tr.height / 2;
        const init0 = { bubbles: true, cancelable: true, composed: true, view: _pageWin, clientX: cx, clientY: cy, button: 0, buttons: 0 };
        const init1 = { ...init0, buttons: 1 };
        try {
            if (typeof PE === "function") {
                const pd = new PE("pointerdown", { ...init1, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0.5 });
                pd._sfSim = true;
                target.dispatchEvent(pd);
            }
            const md = new ME("mousedown", init1);
            md._sfSim = true;
            target.dispatchEvent(md);
            if (typeof PE === "function") {
                const pu = new PE("pointerup", { ...init0, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
                pu._sfSim = true;
                target.dispatchEvent(pu);
            }
            const mu = new ME("mouseup", init0);
            mu._sfSim = true;
            target.dispatchEvent(mu);
            const ck = new ME("click", init0);
            ck._sfSim = true;
            target.dispatchEvent(ck);
        } catch (_) {}
        return true;
    };
    const pollPromo = () => {
        const containers = PromoVisual.findContainers();
        if (containers.length) {
            for (const cont of containers) {
                const target = PromoVisual.matchPieceEl(cont, promoChar);
                if (target && clickTarget(target)) {
                    PromoVisual.clear();
                    if (!clickedOnce) {
                        clickedOnce = true;
                        setTimeout(() => {
                            const stillOpen = PromoVisual.findContainers();
                            if (stillOpen.length) {
                                const t2 = PromoVisual.matchPieceEl(stillOpen[0], promoChar);
                                if (t2) clickTarget(t2);
                                setTimeout(() => {
                                    if (PromoVisual.findContainers().length) dismissStaleCcPromo();
                                }, 120);
                            }
                        }, 55);
                    }
                    return;
                }
            }
        }
        if (++tries < 40) setTimeout(pollPromo, 20);
    };
    pollPromo();
}

function findCcHitTarget(boardEl, pt, sq = "") {
    if (!boardEl) return document;
    const deepHit = (root) => {
        try {
            const el = root?.elementFromPoint?.(pt.x, pt.y);
            if (el && (el === boardEl || boardEl.contains(el) || boardEl.shadowRoot?.contains(el))) {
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

function dispatchBoardHoverPress(boardEl, pt, fromSq = "", ptrOnly = false) {
    const ME = _pageWin.MouseEvent || MouseEvent;
    const PE = _pageWin.PointerEvent || PointerEvent;
    if (isCgSite()) {
        const ev = new ME("mousedown", { bubbles: false, cancelable: true, composed: false, view: _pageWin, clientX: pt.x, clientY: pt.y, button: 0, buttons: 1 });
        ev._sfSim = true;
        RT.syntheticActive = true;
        try { boardEl.dispatchEvent(ev); } finally { RT.syntheticActive = false; }
        return;
    }
    const target = findCcHitTarget(boardEl, pt, fromSq);
    RT.syntheticActive = true;
    try {
        const init = { ...SimCursor.makeMouseInit(pt.x, pt.y, 1, true), button: 0, buttons: 1 };
        if (typeof PE === "function") {
            const pe = new PE("pointerdown", { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0.5 });
            pe._sfSim = true;
            target.dispatchEvent(pe);
        }
        if (!ptrOnly || typeof PE !== "function") {
            const me = new ME("mousedown", init);
            me._sfSim = true;
            target.dispatchEvent(me);
        }
    } catch (_) {} finally { RT.syntheticActive = false; }
}

function dispatchBoardHoverMove(boardEl, pt, btns = 1, ptrOnly = false) {
    const ME = _pageWin.MouseEvent || MouseEvent;
    const PE = _pageWin.PointerEvent || PointerEvent;
    if (isCgSite()) {
        const ev = new ME("mousemove", { bubbles: false, cancelable: true, composed: false, view: _pageWin, clientX: pt.x, clientY: pt.y, button: 0, buttons: btns });
        ev._sfSim = true;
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
        const tgt = findCcHitTarget(boardEl, pt, "");
        const init = { ...SimCursor.makeMouseInit(pt.x, pt.y, btns, true), button: 0, buttons: btns };
        if (typeof PE === "function") {
            const pe = new PE("pointermove", { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: btns ? 0.5 : 0 });
            pe._sfSim = true;
            tgt.dispatchEvent(pe);
        }
        if (!ptrOnly || typeof PE !== "function") {
            const me = new ME("mousemove", init);
            me._sfSim = true;
            tgt.dispatchEvent(me);
        }
    } catch (_) {} finally { RT.syntheticActive = false; }
}

function dispatchBoardHoverRelease(boardEl, pt, uci = null, emitClick = false, sqHint = "", ptrOnly = false) {
    const ME = _pageWin.MouseEvent || MouseEvent;
    const PE = _pageWin.PointerEvent || PointerEvent;
    if (isCgSite()) {
        const ev = new ME("mouseup", { bubbles: false, cancelable: true, composed: false, view: _pageWin, clientX: pt.x, clientY: pt.y, button: 0, buttons: 0 });
        ev._sfSim = true;
        if (Array.isArray(_cgDocUps) && _cgDocUps.length) {
            const pageDoc = _pageWin.document || document;
            RT.syntheticActive = true;
            try { for (const fn of _cgDocUps.slice()) { try { fn.call(pageDoc, ev); } catch (_) {} } } finally { RT.syntheticActive = false; }
        } else {
            RT.syntheticActive = true;
            try { (_pageWin.document || document).dispatchEvent(ev); } finally { RT.syntheticActive = false; }
        }
        if (uci) watchCgPromoChoice(uci);
        return;
    }
    RT.syntheticActive = true;
    try {
        const tgt = findCcHitTarget(boardEl, pt, sqHint);
        const init = { ...SimCursor.makeMouseInit(pt.x, pt.y, 0, true), button: 0, buttons: 0 };
        if (typeof PE === "function") {
            const pe = new PE("pointerup", { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true, pressure: 0 });
            pe._sfSim = true;
            tgt.dispatchEvent(pe);
        }
        if (!ptrOnly || typeof PE !== "function") {
            const me = new ME("mouseup", init);
            me._sfSim = true;
            tgt.dispatchEvent(me);
            if (emitClick) {
                const ck = new ME("click", init);
                ck._sfSim = true;
                tgt.dispatchEvent(ck);
            }
        }
    } catch (_) {} finally { RT.syntheticActive = false; }
    if (uci && uci.length > 4) watchCcPromoChoice(uci);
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
                dispatchBoardHoverRelease(boardEl, pt, null, true);
            }
        }
    }
    state._maybeSelectedSq = null;
    return true;
}

function cancelHoverMove() {
    const hs = state._hoverState;
    if (!hs) return;
    hs.aborted = true;
    if (hs.breathRaf) cancelAnimationFrame(hs.breathRaf);
    if (hs.abandonTimer) clearTimeout(hs.abandonTimer);
    if (hs.dwellTimer) clearTimeout(hs.dwellTimer);
    if (hs.dropTimer) clearTimeout(hs.dropTimer);
    state._hoverState = null;
    state._hoverDropScheduled = false;
    state._hoverDropScheduledAt = 0;
    if (hs._lockedTurnFen && state.lastSanitizedBoardFEN === hs._lockedTurnFen && !state.isThinking) {
        state.lastSanitizedBoardFEN = "";
        if (state.currentBestMove === hs.move) state.currentBestMove = null;
    }
    SimCursor._moveGen = (SimCursor._moveGen || 0) + 1;
    const boardEl = hs.boardEl || getActiveBoardEl();
    if (boardEl && hs.fromPt && hs.pressed) {
        hs.pressed = false;
        dispatchBoardHoverMove(boardEl, hs.fromPt, 1);
        dispatchBoardHoverRelease(boardEl, hs.fromPt, null);
        deselectBoardSelection(boardEl, hs.move.slice(0, 2), hs.fromPt);
        SimCursor.move(hs.fromPt.x, hs.fromPt.y, false);
    }
    SimCursor.setDragging(false);
    SimCursor.active = false;
}

function completeHoverDrop(moveOverride = null) {
    const hs = state._hoverState;
    if (!hs) return;
    const uci = moveOverride || hs.move;
    hs.aborted = true;
    if (hs.breathRaf) cancelAnimationFrame(hs.breathRaf);
    if (hs.abandonTimer) clearTimeout(hs.abandonTimer);
    if (hs.dwellTimer) clearTimeout(hs.dwellTimer);
    if (hs.dropTimer) clearTimeout(hs.dropTimer);
    state._hoverState = null;
    state._hoverDropScheduled = false;
    state._hoverDropScheduledAt = 0;
    const game = getActiveGame();
    const boardEl = hs.boardEl || getActiveBoardEl();
    if (!game || !isUserTurn(game) || !boardEl) {
        SimCursor.setDragging(false);
        SimCursor.active = false;
        state.lastSanitizedBoardFEN = "";
        return;
    }
    const preRaw = getRawBoardFEN();
    const preFen = preRaw ? sanitizeFEN(preRaw) : "";
    if (preFen) {
        state.lastSanitizedBoardFEN = preFen;
        state.lastSentFEN = preFen;
    }
    const curPt = state._simMouse;
    const dropPt = (curPt && Number.isFinite(curPt.x) && Math.hypot(curPt.x - hs.holdPt.x, curPt.y - hs.holdPt.y) < 18)
        ? { x: curPt.x, y: curPt.y }
        : hs.holdPt;
    Visuals.onMovePlayed();
    state.currentBestMove = null;
    state.pendingManualMove = false;
    state._playMoveInFlight = performance.now();
    dispatchBoardHoverRelease(boardEl, dropPt, uci);
    SimCursor.setDragging(false);
    SimCursor.active = false;
    SimCursor.coastFrom(dropPt, dropPt.x - hs.fromPt.x, dropPt.y - hs.fromPt.y);

    setTimeout(() => {
        const liveG = getActiveGame();
        const nowRaw = getRawBoardFEN();
        const nowFen = nowRaw ? sanitizeFEN(nowRaw) : "";
        if (!liveG || !isUserTurn(liveG) || hasActivePremove(boardEl) || !preFen || nowFen.split(" ")[0] !== preFen.split(" ")[0]) {
            state._playMoveInFlight = 0;
            if (!isCgSite() && PromoVisual.findContainers().length > 0) dismissStaleCcPromo();
            return;
        }
        if (!isCgSite() && PromoVisual.findContainers().length > 0) dismissStaleCcPromo();
        if (isCgSite()) {
            if (document.querySelector("#promotion-choice, .promotion-choice")) {
                watchCgPromoChoice(uci);
            } else if (_wsState.liveWs && _wsState.liveWs.readyState === 1) {
                _wsState.ack = (_wsState.ack || 0) + 1;
                try { _wsState.liveWs.send(JSON.stringify({ t: "move", d: { u: uci, a: _wsState.ack } })); } catch (_) { playCgDomClickMove(uci, false); }
            } else {
                playCgDomClickMove(uci, false);
            }
        } else if (typeof liveG.getLegalMoves === "function") {
            const from = uci.slice(0, 2), to = uci.slice(2, 4), promo = uci.length > 4 ? uci[4].toLowerCase() : "";
            const legals = liveG.getLegalMoves();
            const m = legals.find(x => x.from === from && x.to === to && (!promo || !x.promotion || String(x.promotion).toLowerCase() === promo))
                || legals.find(x => x.from === from && x.to === to);
            if (m) {
                const payload = { ...m, animate: false, userGenerated: true };
                const resolvedPromo = promo || (m.promotion ? String(m.promotion).toLowerCase() : "");
                if (resolvedPromo) payload.promotion = resolvedPromo;
                try {
                    liveG.move(payload);
                    if (payload.promotion) watchCcPromoChoice(from + to + payload.promotion);
                } catch (_) {}
            }
        }
        setTimeout(() => {
            state._playMoveInFlight = 0;
            const checkRaw = getRawBoardFEN();
            const checkFen = checkRaw ? sanitizeFEN(checkRaw) : "";
            if (preFen && !isStartPosFen(preFen) && !hasActivePremove(boardEl) && checkFen.split(" ")[0] === preFen.split(" ")[0] && isUserTurn(getActiveGame())) {
                state.lastSanitizedBoardFEN = "";
            }
        }, 240);
    }, (isCgSite() || uci.length > 4) ? 240 : 45);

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
        const pmEl = boardEl.querySelector("square.current-premove");
        return Boolean(pmEl && pmEl.style?.display !== "none" && getComputedStyle(pmEl).display !== "none");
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
        const m = bg.match(/^rgba?\((\d+),(\d+),(\d+)/);
        return Boolean(m && parseInt(m[1], 10) >= 210 && parseInt(m[2], 10) <= 68 && parseInt(m[3], 10) <= 68);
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
    if (!settings.autoHover || state._hoverState || state._premoveState || state._premovePlaced || SimCursor.active || SimCursor.dragging || SimCursor._attempt || !isLiveGameActive() || !isSimMouseOn() || isUserTurn(getActiveGame()) || document.hidden) return;
    const boardEl = getActiveBoardEl();
    if (!boardEl || hasActivePremove(boardEl)) return;
    const rect = boardEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const fromSq = uci.slice(0, 2), toSq = uci.slice(2, 4);
    const curStart = (state._simMouse && Number.isFinite(state._simMouse.x))
        ? state._simMouse
        : { x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.5 };
    const fromPt = SimCursor.sqToClientPt(fromSq, 0.48, curStart, false) || getSqClientPt(boardEl, fromSq, "jitter");
    const holdPt = SimCursor.sqToClientPt(toSq, 0.62, fromPt, false) || getSqClientPt(boardEl, toSq, "hover");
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
    const preMs = fitts(Math.hypot(fromPt.x - curStart.x, fromPt.y - curStart.y), 54, 42) * Math.max(0.78, Math.min(1.36, SimCursor._logNorm(1.0, 0.16)));
    const dragMs = fitts(Math.hypot(holdPt.x - fromPt.x, holdPt.y - fromPt.y), 60, 46) * Math.max(0.78, Math.min(1.36, SimCursor._logNorm(1.0, 0.16)));
    const dwellMs = Math.round(Math.min(70, Math.max(16, SimCursor._logNorm(30, 0.36))));
    const fromSlip = {
        x: fromPt.x + (0.4 + Math.random() * 1.3) * SimCursor._handSide,
        y: fromPt.y + (0.6 + Math.random() * 1.5)
    };

    const startHoldBreath = () => {
        let prevTs = performance.now();
        let lastEmit = 0;
        let anchorX = hs.holdPt.x, anchorY = hs.holdPt.y;
        let nextShiftAt = prevTs + 1200 + Math.random() * 1600;
        const breathFrame = (ts) => {
            if (state._hoverState !== hs || hs.aborted || hs.phase !== "holding" || document.hidden || !isSimMouseOn()) {
                hs.breathRaf = 0;
                return;
            }
            const now = Number.isFinite(ts) ? ts : performance.now();
            const dt = now - prevTs;
            prevTs = now;
            if (now >= nextShiftAt) {
                nextShiftAt = now + 1300 + Math.random() * 1800;
                anchorX = hs.holdPt.x + SimCursor._gauss() * 2.4;
                anchorY = hs.holdPt.y + SimCursor._gauss() * 2.4;
            }
            const ou = SimCursor._stepOU(dt, 0.55, 65);
            const x = anchorX + ou.x;
            const y = anchorY + ou.y;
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
            if (state._hoverState !== hs || hs.phase !== "holding" || hs.aborted || isUserTurn(getActiveGame()) || !isSimMouseOn()) return;
            if (hs.breathRaf) { cancelAnimationFrame(hs.breathRaf); hs.breathRaf = 0; }
            hs.phase = "putting_back";
            const lastPt = (state._simMouse && Number.isFinite(state._simMouse.x)) ? state._simMouse : hs.holdPt;
            const putBackPt = {
                x: hs.fromPt.x + Math.max(-4, Math.min(4, SimCursor._gauss() * 1.8)),
                y: hs.fromPt.y + Math.max(-4, Math.min(4, SimCursor._gauss() * 1.8))
            };
            const backMs = fitts(Math.hypot(putBackPt.x - lastPt.x, putBackPt.y - lastPt.y), 52, 38) * Math.max(0.8, Math.min(1.28, SimCursor._logNorm(1.0, 0.14)));
            dispatchCurvedMouseSteps(lastPt, putBackPt, backMs,
                (x, y) => dispatchBoardHoverMove(boardEl, { x, y }, 1),
                () => {
                    if (state._hoverState !== hs || hs.aborted) return;
                    hs.fromPt = putBackPt;
                    cancelHoverMove();
                    SimCursor.coastFrom(putBackPt, putBackPt.x - lastPt.x, putBackPt.y - lastPt.y);
                },
                () => { if (state._hoverState === hs) cancelHoverMove(); }
            );
        }, Math.round(3800 + Math.random() * 4200));
    };

    SimCursor.setDragging(false);
    dispatchCurvedMouseSteps(curStart, fromPt, preMs,
        (x, y) => dispatchBoardHoverMove(boardEl, { x, y }, 0),
        () => {
            if (state._hoverState !== hs || hs.aborted || !isLiveGameActive() || !isSimMouseOn() || hasActivePremove(boardEl)) {
                if (state._hoverState === hs) cancelHoverMove();
                return;
            }
            if (isUserTurn(getActiveGame())) {
                if (state._hoverState === hs) state._hoverState = null;
                SimCursor.setDragging(false);
                SimCursor.active = false;
                return;
            }
            const prevSel = getBoardSelectedSq(boardEl);
            if (prevSel) {
                const b64Cur = fenToBoard64(oppFen);
                if (prevSel !== fromSq) deselectBoardSelection(boardEl, prevSel);
                const remSel = getBoardSelectedSq(boardEl);
                if (remSel && remSel !== fromSq && canPieceReachSqPm(b64Cur, remSel, fromSq)) {
                    if (state._hoverState === hs) cancelHoverMove();
                    return;
                }
            }
            SimCursor.setDragging(true);
            state._maybeSelectedSq = fromSq;
            dispatchBoardHoverPress(boardEl, fromPt, fromSq);
            hs.pressed = true;
            hs.dwellTimer = setTimeout(() => {
                if (state._hoverState !== hs || hs.aborted || !isLiveGameActive() || !isSimMouseOn()) {
                    if (state._hoverState === hs) cancelHoverMove();
                    return;
                }
                dispatchBoardHoverMove(boardEl, fromSlip, 1);
                dispatchCurvedMouseSteps(fromSlip, holdPt, dragMs,
                    (x, y) => dispatchBoardHoverMove(boardEl, { x, y }, 1),
                    () => {
                        if (state._hoverState !== hs || hs.aborted || !isLiveGameActive() || !isSimMouseOn()) {
                            if (state._hoverState === hs) cancelHoverMove();
                            return;
                        }
                        hs.phase = "holding";
                        startHoldBreath();
                        if (isUserTurn(getActiveGame())) {
                            const curRaw = getRawBoardFEN();
                            const curClean = curRaw ? sanitizeFEN(curRaw) : "";
                            const boardKey = curClean ? curClean.split(" ")[0] : "";
                            const matchesExp = Boolean(hs.isUnconditional || (hs.expectedNextFens && boardKey && hs.expectedNextFens.has(boardKey)));
                            let ok = false;
                            try { ok = Boolean(curClean && new ChessMini(curClean).moveUCI(hs.move)); } catch (_) {}
                            if (!ok || !matchesExp) {
                                cancelHoverMove();
                            } else if (!state._hoverDropScheduled) {
                                state._hoverDropScheduled = true;
                                state._hoverDropScheduledAt = performance.now();
                                const dropDelay = Math.round(Math.min(330, Math.max(150, SimCursor._logNorm(210, 0.22))));
                                hs.dropTimer = setTimeout(() => {
                                    state._hoverDropScheduled = false;
                                    state._hoverDropScheduledAt = 0;
                                    const liveG = getActiveGame();
                                    if (state._hoverState !== hs || hs.aborted || !liveG || !isUserTurn(liveG) || !isSimMouseOn()) {
                                        cancelHoverMove();
                                        return;
                                    }
                                    completeHoverDrop();
                                }, dropDelay);
                            }
                        }
                    },
                    () => { if (state._hoverState === hs) cancelHoverMove(); }
                );
            }, dwellMs);
        },
        () => { if (state._hoverState === hs) cancelHoverMove(); }
    );
}

function tryPremoveMove(uci, oppFen) {
    if (state._premoveState || state._hoverState || state._premovePlaced || state._premovePending || state._pmAttemptedOppFen === oppFen || !isLiveGameActive() || !isAutoMoveOn() || isUserTurn(getActiveGame()) || document.hidden) return;
    const boardEl = getActiveBoardEl();
    if (!boardEl || hasActivePremove(boardEl, uci)) return;
    state._pmAttemptedOppFen = oppFen;
    const rect = boardEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const fromSq = uci.slice(0, 2), toSq = uci.slice(2, 4);
    const fromPt = getSqClientPt(boardEl, fromSq, "jitter");
    const toPt = getSqClientPt(boardEl, toSq, "jitter");
    if (!fromPt || !toPt) return;

    const verifyPremovePlaced = (pmObj, retryClickOnMiss = true, promoWaits = 0) => {
        pmObj.verifyTimer = setTimeout(() => {
            if (pmObj.aborted || !isLiveGameActive() || !settings.autoPremove || !isAutoMoveOn()) {
                state._premovePending = null;
                return;
            }
            const curRaw = getRawBoardFEN();
            const curFen = curRaw ? sanitizeFEN(curRaw) : "";
            if (isUserTurn(getActiveGame()) || curFen !== oppFen) {
                state._premovePending = null;
                if (!isCgSite() && PromoVisual.findContainers().length > 0) dismissStaleCcPromo();
                return;
            }
            if (PromoVisual.findContainers().length > 0 && promoWaits < 5) {
                if (uci.length > 4 && !isCgSite()) watchCcPromoChoice(uci);
                verifyPremovePlaced(pmObj, retryClickOnMiss, promoWaits + 1);
                return;
            }
            if (hasActivePremove(boardEl, uci)) {
                state._premovePending = null;
                state._premovePlaced = { move: uci, oppFen };
                return;
            }
            if (retryClickOnMiss && !state._pmRetriedThisTurn && (isCgSite() || !hasActivePremove(boardEl))) {
                state._pmRetriedThisTurn = true;
                if (isCgSite()) {
                    const selEl = boardEl.querySelector("square.selected");
                    if (selEl && selEl.style.display !== "none" && getComputedStyle(selEl).display !== "none") {
                        dispatchBoardHoverPress(boardEl, fromPt, fromSq);
                        dispatchBoardHoverRelease(boardEl, fromPt, null);
                    }
                    dispatchBoardHoverPress(boardEl, fromPt, fromSq);
                    dispatchBoardHoverRelease(boardEl, fromPt, null, true);
                    pmObj.stepTimer = setTimeout(() => {
                        if (pmObj.aborted || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isAutoMoveOn()) {
                            state._premovePending = null;
                            return;
                        }
                        dispatchBoardHoverPress(boardEl, toPt, "");
                        dispatchBoardHoverRelease(boardEl, toPt, uci, true);
                        pmObj.verifyTimer = setTimeout(() => {
                            state._premovePending = null;
                            if (pmObj.aborted || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isAutoMoveOn()) return;
                            const r2 = getRawBoardFEN();
                            if (r2 && sanitizeFEN(r2) === oppFen && hasActivePremove(boardEl, uci)) {
                                state._premovePlaced = { move: uci, oppFen };
                            }
                        }, 65);
                    }, 12);
                } else {
                    dispatchBoardHoverPress(boardEl, fromPt, fromSq, true);
                    pmObj.stepTimer = setTimeout(() => {
                        if (pmObj.aborted || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isAutoMoveOn()) {
                            dispatchBoardHoverRelease(boardEl, fromPt, null, false, fromSq, true);
                            state._premovePending = null;
                            return;
                        }
                        dispatchBoardHoverMove(boardEl, { x: (fromPt.x + toPt.x) / 2, y: (fromPt.y + toPt.y) / 2 }, 1, true);
                        dispatchBoardHoverMove(boardEl, toPt, 1, true);
                        dispatchBoardHoverRelease(boardEl, toPt, uci, false, uci.slice(2, 4), true);
                        pmObj.verifyTimer = setTimeout(() => {
                            state._premovePending = null;
                            if (pmObj.aborted || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isAutoMoveOn()) return;
                            const r2 = getRawBoardFEN();
                            if (r2 && sanitizeFEN(r2) === oppFen && hasActivePremove(boardEl, uci)) {
                                state._premovePlaced = { move: uci, oppFen };
                            }
                        }, 55);
                    }, 14);
                }
                return;
            }
            state._premovePending = null;
        }, 42);
    };

    const fireInstantClickClick = (pmObj) => {
        if (isCgSite()) {
            const selEl = boardEl.querySelector("square.selected");
            if (selEl && selEl.style.display !== "none" && getComputedStyle(selEl).display !== "none") {
                dispatchBoardHoverPress(boardEl, fromPt, fromSq);
                dispatchBoardHoverRelease(boardEl, fromPt, null);
            }
            state._maybeSelectedSq = fromSq;
            dispatchBoardHoverPress(boardEl, fromPt, fromSq);
            dispatchBoardHoverRelease(boardEl, fromPt, null);
            pmObj.stepTimer = setTimeout(() => {
                if (state._premoveState !== pmObj || pmObj.aborted || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isAutoMoveOn()) {
                    deselectBoardSelection(boardEl, fromSq, fromPt);
                    if (state._premoveState === pmObj) state._premoveState = null;
                    return;
                }
                state._maybeSelectedSq = null;
                dispatchBoardHoverPress(boardEl, toPt, "");
                dispatchBoardHoverRelease(boardEl, toPt, uci);
                state._premovePending = { move: uci, oppFen, at: performance.now() };
                if (isSimMouseOn()) {
                    state._simMouse = { x: toPt.x, y: toPt.y, at: performance.now() };
                    SimCursor.move(toPt.x, toPt.y, false);
                }
                if (state._premoveState === pmObj) state._premoveState = null;
                verifyPremovePlaced(pmObj, true);
            }, 4);
        } else {
            state._maybeSelectedSq = fromSq;
            dispatchBoardHoverPress(boardEl, fromPt, fromSq, true);
            dispatchBoardHoverRelease(boardEl, fromPt, null, false, fromSq, true);
            pmObj.stepTimer = setTimeout(() => {
                if (state._premoveState !== pmObj || pmObj.aborted || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isAutoMoveOn()) {
                    deselectBoardSelection(boardEl, fromSq, fromPt);
                    if (state._premoveState === pmObj) state._premoveState = null;
                    return;
                }
                state._maybeSelectedSq = null;
                dispatchBoardHoverPress(boardEl, toPt, uci.slice(2, 4), true);
                dispatchBoardHoverRelease(boardEl, toPt, uci, false, uci.slice(2, 4), true);
                state._premovePending = { move: uci, oppFen, at: performance.now() };
                if (isSimMouseOn()) {
                    state._simMouse = { x: toPt.x, y: toPt.y, at: performance.now() };
                    SimCursor.move(toPt.x, toPt.y, false);
                }
                if (state._premoveState === pmObj) state._premoveState = null;
                verifyPremovePlaced(pmObj, true);
            }, 6);
        }
    };

    if (!isSimMouseOn()) {
        const pmDirect = { move: uci, oppFen, boardEl, fromPt, toPt, fromSq, pressed: false, aborted: false, startedAt: performance.now(), stepTimer: 0, verifyTimer: 0 };
        state._premoveState = pmDirect;
        fireInstantClickClick(pmDirect);
        return;
    }
    const pm = { move: uci, oppFen, boardEl, fromPt, toPt, fromSq, pressed: false, aborted: false, startedAt: performance.now(), stepTimer: 0, verifyTimer: 0 };
    state._premoveState = pm;
    SimCursor.cancelCoast();
    SimCursor.cancelIdle();

    const liveB64Pm = fenToBoard64(oppFen);
    const oppSidePm = (oppFen?.split(" ")[1]) || "w";
    const mySidePm = oppSidePm === "w" ? "b" : "w";
    const pmFromIdx = (8 - parseInt(fromSq[1], 10)) * 8 + (fromSq.charCodeAt(0) - 97);
    const pmPieceCh = (liveB64Pm && pmFromIdx >= 0 && pmFromIdx < 64) ? liveB64Pm[pmFromIdx] : ".";
    if (pmPieceCh === "." || (mySidePm === "w" ? pmPieceCh !== pmPieceCh.toUpperCase() : pmPieceCh !== pmPieceCh.toLowerCase())) {
        if (state._premoveState === pm) state._premoveState = null;
        return;
    }
    const curStart = (state._simMouse && Number.isFinite(state._simMouse.x))
        ? state._simMouse
        : { x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.5 };
    const clocksPm = readRawClocks(getActiveGame());
    const myMsPm = clocksPm ? (mySidePm === "w" ? clocksPm.wMs : clocksPm.bMs) : 60000;
    const fastPm = Boolean(clocksPm && myMsPm <= Math.max(15000, getScrambleConfig().threshMs));
    const sqW = rect.width / 8;
    const pmPreDist = Math.hypot(fromPt.x - curStart.x, fromPt.y - curStart.y);
    const pmDragDist = Math.hypot(toPt.x - fromPt.x, toPt.y - fromPt.y);
    const fitts = (d, b, s) => b + s * Math.log2(1 + (Number.isFinite(d) ? d : 120) / Math.max(24, sqW));
    const preMs = fastPm
        ? Math.max(22, pmPreDist / 2.6, fitts(pmPreDist, 18, 22))
        : Math.max(44, pmPreDist / 1.9, fitts(pmPreDist, 44, 32)) * Math.max(0.76, Math.min(1.34, SimCursor._logNorm(1.0, 0.15)));
    const dragMs = fastPm
        ? Math.max(26, pmDragDist / 2.5, fitts(pmDragDist, 22, 24))
        : Math.max(52, pmDragDist / 1.8, fitts(pmDragDist, 48, 36)) * Math.max(0.76, Math.min(1.34, SimCursor._logNorm(1.0, 0.15)));
    const pmDwellMs = fastPm ? Math.round(6 + Math.random() * 9) : Math.round(Math.min(48, Math.max(12, SimCursor._logNorm(20, 0.35))));
    const pmRelMs = fastPm ? Math.round(5 + Math.random() * 7) : Math.round(Math.min(40, Math.max(10, SimCursor._logNorm(16, 0.36))));
    const pmSlip = { x: fromPt.x + (0.4 + Math.random() * 1.2) * SimCursor._handSide, y: fromPt.y + (0.5 + Math.random() * 1.4) };

    const abortPm = () => {
        if (pm.stepTimer) clearTimeout(pm.stepTimer);
        if (pm.verifyTimer) clearTimeout(pm.verifyTimer);
        if (pm.pressed) {
            pm.pressed = false;
            dispatchBoardHoverMove(boardEl, fromPt, 1);
            dispatchBoardHoverRelease(boardEl, fromPt, null);
            deselectBoardSelection(boardEl, fromSq, fromPt);
        }
        if (state._premoveState === pm) state._premoveState = null;
        SimCursor.setDragging(false);
        SimCursor.active = false;
    };

    if (fastPm && (getScrambleConfig().minMs <= 450 || settings.scramblePremoveMode === "fullsend")) {
        const prevSelPm = getBoardSelectedSq(boardEl);
        if (prevSelPm) deselectBoardSelection(boardEl, prevSelPm);
        const remSelPm = getBoardSelectedSq(boardEl);
        if (remSelPm && remSelPm !== fromSq && canPieceReachSqPm(liveB64Pm, remSelPm, fromSq)) {
            if (state._premoveState === pm) state._premoveState = null;
            return;
        }
        fireInstantClickClick(pm);
        return;
    }

    SimCursor.setDragging(false);
    dispatchCurvedMouseSteps(curStart, fromPt, preMs,
        (x, y) => dispatchBoardHoverMove(boardEl, { x, y }, 0),
        () => {
            if (state._premoveState !== pm || pm.aborted || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isSimMouseOn()) {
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
                if (state._premoveState !== pm || pm.aborted || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isSimMouseOn()) {
                    abortPm();
                    return;
                }
                dispatchBoardHoverMove(boardEl, pmSlip, 1);
                dispatchCurvedMouseSteps(pmSlip, toPt, dragMs,
                    (x, y) => dispatchBoardHoverMove(boardEl, { x, y }, 1),
                    () => {
                        if (state._premoveState !== pm || pm.aborted || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isSimMouseOn()) {
                            abortPm();
                            return;
                        }
                        pm.stepTimer = setTimeout(() => {
                            if (state._premoveState !== pm || pm.aborted || !isLiveGameActive() || isUserTurn(getActiveGame()) || !isSimMouseOn()) {
                                abortPm();
                                return;
                            }
                            const pmRelPt = { x: toPt.x + SimCursor._gauss() * 0.7, y: toPt.y + 0.4 + Math.random() * 0.8 };
                            pm.pressed = false;
                            state._maybeSelectedSq = null;
                            dispatchBoardHoverRelease(boardEl, pmRelPt, uci);
                            state._premovePending = { move: uci, oppFen, at: performance.now() };
                            SimCursor.setDragging(false);
                            SimCursor.active = false;
                            SimCursor.coastFrom(pmRelPt, pmRelPt.x - fromPt.x, pmRelPt.y - fromPt.y);
                            if (state._premoveState === pm) state._premoveState = null;
                            verifyPremovePlaced(pm, true);
                        }, pmRelMs);
                    },
                    abortPm
                );
            }, pmDwellMs);
        },
        abortPm
    );
}

Object.assign(exports, {
    dispatchCurvedMouseSteps,
    getActiveBoardEl,
    getSqClientPt,
    watchCgPromoChoice,
    dismissStaleCcPromo,
    watchCcPromoChoice,
    findCcHitTarget,
    dispatchBoardHoverPress,
    dispatchBoardHoverMove,
    dispatchBoardHoverRelease,
    getBoardSelectedSq,
    canPieceReachSqPm,
    deselectBoardSelection,
    cancelHoverMove,
    completeHoverDrop,
    isStartPosFen,
    isPremoveBlockingTurn,
    hasActivePremove,
    startHoverMove,
    tryPremoveMove
});
