// The Battery tile's maths: node --test tests/
const test = require("node:test");
const assert = require("node:assert");
const bt = require("../web/js/widgets/battery.js");

test("tone: green, amber under 20, red under 10", () => {
  assert.strictEqual(bt.tone(84), "ok");
  assert.strictEqual(bt.tone(20), "ok");
  assert.strictEqual(bt.tone(19), "warn");
  assert.strictEqual(bt.tone(10), "warn");
  assert.strictEqual(bt.tone(9), "low");
});

test("line says what fits", () => {
  const t = new Date(2026, 11, 14, 15, 28).getTime() / 1000;
  assert.strictEqual(bt.line({ pct: 84, state: "charging", mins: 42, t }, false), "charging · full 16:10");
  assert.strictEqual(bt.line({ pct: 84, state: "charging", mins: null, t }, false), "charging");
  assert.strictEqual(bt.line({ pct: 100, state: "charged", mins: null, t }, false), "charged");
  assert.strictEqual(bt.line({ pct: 85, state: "plugged", mins: null, t }, false), "plugged in");
  assert.strictEqual(bt.line({ pct: 61, state: "battery", mins: 245, t }, false), "on battery · 4 h 5 min left");
  assert.strictEqual(bt.line({ pct: 61, state: "battery", mins: 120, t }, false), "on battery · 2 h left");
  assert.strictEqual(bt.line({ pct: 5, state: "battery", mins: 9, t }, false), "on battery · 9 min left");
  assert.strictEqual(bt.line({ pct: 61, state: "battery", mins: null, t }, false), "on battery");
  assert.strictEqual(bt.line({ pct: 61, state: "battery", mins: 245, t }, true), "as of 15:28");
});
