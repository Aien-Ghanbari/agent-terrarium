"""Air quality and pollen for the set place, from Open-Meteo (no key).
Uses the same place as the weather source (`set-weather`); nothing is asked
until a place is set."""

import json
import time
import urllib.request

EVERY = 60 * 60        # seconds between reads
WHEN_EMPTY = 60        # no place set: look again after this long, in case it is
WHEN_FAILED = 5 * 60   # a failed read: try again after this long

URL = ("https://air-quality-api.open-meteo.com/v1/air-quality?latitude=%s&longitude=%s"
       "&current=european_aqi,pm2_5,pm10"
       "&hourly=european_aqi,pm2_5,pm10,alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen"
       "&timezone=auto&forecast_days=1")

POLLEN_KEYS = (
    ("alder", "alder_pollen"),
    ("birch", "birch_pollen"),
    ("grass", "grass_pollen"),
    ("mugwort", "mugwort_pollen"),
    ("olive", "olive_pollen"),
    ("ragweed", "ragweed_pollen"),
)


def pick(values, i):
    """values[i], or None when the list is missing, short or holds null."""
    try:
        return values[i]
    except (TypeError, IndexError, KeyError):
        return None


def num(v):
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) else None


def hour_index(times, here):
    """Index in `times` matching `here` (or 0 if missing)."""
    for i, t in enumerate(times):
        if isinstance(t, str) and t[:13] >= here[:13]:
            return i
    return 0


def parse(data, name, now=None):
    """The air dict from one Open-Meteo Air Quality response, or None if AQI is missing."""
    if not isinstance(data, dict):
        return None
    cur = data.get("current") or {}
    hourly = data.get("hourly") or {}
    times = hourly.get("time") or []
    idx = hour_index(times, cur.get("time") or "")

    aqi = num(cur.get("european_aqi"))
    if aqi is None:
        aqi = num(pick(hourly.get("european_aqi"), idx))
    if aqi is None:
        return None

    pm2_5 = num(cur.get("pm2_5"))
    if pm2_5 is None:
        pm2_5 = num(pick(hourly.get("pm2_5"), idx))

    pm10 = num(cur.get("pm10"))
    if pm10 is None:
        pm10 = num(pick(hourly.get("pm10"), idx))

    pollen = {}
    for label, field in POLLEN_KEYS:
        v = num(pick(hourly.get(field), idx))
        if v is not None:
            pollen[label] = round(v, 1)

    return {
        "aqi": int(round(aqi)),
        "pm2_5": round(pm2_5, 1) if pm2_5 is not None else None,
        "pm10": round(pm10, 1) if pm10 is not None else None,
        "pollen": pollen if pollen else None,
        "place": name,
        "t": time.time() if now is None else now,
    }


def read(config, fetch=None):
    place = config.get("weather")
    if not place:
        return None
    url = URL % (float(place["lat"]), float(place["lon"]))
    if fetch:
        data = fetch(url)
    else:
        req = urllib.request.Request(url, headers={"User-Agent": "agent-terrarium"})
        with urllib.request.urlopen(req, timeout=15) as res:
            data = json.loads(res.read())
    return parse(data, place["name"])
