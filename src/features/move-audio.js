const { state, settings } = require("../core/state.js");
const { _pageWin, isPuzzlePage } = require("../core/config.js");
const { ChessMini } = require("../chess/chess-mini.js");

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