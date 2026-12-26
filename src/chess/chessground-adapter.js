const { RT } = require("../core/runtime.js");
const { isPuzzlePage, isBoardFlipped, detectActiveVariant } = require("../core/config.js");
const { _wsState } = require("../hooks/ws-capture.js");
const { isAttackedBy, detectMoveBetweenFens } = require("./board-fen.js");
const { ChessMini } = require("./chess-mini.js");
const isValidStandardFen = (...args) => require("../analysis/clocks.js").isValidStandardFen(...args);

// --- CHESSGROUND / LIVE GAME ADAPTER ---
const _cgCache = RT.cgCache;
const CG_ROLE_ENTRIES = [["pawn", "p"], ["knight", "n"], ["bishop", "b"], ["rook", "r"], ["queen", "q"], ["king", "k"]];

function getCgInitData() {
    if (_cgCache.initData !== undefined && _cgCache.pathAtLoad === location.pathname) {
        return _cgCache.initData;
    }
    try {
        const el = document.getElementById("page-init-data");
        if (el && el.textContent) {
            _cgCache.initData = JSON.parse(el.textContent);
            _cgCache.pathAtLoad = location.pathname;
            return _cgCache.initData;
        }
        if (document.readyState !== "loading") {
            _cgCache.initData = null;
            _cgCache.pathAtLoad = location.pathname;
        }
    } catch (_) {
        _cgCache.initData = null;
        _cgCache.pathAtLoad = location.pathname;
    }
    return _cgCache.initData ?? null;
}

function getCgDomMoves() {
    const roundApp = document.querySelector(".round__app");
    if (!roundApp) return { sans: [], hasResult: false, activeIdx: -1, atStart: false, isBrowsing: false };
    const navWrap = roundApp.querySelector("rm6 rb1, rm6 .buttons") ||
        roundApp.querySelector("button.repeatable[data-ply], button.repeatable[data-act]")?.parentElement ||
        null;
    const moveWidget = navWrap?.parentElement;
    const moveListEl = roundApp.querySelector("rm6 l4x, l4x") || moveWidget?.children?.[1];
    let repBtns = navWrap ? Array.from(navWrap.querySelectorAll("button.repeatable")) : [];
    if (repBtns.length < 4 && navWrap) {
        repBtns = Array.from(navWrap.querySelectorAll("button")).filter(b =>
            !b.classList.contains("flip") &&
            b.getAttribute("data-icon") !== "" &&
            !/flip/i.test(`${b.title || ""} ${b.getAttribute("aria-label") || ""}`)
        );
    }
    const prevBtn = repBtns.length >= 4 ? repBtns[1] : (repBtns[0] || null);
    const nextBtn = repBtns.length >= 4 ? repBtns[2] : (repBtns[1] || null);
    const lastBtn = repBtns.length >= 4 ? repBtns[3] : null;
    const isDis = (b) => Boolean(!b || b.disabled || b.classList.contains("disabled") || b.getAttribute("aria-disabled") === "true");
    const isBrowsing = Boolean((nextBtn && !isDis(nextBtn)) || (lastBtn && !isDis(lastBtn)));
    if (!moveListEl) return { sans: [], hasResult: false, activeIdx: -1, atStart: false, isBrowsing };
    const sans = [];
    let hasResult = false;
    let activeIdx = -1;
    const kwdbNodes = moveListEl.querySelectorAll("kwdb");
    const items = kwdbNodes.length ? Array.from(kwdbNodes) : Array.from(moveListEl.children);
    for (const child of items) {
        if (child.tagName === "DIV" || child.tagName === "I5Z" || child.classList.contains("result-wrap")) {
            if (child.classList.contains("result-wrap")) hasResult = true;
            continue;
        }
        const txt = child.textContent.trim().split(/\s+/)[0] || "";
        if (!txt || /^\d+\.*$/.test(txt)) continue;
        if (/^(1-0|0-1|1\/2-1\/2|½-½|\*)$/.test(txt)) { hasResult = true; continue; }
        sans.push(txt);
        if (child.classList.contains("a1t") || child.classList.contains("active") || child.getAttribute("aria-current") || child.querySelector?.(".a1t, .active")) {
            activeIdx = sans.length;
        }
    }
    if (moveListEl.querySelector(".result-wrap")) hasResult = true;
    const atStart = Boolean(sans.length > 0 && activeIdx === -1 && prevBtn && isDis(prevBtn) && isBrowsing);
    return { sans, hasResult, activeIdx, atStart, isBrowsing };
}

function getCgPlayingColor() {
    if (!document.body.classList.contains("playing")) return null;
    const userTagEl = document.getElementById("user_tag");
    const myUser = (document.body.dataset.user || document.body.dataset.username || userTagEl?.dataset?.sfOrigText || userTagEl?.textContent || "").trim().toLowerCase();
    if (myUser) {
        const readLinkUser = (el) => {
            if (!el) return "";
            const href = el.getAttribute("href") || "";
            const m = href.match(/\/@\/([^/?#]+)/);
            if (m) return m[1].toLowerCase();
            for (const n of el.childNodes) {
                if (n.nodeType === 3 && n.textContent.trim()) return n.textContent.trim().toLowerCase();
            }
            return el.textContent.trim().toLowerCase();
        };
        const wName = readLinkUser(document.querySelector(".game__meta__players .player.white .user-link"));
        const bName = readLinkUser(document.querySelector(".game__meta__players .player.black .user-link"));
        if (wName && wName === myUser) return 1;
        if (bName && bName === myUser) return 2;
    }
    if (document.querySelector(".rcontrols .rematch.white")) return 1;
    if (document.querySelector(".rcontrols .rematch.black")) return 2;
    const botClock = document.querySelector(".rclock-bottom");
    if (botClock?.classList.contains("rclock-black")) return 2;
    if (botClock?.classList.contains("rclock-white")) return 1;
    const cgWrap = document.querySelector(".round__app__board .cg-wrap");
    if (cgWrap?.classList.contains("orientation-black")) return 2;
    if (cgWrap?.classList.contains("orientation-white")) return 1;
    const init = getCgInitData();
    if (location.pathname === _cgCache.pathAtLoad && init?.data?.player?.color) {
        return init.data.player.color === "black" ? 2 : 1;
    }
    return null;
}

function isCgGameOver(domHasResult) {
    if (_wsState.ended || domHasResult) return true;
    if (document.querySelector(".result-wrap, .rcontrols .follow-up .new-opponent")) return true;
    const stEl = document.querySelector(".game__meta .status, section.status");
    if (stEl) {
        const st = stEl.textContent.toLowerCase();
        if (/checkmate|resign|time out|stalemate|draw|aborted|no start|cancel|victorious|mate|cheat/.test(st)) return true;
    }
    return false;
}

function readCgDomBoardState() {
    const boardEl = document.querySelector(".puzzle__board cg-board, .puz-board cg-board, .storm__board cg-board, .racer__board cg-board, cg-board");
    if (!boardEl) return null;
    const rect = boardEl.getBoundingClientRect();
    const bw = boardEl.clientWidth || rect.width;
    const bh = boardEl.clientHeight || rect.height;
    if (!bw || !bh) return null;
    const wrap = boardEl.closest(".cg-wrap");
    const flipped = Boolean(wrap?.classList?.contains("orientation-black"));
    const sqW = bw / 8, sqH = bh / 8;
    const grid = Array.from({ length: 8 }, () => new Array(8).fill("."));
    const roleEntries = CG_ROLE_ENTRIES;
    const pieceAtKey = {};
    let wKings = 0, bKings = 0;

    const animTol = Math.max(3.5, sqW * 0.08);
    let isAnimating = false;
    const parseColRow = (el, checkAnim = false) => {
        const tr = el.style?.transform || "";
        if (!tr.includes("%")) {
            const m = tr.match(/translate(?:3d)?\(\s*(-?[\d.]+)px(?:\s*,\s*(-?[\d.]+)px)?/);
            if (m) {
                const tx = parseFloat(m[1]) || 0;
                const ty = m[2] !== undefined ? (parseFloat(m[2]) || 0) : 0;
                const col = Math.round(tx / sqW);
                const row = Math.round(ty / sqH);
                if (checkAnim && (el.classList.contains("anim") || Math.abs(tx - col * sqW) > animTol || Math.abs(ty - row * sqH) > animTol)) {
                    isAnimating = true;
                    return null;
                }
                return { col, row };
            }
        }
        const er = el.getBoundingClientRect();
        if (!er.width) return null;
        return { col: Math.round((er.left - rect.left) / (rect.width / 8)), row: Math.round((er.top - rect.top) / (rect.height / 8)) };
    };

    const shouldCheckAnim = !(_cgCache.animSince && document.hidden && (performance.now() - _cgCache.animSince) >= 250);
    boardEl.querySelectorAll("piece").forEach(p => {
        if (p.classList.contains("ghost") || p.classList.contains("fading") || p.style?.display === "none") return;
        const pos = parseColRow(p, shouldCheckAnim);
        if (!pos) return;
        const { col, row } = pos;
        if (col < 0 || col > 7 || row < 0 || row > 7) return;
        const isW = p.classList.contains("white");
        const isB = p.classList.contains("black");
        if (!isW && !isB) return;
        let ch = null;
        for (const [k, v] of roleEntries) {
            if (p.classList.contains(k)) { ch = isW ? v.toUpperCase() : v; break; }
        }
        if (!ch) return;
        if (ch === "K") wKings++;
        if (ch === "k") bKings++;
        const r = flipped ? (7 - row) : row;
        const f = flipped ? (7 - col) : col;
        grid[r][f] = ch;
        pieceAtKey[`${col},${row}`] = isW ? "w" : "b";
    });
    if (isAnimating) {
        if (!_cgCache.animSince) _cgCache.animSince = performance.now();
        return null;
    }
    _cgCache.animSince = 0;
    const activeVarDom = detectActiveVariant();
    if (!activeVarDom.requiresFairy && (wKings !== 1 || bKings !== 1)) return null;

    let lastMoverColor = null;
    const lastMoveSqs = [];
    boardEl.querySelectorAll("square.last-move").forEach(sq => {
        if (sq.style?.display === "none" || getComputedStyle(sq).display === "none") return;
        const pos = parseColRow(sq, false);
        if (!pos) return;
        const pc = pieceAtKey[`${pos.col},${pos.row}`];
        if (pc) lastMoverColor = pc;
        const r = flipped ? (7 - pos.row) : pos.row;
        const f = flipped ? (7 - pos.col) : pos.col;
        if (r >= 0 && r < 8 && f >= 0 && f < 8) lastMoveSqs.push({ r, f, pc: pc || null });
    });

    const fbPlay = document.querySelector(".puzzle__feedback.play .player piece");
    const fbTurn = fbPlay ? (fbPlay.classList.contains("black") ? "b" : (fbPlay.classList.contains("white") ? "w" : null)) : null;
    const playerColor = flipped ? "b" : "w";
    let turn = fbTurn || (lastMoverColor ? (lastMoverColor === "w" ? "b" : "w") : playerColor);
    const rowsFen = grid.map(r => {
        let s = "", emp = 0;
        for (const c of r) {
            if (c === ".") emp++;
            else { if (emp) { s += emp; emp = 0; } s += c; }
        }
        if (emp) s += emp;
        return s;
    }).join("/");

    let castling = "";
    if (grid[7][4] === "K") {
        if (grid[7][7] === "R") castling += "K";
        if (grid[7][0] === "R") castling += "Q";
    }
    if (grid[0][4] === "k") {
        if (grid[0][7] === "r") castling += "k";
        if (grid[0][0] === "r") castling += "q";
    }
    let epSq = "-";
    if (lastMoveSqs.length === 2 && lastMoverColor && turn !== lastMoverColor) {
        const dst = lastMoveSqs.find(s => s.pc === lastMoverColor);
        const src = lastMoveSqs.find(s => !s.pc);
        if (dst && src && dst.f === src.f) {
            if (lastMoverColor === "w" && src.r === 6 && dst.r === 4 && grid[4][dst.f] === "P") {
                epSq = String.fromCharCode(97 + dst.f) + "3";
            } else if (lastMoverColor === "b" && src.r === 1 && dst.r === 3 && grid[3][dst.f] === "p") {
                epSq = String.fromCharCode(97 + dst.f) + "6";
            }
        }
    }
    let fen = `${rowsFen} ${turn} ${castling || "-"} ${epSq} 0 1`;
    let cm = null;
    let legals = [];
    if (!activeVarDom.requiresFairy && !activeVarDom.isChess960) {
        cm = new ChessMini(fen);
        const oppKIdx = cm.b.indexOf(turn === "w" ? "k" : "K");
        if (oppKIdx >= 0 && isAttackedBy(cm.b, oppKIdx, turn === "w")) {
            if (!fbTurn) {
                turn = (turn === "w") ? "b" : "w";
                fen = `${rowsFen} ${turn} ${castling || "-"} - 0 1`;
                cm = new ChessMini(fen);
                const altOppK = cm.b.indexOf(turn === "w" ? "k" : "K");
                if (altOppK >= 0 && isAttackedBy(cm.b, altOppK, turn === "w")) return null;
            } else {
                return null;
            }
        }
        legals = cm.genLegalMoves().map(m => ({ from: m.from, to: m.to, promotion: m.promotion }));
    }
    const nextBtn = document.querySelector(".puzzle__controls button[data-act='next']");
    const viewingHistory = Boolean(nextBtn && !nextBtn.disabled);
    const racerApp = document.querySelector(".racer-app, .racer");
    const racerNotActive = Boolean(racerApp && (!racerApp.classList.contains("racer--racing") || racerApp.classList.contains("racer--post") || racerApp.classList.contains("racer--pre")));
    const stormApp = document.querySelector(".storm-app, .storm");
    const stormNotActive = Boolean(stormApp && (!stormApp.classList.contains("storm--play") || stormApp.classList.contains("storm--end") || stormApp.classList.contains("storm--post") || stormApp.classList.contains("storm--pre")));
    const notManipulable = Boolean(wrap && !wrap.classList.contains("manipulable"));
    const ended = Boolean(
        racerNotActive ||
        stormNotActive ||
        notManipulable ||
        document.querySelector(".puzzle__feedback.win, .puzzle__feedback.loss, .puzzle__feedback.after, .storm--end, .racer--post, .racer__post, .racer__results") ||
        (cm ? legals.length === 0 : false)
    );
    return {
        fen: cm ? cm.fen() : fen,
        turn,
        lastMoverColor,
        playingAs: flipped ? 2 : 1,
        legalMoves: legals,
        gameOver: ended,
        viewingLive: !viewingHistory
    };
}

function syncCgState() {
    const _syncNow = performance.now();
    let _hasNewWsPly = false;
    if (!isPuzzlePage() && _wsState.lastMovesByPly) {
        for (const k in _wsState.lastMovesByPly) {
            if ((parseInt(k, 10) || 0) > (_cgCache.latestPly || 0)) { _hasNewWsPly = true; break; }
        }
    }
    if (!_hasNewWsPly && _cgCache._lastSyncAt && (_syncNow - _cgCache._lastSyncAt) < 15 && _cgCache._lastSyncPath === location.pathname) {
        return;
    }
    _cgCache._lastSyncAt = _syncNow;
    _cgCache._lastSyncPath = location.pathname;
    if (isPuzzlePage()) {

        const pz = readCgDomBoardState();
        if (pz) {
            _cgCache.pzInvalid = false;
            _cgCache.fen = pz.fen;
            _cgCache.turn = pz.turn;
            _cgCache.pzLastMoverColor = pz.lastMoverColor;
            _cgCache.legalMoves = pz.legalMoves;
            _cgCache.gameOver = pz.gameOver;
            _cgCache.playingAs = pz.playingAs;
            _cgCache.pzViewingLive = pz.viewingLive;
            _cgCache.viewedPly = 0;
            _cgCache.latestPly = 0;
            _cgCache.timeline = [{ fen: pz.fen, prevFen: null, mvInfo: null }];
        } else {
            _cgCache.pzInvalid = true;
        }
        return;
    }
    _cgCache.pzInvalid = false;
    const init = getCgInitData();
    const sameInitialPage = (location.pathname === _cgCache.pathAtLoad);
    const startFen = (sameInitialPage && init?.data?.steps?.[0]?.fen)
        ? init.data.steps[0].fen
        : "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    const { sans, hasResult, activeIdx, atStart, isBrowsing } = getCgDomMoves();
    const wsCount = Object.keys(_wsState.lastMovesByPly).length;
    const initSteps = (sameInitialPage && Array.isArray(init?.data?.steps)) ? init.data.steps : [];
    const maxInitPly = Math.max(0, initSteps.length - 1);
    const maxWsPly = Object.keys(_wsState.lastMovesByPly).reduce((mx, k) => Math.max(mx, parseInt(k, 10) || 0), 0);
    const totalTarget = Math.max(sans.length, maxInitPly, maxWsPly);
    const viewedPly = totalTarget === 0 ? 0 : (!isBrowsing ? totalTarget : (atStart ? 0 : (activeIdx >= 1 && activeIdx < totalTarget ? activeIdx : Math.max(0, totalTarget - 1))));
    const domSnap = !isBrowsing ? readCgDomBoardState() : null;
    const domBoardSig = domSnap?.fen ? domSnap.fen.split(" ")[0] : "";
    const sig = `${location.pathname}|${startFen}|${sans.length}|${sans[sans.length - 1] || ""}|${wsCount}|${viewedPly}|${isBrowsing ? 1 : 0}|${domBoardSig}`;
    if (sig !== _cgCache.lastSig) {
        if (!isBrowsing && !domBoardSig && _cgCache.timeline?.length > 1 && totalTarget < _cgCache.latestPly) {
            _cgCache.lastSig = sig;
            return;
        }
        _cgCache.lastSig = sig;
        _cgCache.startFen = startFen;
        const activeVarSync = detectActiveVariant();
        if (activeVarSync.requiresFairy || activeVarSync.isChess960) {
            const normVarFen = (rawFen, plyIdx) => {
                if (!rawFen) return startFen;
                const ps = String(rawFen).trim().split(/\s+/);
                if (ps.length >= 4) return ps.join(" ");
                return `${ps[0]} ${(plyIdx % 2 === 1) ? "b" : "w"} - - 0 ${Math.floor(plyIdx / 2) + 1}`;
            };
            const timeline = [{ fen: normVarFen(startFen, 0), prevFen: null, mvInfo: null }];
            for (let i = 1; i < initSteps.length; i++) {
                const f = normVarFen(initSteps[i]?.fen, i);
                const u = initSteps[i]?.uci || null;
                timeline.push({ fen: f, prevFen: timeline[timeline.length - 1].fen, mvInfo: u ? { from: u.includes("@") ? null : u.slice(0, 2), to: u.includes("@") ? u.slice(2, 4) : u.slice(2, 4), uci: u, singleHalfMove: true, isDrop: u.includes("@") } : null });
            }
            for (let p = timeline.length; p <= totalTarget; p++) {
                const wsFen = _wsState.lastFensByPly?.[p];
                const wsUci = _wsState.lastMovesByPly[p] || null;
                if (wsFen) {
                    timeline.push({
                        fen: normVarFen(wsFen, p),
                        prevFen: timeline[timeline.length - 1].fen,
                        mvInfo: wsUci ? { from: wsUci.includes("@") ? null : wsUci.slice(0, 2), to: wsUci.slice(2, 4), uci: wsUci, singleHalfMove: true, isDrop: wsUci.includes("@") } : null
                    });
                }
            }
            const safeViewed = !isBrowsing ? (timeline.length - 1) : Math.min(viewedPly, timeline.length - 1);
            const tip = timeline[safeViewed] || timeline[timeline.length - 1];
            const tipFen = tip.fen;
            _cgCache.timeline = timeline;
            _cgCache.latestPly = timeline.length - 1;
            _cgCache.viewedPly = safeViewed;
            _cgCache.fen = tipFen;
            _cgCache.turn = (tipFen.split(" ")[1] === "b") ? "b" : "w";
            _cgCache.legalMoves = [];
            _cgCache.gameOver = isCgGameOver(hasResult);
            return;
        }
        const cm = new ChessMini(startFen);
        const timeline = [{ fen: cm.fen(), prevFen: null, mvInfo: null }];
        let ply = 0;
        for (let i = 1; i < initSteps.length; i++) {
            const uci = initSteps[i]?.uci;
            if (uci) {
                const prevFen = cm.fen();
                if (cm.moveUCI(uci)) {
                    const currFen = cm.fen();
                    const mvInfo = detectMoveBetweenFens(prevFen, currFen);
                    timeline.push({ fen: currFen, prevFen, mvInfo: mvInfo.uci ? mvInfo : { from: uci.slice(0, 2), to: uci.slice(2, 4), uci, singleHalfMove: true } });
                    ply++;
                }
            }
        }
        for (let p = ply + 1; p <= totalTarget; p++) {
            const prevFen = cm.fen();
            const wsUci = _wsState.lastMovesByPly[p];
            let moved = false;
            if (wsUci && cm.moveUCI(wsUci)) moved = true;
            else {
                const san = sans[p - 1];
                if (san && cm.moveSAN(san)) moved = true;
            }
            if (!moved) {
                const wsFen = _wsState.lastFensByPly?.[p];
                if (wsFen) {
                    if (wsFen.split(" ").length >= 4) {
                        cm.load(wsFen);
                    } else {
                        cm.load(`${wsFen} ${(p % 2 === 1) ? "b" : "w"} - - 0 ${Math.floor(p / 2) + 1}`);
                        let cast = "";
                        if (cm.b[60] === "K") { if (cm.b[63] === "R") cast += "K"; if (cm.b[56] === "R") cast += "Q"; }
                        if (cm.b[4] === "k")  { if (cm.b[7] === "r")  cast += "k"; if (cm.b[0] === "r")  cast += "q"; }
                        cm.castling = cast || "-";
                    }
                    if (isValidStandardFen(cm.fen())) {
                        timeline.push({ fen: cm.fen(), prevFen, mvInfo: detectMoveBetweenFens(prevFen, cm.fen()) });
                    } else {
                        cm.load(prevFen);
                    }
                }
                continue;
            }
            const currFen = cm.fen();
            const mvInfo = detectMoveBetweenFens(prevFen, currFen);
            timeline.push({ fen: currFen, prevFen, mvInfo });
        }
        if (!isBrowsing && domSnap?.fen) {
            const tlLast = timeline[timeline.length - 1];
            const tlPrev = timeline.length >= 2 ? timeline[timeline.length - 2] : null;
            if (tlLast && domBoardSig && domBoardSig !== tlLast.fen.split(" ")[0]) {
                if (!(tlPrev && domBoardSig === tlPrev.fen.split(" ")[0])) {
                    const cmCatch = new ChessMini(tlLast.fen);
                    const matchMv = cmCatch.genLegalMoves().find(m => {
                        const p = new ChessMini(tlLast.fen);
                        p.commitMove(m);
                        return p.fen().split(" ")[0] === domBoardSig;
                    });
                    if (matchMv) {
                        const prevF = cmCatch.fen();
                        cmCatch.commitMove(matchMv);
                        const currF = cmCatch.fen();
                        const uci = matchMv.from + matchMv.to + (matchMv.promotion || "");
                        timeline.push({ fen: currF, prevFen: prevF, mvInfo: { from: matchMv.from, to: matchMv.to, uci, singleHalfMove: true, wasCapture: false } });
                    } else {
                        timeline.push({ fen: domSnap.fen, prevFen: null, mvInfo: null });
                    }
                }
            }
        }
        const safeViewed = !isBrowsing ? (timeline.length - 1) : Math.min(viewedPly, timeline.length - 1);
        const viewedEntry = timeline[safeViewed] || timeline[timeline.length - 1];
        const cmView = new ChessMini(viewedEntry.fen);
        _cgCache.timeline = timeline;
        _cgCache.latestPly = timeline.length - 1;
        _cgCache.viewedPly = safeViewed;
        _cgCache.fen = cmView.fen();
        _cgCache.turn = cmView.turn;
        _cgCache.legalMoves = cmView.genLegalMoves().map(m => ({ from: m.from, to: m.to, promotion: m.promotion }));
    }
    _cgCache.gameOver = isCgGameOver(hasResult) || (_cgCache.viewedPly >= _cgCache.latestPly && _cgCache.legalMoves.length === 0);
}

function getCgGameProxy() {
    syncCgState();
    const isPz = isPuzzlePage();
    return {
        _isCgProxy: true,
        getVariant: () => detectActiveVariant().key,
        getFEN: () => _cgCache.pzInvalid ? null : _cgCache.fen,
        getTurn: () => _cgCache.turn,
        getPlayingAs: () => isPz ? (_cgCache.playingAs || (document.querySelector(".cg-wrap.orientation-black") ? 2 : 1)) : getCgPlayingColor(),
        isPlaying: () => isPz ? !_cgCache.gameOver : (document.body.classList.contains("playing") && _cgCache.viewedPly >= _cgCache.latestPly),
        isViewingLive: () => isPz ? (_cgCache.pzViewingLive !== false) : (_cgCache.viewedPly >= _cgCache.latestPly),
        isGameOver: () => _cgCache.gameOver,
        getLegalMoves: () => _cgCache.legalMoves
    };
}

function drawCgNativeArrow(move, id) {
    const svg = document.querySelector(".round__app__board svg.cg-shapes, .puzzle__board svg.cg-shapes, .puz-board svg.cg-shapes, .storm__board svg.cg-shapes, .racer__board svg.cg-shapes, svg.cg-shapes");
    if (!svg || !move || move.length < 4 || String(move).includes("@")) return;
    const g = svg.querySelector("g") || svg;
    g.querySelectorAll(`.cg-bot-native.${id}`).forEach(el => el.remove());
    const flipped = isBoardFlipped();
    const sqToCg = (sq) => {
        const f = sq.charCodeAt(0) - 97, r = parseInt(sq[1], 10) - 1;
        return { x: flipped ? (3.5 - f) : (f - 3.5), y: flipped ? (r - 3.5) : (3.5 - r) };
    };
    const a = sqToCg(move.slice(0, 2)), b = sqToCg(move.slice(2, 4));
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (!len) return;
    const ux = dx / len, uy = dy / len, px = -uy, py = ux;
    const headLen = 0.42, headW = 0.36;
    const ex = b.x - ux * headLen, ey = b.y - uy * headLen;
    const ns = "http://www.w3.org/2000/svg";
    const grp = document.createElementNS(ns, "g");
    grp.setAttribute("class", `cg-bot-native ${id}`);
    grp.setAttribute("opacity", "0.45");
    const line = document.createElementNS(ns, "line");
    line.setAttribute("x1", a.x); line.setAttribute("y1", a.y);
    line.setAttribute("x2", ex); line.setAttribute("y2", ey);
    line.setAttribute("stroke", "#15781B");
    line.setAttribute("stroke-width", "0.15625");
    line.setAttribute("stroke-linecap", "round");
    const poly = document.createElementNS(ns, "polygon");
    poly.setAttribute("points", `${b.x},${b.y} ${ex + px * (headW / 2)},${ey + py * (headW / 2)} ${ex - px * (headW / 2)},${ey - py * (headW / 2)}`);
    poly.setAttribute("fill", "#15781B");
    grp.appendChild(line);
    grp.appendChild(poly);
    g.appendChild(grp);
}

Object.assign(exports, {
    _cgCache,
    getCgInitData,
    getCgDomMoves,
    getCgPlayingColor,
    isCgGameOver,
    readCgDomBoardState,
    syncCgState,
    getCgGameProxy,
    drawCgNativeArrow
});
