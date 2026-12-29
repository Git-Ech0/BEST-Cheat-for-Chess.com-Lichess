const { state } = require("../core/state.js");
const { revokeEngineBlobUrls } = require("./engine-core.js");
const { ORT_WASM_BIN_KEY, readCache, writeCache, deleteCache, toExactArrayBuffer, registerLocalDlHandle, xhrBinary, updateProgressUI, gmFetchTextPromise } = require("./cache-download.js");

function _saveSlimOrtBundle(db, slimBundle, rawWasmBuf, cacheKey = "maia3_js_bundle_v020_ort1220_r5") {
    // Store the ~10.8MB ORT WASM binary separately (OPFS / chunked IDB) so iOS Safari never has to clone a giant ArrayBuffer nested inside a JS object.
    const metaBundle = { ...slimBundle, hasOrtWasmSep: true, ortWasmBytes: rawWasmBuf.byteLength || 0 };
    delete metaBundle.ortWasm;
    delete metaBundle.ortMjs;
    delete metaBundle.modules;
    delete metaBundle._needsInitialSave;
    writeCache(db, ORT_WASM_BIN_KEY, rawWasmBuf, (wasmRes) => {
        if (!wasmRes?.ok) {
            state._rtCacheSaveWarning = wasmRes?.quota
                ? "Storage quota full — Maia-3 runtime not saved across refresh."
                : `Runtime cache save failed (${wasmRes?.errorName || "IDB error"}) — running in RAM only.`;
            return;
        }
        writeCache(db, cacheKey, metaBundle, (res) => {
            if (res?.ok) {
                state._rtCacheSaveWarning = "";
                try { deleteCache(db, "ort_mjs_1220"); } catch (_) {}
            } else {
                state._rtCacheSaveWarning = res?.quota
                    ? "Storage quota full — Maia-3 runtime not saved across refresh."
                    : `Runtime cache save failed (${res?.errorName || "IDB error"}) — running in RAM only.`;
            }
        });
    });
}

async function buildMaia3RuntimeBundle(db, isCancelled = () => false, opts = {}) {
    const cacheKey = "maia3_js_bundle_v020_ort1220_r5";
    const progScale = opts.progCb || ((pct, phase, detail) => updateProgressUI(pct, phase, detail));
    if (db) {
        const cached = await new Promise(res => readCache(db, cacheKey, (_, v) => res(v)));
        if (cached && cached.entryUrl && cached.ortEntryUrl) {
            const hasRaw = Boolean(cached?.modules && cached?.ortMjs && cached.ortMjs.length > 1000);
            const hasCjs = Boolean(cached?.cjsModules && cached?.cjsOrtMjs && cached.cjsOrtMjs.length > 1000);
            if (hasRaw || hasCjs) {
                let wasmVal = cached.ortWasm || null;
                if (!wasmVal && cached.hasOrtWasmSep) {
                    wasmVal = await new Promise(res => readCache(db, ORT_WASM_BIN_KEY, (_, v) => res(v)));
                }
                const wasmLen = wasmVal ? (wasmVal.byteLength || wasmVal.length || 0) : 0;
                if (wasmLen > 100000) {
                    return { ...cached, ortWasm: wasmVal };
                }
            }
        }
    }
    const PKG_ROOT = "https://cdn.jsdelivr.net/npm/maia3-js@0.2.0/";
    let entrySubpath = "./dist/web/index.web.js";
    try {
        progScale(6, "Reading Maia-3 Manifest", "package.json");
        const pkg = JSON.parse(await gmFetchTextPromise(PKG_ROOT + "package.json"));
        const webExp = pkg?.exports?.["./web"];
        if (typeof webExp === "string") entrySubpath = webExp;
        else if (webExp && typeof webExp === "object") entrySubpath = webExp.import || webExp.default || entrySubpath;
    } catch (_) {}
    const ENTRY_URL = new URL(entrySubpath, PKG_ROOT).href;
    const CHESS_ESM_URL = "https://cdn.jsdelivr.net/npm/chess.js/+esm";
    const ORT_VER = "1.22.0";
    const ORT_ESM_URL = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VER}/dist/ort.wasm.min.mjs`;
    const ORT_MJS_URL = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VER}/dist/ort-wasm-simd-threaded.mjs`;
    const ORT_WASM_URL = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VER}/dist/ort-wasm-simd-threaded.wasm`;

    const modules = {};
    const inflightMods = new Map();
    const importRe = /(?:(?:^|[\s;{}(),])(?:import|export)\b(?:[\s*{][^"';]*?\bfrom)?\s*|\bimport\s*\(\s*)["']([^"']+)["']/gm;
    const isResolvableSpec = (spec) => Boolean(
        spec && (
            spec === "chess.js" || spec.startsWith("chess.js/") ||
            spec === "onnxruntime-web" || spec.startsWith("onnxruntime-web/") ||
            spec.startsWith(".") || spec.startsWith("/") ||
            spec.startsWith("http://") || spec.startsWith("https://")
        )
    );
    const normalizeUrl = (spec, base) => {
        if (spec === "onnxruntime-web" || spec.startsWith("onnxruntime-web/")) return ORT_ESM_URL;
        if (spec === "chess.js" || spec.startsWith("chess.js/")) return CHESS_ESM_URL;
        const abs = new URL(spec, base).href;
        if (abs.includes("/onnxruntime-web")) return ORT_ESM_URL;
        return abs;
    };

    const fetchModule = (url) => {
        if (modules[url]) return Promise.resolve();
        if (inflightMods.has(url)) return inflightMods.get(url);
        const p = (async () => {
            if (isCancelled()) throw new Error("Cancelled");
            const shortName = url.split("/").filter(Boolean).slice(-2).join("/");
            progScale(Math.min(20, 8 + Object.keys(modules).length * 2), "Downloading Maia-3 Runtime", shortName);
            const code = await gmFetchTextPromise(url);
            if (isCancelled()) throw new Error("Cancelled");
            const deps = [];
            importRe.lastIndex = 0;
            let match;
            while ((match = importRe.exec(code)) !== null) {
                const spec = match[1];
                if (isResolvableSpec(spec)) {
                    const depUrl = normalizeUrl(spec, url);
                    if (!deps.includes(depUrl)) deps.push(depUrl);
                }
            }
            modules[url] = code;
            if (deps.length) {
                await Promise.all(deps.map(fetchModule));
            }
        })();
        inflightMods.set(url, p);
        return p;
    };

    progScale(8, "Downloading Maia-3 Runtime & ONNX", "Fetching modules...");
    const ortWasmPromise = new Promise((resolve, reject) => {
        registerLocalDlHandle(xhrBinary(
            ORT_WASM_URL,
            resolve,
            reject,
            (pct, txt) => {
                if (!isCancelled()) progScale(10 + Math.round(pct * 0.24), "Downloading ONNX Runtime WASM", txt);
            },
            [],
            { approxBytes: 10860000, db, cacheKey: "ort_wasm_1220" }
        ));
    });
    const ortMjsPromise = (async () => {
        if (db) {
            const cachedMjs = await new Promise(res => readCache(db, "ort_mjs_1220", (_, v) => res(v)));
            if (typeof cachedMjs === "string" && cachedMjs.length > 1000) return cachedMjs;
        }
        const mjsTxt = await gmFetchTextPromise(ORT_MJS_URL, {
            approxBytes: 70000,
            progCb: (_pct, detail) => {
                if (!isCancelled()) progScale(Math.max(state._loadingPct || 12, 12), "Downloading ONNX Runtime JS", detail || "ort-wasm-simd-threaded.mjs");
            }
        });
        if (db && typeof mjsTxt === "string" && mjsTxt.length > 1000) writeCache(db, "ort_mjs_1220", mjsTxt);
        return mjsTxt;
    })();

    const [, , ortMjs, ortWasm] = await Promise.all([
        fetchModule(ENTRY_URL),
        fetchModule(ORT_ESM_URL),
        ortMjsPromise,
        ortWasmPromise
    ]);
    if (isCancelled()) throw new Error("Cancelled");

    const wasmLen = ortWasm ? (ortWasm.byteLength || ortWasm.length || 0) : 0;
    if (wasmLen < 100000) throw new Error(`Invalid ONNX Runtime WASM size (${wasmLen} bytes)`);
    const wasmBuf = toExactArrayBuffer(ortWasm) || ortWasm;
    const bundle = { entryUrl: ENTRY_URL, ortEntryUrl: ORT_ESM_URL, chessEsmUrl: CHESS_ESM_URL, ortMjsUrl: ORT_MJS_URL, modules, ortMjs, ortWasm: wasmBuf };
    // Defer persisting only when the caller explicitly passes deferSave (before spawnMaia3Worker transpiles it once).
    if (db && opts.deferSave) {
        bundle._needsInitialSave = true;
    } else if (db) {
        _saveSlimOrtBundle(db, bundle, wasmBuf.slice(0), cacheKey);
    }
    return bundle;
}

function _makeOrtTranspiler(bundle) {
    const isResolvableSpec = (spec) => Boolean(
        spec && (
            spec === "chess.js" || spec.startsWith("chess.js/") ||
            spec === "onnxruntime-web" || spec.startsWith("onnxruntime-web/") ||
            spec.startsWith(".") || spec.startsWith("/") ||
            spec.startsWith("http://") || spec.startsWith("https://")
        )
    );
    const normalizeUrl = (spec, base) => {
        if (spec === "onnxruntime-web" || spec.startsWith("onnxruntime-web/")) return bundle.ortEntryUrl;
        if (spec === "chess.js" || spec.startsWith("chess.js/")) return bundle.chessEsmUrl;
        const abs = new URL(spec, base).href;
        if (abs.includes("/onnxruntime-web")) return bundle.ortEntryUrl;
        return abs;
    };

    return (rawCode, modUrl, dynImportFnName) => {
        const n = rawCode.length;
        let out = "";
        let i = 0;
        let braceDepth = 0, parenDepth = 0, bracketDepth = 0;
        let lastSigChar = "", lastWord = "", canRegexAfterParen = false, wasIncDec = false, wasPropAccess = false;
        const tplBraceStack = [];
        const parenCondStack = [];
        const regexPrevWords = new Set(["return", "throw", "case", "in", "of", "typeof", "void", "delete", "else", "do", "await", "yield", "new", "instanceof"]);
        const condWords = new Set(["if", "while", "for", "with"]);
        const deferredExports = [];
        let seq = 0;

        const skipWs = (pos) => {
            while (pos < n) {
                if (/\s/.test(rawCode[pos])) { pos++; continue; }
                if (rawCode[pos] === "/" && rawCode[pos + 1] === "/") {
                    const nl = rawCode.indexOf("\n", pos + 2);
                    pos = (nl === -1) ? n : nl + 1;
                    continue;
                }
                if (rawCode[pos] === "/" && rawCode[pos + 1] === "*") {
                    const ce = rawCode.indexOf("*/", pos + 2);
                    pos = (ce === -1) ? n : ce + 2;
                    continue;
                }
                break;
            }
            return pos;
        };
        const readStr = (pos) => {
            const q = rawCode[pos];
            let j = pos + 1;
            while (j < n) {
                if (rawCode[j] === "\\") { j += 2; continue; }
                if (rawCode[j] === q) { j++; break; }
                j++;
            }
            return { end: j, val: rawCode.slice(pos + 1, j - 1) };
        };
        const scanTemplateChunk = (startPos) => {
            let j = startPos;
            while (j < n) {
                if (rawCode[j] === "\\") { j += 2; continue; }
                if (rawCode[j] === "`") {
                    out += rawCode.slice(startPos, j + 1);
                    lastSigChar = "`"; lastWord = ""; canRegexAfterParen = false; wasIncDec = false; wasPropAccess = false;
                    return j + 1;
                }
                if (rawCode[j] === "$" && rawCode[j + 1] === "{") {
                    out += rawCode.slice(startPos, j + 2);
                    tplBraceStack.push(braceDepth);
                    braceDepth++;
                    lastSigChar = "{"; lastWord = ""; canRegexAfterParen = false; wasIncDec = false; wasPropAccess = false;
                    return j + 2;
                }
                j++;
            }
            out += rawCode.slice(startPos);
            return n;
        };
        const resolveSpec = (spec) => isResolvableSpec(spec) ? normalizeUrl(spec, modUrl) : spec;
        const addExportProp = (expName, localName) => {
            deferredExports.push(`Object.defineProperty(__exp,${JSON.stringify(expName)},{enumerable:true,configurable:true,get:function(){return ${localName};}});`);
        };
        const parseSpecList = (inner) => inner.split(",").map(s => s.trim()).filter(Boolean).map(item => {
            const mAs = item.match(/^([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)$/);
            return mAs ? { local: mAs[1], exported: mAs[2] } : { local: item, exported: item };
        });
        const extractDeclNames = (declText) => {
            const names = [];
            let p = 0, len = declText.length, bd = 0, pd = 0, kd = 0, inInit = false;
            const skipW = () => { while (p < len && /\s/.test(declText[p])) p++; };
            while (p < len) {
                skipW();
                if (p >= len) break;
                const ch = declText[p];
                if (ch === "'" || ch === '"' || ch === "`") {
                    p++; while (p < len) { if (declText[p] === "\\") p += 2; else if (declText[p] === ch) { p++; break; } else p++; }
                    continue;
                }
                if (ch === "(") { pd++; p++; continue; }
                if (ch === ")") { pd = Math.max(0, pd - 1); p++; continue; }
                if (ch === "[") { kd++; p++; continue; }
                if (ch === "]") { kd = Math.max(0, kd - 1); p++; continue; }
                if (ch === "{") { bd++; p++; continue; }
                if (ch === "}") { bd = Math.max(0, bd - 1); p++; continue; }
                if (ch === "=" && pd === 0 && bd === 0 && kd === 0) { inInit = true; p++; continue; }
                if (ch === "," && pd === 0 && bd === 0 && kd === 0) { inInit = false; p++; continue; }
                if (ch === ";" && pd === 0 && bd === 0 && kd === 0) break;
                if (!inInit && /[A-Za-z_$]/.test(ch)) {
                    const s = p;
                    while (p < len && /[A-Za-z0-9_$]/.test(declText[p])) p++;
                    const id = declText.slice(s, p);
                    skipW();
                    if (bd > 0 && declText[p] === ":") { p++; continue; }
                    if (bd > 0 && declText[p] === "=") {
                        names.push(id);
                        let subD = 0; p++;
                        while (p < len) {
                            const c2 = declText[p];
                            if (c2 === "'" || c2 === '"' || c2 === "`") {
                                p++; while (p < len) { if (declText[p] === "\\") p += 2; else if (declText[p] === c2) { p++; break; } else p++; }
                                continue;
                            }
                            if (c2 === "(" || c2 === "[" || c2 === "{") subD++;
                            else if (c2 === ")" || c2 === "]" || c2 === "}") { if (subD === 0) break; subD--; }
                            else if (c2 === "," && subD === 0) break;
                            p++;
                        }
                        continue;
                    }
                    names.push(id);
                    continue;
                }
                p++;
            }
            return names;
        };

        while (i < n) {
            const ch = rawCode[i];
            if (ch === "'" || ch === '"') {
                const q = ch;
                let j = i + 1;
                while (j < n) {
                    if (rawCode[j] === "\\") { j += 2; continue; }
                    if (rawCode[j] === q) { j++; break; }
                    j++;
                }
                out += rawCode.slice(i, j);
                lastSigChar = q; lastWord = ""; canRegexAfterParen = false; wasIncDec = false; wasPropAccess = false; i = j;
                continue;
            }
            if (ch === "`") {
                out += "`";
                i = scanTemplateChunk(i + 1);
                continue;
            }
            if (ch === "/" && rawCode[i + 1] === "/") {
                const nl = rawCode.indexOf("\n", i + 2);
                const end = nl === -1 ? n : nl;
                out += rawCode.slice(i, end);
                i = end;
                continue;
            }
            if (ch === "/" && rawCode[i + 1] === "*") {
                const ce = rawCode.indexOf("*/", i + 2);
                const end = ce === -1 ? n : ce + 2;
                out += rawCode.slice(i, end);
                i = end;
                continue;
            }
            const isRegexStart = (ch === "/" && (
                !lastSigChar ||
                canRegexAfterParen ||
                (!wasIncDec && "(=,:![!&|?;{}~+-*%<>^".includes(lastSigChar)) ||
                regexPrevWords.has(lastWord)
            ));
            if (isRegexStart) {
                let j = i + 1, inClass = false;
                while (j < n) {
                    if (rawCode[j] === "\\") { j += 2; continue; }
                    if (rawCode[j] === "[") inClass = true;
                    else if (rawCode[j] === "]") inClass = false;
                    else if (rawCode[j] === "/" && !inClass) { j++; break; }
                    j++;
                }
                while (j < n && /[a-z]/i.test(rawCode[j])) j++;
                out += rawCode.slice(i, j);
                lastSigChar = "/"; lastWord = ""; canRegexAfterParen = false; wasIncDec = false; wasPropAccess = false; i = j;
                continue;
            }
            if (ch === "{") { braceDepth++; out += ch; lastSigChar = ch; lastWord = ""; canRegexAfterParen = false; wasIncDec = false; wasPropAccess = false; i++; continue; }
            if (ch === "}") {
                braceDepth = Math.max(0, braceDepth - 1);
                out += ch;
                if (tplBraceStack.length && braceDepth === tplBraceStack[tplBraceStack.length - 1]) {
                    tplBraceStack.pop();
                    i = scanTemplateChunk(i + 1);
                    continue;
                }
                lastSigChar = ch; lastWord = ""; canRegexAfterParen = false; wasIncDec = false; wasPropAccess = false; i++; continue;
            }
            if (ch === "(") { parenCondStack.push(condWords.has(lastWord)); parenDepth++; out += ch; lastSigChar = ch; lastWord = ""; canRegexAfterParen = false; wasIncDec = false; wasPropAccess = false; i++; continue; }
            if (ch === ")") { canRegexAfterParen = Boolean(parenCondStack.pop()); parenDepth = Math.max(0, parenDepth - 1); out += ch; lastSigChar = ch; lastWord = ""; wasIncDec = false; wasPropAccess = false; i++; continue; }
            if (ch === "[") { bracketDepth++; out += ch; lastSigChar = ch; lastWord = ""; canRegexAfterParen = false; wasIncDec = false; wasPropAccess = false; i++; continue; }
            if (ch === "]") { bracketDepth = Math.max(0, bracketDepth - 1); out += ch; lastSigChar = ch; lastWord = ""; canRegexAfterParen = false; wasIncDec = false; wasPropAccess = false; i++; continue; }
            if ((ch === "+" && rawCode[i + 1] === "+") || (ch === "-" && rawCode[i + 1] === "-")) {
                out += rawCode.slice(i, i + 2);
                lastSigChar = ch; lastWord = ""; canRegexAfterParen = false; wasIncDec = true; wasPropAccess = false; i += 2;
                continue;
            }

            if (/[A-Za-z_$]/.test(ch)) {
                let j = i + 1;
                while (j < n && /[A-Za-z0-9_$]/.test(rawCode[j])) j++;
                const word = rawCode.slice(i, j);
                if (word === "import" && !wasPropAccess && lastSigChar !== ".") {
                    const k = skipWs(j);
                    if (rawCode[k] === "(") {
                        out += dynImportFnName + "(";
                        parenDepth++;
                        lastSigChar = "("; lastWord = ""; wasPropAccess = false; i = k + 1;
                        continue;
                    }
                    if (rawCode[k] === "." && rawCode.slice(k + 1, k + 5) === "meta" && !/[A-Za-z0-9_$]/.test(rawCode[k + 5] || "")) {
                        const k2 = skipWs(k + 5);
                        if (rawCode[k2] === "." && rawCode.slice(k2 + 1, k2 + 4) === "url" && !/[A-Za-z0-9_$]/.test(rawCode[k2 + 4] || "")) {
                            out += JSON.stringify(modUrl);
                            lastSigChar = '"'; lastWord = ""; wasPropAccess = false; i = k2 + 4;
                            continue;
                        }
                        out += `({url:${JSON.stringify(modUrl)}})`;
                        lastSigChar = ")"; lastWord = ""; wasPropAccess = false; i = k + 5;
                        continue;
                    }
                    if (braceDepth === 0 && parenDepth === 0 && bracketDepth === 0) {
                        if (rawCode[k] === "'" || rawCode[k] === '"') {
                            const str = readStr(k);
                            let end = skipWs(str.end);
                            if (rawCode[end] === ";") end++;
                            out += `await __req(${JSON.stringify(resolveSpec(str.val))});`;
                            lastSigChar = ";"; lastWord = ""; wasPropAccess = false; i = end;
                            continue;
                        }
                        let p = k, bd = 0;
                        while (p < n) {
                            const c = rawCode[p];
                            if (c === "{") { bd++; p++; continue; }
                            if (c === "}") { bd = Math.max(0, bd - 1); p++; continue; }
                            if (bd === 0 && /[A-Za-z_$]/.test(c)) {
                                let q = p + 1;
                                while (q < n && /[A-Za-z0-9_$]/.test(rawCode[q])) q++;
                                if (rawCode.slice(p, q) === "from") {
                                    const qs = skipWs(q);
                                    if (rawCode[qs] === "'" || rawCode[qs] === '"') {
                                        const clause = rawCode.slice(k, p).trim();
                                        const str = readStr(qs);
                                        const target = JSON.stringify(resolveSpec(str.val));
                                        let end = skipWs(str.end);
                                        if (rawCode[end] === ";") end++;
                                        const nsM = clause.match(/^\*\s*as\s+([A-Za-z_$][\w$]*)$/);
                                        const braceOnly = clause.startsWith("{") && clause.endsWith("}");
                                        if (nsM) {
                                            out += `var ${nsM[1]}=await __req(${target});`;
                                        } else if (braceOnly) {
                                            const inner = clause.slice(1, -1).replace(/\b([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)/g, "$1:$2");
                                            out += `var {${inner}}=await __req(${target});`;
                                        } else {
                                            const commaIdx = clause.indexOf(",");
                                            if (commaIdx === -1) {
                                                out += `var ${clause}=await __reqDef(${target});`;
                                            } else {
                                                const defName = clause.slice(0, commaIdx).trim();
                                                const rest = clause.slice(commaIdx + 1).trim();
                                                const tmp = `__imp${++seq}`;
                                                const restNs = rest.match(/^\*\s*as\s+([A-Za-z_$][\w$]*)$/);
                                                const restInner = rest.startsWith("{") ? rest.slice(1, -1).replace(/\b([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)/g, "$1:$2") : "";
                                                out += `var ${tmp}=await __req(${target}),${defName}=(${tmp}&&"default"in ${tmp}?${tmp}.default:${tmp}),${restNs ? `${restNs[1]}=${tmp}` : `{${restInner}}=${tmp}`};`;
                                            }
                                        }
                                        lastSigChar = ";"; lastWord = ""; wasPropAccess = false; i = end;
                                        p = -1;
                                        break;
                                    }
                                }
                                p = q;
                                continue;
                            }
                            p++;
                        }
                        if (p === -1) continue;
                    }
                } else if (word === "export" && !wasPropAccess && lastSigChar !== "." && braceDepth === 0 && parenDepth === 0 && bracketDepth === 0) {
                    const k = skipWs(j);
                    const restHead = rawCode.slice(k, k + 24);
                    if (/^default(?![A-Za-z0-9_$])/.test(restHead)) {
                        const k2 = skipWs(k + 7);
                        out += "__exp.default=";
                        lastSigChar = "="; lastWord = ""; wasPropAccess = false; i = k2;
                        continue;
                    }
                    if (rawCode[k] === "*") {
                        let p = skipWs(k + 1), nsName = null;
                        if (rawCode.slice(p, p + 2) === "as" && !/[A-Za-z0-9_$]/.test(rawCode[p + 2] || "")) {
                            p = skipWs(p + 2);
                            const s = p;
                            while (p < n && /[A-Za-z0-9_$]/.test(rawCode[p])) p++;
                            nsName = rawCode.slice(s, p);
                            p = skipWs(p);
                        }
                        if (rawCode.slice(p, p + 4) === "from") {
                            const qs = skipWs(p + 4);
                            if (rawCode[qs] === "'" || rawCode[qs] === '"') {
                                const str = readStr(qs);
                                const target = JSON.stringify(resolveSpec(str.val));
                                let end = skipWs(str.end);
                                if (rawCode[end] === ";") end++;
                                out += nsName ? `__exp[${JSON.stringify(nsName)}]=await __req(${target});` : `Object.assign(__exp,await __req(${target}));`;
                                lastSigChar = ";"; lastWord = ""; wasPropAccess = false; i = end;
                                continue;
                            }
                        }
                    }
                    if (rawCode[k] === "{") {
                        const closeB = rawCode.indexOf("}", k + 1);
                        if (closeB !== -1) {
                            const specs = parseSpecList(rawCode.slice(k + 1, closeB));
                            const afterB = skipWs(closeB + 1);
                            if (rawCode.slice(afterB, afterB + 4) === "from" && !/[A-Za-z0-9_$]/.test(rawCode[afterB + 4] || "")) {
                                const qs = skipWs(afterB + 4);
                                if (rawCode[qs] === "'" || rawCode[qs] === '"') {
                                    const str = readStr(qs);
                                    const target = JSON.stringify(resolveSpec(str.val));
                                    let end = skipWs(str.end);
                                    if (rawCode[end] === ";") end++;
                                    const tmp = `__re${++seq}`;
                                    const assigns = specs.map(sp => `__exp[${JSON.stringify(sp.exported)}]=${tmp}[${JSON.stringify(sp.local)}];`).join("");
                                    out += `var ${tmp}=await __req(${target});${assigns}`;
                                    lastSigChar = ";"; lastWord = ""; wasPropAccess = false; i = end;
                                    continue;
                                }
                            }
                            for (const sp of specs) addExportProp(sp.exported, sp.local);
                            let end = afterB;
                            if (rawCode[end] === ";") end++;
                            lastSigChar = ";"; lastWord = ""; wasPropAccess = false; i = end;
                            continue;
                        }
                    }
                    const kwM = rawCode.slice(k, k + 128).match(/^(?:(async)\s+)?(function|class)(?:\s*\*)?\s+([A-Za-z_$][\w$]*)/);
                    if (kwM) {
                        addExportProp(kwM[3], kwM[3]);
                        lastSigChar = ";"; lastWord = ""; wasPropAccess = false; i = k;
                        continue;
                    }
                    const declM = rawCode.slice(k, k + 12).match(/^(const|let|var)(?![A-Za-z0-9_$])/);
                    if (declM) {
                        const declStart = skipWs(k + declM[1].length);
                        let p = declStart, bd = 0, pd = 0, kd = 0;
                        while (p < n) {
                            const c = rawCode[p];
                            if (c === "'" || c === '"' || c === "`") {
                                p++; while (p < n) { if (rawCode[p] === "\\") p += 2; else if (rawCode[p] === c) { p++; break; } else p++; }
                                continue;
                            }
                            if (c === "{") bd++;
                            else if (c === "}") bd = Math.max(0, bd - 1);
                            else if (c === "(") pd++;
                            else if (c === ")") pd = Math.max(0, pd - 1);
                            else if (c === "[") kd++;
                            else if (c === "]") kd = Math.max(0, kd - 1);
                            else if (c === ";" && bd === 0 && pd === 0 && kd === 0) break;
                            p++;
                        }
                        extractDeclNames(rawCode.slice(declStart, p)).forEach(nm => addExportProp(nm, nm));
                        lastSigChar = ";"; lastWord = ""; wasPropAccess = false; i = k;
                        continue;
                    }
                }
                out += word;
                lastSigChar = word[word.length - 1]; lastWord = wasPropAccess ? "" : word; wasPropAccess = false; i = j;
                continue;
            }
            if (!/\s/.test(ch)) { wasPropAccess = (ch === "."); lastSigChar = ch; lastWord = ""; canRegexAfterParen = false; wasIncDec = false; }
            out += ch;
            i++;
        }
        if (deferredExports.length) out += "\n" + deferredExports.join("\n");
        return out;
    };
}

function ensureOrtCjsBundle(bundle, db) {
    if (!bundle) return bundle;
    const rawWasm = ArrayBuffer.isView(bundle.ortWasm)
        ? new Uint8Array(bundle.ortWasm.buffer, bundle.ortWasm.byteOffset, bundle.ortWasm.byteLength)
        : new Uint8Array(bundle.ortWasm || 0);
    const transpileEsmToCjs = _makeOrtTranspiler(bundle);
    let didTranspile = false;
    if (!bundle.cjsOrtMjs && bundle.ortMjs) {
        const ortMjsFixed = bundle.ortMjs.replace(/\bimport\.meta\.url\b/g, JSON.stringify(bundle.ortMjsUrl || ""));
        bundle.cjsOrtMjs = transpileEsmToCjs(ortMjsFixed, bundle.ortMjsUrl || "", "__noopDynImport");
        didTranspile = true;
    }
    if (!bundle.cjsModules && bundle.modules) {
        bundle.cjsModules = {};
        for (const modUrl of Object.keys(bundle.modules)) {
            const rawCode = bundle.modules[modUrl];
            if (!rawCode) continue;
            const dynFn = (modUrl === bundle.ortEntryUrl) ? "__ortDynImport" : "__dyn";
            bundle.cjsModules[modUrl] = transpileEsmToCjs(rawCode, modUrl, dynFn);
        }
        didTranspile = true;
    }
    if ((didTranspile || bundle._needsInitialSave) && db) {
        _saveSlimOrtBundle(db, bundle, rawWasm.slice().buffer, "maia3_js_bundle_v020_ort1220_r5");
    }
    return bundle;
}

function spawnMaia3Worker(bundle, model, db) {
    revokeEngineBlobUrls();
    const blobUrls = [];
    const transpileEsmToCjs = _makeOrtTranspiler(bundle);
    const rawWasm = ArrayBuffer.isView(bundle.ortWasm)
        ? new Uint8Array(bundle.ortWasm.buffer, bundle.ortWasm.byteOffset, bundle.ortWasm.byteLength)
        : new Uint8Array(bundle.ortWasm || 0);
    const parts = [];
    parts.push(
`function _fmtMaiaErr(e) {
    if (!e) return "Unknown worker error";
    var inner = e.error || e.reason || null;
    if (inner) {
        if (typeof inner === "string") return inner;
        if (inner.message) return (inner.name ? inner.name + ": " : "") + inner.message;
        try { return String(inner); } catch (_) { return "Worker error"; }
    }
    return e.message || String(e);
}
self.addEventListener("error", function(err) {
    self.postMessage({ type: "error", message: _fmtMaiaErr(err) });
});
self.addEventListener("unhandledrejection", function(ev) {
    self.postMessage({ type: "error", message: "Unhandled Rejection: " + _fmtMaiaErr(ev) });
});
try {
const _noopCache = {
    match: async () => undefined,
    matchAll: async () => [],
    put: async () => {},
    add: async () => {},
    addAll: async () => {},
    delete: async () => false,
    keys: async () => []
};
const _noopCaches = {
    open: async () => _noopCache,
    match: async () => undefined,
    has: async () => false,
    delete: async () => false,
    keys: async () => []
};
Object.defineProperty(self, "caches", { value: _noopCaches, configurable: true });
} catch (_) {}

const _origFetch = typeof self.fetch === "function" ? self.fetch.bind(self) : null;
const _gmPending = new Map();
let _gmSeq = 0;
let _ortWasmBytes = null;

self.fetch = function(input, init) {
const url = (typeof input === "string") ? input : (input && input.url ? input.url : String(input));
if ((url === "__ort_wasm_bin__" || (url.includes("ort-wasm") && url.endsWith(".wasm"))) && _ortWasmBytes && _ortWasmBytes.byteLength > 0) {
    return Promise.resolve(new Response(_ortWasmBytes, {
        status: 200,
        headers: {
            "Content-Type": "application/wasm",
            "Content-Length": String(_ortWasmBytes.byteLength)
        }
    }));
}
if (url.startsWith("blob:") || url.startsWith("data:")) {
    const _xhrFallback = () => new Promise((resolve, reject) => {
        try {
            const x = new XMLHttpRequest();
            x.open("GET", url, true);
            x.responseType = "arraybuffer";
            x.onload = () => {
                if ((x.status === 200 || x.status === 0) && x.response) {
                    resolve(new Response(x.response, { status: 200, headers: { "Content-Type": url.includes(".wasm") ? "application/wasm" : "application/octet-stream" } }));
                } else reject(new Error("Blob fetch HTTP " + x.status));
            };
            x.onerror = () => reject(new Error("Blob XHR failed"));
            x.send();
        } catch (err) { reject(err); }
    });
    if (!_origFetch) return _xhrFallback();
    return _origFetch(input, init).then((r) => {
        if (!r || !r.ok) return _xhrFallback();
        if (url.includes(".wasm")) {
            const ct = String(r.headers?.get?.("content-type") || "").toLowerCase();
            if (!ct.includes("wasm")) return _xhrFallback();
        }
        return r;
    }).catch(_xhrFallback);
}
return new Promise((resolve, reject) => {
    const id = ++_gmSeq;
    _gmPending.set(id, { resolve, reject, url });
    self.postMessage({ type: "gm_fetch", id, url });
});
};

const __noopDynImport = () => Promise.reject(new Error("Dynamic import unsupported"));
const __mods = Object.create(null);
const __modPromises = Object.create(null);
const __modFactories = Object.create(null);
async function __req(id, stack) {
if (__mods[id]) {
    if (__modPromises[id] && (!stack || !stack.has(id))) await __modPromises[id];
    return __mods[id];
}
const fn = __modFactories[id];
if (!fn) throw new Error("Missing bundled module: " + id);
const exp = { __esModule: true };
__mods[id] = exp;
const nextStack = new Set(stack);
nextStack.add(id);
const reqScoped = (dep) => __req(dep, nextStack);
const reqDefScoped = async (dep) => {
    const m = await __req(dep, nextStack);
    return (m && "default" in m) ? m.default : m;
};
const dynScoped = (u) => __modDynImport(u, id);
const p = (async () => { await fn(reqScoped, reqDefScoped, exp, dynScoped); })();
__modPromises[id] = p;
await p;
return exp;
}
const __ortDynImport = async (u) => {
const s = String(u || "");
if (!s || s === "__ort_wasm_mjs__" || s.includes("ort-wasm")) return await __req("__ort_wasm_mjs__");
throw new Error("Unexpected dynamic import in ORT worker: " + s);
};
const __modDynImport = async (u, baseUrl) => {
const s = String(u || "");
if (s === "onnxruntime-web" || s.startsWith("onnxruntime-web/")) return await __req(${JSON.stringify(bundle.ortEntryUrl)});
if (s === "chess.js" || s.startsWith("chess.js/")) return await __req(${JSON.stringify(bundle.chessEsmUrl)});
if (s === "__ort_wasm_mjs__" || s.includes("ort-wasm")) return await __req("__ort_wasm_mjs__");
try {
    const abs = new URL(s, baseUrl).href;
    if (__modFactories[abs]) return await __req(abs);
} catch (_) {}
throw new Error("Dynamic import unsupported: " + s);
};
`
    );

    let didTranspile = false;
    if (!bundle.cjsOrtMjs) {
        const ortMjsFixed = bundle.ortMjs.replace(/\bimport\.meta\.url\b/g, JSON.stringify(bundle.ortMjsUrl || ""));
        bundle.cjsOrtMjs = transpileEsmToCjs(ortMjsFixed, bundle.ortMjsUrl || "", "__noopDynImport");
        didTranspile = true;
    }
    parts.push(`__modFactories["__ort_wasm_mjs__"] = async function(__req, __reqDef, __exp, __dyn) {\n"use strict";\n`, bundle.cjsOrtMjs, "\n};\n");

    if (!bundle.cjsModules) {
        bundle.cjsModules = {};
        for (const modUrl of Object.keys(bundle.modules)) {
            const rawCode = bundle.modules[modUrl];
            if (!rawCode) continue;
            const dynFn = (modUrl === bundle.ortEntryUrl) ? "__ortDynImport" : "__dyn";
            bundle.cjsModules[modUrl] = transpileEsmToCjs(rawCode, modUrl, dynFn);
        }
        didTranspile = true;
    }
    for (const modUrl of Object.keys(bundle.cjsModules)) {
        const cjsCode = bundle.cjsModules[modUrl];
        if (!cjsCode) continue;
        parts.push(`__modFactories[${JSON.stringify(modUrl)}] = async function(__req, __reqDef, __exp, __dyn) {\n"use strict";\n`, cjsCode, "\n};\n");
    }
    if ((didTranspile || bundle._needsInitialSave) && db) {
        _saveSlimOrtBundle(db, bundle, rawWasm.slice().buffer, "maia3_js_bundle_v020_ort1220_r5");
    }

    parts.push(
`let ort = null, Maia3 = null, _maia = null, ChessCtor = null, __initPromise = null;
const _lockedWasmPaths = { mjs: "__ort_wasm_mjs__", wasm: "__ort_wasm_bin__" };
const __bootPromise = (async () => {
ort = await __req(${JSON.stringify(bundle.ortEntryUrl)});
const entryMod = await __req(${JSON.stringify(bundle.entryUrl)});
Maia3 = entryMod.Maia3;
try {
    const chessMod = await __req(${JSON.stringify(bundle.chessEsmUrl)});
    ChessCtor = chessMod?.Chess || chessMod?.default?.Chess || (typeof chessMod?.default === "function" ? chessMod.default : null);
} catch (_) {}
try {
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    ort.env.wasm.wasmPaths = _lockedWasmPaths;
    Object.defineProperty(ort.env.wasm, "wasmPaths", { get: () => _lockedWasmPaths, set: () => {}, configurable: true });
    Object.defineProperty(ort.env.wasm, "numThreads", { get: () => 1, set: () => {}, configurable: true });
} catch (_) {}
})();
__bootPromise.catch(() => {});

self.onmessage = async (ev) => {
const d = ev.data;
if (!d || typeof d !== "object") return;
if (d.type === "gm_fetch_res") {
    const p = _gmPending.get(d.id);
    if (!p) return;
    _gmPending.delete(d.id);
    if (!d.ok) {
        if (d.status && d.status >= 400) {
            p.resolve(new Response(null, { status: d.status, statusText: d.statusText || "Error" }));
        } else {
            p.reject(new Error(d.error || "Fetch failed"));
        }
        return;
    }
    if (!d.buffer || !d.buffer.byteLength || (p.url.includes(".onnx") && d.buffer.byteLength < 100000)) {
        p.reject(new Error("Empty or truncated buffer for " + p.url));
        return;
    }
    if (p.url.includes(".onnx")) {
        self.postMessage({ type: "phase", stage: "compiling", pct: 99, phase: "Compiling Maia-3 Model", detail: "Building ONNX session..." });
    }
    p.resolve(new Response(d.buffer, {
        status: d.status || 200,
        headers: {
            "Content-Type": d.contentType || (p.url.endsWith(".wasm") ? "application/wasm" : "application/octet-stream"),
            "Content-Length": String(d.buffer.byteLength)
        }
    }));
    return;
}
if (d.type === "init") {
    __initPromise = (async () => {
        self.postMessage({ type: "phase", stage: "booting", pct: 35, phase: "Booting Maia-3 Runtime", detail: "Loading ONNX Runtime modules..." });
        if (d.ortWasm) _ortWasmBytes = new Uint8Array(d.ortWasm);
        await __bootPromise;
        if (_ortWasmBytes && _ortWasmBytes.byteLength > 0 && ort && ort.env && ort.env.wasm) {
            try { ort.env.wasm.wasmBinary = _ortWasmBytes; } catch (_) {}
        }
        const variant = d.variant || "5m";
        self.postMessage({ type: "phase", stage: "loading", pct: 35, phase: "Loading Maia-3 Model", detail: "Requesting model weights..." });
        const inst = new Maia3({
            variant,
            intraOpNumThreads: 1,
            graphOptimizationLevel: (variant === "79m" || (d.isIos && variant !== "5m")) ? "basic" : "all",
            onProgress: (loaded, total) => {
                self.postMessage({ type: "progress", loaded, total });
            }
        });
        await inst.load();
        _maia = inst;
    })();
    try {
        await __initPromise;
        self.postMessage({ type: "ready" });
    } catch (err) {
        const em = err?.message || String(err);
        const hint = (typeof WebAssembly === "undefined" || /simd|CompileError|WebAssembly/i.test(em))
            ? " (WebAssembly SIMD is required for Maia-3 — unavailable in older WebKit or iOS Lockdown Mode. Use Stockfish 19 asm.js or Cloud mode.)"
            : "";
        self.postMessage({ type: "error", message: em + hint });
    }
    return;
}
if (d.type === "predict") {
    try {
        await __bootPromise;
        if (__initPromise) await __initPromise;
        if (!_maia) throw new Error("Maia-3 not initialized");
        const cleanFenForChessJs = (rawFen) => {
            if (!ChessCtor) return rawFen;
            try { new ChessCtor(rawFen); return rawFen; } catch (_) {}
            const parts = String(rawFen || "").trim().split(/\s+/);
            if (parts.length < 2) return rawFen;
            const rows = parts[0].split("/");
            const expandRow = (r) => {
                let out = "";
                for (const ch of (r || "")) {
                    if (ch >= "1" && ch <= "8") out += ".".repeat(parseInt(ch, 10));
                    else out += ch;
                }
                return out.padEnd(8, ".").slice(0, 8);
            };
            if (rows.length === 8) {
                const r0 = expandRow(rows[0]), r7 = expandRow(rows[7]);
                let cast = "";
                if (r7[4] === "K") { if (r7[7] === "R") cast += "K"; if (r7[0] === "R") cast += "Q"; }
                if (r0[4] === "k") { if (r0[7] === "r") cast += "k"; if (r0[0] === "r") cast += "q"; }
                const cand1 = parts[0] + " " + parts[1] + " " + (parts[2] || "-") + " - " + (parts[4] || 0) + " " + (parts[5] || 1);
                try { new ChessCtor(cand1); return cand1; } catch (_) {}
                const cand2 = parts[0] + " " + parts[1] + " " + (cast || "-") + " - " + (parts[4] || 0) + " " + (parts[5] || 1);
                try { new ChessCtor(cand2); return cand2; } catch (_) {}
            }
            return rawFen;
        };
        // Keep only the contiguous trailing suffix so an invalid entry never splices a gap into Maia-3 history planes.
        const validFensOnly = (arr) => {
            if (!Array.isArray(arr) || !arr.length) return [];
            if (!ChessCtor) return arr.filter(Boolean);
            const out = [];
            for (let i = arr.length - 1; i >= 0; i--) {
                const pf = arr[i];
                if (!pf) break;
                const fixed = cleanFenForChessJs(pf);
                try { new ChessCtor(fixed); out.push(fixed); } catch (_) { break; }
            }
            return out.reverse();
        };
        const baseOpts = {
            fen: cleanFenForChessJs(d.fen),
            selfElo: d.selfElo || 1500,
            oppoElo: d.oppoElo || 1500,
            topK: 0
        };
        const opts = { ...baseOpts };
        if (Array.isArray(d.priorMoves) && d.priorMoves.length > 0) {
            const allValidMoves = d.priorMoves.every(u => typeof u === "string" && /^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(u));
            if (allValidMoves) opts.priorMoves = d.priorMoves;
        }
        if (!opts.priorMoves || opts.priorMoves.length === 0) {
            delete opts.priorMoves;
            const validPriors = validFensOnly(d.priorFens);
            if (validPriors.length > 0) opts.priorFens = validPriors;
        }
        let res;
        const runPredict = async (o) => {
            try {
                return await _maia.predict(o);
            } catch (e1) {
                if (/call load\(\) before predict/i.test(e1?.message || String(e1 || ""))) {
                    await _maia.load();
                    return await _maia.predict(o);
                }
                throw e1;
            }
        };
        try {
            res = await runPredict(opts);
        } catch (predErr) {
            if (opts.priorMoves && Array.isArray(d.priorFens) && d.priorFens.length > 0) {
                try {
                    const validPriors = validFensOnly(d.priorFens);
                    res = validPriors.length ? await runPredict({ ...baseOpts, priorFens: validPriors }) : await runPredict(baseOpts);
                } catch (_) {
                    res = await runPredict(baseOpts);
                }
            } else if (opts.priorFens) {
                res = await runPredict(baseOpts);
            } else {
                throw predErr;
            }
        }
        let cands = Array.isArray(res?.candidates) ? res.candidates : [];
        if (!cands.length && res?.moves && typeof res.moves.entries === "function") {
            cands = Array.from(res.moves.entries())
                .sort((a, b) => b[1] - a[1])
                .slice(0, 24)
                .map(([uci, probability]) => ({ uci, probability }));
        }
        self.postMessage({
            type: "result",
            reqId: d.reqId,
            result: {
                bestMove: res?.bestMove,
                winProbability: res?.winProbability,
                wdl: res?.wdl,
                candidates: cands
            }
        });
    } catch (err) {
        self.postMessage({ type: "error", reqId: d.reqId, message: err?.message || String(err) });
    }
}
};
`
    );

    const workerBlobUrl = URL.createObjectURL(new Blob(parts, { type: "application/javascript" }));
    blobUrls.push(workerBlobUrl);
    state._engineBlobUrls = blobUrls;
    const w = new Worker(workerBlobUrl);
    w._maiaModel = model;
    w._maiaDb = db;
    w._ortWasmBytes = rawWasm;
    return w;
}

Object.assign(exports, {
    buildMaia3RuntimeBundle,
    _makeOrtTranspiler,
    ensureOrtCjsBundle,
    spawnMaia3Worker
});
