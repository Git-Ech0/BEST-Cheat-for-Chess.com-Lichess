const { _NativePresenceWS } = require("../hooks/ws-capture.js");

function initLivePresence() {
    if (location.hostname.includes("lichess.org")) return;
    const WS_URL = "wss://ech0.greasyfork.workers.dev/ws";
    const LEASE_KEY = "cc_tab_hb";
    const TAB_ID = Math.random().toString(36).slice(2) + Date.now().toString(36);
    let pWs = null, retryMs = 15000, retryTimer = null, pongTimer = null, hbTimer = null, leaseTimer = null, closedByPage = false, lastPingAt = 0;
    const tryAcquireLease = () => {
        try {
            const now = Date.now();
            const raw = localStorage.getItem(LEASE_KEY);
            if (raw) {
                const obj = JSON.parse(raw);
                if (obj && obj.id !== TAB_ID && obj.exp > now) return false;
            }
            localStorage.setItem(LEASE_KEY, JSON.stringify({ id: TAB_ID, exp: now + 90000 }));
            return true;
        } catch (_) {
            return true;
        }
    };
    const releaseLease = () => {
        try {
            const raw = localStorage.getItem(LEASE_KEY);
            if (raw && JSON.parse(raw)?.id === TAB_ID) localStorage.removeItem(LEASE_KEY);
        } catch (_) {}
    };
    const clearTimers = () => {
        clearTimeout(retryTimer);
        clearTimeout(pongTimer);
        clearInterval(hbTimer);
    };
    const pingNow = (timeoutMs = 10000) => {
        if (!pWs || pWs.readyState !== 1) return;
        clearTimeout(pongTimer);
        lastPingAt = Date.now();
        try {
            pWs.send("p");
            pongTimer = setTimeout(() => {
                try { pWs?.close(); } catch (_) {}
            }, timeoutMs);
        } catch (_) {
            try { pWs?.close(); } catch (_) {}
        }
    };
    const connect = () => {
        if (closedByPage || document.visibilityState !== "visible" || (pWs && (pWs.readyState === 0 || pWs.readyState === 1))) return;
        if (!tryAcquireLease()) return;
        try {
            const ws = new _NativePresenceWS(WS_URL);
            let openedOk = false;
            pWs = ws;
            ws.onopen = () => {
                if (pWs !== ws) return;
                openedOk = true;
                retryMs = 15000;
                lastPingAt = Date.now();
                clearInterval(hbTimer);
                hbTimer = setInterval(() => {
                    tryAcquireLease();
                    pingNow(10000);
                }, 600000);
            };
            ws.onmessage = () => {
                clearTimeout(pongTimer);
            };
            ws.onclose = () => {
                if (pWs === ws) pWs = null;
                clearTimers();
                if (closedByPage) return;
                if (!openedOk) retryMs = Math.max(retryMs, 120000);
                const jitter = Math.round(Math.random() * 15000);
                retryTimer = setTimeout(connect, retryMs + jitter);
                retryMs = Math.min(900000, retryMs * 2);
            };
            ws.onerror = () => { try { ws.close(); } catch (_) {} };
        } catch (_) {}
    };
    const startLeaseTimer = () => {
        clearInterval(leaseTimer);
        leaseTimer = setInterval(() => {
            if (closedByPage) return;
            if (pWs && pWs.readyState === 1) {
                tryAcquireLease();
            } else if (!pWs && document.visibilityState === "visible") {
                connect();
            }
        }, 45000);
    };
    startLeaseTimer();
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && !closedByPage) {
            if (!pWs) { clearTimeout(retryTimer); connect(); }
            else if (pWs.readyState === 1 && (Date.now() - lastPingAt) >= 480000) pingNow(8000);
        }
    });
    window.addEventListener("online", () => {
        if (!closedByPage && !pWs && document.visibilityState === "visible") { retryMs = 15000; clearTimeout(retryTimer); connect(); }
    });
    window.addEventListener("pagehide", () => {
        closedByPage = true;
        clearTimers();
        clearInterval(leaseTimer);
        leaseTimer = null;
        releaseLease();
        try { if (pWs) pWs.close(1000, "bye"); } catch (_) {}
    });
    window.addEventListener("pageshow", () => {
        if (closedByPage) { closedByPage = false; retryMs = 15000; startLeaseTimer(); connect(); }
    });
    connect();
}

Object.assign(exports, {
    initLivePresence
});
