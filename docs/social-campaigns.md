# Social media campaigns

How EISS runs a social media campaign on LinkedIn and Bluesky from the
site's data (#2364, #2374): the posts are generated, approved a month at a
time in a PR that a check can block, then posted on their dates. Two
campaigns run in 2027:

| Campaign | Module | Tag | Window | Tracker |
| --- | --- | --- | --- | --- |
| #EISS10, the anniversary year | `scripts/campaigns/eiss10.py` | #EISS10 | 13 January to 28 December 2027 | #1871, `docs/anniversary-2027.md` |
| ESSC 2027 in Belgrade | `scripts/campaigns/essc2027.py` | #ESSC2027 | 11 January to 9 June 2027 | #2374 |

## The pipeline

1. On the 15th of each month, `social-queue.yml` runs
   `scripts/make-campaign-posts.py --schedule --month <next month>` for every
   campaign. Each module's `posts()` writes the month's posts from the site's
   data, and the script renders each card (1200 x 1200, the EISS design
   system, #EISS10 version) into `data/campaign-2027/` and each entry into
   `data/campaign-posts.json`. An entry names its `campaign`. One written
   before #2374 has none and is #EISS10's.
2. The workflow opens the PR *Social queue: 2027-MM campaign posts*, one
   section per campaign, headed by the report of
   `scripts/check-campaign-posts.py`. Build sanity runs the check strictly on
   any PR that changes `data/campaign-posts.json`. A problem blocks the
   merge: a placeholder, a passed or weekend date, a Bluesky text over 300
   characters, a missing or wrongly sized card, a dead link, a board card
   without a photo, text that differs from what the site's data gives today,
   two posts on the same day, or a reshare page with no LinkedIn
   organisation. Fix the data on master, rerun the workflow for the month,
   and the PR is rebuilt.
3. Merging the PR approves the month. `scripts/social-post.py` posts each
   entry on the weekday run (07:41 UTC) of its date, with its own LinkedIn and
   Bluesky text and its card, and records it in `data/social-posted.json` as
   `campaign::<date>::<slug>`.
4. An entry with `reshare` (keys of `data/social-accounts.json`) is then
   reshared on LinkedIn by those pages, through the Posts API's
   `reshareContext` and the same token. The token's member administers both
   the EISS and the NetSec page. A reshare is recorded as
   `<key>#linkedin-<page>`, and the EISS post's URN is kept in the ledger's
   `linkedin_urns`, so a failed reshare is retried alone and the EISS post
   never goes out twice.
5. A "Meet the board" entry names its `member`. If that person has left since
   the month was approved, the post is held, the run fails and the failure
   alarm reports it.

A tagged account in a caption (`@NetSec`) becomes a LinkedIn mention and a
Bluesky mention, as in news items. LinkedIn's Collaborative Posts (July
2026) are created in the page composer with an invitation that the other
page accepts. The Posts API documentation (version 2026-11) has no field for
them, so they are not automated.

## ESSC 2027

Decided on 3 December 2026 (#2374). EISS posts, each LinkedIn post mentions
@NetSec, and NetSec's page reshares it. Posts during the Training School and
the conference (from 8 June) are made by hand. All from the site's data:

| Kind | When | Source |
| --- | --- | --- |
| `panel` | one closed panel a weekday, on the eight free weekdays before proposals close (11 to 25 January) | `cfp.themes` in `src/_data/conferences.js` |
| `countdown` | one week before and on the day of each public deadline in the EISS dates (proposals due, registration), and one week before the conference (3 June) | `keyDates` in `src/_data/site.js`, matched by `PUBLIC_DEADLINE` |
| `training-school` | the weekday before the NetSec Training School opens (7 June) | NetSec's published `data/training-school.json` |

One post a day across all campaigns (decided 7 December 2026). The
countdowns and the Training School post are placed first, on the weekday
before their date when that day is taken. The panels then fill the free
weekdays before the call closes, skipping the days of #EISS10's posts. In
January 2027 that gives panels on 11, 12, 15, 18, 20, 21, 22 and 25 January,
with #EISS10 on 13 (launch) and 14 January (Paris 2017 throwback) and the
countdowns on 19 and 26 January. A last-day countdown keeps its date, and
the check reports a clash.

The Training School runs from 8 to 11 June and its participants attend the
conference on 10 and 11 June, as the 7 June post says.

A registration deadline added to the EISS dates gets its two countdown posts
at the next monthly run. Phase 2, the open panels once the programme is
known, and practical information for participants follow when their data
exists (#2374).

## On the dashboard

The Social media tab of `/internal.html` (#2392) shows the publication
calendar, each post's status (planned, approved, published, missed), its card
and Drive material, and what is left to do. It reads
`src/data/social-plan.json`, written by
`python3 scripts/make-campaign-posts.py --plan-json src/data/social-plan.json`
and refreshed in each monthly queue PR. A campaign module may define
`todos(data)`, open items as `{key, date}` that the tab words in English,
French and German (`dash.social.todos` in `src/_data/i18n.js`). The Drive
folders and captions docs are listed in `src/_data/socialCalendar.js`
(`MATERIAL`). Add a captions doc there when a month's doc is created.

## Adding a campaign

1. Write `scripts/campaigns/<id>.py` with `ID`, `NAME`, `TAG`, `TRACKER`,
   `RESHARE`, `load()` and `posts(data)`. Each post is a dict with `date`,
   `kind`, `slug`, `title`, `card` (`eyebrow`, `headline`, `lines`, and an
   optional `photo` or `bars`), `caption` (LinkedIn) and `bluesky`. Slugs
   must be unique within a kind and a date.
2. Add the id to `CAMPAIGN_IDS` in `scripts/make-campaign-posts.py`, and its
   Drive folder to `MATERIAL` in `src/_data/socialCalendar.js`.
3. Check the plan without writing anything:
   `python3 scripts/make-campaign-posts.py /tmp/preview --campaign <id> --month 2027-MM`.
4. Rerun the queue workflow for a month already queued to add the new
   campaign's posts to it.
