  // ---------- edit mode for the widget grid ----------
  const EditMode = (function () {
    let active = false;
    let pointer = null;
    let timer = null;
    let toolbar = null;
    let addList = null;

    function gridRoot() { return document.getElementById("widgets"); }
    function kind() { return Terrarium.grid.kindFor(innerWidth); }
    function definitions() { return Terrarium.widgets(); }

    function persist(layout) {
      const k = kind();
      Terrarium.grid.save(k, layout);
      Terrarium.update(typeof data === "undefined" ? null : data, typeof page === "undefined" || page === "home");
      if (window.SettingsPage) window.SettingsPage.refresh();
    }

    function stop() {
      active = false;
      const root = gridRoot();
      if (root) root.classList.remove("editing");
      if (toolbar) toolbar.remove();
      toolbar = null;
      addList = null;
      document.querySelectorAll(".tile-edit-tools").forEach((el) => el.remove());
      document.querySelectorAll(".tile").forEach((el) => {
        el.classList.remove("wiggle", "tile-dragging");
        el.style.transform = "";
      });
    }

    function start() {
      if (typeof page !== "undefined" && page !== "home") showPage("home");
      if (typeof touch !== "undefined" && touch) {
        clearTimeout(touch.timer);
        touch = null;
      }
      const root = gridRoot();
      if (!root) return;
      active = true;
      root.classList.add("editing");
      makeToolbar();
      root.querySelectorAll(".tile").forEach(decorate);
    }

    function makeToolbar() {
      if (toolbar) toolbar.remove();
      toolbar = document.createElement("div");
      toolbar.className = "edit-toolbar";
      const add = document.createElement("button");
      add.type = "button";
      add.textContent = "Add widget";
      add.addEventListener("click", () => {
        if (!addList) {
          addList = document.createElement("div");
          addList.className = "edit-add-list";
          addList.hidden = true;
          toolbar.appendChild(addList);
        }
        addList.hidden = !addList.hidden;
        drawAddList();
      });
      const done = document.createElement("button");
      done.type = "button";
      done.textContent = "Done";
      done.addEventListener("click", stop);
      toolbar.append(add, done);
      gridRoot().appendChild(toolbar);
    }

    function available(w, latest) {
      if (!w.needs || !latest) return true;
      return w.needs.split(".").reduce((o, key) => o == null ? o : o[key], latest) != null;
    }

    function drawAddList() {
      if (!addList) return;
      addList.textContent = "";
      const k = kind(), layout = Terrarium.grid.load(k);
      const defs = definitions();
      const shownIds = new Set(Array.from(gridRoot().querySelectorAll(".tile")).map((el) => el.dataset.id));
      defs.forEach((w) => {
        const hidden = Object.prototype.hasOwnProperty.call(layout.hidden, w.id) ? layout.hidden[w.id] : !w.on;
        const onGrid = shownIds.has(w.id);
        if (!hidden && onGrid) return;
        const hasData = available(w, typeof data === "undefined" ? null : data);
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = w.name + (!hasData ? " · no data yet" : (!hidden && !onGrid ? " · tap to fit or make room" : ""));
        button.addEventListener("click", () => {
          const grid = Terrarium.grid.GRIDS[kind()];
          let next = Terrarium.grid.add(Terrarium.grid.load(kind()), w.id, defs, grid);
          const placed = Terrarium.grid.place(Terrarium.grid.resolve(next, defs.filter((d) => available(d, typeof data === "undefined" ? null : data))), grid).placed;
          if (!placed.some((p) => p.id === w.id)) {
            for (const sz of w.sizes) {
              const tried = Terrarium.grid.resize(next, w.id, sz, defs, grid);
              const out = Terrarium.grid.place(Terrarium.grid.resolve(tried, defs.filter((d) => available(d, typeof data === "undefined" ? null : data))), grid).placed;
              if (out.some((p) => p.id === w.id)) { next = tried; break; }
            }
          }
          persist(next);
          drawAddList();
        });
        addList.appendChild(button);
      });
      if (!addList.children.length) {
        const empty = document.createElement("p");
        empty.textContent = "All widgets are already shown.";
        addList.appendChild(empty);
      }
    }

    function decorate(tile) {
      if (!active || tile.querySelector(".tile-edit-tools")) return;
      tile.classList.add("wiggle");
      const tools = document.createElement("div");
      tools.className = "tile-edit-tools";
      const def = definitions().find((w) => w.id === tile.dataset.id);
      const hide = document.createElement("button");
      hide.type = "button";
      hide.className = "tile-hide";
      hide.textContent = "−";
      hide.setAttribute("aria-label", "Hide " + (def || {}).name);
      hide.addEventListener("click", (event) => {
        event.stopPropagation();
        const k = kind(), defs = definitions();
        persist(Terrarium.grid.hide(Terrarium.grid.load(k), tile.dataset.id, true, defs, Terrarium.grid.GRIDS[k]));
      });
      tools.appendChild(hide);
      if (!def || def.sizes.length > 1) {
        const resize = document.createElement("button");
        resize.type = "button";
        resize.className = "tile-size";
        resize.textContent = "Size";
        resize.setAttribute("aria-label", "Change size");
        resize.addEventListener("click", (event) => {
          event.stopPropagation();
          const k = kind(), defs = definitions(), w = defs.find((x) => x.id === tile.dataset.id);
          if (!w || w.sizes.length < 2) return;
          const current = Terrarium.grid.load(k).sizes[w.id] || w.sizes[0];
          const i = w.sizes.indexOf(current);
          persist(Terrarium.grid.resize(Terrarium.grid.load(k), w.id, w.sizes[(i + 1) % w.sizes.length],
            defs, Terrarium.grid.GRIDS[k]));
        });
        tools.appendChild(resize);
      }
      tile.appendChild(tools);
    }

    function cellAt(event, tile, offset) {
      const pageEl = tile.parentElement;
      const root = gridRoot();
      const pages = Array.from(root.querySelectorAll(".wpage"));
      const grid = Terrarium.grid.GRIDS[kind()];
      const pageIndex = Math.max(0, pages.indexOf(pageEl));
      const style = getComputedStyle(pageEl);
      const gapX = parseFloat(style.columnGap) || 0, gapY = parseFloat(style.rowGap) || 0;
      // the cells are squares centred in the page: measure the tracks themselves
      const width = parseFloat(style.gridTemplateColumns) || (pageEl.clientWidth - gapX * (grid.cols - 1)) / grid.cols;
      const height = parseFloat(style.gridTemplateRows) || (pageEl.clientHeight - gapY * (grid.rows - 1)) / grid.rows;
      const left = (pageEl.clientWidth - width * grid.cols - gapX * (grid.cols - 1)) / 2;
      const top = (pageEl.clientHeight - height * grid.rows - gapY * (grid.rows - 1)) / 2;
      const rect = pageEl.getBoundingClientRect();
      const x = event.clientX - rect.left - left - offset.x;
      const y = event.clientY - rect.top - top - offset.y;
      return {
        page: pageIndex,
        // the cell nearest the tile's top-left corner
        col: Math.round(x / (width + gapX)),
        row: Math.round(y / (height + gapY)),
      };
    }

    function pointerDown(event) {
      if (event.button !== undefined && event.button !== 0) return false;
      const tile = event.target.closest && event.target.closest(".tile");
      if (!tile || event.target.closest(".tile-edit-tools")) return false;
      clearTimeout(timer);
      const rect = tile.getBoundingClientRect();
      pointer = { tile, id: event.pointerId, x: event.clientX, y: event.clientY,
                  offset: { x: event.clientX - rect.left, y: event.clientY - rect.top },
                  dx: 0, dy: 0, held: false, dragging: false };
      if (!active) {
        timer = setTimeout(() => {
          if (!pointer) return;
          pointer.held = true;
          start();
        }, 500);
      }
      return false;
    }

    function pointerMove(event) {
      if (!pointer || (pointer.id !== undefined && pointer.id !== event.pointerId)) return;
      pointer.dx = event.clientX - pointer.x;
      pointer.dy = event.clientY - pointer.y;
      if (!active && Math.hypot(pointer.dx, pointer.dy) > 10) {
        clearTimeout(timer);
        pointer = null;
        return;
      }
      if (!active) return;
      if (Math.hypot(pointer.dx, pointer.dy) > 8) {
        pointer.dragging = true;
        pointer.tile.classList.add("tile-dragging");
        pointer.tile.style.transform = "translate(" + pointer.dx + "px," + pointer.dy + "px)";
      }
      if (pointer.dragging) event.preventDefault();
    }

    function pointerUp(event) {
      if (!pointer || (pointer.id !== undefined && pointer.id !== event.pointerId)) return false;
      clearTimeout(timer);
      const current = pointer;
      pointer = null;
      if (!active) return false;
      if (current.dragging) {
        const target = cellAt(event, current.tile, current.offset);
        const k = kind(), defs = definitions();
        let nextPage = null;
        if (k === "narrow") {
          const currentPage = Number(document.querySelector('#widget-dots [aria-current="page"]')?.dataset.page) || 0;
          const pageWidth = current.tile.parentElement.clientWidth;
          if (Math.abs(current.dx) > pageWidth * .2 && Math.abs(current.dx) > Math.abs(current.dy)) {
            nextPage = Math.max(0, currentPage + (current.dx < 0 ? 1 : -1));
            target.page = nextPage;
          }
        }
        current.tile.style.transform = "";
        current.tile.classList.remove("tile-dragging");
        if (nextPage !== null) {
          Terrarium.tileDragHook(current.tile.dataset.id, nextPage);
          Terrarium.go(nextPage);
        } else {
          persist(Terrarium.grid.move(Terrarium.grid.load(k), current.tile.dataset.id, target, defs, Terrarium.grid.GRIDS[k]));
        }
      }
      event.preventDefault();
      event.stopPropagation();
      return current.dragging || current.held;
    }

    function pageChanged(id, targetPage, fromPage) {
      if (!active) return;
      const k = kind(), defs = definitions(), layout = Terrarium.grid.load(k);
      if (k !== "narrow" || !layout.order.includes(id)) return;
      const at = layout.cells[id] || { page: fromPage, col: 0, row: 0 };
      const cell = { page: Math.max(0, at.page + targetPage - fromPage), col: at.col, row: at.row };
      persist(Terrarium.grid.move(layout, id, cell, defs, Terrarium.grid.GRIDS[k]));
    }

    const root = document.getElementById("widgets");
    if (root) {
      root.addEventListener("pointerdown", pointerDown);
      root.addEventListener("pointermove", pointerMove);
    }

    return { get active() { return active; }, start, stop, decorate, pointerDown, pointerUp, pageChanged };
  })();
  window.EditMode = EditMode;
