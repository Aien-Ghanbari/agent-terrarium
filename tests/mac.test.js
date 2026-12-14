// The Mac widget's maths: node --test tests/
const test = require("node:test");
const assert = require("node:assert");
const mac = require("../web/js/widgets/mac.js");

test("swap note: none, some, swapping, unknown", () => {
  assert.deepStrictEqual(mac.swapNote({ swap: 0, swapping: false }), { text: "no swap", swapping: false });
  assert.deepStrictEqual(mac.swapNote({ swap: 1.4, swapping: false }), { text: "swap 1.4 GB", swapping: false });
  assert.deepStrictEqual(mac.swapNote({ swap: 2, swapping: true }), { text: "swap 2 GB", swapping: true });
  assert.deepStrictEqual(mac.swapNote({}), { text: "", swapping: false });
  assert.deepStrictEqual(mac.swapNote(null), { text: "", swapping: false });
});

test("freshness: ok, old by age, old when the Mac is lost, missing", () => {
  const now = 1e12;
  assert.strictEqual(mac.freshness({ t: now / 1000 - 20 }, now, false), "ok");
  assert.strictEqual(mac.freshness({ t: now / 1000 - 200 }, now, false), "old");
  assert.strictEqual(mac.freshness({ t: now / 1000 }, now, true), "old");
  assert.strictEqual(mac.freshness({}, now, false), "old");
  assert.strictEqual(mac.freshness(null, now, false), "missing");
});
