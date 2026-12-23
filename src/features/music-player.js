const { state, settings } = require("../core/state.js");
const { _pageWin } = require("../core/config.js");
const { saveSetting } = require("../core/storage.js");
const gmRequest = (...args) => require("../engines/cache-download.js").gmRequest(...args);
const triggerTransientAnim = (...args) => require("../ui/theme.js").triggerTransientAnim(...args);
const openModalOv = (...args) => require("../ui/theme.js").openModalOv(...args);
const closeModalOv = (...args) => require("../ui/theme.js").closeModalOv(...args);
const { t, escapeHtml } = require("../i18n/index.js");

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
