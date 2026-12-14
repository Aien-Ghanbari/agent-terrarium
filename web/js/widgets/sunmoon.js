  // ---------- widget: Sun and moon (s) ----------
  // Sunrise, sunset and day length from data.weather.sun, plus the moon phase
  // worked out on the page. The pure part touches no page so Node can test it.
  const SunMoonMath = (function () {
    const SYNODIC = 29.530588853;
    const EPOCH = Date.UTC(2000, 0, 6, 18, 14, 0);   // reference new moon
    const PHASES = [
      "New moon", "Waxing crescent", "First quarter", "Waxing gibbous",
      "Full moon", "Waning gibbous", "Last quarter", "Waning crescent",
    ];

    // Moon phase at ms: { phase (0..1), age (days), illum (0..100), index (0..7), name }.
    function moon(ms) {
      const days = (ms - EPOCH) / 86400000;
      const phase = (((days / SYNODIC) % 1) + 1) % 1;
      const illum = Math.round(((1 - Math.cos(2 * Math.PI * phase)) / 2) * 100);
      const index = Math.floor(((phase + 1 / 16) % 1) * 8);
      return { phase, age: phase * SYNODIC, illum, index, name: PHASES[index] };
    }

    // SVG path for the lit half/crescent/gibbous of a circle centred at (cx, cy).
    function moonPath(phase, cx, cy, r) {
      const p = ((phase % 1) + 1) % 1;
      if (p < 0.015 || p > 0.985) return "";
      if (Math.abs(p - 0.5) < 0.015) {
        return "M" + cx + " " + (cy - r) + " A" + r + " " + r + " 0 1 1 " + cx + " " + (cy + r)
          + " A" + r + " " + r + " 0 1 1 " + cx + " " + (cy - r) + " Z";
      }
      const rx = +(Math.abs(Math.cos(2 * Math.PI * p)) * r).toFixed(2);
      const waxing = p < 0.5;
      const outer = waxing ? 1 : 0;
      const inner = waxing ? (p < 0.25 ? 0 : 1) : (p < 0.75 ? 0 : 1);
      return "M" + cx + " " + (cy - r)
        + " A" + r + " " + r + " 0 0 " + outer + " " + cx + " " + (cy + r)
        + " A" + rx + " " + r + " 0 0 " + inner + " " + cx + " " + (cy - r) + " Z";
    }

    function dayLength(mins) {
      if (typeof mins !== "number" || !isFinite(mins) || mins < 0) return "–";
      const m = Math.round(mins);
      const h = Math.floor(m / 60), rem = m % 60;
      if (!h) return rem + "m";
      return rem ? h + "h " + rem + "m" : h + "h";
    }

    const api = { SYNODIC, EPOCH, PHASES, moon, moonPath, dayLength };
    if (typeof module !== "undefined") module.exports = api;
    return api;
  })();

  if (typeof Terrarium !== "undefined") {
    (function () {
      const NS = "http://www.w3.org/2000/svg";
      function elNode(tag, cls, parent) {
        const n = document.createElement(tag);
        if (cls) n.className = cls;
        if (parent) parent.appendChild(n);
        return n;
      }
      function svgNode(tag, attrs, parent) {
        const n = document.createElementNS(NS, tag);
        for (const k in attrs) n.setAttribute(k, attrs[k]);
        if (parent) parent.appendChild(n);
        return n;
      }

      Terrarium.widget({
        id: "sunmoon",
        name: "Sun and moon",
        sizes: ["s"],
        on: false,
        needs: "weather.sun",
        render(el, sun) {
          let ref = el._sm;
          if (!ref || !el.contains(ref.moon)) {
            el.textContent = "";
            el.classList.add("w-sunmoon");
            elNode("div", "lab", el).textContent = "Sun & moon";

            const moonRow = elNode("div", "sm-moon", el);
            const svg = svgNode("svg", { viewBox: "0 0 28 28", width: 28, height: 28, "aria-hidden": "true" }, moonRow);
            svgNode("circle", { cx: 14, cy: 14, r: 11, class: "sm-disc" }, svg);
            const lit = svgNode("path", { class: "sm-lit" }, svg);
            const meta = elNode("div", "sm-meta", moonRow);
            const phase = elNode("div", "sm-phase", meta);
            const illum = elNode("div", "sm-illum", meta);

            const times = elNode("div", "sm-times", el);
            const r1 = elNode("div", "sm-row", times);
            elNode("span", "sm-k", r1).textContent = "Sunrise";
            const rise = elNode("b", "sm-v", r1);
            const r2 = elNode("div", "sm-row", times);
            elNode("span", "sm-k", r2).textContent = "Sunset";
            const set = elNode("b", "sm-v", r2);

            const foot = elNode("div", "sm-foot", el);
            ref = el._sm = { moon: moonRow, lit, phase, illum, rise, set, foot };
          }
          const m = SunMoonMath.moon(Date.now());
          ref.lit.setAttribute("d", SunMoonMath.moonPath(m.phase, 14, 14, 11));
          ref.phase.textContent = m.name;
          ref.illum.textContent = m.illum + "% lit";
          ref.rise.textContent = (sun && sun.sunrise) || "–";
          ref.set.textContent = (sun && sun.sunset) || "–";
          ref.foot.textContent = "Day " + SunMoonMath.dayLength(sun && sun.length);
        },
      });
    })();
  }
