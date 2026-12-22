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

const STRIPE_FLAGS = {
    DE: ["h", "#111111", "#dd0000", "#ffce00"],
    NL: ["h", "#ae1c28", "#ffffff", "#21468b"],
    RU: ["h", "#ffffff", "#0039a6", "#d52b1e"],
    AT: ["h", "#ed2939", "#ffffff", "#ed2939"],
    FR: ["v", "#002395", "#ffffff", "#ed2939"],
    IT: ["v", "#009246", "#ffffff", "#ce2b37"],
    BE: ["v", "#111111", "#fae042", "#ed2939"],
    IE: ["v", "#169b62", "#ffffff", "#ff883e"],
    MX: ["v", "#006847", "#ffffff", "#ce1126"],
    ES: ["h4", "#aa151b", "#f1bf00", "#aa151b"],
    AR: ["h", "#74acdf", "#ffffff", "#74acdf"],
    IN: ["h", "#ff9933", "#ffffff", "#138808"],
    EG: ["h", "#ce1126", "#ffffff", "#111111"],
    UA: ["h2", "#005bbb", "#ffd500"],
    PL: ["h2", "#ffffff", "#dc143c"],
    ID: ["h2", "#ce1126", "#ffffff"],
    PT: ["v2", "#006600", "#ff0000"],
    CA: ["v3", "#ff0000", "#ffffff", "#ff0000"]
};

function buildFlagSvg(rawCode) {
    const code = String(rawCode || "").trim().toUpperCase();
    const wrap = (inner) => `<svg viewBox="0 0 24 16" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${inner}</svg>`;
    if (STRIPE_FLAGS[code]) {
        const spec = STRIPE_FLAGS[code];
        if (spec[0] === "h") return wrap(`<rect width="24" height="5.4" fill="${spec[1]}"/><rect y="5.3" width="24" height="5.4" fill="${spec[2]}"/><rect y="10.6" width="24" height="5.4" fill="${spec[3]}"/>`);
        if (spec[0] === "h4") return wrap(`<rect width="24" height="4" fill="${spec[1]}"/><rect y="4" width="24" height="8" fill="${spec[2]}"/><rect y="12" width="24" height="4" fill="${spec[3]}"/>`);
        if (spec[0] === "h2") return wrap(`<rect width="24" height="8" fill="${spec[1]}"/><rect y="8" width="24" height="8" fill="${spec[2]}"/>`);
        if (spec[0] === "v") return wrap(`<rect width="8" height="16" fill="${spec[1]}"/><rect x="8" width="8" height="16" fill="${spec[2]}"/><rect x="16" width="8" height="16" fill="${spec[3]}"/>`);
        if (spec[0] === "v2") return wrap(`<rect width="9.6" height="16" fill="${spec[1]}"/><rect x="9.6" width="14.4" height="16" fill="${spec[2]}"/>`);
        if (spec[0] === "v3") return wrap(`<rect width="6" height="16" fill="${spec[1]}"/><rect x="6" width="12" height="16" fill="${spec[2]}"/><rect x="18" width="6" height="16" fill="${spec[3]}"/><circle cx="12" cy="8" r="2.6" fill="${spec[1]}"/>`);
    }
    if (code === "US") return wrap(`<rect width="24" height="16" fill="#fff"/><path d="M0 0h24v1.23H0zm0 2.46h24v1.23H0zm0 2.46h24v1.23H0zm0 2.46h24v1.23H0zm0 2.46h24v1.23H0zm0 2.46h24v1.23H0zm0 2.46h24V16H0z" fill="#b22234"/><rect width="10.5" height="8.6" fill="#3c3b6e"/>`);
    if (code === "GB") return wrap(`<rect width="24" height="16" fill="#012169"/><path d="M0 0l24 16M24 0L0 16" stroke="#fff" stroke-width="3.2"/><path d="M0 0l24 16M24 0L0 16" stroke="#c8102e" stroke-width="1.6"/><path d="M12 0v16M0 8h24" stroke="#fff" stroke-width="4.4"/><path d="M12 0v16M0 8h24" stroke="#c8102e" stroke-width="2.6"/>`);
    if (code === "JP") return wrap(`<rect width="24" height="16" fill="#fff"/><circle cx="12" cy="8" r="4.6" fill="#bc002d"/>`);
    if (code === "KR") return wrap(`<rect width="24" height="16" fill="#fff"/><circle cx="12" cy="8" r="4.2" fill="#cd2e3a"/><path d="M7.8 8a4.2 4.2 0 0 0 8.4 0z" fill="#0047a0"/>`);
    if (code === "CH") return wrap(`<rect width="24" height="16" fill="#da291c"/><rect x="10.2" y="3" width="3.6" height="10" fill="#fff"/><rect x="7" y="6.2" width="10" height="3.6" fill="#fff"/>`);
    if (code === "SE") return wrap(`<rect width="24" height="16" fill="#006aa7"/><rect x="7" width="3" height="16" fill="#fecc00"/><rect y="6.5" width="24" height="3" fill="#fecc00"/>`);
    if (code === "NO") return wrap(`<rect width="24" height="16" fill="#ba0c2f"/><rect x="6.5" width="4" height="16" fill="#fff"/><rect y="6" width="24" height="4" fill="#fff"/><rect x="7.5" width="2" height="16" fill="#00205b"/><rect y="7" width="24" height="2" fill="#00205b"/>`);
    if (code === "DK") return wrap(`<rect width="24" height="16" fill="#c8102e"/><rect x="7" width="3" height="16" fill="#fff"/><rect y="6.5" width="24" height="3" fill="#fff"/>`);
    if (code === "FI") return wrap(`<rect width="24" height="16" fill="#fff"/><rect x="7" width="3.6" height="16" fill="#003580"/><rect y="6.2" width="24" height="3.6" fill="#003580"/>`);
    if (code === "BR") return wrap(`<rect width="24" height="16" fill="#009c3b"/><polygon points="12,2 21,8 12,14 3,8" fill="#ffdf00"/><circle cx="12" cy="8" r="3.4" fill="#002776"/>`);
    if (code === "CN") return wrap(`<rect width="24" height="16" fill="#de2910"/><circle cx="5.2" cy="4.8" r="2.2" fill="#ffde00"/>`);
    if (code === "VN") return wrap(`<rect width="24" height="16" fill="#da251d"/><polygon points="12,3.4 13.4,7.4 17.6,7.4 14.2,9.8 15.5,13.6 12,11.2 8.5,13.6 9.8,9.8 6.4,7.4 10.6,7.4" fill="#ffff00"/>`);
    if (code === "TR") return wrap(`<rect width="24" height="16" fill="#e30a17"/><circle cx="10" cy="8" r="4" fill="#fff"/><circle cx="11.2" cy="8" r="3.2" fill="#e30a17"/><circle cx="14.7" cy="8" r="1.2" fill="#fff"/>`);
    if (code === "SA") return wrap(`<rect width="24" height="16" fill="#006c35"/><rect x="6" y="6.4" width="12" height="1.5" rx="0.7" fill="#fff"/><rect x="7" y="9.8" width="10" height="1.1" rx="0.5" fill="#fff"/>`);
    if (code === "IL") return wrap(`<rect width="24" height="16" fill="#fff"/><rect y="1.8" width="24" height="2" fill="#0038b8"/><rect y="12.2" width="24" height="2" fill="#0038b8"/><polygon points="12,4.8 15,10.2 9,10.2" fill="none" stroke="#0038b8" stroke-width="1"/>`);
    if (code === "AU" || code === "NZ") return wrap(`<rect width="24" height="16" fill="#00008b"/><rect width="10" height="8" fill="#012169"/><path d="M0 0l10 8M10 0L0 8" stroke="#fff" stroke-width="1.3"/><path d="M5 0v8M0 4h10" stroke="#c8102e" stroke-width="1.6"/><circle cx="17.5" cy="5.5" r="1.1" fill="${code === "NZ" ? "#cc142b" : "#fff"}"/><circle cx="19" cy="11" r="1.2" fill="${code === "NZ" ? "#cc142b" : "#fff"}"/><circle cx="15.5" cy="11.5" r="0.9" fill="${code === "NZ" ? "#cc142b" : "#fff"}"/>`);
    if (code === "ZA") return wrap(`<rect width="24" height="8" fill="#e03c31"/><rect y="8" width="24" height="8" fill="#001489"/><path d="M0 0l9 8-9 8V0z" fill="#111"/><path d="M0 0l10 8H24M0 16l10-8" stroke="#007749" stroke-width="3" fill="none"/>`);
    if (code === "PH") return wrap(`<rect width="24" height="8" fill="#0038a8"/><rect y="8" width="24" height="8" fill="#ce1126"/><polygon points="0,0 10.5,8 0,16" fill="#fff"/><circle cx="3.8" cy="8" r="1.8" fill="#fcd116"/>`);
    if (code === "INT") return wrap(`<rect width="24" height="16" fill="#1f6feb"/><circle cx="12" cy="8" r="5" fill="none" stroke="#fff" stroke-width="1.2"/><ellipse cx="12" cy="8" rx="2.3" ry="5" fill="none" stroke="#fff" stroke-width="1"/><line x1="7" y1="8" x2="17" y2="8" stroke="#fff" stroke-width="1"/>`);
    return wrap(`<rect width="24" height="16" fill="#334155"/><text x="12" y="11" text-anchor="middle" fill="#f8fafc" font-size="8" font-family="ui-monospace,monospace" font-weight="800">${code.replace(/[^A-Z0-9]/g, "").slice(0, 3) || "??"}</text>`);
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
    const hideActive = !isPuzzlePage() && Boolean(settings.streamerMode) && stylePref !== "off";
    const hasFakeId = !isPuzzlePage() && Boolean(settings.streamerMode) && (String(settings.streamerFakeName || "").trim() || (settings.streamerFakeCountry && settings.streamerFakeCountry !== "off"));
    const active = hideActive || hasFakeId;
    const key = `${hideActive ? stylePref : "off"}|${hasFakeId ? 1 : 0}`;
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
        #board-layout-player-bottom [data-user-block-part="flag"]:not([data-sf-unblur="1"]),
        #board-layout-player-top [data-user-block-part="title"],
        #board-layout-player-bottom [data-user-block-part="title"],
        #board-layout-player-top .player-row-avatar,
        #board-layout-player-bottom .player-row-avatar,
        #board-layout-player-top .cc-avatar-component,
        #board-layout-player-bottom .cc-avatar-component,
        [data-test-element="user-tagline-username"]:not([data-sf-unblur="1"]),
        .cc-user-username-component:not([data-sf-unblur="1"]),
        .cc-user-rating-white,
        .cc-user-rating-black,
        .cc-country-flag-component:not([data-sf-unblur="1"]),
        .cc-user-title-component,
        .user-tagline-component .user-username-component:not([data-sf-unblur="1"]),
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
        .round__app .ruser .utitle,
        .round__app .ruser .uflair,
        .game__meta__players .user-link:not([data-sf-unblur="1"]),
        .game__meta__players rating,
        .game__meta__players .uflair,
        #user_tag:not([data-sf-unblur="1"]),
        .crosstable .user-link:not([data-sf-unblur="1"]),
        .mchat__messages .user-link {
            ${effectCss}
        }
    ` : "";
    const css = `${hideRules}
        [data-sf-unblur="1"] {
            filter: none !important;
            opacity: 1 !important;
            visibility: visible !important;
            user-select: auto !important;
        }
        .sf-fake-flag {
            display: inline-flex !important;
            align-items: center !important;
            justify-content: center !important;
            width: 18px !important;
            height: 12px !important;
            margin: 0 4px !important;
            border-radius: 2px !important;
            overflow: hidden !important;
            vertical-align: middle !important;
            flex-shrink: 0 !important;
            box-shadow: 0 0 0 1px rgba(255,255,255,0.22) !important;
        }
        .sf-fake-flag svg { width: 100% !important; height: 100% !important; display: block !important; }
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
        el.style.display = "";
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
            el.style.display = "";
        });
    }

    const mountFakeFlagAfter = (anchorEl, parentEl) => {
        if (!parentEl || !wantFlag) return;
        let fl = parentEl.querySelector(".sf-fake-flag");
        if (!fl) {
            fl = document.createElement("span");
            fl.className = "sf-fake-flag";
            fl.dataset.sfUnblur = "1";
            if (anchorEl && anchorEl.parentElement === parentEl) {
                anchorEl.insertAdjacentElement("afterend", fl);
            } else {
                parentEl.appendChild(fl);
            }
        }
        if (fl.dataset.code !== fakeCountry) {
            fl.dataset.code = fakeCountry;
            fl.title = (STREAMER_COUNTRIES.find(c => c.code === fakeCountry)?.label) || fakeCountry;
            fl.innerHTML = buildFlagSvg(fakeCountry);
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
                    el.style.display = "none";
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
            '.player-bottom .cc-user-username-component, ' +
            '.player-bottom .user-username-component, ' +
            '#board-layout-player-bottom .user-tagline-component .user-username-component, ' +
            'a[data-user-activity-key="profile"] .sidebar-link-text'
        );
        nameEls.forEach(el => {
            replaceTextPreservingChildren(el, fakeName);
            const sideA = el.closest?.('a[data-user-activity-key="profile"]');
            if (sideA) sideA.dataset.sfUnblur = "1";
        });
    }
    if (wantFlag) {
        const botContainers = document.querySelectorAll("#board-layout-player-bottom .cc-user-block-component, .player-bottom .cc-user-block-component");
        const flagContainers = botContainers.length ? botContainers : document.querySelectorAll("#board-layout-player-bottom .user-tagline-component, .player-bottom .user-tagline-component, #board-layout-player-bottom");
        flagContainers.forEach(box => {
            let anchor = null;
            box.querySelectorAll('[data-user-block-part="flag"], .cc-country-flag-component, .country-flags-component').forEach(el => {
                if (!el.classList.contains("sf-fake-flag")) {
                    el.dataset.sfFlagHidden = "1";
                    el.style.display = "none";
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
        el.style.display = "";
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
    const title = (settings.streamerMode || isPz) ? "off" : (settings.fakeTitle || "off");
    const badge = (settings.streamerMode || isPz) ? "off" : (settings.fakeMembership || "off");
    const fakeName = (settings.streamerMode && !isPz) ? String(settings.streamerFakeName || "").trim() : "";
    const fakeCountry = (settings.streamerMode && !isPz) ? String(settings.streamerFakeCountry || "off").trim() : "off";
    const wantId = Boolean(fakeName || (fakeCountry && fakeCountry !== "off"));

    if (title === "off" && badge === "off" && !wantId) {
        if (state._cosmeticsActive) {
            clearCosmetics();
            state._cosmeticsActive = false;
        }
        state._lastCosmeticKey = "";
        return;
    }
    const cKey = `${title}|${badge}|${fakeName}|${fakeCountry}|${settings.streamerMode ? 1 : 0}`;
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
            el.style.display = "";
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
                    el.style.display = "none";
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
                    el.style.display = "";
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

    const blocks = document.querySelectorAll("#board-layout-player-bottom .cc-user-block-component, .player-bottom .cc-user-block-component");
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
                el.style.display = "none";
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
                el.style.display = "";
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
    buildFlagSvg,
    isUiTargetHidden,
    isStreamerHideOverlays,
    isOverlayHidden,
    applyStreamerMode,
    clearStreamerIdentity,
    clearCosmetics,
    applyCosmetics
});
