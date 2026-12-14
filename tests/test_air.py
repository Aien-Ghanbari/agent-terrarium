import copy
import json
import os
import sys
import unittest
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import agent_terrarium as at
from sources import air

with open(os.path.join(ROOT, "tests", "fixtures", "air_paris.json")) as f:
    SAMPLE = json.load(f)


class AirParseTest(unittest.TestCase):
    def test_parses_aqi_and_pollen_for_current_hour(self):
        d = air.parse(SAMPLE, "Paris", now=100)
        self.assertEqual(d["aqi"], 28)
        self.assertEqual(d["pm2_5"], 8.2)
        self.assertEqual(d["pm10"], 14.1)
        self.assertEqual(d["place"], "Paris")
        self.assertEqual(d["t"], 100)
        self.assertEqual(d["pollen"], {
            "alder": 0.0, "birch": 4.2, "grass": 18.5,
            "mugwort": 0.0, "olive": 0.0, "ragweed": 0.0,
        })

    def test_falls_back_to_hourly_aqi(self):
        raw = copy.deepcopy(SAMPLE)
        raw["current"]["time"] = "2026-12-11T16:00"
        del raw["current"]["european_aqi"]
        d = air.parse(raw, "Paris", now=200)
        self.assertEqual(d["aqi"], 35)
        self.assertEqual(d["pollen"]["grass"], 22.0)

    def test_outside_europe_has_no_pollen(self):
        raw = copy.deepcopy(SAMPLE)
        for k in list(raw["hourly"]):
            if k.endswith("_pollen"):
                raw["hourly"][k] = [None, None, None]
        d = air.parse(raw, "Tokyo", now=300)
        self.assertEqual(d["aqi"], 28)
        self.assertIsNone(d["pollen"])

    def test_missing_aqi_returns_none(self):
        self.assertIsNone(air.parse({"current": {}, "hourly": {}}, "Paris"))
        self.assertIsNone(air.parse(None, "Paris"))


class AirReadTest(unittest.TestCase):
    def test_off_without_place(self):
        self.assertIsNone(air.read({}))

    def test_read_with_mocked_urlopen(self):
        res = mock.MagicMock()
        res.__enter__.return_value = res
        res.read.return_value = json.dumps(SAMPLE).encode()
        with mock.patch("urllib.request.urlopen", return_value=res) as u:
            d = air.read({"weather": {"name": "Paris", "lat": 48.86, "lon": 2.35}})
        self.assertEqual(d["aqi"], 28)
        self.assertIn("air-quality-api.open-meteo.com", u.call_args[0][0].full_url)

    def test_failed_fetch_raises(self):
        with mock.patch("urllib.request.urlopen", side_effect=OSError("offline")):
            with self.assertRaises(OSError):
                air.read({"weather": {"name": "Paris", "lat": 48.86, "lon": 2.35}})

    def test_view_staleness_and_place_gate(self):
        now = 1_000_000.0
        state = {"air": {"aqi": 28, "place": "Paris", "t": now - 60}}
        with mock.patch.object(at, "read_state", lambda: state), \
             mock.patch.object(at.time, "time", lambda: now):
            with mock.patch.object(at, "read_config", lambda: {"weather": {"name": "Paris", "lat": 48.86, "lon": 2.35}}):
                self.assertEqual(at.view()["air"]["aqi"], 28)
            with mock.patch.object(at, "read_config", lambda: {}):
                self.assertIsNone(at.view()["air"])
        stale = {"air": {"aqi": 28, "place": "Paris", "t": now - 4 * 3600}}
        with mock.patch.object(at, "read_state", lambda: stale), \
             mock.patch.object(at, "read_config", lambda: {"weather": {"name": "Paris", "lat": 48.86, "lon": 2.35}}), \
             mock.patch.object(at.time, "time", lambda: now):
            self.assertIsNone(at.view()["air"])


if __name__ == "__main__":
    unittest.main()
