  // ---------- the grid: where each widget sits ----------
  // The pure part (placement, default layouts, saving) touches no page, so Node
  // can test it: tests/grid.test.js loads this file.
  (function () {
    const SIZES = { s: [1, 1], m: [2, 1], l: [2, 2] };   // columns x rows
    const MAX_PAGES = 12;
    const GRIDS = {
      wide: { cols: 6, rows: 3, pages: 1 },              // landscape tablet
      narrow: { cols: 2, rows: 3, pages: MAX_PAGES },    // phone: pages in order
    };
    const WIDE_FROM = 900;                               // px of width
    const KEY = "terrarium-layout";
    const PAGE_KEY = "terrarium-page";

    // [id, size, page, column, row], all counted from 0. This is the design.
    const DEFAULTS = {
      wide: [
        ["usage", "l", 0, 0, 0], ["clock", "s", 0, 2, 0], ["weather", "s", 0, 3, 0],
        ["calendar", "m", 0, 4, 0], ["mac", "m", 0, 2, 1], ["break", "s", 0, 2, 2],
        ["battery", "s", 0, 3, 2], ["prs", "m", 0, 0, 2], ["agents", "l", 0, 4, 1],
      ],
      narrow: [
        ["clock", "s", 0, 0, 0], ["weather", "s", 0, 1, 0], ["usage", "l", 0, 0, 1],
        ["agents", "l", 1, 0, 0], ["calendar", "m", 1, 0, 2],
        ["mac", "m", 2, 0, 0], ["break", "s", 2, 0, 1], ["battery", "s", 2, 1, 1], ["prs", "m", 2, 0, 2],
      ],
    };

    function kindFor(width) { return width >= WIDE_FROM ? "wide" : "narrow"; }

    // A layout: the order widgets are placed in, each one's saved cell and
    // size, and which are hidden (anything not listed there follows its `on`).
    function defaultLayout(kind) {
      const l = { order: [], cells: {}, sizes: {}, hidden: {} };
      DEFAULTS[kind].forEach(([id, size, page, col, row]) => {
        l.order.push(id);
        l.sizes[id] = size;
        l.cells[id] = { page, col, row };
      });
      return l;
    }

    // Widgets in placement order, ready for place(). `widgets` is a list of
    // { id, sizes, on }. Widgets the layout has not seen yet go last, with no cell.
    function resolve(layout, widgets) {
      const known = {};
      widgets.forEach((w) => { known[w.id] = w; });
      const ids = [];
      layout.order.forEach((id) => { if (known[id] && ids.indexOf(id) < 0) ids.push(id); });
      widgets.forEach((w) => { if (ids.indexOf(w.id) < 0) ids.push(w.id); });
      return ids.map((id) => {
        const w = known[id];
        let size = layout.sizes[id];
        if (w.sizes.indexOf(size) < 0) size = w.sizes[0];
        return { id, size, cell: layout.cells[id] || null,
                 hidden: id in layout.hidden ? !!layout.hidden[id] : w.on === false };
      });
    }

    // The placement rule. Items go in order, each at its saved cell if the
    // whole footprint is on the grid and free, otherwise at the first free spot
    // reading left to right, top to bottom, page by page. Hidden items take
    // nothing and nobody moves into their cells. Returns
    //   placed:   [{ id, size, page, col, row }]
    //   pages:    how many pages are used (at least 1; empty ones are dropped)
    //   overflow: ids that found no room (only when the grid has one page)
    function place(items, grid) {
      const taken = [];                       // per page: "col,row" -> true
      const placed = [];
      const overflow = [];
      const free = (page, col, row, w, h) => {
        if (col < 0 || row < 0 || col + w > grid.cols || row + h > grid.rows) return false;
        const t = taken[page] || {};
        for (let c = col; c < col + w; c++) for (let r = row; r < row + h; r++) if (t[c + "," + r]) return false;
        return true;
      };
      items.forEach((it) => {
        if (it.hidden) return;
        const size = SIZES[it.size] ? it.size : "s";
        const [w, h] = SIZES[size];
        let at = null;
        const s = it.cell;
        if (s && Number.isInteger(s.page) && Number.isInteger(s.col) && Number.isInteger(s.row) &&
            s.page >= 0 && s.page < grid.pages && free(s.page, s.col, s.row, w, h)) at = s;
        for (let page = 0; !at && page < grid.pages; page++) {
          for (let row = 0; !at && row < grid.rows; row++) {
            for (let col = 0; !at && col < grid.cols; col++) {
              if (free(page, col, row, w, h)) at = { page, col, row };
            }
          }
        }
        if (!at) { overflow.push(it.id); return; }
        const t = taken[at.page] || (taken[at.page] = {});
        for (let c = at.col; c < at.col + w; c++) for (let r = at.row; r < at.row + h; r++) t[c + "," + r] = true;
        placed.push({ id: it.id, size, page: at.page, col: at.col, row: at.row });
      });
      // a page nobody sits on is dropped, so the pages that remain stay in order
      const used = [];
      placed.forEach((p) => { if (used.indexOf(p.page) < 0) used.push(p.page); });
      used.sort((a, b) => a - b);
      placed.forEach((p) => { p.page = used.indexOf(p.page); });
      return { placed, pages: Math.max(1, used.length), overflow };
    }

    // What came back from storage, made safe: anything odd is dropped.
    function sanitize(raw) {
      if (!raw || typeof raw !== "object" || !Array.isArray(raw.order)) return null;
      const l = { order: [], cells: {}, sizes: {}, hidden: {} };
      raw.order.forEach((id) => { if (typeof id === "string" && l.order.indexOf(id) < 0) l.order.push(id); });
      const obj = (o) => (o && typeof o === "object" ? o : {});
      Object.keys(obj(raw.cells)).forEach((id) => {
        const c = raw.cells[id];
        if (c && Number.isInteger(c.page) && Number.isInteger(c.col) && Number.isInteger(c.row)) {
          l.cells[id] = { page: c.page, col: c.col, row: c.row };
        }
      });
      Object.keys(obj(raw.sizes)).forEach((id) => { if (SIZES[raw.sizes[id]]) l.sizes[id] = raw.sizes[id]; });
      Object.keys(obj(raw.hidden)).forEach((id) => { if (typeof raw.hidden[id] === "boolean") l.hidden[id] = raw.hidden[id]; });
      return l;
    }

    // Layouts are kept on this device, one per kind of screen.
    function store() { try { return typeof localStorage !== "undefined" ? localStorage : null; } catch (e) { return null; } }
    function saved(storage) {
      try { return JSON.parse((storage || store()).getItem(KEY)) || {}; } catch (e) { return {}; }
    }
    function load(kind, storage) { return sanitize(saved(storage)[kind]) || defaultLayout(kind); }
    function save(kind, layout, storage) {
      const s = storage || store();
      if (!s) return;
      const all = saved(s);
      all[kind] = layout;
      try { s.setItem(KEY, JSON.stringify(all)); } catch (e) {}
    }
    function reset(kind, storage) {
      const s = storage || store();
      if (!s) return;
      const all = saved(s);
      delete all[kind];
      try { s.setItem(KEY, JSON.stringify(all)); } catch (e) {}
    }

    function page(kind, storage, count) {
      let n = 0;
      try {
        const all = JSON.parse((storage || store()).getItem(PAGE_KEY)) || {};
        n = Number.isInteger(all[kind]) ? all[kind] : 0;
      } catch (e) {}
      const total = Number.isInteger(count) && count > 0 ? count : 1;
      return Math.max(0, Math.min(n, total - 1));
    }
    function savePage(kind, index, storage) {
      const s = storage || store();
      if (!s || !Number.isInteger(index) || index < 0) return;
      let all = {};
      try { all = JSON.parse(s.getItem(PAGE_KEY)) || {}; } catch (e) {}
      all[kind] = index;
      try { s.setItem(PAGE_KEY, JSON.stringify(all)); } catch (e) {}
    }

    function gesturePage(index, dx, dy, count, threshold) {
      const current = Math.max(0, Math.min(index, count - 1));
      if (Math.abs(dx) < threshold || Math.abs(dx) < Math.abs(dy)) return current;
      return Math.max(0, Math.min(current + (dx < 0 ? 1 : -1), count - 1));
    }

    const api = { SIZES, GRIDS, DEFAULTS, kindFor, defaultLayout, resolve, place, sanitize, load, save, reset, page, savePage, gesturePage };
    if (typeof module !== "undefined") module.exports = api;
    if (typeof Terrarium !== "undefined") Terrarium.grid = api;
  })();
