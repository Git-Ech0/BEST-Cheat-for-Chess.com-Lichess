const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { LANG_LIST } = require("../src/i18n/lang-list");

const I18N_DIR = path.resolve(__dirname, "..", "src", "i18n");

test("Every language in LANG_LIST has a valid JSON dictionary", () => {
  assert.ok(LANG_LIST.length >= 11);
  const en = JSON.parse(fs.readFileSync(path.join(I18N_DIR, "en.json"), "utf8"));
  assert.ok(Object.keys(en).length > 500);
  assert.ok(en.tt && Object.keys(en.tt).length > 90);

  for (const entry of LANG_LIST) {
    const filePath = path.join(I18N_DIR, `${entry.code}.json`);
    assert.ok(fs.existsSync(filePath), `Missing language file: ${entry.code}.json`);
    const dict = JSON.parse(fs.readFileSync(filePath, "utf8"));
    assert.equal(typeof dict.visuals, "string", `${entry.code} missing "visuals"`);
    assert.equal(typeof dict.readyLbl, "string", `${entry.code} missing "readyLbl"`);
    assert.equal(typeof dict.tt, "object", `${entry.code} missing "tt" object`);
    for (const k of Object.keys(dict)) {
      if (k === "tt") continue;
      assert.equal(typeof dict[k], "string", `${entry.code}.${k} must be string`);
    }
  }
});
