// ============================================================================
// BEST Cheat for Chess.com & Lichess v19.5.5 — 05-features.js
// Streamer Cosmetics, Studio Mods, Background Music & Game History Replay
// Generated from src/ by scripts/build.mjs (unminified, readable source).
// ============================================================================
(function () {
    "use strict";

    const __BC = (typeof globalThis !== "undefined" ? globalThis : window).__BEST_CHESS_MODULES__;
    if (!__BC) throw new Error("[BestChess] Module registry not initialized (load 01-core.js first).");

    // --- module: features/cosmetics-streamer.js ---
    __BC.define("features/cosmetics-streamer.js", function (module, exports, require) {
        const { state, settings } = require("core/state.js");
        const { isCgSite, isPuzzlePage } = require("core/config.js");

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
    });

    // --- module: features/studio-mods.js ---
    __BC.define("features/studio-mods.js", function (module, exports, require) {
        const { state, settings } = require("core/state.js");
        const { hexToRgb } = require("core/colors.js");
        const { _pageWin } = require("core/config.js");
        const { isUiTargetHidden, isOverlayHidden } = require("features/cosmetics-streamer.js");
        // lazy ref for PIECE_SVGS from ./game-history.js
        // lazy ref for SimCursor from ../visuals/sim-cursor.js
        const getActiveBoardEl = (...args) => require("automation/hover-premove.js").getActiveBoardEl(...args);

        const REALISTIC_MOUSE_PRESETS = {
            win11: {
                label: "Windows 11",
                mmShape: "arrow", mmSize: 22, mmColor: "#ffffff", mmStroke: "#000000", mmOpacity: 100,
                mmRingEnabled: false, mmTrailEnabled: false, mmClickRipple: false,
                mmSpeedMult: 1.02, mmArcMult: 1.05, mmHandedness: "right", mmOvershootRate: 44, mmTremorMult: 0.95, mmDwellMult: 0.98, mmIdleFreq: "normal", mmPreAimRate: 74, mmAttemptMult: 1.0, mmZigZag: 0
            },
            win_dark: {
                label: "Windows Dark",
                mmShape: "win_dark", mmSize: 22, mmColor: "#0a0a0c", mmStroke: "#ffffff", mmOpacity: 100,
                mmRingEnabled: false, mmTrailEnabled: false, mmClickRipple: false,
                mmSpeedMult: 1.04, mmArcMult: 1.0, mmHandedness: "right", mmOvershootRate: 42, mmTremorMult: 0.9, mmDwellMult: 0.95, mmIdleFreq: "normal", mmPreAimRate: 72, mmAttemptMult: 0.95, mmZigZag: 0
            },
            macos: {
                label: "macOS Pointer",
                mmShape: "mac", mmSize: 22, mmColor: "#000000", mmStroke: "#ffffff", mmOpacity: 100,
                mmRingEnabled: false, mmTrailEnabled: false, mmClickRipple: false,
                mmSpeedMult: 0.98, mmArcMult: 1.12, mmHandedness: "right", mmOvershootRate: 46, mmTremorMult: 0.92, mmDwellMult: 1.04, mmIdleFreq: "normal", mmPreAimRate: 72, mmAttemptMult: 1.0, mmZigZag: 0
            },
            macos_light: {
                label: "macOS Light",
                mmShape: "mac", mmSize: 22, mmColor: "#ffffff", mmStroke: "#111827", mmOpacity: 100,
                mmRingEnabled: false, mmTrailEnabled: false, mmClickRipple: false,
                mmSpeedMult: 0.96, mmArcMult: 1.15, mmHandedness: "right", mmOvershootRate: 48, mmTremorMult: 1.0, mmDwellMult: 1.06, mmIdleFreq: "normal", mmPreAimRate: 70, mmAttemptMult: 1.05, mmZigZag: 0
            },
            linux_adwaita: {
                label: "Linux (Adwaita)",
                mmShape: "linux_adwaita", mmSize: 23, mmColor: "#141414", mmStroke: "#ffffff", mmOpacity: 100,
                mmRingEnabled: false, mmTrailEnabled: false, mmClickRipple: false,
                mmSpeedMult: 1.0, mmArcMult: 0.96, mmHandedness: "neutral", mmOvershootRate: 40, mmTremorMult: 0.88, mmDwellMult: 0.96, mmIdleFreq: "normal", mmPreAimRate: 75, mmAttemptMult: 0.9, mmZigZag: 0
            },
            chromeos: {
                label: "ChromeOS",
                mmShape: "chromeos", mmSize: 21, mmColor: "#111111", mmStroke: "#ffffff", mmOpacity: 100,
                mmRingEnabled: false, mmTrailEnabled: false, mmClickRipple: false,
                mmSpeedMult: 1.08, mmArcMult: 0.94, mmHandedness: "right", mmOvershootRate: 38, mmTremorMult: 0.85, mmDwellMult: 0.92, mmIdleFreq: "low", mmPreAimRate: 76, mmAttemptMult: 0.85, mmZigZag: 0
            },
            stealth_sys: {
                label: "System Invisible",
                mmShape: "hidden", mmSize: 18, mmColor: "#ffffff", mmStroke: "#000000", mmOpacity: 0,
                mmRingEnabled: false, mmTrailEnabled: false, mmClickRipple: false,
                mmSpeedMult: 1.02, mmArcMult: 1.05, mmHandedness: "right", mmOvershootRate: 46, mmTremorMult: 1.0, mmDwellMult: 1.0, mmIdleFreq: "normal", mmPreAimRate: 74, mmAttemptMult: 1.0, mmZigZag: 0
            }
        };

        function getEffectiveMouseSettings() {
            const pKey = settings.streamerMousePreset || "custom";
            if (settings.streamerMode && pKey !== "custom" && REALISTIC_MOUSE_PRESETS[pKey]) {
                return { ...settings, ...REALISTIC_MOUSE_PRESETS[pKey] };
            }
            return settings;
        }

        // --- CUSTOM PIECE, BOARD, MOUSE & SOUND MODIFICATION ENGINES ---
        const PIECE_PRESETS = {
            site:       { label: "Site Default", enabled: false },
            glass:      { label: "Frosted Glass", enabled: true, style: "glass", wF: "#e0f7fa", wS: "#164e63", bF: "#1e293b", bS: "#38bdf8", scale: 100, wOp: 94, bOp: 92, shB: 8, shC: "#000000", wG: 6, bG: 6, hue: 0, sat: 110, bri: 104, con: 105 },
            obsGold:    { label: "Obsidian & Gold", enabled: true, style: "classic", wF: "#f6d365", wS: "#5c4108", bF: "#141619", bS: "#d4af37", scale: 100, wOp: 100, bOp: 100, shB: 7, shC: "#000000", wG: 4, bG: 0, hue: 0, sat: 105, bri: 100, con: 108 },
            emCarbon:   { label: "Emerald & Carbon", enabled: true, style: "classic", wF: "#a7f3d0", wS: "#064e3b", bF: "#111827", bS: "#10b981", scale: 100, wOp: 100, bOp: 100, shB: 6, shC: "#000000", wG: 5, bG: 3, hue: 0, sat: 105, bri: 100, con: 105 },
            ivoryWal:   { label: "Ivory & Walnut", enabled: true, style: "classic", wF: "#fdf6e3", wS: "#4a3520", bF: "#5c3a21", bS: "#26160a", scale: 100, wOp: 100, bOp: 100, shB: 5, shC: "#1a0f07", wG: 0, bG: 0, hue: 0, sat: 100, bri: 100, con: 102 },
            midCyan:    { label: "Midnight Cyan", enabled: true, style: "glass", wF: "#cffafe", wS: "#0e7490", bF: "#0f172a", bS: "#22d3ee", scale: 98, wOp: 96, bOp: 96, shB: 8, shC: "#000000", wG: 8, bG: 6, hue: 0, sat: 115, bri: 102, con: 105 },
            crimOnyx:   { label: "Crimson & Onyx", enabled: true, style: "classic", wF: "#fecdd3", wS: "#881337", bF: "#181216", bS: "#f43f5e", scale: 100, wOp: 100, bOp: 100, shB: 6, shC: "#000000", wG: 3, bG: 3, hue: 0, sat: 110, bri: 100, con: 108 },
            blueprint:  { label: "Blueprint Outline", enabled: true, style: "outline", wF: "#ffffff", wS: "#93c5fd", bF: "#000000", bS: "#3b82f6", scale: 96, wOp: 100, bOp: 100, shB: 2, shC: "#000000", wG: 4, bG: 4, hue: 0, sat: 100, bri: 105, con: 100 },
            monoMin:    { label: "Monochrome Silhouette", enabled: true, style: "silhouette", wF: "#f3f4f6", wS: "#111827", bF: "#1f2937", bS: "#d1d5db", scale: 92, wOp: 100, bOp: 100, shB: 3, shC: "#000000", wG: 0, bG: 0, hue: 0, sat: 0, bri: 100, con: 110 },
            royalPurp:  { label: "Royal Amethyst", enabled: true, style: "glass", wF: "#f3e8ff", wS: "#581c87", bF: "#1e1b2e", bS: "#a855f7", scale: 100, wOp: 98, bOp: 96, shB: 7, shC: "#000000", wG: 6, bG: 5, hue: 0, sat: 110, bri: 102, con: 105 },
            ghost:      { label: "Ghostly Translucent", enabled: true, style: "outline", wF: "#e2e8f0", wS: "#e2e8f0", bF: "#94a3b8", bS: "#64748b", scale: 96, wOp: 68, bOp: 58, shB: 6, shC: "#000000", wG: 5, bG: 2, hue: 0, sat: 80, bri: 105, con: 100 },
            retroGrn:   { label: "Phosphor Terminal", enabled: true, style: "outline", wF: "#86efac", wS: "#22c55e", bF: "#052e16", bS: "#16a34a", scale: 95, wOp: 100, bOp: 100, shB: 0, shC: "#000000", wG: 6, bG: 3, hue: 0, sat: 120, bri: 105, con: 110 }
        };

        const BOARD_PRESETS = {
            site:       { label: "Site Default", enabled: false },
            tournGreen: { label: "Tournament Green", enabled: true, light: "#eeeed2", dark: "#769656", tex: "canvas", texS: 20, lm: "#f6f669", lmOp: 52, chk: "#e63946", bw: 0, bc: "#1f2937", rad: 4, bev: 0, coordCol: "#769656" },
            obsGlass:   { label: "Obsidian Glass", enabled: true, light: "#16202a", dark: "#0b1117", tex: "metal", texS: 35, lm: "#38bdf8", lmOp: 28, chk: "#f43f5e", bw: 2, bc: "#1e3a4c", rad: 10, bev: 25, coordCol: "#64748b" },
            midSlate:   { label: "Midnight Slate", enabled: true, light: "#2c3545", dark: "#1b212c", tex: "flat", texS: 0, lm: "#58a6ff", lmOp: 32, chk: "#ef4444", bw: 2, bc: "#334155", rad: 8, bev: 15, coordCol: "#94a3b8" },
            walnut:     { label: "Walnut Classic", enabled: true, light: "#f0d9b5", dark: "#b58863", tex: "wood", texS: 55, lm: "#cdd26a", lmOp: 55, chk: "#d90429", bw: 6, bc: "#4a2c16", rad: 6, bev: 18, coordCol: "#8d6342" },
            nordFrost:  { label: "Nordic Frost", enabled: true, light: "#dce6f2", dark: "#7d99b8", tex: "marble", texS: 30, lm: "#60a5fa", lmOp: 42, chk: "#e11d48", bw: 2, bc: "#64748b", rad: 8, bev: 10, coordCol: "#475569" },
            emCyber:    { label: "Emerald Matrix", enabled: true, light: "#112822", dark: "#081512", tex: "grid", texS: 45, lm: "#10b981", lmOp: 30, chk: "#f43f5e", bw: 2, bc: "#065f46", rad: 10, bev: 20, coordCol: "#34d399" },
            roseQ:      { label: "Rose Quartz", enabled: true, light: "#f3e1e6", dark: "#b06e82", tex: "marble", texS: 35, lm: "#fbbf24", lmOp: 42, chk: "#be123c", bw: 3, bc: "#88495c", rad: 8, bev: 12, coordCol: "#7a3b4e" },
            royalVio:   { label: "Royal Violet", enabled: true, light: "#2b233d", dark: "#191426", tex: "canvas", texS: 25, lm: "#a855f7", lmOp: 35, chk: "#f43f5e", bw: 2, bc: "#4c1d95", rad: 10, bev: 18, coordCol: "#a78bfa" },
            marbleGold: { label: "Marble & Gold", enabled: true, light: "#e8e3d9", dark: "#3a3f47", tex: "marble", texS: 60, lm: "#eab308", lmOp: 42, chk: "#dc2626", bw: 4, bc: "#9a7b2c", rad: 6, bev: 20, coordCol: "#c5a049" },
            monoInk:    { label: "Monochrome Ink", enabled: true, light: "#d1d5db", dark: "#374151", tex: "flat", texS: 0, lm: "#9ca3af", lmOp: 48, chk: "#ef4444", bw: 2, bc: "#111827", rad: 4, bev: 0, coordCol: "#6b7280" },
            retroTerm:  { label: "Retro Grid", enabled: true, light: "#0c2214", dark: "#040f08", tex: "grid", texS: 70, lm: "#22c55e", lmOp: 34, chk: "#ef4444", bw: 2, bc: "#16a34a", rad: 4, bev: 10, coordCol: "#22c55e" }
        };

        const MOUSE_PRESETS = {
            default:   { label: "Default Pointer", shape: "arrow", size: 20, col: "#ffffff", strk: "#0d1117", op: 100, rOn: false, rCol: "#58a6ff", rSz: 18, tOn: false, tSty: "dots", tCol: "#58a6ff", tW: 4, tFade: 260, rip: false, spd: 1.0, arc: 1.05, hand: "right", over: 48, trem: 1.0, dwell: 1.0, idle: "normal", pre: 74, att: 1.0 },
            precPro:   { label: "Precision Pro", shape: "crosshair", size: 22, col: "#38bdf8", strk: "#082f49", op: 95, rOn: true, rCol: "#38bdf8", rSz: 16, tOn: true, tSty: "ribbon", tCol: "#38bdf8", tW: 2.5, tFade: 180, rip: true, spd: 1.35, arc: 0.55, hand: "right", over: 18, trem: 0.45, dwell: 0.75, idle: "low", pre: 85, att: 0.4 },
            stealthG:  { label: "Stealth Ghost", shape: "dot", size: 12, col: "#e2e8f0", strk: "#0f172a", op: 55, rOn: false, rCol: "#94a3b8", rSz: 14, tOn: false, tSty: "dots", tCol: "#94a3b8", tW: 3, tFade: 140, rip: false, spd: 1.05, arc: 1.15, hand: "right", over: 52, trem: 1.15, dwell: 1.05, idle: "normal", pre: 65, att: 1.1 },
            blitzSnap: { label: "Blitz Snap", shape: "ring", size: 18, col: "#3fb950", strk: "#052e16", op: 95, rOn: true, rCol: "#3fb950", rSz: 14, tOn: true, tSty: "sparks", tCol: "#3fb950", tW: 3.5, tFade: 150, rip: true, spd: 1.75, arc: 0.45, hand: "right", over: 12, trem: 0.5, dwell: 0.55, idle: "low", pre: 90, att: 0.25 },
            glassFlow: { label: "Streamlined Glass", shape: "mac", size: 22, col: "#111827", strk: "#f8fafc", op: 92, rOn: true, rCol: "#e2e8f0", rSz: 20, tOn: true, tSty: "ribbon", tCol: "#cbd5e1", tW: 3, tFade: 280, rip: true, spd: 0.95, arc: 1.05, hand: "right", over: 40, trem: 0.9, dwell: 1.0, idle: "normal", pre: 70, att: 1.0 },
            cyberRet:  { label: "Cyber Reticle", shape: "crosshair", size: 24, col: "#10b981", strk: "#022c22", op: 100, rOn: true, rCol: "#34d399", rSz: 22, tOn: true, tSty: "sparks", tCol: "#10b981", tW: 4, tFade: 320, rip: true, spd: 1.15, arc: 0.85, hand: "neutral", over: 30, trem: 0.75, dwell: 0.9, idle: "high", pre: 80, att: 0.8 },
            relaxHand: { label: "Relaxed Hand", shape: "hand", size: 24, col: "#fde68a", strk: "#451a03", op: 96, rOn: true, rCol: "#f59e0b", rSz: 20, tOn: true, tSty: "dots", tCol: "#fbbf24", tW: 4, tFade: 300, rip: false, spd: 0.78, arc: 1.35, hand: "right", over: 62, trem: 1.3, dwell: 1.25, idle: "high", pre: 55, att: 1.35 },
            macDark:   { label: "macOS Dark", shape: "mac", size: 20, col: "#0a0a0a", strk: "#ffffff", op: 100, rOn: false, rCol: "#ffffff", rSz: 16, tOn: false, tSty: "dots", tCol: "#ffffff", tW: 3, tFade: 200, rip: false, spd: 1.0, arc: 1.0, hand: "right", over: 42, trem: 0.95, dwell: 1.0, idle: "normal", pre: 72, att: 1.0 },
            minDot:    { label: "Minimal Dot", shape: "dot", size: 14, col: "#f43f5e", strk: "#fff1f2", op: 90, rOn: true, rCol: "#fb7185", rSz: 18, tOn: true, tSty: "ribbon", tCol: "#f43f5e", tW: 3, tFade: 220, rip: true, spd: 1.2, arc: 0.9, hand: "right", over: 35, trem: 0.85, dwell: 0.85, idle: "normal", pre: 75, att: 0.9 },
            invisPhys: { label: "Invisible Physics", shape: "hidden", size: 18, col: "#ffffff", strk: "#000000", op: 0, rOn: false, rCol: "#58a6ff", rSz: 16, tOn: false, tSty: "dots", tCol: "#58a6ff", tW: 3, tFade: 150, rip: false, spd: 1.0, arc: 1.0, hand: "right", over: 46, trem: 1.0, dwell: 1.0, idle: "normal", pre: 72, att: 1.0 }
        };

        const SOUND_PACKS = [
            { id: "off",     label: "Off (Muted)" },
            { id: "wood",    label: "Classic Wood" },
            { id: "crisp",   label: "Tournament Crisp" },
            { id: "lichess", label: "Lichess Clean" },
            { id: "mech",    label: "Mechanical Thock" },
            { id: "glass",   label: "Glass / Crystal" },
            { id: "bubble",  label: "Soft Bubble" },
            { id: "retro",   label: "Retro 8-Bit" },
            { id: "synth",   label: "Sci-Fi Synth" },
            { id: "tick",    label: "Minimal Click" },
            { id: "zen",     label: "Zen Chime" },
            { id: "stone",   label: "Heavy Stone" }
        ];

        const safeHexCol = (v, fb) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v)) ? v : fb;

        const PieceMods = {
            _lastSig: "",
            _svgCache: {},
            buildSvgDataUri(pieceKey) {
                const isW = pieceKey === pieceKey.toUpperCase();
                const sty = settings.pmStyle || "classic";
                const fill = safeHexCol(isW ? settings.pmWhiteFill : settings.pmBlackFill, isW ? "#ffffff" : "#23272e");
                const stroke = safeHexCol(isW ? settings.pmWhiteStroke : settings.pmBlackStroke, isW ? "#181b20" : "#0b0d10");
                const cKey = `${pieceKey}|${sty}|${fill}|${stroke}`;
                if (this._svgCache[cKey]) return this._svgCache[cKey];
                const raw = require("features/game-history.js").PIECE_SVGS[pieceKey] || "";
                if (!raw) return "";
                const detailCol = isW ? stroke : (sty === "outline" ? stroke : (fill === "#23272e" ? "#eceff4" : stroke));
                const mainFill = sty === "outline" ? "none" : (sty === "glass" ? `url(#g_${isW ? "w" : "b"})` : fill);
                const mainStroke = sty === "silhouette" ? fill : stroke;
                let body = raw.replace(/^<svg[^>]*>/i, "").replace(/<\/svg>$/i, "");
                if (isW) {
                    body = body.replace(/fill="#ffffff"/gi, `fill="${mainFill}"`).replace(/stroke="#181b20"/gi, `stroke="${mainStroke}"`).replace(/fill="#181b20"/gi, `fill="${detailCol}"`);
                } else {
                    body = body.replace(/fill="#23272e"/gi, `fill="${mainFill}"`).replace(/stroke="#0b0d10"/gi, `stroke="${mainStroke}"`).replace(/stroke="#eceff4"/gi, `stroke="${detailCol}"`).replace(/fill="#eceff4"/gi, `fill="${detailCol}"`);
                }
                if (sty === "outline") body = body.replace(/stroke-width="[\d.]+"/gi, `stroke-width="2.1"`);
                const defs = sty === "glass"
                    ? `<defs><linearGradient id="g_${isW ? "w" : "b"}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${fill}" stop-opacity="0.92"/><stop offset="100%" stop-color="${stroke}" stop-opacity="0.55"/></linearGradient></defs>`
                    : "";
                const uri = `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45">${defs}${body}</svg>`)}")`;
                const cacheKeys = Object.keys(this._svgCache);
                if (cacheKeys.length >= 60) delete this._svgCache[cacheKeys[0]];
                this._svgCache[cKey] = uri;
                return uri;
            },
            buildCss() {
                if (!settings.pmEnabled || isUiTargetHidden("studioBoard")) return "";
                const scale = Math.min(115, Math.max(65, parseInt(settings.pmScale, 10) || 100));
                const wOp = Math.min(100, Math.max(20, parseInt(settings.pmWhiteOpacity, 10) ?? 100)) / 100;
                const bOp = Math.min(100, Math.max(20, parseInt(settings.pmBlackOpacity, 10) ?? 100)) / 100;
                const shB = Math.max(0, parseInt(settings.pmShadowBlur, 10) || 0);
                const shC = settings.pmShadowColor || "#000000";
                const wG = Math.max(0, parseInt(settings.pmWhiteGlow, 10) || 0);
                const bG = Math.max(0, parseInt(settings.pmBlackGlow, 10) || 0);
                const hue = parseInt(settings.pmHue, 10) || 0;
                const sat = parseInt(settings.pmSaturate, 10) ?? 100;
                const bri = parseInt(settings.pmBrightness, 10) ?? 100;
                const con = parseInt(settings.pmContrast, 10) ?? 100;
                const animMs = parseInt(settings.pmAnimMs, 10);
                const makeFilter = (glowPx, glowCol) => {
                    const f = [];
                    if (hue !== 0) f.push(`hue-rotate(${hue}deg)`);
                    if (sat !== 100) f.push(`saturate(${sat}%)`);
                    if (bri !== 100) f.push(`brightness(${bri}%)`);
                    if (con !== 100) f.push(`contrast(${con}%)`);
                    if (shB > 0) f.push(`drop-shadow(0 ${Math.max(1, Math.round(shB * 0.35))}px ${shB}px ${shC})`);
                    if (glowPx > 0) f.push(`drop-shadow(0 0 ${glowPx}px ${glowCol})`);
                    return f.length ? `filter: ${f.join(" ")} !important;` : "";
                };
                const wFilt = makeFilter(wG, settings.pmWhiteStroke || "#ffffff");
                const bFilt = makeFilter(bG, settings.pmBlackStroke || "#58a6ff");
                const animCss = animMs >= 0 ? `transition: transform ${animMs}ms ease !important;` : "";
                const map = [
                    ["P", "white.pawn",   "wp"], ["N", "white.knight", "wn"], ["B", "white.bishop", "wb"],
                    ["R", "white.rook",   "wr"], ["Q", "white.queen",  "wq"], ["K", "white.king",   "wk"],
                    ["p", "black.pawn",   "bp"], ["n", "black.knight", "bn"], ["b", "black.bishop", "bb"],
                    ["r", "black.rook",   "br"], ["q", "black.queen",  "bq"], ["k", "black.king",   "bk"]
                ];
                let rules = `
                    cg-board piece, chess-board .piece, wc-chess-board .piece, .piece {
                        background-size: ${scale}% ${scale}% !important;
                        background-position: center center !important;
                        background-repeat: no-repeat !important;
                        ${animCss}
                    }
                    cg-board piece.white, chess-board .piece[class*="w"], wc-chess-board .piece[class*="w"], .piece.wp, .piece.wn, .piece.wb, .piece.wr, .piece.wq, .piece.wk {
                        opacity: ${wOp} !important;
                        ${wFilt}
                    }
                    cg-board piece.black, chess-board .piece[class*="b"], wc-chess-board .piece[class*="b"], .piece.bp, .piece.bn, .piece.bb, .piece.br, .piece.bq, .piece.bk {
                        opacity: ${bOp} !important;
                        ${bFilt}
                    }
                `;
                for (const [k, cgCls, ccCls] of map) {
                    const uri = this.buildSvgDataUri(k);
                    rules += `
                        cg-board piece.${cgCls},
                        chess-board .piece.${ccCls},
                        wc-chess-board .piece.${ccCls},
                        .piece.${ccCls} {
                            background-image: ${uri} !important;
                        }
                    `;
                }
                return rules;
            },
            apply() {
                const css = this.buildCss();
                const sig = css ? `${settings.pmPreset}|${settings.pmStyle}|${settings.pmWhiteFill}|${settings.pmBlackFill}|${settings.pmWhiteStroke}|${settings.pmBlackStroke}|${settings.pmScale}|${settings.pmWhiteOpacity}|${settings.pmBlackOpacity}|${settings.pmShadowBlur}|${settings.pmShadowColor}|${settings.pmWhiteGlow}|${settings.pmBlackGlow}|${settings.pmHue}|${settings.pmSaturate}|${settings.pmBrightness}|${settings.pmContrast}|${settings.pmAnimMs}` : "off";
                const targets = [document.head || document.documentElement];
                const b = getActiveBoardEl();
                if (b?.shadowRoot) targets.push(b.shadowRoot);
                for (const root of targets) {
                    if (!root) continue;
                    let el = root.querySelector("#sf-custom-pieces-css");
                    if (!css) { if (el) el.remove(); continue; }
                    if (!el) { el = document.createElement("style"); el.id = "sf-custom-pieces-css"; root.appendChild(el); }
                    if (el.dataset.sig !== sig) { el.dataset.sig = sig; el.textContent = css; }
                }
                this._lastSig = sig;
            },
            sync() {
                if (isUiTargetHidden("studioBoard")) return;
                if (!settings.pmEnabled && this._lastSig === "off") return;
                const b = getActiveBoardEl();
                if (settings.pmEnabled && b?.shadowRoot && !b.shadowRoot.querySelector("#sf-custom-pieces-css")) this.apply();
                else if (settings.pmEnabled && !document.querySelector("#sf-custom-pieces-css")) this.apply();
            }
        };

        const BoardMods = {
            _lastSig: "",
            buildBoardUri() {
                const light = safeHexCol(settings.bmLightColor, "#eeeed2");
                const dark = safeHexCol(settings.bmDarkColor, "#769656");
                const tex = settings.bmTexture || "flat";
                const ts = Math.min(100, Math.max(0, parseInt(settings.bmTexStrength, 10) ?? 35)) / 100;
                const bev = Math.min(100, Math.max(0, parseInt(settings.bmTileBevel, 10) || 0)) / 100;
                let squares = "";
                for (let r = 0; r < 8; r++) {
                    for (let c = 0; c < 8; c++) {
                        const isL = (r + c) % 2 === 0;
                        const x = c * 100, y = r * 100;
                        squares += `<rect x="${x}" y="${y}" width="100" height="100" fill="${isL ? light : dark}"/>`;
                        if (bev > 0) squares += `<rect x="${x + 1}" y="${y + 1}" width="98" height="98" fill="none" stroke="rgba(255,255,255,${(0.14 * bev).toFixed(3)})" stroke-width="2"/>`;
                    }
                }
                let overlay = "";
                if (tex !== "flat" && ts > 0) {
                    if (tex === "grid") {
                        overlay = `<pattern id="pt" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M 25 0 L 0 0 0 25" fill="none" stroke="rgba(0,255,180,${(0.18 * ts).toFixed(3)})" stroke-width="1"/></pattern><rect width="800" height="800" fill="url(#pt)"/>`;
                    } else if (tex === "wood") {
                        overlay = `<filter id="wf"><feTurbulence type="fractalNoise" baseFrequency="0.015 0.14" numOctaves="3" seed="7"/><feColorMatrix type="matrix" values="0 0 0 0 0.15  0 0 0 0 0.08  0 0 0 0 0.02  0 0 0 ${(0.28 * ts).toFixed(3)} 0"/></filter><rect width="800" height="800" filter="url(#wf)"/>`;
                    } else if (tex === "marble") {
                        overlay = `<filter id="mf"><feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="4" seed="19"/><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 ${(0.22 * ts).toFixed(3)} 0"/></filter><rect width="800" height="800" filter="url(#mf)"/>`;
                    } else if (tex === "metal") {
                        overlay = `<filter id="mtf"><feTurbulence type="fractalNoise" baseFrequency="0.45 0.02" numOctaves="2" seed="3"/><feColorMatrix type="matrix" values="0 0 0 0 0.7  0 0 0 0 0.85  0 0 0 0 1  0 0 0 ${(0.18 * ts).toFixed(3)} 0"/></filter><rect width="800" height="800" filter="url(#mtf)"/>`;
                    } else if (tex === "canvas") {
                        overlay = `<pattern id="cp" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 4h8M4 0v8" stroke="rgba(0,0,0,${(0.16 * ts).toFixed(3)})" stroke-width="1"/></pattern><rect width="800" height="800" fill="url(#cp)"/>`;
                    }
                }
                return `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800">${squares}${overlay}</svg>`)}")`;
            },
            buildCss() {
                if (!settings.bmEnabled || isUiTargetHidden("studioBoard")) return "";
                const uri = this.buildBoardUri();
                const lmHex = settings.bmLastMoveColor || "#f6f669";
                const lmOp = Math.min(100, Math.max(0, parseInt(settings.bmLastMoveOpacity, 10) ?? 50)) / 100;
                const { r: lr, g: lg, b: lb } = hexToRgb(lmHex);
                const chkHex = settings.bmCheckColor || "#e63946";
                const { r: cr, g: cg, b: cb } = hexToRgb(chkHex);
                const bw = Math.max(0, parseInt(settings.bmBorderWidth, 10) || 0);
                const bc = settings.bmBorderColor || "#1f2937";
                const rad = Math.max(0, parseInt(settings.bmRadius, 10) || 0);
                const bri = parseInt(settings.bmBrightness, 10) ?? 100;
                const con = parseInt(settings.bmContrast, 10) ?? 100;
                const sat = parseInt(settings.bmSaturate, 10) ?? 100;
                const filt = (bri !== 100 || con !== 100 || sat !== 100) ? `filter: brightness(${bri}%) contrast(${con}%) saturate(${sat}%) !important;` : "";
                const coordsMode = settings.bmCoordsMode || "site";
                const coordsCol = settings.bmCoordsColor || "#a0aec0";
                let coordsCss = "";
                if (coordsMode === "hide") coordsCss = `coords, .coordinates, svg.coordinates { display: none !important; opacity: 0 !important; }`;
                else if (coordsMode === "show") coordsCss = `coords, coords coord, .coordinates text, svg.coordinates text { display: flex !important; opacity: 1 !important; color: ${coordsCol} !important; fill: ${coordsCol} !important; }`;
                return `
                    .is2d cg-board::before,
                    cg-board,
                    chess-board,
                    wc-chess-board,
                    chess-board .board,
                    wc-chess-board .board {
                        background-image: ${uri} !important;
                        background-size: 100% 100% !important;
                        border-radius: ${rad}px !important;
                        ${filt}
                    }
                    :host, .cg-wrap, chess-board, wc-chess-board {
                        box-sizing: border-box !important;
                        border-radius: ${rad}px !important;
                        ${bw > 0 ? `border: ${bw}px solid ${bc} !important; overflow: hidden !important;` : ""}
                    }
                    cg-board square.last-move { background-color: rgba(${lr}, ${lg}, ${lb}, ${lmOp}) !important; }
                    chess-board .highlight:not([class*="premove"]):not([style*="244, 42, 50"]):not([style*="#f42a32"]), wc-chess-board .highlight:not([class*="premove"]):not([style*="244, 42, 50"]):not([style*="#f42a32"]) { background-color: ${lmHex} !important; opacity: ${lmOp} !important; }
                    cg-board square.check { background: radial-gradient(ellipse at center, rgba(${cr}, ${cg}, ${cb}, 0.92) 0%, rgba(${cr}, ${cg}, ${cb}, 0.35) 55%, rgba(${cr}, ${cg}, ${cb}, 0) 80%) !important; }
                    ${coordsCss}
                `;
            },
            apply() {
                const css = this.buildCss();
                const sig = css ? `${settings.bmPreset}|${settings.bmLightColor}|${settings.bmDarkColor}|${settings.bmTexture}|${settings.bmTexStrength}|${settings.bmLastMoveColor}|${settings.bmLastMoveOpacity}|${settings.bmCheckColor}|${settings.bmBorderWidth}|${settings.bmBorderColor}|${settings.bmRadius}|${settings.bmTileBevel}|${settings.bmCoordsMode}|${settings.bmCoordsColor}|${settings.bmBrightness}|${settings.bmContrast}|${settings.bmSaturate}` : "off";
                const targets = [document.head || document.documentElement];
                const b = getActiveBoardEl();
                if (b?.shadowRoot) targets.push(b.shadowRoot);
                for (const root of targets) {
                    if (!root) continue;
                    let el = root.querySelector("#sf-custom-board-css");
                    if (!css) { if (el) el.remove(); continue; }
                    if (!el) { el = document.createElement("style"); el.id = "sf-custom-board-css"; root.appendChild(el); }
                    if (el.dataset.sig !== sig) { el.dataset.sig = sig; el.textContent = css; }
                }
                this._lastSig = sig;
            },
            sync() {
                if (isUiTargetHidden("studioBoard")) return;
                if (!settings.bmEnabled && this._lastSig === "off") return;
                const b = getActiveBoardEl();
                if (settings.bmEnabled && b?.shadowRoot && !b.shadowRoot.querySelector("#sf-custom-board-css")) this.apply();
                else if (settings.bmEnabled && !document.querySelector("#sf-custom-board-css")) this.apply();
            }
        };

        const MouseMods = {
            _isDarkHex(hex) {
                const { r, g, b } = hexToRgb(safeHexCol(hex, "#ffffff"));
                return (0.299 * r + 0.587 * g + 0.114 * b) < 120;
            },
            _handSvg(fill, stroke, crease, sw, palmD, creaseD, creaseW = "1.15") {
                return `<svg viewBox="0 0 24 24" fill="none"><path d="${palmD}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/><path d="${palmD}" fill="${fill}"/>${creaseD ? `<path d="${creaseD}" stroke="${crease}" stroke-width="${creaseW}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>` : ""}</svg>`;
            },
            getShapeSvg(shape, col, stroke, mode = "normal") {
                const isGrab = mode === "grab";
                const isGrabbing = mode === "grabbing";
                const isDark = this._isDarkHex(col);

                // Custom geometric shapes morph cleanly between idle -> hover (lock) -> drag (clamped grip).
                if (shape === "crosshair") {
                    if (isGrabbing) {
                        return `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="5.5" stroke="${stroke}" stroke-width="3"/><circle cx="12" cy="12" r="5.5" stroke="${col}" stroke-width="1.7"/><path d="M12 3v4.5M12 16.5v4.5M3 12h4.5M16.5 12h4.5" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round"/><path d="M12 3v4.5M12 16.5v4.5M3 12h4.5M16.5 12h4.5" stroke="${col}" stroke-width="1.7" stroke-linecap="round"/><polygon points="12,9.2 14.8,12 12,14.8 9.2,12" fill="${col}" stroke="${stroke}" stroke-width="0.9"/></svg>`;
                    }
                    if (isGrab) {
                        return `<svg viewBox="0 0 24 24" fill="none"><path d="M7.5 4.5H5.2A1.2 1.2 0 0 0 4 5.7V8M16.5 4.5h2.3A1.2 1.2 0 0 1 20 5.7V8M7.5 19.5H5.2A1.2 1.2 0 0 1 4 18.3V16M16.5 19.5h2.3a1.2 1.2 0 0 0 1.2-1.2V16" stroke="${stroke}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M7.5 4.5H5.2A1.2 1.2 0 0 0 4 5.7V8M16.5 4.5h2.3A1.2 1.2 0 0 1 20 5.7V8M7.5 19.5H5.2A1.2 1.2 0 0 1 4 18.3V16M16.5 19.5h2.3a1.2 1.2 0 0 0 1.2-1.2V16" stroke="${col}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="5" stroke="${stroke}" stroke-width="2.4"/><circle cx="12" cy="12" r="5" stroke="${col}" stroke-width="1.3"/><circle cx="12" cy="12" r="1.9" fill="${col}"/></svg>`;
                    }
                    return `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="7" stroke="${stroke}" stroke-width="3"/><circle cx="12" cy="12" r="7" stroke="${col}" stroke-width="1.6"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5" stroke="${stroke}" stroke-width="3" stroke-linecap="round"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5" stroke="${col}" stroke-width="1.6" stroke-linecap="round"/><circle cx="12" cy="12" r="1.8" fill="${col}"/></svg>`;
                }
                if (shape === "dot") {
                    if (isGrabbing) {
                        return `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8.2" stroke="${col}" stroke-width="1.8" stroke-opacity="0.72"/><circle cx="12" cy="12" r="5.4" fill="${col}" stroke="${stroke}" stroke-width="2.2"/></svg>`;
                    }
                    if (isGrab) {
                        return `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9.4" stroke="${stroke}" stroke-width="2.8" stroke-opacity="0.55"/><circle cx="12" cy="12" r="9.4" stroke="${col}" stroke-width="1.4" stroke-opacity="0.88"/><circle cx="12" cy="12" r="5.8" fill="${col}" stroke="${stroke}" stroke-width="2.1"/></svg>`;
                    }
                    return `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="7.5" fill="${col}" stroke="${stroke}" stroke-width="2.4"/></svg>`;
                }
                if (shape === "ring") {
                    if (isGrabbing) {
                        return `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="6.2" stroke="${stroke}" stroke-width="4"/><circle cx="12" cy="12" r="6.2" stroke="${col}" stroke-width="2.2"/><circle cx="12" cy="12" r="3.0" fill="${col}" stroke="${stroke}" stroke-width="0.9"/></svg>`;
                    }
                    if (isGrab) {
                        return `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8.5" stroke="${stroke}" stroke-width="4"/><circle cx="12" cy="12" r="8.5" stroke="${col}" stroke-width="2.3"/><path d="M12 1.8v3.2M12 19v3.2M1.8 12h3.2M19 12h3.2" stroke="${stroke}" stroke-width="2.6" stroke-linecap="round"/><path d="M12 1.8v3.2M12 19v3.2M1.8 12h3.2M19 12h3.2" stroke="${col}" stroke-width="1.3" stroke-linecap="round"/><circle cx="12" cy="12" r="2.2" fill="${col}"/></svg>`;
                    }
                    return `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8" stroke="${stroke}" stroke-width="4"/><circle cx="12" cy="12" r="8" stroke="${col}" stroke-width="2.2"/><circle cx="12" cy="12" r="2.2" fill="${col}"/></svg>`;
                }

                // Sculpted OS-authentic open-hand (grab) and closed-fist (grabbing) silhouettes with
                // clearly separated rounded fingertips, natural thumb angle, and matching wrist anchor.
                if (isGrab || isGrabbing || shape === "hand") {
                    const openD = "M6.7 13.7L6.3 6.2C6.2 4.5 8.8 4.4 8.9 6.1L9.1 9.8L9.4 4.4C9.5 2.7 12.1 2.7 12.1 4.4L12.2 9.5L12.6 5.2C12.7 3.5 15.2 3.6 15.1 5.3L14.9 10.2L15.4 7.7C15.6 6.1 18.0 6.2 17.9 7.8L17.6 14.6C17.4 18.3 15.2 20.6 12.2 20.6H10.9C8.6 20.6 6.9 19.3 5.7 17.1L3.3 12.7C2.7 11.6 4.1 10.6 5.0 11.5L6.7 13.7Z";
                    const openCrease = "M9.15 9.8V12.2M12.25 9.5V12.1M15.05 10.1V12.4M7.0 13.8C8.0 14.4 8.7 15.2 8.9 16.3";

                    const relaxedD = "M7.2 13.8L7.0 6.8C6.9 5.3 9.2 5.2 9.3 6.7L9.5 10.2L9.8 5.3C9.9 3.8 12.2 3.8 12.2 5.3L12.3 10.0L12.7 6.0C12.8 4.5 15.0 4.6 15.0 6.1L14.8 10.6L15.3 8.4C15.5 6.9 17.6 7.0 17.5 8.5L17.3 14.9C17.1 18.3 15.1 20.5 12.2 20.5H10.9C8.7 20.5 7.1 19.2 6.0 17.1L3.9 13.0C3.3 12.0 4.6 11.1 5.4 12.0L7.2 13.8Z";
                    const relaxedCrease = "M9.55 10.2V12.4M12.35 10.0V12.3M14.9 10.5V12.6";

                    const grabD = "M6.8 13.0C6.8 9.9 9.5 9.9 9.5 11.3C9.5 9.2 12.3 9.2 12.3 11.0C12.3 9.4 15.0 9.4 15.0 11.2C15.0 10.0 17.6 10.0 17.6 11.6V14.7C17.5 18.2 15.3 20.6 12.2 20.6H10.9C8.6 20.6 6.8 19.2 5.7 17.1L4.3 14.2C3.7 13.1 5.1 12.1 6.0 13.0L6.8 13.9Z";
                    const grabCrease = "M9.5 11.2V14.1M12.3 10.9V14.0M15.0 11.1V14.1M6.8 13.6L7.5 15.3";

                    if (shape === "mac") {
                        // Authentic macOS white-gloved open hand / closed fist regardless of arrow fill polarity.
                        return isGrabbing
                            ? this._handSvg("#ffffff", "#0d0f12", "#111827", "2.6", grabD, grabCrease, "1.15")
                            : this._handSvg("#ffffff", "#0d0f12", "#111827", "2.5", openD, openCrease, "1.15");
                    }
                    const creaseCol = isDark ? "rgba(255,255,255,0.72)" : stroke;
                    if (shape === "linux_adwaita") {
                        return isGrabbing
                            ? this._handSvg(col, stroke, isDark ? "rgba(255,255,255,0.68)" : stroke, "2.9", grabD, grabCrease, "1.15")
                            : this._handSvg(col, stroke, isDark ? "rgba(255,255,255,0.68)" : stroke, "2.8", openD, openCrease, "1.15");
                    }
                    if (shape === "chromeos") {
                        return isGrabbing
                            ? this._handSvg(col, stroke, isDark ? "rgba(255,255,255,0.76)" : stroke, "3.1", grabD, grabCrease, "1.15")
                            : this._handSvg(col, stroke, isDark ? "rgba(255,255,255,0.76)" : stroke, "3.0", openD, openCrease, "1.15");
                    }
                    if (isGrabbing) {
                        return this._handSvg(col, stroke, creaseCol, shape === "win_dark" ? "2.7" : "2.4", grabD, grabCrease, "1.15");
                    }
                    if (shape === "hand" && !isGrab) {
                        return this._handSvg(col, stroke, creaseCol, "2.3", relaxedD, relaxedCrease, "1.1");
                    }
                    return this._handSvg(col, stroke, creaseCol, shape === "win_dark" ? "2.7" : "2.4", openD, openCrease, "1.15");
                }

                // Authentic OS-specific cursor silhouettes using outer-only fill-over-stroke rendering
                const outerArrow = (d, sw) => `<svg viewBox="0 0 24 24" fill="none"><path d="${d}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/><path d="${d}" fill="${col}"/></svg>`;
                if (shape === "mac") return outerArrow("M5.5 2V17.4L9.2 13.9L11.6 19.6L13.5 18.8L11.1 13.1L16.2 13.0L5.5 2Z", "2.8");
                if (shape === "win_dark") return outerArrow("M4 2L17.4 13.4H10.5L13.5 19.6L11.2 20.7L8.2 14.5L4 18.2V2Z", "2.4");
                if (shape === "linux_adwaita") return outerArrow("M4.5 2.5C4.5 1.85 5.25 1.5 5.75 1.95L17.5 12.1C18.0 12.55 17.75 13.4 17.05 13.5L11.5 14.1L13.9 19.1C14.15 19.6 13.9 20.2 13.4 20.45L12.1 21.05C11.6 21.3 11.0 21.05 10.75 20.55L8.4 15.55L5.7 18.05C5.2 18.5 4.5 18.15 4.5 17.5V2.5Z", "2.6");
                if (shape === "chromeos") return outerArrow("M5.5 2.2L16.6 12.0L11.2 12.8L13.6 18.2L11.6 19.1L9.2 13.7L5.5 17.1V2.2Z", "3.2");
                return outerArrow("M4.2 2.4C4.2 1.9 4.75 1.65 5.1 1.95L17.2 12.3C17.6 12.65 17.35 13.3 16.8 13.3H10.8L13.6 19.1C13.8 19.5 13.6 20.0 13.2 20.2L11.7 20.9C11.3 21.1 10.8 20.9 10.6 20.5L7.9 14.7L4.9 17.4C4.55 17.7 4.2 17.45 4.2 17.0V2.4Z", "2.3");
            },
            applyStyle(modeOverride = null) {
                const sRoot = state._simCursorShadow;
                const el = state.ui?.simCursor;
                if (!sRoot || !el) return;
                const eff = getEffectiveMouseSettings();
                const hideCur = isOverlayHidden("studioMouse") || eff.mmShape === "hidden";
                const shape = eff.mmShape || "arrow";
                const isMarking = el.classList.contains("marking");
                const mode = modeOverride || (isMarking ? "normal" : (el.classList.contains("dragging") ? "grabbing" : (el.classList.contains("hover-piece") ? "grab" : "normal")));
                const sz = Math.min(40, Math.max(10, parseInt(eff.mmSize, 10) || 20));
                const op = Math.min(100, Math.max(0, parseInt(eff.mmOpacity, 10) ?? 100)) / 100;
                const col = safeHexCol(eff.mmColor, "#ffffff");
                const strk = safeHexCol(eff.mmStroke, "#0d1117");
                const rOn = Boolean(eff.mmRingEnabled);
                const rCol = safeHexCol(eff.mmRingColor, "#58a6ff");
                const rSz = Math.min(36, Math.max(10, parseInt(eff.mmRingSize, 10) || 18));
                const hand = eff.mmHandedness || "right";
                const fullSig = `${hideCur ? 1 : 0}|${shape}|${mode}|${sz}|${op}|${col}|${strk}|${rOn ? 1 : 0}|${rCol}|${rSz}|${hand}`;
                if (el.dataset.styleSig === fullSig) return;
                el.dataset.styleSig = fullSig;

                const svgWrap = el.querySelector("svg");
                if (hideCur) {
                    el.style.opacity = "0";
                } else {
                    el.style.opacity = String(op);
                    const sig = `${shape}|${mode}|${col}|${strk}`;
                    if (el.dataset.msig !== sig) {
                        el.dataset.msig = sig;
                        const tmp = document.createElement("div");
                        tmp.innerHTML = this.getShapeSvg(shape, col, strk, mode);
                        const newSvg = tmp.firstElementChild;
                        if (svgWrap && newSvg) svgWrap.replaceWith(newSvg);
                    }
                    const curSvg = el.querySelector("svg");
                    if (curSvg) {
                        const isCustomGeom = (shape === "crosshair" || shape === "dot" || shape === "ring");
                        const isHandPose = !isCustomGeom && (shape === "hand" || mode === "grab" || mode === "grabbing");
                        const hotspots = {
                            arrow: [4.2 / 24, 2.2 / 24],
                            win_dark: [4 / 24, 2 / 24],
                            mac: [5.5 / 24, 2 / 24],
                            linux_adwaita: [4.5 / 24, 2.5 / 24],
                            chromeos: [5.5 / 24, 2.2 / 24]
                        };
                        const handHs = mode === "grabbing" ? [11.8 / 24, 14.8 / 24] : [11.6 / 24, 12.6 / 24];
                        const renderSz = isHandPose ? Math.round(sz * 1.12) : sz;
                        const hs = isHandPose ? handHs : (hotspots[shape] || [4 / 24, 2 / 24]);
                        const ox = isCustomGeom ? (renderSz / 2) : (hs[0] * renderSz);
                        const oy = isCustomGeom ? (renderSz / 2) : (hs[1] * renderSz);
                        curSvg.style.width = `${renderSz}px`;
                        curSvg.style.height = `${renderSz}px`;
                        curSvg.style.margin = `-${oy.toFixed(2)}px 0 0 -${ox.toFixed(2)}px`;
                        curSvg.style.transformOrigin = `${ox.toFixed(2)}px ${oy.toFixed(2)}px`;
                    }
                }
                const ring = el.querySelector(".sim-ring");
                if (ring) {
                    ring.style.display = (rOn && !hideCur) ? "block" : "none";
                    ring.style.width = `${rSz}px`;
                    ring.style.height = `${rSz}px`;
                    ring.style.left = `-${rSz / 2}px`;
                    ring.style.top = `-${rSz / 2}px`;
                    ring.style.borderColor = rCol;
                    const { r, g, b } = hexToRgb(rCol);
                    ring.style.background = `rgba(${r},${g},${b},0.18)`;
                }
                if (hand === "left") require("visuals/sim-cursor.js").SimCursor._handSide = -1;
                else if (hand === "right") require("visuals/sim-cursor.js").SimCursor._handSide = 1;
                else require("visuals/sim-cursor.js").SimCursor._handSide = 0;
            },
            _lastTrailPt: null,
            spawnTrail(sRoot, x, y) {
                const eff = getEffectiveMouseSettings();
                if (!eff.mmTrailEnabled || eff.mmShape === "hidden" || isOverlayHidden("studioMouse")) {
                    this._lastTrailPt = null;
                    return;
                }
                const style = eff.mmTrailStyle || "dots";
                const col = eff.mmTrailColor || "#58a6ff";
                const w = Math.min(12, Math.max(2, parseFloat(eff.mmTrailWidth) || 4));
                const fadeMs = Math.min(650, Math.max(80, parseInt(eff.mmTrailFadeMs, 10) || 260));
                const { r, g, b } = hexToRgb(col);
                const now = performance.now();
                const prev = (this._lastTrailPt && (now - this._lastTrailPt.at) < 140) ? this._lastTrailPt : null;
                this._lastTrailPt = { x, y, at: now };

                const sx = prev ? prev.x : x;
                const sy = prev ? prev.y : y;
                const dist = Math.hypot(x - sx, y - sy);
                const perfScale = (settings.localPerfPreset === "low") ? 1.7 : (settings.localPerfPreset === "high" ? 0.85 : 1.0);
                const stepPx = (style === "ribbon" ? Math.max(2, w * 0.55) : (style === "sparks" ? Math.max(5, w * 1.4) : Math.max(6, w * 1.8))) * perfScale;
                const count = prev ? Math.min(settings.localPerfPreset === "low" ? 4 : 8, Math.max(1, Math.floor(dist / stepPx))) : 1;

                for (let i = 1; i <= count; i++) {
                    const t = i / count;
                    const px = sx + (x - sx) * t;
                    const py = sy + (y - sy) * t;
                    const jx = style === "sparks" ? (Math.random() - 0.5) * 4.2 : 0;
                    const jy = style === "sparks" ? (Math.random() - 0.5) * 4.2 : 0;
                    const dot = document.createElement("div");
                    dot.className = "sim-cursor-trail";
                    dot.style.left = `${(px + jx).toFixed(1)}px`;
                    dot.style.top = `${(py + jy).toFixed(1)}px`;
                    dot.style.width = `${style === "ribbon" ? w * 1.35 : w}px`;
                    dot.style.height = `${style === "ribbon" ? w * 1.35 : w}px`;
                    dot.style.background = `rgba(${r},${g},${b},${style === "ribbon" ? 0.34 : 0.52})`;
                    if (style === "sparks") dot.style.boxShadow = `0 0 5px ${col}`;
                    dot.style.transition = `opacity ${fadeMs}ms ease, transform ${fadeMs}ms ease`;
                    sRoot.appendChild(dot);
                    requestAnimationFrame(() => {
                        dot.style.opacity = "0";
                        dot.style.transform = `translate3d(-50%, -50%, 0) scale(${style === "sparks" ? 1.25 : 0.35})`;
                    });
                    setTimeout(() => dot.remove(), fadeMs + 30);
                }
            },
            spawnClickRipple(x, y) {
                const eff = getEffectiveMouseSettings();
                const sRoot = state._simCursorShadow;
                if (!sRoot || !eff.mmClickRipple || eff.mmShape === "hidden" || isOverlayHidden("studioMouse")) return;
                const col = eff.mmRingColor || "#58a6ff";
                const rip = document.createElement("div");
                rip.className = "sim-cursor-trail";
                rip.style.left = `${x.toFixed(1)}px`;
                rip.style.top = `${y.toFixed(1)}px`;
                rip.style.width = "14px";
                rip.style.height = "14px";
                rip.style.background = "transparent";
                rip.style.border = `2px solid ${col}`;
                rip.style.opacity = "0.85";
                rip.style.transition = "opacity 0.32s ease, transform 0.32s ease";
                sRoot.appendChild(rip);
                requestAnimationFrame(() => {
                    rip.style.opacity = "0";
                    rip.style.transform = "translate3d(-50%, -50%, 0) scale(2.2)";
                });
                setTimeout(() => rip.remove(), 340);
            }
        };

        const SoundMods = {
            _ctx: null,
            ensureCtx() {
                if (!this._ctx) {
                    const AC = _pageWin.AudioContext || window.AudioContext || window.webkitAudioContext;
                    if (!AC) return null;
                    this._ctx = new AC();
                }
                if (this._ctx.state === "suspended") {
                    try { Promise.resolve(this._ctx.resume()).catch(() => {}); } catch (_) {}
                }
                return this._ctx;
            },
            play(evt, packOverride = null) {
                const pack = packOverride || settings.smPack || "off";
                if (pack === "off") return;
                const evMap = {
                    move: settings.smEvtMove, capture: settings.smEvtCapture, check: settings.smEvtCheck,
                    castle: settings.smEvtCastle, promo: settings.smEvtPromo, start: settings.smEvtStart,
                    end: settings.smEvtEnd, lowTime: settings.smEvtLowTime, ready: settings.smEvtBestReady
                };
                if (!packOverride && evMap[evt] === false) return;
                const ctx = this.ensureCtx();
                if (!ctx) return;
                const vol = Math.min(1, Math.max(0, (parseFloat(settings.smVolume) ?? 65) / 100));
                if (vol <= 0) return;
                const pitch = Math.min(1.6, Math.max(0.6, parseFloat(settings.smPitch) || 1.0));
                const warmth = Math.min(9000, Math.max(400, parseFloat(settings.smWarmth) || 4200));
                const rev = Math.min(1, Math.max(0, (parseFloat(settings.smReverb) || 0) / 100));
                const now = ctx.currentTime;
                const master = ctx.createGain();
                const lpf = ctx.createBiquadFilter();
                lpf.type = "lowpass";
                lpf.frequency.setValueAtTime(warmth, now);
                master.gain.setValueAtTime(vol * 0.45, now);
                lpf.connect(master);
                master.connect(ctx.destination);
                let del = null, fb = null;
                if (rev > 0.03) {
                    del = ctx.createDelay(0.4);
                    fb = ctx.createGain();
                    del.delayTime.setValueAtTime(0.065 + rev * 0.08, now);
                    fb.gain.setValueAtTime(rev * 0.28, now);
                    master.connect(del); del.connect(fb); fb.connect(del); del.connect(ctx.destination);
                }
                setTimeout(() => {
                    try { lpf.disconnect(); } catch (_) {}
                    try { master.disconnect(); } catch (_) {}
                    if (del) try { del.disconnect(); } catch (_) {}
                    if (fb) try { fb.disconnect(); } catch (_) {}
                }, rev > 0.03 ? 1600 : 800);
                const tone = (type, f1, f2, dur, gain = 0.6, delay = 0) => {
                    const osc = ctx.createOscillator();
                    const g = ctx.createGain();
                    osc.type = type;
                    osc.frequency.setValueAtTime(Math.max(40, f1 * pitch), now + delay);
                    if (f2 && f2 !== f1) osc.frequency.exponentialRampToValueAtTime(Math.max(40, f2 * pitch), now + delay + dur);
                    g.gain.setValueAtTime(0.0001, now + delay);
                    g.gain.linearRampToValueAtTime(gain, now + delay + 0.004);
                    g.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
                    osc.connect(g); g.connect(lpf);
                    osc.start(now + delay); osc.stop(now + delay + dur + 0.02);
                };
                const noise = (dur, filterHz, gain = 0.35, delay = 0) => {
                    const len = Math.max(256, Math.floor(ctx.sampleRate * dur));
                    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
                    const ch = buf.getChannelData(0);
                    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
                    const src = ctx.createBufferSource();
                    src.buffer = buf;
                    const bp = ctx.createBiquadFilter();
                    bp.type = "bandpass";
                    bp.frequency.setValueAtTime(filterHz * pitch, now + delay);
                    bp.Q.setValueAtTime(2.2, now + delay);
                    const g = ctx.createGain();
                    g.gain.setValueAtTime(gain, now + delay);
                    g.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
                    src.connect(bp); bp.connect(g); g.connect(lpf);
                    src.start(now + delay);
                };
                if (pack === "wood" || pack === "crisp" || pack === "stone") {
                    const base = pack === "stone" ? 135 : (pack === "crisp" ? 260 : 185);
                    const nf = pack === "stone" ? 700 : (pack === "crisp" ? 1800 : 1100);
                    if (evt === "move") { tone("triangle", base, base * 0.55, 0.065, 0.7); noise(0.045, nf, 0.4); }
                    else if (evt === "capture") { tone("triangle", base * 1.4, base * 0.48, 0.09, 0.85); noise(0.07, nf * 1.35, 0.7); }
                    else if (evt === "castle") { tone("triangle", base, base * 0.55, 0.06, 0.65); tone("triangle", base * 1.15, base * 0.6, 0.06, 0.65, 0.075); noise(0.04, nf, 0.35, 0.075); }
                    else if (evt === "check") { tone("sine", 560, 420, 0.14, 0.55); noise(0.06, nf * 1.5, 0.45); }
                    else if (evt === "promo") { tone("triangle", 440, 660, 0.14, 0.6); tone("triangle", 660, 880, 0.16, 0.5, 0.07); }
                    else if (evt === "start") { tone("triangle", 330, 440, 0.12, 0.45); tone("triangle", 440, 554, 0.14, 0.45, 0.08); }
                    else if (evt === "end") { tone("triangle", 523, 392, 0.18, 0.5); tone("triangle", 392, 261, 0.24, 0.45, 0.12); }
                    else if (evt === "lowTime") { tone("sine", 780, 740, 0.07, 0.35); }
                    else if (evt === "ready") { tone("sine", 620, 680, 0.05, 0.22); }
                } else if (pack === "lichess" || pack === "tick") {
                    const dur = pack === "tick" ? 0.028 : 0.055;
                    if (evt === "move") { tone("sine", pack === "tick" ? 950 : 320, 140, dur, 0.55); }
                    else if (evt === "capture") { tone("triangle", 460, 110, 0.075, 0.75); noise(0.04, 1500, 0.45); }
                    else if (evt === "castle") { tone("sine", 340, 150, 0.05, 0.5); tone("sine", 390, 170, 0.05, 0.5, 0.07); }
                    else if (evt === "check") { tone("sawtooth", 580, 380, 0.11, 0.3); }
                    else if (evt === "promo") { tone("sine", 523, 1046, 0.15, 0.5); }
                    else if (evt === "start") { tone("sine", 440, 587, 0.1, 0.4); }
                    else if (evt === "end") { tone("sine", 587, 392, 0.18, 0.45); }
                    else if (evt === "lowTime") { tone("sine", 880, 880, 0.06, 0.32); }
                    else if (evt === "ready") { tone("sine", 740, 740, 0.035, 0.2); }
                } else if (pack === "mech") {
                    if (evt === "move") { tone("square", 210, 95, 0.03, 0.35); noise(0.035, 2400, 0.55); }
                    else if (evt === "capture") { tone("square", 290, 85, 0.045, 0.45); noise(0.05, 3100, 0.75); }
                    else if (evt === "castle") { noise(0.03, 2400, 0.5); noise(0.03, 2600, 0.5, 0.065); }
                    else if (evt === "check") { tone("square", 620, 440, 0.09, 0.35); noise(0.04, 3400, 0.5); }
                    else if (evt === "promo") { tone("triangle", 520, 920, 0.12, 0.45); noise(0.04, 2800, 0.45); }
                    else { tone("triangle", 400, 520, 0.09, 0.35); }
                } else if (pack === "glass" || pack === "zen") {
                    const f = pack === "zen" ? 528 : 1180;
                    if (evt === "move") { tone("sine", f, f * 0.98, 0.14, 0.42); }
                    else if (evt === "capture") { tone("sine", f * 1.25, f * 1.22, 0.18, 0.5); tone("sine", f * 1.88, f * 1.85, 0.14, 0.25); }
                    else if (evt === "castle") { tone("sine", f, f, 0.12, 0.38); tone("sine", f * 1.25, f * 1.25, 0.14, 0.38, 0.08); }
                    else if (evt === "check") { tone("sine", f * 1.5, f * 1.12, 0.22, 0.5); }
                    else if (evt === "promo") { tone("sine", f, f, 0.12, 0.35); tone("sine", f * 1.5, f * 1.5, 0.18, 0.4, 0.07); }
                    else if (evt === "start") { tone("sine", f * 0.75, f, 0.2, 0.38); }
                    else if (evt === "end") { tone("sine", f, f * 0.66, 0.26, 0.4); }
                    else if (evt === "lowTime") { tone("sine", f * 1.6, f * 1.6, 0.08, 0.28); }
                    else if (evt === "ready") { tone("sine", f * 1.12, f * 1.12, 0.06, 0.18); }
                } else if (pack === "bubble") {
                    if (evt === "move") { tone("sine", 240, 560, 0.075, 0.55); }
                    else if (evt === "capture") { tone("sine", 320, 780, 0.09, 0.65); }
                    else if (evt === "castle") { tone("sine", 220, 480, 0.065, 0.5); tone("sine", 270, 590, 0.065, 0.5, 0.075); }
                    else if (evt === "check") { tone("sine", 420, 880, 0.12, 0.55); }
                    else { tone("sine", 360, 720, 0.11, 0.45); }
                } else if (pack === "retro") {
                    if (evt === "move") { tone("square", 330, 220, 0.055, 0.28); }
                    else if (evt === "capture") { tone("square", 440, 140, 0.09, 0.34); }
                    else if (evt === "castle") { tone("square", 262, 330, 0.06, 0.26); tone("square", 392, 523, 0.07, 0.26, 0.06); }
                    else if (evt === "check") { tone("square", 784, 523, 0.12, 0.32); }
                    else if (evt === "promo") { tone("square", 440, 880, 0.16, 0.32); }
                    else if (evt === "start") { tone("square", 392, 523, 0.09, 0.28); tone("square", 523, 784, 0.12, 0.28, 0.09); }
                    else if (evt === "end") { tone("square", 523, 262, 0.22, 0.28); }
                    else if (evt === "lowTime") { tone("square", 988, 988, 0.05, 0.22); }
                    else if (evt === "ready") { tone("square", 659, 659, 0.035, 0.15); }
                } else if (pack === "synth") {
                    if (evt === "move") { tone("triangle", 280, 420, 0.08, 0.48); }
                    else if (evt === "capture") { tone("sawtooth", 380, 120, 0.12, 0.35); }
                    else if (evt === "castle") { tone("triangle", 260, 390, 0.08, 0.4); tone("triangle", 390, 520, 0.1, 0.4, 0.07); }
                    else if (evt === "check") { tone("sawtooth", 640, 480, 0.15, 0.32); }
                    else if (evt === "promo") { tone("triangle", 440, 880, 0.18, 0.45); }
                    else if (evt === "start") { tone("triangle", 220, 440, 0.16, 0.4); }
                    else if (evt === "end") { tone("triangle", 440, 220, 0.22, 0.4); }
                    else if (evt === "lowTime") { tone("sine", 820, 620, 0.08, 0.32); }
                    else if (evt === "ready") { tone("sine", 540, 720, 0.06, 0.2); }
                }
            }
        };

        Object.assign(exports, {
            PIECE_PRESETS,
            BOARD_PRESETS,
            MOUSE_PRESETS,
            REALISTIC_MOUSE_PRESETS,
            getEffectiveMouseSettings,
            SOUND_PACKS,
            PieceMods,
            BoardMods,
            MouseMods,
            SoundMods
        });
    });

    // --- module: features/music-player.js ---
    __BC.define("features/music-player.js", function (module, exports, require) {
        const { state, settings } = require("core/state.js");
        const { _pageWin } = require("core/config.js");
        const { saveSetting } = require("core/storage.js");
        const gmRequest = (...args) => require("engines/cache-download.js").gmRequest(...args);
        const triggerTransientAnim = (...args) => require("ui/theme.js").triggerTransientAnim(...args);
        const openModalOv = (...args) => require("ui/theme.js").openModalOv(...args);
        const closeModalOv = (...args) => require("ui/theme.js").closeModalOv(...args);
        const { t, escapeHtml } = require("i18n/index.js");

        // --- MULTI-SOURCE BACKGROUND MUSIC & RADIO BROWSER PLAYER ---
        const MUSIC_GENRES = [
            { id: "ambient",    label: "Ambient / Focus",   audiusGenre: "",            audiusSearch: "ambient focus",     ovQuery: "ambient calm instrumental",     iaQuery: '(ambient OR drone OR "space music")' },
            { id: "lofi",       label: "Lo-Fi / Chill",     audiusGenre: "Lo-Fi",       audiusSearch: "lofi chill",        ovQuery: "lofi chill beats",              iaQuery: '(lofi OR "lo-fi" OR chillhop OR chillout)' },
            { id: "classical",  label: "Classical",         audiusGenre: "Classical",   audiusSearch: "classical piano",   ovQuery: "classical piano orchestra",     iaQuery: '(classical OR piano OR sonata OR symphony)' },
            { id: "jazz",       label: "Jazz",              audiusGenre: "Jazz",        audiusSearch: "jazz",              ovQuery: "smooth jazz instrumental",      iaQuery: '(jazz OR swing OR bebop)' },
            { id: "electronic", label: "Electronic",        audiusGenre: "Electronic",  audiusSearch: "synthwave",         ovQuery: "electronic synth instrumental", iaQuery: '(electronic OR synthwave OR downtempo)' },
            { id: "hiphop",     label: "Hip-Hop / Beats",   audiusGenre: "Hip-Hop/Rap", audiusSearch: "instrumental beat", ovQuery: "hip hop instrumental beat",     iaQuery: '("hip hop" OR "hip-hop" OR instrumental)' },
            { id: "acoustic",   label: "Acoustic / Folk",   audiusGenre: "Acoustic",    audiusSearch: "acoustic guitar",   ovQuery: "acoustic guitar instrumental",  iaQuery: '(acoustic OR folk OR guitar)' },
            { id: "rock",       label: "Rock / Indie",      audiusGenre: "Rock",        audiusSearch: "indie rock",        ovQuery: "indie rock instrumental",       iaQuery: '(rock OR indie OR "post-rock")' }
        ];

        const RADIO_CATEGORIES = [
            { id: "top40",      label: "Top 40 / Hits",     tags: ["top 40", "hits"] },
            { id: "pop",        label: "Pop / Mainstream",  tags: ["pop", "chart"] },
            { id: "hiphop",     label: "Hip-Hop / R&B",     tags: ["hip hop", "rnb"] },
            { id: "dance",      label: "Dance / Club",      tags: ["dance", "house"] },
            { id: "electronic", label: "Electronic",        tags: ["electronic", "synthwave"] },
            { id: "lofi",       label: "Lo-Fi / Chill",     tags: ["lofi", "chillout"] },
            { id: "jazz",       label: "Jazz / Lounge",     tags: ["jazz", "lounge"] },
            { id: "rock",       label: "Rock / Alt",        tags: ["rock", "alternative"] },
            { id: "classical",  label: "Classical",         tags: ["classical"] },
            { id: "ambient",    label: "Ambient / Focus",   tags: ["ambient", "chill"] }
        ];

        const YT_CATEGORIES = [
            { id: "lofi",       label: "Lo-Fi / Study",     q: "lofi hip hop chill beats mix playlist", trendy: false },
            { id: "phonk",      label: "Phonk / Drift",     q: "phonk drift mix playlist", trendy: true },
            { id: "pop",        label: "Pop Hits",          q: "pop hits music playlist mix", trendy: true },
            { id: "hiphop",     label: "Hip-Hop / Beats",   q: "hip hop rap mix playlist", trendy: true },
            { id: "edm",        label: "Electronic / EDM",  q: "electronic edm mix playlist", trendy: true },
            { id: "rnb",        label: "R&B / Chill",       q: "rnb soul chill mix playlist", trendy: true },
            { id: "rock",       label: "Rock / Alt",        q: "rock alternative mix playlist", trendy: true },
            { id: "synthwave",  label: "Synthwave",         q: "synthwave retrowave mix playlist", trendy: false },
            { id: "classical",  label: "Classical Focus",   q: "classical piano study mix playlist", trendy: false },
            { id: "jazz",       label: "Jazz / Cafe",       q: "jazz cafe instrumental mix playlist", trendy: false },
            { id: "ost",        label: "Game / Anime OST",  q: "video game anime ost mix playlist", trendy: false },
            { id: "ambient",    label: "Ambient / Space",   q: "ambient space music 1 hour mix", trendy: false }
        ];

        const MUSIC_ICONS = {
            play:    `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6,4 20,12 6,20"/></svg>`,
            pause:   `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>`,
            stop:    `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="1.5"/></svg>`,
            prev:    `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="5" width="2.5" height="14" rx="1"/><polygon points="19,5 8.5,12 19,19"/></svg>`,
            next:    `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="5,5 15.5,12 5,19"/><rect x="16.5" y="5" width="2.5" height="14" rx="1"/></svg>`,
            shuffle: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>`,
            loop:    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`,
            refresh: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>`,
            volHigh: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
            volLow:  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>`,
            volMute: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`,
            close:   `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
            dot:     `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="12" r="5"/></svg>`
        };

        const MusicPlayer = {
            ctx: null,
            gainNode: null,
            sourceNode: null,
            buffer: null,
            audioEl: null,
            isPlaying: false,
            isLoadingTrack: false,
            isFetchingList: false,
            muted: false,
            offsetSec: 0,
            startedAtCtx: 0,
            radioStartedAt: 0,
            radioPausedElapsed: 0,
            durationSec: 0,
            activeItem: null,
            listsByTab: { tracks: [], radio: [], youtube: [] },
            indexByTab: { tracks: -1, radio: -1, youtube: -1 },
            failedUrls: new Set(),
            playlistCache: {},
            pageByKey: {},
            queryByTab: { tracks: "", radio: "", youtube: "" },
            statusText: "",
            _loadGen: 0,
            _fetchGen: 0,
            _activeAudioReq: null,
            _radioReader: null,
            _radioStreamSources: [],
            _radioNextTime: 0,
            _radioCleanup: null,
            ytIframe: null,
            ytHostEl: null,
            ytReady: false,
            ytCurTime: 0,
            ytDur: 0,
            _ytMsgBound: false,
            _ytListenTimer: null,
            _ytWatchdog: null,
            _ytFallbackTimer: null,
            _invInstances: null,
            _tickTimer: null,
            _seeking: false,

            getTab() {
                if (settings.musicTab === "radio") return "radio";
                if (settings.musicTab === "tracks") return "tracks";
                return "youtube";
            },

            getGenreObj(id) {
                return MUSIC_GENRES.find(g => g.id === id) || MUSIC_GENRES[0];
            },

            getRadioCatObj(id) {
                return RADIO_CATEGORIES.find(c => c.id === id) || RADIO_CATEGORIES[0];
            },

            getYtCatObj(id) {
                return YT_CATEGORIES.find(c => c.id === id) || YT_CATEGORIES[0];
            },

            gmText(url, timeoutMs = 10000) {
                return new Promise((resolve, reject) => {
                    gmRequest({
                        method: "GET",
                        url,
                        headers: { "Accept-Language": "en-US,en;q=0.9" },
                        timeout: timeoutMs,
                        onload: (res) => {
                            if (res.status < 200 || res.status >= 400) reject(new Error(`HTTP ${res.status}`));
                            else resolve(res.responseText || "");
                        },
                        onerror: () => reject(new Error("Network error")),
                        ontimeout: () => reject(new Error("Timeout"))
                    });
                });
            },

            extractYtInitialData(html) {
                if (!html) return null;
                const markers = ["var ytInitialData = ", 'window["ytInitialData"] = ', "ytInitialData = "];
                for (const mk of markers) {
                    const idx = html.indexOf(mk);
                    if (idx === -1) continue;
                    const start = html.indexOf("{", idx + mk.length);
                    if (start === -1) continue;
                    let depth = 0, inStr = false, esc = false;
                    for (let i = start; i < html.length; i++) {
                        const ch = html[i];
                        if (inStr) {
                            if (esc) esc = false;
                            else if (ch === "\\") esc = true;
                            else if (ch === '"') inStr = false;
                        } else {
                            if (ch === '"') inStr = true;
                            else if (ch === "{") depth++;
                            else if (ch === "}") {
                                depth--;
                                if (depth === 0) {
                                    try { return JSON.parse(html.slice(start, i + 1)); }
                                    catch (_) { break; }
                                }
                            }
                        }
                    }
                }
                return null;
            },

            parseDurationStr(txt) {
                if (!txt || typeof txt !== "string") return 0;
                const parts = txt.trim().split(":").map(n => parseInt(n, 10));
                if (parts.some(Number.isNaN)) return 0;
                return parts.reduce((acc, v) => acc * 60 + v, 0);
            },

            parseYtInput(raw) {
                const s = String(raw || "").trim();
                if (!s) return { kind: "empty" };
                const plM = s.match(/[?&]list=([a-zA-Z0-9_-]{10,})/) || (/^(PL|OLAK|UU|RD)[a-zA-Z0-9_-]{10,}$/.test(s) ? [s, s] : null);
                if (plM && !s.includes("watch?v=")) return { kind: "playlist", listId: plM[1] };
                const vidM = s.match(/(?:youtube\.com\/(?:watch\?.*?v=|shorts\/|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/) || (/^[a-zA-Z0-9_-]{11}$/.test(s) ? [s, s] : null);
                if (vidM && plM) return { kind: "playlist", listId: plM[1], seedVideoId: vidM[1] };
                if (vidM) return { kind: "video", videoId: vidM[1] };
                if (plM) return { kind: "playlist", listId: plM[1] };
                return { kind: "search", query: s };
            },

            scoreYtRecency(title, pubText = "") {
                let s = 0;
                const t = String(title || "");
                const p = String(pubText || "").toLowerCase();
                if (/\b2026\b/.test(t)) s += 90;
                else if (/\b2025\b/.test(t)) s += 32;
                if (/\b(new|latest|fresh|trending|hits|updated|top\s*50|chart)\b/i.test(t)) s += 24;
                if (/\b(201\d|2020|2021|2022|2023)\b/.test(t)) s -= 32;

                if (p) {
                    const nM = p.match(/(\d+)/);
                    const n = nM ? parseInt(nM[1], 10) : 1;
                    if (/minute|hour|just|today/.test(p)) s += 115;
                    else if (/day/.test(p)) s += Math.max(82, 105 - n);
                    else if (/week/.test(p)) s += Math.max(60, 82 - n * 4);
                    else if (/month/.test(p)) s += Math.max(12, 58 - n * 4);
                    else if (/year/.test(p)) s += (n <= 1 ? 4 : -22 * Math.min(3, n));
                }
                return s;
            },

            collectYtRenderers(obj, outVideos, seenIds, outPlaylists = null, seenPlaylists = null, depth = 0, sourceTag = "") {
                if (!obj || typeof obj !== "object" || depth > 22 || outVideos.length >= 160) return;
                if (Array.isArray(obj)) {
                    for (const item of obj) this.collectYtRenderers(item, outVideos, seenIds, outPlaylists, seenPlaylists, depth + 1, sourceTag);
                    return;
                }
                const pr = obj.playlistRenderer || obj.compactPlaylistRenderer || obj.gridPlaylistRenderer;
                if (pr && pr.playlistId && outPlaylists && seenPlaylists && !seenPlaylists.has(pr.playlistId)) {
                    seenPlaylists.add(pr.playlistId);
                    const plTitle = pr.title?.simpleText || pr.title?.runs?.map(r => r.text).join("") || "Playlist";
                    outPlaylists.push({ id: pr.playlistId, title: plTitle, recency: this.scoreYtRecency(plTitle, "") });
                }
                const lvm = obj.lockupViewModel;
                if (lvm && lvm.contentId) {
                    const cid = String(lvm.contentId);
                    const ctype = String(lvm.contentType || "");
                    const meta = lvm.metadata?.lockupMetadataViewModel;
                    const title = meta?.title?.content || "";
                    const rows = meta?.metadata?.contentMetadataViewModel?.metadataRows || [];
                    const artist = rows?.[0]?.metadataParts?.[0]?.text?.content || "YouTube";
                    const rowStr = JSON.stringify(rows);
                    const pubM = rowStr.match(/"content"\s*:\s*"([^"]*?\bago\b[^"]*)"/i);
                    const pubText = pubM ? pubM[1] : "";
                    if (ctype.includes("PLAYLIST") || /^(PL|OLAK|UU|RD)/.test(cid)) {
                        if (outPlaylists && seenPlaylists && !seenPlaylists.has(cid)) {
                            seenPlaylists.add(cid);
                            outPlaylists.push({ id: cid, title: String(title || "Playlist").trim(), recency: this.scoreYtRecency(title, pubText) });
                        }
                    } else if ((ctype.includes("VIDEO") || /^[a-zA-Z0-9_-]{11}$/.test(cid)) && !seenIds.has(cid)) {
                        const imgStr = JSON.stringify(lvm.contentImage || "");
                        const liveFlag = /"text"\s*:\s*"LIVE"/i.test(imgStr) || /THUMBNAIL_OVERLAY_BADGE_STYLE_LIVE/i.test(imgStr);
                        const durM = imgStr.match(/"text"\s*:\s*"(\d{1,2}:\d{2}(?::\d{2})?)"/);
                        const dur = durM ? this.parseDurationStr(durM[1]) : 0;
                        if (liveFlag || dur === 0 || (dur >= 45 && dur <= 86400)) {
                            seenIds.add(cid);
                            const tag = sourceTag || (liveFlag ? "YT Live" : (dur >= 900 ? "YT Mix" : "YouTube"));
                            outVideos.push({
                                id: `yt:${cid}`,
                                videoId: cid,
                                title: String(title || "YouTube Mix").trim(),
                                artist: String(artist).trim(),
                                durationSec: dur,
                                isLive: liveFlag,
                                recency: this.scoreYtRecency(title, pubText),
                                fromPlaylist: Boolean(sourceTag),
                                source: tag,
                                isYouTube: true,
                                isRadio: false,
                                url: `https://www.youtube.com/watch?v=${cid}`
                            });
                        }
                    }
                }
                const vr = obj.videoRenderer || obj.playlistVideoRenderer || obj.compactVideoRenderer || obj.gridVideoRenderer;
                if (vr && vr.videoId && !seenIds.has(vr.videoId)) {
                    const title = vr.title?.runs?.map(r => r.text).join("") || vr.title?.simpleText || "YouTube Track";
                    const artist = vr.ownerText?.runs?.[0]?.text || vr.shortBylineText?.runs?.[0]?.text || vr.longBylineText?.runs?.[0]?.text || "YouTube";
                    const lenTxt = vr.lengthText?.simpleText || vr.lengthText?.runs?.[0]?.text || "";
                    const pubText = vr.publishedTimeText?.simpleText || vr.publishedTimeText?.runs?.[0]?.text || "";
                    const dur = this.parseDurationStr(lenTxt);
                    const isLive = Boolean(
                        vr.badges?.some(b => /LIVE/i.test(b?.metadataBadgeRenderer?.label || "")) ||
                        /LIVE/i.test(vr.thumbnailOverlays?.[0]?.thumbnailOverlayTimeStatusRenderer?.style || "")
                    );
                    if (isLive || dur === 0 || (dur >= 45 && dur <= 86400)) {
                        seenIds.add(vr.videoId);
                        const tag = sourceTag || (isLive ? "YT Live" : (dur >= 900 ? "YT Mix" : "YouTube"));
                        outVideos.push({
                            id: `yt:${vr.videoId}`,
                            videoId: vr.videoId,
                            title: String(title).trim(),
                            artist: String(artist).trim(),
                            durationSec: dur,
                            isLive,
                            recency: this.scoreYtRecency(title, pubText),
                            fromPlaylist: Boolean(sourceTag),
                            source: tag,
                            isYouTube: true,
                            isRadio: false,
                            url: `https://www.youtube.com/watch?v=${vr.videoId}`
                        });
                    }
                }
                for (const v of Object.values(obj)) {
                    if (v && typeof v === "object") this.collectYtRenderers(v, outVideos, seenIds, outPlaylists, seenPlaylists, depth + 1, sourceTag);
                }
            },

            async getHealthyInvidiousHosts() {
                if (Array.isArray(this._invInstances) && this._invInstances.length) return this._invInstances;
                const fallback = ["https://invidious.nerdvpn.de", "https://inv.nadeko.net", "https://invidious.tiekoetter.com"];
                try {
                    const list = await this.gmJson("https://api.invidious.io/instances.json?sort_by=health", 5000);
                    if (Array.isArray(list)) {
                        const apiUrls = list
                            .filter(row => Array.isArray(row) && row[1]?.api === true && row[1]?.type === "https" && row[1]?.uri)
                            .map(row => String(row[1].uri).replace(/\/+$/, ""))
                            .slice(0, 6);
                        if (apiUrls.length) {
                            this._invInstances = [...new Set([...apiUrls, ...fallback])];
                            return this._invInstances;
                        }
                    }
                } catch (_) {}
                this._invInstances = fallback;
                return fallback;
            },

            async resolveInvidiousAudio(videoId) {
                const hosts = await this.getHealthyInvidiousHosts();
                for (const h of hosts.slice(0, 4)) {
                    try {
                        const data = await this.gmJson(`${h}/api/v1/videos/${encodeURIComponent(videoId)}`, 4500);
                        const af = Array.isArray(data?.adaptiveFormats) ? data.adaptiveFormats : [];
                        const audioOnly = af
                            .filter(f => f?.url && String(f.type || "").startsWith("audio/"))
                            .sort((a, b) => (parseInt(b.bitrate, 10) || 0) - (parseInt(a.bitrate, 10) || 0));
                        if (audioOnly[0]?.url && /^https?:\/\//i.test(audioOnly[0].url)) return audioOnly[0].url;
                        const fs = Array.isArray(data?.formatStreams) ? data.formatStreams : [];
                        if (fs[0]?.url && /^https?:\/\//i.test(fs[0].url)) return fs[0].url;
                    } catch (_) {}
                }
                return null;
            },

            async fetchYouTubeTracks(catObj, customQ = "", page = 1) {
                const parsed = this.parseYtInput(customQ);
                const seen = new Set();
                const seenPlaylists = new Set();
                const out = [];
                const playlists = [];

                if (parsed.kind === "video") {
                    try {
                        const oe = await this.gmJson(`https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${parsed.videoId}`)}&format=json`, 5000);
                        out.push({
                            id: `yt:${parsed.videoId}`,
                            videoId: parsed.videoId,
                            title: String(oe?.title || parsed.videoId).trim(),
                            artist: String(oe?.author_name || "YouTube").trim(),
                            durationSec: 0,
                            source: "YouTube",
                            isYouTube: true,
                            isRadio: false,
                            url: `https://www.youtube.com/watch?v=${parsed.videoId}`
                        });
                        seen.add(parsed.videoId);
                    } catch (_) {
                        out.push({
                            id: `yt:${parsed.videoId}`,
                            videoId: parsed.videoId,
                            title: `YouTube (${parsed.videoId})`,
                            artist: "YouTube",
                            durationSec: 0,
                            source: "YouTube",
                            isYouTube: true,
                            isRadio: false,
                            url: `https://www.youtube.com/watch?v=${parsed.videoId}`
                        });
                        seen.add(parsed.videoId);
                    }
                    try {
                        const relHtml = await this.gmText(`https://www.youtube.com/watch?v=${parsed.videoId}`, 7500);
                        const relData = this.extractYtInitialData(relHtml);
                        if (relData) this.collectYtRenderers(relData, out, seen, playlists, seenPlaylists);
                    } catch (_) {}
                    return out;
                }

                if (parsed.kind === "playlist") {
                    try {
                        const plHtml = await this.gmText(`https://www.youtube.com/playlist?list=${encodeURIComponent(parsed.listId)}`, 9000);
                        const plData = this.extractYtInitialData(plHtml);
                        if (plData) this.collectYtRenderers(plData, out, seen, null, null, 0, "YT Playlist");
                    } catch (_) {}
                    if (out.length) return out;
                }

                const isTrendy = Boolean(catObj?.trendy || /\b(2026|new|latest|trending|hits)\b/i.test(customQ || ""));
                const qStr = parsed.kind === "search" ? parsed.query : (catObj.q || catObj.label);
                const altSuffixes = isTrendy
                    ? [" 2026", " 2026 mix", " new playlist 2026", " 1 hour 2026", " latest hits 2026"]
                    : ["", " 1 hour mix", " full album compilation", " study session", " best of mix"];
                const qVar = qStr + altSuffixes[(page - 1) % altSuffixes.length];

                const searchUrls = isTrendy
                    ? [
                        `https://www.youtube.com/results?search_query=${encodeURIComponent(qVar)}&sp=EgIYAg%3D%3D`, // >20 min mixes & compilations
                        `https://www.youtube.com/results?search_query=${encodeURIComponent(qVar)}&sp=EgIQAw%3D%3D`, // Playlists
                        `https://www.youtube.com/results?search_query=${encodeURIComponent(qVar)}&sp=EgIIBQ%3D%3D`, // Upload date: this year
                        `https://www.youtube.com/results?search_query=${encodeURIComponent(qVar)}`
                      ]
                    : [
                        `https://www.youtube.com/results?search_query=${encodeURIComponent(qVar)}&sp=EgIYAg%3D%3D`,
                        `https://www.youtube.com/results?search_query=${encodeURIComponent(qVar)}&sp=EgIQAw%3D%3D`,
                        `https://www.youtube.com/results?search_query=${encodeURIComponent(qVar)}`
                      ];

                const searchResults = await Promise.allSettled(searchUrls.map(u => this.gmText(u, 9000)));
                const longAndGeneralVideos = [];
                for (const res of searchResults) {
                    if (res.status !== "fulfilled" || !res.value) continue;
                    const data = this.extractYtInitialData(res.value);
                    if (data) this.collectYtRenderers(data, longAndGeneralVideos, seen, playlists, seenPlaylists);
                }

                const sortedPls = playlists.slice().sort((a, b) => {
                    const aRd = a.id.startsWith("RD") ? 1 : 0;
                    const bRd = b.id.startsWith("RD") ? 1 : 0;
                    if (aRd !== bRd) return aRd - bRd;
                    return (b.recency || 0) - (a.recency || 0);
                }).slice(0, 3);

                const plVideos = [];
                if (sortedPls.length) {
                    const plPages = await Promise.allSettled(
                        sortedPls.map(pl => this.gmText(`https://www.youtube.com/playlist?list=${encodeURIComponent(pl.id)}`, 8500).then(h => ({ pl, h })))
                    );
                    for (const res of plPages) {
                        if (res.status !== "fulfilled" || !res.value?.h) continue;
                        const pData = this.extractYtInitialData(res.value.h);
                        if (pData) {
                            const tmp = [];
                            this.collectYtRenderers(pData, tmp, seen, null, null, 0, "YT Playlist");
                            const plBoost = Math.max(0, res.value.pl?.recency || 0);
                            tmp.forEach(item => { item.recency = (item.recency || 0) + Math.round(plBoost * 0.5); });
                            plVideos.push(...tmp);
                        }
                    }
                }

                const longMixes = longAndGeneralVideos.filter(v => v.durationSec >= 900 || v.isLive);
                const shortVids = longAndGeneralVideos.filter(v => !v.isLive && v.durationSec < 900);
                if (isTrendy) {
                    longMixes.sort((a, b) => (b.recency || 0) - (a.recency || 0));
                    plVideos.sort((a, b) => (b.recency || 0) - (a.recency || 0));
                    shortVids.sort((a, b) => (b.recency || 0) - (a.recency || 0));
                }
                out.push(...longMixes, ...plVideos, ...shortVids);

                if (out.length < 15) {
                    const hosts = await this.getHealthyInvidiousHosts();
                    for (const h of hosts.slice(0, 3)) {
                        try {
                            const [plRows, vRows] = await Promise.allSettled([
                                this.gmJson(`${h}/api/v1/search?q=${encodeURIComponent(qVar)}&type=playlist`, 5000),
                                this.gmJson(`${h}/api/v1/search?q=${encodeURIComponent(qVar)}&type=video&duration=long`, 5000)
                            ]);
                            if (plRows.status === "fulfilled" && Array.isArray(plRows.value) && plRows.value[0]?.playlistId) {
                                try {
                                    const pDetail = await this.gmJson(`${h}/api/v1/playlists/${encodeURIComponent(plRows.value[0].playlistId)}`, 5000);
                                    for (const pv of (pDetail?.videos || [])) {
                                        if (!pv?.videoId || seen.has(pv.videoId)) continue;
                                        const dur = parseInt(pv.lengthSeconds, 10) || 0;
                                        if (dur > 0 && dur < 45) continue;
                                        seen.add(pv.videoId);
                                        out.push({
                                            id: `yt:${pv.videoId}`, videoId: pv.videoId,
                                            title: String(pv.title || "YouTube Track").trim(),
                                            artist: String(pv.author || "YouTube").trim(),
                                            durationSec: dur, source: "YT Playlist",
                                            isYouTube: true, isRadio: false,
                                            url: `https://www.youtube.com/watch?v=${pv.videoId}`
                                        });
                                    }
                                } catch (_) {}
                            }
                            if (vRows.status === "fulfilled" && Array.isArray(vRows.value)) {
                                for (const r of vRows.value) {
                                    if (!r?.videoId || seen.has(r.videoId)) continue;
                                    const dur = parseInt(r.lengthSeconds, 10) || 0;
                                    if (dur > 0 && dur < 45) continue;
                                    seen.add(r.videoId);
                                    out.push({
                                        id: `yt:${r.videoId}`, videoId: r.videoId,
                                        title: String(r.title || "YouTube Mix").trim(),
                                        artist: String(r.author || "YouTube").trim(),
                                        durationSec: dur, isLive: Boolean(r.liveNow),
                                        source: r.liveNow ? "YT Live" : (dur >= 900 ? "YT Mix" : "YouTube"),
                                        isYouTube: true, isRadio: false,
                                        url: `https://www.youtube.com/watch?v=${r.videoId}`
                                    });
                                }
                            }
                            if (out.length >= 15) break;
                        } catch (_) {}
                    }
                }
                return out.slice(0, 150);
            },

            getVisibleList() {
                return this.listsByTab[this.getTab()] || [];
            },

            ensureCtx() {
                if (!this.ctx) {
                    const AC = _pageWin.AudioContext || window.AudioContext || window.webkitAudioContext;
                    if (!AC) throw new Error("Web Audio API unavailable");
                    this.ctx = new AC();
                    this.gainNode = this.ctx.createGain();
                    this.gainNode.connect(this.ctx.destination);
                }
                if (this.ctx.state === "suspended") {
                    try { Promise.resolve(this.ctx.resume()).catch(() => {}); } catch (_) {}
                }
                const vol = this.muted ? 0 : Math.min(1, Math.max(0, parseFloat(settings.musicVolume) ?? 0.45));
                this.gainNode.gain.setValueAtTime(vol, this.ctx.currentTime);
                return this.ctx;
            },

            decodeAudio(ctx, buf) {
                return new Promise((resolve, reject) => {
                    try {
                        const ret = ctx.decodeAudioData(buf, resolve, reject);
                        if (ret && typeof ret.then === "function") ret.then(resolve, reject);
                    } catch (err) {
                        reject(err);
                    }
                });
            },

            gmJson(url, timeoutMs = 9000) {
                return new Promise((resolve, reject) => {
                    gmRequest({
                        method: "GET",
                        url,
                        headers: { "Accept": "application/json" },
                        timeout: timeoutMs,
                        onload: (res) => {
                            if (res.status < 200 || res.status >= 300) {
                                reject(new Error(`HTTP ${res.status}`));
                                return;
                            }
                            try { resolve(JSON.parse(res.responseText)); }
                            catch (e) { reject(e); }
                        },
                        onerror: () => reject(new Error("Network error")),
                        ontimeout: () => reject(new Error("Timeout"))
                    });
                });
            },

            fetchAudius(genreObj, customQ = "", page = 1) {
                const hosts = ["https://api.audius.co", "https://discoveryprovider.audius.co"];
                const appName = "ChessAudioPlayer";
                const offset = ((page - 1) * 20) % 60;
                const queryApi = async (pathBuilder) => {
                    for (const host of hosts) {
                        try {
                            const json = await this.gmJson(pathBuilder(host), 7500);
                            if (Array.isArray(json?.data) && json.data.length) return { host, rows: json.data };
                        } catch (_) {}
                    }
                    return { host: hosts[0], rows: [] };
                };
                return (async () => {
                    const raw = [];
                    if (!customQ && genreObj.audiusGenre) {
                        const r1 = await queryApi(h => `${h}/v1/tracks/trending?genre=${encodeURIComponent(genreObj.audiusGenre)}&limit=25&offset=${offset}&app_name=${appName}`);
                        r1.rows.forEach(t => raw.push({ t, host: r1.host }));
                    }
                    const qTerm = customQ || (raw.length < 10 ? (genreObj.audiusSearch || genreObj.label) : "");
                    if (qTerm) {
                        const r2 = await queryApi(h => `${h}/v1/tracks/search?query=${encodeURIComponent(qTerm)}&limit=25&app_name=${appName}`);
                        r2.rows.forEach(t => raw.push({ t, host: r2.host }));
                    }
                    const out = [];
                    const seenIds = new Set();
                    for (const { t, host } of raw) {
                        if (!t || !t.id || seenIds.has(t.id)) continue;
                        if (t.is_streamable === false || t.is_stream_gated) continue;
                        if (t.access && t.access.stream === false) continue;
                        const dur = Number(t.duration) || 0;
                        if (dur > 0 && (dur < 35 || dur > 720)) continue;
                        seenIds.add(t.id);
                        const altHost = hosts.find(h => h !== host) || host;
                        out.push({
                            id: `aud:${t.id}`,
                            title: String(t.title || "Untitled").trim(),
                            artist: String(t.user?.name || t.user?.handle || "Audius Artist").trim(),
                            durationSec: dur,
                            source: "Audius",
                            isRadio: false,
                            url: `${host}/v1/tracks/${t.id}/stream?app_name=${appName}`,
                            fallbackUrl: `${altHost}/v1/tracks/${t.id}/stream?app_name=${appName}`
                        });
                    }
                    return out;
                })();
            },

            fetchOpenverse(genreObj, customQ = "", page = 1) {
                const q = customQ || genreObj.ovQuery || genreObj.label;
                const ovPage = ((page - 1) % 5) + 1;
                const url = `https://api.openverse.org/v1/audio/?q=${encodeURIComponent(q)}&category=music&page_size=20&page=${ovPage}`;
                return this.gmJson(url, 8500).then((json) => {
                    const list = Array.isArray(json?.results) ? json.results : [];
                    const out = [];
                    for (const r of list) {
                        if (!r || !r.url || !/^https?:\/\//i.test(r.url)) continue;
                        const durMs = Number(r.duration) || 0;
                        if (durMs < 40000 || durMs > 660000) continue;
                        const ft = String(r.filetype || "").toLowerCase();
                        if (ft && !/^(mp3|mp32|ogg|oga|wav|m4a|aac|flac)$/.test(ft)) continue;
                        out.push({
                            id: `ov:${r.id || r.url}`,
                            title: String(r.title || "Untitled").replace(/\.[a-z0-9]{2,4}$/i, "").trim(),
                            artist: String(r.creator || r.source || "Openverse").trim(),
                            durationSec: Math.round(durMs / 1000),
                            source: "Openverse",
                            isRadio: false,
                            url: r.url
                        });
                    }
                    return out;
                }).catch(() => []);
            },

            fetchInternetArchive(genreObj, customQ = "", page = 1) {
                const subj = customQ
                    ? `(${customQ.replace(/["()]/g, " ")})`
                    : (genreObj.iaQuery || genreObj.label);
                const q = `mediatype:(audio) AND -access-restricted-item:(true) AND (collection:netlabels OR collection:audio_music OR collection:opensource_audio OR collection:78rpm) AND ${subj}`;
                const iaPage = ((page - 1) % 4) + 1;
                const searchUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier&fl[]=title&fl[]=creator&rows=12&page=${iaPage}&output=json&sort[]=downloads+desc`;
                return this.gmJson(searchUrl, 8500).then(async (json) => {
                    const docs = Array.isArray(json?.response?.docs) ? json.response.docs : [];
                    if (!docs.length) return [];
                    const shuffled = docs.slice().sort(() => Math.random() - 0.5).slice(0, 4);
                    const metaResults = await Promise.allSettled(
                        shuffled.map(d => this.gmJson(`https://archive.org/metadata/${encodeURIComponent(d.identifier)}/files`, 7000).then(m => ({ doc: d, m })))
                    );
                    const out = [];
                    for (const res of metaResults) {
                        if (res.status !== "fulfilled") continue;
                        const { doc, m } = res.value;
                        const files = Array.isArray(m?.result) ? m.result : [];
                        const mp3s = files.filter(f => {
                            if (!f?.name || !/\.mp3$/i.test(f.name)) return false;
                            const sz = parseInt(f.size, 10) || 0;
                            if (sz && (sz < 400000 || sz > 24000000)) return false;
                            return true;
                        });
                        if (!mp3s.length) continue;
                        const pick = mp3s[Math.floor(Math.random() * Math.min(3, mp3s.length))];
                        const lenSec = Math.round(parseFloat(pick.length) || 0);
                        if (lenSec > 720) continue;
                        const rawTitle = pick.title || doc.title || pick.name.replace(/\.mp3$/i, "");
                        const rawArtist = pick.creator || (Array.isArray(doc.creator) ? doc.creator[0] : doc.creator) || "Internet Archive";
                        out.push({
                            id: `ia:${doc.identifier}/${pick.name}`,
                            title: String(Array.isArray(rawTitle) ? rawTitle[0] : rawTitle).trim(),
                            artist: String(rawArtist).trim(),
                            durationSec: lenSec,
                            source: "Archive.org",
                            isRadio: false,
                            url: `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${encodeURIComponent(pick.name)}`
                        });
                    }
                    return out;
                }).catch(() => []);
            },

            async fetchRadioStations(catObj, customQ = "", page = 1) {
                const hosts = [
                    "https://de1.api.radio-browser.info",
                    "https://fi1.api.radio-browser.info",
                    "https://at1.api.radio-browser.info",
                    "https://all.api.radio-browser.info"
                ];
                const offset = ((page - 1) * 35) % 140;
                const queryHost = async (path) => {
                    for (const h of hosts) {
                        try {
                            const data = await this.gmJson(`${h}${path}`, 8000);
                            if (Array.isArray(data)) return data;
                        } catch (_) {}
                    }
                    return [];
                };

                let rows = [];
                if (customQ) {
                    const byName = await queryHost(`/json/stations/search?name=${encodeURIComponent(customQ)}&hidebroken=true&is_https=true&order=votes&reverse=true&limit=40&offset=${offset}`);
                    rows = byName.slice();
                    if (rows.length < 12) {
                        const byTag = await queryHost(`/json/stations/search?tag=${encodeURIComponent(customQ.toLowerCase())}&hidebroken=true&is_https=true&order=votes&reverse=true&limit=30&offset=${offset}`);
                        rows.push(...byTag);
                    }
                } else {
                    const tags = Array.isArray(catObj.tags) ? catObj.tags : ["top 40"];
                    const primary = await queryHost(`/json/stations/search?tag=${encodeURIComponent(tags[0])}&hidebroken=true&is_https=true&order=votes&reverse=true&limit=40&offset=${offset}`);
                    rows = primary.slice();
                    if (tags[1] && rows.length < 24) {
                        const sec = await queryHost(`/json/stations/search?tag=${encodeURIComponent(tags[1])}&hidebroken=true&is_https=true&order=votes&reverse=true&limit=30&offset=${offset}`);
                        rows.push(...sec);
                    }
                }

                const out = [];
                const seen = new Set();
                for (const s of rows) {
                    if (!s || s.lastcheckok !== 1 || s.hls === 1) continue;
                    const url = String(s.url_resolved || s.url || "").trim();
                    if (!/^https:\/\//i.test(url)) continue;
                    if (/\.(m3u8|pls|asx)(\?|$)/i.test(url)) continue;
                    const codec = String(s.codec || "").toUpperCase();
                    if (codec && !/^(MP3|AAC|AAC\+|OGG|FLAC|OPUS)$/.test(codec)) continue;
                    const key = s.stationuuid || url;
                    if (seen.has(key) || seen.has(url)) continue;
                    seen.add(key);
                    seen.add(url);
                    const meta = [s.countrycode || s.country, codec, s.bitrate ? `${s.bitrate}kbps` : ""].filter(Boolean).join(" · ");
                    out.push({
                        id: `rb:${key}`,
                        title: String(s.name || "Radio Station").trim(),
                        artist: meta || "Live Radio",
                        durationSec: 0,
                        source: "Radio",
                        codec,
                        isRadio: true,
                        url
                    });
                    if (out.length >= 45) break;
                }
                return out;
            },

            interleaveAndDedup(lists) {
                const out = [];
                const seen = new Set();
                const maxLen = Math.max(0, ...lists.map(l => l.length));
                for (let i = 0; i < maxLen; i++) {
                    for (const list of lists) {
                        const item = list[i];
                        if (!item) continue;
                        const key = (item.title + "|" + item.artist).toLowerCase().replace(/[^a-z0-9|]/g, "");
                        if (seen.has(key)) continue;
                        seen.add(key);
                        out.push(item);
                    }
                }
                return out;
            },

            async loadTabList(tab, catId, customQ = "", forceRefresh = false) {
                const isRadio = tab === "radio";
                const isYt = tab === "youtube";
                const cleanQ = String(customQ || "").trim();
                const catObj = isRadio ? this.getRadioCatObj(catId) : (isYt ? this.getYtCatObj(catId) : this.getGenreObj(catId));
                const cacheKey = `${tab}:${cleanQ ? "q:" + cleanQ.toLowerCase() : "c:" + catObj.id}`;
                if (!forceRefresh && Array.isArray(this.playlistCache[cacheKey]) && this.playlistCache[cacheKey].length) {
                    this.listsByTab[tab] = this.playlistCache[cacheKey].slice();
                    if (!isRadio && settings.musicShuffle) {
                        if (isYt) {
                            const head = this.listsByTab[tab].slice(0, 6);
                            const tail = this.listsByTab[tab].slice(6);
                            this.shuffleList(tail);
                            this.listsByTab[tab] = [...head, ...tail];
                        } else {
                            this.shuffleList(this.listsByTab[tab]);
                        }
                    }
                    this.indexByTab[tab] = this.activeItem ? this.listsByTab[tab].findIndex(x => x.id === this.activeItem.id) : -1;
                    if (!this.isPlaying && !this.isLoadingTrack) {
                        this.statusText = `${this.listsByTab[tab].length} ${isRadio ? "stations" : "tracks"} ready`;
                    }
                    this.renderUI();
                    return this.listsByTab[tab];
                }

                const fGen = ++this._fetchGen;
                this.isFetchingList = true;
                if (!this.isPlaying && !this.isLoadingTrack) {
                    this.statusText = `Fetching ${cleanQ || catObj.label} ${isRadio ? "stations" : "tracks"}...`;
                }
                this.renderUI();

                const nextPage = forceRefresh ? ((this.pageByKey[cacheKey] || 1) + 1) : 1;
                this.pageByKey[cacheKey] = nextPage;

                try {
                    let combined = [];
                    if (isRadio) {
                        combined = await this.fetchRadioStations(catObj, cleanQ, nextPage);
                        if (fGen !== this._fetchGen) return [];
                    } else if (isYt) {
                        combined = await this.fetchYouTubeTracks(catObj, cleanQ, nextPage);
                        if (fGen !== this._fetchGen) return [];
                    } else {
                        const [audRes, ovRes, iaRes] = await Promise.allSettled([
                            this.fetchAudius(catObj, cleanQ, nextPage),
                            this.fetchOpenverse(catObj, cleanQ, nextPage),
                            this.fetchInternetArchive(catObj, cleanQ, nextPage)
                        ]);
                        if (fGen !== this._fetchGen) return [];
                        const aud = audRes.status === "fulfilled" ? audRes.value : [];
                        const ov  = ovRes.status  === "fulfilled" ? ovRes.value  : [];
                        const ia  = iaRes.status  === "fulfilled" ? iaRes.value  : [];
                        combined = this.interleaveAndDedup([aud, ov, ia]);
                    }

                    if (!combined.length && nextPage > 1) {
                        this.pageByKey[cacheKey] = 1;
                        combined = this.playlistCache[cacheKey] || [];
                    }
                    if (combined.length) {
                        const cacheKeys = Object.keys(this.playlistCache);
                        if (cacheKeys.length > 24) delete this.playlistCache[cacheKeys[0]];
                        this.playlistCache[cacheKey] = combined.slice();
                    }
                    this.listsByTab[tab] = combined.slice();
                    if (!isRadio && settings.musicShuffle && this.listsByTab[tab].length > 1) {
                        if (isYt) {
                            const head = this.listsByTab[tab].slice(0, 6);
                            const tail = this.listsByTab[tab].slice(6);
                            this.shuffleList(tail);
                            this.listsByTab[tab] = [...head, ...tail];
                        } else {
                            this.shuffleList(this.listsByTab[tab]);
                        }
                    }
                    this.indexByTab[tab] = this.activeItem ? this.listsByTab[tab].findIndex(x => x.id === this.activeItem.id) : -1;
                    if (!this.isPlaying && !this.isLoadingTrack) {
                        this.statusText = this.listsByTab[tab].length
                            ? `${this.listsByTab[tab].length} ${isRadio ? "stations" : "tracks"} loaded`
                            : `No ${isRadio ? "stations" : "tracks"} found — try another category`;
                    }
                } finally {
                    if (fGen === this._fetchGen) {
                        this.isFetchingList = false;
                        this.renderUI();
                    }
                }
                return this.listsByTab[tab];
            },

            shuffleList(arr) {
                for (let i = arr.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    const tmp = arr[i];
                    arr[i] = arr[j];
                    arr[j] = tmp;
                }
            },

            abortDownload() {
                if (this._activeAudioReq) {
                    try { this._activeAudioReq.abort(); } catch (_) {}
                    this._activeAudioReq = null;
                }
            },

            stopSource() {
                if (this.sourceNode) {
                    const s = this.sourceNode;
                    this.sourceNode = null;
                    s.onended = null;
                    try { s.stop(0); } catch (_) {}
                    try { s.disconnect(); } catch (_) {}
                }
            },

            stopRadioAudio() {
                if (typeof this._radioCleanup === "function") {
                    try { this._radioCleanup(); } catch (_) {}
                    this._radioCleanup = null;
                }
                if (this._radioReader) {
                    try { this._radioReader.cancel(); } catch (_) {}
                    this._radioReader = null;
                }
                if (Array.isArray(this._radioStreamSources) && this._radioStreamSources.length) {
                    for (const s of this._radioStreamSources) {
                        try { s.stop(0); } catch (_) {}
                        try { s.disconnect(); } catch (_) {}
                    }
                    this._radioStreamSources = [];
                }
                if (this.audioEl) {
                    try { this.audioEl.pause(); } catch (_) {}
                    try { this.audioEl.removeAttribute("src"); this.audioEl.load(); } catch (_) {}
                }
            },

            stopYouTubeEmbed() {
                if (this._ytCspCleanup) { try { this._ytCspCleanup(); } catch (_) {} this._ytCspCleanup = null; }
                if (this._ytListenTimer) { clearInterval(this._ytListenTimer); this._ytListenTimer = null; }
                if (this._ytWatchdog) { clearTimeout(this._ytWatchdog); this._ytWatchdog = null; }
                if (this._ytFallbackTimer) { clearTimeout(this._ytFallbackTimer); this._ytFallbackTimer = null; }
                if (this.ytIframe) {
                    try { this.ytIframe.src = "about:blank"; } catch (_) {}
                    try { this.ytIframe.remove(); } catch (_) {}
                    this.ytIframe = null;
                }
                this.ytReady = false;
                this.ytCurTime = 0;
                this.ytDur = 0;
            },

            ytCmd(func, args = []) {
                if (!this.ytIframe?.contentWindow) return;
                try {
                    this.ytIframe.contentWindow.postMessage(JSON.stringify({ event: "command", func, args }), "*");
                } catch (_) {}
            },

            ensureYtMessageListener() {
                if (this._ytMsgBound) return;
                this._ytMsgBound = true;
                window.addEventListener("message", (ev) => {
                    if (ev.origin !== "https://www.youtube.com" && ev.origin !== "https://www.youtube-nocookie.com") return;
                    if (!this.ytIframe || ev.source !== this.ytIframe.contentWindow) return;
                    let msg;
                    try { msg = typeof ev.data === "string" ? JSON.parse(ev.data) : ev.data; } catch (_) { return; }
                    if (!msg || typeof msg !== "object") return;
                    const item = this.activeItem;
                    if (!item || !item.isYouTube) return;

                    if (msg.event === "onReady" || msg.event === "initialDelivery") {
                        this.ytReady = true;
                        if (this._ytListenTimer) { clearInterval(this._ytListenTimer); this._ytListenTimer = null; }
                        if (this._ytWatchdog) { clearTimeout(this._ytWatchdog); this._ytWatchdog = null; }
                        const vol = this.muted ? 0 : Math.min(100, Math.max(0, Math.round((parseFloat(settings.musicVolume) ?? 0.45) * 100)));
                        this.ytCmd("setVolume", [vol]);
                        this.ytCmd("unMute");
                        this.ytCmd("playVideo");
                        this.isLoadingTrack = false;
                        this.isPlaying = true;
                        this.statusText = t("musicPlayingYt");
                        this.startTick();
                        this.renderUI();
                    }

                    if (msg.event === "infoDelivery" && msg.info) {
                        if (typeof msg.info.currentTime === "number") this.ytCurTime = msg.info.currentTime;
                        if (typeof msg.info.duration === "number" && msg.info.duration > 0) {
                            this.ytDur = msg.info.duration;
                            this.durationSec = msg.info.duration;
                        }
                        if (typeof msg.info.playerState === "number") {
                            const st = msg.info.playerState;
                            if (st === 1) {
                                this.ytReady = true;
                                if (this._ytWatchdog) { clearTimeout(this._ytWatchdog); this._ytWatchdog = null; }
                                this.isLoadingTrack = false;
                                this.isPlaying = true;
                                this.statusText = t("musicPlayingYt");
                                this.startTick();
                                this.renderUI();
                            } else if (st === 2 && this.isPlaying) {
                                this.isPlaying = false;
                                this.statusText = t("musicPaused");
                                this.stopTick();
                                this.renderUI();
                            } else if (st === 0) {
                                if (settings.musicLoop) {
                                    this.ytCurTime = 0;
                                    this.ytCmd("seekTo", [0, true]);
                                    this.ytCmd("playVideo");
                                } else {
                                    this.next(true, "youtube");
                                }
                            }
                        }
                    }

                    if (msg.event === "onError") {
                        if (this._ytWatchdog) { clearTimeout(this._ytWatchdog); this._ytWatchdog = null; }
                        this.fallbackYouTubeAudio(item, this._loadGen, this.indexByTab.youtube, this._ytFailStreak || 0);
                    }
                });
            },

            async fallbackYouTubeAudio(item, loadGen, safeIdx, failStreak) {
                if (loadGen !== this._loadGen) return;
                this.stopYouTubeEmbed();
                this.statusText = t("musicResolvingYt");
                this.updateProgressOnly();
                try {
                    if (item.isLive) throw new Error("Live stream requires embed");
                    const streamUrl = await this.resolveInvidiousAudio(item.videoId);
                    if (loadGen !== this._loadGen) return;
                    if (!streamUrl) throw new Error("No audio mirror");
                    const ctx = this.ensureCtx();
                    const ab = await this.fetchAudioBuffer(streamUrl, loadGen);
                    if (loadGen !== this._loadGen) return;
                    const decoded = await this.decodeAudio(ctx, ab.slice(0));
                    if (loadGen !== this._loadGen) return;
                    this.buffer = decoded;
                    this.durationSec = decoded.duration || item.durationSec || 0;
                    this.isLoadingTrack = false;
                    this.statusText = t("musicPlayingYtAudio");
                    this.startSourceAt(0);
                } catch (_) {
                    if (loadGen !== this._loadGen) return;
                    this.isLoadingTrack = false;
                    const list = this.listsByTab.youtube || [];
                    if (failStreak < Math.min(6, list.length - 1)) {
                        this.statusText = t("musicYtSkip");
                        this.renderUI();
                        this.playIndex(safeIdx + 1, failStreak + 1, "youtube");
                    } else {
                        this.isPlaying = false;
                        this.statusText = t("musicYtBlocked");
                        this.renderUI();
                    }
                }
            },

            startYouTubeEmbed(item, loadGen, safeIdx, failStreak) {
                this.stopYouTubeEmbed();
                this.ensureYtMessageListener();
                this._ytFailStreak = failStreak;

                if (!this.ytHostEl || !this.ytHostEl.isConnected) {
                    const host = document.createElement("div");
                    host.style.cssText = "position:fixed; left:-9999px; top:-9999px; width:240px; height:160px; opacity:0.001; pointer-events:none; overflow:hidden;";
                    (state.shadow || document.body || document.documentElement).appendChild(host);
                    this.ytHostEl = host;
                }

                const onCsp = (ev) => {
                    if (ev?.violatedDirective && /^(frame-src|child-src|default-src)\b/.test(ev.violatedDirective)) {
                        if (loadGen === this._loadGen && this.ytIframe === iframe && !this.ytReady) {
                            this.fallbackYouTubeAudio(item, loadGen, safeIdx, failStreak);
                        }
                    }
                };
                this._ytCspCleanup = () => document.removeEventListener("securitypolicyviolation", onCsp, true);
                document.addEventListener("securitypolicyviolation", onCsp, true);

                const iframe = document.createElement("iframe");
                iframe.allow = "autoplay; encrypted-media";
                iframe.referrerPolicy = "strict-origin-when-cross-origin";
                iframe.style.cssText = "width:240px; height:160px; border:0;";
                const originParam = encodeURIComponent(location.origin || "https://www.chess.com");
                iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(item.videoId)}?autoplay=1&enablejsapi=1&playsinline=1&controls=0&rel=0&origin=${originParam}`;
                this.ytIframe = iframe;

                iframe.onload = () => {
                    if (loadGen !== this._loadGen || this.ytIframe !== iframe) return;
                    try { iframe.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*"); } catch (_) {}
                    let pings = 0;
                    this._ytListenTimer = setInterval(() => {
                        if (loadGen !== this._loadGen || this.ytIframe !== iframe || this.ytReady || ++pings > 10) {
                            clearInterval(this._ytListenTimer);
                            this._ytListenTimer = null;
                            return;
                        }
                        try { iframe.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*"); } catch (_) {}
                    }, 220);
                };

                this._ytWatchdog = setTimeout(() => {
                    if (this._ytCspCleanup) { this._ytCspCleanup(); this._ytCspCleanup = null; }
                    if (loadGen !== this._loadGen || this.ytIframe !== iframe || this.ytReady) return;
                    this.fallbackYouTubeAudio(item, loadGen, safeIdx, failStreak);
                }, 4800);

                this.ytHostEl.appendChild(iframe);
            },

            stop(clearBuffer = false) {
                this._loadGen++;
                this.abortDownload();
                this.stopSource();
                this.stopRadioAudio();
                this.stopYouTubeEmbed();
                this.isPlaying = false;
                this.isLoadingTrack = false;
                this.offsetSec = 0;
                this.radioStartedAt = 0;
                this.radioPausedElapsed = 0;
                if (clearBuffer) {
                    this.buffer = null;
                    this.durationSec = 0;
                    this.activeItem = null;
                    this.indexByTab.tracks = -1;
                    this.indexByTab.radio = -1;
                    this.indexByTab.youtube = -1;
                }
                if (this.failedUrls && this.failedUrls.size > 200) {
                    this.failedUrls.clear();
                }
                this.stopTick();
                this.renderUI();
            },

            fetchAudioBuffer(url, loadGen) {
                return new Promise((resolve, reject) => {
                    let aborted = false;
                    const req = gmRequest({
                        method: "GET",
                        url,
                        responseType: "arraybuffer",
                        timeout: 28000,
                        onprogress: (p) => {
                            if (aborted || loadGen !== this._loadGen) return;
                            if ((p.total && p.total > 28 * 1024 * 1024) || p.loaded > 28 * 1024 * 1024) {
                                aborted = true;
                                try { req.abort(); } catch (_) {}
                                reject(new Error("Track too large"));
                                return;
                            }
                            if (p.lengthComputable && p.total > 0) {
                                const pct = Math.min(99, Math.round((p.loaded / p.total) * 100));
                                this.statusText = `Buffering ${pct}%...`;
                                this.updateProgressOnly();
                            }
                        },
                        onload: (res) => {
                            if (aborted || loadGen !== this._loadGen) return;
                            if (res.status < 200 || res.status >= 400 || !(res.response instanceof ArrayBuffer) || res.response.byteLength < 4096) {
                                reject(new Error(`HTTP ${res.status}`));
                                return;
                            }
                            const headBytes = new Uint8Array(res.response, 0, Math.min(32, res.response.byteLength));
                            const headStr = String.fromCharCode(...headBytes).trim().toLowerCase();
                            if (headStr.startsWith("<!doc") || headStr.startsWith("<html") || headStr.startsWith("{")) {
                                reject(new Error("Non-audio response"));
                                return;
                            }
                            resolve(res.response);
                        },
                        onerror: () => { if (!aborted) reject(new Error("Network error")); },
                        ontimeout: () => { if (!aborted) reject(new Error("Audio download timeout")); }
                    });
                    this._activeAudioReq = {
                        abort: () => {
                            aborted = true;
                            try { req?.abort(); } catch (_) {}
                        }
                    };
                });
            },

            playRadioViaDirectAudio(station, loadGen) {
                return new Promise((resolve, reject) => {
                    let settled = false;
                    let cspBlocked = false;
                    const audio = this.audioEl || new (_pageWin.Audio || Audio)();
                    this.audioEl = audio;
                    audio.preload = "none";
                    audio.volume = this.muted ? 0 : Math.min(1, Math.max(0, parseFloat(settings.musicVolume) ?? 0.45));

                    const onCsp = (ev) => {
                        if (ev?.violatedDirective && /^(media-src|default-src)\b/.test(ev.violatedDirective)) {
                            cspBlocked = true;
                        }
                    };
                    const cleanup = () => {
                        document.removeEventListener("securitypolicyviolation", onCsp, true);
                        audio.removeEventListener("playing", onPlaying);
                        audio.removeEventListener("error", onErr);
                        audio.removeEventListener("waiting", onWaiting);
                        clearTimeout(timer);
                    };
                    this._radioCleanup = cleanup;

                    const fail = (reason) => {
                        if (settled) return;
                        settled = true;
                        cleanup();
                        reject({ reason, cspBlocked });
                    };

                    const onPlaying = () => {
                        if (settled || loadGen !== this._loadGen) return;
                        settled = true;
                        document.removeEventListener("securitypolicyviolation", onCsp, true);
                        audio.removeEventListener("error", onErr);
                        clearTimeout(timer);
                        resolve(audio);
                    };
                    const onWaiting = () => {
                        if (loadGen === this._loadGen && this.isPlaying) {
                            this.statusText = "Rebuffering stream...";
                            this.updateProgressOnly();
                        }
                    };
                    const onErr = () => {
                        setTimeout(() => fail("Stream playback error"), 40);
                    };

                    document.addEventListener("securitypolicyviolation", onCsp, true);
                    audio.addEventListener("playing", onPlaying);
                    audio.addEventListener("waiting", onWaiting);
                    audio.addEventListener("error", onErr);
                    const timer = setTimeout(() => fail("Stream connection timeout"), 9000);

                    try {
                        audio.src = station.url;
                        const p = audio.play();
                        if (p && typeof p.catch === "function") {
                            p.catch((e) => setTimeout(() => fail(e?.message || "Play blocked"), 40));
                        }
                    } catch (e) {
                        fail(e?.message || "Play failed");
                    }
                });
            },

            playRadioViaGmStream(station, loadGen) {
                return new Promise((resolve, reject) => {
                    let settled = false;
                    let startedReading = false;
                    const ctx = this.ensureCtx();
                    this._radioNextTime = ctx.currentTime + 0.08;

                    const concatU8 = (a, b) => {
                        const out = new Uint8Array(a.length + b.length);
                        out.set(a, 0);
                        out.set(b, a.length);
                        return out;
                    };
                    const findSync = (buf, from) => {
                        for (let i = Math.max(0, from); i < buf.length - 1; i++) {
                            if (buf[i] === 0xFF && (buf[i + 1] & 0xE0) === 0xE0 && (buf[i + 1] & 0x06) !== 0) return i;
                        }
                        return -1;
                    };
                    const findLastSync = (buf, minPos) => {
                        for (let i = buf.length - 2; i >= Math.max(0, minPos); i--) {
                            if (buf[i] === 0xFF && (buf[i + 1] & 0xE0) === 0xE0 && (buf[i + 1] & 0x06) !== 0) return i;
                        }
                        return -1;
                    };

                    const startReader = async (stream) => {
                        if (startedReading || loadGen !== this._loadGen) return;
                        startedReading = true;
                        const reader = stream.getReader();
                        this._radioReader = reader;
                        let pending = new Uint8Array(0);
                        let decodedChunks = 0;

                        try {
                            while (loadGen === this._loadGen) {
                                const { done, value } = await reader.read();
                                if (done || loadGen !== this._loadGen) break;
                                if (!value || !value.length) continue;
                                pending = concatU8(pending, value instanceof Uint8Array ? value : new Uint8Array(value));
                                if (pending.length < 49152) continue;

                                const first = findSync(pending, 0);
                                const last = first >= 0 ? findLastSync(pending, first + 16384) : -1;
                                if (first < 0 || last <= first) {
                                    if (pending.length > 262144) pending = pending.slice(-65536);
                                    continue;
                                }
                                const slice = pending.slice(first, last);
                                pending = pending.slice(last);
                                try {
                                    const decoded = await this.decodeAudio(ctx, slice.buffer);
                                    if (loadGen !== this._loadGen || ctx.state === "closed" || !this.gainNode) break;
                                    const src = ctx.createBufferSource();
                                    src.buffer = decoded;
                                    src.connect(this.gainNode);
                                    const when = Math.max(ctx.currentTime + 0.04, this._radioNextTime);
                                    this._radioNextTime = when + decoded.duration;
                                    this._radioStreamSources.push(src);
                                    src.onended = () => {
                                        const i = this._radioStreamSources.indexOf(src);
                                        if (i !== -1) this._radioStreamSources.splice(i, 1);
                                    };
                                    src.start(when);
                                    decodedChunks++;
                                    if (!settled && decodedChunks >= 1) {
                                        settled = true;
                                        clearTimeout(timer);
                                        resolve();
                                    }
                                } catch (_) {
                                    if (!settled && decodedChunks === 0) {
                                        settled = true;
                                        clearTimeout(timer);
                                        reject(new Error("Unsupported stream codec"));
                                        break;
                                    }
                                }
                            }
                        } catch (e) {
                            if (!settled) { settled = true; clearTimeout(timer); reject(e); }
                        }
                    };

                    const timer = setTimeout(() => {
                        if (!settled) {
                            settled = true;
                            this.abortDownload();
                            reject(new Error("Stream bridge timeout"));
                        }
                    }, 11000);

                    const handleRes = (res) => {
                        if (startedReading || loadGen !== this._loadGen) return;
                        if (res?.response && typeof res.response.getReader === "function") {
                            startReader(res.response);
                        } else if (res?.readyState >= 2 && res?.response !== undefined && res?.response !== null && !settled) {
                            settled = true;
                            clearTimeout(timer);
                            this.abortDownload();
                            reject(new Error("Stream mode unsupported"));
                        }
                    };

                    const req = gmRequest({
                        method: "GET",
                        url: station.url,
                        responseType: "stream",
                        timeout: 0,
                        onloadstart: handleRes,
                        onreadystatechange: (res) => {
                            if (res.readyState >= 2) handleRes(res);
                            if (res.readyState === 4 && !startedReading && !settled) {
                                settled = true;
                                clearTimeout(timer);
                                reject(new Error("Stream mode unsupported"));
                            }
                        },
                        onerror: () => { if (!settled) { settled = true; clearTimeout(timer); reject(new Error("Stream network error")); } },
                        ontimeout: () => { if (!settled) { settled = true; clearTimeout(timer); reject(new Error("Stream timeout")); } }
                    });
                    this._activeAudioReq = { abort: () => { try { req?.abort(); } catch (_) {} } };
                });
            },

            async playIndex(idx, failStreak = 0, tabOverride = null) {
                const tab = tabOverride || this.getTab();
                const list = this.listsByTab[tab] || [];
                if (!list.length) {
                    const catId = tab === "radio" ? (settings.radioCategory || "top40") : (tab === "youtube" ? (settings.ytCategory || "lofi") : (settings.musicGenre || "ambient"));
                    await this.loadTabList(tab, catId, this.queryByTab[tab] || "");
                }
                const curList = this.listsByTab[tab] || [];
                if (!curList.length) {
                    this.isPlaying = false;
                    this.isLoadingTrack = false;
                    this.renderUI();
                    return;
                }
                const safeIdx = ((idx % curList.length) + curList.length) % curList.length;
                const item = curList[safeIdx];
                if (!item) return;

                const loadGen = ++this._loadGen;
                this.abortDownload();
                this.stopSource();
                this.stopRadioAudio();
                this.stopYouTubeEmbed();
                this.indexByTab[tab] = safeIdx;
                this.activeItem = item;
                this.buffer = null;
                this.offsetSec = 0;
                this.radioStartedAt = 0;
                this.radioPausedElapsed = 0;
                this.durationSec = item.durationSec || 0;
                this.isLoadingTrack = true;
                this.isPlaying = false;
                this.statusText = item.isRadio ? "Connecting to live radio..." : `Loading (${item.source})...`;
                this.stopTick();
                this.renderUI();

                if (item.isYouTube) {
                    this.startYouTubeEmbed(item, loadGen, safeIdx, failStreak);
                    return;
                }

                if (item.isRadio) {
                    try {
                        await this.playRadioViaDirectAudio(item, loadGen);
                        if (loadGen !== this._loadGen) return;
                        this.isLoadingTrack = false;
                        this.isPlaying = true;
                        this.radioStartedAt = performance.now();
                        this.statusText = "Live · Radio Browser";
                        this.startTick();
                        this.renderUI();
                    } catch (err) {
                        if (loadGen !== this._loadGen) return;
                        if (err && err.cspBlocked) {
                            this.stopRadioAudio();
                            this.statusText = "Bypassing CSP via stream bridge...";
                            this.updateProgressOnly();
                            try {
                                await this.playRadioViaGmStream(item, loadGen);
                                if (loadGen !== this._loadGen) return;
                                this.isLoadingTrack = false;
                                this.isPlaying = true;
                                this.radioStartedAt = performance.now();
                                this.statusText = "Live · Stream Bridge";
                                this.startTick();
                                this.renderUI();
                                return;
                            } catch (_) {}
                        }
                        if (loadGen !== this._loadGen) return;
                        this.isLoadingTrack = false;
                        this.failedUrls.add(item.url);
                        if (failStreak < Math.min(5, curList.length - 1)) {
                            this.statusText = "Station offline, trying next...";
                            this.renderUI();
                            this.playIndex(safeIdx + 1, failStreak + 1, tab);
                        } else {
                            this.isPlaying = false;
                            this.statusText = (err && err.cspBlocked)
                                ? "Live radio blocked by site CSP — use Tracks tab"
                                : "Stations unreachable — try Refresh or another category";
                            this.renderUI();
                        }
                    }
                    return;
                }

                try {
                    const ctx = this.ensureCtx();
                    let ab;
                    try {
                        ab = await this.fetchAudioBuffer(item.url, loadGen);
                    } catch (e1) {
                        if (loadGen === this._loadGen && item.fallbackUrl) {
                            ab = await this.fetchAudioBuffer(item.fallbackUrl, loadGen);
                        } else {
                            throw e1;
                        }
                    }
                    if (loadGen !== this._loadGen) return;
                    this.statusText = "Decoding...";
                    this.updateProgressOnly();
                    const decoded = await this.decodeAudio(ctx, ab.slice(0));
                    if (loadGen !== this._loadGen) return;
                    this.buffer = decoded;
                    this.durationSec = decoded.duration || item.durationSec || 0;
                    this.isLoadingTrack = false;
                    this.statusText = `Playing · ${item.source}`;
                    this.startSourceAt(0);
                } catch (err) {
                    if (loadGen !== this._loadGen) return;
                    this.isLoadingTrack = false;
                    this.failedUrls.add(item.url);
                    if (failStreak < Math.min(6, curList.length - 1)) {
                        this.statusText = "Skipping unavailable track...";
                        this.renderUI();
                        this.playIndex(safeIdx + 1, failStreak + 1, tab);
                    } else {
                        this.isPlaying = false;
                        this.statusText = "Could not load tracks — try Refresh or another genre";
                        this.renderUI();
                    }
                }
            },

            startSourceAt(sec) {
                if (!this.buffer) return;
                const ctx = this.ensureCtx();
                this.stopSource();
                const src = ctx.createBufferSource();
                src.buffer = this.buffer;
                src.connect(this.gainNode);
                const startAt = Math.max(0, Math.min(sec, Math.max(0, this.durationSec - 0.05)));
                this.offsetSec = startAt;
                this.startedAtCtx = ctx.currentTime;
                this.isPlaying = true;
                this.sourceNode = src;
                src.onended = () => {
                    if (this.sourceNode !== src) return;
                    this.sourceNode = null;
                    if (!this.isPlaying) return;
                    if (settings.musicLoop) {
                        this.offsetSec = 0;
                        this.startSourceAt(0);
                    } else {
                        this.next(true, "tracks");
                    }
                };
                src.start(0, startAt);
                this.startTick();
                this.renderUI();
            },

            togglePlay() {
                if (this.isLoadingTrack) {
                    this.stop(true);
                    this.statusText = t("musicCancelled");
                    this.renderUI();
                    return;
                }
                if (this.activeItem?.isYouTube && this.ytIframe && this.ytReady) {
                    if (this.isPlaying) {
                        this.ytCmd("pauseVideo");
                        this.isPlaying = false;
                        this.statusText = t("musicPaused");
                        this.stopTick();
                    } else {
                        this.ytCmd("playVideo");
                        this.isPlaying = true;
                        this.statusText = t("musicPlayingYt");
                        this.startTick();
                    }
                    this.renderUI();
                    return;
                }
                if (this.activeItem?.isRadio) {
                    if (this.isPlaying) {
                        this.radioPausedElapsed += Math.max(0, (performance.now() - this.radioStartedAt) / 1000);
                        this.stopRadioAudio();
                        this.isPlaying = false;
                        this.statusText = t("musicPaused");
                        this.stopTick();
                        this.renderUI();
                    } else {
                        const tabIdx = Math.max(0, this.indexByTab.radio);
                        this.playIndex(tabIdx, 0, "radio");
                    }
                    return;
                }
                if (this.isPlaying) {
                    const ctx = this.ctx;
                    if (ctx) {
                        this.offsetSec = Math.min(this.durationSec || 0, this.offsetSec + Math.max(0, ctx.currentTime - this.startedAtCtx));
                    }
                    this.stopSource();
                    this.isPlaying = false;
                    this.statusText = t("musicPaused");
                    this.stopTick();
                    this.renderUI();
                    return;
                }
                if (this.buffer && this.activeItem && !this.activeItem.isRadio) {
                    this.statusText = `Playing · ${this.activeItem.source || ""}`;
                    this.startSourceAt(this.offsetSec || 0);
                    return;
                }
                const curTab = this.getTab();
                const startIdx = this.indexByTab[curTab] >= 0 ? this.indexByTab[curTab] : 0;
                this.playIndex(startIdx, 0, curTab);
            },

            next(fromAutoEnd = false, tabForce = null) {
                const tab = tabForce || (this.activeItem ? (this.activeItem.isYouTube ? "youtube" : (this.activeItem.isRadio ? "radio" : "tracks")) : this.getTab());
                const list = this.listsByTab[tab] || [];
                if (!list.length) { this.playIndex(0, 0, tab); return; }
                const curIdx = this.indexByTab[tab];
                let nextIdx;
                if ((tab === "tracks" || tab === "youtube") && settings.musicShuffle && list.length > 2 && !fromAutoEnd) {
                    do { nextIdx = Math.floor(Math.random() * list.length); }
                    while (nextIdx === curIdx);
                } else {
                    nextIdx = (curIdx + 1) % list.length;
                }
                this.playIndex(nextIdx, 0, tab);
            },

            prev() {
                const tab = this.activeItem ? (this.activeItem.isYouTube ? "youtube" : (this.activeItem.isRadio ? "radio" : "tracks")) : this.getTab();
                const list = this.listsByTab[tab] || [];
                if (!list.length) { this.playIndex(0, 0, tab); return; }
                if (!this.activeItem?.isRadio && this.getCurPosSec() > 4 && (this.buffer || (this.activeItem?.isYouTube && this.ytReady))) {
                    if (this.activeItem?.isYouTube && this.ytReady) {
                        this.ytCurTime = 0;
                        this.ytCmd("seekTo", [0, true]);
                    } else {
                        this.startSourceAt(0);
                    }
                    return;
                }
                const curIdx = Math.max(0, this.indexByTab[tab]);
                const prevIdx = (curIdx - 1 + list.length) % list.length;
                this.playIndex(prevIdx, 0, tab);
            },

            seek(sec) {
                if (this.activeItem?.isRadio || !this.durationSec) return;
                const target = Math.max(0, Math.min(sec, Math.max(0, this.durationSec - 0.1)));
                if (this.activeItem?.isYouTube && this.ytReady) {
                    this.ytCurTime = target;
                    this.ytCmd("seekTo", [target, true]);
                    this.updateProgressOnly();
                    return;
                }
                if (!this.buffer) return;
                this.offsetSec = target;
                if (this.isPlaying) this.startSourceAt(target);
                else this.updateProgressOnly();
            },

            setVolume(val) {
                const v = Math.min(1, Math.max(0, parseFloat(val) || 0));
                saveSetting("musicVolume", v);
                if (v > 0 && this.muted) this.muted = false;
                const eff = this.muted ? 0 : v;
                if (this.gainNode && this.ctx) {
                    this.gainNode.gain.setValueAtTime(eff, this.ctx.currentTime);
                }
                if (this.audioEl) {
                    this.audioEl.volume = eff;
                }
                if (this.ytIframe && this.ytReady) {
                    this.ytCmd("setVolume", [Math.round(eff * 100)]);
                    if (eff > 0) this.ytCmd("unMute");
                }
                this.updateVolumeOnly();
            },

            toggleMute() {
                this.muted = !this.muted;
                const eff = this.muted ? 0 : Math.min(1, Math.max(0, parseFloat(settings.musicVolume) ?? 0.45));
                if (this.gainNode && this.ctx) {
                    this.gainNode.gain.setValueAtTime(eff, this.ctx.currentTime);
                }
                if (this.audioEl) {
                    this.audioEl.volume = eff;
                }
                if (this.ytIframe && this.ytReady) {
                    this.ytCmd("setVolume", [Math.round(eff * 100)]);
                    this.ytCmd(this.muted ? "mute" : "unMute");
                }
                this.updateVolumeOnly();
            },

            async selectTab(tab) {
                const nextTab = tab === "radio" ? "radio" : (tab === "youtube" ? "youtube" : "tracks");
                saveSetting("musicTab", nextTab);
                const sh = state.shadow;
                const srch = sh?.getElementById("musicSearchInp");
                if (srch) srch.value = this.queryByTab[nextTab] || "";
                this.renderUI();
                triggerTransientAnim(sh?.getElementById("musicGenres"), "sf-tab-enter", 280);
                triggerTransientAnim(sh?.getElementById("musicQueueList"), "sf-tab-enter", 280);
                if (!(this.listsByTab[nextTab] || []).length && !this.isFetchingList) {
                    const catId = nextTab === "radio" ? (settings.radioCategory || "top40") : (nextTab === "youtube" ? (settings.ytCategory || "lofi") : (settings.musicGenre || "ambient"));
                    await this.loadTabList(nextTab, catId, this.queryByTab[nextTab] || "", false);
                }
            },

            async selectCategory(catId) {
                const tab = this.getTab();
                const isRadio = tab === "radio";
                const isYt = tab === "youtube";
                const activeTab = this.activeItem ? (this.activeItem.isYouTube ? "youtube" : (this.activeItem.isRadio ? "radio" : "tracks")) : "";
                const sameSidePlaying = Boolean(this.activeItem && activeTab === tab && (this.isPlaying || this.isLoadingTrack));
                this.queryByTab[tab] = "";
                const srch = state.shadow?.getElementById("musicSearchInp");
                if (srch) srch.value = "";
                if (isRadio) saveSetting("radioCategory", catId);
                else if (isYt) saveSetting("ytCategory", catId);
                else saveSetting("musicGenre", catId);
                if (sameSidePlaying) this.stop(true);
                await this.loadTabList(tab, catId, "", false);
                if (sameSidePlaying && (this.listsByTab[tab] || []).length) {
                    this.playIndex(0, 0, tab);
                }
            },

            async searchCustom(q) {
                const clean = String(q || "").trim();
                if (!clean) return;
                const tab = this.getTab();
                const isRadio = tab === "radio";
                const isYt = tab === "youtube";
                const activeTab = this.activeItem ? (this.activeItem.isYouTube ? "youtube" : (this.activeItem.isRadio ? "radio" : "tracks")) : "";
                const sameSidePlaying = Boolean(this.activeItem && activeTab === tab && (this.isPlaying || this.isLoadingTrack));
                this.queryByTab[tab] = clean;
                if (sameSidePlaying) this.stop(true);
                const catId = isRadio ? (settings.radioCategory || "top40") : (isYt ? (settings.ytCategory || "lofi") : (settings.musicGenre || "ambient"));
                await this.loadTabList(tab, catId, clean, true);
                if (sameSidePlaying && (this.listsByTab[tab] || []).length) {
                    this.playIndex(0, 0, tab);
                }
            },

            getCurPosSec() {
                if (this.activeItem?.isYouTube && this.ytReady) return this.ytCurTime || 0;
                if (this.activeItem?.isRadio) {
                    if (!this.isPlaying) return this.radioPausedElapsed || 0;
                    return (this.radioPausedElapsed || 0) + Math.max(0, (performance.now() - this.radioStartedAt) / 1000);
                }
                if (!this.isPlaying || !this.ctx) return this.offsetSec || 0;
                return Math.min(this.durationSec || 0, (this.offsetSec || 0) + Math.max(0, this.ctx.currentTime - this.startedAtCtx));
            },

            fmtTime(sec) {
                const s = Math.max(0, Math.floor(sec || 0));
                const m = Math.floor(s / 60);
                const r = s % 60;
                return `${m}:${r < 10 ? "0" : ""}${r}`;
            },

            startTick() {
                if (this._tickTimer) return;
                this._tickTimer = setInterval(() => {
                    if (!this.isPlaying) { this.stopTick(); return; }
                    this.updateProgressOnly();
                }, 300);
            },

            stopTick() {
                if (this._tickTimer) {
                    clearInterval(this._tickTimer);
                    this._tickTimer = null;
                }
            },

            updateVolumeOnly() {
                const sh = state.shadow;
                if (!sh) return;
                const vol = this.muted ? 0 : Math.min(1, Math.max(0, parseFloat(settings.musicVolume) ?? 0.45));
                const rng = sh.getElementById("musicVolRange");
                const lbl = sh.getElementById("musicVolLbl");
                const btnM = sh.getElementById("musicMuteBtn");
                if (rng && document.activeElement !== rng && sh.activeElement !== rng) rng.value = Math.round(vol * 100);
                if (lbl) lbl.textContent = Math.round(vol * 100) + "%";
                if (btnM) {
                    const icon = (this.muted || vol === 0) ? MUSIC_ICONS.volMute : (vol < 0.45 ? MUSIC_ICONS.volLow : MUSIC_ICONS.volHigh);
                    if (btnM.dataset.vicon !== icon) { btnM.dataset.vicon = icon; btnM.innerHTML = icon; }
                }
            },

            updateProgressOnly() {
                const sh = state.shadow;
                if (!sh) return;
                const stEl = sh.getElementById("musicStatusTxt");
                const stDisplay = this.statusText || (this.getTab() === "radio" ? t("musicPromptRadio") : (this.getTab() === "youtube" ? t("musicPromptYoutube") : t("musicPromptTracks")));
                if (stEl && stEl.textContent !== stDisplay) stEl.textContent = stDisplay;
                if (state.ui?.musicModalOv?.style.display !== "flex") return;
                const cur = this.getCurPosSec();
                const isLiveStream = Boolean(this.activeItem?.isRadio || this.activeItem?.isLive);
                const dur = isLiveStream ? 0 : (this.durationSec || 0);
                const curEl = sh.getElementById("musicCurTime");
                const durEl = sh.getElementById("musicDurTime");
                const seekEl = sh.getElementById("musicSeek");
                if (curEl) curEl.textContent = this.fmtTime(cur);
                if (durEl) durEl.textContent = isLiveStream ? "LIVE" : this.fmtTime(dur);
                if (seekEl && !this._seeking) {
                    if (isLiveStream) {
                        seekEl.max = 100;
                        seekEl.value = 100;
                        seekEl.disabled = true;
                    } else {
                        const hasSource = Boolean(this.buffer || (this.activeItem?.isYouTube && this.ytReady));
                        seekEl.max = dur > 0 ? dur.toFixed(1) : 100;
                        seekEl.value = dur > 0 ? Math.min(dur, cur).toFixed(1) : 0;
                        seekEl.disabled = !hasSource || dur <= 0;
                    }
                }
            },

            renderUI() {
                const sh = state.shadow;
                if (!sh) return;
                const tab = this.getTab();
                const isRadioTab = tab === "radio";
                const isYtTab = tab === "youtube";
                const btnHdr = sh.getElementById("btnMusic");
                if (btnHdr) btnHdr.classList.toggle("music-active", Boolean(this.isPlaying || this.isLoadingTrack));

                const tabTracksBtn = sh.getElementById("musicTabTracks");
                const tabRadioBtn = sh.getElementById("musicTabRadio");
                const tabYtBtn = sh.getElementById("musicTabYoutube");
                if (tabTracksBtn) tabTracksBtn.classList.toggle("active", tab === "tracks");
                if (tabRadioBtn) tabRadioBtn.classList.toggle("active", isRadioTab);
                if (tabYtBtn) tabYtBtn.classList.toggle("active", isYtTab);

                const srchInp = sh.getElementById("musicSearchInp");
                if (srchInp) {
                    srchInp.placeholder = isRadioTab
                        ? t("musicSearchPhRadio")
                        : (isYtTab ? t("musicSearchPhYoutube") : t("musicSearchPhTracks"));
                }

                const genresEl = sh.getElementById("musicGenres");
                if (genresEl) {
                    const activeCat = isRadioTab ? (settings.radioCategory || "top40") : (isYtTab ? (settings.ytCategory || "lofi") : (settings.musicGenre || "ambient"));
                    const customQ = this.queryByTab[tab] || "";
                    const gSig = `${tab}|${activeCat}|${customQ ? 1 : 0}`;
                    if (genresEl.dataset.sig !== gSig) {
                        genresEl.dataset.sig = gSig;
                        const cats = isRadioTab ? RADIO_CATEGORIES : (isYtTab ? YT_CATEGORIES : MUSIC_GENRES);
                        genresEl.innerHTML = cats.map(c =>
                            `<button type="button" class="help-chip ${(!customQ && c.id === activeCat) ? "active" : ""}" data-mcat="${c.id}">${c.label}</button>`
                        ).join("");
                        genresEl.querySelectorAll("[data-mcat]").forEach(btn => {
                            btn.onclick = () => this.selectCategory(btn.dataset.mcat);
                        });
                    }
                }

                const tr = this.activeItem;
                const titleEl = sh.getElementById("musicTrackTitle");
                const artistEl = sh.getElementById("musicTrackArtist");
                const srcEl = sh.getElementById("musicTrackSrc");
                const stEl = sh.getElementById("musicStatusTxt");
                const playBtn = sh.getElementById("musicPlayBtn");
                const shufBtn = sh.getElementById("musicShuffleBtn");
                const loopBtn = sh.getElementById("musicLoopBtn");
                const queueLbl = sh.getElementById("musicQueueTitle");

                const curCatLabel = isRadioTab
                    ? this.getRadioCatObj(settings.radioCategory).label
                    : (isYtTab ? this.getYtCatObj(settings.ytCategory).label : this.getGenreObj(settings.musicGenre).label);
                const customQNow = this.queryByTab[tab] || "";

                if (titleEl) {
                    titleEl.textContent = tr
                        ? tr.title
                        : (this.isFetchingList ? (isRadioTab ? t("musicSearchingRadio") : t("musicSearchingTracks")) : (isRadioTab ? t("musicNoStation") : t("musicNoTrack")));
                }
                if (artistEl) artistEl.textContent = tr ? tr.artist : (customQNow ? `"${customQNow}"` : curCatLabel);
                if (srcEl) {
                    if (tr) {
                        srcEl.textContent = tr.isRadio ? "LIVE" : tr.source;
                        srcEl.className = tr.isRadio ? "status-badge active" : (tr.isYouTube ? "status-badge error" : "status-badge cached");
                        srcEl.style.display = "inline-flex";
                    } else {
                        srcEl.style.display = "none";
                    }
                }
                if (queueLbl) {
                    queueLbl.textContent = isRadioTab ? t("musicRadioListTitle") : (isYtTab ? t("musicYoutubeListTitle") : t("musicPlaylistTitle"));
                }
                if (stEl) stEl.textContent = this.statusText || (isRadioTab ? t("musicPromptRadio") : (isYtTab ? t("musicPromptYoutube") : t("musicPromptTracks")));
                if (playBtn) {
                    const pIcon = this.isLoadingTrack ? MUSIC_ICONS.stop : (this.isPlaying ? MUSIC_ICONS.pause : MUSIC_ICONS.play);
                    if (playBtn.dataset.picon !== pIcon) { playBtn.dataset.picon = pIcon; playBtn.innerHTML = pIcon; }
                }
                const disableTrackFlags = Boolean(tr ? tr.isRadio : isRadioTab);
                if (shufBtn) {
                    shufBtn.disabled = disableTrackFlags;
                    shufBtn.classList.toggle("active", !disableTrackFlags && Boolean(settings.musicShuffle));
                }
                if (loopBtn) {
                    loopBtn.disabled = disableTrackFlags;
                    loopBtn.classList.toggle("active", !disableTrackFlags && Boolean(settings.musicLoop));
                }

                const list = this.getVisibleList();
                const listEl = sh.getElementById("musicQueueList");
                if (listEl) {
                    const lSig = `${tab}|${this.activeItem?.id || ""}|${list.length}|${list[0]?.id || ""}|${this.isPlaying ? 1 : 0}|${this.isFetchingList ? 1 : 0}`;
                    if (listEl.dataset.sig !== lSig) {
                        listEl.dataset.sig = lSig;
                        if (!list.length) {
                            listEl.innerHTML = `<div style="padding:14px; text-align:center; color:var(--bot-t-sec); font-size:11.5px;">${this.isFetchingList ? (isRadioTab ? t("musicSearchingRadio") : t("musicSearchingTracks")) : (isRadioTab ? t("musicPromptRadio") : t("musicPromptTracks"))}</div>`;
                        } else {
                            listEl.innerHTML = list.map((item, idx) => {
                                const active = Boolean(this.activeItem && this.activeItem.id === item.id);
                                const durStr = (item.isRadio || item.isLive) ? "LIVE" : (item.durationSec > 0 ? this.fmtTime(item.durationSec) : "--:--");
                                const idxHtml = active ? (this.isPlaying ? MUSIC_ICONS.play : MUSIC_ICONS.dot) : String(idx + 1);
                                return `
                                    <button type="button" class="music-q-item ${active ? "active" : ""}" data-mqidx="${idx}">
                                        <span class="music-q-idx">${idxHtml}</span>
                                        <span class="music-q-meta">
                                            <span class="music-q-title">${escapeHtml(item.title)}</span>
                                            <span class="music-q-sub">${escapeHtml(item.artist)}${item.isRadio ? "" : " · " + escapeHtml(item.source)}</span>
                                        </span>
                                        <span class="music-q-dur">${durStr}</span>
                                    </button>
                                `;
                            }).join("");
                            listEl.querySelectorAll("[data-mqidx]").forEach(rowBtn => {
                                rowBtn.onclick = () => this.playIndex(parseInt(rowBtn.dataset.mqidx, 10) || 0, 0, tab);
                            });
                        }
                    }
                }
                this.updateVolumeOnly();
                this.updateProgressOnly();
            },

            bindUI() {
                const sh = state.shadow;
                if (!sh) return;
                const g = (id) => sh.getElementById(id);
                if (g("btnMusic")) {
                    g("btnMusic").onclick = () => {
                        openModalOv(state.ui.musicModalOv, () => {
                            const tab = this.getTab();
                            const srch = g("musicSearchInp");
                            if (srch) srch.value = this.queryByTab[tab] || "";
                            this.renderUI();
                            if (!(this.listsByTab[tab] || []).length && !this.isFetchingList) {
                                const catId = tab === "radio" ? (settings.radioCategory || "top40") : (tab === "youtube" ? (settings.ytCategory || "lofi") : (settings.musicGenre || "ambient"));
                                this.loadTabList(tab, catId, this.queryByTab[tab] || "");
                            }
                        });
                    };
                }
                if (g("musicTabTracks")) g("musicTabTracks").onclick = () => this.selectTab("tracks");
                if (g("musicTabRadio")) g("musicTabRadio").onclick = () => this.selectTab("radio");
                if (g("musicTabYoutube")) g("musicTabYoutube").onclick = () => this.selectTab("youtube");
                if (g("musicModalClose")) g("musicModalClose").onclick = () => closeModalOv(state.ui.musicModalOv);
                if (g("musicModalOv")) g("musicModalOv").onclick = (e) => { if (e.target === state.ui.musicModalOv) closeModalOv(state.ui.musicModalOv); };
                if (g("musicPlayBtn")) g("musicPlayBtn").onclick = () => this.togglePlay();
                if (g("musicPrevBtn")) g("musicPrevBtn").onclick = () => this.prev();
                if (g("musicNextBtn")) g("musicNextBtn").onclick = () => this.next(false);
                if (g("musicShuffleBtn")) g("musicShuffleBtn").onclick = () => {
                    saveSetting("musicShuffle", !settings.musicShuffle);
                    ["tracks", "youtube"].forEach((k) => {
                        const arr = this.listsByTab[k] || [];
                        if (settings.musicShuffle && arr.length > 1) {
                            const cur = (this.activeItem && !this.activeItem.isRadio) ? this.activeItem : null;
                            this.shuffleList(arr);
                            if (cur) this.indexByTab[k] = arr.findIndex(x => x.id === cur.id);
                        }
                    });
                    this.renderUI();
                };
                if (g("musicLoopBtn")) g("musicLoopBtn").onclick = () => {
                    saveSetting("musicLoop", !settings.musicLoop);
                    this.renderUI();
                };
                if (g("musicRefreshBtn")) g("musicRefreshBtn").onclick = () => {
                    const tab = this.getTab();
                    const catId = tab === "radio" ? (settings.radioCategory || "top40") : (tab === "youtube" ? (settings.ytCategory || "lofi") : (settings.musicGenre || "ambient"));
                    this.loadTabList(tab, catId, this.queryByTab[tab] || "", true);
                };
                if (g("musicMuteBtn")) g("musicMuteBtn").onclick = () => this.toggleMute();
                if (g("musicVolRange")) g("musicVolRange").oninput = (e) => this.setVolume((parseFloat(e.target.value) || 0) / 100);
                if (g("musicSeek")) {
                    const sk = g("musicSeek");
                    const endSeek = () => { this._seeking = false; };
                    sk.onmousedown = () => { this._seeking = true; };
                    sk.ontouchstart = () => { this._seeking = true; };
                    sk.onmouseup = endSeek;
                    sk.ontouchend = endSeek;
                    sk.ontouchcancel = endSeek;
                    sk.onpointerup = endSeek;
                    sk.onpointercancel = endSeek;
                    sk.oninput = (e) => {
                        const curEl = g("musicCurTime");
                        if (curEl) curEl.textContent = this.fmtTime(parseFloat(e.target.value) || 0);
                    };
                    sk.onchange = (e) => {
                        this._seeking = false;
                        this.seek(parseFloat(e.target.value) || 0);
                    };
                }
                const doSearch = () => {
                    const inp = g("musicSearchInp");
                    if (inp && inp.value.trim()) this.searchCustom(inp.value);
                };
                if (g("musicSearchBtn")) g("musicSearchBtn").onclick = doSearch;
                if (g("musicSearchInp")) g("musicSearchInp").onkeydown = (e) => {
                    if (e.key === "Enter") { e.preventDefault(); doSearch(); }
                };
                this.renderUI();
            }
        };

        Object.assign(exports, {
            MUSIC_GENRES,
            RADIO_CATEGORIES,
            YT_CATEGORIES,
            MUSIC_ICONS,
            MusicPlayer
        });
    });

    // --- module: features/game-history.js ---
    __BC.define("features/game-history.js", function (module, exports, require) {
        const { state, settings } = require("core/state.js");
        const { isCgSite, isPuzzlePage, isSupportedScriptPage, isHumanModeActive, isBoardFlipped, detectActiveVariant } = require("core/config.js");
        const { isAttackedBy, fenToBoard64 } = require("chess/board-fen.js");
        const { ChessMini } = require("chess/chess-mini.js");
        const { _cgCache, getCgInitData } = require("chess/chessground-adapter.js");
        const { getClockTimesMs } = require("analysis/clocks.js");
        const { MUSIC_ICONS } = require("features/music-player.js");
        // lazy ref for OpeningBook from ../chess/openings-book.js
        const isLiveGameActive = (...args) => require("visuals/visual-manager.js").isLiveGameActive(...args);
        const getTargetGradeDepth = (...args) => require("visuals/grade-promo-visuals.js").getTargetGradeDepth(...args);
        const isCustomGradeOn = (...args) => require("visuals/grade-promo-visuals.js").isCustomGradeOn(...args);
        const gradeBadgeInnerHtml = (...args) => require("visuals/grade-promo-visuals.js").gradeBadgeInnerHtml(...args);
        // lazy ref for GRADE_META from ../visuals/grade-promo-visuals.js
        const buildArrowPathD = (...args) => require("visuals/pv-multibest.js").buildArrowPathD(...args);
        const resetGradeTally = (...args) => require("visuals/pv-multibest.js").resetGradeTally(...args);
        const evalToWinPct = (...args) => require("engines/grader.js").evalToWinPct(...args);
        const computeGap12WinPct = (...args) => require("engines/grader.js").computeGap12WinPct(...args);
        const initGraderEngine = (...args) => require("engines/grader.js").initGraderEngine(...args);
        const pumpGraderQueue = (...args) => require("engines/grader.js").pumpGraderQueue(...args);
        const classifyMoveGrade = (...args) => require("engines/grader.js").classifyMoveGrade(...args);
        const buildMoveExplanation = (...args) => require("engines/grader.js").buildMoveExplanation(...args);
        const getCloudSourceLabel = (...args) => require("analysis/dispatch.js").getCloudSourceLabel(...args);
        const getActiveModelTitle = (...args) => require("analysis/dispatch.js").getActiveModelTitle(...args);
        const triggerTransientAnim = (...args) => require("ui/theme.js").triggerTransientAnim(...args);
        const openModalOv = (...args) => require("ui/theme.js").openModalOv(...args);
        const closeModalOv = (...args) => require("ui/theme.js").closeModalOv(...args);
        const hideModalOvImmediate = (...args) => require("ui/theme.js").hideModalOvImmediate(...args);
        const { t, escapeHtml } = require("i18n/index.js");

        // --- DEDICATED GAME HISTORY & MOVIE REPLAY VIEWER ---
        const PIECE_SVGS = {
            P: `<svg viewBox="0 0 45 45"><path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z" fill="#ffffff" stroke="#181b20" stroke-width="1.6" stroke-linecap="round"/></svg>`,
            N: `<svg viewBox="0 0 45 45"><g fill="none" fill-rule="evenodd" stroke="#181b20" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" fill="#ffffff"/><path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3" fill="#ffffff"/><path d="M9.5 25.5a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0z" fill="#181b20"/><path d="M14.933 15.75a.5 1.5 30 1 1-.866-.5.5 1.5 30 1 1 .866.5z" fill="#181b20"/></g></svg>`,
            B: `<svg viewBox="0 0 45 45"><g fill="none" fill-rule="evenodd" stroke="#181b20" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><g fill="#ffffff" stroke-linecap="butt"><path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z"/><path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/><path d="M25 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z"/></g><path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" stroke-linejoin="miter"/></g></svg>`,
            R: `<svg viewBox="0 0 45 45"><g fill="#ffffff" fill-rule="evenodd" stroke="#181b20" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" stroke-linecap="butt"/><path d="M34 14l-3 3H14l-3-3"/><path d="M31 17v12.5H14V17" stroke-linecap="butt" stroke-linejoin="miter"/><path d="M31 29.5l1.5 2.5h-20l1.5-2.5"/><path d="M11 14h23" fill="none" stroke-linejoin="miter"/></g></svg>`,
            Q: `<svg viewBox="0 0 45 45"><g fill="#ffffff" fill-rule="evenodd" stroke="#181b20" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="12" r="2.75"/><circle cx="14" cy="9" r="2.75"/><circle cx="22.5" cy="8" r="2.75"/><circle cx="31" cy="9" r="2.75"/><circle cx="39" cy="12" r="2.75"/><path d="M9 26c8.5-1.5 21-1.5 27 0l2-12-7 11V11l-5.5 13.5-3-15-3 15-5.5-13.5V25L7 14l2 12z" stroke-linecap="butt"/><path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" stroke-linecap="butt"/><path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" fill="none"/></g></svg>`,
            K: `<svg viewBox="0 0 45 45"><g fill="none" fill-rule="evenodd" stroke="#181b20" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22.5 11.63V6M20 8h5" stroke-linejoin="miter"/><path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" fill="#ffffff" stroke-linecap="butt" stroke-linejoin="miter"/><path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" fill="#ffffff"/><path d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0"/></g></svg>`,
            p: `<svg viewBox="0 0 45 45"><path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z" fill="#23272e" stroke="#0b0d10" stroke-width="1.6" stroke-linecap="round"/></svg>`,
            n: `<svg viewBox="0 0 45 45"><g fill="none" fill-rule="evenodd" stroke="#0b0d10" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" fill="#23272e"/><path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3" fill="#23272e"/><path d="M9.5 25.5a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0z" fill="#eceff4" stroke="#eceff4"/><path d="M14.933 15.75a.5 1.5 30 1 1-.866-.5.5 1.5 30 1 1 .866.5z" fill="#eceff4" stroke="#eceff4"/><path d="M24.55 10.4l-.45 1.45.5.15c3.15 1 5.65 2.49 7.9 6.75S35.75 29.06 35.25 39l-.05.5h2.25l.05-.5c.5-10.06-.88-16.85-3.25-21.34-2.37-4.49-5.79-6.64-9.19-7.16l-.51-.1z" fill="#eceff4" stroke="none" opacity="0.28"/></g></svg>`,
            b: `<svg viewBox="0 0 45 45"><g fill="none" fill-rule="evenodd" stroke="#0b0d10" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><g fill="#23272e" stroke-linecap="butt"><path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z"/><path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/><path d="M25 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z"/></g><path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" stroke="#eceff4" stroke-linejoin="miter"/></g></svg>`,
            r: `<svg viewBox="0 0 45 45"><g fill="#23272e" fill-rule="evenodd" stroke="#0b0d10" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 39h27v-3H9v3zM12.5 32l1.5-2.5h17l1.5 2.5h-20zM12 36v-4h21v4H12z" stroke-linecap="butt"/><path d="M14 29.5v-13h17v13H14z" stroke-linecap="butt" stroke-linejoin="miter"/><path d="M14 16.5L11 14h23l-3 2.5H14zM11 14V9h4v2h5V9h5v2h5V9h4v5H11z" stroke-linecap="butt"/><path d="M12 35.5h21M13 31.5h19M14 29.5h17M14 16.5h17M11 14h23" fill="none" stroke="#eceff4" stroke-width="1" stroke-linejoin="miter" opacity="0.72"/></g></svg>`,
            q: `<svg viewBox="0 0 45 45"><g fill="#23272e" fill-rule="evenodd" stroke="#0b0d10" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><g stroke="none"><circle cx="6" cy="12" r="2.75"/><circle cx="14" cy="9" r="2.75"/><circle cx="22.5" cy="8" r="2.75"/><circle cx="31" cy="9" r="2.75"/><circle cx="39" cy="12" r="2.75"/></g><path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z" stroke-linecap="butt"/><path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" stroke-linecap="butt"/><path d="M11 38.5a35 35 1 0 0 23 0" fill="none" stroke-linecap="butt"/><path d="M11 29a35 35 1 0 1 23 0M12.5 31.5h20M11.5 34.5a35 35 1 0 0 22 0M10.5 37.5a35 35 1 0 0 24 0" fill="none" stroke="#eceff4" stroke-width="1" opacity="0.72"/></g></svg>`,
            k: `<svg viewBox="0 0 45 45"><g fill="none" fill-rule="evenodd" stroke="#0b0d10" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22.5 11.63V6" stroke-linejoin="miter"/><path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" fill="#23272e" stroke-linecap="butt" stroke-linejoin="miter"/><path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" fill="#23272e"/><path d="M20 8h5" stroke-linejoin="miter"/><path d="M32 29.5s8.5-4 6.03-9.65C34.15 14 25 18 22.5 24.5l.01 2.1-.01-2.1C20 18 9.906 14 6.997 19.85c-2.497 5.65 4.853 9 4.853 9" stroke="#eceff4" stroke-width="1" opacity="0.72"/><path d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0" stroke="#eceff4" stroke-width="1" opacity="0.72"/></g></svg>`
        };

        const GameHistory = {
            DB_NAME: "sfGameHistoryDB",
            DB_VER: 1,
            STORE: "games",
            LS_KEY: "bot_game_history_fallback_v1",
            MAX_SAVED_GAMES: 200,
            _db: null,
            _saveTimer: null,
            _cachedList: [],
            _allLoaded: false,

            hydrateRecord(rec) {
                if (!rec || !Array.isArray(rec.moves)) return rec;
                for (let i = 0; i < rec.moves.length; i++) {
                    const mv = rec.moves[i];
                    if (mv && !mv.prevFen) {
                        mv.prevFen = i === 0 ? (rec.startFen || "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1") : rec.moves[i - 1].fen;
                    }
                }
                return rec;
            },

            stripRecordForStorage(rec) {
                if (!rec) return null;
                const copy = {
                    ...rec,
                    moves: Array.isArray(rec.moves)
                        ? rec.moves.map((m) => {
                            if (!m) return m;
                            const { prevFen: _omit, ...rest } = m;
                            return rest;
                        })
                        : []
                };
                return JSON.parse(JSON.stringify(copy));
            },

            pruneOldGames(db) {
                if (!db) return;
                try {
                    const tx = db.transaction(this.STORE, "readwrite");
                    const store = tx.objectStore(this.STORE);
                    const idx = store.index("startedAt");
                    let count = 0;
                    const req = idx.openCursor(null, "prev");
                    req.onsuccess = (ev) => {
                        const cur = ev.target.result;
                        if (!cur) return;
                        count++;
                        if (count > this.MAX_SAVED_GAMES) {
                            try { cur.delete(); } catch (_) {}
                        }
                        cur.continue();
                    };
                } catch (_) {}
            },

            loadTodayOnly(cb) {
                const startOfDay = new Date();
                startOfDay.setHours(0, 0, 0, 0);
                const dayMs = startOfDay.getTime();
                this.openDb((db) => {
                    if (db && typeof IDBKeyRange !== "undefined") {
                        try {
                            const req = db.transaction(this.STORE, "readonly").objectStore(this.STORE).index("startedAt").getAll(IDBKeyRange.lowerBound(dayMs));
                            req.onsuccess = (ev) => {
                                const rows = Array.isArray(ev.target.result) ? ev.target.result.map((r) => this.hydrateRecord(r)) : [];
                                rows.sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
                                this._cachedList = rows;
                                if (cb) cb(rows);
                            };
                            req.onerror = () => { if (cb) cb(this._cachedList || []); };
                            return;
                        } catch (_) {}
                    }
                    this.loadAll(cb);
                });
            },
            _filterQuery: "",
            _filterOutcome: "all",
            _filterSite: "all",
            _replayGradQueue: [],
            _replayGradTotal: 0,
            _replayGradDone: 0,

            resetDb() {
                if (this._db) {
                    try { this._db.close(); } catch (_) {}
                    this._db = null;
                }
            },

            openDb(cb, opts = {}) {
                if (opts?.forceReopen) this.resetDb();
                if (this._db) { cb(this._db); return; }
                if (!Array.isArray(this._openWaiters)) this._openWaiters = [];
                this._openWaiters.push(cb);
                if (this._openInFlight) return;
                this._openInFlight = true;
                const flush = (db) => {
                    this._openInFlight = false;
                    const waiters = this._openWaiters;
                    this._openWaiters = [];
                    for (const fn of waiters) {
                        try { fn(db); } catch (_) {}
                    }
                };
                try {
                    if (typeof indexedDB === "undefined" || !indexedDB?.open) { flush(null); return; }
                    const req = indexedDB.open(this.DB_NAME, this.DB_VER);
                    req.onupgradeneeded = (ev) => {
                        const db = ev.target.result;
                        if (!db.objectStoreNames.contains(this.STORE)) {
                            const os = db.createObjectStore(this.STORE, { keyPath: "id" });
                            os.createIndex("startedAt", "startedAt", { unique: false });
                        }
                    };
                    req.onsuccess = (ev) => {
                        const db = ev.target.result;
                        this._db = db;
                        try {
                            db.onclose = () => { if (this._db === db) this._db = null; };
                            db.onversionchange = () => {
                                try { db.close(); } catch (_) {}
                                if (this._db === db) this._db = null;
                            };
                        } catch (_) {}
                        flush(db);
                    };
                    req.onerror = () => flush(null);
                    req.onblocked = () => flush(null);
                } catch (_) {
                    flush(null);
                }
            },

            extractRatingDelta(game, rec) {
                try {
                    if (isCgSite()) {
                        const colCls = rec?.playingAs === "b" ? "black" : "white";
                        const els = [
                            document.querySelector(".round__app .ruser-bottom rating"),
                            document.querySelector(`.game__meta__players .player.${colCls} rating`)
                        ].filter(Boolean);
                        for (const el of els) {
                            const txt = (el.textContent || "").replace(/\u2212/g, "-").trim();
                            const m = txt.match(/\b\d{3,4}\s*([+-]\d{1,3})\b/) || txt.match(/([+-]\d{1,3})\b/);
                            if (m) {
                                const d = parseInt(m[1], 10);
                                if (!Number.isNaN(d) && Math.abs(d) <= 150) return d;
                            }
                        }
                    } else {
                        const modal = document.querySelector('.game-over-modal-content, .game-over-modal-shell-content, .game-result-component, [class*="game-over-modal"]');
                        if (modal) {
                            const nodes = modal.querySelectorAll('[class*="rating"], [class*="change"], [class*="delta"], span');
                            for (const n of nodes) {
                                if (n.children.length > 0) continue;
                                const txt = (n.textContent || "").replace(/\u2212/g, "-").trim();
                                const m = txt.match(/^\(?([+-]\d{1,3})\)?$/);
                                if (m) {
                                    const d = parseInt(m[1], 10);
                                    if (!Number.isNaN(d) && Math.abs(d) <= 150) return d;
                                }
                            }
                        }
                    }
                } catch (_) {}
                return null;
            },

            getSessionStats() {
                const startOfDay = new Date();
                startOfDay.setHours(0, 0, 0, 0);
                const dayMs = startOfDay.getTime();
                const list = (this._cachedList || [])
                    .filter(g => g && g.userOutcome && g.userOutcome !== "unfinished" && ((g.endedAt || g.startedAt || 0) >= dayMs))
                    .slice()
                    .sort((a, b) => (a.endedAt || a.startedAt || 0) - (b.endedAt || b.startedAt || 0));

                let wins = 0, losses = 0, draws = 0, netRating = 0, hasRating = false;
                for (let i = 0; i < list.length; i++) {
                    const g = list[i];
                    if (g.userOutcome === "win") wins++;
                    else if (g.userOutcome === "loss") losses++;
                    else if (g.userOutcome === "draw") draws++;

                    let d = (typeof g.ratingDelta === "number" && !Number.isNaN(g.ratingDelta)) ? g.ratingDelta : null;
                    if (d === null && i + 1 < list.length) {
                        const curElo = g.playingAs === "b" ? g.blackElo : g.whiteElo;
                        const nxt = list[i + 1];
                        const nxtElo = nxt.playingAs === "b" ? nxt.blackElo : nxt.whiteElo;
                        if (curElo && nxtElo && g.site === nxt.site) {
                            const diff = nxtElo - curElo;
                            if (Math.abs(diff) <= 150) d = diff;
                        }
                    }
                    if (d !== null) { netRating += d; hasRating = true; }
                }

                let winStreak = 0;
                for (let i = list.length - 1; i >= 0; i--) {
                    if (list[i].userOutcome === "win") winStreak++;
                    else break;
                }
                return { wins, losses, draws, total: list.length, winStreak, netRating, hasRating };
            },

            refreshSessionUI() {
                const st = this.getSessionStats();
                const sh = state.shadow;
                if (!sh) return;
                const mini = sh.getElementById("sessionMiniBar");
                if (mini) {
                    const dPart = st.draws > 0 ? ` - ${st.draws}D` : "";
                    const rStr = st.hasRating ? `${st.netRating >= 0 ? "+" : ""}${st.netRating}` : "+0";
                    const rCol = st.netRating > 0 ? "#3fb950" : (st.netRating < 0 ? "#f85149" : "#8b949e");
                    const strkStr = st.winStreak >= 2 ? ` · 🔥${st.winStreak}` : "";
                    const html = `<span style="color:var(--bot-t-sec); font-weight:600;">${t("sessionLbl")}</span> <span><b>${st.wins}W</b> - <b>${st.losses}L</b>${dPart} <span style="color:${rCol}; font-weight:700;">(${rStr})</span>${strkStr}</span>`;
                    if (mini.dataset.lastHtml !== html) {
                        mini.dataset.lastHtml = html;
                        mini.innerHTML = html;
                    }
                }
                const sb = sh.getElementById("ghSessionBoard");
                if (sb) {
                    const wr = st.total > 0 ? `${Math.round((st.wins / st.total) * 100)}%` : "--";
                    const rStr = st.hasRating ? `${st.netRating >= 0 ? "+" : ""}${st.netRating}` : "0";
                    const rCol = st.netRating > 0 ? "#3fb950" : (st.netRating < 0 ? "#f85149" : "var(--bot-t)");
                    sb.innerHTML = `
                        <div style="display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:6px;">
                            <div class="rp-stat-card" style="padding:6px 8px; text-align:center;">
                                <div style="font-size:9.5px; color:var(--bot-t-sec); text-transform:uppercase;">${t("ghToday")}</div>
                                <div style="font-size:12.5px; font-weight:800; font-family:monospace;">${st.wins}W-${st.losses}L-${st.draws}D</div>
                            </div>
                            <div class="rp-stat-card" style="padding:6px 8px; text-align:center;">
                                <div style="font-size:9.5px; color:var(--bot-t-sec); text-transform:uppercase;">${t("ghStreak")}</div>
                                <div style="font-size:12.5px; font-weight:800; font-family:monospace; color:${st.winStreak >= 2 ? "#f59e0b" : "var(--bot-t)"};">${st.winStreak >= 2 ? "🔥 " : ""}${st.winStreak}</div>
                            </div>
                            <div class="rp-stat-card" style="padding:6px 8px; text-align:center;">
                                <div style="font-size:9.5px; color:var(--bot-t-sec); text-transform:uppercase;">${t("ghRating")}</div>
                                <div style="font-size:12.5px; font-weight:800; font-family:monospace; color:${rCol};">${rStr}</div>
                            </div>
                            <div class="rp-stat-card" style="padding:6px 8px; text-align:center;">
                                <div style="font-size:9.5px; color:var(--bot-t-sec); text-transform:uppercase;">${t("ghWinRate")}</div>
                                <div style="font-size:12.5px; font-weight:800; font-family:monospace; color:#58a6ff;">${wr}</div>
                            </div>
                        </div>
                    `;
                }
            },

            saveRecord(rec, force = false) {
                if (!force && !settings.saveGameHistory) return;
                if (!rec || !rec.id || !Array.isArray(rec.moves) || rec.moves.length === 0) return;
                const storedRec = this.stripRecordForStorage(rec);
                const memRec = this.hydrateRecord({
                    ...storedRec,
                    moves: Array.isArray(storedRec.moves) ? storedRec.moves.map((m) => (m ? { ...m } : m)) : []
                });
                const idx = this._cachedList.findIndex(g => g.id === memRec.id);
                if (idx !== -1) this._cachedList[idx] = memRec;
                else this._cachedList.unshift(memRec);
                this._cachedList.sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
                if (this._cachedList.length > this.MAX_SAVED_GAMES) {
                    this._cachedList.length = this.MAX_SAVED_GAMES;
                }
                this.refreshSessionUI();

                const saveLsFallback = () => {
                    try {
                        const slim = this._cachedList.slice(0, 25).map((g) => this.stripRecordForStorage(g));
                        localStorage.setItem(this.LS_KEY, JSON.stringify(slim));
                    } catch (_) {}
                };
                const writeRec = (db, retried) => {
                    if (!db) { saveLsFallback(); return; }
                    const onFail = () => {
                        if (!retried) {
                            this.openDb((fresh) => writeRec(fresh, true), { forceReopen: true });
                            return;
                        }
                        saveLsFallback();
                    };
                    try {
                        const tx = db.transaction(this.STORE, "readwrite");
                        tx.objectStore(this.STORE).put(storedRec);
                        tx.onerror = onFail;
                        tx.onabort = onFail;
                        if (rec._finalized) tx.oncomplete = () => this.pruneOldGames(db);
                    } catch (_) {
                        onFail();
                    }
                };
                this.openDb((db) => writeRec(db, false));
            },

            scheduleSave(rec) {
                if (!settings.saveGameHistory || !rec || !rec.moves?.length) return;
                clearTimeout(this._saveTimer);
                this._saveTimer = setTimeout(() => {
                    this.saveRecord(rec);
                }, 1200);
            },

            loadAll(cb) {
                const readLsFallback = () => {
                    try {
                        const raw = localStorage.getItem(this.LS_KEY);
                        const rows = raw ? JSON.parse(raw) : [];
                        this._cachedList = Array.isArray(rows) ? rows.slice(0, this.MAX_SAVED_GAMES).map((r) => this.hydrateRecord(r)) : [];
                    } catch (_) {}
                    this._allLoaded = true;
                    if (cb) cb(this._cachedList || []);
                };
                const runLoad = (db, retried) => {
                    if (!db) { readLsFallback(); return; }
                    const onFail = () => {
                        if (!retried) {
                            this.openDb((fresh) => runLoad(fresh, true), { forceReopen: true });
                            return;
                        }
                        readLsFallback();
                    };
                    try {
                        const rows = [];
                        const req = db.transaction(this.STORE, "readonly").objectStore(this.STORE).index("startedAt").openCursor(null, "prev");
                        req.onsuccess = (ev) => {
                            const cur = ev.target.result;
                            if (cur && rows.length < this.MAX_SAVED_GAMES) {
                                rows.push(this.hydrateRecord(cur.value));
                                cur.continue();
                                return;
                            }
                            this._cachedList = rows;
                            this._allLoaded = true;
                            if (cb) cb(rows);
                        };
                        req.onerror = onFail;
                    } catch (_) {
                        onFail();
                    }
                };
                this.openDb((db) => runLoad(db, false));
            },

            deleteGame(id, cb) {
                this._cachedList = this._cachedList.filter(g => g.id !== id);
                this.openDb((db) => {
                    if (db) {
                        try {
                            const tx = db.transaction(this.STORE, "readwrite");
                            tx.objectStore(this.STORE).delete(id);
                            tx.oncomplete = () => cb && cb();
                            tx.onerror = () => cb && cb();
                            return;
                        } catch (_) {}
                    }
                    try { localStorage.setItem(this.LS_KEY, JSON.stringify(this._cachedList)); } catch (_) {}
                    if (cb) cb();
                });
            },

            clearAll(cb) {
                this._cachedList = [];
                this.openDb((db) => {
                    if (db) {
                        try {
                            const tx = db.transaction(this.STORE, "readwrite");
                            tx.objectStore(this.STORE).clear();
                            tx.oncomplete = () => cb && cb();
                            tx.onerror = () => cb && cb();
                            return;
                        } catch (_) {}
                    }
                    try { localStorage.removeItem(this.LS_KEY); } catch (_) {}
                    if (cb) cb();
                });
            },

            extractGameMeta(game) {
                const isCg = isCgSite();
                const paNum = (state.playingAs === 2 || isBoardFlipped(state.board)) ? 2 : 1;
                const playingAs = paNum === 2 ? "b" : "w";
                const site = location.hostname.replace(/^www\./, "") || (isCg ? "lichess.org" : "chess.com");
                let whiteName = "White", blackName = "Black", whiteElo = null, blackElo = null;
                let whiteTitle = "", blackTitle = "", timeControl = "", opening = "", gameId = "";

                const parseElo = (txt) => {
                    if (!txt) return null;
                    const m = String(txt).match(/\b(\d{3,4})\b/);
                    return m ? parseInt(m[1], 10) : null;
                };
                const cleanUserText = (el) => {
                    if (!el) return "";
                    const clone = el.cloneNode(true);
                    clone.querySelectorAll(".utitle, .uflair, .sf-fake-title, .sf-fake-flair, rating").forEach(n => n.remove());
                    return (clone.textContent || "").replace(/\s+/g, " ").trim();
                };

                if (isCg) {
                    const mId = (location.pathname || "").match(/^\/([a-zA-Z0-9]{8,12})/);
                    if (mId) gameId = mId[1];
                    const init = getCgInitData();
                    const sameInit = (location.pathname === _cgCache.pathAtLoad && init?.data);
                    if (sameInit) {
                        const g = init.data.game || {};
                        if (g.id) gameId = g.id;
                        if (g.speed || g.perf) {
                            const clk = init.data.clock;
                            if (clk && typeof clk.initial === "number") {
                                timeControl = `${Math.round(clk.initial / 60)}+${clk.increment || 0} (${g.perf || g.speed})`;
                            } else {
                                timeControl = String(g.perf || g.speed);
                            }
                        }
                        if (init.data.opening?.name) opening = init.data.opening.name;
                        const pSide = init.data.player;
                        const oSide = init.data.opponent;
                        if (pSide && oSide) {
                            const pIsW = pSide.color === "white";
                            const wObj = pIsW ? pSide : oSide;
                            const bObj = pIsW ? oSide : pSide;
                            if (wObj.user?.username || wObj.name) whiteName = wObj.user?.username || wObj.name;
                            if (bObj.user?.username || bObj.name) blackName = bObj.user?.username || bObj.name;
                            if (wObj.rating) whiteElo = wObj.rating;
                            if (bObj.rating) blackElo = bObj.rating;
                            if (wObj.user?.title) whiteTitle = wObj.user.title;
                            if (bObj.user?.title) blackTitle = bObj.user.title;
                        }
                    }
                    const readCgPlayer = (container) => {
                        if (!container) return null;
                        const uEl = container.querySelector(".user-link, name, a");
                        const rEl = container.querySelector("rating");
                        const tEl = container.querySelector(".utitle:not(.sf-fake-title)");
                        const name = cleanUserText(uEl);
                        const elo = parseElo(rEl?.textContent || container.textContent);
                        const title = tEl ? tEl.textContent.trim() : "";
                        return { name, elo, title };
                    };
                    const metaW = readCgPlayer(document.querySelector(".game__meta__players .player.white"));
                    const metaB = readCgPlayer(document.querySelector(".game__meta__players .player.black"));
                    if (metaW?.name) whiteName = metaW.name;
                    if (metaW?.elo) whiteElo = metaW.elo;
                    if (metaW?.title) whiteTitle = metaW.title;
                    if (metaB?.name) blackName = metaB.name;
                    if (metaB?.elo) blackElo = metaB.elo;
                    if (metaB?.title) blackTitle = metaB.title;

                    const topU = readCgPlayer(document.querySelector(".round__app .ruser-top"));
                    const botU = readCgPlayer(document.querySelector(".round__app .ruser-bottom"));
                    const topIsBlack = (playingAs === "w");
                    const domW = topIsBlack ? botU : topU;
                    const domB = topIsBlack ? topU : botU;
                    if (whiteName === "White" && domW?.name) whiteName = domW.name;
                    if (!whiteElo && domW?.elo) whiteElo = domW.elo;
                    if (!whiteTitle && domW?.title) whiteTitle = domW.title;
                    if (blackName === "Black" && domB?.name) blackName = domB.name;
                    if (!blackElo && domB?.elo) blackElo = domB.elo;
                    if (!blackTitle && domB?.title) blackTitle = domB.title;

                    if (!timeControl) {
                        const setupTxt = document.querySelector(".game__meta .setup")?.textContent?.replace(/\s+/g, " ")?.trim();
                        if (setupTxt) timeControl = setupTxt;
                    }
                    if (!opening) {
                        const opTxt = document.querySelector(".opening__name, .game__meta .opening a, .game__meta .opening")?.textContent?.trim();
                        if (opTxt) opening = opTxt;
                    }
                } else {
                    const mId = (location.pathname || "").match(/\/game\/(?:live|daily|computer)\/(\d+)/);
                    if (mId) gameId = mId[1];
                    const readCcPlayer = (sel) => {
                        const box = document.querySelector(sel);
                        if (!box) return null;
                        const uEl = box.querySelector('[data-user-block-part="username"], .cc-user-username-component, .user-username-component, a[href*="/member/"]');
                        const rEl = box.querySelector('[data-user-block-part="rating"], .cc-user-rating-white, .cc-user-rating-black, .user-tagline-rating, .user-rating');
                        const tEl = box.querySelector('.cc-user-title-component:not(.sf-fake-title), [data-user-block-part="title"]:not(.sf-fake-title)');
                        return {
                            name: uEl ? (uEl.dataset?.sfOrigText || uEl.textContent).replace(/\s+/g, " ").trim() : "",
                            elo: parseElo(rEl?.textContent || ""),
                            title: tEl ? tEl.textContent.trim() : ""
                        };
                    };
                    const readCcVarPlayer = (sel) => {
                        const box = document.querySelector(sel);
                        if (!box) return null;
                        const uEl = box.querySelector('.player-identity-username, .player-identity-name, a.player-identity-avatar, .cc-user-username-component');
                        const rEl = box.querySelector('.player-identity-rating, .rating');
                        const rawName = uEl
                            ? (uEl.dataset?.sfOrigText || (uEl.tagName === "A" ? (uEl.getAttribute("href") || "").split("/member/")[1] : uEl.textContent) || "")
                            : "";
                        return {
                            name: rawName.replace(/\s+/g, " ").trim(),
                            elo: parseElo(rEl?.textContent || ""),
                            title: ""
                        };
                    };
                    const readWcPlayer = (sel) => {
                        const box = document.querySelector(sel);
                        if (!box) return null;
                        const uEl = box.querySelector('[class*="_component_name_text_"], [class*="name_text"]');
                        const rEl = box.querySelector('[data-component="PlayerInfoLine"] [class*="number"]');
                        return {
                            name: uEl ? (uEl.getAttribute?.("title") || uEl.textContent || "").replace(/\s+/g, " ").trim() : "",
                            elo: parseElo(rEl?.textContent || ""),
                            title: ""
                        };
                    };
                    const topP = readCcPlayer("#board-layout-player-top, .player-top") || readCcVarPlayer(".TheBoard-layers .playerbox-top, .playerbox-top") || readWcPlayer('[data-component="GameLayoutOpponent"]');
                    const botP = readCcPlayer("#board-layout-player-bottom, .player-bottom") || readCcVarPlayer(".TheBoard-layers .playerbox-bottom, .playerbox-bottom") || readWcPlayer('[data-component="GameLayoutPlayer"]');
                    const domW = playingAs === "b" ? topP : botP;
                    const domB = playingAs === "b" ? botP : topP;
                    if (domW?.name) whiteName = domW.name;
                    if (domW?.elo) whiteElo = domW.elo;
                    if (domW?.title) whiteTitle = domW.title;
                    if (domB?.name) blackName = domB.name;
                    if (domB?.elo) blackElo = domB.elo;
                    if (domB?.title) blackTitle = domB.title;

                    try {
                        const tc = game?.getTimeControl?.() || game?.timeControl;
                        if (typeof tc === "string" && tc.trim()) timeControl = tc.trim();
                        else if (tc && typeof tc === "object") {
                            const base = tc.baseTime ? Math.round(tc.baseTime / 60) : (tc.initial ? Math.round(tc.initial / 60) : null);
                            const inc = tc.increment ?? tc.incrementSeconds ?? 0;
                            if (base !== null) timeControl = `${base}+${inc}`;
                        }
                    } catch (_) {}
                    if (!timeControl) {
                        if (game?._isCcVarProxy) {
                            const clksTc = getClockTimesMs(game, state.lastSeenFEN || "");
                            if (clksTc && clksTc.wMs > 0) {
                                const mins = Math.max(0, Math.round(Math.max(clksTc.wMs, clksTc.bMs) / 60000));
                                const incS = Math.round((clksTc.incMs || 0) / 1000);
                                if (mins > 0 || incS > 0) timeControl = `${mins}+${incS}`;
                            }
                        } else {
                            const tcEl = document.querySelector('.time-control-component, .game-info-component, [class*="GameInfoHeading"], [class*="GameInfoHeaderHeading"]');
                            if (tcEl) {
                                const rawTc = (tcEl.textContent || "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
                                if (rawTc && rawTc.length <= 40) timeControl = rawTc;
                            }
                        }
                    }
                    const opEl = document.querySelector(".eco-opening-name, .opening-name-component, [data-cy='opening-name']");
                    if (opEl) opening = opEl.textContent.replace(/\s+/g, " ").trim();
                }

                const vInfo = detectActiveVariant(game);
                const isVarGame = Boolean(vInfo?.requiresFairy);
                const engMode = settings.engineMode === "local" ? getActiveModelTitle() : `Cloud (${getCloudSourceLabel() || "Auto"})`;
                const engTag = isVarGame
                    ? `${engMode} · ${vInfo.label || vInfo.key}`
                    : (isHumanModeActive()
                        ? `${engMode} · Human (${settings.humanPreset})`
                        : (settings.autoSkill ? `${engMode} · Auto-Skill` : `${engMode} · ${settings.engineFocus || "balanced"}`));

                return {
                    site,
                    url: location.href,
                    pathname: location.pathname,
                    gameId,
                    playingAs,
                    whiteName,
                    blackName,
                    whiteElo,
                    blackElo,
                    whiteTitle,
                    blackTitle,
                    timeControl,
                    opening,
                    variant: vInfo?.key || "chess",
                    variantLabel: vInfo?.label || "Standard",
                    isVariant: isVarGame,
                    engineSummary: engTag
                };
            },

            startGame(initFen, game, startFenOverride = null, seedTimeline = null) {
                if (!settings.saveGameHistory || isPuzzlePage() || !isSupportedScriptPage()) return;
                const prev = state.activeGameRecord;
                if (prev && prev.moves.length > 0 && !prev.endedAt) {
                    this.saveRecord(prev);
                }
                const meta = this.extractGameMeta(game);
                const startFen = startFenOverride || initFen || "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
                const initClks = getClockTimesMs(game, startFen);
                const rec = {
                    id: `gh_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                    ...meta,
                    startedAt: Date.now(),
                    endedAt: null,
                    startFen,
                    initialClockWMs: initClks?.wMs ?? null,
                    initialClockBMs: initClks?.bMs ?? null,
                    incMs: initClks?.incMs ?? 0,
                    result: "*",
                    termination: "",
                    userOutcome: "unfinished",
                    pgn: "",
                    _liveStarted: isLiveGameActive(),
                    moves: [],
                    analytics: {
                        wAcc: null, bAcc: null, wAcpl: null, bAcpl: null,
                        tally: resetGradeTally(),
                        avgThinkW: null, avgThinkB: null, maxThinkW: null, maxThinkB: null
                    }
                };

                if (Array.isArray(seedTimeline) && seedTimeline.length > 1) {
                    for (let i = 1; i < seedTimeline.length; i++) {
                        const e = seedTimeline[i];
                        if (!e?.prevFen || !e?.mvInfo?.uci) continue;
                        const san = this.safeSan(e.prevFen, e.mvInfo.uci);
                        const pParts = e.prevFen.split(" ");
                        const side = pParts[1] === "b" ? "b" : "w";
                        const moveNum = parseInt(pParts[5], 10) || Math.ceil(i / 2);
                        rec.moves.push({
                            ply: i,
                            moveNum,
                            side,
                            uci: e.mvInfo.uci,
                            san,
                            prevFen: e.prevFen,
                            fen: e.fen,
                            thinkMs: null,
                            clockWMs: null,
                            clockBMs: null,
                            evalWhite: null,
                            mate: null,
                            winPctW: null,
                            bestMove: null,
                            gap12Win: 0,
                            grade: null,
                            telemetryTag: ""
                        });
                    }
                    this.recomputeAnalytics(rec);
                }

                state.activeGameRecord = rec;
                if (rec.moves.length > 0) this.scheduleSave(rec);
            },

            safeSan(prevFen, uci) {
                if (!uci) return "";
                if (String(uci).includes("@") || !prevFen || prevFen.includes("[") || String(prevFen).split(" ")[4]?.includes("+")) {
                    return uci;
                }
                try {
                    return new ChessMini(prevFen).uciToSAN(uci);
                } catch (_) {
                    return uci || "";
                }
            },

            refreshActiveMeta(game) {
                if (!settings.saveGameHistory) return;
                const rec = state.activeGameRecord;
                if (!rec || rec.endedAt) return;
                const liveNow = isLiveGameActive();
                if (rec.moves.length === 0) {
                    const clks = getClockTimesMs(game, rec.startFen);
                    if (clks) {
                        rec.initialClockWMs = clks.wMs;
                        rec.initialClockBMs = clks.bMs;
                        rec.incMs = clks.incMs || 0;
                    }
                }
                if (rec.moves.length === 0 && liveNow && !rec._liveStarted) {
                    rec._liveStarted = true;
                    rec.startedAt = Date.now();
                    state.turnStartedAt = performance.now();
                }
                const nowMetaMs = performance.now();
                if (rec._metaReady && rec._lastMetaScrapeAt && (nowMetaMs - rec._lastMetaScrapeAt) < 4000) return;
                rec._lastMetaScrapeAt = nowMetaMs;
                const m = this.extractGameMeta(game);
                if (liveNow || rec.moves.length > 0) {
                    rec.playingAs = m.playingAs;
                }
                if (m.whiteName && m.whiteName !== "White") rec.whiteName = m.whiteName;
                if (m.blackName && m.blackName !== "Black") rec.blackName = m.blackName;
                if (m.whiteElo) rec.whiteElo = m.whiteElo;
                if (m.blackElo) rec.blackElo = m.blackElo;
                if (m.whiteTitle) rec.whiteTitle = m.whiteTitle;
                if (m.blackTitle) rec.blackTitle = m.blackTitle;
                if (m.timeControl && (!rec.timeControl || rec.timeControl.length < m.timeControl.length)) rec.timeControl = m.timeControl;
                if (m.opening) rec.opening = m.opening;
                if (m.gameId) rec.gameId = m.gameId;
                if (m.url) rec.url = m.url;
                rec.engineSummary = m.engineSummary;
                rec._metaReady = Boolean(rec.whiteName && rec.whiteName !== "White" && rec.blackName && rec.blackName !== "Black" && rec.timeControl);
            },

            recordMove(prevFen, currFen, mvInfo, clocks, thinkMs, telemetryTag = "") {
                if (!settings.saveGameHistory || isPuzzlePage() || !mvInfo?.uci) return;
                const rec = state.activeGameRecord;
                if (!rec) return;
                const last = rec.moves[rec.moves.length - 1];
                if (last && last.prevFen === prevFen && last.fen === currFen && last.uci === mvInfo.uci) return;

                const pParts = prevFen.split(" ");
                const side = pParts[1] === "b" ? "b" : "w";
                const moveNum = parseInt(pParts[5], 10) || Math.floor(rec.moves.length / 2) + 1;
                const ply = rec.moves.length + 1;
                const san = this.safeSan(prevFen, mvInfo.uci);

                const afterSnap = state.gradeSnapshots?.[currFen] || null;
                const beforeSnap = state.gradeSnapshots?.[prevFen] || null;
                const mvKey = `${prevFen}|${currFen}|${mvInfo.uci}`;
                const cachedG = state.gradesByMoveKey?.[mvKey] || null;

                const evalWhite = afterSnap?.evalWhite !== null && afterSnap?.evalWhite !== undefined ? parseFloat(afterSnap.evalWhite) : null;
                const mate = afterSnap?.isCheckmate ? (afterSnap.side === "w" ? -999 : 999) : (afterSnap?.mate ?? null);
                const winPctW = afterSnap ? evalToWinPct(evalWhite, mate, "w") : null;

                const safeThinkMs = (typeof thinkMs === "number" && Number.isFinite(thinkMs) && thinkMs >= 0 && thinkMs <= 600000)
                    ? Math.round(thinkMs)
                    : null;
                rec.moves.push({
                    ply,
                    moveNum,
                    side,
                    uci: mvInfo.uci,
                    san,
                    prevFen,
                    fen: currFen,
                    thinkMs: (rec.moves.length === 0 && safeThinkMs !== null && safeThinkMs > 30000) ? null : safeThinkMs,
                    clockWMs: clocks?.wMs ?? null,
                    clockBMs: clocks?.bMs ?? null,
                    evalWhite,
                    mate,
                    winPctW,
                    bestMove: beforeSnap?.bestMove || null,
                    gap12Win: beforeSnap?.gap12Win || 0,
                    grade: cachedG ? {
                        code: cachedG.meta.code,
                        label: cachedG.meta.label,
                        symbol: cachedG.meta.symbol,
                        color: cachedG.meta.color,
                        winLoss: cachedG.rawWinLoss,
                        depth: cachedG.depth
                    } : null,
                    telemetryTag: telemetryTag || ""
                });

                this.recomputeAnalytics(rec);
                this.scheduleSave(rec);
            },

            syncSnapshot(fen, snap) {
                if (!settings.saveGameHistory || !snap) return;
                const applyToRec = (rec) => {
                    if (!rec || !Array.isArray(rec.moves)) return false;
                    let changed = false;
                    for (const mv of rec.moves) {
                        if (mv.prevFen === fen && snap.bestMove && mv.bestMove !== snap.bestMove) {
                            mv.bestMove = snap.bestMove;
                            mv.gap12Win = snap.gap12Win || mv.gap12Win || 0;
                            changed = true;
                        }
                        if (mv.fen === fen) {
                            const ev = snap.evalWhite !== null && snap.evalWhite !== undefined ? parseFloat(snap.evalWhite) : null;
                            const mt = snap.isCheckmate ? (snap.side === "w" ? -999 : 999) : (snap.mate ?? null);
                            mv.evalWhite = ev;
                            mv.mate = mt;
                            mv.winPctW = evalToWinPct(ev, mt, "w");
                            changed = true;
                        }
                    }
                    if (changed) {
                        this.recomputeAnalytics(rec);
                        this.scheduleSave(rec);
                    }
                    return changed;
                };
                applyToRec(state.activeGameRecord);
            },

            syncGrade(prevFen, currFen, uci, gradeObj, beforeSnap, afterSnap) {
                if (!settings.saveGameHistory) return;
                const rec = state.activeGameRecord;
                if (!rec || !Array.isArray(rec.moves) || !gradeObj) return;
                const mv = rec.moves.find(m => m.prevFen === prevFen && m.fen === currFen && m.uci === uci);
                if (!mv) return;
                mv.grade = {
                    code: gradeObj.meta.code,
                    label: gradeObj.meta.label,
                    symbol: gradeObj.meta.symbol,
                    color: gradeObj.meta.color,
                    winLoss: gradeObj.rawWinLoss,
                    depth: gradeObj.depth
                };
                if (beforeSnap?.bestMove) {
                    mv.bestMove = beforeSnap.bestMove;
                    mv.gap12Win = beforeSnap.gap12Win || 0;
                }
                if (Array.isArray(beforeSnap?.pv) && beforeSnap.pv.length) mv.bestPv = beforeSnap.pv.slice(0, 6);
                if (afterSnap) {
                    mv.evalWhite = afterSnap.evalWhite !== null && afterSnap.evalWhite !== undefined ? parseFloat(afterSnap.evalWhite) : null;
                    mv.mate = afterSnap.isCheckmate ? (afterSnap.side === "w" ? -999 : 999) : (afterSnap.mate ?? null);
                    mv.winPctW = evalToWinPct(mv.evalWhite, mv.mate, "w");
                    if (Array.isArray(afterSnap.pv) && afterSnap.pv.length) mv.afterPv = afterSnap.pv.slice(0, 6);
                }
                this.recomputeAnalytics(rec);
                this.scheduleSave(rec);
            },

            extractOutcome(game, lastFen) {
                let result = "*", termination = "";
                if (isCgSite()) {
                    const resEl = document.querySelector(".result-wrap p.result, .result-wrap .result");
                    const stEl = document.querySelector(".result-wrap p.status, .game__meta .status, section.status");
                    const rTxt = resEl ? resEl.textContent.trim() : "";
                    if (rTxt.includes("1-0")) result = "1-0";
                    else if (rTxt.includes("0-1")) result = "0-1";
                    else if (rTxt.includes("1/2") || rTxt.includes("½")) result = "1/2-1/2";
                    if (stEl) termination = stEl.textContent.replace(/\s+/g, " ").trim();
                } else {
                    try {
                        const gr = game?.getResult?.();
                        if (gr) {
                            const s = JSON.stringify(gr).toLowerCase();
                            if (s.includes("1-0")) result = "1-0";
                            else if (s.includes("0-1")) result = "0-1";
                            else if (s.includes("1/2") || s.includes("draw")) result = "1/2-1/2";
                        }
                    } catch (_) {}
                    const titleEl = document.querySelector('.game-over-modal-title-component, .game-over-header-component, .game-result-component, .daily-game-footer-game-over, [data-component="GameResultHeader"], [data-component="GameResultSummary"], [data-component="GameNotationTableResult"]');
                    const subEl = document.querySelector(".game-over-modal-subtitle-text, .game-over-modal-subtitle-component");
                    if (titleEl) {
                        const txt = titleEl.textContent.replace(/\s+/g, " ").trim();
                        const subTxt = subEl ? subEl.textContent.replace(/\s+/g, " ").trim() : "";
                        termination = subTxt ? `${txt} ${subTxt}` : txt;
                        const low = txt.toLowerCase().replace(/[—–]/g, "-");
                        if (low.includes("1-0") || low.includes("white won")) result = "1-0";
                        else if (low.includes("0-1") || low.includes("black won")) result = "0-1";
                        else if (low.includes("1/2") || low.includes("½") || low.includes("draw") || low.includes("stalemate") || low.includes("repetition") || low.includes("insufficient") || /tablas|nulle|remis|empate|ничья|berabere|和棋|引き分け|무승부|تعادل/i.test(low)) result = "1/2-1/2";
                        else if (/you won|ganaste|gagn|gewonnen|venceu|побед|выигр|kazand|获胜|勝ち|승리|فزت/i.test(low)) result = (state.playingAs === 2 ? "0-1" : "1-0");
                        else if (/you lost|perdiste|perdu|verloren|perdeu|пораж|проигр|kaybett|落败|負け|패배|خسرت/i.test(low) || (low.includes("resigned") && !low.includes("won"))) {
                            const modalTxt = (document.querySelector('.game-over-modal-shell-content, .game-over-modal-content, .game-result-component, [class*="game-over-modal"]')?.textContent || "").toLowerCase();
                            if (modalTxt.includes("white won")) result = "1-0";
                            else if (modalTxt.includes("black won")) result = "0-1";
                            else result = (state.playingAs === 2 ? "1-0" : "0-1");
                        }
                    }
                    if (result === "*") {
                        const boardRoot = (state.board?.isConnected && !require("core/config.js").isCcPartnerBoardEl(state.board)) ? state.board : require("core/config.js").getMainBoardEl();
                        if (boardRoot?.querySelector(".animated-effect.resignwhite")) result = "0-1";
                        else if (boardRoot?.querySelector(".animated-effect.resignblack")) result = "1-0";
                        else if (lastFen) {
                            const winFx = boardRoot?.querySelector(".animated-effect.winner");
                            const sqM = winFx?.className?.match(/\bsquare-([1-8])([1-8])\b/);
                            const b64 = sqM ? fenToBoard64(lastFen) : null;
                            if (sqM && b64) {
                                const f = parseInt(sqM[1], 10) - 1;
                                const r = 8 - parseInt(sqM[2], 10);
                                const ch = b64[r * 8 + f];
                                if (ch === "K") result = "1-0";
                                else if (ch === "k") result = "0-1";
                            }
                        }
                    }
                }

                const activeVarOut = detectActiveVariant(game);
                if (result === "*" && lastFen && !activeVarOut?.requiresFairy && !lastFen.includes("[") && !String(lastFen).split(" ")[4]?.includes("+")) {
                    try {
                        const cm = new ChessMini(lastFen);
                        if (cm.genLegalMoves().length === 0) {
                            const kIdx = cm.b.indexOf(cm.turn === "w" ? "K" : "k");
                            const inChk = kIdx >= 0 && isAttackedBy(cm.b, kIdx, cm.turn !== "w");
                            if (inChk) {
                                result = cm.turn === "w" ? "0-1" : "1-0";
                                if (!termination) termination = "Checkmate";
                            } else {
                                result = "1/2-1/2";
                                if (!termination) termination = "Stalemate";
                            }
                        }
                    } catch (_) {}
                }
                return { result, termination };
            },

            markGameOver(game, lastFen) {
                if (!settings.saveGameHistory) return;
                const rec = state.activeGameRecord;
                if (!rec || rec.moves.length === 0) return;
                const { result, termination } = this.extractOutcome(game, lastFen);
                const nextRes = result !== "*" ? result : rec.result;
                const nextTerm = termination || rec.termination;
                if (rec._finalized && rec.result === nextRes && rec.termination === nextTerm) return;

                rec._finalized = true;
                if (!rec.endedAt) rec.endedAt = Date.now();
                rec.result = nextRes;
                rec.termination = nextTerm;
                const domDelta = this.extractRatingDelta(game, rec);
                if (domDelta !== null) rec.ratingDelta = domDelta;

                if (rec.result === "1-0") rec.userOutcome = (rec.playingAs === "w" ? "win" : "loss");
                else if (rec.result === "0-1") rec.userOutcome = (rec.playingAs === "b" ? "win" : "loss");
                else if (rec.result === "1/2-1/2") rec.userOutcome = "draw";
                else rec.userOutcome = "unfinished";

                this.recomputeAnalytics(rec);
                this.saveRecord(rec);
            },

            evalToCpCapped(evalWhite, mate) {
                if (mate !== null && mate !== undefined && mate !== 0) {
                    return mate > 0 ? 1000 : -1000;
                }
                if (evalWhite !== null && evalWhite !== undefined && !Number.isNaN(parseFloat(evalWhite))) {
                    return Math.max(-1000, Math.min(1000, Math.round(parseFloat(evalWhite) * 100)));
                }
                return null;
            },

            recomputeAnalytics(rec) {
                if (!rec || !Array.isArray(rec.moves)) return;
                const tally = resetGradeTally();
                let wCpLossSum = 0, wCpCount = 0, bCpLossSum = 0, bCpCount = 0;
                let wThinkSum = 0, wThinkCnt = 0, wMaxThink = 0;
                let bThinkSum = 0, bThinkCnt = 0, bMaxThink = 0;

                for (let i = 0; i < rec.moves.length; i++) {
                    const mv = rec.moves[i];
                    const isW = mv.side !== "b";
                    if (typeof mv.thinkMs === "number") {
                        if (isW) { wThinkSum += mv.thinkMs; wThinkCnt++; wMaxThink = Math.max(wMaxThink, mv.thinkMs); }
                        else { bThinkSum += mv.thinkMs; bThinkCnt++; bMaxThink = Math.max(bMaxThink, mv.thinkMs); }
                    }
                    if (mv.grade?.code) {
                        const bucket = tally[isW ? "w" : "b"];
                        if (bucket) {
                            if (bucket[mv.grade.code] === undefined) bucket[mv.grade.code] = 0;
                            bucket[mv.grade.code]++;
                            const effLoss = (mv.grade.code === "book" || mv.grade.code === "theoryPlus") ? 0 : Math.max(0, mv.grade.winLoss || 0);
                            const acc = Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * effLoss) - 3.1669));
                            bucket.accSum += acc;
                            bucket.moves++;
                        }
                    }
                    const cpAfterW = this.evalToCpCapped(mv.evalWhite, mv.mate);
                    if (cpAfterW !== null) {
                        let cpBeforeW = 20;
                        if (i > 0) {
                            const prevCp = this.evalToCpCapped(rec.moves[i - 1].evalWhite, rec.moves[i - 1].mate);
                            if (prevCp !== null) cpBeforeW = prevCp;
                        }
                        const loss = (mv.grade?.code === "book" || mv.grade?.code === "theoryPlus")
                            ? 0
                            : Math.max(0, isW ? (cpBeforeW - cpAfterW) : (cpAfterW - cpBeforeW));
                        if (isW) { wCpLossSum += loss; wCpCount++; }
                        else { bCpLossSum += loss; bCpCount++; }
                    }
                }

                rec.analytics = {
                    wAcc: tally.w.moves ? Number((tally.w.accSum / tally.w.moves).toFixed(1)) : null,
                    bAcc: tally.b.moves ? Number((tally.b.accSum / tally.b.moves).toFixed(1)) : null,
                    wAcpl: wCpCount ? Math.round(wCpLossSum / wCpCount) : null,
                    bAcpl: bCpCount ? Math.round(bCpLossSum / bCpCount) : null,
                    tally,
                    avgThinkW: wThinkCnt ? Math.round(wThinkSum / wThinkCnt) : null,
                    avgThinkB: bThinkCnt ? Math.round(bThinkSum / bThinkCnt) : null,
                    maxThinkW: wThinkCnt ? wMaxThink : null,
                    maxThinkB: bThinkCnt ? bMaxThink : null
                };
                if (rec._finalized) rec.pgn = this.buildPgn(rec);
            },

            buildPgn(rec) {
                if (!rec) return "";
                const dt = new Date(rec.startedAt || Date.now());
                const dStr = `${dt.getFullYear()}.${String(dt.getMonth() + 1).padStart(2, "0")}.${String(dt.getDate()).padStart(2, "0")}`;
                const headers = [
                    `[Site "${rec.site || "?"}"]`,
                    `[Date "${dStr}"]`,
                    `[White "${rec.whiteName || "White"}"]`,
                    `[Black "${rec.blackName || "Black"}"]`,
                    `[Result "${rec.result || "*"}"]`
                ];
                if (rec.whiteElo) headers.push(`[WhiteElo "${rec.whiteElo}"]`);
                if (rec.blackElo) headers.push(`[BlackElo "${rec.blackElo}"]`);
                if (rec.timeControl) headers.push(`[TimeControl "${rec.timeControl}"]`);
                if (rec.opening) headers.push(`[Opening "${rec.opening}"]`);
                if (rec.startFen && !rec.startFen.startsWith("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR")) {
                    headers.push(`[FEN "${rec.startFen}"]`);
                }
                const tokens = [];
                for (let i = 0; i < rec.moves.length; i++) {
                    const mv = rec.moves[i];
                    if (mv.side === "w") tokens.push(`${mv.moveNum}. ${mv.san || mv.uci}`);
                    else if (i === 0) tokens.push(`${mv.moveNum}... ${mv.san || mv.uci}`);
                    else tokens.push(mv.san || mv.uci);
                }
                tokens.push(rec.result || "*");
                return headers.join("\n") + "\n\n" + tokens.join(" ");
            },

            fmtMs(ms) {
                if (typeof ms !== "number" || !Number.isFinite(ms)) return "--";
                const c = Math.max(0, ms);
                if (c < 1000) return `${Math.round(c)}ms`;
                if (c < 60000) return `${(c / 1000).toFixed(1)}s`;
                const m = Math.floor(c / 60000);
                const s = Math.round((c % 60000) / 1000);
                return `${m}m ${s}s`;
            },

            fmtDate(ts) {
                try {
                    const d = new Date(ts || Date.now());
                    return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
                } catch (_) {
                    return "";
                }
            },

            openHistoryModal() {
                if (!state.ui.historyModalOv) return;
                openModalOv(state.ui.historyModalOv);
                if (settings.saveGameHistory && state.activeGameRecord && state.activeGameRecord.moves.length > 0) {
                    this.saveRecord(state.activeGameRecord);
                }
                this.loadAll(() => this.renderHistoryList());
            },

            renderHistoryList() {
                const sh = state.shadow;
                if (!sh) return;
                const listEl = sh.getElementById("ghList");
                const statsEl = sh.getElementById("ghSummary");
                if (!listEl) return;

                const q = (this._filterQuery || "").trim().toLowerCase();
                const outF = this._filterOutcome || "all";
                const siteF = this._filterSite || "all";

                const all = this._cachedList || [];
                const filtered = all.filter(g => {
                    if (outF !== "all" && g.userOutcome !== outF) return false;
                    if (siteF === "lichess" && !(g.site || "").includes("lichess")) return false;
                    if (siteF === "chesscom" && !(g.site || "").includes("chess.com")) return false;
                    if (q) {
                        const hay = `${g.whiteName} ${g.blackName} ${g.opening} ${g.site} ${g.termination} ${g.result} ${g.engineSummary}`.toLowerCase();
                        if (!hay.includes(q)) return false;
                    }
                    return true;
                });

                this.refreshSessionUI();
                if (statsEl) {
                    const wins = all.filter(g => g.userOutcome === "win").length;
                    const losses = all.filter(g => g.userOutcome === "loss").length;
                    const draws = all.filter(g => g.userOutcome === "draw").length;
                    statsEl.textContent = `${filtered.length} / ${all.length} ${t("ghGames")} · ${wins}W ${losses}L ${draws}D`;
                }

                if (!filtered.length) {
                    listEl.innerHTML = `<div style="padding:28px 14px; text-align:center; color:var(--bot-t-sec); font-size:12px;">${all.length ? t("ghNoMatch") : t("ghEmpty")}</div>`;
                    return;
                }

                listEl.innerHTML = filtered.map(g => {
                    const outBadge = g.userOutcome === "win"
                        ? { txt: t("ghWinBadge"), bg: "rgba(46,160,67,0.2)", col: "#3fb950", bd: "rgba(63,185,80,0.4)" }
                        : (g.userOutcome === "loss"
                            ? { txt: t("ghLossBadge"), bg: "rgba(248,81,73,0.18)", col: "#f85149", bd: "rgba(248,81,73,0.4)" }
                            : (g.userOutcome === "draw"
                                ? { txt: t("ghDrawBadge"), bg: "rgba(139,148,158,0.2)", col: "#c9d1d9", bd: "rgba(139,148,158,0.4)" }
                                : { txt: g.result === "*" ? t("ghLiveBadge") : g.result, bg: "rgba(88,166,255,0.18)", col: "#58a6ff", bd: "rgba(88,166,255,0.4)" }));
                    const isW = g.playingAs !== "b";
                    const wEloStr = g.whiteElo ? ` (${g.whiteElo})` : "";
                    const bEloStr = g.blackElo ? ` (${g.blackElo})` : "";
                    const wTitleStr = g.whiteTitle ? `<span class="gh-title-tag">${escapeHtml(g.whiteTitle)}</span> ` : "";
                    const bTitleStr = g.blackTitle ? `<span class="gh-title-tag">${escapeHtml(g.blackTitle)}</span> ` : "";
                    const accStr = (g.analytics?.wAcc != null || g.analytics?.bAcc != null)
                        ? `${t("ghAccShort")} W:${g.analytics?.wAcc ?? "--"}% · B:${g.analytics?.bAcc ?? "--"}%`
                        : t("ghUngraded");
                    const siteShort = (g.site || "").includes("lichess") ? "Lichess" : ((g.site || "").includes("worldchess") ? "World Chess" : ((g.site || "").includes("chess.com") ? "Chess.com" : (g.site || "Web")));
                    const mvCount = Math.ceil((g.moves?.length || 0) / 2);
                    const isVarG = Boolean(g.isVariant || (g.startFen && (g.startFen.includes("[") || String(g.startFen).split(" ")[4]?.includes("+"))));
                    const varBadge = isVarG ? `<span>·</span><span style="color:#d29922; font-weight:600;">${escapeHtml(g.variantLabel || g.variant || "Variant")}</span>` : "";

                    const safeId = escapeHtml(g.id || "");
                    return `
                        <div class="gh-card" data-ghid="${safeId}">
                            <div class="gh-card-main">
                                <div class="gh-card-top">
                                    <span class="gh-outcome" style="background:${outBadge.bg}; color:${outBadge.col}; border:1px solid ${outBadge.bd};">${outBadge.txt}</span>
                                    <span class="gh-color-dot" title="${escapeHtml(t("ghPlayedAs"))} ${isW ? t("white") : t("black")}" style="background:${isW ? "#ffffff" : "#1f2328"}; border:1.5px solid ${isW ? "#8b949e" : "#6e7681"};"></span>
                                    <span class="gh-players">${wTitleStr}${escapeHtml(g.whiteName || t("white"))}${wEloStr} <span style="color:var(--bot-t-sec); font-weight:400;">vs</span> ${bTitleStr}${escapeHtml(g.blackName || t("black"))}${bEloStr}</span>
                                </div>
                                <div class="gh-card-meta">
                                    <span>${escapeHtml(siteShort)}</span>
                                    ${varBadge}
                                    <span>·</span>
                                    <span>${this.fmtDate(g.startedAt)}</span>
                                    ${g.timeControl ? `<span>·</span><span>${escapeHtml(g.timeControl)}</span>` : ""}
                                    <span>·</span>
                                    <span>${mvCount} ${t("ghMoves")}</span>
                                    <span>·</span>
                                    <span style="color:#58a6ff;">${accStr}</span>
                                </div>
                                ${(g.opening || g.termination) ? `<div class="gh-card-sub">${escapeHtml([g.opening, g.termination].filter(Boolean).join(" · "))}</div>` : ""}
                            </div>
                            <div class="gh-card-actions">
                                <button type="button" class="gh-open-btn" data-open="${safeId}">${t("ghWatch")}</button>
                                <button type="button" class="gh-del-btn" data-del="${safeId}">×</button>
                            </div>
                        </div>
                    `;
                }).join("");

                listEl.querySelectorAll("[data-open]").forEach(btn => {
                    btn.onclick = (e) => {
                        e.stopPropagation();
                        const g = this._cachedList.find(x => x.id === btn.dataset.open);
                        if (g) this.openReplay(g);
                    };
                });
                listEl.querySelectorAll(".gh-card").forEach(card => {
                    card.onclick = () => {
                        const g = this._cachedList.find(x => x.id === card.dataset.ghid);
                        if (g) this.openReplay(g);
                    };
                });
                listEl.querySelectorAll("[data-del]").forEach(btn => {
                    btn.onclick = (e) => {
                        e.stopPropagation();
                        this.deleteGame(btn.dataset.del, () => this.renderHistoryList());
                    };
                });
            },

            fmtReplayClock(ms) {
                if (typeof ms !== "number" || Number.isNaN(ms)) return "--:--";
                const clamped = Math.max(0, ms);
                if (clamped < 10000) {
                    const secs = (clamped / 1000).toFixed(1);
                    return `0:${secs.padStart(4, "0")}`;
                }
                const totalSec = Math.floor(clamped / 1000);
                const m = Math.floor(totalSec / 60);
                const s = totalSec % 60;
                return `${m}:${String(s).padStart(2, "0")}`;
            },

            getSpeedConfig(spd) {
                switch (spd) {
                    case "real-0.5": return { isFixed: false, mult: 0.5 };
                    case "real-2":   return { isFixed: false, mult: 2 };
                    case "real-4":   return { isFixed: false, mult: 4 };
                    case "real-8":   return { isFixed: false, mult: 8 };
                    case "fixed-1":  return { isFixed: true, fixedMs: 900, mult: 1 };
                    case "real":
                    default:         return { isFixed: false, mult: 1 };
                }
            },

            getClocksAtPly(g, ply) {
                if (!g || !Array.isArray(g.moves)) return { wMs: null, bMs: null };
                const m0 = g.moves[0];
                const m1 = g.moves[1];
                const baseW = g.initialClockWMs ?? (m0?.clockWMs != null && m0?.thinkMs != null ? m0.clockWMs + m0.thinkMs : (m0?.clockWMs ?? null));
                const baseB = g.initialClockBMs ?? (m1?.clockBMs != null && m1?.thinkMs != null ? m1.clockBMs + m1.thinkMs : (m0?.clockBMs ?? m1?.clockBMs ?? null));
                if (ply <= 0) return { wMs: baseW, bMs: baseB };
                let wMs = baseW, bMs = baseB;
                for (let i = 0; i < Math.min(ply, g.moves.length); i++) {
                    if (typeof g.moves[i].clockWMs === "number") wMs = g.moves[i].clockWMs;
                    if (typeof g.moves[i].clockBMs === "number") bMs = g.moves[i].clockBMs;
                }
                return { wMs, bMs };
            },

            openReplay(gameObj, autoPlay = true) {
                if (!gameObj || !state.ui.replayModalOv) return;
                this.stopReplay();
                this.stopReplayGrading();
                state.replayGame = JSON.parse(JSON.stringify(gameObj));
                state.replayPly = 0;
                state.replayFlipped = (state.replayGame.playingAs === "b");
                state.replayTab = "moves";
                if (!state.replaySpeed || !["real", "real-0.5", "real-2", "real-4", "real-8", "fixed-1"].includes(state.replaySpeed)) {
                    state.replaySpeed = "real";
                }
                openModalOv(state.ui.replayModalOv);
                this.renderReplay();
                if (autoPlay && state.replayGame.moves?.length > 0) {
                    this.togglePlay();
                }
            },

            closeReplay(instant = false) {
                this.stopReplay();
                this.stopReplayGrading();
                if (instant) {
                    hideModalOvImmediate(state.ui.replayModalOv);
                    state.replayGame = null;
                    return;
                }
                closeModalOv(state.ui.replayModalOv, () => { state.replayGame = null; });
            },

            stopReplay() {
                state.replayPlaying = false;
                if (state._replayTimer) {
                    clearTimeout(state._replayTimer);
                    state._replayTimer = null;
                }
                if (state._replayTickTimer) {
                    clearInterval(state._replayTickTimer);
                    state._replayTickTimer = null;
                }
                state._replayFrameStartAt = 0;
                state._replayFrameDurMs = 0;
                state._replayFrameGameMs = 0;
                const btn = state.shadow?.getElementById("rpPlayBtn");
                if (btn) btn.innerHTML = MUSIC_ICONS.play;
                if (state.replayGame) this.renderReplay();
            },

            togglePlay() {
                const g = state.replayGame;
                if (!g || !g.moves?.length) return;
                if (state.replayPlaying) {
                    this.stopReplay();
                    return;
                }
                if (state.replayPly >= g.moves.length) {
                    state.replayPly = 0;
                    this.renderReplay();
                }
                state.replayPlaying = true;
                const btn = state.shadow?.getElementById("rpPlayBtn");
                if (btn) btn.innerHTML = MUSIC_ICONS.pause;
                this.scheduleNextMovieFrame();
            },

            scheduleNextMovieFrame() {
                if (!state.replayPlaying || !state.replayGame) return;
                const g = state.replayGame;
                if (state.replayPly >= g.moves.length) {
                    this.stopReplay();
                    return;
                }
                if (state._replayTimer) { clearTimeout(state._replayTimer); state._replayTimer = null; }
                if (state._replayTickTimer) { clearInterval(state._replayTickTimer); state._replayTickTimer = null; }

                const nextMv = g.moves[state.replayPly];
                const sc = this.getSpeedConfig(state.replaySpeed || "real");
                const gameMs = (typeof nextMv?.thinkMs === "number" && nextMv.thinkMs > 0) ? nextMv.thinkMs : 850;
                const wallDur = sc.isFixed ? sc.fixedMs : Math.max(70, Math.round(gameMs / sc.mult));
                const { wMs, bMs } = this.getClocksAtPly(g, state.replayPly);

                state._replayFrameStartAt = performance.now();
                state._replayFrameDurMs = wallDur;
                state._replayFrameGameMs = gameMs;
                state._replayStartWMs = wMs;
                state._replayStartBMs = bMs;

                this.renderLiveMovieTick(0);
                state._replayTickTimer = setInterval(() => {
                    if (!state.replayPlaying || !state.replayGame) {
                        clearInterval(state._replayTickTimer);
                        state._replayTickTimer = null;
                        return;
                    }
                    const elapsed = performance.now() - (state._replayFrameStartAt || 0);
                    const dur = Math.max(1, state._replayFrameDurMs || 1);
                    if (elapsed >= dur) {
                        clearInterval(state._replayTickTimer);
                        state._replayTickTimer = null;
                        if (state.replayPly < g.moves.length) {
                            state.replayPly++;
                            this.renderReplay();
                            if (state.replayPly < g.moves.length) this.scheduleNextMovieFrame();
                            else this.stopReplay();
                        } else {
                            this.stopReplay();
                        }
                    } else {
                        this.renderLiveMovieTick(Math.max(0, Math.min(1, elapsed / dur)));
                    }
                }, 50);
            },

            renderLiveMovieTick(frac) {
                const sh = state.shadow;
                const g = state.replayGame;
                if (!sh || !g || !state.replayPlaying) return;
                const nextMv = g.moves[state.replayPly];
                if (!nextMv) return;

                const activeSide = nextMv.side === "b" ? "b" : "w";
                const flipped = Boolean(state.replayFlipped);
                const simElapsedGameMs = frac * (state._replayFrameGameMs || 0);

                let liveW = state._replayStartWMs;
                let liveB = state._replayStartBMs;
                if (activeSide === "w" && typeof liveW === "number") liveW = Math.max(0, liveW - simElapsedGameMs);
                if (activeSide === "b" && typeof liveB === "number") liveB = Math.max(0, liveB - simElapsedGameMs);

                const topIsW = flipped;
                const topClkEl = sh.getElementById("rpClockTop");
                const botClkEl = sh.getElementById("rpClockBot");
                if (topClkEl) {
                    const v = topIsW ? liveW : liveB;
                    topClkEl.textContent = typeof v === "number" ? this.fmtReplayClock(v) : "--:--";
                    topClkEl.classList.toggle("active-turn", (topIsW && activeSide === "w") || (!topIsW && activeSide === "b"));
                }
                if (botClkEl) {
                    const v = topIsW ? liveB : liveW;
                    botClkEl.textContent = typeof v === "number" ? this.fmtReplayClock(v) : "--:--";
                    botClkEl.classList.toggle("active-turn", (!topIsW && activeSide === "w") || (topIsW && activeSide === "b"));
                }

                const progFill = sh.getElementById("rpLiveProgFill");
                const progTxt = sh.getElementById("rpLiveThinkTxt");
                if (progFill) progFill.style.width = `${(frac * 100).toFixed(1)}%`;
                if (progTxt) {
                    const who = activeSide === "w" ? t("white") : t("black");
                    const totStr = typeof nextMv.thinkMs === "number" ? this.fmtMs(nextMv.thinkMs) : "--";
                    progTxt.textContent = `${who} ${t("rpThinkingDots")} ${this.fmtMs(simElapsedGameMs)} / ${totStr}`;
                }
            },

            goToPly(ply) {
                const g = state.replayGame;
                if (!g) return;
                const clamped = Math.max(0, Math.min(g.moves.length, parseInt(ply, 10) || 0));
                state.replayPly = clamped;
                this.renderReplay();
                if (state.replayPlaying) {
                    if (clamped >= g.moves.length) this.stopReplay();
                    else this.scheduleNextMovieFrame();
                }
            },

            handleReplayKey(e) {
                if (!state.replayGame) return false;
                if (e.key === "Escape") {
                    e.preventDefault(); e.stopPropagation();
                    if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
                    this.closeReplay();
                    return true;
                }
                if (e.key === "ArrowLeft") {
                    e.preventDefault(); e.stopPropagation();
                    if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
                    this.stopReplay();
                    this.goToPly(state.replayPly - 1);
                    return true;
                }
                if (e.key === "ArrowRight") {
                    e.preventDefault(); e.stopPropagation();
                    if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
                    this.stopReplay();
                    this.goToPly(state.replayPly + 1);
                    return true;
                }
                if (e.key === "Home") {
                    e.preventDefault(); e.stopPropagation();
                    this.stopReplay();
                    this.goToPly(0);
                    return true;
                }
                if (e.key === "End") {
                    e.preventDefault(); e.stopPropagation();
                    this.stopReplay();
                    this.goToPly(state.replayGame.moves.length);
                    return true;
                }
                if (e.key === " ") {
                    e.preventDefault(); e.stopPropagation();
                    if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
                    this.togglePlay();
                    return true;
                }
                if (e.key === "f" || e.key === "F") {
                    e.preventDefault(); e.stopPropagation();
                    state.replayFlipped = !state.replayFlipped;
                    this.renderReplay();
                    return true;
                }
                return false;
            },

            startReplayGrading() {
                const g = state.replayGame;
                if (!g || !g.moves?.length) return;
                if (g.isVariant || (g.startFen && (g.startFen.includes("[") || String(g.startFen).split(" ")[4]?.includes("+")))) return;
                if (state._replayGradingActive) {
                    this.stopReplayGrading();
                    this.renderReplay();
                    return;
                }
                require("chess/openings-book.js").OpeningBook.ensureLoaded();
                const needed = [];
                for (let i = 0; i < g.moves.length; i++) {
                    const mv = g.moves[i];
                    if (!mv.grade || (mv.evalWhite == null && mv.mate == null) || !mv.bestMove) {
                        needed.push(i);
                    }
                }
                if (!needed.length) return;
                this._replayGradQueue = needed;
                this._replayGradTotal = needed.length;
                this._replayGradDone = 0;
                this._replayGradGen = (this._replayGradGen || 0) + 1;
                state._replayGradeLoopBusy = false;
                state._replayGradingActive = true;
                initGraderEngine();
                pumpGraderQueue();
                this.renderReplay();
            },

            stopReplayGrading() {
                state._replayGradingActive = false;
                state._replayGradeLoopBusy = false;
                this._replayGradGen = (this._replayGradGen || 0) + 1;
                this._replayGradQueue = [];
                this._replayGradTotal = 0;
                this._replayGradDone = 0;
                if (state._replayGraderJob) {
                    state._replayGraderJob = null;
                    if (state.graderSearching && state.graderEngine && !state.graderStopSent) {
                        state.graderStopSent = true;
                        try { state.graderEngine.postMessage("stop"); } catch (_) {}
                    }
                }
            },

            pumpReplayGrade() {
                if (!state._replayGradingActive || state._replayGradeLoopBusy || !state.replayGame || !state.graderEngine || !state.graderReady || state.graderSearching) return;
                if (!this._replayGradQueue.length) {
                    this.stopReplayGrading();
                    this.renderReplay();
                    return;
                }
                const g = state.replayGame;
                const idx = this._replayGradQueue[0];
                const mv = g.moves[idx];
                if (!mv) {
                    this._replayGradQueue.shift();
                    this.pumpReplayGrade();
                    return;
                }
                const myGen = this._replayGradGen || 0;
                state._replayGradeLoopBusy = true;

                const evalFenWithGrader = (fenStr) => new Promise((resolve) => {
                    if (state.gradeSnapshots?.[fenStr]) {
                        resolve(state.gradeSnapshots[fenStr]);
                        return;
                    }
                    const side = (fenStr.split(" ")[1] || "w");
                    const targetD = Math.min(16, getTargetGradeDepth());
                    let settled = false;
                    const finish = (val) => {
                        if (settled) return;
                        settled = true;
                        clearTimeout(tid);
                        resolve(val);
                    };
                    const job = {
                        fen: fenStr,
                        mpv: {},
                        resolve: ({ mpv, bm }) => {
                            const p1 = mpv?.[1];
                            let snap = null;
                            if (!bm && !p1) {
                                const b64 = fenToBoard64(fenStr);
                                const kIdx = b64 ? b64.indexOf(side === "w" ? "K" : "k") : -1;
                                const inChk = kIdx >= 0 && isAttackedBy(b64, kIdx, side !== "w");
                                snap = {
                                    fen: fenStr, side, bestMove: null,
                                    winMover: inChk ? 0.0 : 50.0,
                                    evalWhite: inChk ? (side === "w" ? "-999.00" : "999.00") : "0.00",
                                    mate: inChk ? (side === "w" ? -999 : 999) : null,
                                    isCheckmate: inChk, hasAltMove: false, gap12Win: 0, depth: targetD
                                };
                            } else if (p1) {
                                const evW = p1.type === "mate" ? null : (p1.whiteVal / 100).toFixed(2);
                                const mt = p1.type === "mate" ? p1.whiteVal : null;
                                snap = {
                                    fen: fenStr, side,
                                    bestMove: p1.move || bm || null,
                                    pv: p1.pv || (bm ? [bm] : []),
                                    winMover: evalToWinPct(evW, mt, side),
                                    evalWhite: evW, mate: mt,
                                    gap12Win: computeGap12WinPct(mpv, side),
                                    isCheckmate: false,
                                    hasAltMove: Boolean(mpv[2]?.move),
                                    depth: p1.depth
                                };
                            }
                            if (snap) {
                                if (!state.gradeSnapshots) state.gradeSnapshots = {};
                                state.gradeSnapshots[fenStr] = snap;
                                const snapKeys = Object.keys(state.gradeSnapshots);
                                if (snapKeys.length > 120) {
                                    const victim = snapKeys.find(k => k !== state.lastSeenFEN && k !== fenStr) || snapKeys[0];
                                    delete state.gradeSnapshots[victim];
                                }
                            }
                            finish(snap);
                        }
                    };
                    const tid = setTimeout(() => {
                        if (state._replayGraderJob === job) {
                            state._replayGraderJob = null;
                            state.graderSearching = false;
                            try { state.graderEngine?.postMessage("stop"); } catch (_) {}
                        }
                        finish(null);
                    }, 25000);
                    state.graderSearching = true;
                    state._replayGraderJob = job;
                    try {
                        state.graderEngine.postMessage(`position fen ${fenStr}`);
                        state.graderEngine.postMessage(`go depth ${targetD}`);
                    } catch (_) {
                        if (state._replayGraderJob === job) {
                            state._replayGraderJob = null;
                            state.graderSearching = false;
                        }
                        finish(null);
                    }
                });

                (async () => {
                    try {
                        const prevSnap = await evalFenWithGrader(mv.prevFen);
                        if (!state._replayGradingActive || state.replayGame !== g || (this._replayGradGen || 0) !== myGen) return;
                        const currSnap = await evalFenWithGrader(mv.fen);
                        if (!state._replayGradingActive || state.replayGame !== g || (this._replayGradGen || 0) !== myGen) return;

                        this._replayGradQueue.shift();
                        this._replayGradDone++;
                        if (prevSnap && currSnap) {
                            if (idx > 0 && g.moves[idx - 1]?.grade?.winLoss >= 10.0) prevSnap.wasOppBlunder = true;
                            const res = classifyMoveGrade(mv.prevFen, mv.fen, mv.uci, prevSnap, currSnap, false);
                            mv.bestMove = prevSnap.bestMove || mv.bestMove;
                            mv.gap12Win = prevSnap.gap12Win || 0;
                            if (Array.isArray(prevSnap.pv) && prevSnap.pv.length) mv.bestPv = prevSnap.pv.slice(0, 6);
                            if (Array.isArray(currSnap.pv) && currSnap.pv.length) mv.afterPv = currSnap.pv.slice(0, 6);
                            mv.evalWhite = currSnap.evalWhite !== null && currSnap.evalWhite !== undefined ? parseFloat(currSnap.evalWhite) : null;
                            mv.mate = currSnap.isCheckmate ? (currSnap.side === "w" ? -999 : 999) : (currSnap.mate ?? null);
                            mv.winPctW = evalToWinPct(mv.evalWhite, mv.mate, "w");
                            mv.grade = {
                                code: res.meta.code,
                                label: res.meta.label,
                                symbol: res.meta.symbol,
                                color: res.meta.color,
                                winLoss: res.winLoss,
                                depth: Math.min(prevSnap.depth || 15, currSnap.depth || 15)
                            };
                            this.recomputeAnalytics(g);
                            this.saveRecord(g, true);
                            if (state.activeGameRecord && state.activeGameRecord.id === g.id) {
                                state.activeGameRecord = JSON.parse(JSON.stringify(g));
                            }
                        }
                        if (!this._replayGradQueue.length) {
                            this.stopReplayGrading();
                            this.renderHistoryList();
                        }
                        this.renderReplay();
                    } finally {
                        if ((this._replayGradGen || 0) === myGen) {
                            state._replayGradeLoopBusy = false;
                            if (state._replayGradingActive) setTimeout(() => this.pumpReplayGrade(), 20);
                        }
                    }
                })();
            },

            renderReplay() {
                const sh = state.shadow;
                const g = state.replayGame;
                if (!sh || !g) return;
                const q = (id) => sh.getElementById(id);
                const ply = Math.max(0, Math.min(g.moves.length, state.replayPly || 0));
                const curMv = ply > 0 ? g.moves[ply - 1] : null;
                const curFen = curMv ? curMv.fen : (g.startFen || "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
                const flipped = Boolean(state.replayFlipped);

                // Header title
                const titleEl = q("rpHeaderTitle");
                if (titleEl) {
                    const wE = g.whiteElo ? ` (${g.whiteElo})` : "";
                    const bE = g.blackElo ? ` (${g.blackElo})` : "";
                    titleEl.textContent = `${g.whiteName || "White"}${wE} vs ${g.blackName || "Black"}${bE}`;
                }
                const subEl = q("rpHeaderSub");
                if (subEl) {
                    const siteShort = (g.site || "").includes("lichess") ? "Lichess" : ((g.site || "").includes("worldchess") ? "World Chess" : ((g.site || "").includes("chess.com") ? "Chess.com" : g.site));
                    subEl.textContent = [siteShort, this.fmtDate(g.startedAt), g.timeControl, g.result].filter(Boolean).join(" · ");
                }

                // Player bars (top / bottom)
                const clksAt = this.getClocksAtPly(g, ply);
                const nextSide = (state.replayPlaying && g.moves[ply]) ? g.moves[ply].side : null;
                const wBar = { name: g.whiteName || "White", elo: g.whiteElo, title: g.whiteTitle, acc: g.analytics?.wAcc, clk: clksAt.wMs, isW: true, clkId: flipped ? "rpClockTop" : "rpClockBot", active: nextSide === "w" };
                const bBar = { name: g.blackName || "Black", elo: g.blackElo, title: g.blackTitle, acc: g.analytics?.bAcc, clk: clksAt.bMs, isW: false, clkId: flipped ? "rpClockBot" : "rpClockTop", active: nextSide === "b" };
                const topP = flipped ? wBar : bBar;
                const botP = flipped ? bBar : wBar;
                const renderBar = (el, p) => {
                    if (!el) return;
                    const clkTxt = typeof p.clk === "number" ? this.fmtReplayClock(p.clk) : "--:--";
                    const accTxt = p.acc != null ? `${p.acc}%` : "";
                    const tTxt = p.title ? `<span class="gh-title-tag">${escapeHtml(p.title)}</span>` : "";
                    el.innerHTML = `
                        <div style="display:flex; align-items:center; gap:6px; min-width:0;">
                            <span class="gh-color-dot" style="background:${p.isW ? "#ffffff" : "#1f2328"}; border:1.5px solid ${p.isW ? "#8b949e" : "#6e7681"};"></span>
                            ${tTxt}
                            <span style="font-weight:700; font-size:12px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(p.name)}</span>
                            ${p.elo ? `<span style="font-size:11px; color:var(--bot-t-sec); font-family:monospace;">(${p.elo})</span>` : ""}
                            ${accTxt ? `<span class="rp-acc-pill">${accTxt}</span>` : ""}
                        </div>
                        <span id="${p.clkId}" class="rp-clock ${p.active ? "active-turn" : ""}">${clkTxt}</span>
                    `;
                };
                renderBar(q("rpPlayerTop"), topP);
                renderBar(q("rpPlayerBot"), botP);

                // Eval bar
                const evFill = q("rpEvalWhite");
                const evScore = q("rpEvalScore");
                const evBarInner = q("rpEvalBarInner");
                if (evBarInner) evBarInner.classList.toggle("sf-eval-flipped", flipped);
                if (evFill && evScore) {
                    let pct = 50, disp = "0.0";
                    const mVal = curMv?.mate;
                    const evVal = curMv?.evalWhite;
                    if (mVal !== null && mVal !== undefined && mVal !== 0) {
                        disp = Math.abs(mVal) >= 999 ? "M0" : ("M" + Math.abs(mVal));
                        pct = mVal > 0 ? 0 : 100;
                    } else if (evVal !== null && evVal !== undefined && !Number.isNaN(evVal)) {
                        disp = Math.abs(evVal) >= 10 ? Math.round(evVal).toString() : evVal.toFixed(1);
                        if (evVal > 0 && disp !== "0.0") disp = "+" + disp;
                        pct = Math.max(5, Math.min(95, 50 - (Math.atan(evVal / 2.5) / (Math.PI / 2) * 50)));
                    }
                    evFill.style.transform = `translate3d(0px,${pct.toFixed(2)}%,0px)`;
                    evScore.textContent = disp;
                    const whiteBig = pct <= 50;
                    evScore.className = "sf-eval-score " + (whiteBig ? "sf-eval-dark" : "sf-eval-light");
                    evScore.style.bottom = whiteBig ? "6px" : "";
                    evScore.style.top = whiteBig ? "" : "6px";
                }

                // Board squares & pieces
                const isVarReplay = Boolean(g.isVariant || (g.startFen && (g.startFen.includes("[") || String(g.startFen).split(" ")[4]?.includes("+"))));
                const boardEl = q("rpBoard");
                if (boardEl) {
                    const b64 = fenToBoard64(curFen) || new Array(64).fill(".");
                    const isDropMv = Boolean(curMv?.uci?.includes("@"));
                    const fromSq = isDropMv ? "" : (curMv?.uci?.slice(0, 2) || "");
                    const toSq = curMv?.uci?.slice(2, 4) || "";
                    const gMeta = curMv?.grade ? (require("visuals/grade-promo-visuals.js").GRADE_META[curMv.grade.code] || curMv.grade) : null;

                    let sqHtml = "";
                    for (let row = 0; row < 8; row++) {
                        for (let col = 0; col < 8; col++) {
                            const r = flipped ? (7 - row) : row;
                            const f = flipped ? (7 - col) : col;
                            const idx = r * 8 + f;
                            const alg = String.fromCharCode(97 + f) + (8 - r);
                            const isLight = (r + f) % 2 === 0;
                            const isLast = (alg === fromSq || alg === toSq);
                            const isTo = (alg === toSq);
                            const ch = b64[idx];
                            const pieceSvg = ch !== "." ? (PIECE_SVGS[ch] || "") : "";
                            const rankCoord = col === 0 ? `<span class="rp-coord-r">${8 - r}</span>` : "";
                            const fileCoord = row === 7 ? `<span class="rp-coord-f">${String.fromCharCode(97 + f)}</span>` : "";
                            const tintHtml = (isTo && gMeta) ? `<div class="rp-sq-tint" style="background:${gMeta.color};"></div>` : "";
                            const badgeHtml = (isTo && gMeta) ? `<div class="rp-sq-badge" style="background:${gMeta.color};">${gradeBadgeInnerHtml(gMeta, 11)}</div>` : "";

                            sqHtml += `<div class="rp-sq ${isLight ? "light" : "dark"}${isLast ? " last" : ""}">${rankCoord}${fileCoord}${tintHtml}${pieceSvg}${badgeHtml}</div>`;
                        }
                    }

                    // Best-move arrow SVG overlay
                    let arrowHtml = "";
                    const bm = state.replayShowBest && curMv?.bestMove && curMv.bestMove.length >= 4 && !curMv.bestMove.includes("@") ? curMv.bestMove : null;
                    if (bm) {
                        const bFrom = bm.slice(0, 2), bTo = bm.slice(2, 4);
                        const getC = (sq) => {
                            const file = sq.charCodeAt(0) - 97, rank = parseInt(sq[1], 10) - 1;
                            return flipped ? { x: (7 - file) * 12.5 + 6.25, y: rank * 12.5 + 6.25 } : { x: file * 12.5 + 6.25, y: (7 - rank) * 12.5 + 6.25 };
                        };
                        const start = getC(bFrom), end = getC(bTo);
                        const df = Math.abs(bTo.charCodeAt(0) - bFrom.charCodeAt(0));
                        const dr = Math.abs(parseInt(bTo[1], 10) - parseInt(bFrom[1], 10));
                        const isKn = (df === 1 && dr === 2) || (df === 2 && dr === 1);
                        const elbow = isKn ? ((Math.abs(end.x - start.x) > Math.abs(end.y - start.y)) ? { x: end.x, y: start.y } : { x: start.x, y: end.y }) : start;
                        const sdx = end.x - elbow.x, sdy = end.y - elbow.y;
                        const slen = Math.hypot(sdx, sdy) || 1;
                        const ux = sdx / slen, uy = sdy / slen;
                        const ex = end.x - ux * 3.5, ey = end.y - uy * 3.5;
                        const px = -uy, py = ux;
                        const col = (bm.slice(0, 4) === curMv.uci.slice(0, 4)) ? "#81b64c" : "#38bdf8";
                        arrowHtml = `<svg class="rp-arrow-svg" viewBox="0 0 100 100"><g opacity="0.82"><circle cx="${start.x}" cy="${start.y}" r="0.85" fill="${col}"/><path d="${buildArrowPathD(start, elbow, ex, ey, isKn)}" fill="none" stroke="${col}" stroke-width="1.7" stroke-linecap="butt" stroke-linejoin="round"/><polygon points="${end.x},${end.y} ${ex + px * 1.65},${ey + py * 1.65} ${ex - px * 1.65},${ey - py * 1.65}" fill="${col}"/></g></svg>`;
                    }
                    boardEl.innerHTML = sqHtml + arrowHtml;
                }

                // Eval Curve SVG + Playhead + Grade Dots
                const curveEl = q("rpEvalCurve");
                if (curveEl) {
                    const n = g.moves.length;
                    const W = 400, H = 54;
                    const xFor = (p) => n > 0 ? (p / n) * W : 0;
                    const yFor = (winW) => {
                        const v = (typeof winW === "number" && !Number.isNaN(winW)) ? winW : 50;
                        return 4 + (1 - Math.max(0, Math.min(100, v)) / 100) * (H - 8);
                    };
                    const pts = [[0, yFor(50)]];
                    let lastKnownW = 50;
                    for (let i = 0; i < n; i++) {
                        const mv = g.moves[i];
                        if (typeof mv.winPctW === "number") lastKnownW = mv.winPctW;
                        pts.push([xFor(i + 1), yFor(lastKnownW)]);
                    }
                    const lineStr = pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
                    const areaStr = `0,${H / 2} ${lineStr} ${W},${H / 2}`;
                    const dots = g.moves.map((mv, i) => {
                        if (!mv.grade?.color) return "";
                        const imp = ["genius", "brilliant", "checkmate", "onlyMove", "great", "interesting", "lucky", "dubious", "inaccuracy", "miss", "missPlus", "mistake", "mouseSlip", "stalemateThrow", "botez", "blunder", "superBlunder", "megaBlunder", "resign"].includes(mv.grade.code);
                        if (!imp && i + 1 !== ply) return "";
                        const cx = xFor(i + 1).toFixed(1);
                        const cy = pts[i + 1][1].toFixed(1);
                        const rad = (i + 1 === ply) ? 3.8 : 2.5;
                        return `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="${mv.grade.color}" stroke="#ffffff" stroke-width="0.7"/>`;
                    }).join("");
                    const phX = xFor(ply).toFixed(1);
                    curveEl.innerHTML = `
                        <rect x="0" y="0" width="${W}" height="${H / 2}" fill="rgba(255,255,255,0.06)"/>
                        <rect x="0" y="${H / 2}" width="${W}" height="${H / 2}" fill="rgba(0,0,0,0.22)"/>
                        <line x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}" stroke="rgba(255,255,255,0.18)" stroke-dasharray="3 3" stroke-width="0.8"/>
                        <polygon points="${areaStr}" fill="rgba(88,166,255,0.22)"/>
                        <polyline points="${lineStr}" fill="none" stroke="#58a6ff" stroke-width="1.6" stroke-linejoin="round"/>
                        ${dots}
                        <line x1="${phX}" y1="0" x2="${phX}" y2="${H}" stroke="#f7c631" stroke-width="1.8"/>
                    `;
                }

                // Scrubber & Callout
                const scrub = q("rpScrubber");
                if (scrub) {
                    scrub.max = g.moves.length;
                    scrub.value = ply;
                }
                const plyLbl = q("rpPlyLbl");
                if (plyLbl) plyLbl.textContent = `${ply} / ${g.moves.length}`;
                const playBtn = q("rpPlayBtn");
                if (playBtn) playBtn.innerHTML = state.replayPlaying ? MUSIC_ICONS.pause : MUSIC_ICONS.play;
                const spdSel = q("rpSpeedSel");
                if (spdSel) spdSel.value = state.replaySpeed || "real";
                const bestBtn = q("rpBestBtn");
                if (bestBtn) bestBtn.classList.toggle("active", Boolean(state.replayShowBest));

                const callout = q("rpMoveCallout");
                if (callout) {
                    const liveHtml = (state.replayPlaying && ply < g.moves.length)
                        ? `<div style="width:100%; display:flex; flex-direction:column; gap:3px; margin-top:2px;">
                               <div style="display:flex; justify-content:space-between; font-size:10.5px; font-family:monospace; color:var(--bot-primary);">
                                   <span id="rpLiveThinkTxt">${t("thinkingDots")}</span>
                               </div>
                               <div class="rp-live-prog-wrap"><div id="rpLiveProgFill" class="rp-live-prog-fill"></div></div>
                           </div>`
                        : "";
                    if (!curMv) {
                        callout.innerHTML = `<div style="width:100%; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;"><span style="color:var(--bot-t-sec);">${t("rpStartPos")} · ${state.replayPlaying ? t("rpPlayingReal") : t("rpPressPlay")}</span></div>${liveHtml}`;
                    } else {
                        const mNumStr = `${curMv.moveNum}${curMv.side === "w" ? "." : "..."} ${curMv.san || curMv.uci}`;
                        const gm = curMv.grade ? (require("visuals/grade-promo-visuals.js").GRADE_META[curMv.grade.code] || curMv.grade) : null;
                        const gLbl = gm ? (t("grade_" + gm.code) || gm.label) : "";
                        const gPill = gm
                            ? `<span class="rp-grade-pill" style="background:${gm.color};">${gradeBadgeInnerHtml(gm, 11)} <span>${escapeHtml(gLbl)}</span></span>`
                            : `<span style="font-size:11px; color:var(--bot-t-sec);">${t("ghUngraded")}</span>`;
                        const thinkStr = typeof curMv.thinkMs === "number" ? `${t("rpThinkLbl")} ${this.fmtMs(curMv.thinkMs)}` : `${t("rpThinkLbl")} --`;
                        const bestStr = curMv.bestMove ? `${t("rpBestLbl")} ${this.safeSan(curMv.prevFen, curMv.bestMove)}` : "";
                        const tagStr = curMv.telemetryTag ? ` · [${curMv.telemetryTag}]` : "";
                        let expHtml = "";
                        if (!isVarReplay && curMv.prevFen && curMv.fen && curMv.uci && (gm || curMv.bestMove || curMv.evalWhite != null || curMv.mate != null)) {
                            const prevMvObj = ply >= 2 ? g.moves[ply - 2] : null;
                            const bSnap = { side: curMv.side, bestMove: curMv.bestMove || null, evalWhite: prevMvObj?.evalWhite ?? "0.20", mate: prevMvObj?.mate ?? null, pv: curMv.bestPv || [] };
                            const aSnap = { evalWhite: curMv.evalWhite, mate: curMv.mate, isCheckmate: curMv.mate === 999 || curMv.mate === -999 || (curMv.san || "").endsWith("#"), pv: curMv.afterPv || [] };
                            const exp = buildMoveExplanation(curMv.prevFen, curMv.fen, curMv.uci, bSnap, aSnap, gm, curMv.grade?.winLoss || 0);
                            if (exp && (exp.why || exp.line)) {
                                expHtml = `<div style="width:100%; font-size:10.5px; color:var(--bot-t); line-height:1.35; border-top:1px solid var(--bot-b); padding-top:4px; margin-top:2px;"><div>${escapeHtml(exp.why)} <span style="color:var(--bot-t-sec); font-family:monospace;">(${escapeHtml(exp.evalShift)})</span></div>${exp.line ? `<div style="color:#58a6ff; font-family:monospace; font-size:10px; margin-top:1px;">${escapeHtml(exp.line)}</div>` : ""}</div>`;
                            }
                        }
                        callout.innerHTML = `
                            <div style="width:100%; display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
                                <div style="display:flex; align-items:center; gap:8px; min-width:0; flex-wrap:wrap;">
                                    <span style="font-family:monospace; font-weight:800; font-size:13px;">${escapeHtml(mNumStr)}</span>
                                    ${gPill}
                                </div>
                                <div style="font-size:11px; color:var(--bot-t-sec); font-family:monospace; white-space:nowrap;">
                                    ${thinkStr}${bestStr ? " · " + escapeHtml(bestStr) : ""}${escapeHtml(tagStr)}
                                </div>
                            </div>
                            ${expHtml}
                            ${liveHtml}
                        `;
                    }
                }

                // Tabs
                const tMoves = q("rpTabMoves"), tAnal = q("rpTabAnalytics");
                const pMoves = q("rpPaneMoves"), pAnal = q("rpPaneAnalytics");
                if (tMoves) tMoves.classList.toggle("active", state.replayTab !== "analytics");
                if (tAnal) tAnal.classList.toggle("active", state.replayTab === "analytics");
                if (pMoves) pMoves.style.display = state.replayTab !== "analytics" ? "flex" : "none";
                if (pAnal) pAnal.style.display = state.replayTab === "analytics" ? "flex" : "none";

                // Moves Table
                const mvListEl = q("rpMoveList");
                if (mvListEl) {
                    let rowsHtml = "";
                    for (let i = 0; i < g.moves.length; i += 2) {
                        const wMv = g.moves[i];
                        const bMv = g.moves[i + 1] || null;
                        const cellHtml = (mv, pIdx) => {
                            if (!mv) return `<div class="rp-mv-cell empty"></div>`;
                            const active = (pIdx === ply);
                            const gm = mv.grade ? (require("visuals/grade-promo-visuals.js").GRADE_META[mv.grade.code] || mv.grade) : null;
                            const badge = gm ? `<span class="rp-mv-badge" style="background:${gm.color};" title="${escapeHtml(gm.label || "")}">${gradeBadgeInnerHtml(gm, 9)}</span>` : "";
                            const tm = typeof mv.thinkMs === "number" ? `<span class="rp-mv-time">${this.fmtMs(mv.thinkMs)}</span>` : "";
                            return `<button type="button" class="rp-mv-cell ${active ? "active" : ""}" data-rply="${pIdx}"><span>${badge}<b>${escapeHtml(mv.san || mv.uci)}</b></span>${tm}</button>`;
                        };
                        rowsHtml += `<div class="rp-mv-row"><span class="rp-mv-num">${wMv.moveNum}.</span>${cellHtml(wMv, i + 1)}${cellHtml(bMv, i + 2)}</div>`;
                    }
                    mvListEl.innerHTML = rowsHtml || `<div style="padding:14px; text-align:center; color:var(--bot-t-sec); font-size:11.5px;">${t("rpNoMoves")}</div>`;
                    mvListEl.querySelectorAll("[data-rply]").forEach(b => {
                        b.onclick = () => { this.stopReplay(); this.goToPly(parseInt(b.dataset.rply, 10)); };
                    });
                    const actCell = mvListEl.querySelector(".rp-mv-cell.active");
                    if (actCell) actCell.scrollIntoView({ block: "nearest" });
                }

                // Analytics Pane
                const analEl = q("rpAnalyticsBody");
                if (analEl) {
                    const a = g.analytics || {};
                    const tally = a.tally || resetGradeTally();
                    const baseOrder = ["genius", "brilliant", "checkmate", "onlyMove", "great", "novelty", "theoryPlus", "book", "best", "lucky", "excellent", "interesting", "good", "dubious", "inaccuracy", "mistake", "miss", "missPlus", "mouseSlip", "stalemateThrow", "botez", "blunder", "superBlunder", "megaBlunder", "resign"];
                    const stdSet = new Set(["brilliant", "great", "best", "excellent", "good", "book", "inaccuracy", "mistake", "miss", "blunder"]);
                    const activeGradeKeys = baseOrder.filter(k => stdSet.has(k) || isCustomGradeOn(k) || (tally.w?.[k] || 0) > 0 || (tally.b?.[k] || 0) > 0);
                    const gradeRows = activeGradeKeys.map(k => {
                        const m = require("visuals/grade-promo-visuals.js").GRADE_META[k];
                        const trLbl = t("grade_" + m.code);
                        const lbl = (trLbl && trLbl !== "grade_" + m.code) ? trLbl : m.label;
                        return `<div style="display:flex; align-items:center; justify-content:space-between; padding:2px 0; font-size:11px;">
                            <span style="font-family:monospace; font-weight:700; min-width:24px; text-align:center;">${tally.w?.[k] || 0}</span>
                            <span style="display:inline-flex; align-items:center; gap:5px; color:${m.color}; font-weight:600;"><span style="display:inline-flex; width:15px; height:15px; border-radius:50%; background:${m.color}; color:#fff; font-size:8px; font-weight:900; align-items:center; justify-content:center;">${gradeBadgeInnerHtml(m, 9)}</span>${escapeHtml(lbl)}</span>
                            <span style="font-family:monospace; font-weight:700; min-width:24px; text-align:center;">${tally.b?.[k] || 0}</span>
                        </div>`;
                    }).join("");
                    const durStr = g.endedAt && g.startedAt ? this.fmtMs(g.endedAt - g.startedAt) : "--";
                    analEl.innerHTML = `
                        <div class="rp-stat-grid">
                            <div class="rp-stat-card">
                                <div style="font-size:10px; color:var(--bot-t-sec); text-transform:uppercase;">${t("white")}</div>
                                <div style="font-size:17px; font-weight:800; color:var(--bot-primary); font-family:monospace;">${a.wAcc != null ? a.wAcc + "%" : "--"}</div>
                                <div style="font-size:10px; color:var(--bot-t-sec);">ACPL: ${a.wAcpl ?? "--"} · ${t("rpAvgLbl")} ${this.fmtMs(a.avgThinkW)}</div>
                            </div>
                            <div class="rp-stat-card">
                                <div style="font-size:10px; color:var(--bot-t-sec); text-transform:uppercase;">${t("black")}</div>
                                <div style="font-size:17px; font-weight:800; color:var(--bot-primary); font-family:monospace;">${a.bAcc != null ? a.bAcc + "%" : "--"}</div>
                                <div style="font-size:10px; color:var(--bot-t-sec);">ACPL: ${a.bAcpl ?? "--"} · ${t("rpAvgLbl")} ${this.fmtMs(a.avgThinkB)}</div>
                            </div>
                        </div>
                        <div class="rp-anal-box">${gradeRows}</div>
                        <div class="rp-anal-box" style="font-size:11px; display:flex; flex-direction:column; gap:4px;">
                            <div><b>${t("rpSiteLbl")}</b> ${escapeHtml(g.site || "--")}</div>
                            <div><b>${t("rpPlayedLbl")}</b> ${this.fmtDate(g.startedAt)} (${t("rpDurLbl")} ${durStr})</div>
                            <div><b>${t("rpPlayingAsLbl")}</b> ${g.playingAs === "b" ? t("black") : t("white")} · <b>${t("rpResultLbl")}</b> ${escapeHtml(g.result || "*")}</div>
                            ${g.termination ? `<div><b>${t("rpTermLbl")}</b> ${escapeHtml(g.termination)}</div>` : ""}
                            ${g.timeControl ? `<div><b>${t("rpTcLbl")}</b> ${escapeHtml(g.timeControl)}</div>` : ""}
                            ${g.opening ? `<div><b>${t("rpOpeningLbl")}</b> ${escapeHtml(g.opening)}</div>` : ""}
                            <div><b>${t("rpMaxThinkLbl")}</b> W ${this.fmtMs(a.maxThinkW)} · B ${this.fmtMs(a.maxThinkB)}</div>
                            ${g.engineSummary ? `<div><b>${t("rpEngineLbl")}</b> ${escapeHtml(g.engineSummary)}</div>` : ""}
                        </div>
                    `;
                }

                // Grade Missing Moves button status
                const btnGrade = q("rpGradeBtn");
                if (btnGrade) {
                    if (isVarReplay) {
                        btnGrade.textContent = `${g.variantLabel || "Variant"} · No SF19 Review`;
                        btnGrade.disabled = true;
                    } else {
                        const ungraded = g.moves.filter(m => !m.grade || (m.evalWhite == null && m.mate == null) || !m.bestMove).length;
                        if (state._replayGradingActive) {
                            const tot = Math.max(1, this._replayGradTotal);
                            btnGrade.textContent = `${t("rpStopGrading")} (${this._replayGradDone}/${tot})`;
                            btnGrade.disabled = false;
                        } else if (ungraded > 0) {
                            btnGrade.textContent = `${t("rpGradeMissing")} (${ungraded})`;
                            btnGrade.disabled = false;
                        } else {
                            btnGrade.textContent = t("rpFullyReviewed");
                            btnGrade.disabled = true;
                        }
                    }
                }
            },

            bindUI() {
                const sh = state.shadow;
                if (!sh) return;
                const g = (id) => sh.getElementById(id);

                if (g("btnHistory")) g("btnHistory").onclick = () => this.openHistoryModal();
                if (g("historyModalClose")) g("historyModalClose").onclick = () => closeModalOv(state.ui.historyModalOv);
                if (g("historyModalOv")) g("historyModalOv").onclick = (e) => { if (e.target === state.ui.historyModalOv) closeModalOv(state.ui.historyModalOv); };

                if (g("ghSearchInp")) g("ghSearchInp").oninput = (e) => { this._filterQuery = e.target.value; this.renderHistoryList(); };
                if (g("ghOutcomeFilter")) g("ghOutcomeFilter").onchange = (e) => { this._filterOutcome = e.target.value; this.renderHistoryList(); };
                if (g("ghSiteFilter")) g("ghSiteFilter").onchange = (e) => { this._filterSite = e.target.value; this.renderHistoryList(); };
                if (g("ghClearAllBtn")) g("ghClearAllBtn").onclick = () => {
                    if (confirm(t("ghConfirmClear"))) {
                        this.clearAll(() => this.renderHistoryList());
                    }
                };
                if (g("ghExportAllBtn")) g("ghExportAllBtn").onclick = () => {
                    const blob = new Blob([JSON.stringify(this._cachedList || [], null, 2)], { type: "application/json" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `chess-game-history-${Date.now()}.json`;
                    a.style.display = "none";
                    (document.body || document.documentElement)?.appendChild(a);
                    a.click();
                    a.remove();
                    setTimeout(() => URL.revokeObjectURL(url), 2500);
                };

                if (g("replayModalClose")) g("replayModalClose").onclick = () => this.closeReplay();
                if (g("replayModalOv")) g("replayModalOv").onclick = (e) => { if (e.target === state.ui.replayModalOv) this.closeReplay(); };
                if (g("rpFirstBtn")) g("rpFirstBtn").onclick = () => { this.stopReplay(); this.goToPly(0); };
                if (g("rpPrevBtn")) g("rpPrevBtn").onclick = () => { this.stopReplay(); this.goToPly(state.replayPly - 1); };
                if (g("rpPlayBtn")) g("rpPlayBtn").onclick = () => this.togglePlay();
                if (g("rpNextBtn")) g("rpNextBtn").onclick = () => { this.stopReplay(); this.goToPly(state.replayPly + 1); };
                if (g("rpLastBtn")) g("rpLastBtn").onclick = () => { if (state.replayGame) { this.stopReplay(); this.goToPly(state.replayGame.moves.length); } };
                if (g("rpFlipBtn")) g("rpFlipBtn").onclick = () => { state.replayFlipped = !state.replayFlipped; this.renderReplay(); };
                if (g("rpBestBtn")) g("rpBestBtn").onclick = () => { state.replayShowBest = !state.replayShowBest; this.renderReplay(); };
                if (g("rpSpeedSel")) g("rpSpeedSel").onchange = (e) => {
                    const nextSpd = e.target.value;
                    state.replaySpeed = nextSpd;
                    if (state.replayPlaying && state.replayGame && state.replayPly < state.replayGame.moves.length) {
                        const prevDur = Math.max(1, state._replayFrameDurMs || 1);
                        const prevEl = Math.max(0, performance.now() - (state._replayFrameStartAt || performance.now()));
                        const frac = Math.min(0.99, prevEl / prevDur);
                        const sc = this.getSpeedConfig(nextSpd);
                        const gameMs = state._replayFrameGameMs || 850;
                        const newWallDur = sc.isFixed ? sc.fixedMs : Math.max(70, Math.round(gameMs / sc.mult));
                        state._replayFrameDurMs = newWallDur;
                        state._replayFrameStartAt = performance.now() - frac * newWallDur;
                    }
                };
                if (g("rpScrubber")) g("rpScrubber").oninput = (e) => {
                    this.stopReplay();
                    this.goToPly(parseInt(e.target.value, 10) || 0);
                };
                const curve = g("rpEvalCurve");
                if (curve) {
                    const jumpFromClientX = (clientX) => {
                        if (!state.replayGame?.moves?.length) return;
                        const r = curve.getBoundingClientRect();
                        const frac = Math.max(0, Math.min(1, (clientX - r.left) / Math.max(1, r.width)));
                        this.stopReplay();
                        this.goToPly(Math.round(frac * state.replayGame.moves.length));
                    };
                    if (this._curveMoveFn) window.removeEventListener("mousemove", this._curveMoveFn, true);
                    if (this._curveUpFn) window.removeEventListener("mouseup", this._curveUpFn, true);
                    let curveDragging = false;
                    curve.onmousedown = (e) => { curveDragging = true; jumpFromClientX(e.clientX); };
                    const onCurveMove = (e) => {
                        if (!curveDragging) return;
                        if (e.buttons === 0) { curveDragging = false; return; }
                        jumpFromClientX(e.clientX);
                    };
                    const onCurveUp = () => { curveDragging = false; };
                    onCurveMove._sfOwn = true;
                    onCurveUp._sfOwn = true;
                    this._curveMoveFn = onCurveMove;
                    this._curveUpFn = onCurveUp;
                    window.addEventListener("mousemove", onCurveMove, true);
                    window.addEventListener("mouseup", onCurveUp, true);
                }
                if (g("rpTabMoves")) g("rpTabMoves").onclick = () => { state.replayTab = "moves"; this.renderReplay(); triggerTransientAnim(g("rpPaneMoves"), "sf-tab-enter", 280); };
                if (g("rpTabAnalytics")) g("rpTabAnalytics").onclick = () => { state.replayTab = "analytics"; this.renderReplay(); triggerTransientAnim(g("rpPaneAnalytics"), "sf-tab-enter", 280); };
                if (g("rpGradeBtn")) g("rpGradeBtn").onclick = () => this.startReplayGrading();
                if (g("rpCopyPgnBtn")) g("rpCopyPgnBtn").onclick = () => {
                    if (!state.replayGame) return;
                    const pgn = state.replayGame.pgn || this.buildPgn(state.replayGame);
                    try { navigator.clipboard?.writeText(pgn); } catch (_) {}
                    const b = g("rpCopyPgnBtn");
                    if (b) { b.textContent = t("rpCopied"); setTimeout(() => { b.textContent = t("rpCopyPgn"); }, 1200); }
                };
                if (g("rpExportJsonBtn")) g("rpExportJsonBtn").onclick = () => {
                    if (!state.replayGame) return;
                    const blob = new Blob([JSON.stringify(state.replayGame, null, 2)], { type: "application/json" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `game-${state.replayGame.gameId || state.replayGame.id}.json`;
                    a.style.display = "none";
                    (document.body || document.documentElement)?.appendChild(a);
                    a.click();
                    a.remove();
                    setTimeout(() => URL.revokeObjectURL(url), 2500);
                };
            }
        };

        Object.assign(exports, {
            PIECE_SVGS,
            GameHistory
        });
    });

    // --- module: features/move-audio.js ---
    __BC.define("features/move-audio.js", function (module, exports, require) {
        const { state, settings } = require("core/state.js");
        const { _pageWin, isPuzzlePage } = require("core/config.js");
        const { ChessMini } = require("chess/chess-mini.js");

        const PIECE_WORDS = {
            K: "King",
            Q: "Queen",
            R: "Rook",
            B: "Bishop",
            N: "Knight",
            P: "Pawn"
        };

        const _NATURAL_VOICE_RES = [
            /google\s+us\s+english/i,
            /microsoft\s+(?:aria|jenny|guy|davis|andrew|ava|emma|brian)\s+(?:online\s+)?(?:\(natural\)|natural|neural)/i,
            /\b(natural|neural|enhanced|premium)\b/i,
            /\b(samantha|daniel|karen|moira|tessa|serena|oliver|allison|ava|nicky)\b/i,
            /google\s+uk\s+english/i,
            /microsoft\s+(?:sonia|ryan|libby|zira|mark|david)/i
        ];

        function stripVariantFen(rawFen) {
            if (!rawFen || typeof rawFen !== "string") return "";
            const s = rawFen.trim().replace(/\[[^\]]*\]/, "");
            const parts = s.split(/\s+/);
            if (parts.length >= 7 && parts[4]?.includes("+")) parts.splice(4, 1);
            return parts.slice(0, 6).join(" ");
        }

        function formatSqForSpeech(sq) {
            if (!sq || typeof sq !== "string" || sq.length < 2) return String(sq || "");
            const file = sq[0].toUpperCase();
            const rank = sq[1];
            return /^[A-H]$/.test(file) && /^[1-8]$/.test(rank) ? `${file} ${rank}` : sq.toUpperCase();
        }

        const MoveAudio = {
            _lastBestKey: "",
            _lastPlayedKey: "",
            _cachedVoice: null,
            _voiceHooked: false,
            _speakSeq: 0,
            _speakTimer: 0,

            getSynth() {
                try {
                    return _pageWin.speechSynthesis || (typeof window !== "undefined" ? window.speechSynthesis : null) || null;
                } catch (_) {
                    return null;
                }
            },

            getUtteranceCtor() {
                try {
                    return _pageWin.SpeechSynthesisUtterance || (typeof window !== "undefined" ? window.SpeechSynthesisUtterance : null) || null;
                } catch (_) {
                    return null;
                }
            },

            getBestVoice(synth = null) {
                const s = synth || this.getSynth();
                if (!s || typeof s.getVoices !== "function") return null;
                if (this._cachedVoice) return this._cachedVoice;
                let voices = [];
                try { voices = s.getVoices() || []; } catch (_) { voices = []; }
                if (!voices.length) return null;
                if (!this._voiceHooked && typeof s.addEventListener === "function") {
                    this._voiceHooked = true;
                    try { s.addEventListener("voiceschanged", () => { this._cachedVoice = null; }); } catch (_) {}
                }
                const enVoices = voices.filter((v) => v && /^en(?:-|_|$)/i.test(String(v.lang || "")));
                const pool = enVoices.length ? enVoices : voices;
                let best = null, bestScore = -1;
                for (const v of pool) {
                    const name = String(v.name || "");
                    const lang = String(v.lang || "");
                    let score = /^en-us$/i.test(lang) ? 30 : (/^en-gb$/i.test(lang) ? 24 : (/^en/i.test(lang) ? 16 : 0));
                    if (v.localService === false) score += 8;
                    if (v.default) score += 4;
                    for (let i = 0; i < _NATURAL_VOICE_RES.length; i++) {
                        if (_NATURAL_VOICE_RES[i].test(name)) { score += (100 - i * 12); break; }
                    }
                    if (/espeak|festival|compact/i.test(name)) score -= 40;
                    if (score > bestScore) { bestScore = score; best = v; }
                }
                if (best) this._cachedVoice = best;
                return best;
            },

            prime() {
                const synth = this.getSynth();
                if (!synth) return;
                try {
                    if (synth.paused) synth.resume();
                    this.getBestVoice(synth);
                } catch (_) {}
            },

            formatUciSemantic(uci, fen = "") {
                if (!uci || typeof uci !== "string" || uci.length < 4) return "";
                if (/^[pnbrq]@[a-h][1-8]$/i.test(uci)) {
                    const pWord = (PIECE_WORDS[uci[0].toUpperCase()] || "piece").toLowerCase();
                    return `Drop your ${pWord} onto ${formatSqForSpeech(uci.slice(2, 4))}`;
                }
                if (!fen) return "";
                try {
                    const cm = new ChessMini(stripVariantFen(fen));
                    const board = cm.b;
                    if (!Array.isArray(board) || board.length !== 64) return "";
                    const fromSq = uci.slice(0, 2).toLowerCase();
                    const toSq = uci.slice(2, 4).toLowerCase();
                    const ff = fromSq.charCodeAt(0) - 97;
                    const fr = 8 - parseInt(fromSq[1], 10);
                    const tf = toSq.charCodeAt(0) - 97;
                    const tr = 8 - parseInt(toSq[1], 10);
                    const fIdx = fr * 8 + ff;
                    const tIdx = tr * 8 + tf;
                    if (fIdx < 0 || fIdx > 63 || tIdx < 0 || tIdx > 63) return "";
                    const rawPiece = board[fIdx];
                    if (!rawPiece || rawPiece === ".") return "";
                    const isWhiteMover = rawPiece === rawPiece.toUpperCase();
                    const pChar = rawPiece.toLowerCase();
                    const capRaw = board[tIdx];
                    const isEP = (pChar === "p" && ff !== tf && capRaw === ".");
                    const isCapture = capRaw !== "." || isEP;
                    const nameMap = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
                    const pieceName = nameMap[pChar] || "piece";
                    const capName = isEP ? "pawn" : (nameMap[String(capRaw || "").toLowerCase()] || "piece");

                    const myIsBlack = state.playingAs === 2;
                    const actor = isWhiteMover === !myIsBlack ? "Your" : "Opponent's";

                    // Relative to viewer's bottom-up board orientation
                    const dfView = myIsBlack ? (ff - tf) : (tf - ff);
                    const drView = myIsBlack ? (tr - fr) : (fr - tr);
                    const dirs = [];
                    if (drView > 0) dirs.push(`forward ${drView}`);
                    else if (drView < 0) dirs.push(`back ${Math.abs(drView)}`);
                    if (dfView > 0) dirs.push(`right ${dfView}`);
                    else if (dfView < 0) dirs.push(`left ${Math.abs(dfView)}`);
                    const dirPhrase = dirs.length ? `, ${dirs.join(", ")}` : "";

                    const san = cm.uciToSAN(uci) || "";
                    let suffix = "";
                    if (san.endsWith("#")) suffix = ", checkmate";
                    else if (san.endsWith("+")) suffix = ", check";

                    if (pChar === "k" && Math.abs(tf - ff) === 2) {
                        const side = tf > ff ? "kingside" : "queenside";
                        return `${actor} king castles ${side}${suffix}`;
                    }

                    const promoPart = uci.length > 4
                        ? `, promoting to ${(PIECE_WORDS[uci[4].toUpperCase()] || uci[4].toUpperCase()).toLowerCase()}`
                        : "";
                    const pieceLabel = pChar === "p" ? `${actor} ${fromSq[0].toUpperCase()} pawn` : `${actor} ${pieceName}`;
                    const toSpeech = formatSqForSpeech(toSq);

                    if (isEP) return `${pieceLabel} takes en passant on ${toSpeech}${dirPhrase}${suffix}`;
                    if (isCapture) return `${pieceLabel} takes the ${capName} on ${toSpeech}${dirPhrase}${promoPart}${suffix}`;
                    return `${pieceLabel} to ${toSpeech}${dirPhrase}${promoPart}${suffix}`;
                } catch (_) {
                    return "";
                }
            },

            formatUciForSpeech(uci, fen = "") {
                if (!uci || typeof uci !== "string" || uci.length < 4) return "";
                if ((settings.moveAudioStyle || "standard") === "semantic") {
                    const sem = this.formatUciSemantic(uci, fen);
                    if (sem) return sem;
                }
                if (/^[pnbrq]@[a-h][1-8]$/i.test(uci)) {
                    const pWord = (PIECE_WORDS[uci[0].toUpperCase()] || "piece").toLowerCase();
                    return `Drop ${pWord} on ${formatSqForSpeech(uci.slice(2, 4))}`;
                }
                let san = "";
                if (fen) {
                    try {
                        const cm = new ChessMini(stripVariantFen(fen));
                        san = cm.uciToSAN(uci) || "";
                    } catch (_) {}
                }
                if (!san || san === uci) {
                    const base = `${formatSqForSpeech(uci.slice(0, 2))} to ${formatSqForSpeech(uci.slice(2, 4))}`;
                    if (uci.length > 4) {
                        const pWord = (PIECE_WORDS[uci[4].toUpperCase()] || uci[4].toUpperCase()).toLowerCase();
                        return `${base}, promotes to ${pWord}`;
                    }
                    return base;
                }
                return this.formatSanForSpeech(san);
            },

            formatSanForSpeech(rawSan) {
                if (!rawSan || typeof rawSan !== "string") return "";
                let s = rawSan.trim().replace(/[!?]+$/g, "");
                let suffix = "";
                if (s.endsWith("#")) {
                    suffix = ", checkmate";
                    s = s.slice(0, -1);
                } else if (s.endsWith("+")) {
                    suffix = ", check";
                    s = s.slice(0, -1);
                }
                if (/^(O-O-O|0-0-0)$/i.test(s)) return "Castles queenside" + suffix;
                if (/^(O-O|0-0)$/i.test(s)) return "Castles kingside" + suffix;

                let promo = "";
                const pm = s.match(/=([QRBN])$/i);
                if (pm) {
                    promo = `, promotes to ${(PIECE_WORDS[pm[1].toUpperCase()] || pm[1]).toLowerCase()}`;
                    s = s.slice(0, -2);
                }

                const dropM = s.match(/^([PNBRQ])@([a-h][1-8])$/i);
                if (dropM) {
                    const pWord = (PIECE_WORDS[dropM[1].toUpperCase()] || "piece").toLowerCase();
                    return `Drop ${pWord} on ${formatSqForSpeech(dropM[2])}${suffix}`;
                }

                const pmMatch = s.match(/^([KQRBN])([a-h]?[1-8]?)(x?)([a-h][1-8])$/);
                if (pmMatch) {
                    const [, piece, disambig, cap, dest] = pmMatch;
                    const pWord = PIECE_WORDS[piece];
                    const disPart = disambig ? ` ${disambig.toUpperCase()}` : "";
                    const actPart = cap ? " takes " : " to ";
                    return `${pWord}${disPart}${actPart}${formatSqForSpeech(dest)}${promo}${suffix}`.replace(/\s+/g, " ").trim();
                }

                const pawnCapM = s.match(/^([a-h])x([a-h][1-8])$/);
                if (pawnCapM) return `${pawnCapM[1].toUpperCase()} pawn takes ${formatSqForSpeech(pawnCapM[2])}${promo}${suffix}`;

                const pawnPushM = s.match(/^([a-h][1-8])$/);
                if (pawnPushM) return `${formatSqForSpeech(pawnPushM[1])}${promo}${suffix}`;

                s = s.replace(/x/g, " takes ").replace(/\s+/g, " ").trim();
                return s + promo + suffix;
            },

            speak(text, opts = {}) {
                if (!text) return false;
                const synth = this.getSynth();
                const Utt = this.getUtteranceCtor();
                if (!synth || !Utt) return false;
                const mySeq = ++this._speakSeq;
                if (this._speakTimer) { clearTimeout(this._speakTimer); this._speakTimer = 0; }
                const emit = () => {
                    if (mySeq !== this._speakSeq) return;
                    try {
                        if (synth.paused) synth.resume();
                        const u = new Utt(String(text));
                        u.lang = "en-US";
                        const voice = this.getBestVoice(synth);
                        if (voice) {
                            u.voice = voice;
                            if (voice.lang) u.lang = voice.lang;
                        }
                        u.pitch = 1.0;
                        const rate = Number(settings.moveAudioRate);
                        u.rate = Number.isFinite(rate) ? Math.max(0.7, Math.min(1.6, rate)) : 1.0;
                        const vol = Number(settings.moveAudioVolume);
                        u.volume = Number.isFinite(vol) ? Math.max(0.1, Math.min(1.0, vol)) : 0.9;
                        synth.speak(u);
                    } catch (_) {}
                };
                try {
                    const busy = Boolean(synth.speaking || synth.pending);
                    if (opts.cancel !== false) {
                        synth.cancel();
                        // Chromium drops or clips utterances spoken synchronously right after cancel().
                        if (busy && typeof setTimeout === "function") {
                            this._speakTimer = setTimeout(() => { this._speakTimer = 0; emit(); }, 35);
                            return true;
                        }
                    }
                    emit();
                    return true;
                } catch (_) {
                    return false;
                }
            },

            speakBest(uci, fen) {
                if (!settings.moveAudio) return;
                const mode = settings.moveAudioMode || "best";
                if (mode !== "best" && mode !== "both") return;
                const key = `${fen || ""}|${uci || ""}`;
                if (!uci || key === this._lastBestKey) return;
                this._lastBestKey = key;
                const phrase = this.formatUciForSpeech(uci, fen);
                if (phrase) this.speak(phrase, { cancel: true });
            },

            speakPlayed(prevFen, uci) {
                if (!settings.moveAudio || isPuzzlePage()) return;
                const mode = settings.moveAudioMode || "best";
                if (mode !== "played" && mode !== "both") return;
                const key = `${prevFen || ""}|${uci || ""}`;
                if (!uci || key === this._lastPlayedKey) return;
                this._lastPlayedKey = key;
                const phrase = this.formatUciForSpeech(uci, prevFen);
                if (phrase) this.speak(phrase, { cancel: mode !== "both" });
            },

            test() {
                if ((settings.moveAudioStyle || "standard") === "semantic") {
                    this.speak("Your knight takes the pawn on F 3, forward 2, left 1, check");
                } else {
                    this.speak("Knight takes F 3, check");
                }
            },

            resetKeys() {
                this._lastBestKey = "";
                this._lastPlayedKey = "";
            },

            stop() {
                this._speakSeq++;
                if (this._speakTimer) { clearTimeout(this._speakTimer); this._speakTimer = 0; }
                const synth = this.getSynth();
                try { synth?.cancel?.(); } catch (_) {}
            }
        };

        Object.assign(exports, { MoveAudio });
    });

})();
