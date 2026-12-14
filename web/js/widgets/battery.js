  // ---------- the Battery widget: the Mac's charge ----------
  // The pure part touches no page, so Node can test it: tests/battery.test.js
  // loads this file. data.battery is { pct, state, mins, t } from sources/battery.py.
  const BatteryMath = (function () {
    const pad = n => String(n).padStart(2, "0");
    // green, amber under 20, red under 10
    function tone(pct) { return pct < 10 ? "low" : pct < 20 ? "warn" : "ok"; }
    // the bottom line; old is true when the Mac is gone (the number is then as of t)
    function line(b, old) {
      if (old && b.t) {
        const d = new Date(b.t * 1000);
        return "as of " + pad(d.getHours()) + ":" + pad(d.getMinutes());
      }
      if (b.state === "charged") return "charged";
      if (b.state === "plugged") return "plugged in";
      if (b.state === "charging") {
        if (!b.mins || !b.t) return "charging";
        const d = new Date((b.t + b.mins * 60) * 1000);
        return "charging · full " + pad(d.getHours()) + ":" + pad(d.getMinutes());
      }
      if (!b.mins) return "on battery";
      const h = Math.floor(b.mins / 60), m = b.mins % 60;
      return "on battery · " + [h ? h + " h" : "", m || !h ? m + " min" : ""].filter(Boolean).join(" ") + " left";
    }
    const api = { tone, line };
    if (typeof module !== "undefined") module.exports = api;
    return api;
  })();

  if (typeof Terrarium !== "undefined") {
    const SVGNS = "http://www.w3.org/2000/svg";
    function btSvg(parent, tag, attrs) {
      const n = document.createElementNS(SVGNS, tag);
      for (const k in attrs) n.setAttribute(k, attrs[k]);
      parent.appendChild(n);
      return n;
    }
    Terrarium.widget({
      id: "battery",
      name: "Battery",
      sizes: ["s"],
      needs: "battery",
      render(el, b) {
        let ref = el._bt;
        if (!ref || !el.contains(ref.root)) {
          el.textContent = "";
          el.classList.add("w-battery");
          const lab = document.createElement("div");
          lab.className = "lab"; lab.textContent = "Battery";
          const dial = document.createElement("div");
          dial.className = "bt-dial";
          const svg = btSvg(dial, "svg", { viewBox: "0 0 100 100", "aria-hidden": "true" });
          const arc = "M21.7 78.3 A40 40 0 1 1 78.3 78.3";
          btSvg(svg, "path", { d: arc, class: "bt-back" });
          const bar = btSvg(svg, "path", { d: arc, class: "bt-bar", pathLength: 100, "stroke-dasharray": "0 100" });
          const mid = document.createElement("div");
          mid.className = "bt-mid";
          const big = document.createElement("b"), small = document.createElement("span");
          small.textContent = "%";
          mid.append(big, small);
          dial.appendChild(mid);
          const foot = document.createElement("div");
          foot.className = "bt-foot";
          el.append(lab, dial, foot);
          ref = el._bt = { root: dial, bar, big, foot };
        }
        const pct = Math.max(0, Math.min(100, Number(b.pct) || 0));
        const old = typeof lostMac === "function" && lostMac();
        el.dataset.tone = BatteryMath.tone(pct);
        el.classList.toggle("old", !!old);
        ref.bar.setAttribute("stroke-dasharray", Math.max(pct ? 0.5 : 0, pct) + " 100");
        ref.big.textContent = Math.round(pct);
        ref.foot.textContent = BatteryMath.line(b, old);
      },
    });
  }
