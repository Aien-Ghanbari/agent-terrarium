#!/usr/bin/env python3
"""Builds index.html from the sources in web/.

web/shell.html holds the page skeleton with two marker lines:
  <!-- build:css -->   replaced by every web/css/*.css, in name order
  <!-- build:js -->    replaced by every web/js/*.js, then every web/js/widgets/*.js,
                       each in name order (a widget file is picked up by being there)

index.html is the built page and stays committed (the Worker imports it, and
the Mac serves it). Run this after any change under web/:

  /usr/bin/python3 tools/build_page.py
"""

import glob
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "web")


def read(path):
    with open(path, encoding="utf-8", newline="") as f:
        return f.read()


def joined(*patterns):
    return "".join(read(p) for pattern in patterns for p in sorted(glob.glob(os.path.join(WEB, pattern))))


def build():
    """The page as a string."""
    page = read(os.path.join(WEB, "shell.html"))
    for marker, patterns in (("<!-- build:css -->\n", ("css/*.css",)),
                             ("<!-- build:js -->\n", ("js/*.js", "js/widgets/*.js"))):
        if page.count(marker) != 1:
            sys.exit("web/shell.html needs exactly one line: " + marker.strip())
        page = page.replace(marker, joined(*patterns))
    return page


def main():
    with open(os.path.join(ROOT, "index.html"), "w", encoding="utf-8", newline="") as f:
        f.write(build())
    print("index.html built")


if __name__ == "__main__":
    main()
