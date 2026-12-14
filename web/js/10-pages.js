  // ---------- pages ----------
  const PAGES = ["home", "chats", "history", "looks"];
  let page = "home";
  let lastTouch = Date.now();
  let dotsTimer = null;
  let underTimer = null;
  function showPage(p) {
    if (p === page) return;
    const from = page;
    page = p;
    clearTimeout(underTimer);
    clearTimeout(clockTimer);
    stopPush();
    if (p === "clock") {
      clockBack = from;
      clockTimer = setTimeout(pushClock, 10000);
    }
    document.querySelectorAll(".page").forEach((s) => {
      s.classList.toggle("on", s.id === "p-" + p);
      s.classList.toggle("under", from !== "home" && p !== "home" && s.id === "p-" + from);
    });
    underTimer = setTimeout(() => {
      document.querySelectorAll(".page.under").forEach((s) => s.classList.remove("under"));
    }, 400);
    if (p === "looks") drawLooks();
    render();
    if (p !== "home") {
      const sec = document.getElementById("p-" + p);
      sec.scrollTop = 0;
      placeWrap(sec, 0);
    }
    const dots = document.getElementById("dots");
    const i = PAGES.indexOf(p);
    dots.querySelectorAll("i").forEach((d, j) => d.classList.toggle("on", j === i));
    dots.classList.toggle("on", i >= 0);
    clearTimeout(dotsTimer);
    dotsTimer = setTimeout(() => dots.classList.remove("on"), 2500);
    if (from === "home" || p === "home") babies.forEach((b) => b.poke());
  }
  // ---------- after 10 seconds the baby pushes the clock away ----------
  let clockTimer = null, clockBack = "home", pushing = null;
  function stopPush() {
    if (!pushing) return;
    pushing.remove();
    pushing = null;
  }
  async function pushClock() {
    if (page !== "clock" || !babies[0]) return;
    if (closeBusy) { clockTimer = setTimeout(pushClock, 3000); return; }
    const section = document.getElementById("p-clock");
    const wrap = section.querySelector(".wrap");
    const g = geo();
    // a copy of the main baby, walking in from the left
    const b = document.createElement("div");
    b.className = "walker pusher walking faceR";
    b.style.setProperty("--k", .6);  // small next to the big clock
    const pet = babies[0].pet.cloneNode(true);
    pet.querySelectorAll(".bubble, .heart, .minis, .caption").forEach((x) => x.remove());
    b.appendChild(pet);
    b.style.setProperty("--c", babies[0].el.style.getPropertyValue("--c"));
    section.appendChild(b);
    pushing = b;
    const me = b;
    const bw = b.offsetWidth, bh = b.offsetHeight;
    const r = wrap.getBoundingClientRect();
    // he stands on the clock's baseline
    const base = document.getElementById("time").getBoundingClientRect().bottom;
    const y = Math.min(g.H - bh, Math.max(0, base - bh));
    const stopX = r.left - bw * .8;
    const put = (x, ms, ease) => {
      b.style.transition = ms ? "transform " + ms + "ms " + ease : "none";
      b.style.transform = "translate(" + x + "px," + y + "px)";
    };
    put(-bw, 0);
    b.offsetWidth;  // start from off screen
    const walkMs = Math.max(800, (stopX + bw) / (g.W * .25) * 1000);
    put(stopX, walkMs, "linear");
    await pause(walkMs);
    if (pushing !== me) return;
    // a little bump, then he leans in and shoves everything off the right edge
    b.classList.remove("walking");
    await pause(350);
    if (pushing !== me) return;
    b.classList.add("walking");
    // the clock slides right off the screen; he stops just short of the edge
    const dx = g.W - r.left + 40;
    const m = new DOMMatrix(getComputedStyle(wrap).transform);
    wrap.style.transition = "transform 1600ms ease-in";
    wrap.style.transform = "translate(" + (m.e + dx) + "px," + m.f + "px)";
    const endX = Math.max(stopX, g.W - bw - g.m);
    put(endX, 1600, "ease-out");
    await pause(1650);
    if (pushing !== me) return;
    const back = clockBack === "clock" ? "home" : clockBack;
    if (back !== "home") { showPage(back); return; }
    comeHome(endX, y);
  }
  // The copy hands over to the real baby, standing on the same spot. He walks
  // back to his place, the others walk in from the edges, and the text fades in.
  function comeHome(x, y) {
    const g = geo();
    panel.style.transition = "none";   // hidden at once, it fades in later
    panel.style.opacity = 0;
    babies.forEach((b, i) => {
      if (i === 0) {
        b.pos = { x: x, y: y };
        b.set(x, y, .6, 0);
      } else {
        const w = b.size().w;
        b.pos = { x: Math.random() < .5 ? -w : g.W, y: b.pos.y };
        b.set(b.pos.x, b.pos.y, 1, 0);
      }
      b.comeBack = true;
      b.returning = true;
    });
    showPage("home");      // the clock page vanishes, the stage looks the same
    stopPush();
    // the text comes back once everyone is home (or after 8 seconds anyway)
    const started = Date.now();
    const wait = setInterval(() => {
      const walking = babies.some((b) => b.returning);
      if (walking && page === "home" && Date.now() - started < 8000) return;
      clearInterval(wait);
      panel.style.transition = "opacity 1.5s";
      panel.style.opacity = "";
    }, 200);
  }

  // a page's text drifts too, inside the safe area
  function placeWrap(section, ms) {
    const wrap = section.querySelector(".wrap");
    const g = geo(), s = g.safe;
    const zone = { x0: s.l, x1: g.W - s.r, y0: s.t, y1: g.H - s.b - 24 };
    wrap.style.maxWidth = zone.x1 - zone.x0 - 2 * g.m + "px";
    const p = spotIn(zone, wrap.offsetWidth, wrap.offsetHeight, g.m, 0);
    // too tall for the screen (settings on a phone): it scrolls instead of drifting up and down
    const tall = wrap.offsetHeight > zone.y1 - zone.y0 - 2 * g.m;
    section.classList.toggle("tall", tall);
    if (tall) p.y = zone.y0 + g.m;
    wrap.style.transition = ms ? "transform " + ms + "ms ease-in-out" : "none";
    wrap.style.transform = "translate(" + p.x + "px," + p.y + "px)";
  }
  setInterval(() => {
    if (page !== "home" && !pushing) placeWrap(document.getElementById("p-" + page), DRIFT_MS);
  }, DRIFT_EVERY);
  setInterval(() => {
    // back home after a minute and a half without a touch (the clock stays)
    if (page !== "home" && page !== "clock" && Date.now() - lastTouch > 90000) showPage("home");
    if (page === "clock") drawClock();
  }, 5000);

  function babyIcon(color) {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const html = miniSvg();
    s.setAttribute("viewBox", html.match(/viewBox="([^"]+)"/)[1]);
    s.innerHTML = html.replace(/^<svg[^>]*>|<\/svg>$/g, "");
    s.style.setProperty("--c", color);
    applyStyle(s);
    return s;
  }
  function drawChats() {
    const list = document.getElementById("chatlist");
    list.textContent = "";
    const chats = (data && !lostMac() && data.chats) || [];
    if (!chats.length) {
      const d = document.createElement("div");
      d.className = "small";
      d.textContent = lostMac() ? "The Mac is asleep or offline." : "No chats open.";
      list.appendChild(d);
    }
    chats.forEach((chat, i) => {
      const row = document.createElement("div");
      row.className = "chat " + chat.mood;
      row.appendChild(babyIcon(colorFor(chat.c, i === 0)));
      const box = document.createElement("div");
      const name = document.createElement("div");
      name.className = "name";
      name.textContent = chat.title || chat.project || "a chat";
      const what = document.createElement("div");
      what.className = "what";
      let text = captions[chat.mood] || chat.mood;
      if (chat.since && (chat.mood === "working" || chat.mood === "needs")) text += " for " + fmtMinutes(Date.now() / 1000 - chat.since);
      const tools = { bash: "running commands", read: "reading", edit: "writing", web: "on the web" };
      if (chat.mood === "working" && tools[chat.tool]) text += " · " + tools[chat.tool];
      if (chat.agents) text += " · " + chat.agents + (chat.agents > 1 ? " helpers" : " helper");
      what.textContent = text;
      box.appendChild(name);
      box.appendChild(what);
      row.appendChild(box);
      list.appendChild(row);
    });
    const sum = document.getElementById("chatsum");
    sum.textContent = "";
    if (data && data.week) {
      const d = data.week[6];
      sum.textContent = "Today: " + d[1] + " prompts · " + d[2] + " tool uses · " + d[3] + " tasks done";
    }
  }

  function svgEl(tag, attrs, text) {
    const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  }
  function dayName(label) {
    const now = new Date();
    const [m, d] = label.split("-").map(Number);
    const y = m > now.getMonth() + 1 ? now.getFullYear() - 1 : now.getFullYear();
    return new Date(y, m - 1, d).toLocaleDateString([], { weekday: "short" });
  }
  function drawHistory() {
    const chart = document.getElementById("chart");
    chart.textContent = "";
    const now = Date.now() / 1000, from = now - 7 * 86400;
    const X = (t) => 64 + (t - from) / (7 * 86400) * 630;
    const Y = (p) => 200 - p * 1.8;
    [0, 50, 100].forEach((p) => {
      chart.appendChild(svgEl("line", { x1: 64, x2: 694, y1: Y(p), y2: Y(p), stroke: "#2a2926" }));
      chart.appendChild(svgEl("text", { x: 0, y: Y(p) + 7 }, p + "%"));
    });
    // a line per window, broken where the Mac heard nothing for a while
    const hist = (data && data.history) || [];
    [[1, kind().color], [2, "#7fb6e8"]].forEach(([i, color]) => {
      let pts = [], last = 0;
      const flush = () => {
        if (pts.length > 1) chart.appendChild(svgEl("polyline", { points: pts.join(" "), fill: "none", stroke: color, "stroke-width": 2.5, "stroke-linejoin": "round" }));
        else if (pts.length === 1) { const [x, y] = pts[0].split(","); chart.appendChild(svgEl("circle", { cx: x, cy: y, r: 2.5, fill: color })); }
        pts = [];
      };
      for (const h of hist) {
        if (h[0] < from || h[i] == null) continue;
        if (h[0] - last > 3600) flush();
        pts.push(X(h[0]).toFixed(1) + "," + Y(Math.min(100, h[i])).toFixed(1));
        last = h[0];
      }
      flush();
    });
    if (!hist.length) chart.appendChild(svgEl("text", { x: 260, y: 110 }, "no usage saved yet"));

    const bars = document.getElementById("bars");
    bars.textContent = "";
    const week = (data && data.week) || [];
    const top = Math.max(1, ...week.map((d) => d[1]));
    week.forEach((d, i) => {
      const x = 20 + i * 97, h = d[1] / top * 60;
      bars.appendChild(svgEl("rect", { x, y: 85 - h, width: 64, height: Math.max(h, 1), rx: 4, fill: i === 6 ? kind().color : "#3a3833" }));
      bars.appendChild(svgEl("text", { x: x + 32, y: 78 - h, "text-anchor": "middle" }, d[1] ? String(d[1]) : ""));
      bars.appendChild(svgEl("text", { x: x + 32, y: 115, "text-anchor": "middle" }, dayName(d[0])));
    });
    const st = data && data.streak;
    document.getElementById("streak").textContent = "Prompts per day. " +
      (st > 1 ? st + " days in a row with Claude." : st === 1 ? "Used today." : "");
  }

  function drawLooks() {
    document.querySelectorAll(".opt").forEach((opt) => {
      const v = opt.dataset.key === "pet" ? kindKey() : settings[opt.dataset.key];
      opt.querySelectorAll("button[data-v]").forEach((b) => b.classList.toggle("on", v === b.dataset.v));
      opt.querySelectorAll("button[data-g]").forEach((b) => b.classList.toggle("on", gaugeOn(b.dataset.g)));
    });
  }
  document.querySelectorAll(".opt button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const opt = btn.closest(".opt");
      if (btn.hasAttribute("data-test")) { unlockSound(); boop(true); setTimeout(() => knockSound(true), 500); return; }
      if (btn.dataset.g) {
        // each gauge switches on and off by itself
        const g = btn.dataset.g;
        const list = settings.gauges.split(" ").filter((x) => x && x !== g);
        if (!gaugeOn(g)) list.push(g);
        settings.gauges = list.join(" ");
      } else settings[opt.dataset.key] = btn.dataset.v;
      saveSettings();
      drawLooks();
      if (opt.dataset.key === "pet") applyKind();
      babies.forEach((b) => applyStyle(b.el));
      render();
    });
  });

  function drawTop() {
    const el = document.getElementById("top");
    if (settings.top !== "on") { el.textContent = ""; return; }
    const parts = [new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })];
    const wx = weatherNow();
    if (wx) parts.push((wx.place ? wx.place + " " : "") + wx.temp + "° " + WEATHER[wx.kind]);
    el.textContent = parts.join(" · ");
  }
  setInterval(drawTop, 10000);
  // it drifts a little against burn-in, like the rest of the text
  setInterval(() => {
    const el = document.getElementById("top");
    el.style.transition = "transform " + DRIFT_MS + "ms ease-in-out, opacity 1s";
    el.style.transform = "translate(calc(-50% + " + Math.round((Math.random() - .5) * 60) + "px), " + Math.round(Math.random() * 12) + "px)";
  }, DRIFT_EVERY);

  function drawClock() {
    const d = new Date();
    document.getElementById("time").textContent = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    document.getElementById("date").textContent = d.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
    const wx = weatherNow();
    document.getElementById("wx").textContent = wx ? (wx.place ? wx.place + " " : "") + wx.temp + "° · " + WEATHER[wx.kind] : "";
  }

