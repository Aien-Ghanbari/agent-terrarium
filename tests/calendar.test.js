// The Calendar widget's pure helpers: node --test tests/
const test = require("node:test");
const assert = require("node:assert");
const c = require("../web/js/widgets/calendar.js");

test("remaining drops events that have ended", () => {
  const now = 1000 * 1000;
  const got = c.remaining([{ title: "a", ends: 999 }, { title: "b", ends: 1001 }, { title: "c" }, { nope: 1 }], now);
  assert.deepStrictEqual(got.map((e) => e.title), ["b", "c"]);
});

test("daysWord and parseDay", () => {
  assert.strictEqual(c.daysWord(1), "1 day");
  assert.strictEqual(c.daysWord(3), "3 days");
  assert.strictEqual(c.parseDay("2026-12-14").getDate(), 14);
  assert.strictEqual(c.parseDay("nonsense"), null);
});

test("the same title always gets the same dot", () => {
  assert.strictEqual(c.dotClass("Gym"), c.dotClass("Gym"));
  assert.match(c.dotClass("Gym"), /^d[0-4]$/);
});
