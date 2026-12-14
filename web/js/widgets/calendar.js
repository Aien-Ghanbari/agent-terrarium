  // ---------- widget: Calendar (m, l) ----------
  // The day on the left; on the right today's events still to come, tomorrow's
  // first, and Coming up. Data: state.calendar, from sources/calendar.py. Titles
  // come from elsewhere: only ever set with textContent.
  (function () {
    const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August",
      "September", "October", "November", "December"];
    const OLD_AFTER = 45 * 60;        // seconds before "as of" shows
    const SHOW = { m: { today: 2, tomorrow: 1, coming: 2 }, l: { today: 8, tomorrow: 3, coming: 6 } };

    // "2026-12-14" -> a local date at noon, or null
    function parseDay(iso) {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
      return m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : null;
    }

    // Today's events that have not ended by `nowMs`, in the order they came.
    function remaining(events, nowMs) {
      return (Array.isArray(events) ? events : []).filter((e) => e && typeof e.title === "string"
        && !(typeof e.ends === "number" && e.ends * 1000 < nowMs));
    }

    // "1 day", "3 days"
    function daysWord(n) { return n === 1 ? "1 day" : n + " days"; }

    // Same title, same colour: a small hash into five.
    function dotClass(title) {
      let h = 0;
      for (const c of String(title)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
      return "d" + (h % 5);
    }

    const api = { parseDay, remaining, daysWord, dotClass, OLD_AFTER };
    if (typeof module !== "undefined") module.exports = api;
    if (typeof Terrarium === "undefined") return;

    function div(cls, parent) {
      const d = document.createElement("div");
      d.className = cls;
      if (parent) parent.appendChild(d);
      return d;
    }

    function row(parent, when, whenCls, title, dot) {
      const r = div("cal-row", parent);
      div("cal-when" + (whenCls ? " " + whenCls : ""), r).textContent = when;
      div("cal-dot " + dot, r);
      div("cal-title", r).textContent = title;
      return r;
    }

    function build(el, size) {
      const root = div("cal", el);
      const ref = { root, size };
      const left = div("cal-left", root);
      ref.weekday = div("cal-weekday", left);
      ref.num = div("cal-num", left);
      ref.month = div("cal-month", left);
      ref.list = div("cal-list", root);
      ref.note = div("cal-note", root);
      return ref;
    }

    // drop rows from the end until the list fits its tile
    function fit(list) {
      const rows = Array.prototype.slice.call(list.children);
      for (let i = rows.length - 1; i > 0 && list.scrollHeight > list.clientHeight + 1; i--) {
        rows[i].style.display = "none";
        // a heading left with nothing under it goes too
        if (i > 0 && rows[i - 1].classList.contains("cal-head")) rows[i - 1].style.display = "none";
      }
    }

    Terrarium.widget({
      id: "calendar",
      name: "Calendar",
      sizes: ["m", "l"],
      needs: "calendar",
      render(el, c, size) {
        let ref = el._cal;
        if (!ref || ref.size !== size || !el.contains(ref.root)) {
          el.textContent = "";
          ref = build(el, size);
          el._cal = ref;
        }
        const day = parseDay(c.date) || new Date();
        ref.weekday.textContent = DAYS[day.getDay()];
        ref.num.textContent = String(day.getDate());
        ref.month.textContent = size === "l" ? MONTHS[day.getMonth()] : "";

        const show = SHOW[size] || SHOW.m;
        ref.list.textContent = "";
        const today = remaining(c.today, Date.now()).slice(0, show.today);
        today.forEach((e) => row(ref.list, e.all_day ? "All day" : e.time || "", "", e.title, dotClass(e.title)));
        if (!today.length) div("cal-empty", ref.list).textContent = "Nothing more today";

        const next = new Date(day.getTime() + 86400000);
        (Array.isArray(c.tomorrow) ? c.tomorrow : []).slice(0, show.tomorrow).forEach((e) => {
          const t = e.all_day || !e.time ? e.title : e.title + ", " + e.time;
          row(ref.list, DAYS[next.getDay()].slice(0, 3), "", t, dotClass(e.title));
        });

        const coming = (Array.isArray(c.coming) ? c.coming : []).slice(0, show.coming);
        if (coming.length) {
          div("cal-head", ref.list).textContent = "Coming up";
          coming.forEach((e) => row(ref.list, daysWord(e.days), "soon", e.title, dotClass(e.title)));
        }
        fit(ref.list);

        const old = typeof lostMac === "function" && lostMac();
        const stale = c.t && Date.now() / 1000 - c.t > OLD_AFTER;
        if ((old || stale) && c.t) {
          const d = new Date(c.t * 1000);
          ref.note.textContent = "as of " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
        } else {
          ref.note.textContent = "";
        }
      },
    });
  })();
