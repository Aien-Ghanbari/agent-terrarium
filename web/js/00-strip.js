  // ---------- the strip: keeping the pets inside it ----------
  // The pure part (where a pet may stand, whether a box is outside) touches no
  // page, so Node can test it: tests/strip.test.js loads this file.
  const StripMath = (function () {
    // v: where a piece of the given size starts. Moved the least that keeps it
    // between lo and hi; centred when it is bigger than the room.
    function fit(v, size, lo, hi) {
      if (hi - lo < size) return lo + (hi - lo - size) / 2;
      return Math.min(hi - size, Math.max(lo, v));
    }
    // Top of a pet standing on the ground: its feet (13/15 down the picture)
    // on the ground's top edge.
    function standY(H, ground, petH) { return H - ground - petH * 13 / 15; }
    // How far a box (x0, y0, x1, y1) sticks out of the bounds (0, 0, W, H):
    // a list of the sides, empty when it is inside (tol pixels of slack).
    function outside(r, W, H, tol) {
      const t = tol || 0, out = [];
      if (r.x0 < -t) out.push("left " + Math.round(-r.x0));
      if (r.x1 > W + t) out.push("right " + Math.round(r.x1 - W));
      if (r.y0 < -t) out.push("top " + Math.round(-r.y0));
      if (r.y1 > H + t) out.push("bottom " + Math.round(r.y1 - H));
      return out;
    }
    const api = { fit, standY, outside };
    if (typeof module !== "undefined") module.exports = api;
    return api;
  })();
