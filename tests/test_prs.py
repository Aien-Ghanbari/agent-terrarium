import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from sources import prs

SEARCH = json.dumps([
    {"number": 9, "title": "Release notes", "updatedAt": "2026-12-10T09:00:00Z",
     "repository": {"name": "docs", "nameWithOwner": "me/docs"}},
    {"number": 14, "title": "Dark mode", "updatedAt": "2026-12-11T15:00:00Z",
     "repository": {"name": "my-site", "nameWithOwner": "me/my-site"}},
    {"number": 52, "title": "Payment refactor", "updatedAt": "2026-12-11T12:00:00Z",
     "repository": {"name": "api", "nameWithOwner": "me/api"}},
    {"number": 3, "title": "Tidy", "updatedAt": "2026-12-01T12:00:00Z",
     "repository": {"name": "tools", "nameWithOwner": "me/tools"}},
])


def run_node(status="COMPLETED", conclusion="SUCCESS"):
    return {"__typename": "CheckRun", "status": status, "conclusion": conclusion}


def graphql(*lists):
    data = {}
    for i, nodes in enumerate(lists):
        if nodes is None:
            data["p%d" % i] = {"pullRequest": {"commits": {"nodes": [{"commit": {"statusCheckRollup": None}}]}}}
        else:
            data["p%d" % i] = {"pullRequest": {"commits": {"nodes": [
                {"commit": {"statusCheckRollup": {"contexts": {"nodes": nodes}}}}]}}}
    return json.dumps({"data": data})


class SummariseTest(unittest.TestCase):
    def test_pass(self):
        nodes = [run_node(), run_node(conclusion="SKIPPED"), {"__typename": "StatusContext", "state": "SUCCESS"}]
        self.assertEqual(prs.summarise(nodes), ("pass", 0))

    def test_running(self):
        self.assertEqual(prs.summarise([run_node(), run_node("IN_PROGRESS", None)]), ("running", 0))
        self.assertEqual(prs.summarise([{"__typename": "StatusContext", "state": "PENDING"}]), ("running", 0))

    def test_failed_count_beats_running(self):
        nodes = [run_node(conclusion="FAILURE"), run_node("QUEUED", None),
                 {"__typename": "StatusContext", "state": "ERROR"}]
        self.assertEqual(prs.summarise(nodes), ("failed", 2))

    def test_none(self):
        self.assertEqual(prs.summarise([]), ("none", 0))
        self.assertEqual(prs.summarise(None), ("none", 0))


class ParseTest(unittest.TestCase):
    def test_search_newest_first(self):
        found = prs.parse_search(SEARCH)
        self.assertEqual([p["number"] for p in found], [14, 52, 9, 3])
        self.assertEqual(found[0]["repo"], "my-site")

    def test_checks_in_order_and_missing_rollup(self):
        out = prs.parse_checks(graphql([run_node()], None, [run_node(conclusion="FAILURE")]), 3)
        self.assertEqual(out, [("pass", 0), ("none", 0), ("failed", 1)])

    def test_query_asks_every_pull_request(self):
        q = prs.query(prs.parse_search(SEARCH))
        self.assertIn('p3: repository(owner: "me", name: "tools")', q)


class ReadTest(unittest.TestCase):
    def fake(self, search=(0, SEARCH, ""), checks=None):
        calls = []

        def run(args):
            calls.append(args)
            if args[0] == "search":
                return search
            return (0, checks or graphql([run_node()], [run_node("IN_PROGRESS", None)],
                                          [run_node(conclusion="FAILURE")], []), "")
        run.calls = calls
        return run

    def test_off(self):
        run = self.fake()
        self.assertIsNone(prs.read({}, run=run, gh="/x/gh"))
        self.assertIsNone(prs.reason())
        self.assertEqual(run.calls, [])

    def test_two_calls_and_shape(self):
        run = self.fake()
        d = prs.read({"github": True}, run=run, gh="/x/gh")
        self.assertEqual(len(run.calls), 2)
        self.assertEqual([(i["repo"], i["number"], i["checks"], i["failed"]) for i in d["items"]],
                         [("my-site", 14, "pass", 0), ("api", 52, "running", 0),
                          ("docs", 9, "failed", 1), ("tools", 3, "none", 0)])
        self.assertNotIn("full", d["items"][0])
        self.assertIsNone(prs.reason())

    def test_no_pull_requests_makes_one_call(self):
        run = self.fake(search=(0, "[]", ""))
        d = prs.read({"github": True}, run=run, gh="/x/gh")
        self.assertEqual(d["items"], [])
        self.assertEqual(len(run.calls), 1)

    def test_gh_missing(self):
        real = prs.find_gh
        prs.find_gh = lambda: None
        try:
            self.assertIsNone(prs.read({"github": True}))
        finally:
            prs.find_gh = real
        self.assertIn("not installed", prs.reason())

    def test_signed_out(self):
        run = self.fake(search=(4, "", "To get started with GitHub CLI, please run:  gh auth login"))
        self.assertIsNone(prs.read({"github": True}, run=run, gh="/x/gh"))
        self.assertIn("signed out", prs.reason())

    def test_other_failure_raises(self):
        run = self.fake(search=(1, "", "connection refused"))
        with self.assertRaises(RuntimeError):
            prs.read({"github": True}, run=run, gh="/x/gh")


if __name__ == "__main__":
    unittest.main()
