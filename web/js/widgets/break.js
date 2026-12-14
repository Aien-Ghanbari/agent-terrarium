  // ---------- the Break widget: how long until the next stretch ----------
  // The pure part touches no page, so Node can test it: tests/clock-break.test.js
  // loads this file. The timing is the knock's (08-knock.js): BREAK_AFTER of
  // use since the later of the start of the stretch of use and the last break.
  const BreakMath = (function () {
    const AWAY = 5 * 60000;   // as in breakDue(): a gap this long means away from the desk
    // What the tile shows. in: knock "on"/"off", now, start and last of the
    // stretch of use (ms, 0 when unknown), lastAck, after (ms), knocking.
    // out: { mode: "off" | "away" | "knock" | "count", progress 0..1, minLeft, at (ms) }
    function state(o) {
      if (o.knock !== "on") return { mode: "off", progress: 0, minLeft: 0, at: 0 };
      if (o.knocking) return { mode: "knock", progress: 1, minLeft: 0, at: 0 };
      if (!o.start || o.now - o.last > AWAY) return { mode: "away", progress: 0, minLeft: 0, at: 0 };
      const since = Math.max(o.start, o.lastAck || 0);
      const at = since + o.after;
      const left = at - o.now;
      if (left <= 0) return { mode: "knock", progress: 1, minLeft: 0, at };
      return { mode: "count", progress: Math.max(0, Math.min(1, 1 - left / o.after)),
               minLeft: Math.ceil(left / 60000), at };
    }
    const api = { state };
    if (typeof module !== "undefined") module.exports = api;
    return api;
  })();

  if (typeof Terrarium !== "undefined") {
    const bk = {};
    const SVGNS = "http://www.w3.org/2000/svg";
    function bkSvg(parent, tag, attrs) {
      const n = document.createElementNS(SVGNS, tag);
      for (const k in attrs) n.setAttribute(k, attrs[k]);
      parent.appendChild(n);
      return n;
    }
    function breakDraw() {
      if (!bk.bar || !bk.bar.isConnected) return;
      const act = (typeof data !== "undefined" && data && !lostMac()) ? data.active : null;
      const s = BreakMath.state({
        knock: settings.knock, now: Date.now(), start: act ? act.start * 1000 : 0,
        last: act ? act.last * 1000 : 0, lastAck, after: breakAfter(), knocking: !!knocking,
      });
      bk.root.dataset.mode = s.mode;
      bk.bar.setAttribute("stroke-dasharray", (s.mode === "count" ? Math.max(0.5, s.progress * 100) : s.mode === "knock" ? 100 : 0) + " 100");
      if (s.mode === "count") {
        bk.big.textContent = s.minLeft; bk.small.textContent = "min";
        bk.foot.textContent = "stretch at " + ClockMath.hhmm(s.at);
      } else if (s.mode === "knock") {
        bk.big.textContent = "Now"; bk.small.textContent = "";
        bk.foot.textContent = "time for a stretch";
      } else if (s.mode === "away") {
        bk.big.textContent = "-"; bk.small.textContent = "";
        bk.foot.textContent = "not at the desk";
      } else {
        bk.big.textContent = "Off"; bk.small.textContent = "";
        bk.foot.textContent = "the knock is off";
      }
    }
    // started on the first draw, once clock.js (which loads after this file) exists
    let bkTimer = false;
    function bkLoop() { setTimeout(() => { breakDraw(); bkLoop(); }, ClockMath.toNextMinute(Date.now()) + 50); }

    Terrarium.widget({
      id: "break",
      name: "Break",
      sizes: ["s"],
      render(el) {
        if (!el.firstChild) {
          el.classList.add("w-break");
          const lab = document.createElement("div");
          lab.className = "lab"; lab.textContent = "Break";
          const dial = document.createElement("div");
          dial.className = "bk-dial";
          const svg = bkSvg(dial, "svg", { viewBox: "0 0 100 100", "aria-hidden": "true" });
          const arc = "M21.7 78.3 A40 40 0 1 1 78.3 78.3";
          bkSvg(svg, "path", { d: arc, class: "bk-back" });
          bkSvg(svg, "path", { d: arc, class: "bk-bar", pathLength: 100, "stroke-dasharray": "0 100" });
          const mid = document.createElement("div");
          mid.className = "bk-mid";
          const big = document.createElement("b"), small = document.createElement("span");
          mid.append(big, small);
          dial.appendChild(mid);
          const foot = document.createElement("div");
          foot.className = "bk-foot";
          el.append(lab, dial, foot);
        }
        bk.root = el;
        bk.bar = el.querySelector(".bk-bar");
        bk.big = el.querySelector(".bk-mid b");
        bk.small = el.querySelector(".bk-mid span");
        bk.foot = el.querySelector(".bk-foot");
        if (!bkTimer) { bkTimer = true; bkLoop(); }
        breakDraw();
      },
    });
  }
