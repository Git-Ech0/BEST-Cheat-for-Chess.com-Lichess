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

    formatUciSemantic(uci, fen = "") {
        if (!uci || typeof uci !== "string" || uci.length < 4 || !fen) return "";
        try {
            const cm = new ChessMini(fen);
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
            const actor = isWhiteMover === !myIsBlack ? "your" : "opponent's";

            // Relative to viewer's bottom-up board orientation
            const dfView = myIsBlack ? (ff - tf) : (tf - ff);
            const drView = myIsBlack ? (tr - fr) : (fr - tr);
            const dirs = [];
            if (drView > 0) dirs.push(`forward ${drView}`);
            else if (drView < 0) dirs.push(`back ${Math.abs(drView)}`);
            if (dfView > 0) dirs.push(`right ${dfView}`);
            else if (dfView < 0) dirs.push(`left ${Math.abs(dfView)}`);
            const dirPhrase = dirs.join(", ");

            const san = cm.uciToSAN(uci) || "";
            let suffix = "";
            if (san.endsWith("#")) suffix = ", checkmate";
            else if (san.endsWith("+")) suffix = ", check";

            if (pChar === "k" && Math.abs(tf - ff) === 2) {
                const side = tf > ff ? "kingside" : "queenside";
                const kDir = dfView > 0 ? "right" : "left";
                return `Castle ${side} — ${actor} king moves 2 squares ${kDir}, rook jumps over${suffix}`;
            }

            const promoPart = uci.length > 4
                ? `, promoting to ${PIECE_WORDS[uci[4].toUpperCase()] || uci[4].toUpperCase()}`
                : "";
            const pieceLabel = pChar === "p" ? `${actor} ${fromSq[0]}-file pawn` : `${actor} ${pieceName}`;

            if (isEP) {
                return `Move ${pieceLabel} ${dirPhrase}, capturing en passant on ${toSq}${suffix}`;
            }
            if (isCapture) {
                return `Move ${pieceLabel} ${dirPhrase}, taking the ${capName} on ${toSq}${promoPart}${suffix}`;
            }
            return `Move ${pieceLabel} ${dirPhrase} to ${toSq}${promoPart}${suffix}`;
        } catch (_) {
            return "";
        }
    },

    formatUciForSpeech(uci, fen = "") {
        if (!uci || typeof uci !== "string" || uci.length < 4) return "";
        if ((settings.moveAudioStyle || "standard") === "semantic" && fen) {
            const sem = this.formatUciSemantic(uci, fen);
            if (sem) return sem;
        }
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
        if ((settings.moveAudioStyle || "standard") === "semantic") {
            this.speak("Move your knight forward 2, left 1, taking the pawn on f3, check");
        } else {
            this.speak("Knight takes f3, check");
        }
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