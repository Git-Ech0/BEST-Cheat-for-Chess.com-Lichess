const test = require("node:test");
const assert = require("node:assert/strict");

// Minimal browser globals for storage & outline tests
const lsStore = new Map();
const gmStore = new Map();
globalThis.location = { hostname: "www.chess.com", pathname: "/play/online" };
globalThis.localStorage = {
  getItem: (k) => (lsStore.has(k) ? lsStore.get(k) : null),
  setItem: (k, v) => lsStore.set(k, String(v)),
  removeItem: (k) => lsStore.delete(k)
};
globalThis.GM_getValue = (k) => (gmStore.has(k) ? gmStore.get(k) : undefined);
globalThis.GM_setValue = (k, v) => gmStore.set(k, v);

const { state, DEFAULT_SETTINGS, settings } = require("../src/core/state.js");
const {
  MODEL_ONLY_KEYS,
  CONFIG_SECTIONS,
  filterConfigBySections,
  getAvailableSectionsForConfig,
  exportConfigPayload,
  parseImportedConfig,
  diffImportedConfig,
  applyImportedConfig
} = require("../src/core/storage.js");
const { drawOutline } = require("../src/visuals/pv-multibest.js");
const { getFlagCdnUrl } = require("../src/features/cosmetics-streamer.js");

test("exportConfigPayload captures settings, openingToggles, openingPlayerStats, all models, and cc/cg siteLayout", () => {
  settings.depth = 21;
  settings.highlightColor = "#ff3366";
  settings.openingToggles = { italian: { w: true, b: false } };
  settings.openingPlayerStats = {
    user: "Magnus",
    site: "lichess",
    totalW: 10,
    totalB: 12,
    scannedGames: 22,
    byId: { italian: { wCount: 4, bCount: 2, wPct: 40, bPct: 16.7 } }
  };
  gmStore.set("bot_cc_panelW_double", "620px");
  gmStore.set("bot_cg_isMini", true);

  const payload = exportConfigPayload();
  assert.equal(payload.app, "best-cheat-for-chess-lichess");
  assert.equal(payload.format, 2);
  assert.equal(payload.settings.depth, 21);
  assert.equal(payload.settings.highlightColor, "#ff3366");
  assert.deepEqual(payload.settings.openingToggles, { italian: { w: true, b: false } });
  assert.equal(payload.settings.openingPlayerStats.user, "Magnus");
  assert.equal(typeof payload.modelSettings.sf19_lite.localHashMB, "number");
  assert.equal(payload.siteLayout.cc.panelW_double, "620px");
  assert.equal(payload.siteLayout.cg.isMini, true);
});

test("parseImportedConfig preserves {w, b} openingToggles, sanitizes CSS colors, and round-trips siteLayout", () => {
  gmStore.clear();
  lsStore.clear();
  const raw = JSON.stringify({
    format: 2,
    settings: {
      themeBg: "url(javascript:alert(1))",
      highlightColor: "#00ffcc",
      openingToggles: { sicilian_najdorf: { w: false, b: true }, bad: { w: true } },
      openingPlayerStats: { user: "Test", site: "chesscom", totalW: 2, totalB: 1, scannedGames: 3, byId: { sicilian_najdorf: { wCount: 0, bCount: 1, wPct: 0, bPct: 100 } } }
    },
    siteLayout: {
      cc: { menuPosition: "bottom-left", panelW_double: "700px", tallyW: "310px" },
      cg: { menuPosition: "custom", pX: 40, pY: 80, isMini: true }
    }
  });
  const parsed = parseImportedConfig(raw);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.settings.themeBg, DEFAULT_SETTINGS.themeBg);
  assert.equal(parsed.settings.highlightColor, "#00ffcc");
  assert.deepEqual(parsed.settings.openingToggles.sicilian_najdorf, { w: false, b: true });
  assert.equal(parsed.settings.openingPlayerStats.user, "Test");
  assert.equal(parsed.siteLayout.cc.menuPosition, "bottom-left");
  assert.equal(parsed.siteLayout.cg.pX, 40);

  const diffs = diffImportedConfig(parsed);
  assert.ok(diffs.some((d) => d.scope === "general" && d.key === "openingToggles"));
  assert.ok(diffs.some((d) => d.scope === "layout" && d.site === "cc" && d.key === "panelW_double"));

  applyImportedConfig(parsed);
  assert.deepEqual(settings.openingToggles.sicilian_najdorf, { w: false, b: true });
  assert.equal(gmStore.get("bot_cc_panelW_double"), "700px");
  assert.equal(gmStore.get("bot_cg_isMini"), true);
});

test("parseImportedConfig handles partial/flat configs, ignores unsafe keys, and clamps values", () => {
  const raw = JSON.stringify({
    depth: 99,
    visualType: "boxes",
    engineMode: "sfonline",
    highlightColor: "not-a-color",
    unknownKey: 123,
    __proto__: { polluted: true },
    customGrades: { genius: true, badVal: "nope", __proto__: true }
  });
  const parsed = parseImportedConfig(raw);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.settings.depth, 30);
  assert.equal(parsed.settings.visualType, "arrow");
  assert.equal(parsed.settings.engineMode, "cloud");
  assert.equal(parsed.settings.highlightColor, DEFAULT_SETTINGS.highlightColor);
  assert.equal("unknownKey" in parsed.settings, false);
  assert.equal(({}).polluted, undefined);
  assert.deepEqual(parsed.settings.customGrades, { genius: true });
});

test("parseImportedConfig rejects invalid JSON and empty objects", () => {
  assert.equal(parseImportedConfig("{bad").ok, false);
  assert.equal(parseImportedConfig("[]").ok, false);
  assert.equal(parseImportedConfig("{}").ok, false);
});

test("diffImportedConfig and applyImportedConfig report exact deltas and apply only saved keys", () => {
  settings.depth = 18;
  settings.outlineWidth = 2;
  settings.visualType = "arrow";
  settings.autoMove = false;
  gmStore.clear();
  lsStore.clear();

  const parsed = parseImportedConfig(JSON.stringify({
    settings: {
      depth: 18,
      visualType: "outline",
      outlineWidth: 4.5,
      customGrades: { novelty: true }
    },
    modelSettings: {
      sf19_lite: { localHashMB: 128 }
    }
  }));
  assert.equal(parsed.ok, true);

  const diffs = diffImportedConfig(parsed);
  const keys = diffs.map((d) => `${d.scope}:${d.key}`);
  assert.ok(!keys.includes("general:depth"));
  assert.ok(keys.includes("general:visualType"));
  assert.ok(keys.includes("general:outlineWidth"));
  assert.ok(keys.includes("general:customGrades"));
  assert.ok(keys.includes("model:localHashMB"));

  applyImportedConfig(parsed);
  assert.equal(settings.visualType, "outline");
  assert.equal(settings.outlineWidth, 4.5);
  assert.equal(settings.autoMove, false);
  assert.deepEqual(settings.customGrades, { novelty: true });
  assert.equal(gmStore.get("m_sf19_lite_localHashMB"), 128);
});

test("drawOutline avoids Chess.com square-* transform collision and positions explicitly", () => {
  const appended = [];
  const fakeBoard = {
    classList: { contains: () => false },
    closest: () => null,
    appendChild: (el) => appended.push(el)
  };
  globalThis.document = {
    querySelector: () => fakeBoard,
    createElement: () => ({ className: "", dataset: {}, style: { cssText: "" } })
  };
  settings.highlightColor = "#00ffaa";
  settings.outlineWidth = 3;
  settings.arrowOpacity = 0.9;
  state.board = fakeBoard;

  drawOutline("e2e4", "vis-bestmove-e2e4");
  assert.equal(appended.length, 2);
  for (const el of appended) {
    assert.ok(!/\bsquare-\d\d\b/.test(el.className), `Unexpected square-* class on outline box: ${el.className}`);
    assert.match(el.style.cssText, /transform:none !important;/);
    assert.match(el.style.cssText, /display:block !important;/);
    assert.match(el.style.cssText, /border:3px solid #00ffaa;/);
  }
  assert.match(appended[0].style.cssText, /left:50%; top:75%;/);
  assert.match(appended[1].style.cssText, /left:50%; top:50%;/);
});

test("streamerFakeName, streamerFakeCountry, and streamerFakeAvatar sanitize cleanly and getFlagCdnUrl maps to official flag-icons SVGs", () => {
  const parsed = parseImportedConfig(JSON.stringify({
    streamerMode: true,
    streamerFakeName: "  AnonymousGM_123456789012345678901234567890  ",
    streamerFakeCountry: "no",
    streamerFakeAvatar: "https://images.chesscomfiles.com/uploads/v1/user/123.png"
  }));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.settings.streamerFakeName.length, 32);
  assert.equal(parsed.settings.streamerFakeCountry, "NO");
  assert.equal(parsed.settings.streamerFakeAvatar, "https://images.chesscomfiles.com/uploads/v1/user/123.png");
  const badAvatar = parseImportedConfig(JSON.stringify({
    streamerFakeAvatar: "javascript:alert(1)"
  }));
  assert.equal(badAvatar.ok, true);
  assert.equal(badAvatar.settings.streamerFakeAvatar, "");
  assert.equal(getFlagCdnUrl("NO"), "https://cdn.jsdelivr.net/npm/flag-icons@7.6.0/flags/4x3/no.svg");
  assert.equal(getFlagCdnUrl("INT"), "https://cdn.jsdelivr.net/npm/flag-icons@7.6.0/flags/4x3/un.svg");
  assert.equal(getFlagCdnUrl("invalid"), "");
});

test("CONFIG_SECTIONS covers every DEFAULT_SETTINGS key and selective export/import filters cleanly", () => {
  const covered = new Set();
  for (const sec of CONFIG_SECTIONS) {
    for (const ch of sec.children) {
      if (Array.isArray(ch.keys)) ch.keys.forEach((k) => covered.add(k));
      if (ch.prefix) {
        for (const dk of Object.keys(DEFAULT_SETTINGS)) {
          if (!MODEL_ONLY_KEYS.has(dk) && ch.prefix.test(dk)) covered.add(dk);
        }
      }
    }
  }
  const missing = Object.keys(DEFAULT_SETTINGS).filter((k) => !MODEL_ONLY_KEYS.has(k) && !covered.has(k));
  assert.deepEqual(missing, [], `Uncategorized DEFAULT_SETTINGS keys: ${missing.join(", ")}`);

  const partialExport = exportConfigPayload({ sections: ["studio_mouse"] });
  assert.ok(Object.keys(partialExport.settings).length > 0);
  assert.ok(Object.keys(partialExport.settings).every((k) => /^mm[A-Z]/.test(k)));
  assert.equal(Object.keys(partialExport.modelSettings).length, 0);
  assert.equal(Object.keys(partialExport.siteLayout).length, 0);
  assert.deepEqual(partialExport.sections, ["studio_mouse"]);

  const fullParsed = parseImportedConfig(JSON.stringify(exportConfigPayload()));
  assert.equal(fullParsed.ok, true);
  const avail = getAvailableSectionsForConfig(fullParsed);
  assert.ok(avail.has("studio_mouse") && avail.has("mod_maia") && avail.has("lay_cc"));

  const maiaAndCc = filterConfigBySections(fullParsed, ["mod_maia", "lay_cc"]);
  assert.equal(Object.keys(maiaAndCc.settings).length, 0);
  assert.ok(Object.keys(maiaAndCc.modelSettings).length > 0);
  assert.ok(Object.keys(maiaAndCc.modelSettings).every((id) => id.startsWith("maia") || id === "hivemind_bughouse"));
  assert.deepEqual(Object.keys(maiaAndCc.siteLayout), ["cc"]);

  // Verify Force Opening, Custom Opening Chains, and Maia-3 Human Focus round-trip cleanly.
  const customParsed = parseImportedConfig(JSON.stringify({
    settings: {
      forceOpening: true,
      maiaFocus: "hyper_brilliant",
      customOpeningChains: [
        { id: "ch1", name: "My Caro", line: "1. e4 c6 2. d4 d5", w: false, b: true },
        { id: "bad", name: "Empty", line: "   " }
      ]
    }
  }));
  assert.equal(customParsed.ok, true);
  assert.equal(customParsed.settings.forceOpening, true);
  assert.equal(customParsed.settings.maiaFocus, "hyper_brilliant");
  assert.equal(customParsed.settings.customOpeningChains.length, 1);
  assert.equal(customParsed.settings.customOpeningChains[0].name, "My Caro");
  assert.equal(customParsed.settings.customOpeningChains[0].w, false);
  assert.equal(customParsed.settings.customOpeningChains[0].b, true);
});