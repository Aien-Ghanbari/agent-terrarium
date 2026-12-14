import os
import sys
import unittest
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from sources import calendar as cal

ROME = ZoneInfo("Europe/Rome")


def fixture(name):
    with open(os.path.join(ROOT, "tests", "fixtures", name), encoding="utf-8") as f:
        return f.read()


def run(name, hour=11, day=14, words=()):
    """A Monday 14 December 2026 at 11:00 in Rome, unless told otherwise."""
    return cal.parse(fixture(name), now=datetime(2026, 12, day, hour, 0, tzinfo=ROME), local=ROME, words=words)


def titles(items):
    return [(i["time"], i["title"]) for i in items]


def starts_of(name, title):
    """Every start of one event across the 30 days, as 'MM-DD HH:MM'."""
    start = datetime(2026, 12, 14, tzinfo=ROME)
    occs = cal.expand(cal.parse_events(fixture(name)), start, start + timedelta(days=31), ROME)
    return sorted(o["start"].strftime("%m-%d %H:%M") if not o["all_day"] else o["start"].strftime("%m-%d")
                  for o in occs if o["title"] == title)


class BasicTest(unittest.TestCase):
    def test_today_has_the_rest_of_the_day_only(self):
        got = titles(run("basic.ics")["today"])
        self.assertIn(("16:00", "Design review"), got)
        self.assertNotIn("Already over", [t for _, t in got])

    def test_event_in_another_zone_is_shown_in_local_time(self):
        # 10:00 in New York is 16:00 in Rome
        self.assertIn(("16:00", "Call with New York"), titles(run("basic.ics")["today"]))

    def test_utc_event_with_duration_is_tomorrows_first(self):
        tomorrow = run("basic.ics")["tomorrow"]
        self.assertEqual(titles(tomorrow)[0], ("10:00", "Farmers market"))

    def test_all_day_events_are_coming_up_with_days_left(self):
        coming = run("basic.ics")["coming"]
        self.assertEqual([(c["days"], c["title"]) for c in coming], [(3, "Project report due"), (6, "Trip day")])
        self.assertEqual(coming[0]["date"], "2026-12-17")

    def test_folded_line_and_escaped_comma(self):
        text = "A very long title that is folded over two lines, with a comma"
        found = [o["title"] for o in cal.expand(cal.parse_events(fixture("basic.ics")),
                 datetime(2026, 12, 14, tzinfo=ROME), datetime(2026, 12, 20, tzinfo=ROME), ROME)]
        self.assertIn(text, found)

    def test_past_event_ends_after_the_clock(self):
        late = run("basic.ics", hour=17)
        self.assertEqual(late["today"], [])

    def test_all_day_flag_and_ends(self):
        day = cal.parse("BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART;VALUE=DATE:20261214\nSUMMARY:Holiday\nEND:VEVENT\nEND:VCALENDAR\n",
                        now=datetime(2026, 12, 14, 11, 0, tzinfo=ROME), local=ROME)
        self.assertEqual(day["today"], [{"time": None, "title": "Holiday", "all_day": True}])

    def test_no_address_is_inside_the_result(self):
        self.assertNotIn("http", str(run("basic.ics")))


class RepeatTest(unittest.TestCase):
    def test_weekly_byday_with_count(self):
        self.assertEqual(starts_of("repeats.ics", "Gym"),
                         ["12-14 18:30", "12-16 18:30", "12-18 18:30", "12-21 18:30"])

    def test_daily_until(self):
        # UNTIL 16 Dec 23:59 UTC: the last one is the 16th at 09:00 Rome
        self.assertEqual(starts_of("repeats.ics", "Standup"), ["12-14 09:00", "12-15 09:00", "12-16 09:00"])

    def test_interval(self):
        self.assertEqual(starts_of("repeats.ics", "Lunch club"), ["12-14 12:00", "12-17 12:00", "12-20 12:00"])

    def test_exdate_removes_one_occurrence_and_count_still_counts_it(self):
        self.assertEqual(starts_of("repeats.ics", "Reading"), ["12-14 14:00", "12-16 14:00", "12-17 14:00"])

    def test_monthly_ordinal_byday(self):
        # first Tuesday of January 2027 is the 5th
        self.assertEqual(starts_of("repeats.ics", "Deadline: monthly report"), ["01-05"])

    def test_repeat_shows_in_tomorrows_list(self):
        got = titles(run("repeats.ics", hour=8)["tomorrow"])
        self.assertIn(("09:00", "Standup"), got)
        self.assertNotIn("Reading", [t for _, t in got])

    def test_series_older_than_the_window_still_counts_from_its_start(self):
        text = ("BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART;TZID=Europe/Rome:20261201T100000\n"
                "RRULE:FREQ=DAILY;COUNT=15\nSUMMARY:Course\nEND:VEVENT\nEND:VCALENDAR\n")
        start = datetime(2026, 12, 14, tzinfo=ROME)
        got = cal.expand(cal.parse_events(text), start, start + timedelta(days=31), ROME)
        self.assertEqual([o["start"].day for o in got], [14, 15])


class CountdownTest(unittest.TestCase):
    def test_without_words_every_all_day_event_counts(self):
        self.assertEqual(len(run("basic.ics")["coming"]), 2)

    def test_only_titles_starting_with_a_word(self):
        got = run("basic.ics", words=["project"])["coming"]
        self.assertEqual([c["title"] for c in got], ["Project report due"])

    def test_words_never_filter_todays_or_tomorrows_timed_events(self):
        got = run("basic.ics", words=["nothing"])
        self.assertEqual(got["coming"], [])
        self.assertEqual(titles(got["tomorrow"])[0], ("10:00", "Farmers market"))

    def test_an_all_day_event_filtered_out_of_coming_stays_in_tomorrow(self):
        text = ("BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART;VALUE=DATE:20261215\nSUMMARY:Holiday\nEND:VEVENT\nEND:VCALENDAR\n")
        now = datetime(2026, 12, 14, 11, 0, tzinfo=ROME)
        self.assertEqual(cal.parse(text, now=now, local=ROME)["tomorrow"], [])
        self.assertEqual(len(cal.parse(text, now=now, local=ROME, words=["exam"])["tomorrow"]), 1)

    def test_daylight_saving_keeps_the_wall_clock(self):
        text = ("BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART;TZID=Europe/Rome:20261020T090000\n"
                "RRULE:FREQ=WEEKLY;COUNT=20\nSUMMARY:Weekly\nEND:VEVENT\nEND:VCALENDAR\n")
        got = cal.expand(cal.parse_events(text), datetime(2026, 12, 14, tzinfo=ROME),
                         datetime(2026, 12, 31, tzinfo=ROME), ROME)
        self.assertTrue(all(o["start"].hour == 9 for o in got) and got)


class ReadTest(unittest.TestCase):
    def test_nothing_without_an_address(self):
        self.assertIsNone(cal.read({}))

    def test_errors_do_not_hold_the_address(self):
        secret = "https://example.invalid/secret-token-123/basic.ics"
        def refuse(*a, **k):
            raise OSError("cannot reach " + secret)
        old = cal.urllib.request.urlopen
        cal.urllib.request.urlopen = refuse
        try:
            with self.assertRaises(cal.CalendarError) as got:
                cal.read({"calendar": {"url": secret}})
        finally:
            cal.urllib.request.urlopen = old
        self.assertNotIn("secret-token", str(got.exception))
        self.assertNotIn("secret-token", str(cal.STATUS))

    def test_not_a_web_link(self):
        with self.assertRaises(cal.CalendarError):
            cal.fetch("file:///etc/passwd")


if __name__ == "__main__":
    unittest.main()
