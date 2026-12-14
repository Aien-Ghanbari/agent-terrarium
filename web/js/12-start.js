  // ---------- start ----------
  function onResize() {
    sizeSky();
    babies.forEach((b) => {
      if (b.el.classList.contains("close")) return;
      b.pos = b.spot();
      b.set(b.pos.x, b.pos.y, 1, 0);
    });
    placePanel(0);
    if (page !== "home") placeWrap(document.getElementById("p-" + page), 0);
    // a new screen shape: start from the full size and shrink again if needed
    if (stageK !== null && fitK !== 1) { fitK = 1; setStageK(stageK); }
  }
  addEventListener("resize", onResize);
  // the panel drifts on its own between swaps
  setInterval(() => { if (Date.now() - lastSwap > DRIFT_EVERY && !closeBusy) placePanel(DRIFT_MS); }, DRIFT_EVERY);
  // the halves swap: the text fades out, the babies walk over, and it comes back
  setInterval(async () => {
    if (Date.now() - lastSwap < SWAP_EVERY || closeBusy) return;
    lastSwap = Date.now();
    panel.style.opacity = 0;
    await pause(1000);
    side = 1 - side;
    placePanel(0);
    babies.forEach((b) => b.poke());
    // the text comes back only once every baby has crossed (at most 25 seconds)
    const started = Date.now();
    await pause(1000);
    while (babies.some((b) => b.crossing || b.side !== side) && Date.now() - started < 25000) await pause(300);
    panel.style.opacity = "";
  }, 5000);

  // ---------- live updates from the Mac ----------
  function got(text) {
    data = JSON.parse(text);
    lastHeard = Date.now();
    if (setCustom(data.character)) { applyKind(); if (page === "looks") drawLooks(); }
    render();
  }

  // On the local network: the Mac's own server, with the key.
  function connectLocal() {
    const es = new EventSource("/events?key=" + encodeURIComponent(key));
    es.onmessage = (e) => got(e.data);
    es.onerror = () => { /* EventSource reconnects by itself */ };
  }

  // On Cloudflare: a WebSocket to the Worker, which the Mac pushes to.
  let wait = 1000;
  function connectWorker() {
    const ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/live");
    let ping = null;
    ws.onopen = () => {
      wait = 1000;
      ping = setInterval(() => ws.send("ping"), 30000);
    };
    ws.onmessage = (e) => { if (e.data !== "pong") got(e.data); };
    ws.onclose = () => {
      clearInterval(ping);
      setTimeout(connectWorker, wait);
      wait = Math.min(wait * 2, 30000);
    };
  }

  sizeSky();
  render();
  placePanel(0);
  requestAnimationFrame(drawSky);
  if (key) connectLocal(); else connectWorker();
  setInterval(render, 5000);
