  // ---------- one baby ----------
  const babies = [];          // babies[0] is the main one
  const loadedAt = Date.now(); // babies there at page load just appear; later ones walk in
  class Baby {
    constructor(main) {
      this.main = main;
      this.el = tpl.content.firstElementChild.cloneNode(true);
      this.pet = this.el.querySelector(".pet");
      this.el.baby = this;
      this.c = 0;
      this.mood = "sleep";
      this.chat = null;
      this.pos = { x: 0, y: 0 };
      this.side = side;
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
    // a free spot in his half, as far as possible from the other babies
    spot() {
      const g = geo(), s = this.size();
      // a long caption sticks out on both sides; keep it inside the safe area too
      const extra = this.extra();
      const z = half(g, side);
      z.x0 += extra;
      z.x1 -= extra;
      // the spot whose box (pet and caption) covers the others' boxes least,
      // and among free ones the one furthest from them
      let best = null, bestOver = Infinity, bestCost = Infinity, bestGap = -1;
      for (let i = 0; i < 120; i++) {
        const p = spotIn(z, s.w, s.h, g.m, s.pw * .3);
        const { over, gap } = this.crowd(p);
        const cost = over + this.pathCost(p);
        if (cost < bestCost - 1 || (Math.abs(cost - bestCost) <= 1 && gap > bestGap)) { bestCost = cost; bestOver = over; bestGap = gap; best = p; }
      }
      this.bestOver = bestOver;
      return best;
    }
    // how much walking from here to p would go through the others: past one
    // standing in the way, or across another one's walk. A cost, not a wall,
    // so now and then two still brush past each other.
    pathCost(p) {
      if (!this.pos) return 0;
      const pw = this.pet.offsetWidth, ph = this.pet.offsetHeight;
      const a = { x: this.pos.x + pw / 2, y: this.pos.y + ph / 2 }, b = { x: p.x + pw / 2, y: p.y + ph / 2 };
      let cost = 0;
      babies.forEach((o) => {
        if (o === this || o.gone || !o.pos) return;
        const ow = o.pet.offsetWidth, oh = o.pet.offsetHeight;
        const r = (pw + ow) / 2 * .9;
        const c = { x: o.pos.x + ow / 2, y: o.pos.y + oh / 2 };
        const d = segDist(c, a, b);
        if (d < r) cost += (r - d) * r * 3;
        const w = o.route;
        if (w && w.until > Date.now() && segsCross(a, b, w.a, w.b)) cost += r * r * 2;
      });
      return cost;
    }
    // how much of the others he would cover standing at p, plus how far
    // past the screen edge his caption would go, and the nearest one's distance
    // (pad 0: only what really covers, without the room kept around each)
    crowd(p, pad) {
      const a = this.box(p), g = geo(), mine = this.parts(p, pad);
      let over = 0, gap = Infinity;
      babies.forEach((o) => {
        if (o === this || o.gone) return;
        const b = o.box(o.pos), theirs = o.parts(o.pos, pad);
        // the pet and its caption separately, so one can stand beside another's caption
        mine.forEach((r) => theirs.forEach((q) => {
          over += Math.max(0, Math.min(r.x1, q.x1) - Math.max(r.x0, q.x0)) * Math.max(0, Math.min(r.y1, q.y1) - Math.max(r.y0, q.y0));
        }));
        gap = Math.min(gap, Math.hypot(a.cx - b.cx, a.cy - b.cy));
      });
      over += (Math.max(0, g.safe.l - a.x0) + Math.max(0, a.x1 - (g.W - g.safe.r))) * (a.y1 - a.y0) * 4;
      return { over, gap };
    }
    set(x, y, s, ms, ease) {
      this.el.style.transition = ms ? "transform " + ms + "ms " + ease : "none";
      this.el.style.transform = "translate(" + x + "px," + y + "px) scale(" + s + ")";
    }
    async walkTo(p, pxPerSecond, legs) {
      const dist = Math.hypot(p.x - this.pos.x, p.y - this.pos.y);
      if (dist < 2) return;
      const ms = dist / pxPerSecond * 1000;
      const v = this.v;
      this.el.classList.toggle("faceL", p.x < this.pos.x - 1);
      this.el.classList.toggle("faceR", p.x > this.pos.x + 1);
      if (legs !== false) this.el.classList.add("walking");
      this.set(p.x, p.y, 1, ms, "linear");
      const pw = this.pet.offsetWidth, ph = this.pet.offsetHeight;
      this.route = { a: { x: this.pos.x + pw / 2, y: this.pos.y + ph / 2 }, b: { x: p.x + pw / 2, y: p.y + ph / 2 }, until: Date.now() + ms };
      this.pos = { x: p.x, y: p.y };
      this.keepMinis();
      await this.nap(ms);
      if (v !== this.v && !this.held) {
        // stopped halfway: stay where he is now
        const m = new DOMMatrix(getComputedStyle(this.el).transform);
        this.set(m.e, m.f, m.a, 0);
        this.pos = { x: m.e, y: m.f };
        this.route = null;
      }
      this.el.classList.remove("walking", "faceL", "faceR");
    }
    async lookAround() {
      this.el.classList.add(Math.random() < .5 ? "faceL" : "faceR");
      await this.nap(1200);
      this.el.classList.remove("faceL", "faceR");
    }

    // He walks to the middle, then up to the screen until he fills it, looks
    // at you, glances around, and walks back.
    async closeUp() {
      closeBusy = true;
      this.tv = this.v;
      const el = this.el;
      const g = geo();
      const pw = this.pet.offsetWidth;
      // the point between his eyes, inside the walker (see the svg viewBox)
      const cx = pw * .5, cy = pw * 7 / 18;
      // he stops with that point in the middle of the screen
      const mid = { x: g.W / 2 - cx, y: g.H / 2 - cy };
      el.classList.add("close");
      stage.classList.add("close");          // the text fades while he comes over
      await this.walkTo(mid, speed() * 1.5);
      this.pos = mid;
      this.set(mid.x, mid.y, 1, 0);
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
      this.tv = this.v;
      await this.walkTo(this.spot(), speed());   // back to his half, then the text returns
      el.classList.remove("close");
      stage.classList.remove("close");
      closeBusy = false;
      nextClose = Date.now() + (4 + Math.random() * 5) * 60000;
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

    async react(kind) {
      if (kind === "close") { if (!closeBusy) await this.closeUp(); return; }
      const kinds = this.mood === "sleep" ? ["wake"] : ["jump", "spin", "wave", "love", "giggle"];
      let k = kinds[Math.floor(Math.random() * kinds.length)];
      if (k === this.lastReaction && kinds.length > 1) k = kinds[(kinds.indexOf(k) + 1) % kinds.length];
      this.lastReaction = k;
      this.el.classList.add("r-" + k);
      await pause(1600);
      this.el.classList.remove("r-" + k);
    }

    // Break time: he comes to the glass and knocks, with no words. A tap
    // tells him you are taking a break, and he stretches with you.
    async knock() {
      closeBusy = true;
      knocking = this;
      breakAcked = false;
      this.tv = this.v;
      const el = this.el, g = geo();
      const pw = this.pet.offsetWidth;
      const cx = pw * .5, cy = pw * 7 / 18;
      const mid = { x: g.W / 2 - cx, y: g.H * .5 - cy };
      el.classList.add("close");
      stage.classList.add("close");
      await this.walkTo(mid, speed() * 1.5);
      this.pos = mid;
      el.style.transformOrigin = cx + "px " + cy + "px";
      const S = Math.min(2.2, g.W * .7 / pw, g.H * .6 / pw);
      this.set(mid.x, mid.y, S, 1600, "ease-in-out");
      await pause(1700);
      for (let round = 0; round < 6 && !breakAcked; round++) {
        for (let i = 0; i < 3 && !breakAcked; i++) {
          el.classList.add("knockhit");
          const r = el.querySelector(".armR").getBoundingClientRect();
          ring(r.left + r.width / 2, r.top + r.height / 2, pw * S * .35);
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
      this.set(mid.x, mid.y, 1, 1400, "ease-in-out");
      await pause(1500);
      el.style.transformOrigin = "";
      this.tv = this.v;
      await this.walkTo(this.spot(), speed());
      el.classList.remove("close");
      stage.classList.remove("close");
      closeBusy = false;
    }

    async tick() {
      this.tv = this.v;
      if (this.held || this.petting) { await this.nap(1000); return; }
      if (this.tapped) { const k = this.tapped; this.tapped = null; await this.react(k); return; }
      if (this.resettle) {
        // the babies changed size or his caption grew: move if he is in the way
        this.resettle = false;
        const now = this.crowd(this.pos).over;
        if (now > 1) {
          const p = this.spot();
          if (this.bestOver < now - 1) { await this.walkTo(p, speed()); return; }
        }
      }
      if (this.comeBack) {
        // back from pushing the clock away (or walking in with him)
        this.comeBack = false;
        await this.walkTo(this.spot(), speed() * 1.5, true);
        this.returning = false;
        return;
      }
      const mood = this.mood;
      const night = isNight();
      if (mood !== "needs") this.greeted = false;

      if (this.side !== side) {
        // the halves swapped: walk over
        this.side = side;
        this.crossing = true;
        await this.walkTo(this.spot(), mood === "sleep" ? speed() / 2 : speed(), true);
        this.crossing = false;
        return;
      }
      if (this.main && breakDue()) { await this.knock(); return; }
      if (mood === "needs") {
        if (!this.greeted && !night && !closeBusy && page === "home") { this.greeted = true; await this.closeUp(); return; }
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
      if (this.main && !night && !closeBusy && page === "home" && Date.now() > nextClose) { await this.closeUp(); return; }
      await this.walkTo(this.spot(), night ? speed() / 3 : speed());
      if (Math.random() < .6) await this.lookAround();
      await this.nap((night ? 20000 : 4000) + Math.random() * 12000);
    }
    async life() {
      await pause(30);   // his caption is written just after he is made: measure with it
      this.pos = this.spot();
      if (Date.now() - loadedAt < 3000 || this.gone) {
        this.set(this.pos.x, this.pos.y, 1, 0);
      } else {
        // a new chat's baby walks in from the nearest side of the screen
        const g = geo(), w = this.size().w + 2 * this.extra(), to = this.pos;
        const x = to.x + w / 2 < g.W / 2 ? -w - 20 : g.W + 20;
        this.set(x, to.y, 1, 0);
        this.el.getBoundingClientRect();
        const ms = Math.abs(to.x - x) / (speed() * 1.3) * 1000;
        this.el.classList.add("walking", to.x < x ? "faceL" : "faceR");
        this.set(to.x, to.y, 1, ms, "linear");
        this.keepMinis();
        await pause(ms);
        this.el.classList.remove("walking", "faceL", "faceR");
      }
      while (!this.gone) {
        try { await this.tick(); } catch (e) { await pause(1000); }
      }
    }
    // the helpers that follow him around
    setMinis(n) {
      const box = this.minis;
      n = Math.min(n, 4);
      const live = () => box.querySelectorAll(".mini:not(.bye)");
      while (live().length < n) {
        const m = document.createElement("div");
        m.className = "mini";
        m.innerHTML = miniSvg();
        const i = live().length;
        m.baby = this;
        m.pace = .55 + Math.random() * .35;   // each one walks at its own speed
        m.querySelector(".m").style.animationDelay = (i * .17) + "s";
        applyStyle(m);
        box.appendChild(m);
        // start beside him, where he is right now
        const here = new DOMMatrix(getComputedStyle(this.el).transform);
        const pw = this.pet.offsetWidth, ph = this.pet.offsetHeight;
        m.style.width = pw * .3 + "px";
        moveMini(m, here.e + this.pet.offsetLeft + (i % 2 ? .78 : -.08) * pw,
                 miniY(m, here.f + this.pet.offsetTop, ph, 0), 0);
        m.next = setTimeout(() => wander(m), 300 + i * 400);
      }
      while (live().length > n) {
        const m = live()[live().length - 1];
        m.classList.add("bye");
        miniLeaves(m);
      }
    }
    // he is off somewhere: each helper notices a moment later and follows
    keepMinis() {
      this.minis.querySelectorAll(".mini:not(.bye)").forEach((m) => {
        clearTimeout(m.next);
        m.next = setTimeout(() => wander(m), 150 + Math.random() * 900);
      });
    }
    // a closed chat's baby walks off the nearest side of the screen
    async remove() {
      this.gone = true;
      this.setMinis(0);
      this.poke();
      await pause(60);   // let his current walk stop first
      const g = geo(), w = this.size().w + 2 * this.extra();
      const m = new DOMMatrix(getComputedStyle(this.el).transform);
      const x = m.e + w / 2 < g.W / 2 ? -w - 20 : g.W + 20;
      const ms = Math.abs(x - m.e) / (speed() * 1.5) * 1000;
      this.el.classList.remove("faceL", "faceR");
      this.el.classList.add("walking", x < m.e ? "faceL" : "faceR");
      this.set(x, m.f, m.a, ms, "linear");
      await pause(ms + 100);
      this.el.remove();
      setTimeout(() => this.minis.remove(), 8000);
    }
  }
  // where a helper is on the screen right now, even halfway through a walk
  function miniAt(m) {
    const t = new DOMMatrix(getComputedStyle(m).transform);
    return { x: t.e, y: t.f };
  }
  // walk a helper to (x, y) in pixels at its own pace; 0 pace jumps there
  function moveMini(m, x, y, pace) {
    const now = miniAt(m);
    const dist = Math.hypot(x - now.x, y - now.y);
    const sec = pace ? Math.max(.4, dist / (speed() * .8 * pace)) : 0;
    if (Math.abs(x - now.x) > 2) m.classList.toggle("faceL", x < now.x);
    m.style.transition = "opacity .6s" + (sec ? ", transform " + sec + "s linear" : "");
    m.style.transform = "translate(" + x + "px," + y + "px)";
    return sec;
  }
  // a helper's feet on the same line as its parent's (feet at y 10 in both
  // pictures), give or take a little, so it never stands on the name below
  function miniY(m, oy, ph, jitter) {
    return oy + ph * 13 / 15 - m.offsetHeight * 13 / 14 + jitter;
  }
  // walk a helper to a random spot around where its parent is going, then again later
  function wander(m) {
    clearTimeout(m.next);
    if (!m.isConnected || m.classList.contains("bye")) return;
    const b = m.baby, g = geo(), s = g.safe;
    const pw = b.pet.offsetWidth, ph = b.pet.offsetHeight;
    m.style.width = pw * .3 + "px";
    const ox = b.pos.x + b.pet.offsetLeft, oy = b.pos.y + b.pet.offsetTop;
    // a few spots around him; take the one clear of the other babies and
    // their helpers (a bump now and then is fine, so close calls still count)
    const mw = m.offsetWidth, mh = m.offsetHeight;
    let x, y, least = Infinity;
    for (let i = 0; i < 8 && least > 0; i++) {
      let cx = ox + (-.55 + Math.random() * 1.35) * pw;
      let cy = miniY(m, oy, ph, (-.1 + Math.random() * .13) * ph);
      // stay fully on the screen
      cx = Math.min(Math.max(cx, s.l + 4), g.W - s.r - mw - 4);
      cy = Math.min(Math.max(cy, s.t + 4), g.H - s.b - mh - 4);
      const r = { x0: cx, x1: cx + mw, y0: cy, y1: cy + mh };
      let over = 0;
      const add = (q, k) => { over += k * Math.max(0, Math.min(r.x1, q.x1) - Math.max(r.x0, q.x0)) * Math.max(0, Math.min(r.y1, q.y1) - Math.max(r.y0, q.y0)); };
      babies.forEach((o) => { if (o !== b && !o.gone && o.pos) o.parts(o.pos, 0).forEach((q) => add(q, 1)); });
      document.querySelectorAll(".mini:not(.bye)").forEach((o) => { if (o !== m && o.to) add(o.to, o.baby === b ? .3 : 1); });
      if (over < least) { least = over; x = cx; y = cy; }
    }
    m.to = { x0: x, x1: x + mw, y0: y, y1: y + mh };
    // left far behind: hurry a little to catch up
    const now = miniAt(m);
    const far = Math.hypot(x - now.x, y - now.y) > 1.5 * pw;
    const sec = moveMini(m, x, y, m.pace * (far ? 1.4 : 1));
    m.next = setTimeout(() => wander(m), sec * 1000 + 2500 + Math.random() * 5000);
  }
  // a finished helper walks off the nearest side of the screen
  function miniLeaves(m) {
    clearTimeout(m.next);
    const now = miniAt(m), W = innerWidth, w = m.offsetWidth;
    const to = now.x + w / 2 < W / 2 ? -w - 10 : W + 10;
    const sec = Math.max(1, Math.abs(to - now.x) / (speed() * 1.2));
    m.classList.toggle("faceL", to < now.x);
    m.style.transition = "opacity .6s, transform " + sec + "s linear";
    m.style.transform = "translate(" + to + "px," + now.y + "px)";
    setTimeout(() => m.remove(), sec * 1000 + 100);
  }
