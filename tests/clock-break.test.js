// The Clock and Break maths: node --test tests/
const test = require("node:test");
const assert = require("node:assert");
const clock = require("../web/js/widgets/clock.js");
const brk = require("../web/js/widgets/break.js");

const MIN = 60000, AFTER = 50 * MIN;
const base = { knock: "on", knocking: false, after: AFTER, lastAck: 0 };

test("parts gives time, weekday and date", () => {
  const t = new Date(2026, 11, 11, 15, 5).getTime();
  assert.deepStrictEqual(clock.parts(t), { time: "15:05", day: "Friday", date: "11 December" });
});

test("toNextMinute counts to the full minute", () => {
  assert.strictEqual(clock.toNextMinute(120000), 60000);
  assert.strictEqual(clock.toNextMinute(120000 + 45000), 15000);
});

test("break counts down toward the stretch", () => {
  const now = 1e12, s = brk.state({ ...base, now, start: now - 28 * MIN, last: now - 1000 });
  assert.strictEqual(s.mode, "count");
  assert.strictEqual(s.minLeft, 22);
  assert.strictEqual(s.at, now + 22 * MIN);
  assert.ok(Math.abs(s.progress - 28 / 50) < 1e-9);
});

test("a break taken later than the start restarts the count", () => {
  const now = 1e12, s = brk.state({ ...base, now, start: now - 90 * MIN, last: now, lastAck: now - 10 * MIN });
  assert.strictEqual(s.minLeft, 40);
});

test("break is due once the time is up, and while knocking", () => {
  const now = 1e12;
  assert.strictEqual(brk.state({ ...base, now, start: now - 51 * MIN, last: now }).mode, "knock");
  assert.strictEqual(brk.state({ ...base, now, start: now - 5 * MIN, last: now, knocking: true }).mode, "knock");
});

test("break says off when the knock is off, away when not at the desk", () => {
  const now = 1e12;
  assert.strictEqual(brk.state({ ...base, knock: "off", now, start: now - MIN, last: now }).mode, "off");
  assert.strictEqual(brk.state({ ...base, now, start: now - 30 * MIN, last: now - 6 * MIN }).mode, "away");
  assert.strictEqual(brk.state({ ...base, now, start: 0, last: 0 }).mode, "away");
});
