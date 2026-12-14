  // ---------- the Clock widget: time, weekday, date, to the minute ----------
  // The pure part (the three texts for a moment) touches no page, so Node can
  // test it: tests/clock-break.test.js loads this file.
  const ClockMath = (function () {
    const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const MONTHS = ["January", "February", "March", "April", "May", "June", "July",
                    "August", "September", "October", "November", "December"];
    function two(n) { return (n < 10 ? "0" : "") + n; }
    // "HH:MM" of a moment, in the device's time zone
    function hhmm(ms) { const d = new Date(ms); return two(d.getHours()) + ":" + two(d.getMinutes()); }
    // { time: "15:20", day: "Friday", date: "11 December" }
    function parts(ms) {
      const d = new Date(ms);
      return { time: hhmm(ms), day: DAYS[d.getDay()], date: d.getDate() + " " + MONTHS[d.getMonth()] };
    }
    // milliseconds until the next full minute (never 0)
    function toNextMinute(ms) { return 60000 - (ms % 60000); }
    const api = { hhmm, parts, toNextMinute };
    if (typeof module !== "undefined") module.exports = api;
    return api;
  })();

  if (typeof Terrarium !== "undefined") {
    let clockEls = null;
    function clockTick() {
      if (!clockEls || !clockEls.time.isConnected) return;
      const p = ClockMath.parts(Date.now());
      clockEls.time.textContent = p.time;
      clockEls.day.textContent = p.day;
      clockEls.date.textContent = p.date;
    }
    // on the minute, every minute; no seconds
    (function loop() { setTimeout(() => { clockTick(); loop(); }, ClockMath.toNextMinute(Date.now()) + 50); })();

    Terrarium.widget({
      id: "clock",
      name: "Clock",
      sizes: ["s"],
      render(el) {
        if (!el.firstChild) {
          el.classList.add("w-clock");
          const time = document.createElement("div"), day = document.createElement("div"), date = document.createElement("div");
          time.className = "ck-time"; day.className = "ck-day"; date.className = "ck-date";
          el.append(time, day, date);
          clockEls = { time, day, date };
        }
        clockEls = { time: el.children[0], day: el.children[1], date: el.children[2] };
        clockTick();
      },
    });
  }
