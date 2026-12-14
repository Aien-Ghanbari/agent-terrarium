  const key = new URLSearchParams(location.search).get("key") || "";
  // served by the Mac, the manifest needs the key too
  if (key) document.getElementById("manifest").href = "manifest.webmanifest?key=" + encodeURIComponent(key);
  let data = null;          // last thing the Mac sent
  let lastHeard = 0;        // when we last heard from the Mac
  let lastMood = "";
  let moodSince = Date.now();
  let soundOn = false;
  let audio = null;

  // ---------- settings, kept on this phone only ----------
  const settings = { pet: "pip", style: "pixel", sound: "on", acc: "on", weather: "on", knock: "on",
                     tools: "on", helpers: "on", gauges: "cpu gpu mem heat swap", top: "on" };
  try { Object.assign(settings, JSON.parse(localStorage.getItem("terrarium-settings") || "{}")); } catch (e) {}
  function saveSettings() {
    try { localStorage.setItem("terrarium-settings", JSON.stringify(settings)); } catch (e) {}
  }

  const captions = {
    sleep: "asleep", idle: "hanging out", working: "working",
    needs: "needs you", done: "done!", failed: "something broke",
  };

  // Colours: the main baby is always the brand colour. Other chats get the
  // same softness and brightness with another hue.
  const HUES = [205, 145, 265, 45, 330, 180];
  function colorFor(c, main) {
    const k = kind();
    if (main) return k.color;
    const near = (h) => Math.min(Math.abs(h - k.hue), 360 - Math.abs(h - k.hue)) < 26;
    const hues = HUES.filter((h) => !near(h));
    return "hsl(" + hues[(c - 1 + hues.length) % hues.length] + ", 63%, 60%)";
  }

  function isNight() { const h = new Date().getHours(); return h >= 23 || h < 7; }
  function lostMac() { return Date.now() - lastHeard > 150000; }  // the Mac sends at least once a minute

  function fmtLeft(seconds) {
    if (seconds <= 0) return "resetting";
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (d > 0) return "resets in " + d + "d " + h + "h";
    if (h > 0) return "resets in " + h + "h " + m + "m";
    return "resets in " + m + "m";
  }
  function fmtMinutes(seconds) {
    const m = Math.max(0, Math.floor(seconds / 60));
    return m < 60 ? m + "m" : Math.floor(m / 60) + "h " + (m % 60) + "m";
  }
  function hhmm(t) { return new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); }

  // When the session limit will be reached at the pace of the last 90 minutes.
  function forecast(w) {
    if (!w || !w.resets || !data || !data.history) return null;
    const now = Date.now() / 1000;
    const start = Math.max(now - 90 * 60, w.resets - 5 * 3600);
    const pts = data.history.filter((h) => h[0] >= start && h[1] != null);
    pts.push([now, w.pct]);
    if (pts.length < 2 || pts[pts.length - 1][0] - pts[0][0] < 20 * 60) return null;
    const rate = (pts[pts.length - 1][1] - pts[0][1]) / (pts[pts.length - 1][0] - pts[0][0]);
    if (rate <= 0 || w.pct >= 100) return null;
    const eta = now + (100 - w.pct) / rate;
    return eta < w.resets ? eta : null;
  }

  // Share of a window gone by now, counting only the chosen days (0 is Sunday).
  // With no days chosen every day counts, so the mark moves evenly.
  function paceShare(start, end, now, days) {
    const even = (now - start) / (end - start);
    if (!days || !days.length || days.length >= 7) return even;
    let total = 0, done = 0;
    for (let t = start; t < end;) {
      const d = new Date(t * 1000);
      const next = Math.min(end, new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) / 1000);
      if (days.includes(d.getDay())) {
        total += next - t;
        done += Math.max(0, Math.min(next, now) - t);
      }
      t = next;
    }
    return total ? done / total : even;
  }

  function drawMeter(id, w, windowSeconds, withForecast, days) {
    const el = document.getElementById(id);
    const pct = el.querySelector(".pct");
    const fill = el.querySelector(".fill");
    const pace = el.querySelector(".pace");
    const reset = el.querySelector(".reset");
    if (!w) {
      pct.textContent = "--";
      fill.style.width = "0";
      pace.style.display = "none";
      reset.innerHTML = "&nbsp;";
      return;
    }
    const p = Math.max(0, Math.min(100, w.pct));
    pct.textContent = Math.round(p) + "%";
    fill.style.width = p + "%";
    const now = Date.now() / 1000;
    if (w.resets) {
      const left = w.resets - now;
      const elapsed = 100 * paceShare(w.resets - windowSeconds, w.resets, now, days);
      pace.style.display = "block";
      pace.style.left = Math.max(0, Math.min(100, elapsed)) + "%";
      // green at or behind pace, amber ahead of it, red when full
      fill.style.background = p >= 100 ? "var(--red)" : p > elapsed + 5 ? "var(--amber)" : "var(--green)";
      reset.textContent = fmtLeft(left);
      const eta = withForecast && forecast(w);
      if (eta) {
        const s = document.createElement("span");
        s.className = "soon";
        s.textContent = " · limit around " + hhmm(eta * 1000);
        reset.appendChild(s);
      }
    } else {
      pace.style.display = "none";
      fill.style.background = p >= 80 ? "var(--amber)" : "var(--green)";
      reset.innerHTML = "&nbsp;";
    }
  }

  const WEATHER = { clear: "clear", cloudy: "cloudy", fog: "foggy", rain: "rain", drizzle: "drizzle", snow: "snow", storm: "storm" };
  function weatherKind(code) {
    if (code == null) return null;
    if (code <= 1) return "clear";
    if (code <= 3) return "cloudy";
    if (code === 45 || code === 48) return "fog";
    if (code >= 51 && code <= 57) return "drizzle";
    if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
    if (code >= 95) return "storm";
    return "cloudy";
  }
  function weatherNow() {
    const w = data && !lostMac() && data.weather;
    return w ? { temp: Math.round(w.temp), kind: weatherKind(w.code), place: w.place || "" } : null;
  }

