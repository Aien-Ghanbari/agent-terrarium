// Page-only widgets (V12 part A): node --test tests/
const test = require("node:test");
const assert = require("node:assert");

const SAYINGS = require("../web/js/sayings.js");
const saying = require("../web/js/widgets/saying.js");
const sunmoon = require("../web/js/widgets/sunmoon.js");
const focus = require("../web/js/widgets/focus.js");
const worldclock = require("../web/js/widgets/worldclock.js");
const countdown = require("../web/js/widgets/countdown.js");

function memStorage(initial) {
  const data = Object.assign({}, initial);
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

// ---------- Sayings ----------

test("sayings list has ~100 unique short lines", () => {
  assert.ok(SAYINGS.length >= 95 && SAYINGS.length <= 110);
  const seen = new Set();
  SAYINGS.forEach((s) => {
    assert.strictEqual(typeof s, "string");
    assert.ok(s.trim().length > 10 && s.length <= 85, "unexpected length: " + s);
    assert.ok(!seen.has(s), "duplicate saying: " + s);
    seen.add(s);
  });
});

test("saying-of-the-day stays stable within a day and advances daily", () => {
  const morning = new Date(2026, 11, 14, 8, 15).getTime();
  const night = new Date(2026, 11, 14, 23, 50).getTime();
  const nextDay = new Date(2026, 11, 15, 9, 0).getTime();
  assert.strictEqual(saying.pick(SAYINGS, morning), saying.pick(SAYINGS, night));
  assert.notStrictEqual(saying.pick(SAYINGS, morning), saying.pick(SAYINGS, nextDay));
  assert.strictEqual(saying.dayIndex(nextDay) - saying.dayIndex(morning), 1);
  assert.strictEqual(saying.pick(["a", "b"], new Date(2026, 0, 1).getTime() + 86400000 * 2).length, 1);
  assert.strictEqual(saying.pick([], morning), "");
  assert.deepStrictEqual(saying.combined(["one"], ["  two ", ""]), ["one", "two"]);
});

// ---------- Sun and moon ----------

test("moon phase matches reference epoch, quarters and full moon", () => {
  const day = 86400000;
  const newMoon = sunmoon.moon(sunmoon.EPOCH);
  assert.strictEqual(newMoon.name, "New moon");
  assert.strictEqual(newMoon.illum, 0);
  assert.strictEqual(sunmoon.moonPath(newMoon.phase, 14, 14, 11), "");

  const firstQ = sunmoon.moon(sunmoon.EPOCH + sunmoon.SYNODIC * 0.25 * day);
  assert.strictEqual(firstQ.name, "First quarter");
  assert.strictEqual(firstQ.illum, 50);

  const fullMoon = sunmoon.moon(sunmoon.EPOCH + sunmoon.SYNODIC * 0.5 * day);
  assert.strictEqual(fullMoon.name, "Full moon");
  assert.strictEqual(fullMoon.illum, 100);
  assert.ok(sunmoon.moonPath(fullMoon.phase, 14, 14, 11).endsWith("Z"));

  const lastQ = sunmoon.moon(sunmoon.EPOCH + sunmoon.SYNODIC * 0.75 * day);
  assert.strictEqual(lastQ.name, "Last quarter");
  assert.strictEqual(lastQ.illum, 50);

  const dec14 = sunmoon.moon(Date.UTC(2026, 11, 14, 12, 0));
  assert.ok(dec14.phase > 0.1 && dec14.phase < 0.25);
  assert.strictEqual(dec14.name, "Waxing crescent");
});

test("dayLength formats minutes cleanly", () => {
  assert.strictEqual(sunmoon.dayLength(507), "8h 27m");
  assert.strictEqual(sunmoon.dayLength(480), "8h");
  assert.strictEqual(sunmoon.dayLength(45), "45m");
  assert.strictEqual(sunmoon.dayLength(null), "–");
});

// ---------- Focus ----------

test("focus timer math: idle, start, tick across reload, done, stop", () => {
  const t0 = 1_700_000_000_000;
  const store = memStorage();

  const idle = focus.state(focus.readSaved(store), t0);
  assert.strictEqual(idle.mode, "idle");
  assert.strictEqual(idle.text, "25:00");
  assert.strictEqual(idle.progress, 0);

  // Tap to start
  const started = focus.toggle(focus.readSaved(store), t0);
  focus.writeSaved(started, store);
  assert.strictEqual(started.end, t0 + 25 * 60000);

  // 10 minutes later (simulating a reload reading from the same storage)
  const mid = focus.state(focus.readSaved(store), t0 + 10 * 60000);
  assert.strictEqual(mid.mode, "run");
  assert.strictEqual(mid.text, "15:00");
  assert.ok(Math.abs(mid.progress - 0.4) < 1e-9);

  // 1 second before finish -> 00:01
  assert.strictEqual(focus.state(focus.readSaved(store), started.end - 500).text, "00:01");

  // Finished
  const done = focus.state(focus.readSaved(store), started.end + 1000);
  assert.strictEqual(done.mode, "done");
  assert.strictEqual(done.text, "00:00");
  assert.strictEqual(done.progress, 1);

  // Tap to stop / reset
  const stopped = focus.toggle(focus.readSaved(store), started.end + 1000);
  focus.writeSaved(stopped, store);
  assert.strictEqual(focus.readSaved(store), null);
  assert.strictEqual(focus.state(focus.readSaved(store), started.end + 1000).mode, "idle");
});

// ---------- World clock ----------

test("world clock reads zone from storage, falls back to America/New_York, formats with Intl", () => {
  assert.deepStrictEqual(worldclock.parseConfig(null), { zone: "America/New_York", city: "New York" });
  assert.deepStrictEqual(worldclock.parseConfig("Asia/Tokyo"), { zone: "Asia/Tokyo", city: "Tokyo" });
  assert.deepStrictEqual(worldclock.parseConfig(JSON.stringify({ zone: "Europe/Paris", label: "Home" })),
    { zone: "Europe/Paris", city: "Home" });
  assert.deepStrictEqual(worldclock.parseConfig("Mars/Olympus"), { zone: "America/New_York", city: "New York" });

  const store = memStorage({ "terrarium-world": "UTC" });
  assert.strictEqual(worldclock.readConfig(store).zone, "UTC");

  const ms = Date.UTC(2026, 11, 14, 15, 5);
  const utc = worldclock.format("UTC", ms);
  assert.strictEqual(utc.time, "15:05");
  assert.strictEqual(utc.city, "UTC");
  assert.strictEqual(utc.dateLine, "Mon, 14 Dec");
});

// ---------- Countdown ----------

test("countdown handles empty, future, today, past and invalid dates", () => {
  const now = new Date(2026, 11, 14, 21, 30).getTime();   // 14 Dec 2026

  assert.deepStrictEqual(countdown.calc(null, now), { empty: true });
  assert.deepStrictEqual(countdown.calc({ title: "Trip", date: "" }, now), { empty: true });
  assert.deepStrictEqual(countdown.calc({ title: "Bad", date: "2026-02-30" }, now), { empty: true });

  const tomorrow = countdown.calc({ title: "Launch", date: "2026-12-15" }, now);
  assert.deepStrictEqual(tomorrow, {
    empty: false, title: "Launch", days: 1, num: "1", unit: "day", dateLabel: "15 December", status: "future",
  });

  const trip = countdown.calc({ title: "Trip", date: "2027-03-03" }, now);
  assert.strictEqual(trip.empty, false);
  assert.strictEqual(trip.days, 79);
  assert.strictEqual(trip.num, "79");
  assert.strictEqual(trip.unit, "days");
  assert.strictEqual(trip.dateLabel, "3 March 2027");
  assert.strictEqual(trip.status, "future");

  const today = countdown.calc({ title: "Demo", date: "2026-12-14" }, now);
  assert.strictEqual(today.days, 0);
  assert.strictEqual(today.num, "Today");
  assert.strictEqual(today.unit, "");
  assert.strictEqual(today.status, "today");

  const past = countdown.calc({ title: "Release", date: "2026-12-11" }, now);
  assert.strictEqual(past.days, -3);
  assert.strictEqual(past.num, "3");
  assert.strictEqual(past.unit, "days ago");
  assert.strictEqual(past.status, "past");

  const store = memStorage({ "terrarium-countdown": JSON.stringify({ title: "Trip", date: "2027-03-03" }) });
  assert.deepStrictEqual(countdown.readSaved(store), { title: "Trip", date: "2027-03-03" });
});
