# Why the CLAUDE.md rules exist

`CLAUDE.md` holds the standing rules only. This page keeps the incidents
and reasoning behind them, so the rules file stays short and a future
maintainer can see what a rule protects against before changing it.
Section numbers match `CLAUDE.md`.

## §2 Pull-request workflow

- **Auto-merge under the ruleset.** The "Restrict updates" ruleset
  (`26861118`) lets only the owner update `master`. Auto-merge never
  applies the owner's bypass, so an armed PR waits forever and hides the
  bypass box (#501, `docs/branch-protection.md`).
- **Preview review for visual changes.** The brand rollout (#154, #155,
  #156) is the example of the carve-out done well.
- **Frozen branches.** A squash merge ships only the commits GitHub saw
  at merge time. Fix-ups pushed after opening were orphaned under
  auto-merge (#199 → #201, #202 → #204), and a maintainer merged a
  visual PR by hand while a refinement was mid-push (#314, the contrast
  fix re-landed as #317). None of "auto-merge isn't armed", "CI is still
  red" or "I only just opened it" is a safe window. On 28 November 2026
  a commit was pushed to the branch of workspace-ops#65 after it merged,
  and the closed PR's description was edited: the rule to check
  `--jq .state` first came from that (#2301).
- **Fresh `origin/master`.** A one-line tweak branched from a stale
  local `master` (#974) reverted the per-author anchor #971 had shipped
  and broke a cross-repo contract until it was re-landed.

## §4 Release notes

- **Lost CHANGELOG bullets.** In v2.23.1 preparation, #179 added two
  `### Changed` bullets, #180 added its own, and the merge kept only one
  side. The code landed but the CHANGELOG lost the record.
- **The union driver.** `.gitattributes` sets `CHANGELOG.md merge=union`.
  #364 and #365 showed that GitHub's server-side squash does not apply
  the driver: it reports the PR as conflicted, which a local
  `git merge origin/master` then resolves cleanly. Union can leave a
  bullet out of order or duplicated, both cheap to tidy at release. If
  bullets are still lost, the next step is per-PR fragments
  (`changelog.d/`, collated by `release.sh`). The NetSec repository
  carries the same `.gitattributes` line.

## §7 Prose voice

- Em dashes, semicolons, rule-of-three rhythm and synonym cycling read
  as machine-written prose to a careful reader.
- The "state the fact and stop" rule cut `/blog.html` and
  `/internship.html` by about a fifth with no fact removed (#1370,
  #1372). Some hits are real cause ("Because NetSec is COST-funded,
  all its…") and stay.

## §8 Working tree hygiene

- Probe pages (`jprobe.html`, `rmm.html`, `swatch.html`) were swept into
  commits by `git add -A`.
- Finder and iCloud duplicates were committed twice the same way (a
  20 MB `essc-2025 2.mp4`, a stray `conference-media 2.njk`), hence the
  `* [0-9].*` line in `.gitignore`.

## §11 Daily roadmap refresh

The roadmap surfaces used to refresh on every merge and every
`milestoned` event. Since §4 and §10 fire on nearly every PR and issue,
they produced 198 of the 308 commits on `master` in August 2026 (64%),
and all of them on 27 August. Nothing reads either output within
minutes, so a daily run costs nothing, and `scripts/release.sh` runs
both scripts itself. The dashboard data moved to the same run after
computing it at build used up the Actions token's hourly API allowance
(#2047, #2083).

## §11 Editing the Drive handbooks

On 4 December 2026 a session checked the Drive handbooks against the
repositories and reported that it could not edit the Volunteer handbook,
because the Drive connector returned `canEdit: false` for it. That flag
applies only to Drive's own actions (rename, move, trash, share), and the
Drive connector allows these mostly on files it created. The Google Docs
connector edits a Doc's text separately, and the same session edited the
DevOps handbook and the Joining Guide with it.

## §14 Ship-completeness

- The press kit and the site-search modal shipped with every class name
  in their markup and none of them defined in `site.css`: the search
  overlay rendered unstyled and the press-kit logos spilled full-width.
  Both passed CI. NetSec hit the same with an undefined `.grid-2`.
- Bug siblings recurred: the deep-link scroll and sticky-header
  scroll-padding fixes, the dead YouTube Shorts URL and the
  `octet-stream` video content type (on `/2025` and three times on
  `/past`).
- The `?v=` cache-buster once tripped the i18n drift checker silently
  until the checker learnt to ignore it.
- `preview_screenshot` can return a blank or dark image when the page is
  hidden or not yet painted, and does not scroll to a fragment reliably.
  Computed reads verified the search modal, the press-kit grids, iOS
  film playback, the gallery crop and the `/past` ordering. Headless
  Chrome's `--screenshot` and `--dump-dom` do not fire
  `requestAnimationFrame` either.

## §15 CSS prefixes

The `/2021` archive programme list redefined `.programme-slot` and
`.programme-day`, which the live `/2026` grid owned, and broke the live
grid in production (#231, fixed in #239) with a green build throughout.
`scripts/check-build-sanity.mjs` gained the collision check in #241.

## §16 Simplest solution

- `conference-media.njk` replaced three near-identical per-year sections
  (#358).
- Every npm dependency becomes a Dependabot lane and an `npm audit`
  line.
- `src/_data/archiveProgrammes.js` (about 10,500 lines) and `site.css`
  (about 8,600) are why broad searches go to a cheap read-only subagent.
