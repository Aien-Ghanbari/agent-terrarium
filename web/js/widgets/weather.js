  // ---------- widget: Weather (s, m) ----------
  // Place, temperature, condition, high and low, and when rain comes. Medium adds
  // the next hours. Data: state.weather, from sources/weather.py.
  (() => {
    const NS = "http://www.w3.org/2000/svg";
    const CLOUD = "M7 18h10a4 4 0 0 0 .6-7.96A5.5 5.5 0 0 0 7 9.5 4.25 4.25 0 0 0 7 18z";
    const SMALL_CLOUD = "M8 19h9a3.5 3.5 0 0 0 .5-6.96A5 5 0 0 0 8 11.5 3.75 3.75 0 0 0 8 19z";
    const SUN = "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4";
    const MOON = "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z";
    const ICONS = {
      clear: [SUN], night: [MOON], cloudy: [CLOUD],
      partly: ["M8.5 5.5v1.2M3.7 7.7l.9.9M2.5 12.5h1.2M13.3 7.7l-.9.9M8.5 9.5a3 3 0 0 0-2.7 4.3", SMALL_CLOUD],
      fog: ["M7 15h10a4 4 0 0 0 .6-7.96A5.5 5.5 0 0 0 7 6.5 4.25 4.25 0 0 0 7 15z", "M5 18h14M8 21h8"],
      drizzle: [CLOUD, "M9 20.5l.4 1M14 20.5l.4 1"],
      rain: [CLOUD, "M8.5 20l-.8 2M12.5 20l-.8 2M16.5 20l-.8 2"],
      snow: [CLOUD, "M8.5 20.5v.01M12 21.5v.01M15.5 20.5v.01M10 22v.01M14 22v.01"],
      storm: [CLOUD, "M12.5 15l-2 3.5h3l-2 3.5"],
    };

    // WMO code -> the words and the icon
    function describe(code, day) {
      const c = Number(code);
      const clear = day === 0 ? "night" : "clear";
      if (c === 0) return { text: day === 0 ? "Clear night" : "Sunny", icon: clear };
      if (c === 1) return { text: "Mostly clear", icon: day === 0 ? "night" : "partly" };
      if (c === 2) return { text: "Partly cloudy", icon: "partly" };
      if (c === 3) return { text: "Cloudy", icon: "cloudy" };
      if (c === 45 || c === 48) return { text: "Fog", icon: "fog" };
      if (c >= 51 && c <= 57) return { text: "Drizzle", icon: "drizzle" };
      if (c >= 61 && c <= 65) return { text: c === 61 ? "Light rain" : c === 65 ? "Heavy rain" : "Rain", icon: "rain" };
      if (c === 66 || c === 67) return { text: "Freezing rain", icon: "rain" };
      if (c >= 71 && c <= 77) return { text: "Snow", icon: "snow" };
      if (c >= 80 && c <= 82) return { text: "Showers", icon: "rain" };
      if (c === 85 || c === 86) return { text: "Snow showers", icon: "snow" };
      if (c >= 95) return { text: "Thunderstorm", icon: "storm" };
      return { text: "Cloudy", icon: "cloudy" };
    }

    function icon(name, size) {
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("width", size);
      svg.setAttribute("height", size);
      svg.setAttribute("fill", "none");
      svg.setAttribute("stroke", "currentColor");
      svg.setAttribute("stroke-width", "1.6");
      svg.setAttribute("stroke-linecap", "round");
      svg.setAttribute("stroke-linejoin", "round");
      svg.setAttribute("aria-hidden", "true");
      (ICONS[name] || ICONS.cloudy).forEach((d) => {
        const p = document.createElementNS(NS, "path");
        p.setAttribute("d", d);
        svg.appendChild(p);
      });
      return svg;
    }
    function setIcon(holder, name, size) {
      if (holder.dataset.icon === name + size) return;
      holder.dataset.icon = name + size;
      holder.textContent = "";
      holder.appendChild(icon(name, size));
    }

    function div(cls, parent) {
      const d = document.createElement("div");
      d.className = cls;
      if (parent) parent.appendChild(d);
      return d;
    }
    const deg = (n) => (typeof n === "number" ? Math.round(n) + "°" : "–");

    function build(el, size) {
      const root = div("wx", el);
      const main = div("wx-main", root);
      const ref = { root, main };
      ref.lab = div("lab", main);
      const row = div("wx-row", main);
      ref.temp = div("wx-temp", row);
      ref.icon = div("wx-icon", row);
      ref.cond = div("wx-cond", main);
      ref.hl = div("wx-hl", main);
      ref.note = div("wx-note", main);
      if (size === "m") {
        ref.hours = div("wx-hours", root);
        ref.hr = [];
        for (let i = 0; i < 6; i++) {
          const h = div("wx-hr", ref.hours);
          ref.hr.push({ box: h, time: div("wx-hr-t", h), icon: div("wx-hr-i", h), temp: div("wx-hr-d", h) });
        }
      }
      return ref;
    }

    // the one line at the bottom, and its tone
    function noteFor(w, today) {
      const old = typeof lostMac === "function" && lostMac();
      if (old && w.t) {
        const d = new Date(w.t * 1000);
        const hh = String(d.getHours()).padStart(2, "0"), mm = String(d.getMinutes()).padStart(2, "0");
        return { text: "as of " + hh + ":" + mm, tone: "old" };
      }
      if (today.rain_from) return { text: "Rain from " + today.rain_from, tone: "rain" };
      if (w.day === 0 && today.sunrise) return { text: "Sunrise " + today.sunrise, tone: "" };
      if (today.sunset) return { text: "Sunset " + today.sunset, tone: "" };
      return { text: "", tone: "" };
    }

    Terrarium.widget({
      id: "weather",
      name: "Weather",
      sizes: ["s", "m"],
      needs: "weather",
      render(el, w, size) {
        let ref = el._wx;
        if (!ref || ref.size !== size || !el.contains(ref.root)) {
          el.textContent = "";
          ref = build(el, size);
          ref.size = size;
          el._wx = ref;
        }
        const today = w.today || {};
        const now = describe(w.code, w.day);
        ref.lab.textContent = w.place || "Weather";
        ref.temp.textContent = deg(w.temp);
        setIcon(ref.icon, now.icon, size === "m" ? 40 : 34);
        ref.cond.textContent = now.text;
        const hl = typeof today.high === "number" && typeof today.low === "number"
          ? "H " + deg(today.high) + " · L " + deg(today.low) : "";
        ref.hl.textContent = hl;
        const note = noteFor(w, today);
        ref.note.textContent = note.text;
        ref.note.className = "wx-note" + (note.tone ? " " + note.tone : "");
        if (ref.hr) {
          const hours = Array.isArray(w.hours) ? w.hours : [];
          ref.hr.forEach((slot, i) => {
            const h = hours[i];
            slot.box.style.display = h ? "" : "none";
            if (!h) return;
            slot.time.textContent = h.h || "";
            setIcon(slot.icon, describe(h.code, 1).icon, 22);
            slot.temp.textContent = deg(h.temp);
          });
        }
      },
    });
  })();
