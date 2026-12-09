"""ESSC 2027: the posts before the 10th European Security Studies Conference (#2374).

Decided on 3 December 2026. The campaign runs from the week before the call
closes to 9 June 2027, the day before the conference. Posts during the
Training School and the conference are made by hand. Each LinkedIn post
mentions @NetSec, and NetSec's page reshares it (RESHARE). Every post is
written from the site's data:

    panel           the call's closed panels, one a weekday, ending the day
                    before proposals close (cfp.themes in conferences.js),
                    skipping days that already have a post
    countdown       one week before, and on the day of, each public deadline
                    in the EISS dates (site.js keyDates: proposals,
                    registration), and one week before the conference
    training-school the day before the NetSec Training School opens
                    (netsec-cost.eu/data/training-school.json)

One post a day across all campaigns, and none on a Thursday, the weekly
welcome's day (decided 7 December 2026): the countdowns and the Training
School post are placed first, and the panels fill the free weekdays before
the call closes, skipping Thursdays, the first Tuesday of a month (Belvedere's
day) and the days of the other campaigns' posts (OTHER_CAMPAIGNS). A last-day
countdown keeps its date.

Phase 2, the open panels once the programme is known, and practical
information for participants, follow when their data exists (#2374).
"""
from __future__ import annotations

import datetime as dt
import json
import re
import subprocess
import urllib.request

from campaigns.common import REPO, SITE, belvedere_day, is_free_weekday, long_date, previous_weekday

ID = "essc2027"
NAME = "ESSC 2027"
TAG = "#ESSC2027"
TRACKER = "#2374"
RESHARE: tuple[str, ...] = ("NetSec",)
LAST_DAY = dt.date(2027, 6, 9)   # the day before the conference: then posts are made by hand
# NetSec's published file, then the same file in its repository.
TRAINING_SCHOOL_JSON = ("https://netsec-cost.eu/data/training-school.json",
                        "https://raw.githubusercontent.com/EISSeuropa/netsec.github.io/main/data/training-school.json")
PAGE = f"{SITE}/2027.html"
# Key dates worth a public countdown. Internal ones (decisions, papers due to
# chairs) are not.
PUBLIC_DEADLINE = re.compile(r"proposals due|registration", re.I)
ORGANISERS = "Organised by @NetSec, EISS and the University of Belgrade's Faculty of Political Science."
# The submission deadline's time on Indico (event 25, Europe/Belgrade time zone):
# 23:59 on the closing day. Belgrade is on CET in January.
DEADLINE_TIME = "23:59 CET"
# Campaigns whose post days this one keeps clear of (one post a day).
OTHER_CAMPAIGNS = ("eiss10",)


def load() -> dict:
    """The 2027 conference and the EISS key dates through Node, as the site
    reads them, and the Training School from NetSec's published data."""
    js = """
    const c = require('./src/_data/conferences.js');
    const all = Array.isArray(c) ? c : (c.conferences || Object.values(c));
    const conf = all.find(x => x && x.year === 2027);
    const site = require('./src/_data/site.js');
    console.log(JSON.stringify({conf, keyDates: site.keyDates || []}));
    """
    out = subprocess.run(["node", "-e", js], cwd=REPO, check=True, capture_output=True, text=True)
    data = json.loads(out.stdout)
    data["school"] = _training_school(2027)
    data["busy"] = sorted({str(p["date"]) for p in _other_posts()})
    return data


def _other_posts() -> list[dict]:
    import importlib
    out = []
    for cid in OTHER_CAMPAIGNS:
        mod = importlib.import_module(f"campaigns.{cid}")
        out += mod.posts(mod.load())
    return out


def _training_school(year: int) -> dict:
    errors = []
    for url in TRAINING_SCHOOL_JSON:
        try:
            with urllib.request.urlopen(url, timeout=30) as r:
                editions = json.load(r).get("editions", [])
            return next((e for e in editions if e.get("year") == year), {})
        except (OSError, ValueError) as e:
            errors.append(f"{url}: {e}")
    # Not silent: without it the plan would drop the Training School post.
    raise SystemExit("could not read NetSec's training-school.json: " + " | ".join(errors))


def _en(v) -> str:
    return v.get("en", "") if isinstance(v, dict) else (v or "")


def _weekdays_before(day: dt.date, n: int, taken: set[dt.date] = frozenset()) -> list[dt.date]:
    """The n free weekdays before day, earliest first."""
    out, d = [], day
    while len(out) < n:
        d -= dt.timedelta(days=1)
        if is_free_weekday(d) and not belvedere_day(d) and d not in taken:
            out.append(d)
    return sorted(out)


def _free_weekday(d: dt.date, taken: set[dt.date]) -> dt.date:
    """d, or the nearest free weekday before it."""
    d = previous_weekday(d)
    while d in taken or not is_free_weekday(d) or belvedere_day(d):
        d = previous_weekday(d - dt.timedelta(days=1))
    return d


def posts(data: dict) -> list[dict]:
    conf, cfp = data["conf"], data["conf"]["cfp"]
    closes = dt.date.fromisoformat(cfp["closes"])
    opens = dt.date.fromisoformat(conf["startDate"])
    dates = _en(conf["dates"])
    out = []
    taken = {dt.date.fromisoformat(d) for d in data.get("busy", [])}

    def place(post: dict, exact: bool = False) -> None:
        """Add a post on its date, or on the nearest free weekday before it.
        A last-day post keeps its date (exact), and the check reports a clash."""
        if not exact:
            post["date"] = _free_weekday(post["date"], taken)
        taken.add(post["date"])
        out.append(post)

    submit = cfp.get("submitUrl") or ""
    for k in data["keyDates"]:
        if not PUBLIC_DEADLINE.search(k.get("label", "")):
            continue
        day = dt.date.fromisoformat(k["date"])
        label = k["label"].rstrip(".")
        proposals = day == closes
        due = f"{long_date(day)}, {DEADLINE_TIME}" if proposals else long_date(day)
        for when, slug, eyebrow in (
            (previous_weekday(day - dt.timedelta(days=7)), "one-week", "One week left"),
            (day, "today", "Last day"),
        ):
            if when.weekday() >= 5:
                continue
            if proposals:
                lead = ("One week left to submit panel, poster and paper proposals for ESSC 2027. "
                        f"They are due on Indico by {due}." if slug == "one-week" else
                        "Today is the last day to submit panel, poster and paper proposals for ESSC 2027. "
                        f"They are due on Indico by {DEADLINE_TIME} today.")
                short = ("One week left to submit ESSC 2027 proposals on Indico: "
                         f"due {due}." if slug == "one-week" else
                         f"Last day to submit ESSC 2027 proposals on Indico: due by {DEADLINE_TIME} today.")
                cta = f"Submit your proposal: {submit}\nMore information: {PAGE}"
            else:
                lead = (f"One week left. {label} by {due}." if slug == "one-week" else
                        f"Today is the last day. {label} by {due}.")
                short = f"{lead} ESSC 2027."
                cta = f"More information: {PAGE}"
            place(dict(
                date=when, kind="countdown", slug=f"{slug}-{k['date']}", title=f"ESSC 2027: {eyebrow.lower()}, {label}",
                card=dict(eyebrow=f"ESSC 2027 · {eyebrow}", headline=label, lines=[due, f"Belgrade, {dates}"]),
                caption=(f"{lead} The 10th European Security Studies Conference meets in Belgrade on {dates}. "
                         f"{ORGANISERS}\n\n{cta}\n{TAG}"),
                bluesky=f"{short} {TAG} {PAGE}",
            ), exact=slug == "today")

    week_before = previous_weekday(opens - dt.timedelta(days=7))
    place(dict(
        date=week_before, kind="countdown", slug="one-week-to-belgrade", title="ESSC 2027: one week to Belgrade",
        card=dict(eyebrow="ESSC 2027 · One week to go", headline="The 10th conference opens in Belgrade",
                  lines=[dates, _en(conf["venue"])]),
        caption=(f"One week to Belgrade. The 10th European Security Studies Conference opens on {long_date(opens)} "
                 f"at the {_en(conf['venue'])}. {ORGANISERS}\n\nMore information: {PAGE}\n{TAG}"),
        bluesky=f"One week to Belgrade: the 10th European Security Studies Conference opens on {long_date(opens)}. {TAG} {PAGE}",
    ))

    school = data.get("school")
    if school and school.get("start"):
        start = dt.date.fromisoformat(school["start"])
        host, when = _en(school.get("host")), _en(school.get("dates"))
        cohort = f" {school['cohort']} early-career researchers take part." if school.get("cohort") else ""
        place(dict(
            date=previous_weekday(start - dt.timedelta(days=1)), kind="training-school", slug="opens",
            title="ESSC 2027: the NetSec Training School opens",
            card=dict(eyebrow="ESSC 2027 · NetSec Training School", headline="The Training School opens tomorrow",
                      lines=[when, host]),
            caption=(f"The NetSec Training School opens tomorrow in Belgrade, {when}, at the {host}.{cohort} "
                     f"Its participants also take part in the 10th European Security Studies Conference on "
                     f"{dates}. {ORGANISERS} {TAG}\n"
                     "https://netsec-cost.eu/summer-school.html"),
            bluesky=(f"The NetSec Training School opens tomorrow in Belgrade, {when}, with ESSC 2027 on {dates} as part of it. "
                     f"{TAG} https://netsec-cost.eu/summer-school.html"),
        ))

    themes = cfp.get("themes") or []
    for i, (day, t) in enumerate(zip(_weekdays_before(closes, len(themes), taken), themes), start=1):
        title, chair, summary = _en(t["title"]), t.get("chair", ""), _en(t.get("summary"))
        chaired = f", chaired by {chair}" if chair else ""
        place(dict(
            date=day, kind="panel", slug=f"closed-{i}", title=f"ESSC 2027 call, closed panel {i}: {title}",
            card=dict(eyebrow=f"ESSC 2027 call · Closed panel {i} of {len(themes)}", headline=title,
                      lines=[f"Chair: {chair}" if chair else "",
                             f"Paper proposals for this panel due {long_date(closes)}, {DEADLINE_TIME}"]),
            caption=(f"ESSC 2027 call, closed panel {i} of {len(themes)}: “{title}”{chaired}."
                     + (f" {summary}" if summary else "") + "\n\n"
                     f"Paper proposals for this panel are due on Indico by {long_date(closes)}, {DEADLINE_TIME}. "
                     f"The 10th European Security Studies Conference meets in Belgrade on {dates}. {ORGANISERS}\n\n"
                     f"Submit your paper proposal: {cfp.get('submitUrl') or PAGE}\nMore information: {PAGE}\n{TAG}"),
            bluesky=(f"ESSC 2027 call, closed panel {i}/{len(themes)}: “{title}”{chaired}. "
                     f"Paper proposals for this panel due {long_date(closes)}. {TAG} {PAGE}"),
        ), exact=True)

    first = min((p["date"] for p in out if p["kind"] == "panel"), default=closes)
    return sorted((p for p in out if first <= p["date"] <= LAST_DAY), key=lambda p: (p["date"], p["kind"]))


def todos(data: dict) -> list[dict]:
    """Open items for the dashboard's Social media tab (#2392): what the plan
    cannot write yet, and the posts made by hand. Each is {key, date, dates?}:
    the tab words each key in English, French and German, and the date is
    when it matters (None when it has none)."""
    out = []
    if not any("registration" in k.get("label", "").lower() for k in data["keyDates"]):
        out.append(dict(key="essc-registration", date=None))
    decisions = next((k["date"] for k in data["keyDates"] if k.get("label", "").lower().startswith("decisions")), None)
    out.append(dict(key="essc-phase2", date=decisions))
    school = data.get("school") or {}
    out.append(dict(key="essc-by-hand", date=school.get("start") or data["conf"]["startDate"],
                    end=data["conf"]["endDate"]))
    return out
