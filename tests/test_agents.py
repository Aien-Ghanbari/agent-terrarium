import os
import sys
import tempfile
import unittest
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import agent_terrarium as at

H = 3600


class Hooks:
    """Runs fake hook events against a state file in a temp folder."""

    def __init__(self, test):
        self.dir = tempfile.TemporaryDirectory()
        test.addCleanup(self.dir.cleanup)
        d = self.dir.name
        self.patches = [
            mock.patch.object(at, "DATA_DIR", d),
            mock.patch.object(at, "STATE_FILE", os.path.join(d, "state.json")),
            mock.patch.object(at, "LOCK_FILE", os.path.join(d, "state.lock")),
            mock.patch.object(at, "LOG_FILE", os.path.join(d, "log.txt")),
            mock.patch.object(at, "claude_pid", lambda: None),
            mock.patch.object(at.sys, "exit", lambda *a: None),
        ]
        for p in self.patches:
            p.start()
            test.addCleanup(p.stop)
        self.clock = 1_000_000.0

    def send(self, what, sid, at_time, **extra):
        data = dict({"session_id": sid, "cwd": "/x/my-site"}, **extra)
        with mock.patch.object(at, "read_stdin_json", lambda: data), mock.patch.object(at.time, "time", lambda: at_time):
            at.cmd_hook(what)

    def view(self, now):
        with mock.patch.object(at.time, "time", lambda: now):
            return at.view()


class RecentTest(unittest.TestCase):
    def test_ended_chat_is_kept_with_how_long_it_ran(self):
        h = Hooks(self)
        t = h.clock
        h.send("working", "a", t)
        h.send("done", "a", t + 600)
        h.send("end", "a", t + 700)
        v = h.view(t + 800)
        r = v["agents"]["recent"]
        self.assertEqual(len(r), 1)
        self.assertEqual((r[0]["t"], r[0]["ran"], r[0]["project"]), (int(t + 600), 600, "my-site"))
        self.assertEqual(v["agents"]["counts"], {})

    def test_chat_that_never_finished_is_not_recent(self):
        h = Hooks(self)
        h.send("working", "a", h.clock)
        h.send("end", "a", h.clock + 30)
        self.assertEqual(h.view(h.clock + 60)["agents"]["recent"], [])

    def test_only_the_last_three_newest_first(self):
        h = Hooks(self)
        t = h.clock
        for i in range(5):
            sid = "s%d" % i
            h.send("working", sid, t + i * 1000)
            h.send("done", sid, t + i * 1000 + 100)
            h.send("end", sid, t + i * 1000 + 200)
        r = h.view(t + 6000)["agents"]["recent"]
        self.assertEqual([x["t"] for x in r], [int(t + 4100), int(t + 3100), int(t + 2100)])

    def test_older_than_twelve_hours_is_dropped(self):
        h = Hooks(self)
        t = h.clock
        h.send("working", "a", t)
        h.send("done", "a", t + 60)
        h.send("end", "a", t + 70)
        self.assertEqual(len(h.view(t + 11 * H)["agents"]["recent"]), 1)
        self.assertEqual(h.view(t + 13 * H)["agents"]["recent"], [])

    def test_pure_function_cleans_values(self):
        now = 10_000_000
        state = {"recent": [{"title": "x" * 100, "t": now - 5, "ran": -3, "c": 2},
                            {"title": "future", "t": now + 5 * H}, {"title": "no time"}]}
        r = at.recent_chats(state, now)
        self.assertEqual(len(r), 1)
        self.assertEqual((len(r[0]["title"]), r[0]["ran"], r[0]["c"]), (60, None, 2))

    def test_chat_gone_without_session_end_still_shows(self):
        now = 10_000_000
        lost = [{"title": "Fix it", "t": now - H, "ran": 120, "c": 1}]
        self.assertEqual(at.recent_chats({}, now, lost)[0]["title"], "Fix it")

    def test_chat_whose_end_was_never_seen_in_view(self):
        h = Hooks(self)
        t = h.clock
        h.send("working", "a", t)
        h.send("done", "a", t + 60)
        # no SessionEnd; three hours and a bit later the chat has timed out
        v = h.view(t + 60 + at.SESSION_TIMEOUT + 10)
        self.assertEqual(len(v["agents"]["recent"]), 1)
        self.assertEqual(v["agents"]["counts"], {})


class CountsTest(unittest.TestCase):
    def test_counts_cover_chats_beyond_the_six_sent(self):
        h = Hooks(self)
        t = h.clock
        for i in range(8):
            h.send("working", "w%d" % i, t + i)
        h.send("needs", "w0", t + 10)
        h.send("working", "i1", t + 11)
        h.send("done", "i1", t + 12)
        v = h.view(t + 100)
        self.assertEqual(len(v["chats"]), at.CHATS_SHOWN)
        counts = v["agents"]["counts"]
        self.assertEqual(sum(counts.values()), 9)
        self.assertEqual(counts["needs"], 1)
        self.assertEqual(counts["working"], 7)
        self.assertEqual(counts["idle"], 1)

    def test_mood_counts_pure(self):
        self.assertEqual(at.mood_counts(["a", "b", "a"]), {"a": 2, "b": 1})
        self.assertEqual(at.mood_counts([]), {})


class NoDailyCountsTest(unittest.TestCase):
    def test_hooks_keep_no_day_counts_and_view_sends_none(self):
        # the 7-day page and the streak are gone; the usage history stays
        h = Hooks(self)
        t = h.clock
        h.send("working", "a", t)
        h.send("tool", "a", t + 5, tool_name="Bash")
        h.send("done", "a", t + 60)
        self.assertNotIn("days", at.read_state())
        v = h.view(t + 70)
        self.assertNotIn("week", v)
        self.assertNotIn("streak", v)
        self.assertIn("history", v)


if __name__ == "__main__":
    unittest.main()
