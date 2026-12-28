const { state } = require("../core/state.js");
const { isCgSite, isSilentOn, isEvalBarOn, isBoardFlipped } = require("../core/config.js");
const getCcVarBoardEl = (...args) => require("../chess/cc-variants-adapter.js").getCcVarBoardEl(...args);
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
        #board-layout-chessboard.sf-cc-eval-host:has(wc-hand-pieces),
        .board-layout-chessboard.sf-cc-eval-host:has(wc-hand-pieces) {
            grid-template-columns: [evaluation] var(--sf-cc-bar-slot, 28px) [pieces] max-content [board] minmax(0, 1fr) [board-controls] var(--boardControlsWidth, auto) !important;
            grid-template-areas: none !important;
            column-gap: 0 !important;
            overflow: visible !important;
        }
        #board-layout-chessboard.sf-cc-eval-host:has(wc-hand-pieces) > #board-layout-pieces,
        .board-layout-chessboard.sf-cc-eval-host:has(wc-hand-pieces) > #board-layout-pieces {
            grid-area: auto !important;
            grid-column: pieces !important;
            grid-row: 1 !important;
            position: relative !important;
            inset: auto !important;
            left: auto !important;
            right: auto !important;
            top: auto !important;
            bottom: auto !important;
            transform: none !important;
            width: auto !important;
            min-width: max-content !important;
            height: auto !important;
            margin: 0 6px 0 0 !important;
            padding: 0 !important;
            align-self: center !important;
            justify-self: start !important;
            overflow: visible !important;
            z-index: 45 !important;
        }
        #board-layout-chessboard.sf-cc-eval-host:has(wc-hand-pieces) > #board-layout-pieces > wc-hand-pieces,
        .board-layout-chessboard.sf-cc-eval-host:has(wc-hand-pieces) > #board-layout-pieces > wc-hand-pieces {
            position: relative !important;
            inset: auto !important;
            left: auto !important;
            right: auto !important;
            top: auto !important;
            bottom: auto !important;
            transform: none !important;
            margin: 0 !important;
            width: auto !important;
            min-width: max-content !important;
            display: block !important;
            overflow: visible !important;
        }
        #board-layout-chessboard.sf-cc-eval-host:has(wc-hand-pieces) > #board-layout-pieces .hand-pieces,
        .board-layout-chessboard.sf-cc-eval-host:has(wc-hand-pieces) > #board-layout-pieces .hand-pieces {
            position: relative !important;
            inset: auto !important;
            left: auto !important;
            right: auto !important;
            top: auto !important;
            bottom: auto !important;
            transform: none !important;
            margin: 0 !important;
            width: auto !important;
            min-width: max-content !important;
            display: flex !important;
            flex-direction: column !important;
        }
        #board-layout-chessboard.sf-cc-eval-host > #custom-eval-wrapper,
        .board-layout-chessboard.sf-cc-eval-host > #custom-eval-wrapper {
            grid-area: auto !important;
            grid-column: evaluation !important;
            grid-row: 1 !important;
        }
        #board-layout-chessboard.sf-cc-eval-host > wc-chess-board,
        #board-layout-chessboard.sf-cc-eval-host > chess-board,
        .board-layout-chessboard.sf-cc-eval-host > wc-chess-board,
        .board-layout-chessboard.sf-cc-eval-host > chess-board {
            overflow: visible !important;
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
        body.theatre-mode .board-layout-chessboard.sf-cc-eval-host:has(wc-hand-pieces),
        body.focus-mode .board-layout-chessboard.sf-cc-eval-host:has(wc-hand-pieces),
        .board-layout-chessboard.sf-cc-eval-host.sf-cc-theatre:has(wc-hand-pieces) {
            grid-template-columns: [evaluation] var(--sf-cc-bar-slot, 28px) [pieces] max-content [board] auto [board-controls] var(--boardControlsWidth, auto) !important;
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
        /* Chess.com Variants (.TheBoard-layers): overlay left rail so board rect & piece transforms remain untouched */
        .TheBoard-layers.sf-ccvar-eval-host {
            overflow: visible !important;
        }
        .TheBoard-layers.sf-ccvar-eval-host > #custom-eval-wrapper.sf-ccvar-eval {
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
            .TheBoard-layers.sf-ccvar-eval-host > #custom-eval-wrapper.sf-ccvar-eval {
                left: -16px !important;
                width: 12px !important;
            }
        }
        @media (max-width: 540px) {
            .TheBoard-layers.sf-ccvar-eval-host > #custom-eval-wrapper.sf-ccvar-eval {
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
            const ccVarBoard = getCcVarBoardEl();
            if (ccVarBoard) {
                EvalBar._hasActiveDom = true;
                if (!ccVarBoard.classList.contains('sf-ccvar-eval-host')) {
                    ccVarBoard.classList.add('sf-ccvar-eval-host');
                }
                EvalBar.ensureObserver(ccVarBoard);
                const h = ccVarBoard.offsetHeight || Math.round(ccVarBoard.getBoundingClientRect?.().height || 0);
                if (h > 0) {
                    const val = h + 'px';
                    if (ccVarBoard.style.getPropertyValue('--sf-ccvar-eval-h') !== val) {
                        ccVarBoard.style.setProperty('--sf-ccvar-eval-h', val);
                    }
                }
                return;
            }
            const boardLayout = document.querySelector('#board-layout-main .board-layout-chessboard, .board-layout-chessboard');
            if (!boardLayout) return;
            EvalBar._hasActiveDom = true;
            EvalBar.ensureBodyObserver();
            if (!boardLayout.classList.contains('sf-cc-eval-host')) {
                boardLayout.classList.add('sf-cc-eval-host');
            }
            const isTheatre = Boolean(
                document.body?.classList?.contains('theatre-mode') ||
                document.body?.classList?.contains('focus-mode') ||
                document.querySelector('.player-theatre, .focus-mode-sidebar-component')
            );
            boardLayout.classList.toggle('sf-cc-theatre', isTheatre);
            const bEl = boardLayout.querySelector('wc-chess-board#board-single, chess-board#board-single, chess-board, wc-chess-board');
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
            if (EvalBar.el && typeof EvalBar.el.getBoundingClientRect === "function") {
                const handEl = boardLayout.querySelector('#board-layout-pieces .hand-pieces, #board-layout-pieces wc-hand-pieces, wc-hand-pieces');
                const prevShift = parseFloat(EvalBar.el.dataset?.sfShift || "0") || 0;
                const br = EvalBar.el.getBoundingClientRect();
                const hr = (handEl && typeof handEl.getBoundingClientRect === "function") ? handEl.getBoundingClientRect() : null;
                if (hr && hr.width > 0 && br.width > 0) {
                    const unshiftedRight = br.right + prevShift;
                    const overlap = unshiftedRight + 4 - hr.left;
                    if (overlap > 1) {
                        const maxLeftRoom = Math.max(0, Math.floor(br.left + prevShift - 2));
                        const nextShift = Math.min(maxLeftRoom, Math.ceil(overlap + 2));
                        if (nextShift > 0) {
                            EvalBar.el.style.setProperty("transform", `translateX(-${nextShift}px)`, "important");
                            if (EvalBar.el.dataset) EvalBar.el.dataset.sfShift = String(nextShift);
                        }
                    } else if (prevShift) {
                        EvalBar.el.style.removeProperty("transform");
                        if (EvalBar.el.dataset) EvalBar.el.dataset.sfShift = "0";
                    }
                } else if (prevShift) {
                    EvalBar.el.style.removeProperty("transform");
                    if (EvalBar.el.dataset) EvalBar.el.dataset.sfShift = "0";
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
        const ccVarBoard = !cgBoardWrap ? getCcVarBoardEl() : null;
        const boardLayout = cgBoardWrap || ccVarBoard || document.querySelector('#board-layout-main .board-layout-chessboard, .board-layout-chessboard');
        if (!boardLayout) return;
        if (cgBoardWrap) {
            cgBoardWrap.classList.add('sf-cg-eval-host');
            const mainEl = document.querySelector('main.round, main.puzzle, .racer-app, .storm-app, main.storm, main.racer');
            if (mainEl) mainEl.classList.add('with-cg-eval');
        } else if (ccVarBoard) {
            ccVarBoard.classList.add('sf-ccvar-eval-host');
        } else {
            boardLayout.classList.add('sf-cc-eval-host');
        }

        const wantClass = cgBoardWrap ? 'sf-eval-wrapper sf-cg-eval' : (ccVarBoard ? 'sf-eval-wrapper sf-ccvar-eval' : 'sf-eval-wrapper');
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
        });
        const boardLayout = document.querySelector('#board-layout-main .board-layout-chessboard, .board-layout-chessboard');
        if (boardLayout) {
            boardLayout.classList.remove('sf-cc-eval-host', 'sf-cc-theatre');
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
        const styleEl = document.getElementById('real-eval-styles');
        if (styleEl) styleEl.remove();
        if (hadCgHost) {
            try { window.dispatchEvent(new Event('resize')); } catch (_) {}
        }
    },

    update: (evalScore, mate) => {
        if (!isEvalBarOn() || isSilentOn() || isOverlayHidden("evalBar")) { EvalBar.destroy(); return; }
        if (!EvalBar.el || !EvalBar.whiteFill) EvalBar.create();
        else EvalBar.syncLayout();
        if (!EvalBar.whiteFill || !EvalBar.scoreAbbr) return;

        const playingAsBlack = (state.playingAs === 2) || isBoardFlipped(state.board);
        if (EvalBar.barInner) {
            if (playingAsBlack) EvalBar.barInner.classList.add('sf-eval-flipped');
            else EvalBar.barInner.classList.remove('sf-eval-flipped');
        }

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

        EvalBar.whiteFill.style.transform = `translate3d(0px,${percentage.toFixed(2)}%,0px)`;
        EvalBar.scoreAbbr.innerText = displayScore;

        const whiteIsBigger = percentage <= 50;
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

Object.assign(exports, {
    injectEvalStyles,
    EvalBar,
    getEvalStatusData
});
