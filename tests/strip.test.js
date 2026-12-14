// Keeping the pets inside the strip: node --test tests/
const test = require("node:test");
const assert = require("node:assert");
const s = require("../web/js/00-strip.js");

test("fit leaves a piece that is already inside", () => {
  assert.strictEqual(s.fit(50, 20, 0, 200), 50);
});

test("fit pulls a piece back from either edge", () => {
  assert.strictEqual(s.fit(-30, 20, 8, 200), 8);
  assert.strictEqual(s.fit(500, 20, 8, 200), 180);
});

test("fit centres a piece that is wider than the room", () => {
  assert.strictEqual(s.fit(0, 100, 0, 60), -20);
});

test("standY puts the feet on the ground line", () => {
  const y = s.standY(187, 44, 45);
  assert.strictEqual(y + 45 * 13 / 15, 143);
});

test("outside names each side a box sticks out of", () => {
  const box = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
  assert.deepStrictEqual(s.outside(box(0, 0, 100, 100), 100, 100), []);
  assert.deepStrictEqual(s.outside(box(-5, 0, 100, 100), 100, 100), ["left 5"]);
  assert.deepStrictEqual(s.outside(box(0, -2, 130, 104), 100, 100), ["right 30", "top 2", "bottom 4"]);
  assert.deepStrictEqual(s.outside(box(-1, 0, 100, 100), 100, 100, 2), []);
});
