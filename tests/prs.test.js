// The Pull requests tile's maths: node --test tests/
const test = require("node:test");
const assert = require("node:assert");
const pr = require("../web/js/widgets/prs.js");

test("status words and tones", () => {
  assert.deepStrictEqual(pr.status({ checks: "pass" }), { text: "checks pass", tone: "green" });
  assert.deepStrictEqual(pr.status({ checks: "running" }), { text: "running", tone: "amber" });
  assert.deepStrictEqual(pr.status({ checks: "failed", failed: 3 }), { text: "3 failed", tone: "red" });
  assert.deepStrictEqual(pr.status({ checks: "none" }), { text: "no checks", tone: "grey" });
});

test("rows: newest first, 3 on medium, 8 on large", () => {
  const items = [];
  for (let i = 1; i <= 10; i++) items.push({ repo: "r", number: i, updated: "2026-12-" + String(10 + i).padStart(2, "0") });
  const m = pr.rows(items, "m");
  assert.deepStrictEqual(m.map(p => p.number), [10, 9, 8]);
  assert.strictEqual(pr.rows(items, "l").length, 8);
  assert.deepStrictEqual(pr.rows(null, "m"), []);
});

test("foot: empty and old", () => {
  assert.strictEqual(pr.foot(0, false, 2), "Your open pull requests on GitHub");
  assert.strictEqual(pr.foot(0, false, 0), "No open pull requests");
  assert.match(pr.foot(1700000000, true, 2), /^as of \d\d:\d\d$/);
});
