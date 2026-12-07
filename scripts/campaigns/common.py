"""Helpers shared by the campaign modules (scripts/campaigns/*.py, #2374)."""
from __future__ import annotations

import datetime as dt
import re
import unicodedata
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent.parent
SITE = "https://eiss-europa.com"
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August",
          "September", "October", "November", "December"]


def slugify(name: str) -> str:
    plain = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", plain.lower()).strip("-")


def long_date(d: dt.date) -> str:
    return f"{d.day} {MONTHS[d.month - 1]} {d.year}"


def nth_weekday(year: int, month: int, weekday: int, n: int) -> dt.date:
    d = dt.date(year, month, 1)
    d += dt.timedelta(days=(weekday - d.weekday()) % 7)
    return d + dt.timedelta(weeks=n - 1)


# Weekdays no campaign post takes (decided 7 December 2026): Thursday is the
# EISS weekly welcome and goodbye (team-welcome.yml). NetSec's reshares of
# ESSC posts do not count against its own Tuesday and Wednesday posts.
QUIET_WEEKDAYS = frozenset({3})


def belvedere_day(d: dt.date) -> bool:
    """The first Tuesday of a month, the day a Belvedere post goes out
    (docs/belvedere-pipeline.md, #2349)."""
    return d.weekday() == 1 and d.day <= 7


def is_free_weekday(d: dt.date) -> bool:
    """A weekday a campaign post may take: not a weekend, not a quiet day."""
    return d.weekday() < 5 and d.weekday() not in QUIET_WEEKDAYS


def next_free_weekday(d: dt.date) -> dt.date:
    """d, or the first free weekday after it."""
    while not is_free_weekday(d):
        d += dt.timedelta(days=1)
    return d


def previous_weekday(d: dt.date) -> dt.date:
    """d, or the Friday before it when d falls on a weekend."""
    while d.weekday() >= 5:
        d -= dt.timedelta(days=1)
    return d
