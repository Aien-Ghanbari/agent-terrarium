  // ---------- widget: Countdown (s) ----------
  // Days until a named date from localStorage `terrarium-countdown` as
  // {"title","date"}. Shows a calm empty state when unset.
  const CountdownMath = (function () {
    const KEY = "terrarium-countdown";
    const MONTHS = ["January", "February", "March", "April", "May", "June",
                    "July", "August", "September", "October", "November", "December"];

    function parseDay(iso) {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof iso === "string" ? iso.trim() : "");
      if (!m) return null;
      const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
      const check = new Date(y, mo - 1, d);
      if (check.getFullYear() !== y || check.getMonth() !== mo - 1 || check.getDate() !== d) return null;
      return { y, m: mo, d };
    }

    function readSaved(storage) {
      try {
        const s = storage || (typeof localStorage !== "undefined" ? localStorage : null);
        if (!s) return null;
        const raw = JSON.parse(s.getItem(KEY) || "null");
        return raw && typeof raw === "object" ? raw : null;
      } catch (e) { return null; }
    }

    function calc(entry, nowMs) {
      if (!entry || typeof entry !== "object") return { empty: true };
      const parsed = parseDay(entry.date);
      if (!parsed) return { empty: true };
      const title = typeof entry.title === "string" ? entry.title.trim() : "";
      const now = new Date(nowMs);
      const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
      const targetUtc = Date.UTC(parsed.y, parsed.m - 1, parsed.d);
      const days = Math.round((targetUtc - todayUtc) / 86400000);
      const abs = Math.abs(days);
      const status = days > 0 ? "future" : days === 0 ? "today" : "past";
      const num = days === 0 ? "Today" : String(abs);
      const unit = days === 0 ? "" : abs === 1 ? (days > 0 ? "day" : "day ago") : (days > 0 ? "days" : "days ago");
      const dateLabel = parsed.d + " " + MONTHS[parsed.m - 1] + (parsed.y !== now.getFullYear() ? " " + parsed.y : "");
      return { empty: false, title: title || "Countdown", days, num, unit, dateLabel, status };
    }

    const api = { KEY, parseDay, readSaved, calc };
    if (typeof module !== "undefined") module.exports = api;
    return api;
  })();

  if (typeof Terrarium !== "undefined") {
    Terrarium.widget({
      id: "countdown",
      name: "Countdown",
      sizes: ["s"],
      on: false,
      render(el) {
        let ref = el._cd;
        if (!ref || !el.contains(ref.body)) {
          el.textContent = "";
          el.classList.add("w-countdown");
          const lab = document.createElement("div");
          lab.className = "lab";
          lab.textContent = "Countdown";
          const body = document.createElement("div");
          body.className = "cd-body";
          const title = document.createElement("div");
          title.className = "cd-title";
          const big = document.createElement("div");
          big.className = "cd-big";
          const num = document.createElement("b");
          const unit = document.createElement("span");
          big.append(num, unit);
          const date = document.createElement("div");
          date.className = "cd-date";
          body.append(title, big);
          el.append(lab, body, date);
          ref = el._cd = { body, title, num, unit, date };
        }
        const c = CountdownMath.calc(CountdownMath.readSaved(), Date.now());
        el.dataset.state = c.empty ? "empty" : c.status;
        if (c.empty) {
          ref.title.textContent = "No date set";
          ref.num.textContent = "–";
          ref.unit.textContent = "";
          ref.date.textContent = "Set in Settings";
        } else {
          ref.title.textContent = c.title;
          ref.num.textContent = c.num;
          ref.unit.textContent = c.unit;
          ref.date.textContent = c.dateLabel;
        }
      },
    });
  }
