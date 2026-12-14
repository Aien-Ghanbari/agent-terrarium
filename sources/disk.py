"""Free space on the Mac's main disk, from os.statvfs('/')."""

import os
import time

EVERY = 5 * 60         # seconds between reads
WHEN_FAILED = 5 * 60


def parse(st, now=None):
    """statvfs result -> {free, total, pct, t}, or None if total is zero."""
    bsize = st.f_frsize or st.f_bsize
    total = int(st.f_blocks) * int(bsize)
    if total <= 0:
        return None
    free = max(0, int(st.f_bavail) * int(bsize))
    used = max(0, total - free)
    return {
        "free": free,
        "total": total,
        "pct": round(100 * used / total),
        "t": time.time() if now is None else now,
    }


def read(config, path="/", statvfs=None):
    st = (statvfs or os.statvfs)(path)
    return parse(st)
