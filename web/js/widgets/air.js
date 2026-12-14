  // ---------- the Air widget: European AQI and pollen (s, m) ----------
  // The pure part touches no page, so Node can test it: tests/air.test.js loads
  // this file. data.air is { aqi, pm2_5, pm10, pollen, place, t } from sources/air.py.
  const AirMath = (function () {
    const pad = (n) => String(n).padStart(2, "0");
    const POLLEN = [
      ["grass", "Grass"],
      ["birch", "Birch"],
      ["alder", "Alder"],
      ["mugwort", "Mugwort"],
      ["olive", "Olive"],
      ["ragweed", "Ragweed"],
    ];

    // EEA European AQI bands
    function describe(aqi) {
      if (typeof aqi !== "number" || !isFinite(aqi)) return { word: "Unknown", tone: "grey" };
      if (aqi <= 20) return { word: "Good", tone: "green" };
      if (aqi <= 40) return { word: "Fair", tone: "green" };
      if (aqi <= 60) return { word: "Moderate", tone: "amber" };
      if (aqi <= 80) return { word: "Poor", tone: "red" };
      if (aqi <= 100) return { word: "Very poor", tone: "red" };
      return { word: "Extremely poor", tone: "red" };
    }

    function pollenLevel(v) {
      if (typeof v !== "number" || !isFinite(v)) return null;
      if (v <= 0) return { text: "None", tone: "grey" };
      if (v < 10) return { text: "Low", tone: "green" };
      if (v < 50) return { text: "Moderate", tone: "amber" };
      return { text: "High", tone: "red" };
    }

    // Pollen rows in display order, highest levels first.
    function pollenRows(pollen) {
      if (!pollen || typeof pollen !== "object") return [];
      const rows = [];
      POLLEN.forEach(([key, name], idx) => {
        const lv = pollenLevel(pollen[key]);
        if (lv) rows.push({ key, name, value: pollen[key], text: lv.text, tone: lv.tone, idx });
      });
      rows.sort((a, b) => (b.value - a.value) || (a.idx - b.idx));
      return rows;
    }

    function foot(a, old) {
      if (old && a.t) {
        const d = new Date(a.t * 1000);
        return "as of " + pad(d.getHours()) + ":" + pad(d.getMinutes());
      }
      if (typeof a.pm2_5 === "number" && isFinite(a.pm2_5)) {
        return "PM2.5 " + Math.round(a.pm2_5) + " µg/m³";
      }
      return a.place || "";
    }

    const api = { describe, pollenLevel, pollenRows, foot };
    if (typeof module !== "undefined") module.exports = api;
    return api;
  })();

  if (typeof Terrarium !== "undefined") {
    function div(cls, parent) {
      const d = document.createElement("div");
      d.className = cls;
      if (parent) parent.appendChild(d);
      return d;
    }

    function build(el, size) {
      el.classList.add("w-air");
      const root = div("air", el);
      const main = div("air-main", root);
      const lab = div("lab", main);
      lab.textContent = "Air";
      const num = div("air-num", main);
      const word = div("air-word", main);
      const sub = div("air-sub", main);
      sub.textContent = "European AQI";
      const foot = div("air-foot", main);
      const ref = { root, size, lab, num, word, foot };
      if (size === "m") {
        const side = div("air-pollen", root);
        div("air-phead", side).textContent = "Pollen";
        ref.plist = div("air-plist", side);
        ref.pnone = div("air-pnone", side);
        ref.pnone.textContent = "Unavailable here";
      }
      return ref;
    }

    Terrarium.widget({
      id: "air",
      name: "Air",
      sizes: ["s", "m"],
      on: false,
      needs: "air",
      render(el, a, size) {
        let ref = el._air;
        if (!ref || ref.size !== size || !el.contains(ref.root)) {
          el.textContent = "";
          ref = build(el, size);
          el._air = ref;
        }
        const info = AirMath.describe(a.aqi);
        const old = typeof lostMac === "function" && lostMac();
        el.dataset.tone = info.tone;
        el.classList.toggle("old", !!old);
        ref.lab.textContent = a.place ? "Air · " + a.place : "Air";
        ref.num.textContent = typeof a.aqi === "number" ? String(Math.round(a.aqi)) : "–";
        ref.word.textContent = info.word;
        ref.foot.textContent = AirMath.foot(a, old);
        if (ref.plist) {
          const rows = AirMath.pollenRows(a.pollen);
          ref.plist.textContent = "";
          ref.plist.hidden = !rows.length;
          ref.pnone.hidden = !!rows.length;
          rows.forEach((r) => {
            const row = div("air-prow", ref.plist);
            div("air-pname", row).textContent = r.name;
            const lv = div("air-plv air-" + r.tone, row);
            lv.textContent = r.text;
          });
        }
      },
    });
  }
