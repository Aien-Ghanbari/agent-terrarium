"""The set place's weather, from Open-Meteo (no key, no phone location).
Nothing is asked until a place is set with `set-weather`. Only the Mac asks,
with fixed coordinates."""

import json
import time
import urllib.request

EVERY = 30 * 60        # seconds between reads
WHEN_EMPTY = 60        # no place set: look again after this long, in case it is
WHEN_FAILED = 60       # a failed read (often no network yet just after waking): try again soon

URL = ("https://api.open-meteo.com/v1/forecast?latitude=%s&longitude=%s"
       "&current=temperature_2m,weather_code,is_day,wind_speed_10m"
       "&hourly=temperature_2m,weather_code,precipitation_probability"
       "&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset"
       "&forecast_days=2&timezone=auto")

RAIN_CHANCE = 50       # percent from which an hour counts as rain
LOOK_AHEAD = 12        # hours searched for rain
HOURS_SHOWN = 6        # hours kept for the medium tile


def pick(values, i):
    """values[i], or None when the list is missing, short or holds null."""
    try:
        return values[i]
    except (TypeError, IndexError, KeyError):
        return None


def num(v):
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) else None


def clock(iso):
    """'2026-12-11T16:52' -> '16:52'."""
    return iso[11:16] if isinstance(iso, str) and len(iso) >= 16 else None


def minutes(iso):
    c = clock(iso)
    try:
        return int(c[:2]) * 60 + int(c[3:])
    except (TypeError, ValueError):
        return None


def parse(data, name, now=None):
    """The weather dict from one forecast response. Missing fields become None."""
    cur = data.get("current") or {}
    hourly = data.get("hourly") or {}
    daily = data.get("daily") or {}
    out = {"temp": cur["temperature_2m"], "code": cur["weather_code"],
           "day": cur["is_day"], "place": name,
           "t": time.time() if now is None else now}

    times = hourly.get("time") or []
    temps = hourly.get("temperature_2m") or []
    codes = hourly.get("weather_code") or []
    chances = hourly.get("precipitation_probability") or []
    # the hours that are still to come, by the response's own local clock
    here = cur.get("time") or ""
    start = 0
    for i, t in enumerate(times):
        if isinstance(t, str) and t[:13] >= here[:13]:
            start = i
            break
    else:
        start = len(times)
    ahead = range(start, min(len(times), start + LOOK_AHEAD))

    rain_from = rain_chance = None
    for i in ahead:
        c = num(pick(chances, i))
        if c is not None and c >= RAIN_CHANCE:
            rain_from, rain_chance = clock(times[i]), int(c)
            break

    sunrise, sunset = pick(daily.get("sunrise"), 0), pick(daily.get("sunset"), 0)
    a, b = minutes(sunrise), minutes(sunset)
    length = b - a if a is not None and b is not None and b > a else None
    today = {"high": num(pick(daily.get("temperature_2m_max"), 0)),
             "low": num(pick(daily.get("temperature_2m_min"), 0)),
             "sunrise": clock(sunrise), "sunset": clock(sunset),
             "rain_from": rain_from, "rain_chance": rain_chance,
             "wind": num(cur.get("wind_speed_10m"))}
    out["today"] = today
    out["sun"] = {"sunrise": clock(sunrise), "sunset": clock(sunset), "length": length}  # length in minutes
    out["hours"] = [{"h": clock(times[i]), "temp": num(pick(temps, i)), "code": num(pick(codes, i))}
                    for i in range(start, min(len(times), start + HOURS_SHOWN + 1))][1:]
    return out


def read(config):
    place = config.get("weather")
    if not place:
        return None
    url = URL % (float(place["lat"]), float(place["lon"]))
    req = urllib.request.Request(url, headers={"User-Agent": "agent-terrarium"})
    with urllib.request.urlopen(req, timeout=15) as res:
        data = json.loads(res.read())
    return parse(data, place["name"])
