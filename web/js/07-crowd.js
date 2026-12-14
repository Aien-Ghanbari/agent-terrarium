  // One baby per open chat; with none, the main baby sleeps.
  // a baby only for a chat that is doing something: working, waiting for you,
  // just finished, or idle for under 5 minutes. The chats page lists them all.
  const IDLE_SHOWN = 5 * 60;
  function onScreen(chat) {
    if (chat.mood === "sleep") return false;
    if (chat.mood === "idle") return !!chat.last && Date.now() / 1000 - chat.last < IDLE_SHOWN;
    return true;
  }

  // fitK shrinks them further when the screen is too small for them all
  // (moved tells whether they have had a go at moving apart since the last size change)
  let stageK = null, fitK = 1, moved = false, settleTimer = null;
  function setStageK(k) {
    stageK = k;
    stage.style.setProperty("--k", k * fitK);
    moved = false;
    clearTimeout(settleTimer);
    settleTimer = setTimeout(settle, 1700);   // after the size change has finished
  }
  // every baby checks he isn't standing on another one's caption, or off the edge.
  // If one still covers someone after they have moved apart, and has nowhere
  // better to go, they all get a little smaller.
  function settle() {
    if (closeBusy || page !== "home") return;
    const here = babies.filter((b) => !b.gone);
    const still = here.filter((b) => !b.held && !b.el.classList.contains("walking"));
    if (moved && fitK > .65 && still.length > 1 && still.length === here.length &&
        still.some((b) => b.crowd(b.pos, 0).over > 150 && b.crowd(b.spot(), 0).over > 150)) {
      fitK = Math.max(.65, fitK * .82);
      setStageK(stageK);
      return;
    }
    still.forEach((b) => { b.resettle = true; b.poke(); });
    if (!moved) {
      // look again once they have walked
      moved = true;
      clearTimeout(settleTimer);
      settleTimer = setTimeout(settle, 6000);
    }
  }
  setInterval(settle, 15000);   // captions grow ("working 9m" becomes "working 10m")
  function updateBabies(chats) {
    const shown = chats ? chats.filter(onScreen) : [];
    const list = shown.length ? shown : [null];
    while (babies.length < list.length) {
      const b = new Baby(babies.length === 0);
      babies.push(b);
      b.life();
    }
    // a chat that went quiet: its own baby walks off, the others stay as they are
    const keep = new Set(list.map((chat) => chat && chat.c));
    for (let i = babies.length - 1; i > 0 && babies.length > list.length; i--) {
      if (!keep.has(babies[i].c)) babies.splice(i, 1)[0].remove();
    }
    while (babies.length > list.length) babies.pop().remove();
    const k = [1, 1, .78, .66, .58, .52, .48][list.length] || .48;
    if (k !== stageK) { fitK = 1; setStageK(k); }
    const many = list.length > 1;
    // each chat keeps the baby it already had; new chats take the free ones
    const pairs = babies.map((b) => list.find((chat) => chat && b.chat && chat.c === b.chat.c));
    const free = list.filter((chat) => !pairs.includes(chat));
    pairs.forEach((chat, i) => { if (chat === undefined) pairs[i] = free.shift(); });
    pairs.forEach((chat, i) => {
      const b = babies[i];
      const c = chat ? chat.c : 0;
      if (b.c !== c) { b.c = c; b.setColor(); }
      b.chat = chat;
      const mood = chat ? chat.mood : (lostMac() || !data ? "sleep" : data.mood === "idle" ? "idle" : "sleep");
      if (mood !== b.mood) {
        if (mood === "needs") knockSound();
        if (mood === "done") boop();
        b.mood = mood;
        b.poke();
      }
      const cls = "pet " + kindClass() + " " + looksFor(b, chat);
      if (b.pet.className !== cls) b.pet.className = cls;
      b.el.querySelector(".bubble").textContent = mood === "done" ? "✓" : mood === "failed" ? "?" : "!";
      const cap = captionFor(b, chat, many);
      const capEl = b.el.querySelector(".caption");
      capEl.textContent = "";
      if (cap.project) {
        const p = document.createElement("b");
        p.textContent = cap.project;
        capEl.appendChild(p);
        capEl.appendChild(document.createTextNode(" · "));
      }
      capEl.appendChild(document.createTextNode(cap.text));
      b.setMinis(settings.helpers === "on" && chat && chat.mood === "working" ? chat.agents || 0 : 0);
    });
  }

