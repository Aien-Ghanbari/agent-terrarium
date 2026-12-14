  // ---------- the Now playing widget: Music or Spotify on the Mac (m) ----------
  // The pure part touches no page, so Node can test it: tests/nowplaying.test.js
  // loads this file. Track and artist come from Music/Spotify: textContent only.
  const NowPlayingMath = (function () {
    const pad = (n) => String(n).padStart(2, "0");

    function asOf(t) {
      const d = new Date(t * 1000);
      return "as of " + pad(d.getHours()) + ":" + pad(d.getMinutes());
    }

    function viewModel(np, old) {
      const stale = !!(old && np && np.t);
      if (!np || !np.track) {
        return {
          empty: true,
          active: false,
          track: "Nothing playing",
          artist: "",
          foot: stale ? asOf(np.t) : "Music & Spotify",
          stale,
        };
      }
      const active = !!(np.playing || np.state === "playing");
      const status = active ? "Playing" : "Paused";
      const parts = [np.app ? String(np.app) : "", status].filter(Boolean);
      return {
        empty: false,
        active,
        track: String(np.track),
        artist: np.artist ? String(np.artist) : "",
        foot: stale ? asOf(np.t) : parts.join(" · "),
        stale,
      };
    }

    const api = { viewModel };
    if (typeof module !== "undefined") module.exports = api;
    return api;
  })();

  if (typeof Terrarium !== "undefined") {
    const SVGNS = "http://www.w3.org/2000/svg";
    function noteIcon() {
      const svg = document.createElementNS(SVGNS, "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("width", "24");
      svg.setAttribute("height", "24");
      svg.setAttribute("fill", "none");
      svg.setAttribute("stroke", "currentColor");
      svg.setAttribute("stroke-width", "1.8");
      svg.setAttribute("stroke-linecap", "round");
      svg.setAttribute("stroke-linejoin", "round");
      svg.setAttribute("aria-hidden", "true");
      const p = document.createElementNS(SVGNS, "path");
      p.setAttribute("d", "M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm12-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0z");
      svg.appendChild(p);
      return svg;
    }

    Terrarium.widget({
      id: "nowplaying",
      name: "Now playing",
      sizes: ["m"],
      on: false,
      needs: "nowplaying",
      render(el, np) {
        let ref = el._np;
        if (!ref || !el.contains(ref.root)) {
          el.textContent = "";
          el.classList.add("w-nowplaying");
          const lab = document.createElement("div");
          lab.className = "lab";
          lab.textContent = "Now playing";
          const body = document.createElement("div");
          body.className = "np-body";
          const art = document.createElement("div");
          art.className = "np-art";
          art.appendChild(noteIcon());
          const info = document.createElement("div");
          info.className = "np-info";
          const track = document.createElement("div");
          track.className = "np-track";
          const artist = document.createElement("div");
          artist.className = "np-artist";
          info.append(track, artist);
          body.append(art, info);
          const foot = document.createElement("div");
          foot.className = "np-foot";
          el.append(lab, body, foot);
          ref = el._np = { root: body, track, artist, foot };
        }
        const old = typeof lostMac === "function" && lostMac();
        const vm = NowPlayingMath.viewModel(np, old);
        el.classList.toggle("active", vm.active);
        el.classList.toggle("empty", vm.empty);
        el.classList.toggle("old", vm.stale);
        ref.track.textContent = vm.track;
        ref.artist.textContent = vm.artist;
        ref.artist.hidden = !vm.artist;
        ref.foot.textContent = vm.foot;
      },
    });
  }
