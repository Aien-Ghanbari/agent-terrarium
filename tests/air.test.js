// The Air tile's maths: node --test tests/
const test = require("node:test");
const assert = require("node:assert");
const air = require("../web/js/widgets/air.js");

test("describe: EEA European AQI bands", () => {
  assert.deepStrictEqual(air.describe(15), { word: "Good", tone: "green" });
  assert.deepStrictEqual(air.describe(28), { word: "Fair", tone: "green" });
  assert.deepStrictEqual(air.describe(50), { word: "Moderate", tone: "amber" });
  assert.deepStrictEqual(air.describe(75), { word: "Poor", tone: "red" });
  assert.deepStrictEqual(air.describe(90), { word: "Very poor", tone: "red" });
  assert.deepStrictEqual(air.describe(120), { word: "Extremely poor", tone: "red" });
  assert.deepStrictEqual(air.describe(null), { word: "Unknown", tone: "grey" });
});

test("pollenLevel and pollenRows sort highest first", () => {
  assert.deepStrictEqual(air.pollenLevel(0), { text: "None", tone: "grey" });
  assert.deepStrictEqual(air.pollenLevel(4.2), { text: "Low", tone: "green" });
  assert.deepStrictEqual(air.pollenLevel(18.5), { text: "Moderate", tone: "amber" });
  assert.deepStrictEqual(air.pollenLevel(60), { text: "High", tone: "red" });
  assert.strictEqual(air.pollenLevel(null), null);

  const rows = air.pollenRows({ alder: 0, birch: 4.2, grass: 18.5, mugwort: 0, olive: 0, ragweed: 0 });
  assert.deepStrictEqual(rows.map((r) => r.key), ["grass", "birch", "alder", "mugwort", "olive", "ragweed"]);
  assert.strictEqual(rows[0].text, "Moderate");
  assert.deepStrictEqual(air.pollenRows(null), []);
});

test("foot shows PM2.5, place fallback, or as of when old", () => {
  const t = new Date(2026, 11, 14, 15, 28).getTime() / 1000;
  assert.strictEqual(air.foot({ pm2_5: 8.2, place: "Paris", t }, false), "PM2.5 8 µg/m³");
  assert.strictEqual(air.foot({ place: "Paris", t }, false), "Paris");
  assert.strictEqual(air.foot({ pm2_5: 8.2, place: "Paris", t }, true), "as of 15:28");
});
