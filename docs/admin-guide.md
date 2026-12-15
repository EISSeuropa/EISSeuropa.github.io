# EISS website: operator and handover guide

The EISS website runs on a one-person bus factor. The maintainer (Dr
Arthur Laudrain, the EISS Technology Coordinator) holds the access and
the operating knowledge. This guide exists so the site survives that
person being unavailable. It is the map a board member or a successor
opens first.

The six per-pipeline docs alongside this one go deep on one system
each. This guide stays wide. It inventories what the site depends on,
gives recipes for the handful of routine tasks, lists first-response
steps by symptom, and closes with a handover checklist.

Cross-references, by topic:

- Board bios pipeline: [`board-bios-setup.md`](board-bios-setup.md)
- Indico programme integration: [`indico-programme-integration.md`](indico-programme-integration.md)
- Indico API token: [`indico-api-token.md`](indico-api-token.md)
- Adding a conference year: [`new-conference.md`](new-conference.md)
- Translations: [`i18n.md`](i18n.md)
- Roadmap and milestones: [`roadmap-2026.md`](roadmap-2026.md)
- Standing AI-assist rules: [`../CLAUDE.md`](../CLAUDE.md)

---

## 1. External assets and access inventory

Everything the live site leans on, what it controls, and who holds the
keys. **No secrets, tokens, or passwords appear here.** This section
records where each credential lives, not its value. When you read
"password manager", that means the maintainer's personal vault, which a
successor inherits through the handover in section 4.

### GitHub repository and Actions

- **What it is.** `github.com/EISSeuropa/EISSeuropa.github.io`, an
  Eleventy 3 + Nunjucks static site under the `EISSeuropa` GitHub
  account, which is a user account and not an organisation. `master` is the single long-lived branch. Every change
  lands as one squashed commit.
- **What it controls.** Source, build, the automated sync workflows,
  the release tooling, and the issue and milestone backlog. This is the
  authoritative source for the whole site.
- **Access.** The maintainer holds the `EISSeuropa` login, which owns
  this repo, `EISSeuropa/internal-redirect` and the NetSec site's repo. A user
  account has no Owners to add, so the login itself is what passes on.
  The board should know where a sealed copy of it is kept, so the repos
  cannot be orphaned (see section 4). The automated PRs and issues are assigned
  through the `IT_ALERT_ASSIGNEES` and `NOTICE_ASSIGNEES` repository
  variables, so the assignee notification reaches admin@ for IT alerts
  and arthur.laudrain@ for day-to-day notices
  ([`notifications.md`](notifications.md)).
- **Secrets.** Repository secrets live under *Settings → Secrets and
  variables → Actions*. `INDICO_API_TOKEN` (see below) is the Indico
  sync's read-only token. `AUTOPR_TOKEN` is a fine-grained personal
  access token of the `EISSeuropa` account, limited to this repository,
  that the sync jobs use to open and merge their PRs so CI runs on them
  and their merges deploy. It expires: when it does, the syncs fail and
  the failure alarm says so. `GITHUB_TOKEN` is the runner's built-in
  token, minted per run.

### GitHub Pages deploy

- **What it is.** The build-and-deploy pipeline in
  [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml).
  It runs `npm run build`, builds the Pagefind index, uploads `_site/`
  as a Pages artefact, and deploys to the `github-pages` environment.
- **What it controls.** What visitors actually see at the domain. It
  fires on every push to `master`, daily at 04:15 UTC, on pull requests
  (build validation only, no deploy), and on manual dispatch.
- **Access.** Tied to the repo. No separate login.
- **Known gotcha.** GitHub does not cascade a deploy when a workflow's
  own `GITHUB_TOKEN` resolves an auto-merge (the sync-roadmap loop is
  the usual culprit). Master moves, the live site stays stale, and
  `gh run list --workflow=deploy.yml` shows no run at the merge
  timestamp. Cure: `gh workflow run deploy.yml --ref master` from a
  real user account, or push any commit (an empty one works). Since
  October 2026 the bots merge with the `AUTOPR_TOKEN` PAT
  (`scripts/merge-bot-pr.sh`), so their merges deploy. This only recurs if that secret is missing or
  expired. The deploy also runs daily on a schedule
  ([`deploy.yml`](../.github/workflows/deploy.yml), 04:15 UTC), so the
  site never stays stale more than ~24 hours regardless.

### Domain and DNS: eiss-europa.com

- **What it is.** The custom domain. `src/CNAME` carries
  `eiss-europa.com`, which Eleventy copies into `_site/`. Pages reads
  it and serves the site there.
- **What it controls.** The public address, plus the Apple Pay domain
  association file under `_site/.well-known/` that the deploy log
  checks for.
- **Access.** The domain registrar account holds the DNS records: the
  apex `A` / `AAAA` records (or `ALIAS` / `CNAME` flattening) pointing
  at GitHub Pages, plus any `www` record. Registrar login lives in the
  maintainer's password manager. **This is the single most important
  external credential to transfer in a handover.** A lapsed domain
  takes the site down and is hard to recover.
- **TLS.** GitHub Pages provisions the certificate automatically once
  DNS resolves to Pages and *Enforce HTTPS* is ticked in repo
  *Settings → Pages*. No certificate to renew by hand.

### Internal dashboard: internal.eiss-europa.com

- **What it is.** An apps dashboard for staff, board members and
  volunteers at `/internal.html`, with French and German versions at
  `/internal.fr.html` and `/internal.de.html`. The three pages share
  `src/_includes/internal-body.njk`. Page strings are `dash` in
  `src/_data/i18n.js`, and entries in `site.js` (apps, guides, joining
  steps, key dates) carry their own `fr` / `de` overrides. Dates added
  through the "EISS dates" calendar show as typed. It is kept out of
  search engines, the sitemap and site search. The
  padlock menu in the header offers a shorter list of the same links.
- **The address.** `https://internal.eiss-europa.com` is a separate
  public repository, [`EISSeuropa/internal-redirect`](https://github.com/EISSeuropa/internal-redirect),
  because GitHub Pages serves one custom domain per repository. Pages
  also publishes a repository at `eiss-europa.com/<repository name>/`
  and sends every address under it to the custom domain. Named
  `internal` until 8 November 2026, it took over `eiss-europa.com/internal/`,
  which broke the files the site published there (#2083). Keep its name
  clear of any path this site uses. It holds
  two files on `main`: `CNAME` and an `index.html` whose meta refresh
  leads to `https://eiss-europa.com/internal.html`. Moving the dashboard
  means editing that `index.html`. *Enforce HTTPS* is on in that
  repository's *Settings → Pages*.
- **DNS.** A CNAME record at Namecheap, host `internal`, value
  `eisseuropa.github.io.`. The subdomain can be claimed by anyone with a
  Pages site until the domain is verified under the account's
  *Settings → Pages → Verified domains*.
- **Changing the apps.** Edit `staffLinks` in `src/_data/site.js`, with
  labels under `staffMenu` in `src/_data/i18n.js` for all three
  languages. `roles` sets which roles see a tile on the dashboard, and
  a `menu` number adds the link to the padlock menu, which lists them in
  that order. The last entry opens this dashboard.
- **Tabs.** Apps, Calendar, Guides, Volunteers, Belvedere, Platform development, Platform status, NetSec reports and Annual reports, linkable as `#apps`, `#updates`, `#guides`, `#volunteers`, `#belvedere`, `#status`, `#it`, `#netsec` and `#annual` (the hashes kept their old names, so existing links still work). Without JavaScript all of them stack. The Platform status tab follows the staff role, the Volunteers tab the staff and management roles, and the Belvedere tab staff, management and volunteers.
- **Apps grid.** A "Filter apps" field narrows the tiles by name and note, and Escape clears it. The three apps opened most often in a browser (three times or more) move to the front there. The counts sit in that browser's storage under `eiss-apps-used` and go nowhere else.
- **Platform development** (`#status`). The next release and the open issue, PR and
  `help wanted` counts come from `src/data/roadmap-progress.json`, which
  the daily *Refresh roadmap surfaces* workflow rewrites. The "Next
  milestones" card lists the open release milestones with a due date,
  soonest first, each with its progress bar and "Issues closed: X of Y",
  linked to its issues. It keeps the timeline's countdown and "Today"
  marker. Conference and internship dates sit in the Calendar tab, not here.
  The activity rolls and the board's rolls open the tab (see below).
  `src/_data/dashboard.js` assembles all of it.
  Under the release bar, a chart counts the release's issues closed per day
  over the last 30 days, in the browser from the live GitHub call that lists
  the release's closed issues. It stays hidden when that call fails.
- **Release card.** Under the status strip, for 14 days after an EISS
  or NetSec release that is a minor or major, or that has a
  `### For the team` section: the release title, that section (or the
  lede), and a link to the notes. Each person can hide it, and the
  browser remembers that under `eiss-apps-shipped-hidden`. EISS's comes
  from `CHANGELOG.md`, NetSec's from its latest GitHub Release
  (`src/_data/latestReleases.js`). `node scripts/test-latest-releases.js`
  checks it with `fetch` stubbed.
- **Status strip and Today line.** The strip shows the next `keyDates`
  entry, the conference, systems, the next release and tasks to pick up.
  The deadline tile turns amber within 14 days and red within 3. In the
  browser, GitHub figures refresh from the public API, cached for 10
  minutes, and the last build's figures stay if that fails. Workspace and
  Google status update only at build. "Since your last visit" compares
  against figures saved in that browser. Under it, two rolls show one line
  at a time: the last five issues closed as done (green tick) and the five
  newest issues still open (amber "i"). Issues labelled `automated` and
  "not planned" closures are left out. The rolls show for every role. They
  and the board's rolls open the Platform development tab, above its
  cards. That tab counts what changed since the last visit until it is
  opened. Every roll moves on every 6.2 s (`setInterval` in `makeRoll`),
  and its chevron button unfolds the whole list and stops that roll until
  folded again.
- **For the board.** Every role gets a box under
  the Today box with three rolls built like the issue roll, one line each,
  with a pause button per roll (the lines stack with reduced motion or
  without JavaScript). Main new features and Main bug fixes are the five
  largest `feat` and `fix` pull requests merged in the last 30 days across
  the EISS and NetSec site repos, ranked by lines changed as in the NetSec
  monthly report, with the conventional-commit prefix dropped from the
  title. They are stored in `src/data/board-highlights.json`, which the
  daily *Refresh roadmap surfaces* workflow recomputes with
  `scripts/refresh-dashboard-data.js` (one API call per candidate PR,
  about 80) and commits. A build only reads the file, so no deploy spends
  the Actions token's hourly API allowance on it, and a refresh whose
  calls fail leaves the last good file in place (#2047, #2083). Dispatch
  the workflow to refresh them sooner.
  `node scripts/test-board-highlights.js` checks this with `fetch` stubbed. Latest audits is the five newest entries of
  `src/_data/audits.json`, kept by hand: add a line when an audit lands.
  The private `workspace-ops` repo stays out, since the page is public.
- **Version.** The foot of the page reads "Internal dashboard v2.30.0", from `VERSION` in `src/_data/dashboard.js`. The rules for bumping it and the history are in [internal-dashboard.md](internal-dashboard.md).
- **Calendar tab** (`#updates`, named Updates until dashboard 3.11.0). It opens with up to 20 calendar tiles for the
  coming dates, then the "Conference timeline"
  card with its stepper (below; its note opens with "Now:" and the
  current stage) and the conference pace. The tiles are built by `agenda()` in `src/_data/dashboard.js` from the Key
  dates list, the cohorts in `src/_data/cohorts.json` (call opens,
  applications close, start), the other dates in the "EISS dates" calendar
  and NetSec's `data/events.json`, read from the NetSec repo once per build
  by `src/_data/netsecEvents.js` (which also gives `/2027` and
  `/NetSecSchool.html` the Training School dates and deadline).
  The calendar holds every public EISS and NetSec date. A date there with an
  `indico:` line (a copy of an Indico event, written daily by `indico-dates`
  in `workspace-ops`) or with `site: netsec` is a tile and never a Key date.
  Its `site:` line (`eiss`, `netsec` or `joint`) sets the EISS or NetSec tag,
  with `joint` shown as EISS, and its `url:` line the tile's link. Add a
  NetSec date that is not on Indico, such as an MC plenary, as an all-day event
  with `site: netsec`. When the date is an event in NetSec's `events.json`, add
  `uid: <its uid>` as well (for example `uid: summer-school-2027@netsec-cost.eu`),
  and give its application deadline a date of its own with `deadline: <its uid>`.
  NetSec's daily sync then takes the event's dates from the calendar, and a
  moved date reaches both sites (netsec.github.io#2133). An entry in `events.json` becomes a tile only when the
  calendar has no date with its Indico ID or with the same day and title
  (#2028). The ESSC is left out of both sources, since `conferences.js`
  gives it a tile of its own. A tile keeps its date's roles, so release due
  dates are for staff. Each tile has a kind, set in `agenda()`, shown as the
  colour of its month band and a tag: conference (blue), internship (teal),
  release (purple) and event (COST blue).
  Each tile opens its own resource. A key date opens its `url` (a `url:` line
  in the calendar, or `url` in `keyDates`), or else the app named first in its
  `links`. A release opens its GitHub milestone page, using the milestone
  `number` that `scripts/sync-roadmap-progress.py` records (a milestone
  search until it has one). The ESSC opens its year page, a cohort date
  `/internship.html`, and a NetSec or Indico date its own page.
  `node scripts/test-dashboard-agenda.js` checks this with `fetch` stubbed.
- **NetSec report.** A tab with the NetSec monthly report for the last
  complete month, as the email gives it: Directory joins and leaves, Core
  Group, Management Committee and working-group changes, and the website
  repository's merged PRs, main features and fixes, lines and contributors.
  `src/_data/netsecReport.js` recomputes it at build from public NetSec
  data: `data/bios.json`, `data/wg.json` and `data/mc-members.json` at the
  last commit before each end of the month, and the month's commits on
  `main` (one call per commit for its line count, about 140, ten at a time:
  GitHub refuses a larger burst with 403, #2047). The build
  keeps every complete month from June 2026 (`FIRST`, the first month with
  `data/wg.json` at both ends), newest first, in `src/data/netsec-reports.json`.
  The daily *Refresh roadmap surfaces* workflow computes the months the
  file lacks with `scripts/refresh-dashboard-data.js` and commits it, and
  never writes a file with fewer months than before. A build only reads
  it. A past month never changes, so after the first of the month the
  refresh computes one month and the rest of the time none. The tab opens on the newest month, and a Month menu shows any
  other (`?month=2026-09` links to one). With two months or more the menu also offers "All months"
  (`?month=all`), which the `netsecAll` filter in `src/_data/annualReport.js`
  builds from the same list: the totals since launch, with a bar chart of
  joiners per month. The tab follows the email's design: blue band with the
  white logo and a gold stripe, summary box, stat tiles and the WG colours. Bump `VERSION` in the file when the report's logic changes,
  and every month is recomputed. Pull-request builds never recompute: they
  share the Actions token's hourly API allowance with the deploys (#2047).
  A month that cannot be recomputed (no `GITHUB_TOKEN`, a pull-request
  build, or a failed call) keeps its live copy, even at an older `VERSION`,
  so a build never publishes fewer months than it read. A month with no
  live copy is then left out, and with no month the tab is left out.
  `node scripts/test-netsec-report.js` checks this with `fetch` stubbed. October 2026 was checked against the email
  figure for figure.
- **Dates and conference phase.** The "EISS dates" Google Calendar holds an
  edition's public dates. The build reads it through the EISS status web
  app's `?view=dates` (source in the private `workspace-ops` repo, which
  documents the event format), and falls back to `keyDates` in
  `src/_data/site.js` when the calendar gives nothing or cannot be reached.
  Mistakes in the calendar only warn in the build log, while mistakes in
  `keyDates` stop the build. Internal deadlines go in the "EISS internal
  deadlines" calendar, which the site never reads. `deadlinesCalendar` in
  `site.js` links it under the Timeline tiles. Either source is the one list of an
  edition's dates, and needs replacing for each new edition.
  Both calendars were created from admin@ on 8 November 2026, in
  Europe/Zurich time (#2053). "EISS dates" is public with full details and
  staff@ edits it. Its public iCal address is the one to give for
  subscribing:
  `https://calendar.google.com/calendar/ical/c_776a1a712168ececc884b47ac1ac83aec55f3f823eb991444774844b433c09f4%40group.calendar.google.com/public/basic.ics`.
  "EISS internal deadlines" is read by team@ and board@ and edited by
  staff@ and management@, and is not shared with the whole domain.
  A date's French and German wording goes in `label_fr`, `stage_fr` and
  `step_fr` lines (and the same with `_de`), which the FR and DE pages show
  in place of the English. A line left out falls back to the English.
  A date that opens a stage of the year also carries `stage` (its name on the
  "Now" card), `step` (its short name on the stepper) and `links`. The stage
  runs until the next date that opens one, and the conference stage comes
  from `conferences.js` with `conferenceStage`. The "Now" card's note names
  the next date, so no date is typed twice. The build stops on a stage with
  no `step` or on a date listed twice. These dates feed the stepper, the
  deadline tile and the Timeline tiles.
- **Guides.** Guides are `guideLinks` in `src/_data/site.js`.
- **Platform status** (`#it`, formerly IT System Monitoring). A staff section that lists the latest run of
  each automation in both site repos, read when the site builds by
  `src/_data/systemHealth.js`. Its Workspace card reads Google's public
  status feed and the "EISS status web app (public)" Apps Script project, whose source is
  in the private `workspace-ops` repo. A script run that crashes or stops
  shows as a stale check. Its GitHub card reads GitHub's public status
  page (`githubstatus.com/api/v2/summary.json`) for the components EISS
  uses: Actions, Pages, Git Operations, API Requests, Pull Requests and
  Webhooks. Any trouble there is an issue, and a major outage of Actions
  or Pages is critical. The page's script reads the same status live in
  the browser, since the build runs on GitHub Actions and seldom runs
  during a GitHub outage, and the Systems tile follows it. The section
  hides itself if a build cannot reach GitHub.
- **Volunteers** (`#volunteers`, #2230, #2235, #2268, #2277). A staff and management
  tab. The cohort dates come first, from `cohorts.json` through
  `src/_data/volunteerRoll.js`: each of the current and next cohort is a
  track with its call, its review week (seven days after applications close)
  and its term as bars, and a line for today that the page script places.
  Below 40rem, and for screen readers, the dates are a list, and on a wider
  screen the list shows only the next date with its countdown. Then four
  steps of counts in the order a volunteer moves through them: applications
  for the current call (received, to review, accepted), joining (waiting for
  approval, approved and starting soon), active, and ending within 30 days.
  The Joining card names the people waiting or starting soon who ticked
  consent to a profile on /board, with their role and cohort or start date,
  and the roster comes from `board.json`. The counts and names come from the
  "Volunteer accounts" check of the EISS status web app, which the
  `intern-lifecycle` script in `workspace-ops` writes hourly and daily. A
  request waiting for approval puts an orange dot on the tab and sets the
  Systems tile to Issue, linked to the tab.
- **Belvedere** (`#belvedere`, #2238, #2277). A tab for staff, management and
  volunteers. "Posts by stage" counts the posts at each stage of the
  editors' "Belvedere tracker" Sheet, with the posts in progress, those
  overdue, the next due date and the published posts lacking a French or
  German version. Below it every post is one row with the same columns
  (post and author, stage, next step and its owner, due date, languages),
  grouped by stage, furthest along first. Posts in progress come from the
  web app's `?view=belvedere`, which sends an author's or owner's name only
  when it matches a person on /board, and "Name withheld" stands for anyone
  else. Their language chip is the one the post is written in. Published
  posts come from the blog collection, with a chip for each of English,
  French and German that exists, and a missing translation reads as a
  Translation next step. A post past its due date and not published gets an
  orange Overdue flag and puts a dot on the tab. The page is public, so
  anything typed as a title or next action in the tracker is published once
  the site builds.
- **No Google Chat.** Chat was retired on 29 November 2026 and has no
  tile. Team work with an owner and a date goes by email, or as an
  assigned comment in the Doc or Sheet it concerns. The Project Manager app is retired from daily use: its tile is
  gone, its weekly digest is off and its Sheet is kept as an archive, linked
  from `#admin`. Tasks stay out of this repo and this page, since both are
  public.
- **The admin view.** `/internal.html#admin` adds the `adminLinks` from
  the same file. It is unlisted, not secret: those links are in the page
  source. Neither view is access control. Each app's own sign-in protects
  it, so no credential belongs on the page.

### Board bios: Google Form and Sheet pipeline

- **What it is.** A Google Form feeds a linked Google Sheet, published
  as a CSV. The *Sync board bios from Google Form* workflow
  ([`sync-board.yml`](../.github/workflows/sync-board.yml)) reads that
  CSV, rebuilds `src/_data/board.json`, downloads any new headshots,
  and opens a PR. Full setup in
  [`board-bios-setup.md`](board-bios-setup.md).
- **What it controls.** Everything on `/board.html`.
- **Access.** The Form, the Sheet, and the Drive folder of uploaded
  photos all live in the maintainer's Google account. The published
  CSV URL and the public Form URL are recorded in
  `scripts/board-source.json` (committed, not secret: the CSV URL is
  long and unguessable, and every sync produces a reviewable PR). The
  Form URL is shared with board members directly, not published.
- **Quirk.** The photo Drive folder must be set to *Anyone with the
  link → Viewer* so the sync can download headshots without auth.

### Indico instance and INDICO_API_TOKEN

- **Server settings.** The nginx configuration is not in this repo. Since
  31 October 2026, `/etc/nginx/conf.d/indico-compression.conf` compresses
  scripts and styles, and a `location ^~ /dist/` block in
  `/etc/nginx/conf.d/indico.conf` lets browsers keep hashed files for a
  year (#1947). An Indico upgrade should rename those files, so check the
  site after each upgrade. A reinstall needs both settings again.

- **What it is.** `indico.eiss-europa.com`, the conference-management
  instance. The *Sync events from Indico* workflow
  ([`sync-indico.yml`](../.github/workflows/sync-indico.yml), daily at
  03:45 UTC) pulls the timetable export into `src/_data/indico.json`.
- **What it controls.** The live programme grid on `/2026` (and future
  year pages), the registration-status badge, and the livestreamed
  sessions block. Indico is the authoritative source for the
  programme. The website is a view over it.
- **Access.** The sync uses a **read-only** token issued to a dedicated
  *EISS Website Sync Bot* service account, never the maintainer's
  personal Indico login. The token sits in the repo secret
  `INDICO_API_TOKEN`. Its value lives only in that secret and in the
  maintainer's password manager. Full lifecycle, rotation, and
  revocation steps in [`indico-api-token.md`](indico-api-token.md).
- **Fallback.** With no token, the sync runs in anonymous mode and
  still surfaces public timetable data. The token unlocks auth-gated
  fields only, so an expired token degrades the site rather than
  breaking it.

### Mailchimp newsletter

- **What it is.** The newsletter sign-up. The footer link points at
  `site.newsletterUrl` in [`src/_data/site.js`](../src/_data/site.js),
  currently `https://eepurl.com/h40Gkr`, a Mailchimp hosted sign-up
  short-link.
- **What it controls.** Newsletter subscriptions only. It is fully
  hosted by Mailchimp. The repo holds just the outbound link, no API
  key, no embedded form.
- **Access.** The Mailchimp account login lives in the maintainer's
  password manager. Subscriber data and campaign history live entirely
  in Mailchimp, not in this repo.

### Deploy previews

- **What it is.** There is no third-party preview service wired in.
  Pull requests run the deploy workflow's **build** job only (the
  deploy step is gated to non-PR events), so a green check confirms the
  PR builds cleanly. Visual review happens by building locally
  (`npm run build`, open `_site/`) or by eyeballing the live site after
  merge.
- **Access.** None to hold. This is noted so a successor does not go
  hunting for a Cloudflare or Netlify dashboard that does not exist.

### Contact and social

- **Contact address.** `contact@eiss-europa.com`, set in
  `src/_data/site.js`. Routing for that mailbox is managed wherever the
  domain's mail is hosted, outside this repo.
- **Social accounts.** YouTube, X / Twitter (`@EISSnetwork`), and
  LinkedIn, all linked from `src/_data/site.js`. Their logins live in
  the maintainer's password manager and are part of the handover.

---

## 2. Routine-task recipes

The everyday operations, each as a short recipe. None needs more than
the GitHub web UI plus, for a release, a local clone.

### Review and merge a board-sync auto-PR

A board member submitted or updated their bio. To publish it:

1. Run the sync. *Actions → Sync board bios from Google Form → Run
   workflow* on `master`. Wait ~30 seconds.
2. If anything changed, a PR opens on the `board-sync/auto` branch,
   labelled `automated` and `data-sync`, and you are assigned to it
   (you get the notification), with the accounts in `PROFILE_APPROVERS`. If nothing changed, the run is a clean
   no-op and no PR appears.
3. Open the PR. The body carries a human-readable "What changed"
   summary plus the run log. The diff touches only
   `src/_data/board.json` and any new files under
   `src/assets/images/board/`.
4. Read the diff. Confirm the change is one you expect and the bio copy
   is sensible. The Form URL is private and every run is reviewed here,
   so there is no allowlist: if something unexpected arrives, you simply
   do not merge.
5. Merge with **Squash and merge**. Deploy fires and `/board.html`
   updates within a couple of minutes. An account in `PROFILE_APPROVERS`
   merges by applying the `publish` label instead
   ([`board-bios-setup.md`](board-bios-setup.md)).

### Expire or remove a board member

How a member leaves depends on which kind they are.

- **A volunteer, time-based.** The Form's *Volunteer cohort* question
  writes the cohort's end date from `src/_data/cohorts.json` into
  `board.json` as `roleEndDate`. When the person has an Active row with
  an End date in the "EISS people lifecycle" sheet, the bios sync (every
  second day) writes that date instead (#2300). An extension or an early exit is
  typed once, in the sheet, and reaches the card at the next sync,
  within two days.
  [`src/_data/boardSorted.js`](../src/_data/boardSorted.js) applies a
  7-day grace at build time, then moves the entry into the folded
  *EISS community* section automatically. No operator
  action. The daily rebuild advances the cut-off.
- **A board member or leadership departure, by hand.** Their terms are
  open-ended, so expiry is a deliberate edit. Open
  `src/_data/board.json`, find the entry, and set its `roleEndDate` to
  the departure date. If the person has an Active row with an End date
  in the lifecycle sheet, type the date there instead: the bios
  sync replaces a hand-set `roleEndDate` with the sheet's date (#2300).
  After the grace window it moves into the *EISS
  community* section at the foot of `/board`. Don't delete the entry:
  the record of who served stays on the page. Open a small PR, review,
  squash-merge.
- **Leaving, either kind.** Nothing opens an issue. Seven days before
  the End date in the "EISS people lifecycle" sheet (`workspace-ops`,
  `intern-lifecycle`), every leaver gets the leaver email at their EISS
  and personal addresses: thanks, the alumni LinkedIn group link, and a
  note that their card stays under *EISS community* unless they reply
  asking to be taken off. Replies reach the coordinator. Staff,
  management and board leavers also send the coordinator the leaver
  checklist: accounts, groups, shared drives and apps outside Google
  (Bitwarden among them) (#1986). A person with no End date in the
  sheet gets neither, and shows in the sheet's Website check column.
  After the End date, the Thursday run of
  [`team-welcome.yml`](../.github/workflows/team-welcome.yml) thanks the
  leavers who gave social media consent in one goodbye post, once
  `data/goodbye.json` has a go-live date
  ([news-publishing.md](news-publishing.md#weekly-goodbye), #2324). The
  Offboarding prompt (`offboarding.yml`) that used to open an issue per
  leaver was retired in #2324.
- **Full removal.** Two steps, both deliberate. First delete the
  member's row in the Google Sheet, or the next sync re-adds them.
  Then remove their entry from `board.json` in a PR. The sync never
  deletes entries on its own. Their old photo file stays under
  `src/assets/images/board/` until you delete it manually.

### Make a copy edit and run the drift mark-fresh

You fixed a typo or reworded a sentence on an English page that has FR
and DE siblings.

1. Edit the English source, e.g. `src/initiative.njk`.
2. Decide whether the change is substantive. If the same wording exists
   in the FR / DE siblings, translate it there too (a Claude draft
   is fine, reviewed by a reader of the language, per CLAUDE.md §1). For a trivial edit you may let the
   translation lag and just re-stamp.
3. Re-stamp the drift state so CI passes:

   ```bash
   python3 scripts/check-i18n-drift.py --mark-fresh src/initiative.njk fr
   python3 scripts/check-i18n-drift.py --mark-fresh src/initiative.njk de
   ```
4. Confirm the result:

   ```bash
   python3 scripts/check-i18n-drift.py
   ```

   It must end on *All translations match*.
5. Add a `[Unreleased]` bullet to `CHANGELOG.md` if the change is
   user-visible. Open a PR, review, squash-merge. Full mechanics in
   [`i18n.md`](i18n.md).

### Cut a release with scripts/release.sh

Releases are scripted. Before you run it, the relevant work is already
merged to `master` and `CHANGELOG.md`'s `[Unreleased]` section is
populated in the hybrid format (see the top of `CHANGELOG.md`).

1. From a clean local `master` that matches `origin/master`:

   ```bash
   scripts/release.sh 2.26.0 "Short release title"
   ```

   The version is `X.Y.Z` with no leading `v`. Pass `--dry-run` first
   if you want a preview that touches nothing.
2. For a **minor or major** (`X.Y.0`), the script prints the four-point
   cross-check reminder (roadmap, sitemap, translations, README) before
   the confirmation prompt. Walk CLAUDE.md §5 if anything in the
   release changed one of those surfaces. Patch releases skip this.
3. A minor or major without a `### For the team` section gets a
   prompt for one: two to four plain sentences, on one line, on what
   changes for staff, the board and volunteers. The script puts it
   after the lede. Press Enter to skip, and the card and the email
   show the lede instead.
4. The script prints the exact release notes it will publish. Read the
   lede, the themed sections, and the index aloud. This is the last
   point to abort cleanly, because publishing to GitHub Releases is
   harder to undo than a merge (CLAUDE.md §2).
5. Type `y` to confirm. The script promotes `[Unreleased]`, commits,
   tags `v<version>`, pushes, and runs `gh release create`. It needs
   `gh` authenticated against the repo.

The release then reaches the team in two ways. The internal dashboard
shows a card for it under the figures for 14 days, until each person
hides it (`src/_data/latestReleases.js`, from the next daily build).
Within a day, `workspace-ops/release-notes` emails it to staff@,
internship@ and, for a minor or major, board@. NetSec releases do the
same, from NetSec's release notes.

After a minor or major that brings a feature visitors can see, post a
news item with the News item form and tick Newsletter
(`news-publishing.md`). It goes to the site, LinkedIn, Bluesky and the
next newsletter. The script reminds you at the end.

After a minor or major, also flip the just-shipped card on
`/roadmap.html` (and its FR / DE siblings) from *Planned* to *Shipped*,
per CLAUDE.md §5.

---

## 3. Escalation by symptom

First-response steps when something breaks. The aim is to stop the
bleeding and gather enough to diagnose, not to fix every root cause
here.

| Symptom | First response |
|---|---|
| **Build red on a PR or on master.** | Open the failed run under *Actions → Build and deploy site*. The failing step is almost always `npm run build`. Reproduce locally: `npm install --no-audit --no-fund` then `npm run build`. Read the Eleventy / Nunjucks error, which names the offending template and line. A common cause is a leaf template using `t.*` without `{%- set t = i18n[lang or "en"] -%}` at the top of its body (CLAUDE.md note). Fix on a branch, open a PR, confirm the build goes green. |
| **Deploy failed with "API rate limit exceeded".** | The build's data files and `deploy-pages` share the `GITHUB_TOKEN`'s hourly allowance. The deploy job now waits for the reset and deploys once more, with a warning on the run (#2082), so this alarm means the second attempt failed too. Re-run the failed job under *Actions → Build and deploy site* once the hour has turned, or wait for the 04:15 UTC daily build. |
| **A sync PR is failing or empty.** | *Board sync:* an empty run is normal when no submitter changed anything. A failing run usually means the published CSV URL in `scripts/board-source.json` went stale or the Drive photo folder lost its *Anyone with the link* sharing. Re-check both per [`board-bios-setup.md`](board-bios-setup.md). *Indico sync:* check the run log's first line for the mode banner. A genuinely empty no-op is fine. A failure points at the token or the Indico endpoint, see the Indico token row below. *An unexpectedly empty bios PR* is a regression, not noise: open an issue and investigate (CLAUDE.md §8). |
| **`internal.eiss-europa.com` fails but the main site works.** | Check the `EISSeuropa/internal-redirect` repository: its *Settings → Pages* should show the custom domain and a passing DNS check, and the Namecheap CNAME for `internal` should still point at `eisseuropa.github.io.`. |
| **DNS or Pages down (site unreachable or serving the wrong content).** | First isolate the layer. Is `master` healthy and is the latest deploy green under *Actions*? If the deploy is stale, force one: `gh workflow run deploy.yml --ref master` (the cascade gotcha in section 1). If deploys are green but the domain does not resolve, the problem is DNS or the registrar: confirm `src/CNAME` still reads `eiss-europa.com`, confirm the registrar's apex records still point at GitHub Pages, and confirm *Settings → Pages* shows the custom domain verified with *Enforce HTTPS* on. A recently lapsed or transferred domain is the worst case, handled by the registrar login in the handover. |
| **Indico token expired or revoked.** | The site keeps working: the sync falls back to anonymous mode and public programme data still flows, so this is degraded, not down. The tell is the run log reading `anonymous mode` when you expect `authenticated`, or auth-gated fields going blank. Issue a fresh read-only token under the bot account, update the `INDICO_API_TOKEN` repo secret, delete the old token in Indico, then re-run the sync to confirm the `authenticated mode` banner. Full steps in [`indico-api-token.md`](indico-api-token.md). |
| **i18n drift check failing.** | The drift checker found an English source whose recorded SHA no longer matches, so a translation is stale or missing. Run `python3 scripts/check-i18n-drift.py` locally to see which page and language. Either hand-translate the FR / DE sibling to match the English change and re-stamp, or, for a trivial edit, re-stamp to silence CI as a deliberate maintainer override: `python3 scripts/check-i18n-drift.py --mark-fresh src/<page>.njk fr` (and `de`). The final state must be *All translations match*. See [`i18n.md`](i18n.md). |

When the fix is not immediate, open a GitHub issue with a milestone
before the session ends (CLAUDE.md §3 and §10) so the loose end
survives.

---

## 4. Bus-factor handover checklist

What a successor needs to take over the site cleanly. Work top to
bottom. The domain and the GitHub login are the two that, if missed,
make recovery genuinely hard.

**Read first:** the "EISS DevOps handbook" in EISS Restricted > DevOps,
which holds the access map, recovery steps and scheduled agents. The
Apps Scripts are in the private `EISSeuropa/workspace-ops` repo, which
comes with the GitHub login.

**Accounts and credentials to transfer** (from the maintainer's
password manager):

- [ ] **GitHub login.** Pass on the `EISSeuropa` account itself, since
      it is a user account with no Owners to add: password, two-factor
      device or passkey, and recovery codes. The successor then replaces
      all of these and generates new recovery codes. Repo collaborator
      access is not enough, because settings, secrets and Pages stay with
      the account. Outside a handover, keep a sealed copy of the login
      and recovery codes with a second board member so the account can
      never be orphaned.
- [ ] **Domain registrar login.** The account holding `eiss-europa.com`
      and its DNS records. This is the single most critical transfer. A
      lapsed domain takes the site down.
- [ ] **Google account** behind the board-bios Form, the linked Sheet,
      and the Drive photo folder.
- [ ] **Indico admin** for `indico.eiss-europa.com`, plus the *EISS
      Website Sync Bot* service-account login and the server's SSH access.
- [ ] **Workspace super-admin** (`admin@`) and the sealed emergency
      account, the `clasp` sign-in, and the Claude account that runs the
      scheduled agents.
- [ ] **Mailchimp account** for the newsletter.
- [ ] **Social logins:** YouTube, X / Twitter, LinkedIn.
- [ ] **The `contact@eiss-europa.com` mailbox** and wherever its
      routing is configured.

**Secrets to re-confirm or rotate:**

- [ ] Confirm `INDICO_API_TOKEN` is present under *Settings → Secrets
      and variables → Actions*, and rotate it as part of the handover
      (issue a new read-only token, update the secret, delete the old
      one). Treat any offboarding as a rotation trigger
      ([`indico-api-token.md`](indico-api-token.md)).

**Operating knowledge to read:**

- [ ] This guide, then the six per-pipeline docs linked at the top.
- [ ] [`../CLAUDE.md`](../CLAUDE.md): the standing rules for any work on
      the repo, AI-assisted or not. British English, the PR and release
      workflow, the per-PR `[Unreleased]` and per-issue milestone
      discipline.
- [ ] The release flow: read `scripts/release.sh`'s header comment and
      the *Versioning* section of `README.md`.
- [ ] The roadmap and milestone scheme:
      [`roadmap-2026.md`](roadmap-2026.md) and CLAUDE.md §10.

**A first dry run, to prove the access works:**

- [ ] Trigger the board-bios sync from the Actions tab and confirm it
      either opens a reviewable PR or no-ops cleanly.
- [ ] Trigger the Indico sync and confirm the run log reads
      `authenticated mode`.
- [ ] Make a one-character copy edit on a local branch, run the build
      and the drift checker, and open then close a throwaway PR to
      confirm the full edit-to-deploy loop.

Once every box is ticked, the successor can keep the site running and,
in turn, hand it on.
