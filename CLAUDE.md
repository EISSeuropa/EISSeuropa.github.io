# Claude project rules: EISSeuropa.github.io

Read by Claude Code on every session in this repository. Standing rules
only. The incidents behind them are in `docs/claude-rules-history.md`.
Change a rule through a PR. The maintainer (Dr Arthur Laudrain) is the
only human reader.

Adapted from `EISSeuropa/netsec.github.io`'s `CLAUDE.md`. Where the two
differ, this file is authoritative for EISS.

---

## 0. The three EISS repositories and the team workflow

Kept identical in the three repositories' `CLAUDE.md`. The full map,
with every cross-repo data contract and the cloud-session tools, is
[`docs/repositories-and-workflow.md`](https://github.com/EISSeuropa/EISSeuropa.github.io/blob/master/docs/repositories-and-workflow.md)
in the EISS site repository. Read it before a change that reads or
publishes data another repository uses.

- `EISSeuropa.github.io` (public, `master`): eiss-europa.com in
  Eleventy, with the Anthology, the conference pages and the internal
  dashboard.
- `netsec.github.io` (public, `main`): netsec-cost.eu in hand-written
  HTML (EN, FR, DE), with the NetSec Directory.
- `workspace-ops` (private, `main`): the Apps Script projects behind
  EISS's Google Workspace (joining and leaving, backups, the status web
  app). Merging to `main` deploys them.
- The three connect through published files and addresses: NetSec's
  `directory-index.json`, EISS's `authors-index.json` and
  `anthology-index.json`, NetSec data read by the EISS dashboard, EISS's
  `cohorts.json` and `board.json` read by `intern-lifecycle`, and the
  status web app read by the dashboard. A rename on one side breaks the
  other without failing its own CI.
- A change to a website, its code or an automation is a GitHub issue
  with a milestone. Team work with an owner and a date goes by email, or
  as an assigned comment in the Doc or Sheet it concerns. Never both.
  Google Chat is retired. Volunteers pick up `help wanted` issues.
- Before adding commits to an existing pull request, check that it is
  still open (`gh api repos/EISSeuropa/<repo>/pulls/<n> --jq .state`).
  A merged or closed pull request takes no more commits and no edits.
  Start a new branch from the freshly fetched default branch and open a
  new pull request.
- How a system works goes in its repository. How EISS operates it and
  who holds access go in the EISS DevOps handbook (EISS Restricted >
  DevOps). Secrets go only in the password manager.
- Notifications: IT alerts (a failed run, an error, a missed
  heartbeat, an expired token) go to
  admin@eiss-europa.com. Day-to-day notifications (an application, a
  draft waiting, an approval, a leaver) go to arthur.laudrain@eiss-europa.com.
  Nothing fails silently: a caught error sends an IT alert or counts as
  a problem on the status web app, never the log alone. A PR that adds
  or changes a workflow, script or trigger names both routes and adds
  its row to `docs/notifications.md` in the EISS site repository and to
  the DevOps handbook section "Notifications and failure alerts".
- Sessions run on the maintainer's Mac (`gh`, `clasp`, the desktop app)
  or in the cloud at claude.ai/code (the GitHub connector). §2 gives the
  cloud equivalents.

## 1. Language and translation

- British English in user-facing copy: site pages, the accessibility
  statement, the privacy notice, CHANGELOG release notes, GitHub Release
  bodies and PR descriptions an outside reader might see. Commit
  messages and code comments may be more relaxed, but keep one spelling
  per document.
- FR and DE copy may come from Claude, DeepL or any other tool. Merging
  the PR approves the translation, with no separate native-speaker
  sign-off. The PR body lists the machine-translated strings. The
  `status: beta` ribbon ("the English version is authoritative") stays,
  and dropping it from a page is a maintainer decision (`docs/i18n.md`).

## 2. Pull-request workflow

- Only the maintainer merges. Open the PR with `gh pr create` and never
  arm auto-merge: the "Restrict updates" ruleset (`26861118`) lets only
  the owner update `master`, and an armed PR waits forever and hides the
  bypass box (#501, `docs/branch-protection.md`). Never run
  `gh pr merge --admin` in a session. Only `scripts/merge-bot-pr.sh`
  uses `--admin`, for bot PRs whose checks passed.
- Right after opening a PR, turn on the desktop app's Auto-fix with
  `set_monitor` (and `bind_pr` if needed). A CI or conflict fix goes to
  the PR's own branch. Anything else (a review tweak, a refinement) takes
  a fresh branch and PR.
- Cloud sessions (claude.ai/code): same rules, other tools. `gh pr` and
  `gh issue` do not work there, and `gh api` (REST) does. Work on the
  `claude/...` branch the session names, created from freshly fetched
  `origin/master`. Open the PR and set milestone and labels with the
  GitHub connector (`create_pull_request`, then `issue_write` method
  `update`) when the session has it, otherwise with `gh api`. Never arm
  auto-merge, and use `subscribe_pr_activity` for Auto-fix. `add_repo`
  attaches another repository. Full table in
  `docs/repositories-and-workflow.md`.
- A visual change (layout, new component, copy above the fold, brand)
  waits for the maintainer to look at the deploy preview before merging.
- When cutting a release with `scripts/release.sh`, show the lede,
  themes and index before confirming the publish prompt.
- Set the milestone and labels in the command that opens the PR (§10).
- Squash merges only. The release cutter writes the release commit on
  top.
- An open PR's branch is frozen. A squash merge ships only the commits
  GitHub saw at merge time, and the maintainer may merge at any moment,
  whatever the CI state. Every change after opening goes on a new branch
  from current `master` and a new PR. The one exception: a PR that
  cannot merge (conflicted, or a required check failing) may be rebased
  and force-pushed.
- Branch from freshly fetched `origin/master`
  (`git fetch origin && git checkout -b <branch> origin/master`), never
  from local `master`. A stale base reverts earlier merges on
  production. After a merge you expect, confirm it with
  `git show origin/master:<file>`.
- Pin every `uses:` in `.github/workflows/` to a full commit SHA with a
  trailing `# vN` comment. Dependabot keeps the pins current.

## 3. An issue for every deferred item

Work that will not ship this turn (a bug out of scope, a feature need, a
root cause behind a workaround, anything tagged "later") gets a GitHub
issue before the session ends. Search first
(`gh issue list --state open --search "..."`, or in the cloud
`gh api -X GET search/issues -f q='repo:<owner>/<repo> is:open ...'`)
and comment on an existing
issue instead of opening a duplicate. No issue for work shipping now,
pure observations or trivial inline fixes.

Body:

```markdown
## What's happening
One paragraph + a concrete repro or pointer.

## Why it matters
User impact, audit-trail context, or accessibility / compliance angle.

## Fix path (or fix options)
Code paths, file names, line numbers.

## Milestone
The target release, or `Backlog — Under watch` (§10).
```

Set the milestone at creation (`gh issue create --milestone ...`, or
the cloud equivalent in §2). Use
the existing labels only (`bug`, `enhancement`, `documentation`,
`data-sync`, `dashboard`, `news`, `a11y`, `automated`, `known-issue`),
and ask before adding one. When an issue tracks a deferred row in an
audit doc (`docs/roadmap-2026.md`, the accessibility statement), edit
that row to read "open (tracked in #N)".

## 4. Release notes

- The format is at the top of `CHANGELOG.md`: a lede, two to four themed
  `###` sections and an `### Index of changes`. Patch releases ship the
  index only.
- A minor ships at least one new or much improved user-visible feature.
  Everything else is a patch. Lede test: "we polished X" is a patch,
  "X now does Y" is a minor. When in doubt, patch.
- No hard wraps in prose: one source line per paragraph, bullet or
  quote. GitHub Releases renders a soft line break as `<br>`.
- Every PR with a user-visible change adds a bullet under
  `[Unreleased]` (`Added`, `Changed` or `Fixed`) in the same PR. Exempt:
  Dependabot, the `*/auto` data-refresh PRs (`indico-sync`, `board-sync`,
  `roadmap-refresh`, `netsec-directory-sync`, `conference-pace`) and
  internal-only commits.
- Two open PRs that both add `[Unreleased]` bullets conflict on GitHub.
  Resolve it on the second branch with a local `git merge origin/master`:
  `.gitattributes` sets `CHANGELOG.md merge=union`, which keeps both
  sides (GitHub's own squash does not apply the driver). At release
  time, compare the bullet count with
  `git log v<prev>..HEAD --merges --oneline` and restore any lost bullet.

## 6. Voice for public-facing copy

Public-facing copy is anything on eiss-europa.com, the beta ribbon, the
accessibility statement, the privacy notice and OG card descriptions.
Its readers are not developers.

- Never "source of truth". Say "authoritative source", "Indico", "the
  Form" or "the directory".
- Show synced data with a visual cue, never a sentence about the sync
  (the pulsing ring on the registration badge in `/2026.njk`).
  Mechanism goes in the maintainer docs.
- The ESSC page on netsec-cost.eu and the `/YYYY` page here carry the
  same call, panels, key dates, prize and practical information. A
  change to one goes to the other in the same session, as a PR in each
  repository. The `cfp` data in `conferences.js` is the text both use.

## 7. Prose voice

Covers all prose written in this repository: site pages, the CHANGELOG, PR
descriptions, the documentation pack and multi-paragraph code comments.
Code keeps its own punctuation. The rules cover text being written or
edited. Other existing text stays as it is.

- Minimise em dashes. Use commas, parentheses, full stops or colons.
- No semicolons in prose.
- No rule-of-three rhythm. Write the real count.
- No second person in the CHANGELOG, including the release title, which
  is reused as the GitHub Release title and on the roadmap card. "The
  Atlas can show you" becomes "The Atlas shows". Site pages keep their
  own voice.
- No synonym cycling. One name per thing across consecutive sentences.
- Site pages only: state a fact and stop, with no trailing clause
  defending it. Grep a page for `because`, `so that`, `rather than` and
  `which is why`, and cut the hits that argue for a choice nobody
  challenged. The CHANGELOG, PR bodies and maintainer docs keep their
  reasoning.

## 8. Working tree hygiene

- Never carry a dirty tree across PRs. When a script (`sync-board.py`,
  `sync-indico.py`, `derive-logo-variants.py`) changes tracked files
  during a check, include the change in the PR or revert it.
- `sync-board.yml` (every second day) produces no PR when nobody changed their
  entry. An apparently empty board-sync PR is a regression: open an issue
  before silencing it.
- Delete scratch and probe files before staging, and read `git status`
  before every commit. `.gitignore` drops Finder duplicates
  (`* [0-9].*`).

## 9. Accessibility and i18n cadence

- Bump the accessibility statement (`src/accessibility.njk`, FR, DE) on
  every release that changes conformance, audit results or the known
  limitations.
- `scripts/check-i18n-drift.py` runs on every HTML-touching PR. Refresh
  a flagged translation (by hand or by machine, §1) before merging.

## 10. Milestones and labels

- Every open issue and every PR has exactly one milestone, set when it
  is created. The milestone set, titles and due dates are in the
  `milestone-tagging` skill.
- A PR carries the labels of the issue it follows, or the one label
  that fits. A label the linked issue has and this repository lacks is
  created here with the same name. Process labels (`help wanted`,
  `duplicate`, `needs-review`) stay on the issue.
- When no milestone fits, or two do, ask the maintainer. Creating a
  milestone is a roadmap decision.
- Exempt: the `*/auto` data-refresh PRs and Dependabot (as in §4).
- When an issue slips, change its milestone in the same edit, with a
  one-line reason in the thread. With no committed release it goes to
  `Backlog — Under watch`.

## 11. Documentation currency

- GitHub records how the system works and why it changed. EISS
  Restricted > DevOps records how EISS operates it and who holds access.
  Staff guides live in EISS Team > Guides and procedures. This
  repository is public: nothing private in it, and secrets only in the
  password manager. Link, do not copy. Routine reports go to issue
  #1939 in public-safe wording.
- After a change, ask whether it changed how something works (repo doc,
  same PR), how someone operates it (DevOps handbook or staff guide) or
  who holds access (the handbook's access map, same day).
- The Drive handbooks and guides are editable from a session. Change a
  Doc's text with the Google Docs connector (`update_doc`). The Drive
  connector's `canEdit: false` covers only Drive's own actions (rename,
  move, trash, share) and says nothing about the Docs connector. Never
  report a Doc as read-only before an `update_doc` call has failed.
- A PR that adds or renames a workflow lists it in `failure-alarm.yml`
  and in `docs/notifications.md`. `scripts/check-notification-map.py`
  fails Build sanity until both are done.
- A PR that changes something a doc describes updates that doc in the
  same PR (`board-bios-setup.md`, `indico-programme-integration.md`,
  `new-conference.md`).
- A PR that changes `/internal.html` bumps `VERSION` in
  `src/_data/dashboard.js` and adds a row to `docs/internal-dashboard.md`.
- At every release, spot-check the `docs/` index against what shipped.
- `roadmap-refresh.yml` runs daily at 05:00 UTC and refreshes the
  AUTOSTAMP in `docs/roadmap-2026.md`, `src/data/roadmap-progress.json`
  and the dashboard's precomputed data in one auto-merged PR.
  `scripts/release.sh` runs the same scripts. The prose timeline rows
  stay human: rewrite them when the count drifts from them.

## 14. A green build is not "it works"

Before calling UI work done:

- Grep that every new class in the markup is defined in `site.css`.
- Build, serve and check the component at desktop and phone width.
  Exercise interactions (modals, video, menus).
- Test on the device class the user reported.
- After parallel or worktree work, check the CSS and the rendered state
  first.
- After a bug fix, grep for the same pattern elsewhere and fix every
  instance in the same PR.
- Before pushing a sitewide change (a shared include, a shared class,
  the `?v=` cache-buster), run the build and `check-i18n-drift.py`
  locally.
- Trust computed reads (`getComputedStyle`, `getBoundingClientRect`,
  attribute checks) over screenshots.

## 15. One CSS prefix per component

`site.css` is one global stylesheet. Each component owns a unique class
prefix (`programme-*` for the live grid, `archive-programme-*`,
`speaker-*`) and never reuses another's. Check a new prefix with
`grep -n '\.prefix' src/assets/css/site.css`.
`scripts/check-build-sanity.mjs` flags a bare class styled in two
sections.

## 16. Simplest solution that works

1. Does it need to exist? Most features here are data plus an existing
   partial. Build mechanism when a second caller arrives.
2. Native HTML and CSS before JavaScript (`<details>`, `:target`,
   click-to-load). No framework.
3. No new npm dependency.
4. One data-driven include, not copies.
5. Reuse the cross-repo JSON contracts instead of rebuilding a NetSec
   system.
6. Then the shortest diff, deleting before adding.

Mark a deliberate simplification with a `ponytail:` comment. Run a
search that a grep or two answers (which partial defines a class, where
a string sits in FR and DE) yourself. A search that spans many files and
would fill the context with reading can go to one `Explore` subagent at
`model: haiku`, briefed once to read and report and never to run git or
write. `.claude/hooks/guard-bulk-read.py`
refuses whole reads of `src/_data/archiveProgrammes.js` and `site.css`.

---

## Lazy-loaded procedures

Invoke by name: `release-cross-check` (before a minor or major release),
`whats-new-banner`, `cross-repo-project`, `milestone-tagging`.
