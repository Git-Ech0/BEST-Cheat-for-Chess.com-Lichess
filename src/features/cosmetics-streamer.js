const { state, settings } = require("../core/state.js");
const { isCgSite, isPuzzlePage } = require("../core/config.js");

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
    const active = !isPuzzlePage() && Boolean(settings.streamerMode) && stylePref !== "off";
    const key = active ? stylePref : "off";
    if (state._lastStreamerKey === key && (key === "off" || document.getElementById(id))) return;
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
    const css = `
        #board-layout-player-top [data-user-block-part="username"],
        #board-layout-player-bottom [data-user-block-part="username"],
        #board-layout-player-top [data-user-block-part="rating"],
        #board-layout-player-bottom [data-user-block-part="rating"],
        #board-layout-player-top [data-user-block-part="flag"],
        #board-layout-player-bottom [data-user-block-part="flag"],
        #board-layout-player-top [data-user-block-part="title"],
        #board-layout-player-bottom [data-user-block-part="title"],
        #board-layout-player-top .player-row-avatar,
        #board-layout-player-bottom .player-row-avatar,
        #board-layout-player-top .cc-avatar-component,
        #board-layout-player-bottom .cc-avatar-component,
        [data-test-element="user-tagline-username"],
        .cc-user-username-component,
        .cc-user-rating-white,
        .cc-user-rating-black,
        .cc-country-flag-component,
        .cc-user-title-component,
        .user-tagline-component .user-username-component,
        .user-tagline-rating,
        .user-rating,
        .user-avatar-component,
        .game-over-modal-title-component span,
        .nav-user-popover,
        .sidebar-user-profile,
        a[data-user-activity-key="profile"],
        a[data-user-activity-key="profile"] .cc-avatar-component,
        a[data-user-activity-key="profile"] .sidebar-link-text,
        .sidebar-link[href*="/member/"],
        .sidebar-link[href*="/member/"] .cc-avatar-component,
        .sidebar-link[href*="/member/"] .sidebar-link-text,
        .round__app .ruser-top name,
        .round__app .ruser-bottom name,
        .round__app .ruser-top a,
        .round__app .ruser-bottom a,
        .round__app .ruser rating,
        .round__app .ruser .utitle,
        .round__app .ruser .uflair,
        .game__meta__players .user-link,
        .game__meta__players rating,
        .game__meta__players .uflair,
        #user_tag,
        .crosstable .user-link,
        .mchat__messages .user-link {
            ${effectCss}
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
}

function applyCosmetics() {
    const title = (settings.streamerMode || isPuzzlePage()) ? "off" : (settings.fakeTitle || "off");
    const badge = (settings.streamerMode || isPuzzlePage()) ? "off" : (settings.fakeMembership || "off");
    if (title === "off" && badge === "off") {
        if (state._cosmeticsActive) {
            clearCosmetics();
            state._cosmeticsActive = false;
        }
        state._lastCosmeticKey = "";
        return;
    }
    const cKey = `${title}|${badge}`;
    const now = performance.now();
    if (state._lastCosmeticKey === cKey && state._lastCosmeticsAt && (now - state._lastCosmeticsAt) < 600) return;

    state._lastCosmeticKey = cKey;
    state._lastCosmeticsAt = now;
    state._cosmeticsActive = true;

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
    isUiTargetHidden,
    isStreamerHideOverlays,
    isOverlayHidden,
    applyStreamerMode,
    clearCosmetics,
    applyCosmetics
});
