  // ---------- your own widgets: four fixed, data-only templates ----------
  (function () {
    const TONES = ["green", "amber", "red", "blue", "purple", "grey"];
    const SVG = "http://www.w3.org/2000/svg";
    const registered = {};

    function text(value) { return typeof value === "string" ? value : ""; }
    function tone(value) { return TONES.indexOf(value) >= 0 ? value : ""; }

    function prepare(template, data, size) {
      if (!data || typeof data !== "object" || Array.isArray(data)) return null;
      if (template === "stat" && (typeof data.value === "string" || (typeof data.value === "number" && isFinite(data.value)))
          && typeof data.label === "string") {
        return { label: data.label, value: String(data.value), unit: text(data.unit),
          sub: text(data.sub), tone: tone(data.tone) };
      }
      if (template === "gauge" && typeof data.value === "number" && isFinite(data.value)
          && data.value >= 0 && data.value <= 100 && typeof data.label === "string") {
        return { label: data.label, value: data.value, text: text(data.text) || String(data.value),
          sub: text(data.sub), tone: tone(data.tone) };
      }
      if (template === "list" && typeof data.label === "string" && Array.isArray(data.items)
          && data.items.length <= 8 && data.items.every((item) => item && typeof item === "object"
            && !Array.isArray(item) && typeof item.title === "string")) {
        const count = size === "s" ? 2 : size === "m" ? 4 : 8;
        return { label: data.label, items: data.items.slice(0, count).map((item) => ({
          title: item.title, sub: text(item.sub), right: text(item.right), tone: tone(item.tone),
        })), footer: text(data.footer) };
      }
      if (template === "text" && typeof data.label === "string" && typeof data.title === "string"
          && Array.isArray(data.lines) && data.lines.length > 0 && data.lines.length <= 6
          && data.lines.every((line) => typeof line === "string")) {
        return { label: data.label, title: data.title, lines: data.lines.slice(0, 6) };
      }
      return null;
    }

    function div(className, parent) {
      const el = document.createElement("div");
      el.className = className;
      if (parent) parent.appendChild(el);
      return el;
    }

    function svg(tag, attrs, parent) {
      const el = document.createElementNS(SVG, tag);
      Object.keys(attrs).forEach((key) => el.setAttribute(key, attrs[key]));
      parent.appendChild(el);
      return el;
    }

    function build(el, template, size) {
      el.textContent = "";
      const ref = { template, size, label: div("lab", el) };
      if (template === "stat") {
        const line = div("own-stat", el);
        ref.value = div("own-value", line);
        ref.unit = div("own-unit", line);
        ref.sub = div("own-sub", el);
      } else if (template === "gauge") {
        const box = div("own-gauge", el);
        const drawing = svg("svg", { viewBox: "0 0 100 100", "aria-hidden": "true" }, box);
        const arc = "M21.7 78.3 A40 40 0 1 1 78.3 78.3";
        svg("path", { d: arc, class: "own-back" }, drawing);
        ref.arc = svg("path", { d: arc, class: "own-arc", pathLength: 100 }, drawing);
        ref.value = svg("text", { x: 50, y: 58, "text-anchor": "middle", class: "own-gauge-value" }, drawing);
        ref.sub = div("own-sub", el);
      } else if (template === "list") {
        ref.rows = [];
        const count = size === "s" ? 2 : size === "m" ? 4 : 8;
        for (let i = 0; i < count; i++) {
          const row = div("own-row", el);
          ref.rows.push({ root: row, title: div("own-row-title", row),
            sub: div("own-row-sub", row), right: div("own-row-right", row) });
        }
        ref.footer = div("own-footer", el);
      } else {
        ref.title = div("own-title", el);
        ref.lines = [];
        for (let i = 0; i < 6; i++) ref.lines.push(div("own-line", el));
      }
      return ref;
    }

    function setTone(el, value) {
      if (value) el.dataset.tone = value;
      else delete el.dataset.tone;
    }

    function draw(el, entry, size) {
      const template = entry && entry.template;
      const data = prepare(template, entry && entry.data, size);
      let ref = el._ownWidget;
      if (!ref || ref.template !== template || ref.size !== size || !el.contains(ref.label)) {
        ref = build(el, template, size);
        el._ownWidget = ref;
      }
      ref.label.textContent = text(entry && entry.name) || "Widget";
      if (!data) {
        let empty = ref.empty;
        if (!empty) ref.empty = empty = div("own-empty", el);
        empty.textContent = "No data";
        empty.hidden = false;
        Array.from(el.children).forEach((child) => { if (child !== ref.label && child !== empty) child.hidden = true; });
        return;
      }
      if (ref.empty) ref.empty.hidden = true;
      Array.from(el.children).forEach((child) => { if (child !== ref.label && child !== ref.empty) child.hidden = false; });
      if (template === "stat") {
        ref.value.textContent = data.value;
        ref.unit.textContent = data.unit;
        ref.sub.textContent = data.sub;
        setTone(ref.value, data.tone);
      } else if (template === "gauge") {
        ref.value.textContent = data.text;
        ref.arc.setAttribute("stroke-dasharray", Math.max(0.5, data.value) + " 100");
        setTone(ref.arc, data.tone);
        ref.sub.textContent = data.sub;
      } else if (template === "list") {
        ref.rows.forEach((row, i) => {
          const item = data.items[i];
          row.root.hidden = !item;
          if (!item) return;
          row.title.textContent = item.title;
          row.sub.textContent = item.sub;
          row.sub.hidden = !item.sub;
          row.right.textContent = item.right;
          row.right.hidden = !item.right;
          setTone(row.right, item.tone);
        });
        ref.footer.textContent = data.footer;
        ref.footer.hidden = !data.footer;
      } else {
        ref.title.textContent = data.title;
        ref.lines.forEach((line, i) => {
          line.textContent = data.lines[i] || "";
          line.hidden = i >= data.lines.length;
        });
      }
    }

    function sync(widgets) {
      if (typeof Terrarium === "undefined" || !widgets || typeof widgets !== "object") return;
      Object.keys(widgets).forEach((id) => {
        const entry = widgets[id];
        if (!/^[a-z0-9][a-z0-9_-]{0,39}$/.test(id) || !entry || typeof entry.name !== "string"
            || !["stat", "gauge", "list", "text"].includes(entry.template)
            || !Array.isArray(entry.sizes)) return;
        const signature = JSON.stringify([entry.name, entry.template, entry.sizes]);
        if (registered[id] === signature) return;
        registered[id] = signature;
        Terrarium.widget({
          id: "own-" + id, name: entry.name, sizes: entry.sizes, needs: "widgets." + id,
          render(el, value, size) { draw(el, value, size); },
        });
      });
    }

    const api = { prepare, sync, draw };
    if (typeof module !== "undefined") module.exports = api;
    if (typeof Terrarium !== "undefined") Terrarium.templates = api;
  })();
