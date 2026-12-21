# The #EISS10 anniversary automation

How the machinery behind the 2027 tenth-anniversary campaign works, what to
set up, how to regenerate its assets and what to switch off afterwards. The
campaign itself (the plan, the drafts, who does what) lives in shared docs
outside the repository, because the people who run it do not all use GitHub.
Tracker: [#1871](https://github.com/EISSeuropa/EISSeuropa.github.io/issues/1871).
Every related issue and PR carries the `EISS10` label.

## What runs on its own

| Workflow | When | What it does |
| --- | --- | --- |
| `social-queue.yml` | 15th of each month, 07:00 UTC | Renders the next month's post cards and captions into `data/campaign-posts.json` and `data/campaign-2027/`, with the figures of that day, and opens a PR *Social queue: 2027-MM campaign posts* with the campaign check's report and every post, for #EISS10 and ESSC 2027 (`docs/social-campaigns.md`). Merging the PR approves the month, and a problem the check finds blocks the merge ([#2364](https://github.com/EISSeuropa/EISSeuropa.github.io/issues/2364)). |
| `campaign-metrics.yml` | 1st of each month, 07:00 UTC | Opens *Campaign metrics: YYYY-MM* with last month's figures filled in where they can be read (news items and Belvedere posts from `/feed.xml`, Bluesky followers, Anthology abstract coverage, alumni count) and rows to type in by hand (LinkedIn followers, newsletter subscribers). Reports January to December 2027 only. |
| `social-post.yml` | After a change to the news or campaign data on `master`, and weekday mornings at 07:41 UTC | Posts each new news item to the EISS LinkedIn page and to Bluesky (`eissnetwork.bsky.social`), and each campaign post (#EISS10, ESSC 2027) on its date. Skipped while `vars.SOCIAL_ENABLED` is not `true`. See `docs/news-publishing.md` ([#2056](https://github.com/EISSeuropa/EISSeuropa.github.io/issues/2056)). |

All three are on the failure alarm list, with `linkedin-version-check.yml`, which keeps the LinkedIn API version current (`failure-alarm.yml`). Every issue they
open is labelled `automated`, gets the nearest open release milestone and is
assigned to the maintainer accounts. A rerun never files the same issue twice.

## How a campaign post goes out

The campaign runs on LinkedIn and Bluesky only. X gets no campaign posts
(decided 3 December 2026, #2364). Freezing the X account itself is #2057.

1. On the 15th of each month, `social-queue.yml` runs
   `make-campaign-posts.py --schedule` for the next month and opens its
   PR, assigned to the maintainer and `SOCIAL_ASSIGNEE`. A rerun (by hand,
   with the month as input, for example `2027-01`) updates the open PR.
2. The PR body opens with the report of `scripts/check-campaign-posts.py`.
   Build sanity runs the same check strictly on any PR that changes
   `data/campaign-posts.json`, so the merge is blocked while an entry not
   yet posted has a placeholder, a passed or weekend date, a Bluesky text
   over 300 characters, a missing or wrongly sized card, a link to no page
   on the site, a "Meet the board" card with no photo, or text that differs
   from what the site's data gives today (a figure changed, a member left or
   changed title). Fix the data on master, rerun the workflow for the month,
   and the PR is rebuilt. On every other PR the check is a warning.
3. Merging the PR approves every post in it.
4. `social-post.py` reads `data/campaign-posts.json` with the news items.
   An entry goes out on the weekday run (07:41 UTC) of its date, with its
   own LinkedIn and Bluesky text and its card, and is recorded in
   `data/social-posted.json` as `campaign::<date>::<slug>`.
5. A "Meet the board" entry names its `member`. If that person has left
   the board since the month was approved (`formerMember`, or a
   `roleEndDate` from the offboarding), the post is held: it never goes
   out, the run fails and the failure alarm reports it. Delete the entry.

On the cards and in the captions, the role "Board Member" reads "Member of
the Board" (`ROLE_LABELS` in the generator). The board page is unchanged.

To withdraw a post before its date, delete its entry from
`data/campaign-posts.json` in a PR. To change a caption, edit the entry. The
ledger key depends on the date and slug only.

The monthly newsletter is not in the repository. Its eleven 2027 issues are
drafted off-repo in the shared *EISS-10-years* folder (`newsletter-2027/`,
one Mailchimp zip per issue), and Arthur Laudrain sends each one by hand
([#1868](https://github.com/EISSeuropa/EISSeuropa.github.io/issues/1868)).
The `newsletter-draft` skill (`.claude/skills/newsletter-draft/`) fills the
news and dates blocks of an issue from the items flagged `newsletter` in
`/feed.xml` and NetSec's `news.xml`, and from the "EISS dates" calendar. It
saves the result in EISS Team > Communications and sends nothing
([#2060](https://github.com/EISSeuropa/EISSeuropa.github.io/issues/2060)).

## Settings to fill in

| Setting | Where | Value |
| --- | --- | --- |
| `SOCIAL_ASSIGNEE` | Repository variable | The social media owner's GitHub handle (Eugenio Sanchez). The monthly PR and the metrics issues are then also assigned to him. |
| `BLUESKY_HANDLE` | Repository variable | Optional. The Bluesky account whose followers the metrics issue counts, `eissnetwork.bsky.social` when unset. Posting uses the secrets of the `social` environment instead (`docs/news-publishing.md`). |

Set `SOCIAL_ASSIGNEE` only once the person has accepted repository access
(Triage role is enough). `gh issue create --assignee` fails for a handle
without access, and the issue is then not filed at all. Access set-up is
tracked in [#1883](https://github.com/EISSeuropa/EISSeuropa.github.io/issues/1883).

## The pieces in the repository

- `src/_data/facts.js`, published as `/data/facts.json`: every figure the
  campaign quotes (editions, cities, Anthology papers, authors and themes,
  NetSec, board, prize laureates), computed from the data files the site
  already renders. Posts, captions and the press release read their numbers
  from here, so none is typed twice. The Anthology counts papers (516 on
  22 December 2026), not contributions. An edition's `papers` counts its own
  programme only: the Joint Policy Workshop (2019), the War in Ukraine
  conference (2023) and the Sciences Po-EISS conference (2024) are events of
  their own.
- `scripts/campaigns/eiss10.py`, rendered by `scripts/make-campaign-posts.py`: the post cards and captions of 2027
  (launch, ten throwbacks, *Meet the board*, nine Anthology themes), with the
  schedule (throwback on the second Tuesday, and on Friday 15 January, the
  first free weekday after the launch, in January, board members on
  Wednesdays from 3 February, Thursday being the weekly welcome's day, a theme on the fourth Tuesday, nothing in June or August).
  English captions only, one for LinkedIn and one for Bluesky (300
  characters at most).
- `scripts/derive-anniversary-logo.py`: the two marks
  (`src/assets/images/brand/eiss-10-lockup.svg`, the anniversary logo, and
  `eiss-10-roundel.svg`, the seal) and the export set of logos, profile
  pictures (lockup and "10" side by side), banners and email images. See `BRAND.md` for the marks.
- `scripts/campaign-metrics.py`: the logic behind the metrics workflow,
  runnable locally.

## Regenerating assets

Both generators render through headless Chrome (macOS default path, or set
`$CHROME`) and need Python with `fonttools`, `brotli` and `Pillow`:

```bash
python3 scripts/derive-anniversary-logo.py <export-dir>
```

```bash
python3 scripts/make-campaign-posts.py <export-dir>/posts-2027 --campaign eiss10
```

That writes the export set for the shared folder. With `--schedule` in place
of the folder, it writes the month into `data/` for posting, as the
monthly workflow does. `make-campaign-posts.py` takes `--month 2027-02`
for one month, `--quarter 2027Q2` for one quarter and `--no-images` to rewrite only the captions. Rerun it after a
board change or a large Anthology update so the figures stay current. The
export set lives off-repo, in the shared *EISS-10-years* folder, with a README
saying where each file goes.

## Things that have gone wrong once

- **The `news` label publishes.** An issue labelled `news` becomes a public
  news item and a feed entry. A planning issue went live this way and had to
  be withdrawn ([#1872](https://github.com/EISSeuropa/EISSeuropa.github.io/pull/1872)).
  Never put `news` on campaign planning issues.
- **Chrome can finish writing a screenshot after it exits.** Both generators
  crop from a side file and assert the final size for this reason. If an
  export ever comes out 400 px too tall, that is the cause.

## After the campaign

Plan this for January 2028:

- The queue and metrics workflows go quiet on their own: the post schedule
  ends in December 2027, and the metrics report stops after December 2027.
  Delete `campaign-metrics.yml` and `scripts/campaigns/eiss10.py` at
  leisure. The campaign pipeline itself (`docs/social-campaigns.md`) stays
  for later campaigns.
- Revert profile pictures and banners to the regular logo on 1 January 2028.
  Keep the anniversary marks in `src/assets/images/brand/` as an archive.
- Set `PHOTO_LOCKUP` in `scripts/make-share-cards.py` back to
  `logo-lockup.svg` and rerun `python3 scripts/make-share-cards.py index`.
  The default share card uses the anniversary lockup since #2432.
- Keep `facts.js`: the press kit and future releases can use it.
