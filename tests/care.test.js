const test = require("node:test");
const assert = require("node:assert/strict");
const care = require("../web/js/13-care.js");
const M = 60000;

test("screen care dims after quiet, darkens when OLED care is idle or at night, and wakes on activity", () => {
  const t = 100 * M;
  const base = { lastEvent: t, lastHeard: t + 9 * M, oledCare: true };
  assert.equal(care.state(t + 9 * M, base), "awake");
  assert.equal(care.state(t + 10 * M, base), "dim");
  assert.equal(care.state(t + 30 * M, { ...base, lastHeard: t + 29 * M, noWorkingSince: t }), "dark");
  assert.equal(care.state(t + 30 * M, { ...base, lastHeard: t + 29 * M, night: true }), "dark");
  assert.equal(care.state(t + 30 * M, { ...base, lastHeard: t + 29 * M, night: true, oledCare: false }), "night");
  assert.equal(care.state(t + 31 * M, { ...base, lastHeard: t }), "black");
  assert.equal(care.state(t + 31 * M, { ...base, lastHeard: t, touchAt: t + 31 * M }), "awake");
  assert.equal(care.state(t + 31 * M, { ...base, lastEvent: t + 31 * M, lastHeard: t + 31 * M }), "awake");
  // a touch at night keeps the screen awake for five minutes, then it goes dark again
  const night = { ...base, lastHeard: t + 40 * M, night: true, touchAt: t + 36 * M };
  assert.equal(care.state(t + 40 * M, night), "awake");
  assert.equal(care.state(t + 41 * M, night), "dark");
});

test("orbit stays on a four-pixel-wide circle and changes rounded pixel positions within five minutes", () => {
  const seen = new Set();
  const positions = [];
  for (let ms = 0; ms <= 60 * M; ms += 1000) {
    const p = care.offset(ms);
    assert.ok(Math.hypot(p.x, p.y) <= 2.000001);
    positions.push(Math.round(p.x) + "," + Math.round(p.y));
    seen.add(positions.at(-1));
  }
  assert.ok(seen.size >= 8);
  for (let start = 0; start + 5 * M < positions.length * 1000; start += 1000) {
    const end = start + 5 * M;
    assert.ok(positions[start / 1000] !== positions[end / 1000], "rounded position changed within five minutes");
  }
});

test("bright fills calm after three minutes and relight when chat data changes", () => {
  const t = 200 * M;
  const chat = { c: 17, mood: "needs", title: "Review", since: t };
  assert.equal(care.calmFill(chat, t), false);
  assert.equal(care.calmFill(chat, t + 3 * M), true);
  assert.equal(care.calmFill({ ...chat, title: "Review now" }, t + 3 * M), false);
  assert.equal(care.calmFill({ ...chat, title: "Review now" }, t + 6 * M), true);
});
