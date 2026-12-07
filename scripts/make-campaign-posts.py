#!/usr/bin/env python3
"""Generate social media campaign posts from the site's data (#1865, #2364, #2374).

Each campaign is a module in scripts/campaigns/ with its own post plan,
hashtag and NetSec reshare setting. This script renders their posts as
1200 x 1200 cards in the EISS design system (#EISS10 version) with a LinkedIn
caption and a Bluesky caption (300 characters at most), writes them for
posting, and builds the monthly approval PR's body.

    eiss10      #EISS10, the anniversary year (scripts/campaigns/eiss10.py)
    essc2027    ESSC 2027 in Belgrade (scripts/campaigns/essc2027.py)

Usage
-----
    python3 scripts/make-campaign-posts.py --schedule --month 2027-02 [--campaign all] [--body FILE]
    python3 scripts/make-campaign-posts.py <out-dir> [--campaign eiss10] [--month 2027-02 | --quarter 2027Q1]
    python3 scripts/make-campaign-posts.py --plan-json src/data/social-plan.json

--schedule writes the month into the repository: its cards under
data/campaign-2027/ and its entries in data/campaign-posts.json, replacing
what an earlier run wrote for the same campaigns and month. Each entry names
its campaign. scripts/social-post.py posts each entry to LinkedIn and
Bluesky on its date. --body writes the monthly PR's body
(.github/workflows/social-queue.yml), headed by the report of
scripts/check-campaign-posts.py: merging that PR approves the month, and a
failing check blocks it.

--plan-json writes every planned post of every campaign (date, campaign,
kind, slug, title), and each campaign's open items (a module's todos()),
for the Social media tab of /internal.html (#2392). No card is rendered.
social-queue.yml refreshes it in each monthly PR.

With an <out-dir>, the cards and queue.md go there instead, for a shared
export set. With no --month or --quarter, the whole of 2027.

Cards are HTML pages rendered by headless Chrome (override with $CHROME) and
cropped with Pillow.
"""
from __future__ import annotations

import argparse
import datetime as dt
import html
import importlib
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO / "scripts"))
from campaigns.common import long_date  # noqa: E402

CAMPAIGN_JSON = REPO / "data" / "campaign-posts.json"
CARD_DIR = REPO / "data" / "campaign-2027"
BLUESKY_LIMIT = 300
CHROME = os.environ.get("CHROME", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
# The campaigns, in the order the PR lists them. An entry with no `campaign`
# field is #EISS10's, written before #2374.
CAMPAIGN_IDS = ("eiss10", "essc2027")
DEFAULT_CAMPAIGN = "eiss10"


def campaign(cid: str):
    """The campaign module scripts/campaigns/<cid>.py."""
    if cid not in CAMPAIGN_IDS:
        raise SystemExit(f"unknown campaign {cid!r}: one of {', '.join(CAMPAIGN_IDS)}")
    return importlib.import_module(f"campaigns.{cid}")


def plan(cid: str) -> list[dict]:
    """Every post of a campaign, each tagged with its campaign id."""
    mod = campaign(cid)
    out = mod.posts(mod.load())
    for p in out:
        p["campaign"] = cid
    return out


FONT = (REPO / "src/assets/fonts/inter/latin-wght-normal.woff2").as_uri()
LOCKUP = (REPO / "src/assets/images/brand/eiss-10-lockup.svg").read_text()

CSS = """
@font-face { font-family: Inter; src: url('%s') format('woff2'); font-weight: 100 900; }
* { margin: 0; box-sizing: border-box; }
body { width: 1200px; height: 1200px; font-family: Inter, sans-serif; color: hsl(222 28%% 12%%);
  background: radial-gradient(900px circle at 12%% 8%%, hsl(203 88%% 70%% / .22), transparent 55%%),
              radial-gradient(800px circle at 92%% 4%%, hsl(190 80%% 65%% / .18), transparent 55%%),
              radial-gradient(900px circle at 50%% 100%%, hsl(203 80%% 70%% / .12), transparent 60%%),
              hsl(210 33%% 98%%);
  padding: 96px; display: flex; flex-direction: column; }
.eyebrow { font-size: 30px; font-weight: 600; letter-spacing: .12em; text-transform: uppercase; color: #0071b8; }
h1 { font-size: 104px; font-weight: 700; letter-spacing: -.03em; line-height: 1.02; margin-top: 28px; text-wrap: balance; }
.lines { margin-top: 40px; display: grid; gap: 14px; font-size: 40px; line-height: 1.25; color: hsl(222 16%% 34%%); }
.photo { width: 300px; height: 300px; border-radius: 50%%; object-fit: cover; object-position: top; margin-bottom: 48px;
  border: 6px solid #73caff; }
.bars { margin-top: auto; display: flex; align-items: flex-end; gap: 14px; height: 220px; }
.bar { flex: 1; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 10px;
  font-size: 22px; color: hsl(222 16%% 34%%); height: 100%%; }
.bar i { display: block; width: 100%%; background: #73caff; border-radius: 6px 6px 0 0; }
footer { margin-top: auto; padding-top: 48px; display: flex; justify-content: space-between; align-items: flex-end; }
footer svg { height: 120px; width: auto; color: #007bc6; }
footer span { font-size: 30px; font-weight: 600; color: #0071b8; }
""" % FONT


def card_html(card: dict, tag: str) -> str:
    e = html.escape
    photo = ""
    if card.get("photo"):
        photo = f'<img class="photo" src="{(REPO / "src" / card["photo"].lstrip("/")).as_uri()}" alt="">'
    bars = ""
    if card.get("bars"):
        top = max(card["bars"].values()) or 1
        bars = '<div class="bars">' + "".join(
            f'<div class="bar"><i style="height:{max(4, round(160 * n / top))}px"></i>{y}</div>'
            for y, n in sorted(card["bars"].items())) + "</div>"
    lines = "".join(f"<div>{e(x)}</div>" for x in card["lines"] if x)
    return (f'<!doctype html><meta charset="utf-8"><style>{CSS}</style><body>{photo}'
            f'<div class="eyebrow">{e(card["eyebrow"])}</div><h1>{e(card["headline"])}</h1>'
            f'<div class="lines">{lines}</div>{bars}'
            f'<footer>{LOCKUP}<span>{e(tag)}</span></footer></body>')


def render(page: str, png: Path, size: int = 1200) -> None:
    """Headless Chrome screenshot, sRGB. Its viewport runs shorter than
    --window-size, so render tall and crop."""
    from PIL import Image

    shot = png.with_suffix(".shot.png")  # Chrome can finish writing after it exits: crop from a copy
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False, encoding="utf-8") as tmp:
        tmp.write(page)
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-sandbox",
                    "--force-device-scale-factor=1", "--force-color-profile=srgb", "--allow-file-access-from-files",
                    f"--window-size={size},{size + 400}", f"--screenshot={shot}", Path(tmp.name).as_uri()],
                   check=True, capture_output=True)
    os.unlink(tmp.name)
    Image.open(shot).convert("RGB").crop((0, 0, size, size)).save(png, optimize=True)
    shot.unlink()
    assert Image.open(png).size == (size, size), png


def month_range(m: str) -> tuple[dt.date, dt.date]:
    year, n = int(m[:4]), int(m[5:7])
    start = dt.date(year, n, 1)
    end = dt.date(year + (n == 12), n % 12 + 1, 1) - dt.timedelta(days=1)
    return start, end


def quarter_range(q: str | None) -> tuple[dt.date, dt.date]:
    if not q:
        return dt.date(2027, 1, 1), dt.date(2027, 12, 31)
    year, n = int(q[:4]), int(q[-1])
    start = dt.date(year, 3 * n - 2, 1)
    end = dt.date(year + (n == 4), (3 * n) % 12 + 1, 1) - dt.timedelta(days=1)
    return start, end


def card_name(p: dict) -> str:
    return f"{p['date'].isoformat()}-{p['kind']}-{p['slug']}.png"


def card_alt(card: dict, tag: str) -> str:
    """The card's words, in reading order, as its image description."""
    return ". ".join(x for x in [card["eyebrow"], card["headline"], *card["lines"]] if x) + f". {tag}."


def entry(p: dict) -> dict:
    """One post as data/campaign-posts.json records it (read by social-post.py)."""
    mod = campaign(p["campaign"])
    e = {
        "campaign": p["campaign"],
        "date": p["date"].isoformat(), "kind": p["kind"], "slug": p["slug"], "title": p["title"],
        "linkedin": p["caption"], "bluesky": p["bluesky"],
        "image": f"data/campaign-2027/{card_name(p)}", "imageAlt": card_alt(p["card"], mod.TAG),
    }
    if p.get("member"):
        e["member"] = p["member"]   # social-post.py holds the post if this person has left
    if mod.RESHARE:
        e["reshare"] = list(mod.RESHARE)   # pages that reshare the LinkedIn post (data/social-accounts.json)
    return e


def entry_campaign(e: dict) -> str:
    return e.get("campaign") or DEFAULT_CAMPAIGN


def caption_block(p: dict) -> str:
    return (f"**LinkedIn**\n\n```text\n{p['caption']}\n```\n\n"
            f"**Bluesky** ({len(p['bluesky'])} characters)\n\n```text\n{p['bluesky']}\n```\n")


def schedule(todo: list[dict], cids: list[str], start: dt.date, end: dt.date, render_cards: bool) -> None:
    """Write the period's posts of the given campaigns into data/campaign-posts.json
    and data/campaign-2027/, replacing what an earlier run wrote for them."""
    CARD_DIR.mkdir(parents=True, exist_ok=True)
    old = json.loads(CAMPAIGN_JSON.read_text(encoding="utf-8")) if CAMPAIGN_JSON.exists() else []
    replaced = [e for e in old if entry_campaign(e) in cids and start.isoformat() <= e["date"] <= end.isoformat()]
    keep = [e for e in old if e not in replaced]
    kept_cards = {e.get("image") for e in keep}
    for e in replaced:
        card = REPO / e.get("image", "")
        if e.get("image") and e["image"] not in kept_cards and card.is_file():
            card.unlink()
    for p in todo:
        if render_cards:
            render(card_html(p["card"], campaign(p["campaign"]).TAG), CARD_DIR / card_name(p))
    entries = sorted(keep + [entry(p) for p in todo], key=lambda e: (e["date"], entry_campaign(e), e["kind"]))
    CAMPAIGN_JSON.write_text(json.dumps(entries, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def pr_body(todo: list[dict], start: dt.date, end: dt.date, report: str = "") -> str:
    """The monthly PR's body: the check report, then every post with both captions, by campaign."""
    out = [f"{len(todo)} campaign posts, {long_date(start)} to {long_date(end)}, for LinkedIn and Bluesky. "
           "Merging this PR approves them. `social-post.yml` then posts each one on its date, "
           "at the weekday run of 07:41 UTC.\n"]
    if report:
        out.append(report + "\n")
    for cid in CAMPAIGN_IDS:
        mine = [p for p in todo if p["campaign"] == cid]
        if not mine:
            continue
        mod = campaign(cid)
        extra = f" Each LinkedIn post is then reshared by: {', '.join(mod.RESHARE)}." if mod.RESHARE else ""
        out.append(f"## {mod.NAME}: {len(mine)} post(s)\n\nCampaign tracker: {mod.TRACKER}.{extra}\n")
        for p in mine:
            out.append(f"### {p['date'].strftime('%a')} {long_date(p['date'])} · {p['title']}\n\n"
                       f"Card: `data/campaign-2027/{card_name(p)}`\n\n{caption_block(p)}")
    return "\n".join(out)


def plan_json(path: Path) -> None:
    """Every campaign's plan and open items, for the dashboard (#2392)."""
    out = {"_documentation": "Written by scripts/make-campaign-posts.py --plan-json, refreshed by social-queue.yml "
                             "each month. Read by src/_data/socialCalendar.js for the Social media tab of "
                             "/internal.html (#2392). Do not edit by hand. No date in it, so a monthly run "
                             "that changes nothing opens no PR.",
           "campaigns": []}
    for cid in CAMPAIGN_IDS:
        mod = campaign(cid)
        data = mod.load()
        posts = sorted(mod.posts(data), key=lambda p: (p["date"], p["kind"]))
        todos = mod.todos(data) if hasattr(mod, "todos") else []
        out["campaigns"].append({
            "id": cid, "name": mod.NAME, "tag": mod.TAG, "tracker": mod.TRACKER, "reshare": list(mod.RESHARE),
            "posts": [{"date": p["date"].isoformat(), "kind": p["kind"], "slug": p["slug"], "title": p["title"]}
                      for p in posts],
            "todos": [dict(t, date=str(t["date"]) if t.get("date") else None) for t in todos],
        })
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("out", type=Path, nargs="?", help="export folder (cards and queue.md)")
    ap.add_argument("--campaign", default="all", help=f"one of {', '.join(CAMPAIGN_IDS)}, or all (default)")
    ap.add_argument("--schedule", action="store_true", help="write the period into data/ for social-post.py")
    ap.add_argument("--body", type=Path, help="with --schedule: write the monthly PR body here")
    period = ap.add_mutually_exclusive_group()
    period.add_argument("--month", help="e.g. 2027-02")
    period.add_argument("--quarter", help="e.g. 2027Q1; default the whole year")
    ap.add_argument("--no-images", action="store_true", help="captions only")
    ap.add_argument("--plan-json", type=Path, help="write every campaign's plan and open items here, and stop")
    args = ap.parse_args()
    if args.plan_json:
        plan_json(args.plan_json)
        return
    if bool(args.out) == args.schedule:
        ap.error("give either an export folder or --schedule")

    cids = list(CAMPAIGN_IDS) if args.campaign == "all" else [args.campaign]
    start, end = month_range(args.month) if args.month else quarter_range(args.quarter)
    todo = [p for cid in cids for p in plan(cid) if start <= p["date"] <= end]
    todo.sort(key=lambda p: (p["date"], p["campaign"], p["kind"]))
    for p in todo:
        assert len(p["bluesky"]) <= BLUESKY_LIMIT, (card_name(p), len(p["bluesky"]))

    if args.schedule:
        schedule(todo, cids, start, end, not args.no_images)
        if args.body:
            report = subprocess.run([sys.executable, str(REPO / "scripts" / "check-campaign-posts.py"), "--markdown",
                                     "--from", start.isoformat(), "--to", end.isoformat()],
                                    cwd=REPO, capture_output=True, text=True).stdout
            args.body.write_text(pr_body(todo, start, end, report), encoding="utf-8")
        for p in todo:
            print(card_name(p))
        return

    args.out.mkdir(parents=True, exist_ok=True)
    md = [f"{len(todo)} posts, {long_date(start)} to {long_date(end)}, for LinkedIn and Bluesky.\n"]
    for p in todo:
        if not args.no_images:
            render(card_html(p["card"], campaign(p["campaign"]).TAG), args.out / card_name(p))
        md.append(f"### {p['date'].strftime('%a')} {long_date(p['date'])} · {p['title']}\n\n"
                  f"Image: `{card_name(p)}`\n\n{caption_block(p)}")
        print(card_name(p))
    (args.out / "queue.md").write_text("\n".join(md), encoding="utf-8")


if __name__ == "__main__":
    sys.exit(main())
