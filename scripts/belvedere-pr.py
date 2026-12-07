#!/usr/bin/env python3
"""
Prepare the publishing pull request for a Belvedere post (#2349).

The Belvedere reminders script (EISSeuropa/workspace-ops) books a post's
publication day when its tracker row is set to Ready: the first Tuesday of a
month, written in the row's Due. From the Wednesday six days before that day,
this script takes the first such row, and writes into the working tree:

  src/blog/<slug>.md, .fr.md, .de.md   the post from its Google Doc, dated
                                       the publication day, with the French
                                       and German machine-translated
  src/_data/news.json                  its news item, same date, LinkedIn only
  src/assets/images/news/<date>-<slug>.jpg
                                       the square post image, from the
                                       "EISS Belvedere post" template

belvedere-publish.yml then opens the pull request. The maintainer merges it
with the `publish` label before the day. The site and the LinkedIn post wait
for the date (src/_data/releaseDay.js, social-post.py).

The Google Doc follows the layout in docs/belvedere-pipeline.md: a title,
then Author, Author note and Summary lines, then the lede, then the body
under ## subheadings.

Environment:
  GOOGLE_TOKEN        an access token that can read the tracker and the Doc
  BELVEDERE_TRACKER   the tracker's Sheet ID
  ANTHROPIC_API_KEY   for the French and German
  ANTHROPIC_MODEL     the Claude model to translate with
  BELVEDERE_TITLE     optional: this row's title, at any time before its day
  TODAY               optional, YYYY-MM-DD, for tests

Outputs for the workflow (GITHUB_OUTPUT): slug, title, day, branch. The pull
request body goes to /tmp/belvedere-pr-body.md. Nothing to do: no outputs.

Stdlib only.
"""
from __future__ import annotations

import base64
import datetime as dt
import json
import os
import re
import subprocess
import sys
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BLOG = ROOT / "src" / "blog"
NEWS = ROOT / "src" / "_data" / "news.json"
IMAGES = ROOT / "src" / "assets" / "images" / "news"
SITE = "https://eiss-europa.com"
OPEN_DAYS = 6           # the PR opens on the Wednesday before the Tuesday
SUMMARY_MAX = 300       # the news item's excerpt, as on the News item form
BODY = Path("/tmp/belvedere-pr-body.md")
MONTHS = ["January", "February", "March", "April", "May", "June", "July",
          "August", "September", "October", "November", "December"]


class Stop(Exception):
    """A fault in a row or a Doc that a person fixes. The message says what."""


def today() -> dt.date:
    return dt.date.fromisoformat(os.environ["TODAY"]) if os.environ.get("TODAY") else dt.datetime.now(dt.timezone.utc).date()


def long_date(iso: str) -> str:
    d = dt.date.fromisoformat(iso)
    return f"{d.day} {MONTHS[d.month - 1]} {d.year}"


def slugify(title: str) -> str:
    """The part of the title before a colon, as the page address."""
    head = re.sub(r"['’]", "", title.split(":")[0])
    text = unicodedata.normalize("NFKD", head).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")[:60].rstrip("-") or "post"


def title_key(s: str) -> str:
    text = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


# --- The tracker -----------------------------------------------------------

def _get(url: str, token: str, raw: bool = False):
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
    with urllib.request.urlopen(req, timeout=60) as res:
        body = res.read()
    return body.decode("utf-8") if raw else json.loads(body)


def _cell_text(c: dict | None) -> str:
    return str((c or {}).get("formattedValue") or "").strip()


def _cell_link(c: dict | None) -> str:
    c = c or {}
    if c.get("hyperlink"):
        return c["hyperlink"]
    for run in c.get("chipRuns") or []:
        uri = ((run.get("chip") or {}).get("richLinkProperties") or {}).get("uri")
        if uri:
            return uri
    m = re.search(r"https?://\S+", _cell_text(c))
    return m.group(0) if m else ""


def _cell_date(c: dict | None) -> str:
    v = ((c or {}).get("effectiveValue") or {}).get("numberValue")
    if not isinstance(v, (int, float)):
        return ""
    return (dt.date(1899, 12, 30) + dt.timedelta(days=int(v))).isoformat()


def rows_of(row_data: list) -> list[dict]:
    """The tracker's rows as {row, title, stage, due, doc}. The header row is
    the one whose first cell is Title, as in workspace-ops."""
    rows = [(r or {}).get("values") or [] for r in row_data or []]
    h = next((i for i, r in enumerate(rows) if r and _cell_text(r[0]) == "Title"), None)
    if h is None:
        raise SystemExit("belvedere-pr: no header row starting with Title in the tracker")
    names = [_cell_text(c) for c in rows[h]]

    def col(name: str) -> int:
        if name not in names:
            raise SystemExit(f"belvedere-pr: no {name} column in the tracker")
        return names.index(name)

    c = {"stage": col("Stage"), "due": col("Due"), "draft": col("Draft (Google Doc link)")}
    out = []
    for i, r in enumerate(rows[h + 1:]):
        at = lambda k: r[c[k]] if c[k] < len(r) else None  # noqa: E731
        if not r or not _cell_text(r[0]):
            continue
        m = re.search(r"/d/([A-Za-z0-9_-]{20,})", _cell_link(at("draft")))
        out.append({"row": h + i + 2, "title": _cell_text(r[0]), "stage": _cell_text(at("stage")),
                    "due": _cell_date(at("due")), "doc": m.group(1) if m else ""})
    return out


def read_tracker(sheet_id: str, token: str) -> list[dict]:
    fields = "sheets(data(rowData(values(formattedValue,effectiveValue,hyperlink,chipRuns))))"
    data = _get(f"https://sheets.googleapis.com/v4/spreadsheets/{sheet_id}?includeGridData=true&fields="
                + urllib.parse.quote(fields), token)
    sheet = (data.get("sheets") or [{}])[0]
    return rows_of(((sheet.get("data") or [{}])[0]).get("rowData") or [])


def pick(rows: list[dict], day: dt.date, title: str = "") -> dict | None:
    """The first Ready row whose PR is due: from OPEN_DAYS before its day,
    until the day before it. BELVEDERE_TITLE names one row at any time
    before its day."""
    for r in rows:
        if r["stage"] != "Ready" or not r["due"]:
            continue
        due = dt.date.fromisoformat(r["due"])
        if day >= due:
            continue
        if title:
            if title_key(r["title"]) == title_key(title):
                return r
            continue
        if day >= due - dt.timedelta(days=OPEN_DAYS):
            return r
    return None


def already_done(slug: str) -> bool:
    """The post is on master, or its branch exists, so a person may have
    edited it: the run leaves it alone."""
    if (BLOG / f"{slug}.md").exists():
        return True
    out = subprocess.run(["git", "ls-remote", "--heads", "origin", f"belvedere/{slug}"],
                         cwd=ROOT, capture_output=True, text=True, check=True).stdout
    return bool(out.strip())


# --- The Doc ---------------------------------------------------------------

def export_doc(doc_id: str, token: str) -> str:
    return _get(f"https://www.googleapis.com/drive/v3/files/{doc_id}/export?mimeType=text%2Fmarkdown",
                token, raw=True)


KEYS = {"author": "author", "author note": "authorNote", "summary": "summary"}


def _plain(line: str) -> str:
    """A line without Markdown emphasis or escapes, for the key lines."""
    return re.sub(r"\\(.)", r"\1", line.replace("**", "").replace("__", "")).strip()


def parse_doc(md: str) -> dict:
    """{title, author, authorNote, summary, lede, body} from the Doc's
    Markdown export. Raises Stop with what to change in the Doc."""
    lines = md.replace("\r\n", "\n").split("\n")
    out: dict = {}
    i = 0
    while i < len(lines) and not lines[i].strip():
        i += 1
    if i == len(lines) or not lines[i].startswith("# "):
        raise Stop("The Doc does not start with its title, in the Title or Heading 1 style.")
    out["title"] = _plain(lines[i][2:])
    i += 1
    while i < len(lines):
        line = _plain(lines[i])
        m = re.match(r"^(author note|author|summary)\s*:\s*(.+)$", line, re.I)
        if m:
            out[KEYS[m.group(1).lower()]] = m.group(2).strip()
        elif line:
            break
        i += 1
    for k, label in (("author", "Author"), ("summary", "Summary")):
        if not out.get(k):
            raise Stop(f"The Doc has no \"{label}:\" line under its title.")
    rest = "\n".join(lines[i:]).strip()
    if re.search(r"!\[[^\]]*\]\(", rest):
        raise Stop("The Doc has images. The pipeline does not move images yet: take them out of the Doc "
                   "and add them to the pull request by hand.")
    parts = re.split(r"^(?=#{2,}\s)", rest, maxsplit=1, flags=re.M)
    lede = re.sub(r"\s+", " ", parts[0]).strip()
    if not lede or "\n\n" in parts[0].strip():
        raise Stop("The lede must be one paragraph between the Summary line and the first subheading.")
    if len(parts) < 2:
        raise Stop("The Doc has no subheading after the lede (Heading 2).")
    out["lede"] = lede
    # The Doc export can mark a whole heading bold: "## **Heading**" (#2357).
    out["body"] = re.sub(r"^(#{2,}\s+)(\*\*|__)(.+?)\2\s*$", r"\1\3", parts[1].strip(), flags=re.M)
    return out


def _fm(value: str) -> str:
    return json.dumps(value, ensure_ascii=False)


def post_file(doc: dict, day: str, doc_id: str) -> str:
    fm = [f"title: {_fm(doc['title'])}", f"date: {day}", f"author: {doc['author']}"]
    if doc.get("authorNote"):
        fm.append(f"authorNote: {doc['authorNote']}")
    fm += [f"summary: {_fm(doc['summary'])}", f"draft: {doc_id}"]
    return "---\n" + "\n".join(fm) + "\n---\n\n" + f'<p class="lead">{doc["lede"]}</p>\n\n' + doc["body"] + "\n"


# --- French and German -----------------------------------------------------

LANGS = {"fr": "French", "de": "German"}

PROMPT = """Translate this Belvedere blog post from British English into {lang}, for the website of the European Initiative for Security Studies (EISS).

Rules:
- Return the whole file and nothing else: the front matter between the --- lines, then the body.
- Translate the values of title, summary and authorNote. Copy date, author and draft unchanged. Add the line "lang: {code}" and the line "status: beta" after the date line.
- Keep the Markdown and the HTML exactly: headings, links (translate the link text, never the address), the <p class="lead"> paragraph, lists and quotations.
- Never translate names of people, organisations, programmes or treaties that have no established {lang} name, nor URLs, figures and dates' digits.
- Keep the register: plain, precise, academic. The lede stays three or four sentences.
"""


def translate(en: str, code: str) -> str:
    key, model = os.environ.get("ANTHROPIC_API_KEY"), os.environ.get("ANTHROPIC_MODEL")
    if not key or not model:
        raise SystemExit("belvedere-pr: ANTHROPIC_API_KEY or ANTHROPIC_MODEL is not set")
    payload = {"model": model, "max_tokens": 16000,
               "system": PROMPT.format(lang=LANGS[code], code=code),
               "messages": [{"role": "user", "content": en}]}
    req = urllib.request.Request("https://api.anthropic.com/v1/messages", data=json.dumps(payload).encode(),
                                 headers={"x-api-key": key, "anthropic-version": "2023-06-01",
                                          "content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=600) as res:
        data = json.loads(res.read())
    text = "".join(b.get("text", "") for b in data.get("content", []) if b.get("type") == "text").strip()
    return checked_translation(text, en, code)


def checked_translation(text: str, en: str, code: str) -> str:
    """The translation with date, author and draft forced to the English
    ones, and lang and status present. Raises SystemExit when it has lost
    its front matter or its lede."""
    text = re.sub(r"^```[a-z]*\n|\n```$", "", text.strip())
    m = re.match(r"^---\n([\s\S]*?)\n---\n([\s\S]*)$", text)
    if not m or '<p class="lead">' not in m.group(2):
        raise SystemExit(f"belvedere-pr: the {LANGS[code]} translation lost its front matter or its lede")
    en_fm = dict(re.findall(r"^(\w+): (.*)$", en.split("---\n")[1], flags=re.M))
    fm = [ln for ln in m.group(1).split("\n") if not re.match(r"^(date|author|draft|lang|status):", ln)]
    keep = [f"date: {en_fm['date']}", f"lang: {code}", "status: beta", f"author: {en_fm['author']}"]
    fm = fm[:1] + keep + fm[1:] + [f"draft: {en_fm['draft']}"]
    return "---\n" + "\n".join(fm) + "\n---\n" + m.group(2).rstrip() + "\n"


# --- News item and image ---------------------------------------------------

def plain_text(html: str) -> str:
    text = re.sub(r"<[^>]+>", "", html)
    return re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text).strip()


def first_sentence(text: str) -> str:
    """The summary's first sentence, the one line of detail on the card."""
    m = re.match(r"^(.+?[.!?])(\s|$)", text.strip())
    return m.group(1) if m else text.strip()


def news_item(doc: dict, day: str, slug: str) -> dict:
    excerpt = f"New post on Belvedere by {doc['author']}. {doc['summary']}"
    if len(excerpt) > SUMMARY_MAX:
        excerpt = doc["summary"]
    if len(excerpt) > SUMMARY_MAX:
        raise Stop(f"The Summary is {len(excerpt)} characters long. Shorten it to {SUMMARY_MAX} at most.")
    tags = "#EISS #EISS10 #Belvedere" if day.startswith("2027") else "#EISS #Belvedere"
    linkedin = (f"New on Belvedere: {doc['title']}, by {doc['author']}.\n\n{plain_text(doc['lede'])}\n\n"
                f"Read it in English, French or German.\n\n{tags}")
    # The alt text repeats the text on the card (EISS social posts guidance).
    alt = f"Belvedere post card: {doc['title']}. {first_sentence(doc['summary'])} {doc['author']}, {long_date(day)}."
    if len(alt) > SUMMARY_MAX:
        alt = f"Belvedere post card: {doc['title']}. {doc['author']}, {long_date(day)}."[:SUMMARY_MAX]
    return {"date": day, "type": "paper", "title": doc["title"], "url": f"{SITE}/blog/{slug}.html",
            "excerpt": excerpt, "image": f"/assets/images/news/{day}-{slug}.jpg", "imageAlt": alt,
            "social": {"linkedin": linkedin, "networks": ["linkedin"]}}


def card_svg(doc: dict, day: str) -> str:
    """The "EISS Belvedere post" template (EISS social post templates, in
    Claude Design), as an SVG for scripts/card_raster.py. Keep it in step
    with the Design template by hand."""
    brand = ROOT / "src" / "assets" / "images" / "brand"
    font = base64.b64encode((ROOT / "src" / "assets" / "fonts" / "inter" / "latin-wght-normal.woff2").read_bytes()).decode()
    logo = base64.b64encode((brand / "eiss-10-lockup.svg").read_bytes()).decode()
    mark = base64.b64encode((brand / "belvedere-mark.svg").read_bytes()).decode()
    size = 64 if len(doc["title"]) <= 70 else 52
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080">
<foreignObject x="0" y="0" width="1080" height="1080">
<div xmlns="http://www.w3.org/1999/xhtml" style="width:1080px;height:1080px;box-sizing:border-box;padding:88px;display:flex;flex-direction:column;justify-content:space-between;font-family:Inter,sans-serif;background:radial-gradient(60% 50% at 85% 10%,rgba(115,202,255,0.28),transparent 70%),radial-gradient(55% 45% at 5% 95%,rgba(0,123,198,0.14),transparent 70%),#f7f9fb;color:#161e2e">
<style>@font-face{{font-family:'Inter';font-weight:100 900;font-display:block;src:url(data:font/woff2;base64,{font}) format('woff2');}}</style>
<div style="display:flex;justify-content:space-between;align-items:center">
<img src="data:image/svg+xml;base64,{logo}" style="height:96px" alt=""/>
<div style="display:flex;align-items:center;gap:16px"><img src="data:image/svg+xml;base64,{mark}" style="width:72px;height:72px" alt=""/><span style="font-size:22px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#0071b8">Belvedere</span></div>
</div>
<div style="display:flex;flex-direction:column;gap:32px;background:rgba(255,255,255,0.78);border:1px solid rgba(255,255,255,0.7);border-radius:24px;padding:56px;box-shadow:0 18px 40px -12px rgba(22,30,46,0.12)">
<div style="margin:0;font-size:{size}px;line-height:1.05;font-weight:700;letter-spacing:-0.02em">{escape(doc["title"])}</div>
<div style="margin:0;font-size:32px;line-height:1.4;color:#48536b;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden">{escape(first_sentence(doc["summary"]))}</div>
<div style="margin:0;font-size:30px;font-weight:600;color:#0071b8">{escape(doc["author"])} · {long_date(day)}</div>
</div>
<div style="font-size:26px;color:#48536b">eiss-europa.com</div>
</div>
</foreignObject>
</svg>"""


def write_image(doc: dict, day: str, slug: str) -> Path:
    sys.path.insert(0, str(ROOT / "scripts"))
    from card_raster import rasterize  # noqa: PLC0415
    IMAGES.mkdir(parents=True, exist_ok=True)
    return rasterize(card_svg(doc, day), 1080, 1080, IMAGES / f"{day}-{slug}.jpg")


# --- The run ---------------------------------------------------------------

def campaign_on(day: str) -> str:
    """The approved campaign post on `day` (data/campaign-posts.json), or ""."""
    try:
        entries = json.loads((ROOT / "data" / "campaign-posts.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return ""
    hit = next((e for e in entries if isinstance(e, dict) and e.get("date") == day), None)
    return hit.get("title", hit.get("slug", "")) if hit else ""


def pr_body(row: dict, doc: dict, day: str, slug: str) -> str:
    clash = campaign_on(day)
    warning = (f"""> [!WARNING]
> {long_date(day)} has a campaign post: "{clash}". One post a day (#2390): Build sanity fails this PR, and the LinkedIn post would wait for the next day without a campaign post. To post both that day, add `"urgent": true` to the item's `social` in `src/_data/news.json` on this branch. Otherwise book another Tuesday in the tracker.

""" if clash else "")
    return warning + f"""Belvedere post by {doc['author']}, booked for **Tuesday {long_date(day)}** (#2349). Set to Ready in the tracker (row {row['row']}).

Merging this pull request with the `publish` label approves the post and its LinkedIn post. Both wait for {long_date(day)}: the site shows the post at the 04:15 UTC deploy, and LinkedIn posts it at the 07:41 UTC weekday run. Not merged by then, nothing is published, and the tracker reminds the editor.

## In this pull request

- `src/blog/{slug}.md`, from the Google Doc
- `src/blog/{slug}.fr.md` and `src/blog/{slug}.de.md`, **machine translations** (Claude API). Merging approves them (CLAUDE.md §1)
- the news item in `src/_data/news.json`, dated {day}, LinkedIn only. The preview comment shows the post. Edit `social.linkedin` on this branch to change it
- `src/assets/images/news/{day}-{slug}.jpg`, the square image from the "EISS Belvedere post" template, with its description in `imageAlt`

## Before merging

- [ ] The English text matches the approved Doc, with links and headings in place
- [ ] The French and German read correctly (a skim is enough)
- [ ] The LinkedIn post in the preview comment is right
- [ ] The image is right (Files changed)

Build sanity checks the lede, the three languages and the dates.
"""


def output(**kw: str) -> None:
    path = os.environ.get("GITHUB_OUTPUT")
    if path:
        with open(path, "a", encoding="utf-8") as f:
            for k, v in kw.items():
                f.write(f"{k}={v}\n")


def main() -> int:
    token = os.environ.get("GOOGLE_TOKEN")
    sheet = os.environ.get("BELVEDERE_TRACKER")
    if not token or not sheet:
        raise SystemExit("belvedere-pr: GOOGLE_TOKEN or BELVEDERE_TRACKER is not set")
    day = today()
    rows = read_tracker(sheet, token)
    row = pick(rows, day, os.environ.get("BELVEDERE_TITLE", ""))
    if not row:
        print("No Ready post is due a pull request today.")
        return 0
    slug = slugify(row["title"])
    if already_done(slug):
        print(f"{row['title']}: already on master or on belvedere/{slug}. Nothing to do.")
        return 0
    if not row["doc"]:
        raise Stop(f"Row {row['row']}, {row['title']}: the Draft column has no Google Doc link.")
    doc = parse_doc(export_doc(row["doc"], token))
    en = post_file(doc, row["due"], row["doc"])
    BLOG.joinpath(f"{slug}.md").write_text(en, encoding="utf-8")
    for code in LANGS:
        BLOG.joinpath(f"{slug}.{code}.md").write_text(translate(en, code), encoding="utf-8")
    data = json.loads(NEWS.read_text(encoding="utf-8"))
    data.append(news_item(doc, row["due"], slug))
    NEWS.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    write_image(doc, row["due"], slug)
    BODY.write_text(pr_body(row, doc, row["due"], slug), encoding="utf-8")
    output(slug=slug, title=doc["title"], day=row["due"], branch=f"belvedere/{slug}")
    print(f"Prepared {slug} for {row['due']}.")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Stop as e:
        # A person fixes the Doc or the row. The workflow sends this as the alarm text.
        Path("/tmp/belvedere-error.txt").write_text(str(e) + "\n", encoding="utf-8")
        print(f"::error::{e}")
        sys.exit(1)
