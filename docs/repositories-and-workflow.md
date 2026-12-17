# EISS repositories and team workflow

**Audience: anyone starting work on EISS's code, including a new Claude
session.** One page on what each repository is, how the three depend on
each other, and how the team decides where work lives. Each repository's
`CLAUDE.md` carries a short version of this page and links here. When
something below changes, update this page and the short version in all
three `CLAUDE.md` files in the same round of PRs.

This repository is public, so nothing private goes here. The private
details (script IDs, the credential, the operating procedures) are in
`EISSeuropa/workspace-ops` and in the EISS DevOps handbook on Drive.

## The three repositories

| | `EISSeuropa.github.io` | `netsec.github.io` | `workspace-ops` |
|---|---|---|---|
| What it is | eiss-europa.com: the EISS site, the Anthology and Atlas, the conference pages, the internal dashboard | netsec-cost.eu: the site of COST Action CA24154 and its member Directory | The Apps Script projects behind EISS's Google Workspace: joining and leaving, backups, the status web app |
| Visibility | Public | Public | Private |
| Default branch | `master` | `main` | `main` |
| Built with | Eleventy 3 and Nunjucks (`src/`) | Hand-written HTML in three locales, JSON read in the browser, Python builders | Apps Script (`.gs`), deployed with clasp 3 |
| Deploys | GitHub Pages, on every push to `master` | GitHub Pages, on every push to `main` | "Deploy Apps Script" workflow, on every merge to `main` |
| Merging | Squash, four required checks, only the maintainer merges | Squash, auto-merge | Merge commit, by the maintainer |
| Releases | SemVer, `scripts/release.sh`, `CHANGELOG.md` | SemVer, `scripts/release.sh`, `CHANGELOG.md` | None |
| Rules | `CLAUDE.md` and `.claude/skills/` | `CLAUDE.md`, `.github/CLAUDE.md` and `.claude/skills/` | `CLAUDE.md` and `README.md` |

A fourth repository, `EISSeuropa/internal-redirect`, holds only the
redirect that makes `internal.eiss-europa.com` lead to `/internal.html`
here (`docs/admin-guide.md`). GitHub Pages also publishes it at
`eiss-europa.com/internal-redirect/`, so its name must not match a path
on this site.

Dr Arthur Laudrain maintains all three and is the person who merges.

## How they depend on each other

![Map of the EISS and NetSec platforms in December 2026. The Google Workspace projects (Directory export, Indico dates, the status web app, Joining and leaving, Belvedere reminders, release emails and weekly backups) exchange data with eiss-europa.com. Indico feeds both sites and the EISS dates calendar. eiss-europa.com sends the Anthology indexes to netsec-cost.eu, which sends back Directory and events data. The COST directory syncs weekly to netsec-cost.eu. The news form feeds both sites and LinkedIn and Bluesky, and Mailchimp stands apart.](images/platform-map.png)

The map simplifies the table below and dates from December 2026. The
table is authoritative. The map is a design on the maintainer's Claude
canvas, exported at 3840 by 2160 pixels. The DevOps, Staff and Volunteer
handbooks and the Volunteer Onboarding Slides carry copies of the PNG,
so a change to the map goes to them as well.

Each row is a contract: the consumer reads a file or address the
producer publishes. Renaming, moving or reshaping one breaks the
consumer, usually without failing the producer's CI. Before changing a
producer's side, find the consumer in the other repository
(`gh api -X GET search/code -f q='<file name> org:EISSeuropa'`) and
change both, or keep the old shape.

| Producer | What | Consumer |
|---|---|---|
| NetSec | `directory-index.json` at the site root | EISS `sync-netsec-directory.yml` and `scripts/sync-netsec-directory.mjs`: Anthology authors link to NetSec profiles |
| EISS | `/data/authors-index.json` | NetSec `scripts/build-profile-pages.py`: profiles link to the Anthology |
| EISS | `/data/anthology-index.json` | NetSec `assets/js/essc-programme.js`: the ESSC programme links papers |
| EISS and NetSec | The Pagefind index at `/pagefind/` (`pagefind-entry.json` and its shards), published by each deploy with the same Pagefind version | The other site's search box, as a second Pagefind instance (`createInstance`): results from both sites (EISS `src/assets/js/search.js`, NetSec `assets/js/site.js`, #2480). Each side reads the other's index only while the versions match. The weekly `link-check.yml` run here alerts when they differ |
| EISS | `/data/search-synonyms.json` (`groups[].terms`, `groups[].theme`, `themes.<key>.label` and `.url` per locale) | EISS `src/assets/js/search.js` and NetSec `assets/js/site.js`: query expansion and the theme link (#2482). Both sites carry `search-expand.js`, kept identical |
| NetSec | `keywords` in `directory-index.json` | EISS `scripts/build-semantic-neighbours.py` in `semantic-neighbours.yml` (Tuesdays): NetSec researchers on Anthology paper pages (#2484) |
| NetSec | `data/events.json` on `main` (`uid`, `displayDate`, `applicationDeadline`) | EISS `src/_data/netsecEvents.js`: the Training School dates on `/2027` (EN, FR, DE) and `/NetSecSchool.html`, and through it `src/_data/dashboard.js`: Timeline tiles on the internal dashboard |
| NetSec | `data/bios.json`, `data/wg.json`, `data/mc-members.json` and the git history of `main` | EISS `src/_data/netsecReport.js`: the NetSec report tab |
| NetSec and EISS | Workflow runs | EISS `src/_data/systemHealth.js`: Platform status tab |
| workspace-ops (`status`) | The EISS status web app, and its `?view=dates` | EISS `src/_data/systemHealth.js` (Workspace card) and the Key dates on the dashboard (fallback: `keyDates` in `src/_data/site.js`) |
| workspace-ops (`status`, fed by `intern-lifecycle`) | The "Volunteer accounts" check's `counts` (`activeVolunteers`, `pending`, `upcoming`, `ending`, and from the "Volunteer applications" Sheet `applications`, `applicationsNew`, `applicationsAccepted`) and `people` (`pending`, `upcoming`: name, role, cohort, start, for consenting people only) | EISS `src/_data/systemHealth.js`: the Volunteers tab and the Systems tile's Issue (#2235) |
| workspace-ops (`status`, fed by `intern-lifecycle`) | The "Volunteer accounts" check's `people.active`: `name` (as `board.json` writes it) and `end` (YYYY-MM-DD) from the lifecycle sheet's End date, for Active people who already have a card | EISS `sync-board.py` in `sync-board.yml` (every second day): `roleEndDate` in `board.json`, ahead of the cohort (#2300) |
| workspace-ops (`status`) | `?view=belvedere`: `stages`, `nextDue` and `posts` (title, stage, due, author, language, next, owner) from the "Belvedere tracker" Sheet, with author and owner only for people on `board.json` | EISS `src/_data/systemHealth.js`: the Belvedere tab (#2238, #2277) |
| workspace-ops (`status`) | `?view=dates`: the `uid` and `deadline` keys of the "EISS dates" calendar | NetSec `scripts/sync-calendar-dates.py`, in the daily Indico sync: the `start`, `end` and `applicationDeadline` of events not on Indico (netsec.github.io#2133) |
| EISS | `src/_data/cohorts.json` and `src/_data/board.json` on `master` | workspace-ops `intern-lifecycle`: cohort dates, the cohort question on the application form, the Joining Form and the bios form, and the Website check column |
| EISS | `/blog/index.json`: the published English posts (`title`, `url`, `date`, `author`, `draft`, the Google Doc ID) | workspace-ops `belvedere-reminders`: the months already taken when it books a publication day, and the tracker rows it sets to Published (#2349) |
| workspace-ops (`intern-lifecycle`) | A row in the board entries Form's response sheet | EISS `sync-board.yml` (every second day): the PR that updates `board.json` |
| EISS | `roleEndDate` and `socialConsent` in `board.json` | EISS `team-welcome.yml` (Thursdays): the weekly goodbye post (#2324) |
| NetSec | Its latest GitHub Release (`releases/latest`): the name `vX.Y.Z — Title`, the body's `### For the team` section or its lede | EISS `src/_data/latestReleases.js`: the release card on the internal dashboard |
| EISS and NetSec | The `releases.atom` feed of each repository, and the `For the team` heading in a release body | workspace-ops `release-notes`: the release email to staff@, board@ and internship@ |
| Indico (`indico.eiss-europa.com`, hosted apart from all three) | Category exports | `sync-indico.py` in both sites. Neither repository changes Indico |

The name key that joins people across the two sites is `name_key()`,
defined in NetSec's `scripts/sync-bios.py` and ported unchanged to the
Anthology build. NetSec's `docs/cross-repo-workflow.md` covers the
two sites' shared patterns and the "Ported from" convention for a fix
that both need.

## Where work lives

- A change to a website, its code or an automation, including
  `workspace-ops`, is a GitHub issue in the repository it touches, with
  a milestone. Work for the cross-repo Project board is described in
  the `cross-repo-project` skill.
- Team work with an owner and a date, or a manual step in an app, goes
  by email, or as an assigned comment in the Doc or Sheet it concerns.
  Google Chat was retired on 29 November 2026, and the Project Manager
  app on 1 November 2026.
- Never copy one into the other. A request that depends on an issue
  links to it.
- Website work offered to volunteers carries `help wanted` (and
  `good first issue` for tasks that assume no knowledge of the
  repository). `needs-review` means a maintainer reads the result.
  A volunteer claims a task by commenting on the issue.
  `docs/internship-handbook.md` has the rest.

## Notifications and failure alerts

IT alerts go to admin@eiss-europa.com and day-to-day notifications to
arthur.laudrain@eiss-europa.com, in all three repositories, and nothing
fails silently. [`notifications.md`](notifications.md) has the rule,
the route each channel takes, every workflow and Apps Script trigger,
and the checklist for a new automation.

## Where documents live

| Kind | Place |
|---|---|
| How a system works, and why it changed | The repository's `docs/` or `README.md`, updated in the same PR |
| How EISS operates a system, and who holds access | EISS DevOps handbook, in EISS Restricted > DevOps |
| Staff guides | EISS Team > Guides and procedures |
| Drafts | Google Docs in the EISS Team shared drive |
| Admin, finance, board papers, personal data | EISS Restricted |
| Passwords, tokens, recovery codes | The password manager only |
| Routine IT reports | Issue #1939 here, in wording safe for a public repository |

## Changing each repository

- The two sites: branch from a freshly fetched default branch, set the
  milestone, add an `[Unreleased]` bullet for a visible change, open the
  PR, and leave it for the maintainer to merge (on EISS) or arm squash
  auto-merge (on NetSec). Leave a visual change for a preview review. After the PR opens, its branch is frozen: follow-ups go in a
  fresh PR. Each `CLAUDE.md` §2 has the detail.
- `workspace-ops`: open a PR. The "Tests" workflow runs every project's
  `test*.mjs`. Merging deploys the changed projects, and stops on a
  project whose live code was edited in the browser. A change of
  permissions, a one-off function and triggers still need admin@ in the
  Apps Script editor. Its `README.md` has the detail.
- Translations (both sites): FR and DE copy may come from Claude or any
  other machine-translation tool. Merging the PR approves the
  translation. The PR says which strings are machine translations.

## Collaborators

`EISSeuropa.github.io` belongs to a personal account, so a collaborator
has a single level of access: push and merge. The "Restrict updates"
ruleset blocks every merge into `master` except the owner's, so a
collaborator's PR always waits for the maintainer
(`docs/branch-protection.md`).

Once:

1. Accept the invitation to the repository.
2. Clone it: `git clone https://github.com/EISSeuropa/EISSeuropa.github.io`.

For each change:

1. Branch from freshly fetched `origin/master`:
   ```
   git fetch origin
   git checkout -b <branch> origin/master
   ```
2. Commit, then push with `git push -u origin <branch>`.
3. Open the PR against `master`. Set the milestone and labels.
4. Do not arm auto-merge. It cannot merge under the ruleset and only
   hides the maintainer's merge button.
5. Answer review comments by pushing to the same branch, and say in the
   PR when it is ready. If it conflicts with `master`, rebase onto
   `origin/master` and force-push your branch.
6. After the merge, delete the branch.

A fork works the same way, with the fork as `origin` and this repository
as `upstream`. It is not needed.

A cloud Claude session for a collaborator works on its `claude/...`
branch as usual and does not arm auto-merge.

## Claude sessions

A session runs either on the maintainer's Mac (Claude Code desktop or
CLI) or in the cloud (claude.ai/code). The rules are the same, and the
tools differ.

| Step | On the Mac | In a cloud session |
|---|---|---|
| Branch | `git fetch origin && git checkout -b <branch> origin/<default>` | The session names a `claude/...` branch. Create or reset it from freshly fetched `origin/<default>` before the first edit |
| Open a PR | `gh pr create --milestone ...` | GitHub connector `create_pull_request`, then `issue_write` (method `update`, the PR number, the milestone number) to set the milestone. Without the connector: `gh api repos/<owner>/<repo>/pulls -f title=... -f head=<branch> -f base=<default> -f body=...`, then `gh api -X PATCH repos/<owner>/<repo>/issues/<n> -F milestone=<number> -f 'labels[]=<label>'` |
| Merge | EISS: none, the maintainer merges with the bypass. NetSec: `gh pr merge --auto --squash` | EISS: none. NetSec: `enable_pr_auto_merge` with `mergeMethod: SQUASH` |
| Auto-fix | `set_monitor` in the desktop app | `subscribe_pr_activity` |
| Issues | `gh issue create --milestone ...` | `issue_write` (method `create`, `milestone` number). Without the connector: `gh api repos/<owner>/<repo>/issues -f title=... -f body=... -F milestone=<number>` |
| Search | `gh` | `gh api -X GET search/issues` or `search/code`. `gh pr` and `gh issue` do not work in a cloud session |
| Deploy Apps Script | `clasp push` by hand, or merge | Merge only: no clasp credential reaches a session |
| Another repository | Already cloned | `add_repo`, if the session was not started with it |

A cloud session can read and change all three repositories when they
are attached. It cannot read Drive's EISS Restricted unless the Google
Drive connector is on, and it never holds the clasp credential.
