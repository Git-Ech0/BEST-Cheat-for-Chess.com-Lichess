const { LOCAL_ENGINES } = require("../../engines/registry");
const { state, settings } = require("../../core/state");
const { getScriptVersion, isMobileDevice, isPuzzlePage, isMultiplayerPuzzlePage, isLichessTrainingPage, isFogOfWarContext, isFairyVariantContext, isBughouseContext, getVariantDisplayInfo, isWasmThreadsSupported, isWasmSimdSupported } = require("../../core/config");
const { resolveAutoSkillTcSelection } = require("../../analysis/human-gradient");
const { STREAMER_COUNTRIES } = require("../../features/cosmetics-streamer");
const { MUSIC_ICONS } = require("../../features/music-player");
const { t, tt, escapeHtml } = require("../../i18n/index");
const rawStyles = require("../styles.css");

function renderStyles({ settings, savedW, savedH, initSize, reportGeom }) {
    const tokens = {
        "{{THEME_BG}}": settings.themeBg,
        "{{THEME_BORDER}}": settings.themeBorder,
        "{{THEME_PRIMARY}}": settings.themePrimary,
        "{{THEME_TEXT}}": settings.themeText,
        "{{SAVED_W}}": savedW,
        "{{SAVED_H}}": savedH,
        "{{MIN_W}}": initSize.minW,
        "{{MENU_OPACITY}}": settings.menuOpacity,
        "{{REPORT_TOP}}": reportGeom.y === "auto" ? 64 : reportGeom.y,
        "{{REPORT_RIGHT}}": reportGeom.x === "auto" ? reportGeom.right + "px" : "auto",
        "{{REPORT_LEFT}}": reportGeom.x === "auto" ? "auto" : reportGeom.x + "px",
        "{{REPORT_W}}": reportGeom.w,
        "{{REPORT_H}}": reportGeom.h,
        "{{REPORT_MIN_W}}": reportGeom.minW,
        "{{REPORT_MIN_H}}": reportGeom.minH
    };
    let css = rawStyles;
    for (const [tok, val] of Object.entries(tokens)) {
        css = css.split(tok).join(String(val).replace(/<\/style/gi, ""));
    }
    return css;
}

function buildPanelHtml({ STOCKFISH_ICON, initLayout, savedW, savedH, initSize, reportGeom, isMini }) {
    const style = renderStyles({ settings, savedW, savedH, initSize, reportGeom });
    const folded = (k) => Boolean(settings.collapsedSubpanels?.[k]);
    const foldBtn = (k, show) => `<button type="button" class="sub-fold-btn" data-fold="${k}" data-i18n-title="toggleSubpanel" aria-expanded="${folded(k) ? "false" : "true"}" title="${escapeHtml(tt("toggleSubpanel") || "Collapse / expand options")}" style="display:${show ? "inline-flex" : "none"};">▾</button>`;
    const cardFoldBtn = (k) => `<button type="button" class="sub-fold-btn card-fold-btn" data-cardfold="${k}" aria-expanded="${folded(k) ? "false" : "true"}" title="Collapse / expand section">▾</button>`;
    const isMobileInit = isMobileDevice();
    const isPzInit = isPuzzlePage();
    const isFairyInit = !isPzInit && isFairyVariantContext();
    const initMode = isPzInit ? "puzzle" : (isFairyInit ? "variant" : "game");
    const tcSelInit = resolveAutoSkillTcSelection();
    const tcPresetOptsInit = tcSelInit.presets.map((p) => `<option value="${escapeHtml(p.id)}"${tcSelInit.presetId === p.id ? " selected" : ""}>${escapeHtml(p.label)}</option>`).join("");
    const initVarDisp = isFairyInit ? getVariantDisplayInfo() : { text: "Standard", state: "ok" };
    const allowThreadsInit = isWasmThreadsSupported() && isWasmSimdSupported();
    const isFogInit = isFairyInit && isFogOfWarContext();
    const isBugInit = isFairyInit && !isFogInit && isBughouseContext();
    const initModels = isFogInit
        ? LOCAL_ENGINES.filter(e => e.fogOnly)
        : (isFairyInit
            ? LOCAL_ENGINES.filter(e => e.isFairy && !e.fogOnly && (!e.bughouseOnly || isBugInit) && (!e.requiresIsolation || allowThreadsInit))
            : LOCAL_ENGINES.filter(e => !e.isFairy && (!e.requiresIsolation || allowThreadsInit)));
    const initPrefModel = isFogInit ? "obscuro_fow" : (isFairyInit ? (settings.varModelId || (allowThreadsInit ? "fairy_mt" : "fairy_st")) : (settings.localModelId || "sf19_lite"));
    const initSelModel = initModels.some(e => e.id === initPrefModel)
        ? initPrefModel
        : (initModels.some(e => e.id === "sf19_lite") ? "sf19_lite" : (initModels[0]?.id || initPrefModel));
    return `
<style>${style}</style>
<div id="enginePanel" data-design="${settings.uiDesign === "new" ? "new" : "old"}" data-layout="${initLayout}" data-compact="${settings.compactMode ? "true" : "false"}" data-tab="${state.activeMainTab || "engine"}" data-mode="${initMode}" data-mobile="${isMobileInit ? "true" : "false"}" class="${isMini ? "minified" : ""}${(!state.uiVisible && settings.streamerHideTargets?.panel !== false) ? " ui-hidden" : ""}">
    <div id="miniHud" data-i18n-title="miniHud" title="Drag to move · Click to expand">
        <span id="hudIcon">${STOCKFISH_ICON}</span>
        <span id="hudScore" class="score-pill">0.0</span>
        <span id="hudAdv" class="hud-adv" data-i18n="readyLbl">Ready</span>
        <span class="hud-sep"></span>
        <span id="hudMove" class="hud-move">--</span>
        <span class="hud-sep"></span>
        <span id="hudTime" class="hud-time">0.0s</span>
        <span id="hudGrade" class="hud-grade"></span>
        <span id="hudChevron" data-i18n-title="expandPanel" title="Expand Panel">▲</span>
    </div>
    <div id="panelHeader">
        <div class="header-left">
            <span class="engine-live-dot"></span>
            <span id="minBtn" data-i18n-title="minBtn" title="Collapse to Mini HUD">▼</span>
            <span id="scriptVerBadge" class="ver-badge" title="Script Version: ${escapeHtml(getScriptVersion())}">${escapeHtml(getScriptVersion())}</span>
            <span id="wsActiveTitle" class="ws-active-title">Engine</span>
        </div>
        <div class="header-right">
            <button id="btnVisuals" class="icon-hdr-btn old-only-hdr" data-i18n="visuals" data-i18n-title="visuals" style="padding:0 10px; font-weight:600;">Visuals</button>
            <button id="btnStudio" class="icon-hdr-btn old-only-hdr" data-i18n="studio" data-i18n-title="studio" style="padding:0 9px; font-weight:600;" title="Custom Pieces, Board, Mouse &amp; Sounds">Studio</button>
            <button id="btnHistory" class="icon-hdr-btn" data-i18n-title="history" title="Game History" aria-label="History"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg></button>
            <button id="btnMusic" class="icon-hdr-btn" data-i18n-title="music" title="Background Music" aria-label="Music"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg></button>
            <button id="btnLang" class="icon-hdr-btn" data-i18n-title="language" title="Language" aria-label="Language"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg></button>
            <button id="btnDiscord" class="icon-hdr-btn" data-i18n-title="discord" title="Join our Discord community server." aria-label="Discord"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg></button>
        </div>
    </div>
    <div id="unifiedWorkspace" style="display:none;" data-wstab="engine">
        <aside id="wsSidebar" aria-label="Workspace navigation">
            <div class="ws-nav-group">
                <div class="ws-nav-lbl">Core</div>
                <button type="button" class="ws-nav-btn active" data-wstab="engine">Engine</button>
                <button type="button" class="ws-nav-btn" data-wstab="play">Play</button>
                <button type="button" class="ws-nav-btn" data-wstab="grading">Grading</button>
                <button type="button" class="ws-nav-btn" data-wstab="models">Models</button>
                <button type="button" class="ws-nav-btn" data-wstab="openings">Openings</button>
            </div>
            <div class="ws-nav-group">
                <div class="ws-nav-lbl">Customize</div>
                <button type="button" class="ws-nav-btn" data-wstab="visuals">Visuals</button>
                <button type="button" class="ws-nav-btn" data-wstab="studio">Studio</button>
                <button type="button" class="ws-nav-btn" data-wstab="style">Style</button>
            </div>
        </aside>
        <div id="wsSidebarResizer" role="separator" aria-orientation="vertical" aria-label="Resize sidebar" tabindex="0" title="Drag to resize sidebar (double-click to reset)"></div>
        <div id="wsStage">
            <div id="wsTopBar"></div>
            <div id="wsPages">
                <section class="ws-page active" data-wspage="engine"></section>
                <section class="ws-page" data-wspage="play" style="display:none;"></section>
                <section class="ws-page" data-wspage="grading" style="display:none;"></section>
                <section class="ws-page" data-wspage="models" style="display:none;"></section>
                <section class="ws-page" data-wspage="openings" style="display:none;"></section>
                <section class="ws-page" data-wspage="visuals" style="display:none;"></section>
                <section class="ws-page" data-wspage="studio" style="display:none;"></section>
                <section class="ws-page" data-wspage="style" style="display:none;"></section>
            </div>
        </div>
    </div>
    <div id="panelContent">
        <div id="panelInner">
        <div id="heroGrid">
            <!-- Move Recommendation Card -->
            <div class="hero-card">
                <div id="moveResult">${state.lastMoveResult}</div>
            </div>

            <!-- Live Position & Eval Status Card -->
            <div class="hero-card">
                <div id="statusBox">${state.lastLiveResult}</div>
            </div>
        </div>
        <div id="sessionMiniBar" class="game-only-ctrl" style="display:flex; align-items:center; justify-content:space-between; gap:6px; height:24px; min-height:24px; padding:0 9px; border-radius:6px; background:var(--bot-card-bg); border:1px solid var(--bot-card-b); font-size:11px; font-family:ui-monospace,SFMono-Regular,Menlo,monospace; white-space:nowrap; overflow:hidden; flex-shrink:0;"><span data-i18n="sessionLbl" style="color:var(--bot-t-sec); font-weight:600;">Session:</span> <span><b>0W</b> - <b>0L</b> <span style="color:#8b949e; font-weight:700;">(+0)</span></span></div>
        <div id="gradeBanner" class="standard-only-ctrl" data-i18n-title="gradeBanner" title="Click to open Report panel" style="display:none; align-items:center; justify-content:space-between; gap:6px; height:34px; min-height:34px; max-height:34px; padding:0 10px; border-radius:8px; background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); font-size:11.5px; cursor:pointer; user-select:none; overflow:hidden; white-space:nowrap; flex-shrink:0; box-sizing:border-box;"></div>
        <div id="explainerBar" class="game-only-ctrl standard-only-ctrl explainer-bar" data-open="false" style="display:none;">
            <div id="explainerHead" class="exp-head" role="button" tabindex="0" aria-expanded="false">
                <span id="explainerIcon" class="exp-icon">i</span>
                <span id="explainerHeadline" class="exp-headline" data-i18n="expWait">Play or analyze a position to see why.</span>
                <span id="explainerEval" class="exp-eval" style="display:none;"></span>
                <div class="exp-mode-pills">
                    <button type="button" id="explainerTabBest" class="exp-pill active" data-i18n="expBestTab">Best</button>
                    <button type="button" id="explainerTabLast" class="exp-pill" data-i18n="expLastTab">Last</button>
                </div>
                <span id="explainerCaret" class="exp-caret">▾</span>
            </div>
            <div id="explainerBody" class="exp-body" style="display:none;"></div>
        </div>
        <div id="pzTempSolDisplay" class="hero-card" style="display:none; flex-direction:row; align-items:center; justify-content:space-between; gap:8px; height:48px; min-height:48px; max-height:48px; padding:0 12px; border-color:rgba(63,185,80,0.35); background:linear-gradient(135deg, rgba(46,160,67,0.14) 0%, rgba(255,255,255,0.03) 100%);">
            <span id="pzSolLbl" style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.06em; color:#3fb950;">Solution</span>
            <span id="pzSolVal" style="font-size:19px; font-weight:800; color:var(--bot-primary); font-family:ui-monospace,SFMono-Regular,Menlo,monospace; letter-spacing:0.03em; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">--</span>
        </div>

        <div id="panelTabs" class="seg-control">
            <button type="button" id="tabEngine" class="seg-btn ${state.activeMainTab !== "features" ? "active" : ""}" data-i18n="tabEngine">Engine</button>
            <button type="button" id="tabFeatures" class="seg-btn ${state.activeMainTab === "features" ? "active" : ""}" data-i18n="tabFeatures">Features</button>
        </div>

        <div id="panelGrid">
        <div class="panel-col col-engine">
        <!-- Engine & Analysis Section -->
        <div class="sect" style="border-top:none; padding-top:0;">
            <div class="sect-title game-only-ctrl standard-only-ctrl" data-i18n="engineMode">Engine Mode</div>
            <div class="seg-control game-only-ctrl standard-only-ctrl" data-i18n-title="mode">
                <button id="segCloud" class="seg-btn ${settings.engineMode!=='local'?'active':''}" data-i18n="cloud">Cloud</button>
                <button id="segLocal" class="seg-btn ${settings.engineMode==='local'?'active':''}" data-i18n="local">Local</button>
            </div>
            <label class="switch-row game-only-ctrl standard-only-ctrl" id="rowAutoFallback" style="display:${settings.engineMode !== "local" ? "flex" : "none"};" data-i18n-title="autoSwitch">
                <span data-i18n="autoSwitch">Auto-Switch</span>
                <input type="checkbox" id="chkAutoFallback" ${settings.autoFallback ? "checked" : ""}>
                <span class="switch-pill"></span>
            </label>
            <label class="switch-row game-only-ctrl" data-i18n-title="autoRun">
                <span data-i18n="autoAnalyze">Auto-Analyze</span>
                <input type="checkbox" id="chkRun" ${settings.autoRun ? "checked" : ""}>
                <span class="switch-pill"></span>
            </label>

            <div class="game-only-ctrl standard-only-ctrl" id="wrapGameEngineExtras" style="display:flex; flex-direction:column; gap:var(--bot-gap, 5px);">
            <div class="row" id="rowFocus" data-i18n-title="focus">
                <label class="switch-lbl-wrap">${foldBtn("focus", settings.engineFocus === "custom")}<span id="lblFocusTitle" data-i18n="engineFocus">Engine Focus</span></label>
                <select id="selFocus" style="width:146px; font-size:11.5px;">
                    <option value="balanced" data-i18n="focusBalanced" ${settings.engineFocus==="balanced"?"selected":""}>Balanced (#1 Best)</option>
                    <option value="aggressive" data-i18n="focusAggressive" ${settings.engineFocus==="aggressive"?"selected":""}>Aggressive (Tactics)</option>
                    <option value="tal" data-i18n="focusTal" ${settings.engineFocus==="tal"?"selected":""}>Mikhail Tal (Attack/Sac)</option>
                    <option value="brilliant" data-i18n="focusBrilliant" ${settings.engineFocus==="brilliant"?"selected":""}>Brilliant Hunter (!!)</option>
                    <option value="hyper_brilliant" data-i18n="focusHyperBrilliant" ${settings.engineFocus==="hyper_brilliant"?"selected":""}>Hyper-Brilliancy (Max Chaos)</option>
                    <option value="gambit" data-i18n="focusGambit" ${settings.engineFocus==="gambit"?"selected":""}>Gambits &amp; Sacrifices</option>
                    <option value="traps" data-i18n="focusTraps" ${settings.engineFocus==="traps"?"selected":""}>Traps &amp; Scholar's Mate</option>
                    <option value="initiative" data-i18n="focusInitiative" ${settings.engineFocus==="initiative"?"selected":""}>Initiative / Pressure</option>
                    <option value="safety" data-i18n="focusSafety" ${settings.engineFocus==="safety"?"selected":""}>King Safety (Solid)</option>
                    <option value="conversion" data-i18n="focusConversion" ${settings.engineFocus==="conversion"?"selected":""}>Conversion (Endgame)</option>
                    <option value="custom" data-i18n="focusCustom" ${settings.engineFocus==="custom"?"selected":""}>Custom...</option>
                </select>
            </div>
            <div id="lblFocusNote" style="display:none; font-size:10.5px; color:#d29922; text-align:right;"></div>
            <div id="rowFocusCustom" style="display:${(settings.engineFocus==="custom" && !folded("focus"))?"flex":"none"}; flex-direction:column; gap:5px; padding:7px 9px; border-radius:8px; background:var(--bot-card-bg); border:1px solid var(--bot-card-b);">
                <div class="row"><label style="font-size:11px;" data-i18n="atkTactics">Attack / Tactics</label><div class="slider-group"><input type="range" id="inpFocusAtk" min="0" max="100" step="5" value="${settings.focusAttack}"><span id="lblFocusAtk" style="width:28px; text-align:right; font-family:monospace;">${settings.focusAttack}</span></div></div>
                <div class="row"><label style="font-size:11px;" data-i18n="kingSafety">King Safety</label><div class="slider-group"><input type="range" id="inpFocusSaf" min="0" max="100" step="5" value="${settings.focusSafety}"><span id="lblFocusSaf" style="width:28px; text-align:right; font-family:monospace;">${settings.focusSafety}</span></div></div>
                <div class="row"><label style="font-size:11px;" data-i18n="simplify">Simplify / Trades</label><div class="slider-group"><input type="range" id="inpFocusSim" min="0" max="100" step="5" value="${settings.focusSimplify}"><span id="lblFocusSim" style="width:28px; text-align:right; font-family:monospace;">${settings.focusSimplify}</span></div></div>
                <div class="row"><label style="font-size:11px;" data-i18n="maxRisk">Max Risk (cp)</label><div class="slider-group"><input type="range" id="inpFocusTol" min="10" max="100" step="5" value="${settings.focusTolerance}"><span id="lblFocusTol" style="width:28px; text-align:right; font-family:monospace;">${settings.focusTolerance}</span></div></div>
            </div>
            <div class="switch-row switch-row-foldable" id="rowAutoSkill" data-i18n-title="autoSkill">
                ${foldBtn("autoSkill", settings.autoSkill)}
                <label class="switch-row-lbl" for="chkAutoSkill">
                    <span style="display:inline-flex; align-items:center; gap:5px; min-width:0; white-space:nowrap; overflow:hidden;">
                        <span data-i18n="autoSkill">Auto-Skill</span>
                        <span id="lblAutoSkillLive" style="display:${settings.autoSkill ? "inline" : "none"}; font-size:10px; line-height:1; font-family:monospace; color:#58a6ff; font-weight:700; white-space:nowrap;">${settings.autoSkillAvg}</span>
                    </span>
                    <input type="checkbox" id="chkAutoSkill" ${settings.autoSkill ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
            </div>
            <div id="rowAutoSkillOpts" style="display:${(settings.autoSkill && !folded("autoSkill")) ? "flex" : "none"}; flex-direction:column; gap:5px; padding:6px 8px; border-radius:7px; background:var(--bot-card-bg); border:1px solid var(--bot-card-b);">
                <div id="lblAutoSkillMode" style="font-size:10px; color:#58a6ff; font-weight:600; line-height:1.25;"></div>
                <div class="row" style="gap:5px;">
                    <span style="font-size:11px; color:var(--bot-t-sec); white-space:nowrap;" data-i18n="cmGoalElo">Goal Elo</span>
                    <div style="display:flex; align-items:center; gap:4px;">
                        <input type="number" id="inpAutoSkillGoal" min="600" max="3000" step="25" value="${settings.autoSkillGoalElo ?? 1500}" style="width:56px; height:22px; padding:1px 3px; font-size:11px;">
                        <button type="button" id="btnAutoSkillPreset" class="btn-action-secondary" style="height:22px; padding:0 8px; font-size:10px; white-space:nowrap;" data-i18n="cmAutoSet">Auto-Set</button>
                    </div>
                </div>
                <div class="row" id="rowAutoSkillTc" style="gap:5px;">
                    <select id="selAutoSkillMode" aria-label="Game Mode" style="flex:0 0 76px; width:76px; height:23px; padding:1px 4px; font-size:11px;">
                        <option value="bullet" ${tcSelInit.mode === "bullet" ? "selected" : ""}>Bullet</option>
                        <option value="blitz" ${tcSelInit.mode === "blitz" ? "selected" : ""}>Blitz</option>
                        <option value="rapid" ${tcSelInit.mode === "rapid" ? "selected" : ""}>Rapid</option>
                    </select>
                    <select id="selAutoSkillTcPreset" aria-label="Time Control Preset" style="flex:1 1 auto; min-width:0; height:23px; padding:1px 5px; font-size:11px;">
                        ${tcPresetOptsInit}
                    </select>
                </div>
                <div id="lblAutoSkillGoalNote" style="display:none; font-size:9.5px; color:var(--bot-t-sec); font-family:monospace; text-align:right; line-height:1.25;"></div>
                <div style="display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:4px;">
                    <label style="display:flex; flex-direction:column; gap:1px; font-size:9.5px; color:var(--bot-t-sec); min-width:0;">
                        <span data-i18n="cmMinWinning" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">Min (Winning)</span>
                        <input type="number" id="inpAutoSkillMin" min="600" max="3190" step="10" value="${settings.autoSkillMin}" style="width:100%; height:22px; padding:1px 3px; font-size:11px; box-sizing:border-box;">
                    </label>
                    <label style="display:flex; flex-direction:column; gap:1px; font-size:9.5px; color:var(--bot-t-sec); min-width:0;">
                        <span data-i18n="autoSkillAvg" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">Avg (Equal)</span>
                        <input type="number" id="inpAutoSkillAvg" min="600" max="3190" step="10" value="${settings.autoSkillAvg}" style="width:100%; height:22px; padding:1px 3px; font-size:11px; box-sizing:border-box;">
                    </label>
                    <label style="display:flex; flex-direction:column; gap:1px; font-size:9.5px; color:var(--bot-t-sec); min-width:0;">
                        <span data-i18n="cmMaxLosing" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">Max (Losing)</span>
                        <input type="number" id="inpAutoSkillMax" min="600" max="3190" step="10" value="${settings.autoSkillMax}" style="width:100%; height:22px; padding:1px 3px; font-size:11px; box-sizing:border-box;">
                    </label>
                </div>
                <div style="display:flex; align-items:center; gap:7px;">
                    <span style="font-size:10.5px; color:var(--bot-t-sec); flex-shrink:0;" data-i18n="autoSkillRange">Range</span>
                    <div class="dual-slider-wrap" id="autoSkillSlider">
                        <div class="dual-track" id="autoSkillTrack">
                            <div class="dual-fill" id="autoSkillFill"></div>
                            <div class="dual-avg-tick" id="autoSkillAvgTick" title="Average"></div>
                            <div class="dual-dot" id="autoSkillDotMin" title="Min Elo"></div>
                            <div class="dual-dot" id="autoSkillDotMax" title="Max Elo"></div>
                        </div>
                        <span class="dual-dot-lbl" id="lblAutoSkillDotMin">${settings.autoSkillMin}</span>
                        <span class="dual-dot-lbl" id="lblAutoSkillDotMax">${settings.autoSkillMax}</span>
                    </div>
                </div>
                <label class="switch-row" id="rowAutoSkillFatigue" data-i18n-title="autoSkillFatigue">
                    <span style="color:var(--bot-t-sec); font-size:11px;" data-i18n="autoSkillFatigue">Fatigue</span>
                    <input type="checkbox" id="chkAutoSkillFatigue" ${settings.autoSkillFatigue ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
                <div id="rowAutoSkillEndurance" style="display:${settings.autoSkillFatigue ? "flex" : "none"}; flex-direction:column; gap:2px; padding:2px 0 0 4px;" data-i18n-title="autoSkillEndurance">
                    <div class="row">
                        <label style="color:var(--bot-t-sec); font-size:10.5px;" data-i18n="autoSkillEndurance">Endurance</label>
                        <span id="lblAutoSkillEndurance" style="font-size:10px; color:#58a6ff; font-family:monospace; font-weight:600; white-space:nowrap;">${Math.round(Number(settings.autoSkillEndurance ?? 50))}%</span>
                    </div>
                    <input type="range" id="inpAutoSkillEndurance" min="0" max="100" step="5" value="${settings.autoSkillEndurance ?? 50}">
                    <div style="display:flex; justify-content:space-between; gap:4px; font-size:9.5px; color:var(--bot-t-sub); font-family:monospace;">
                        <span data-i18n="endScaleLow">0% Fast drop</span>
                        <span data-i18n="endScaleMid">50% Normal</span>
                        <span data-i18n="endScaleHigh">100% Slow drop</span>
                    </div>
                </div>
            </div>
            <div class="row" id="rowEngineDepth" style="display:${settings.autoSkill ? "none" : "flex"};" data-i18n-title="depth">
                <label data-i18n="searchDepth">Search Depth</label>
                <div class="slider-group">
                    <input type="range" id="inpEngineDepth" min="1" max="25" step="1" value="${Math.min(25, Math.max(1, parseInt(settings.depth, 10) || 18))}">
                    <span id="lblEngineDepth" style="width:24px; text-align:right; font-family:monospace;">${Math.min(25, Math.max(1, parseInt(settings.depth, 10) || 18))}</span>
                </div>
            </div>
            <label class="switch-row" id="rowOpeningBook" data-i18n-title="openingBook">
                <span data-i18n="openingBook">Opening Book (Varied)</span>
                <input type="checkbox" id="chkOpeningBook" ${settings.openingBook ? "checked" : ""}>
                <span class="switch-pill"></span>
            </label>
            <div id="rowOpeningBookOpts" class="sub-card-nested" style="display:${settings.openingBook ? "flex" : "none"};">
                <div class="row" id="rowOpeningsBtn" data-i18n-title="openingsBtn">
                    <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="openingsLbl">Openings</label>
                    <button type="button" id="btnOpenings" class="btn-action-secondary" style="width:136px; height:24px; font-size:11px; padding:0 8px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">All On (86)</button>
                </div>
                <label class="switch-row" id="rowForceOpening" data-i18n-title="forceOpening">
                    <span style="color:var(--bot-t-sec); font-size:11px;" data-i18n="forceOpeningLbl">Force Selected Opening</span>
                    <input type="checkbox" id="chkForceOpening" ${settings.forceOpening ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
            </div>
            <label class="switch-row" id="rowPlayInsufDraw" data-i18n-title="playInsufficientDraw">
                <span data-i18n="playInsufDrawLbl">Insuff. Material Draw Aim</span>
                <input type="checkbox" id="chkPlayInsufDraw" ${settings.playInsufficientDraw ? "checked" : ""}>
                <span class="switch-pill"></span>
            </label>
            <div class="switch-row switch-row-foldable" id="rowCheckmateType" data-i18n-title="checkmateType">
                ${foldBtn("checkmateType", settings.checkmateTypeEnabled)}
                <label class="switch-row-lbl" for="chkCheckmateType">
                    <span data-i18n="checkmateType">Checkmate Type</span>
                    <input type="checkbox" id="chkCheckmateType" ${settings.checkmateTypeEnabled ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
            </div>
            <div id="rowCheckmateTypeOpts" class="sub-card-nested" style="display:${(settings.checkmateTypeEnabled && !folded("checkmateType")) ? "flex" : "none"};" data-i18n-title="checkmateTypeConfig">
                <div class="row">
                    <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="checkmateType">Checkmate Type</label>
                    <button type="button" id="btnCheckmateTypes" class="btn-action-secondary" style="width:136px; height:24px; font-size:11px; padding:0 8px;">Off</button>
                </div>
            </div>
            </div>

            <div class="switch-row switch-row-foldable game-only-ctrl standard-only-ctrl" id="rowGrade" data-i18n-title="grade">
                ${foldBtn("grading", settings.moveGrading)}
                <label class="switch-row-lbl" for="chkGrade">
                    <span data-i18n="moveGrading">Move Grading</span>
                    <input type="checkbox" id="chkGrade" ${settings.moveGrading ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
            </div>
            <div id="rowGradeOpts" class="sub-panel-card game-only-ctrl standard-only-ctrl" style="display:${(settings.moveGrading && !folded("grading")) ? "flex" : "none"};">
                <div class="row" id="rowGradeDepth" style="display:${settings.moveGrading ? "flex" : "none"};" data-i18n-title="gradeDepth">
                    <label style="color:var(--bot-t-sec); font-size:11px;"><span data-i18n="gradingDepth">Grading Depth</span> <span style="font-size:10px;">(10–20)</span></label>
                    <input type="number" id="inpGradeDepth" min="10" max="20" value="${settings.gradeDepth || 15}">
                </div>
                <div class="row" id="rowGradeOrder" style="display:${settings.moveGrading ? "flex" : "none"};" data-i18n-title="gradeOrder">
                    <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="gradeOrder">Grading Order</label>
                    <select id="selGradeOrder" style="width:136px; font-size:11px;">
                        <option value="silent" data-i18n="orderSilent" ${settings.gradeOrder==="silent"?"selected":""}>Silent (Idle)</option>
                        <option value="afterEval" data-i18n="orderAfterEval" ${settings.gradeOrder==="afterEval"?"selected":""}>After Position</option>
                        <option value="priority" data-i18n="orderPriority" ${settings.gradeOrder==="priority"?"selected":""}>Priority (Instant)</option>
                    </select>
                </div>
                <div class="row" id="rowGradeDisplay" style="display:${settings.moveGrading ? "flex" : "none"};" data-i18n-title="gradeDisplay">
                    <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="gradeDisplay">Grade Display</label>
                    <select id="selGradeDisplay" style="width:136px; font-size:11px;">
                        <option value="both" data-i18n="dispBoth" ${settings.gradeDisplay==="both"?"selected":""}>Both (You &amp; Opp)</option>
                        <option value="you" data-i18n="dispYou" ${settings.gradeDisplay==="you"?"selected":""}>You Only</option>
                        <option value="opp" data-i18n="dispOpp" ${settings.gradeDisplay==="opp"?"selected":""}>Opponent Only</option>
                    </select>
                </div>
                <div class="row" id="rowGradeEngine" style="display:${settings.moveGrading ? "flex" : "none"};" data-i18n-title="gradeEngine">
                    <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="gradeEngineLbl">Grading Engine</label>
                    <select id="selGradeEngine" style="width:136px; font-size:11px;">
                        <option value="sf19_lite" ${settings.gradeEngine!=="sf19_full"?"selected":""}>SF19 Lite (1.8 MB)</option>
                        <option value="sf19_full" ${settings.gradeEngine==="sf19_full"?"selected":""}>SF19 Full (94.6 MB)</option>
                    </select>
                </div>
                <div class="row" id="rowGradeVariants" style="display:${settings.moveGrading ? "flex" : "none"};" data-i18n-title="gradeVariants">
                    <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="gradeVariantsLbl">Grade Variants</label>
                    <button type="button" id="btnGradeVariants" class="btn-action-secondary" style="width:136px; height:24px; font-size:11px; padding:0 8px;">Standard</button>
                </div>
                <label class="switch-row" id="rowBlunderGuard" style="display:${settings.moveGrading ? "flex" : "none"};" data-i18n-title="blunderGuard">
                    <span style="color:var(--bot-t-sec); font-size:11px;" data-i18n="blunderGuard">Blunder Guard</span>
                    <input type="checkbox" id="chkBlunderGuard" ${settings.blunderGuard ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
                <div class="row" id="rowBlunderGuardConfig" style="display:${(settings.moveGrading && settings.blunderGuard) ? "flex" : "none"};" data-i18n-title="blunderGuardSelect">
                    <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="guardedMovesLbl">Guarded Moves</label>
                    <button type="button" id="btnBlunderGuardConfig" class="btn-action-secondary" style="width:136px; height:24px; font-size:11px; padding:0 8px;">Blunders</button>
                </div>
            </div>
            <label class="switch-row game-only-ctrl" id="chkEvalBarRow" data-i18n-title="evalBar">
                <span data-i18n="evalBar">Evaluation Bar</span>
                <input type="checkbox" id="chkEvalBar" ${settings.showEvalBar ? "checked" : ""}>
                <span class="switch-pill"></span>
            </label>
            <label class="switch-row game-only-ctrl standard-only-ctrl" id="rowMoveExplainer" data-i18n-title="moveExplainer">
                <span data-i18n="moveExplainer">Move Explainer</span>
                <input type="checkbox" id="chkMoveExplainer" ${settings.showMoveExplainer ? "checked" : ""}>
                <span class="switch-pill"></span>
            </label>
            <div id="sectSharedAudio" style="display:flex; flex-direction:column; gap:var(--bot-gap, 4px);">
                <div class="switch-row switch-row-foldable" id="rowMoveAudio" data-i18n-title="moveAudio">
                    ${foldBtn("moveAudio", settings.moveAudio)}
                    <label class="switch-row-lbl" for="chkMoveAudio">
                        <span data-i18n="moveAudioLbl">Move Audio (TTS)</span>
                        <input type="checkbox" id="chkMoveAudio" ${settings.moveAudio ? "checked" : ""}>
                        <span class="switch-pill"></span>
                    </label>
                </div>
                <div id="rowMoveAudioOpts" class="sub-panel-card" style="display:${(settings.moveAudio && !folded("moveAudio")) ? "flex" : "none"};">
                    <div class="row">
                        <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="moveAudioModeLbl">Speak</label>
                        <select id="selMoveAudioMode" style="width:132px; font-size:11px;">
                            <option value="best" data-i18n="maModeBest" ${(settings.moveAudioMode||"best")==="best"?"selected":""}>Best Move</option>
                            <option value="played" data-i18n="maModePlayed" ${settings.moveAudioMode==="played"?"selected":""}>Played Moves</option>
                            <option value="both" data-i18n="maModeBoth" ${settings.moveAudioMode==="both"?"selected":""}>Both</option>
                        </select>
                    </div>
                    <div class="row">
                        <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="moveAudioStyleLbl">Style</label>
                        <select id="selMoveAudioStyle" style="width:132px; font-size:11px;">
                            <option value="standard" data-i18n="maStyleStd" ${(settings.moveAudioStyle||"standard")==="standard"?"selected":""}>Notation</option>
                            <option value="semantic" data-i18n="maStyleSem" ${settings.moveAudioStyle==="semantic"?"selected":""}>Beginner (Relative)</option>
                        </select>
                    </div>
                    <div class="row">
                        <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="moveAudioRateLbl">Speed</label>
                        <div class="slider-group">
                            <input type="range" id="inpMoveAudioRate" min="0.7" max="1.6" step="0.1" value="${settings.moveAudioRate ?? 1.0}">
                            <span id="lblMoveAudioRate" style="width:32px; text-align:right; font-family:monospace;">${Number(settings.moveAudioRate ?? 1.0).toFixed(1)}x</span>
                        </div>
                    </div>
                    <div class="row">
                        <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="stVol">Volume</label>
                        <div class="slider-group">
                            <input type="range" id="inpMoveAudioVol" min="0.1" max="1.0" step="0.05" value="${settings.moveAudioVolume ?? 0.9}">
                            <span id="lblMoveAudioVol" style="width:34px; text-align:right; font-family:monospace;">${Math.round((settings.moveAudioVolume ?? 0.9) * 100)}%</span>
                        </div>
                    </div>
                    <button type="button" id="btnMoveAudioTest" class="btn-action-secondary" style="height:24px; font-size:11px;" data-i18n="moveAudioTest">Test Voice</button>
                </div>
            </div>
        </div>

        </div>
        <div class="panel-col col-features">
        <!-- Puzzle Panel Controls (shown exclusively on Puzzle pages) -->
        <div class="sect puzzle-only-ctrl" id="sectPuzzleControls" data-card="mainPuzzle" data-collapsed="${folded("mainPuzzle") ? "true" : "false"}">
            <div class="sect-title is-collapsible" data-cardfold-hdr="mainPuzzle"><span style="display:inline-flex; align-items:center; gap:5px;">${cardFoldBtn("mainPuzzle")}<span data-i18n="puzzleControls">Puzzle Controls</span></span></div>
            <div class="toggle-list">
                <label class="switch-row" data-i18n-title="autoMove">
                    <span data-i18n="autoSolve">Auto-Solve</span>
                    <input type="checkbox" id="chkPzMove" ${settings.pzAutoMove ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
                <label class="switch-row" id="rowPzSimulateMouse" style="display:${settings.pzAutoMove ? "flex" : "none"}; padding-left:10px;" title="Simulate curved human mouse movement when playing puzzle moves.">
                    <span style="color:var(--bot-t-sec); font-size:11.5px;" data-i18n="simulateMouse">Simulate Mouse</span>
                    <input type="checkbox" id="chkPzSimulateMouse" ${settings.pzSimulateMouse ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
                <div class="row" data-i18n-title="pzSpeed">
                    <label data-i18n="puzzleSpeed">Speed</label>
                    <div class="seg-control seg-compact" id="segPzSpeed" style="flex:0 1 214px;">
                        <button type="button" class="seg-btn ${settings.pzSpeed==="instant"?"active":""}" data-pzspd="instant" data-i18n="spdInstant">Instant</button>
                        <button type="button" class="seg-btn ${settings.pzSpeed==="fast"?"active":""}" data-pzspd="fast" data-i18n="spdFast">Fast</button>
                        <button type="button" class="seg-btn ${settings.pzSpeed==="medium"?"active":""}" data-pzspd="medium" data-i18n="spdMedium">Medium</button>
                        <button type="button" class="seg-btn ${settings.pzSpeed==="slow"?"active":""}" data-pzspd="slow" data-i18n="spdSlow">Slow</button>
                    </div>
                </div>
                <label class="switch-row" id="rowPzBarelyBeat" style="display:${isMultiplayerPuzzlePage() ? "flex" : "none"};" data-i18n-title="barelyBeat">
                    <span data-i18n="barelyBeat">Barely Beat</span>
                    <input type="checkbox" id="chkPzBarelyBeat" ${settings.pzBarelyBeat ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
                <label class="switch-row" id="rowPzStopRating" style="display:${isLichessTrainingPage() ? "flex" : "none"};" data-i18n-title="pzStopRating">
                    <span data-i18n="pzStopRating">Stop at Rating</span>
                    <input type="checkbox" id="chkPzStopRating" ${settings.pzStopRatingEnabled ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
                <div class="row" id="rowPzStopRatingVal" style="display:${(isLichessTrainingPage() && settings.pzStopRatingEnabled) ? "flex" : "none"};" data-i18n-title="pzStopRatingVal">
                    <label style="color:var(--bot-t-sec); font-size:11.5px;" data-i18n="targetRatingShort">Target Rating</label>
                    <input type="number" id="inpPzStopRating" min="400" max="5000" step="10" value="${settings.pzStopRating ?? 3999}" style="width:64px;">
                </div>
                <div class="switch-row switch-row-foldable" id="rowPzQueue" style="display:${isMultiplayerPuzzlePage() ? "flex" : "none"};" data-i18n-title="autoQueue">
                    ${foldBtn("queue", settings.autoQueue)}
                    <label class="switch-row-lbl" for="chkPzQueue">
                        <span data-i18n="autoQueue">Auto-Queue</span>
                        <input type="checkbox" id="chkPzQueue" ${settings.autoQueue ? "checked" : ""}>
                        <span class="switch-pill"></span>
                    </label>
                </div>
                <div id="rowPzQueueDelay" style="display:${(isMultiplayerPuzzlePage() && settings.autoQueue && !folded("queue")) ? "flex" : "none"}; flex-direction:column; gap:5px; padding:6px 8px; border-radius:7px; background:var(--bot-card-bg); border:1px solid var(--bot-card-b);">
                    <label class="switch-row" data-i18n-title="queueHumanDelay">
                        <span style="color:var(--bot-t-sec); font-size:11.5px;" data-i18n="queueHumanDelay">Human Delay</span>
                        <input type="checkbox" id="chkPzQueueHumanDelay" ${settings.autoQueueHumanDelay ? "checked" : ""}>
                        <span class="switch-pill"></span>
                    </label>
                    <div id="lblPzQueueHumanStatus" style="display:${settings.autoQueueHumanDelay ? "block" : "none"}; font-size:10px; color:#58a6ff; font-family:monospace; text-align:right;"></div>
                    <div class="row" id="rowPzQueueDelayRange" data-i18n-title="autoQueueDelay">
                        <label style="color:var(--bot-t-sec); font-size:11.5px;" data-i18n="queueDelay">Queue Delay (s)</label>
                        <div style="display:flex; align-items:center; gap:5px;">
                            <input type="number" id="inpPzQueueMin" style="width:48px;" min="0.5" max="180" step="0.5" value="${settings.autoQueueMinDelay ?? settings.autoQueueDelay ?? 2}">
                            <span style="color:var(--bot-t-sec); font-size:10.5px;">–</span>
                            <input type="number" id="inpPzQueueMax" style="width:48px;" min="0.5" max="180" step="0.5" value="${settings.autoQueueMaxDelay ?? settings.autoQueueDelay ?? 5}">
                        </div>
                    </div>
                    <div class="row" data-i18n-title="queueMaxGames">
                        <label style="color:var(--bot-t-sec); font-size:11.5px;" data-i18n="queueMaxGames">Stop After (games)</label>
                        <div style="display:flex; align-items:center; gap:6px;">
                            <span id="lblPzQueueProgress" style="font-size:10.5px; color:#58a6ff; font-family:monospace;">0 / ${(settings.autoQueueMaxGames > 0) ? settings.autoQueueMaxGames : "∞"}</span>
                            <input type="number" id="inpPzQueueMaxGames" style="width:52px;" min="0" max="999" step="1" value="${settings.autoQueueMaxGames ?? 0}">
                        </div>
                    </div>
                </div>
                <div class="row desktop-only-ctrl" id="rowPzMoveKeybind" style="display:${settings.pzAutoMove ? 'none' : 'flex'};" data-i18n-title="moveKey">
                    <label data-i18n="manualMoveKey">Manual Move Key</label>
                    <button id="btnPzMoveKeybind" style="width:90px; height:26px; background:rgba(255,255,255,0.08); color:var(--bot-t); border:1px solid rgba(255,255,255,0.12); font-size:11px;">${settings.pzMoveKeybind || "None"}</button>
                </div>
            </div>
            <div id="pzPaceDisplay" style="font-size:11px; color:#58a6ff; font-family:monospace; text-align:right;">${t("pzPaceReady")}</div>
        </div>
        <!-- Variant Panel Controls (shown exclusively on Fairy/Variant pages — completely isolated from standard settings) -->
        <div class="sect variant-only-ctrl" id="sectVariantControls" data-card="varControls" data-collapsed="${folded("varControls") ? "true" : "false"}">
            <div class="sect-title sect-title-row is-collapsible" data-cardfold-hdr="varControls"><span style="display:inline-flex; align-items:center; gap:5px; min-width:0;">${cardFoldBtn("varControls")}<span data-i18n="cmVarControls">Variant Controls</span></span><span id="varActiveBadge" class="var-active-badge" data-state="${escapeHtml(initVarDisp.state)}">${escapeHtml(initVarDisp.text)}</span></div>
            <div class="toggle-list">
                <label class="switch-row">
                    <span>Auto-Run</span>
                    <input type="checkbox" id="chkVarRun" ${settings.varAutoRun !== false ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
                <div class="row" id="rowVarDepth">
                    <label data-i18n="searchDepth">${t("searchDepth")}</label>
                    <div class="slider-group">
                        <input type="range" id="inpVarDepth" min="1" max="22" step="1" value="${settings.varDepth ?? 16}">
                        <span id="lblVarDepth" style="width:26px; text-align:right; font-family:monospace;">${settings.varDepth ?? 16}</span>
                    </div>
                </div>
                <label class="switch-row">
                    <span id="lblVarMoveTitle">${t("autoMove")}</span>
                    <input type="checkbox" id="chkVarMove" ${settings.varAutoMove ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
                <label class="switch-row" id="rowVarSimulateMouse" style="display:${settings.varAutoMove ? "flex" : "none"}; padding-left:10px;">
                    <span data-i18n="simulateMouse" style="color:var(--bot-t-sec); font-size:11.5px;">${t("simulateMouse")}</span>
                    <input type="checkbox" id="chkVarSimulateMouse" ${settings.varSimulateMouse ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
                <div class="row desktop-only-ctrl" id="rowVarMoveKeybind" style="display:${settings.varAutoMove ? "none" : "flex"};">
                    <label data-i18n="manualMoveKey">${t("manualMoveKey")}</label>
                    <button type="button" id="btnVarMoveKeybind" style="width:90px; height:26px; background:rgba(255,255,255,0.08); color:var(--bot-t); border:1px solid rgba(255,255,255,0.12); font-size:11px;">${escapeHtml(settings.varMoveKeybind || "None")}</button>
                </div>
                <div class="switch-row switch-row-foldable" id="rowVarHumanMode">
                    ${foldBtn("varHuman", settings.varHumanMode)}
                    <label class="switch-row-lbl" for="chkVarHumanMode">
                        <span data-i18n="varHumanTiming">${t("varHumanTiming")}</span>
                        <input type="checkbox" id="chkVarHumanMode" ${settings.varHumanMode ? "checked" : ""}>
                        <span class="switch-pill"></span>
                    </label>
                </div>
                <div id="rowVarHumanOpts" class="sub-panel-card" style="display:${(settings.varHumanMode && !folded("varHuman")) ? "flex" : "none"};">
                    <div id="varBugHint" data-i18n="varBugHint" style="display:none; font-size:10.5px; color:#8b949e; line-height:1.3;">${t("varBugHint")}</div>
                    <div class="row">
                        <label data-i18n="varPaceProfile" style="color:var(--bot-t-sec); font-size:11.5px;">${t("varPaceProfile")}</label>
                        <select id="selVarHumanPreset" style="width:128px; font-size:11.5px;">
                            ${["beginner","novice","casual","intermediate","club","expert","master","tal","hikaru","gm","stealth"].map(k => `<option value="${k}" ${(settings.varHumanPreset||"master")===k?"selected":""}>${k.charAt(0).toUpperCase()+k.slice(1)}</option>`).join("")}
                        </select>
                    </div>
                    <div class="row">
                        <label data-i18n="humanTimeScale" style="color:var(--bot-t-sec); font-size:11.5px;">${t("humanTimeScale")}</label>
                        <span id="lblVarHumanTimeScale" style="font-size:10.5px; color:#58a6ff; font-family:monospace;">${Number(settings.varHumanTimeScale ?? 1).toFixed(2)}x</span>
                    </div>
                    <input type="range" id="inpVarHumanTimeScale" min="0.25" max="2.5" step="0.05" value="${settings.varHumanTimeScale ?? 1}">
                    <div id="varClockDisplay" style="font-size:10.5px; color:#58a6ff; font-family:monospace; text-align:right;">${t("clockDetecting")}</div>
                </div>
                <div class="switch-row switch-row-foldable" id="rowVarScrambleMode">
                    ${foldBtn("varScramble", settings.varScrambleMode)}
                    <label class="switch-row-lbl" for="chkVarScrambleMode">
                        <span data-i18n="scrambleMode">${t("scrambleMode")}</span>
                        <input type="checkbox" id="chkVarScrambleMode" ${settings.varScrambleMode ? "checked" : ""}>
                        <span class="switch-pill"></span>
                    </label>
                </div>
                <div id="rowVarScrambleOpts" class="sub-panel-card" style="display:${(settings.varScrambleMode && !folded("varScramble")) ? "flex" : "none"};">
                    <div class="row">
                        <label data-i18n="scrambleBelow" style="color:var(--bot-t-sec); font-size:11.5px;">${t("scrambleBelow")}</label>
                        <input type="number" id="inpVarScrambleSec" style="width:52px;" min="1" max="60" step="1" value="${settings.varScrambleThresholdSec ?? 13}">
                    </div>
                    <div class="row">
                        <label data-i18n="scrambleSpeed" style="color:var(--bot-t-sec); font-size:11.5px;">${t("scrambleSpeed")}</label>
                        <div style="display:flex; align-items:center; gap:5px;">
                            <input type="number" id="inpVarScrambleMin" style="width:48px;" min="0" max="3" step="0.1" value="${settings.varScrambleMinDelay ?? 0.2}">
                            <span style="color:var(--bot-t-sec); font-size:10.5px;">–</span>
                            <input type="number" id="inpVarScrambleMax" style="width:48px;" min="0" max="3" step="0.1" value="${settings.varScrambleMaxDelay ?? 0.7}">
                        </div>
                    </div>
                </div>
                <div class="row" id="rowVarDelayWindow" style="display:${settings.varHumanMode ? "none" : "flex"};">
                    <label data-i18n="delayWindow">${t("delayWindow")}</label>
                    <div style="display:flex; align-items:center; gap:5px;">
                        <input type="number" id="inpVarMin" style="width:52px;" min="0" max="180" step="0.1" value="${settings.varMinDelay ?? 0}">
                        <span style="color:var(--bot-t-sec); font-size:10.5px;">–</span>
                        <input type="number" id="inpVarMax" style="width:52px;" min="0" max="180" step="0.1" value="${settings.varMaxDelay ?? 0}">
                    </div>
                </div>
                <label class="switch-row">
                    <span data-i18n="evalBar">${t("evalBar")}</span>
                    <input type="checkbox" id="chkVarEvalBar" ${settings.varShowEvalBar !== false ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
            </div>
            <div id="varDelayDisplay" style="font-size:11px; color:#58a6ff; font-family:monospace; text-align:right;">${t("delayInstant")}</div>
        </div>
        <!-- Automation & Timing -->
        <div class="sect game-only-ctrl" id="sectGameFeatures" data-card="mainFeatures" data-collapsed="${folded("mainFeatures") ? "true" : "false"}">
            <div class="sect-title is-collapsible" data-cardfold-hdr="mainFeatures"><span style="display:inline-flex; align-items:center; gap:5px;">${cardFoldBtn("mainFeatures")}<span data-i18n="sectMoveExec">Move Execution</span></span></div>
            <div class="toggle-list">
                <div class="switch-row switch-row-foldable" data-i18n-title="autoMove">
                    ${foldBtn("autoMove", settings.autoMove)}
                    <label class="switch-row-lbl" for="chkMove">
                        <span data-i18n="autoMove">Auto-Move</span>
                        <input type="checkbox" id="chkMove" ${settings.autoMove ? "checked" : ""}>
                        <span class="switch-pill"></span>
                    </label>
                </div>
                <div class="row desktop-only-ctrl" id="rowAutoMoveKeybind" data-i18n-title="autoMoveKeybind" title="Keyboard shortcut to toggle Auto-Move on or off.">
                    <label data-i18n="cmAutoMoveKey">Auto-Move Key</label>
                    <button type="button" id="btnAutoMoveKeybind" style="width:90px; height:24px; background:rgba(255,255,255,0.08); color:var(--bot-t); border:1px solid rgba(255,255,255,0.12); font-size:11px;">${escapeHtml(settings.autoMoveKeybind || "None")}</button>
                </div>
                <div class="row desktop-only-ctrl" id="rowMoveKeybind" style="display:${settings.autoMove ? 'none' : 'flex'};" data-i18n-title="moveKey">
                    <label data-i18n="manualMoveKey">Manual Move Key</label>
                    <button id="btnMoveKeybind" style="width:90px; height:24px; background:rgba(255,255,255,0.08); color:var(--bot-t); border:1px solid rgba(255,255,255,0.12); font-size:11px;">${settings.moveKeybind || "None"}</button>
                </div>
                <div id="rowAutoMoveOpts" class="sub-panel-card" style="display:${(settings.autoMove && !folded("autoMove")) ? "flex" : "none"};">
                    <div class="switch-row switch-row-foldable" id="rowSimulateMouse" style="display:${settings.autoMove ? "flex" : "none"};" data-i18n-title="simulateMouse">
                        ${foldBtn("simMouse", settings.autoMove && settings.simulateMouse)}
                        <label class="switch-row-lbl" for="chkSimulateMouse">
                            <span style="color:var(--bot-t-sec); font-size:11px;" data-i18n="simulateMouse">Simulate Mouse</span>
                            <input type="checkbox" id="chkSimulateMouse" ${settings.simulateMouse ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                    </div>
                    <div id="rowSimMouseOpts" class="sub-card-nested desktop-only-ctrl" style="display:${(settings.autoMove && settings.simulateMouse && !folded("simMouse")) ? "flex" : "none"};">
                        <label class="switch-row desktop-only-ctrl" id="rowHover" data-i18n-title="autoHover">
                            <span style="color:var(--bot-t-sec); font-size:11px;" data-i18n="autoHover">Piece Hovering</span>
                            <input type="checkbox" id="chkHover" ${settings.autoHover ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <label class="switch-row desktop-only-ctrl" id="rowSimMarkings" data-i18n-title="simThinkMarkings">
                            <span style="color:var(--bot-t-sec); font-size:11px;" data-i18n="simThinkMarkingsLbl">Thinking Arrows/Highlights</span>
                            <input type="checkbox" id="chkSimMarkings" ${settings.simThinkMarkings ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                        <label class="switch-row desktop-only-ctrl" id="rowSimCuriosity" data-i18n-title="simCuriosity">
                            <span style="color:var(--bot-t-sec); font-size:11px;" data-i18n="simCuriosityLbl">Profile Hover Curiosity</span>
                            <input type="checkbox" id="chkSimCuriosity" ${settings.simCuriosity ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                    </div>
                    <label class="switch-row" id="rowPremove" data-i18n-title="autoPremove">
                        <span style="color:var(--bot-t-sec); font-size:11px;" data-i18n="autoPremove">Premove</span>
                        <input type="checkbox" id="chkPremove" ${settings.autoPremove ? "checked" : ""}>
                        <span class="switch-pill"></span>
                    </label>
                    <label class="switch-row" id="rowPremoveScrOnly" style="display:${settings.autoPremove ? "flex" : "none"}; padding-left:10px; opacity:${settings.scrambleMode ? "1" : "0.45"};" data-i18n-title="premoveScrambleOnly">
                        <span style="color:var(--bot-t-sec); font-size:10.5px;" data-i18n="pmScrOnlyLbl">Premove Scramble Only</span>
                        <input type="checkbox" id="chkPremoveScrambleOnly" ${settings.premoveScrambleOnly ? "checked" : ""}>
                        <span class="switch-pill"></span>
                    </label>
                    <div class="row" id="rowDelayWindow" style="display:${!settings.humanMode ? "flex" : "none"};" data-i18n-title="delayWindow">
                        <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="delayWindow">Delay Window (s)</label>
                        <div style="display:flex; align-items:center; gap:5px;">
                            <input type="number" id="inpMin" style="width:48px;" min="0" max="180" value="${settings.minDelay}" step="0.1">
                            <span style="color:var(--bot-t-sec); font-size:10.5px;">–</span>
                            <input type="number" id="inpMax" style="width:48px;" min="0" max="180" value="${settings.maxDelay}" step="0.1">
                        </div>
                    </div>
                </div>
            </div>

            <div class="mod-divider standard-only-ctrl">
                <div class="sect-title" data-i18n="sectHumanTiming">Humanization &amp; Timing</div>
                <div id="rowHumanSubWrap" class="human-sub-wrap game-only-ctrl" style="display:flex;">
                    <div class="switch-row switch-row-foldable" data-i18n-title="humanMode">
                        ${foldBtn("human", settings.humanMode)}
                        <label class="switch-row-lbl" for="chkHumanMode">
                            <span data-i18n="humanMode">Human Timing</span>
                            <input type="checkbox" id="chkHumanMode" ${settings.humanMode ? "checked" : ""}>
                            <span class="switch-pill"></span>
                        </label>
                    </div>
                    <div id="rowHumanOpts" class="sub-panel-card" style="display:${(settings.humanMode && !folded("human")) ? "flex" : "none"};">
                        <div class="row" id="rowHumanPreset" style="display:${(settings.humanMode && !folded("human")) ? "flex" : "none"};" data-i18n-title="humanPreset">
                            <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="humanProfile">Human Profile</label>
                            <select id="selHumanPreset" style="width:134px; font-size:11px;">
                                <option value="beginner" ${settings.humanPreset==="beginner"?"selected":""}>Beginner (~600)</option>
                                <option value="novice" ${settings.humanPreset==="novice"?"selected":""}>Novice (~950)</option>
                                <option value="casual" ${settings.humanPreset==="casual"?"selected":""}>Casual (~1250)</option>
                                <option value="intermediate" ${settings.humanPreset==="intermediate"?"selected":""}>Intermediate (~1500)</option>
                                <option value="club" ${settings.humanPreset==="club"?"selected":""}>Club (~1750)</option>
                                <option value="expert" ${settings.humanPreset==="expert"?"selected":""}>Expert (~2050)</option>
                                <option value="master" ${settings.humanPreset==="master"?"selected":""}>Master (~2350)</option>
                                <option value="tal" ${settings.humanPreset==="tal"?"selected":""}>Tal (Sac Attack)</option>
                                <option value="hikaru" ${settings.humanPreset==="hikaru"?"selected":""}>Hikaru (Blitz GM)</option>
                                <option value="gm" ${settings.humanPreset==="gm"?"selected":""}>GM (~2650)</option>
                                <option value="stealth" ${settings.humanPreset==="stealth"?"selected":""}>Stealth (Max Win)</option>
                            </select>
                        </div>
                        <div id="lblHumanNote" style="display:none; font-size:10px; color:#58a6ff; text-align:right;"></div>
                        <div id="rowHumanTimeScale" style="display:${(settings.humanMode && !folded("human")) ? "flex" : "none"}; flex-direction:column; gap:2px;" data-i18n-title="humanTimeScale">
                            <div class="row">
                                <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="humanTimeScale">Time Scale</label>
                                <span id="lblHumanTimeScale" style="font-size:10px; color:#58a6ff; font-family:monospace; font-weight:600; white-space:nowrap;">${Number(settings.humanTimeScale ?? 1).toFixed(2)}x</span>
                            </div>
                            <input type="range" id="inpHumanTimeScale" min="0.25" max="2.5" step="0.05" value="${settings.humanTimeScale ?? 1}">
                            <div style="display:flex; justify-content:space-between; gap:4px; font-size:9.5px; color:var(--bot-t-sub); font-family:monospace;">
                                <span data-i18n="htsScaleLow">0.25x Faster</span>
                                <span data-i18n="htsScaleMid">1.0x Default</span>
                                <span data-i18n="htsScaleHigh">2.5x Slower</span>
                            </div>
                        </div>
                    </div>
                    <div id="clockDisplay" class="game-only-ctrl" style="display:none; font-size:10.5px; color:#58a6ff; font-family:monospace; font-variant-numeric:tabular-nums; text-align:right; height:16px; line-height:16px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${t("clockDetecting")}</div>
                </div>
                <div class="switch-row switch-row-foldable" id="rowScrambleMode" data-i18n-title="scrambleMode">
                    ${foldBtn("scramble", settings.scrambleMode)}
                    <label class="switch-row-lbl" for="chkScrambleMode">
                        <span data-i18n="scrambleMode">Scramble Mode</span>
                        <input type="checkbox" id="chkScrambleMode" ${settings.scrambleMode ? "checked" : ""}>
                        <span class="switch-pill"></span>
                    </label>
                </div>
                <div id="rowScrambleOpts" class="sub-panel-card" style="display:${(settings.scrambleMode && !folded("scramble")) ? "flex" : "none"};">
                    <div class="row" data-i18n-title="scrambleThresh">
                        <label style="color:var(--bot-t-sec); font-size:11px;"><span data-i18n="scrambleBelow">Scramble Below (s)</span> <span style="font-size:10px;">(1–60)</span></label>
                        <input type="number" id="inpScrambleSec" style="width:48px;" min="1" max="60" step="1" value="${settings.scrambleThresholdSec ?? 13}">
                    </div>
                    <div class="row" data-i18n-title="scrambleSpeed">
                        <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="scrambleSpeed">Scramble Speed (s)</label>
                        <div style="display:flex; align-items:center; gap:5px;">
                            <input type="number" id="inpScrambleMin" style="width:48px;" min="0" max="3" step="0.1" value="${settings.scrambleMinDelay ?? 0.2}">
                            <span style="color:var(--bot-t-sec); font-size:10.5px;">–</span>
                            <input type="number" id="inpScrambleMax" style="width:48px;" min="0" max="3" step="0.1" value="${settings.scrambleMaxDelay ?? 0.7}">
                        </div>
                    </div>
                    <div class="row" data-i18n-title="scramblePremove" title="Smart balances speed and real calculation depth using your Scramble Speed delay window before moving or premoving; Full Send plays ultra-fast shallow moves (depth 2–3, 0ms delay) to avoid flagging.">
                        <label data-i18n="scramblePremoveLbl" style="color:var(--bot-t-sec); font-size:11px;">Scramble Style</label>
                        <div class="seg-control seg-compact" id="segScramblePm">
                            <button type="button" class="seg-btn ${(settings.scramblePremoveMode||"smart")!=="fullsend"?"active":""}" data-scrpm="smart" data-i18n="scrPmSmart">Smart</button>
                            <button type="button" class="seg-btn ${settings.scramblePremoveMode==="fullsend"?"active":""}" data-scrpm="fullsend" data-i18n="scrPmFullSend">Full Send</button>
                        </div>
                    </div>
                    <div id="lblScrambleModeDesc" style="font-size:9.5px; color:var(--bot-t-sec); line-height:1.25;"></div>
                </div>
                <div class="switch-row switch-row-foldable" id="rowFlagOppMode" data-i18n-title="flagOppMode" title="Automatically switches to ultra-fast low-delay moves when your opponent's clock drops below the threshold while you have more time.">
                    ${foldBtn("flagOpp", settings.flagOppMode)}
                    <label class="switch-row-lbl" for="chkFlagOppMode">
                        <span data-i18n="cmFlagOpp">Flag Opponent</span>
                        <input type="checkbox" id="chkFlagOppMode" ${settings.flagOppMode ? "checked" : ""}>
                        <span class="switch-pill"></span>
                    </label>
                </div>
                <div id="rowFlagOppOpts" class="sub-panel-card" style="display:${(settings.flagOppMode && !folded("flagOpp")) ? "flex" : "none"};">
                    <div class="row" data-i18n-title="flagOppSec" title="Activates Flag Opponent speed when opponent's remaining clock drops to or below this many seconds (1–10s).">
                        <label style="color:var(--bot-t-sec); font-size:11px;"><span data-i18n="cmFlagBelow">Flag Below (s)</span> <span style="font-size:10px;">(1–10)</span></label>
                        <input type="number" id="inpFlagOppSec" style="width:48px;" min="1" max="10" step="1" value="${settings.flagOppThresholdSec ?? 3}">
                    </div>
                    <div class="row" data-i18n-title="flagOppSpeed" title="Delay range in seconds (0.0–3.0s) used when flagging a low-clock opponent.">
                        <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="cmSpamSpeed">Spam Speed (s)</label>
                        <div style="display:flex; align-items:center; gap:5px;">
                            <input type="number" id="inpFlagOppMin" style="width:48px;" min="0" max="3" step="0.1" value="${settings.flagOppMinDelay ?? 0.0}">
                            <span style="color:var(--bot-t-sec); font-size:10.5px;">–</span>
                            <input type="number" id="inpFlagOppMax" style="width:48px;" min="0" max="3" step="0.1" value="${settings.flagOppMaxDelay ?? 0.1}">
                        </div>
                    </div>
                </div>
                <div id="rowSkillReduction" class="game-only-ctrl" style="display:flex; flex-direction:column; gap:3px; padding:5px 8px; border-radius:7px; background:var(--bot-card-bg); border:1px solid var(--bot-card-b);" data-i18n-title="skillReduction">
                    <div class="row">
                        <label style="color:var(--bot-t-sec); font-size:11.5px;" data-i18n="skillReduction">Skill Reduction</label>
                        <span id="lblSkillReduction" style="font-size:10.5px; color:#58a6ff; font-family:monospace; font-weight:600;">Default (${settings.skillReduction ?? 50}%)</span>
                    </div>
                    <div id="lblSkillReductionDesc" style="font-size:9.5px; color:var(--bot-t-sec); line-height:1.25;">Balanced default mistake rate</div>
                    <input type="range" id="inpSkillReduction" min="0" max="100" step="5" value="${settings.skillReduction ?? 50}">
                    <div style="display:flex; justify-content:space-between; font-size:9.5px; color:var(--bot-t-sub); font-family:monospace;">
                        <span data-i18n="srScaleLow">0% Pure</span>
                        <span data-i18n="srScaleMid">50% Default</span>
                        <span data-i18n="srScaleHigh">100% Weakest</span>
                    </div>
                </div>
                <div id="delayDisplay" style="font-size:11px; color:#58a6ff; font-family:monospace; text-align:right;">${t("nextDelayNA")}</div>
            </div>

            <div class="mod-divider">
                <div class="sect-title" data-i18n="sectMatchAuto">Match Automation</div>
                <div class="switch-row switch-row-foldable" data-i18n-title="autoQueue">
                    ${foldBtn("queue", settings.autoQueue)}
                    <label class="switch-row-lbl" for="chkQueue">
                        <span data-i18n="autoQueue">Auto-Queue</span>
                        <input type="checkbox" id="chkQueue" ${settings.autoQueue ? "checked" : ""}>
                        <span class="switch-pill"></span>
                    </label>
                </div>
                <div id="rowQueueDelay" class="sub-panel-card" style="display:${(settings.autoQueue && !folded("queue")) ? "flex" : "none"};">
                    <label class="switch-row" data-i18n-title="queueHumanDelay">
                        <span style="color:var(--bot-t-sec); font-size:11.5px;" data-i18n="queueHumanDelay">Human Delay</span>
                        <input type="checkbox" id="chkQueueHumanDelay" ${settings.autoQueueHumanDelay ? "checked" : ""}>
                        <span class="switch-pill"></span>
                    </label>
                    <div id="lblQueueHumanStatus" style="display:${settings.autoQueueHumanDelay ? "block" : "none"}; font-size:10px; color:#58a6ff; font-family:monospace; text-align:right;"></div>
                    <div class="row" id="rowQueueDelayRange" data-i18n-title="autoQueueDelay">
                        <label style="color:var(--bot-t-sec); font-size:11.5px;" data-i18n="queueDelay">Queue Delay (s)</label>
                        <div style="display:flex; align-items:center; gap:5px;">
                            <input type="number" id="inpQueueMin" style="width:48px;" min="0.5" max="180" step="0.5" value="${settings.autoQueueMinDelay ?? settings.autoQueueDelay ?? 2}">
                            <span style="color:var(--bot-t-sec); font-size:10.5px;">–</span>
                            <input type="number" id="inpQueueMax" style="width:48px;" min="0.5" max="180" step="0.5" value="${settings.autoQueueMaxDelay ?? settings.autoQueueDelay ?? 5}">
                        </div>
                    </div>
                    <div class="row" data-i18n-title="queueMaxGames">
                        <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="queueMaxGames">Stop After (games)</label>
                        <div style="display:flex; align-items:center; gap:6px;">
                            <span id="lblQueueProgress" style="font-size:10.5px; color:#58a6ff; font-family:monospace;">0 / ${(settings.autoQueueMaxGames > 0) ? settings.autoQueueMaxGames : "∞"}</span>
                            <input type="number" id="inpQueueMaxGames" style="width:52px;" min="0" max="999" step="1" value="${settings.autoQueueMaxGames ?? 0}">
                        </div>
                    </div>
                    <label class="switch-row" data-i18n-title="autoRematch">
                        <span style="color:var(--bot-t-sec); font-size:11px;" data-i18n="autoRematch">Auto-Rematch</span>
                        <input type="checkbox" id="chkAutoRematch" ${settings.autoRematch ? "checked" : ""}>
                        <span class="switch-pill"></span>
                    </label>
                    <div id="rowRematchOpts" style="display:${settings.autoRematch ? "flex" : "none"}; flex-direction:column; gap:4px; padding-top:3px; border-top:1px solid var(--bot-b);">
                        <div class="row" data-i18n-title="rematchMode">
                            <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="rematchMode">Rematch</label>
                            <div class="seg-control seg-compact" id="segRematchMode">
                                <button type="button" class="seg-btn ${(settings.autoRematchMode||"accept")==="accept"?"active":""}" data-rmmode="accept" data-i18n="rmAccept">Accept</button>
                                <button type="button" class="seg-btn ${settings.autoRematchMode==="request"?"active":""}" data-rmmode="request" data-i18n="rmRequest">Request</button>
                                <button type="button" class="seg-btn ${settings.autoRematchMode==="both"?"active":""}" data-rmmode="both" data-i18n="rmBoth">Both</button>
                            </div>
                        </div>
                        <div class="row" data-i18n-title="rematchDelay">
                            <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="rematchDelay">Rematch Delay (s)</label>
                            <input type="number" id="inpRematchDelay" style="width:52px;" min="0.3" max="60" step="0.5" value="${settings.autoRematchDelay ?? 1.5}">
                        </div>
                        <div id="rowRematchDecline" style="display:${(settings.autoRematchMode || "accept") !== "request" ? "flex" : "none"}; flex-direction:column; gap:2px;" data-i18n-title="rematchDeclineChance">
                            <div class="row">
                                <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="rematchDeclineLbl">Decline Chance</label>
                                <span id="lblRematchDecline" style="font-size:10px; color:#58a6ff; font-family:monospace; font-weight:600;">${Math.round(Number(settings.autoRematchDeclineChance ?? 0))}%</span>
                            </div>
                            <input type="range" id="inpRematchDecline" min="0" max="100" step="5" value="${settings.autoRematchDeclineChance ?? 0}">
                        </div>
                    </div>
                </div>
                <label class="switch-row standard-only-ctrl" id="rowAutoAbort" data-i18n-title="autoAbortLowGames">
                    <span data-i18n="autoAbortLbl">Auto-Abort Low-Game Accts</span>
                    <input type="checkbox" id="chkAutoAbort" ${settings.autoAbortLowGames ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
                <div class="sub-card-nested standard-only-ctrl" id="rowAutoAbortGames" style="display:${settings.autoAbortLowGames ? "flex" : "none"};">
                    <div class="row">
                        <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="minGamesLbl">Min Games Threshold</label>
                        <input type="number" id="inpAutoAbortMinGames" style="width:56px;" min="1" max="5000" step="10" value="${settings.autoAbortMinGames ?? 150}">
                    </div>
                </div>
                <label class="switch-row standard-only-ctrl" id="rowAutoDraw" data-i18n-title="autoDrawEnabled">
                    <span data-i18n="autoDrawLbl">Auto-Draw (Unwinnable)</span>
                    <input type="checkbox" id="chkAutoDraw" ${settings.autoDrawEnabled ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
            </div>
        </div>

        <div class="sect" id="sectSharedVisuals">
            <div class="switch-row switch-row-foldable" id="chkStreamerRow" data-i18n-title="streamer">
                ${foldBtn("streamer", settings.streamerMode)}
                <label class="switch-row-lbl" for="chkStreamer">
                    <span data-i18n="streamerMode">Advanced Visuals</span>
                    <input type="checkbox" id="chkStreamer" ${settings.streamerMode ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
            </div>
            <div id="rowStreamerOpts" class="sub-panel-card" style="display:${(settings.streamerMode && !folded("streamer")) ? "flex" : "none"};">
                <div class="row game-only-ctrl" id="rowStreamerStyle" data-i18n-title="streamerStyle">
                    <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="streamerStyle">Privacy Style</label>
                    <select id="selStreamerStyle" style="width:128px; font-size:11px;">
                        <option value="off" data-i18n="optOff" ${settings.streamerStyle==="off"?"selected":""}>Off</option>
                        <option value="blur" data-i18n="streamerBlur" ${(!settings.streamerStyle||settings.streamerStyle==="blur")?"selected":""}>Blur</option>
                        <option value="hide" data-i18n="streamerHide" ${settings.streamerStyle==="hide"?"selected":""}>Hide</option>
                    </select>
                </div>
                <div class="row game-only-ctrl desktop-only-ctrl" id="rowStreamerMouse" data-i18n-title="streamerMouse">
                    <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="streamerMouseLbl">Realistic Mouse</label>
                    <select id="selStreamerMouse" style="width:128px; font-size:11px;">
                        <option value="custom" data-i18n="stMouseCustom" ${(settings.streamerMousePreset||"custom")==="custom"?"selected":""}>Custom</option>
                        <option value="win11" ${settings.streamerMousePreset==="win11"?"selected":""}>Windows 11</option>
                        <option value="win_dark" ${settings.streamerMousePreset==="win_dark"?"selected":""}>Windows Dark</option>
                        <option value="macos" ${settings.streamerMousePreset==="macos"?"selected":""}>macOS Pointer</option>
                        <option value="macos_light" ${settings.streamerMousePreset==="macos_light"?"selected":""}>macOS Light</option>
                        <option value="linux_adwaita" ${settings.streamerMousePreset==="linux_adwaita"?"selected":""}>Linux (Adwaita)</option>
                        <option value="chromeos" ${settings.streamerMousePreset==="chromeos"?"selected":""}>ChromeOS</option>
                        <option value="stealth_sys" ${settings.streamerMousePreset==="stealth_sys"?"selected":""}>System Invisible</option>
                    </select>
                </div>
                <label class="switch-row" data-i18n-title="streamerOverlays">
                    <span style="color:var(--bot-t-sec); font-size:11px;" data-i18n="streamerOverlays">Hide Overlays</span>
                    <input type="checkbox" id="chkStreamerOverlays" ${settings.streamerHideOverlays ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
                <label class="switch-row" data-i18n-title="hideMainUi">
                    <span style="color:var(--bot-t-sec); font-size:11px;" data-i18n="hideMainUiLbl">Hide Main UI</span>
                    <input type="checkbox" id="chkHideMainUi" ${state.uiVisible ? "" : "checked"}>
                    <span class="switch-pill"></span>
                </label>
                <div class="row desktop-only-ctrl" id="rowUiKeybind" data-i18n-title="uiKey">
                    <label style="color:var(--bot-t-sec); font-size:11px;" data-i18n="toggleUiKey">Toggle UI Key</label>
                    <button type="button" id="btnUiKeybind" style="width:104px; height:24px; background:rgba(255,255,255,0.08); color:var(--bot-t); border:1px solid rgba(255,255,255,0.12); font-size:11px;">${settings.uiKeybind || "Alt+H"}</button>
                </div>
                <button type="button" id="btnStreamerHideUI" class="btn-action-secondary" style="height:24px; font-size:11px;" data-i18n="streamerHideUiCfg" data-i18n-title="streamerHideUiCfg">Configure Hide UI...</button>
            </div>
        </div>

        </div>
        </div>

        <!-- Action Buttons -->
        <div class="btn-stack" style="margin-top:2px;">
            <button id="btnAnalyze" class="btn-action-primary" data-i18n="analyzePos" data-i18n-title="analyze">Analyze Position</button>
            <button id="localBtn" class="btn-action-secondary" data-i18n="localEngines" data-i18n-title="localBtn">Local Engines</button>
        </div>
        </div>
    </div>
</div>

<!-- Invisible Mobile Streamer-Mode Unhide Hotspot (double-tap top-right corner) -->
<button type="button" id="mobileUnhideSpot" tabindex="-1" data-i18n="mobileUnhideHint" data-i18n-title="mobileUnhideSpot" aria-label="Double-tap to show UI">2× Tap Unhide</button>

<!-- Separate Report Panel -->
<div id="tallyPanel">
    <div id="tallyHeader">
        <span data-i18n="tallyTitle">Report</span>
        <button id="tallyCloseBtn" class="modal-close-btn" data-i18n-title="close" title="Close">×</button>
    </div>
    <div id="gradeBreakdown" style="display:flex; flex-direction:column; gap:6px; padding:10px 12px; font-size:11.5px; flex:1; min-height:0; overflow-y:auto;"></div>
</div>

<!-- One-Time Discord Slide-Out Notification -->
<div id="discordToast" role="status" aria-live="polite">
    <div class="toast-top">
        <div class="toast-brand">
            <span class="toast-icon"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg></span>
            <span data-i18n="discordTitle">Join our Discord</span>
        </div>
        <button id="discordToastClose" class="modal-close-btn" data-i18n-title="close" title="Close">×</button>
    </div>
    <div class="toast-desc" data-i18n="discordDesc">Get updates, support, and connect with the community.</div>
    <a class="toast-link" href="https://discord.gg/Er5uRRpjmq" target="_blank" rel="noopener noreferrer">
        <span data-i18n="discordJoin">Join Discord Server</span>
    </a>
    <div class="toast-url">https://discord.gg/Er5uRRpjmq</div>
</div>




<!-- Move Grade Variants Modal -->
<div id="gradeVariantsModalOv" class="modal-overlay">
    <div id="gradeVariantsModal" class="modal-window">
        <div class="modal-header">
            <h3 data-i18n="gradeVariantsTitle">Custom Move Grade Variants</h3>
            <button id="gradeVariantsModalClose" class="modal-close-btn">×</button>
        </div>
        <div class="modal-body">
            <div style="font-size:11.5px; color:var(--bot-t-sec);" data-i18n="gvSubDesc">Toggle community &amp; meme move classifications to layer on top of Standard grading.</div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
                <button type="button" id="btnGvStandard" class="btn-action-secondary" style="flex:1; height:28px; font-size:11px;" data-i18n="gvStdPreset">Standard (Default)</button>
                <button type="button" id="btnGvCommunity" class="btn-action-secondary" style="flex:1; height:28px; font-size:11px;" data-i18n="gvCommPreset">Community Pack</button>
                <button type="button" id="btnGvAll" class="btn-action-secondary" style="flex:1; height:28px; font-size:11px;" data-i18n="gvAllPreset">Enable All</button>
            </div>
            <div id="gradeVariantsList" class="gv-grid"></div>
        </div>
    </div>
</div>

<!-- Blunder Guard Move Types Modal -->
<div id="blunderGuardModalOv" class="modal-overlay">
    <div id="blunderGuardModal" class="modal-window">
        <div class="modal-header">
            <h3 data-i18n="blunderGuardTitle">Blunder Guard — Guarded Move Grades</h3>
            <button id="blunderGuardModalClose" class="modal-close-btn">×</button>
        </div>
        <div class="modal-body">
            <div style="font-size:11.5px; color:var(--bot-t-sec);" data-i18n="bgSubDesc">Select which predicted move grades Blunder Guard blocks from being played and prunes from board arrows.</div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
                <button type="button" id="btnBgBlunders" class="btn-action-secondary" style="flex:1; height:28px; font-size:11px;" data-i18n="bgPresetBlunders">Blunders Only</button>
                <button type="button" id="btnBgMistakes" class="btn-action-secondary" style="flex:1; height:28px; font-size:11px;" data-i18n="bgPresetMistakes">Mistakes+</button>
                <button type="button" id="btnBgInaccuracies" class="btn-action-secondary" style="flex:1; height:28px; font-size:11px;" data-i18n="bgPresetInaccuracies">Inaccuracies+</button>
                <button type="button" id="btnBgClear" class="btn-action-secondary" style="flex:0.8; height:28px; font-size:11px;" data-i18n="bgPresetClear">Clear All</button>
            </div>
            <div id="blunderGuardList" class="gv-grid"></div>
        </div>
    </div>
</div>

<!-- Checkmate Type Targets Modal -->
<div id="checkmateTypeModalOv" class="modal-overlay">
    <div id="checkmateTypeModal" class="modal-window">
        <div class="modal-header">
            <h3 data-i18n="checkmateTypeTitle">Checkmate Type Targets</h3>
            <button id="checkmateTypeModalClose" class="modal-close-btn">×</button>
        </div>
        <div class="modal-body" style="gap:8px;">
            <div style="font-size:11.5px; color:var(--bot-t-sec); line-height:1.35;" data-i18n="cmSubDesc">Pick which checkmates to steer toward when decisively winning. Auto-disable turns off only the single most specific matched type when achieved.</div>
            <label class="switch-row" style="padding:4px 10px; border-radius:8px; background:var(--bot-card-bg); border:1px solid var(--bot-card-b);">
                <span style="font-size:11px; font-weight:600;" data-i18n="cmAutoDisable">Auto-disable on checkmate (highest specificity only)</span>
                <input type="checkbox" id="chkCmAutoDisable" ${settings.checkmateAutoDisable !== false ? "checked" : ""}>
                <span class="switch-pill"></span>
            </label>
            <input type="text" id="inpCmSearch" data-i18n-ph="cmSearchPh" placeholder="Search checkmates (e.g. reset, smothered, bishop)..." style="width:100%; height:30px; font-size:11.5px; box-sizing:border-box;">
            <div id="cmCats" style="display:flex; gap:4px; flex-wrap:wrap;">
                <button type="button" class="help-chip active" data-cmcat="all" data-i18n="cmCatAll">All</button>
                <button type="button" class="help-chip" data-cmcat="piece" data-i18n="cmCatPiece">Pieces</button>
                <button type="button" class="help-chip" data-cmcat="delivery" data-i18n="cmCatDelivery">Delivery</button>
                <button type="button" class="help-chip" data-cmcat="pattern" data-i18n="cmCatPattern">Patterns</button>
                <button type="button" class="help-chip" data-cmcat="opening" data-i18n="cmCatOpening">Openings</button>
                <button type="button" class="help-chip" data-cmcat="endgame" data-i18n="cmCatEndgame">Endgames</button>
                <button type="button" class="help-chip" data-cmcat="special" data-i18n="cmCatSpecial">Special</button>
            </div>
            <div style="display:flex; gap:5px; flex-wrap:wrap;">
                <button type="button" id="btnCmClassic" class="btn-action-secondary" style="flex:1; height:26px; font-size:10.5px;" data-i18n="cmPresetClassic">Classic</button>
                <button type="button" id="btnCmEndgame" class="btn-action-secondary" style="flex:1; height:26px; font-size:10.5px;" data-i18n="cmPresetEndgame">Endgame</button>
                <button type="button" id="btnCmRare" class="btn-action-secondary" style="flex:1; height:26px; font-size:10.5px;" data-i18n="cmPresetRare">Rare / Reset</button>
                <button type="button" id="btnCmAll" class="btn-action-secondary" style="flex:0.85; height:26px; font-size:10.5px;" data-i18n="cmPresetAll">Enable All</button>
                <button type="button" id="btnCmClear" class="btn-action-secondary" style="flex:0.8; height:26px; font-size:10.5px;" data-i18n="cmPresetClear">Clear All</button>
            </div>
            <div id="checkmateTypeList" style="display:flex; flex-direction:column; gap:8px; max-height:48vh; overflow-y:auto;"></div>
        </div>
    </div>
</div>

<!-- Language Selector Modal -->
<div id="langModalOv" class="modal-overlay">
    <div id="langModal" class="modal-window">
        <div class="modal-header">
            <h3 data-i18n="langTitle">Select Language</h3>
            <button id="langModalClose" class="modal-close-btn">×</button>
        </div>
        <div class="modal-body">
            <div id="langList"></div>
        </div>
    </div>
</div>

<!-- Background Music Player Modal -->
<div id="musicModalOv" class="modal-overlay">
    <div id="musicModal" class="modal-window">
        <div class="modal-header">
            <h3 data-i18n="musicTitle">Background Music</h3>
            <button id="musicModalClose" class="modal-close-btn" aria-label="Close">${MUSIC_ICONS.close}</button>
        </div>
        <div class="modal-body">
            <div class="seg-control">
                <button type="button" id="musicTabYoutube" class="seg-btn ${settings.musicTab!=="tracks"&&settings.musicTab!=="radio"?"active":""}">YouTube</button>
                <button type="button" id="musicTabTracks" class="seg-btn ${settings.musicTab==="tracks"?"active":""}" data-i18n="musicTracksTab">Tracks (Open)</button>
                <button type="button" id="musicTabRadio" class="seg-btn ${settings.musicTab==="radio"?"active":""}" data-i18n="musicRadioTab">Live Radio</button>
            </div>
            <div style="display:flex; gap:6px; align-items:center;">
                <input type="text" id="musicSearchInp" placeholder="Search mood or artist (e.g. piano, synth)..." style="flex:1; height:28px;">
                <button type="button" id="musicSearchBtn" class="btn-action-secondary" style="width:auto; height:28px; padding:0 10px; font-size:11px;" data-i18n="musicSearchBtn">Search</button>
            </div>
            <div id="musicGenres"></div>
            <div class="music-now-card">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                    <div style="min-width:0; flex:1;">
                        <div id="musicTrackTitle" style="font-size:12.5px; font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">No track selected</div>
                        <div id="musicTrackArtist" style="font-size:11px; color:var(--bot-t-sec); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">Ambient / Focus</div>
                    </div>
                    <span id="musicTrackSrc" class="status-badge cached" style="display:none; flex-shrink:0;">Audius</span>
                </div>
                <div style="display:flex; align-items:center; gap:8px;">
                    <span id="musicCurTime" style="font-size:10.5px; color:var(--bot-t-sec); font-family:monospace; min-width:34px;">0:00</span>
                    <input type="range" id="musicSeek" min="0" max="100" step="0.5" value="0" style="flex:1;">
                    <span id="musicDurTime" style="font-size:10.5px; color:var(--bot-t-sec); font-family:monospace; min-width:34px; text-align:right;">0:00</span>
                </div>
                <div class="music-ctrl-row">
                    <button type="button" id="musicShuffleBtn" class="music-ctrl-btn" data-i18n-title="musicShuffleTt" title="Shuffle" aria-label="Shuffle">${MUSIC_ICONS.shuffle}</button>
                    <button type="button" id="musicPrevBtn" class="music-ctrl-btn" data-i18n-title="musicPrevTt" title="Previous" aria-label="Previous">${MUSIC_ICONS.prev}</button>
                    <button type="button" id="musicPlayBtn" class="music-play-btn" data-i18n-title="musicPlayTt" title="Play / Pause" aria-label="Play / Pause">${MUSIC_ICONS.play}</button>
                    <button type="button" id="musicNextBtn" class="music-ctrl-btn" data-i18n-title="musicNextTt" title="Next" aria-label="Next">${MUSIC_ICONS.next}</button>
                    <button type="button" id="musicLoopBtn" class="music-ctrl-btn" data-i18n-title="musicLoopTt" title="Loop Track" aria-label="Loop">${MUSIC_ICONS.loop}</button>
                    <button type="button" id="musicRefreshBtn" class="music-ctrl-btn" data-i18n-title="musicRefreshTt" title="Load More / Refresh" aria-label="Refresh">${MUSIC_ICONS.refresh}</button>
                </div>
                <div class="music-status-vol-row">
                    <span id="musicStatusTxt" data-i18n="musicPromptTracks" style="font-size:10.5px; color:#58a6ff; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; min-width:0; flex:1 1 120px;">Pick a genre or press Play.</span>
                    <div class="music-vol-wrap">
                        <button type="button" id="musicMuteBtn" class="music-ctrl-btn" style="width:24px; height:22px; border:none; background:transparent;" data-i18n-title="musicMuteTt" title="Mute" aria-label="Mute">${MUSIC_ICONS.volHigh}</button>
                        <input type="range" id="musicVolRange" min="0" max="100" step="1" value="${Math.round((settings.musicVolume ?? 0.45) * 100)}" style="flex:1;">
                        <span id="musicVolLbl" style="font-size:10.5px; font-family:monospace; color:var(--bot-t-sec); min-width:30px; text-align:right;">${Math.round((settings.musicVolume ?? 0.45) * 100)}%</span>
                    </div>
                </div>
            </div>
            <div class="sect" style="padding-top:6px;">
                <div class="sect-title" style="display:flex; justify-content:space-between;">
                    <span id="musicQueueTitle">Playlist (Audius · Openverse · Archive)</span>
                </div>
                <div id="musicQueueList"></div>
            </div>
        </div>
    </div>
</div>


<!-- Dedicated Game History Modal -->
<div id="historyModalOv" class="modal-overlay">
    <div id="historyModal" class="modal-window">
        <div class="modal-header">
            <h3 data-i18n="historyTitle">Game History</h3>
            <button id="historyModalClose" class="modal-close-btn">×</button>
        </div>
        <div class="modal-body">
            <label class="switch-row" style="padding:3px 10px; border-radius:8px; background:var(--bot-card-bg); border:1px solid var(--bot-card-b);" data-i18n-title="saveHistory">
                <span data-i18n="saveHistory" style="font-weight:600;">Save Game History</span>
                <input type="checkbox" id="chkSaveHistory" ${settings.saveGameHistory ? "checked" : ""}>
                <span class="switch-pill"></span>
            </label>
            <div id="ghSessionBoard"></div>
            <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                <input type="text" id="ghSearchInp" data-i18n-ph="ghSearchPh" placeholder="Search player, opening, site, result..." style="flex:1; min-width:150px; height:30px;">
                <select id="ghOutcomeFilter" style="width:104px; height:30px;">
                    <option value="all" data-i18n="ghAllResults">All Results</option>
                    <option value="win" data-i18n="ghWins">Wins</option>
                    <option value="loss" data-i18n="ghLosses">Losses</option>
                    <option value="draw" data-i18n="ghDraws">Draws</option>
                    <option value="unfinished" data-i18n="ghUnfinished">Unfinished</option>
                </select>
                <select id="ghSiteFilter" style="width:104px; height:30px;">
                    <option value="all" data-i18n="ghAllSites">All Sites</option>
                    <option value="chesscom">Chess.com</option>
                    <option value="lichess">Lichess</option>
                </select>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                <span id="ghSummary" style="font-size:11px; color:var(--bot-t-sec); font-family:monospace;">0</span>
                <div style="display:flex; gap:6px;">
                    <button type="button" id="ghExportAllBtn" class="btn-action-secondary" style="width:auto; height:26px; padding:0 10px; font-size:11px;" data-i18n="ghExportJson">Export JSON</button>
                    <button type="button" id="ghClearAllBtn" class="btn-action-secondary" style="width:auto; height:26px; padding:0 10px; font-size:11px; color:#f85149 !important; border-color:rgba(248,81,73,0.3) !important;" data-i18n="ghClearAll">Clear All</button>
                </div>
            </div>
            <div id="ghList" class="gh-list"></div>
        </div>
    </div>
</div>

<!-- Movie-Like Game Replay & Review Modal -->
<div id="replayModalOv" class="modal-overlay">
    <div id="replayModal" class="modal-window">
        <div class="modal-header">
            <div style="min-width:0;">
                <h3 id="rpHeaderTitle" style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" data-i18n="rpTitle">Game Replay</h3>
                <div id="rpHeaderSub" style="font-size:10.5px; color:var(--bot-t-sec);"></div>
            </div>
            <button id="replayModalClose" class="modal-close-btn">×</button>
        </div>
        <div class="modal-body">
            <div class="rp-layout">
                <div class="rp-left">
                    <div id="rpPlayerTop" class="rp-player-bar"></div>
                    <div class="rp-board-row">
                        <div class="rp-eval-wrap">
                            <div id="rpEvalBarInner" class="sf-eval-bar">
                                <span id="rpEvalScore" class="sf-eval-score sf-eval-dark" style="bottom:6px;">0.0</span>
                                <div class="sf-eval-fill">
                                    <div class="sf-eval-color sf-eval-black"></div>
                                    <div id="rpEvalWhite" class="sf-eval-color sf-eval-white" style="transform:translate3d(0px,50%,0px);"></div>
                                </div>
                            </div>
                        </div>
                        <div id="rpBoard" class="rp-board"></div>
                    </div>
                    <div id="rpPlayerBot" class="rp-player-bar"></div>
                    <div class="rp-timeline-box">
                        <svg id="rpEvalCurve" class="rp-eval-curve" viewBox="0 0 400 54" preserveAspectRatio="none" data-i18n-title="rpCurveTt"></svg>
                        <div style="display:flex; align-items:center; gap:8px;">
                            <input type="range" id="rpScrubber" min="0" max="0" value="0" style="flex:1;">
                            <span id="rpPlyLbl" style="font-size:11px; font-family:monospace; color:var(--bot-t-sec); min-width:48px; text-align:right;">0 / 0</span>
                        </div>
                        <div class="rp-ctrl-bar">
                            <div style="display:flex; align-items:center; gap:4px;">
                                <button type="button" id="rpFirstBtn" class="music-ctrl-btn" data-i18n-title="rpFirstTt" title="Start (Home)">|&lt;</button>
                                <button type="button" id="rpPrevBtn" class="music-ctrl-btn" data-i18n-title="rpPrevTt" title="Previous (Left)">&lt;</button>
                                <button type="button" id="rpPlayBtn" class="music-play-btn" data-i18n-title="rpPlayTt" title="Play / Pause Movie (Space)">${MUSIC_ICONS.play}</button>
                                <button type="button" id="rpNextBtn" class="music-ctrl-btn" data-i18n-title="rpNextTt" title="Next (Right)">&gt;</button>
                                <button type="button" id="rpLastBtn" class="music-ctrl-btn" data-i18n-title="rpLastTt" title="End (End)">&gt;|</button>
                            </div>
                            <div style="display:flex; align-items:center; gap:5px;">
                                <select id="rpSpeedSel" style="height:28px; font-size:11px;" data-i18n-title="rpSpeedTt">
                                    <option value="real" data-i18n="rpSpdReal1" selected>1x (Real Time)</option>
                                    <option value="real-0.5" data-i18n="rpSpdReal05">0.5x (Real Time)</option>
                                    <option value="real-2" data-i18n="rpSpdReal2">2x (Real Time)</option>
                                    <option value="real-4" data-i18n="rpSpdReal4">4x (Real Time)</option>
                                    <option value="real-8" data-i18n="rpSpdReal8">8x (Real Time)</option>
                                    <option value="fixed-1" data-i18n="rpSpdFixed">Fixed (0.9s/move)</option>
                                </select>
                                <button type="button" id="rpFlipBtn" class="music-ctrl-btn" style="width:auto; padding:0 8px; font-size:11px;" data-i18n-title="rpFlipTt" title="Flip Board (F)" data-i18n="rpFlip">Flip</button>
                                <button type="button" id="rpBestBtn" class="music-ctrl-btn active" style="width:auto; padding:0 8px; font-size:11px;" data-i18n-title="rpBestTt" title="Toggle Best-Move Arrow" data-i18n="rpBest">Best</button>
                            </div>
                        </div>
                    </div>
                    <div id="rpMoveCallout" class="rp-callout"></div>
                </div>
                <div class="rp-right">
                    <div class="seg-control">
                        <button type="button" id="rpTabMoves" class="seg-btn active" data-i18n="rpTabMoves">Moves &amp; Timings</button>
                        <button type="button" id="rpTabAnalytics" class="seg-btn" data-i18n="rpTabAnalytics">Review Analytics</button>
                    </div>
                    <div id="rpPaneMoves" style="display:flex; flex-direction:column; gap:8px; flex:1; min-height:0;">
                        <div id="rpMoveList" class="rp-mv-list"></div>
                    </div>
                    <div id="rpPaneAnalytics" style="display:none; flex-direction:column; gap:8px; flex:1; min-height:0; overflow-y:auto;">
                        <div id="rpAnalyticsBody" style="display:flex; flex-direction:column; gap:8px;"></div>
                    </div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:auto;">
                        <button type="button" id="rpGradeBtn" class="btn-action-primary" style="flex:1; min-width:130px; height:30px; font-size:11.5px;" data-i18n="rpGradeMissing">★ Grade Missing</button>
                        <button type="button" id="rpCopyPgnBtn" class="btn-action-secondary" style="width:auto; padding:0 10px; height:30px; font-size:11px;" data-i18n="rpCopyPgn">Copy PGN</button>
                        <button type="button" id="rpExportJsonBtn" class="btn-action-secondary" style="width:auto; padding:0 10px; height:30px; font-size:11px;">JSON</button>
                    </div>
                </div>
            </div>
        </div>
    </div>
</div>

<!-- 4-Tab Customization Studio Modal -->
<div id="studioModalOv" class="modal-overlay">
    <div id="studioModal" class="modal-window">
        <div class="modal-header">
            <h3>Customization Studio</h3>
            <button id="studioModalClose" class="modal-close-btn">×</button>
        </div>
        <div class="modal-body" style="gap:10px;">
            <div class="seg-control" id="studioTabs">
                <button type="button" class="seg-btn active" data-stab="pieces">Pieces</button>
                <button type="button" class="seg-btn" data-stab="board">Board</button>
                <button type="button" class="seg-btn" data-stab="mouse">Mouse</button>
                <button type="button" class="seg-btn" data-stab="sounds">Sounds</button>
            </div>

            <div id="stPanePieces" class="st-pane" style="display:flex; flex-direction:column; gap:8px;">
                <div class="vis-card">
                    <label class="switch-row"><span style="font-weight:700;">Enable Custom Pieces</span><input type="checkbox" id="pmEnabled"><span class="switch-pill"></span></label>
                    <div class="row"><label>Preset</label><select id="pmPreset" style="width:190px;"></select></div>
                    <div class="row"><label>Render Style</label>
                        <select id="pmStyle" style="width:190px;">
                            <option value="classic">Classic Staunton</option>
                            <option value="glass">Frosted Glass Gradient</option>
                            <option value="outline">Clean Outline</option>
                            <option value="silhouette">Solid Silhouette</option>
                        </select>
                    </div>
                </div>
                <div class="vis-card">
                    <div class="vis-card-title"><span>Colors &amp; Opacity</span></div>
                    <div class="row"><label>White Fill / Stroke</label><div style="display:flex; gap:6px;"><input type="color" id="pmWhiteFill" style="width:44px; padding:1px;"><input type="color" id="pmWhiteStroke" style="width:44px; padding:1px;"></div></div>
                    <div class="row"><label>Black Fill / Stroke</label><div style="display:flex; gap:6px;"><input type="color" id="pmBlackFill" style="width:44px; padding:1px;"><input type="color" id="pmBlackStroke" style="width:44px; padding:1px;"></div></div>
                    <div class="row"><label>Piece Scale (%)</label><div class="slider-group"><input type="range" id="pmScale" min="65" max="115" step="1"><span id="lblPmScale" style="width:36px; text-align:right; font-family:monospace;">100%</span></div></div>
                    <div class="row"><label>White Opacity</label><div class="slider-group"><input type="range" id="pmWhiteOpacity" min="20" max="100" step="2"><span id="lblPmWOp" style="width:36px; text-align:right; font-family:monospace;">100%</span></div></div>
                    <div class="row"><label>Black Opacity</label><div class="slider-group"><input type="range" id="pmBlackOpacity" min="20" max="100" step="2"><span id="lblPmBOp" style="width:36px; text-align:right; font-family:monospace;">100%</span></div></div>
                </div>
                <div class="vis-card">
                    <div class="vis-card-title"><span>Lighting, Filters &amp; Motion</span></div>
                    <div class="row"><label>Drop Shadow / Color</label><div class="slider-group"><input type="range" id="pmShadowBlur" min="0" max="20" step="1"><span id="lblPmSh" style="width:28px; font-family:monospace;">4px</span><input type="color" id="pmShadowColor" style="width:38px; padding:1px;"></div></div>
                    <div class="row"><label>White / Black Glow</label><div style="display:flex; gap:8px; flex:1;"><input type="range" id="pmWhiteGlow" min="0" max="16" step="1"><input type="range" id="pmBlackGlow" min="0" max="16" step="1"></div></div>
                    <div class="row"><label>Hue Rotate</label><div class="slider-group"><input type="range" id="pmHue" min="0" max="360" step="5"><span id="lblPmHue" style="width:34px; text-align:right; font-family:monospace;">0°</span></div></div>
                    <div class="row"><label>Sat / Bright / Contrast</label><div style="display:flex; gap:6px; flex:1;"><input type="range" id="pmSaturate" min="0" max="200" step="5"><input type="range" id="pmBrightness" min="50" max="150" step="5"><input type="range" id="pmContrast" min="50" max="150" step="5"></div></div>
                    <div class="row"><label>Slide Speed (-1 = Site)</label><input type="number" id="pmAnimMs" min="-1" max="300" step="10" style="width:68px;"></div>
                </div>
            </div>

            <div id="stPaneBoard" class="st-pane" style="display:none; flex-direction:column; gap:8px;">
                <div class="vis-card">
                    <label class="switch-row"><span style="font-weight:700;">Enable Custom Board</span><input type="checkbox" id="bmEnabled"><span class="switch-pill"></span></label>
                    <div class="row"><label>Preset</label><select id="bmPreset" style="width:190px;"></select></div>
                    <div class="row"><label>Light / Dark Squares</label><div style="display:flex; gap:6px;"><input type="color" id="bmLightColor" style="width:44px; padding:1px;"><input type="color" id="bmDarkColor" style="width:44px; padding:1px;"></div></div>
                    <div class="row"><label>Surface Texture</label>
                        <select id="bmTexture" style="width:190px;">
                            <option value="flat">Smooth Flat</option>
                            <option value="wood">Wood Grain</option>
                            <option value="marble">Marble Veins</option>
                            <option value="metal">Brushed Metal</option>
                            <option value="canvas">Woven Canvas</option>
                            <option value="grid">Micro Matrix Grid</option>
                        </select>
                    </div>
                    <div class="row"><label>Texture Strength</label><div class="slider-group"><input type="range" id="bmTexStrength" min="0" max="100" step="5"><span id="lblBmTex" style="width:36px; text-align:right; font-family:monospace;">35%</span></div></div>
                </div>
                <div class="vis-card">
                    <div class="vis-card-title"><span>Highlights, Frame &amp; Coords</span></div>
                    <div class="row"><label>Last-Move Color / Opacity</label><div class="slider-group"><input type="color" id="bmLastMoveColor" style="width:38px; padding:1px;"><input type="range" id="bmLastMoveOpacity" min="0" max="100" step="5"><span id="lblBmLm" style="width:34px; font-family:monospace;">50%</span></div></div>
                    <div class="row"><label>Check Pulse Color</label><input type="color" id="bmCheckColor" style="width:44px; padding:1px;"></div>
                    <div class="row"><label>Frame Border (px / Color)</label><div class="slider-group"><input type="range" id="bmBorderWidth" min="0" max="12" step="1"><span id="lblBmBw" style="width:28px; font-family:monospace;">0px</span><input type="color" id="bmBorderColor" style="width:38px; padding:1px;"></div></div>
                    <div class="row"><label>Corner Radius / Tile Bevel</label><div style="display:flex; gap:8px; flex:1;"><input type="range" id="bmRadius" min="0" max="20" step="1"><input type="range" id="bmTileBevel" min="0" max="100" step="5"></div></div>
                    <div class="row"><label>Coordinates / Color</label><div style="display:flex; gap:6px;"><select id="bmCoordsMode" style="width:110px;"><option value="site">Site Default</option><option value="show">Force Show</option><option value="hide">Hide</option></select><input type="color" id="bmCoordsColor" style="width:38px; padding:1px;"></div></div>
                    <div class="row"><label>Bright / Contrast / Sat</label><div style="display:flex; gap:6px; flex:1;"><input type="range" id="bmBrightness" min="60" max="140" step="5"><input type="range" id="bmContrast" min="60" max="140" step="5"><input type="range" id="bmSaturate" min="0" max="180" step="5"></div></div>
                </div>
            </div>

            <div id="stPaneMouse" class="st-pane" style="display:none; flex-direction:column; gap:8px;">
                <div class="vis-card">
                    <div class="row"><label style="font-weight:700;">Mouse Preset</label><select id="mmPreset" style="width:190px;"></select></div>
                    <div class="row"><label>Cursor Shape</label>
                        <select id="mmShape" style="width:190px;">
                            <option value="arrow">Classic Arrow</option>
                            <option value="win_dark">Windows Dark</option>
                            <option value="mac">macOS Pointer</option>
                            <option value="linux_adwaita">Linux (Adwaita)</option>
                            <option value="chromeos">ChromeOS</option>
                            <option value="crosshair">Precision Crosshair</option>
                            <option value="dot">Minimal Dot</option>
                            <option value="ring">Target Ring</option>
                            <option value="hand">Grab Hand</option>
                            <option value="hidden">Invisible (Physics Only)</option>
                        </select>
                    </div>
                    <div class="row"><label>Size / Opacity</label><div style="display:flex; gap:8px; flex:1;"><input type="range" id="mmSize" min="10" max="40" step="1"><input type="range" id="mmOpacity" min="0" max="100" step="5"></div></div>
                    <div class="row"><label>Fill / Outline Color</label><div style="display:flex; gap:6px;"><input type="color" id="mmColor" style="width:44px; padding:1px;"><input type="color" id="mmStroke" style="width:44px; padding:1px;"></div></div>
                    <details class="studio-adv-details">
                        <summary data-i18n="stMouseAdvFx">Effects (Ring, Trail &amp; Ripple)</summary>
                        <div class="studio-adv-body">
                            <div class="switch-row" style="cursor:default;"><label class="switch-row-lbl" for="mmRingEnabled"><span>Drag Ring / Color / Size</span><div style="display:flex; align-items:center; gap:6px;"><input type="checkbox" id="mmRingEnabled"><span class="switch-pill"></span></div></label><div style="display:flex; align-items:center; gap:6px; flex-shrink:0;"><input type="color" id="mmRingColor" style="width:36px; padding:1px;"><input type="number" id="mmRingSize" min="10" max="36" style="width:48px;"></div></div>
                            <label class="switch-row"><span>Cursor Trail</span><input type="checkbox" id="mmTrailEnabled"><span class="switch-pill"></span></label>
                            <div class="row"><label>Trail Style / Color</label><div style="display:flex; gap:6px;"><select id="mmTrailStyle" style="width:110px;"><option value="dots">Dots</option><option value="ribbon">Glow Ribbon</option><option value="sparks">Sparks</option></select><input type="color" id="mmTrailColor" style="width:38px; padding:1px;"></div></div>
                            <div class="row"><label>Trail Width / Fade (ms)</label><div style="display:flex; gap:8px; flex:1;"><input type="range" id="mmTrailWidth" min="2" max="12" step="0.5"><input type="range" id="mmTrailFadeMs" min="80" max="650" step="20"></div></div>
                            <label class="switch-row"><span>Click Ripple Effect</span><input type="checkbox" id="mmClickRipple"><span class="switch-pill"></span></label>
                        </div>
                    </details>
                </div>
                <details class="studio-adv-details vis-card" style="padding:8px 12px;">
                    <summary data-i18n="stCurPhys">Cursor Physics &amp; Humanization</summary>
                    <div class="studio-adv-body">
                        <div class="row"><label>Speed Multiplier</label><div class="slider-group"><input type="range" id="mmSpeedMult" min="0.4" max="2.5" step="0.05"><span id="lblMmSpd" style="width:38px; font-family:monospace;">1.00x</span></div></div>
                        <div class="row"><label>Curve Arc Strength</label><div class="slider-group"><input type="range" id="mmArcMult" min="0" max="2" step="0.05"><span id="lblMmArc" style="width:38px; font-family:monospace;">100%</span></div></div>
                        <div class="row"><label>Handedness Wrist Arc</label><select id="mmHandedness" style="width:140px;"><option value="right">Right-Handed</option><option value="left">Left-Handed</option><option value="neutral">Neutral</option></select></div>
                        <div class="row"><label>Overshoot / Micro-Tremor</label><div style="display:flex; gap:8px; flex:1;"><input type="range" id="mmOvershootRate" min="0" max="100" step="2"><input type="range" id="mmTremorMult" min="0" max="2" step="0.05"></div></div>
                        <div class="row"><label>Zig-Zag Wave %</label><div class="slider-group"><input type="range" id="mmZigZag" min="0" max="100" step="5"><span id="lblMmZig" style="width:36px; font-family:monospace;">0%</span></div></div>
                        <div class="row"><label>Press Dwell / Attempt Mult</label><div style="display:flex; gap:8px; flex:1;"><input type="range" id="mmDwellMult" min="0.3" max="2.0" step="0.05"><input type="range" id="mmAttemptMult" min="0" max="2" step="0.1"></div></div>
                        <div class="row"><label>Idle Drift / Pre-Aim %</label><div style="display:flex; gap:6px;"><select id="mmIdleFreq" style="width:92px;"><option value="off">Off</option><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></select><input type="number" id="mmPreAimRate" min="0" max="100" step="5" style="width:54px;"></div></div>
                    </div>
                </details>
            </div>

            <div id="stPaneSounds" class="st-pane" style="display:none; flex-direction:column; gap:8px;">
                <div class="vis-card">
                    <div class="row"><label style="font-weight:700;">Sound Pack</label><select id="smPack" style="width:190px;"></select></div>
                    <div class="row"><label>Volume</label><div class="slider-group"><input type="range" id="smVolume" min="0" max="100" step="2"><span id="lblSmVol" style="width:36px; font-family:monospace;">65%</span></div></div>
                    <div class="row"><label>Pitch Shift</label><div class="slider-group"><input type="range" id="smPitch" min="0.6" max="1.6" step="0.05"><span id="lblSmPitch" style="width:38px; font-family:monospace;">1.00x</span></div></div>
                    <div class="row"><label>Tone Warmth / Reverb</label><div style="display:flex; gap:8px; flex:1;"><input type="range" id="smWarmth" min="400" max="8000" step="100"><input type="range" id="smReverb" min="0" max="100" step="5"></div></div>
                </div>
                <div class="vis-card">
                    <div class="vis-card-title"><span>Events &amp; Sound Tester</span></div>
                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                        <div style="display:flex; align-items:center; gap:5px;"><button type="button" class="icon-hdr-btn" data-sndtest="move" style="height:20px; padding:0 6px;">▶</button><label class="switch-row" style="flex:1;"><span>Move</span><input type="checkbox" id="smEvtMove"><span class="switch-pill"></span></label></div>
                        <div style="display:flex; align-items:center; gap:5px;"><button type="button" class="icon-hdr-btn" data-sndtest="capture" style="height:20px; padding:0 6px;">▶</button><label class="switch-row" style="flex:1;"><span>Capture</span><input type="checkbox" id="smEvtCapture"><span class="switch-pill"></span></label></div>
                        <div style="display:flex; align-items:center; gap:5px;"><button type="button" class="icon-hdr-btn" data-sndtest="check" style="height:20px; padding:0 6px;">▶</button><label class="switch-row" style="flex:1;"><span>Check</span><input type="checkbox" id="smEvtCheck"><span class="switch-pill"></span></label></div>
                        <div style="display:flex; align-items:center; gap:5px;"><button type="button" class="icon-hdr-btn" data-sndtest="castle" style="height:20px; padding:0 6px;">▶</button><label class="switch-row" style="flex:1;"><span>Castle</span><input type="checkbox" id="smEvtCastle"><span class="switch-pill"></span></label></div>
                        <div style="display:flex; align-items:center; gap:5px;"><button type="button" class="icon-hdr-btn" data-sndtest="promo" style="height:20px; padding:0 6px;">▶</button><label class="switch-row" style="flex:1;"><span>Promotion</span><input type="checkbox" id="smEvtPromo"><span class="switch-pill"></span></label></div>
                        <div style="display:flex; align-items:center; gap:5px;"><button type="button" class="icon-hdr-btn" data-sndtest="start" style="height:20px; padding:0 6px;">▶</button><label class="switch-row" style="flex:1;"><span>Game Start</span><input type="checkbox" id="smEvtStart"><span class="switch-pill"></span></label></div>
                        <div style="display:flex; align-items:center; gap:5px;"><button type="button" class="icon-hdr-btn" data-sndtest="end" style="height:20px; padding:0 6px;">▶</button><label class="switch-row" style="flex:1;"><span>Game End</span><input type="checkbox" id="smEvtEnd"><span class="switch-pill"></span></label></div>
                        <div style="display:flex; align-items:center; gap:5px;"><button type="button" class="icon-hdr-btn" data-sndtest="lowTime" style="height:20px; padding:0 6px;">▶</button><label class="switch-row" style="flex:1;"><span>Low Clock</span><input type="checkbox" id="smEvtLowTime"><span class="switch-pill"></span></label></div>
                        <div style="display:flex; align-items:center; gap:5px;"><button type="button" class="icon-hdr-btn" data-sndtest="ready" style="height:20px; padding:0 6px;">▶</button><label class="switch-row" style="flex:1;"><span>Engine Ready</span><input type="checkbox" id="smEvtBestReady"><span class="switch-pill"></span></label></div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</div>

<!-- Hide UI & Panel Elements Modal -->
<div id="hideItemsModalOv" class="modal-overlay" style="z-index:10004;">
    <div id="hideItemsModal" class="modal-window" data-mobile="${isMobileInit ? "true" : "false"}">
        <div class="modal-header">
            <h3 data-i18n="hideItemsTitle">Hide UI &amp; Elements</h3>
            <button id="hideItemsModalClose" class="modal-close-btn">×</button>
        </div>
        <div class="modal-body" style="gap:8px;">
            <div class="seg-control">
                <button type="button" id="hiTabGeneral" class="seg-btn active" data-i18n="hiTabGeneral">Hide UI (Adv Visuals)</button>
                <button type="button" id="hiTabItems" class="seg-btn" data-i18n="hiTabItems">Panel Items</button>
            </div>
            <div id="hiPaneGeneral" style="display:flex; flex-direction:column; gap:8px;">
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    <button type="button" id="btnHiHideAll" data-i18n="hiHideAll" class="btn-action-secondary" style="flex:1; height:26px; font-size:11px;">Hide All</button>
                    <button type="button" id="btnHiPanelOnly" data-i18n="hiPanelOnly" class="btn-action-secondary" style="flex:1; height:26px; font-size:11px;">Panel Only</button>
                    <button type="button" id="btnHiToggleNow" data-i18n="hiToggleNow" class="btn-action-primary" style="flex:1; height:26px; font-size:11px;">Toggle Now</button>
                </div>
                <div id="streamerHideTargetsList" class="hide-items-grid"></div>
            </div>
            <div id="hiPaneItems" style="display:none; flex-direction:column; gap:8px;">
                <div data-i18n="hideItemsDesc" style="font-size:11px; color:var(--bot-t-sec);">Hide optional sections or header icons. Visuals and Collapse remain visible so you can always restore them.</div>
                <div style="display:flex; gap:6px;">
                    <button type="button" id="btnHideShowAll" data-i18n="hideShowAll" class="btn-action-secondary" style="flex:1; height:26px; font-size:11px;">Show All</button>
                    <button type="button" id="btnHideMinimal" data-i18n="hideMinimal" class="btn-action-secondary" style="flex:1; height:26px; font-size:11px;">Minimal Panel</button>
                </div>
                <div id="hideItemsList" class="hide-items-grid"></div>
            </div>
        </div>
    </div>
</div>

<!-- One-Time Hide Main UI Confirmation Modal -->
<div id="hideUiConfirmModalOv" class="modal-overlay" style="z-index:10007;">
    <div id="hideUiConfirmModal" class="modal-window">
        <div class="modal-header">
            <h3 data-i18n="hideConfirmTitle">Before You Hide the UI</h3>
            <button type="button" id="hideUiConfirmClose" class="modal-close-btn" data-i18n-title="close" title="Close">×</button>
        </div>
        <div class="modal-body" style="gap:9px;">
            <div data-i18n="hideConfirmDesc" style="font-size:11.5px; color:var(--bot-t); line-height:1.45;">Set a backup shortcut to show or hide the UI before continuing. Alt+H can fail on some systems, so a custom shortcut is required — Alt+H will still work too.</div>
            <div class="vis-card" style="padding:8px 10px;">
                <div class="row">
                    <label data-i18n="hideConfirmKeyLbl" style="font-size:11.5px; font-weight:600;">New Shortcut</label>
                    <button type="button" id="btnHideConfirmKey" style="min-width:118px; height:28px; background:rgba(255,255,255,0.08); color:var(--bot-t); border:1px solid rgba(255,255,255,0.16); font-size:11.5px;" data-i18n="hideConfirmSetBtn">Click to set...</button>
                </div>
                <div id="lblHideConfirmStatus" data-i18n="hideConfirmHint" style="font-size:10.5px; color:var(--bot-t-sec); line-height:1.35;">Click the button above and press a key or combo other than Alt+H.</div>
            </div>
            <div style="display:flex; gap:8px;">
                <button type="button" id="btnHideConfirmCancel" class="btn-action-secondary" style="flex:1; height:32px;" data-i18n="hideConfirmCancel">Cancel</button>
                <button type="button" id="btnHideConfirmOk" class="btn-action-primary" style="flex:1.4; height:32px;" data-i18n="hideConfirmOk" disabled>Confirm &amp; Hide UI</button>
            </div>
        </div>
    </div>
</div>

<!-- Openings Repertoire & Player Book Popup Modal -->
<div id="openingsModalOv" class="modal-overlay">
    <div id="openingsModal" class="modal-window">
        <div class="modal-header">
            <h3 data-i18n="openingsTitle">Openings &amp; Player Book</h3>
            <button id="openingsModalClose" class="modal-close-btn">×</button>
        </div>
        <div class="modal-body" style="gap:9px;">
            <div class="op-force-bar">
                <label class="switch-row" style="padding:0; border:none; background:transparent;" data-i18n-title="forceOpening">
                    <span style="display:flex; flex-direction:column; gap:1px;">
                        <span style="font-size:11.5px; font-weight:700;" data-i18n="forceOpeningLbl">Force Selected Opening</span>
                        <span style="font-size:10px; color:var(--bot-t-sec);" data-i18n="forceOpeningHint">Picks the closest selected line to your opponent's moves until it runs out.</span>
                    </span>
                    <input type="checkbox" id="chkOpeningsForce" ${settings.forceOpening ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
            </div>
            <div class="seg-control seg-compact" id="opTabs" style="width:100%;">
                <button type="button" class="seg-btn active" id="opTabCatalog" data-i18n="opTabCatalog">Catalog &amp; Books</button>
                <button type="button" class="seg-btn" id="opTabChains" data-i18n="opTabChains">My Chains</button>
            </div>
            <div id="opPaneCatalog" style="display:flex; flex-direction:column; gap:9px;">
            <div class="op-player-bar" data-i18n-title="playerBook">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    <span class="sect-title" style="margin:0;" data-i18n="playerBook">Player Opening Book</span>
                    <span id="lblOpeningsPlayerStatus" style="font-size:10px; color:var(--bot-t-sec); font-family:monospace; max-width:65%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${t("openingsNoPlayer")}</span>
                </div>
                <div class="op-player-controls">
                    <select id="selOpeningsPlayerSite" style="width:94px; font-size:11px;">
                        <option value="chesscom" ${(settings.playerBookSite||"chesscom")==="chesscom"?"selected":""}>Chess.com</option>
                        <option value="lichess" ${settings.playerBookSite==="lichess"?"selected":""}>Lichess</option>
                        <option value="local" data-i18n="pbLocalHist" ${settings.playerBookSite==="local"?"selected":""}>Local Hist</option>
                    </select>
                    <input type="text" id="inpOpeningsPlayerUser" data-i18n-ph="pbUserPh" placeholder="Username..." value="${escapeHtml(settings.playerBookUser || "")}" style="flex:1 1 110px; min-width:0; font-size:11px; height:26px;">
                    <button type="button" id="btnOpeningsPlayerMine" data-i18n="pbMine" data-i18n-title="pbMine" class="btn-action-secondary" style="width:auto; height:26px; padding:0 8px; font-size:10.5px;">Mine</button>
                    <button type="button" id="btnOpeningsPlayerScan" data-i18n="pbScan" class="btn-action-primary" style="width:auto; height:26px; padding:0 10px; font-size:10.5px;">Scan</button>
                    <button type="button" id="btnOpeningsPlayerClear" data-i18n="openingsClearPlayer" class="btn-action-secondary" style="display:none; width:auto; height:26px; padding:0 8px; font-size:10.5px; color:#f85149 !important; border-color:rgba(248,81,73,0.35) !important;">Clear</button>
                </div>
            </div>
            <div class="op-player-bar" data-i18n-title="customBook">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                    <span class="sect-title" style="margin:0;" data-i18n="customBookTitle">Custom Opening Book</span>
                    <span id="lblCustomBookStatus" style="font-size:10px; color:var(--bot-t-sec); font-family:monospace; max-width:60%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${t("customBookNone")}</span>
                </div>
                <div class="op-player-controls">
                    <button type="button" id="btnCustomBookUpload" data-i18n="customBookUpload" class="btn-action-primary" style="width:auto; height:26px; padding:0 10px; font-size:10.5px;">Upload (.pgn / .txt / .json)</button>
                    <input type="file" id="inpCustomBookFile" accept=".pgn,.txt,.json,text/plain,application/json" style="position:fixed; left:-9999px; top:-9999px; width:1px; height:1px; opacity:0; pointer-events:none;">
                    <button type="button" id="btnCustomBookClear" data-i18n="openingsClearPlayer" class="btn-action-secondary" style="display:none; width:auto; height:26px; padding:0 8px; font-size:10.5px; color:#f85149 !important; border-color:rgba(248,81,73,0.35) !important;">Clear</button>
                </div>
            </div>
            <div class="op-toolbar">
                <div id="openingsCats" style="display:flex; gap:4px; flex-wrap:wrap;">
                    <button type="button" class="help-chip active" data-opcat="all" data-i18n="openingsCatAll">All</button>
                    <button type="button" class="help-chip" data-opcat="e4" data-i18n="openingsCatE4">1. e4</button>
                    <button type="button" class="help-chip" data-opcat="d4" data-i18n="openingsCatD4">1. d4</button>
                    <button type="button" class="help-chip" data-opcat="flank" data-i18n="openingsCatFlank">Flank</button>
                    <button type="button" class="help-chip" data-opcat="gambit" data-i18n="openingsCatGambit">Gambits</button>
                </div>
                <div style="display:flex; gap:4px; align-items:center;">
                    <button type="button" id="btnOpeningsToggleW" data-i18n="openingsToggleW" class="btn-action-secondary" style="width:auto; height:23px; padding:0 7px; font-size:10px;">All W</button>
                    <button type="button" id="btnOpeningsToggleB" data-i18n="openingsToggleB" class="btn-action-secondary" style="width:auto; height:23px; padding:0 7px; font-size:10px;">All B</button>
                    <button type="button" id="btnOpeningsAllOn" data-i18n="openingsAllOn" class="btn-action-secondary" style="width:auto; height:23px; padding:0 7px; font-size:10px;">All On</button>
                    <button type="button" id="btnOpeningsAllOff" data-i18n="openingsAllOff" class="btn-action-secondary" style="width:auto; height:23px; padding:0 7px; font-size:10px;">All Off</button>
                </div>
            </div>
            <div id="openingsCatalogList" class="op-list"></div>
            </div>
            <div id="opPaneChains" style="display:none; flex-direction:column; gap:8px;">
                <div class="op-player-bar" style="gap:7px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                        <span class="sect-title" style="margin:0;" data-i18n="opChainBuilderTitle">Opening Chain Builder</span>
                        <button type="button" id="btnOpChainNew" class="btn-action-secondary" style="width:auto; height:22px; padding:0 8px; font-size:10px;" data-i18n="opChainNew">+ New</button>
                    </div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <input type="text" id="inpOpChainName" data-i18n-ph="opChainNamePh" placeholder="Name your opening (e.g. My London)" style="flex:1 1 150px; min-width:0; height:26px; font-size:11px;">
                        <select id="selOpChainSide" style="width:128px; height:26px; font-size:11px;">
                            <option value="w" data-i18n="opChainSideW">Play as White</option>
                            <option value="b" data-i18n="opChainSideB">Play as Black</option>
                            <option value="both" data-i18n="opChainSideBoth">Both Sides</option>
                        </select>
                    </div>
                    <div id="opBuilderHint" class="op-builder-hint"></div>
                    <div class="op-builder-wrap">
                        <div id="opBuilderBoard" class="op-mini-board"></div>
                        <div class="op-builder-side">
                            <div style="display:flex; gap:4px; flex-wrap:wrap;">
                                <button type="button" class="help-chip" data-opstart="e4">1. e4</button>
                                <button type="button" class="help-chip" data-opstart="d4">1. d4</button>
                                <button type="button" class="help-chip" data-opstart="c4">1. c4</button>
                                <button type="button" class="help-chip" data-opstart="Nf3">1. Nf3</button>
                            </div>
                            <div id="opBuilderMoves" class="op-moves-bar"></div>
                            <div style="display:flex; gap:4px;">
                                <button type="button" id="btnOpBuilderUndo" class="btn-action-secondary" style="flex:1; height:25px; font-size:10.5px;" data-i18n="opBuilderUndo">Undo</button>
                                <button type="button" id="btnOpBuilderFlip" class="btn-action-secondary" style="flex:1; height:25px; font-size:10.5px;" data-i18n="rpFlip">Flip</button>
                                <button type="button" id="btnOpBuilderClear" class="btn-action-secondary" style="flex:1; height:25px; font-size:10.5px;" data-i18n="openingsClearPlayer">Clear</button>
                            </div>
                            <details class="op-paste-details">
                                <summary data-i18n="opBuilderPaste">Or paste moves (optional)</summary>
                                <div style="display:flex; gap:4px; margin-top:4px;">
                                    <input type="text" id="inpOpChainText" placeholder="1. e4 e5 2. Nf3 Nc6" style="flex:1; min-width:0; height:24px; font-size:10.5px;">
                                    <button type="button" id="btnOpChainLoadText" class="btn-action-secondary" style="width:auto; height:24px; padding:0 8px; font-size:10px;" data-i18n="opBuilderLoad">Load</button>
                                </div>
                            </details>
                            <button type="button" id="btnOpChainSave" class="btn-action-primary" style="width:100%; height:28px; font-size:11px;" data-i18n="opChainSave">Save Opening Chain</button>
                            <div id="opBuilderStatus" style="font-size:10px; min-height:13px; color:var(--bot-t-sec);"></div>
                        </div>
                    </div>
                </div>
                <div class="sect-title" style="margin:2px 0 0 2px;" data-i18n="opSavedChains">Saved Chains</div>
                <div id="opChainList" class="op-list" style="max-height:24vh;"></div>
            </div>
        </div>
    </div>
</div>

<!-- Two-Column Visuals Modal -->
<div id="modalOv" class="modal-overlay">

    <div id="modal" class="modal-window modal-two-col" data-mobile="${isMobileInit ? "true" : "false"}">
        <div class="modal-header">
            <h3 data-i18n="visuals">Visuals</h3>
            <button id="modalClose" class="modal-close-btn">×</button>
        </div>
        <div class="modal-body">
            <div class="modal-col">
            <div class="vis-card" data-card="visHighlights" data-collapsed="${folded("visHighlights") ? "true" : "false"}">
                <div class="vis-card-title is-collapsible" data-cardfold-hdr="visHighlights"><span style="display:inline-flex; align-items:center; gap:5px;">${cardFoldBtn("visHighlights")}<span data-i18n="boardHighlights">Board Highlights</span></span></div>
                <div class="row" data-i18n-title="visType">
                    <label data-i18n="styleMode">Style Mode</label>
                    <select id="visType" style="width:152px;">
                        <option value="arrow" data-i18n="visArrow">Vector Arrow</option>
                        <option value="outline" data-i18n="visOutline">Outline</option>
                        <option value="nativeArrow" data-i18n="visNative">Native Board Arrow</option>
                        <option value="none" data-i18n="optOff">Off</option>
                    </select>
                </div>
                <div class="row" id="rowOutlineWidth" style="display:${settings.visualType==="outline"?"flex":"none"};" data-i18n-title="outlineWidth">
                    <label data-i18n="outlineWidthLbl">Outline Width</label>
                    <div class="slider-group">
                        <input type="range" id="inpOutlineW" min="1" max="6" step="0.5" value="${settings.outlineWidth || 2}">
                        <span id="lblOutlineW" style="width:32px; text-align:right; font-family:monospace;">${settings.outlineWidth || 2}px</span>
                    </div>
                </div>
                <label class="switch-row" id="rowPV" data-i18n-title="pv">
                    <span data-i18n="showBestLine">Show Best Line Arrows</span>
                    <input type="checkbox" id="chkPV" ${(isFairyInit ? settings.varShowPVArrows : settings.showPVArrows) ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
                <label class="switch-row standard-only-ctrl" id="rowMultiBest" data-i18n-title="multiBest">
                    <span data-i18n="showMultiBest">Show Multi-Best Arrows</span>
                    <input type="checkbox" id="chkMultiBest" ${settings.showMultiBest ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
                <div class="row standard-only-ctrl" id="rowMultiBestCount" style="display:${settings.showMultiBest ? "flex" : "none"};" data-i18n-title="multiBestCount">
                    <label data-i18n="multiBestCount">Arrow Count</label>
                    <div class="slider-group">
                        <input type="range" id="inpMultiBestCount" min="1" max="5" step="1" value="${settings.multiBestCount ?? 3}">
                        <span id="lblMultiBestCount" style="width:20px; text-align:right; font-family:monospace;">${settings.multiBestCount ?? 3}</span>
                    </div>
                </div>
                <div class="row standard-only-ctrl" id="rowMultiBestMode" style="display:${settings.showMultiBest ? "flex" : "none"};" data-i18n-title="multiBestBadge">
                    <label data-i18n="multiBestLabels">Arrow Labels</label>
                    <select id="selMultiBestMode" style="width:152px;">
                        <option value="both" data-i18n="mbModeBoth" ${(settings.multiBestBadgeMode||"both")==="both"?"selected":""}>Grade + #</option>
                        <option value="grade" data-i18n="mbModeGrade" ${settings.multiBestBadgeMode==="grade"?"selected":""}>Grade Only</option>
                        <option value="rank" data-i18n="mbModeRank" ${settings.multiBestBadgeMode==="rank"?"selected":""}># Only</option>
                    </select>
                </div>
                <label class="switch-row standard-only-ctrl desktop-only-ctrl" id="rowGhostBoard" data-i18n-title="hoverGhostBoard" title="Hover over an engine arrow to show semi-transparent ghost pieces 1–3 moves ahead.">
                    <span data-i18n="hoverGhostBoard">Hover Ghost Board</span>
                    <input type="checkbox" id="chkGhostBoard" ${settings.showGhostBoard ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
                <div class="row standard-only-ctrl desktop-only-ctrl" id="rowGhostPlies" style="display:${settings.showGhostBoard ? "flex" : "none"};">
                    <label data-i18n="ghostLookahead">Ghost Lookahead</label>
                    <div class="slider-group">
                        <input type="range" id="inpGhostPlies" min="2" max="6" step="1" value="${settings.ghostBoardPlies ?? 4}">
                        <span id="lblGhostPlies" style="width:46px; text-align:right; font-family:monospace;">${((settings.ghostBoardPlies ?? 4) / 2).toFixed(1)} ${t("mvShort")}</span>
                    </div>
                </div>
                <div class="row standard-only-ctrl desktop-only-ctrl" id="rowGhostOpacity" style="display:${settings.showGhostBoard ? "flex" : "none"};">
                    <label data-i18n="ghostOpacity">Ghost Opacity</label>
                    <div class="slider-group">
                        <input type="range" id="inpGhostOpacity" min="0.25" max="0.9" step="0.05" value="${settings.ghostBoardOpacity ?? 0.65}">
                        <span id="lblGhostOpacity" style="width:36px; text-align:right; font-family:monospace;">${Math.round((settings.ghostBoardOpacity ?? 0.65) * 100)}%</span>
                    </div>
                </div>
                <label class="switch-row standard-only-ctrl" id="rowPremoveSuggestion" data-i18n-title="premoveSuggestion" title="Shows a dashed purple arrow predicting your best premove during the opponent's turn.">
                    <span data-i18n="cmSuggestedPm">Suggested Premove Arrow</span>
                    <input type="checkbox" id="chkPremoveSuggestion" ${settings.showPremoveSuggestion ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
                <div class="row" id="rowArrowWidth" data-i18n-title="arrowW">
                    <label data-i18n="arrowWidth">Arrow Width</label>
                    <div class="slider-group">
                        <input type="range" id="inpArrowW" min="8" max="45" step="1" value="${settings.arrowWidth || 15}">
                        <span id="lblArrowW" style="width:32px; text-align:right; font-family:monospace;">${settings.arrowWidth || 15}</span>
                    </div>
                </div>
                <div class="row" id="rowArrowOpacity" data-i18n-title="arrowOp">
                    <label data-i18n="arrowOpacity">Arrow Opacity</label>
                    <div class="slider-group">
                        <input type="range" id="inpArrowOp" min="0.2" max="1" step="0.05" value="${settings.arrowOpacity || 0.85}">
                        <span id="lblArrowOp" style="width:36px; text-align:right; font-family:monospace;">${Math.round((settings.arrowOpacity || 0.85) * 100)}%</span>
                    </div>
                </div>
                <div class="row" id="rowDuration" data-i18n-title="dur">
                    <label data-i18n="fadeDuration">Fade Duration</label>
                    <div class="slider-group">
                        <input type="range" id="visDuration" min="0" max="5" step="0.1" value="${Math.min(5, Math.max(0, parseFloat(settings.visualDuration) || 0))}">
                        <span id="visDurationText" style="width:52px; text-align:right; font-family:monospace;">0.6s</span>
                    </div>
                </div>
                <label class="switch-row" id="rowFadeOut" data-i18n-title="fade">
                    <span data-i18n="smoothFade">Smooth Fade Out</span>
                    <input type="checkbox" id="chkFadeOut" ${settings.visualFadeOut ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
                <label class="switch-row" data-i18n-title="persist">
                    <span data-i18n="persistMove">Persist Until Move Played</span>
                    <input type="checkbox" id="chkPersist" ${settings.highlightPersist ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
            </div>

            <div class="vis-card" id="sectHighlightColor" data-card="visColor" data-collapsed="${folded("visColor") ? "true" : "false"}" data-i18n-title="color">
                <div class="vis-card-title is-collapsible" data-cardfold-hdr="visColor"><span style="display:inline-flex; align-items:center; gap:5px;">${cardFoldBtn("visColor")}<span data-i18n="highlightColor">Highlight Color</span></span></div>
                <div class="row">
                    <div id="colorPreview" style="width:32px; height:32px; border-radius:6px; border:1px solid #555; background:${settings.highlightColor}; flex-shrink:0;"></div>
                    <div style="display:flex; gap:6px; flex:1; justify-content:flex-end;">
                        <input type="number" id="inpR" min="0" max="255" placeholder="R" style="width:48px;">
                        <input type="number" id="inpG" min="0" max="255" placeholder="G" style="width:48px;">
                        <input type="number" id="inpB" min="0" max="255" placeholder="B" style="width:48px;">
                    </div>
                </div>
                <div class="row"><label data-i18n="hue">Hue</label><div class="slider-group"><input type="range" id="sliderH" min="0" max="360" value="${state.h}"></div></div>
                <div class="row"><label data-i18n="saturation">Saturation</label><div class="slider-group"><input type="range" id="sliderS" min="0" max="100" value="${state.s}"></div></div>
                <div class="row"><label data-i18n="brightness">Brightness</label><div class="slider-group"><input type="range" id="sliderL" min="0" max="100" value="${state.l}"></div></div>
                <div class="row"><label data-i18n="hexCode">Hex Code</label><input type="text" id="inpHex" style="font-family:monospace; text-align:center; width:90px;"></div>
            </div>

            <div class="vis-card" id="sectConfigIO" data-card="visConfig" data-collapsed="${folded("visConfig") ? "true" : "false"}">
                <div class="vis-card-title is-collapsible" data-cardfold-hdr="visConfig"><span style="display:inline-flex; align-items:center; gap:5px;">${cardFoldBtn("visConfig")}<span data-i18n="cmConfigPresets">Config Backup &amp; Presets</span></span></div>
                <div style="display:flex; gap:5px; align-items:center;">
                    <select id="selConfigPreset" style="flex:1; min-width:0; height:26px; font-size:11px;"><option value="">Saved Presets (0)</option></select>
                    <button type="button" id="btnConfigPresetLoad" class="btn-action-primary" style="width:auto; height:26px; padding:0 8px; font-size:10.5px;" disabled>Load</button>
                    <button type="button" id="btnConfigPresetDel" class="btn-action-secondary" style="width:auto; height:26px; padding:0 7px; font-size:11px; color:#f85149 !important;" title="Delete selected preset" disabled>×</button>
                </div>
                <div style="display:flex; gap:5px; align-items:center;">
                    <input type="text" id="inpConfigPresetName" maxlength="32" placeholder="Preset name (e.g. Bullet 1000)..." style="flex:1; min-width:0; height:26px; font-size:11px;">
                    <button type="button" id="btnConfigPresetSave" class="btn-action-secondary" style="width:auto; height:26px; padding:0 9px; font-size:10.5px;">Save Preset</button>
                </div>
                <div style="font-size:10px; color:var(--bot-t-sec); line-height:1.3;">Export or import all settings, or choose exact sections &amp; sub-sections.</div>
                <div style="display:flex; gap:6px;">
                    <button type="button" id="btnConfigExport" class="btn-action-secondary" style="flex:1; height:28px; font-size:11px;">Download All</button>
                    <button type="button" id="btnConfigExportParts" class="btn-action-secondary" style="flex:1; height:28px; font-size:11px;">Download Parts...</button>
                </div>
                <div style="display:flex; gap:6px;">
                    <button type="button" id="btnConfigImport" class="btn-action-secondary" style="flex:1; height:28px; font-size:11px;">Upload Config</button>
                    <input type="file" id="inpConfigImport" accept=".json,application/json" style="position:fixed; left:-9999px; top:-9999px; width:1px; height:1px; opacity:0; pointer-events:none;">
                </div>
                <div id="configPendingBar" style="display:none; flex-direction:column; gap:6px; padding-top:6px; border-top:1px solid var(--bot-b);">
                    <div id="lblConfigPending" style="font-size:10.5px; color:#58a6ff; font-family:monospace; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;"></div>
                    <div style="display:flex; gap:5px;">
                        <button type="button" id="btnConfigImportParts" class="btn-action-secondary" style="flex:1; height:26px; font-size:10.5px;">Select Parts</button>
                        <button type="button" id="btnConfigPreview" class="btn-action-secondary" style="flex:1; height:26px; font-size:10.5px;">Preview</button>
                        <button type="button" id="btnConfigApply" class="btn-action-primary" style="flex:1; height:26px; font-size:10.5px;">Apply</button>
                    </div>
                </div>
                <div id="lblConfigStatus" style="display:none; font-size:10.5px; line-height:1.3;"></div>
            </div>

            <div class="row" style="margin-top:auto;">
                <label data-i18n="hidePanelItemsLbl">Hide Panel Items</label>
                <button type="button" id="btnHidePanelItems" class="btn-action-secondary" style="width:150px; height:28px; font-size:11px;">Customize (0 hidden)</button>
            </div>
            </div>

            <div class="modal-col">
            <div class="vis-card standard-only-ctrl" id="sectTacticalOverlays" data-card="visTactical" data-collapsed="${folded("visTactical") ? "true" : "false"}">
                <div class="vis-card-title is-collapsible" data-cardfold-hdr="visTactical"><span style="display:inline-flex; align-items:center; gap:5px;">${cardFoldBtn("visTactical")}<span data-i18n="tacticalOverlays">Tactical Overlays</span></span></div>
                <div class="row" data-i18n-title="defSide">
                    <label data-i18n="defenseSide">Highlight Side</label>
                    <div class="seg-control seg-compact" id="segDefSide">
                        <button type="button" class="seg-btn ${(settings.pieceDefenseSide||"you")==="you"?"active":""}" data-defside="you" data-i18n="sideYouShort">You</button>
                        <button type="button" class="seg-btn ${settings.pieceDefenseSide==="opp"?"active":""}" data-defside="opp" data-i18n="sideOppShort">Opp</button>
                        <button type="button" class="seg-btn ${settings.pieceDefenseSide==="both"?"active":""}" data-defside="both" data-i18n="sideBothShort">Both</button>
                    </div>
                </div>
                <label class="switch-row" data-i18n-title="defBoxes">
                    <span class="vis-lbl-dot">
                        <span class="vis-swatch" style="background:rgba(63,185,80,0.2); border:1.5px solid #3fb950;"></span>
                        <span data-i18n="defBoxesLbl">Defense Boxes</span>
                    </span>
                    <input type="checkbox" id="chkDefBoxes" ${settings.showDefenseBoxes ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
                <label class="switch-row" data-i18n-title="threatArrows">
                    <span class="vis-lbl-dot">
                        <span class="vis-swatch" style="background:rgba(248,81,73,0.18); border:1.5px solid rgba(248,81,73,0.75); color:#f85149;"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="19" x2="19" y2="5"/><polyline points="10 5 19 5 19 14"/></svg></span>
                        <span data-i18n="threatArrowsLbl">Threat Arrows</span>
                    </span>
                    <input type="checkbox" id="chkThreatArrows" ${settings.showThreatArrows ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
                <label class="switch-row" data-i18n-title="pinOverlays">
                    <span class="vis-lbl-dot">
                        <span class="vis-swatch" style="background:rgba(168,85,247,0.24); border:1.5px solid #c084fc; color:#e9d5ff;"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z"/></svg></span>
                        <span data-i18n="pinOverlaysLbl">Pin Rays &amp; Badges</span>
                    </span>
                    <input type="checkbox" id="chkPinOverlays" ${settings.showPinOverlays ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
                <div class="row" id="rowPinScope" style="display:${settings.showPinOverlays ? "flex" : "none"};" data-i18n-title="pinScope">
                    <label style="color:var(--bot-t-sec); font-size:11.5px;" data-i18n="pinScopeLbl">Pin Scope</label>
                    <div class="seg-control seg-compact" id="segPinScope">
                        <button type="button" class="seg-btn ${(settings.pinScope||"all")==="all"?"active":""}" data-pinscope="all" data-i18n="pinAll">All Pins</button>
                        <button type="button" class="seg-btn ${settings.pinScope==="king"?"active":""}" data-pinscope="king" data-i18n="pinKingOnly">King Only</button>
                    </div>
                </div>
            </div>

            <div class="vis-card" data-card="visPanel" data-collapsed="${folded("visPanel") ? "true" : "false"}">
                <div class="vis-card-title is-collapsible" data-cardfold-hdr="visPanel"><span style="display:inline-flex; align-items:center; gap:5px;">${cardFoldBtn("visPanel")}<span data-i18n="mainPanel">Main Panel</span></span></div>
                <div class="row" id="rowPanelLayout" data-i18n-title="panelLayout">
                    <label data-i18n="panelFormat">Panel Format</label>
                    <div class="seg-control seg-compact" id="segPanelLayout" style="flex:0 1 206px;">
                        <button type="button" class="seg-btn ${initLayout==="single"?"active":""}" data-layout="single" data-i18n="fmtSingle">Single col</button>
                        <button type="button" class="seg-btn ${initLayout==="double"?"active":""}" data-layout="double" data-i18n="fmtDouble">Double col</button>
                        <button type="button" class="seg-btn ${initLayout==="tabs"?"active":""}" data-layout="tabs" data-i18n="fmtTabs">Two tab</button>
                    </div>
                </div>
                <label class="switch-row" data-i18n-title="compactMode">
                    <span data-i18n="compactModeLbl">Compact Height</span>
                    <input type="checkbox" id="chkCompactMode" ${settings.compactMode ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
                <label class="switch-row desktop-only-ctrl" id="rowPanicOverlays" data-i18n-title="panicHideOverlays">
                    <span data-i18n="panicOverlaysLbl">Panic Key Hides Overlays</span>
                    <input type="checkbox" id="chkPanicOverlays" ${settings.panicHideOverlays !== false ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
                <div class="row" data-i18n-title="uiStyle">
                    <label data-i18n="uiStyle">UI Style</label>
                    <div style="display:flex; align-items:center; gap:6px; width:186px;">
                        <div class="seg-control" id="segUiPreset" style="flex:1;">
                            <button type="button" class="seg-btn ${settings.uiPreset!=="advanced"?"active":""}" data-uipreset="basic" data-i18n="uiBasic" style="font-size:10.5px;">Basic</button>
                            <button type="button" class="seg-btn ${settings.uiPreset==="advanced"?"active":""}" data-uipreset="advanced" data-i18n="uiAdvanced" style="font-size:10.5px;">Advanced</button>
                        </div>
                        <button type="button" id="btnAdvUi" class="gear-btn ${settings.uiPreset==="advanced"?"active":""}" data-i18n-title="advGear" title="Advanced UI Settings" aria-label="Advanced UI Settings"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1 1.42 1H21a2 2 0 1 1 0 4h-.09c-.65 0-1.16.4-1.51 1z"/></svg></button>
                    </div>
                </div>
                <div class="row" data-i18n-title="menuAnim">
                    <label data-i18n="menuAnim">Menu Animations</label>
                    <div class="seg-control" id="segMenuAnim" style="width:186px;">
                        <button type="button" class="seg-btn ${settings.menuAnimationLevel!=="medium"&&settings.menuAnimationLevel!=="high"?"active":""}" data-animlvl="low" data-i18n="animLow" style="font-size:10.5px;">Low</button>
                        <button type="button" class="seg-btn ${settings.menuAnimationLevel==="medium"?"active":""}" data-animlvl="medium" data-i18n="animMedium" style="font-size:10.5px;">Medium</button>
                        <button type="button" class="seg-btn ${settings.menuAnimationLevel==="high"?"active":""}" data-animlvl="high" data-i18n="animHigh" style="font-size:10.5px;">High</button>
                    </div>
                </div>
                <div class="row" data-i18n-title="anchor">
                    <label data-i18n="screenAnchor">Screen Anchor</label>
                    <select id="selMenuPos" style="width:150px;">
                        <option value="custom" data-i18n="anchCustom">Custom (Draggable)</option>
                        <option value="top-left" data-i18n="anchTL">Top Left</option>
                        <option value="top-right" data-i18n="anchTR">Top Right</option>
                        <option value="bottom-left" data-i18n="anchBL">Bottom Left</option>
                        <option value="bottom-right" data-i18n="anchBR">Bottom Right</option>
                    </select>
                </div>
                <div class="row" data-i18n-title="opacity">
                    <label data-i18n="glassOpacity">Glass Opacity</label>
                    <div class="slider-group">
                        <input type="range" id="inpMenuOp" min="0.2" max="1" step="0.02" value="${settings.menuOpacity}">
                        <span id="lblMenuOp" style="width:40px; text-align:right;">${Math.round(settings.menuOpacity*100)}%</span>
                    </div>
                </div>
                <div class="row" data-i18n-title="theme">
                    <label data-i18n="themePresets">Theme Presets</label>
                    <div style="display:flex; gap:8px;">
                        <button id="btnThemeDark" class="btn-action-secondary" data-i18n="dark" style="width:auto; padding:0 12px; height:28px;">Dark</button>
                        <button id="btnThemeLight" class="btn-action-secondary" data-i18n="light" style="width:auto; padding:0 12px; height:28px;">Light</button>
                    </div>
                </div>
                <div class="row" id="rowFakeTitle" data-i18n-title="fakeTitle">
                    <label data-i18n="fakeTitle">Fake Title (Visual Only)</label>
                    <select id="selFakeTitle" style="width:150px;">
                        <option value="off" data-i18n="optOff" ${settings.fakeTitle==="off"?"selected":""}>Off</option>
                        <option value="GM" ${settings.fakeTitle==="GM"?"selected":""}>GM</option>
                        <option value="IM" ${settings.fakeTitle==="IM"?"selected":""}>IM</option>
                        <option value="FM" ${settings.fakeTitle==="FM"?"selected":""}>FM</option>
                        <option value="NM" ${settings.fakeTitle==="NM"?"selected":""}>NM</option>
                        <option value="CM" ${settings.fakeTitle==="CM"?"selected":""}>CM</option>
                        <option value="WGM" ${settings.fakeTitle==="WGM"?"selected":""}>WGM</option>
                        <option value="WIM" ${settings.fakeTitle==="WIM"?"selected":""}>WIM</option>
                    </select>
                </div>
                <div class="row" id="rowFakeBadge" data-i18n-title="fakeBadge">
                    <label data-i18n="fakeBadge">Fake Badge (Visual Only)</label>
                    <select id="selFakeBadge" style="width:150px;">
                        <option value="off" data-i18n="optOff" ${settings.fakeMembership==="off"?"selected":""}>Off</option>
                        <option value="diamond" data-i18n="badgeDiamond" ${settings.fakeMembership==="diamond"?"selected":""}>Diamond</option>
                        <option value="platinum" data-i18n="badgePlatinum" ${settings.fakeMembership==="platinum"?"selected":""}>Platinum</option>
                        <option value="gold" data-i18n="badgeGold" ${settings.fakeMembership==="gold"?"selected":""}>Gold</option>
                        <option value="patron" data-i18n="badgePatron" ${settings.fakeMembership==="patron"?"selected":""}>Lichess Patron</option>
                    </select>
                </div>
                <div class="row" id="rowStreamerName" data-i18n-title="fakeName">
                    <label data-i18n="fakeName">Fake Name (Visual Only)</label>
                    <input type="text" id="inpStreamerName" maxlength="32" data-i18n-ph="fakeNamePh" placeholder="Keep real name..." value="${escapeHtml(settings.streamerFakeName || "")}" style="min-width:0; width:136px; max-width:50%; flex:0 1 136px; font-size:11px; height:26px;">
                </div>
                <div class="row" id="rowStreamerCountry" data-i18n-title="fakeFlag">
                    <label data-i18n="fakeFlag">Fake Flag (Visual Only)</label>
                    <select id="selStreamerCountry" style="min-width:0; width:136px; max-width:50%; flex:0 1 136px; font-size:11.5px;">
                        ${STREAMER_COUNTRIES.map(c => `<option value="${escapeHtml(c.code)}" ${(settings.streamerFakeCountry||"off")===c.code?"selected":""}>${escapeHtml(c.label)}</option>`).join("")}
                    </select>
                </div>
                <div class="row" id="rowStreamerAvatar" data-i18n-title="fakeAvatar" title="Replaces your displayed Chess.com avatar locally (HTTPS image URL or uploaded image/GIF; visual only).">
                    <label data-i18n="cmFakeAvatar">Fake Avatar (Visual Only)</label>
                    <div style="display:flex; align-items:center; gap:4px; min-width:0; max-width:56%; flex:0 1 178px;">
                        <input type="text" id="inpStreamerAvatar" maxlength="360000" placeholder="https://... or upload" value="${escapeHtml(settings.streamerFakeAvatar || "")}" style="min-width:0; flex:1 1 auto; font-size:11px; height:26px;">
                        <button type="button" id="btnStreamerAvatarUpload" class="btn-action-secondary" style="width:auto; height:26px; padding:0 7px; font-size:10.5px; flex-shrink:0;" title="Upload image or GIF">Up</button>
                        <button type="button" id="btnStreamerAvatarClear" class="btn-action-secondary" style="display:${settings.streamerFakeAvatar ? "inline-flex" : "none"}; width:24px; height:26px; padding:0; font-size:12px; flex-shrink:0; color:#f85149 !important;" title="Clear fake avatar">×</button>
                        <input type="file" id="inpStreamerAvatarFile" accept="image/png,image/jpeg,image/gif,image/webp" style="position:fixed; left:-9999px; top:-9999px; width:1px; height:1px; opacity:0; pointer-events:none;">
                    </div>
                </div>
                <div class="row" id="rowUiDesign">
                    <label data-i18n="cmUiDesign">UI Design</label>
                    <div class="seg-control seg-compact" id="segUiDesign" style="width:136px; flex:0 0 auto;">
                        <button type="button" class="seg-btn ${settings.uiDesign!=="new"?"active":""}" data-uidesign="old" style="font-size:10.5px;">Old</button>
                        <button type="button" class="seg-btn ${settings.uiDesign==="new"?"active":""}" data-uidesign="new" style="font-size:10.5px;">New</button>
                    </div>
                </div>
            </div>

            <button id="btnReset" class="btn-action-secondary" data-i18n-title="reset" data-i18n="resetSettings" style="margin-top:auto; color:#f85149 !important; border-color:rgba(248,81,73,0.3) !important;">Reset Settings</button>
            </div>
        </div>
    </div>
</div>

<!-- Config Preview Studio Modal -->
<div id="configPreviewModalOv" class="modal-overlay" style="z-index:10006;">
    <div id="configPreviewModal" class="modal-window"></div>
</div>

<!-- Selective Config Sections Modal (Export & Import) -->
<div id="configSectionsModalOv" class="modal-overlay" style="z-index:10008;">
    <div id="configSectionsModal" class="modal-window"></div>
</div>

<!-- Advanced UI Customization Modal -->
<div id="advUiModalOv" class="modal-overlay">
    <div id="advUiModal" class="modal-window">
        <div class="modal-header">
            <h3 data-i18n="advUiTitle">Advanced UI Customization</h3>
            <button id="advUiModalClose" class="modal-close-btn">×</button>
        </div>
        <div class="modal-body">
            <div class="sect" style="border:none; padding:0;" data-card="advSkins" data-collapsed="${folded("advSkins") ? "true" : "false"}">
                <div class="sect-title is-collapsible" data-cardfold-hdr="advSkins"><span style="display:inline-flex; align-items:center; gap:5px;">${cardFoldBtn("advSkins")}<span data-i18n="advSkins">Quick Style Skins</span></span></div>
                <div class="skin-row">
                    <button type="button" class="skin-btn" data-skin="cyber" style="background:linear-gradient(135deg,#0d1b2a,#1b4965);">Cyber</button>
                    <button type="button" class="skin-btn" data-skin="emerald" style="background:linear-gradient(135deg,#0f2419,#1b6b3a);">Emerald</button>
                    <button type="button" class="skin-btn" data-skin="violet" style="background:linear-gradient(135deg,#1d1433,#6246ea);">Violet</button>
                    <button type="button" class="skin-btn" data-skin="ember" style="background:linear-gradient(135deg,#2b1410,#c2410c);">Ember</button>
                    <button type="button" class="skin-btn" data-skin="frost" style="background:linear-gradient(135deg,#e2e8f0,#3b82f6); color:#0f172a;">Frost</button>
                </div>
            </div>

            <div class="sect" data-card="advSurface" data-collapsed="${folded("advSurface") ? "true" : "false"}">
                <div class="sect-title is-collapsible" data-cardfold-hdr="advSurface"><span style="display:inline-flex; align-items:center; gap:5px;">${cardFoldBtn("advSurface")}<span data-i18n="advSurface">Surface &amp; Cards</span></span></div>
                <div class="row">
                    <label data-i18n="advAccent">Accent Color</label>
                    <div style="display:flex; align-items:center; gap:6px;">
                        <input type="color" id="advAccentColor" value="${settings.advAccentColor || "#58a6ff"}" style="width:36px; padding:1px; cursor:pointer;">
                        <input type="text" id="advAccentHex" value="${settings.advAccentColor || "#58a6ff"}" style="width:78px; font-family:monospace; text-align:center;">
                    </div>
                </div>
                <div class="row">
                    <label data-i18n="advCardStyle">Card Style</label>
                    <select id="advCardStyle" style="width:146px;">
                        <option value="glass" data-i18n="advCardGlass">Frosted Glass</option>
                        <option value="elevated" data-i18n="advCardElev">Elevated Depth</option>
                        <option value="outlined" data-i18n="advCardLine">Crisp Hairline</option>
                        <option value="neon" data-i18n="advCardNeon">Neon Edge</option>
                    </select>
                </div>
                <label class="switch-row">
                    <span data-i18n="advGradient">Ambient Mesh Gradient</span>
                    <input type="checkbox" id="advGradientBg" ${settings.advGradientBg !== false ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
                <div class="row">
                    <label data-i18n="advRadius">Corner Radius</label>
                    <div class="slider-group">
                        <input type="range" id="advRadius" min="6" max="22" step="1" value="${settings.advRadius ?? 14}">
                        <span id="lblAdvRadius" style="width:34px; text-align:right; font-family:monospace;">${settings.advRadius ?? 14}px</span>
                    </div>
                </div>
                <div class="row">
                    <label data-i18n="advBlur">Backdrop Blur</label>
                    <div class="slider-group">
                        <input type="range" id="advBlur" min="0" max="32" step="1" value="${settings.advBlur ?? 22}">
                        <span id="lblAdvBlur" style="width:34px; text-align:right; font-family:monospace;">${settings.advBlur ?? 22}px</span>
                    </div>
                </div>
                <div class="row">
                    <label data-i18n="advGlow">Accent Glow</label>
                    <div class="slider-group">
                        <input type="range" id="advGlow" min="0" max="100" step="5" value="${settings.advGlow ?? 55}">
                        <span id="lblAdvGlow" style="width:34px; text-align:right; font-family:monospace;">${settings.advGlow ?? 55}%</span>
                    </div>
                </div>
            </div>

            <div class="sect" data-card="advLayout" data-collapsed="${folded("advLayout") ? "true" : "false"}">
                <div class="sect-title is-collapsible" data-cardfold-hdr="advLayout"><span style="display:inline-flex; align-items:center; gap:5px;">${cardFoldBtn("advLayout")}<span data-i18n="advTypography">Layout &amp; Typography</span></span></div>
                <div class="row">
                    <label data-i18n="advDensity">Row Density</label>
                    <select id="advDensity" style="width:146px;">
                        <option value="ultra" data-i18n="advDensUltra">Very Compact</option>
                        <option value="compact" data-i18n="advDensCompact">Compact</option>
                        <option value="normal" data-i18n="advDensNormal">Normal</option>
                        <option value="spacious" data-i18n="advDensSpacious">Spacious</option>
                    </select>
                </div>
                <div class="row">
                    <label data-i18n="advFontScale">Text Scale</label>
                    <div class="slider-group">
                        <input type="range" id="advFontScale" min="90" max="115" step="5" value="${settings.advFontScale ?? 100}">
                        <span id="lblAdvFontScale" style="width:38px; text-align:right; font-family:monospace;">${settings.advFontScale ?? 100}%</span>
                    </div>
                </div>
                <div class="row">
                    <label data-i18n="advHeaderStyle">Header Style</label>
                    <select id="advHeaderStyle" style="width:146px;">
                        <option value="gradient" data-i18n="advHdrGrad">Gradient</option>
                        <option value="minimal" data-i18n="advHdrMin">Minimal</option>
                        <option value="accentBar" data-i18n="advHdrBar">Accent Strip</option>
                    </select>
                </div>
                <div class="row">
                    <label data-i18n="advScorePill">Score Pill Style</label>
                    <select id="advScorePillStyle" style="width:146px;">
                        <option value="tinted" data-i18n="advPillTint">Tinted Glow</option>
                        <option value="solid" data-i18n="advPillSolid">Solid Accent</option>
                        <option value="outline" data-i18n="advPillOut">Outlined</option>
                    </select>
                </div>
                <label class="switch-row">
                    <span data-i18n="advAnimations">Smooth Micro-Animations</span>
                    <input type="checkbox" id="advAnimations" ${settings.advAnimations !== false ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
            </div>

            <div class="sect">
                <button type="button" id="btnAdvReset" class="btn-action-secondary" data-i18n="advReset">Reset Advanced Style</button>
            </div>
        </div>
    </div>
</div>

<!-- Local Engines Modal -->
<div id="localModalOv" class="modal-overlay">
    <div id="localModal" class="modal-window">
        <div class="modal-header">
            <h3 data-i18n="localEngines">Local Engines</h3>
            <button id="localModalClose" class="modal-close-btn">×</button>
        </div>
        <div class="modal-body">
            <div class="sect" style="border:none; padding:0;" data-i18n-title="modelSel">
                <div class="sect-title" style="display:flex; justify-content:space-between; align-items:center;">
                    <span data-i18n="activeModel">Active Engine Model</span>
                    <span id="activeModelBadge" class="status-badge uninstalled">Ready</span>
                </div>
                <select id="localModelSel" style="width:100%; height:34px; font-size:12px; font-weight:600; padding:4px 8px; border-radius:6px;">
                    ${initModels.map(e => `<option value="${e.id}"${initSelModel===e.id?" selected":""}>${e.label}</option>`).join("")}
                </select>
                <div class="row" id="rowLocalPerfPreset" data-i18n-title="perfPreset" style="margin-top:6px;">
                    <label data-i18n="perfPreset">Performance Preset</label>
                    <select id="selLocalPerfPreset" style="width:185px; font-size:12px; font-weight:600;">
                        <option value="low" data-i18n="perfLow" ${(settings.localPerfPreset||"standard")==="low"?"selected":""}>Low (Max Depth 15)</option>
                        <option value="standard" data-i18n="perfStandard" ${(settings.localPerfPreset||"standard")==="standard"?"selected":""}>Standard (Default)</option>
                        <option value="high" data-i18n="perfHigh" ${(settings.localPerfPreset||"standard")==="high"?"selected":""}>High (Unrestricted)</option>
                        <option value="custom" data-i18n="perfCustom" ${(settings.localPerfPreset||"standard")==="custom"?"selected":""}>Custom</option>
                    </select>
                </div>
                <div id="lblPerfPresetDesc" style="font-size:11px; color:var(--bot-t-sec); text-align:right; line-height:1.3;"></div>
            </div>

            <div class="sect" style="background:var(--bot-card-bg); border:1px solid var(--bot-card-b); border-radius:8px; padding:12px; gap:8px;">
                <div class="sect-title" style="display:flex; justify-content:space-between; align-items:center;">
                    <span data-i18n="storageInv">Local Storage Inventory</span>
                    <span data-i18n="idbCacheLbl" style="font-size:11px; color:var(--bot-t-sec);">IndexedDB Cache</span>
                </div>

                <div id="localAssetInventory" style="display:flex; flex-direction:column; gap:6px; font-size:11.5px;">
                    <div class="local-asset-row">
                        <span style="color:var(--bot-t); font-weight:500;" data-i18n="runnerScript">Runner Script (JS)</span>
                        <span id="assetStatusJs" class="local-asset-val">Checking...</span>
                    </div>
                    <div id="rowAssetWasm" class="local-asset-row">
                        <span style="color:var(--bot-t); font-weight:500;" data-i18n="neuralWeights">Neural Weights (WASM / NNUE)</span>
                        <span id="assetStatusWasm" class="local-asset-val">Checking...</span>
                    </div>
                </div>

                <div id="progressContainer">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                        <span id="progressPhaseLabel" style="font-size:11.5px; font-weight:600; color:var(--bot-accent-blue);">Ready</span>
                        <span id="progressDetailLabel" style="font-size:11px; font-family:monospace; color:var(--bot-t-sec);">0%</span>
                    </div>
                    <div class="progress-track">
                        <div class="progress-fill" id="localProgressFill"></div>
                    </div>
                </div>

                <div class="local-btn-row">
                    <button id="btnLocalInstall" class="btn-action-primary" data-i18n="installLaunch" style="flex:1.4 1 120px; height:32px; font-weight:600;">Install / Launch</button>
                    <button id="btnLocalReinstall" class="btn-action-secondary" data-i18n="redownload" style="flex:1 1 92px; height:32px;">Re-download</button>
                    <button id="btnLocalUninstall" class="btn-action-secondary" data-i18n="clearCache" style="flex:1 1 92px; height:32px; color:#f85149 !important; border-color:rgba(248,81,73,0.3) !important;">Clear Cache</button>
                </div>
                <div id="rowSharedFolderSection" style="border-top:1px solid var(--bot-b); margin-top:4px; padding-top:8px; display:flex; flex-direction:column; gap:6px;">
                    <div class="sect-title" data-i18n="sharedFolderTitle">Shared Folder (Firefox Containers)</div>
                    <div class="row" data-i18n-title="localServerUrl">
                        <label style="font-size:11.5px;" data-i18n="localServerLbl">Local Folder URL</label>
                        <input type="text" id="inpLocalServerUrl" class="local-srv-inp" placeholder="http://127.0.0.1:8765" value="${escapeHtml(settings.localServerUrl || "")}" style="width:180px; font-family:monospace; font-size:11px;">
                    </div>
                    <label class="switch-row" data-i18n-title="localServerDirect">
                        <span style="font-size:11.5px;" data-i18n="localServerDirectLbl">Stream Direct (Zero Container Disk Copy)</span>
                        <input type="checkbox" id="chkLocalServerDirect" ${settings.localServerDirect !== false ? "checked" : ""}>
                        <span class="switch-pill"></span>
                    </label>
                    <div style="display:flex; gap:6px;">
                        <button type="button" id="btnLocalExportFile" class="btn-action-secondary" style="flex:1; height:26px; font-size:11px;" data-i18n="localExportBtn">Save Model File</button>
                        <button type="button" id="btnLocalImportFile" class="btn-action-secondary" style="flex:1; height:26px; font-size:11px;" data-i18n="localImportBtn">Load File</button>
                        <input type="file" id="inpLocalImportFile" accept=".onnx,.wasm,.js,.nnue" style="position:fixed; left:-9999px; top:-9999px; width:1px; height:1px; opacity:0; pointer-events:none;">
                    </div>
                    <div id="lblSharedServerHint" style="font-size:10px; color:var(--bot-t-sec); line-height:1.3;" data-i18n="sharedFolderHint">Firefox isolates IndexedDB per container &amp; blocks file://. Put your .onnx/.wasm in one folder, run "python -m http.server 8765" there, and enter http://127.0.0.1:8765 above.</div>
                </div>
            </div>

            <div class="sect">
                <div class="sect-title" id="lblLocalParamsTitle" data-i18n="uciParams">UCI Parameters &amp; Strength</div>
                <div id="localStrengthBanner" style="display:none; font-size:11px; color:#58a6ff; background:rgba(88,166,255,0.1); border:1px solid rgba(88,166,255,0.28); border-radius:6px; padding:5px 8px;"></div>
                <div class="row" id="rowHash" data-i18n-title="hash">
                    <label data-i18n="hashMem">Hash Memory (MB)</label>
                    <input type="number" id="localHashMB" min="1" max="2048" value="${settings.localHashMB}">
                </div>
                <div class="row" id="rowMoveOverhead" data-i18n-title="overhead">
                    <label data-i18n="moveOverhead">Move Overhead (ms)</label>
                    <input type="number" id="localMoveOverhead" min="0" max="5000" value="${settings.localMoveOverhead}">
                </div>
                <div class="row" id="rowSlowMover" title="Scales time allocation (10–1000, default 100)">
                    <label>Slow Mover</label>
                    <input type="number" id="localSlowMover" min="10" max="1000" value="${settings.localSlowMover ?? 100}">
                </div>
                <div class="row" id="rowContempt" title="Draw avoidance bias (-100 to 100, default 24)">
                    <label>Contempt</label>
                    <input type="number" id="localContempt" min="-100" max="100" value="${settings.localContempt ?? 24}">
                </div>
                <div id="rowSkillLevel" style="display:flex; flex-direction:column; gap:4px;" data-i18n-title="skill">
                    <div class="row">
                        <label data-i18n="skillLevel">Skill Level (0–20)</label>
                        <input type="number" id="localSkillLevel" min="0" max="20" value="${settings.localSkillLevel}">
                    </div>
                    <input type="range" id="localSkillLevelRange" min="0" max="20" step="1" value="${settings.localSkillLevel}">
                </div>
                <div id="rowLimitStrength" style="display:flex; flex-direction:column; gap:6px;" data-i18n-title="limitStr">
                    <label class="switch-row">
                        <span data-i18n="eloCap">Elo Cap Limiter</span>
                        <input type="checkbox" id="localLimitStrength" ${settings.localLimitStrength ? "checked" : ""}>
                        <span class="switch-pill"></span>
                    </label>
                    <div class="row" id="localEloRow" style="${settings.localLimitStrength ? "display:flex;" : "display:none;"}">
                        <label data-i18n="targetElo">Target Elo</label>
                        <input type="number" id="localElo" min="1320" max="3190" value="${settings.localElo}">
                    </div>
                </div>
                <div class="row" id="rowMinThink" data-i18n-title="minThink">
                    <label data-i18n="minMoveTime">Min Move Time (ms)</label>
                    <input type="number" id="localMinThinkingTime" min="0" max="5000" value="${settings.localMinThinkTime}">
                </div>
                <div id="rowMaiaElo" style="display:none; flex-direction:column; gap:4px;" data-i18n-title="maiaElo">
                    <div class="row">
                        <label data-i18n="targetRating">Target Rating (600–2600)</label>
                        <input type="number" id="localMaiaElo" min="600" max="2600" step="50" value="${settings.localMaiaElo}">
                    </div>
                    <input type="range" id="localMaiaEloRange" min="600" max="2600" step="50" value="${settings.localMaiaElo}">
                </div>
                <div class="row" id="rowMaiaTemp" style="display:none;" data-i18n-title="maiaTemp">
                    <label data-i18n="moveVariety">Move Variety (Temp)</label>
                    <div class="slider-group">
                        <input type="range" id="localMaiaTemp" min="0" max="1.5" step="0.1" value="${settings.localMaiaTemp}">
                        <span id="localMaiaTempLbl" style="width:32px; text-align:right; font-family:monospace;">${Number(settings.localMaiaTemp || 0).toFixed(1)}</span>
                    </div>
                </div>
                <div class="row" id="rowMaiaTopP" style="display:none;" data-i18n-title="maiaTopP">
                    <label data-i18n="nucleusSamp">Nucleus Sampling (Top-p)</label>
                    <div class="slider-group">
                        <input type="range" id="localMaiaTopP" min="0.1" max="1.0" step="0.05" value="${settings.localMaiaTopP}">
                        <span id="localMaiaTopPLbl" style="width:32px; text-align:right; font-family:monospace;">${Number(settings.localMaiaTopP ?? 0.95).toFixed(2)}</span>
                    </div>
                </div>
                <label class="switch-row" id="rowHmTacticalGuard" style="display:none;" title="1-ply safety net over raw Hivemind policy: takes immediate mate-in-1, avoids hanging heavy pieces / enemy drop-mate feeds, and feeds trusted partner mates.">
                    <span>Tactical &amp; Teammate Guard</span>
                    <input type="checkbox" id="localHmTacticalGuard" ${settings.localHmTacticalGuard !== false ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
                <div class="row" id="rowHmSitThresh" style="display:none;" title="Probability ratio threshold for recommending/executing HM-SIT when your team leads on clock. Lower = wait more, Higher = play faster.">
                    <label>Sit / Wait Sensitivity</label>
                    <div class="slider-group">
                        <input type="range" id="localHmSitThresh" min="0.15" max="0.90" step="0.05" value="${settings.localHmSitThresh ?? 0.50}">
                        <span id="localHmSitThreshLbl" style="width:36px; text-align:right; font-family:monospace;">${Math.round((settings.localHmSitThresh ?? 0.50) * 100)}%</span>
                    </div>
                </div>
                <div class="row" id="rowHmTemp" style="display:none;" title="Sampling temperature for Hivemind moves (0.0 = greedy best policy move).">
                    <label>Move Variety (Temp)</label>
                    <div class="slider-group">
                        <input type="range" id="localHmTemp" min="0" max="1.0" step="0.05" value="${settings.localHmTemp ?? 0.0}">
                        <span id="localHmTempLbl" style="width:36px; text-align:right; font-family:monospace;">${Number(settings.localHmTemp || 0).toFixed(2)}</span>
                    </div>
                </div>
                <div id="rowHmNote" style="display:none; font-size:10.5px; color:#d29922; line-height:1.3; padding:4px 6px; border-radius:6px; background:rgba(210,153,34,0.1); border:1px solid rgba(210,153,34,0.28);">
                    Raw 1-node ONNX policy (no tree search) — weaker tactically than Fairy-Stockfish. Best used for clock/wait advice or with Tactical Guard enabled.
                </div>
                <div id="rowFowDifficulty" style="display:none; flex-direction:column; gap:4px;" title="Obscuro strength/difficulty (0–100). Active when Time Budget is 0 ms.">
                    <div class="row">
                        <label>Difficulty (0–100)</label>
                        <input type="number" id="localFowDifficulty" min="0" max="100" value="${settings.localFowDifficulty ?? 100}">
                    </div>
                    <input type="range" id="localFowDifficultyRange" min="0" max="100" step="1" value="${settings.localFowDifficulty ?? 100}">
                </div>
                <div class="row" id="rowFowTimeMs" style="display:none;" title="Per-move Obscuro CFR/SF time budget in ms (0 = Smart Adaptive 0.5s–4.2s scaled by belief size |P|).">
                    <label>Time Budget (ms, 0=Auto)</label>
                    <input type="number" id="localFowTimeMs" min="0" max="30000" step="500" value="${settings.localFowTimeMs ?? 0}">
                </div>
                <div class="row" id="rowFowWorlds" style="display:none;" title="Belief-state particle/world count (4–64). Higher is stronger but slower on single-threaded WASM.">
                    <label>Belief Worlds (4–64)</label>
                    <input type="number" id="localFowWorlds" min="4" max="64" value="${settings.localFowWorlds ?? 48}">
                </div>
                <div class="row" id="rowFowMaxRounds" style="display:none;" title="Max Obscuro equilibrium refinement rounds (5–100).">
                    <label>Max Rounds (5–100)</label>
                    <input type="number" id="localFowMaxRounds" min="5" max="100" value="${settings.localFowMaxRounds ?? 100}">
                </div>
                <div class="row" id="rowFowSfDepth" style="display:none;" title="Stockfish MultiPV leaf evaluation depth (1–8). Used when Time Budget is 0 ms.">
                    <label>Stockfish Leaf Depth (1–8)</label>
                    <input type="number" id="localFowSfDepth" min="1" max="8" value="${settings.localFowSfDepth ?? 4}">
                </div>
                <div id="rowFowNote" style="display:none; font-size:10.5px; color:#58a6ff; line-height:1.3; padding:4px 6px; border-radius:6px; background:rgba(88,166,255,0.1); border:1px solid rgba(88,166,255,0.28);">
                    Fetches opowell/obscuro-chess + obscuro-ai directly in browser IndexedDB (zero local install) and uses cached single-threaded Stockfish as a sibling worker.
                </div>
                <label class="switch-row" id="rowWDLHidden" style="display:none;">
                    <span>WDL Output (Win/Draw/Loss)</span>
                    <input type="checkbox" id="localShowWDL" ${settings.localShowWDL ? "checked" : ""}>
                    <span class="switch-pill"></span>
                </label>
            </div>
        </div>
    </div>
</div>
`;
}

Object.assign(exports, { renderStyles, buildPanelHtml });
