const { state, settings } = require("../core/state.js");
const { isCgSite, isPuzzlePage } = require("../core/config.js");

const STREAMER_COUNTRIES = [
    { code: "off", label: "Off (Real)" },
    { code: "INT", label: "International" },
    { code: "US", label: "United States" },
    { code: "GB", label: "United Kingdom" },
    { code: "CA", label: "Canada" },
    { code: "DE", label: "Germany" },
    { code: "FR", label: "France" },
    { code: "ES", label: "Spain" },
    { code: "IT", label: "Italy" },
    { code: "NL", label: "Netherlands" },
    { code: "SE", label: "Sweden" },
    { code: "NO", label: "Norway" },
    { code: "DK", label: "Denmark" },
    { code: "FI", label: "Finland" },
    { code: "CH", label: "Switzerland" },
    { code: "AT", label: "Austria" },
    { code: "BE", label: "Belgium" },
    { code: "PT", label: "Portugal" },
    { code: "PL", label: "Poland" },
    { code: "IE", label: "Ireland" },
    { code: "UA", label: "Ukraine" },
    { code: "RU", label: "Russia" },
    { code: "TR", label: "Turkey" },
    { code: "BR", label: "Brazil" },
    { code: "AR", label: "Argentina" },
    { code: "MX", label: "Mexico" },
    { code: "IN", label: "India" },
    { code: "CN", label: "China" },
    { code: "JP", label: "Japan" },
    { code: "KR", label: "South Korea" },
    { code: "AU", label: "Australia" },
    { code: "NZ", label: "New Zealand" },
    { code: "PH", label: "Philippines" },
    { code: "ID", label: "Indonesia" },
    { code: "VN", label: "Vietnam" },
    { code: "EG", label: "Egypt" },
    { code: "SA", label: "Saudi Arabia" },
    { code: "IL", label: "Israel" },
    { code: "ZA", label: "South Africa" }
];

const _flagDataUriCache = new Map();
const _flagFetchInflight = new Set();

function getFlagCdnUrl(rawCode) {
    const up = String(rawCode || "").trim().toUpperCase();
    const iso = up === "INT" ? "un" : up.toLowerCase();
    return /^[a-z]{2}$/.test(iso)
        ? `https://cdn.jsdelivr.net/npm/flag-icons@7.6.0/flags/4x3/${iso}.svg`
        : "";
}

function loadFlagDataUri(rawCode, onReady) {
    const code = String(rawCode || "").trim().toUpperCase();
    if (_flagDataUriCache.has(code)) {
        if (onReady) onReady(_flagDataUriCache.get(code));
        return _flagDataUriCache.get(code);
    }
    const url = getFlagCdnUrl(code);
    if (!url || _flagFetchInflight.has(code)) return "";
    _flagFetchInflight.add(code);
    const finish = (svgText) => {
        _flagFetchInflight.delete(code);
        if (!svgText || !/<svg\b/i.test(svgText)) return;
        const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
        _flagDataUriCache.set(code, dataUri);
        if (onReady) onReady(dataUri);
    };
    const gmXhr = (typeof GM_xmlhttpRequest === "function")
        ? GM_xmlhttpRequest
        : ((typeof GM !== "undefined" && typeof GM.xmlHttpRequest === "function") ? GM.xmlHttpRequest.bind(GM) : null);
    if (gmXhr) {
        try {
            const ret = gmXhr({
                method: "GET",
                url,
                timeout: 8000,
                onload: (r) => finish(r.status >= 200 && r.status < 300 ? r.responseText : ""),
                onerror: () => _flagFetchInflight.delete(code),
                ontimeout: () => _flagFetchInflight.delete(code)
            });
            if (ret && typeof ret.then === "function") {
                Promise.resolve(ret).then((r) => {
                    if (r) finish(r.status >= 200 && r.status < 300 ? r.responseText : "");
                }, () => _flagFetchInflight.delete(code));
            }
            return "";
        } catch (_) {}
    }
    if (typeof fetch === "function") {
        fetch(url).then((r) => (r.ok ? r.text() : "")).then(finish).catch(() => _flagFetchInflight.delete(code));
    } else {
        _flagFetchInflight.delete(code);
    }
    return "";
}

function isUiTargetHidden(targetKey) {
    if (state.uiVisible) return false;
    const t = settings.streamerHideTargets;
    if (t && typeof t === "object" && Object.prototype.hasOwnProperty.call(t, targetKey)) {
        return Boolean(t[targetKey]);
    }
    return Boolean(settings.panicHideOverlays !== false);
}

function isStreamerHideOverlays() {
    return Boolean(settings.streamerMode && settings.streamerHideOverlays) || isUiTargetHidden("arrows");
}

function isOverlayHidden(kind) {
    return Boolean(settings.streamerMode && settings.streamerHideOverlays) || isUiTargetHidden(kind);
}

function sanitizeFakeAvatarUrl(raw) {
    if (typeof raw !== "string") return "";
    const s = raw.trim();
    if (!s) return "";
    if (/^https:\/\/[^\s"'<>]{4,512}$/i.test(s)) return s;
    if (/^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]{16,350000}$/i.test(s)) return s;
    return "";
}

function applyStreamerMode() {
    const id = "sf-streamer-styles";
    const stylePref = settings.streamerStyle || "blur";
    const isPz = isPuzzlePage();
    const hideActive = !isPz && Boolean(settings.streamerMode) && stylePref !== "off";
    const hasFakeCos = !isPz && Boolean(
        String(settings.streamerFakeName || "").trim() ||
        (settings.streamerFakeCountry && settings.streamerFakeCountry !== "off") ||
        sanitizeFakeAvatarUrl(settings.streamerFakeAvatar) ||
        (settings.fakeTitle && settings.fakeTitle !== "off") ||
        (settings.fakeMembership && settings.fakeMembership !== "off")
    );
    const active = hideActive || hasFakeCos;
    const key = `${hideActive ? stylePref : "off"}|${hasFakeCos ? 1 : 0}`;
    if (state._lastStreamerKey === key && (key === "off|0" || document.getElementById(id))) return;
    state._lastStreamerKey = key;
    const existing = document.getElementById(id);
    if (!active) {
        if (existing) existing.remove();
        return;
    }
    const styleMode = stylePref === "hide" ? "hide" : "blur";
    const effectCss = styleMode === "hide"
        ? "opacity: 0 !important; visibility: hidden !important;"
        : "filter: blur(7px) !important; user-select: none !important; transition: filter 0.15s ease !important;";
    const hideRules = hideActive ? `
        #board-layout-player-top [data-user-block-part="username"],
        #board-layout-player-bottom [data-user-block-part="username"]:not([data-sf-unblur="1"]),
        #board-layout-player-top [data-user-block-part="rating"],
        #board-layout-player-bottom [data-user-block-part="rating"],
        #board-layout-player-top [data-user-block-part="flag"],
        #board-layout-player-bottom [data-user-block-part="flag"]:not([data-sf-unblur="1"]):not(.sf-fake-flag),
        #board-layout-player-top [data-user-block-part="title"],
        #board-layout-player-bottom [data-user-block-part="title"]:not(.sf-fake-title),
        #board-layout-player-top .player-row-avatar,
        #board-layout-player-bottom .player-row-avatar:not([data-sf-unblur="1"]),
        #board-layout-player-top .cc-avatar-component,
        #board-layout-player-bottom .cc-avatar-component:not([data-sf-unblur="1"]),
        .playerbox-top .player-identity-username,
        .playerbox-bottom .player-identity-username:not([data-sf-unblur="1"]),
        .playerbox-top .player-identity-name,
        .playerbox-bottom .player-identity-name:not([data-sf-unblur="1"]),
        .playerbox-top .player-identity-rating,
        .playerbox-bottom .player-identity-rating,
        .playerbox-top .player-identity-flag,
        .playerbox-bottom .player-identity-flag:not([data-sf-unblur="1"]):not(.sf-fake-flag),
        .playerbox-top .player-identity-avatar,
        .playerbox-bottom .player-identity-avatar:not([data-sf-unblur="1"]),
        [data-test-element="user-tagline-username"]:not([data-sf-unblur="1"]),
        .cc-user-username-component:not([data-sf-unblur="1"]),
        .cc-user-rating-white,
        .cc-user-rating-black,
        .cc-country-flag-component:not([data-sf-unblur="1"]):not(.sf-fake-flag),
        .cc-user-title-component:not(.sf-fake-title),
        .user-tagline-component .user-username-component:not([data-sf-unblur="1"]),
        .user-tagline-compact-theatre .user-username-component:not([data-sf-unblur="1"]),
        .user-tagline-compact-theatre .user-username-link:not([data-sf-unblur="1"]),
        .user-tagline-compact-username:not([data-sf-unblur="1"]),
        .player-theatre .player-avatar,
        .player-theatre .cc-avatar-component,
        .player-theatre .user-username-component:not([data-sf-unblur="1"]),
        .user-tagline-rating,
        .user-rating,
        .user-avatar-component,
        .game-over-modal-title-component span,
        .nav-user-popover,
        .sidebar-user-profile,
        a[data-user-activity-key="profile"]:not([data-sf-unblur="1"]),
        a[data-user-activity-key="profile"] .cc-avatar-component:not([data-sf-unblur="1"]),
        a[data-user-activity-key="profile"] .sidebar-link-text:not([data-sf-unblur="1"]),
        .sidebar-link[href*="/member/"]:not([data-sf-unblur="1"]),
        .sidebar-link[href*="/member/"] .cc-avatar-component:not([data-sf-unblur="1"]),
        .sidebar-link[href*="/member/"] .sidebar-link-text:not([data-sf-unblur="1"]),
        .round__app .ruser-top name,
        .round__app .ruser-bottom name:not([data-sf-unblur="1"]),
        .round__app .ruser-top a,
        .round__app .ruser-bottom a:not([data-sf-unblur="1"]),
        .round__app .ruser rating,
        .round__app .ruser .utitle:not(.sf-fake-title),
        .round__app .ruser .uflair:not(.sf-fake-flair):not(.sf-fake-flag),
        .game__meta__players .user-link:not([data-sf-unblur="1"]),
        .game__meta__players rating,
        .game__meta__players .uflair:not(.sf-fake-flair):not(.sf-fake-flag),
        #user_tag:not([data-sf-unblur="1"]),
        .crosstable .user-link:not([data-sf-unblur="1"]),
        .mchat__messages .user-link {
            ${effectCss}
        }
    ` : "";
    const css = `${hideRules}
        [data-sf-flag-hidden="1"],
        [data-sf-hidden="1"] {
            display: none !important;
        }
        [data-sf-unblur="1"], .sf-fake-title, .sf-fake-flair, .sf-fake-flag {
            filter: none !important;
            opacity: 1 !important;
            visibility: visible !important;
            user-select: auto !important;
        }
        img.sf-fake-flag {
            display: inline-block !important;
            width: 16px !important;
            height: 12px !important;
            margin: 0 4px !important;
            border-radius: 2px !important;
            object-fit: cover !important;
            vertical-align: -1px !important;
            flex-shrink: 0 !important;
            box-shadow: 0 0 0 1px rgba(0,0,0,0.28) !important;
        }
        .cc-user-block-component img.sf-fake-flag {
            margin: 0 !important;
            vertical-align: middle !important;
        }
    `;
    const target = document.head || document.documentElement;
    if (!target) return;
    if (existing) {
        if (existing.textContent !== css) existing.textContent = css;
    } else {
        const el = document.createElement("style");
        el.id = id;
        el.textContent = css;
        target.appendChild(el);
    }
}

function restoreFakeAvatars() {
    document.querySelectorAll("[data-sf-orig-src]").forEach(el => {
        const origSrc = el.dataset.sfOrigSrc;
        if (origSrc) el.setAttribute("src", origSrc);
        else el.removeAttribute("src");
        if (el.dataset.sfOrigSrcset) el.setAttribute("srcset", el.dataset.sfOrigSrcset);
        else el.removeAttribute("srcset");
        delete el.dataset.sfOrigSrc;
        delete el.dataset.sfOrigSrcset;
        delete el.dataset.sfUnblur;
        const box = el.closest?.(".cc-avatar-component, .player-row-avatar, .player-identity-avatar");
        if (box && box.dataset?.sfUnblur === "1") delete box.dataset.sfUnblur;
    });
}

function clearStreamerIdentity() {
    document.querySelectorAll("[data-sf-orig-text]").forEach(el => {
        const orig = el.dataset.sfOrigText;
        const txtNodes = Array.from(el.childNodes || []).filter(n => n.nodeType === 3 && n.nodeValue && n.nodeValue.trim());
        if (txtNodes.length) {
            txtNodes[txtNodes.length - 1].nodeValue = orig;
        } else {
            el.textContent = orig;
        }
        delete el.dataset.sfOrigText;
        delete el.dataset.sfUnblur;
    });
    restoreFakeAvatars();
    document.querySelectorAll(".sf-fake-flag").forEach(el => el.remove());
    document.querySelectorAll("[data-sf-flag-hidden]").forEach(el => {
        delete el.dataset.sfFlagHidden;
        el.style.removeProperty("display");
    });
}

function replaceTextPreservingChildren(el, nextText) {
    if (!el) return;
    const textNodes = Array.from(el.childNodes || []).filter(n => n.nodeType === 3 && n.nodeValue && n.nodeValue.trim());
    if (textNodes.length) {
        const node = textNodes[textNodes.length - 1];
        if (!el.dataset.sfOrigText) el.dataset.sfOrigText = node.nodeValue;
        if (node.nodeValue !== nextText) node.nodeValue = nextText;
    } else {
        if (!el.dataset.sfOrigText) el.dataset.sfOrigText = el.textContent || "";
        if (el.textContent !== nextText) el.textContent = nextText;
    }
    el.dataset.sfUnblur = "1";
}

function applyStreamerIdentity(fakeName, fakeCountry, fakeAvatar = "") {
    const cg = isCgSite();
    const wantName = Boolean(fakeName);
    const wantFlag = Boolean(fakeCountry && fakeCountry !== "off");
    const safeAvatar = sanitizeFakeAvatarUrl(fakeAvatar);
    const wantAvatar = Boolean(safeAvatar);

    if (!wantName) {
        document.querySelectorAll("[data-sf-orig-text]").forEach(el => {
            const orig = el.dataset.sfOrigText;
            const txtNodes = Array.from(el.childNodes || []).filter(n => n.nodeType === 3 && n.nodeValue && n.nodeValue.trim());
            if (txtNodes.length) txtNodes[txtNodes.length - 1].nodeValue = orig;
            else el.textContent = orig;
            delete el.dataset.sfOrigText;
            delete el.dataset.sfUnblur;
        });
    }
    if (!wantFlag) {
        document.querySelectorAll(".sf-fake-flag").forEach(el => el.remove());
        document.querySelectorAll("[data-sf-flag-hidden]").forEach(el => {
            delete el.dataset.sfFlagHidden;
            el.style.removeProperty("display");
        });
    }
    if (!wantAvatar) {
        restoreFakeAvatars();
    }

    const mountFakeFlagAfter = (anchorEl, parentEl) => {
        if (!parentEl || !wantFlag) return;
        let fl = parentEl.querySelector("img.sf-fake-flag");
        if (!fl) {
            fl = document.createElement("img");
            fl.className = "sf-fake-flag";
            fl.dataset.sfUnblur = "1";
            fl.width = 16;
            fl.height = 12;
            if (anchorEl && anchorEl.parentElement === parentEl) {
                anchorEl.insertAdjacentElement("afterend", fl);
            } else {
                parentEl.appendChild(fl);
            }
        }
        const label = (STREAMER_COUNTRIES.find(c => c.code === fakeCountry)?.label) || fakeCountry;
        fl.alt = label;
        fl.title = label;
        if (fl.dataset.code !== fakeCountry || !fl.getAttribute("src")) {
            fl.dataset.code = fakeCountry;
            const cachedUri = loadFlagDataUri(fakeCountry, (uri) => {
                document.querySelectorAll(`img.sf-fake-flag[data-code="${fakeCountry}"]`).forEach((img) => {
                    if (img.getAttribute("src") !== uri) img.setAttribute("src", uri);
                });
            });
            const nextSrc = cachedUri || getFlagCdnUrl(fakeCountry);
            if (nextSrc && fl.getAttribute("src") !== nextSrc) fl.setAttribute("src", nextSrc);
        }
    };

    if (cg) {
        const userTag = document.getElementById("user_tag");
        const myUser = (document.body.dataset.user || document.body.dataset.username || userTag?.dataset?.sfOrigText || userTag?.textContent || "").trim().toLowerCase();
        const ruser = document.querySelector(".round__app .ruser-bottom");
        if (wantName) {
            if (userTag) replaceTextPreservingChildren(userTag, fakeName);
            const links = [];
            if (ruser) {
                const a = ruser.querySelector("a.user-link");
                if (a) links.push(a);
            }
            if (myUser) {
                document.querySelectorAll(".game__meta__players .user-link, .crosstable .user-link").forEach(a => {
                    const orig = (a.dataset?.sfOrigText || a.childNodes?.[0]?.textContent || a.textContent || "").trim().toLowerCase();
                    if (orig === myUser || orig.endsWith(" " + myUser)) links.push(a);
                });
            }
            links.forEach(a => replaceTextPreservingChildren(a, fakeName));
        }
        if (wantFlag && ruser) {
            ruser.querySelectorAll(".uflair, img.flag, .country-flag").forEach(el => {
                if (!el.classList.contains("sf-fake-flag")) {
                    el.dataset.sfFlagHidden = "1";
                    el.style.setProperty("display", "none", "important");
                }
            });
            const a = ruser.querySelector("a.user-link");
            mountFakeFlagAfter(a, ruser);
        }
        return;
    }

    if (wantName) {
        const nameEls = document.querySelectorAll(
            '#board-layout-player-bottom [data-user-block-part="username"], ' +
            '#board-layout-player-bottom .cc-user-username-component, ' +
            '#board-layout-player-bottom .user-tagline-compact-username, ' +
            '.player-bottom .cc-user-username-component, ' +
            '.player-bottom .user-username-component, ' +
            '.player-bottom .user-tagline-compact-username, ' +
            '#board-layout-player-bottom .user-tagline-component .user-username-component, ' +
            '#board-layout-player-bottom .user-tagline-compact-theatre .user-username-link, ' +
            '.playerbox-bottom .player-identity-username, ' +
            '.playerbox-bottom .player-identity-name, ' +
            'a[data-user-activity-key="profile"] .sidebar-link-text'
        );
        nameEls.forEach(el => {
            replaceTextPreservingChildren(el, fakeName);
            const sideA = el.closest?.('a[data-user-activity-key="profile"]');
            if (sideA) sideA.dataset.sfUnblur = "1";
        });
    }
    if (wantFlag) {
        const botContainers = document.querySelectorAll("#board-layout-player-bottom .cc-user-block-component, .player-bottom .cc-user-block-component, #board-layout-player-bottom .user-tagline-compact-theatre, .player-bottom .user-tagline-compact-theatre");
        const flagContainers = botContainers.length ? botContainers : document.querySelectorAll("#board-layout-player-bottom .user-tagline-component, .player-bottom .user-tagline-component, #board-layout-player-bottom, .playerbox-bottom .player-identity-player");
        flagContainers.forEach(box => {
            let anchor = null;
            box.querySelectorAll('[data-user-block-part="flag"], .cc-country-flag-component, .country-flags-component').forEach(el => {
                if (!el.classList.contains("sf-fake-flag")) {
                    el.dataset.sfFlagHidden = "1";
                    el.style.setProperty("display", "none", "important");
                    if (!anchor) anchor = el;
                }
            });
            if (!anchor) anchor = box.querySelector('[data-user-block-part="username"], .cc-user-username-component, .user-username-component');
            mountFakeFlagAfter(anchor, anchor?.parentElement || box);
        });
    }
    if (wantAvatar) {
        const avatarImgs = document.querySelectorAll(
            '#board-layout-player-bottom .player-row-avatar img, ' +
            '#board-layout-player-bottom .player-avatar img, ' +
            '#board-layout-player-bottom .cc-avatar-component img, ' +
            '#board-layout-player-bottom img.cc-avatar-img, ' +
            '.player-bottom .player-avatar img, ' +
            '.player-bottom .cc-avatar-component img, ' +
            '.player-bottom img.cc-avatar-img, ' +
            '.playerbox-bottom .player-identity-avatar img, ' +
            'a[data-user-activity-key="profile"] .cc-avatar-component img, ' +
            'a[data-user-activity-key="profile"] img.cc-avatar-img, ' +
            '.sidebar-link[href*="/member/"] .cc-avatar-component img'
        );
        avatarImgs.forEach(img => {
            if (!img || img.classList?.contains?.("sf-fake-flag")) return;
            if (img.dataset.sfOrigSrc === undefined) {
                img.dataset.sfOrigSrc = img.getAttribute("src") || "";
                img.dataset.sfOrigSrcset = img.getAttribute("srcset") || "";
            }
            if (img.getAttribute("src") !== safeAvatar) img.setAttribute("src", safeAvatar);
            const wantSrcset = `${safeAvatar} 1x, ${safeAvatar} 2x`;
            if (img.getAttribute("srcset") !== wantSrcset) img.setAttribute("srcset", wantSrcset);
            img.dataset.sfUnblur = "1";
            const box = img.closest?.(".cc-avatar-component, .player-row-avatar, .player-identity-avatar");
            if (box) box.dataset.sfUnblur = "1";
        });
    }
}

const TITLE_FULL_NAMES = {
    GM:  "Grandmaster",
    IM:  "International Master",
    FM:  "FIDE Master",
    NM:  "National Master",
    CM:  "Candidate Master",
    WGM: "Woman Grandmaster",
    WIM: "Woman International Master",
    WFM: "Woman FIDE Master",
    WCM: "Woman Candidate Master",
    WNM: "Woman National Master",
    LM:  "Lichess Master"
};

let _titleTipAnchor = null;
let _titleTipScrollBound = false;

function ensureTitleTooltipStyles() {
    const id = "sf-cosmetic-styles";
    if (document.getElementById?.(id)) return;
    const target = document.head || document.documentElement;
    if (!target) return;
    const el = document.createElement("style");
    el.id = id;
    el.textContent = `
        .sf-title-tooltip {
            position: fixed !important;
            inset: auto !important;
            margin: 0 !important;
            padding: 0 !important;
            border: 0 !important;
            background: transparent !important;
            overflow: visible !important;
            pointer-events: none !important;
            z-index: 2147483000 !important;
            opacity: 0;
            transform: translate(-50%, -100%) translateY(4px);
            transition: opacity 200ms ease, transform 200ms ease;
        }
        .sf-title-tooltip.sf-visible {
            opacity: 1;
            transform: translate(-50%, -100%) translateY(0);
        }
        .sf-title-tooltip.sf-below {
            transform: translate(-50%, 0) translateY(-4px);
        }
        .sf-title-tooltip.sf-below.sf-visible {
            opacity: 1;
            transform: translate(-50%, 0) translateY(0);
        }
        .sf-title-tooltip-inner {
            position: relative;
            background: #262421;
            color: #fff;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, Helvetica, Arial, sans-serif;
            font-size: 12px;
            font-weight: 600;
            line-height: 1.25;
            padding: 6px 8px;
            border-radius: 4px;
            white-space: nowrap;
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45);
            letter-spacing: 0.01em;
        }
        .sf-title-tooltip-inner::after {
            content: "";
            position: absolute;
            left: 50%;
            top: 100%;
            transform: translateX(-50%);
            border: 5px solid transparent;
            border-top-color: #262421;
        }
        .sf-title-tooltip.sf-below .sf-title-tooltip-inner::after {
            top: auto;
            bottom: 100%;
            border-top-color: transparent;
            border-bottom-color: #262421;
        }
    `;
    target.appendChild(el);
}

function getTitleTooltipEl() {
    let tip = document.getElementById?.("sf-title-tooltip");
    if (!tip) {
        const host = document.body || document.documentElement;
        if (!host) return null;
        tip = document.createElement("div");
        tip.id = "sf-title-tooltip";
        tip.className = "sf-title-tooltip";
        tip.setAttribute?.("role", "tooltip");
        tip.setAttribute?.("popover", "manual");
        const inner = document.createElement("div");
        inner.className = "sf-title-tooltip-inner";
        tip.appendChild(inner);
        host.appendChild(tip);
    }
    return tip;
}

function positionTitleTooltip(anchor, tip) {
    if (!anchor || !tip || typeof anchor.getBoundingClientRect !== "function") return;
    const rect = anchor.getBoundingClientRect();
    if (!rect || (!rect.width && !rect.height)) return;
    const placeBelow = rect.top < 36;
    tip.classList?.toggle?.("sf-below", placeBelow);
    const rawLeft = rect.left + rect.width / 2;
    const vw = (typeof window !== "undefined" && window.innerWidth) ? window.innerWidth : 1280;
    const tipHalf = ((tip.firstChild?.getBoundingClientRect?.()?.width) || 64) / 2;
    const clampedLeft = Math.max(tipHalf + 8, Math.min(vw - tipHalf - 8, rawLeft));
    tip.style.left = `${Math.round(clampedLeft * 10) / 10}px`;
    tip.style.top = `${Math.round((placeBelow ? rect.bottom + 8 : rect.top - 8) * 10) / 10}px`;
}

function hideTitleTooltip() {
    _titleTipAnchor = null;
    const tip = document.getElementById?.("sf-title-tooltip");
    if (!tip) return;
    tip.classList?.remove?.("sf-visible");
    if (typeof tip.hidePopover === "function") {
        try { tip.hidePopover(); } catch (_) {}
    }
}

function showTitleTooltip(anchor) {
    if (!anchor) return;
    const full = anchor.dataset?.titleFull || TITLE_FULL_NAMES[String(anchor.textContent || "").trim()] || "";
    if (!full) { hideTitleTooltip(); return; }
    ensureTitleTooltipStyles();
    const tip = getTitleTooltipEl();
    if (!tip) return;
    const inner = tip.firstChild;
    if (inner && inner.textContent !== full) inner.textContent = full;
    _titleTipAnchor = anchor;
    if (typeof tip.showPopover === "function") {
        try { tip.showPopover(); } catch (_) {}
    }
    positionTitleTooltip(anchor, tip);
    tip.classList?.add?.("sf-visible");
}

function bindTitleTooltip(el, fullLabel) {
    if (!el) return;
    if (el.dataset) el.dataset.titleFull = fullLabel;
    el.setAttribute?.("aria-label", fullLabel);
    el.removeAttribute?.("title");
    if (el.dataset?.sfTipBound === "1" || typeof el.addEventListener !== "function") return;
    if (el.dataset) el.dataset.sfTipBound = "1";
    el.addEventListener("pointerenter", () => showTitleTooltip(el));
    el.addEventListener("mouseenter", () => showTitleTooltip(el));
    el.addEventListener("focus", () => showTitleTooltip(el));
    el.addEventListener("pointerleave", () => { if (_titleTipAnchor === el) hideTitleTooltip(); });
    el.addEventListener("mouseleave", () => { if (_titleTipAnchor === el) hideTitleTooltip(); });
    el.addEventListener("blur", () => { if (_titleTipAnchor === el) hideTitleTooltip(); });
    if (!_titleTipScrollBound && typeof window !== "undefined" && typeof window.addEventListener === "function") {
        _titleTipScrollBound = true;
        window.addEventListener("scroll", hideTitleTooltip, { passive: true, capture: true });
        window.addEventListener("resize", hideTitleTooltip, { passive: true });
    }
}

function clearCosmetics() {
    hideTitleTooltip();
    document.querySelectorAll(".sf-fake-title, .sf-fake-title-space, .sf-fake-flair, .sf-title-tooltip, #sf-cosmetic-styles").forEach(el => el.remove());
    document.querySelectorAll("[data-sf-hidden]").forEach(el => {
        delete el.dataset.sfHidden;
        el.style.removeProperty("display");
    });
    document.querySelectorAll("[data-sf-patron]").forEach(el => {
        delete el.dataset.sfPatron;
        el.classList.remove("patron");
        el.style.color = "";
    });
    clearStreamerIdentity();
}

function applyCosmetics() {
    const isPz = isPuzzlePage();
    const title = isPz ? "off" : (settings.fakeTitle || "off");
    const badge = isPz ? "off" : (settings.fakeMembership || "off");
    const fakeName = isPz ? "" : String(settings.streamerFakeName || "").trim();
    const fakeCountry = isPz ? "off" : String(settings.streamerFakeCountry || "off").trim();
    const fakeAvatar = isPz ? "" : sanitizeFakeAvatarUrl(settings.streamerFakeAvatar);
    const wantId = Boolean(fakeName || (fakeCountry && fakeCountry !== "off") || fakeAvatar);

    if (title === "off" && badge === "off" && !wantId) {
        if (state._cosmeticsActive) {
            clearCosmetics();
            state._cosmeticsActive = false;
        }
        state._lastCosmeticKey = "";
        return;
    }
    const avSig = fakeAvatar ? `${fakeAvatar.length}:${fakeAvatar.slice(0, 24)}:${fakeAvatar.slice(-24)}` : "";
    const cKey = `${title}|${badge}|${fakeName}|${fakeCountry}|${avSig}`;
    const now = performance.now();
    if (state._lastCosmeticKey === cKey && state._lastCosmeticsAt && (now - state._lastCosmeticsAt) < 600) return;

    state._lastCosmeticKey = cKey;
    state._lastCosmeticsAt = now;
    state._cosmeticsActive = true;

    if (wantId) {
        applyStreamerIdentity(fakeName, fakeCountry, fakeAvatar);
    } else {
        clearStreamerIdentity();
    }

    if (title === "off" && badge === "off") {
        hideTitleTooltip();
        document.querySelectorAll(".sf-fake-title, .sf-fake-title-space, .sf-fake-flair, .sf-title-tooltip").forEach(el => el.remove());
        document.querySelectorAll("[data-sf-hidden]").forEach(el => {
            delete el.dataset.sfHidden;
            el.style.removeProperty("display");
        });
        document.querySelectorAll("[data-sf-patron]").forEach(el => {
            delete el.dataset.sfPatron;
            el.classList.remove("patron");
            el.style.color = "";
        });
        return;
    }

    if (isCgSite()) {
        const ruser = document.querySelector(".round__app .ruser-bottom");
        const links = [];
        if (ruser) {
            const a = ruser.querySelector("a.user-link");
            if (a) links.push(a);
        }
        const myUser = (document.body.dataset.username || "").trim().toLowerCase();
        if (myUser) {
            document.querySelectorAll(".game__meta__players .user-link").forEach(a => {
                const txt = a.childNodes?.[0]?.textContent?.trim()?.toLowerCase() || a.textContent.trim().toLowerCase();
                if (txt === myUser || txt.endsWith(" " + myUser)) links.push(a);
            });
        }
        for (const link of links) {
            if (title !== "off") {
                link.querySelectorAll(".utitle:not(.sf-fake-title)").forEach(el => {
                    el.dataset.sfHidden = "1";
                    el.style.setProperty("display", "none", "important");
                });
                let tEl = link.querySelector(".sf-fake-title");
                if (!tEl) {
                    tEl = document.createElement("span");
                    tEl.className = "utitle sf-fake-title";
                    const sp = document.createElement("span");
                    sp.className = "sf-fake-title-space";
                    sp.textContent = " ";
                    link.insertBefore(sp, link.firstChild);
                    link.insertBefore(tEl, sp);
                }
                if (tEl.textContent !== title) tEl.textContent = title;
                const fullLbl = TITLE_FULL_NAMES[title] || title;
                if (tEl.title !== fullLbl) tEl.title = fullLbl;
            } else {
                link.querySelectorAll(".sf-fake-title, .sf-fake-title-space").forEach(el => el.remove());
                link.querySelectorAll("[data-sf-hidden]").forEach(el => {
                    delete el.dataset.sfHidden;
                    el.style.removeProperty("display");
                });
            }
        }
        if (ruser) {
            const lineEl = ruser.querySelector("i.line");
            if (lineEl) {
                if (badge === "patron") {
                    if (!lineEl.classList.contains("patron") || lineEl.dataset.sfPatron === "1") {
                        lineEl.dataset.sfPatron = "1";
                        lineEl.classList.add("patron");
                        lineEl.style.color = "#d59020";
                        lineEl.title = "Lichess Patron";
                    }
                } else if (lineEl.dataset.sfPatron === "1") {
                    delete lineEl.dataset.sfPatron;
                    lineEl.classList.remove("patron");
                    lineEl.style.color = "";
                    lineEl.removeAttribute("title");
                }
            }
        }
        return;
    }

    const blocks = document.querySelectorAll("#board-layout-player-bottom .cc-user-block-component, .player-bottom .cc-user-block-component, #board-layout-player-bottom .user-tagline-compact-theatre, .player-bottom .user-tagline-compact-theatre");
    const targets = blocks.length ? blocks : document.querySelectorAll("#board-layout-player-bottom .user-tagline-component, .player-bottom .user-tagline-component, .playerbox-bottom .player-identity-player");
    const ccIcons = {
        diamond:  "https://images.chesscomfiles.com/chess-flair/membership_icons/diamond_traditional.svg",
        platinum: "https://images.chesscomfiles.com/chess-flair/membership_icons/diamond_blue.svg",
        gold:     "https://images.chesscomfiles.com/chess-flair/membership_icons/crown_gold.svg"
    };

    targets.forEach(block => {
        if (title !== "off") {
            block.querySelectorAll(".cc-user-title-component:not(.sf-fake-title)").forEach(el => {
                el.dataset.sfHidden = "1";
                el.style.setProperty("display", "none", "important");
            });
            let tEl = block.querySelector(".sf-fake-title");
            if (!tEl) {
                tEl = document.createElement("div");
                tEl.className = "cc-user-title-component cc-text-x-small-bold sf-fake-title";
                tEl.style.color = "white";
                block.insertBefore(tEl, block.firstChild);
            }
            if (tEl.textContent !== title) tEl.textContent = title;
            ensureTitleTooltipStyles();
            bindTitleTooltip(tEl, TITLE_FULL_NAMES[title] || title);
            if (_titleTipAnchor === tEl) showTitleTooltip(tEl);
        } else {
            hideTitleTooltip();
            block.querySelectorAll(".sf-fake-title").forEach(el => el.remove());
            document.querySelectorAll(".sf-title-tooltip").forEach(el => el.remove());
            block.querySelectorAll("[data-sf-hidden]").forEach(el => {
                delete el.dataset.sfHidden;
                el.style.removeProperty("display");
            });
        }

        const iconUrl = ccIcons[badge];
        if (iconUrl) {
            let fEl = block.querySelector(".sf-fake-flair");
            if (!fEl) {
                fEl = document.createElement("img");
                fEl.className = "flair-rpc-component flair-rpc-small sf-fake-flair";
                fEl.width = 16;
                fEl.height = 16;
                const uEl = block.querySelector(".cc-user-username-component, [data-user-block-part='username']");
                if (uEl && uEl.parentElement === block) {
                    uEl.insertAdjacentElement("afterend", fEl);
                } else {
                    block.appendChild(fEl);
                }
            }
            if (fEl.src !== iconUrl) fEl.src = iconUrl;
        } else {
            block.querySelectorAll(".sf-fake-flair").forEach(el => el.remove());
        }
    });
}

const AD_HOST_RE = /(?:googlesyndication|doubleclick\.net|googleadservices|adservice\.google|amazon-adsystem|rubiconproject|pubmatic|criteo|openx\.net|taboola|outbrain|adnxs\.com|prebid|adthrive|mediavine|adsrvr|moatads|safeframe)/i;

const AD_BLOCK_SELECTORS = [
    "#board-layout-ad",
    ".board-layout-ad",
    "#sidebar-ad",
    '[id^="sidebar-ad"]',
    ".skyscraper-ad-component",
    ".skyscraper-ad-slot",
    '[class*="skyscraper-ad"]',
    '[id^="skyscraper-"]',
    ".game-over-ad-component",
    ".game-over-ad-slot",
    ".game-over-ad-button-container",
    '[class*="game-over-ad-component"]',
    '[class*="game-over-ad-slot"]',
    '[class*="game-over-ad-button"]',
    '[id^="gameover-"]',
    ".ad-upgrade-link-monetization-button",
    ".ad-upgrade-link-link-height",
    ".ad-upgrade-link-component",
    '[class*="ad-upgrade-link"]',
    'a[href*="/no-ads"]',
    'a[href*="no_ads"]',
    'a[href*="remove-ads"]',
    'a[href*="utm_medium=no_ads"]',
    ".ad-slot",
    ".ad-unit",
    ".ad-box",
    ".ad-wrapper",
    ".ad-container",
    ".ad-banner",
    ".ad-component",
    ".ad-overlay",
    ".ad-modal",
    ".advertisement",
    '[class*="sidebar-ad"]',
    '[class*="leaderboard-ad"]',
    '[class*="banner-ad"]',
    '[class*="rectangle-ad"]',
    '[class*="sticky-ad"]',
    '[class*="anchor-ad"]',
    '[class*="video-ad"]',
    '[class*="display-ad"]',
    '[class*="inline-ad"]',
    '[class*="mobile-ad"]',
    '[class*="tablet-ad"]',
    '[class*="native-ad"]',
    '[class*="interstitial-ad"]',
    '[class*="footer-ad"]',
    '[class*="header-ad"]',
    '[class*="ad-wrapper"]',
    '[class*="ad-container"]',
    '[class*="ad-slot"]',
    '[class*="ad-unit"]',
    '[class*="ad-box"]',
    '[class*="ad-banner"]',
    '[class*="outbrain"]',
    '[class*="taboola"]',
    '[id^="div-gpt-ad"]',
    '[id^="google_ads_"]',
    '[id*="google_ads_iframe"]',
    '[name^="google_ads_iframe_"]',
    'iframe[id*="google_ads"]',
    'iframe[name*="google_ads"]',
    'iframe[title*="ad content" i]',
    'iframe[title*="advertisement" i]',
    'iframe[aria-label*="advertisement" i]',
    'iframe[src*="safeframe"]',
    'iframe[src*="googlesyndication"]',
    'iframe[src*="doubleclick.net"]',
    'iframe[src*="googleadservices"]',
    'iframe[src*="adservice.google"]',
    'iframe[src*="amazon-adsystem"]',
    'iframe[src*="rubiconproject"]',
    'iframe[src*="pubmatic"]',
    'iframe[src*="criteo"]',
    'iframe[src*="openx.net"]',
    'iframe[src*="taboola"]',
    'iframe[src*="outbrain"]',
    'iframe[src*="adnxs.com"]',
    'iframe[src*="prebid"]',
    'iframe[src*="mediavine"]',
    'iframe[src*="adthrive"]',
    'iframe[src*="adsrvr"]',
    'iframe[src*="moatads"]',
    'script[src*="googlesyndication"]',
    'script[src*="doubleclick.net"]',
    'script[src*="googleadservices"]',
    'script[src*="adservice.google"]',
    'script[src*="amazon-adsystem"]',
    'script[src*="rubiconproject"]',
    'script[src*="pubmatic"]',
    'script[src*="criteo"]',
    'script[src*="openx.net"]',
    'script[src*="taboola"]',
    'script[src*="outbrain"]',
    'script[src*="adnxs.com"]',
    'script[src*="prebid"]',
    'script[src*="adthrive"]',
    'script[src*="mediavine"]',
    'script[src*="adsrvr"]',
    'script[src*="moatads"]',
    'link[href*="googlesyndication"]',
    'link[href*="doubleclick.net"]',
    'link[href*="googleadservices"]',
    'link[href*="amazon-adsystem"]',
    "[data-google-query-id]",
    "[data-google-container-id]",
    "[data-ad-slot]",
    "[data-ad-unit]",
    "[data-ad-name]",
    "ins.adsbygoogle"
];

const AD_SIDECAR_SEL = ".game-over-ad-sidecar-component";
const AD_BLOCK_COMBINED_SEL = AD_BLOCK_SELECTORS.join(", ");

function stubGoogleAdApis() {
    try {
        const win = (typeof unsafeWindow !== "undefined" && unsafeWindow) ? unsafeWindow : window;
        if (!win || win._sfGptStubbed) return;
        const noop = () => {};
        const noopSlot = {
            addService: () => noopSlot,
            setTargeting: () => noopSlot,
            setCollapseEmptyDiv: () => noopSlot,
            defineSizeMapping: () => noopSlot
        };
        const noopPubads = {
            addEventListener: noop,
            removeEventListener: noop,
            setTargeting: noop,
            clearTargeting: noop,
            enableSingleRequest: noop,
            collapseEmptyDivs: noop,
            disableInitialLoad: noop,
            refresh: noop,
            setPrivacySettings: noop,
            setRequestNonPersonalizedAds: noop,
            getSlots: () => []
        };
        const existing = win.googletag;
        if (!existing || !existing.apiReady) {
            win._sfGptStubbed = true;
            const prevCmd = Array.isArray(existing?.cmd) ? existing.cmd : [];
            win.googletag = {
                apiReady: true,
                cmd: { push: (fn) => { if (typeof fn === "function") try { fn(); } catch (_) {} return 0; } },
                defineSlot: () => noopSlot,
                defineOutOfPageSlot: () => noopSlot,
                destroySlots: () => true,
                display: noop,
                enableServices: noop,
                pubads: () => noopPubads,
                sizeMapping: () => ({ addSize() { return this; }, build: () => [] }),
                enums: { OutOfPageFormat: {} }
            };
            for (const fn of prevCmd) {
                if (typeof fn === "function") try { fn(); } catch (_) {}
            }
        }
    } catch (_) {}
}

function injectAdBlockStyles() {
    const id = "sf-adblock-styles";
    if (state._adStylesEl?.isConnected) return true;
    const existing = document.getElementById(id);
    if (existing) {
        state._adStylesEl = existing;
        return true;
    }
    const target = document.head || document.documentElement;
    if (!target) return false;
    const el = document.createElement("style");
    el.id = id;
    state._adStylesEl = el;
    el.textContent = `
        :root, body, .layout-with-ad, .board-layout-main {
            --ad-width: 0px !important;
            --board-layout-ad-width: 0px !important;
            --skyscraper-width: 0px !important;
            --sidebar-ad-width: 0px !important;
        }
        ${AD_BLOCK_COMBINED_SEL},
        ${AD_SIDECAR_SEL}:empty,
        ${AD_SIDECAR_SEL}:not(:has(button, a:not([href*="/no-ads"]):not([href*="no_ads"]))) {
            display: none !important;
            visibility: hidden !important;
            width: 0 !important;
            height: 0 !important;
            min-width: 0 !important;
            min-height: 0 !important;
            max-width: 0 !important;
            max-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            border: 0 !important;
            overflow: hidden !important;
            pointer-events: none !important;
            flex: 0 0 0 !important;
        }
        #board-layout-ad,
        .board-layout-ad {
            grid-area: unset !important;
            position: fixed !important;
        }
    `;
    target.appendChild(el);
    return true;
}

function isDirectAdNode(node) {
    if (!node || node.nodeType !== 1) return false;
    if (node === state._shadowMount || node === state._simCursorMount) return false;
    const tag = String(node.tagName || "").toUpperCase();
    if (tag === "SCRIPT" || tag === "IFRAME" || tag === "LINK") {
        const src = String(node.src || node.href || node.getAttribute?.("src") || node.getAttribute?.("href") || "");
        if (src && AD_HOST_RE.test(src)) return true;
    }
    const id = String(node.id || "");
    if (/^(board-layout-ad|sidebar-ad|skyscraper-|gameover-|div-gpt-ad|google_ads_)/.test(id) || id.includes("google_ads_iframe")) return true;
    return false;
}

function removeAdsFromDom() {
    let removed = 0;
    try {
        const nodes = document.querySelectorAll(AD_BLOCK_COMBINED_SEL);
        for (const el of nodes) {
            if (!el || el === state._shadowMount || el === state._simCursorMount) continue;
            if (el.isConnected !== false) {
                el.remove();
                removed++;
            }
        }
        const sidecars = document.querySelectorAll(AD_SIDECAR_SEL);
        for (const sc of sidecars) {
            if (!sc || sc === state._shadowMount || sc === state._simCursorMount) continue;
            const hasRealAction = Boolean(sc.querySelector('button, a:not([href*="/no-ads"]):not([href*="no_ads"])'));
            if (!hasRealAction) {
                sc.remove();
                removed++;
            }
        }
    } catch (_) {}
    return removed;
}

const _AD_SWEEP_TAGS = new Set(["DIV", "ASIDE", "SECTION", "IFRAME", "INS", "SCRIPT", "LINK", "A"]);
let _adObserver = null;
let _adSweepTimer = 0;
let _adLastSweepAt = 0;
function initAdRemover() {
    stubGoogleAdApis();
    injectAdBlockStyles();
    if (isCgSite() || (typeof location !== "undefined" && /(?:^|\.)worldchess\.com$/i.test(String(location.hostname || "")))) {
        return;
    }
    removeAdsFromDom();
    _adLastSweepAt = performance.now();
    if (_adObserver || typeof MutationObserver !== "function") return;
    const root = document.documentElement || document.body;
    if (!root) return;
    try {
        _adObserver = new MutationObserver((mutations) => {
            let needSweep = false;
            for (const m of mutations) {
                if (!m.addedNodes || !m.addedNodes.length) continue;
                if (m.target === state._shadowMount || m.target === state._simCursorMount) continue;
                for (const n of m.addedNodes) {
                    if (!n || n.nodeType !== 1 || n === state._shadowMount || n === state._simCursorMount) continue;
                    if (isDirectAdNode(n)) {
                        try { n.remove(); } catch (_) {}
                        continue;
                    }
                    if (!needSweep && _AD_SWEEP_TAGS.has(String(n.tagName || "").toUpperCase())) {
                        needSweep = true;
                    }
                }
            }
            if (!needSweep || _adSweepTimer) return;
            const elapsed = performance.now() - _adLastSweepAt;
            const delay = Math.max(350, 2000 - elapsed);
            _adSweepTimer = setTimeout(() => {
                _adSweepTimer = 0;
                if (typeof document !== "undefined" && document.hidden) return;
                _adLastSweepAt = performance.now();
                injectAdBlockStyles();
                removeAdsFromDom();
            }, delay);
        });
        _adObserver.observe(root, { childList: true, subtree: true });
    } catch (_) {}
}

Object.assign(exports, {
    STREAMER_COUNTRIES,
    TITLE_FULL_NAMES,
    AD_BLOCK_SELECTORS,
    sanitizeFakeAvatarUrl,
    getFlagCdnUrl,
    loadFlagDataUri,
    isUiTargetHidden,
    isStreamerHideOverlays,
    isOverlayHidden,
    applyStreamerMode,
    clearStreamerIdentity,
    clearCosmetics,
    applyCosmetics,
    injectAdBlockStyles,
    removeAdsFromDom,
    initAdRemover
});
