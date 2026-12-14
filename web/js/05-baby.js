  // ---------- one baby ----------
  const babies = [];          // babies[0] is the main one
  const loadedAt = Date.now(); // babies there at page load just appear; later ones walk in
  class Baby {
    constructor(main) {
      this.main = main;
      this.el = tpl.content.firstElementChild.cloneNode(true);
      this.pet = this.el.querySelector(".pet");
      this.el.baby = this;
      this.el.classList.add("away");   // not in the strip until life() puts him there
      this.c = 0;
      this.mood = "sleep";
      this.chat = null;
      this.pos = { x: 0, y: 0 };
      this.ready = false;
      this.wantMinis = 0;
      this.v = 0;             // goes up whenever he should stop what he is doing
      this.tv = 0;
      this.wakeUp = null;
      this.tapped = null;
      this.greeted = false;
      this.lastReaction = "";
      this.gone = false;
      this.held = false;
      this.petting = false;
      babiesEl.appendChild(this.el);
      // his helpers walk on their own layer, right after him, not inside him
      this.minis = document.createElement("div");
      this.minis.className = "minis";
      babiesEl.appendChild(this.minis);
      setArt(this.pet);
      this.setColor();
      applyStyle(this.el);
    }
    setColor() {
      const c = colorFor(this.c, this.main);
      this.el.style.setProperty("--c", c);
      this.minis.style.setProperty("--c", c);
    }
    poke() { this.v++; if (this.wakeUp) this.wakeUp(); }
    nap(ms) {
      return new Promise((done) => {
        if (this.v !== this.tv) return done();   // something changed: no more waiting
        const t = setTimeout(done, ms);
        this.wakeUp = () => { clearTimeout(t); done(); };
      });
    }
    size() {
      const cap = this.el.querySelector(".caption");
      return { w: this.el.offsetWidth, h: Math.max(this.el.offsetHeight, cap.offsetTop + cap.offsetHeight), pw: this.pet.offsetWidth };
    }
    // how far the caption sticks out past the pet on each side
    extra() { return Math.max(0, (this.el.querySelector(".caption").offsetWidth - this.pet.offsetWidth) / 2); }
    // his pet and his caption at p, a little padded
    parts(p, pad = 6) {
      const pw = this.pet.offsetWidth, ph = this.pet.offsetHeight, cap = this.el.querySelector(".caption");
      const cw = cap.offsetWidth;
      return [
        { x0: p.x - pad, x1: p.x + pw + pad, y0: p.y - pad, y1: p.y + ph + pad },
        { x0: p.x + pw / 2 - cw / 2 - pad, x1: p.x + pw / 2 + cw / 2 + pad, y0: p.y + cap.offsetTop - pad, y1: p.y + cap.offsetTop + cap.offsetHeight + pad },
      ];
    }
    // the room he takes standing at p, caption included
    box(p) {
      const s = this.size(), e = this.extra();
      return { x0: p.x - e, x1: p.x + s.w + e, y0: p.y, y1: p.y + s.h, cx: p.x + s.w / 2, cy: p.y + s.h / 2 };
    }
    // the top of him standing on the ground, with his feet on its line
    standY() { const g = stripGeo(); return StripMath.standY(g.H, g.ground, this.pet.offsetHeight); }
    // p moved the least that keeps him inside the strip (layoutTags() keeps
    // name tags inside on its own), and between the top and the ground
    inside(p) {
      const g = stripGeo(), w = this.pet.offsetWidth;
      const x = StripMath.fit(p.x, w, g.m, g.W - g.m);
      return { x, y: Math.min(this.standY(), Math.max(g.m, p.y)) };
    }
    // his dedicated zone on the strip, disjoint from every other pet and its helpers
    zone() {
      const map = computeZones(this.ready ? null : this);
      return map.get(this) || { zoneLo: 8, zoneHi: stripGeo().W - 8, minX: 8, maxX: Math.max(8, stripGeo().W - 72), helperGap: 5 };
    }
    // a spot along the ground strictly inside his own territory
    spot() {
      const z = this.zone(), y = this.standY();
      return { x: z.minX + Math.random() * Math.max(0, z.maxX - z.minX), y };
    }
    // whether he is currently outside his dedicated territory
    needsMove() {
      if (!this.ready) return false;
      const z = this.zone();
      return this.pos.x < z.minX - 0.5 || this.pos.x > z.maxX + 0.5;
    }
    set(x, y, s, ms, ease) {
      this.el.style.transition = ms ? "transform " + ms + "ms " + ease : "none";
      this.el.style.transform = "translate(" + x + "px," + y + "px) scale(" + s + ")";
    }
    async walkTo(p, pxPerSecond, legs) {
      p = this.inside(p);
      const startX = petNowX(this);
      const dist = Math.hypot(p.x - startX, p.y - this.pos.y);
      if (dist < 2) {
        this.pos = { x: p.x, y: p.y };
        this.set(p.x, p.y, 1, 0);
        syncMinisWithMother(this, 0);
        return;
      }
      const ms = dist / pxPerSecond * 1000;
      const v = this.v;
      this.el.classList.toggle("faceL", p.x < startX - 1);
      this.el.classList.toggle("faceR", p.x > startX + 1);
      if (legs !== false) this.el.classList.add("walking");
      this.pos = { x: p.x, y: p.y };
      this.set(p.x, p.y, 1, ms, "linear");
      syncMinisWithMother(this, ms);
      await this.nap(ms);
      if (v !== this.v && !this.held) {
        // stopped halfway: stop both mother and helpers right where they are
        const m = new DOMMatrix(getComputedStyle(this.el).transform);
        this.set(m.e, m.f, m.a, 0);
        this.pos = { x: m.e, y: m.f };
        syncMinisWithMother(this, 0);
      }
      this.el.classList.remove("walking", "faceL", "faceR");
    }
    async lookAround() {
      this.el.classList.add(Math.random() < .5 ? "faceL" : "faceR");
      await this.nap(1200);
      this.el.classList.remove("faceL", "faceR");
    }

    // Double-tap: he leaves the strip, walks to the middle of the screen, then
    // up to it until he fills it, looks at you, glances around, and walks back
    // to the same spot in the strip. He crosses to a layer over the widgets
    // for it (the strip clips what is in it).
    async closeUp() {
      knockBusy = true;
      this.tv = this.v;
      const el = this.el, home = { x: this.pos.x, y: this.pos.y };
      const pw = this.pet.offsetWidth;
      const at = strip.getBoundingClientRect();
      const ox = at.left + strip.clientLeft, oy = at.top + strip.clientTop;
      el.classList.add("close", "knocking");
      el.style.setProperty("--pet", pw + "px");
      this.minis.style.opacity = 0;
      document.getElementById("over").appendChild(el);
      this.set(home.x + ox, home.y + oy, 1, 0);
      // the same moves as in the strip, on the screen's own coordinates
      const go = async (p, pace) => {
        const from = new DOMMatrix(getComputedStyle(el).transform);
        const ms = Math.hypot(p.x - from.e, p.y - from.f) / pace * 1000;
        el.classList.toggle("faceL", p.x < from.e - 1);
        el.classList.toggle("faceR", p.x > from.e + 1);
        el.classList.add("walking");
        this.set(p.x, p.y, 1, ms, "linear");
        await pause(ms);
        el.classList.remove("walking", "faceL", "faceR");
      };
      const g = geo();
      // the point between his eyes, inside the walker (see the svg viewBox)
      const cx = pw * .5, cy = pw * 7 / 18;
      // he stops with that point in the middle of the screen
      const mid = { x: g.W / 2 - cx, y: g.H / 2 - cy };
      await go(mid, speed() * 1.5);
      await pause(700);

      // How big one of his pixels gets: enough for his body to cover the whole
      // screen (6 pixels each side of that point, 3 above it).
      const u = Math.max(g.W / 12, g.H / 6) * 1.06;
      const S = u / (pw / 18);
      const es = Math.min(1, g.W * .18 / u);                 // eye size
      const dx = Math.max(0, (5 * u - g.W * .42) / 2 / u);   // eyes move together
      el.style.setProperty("--es", es);
      el.style.setProperty("--dx", dx + "px");

      // He grows around that point, so it stays put while he comes closer.
      // Each frame he is drawn fresh at his real size: a scaled-up layer is
      // a blown-up picture and goes blurry.
      el.classList.add("walking", "near");
      await this.grow(pw, cx, cy, mid, 1, S, 3400, (k) => k * k * k);
      el.classList.remove("walking");
      el.classList.add("stare");
      await pause(1800);
      el.classList.add("faceL"); await pause(900);
      el.classList.replace("faceL", "faceR"); await pause(900);
      el.classList.remove("faceR"); await pause(2400);
      el.classList.remove("stare", "near");
      el.classList.add("walking");
      await this.grow(pw, cx, cy, mid, S, 1, 3000, (k) => 1 - (1 - k) * (1 - k) * (1 - k));
      this.pet.style.width = "";
      this.set(mid.x, mid.y, 1, 0);
      el.classList.remove("walking");
      // back to the same spot in the strip (as it is now: the screen may have turned)
      const now = strip.getBoundingClientRect();
      const back = this.inside(home);
      await go({ x: back.x + now.left + strip.clientLeft, y: back.y + now.top + strip.clientTop }, speed());
      babiesEl.appendChild(el);
      el.style.removeProperty("--pet");
      el.classList.remove("close", "knocking");
      this.pos = back;
      this.set(back.x, back.y, 1, 0);
      this.minis.style.opacity = "";
      this.keepMinis();
      this.tv = this.v;
      knockBusy = false;
    }

    // size him from a to b times his width over ms, keeping the point
    // (cx, cy) inside him fixed at the same place on the screen
    grow(pw, cx, cy, mid, a, b, ms, ease) {
      return new Promise((done) => {
        const t0 = performance.now();
        const step = (now) => {
          const k = Math.min(1, (now - t0) / ms);
          const s = a + (b - a) * ease(k);
          this.pet.style.width = pw * s + "px";
          this.set(mid.x + cx - s * cx, mid.y + cy - s * cy, 1, 0);
          if (k < 1) requestAnimationFrame(step);
          else done();
        };
        requestAnimationFrame(step);
      });
    }

    // a little show; want names one (a tap leaves the pick to him)
    async react(want) {
      if (want === "close") { if (!knockBusy) await this.closeUp(); return; }
      const kinds = this.mood === "sleep" ? ["wake"] : ["jump", "spin", "wave", "love", "giggle"];
      let k = kinds[Math.floor(Math.random() * kinds.length)];
      if (k === this.lastReaction && kinds.length > 1) k = kinds[(kinds.indexOf(k) + 1) % kinds.length];
      if (kinds.includes(want)) k = want;
      this.lastReaction = k;
      this.el.classList.add("r-" + k);
      await pause(1600);
      this.el.classList.remove("r-" + k);
    }

    // Break time: he comes to the middle of the strip and knocks on the glass,
    // with no words. A tap tells him you are taking a break, and he stretches
    // with you.
    async knock() {
      knockBusy = true;
      knocking = this;
      breakAcked = false;
      this.tv = this.v;
      const el = this.el, pw = this.pet.offsetWidth;
      el.classList.add("knocking");
      const midX = (stripGeo().W - pw) / 2;
      this.pos = { x: midX, y: this.standY() };
      babies.forEach((o) => { if (o !== this && !o.gone && !o.held) { o.resettle = true; o.poke(); } });
      this.pos = { x: petNowX(this), y: this.standY() };
      await this.walkTo({ x: midX, y: this.standY() }, speed() * 1.5);
      await pause(500);
      for (let round = 0; round < 6 && !breakAcked; round++) {
        for (let i = 0; i < 3 && !breakAcked; i++) {
          el.classList.add("knockhit");
          const r = el.querySelector(".armR").getBoundingClientRect();
          ring(r.left + r.width / 2, r.top + r.height / 2, pw * .6);
          if (i === 0) knockSound();
          await pause(170);
          el.classList.remove("knockhit");
          await pause(200);
        }
        for (let t = 0; t < 40 && !breakAcked; t++) await pause(100);
      }
      if (breakAcked) {
        el.classList.add("stretch");
        await pause(2500);
        el.classList.remove("stretch");
        lastAck = Date.now();
        try { localStorage.setItem("terrarium-break", String(lastAck)); } catch (e) {}
      } else {
        snoozeUntil = Date.now() + 10 * 60000;
      }
      knocking = null;
      this.tv = this.v;
      await this.walkTo(this.spot(), speed());
      el.classList.remove("knocking");
      knockBusy = false;
    }

    async tick() {
      this.tv = this.v;
      if (this.held || this.petting) { await this.nap(1000); return; }
      if (this.tapped) { const k = this.tapped; this.tapped = null; await this.react(k); return; }
      if (this.resettle) {
        this.resettle = false;
        if (this.needsMove()) { await this.walkTo(this.spot(), speed()); return; }
      }
      const mood = this.mood;
      const night = isNight();
      if (mood !== "needs") this.greeted = false;

      if (this.main && breakDue()) { await this.knock(); return; }
      if (mood === "needs") {
        if (!this.greeted && !night && !knockBusy && page === "home") { this.greeted = true; await this.react("wave"); return; }
        await this.nap(1000);
        return;
      }
      if (mood === "done" || mood === "failed") { await this.nap(1000); return; }
      if (mood === "sleep") {
        // asleep he hardly moves, but never stays on the same pixels
        const p = this.spot();
        await this.walkTo({ x: this.pos.x + (p.x - this.pos.x) * .25, y: this.pos.y + (p.y - this.pos.y) * .25 }, 3, false);
        await this.nap(20000);
        return;
      }
      if (mood === "working") {
        await this.walkTo(this.spot(), speed() * 1.2);
        await this.nap(2500 + Math.random() * 4500);
        return;
      }
      // hanging out
      await this.walkTo(this.spot(), night ? speed() / 3 : speed());
      if (Math.random() < .6) await this.lookAround();
      await this.nap((night ? 20000 : 4000) + Math.random() * 12000);
    }
    async life() {
      await pause(30);   // his caption is written just after he is made: measure with it
      this.pos = this.spot();
      this.ready = true;
      rebalancePets();
      if (Date.now() - loadedAt < 3000 || this.gone) {
        this.set(this.pos.x, this.pos.y, 1, 0);
        this.el.classList.remove("away");
        if (this.wantMinis > 0) this.setMinis(this.wantMinis);
        if (typeof layoutTags === "function") layoutTags();
      } else {
        // a new chat's baby walks in from the nearest side of the strip (off its
        // edge, where the strip's overflow hides him, until he is in)
        const g = stripGeo(), w = this.pet.offsetWidth, to = this.pos;
        const x = to.x + w / 2 < g.W / 2 ? -w - 20 : g.W + 20;
        this.set(x, to.y, 1, 0);
        this.el.getBoundingClientRect();
        const ms = Math.abs(to.x - x) / (speed() * 1.3) * 1000;
        this.el.classList.add("away", "walking", to.x < x ? "faceL" : "faceR");
        this.set(to.x, to.y, 1, ms, "linear");
        if (this.wantMinis > 0) this.setMinis(this.wantMinis);
        this.keepMinis();
        await pause(ms);
        this.el.classList.remove("away", "walking", "faceL", "faceR");
      }
      while (!this.gone) {
        try { await this.tick(); } catch (e) { await pause(1000); }
      }
    }
    // the helpers that follow him around, flanking him without overlapping
    setMinis(n) {
      const box = this.minis;
      n = Math.min(n, 4);
      this.wantMinis = n;
      if (!this.ready && n > 0) return;
      const live = () => Array.from(box.querySelectorAll(".mini:not(.bye)"));
      let added = false;
      while (live().length < n) {
        const m = document.createElement("div");
        m.className = "mini";
        m.innerHTML = miniSvg();
        const i = live().length;
        m.baby = this;
        m.pace = .75 + Math.random() * .3;   // brisk enough to stay close to mother
        m.querySelector(".m").style.animationDelay = (i * .17) + "s";
        applyStyle(m);
        box.appendChild(m);
        added = true;
      }
      while (live().length > n) {
        const list = live();
        const m = list[list.length - 1];
        m.classList.add("bye");
        miniLeaves(m);
      }
      if (added) {
        rebalancePets();
        syncMinisWithMother(this, 0);
      } else if (live().length) {
        rebalancePets();
      }
    }
    snapMinis() {
      if (!this.ready) return;
      syncMinisWithMother(this, 0);
    }
    keepMinis() {
      if (!this.ready) return;
      syncMinisWithMother(this, 250);
    }
    // a closed chat's baby walks off the nearest side of the strip
    async remove() {
      this.gone = true;
      this.setMinis(0);
      rebalancePets();
      this.poke();
      await pause(60);   // let his current walk stop first
      const g = stripGeo(), w = this.pet.offsetWidth;
      const m = new DOMMatrix(getComputedStyle(this.el).transform);
      const x = m.e + w / 2 < g.W / 2 ? -w - 20 : g.W + 20;
      const ms = Math.abs(x - m.e) / (speed() * 1.5) * 1000;
      this.el.classList.remove("faceL", "faceR");
      this.el.classList.add("away", "walking", x < m.e ? "faceL" : "faceR");
      this.set(x, m.f, m.a, ms, "linear");
      await pause(ms + 100);
      this.el.remove();
      setTimeout(() => this.minis.remove(), 8000);
    }
  }
  function petNowX(b) {
    try {
      const m = new DOMMatrix(getComputedStyle(b.el).transform);
      if (Number.isFinite(m.e)) return m.e;
    } catch (e) {}
    return b.pos ? b.pos.x : 0;
  }
  function computeZones(joining) {
    const g = stripGeo();
    // every pet counts, placed or not, so the first ones on screen already
    // leave room for those still arriving
    const peers = babies.filter((o) => !o.gone && !o.el.classList.contains("close"));
    // Stable left-to-right order: by current position once placed, by creation index for a brand-new pet.
    const ordered = peers.slice().sort((a, b) => {
      if (!a.ready && !b.ready) return babies.indexOf(a) - babies.indexOf(b);
      if (!a.ready) return 1;
      if (!b.ready) return -1;
      const ax = a.held ? a.pos.x : petNowX(a);
      const bx = b.held ? b.pos.x : petNowX(b);
      return ax - bx || babies.indexOf(a) - babies.indexOf(b);
    });
    const specs = ordered.map((o) => {
      const pw = o.pet.offsetWidth || 44;
      const liveMinis = o.minis.querySelectorAll(".mini:not(.bye)");
      const helpers = Math.max(o.wantMinis || 0, liveMinis.length);
      const mw = liveMinis.length ? (liveMinis[0].offsetWidth || Math.round(pw * 0.4)) : (pw >= 60 ? 26 : 18);
      return { pw, helpers, mw };
    });
    const petGap = (specs[0] && specs[0].pw >= 60) ? 14 : 8;
    const helperGap = (specs[0] && specs[0].pw >= 60) ? 6 : 4;
    const zones = StripMath.petZones(specs, g.m, g.W - g.m, petGap, helperGap);
    const map = new Map();
    ordered.forEach((o, i) => map.set(o, zones[i]));
    return map;
  }
  // Nudge any pet (including needs/done/idle) whose position is outside its updated zone.
  function rebalancePets() {
    if (knockBusy) return;
    const map = computeZones(null);
    map.forEach((z, b) => {
      if (b.held || !b.ready) return;
      if (b.pos.x < z.minX - 0.5 || b.pos.x > z.maxX + 0.5) {
        b.resettle = true;
        b.poke();
      }
    });
  }
  // where a helper is on the screen right now, even halfway through a walk
  function miniAt(m) {
    const t = new DOMMatrix(getComputedStyle(m).transform);
    return { x: t.e, y: t.f };
  }
  function moveMiniMs(m, x, y, ms) {
    const now = miniAt(m);
    if (Math.abs(x - now.x) > 2) m.classList.toggle("faceL", x < now.x);
    m.style.transition = "opacity .6s" + (ms > 0 ? ", transform " + (ms / 1000).toFixed(3) + "s linear" : "");
    m.style.transform = "translate(" + x + "px," + y + "px)";
  }
  function miniIn(m, x, y) {
    const g = stripGeo();
    return { x: StripMath.fit(x, m.offsetWidth, 4, g.W - 4), y: StripMath.fit(y, m.offsetHeight, 4, g.H - 4) };
  }
  function miniY(m, oy, ph, jitter) {
    return oy + ph * 13 / 15 - m.offsetHeight * 13 / 14 + jitter;
  }
  // Exact flanking slots around mother's destination `b.pos.x` inside mother's zone.
  function motherFlankSlots(b, list) {
    const z = b.zone();
    const pw = b.pet.offsetWidth || 44;
    const mw = list[0].offsetWidth || (pw >= 60 ? 26 : 18);
    const hg = z.helperGap || (mw >= 24 ? 6 : 4);
    const ox = b.pos.x + b.pet.offsetLeft;
    const n = list.length;
    const leftN = Math.ceil(n / 2), rightN = Math.floor(n / 2);
    const slots = [];
    for (let k = leftN; k >= 1; k--) {
      const base = ox - k * (mw + hg);
      slots.push({ x: base, lo: Math.max(z.zoneLo, base - 3), hi: base });
    }
    for (let k = 1; k <= rightN; k++) {
      const base = ox + pw + hg + (k - 1) * (mw + hg);
      slots.push({ x: base, lo: base, hi: Math.min(z.zoneHi - mw, base + 3) });
    }
    // If ultra-tight fallback left < mw room on one side, use StripMath.helperSlots inside [z.zoneLo, z.zoneHi].
    const fits = slots.every((s) => s.x >= z.zoneLo - 0.5 && s.x + mw <= z.zoneHi + 0.5 &&
      (s.x + mw <= ox - 1 || s.x >= ox + pw + 1));
    if (!fits) {
      return StripMath.helperSlots(ox, pw, n, mw, Math.max(4, z.zoneLo), Math.min(stripGeo().W - 4, z.zoneHi), [], 2)
        .slice().sort((a, c) => a.x - c.x);
    }
    return slots;
  }
  // Move all live helpers of `b` in exact lockstep (`ms` linear) with mother so they
  // never touch mother during a walk or lag behind near another pet.
  function syncMinisWithMother(b, ms) {
    const list = Array.from(b.minis.querySelectorAll(".mini:not(.bye)"));
    if (!list.length || !b.ready) return;
    const ph = b.pet.offsetHeight || 44;
    const oy = b.standY() + b.pet.offsetTop;
    const mw = list[0].offsetWidth || 26, mh = list[0].offsetHeight || 20;
    const slots = motherFlankSlots(b, list);
    list.forEach((m, i) => {
      clearTimeout(m.next);
      m.slotIndex = i;
      const slot = slots[i] || slots[0];
      const at = miniIn(m, slot.x, miniY(m, oy, ph, 0));
      m.to = { x0: at.x, x1: at.x + mw, y0: at.y, y1: at.y + mh };
      moveMiniMs(m, at.x, at.y, ms);
      m.placed = true;
      m.next = setTimeout(() => wander(m), ms + 2200 + i * 400 + Math.random() * 2500);
    });
  }
  // Gentle 1-3px idle micro-steps inside the helper's own flanking slot while mother is resting.
  function wander(m) {
    clearTimeout(m.next);
    if (!m.isConnected || m.classList.contains("bye")) return;
    const b = m.baby;
    if (!b || b.gone || !b.ready) return;
    if (b.el.classList.contains("walking")) {
      m.next = setTimeout(() => wander(m), 800);
      return;
    }
    const list = Array.from(b.minis.querySelectorAll(".mini:not(.bye)"));
    const idx = list.indexOf(m);
    if (idx < 0) return;
    const slots = motherFlankSlots(b, list);
    const slot = slots[idx] || slots[0];
    const ph = b.pet.offsetHeight || 44;
    const oy = b.standY() + b.pet.offsetTop;
    const mw = m.offsetWidth || 26, mh = m.offsetHeight || 20;
    const lo = Math.min(slot.lo, slot.hi), hi = Math.max(slot.lo, slot.hi);
    const rawX = lo + Math.random() * (hi - lo);
    const rawY = miniY(m, oy, ph, 0);
    const { x, y } = miniIn(m, rawX, rawY);
    m.to = { x0: x, x1: x + mw, y0: y, y1: y + mh };
    moveMiniMs(m, x, y, 350);
    m.next = setTimeout(() => wander(m), 2800 + Math.random() * 4000);
  }
  // a finished helper walks off the nearest side of the strip
  function miniLeaves(m) {
    clearTimeout(m.next);
    const now = miniAt(m), W = strip.clientWidth, w = m.offsetWidth;
    const to = now.x + w / 2 < W / 2 ? -w - 10 : W + 10;
    const sec = Math.max(1, Math.abs(to - now.x) / (speed() * 1.2));
    m.classList.toggle("faceL", to < now.x);
    m.style.transition = "opacity .6s, transform " + sec + "s linear";
    m.style.transform = "translate(" + to + "px," + now.y + "px)";
    setTimeout(() => m.remove(), sec * 1000 + 100);
  }
