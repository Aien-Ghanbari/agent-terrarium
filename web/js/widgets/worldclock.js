  // ---------- widget: World clock (s) ----------
  // Time in a second place, using Intl and an IANA zone from localStorage
  // `terrarium-world` (default "America/New_York").
  const WorldClockMath = (function () {
    const DEFAULT_ZONE = "America/New_York";
    const KEY = "terrarium-world";

    function validZone(z) {
      if (typeof z !== "string" || !z.trim()) return false;
      try {
        new Intl.DateTimeFormat("en-US", { timeZone: z.trim() });
        return true;
      } catch (e) { return false; }
    }

    // Parse a plain IANA string, JSON string, or { zone, label } object.
    function parseConfig(raw) {
      let zone = "";
      let label = "";
      if (typeof raw === "string") {
        const s = raw.trim();
        if (s.startsWith("{") || s.startsWith("\"")) {
          try {
            const v = JSON.parse(s);
            if (typeof v === "string") zone = v;
            else if (v && typeof v === "object") {
              if (typeof v.zone === "string") zone = v.zone;
              if (typeof v.label === "string") label = v.label.trim();
            }
          } catch (e) {}
        } else {
          zone = s;
        }
      }
      if (!validZone(zone)) { zone = DEFAULT_ZONE; label = ""; }
      else zone = zone.trim();
      return { zone, city: label || cityFor(zone) };
    }

    function cityFor(zone) {
      const part = String(zone || DEFAULT_ZONE).split("/").pop() || zone;
      return part.replace(/_/g, " ");
    }

    function readConfig(storage) {
      try {
        const s = storage || (typeof localStorage !== "undefined" ? localStorage : null);
        return parseConfig(s ? s.getItem(KEY) : null);
      } catch (e) { return parseConfig(null); }
    }

    function partsOf(zone, ms) {
      const fmt = new Intl.DateTimeFormat("en-GB", {
        timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23",
      });
      const out = {};
      fmt.formatToParts(new Date(ms)).forEach((p) => { if (p.type !== "literal") out[p.type] = p.value; });
      const hr = out.hour === "24" ? "00" : out.hour;
      return {
        year: Number(out.year), month: Number(out.month), day: Number(out.day),
        hour: Number(hr), minute: Number(out.minute),
        hhmm: hr + ":" + out.minute,
        weekday: out.weekday,
      };
    }

    const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    function formatOffset(diffMins) {
      if (!diffMins) return "local";
      const sign = diffMins > 0 ? "+" : "-";
      const abs = Math.abs(diffMins);
      const h = Math.floor(abs / 60), m = abs % 60;
      return m ? sign + h + "h " + m + "m" : sign + h + "h";
    }

    function format(zone, ms, label) {
      const cfg = validZone(zone) ? { zone, city: label || cityFor(zone) } : parseConfig(null);
      const t = partsOf(cfg.zone, ms);
      const loc = new Date(ms);
      const targetWall = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute);
      const localWall = Date.UTC(loc.getFullYear(), loc.getMonth(), loc.getDate(), loc.getHours(), loc.getMinutes());
      const diffMins = Math.round((targetWall - localWall) / 60000);
      const dayDelta = Math.round((Date.UTC(t.year, t.month - 1, t.day) - Date.UTC(loc.getFullYear(), loc.getMonth(), loc.getDate())) / 86400000);
      const dayRel = dayDelta === 0 ? "Today" : dayDelta === 1 ? "Tomorrow" : dayDelta === -1 ? "Yesterday" : t.weekday;
      return {
        zone: cfg.zone,
        city: cfg.city,
        time: t.hhmm,
        dateLine: t.weekday + ", " + t.day + " " + MONTHS_SHORT[t.month - 1],
        dayRel,
        offset: formatOffset(diffMins),
      };
    }

    const api = { DEFAULT_ZONE, KEY, validZone, parseConfig, cityFor, readConfig, format };
    if (typeof module !== "undefined") module.exports = api;
    return api;
  })();

  if (typeof Terrarium !== "undefined") {
    (function () {
      let ref = null;
      function tick() {
        if (!ref || !ref.el.isConnected) return;
        const cfg = WorldClockMath.readConfig();
        const w = WorldClockMath.format(cfg.zone, Date.now(), cfg.city);
        ref.city.textContent = w.city;
        ref.time.textContent = w.time;
        ref.date.textContent = w.dateLine;
        ref.diff.textContent = w.dayRel + " · " + w.offset;
      }
      (function loop() {
        const ms = Date.now();
        setTimeout(() => { tick(); loop(); }, 60000 - (ms % 60000) + 50);
      })();

      Terrarium.widget({
        id: "worldclock",
        name: "World clock",
        sizes: ["s"],
        on: false,
        render(el) {
          if (!el._wc || !el.contains(el._wc.time)) {
            el.textContent = "";
            el.classList.add("w-world");
            const lab = document.createElement("div");
            lab.className = "lab";
            lab.textContent = "World";
            const city = document.createElement("div");
            city.className = "wc-city";
            const time = document.createElement("div");
            time.className = "wc-time";
            const date = document.createElement("div");
            date.className = "wc-date";
            const diff = document.createElement("div");
            diff.className = "wc-diff";
            el.append(lab, city, time, date, diff);
            el._wc = { el, city, time, date, diff };
          }
          ref = el._wc;
          tick();
        },
      });
    })();
  }
