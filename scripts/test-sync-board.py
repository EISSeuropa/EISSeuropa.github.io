#!/usr/bin/env python3
"""Tests for the `joined` date, the `socialConsent` flag and the staff-only
functional responsibility that
scripts/sync-board.py writes into board.json (#2219), the link checks (#2287)
and the end dates taken from the lifecycle sheet (#2300). No network: rows are
built by hand and no photo is downloaded.

Run: python3 scripts/test-sync-board.py (needs `requests`, which
sync-board.py imports, so CI runs it after installing scripts/requirements.txt).
"""
from __future__ import annotations

import importlib.util
import json
import sys
import types
from pathlib import Path

_MOD = Path(__file__).resolve().parent / "sync-board.py"
_spec = importlib.util.spec_from_file_location("sync_board", _MOD)
sb = importlib.util.module_from_spec(_spec)
sys.modules["sync_board"] = sb
_spec.loader.exec_module(sb)

COLS = json.loads((Path(__file__).resolve().parent / "board-source.json").read_text(encoding="utf-8"))["columns"]
ROLE = {"label": "Support Staff", "kind": "support", "tier": 100}
AGREE = ("I agree that EISS may name me and show my photo, role and institution in its posts on "
         "social media, such as LinkedIn and Bluesky, including a welcome post when I join. "
         "I can withdraw this consent at any time.")
DECLINE = "No, leave me out of EISS's social media posts."


def _row(social: str | None = None, **extra) -> dict:
    row = {COLS["name"]: "Ada Example", COLS["role"]: "Support Staff",
           COLS["institution"]: "Example University", COLS["consent"]: "Yes"}
    if social is not None:
        row[COLS["socialConsent"]] = social
    row.update(extra)
    return row


def test_a_volunteer_has_no_functional_responsibility():
    cohort = "Winter 2027 (4 January to 26 February 2027)"
    row = _row(**{COLS["cohort"]: cohort, COLS["functionalResponsibility"]: "Conference Coordinator"})
    assert "functionalResponsibility" not in sb.build_from_row(row, COLS, ROLE, None)
    prior = {"name": "Ada Example", "functionalResponsibility": "Conference Coordinator"}
    assert "functionalResponsibility" not in sb.build_from_row(_row(**{COLS["cohort"]: cohort}), COLS, ROLE, prior)


def test_staff_keep_their_functional_responsibility():
    row = _row(**{COLS["functionalResponsibility"]: "Conference Coordinator"})
    assert sb.build_from_row(row, COLS, ROLE, None)["functionalResponsibility"] == "Conference Coordinator"


def test_a_volunteer_without_a_cohort_has_no_functional_responsibility():
    row = _row(**{COLS["role"]: "Volunteer", COLS["functionalResponsibility"]: "Conference Coordinator"})
    assert "functionalResponsibility" not in sb.build_from_row(row, COLS, ROLE, None)
    prior = {"name": "Ada Example", "functionalResponsibility": "Conference Coordinator"}
    assert "functionalResponsibility" not in sb.build_from_row(_row(**{COLS["role"]: "Volunteer"}), COLS, ROLE, prior)


def test_staff_who_pick_a_cohort_keep_their_functional_responsibility():
    row = _row(**{COLS["role"]: "Staff", COLS["cohort"]: "Winter 2027 (4 January to 26 February 2027)",
                  COLS["functionalResponsibility"]: "Conference Coordinator"})
    assert sb.build_from_row(row, COLS, ROLE, None)["functionalResponsibility"] == "Conference Coordinator"


def test_volunteer_and_staff_answers_are_support_staff():
    roles = json.loads((Path(__file__).resolve().parent / "board-source.json").read_text(encoding="utf-8"))["roles"]
    support = next(r for r in roles if r["label"] == "Support Staff")
    assert {"Volunteer", "Staff"} <= set(support["aliases"])
    for answer in ("Volunteer", "Staff", "Support Staff"):
        assert not any(answer == r["label"] or answer in r.get("aliases", []) for r in roles if r is not support)
    person = sb.build_from_row(_row(**{COLS["role"]: "Volunteer"}), COLS, support, None)
    assert person["role"] == "Support Staff"


def test_the_column_is_mapped():
    assert COLS["socialConsent"] == "Social media"


def test_a_new_entry_is_stamped_with_today():
    person = sb.build_from_row(_row(), COLS, ROLE, None)
    assert person["joined"] == sb.today_utc()


def test_a_returning_entry_keeps_its_date():
    person = sb.build_from_row(_row(), COLS, ROLE, {"name": "Ada Example", "joined": "2026-12-01"})
    assert person["joined"] == "2026-12-01"


def test_an_entry_from_before_the_field_gets_none():
    person = sb.build_from_row(_row(), COLS, ROLE, {"name": "Ada Example"})
    assert "joined" not in person


def test_agreement_sets_the_flag():
    assert sb.build_from_row(_row(AGREE), COLS, ROLE, None)["socialConsent"] is True


def test_no_clears_the_flag():
    prior = {"name": "Ada Example", "socialConsent": True}
    assert "socialConsent" not in sb.build_from_row(_row(DECLINE), COLS, ROLE, prior)


def test_a_blank_answer_keeps_the_earlier_one():
    prior = {"name": "Ada Example", "socialConsent": True}
    assert sb.build_from_row(_row(""), COLS, ROLE, prior)["socialConsent"] is True
    assert "socialConsent" not in sb.build_from_row(_row(""), COLS, ROLE, None)


def test_a_sheet_without_the_column_keeps_the_earlier_one():
    prior = {"name": "Ada Example", "socialConsent": True}
    assert sb.build_from_row(_row(None), COLS, ROLE, prior)["socialConsent"] is True
    assert "socialConsent" not in sb.build_from_row(_row(None), COLS, ROLE, None)


def test_the_answer_is_read_case_and_space_insensitively():
    assert sb.build_from_row(_row("  " + AGREE.upper() + " "), COLS, ROLE, None)["socialConsent"] is True


def test_the_pr_body_names_a_consent_change():
    assert "social media consent" in sb.describe_field_changes({"socialConsent": True}, {})


# Link checks for the PR body (#2287). The network is replaced by stubs.

def _board(**links) -> dict:
    return {"members": [], "support": [{"name": "Hugo Example", "links": links}]}


def _no_net(url):
    raise AssertionError("no network call expected")


def test_a_host_without_a_real_domain_is_reported():
    problem = sb.link_reach_problem("https://www.hugo", resolves=lambda h: False,
                                    http_status=_no_net, skip_domains=())
    assert problem and "www.hugo" in problem
    lines = sb.link_problems(_board(), _board(website="https://www.hugo"),
                             reach=lambda u: sb.link_reach_problem(u, resolves=lambda h: False,
                                                                   http_status=_no_net, skip_domains=()))
    assert len(lines) == 1 and "Hugo Example" in lines[0] and "website" in lines[0]


def test_a_host_without_a_dot_is_reported_offline():
    assert "domain ending" in sb.link_shape_problem("website", "https://hugo")


def test_a_website_under_linkedin_is_reported():
    lines = sb.link_problems(_board(), _board(linkedin="https://www.hugo-example.nl"), network=False)
    assert len(lines) == 1 and "is not on linkedin.com" in lines[0]


def test_other_profile_hosts_are_checked():
    assert sb.link_shape_problem("bluesky", "https://twitter.com/x") is not None
    assert sb.link_shape_problem("twitter", "https://x.com/example") is None
    assert sb.link_shape_problem("linkedin", "https://uk.linkedin.com/in/example") is None
    assert sb.link_shape_problem("orcid", "https://orcid.org/0000-0002-1825-0097") is None
    assert "ORCID iD" in sb.link_shape_problem("orcid", "https://orcid.org/0000-0002-1825-0098")


def test_a_valid_entry_gives_no_warning():
    links = {"website": "https://example.org", "linkedin": "https://www.linkedin.com/in/example",
             "orcid": "https://orcid.org/0000-0002-1825-0097", "publicEmail": "hugo@example.org"}
    reach = lambda u: sb.link_reach_problem(u, resolves=lambda h: True,
                                            http_status=lambda u: 200, skip_domains=("linkedin.com",))
    assert sb.link_problems(_board(), _board(**links), reach=reach) == []


def test_only_new_or_changed_links_are_checked():
    old = _board(website="https://www.hugo")
    assert sb.link_problems(old, old, reach=_no_net) == []


def test_a_404_is_reported_and_a_bot_refusal_is_not():
    check = lambda status: sb.link_reach_problem("https://example.org/gone", resolves=lambda h: True,
                                                 http_status=lambda u: status, skip_domains=())
    assert "404" in check(404)
    assert check(403) is None and check(999) is None and check(None) is None


def test_a_skipped_domain_gets_the_dns_lookup_only():
    assert sb.link_reach_problem("https://www.linkedin.com/in/x", resolves=lambda h: True,
                                 http_status=_no_net, skip_domains=("linkedin.com",)) is None


def test_the_pr_body_lists_links_to_check():
    body = sb.compose_rich_body(_board(), _board(website="https://www.hugo"), [],
                                ["- **Hugo Example**, website: `https://www.hugo` does not exist"])
    assert "### Links to check (1)" in body and "Hugo Example" in body
    assert "Links to check" not in sb.compose_rich_body(_board(), _board(), [], [])


# End dates from the lifecycle sheet (#2300). The status web app is replaced by stubs.
COHORT = "Winter 2027 (4 January to 26 February 2027)"


def _status(*active) -> dict:
    return {"checks": [{"name": "Weekly backups"},
                       {"name": "Volunteer accounts", "people": {"pending": [], "upcoming": [], "active": list(active)}}]}


def test_the_status_address_is_read_from_system_health():
    assert sb.workspace_status_url().startswith("https://script.google.com/macros/s/")


def test_the_sheet_date_wins_over_a_cohort():
    entry = sb.build_from_row(_row(**{COLS["cohort"]: COHORT}), COLS, ROLE, None)
    assert entry["roleEndDate"] == "2027-02-26"
    ends = sb.sheet_end_dates(lambda url: _status({"name": "Ada Example", "end": "2027-03-12"}))
    assert sb.apply_sheet_end_dates([entry], ends) == [("Ada Example", "2027-02-26", "2027-03-12")]
    assert entry["roleEndDate"] == "2027-03-12"


def test_a_name_matches_as_the_sync_matches_people():
    ends = sb.sheet_end_dates(lambda url: _status({"name": "Ada B. Example", "end": "2026-12-11"}))
    entry = {"name": "Dr Ada Example"}
    assert sb.apply_sheet_end_dates([entry], ends) == [("Dr Ada Example", "", "2026-12-11")]


def test_the_same_date_is_not_listed():
    entry = {"name": "Ada Example", "roleEndDate": "2026-12-11"}
    ends = sb.sheet_end_dates(lambda url: _status({"name": "Ada Example", "end": "2026-12-11"}))
    assert sb.apply_sheet_end_dates([entry], ends) == []


def test_an_unreachable_app_changes_nothing():
    def down(url):
        raise OSError("timed out")
    entry = sb.build_from_row(_row(**{COLS["cohort"]: COHORT}), COLS, ROLE, None)
    assert sb.sheet_end_dates(down) == {}
    assert sb.sheet_end_dates(lambda url: {"checks": [{"name": "Volunteer accounts"}]}) == {}
    assert sb.sheet_end_dates(lambda url: "<html>Sign in</html>") == {}
    assert sb.apply_sheet_end_dates([entry], {}) == [] and entry["roleEndDate"] == "2027-02-26"


def test_a_name_with_no_card_is_ignored():
    entry = {"name": "Ada Example", "roleEndDate": "2027-02-26"}
    ends = sb.sheet_end_dates(lambda url: _status({"name": "Zed Other", "end": "2026-12-11"}))
    assert sb.apply_sheet_end_dates([entry], ends) == [] and entry["roleEndDate"] == "2027-02-26"


def test_a_malformed_date_is_ignored():
    ends = sb.sheet_end_dates(lambda url: _status({"name": "Ada Example", "end": "11 December"}, {"name": 3, "end": "2026-12-11"}))
    assert ends == {}


def test_the_pr_body_lists_end_dates_from_the_sheet():
    body = sb.compose_rich_body(_board(), _board(), [], [], [("Hugo Example", "2026-12-01", "2026-12-11")])
    assert "### End dates from the lifecycle sheet (1)" in body and "2026-12-11 (was 2026-12-01)" in body
    assert "lifecycle sheet" not in sb.compose_rich_body(_board(), _board(), [], [], [])


def test_a_title_added_in_the_form_keeps_the_address():
    """#2284: the slug is fixed when a person first appears."""
    prior = {"name": "Ada Example", "role": "Support Staff"}
    row = _row(**{COLS["title"]: "Mr"})
    assert sb.build_from_row(row, COLS, ROLE, prior)["slug"] == "ada-example"
    assert sb.build_from_row(row, COLS, ROLE, {**prior, "slug": "pinned"})["slug"] == "pinned"
    assert sb.build_from_row(row, COLS, ROLE, None)["slug"] == "mr-ada-example"
    assert sb.carry_over(prior, {})[0]["slug"] == "ada-example"


def test_the_cohort_key_is_written_and_kept():
    """#2305: the cohort survives an end date taken from the lifecycle sheet."""
    label = "Winter 2027 (4 January to 26 February 2027)"
    vol = sb.build_from_row(_row(**{COLS["role"]: "Volunteer", COLS["cohort"]: label}), COLS, ROLE, None)
    assert vol["cohort"] == "winter-2027" and vol["roleEndDate"] == "2027-02-26"
    prior = {**vol, "roleEndDate": "2027-03-31"}
    assert sb.build_from_row(_row(**{COLS["role"]: "Volunteer"}), COLS, ROLE, prior)["cohort"] == "winter-2027"
    assert "cohort" not in sb.build_from_row(_row(**{COLS["role"]: "Staff"}), COLS, ROLE, prior)


def _standalone() -> int:
    failures = 0
    tests = [(n, f) for n, f in sorted(globals().items())
             if n.startswith("test_") and isinstance(f, types.FunctionType)]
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
    sys.exit(_standalone())
