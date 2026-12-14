import contextlib
import io
import json
import os
import shutil
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import agent_terrarium


class OwnWidgetsTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.old_data_dir = agent_terrarium.DATA_DIR
        agent_terrarium.DATA_DIR = self.temp.name
        self.old_timeout = agent_terrarium.WIDGET_TIMEOUT

    def tearDown(self):
        agent_terrarium.DATA_DIR = self.old_data_dir
        agent_terrarium.WIDGET_TIMEOUT = self.old_timeout
        self.temp.cleanup()

    def config(self, command, template="stat"):
        return {
            "id": "test-widget",
            "name": "Test widget",
            "template": template,
            "sizes": ["s"],
            "every": 30,
            "command": command,
        }

    def run_script(self, script, template="stat"):
        folder = os.path.join(self.temp.name, "test-widget")
        os.makedirs(folder)
        path = os.path.join(folder, "command.py")
        with open(path, "w", encoding="utf-8") as f:
            f.write(script)
        config = self.config(["/usr/bin/python3", "command.py"], template)
        return config, folder

    def test_bad_output_is_logged_and_removed_from_state(self):
        cases = [
            ("not-json", 'print("not json")', "output is not valid JSON"),
            ("too-large", 'print("x" * 17000)', "output exceeds 16 KB"),
            ("wrong-shape", 'print(\'{"value": "3"}\')', "missing label"),
        ]
        for name, script, message in cases:
            with self.subTest(name=name):
                config, folder = self.run_script(script)
                self.assertIsNone(agent_terrarium.widget_step(config, folder))
                self.assertEqual(agent_terrarium.read_state().get("widgets"), {})
                with open(os.path.join(self.temp.name, "log.txt"), encoding="utf-8") as f:
                    self.assertIn(message, f.read())
                shutil.rmtree(folder)

    def test_timed_out_command_is_killed_logged_and_removed(self):
        config, folder = self.run_script("import time\ntime.sleep(2)\nprint('{}')\n")
        agent_terrarium.WIDGET_TIMEOUT = 0.3
        self.assertIsNone(agent_terrarium.widget_step(config, folder))
        with open(os.path.join(self.temp.name, "log.txt"), encoding="utf-8") as f:
            self.assertIn("command timed out", f.read())
        self.assertEqual(agent_terrarium.read_state().get("widgets"), {})

    def test_example_add_executes_and_exposes_template_data_to_page(self):
        example = os.path.join(ROOT, "examples", "widgets", "todo")
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            agent_terrarium.cmd_add_widget(example)
        state = agent_terrarium.read_state()
        self.assertEqual(state["widgets"]["todo"]["items"], [
            {"title": "Review the garden"},
            {"title": "Water the seedlings"},
            {"title": "Plan the weekend"},
        ])
        self.assertIn("Added To do.", output.getvalue())

        old = (agent_terrarium.read_config, agent_terrarium.read_character,
               agent_terrarium.config_view, agent_terrarium.github_config)
        agent_terrarium.read_config = lambda: {}
        agent_terrarium.read_character = lambda: None
        agent_terrarium.config_view = lambda: {}
        agent_terrarium.github_config = lambda: {}
        try:
            page = agent_terrarium.view()
        finally:
            (agent_terrarium.read_config, agent_terrarium.read_character,
             agent_terrarium.config_view, agent_terrarium.github_config) = old
        self.assertEqual(page["widgets"]["todo"]["template"], "list")
        self.assertEqual(page["widgets"]["todo"]["data"], state["widgets"]["todo"])

    def test_config_requires_safe_id_command_and_schedule(self):
        invalid = self.config(["echo", "ok"])
        invalid["id"] = "../bad"
        with self.assertRaises(agent_terrarium.WidgetError):
            agent_terrarium.validate_widget_config(invalid)
        invalid = self.config("echo ok")
        with self.assertRaises(agent_terrarium.WidgetError):
            agent_terrarium.validate_widget_config(invalid)
        invalid = self.config(["echo", "ok"])
        invalid["every"] = 29
        with self.assertRaises(agent_terrarium.WidgetError):
            agent_terrarium.validate_widget_config(invalid)
        invalid = self.config(["echo", "ok"])
        invalid["template"] = []
        with self.assertRaises(agent_terrarium.WidgetError):
            agent_terrarium.validate_widget_config(invalid)

    def test_all_template_shapes_and_limits(self):
        examples = {
            "stat": {"label": "Disk", "value": "42", "unit": "%"},
            "gauge": {"label": "Build", "value": 72, "text": "72"},
            "list": {"label": "Tasks", "items": [{"title": "One"}]},
            "text": {"label": "Note", "title": "Today", "lines": ["One"]},
        }
        for template, output in examples.items():
            with self.subTest(template=template):
                self.assertEqual(agent_terrarium.validate_widget_data(template, output), output)
        with self.assertRaises(agent_terrarium.WidgetError):
            agent_terrarium.validate_widget_data("gauge", {"label": "Build", "value": 101})
        with self.assertRaises(agent_terrarium.WidgetError):
            agent_terrarium.validate_widget_data("list", {
                "label": "Tasks", "items": [{"title": str(i)} for i in range(9)],
            })
        with self.assertRaises(agent_terrarium.WidgetError):
            agent_terrarium.validate_widget_data("text", {
                "label": "Note", "title": "Today", "lines": [str(i) for i in range(7)],
            })


if __name__ == "__main__":
    unittest.main()
