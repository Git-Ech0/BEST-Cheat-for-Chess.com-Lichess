const { state, settings } = require("../core/state.js");
const { _pageWin, isPuzzlePage } = require("../core/config.js");
const { ChessMini } = require("../chess/chess-mini.js");

const PIECE_WORDS = {
    K: "King",
    Q: "Queen",
    R: "Rook",
    B: "Bishop",
    N: "Knight"
};

const MoveAudio = {
    _lastBestKey: "",
    _lastPlayedKey: "",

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

    prime() {
        const synth = this.getSynth();
        const Utt = this.getUtteranceCtor();
        if (!synth || !Utt) return;
        try {
            if (synth.paused) synth.resume();
            const u = new Utt(" ");
            u.volume = 0;
            u.rate = 1.5;
            synth.speak(u);
        } catch (_) {}
    },

    formatUciForSpeech(uci, fen = "") {
        if (!uci || typeof uci !== "string" || uci.length < 4) return "";
        let san = "";
        if (fen) {
            try {
                const cm = new ChessMini(fen);
                san = cm.uciToSAN(uci) || "";
            } catch (_) {}
        }
        if (!san || san === uci) {
            const base = `${uci.slice(0, 2).toUpperCase()} to ${uci.slice(2, 4).toUpperCase()}`;
            if (uci.length > 4) {
                const pWord = PIECE_WORDS[uci[4].toUpperCase()] || uci[4].toUpperCase();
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
            promo = `, promotes to ${PIECE_WORDS[pm[1].toUpperCase()] || pm[1]}`;
            s = s.slice(0, -2);
        }

        const pmMatch = s.match(/^([KQRBN])([a-h]?[1-8]?)(x?)([a-h][1-8])$/);
        if (pmMatch) {
            const [, piece, disambig, cap, dest] = pmMatch;
            const pWord = PIECE_WORDS[piece];
            const disPart = disambig ? ` ${disambig === "a" ? "A" : disambig}` : "";
            const actPart = cap ? " takes " : (disambig ? " to " : " ");
            return `${pWord}${disPart}${actPart}${dest}${promo}${suffix}`.replace(/\s+/g, " ").trim();
        }

        const isCapture = s.includes("x");
        s = s.replace(/x/g, " takes ");

        const first = s[0];
        if (PIECE_WORDS[first]) {
            s = `${PIECE_WORDS[first]} ${s.slice(1)}`;
        } else if (first === "a" && isCapture) {
            s = "A" + s.slice(1);
        }

        s = s.replace(/\s+/g, " ").trim();
        return s + promo + suffix;
    },

    speak(text, opts = {}) {
        if (!text) return false;
        const synth = this.getSynth();
        const Utt = this.getUtteranceCtor();
        if (!synth || !Utt) return false;
        try {
            if (opts.cancel !== false) synth.cancel();
            if (synth.paused) synth.resume();
            const u = new Utt(String(text));
            u.lang = "en-US";
            const rate = Number(settings.moveAudioRate);
            u.rate = Number.isFinite(rate) ? Math.max(0.7, Math.min(1.6, rate)) : 1.0;
            const vol = Number(settings.moveAudioVolume);
            u.volume = Number.isFinite(vol) ? Math.max(0.1, Math.min(1.0, vol)) : 0.9;
            synth.speak(u);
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
        if (phrase) this.speak(phrase, { cancel: mode !== "both" });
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
        this.speak("Knight takes f3, check");
    },

    resetKeys() {
        this._lastBestKey = "";
        this._lastPlayedKey = "";
    },

    stop() {
        const synth = this.getSynth();
        try { synth?.cancel?.(); } catch (_) {}
    }
};

Object.assign(exports, { MoveAudio });