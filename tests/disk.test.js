// The Disk tile's maths: node --test tests/
const test = require("node:test");
const assert = require("node:assert");
const dk = require("../web/js/widgets/disk.js");

test("tone: green under 80, amber 80-89, red from 90", () => {
  assert.strictEqual(dk.tone(64), "ok");
  assert.strictEqual(dk.tone(79), "ok");
  assert.strictEqual(dk.tone(80), "warn");
  assert.strictEqual(dk.tone(89), "warn");
  assert.strictEqual(dk.tone(90), "low");
});

test("fmtSpace and line format free space and old", () => {
  const t = new Date(2026, 11, 14, 15, 28).getTime() / 1000;
  assert.strictEqual(dk.fmtSpace(1_200_000_000_000), "1.2 TB");
  assert.strictEqual(dk.fmtSpace(180_000_000_000), "180 GB");
  assert.strictEqual(dk.fmtSpace(34_900_000_000), "34.9 GB");
  assert.strictEqual(dk.fmtSpace(500_000_000), "500 MB");
  assert.strictEqual(dk.line({ free: 180_000_000_000, t }, false), "180 GB free");
  assert.strictEqual(dk.line({ free: 180_000_000_000, t }, true), "as of 15:28");
});
