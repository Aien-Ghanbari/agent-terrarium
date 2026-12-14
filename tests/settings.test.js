const test = require("node:test");
const assert = require("node:assert/strict");
const { buildPayload } = require("../web/js/settings.js");

test("settings payload builder uses the V13 key/value envelope", () => {
  assert.deepEqual(buildPayload("weather", { name: "Paris", lat: 48.86, lon: 2.35 }),
    { key: "weather", value: { name: "Paris", lat: 48.86, lon: 2.35 } });
  assert.deepEqual(buildPayload("calendar", null), { key: "calendar", value: null });
  assert.deepEqual(buildPayload("github", true), { key: "github", value: true });
  assert.deepEqual(buildPayload("workdays", [1, 2, 3, 4, 5]), { key: "workdays", value: [1, 2, 3, 4, 5] });
  assert.deepEqual(buildPayload("birthday", "02-29"), { key: "birthday", value: "02-29" });
});

test("settings payload builder rejects unknown keys and malformed values", () => {
  assert.equal(buildPayload("character", "local file"), null);
  assert.equal(buildPayload("weather", { name: "Paris", lat: NaN, lon: 2 }), null);
  assert.equal(buildPayload("github", "on"), null);
  assert.equal(buildPayload("workdays", [1, 1]), null);
  assert.equal(buildPayload("calendar_countdown", [""]), null);
});
