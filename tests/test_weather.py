import copy
import json
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from sources import weather

with open(os.path.join(ROOT, "tests", "fixtures", "weather_paris.json")) as f:
    SAMPLE = json.load(f)


class WeatherParseTest(unittest.TestCase):
    def test_keeps_the_old_keys(self):
        w = weather.parse(SAMPLE, "Paris", now=100)
        self.assertEqual((w["temp"], w["code"], w["day"], w["place"], w["t"]), (8.4, 3, 1, "Paris", 100))

    def test_today_and_sun(self):
        w = weather.parse(SAMPLE, "Paris")
        self.assertEqual(w["today"]["high"], 10.1)
        self.assertEqual(w["today"]["low"], 3.2)
        self.assertEqual(w["today"]["wind"], 14.2)
        self.assertEqual(w["today"]["sunset"], "16:52")
        self.assertEqual(w["sun"], {"sunrise": "08:25", "sunset": "16:52", "length": 8 * 60 + 27})

    def test_first_rain_hour(self):
        t = weather.parse(SAMPLE, "Paris")["today"]
        self.assertEqual((t["rain_from"], t["rain_chance"]), ("18:00", 60))

    def test_past_hours_do_not_count(self):
        d = copy.deepcopy(SAMPLE)
        d["hourly"]["precipitation_probability"][0] = 90     # 14:00, already past
        self.assertEqual(weather.parse(d, "Paris")["today"]["rain_from"], "18:00")

    def test_rain_beyond_12_hours_is_ignored(self):
        d = copy.deepcopy(SAMPLE)
        d["hourly"]["precipitation_probability"] = [0] * 13 + [90]
        t = weather.parse(d, "Paris")["today"]
        self.assertIsNone(t["rain_from"])
        self.assertIsNone(t["rain_chance"])

    def test_no_rain(self):
        d = copy.deepcopy(SAMPLE)
        d["hourly"]["precipitation_probability"] = [0] * 14
        t = weather.parse(d, "Paris")["today"]
        self.assertIsNone(t["rain_from"])

    def test_next_hours(self):
        hours = weather.parse(SAMPLE, "Paris")["hours"]
        self.assertEqual([h["h"] for h in hours], ["16:00", "17:00", "18:00", "19:00", "20:00", "21:00"])
        self.assertEqual(hours[2], {"h": "18:00", "temp": 6.5, "code": 61})

    def test_missing_daily_and_hourly(self):
        d = {"current": SAMPLE["current"]}
        w = weather.parse(d, "Paris")
        self.assertEqual(w["temp"], 8.4)
        self.assertIsNone(w["today"]["high"])
        self.assertIsNone(w["today"]["rain_from"])
        self.assertEqual(w["sun"], {"sunrise": None, "sunset": None, "length": None})
        self.assertEqual(w["hours"], [])

    def test_missing_fields_and_nulls(self):
        d = copy.deepcopy(SAMPLE)
        del d["current"]["wind_speed_10m"]
        d["daily"]["sunset"] = [None]
        d["daily"]["temperature_2m_min"] = []
        d["hourly"]["temperature_2m"] = [None] * 14
        w = weather.parse(d, "Paris")
        self.assertIsNone(w["today"]["wind"])
        self.assertIsNone(w["today"]["low"])
        self.assertIsNone(w["sun"]["length"])
        self.assertIsNone(w["hours"][0]["temp"])

    def test_without_a_place_nothing_is_asked(self):
        self.assertIsNone(weather.read({}))


if __name__ == "__main__":
    unittest.main()
