"""The set place's weather, from Open-Meteo (no key, no phone location).
Nothing is asked until a place is set with `set-weather`. Only the Mac asks,
with fixed coordinates."""

import json
import time
import urllib.request

EVERY = 30 * 60        # seconds between reads
WHEN_EMPTY = 60        # no place set: look again after this long, in case it is
WHEN_FAILED = 5 * 60   # a failed read: try again after this long

URL = ("https://api.open-meteo.com/v1/forecast?latitude=%s&longitude=%s"
       "&current=temperature_2m,weather_code,is_day&timezone=auto")


def read(config):
    place = config.get("weather")
    if not place:
        return None
    url = URL % (float(place["lat"]), float(place["lon"]))
    req = urllib.request.Request(url, headers={"User-Agent": "agent-terrarium"})
    with urllib.request.urlopen(req, timeout=15) as res:
        cur = json.loads(res.read())["current"]
    return {"temp": cur["temperature_2m"], "code": cur["weather_code"],
            "day": cur["is_day"], "place": place["name"], "t": time.time()}
