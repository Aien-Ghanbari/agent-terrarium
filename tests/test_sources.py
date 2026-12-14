import importlib
import os
import pkgutil
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import agent_terrarium
import sources


def names():
    return [m.name for m in pkgutil.iter_modules(sources.__path__)]


class SourcesTest(unittest.TestCase):
    def test_shape(self):
        self.assertTrue(names())
        for name in names():
            mod = importlib.import_module("sources." + name)
            self.assertIsInstance(mod.EVERY, int, name)
            self.assertTrue(callable(mod.read), name)

    def test_runner_knows_every_source(self):
        self.assertEqual(sorted(agent_terrarium.SOURCES), sorted(names()))


class FakeSource:
    EVERY = 60

    def __init__(self, result=None, error=None, **extra):
        self.result, self.error = result, error
        self.__dict__.update(extra)

    def read(self, config):
        if self.error:
            raise self.error
        return self.result


class RunnerTest(unittest.TestCase):
    def setUp(self):
        self.saved = {}
        self.logged = []
        self.old = (agent_terrarium.change_state, agent_terrarium.read_config, agent_terrarium.log)
        agent_terrarium.change_state = lambda change: change(self.saved)
        agent_terrarium.read_config = lambda: {}
        agent_terrarium.log = self.logged.append

    def tearDown(self):
        agent_terrarium.change_state, agent_terrarium.read_config, agent_terrarium.log = self.old

    def test_result_saved_under_name(self):
        wait = agent_terrarium.source_step("fake", FakeSource({"a": 1}))
        self.assertEqual(self.saved, {"fake": {"a": 1}})
        self.assertEqual(wait, 60)

    def test_none_saves_nothing_and_waits_when_empty(self):
        wait = agent_terrarium.source_step("fake", FakeSource(None, WHEN_EMPTY=7))
        self.assertEqual(self.saved, {})
        self.assertEqual(wait, 7)

    def test_error_is_logged_and_waits_when_failed(self):
        wait = agent_terrarium.source_step("fake", FakeSource(error=ValueError("boom"), WHEN_FAILED=300))
        self.assertEqual(self.saved, {})
        self.assertEqual(wait, 300)
        self.assertEqual(self.logged, ["fake failed: boom"])

    def test_weather_without_place_is_none(self):
        from sources import weather
        self.assertIsNone(weather.read({}))


if __name__ == "__main__":
    unittest.main()
