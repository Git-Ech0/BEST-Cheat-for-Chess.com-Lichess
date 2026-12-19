const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

function loadPatch(saved = {}) {
    const values = new Map(Object.entries(saved));
    const context = vm.createContext({
        console,
        location: { hostname: "www.chess.com" },
        localStorage: { getItem: () => null, setItem() {} },
        GM_getValue: key => values.get(key),
        GM_setValue: (key, value) => values.set(key, value),
    });
    for (const file of ["dist/01-core.js", "dist/03-i18n.js"]) {
        vm.runInContext(read(file), context, { filename: file });
    }
    const reg = context.__BEST_CHESS_MODULES__;
    let bootCount = 0;
    reg.define("main/bootstrap.js", module => {
        module.exports.boot = () => { bootCount++; };
    });
    vm.runInContext(read("userscript/best-cheat.community.user.js"), context);
    assert.equal(bootCount, 1);
    return reg;
}

test("community loader references all 12 fork modules at the same immutable revision", () => {
    const loader = read("userscript/best-cheat.community.user.js");
    const refs = [...loader.matchAll(/^\/\/ @require\s+(\S+)$/gm)].map(match => match[1]);
    assert.equal(refs.length, 12);
    for (const url of refs) {
        assert.match(url, /^https:\/\/cdn\.jsdelivr\.net\/gh\/Yiannismtx\/BEST-Cheat-for-Chess\.com-Lichess@6e02b5fe59dac664c75981a14a0ffe858b9f5435\/dist\//);
        assert.ok(fs.existsSync(path.join(root, "dist", url.split("/").pop())));
    }
    new vm.Script(loader);
});

test("module initialization failure does not poison cache", () => {
    const reg = loadPatch();
    let attempts = 0;
    reg.define("test/retry.js", module => {
        if (++attempts === 1) throw new Error("temporary failure");
        module.exports.ready = true;
    });
    assert.throws(() => reg.require("test/retry.js"), /temporary failure/);
    assert.equal(reg.require("test/retry.js").ready, true);
});

test("invalid saved settings recover using valid model storage and bounds", () => {
    const reg = loadPatch({
        bot_localModelId: "missing",
        m_sf19_lite_localHashMB: 256,
        m_sf19_lite_localSkillLevel: 999,
        bot_language: "constructor",
        bot_panelLayout: "invalid",
        bot_highlightColor: "not-a-color",
        bot_customGrades: []
    });
    const { settings, DEFAULT_SETTINGS } = reg.require("core/state.js");
    assert.notEqual(settings.customGrades, DEFAULT_SETTINGS.customGrades);
    reg.require("core/storage.js").loadSettings();
    assert.equal(settings.localModelId, "sf19_lite");
    assert.equal(settings.localHashMB, 256);
    assert.equal(settings.localSkillLevel, 20);
    assert.equal(settings.language, "en");
    assert.equal(settings.panelLayout, "double");
    assert.equal(settings.highlightColor, "#58a6ff");
    assert.equal(Array.isArray(settings.customGrades), false);
});

test("valid settings are preserved", () => {
    const reg = loadPatch({
        bot_localModelId: "sf18_lite", m_sf18_lite_localHashMB: 128,
        m_sf18_lite_localSkillLevel: 0, bot_language: "fr",
        bot_panelLayout: "single", bot_highlightColor: "#000000",
        bot_customGrades: { ok: true }
    });
    reg.require("core/storage.js").loadSettings();
    const { settings } = reg.require("core/state.js");
    assert.equal(settings.localModelId, "sf18_lite");
    assert.equal(settings.localHashMB, 128);
    assert.equal(settings.localSkillLevel, 0);
    assert.equal(settings.language, "fr");
    assert.equal(settings.panelLayout, "single");
    assert.equal(settings.highlightColor, "#000000");
    assert.equal(settings.customGrades.ok, true);
});

test("HTML escape protects quoted attribute content", () => {
    const reg = loadPatch();
    assert.equal(reg.require("i18n/index.js").escapeHtml("a\"'><&"), "a&quot;&#39;&gt;&lt;&amp;");
});
