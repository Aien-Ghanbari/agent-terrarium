  // ---------- the break knock ----------
  let knocking = null;
  let breakAcked = false;
  let lastAck = 0;
  let snoozeUntil = 0;
  try { lastAck = Number(localStorage.getItem("terrarium-break")) || 0; } catch (e) {}
  function breakAfter() {
    let minutes = 50;
    try { minutes = Math.max(1, Math.min(240, Number(localStorage.getItem("terrarium-break-minutes")) || 50)); } catch (e) {}
    return minutes * 60000;
  }
  function breakDue() {
    if (settings.knock !== "on" || !data || lostMac() || !data.active || knockBusy) return false;
    if (isNight() || page !== "home" || Date.now() < snoozeUntil) return false;
    const now = Date.now();
    const start = data.active.start * 1000, last = data.active.last * 1000;
    if (now - last > 5 * 60000) return false;                 // not at the desk right now
    return now - Math.max(start, lastAck) > breakAfter();
  }
  function ring(x, y, size) {
    const r = document.createElement("div");
    r.className = "ring";
    // x and y are on the screen; the ring lives in the strip, which clips it
    const at = strip.getBoundingClientRect();
    r.style.left = x - at.left - strip.clientLeft - size / 2 + "px";
    r.style.top = y - at.top - strip.clientTop - size / 2 + "px";
    r.style.width = r.style.height = size + "px";
    strip.appendChild(r);
    setTimeout(() => r.remove(), 800);
  }

