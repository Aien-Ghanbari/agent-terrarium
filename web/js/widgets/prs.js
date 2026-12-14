  // ---------- the Pull requests widget: your open pull requests on GitHub (m, l) ----------
  // The pure part touches no page, so Node can test it: tests/prs.test.js loads
  // this file. data.prs is { items: [{ repo, number, title, checks, failed, updated }], t }
  // from sources/prs.py. Names and titles come from GitHub: textContent only, never links.
  const PrsMath = (function () {
    const pad = n => String(n).padStart(2, "0");
    // the word on the right and its tone for one pull request
    function status(p) {
      if (p.checks === "failed") return { text: (p.failed > 1 ? p.failed : 1) + " failed", tone: "red" };
      if (p.checks === "running") return { text: "running", tone: "amber" };
      if (p.checks === "pass") return { text: "checks pass", tone: "green" };
      return { text: "no checks", tone: "grey" };
    }
    // most recently updated first, as many as fit
    function rows(items, size) {
      const list = (Array.isArray(items) ? items : []).slice();
      list.sort((a, b) => String(b.updated || "").localeCompare(String(a.updated || "")));
      return list.slice(0, size === "l" ? 8 : 3);
    }
    function foot(t, old, n) {
      if (old && t) {
        const d = new Date(t * 1000);
        return "as of " + pad(d.getHours()) + ":" + pad(d.getMinutes());
      }
      return n ? "Your open pull requests on GitHub" : "No open pull requests";
    }
    const api = { status, rows, foot };
    if (typeof module !== "undefined") module.exports = api;
    return api;
  })();

  if (typeof Terrarium !== "undefined") {
    Terrarium.widget({
      id: "prs",
      name: "Pull requests",
      sizes: ["m", "l"],
      needs: "prs",
      render(el, d, size) {
        let ref = el._pr;
        if (!ref || ref.size !== size || !el.contains(ref.root)) {
          el.textContent = "";
          el.classList.add("w-prs");
          const lab = document.createElement("div");
          lab.className = "lab"; lab.textContent = "Pull requests";
          const list = document.createElement("div");
          list.className = "pr-list";
          const foot = document.createElement("div");
          foot.className = "pr-foot";
          el.append(lab, list, foot);
          ref = el._pr = { root: list, size, list, foot };
        }
        const old = typeof lostMac === "function" && lostMac();
        const rows = PrsMath.rows(d.items, size);
        ref.list.textContent = "";
        rows.forEach(p => {
          const st = PrsMath.status(p);
          const row = document.createElement("div");
          row.className = "pr-row";
          const dot = document.createElement("i");
          dot.className = "pr-" + st.tone;
          const name = document.createElement("span");
          name.className = "pr-name";
          const b = document.createElement("b");
          b.textContent = p.repo + " #" + p.number;
          name.append(b, " " + p.title);
          const s = document.createElement("span");
          s.className = "pr-st pr-" + st.tone;
          s.textContent = st.text;
          row.append(dot, name, s);
          ref.list.appendChild(row);
        });
        el.classList.toggle("old", !!old);
        ref.foot.textContent = PrsMath.foot(d.t, old, rows.length);
      },
    });
  }
