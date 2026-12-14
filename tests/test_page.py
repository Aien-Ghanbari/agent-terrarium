import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import build_page


class PageTest(unittest.TestCase):
    def test_index_is_fresh(self):
        # compares content, so a git checkout (new mtimes) never breaks it
        with open(os.path.join(ROOT, "index.html"), encoding="utf-8", newline="") as f:
            built = f.read()
        self.assertEqual(built, build_page.build(),
                         "index.html is stale: run /usr/bin/python3 tools/build_page.py")


if __name__ == "__main__":
    unittest.main()
