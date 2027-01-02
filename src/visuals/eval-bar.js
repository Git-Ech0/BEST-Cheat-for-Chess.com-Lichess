const { state } = require("../core/state.js");
const { isWcSite, isCgSite, isSilentOn, isEvalBarOn, isBoardFlipped, getActiveGame } = require("../core/config.js");
const getCcVarBoardEl = (...args) => require("../chess/cc-variants-adapter.js").getCcVarBoardEl(...args);
const getWcBoardEl = (...args) => require("../chess/worldchess-adapter.js").getWcBoardEl(...args);
const { isOverlayHidden } = require("../features/cosmetics-streamer.js");
const { t } = require("../i18n/index.js");

// --- TOGGLEABLE EVALUATION BAR ---
const injectEvalStyles = () => {
    if (document.getElementById('real-eval-styles')) return;
    const style = document.createElement('style');
    style.id = 'real-eval-styles';
    style.innerHTML = `
        /* Chess.com: CSS Grid inside original board slot (left eval bar + square board) */
        .board-layout-chessboard.sf-cc-eval-host {
            display: grid !important;
            width: 100% !important;
            max-width: 100% !important;
            height: var(--sf-cc-eval-h, auto) !important;
            min-height: 0 !important;
            grid-template-columns: [evaluation] var(--sf-cc-bar-slot, 28px) [pieces] 0 [board] minmax(0, 1fr) [board-controls] var(--boardControlsWidth, auto) !important;
            grid-template-rows: auto !important;
            column-gap: 0 !important;
            align-items: start !important;
            align-content: start !important;
            justify-items: start !important;
            margin-left: 0 !important;
            margin-right: 0 !important;
            padding-left: 0 !important;
            padding-right: 0 !important;
            box-sizing: border-box !important;
            overflow: visible !important;
        }
        /* Chess.com Bughouse: NEVER mutate #board-layout-pieces / wc-hand-pieces / .hand-pieces layout or grid.
           Mount eval bar as a non-intrusive left rail strictly to the left of the native hand-pieces column. */
        .board-layout-chessboard.sf-cc-bughouse-eval {
            overflow: visible !important;
        }
        .board-layout-chessboard.sf-cc-bughouse-eval > wc-chess-board,
        .board-layout-chessboard.sf-cc-bughouse-eval > chess-board {
            overflow: visible !important;
        }
        .board-layout-chessboard.sf-cc-bughouse-eval #board-layout-evaluation,
        .board-layout-chessboard.sf-cc-bughouse-eval .board-layout-evaluation:not(#custom-eval-wrapper) {
            display: none !important;
        }
        .board-layout-chessboard.sf-cc-bughouse-eval > #custom-eval-wrapper {
            position: absolute !important;
            top: var(--sf-cc-bug-eval-top, 0px) !important;
            left: var(--sf-cc-bug-eval-left, -28px) !important;
            width: var(--sf-cc-bug-eval-w, 22px) !important;
            height: var(--sf-cc-eval-h, 100%) !important;
            min-height: 0 !important;
            margin: 0 !important;
            display: flex !important;
            align-items: stretch !important;
            z-index: 50 !important;
            pointer-events: none !important;
        }
        #board-layout-main:has(wc-hand-pieces) {
            overflow: visible !important;
        }
        .board-layout-chessboard.sf-cc-eval-host > chess-board,
        .board-layout-chessboard.sf-cc-eval-host > wc-chess-board,
        .board-layout-chessboard.sf-cc-eval-host > :not(#custom-eval-wrapper):not(#board-layout-evaluation):not(#board-layout-pieces):not(#board-layout-controls):not(.board-layout-controls):not(script):not(style):not(template) {
            grid-column: board !important;
            grid-row: 1 !important;
            width: 100% !important;
            max-width: 100% !important;
            height: auto !important;
            aspect-ratio: 1 / 1 !important;
            margin: 0 !important;
            justify-self: start !important;
            align-self: start !important;
            min-width: 0 !important;
            overflow: visible !important;
        }
        /* Chess.com Focus / Theatre Mode: size board purely from viewport/player space to prevent blow-up & clipping */
        body.theatre-mode .board-layout-chessboard.sf-cc-eval-host,
        body.focus-mode .board-layout-chessboard.sf-cc-eval-host,
        .board-layout-chessboard.sf-cc-eval-host.sf-cc-theatre {
            width: auto !important;
            max-width: 100% !important;
            height: auto !important;
            grid-template-columns: [evaluation] var(--sf-cc-bar-slot, 28px) [pieces] 0 [board] auto [board-controls] var(--boardControlsWidth, auto) !important;
            grid-template-rows: minmax(0, 1fr) !important;
            justify-content: center !important;
            align-items: center !important;
            margin-left: auto !important;
            margin-right: auto !important;
            overflow: visible !important;
        }

        body.theatre-mode .board-layout-chessboard.sf-cc-eval-host > chess-board,
        body.theatre-mode .board-layout-chessboard.sf-cc-eval-host > wc-chess-board,
        body.focus-mode .board-layout-chessboard.sf-cc-eval-host > chess-board,
        body.focus-mode .board-layout-chessboard.sf-cc-eval-host > wc-chess-board,
        .board-layout-chessboard.sf-cc-eval-host.sf-cc-theatre > chess-board,
        .board-layout-chessboard.sf-cc-eval-host.sf-cc-theatre > wc-chess-board {
            width: var(--sf-cc-board-sz, min(100%, calc(100dvh - 150px))) !important;
            height: var(--sf-cc-board-sz, min(100%, calc(100dvh - 150px))) !important;
            min-width: 0 !important;
            min-height: 0 !important;
            max-width: 100% !important;
            max-height: none !important;
            aspect-ratio: 1 / 1 !important;
            justify-self: start !important;
            align-self: center !important;
            overflow: visible !important;
        }
        body.theatre-mode .board-layout-chessboard.sf-cc-eval-host > #custom-eval-wrapper,
        body.focus-mode .board-layout-chessboard.sf-cc-eval-host > #custom-eval-wrapper,
        .board-layout-chessboard.sf-cc-eval-host.sf-cc-theatre > #custom-eval-wrapper {
            height: var(--sf-cc-board-sz, var(--sf-cc-eval-h, 100%)) !important;
            align-self: center !important;
        }
        body.theatre-mode .board-layout-chessboard.sf-cc-eval-host > #board-layout-controls,
        body.theatre-mode .board-layout-chessboard.sf-cc-eval-host > .board-layout-controls,
        body.focus-mode .board-layout-chessboard.sf-cc-eval-host > #board-layout-controls,
        body.focus-mode .board-layout-chessboard.sf-cc-eval-host > .board-layout-controls,
        .board-layout-chessboard.sf-cc-eval-host.sf-cc-theatre > #board-layout-controls,
        .board-layout-chessboard.sf-cc-eval-host.sf-cc-theatre > .board-layout-controls {
            grid-column: board-controls !important;
            grid-row: 1 !important;
            height: var(--sf-cc-board-sz, auto) !important;
            max-height: var(--sf-cc-board-sz, none) !important;
            align-self: center !important;
        }
        /* Hide any native Chess.com evaluation bar so it cannot cover our bar */
        .board-layout-chessboard.sf-cc-eval-host #board-layout-evaluation,
        .board-layout-chessboard.sf-cc-eval-host .board-layout-evaluation:not(#custom-eval-wrapper) {
            display: none !important;
        }
        .board-layout-chessboard.sf-cc-eval-host > #custom-eval-wrapper {
            grid-column: evaluation !important;
            grid-row: 1 !important;
            display: flex !important;
            align-items: stretch !important;
            align-self: stretch !important;
            width: 22px !important;
            min-width: 0 !important;
            margin: 0 6px 0 0 !important;
            height: var(--sf-cc-eval-h, 100%) !important;
            min-height: 0 !important;
            z-index: 50 !important;
            position: relative !important;
        }
        /* Chess.com Variants (.TheBoard-layers) & World Chess ([data-component="GameBoard"]): overlay left rail so board rect & piece transforms remain untouched */
        .sf-ccvar-eval-host {
            overflow: visible !important;
        }
        .sf-ccvar-eval-host > #custom-eval-wrapper.sf-ccvar-eval {
            position: absolute !important;
            top: 0 !important;
            left: -28px !important;
            width: 22px !important;
            height: var(--sf-ccvar-eval-h, 100%) !important;
            margin: 0 !important;
            display: flex !important;
            align-items: stretch !important;
            z-index: 50 !important;
            pointer-events: none !important;
        }
        @media (max-width: 960px) {
            .sf-ccvar-eval-host > #custom-eval-wrapper.sf-ccvar-eval {
                left: -16px !important;
                width: 12px !important;
            }
        }
        @media (max-width: 540px) {
            .sf-ccvar-eval-host > #custom-eval-wrapper.sf-ccvar-eval {
                left: -13px !important;
                width: 10px !important;
            }
        }
        .board-layout-chessboard.sf-cc-eval-host > #board-layout-controls,
        .board-layout-chessboard.sf-cc-eval-host > .board-layout-controls {
            grid-column: board-controls !important;
            grid-row: 1 !important;
            align-self: start !important;
            height: var(--sf-cc-eval-h, auto) !important;
            max-height: var(--sf-cc-eval-h, none) !important;
        }
        /* Lichess: CSS Grid inside original board slot (left eval bar + square board) */
        .sf-cg-eval-host {
            display: grid !important;
            grid-template-columns: 22px minmax(0, 1fr) !important;
            grid-template-rows: auto !important;
            column-gap: 6px !important;
            align-items: start !important;
            align-content: start !important;
            height: auto !important;
            box-sizing: border-box !important;
            padding: 0 !important;
            overflow: visible !important;
        }
        .sf-cg-eval-host > #custom-eval-wrapper.sf-cg-eval {
            grid-column: 1 !important;
            grid-row: 1 !important;
            position: relative !important;
            inset: auto !important;
            width: 100% !important;
            min-width: 0 !important;
            height: var(--sf-cg-eval-h, auto) !important;
            align-self: stretch !important;
            margin: 0 !important;
            z-index: 50 !important;
        }
        .sf-cg-eval-host > .cg-wrap {
            grid-column: 2 !important;
            grid-row: 1 !important;
            position: relative !important;
            inset: auto !important;
            width: 100% !important;
            max-width: 100% !important;
            height: auto !important;
            aspect-ratio: 1 / 1 !important;
            min-width: 0 !important;
            overflow: visible !important;
        }
        @media (max-width: 799px) {
            .sf-cg-eval-host {
                grid-template-columns: 14px minmax(0, 1fr) !important;
                column-gap: 4px !important;
            }
        }
        /* Bar */
        #custom-eval-wrapper .sf-eval-bar {
            display: block !important;
            position: absolute !important;
            top: 0 !important;
            left: 0 !important;
            right: 0 !important;
            bottom: 0 !important;
            width: 100% !important;
            height: 100% !important;
            border-radius: 4px !important;
            overflow: hidden !important;
            background: #262421 !important;
            box-shadow: 0 2px 10px rgba(0,0,0,0.35);
            user-select: none;
        }
        /* Score label */
        #custom-eval-wrapper .sf-eval-score {
            display: block !important;
            position: absolute !important;
            left: 0; right: 0;
            text-align: center;
            font-weight: 800;
            font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
            font-size: 9px;
            line-height: 1.2;
            letter-spacing: -0.04em;
            padding: 0 1px;
            z-index: 3 !important;
            pointer-events: none;
            transition: top 0.35s ease, bottom 0.35s ease, color 0.2s ease;
            text-rendering: geometricPrecision;
            -webkit-font-smoothing: antialiased;
            -moz-osx-font-smoothing: grayscale;
            transform: translateZ(0);
        }
        #custom-eval-wrapper .sf-eval-dark  { color: #262421 !important; }
        #custom-eval-wrapper .sf-eval-light { color: #ffffff !important; }
        /* Fill layers */
        #custom-eval-wrapper .sf-eval-fill {
            display: block !important;
            position: relative !important;
            width: 100% !important;
            height: 100% !important;
            overflow: hidden !important;
        }
        #custom-eval-wrapper .sf-eval-color {
            display: block !important;
            position: absolute !important;
            top: 0; left: 0;
            width: 100% !important;
            height: 100% !important;
            transition: transform 0.35s cubic-bezier(0.16, 1, 0.3, 1);
            will-change: transform;
        }
        #custom-eval-wrapper .sf-eval-black { background: #262421 !important; }
        #custom-eval-wrapper .sf-eval-draw  { background: #9e9e9e !important; transform: translate3d(0px, 100%, 0px); }
        #custom-eval-wrapper .sf-eval-white { background: #ffffff !important; }
        /* Flip the bar when playing as black */
        #custom-eval-wrapper .sf-eval-bar.sf-eval-flipped {
            transform: scaleY(-1);
        }
        /* Counter-rotate the label so text stays upright and readable */
        #custom-eval-wrapper .sf-eval-bar.sf-eval-flipped .sf-eval-score {
            transform: scaleY(-1);
        }
        @media (max-width: 960px) {
            .board-layout-chessboard.sf-cc-eval-host {
                --sf-cc-bar-slot: 16px;
            }
            .board-layout-chessboard.sf-cc-eval-host > #custom-eval-wrapper {
                width: 12px !important;
                margin: 0 4px 0 0 !important;
            }
            #custom-eval-wrapper .sf-eval-score {
                font-size: 7px !important;
            }
        }
        @media (max-width: 540px) {
            .board-layout-chessboard.sf-cc-eval-host {
                --sf-cc-bar-slot: 13px;
            }
            .board-layout-chessboard.sf-cc-eval-host > #custom-eval-wrapper {
                width: 10px !important;
                margin: 0 3px 0 0 !important;
            }
            #custom-eval-wrapper .sf-eval-score {
                font-size: 6.5px !important;
            }
        }
    `;
    document.head.appendChild(style);
};

const EvalBar = {
    el: null, whiteFill: null, scoreAbbr: null, barInner: null, _resizeBound: false, _ro: null, _roTarget: null, _bodyMo: null, _hasActiveDom: false,

    ensureObserver: (targetEl) => {
        if (!targetEl || EvalBar._roTarget === targetEl) return;
        if (EvalBar._ro) { try { EvalBar._ro.disconnect(); } catch (_) {} }
        EvalBar._roTarget = targetEl;
        if (typeof ResizeObserver === "function") {
            EvalBar._ro = new ResizeObserver(() => {
                if (EvalBar.el && EvalBar.el.isConnected) EvalBar.syncLayout();
            });
            EvalBar._ro.observe(targetEl);
        }
    },

    ensureBodyObserver: () => {
        if (EvalBar._bodyMo || isCgSite() || typeof MutationObserver !== "function" || !document.body) return;
        EvalBar._bodyMo = new MutationObserver(() => {
            if (EvalBar.el && EvalBar.el.isConnected) EvalBar.syncLayout();
        });
        EvalBar._bodyMo.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    },

    _computeTheatreBoardSize: (boardLayout) => {
        const vw = document.documentElement?.clientWidth || window.innerWidth || 1280;
        const vh = document.documentElement?.clientHeight || window.innerHeight || 800;
        const mainEl = boardLayout.closest?.('#board-layout-main');
        const topP = document.getElementById('board-layout-player-top');
        const botP = document.getElementById('board-layout-player-bottom');
        const sidebarEl = document.getElementById('board-layout-sidebar');
        const ctrlEl = boardLayout.querySelector('#board-layout-controls, .board-layout-controls');
        const evalW = vw <= 540 ? 13 : (vw <= 960 ? 16 : 28);
        const ctrlW = Math.ceil(ctrlEl?.getBoundingClientRect?.().width || 0);
        const mainRect = mainEl?.getBoundingClientRect?.();
        const topRect = topP?.getBoundingClientRect?.();
        const botRect = botP?.getBoundingClientRect?.();
        const sideRect = sidebarEl?.getBoundingClientRect?.();

        const playersStacked = Boolean(
            (topRect && mainRect && topRect.height > 0 && topRect.height < vh * 0.25 && topRect.width > mainRect.width * 0.45) ||
            (botRect && mainRect && botRect.height > 0 && botRect.height < vh * 0.25 && botRect.width > mainRect.width * 0.45)
        );
        const usedH = playersStacked ? ((topRect?.height || 0) + (botRect?.height || 0) + 28) : 24;
        const availH = Math.max(220, vh - usedH);
        let availW = (mainRect?.width || vw) - evalW - ctrlW - 16;
        if (sideRect && sideRect.width > 0 && mainRect && sideRect.left > mainRect.left + 200) {
            availW = Math.min(availW, sideRect.left - mainRect.left - evalW - ctrlW - 16);
        }
        return Math.floor(Math.min(availH, Math.max(220, availW)));
    },

    syncLayout: () => {
        if (!isEvalBarOn() || isSilentOn() || isOverlayHidden("evalBar")) { EvalBar.destroy(); return; }
        EvalBar._lastSyncAt = performance.now();
        if (!EvalBar._resizeBound) {
            EvalBar._resizeBound = true;
            window.addEventListener('resize', () => {
                if (EvalBar.el && EvalBar.el.isConnected) EvalBar.syncLayout();
            });
        }
        if (isCgSite()) {
            const cgBoardWrap = document.querySelector('.round__app__board, .puzzle__board, .puz-board, .storm__board, .racer__board');
            if (!cgBoardWrap) return;
            EvalBar._hasActiveDom = true;
            if (!cgBoardWrap.classList.contains('sf-cg-eval-host')) {
                cgBoardWrap.classList.add('sf-cg-eval-host');
                try { window.dispatchEvent(new Event('resize')); } catch (_) {}
            }
            const cgCont = cgBoardWrap.querySelector('cg-container');
            if (cgCont) EvalBar.ensureObserver(cgCont);
            const h = cgCont?.offsetHeight || Math.round(cgCont?.getBoundingClientRect?.().height || 0);
            if (h > 0) {
                const val = h + 'px';
                if (cgBoardWrap.style.getPropertyValue('--sf-cg-eval-h') !== val) {
                    cgBoardWrap.style.setProperty('--sf-cg-eval-h', val);
                }
            }
        } else {
            const wcBoardWrap = isWcSite()
                ? (document.querySelector('[data-component="GameLayoutCenter"] [data-component="GameBoard"]') || getWcBoardEl()?.parentElement || getWcBoardEl())
                : null;
            const ccVarBoard = !wcBoardWrap ? getCcVarBoardEl() : null;
            const hostEl = wcBoardWrap || ccVarBoard;
            if (hostEl) {
                EvalBar._hasActiveDom = true;
                if (!hostEl.classList.contains('sf-ccvar-eval-host')) {
                    hostEl.classList.add('sf-ccvar-eval-host');
                }
                if (wcBoardWrap && getComputedStyle?.(hostEl)?.position === "static" && hostEl.style) {
                    hostEl.style.position = "relative";
                    if (hostEl.dataset) hostEl.dataset.sfWcPos = "1";
                }
                const sizeEl = wcBoardWrap ? (wcBoardWrap.querySelector?.('[data-cg-type="board"], .cg-board') || wcBoardWrap) : ccVarBoard;
                EvalBar.ensureObserver(sizeEl);
                const h = sizeEl.offsetHeight || Math.round(sizeEl.getBoundingClientRect?.().height || 0);
                if (h > 0) {
                    const val = h + 'px';
                    if (hostEl.style.getPropertyValue('--sf-ccvar-eval-h') !== val) {
                        hostEl.style.setProperty('--sf-ccvar-eval-h', val);
                    }
                }
                return;
            }
            const boardLayout = document.querySelector('#board-layout-main .board-layout-chessboard, .board-layout-chessboard');
            if (!boardLayout) return;
            EvalBar._hasActiveDom = true;
            EvalBar.ensureBodyObserver();
            const isBughouse = Boolean(boardLayout.querySelector('wc-hand-pieces'));
            const bEl = boardLayout.querySelector('wc-chess-board#board-single, chess-board#board-single, chess-board, wc-chess-board');
            if (isBughouse) {
                boardLayout.classList.remove('sf-cc-eval-host', 'sf-cc-theatre');
                boardLayout.classList.add('sf-cc-bughouse-eval');
                boardLayout.style.removeProperty('--sf-cc-board-sz');
                if (EvalBar.el) {
                    EvalBar.el.style.removeProperty("transform");
                    if (EvalBar.el.dataset) EvalBar.el.dataset.sfShift = "0";
                }
                if (getComputedStyle?.(boardLayout)?.position === "static") {
                    boardLayout.style.position = "relative";
                    boardLayout.dataset.sfBugPos = "1";
                }
                if (bEl) EvalBar.ensureObserver(bEl);
                const vw = document.documentElement?.clientWidth || window.innerWidth || 1280;
                const barW = vw <= 540 ? 10 : (vw <= 960 ? 12 : 22);
                const gap = vw <= 540 ? 3 : (vw <= 960 ? 4 : 6);
                const hostRect = boardLayout.getBoundingClientRect?.();
                const bRect = bEl?.getBoundingClientRect?.();
                const handEl = boardLayout.querySelector('#board-layout-pieces .hand-pieces, #board-layout-pieces wc-hand-pieces, wc-hand-pieces');
                const hRect = handEl?.getBoundingClientRect?.();
                const h = Math.round(bRect?.height || bEl?.offsetHeight || 0);
                if (h > 0) boardLayout.style.setProperty('--sf-cc-eval-h', h + 'px');
                boardLayout.style.setProperty('--sf-cc-bug-eval-w', barW + 'px');
                if (hostRect) {
                    const topPx = bRect ? Math.round(bRect.top - hostRect.top) : 0;
                    const leftRef = (hRect && hRect.width > 0 && hRect.left < (bRect?.left ?? Infinity))
                        ? hRect.left
                        : (bRect?.left ?? hostRect.left);
                    const leftPx = Math.round(leftRef - hostRect.left) - barW - gap;
                    boardLayout.style.setProperty('--sf-cc-bug-eval-top', topPx + 'px');
                    boardLayout.style.setProperty('--sf-cc-bug-eval-left', leftPx + 'px');
                }
                return;
            }
            boardLayout.classList.remove('sf-cc-bughouse-eval');
            if (boardLayout.dataset?.sfBugPos === "1") {
                boardLayout.style.position = "";
                delete boardLayout.dataset.sfBugPos;
            }
            boardLayout.style.removeProperty('--sf-cc-bug-eval-left');
            boardLayout.style.removeProperty('--sf-cc-bug-eval-top');
            boardLayout.style.removeProperty('--sf-cc-bug-eval-w');
            if (!boardLayout.classList.contains('sf-cc-eval-host')) {
                boardLayout.classList.add('sf-cc-eval-host');
            }
            const isTheatre = Boolean(
                document.body?.classList?.contains('theatre-mode') ||
                document.body?.classList?.contains('focus-mode') ||
                document.querySelector('.player-theatre, .focus-mode-sidebar-component')
            );
            boardLayout.classList.toggle('sf-cc-theatre', isTheatre);
            const mainContainer = isTheatre ? (boardLayout.closest?.('#board-layout-main') || null) : null;
            if (isTheatre && mainContainer) EvalBar.ensureObserver(mainContainer);
            else if (bEl && !isTheatre) EvalBar.ensureObserver(bEl);
            if (isTheatre) {
                const sz = EvalBar._computeTheatreBoardSize(boardLayout);
                if (sz > 0) {
                    const val = sz + 'px';
                    if (boardLayout.style.getPropertyValue('--sf-cc-board-sz') !== val) {
                        boardLayout.style.setProperty('--sf-cc-board-sz', val);
                    }
                    if (boardLayout.style.getPropertyValue('--sf-cc-eval-h') !== val) {
                        boardLayout.style.setProperty('--sf-cc-eval-h', val);
                    }
                }
            } else {
                boardLayout.style.removeProperty('--sf-cc-board-sz');
                const h = bEl?.offsetHeight || Math.round(bEl?.getBoundingClientRect?.().height || 0);
                if (h > 0) {
                    const val = h + 'px';
                    if (boardLayout.style.getPropertyValue('--sf-cc-eval-h') !== val) {
                        boardLayout.style.setProperty('--sf-cc-eval-h', val);
                    }
                }
            }
        }
    },

    create: () => {
        if (!isEvalBarOn() || isSilentOn() || isOverlayHidden("evalBar")) { EvalBar.destroy(); return; }
        if (EvalBar.el && EvalBar.el.isConnected && EvalBar.whiteFill) {
            if ((performance.now() - (EvalBar._lastSyncAt || 0)) >= 1200) EvalBar.syncLayout();
            return;
        }

        injectEvalStyles();

        const cgBoardWrap = isCgSite() ? document.querySelector('.round__app__board, .puzzle__board, .puz-board, .storm__board, .racer__board') : null;
        const wcBoardWrap = (!cgBoardWrap && isWcSite())
            ? (document.querySelector('[data-component="GameLayoutCenter"] [data-component="GameBoard"]') || getWcBoardEl()?.parentElement || getWcBoardEl())
            : null;
        const ccVarBoard = (!cgBoardWrap && !wcBoardWrap) ? getCcVarBoardEl() : null;
        const boardLayout = cgBoardWrap || wcBoardWrap || ccVarBoard || document.querySelector('#board-layout-main .board-layout-chessboard, .board-layout-chessboard');
        if (!boardLayout) return;
        if (cgBoardWrap) {
            cgBoardWrap.classList.add('sf-cg-eval-host');
            const mainEl = document.querySelector('main.round, main.puzzle, .racer-app, .storm-app, main.storm, main.racer');
            if (mainEl) mainEl.classList.add('with-cg-eval');
        } else if (wcBoardWrap || ccVarBoard) {
            const hEl = wcBoardWrap || ccVarBoard;
            hEl.classList.add('sf-ccvar-eval-host');
            if (wcBoardWrap && getComputedStyle?.(hEl)?.position === "static" && hEl.style) {
                hEl.style.position = "relative";
                if (hEl.dataset) hEl.dataset.sfWcPos = "1";
            }
        } else if (boardLayout.querySelector('wc-hand-pieces')) {
            boardLayout.classList.remove('sf-cc-eval-host');
            boardLayout.classList.add('sf-cc-bughouse-eval');
        } else {
            boardLayout.classList.remove('sf-cc-bughouse-eval');
            boardLayout.classList.add('sf-cc-eval-host');
        }

        const wantClass = cgBoardWrap ? 'sf-eval-wrapper sf-cg-eval' : ((wcBoardWrap || ccVarBoard) ? 'sf-eval-wrapper sf-ccvar-eval' : 'sf-eval-wrapper');
        // If already built, re-attach if host changed, re-bind refs and ensure visible
        const existing = document.getElementById('custom-eval-wrapper');
        if (existing) {
            existing.className = wantClass;
            if (existing.parentElement !== boardLayout) boardLayout.prepend(existing);
            existing.style.display = 'flex';
            EvalBar.el = existing;
            EvalBar.barInner = existing.querySelector('.sf-eval-bar');
            EvalBar.whiteFill = existing.querySelector('.sf-eval-white');
            EvalBar.scoreAbbr = existing.querySelector('.sf-eval-score');
            EvalBar.syncLayout();
            return;
        }

        const wrapper = document.createElement('div');
        wrapper.id = 'custom-eval-wrapper';
        wrapper.className = wantClass;
        wrapper.style.cssText = 'display:flex; align-items:stretch; align-self:stretch; min-height:0; position:relative; z-index:50;';
        wrapper.innerHTML = `
            <div class="sf-eval-bar">
                <span class="sf-eval-score sf-eval-dark" style="bottom:8px;">0.0</span>
                <div class="sf-eval-fill">
                    <div class="sf-eval-color sf-eval-black"></div>
                    <div class="sf-eval-color sf-eval-draw"></div>
                    <div class="sf-eval-color sf-eval-white" style="transform:translate3d(0px,50%,0px);"></div>
                </div>
            </div>
        `;
        boardLayout.prepend(wrapper);
        EvalBar.el = wrapper;
        EvalBar.barInner = wrapper.querySelector('.sf-eval-bar');
        EvalBar.whiteFill = wrapper.querySelector('.sf-eval-white');
        EvalBar.scoreAbbr = wrapper.querySelector('.sf-eval-score');
        EvalBar._lastRenderSig = "";
        EvalBar.syncLayout();
    },

    destroy: () => {
        if (!EvalBar._hasActiveDom && !EvalBar.el && !document.getElementById('custom-eval-wrapper')) return;
        EvalBar._hasActiveDom = false;
        if (EvalBar._ro) { try { EvalBar._ro.disconnect(); } catch (_) {} EvalBar._ro = null; EvalBar._roTarget = null; }
        if (EvalBar._bodyMo) { try { EvalBar._bodyMo.disconnect(); } catch (_) {} EvalBar._bodyMo = null; }
        const hadCgHost = document.querySelector('.sf-cg-eval-host') !== null;

        document.querySelectorAll('main.with-cg-eval').forEach(el => el.classList.remove('with-cg-eval'));
        document.querySelectorAll('.sf-cg-eval-host').forEach(el => {
            el.classList.remove('sf-cg-eval-host');
            el.style.removeProperty('--sf-eval-bar-w');
            el.style.removeProperty('--sf-eval-gutter');
            el.style.removeProperty('--sf-eval-h');
            el.style.removeProperty('--sf-cg-eval-h');
            el.style.height = '';
            el.style.maxWidth = '';
        });
        document.querySelectorAll('.sf-ccvar-eval-host').forEach(el => {
            el.classList.remove('sf-ccvar-eval-host');
            el.style.removeProperty('--sf-ccvar-eval-h');
            if (el.dataset?.sfWcPos === "1") {
                el.style.position = "";
                delete el.dataset.sfWcPos;
            }
        });
        const boardLayout = document.querySelector('#board-layout-main .board-layout-chessboard, .board-layout-chessboard');
        if (boardLayout) {
            boardLayout.classList.remove('sf-cc-eval-host', 'sf-cc-theatre', 'sf-cc-bughouse-eval');
            if (boardLayout.dataset?.sfBugPos === "1") {
                boardLayout.style.position = "";
                delete boardLayout.dataset.sfBugPos;
            }
            boardLayout.style.removeProperty('--sf-cc-bug-eval-left');
            boardLayout.style.removeProperty('--sf-cc-bug-eval-top');
            boardLayout.style.removeProperty('--sf-cc-bug-eval-w');
            boardLayout.style.removeProperty('--sf-cc-eval-h');
            boardLayout.style.removeProperty('--sf-cc-board-sz');
            boardLayout.style.removeProperty('--sf-cc-bar-slot');
            boardLayout.style.removeProperty('--sf-cc-bar-w');
            boardLayout.style.removeProperty('--sf-cc-gap');
            boardLayout.style.removeProperty('--sf-cc-eval-col');
            boardLayout.style.removeProperty('--sf-cc-board-col');
            boardLayout.style.width = '';
            boardLayout.style.height = '';
            boardLayout.style.maxWidth = '';
            const bEl = boardLayout.querySelector('chess-board, wc-chess-board');
            if (bEl) { bEl.style.transform = ''; bEl.style.transformOrigin = ''; }
        }
        document.querySelectorAll('.round__app__board cg-container, .puzzle__board cg-container, .puz-board cg-container, .storm__board cg-container, .racer__board cg-container').forEach(el => {
            el.style.transform = '';
            el.style.transformOrigin = '';
        });
        document.querySelectorAll('.round__app__board .cg-wrap, .puzzle__board .cg-wrap, .puz-board .cg-wrap, .storm__board .cg-wrap, .racer__board .cg-wrap').forEach(el => {
            el.style.width = '';
            el.style.height = '';
        });
        const existing = document.getElementById('custom-eval-wrapper');
        if (existing) {
            existing.style.display = 'none';
            existing.style.removeProperty("transform");
            if (existing.dataset) existing.dataset.sfShift = "0";
        }
        EvalBar.el = null; EvalBar.barInner = null;
        EvalBar.whiteFill = null; EvalBar.scoreAbbr = null;
        EvalBar._lastRenderSig = "";
        const styleEl = document.getElementById('real-eval-styles');
        if (styleEl) styleEl.remove();
        if (hadCgHost) {
            try { window.dispatchEvent(new Event('resize')); } catch (_) {}
        }
    },

    _lastRenderSig: "",
    update: (evalScore, mate) => {
        if (!isEvalBarOn() || isSilentOn() || isOverlayHidden("evalBar")) { EvalBar.destroy(); return; }
        if (!EvalBar.el || !EvalBar.whiteFill) EvalBar.create();
        else if (!EvalBar._lastSyncAt || (performance.now() - EvalBar._lastSyncAt) >= 1200) EvalBar.syncLayout();
        if (!EvalBar.whiteFill || !EvalBar.scoreAbbr) return;

        const playingAsBlack = (state.playingAs === 2) || isBoardFlipped(state.board);
        let percentage = 50, displayScore = '0.0';
        const m = (mate !== null && mate !== undefined && mate !== 0) ? parseInt(mate, 10) : NaN;
        const ev = (evalScore !== null && evalScore !== undefined) ? parseFloat(evalScore) : NaN;
        if (Number.isFinite(m) && m !== 0) {
            displayScore = (Math.abs(m) >= 999 ? 'M0' : 'M' + Math.abs(m));
            percentage = m > 0 ? 0 : 100;
        } else if (Number.isFinite(ev)) {
            displayScore = Math.abs(ev) >= 10 ? Math.round(ev).toString() : ev.toFixed(1);
            if (ev > 0 && displayScore !== '0.0') displayScore = '+' + displayScore;
            percentage = 50 - (Math.atan(ev / 2.5) / (Math.PI / 2) * 50);
            percentage = Math.max(5, Math.min(95, percentage));
        }
        const pctStr = percentage.toFixed(2);
        const whiteIsBigger = percentage <= 50;
        const sig = `${playingAsBlack ? 1 : 0}|${pctStr}|${displayScore}|${whiteIsBigger ? 1 : 0}`;
        if (EvalBar._lastRenderSig === sig) return;
        EvalBar._lastRenderSig = sig;

        if (EvalBar.barInner) {
            EvalBar.barInner.classList.toggle('sf-eval-flipped', playingAsBlack);
        }
        EvalBar.whiteFill.style.transform = `translate3d(0px,${pctStr}%,0px)`;
        EvalBar.scoreAbbr.innerText = displayScore;

        if (whiteIsBigger) {
            EvalBar.scoreAbbr.className = 'sf-eval-score sf-eval-dark';
            EvalBar.scoreAbbr.style.bottom = '8px';
            EvalBar.scoreAbbr.style.top = '';
        } else {
            EvalBar.scoreAbbr.className = 'sf-eval-score sf-eval-light';
            EvalBar.scoreAbbr.style.top = '8px';
            EvalBar.scoreAbbr.style.bottom = '';
        }
    },

    reset: () => {
        EvalBar._lastRenderSig = "";
        if (!EvalBar.whiteFill) return;
        EvalBar.whiteFill.style.transform = 'translate3d(0px,50%,0px)';
        if (EvalBar.scoreAbbr) {
            EvalBar.scoreAbbr.innerText = '0.0';
            EvalBar.scoreAbbr.className = 'sf-eval-score sf-eval-dark';
            EvalBar.scoreAbbr.style.bottom = '8px';
            EvalBar.scoreAbbr.style.top = '';
        }
    }
};

// --- EVAL STATUS LOGIC ---
function getEvalStatusData(val, isMate) {
    const pa = state.playingAs || (isBoardFlipped(state.board) ? 2 : 1);
    let relativeScore = (pa === 2) ? -val : val;
    if (isMate) {
        if (relativeScore > 0) return { text: t("evalWinMate"), color: "#2ea043" };
        return { text: t("evalLoseMate"), color: "#f85149" };
    }
    if (relativeScore > 2.5) return { text: t("evalDecisiveWin"), color: "#2ea043" };
    if (relativeScore > 1.2) return { text: t("evalClearAdv"), color: "#3fb950" };
    if (relativeScore > 0.3) return { text: t("evalSlightAdv"), color: "#7ee787" };
    if (relativeScore >= -0.3) return { text: t("evalEqual"), color: "#8b949e" };
    if (relativeScore >= -1.2) return { text: t("evalSlightDis"), color: "#ffa657" };
    if (relativeScore >= -2.5) return { text: t("evalClearDis"), color: "#ff7b72" };
    return { text: t("evalDecisiveDis"), color: "#f85149" };
}

const BughouseTooltip = {
    el: null,
    _ensureStyles: () => {
        if (document.getElementById("sf-bughouse-tip-styles")) return;
        const style = document.createElement("style");
        style.id = "sf-bughouse-tip-styles";
        style.innerHTML = `
            #sf-bughouse-tip {
                width: 100%;
                max-width: 386px;
                box-sizing: border-box;
                margin: 8px auto 4px;
                padding: 8px 10px 7px;
                border-radius: 9px;
                background: rgba(22, 27, 34, 0.95);
                border: 1px solid rgba(255, 255, 255, 0.12);
                box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
                color: #e6edf3;
                font: 600 12px/1.25 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
                user-select: none;
                flex-shrink: 0;
            }
            #sf-bughouse-tip .sf-bt-hdr {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                margin-bottom: 6px;
            }
            #sf-bughouse-tip .sf-bt-main {
                display: flex;
                align-items: center;
                gap: 6px;
                min-width: 0;
            }
            #sf-bughouse-tip .sf-bt-dot {
                width: 8px;
                height: 8px;
                border-radius: 50%;
                flex-shrink: 0;
                background: #8b949e;
            }
            #sf-bughouse-tip .sf-bt-headline {
                font-size: 12px;
                font-weight: 700;
                color: #e6edf3;
                line-height: 1.25;
            }
            #sf-bughouse-tip .sf-bt-eval {
                font: 700 10px/1 ui-monospace, SFMono-Regular, Menlo, monospace;
                padding: 3px 5px;
                border-radius: 4px;
                background: rgba(255, 255, 255, 0.08);
                color: #c9d1d9;
                flex-shrink: 0;
            }
            #sf-bughouse-tip .sf-bt-box {
                border-radius: 7px;
                padding: 5px 7px;
                margin-bottom: 5px;
            }
            #sf-bughouse-tip .sf-bt-box-take {
                background: rgba(46, 160, 67, 0.12);
                border: 1px solid rgba(63, 185, 80, 0.28);
            }
            #sf-bughouse-tip .sf-bt-box-avoid {
                background: rgba(248, 81, 73, 0.11);
                border: 1px solid rgba(248, 81, 73, 0.28);
            }
            #sf-bughouse-tip .sf-bt-row-title {
                font-size: 9.5px;
                font-weight: 800;
                letter-spacing: 0.05em;
                text-transform: uppercase;
                margin-bottom: 4px;
            }
            #sf-bughouse-tip .sf-bt-box-take .sf-bt-row-title { color: #56d364; }
            #sf-bughouse-tip .sf-bt-box-avoid .sf-bt-row-title { color: #ff7b72; }
            #sf-bughouse-tip .sf-bt-chips {
                display: flex;
                flex-wrap: wrap;
                gap: 4px;
                min-height: 20px;
                align-items: center;
            }
            #sf-bughouse-tip .sf-bt-chip {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                padding: 2px 6px;
                border-radius: 999px;
                font-size: 11px;
                font-weight: 700;
                line-height: 1.3;
                background: rgba(255, 255, 255, 0.07);
                color: #f0f6fc;
                border: 1px solid rgba(255, 255, 255, 0.12);
            }
            #sf-bughouse-tip .sf-bt-box-take .sf-bt-chip.is-urgent {
                background: rgba(46, 160, 67, 0.34);
                border-color: #3fb950;
            }
            #sf-bughouse-tip .sf-bt-box-avoid .sf-bt-chip.is-urgent {
                background: rgba(248, 81, 73, 0.32);
                border-color: #f85149;
            }
            #sf-bughouse-tip .sf-bt-tag {
                font-size: 9.5px;
                font-weight: 600;
                opacity: 0.85;
            }
            #sf-bughouse-tip .sf-bt-empty {
                font-size: 11px;
                font-weight: 500;
                color: #8b949e;
            }
            #sf-bughouse-tip .sf-bt-emote {
                width: 22px;
                height: 22px;
                display: inline-block;
                flex-shrink: 0;
                background-repeat: no-repeat;
                background-position: center;
                background-size: contain;
                border-radius: 3px;
            }
            #sf-bughouse-tip .sf-bt-time {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 6px;
                margin-bottom: 5px;
                padding: 4px 7px;
                border-radius: 6px;
                background: rgba(88, 166, 255, 0.12);
                border: 1px solid rgba(88, 166, 255, 0.28);
                font-size: 11px;
                line-height: 1.25;
            }
            #sf-bughouse-tip .sf-bt-time[data-tone="good"] { background: rgba(46, 160, 67, 0.16); border-color: rgba(63, 185, 80, 0.38); }
            #sf-bughouse-tip .sf-bt-time[data-tone="warn"] { background: rgba(210, 153, 34, 0.16); border-color: rgba(210, 153, 34, 0.4); }
            #sf-bughouse-tip .sf-bt-time[data-tone="bad"]  { background: rgba(248, 81, 73, 0.16); border-color: rgba(248, 81, 73, 0.4); }
            #sf-bughouse-tip .sf-bt-time-lbl { font-weight: 800; color: #f0f6fc; white-space: nowrap; }
            #sf-bughouse-tip .sf-bt-time-dtl { font: 600 10px/1.2 ui-monospace, SFMono-Regular, Menlo, monospace; color: #c9d1d9; text-align: right; }
            #sf-bughouse-tip .sf-bt-note {
                font-size: 10px;
                font-weight: 500;
                color: #8b949e;
                line-height: 1.25;
                margin-top: 2px;
            }
        `;
        (document.head || document.documentElement)?.appendChild?.(style);
    },
    _applyCcEmote: (iconEl, item) => {
        if (!iconEl) return;
        const code = item?.emote || "";
        if (code && typeof document !== "undefined" && typeof document.querySelector === "function") {
            const src = document.querySelector(`.bughouse-emoticons-component .bughouse-emoticon-${code}`);
            if (src && typeof getComputedStyle === "function") {
                try {
                    const probes = [getComputedStyle(src), getComputedStyle(src, "::before"), getComputedStyle(src, "::after")];
                    for (const cs of probes) {
                        if (cs && cs.backgroundImage && cs.backgroundImage !== "none") {
                            iconEl.className = "sf-bt-emote";
                            if (iconEl.style) {
                                iconEl.style.backgroundImage = cs.backgroundImage;
                                if (cs.backgroundPosition) iconEl.style.backgroundPosition = cs.backgroundPosition;
                                if (cs.backgroundSize) iconEl.style.backgroundSize = cs.backgroundSize;
                                if (cs.backgroundRepeat) iconEl.style.backgroundRepeat = cs.backgroundRepeat;
                            }
                            return;
                        }
                    }
                } catch (_) {}
            }
        }
        iconEl.textContent = item.icon;
    },
    _renderChips: (container, list, emptyText) => {
        if (!container) return;
        container.innerHTML = "";
        if (!list || !list.length) {
            const span = document.createElement("span");
            span.className = "sf-bt-empty";
            span.textContent = emptyText;
            container.appendChild(span);
            return;
        }
        for (const item of list) {
            const chip = document.createElement("span");
            chip.className = item.urgent ? "sf-bt-chip is-urgent" : "sf-bt-chip";
            const icon = document.createElement("span");
            BughouseTooltip._applyCcEmote(icon, item);
            const name = document.createElement("span");
            name.textContent = item.name;
            chip.appendChild(icon);
            chip.appendChild(name);
            if (item.tag) {
                const tag = document.createElement("span");
                tag.className = "sf-bt-tag";
                tag.textContent = item.tag;
                chip.appendChild(tag);
            }
            container.appendChild(chip);
        }
    },
    update: (mySide = "w") => {
        if (isSilentOn() || isOverlayHidden("evalBar")) {
            BughouseTooltip.destroy();
            return;
        }
        const partnerRoot = document.querySelector?.(".bughouse-chessboard-component");
        if (!partnerRoot) {
            BughouseTooltip.destroy();
            return;
        }
        BughouseTooltip._ensureStyles();
        let el = BughouseTooltip.el;
        if (!el || !el.isConnected) {
            el = document.getElementById("sf-bughouse-tip");
        }
        if (!el) {
            el = document.createElement("div");
            el.id = "sf-bughouse-tip";
            el.setAttribute("role", "status");
            el.innerHTML = `
                <div class="sf-bt-hdr">
                    <div class="sf-bt-main"><span class="sf-bt-dot"></span><span class="sf-bt-headline"></span></div>
                    <span class="sf-bt-eval" style="display:none;"></span>
                </div>
                <div class="sf-bt-time" style="display:none;"><span class="sf-bt-time-lbl"></span><span class="sf-bt-time-dtl"></span></div>
                <div class="sf-bt-box sf-bt-box-take">
                    <div class="sf-bt-row-title sf-bt-title-take"></div>
                    <div class="sf-bt-chips sf-bt-take"></div>
                </div>
                <div class="sf-bt-box sf-bt-box-avoid">
                    <div class="sf-bt-row-title sf-bt-title-avoid"></div>
                    <div class="sf-bt-chips sf-bt-avoid"></div>
                </div>
                <div class="sf-bt-note" style="display:none;"></div>
            `;
        }
        if (el.previousElementSibling !== partnerRoot) {
            if (typeof partnerRoot.insertAdjacentElement === "function") {
                partnerRoot.insertAdjacentElement("afterend", el);
            } else if (partnerRoot.parentElement?.appendChild) {
                partnerRoot.parentElement.appendChild(el);
            }
        }
        BughouseTooltip.el = el;
        const { readRawClocks, readBughousePartnerState, computeBughouseChatAdvice } = require("../analysis/clocks.js");
        const partner = readBughousePartnerState(mySide);
        const myFen = state.lastSeenFEN || state.lastSentFEN || "";
        const myClocks = readRawClocks(getActiveGame(), myFen);
        const advice = computeBughouseChatAdvice(mySide, partner, { myFen, myClocks });
        const hasSprites = Boolean(document.querySelector?.(".bughouse-emoticons-component .bughouse-emoticon-bp"));
        const tipTitle = t("bugTipTitle");
        const takeLbl = t("bugTakeLbl");
        const avoidLbl = t("bugAvoidLbl");
        const noneLbl = t("none");
        const renderSig = `${hasSprites ? 1 : 0}|${tipTitle}|${takeLbl}|${avoidLbl}|${noneLbl}|${advice.sig}`;
        if (el.dataset?.sfSig === renderSig) return;
        if (el.dataset) el.dataset.sfSig = renderSig;
        const toneColor = advice.tone === "good" ? "#3fb950" : (advice.tone === "bad" ? "#f85149" : (advice.tone === "warn" ? "#d29922" : "#8b949e"));
        const dot = el.querySelector?.(".sf-bt-dot");
        const hl = el.querySelector?.(".sf-bt-headline");
        const ev = el.querySelector?.(".sf-bt-eval");
        const timeBox = el.querySelector?.(".sf-bt-time");
        const timeLbl = el.querySelector?.(".sf-bt-time-lbl");
        const timeDtl = el.querySelector?.(".sf-bt-time-dtl");
        const takeTitle = el.querySelector?.(".sf-bt-title-take");
        const avoidTitle = el.querySelector?.(".sf-bt-title-avoid");
        const takeBox = el.querySelector?.(".sf-bt-take");
        const avoidBox = el.querySelector?.(".sf-bt-avoid");
        const note = el.querySelector?.(".sf-bt-note");
        if (dot) dot.style.background = toneColor;
        if (hl) hl.textContent = tipTitle;
        if (takeTitle) takeTitle.textContent = takeLbl;
        if (avoidTitle) avoidTitle.textContent = avoidLbl;
        if (ev) {
            if (advice.b2EvalTxt) {
                ev.textContent = `B2 ${advice.b2EvalTxt}`;
                ev.style.display = "";
            } else {
                ev.style.display = "none";
            }
        }
        if (timeBox) {
            if (advice.timeAction && advice.timeAction.label) {
                timeBox.style.display = "";
                if (timeBox.setAttribute) timeBox.setAttribute("data-tone", advice.timeAction.tone || "idle");
                if (timeLbl) timeLbl.textContent = `⏱ ${advice.timeAction.label}`;
                if (timeDtl) timeDtl.textContent = advice.timeAction.detail || "";
            } else {
                timeBox.style.display = "none";
            }
        }
        BughouseTooltip._renderChips(takeBox, advice.takeList, noneLbl);
        BughouseTooltip._renderChips(avoidBox, advice.avoidList, noneLbl);
        if (note) {
            note.textContent = advice.note || "";
            if (note.style) note.style.display = advice.note ? "" : "none";
        }
    },
    destroy: () => {
        const el = BughouseTooltip.el || document.getElementById("sf-bughouse-tip");
        if (el) {
            try { el.remove(); } catch (_) {}
        }
        BughouseTooltip.el = null;
    }
};

Object.assign(exports, {
    injectEvalStyles,
    EvalBar,
    BughouseTooltip,
    getEvalStatusData
});
