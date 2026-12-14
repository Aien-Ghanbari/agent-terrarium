import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from sources import battery

HEAD = "Now drawing from '%s'\n"
LINE = " -InternalBattery-0 (id=23789667)\t%s present: true\n"


class ParseTest(unittest.TestCase):
    def test_charging_with_estimate(self):
        out = HEAD % "AC Power" + LINE % "84%; charging; 0:42 remaining"
        self.assertEqual(battery.parse(out), {"pct": 84, "state": "charging", "mins": 42})

    def test_discharging(self):
        out = HEAD % "Battery Power" + LINE % "61%; discharging; 4:05 remaining"
        self.assertEqual(battery.parse(out), {"pct": 61, "state": "battery", "mins": 245})

    def test_charged(self):
        out = HEAD % "AC Power" + LINE % "100%; charged; 0:00 remaining"
        self.assertEqual(battery.parse(out), {"pct": 100, "state": "charged", "mins": None})

    def test_no_estimate(self):
        out = HEAD % "Battery Power" + LINE % "77%; discharging; (no estimate)"
        self.assertEqual(battery.parse(out), {"pct": 77, "state": "battery", "mins": None})
        out = HEAD % "AC Power" + LINE % "30%; charging; (no estimate)"
        self.assertEqual(battery.parse(out), {"pct": 30, "state": "charging", "mins": None})

    def test_plugged_not_charging(self):
        out = HEAD % "AC Power" + LINE % "85%; AC attached; not charging"
        self.assertEqual(battery.parse(out), {"pct": 85, "state": "plugged", "mins": None})

    def test_finishing_charge(self):
        out = HEAD % "AC Power" + LINE % "99%; finishing charge; 0:05 remaining"
        self.assertEqual(battery.parse(out), {"pct": 99, "state": "charging", "mins": 5})

    def test_desktop_without_battery(self):
        self.assertIsNone(battery.parse(HEAD % "AC Power"))
        self.assertIsNone(battery.parse(""))


if __name__ == "__main__":
    unittest.main()
