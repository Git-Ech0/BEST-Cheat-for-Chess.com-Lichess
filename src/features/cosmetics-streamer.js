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

function applyStreamerMode() {
    const id = "sf-streamer-styles";
    const stylePref = settings.streamerStyle || "blur";
    const isPz = isPuzzlePage();
    const hideActive = !isPz && Boolean(settings.streamerMode) && stylePref !== "off";
    const hasFakeCos = !isPz && Boolean(
        String(settings.streamerFakeName || "").trim() ||
        (settings.streamerFakeCountry && settings.streamerFakeCountry !== "off") ||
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
        #board-layout-player-bottom .player-row-avatar,
        #board-layout-player-top .cc-avatar-component,
        #board-layout-player-bottom .cc-avatar-component,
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
        a[data-user-activity-key="profile"] .cc-avatar-component,
        a[data-user-activity-key="profile"] .sidebar-link-text:not([data-sf-unblur="1"]),
        .sidebar-link[href*="/member/"]:not([data-sf-unblur="1"]),
        .sidebar-link[href*="/member/"] .cc-avatar-component,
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

function applyStreamerIdentity(fakeName, fakeCountry) {
    const cg = isCgSite();
    const wantName = Boolean(fakeName);
    const wantFlag = Boolean(fakeCountry && fakeCountry !== "off");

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
        const flagContainers = botContainers.length ? botContainers : document.querySelectorAll("#board-layout-player-bottom .user-tagline-component, .player-bottom .user-tagline-component, #board-layout-player-bottom");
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
}

function clearCosmetics() {
    document.querySelectorAll(".sf-fake-title, .sf-fake-title-space, .sf-fake-flair, #sf-cosmetic-styles").forEach(el => el.remove());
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
    const wantId = Boolean(fakeName || (fakeCountry && fakeCountry !== "off"));

    if (title === "off" && badge === "off" && !wantId) {
        if (state._cosmeticsActive) {
            clearCosmetics();
            state._cosmeticsActive = false;
        }
        state._lastCosmeticKey = "";
        return;
    }
    const cKey = `${title}|${badge}|${fakeName}|${fakeCountry}`;
    const now = performance.now();
    if (state._lastCosmeticKey === cKey && state._lastCosmeticsAt && (now - state._lastCosmeticsAt) < 600) return;

    state._lastCosmeticKey = cKey;
    state._lastCosmeticsAt = now;
    state._cosmeticsActive = true;

    if (wantId) {
        applyStreamerIdentity(fakeName, fakeCountry);
    } else {
        clearStreamerIdentity();
    }

    if (title === "off" && badge === "off") {
        document.querySelectorAll(".sf-fake-title, .sf-fake-title-space, .sf-fake-flair").forEach(el => el.remove());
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
    const targets = blocks.length ? blocks : document.querySelectorAll("#board-layout-player-bottom .user-tagline-component, .player-bottom .user-tagline-component");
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
        } else {
            block.querySelectorAll(".sf-fake-title").forEach(el => el.remove());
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

Object.assign(exports, {
    STREAMER_COUNTRIES,
    getFlagCdnUrl,
    loadFlagDataUri,
    isUiTargetHidden,
    isStreamerHideOverlays,
    isOverlayHidden,
    applyStreamerMode,
    clearStreamerIdentity,
    clearCosmetics,
    applyCosmetics
});
