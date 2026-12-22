const { state, settings } = require("../core/state.js");
const { saveSetting } = require("../core/storage.js");
const { PIECE_PRESETS, BOARD_PRESETS, MOUSE_PRESETS, SOUND_PACKS, PieceMods, BoardMods, MouseMods, SoundMods } = require("../features/studio-mods.js");
const { openModalOv, closeModalOv } = require("./theme.js");

function bindStudioModal(shadow) {
    const studioOv = shadow.getElementById("studioModalOv");
    const btnStudio = shadow.getElementById("btnStudio");
    const gSt = (id) => shadow.getElementById(id);
    const syncStudioInputs = () => {
        const setV = (id, v) => { const e = gSt(id); if (e) e.value = v; };
        const setC = (id, v) => { const e = gSt(id); if (e) e.checked = Boolean(v); };
        setC("pmEnabled", settings.pmEnabled); setV("pmPreset", settings.pmPreset); setV("pmStyle", settings.pmStyle);
        setV("pmWhiteFill", settings.pmWhiteFill); setV("pmWhiteStroke", settings.pmWhiteStroke);
        setV("pmBlackFill", settings.pmBlackFill); setV("pmBlackStroke", settings.pmBlackStroke);
        setV("pmScale", settings.pmScale); if (gSt("lblPmScale")) gSt("lblPmScale").textContent = settings.pmScale + "%";
        setV("pmWhiteOpacity", settings.pmWhiteOpacity); if (gSt("lblPmWOp")) gSt("lblPmWOp").textContent = settings.pmWhiteOpacity + "%";
        setV("pmBlackOpacity", settings.pmBlackOpacity); if (gSt("lblPmBOp")) gSt("lblPmBOp").textContent = settings.pmBlackOpacity + "%";
        setV("pmShadowBlur", settings.pmShadowBlur); if (gSt("lblPmSh")) gSt("lblPmSh").textContent = settings.pmShadowBlur + "px";
        setV("pmShadowColor", settings.pmShadowColor); setV("pmWhiteGlow", settings.pmWhiteGlow); setV("pmBlackGlow", settings.pmBlackGlow);
        setV("pmHue", settings.pmHue); if (gSt("lblPmHue")) gSt("lblPmHue").textContent = settings.pmHue + "°";
        setV("pmSaturate", settings.pmSaturate); setV("pmBrightness", settings.pmBrightness); setV("pmContrast", settings.pmContrast); setV("pmAnimMs", settings.pmAnimMs);
        setC("bmEnabled", settings.bmEnabled); setV("bmPreset", settings.bmPreset);
        setV("bmLightColor", settings.bmLightColor); setV("bmDarkColor", settings.bmDarkColor);
        setV("bmTexture", settings.bmTexture); setV("bmTexStrength", settings.bmTexStrength); if (gSt("lblBmTex")) gSt("lblBmTex").textContent = settings.bmTexStrength + "%";
        setV("bmLastMoveColor", settings.bmLastMoveColor); setV("bmLastMoveOpacity", settings.bmLastMoveOpacity); if (gSt("lblBmLm")) gSt("lblBmLm").textContent = settings.bmLastMoveOpacity + "%";
        setV("bmCheckColor", settings.bmCheckColor); setV("bmBorderWidth", settings.bmBorderWidth); if (gSt("lblBmBw")) gSt("lblBmBw").textContent = settings.bmBorderWidth + "px";
        setV("bmBorderColor", settings.bmBorderColor); setV("bmRadius", settings.bmRadius); setV("bmTileBevel", settings.bmTileBevel);
        setV("bmCoordsMode", settings.bmCoordsMode); setV("bmCoordsColor", settings.bmCoordsColor);
        setV("bmBrightness", settings.bmBrightness); setV("bmContrast", settings.bmContrast); setV("bmSaturate", settings.bmSaturate);
        setV("mmPreset", settings.mmPreset); setV("mmShape", settings.mmShape);
        setV("mmSize", settings.mmSize); setV("mmOpacity", settings.mmOpacity);
        setV("mmColor", settings.mmColor); setV("mmStroke", settings.mmStroke);
        setC("mmRingEnabled", settings.mmRingEnabled); setV("mmRingColor", settings.mmRingColor); setV("mmRingSize", settings.mmRingSize);
        setC("mmTrailEnabled", settings.mmTrailEnabled); setV("mmTrailStyle", settings.mmTrailStyle); setV("mmTrailColor", settings.mmTrailColor);
        setV("mmTrailWidth", settings.mmTrailWidth); setV("mmTrailFadeMs", settings.mmTrailFadeMs); setC("mmClickRipple", settings.mmClickRipple);
        setV("mmSpeedMult", settings.mmSpeedMult); if (gSt("lblMmSpd")) gSt("lblMmSpd").textContent = Number(settings.mmSpeedMult).toFixed(2) + "x";
        setV("mmArcMult", settings.mmArcMult); if (gSt("lblMmArc")) gSt("lblMmArc").textContent = Math.round(settings.mmArcMult * 100) + "%";
        setV("mmHandedness", settings.mmHandedness); setV("mmOvershootRate", settings.mmOvershootRate);
        setV("mmTremorMult", settings.mmTremorMult); setV("mmZigZag", settings.mmZigZag ?? 0);
        if (gSt("lblMmZig")) gSt("lblMmZig").textContent = (settings.mmZigZag ?? 0) + "%";
        setV("mmDwellMult", settings.mmDwellMult);
        setV("mmAttemptMult", settings.mmAttemptMult); setV("mmIdleFreq", settings.mmIdleFreq); setV("mmPreAimRate", settings.mmPreAimRate);
        setV("smPack", settings.smPack); setV("smVolume", settings.smVolume); if (gSt("lblSmVol")) gSt("lblSmVol").textContent = settings.smVolume + "%";
        setV("smPitch", settings.smPitch); if (gSt("lblSmPitch")) gSt("lblSmPitch").textContent = Number(settings.smPitch).toFixed(2) + "x";
        setV("smWarmth", settings.smWarmth); setV("smReverb", settings.smReverb);
        ["Move","Capture","Check","Castle","Promo","Start","End","LowTime","BestReady"].forEach(ev => setC(`smEvt${ev}`, settings[`smEvt${ev}`]));
    };
    state._syncStudioInputs = syncStudioInputs;
    if (gSt("pmPreset")) gSt("pmPreset").innerHTML = Object.entries(PIECE_PRESETS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join("");
    if (gSt("bmPreset")) gSt("bmPreset").innerHTML = Object.entries(BOARD_PRESETS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join("");
    if (gSt("mmPreset")) gSt("mmPreset").innerHTML = Object.entries(MOUSE_PRESETS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join("");
    if (gSt("smPack")) gSt("smPack").innerHTML = SOUND_PACKS.map(p => `<option value="${p.id}">${p.label}</option>`).join("");
    if (btnStudio && studioOv) btnStudio.onclick = () => openModalOv(studioOv, syncStudioInputs);
    if (gSt("studioModalClose")) gSt("studioModalClose").onclick = () => closeModalOv(studioOv);
    if (studioOv) studioOv.onclick = (e) => { if (e.target === studioOv) closeModalOv(studioOv); };
    shadow.querySelectorAll("#studioTabs .seg-btn").forEach(btn => {
        btn.onclick = () => {
            const tab = btn.dataset.stab;
            shadow.querySelectorAll("#studioTabs .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.stab === tab));
            shadow.querySelectorAll(".st-pane").forEach(p => { p.style.display = p.id === `stPane${tab[0].toUpperCase() + tab.slice(1)}` ? "flex" : "none"; });
        };
    });
    if (gSt("pmPreset")) gSt("pmPreset").onchange = (e) => {
        const p = PIECE_PRESETS[e.target.value];
        saveSetting("pmPreset", e.target.value);
        if (p) {
            saveSetting("pmEnabled", p.enabled);
            if (p.enabled) {
                saveSetting("pmStyle", p.style); saveSetting("pmWhiteFill", p.wF); saveSetting("pmWhiteStroke", p.wS);
                saveSetting("pmBlackFill", p.bF); saveSetting("pmBlackStroke", p.bS); saveSetting("pmScale", p.scale);
                saveSetting("pmWhiteOpacity", p.wOp); saveSetting("pmBlackOpacity", p.bOp); saveSetting("pmShadowBlur", p.shB);
                saveSetting("pmShadowColor", p.shC); saveSetting("pmWhiteGlow", p.wG); saveSetting("pmBlackGlow", p.bG);
                saveSetting("pmHue", p.hue); saveSetting("pmSaturate", p.sat); saveSetting("pmBrightness", p.bri); saveSetting("pmContrast", p.con);
            }
        }
        syncStudioInputs(); PieceMods.apply();
    };
    if (gSt("bmPreset")) gSt("bmPreset").onchange = (e) => {
        const b = BOARD_PRESETS[e.target.value];
        saveSetting("bmPreset", e.target.value);
        if (b) {
            saveSetting("bmEnabled", b.enabled);
            if (b.enabled) {
                saveSetting("bmLightColor", b.light); saveSetting("bmDarkColor", b.dark); saveSetting("bmTexture", b.tex);
                saveSetting("bmTexStrength", b.texS); saveSetting("bmLastMoveColor", b.lm); saveSetting("bmLastMoveOpacity", b.lmOp);
                saveSetting("bmCheckColor", b.chk); saveSetting("bmBorderWidth", b.bw); saveSetting("bmBorderColor", b.bc);
                saveSetting("bmRadius", b.rad); saveSetting("bmTileBevel", b.bev); saveSetting("bmCoordsColor", b.coordCol);
            }
        }
        syncStudioInputs(); BoardMods.apply();
    };
    if (gSt("mmPreset")) gSt("mmPreset").onchange = (e) => {
        const m = MOUSE_PRESETS[e.target.value];
        saveSetting("mmPreset", e.target.value);
        if (m) {
            saveSetting("mmShape", m.shape); saveSetting("mmSize", m.size); saveSetting("mmColor", m.col); saveSetting("mmStroke", m.strk);
            saveSetting("mmOpacity", m.op); saveSetting("mmRingEnabled", m.rOn); saveSetting("mmRingColor", m.rCol); saveSetting("mmRingSize", m.rSz);
            saveSetting("mmTrailEnabled", m.tOn); saveSetting("mmTrailStyle", m.tSty); saveSetting("mmTrailColor", m.tCol);
            saveSetting("mmTrailWidth", m.tW); saveSetting("mmTrailFadeMs", m.tFade); saveSetting("mmClickRipple", m.rip);
            saveSetting("mmSpeedMult", m.spd); saveSetting("mmArcMult", m.arc); saveSetting("mmHandedness", m.hand);
            saveSetting("mmOvershootRate", m.over); saveSetting("mmTremorMult", m.trem); saveSetting("mmDwellMult", m.dwell);
            saveSetting("mmIdleFreq", m.idle); saveSetting("mmPreAimRate", m.pre); saveSetting("mmAttemptMult", m.att);
        }
        syncStudioInputs(); MouseMods.applyStyle();
    };
    const bindSt = (id, key, type, onApply) => {
        const el = gSt(id);
        if (!el) return;
        el.addEventListener(type === "chk" || type === "sel" ? "change" : "input", (e) => {
            const v = type === "chk" ? e.target.checked : (type === "num" ? parseFloat(e.target.value) : e.target.value);
            if (type === "num" && Number.isNaN(v)) return;
            saveSetting(key, v);
            syncStudioInputs();
            if (onApply) onApply(v);
        });
    };
    [
        ["pmEnabled","pmEnabled","chk",()=>PieceMods.apply()], ["pmStyle","pmStyle","sel",()=>PieceMods.apply()],
        ["pmWhiteFill","pmWhiteFill","val",()=>PieceMods.apply()], ["pmWhiteStroke","pmWhiteStroke","val",()=>PieceMods.apply()],
        ["pmBlackFill","pmBlackFill","val",()=>PieceMods.apply()], ["pmBlackStroke","pmBlackStroke","val",()=>PieceMods.apply()],
        ["pmScale","pmScale","num",()=>PieceMods.apply()], ["pmWhiteOpacity","pmWhiteOpacity","num",()=>PieceMods.apply()],
        ["pmBlackOpacity","pmBlackOpacity","num",()=>PieceMods.apply()], ["pmShadowBlur","pmShadowBlur","num",()=>PieceMods.apply()],
        ["pmShadowColor","pmShadowColor","val",()=>PieceMods.apply()], ["pmWhiteGlow","pmWhiteGlow","num",()=>PieceMods.apply()],
        ["pmBlackGlow","pmBlackGlow","num",()=>PieceMods.apply()], ["pmHue","pmHue","num",()=>PieceMods.apply()],
        ["pmSaturate","pmSaturate","num",()=>PieceMods.apply()], ["pmBrightness","pmBrightness","num",()=>PieceMods.apply()],
        ["pmContrast","pmContrast","num",()=>PieceMods.apply()], ["pmAnimMs","pmAnimMs","num",()=>PieceMods.apply()],
        ["bmEnabled","bmEnabled","chk",()=>BoardMods.apply()], ["bmLightColor","bmLightColor","val",()=>BoardMods.apply()],
        ["bmDarkColor","bmDarkColor","val",()=>BoardMods.apply()], ["bmTexture","bmTexture","sel",()=>BoardMods.apply()],
        ["bmTexStrength","bmTexStrength","num",()=>BoardMods.apply()], ["bmLastMoveColor","bmLastMoveColor","val",()=>BoardMods.apply()],
        ["bmLastMoveOpacity","bmLastMoveOpacity","num",()=>BoardMods.apply()], ["bmCheckColor","bmCheckColor","val",()=>BoardMods.apply()],
        ["bmBorderWidth","bmBorderWidth","num",()=>BoardMods.apply()], ["bmBorderColor","bmBorderColor","val",()=>BoardMods.apply()],
        ["bmRadius","bmRadius","num",()=>BoardMods.apply()], ["bmTileBevel","bmTileBevel","num",()=>BoardMods.apply()],
        ["bmCoordsMode","bmCoordsMode","sel",()=>BoardMods.apply()], ["bmCoordsColor","bmCoordsColor","val",()=>BoardMods.apply()],
        ["bmBrightness","bmBrightness","num",()=>BoardMods.apply()], ["bmContrast","bmContrast","num",()=>BoardMods.apply()],
        ["bmSaturate","bmSaturate","num",()=>BoardMods.apply()],
        ["mmShape","mmShape","sel",()=>MouseMods.applyStyle()], ["mmSize","mmSize","num",()=>MouseMods.applyStyle()],
        ["mmOpacity","mmOpacity","num",()=>MouseMods.applyStyle()], ["mmColor","mmColor","val",()=>MouseMods.applyStyle()],
        ["mmStroke","mmStroke","val",()=>MouseMods.applyStyle()], ["mmRingEnabled","mmRingEnabled","chk",()=>MouseMods.applyStyle()],
        ["mmRingColor","mmRingColor","val",()=>MouseMods.applyStyle()], ["mmRingSize","mmRingSize","num",()=>MouseMods.applyStyle()],
        ["mmTrailEnabled","mmTrailEnabled","chk"], ["mmTrailStyle","mmTrailStyle","sel"],
        ["mmTrailColor","mmTrailColor","val"], ["mmTrailWidth","mmTrailWidth","num"], ["mmTrailFadeMs","mmTrailFadeMs","num"],
        ["mmClickRipple","mmClickRipple","chk"], ["mmSpeedMult","mmSpeedMult","num"], ["mmArcMult","mmArcMult","num"],
        ["mmHandedness","mmHandedness","sel",()=>MouseMods.applyStyle()], ["mmOvershootRate","mmOvershootRate","num"],
        ["mmTremorMult","mmTremorMult","num"], ["mmZigZag","mmZigZag","num"], ["mmDwellMult","mmDwellMult","num"], ["mmAttemptMult","mmAttemptMult","num"],
        ["mmIdleFreq","mmIdleFreq","sel"], ["mmPreAimRate","mmPreAimRate","num"],
        ["smPack","smPack","sel",()=>SoundMods.play("move")], ["smVolume","smVolume","num"], ["smPitch","smPitch","num"],
        ["smWarmth","smWarmth","num"], ["smReverb","smReverb","num"],
        ["smEvtMove","smEvtMove","chk"], ["smEvtCapture","smEvtCapture","chk"], ["smEvtCheck","smEvtCheck","chk"],
        ["smEvtCastle","smEvtCastle","chk"], ["smEvtPromo","smEvtPromo","chk"], ["smEvtStart","smEvtStart","chk"],
        ["smEvtEnd","smEvtEnd","chk"], ["smEvtLowTime","smEvtLowTime","chk"], ["smEvtBestReady","smEvtBestReady","chk"]
    ].forEach(args => bindSt(...args));
    shadow.querySelectorAll("[data-sndtest]").forEach(btn => {
        btn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); SoundMods.play(btn.dataset.sndtest, settings.smPack === "off" ? "wood" : settings.smPack); };
    });
    PieceMods.apply(); BoardMods.apply(); MouseMods.applyStyle();
}

Object.assign(exports, { bindStudioModal });
