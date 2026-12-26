const { RT } = require("../core/runtime.js");
const { state: defaultState, settings: defaultSettings } = require("../core/state.js");
const { isPuzzlePage: defaultIsPuzzlePage } = require("../core/config.js");
const { lsGet, getSiteKey: defaultGetSiteKey, gmSave: defaultGmSave } = require("../core/storage.js");

function isSyntheticResizeEvent(ev) {
    return Boolean(!ev || ev._sfSim || ev.isTrusted === false || RT.syntheticActive);
}

const PANEL_RESIZE_CONFIG = Object.freeze({
    minWidth: 320,
    maxWidth: Infinity,
    minHeight: 300,
    maxHeight: Infinity,
    defaultWidth: 438,
    maxDefaultHeight: 780,
    defaultHeightViewportRatio: 0.78,
    viewportMargin: 8,
    keyboardStep: 12,
    keyboardShiftStep: 40,
    narrowLayoutWidth: 480
});

const PANEL_RESIZE_DIRECTIONS = Object.freeze(["n", "e", "s", "w"]);

const PANEL_RESIZE_FALLBACK_LABELS = Object.freeze({
    group: "Resize panel",
    n: "Resize panel from top edge",
    e: "Resize panel from right edge",
    s: "Resize panel from bottom edge",
    w: "Resize panel from left edge"
});

const DEFAULT_WIDTH_BY_PROFILE = Object.freeze({
    single: 390,
    double: 560,
    tabs: 390,
    puzzle: PANEL_RESIZE_CONFIG.defaultWidth,
    new: 860
});

const DOCKED_POSITIONS = new Set(["top-left", "top-right", "bottom-left", "bottom-right"]);
const MAX_ACCEPTED_STORED_PX = 10000;
const TRANSIENT_ANIM_CLASSES = Object.freeze(["sf-startup-anim", "sf-panel-expand", "sf-hud-pop", "sf-preview-pop"]);

function hasTransientAnim(panel) {
    if (!panel?.classList) return false;
    return TRANSIENT_ANIM_CLASSES.some((c) => panel.classList.contains(c));
}

function clearTransientAnim(panel) {
    if (!panel) return;
    if (panel.classList) {
        for (const c of TRANSIENT_ANIM_CLASSES) panel.classList.remove(c);
    }
    if (panel.style) panel.style.transform = "none";
}

function clamp(value, min, max) {
    if (!Number.isFinite(value)) return min;
    if (min > max) return min;
    return Math.max(min, Math.min(max, value));
}

function getViewportRect(vpOverride = null, winObj = null) {
    if (vpOverride && typeof vpOverride === "object") {
        const w = Number(vpOverride.width);
        const h = Number(vpOverride.height);
        const l = Number(vpOverride.left ?? 0);
        const t = Number(vpOverride.top ?? 0);
        if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0 && Number.isFinite(l) && Number.isFinite(t)) {
            return { left: l, top: t, width: w, height: h };
        }
    }
    const wObj = winObj || (typeof window !== "undefined" ? window : null);
    const vv = wObj?.visualViewport || null;
    const docEl = wObj?.document?.documentElement || (typeof document !== "undefined" ? document.documentElement : null);
    const vvScale = Number(vv?.scale);
    const isPinchZoomed = Number.isFinite(vvScale) && Math.abs(vvScale - 1) > 0.05;
    const layoutW = Number(docEl?.clientWidth || wObj?.innerWidth || 0);
    const layoutH = Number(docEl?.clientHeight || wObj?.innerHeight || 0);
    // position: fixed anchors against the layout viewport (excluding scrollbars differently than visualViewport).
    const rawW = (isPinchZoomed || layoutW > 0) ? layoutW : Number(vv?.width || layoutW);
    const rawH = (isPinchZoomed || layoutH > 0) ? layoutH : Number(vv?.height || layoutH);
    return {
        left: 0,
        top: 0,
        width: (Number.isFinite(rawW) && rawW > 0) ? rawW : 1024,
        height: (Number.isFinite(rawH) && rawH > 0) ? rawH : 768
    };
}

function getEffectiveLimits(viewport = null, opts = {}) {
    const vp = getViewportRect(viewport);
    const cfg = PANEL_RESIZE_CONFIG;
    const rawMinW = (Number.isFinite(opts.minWidth) && opts.minWidth > 0) ? opts.minWidth : cfg.minWidth;
    const rawMaxW = (Number.isFinite(opts.maxWidth) && opts.maxWidth > 0) ? opts.maxWidth : cfg.maxWidth;
    const rawMinH = (Number.isFinite(opts.minHeight) && opts.minHeight > 0) ? opts.minHeight : cfg.minHeight;
    const rawMaxH = (Number.isFinite(opts.maxHeight) && opts.maxHeight > 0) ? opts.maxHeight : cfg.maxHeight;

    const margin = Math.min(
        cfg.viewportMargin,
        Math.max(0, vp.width / 2),
        Math.max(0, vp.height / 2)
    );
    const availableWidth = Math.max(1, Math.floor(vp.width - margin * 2));
    const availableHeight = Math.max(1, Math.floor(vp.height - margin * 2));
    const maxWidth = Math.min(rawMaxW, availableWidth);
    const maxHeight = Math.min(rawMaxH, availableHeight);
    const minWidth = Math.min(rawMinW, maxWidth);
    const minHeight = Math.min(rawMinH, maxHeight);

    return {
        viewport: vp,
        margin,
        availableWidth,
        availableHeight,
        maxWidth,
        maxHeight,
        minWidth,
        minHeight
    };
}

function normalizeStartRect(rect) {
    if (!rect || typeof rect !== "object") return null;
    const left = Number(rect.left);
    const top = Number(rect.top);
    let width = rect.width !== undefined ? Number(rect.width) : (Number(rect.right) - left);
    let height = rect.height !== undefined ? Number(rect.height) : (Number(rect.bottom) - top);
    if (!Number.isFinite(left) || !Number.isFinite(top) || !Number.isFinite(width) || !Number.isFinite(height)) {
        return null;
    }
    if (width <= 0 || height <= 0) return null;
    const right = rect.right !== undefined && Number.isFinite(Number(rect.right)) ? Number(rect.right) : (left + width);
    const bottom = rect.bottom !== undefined && Number.isFinite(Number(rect.bottom)) ? Number(rect.bottom) : (top + height);
    width = right - left;
    height = bottom - top;
    if (width <= 0 || height <= 0) return null;
    return { left, top, width, height, right, bottom };
}

function computePanelResizeRect(start, pointerStart, pointerNow, direction, viewport, limitOpts = {}) {
    if (!PANEL_RESIZE_DIRECTIONS.includes(direction)) return null;
    const s = normalizeStartRect(start);
    if (!s) return null;
    if (!pointerStart || !pointerNow) return null;
    const psx = Number(pointerStart.x);
    const psy = Number(pointerStart.y);
    const pnx = Number(pointerNow.x);
    const pny = Number(pointerNow.y);
    if (!Number.isFinite(psx) || !Number.isFinite(psy) || !Number.isFinite(pnx) || !Number.isFinite(pny)) {
        return null;
    }
    const { viewport: vp, margin, maxWidth, maxHeight, minWidth, minHeight } = getEffectiveLimits(viewport, limitOpts);

    const dx = pnx - psx;
    const dy = pny - psy;

    // Strictly single-axis side resizing: opposite edge and orthogonal axis never move.
    let left = Math.round(s.left);
    let top = Math.round(s.top);
    let width = Math.round(s.width);
    let height = Math.round(s.height);

    if (direction === "e") {
        const rightMin = s.left + minWidth;
        const rightMax = Math.max(rightMin, Math.min(s.left + maxWidth, vp.left + vp.width - margin));
        const nextRight = Math.round(clamp(s.right + dx, rightMin, rightMax));
        width = nextRight - left;
    } else if (direction === "w") {
        const leftMax = s.right - minWidth;
        const leftMin = Math.min(leftMax, Math.max(vp.left + margin, s.right - maxWidth));
        left = Math.round(clamp(s.left + dx, leftMin, leftMax));
        width = Math.round(s.right) - left;
    } else if (direction === "s") {
        const botMin = s.top + minHeight;
        const botMax = Math.max(botMin, Math.min(s.top + maxHeight, vp.top + vp.height - margin));
        const nextBot = Math.round(clamp(s.bottom + dy, botMin, botMax));
        height = nextBot - top;
    } else if (direction === "n") {
        const topMax = s.bottom - minHeight;
        const topMin = Math.min(topMax, Math.max(vp.top + margin, s.bottom - maxHeight));
        top = Math.round(clamp(s.top + dy, topMin, topMax));
        height = Math.round(s.bottom) - top;
    }

    return {
        left,
        top,
        width,
        height,
        right: left + width,
        bottom: top + height
    };
}

function computeKeyboardResizeRect(start, direction, key, shiftKey, viewport, limitOpts = {}) {
    if (!PANEL_RESIZE_DIRECTIONS.includes(direction)) return null;
    const west = direction.includes("w");
    const east = direction.includes("e");
    const north = direction.includes("n");
    const south = direction.includes("s");
    const step = shiftKey ? PANEL_RESIZE_CONFIG.keyboardShiftStep : PANEL_RESIZE_CONFIG.keyboardStep;

    let dx = 0;
    let dy = 0;
    if (key === "ArrowLeft" && (west || east)) dx = -step;
    else if (key === "ArrowRight" && (west || east)) dx = step;
    else if (key === "ArrowUp" && (north || south)) dy = -step;
    else if (key === "ArrowDown" && (north || south)) dy = step;
    else return null;

    return computePanelResizeRect(start, { x: 0, y: 0 }, { x: dx, y: dy }, direction, viewport, limitOpts);
}

function getProfileLimitOpts(viewport = null, profile = null) {
    const effVp = getViewportRect(viewport);
    const isDesktop = effVp.width > 640;
    return {
        // Keep desktop double-column min width above narrowLayoutWidth (480) so it never collapses into one column.
        minWidth: !isDesktop ? PANEL_RESIZE_CONFIG.minWidth : (profile === "new" ? 620 : (profile === "double" ? 500 : 390)),
        minHeight: (isDesktop && effVp.height >= 540) ? (profile === "new" ? 420 : 360) : PANEL_RESIZE_CONFIG.minHeight
    };
}

function clampPanelRectToViewport(rect, viewport = null, anchor = "top-left", limitOpts = {}) {
    const { viewport: vp, margin, maxWidth, maxHeight, minWidth, minHeight } = getEffectiveLimits(viewport, limitOpts);
    const rawW = Number(rect?.width);
    const rawH = Number(rect?.height);
    const width = clamp(Number.isFinite(rawW) && rawW > 0 ? rawW : PANEL_RESIZE_CONFIG.defaultWidth, minWidth, maxWidth);
    const height = clamp(Number.isFinite(rawH) && rawH > 0 ? rawH : getDefaultPanelDimensions("puzzle", vp).height, minHeight, maxHeight);

    const rawLeft = Number(rect?.left);
    const rawTop = Number(rect?.top);
    const rawRight = Number(rect?.right);
    const rawBottom = Number(rect?.bottom);

    let left;
    if (typeof anchor === "string" && anchor.includes("right") && Number.isFinite(rawRight)) {
        left = rawRight - width;
    } else if (Number.isFinite(rawLeft)) {
        left = rawLeft;
    } else if (Number.isFinite(rawRight)) {
        left = rawRight - width;
    } else {
        left = vp.left + margin;
    }

    let top;
    if (typeof anchor === "string" && anchor.includes("bottom") && Number.isFinite(rawBottom)) {
        top = rawBottom - height;
    } else if (Number.isFinite(rawTop)) {
        top = rawTop;
    } else if (Number.isFinite(rawBottom)) {
        top = rawBottom - height;
    } else {
        top = vp.top + margin;
    }

    left = clamp(left, vp.left + margin, vp.left + vp.width - margin - width);
    top = clamp(top, vp.top + margin, vp.top + vp.height - margin - height);

    return {
        left,
        top,
        width,
        height,
        right: left + width,
        bottom: top + height
    };
}

function parseStoredDimension(raw) {
    if (raw === null || raw === undefined || raw === "" || typeof raw === "boolean") return null;
    if (typeof raw === "number") {
        if (!Number.isFinite(raw) || raw <= 0 || raw > MAX_ACCEPTED_STORED_PX) return null;
        return Math.round(raw);
    }
    if (typeof raw === "string") {
        const s = raw.trim();
        if (!s || s.toLowerCase() === "auto") return null;
        const m = s.match(/^(\d+(?:\.\d+)?)\s*(?:px)?$/i);
        if (!m) return null;
        const n = Number(m[1]);
        if (!Number.isFinite(n) || n <= 0 || n > MAX_ACCEPTED_STORED_PX) return null;
        return Math.round(n);
    }
    return null;
}

function parseStoredOffset(raw) {
    if (raw === null || raw === undefined || raw === "" || typeof raw === "boolean") return null;
    if (typeof raw === "number") {
        if (!Number.isFinite(raw) || raw < 0 || raw > MAX_ACCEPTED_STORED_PX) return null;
        return Math.round(raw);
    }
    if (typeof raw === "string") {
        const s = raw.trim();
        if (!s || s.toLowerCase() === "auto") return null;
        const m = s.match(/^(\d+(?:\.\d+)?)\s*(?:px)?$/i);
        if (!m) return null;
        const n = Number(m[1]);
        if (!Number.isFinite(n) || n < 0 || n > MAX_ACCEPTED_STORED_PX) return null;
        return Math.round(n);
    }
    return null;
}

function getDefaultPanelDimensions(profile = "puzzle", viewport = null) {
    const vp = getViewportRect(viewport);
    const { minWidth, maxWidth, minHeight, maxHeight } = getEffectiveLimits(vp);
    const rawW = DEFAULT_WIDTH_BY_PROFILE[profile] ?? PANEL_RESIZE_CONFIG.defaultWidth;
    const rawH = Math.min(
        PANEL_RESIZE_CONFIG.maxDefaultHeight,
        Math.round(vp.height * PANEL_RESIZE_CONFIG.defaultHeightViewportRatio)
    );
    return {
        width: clamp(rawW, minWidth, maxWidth),
        height: clamp(rawH, minHeight, maxHeight)
    };
}

function defaultReadStorage(key) {
    let v;
    try {
        if (typeof GM_getValue === "function") v = GM_getValue(key);
    } catch (_) {}
    if (v === undefined || v === null || v === "") {
        v = lsGet(key, null);
    }
    return (v === undefined || v === null || v === "") ? null : v;
}

function translateLabel(key, fallback, tFn) {
    if (typeof tFn === "function") {
        try {
            const val = tFn(key);
            if (val && val !== key) return val;
        } catch (_) {}
    }
    try {
        const i18n = require("../i18n/index.js");
        if (typeof i18n?.t === "function") {
            const val = i18n.t(key);
            if (val && val !== key) return val;
        }
    } catch (_) {}
    return fallback;
}

function getActivePanelProfile(panel, layoutVal, puzzleCheckFn) {
    if (panel?.dataset?.design === "new") return "new";
    if (panel?.dataset?.mode === "puzzle") return "puzzle";
    if (panel?.dataset?.mode === "variant") return "single";
    if (panel?.dataset?.mode !== "game" && typeof puzzleCheckFn === "function" && puzzleCheckFn()) {
        return "puzzle";
    }
    if (layoutVal === "single" || layoutVal === "double" || layoutVal === "tabs") return layoutVal;
    return "double";
}

function resolveStoredPanelDimensions(profile, siteKey, viewport, readStorage = defaultReadStorage, limitOpts = {}) {
    const defaults = getDefaultPanelDimensions(profile, viewport);
    const { minWidth, maxWidth, minHeight, maxHeight } = getEffectiveLimits(viewport, limitOpts);
    const storedW = parseStoredDimension(readStorage(`bot_${siteKey}_panelW_${profile}`));
    const storedH = parseStoredDimension(readStorage(`bot_${siteKey}_panelH_${profile}`));
    return {
        width: clamp(storedW !== null ? storedW : defaults.width, minWidth, maxWidth),
        height: clamp(storedH !== null ? storedH : defaults.height, minHeight, maxHeight),
        usedStoredW: storedW !== null,
        usedStoredH: storedH !== null
    };
}

function resolveAnchoredRect(width, height, menuPosition, siteKey, viewport, readStorage = defaultReadStorage, limitOpts = {}) {
    const { viewport: vp, margin, maxWidth, maxHeight, minWidth, minHeight } = getEffectiveLimits(viewport, limitOpts);
    const w = clamp(width, minWidth, maxWidth);
    const h = clamp(height, minHeight, maxHeight);
    let left;
    let top;

    if (menuPosition === "custom") {
        const px = parseStoredOffset(readStorage(`bot_${siteKey}_pX`));
        const py = parseStoredOffset(readStorage(`bot_${siteKey}_pY`));
        left = px !== null ? px : (vp.left + vp.width - margin - w);
        top = py !== null ? py : (vp.top + margin);
    } else if (DOCKED_POSITIONS.has(menuPosition)) {
        const offX = parseStoredOffset(readStorage(`bot_${siteKey}_panelOffsetX_${menuPosition}`));
        const offY = parseStoredOffset(readStorage(`bot_${siteKey}_panelOffsetY_${menuPosition}`));
        const defOff = Math.round(margin);
        const effX = offX !== null ? offX : defOff;
        const effY = offY !== null ? offY : defOff;
        left = menuPosition.includes("right") ? ((vp.left + vp.width) - effX - w) : (vp.left + effX);
        top = menuPosition.includes("bottom") ? ((vp.top + vp.height) - effY - h) : (vp.top + effY);
    } else {
        left = (vp.left + vp.width) - margin - w;
        top = vp.top + margin;
    }

    return clampPanelRectToViewport({ left, top, width: w, height: h }, vp, DOCKED_POSITIONS.has(menuPosition) ? menuPosition : "top-left", limitOpts);
}

function applyRectToPanel(panel, rect, menuPosition, viewport, useLiveCoords = false, opts = {}) {
    if (!panel || !rect) return;
    const { viewport: vp, minWidth, maxWidth, minHeight, maxHeight } = getEffectiveLimits(viewport, opts?.limitOpts || {});
    const autoHeight = Boolean(opts?.autoHeight);
    const isMobilePortrait = vp.width <= 640 && vp.height > vp.width;
    const effMaxW = Math.max(1, Math.floor(maxWidth));
    const effMinW = Math.min(Math.round(minWidth), effMaxW);
    const effMaxH = Math.max(1, Math.floor(
        (autoHeight && isMobilePortrait)
            ? Math.min(maxHeight, Math.max(Math.min(minHeight, maxHeight), vp.height * 0.62))
            : maxHeight
    ));
    const effMinH = Math.min(Math.round(minHeight), effMaxH);
    const w = Math.round(clamp(rect.width, effMinW, effMaxW));
    const h = Math.round(clamp(rect.height, autoHeight ? 0 : effMinH, effMaxH));

    panel.style.width = `${w}px`;
    panel.style.height = autoHeight ? "auto" : `${h}px`;
    panel.style.minWidth = `${effMinW}px`;
    panel.style.maxWidth = `${effMaxW}px`;
    panel.style.minHeight = autoHeight ? "0px" : `${effMinH}px`;
    panel.style.maxHeight = `${effMaxH}px`;
    if (panel.dataset && !opts?.keepHeightMode) {
        panel.dataset.heightMode = autoHeight ? "auto" : "fixed";
    }

    if (useLiveCoords || menuPosition === "custom" || !DOCKED_POSITIONS.has(menuPosition)) {
        panel.style.left = `${Math.round(rect.left)}px`;
        panel.style.top = `${Math.round(rect.top)}px`;
        panel.style.right = "auto";
        panel.style.bottom = "auto";
    } else {
        if (menuPosition.includes("right")) {
            panel.style.right = `${Math.max(0, Math.round((vp.left + vp.width) - rect.right))}px`;
            panel.style.left = "auto";
        } else {
            panel.style.left = `${Math.max(0, Math.round(rect.left - vp.left))}px`;
            panel.style.right = "auto";
        }
        if (menuPosition.includes("bottom")) {
            panel.style.bottom = `${Math.max(0, Math.round((vp.top + vp.height) - rect.bottom))}px`;
            panel.style.top = "auto";
        } else {
            panel.style.top = `${Math.max(0, Math.round(rect.top - vp.top))}px`;
            panel.style.bottom = "auto";
        }
    }
    // Never toggle data-narrow mid-drag so rows/layout cannot reflow under the user's cursor.
    if (!opts?.skipNarrowSync) syncPanelNarrowAttr(panel, w);
}

function readBorderBoxSize(entry, el) {
    const bb = entry?.borderBoxSize;
    const box = Array.isArray(bb) ? bb[0] : bb;
    const bw = Number(box?.inlineSize);
    const bh = Number(box?.blockSize);
    const w = (Number.isFinite(bw) && bw > 0) ? bw : (el?.offsetWidth || Number(entry?.contentRect?.width) || 0);
    const h = (Number.isFinite(bh) && bh > 0) ? bh : (el?.offsetHeight || Number(entry?.contentRect?.height) || 0);
    return { w, h };
}

function syncPanelNarrowAttr(panel, widthOverride = null) {
    if (!panel) return;
    const w = Number.isFinite(widthOverride) ? widthOverride : parseStoredDimension(panel.style?.width);
    if (w !== null) {
        const isNarrow = panel.getAttribute?.("data-narrow") === "true";
        // 4px hysteresis deadband prevents layout ping-pong right at the 480px threshold.
        if (w <= PANEL_RESIZE_CONFIG.narrowLayoutWidth) panel.setAttribute("data-narrow", "true");
        else if (!isNarrow || w >= PANEL_RESIZE_CONFIG.narrowLayoutWidth + 4) panel.removeAttribute("data-narrow");
    }
}

function persistPanelRect(rect, profile, menuPosition, siteKey, viewport, writeStorage = defaultGmSave, opts = {}) {
    if (!rect) return;
    const vp = getViewportRect(viewport);
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    if (opts.saveW !== false) writeStorage(`bot_${siteKey}_panelW_${profile}`, `${w}px`);
    if (opts.saveH !== false) writeStorage(`bot_${siteKey}_panelH_${profile}`, `${h}px`);

    if (menuPosition === "custom") {
        writeStorage(`bot_${siteKey}_pX`, Math.round(rect.left));
        writeStorage(`bot_${siteKey}_pY`, Math.round(rect.top));
    } else if (DOCKED_POSITIONS.has(menuPosition)) {
        const offX = menuPosition.includes("right")
            ? Math.max(0, Math.round((vp.left + vp.width) - rect.right))
            : Math.max(0, Math.round(rect.left - vp.left));
        const offY = menuPosition.includes("bottom")
            ? Math.max(0, Math.round((vp.top + vp.height) - rect.bottom))
            : Math.max(0, Math.round(rect.top - vp.top));
        writeStorage(`bot_${siteKey}_panelOffsetX_${menuPosition}`, offX);
        writeStorage(`bot_${siteKey}_panelOffsetY_${menuPosition}`, offY);
    }
}

function rectsDiffer(a, b) {
    if (!a || !b) return true;
    return Math.round(a.left) !== Math.round(b.left) ||
        Math.round(a.top) !== Math.round(b.top) ||
        Math.round(a.width) !== Math.round(b.width) ||
        Math.round(a.height) !== Math.round(b.height);
}

function updateResizeHandleLabels(panel, tFn = null) {
    if (!panel) return;
    const layer = panel.querySelector?.(".sf-panel-resize-layer");
    if (!layer) return;
    const groupLbl = translateLabel("resizePanelGroup", PANEL_RESIZE_FALLBACK_LABELS.group, tFn);
    layer.setAttribute("aria-label", groupLbl);
    const handles = layer.querySelectorAll?.(".sf-panel-resize-handle") || [];
    for (const handle of handles) {
        const dir = handle.dataset?.resize;
        if (!dir || !PANEL_RESIZE_FALLBACK_LABELS[dir]) continue;
        const lbl = translateLabel(`resizeHandle_${dir}`, PANEL_RESIZE_FALLBACK_LABELS[dir], tFn);
        handle.setAttribute("aria-label", lbl);
        handle.title = lbl;
    }
}

function initPanelResizer(panel, options = {}) {
    if (!panel) return null;
    const st = options.state || defaultState;
    const cfgSettings = options.settings || defaultSettings;
    const win = options.window || (typeof window !== "undefined" ? window : null);
    const doc = options.document || (typeof document !== "undefined" ? document : null);
    const readStorage = options.readStorage || defaultReadStorage;
    const writeStorage = options.writeStorage || defaultGmSave;
    const getSiteKeyFn = options.getSiteKey || defaultGetSiteKey;
    const isPuzzlePageFn = options.isPuzzlePage || defaultIsPuzzlePage;
    const getMenuPositionFn = options.getMenuPosition || (() => cfgSettings.menuPosition || "top-right");
    const getLayoutFn = options.getPanelLayout || (() => cfgSettings.panelLayout || "double");
    const getViewportFn = options.getViewport || (() => getViewportRect(null, win));
    const tFn = options.t || null;
    const rafFn = options.requestAnimationFrame || ((cb) => (typeof requestAnimationFrame === "function" ? requestAnimationFrame(cb) : setTimeout(() => cb(Date.now()), 16)));
    const cafFn = options.cancelAnimationFrame || ((id) => (typeof cancelAnimationFrame === "function" ? cancelAnimationFrame(id) : clearTimeout(id)));

    if (typeof st._destroyPanelResizer === "function") {
        st._destroyPanelResizer();
    }

    const oldLayer = panel.querySelector?.(".sf-panel-resize-layer");
    if (oldLayer && typeof oldLayer.remove === "function") oldLayer.remove();

    const layer = doc.createElement("div");
    layer.className = "sf-panel-resize-layer";
    layer.setAttribute("role", "group");
    layer.setAttribute("aria-label", translateLabel("resizePanelGroup", PANEL_RESIZE_FALLBACK_LABELS.group, tFn));

    const handleEntries = [];
    let activeResize = null;
    let rafId = 0;
    let destroyed = false;
    let narrowObserver = null;

    const getProfile = () => getActivePanelProfile(panel, getLayoutFn(), isPuzzlePageFn);

    const resolveLimitOpts = (vp = null, profile = null) => getProfileLimitOpts(vp || getViewportFn(), profile || getProfile());

    // Keep a session-local copy of each expanded layout's last visible size
    // and last committed drag size so async ResizeObserver echoes or slow GM
    // storage reads never flick the panel back to an old size.
    const expandedDimensionsByProfile = new Map();
    const committedDimensionsByProfile = new Map();
    let lastResizeCommitAt = 0;
    let lastPointerMoveAt = 0;
    let wasClampedByViewport = false;

    const captureExpandedDimensions = () => {
        if (destroyed || panel.classList?.contains("minified")) return null;

        // Settle a resize before taking the snapshot so no queued pointer frame
        // can race with the transition into the compact state.
        if (activeResize) finishResize(false);
        clearTransientAnim(panel);

        const vp = getViewportFn();
        const rawRect = normalizeStartRect(panel.getBoundingClientRect());
        if (!rawRect) return null;

        const menuPosition = getMenuPositionFn();
        const profile = getProfile();
        const rect = clampPanelRectToViewport(
            rawRect,
            vp,
            DOCKED_POSITIONS.has(menuPosition) ? menuPosition : "top-left",
            resolveLimitOpts(vp, profile)
        );
        const snapshot = Object.freeze({
            width: Math.round(rect.width),
            height: Math.round(rect.height)
        });
        expandedDimensionsByProfile.set(profile, snapshot);
        return snapshot;
    };

    const scheduleFrame = () => {
        if (rafId || !activeResize) return;
        rafId = rafFn(() => {
            rafId = 0;
            if (!activeResize || destroyed) return;
            const vp = getViewportFn();
            const limitOpts = activeResize.limitOpts || resolveLimitOpts(vp, activeResize.profile);
            const next = computePanelResizeRect(
                activeResize.startRect,
                activeResize.startPoint,
                activeResize.latestPoint,
                activeResize.direction,
                vp,
                limitOpts
            );
            if (next) {
                activeResize.lastRect = next;
                const keepAutoH = !activeResize.changedH && activeResize.wasAutoHeight;
                applyRectToPanel(panel, next, activeResize.menuPosition, vp, true, { autoHeight: keepAutoH, keepHeightMode: true, skipNarrowSync: true, limitOpts });
            }
        });
    };

    const detachTransientListeners = () => {
        if (win) {
            win.removeEventListener("pointermove", onPointerMove, true);
            win.removeEventListener("pointerup", onPointerUp, true);
            win.removeEventListener("pointercancel", onPointerCancel, true);
            win.removeEventListener("mousemove", onMouseMoveFallback, true);
            win.removeEventListener("mouseup", onMouseUpFallback, true);
            win.removeEventListener("blur", onWindowBlur, true);
            win.removeEventListener("pagehide", onPageHide, true);
        }
        if (activeResize?.handle) {
            activeResize.handle.removeEventListener("lostpointercapture", onLostCapture);
        }
        st._activePanelResizeMove = null;
        st._activePanelResizeEnd = null;
        st._activePanelResizeCancel = null;
    };

    const finishResize = (commit, finalPoint = null) => {
        if (!activeResize) return;
        const ctx = activeResize;
        if (rafId) {
            cafFn(rafId);
            rafId = 0;
        }
        if (finalPoint && Number.isFinite(finalPoint.x) && Number.isFinite(finalPoint.y)) {
            ctx.latestPoint = { x: finalPoint.x, y: finalPoint.y };
        }
        const vp = getViewportFn();
        const shouldCommit = Boolean(commit && ctx.hasMoved);
        let finalRect = shouldCommit ? (ctx.lastRect || ctx.startRect) : ctx.startRect;
        const limitOpts = ctx.limitOpts || resolveLimitOpts(vp, ctx.profile);
        if (shouldCommit) {
            const computed = computePanelResizeRect(ctx.startRect, ctx.startPoint, ctx.latestPoint, ctx.direction, vp, limitOpts);
            if (computed) finalRect = computed;
        } else {
            finalRect = clampPanelRectToViewport(finalRect, vp, "top-left", limitOpts);
        }

        detachTransientListeners();
        if (ctx.captured && typeof ctx.handle.releasePointerCapture === "function") {
            try { ctx.handle.releasePointerCapture(ctx.pointerId); } catch (_) {}
        }
        activeResize = null;
        lastPointerMoveAt = 0;
        st._panelResizeActive = false;
        lastResizeCommitAt = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
        st._lastPanelResizeEndAt = lastResizeCommitAt;
        panel.classList?.remove("sf-resizing");

        const keepAutoH = ctx.wasAutoHeight && !(shouldCommit && ctx.changedH);
        if (ctx.hasMoved || !commit) {
            // Stay in live left/top px coordinates on release so right/bottom re-anchoring can never shift a pixel.
            applyRectToPanel(panel, finalRect, ctx.menuPosition, vp, true, { autoHeight: keepAutoH, limitOpts });
            if (shouldCommit) wasClampedByViewport = false;
            st._lastPanelObsW = Math.round(finalRect.width);
            st._lastPanelObsH = Math.round(finalRect.height);
        }
        if (shouldCommit && rectsDiffer(ctx.startRect, finalRect)) {
            committedDimensionsByProfile.set(ctx.profile, {
                width: Math.round(finalRect.width),
                height: Math.round(finalRect.height),
                usedStoredW: true,
                usedStoredH: !keepAutoH
            });
            persistPanelRect(finalRect, ctx.profile, ctx.menuPosition, getSiteKeyFn(), vp, writeStorage, {
                saveW: true,
                saveH: !keepAutoH
            });
        }
    };

    const onPointerMove = (event) => {
        if (!activeResize || destroyed || isSyntheticResizeEvent(event)) return;
        if (event.pointerId !== undefined && event.pointerId !== activeResize.pointerId) return;
        const x = Number(event.clientX);
        const y = Number(event.clientY);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        if (event.pointerType === "mouse" && event.buttons === 0) {
            finishResize(true);
            return;
        }
        lastPointerMoveAt = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
        if (Math.abs(x - activeResize.startPoint.x) >= 1 || Math.abs(y - activeResize.startPoint.y) >= 1) {
            activeResize.hasMoved = true;
        }
        activeResize.latestPoint = { x, y };
        scheduleFrame();
    };
    onPointerMove._sfOwn = true;

    const onMouseMoveFallback = (event) => {
        if (!activeResize || destroyed || isSyntheticResizeEvent(event)) return;
        const nowTs = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
        if (lastPointerMoveAt && (nowTs - lastPointerMoveAt) < 28) return;
        const x = Number(event.clientX);
        const y = Number(event.clientY);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        if (event.buttons === 0) {
            finishResize(true);
            return;
        }
        if (Math.abs(x - activeResize.startPoint.x) >= 1 || Math.abs(y - activeResize.startPoint.y) >= 1) {
            activeResize.hasMoved = true;
        }
        activeResize.latestPoint = { x, y };
        scheduleFrame();
    };
    onMouseMoveFallback._sfOwn = true;

    const onPointerUp = (event) => {
        if (!activeResize || destroyed || isSyntheticResizeEvent(event)) return;
        if (event.button !== undefined && event.button !== 0) return;
        if (event.pointerId !== undefined && event.pointerId !== activeResize.pointerId) return;
        const pt = (Number.isFinite(Number(event.clientX)) && Number.isFinite(Number(event.clientY)))
            ? { x: Number(event.clientX), y: Number(event.clientY) }
            : activeResize.latestPoint;
        finishResize(true, pt);
    };
    onPointerUp._sfOwn = true;

    const onMouseUpFallback = (event) => {
        if (!activeResize || destroyed || isSyntheticResizeEvent(event)) return;
        if (event.button !== undefined && event.button !== 0) return;
        const pt = (Number.isFinite(Number(event.clientX)) && Number.isFinite(Number(event.clientY)))
            ? { x: Number(event.clientX), y: Number(event.clientY) }
            : activeResize.latestPoint;
        finishResize(true, pt);
    };
    onMouseUpFallback._sfOwn = true;

    const onPointerCancel = (event) => {
        if (!activeResize || destroyed || isSyntheticResizeEvent(event)) return;
        if (event?.pointerId !== undefined && event.pointerId !== activeResize.pointerId) return;
        finishResize(false);
    };
    onPointerCancel._sfOwn = true;

    const onLostCapture = (event) => {
        if (!activeResize || destroyed || isSyntheticResizeEvent(event)) return;
        if (event?.pointerId !== undefined && event.pointerId !== activeResize.pointerId) return;
        // Keep the active drag alive via window-level capture listeners so transient
        // capture loss around pointerup or shadow boundaries never snaps the panel back.
        activeResize.captured = false;
    };
    onLostCapture._sfOwn = true;

    const onWindowBlur = () => {
        // Commit progress on focus loss (e.g., ads/iframes stealing focus) instead of snapping back.
        if (activeResize) finishResize(true);
    };
    onWindowBlur._sfOwn = true;

    const onPageHide = () => {
        if (activeResize) finishResize(false);
    };
    onPageHide._sfOwn = true;

    const onPointerDown = (event, direction, handle) => {
        if (destroyed || isSyntheticResizeEvent(event)) return;
        if (event.isPrimary === false) return;
        if (event.pointerType === "mouse" && event.button !== 0) return;
        if (activeResize || st._panelResizeActive) return;
        if (panel.classList?.contains("minified")) return;
        try {
            const { SimCursor } = require("../visuals/sim-cursor.js");
            SimCursor.cancelIdle?.();
            SimCursor.cancelCoast?.();
            if (SimCursor._activeMark) SimCursor.abortMarkings?.();
        } catch (_) {}

        if (typeof event.preventDefault === "function") event.preventDefault();
        if (typeof event.stopPropagation === "function") event.stopPropagation();

        clearTransientAnim(panel);
        const rawRect = panel.getBoundingClientRect();
        const startRect = normalizeStartRect(rawRect);
        if (!startRect) return;

        const sx = Number(event.clientX);
        const sy = Number(event.clientY);
        if (!Number.isFinite(sx) || !Number.isFinite(sy)) return;

        const pointerId = event.pointerId !== undefined ? event.pointerId : 1;
        let captured = false;
        if (typeof handle.setPointerCapture === "function") {
            try {
                handle.setPointerCapture(pointerId);
                captured = true;
            } catch (_) {
                captured = false;
            }
        }

        const initProfile = getProfile();
        const initVp = getViewportFn();
        const initLimitOpts = resolveLimitOpts(initVp, initProfile);
        const initDims = resolveStoredPanelDimensions(initProfile, getSiteKeyFn(), initVp, readStorage, initLimitOpts);
        const wasAutoHeight = !initDims.usedStoredH && panel.dataset?.heightMode !== "fixed";
        // Pin live left/top coordinates immediately so docked right/bottom CSS can never shift on drag start.
        panel.style.left = `${Math.round(startRect.left)}px`;
        panel.style.top = `${Math.round(startRect.top)}px`;
        panel.style.right = "auto";
        panel.style.bottom = "auto";
        wasClampedByViewport = false;
        st._panelResizeActive = true;
        panel.classList?.add("sf-resizing");
        activeResize = {
            pointerId,
            handle,
            direction,
            captured,
            hasMoved: false,
            changedH: direction.includes("n") || direction.includes("s"),
            wasAutoHeight,
            profile: initProfile,
            limitOpts: initLimitOpts,
            menuPosition: getMenuPositionFn(),
            startRect,
            lastRect: startRect,
            startPoint: { x: sx, y: sy },
            latestPoint: { x: sx, y: sy }
        };

        lastPointerMoveAt = 0;
        handle.addEventListener("lostpointercapture", onLostCapture);
        if (win) {
            win.addEventListener("pointermove", onPointerMove, true);
            win.addEventListener("pointerup", onPointerUp, true);
            win.addEventListener("pointercancel", onPointerCancel, true);
            win.addEventListener("mousemove", onMouseMoveFallback, true);
            win.addEventListener("mouseup", onMouseUpFallback, true);
            win.addEventListener("blur", onWindowBlur, true);
            win.addEventListener("pagehide", onPageHide, true);
        }
        st._activePanelResizeMove = (ev) => (ev?.type === "mousemove" ? onMouseMoveFallback(ev) : onPointerMove(ev));
        st._activePanelResizeEnd = (ev) => (ev?.type === "mouseup" ? onMouseUpFallback(ev) : onPointerUp(ev));
        st._activePanelResizeCancel = onPointerCancel;
    };

    const onKeyDown = (event, direction) => {
        if (destroyed || panel.classList?.contains("minified")) return;
        const vp = getViewportFn();
        const curRect = normalizeStartRect(panel.getBoundingClientRect());
        if (!curRect) return;
        const profile = getProfile();
        const limitOpts = resolveLimitOpts(vp, profile);
        const nextRect = computeKeyboardResizeRect(curRect, direction, event.key, Boolean(event.shiftKey), vp, limitOpts);
        if (!nextRect) return;

        if (typeof event.preventDefault === "function") event.preventDefault();
        if (typeof event.stopPropagation === "function") event.stopPropagation();

        const menuPos = getMenuPositionFn();
        const dims = committedDimensionsByProfile.get(profile) || resolveStoredPanelDimensions(profile, getSiteKeyFn(), vp, readStorage, limitOpts);
        const changedH = direction.includes("n") || direction.includes("s");
        const keepAutoH = !changedH && !dims.usedStoredH && panel.dataset?.heightMode !== "fixed";
        lastResizeCommitAt = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
        st._lastPanelResizeEndAt = lastResizeCommitAt;
        committedDimensionsByProfile.set(profile, {
            width: Math.round(nextRect.width),
            height: Math.round(nextRect.height),
            usedStoredW: true,
            usedStoredH: !keepAutoH
        });
        wasClampedByViewport = false;
        applyRectToPanel(panel, nextRect, menuPos, vp, true, { autoHeight: keepAutoH, limitOpts });
        st._lastPanelObsW = Math.round(nextRect.width);
        st._lastPanelObsH = Math.round(nextRect.height);
        persistPanelRect(nextRect, profile, menuPos, getSiteKeyFn(), vp, writeStorage, {
            saveW: true,
            saveH: !keepAutoH
        });
    };

    for (const direction of PANEL_RESIZE_DIRECTIONS) {
        // Use div separators (not <button>) so button:active transforms/transitions never shrink handles mid-drag.
        const handle = doc.createElement("div");
        handle.setAttribute("role", "separator");
        handle.tabIndex = 0;
        handle.className = "sf-panel-resize-handle";
        handle.dataset.resize = direction;
        const lbl = translateLabel(`resizeHandle_${direction}`, PANEL_RESIZE_FALLBACK_LABELS[direction], tFn);
        handle.setAttribute("aria-label", lbl);
        handle.title = lbl;
        const pdHandler = (ev) => onPointerDown(ev, direction, handle);
        const kdHandler = (ev) => onKeyDown(ev, direction);
        pdHandler._sfOwn = true;
        kdHandler._sfOwn = true;
        handle.addEventListener("pointerdown", pdHandler);
        handle.addEventListener("keydown", kdHandler);
        handleEntries.push({ handle, pdHandler, kdHandler });
        layer.appendChild(handle);
    }

    panel.appendChild(layer);

    const restoreDimensions = () => {
        if (destroyed || panel.classList?.contains("minified")) return null;
        const vp = getViewportFn();
        const profile = getProfile();
        const limitOpts = resolveLimitOpts(vp, profile);
        const menuPos = getMenuPositionFn();
        const siteKey = getSiteKeyFn();
        const expandedSnapshot = expandedDimensionsByProfile.get(profile);
        const dims = expandedSnapshot || committedDimensionsByProfile.get(profile) || resolveStoredPanelDimensions(profile, siteKey, vp, readStorage, limitOpts);
        const autoHeight = expandedSnapshot ? false : !dims.usedStoredH;
        const raw = hasTransientAnim(panel) ? null : normalizeStartRect(panel.getBoundingClientRect());
        const effectiveH = autoHeight
            ? (panel.offsetHeight > 0 ? panel.offsetHeight : (raw?.height || dims.height))
            : dims.height;
        const rect = resolveAnchoredRect(dims.width, effectiveH, menuPos, siteKey, vp, readStorage, limitOpts);
        applyRectToPanel(panel, rect, menuPos, vp, false, { autoHeight, limitOpts });
        wasClampedByViewport = false;
        st._lastPanelObsW = Math.round(rect.width);
        st._lastPanelObsH = Math.round(rect.height);
        if (expandedSnapshot) expandedDimensionsByProfile.delete(profile);
        return rect;
    };

    const clampToViewport = () => {
        if (destroyed || st._panelResizeActive || st._uiDragging || panel.classList?.contains("minified") || hasTransientAnim(panel)) return null;
        const nowTs = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
        if (lastResizeCommitAt && (nowTs - lastResizeCommitAt) < 400) return null;
        const vp = getViewportFn();
        const raw = normalizeStartRect(panel.getBoundingClientRect());
        const profile = getProfile();
        const limitOpts = resolveLimitOpts(vp, profile);
        const limits = getEffectiveLimits(vp, limitOpts);
        const margin = limits.margin;
        const overflows = !raw || (
            raw.left < vp.left + margin - 2 ||
            raw.top < vp.top + margin - 2 ||
            raw.right > vp.left + vp.width - margin + 2 ||
            raw.bottom > vp.top + vp.height - margin + 2
        );
        // Never move or resize a panel that already fits inside the viewport, unless restoring after a real shrink.
        if (!overflows && !wasClampedByViewport) return raw;
        const menuPos = getMenuPositionFn();
        const siteKey = getSiteKeyFn();
        const dims = committedDimensionsByProfile.get(profile) || resolveStoredPanelDimensions(profile, siteKey, vp, readStorage, limitOpts);
        const autoHeight = !dims.usedStoredH && panel.dataset?.heightMode !== "fixed";
        const targetRect = (raw && !wasClampedByViewport)
            ? raw
            : {
                left: raw ? raw.left : vp.left + margin,
                top: raw ? raw.top : vp.top + margin,
                width: dims.width,
                height: dims.usedStoredH ? dims.height : (panel.offsetHeight > 0 ? panel.offsetHeight : (raw?.height || dims.height))
            };
        const clamped = clampPanelRectToViewport(targetRect, vp, "top-left", limitOpts);
        wasClampedByViewport = Math.round(dims.width) > Math.round(clamped.width) || (vp.width <= 640 && vp.height > vp.width && autoHeight);
        // Always stay in live left/top coordinates so viewport checks never teleport the panel to a docked edge.
        applyRectToPanel(panel, clamped, menuPos, vp, true, { autoHeight, limitOpts });
        st._lastPanelObsW = Math.round(clamped.width);
        st._lastPanelObsH = Math.round(clamped.height);
        return clamped;
    };

    if (typeof ResizeObserver === "function") {
        narrowObserver = new ResizeObserver((entries) => {
            if (destroyed || activeResize || st._panelResizeActive || panel.classList?.contains("minified")) return;
            const { w } = readBorderBoxSize(entries?.[0], panel);
            if (Number.isFinite(w) && w > 0) syncPanelNarrowAttr(panel, w);
        });
        try { narrowObserver.observe(panel); } catch (_) {}
    }

    const updateLabels = () => updateResizeHandleLabels(panel, tFn);

    const destroy = () => {
        if (destroyed) return;
        destroyed = true;
        if (activeResize) finishResize(false);
        if (rafId) {
            cafFn(rafId);
            rafId = 0;
        }
        detachTransientListeners();
        st._panelResizeActive = false;
        panel.classList?.remove("sf-resizing");
        if (narrowObserver) {
            try { narrowObserver.disconnect(); } catch (_) {}
            narrowObserver = null;
        }
        for (const entry of handleEntries) {
            entry.handle.removeEventListener("pointerdown", entry.pdHandler);
            entry.handle.removeEventListener("keydown", entry.kdHandler);
            entry.handle.removeEventListener("lostpointercapture", onLostCapture);
        }
        handleEntries.length = 0;
        if (typeof layer.remove === "function") layer.remove();
        if (st._destroyPanelResizer === destroy) st._destroyPanelResizer = null;
        if (st._capturePanelDimensionsForCollapse === captureExpandedDimensions) st._capturePanelDimensionsForCollapse = null;
        if (st._restorePanelDimensions === restoreDimensions) st._restorePanelDimensions = null;
        if (st._clampPanelToViewport === clampToViewport) st._clampPanelToViewport = null;
        if (st._updateResizeHandleLabels === updateLabels) st._updateResizeHandleLabels = null;
    };

    st._destroyPanelResizer = destroy;
    st._capturePanelDimensionsForCollapse = captureExpandedDimensions;
    st._restorePanelDimensions = restoreDimensions;
    st._clampPanelToViewport = clampToViewport;
    st._updateResizeHandleLabels = updateLabels;

    if (!panel.classList?.contains("minified")) {
        restoreDimensions();
    }

    return {
        layer,
        handles: handleEntries.map((e) => e.handle),
        destroy,
        captureExpandedDimensions,
        restoreDimensions,
        clampToViewport,
        updateLabels,
        getActiveProfile: getProfile
    };
}

Object.assign(exports, {
    PANEL_RESIZE_CONFIG,
    PANEL_RESIZE_DIRECTIONS,
    PANEL_RESIZE_FALLBACK_LABELS,
    DEFAULT_WIDTH_BY_PROFILE,
    DOCKED_POSITIONS,
    TRANSIENT_ANIM_CLASSES,
    hasTransientAnim,
    clearTransientAnim,
    clamp,
    getViewportRect,
    getEffectiveLimits,
    getProfileLimitOpts,
    normalizeStartRect,
    computePanelResizeRect,
    computeKeyboardResizeRect,
    clampPanelRectToViewport,
    parseStoredDimension,
    parseStoredOffset,
    getDefaultPanelDimensions,
    getActivePanelProfile,
    resolveStoredPanelDimensions,
    resolveAnchoredRect,
    applyRectToPanel,
    syncPanelNarrowAttr,
    persistPanelRect,
    updateResizeHandleLabels,
    initPanelResizer
});