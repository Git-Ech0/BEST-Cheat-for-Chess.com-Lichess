const { state } = require("../core/state.js");
const { isCgSite, isSilentOn, isEvalBarOn, isBoardFlipped } = require("../core/config.js");
const { isStreamerHideOverlays } = require("../features/cosmetics-streamer.js");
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
            grid-template-columns: [evaluation] 28px [pieces] 0 [board] minmax(0, 1fr) [board-controls] var(--boardControlsWidth, auto) !important;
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
            overflow: hidden !important;
        }
        .board-layout-chessboard.sf-cc-eval-host > chess-board,
        .board-layout-chessboard.sf-cc-eval-host > wc-chess-board,
        .board-layout-chessboard.sf-cc-eval-host > :not(#custom-eval-wrapper):not(#board-layout-evaluation):not(#board-layout-pieces):not(#board-layout-controls):not(.board-layout-controls) {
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
            overflow: hidden !important;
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
            align-self: start !important;
            width: 22px !important;
            min-width: 0 !important;
            margin: 0 6px 0 0 !important;
            height: var(--sf-cc-eval-h, 100%) !important;
            min-height: 0 !important;
            z-index: 50 !important;
            position: relative !important;
        }
        .board-layout-chessboard.sf-cc-eval-host > #board-layout-controls,
        .board-layout-chessboard.sf-cc-eval-host > .board-layout-controls {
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
                grid-template-columns: [evaluation] 16px [pieces] 0 [board] minmax(0, 1fr) [board-controls] var(--boardControlsWidth, auto) !important;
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
                grid-template-columns: [evaluation] 13px [pieces] 0 [board] minmax(0, 1fr) [board-controls] var(--boardControlsWidth, auto) !important;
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
    el: null, whiteFill: null, scoreAbbr: null, barInner: null, _resizeBound: false, _ro: null, _roTarget: null, _hasActiveDom: false,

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

    syncLayout: () => {
        if (!isEvalBarOn() || isSilentOn() || isStreamerHideOverlays()) { EvalBar.destroy(); return; }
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
            const h = cgCont?.offsetHeight;
            if (h > 0) {
                const val = h + 'px';
                if (cgBoardWrap.style.getPropertyValue('--sf-cg-eval-h') !== val) {
                    cgBoardWrap.style.setProperty('--sf-cg-eval-h', val);
                }
            }
        } else {
            const boardLayout = document.querySelector('.board-layout-chessboard');
            if (!boardLayout) return;
            EvalBar._hasActiveDom = true;
            if (!boardLayout.classList.contains('sf-cc-eval-host')) {
                boardLayout.classList.add('sf-cc-eval-host');
            }
            const bEl = boardLayout.querySelector('chess-board, wc-chess-board');
            if (bEl) EvalBar.ensureObserver(bEl);
            const h = bEl?.offsetHeight;
            if (h > 0) {
                const val = h + 'px';
                if (boardLayout.style.getPropertyValue('--sf-cc-eval-h') !== val) {
                    boardLayout.style.setProperty('--sf-cc-eval-h', val);
                }
            }
        }
    },

    create: () => {
        if (!isEvalBarOn() || isSilentOn() || isStreamerHideOverlays()) { EvalBar.destroy(); return; }
        if (EvalBar.el && EvalBar.el.isConnected && EvalBar.whiteFill) {
            if ((performance.now() - (EvalBar._lastSyncAt || 0)) >= 1200) EvalBar.syncLayout();
            return;
        }

        injectEvalStyles();

        const cgBoardWrap = isCgSite() ? document.querySelector('.round__app__board, .puzzle__board, .puz-board, .storm__board, .racer__board') : null;
        const boardLayout = cgBoardWrap || document.querySelector('.board-layout-chessboard');
        if (!boardLayout) return;
        if (cgBoardWrap) {
            cgBoardWrap.classList.add('sf-cg-eval-host');
            const mainEl = document.querySelector('main.round, main.puzzle, .racer-app, .storm-app, main.storm, main.racer');
            if (mainEl) mainEl.classList.add('with-cg-eval');
        } else {
            boardLayout.classList.add('sf-cc-eval-host');
        }

        // If already built, just re-bind refs and ensure visible
        const existing = document.getElementById('custom-eval-wrapper');
        if (existing) {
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
        wrapper.className = cgBoardWrap ? 'sf-eval-wrapper sf-cg-eval' : 'sf-eval-wrapper';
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
        const boardLayout = document.querySelector('.board-layout-chessboard');
        if (boardLayout) {
            boardLayout.classList.remove('sf-cc-eval-host');
            boardLayout.style.removeProperty('--sf-cc-eval-h');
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
        if (existing) existing.style.display = 'none';
        EvalBar.el = null; EvalBar.barInner = null;
        EvalBar.whiteFill = null; EvalBar.scoreAbbr = null;
        const styleEl = document.getElementById('real-eval-styles');
        if (styleEl) styleEl.remove();
        if (hadCgHost) {
            try { window.dispatchEvent(new Event('resize')); } catch (_) {}
        }
    },

    update: (evalScore, mate) => {
        if (!isEvalBarOn() || isSilentOn() || isStreamerHideOverlays()) { EvalBar.destroy(); return; }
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
