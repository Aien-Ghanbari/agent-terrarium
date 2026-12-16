import io
import json
import os
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import agent_terrarium as at
from test_agents import Hooks


def ev(name, conv="c1", root=None, **extra):
    d = {"hookEventName": name, "conversationId": conv, "workspacePaths": ["/w/my-app"]}
    if root:
        d["rootConversationId"] = root
    d.update(extra)
    return d


class AgyEventTest(unittest.TestCase):
    def test_main_chat_events(self):
        self.assertEqual(at.agy_event(ev("SessionStart")), ("idle", "agy-c1", None, None))
        self.assertEqual(at.agy_event(ev("PreInvocation", invocationNum=0, lastUserInput="Fix the login\nmore")),
                         ("working", "agy-c1", None, "Fix the login"))
        self.assertEqual(at.agy_event(ev("PreInvocation", invocationNum=2)), ("working", "agy-c1", None, None))
        self.assertEqual(at.agy_event(ev("PreToolUse", toolCall={"name": "run_command"}))[0], "tool")
        self.assertEqual(at.agy_event(ev("Stop", terminationReason="NO_TOOL_CALL"))[0], "done")
        self.assertEqual(at.agy_event(ev("Stop", terminationReason="ERROR"))[0], "failed")
        self.assertIsNone(at.agy_event(ev("Stop", continuationActive=True)))
        self.assertIsNone(at.agy_event(ev("PostInvocation")))
        self.assertIsNone(at.agy_event({"hookEventName": "Stop"}))

    def test_helper_belongs_to_root(self):
        self.assertEqual(at.agy_event(ev("SessionStart", conv="h1", root="c1")), ("agent_start", "agy-c1", "h1", None))
        self.assertEqual(at.agy_event(ev("Stop", conv="h1", root="c1")), ("agent_stop", "agy-c1", "h1", None))
        self.assertEqual(at.agy_event(ev("PreToolUse", conv="h1", root="c1"))[0], "tool")

    def test_tool_kinds(self):
        self.assertEqual(at.tool_kind("run_command"), "bash")
        self.assertEqual(at.tool_kind("read_file"), "read")
        self.assertEqual(at.tool_kind("edit_file"), "edit")
        self.assertEqual(at.tool_kind("search_web"), "web")


class AgyChatTest(unittest.TestCase):
    def setUp(self):
        self.h = Hooks(self)

    def agy(self, data, t):
        out = io.StringIO()
        with mock.patch.object(at, "read_stdin_json", lambda: data), \
                mock.patch.object(at.time, "time", lambda: t), redirect_stdout(out):
            at.cmd_agy_hook()
        self.assertEqual(out.getvalue().strip(), "{}")   # always an answer Antigravity can read

    def test_a_chat_becomes_a_pet_of_its_own(self):
        t = 1_000_000.0
        self.h.send("working", "claude-1", t)
        self.agy(ev("PreInvocation", invocationNum=0, lastUserInput="Fix the login"), t + 1)
        self.agy(ev("PreToolUse", toolCall={"name": "edit_file"}), t + 2)
        v = self.h.view(t + 3)
        agy = [c for c in v["chats"] if c.get("agent") == "agy"]
        self.assertEqual(len(agy), 1)
        self.assertGreaterEqual(agy[0]["c"], at.AGY_C)
        self.assertEqual(agy[0]["mood"], "working")
        self.assertEqual(agy[0]["tool"], "edit")
        self.assertEqual(agy[0]["title"], "Fix the login")
        self.assertEqual(agy[0]["project"], "my-app")
        claude = [c for c in v["chats"] if not c.get("agent")]
        self.assertEqual(claude[0]["c"], 0)

        self.agy(ev("Stop", terminationReason="NO_TOOL_CALL"), t + 10)
        self.assertEqual([c for c in self.h.view(t + 11)["chats"] if c.get("agent")][0]["mood"], "done")

    def test_helpers_show_on_the_parent(self):
        t = 1_000_000.0
        self.agy(ev("PreInvocation", invocationNum=0), t)
        self.agy(ev("SessionStart", conv="h1", root="c1"), t + 1)
        chat = self.h.view(t + 2)["chats"][0]
        self.assertEqual(chat["agents"], 1)
        self.agy(ev("Stop", conv="h1", root="c1"), t + 3)
        self.assertEqual(self.h.view(t + 4)["chats"][0]["agents"], 0)

    def test_bad_input_still_answers(self):
        self.agy({}, 1_000_000.0)
        self.agy({"hookEventName": "Stop", "conversationId": 5, "toolCall": "x"}, 1_000_000.0)


class AgyInstallTest(unittest.TestCase):
    def setUp(self):
        d = tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.home = d.name
        gem = os.path.join(self.home, ".gemini")
        os.makedirs(os.path.join(gem, "config"))
        self.path = os.path.join(gem, "config", "hooks.json")
        for p in (mock.patch.object(at, "AGY_DIR", gem), mock.patch.object(at, "AGY_HOOKS", self.path),
                  mock.patch.object(at, "DATA_DIR", self.home)):
            p.start()
            self.addCleanup(p.stop)

    def test_keeps_other_hooks_and_removes_only_ours(self):
        other = {"vault-guard": {"PreToolUse": [{"matcher": "write_file", "hooks": []}]}}
        with open(self.path, "w") as f:
            json.dump(other, f)
        at.install_agy_hooks()
        at.install_agy_hooks()   # twice: still one entry
        with open(self.path) as f:
            hooks = json.load(f)
        self.assertEqual(set(hooks), {"vault-guard", "agent-terrarium"})
        self.assertIn("agy-hook", hooks["agent-terrarium"]["Stop"][0]["command"])
        self.assertIn("agy-hook", hooks["agent-terrarium"]["PreToolUse"][0]["hooks"][0]["command"])
        with redirect_stdout(io.StringIO()):
            at.uninstall_agy_hooks()
        with open(self.path) as f:
            self.assertEqual(json.load(f), other)

    def test_unreadable_file_is_left_alone(self):
        with open(self.path, "w") as f:
            f.write("{not json")
        self.assertIn("left alone", at.install_agy_hooks())
        with open(self.path) as f:
            self.assertEqual(f.read(), "{not json")

    def test_no_antigravity_no_file(self):
        with mock.patch.object(at, "AGY_DIR", os.path.join(self.home, "nope")):
            self.assertIn("not found", at.install_agy_hooks())


if __name__ == "__main__":
    unittest.main()
