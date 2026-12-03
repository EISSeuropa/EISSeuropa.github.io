#!/usr/bin/env python3
"""Self-check for scripts/check-campaign-posts.py (#2364). Stdlib only, no
Node: the plan is passed in by hand. Run: python3 scripts/test-check-campaign-posts.py"""
from __future__ import annotations

import datetime as dt
import importlib.util
import sys
import tempfile
from pathlib import Path

_MOD = Path(__file__).resolve().parent / "check-campaign-posts.py"
_spec = importlib.util.spec_from_file_location("check_campaign_posts", _MOD)
cc = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(cc)

TODAY = dt.date(2027, 1, 4)


def _entry(**kw) -> dict:
    e = {"date": "2027-01-13", "kind": "launch", "slug": "eiss-at-ten", "title": "EISS turns ten",
         "linkedin": "Ten years. #EISS10\nhttps://eiss-europa.com/", "bluesky": "Ten years. #EISS10 https://eiss-europa.com/",
         "image": "data/campaign-2027/x.png", "imageAlt": "Card. #EISS10."}
    e.update(kw)
    return e


def _plan(e: dict, **kw) -> dict:
    p = {"caption": e["linkedin"], "bluesky": e["bluesky"], "card": {}}
    p.update(kw)
    return {(e["date"], e["kind"], e["slug"]): p}


def _problems(entries, plan=None, posted=frozenset(), card=True):
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        (root / "data" / "campaign-2027").mkdir(parents=True)
        if card:
            path = root / "data" / "campaign-2027" / "x.png"
            try:
                from PIL import Image
                Image.new("RGB", (1200, 1200), "white").save(path)
            except ImportError:  # the size check is skipped without Pillow
                path.write_bytes(b"png")
        old_root, old_site = cc.ROOT, cc.SITE_DIR
        cc.ROOT, cc.SITE_DIR = root, root / "_site"
        try:
            return [what for _, what in cc.check(entries, plan, set(posted), TODAY)]
        finally:
            cc.ROOT, cc.SITE_DIR = old_root, old_site


def test_a_good_entry_passes():
    e = _entry()
    assert _problems([e], _plan(e)) == []


def test_placeholder_weekend_and_passed_date_fail():
    e = _entry(date="2027-01-02", linkedin="Registration opens [DATE]\nhttps://eiss-europa.com/")
    found = " | ".join(_problems([e], _plan(e)))
    assert "weekend" in found and "passed" in found and "placeholder" in found, found


def test_bluesky_over_300_fails():
    e = _entry(bluesky="x" * 301)
    assert any("over 300" in p for p in _problems([e], _plan(e)))


def test_missing_card_fails():
    e = _entry()
    assert any("missing" in p for p in _problems([e], _plan(e), card=False))


def test_entry_out_of_plan_or_stale_fails():
    e = _entry()
    assert any("no longer in the campaign plan" in p for p in _problems([e], {}))
    assert any("differs" in p for p in _problems([e], _plan(e, caption="Ten years. 512 papers.")))


def test_board_post_without_photo_fails():
    e = _entry(kind="board", slug="dr-a-b", title="Meet the board: Dr A B")
    assert any("no photo" in p for p in _problems([e], _plan(e, card={"photo": "/assets/images/none.jpg"})))


def test_a_posted_entry_is_history_and_skipped():
    e = _entry(date="2026-12-01", bluesky="x" * 400)
    assert _problems([e], {}, posted={"campaign::2026-12-01::eiss-at-ten"}) == []
    assert _problems([e], {}, posted={"campaign::2026-12-01::eiss-at-ten#linkedin"}) == []


def test_wrong_card_size_fails():
    try:
        from PIL import Image
    except ImportError:
        return
    e = _entry()
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        (root / "data" / "campaign-2027").mkdir(parents=True)
        Image.new("RGB", (800, 800), "white").save(root / "data" / "campaign-2027" / "x.png")
        old = cc.ROOT
        cc.ROOT = root
        try:
            found = [w for _, w in cc.check([e], _plan(e), set(), TODAY)]
        finally:
            cc.ROOT = old
    assert any("800 x 800" in w for w in found), found


def test_missing_field_fails():
    e = _entry()
    del e["bluesky"]
    assert any("missing bluesky" in p for p in _problems([e]))


def main() -> int:
    failures = 0
    tests = [(n, f) for n, f in sorted(globals().items()) if n.startswith("test_")]
    for name, fn in tests:
        try:
            fn()
            print(f"  ok  {name}")
        except Exception as exc:  # noqa: BLE001
            failures += 1
            print(f"FAIL  {name}: {exc!r}")
    print(f"\n{len(tests) - failures}/{len(tests)} passed.")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
