  // ---------- where things may go ----------
  const strip = document.getElementById("strip");
  const groundEl = document.getElementById("ground");
  const babiesEl = document.getElementById("babies");
  const tpl = document.getElementById("tpl");
  const safeEl = document.getElementById("safe");
  const DRIFT_EVERY = 3 * 60000;   // a page's text drifts a little against burn-in,
  const DRIFT_MS = 150000;         // slowly enough that you barely see it move
  let knockBusy = false;           // one knock at a time

  function insets() {
    const s = getComputedStyle(safeEl);
    return { t: parseFloat(s.paddingTop) || 0, r: parseFloat(s.paddingRight) || 0,
             b: parseFloat(s.paddingBottom) || 0, l: parseFloat(s.paddingLeft) || 0 };
  }
  // the whole screen, for the other pages
  function geo() {
    const W = innerWidth, H = innerHeight;
    return { W, H, portrait: H > W, m: Math.min(W, H) * .04, safe: insets() };
  }
  // the strip, where the babies live: its size in pixels, the height of the
  // ground in it, and the room kept free along its sides
  function stripGeo() {
    return { W: strip.clientWidth, H: strip.clientHeight, ground: groundEl.offsetHeight, m: 8 };
  }
  // a random top-left corner that keeps a w x h box inside the zone
  function spotIn(z, w, h, m, top) {
    const x0 = z.x0 + m, x1 = Math.max(x0, z.x1 - m - w);
    const y0 = z.y0 + m + top, y1 = Math.max(y0, z.y1 - m - h);
    return { x: x0 + Math.random() * (x1 - x0), y: y0 + Math.random() * (y1 - y0) };
  }
  // how near point c comes to the line from a to b
  function segDist(c, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.y - a.y) * dy) / l)) : 0;
    return Math.hypot(c.x - a.x - t * dx, c.y - a.y - t * dy);
  }
  // whether the walk a to b crosses the walk c to d
  function segsCross(a, b, c, d) {
    const turn = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
    return turn(a, b, c) !== turn(a, b, d) && turn(c, d, a) !== turn(c, d, b);
  }
  function speed() { const g = geo(); return Math.max(g.W, g.H) * .07; }  // pixels a second
  const pause = (ms) => new Promise((done) => setTimeout(done, ms));

