  // ---------- render: the Mac's latest news onto the page ----------
  let lastFive = null;
  function render() {
    const now = Date.now();
    const lost = lostMac();
    const mood = data && !lost ? data.mood : "sleep";
    const usage = (data && data.usage) || {};

    if (mood !== lastMood) {
      lastMood = mood;
      moodSince = now;
      if (mood === "needs" && page !== "home") showPage("home");
    }

    // the 5-hour window reset: a small party
    const five = usage.five_hour;
    if (five && lastFive != null && lastFive >= 15 && five.pct < lastFive - 10) cheer();
    if (five) lastFive = five.pct;

    // quiet: nothing for 10 minutes; night: 23:00 to 07:00 and nothing going on
    const calm = mood === "sleep" || mood === "idle";
    let cls = settings.style;
    if (calm && isNight()) cls += " night";
    else if (calm && now - moodSince > 10 * 60000) cls += " quiet";
    document.body.className = cls;

    updateBabies(lost ? [] : (data && data.chats) || null);

    drawMeter("m5", five, 5 * 3600, true);
    drawMeter("mw", usage.seven_day, 7 * 86400, false, data && data.workdays);

    const today = [];
    if (data && data.week) today.push("today " + data.week[6][1] + " prompts");
    if (data && data.streak > 1) today.push(data.streak + "-day streak");
    const todayEl = document.getElementById("today");
    todayEl.textContent = today.join(" · ");
    // swap: how much sits on disk, and amber while the Mac is moving memory there
    const m = !lost && data && data.mac;
    if (m && m.swap != null && gaugeOn("swap")) {
      const sw = document.createElement("span");
      sw.className = m.swapping ? "swapping" : "";
      sw.textContent = "swap " + m.swap + " GB";
      todayEl.append(today.length ? " · " : "", sw);
    }
    drawTop();

    // the Mac's own load and heat
    drawMac(!lost && data && data.mac);

    const foot = document.getElementById("foot");
    foot.textContent = "";
    if (lost) {
      foot.textContent = lastHeard ? "the Mac is asleep or offline" : "waiting for the Mac";
      foot.className = "old";
    } else if (usage.t) {
      foot.textContent = "usage as of " + hhmm(usage.t * 1000);
      foot.className = now / 1000 - usage.t > 3600 ? "old" : "";
    } else {
      foot.textContent = "no usage yet · send Claude a message";
      foot.className = "";
    }
    if (!soundOn && settings.sound === "on") {
      const t = document.createElement("span");
      t.className = "tap";
      t.textContent = " · tap for sound";
      foot.appendChild(t);
    }
    if (page === "chats") drawChats();
    if (page === "history") drawHistory();
    if (page === "clock") drawClock();
    Terrarium.update(data, page === "home");
  }

  // What a baby looks like right now, from its chat.
  function looksFor(b, chat) {
    const mood = b.mood;
    const usage = (data && data.usage) || {};
    const five = usage.five_hour, week = usage.seven_day;
    const cls = [mood];
    let x = null;
    if (mood !== "sleep") {
      if ((five && five.pct >= 100) || (week && week.pct >= 100)) x = "sad";
      else if (five && (five.pct >= 95 || (five.pct >= 80 && forecast(five)))) x = "nervous";
      else if (mood === "working") x = "focus";
      if (mood === "done" && chat && chat.long) x = "star";
    }
    if (x) cls.push("x-" + x);

    const tool = settings.tools === "on" && mood === "working" && chat && chat.tool;
    const d = new Date();
    const wx = settings.weather === "on" ? weatherNow() : null;
    const acc = settings.acc === "on";
    const bday = data && data.birthday;
    const isBday = bday && bday === String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    let hat = null;
    if (acc && isBday) hat = "party";
    else if (tool === "bash") hat = "hardhat";
    else if (acc && isNight()) hat = "nightcap";
    if (hat) cls.push("h-" + hat);
    let prop = null;
    if (tool === "read" || tool === "edit" || tool === "web") prop = tool;
    else if (acc && wx && (wx.kind === "rain" || wx.kind === "storm" || wx.kind === "drizzle") && mood !== "working") prop = "umbrella";
    if (prop) cls.push("p-" + prop);
    const weekend = d.getDay() === 0 || d.getDay() === 6;
    if (acc && weekend && d.getHours() >= 9 && d.getHours() < 19 && (!wx || wx.kind === "clear" || wx.kind === "cloudy")) cls.push("a-sun");
    const winter = d.getMonth() === 11 || d.getMonth() <= 1;
    if (acc && (winter || (wx && wx.temp < 8))) cls.push("a-scarf");
    return cls.join(" ");
  }

  function captionFor(b, chat, many) {
    const mood = b.mood;
    let text = captions[mood] || mood;
    if (chat && chat.since && (mood === "working" || mood === "needs")) {
      text += " " + fmtMinutes(Date.now() / 1000 - chat.since);
    }
    const project = chat && chat.project;
    if (chat && chat.title) return { project: shortName(chat.title), text };
    return { project: project && (many || mood === "needs") ? project : "", text };
  }

  // ---------- the Mac's load and heat ----------
  function addSvg(parent, tag, attrs) {
    return parent.appendChild(svgEl(tag, attrs));
  }
  function loadColor(p) { return p >= 85 ? "var(--red)" : p >= 60 ? "var(--amber)" : "var(--green)"; }

  // a three-quarter ring, open at the bottom, filled as far as the percent
  function makeGauge(name) {
    const box = document.createElement("div");
    box.className = "dial";
    const svg = addSvg(box, "svg", { viewBox: "0 0 100 100" });
    const arc = "M21.7 78.3 A40 40 0 1 1 78.3 78.3";
    addSvg(svg, "path", { d: arc, class: "back" });
    box.bar = addSvg(svg, "path", { d: arc, class: "bar", pathLength: 100, "stroke-dasharray": "0 100" });
    box.num = addSvg(svg, "text", { x: 50, y: 58, "text-anchor": "middle", class: "num" });
    addSvg(svg, "text", { x: 50, y: 88, "text-anchor": "middle", class: "unit" }).textContent = "%";
    box.appendChild(document.createTextNode(name));
    // color: by percent, or a colour given (memory goes by macOS's pressure)
    box.show = (p, color) => {
      box.num.textContent = p;
      box.bar.setAttribute("stroke-dasharray", Math.max(0.5, p) + " 100");
      box.bar.style.stroke = color || loadColor(p);
    };
    return box;
  }

  // no degrees, only a level from macOS (0 to 3), so the same ring as CPU
  // and GPU cut into four steps that light up one by one, the word inside
  function makeHeat() {
    const box = document.createElement("div");
    box.className = "dial";
    const svg = addSvg(box, "svg", { viewBox: "0 0 100 100" });
    // the 270-degree ring from 135 deg (bottom left) clockwise, with small gaps
    const segs = [];
    for (let i = 0; i < 4; i++) {
      const a0 = (135 + i * 67.5 + 3) * Math.PI / 180, a1 = (135 + (i + 1) * 67.5 - 3) * Math.PI / 180;
      const pt = (a) => (50 + 40 * Math.cos(a)).toFixed(2) + " " + (50 + 40 * Math.sin(a)).toFixed(2);
      segs.push(addSvg(svg, "path", { d: "M" + pt(a0) + " A40 40 0 0 1 " + pt(a1), class: "seg" }));
    }
    box.word = addSvg(svg, "text", { x: 50, y: 56, "text-anchor": "middle", class: "word" });
    box.appendChild(document.createTextNode("heat"));
    box.show = (level) => {
      const lv = Math.max(0, Math.min(3, level));
      const color = lv >= 2 ? "var(--red)" : lv === 1 ? "var(--amber)" : "var(--green)";
      segs.forEach((g, i) => {
        g.style.stroke = i <= lv ? color : "";
        g.classList.toggle("on", i <= lv);
      });
      box.word.textContent = ["cool", "warm", "hot", "very hot"][lv];
      box.word.style.fill = color;
      box.word.style.fontSize = lv === 3 ? "13px" : "";
      box.className = "dial" + (lv >= 2 ? " hot" : "");
    };
    return box;
  }

  function gaugeOn(g) { return settings.gauges.split(" ").includes(g); }
  let macDials = null;
  function drawMac(m) {
    const mac = document.getElementById("mac");
    if (!m) {
      mac.textContent = "";
      macDials = null;
      return;
    }
    if (!macDials) {
      macDials = { cpu: makeGauge("CPU"), gpu: makeGauge("GPU"), mem: makeGauge("memory"), heat: makeHeat() };
      mac.append(macDials.cpu, macDials.gpu, macDials.mem, macDials.heat);
    }
    // a gauge shows when it is switched on in Looks and the Mac sent it
    const shown = (g, v) => { macDials[g].style.display = gaugeOn(g) && v != null ? "" : "none"; return gaugeOn(g) && v != null; };
    if (shown("cpu", m.cpu)) macDials.cpu.show(m.cpu);
    if (shown("gpu", m.gpu)) macDials.gpu.show(m.gpu);
    // memory is often 80-90% full and fine; the colour says when it is not
    if (shown("mem", m.mem)) macDials.mem.show(m.mem, ["var(--green)", "var(--amber)", "var(--red)"][m.squeeze || 0]);
    if (shown("heat", m.heat)) macDials.heat.show(m.heat);
    mac.style.display = settings.gauges.trim() ? "" : "none";
  }

  // the chat's name, cut to its first few words when it is long
  function shortName(title) {
    const words = title.split(" ");
    let out = "";
    for (const w of words.slice(0, 3)) {
      if (out && (out + " " + w).length > 22) break;
      out = out ? out + " " + w : w.slice(0, 22);
    }
    return out.length < title.length ? out + "…" : out;
  }

