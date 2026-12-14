  // ---------- where things may go ----------
  const stage = document.getElementById("stage");
  const panel = document.getElementById("usage");
  const babiesEl = document.getElementById("babies");
  const tpl = document.getElementById("tpl");
  const safeEl = document.getElementById("safe");
  const SWAP_EVERY = 8 * 60000;
  const DRIFT_EVERY = 3 * 60000;   // text drifts a little against burn-in,
  const DRIFT_MS = 150000;         // slowly enough that you barely see it move    // the babies and the panel trade halves
  let side = Math.random() < .5 ? 0 : 1;   // which half the babies are in
  let lastSwap = Date.now();
  let nextClose = Date.now() + 45000;      // first close-up soon, then every few minutes
  let closeBusy = false;                   // one close-up (or knock) at a time

  function insets() {
    const s = getComputedStyle(safeEl);
    return { t: parseFloat(s.paddingTop) || 0, r: parseFloat(s.paddingRight) || 0,
             b: parseFloat(s.paddingBottom) || 0, l: parseFloat(s.paddingLeft) || 0 };
  }
  function geo() {
    const W = innerWidth, H = innerHeight;
    return { W, H, portrait: H > W, m: Math.min(W, H) * .04, safe: insets(),
             uw: panel.offsetWidth, uh: panel.offsetHeight };
  }
  // one half of the safe part of the screen
  function half(g, which) {
    const s = g.safe;
    const x0 = s.l, x1 = g.W - s.r, y0 = s.t, y1 = g.H - s.b;
    // the top of the screen starts below the clock line, so nothing covers it
    const top = Math.max(y0, clockBottom());
    if (g.portrait) {
      const mid = (y0 + y1) / 2;
      return { x0, x1, y0: which ? mid : top, y1: which ? y1 : mid };
    }
    const mid = (x0 + x1) / 2;
    return { x0: which ? mid : x0, x1: which ? x1 : mid, y0: top, y1 };
  }
  // the bottom of the clock line (it drifts up to 12px down), or 0 when it is off
  function clockBottom() {
    const t = document.getElementById("top");
    return t.textContent ? t.offsetTop + t.offsetHeight + 12 : 0;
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
  function placePanel(ms) {
    const g = geo();
    const z = half(g, 1 - side);
    // on a small screen the panel can be bigger than its half: shrink it to fit
    const k = Math.min(1, (z.x1 - z.x0 - 2 * g.m) / g.uw, (z.y1 - z.y0 - 2 * g.m) / g.uh);
    const p = spotIn(z, g.uw * k, g.uh * k, g.m, 0);
    panel.style.transition = (ms ? "transform " + ms + "ms ease-in-out, " : "") + "opacity 1s";
    panel.style.transform = "translate(" + p.x + "px," + p.y + "px) scale(" + k + ")";
  }
  // the panel grows when new lines arrive (the Mac gauges): find it a place again
  let panelH = 0;
  new ResizeObserver(() => {
    if (Math.abs(panel.offsetHeight - panelH) < 2) return;
    panelH = panel.offsetHeight;
    if (!closeBusy) placePanel(1200);
  }).observe(panel);
  const pause = (ms) => new Promise((done) => setTimeout(done, ms));

