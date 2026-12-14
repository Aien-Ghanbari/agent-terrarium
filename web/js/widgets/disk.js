  // ---------- the Disk widget: free space on the Mac's disk (s) ----------
  // The pure part touches no page, so Node can test it: tests/disk.test.js
  // loads this file. data.disk is { free, total, pct, t } from sources/disk.py.
  const DiskMath = (function () {
    const pad = (n) => String(n).padStart(2, "0");

    // green under 80%, amber 80-89%, red from 90%
    function tone(pct) { return pct >= 90 ? "low" : pct >= 80 ? "warn" : "ok"; }

    function fmtSpace(bytes) {
      if (typeof bytes !== "number" || !isFinite(bytes) || bytes < 0) return "";
      if (bytes >= 1e12) return (bytes / 1e12).toFixed(1).replace(/\.0$/, "") + " TB";
      if (bytes >= 100e9) return Math.round(bytes / 1e9) + " GB";
      if (bytes >= 1e9) return (bytes / 1e9).toFixed(1).replace(/\.0$/, "") + " GB";
      if (bytes >= 1e6) return Math.round(bytes / 1e6) + " MB";
      return Math.round(bytes / 1e3) + " KB";
    }

    function line(d, old) {
      if (old && d.t) {
        const dt = new Date(d.t * 1000);
        return "as of " + pad(dt.getHours()) + ":" + pad(dt.getMinutes());
      }
      const s = fmtSpace(d.free);
      return s ? s + " free" : "";
    }

    const api = { tone, fmtSpace, line };
    if (typeof module !== "undefined") module.exports = api;
    return api;
  })();

  if (typeof Terrarium !== "undefined") {
    const SVGNS = "http://www.w3.org/2000/svg";
    function dkSvg(parent, tag, attrs) {
      const n = document.createElementNS(SVGNS, tag);
      for (const k in attrs) n.setAttribute(k, attrs[k]);
      parent.appendChild(n);
      return n;
    }

    Terrarium.widget({
      id: "disk",
      name: "Disk",
      sizes: ["s"],
      on: false,
      needs: "disk",
      render(el, d) {
        let ref = el._dk;
        if (!ref || !el.contains(ref.root)) {
          el.textContent = "";
          el.classList.add("w-disk");
          const lab = document.createElement("div");
          lab.className = "lab";
          lab.textContent = "Disk";
          const dial = document.createElement("div");
          dial.className = "dk-dial";
          const svg = dkSvg(dial, "svg", { viewBox: "0 0 100 100", "aria-hidden": "true" });
          const arc = "M21.7 78.3 A40 40 0 1 1 78.3 78.3";
          dkSvg(svg, "path", { d: arc, class: "dk-back" });
          const bar = dkSvg(svg, "path", { d: arc, class: "dk-bar", pathLength: 100, "stroke-dasharray": "0 100" });
          const mid = document.createElement("div");
          mid.className = "dk-mid";
          const big = document.createElement("b");
          const small = document.createElement("span");
          small.textContent = "%";
          mid.append(big, small);
          dial.appendChild(mid);
          const foot = document.createElement("div");
          foot.className = "dk-foot";
          el.append(lab, dial, foot);
          ref = el._dk = { root: dial, bar, big, foot };
        }
        const pct = Math.max(0, Math.min(100, Number(d.pct) || 0));
        const old = typeof lostMac === "function" && lostMac();
        el.dataset.tone = DiskMath.tone(pct);
        el.classList.toggle("old", !!old);
        ref.bar.setAttribute("stroke-dasharray", Math.max(pct ? 0.5 : 0, pct) + " 100");
        ref.big.textContent = Math.round(pct);
        ref.foot.textContent = DiskMath.line(d, old);
      },
    });
  }
