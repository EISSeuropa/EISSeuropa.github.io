#!/usr/bin/env python3
"""Tests for scripts/belvedere-pr.py (#2349): pure logic, no network.
Run: python3 scripts/test-belvedere-pr.py"""
from __future__ import annotations

import datetime as dt
import importlib.util
import sys
from pathlib import Path

_MOD = Path(__file__).resolve().parent / "belvedere-pr.py"
_spec = importlib.util.spec_from_file_location("belvedere_pr", _MOD)
bp = importlib.util.module_from_spec(_spec)
sys.modules["belvedere_pr"] = bp
_spec.loader.exec_module(bp)

DOC = """# Europe's Starlink problem: what Ukraine shows us about New Space

**Author:** Jana Novak
Author note: EISS volunteer, 2027
Summary: European states depend on the private sector for critical space infrastructure.

When terminals stopped working, operations were disrupted. The episode shows a dependency. Space law makes states answer. I trace the gaps.

## Dependency on Starlink

Body text with a [link](https://example.org/a).

## Legislation without control

More text.
"""

T = lambda s: {"formattedValue": s}  # noqa: E731
D = lambda iso: {"formattedValue": iso, "effectiveValue": {"numberValue": (dt.date.fromisoformat(iso) - dt.date(1899, 12, 30)).days}}  # noqa: E731


def tracker(*rows):
    head = {"values": [T(h) for h in ["Title", "Author", "Language", "Stage", "Next action", "Owner of next action", "Due", "Draft (Google Doc link)", "Published URL"]]}
    return [{"values": [T("")]}, head] + [{"values": r} for r in rows]


def row(title, stage, due, doc="https://docs.google.com/document/d/abcdefghijklmnopqrstuvwxyz/edit"):
    return [T(title), T("x"), T("EN"), T(stage), T(""), T(""), D(due) if due else T(""), {"formattedValue": "Doc", "hyperlink": doc}, T("")]


def test_rows_read_title_stage_due_and_doc_id():
    rows = bp.rows_of(tracker(row("A post", "Ready", "2027-01-05")))
    assert rows == [{"row": 3, "title": "A post", "stage": "Ready", "due": "2027-01-05", "doc": "abcdefghijklmnopqrstuvwxyz"}]


def test_pick_opens_from_the_wednesday_before():
    rows = bp.rows_of(tracker(row("Later", "Ready", "2027-02-02"), row("Soon", "Ready", "2027-01-05"), row("Draft", "Editing", "2027-01-05")))
    assert bp.pick(rows, dt.date(2026, 12, 29)) is None, "too early"
    assert bp.pick(rows, dt.date(2026, 12, 30))["title"] == "Soon", "the Wednesday six days before"
    assert bp.pick(rows, dt.date(2027, 1, 5)) is None, "never on or after the day"
    assert bp.pick(rows, dt.date(2026, 12, 1), "later")["title"] == "Later", "a named row at any time before its day"


def test_slug_is_the_title_before_the_colon():
    assert bp.slugify("Europe's Starlink problem: what Ukraine shows us") == "europes-starlink-problem"
    assert bp.slugify("Défense européenne") == "defense-europeenne"


def test_parse_doc_reads_keys_lede_and_body():
    d = bp.parse_doc(DOC)
    assert d["title"] == "Europe's Starlink problem: what Ukraine shows us about New Space"
    assert (d["author"], d["authorNote"]) == ("Jana Novak", "EISS volunteer, 2027")
    assert d["summary"].startswith("European states")
    assert d["lede"].startswith("When terminals") and d["lede"].endswith("I trace the gaps.")
    assert d["body"].startswith("## Dependency on Starlink") and "## Legislation" in d["body"]


def test_parse_doc_strips_bold_from_headings():
    body = bp.parse_doc(DOC.replace("## Dependency on Starlink\n", "## **Dependency on Starlink**\n"))["body"]
    assert body.startswith("## Dependency on Starlink\n"), body[:60]
    assert "**bold** inside" in bp.parse_doc(DOC + "\nSome **bold** inside.\n")["body"]


def test_parse_doc_says_what_to_fix():
    for doc, words in [
        ("Text first\n", "title"),
        ("# T\n\nAuthor: A\n\nLede.\n\n## H\n\nx", "Summary"),
        ("# T\nAuthor: A\nSummary: S\n\nOne.\n\nTwo.\n\n## H\n\nx", "one paragraph"),
        ("# T\nAuthor: A\nSummary: S\n\nLede.\n", "subheading"),
        ("# T\nAuthor: A\nSummary: S\n\nLede.\n\n## H\n\n![x](data:image/png;base64,AA)", "images"),
    ]:
        try:
            bp.parse_doc(doc)
        except bp.Stop as e:
            assert words in str(e), (words, str(e))
        else:
            raise AssertionError(f"no Stop for {words}")


def test_post_file_matches_the_blog_front_matter():
    en = bp.post_file(bp.parse_doc(DOC), "2027-01-05", "abcdefghijklmnopqrstuvwxyz")
    assert en.startswith('---\ntitle: "Europe\'s Starlink problem: what Ukraine shows us about New Space"\ndate: 2027-01-05\nauthor: Jana Novak\n')
    assert "draft: abcdefghijklmnopqrstuvwxyz\n---\n\n<p class=\"lead\">When terminals" in en


def test_translation_keeps_date_author_and_draft():
    en = bp.post_file(bp.parse_doc(DOC), "2027-01-05", "abcdefghijklmnopqrstuvwxyz")
    fr = "```markdown\n---\ntitle: \"Le problème\"\ndate: 2099-01-01\nauthor: Jana N.\nauthorNote: bénévole\nsummary: \"Les États\"\n---\n\n<p class=\"lead\">Quand.</p>\n\n## Dépendance\n```"
    out = bp.checked_translation(fr, en, "fr")
    assert out.startswith('---\ntitle: "Le problème"\ndate: 2027-01-05\nlang: fr\nstatus: beta\nauthor: Jana Novak\nauthorNote: bénévole\n')
    assert "draft: abcdefghijklmnopqrstuvwxyz\n---\n" in out and "```" not in out
    try:
        bp.checked_translation("Voici la traduction.", en, "de")
    except SystemExit as e:
        assert "German" in str(e)
    else:
        raise AssertionError("a translation without front matter must stop the run")


def test_news_item_dated_the_day_linkedin_only():
    it = bp.news_item(bp.parse_doc(DOC), "2027-01-05", "europes-starlink-problem")
    assert it["date"] == "2027-01-05" and it["url"] == "https://eiss-europa.com/blog/europes-starlink-problem.html"
    assert it["social"]["networks"] == ["linkedin"] and "#EISS10" in it["social"]["linkedin"]
    assert it["excerpt"].startswith("New post on Belvedere by Jana Novak.") and len(it["excerpt"]) <= 300
    assert it["image"] == "/assets/images/news/2027-01-05-europes-starlink-problem.jpg"
    assert it["imageAlt"] == ("Belvedere post card: Europe's Starlink problem: what Ukraine shows us about New Space. "
                              "European states depend on the private sector for critical space infrastructure. Jana Novak, 5 January 2027.")
    assert bp.first_sentence("One sentence. Two.") == "One sentence."
    long = dict(bp.parse_doc(DOC), summary="x" * 301)
    try:
        bp.news_item(long, "2027-01-05", "s")
    except bp.Stop as e:
        assert "301" in str(e)
    else:
        raise AssertionError("a summary over 300 characters must stop the run")


def test_card_escapes_the_text():
    svg = bp.card_svg(dict(bp.parse_doc(DOC), title="War & <Peace>"), "2027-01-05")
    assert "War &amp; &lt;Peace&gt;" in svg and "5 January 2027" in svg and "<Peace>" not in svg


if __name__ == "__main__":
    tests = [(n, f) for n, f in sorted(globals().items()) if n.startswith("test_")]
    failed = 0
    for name, fn in tests:
        try:
            fn()
            print(f"  ok  {name}")
        except Exception as exc:  # noqa: BLE001
            failed += 1
            print(f"FAIL  {name}: {exc!r}")
    print(f"\n{len(tests) - failed}/{len(tests)} passed.")
    sys.exit(1 if failed else 0)
