  // ---------- the break knock ----------
  let knocking = null;
  let breakAcked = false;
  let lastAck = 0;
  let snoozeUntil = 0;
  try { lastAck = Number(localStorage.getItem("terrarium-break")) || 0; } catch (e) {}
  const BREAK_AFTER = 50 * 60000;
  function breakDue() {
    if (settings.knock !== "on" || !data || lostMac() || !data.active || closeBusy) return false;
    if (isNight() || page !== "home" || Date.now() < snoozeUntil) return false;
    const now = Date.now();
    const start = data.active.start * 1000, last = data.active.last * 1000;
    if (now - last > 5 * 60000) return false;                 // not at the desk right now
    return now - Math.max(start, lastAck) > BREAK_AFTER;      // 50 minutes since a break
  }
  function ring(x, y, size) {
    const r = document.createElement("div");
    r.className = "ring";
    r.style.left = x - size / 2 + "px";
    r.style.top = y - size / 2 + "px";
    r.style.width = r.style.height = size + "px";
    document.body.appendChild(r);
    setTimeout(() => r.remove(), 800);
  }

