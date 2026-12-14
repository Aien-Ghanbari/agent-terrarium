import json
import os
import sys
import time
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import agent_terrarium
from sources import antigravity

SAMPLE = json.dumps({
    "status": "SUCCESS",
    "command": {
        "name": "usage",
        "data": {
            "groups": [
                {
                    "name": "Gemini Models",
                    "buckets": [
                        {
                            "id": "gemini-weekly",
                            "window": "weekly",
                            "remaining_fraction": 0.9585921168327332,
                            "reset_time": "2026-12-21T15:00:19.123456789Z",
                        },
                        {
                            "id": "gemini-5h",
                            "window": "5h",
                            "remaining_fraction": 0.840996503829956,
                            "reset_time": "2026-12-14T20:00:19Z",
                        },
                    ],
                },
                {
                    "name": "Claude and GPT models",
                    "buckets": [
                        {"id": "3p-weekly", "window": "weekly", "remaining_fraction": 0.5, "reset_time": "2026-12-21T14:58:54Z"},
                        {"id": "3p-5h", "window": "5h", "remaining_fraction": 0.0, "reset_time": "2026-12-14T19:58:54Z"},
                    ],
                },
            ]
        },
    },
})


class AntigravitySourceTest(unittest.TestCase):
    def setUp(self):
        antigravity._history = []

    def test_parses_only_gemini_buckets_and_ignores_claude_gpt(self):
        out = antigravity.read({}, run=lambda: (0, SAMPLE, ""), agy="/bin/agy", now=1000)
        self.assertEqual(out["five_hour"]["pct"], 15.9)
        self.assertEqual(out["seven_day"]["pct"], 4.1)
        self.assertIsNotNone(out["five_hour"]["resets"])
        self.assertIsNotNone(out["seven_day"]["resets"])
        self.assertEqual(out["history"], [[1000, 15.9, 4.1]])

    def test_missing_agy_or_signed_out_returns_none(self):
        self.assertIsNone(antigravity.read({}, agy=""))
        self.assertIsNone(antigravity.read({}, run=lambda: (1, "", "Please sign in first"), agy="/bin/agy"))

    def test_view_keeps_mac_timestamp_and_resets_expired_antigravity_window(self):
        now = time.time()
        old_read = agent_terrarium.read_state
        old_cfg = agent_terrarium.read_config
        old_char = agent_terrarium.read_character
        try:
            agent_terrarium.read_state = lambda: {
                "usage": {},
                "sessions": {},
                "mac": {"cpu": 20, "gpu": 5, "heat": 0, "mem": 45, "squeeze": 0,
                        "swap": 0.0, "swapping": False, "t": now - 10},
                "antigravity": {
                    "five_hour": {"pct": 55.0, "resets": now - 5},
                    "seven_day": {"pct": 12.0, "resets": now + 3600},
                    "t": now - 10,
                },
            }
            agent_terrarium.read_config = lambda: {}
            agent_terrarium.read_character = lambda: None
            v = agent_terrarium.view()
            self.assertAlmostEqual(v["mac"]["t"], now - 10, places=2)
            self.assertEqual(v["antigravity"]["five_hour"], {"pct": 0, "resets": None})
            self.assertEqual(v["antigravity"]["seven_day"]["pct"], 12.0)
        finally:
            agent_terrarium.read_state = old_read
            agent_terrarium.read_config = old_cfg
            agent_terrarium.read_character = old_char


if __name__ == "__main__":
    unittest.main()
