"""Your open pull requests and their checks, through the GitHub CLI (`gh`).
Nothing is asked until `set-github on`. Two `gh` calls per read: one search for
the open pull requests, then one GraphQL call that holds every one's check
summary (cheaper than `gh pr checks` once per pull request). No link is kept:
the page shows names only."""

import json
import os
import shutil
import subprocess
import time

EVERY = 5 * 60         # seconds between reads
WHEN_EMPTY = 60        # off, or gh missing or signed out: look again after this long
WHEN_FAILED = 5 * 60

KEEP = 10              # most pull requests sent to the page
TIMEOUT = 25           # seconds for one gh call
PATHS = ("/opt/homebrew/bin", "/usr/local/bin", "/usr/bin")

SEARCH = ["search", "prs", "--author=@me", "--state=open", "--sort=updated",
          "--json", "repository,number,title,updatedAt", "--limit", str(KEEP)]

# what the config shows when the widget is hidden (None while it works or is off)
_reason = None

BAD_RUN = ("FAILURE", "TIMED_OUT", "STARTUP_FAILURE", "ACTION_REQUIRED", "CANCELLED")
BAD_STATUS = ("FAILURE", "ERROR")
WAITING_STATUS = ("PENDING", "EXPECTED")


def reason():
    return _reason


def find_gh():
    """The gh program: on PATH, or in the usual places (launchd's PATH is small)."""
    found = shutil.which("gh") or shutil.which("gh", path=os.pathsep.join(PATHS))
    return found


def run_gh(gh, args):
    """(exit code, stdout, stderr) of one gh call. Raises on a timeout."""
    env = dict(os.environ, GH_PROMPT_DISABLED="1", NO_COLOR="1", GH_NO_UPDATE_NOTIFIER="1")
    p = subprocess.run([gh] + args, capture_output=True, timeout=TIMEOUT, env=env)
    return p.returncode, p.stdout.decode("utf-8", "replace"), p.stderr.decode("utf-8", "replace")


def signed_out(err):
    e = err.lower()
    return "gh auth login" in e or "gh_token" in e or "not logged in" in e or "authentication" in e


def parse_search(text):
    """[{repo, number, title, updated}] from `gh search prs --json ...`, newest first."""
    out = []
    for p in json.loads(text):
        repo = p.get("repository") or {}
        name = repo.get("name") or (repo.get("nameWithOwner") or "").split("/")[-1]
        if not name or not isinstance(p.get("number"), int):
            continue
        out.append({"repo": name, "full": repo.get("nameWithOwner") or "", "number": p["number"],
                    "title": str(p.get("title") or ""), "updated": str(p.get("updatedAt") or "")})
    out.sort(key=lambda p: p["updated"], reverse=True)
    return out[:KEEP]


def query(prs):
    """One GraphQL query asking for every pull request's last commit's checks."""
    parts = []
    for i, p in enumerate(prs):
        owner, _, name = p["full"].partition("/")
        parts.append('p%d: repository(owner: %s, name: %s) { pullRequest(number: %d) { commits(last: 1) '
                     '{ nodes { commit { statusCheckRollup { contexts(first: 100) { nodes { __typename '
                     '... on CheckRun { status conclusion } ... on StatusContext { state } } } } } } } } }'
                     % (i, json.dumps(owner), json.dumps(name), p["number"]))
    return "query { %s }" % " ".join(parts)


def summarise(nodes):
    """('pass' | 'running' | 'failed' | 'none', failed count) for a list of check nodes."""
    failed = running = total = 0
    for n in nodes or []:
        if not isinstance(n, dict):
            continue
        total += 1
        if n.get("__typename") == "StatusContext":
            s = n.get("state")
            if s in BAD_STATUS:
                failed += 1
            elif s in WAITING_STATUS:
                running += 1
        else:
            if n.get("status") != "COMPLETED":
                running += 1
            elif n.get("conclusion") in BAD_RUN:
                failed += 1
    if failed:
        return "failed", failed
    if running:
        return "running", 0
    return ("pass" if total else "none"), 0


def parse_checks(text, count):
    """One (state, failed) per pull request, in the order asked, from the GraphQL answer."""
    data = (json.loads(text).get("data") or {})
    out = []
    for i in range(count):
        try:
            commit = data["p%d" % i]["pullRequest"]["commits"]["nodes"][0]["commit"]
            nodes = commit["statusCheckRollup"]["contexts"]["nodes"]
        except (KeyError, IndexError, TypeError):
            nodes = []
        out.append(summarise(nodes))
    return out


def build(prs, checks, now=None):
    items = []
    for p, (state, failed) in zip(prs, checks):
        items.append({"repo": p["repo"], "number": p["number"], "title": p["title"],
                      "checks": state, "failed": failed, "updated": p["updated"]})
    return {"items": items, "t": time.time() if now is None else now}


def read(config, run=None, gh=None):
    """The pull requests dict, or None when the widget is off, or gh is missing or signed out
    (reason() then says why). Other failures raise, so the runner tries again sooner."""
    global _reason
    if not config.get("github"):
        _reason = None
        return None
    gh = gh or find_gh()
    if not gh:
        _reason = "The GitHub CLI (gh) is not installed."
        return None
    run = run or (lambda args: run_gh(gh, args))
    code, out, err = run(SEARCH)
    if code != 0:
        if signed_out(err):
            _reason = "gh is signed out. Run: gh auth login"
            return None
        raise RuntimeError("gh search failed (%d)" % code)
    _reason = None
    prs = parse_search(out)
    if not prs:
        return build([], [])
    code, out, err = run(["api", "graphql", "-f", "query=" + query(prs)])
    if code != 0:
        raise RuntimeError("gh graphql failed (%d)" % code)
    return build(prs, parse_checks(out, len(prs)))
