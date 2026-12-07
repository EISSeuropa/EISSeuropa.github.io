#!/usr/bin/env python3
"""Check the social media campaign posts before they are approved (#2364, #2374).

Reads data/campaign-posts.json and reports every entry not yet posted that
cannot go out as it is. An entry fails when:

    its date falls on a weekend (the weekday run would post it on Monday),
      or has passed (it would post at once, on the next run);
    a field is missing, or its text holds a placeholder ([...], TODO, TBC,
      TBD, DATE, XX);
    its Bluesky text is over 300 characters, or its LinkedIn text over 3,000;
    its card is missing or is not 1200 x 1200 pixels;
    a link to eiss-europa.com points to no page in the built site (_site/,
      checked when it exists);
    it is no longer in its campaign's plan, or its text differs from what
      scripts/make-campaign-posts.py writes today from the site's data
      (a figure changed, a board member left or changed title);
    a "Meet the board" card has no photo on file;
    it shares its date with another post, of the same campaign or another
      (one post a day on each account, decided 7 December 2026), or falls
      on a Thursday, the EISS weekly welcome's day (a last-day countdown,
      tied to its deadline, is let through);
    a page it is to be reshared by (`reshare`) is missing from
      data/social-accounts.json or has no LinkedIn organisation.

An entry with no `campaign` field is #EISS10's.

It also checks the news items in src/_data/news.json not yet posted (one post
a day, #2390). An item fails when its date has a campaign post (an approved
entry, or a post in a campaign's plan), or when it is dated today or earlier,
so posts at its merge, and today has a campaign post. Set social.urgent on an
item to post it on a campaign day all the same. social-post.py holds a news
item on a campaign day too, so a merge on one waits for the next free day.

Usage:
    python3 scripts/check-campaign-posts.py               # report, exit 1 on a failure
    python3 scripts/check-campaign-posts.py --warn-only   # report, always exit 0
    python3 scripts/check-campaign-posts.py --markdown --from 2027-02-01 --to 2027-02-28

Build sanity runs it strictly on a PR that changes data/campaign-posts.json,
and as a warning on every other PR. The monthly PR from social-queue.yml
carries its report at the top of the body.
"""
from __future__ import annotations

import argparse
import datetime as dt
import importlib.util
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CAMPAIGN_JSON = ROOT / "data" / "campaign-posts.json"
LEDGER = ROOT / "data" / "social-posted.json"
SITE_DIR = ROOT / "_site"
SITE = "https://eiss-europa.com"
BLUESKY_LIMIT = 300
LINKEDIN_LIMIT = 3000
FIELDS = ("date", "kind", "slug", "title", "linkedin", "bluesky", "image", "imageAlt")
PLACEHOLDER = re.compile(r"\[[^\]]*\]|\bTODO\b|\bTBC\b|\bTBD\b|\bDATE\b|\bXX+\b")
URL = re.compile(r"https?://[^\s\]\)]+")


def _generator():
    spec = importlib.util.spec_from_file_location("make_campaign_posts", ROOT / "scripts" / "make-campaign-posts.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _posted() -> set[str]:
    if not LEDGER.exists():
        return set()
    return set(json.loads(LEDGER.read_text(encoding="utf-8")).get("posted", []))


def _was_posted(key: str, posted: set[str]) -> bool:
    return key in posted or any(k.startswith(key + "#") for k in posted)


def _page_exists(url: str) -> bool:
    path = url[len(SITE):].split("#")[0].split("?")[0] or "/"
    target = SITE_DIR / path.lstrip("/")
    return target.is_file() or (target / "index.html").is_file()


def _card_size(path: Path) -> tuple[int, int] | None:
    """The card's size, (0, 0) when it is not a readable image, None without Pillow."""
    try:
        from PIL import Image
    except ImportError:
        return None
    try:
        with Image.open(path) as im:
            return im.size
    except Exception:  # noqa: BLE001 (any unreadable file is a problem to report)
        return (0, 0)


def _social_post():
    spec = importlib.util.spec_from_file_location("social_post_for_check", ROOT / "scripts" / "social-post.py")
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod   # @dataclass resolves its module through sys.modules
    spec.loader.exec_module(mod)
    return mod


def news_problems(news: list[dict], days: dict[str, str], posted: set[str], today: dt.date) -> list[tuple[str, str]]:
    """(label, problem) for each news item not yet posted that would share a
    day with a campaign post. `days` maps a date to the campaign post on it."""
    sp = _social_post()
    out = []
    for it in news:
        if not (it.get("date") and it.get("title")):
            continue
        social = sp._social(it)
        if social.get("skip") or social.get("urgent") or _was_posted(sp.item_key(it), posted):
            continue
        label = f"news {it['date']} {it['title']}"
        if it["date"] > today.isoformat():
            if it["date"] in days:
                out.append((label, f"its date has a campaign post ({days[it['date']]}). One post a day: date it to "
                                   "another weekday, or set social.urgent"))
        elif today.isoformat() in days:
            out.append((label, f"it posts at its merge, and today has a campaign post ({days[today.isoformat()]}). "
                               "Merge it another day, date it to a free weekday, or set social.urgent"))
    return out


def _campaign(e: dict) -> str:
    return e.get("campaign") or "eiss10"


def _accounts() -> dict:
    path = ROOT / "data" / "social-accounts.json"
    return json.loads(path.read_text(encoding="utf-8")).get("accounts", {}) if path.exists() else {}


def check(entries: list[dict], plan: dict | None, posted: set[str], today: dt.date,
          start: str = "", end: str = "", accounts: dict | None = None) -> list[tuple[str, str]]:
    """(entry label, problem) for each problem found. plan maps (campaign,
    date, kind, slug) to the generator's post. None skips that comparison."""
    problems = []
    accounts = _accounts() if accounts is None else accounts
    by_day: dict[str, list[dict]] = {}
    for e in entries:
        if e.get("date") and not _was_posted(f"campaign::{e['date']}::{e.get('slug')}", posted):
            by_day.setdefault(e["date"], []).append(e)
    for e in entries:
        label = f"{e.get('date', '?')} {e.get('title') or e.get('slug', '?')}"
        if start and str(e.get("date", "")) < start or end and str(e.get("date", "")) > end:
            continue
        missing = [f for f in FIELDS if not e.get(f)]
        if missing:
            problems.append((label, f"missing {', '.join(missing)}"))
            continue
        key = f"campaign::{e['date']}::{e['slug']}"
        if _was_posted(key, posted):
            continue
        try:
            day = dt.date.fromisoformat(e["date"])
        except ValueError:
            problems.append((label, f"date {e['date']!r} is not YYYY-MM-DD"))
            continue
        if day.weekday() >= 5:
            problems.append((label, "falls on a weekend: the weekday run would post it on the Monday"))
        if day.weekday() == 3 and not str(e.get("slug", "")).startswith("today-"):
            problems.append((label, "falls on a Thursday, the day of the EISS weekly welcome and goodbye. "
                                    "Move it to another weekday"))
        if day < today:
            problems.append((label, "its date has passed: it would go out at once. Regenerate the month or delete the entry"))
        for field in ("linkedin", "bluesky", "title", "imageAlt"):
            hit = PLACEHOLDER.search(e[field])
            if hit:
                problems.append((label, f"{field} holds a placeholder: {hit.group(0)!r}"))
        if len(e["bluesky"]) > BLUESKY_LIMIT:
            problems.append((label, f"Bluesky text is {len(e['bluesky'])} characters, over {BLUESKY_LIMIT}"))
        if len(e["linkedin"]) > LINKEDIN_LIMIT:
            problems.append((label, f"LinkedIn text is {len(e['linkedin'])} characters, over {LINKEDIN_LIMIT}"))
        card = ROOT / e["image"]
        if not card.is_file():
            problems.append((label, f"card {e['image']} is missing"))
        else:
            size = _card_size(card)
            if size == (0, 0):
                problems.append((label, "card is not a readable image"))
            elif size and size != (1200, 1200):
                problems.append((label, f"card is {size[0]} x {size[1]}, not 1200 x 1200"))
        if SITE_DIR.is_dir():
            for url in {u.rstrip(".,;") for u in URL.findall(e["linkedin"] + " " + e["bluesky"])}:
                if url.startswith(SITE) and not _page_exists(url):
                    problems.append((label, f"link {url} points to no page on the site"))
        others = [o for o in by_day.get(e["date"], []) if o is not e]
        if others:
            names = ", ".join(sorted(f"{_campaign(o)} {o.get('kind')} {o.get('slug')}" for o in others))
            problems.append((label, f"another post ({names}) goes out on the same day. One post a day: "
                                    "move one of them"))
        for page in e.get("reshare") or []:
            if not str((accounts.get(page) or {}).get("linkedin") or "").startswith("urn:li:organization:"):
                problems.append((label, f"reshare page {page!r} has no LinkedIn organisation in data/social-accounts.json"))
        if plan is not None:
            p = plan.get((_campaign(e), e["date"], e["kind"], e["slug"]))
            if p is None:
                problems.append((label, "no longer in the campaign plan (a board member left, or the schedule changed). "
                                        "Regenerate the month or delete the entry"))
            else:
                if p["caption"] != e["linkedin"] or p["bluesky"] != e["bluesky"]:
                    problems.append((label, "text differs from the site's current data (a figure, a name or a title "
                                            "changed). Regenerate the month"))
                photo = (p.get("card") or {}).get("photo")
                if e["kind"] == "board" and not (photo and (ROOT / "src" / photo.lstrip("/")).is_file()):
                    problems.append((label, "no photo on file for this board member"))
    return problems


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--warn-only", action="store_true", help="always exit 0")
    ap.add_argument("--markdown", action="store_true", help="write the report as Markdown for a PR body")
    ap.add_argument("--from", dest="start", default="", help="only entries on or after YYYY-MM-DD")
    ap.add_argument("--to", dest="end", default="", help="only entries on or before YYYY-MM-DD")
    ap.add_argument("--no-plan", action="store_true", help="skip the comparison with the generator (needs Node)")
    args = ap.parse_args()

    entries = json.loads(CAMPAIGN_JSON.read_text(encoding="utf-8")) if CAMPAIGN_JSON.exists() else []
    plan = None
    days = {e["date"]: f"{_campaign(e)} {e.get('slug')}" for e in entries if e.get("date")}
    if not args.no_plan:
        gen = _generator()
        plan = {}
        for cid in gen.CAMPAIGN_IDS:
            for p in gen.plan(cid):
                plan[(cid, p["date"].isoformat(), p["kind"], p["slug"])] = p
                days.setdefault(p["date"].isoformat(), f"{cid} {p['slug']}")
    today = dt.datetime.now(dt.timezone.utc).date()
    problems = check(entries, plan, _posted(), today, args.start, args.end)
    news_file = ROOT / "src" / "_data" / "news.json"
    news = json.loads(news_file.read_text(encoding="utf-8")) if news_file.exists() else []
    problems += news_problems(news if isinstance(news, list) else [], days, _posted(), today)

    if args.markdown:
        if problems:
            print(f"> [!CAUTION]\n> **{len(problems)} problem(s): do not merge.** The Build sanity check fails "
                  "until each is fixed.\n")
            for label, what in problems:
                print(f"- **{label}**: {what}")
        else:
            print("> [!NOTE]\n> The campaign check found no problem in these posts.")
    else:
        for label, what in problems:
            print(f"{label}: {what}")
        print(f"Campaign check: {len(entries)} entries, {len(problems)} problem(s).")
    return 1 if problems and not args.warn_only else 0


if __name__ == "__main__":
    sys.exit(main())
