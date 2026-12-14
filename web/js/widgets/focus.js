  // ---------- widget: Focus (s) ----------
  // A 25-minute focus timer: tap to start, tap to stop. State stays in
  // localStorage so a reload keeps the count going.
  const FocusMath = (function () {
    const DEFAULT_MINS = 25;
    const KEY = "terrarium-focus";
    const pad = (n) => (n < 10 ? "0" : "") + n;
    function defaultMinutes() {
      try {
        const n = Number(localStorage.getItem("terrarium-focus-minutes"));
        return Number.isInteger(n) && n >= 1 && n <= 240 ? n : DEFAULT_MINS;
      } catch (e) { return DEFAULT_MINS; }
    }

    function readSaved(storage) {
      try {
        const s = storage || (typeof localStorage !== "undefined" ? localStorage : null);
        if (!s) return null;
        const raw = JSON.parse(s.getItem(KEY) || "null");
        if (!raw || typeof raw !== "object") return null;
        if (typeof raw.end !== "number" || !isFinite(raw.end) || raw.end <= 0) return null;
        const mins = typeof raw.mins === "number" && isFinite(raw.mins) && raw.mins > 0 ? raw.mins : defaultMinutes();
        return { end: raw.end, mins };
      } catch (e) { return null; }
    }

    function writeSaved(val, storage) {
      try {
        const s = storage || (typeof localStorage !== "undefined" ? localStorage : null);
        if (!s) return;
        if (val) s.setItem(KEY, JSON.stringify(val));
        else s.removeItem(KEY);
      } catch (e) {}
    }

    function formatClock(ms) {
      const sec = Math.max(0, Math.ceil(ms / 1000));
      return pad(Math.floor(sec / 60)) + ":" + pad(sec % 60);
    }

    // Current view state: { mode: "idle" | "run" | "done", leftMs, progress (0..1), text, mins }.
    function state(saved, nowMs, defaultMins) {
      const fallback = typeof defaultMins === "number" && defaultMins > 0 ? defaultMins : defaultMinutes();
      const mins = saved && saved.mins > 0 ? saved.mins : fallback;
      const total = mins * 60000;
      if (!saved || !saved.end) {
        return { mode: "idle", leftMs: total, progress: 0, text: formatClock(total), mins };
      }
      const left = saved.end - nowMs;
      if (left <= 0) return { mode: "done", leftMs: 0, progress: 1, text: "00:00", mins };
      return {
        mode: "run",
        leftMs: left,
        progress: Math.max(0, Math.min(1, 1 - left / total)),
        text: formatClock(left),
        mins,
      };
    }

    // Next stored value after a tap: starts when idle, stops when running or done.
    function toggle(saved, nowMs, defaultMins) {
      if (saved && saved.end) return null;
      const mins = typeof defaultMins === "number" && defaultMins > 0 ? defaultMins : defaultMinutes();
      return { end: nowMs + mins * 60000, mins };
    }

    const api = { DEFAULT_MINS, KEY, defaultMinutes, readSaved, writeSaved, formatClock, state, toggle };
    if (typeof module !== "undefined") module.exports = api;
    return api;
  })();

  if (typeof Terrarium !== "undefined") {
    (function () {
      const SVGNS = "http://www.w3.org/2000/svg";
      function fcSvg(parent, tag, attrs) {
        const n = document.createElementNS(SVGNS, tag);
        for (const k in attrs) n.setAttribute(k, attrs[k]);
        parent.appendChild(n);
        return n;
      }

      let ref = null;
      let timer = null;

      function stopTick() {
        if (timer) { clearInterval(timer); timer = null; }
      }

      function drawFocus() {
        if (!ref || !ref.el.isConnected) { stopTick(); return; }
        const s = FocusMath.state(FocusMath.readSaved(), Date.now());
        ref.el.dataset.mode = s.mode;
        const fill = s.mode === "run" ? Math.max(0.5, s.progress * 100) : s.mode === "done" ? 100 : 0;
        ref.bar.setAttribute("stroke-dasharray", fill + " 100");
        ref.big.textContent = s.mode === "done" ? "Done" : s.text;
        ref.foot.textContent = s.mode === "run" ? "tap to stop" : s.mode === "done" ? "tap to reset" : "tap to start";
        if (s.mode === "run" && !timer) {
          timer = setInterval(drawFocus, 1000);
        } else if (s.mode !== "run") {
          stopTick();
        }
      }

      Terrarium.widget({
        id: "focus",
        name: "Focus",
        sizes: ["s"],
        on: false,
        render(el) {
          if (!el._fc || !el.contains(el._fc.dial)) {
            el.textContent = "";
            el.classList.add("w-focus");
            const lab = document.createElement("div");
            lab.className = "lab";
            lab.textContent = "Focus";
            const dial = document.createElement("div");
            dial.className = "fc-dial";
            const svg = fcSvg(dial, "svg", { viewBox: "0 0 100 100", "aria-hidden": "true" });
            const arc = "M21.7 78.3 A40 40 0 1 1 78.3 78.3";
            fcSvg(svg, "path", { d: arc, class: "fc-back" });
            const bar = fcSvg(svg, "path", { d: arc, class: "fc-bar", pathLength: 100, "stroke-dasharray": "0 100" });
            const mid = document.createElement("div");
            mid.className = "fc-mid";
            const big = document.createElement("b");
            mid.appendChild(big);
            dial.appendChild(mid);
            const foot = document.createElement("div");
            foot.className = "fc-foot";
            el.append(lab, dial, foot);
            if (!el._fcClick) {
              el._fcClick = true;
              el.addEventListener("click", () => {
                const next = FocusMath.toggle(FocusMath.readSaved(), Date.now());
                FocusMath.writeSaved(next);
                drawFocus();
              });
            }
            el._fc = { el, dial, bar, big, foot };
          }
          ref = el._fc;
          drawFocus();
        },
      });
    })();
  }
