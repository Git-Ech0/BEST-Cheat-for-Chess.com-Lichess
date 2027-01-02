const { getEngineById } = require("../engines/registry.js");
const { state, settings } = require("../core/state.js");
const { sfDbg, isCgSite, isMobileDevice, isPuzzlePage, isLichessTrainingPage, isPzStopRatingReached, isSupportedScriptPage, getActiveDepth, isAutoRunOn, isAutoMoveOn, isSimMouseOn, isSilentOn, getActiveGame, isFairyVariantContext } = require("../core/config.js");
const { getSiteKey, gmSave, saveSetting } = require("../core/storage.js");
const { getRawBoardFEN, sanitizeFEN } = require("../chess/board-fen.js");
const { _cgCache, syncCgState } = require("../chess/chessground-adapter.js");
const { isOverlayHidden, applyStreamerMode, applyCosmetics } = require("../features/cosmetics-streamer.js");
const { MouseMods } = require("../features/studio-mods.js");
const { MusicPlayer } = require("../features/music-player.js");
const { GameHistory } = require("../features/game-history.js");
const { MoveAudio } = require("../features/move-audio.js");
const { OpeningBook } = require("../chess/openings-book.js");
const { Visuals, isActiveGameInProgress } = require("../visuals/visual-manager.js");
const { SimCursor } = require("../visuals/sim-cursor.js");
const { isMaiaLocalActive, PromoVisual } = require("../visuals/grade-promo-visuals.js");
const { DefenseVisual } = require("../visuals/tactical-overlays.js");
const { PV, MultiBest } = require("../visuals/pv-multibest.js");
const { EvalBar } = require("../visuals/eval-bar.js");
const { sendEngineInitCommands } = require("../engines/engine-core.js");
const { destroyGraderEngine, initGraderEngine, enqueueGraderFen } = require("../engines/grader.js");
const { loadLocalEngine, cancelLocalDownload } = require("../engines/loader.js");
const { getAutoSkillBounds, getAutoSkillRange, getLatestEvalForYou, computeAutoSkillElo, computeGoalRatingAutoSkillPreset, AUTO_SKILL_TC_PRESETS, getAutoSkillTcPresetById, resolveAutoSkillTcSelection, getSkillReductionProfile, getHumanTimeScale } = require("../analysis/human-gradient.js");
const { analyze, updateCalculatedDelay, isUserTurn, triggerAutoMove, getActiveModelTitle, formatMoveResult, formatLiveResult } = require("../analysis/dispatch.js");
const { cancelHoverMove, tryPremoveMove } = require("../automation/hover-premove.js");
const { cancelOppTurnPrecompute } = require("../automation/precompute.js");
const { updateAutoQueueProgressUI, stopAutoQueueLimitReached, checkAutoQueue, toggleAutoQueue, resetSettings } = require("../automation/auto-queue.js");
const { getCcDomMoveInfo } = require("../automation/game-transitions.js");
const { syncColor, triggerTransientAnim, openModalOv, closeModalOv, applyMenuPosition, updateLocalSettingsUI } = require("./theme.js");
const { scheduleEnforceBounds, updateUI } = require("./update-ui.js");
const { t, renderLangList } = require("../i18n/index.js");
const { bindUnifiedDrag, bindSettingControl: bind } = require("./bind-helpers");
const { checkPerfPresetDeviation } = require("./bind-local-modal");

function bindMainControls(shadow) {
    // MODE SWITCHER
    const setMode = (m) => {
        if (m !== "local") m = "cloud";
        saveSetting("engineMode", m);
        state.ui.segCloud.classList.toggle("active", m === "cloud");
        state.ui.segLocal.classList.toggle("active", m === "local");
        state.isThinking = false;
        state.lastSanitizedBoardFEN = "";
        if (m === "local") {
            if (state.currentCloudRequest) {
                try { state.currentCloudRequest.abort(); } catch(_) {}
                state.currentCloudRequest = null;
            }
            if (!state.localEngine && !state.engineLoadingInProgress) loadLocalEngine();
        } else {
            if (state.engineLoadingInProgress || state.engineStatus === "loading") {
                cancelLocalDownload();
                state.pendingFen = null;
                state.pendingDepth = null;
                state.lastSanitizedBoardFEN = "";
            }
            if (state.isLocalSearching && state.localEngine) {
                try { state.localEngine.postMessage("stop"); } catch(_) {}
                state.isLocalSearching = false;
            }
            if (state.currentCloudRequest) {
                try { state.currentCloudRequest.abort(); } catch(_) {}
                state.currentCloudRequest = null;
            }
            if (settings.openingBook) OpeningBook.ensureLoaded();
            if (!isPuzzlePage() && isSupportedScriptPage() && settings.moveGrading && !state.graderEngine && !state.graderLoading) initGraderEngine();
        }
        if (typeof state._renderAutoSkillSlider === "function") state._renderAutoSkillSlider(true);
        updateUI();
    };
    state.ui.segCloud.onclick = () => setMode("cloud");
    state.ui.segLocal.onclick = () => setMode("local");

    state.ui.selMenuPos.value = settings.menuPosition;
    state.ui.btnAnalyze.onclick = () => {
        sfDbg("BTN_ANALYZE_CLICK", {
            isThinking: state.isThinking,
            best: state.currentBestMove,
            playInFlight: state._playMoveInFlight,
            userTurn: isUserTurn(getActiveGame()),
            autoMove: isAutoMoveOn(),
            autoRun: isAutoRunOn(),
            fen: state.lastSeenFEN
        });
        state._blunderGuardPausedFen = "";
        if (state._autoMoveTimerId) { clearTimeout(state._autoMoveTimerId); state._autoMoveTimerId = null; }
        if (isCgSite()) {
            syncCgState();
            state.isBrowsingHistory = (_cgCache.viewedPly < _cgCache.latestPly);
        } else if (!isPuzzlePage() && typeof getCcDomMoveInfo === "function") {
            const ccB = getCcDomMoveInfo().domBrowsing;
            if (ccB === false) state.isBrowsingHistory = false;
        }
        state.isThinking = false;
        state._pzMoveLockUntil = 0;
        state._pzAttemptedMove = null;
        state._attemptedStartPosMove = false;
        state._playMoveInFlight = 0;
        state._premoveGraceUntil = 0;
        state._turnIdleSince = 0;
        state._hoverDropScheduled = false;
        state._hoverDropScheduledAt = 0;
        SimCursor._moveGen = (SimCursor._moveGen || 0) + 1;
        SimCursor.abortMarkings();
        SimCursor.abortAttempt();
        cancelHoverMove();
        SimCursor.active = false;
        SimCursor.setDragging(false);
        state.currentBestMove = null;
        state.lastSanitizedBoardFEN = "";
        state._varUnsupportedClearedKey = "";
        const forcedFen = sanitizeFEN(getRawBoardFEN()) || "";
        state._manualAnalyzeFen = forcedFen;
        state._pendingManualAnalyze = Boolean(forcedFen);
        if (!forcedFen) {
            state.lastMoveResult = formatMoveResult(getActiveModelTitle(), "No FEN", "--");
            state.lastLiveResult = formatLiveResult("!", { text: "No Board FEN", color: "#f85149" }, "", "Could not read board position.");
            updateUI();
            return;
        }
        if ((settings.engineMode === "local" || isFairyVariantContext(getActiveGame())) && !state.localEngine && !state.engineLoadingInProgress) {
            loadLocalEngine(true);
        }
        analyze(getActiveDepth(), forcedFen, true);
    };

    state.ui.btnReset.onclick = resetSettings;
    state.ui.btnVisuals.onclick = () => openModalOv(state.ui.modalOv, () => syncColor());
    state.ui.modalClose.onclick = () => closeModalOv(state.ui.modalOv);
    if (state.ui.btnLang) {
        state.ui.btnLang.onclick = () => openModalOv(state.ui.langModalOv, () => renderLangList());
    }
    if (state.ui.btnDiscord) {
        state.ui.btnDiscord.onclick = () => {
            window.open("https://discord.gg/Er5uRRpjmq", "_blank", "noopener,noreferrer");
        };
    }
    if (state.ui.discordToastClose) {
        state.ui.discordToastClose.onclick = () => {
            const toast = state.ui?.discordToast;
            if (!toast) return;
            toast.classList.remove("visible");
            clearTimeout(toast._hideTimer);
            toast._hideTimer = setTimeout(() => {
                if (!toast.classList.contains("visible")) toast.style.display = "none";
            }, 380);
        };
    }
    if (state.ui.langModalClose) state.ui.langModalClose.onclick = () => closeModalOv(state.ui.langModalOv);
    if (state.ui.langModalOv) state.ui.langModalOv.onclick = (e) => { if (e.target === state.ui.langModalOv) closeModalOv(state.ui.langModalOv); };
    MusicPlayer.bindUI();
    GameHistory.bindUI();


    const toggleMin = () => {
        const panel = state.ui.panel;
        const isCollapsing = !panel.classList.contains("minified");

        // Capture expanded dimensions before the compact CSS becomes active.
        // This also settles any in-progress resize before the mode transition.
        if (isCollapsing && typeof state._capturePanelDimensionsForCollapse === "function") {
            state._capturePanelDimensionsForCollapse();
        }

        const isMiniNow = panel.classList.toggle("minified");
        const sKey = getSiteKey();
        gmSave(`bot_${sKey}_isMini`, isMiniNow);
        panel.classList.remove("sf-startup-anim", "sf-panel-expand", "sf-hud-pop", "sf-preview-pop");
        if (!isMiniNow) {
            if (typeof state._restorePanelDimensions === "function") state._restorePanelDimensions();
            else applyMenuPosition();
            triggerTransientAnim(panel, "sf-panel-expand", 360, true);
        } else {
            applyMenuPosition();
            triggerTransientAnim(panel, "sf-hud-pop", 320, true);
        }
    };
    state.ui.minBtn.onclick = (e) => { e.stopPropagation(); toggleMin(); };

    const getDragBounds = () => {
        const vv = window.visualViewport;
        const vvScale = Number(vv?.scale);
        const isPinch = Number.isFinite(vvScale) && Math.abs(vvScale - 1) > 0.05;
        const docEl = document.documentElement;
        const vw = isPinch ? (docEl?.clientWidth || window.innerWidth) : (vv?.width || docEl?.clientWidth || window.innerWidth);
        const vh = isPinch ? (docEl?.clientHeight || window.innerHeight) : (vv?.height || docEl?.clientHeight || window.innerHeight);
        const margin = Math.min(8, Math.max(0, Math.min(vw, vh) / 2));
        return { vw, vh, margin };
    };

    if (state.ui.miniHud) {
        let hudStartPt = null, hudOffset = null, hudMoved = false, hudLastPos = null;
        bindUnifiedDrag(state.ui.miniHud,
            (e, pt) => {
                if (state._panelResizeActive) return false;
                state.ui.panel.classList.remove("sf-startup-anim", "sf-panel-expand", "sf-hud-pop", "sf-preview-pop");
                state.ui.panel.style.transform = "none";
                const r = state.ui.panel.getBoundingClientRect();
                hudStartPt = pt;
                hudOffset = { x: pt.x - r.left, y: pt.y - r.top };
                hudMoved = false;
                hudLastPos = null;
            },
            (mv, pt) => {
                if (!hudMoved && Math.hypot(pt.x - hudStartPt.x, pt.y - hudStartPt.y) > 4) {
                    hudMoved = true;
                    if (settings.menuPosition !== "custom") { saveSetting("menuPosition", "custom"); state.ui.selMenuPos.value = "custom"; }
                }
                if (!hudMoved) return;
                const { vw, vh, margin } = getDragBounds();
                const r = state.ui.panel.getBoundingClientRect();
                const x = Math.round(Math.max(margin, Math.min(pt.x - hudOffset.x, vw - (r.width || state.ui.panel.offsetWidth) - margin)));
                const y = Math.round(Math.max(margin, Math.min(pt.y - hudOffset.y, vh - (r.height || state.ui.panel.offsetHeight) - margin)));
                state.ui.panel.style.left = x + "px"; state.ui.panel.style.top = y + "px";
                state.ui.panel.style.right = "auto"; state.ui.panel.style.bottom = "auto";
                hudLastPos = { x, y };
            },
            () => {
                if (!hudMoved) { toggleMin(); return; }
                if (hudLastPos) {
                    const sKey = getSiteKey();
                    gmSave(`bot_${sKey}_pX`, hudLastPos.x);
                    gmSave(`bot_${sKey}_pY`, hudLastPos.y);
                }
            }
        );
    }

    state.ui.selMenuPos.onchange = (e) => { saveSetting("menuPosition", e.target.value); applyMenuPosition(); };

    let hdrStartPt = null, hdrOffset = null, hdrMoved = false, hdrLastPos = null;
    bindUnifiedDrag(state.ui.header,
        (e, pt) => {
            if (state._panelResizeActive) return false;
            if (e.target?.closest?.("button, #minBtn, .sf-panel-resize-handle")) return false;
            if (state.ui.panel.classList.contains("minified")) return false;
            state.ui.panel.classList.remove("sf-startup-anim", "sf-panel-expand", "sf-hud-pop", "sf-preview-pop");
            state.ui.panel.style.transform = "none";
            const r = state.ui.panel.getBoundingClientRect();
            hdrStartPt = pt;
            hdrOffset = { x: pt.x - r.left, y: pt.y - r.top };
            hdrMoved = false;
            hdrLastPos = null;
        },
        (mv, pt) => {
            if (!hdrMoved && Math.hypot(pt.x - hdrStartPt.x, pt.y - hdrStartPt.y) > 4) {
                hdrMoved = true;
                if (settings.menuPosition !== "custom") { saveSetting("menuPosition", "custom"); state.ui.selMenuPos.value = "custom"; }
            }
            if (!hdrMoved) return;
            const { vw, vh, margin } = getDragBounds();
            const r = state.ui.panel.getBoundingClientRect();
            const x = Math.round(Math.max(margin, Math.min(pt.x - hdrOffset.x, vw - (r.width || state.ui.panel.offsetWidth) - margin)));
            const y = Math.round(Math.max(margin, Math.min(pt.y - hdrOffset.y, vh - (r.height || state.ui.panel.offsetHeight) - margin)));
            state.ui.panel.style.left = x + "px"; state.ui.panel.style.top = y + "px";
            state.ui.panel.style.right = "auto"; state.ui.panel.style.bottom = "auto";
            hdrLastPos = { x, y };
        },
        () => {
            if (hdrMoved && hdrLastPos) {
                const sKey = getSiteKey();
                gmSave(`bot_${sKey}_pX`, hdrLastPos.x);
                gmSave(`bot_${sKey}_pY`, hdrLastPos.y);
            }
        }
    );

    if (typeof state._destroyPanelControlsRo === "function") state._destroyPanelControlsRo();
    if (typeof ResizeObserver === "function") {
        const panelControlsRo = new ResizeObserver((entries) => {
            if (state._panelResizeActive || state._uiDragging) return;
            if (state._lastPanelResizeEndAt && (performance.now() - state._lastPanelResizeEndAt) < 600) return;
            const p = state.ui?.panel;
            if (!p || p.classList.contains("minified") || ["sf-startup-anim", "sf-panel-expand", "sf-hud-pop", "sf-preview-pop"].some((c) => p.classList.contains(c))) return;
            const entry = entries?.[0];
            const bb = entry?.borderBoxSize;
            const box = Array.isArray(bb) ? bb[0] : bb;
            const rawW = Number(box?.inlineSize);
            const rawH = Number(box?.blockSize);
            const curW = Math.round((Number.isFinite(rawW) && rawW > 0) ? rawW : (p.offsetWidth || entry?.contentRect?.width || 0));
            const curH = Math.round((Number.isFinite(rawH) && rawH > 0) ? rawH : (p.offsetHeight || entry?.contentRect?.height || 0));
            if (
                typeof state._lastPanelObsW === "number" &&
                typeof state._lastPanelObsH === "number" &&
                Math.abs(state._lastPanelObsW - curW) <= 2 &&
                Math.abs(state._lastPanelObsH - curH) <= 2
            ) return;
            state._lastPanelObsW = curW;
            state._lastPanelObsH = curH;
            // Only trigger bounds correction if an edge genuinely protrudes outside the viewport.
            const r = p.getBoundingClientRect();
            const docEl = document.documentElement;
            const vw = docEl?.clientWidth || window.innerWidth;
            const vh = docEl?.clientHeight || window.innerHeight;
            if (r.left < 4 || r.top < 4 || r.right > vw - 4 || r.bottom > vh - 4) {
                scheduleEnforceBounds();
            }
        });
        panelControlsRo.observe(state.ui.panel);
        state._destroyPanelControlsRo = () => {
            try { panelControlsRo.disconnect(); } catch (_) {}
            state._destroyPanelControlsRo = null;
        };
    }

    if (state.ui.selFakeTitle) {
        state.ui.selFakeTitle.onchange = (e) => {
            saveSetting("fakeTitle", e.target.value);
            applyCosmetics();
        };
    }
    if (state.ui.selFakeBadge) {
        state.ui.selFakeBadge.onchange = (e) => {
            saveSetting("fakeMembership", e.target.value);
            applyCosmetics();
        };
    }
    if (state.ui.mobileUnhideSpot) {
        let lastSpotTapAt = 0;
        const onSpotTap = (e) => {
            if (state.uiVisible) return;
            e.preventDefault();
            e.stopPropagation();
            const now = Date.now();
            if (lastSpotTapAt && (now - lastSpotTapAt) <= 550) {
                lastSpotTapAt = 0;
                state.uiVisible = true;
                saveSetting("uiHidden", false);
                if (typeof state._applyUiVisibility === "function") state._applyUiVisibility();
            } else {
                lastSpotTapAt = now;
            }
        };
        onSpotTap._sfOwn = true;
        state.ui.mobileUnhideSpot.addEventListener("click", onSpotTap, false);
    }
    if (state.ui.chkStreamer) {
        state.ui.chkStreamer.onchange = (e) => {
            saveSetting("streamerMode", e.target.checked);
            if (state.ui.rowStreamerOpts) state.ui.rowStreamerOpts.style.display = (e.target.checked && !settings.collapsedSubpanels?.streamer) ? "flex" : "none";
            applyStreamerMode();
            applyCosmetics();
            MouseMods.applyStyle();
            if (typeof state._refreshOverlayVis === "function") state._refreshOverlayVis();
            if (e.target.checked && typeof state._flashMobileUnhideSpot === "function") {
                state._flashMobileUnhideSpot(state.uiVisible ? "preview" : "armed");
            }
            updateUI();
        };
    }
    if (state.ui.selStreamerStyle) {
        state.ui.selStreamerStyle.onchange = (e) => {
            saveSetting("streamerStyle", e.target.value);
            applyStreamerMode();
        };
    }
    if (state.ui.selStreamerMouse) {
        state.ui.selStreamerMouse.onchange = (e) => {
            saveSetting("streamerMousePreset", e.target.value || "custom");
            MouseMods.applyStyle();
            if (state._simMouse && isSimMouseOn()) SimCursor.move(state._simMouse.x, state._simMouse.y, false);
        };
    }
    if (state.ui.inpStreamerName) {
        const syncFakeName = (e) => {
            saveSetting("streamerFakeName", String(e.target.value || "").trim().slice(0, 32));
            state._lastStreamerKey = "";
            state._lastCosmeticKey = "";
            applyStreamerMode();
            applyCosmetics();
        };
        state.ui.inpStreamerName.oninput = syncFakeName;
        state.ui.inpStreamerName.onchange = syncFakeName;
    }
    if (state.ui.selStreamerCountry) {
        state.ui.selStreamerCountry.onchange = (e) => {
            saveSetting("streamerFakeCountry", e.target.value || "off");
            state._lastStreamerKey = "";
            state._lastCosmeticKey = "";
            applyStreamerMode();
            applyCosmetics();
        };
    }
    const applyFakeAvatarVal = (raw, syncInput = false) => {
        saveSetting("streamerFakeAvatar", String(raw || "").trim());
        if (syncInput && state.ui.inpStreamerAvatar) state.ui.inpStreamerAvatar.value = settings.streamerFakeAvatar || "";
        if (state.ui.btnStreamerAvatarClear) state.ui.btnStreamerAvatarClear.style.display = settings.streamerFakeAvatar ? "inline-flex" : "none";
        state._lastStreamerKey = "";
        state._lastCosmeticKey = "";
        applyStreamerMode();
        applyCosmetics();
    };
    if (state.ui.inpStreamerAvatar) {
        state.ui.inpStreamerAvatar.oninput = (e) => applyFakeAvatarVal(e.target.value, false);
        state.ui.inpStreamerAvatar.onchange = (e) => applyFakeAvatarVal(e.target.value, true);
    }
    if (state.ui.btnStreamerAvatarClear) {
        state.ui.btnStreamerAvatarClear.onclick = () => applyFakeAvatarVal("", true);
    }
    if (state.ui.btnStreamerAvatarUpload && state.ui.inpStreamerAvatarFile) {
        state.ui.btnStreamerAvatarUpload.onclick = () => state.ui.inpStreamerAvatarFile.click();
        state.ui.inpStreamerAvatarFile.onchange = (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
                const dataUrl = String(reader.result || "");
                if (!dataUrl) return;
                if (dataUrl.length <= 350000) {
                    applyFakeAvatarVal(dataUrl, true);
                    return;
                }
                if (file.type === "image/gif") {
                    alert("GIF exceeds ~250 KB limit. Use an HTTPS URL or a smaller GIF.");
                    return;
                }
                try {
                    const img = new Image();
                    img.onload = () => {
                        const c = document.createElement("canvas");
                        c.width = 96; c.height = 96;
                        const ctx = c.getContext("2d");
                        if (ctx) {
                            ctx.drawImage(img, 0, 0, 96, 96);
                            applyFakeAvatarVal(c.toDataURL("image/webp", 0.85), true);
                        }
                    };
                    img.src = dataUrl;
                } catch (_) {}
            };
            reader.readAsDataURL(file);
        };
    }
    if (state.ui.chkStreamerOverlays) {
        state.ui.chkStreamerOverlays.onchange = (e) => {
            saveSetting("streamerHideOverlays", e.target.checked);
            if (typeof state._refreshOverlayVis === "function") state._refreshOverlayVis();
            updateUI();
        };
    }
    if (state.ui.chkHideMainUi) {
        state.ui.chkHideMainUi.onchange = (e) => {
            if (e.target.checked && !settings.hideUiConfirmed && !isMobileDevice()) {
                e.target.checked = false;
                if (typeof state._requestHideMainUi === "function") state._requestHideMainUi();
                return;
            }
            state.uiVisible = !e.target.checked;
            saveSetting("uiHidden", !state.uiVisible);
            if (typeof state._applyUiVisibility === "function") state._applyUiVisibility();
        };
    }
    if (state.ui.btnStreamerHideUI) {
        state.ui.btnStreamerHideUI.onclick = () => {
            if (typeof state._openHideUiModal === "function") state._openHideUiModal("general");
            else if (state.ui?.hideItemsModalOv) openModalOv(state.ui.hideItemsModalOv);
        };
    }
    if (state.ui.chkMoveAudio) {
        state.ui.chkMoveAudio.onchange = (e) => {
            const on = Boolean(e.target.checked);
            saveSetting("moveAudio", on);
            if (state.ui.rowMoveAudioOpts) state.ui.rowMoveAudioOpts.style.display = (on && !settings.collapsedSubpanels?.moveAudio) ? "flex" : "none";
            if (on) {
                MoveAudio.prime();
                MoveAudio.resetKeys();
            } else {
                MoveAudio.stop();
            }
        };
    }
    if (state.ui.selMoveAudioMode) {
        state.ui.selMoveAudioMode.onchange = (e) => {
            const v = ["best", "played", "both"].includes(e.target.value) ? e.target.value : "best";
            saveSetting("moveAudioMode", v);
            MoveAudio.resetKeys();
        };
    }
    if (state.ui.selMoveAudioStyle) {
        state.ui.selMoveAudioStyle.onchange = (e) => {
            const v = e.target.value === "semantic" ? "semantic" : "standard";
            saveSetting("moveAudioStyle", v);
            MoveAudio.resetKeys();
        };
    }
    if (state.ui.inpMoveAudioRate) {
        state.ui.inpMoveAudioRate.oninput = (e) => {
            const v = Math.min(1.6, Math.max(0.7, parseFloat(e.target.value) || 1.0));
            saveSetting("moveAudioRate", v);
            if (state.ui.lblMoveAudioRate) state.ui.lblMoveAudioRate.textContent = v.toFixed(1) + "x";
        };
    }
    if (state.ui.inpMoveAudioVol) {
        state.ui.inpMoveAudioVol.oninput = (e) => {
            const v = Math.min(1.0, Math.max(0.1, parseFloat(e.target.value) || 0.9));
            saveSetting("moveAudioVolume", v);
            if (state.ui.lblMoveAudioVol) state.ui.lblMoveAudioVol.textContent = Math.round(v * 100) + "%";
        };
    }
    if (state.ui.btnMoveAudioTest) {
        state.ui.btnMoveAudioTest.onclick = () => MoveAudio.test();
    }

    bind(state.ui.chkOpeningBook, "openingBook", "chk");
    if (state.ui.chkOpeningBook) {
        state.ui.chkOpeningBook.addEventListener("change", (e) => {
            if (state.ui.rowOpeningBookOpts) state.ui.rowOpeningBookOpts.style.display = e.target.checked ? "flex" : "none";
            if (e.target.checked) OpeningBook.ensureLoaded();
        });
    }
    bind(state.ui.chkForceOpening, "forceOpening", "chk");
    if (state.ui.chkForceOpening) {
        state.ui.chkForceOpening.addEventListener("change", (e) => {
            const modalChk = state.shadow?.getElementById("chkOpeningsForce");
            if (modalChk) modalChk.checked = e.target.checked;
        });
    }
    shadow.querySelectorAll(".sub-fold-btn[data-fold]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            const key = btn.dataset.fold;
            if (!key) return;
            const cur = Boolean(settings.collapsedSubpanels?.[key]);
            const next = { ...(settings.collapsedSubpanels || {}), [key]: !cur };
            saveSetting("collapsedSubpanels", next);
            updateUI();
        });
    });
    const toggleCardFold = (key) => {
        if (!key) return;
        const nextCollapsed = !Boolean(settings.collapsedSubpanels?.[key]);
        saveSetting("collapsedSubpanels", { ...(settings.collapsedSubpanels || {}), [key]: nextCollapsed });
        shadow.querySelectorAll(`[data-card="${key}"]`).forEach((card) => {
            card.dataset.collapsed = nextCollapsed ? "true" : "false";
        });
        shadow.querySelectorAll(`.card-fold-btn[data-cardfold="${key}"]`).forEach((btn) => {
            btn.setAttribute("aria-expanded", nextCollapsed ? "false" : "true");
        });
    };
    shadow.querySelectorAll("[data-cardfold-hdr]").forEach((hdr) => {
        hdr.addEventListener("click", (e) => {
            if (e.target?.closest?.("input, select, label.switch-row-lbl, .switch-pill")) return;
            e.preventDefault();
            e.stopPropagation();
            toggleCardFold(hdr.dataset.cardfoldHdr);
        });
    });

    bind(state.ui.chkMove, "autoMove", "chk");
    bind(state.ui.chkBlunderGuard, "blunderGuard", "chk");
    if (state.ui.chkBlunderGuard) {
        state.ui.chkBlunderGuard.addEventListener("change", (e) => {
            state._blunderGuardPausedFen = "";
            if (e.target.checked) {
                if (settings.moveGrading) {
                    initGraderEngine();
                    if (state.lastSeenFEN) enqueueGraderFen(state.lastSeenFEN, true);
                }
            } else if (!settings.moveGrading && !settings.autoSkill && !(settings.showMultiBest && isMaiaLocalActive())) {
                destroyGraderEngine();
            }
            if (typeof state._refreshBlunderGuardVisuals === "function") state._refreshBlunderGuardVisuals();
        });
    }
    bind(state.ui.chkSimulateMouse, "simulateMouse", "chk");
    bind(state.ui.chkSimMarkings, "simThinkMarkings", "chk");
    if (state.ui.chkSimMarkings) {
        state.ui.chkSimMarkings.addEventListener("change", (e) => {
            if (!e.target.checked) {
                SimCursor.abortMarkings();
                SimCursor.clearThinkMarkings();
            }
            checkPerfPresetDeviation("simThinkMarkings");
        });
    }
    bind(state.ui.chkSimCuriosity, "simCuriosity", "chk");
    if (state.ui.chkSimCuriosity) {
        state.ui.chkSimCuriosity.addEventListener("change", () => {
            checkPerfPresetDeviation("simCuriosity");
        });
    }
    bind(state.ui.chkPremove, "autoPremove", "chk");
    bind(state.ui.chkPremoveScrambleOnly, "premoveScrambleOnly", "chk");
    bind(state.ui.chkPlayInsufDraw, "playInsufficientDraw", "chk");
    bind(state.ui.chkAutoAbort, "autoAbortLowGames", "chk");
    if (state.ui.chkAutoAbort) {
        state.ui.chkAutoAbort.addEventListener("change", (e) => {
            if (state.ui.rowAutoAbortGames) state.ui.rowAutoAbortGames.style.display = e.target.checked ? "flex" : "none";
        });
    }
    if (state.ui.inpAutoAbortMinGames) {
        state.ui.inpAutoAbortMinGames.addEventListener("change", (e) => {
            const v = Math.min(5000, Math.max(1, parseInt(e.target.value, 10) || 150));
            e.target.value = v;
            saveSetting("autoAbortMinGames", v);
        });
    }
    bind(state.ui.chkAutoDraw, "autoDrawEnabled", "chk");
    if (state.ui.chkPremove) {
        state.ui.chkPremove.addEventListener("change", (e) => {
            if (state.ui.rowPremoveScrOnly) state.ui.rowPremoveScrOnly.style.display = e.target.checked ? "flex" : "none";
        });
    }
    bind(state.ui.chkHover, "autoHover", "chk");
    if (state.ui.chkHover) {
        state.ui.chkHover.addEventListener("change", (e) => {
            if (!e.target.checked) cancelHoverMove();
        });
    }
    const applyAutoMoveState = (on, triggerNow = false) => {
        const enabled = Boolean(on);
        if (enabled) {
            state._blunderGuardPausedFen = "";
            if (!state.currentBestMove && !state.isThinking) state.lastSanitizedBoardFEN = "";
        }
        saveSetting("autoMove", enabled);
        if (state.ui.chkMove) state.ui.chkMove.checked = enabled;
        if (state.ui.rowAutoMoveOpts) state.ui.rowAutoMoveOpts.style.display = (enabled && !settings.collapsedSubpanels?.autoMove) ? "flex" : "none";
        if (state.ui.rowSimulateMouse) state.ui.rowSimulateMouse.style.display = enabled ? "flex" : "none";
        if (state.ui.rowSimMouseOpts) state.ui.rowSimMouseOpts.style.display = (enabled && settings.simulateMouse && !settings.collapsedSubpanels?.simMouse) ? "flex" : "none";
        if (state.ui.rowMoveKeybind) state.ui.rowMoveKeybind.style.display = enabled ? "none" : "flex";
        if (!enabled) {
            if (state._autoMoveTimerId) { clearTimeout(state._autoMoveTimerId); state._autoMoveTimerId = null; }
            state._siteMouseDown = false;
            cancelOppTurnPrecompute();
            SimCursor.abortMarkings();
            cancelHoverMove();
            SimCursor.hide();
        } else {
            if (isSimMouseOn()) {
                if (!isSilentOn() && !isOverlayHidden("arrows")) {
                    const pt = SimCursor.getLivePt();
                    SimCursor.move(pt.x, pt.y, false);
                }
                if (isActiveGameInProgress() && !document.hidden && !state._uiDragging) {
                    SimCursor.ensureIdle();
                }
            }
            if (triggerNow) triggerAutoMove();
        }
        updateUI();
    };
    state._setAutoMoveEnabled = (on) => applyAutoMoveState(on, true);
    if (state.ui.chkMove) {
        state.ui.chkMove.addEventListener("change", (e) => applyAutoMoveState(e.target.checked, false));
    }
    if (state.ui.chkSimulateMouse) {
        state.ui.chkSimulateMouse.addEventListener("change", (e) => {
            if (state.ui.rowSimMouseOpts) state.ui.rowSimMouseOpts.style.display = (settings.autoMove && e.target.checked && !settings.collapsedSubpanels?.simMouse) ? "flex" : "none";
            if (!e.target.checked) {
                state._siteMouseDown = false;
                SimCursor.abortMarkings();
                SimCursor.abortAttempt();
                cancelHoverMove();
                SimCursor.hide();
            } else if (isSimMouseOn()) {
                if (!isSilentOn() && !isOverlayHidden("arrows")) {
                    const pt = SimCursor.getLivePt();
                    SimCursor.move(pt.x, pt.y, false);
                }
                if (isActiveGameInProgress() && !document.hidden && !state._uiDragging) {
                    SimCursor.ensureIdle();
                }
            }
        });
    }
    if (state.ui.chkPremove) {
        state.ui.chkPremove.addEventListener("change", (e) => {
            if (e.target.checked && state._hoverState && !isUserTurn(getActiveGame())) {
                const m = state._hoverState.move;
                const f = state._hoverState.oppFen;
                cancelHoverMove();
                tryPremoveMove(m, f);
            }
        });
    }
    bind(state.ui.chkHumanMode, "humanMode", "chk");
    bind(state.ui.selHumanPreset, "humanPreset", "val");
    if (state.ui.inpHumanTimeScale) {
        const applyTimeScale = (raw) => {
            saveSetting("humanTimeScale", getHumanTimeScale(raw));
            updateUI();
        };
        state.ui.inpHumanTimeScale.addEventListener("input", (e) => applyTimeScale(e.target.value));
        state.ui.inpHumanTimeScale.addEventListener("change", (e) => applyTimeScale(e.target.value));
    }
    if (state.ui.inpSkillReduction) {
        const describeSr = (lvl) => {
            if (lvl <= 0) return t("srDescOff");
            if (lvl < 50) return t("srDescLow");
            if (lvl === 50) return t("srDescDefault");
            if (lvl < 80) return t("srDescHigh");
            if (lvl < 100) return t("srDescVeryHigh");
            return t("srDescMax");
        };
        const applySr = (raw) => {
            const v = Math.min(100, Math.max(0, Math.round(Number(raw))));
            saveSetting("skillReduction", Number.isFinite(v) ? v : 50);
            const sr = getSkillReductionProfile(settings.skillReduction);
            if (state.ui.lblSkillReduction) {
                const trLbl = t(sr.tierKey);
                state.ui.lblSkillReduction.textContent = `${(trLbl && trLbl !== sr.tierKey) ? trLbl : sr.label} (${sr.level}%)`;
            }
            if (state.ui.lblSkillReductionDesc) {
                state.ui.lblSkillReductionDesc.textContent = describeSr(sr.level);
            }
        };
        state.ui.inpSkillReduction.addEventListener("input", (e) => applySr(e.target.value));
        state.ui.inpSkillReduction.addEventListener("change", (e) => applySr(e.target.value));
    }
    bind(state.ui.chkScrambleMode, "scrambleMode", "chk");
    if (state.ui.inpScrambleSec) {
        state.ui.inpScrambleSec.addEventListener("change", (e) => {
            const v = Math.min(60, Math.max(1, Math.round(parseFloat(e.target.value) || 13)));
            e.target.value = v;
            saveSetting("scrambleThresholdSec", v);
        });
    }
    if (state.ui.inpScrambleMin) {
        state.ui.inpScrambleMin.addEventListener("change", (e) => {
            const raw = parseFloat(e.target.value);
            const v = Number.isNaN(raw) ? 0.2 : Math.min(3.0, Math.max(0, Math.round(raw * 10) / 10));
            e.target.value = v;
            saveSetting("scrambleMinDelay", v);
            const curMax = parseFloat(settings.scrambleMaxDelay);
            if (v > (Number.isNaN(curMax) ? 0.7 : curMax)) {
                saveSetting("scrambleMaxDelay", v);
                if (state.ui.inpScrambleMax) state.ui.inpScrambleMax.value = v;
            }
            if (typeof state._syncScrambleModeDesc === "function") state._syncScrambleModeDesc();
        });
    }
    if (state.ui.inpScrambleMax) {
        state.ui.inpScrambleMax.addEventListener("change", (e) => {
            const rawMin = parseFloat(settings.scrambleMinDelay);
            const minV = Number.isNaN(rawMin) ? 0.2 : Math.min(3.0, Math.max(0, rawMin));
            const raw = parseFloat(e.target.value);
            const v = Number.isNaN(raw) ? Math.max(minV, 0.7) : Math.min(3.0, Math.max(minV, Math.round(raw * 10) / 10));
            e.target.value = v;
            saveSetting("scrambleMaxDelay", v);
            if (typeof state._syncScrambleModeDesc === "function") state._syncScrambleModeDesc();
        });
    }
    bind(state.ui.chkFlagOppMode, "flagOppMode", "chk");
    if (state.ui.inpFlagOppSec) {
        state.ui.inpFlagOppSec.addEventListener("change", (e) => {
            const v = Math.min(10, Math.max(1, Math.round(parseFloat(e.target.value) || 3)));
            e.target.value = v;
            saveSetting("flagOppThresholdSec", v);
        });
    }
    if (state.ui.inpFlagOppMin) {
        state.ui.inpFlagOppMin.addEventListener("change", (e) => {
            const raw = parseFloat(e.target.value);
            const v = Number.isNaN(raw) ? 0.0 : Math.min(3.0, Math.max(0, Math.round(raw * 10) / 10));
            e.target.value = v;
            saveSetting("flagOppMinDelay", v);
            const curMax = parseFloat(settings.flagOppMaxDelay);
            if (v > (Number.isNaN(curMax) ? 0.1 : curMax)) {
                saveSetting("flagOppMaxDelay", v);
                if (state.ui.inpFlagOppMax) state.ui.inpFlagOppMax.value = v;
            }
        });
    }
    if (state.ui.inpFlagOppMax) {
        state.ui.inpFlagOppMax.addEventListener("change", (e) => {
            const rawMin = parseFloat(settings.flagOppMinDelay);
            const minV = Number.isNaN(rawMin) ? 0.0 : Math.min(3.0, Math.max(0, rawMin));
            const raw = parseFloat(e.target.value);
            const v = Number.isNaN(raw) ? Math.max(minV, 0.1) : Math.min(3.0, Math.max(minV, Math.round(raw * 10) / 10));
            e.target.value = v;
            saveSetting("flagOppMaxDelay", v);
        });
    }
    bind(state.ui.chkEvalBar, "showEvalBar", "chk");
    bind(state.ui.chkMoveExplainer, "showMoveExplainer", "chk");
    if (state.ui.chkMoveExplainer) {
        state.ui.chkMoveExplainer.addEventListener("change", () => {
            state._lastExpSig = "";
            updateUI();
        });
    }
    if (state.ui.explainerHead) {
        const toggleExpOpen = () => {
            state.explainerOpen = !state.explainerOpen;
            state._lastExpSig = "";
            updateUI();
        };
        state.ui.explainerHead.onclick = (e) => {
            if (e.target?.closest?.(".exp-mode-pills")) return;
            toggleExpOpen();
        };
        state.ui.explainerHead.onkeydown = (e) => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                toggleExpOpen();
            }
        };
    }
    if (state.ui.explainerTabBest) {
        state.ui.explainerTabBest.onclick = (e) => {
            e.stopPropagation();
            state.explainerMode = "best";
            state._lastExpSig = "";
            updateUI();
        };
    }
    if (state.ui.explainerTabLast) {
        state.ui.explainerTabLast.onclick = (e) => {
            e.stopPropagation();
            state.explainerMode = "last";
            state._lastExpSig = "";
            updateUI();
        };
    }
    if (state.ui.chkSaveHistory) {
        state.ui.chkSaveHistory.onchange = (e) => {
            const on = Boolean(e.target.checked);
            saveSetting("saveGameHistory", on);
            if (!on) {
                clearTimeout(GameHistory._saveTimer);
                state.activeGameRecord = null;
            } else if (!isPuzzlePage() && isSupportedScriptPage() && state.lastSeenFEN) {
                const g = getActiveGame();
                if (isCgSite()) GameHistory.startGame(state.lastSeenFEN, g, _cgCache.startFen, _cgCache.timeline);
                else GameHistory.startGame(state.lastSeenFEN, g, state.ccTimeline?.[0]?.fen || state.lastSeenFEN, state.ccTimeline);
                if (state.ui?.historyModalOv?.style.display === "flex") {
                    GameHistory.loadAll(() => GameHistory.renderHistoryList());
                }
            }
        };
    }
    if (state.ui.selFocus) {
        state.ui.selFocus.onchange = (e) => {
            const val = e.target.value || "balanced";
            const isMaiaNow = (settings.engineMode === "local" && getEngineById(settings.localModelId || "sf19_lite").format === "onnx");
            if (isMaiaNow) {
                saveSetting("maiaFocus", val);
                if (["hyper_brilliant", "brilliant", "tal", "gambit", "traps"].includes(val)) initGraderEngine();
            } else {
                saveSetting("engineFocus", val);
            }
            updateUI();
        };
    }
    const bindFocusRange = (el, lbl, key, minV, maxV) => {
        if (!el) return;
        el.oninput = (e) => {
            const v = Math.min(maxV, Math.max(minV, parseInt(e.target.value, 10) || 0));
            if (lbl) lbl.textContent = v;
            saveSetting(key, v);
        };
    };
    bindFocusRange(state.ui.inpFocusAtk, state.ui.lblFocusAtk, "focusAttack", 0, 100);
    bindFocusRange(state.ui.inpFocusSaf, state.ui.lblFocusSaf, "focusSafety", 0, 100);
    bindFocusRange(state.ui.inpFocusSim, state.ui.lblFocusSim, "focusSimplify", 0, 100);
    bindFocusRange(state.ui.inpFocusTol, state.ui.lblFocusTol, "focusTolerance", 10, 100);

    const renderAutoSkillSlider = (syncNums = true) => {
        const { floor, ceil, minE: mn, maxE: mx, avgE: av } = getAutoSkillRange();
        settings.autoSkillMin = mn; settings.autoSkillMax = mx; settings.autoSkillAvg = av;

        if (syncNums) {
            if (state.ui.inpAutoSkillMin) { state.ui.inpAutoSkillMin.min = floor; state.ui.inpAutoSkillMin.max = ceil; state.ui.inpAutoSkillMin.value = mn; }
            if (state.ui.inpAutoSkillMax) { state.ui.inpAutoSkillMax.min = floor; state.ui.inpAutoSkillMax.max = ceil; state.ui.inpAutoSkillMax.value = mx; }
            if (state.ui.inpAutoSkillAvg) { state.ui.inpAutoSkillAvg.min = floor; state.ui.inpAutoSkillAvg.max = ceil; state.ui.inpAutoSkillAvg.value = av; }
        }
        const span = Math.max(1, ceil - floor);
        const toPct = (v) => ((v - floor) / span) * 100;
        const pMin = toPct(mn), pMax = toPct(mx), pAvg = toPct(av);
        if (state.ui.autoSkillFill) {
            state.ui.autoSkillFill.style.left = pMin + "%";
            state.ui.autoSkillFill.style.width = Math.max(0, pMax - pMin) + "%";
        }
        if (state.ui.autoSkillAvgTick) state.ui.autoSkillAvgTick.style.left = pAvg + "%";
        if (state.ui.autoSkillDotMin) state.ui.autoSkillDotMin.style.left = pMin + "%";
        if (state.ui.autoSkillDotMax) state.ui.autoSkillDotMax.style.left = pMax + "%";

        const singleVal = mn === mx;
        let lblMinPos = Math.max(10, Math.min(90, pMin));
        let lblMaxPos = Math.max(10, Math.min(90, pMax));
        if (!singleVal && (lblMaxPos - lblMinPos < 28)) {
            const mid = (lblMinPos + lblMaxPos) / 2;
            lblMinPos = Math.max(10, mid - 14);
            lblMaxPos = Math.min(90, mid + 14);
            if (lblMaxPos - lblMinPos < 28) {
                if (lblMinPos <= 10) lblMaxPos = Math.min(90, 10 + 28);
                else lblMinPos = Math.max(10, 90 - 28);
            }
        }
        if (state.ui.lblAutoSkillDotMin) {
            state.ui.lblAutoSkillDotMin.textContent = mn;
            state.ui.lblAutoSkillDotMin.style.left = lblMinPos + "%";
        }
        if (state.ui.lblAutoSkillDotMax) {
            state.ui.lblAutoSkillDotMax.style.display = singleVal ? "none" : "";
            state.ui.lblAutoSkillDotMax.textContent = mx;
            state.ui.lblAutoSkillDotMax.style.left = lblMaxPos + "%";
        }
    };
    state._renderAutoSkillSlider = renderAutoSkillSlider;

    const saveAutoSkillVals = () => {
        saveSetting("autoSkillMin", settings.autoSkillMin);
        saveSetting("autoSkillMax", settings.autoSkillMax);
        saveSetting("autoSkillAvg", settings.autoSkillAvg);
        state._smoothedSfAutoElo = null;
        state._smoothedMaiaAutoElo = null;
        state._activeAutoSkillElo = null;
        updateUI();
    };

    if (state.ui.inpEngineDepth) {
        state.ui.inpEngineDepth.addEventListener("input", (e) => {
            const v = Math.min(25, Math.max(1, parseInt(e.target.value, 10) || 18));
            saveSetting("depth", v);
            if (state.ui.lblEngineDepth) state.ui.lblEngineDepth.textContent = String(v);
        });
    }
    if (state.ui.chkAutoSkill) {
        state.ui.chkAutoSkill.onchange = (e) => {
            saveSetting("autoSkill", e.target.checked);
            if (state.ui.rowAutoSkillOpts) state.ui.rowAutoSkillOpts.style.display = (e.target.checked && !settings.collapsedSubpanels?.autoSkill) ? "flex" : "none";
            if (state.ui.rowEngineDepth) state.ui.rowEngineDepth.style.display = e.target.checked ? "none" : "flex";
            if (state.ui.lblAutoSkillLive) state.ui.lblAutoSkillLive.style.display = e.target.checked ? "inline" : "none";
            if (e.target.checked) {
                initGraderEngine();
                if (state.lastSeenFEN) enqueueGraderFen(state.lastSeenFEN, true);
            } else {
                if (settings.engineMode === "local" && state.localEngine && state.engineStatus === "ready" && getEngineById(settings.localModelId).format !== "onnx") {
                    state._humanForcedFullStrength = false;
                    sendEngineInitCommands(settings.localModelId);
                }
                if (!settings.moveGrading && !(settings.showMultiBest && isMaiaLocalActive())) destroyGraderEngine();
            }
            renderAutoSkillSlider(true);
            updateLocalSettingsUI();
            updateUI();
        };
    }
    if (state.ui.chkAutoSkillFatigue) {
        state.ui.chkAutoSkillFatigue.onchange = (e) => {
            const on = Boolean(e.target.checked);
            saveSetting("autoSkillFatigue", on);
            if (state.ui.rowAutoSkillEndurance) state.ui.rowAutoSkillEndurance.style.display = on ? "flex" : "none";
            state._smoothedMaiaAutoElo = null;
            state._smoothedSfAutoElo = null;
            state._lastMaiaFatigueState = on;
            state._lastSfFatigueState = on;
            const evNow = (typeof state._activeAutoSkillEval === "number")
                ? state._activeAutoSkillEval
                : getLatestEvalForYou(state.lastSeenFEN);
            state._activeAutoSkillElo = settings.autoSkill ? computeAutoSkillElo(evNow) : null;
            if (typeof state._renderAutoSkillSlider === "function") state._renderAutoSkillSlider(true);
            if (on && typeof GameHistory !== "undefined" && typeof GameHistory.loadTodayOnly === "function") {
                GameHistory.loadTodayOnly(() => {
                    const evReload = (typeof state._activeAutoSkillEval === "number")
                        ? state._activeAutoSkillEval
                        : getLatestEvalForYou(state.lastSeenFEN);
                    state._smoothedMaiaAutoElo = null;
                    state._activeAutoSkillElo = settings.autoSkill ? computeAutoSkillElo(evReload) : null;
                    updateUI();
                });
            }
            updateUI();
        };
    }
    if (state.ui.inpAutoSkillEndurance) {
        const applyEndurance = (raw) => {
            const v = Math.min(100, Math.max(0, Math.round(Number(raw))));
            saveSetting("autoSkillEndurance", Number.isFinite(v) ? v : 50);
            state._smoothedMaiaAutoElo = null;
            state._smoothedSfAutoElo = null;
            const evNow = (typeof state._activeAutoSkillEval === "number")
                ? state._activeAutoSkillEval
                : getLatestEvalForYou(state.lastSeenFEN);
            state._activeAutoSkillElo = settings.autoSkill ? computeAutoSkillElo(evNow) : null;
            updateUI();
        };
        state.ui.inpAutoSkillEndurance.addEventListener("input", (e) => applyEndurance(e.target.value));
        state.ui.inpAutoSkillEndurance.addEventListener("change", (e) => applyEndurance(e.target.value));
    }
    const saveTcPresetObj = (p) => {
        if (!p) return null;
        saveSetting("autoSkillTcMin", p.tcMin);
        saveSetting("autoSkillTcSec", p.tcSec);
        saveSetting("autoSkillTcIncMin", p.incMin);
        saveSetting("autoSkillTcIncSec", p.incSec);
        return { tcMin: p.tcMin, tcSec: p.tcSec, incMin: p.incMin, incSec: p.incSec };
    };
    const renderTcPresetsForMode = (mode, selectedId = null) => {
        const selMode = state.ui.selAutoSkillMode;
        const selTc = state.ui.selAutoSkillTcPreset;
        const validMode = AUTO_SKILL_TC_PRESETS[mode] ? mode : "bullet";
        if (selMode && selMode.value !== validMode) selMode.value = validMode;
        if (!selTc) return;
        const resolved = resolveAutoSkillTcSelection();
        const list = (selectedId === "__custom__" && resolved.mode === validMode)
            ? resolved.presets
            : AUTO_SKILL_TC_PRESETS[validMode];
        const sig = `${validMode}:${list.map((p) => p.id).join(",")}`;
        if (selTc.dataset?.tcSig !== sig) {
            selTc.innerHTML = list.map((p) => `<option value="${p.id}">${p.label}</option>`).join("");
            if (selTc.dataset) selTc.dataset.tcSig = sig;
        }
        const targetId = (selectedId && list.some((p) => p.id === selectedId))
            ? selectedId
            : (list.find((p) => p.id === resolved.presetId)?.id || list[0]?.id || "");
        if (targetId && selTc.value !== targetId) selTc.value = targetId;
    };
    const applyGoalPresetNow = () => {
        const goalRaw = parseInt(state.ui.inpAutoSkillGoal?.value, 10);
        const goal = Math.min(3000, Math.max(600, Number.isNaN(goalRaw) ? (settings.autoSkillGoalElo || 1500) : goalRaw));
        saveSetting("autoSkillGoalElo", goal);
        if (state.ui.inpAutoSkillGoal) state.ui.inpAutoSkillGoal.value = goal;
        const tcSel = resolveAutoSkillTcSelection();
        renderTcPresetsForMode(tcSel.mode, tcSel.presetId);
        const tc = saveTcPresetObj(tcSel.preset);
        const res = computeGoalRatingAutoSkillPreset(goal, tc);
        settings.autoSkillMin = res.minE;
        settings.autoSkillAvg = res.avgE;
        settings.autoSkillMax = res.maxE;
        state._smoothedMaiaAutoElo = null;
        state._smoothedSfAutoElo = null;
        if (state.ui.lblAutoSkillGoalNote) {
            state.ui.lblAutoSkillGoalNote.style.display = "block";
            state.ui.lblAutoSkillGoalNote.textContent = res.summary;
        }
        renderAutoSkillSlider(true);
        saveAutoSkillVals();
    };
    if (state.ui.inpAutoSkillGoal) {
        state.ui.inpAutoSkillGoal.onchange = (e) => {
            const g = Math.min(3000, Math.max(600, Math.round(parseInt(e.target.value, 10) || 1500)));
            e.target.value = g;
            saveSetting("autoSkillGoalElo", g);
        };
    }
    if (state.ui.selAutoSkillMode) {
        state.ui.selAutoSkillMode.onchange = (e) => {
            const mode = AUTO_SKILL_TC_PRESETS[e.target.value] ? e.target.value : "bullet";
            const defByMode = { bullet: "1_0_0", blitz: "3_0_0", rapid: "10_0_0" };
            const preset = getAutoSkillTcPresetById(defByMode[mode]) || AUTO_SKILL_TC_PRESETS[mode][0];
            saveTcPresetObj(preset);
            renderTcPresetsForMode(mode, preset.id);
            if (settings.autoSkill) applyGoalPresetNow();
        };
    }
    if (state.ui.selAutoSkillTcPreset) {
        state.ui.selAutoSkillTcPreset.onchange = (e) => {
            const preset = getAutoSkillTcPresetById(e.target.value);
            if (!preset) return;
            saveTcPresetObj(preset);
            renderTcPresetsForMode(preset.mode, preset.id);
            if (settings.autoSkill) applyGoalPresetNow();
        };
    }
    if (state.ui.btnAutoSkillPreset) {
        state.ui.btnAutoSkillPreset.onclick = applyGoalPresetNow;
    }
    if (state.ui.inpAutoSkillAvg) {
        state.ui.inpAutoSkillAvg.onchange = (e) => {
            const raw = parseInt(e.target.value, 10);
            if (!Number.isNaN(raw)) settings.autoSkillAvg = Math.min(settings.autoSkillMax, Math.max(settings.autoSkillMin, raw));
            renderAutoSkillSlider(true);
            saveAutoSkillVals();
        };
    }
    if (state.ui.inpAutoSkillMin) {
        state.ui.inpAutoSkillMin.onchange = (e) => {
            const { floor } = getAutoSkillBounds();
            const raw = parseInt(e.target.value, 10);
            if (!Number.isNaN(raw)) {
                settings.autoSkillMin = Math.min(settings.autoSkillMax, Math.max(floor, raw));
                if (settings.autoSkillAvg < settings.autoSkillMin) settings.autoSkillAvg = settings.autoSkillMin;
            }
            renderAutoSkillSlider(true);
            saveAutoSkillVals();
        };
    }
    if (state.ui.inpAutoSkillMax) {
        state.ui.inpAutoSkillMax.onchange = (e) => {
            const { ceil } = getAutoSkillBounds();
            const raw = parseInt(e.target.value, 10);
            if (!Number.isNaN(raw)) {
                settings.autoSkillMax = Math.min(ceil, Math.max(settings.autoSkillMin, raw));
                if (settings.autoSkillAvg > settings.autoSkillMax) settings.autoSkillAvg = settings.autoSkillMax;
            }
            renderAutoSkillSlider(true);
            saveAutoSkillVals();
        };
    }
    if (state.ui.autoSkillTrack) {
        const clientXToElo = (clientX) => {
            const { floor, ceil } = getAutoSkillBounds();
            const rect = state.ui.autoSkillTrack.getBoundingClientRect();
            const frac = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
            return Math.round((floor + frac * (ceil - floor)) / 10) * 10;
        };
        let dualWhich = "min";
        const applyDualVal = (clientX) => {
            const { floor, ceil } = getAutoSkillBounds();
            const elo = clientXToElo(clientX);
            if (dualWhich === "both") {
                if (elo === settings.autoSkillMin) return;
                dualWhich = elo < settings.autoSkillMin ? "min" : "max";
            }
            if (dualWhich === "min") {
                settings.autoSkillMin = Math.min(settings.autoSkillMax, Math.max(floor, elo));
                if (settings.autoSkillAvg < settings.autoSkillMin) settings.autoSkillAvg = settings.autoSkillMin;
            } else {
                settings.autoSkillMax = Math.min(ceil, Math.max(settings.autoSkillMin, elo));
                if (settings.autoSkillAvg > settings.autoSkillMax) settings.autoSkillAvg = settings.autoSkillMax;
            }
            renderAutoSkillSlider(true);
            saveAutoSkillVals();
        };
        if (state.ui.autoSkillDotMin) {
            bindUnifiedDrag(state.ui.autoSkillDotMin,
                (e, pt) => { e.stopPropagation(); dualWhich = settings.autoSkillMin === settings.autoSkillMax ? "both" : "min"; applyDualVal(pt.x); },
                (mv, pt) => applyDualVal(pt.x)
            );
        }
        if (state.ui.autoSkillDotMax) {
            bindUnifiedDrag(state.ui.autoSkillDotMax,
                (e, pt) => { e.stopPropagation(); dualWhich = settings.autoSkillMin === settings.autoSkillMax ? "both" : "max"; applyDualVal(pt.x); },
                (mv, pt) => applyDualVal(pt.x)
            );
        }
        bindUnifiedDrag(state.ui.autoSkillTrack,
            (e, pt) => {
                e.stopPropagation();
                const elo = clientXToElo(pt.x);
                dualWhich = settings.autoSkillMin === settings.autoSkillMax ? "both" :
                    (Math.abs(elo - settings.autoSkillMin) <= Math.abs(elo - settings.autoSkillMax) ? "min" : "max");
                applyDualVal(pt.x);
            },
            (mv, pt) => applyDualVal(pt.x)
        );
    }
    renderAutoSkillSlider(true);

    bind(state.ui.chkQueue, "autoQueue", "chk");
    const syncQueueInputs = () => {
        if (state.ui.inpQueueMin) state.ui.inpQueueMin.value = settings.autoQueueMinDelay ?? 2;
        if (state.ui.inpQueueMax) state.ui.inpQueueMax.value = settings.autoQueueMaxDelay ?? 5;
        if (state.ui.inpQueueMaxGames) state.ui.inpQueueMaxGames.value = settings.autoQueueMaxGames ?? 0;
        if (state.ui.inpPzQueueMin) state.ui.inpPzQueueMin.value = settings.autoQueueMinDelay ?? 2;
        if (state.ui.inpPzQueueMax) state.ui.inpPzQueueMax.value = settings.autoQueueMaxDelay ?? 5;
        if (state.ui.inpPzQueueMaxGames) state.ui.inpPzQueueMaxGames.value = settings.autoQueueMaxGames ?? 0;
        updateAutoQueueProgressUI();
    };
    const bindQueueMin = (el) => {
        if (!el) return;
        el.addEventListener("change", (e) => {
            const raw = parseFloat(e.target.value);
            const v = Number.isNaN(raw) ? 2 : Math.min(180, Math.max(0.5, Math.round(raw * 10) / 10));
            saveSetting("autoQueueMinDelay", v);
            if ((parseFloat(settings.autoQueueMaxDelay) || 0) < v) saveSetting("autoQueueMaxDelay", v);
            syncQueueInputs();
        });
    };
    const bindQueueMax = (el) => {
        if (!el) return;
        el.addEventListener("change", (e) => {
            const minV = Math.max(0.5, parseFloat(settings.autoQueueMinDelay) || 2);
            const raw = parseFloat(e.target.value);
            const v = Number.isNaN(raw) ? Math.max(minV, 5) : Math.min(180, Math.max(minV, Math.round(raw * 10) / 10));
            saveSetting("autoQueueMaxDelay", v);
            syncQueueInputs();
        });
    };
    const bindQueueMaxGames = (el) => {
        if (!el) return;
        el.addEventListener("change", (e) => {
            const v = Math.min(999, Math.max(0, Math.round(parseFloat(e.target.value) || 0)));
            saveSetting("autoQueueMaxGames", v);
            syncQueueInputs();
            if (v > 0 && (state.autoQueuePlayedCount || 0) >= v && settings.autoQueue) stopAutoQueueLimitReached();
        });
    };
    const bindQueueHumanDelay = (el) => {
        if (!el) return;
        el.addEventListener("change", (e) => {
            const on = Boolean(e.target.checked);
            saveSetting("autoQueueHumanDelay", on);
            state._lastAqHumanKey = "";
            state._lastAqHumanPlan = null;
            if (state.queueTimeout) { clearTimeout(state.queueTimeout); state.queueTimeout = null; }
            if (state.ui.chkQueueHumanDelay) state.ui.chkQueueHumanDelay.checked = on;
            if (state.ui.chkPzQueueHumanDelay) state.ui.chkPzQueueHumanDelay.checked = on;
            updateAutoQueueProgressUI();
            updateUI();
            if (settings.autoQueue) checkAutoQueue();
        });
    };
    bindQueueHumanDelay(state.ui.chkQueueHumanDelay);
    bindQueueHumanDelay(state.ui.chkPzQueueHumanDelay);
    bindQueueMin(state.ui.inpQueueMin);
    bindQueueMax(state.ui.inpQueueMax);
    bindQueueMaxGames(state.ui.inpQueueMaxGames);
    bindQueueMin(state.ui.inpPzQueueMin);
    bindQueueMax(state.ui.inpPzQueueMax);
    bindQueueMaxGames(state.ui.inpPzQueueMaxGames);
    if (state.ui.chkAutoRematch) {
        state.ui.chkAutoRematch.onchange = (e) => {
            saveSetting("autoRematch", e.target.checked);
            if (state.ui.rowRematchOpts) state.ui.rowRematchOpts.style.display = e.target.checked ? "flex" : "none";
            if (settings.autoQueue) checkAutoQueue();
        };
    }
    shadow.querySelectorAll("#segRematchMode .seg-btn").forEach(btn => {
        btn.onclick = () => {
            const m = ["accept", "request", "both"].includes(btn.dataset.rmmode) ? btn.dataset.rmmode : "accept";
            saveSetting("autoRematchMode", m);
            shadow.querySelectorAll("#segRematchMode .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.rmmode === m));
            if (state.ui.rowRematchDecline) state.ui.rowRematchDecline.style.display = m !== "request" ? "flex" : "none";
        };
    });
    if (state.ui.inpRematchDelay) {
        state.ui.inpRematchDelay.addEventListener("change", (e) => {
            const raw = parseFloat(e.target.value);
            const v = Number.isNaN(raw) ? 1.5 : Math.min(60, Math.max(0.3, Math.round(raw * 10) / 10));
            e.target.value = v;
            saveSetting("autoRematchDelay", v);
        });
    }
    if (state.ui.inpRematchDecline) {
        const applyDecline = (raw) => {
            const v = Math.min(100, Math.max(0, Math.round(Number(raw))));
            const safe = Number.isFinite(v) ? v : 0;
            saveSetting("autoRematchDeclineChance", safe);
            if (state.ui.lblRematchDecline) state.ui.lblRematchDecline.textContent = `${safe}%`;
        };
        state.ui.inpRematchDecline.addEventListener("input", (e) => applyDecline(e.target.value));
        state.ui.inpRematchDecline.addEventListener("change", (e) => applyDecline(e.target.value));
    }
    const syncDelayInputs = () => {
        if (state.ui.inpMin) state.ui.inpMin.value = settings.minDelay;
        if (state.ui.inpMax) state.ui.inpMax.value = settings.maxDelay;
        updateCalculatedDelay();
    };
    const bindDelayMin = (el) => {
        if (!el) return;
        el.addEventListener("input", () => {
            const raw = parseFloat(el.value);
            if (!Number.isNaN(raw)) {
                saveSetting("minDelay", Math.min(180, Math.max(0, raw)));
                updateCalculatedDelay();
            }
        });
        el.addEventListener("change", () => {
            const minV = Math.min(180, Math.max(0, parseFloat(el.value) || 0));
            saveSetting("minDelay", minV);
            if (minV > (parseFloat(settings.maxDelay) || 0)) saveSetting("maxDelay", minV);
            syncDelayInputs();
        });
    };
    const bindDelayMax = (el) => {
        if (!el) return;
        el.addEventListener("input", () => {
            const raw = parseFloat(el.value);
            if (!Number.isNaN(raw)) {
                saveSetting("maxDelay", Math.min(180, Math.max(0, raw)));
                updateCalculatedDelay();
            }
        });
        el.addEventListener("change", () => {
            const maxV = Math.min(180, Math.max(0, parseFloat(el.value) || 0));
            saveSetting("maxDelay", Math.max(parseFloat(settings.minDelay) || 0, maxV));
            syncDelayInputs();
        });
    };
    bindDelayMin(state.ui.inpMin);
    bindDelayMax(state.ui.inpMax);
    updateCalculatedDelay();

    state.ui.chkMove.addEventListener("change", (e) => {
        state.ui.rowMoveKeybind.style.display = e.target.checked ? "none" : "flex";
    });

    const formatCapturedKey = (ev) => {
        if (ev.key === "Escape") return "None";
        const mods = [];
        if (ev.ctrlKey) mods.push("Ctrl");
        if (ev.altKey) mods.push("Alt");
        if (ev.shiftKey && (ev.key.length > 1 || mods.length > 0 || (ev.code && /^Key[A-Z]$/.test(ev.code)))) mods.push("Shift");
        if (ev.metaKey) mods.push("Meta");
        let base = "";
        if (ev.key === " ") base = "Space";
        else if (ev.code && /^Key([A-Z])$/.test(ev.code)) base = ev.code.slice(3);
        else if (ev.code && /^Digit([0-9])$/.test(ev.code)) base = ev.code.slice(5);
        else base = ev.key.length === 1 ? ev.key.toUpperCase() : ev.key;
        return mods.length ? `${mods.join("+")}+${base}` : (ev.key === " " ? "Space" : (base.length === 1 ? ev.key : base));
    };
    const syncKeybindLabels = (key) => {
        const lbl = (!settings[key] || settings[key] === "None") ? t("none") : settings[key];
        if (key === "moveKeybind" && state.ui.btnMoveKeybind) state.ui.btnMoveKeybind.innerText = lbl;
        if (key === "autoMoveKeybind" && state.ui.btnAutoMoveKeybind) state.ui.btnAutoMoveKeybind.innerText = lbl;
        if (key === "pzMoveKeybind" && state.ui.btnPzMoveKeybind) state.ui.btnPzMoveKeybind.innerText = lbl;
        if (key === "varMoveKeybind" && state.ui.btnVarMoveKeybind) state.ui.btnVarMoveKeybind.innerText = lbl;
        if (key === "uiKeybind") {
            if (state.ui.btnUiKeybind) state.ui.btnUiKeybind.innerText = lbl;
        }
    };
    const bindKeyButton = (btn, key) => {
        if (!btn) return;
        btn.onclick = (e) => {
            e.stopPropagation();
            if (typeof state._cancelKeybindCapture === "function") state._cancelKeybindCapture();
            state._capturingKeybind = true;
            btn.innerText = t("pressKey");
            const cleanup = () => {
                window.removeEventListener("keydown", keyHandler, true);
                state._capturingKeybind = false;
                if (state._cancelKeybindCapture === cleanup) state._cancelKeybindCapture = null;
            };
            const restoreLabel = () => syncKeybindLabels(key);
            state._cancelKeybindCapture = () => { cleanup(); restoreLabel(); };
            const keyHandler = (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
                if (["Alt", "Control", "Shift", "Meta", "AltGraph"].includes(ev.key)) return;
                cleanup();
                settings[key] = formatCapturedKey(ev);
                saveSetting(key, settings[key]);
                syncKeybindLabels(key);
                try { btn.blur(); } catch (_) {}
            };
            window.addEventListener("keydown", keyHandler, true);
        };
    };
    state._bindKeyButton = bindKeyButton;
    bindKeyButton(state.ui.btnMoveKeybind, "moveKeybind");
    bindKeyButton(state.ui.btnAutoMoveKeybind, "autoMoveKeybind");
    bindKeyButton(state.ui.btnPzMoveKeybind, "pzMoveKeybind");
    bindKeyButton(state.ui.btnVarMoveKeybind, "varMoveKeybind");
    bindKeyButton(state.ui.btnUiKeybind, "uiKeybind");
    bind(state.ui.chkVarRun, "varAutoRun", "chk");
    if (state.ui.inpVarDepth) {
        state.ui.inpVarDepth.addEventListener("input", (e) => {
            const v = Math.min(22, Math.max(1, parseInt(e.target.value, 10) || 16));
            saveSetting("varDepth", v);
            if (state.ui.lblVarDepth) state.ui.lblVarDepth.textContent = String(v);
        });
    }
    if (state.ui.chkVarMove) {
        bind(state.ui.chkVarMove, "varAutoMove", "chk");
        state.ui.chkVarMove.addEventListener("change", (e) => {
            if (state.ui.rowVarMoveKeybind) state.ui.rowVarMoveKeybind.style.display = e.target.checked ? "none" : "flex";
            if (state.ui.rowVarSimulateMouse) state.ui.rowVarSimulateMouse.style.display = e.target.checked ? "flex" : "none";
            if (!e.target.checked) {
                if (state._autoMoveTimerId) { clearTimeout(state._autoMoveTimerId); state._autoMoveTimerId = null; }
                state._moveExecSeq = (state._moveExecSeq || 0) + 1;
                SimCursor.hide();
            } else {
                triggerAutoMove();
            }
            updateUI();
        });
    }
    if (state.ui.chkVarSimulateMouse) {
        bind(state.ui.chkVarSimulateMouse, "varSimulateMouse", "chk");
        state.ui.chkVarSimulateMouse.addEventListener("change", (e) => {
            if (!e.target.checked) SimCursor.hide();
            updateUI();
        });
    }
    bind(state.ui.chkVarHumanMode, "varHumanMode", "chk");
    if (state.ui.chkVarHumanMode) {
        state.ui.chkVarHumanMode.addEventListener("change", () => updateUI());
    }
    bind(state.ui.selVarHumanPreset, "varHumanPreset", "val");
    if (state.ui.inpVarHumanTimeScale) {
        const applyVarTs = (raw) => {
            const v = getHumanTimeScale(raw);
            saveSetting("varHumanTimeScale", v);
            if (state.ui.lblVarHumanTimeScale) state.ui.lblVarHumanTimeScale.textContent = `${v.toFixed(2)}x`;
        };
        state.ui.inpVarHumanTimeScale.addEventListener("input", (e) => applyVarTs(e.target.value));
        state.ui.inpVarHumanTimeScale.addEventListener("change", (e) => applyVarTs(e.target.value));
    }
    bind(state.ui.chkVarScrambleMode, "varScrambleMode", "chk");
    if (state.ui.chkVarScrambleMode) {
        state.ui.chkVarScrambleMode.addEventListener("change", () => updateUI());
    }
    if (state.ui.inpVarScrambleSec) {
        state.ui.inpVarScrambleSec.addEventListener("change", (e) => {
            const v = Math.min(60, Math.max(1, Math.round(parseFloat(e.target.value) || 13)));
            e.target.value = v;
            saveSetting("varScrambleThresholdSec", v);
        });
    }
    if (state.ui.inpVarScrambleMin) {
        state.ui.inpVarScrambleMin.addEventListener("change", (e) => {
            const raw = parseFloat(e.target.value);
            const v = Number.isNaN(raw) ? 0.2 : Math.min(3.0, Math.max(0, Math.round(raw * 10) / 10));
            e.target.value = v;
            saveSetting("varScrambleMinDelay", v);
            if (v > (parseFloat(settings.varScrambleMaxDelay) || 0.7)) {
                saveSetting("varScrambleMaxDelay", v);
                if (state.ui.inpVarScrambleMax) state.ui.inpVarScrambleMax.value = v;
            }
        });
    }
    if (state.ui.inpVarScrambleMax) {
        state.ui.inpVarScrambleMax.addEventListener("change", (e) => {
            const minV = Math.min(3.0, Math.max(0, parseFloat(settings.varScrambleMinDelay) || 0));
            const raw = parseFloat(e.target.value);
            const v = Number.isNaN(raw) ? Math.max(minV, 0.7) : Math.min(3.0, Math.max(minV, Math.round(raw * 10) / 10));
            e.target.value = v;
            saveSetting("varScrambleMaxDelay", v);
        });
    }
    bind(state.ui.chkVarEvalBar, "varShowEvalBar", "chk");
    const syncVarDelayInputs = () => {
        if (state.ui.inpVarMin) state.ui.inpVarMin.value = settings.varMinDelay ?? 0;
        if (state.ui.inpVarMax) state.ui.inpVarMax.value = settings.varMaxDelay ?? 0;
        updateCalculatedDelay();
    };
    if (state.ui.inpVarMin) {
        state.ui.inpVarMin.addEventListener("input", () => {
            const raw = parseFloat(state.ui.inpVarMin.value);
            if (!Number.isNaN(raw)) {
                saveSetting("varMinDelay", Math.min(180, Math.max(0, raw)));
                updateCalculatedDelay();
            }
        });
        state.ui.inpVarMin.addEventListener("change", () => {
            const minV = Math.min(180, Math.max(0, parseFloat(state.ui.inpVarMin.value) || 0));
            saveSetting("varMinDelay", minV);
            if (minV > (parseFloat(settings.varMaxDelay) || 0)) saveSetting("varMaxDelay", minV);
            syncVarDelayInputs();
        });
    }
    if (state.ui.inpVarMax) {
        state.ui.inpVarMax.addEventListener("input", () => {
            const raw = parseFloat(state.ui.inpVarMax.value);
            if (!Number.isNaN(raw)) {
                saveSetting("varMaxDelay", Math.min(180, Math.max(0, raw)));
                updateCalculatedDelay();
            }
        });
        state.ui.inpVarMax.addEventListener("change", () => {
            const maxV = Math.min(180, Math.max(0, parseFloat(state.ui.inpVarMax.value) || 0));
            saveSetting("varMaxDelay", Math.max(parseFloat(settings.varMinDelay) || 0, maxV));
            syncVarDelayInputs();
        });
    }

    let pendingHideKey = "";
    const setHideConfirmStatus = (msg, col = "var(--bot-t-sec)") => {
        const el = state.ui.lblHideConfirmStatus;
        if (!el) return;
        el.textContent = msg;
        el.style.color = col;
    };
    const closeHideConfirm = () => {
        if (typeof state._cancelKeybindCapture === "function") state._cancelKeybindCapture();
        pendingHideKey = "";
        if (state.ui.chkHideMainUi) state.ui.chkHideMainUi.checked = !state.uiVisible;
        closeModalOv(state.ui.hideUiConfirmModalOv);
    };
    const openHideConfirm = () => {
        if (typeof state._cancelKeybindCapture === "function") state._cancelKeybindCapture();
        pendingHideKey = "";
        if (state.ui.btnHideConfirmKey) state.ui.btnHideConfirmKey.innerText = t("hideConfirmSetBtn");
        if (state.ui.btnHideConfirmOk) state.ui.btnHideConfirmOk.disabled = true;
        setHideConfirmStatus(t("hideConfirmHint"), "var(--bot-t-sec)");
        openModalOv(state.ui.hideUiConfirmModalOv);
    };
    const requestHideMainUi = () => {
        if (settings.hideUiConfirmed) {
            state.uiVisible = false;
            saveSetting("uiHidden", true);
            if (typeof state._applyUiVisibility === "function") state._applyUiVisibility();
            return;
        }
        openHideConfirm();
    };
    state._requestHideMainUi = requestHideMainUi;
    state._applyHideConfirmCapturedKey = (captured) => {
        const val = String(captured || "").trim();
        if (!val || val.toLowerCase() === "none") {
            pendingHideKey = "";
            if (state.ui.btnHideConfirmKey) state.ui.btnHideConfirmKey.innerText = t("hideConfirmSetBtn");
            if (state.ui.btnHideConfirmOk) state.ui.btnHideConfirmOk.disabled = true;
            setHideConfirmStatus(t("hideConfirmNeedKey"), "#d29922");
            return false;
        }
        if (val.toLowerCase() === "alt+h") {
            pendingHideKey = "";
            if (state.ui.btnHideConfirmKey) state.ui.btnHideConfirmKey.innerText = t("hideConfirmSetBtn");
            if (state.ui.btnHideConfirmOk) state.ui.btnHideConfirmOk.disabled = true;
            setHideConfirmStatus(t("hideConfirmSameAltH"), "#d29922");
            return false;
        }
        pendingHideKey = val;
        if (state.ui.btnHideConfirmKey) state.ui.btnHideConfirmKey.innerText = pendingHideKey;
        if (state.ui.btnHideConfirmOk) state.ui.btnHideConfirmOk.disabled = false;
        setHideConfirmStatus(t("hideConfirmReady"), "#3fb950");
        return true;
    };
    if (state.ui.btnHideConfirmKey) {
        state.ui.btnHideConfirmKey.onclick = (e) => {
            e.stopPropagation();
            if (typeof state._cancelKeybindCapture === "function") state._cancelKeybindCapture();
            state._capturingKeybind = true;
            state.ui.btnHideConfirmKey.innerText = t("pressKey");
            const cleanup = () => {
                window.removeEventListener("keydown", keyHandler, true);
                state._capturingKeybind = false;
                if (state._cancelKeybindCapture === cleanup) state._cancelKeybindCapture = null;
            };
            const restoreLabel = () => {
                if (state.ui.btnHideConfirmKey) state.ui.btnHideConfirmKey.innerText = pendingHideKey || t("hideConfirmSetBtn");
            };
            state._cancelKeybindCapture = () => { cleanup(); restoreLabel(); };
            const keyHandler = (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
                if (["Alt", "Control", "Shift", "Meta", "AltGraph"].includes(ev.key)) return;
                cleanup();
                state._applyHideConfirmCapturedKey(formatCapturedKey(ev));
                try { state.ui.btnHideConfirmKey.blur(); } catch (_) {}
            };
            window.addEventListener("keydown", keyHandler, true);
        };
    }
    if (state.ui.btnHideConfirmOk) {
        state.ui.btnHideConfirmOk.onclick = () => {
            if (!pendingHideKey || pendingHideKey.toLowerCase() === "none" || pendingHideKey.toLowerCase() === "alt+h") {
                setHideConfirmStatus(t("hideConfirmNeedKey"), "#d29922");
                return;
            }
            if (typeof state._cancelKeybindCapture === "function") state._cancelKeybindCapture();
            saveSetting("uiKeybind", pendingHideKey);
            saveSetting("hideUiConfirmed", true);
            syncKeybindLabels("uiKeybind");
            pendingHideKey = "";
            closeModalOv(state.ui.hideUiConfirmModalOv);
            state.uiVisible = false;
            saveSetting("uiHidden", true);
            if (typeof state._applyUiVisibility === "function") state._applyUiVisibility();
        };
    }
    if (state.ui.btnHideConfirmCancel) state.ui.btnHideConfirmCancel.onclick = closeHideConfirm;
    if (state.ui.hideUiConfirmClose) state.ui.hideUiConfirmClose.onclick = closeHideConfirm;
    if (state.ui.hideUiConfirmModalOv) state.ui.hideUiConfirmModalOv.onclick = (e) => {
        if (e.target === state.ui.hideUiConfirmModalOv) closeHideConfirm();
    };

    if (state.ui.chkPzMove) state.ui.chkPzMove.onchange = (e) => {
        saveSetting("pzAutoMove", e.target.checked);
        if (state.ui.rowPzSimulateMouse) state.ui.rowPzSimulateMouse.style.display = e.target.checked ? "flex" : "none";
        if (state.ui.rowPzMoveKeybind) state.ui.rowPzMoveKeybind.style.display = e.target.checked ? "none" : "flex";
        if (!e.target.checked) SimCursor.hide();
        if (e.target.checked) triggerAutoMove();
        updateUI();
    };
    if (state.ui.chkPzSimulateMouse) {
        bind(state.ui.chkPzSimulateMouse, "pzSimulateMouse", "chk");
        state.ui.chkPzSimulateMouse.addEventListener("change", (e) => {
            if (!e.target.checked) SimCursor.hide();
            updateUI();
        });
    }
    if (state.ui.segPzSpeed) {
        state.ui.segPzSpeed.querySelectorAll(".seg-btn").forEach(btn => {
            btn.onclick = () => {
                const spd = btn.dataset.pzspd || "medium";
                saveSetting("pzSpeed", spd);
                state.ui.segPzSpeed.querySelectorAll(".seg-btn").forEach(b => b.classList.toggle("active", b.dataset.pzspd === spd));
                updateUI();
            };
        });
    }
    if (state.ui.chkPzBarelyBeat) state.ui.chkPzBarelyBeat.onchange = (e) => { saveSetting("pzBarelyBeat", e.target.checked); updateUI(); };
    if (state.ui.chkPzStopRating) state.ui.chkPzStopRating.onchange = (e) => {
        saveSetting("pzStopRatingEnabled", e.target.checked);
        if (state.ui.rowPzStopRatingVal) state.ui.rowPzStopRatingVal.style.display = (isLichessTrainingPage() && e.target.checked) ? "flex" : "none";
        if (isPzStopRatingReached()) {
            if (state._autoMoveTimerId) { clearTimeout(state._autoMoveTimerId); state._autoMoveTimerId = null; }
            state.currentBestMove = null;
            state.pendingManualMove = false;
            Visuals.removeByType('bestmove');
            PV.clear();
        } else if (isLichessTrainingPage()) {
            state.lastSanitizedBoardFEN = "";
        }
        updateUI();
    };
    if (state.ui.inpPzStopRating) {
        state.ui.inpPzStopRating.addEventListener("input", (e) => {
            const v = parseInt(e.target.value, 10);
            if (!Number.isNaN(v) && v >= 400 && v <= 5000) {
                saveSetting("pzStopRating", v);
                if (!isPzStopRatingReached() && isLichessTrainingPage()) state.lastSanitizedBoardFEN = "";
                updateUI();
            }
        });
        state.ui.inpPzStopRating.addEventListener("change", (e) => {
            const v = Math.min(5000, Math.max(400, parseInt(e.target.value, 10) || 3999));
            e.target.value = v;
            saveSetting("pzStopRating", v);
            if (isPzStopRatingReached()) {
                if (state._autoMoveTimerId) { clearTimeout(state._autoMoveTimerId); state._autoMoveTimerId = null; }
                state.currentBestMove = null;
                state.pendingManualMove = false;
                Visuals.removeByType('bestmove');
                PV.clear();
            } else if (isLichessTrainingPage()) {
                state.lastSanitizedBoardFEN = "";
            }
            updateUI();
        });
    }
    if (state.ui.chkPzQueue) state.ui.chkPzQueue.onchange = (e) => {
        saveSetting("autoQueue", e.target.checked);
        if (state.ui.chkQueue) state.ui.chkQueue.checked = e.target.checked;
        if (state.ui.rowPzQueueDelay) state.ui.rowPzQueueDelay.style.display = (e.target.checked && !settings.collapsedSubpanels?.queue) ? "flex" : "none";
        toggleAutoQueue();
        updateUI();
    };
}

Object.assign(exports, { bindMainControls });
