"""#EISS10: the anniversary year's posts (#1865, #2364).

Every 2027 #EISS10 post that can be written from data:

    launch       13 January: the anniversary itself
    throwback    one past edition a month, no post in June or August (#1853),
                 on the second Tuesday, and in January on the first free
                 weekday after the launch (15 January)
    board        "Meet the board", one member each Wednesday, from February
                 (Thursday is the weekly welcome's day, common.QUIET_WEEKDAYS)
    theme        "From the Anthology", one research theme a month

Figures come from src/_data/facts.js (#1864), never typed here. Captions are
English only.
"""
from __future__ import annotations

import datetime as dt
import json
import subprocess

from campaigns.common import MONTHS, REPO, SITE, long_date, next_free_weekday, nth_weekday, slugify  # noqa: F401

ID = "eiss10"
NAME = "#EISS10"
TAG = "#EISS10"
TRACKER = "#1871"
RESHARE: tuple[str, ...] = ()
ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"]


def load() -> dict:
    """Read the facts, board and themes through Node, as the site does."""
    js = """
    const facts = require('./src/_data/facts.js');
    const board = require('./src/_data/board.json');
    const pi = require('./src/_data/paperIndex.js');
    const t = require('./src/_data/atlasThemePages.js');
    const pages = typeof t === 'function' ? t() : t;
    const themes = pages.map(p => ({
      name: p.label.en, slug: p.slug, count: p.count, firstYear: p.firstYear,
      byYear: Object.fromEntries(pi.years.map(y => [y.year,
        pi.papers.filter(x => x.year === y.year && (x.theme || []).includes(p.name)).length])),
    }));
    console.log(JSON.stringify({facts, members: board.members, themes}));
    """
    out = subprocess.run(["node", "-e", js], cwd=REPO, check=True, capture_output=True, text=True)
    return json.loads(out.stdout)


# ---------- the year's plan ----------
LAUNCH = dt.date(2027, 1, 13)
# Month of 2027 -> edition year (2020 is the deferred one). #1853.
THROWBACKS = {1: 2017, 2: 2018, 3: 2019, 4: 2020, 5: 2021, 7: 2022, 9: 2023, 10: 2024, 11: 2025, 12: 2026}
THEME_MONTHS = [2, 3, 4, 5, 7, 9, 10, 11, 12]
LEADERSHIP = 3   # the first three board entries lead the launch post instead
# How a board role reads on a card and in a caption (decided 3 December 2026).
ROLE_LABELS = {"Board Member": "Member of the Board"}


def role_label(role: str) -> str:
    return ROLE_LABELS.get(role, role)


def role_in_sentence(role: str) -> str:
    """"Member of the Board" keeps its capitals mid-sentence, "Treasurer" does not."""
    return role_label(role) if role in ROLE_LABELS else role.lower()


def posts(data: dict) -> list[dict]:
    facts = data["facts"]
    eds = {e["year"]: e for e in facts["conferences"]["editions"]}
    a = facts["anthology"]
    out = []
    cities = len({e["city"] for e in eds.values() if e["year"] < 2027})

    out.append(dict(
        date=LAUNCH, kind="launch", slug="eiss-at-ten", title="EISS turns ten",
        card=dict(eyebrow="Since 13 January 2017", headline="Ten years of security studies in Europe",
                  lines=[f"{facts['conferences']['held']} conferences in {cities} cities, the tenth in Belgrade in June",
                         f"{a['papers']} papers by {a['authors']} authors in the Anthology"]),
        caption=(f"Ten years ago today, the first EISS conference opened at University Panthéon-Assas in Paris. "
                 f"Since then: {facts['conferences']['held']} conferences across Europe, {a['papers']} papers by {a['authors']} authors in the Anthology, "
                 f"and a COST Action, NetSec, that EISS co-founded. The tenth conference meets in Belgrade on 10–11 June 2027. "
                 f"Thank you to everyone who made the first ten years. {TAG}\n{SITE}/"),
        bluesky=f"Ten years ago today, the first EISS conference opened in Paris. {facts['conferences']['held']} conferences and {a['papers']} papers later, the tenth meets in Belgrade in June. {TAG} {SITE}/",
    ))

    for month, year in THROWBACKS.items():
        # Second Tuesday. In January the first free weekday after the launch:
        # one post a day, and no campaign post on a Thursday (decided 7 December 2026).
        date = next_free_weekday(LAUNCH + dt.timedelta(days=1)) if month == 1 else nth_weekday(2027, month, 1, 2)
        if year == 2020:
            out.append(dict(
                date=date, kind="throwback", slug="2020", title="Throwback: 2020, deferred",
                card=dict(eyebrow="Throwback · 2020", headline="The conference that waited a year",
                          lines=["Deferred by the pandemic", "Met in Lisbon, September 2021, in person and online"]),
                caption=(f"{TAG} throwback: 2020. The conference planned for that year was deferred by the pandemic. "
                         f"It met a year later in Lisbon, on 3–4 September 2021, in person and online.\n{SITE}/2020.html"),
                bluesky=f"{TAG} throwback: 2020, the conference that waited a year. It met in Lisbon in September 2021, in person and online. {SITE}/2020.html",
            ))
            continue
        e = eds[year]
        start = dt.date.fromisoformat(e["startDate"])
        when = f"{MONTHS[start.month - 1]} {start.year}"
        ago = 2027 - year
        # Some venues are only "City, Country" in conferences.js: say "in" for those.
        venue = ("the " if e["venue"].startswith(("University of", "Hertie")) else "") + e["venue"]
        at = f"in {e['city']}" if e["venue"] == f"{e['city']}, {e['country']}" else f"at {venue}"
        out.append(dict(
            date=date, kind="throwback", slug=str(year), title=f"Throwback: {e['city']} {year}",
            card=dict(eyebrow=f"Throwback · {ago} year{'s' if ago > 1 else ''} ago", headline=f"{e['city']} {year}",
                      lines=[f"The {ORDINALS[e['ordinal'] - 1]} annual conference", e["venue"] if at.startswith("at") else e["country"],
                             f"{e['papers']} papers, now in the Anthology"]),
            caption=(f"{TAG} throwback: {e['city']}, {when}. The {ORDINALS[e['ordinal'] - 1]} annual conference met {at}. "
                     f"{e['papers']} of its papers are in the Anthology.\n{SITE}/{year}.html"),
            bluesky=f"{TAG} throwback: {e['city']}, {year}, the {ORDINALS[e['ordinal'] - 1]} annual conference. {e['papers']} of its papers are in the Anthology. {SITE}/{year}.html",
        ))

    # A member who has left or is leaving (formerMember, or any roleEndDate,
    # which the offboarding sets from the lifecycle sheet) gets no post.
    # Board members have no end date otherwise. The later members move up a week.
    board = [m for m in data["members"] if not m.get("formerMember") and not m.get("roleEndDate")][LEADERSHIP:]
    for i, m in enumerate(board):
        date = nth_weekday(2027, 2, 2, 1) + dt.timedelta(weeks=i)   # Wednesdays from 3 February
        where = ", ".join(x for x in (m.get("position"), m.get("institution")) if x)
        out.append(dict(
            date=date, kind="board", slug=m.get("slug") or slugify(m["name"]), title=f"Meet the board: {m['name']}",
            card=dict(eyebrow="Meet the board", headline=m["name"], lines=[role_label(m["role"]), where], photo=m.get("photo")),
            member=m["name"],
            caption=f"{TAG} Meet the board: {m['name']}, {role_in_sentence(m['role'])} of EISS. {where}.\n{SITE}/board.html",
            bluesky=f"{TAG} Meet the board: {m['name']}, {where}. {SITE}/board.html",
        ))

    themes = sorted(data["themes"], key=lambda t: -t["count"])
    for month, t in zip(THEME_MONTHS, themes):
        date = nth_weekday(2027, month, 1, 4)   # fourth Tuesday
        url = f"{SITE}/anthology-atlas/theme/{t['slug']}.html"
        out.append(dict(
            date=date, kind="theme", slug=t["slug"], title=f"From the Anthology: {t['name']}",
            card=dict(eyebrow="From the Anthology", headline=t["name"],
                      lines=[f"{t['count']} papers since {t['firstYear']}"], bars=t["byYear"]),
            caption=f"{TAG} From the Anthology: {t['count']} papers on “{t['name']}” have been presented at EISS conferences since {t['firstYear']}. Explore them in the Atlas.\n{url}",
            bluesky=f"{TAG} From the Anthology: {t['count']} papers on “{t['name']}” since {t['firstYear']}. {url}",
        ))
    return sorted(out, key=lambda p: (p["date"], p["kind"]))
