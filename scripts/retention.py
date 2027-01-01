"""Public lesson visibility. Never remove source files or local learner data."""

import json
import re
from dataclasses import dataclass
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo


FROZEN_DATES = frozenset({"2026-07-31", "2026-08-03", "2026-08-11"})
DAY = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")


@dataclass(frozen=True)
class Policy:
    unpublished: frozenset[str]
    days: int | None
    today: date

    def reason(self, slug):
        if slug in FROZEN_DATES:
            return "frozen"
        if slug in self.unpublished:
            return "unpublished"
        if self.days is not None and (self.today - date.fromisoformat(slug)).days >= self.days:
            return "expired"
        return ""


def read_policy(root: Path, *, today=None, after_days=None):
    path = root / "config/retention.json"
    cfg = json.loads(path.read_text()) if path.exists() else {}
    if not isinstance(cfg, dict) or set(cfg) - {"unpublished", "unpublish_after_days"}:
        raise ValueError(f"{path}: invalid retention configuration")
    hidden = cfg.get("unpublished", [])
    if not isinstance(hidden, list) or not all(isinstance(s, str) and DAY.fullmatch(s) for s in hidden):
        raise ValueError(f"{path}: unpublished must be an array of YYYY-MM-DD dates")
    for slug in hidden:
        date.fromisoformat(slug)
        if slug in FROZEN_DATES:
            raise ValueError(f"{path}: frozen manual page {slug} must be managed separately")
    days = cfg.get("unpublish_after_days") if after_days is None else after_days
    if days is not None and (type(days) is not int or days <= 0):
        raise ValueError("unpublish_after_days must be a positive integer or null")
    return Policy(frozenset(hidden), days, today or datetime.now(ZoneInfo("Europe/Berlin")).date())
