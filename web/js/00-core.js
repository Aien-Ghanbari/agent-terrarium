  // ---------- widgets: the registry and the render loop ----------
  // Every widget registers itself with Terrarium.widget({...}); the contract is
  // in docs/v2/WIDGETS.md. grid.js decides where each tile sits.
  const Terrarium = (() => {
    const registry = [];      // widget definitions, in the order they registered
    const tiles = {};         // id -> the tile element, built once and kept
    const failed = {};        // ids whose render threw, so the console hears it once
    let state = null;         // the last thing the Mac sent (null before the first)
    let onHome = true;        // the widgets show on the home view only
    let queued = false;
    let pageIndex = 0;        // the page showing on a narrow screen

    // widget({ id, name, sizes, on, needs, render(el, data, size) })
    function widget(def) {
      const sizes = (def.sizes || []).filter((s) => s === "s" || s === "m" || s === "l");
      if (!def.id || !def.name || !sizes.length || typeof def.render !== "function") {
        console.error("widget needs id, name, sizes and render", def && def.id);
        return;
      }
      const w = { id: String(def.id), name: String(def.name), sizes, on: def.on !== false,
                  needs: def.needs || null, render: def.render };
      const i = registry.findIndex((x) => x.id === w.id);
      if (i >= 0) registry[i] = w; else registry.push(w);
      schedule();
    }

    // What a widget reads: data[needs] (a dotted path such as "widgets.battery"
    // works too), or everything when needs is left out.
    function dataFor(w) {
      if (!w.needs) return state;
      let d = state;
      for (const k of w.needs.split(".")) d = d == null ? d : d[k];
      return d == null ? null : d;
    }
    // A widget whose data is missing is left out of the grid.
    function available(w) { return !w.needs || dataFor(w) != null; }

    function update(data, home) {
      state = data;
      onHome = home !== false;
      draw();
    }
    function schedule() {
      if (queued) return;
      queued = true;
      Promise.resolve().then(() => { queued = false; draw(); });
    }

    function tileFor(w) {
      let el = tiles[w.id];
      if (!el) {
        el = document.createElement("section");
        el.className = "tile";
        el.dataset.id = w.id;
        tiles[w.id] = el;
      }
      return el;
    }

    function draw() {
      const root = document.getElementById("widgets");
      const grid = api.grid;
      if (!root || !grid) return;
      root.style.display = onHome ? "" : "none";
      if (!onHome) return;
      const kind = grid.kindFor(innerWidth);
      const shown = registry.filter(available);
      const items = grid.resolve(grid.load(kind), shown);
      const g = grid.GRIDS[kind];
      const out = grid.place(items, g);

      root.className = kind;
      let track = root.firstChild;
      if (!track) { track = document.createElement("div"); track.className = "wtrack"; root.appendChild(track); }
      while (track.children.length < out.pages) {
        const p = document.createElement("div");
        p.className = "wpage";
        track.appendChild(p);
      }
      while (track.children.length > out.pages) track.lastChild.remove();
      pageIndex = Math.max(0, Math.min(pageIndex, out.pages - 1));
      track.style.transform = pageIndex ? "translateX(-" + pageIndex * 100 + "%)" : "";

      const keep = {};
      out.placed.forEach((p) => {
        const w = registry.find((x) => x.id === p.id);
        const el = tileFor(w);
        keep[w.id] = true;
        const [cw, ch] = grid.SIZES[p.size];
        el.style.gridColumn = p.col + 1 + " / span " + cw;
        el.style.gridRow = p.row + 1 + " / span " + ch;
        const page = track.children[p.page];
        if (el.parentNode !== page) page.appendChild(el);
        if (el.dataset.size !== p.size) {       // a new size starts from an empty tile
          el.textContent = "";
          el.dataset.size = p.size;
          el.className = "tile " + p.size;
        }
        try {
          w.render(el, dataFor(w), p.size);
          failed[w.id] = false;
        } catch (e) {
          if (!failed[w.id]) console.error("widget " + w.id + " failed", e);
          failed[w.id] = true;
        }
      });
      Object.keys(tiles).forEach((id) => {
        if (keep[id]) return;
        tiles[id].remove();
        delete tiles[id];
      });
    }

    // Another page on a narrow screen (swiping comes in a later task).
    function go(i) { pageIndex = i; draw(); }

    // A render function that draws a tile with the widget's name and size, for
    // widgets whose real tile is not written yet.
    function placeholder(name) {
      return (el, data, size) => {
        if (!el.firstChild) {
          const lab = document.createElement("div");
          lab.className = "lab";
          lab.textContent = name;
          const big = document.createElement("div");
          big.className = "ph";
          el.append(lab, big);
        }
        const [c, r] = api.grid.SIZES[size];
        el.lastChild.textContent = size + "  " + c + " x " + r;
      };
    }

    addEventListener("resize", schedule);
    const api = { widget, update, go, placeholder, widgets: () => registry.slice(), grid: null };
    return api;
  })();
