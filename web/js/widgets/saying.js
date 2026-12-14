  // ---------- widget: Saying (s, m) ----------
  // A new original saying each day, chosen by local calendar date.
  // The pure part touches no page so Node can test it.
  const SayingMath = (function () {
    const MONTHS = ["January", "February", "March", "April", "May", "June",
                    "July", "August", "September", "October", "November", "December"];

    // Whole days since 1970-01-01 for the local calendar date of ms (DST-safe).
    function dayIndex(ms) {
      const d = new Date(ms);
      return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
    }

    // One saying from `list` for the calendar date of `ms`.
    function pick(list, ms) {
      if (!Array.isArray(list) || !list.length) return "";
      const idx = ((dayIndex(ms) % list.length) + list.length) % list.length;
      return String(list[idx] || "");
    }

    // Combine built-in sayings with any user-added lines (one per string).
    function combined(base, extra) {
      const out = Array.isArray(base) ? base.slice() : [];
      if (Array.isArray(extra)) {
        extra.forEach((s) => {
          if (typeof s === "string" && s.trim()) out.push(s.trim());
        });
      }
      return out;
    }

    function dateLabel(ms) {
      const d = new Date(ms);
      return d.getDate() + " " + MONTHS[d.getMonth()];
    }

    const api = { dayIndex, pick, combined, dateLabel };
    if (typeof module !== "undefined") module.exports = api;
    return api;
  })();

  if (typeof Terrarium !== "undefined") {
    (function () {
      function extraLines() {
        try {
          const raw = localStorage.getItem("terrarium-sayings");
          return raw ? JSON.parse(raw) : null;
        } catch (e) { return null; }
      }

      Terrarium.widget({
        id: "saying",
        name: "Saying",
        sizes: ["s", "m"],
        on: false,
        render(el, _data, size) {
          let ref = el._sy;
          if (!ref || ref.size !== size || !el.contains(ref.lab)) {
            el.textContent = "";
            el.classList.add("w-saying");
            const lab = document.createElement("div");
            lab.className = "lab";
            lab.textContent = "Saying";
            const text = document.createElement("div");
            text.className = "sy-text";
            const foot = document.createElement("div");
            foot.className = "sy-foot";
            el.append(lab, text, foot);
            ref = el._sy = { size, lab, text, foot };
          }
          const now = Date.now();
          const base = typeof SAYINGS !== "undefined" ? SAYINGS : [];
          const list = SayingMath.combined(base, extraLines());
          ref.text.textContent = SayingMath.pick(list, now);
          ref.foot.textContent = size === "m" ? SayingMath.dateLabel(now) : "";
        },
      });
    })();
  }
