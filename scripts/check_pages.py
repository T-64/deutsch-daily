"""Check the public Pages deployment separately from generation and git push."""
import os
import re
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import urlopen
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://t-64.github.io/deutsch-daily/"
PUBLIC_PAGE = re.compile(r"docs/(?:index|archive|open|\d{4}-\d{2}-\d{2}(?:-20uhr)?)\.html")
STATUS = re.compile(r"^(pending|unavailable|failed|skip|unchanged|generate|not publishable): (\d{4}-\d{2}-\d{2})\b")


def matches(url, expected):
    try:
        with urlopen(url, timeout=8) as response:
            return expected is not None and response.read(len(expected) + 1) == expected
    except HTTPError as exc:
        return expected is None and exc.code in (404, 410)
    except (OSError, URLError):
        return False


def verify(paths, revision, timeout=180):
    waiting = {}
    for path in paths:
        if PUBLIC_PAGE.fullmatch(path):
            file = ROOT / path
            waiting[file.name] = file.read_bytes() if file.exists() else None
    deadline = time.monotonic() + timeout
    attempt = 0
    while waiting:
        for name, body in list(waiting.items()):
            if matches(f"{BASE}{name}?check={revision}-{attempt}", body):
                del waiting[name]
            if time.monotonic() >= deadline:
                return sorted(waiting)
        if waiting:
            time.sleep(15)
            attempt += 1
    return []


def summary(log):
    result = {}
    for line in log.splitlines():
        match = STATUS.match(line)
        if match:
            state, day = match.groups()
            result[day] = state
    return [f"- {day} · {state}" for day, state in sorted(result.items())]


def main():
    before = os.environ["BEFORE_UPDATE"]
    head = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    changes = subprocess.check_output(["git", "diff", "--name-only", before, head, "--", "docs"],
                                      cwd=ROOT, text=True).splitlines()
    now = datetime.now(ZoneInfo("Europe/Berlin"))
    report = [f"### Deutsch Daily · {now:%Y-%m-%d %H:%M %Z}", *summary(Path(sys.argv[1]).read_text())]
    waiting = verify(changes, head)
    if waiting:
        report.append("**Pages not confirmed** · " + ", ".join(waiting))
    elif any(PUBLIC_PAGE.fullmatch(path) for path in changes):
        report.append(f"Pages verified · {head[:8]}")
    else:
        report.append("No changed public pages to verify.")
    with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as out:
        print("\n".join(report), file=out)
    return int(bool(waiting))


if __name__ == "__main__":
    sys.exit(main())
