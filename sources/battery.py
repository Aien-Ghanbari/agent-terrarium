"""The Mac's battery, from `pmset -g batt`.
A Mac without a battery (a desktop) has no battery line, so read() gives None
and the Battery tile stays away."""

import re
import subprocess
import time

EVERY = 60             # seconds between reads
WHEN_EMPTY = 10 * 60   # no battery: look again rarely

LINE = re.compile(r"(\d+)%;\s*([^;]*?)\s*(?:;\s*([^;]*?))?\s*(?:present:.*)?$")


def parse(text):
    """The first battery line of `pmset -g batt` as a dict, or None.
    state: "charging", "charged" (full on the charger), "plugged" (on the charger
    but not charging) or "battery". mins: the estimate in minutes, or None."""
    for line in text.splitlines():
        if "InternalBattery" not in line:
            continue
        m = LINE.search(line.strip())
        if not m:
            continue
        pct, word, rest = int(m.group(1)), m.group(2).lower(), m.group(3) or ""
        if word == "discharging":
            state = "battery"
        elif word == "charged":
            state = "charged"
        elif word in ("charging", "finishing charge"):
            state = "charging"
        elif word == "ac attached":
            state = "plugged"
        else:
            state = "battery"
        mins = None
        t = re.match(r"(\d+):(\d\d) remaining", rest)
        if t:
            mins = int(t.group(1)) * 60 + int(t.group(2))
            if mins == 0 or state in ("charged", "plugged"):
                mins = None
        return {"pct": min(pct, 100), "state": state, "mins": mins}
    return None


def read(config):
    out = subprocess.run(["pmset", "-g", "batt"], capture_output=True, timeout=5).stdout
    found = parse(out.decode("utf-8", "replace"))
    if found:
        found["t"] = time.time()
    return found
